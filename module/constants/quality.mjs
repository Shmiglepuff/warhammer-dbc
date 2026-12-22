// module/constants/quality.mjs
import { isBeastMask } from "../elite/beast-rules.mjs";
// ─────────────────────────────────────────────────────────────────────────────
//  ДВИЖОК КАЧЕСТВА СНАРЯЖЕНИЯ (Warhammer DBC)
//  Реестр четырёх уровней качества + разрешение эффектов по типу предмета.
//  Таблица «Качество» (книга):
//    Poor.Q / Низкое   +10 к сложности реквизиции/покупки/крафта/улучшения
//    Comm.Q / Обычное    0
//    Good.Q / Хорошее  −10
//    Best.Q / Высшее   −20
//  Плюс типо-специфичные эффекты на использование предмета.
// ─────────────────────────────────────────────────────────────────────────────

import { esc } from "../helpers/html.mjs";
import { resolveRigProfile } from "./rig.mjs";
import { QUALITY_SP, shipQualityMods, qualityOptionsFor, clampQuality, effectiveWeapon } from "./ship-quality.mjs";
import { WEAPON_PROPERTIES } from "./weapon-properties.mjs";
import { implantMech } from "./implant-mechanics.mjs";

/** Базовый реестр качества. acqMod — модификатор сложности добычи/крафта/улучшения. */
export const ITEM_QUALITY = {
  poor:    { key: "poor",    label: "Низкое",     abbr: "Poor.Q", acqMod:  10 },
  common:  { key: "common",  label: "Обычное",    abbr: "Comm.Q", acqMod:   0 },
  good:    { key: "good",    label: "Хорошее",    abbr: "Good.Q", acqMod: -10 },
  best:    { key: "best",    label: "Высшее",     abbr: "Best.Q", acqMod: -20 },
  // Ремесленное — уровень друкхари. У имперского снаряжения его не бывает, но
  // держим в общем реестре, чтобы выпадашки и нормализация не ломались.
  artisan: { key: "artisan", label: "Ремесленное", abbr: "Arts.Q", acqMod: -70, drukhariOnly: true }
};

export const ITEM_QUALITY_LIST  = ["poor", "common", "good", "best"];
export const DRUKHARI_QUALITY_LIST = ["poor", "common", "good", "best", "artisan"];

// Модификаторы добычи у друкхари СВОИ — Good и Best вдвое щедрее имперских.
const DRUKHARI_ACQ = { poor: 10, common: 0, good: -20, best: -30, artisan: -70 };

/** Нормализует ключ качества (устаревшее "best"="лучшее" тоже допускается). */
export function normQuality(q) {
  return ITEM_QUALITY[q] ? q : "common";
}

/** Собирает полный путь вложенных папок предмета (до 6 уровней вверх). */
function collectFolderPath(item) {
  const parts = [];
  let f = item?.folder;
  let guard = 0;
  while (f && guard++ < 6) {
    if (f.name) parts.push(f.name);
    f = f.folder;
  }
  if (Array.isArray(item?.system?.folderPath)) parts.push(...item.system.folderPath);
  return parts.join(" ");
}

/** Друкхарийское ли снаряжение — у него своя таблица качества (включая авто-определение по источнику/папкам/имени). */
export function isDrukhariItem(item) {
  if (!item) return false;
  if (item.system?.drukhari === true) return true;
  if (item.type === "armor" && item.system?.armorType === "drukhari") return true;
  const src = `${item.system?.source || ""} ${collectFolderPath(item)} ${item.name || ""}`;
  return /друкхар|drukhari|коммораг|кабал|гемункул|инкуб|клайв|осколочн|splinter|haemoncul|ghostplate|призрачн.*брон|психокостяной ткан/i.test(src);
}

const ELDAR_WEAPON_TYPES = new Set(["shuriken", "wraithbone", "fusion", "prisma", "monofilament"]);
const ELDAR_WEAPON_PROPS = new Set([
  "eldarAccurate", "eldarPrecise", "eldarRazorSharp", "witchEdge",
  "distortion", "impulse", "aspect", "stepByStep", "duelingWeapon"
]);
const ELDAR_ARMOR_PROPS = new Set(["runesOfProtection", "wraithboneRegen", "aspect"]);

/** Эльдарское ли снаряжение (Азуриане / Арлекины / Экзодиты / Иннари) — своя таблица качества с Arts.Q и Рунами Защиты. */
export function isEldarItem(item) {
  if (!item || isDrukhariItem(item)) return false;
  if (item.system?.eldar === true) return true;
  if (item.system?.book === "aeldari") return true;
  if (item.type === "weapon" && ELDAR_WEAPON_TYPES.has(item.system?.weaponType)) return true;
  if (item.type === "armor" && item.system?.armorType === "aspect") return true;
  const wProps = Array.isArray(item.system?.weaponProps) ? item.system.weaponProps : [];
  if (wProps.some(p => ELDAR_WEAPON_PROPS.has(typeof p === "string" ? p : p?.key))) return true;
  const aProps = Array.isArray(item.system?.properties) ? item.system.properties : [];
  if (aProps.some(p => ELDAR_ARMOR_PROPS.has(p))) return true;
  const src = `${item.system?.source || ""} ${collectFolderPath(item)} ${item.name || ""}`;
  return /аэльдар|азуриан|эльдар|арлекин|экзодит|иннари|aeldari|eldar|shuriken|сюрикен|психокост|wraithbone|aspect|аспектн|голо-?пол|holo-?field|руническ.*брон|rune armou?r/i.test(src);
}

/**
 * Проставляет system.drukhari / system.eldar при копировании предмета из компендиума
 * на актёра (где delete obj.folder стирает папки, по которым раньше определялось происхождение).
 */
export function stampQualityOriginFlags(srcDoc, targetObj) {
  if (!srcDoc || !targetObj?.system) return targetObj;
  if (isDrukhariItem(srcDoc)) {
    targetObj.system.drukhari = true;
    targetObj.system.eldar = false;
  } else if (isEldarItem(srcDoc)) {
    targetObj.system.eldar = true;
    targetObj.system.drukhari = false;
  }
  return targetObj;
}

export function qualityInfo(q) {
  return ITEM_QUALITY[normQuality(q)];
}

/**
 * Модификатор сложности реквизиции/покупки/крафта/улучшения.
 * Вторым аргументом можно передать предмет — у друкхарийского/эльдарского своя шкала.
 */
export function qualityAcqMod(q, item = null) {
  const k = normQuality(q);
  if (item && (isDrukhariItem(item) || isEldarItem(item))) return DRUKHARI_ACQ[k] ?? 0;
  return ITEM_QUALITY[k].acqMod;
}

/** Список качеств для выпадашки конкретного предмета. */
export function qualityListFor(item) {
  return (isDrukhariItem(item) || isEldarItem(item)) ? DRUKHARI_QUALITY_LIST : ITEM_QUALITY_LIST;
}

/**
 * Повышение качества (моды, крафт, улучшения) не может дотянуть до Arts.Q —
 * ремесленный уровень получают только из рук мастера, а не апгрейдом.
 */
export function capUpgradeQuality(q) {
  return normQuality(q) === "artisan" ? "best" : normQuality(q);
}

// ─── Типовые эффекты качества ────────────────────────────────────────────────
// Возвращает { auto:{...}, reminders:[строки] } для конкретного предмета.
// Foundry-тип предмета → «категория качества» из книги:
//   weapon(ranged) — Стрелковое; weapon(melee/thrown) — Рукопашное;
//   armor — Броня; forcefield — Силовые Щиты; gear/tool/прочее — Прочее снаряжение.

const MELEE_CLASSES = new Set(["melee", "thrown"]);

/** Определяет категорию качества по предмету Foundry. */
export function qualityCategory(item) {
  const t = item?.type;
  if (t === "weapon") {
    return MELEE_CLASSES.has(item?.system?.weaponClass) ? "meleeWeapon" : "rangedWeapon";
  }
  if (t === "armor")      return "armor";
  if (t === "forcefield") return "shield";
  if (t === "gear" && item?.system?.isRig && item?.system?.gearCategory === "rig") return "rig";
  return "misc"; // gear, tool, cybernetic, implant и прочее
}

/**
 * Разрешает эффекты качества предмета.
 * @returns {{ cat:string, info:object, auto:object, reminders:string[] }}
 *   auto может содержать:
 *     reliabilityMod  — модификатор Надёжности (стрелковое)
 *     testMod         — модификатор тестов с предметом (рукопашное/прочее)
 *     damageMod       — модификатор урона (рукопашное Best)
 *     agiTestMod      — модификатор тестов Ловкости носителя (броня Poor)
 *     apAll / apJoints — бонус AP (броня Best)
 *     overloadMod     — модификатор рейтинга Перегрузки (щит), уже с клампом ≥1
 *     losesPrimitive  — предмет теряет Primitive (если имел)
 */
