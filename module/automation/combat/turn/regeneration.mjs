import { modifier as aet } from "../../../constants/necrons/runtime.mjs";
import { isShard, shardFor } from "../../../necrons/shard.mjs";
import { suppressed as weaponSuppressed } from "../../../necrons/hit.mjs";
import { reconstruct, combatKey, necronData } from "../../../necrons/reconstruction.mjs";
import { bloodPenalty } from "../../../helpers/elite-blood.mjs";
// module/automation/combat/turn/regeneration.mjs
// Автоматизация черты Regeneration (X) / Haemonculus regen:
// вычисление рейтинга, структурированное и HTML-определение подавления огнём/кислотой/варпом,
// тик Регенерации на начале хода и очистка устаревшего подавления даже при полных Ранах.

import {
  NS,
  MODULE_ID,
  getFlag,
  setFlag,
  unsetFlag,
  getAutoFlag,
  findItemsBySlugOrPattern,
  extractTraitRating,
  evaluateDice
} from "../../core/utils.mjs";
import { evalD100Test } from "../../core/rules-math.mjs";
import { actorHasUndying, isUndyingExpired, clearStaleUndyingFlags } from "./undying.mjs";

const FLAG_REGEN_SUPPRESSED = "regenSuppressed";

/** Применить плоский словарь обновлений `updates` к актору (через actor.update или прямую мутацию в тестах). */
export async function applyActorUpdates(actor, updates, { dryRun = false } = {}) {
  if (dryRun || !actor || !updates || Object.keys(updates).length === 0) return;
  if (typeof actor.update === "function") {
    await actor.update(updates, { whSkipUndo: true, wdaSkipUndo: true, whAblativeHandled: true });
    return;
  }
  for (const [dotPath, val] of Object.entries(updates)) {
    const parts = dotPath.split(".");
    let cur = actor;
    for (let i = 0; i < parts.length - 1; i++) {
      const k = parts[i];
      if (cur[k] == null || typeof cur[k] !== "object") cur[k] = {};
      cur = cur[k];
    }
    cur[parts[parts.length - 1]] = val;
  }
}

/** Удалить `<div class="...">...</div>` с произвольной вложенностью внутренних `<div>`. */
function stripDivBlocksByClass(html, classNames) {
  let out = String(html || "");
  if (!out || !classNames?.length) return out;
  const openRe = new RegExp(`<div\\b[^>]*class="[^"]*\\b(?:${classNames.join("|")})\\b[^"]*"[^>]*>`, "gi");
  let safety = 0;
  while (safety++ < 32) {
    openRe.lastIndex = 0;
    const m = openRe.exec(out);
    if (!m) break;
    const startIdx = m.index;
    let pos = startIdx + m[0].length;
    let depth = 1;
    const tagRe = /<(\/?)div\b[^>]*>/gi;
    tagRe.lastIndex = pos;
    let endIdx = out.length;
    while (depth > 0) {
      const tm = tagRe.exec(out);
      if (!tm) {
        endIdx = out.length;
        break;
      }
      if (tm[1] === "/") depth -= 1;
      else depth += 1;
      if (depth === 0) endIdx = tm.index + tm[0].length;
    }
    out = out.slice(0, startIdx) + " " + out.slice(endIdx);
  }
  return out;
}

/** Проверить структурированные данные урона (без парсинга HTML). */
function detectFromStructuredDamage(data) {
  if (!data || typeof data !== "object") return null;
  if (data.netDamage !== undefined && data.netDamage !== null && !(Number(data.netDamage) > 0)) {
    return null;
  }
  const sub = String(data.subtype || "").trim().toLowerCase();
  if (sub === "fl" || sub === "fire" || sub === "flame") return "fire";
  if (sub === "ac" || sub === "acid" || sub === "corrosive") return "acid";
  if (sub === "warp") return "warp";

  if (data.warpSoak) return "warp";
  if (data.melta) return "fire";

  const dt = String(data.damageType || "").trim().toLowerCase();
  if (dt === "warp") return "warp";

  const props = Array.isArray(data.weaponProps) ? data.weaponProps : [];
  for (const p of props) {
    const pk = String(typeof p === "string" ? p : (p?.key || "")).trim().toLowerCase();
    if (pk === "warpweapon" || pk === "warp-weapon") return "warp";
    if (pk === "flame" || pk === "melta" || pk === "inferno") return "fire";
    if (pk === "acid" || pk === "corrosive") return "acid";
  }
  return null;
}

