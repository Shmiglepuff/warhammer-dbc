// module/automation/core/rules-math.mjs
// Общие чистые формулы правил DoomBC: оценка d100, Unnatural, критпровал,
// таблицы рангов/качества, единый детектор Dark Sight и классификаторы оружия.

import { pluralRu } from "./utils.mjs";
import { parseGrips } from "../../constants/combat.mjs";
import { qualityEffects } from "../../constants/quality.mjs";
import { hasDarkSightUniversal } from "../../helpers/vision.mjs";

export { hasDarkSightUniversal };

// ── Таблицы модификаторов навыков и качества ────────────────────────────────

export const SKILL_RANK_BONUS = Object.freeze({
  untrained: -20,
  knows: 0,
  trained: 10,
  veteran: 20,
  expert: 30,
  master: 40
});

export const QUALITY_MELEE_MOD = Object.freeze({
  poor: -10,
  common: 0,
  good: 5,
  best: 10,
  artisan: 15
});

export const QUALITY_PARRY_MOD = Object.freeze({
  poor: -10,
  common: 0,
  good: 5,
  best: 10,
  artisan: 15
});

/** Модификатор рукопашной атаки с учётом расовых таблиц качества (включая Arts.Q +15 и Эльдар/Друкхари Poor −5). */
export function qualityMeleeMod(item) {
  if (!item) return 0;
  return Number(qualityEffects(item)?.auto?.testMod) || 0;
}

/** Модификатор Парирования с учётом расовых таблиц качества (включая Arts.Q +15 и Эльдар/Друкхари Poor −5). */
export function qualityParryMod(item) {
  if (!item) return 0;
  return Number(qualityEffects(item)?.auto?.testMod) || 0;
}

// ── Оценка тестов d100 (DoomBC, стр. 25) ────────────────────────────────────

/**
 * Чистая оценка броска d100 по правилам DoomBC:
 *   • Предел ≤ 0 → автоматический провал
 *   • 1–5 → Критический Успех (если Предел > 0)
 *   • critFailAt+ (96+, при отравлении 86+) → Критический Провал
 *   • Unnatural X → +floor(X/2) Успехов при Успехе
 */
export function evalD100Test(rv, threshold, { unnatural = 0, critFailAt = 96 } = {}) {
  const roll = Number(rv) || 100;
  const thr = Number(threshold) || 0;
  const cfRaw = Number(critFailAt);
  const cfAt = Number.isFinite(cfRaw) ? cfRaw : 96;
  const autoFail = thr <= 0;
  const critSuccess = !autoFail && roll <= 5;
  const critFail = roll >= cfAt;
  const success = !autoFail && !critFail && (roll <= thr || critSuccess);
  let deg = success
    ? Math.max(1, Math.floor((thr - roll) / 10) + 1)
    : Math.max(1, Math.floor((roll - thr) / 10) + 1);
  const unnaturalDeg = success ? Math.max(0, Math.floor((Number(unnatural) || 0) / 2)) : 0;
  deg += unnaturalDeg;
  return { success, deg, critSuccess, critFail, autoFail, unnaturalDeg };
}

/** Эффективный рейтинг Unnatural по характеристике актора (без Daemonic T.b). */
export function unnaturalForChar(actor, charKey) {
  const s = actor?.system;
  if (!s || !charKey) return 0;
  const k = String(charKey).toLowerCase();
  if (k === "ag" && s.armorStripUnnaturalAg) return 0;
  const daemonicTb = k === "t" ? (Number(s.daemonicTb) || 0) : 0;
  const armorUnS = k === "s" ? (Number(s.armorUnS) || 0) : 0;
  const rawTrait = Number(s.traitCharBonus?.[k]) || 0;
  const baseTrait = (k === "s" && armorUnS > 0) ? Math.max(rawTrait, armorUnS) : rawTrait;
  const legacy = Math.max(
    0,
    baseTrait
      - daemonicTb
      + (Number(s.pathCharBonus?.[k]) || 0)
      + (Number(s.characteristics?.[k]?.supernatural) || 0)
  );
  const ch = s.characteristics?.[k];
  const chTotal = Number(ch?.total ?? ch?.value);
  const chBonus = Number(ch?.bonus);
  const derived = (ch && ch.bonus !== undefined && ch.bonus !== null && Number.isFinite(chTotal) && Number.isFinite(chBonus))
    ? Math.max(0, (chBonus - Math.floor(chTotal / 10)) - daemonicTb)
    : 0;
  return Math.max(legacy, derived);
}