export function qualityEffects(item) {
  const cat  = qualityCategory(item);
  const q    = normQuality(item?.system?.quality);
  const info = ITEM_QUALITY[q];
  const auto = {};
  const reminders = [];
  if (isBeastMask(item)) return { cat, info, auto, reminders: ["Качество Маски Повелителя Зверей меняет только её внешний вид."] };

  if (cat === "rig") {
    const prof = resolveRigProfile(item, item?.parent || null);
    auto.rigProfile = prof;
    if (prof.qualitySummary) reminders.push(prof.qualitySummary);
    return { cat, info, auto, reminders };
  }

  // Луки (DoomBC Core, стр. 192): качество модифицирует maxDraw (Poor −1, Good +1, Best +2).
  const hasDrawProp = item?.type === "weapon" && Array.isArray(item?.system?.weaponProps)
    && item.system.weaponProps.some(p => (typeof p === "string" ? p : p?.key) === "draw");

  // У друкхари и эльдар свои таблицы эффектов (Arts.Q, Руны Защиты и т.д.).
  if (isDrukhariItem(item)) return drukhariQualityEffects(cat, q, info);
  if (isEldarItem(item))    return eldarQualityEffects(cat, q, info);

  switch (cat) {
    case "rangedWeapon":
      if (q === "poor") { auto.reliabilityMod = -1; reminders.push("Низкое: Надёжность −1."); }
      if (q === "good") { auto.reliabilityMod = +1; reminders.push("Хорошее: Надёжность +1."); }
      if (q === "best") {
        auto.reliabilityMod = +2; auto.losesPrimitive = true;
        reminders.push("Высшее: Надёжность +2; теряет Primitive, если имело.");
      }
      if (hasDrawProp) {
        const dm = q === "poor" ? -1 : q === "good" ? 1 : q === "best" ? 2 : 0;
        if (dm) {
          auto.maxDrawMod = dm;
          reminders.push(`Лук (Draw): maxDraw ${dm > 0 ? `+${dm}` : `−${Math.abs(dm)}`}.`);
        }
      }
      break;

    case "meleeWeapon":
      if (q === "poor") { auto.testMod = -10; reminders.push("Низкое: −10 на все тесты с оружием."); }
      if (q === "good") { auto.testMod =  +5; reminders.push("Хорошее: +5 на все тесты с оружием."); }
      if (q === "best") {
        auto.testMod = +10; auto.damageMod = +1; auto.losesPrimitive = true;
        reminders.push("Высшее: +10 на все тесты, +1 к урону; теряет Primitive, если имело.");
      }
      break;

    case "armor":
      // Качество двигает Max.A и запас воздуха Пустотной брони (стр. 227).
      if (q === "poor") {
        auto.agiTestMod = -10; auto.maxAgiMod = -10; auto.voidHoursMod = -3;
        reminders.push("Низкое: −10 на все тесты Ловкости; Max.A −10; запас воздуха −3 ч.");
      }
      if (q === "good") {
        auto.jointAimMod = -10; auto.maxAgiMod = 5; auto.voidHoursMod = 6;
        reminders.push("Хорошее: −10 на Избирательные атаки по сочленениям и визорам носителя; Max.A +5; запас воздуха +6 ч.");
      }
      if (q === "best") {
        auto.jointAimMod = -10; auto.apAll = 1; auto.apJoints = 2; auto.losesPrimitive = true;
        auto.maxAgiMod = 10; auto.voidUnlimited = true;
        reminders.push("Высшее: −10 по сочленениям/визорам; +1 AP всем частям и +2 AP в сочленения после уменьшения; теряет Primitive; Max.A +10; запас воздуха не ограничен.");
      }
      break;

    case "shield":
      if (q === "poor") { auto.overloadMod = +10; reminders.push("Низкое: +10 к рейтингу Перегрузки."); }
      if (q === "good") { auto.overloadMod =  -5; reminders.push("Хорошее: −5 к рейтингу Перегрузки (до мин. 1)."); }
      if (q === "best") { auto.overloadMod = -10; reminders.push("Высшее: −10 к рейтингу Перегрузки (до мин. 1)."); }
      break;

    default: // misc — «Прочее снаряжение»
      if (q === "poor") { auto.testMod = -10; reminders.push("Низкое: −10 на тесты с этим снаряжением."); }
      if (q === "good") { auto.testMod =  +5; reminders.push("Хорошее: +5 на тесты с этим снаряжением."); }
      if (q === "best") { auto.testMod = +10; reminders.push("Высшее: +10 на тесты с этим снаряжением."); }
      break;
  }

  // Применяем выбранные варианты «ИЛИ / на выбор» (system.qualityVariant: вес, реакции, памятка)
  const rawVariant = String(item?.system?.qualityVariant || "").trim();
  if (rawVariant && !item?._whSkipVariantResolve) {
    const spec = resolveQualityChoiceSpec({ ...item, _whSkipVariantResolve: true }, q);
    if (spec?.kind === "itemVariant" && spec.selected?.length) {
      const selSet = new Set(spec.selected);
      const chosen = spec.options.filter(o => selSet.has(o.key));
      if (chosen.length) {
        auto.selectedVariants = chosen.map(o => ({ key: o.key, label: o.label, desc: o.desc || "" }));
        for (const o of chosen) {
          const fullTxt = `${o.label} ${o.desc || ""}`;
          const wtMatch = /(?:весом|вес|версии)\s+(\d+(?:[.,]\d+)?)\s*кг/i.exec(fullTxt);
          if (wtMatch) {
            const parsedW = parseFloat(wtMatch[1].replace(",", "."));
            if (Number.isFinite(parsedW) && parsedW >= 0) auto.weightOverride = parsedW;
          }
          const rxMatch = /[+＋]\s*(\d+)\s*Реакц/i.exec(fullTxt);
          if (rxMatch) {
            auto.reactionsMod = (auto.reactionsMod || 0) + (Number(rxMatch[1]) || 0);
          }
        }
        reminders.push(`Выбранный вариант (${info.abbr}): ${chosen.map(o => o.label).join(" + ")}.`);
      }
    }
  }

  return { cat, info, auto, reminders };
}

/** Применяет модификатор Перегрузки щита от качества с клампом до мин. 1. */
export function applyShieldOverloadQuality(baseOverload, q, item = null) {
  const qual = normQuality(q ?? item?.system?.quality);
  const sys = item && typeof item === "object"
    ? {
        ...(item.system || {}),
        quality: qual,
        ...(item.drukhari !== undefined ? { drukhari: !!item.drukhari } : {}),
        ...(item.eldar !== undefined ? { eldar: !!item.eldar } : {}),
        ...(item.source !== undefined ? { source: item.source } : {})
      }
    : { quality: qual, ...(qual === "artisan" ? { drukhari: true } : {}) };
  const synth = {
    type: "forcefield",
    name: item?.name || "",
    folder: item?.folder || null,
    system: sys
  };
  const { auto } = qualityEffects(synth);
  if (typeof auto.overloadMod !== "number") return baseOverload;
  if (baseOverload <= 0) return baseOverload; // 0 = не перегружается — не трогаем
  const v = baseOverload + auto.overloadMod;
  return auto.overloadMod < 0 ? Math.max(1, v) : v;
}

/** Применяет модификатор Рейтинга щита от качества (напр. Arts.Q +5 до макс. 99) с клампом 90/99. */
export function applyShieldRatingQuality(baseRating, overloadThreshold = 0, q = null, item = null) {
  const qual = normQuality(q ?? item?.system?.quality);
  const sys = item && typeof item === "object"
    ? {
        ...(item.system || {}),
        quality: qual,
        ...(item.drukhari !== undefined ? { drukhari: !!item.drukhari } : {}),
        ...(item.eldar !== undefined ? { eldar: !!item.eldar } : {}),
        ...(item.source !== undefined ? { source: item.source } : {})
      }
    : { quality: qual, ...(qual === "artisan" ? { drukhari: true } : {}) };
  const synth = {
    type: "forcefield",
    name: item?.name || "",
    folder: item?.folder || null,
    system: sys
  };
  const { auto } = qualityEffects(synth);
  const mod = Number(auto.ratingMod) || 0;
  const baseCap = (Number(overloadThreshold) || 0) > 0 ? 99 : 90;
  const cap = Math.max(baseCap, Number(auto.ratingCap) || baseCap);
  return Math.max(0, Math.min(cap, (Number(baseRating) || 0) + mod));
}

const INLINE_Q_TAGS = Object.freeze({
  poor:    /^(?:Poor\.Q|Низкое)\s*(?:\([^)]*\))?\s*(?::|(?=\+))\s*(.+)$/i,
  good:    /^(?:Good\.Q|Хорошее)\s*(?:\([^)]*\))?\s*(?::|(?=\+))\s*(.+)$/i,
  best:    /^(?:Best\.Q|Высшее)\s*(?:\([^)]*\))?\s*(?::|(?=\+))\s*(.+)$/i,
  artisan: /^(?:Arts\.Q|Ремесленное)\s*(?:\([^)]*\))?\s*(?::|(?=\+))\s*(.+)$/i
});

/** Извлекает строку конкретного качества (Poor.Q:/Good.Q:/Best.Q:) из многострочного текста эффекта (биоимпланты и др.). */
function extractInlineQualityLine(effectText, qKey) {
  const re = INLINE_Q_TAGS[qKey];
  if (!re || !effectText) return "";
  const lines = String(effectText).split(/\r?\n/);
  for (const raw of lines) {
    const m = raw.trim().match(re);
    if (m && m[1]) return m[1].trim();
  }
  return "";
}

/**
 * Текст качества для указанного уровня (poor/good/best/artisan):
 *  1) system.qualityEffects[q]
 *  2) implantMech(name, category).q[q] (для имплантов/кибернетики)
 *  3) встроенная строка «Good.Q: ...» / «Best.Q: ...» в system.effect (биоимпланты Друкхари и т.п.)
 */
