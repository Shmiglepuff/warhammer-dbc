// module/combat/damage.mjs

import { HIT_LOCATIONS }  from "../constants/combat.mjs";
import { DAMAGE_TYPES }   from "../constants/items.mjs";
import { _degWord }       from "../helpers/utils.mjs";
import { getCriticalEffect } from "../../critical-tables.mjs";
import { applyCriticalEffects, isLethalCritEffect } from "./crit-fx.mjs";
import { fieldModeEffects, fieldSuitFor } from "../constants/drukhari-armor-fields.mjs";
import { talentDamageIn } from "../constants/talent-mechanics.mjs";
import { SHIELD_STATUS }  from "../constants/shield-enums.mjs";
import { applyShieldOverloadQuality } from "../constants/quality.mjs";
import { unnaturalRating } from "../helpers/test.mjs";
import { applyDamageToVehicle } from "./vehicle.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { physiology } from "../helpers/physiology.mjs";
import { validateDamageRelay, sendGmRequest, registerGmRequestHandler, installGmRelay } from "../helpers/socket-auth.mjs";
import { esc } from "../helpers/html.mjs";
import { consumeAllAblativePools, captureActorDamageState, recordDamageSnapshot } from "../automation/combat/ablative-undo.mjs";
import { suppressRegeneration, detectRegenSuppressingDamage, getRegenerationRating } from "../automation/combat/turn-automation.mjs";
import { getSetting } from "../automation/core/utils.mjs";
import { isHelmetOffEffective, resolveActorPowerArmour } from "../constants/power-armour-history.mjs";
import { shieldBlastBonusByLocation } from "./hand-shield.mjs";
const getDialogV2 = () => globalThis.foundry?.applications?.api?.DialogV2;

function _resolveDamageAttacker(damageData) {
  if (damageData?.attackerActor) return damageData.attackerActor;
  if (damageData?.attackerTokenUuid && typeof globalThis.fromUuidSync === "function") {
    try { return globalThis.fromUuidSync(damageData.attackerTokenUuid)?.actor || null; } catch { /* ignore */ }
  }
  return null;
}

// ─── Маппинг места попадания → поле брони актора ──────────────────────────────
const LOCATION_TO_ARMOR = {
  "Голова":           "head",
  "Торс":             "body",
  "П. Рука":          "rightArm",
  "Л. Рука":          "leftArm",
  "Рука":             "rightArm",
  "П. Нога":          "rightLeg",
  "Л. Нога":          "leftLeg",
  "Нога":             "rightLeg",
  "Сочленение / Шея": "head",
  "Глаз (Голова)":    "head"
};

// ─── Исключения силовых щитов для Деформирования (Distortion X, Книга Аэльдари #1729) ──
const DISTORTION_EXEMPT_SHIELD_RES = [
  /Stasis\s*Shield|Стазис[\s-]*[а-яё]*\s*Щит/i,
  /Personal\s*Void|Личн[а-яё]*\s+Пустотн/i,
  /Archeotech\s*Refractor|Археотех[а-яё]*\s+Рефрактор/i,
  /Shadow\s*Field|Тенев[а-яё]*\s+Пол/i,
  /Force\s*Barrier|Психосилов[а-яё]*\s+Барьер/i
];

/**
 * Проверить работу силового щита против свойства Distortion (X) (Книга Аэльдари #1729):
 *  • Игнорирует все щиты, КРОМЕ: Сквозных (penetrating/Through), Best.Q Железного Нимба,
 *    Стазис Щита, Личного Пустотного Щита, Археотехового Рефрактора, Теневого Поля Друкхари
 *    и Психосилового Барьера.
 *  • К этим исключениям применяется штраф рейтинга −X×5.
 */
export function evaluateDistortionShield({ name = "", shieldType = "", quality = "common", rating = 0 } = {}, distortionRating = 0) {
  const x = Math.max(0, Number(distortionRating) || 0);
  const baseRating = Math.max(0, Number(rating) || 0);
  if (x <= 0) return { exempt: true, effectiveRating: baseRating, penalty: 0 };
  const nm = String(name || "");
  const q = String(quality || "common").toLowerCase();
  const st = String(shieldType || "").toLowerCase();
  const isThrough = st === "penetrating" || st === "through";
  const isBestIronHalo = q === "best" && /Iron\s*Halo|Железн[а-яё]*\s+Нимб/i.test(nm);
  const matchesNamed = DISTORTION_EXEMPT_SHIELD_RES.some(re => re.test(nm));
  if (!isThrough && !isBestIronHalo && !matchesNamed) {
    return { exempt: false, effectiveRating: 0, penalty: 0 };
  }
  const penalty = x * 5;
  return { exempt: true, effectiveRating: Math.max(0, baseRating - penalty), penalty };
}

// ─── Вспомогательные проверки модификаций брони ───────────────────────────────
function lookupVsSub(vsSub, sub) {
  if (!vsSub || typeof vsSub !== "object" || !sub) return 0;
  const low = String(sub).toLowerCase();
  for (const [k, v] of Object.entries(vsSub)) {
    if (String(k).toLowerCase() === low) return Number(v) || 0;
  }
  return 0;
}

function modForceFieldCoversZone(zones, armorKey) {
  const z = String(zones || "").trim().toLowerCase();
  if (!z || z === "all" || z === "все") return true;
  if (!armorKey) return true;
  const tokens = z.split(/[,;\s/]+/).filter(Boolean);
  const group = (armorKey === "leftArm" || armorKey === "rightArm") ? "arms"
    : (armorKey === "leftLeg" || armorKey === "rightLeg") ? "legs"
    : armorKey;
  const aliases = {
    head: ["head", "голова", "helm", "шлем"],
    body: ["body", "torso", "торс", "тело"],
    arms: ["arms", "arm", "leftarm", "rightarm", "руки", "рука"],
    legs: ["legs", "leg", "leftleg", "rightleg", "ноги", "нога"]
  }[group] || [group];
  return tokens.some(t => aliases.includes(t) || t === armorKey.toLowerCase());
}

// ─── Бросок щита ─────────────────────────────────────────────────────────────
/**
 * Выполняет бросок активного щита при получении урона.
 * Возвращает объект:
 *   { blocked: true }                         — попадание аннулировано
 *   { blocked: false, overloaded: true }      — щит перегружен и выключен
 *   { blocked: false, overloaded: false }     — щит не сработал
 *   null                                      — нет активного щита
 */
