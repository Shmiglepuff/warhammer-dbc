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
import { faithRating } from "../elite/loyal-rules.mjs";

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

// ─────────────────────────── Мк X Примарис (модульная) ──────────────────────
const MKX_MODES = [
  { key: "tacticus", label: "Тактикус", need: "poor",
    apAll: 1, addProps: ["gorget"], propRatings: { gorget: 6 },
    text: "Тактикус: +1 AP всем зонам, Gorget (6), целеуказатель в авточувствах как Mk IV, +20 на обслуживание/ремонт." },
  { key: "gravis", label: "Гравис", need: "poor",
    apAll: 3, addProps: ["gorget"], propRatings: { gorget: 5 }, agPenalty: 15, suppressNimble: true, ablativeBonus: 10,
    text: "Гравис: +3 AP всем зонам, Gorget (5), +10 аблативных Ран, Auto-Stabilized, −15 к Ловкости, Чёрный Панцирь без Nimble." },
  { key: "gravisClosed", label: "Гравис (горжет закрыт)", need: "poor",
    apAll: 3, addProps: ["gorget"], propRatings: { gorget: 5 }, agPenalty: 15, suppressNimble: true, ablativeBonus: 10, headToBody: true,
    text: "Гравис с закрытым горжетом: попадания в голову перенаправляются в торс; нет бонуса обзора >90°, теряется Auto-Stabilized." },
  { key: "phobos", label: "Фобос", need: "poor",
    addProps: ["stealthed"], noStealthPenalty: true,
    text: "Фобос: авточувства +15, нет штрафа Stealth, Stealthed (+10 Stealth, скрыт от тепловизора/аускультации)." }
];

// ──────────────────── Режимы щитов Звёздного Одеяния и Брони Фортуны ────────
const STARMIST_MODES = [
  { key: "starmist90", label: "В движении (1–90/–)", need: "poor",
    text: "В прошлом раунде носитель совершал действие или избегал: Щит-Дефлектор усилен до 1–90/– (базово 1–50/–)." }
];

const FORTUNE_MODES = [
  { key: "fortuneShared", label: "Передан союзнику (1–25/–)", need: "poor",
    text: "Щит 1–(10+PR×5)/– передан союзнику в поле зрения; на носителе остаётся чародейский дефлектор 1–25/–." }
];

