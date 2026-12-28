import { modifier as aet } from "../constants/necrons/runtime.mjs";
// module/combat/target-modifiers.mjs
// Единый источник правды для модификаторов попадания по цели (DoomBC Core, стр. 30, 34, 38, 43, 54, 109, 233):
//   • Размер цели (стр. 30): абсолютный ±10 за каждый уровень Размера ЦЕЛИ (Орда — по Магнитуде, техника — свой Размер).
//     У Астартес в силовой броне Размер (+1 → +10) гасится их трейтом Nimble (10 → −10, сохраняется Чёрным Панцирем).
//   • Проворный / Nimble (X) (стр. 109): −X к атакам по цели (теряется при Оглушении / Беспомощности, в Терминаторской броне и Экзо-Костюмах).
//   • Защитные поля (Голо-Поле Эльдар, Клонирующее Поле, Рассеивающее Поле, поля техники).
//   • Состояния и стойка цели (Оглушён, Лежит, Беспомощен, Защитная/Прикрывающая стойка).

import { effectiveNimble, physiology } from "../helpers/physiology.mjs";
import { MELEE_STANCES } from "../constants/combat.mjs";
import { combatTraitRangedTargetMods } from "../constants/combat-traits-mechanics.mjs";

const sgn = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "±0");

/**
 * Расчёт бонуса Прицеливания (стр. 34, 166; Книга Аэльдари #1736 Eldar Accurate):
 *  • Eldar Accurate: Полу-прицеливание → Полное (+20), Полное → удвоение (+40).
 *  • Обычное Accurate: на одиночном выстреле (single) бонус Прицеливания ×2.
 */
export function computeAimBonus(aimingMode, wp = {}, rofMode = "single", { blocked = false, extraAimMod = 0 } = {}) {
  if (blocked || wp?.noAim || !aimingMode || aimingMode === "none") return 0;
  const extra = Number(extraAimMod) || 0;
  if (wp.quantumLock && ["half","full"].includes(aimingMode)) return (aimingMode === "half" ? 20 : 30) + extra;
  if (wp?.eldarAccurate) {
    if (aimingMode === "half") return 20 + extra;
    if (aimingMode === "full") return 40 + extra;
    return 0;
  }
  const base = aimingMode === "half" ? 10 : aimingMode === "full" ? 20 : 0;
  const accX2 = (wp?.accurate && rofMode === "single") ? 2 : 1;
  return base * accX2 + extra;
}

/**
 * Каноничный Размер цели для расчёта попаданий (стр. 30, 54).
 *  • Орда: system.derived.magSize (Размер по Магнитуде).
 *  • Техника: system.derived.sizeTotal ?? system.sizeTotal ?? system.size.
 *  • Персонаж / Демон / Демон-Принц: system.sizeTotal ?? system.size.
 */
export function resolveTargetSize(targetActor) {
  if (!targetActor) return 0;
  if (targetActor.type === "horde") {
    return Number(targetActor.system?.derived?.magSize) || 0;
  }
  if (targetActor.type === "vehicle") {
    return Number(targetActor.system?.derived?.sizeTotal ?? targetActor.system?.sizeTotal ?? targetActor.system?.size) || 0;
  }
  return Number(targetActor.system?.sizeTotal ?? targetActor.system?.size) || 0;
}

/**
 * Эффективное значение Nimble цели (стр. 109, 233) с учётом брони, Чёрного Панциря,
 * Рассеивающего поля (fieldNimble) и состояний Оглушён/Беспомощен.
 */