async function _rollActiveShield(actor, { skipWarp = false, warpWeapon = false, ignoreDome = false, distortionRating = 0, shieldRatingPenalty = 0, armorKey = "", rearAttack = false } = {}) {
  // Ищем самый мощный активный щит (по эффективному рейтингу), включая встроенные щиты имплантов (стр. 240).
  //  • Освящённое оружие (skipWarp) пропускает чародейские (варп) щиты (стр. 170).
  //  • Против Варп-Оружия не работают технологические щиты Poor.Q (стр. 170).
  //  • Приём «Пила» игнорирует щиты-купола (стр. 38).
  //  • Деформирование (X): пропускает все щиты кроме исключений (им −X×5 к рейтингу).
  const candidates = [];
  for (const i of actor.items.contents) {
    let s = null, p = "system.", qual = "common";
    if (i.type === "forcefield" && i.system.equipped && i.system.status === "active") {
      s = i.system; qual = i.system.quality || "common";
    } else if (i.type === "implant" && i.getFlag?.("warhammer-dbc", "installed") && i.system.shield?.status === "active") {
      // Качество импланта не влияет на порог перегрузки встроенного щита (синхронно с shield.mjs).
      s = i.system.shield; p = "system.shield."; qual = "common";
    }
    if (!s) continue;
    const nat = s.shieldNature || "technological";
    const typ = s.shieldType || "dome";
    if (skipWarp && nat === "warp") continue;
    if (warpWeapon && nat === "technological" && qual === "poor") continue;
    if (ignoreDome && typ === "dome") continue;
    const distEval = evaluateDistortionShield({ name: i.name, shieldType: typ, quality: qual, rating: s.currentRating ?? 0 }, distortionRating);
    if (!distEval.exempt) continue;
    candidates.push({ item: i, s, p, qual, effRating: distEval.effectiveRating, distPenalty: distEval.penalty });
  }
  candidates.sort((a, b) => (b.effRating ?? 0) - (a.effRating ?? 0));
  let picked = candidates[0];
  // Чародейский Барьер (Тзинч, Книга Хаоса): не перегружающийся чародейский щит-купол 1–35 (не исключение для Distortion).
  const hasSorcerousBarrier = !skipWarp && !ignoreDome && !(distortionRating > 0)
    && !actor.getFlag?.("warhammer-dbc", "sorcerousBarrierOff")
    && ((actor.type === "daemon" && actor.system.allegiance === "tzeentch")
      || actor.items?.some(i => i.type === "trait" && /Sorcerous Barrier|Чародейский Барьер/i.test(i.name)));
  if (hasSorcerousBarrier && (!picked || (picked.effRating ?? 0) < 35)) {
    picked = {
      item: { name: "Чародейский Барьер (Тзинч)", update: async () => {} },
      s: { currentRating: 35, overloadThreshold: 0, shieldType: "dome", shieldNature: "warp" },
      p: "", qual: "common", effRating: 35, distPenalty: 0
    };
  }
  // Защитное Поле друкхарийской брони (Психокостяной Тканый 1–25/5, Призрачная Броня 1–35/1) — купол, не исключение для Distortion.
  if (!ignoreDome && !(distortionRating > 0) && actor.system?.fieldShield) {
    const fs = actor.system.fieldShield;
    const armorItems = actor.items?.contents ?? [];
    const hasFieldSuit = armorItems.some(i => i.type === "armor" && i.system?.equipped && fieldSuitFor(i));
    const activeFieldArmor = hasFieldSuit
      ? armorItems.find(i => i.type === "armor" && i.system?.equipped && fieldModeEffects(i).shield)
      : null;
    const fieldAllowed = hasFieldSuit ? Boolean(activeFieldArmor) : !fs.overloaded;
    const fRating = Number(fs.ratingMax) || 0;
    if (fieldAllowed && fRating > 0 && (!picked || (picked.effRating ?? 0) < fRating)) {
      picked = {
        item: {
          name: `Защитное поле брони (1–${fRating}/${fs.overload ?? 0})`,
          update: async () => {
            if (activeFieldArmor) {
              await activeFieldArmor.update({
                "system.fieldMode": "",
                "flags.warhammer-dbc.fieldShieldOverloadedAt": Date.now()
              });
            } else {
              fs.overloaded = true;
            }
          }
        },
        s: { currentRating: fRating, overloadThreshold: Number(fs.overload) || 0, shieldType: "dome", shieldNature: "technological" },
        p: "", qual: "common", isFieldArmor: true, effRating: fRating, distPenalty: 0
      };
    }
  }
  // Психическое силовое поле (Психический Барьер, Мрачная Форма, Нимб Молний — чародейский купол без перегрузки).
  const psyFF = actor.system?.psyForceField || actor.system?.derived?.psyForceField;
  if (!skipWarp && !ignoreDome && psyFF) {
    const pRating = Number(psyFF.rating) || 0;
    const pDist = evaluateDistortionShield({ name: psyFF.label || "Психический щит", shieldType: "dome", quality: "common", rating: pRating }, distortionRating);
    if (pDist.exempt && pRating > 0 && (!picked || (picked.effRating ?? 0) < pDist.effectiveRating)) {
      picked = {
        item: { name: `${psyFF.label || "Психический щит"} (1–${pRating})`, update: async () => {} },
        s: { currentRating: pRating, overloadThreshold: 0, shieldType: "dome", shieldNature: "warp" },
        p: "", qual: "common", effRating: pDist.effectiveRating, distPenalty: pDist.penalty
      };
    }
  }
  // Силовые поля от модификаций надетой брони (absorption.modForceFields).
  const modFields = Array.isArray(actor.system?.absorption?.modForceFields)
    ? actor.system.absorption.modForceFields
    : [];
  for (const mff of modFields) {
    if (!mff || !modForceFieldCoversZone(mff.zones, armorKey)) continue;
    const kindStr = String(mff.kind || "technological");
    const shieldNature = /warp|daemonic|psy|чарод|варп/i.test(kindStr) ? "warp" : "technological";
    const shieldType = /deflect|дефлект/i.test(kindStr) ? "deflector"
      : /penetrat|through|сквозн/i.test(kindStr) ? "penetrating"
      : "dome";
    if (skipWarp && shieldNature === "warp") continue;
    if (ignoreDome && shieldType === "dome") continue;
    const rawRating = (rearAttack && Number(mff.rearRating) > 0)
      ? Number(mff.rearRating)
      : (Number(mff.rating) || 0);
    if (rawRating <= 0) continue;
    const mDist = evaluateDistortionShield({ name: mff.name || "Поле модификации", shieldType, quality: "common", rating: rawRating }, distortionRating);
    if (!mDist.exempt) continue;
    if (mDist.effectiveRating > 0 && (!picked || (picked.effRating ?? 0) < mDist.effectiveRating)) {
      const ov = Number(mff.overload) || 0;
      picked = {
        item: { name: `${mff.name || "Поле модификации"} (1–${rawRating}${ov ? `/${ov}` : ""})`, update: async () => {} },
        s: { currentRating: rawRating, overloadThreshold: ov, shieldType, shieldNature },
        p: "", qual: "common", isModField: true, effRating: mDist.effectiveRating, distPenalty: mDist.penalty
      };
    }
  }
  if (!picked) return null;

  const { item: shieldItem, s, p, qual, effRating, distPenalty = 0 } = picked;
  const rawBaseRating = effRating ?? (s.currentRating ?? 0);
  const penAbs        = Math.abs(Number(shieldRatingPenalty) || 0);
  const rating        = Math.max(0, rawBaseRating - penAbs);
  const threshold     = applyShieldOverloadQuality(s.overloadThreshold ?? 0, qual);
  const shieldType   = s.shieldType || "dome";
  const shieldNature = s.shieldNature || "technological";

  // Бросок d100
  const roll = await new Roll("1d100").evaluate();
  const rv   = roll.total;

  const rollMode = chatMode();

  // ── Определяем результат (стр. 240) ───────────────────────────────────────
  // Бросок ≤ рейтинг → удар аннулирован. Рейтинг перегрузки (после «/») — это
  // ПОДМНОЖЕСТВО успеха (низкий бросок): удар всё равно поглощён, но щит
  // перегружается и выключается.
  const blocked    = rv <= rating;
  const overloaded = blocked && threshold > 0 && rv <= threshold;

  // ── Обновляем статус щита если перегружен ────────────────────────────────
  if (overloaded) {
    if (picked.isFieldArmor || picked.isModField) {
      await shieldItem.update({});
    } else {
      const ovPatch = {
        [p + "status"]:   "overloaded",
        [p + "equipped"]: false
      };
      if (!s.isSpecialRating) ovPatch[p + "currentRating"] = 0;
      await shieldItem.update(ovPatch);
    }
  }

  // ── Тип щита для отображения ──────────────────────────────────────────────
  const typeLabels = { dome: "Купол", deflector: "Дефлект.", penetrating: "Сквозной" };
  const natureLabels = { technological: "Технологический", warp: "Чародейский" };
  const typeLabel    = typeLabels[shieldType]    ?? shieldType;
  const natureLabel  = natureLabels[shieldNature] ?? shieldNature;

  // ── Лейбл результата ─────────────────────────────────────────────────────
  let resultLabel = "";
  let resultClass = "";
  if (overloaded) {
    resultLabel = `Бросок <b>${rv}</b> ≤ Рейтинг <b>${rating}</b> — попадание аннулировано, но щит перегружен (≤ ${threshold}) и выключен!`;
    resultClass = "roll-warning";
  } else if (blocked) {
    resultLabel = `Бросок <b>${rv}</b> ≤ Рейтинг <b>${rating}</b> — попадание аннулировано`;
    resultClass = "roll-success";
  } else {
    resultLabel = `Бросок <b>${rv}</b> > Рейтинг <b>${rating}</b> — щит не сработал`;
    resultClass = "roll-failure";
  }

  // ── Сообщение в чат ───────────────────────────────────────────────────────
  const messageData = applyChatMode({
    speaker: { alias: "Система" },
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">
          ${overloaded ? "Щит поглотил удар и перегрузился" : blocked ? "Щит поглотил удар" : "Бросок щита"}
        </div>
        <div class="roll-threshold">
          ${esc(shieldItem.name)}
        </div>
        <div class="roll-outcome">
          <span class="${resultClass}">${resultLabel}</span>
        </div>
        <div class="roll-threshold" style="font-size:0.85em; opacity:0.8;">
          Рейтинг: <b>${rating}</b>${distPenalty > 0 ? ` (Деформирование −${distPenalty})` : ""}${penAbs > 0 ? ` (Мод/боеприпас −${penAbs})` : ""}
          ${threshold > 0 ? `| Порог перегрузки: <b>${threshold}</b>` : ""}
          | Тип: <b>${typeLabel}</b>
          | Природа: <b>${natureLabel}</b>
        </div>
        ${overloaded ? `
        <div class="roll-threshold" style="color:#c07000;">
          Щит нуждается в обслуживании перед повторным использованием.
        </div>` : ""}
      </div>`,
    rolls: [roll],
    sound: CONFIG.sounds.dice
  }, rollMode);

  await ChatMessage.create(messageData);

  return { blocked, overloaded };
}

// ─── Применить урон к актору ──────────────────────────────────────────────────
export async function applyDamageToActor(actor, damageData) {
  // Техника: урон сразу в Структуру. Сторона брони пришла из окна атаки
  // (damageData.side), часть машины — из авто-места попадания (damageData.hitLocation).
  if (actor.type === "vehicle") {
    const VEH_PARTS = ["Ходовая", "Корпус", "Орудие", "Башня"];
    // Сторона не выбрана в окне атаки — по положению атакующего относительно машины.
    let side = damageData.side, autoSide = "";
    if (!side && damageData.attackerTokenUuid) {
      const vt = (damageData.targetTokenUuid && fromUuidSync(damageData.targetTokenUuid)) || actor.token || actor.getActiveTokens?.()[0]?.document;
      const at = fromUuidSync(damageData.attackerTokenUuid);
      side = vehicleSideFrom(vt, at);
      if (side) autoSide = SIDE_RU[side];
    }
    return applyDamageToVehicle(actor, {
      ...damageData,
      autoSide,
      side: side || "side",
      vehicleLocation: VEH_PARTS.includes(damageData.hitLocation) ? damageData.hitLocation : "Корпус"
    });
  }
  const {
    penetration,     // число — бронепробитие
    damageType,      // строка — "impact", "rending" и т.д.
    hitLocation,     // строка — "Голова", "Торс" и т.д.
    attackerName,    // строка
    weaponName,      // строка
    felling = 0,     // Разящее (X): −X к Сверхъест. Стойкости цели
    primitive = false, // Примитивное: броня цели ×2 (макс +6)
    ignoreShield = false, // Омывание (Flush) / Варп-Оружие: игнор щита
    warpSoak = false,  // Варп-Оружие: поглощение по W.b вместо AP+T.b
    lance = false,     // Копьё/Пика: AP цели капается до 20 (до вычета Pen)
    powerField = false, // Силовое Поле: Аурамит снижает Pen только на 1
    melta = false,      // Мельта: Аурамит снижает Pen только на 1
    sanctified = false, // Освящённое: игнорирует чародейские (варп) щиты и Daemonic
    ignoreDome = false, // Приём «Пила»: игнорирует щиты-купола
    ignoreHandShield = false, // Омывание/Спрей: без бонусных AP ручных щитов
    force = false,      // Психосиловое в руках псайкера: игнорирует Daemonic T.b
    extreme: extremeIn = false, // Экстремальный урон: минимум 1 непоглощаемого
    subtype = "",       // подвид урона: Cr / El / Fr …
    cover = 0,          // AP укрытия на этой части тела (только стрельба)
    blastHit = false,   // попадание взрывом (Blast) — укрытие ×2/×3/×4
    helpless = false,   // цель Беспомощна: урон ×2 до Поглощения (стр. 43)
    critBonus = 0,      // Crippling Strike / Crack Shot: +Dmg, если урон уводит Раны в минус
    shieldRatingPenalty = 0, // Пустотная Бритва / Поле Пустотного Сердца: снижение рейтинга щита цели
    changeRating = 0,   // Перемены (X, Тзинч): +X Pen vs бездушных/техники; −X AP укрытий
    baneRating = 0,     // Погибель (X, Нургл): при пробитии — T−10×X или Провалы непоглощ. C-урона
    distortion = false, // Деформирование (X, Эльдар): основной удар поглощается нормально; щиты игнор кроме исключений (−X×5); доп. T−10×X → +X+DoF непоглощ. X
    distortionRating = 0,
    unsoakable = false  // Непоглощаемый урон (психосилы/особые эффекты)
  } = damageData;
  const distRating = Math.max(0, Number(distortionRating) || (typeof distortion === "number" ? distortion : (distortion ? 1 : 0)));
  const hasDistortion = distRating > 0;
  let rawDamage = damageData.rawDamage;
  let extreme   = extremeIn;
  if (helpless) rawDamage *= 2;

  // ── Орда: урон в Магнитуду (стр. 54) ─────────────────────────────────────
  if (actor.type === "horde") return applyDamageToHorde(actor, damageData);

  // ── Расчёт поглощения (стр. 42, 240: Силовой щит катится ПОСЛЕ Поглощения) ──
  const system    = actor.system;
  const absorption = system.absorption || {};
  const armorKey  = LOCATION_TO_ARMOR[hitLocation] || "body";
  const isJoint   = hitLocation === "Сочленение / Шея";
  const isEye     = hitLocation === "Глаз (Голова)";
  const sub       = String(subtype || "").toLowerCase();
  const phys      = physiology(actor);
  const armorNotes = [];

  let tb, armorAP, effArmorAP, totalAbsorption;
  let effectivePenetration = penetration || 0;
  let isRearAttack = Boolean(damageData.rearAttack);

  // Иммунитет к Выгоранию (Deflagrate, напр. Керамит): отменяет урон от Выгорания.
  const isDeflagrateHit = Boolean(damageData.deflagrate) || /Выгорание|Deflagrate/i.test(String(weaponName || ""));
  if (absorption.immuneDeflagrate && isDeflagrateHit) {
    rawDamage = 0;
    extreme = false;
    armorNotes.push("Керамит: иммунитет к Выгоранию (Deflagrate) — урон отменён");
  }

  if (hasDistortion) {
    // Книга Аэльдари #1729: основное попадание поглощается AP и T.b нормально;
    // непоглощаемым является только доп. X+Провалы урон при провале теста T−10×X.
    armorNotes.push(`Деформирование (${distRating}): щиты кроме исключений игнорируются (исключения −${distRating * 5}); тест T−${distRating * 10} → +${distRating}+Провалы непоглощ. X`);
  }

  if (unsoakable) {
    tb = 0; armorAP = 0; effArmorAP = 0; totalAbsorption = 0;
    armorNotes.push("Непоглощаемый урон: игнорирует AP и T.b");
  } else if (warpSoak) {
    // Варп-Оружие: игнорирует броню и обычную Стойкость — поглощает только W.b
    // (если нет модификаций с apVsWarpWeapon или vsSub.warp, напр. Гексаграмматические Печати / Руническая Кольчуга).
    tb         = 0;
    armorAP    = 0;
    effArmorAP = 0;
    totalAbsorption = system.characteristics?.wp?.bonus ?? 0;
    // Hardened Soul (стр. 66): +½I.b (▲) к поглощению Варп-оружия.
    const hs = talentDamageIn(actor).warpSoak;
    if (hs) { totalAbsorption += hs; armorNotes.push(`Hardened Soul: +${hs} к поглощению`); }
    // Soul Shield / Щит Души: +PR к поглощению урона Warp Weapon.
    const soulShield = actor.items?.find?.(i => i.type === "psychicPower" && i.system?.isSustained
      && /Soul Shield|Щит Души/i.test(i.name || ""));
    if (soulShield) {
      const ssPR = Number(soulShield.system?.manifestedEPR) || Number(system.psyker?.currentRating) || Number(system.psyker?.rating) || 0;
      if (ssPR > 0) {
        totalAbsorption += ssPR;
        armorNotes.push(`Щит Души: +${ssPR} к поглощению Варп-оружия`);
      }
    }
    const warpExtraAP = (absorption.vsSub && Number(absorption.vsSub.warp) > 0
      && (!absorption.vsSubWarpTorsoOnly || armorKey === "body"))
      ? Number(absorption.vsSub.warp)
      : 0;
    if (absorption.apVsWarpWeapon || warpExtraAP > 0) {
      let wAp = 0;
      if (absorption.apVsWarpWeapon && !damageData.ignoreArmor) {
        const baseApSet = absorption.armorOnly;
        wAp = baseApSet ? (baseApSet[armorKey] ?? 0)
                        : Math.max(0, (absorption[armorKey] ?? 0) - (absorption.tbByZone?.[armorKey] ?? absorption.toughnessBonus ?? 0));
        if (isEye && absorption.natural) {
          const vis = Number(absorption.visorAP ?? system.armorQualityMods?.visorAP) || 0;
          wAp = (absorption.natural.head ?? 0) + vis;
        } else if (isJoint) {
          wAp = Math.floor(wAp / 3);
        }
        if (lance && wAp > 20) wAp = 20;
      }
      if (warpExtraAP > 0) wAp += warpExtraAP;
      armorAP = wAp;
      effectivePenetration = Math.max(0, Number(penetration) || 0);
      effArmorAP = Math.max(0, armorAP - effectivePenetration);
      totalAbsorption += effArmorAP;
      if (absorption.apVsWarpWeapon) {
        armorNotes.push(`Защита от Варп-оружия: AP ${armorAP}${effectivePenetration ? ` − Pen ${effectivePenetration} = ${effArmorAP}` : ""}`);
      }
      if (warpExtraAP > 0) {
        armorNotes.push(`Руническая защита от Варп-оружия: +${warpExtraAP} AP${absorption.vsSubWarpTorsoOnly ? " (Торс)" : ""}`);
      }
    }
  } else {
    // T.b — не игнорируется пробитием. Разящее снижает Сверхъест. часть Стойкости.
    tb = absorption.tbByZone?.[armorKey] ?? absorption.toughnessBonus ?? 0;
    // Daemonic (X): доп. T.b не работает против Force/Sanctified (стр. 108).
    const dTb = Number(system.daemonicTb) || 0;
    if (dTb > 0 && (sanctified || force)) {
      tb = Math.max(0, tb - dTb);
      armorNotes.push(`Daemonic −${dTb} T.b`);
    }
    if (felling > 0) {
      const unnaturalT = Math.max(0, unnaturalRating(actor, "t"));
      tb -= Math.min(felling, unnaturalT);
      tb  = Math.max(0, tb);
    }
    // Гарпия (Hollow Bones, стр. 11): ½ T.b (▲) против дробящего I(Cr).
    if (sub === "cr" && phys.hollowBones && tb > 0) {
      tb = Math.ceil(tb / 2);
      armorNotes.push(`Полые Кости: ½ T.b против I(Cr) (${tb})`);
    }
    // Саламандры (Мукраноид, стр. 491): +4 к поглощению против огня E(Fl).
    if (sub === "fl" && phys.fireSoak > 0) {
      tb += phys.fireSoak;
      armorNotes.push(`Мукраноид Саламандр: +${phys.fireSoak} против E(Fl)`);
    }
    if (damageData.ignoreArmor) {
      armorAP = 0;
      effArmorAP = 0;
      armorNotes.push("Игнорирует броню");
      const fieldProt = Number(system.fieldProtective) || 0;
      if (fieldProt > 0) armorNotes.push(`Амортизирующее поле (Protective): +${fieldProt} к поглощению`);
      totalAbsorption = tb + fieldProt;
    } else {
    // AP брони — выбираем вариант по подвиду урона/прицелу (стр. 34, 42)
    let apSet = absorption.armorOnly;
    if (sub === "cr" && absorption.noSoft)        { apSet = absorption.noSoft;   armorNotes.push("I(Cr): Мягкая броня не работает"); }
    if (sub === "el" && absorption.noConductive)  { apSet = absorption.noConductive; armorNotes.push("E(El): Проводящая броня не работает"); }
    armorAP = apSet ? (apSet[armorKey] ?? 0)
                    : (absorption[armorKey] ?? 0) - (absorption.tbByZone?.[armorKey] ?? absorption.toughnessBonus ?? 0);
    // Мк III «Железный» (стр. 234): по задней арке 180° работает второй профиль AP
    // (не отменяет потерю мягкой/проводящей брони от I(Cr)/E(El)).
    if (absorption.rear && !isJoint && !isEye) {
      const rear = damageData.rearAttack ?? await foundry.applications.api.DialogV2.confirm({
        window: { title: `Атака по ${actor.name}` },
        classes: ["warhammer-dbc"],
        content: `<p>На цели броня с ослабленным тылом. Атака пришла с <b>задней арки 180°</b>?</p>`,
        rejectClose: false
      });
      isRearAttack = Boolean(rear);
      if (rear) {
        const rearAp = absorption.rear[armorKey] ?? armorAP;
        armorAP = Math.min(armorAP, rearAp);
        armorNotes.push("Атака с тыла: второй профиль AP");
      }
    }
    if (armorKey === "head" && actor.items?.some?.(i => i.type === "armor" && i.system?.equipped && isHelmetOffEffective(i))) {
      armorNotes.push("Шлем снят (0 AP брони)");
    }
    // Омывание/Спрей: вычитаем AP ручного щита независимо от подвида (I(Cr)/E(El) не возвращают щит).
    if (ignoreHandShield) {
      const shLoc = Number(system.shieldArmor?.[armorKey]) || 0;
      if (shLoc > 0) armorAP = Math.max(0, armorAP - shLoc);
      armorNotes.push("Омывание: без AP ручных щитов");
    } else if (blastHit) {
      // Взрывное Экранирование на ручном щите: удваивает AP щита против шаблонов взрыва.
      const shBlast = Number(shieldBlastBonusByLocation(actor)?.[armorKey]) || 0;
      if (shBlast > 0) {
        armorAP += shBlast;
        armorNotes.push(`Взрывное Экранирование (щит ×2 от взрыва): +${shBlast} AP`);
      }
    }
    const aqm = system.armorQualityMods || {};
    if (isEye && absorption.natural) {
      const vis = Number(absorption.visorAP ?? aqm.visorAP) || 0;
      armorAP = (absorption.natural.head ?? 0) + vis;
      armorNotes.push(vis ? `Глаз: линзы/визор ${vis} AP` : "Глаз: AP шлема игнорируется");
      if (aqm.jointApBonus && vis > 0) { armorAP += aqm.jointApBonus; armorNotes.push(`Best.Q визор: +${aqm.jointApBonus} AP`); }
    } else if (isJoint) {
      armorAP = Math.floor(armorAP / 3);
      armorNotes.push("Сочленение: ⅓ AP");
      if (aqm.jointApBonus) { armorAP += aqm.jointApBonus; armorNotes.push(`Best.Q сочленение: +${aqm.jointApBonus} AP`); }
    } else if (sub === "cr" && armorKey === "head") {
      armorAP = Math.floor(armorAP / 2);
      armorNotes.push("I(Cr) в голову: ½ AP (Оглушающее −1)");
    }
    // Флак (стр. 227): удваивает AP против осколочного X(Fr) урона (кроме прямых попаданий).
    if (sub === "fr" && blastHit && (absorption.flak?.[armorKey] ?? 0) > 0) {
      armorAP += absorption.flak[armorKey];
      armorNotes.push(`Флак ×2 против X(Fr): +${absorption.flak[armorKey]} AP`);
    }
    // Доп. AP против конкретного типа и подвида урона (модификации брони: Изолированная, Отражающая, Керамит, Дефлективная, Обтековые Ячейки)
    armorAP += (absorption.vsType?.[damageType] ?? 0);
    const subAp = sub ? lookupVsSub(absorption.vsSub, sub) : 0;
    if (subAp) {
      armorAP += subAp;
      armorNotes.push(`Модификация против (${esc(subtype)}): ${subAp > 0 ? "+" : ""}${subAp} AP`);
    }
    // Примитивное (стр. 169): удваивает AP ВЫСОКОТЕХНОЛОГИЧНОЙ брони, но не более чем на +6.
    // Примитивная броня, естественная (Черты) и укрытия в удвоение не входят.
    if (primitive && armorAP > 0) {
      const hiTech = Math.max(0, armorAP - (absorption.primitive?.[armorKey] ?? 0) - (absorption.natural?.[armorKey] ?? 0));
      if (hiTech > 0) armorAP += Math.min(hiTech, 6);
    }
    // Укрытие (стр. 36): доп. AP от стрельбы; против взрывов ×2, против X — ×3,
    // против X(Fr) — ×4. Омывание/Спрей укрытия игнорируют. Прибавляется ПОСЛЕ Primitive.
    // Перемены (X, Тзинч): уменьшает AP Укрытий на X до поглощения.
    const effCover = Math.max(0, (Number(cover) || 0) - (Number(changeRating) || 0));
    if (cover > 0 && !ignoreHandShield) {
      let mult = 1;
      if (blastHit) mult = (damageType === "blast") ? (sub === "fr" ? 4 : 3) : 2;
      armorAP += effCover * mult;
      armorNotes.push(`Укрытие ${effCover} AP${changeRating ? ` (−${changeRating} Перемены)` : ""}${mult > 1 ? ` ×${mult}` : ""}`);
    }
    // Копьё/Пика (Lance): если AP цели > 20 — снижается до 20 в расчёте
    // поглощения, ДО вычета пробития (стр. 168).
    if (lance && armorAP > 20) armorAP = 20;
    // Иммунитет к Мельте (Керамит): отменяет удвоение Pen от свойства Melta на короткой дистанции.
    let penBase = Number(penetration) || 0;
    const meltaNegated = Boolean(melta && absorption.immuneMelta);
    if (meltaNegated) {
      if (damageData.basePenetration !== undefined && Number.isFinite(Number(damageData.basePenetration))) {
        const bp = Math.max(0, Number(damageData.basePenetration));
        armorNotes.push(`Керамит: иммунитет к Мельте (Pen ${penBase} → ${bp})`);
        penBase = bp;
      } else if (damageData.meltaDoubled !== false && penBase > 0) {
        const halved = Math.floor(penBase / 2);
        armorNotes.push(`Керамит: иммунитет к Мельте (удвоение Pen отменено: ${penBase} → ${halved})`);
        penBase = halved;
      } else {
        armorNotes.push("Керамит: иммунитет к Мельте");
      }
    }
    // Аурамит (Книга Трона, гл. VIII): уменьшает Pen атаки, против особых свойств — слабее.
    // Талант Auramite Mastery: +2 AP в Аурамите против Силового поля и Мельты.
    const auramite = system.auramite ? ((powerField || (melta && !meltaNegated) || lance) ? 1 : 2) : 0;
    if (system.auramite && (powerField || melta) && actor.items?.some(i => i.type === "talent" && /Auramite Mastery|Мастер Аурамита/i.test(i.name))) {
      armorAP += 2;
      armorNotes.push("Auramite Mastery: +2 AP против Силового поля/Мельты");
    }
    // Перемены (X, Тзинч): +X Pen против бездушных существ (Бланк, Машина, Некрон, Автоматон).
    const isSoulless = !!actor.system?.isBlank
      || actor.system?.race === "necron"
      || actor.items?.some(i => i.type === "trait" && /Machine|Automaton|Soulless|Untouchable|Машина|Бездушн/i.test(i.name));
    const changePenAdd = (changeRating > 0 && isSoulless) ? changeRating : 0;
    if (changePenAdd > 0) armorNotes.push(`Перемены (+${changePenAdd} Pen против бездушного)`);
    effectivePenetration = Math.max(0, penBase + changePenAdd - auramite);
    if (auramite && effectivePenetration !== penBase) {
      armorNotes.push(`Аурамит: Pen ${penBase} → ${effectivePenetration}`);
    }
    // Сверхброня (стр. 235): атака с Pen не выше второго профиля наносит ½ урона
    // (окр. вверх, до Поглощения) и не наносит Экстремального. Сочленения и визоры — без неё.
    const superT = (isJoint || isEye) ? 0 : (absorption.superAP?.[armorKey] ?? 0);
    if (superT > 0 && effectivePenetration <= superT) {
      const before = rawDamage;
      rawDamage = Math.ceil(rawDamage / 2);
      extreme = false;
      armorNotes.push(`Сверхброня (Pen ${effectivePenetration} ≤ ${superT}): урон ½ ${before} → ${rawDamage}, без Экстремального`);
    }
    // Эффективный AP брони после пробития (мин. 0)
    effArmorAP = Math.max(0, armorAP - effectivePenetration);
    // Итоговое поглощение = эффективный AP + T.b (всегда) + Амортизирующее поле брони (Protective X)
    const fieldProt = Number(system.fieldProtective) || 0;
    if (fieldProt > 0) armorNotes.push(`Амортизирующее поле (Protective): +${fieldProt} к поглощению`);
    totalAbsorption = effArmorAP + tb + fieldProt;
    }
  }
  // Непоглощённый урон. Экстремальный Урон, не прошедший Поглощение,
  // всё равно наносит 1 непоглощаемого (стр. 34).
  let netDamage = Math.max(0, rawDamage - totalAbsorption);
  if (extreme && netDamage === 0) { netDamage = 1; armorNotes.push("Экстремальный урон: минимум 1"); }
  if (helpless) armorNotes.push(`Цель Беспомощна: урон ×2 (${damageData.rawDamage} → ${rawDamage})`);

  // ── Бросок силового щита ПОСЛЕ Поглощения (стр. 240: только если прошёл непоглощённый урон) ──
  // Для Distortion ignoreShield из свойств оружия не отменяет проверку щитов-исключений (им −X×5).
  const skipAllShields = ignoreShield && !hasDistortion;
  const shieldResult = (!skipAllShields && netDamage > 0) ? await _rollActiveShield(actor,
    { skipWarp: sanctified, warpWeapon: warpSoak, ignoreDome, distortionRating: distRating, shieldRatingPenalty, armorKey, rearAttack: isRearAttack }) : null;
  if (shieldResult?.blocked) return { netDamage: 0, blocked: true };
  if (baneRating > 0 && netDamage > 0) {
    armorNotes.push(`Погибель (${baneRating}): тест T−${baneRating * 10} или Провалы непоглощаемого C-урона`);
  }

  // Приём «Оглушить» (стр. 38): непоглощённый урон игнорируется → Оглушение на 1 Ход за каждый нечётный урон.
  if (damageData.stunOnly && netDamage > 0) {
    const stunR = Math.ceil(netDamage / 2);
    const curS = Number(system.conditions?.stunnedRounds) || 0;
    await actor.update({ "system.conditions.stunned": true, "system.conditions.stunnedRounds": Math.max(curS, stunR) });
    await ChatMessage.create(applyChatMode({
      speaker: { alias: "Система" },
      content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("bolt","#ffbf52")}Оглушить → ${esc(actor.name)}</div>
        <div class="roll-damage-meta">Урон ${rawDamage} − Поглощение ${totalAbsorption} = ${netDamage} (урон заменён на Оглушение)</div>
        <div class="roll-outcome"><span class="roll-failure">Цель Оглушена на <b>${stunR}</b> Ход(ов)</span></div></div>`
    }, chatMode()));
    return { netDamage, stunned: true };
  }

  const currentWounds   = system.wounds?.value    ?? 0;
  const maxWounds       = system.wounds?.max      ?? 0;
  const currentCritical = system.wounds?.critical ?? 0;

  let newWounds   = currentWounds;
  let newCritical = currentCritical;
  let critEffect  = null;
  let gotCritical = false;

  const enableUndo = Boolean(getSetting("enableUndoDamage", true));
  const preDamageSnapshot = (netDamage > 0 && enableUndo) ? captureActorDamageState(actor) : null;
  const actorUpdate = {};

  // Аблативные Раны брони (сверхброня, стр. 235) тратятся РАНЬШЕ настоящих и проверки ухода в минус.
  // Не работают против игнора брони, Unsoakable и Warp Weapon.
  let ablativeLine = "";
  let armorAblativeAbsorbed = 0;
  const pierced = netDamage;
  if (netDamage > 0 && !damageData.ignoreArmor && !unsoakable && !warpSoak) {
    // Незакрытые части (AP «Х» = 0, напр. голова Центуриона) или снятый шлем аблативные Раны не берут.
    const abl = actor.items.find(i => i.type === "armor" && i.system.equipped
      && !(armorKey === "head" && isHelmetOffEffective(i))
      && (Number(i.system.ablative?.value) || 0) > 0 && (Number(i.system[armorKey]) || 0) > 0);
    if (abl) {
      const cur = Number(abl.system.ablative.value) || 0;
      const used = Math.min(cur, netDamage);
      armorAblativeAbsorbed = used;
      if (preDamageSnapshot) {
        const list = Array.isArray(preDamageSnapshot.armorAblative) ? preDamageSnapshot.armorAblative : [];
        if (!list.some(e => e.id === abl.id)) list.push({ id: abl.id, value: cur });
        preDamageSnapshot.armorAblative = list;
      }
      netDamage -= used;
      await abl.update({ "system.ablative.value": cur - used });
      ablativeLine = `Аблативные Раны (${esc(abl.name)}): <b>${cur}</b> → <b>${cur - used}</b>`;
    }
  }

  // Временные аблативные слои (ablativeLayers + ActiveEffect aeAblative) — не поглощают Unsoakable.
  let tempAblativeAbsorbed = 0;
  if (netDamage > 0 && !unsoakable && getSetting("autoAbsorbAblative", true)) {
    const ablRes = consumeAllAblativePools(actor, netDamage);
    if (ablRes.absorbed > 0) {
      tempAblativeAbsorbed = ablRes.absorbed;
      netDamage = ablRes.remainingDamage;
      actorUpdate["flags.warhammer-dbc.ablativeLayers"] = ablRes.nextLayers;
      if (ablRes.absorbedFromAE > 0) {
        actorUpdate["flags.warhammer-dbc.aeAblativeUsed"] = ablRes.nextAeUsed;
      }
      const tempSummary = ablRes.log.map(l => esc(l)).join("<br>");
      ablativeLine = ablativeLine ? `${ablativeLine}<br>${tempSummary}` : tempSummary;
    }
  }

  // Таланты и силовая броня атакующего/цели при уходе Ран в минус (стр. 67, 78, 80; «Наслаждение смертью») — после Аблативных Ран.
  const attackerActor = _resolveDamageAttacker(damageData);
  const paAttackerCrit = attackerActor ? (resolveActorPowerArmour(attackerActor).critDamageBonus || 0) : 0;
  const effCritBonus = critBonus > 0 ? critBonus : paAttackerCrit;
  if (netDamage > 0 && netDamage > (system.wounds?.value ?? 0)) {
    if (effCritBonus) {
      netDamage += effCritBonus;
      const critSrc = (!critBonus && paAttackerCrit > 0) ? "Наслаждение смертью" : "талант / броня атакующего";
      armorNotes.push(`Раны в минус: +${effCritBonus} урона (${critSrc})`);
    }
    if (talentDamageIn(actor).trueGrit) {
      const tbv = system.characteristics?.t?.bonus ?? 0;
      const cur = system.wounds?.value ?? 0;
      const reduced = Math.max(1, netDamage - tbv, cur + 1);
      if (reduced < netDamage) { armorNotes.push(`True Grit: −${netDamage - reduced} урона (T.b, Раны не выше −1)`); netDamage = reduced; }
    }
  }

  if (netDamage > 0) {
    if (currentWounds >= netDamage) {
      // Просто вычитаем раны
      newWounds = currentWounds - netDamage;
    } else {
      // Раны кончились — идём в Отрицательные (Критические)
      const overflow  = netDamage - currentWounds;
      newWounds       = 0;
      newCritical     = currentCritical + overflow;
      gotCritical     = true;

      // Критический эффект по таблице (с учётом critLegMod, напр. Кольчужная Юбка: −2 по ногам от не-Избирательных попаданий).
      const isLegHit = armorKey === "leftLeg" || armorKey === "rightLeg";
      const legCritMod = (isLegHit && !damageData.calledShot) ? (Number(absorption.critLegMod) || 0) : 0;
      let critEffectLevel = newCritical;
      if (legCritMod !== 0) {
        critEffectLevel = Math.max(0, newCritical + legCritMod);
        armorNotes.push(`Защита ног (Крит. Эффект): ${legCritMod > 0 ? "+" : ""}${legCritMod} (ур. ${newCritical} → ${critEffectLevel})`);
      }
      critEffect = critEffectLevel > 0 ? getCriticalEffect(damageType, hitLocation, critEffectLevel) : null;
    }

    actorUpdate["system.wounds.value"] = newWounds;
    actorUpdate["system.wounds.critical"] = newCritical;
    actorUpdate["system.wounds.firstAidUsed"] = false;

    if (resolveActorPowerArmour(actor).pristineActive) {
      armorNotes.push("Первозданная броня повреждена — отметьте «Запятнана»");
    }
  }

  let snapshotEntry = null;
  if (preDamageSnapshot && (netDamage > 0 || tempAblativeAbsorbed > 0 || armorAblativeAbsorbed > 0)) {
    const critGain = Math.max(0, newCritical - currentCritical);
    const woundDrop = Math.max(0, currentWounds - newWounds);
    const totalAblAbsorbed = tempAblativeAbsorbed + armorAblativeAbsorbed;
    const reason = critGain > 0
      ? `Урон: Раны −${woundDrop}, Крит +${critGain}${totalAblAbsorbed ? `, Абл. −${totalAblAbsorbed}` : ""}`
      : netDamage > 0
        ? `Урон: Раны −${woundDrop}${totalAblAbsorbed ? `, Абл. −${totalAblAbsorbed}` : ""}`
        : `Аблативное поглощение (−${totalAblAbsorbed})`;
    const ring = await recordDamageSnapshot(actor, preDamageSnapshot, {
      reason,
      deltaWounds: -woundDrop,
      deltaCritical: critGain,
      weaponName: weaponName || "",
      attackerName: attackerName || ""
    }, { commit: false, returnRing: true });
    if (ring) {
      snapshotEntry = ring.entry;
      actorUpdate["flags.warhammer-dbc.damageUndo"] = ring.next;
    }
  }

  if (Object.keys(actorUpdate).length > 0) {
    await actor.update(actorUpdate, { whAblativeHandled: true, whSkipUndo: true });
  }

  // ── Сообщение в чат ──────────────────────────────────────────────────────
  const rollMode = chatMode();
  const dtLabel  = DAMAGE_TYPES[damageType] || damageType;

  const propNotes = [];
  if (primitive)   propNotes.push("Примитивное: высокотех. AP ×2 (не более +6)");
  if (felling > 0) propNotes.push(`Разящее ${felling}: −Сверхъест. T`);
  if (ignoreShield && !warpSoak && !hasDistortion) propNotes.push("Силовое поле проигнорировано");
  propNotes.push(...armorNotes);

  const armorBreakdown = warpSoak
    ? `<div class="dmg-absorption-detail">
        ${rollIcon("warp","#c98bff")}Варп-Оружие: ${effArmorAP > 0 ? `W.b + AP <b>${effArmorAP}</b> → поглощение <b>${totalAbsorption}</b>` : `игнор брони/T.b — поглощение = W.b <b>${totalAbsorption}</b>`}
        ${propNotes.length ? `<div class="dmg-tb-note">${propNotes.join(" · ")}</div>` : ""}
      </div>`
    : `<div class="dmg-absorption-detail">
        AP брони: <b>${armorAP}</b>
        ${penetration > 0
          ? `− Pen <b>${effectivePenetration}</b>${effectivePenetration !== penetration ? ` (исходный ${penetration})` : ""} = <b>${effArmorAP}</b>`
          : ""}
        + T.b: <b>${tb}</b>
        = Поглощение: <b>${totalAbsorption}</b>
        ${penetration > 0
          ? `<span class="dmg-tb-note">(T.b не игнорируется пробитием)</span>`
          : ""}
        ${propNotes.length ? `<div class="dmg-tb-note">${propNotes.join(" · ")}</div>` : ""}
      </div>`;

  const woundsLine = (ablativeLine ? `${ablativeLine}<br>` : "") + (netDamage > 0
    ? `Раны: <b>${currentWounds}</b> → <b>${newWounds}</b>`
    : ablativeLine ? `Настоящие Раны не тронуты` : `Урон поглощён полностью`);

  // Сус-ан Мембрана (стр. 487): смертельный крит при Ранах не ниже −15 —
  // тест W+30, при успехе вместо смерти замедленная анимация.
  const deadly = Boolean(critEffect && isLethalCritEffect(critEffect));
  const susan  = deadly && newCritical <= 15 && actor.type === "character" && phys.susan;
  // Насмешка Над Жизнью (Нургл, Книга Хаоса): раз в Раунд при падении ниже 0 Ран (не от Свящ./Нестабильности) — T+10 → остаться на 0 Ран.
  const mockery = gotCritical && !sanctified && (
    (actor.type === "daemon" && actor.system.allegiance === "nurgle")
    || actor.items?.some(i => i.type === "trait" && /Mockery of Life|Насмешка Над Жизнью/i.test(i.name))
  );
  // Последствия крита — сразу на цель (Усталость, Оглушение, сбит с ног…), но смерть откладываем до теста Sus-an / Mockery.
  const critFx = critEffect ? await applyCriticalEffects(actor, critEffect, { noDeath: susan || mockery }) : { html: "", rolls: [] };
  const critLine = gotCritical ? `
    <div class="dmg-critical-block">
      <b>Критический урон</b> · отрицательные раны: <b>${newCritical}</b>
      ${critEffect ? `<div class="roll-crit-effect">${critEffect}</div>` : ""}
      ${critFx.html}
      ${susan ? `<button type="button" class="wh-susan-btn" data-actor-id="${esc(actor.id)}" data-actor-uuid="${esc(actor.uuid || "")}" data-token-id="${esc(actor.token?.id || "")}">${rollIcon("heart", "#8fd0ff")}Сус-ан Мембрана: тест W+30</button>` : ""}
      ${mockery ? `<button type="button" class="wh-mockery-btn" data-actor-id="${esc(actor.id)}" data-actor-uuid="${esc(actor.uuid || "")}" data-token-id="${esc(actor.token?.id || "")}" data-lethal="${deadly ? 1 : 0}">${rollIcon("skull", "#8ec957")}Насмешка Над Жизнью: тест T+10 (остаться на 0 Ран)</button>` : ""}
    </div>` : "";

  // Пометка — щит не сработал (для информации в сообщении)
  const shieldFailNote = (shieldResult && !shieldResult.blocked) ? `
    <div class="roll-threshold" style="color:#c07000;">
      Щит не сработал — урон применён
    </div>` : "";

  const whFlags = { damageHandled: true };
  if (snapshotEntry) {
    whFlags.undoRef = { actorUuid: actor.uuid, snapshotId: snapshotEntry.id };
  }

  const messageData = applyChatMode({
    speaker: { alias: "Система" },
    ...(critFx.rolls.length ? { rolls: critFx.rolls } : {}),
    flags: { "warhammer-dbc": whFlags },
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">Урон → ${esc(actor.name)}</div>
        <div class="roll-damage-meta">
          Источник: <b>${esc(attackerName || "?")}</b>${weaponName ? ` (${esc(weaponName)})` : ""}
          · Место: <b>${esc(hitLocation)}</b> · Тип: <b>${esc(dtLabel)}</b> · Урон: <b>${rawDamage}</b>
        </div>
        ${armorBreakdown}
        ${shieldFailNote}
        <div class="roll-damage-section">
          <div class="roll-section-head">Итог</div>
          ${pierced > 0
            ? `<div class="roll-hit-line">
                 <span class="roll-hit-idx">Непоглощённый урон</span>
                 <span class="roll-hit-dmg roll-hit-dmg-bad">${pierced}</span>
               </div>`
            : `<div class="roll-outcome"><span class="roll-success">Урон поглощён (${rawDamage} ≤ ${totalAbsorption})</span></div>`
          }
          <div class="roll-damage-meta">${woundsLine}</div>
        </div>
        ${critLine}
      </div>`
  }, rollMode);

  await ChatMessage.create(messageData);

  // Подавление Регенерации при прохождении урона огнём/кислотой/варпом
  if (netDamage > 0 && getSetting("enableTurnAutomation", true)) {
    const regenReason = sub === "fl"
      ? "fire"
      : sub === "ac"
        ? "acid"
        : warpSoak
          ? "warp"
          : detectRegenSuppressingDamage(messageData.content, null);
    if (regenReason && getRegenerationRating(actor) > 0) {
      await suppressRegeneration(actor, regenReason, game.combat?.round ?? null);
    }
  }

  // Авто-отметка павших (рядовые NPC на 0 Ран или смерть от критического урона;
  // откладывается, если актор ещё должен бросить Sus-an Membrane или Mockery of Life).
  try {
    const deferDeath = Boolean(susan || mockery);
    const died = Boolean(gotCritical && deadly && !deferDeath);
    if (died || (!deferDeath && netDamage > 0 && newWounds <= 0 && actor.system?.minorNpc)) {
      const { maybeMarkDefeated } = await import("./auto-combat.mjs");
      await maybeMarkDefeated(actor, { diedFromCrit: died });
    }
  } catch (e) { console.warn("warhammer-dbc | maybeMarkDefeated:", e); }
  return { netDamage: pierced, woundsAfter: newWounds, criticalAfter: newCritical, blocked: false };
}

// ─── Урон по Орде (стр. 54) ───────────────────────────────────────────────────
// Попадания по Орде всегда в торс. Попадание, пробившее Поглощение Орды,
// снимает 1 Магнитуду (сколько бы урона ни прошло). Доп. попадания: Blast(X),
// Flame, Power Field, Spray (приходят в hordeHits), Опустошительное (X) — +X.
/** Единый расчёт одного попадания по Орде (для одиночного удара и залпа). */
function hordeHit(actor, d) {
  const sys   = actor.system;
  let tb      = sys.characteristics?.t?.bonus ?? 0;
  if ((d.felling || 0) > 0) {
    tb = Math.max(0, tb - Math.min(d.felling, Math.max(0, unnaturalRating(actor, "t"))));
  }
  const absorb = Number(sys.absorption) || 0;          // «Броня + T.b» с листа Орды
  let ap      = Math.max(0, absorb - (sys.characteristics?.t?.bonus ?? 0));
  if (d.primitive && ap > 0) ap += Math.min(ap, 6);
  const effPen = Math.max(0, Number(d.penetration) || 0);
  let soak;
  if (d.unsoakable) {
    soak = 0;
  } else if (d.warpSoak) {
    soak = sys.characteristics?.wp?.bonus ?? 0;
  } else if (d.ignoreArmor) {
    soak = tb;
  } else {
    const effAP = Math.max(0, (d.lance && ap > 20 ? 20 : ap) - effPen);
    soak = effAP + tb;
  }
  const raw   = (Number(d.rawDamage) || 0) * (d.helpless ? 2 : 1);
  const pierced = d.unsoakable ? (raw > 0 || !!d.extreme) : (raw > soak || !!d.extreme);
  // Рукопашник Размера 1+ против Орды существ Размера 0 и меньше: +1 попадание (стр. 54).
  const bigVsSmall = Number.isFinite(d.meleeSize) && d.meleeSize >= 1 && (Number(sys.sizeMod) || 0) <= 0;
  const hits  = 1 + (Number(d.hordeHits) || 0) + (bigVsSmall ? 1 : 0);
  return { raw, soak, pierced, hits, bigVsSmall, magLoss: pierced ? hits + (Number(d.devastating) || 0) : 0 };
}

async function _finalizeHordeDefeat(actor, start, next, broken) {
  if (!(start > 0 && (next <= 0 || broken))) return;
  try {
    const { maybeMarkDefeated } = await import("./auto-combat.mjs");
    await maybeMarkDefeated(actor, { diedFromCrit: next <= 0 });
  } catch (e) { console.warn("warhammer-dbc | horde maybeMarkDefeated:", e); }
}

/** Залп по Орде (несколько попаданий одной атаки) — одна запись и одна карточка. */
export async function applyVolleyToHorde(actor, list) {
  const sys = actor.system;
  const d0 = list[0] || {};
  const rows = list.map(d => ({ d, r: hordeHit(actor, d) }));
  const baseMagLoss = rows.reduce((n, x) => n + x.r.magLoss, 0);
  const atk = _resolveDamageAttacker(d0);
  const paHordeBonus = Number(d0.hordeMagBonus) || (atk ? (resolveActorPowerArmour(atk).hordeMagBonus || 0) : 0);
  const magLoss = baseMagLoss > 0 ? baseMagLoss + paHordeBonus : 0;
  const cur = Number(sys.magnitude?.value) || 0, next = Math.max(0, cur - magLoss);
  if (magLoss) await actor.update({ "system.magnitude.value": next });
  const start = Number(sys.magnitude?.start) || 0;
  const broken = start > 0 && next <= Math.floor(start * 0.25) && !sys.immuneFear;
  const isFlame = list.some(d => String(d.subtype || "").toLowerCase() === "fl" || /огн|flame/i.test(String(d.weaponName || "")));
  await ChatMessage.create(applyChatMode({
    speaker: { alias: "Система" },
    content: `<div class="wh-roll-result">
      <div class="roll-header">Залп → Орда ${esc(actor.name)}</div>
      <div class="roll-damage-meta">Источник: <b>${esc(d0.attackerName || "?")}</b>${d0.weaponName ? ` (${esc(d0.weaponName)})` : ""} · попаданий: <b>${list.length}</b> · Поглощение: <b>${rows[0]?.r.soak ?? 0}</b></div>
      ${rows.map((x, i) => `<div class="roll-hit-line"><span class="roll-hit-idx">#${i + 1}</span><span class="roll-hit-dmg${x.r.pierced ? " roll-hit-dmg-bad" : ""}">${x.r.raw}</span><span class="roll-hit-loc">${x.r.pierced ? `−${x.r.magLoss} Магн.` : "поглощено"}</span></div>`).join("")}
      <div class="roll-outcome">${magLoss ? `<span class="roll-failure">−${magLoss} Магнитуды${paHordeBonus ? ` (вкл. +${paHordeBonus} Наслаждение смертью)` : ""}</span>` : `<span class="roll-success">Залп поглощён</span>`}</div>
      <div class="roll-damage-meta">Магнитуда: <b>${cur}</b> → <b>${next}</b>${start ? ` из ${start}` : ""}</div>
      ${next <= 0 && start ? `<div class="roll-threshold" style="font-weight:bold;">Орда уничтожена.</div>` : broken ? `<div class="roll-threshold" style="color:#ff7a7a;font-weight:bold;">Орда Сломлена (≤25% Магнитуды) и рассыпается.</div>` : ""}
      ${(!sys.immuneFear && start && magLoss >= Math.ceil(start * 0.25)) ? `<div class="roll-threshold">Массивный урон (25%+ за раунд): тест W+Магнитуда, иначе Провалы×3 псих. урона в Магнитуду.</div>` : ""}
      ${(!sys.immuneFear && magLoss > 0 && isFlame) ? `<div class="roll-threshold">Огонь против Орды (стр. 54): тест A+0 или дополнительно −${magLoss} псих. Магнитуды.</div>` : ""}
    </div>`
  }, chatMode()));
  if (magLoss) await _finalizeHordeDefeat(actor, start, next, broken);
}

async function applyDamageToHorde(actor, d) {
  const sys   = actor.system;
  const r     = hordeHit(actor, d);
  const atk   = _resolveDamageAttacker(d);
  const paHordeBonus = Number(d.hordeMagBonus) || (atk ? (resolveActorPowerArmour(atk).hordeMagBonus || 0) : 0);
  const magLoss = r.pierced ? r.magLoss + paHordeBonus : 0;
  const cur   = Number(sys.magnitude?.value) || 0;
  const next  = Math.max(0, cur - magLoss);
  if (magLoss) await actor.update({ "system.magnitude.value": next });
  const start = Number(sys.magnitude?.start) || 0;
  const broken = start > 0 && next <= Math.floor(start * 0.25) && !sys.immuneFear;
  const isFlame = String(d.subtype || "").toLowerCase() === "fl" || /огн|flame/i.test(String(d.weaponName || ""));
  const rollMode = chatMode();
  await ChatMessage.create(applyChatMode({
    speaker: { alias: "Система" },
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">Урон → Орда ${esc(actor.name)}</div>
        <div class="roll-damage-meta">Источник: <b>${esc(d.attackerName || "?")}</b>${d.weaponName ? ` (${esc(d.weaponName)})` : ""} · Урон: <b>${r.raw}</b> · Поглощение: <b>${r.soak}</b></div>
        <div class="roll-outcome">${r.pierced
          ? `<span class="roll-failure">Пробито: −${magLoss} Магнитуды (${r.hits} попад.${r.bigVsSmall ? `, вкл. +1 за Размер` : ""}${d.devastating ? ` + Опустошительное ${d.devastating}` : ""}${paHordeBonus ? ` + ${paHordeBonus} Наслаждение смертью` : ""})</span>`
          : `<span class="roll-success">Урон поглощён</span>`}</div>
        <div class="roll-damage-meta">Магнитуда: <b>${cur}</b> → <b>${next}</b>${start ? ` из ${start}` : ""}</div>
        ${next <= 0 && start ? `<div class="roll-threshold" style="font-weight:bold;">Орда уничтожена.</div>` : broken ? `<div class="roll-threshold" style="color:#ff7a6b;font-weight:bold;">Орда Сломлена (≤25% Магнитуды) и рассыпается.</div>` : ""}
        ${(!sys.immuneFear && start && magLoss >= Math.ceil(start * 0.25)) ? `<div class="roll-threshold">Массивный урон (25%+ за раунд): тест W+Магнитуда, иначе Провалы×3 псих. урона в Магнитуду.</div>` : ""}
        ${(!sys.immuneFear && r.pierced && isFlame) ? `<div class="roll-threshold">Огонь против Орды (стр. 54): тест A+0 или дополнительно −${magLoss} псих. Магнитуды.</div>` : ""}
      </div>`
  }, rollMode));
  if (magLoss) await _finalizeHordeDefeat(actor, start, next, broken);
}