export function itemSpecificQualityForLevel(item, qKey) {
  const q = normQuality(qKey);
  const direct = String(item?.system?.qualityEffects?.[q] || "").trim();
  if (direct) return direct;
  if (item?.type === "implant" || item?.type === "cybernetic") {
    const mech = implantMech(item.name, item.system?.category);
    const mq = String(mech?.q?.[q] || "").trim();
    if (mq) return mq;
  }
  if (q !== "common" && ["implant", "cybernetic", "gear", "tool"].includes(item?.type)) {
    const inline = extractInlineQualityLine(item?.system?.effect, q);
    if (inline) return inline;
  }
  return "";
}

/**
 * Текст качества, специфичный для конкретного предмета библиотеки.
 * Читает system.qualityEffects.{poor,good,best}, implantMech.q и строки качества в system.effect.
 */
export function itemSpecificQuality(item, qualityOverride = null) {
  const q = normQuality(qualityOverride ?? item?.system?.quality);
  return itemSpecificQualityForLevel(item, q);
}

/**
 * HTML-блок «Качество» для карточки предмета в чате: общий типовой эффект +
 * специфичный для предмета текст текущего уровня качества + выбранный вариант ИЛИ.
 */
export function buildQualityChatBlock(item) {
  const q = normQuality(item?.system?.quality);
  const spec = itemSpecificQuality(item);
  const choiceSpec = resolveQualityChoiceSpec(item);
  if (q === "common" && !spec && !choiceSpec) return "";
  const { info, reminders } = qualityEffects(item);
  const lines = [];
  for (const r of reminders) lines.push(`<div class="roll-wprop">${r}</div>`);
  if (spec) lines.push(`<div class="roll-wprop"><b>${esc(info.abbr)}:</b> ${esc(spec)}</div>`);
  if (choiceSpec) {
    if (choiceSpec.summaryLabel) {
      lines.push(`<div class="roll-wprop"><b>Выбрано:</b> ${esc(choiceSpec.summaryLabel)}</div>`);
    } else if (!choiceSpec.complete) {
      lines.push(`<div class="roll-wprop"><i>Вариант качества не выбран (${choiceSpec.selected.length}/${choiceSpec.pickCount}).</i></div>`);
    }
  }
  if (!lines.length) return "";
  // Свёрнуто по умолчанию (как и свойства оружия) — карточка боя и так длинная.
  return `
    <details class="roll-collapsible roll-note-collapsible">
      <summary class="roll-section-head"><span class="roll-sum-title">Качество — ${info.label} (${info.abbr})</span></summary>
      ${lines.join("")}
    </details>`;
}

// ─── Качество друкхарийского снаряжения ──────────────────────────────────────
// Отдельная таблица: значения не совпадают с имперскими ни в одной строке,
// плюс пятый уровень Arts.Q. Рукопашное Poor.Q у друкхари мягче (−5 против −10),
// а Good/Best/Arts заметно щедрее — тонкость эльдарской работы.
function drukhariQualityEffects(cat, q, info) {
  const auto = {};
  const reminders = [];
  const R = (t) => reminders.push(t);

  switch (cat) {
    case "rangedWeapon":
      if (q === "poor")    { auto.reliabilityMod = -1; auto.opticSlots = 2; R("Низкое: Надёжность −1."); }
      if (q === "common")  { auto.opticSlots = 2; }
      if (q === "good")    { auto.reliabilityMod = +1; auto.damageMod = +1; auto.opticSlots = 3; R("Хорошее: Надёжность +1, +1 к урону; до 3 прицелов."); }
      if (q === "best")    { auto.reliabilityMod = +2; auto.damageMod = +1; auto.opticSlots = 4; R("Высшее: Надёжность +2, +1 к урону; до 4 прицелов."); }
      // Книга Аэльдари: Ответвления — стрелковое Arts.Q Друкхари: Над. +4, +2 Dmg, +1 Pen.
      if (q === "artisan") { auto.reliabilityMod = +4; auto.damageMod = +2; auto.penMod = +1; auto.opticSlots = 5; R("Ремесленное (Arts.Q): Надёжность +4, +2 к урону, +1 Pen; до 5 прицелов."); }
      break;

    case "meleeWeapon":
      if (q === "poor")    { auto.testMod = -5;  R("Низкое: −5 на все тесты с этим оружием."); }
      if (q === "good")    { auto.testMod = +5;  auto.damageMod = +1; R("Хорошее: +5 на все тесты, +1 к урону."); }
      if (q === "best")    {
        auto.testMod = +10; auto.damageMod = +2; auto.penMod = +1;
        auto.grantsPropChoice = ["stepByStep", "duelingWeapon"];
        R("Высшее: +10 на все тесты, +2 к урону, +1 Pen; даёт Step By Step ИЛИ Dueling Weapon (на выбор).");
      }
      if (q === "artisan") {
        auto.testMod = +15; auto.damageMod = +2; auto.penMod = +2;
        auto.grantsProps = ["stepByStep", "duelingWeapon"];
        R("Ремесленное: +15 на все тесты, +2 к урону, +2 Pen; даёт и Step By Step, и Dueling Weapon.");
      }
      break;

    case "armor":
      // Друкхарийская броня: качество двигает чистый AP, а Poor.Q добавляет Сочленения.
      if (q === "poor")    { auto.addsJoints = true; R("Низкое: броня получает Сочленения."); }
      if (q === "good")    { auto.apAll = 1; R("Хорошее: +1 AP во всех частях тела."); }
      if (q === "best")    { auto.apAll = 2; R("Высшее: +2 AP во всех частях тела."); }
      if (q === "artisan") { auto.apAll = 3; R("Ремесленное: +3 AP во всех частях тела."); }
      break;

    case "shield":
      if (q === "poor")    { auto.overloadMod = +5;  R("Низкое: +5 к рейтингу Перегрузки."); }
      if (q === "good")    { auto.overloadMod = -5;  R("Хорошее: −5 к рейтингу Перегрузки (до мин. 1)."); }
      if (q === "best")    { auto.overloadMod = -10; R("Высшее: −10 к рейтингу Перегрузки (до мин. 1)."); }
      if (q === "artisan") {
        auto.overloadMod = -15; auto.ratingMod = +5; auto.ratingCap = 99; auto.painReroll = true;
        R("Ремесленное: −15 к рейтингу Перегрузки (до мин. 1), +5 к рейтингу щита (до макс. 99); Силовой Щит можно перебрасывать за Очки Боли.");
      }
      break;

    default: // Прочее снаряжение
      if (q === "poor")    { auto.testMod = -5;  R("Низкое: −5 на тесты с этим снаряжением."); }
      if (q === "good")    { auto.testMod = +10; R("Хорошее: +10 на тесты с этим снаряжением."); }
      if (q === "best")    { auto.testMod = +15; R("Высшее: +15 на тесты с этим снаряжением."); }
      if (q === "artisan") { auto.testMod = +25; R("Ремесленное: +25 на тесты с этим снаряжением."); }
      break;
  }
  return { cat, info, auto, reminders, drukhari: true };
}

// ─── Качество эльдарского снаряжения (Азуриане / Арлекины / Экзодиты) ───────
// Стрелковое Arts.Q даёт +1 Pen; броня Best.Q/Arts.Q даёт Руны Защиты (+1/+2 бPR).
function eldarQualityEffects(cat, q, info) {
  const auto = {};
  const reminders = [];
  const R = (t) => reminders.push(t);

  switch (cat) {
    case "rangedWeapon":
      if (q === "poor")    { auto.reliabilityMod = -1; auto.opticSlots = 2; R("Низкое: Надёжность −1."); }
      if (q === "common")  { auto.opticSlots = 2; }
      if (q === "good")    { auto.reliabilityMod = +1; auto.damageMod = +1; auto.opticSlots = 3; R("Хорошее: Надёжность +1, +1 к урону; до 3 прицелов."); }
      if (q === "best")    { auto.reliabilityMod = +2; auto.damageMod = +1; auto.opticSlots = 4; R("Высшее: Надёжность +2, +1 к урону; до 4 прицелов."); }
      if (q === "artisan") { auto.reliabilityMod = +4; auto.damageMod = +2; auto.penMod = +1; auto.opticSlots = 5; R("Ремесленное (Arts.Q): Надёжность +4, +2 к урону, +1 Pen; до 5 прицелов."); }
      break;

    case "meleeWeapon":
      if (q === "poor")    { auto.testMod = -5;  R("Низкое: −5 на все тесты с этим оружием."); }
      if (q === "good")    { auto.testMod = +5;  auto.damageMod = +1; R("Хорошее: +5 на все тесты, +1 к урону."); }
      if (q === "best")    { auto.testMod = +10; auto.damageMod = +2; auto.penMod = +1; auto.grantsPropChoice = ["stepByStep", "duelingWeapon"]; R("Высшее: +10 на все тесты, +2 к урону, +1 Pen; даёт Step By Step ИЛИ Dueling Weapon."); }
      if (q === "artisan") { auto.testMod = +15; auto.damageMod = +2; auto.penMod = +2; auto.grantsProps = ["stepByStep", "duelingWeapon"]; R("Ремесленное (Arts.Q): +15 на все тесты, +2 к урону, +2 Pen; даёт Step By Step и Dueling Weapon."); }
      break;

    case "armor":
      if (q === "poor")    { auto.addsJoints = true; R("Низкое: броня получает Сочленения."); }
      if (q === "good")    { auto.apAll = 1; R("Хорошее: +1 AP во всех частях тела."); }
      if (q === "best")    { auto.apAll = 1; auto.runesOfProtection = 1; R("Высшее: +1 AP во всех частях тела; Руны Защиты (+1 бPR)."); }
      if (q === "artisan") { auto.apAll = 1; auto.runesOfProtection = 2; R("Ремесленное (Arts.Q): +1 AP во всех частях тела; Руны Защиты (+2 бPR)."); }
      break;

    case "shield":
      if (q === "poor")    { auto.overloadMod = +5;  R("Низкое: +5 к рейтингу Перегрузки."); }
      if (q === "good")    { auto.overloadMod = -5;  R("Хорошее: −5 к рейтингу Перегрузки (до мин. 1)."); }
      if (q === "best")    { auto.overloadMod = -10; R("Высшее: −10 к рейтингу Перегрузки (до мин. 1)."); }
      if (q === "artisan") { auto.overloadMod = -15; auto.ratingMod = +5; auto.ratingCap = 99; auto.fateReroll = true; R("Ремесленное (Arts.Q): −15 к Перегрузке (мин. 1), +5 к рейтингу (макс. 99); можно перебрасывать за Очки Судьбы."); }
      break;

    default:
      if (q === "poor")    { auto.testMod = -5;  R("Низкое: −5 на тесты с этим снаряжением."); }
      if (q === "good")    { auto.testMod = +10; R("Хорошее: +10 на тесты с этим снаряжением."); }
      if (q === "best")    { auto.testMod = +15; R("Высшее: +15 на тесты с этим снаряжением."); }
      if (q === "artisan") { auto.testMod = +25; R("Ремесленное (Arts.Q): +25 на тесты с этим снаряжением."); }
      break;
  }
  return { cat, info, auto, reminders, eldar: true };
}

