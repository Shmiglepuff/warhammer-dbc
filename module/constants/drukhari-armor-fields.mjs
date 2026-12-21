// module/constants/drukhari-armor-fields.mjs
// ════════════════════════════════════════════════════════════════════════
//  Режимы встроенных защитных полей друкхарийской брони.
//
//  Психокостяной Тканый Костюм и Призрачная Броня несут генераторы поля с
//  четырьмя режимами. Два доступны всегда, два открываются качеством брони:
//  Амортизирующее — от Good.Q, Подавляющее — от Best.Q. Одновременно активен
//  ровно ОДИН режим; друкхари с Tech-Use (Друкхари)+10 может заранее
//  запрограммировать условия переключения.
//
//  Экспортирует: ARMOR_FIELD_SUITS, fieldSuitFor(), availableFieldModes(),
//  activeFieldMode(), fieldModeEffects().
// ════════════════════════════════════════════════════════════════════════

import { normQuality } from "./quality.mjs";

const Q_ORDER = ["poor", "common", "good", "best", "artisan"];
const qAtLeast = (q, min) => Q_ORDER.indexOf(normQuality(q)) >= Q_ORDER.indexOf(min);

// ─────────────────────────── Психокостяной Тканый Костюм ────────────────────
const WRAITH_MODES = [
  { key: "protective", label: "Защитное поле", need: "common",
    shield: { ratingMin: 1, ratingMax: 25, overload: 5 },
    text: "Чёрный нимб окружает аэльдари: щит-купол 1–25/5. При перегрузке режим недоступен минуту." },
  { key: "dispersal", label: "Рассеивающее поле", need: "common",
    nimble: 20,
    text: "В радиусе 2 м непросматриваемый чёрный дым. Носителю в работающем шлеме поле не мешает. Избирательные и Прицельные атаки на расстоянии по нему невозможны. Трейт Nimble растёт до 20." },
  { key: "damping", label: "Амортизирующее поле", need: "good",
    text: "Блестящее покрытие: носитель получает особенность Flak как у ксенопластикового доспеха Best.Q. Не может Загореться или Окислиться, кроме как от магии." },
  { key: "suppressing", label: "Подавляющее поле", need: "best",
    blunted: 0, psyMod: -10,
    text: "Носитель блёкнет в потустороннем свете: трейт Blunted (0), вражеские психотесты против него получают −10." }
];

// ─────────────────────────────── Призрачная Броня ───────────────────────────
// Тот же набор режимов, но каждый заметно сильнее.
const GHOST_MODES = [
  { key: "protective", label: "Защитное поле", need: "common",
    shield: { ratingMin: 1, ratingMax: 35, overload: 1 },
    text: "Чёрный нимб: щит-купол 1–35/1. При перегрузке режим недоступен минуту и вызывает попадание Blinding (2) по всем, кто смотрит на персонажа. Подключённый к броне друкхари может перегрузить поле осознанно, вызвав Ослепление." },
  { key: "dispersal", label: "Рассеивающее поле", need: "common",
    nimble: 30,
    text: "В радиусе 2 м непросматриваемый чёрный дым. Избирательные и Прицельные атаки на расстоянии невозможны, избирательные в упор тоже. Трейт Nimble растёт до 30." },
  { key: "damping", label: "Амортизирующее поле", need: "good",
    protective: 4,
    text: "Flak как у ксенопластикового доспеха Best.Q и Protective (4). Не может Загореться или Окислиться, кроме как от магии; при активации перестаёт Гореть и снимает эффекты на броне." },
  { key: "suppressing", label: "Подавляющее поле", need: "best",
    blunted: 1, psyMod: -20,
    text: "Носитель блёкнет в потустороннем свете: черта Blunted (1), вражеские психотесты против него получают −20." }
];

/** Брони с генератором поля: имя (по вхождению) → набор режимов. */
export const ARMOR_FIELD_SUITS = [
  { match: /Психокостяной Тканый|Wraithbone Woven/i, key: "wraith",    label: "Психокостяной Тканый Костюм", modes: WRAITH_MODES },
  { match: /Призрачная Броня|Ghostplate/i,           key: "ghost",     label: "Призрачная Броня",            modes: GHOST_MODES },
  { match: /Пиявочные Латы|Leechbite Plate/i,        key: "leechbite", label: "Пиявочные Латы",              modes: WRAITH_MODES },
  { match: /Броня Страданий|Armour of Misery/i,      key: "misery",    label: "Броня Страданий",             modes: WRAITH_MODES }
];

/** Какой набор режимов у этой брони (или null). */
export function fieldSuitFor(item) {
  const name = String(item?.name || "");
  return ARMOR_FIELD_SUITS.find(s => s.match.test(name)) || null;
}

/**
 * Режимы, доступные при текущем качестве брони. Амортизирующее требует Good.Q,
 * Подавляющее — Best.Q; недоступные возвращаются с locked: true, чтобы игрок
 * видел, что он теряет на низком качестве.
 */