// ─── Ретрансляция: игрок бьёт чужого NPC — урон пишет активный ГМ ────────────
/** Применить урон к токену: свой — сразу, чужой — через активного ГМа (User-флаг релей). */
export async function applyDamageToToken(token, damageData, { attackMessageId = "" } = {}) {
  const doc = token?.document ?? token;
  const actor = token?.actor ?? doc?.actor;
  if (!actor) return false;
  const list = (Array.isArray(damageData) ? damageData : [damageData]).map(d => ({ ...d, targetTokenUuid: doc?.uuid || "" }));
  if (actor.isOwner) {
    await applyDamageList(actor, list);
    return true;
  }
  if (!game.users.activeGM) {
    ui.notifications.warn("Нужен ГМ в игре, чтобы применить урон к чужому персонажу.");
    return false;
  }
  const sent = await sendGmRequest("whApplyDamage", {
    tokenUuid: doc.uuid,
    damageData: list,
    attackMessageId
  });
  if (sent) {
    ui.notifications.info(`Урон отправлен ГМу → ${doc.name}`);
    return true;
  }
  return false;
}
/** Несколько попаданий: Орде — одним залпом, остальным — по очереди. */
async function applyDamageList(actor, list) {
  if (actor.type === "horde" && list.length > 1) return applyVolleyToHorde(actor, list);
  let items = list;
  // Мк III с тыльной бронёй: спрашиваем про заднюю арку 1 раз на весь залп, а не N модальных окон.
  if (actor.type !== "horde" && actor.type !== "vehicle" && list.length > 1 && actor.system?.absorption?.rear) {
    const needsRearPrompt = list.some(d =>
      d.rearAttack === undefined && !d.ignoreArmor && !d.unsoakable && !d.warpSoak
      && d.hitLocation !== "Сочленение / Шея" && d.hitLocation !== "Глаз (Голова)"
    );
    if (needsRearPrompt) {
      const rear = await getDialogV2().confirm({
        window: { title: `Атака по ${actor.name}` },
        classes: ["warhammer-dbc"],
        content: `<p>На цели броня с ослабленным тылом. Залп (${list.length} попад.) пришёл с <b>задней арки 180°</b>?</p>`,
        rejectClose: false
      });
      items = list.map(d => (d.rearAttack === undefined ? { ...d, rearAttack: Boolean(rear) } : d));
    }
  }
  for (const d of items) await applyDamageToActor(actor, d);
}
export function registerDamageRelay() {
  installGmRelay();
  registerGmRequestHandler("whApplyDamage", async (msg, requester) => {
    if (!requester || typeof msg?.tokenUuid !== "string" || !msg.tokenUuid) return;
    const doc = await fromUuid(msg.tokenUuid);
    const actor = doc?.actor;
    const message = msg.attackMessageId ? game.messages?.get(msg.attackMessageId) : null;
    const tokenScene = doc?.parent?.tokens ? doc.parent : null;
    const check = validateDamageRelay({ ...msg, userId: requester.id }, {
      users: game.users,
      actor,
      message,
      combat: game.combat,
      scene: tokenScene ?? canvas?.scene
    });
    if (!check.ok) {
      console.warn(`Warhammer DBC | whApplyDamage отклонён: ${check.reason}`, msg);
      return;
    }
    await applyDamageList(actor, check.hits);
  });
}