/** Проверить наличие черты Reanimation Protocols / Живой Металл (Liber Aeternum). */
export function actorHasReanimationProtocols(actor) {
  if (!actor) return false;
  if (actor.system?.race === "necron") return true;
  return findItemsBySlugOrPattern(actor, {
    slug: "reanimationProtocols",
    pattern: /Reanimation\s*Protocol|Реанимационн[а-яё]*\s+Протокол|Живой\s+Металл|Living\s+Metal/i,
    types: ["trait", "ability"]
  }).length > 0;
}

/** Получить рейтинг Регенерации: Math.max(черта Regeneration (X), haemActive.regen, implantRegen). */
export function getRegenerationRating(actor) {
  if (!actor) return 0;
  const traitItems = findItemsBySlugOrPattern(actor, {
    slug: "regeneration",
    pattern: /^(?:Regeneration|Регенерация)(?![\p{L}\d_])/iu,
    types: ["trait", "ability", "mutation"]
  });
  let traitRating = 0;
  for (const it of traitItems) {
    if (/Wraithbone/i.test(String(it.name || ""))) continue;
    const r = Math.max(1, extractTraitRating(it, 1));
    traitRating = Math.max(traitRating, r);
  }
  const haemRegen = Math.max(0, Number(actor.system?.haemActive?.regen) || 0);
  const implantRegen = Math.max(0, Number(actor.system?.implantRegen) || 0);
  return Math.max(traitRating, haemRegen, implantRegen);
}

/** Выставить флаг подавления Регенерации (после урона огнём/кислотой/варпом). */
export async function suppressRegeneration(actor, reason = "fire", round = null) {
  if (!actor) return null;
  const payload = { active: true, reason: String(reason || "fire"), round, ts: Date.now() };
  await setFlag(actor, MODULE_ID, FLAG_REGEN_SUPPRESSED, payload);
  return payload;
}

/** Снять флаг подавления Регенерации. */
export async function clearRegenerationSuppression(actor) {
  if (!actor) return;
  await unsetFlag(actor, MODULE_ID, FLAG_REGEN_SUPPRESSED);
}

const EXPLICIT_PHYSICAL_TYPE_RE = /Тип\s*:\s*(?:<[^>]+>)*\s*(?:Ударн|Разрывн|Взрывн|Impact|Rending|Explosive)/i;
const DEDICATED_ELEMENTAL_WEAPON_RE = /Огнем[ёе]т|Мельта|Инферно|Кислот|Коррози|\bFlamer\b|\bMelta\b|\bInferno\b|\bAcid\b|\bCorros/i;

/**
 * Определить по структурированному объекту `{ damageType, subtype, weaponProps, netDamage }`
 * либо по HTML карточки урона (+ опциональному ChatMessage), подавляет ли этот урон Регенерацию (огонь/кислота/варп).
 * Игнорирует 0 непоглощённого урона / 0 урона в раны, вырезает заголовок (`roll-header`),
 * блок поглощения/брони, имя атакующего и имена обычного оружия, чтобы слова «Огонь»/«Fire»
 * в имени цели/атакующего/меча не вызывали ложного подавления.
 * @returns {"fire"|"acid"|"warp"|null}
 */