/** Граница Критического Провала для теста актора по характеристике (86+ при Отравлении, кроме T/Inf/Cor). */
export function critFailThreshold(actor, charKey) {
  const k = String(charKey || "").toLowerCase();
  const poisoned = Boolean(actor?.system?.conditions?.poisoned) && !["t", "inf", "cor"].includes(k);
  return poisoned ? 86 : 96;
}

export function degWord(n) {
  return pluralRu(n, "Успех", "Успеха", "Успехов");
}

export function failWord(n) {
  return pluralRu(n, "Провал", "Провала", "Провалов");
}

// ── Единый детектор Dark Sight делегирован в module/helpers/vision.mjs ─────

// ── Единые классификаторы оружия ────────────────────────────────────────────

export function isMeleeWeapon(item) {
  if (!item) return true; // Безоружный / кулак
  const cls = String(item.system?.weaponClass || "melee").toLowerCase();
  return cls === "melee" || cls === "unarmed";
}

export function isRangedWeapon(item) {
  if (!item) return false;
  const cls = String(item.system?.weaponClass || "").toLowerCase();
  return cls !== "" && cls !== "melee" && cls !== "unarmed";
}

export function isPistolWeapon(item) {
  if (!item) return false;
  const cls = String(item.system?.weaponClass || "").toLowerCase();
  return cls === "pistol" || /пистолет|\bpistol\b/i.test(String(item.name || ""));
}

export function isThrownWeapon(item) {
  if (!item) return false;
  const cls = String(item.system?.weaponClass || "").toLowerCase();
  return cls === "thrown" || /метател|\bthrown\b/i.test(String(item.name || ""));
}

export function isKnifeWeapon(item) {
  if (!item) return false;
  const sys = item.system || {};
  return /(^|;)\s*Нож/i.test(String(sys.special || ""))
    || String(sys.profileLabel || "").toLowerCase() === "нож"
    || String(sys.weaponSubtype || "").toLowerCase() === "knife"
    || /Нож|Кинжал|Стилет|\bKnife\b|\bDagger\b|\bStiletto\b/i.test(String(item.name || ""));
}

export function isSwordWeapon(item) {
  if (!item || !isMeleeWeapon(item) || isKnifeWeapon(item)) return false;
  const sys = item.system || {};
  return /(^|;)\s*Меч/i.test(String(sys.special || ""))
    || String(sys.profileLabel || "").toLowerCase() === "меч"
    || String(sys.weaponSubtype || "").toLowerCase() === "sword"
    || /Меч|Клинок|Сабл|Шпаг|Рапир|Гладиус|Катан|Клеймор|\bSword\b|\bSabre\b|\bSaber\b|\bRapier\b|\bGladius\b|\bKatana\b|\bFalchion\b|\bCutlass\b|\bChainsword\b|\bPowersword\b/i.test(String(item.name || ""));
}

export function isFistOrUnarmedWeapon(item) {
  if (!item) return true;
  const sys = item.system || {};
  return Boolean(sys.unarmed)
    || String(sys.weaponType || "").toLowerCase() === "unarmed"
    || String(sys.weaponClass || "").toLowerCase() === "unarmed"
    || String(sys.profileLabel || "").toLowerCase() === "кулак"
    || String(sys.weaponSubtype || "").toLowerCase() === "fist"
    || /Кулак|Кастет|Цестус|Безоруж|\bFist\b|\bUnarmed\b|\bKnuckle\b|\bCestus\b/i.test(String(item.name || ""));
}

/** Можно ли держать оружие в одной руке (для парного боя и Quick Draw). */
export function isOneHandedWeapon(item) {
  if (!item) return true;
  const sys = item.system || {};
  const cls = String(sys.weaponClass || "melee").toLowerCase();
  if (["heavy", "stationary", "launcher"].includes(cls)) return false;
  if (cls === "pistol" || cls === "thrown") return true;
  if (cls === "basic") return false;
  if (sys.twoHanded === true) return false;
  const grips = String(sys.grips ?? sys.grip ?? "").trim();
  if (grips) {
    const tokens = parseGrips(grips);
    const has1h = tokens.some(t => ["1р", "П+Л", "П", "Л", "Кл"].includes(t))
      || /(?:^|[\s(,[\]/])(?:1р|1h|П\+Л|П|Л|Кл)(?=$|[\s),[\]/])/i.test(grips);
    const has2h = tokens.includes("2р")
      || /(?:^|[\s(,[\]/])(?:2р|2h)(?=$|[\s),[\]/])/i.test(grips);
    if (has2h && !has1h) return false;
  }
  return true;
}