/** Токены целей атаки: отмеченные сейчас → сохранённые в карточке → выделенные. */
export function damageCandidates(storedUuids = []) {
  const targets = [...(game.user.targets ?? [])];
  if (targets.length) return targets;
  const stored = (storedUuids || []).map(u => fromUuidSync(u)).filter(Boolean).map(d => d.object ?? d);
  if (stored.length) return stored;
  return canvas.tokens?.controlled ?? [];
}

// ─── Сторона брони техники по взаимному положению (стр. 270) ─────────────────
//  Токен машины «смотрит» вверх при повороте 0°. Лобовая — сектор ±45° вперёд,
//  кормовая — ±45° назад, остальное — борт.
export function vehicleSideFrom(vehToken, fromToken) {
  const v = vehToken?.object ?? vehToken, a = fromToken?.object ?? fromToken;
  if (!v?.center || !a?.center) return "";
  const dx = a.center.x - v.center.x, dy = a.center.y - v.center.y;
  if (!dx && !dy) return "";
  const rot = Number(v.document?.rotation) || 0;
  const ang = Math.atan2(dx, -dy) * 180 / Math.PI;           // 0° — вверх, по часовой
  const rel = ((ang - rot) % 360 + 540) % 360 - 180;          // −180..180
  const abs = Math.abs(rel);
  return abs <= 45 ? "front" : abs >= 135 ? "rear" : "side";
}
const SIDE_RU = { front: "Лобовая", side: "Бортовая", rear: "Кормовая" };