export function detectRegenSuppressingDamage(htmlText, message = null) {
  // 1. Структурированный вызов напрямую: detectRegenSuppressingDamage({ damageType, subtype, weaponProps, netDamage })
  if (htmlText && typeof htmlText === "object") {
    return detectFromStructuredDamage(htmlText);
  }

  const txt = String(htmlText || message?.content || "");
  if (!txt) return null;
  if (!/Непоглощённый урон/i.test(txt)) return null;

  // Проверяем, что непоглощённый урон / урон в раны строго > 0
  const netMatch = txt.match(/Непоглощённый\s+урон(?:<\/[^>]+>|<[^>]+>|\s|:)*(-?\d+)/i);
  if (netMatch && !(Number(netMatch[1]) > 0)) return null;
  const woundsMatch = txt.match(/Урон\s+в\s+раны(?:<\/[^>]+>|<[^>]+>|\s|:)*(-?\d+)/i);
  if (woundsMatch && !(Number(woundsMatch[1]) > 0)) return null;

  if (message) {
    const dmgFlag = getFlag(message, NS, "damage");
    if (dmgFlag && typeof dmgFlag === "object") {
      const structured = detectFromStructuredDamage(dmgFlag);
      if (structured) return structured;
    }
    const atkFlag = getFlag(message, NS, "attack");
    const sub = String(atkFlag?.opts?.subtype || atkFlag?.subtype || "").trim().toLowerCase();
    if (sub === "fl") return "fire";
    if (sub === "ac") return "acid";
    if (atkFlag?.opts?.warpSoak || atkFlag?.warpSoak) return "warp";
  }

  if (/Варп-Оружие|\bWarp\s*Weapon\b/i.test(txt)) return "warp";

  const hasExplicitPhysicalType = EXPLICIT_PHYSICAL_TYPE_RE.test(txt);

  let sanitized = stripDivBlocksByClass(txt, ["roll-header", "dmg-absorption-detail", "dmg-critical-block"])
    .replace(/Источник\s*:\s*<b>[\s\S]*?<\/b>(\s*\(([^)]*)\))?/gi, (_m, parenPart, weaponName) => {
      // Если в карточке явно указан физический Тип урона — имя оружия всегда вырезаем.
      if (hasExplicitPhysicalType || !weaponName) return "Источник:";
      // Без явного Типа сохраняем в скобках только профильные огнемёт/мельта/инферно/кислотные виды оружия,
      // но вырезаем кастомные мечи/болтеры со словами «Огонь» / «Fire» в названии.
      return DEDICATED_ELEMENTAL_WEAPON_RE.test(weaponName) ? `Источник:${parenPart}` : "Источник:";
    })
    .replace(/Мукраноид[^\n<·]*/gi, " ")
    .replace(/AP\s*брони[^\n<]*/gi, " ")
    .replace(/Поглощение\s*:[^\n<]*/gi, " ");

  if (/Кислот|Коррози|\bAcid\b|\bCorros|\(Ac\)/i.test(sanitized)) return "acid";
  if (/Горение|Огнем[ёе]т|Мельта|Инферно|Пиромант|Плазм[^\n<]*огн|Огонь|Пламя|\bFlame\b|\bFlamer\b|\bMelta\b|\bInferno\b|\bFire\b|E\(Fl\)/i.test(sanitized)) {
    return "fire";
  }
  return null;
}

/**
 * Обработать тик Регенерации в начале хода актора.
 * Очищает устаревший флаг `regenSuppressed` даже если Раны уже на максимуме.
 */