/** Брони с переключаемыми режимами поля / конфигурации: имя (по вхождению) → набор режимов. */
export const ARMOR_FIELD_SUITS = [
  { match: /Психокостяной Тканый|Wraithbone Woven/i, key: "wraith",    label: "Психокостяной Тканый Костюм", uiLabel: "Поле брони",          modes: WRAITH_MODES },
  { match: /Призрачная Броня|Ghostplate/i,           key: "ghost",     label: "Призрачная Броня",            uiLabel: "Поле брони",          modes: GHOST_MODES },
  { match: /Пиявочные Латы|Leechbite Plate/i,        key: "leechbite", label: "Пиявочные Латы",              uiLabel: "Поле брони",          modes: WRAITH_MODES },
  { match: /Броня Страданий|Armour of Misery/i,      key: "misery",    label: "Броня Страданий",             uiLabel: "Поле брони",          modes: WRAITH_MODES },
  { match: /Мк\s*[XХ]\s+Примарис|Mk\s*X\s+Primaris/i,key: "mkx",       label: "Мк X Примарис",               uiLabel: "Конфигурация Mk X",   modes: MKX_MODES },
  { match: /Зв[ёе]здное\s+Одеяние|Starmist\s+Raiment/i, key: "starmist", label: "Звёздное Одеяние",          uiLabel: "Режим щита",          modes: STARMIST_MODES },
  { match: /Броня\s+Фортуны|Armou?r\s+of\s+Fortune/i,   key: "fortune",  label: "Броня Фортуны",             uiLabel: "Режим щита",          modes: FORTUNE_MODES }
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
 * психотестам, Protective, а также модульные эффекты Mk X Примарис.
 * Пустой объект, если режим не активен.
 */
export function fieldModeEffects(item) {
  const m = activeFieldMode(item);
  if (!m) return {};
  const fx = {};
  if (m.shield)           fx.shield           = { ...m.shield };
  if (m.nimble)           fx.nimble           = m.nimble;
  if (m.blunted != null)  fx.blunted          = m.blunted;
  if (m.psyMod)           fx.psyMod           = m.psyMod;
  if (m.protective)       fx.protective       = m.protective;
  if (m.apAll)            fx.apAll            = m.apAll;
  if (m.agPenalty)        fx.agPenalty        = m.agPenalty;
  if (m.suppressNimble)   fx.suppressNimble   = true;
  if (m.ablativeBonus)    fx.ablativeBonus    = m.ablativeBonus;
  if (m.headToBody)       fx.headToBody       = true;
  if (m.noStealthPenalty) fx.noStealthPenalty = true;
  if (Array.isArray(m.addProps) && m.addProps.length) fx.addProps = [...m.addProps];
  if (m.propRatings && typeof m.propRatings === "object") fx.propRatings = { ...m.propRatings };
  return fx;
}

// ──────────────────── ПОСТОЯННЫЕ ВСТРОЕННЫЕ ЩИТЫ БРОНИ ──────────────────────
// Постоянные встроенные силовые поля доспехов: Латы Инкуба, Терминаторы (Катафракт,
// Индомитус, Тартарос, Эгида), Звёздное Одеяние, Броня Фортуны, Немезис Дреднайт,
// Доспех Веры Астартес.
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
    zones: "all",
    note: "Неперегружаемый технологический Щит-Дефлектор 1–20/–, отображающий прочность брони."
  },
  {
    key: "cataphractiiDome",
    match: /Мк\s*II\s+Катафракт|Cataphractii/i,
    shortName: "Щит-Купол (Катафракт)",
    shieldNature: "technological",
    shieldType: "dome",
    shieldTypeLabel: "Купол · Терминатор",
    ratingMin: 1,
    ratingMax: 50,
    overloadThreshold: 0,
    zones: "all",
    note: "Встроенный неперегружаемый технологический Щит-Купол 1–50/– терминаторской брони Мк II Катафракт."
  },
  {
    key: "terminatorDeflector",
    match: /Мк\s*III\s+Индомитус|Мк\s*IV\s+Тартарос|Терминатор\s+Эгида|Indomitus|Tartaros|Aegis\s+Terminator/i,
    shortName: "Щит-Дефлектор (Терминатор)",
    shieldNature: "technological",
    shieldType: "deflector",
    shieldTypeLabel: "Дефлектор · Терминатор",
    ratingMin: 1,
    ratingMax: 35,
    overloadThreshold: 0,
    zones: "all",
    note: "Встроенный неперегружаемый технологический Щит-Дефлектор 1–35/– терминаторской брони."
  },
  {
    key: "starmistDeflector",
    match: /Зв[ёе]здное\s+Одеяние|Starmist\s+Raiment/i,
    shortName: "Щит-Дефлектор (Звёздное Одеяние)",
    shieldNature: "technological",
    shieldType: "deflector",
    shieldTypeLabel: "Дефлектор · Арлекин",
    ratingMin: 1,
    ratingMax: 50,
    overloadThreshold: 0,
    zones: "all",
    resolveRating: (item) => (item?.system?.fieldMode === "starmist90" ? 90 : 50),
    note: "Неперегружаемый Щит-Дефлектор 1–50/– (усиливается до 1–90/–, если в прошлом раунде носитель действовал или избегал)."
  },
  {
    key: "fortuneDeflector",
    match: /Броня\s+Фортуны|Armou?r\s+of\s+Fortune/i,
    shortName: "Колдовской Дефлектор (Фортуна)",
    shieldNature: "warp",
    shieldType: "deflector",
    shieldTypeLabel: "Дефлектор · Рунная",
    ratingMin: 1,
    ratingMax: 25,
    overloadThreshold: 0,
    zones: "all",
    resolveRating: (item, actor) => {
      if (item?.system?.fieldMode === "fortuneShared") return 25;
      const pr = Math.max(0, Number(actor?.system?.psyker?.rating) || Number(actor?.system?.psyker?.currentRating) || 0);
      return Math.min(95, 10 + pr * 5);
    },
    note: "Неперегружаемый чародейский Щит-Дефлектор 1–(10+PR×5)/– (1–25/–, если передан союзнику в поле видимости)."
  },
  {
    key: "dreadknightDisplacement",
    match: /Немезис\s+Дреднайт|Nemesis\s+Dreadknight/i,
    shortName: "Поле Смещения (Голова)",
    shieldNature: "technological",
    shieldType: "deflector",
    shieldTypeLabel: "Смещение · Голова",
    ratingMin: 1,
    ratingMax: 75,
    overloadThreshold: 0,
    zones: "head",
    note: "Неперегружаемое поле смещения 1–75/–, прикрывающее Голову пилота с передней и боковых арок."
  },
  {
    key: "armourOfFaithShield",
    resolveRating: faithRating,
    match: /Доспех\s+Веры|Armour\s+of\s+Faith/i,
    shortName: "Силовое Поле (Доспех Веры)",
    shieldNature: "technological",
    shieldType: "dome",
    shieldTypeLabel: "Купол · Доспех Веры",
    ratingMin: 1,
    ratingMax: 35,
    overloadThreshold: 5,
    zones: "all",
    isActive: (_item, actor) => !actor || (Number(actor.system?.corruption?.value) || 0) <= 20,
    note: "Встроенное силовое поле 1–35/5 реликвии Чемпиона Императора (действует при Порче ≤ 20)."
  }
]);