export function resolveTargetNimble(targetActor) {
  if (!targetActor || targetActor.type === "vehicle" || targetActor.type === "horde" || targetActor.type === "ship") {
    return { value: 0, rawValue: 0, base: 0, note: "", suppressed: false, fromField: false };
  }
  const sys = targetActor.system || {};
  const cond = sys.conditions || {};
  const suppressed = Boolean(cond.stunned || cond.helpless || cond.unconscious);
  const fx = (sys.nimble && typeof sys.nimble === "object")
    ? sys.nimble
    : effectiveNimble(targetActor, physiology(targetActor));
  const baseVal = Math.max(0, Number(fx?.value) || 0);
  const fieldVal = Math.max(0, Number(sys.fieldNimble) || 0);
  const rawValue = Math.max(baseVal, fieldVal);
  const fromField = fieldVal > baseVal && fieldVal > 0;
  return {
    value: suppressed ? 0 : rawValue,
    rawValue,
    base: Number(fx?.base) || rawValue,
    note: String(fx?.note || ""),
    suppressed,
    fromField
  };
}

// Liber Aeternum, с. 149, 163. Прицел оружия и действие Прицеливание независимы.
export function activePrism(target) {
  return !!target?.items?.some?.(i => i.type === "forcefield" && i.system?.equipped
    && i.system.status === "active" && /Призматический (Рефрактор|Преломлятель)|Prismatic Refractor/i.test(i.name));
}
export function lockPenalty(wp, aiming, {value, label="", vehKey=""}) {
  const mod = Number(value) || 0;
  if (mod >= 0 || !wp?.quantumLock || wp.noAim || aiming !== "full") return mod;
  if (/Nimble|Flyer|Skimmer|Цель бежит/i.test(label)) return 0;
  if (vehKey === "veh_holo" || /Holo-Field|Клонирующее Поле/i.test(label))
    return Math.min(0, mod + 10 * (Number(wp.quantumLockRating) || 1));
  return mod;
}

/**
 * Сводка всех модификаторов атаки, зависящих от цели.
 * Единая точка правды для диалога атаки, быстрой атаки ⚡, безоружных ударов, Орды и Техники.
 */