// ─── Диалог применения урона ──────────────────────────────────────────────────
export async function showApplyDamageDialog(damageData, { targets: storedTargets = [], attackMessageId = "" } = {}) {
  const candidates = damageCandidates(storedTargets);

  if (candidates.length === 0) {
    ui.notifications.warn("⚠️ Выберите или отметьте токен цели!");
    return false;
  }

  // Один токен — применяем без диалога
  if (candidates.length === 1) {
    return Boolean(await applyDamageToToken(candidates[0], damageData, { attackMessageId }));
  }

  // Несколько токенов — диалог выбора
  const options = candidates.map((t, i) => {
    const name = t.name ?? t.document?.name ?? `Токен ${i}`;
    return `<option value="${i}">${esc(name)}</option>`;
  }).join("");

  let applied = false;
  await getDialogV2().wait({
    window: { title: "Применить урон к..." },
    classes: ["warhammer-dbc", "dialog", "wh-damage-dialog"],
    position: { width: 340 },
    content: `
      <div style="padding:8px;">
        <div style="margin-bottom:6px;font-size:0.9em;">
          Урон: <b>${esc(damageData.rawDamage)}</b> |
          Место: <b>${esc(damageData.hitLocation)}</b> |
          Тип: <b>${esc(DAMAGE_TYPES[damageData.damageType] || damageData.damageType)}</b>
        </div>
        <select id="dmg-target" name="target" style="width:100%;padding:4px;">
          ${options}
        </select>
      </div>`,
    buttons: [
      {
        action: "apply",
        icon: "fas fa-heart-broken",
        label: "Применить",
        default: true,
        callback: async (_ev, btn) => {
          const idx = parseInt(btn.form?.querySelector("#dmg-target")?.value) || 0;
          applied = Boolean(await applyDamageToToken(candidates[idx], damageData, { attackMessageId }));
        }
      },
      {
        action: "all",
        icon: "fas fa-users",
        label: "Всем",
        callback: async () => {
          let okAny = false;
          for (const token of candidates) {
            if (await applyDamageToToken(token, damageData, { attackMessageId })) okAny = true;
          }
          applied = okAny;
        }
      },
      { action: "cancel", label: "Отмена" }
    ],
    rejectClose: false
  });
  return applied;
}