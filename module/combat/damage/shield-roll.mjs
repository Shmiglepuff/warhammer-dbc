import {modifier as aet} from "../../constants/necrons/runtime.mjs";
import { isShard, shardFor } from "../../necrons/shard.mjs";
import { fieldRating } from "../../necrons/hit.mjs";
// module/combat/damage/shield-roll.mjs
// Бросок активного силового щита при получении непоглощённого урона (DoomBC, стр. 240).

import { fieldModeEffects, fieldSuitFor, builtInArmorShieldFor } from "../../constants/drukhari-armor-fields.mjs";
import { applyShieldOverloadQuality, applyShieldRatingQuality } from "../../constants/quality.mjs";
import { resolveImplantShieldStats } from "../../constants/implant-mechanics.mjs";
import { getModEffects } from "../weapon-mods.mjs";
import { isHandShield, shieldCoversLocation } from "../hand-shield.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { esc } from "../../helpers/html.mjs";

function _iterActorEffects(actor) {
  const ef = actor?.effects;
  if (!ef) return [];
  if (Array.isArray(ef)) return ef;
  if (Array.isArray(ef.contents)) return ef.contents;
  if (typeof ef[Symbol.iterator] === "function") return [...ef];
  return [];
}

function _readActorFlag(actor, key) {
  if (!actor) return undefined;
  if (typeof actor.getFlag === "function") return actor.getFlag("warhammer-dbc", key);
  return actor.flags?.["warhammer-dbc"]?.[key];
}

function _collectFaithShields(actor) {
  const out = [];
  for (const ef of _iterActorEffects(actor)) {
    if (!ef || ef.disabled === true || ef.isSuppressed === true) continue;
    const fm = ef.flags?.["warhammer-dbc"]?.faithMiracle;
    const fs = fm?.faithShield;
    if (!fs || !(Number(fs.rating) > 0)) continue;
    out.push({ effect: ef, miracle: fm, shield: fs });
  }
  return out;
}

// Исключения силовых щитов для Деформирования (Distortion X, Книга Аэльдари #1729)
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