/**
 * Аккуратно прибавляет числовой бонус качества к формуле урона ("5d5" + 2 → "5d5+2",
 * "1d10+3" + 2 → "1d10+5", "1d10-1" + 1 → "1d10", "1d10+S.b" + 1 → "1d10+S.b+1").
 */
export function applyDamageFormulaMod(rawFormula, delta) {
  const d = Number(delta) || 0;
  const base = String(rawFormula || "").trim();
  if (!base || !d) return base;
  const m = base.match(/^(.*?)([+-])\s*(\d+)\s*$/);
  if (m) {
    const head = m[1].trim();
    const cur = (m[2] === "-" ? -1 : 1) * parseInt(m[3], 10);
    const next = cur + d;
    if (next === 0) return head;
    return `${head}${next > 0 ? "+" : "-"}${Math.abs(next)}`;
  }
  return `${base}${d > 0 ? "+" : "-"}${Math.abs(d)}`;
}

// ════════════════════════════════════════════════════════════════════════════
//  ЕДИНЫЙ ДВИЖОК ВЫБОРА ВАРИАНТОВ КАЧЕСТВА («ИЛИ / НА ВЫБОР»)
//  Покрывает все 4 категории системы:
//   1. weaponProp  — Best.Q рукопашного Аэльдари/Друкхари (Шаг За Шагом / Дуэлянтское)
//   2. shipPicks   — модификаторы качества корабельных узлов (лэнсы, макробатареи, узлы)
//   3. rigVariant  — компоновка разгрузок (Бандольер / Пояс при Good.Q / Best.Q)
//   4. itemVariant — «ИЛИ / выбор: / один из: / 1)...2)...» в qualityEffects,
//                    implantMech.q и биоимплантах Друкхари
// ════════════════════════════════════════════════════════════════════════════

const SHIP_OPT_DESC = Object.freeze({
  "e+1":    "Повышает энергопотребление узла на +1 (или снижает выработку).",
  "e-1":    "Снижает энергопотребление на −1 (или +1 к выработке; мин. 1).",
  "gen-2":  "Снижает выработку энергии генератора на −2 (мин. 1).",
  "spc+1":  "Узел занимает на +1 больше Пространства корпуса (SPC).",
  "spc-1":  "Узел занимает на −1 меньше Пространства корпуса (мин. 1).",
  "s-1":    "Снижает Силу залпа орудия на −1 (мин. 1).",
  "s+1":    "Повышает Силу залпа орудия на +1.",
  "dmg-1":  "Снижает урон орудия на −1.",
  "dmg+1":  "Повышает урон орудия на +1.",
  "crit+1": "Ухудшает порог критического попадания на +1.",
  "crit-1": "Улучшает порог критического попадания на −1 (мин. 1).",
  "rng-1":  "Снижает дальность стрельбы на −1 ПЕ (мин. 1).",
  "rng+1":  "Увеличивает дальность стрельбы на +1 ПЕ."
});

const RIG_OPT_DESC = Object.freeze({
  mag2:     "Два магнитных замка 2×1 вместо всех карманов (быстрое извлечение).",
  hybrid:   "Комбинированная компоновка: два кармана 1×1 и один магнитный замок 2×1.",
  pockets:  "Классическая компоновка: четыре передних кармана 1×1 без замков.",
  mag:      "Четыре кармана 1×1 и два магнитных замка 2×1 (одноручное рукопашное или длинный меч).",
  holsters: "Четыре кармана 1×1 и два боковых крепления (кобуры, ножны или петли)."
});

function _capFirst(s) {
  const t = String(s || "").trim();
  if (!t) return "";
  return t.charAt(0).toLocaleUpperCase("ru") + t.slice(1);
}

function _stripOuterParens(text) {
  let depth = 0;
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(") { depth++; continue; }
    if (ch === ")") { depth = Math.max(0, depth - 1); continue; }
    if (depth === 0) out += ch;
  }
  return out;
}

/** Делит строку по разделителю только на верхнем уровне (вне скобок). */
function _splitTopLevel(str, regex) {
  const text = String(str || "");
  const parts = [];
  let depth = 0;
  let start = 0;
  const re = new RegExp(regex.source, regex.flags.includes("g") ? regex.flags : `${regex.flags}g`);
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      re.lastIndex = i;
      const m = re.exec(text);
      if (m && m.index === i) {
        parts.push(text.slice(start, i));
        start = i + m[0].length;
        i = start - 1;
      }
    }
  }
  parts.push(text.slice(start));
  return parts.map(p => p.trim()).filter(Boolean);
}