export function computeTargetAttackModifiers(targetActor, {
  isMelee = false,
  pointBlank = false,
  wp = {},
  vehDef = null,
  aiming = "none", distanceM = null
} = {}) {
  const empty = {
    tgtSize: 0,
    effTgtSize: 0,
    sizeMod: 0,
    postHoloRawSize: 0,
    postHoloEffSize: 0,
    vehSizeDeltaMod: 0,
    vehHitMod: 0,
    nimble: { value: 0, rawValue: 0, base: 0, note: "", suppressed: false, fromField: false },
    nimbleMod: 0,
    holoMod: 0,
    cloneMod: 0,
    ctRangedMod: 0,
    ctRangedEntries: [],
    stanceMod: 0,
    stanceLabel: "",
    stunnedMod: 0,
    proneMod: 0,
    helpless: false,
    helplessRangedMod: 0,
    totalMod: 0,
    parts: []
  };
  if (!targetActor) return empty;

  const sys = targetActor.system || {};
  const cond = sys.conditions || {};
  const isVehicle = targetActor.type === "vehicle";

  const tgtSize = resolveTargetSize(targetActor);
  const effTgtSize = (!isMelee && wp?.eldarPrecise && tgtSize < 0) ? 0 : tgtSize;
  const sizeMod = effTgtSize * 10;

  const sizeDelta = Number(vehDef?.sizeDelta) || 0;
  const postHoloRawSize = tgtSize + sizeDelta;
  const postHoloEffSize = (!isMelee && wp?.eldarPrecise && postHoloRawSize < 0) ? 0 : postHoloRawSize;
  const vehSizeDeltaMod = (isVehicle && sizeDelta !== 0 && !pointBlank)
    ? (postHoloEffSize - effTgtSize) * 10
    : 0;
  const adjust = (value, label, vehKey) => lockPenalty(wp, isMelee || (vehDef?.blockAim && !pointBlank) ? "none" : aiming, {value, label, vehKey});
  const vehHitMod = (isVehicle && Array.isArray(vehDef?.hitMods))
    ? vehDef.hitMods
        .filter(m => m?.auto && !(pointBlank && m.key === "veh_holo"))
        .reduce((sum, m) => sum + adjust(m.mod, m.label, m.key), 0)
    : 0;

  const nimble = resolveTargetNimble(targetActor);
  const nimbleMod = nimble.value > 0 ? adjust(-nimble.value, 'Nimble') : 0;

  const holoMod = (!isMelee && !isVehicle && sys.holoField) ? adjust(-20, 'Holo-Field') : 0;
  const cloneBonus = isVehicle ? 0 : (Number(sys.cloneField?.bonus) || 0);
  const cloneMod = cloneBonus > 0 ? adjust(-cloneBonus, 'Клонирующее Поле') : 0;
  const ctRanged = (!isMelee && !isVehicle)
    ? combatTraitRangedTargetMods(targetActor, { distanceM })
    : { totalMod: 0, entries: [] };
  const prism = !isMelee && activePrism(targetActor);
  const ctRangedEntries = [...(ctRanged.entries || [])];
  if (prism) ctRangedEntries.push({label:"Призматический Преломлятель",mod:-20,auto:true,note:"Прицелы отключены. Избирательная атака до 10 м."});
  const targetBonus = aet(targetActor,"mark") + (isMelee?0:aet(targetActor,"ranged"));
  if (targetBonus) ctRangedEntries.push({label:"Эффект Некросферы",mod:targetBonus,auto:true});
  const ctRangedMod = (ctRanged.totalMod || 0) - (prism ? 20 : 0) + targetBonus;

  const tgtStance = !isVehicle ? MELEE_STANCES[sys.meleeStance || "standard"] : null;
  const stanceMod = (isMelee && tgtStance?.meleeAttackedMod) ? Number(tgtStance.meleeAttackedMod) : 0;
  const stanceLabel = stanceMod ? (tgtStance?.label || "") : "";

  const stunnedMod = (!isVehicle && cond.stunned) ? 20 : 0;
  const proneMod = (!isVehicle && cond.prone) ? (isMelee ? 20 : (pointBlank ? 0 : -20)) : 0;
  const helpless = !isVehicle && Boolean(cond.helpless || cond.unconscious);
  const helplessRangedMod = (!isMelee && !pointBlank && helpless) ? 30 : 0;

  const totalMod = sizeMod + vehSizeDeltaMod + vehHitMod + nimbleMod + holoMod + cloneMod
    + ctRangedMod + stanceMod + stunnedMod + proneMod + helplessRangedMod;

  const parts = [];
  if (sizeMod) parts.push(`Размер цели ${effTgtSize > 0 ? "+" : ""}${effTgtSize} (${sgn(sizeMod)})`);
  if (vehSizeDeltaMod) parts.push(`Поле техники: Размер ${sizeDelta} (${sgn(vehSizeDeltaMod)})`);
  if (vehHitMod) parts.push(`Поле техники (${sgn(vehHitMod)})`);
  if (nimbleMod) parts.push(`Проворна (Nimble ${nimble.value}) (${sgn(nimbleMod)})`);
  if (holoMod) parts.push(`Голо-Поле (${sgn(holoMod)})`);
  if (cloneMod) parts.push(`Клон-поле (${sgn(cloneMod)})`);
  for (const e of ctRangedEntries) {
    if (e.auto && e.mod) parts.push(`${e.label} (${sgn(e.mod)})`);
  }
  if (stanceMod) parts.push(`Стойка цели: ${stanceLabel} (${sgn(stanceMod)})`);
  if (stunnedMod) parts.push(`Оглушена (${sgn(stunnedMod)})`);
  if (proneMod) parts.push(`Лежит (${sgn(proneMod)})`);
  if (helplessRangedMod) parts.push(`Беспомощна (${sgn(helplessRangedMod)})`);

  return {
    prism,
    tgtSize,
    effTgtSize,
    sizeMod,
    postHoloRawSize,
    postHoloEffSize,
    vehSizeDeltaMod,
    vehHitMod,
    nimble,
    nimbleMod,
    holoMod,
    cloneMod,
    ctRangedMod,
    ctRangedEntries,
    stanceMod,
    stanceLabel,
    stunnedMod,
    proneMod,
    helpless,
    helplessRangedMod,
    totalMod,
    parts
  };
}