export function modForceFieldCoversZone(zones, armorKey) {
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

function _isOverloadedFlag(item) {
  if (!item) return false;
  if (typeof item.getFlag === "function") return Boolean(item.getFlag("warhammer-dbc", "shieldOverloaded"));
  return Boolean(item.flags?.["warhammer-dbc"]?.shieldOverloaded);
}

function _findActorItemById(actor, id) {
  if (!actor || !id) return null;
  if (typeof actor.items?.get === "function") return actor.items.get(id) || null;
  const list = actor.items?.contents ?? (Array.isArray(actor.items) ? actor.items : []);
  return list.find(i => (i?.id ?? i?._id) === id) || null;
}

/**
 * Выполняет бросок активного щита при получении урона.
 * Возвращает:
 *   { blocked: true, overloaded: boolean } — попадание аннулировано
 *   { blocked: false, overloaded: false }  — щит не сработал
 *   null                                   — нет активного щита
 */
// Квантовый щит корпуса проверяется до поглощения, независимо от обычного поля.
export async function rollQuantumShell(actor, d) {
  if (actor.system?.race !== "necron" || d.rawDamage < 20 || !d.diceCount || d.ignoreShield || d.unsoakable || d.quantumDeflectorUsed) return null;
  const nf = actor.getFlag?.("warhammer-dbc","necron") || actor.flags?.["warhammer-dbc"]?.necron || {};
  const royal = nf.shellId === "royal";
  if (!royal && nf.shellId !== "throne") return null;
  const c = globalThis.game?.combat;
  const stamp = c?.started ? c.id+":"+c.round : "";
  if (stamp && nf.hullShieldRound === stamp) return null;
  if (royal && stamp) {
    const {getTurnBudget,getCombatantForActor,spendReaction} = await import("../auto-combat/budget.mjs");
    const cb = getCombatantForActor(actor);
    if (!cb || !(getTurnBudget(cb).react > 0)) return null;
    const ok = await foundry.applications.api.DialogV2.confirm({window:{title:"Царская оболочка"},
      content:"Потратить реакцию на Квантовый щит корпуса против "+Number(d.rawDamage)+" урона?",rejectClose:false});
    if (!ok) return null;
    const before = getTurnBudget(cb).react;
    const changed = await spendReaction(actor,1);
    if (!changed || getTurnBudget(cb).react >= before) return null;
  }
  if (stamp) await actor.update({"flags.warhammer-dbc.necron.hullShieldRound":stamp});
  const roll = await new Roll("1d10").evaluate();
  const threshold = Number(d.diceCount)+2;
  const success = roll.total < threshold;
  const result = success ? {...d, rawDamage: Math.ceil(d.rawDamage/2),
    penetration:d.meltaDoubled ? (d.basePenetration ?? Math.floor(d.penetration/2)) : d.penetration,
    meltaDoubled:false,melta:false,lance:false,extreme:false,extremeLevel:0} : d;
  const note = "Квантовый щит корпуса ("+roll.total+" < "+threshold+"): "+(success ? "урон "+d.rawDamage+" → "+result.rawDamage+", без Melta, Lance и Extreme" : "пробит");
  if (roll.toMessage) await roll.toMessage({flavor:note});
  return {blocked:false,success,damage:result,note};
}

export async function rollActiveShield(actor, {
  rawDamage = 0, diceCount = 0, necHit = {},
  skipWarp = false,
  warpWeapon = false,
  ignoreDome = false,
  ignoreHandShield = false,
  distortionRating = 0,
  shieldRatingPenalty = 0,
  shieldOverloadBonus = 0,
  armorKey = "",
  rearAttack = false,
  isHereticOrDaemon = undefined,
  autoRollPureFaith = false
} = {}) {
  if (rawDamage && diceCount) {
    const shell = await rollQuantumShell(actor,{...necHit,rawDamage,diceCount});
    if (shell) return shell;
  }
  if (isShard(actor)) {
    const st=shardFor(actor);
    if (st.collapse || st.sealed || necHit.destroyer || Number(necHit.penetration)>=99) return null;
    const toxic=warpWeapon || distortionRating>0 || necHit.force || necHit.antiCtan || (necHit.fromPsy && necHit.psyRating>=4);
    const barrier=[0,40,45,45,50][st.tier]-(toxic?20:0);
    const test=await new Roll("1d100").evaluate();
    if (test.toMessage) await test.toMessage({flavor:"Барьер Некродермиса • 1–"+barrier+(test.total<=barrier?" • отражено":" • пробит")});
    return {blocked:test.total<=barrier,overloaded:false,nature:"barrier"};
  }
  // Ищем самый мощный активный щит (по эффективному рейтингу), включая встроенные щиты имплантов/кибернетики (стр. 240).
  const isDaemonActor = actor.type === "daemon" || actor.type === "demonPrince";
  const sorcerousOff = Boolean(
    typeof actor.getFlag === "function"
      ? actor.getFlag("warhammer-dbc", "sorcerousBarrierOff")
      : actor.flags?.["warhammer-dbc"]?.sorcerousBarrierOff
  );
  const candidates = [];
  const actorItems = actor.items?.contents ?? (Array.isArray(actor.items) ? actor.items : [...(actor.items ?? [])]);
  const qBoost = Number(actor.system?.frameState?.qualityBoost) || 0;
  for (const i of actorItems) {
    if (isDaemonActor && sorcerousOff && i.type === "forcefield" && /Sorcerous Barrier|Чародейский Барьер/i.test(i.name || "")) {
      continue;
    }
    let s = null, p = "system.", qual = "common", impRearMax = 0;
    if (i.type === "forcefield" && i.system.equipped && i.system.status === "active") {
      s = i.system; qual = i.system.quality || "common";
    } else if (
      (i.type === "implant" || i.type === "cybernetic")
      && (typeof i.getFlag === "function" ? i.getFlag("warhammer-dbc", "installed") : i.flags?.["warhammer-dbc"]?.installed)
      && i.system.shield?.status === "active"
    ) {
      // Встроенный щит импланта: учитываем масштабирование (Встроенный Рефрактор, Крылья Элиндраха, Кровососущий Плащ Best #2).
      const impStats = resolveImplantShieldStats(i, qBoost);
      s = impStats ? { ...i.system.shield, ...impStats, currentRating: impStats.ratingMax } : i.system.shield;
      impRearMax = Number(impStats?.rearRatingMax) || 0;
      p = "system.shield.";
      qual = "common";
    }
    if (!s) continue;
    const nat = s.shieldNature || "technological";
    const typ = s.shieldType || "dome";
    if (skipWarp && nat === "warp") continue;
    if (warpWeapon && nat === "technological" && qual === "poor") continue;
    if (ignoreDome && typ === "dome") continue;
    let rawBaseR = (i.type === "forcefield" && !s.isSpecialRating && (Number(s.ratingMax) || 0) > 0 && Number(s.currentRating) === Number(s.ratingMax))
      ? applyShieldRatingQuality(s.ratingMax, s.overloadThreshold || 0, qual, i)
      : (s.currentRating ?? 0);
    if (rearAttack && impRearMax > rawBaseR) {
      rawBaseR = impRearMax;
    }
    const distEval = evaluateDistortionShield({ name: i.name, shieldType: typ, quality: qual, rating: rawBaseR }, distortionRating);
    if (!distEval.exempt) continue;
    candidates.push({ item: i, s, p, qual, effRating: distEval.effectiveRating, distPenalty: distEval.penalty });
  }
  candidates.sort((a, b) => (b.effRating ?? 0) - (a.effRating ?? 0));
  let picked = candidates[0];

  // Чародейский Барьер (Тзинч, Книга Хаоса): не перегружающийся чародейский щит-купол 1–35 (не исключение для Distortion).
  const hasSorcerousBarrier = !skipWarp && !ignoreDome && !(distortionRating > 0)
    && !sorcerousOff
    && ((isDaemonActor && actor.system.allegiance === "tzeentch")
      || actorItems.some(i => i.type === "trait" && /Sorcerous Barrier|Чародейский Барьер/i.test(i.name)));
  if (hasSorcerousBarrier && (!picked || (picked.effRating ?? 0) < 35)) {
    picked = {
      item: { name: "Чародейский Барьер (Тзинч)", update: async () => {} },
      s: { currentRating: 35, overloadThreshold: 0, shieldType: "dome", shieldNature: "warp" },
      p: "", qual: "common", isSynthetic: true, effRating: 35, distPenalty: 0
    };
  }

  // Истинная Форма (Книга Хаоса): сквозной неперегружаемый чародейский щит 1–10.
  // Не игнорируется ignoreDome (сквозной) и является исключением для Distortion (со штрафом −5×X).
  const hasTrueFormShield = !skipWarp && isDaemonActor
    && ((actor.system?.form || "trueForm") === "trueForm");
  if (hasTrueFormShield) {
    const tfDist = evaluateDistortionShield(
      { name: "Истинная Форма (Сквозной щит)", shieldType: "penetrating", quality: "common", rating: 10 },
      distortionRating
    );
    if (tfDist.exempt && tfDist.effectiveRating > 0 && (!picked || (picked.effRating ?? 0) < tfDist.effectiveRating)) {
      picked = {
        item: { name: "Истинная Форма (Сквозной щит 1–10)", update: async () => {} },
        s: { currentRating: 10, overloadThreshold: 0, shieldType: "penetrating", shieldNature: "warp" },
        p: "", qual: "common", isSynthetic: true, effRating: tfDist.effectiveRating, distPenalty: tfDist.penalty
      };
    }
  }

  // Защитное Поле друкхарийской брони (Психокостяной Тканый 1–25/5, Призрачная Броня 1–35/1) — купол, не исключение для Distortion.
  if (!ignoreDome && !(distortionRating > 0) && actor.system?.fieldShield) {
    const fs = actor.system.fieldShield;
    const hasFieldSuit = actorItems.some(i => i.type === "armor" && i.system?.equipped && fieldSuitFor(i));
    const activeFieldArmor = hasFieldSuit
      ? actorItems.find(i => i.type === "armor" && i.system?.equipped && fieldModeEffects(i).shield)
      : actorItems.find(i => i.type === "armor" && i.system?.equipped && (i.system?.fieldMode || i.system?.fieldShield));
    const fieldOverloaded = activeFieldArmor ? _isOverloadedFlag(activeFieldArmor) : Boolean(fs.overloaded);
    const fieldAllowed = hasFieldSuit ? (Boolean(activeFieldArmor) && !fieldOverloaded) : !fieldOverloaded;
    let fRating = Number(fs.ratingMax) || 0;
    // Костяные Крылья (Бичеватель): симбиоз с Призрачной Бронёй (Ghostplate Armor) — ×2 рейтинг (×3 с задней арки 180°).
    const hasBoneWings = actorItems.some(i =>
      (i.type === "implant" || i.type === "cybernetic")
      && i.system?.category === "bioimplant"
      && Boolean(typeof i.getFlag === "function" ? i.getFlag("warhammer-dbc", "installed") : i.flags?.["warhammer-dbc"]?.installed)
      && /bone wings|костян[а-яё]* крыль/i.test(String(i.name || ""))
    );
    const isGhostplate = Boolean(activeFieldArmor && /ghostplate|призрачн[а-яё]*\s+брон/i.test(String(activeFieldArmor.name || "")));
    let boneWingsLabel = "";
    if (hasBoneWings && isGhostplate && fRating > 0) {
      const mult = rearAttack ? 3 : 2;
      const cap = (Number(fs.overload) || 0) > 0 ? 99 : 90;
      fRating = Math.min(cap, fRating * mult);
      boneWingsLabel = rearAttack ? " [Костяные Крылья ×3 тыл]" : " [Костяные Крылья ×2]";
    }
    if (fieldAllowed && fRating > 0 && (!picked || (picked.effRating ?? 0) < fRating)) {
      picked = {
        item: {
          name: `Защитное поле брони (1–${fRating}/${fs.overload ?? 0})${boneWingsLabel}`,
          update: async () => {
            if (activeFieldArmor) {
              const patch = {
                "flags.warhammer-dbc.shieldOverloaded": true,
                "flags.warhammer-dbc.fieldShieldOverloadedAt": Date.now()
              };
              if (hasFieldSuit) patch["system.fieldMode"] = "";
              await activeFieldArmor.update(patch);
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

  // Постоянные встроенные щиты надетой брони (Латы Инкуба, Терминаторы, Звёздное Одеяние, Броня Фортуны, Дреднайт, Доспех Веры).
  const builtInArmorShields = [];
  for (const i of actorItems) {
    if (i.type !== "armor" || !i.system?.equipped) continue;
    const bsh = builtInArmorShieldFor(i, actor);
    if (bsh) builtInArmorShields.push(bsh);
  }
  for (const bsh of builtInArmorShields) {
    if (skipWarp && bsh.shieldNature === "warp") continue;
    if (ignoreDome && bsh.shieldType === "dome") continue;
    if (bsh.zones === "head" && (armorKey !== "head" || rearAttack)) continue;
    const bRating = Number(bsh.ratingMax) || 0;
    if (bRating <= 0) continue;
    const bDist = evaluateDistortionShield({
      name: bsh.name,
      shieldType: bsh.shieldType,
      quality: "common",
      rating: bRating
    }, distortionRating);
    if (!bDist.exempt) continue;
    if (bDist.effectiveRating > 0 && (!picked || (picked.effRating ?? 0) < bDist.effectiveRating)) {
      const ovVal = Number(bsh.overloadThreshold) || 0;
      picked = {
        item: { name: `${bsh.name} (1–${bRating}/${ovVal || "−"})`, update: async () => {} },
        s: {
          currentRating: bRating,
          overloadThreshold: ovVal,
          shieldType: bsh.shieldType,
          shieldNature: bsh.shieldNature
        },
        p: "", qual: "common", isSynthetic: true, effRating: bDist.effectiveRating, distPenalty: bDist.penalty
      };
    }
  }

  // Щитовые модификации экипированного оружия: Брутальное Экранирование (дефлектор 1–25/–) и Решетка Щита (купол 1–35/– в защитной стойке).
  const inDefensiveStance = actor.system?.meleeStance === "defensive" || actor.system?.meleeStance === "covering";
  for (const w of actorItems) {
    if (w.type !== "weapon" || !w.system?.equipped) continue;
    const wFx = getModEffects(actor, w);
    if ((Number(wFx.shieldDeflector) || 0) > 0 && !ignoreHandShield) {
      const covers = !armorKey || (isHandShield(w) ? shieldCoversLocation(actor, w, armorKey) : (Number(actor.system?.shieldArmor?.[armorKey]) || 0) > 0);
      if (covers) {
        const dRating = Number(wFx.shieldDeflector) || 0;
        const dDist = evaluateDistortionShield({ name: `Брутальное Экранирование (${w.name})`, shieldType: "deflector", quality: "common", rating: dRating }, distortionRating);
        if (dDist.exempt && dDist.effectiveRating > 0 && (!picked || (picked.effRating ?? 0) < dDist.effectiveRating)) {
          picked = {
            item: { name: `Брутальное Экранирование — ${w.name} (1–${dRating}/−)`, update: async () => {} },
            s: { currentRating: dRating, overloadThreshold: 0, shieldType: "deflector", shieldNature: "technological" },
            p: "", qual: "common", isSynthetic: true, effRating: dDist.effectiveRating, distPenalty: dDist.penalty
          };
        }
      }
    }
    if ((Number(wFx.defensiveDomeShield) || 0) > 0 && inDefensiveStance && !ignoreDome) {
      const gRating = Number(wFx.defensiveDomeShield) || 0;
      const gDist = evaluateDistortionShield({ name: `Решетка Щита (${w.name})`, shieldType: "dome", quality: "common", rating: gRating }, distortionRating);
      if (gDist.exempt && gDist.effectiveRating > 0 && (!picked || (picked.effRating ?? 0) < gDist.effectiveRating)) {
        picked = {
          item: { name: `Решетка Щита — ${w.name} (1–${gRating}/−)`, update: async () => {} },
          s: { currentRating: gRating, overloadThreshold: 0, shieldType: "dome", shieldNature: "technological" },
          p: "", qual: "common", isSynthetic: true, effRating: gDist.effectiveRating, distPenalty: gDist.penalty
        };
      }
    }
  }

  // Психическое силовое поле (Психический Барьер, Мрачная Форма, Нимб Молний и др.).
  const psyFF = actor.system?.psyForceField || actor.system?.derived?.psyForceField;
  if (psyFF) {
    const psyShieldType = psyFF.shieldType || "dome";
    const psyItem = psyFF.sourceId ? _findActorItemById(actor, psyFF.sourceId) : null;
    const psyOverloaded = Boolean(psyItem && _isOverloadedFlag(psyItem));
    if (!psyOverloaded && !(ignoreDome && psyShieldType === "dome")) {
      const psyNature = psyFF.nature === "technological" ? "technological" : "warp";
      if (!skipWarp || psyNature !== "warp") {
        const pRating = Number(psyFF.rating) || 0;
        const pOverload = Math.max(0, Number(psyFF.overloadThreshold) || 0);
        const pDist = evaluateDistortionShield({
          name: psyFF.label || "Психический щит",
          shieldType: psyShieldType,
          quality: "common",
          rating: pRating
        }, distortionRating);
        if (pDist.exempt && pRating > 0 && (!picked || (picked.effRating ?? 0) < pDist.effectiveRating)) {
          picked = {
            item: {
              name: `${psyFF.label || "Психический щит"} (1–${pRating}${pOverload ? `/${pOverload}` : ""})`,
              update: async () => {
                if (psyItem && typeof psyItem.update === "function") {
                  await psyItem.update({
                    "flags.warhammer-dbc.shieldOverloaded": true,
                    "flags.warhammer-dbc.shieldOverloadedAt": Date.now()
                  });
                }
              }
            },
            s: { currentRating: pRating, overloadThreshold: pOverload, shieldType: psyShieldType, shieldNature: psyNature },
            p: "", qual: "common", isSynthetic: true, effRating: pDist.effectiveRating, distPenalty: pDist.penalty
          };
        }
      }
    }
  }

  // Технологическое силовое поле от Техночудес (Вольтагейст Щит / Капелла — не Варп, без перегрузки по умолчанию).
  const techFF = actor.system?.techForceField || actor.system?.derived?.techForceField;
  if (techFF) {
    const techShieldType = techFF.shieldType || "dome";
    const techItem = techFF.sourceId ? _findActorItemById(actor, techFF.sourceId) : null;
    const techOverloaded = Boolean(techItem && _isOverloadedFlag(techItem));
    if (!techOverloaded && !(ignoreDome && techShieldType === "dome")) {
      const techNature = techFF.nature === "warp" ? "warp" : "technological";
      if (!skipWarp || techNature !== "warp") {
        const tRating = Number(techFF.rating) || 0;
        const tOverload = Math.max(0, Number(techFF.overloadThreshold) || 0);
        const tDist = evaluateDistortionShield({
          name: techFF.label || "Техно-щит",
          shieldType: techShieldType,
          quality: "common",
          rating: tRating
        }, distortionRating);
        if (tDist.exempt && tRating > 0 && (!picked || (picked.effRating ?? 0) < tDist.effectiveRating)) {
          picked = {
            item: {
              name: `${techFF.label || "Техно-щит"} (1–${tRating}${tOverload ? `/${tOverload}` : ""})`,
              update: async () => {
                if (techItem && typeof techItem.update === "function") {
                  await techItem.update({
                    "flags.warhammer-dbc.shieldOverloaded": true,
                    "flags.warhammer-dbc.shieldOverloadedAt": Date.now()
                  });
                }
              }
            },
            s: { currentRating: tRating, overloadThreshold: tOverload, shieldType: techShieldType, shieldNature: techNature },
            p: "", qual: "common", isSynthetic: true, effRating: tDist.effectiveRating, distPenalty: tDist.penalty
          };
        }
      }
    }
  }

  // Силовые поля от модификаций надетой брони (absorption.modForceFields).
  const modFields = Array.isArray(actor.system?.absorption?.modForceFields)
    ? actor.system.absorption.modForceFields
    : [];
  for (const mff of modFields) {
    if (!mff || !modForceFieldCoversZone(mff.zones, armorKey)) continue;
    const modItem = mff.sourceId ? _findActorItemById(actor, mff.sourceId) : null;
    if (modItem && (_isOverloadedFlag(modItem) || (modItem.system?.activatable && !modItem.system?.active))) continue;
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
        item: {
          name: `${mff.name || "Поле модификации"} (1–${rawRating}${ov ? `/${ov}` : ""})`,
          update: async () => {
            if (modItem && typeof modItem.update === "function") {
              const modPatch = {
                "flags.warhammer-dbc.shieldOverloaded": true,
                "flags.warhammer-dbc.shieldOverloadedAt": Date.now()
              };
              if (modItem.system?.activatable) modPatch["system.active"] = false;
              await modItem.update(modPatch);
            }
          }
        },
        s: { currentRating: rawRating, overloadThreshold: ov, shieldType, shieldNature },
        p: "", qual: "common", isModField: true, effRating: mDist.effectiveRating, distPenalty: mDist.penalty
      };
    }
  }
  // Божественные щиты от Чудес Веры (Щит Веры 1–45/—, Чистая Вера 1–50/—):
  // божественная природа — НЕ игнорируются Sanctified (skipWarp), НЕ перегружаются, НЕ купол (игнорируют ignoreDome),
  // Щит Веры НЕ гасится нуль-полем; свободны от штрафа Distortion.
  const inNullField = Boolean(actor.system?.conditions?.nullField);
  const faithShieldEntries = _collectFaithShields(actor);
  let pureFaithCandidate = null;
  for (const { effect, shield: fs } of faithShieldEntries) {
    const fRating = Math.max(0, Number(fs.rating) || 0);
    if (fRating <= 0) continue;
    if (inNullField && !fs.ignoresNullField) continue;
    const fType = fs.shieldType || "deflector";
    const fNature = fs.nature || "divine";
    if (fs.requiresTest) {
      if (!pureFaithCandidate || fRating > pureFaithCandidate.rating) {
        pureFaithCandidate = { effect, fs, rating: fRating, shieldType: fType, shieldNature: fNature };
      }
      continue;
    }
    if (!picked || (picked.effRating ?? 0) < fRating) {
      picked = {
        item: { name: `${fs.label || effect.name || "Щит Веры"} (1–${fRating}/—)`, update: async () => {} },
        s: { currentRating: fRating, overloadThreshold: 0, shieldType: fType, shieldNature: fNature },
        p: "", qual: "common", isSynthetic: true, isDivineFaith: true, effRating: fRating, distPenalty: 0
      };
    }
  }

  // Чистая Вера (II Круг): 1/раунд, только против Еретика или Демона, требует успеха теста W+0.
  let pureFaithFailed = false;
  if (pureFaithCandidate && (!picked || (picked.effRating ?? 0) < pureFaithCandidate.rating)) {
    const { effect, fs, rating: pfRating, shieldType: pfType, shieldNature: pfNature } = pureFaithCandidate;
    const combat = globalThis.game?.combat;
    const curRound = combat?.started ? (Number(combat.round) || 0) : null;
    const usedRound = _readActorFlag(actor, "pureFaithUsedRound");
    const alreadyUsedThisRound = Boolean(
      fs.oncePerRound
      && curRound !== null
      && usedRound !== undefined
      && usedRound !== null
      && Number(usedRound) === curRound
    );
    if (!alreadyUsedThisRound && isHereticOrDaemon !== false) {
      let allowPureFaith = Boolean(isHereticOrDaemon === true || autoRollPureFaith);
      if (!allowPureFaith) {
        const confirmFn = globalThis.foundry?.applications?.api?.DialogV2?.confirm;
        if (typeof confirmFn === "function") {
          allowPureFaith = Boolean(await confirmFn({
            window: { title: `${fs.label || "Чистая Вера"} — Божественный дефлектор (1–${pfRating}/—)`, icon: "fa-solid fa-shield-halved" },
            classes: ["warhammer-dbc"],
            rejectClose: false,
            content: `<p>Атака от <b>Еретика или Демона</b>? Пройти тест <b>W${(Number(fs.testMod) || 0) >= 0 ? `+${Number(fs.testMod) || 0}` : Number(fs.testMod)}</b> ради божественного дефлектора <b>1–${pfRating}/—</b> (1/раунд, без Реакции)?</p>`
          }));
        } else {
          // Без интерактивного диалога (headless / тесты) выполняем проверку W+0 автоматически.
          allowPureFaith = true;
        }
      }
      if (allowPureFaith) {
        const testChar = String(fs.testChar || "wp").toLowerCase();
        const testMod = Number(fs.testMod) || 0;
        const charTotal = Number(actor.system?.characteristics?.[testChar]?.total ?? actor.system?.characteristics?.[testChar]?.base) || 0;
        const thr = charTotal + testMod;
        const wpRoll = await new Roll("1d100").evaluate();
        const wpRes = evalTest(wpRoll.total, thr, testOpts(actor, testChar));
        if (fs.oncePerRound && curRound !== null) {
          try {
            if (typeof actor.setFlag === "function") await actor.setFlag("warhammer-dbc", "pureFaithUsedRound", curRound);
            else if (typeof actor.update === "function") await actor.update({ "flags.warhammer-dbc.pureFaithUsedRound": curRound });
          } catch { /* ignore flag write failure on synthetic actor */ }
        }
        if (wpRes.success) {
          picked = {
            item: { name: `${fs.label || effect.name || "Чистая Вера"} (1–${pfRating}/— · W+0: ${wpRoll.total}/${thr})`, update: async () => {} },
            s: { currentRating: pfRating, overloadThreshold: 0, shieldType: pfType, shieldNature: pfNature },
            p: "", qual: "common", isSynthetic: true, isDivineFaith: true, effRating: pfRating, distPenalty: 0
          };
        } else {
          pureFaithFailed = true;
          await ChatMessage.create(applyChatMode({
            speaker: { alias: "Система" },
            content: `
              <div class="wh-roll-result wh-shield-roll">
                <div class="roll-header">${esc(fs.label || "Чистая Вера")}: тест W${testMod >= 0 ? `+${testMod}` : testMod} провален</div>
                <div class="roll-threshold">Порог W: <b>${thr}</b> · Бросок: <b>${wpRoll.total}</b></div>
                <div class="roll-outcome"><span class="roll-failure">Божественный дефлектор 1–${pfRating}/— не проявился против этой атаки.</span></div>
              </div>`,
            rolls: [wpRoll],
            sound: CONFIG.sounds.dice
          }, chatMode()));
        }
      }
    }
  }
  // Отдельное поле династии.
  const necFlags = (typeof actor.getFlag === "function" ? actor.getFlag("warhammer-dbc", "necron") : actor.flags?.["warhammer-dbc"]?.necron) || {};
  const necDyn = String(necFlags.dynasty || "").toLowerCase();
  if (actor.system?.race === "necron" && necDyn === "szarekhan") {
    const qRating = 20;
    const qName = "Врождённый Дефлектор · Сарехан (1–20/—)";
    const szDist = evaluateDistortionShield(
      { name: qName, shieldType: "deflector", quality: "common", rating: qRating },
      distortionRating
    );
    if (szDist.exempt && szDist.effectiveRating > 0 && (!picked || (picked.effRating ?? 0) < szDist.effectiveRating)) {
      picked = {
        item: { name: qName, update: async () => {} },
        s: { currentRating: qRating, overloadThreshold: 0, shieldType: "deflector", shieldNature: "technological", book: "necrons" },
        p: "", qual: "common", isSynthetic: true, effRating: szDist.effectiveRating, distPenalty: szDist.penalty
      };
    }
  }

  if (!picked) return pureFaithFailed ? { blocked: false, overloaded: false, pureFaithFailed: true } : null;

  const { item: shieldItem, s, p, qual, effRating, distPenalty = 0 } = picked;
  const rawBaseRating = effRating ?? (s.currentRating ?? 0);
  const penAbs        = Math.abs(Number(shieldRatingPenalty) || 0);
  const rating = rawBaseRating<=Number(necHit?.cutShield||0)?0:Math.min(aet(actor,"fieldCap")||100,fieldRating(rawBaseRating-penAbs, shieldItem.name, {...necHit,necronField:s.book==="necrons"}));
  if (rating <= 0 && (necHit.hyperphase || necHit.voidSever || necHit.transdimensional)) return null;
  const necronNoOverload = Boolean(
    (s.book === "necrons" || Number(s.overloadThreshold) === 0)
    && (actor.system?.race === "necron" || (Number(actor.getFlag?.("warhammer-dbc", "necrosmithStage")) || 0) >= 5)
  );
  const baseThreshold = (necronNoOverload ? 0 : applyShieldOverloadQuality(s.overloadThreshold ?? 0, qual, shieldItem)) + (shieldItem?.flags?.["warhammer-dbc"]?.unstable?5:0);
  const ovBonus       = Math.max(0, Number(shieldOverloadBonus) || 0);
  const threshold     = baseThreshold > 0 ? Math.min(100, baseThreshold + ovBonus) : 0;
  const shieldType    = s.shieldType || "dome";
  const shieldNature  = s.shieldNature || "technological";

  const roll = await new Roll("1d100").evaluate();
  const rv   = roll.total;
  const rollMode = chatMode();

  // Бросок ≤ рейтинг → удар аннулирован; порог перегрузки — подмножество успеха.
  const blocked    = rv <= rating;
  const overloaded = blocked && threshold > 0 && rv <= threshold;

  if (overloaded) {
    if (picked.isFieldArmor || picked.isModField || picked.isSynthetic) {
      await shieldItem.update({});
    } else {
      const ovPatch = { [p + "status"]: "overloaded" };
      // Поле equipped принадлежит только forcefield (не system.shield у импланта/кибернетики).
      if (shieldItem.type === "forcefield") ovPatch["system.equipped"] = false;
      if (!s.isSpecialRating) ovPatch[p + "currentRating"] = 0;
      await shieldItem.update(ovPatch);
    }
  }

  const typeLabels   = { dome: "Купол", deflector: "Дефлект.", penetrating: "Сквозной" };
  const natureLabels = { technological: "Технологический", warp: "Чародейский", divine: "Божественный" };
  const typeLabel    = typeLabels[shieldType]    ?? shieldType;
  const natureLabel  = natureLabels[shieldNature] ?? shieldNature;

  let resultLabel;
  let resultClass;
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

  const messageData = applyChatMode({
    speaker: { alias: "Система" },
    ...(blocked && globalThis.game?.combat?.started && actor.uuid ? {flags:{"warhammer-dbc":{
      shieldBlock:{combat:game.combat.id,round:game.combat.round,target:actor.uuid}
    }}} : {}),
    content: `
      <div class="wh-roll-result wh-shield-roll">
        <div class="roll-header">
          ${overloaded ? "Щит поглотил удар и перегрузился" : blocked ? "Щит поглотил удар" : "Бросок щита"}: ${esc(shieldItem.name)}
        </div>
        <div class="roll-threshold">
          Порог: <b>${rating}</b>${distPenalty > 0 ? ` (Деформирование −${distPenalty})` : ""}${penAbs > 0 ? ` (Мод/боеприпас −${penAbs})` : ""}
          ${threshold > 0 ? ` · Перегрузка ≤ <b>${threshold}</b>${ovBonus > 0 ? ` (+${ovBonus})` : ""}` : ""}
          · Тип: <b>${typeLabel}</b> · Природа: <b>${natureLabel}</b>
        </div>
        <div class="roll-dice">Бросок: <b>${rv}</b></div>
        <div class="roll-outcome">
          <span class="${resultClass}">${resultLabel}</span>
        </div>
        ${overloaded ? `
        <div class="roll-threshold" style="color:var(--wh-warn, #f2b84b);">
          Щит нуждается в обслуживании перед повторным использованием.
        </div>` : ""}
      </div>`,
    rolls: [roll],
    sound: CONFIG.sounds.dice
  }, rollMode);

  await ChatMessage.create(messageData);

  return { blocked, overloaded, ...(String(shieldItem.name).startsWith("Хронометрический щит")?{chrono:true}:{}) };
}