function _truncateShort(text, max = 36) {
  const s = String(text || "").trim().replace(/[.]+$/, "");
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1).trimEnd()}…`;
}

/** Превращает сырую строку варианта в { key, label, short, desc }. */
function _makeVariantOption(idx, rawText) {
  const clean = String(rawText || "").trim().replace(/^[-–—•,;:\s]+/, "").replace(/[;.\s]+$/, "").trim();
  if (!clean) return null;
  let label = _capFirst(clean);
  let desc = "";

  // «Заголовок: подробное описание» (напр. механизмы Инсигнии)
  const colonIdx = clean.indexOf(":");
  if (colonIdx > 2 && colonIdx <= 44 && !clean.slice(0, colonIdx).includes("(")) {
    const head = clean.slice(0, colonIdx).trim();
    const tail = clean.slice(colonIdx + 1).trim();
    if (tail.length >= 8) {
      label = _capFirst(head);
      desc = _capFirst(tail);
    }
  } else {
    // «Бескостный (Полным действием получать/убирать Трейт Amorphous)»
    const mParen = clean.match(/^([^(]{3,52}?)\s*\(([^)]{8,})\)\s*$/);
    if (mParen) {
      label = _capFirst(mParen[1].trim());
      desc = _capFirst(mParen[2].trim());
    } else if (clean.length > 56) {
      // Длинный вариант — делаем короткий заголовок, а полный текст в desc
      const mLead = clean.match(/^([^,;]{6,48}?)(?:\s+\(|[,;])(.+)$/);
      if (mLead) {
        label = _capFirst(mLead[1].trim());
        desc = _capFirst(clean);
      }
    }
  }

  return {
    key: `v${idx}`,
    label,
    short: _truncateShort(label, 34),
    desc
  };
}

// Стоп-слова, исключающие ложное срабатывание на броски, условия и боевые действия.
// В JS \b не поддерживает кириллицу — используем явные границы (?<![А-Яа-яЁёA-Za-z0-9_]).
const _WB = "(?<![А-Яа-яЁёA-Za-z0-9_])";
const NON_CHOICE_OUTER_RE = new RegExp([
  `${_WB}тест\\s+[A-ZА-ЯЁ]`,
  `требует\\s+[A-ZА-ЯЁ]\\s*[+−-]`,
  `${_WB}бросок${_WB}`,
  `${_WB}провал`,
  "выбросили",
  `${_WB}если(?![А-Яа-яЁё])`,
  `${_WB}при\\s+(?:получении|выбрасывании|выхватывании|беге|парировании|извлечении|крите|атаке|проявлении|уроне|непоглощ|полном)`,
  "раз в ход",
  `за\\s+(?:свободное|полудействие|полное|реакцию)`,
  "переключение\\s+(?:эффектов|режимов)",
  "можно\\s+транслировать",
  "касаясь\\s+",
  "надевается\\s+как",
  "переносится\\s+командой",
  "только\\s+в\\s+зданиях",
  "оба\\s+эффекта",
  "дистанция\\s+\\S+.*телепорт",
  "доп\\.\\s*полудействие",
  "берет\\s+за\\s+W\\.b"
].join("|"), "i");

/** Разбирает пронумерованные опции «1) ...; 2) ...; 3) ...» с сохранением вложенных скобок. */
function _parseNumberedVariants(text) {
  const s = String(text || "");
  const firstIdx = s.search(/(?:^|[\s:;—–-])1\)\s+/);
  if (firstIdx < 0) return null;
  const startPos = s.indexOf("1)", firstIdx);
  if (startPos < 0) return null;
  const prefix = s.slice(0, startPos).trim().replace(/[:;—–-\s]+$/, "");
  const body = s.slice(startPos);

  const items = [];
  let depth = 0;
  const starts = [];
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      const m = body.slice(i).match(/^(\d{1,2})\)\s+/);
      if (m && (i === 0 || /[\s;.]/.test(body[i - 1]))) {
        starts.push({ num: Number(m[1]), pos: i, len: m[0].length });
        i += m[0].length - 1;
      }
    }
  }
  if (starts.length < 2) return null;
  for (let i = 0; i < starts.length; i++) {
    const from = starts[i].pos + starts[i].len;
    const to = i + 1 < starts.length ? starts[i + 1].pos : body.length;
    const chunk = body.slice(from, to).trim().replace(/[;.\s]+$/, "");
    if (chunk) items.push(chunk);
  }
  if (items.length < 2) return null;
  const mPick = prefix.match(/(\d+)\s+эффект/i);
  const pickCount = mPick ? Math.max(1, Math.min(items.length - 1, Number(mPick[1]))) : 1;
  return { prefixNote: prefix, pickCount, rawOptions: items };
}

/** Разбирает списки механизмов/модулей в system.effect (напр. Инсигния Инквизитора). */
function _parseBulletMechanisms(item, qKey) {
  const eff = String(item?.system?.effect || "");
  if (!eff || !/на выбор/i.test(eff) || !eff.includes("•")) return null;
  const lines = eff.split(/\r?\n/);
  const bullets = [];
  let headerLine = "";
  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith("•")) {
      const body = t.replace(/^•\s*/, "").trim();
      if (body) bullets.push(body);
    } else if (!bullets.length && /на выбор/i.test(t)) {
      headerLine = t;
    }
  }
  if (bullets.length < 2) return null;
  let pickCount = 1;
  const mBase = headerLine.match(/до\s+(\d+)\s+[^(\n]*на выбор/i) || headerLine.match(/(\d+)\s+[^(\n]*на выбор/i);
  if (mBase) pickCount = Math.max(1, Number(mBase[1]) || 1);
  if (qKey === "best" || qKey === "artisan") {
    const mBest = headerLine.match(/Best\.Q\s*[—–-]\s*до\s*(\d+)/i);
    if (mBest) pickCount = Math.max(pickCount, Number(mBest[1]) || pickCount);
  }
  pickCount = Math.min(pickCount, bullets.length);
  const options = bullets.map((b, i) => _makeVariantOption(i, b)).filter(Boolean);
  if (options.length < 2) return null;
  return {
    title: pickCount > 1 ? `Встроенные механизмы (выберите до ${pickCount})` : "Выбор механизма",
    prefixNote: "",
    pickCount,
    options
  };
}

/**
 * Разбирает текст специфичного качества предмета на интерактивные варианты выбора («ИЛИ»).
 * Гарантирует отсутствие ложных срабатываний на броски/триггеры/боевые режимы.
 * @returns {{ title?: string, prefixNote: string, pickCount: number, options: Array<{key,label,short,desc}> } | null}
 */
export function parseItemQualityVariantOptions(rawText, { item = null, quality = "common" } = {}) {
  const text = String(rawText || "").trim();

  // 1) Нумерованный список эффектов (биоимпланты Друкхари Best.Q: «1) ...; 2) ...; 3) ...»)
  if (text) {
    const numParsed = _parseNumberedVariants(text);
    if (numParsed) {
      const options = numParsed.rawOptions.map((o, i) => _makeVariantOption(i, o)).filter(Boolean);
      if (options.length >= 2) {
        return {
          title: numParsed.pickCount > 1 ? `Эффекты качества (выберите ${numParsed.pickCount})` : "Дополнительный эффект качества",
          prefixNote: numParsed.prefixNote,
          pickCount: numParsed.pickCount,
          options
        };
      }
    }

    // 2) Ссылка вида «2 эффекта Good.Q» (напр. Бинарная Кора Best.Q)
    const mRef = text.match(/(\d+)\s+эффект(?:а|ов)?\s+Good\.Q/i);
    if (mRef && item && quality !== "good") {
      const goodText = itemSpecificQualityForLevel(item, "good");
      const goodParsed = goodText ? parseItemQualityVariantOptions(goodText, { item, quality: "good" }) : null;
      if (goodParsed && goodParsed.options.length >= 2) {
        const want = Math.max(1, Math.min(goodParsed.options.length, Number(mRef[1]) || 1));
        return {
          title: `Эффекты Good.Q (выберите ${want})`,
          prefixNote: text,
          pickCount: want,
          options: goodParsed.options
        };
      }
    }

    // 3) «один из: A / B / C» (напр. инструменты Механикум)
    const mOneOf = text.match(/^(.*?)один\s+из\s*:\s*(.+)$/i);
    if (mOneOf) {
      const rawOpts = _splitTopLevel(mOneOf[2], /\s+\/\s+/);
      const options = rawOpts.map((o, i) => _makeVariantOption(i, o)).filter(Boolean);
      if (options.length >= 2) {
        return {
          prefixNote: mOneOf[1].trim().replace(/[+:,;.\s]+$/, ""),
          pickCount: 1,
          options
        };
      }
    }

    // 4) «Выбор: A ИЛИ B ИЛИ C» (напр. Силовой Отталкивающий Купол)
    const mChoice = text.match(/^(.*?)выбор\s*:\s*(.+)$/i);
    if (mChoice) {
      const rawOpts = _splitTopLevel(mChoice[2], /\s+ИЛИ\s+/);
      const options = rawOpts.map((o, i) => _makeVariantOption(i, o)).filter(Boolean);
      if (options.length >= 2) {
        return {
          prefixNote: mChoice[1].trim().replace(/[:;.\s]+$/, ""),
          pickCount: 1,
          options
        };
      }
    }

    // 5) Группа в скобках с заглавным « ИЛИ »: «штраф Init −1 + (A ИЛИ B ИЛИ C)»
    const mParenOr = text.match(/^(.*?)\(([^()]*\s+ИЛИ\s+[^()]*)\)(.*)$/);
    if (mParenOr) {
      const rawOpts = _splitTopLevel(mParenOr[2], /\s+ИЛИ\s+/);
      const options = rawOpts.map((o, i) => _makeVariantOption(i, o)).filter(Boolean);
      if (options.length >= 2) {
        const pref = `${mParenOr[1].trim().replace(/[+:,;.\s]+$/, "")}${mParenOr[3].trim().replace(/^\.+/, "")}`.trim();
        return { prefixNote: pref, pickCount: 1, options };
      }
    }

    // 6) Явное заглавное « ИЛИ » вне скобок (Вокс-бусина, Портал Паутины, Обереги, Мышцы-Амортизаторы)
    if (/\s+ИЛИ\s+/.test(_stripOuterParens(text))) {
      // Отделяем вводное предложение/клаузу, если «ИЛИ» стоит во втором предложении (напр. «Тех-ограждение 5. A ИЛИ B»)
      const clauses = _splitTopLevel(text, /(?:(?<=[.;])\s+)/);
      const orIdx = clauses.findIndex(c => /\s+ИЛИ\s+/.test(_stripOuterParens(c)));
      if (orIdx >= 0) {
        const targetClause = clauses[orIdx];
        const prefixNote = [...clauses.slice(0, orIdx), ...clauses.slice(orIdx + 1)].join(" ").trim();
        // Спец-развёртка: «убирается штраф SPD ИЛИ инициативы (на выбор)»
        const mShort = targetClause.match(/^(убирается\s+штраф)\s+(.+?)\s+ИЛИ\s+(.+?)(?:\s*\(на выбор\))?\.?$/i);
        let rawOpts;
        if (mShort) {
          rawOpts = [`Убрать штраф ${mShort[2].trim()}`, `Убрать штраф ${mShort[3].trim()}`];
        } else {
          rawOpts = _splitTopLevel(targetClause.replace(/\s*\(на выбор\)\.?$/i, ""), /\s+ИЛИ\s+/);
        }
        const options = rawOpts.map((o, i) => _makeVariantOption(i, o)).filter(Boolean);
        if (options.length >= 2) {
          return { prefixNote, pickCount: 1, options };
        }
      }
    }

    // 7) «либо A, либо B» / «A, либо B» / «A, или B» / «A или B» — строго под анти-фильтром бросков/действий
    const clauses = _splitTopLevel(text, /(?<=;)\s+/);
    for (let ci = 0; ci < clauses.length; ci++) {
      const clause = clauses[ci].trim();
      const outer = _stripOuterParens(clause);
      if (NON_CHOICE_OUTER_RE.test(outer)) continue;

      // 7a) «либо A, либо B»
      const mEither = clause.match(/^либо\s+(.+?),?\s+либо\s+(.+)$/i);
      if (mEither) {
        const options = [mEither[1], mEither[2]].map((o, i) => _makeVariantOption(i, o)).filter(Boolean);
        if (options.length >= 2) {
          const prefixNote = clauses.filter((_, idx) => idx !== ci).join(" ").trim();
          return { prefixNote, pickCount: 1, options };
        }
      }

      // 7b) «A, либо B» (с учётом возможного «Плюс ...» во втором предложении)
      if (/,\s+либо\s+/i.test(outer)) {
        const sents = _splitTopLevel(clause, /(?<=\.)\s+(?=[А-ЯЁA-Z])/);
        const hitIdx = sents.findIndex(sn => /,\s+либо\s+/i.test(_stripOuterParens(sn)) && !NON_CHOICE_OUTER_RE.test(_stripOuterParens(sn)));
        if (hitIdx >= 0) {
          const rawOpts = _splitTopLevel(sents[hitIdx], /,\s+либо\s+/i);
          const options = rawOpts.map((o, i) => _makeVariantOption(i, o)).filter(Boolean);
          if (options.length >= 2) {
            const notes = [
              ...clauses.filter((_, idx) => idx !== ci),
              ...sents.filter((_, idx) => idx !== hitIdx)
            ].join(" ").trim();
            return { prefixNote: notes, pickCount: 1, options };
          }
        }
      }

      // 7c) «A, или B» (инструменты и снаряжение: чёткий перечислительный вариант)
      if (/,\s+или\s+/i.test(outer)) {
        const sents = _splitTopLevel(clause, /(?<=\.)\s+(?=[А-ЯЁA-Z0-9])/);
        const hitIdx = sents.findIndex(sn => /,\s+или\s+/i.test(_stripOuterParens(sn)) && !NON_CHOICE_OUTER_RE.test(_stripOuterParens(sn)));
        if (hitIdx >= 0) {
          const rawOpts = _splitTopLevel(sents[hitIdx], /,\s+или\s+/i);
          const options = rawOpts.map((o, i) => _makeVariantOption(i, o)).filter(Boolean);
          if (options.length >= 2) {
            const notes = [
              ...clauses.filter((_, idx) => idx !== ci),
              ...sents.filter((_, idx) => idx !== hitIdx)
            ].join(" ").trim();
            return { prefixNote: notes, pickCount: 1, options };
          }
        }
      }

      // 7d) Короткие конструкции «A или B» без запятой (напр. «Ч/б или только статичные изображения», «без Compact или неотличим от Респ. Блока»)
      if (/\s+или\s+/i.test(outer) && outer.length <= 72 && !/[^А-Яа-яЁёA-Za-z][а-яё]{4,}\.\s+[А-ЯЁA-Z]/.test(outer)) {
        const rawOpts = _splitTopLevel(clause, /\s+или\s+/i);
        if (rawOpts.length === 2 && rawOpts.every(o => o.length >= 3)) {
          const options = rawOpts.map((o, i) => _makeVariantOption(i, o)).filter(Boolean);
          if (options.length === 2) {
            const prefixNote = clauses.filter((_, idx) => idx !== ci).join(" ").trim();
            return { prefixNote, pickCount: 1, options };
          }
        }
      }
    }
  }

  // 8) Встроенные буллеты «на выбор» в описании предмета (Инсигния Инквизитора и аналоги)
  if (item) {
    const bulletParsed = _parseBulletMechanisms(item, quality);
    if (bulletParsed) return bulletParsed;

    // 9) Выбор подвида/типа/доставки при имплантации (Живая Татуировка, Феромонная Железа, Ядовитые Железы)
    const eff = String(item?.system?.effect || "");
    if (eff) {
      const mSub = eff.match(/При имплантации выбор подвида\s*:\s*([^\n]+?)(?:\.\s+Дефект|\n|$)/i);
      if (mSub && mSub[1]) {
        const rawOpts = _splitTopLevel(mSub[1].replace(/[.\s]+$/, ""), /\s+\/\s+/);
        const options = rawOpts.map((o, i) => _makeVariantOption(i, o)).filter(Boolean);
        if (options.length >= 2) {
          return { title: "Подвид имплантации", prefixNote: "", pickCount: 1, options };
        }
      }
      const mType = eff.match(/при имплантации выбор типа\s*[—–-]\s*([^\n.]+)/i);
      if (mType && mType[1]) {
        const rawOpts = _splitTopLevel(mType[1], /\s+или\s+/i);
        const options = rawOpts.map((o, i) => _makeVariantOption(i, o)).filter(Boolean);
        if (options.length >= 2) {
          return { title: "Тип имплантации", prefixNote: "", pickCount: 1, options };
        }
      }
      const mDel = eff.match(/При имплантации выбор доставки\s*:\s*([^\n]+?)(?:\.\s+Дефект|\n|$)/i);
      if (mDel && mDel[1]) {
        const rawOpts = _splitTopLevel(mDel[1].replace(/[.\s]+$/, ""), /\s+или\s+/i);
        const options = rawOpts.map((o, i) => _makeVariantOption(i, o)).filter(Boolean);
        if (options.length >= 2) {
          return { title: "Способ доставки", prefixNote: "", pickCount: 1, options };
        }
      }
    }
  }

  return null;
}

/** Приводит сырое значение выбора (строка, CSV, массив, payload-объект) к массиву ключей. */
export function normalizeChoiceKeys(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return [...new Set(raw.map(v => String(v || "").trim()).filter(Boolean))];
  if (typeof raw === "object" && Array.isArray(raw.keys)) return normalizeChoiceKeys(raw.keys);
  if (typeof raw === "string") {
    return [...new Set(raw.split(",").map(v => v.trim()).filter(Boolean))];
  }
  return [];
}

/**
 * Единая спецификация выбора варианта качества («ИЛИ / на выбор») для любого предмета.
 * Возвращает null, если на данном уровне качества у предмета нет выбора.
 */
export function resolveQualityChoiceSpec(item, qualityOverride = null, choiceOverride = null) {
  if (!item) return null;
  const baseSys = item.system || {};
  const allowedQualities = qualityListFor(item);
  const requested = normQuality(qualityOverride ?? baseSys.quality);
  const q = allowedQualities.includes(requested)
    ? requested
    : (requested === "artisan" && !allowedQualities.includes("artisan") ? "best" : requested);
  const info = ITEM_QUALITY[q] || ITEM_QUALITY.common;
  const hasOverride = choiceOverride !== null && choiceOverride !== undefined;
  const overrideKeys = hasOverride ? normalizeChoiceKeys(choiceOverride) : null;

  const synth = {
    ...item,
    type: item.type,
    name: item.name,
    folder: item.folder,
    parent: item.parent,
    system: { ...baseSys, quality: q }
  };

  // ── 1. Корабельный узел (лэнсы, макробатареи, прочие узлы) ────────────────
  if (item.type === "component") {
    if (baseSys.qualityCustom) return null;
    const def = qualityOptionsFor(synth.system);
    if (!def.pick || !def.options?.length) return null;
    const rawSel = hasOverride ? overrideKeys : normalizeChoiceKeys(baseSys.qualityPicks);
    const validSet = new Set(def.options.map(o => o.key));
    const selected = rawSel.filter(k => validSet.has(k)).slice(0, def.pick);
    const selSet = new Set(selected);
    const options = def.options.map(m => ({
      key: m.key,
      label: m.label,
      short: m.label,
      desc: SHIP_OPT_DESC[m.key] || "",
      selected: selSet.has(m.key)
    }));
    const missing = Math.max(0, def.pick - selected.length);
    const summaryLabel = options.filter(o => o.selected).map(o => o.short).join(", ");
    return {
      kind: "shipPicks",
      field: "qualityPicks",
      mode: def.pick > 1 ? "multi" : "single",
      pickCount: def.pick,
      quality: q,
      title: def.pick > 1 ? `Модификаторы узла (${info.abbr})` : `Модификатор узла (${info.abbr})`,
      subtitle: def.fixed?.length ? `Всегда: ${def.fixed.map(m => m.label).join(", ")}` : "",
      badgeText: missing > 0 ? `Выберите: ${selected.length} / ${def.pick}` : `Выбрано: ${selected.length} / ${def.pick}`,
      selected,
      missing,
      complete: missing === 0,
      summaryLabel,
      options
    };
  }

  const qe = qualityEffects(synth);
  const auto = qe.auto || {};

  // ── 2. Рукопашное оружие Аэльдари / Друкхари при Best.Q ───────────────────
  if (item.type === "weapon" && Array.isArray(auto.grantsPropChoice) && auto.grantsPropChoice.length >= 2) {
    const validKeys = auto.grantsPropChoice;
    const rawSel = hasOverride ? overrideKeys : normalizeChoiceKeys(baseSys.qualityPropChoice);
    const selected = rawSel.filter(k => validKeys.includes(k)).slice(0, 1);
    const selSet = new Set(selected);
    const options = validKeys.map(key => {
      const def = WEAPON_PROPERTIES[key];
      const lbl = def?.label || key;
      return {
        key,
        label: lbl,
        short: lbl,
        desc: def?.desc || "",
        selected: selSet.has(key)
      };
    });
    const missing = selected.length ? 0 : 1;
    const summaryLabel = options.find(o => o.selected)?.short || "";
    return {
      kind: "weaponProp",
      field: "qualityPropChoice",
      mode: "single",
      pickCount: 1,
      quality: q,
      title: `Бонусное свойство (${info.abbr})`,
      subtitle: "",
      badgeText: missing > 0 ? "Выберите 1 из 2" : `Выбрано: ${summaryLabel}`,
      selected,
      missing,
      complete: missing === 0,
      summaryLabel,
      options
    };
  }

  // ── 3. Разгрузки (Бандольер / Пояс) при Good.Q / Best.Q ───────────────────
  if (qe.cat === "rig" && Array.isArray(auto.rigProfile?.variants) && auto.rigProfile.variants.length >= 2) {
    const variants = auto.rigProfile.variants;
    const validSet = new Set(variants.map(v => v.key));
    const rawSel = hasOverride ? overrideKeys : normalizeChoiceKeys(baseSys.rig?.variant);
    const picked = rawSel.find(k => validSet.has(k)) || auto.rigProfile.variant || variants[0].key;
    const selected = [picked];
    const options = variants.map(v => ({
      key: v.key,
      label: v.label,
      short: _truncateShort(v.label, 30),
      desc: RIG_OPT_DESC[v.key] || "",
      selected: v.key === picked
    }));
    const summaryLabel = options.find(o => o.selected)?.short || "";
    return {
      kind: "rigVariant",
      field: "rig.variant",
      mode: "single",
      pickCount: 1,
      quality: q,
      title: `Компоновка разгрузки (${info.abbr})`,
      subtitle: "",
      badgeText: `Компоновка: 1 / 1`,
      selected,
      missing: 0,
      complete: true,
      summaryLabel,
      options
    };
  }

  // ── 4. Предмет-специфичные «ИЛИ» в gear / tool / implant / cybernetic ─────
  if (["gear", "tool", "implant", "cybernetic"].includes(item.type)) {
    const specText = itemSpecificQuality(synth, q);
    const parsed = parseItemQualityVariantOptions(specText, { item: synth, quality: q });
    if (parsed && parsed.options.length >= 2) {
      const validSet = new Set(parsed.options.map(o => o.key));
      const rawSel = hasOverride ? overrideKeys : normalizeChoiceKeys(baseSys.qualityVariant);
      const selected = rawSel.filter(k => validSet.has(k)).slice(0, parsed.pickCount);
      const selSet = new Set(selected);
      const options = parsed.options.map(o => ({ ...o, selected: selSet.has(o.key) }));
      const missing = Math.max(0, parsed.pickCount - selected.length);
      const summaryLabel = options.filter(o => o.selected).map(o => o.short).join(", ");
      return {
        kind: "itemVariant",
        field: "qualityVariant",
        mode: parsed.pickCount > 1 ? "multi" : "single",
        pickCount: parsed.pickCount,
        quality: q,
        title: parsed.title || (parsed.pickCount > 1 ? `Варианты качества (${info.abbr})` : `Вариант исполнения (${info.abbr})`),
        subtitle: parsed.prefixNote || "",
        badgeText: missing > 0
          ? (parsed.pickCount > 1 ? `Выберите: ${selected.length} / ${parsed.pickCount}` : `Выберите 1 из ${options.length}`)
          : `Выбрано: ${selected.length} / ${parsed.pickCount}`,
        selected,
        missing,
        complete: missing === 0,
        summaryLabel,
        options
      };
    }
  }

  return null;
}

/** Переключает выбранный ключ с учётом режима (radio для 1, FIFO-ограничение для N > 1). */
export function toggleQualityChoiceKey(spec, currentKeys, clickedKey) {
  if (!spec) return [];
  const validSet = new Set((spec.options || []).map(o => o.key));
  const key = String(clickedKey || "").trim();
  if (!validSet.has(key)) return normalizeChoiceKeys(currentKeys).filter(k => validSet.has(k));
  const cur = normalizeChoiceKeys(currentKeys).filter(k => validSet.has(k));
  if (spec.pickCount <= 1) return [key];
  if (cur.includes(key)) return cur.filter(k => k !== key);
  const next = [...cur, key];
  return next.length > spec.pickCount ? next.slice(next.length - spec.pickCount) : next;
}

/** Строит объект обновления для Foundry `item.update(...)` по спецификации и выбранным ключам. */
export function buildQualityChoiceUpdateData(spec, selectedKeys) {
  if (!spec) return {};
  const validSet = new Set((spec.options || []).map(o => o.key));
  const keys = normalizeChoiceKeys(selectedKeys).filter(k => validSet.has(k)).slice(0, spec.pickCount);
  switch (spec.kind) {
    case "weaponProp":  return { "system.qualityPropChoice": keys[0] || "" };
    case "shipPicks":   return { "system.qualityPicks": keys };
    case "rigVariant":  return { "system.rig.variant": keys[0] || "" };
    case "itemVariant": return { "system.qualityVariant": keys.join(",") };
    default:            return {};
  }
}

/** Применяет выбранный вариант качества к plain-объекту предмета (при выдаче на актёра / покупке / исполнении контракта). */
export function applyQualityChoiceSelection(targetObj, specOrPayload, selectedKeys = null) {
  if (!targetObj?.system || !specOrPayload) return targetObj;
  const kind = specOrPayload.kind;
  const rawKeys = selectedKeys != null
    ? normalizeChoiceKeys(selectedKeys)
    : normalizeChoiceKeys(specOrPayload.selected ?? specOrPayload.keys);
  const validSet = Array.isArray(specOrPayload.options)
    ? new Set(specOrPayload.options.map(o => o.key))
    : null;
  const limit = Number(specOrPayload.pickCount) || (kind === "shipPicks" || kind === "itemVariant" ? 6 : 1);
  const keys = (validSet ? rawKeys.filter(k => validSet.has(k)) : rawKeys).slice(0, limit);
  if (!keys.length && !validSet) return targetObj;

  if (kind === "weaponProp") {
    targetObj.system.qualityPropChoice = keys[0] || "";
  } else if (kind === "shipPicks") {
    targetObj.system.qualityPicks = keys;
  } else if (kind === "rigVariant") {
    targetObj.system.rig = { ...(targetObj.system.rig || {}), variant: keys[0] || "" };
  } else if (kind === "itemVariant") {
    targetObj.system.qualityVariant = keys.join(",");
  }
  return targetObj;
}

/** Компактный сериализуемый объект выбора для хранения в лотах Биржи и наградах Контрактов. */
export function buildQualityChoicePayload(spec) {
  if (!spec || !spec.selected?.length) return undefined;
  return {
    kind: spec.kind,
    field: spec.field,
    keys: [...spec.selected],
    label: spec.summaryLabel || ""
  };
}

/**
 * Единая 7-темная разметка карточек выбора варианта качества (Реликварий).
 * Используется в Арсенале, Листах предметов (через хелпер/HBS) и модальном окне Биржи.
 */
export function renderQualityChoiceHtml(spec, { compact = false, editable = true } = {}) {
  if (!spec || !Array.isArray(spec.options) || spec.options.length < 2) return "";
  const stateCls = spec.complete ? "is-done" : "is-pending";
  const compactCls = compact ? " is-compact" : "";
  const allShort = spec.options.every(o => (o.label || "").length <= 26 && (o.desc || "").length <= 130);
  const gridColsCls = spec.kind === "shipPicks"
    ? " is-grid2"
    : (spec.options.length === 2 && allShort ? " is-two" : "");
  const optsHtml = spec.options.map(o => {
    const tip = o.desc ? ` data-tooltip="${esc(o.desc)}"` : "";
    const tag = editable ? "button" : "div";
    const attrs = editable
      ? `type="button" data-qpick-key="${esc(o.key)}" data-qpick-kind="${esc(spec.kind)}" aria-pressed="${o.selected ? "true" : "false"}"`
      : "";
    return `<${tag} class="cg-raw wh-qpick-opt${o.selected ? " is-on" : ""}" ${attrs}${tip}>
      <span class="wh-qpick-mark" aria-hidden="true"><i class="fa-solid ${o.selected ? "fa-check" : (spec.mode === "multi" ? "fa-plus" : "fa-circle-dot")}"></i></span>
      <span class="wh-qpick-body">
        <b class="wh-qpick-lbl">${esc(o.label)}</b>
        ${o.desc ? `<small class="wh-qpick-desc">${esc(o.desc)}</small>` : ""}
      </span>
    </${tag}>`;
  }).join("");

  return `<section class="wh-qpick ${stateCls}${compactCls}" data-qpick-box="${esc(spec.kind)}" data-qpick-field="${esc(spec.field)}">
    <header class="wh-qpick-h">
      <span class="wh-qpick-title"><i class="fa-solid ${spec.complete ? "fa-circle-check" : "fa-code-branch"}"></i> ${esc(spec.title)}</span>
      <span class="wh-qpick-badge">${esc(spec.badgeText)}</span>
    </header>
    ${spec.subtitle ? `<div class="wh-qpick-sub">${esc(spec.subtitle)}</div>` : ""}
    <div class="wh-qpick-grid${gridColsCls}">${optsHtml}</div>
  </section>`;
}

/**
 * Полный предпросмотр эффективных характеристик предмета с учётом выбранного качества
 * и выбранных вариантов «ИЛИ» (для Библиотеки Арсенала, шапки листа предмета, Биржи и сводок).
 * Чистая функция без мутации исходного документа.
 */
export function computeQualityPreview(item, qualityOverride = null, choiceOverride = null) {
  if (!item) return null;
  const baseSys = item.system || {};
  const allowedQualities = qualityListFor(item);
  const requested = normQuality(qualityOverride ?? baseSys.quality);
  const q = allowedQualities.includes(requested)
    ? requested
    : (requested === "artisan" && !allowedQualities.includes("artisan") ? "best" : requested);
  const synth = {
    ...item,
    type: item.type,
    name: item.name,
    folder: item.folder,
    parent: item.parent,
    system: {
      ...baseSys,
      quality: q,
      ...(baseSys.rig ? { rig: { ...baseSys.rig } } : {})
    }
  };

  // Применяем выбранные опции ДО расчёта эффективных статов (оружие, узлы, разгрузки, варианты).
  const choiceSpec = resolveQualityChoiceSpec(synth, q, choiceOverride);
  if (choiceSpec) {
    applyQualityChoiceSelection(synth, choiceSpec, choiceSpec.selected);
  }

  const qe = qualityEffects(synth);
  const auto = qe.auto || {};
  const specific = itemSpecificQuality(synth, q);
  const acqMod = qualityAcqMod(q, synth);
  const drukhari = Boolean(qe.drukhari);
  const eldar = Boolean(qe.eldar);
  const factionLabel = drukhari ? "Друкхари" : eldar ? "Аэльдари" : "Империум / Общая";

  const out = {
    quality: q,
    info: qe.info,
    cat: qe.cat,
    acqMod,
    auto,
    reminders: q === "common" ? [] : [...(qe.reminders || [])],
    specific,
    choiceSpec,
    drukhari,
    eldar,
    factionLabel,
    allowedQualities
  };

  if (item.type === "weapon") {
    const baseDamage = String(baseSys.damage || "").trim();
    const dmgMod = Number(auto.damageMod) || 0;
    const effDamage = applyDamageFormulaMod(baseDamage, dmgMod);
    const basePen = Number(baseSys.penetration) || 0;
    const penMod = Number(auto.penMod) || 0;
    const effPen = Math.max(0, basePen + penMod);
    const rawProps = Array.isArray(baseSys.weaponProps) ? baseSys.weaponProps : [];
    const hasPrimitive = rawProps.some(p => (typeof p === "string" ? p : p?.key) === "primitive");
    const chosenProp = (auto.grantsPropChoice || []).includes(synth.system.qualityPropChoice)
      ? synth.system.qualityPropChoice
      : "";
    out.weapon = {
      baseDamage,
      effDamage,
      damageMod: dmgMod,
      damageChanged: Boolean(dmgMod && baseDamage),
      basePen,
      effPen,
      penMod,
      penChanged: Boolean(penMod),
      testMod: Number(auto.testMod) || 0,
      reliabilityMod: Number(auto.reliabilityMod) || 0,
      maxDrawMod: Number(auto.maxDrawMod) || 0,
      opticSlots: Number(auto.opticSlots) || 0,
      losesPrimitive: Boolean(auto.losesPrimitive),
      strippedPrimitive: Boolean(auto.losesPrimitive && hasPrimitive),
      grantsProps: [...(auto.grantsProps || [])],
      grantsPropChoice: [...(auto.grantsPropChoice || [])],
      chosenProp
    };
  } else if (item.type === "armor") {
    const apAdd = Number(auto.apAll) || 0;
    const zoneVal = (raw) => {
      const b = Number(raw) || 0;
      return b > 0 ? Math.max(0, b + apAdd) : 0;
    };
    const zones = {
      head: zoneVal(baseSys.head),
      body: zoneVal(baseSys.body),
      leftArm: zoneVal(baseSys.leftArm),
      rightArm: zoneVal(baseSys.rightArm),
      leftLeg: zoneVal(baseSys.leftLeg),
      rightLeg: zoneVal(baseSys.rightLeg)
    };
    const rawMaxAg = (baseSys.maxAgility === undefined || baseSys.maxAgility === null || baseSys.maxAgility === "")
      ? 100
      : Number(baseSys.maxAgility);
    const hasMaxAgCap = Number.isFinite(rawMaxAg) && rawMaxAg > 0 && rawMaxAg < 100;
    const maxAgiMod = Number(auto.maxAgiMod) || 0;
    const effMaxAg = hasMaxAgCap ? Math.max(0, rawMaxAg + maxAgiMod) : rawMaxAg;
    const rawProps = Array.isArray(baseSys.properties) ? baseSys.properties : [];
    const hasVoid = rawProps.includes("void");
    const hasPrimitive = rawProps.includes("primitive");
    let voidAirLabel = "";
    if (hasVoid) {
      if (auto.voidUnlimited) voidAirLabel = "∞ (неогр.)";
      else if (auto.voidHoursMod) voidAirLabel = `${Math.max(1, 6 + auto.voidHoursMod)} ч`;
      else voidAirLabel = "6 ч";
    }
    out.armor = {
      apAdd,
      apChanged: Boolean(apAdd && (zones.head || zones.body || zones.leftArm || zones.rightArm || zones.leftLeg || zones.rightLeg)),
      zones,
      hasMaxAgCap,
      baseMaxAg: rawMaxAg,
      effMaxAg,
      maxAgiMod: hasMaxAgCap ? maxAgiMod : 0,
      maxAgChanged: Boolean(hasMaxAgCap && maxAgiMod),
      agiTestMod: Number(auto.agiTestMod) || 0,
      jointAimMod: Number(auto.jointAimMod) || 0,
      apJoints: Number(auto.apJoints) || 0,
      addsJoints: Boolean(auto.addsJoints),
      runesOfProtection: Number(auto.runesOfProtection) || 0,
      losesPrimitive: Boolean(auto.losesPrimitive),
      strippedPrimitive: Boolean(auto.losesPrimitive && hasPrimitive),
      voidAirLabel
    };
  } else if (item.type === "forcefield") {
    const baseMin = Number(baseSys.ratingMin) || 1;
    const baseMax = Number(baseSys.ratingMax) || 0;
    const baseOv = Number(baseSys.overloadThreshold ?? baseSys.overload) || 0;
    const effMax = applyShieldRatingQuality(baseMax, baseOv, q, synth);
    const effOv = applyShieldOverloadQuality(baseOv, q, synth);
    out.forcefield = {
      ratingMin: baseMin,
      baseRatingMax: baseMax,
      effRatingMax: effMax,
      ratingChanged: effMax !== baseMax,
      baseOverload: baseOv,
      effOverload: effOv,
      overloadChanged: effOv !== baseOv,
      painReroll: Boolean(auto.painReroll),
      fateReroll: Boolean(auto.fateReroll)
    };
  } else if (item.type === "component") {
    const qm = shipQualityMods(synth.system);
    const def = qualityOptionsFor(synth.system);
    const baseSp = Number(baseSys.sp) || 0;
    const effSp = Math.max(0, baseSp + (QUALITY_SP[q] ?? 0));
    const basePower = Number(baseSys.power) || 0;
    const baseSpace = Number(baseSys.space) || 0;
    const effPower = clampQuality(basePower, qm.power);
    const effSpace = clampQuality(baseSpace, qm.space);
    const fixedLabels = (def.fixed || []).map(m => m.label);
    const optionLabels = (def.options || []).map(m => m.label);
    const compReminders = [];
    if (q !== "common") {
      const spTxt = qm.sp > 0 ? `+${qm.sp}` : `${qm.sp}`;
      const bits = [`SP ${spTxt}`];
      if (fixedLabels.length) bits.push(...fixedLabels);
      if (qm.picks.length) bits.push(`выбрано: ${qm.picks.map(m => m.label).join(", ")}`);
      else if (def.pick > 0 && optionLabels.length) bits.push(`выбор ${def.pick} из: ${optionLabels.join(", ")}`);
      compReminders.push(`${qe.info.label}: ${bits.join("; ")}.`);
    }
    let shipWeapon = null;
    if (synth.system.kind === "weapon" && synth.system.weapon) {
      const ew = effectiveWeapon(synth.system);
      const bw = baseSys.weapon || {};
      shipWeapon = {
        baseStrength: Number(bw.strength) || 0,
        effStrength: Number(ew.strength) || 0,
        strengthChanged: (Number(ew.strength) || 0) !== (Number(bw.strength) || 0),
        baseDamage: String(bw.damage || "").trim(),
        effDamage: String(ew.damage || "").trim(),
        damageChanged: String(ew.damage || "").trim() !== String(bw.damage || "").trim(),
        baseCrit: Number(bw.crit) || 0,
        effCrit: Number(ew.crit) || 0,
        critChanged: (Number(ew.crit) || 0) !== (Number(bw.crit) || 0),
        baseRange: Number(bw.range) || 0,
        effRange: Number(ew.range) || 0,
        rangeChanged: (Number(ew.range) || 0) !== (Number(bw.range) || 0)
      };
    }
    out.reminders = compReminders;
    out.component = {
      baseSp, effSp, spDelta: QUALITY_SP[q] ?? 0, spChanged: effSp !== baseSp,
      basePower, effPower, powerChanged: effPower !== basePower,
      baseSpace, effSpace, spaceChanged: effSpace !== baseSpace,
      pickCount: def.pick || 0,
      need: qm.need || 0,
      picks: qm.picks.map(m => m.key),
      fixedLabels,
      optionLabels,
      weapon: shipWeapon
    };
  } else if (qe.cat === "rig" && auto.rigProfile) {
    out.rig = auto.rigProfile;
  }
  return out;
}