export async function resolveRegenerationTick(actor, opts = {}) {
  const prevWounds = Number(actor?.system?.wounds?.value) || 0;
  const maxWounds = Number(actor?.system?.wounds?.max) || 0;
  const prevCritical = Number(actor?.system?.wounds?.critical) || 0;
  const baseRating = getRegenerationRating(actor);
  const hasReanimation = actorHasReanimationProtocols(actor);
  const isNecron = actor?.system?.race === "necron";
  const rating = baseRating;
  if (isShard(actor)) {
    const state = shardFor(actor);
    const combat = globalThis.game?.combat;
    if (!prevWounds || prevWounds>=maxWounds || state.collapse || state.sealed || state.blocked ||
        (combat?.started && combat.id===state.pauseId && combat.round<=state.pauseEnd)) return {triggered:false,updates:{},healed:0};
    const amount = await evaluateDice(["","1d5+2","1d10","1d10+4","1d10+6"][state.tier],opts);
    const healed = Math.min(maxWounds-prevWounds,amount.total);
    const updates = {"system.wounds.value":prevWounds+healed};
    await applyActorUpdates(actor,updates,opts);
    return {triggered:true,success:true,prevWounds,nextWounds:prevWounds+healed,healed,updates,rollObj:amount.roll,note:"Регенерация К’Тан +"+healed};
  }
  if (isNecron && prevWounds <= 0 && maxWounds > 0) return reconstruct(actor,opts);
  if (aet(actor,"noRegen") || weaponSuppressed(actor,"void") || weaponSuppressed(actor,"bio")) return {triggered:false,healed:0,updates:{},note:"Восстановление подавлено оружием."};
  if (isNecron && (necronData(actor).evacuated || (combatKey() && necronData(actor).lastMetal === combatKey()))) return {triggered:false,healed:0,updates:{}};
  // Авто-Живой Металл для Некронов (Liber Aeternum, Гл. I: 1d5 / 1d5+2 / 1d10 без теста, кап +4, блок антирегена).
  if (isNecron && prevWounds > 0 && prevWounds < maxWounds) {
    const nf = (typeof actor.getFlag === "function" ? actor.getFlag("warhammer-dbc", "necron") : actor.flags?.["warhammer-dbc"]?.necron) || {};
    if (nf.antiRegenLocked) {
      if (!opts.dryRun) await applyActorUpdates(actor, { "flags.warhammer-dbc.necron.antiRegenLocked": false, "flags.warhammer-dbc.necron.lastMetal":combatKey() });
      return {
        triggered: true, suppressed: true, success: false, healed: 0, critHealed: 0,
        prevWounds, nextWounds: prevWounds, prevCritical, nextCritical: prevCritical,
        roll: null, threshold: 0, updates: { "flags.warhammer-dbc.necron.antiRegenLocked": false },
        note: "Живой Металл заблокирован в этом ходу (антиреген Melta/Corrosive/Distortion/Крит 5+/Haywire 5+)."
      };
    }
    const shellId = String(nf.shellId || "awakened");
    const formula = (shellId === "throne" || shellId === "sovereign")
      ? "1d10"
      : ((shellId === "guard" || shellId === "royal" || shellId === "overlord") ? "1d5+2" : "1d5");
    const protoExtra = nf.activeProtocol?.id === "eternal_legion" ? (nf.activeProtocol.dir === "dir2" ? 2 : 1) : 0;
    const dice = await evaluateDice(formula, { rollFn: opts.rollFn });
    const healAmt = Math.min(maxWounds - prevWounds, dice.total + Math.min(4, protoExtra+aet(actor,"living")));
    const nextW = prevWounds + healAmt;
    const updates = { "system.wounds.value": nextW, "flags.warhammer-dbc.necron.lastMetal":combatKey() };
    await applyActorUpdates(actor, updates, { dryRun: opts.dryRun });
    return {
      triggered: true, suppressed: false, success: true, healed: healAmt, critHealed: 0,
      prevWounds, nextWounds: nextW, prevCritical, nextCritical: prevCritical,
      roll: dice.total, rollObj: dice.roll, threshold: 0, updates,
      note: `Живой Металл (${formula}${protoExtra ? ` +${protoExtra}` : ""}): восстановлено +${healAmt} Ран (${prevWounds} → ${nextW}/${maxWounds}).`
    };
  }

  if (rating <= 0 && !hasReanimation) {
    return {
      triggered: false,
      suppressed: false,
      success: false,
      healed: 0,
      critHealed: 0,
      prevWounds,
      nextWounds: prevWounds,
      prevCritical,
      nextCritical: prevCritical,
      roll: null,
      threshold: 0,
      updates: {},
      note: ""
    };
  }

  const suppFlag = getAutoFlag(actor, FLAG_REGEN_SUPPRESSED);
  const suppressed = Boolean(opts.suppressed)
    || Boolean(suppFlag && (suppFlag === true || typeof suppFlag === "string" || suppFlag.active !== false));

  const allowCritHeal = opts.allowCriticalHeal !== undefined
    ? Boolean(opts.allowCriticalHeal)
    : (actorHasUndying(actor) && !isUndyingExpired(actor));
  const canHealCrit = allowCritHeal && prevWounds === 0 && prevCritical > 0;
  const missing = Math.max(0, maxWounds - prevWounds);

  // Если актор уже вылечен до положительных Ран без крита, снимаем устаревший флаг Undying
  // (иначе старый expired из прошлого боя навсегда заблокирует будущую регенерацию).
  if (isUndyingExpired(actor) && prevWounds > 0 && prevCritical <= 0 && !opts.dryRun) {
    await clearStaleUndyingFlags(actor);
  }

  // Окончательно погибший Undying (отсчёт достиг 0 и всё ещё в критах на 0 Ран) больше не регенерирует
  if (isUndyingExpired(actor) && prevWounds <= 0 && prevCritical > 0) {
    return {
      triggered: false,
      suppressed: false,
      success: false,
      healed: 0,
      critHealed: 0,
      prevWounds,
      nextWounds: prevWounds,
      prevCritical,
      nextCritical: prevCritical,
      roll: null,
      threshold: 0,
      updates: {},
      note: ""
    };
  }

  if (missing <= 0 && !canHealCrit) {
    // Снимаем устаревший флаг подавления Регенерации, даже если актор уже на полных Ранах
    if (suppressed && !opts.dryRun && opts.clearSuppression !== false && suppFlag) {
      await clearRegenerationSuppression(actor);
    }
    return {
      triggered: false,
      suppressed: false,
      success: false,
      healed: 0,
      critHealed: 0,
      prevWounds,
      nextWounds: prevWounds,
      prevCritical,
      nextCritical: prevCritical,
      roll: null,
      threshold: 0,
      updates: {},
      note: "Раны уже на максимуме — Регенерация не требуется."
    };
  }

  if (suppressed) {
    const reasonKey = typeof opts.suppressed === "string"
      ? opts.suppressed
      : (typeof suppFlag === "string" ? suppFlag : (suppFlag?.reason || "огонь/кислота/варп"));
    const reasonRu = ({ fire: "огонь", acid: "кислота", warp: "варп" })[reasonKey] || reasonKey;
    if (!opts.dryRun && opts.clearSuppression !== false && suppFlag) {
      await clearRegenerationSuppression(actor);
    }
    return {
      triggered: true,
      suppressed: true,
      success: false,
      healed: 0,
      critHealed: 0,
      prevWounds,
      nextWounds: prevWounds,
      prevCritical,
      nextCritical: prevCritical,
      roll: null,
      threshold: 0,
      updates: {},
      note: `Регенерация (${rating}) подавлена в этот Ход (источник: ${reasonRu}).`
    };
  }

  const tChar = actor.system?.characteristics?.t || {};
  const tTotal = Number(tChar.total ?? tChar.value ?? 0) || 0;
  const haemPen = bloodPenalty(actor.system);
  const implantRegenMod = Number(actor.system?.implantRegenMod) || 0;
  const threshold = tTotal + haemPen + implantRegenMod + (Number(opts.mod) || 0);
  const daemonicTb = Number(actor.system?.daemonicTb) || 0;
  const legacyUnT = Math.max(
    0,
    (Number(actor.system?.traitCharBonus?.t) || 0)
      - daemonicTb
      + (Number(actor.system?.pathCharBonus?.t) || 0)
      + (Number(tChar.supernatural) || 0)
  );
  const derivedUnT = (tChar.bonus !== undefined && tChar.bonus !== null && Number.isFinite(Number(tChar.bonus)))
    ? Math.max(0, (Number(tChar.bonus) - Math.floor(tTotal / 10)) - daemonicTb)
    : 0;
  const unT = Math.max(legacyUnT, derivedUnT);

  const dice = await evaluateDice("1d100", { rollFn: opts.rollFn });
  const roll = dice.total;
  const test = evalD100Test(roll, threshold, { unnatural: unT, critFailAt: 96 });

  let nextWounds = prevWounds;
  let nextCritical = prevCritical;
  let healed = 0;
  let critHealed = 0;
  const updates = {};

  if (test.success) {
    if (canHealCrit) {
      critHealed = Math.min(prevCritical, rating);
      nextCritical = prevCritical - critHealed;
      const leftover = rating - critHealed;
      const woundPart = leftover > 0 ? Math.min(missing, leftover) : 0;
      nextWounds = prevWounds + woundPart;
      healed = critHealed + woundPart;
      updates["system.wounds.critical"] = nextCritical;
      if (nextWounds !== prevWounds) updates["system.wounds.value"] = nextWounds;
    } else {
      healed = Math.min(missing, rating);
      nextWounds = prevWounds + healed;
      updates["system.wounds.value"] = nextWounds;
    }
    await applyActorUpdates(actor, updates, { dryRun: opts.dryRun });
  }

  const note = test.success
    ? (critHealed > 0
      ? `Регенерация (${rating}): тест T (${threshold}), бросок ${roll} — успех! Крит ${prevCritical} → ${nextCritical}${nextWounds !== prevWounds ? `, Раны ${prevWounds} → ${nextWounds}` : ""}.`
      : `Регенерация (${rating}): тест T (${threshold}), бросок ${roll} — успех! Восстановлено +${healed} Ран (${prevWounds} → ${nextWounds}).`)
    : `Регенерация (${rating}): тест T (${threshold}), бросок ${roll} — провал.`;

  return {
    triggered: true,
    suppressed: false,
    success: test.success,
    healed,
    critHealed,
    prevWounds,
    nextWounds,
    prevCritical,
    nextCritical,
    roll,
    rollObj: dice.roll,
    threshold,
    test,
    updates,
    note
  };
}