export function availableFieldModes(item) {
  const suit = fieldSuitFor(item);
  if (!suit) return [];
  const q = normQuality(item?.system?.quality);
  const active = item?.system?.fieldMode || "";
  return suit.modes.map(m => ({
    ...m,
    locked: !qAtLeast(q, m.need),
    active: m.key === active
  }));
}

/** Активный режим — только если он реально доступен по качеству. */
export function activeFieldMode(item) {
  return availableFieldModes(item).find(m => m.active && !m.locked) || null;
}

/**
 * Машинные эффекты активного режима: щит, Nimble, Blunted, штраф чужим
 * психотестам, Protective. Пустой объект, если режим не активен.
 */
export function fieldModeEffects(item) {
  const m = activeFieldMode(item);
  if (!m) return {};
  const fx = {};
  if (m.shield)     fx.shield     = { ...m.shield };
  if (m.nimble)     fx.nimble     = m.nimble;
  if (m.blunted != null) fx.blunted = m.blunted;
  if (m.psyMod)     fx.psyMod     = m.psyMod;
  if (m.protective) fx.protective = m.protective;
  return fx;
}

// ──────────────────── ПОСТОЯННЫЕ ВСТРОЕННЫЕ ЩИТЫ БРОНИ ──────────────────────
// Латы Инкуба и Клинковый Доспех Инкуба («работают как Латы Инкуба») имеют
// неперегружаемый технологический Щит-Дефлектор 1–20/–, всегда активный, пока
// броня надета (Боевой Костюм Инкуба / Incubus Battlesuit сюда не входит).
export const ARMOR_BUILTIN_SHIELDS = Object.freeze([
  {
    key: "incubusDeflector",
    match: /Латы\s+Инкуба|Клинков[а-яё]*\s+Доспех\s+Инкуба|Incubus\s+(?:Warsuit|Blade\s*Armou?r)/i,
    shortName: "Щит-Дефлектор",
    shieldNature: "technological",
    shieldType: "deflector",
    shieldTypeLabel: "Дефлектор · Броня",
    ratingMin: 1,
    ratingMax: 20,
    overloadThreshold: 0,
    note: "Неперегружаемый технологический Щит-Дефлектор 1–20/–, отображающий прочность брони."
  }
]);

/** Возвращает описание постоянного встроенного щита брони (или null). */
export function builtInArmorShieldFor(item) {
  if (!item || (item.type && item.type !== "armor")) return null;
  const name = String(item.name || "");
  const def = ARMOR_BUILTIN_SHIELDS.find(s => s.match.test(name));
  if (!def) return null;
  return {
    key: def.key,
    name: `${name} — ${def.shortName}`,
    shortName: def.shortName,
    shieldNature: def.shieldNature,
    shieldType: def.shieldType,
    shieldTypeLabel: def.shieldTypeLabel,
    ratingMin: def.ratingMin,
    ratingMax: def.ratingMax,
    currentRating: def.ratingMax,
    overloadThreshold: def.overloadThreshold,
    canToggle: false,
    note: def.note
  };
}

/**
 * Щиты надетой брони в едином виде для листа, HUD, Колеса действий и экспорта:
 *  • постоянный встроенный щит (Латы Инкуба — Щит-Дефлектор 1–20/–);
 *  • активный режим «Защитное поле» генератора друкхарийской брони.
 * innateKind совпадает с ключами _rollInnateShield (combat/shield.mjs).
 */
export function equippedArmorShieldEntries(items) {
  const out = [];
  for (const a of items || []) {
    if (a?.type !== "armor" || !a.system?.equipped) continue;
    const bsh = builtInArmorShieldFor(a);
    if (bsh) {
      out.push({
        item: a, innateKind: bsh.key, name: bsh.name, shortName: bsh.shortName,
        shieldNature: bsh.shieldNature, shieldType: bsh.shieldType, shieldTypeLabel: bsh.shieldTypeLabel,
        ratingMin: bsh.ratingMin, ratingMax: bsh.ratingMax, overloadThreshold: 0, note: bsh.note
      });
    }
    const fsh = fieldModeEffects(a).shield;
    const r = Number(fsh?.ratingMax) || 0;
    if (r > 0) {
      const ov = Math.max(0, Number(fsh.overload) || 0);
      out.push({
        item: a, innateKind: "armorField", name: `${a.name} — Защитное поле`, shortName: "Защитное поле",
        shieldNature: "technological", shieldType: "dome", shieldTypeLabel: "Купол · Поле брони",
        ratingMin: Number(fsh.ratingMin) || 1, ratingMax: r, overloadThreshold: ov,
        note: `Режим «Защитное поле» генератора брони: щит-купол 1–${r}/${ov || "−"}. Режим переключается в листе брони; при перегрузке поле отключается на минуту.`
      });
    }
  }
  return out;
}

/** Короткие подписи щитов надетой брони для PDF/HTML-экспорта листа. */
export function equippedArmorShieldLabels(items) {
  return equippedArmorShieldEntries(items).map(e =>
    `${e.name} (${e.ratingMax}${e.overloadThreshold ? `/П:${e.overloadThreshold}` : "/−"})`);
}