/** Возвращает описание постоянного встроенного щита брони (или null). */
export function builtInArmorShieldFor(item, actor = null) {
  if (!item || (item.type && item.type !== "armor")) return null;
  const effActor = actor || item.parent || null;
  const name = String(item.name || "");
  const def = ARMOR_BUILTIN_SHIELDS.find(s => s.match.test(name));
  if (!def) return null;
  if (typeof def.isActive === "function" && !def.isActive(item, effActor)) return null;
  const ratingMax = typeof def.resolveRating === "function"
    ? Math.max(0, Number(def.resolveRating(item, effActor)) || 0)
    : def.ratingMax;
  if (ratingMax <= 0) return null;
  return {
    key: def.key,
    name: `${name} — ${def.shortName}`,
    shortName: def.shortName,
    shieldNature: def.shieldNature,
    shieldType: def.shieldType,
    shieldTypeLabel: def.shieldTypeLabel,
    ratingMin: def.ratingMin,
    ratingMax,
    currentRating: ratingMax,
    overloadThreshold: def.overloadThreshold,
    zones: def.zones || "all",
    canToggle: false,
    note: def.note
  };
}

/**
 * Щиты надетой брони в едином виде для листа, HUD, Колеса действий и экспорта:
 *  • постоянные встроенные щиты (Латы Инкуба, Терминаторы, Звёздное Одеяние, Броня Фортуны, Дреднайт, Доспех Веры);
 *  • активный режим «Защитное поле» генератора друкхарийской брони.
 * innateKind совпадает с ключами _rollInnateShield (combat/shield.mjs).
 */
export function equippedArmorShieldEntries(items, actor = null) {
  const out = [];
  for (const a of items || []) {
    if (a?.type !== "armor" || !a.system?.equipped) continue;
    const bsh = builtInArmorShieldFor(a, actor || a.parent || null);
    if (bsh) {
      out.push({
        item: a, innateKind: bsh.key, name: bsh.name, shortName: bsh.shortName,
        shieldNature: bsh.shieldNature, shieldType: bsh.shieldType, shieldTypeLabel: bsh.shieldTypeLabel,
        ratingMin: bsh.ratingMin, ratingMax: bsh.ratingMax, overloadThreshold: bsh.overloadThreshold || 0,
        zones: bsh.zones || "all", note: bsh.note
      });
    }
    const fsh = fieldModeEffects(a).shield;
    const r = Number(fsh?.ratingMax) || 0;
    if (r > 0) {
      const ov = Math.max(0, Number(fsh.overload) || 0);
      out.push({
        item: a, innateKind: "armorField", name: `${a.name} — Защитное поле`, shortName: "Защитное поле",
        shieldNature: "technological", shieldType: "dome", shieldTypeLabel: "Купол · Поле брони",
        ratingMin: Number(fsh.ratingMin) || 1, ratingMax: r, overloadThreshold: ov, zones: "all",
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