/**
 * Тик Живого Металла некронской техники (Liber Aeternum, Гл. VIII):
 * обычная техника — 1 Стр./ход (или 1d5 у тяжёлых/титанических: Size >= 4 / Монолит / Тессеракт).
 */
export async function resolveVehicleNecrodermisTick(actor, opts = {}) {
  const empty = {
    triggered: false, success: false, healed: 0, critHealed: 0,
    prevStructure: Number(actor?.system?.structure?.value) || 0,
    nextStructure: Number(actor?.system?.structure?.value) || 0,
    prevCritical: Number(actor?.system?.structure?.critical) || 0,
    nextCritical: Number(actor?.system?.structure?.critical) || 0,
    roll: null, threshold: 0, updates: {}, note: ""
  };
  if (!actor || actor.type !== "vehicle") return empty;
  const der = actor.system?.derived || {};
  const trait = findItemsBySlugOrPattern(actor, {
    slug: "necrodermisVehicle",
    pattern: /Живой\s+Металл|Техника\s+из\s+некродермиса|Living\s+Metal|Necrodermis/i,
    types: ["vehicleTrait", "trait", "ability"]
  })[0];
  if (!trait && !der.traitFlags?.necrodermis) return empty;

  if (necronData(actor).antiRegenLocked) {
    const updates = {"flags.warhammer-dbc.necron.antiRegenLocked":false};
    await applyActorUpdates(actor,updates,opts);
    return {...empty, triggered:true, suppressed:true, healed:0, updates,note:"Ремонт живого металла приостановлен на раунд."};
  }
  const prevStructure = Number(actor.system?.structure?.value) || 0;
  const maxStructure = Number(der.structureMax ?? actor.system?.structure?.max) || 0;
  const prevCritical = Number(actor.system?.structure?.critical) || 0;
  const missing = Math.max(0, maxStructure - prevStructure);
  if (missing <= 0) return empty;

  const size = Number(actor.system?.size) || 0;
  const isHeavy = size >= 4 || /монолит|тессеракт|обелиск|seraptek|monolith|vault/i.test(String(actor.name || ""));
  let healAmt = 1;
  let roll = null;
  let rollObj = null;
  if (isHeavy) {
    const dice = await evaluateDice("1d5", { rollFn: opts.rollFn });
    healAmt = dice.total;
    roll = dice.total;
    rollObj = dice.roll;
  }
  const healed = Math.min(missing, healAmt);
  const nextStructure = prevStructure + healed;
  const updates = { "system.structure.value": nextStructure };
  await applyActorUpdates(actor, updates, { dryRun: opts.dryRun });
  return {
    triggered: true, success: true, healed, critHealed: 0,
    prevStructure, nextStructure, prevCritical, nextCritical: prevCritical,
    roll, rollObj, threshold: 0, updates,
    note: `Живой Металл техники (${isHeavy ? "1d5" : "1"}): Структура +${healed} (${prevStructure} → ${nextStructure}/${maxStructure}).`
  };
}
