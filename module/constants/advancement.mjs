// module/constants/advancement.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Автоматизация трат опыта по СКЛОННОСТЯМ (Black Crusade, стр. 23-24).
//  Персонаж выбирает 8 склонностей (+ «Общая» всегда 9-я). У каждого объекта
//  (характеристика/навык/талант) — 2 склонности. Категория цены:
//    2 совпадения → Дружественная (ally), 1 → Нейтральная (neutral), 0 → Враждебная (enemy).
//  «Общая» (general) считается у всех — участвует в совпадениях всегда.
// ════════════════════════════════════════════════════════════════════════════

import { aptitudeKey } from "./characteristics.mjs";

// Склонности характеристик (стр. 24): Хар → [склонность хар-ки, склонность спец.].
export const CHAR_APTITUDES = {
  ws:  ["ws",  "offence"],
  bs:  ["bs",  "finesse"],
  s:   ["s",   "offence"],
  t:   ["t",   "defence"],
  ag:  ["ag",  "finesse"],
  int: ["int", "knowledge"],
  per: ["per", "fieldcraft"],
  wp:  ["wp",  "psyker"],
  fel: ["fel", "social"]
};

// Шаги продвижения характеристики (+5..+25) → индекс в таблице цен.
export const CHAR_STEPS = ["+5", "+10", "+15", "+20", "+25"];
// Ранги навыка (+0..+30) → индекс.
export const SKILL_STEPS = ["+0", "+10", "+20", "+30"];

// ── Таблицы цен (стр. 23) ────────────────────────────────────────────────────
export const CHAR_COST   = {   // +5/+10/+15/+20/+25
  ally:    [100, 250, 500, 750, 1000],
  neutral: [250, 500, 750, 1000, 1500],
  enemy:   [500, 750, 1000, 1500, 2500]
};
export const SKILL_COST  = {   // +0/+10/+20/+30
  ally:    [100, 200, 350, 550],
  neutral: [200, 350, 500, 750],
  enemy:   [300, 500, 700, 900]
};
export const TALENT_COST = {   // уровень 1/2/3
  ally:    [150, 300, 400],
  neutral: [250, 500, 750],
  enemy:   [400, 750, 1000]
};

export const ALIGN_LABEL = { ally: "Дружественная", neutral: "Нейтральная", enemy: "Враждебная" };

// Множество склонностей персонажа (+ всегда «general»).
export function charAptitudeSet(list) {
  // Старые листы хранят склонности текстом — приводим к ключам (aptitudeKey).
  const s = new Set((Array.isArray(list) ? list : []).map(x => aptitudeKey(x) || String(x).trim()).filter(Boolean));
  s.add("general");
  return s;
}

// Категория по числу совпадений склонностей объекта со склонностями персонажа.
/** Склонности таланта для расчёта: пустой список = «Общая» (талант без склонностей —
 *  элитный, расовый, Дар — нейтрален для всех, как Вера/Неделимый в книгах). */
export function talentApts(itemApts) {
  const a = [...new Set((Array.isArray(itemApts) ? itemApts : []).filter(Boolean))];
  return a.length ? a : ["general"];
}

export function aptitudeCat(charApts, itemApts) {
  const set = (charApts instanceof Set) ? charApts : charAptitudeSet(charApts);
  const items = talentApts(itemApts);
  let matches = 0;
  for (const a of items) if (set.has(a)) matches++;
  return matches >= 2 ? "ally" : (matches === 1 ? "neutral" : "enemy");
}

const clampIdx = (v, max) => Math.max(0, Math.min(max, (parseInt(v) || 0)));

// Культура легиона может объявить Навык или Талант дружественным/враждебным
// «независимо от Покровительства» — это перебивает обычный подсчёт склонностей.
// cultCat: "ally" | "enemy" | null (см. legions.mjs → cultureCat).
export function talentCostXP(tier, itemApts, charApts, cultCat = null, actor = null, itemGodOrVirtue = "") {
  const cat = cultCat || (actor ? virtueCatForItem(actor, itemGodOrVirtue) : null) || aptitudeCat(charApts, itemApts);
  return TALENT_COST[cat][clampIdx((parseInt(tier) || 1) - 1, 2)];
}

/** Особые фиксированные цены талантов (стр. 66: Sound Constitution = 100 XP, для Нургла и Стойкости — 70 XP). */
export function specialTalentCostXP(actor, talentName) {
  const s = String(talentName || "");
  if (/Sound Constitution|Крепкое Здоровье/i.test(s)) {
    const isLoyalist = actor?.system?.alignment === "loyalist";
    const pg = String(actor?.system?.patronGod || "").toLowerCase();
    const vt = String(actor?.system?.virtue || "").toLowerCase();
    const isNurgle = !isLoyalist && (pg === "nurgle" || /нургл|nurgle/i.test(pg));
    const isFortitude = isLoyalist && (vt === "fortitude" || /стойкост/i.test(vt));
    return (isNurgle || isFortitude) ? 70 : 100;
  }
  return null;
}

// ── Опциональное правило Книги Трона (гл. I, стр. 6, Приложение стр. 213): продвижение по Добродетелям ──
const VIRTUE_OPPOSITE = { valour: "perfection", perfection: "valour", fortitude: "insight", insight: "fortitude" };
const GOD_TO_VIRTUE = {
  "кхорн": "valour", khorne: "valour", "доблесть": "valour", valour: "valour",
  "тзинч": "insight", tzeentch: "insight", "прозрение": "insight", insight: "insight",
  "нургл": "fortitude", nurgle: "fortitude", "стойкость": "fortitude", fortitude: "fortitude",
  "слаанеш": "perfection", slaanesh: "perfection", "чистота": "perfection", perfection: "perfection",
  "неделимый": "faith", undivided: "faith", "вера": "faith", faith: "faith"
};
const VIRTUE_CHAR_ALLY = {
  valour: new Set(["ws", "s"]),
  insight: new Set(["int", "wp"]),
  fortitude: new Set(["t", "wp"]),
  perfection: new Set(["ag", "fel"])
};
const VIRTUE_CHAR_ENEMY = {
  valour: new Set(["ag", "fel"]),
  insight: new Set(["t"]),
  fortitude: new Set(["int", "per"]),
  perfection: new Set(["ws", "s"])
};
export function virtueXpModeEnabled() {
  try { return !!game.settings.get("warhammer-dbc", "loyalVirtueXpMode"); } catch { return false; }
}
export function virtueCatForItem(actor, itemGodOrVirtue) {
  if (!virtueXpModeEnabled() || actor?.system?.alignment !== "loyalist") return null;
  const v = String(actor?.system?.virtue || "faith").toLowerCase();
  const norm = GOD_TO_VIRTUE[String(itemGodOrVirtue || "").trim().toLowerCase()] || "faith";
  if (v === "faith" || norm === "faith") return "neutral";
  if (norm === v) return "ally";
  if (VIRTUE_OPPOSITE[v] === norm) return "enemy";
  return "neutral";
}
export function virtueCatForChar(actor, charKey) {
  if (!actor || !virtueXpModeEnabled() || actor?.system?.alignment !== "loyalist") return null;
  const v = String(actor?.system?.virtue || "faith").toLowerCase();
  if (v === "faith") return "neutral";
  if (VIRTUE_CHAR_ALLY[v]?.has(charKey)) return "ally";
  if (VIRTUE_CHAR_ENEMY[v]?.has(charKey)) return "enemy";
  return "neutral";
}
export function virtueCatForSkill(actor, itemAptsOrCharKey, { alwaysFriendly = false, itemGodOrVirtue = "" } = {}) {
  if (!actor || !virtueXpModeEnabled() || actor?.system?.alignment !== "loyalist") return null;
  if (alwaysFriendly) return "ally";
  if (itemGodOrVirtue) return virtueCatForItem(actor, itemGodOrVirtue);
  const list = Array.isArray(itemAptsOrCharKey) ? itemAptsOrCharKey : [itemAptsOrCharKey];
  const charKey = list.find(k => k && k in CHAR_APTITUDES);
  return charKey ? virtueCatForChar(actor, charKey) : "neutral";
}
export function charCostXP(stepIndex, charKey, charApts, actor = null) {
  const cat = virtueCatForChar(actor, charKey) || aptitudeCat(charApts, CHAR_APTITUDES[charKey] || []);
  return CHAR_COST[cat][clampIdx(stepIndex, 4)];
}
export function skillCostXP(rankIndex, itemApts, charApts, cultCat = null, actor = null, opts = {}) {
  const cat = cultCat || virtueCatForSkill(actor, itemApts, opts) || aptitudeCat(charApts, itemApts);
  return SKILL_COST[cat][clampIdx(rankIndex, 3)];
}

// ════════════════════════════════════════════════════════════════════════════
//  ТАЛАНТЫ С ДИНАМИЧЕСКИМИ СКЛОННОСТЯМИ (стр. 62)
//  У «Mastery / Мастерство» и «Beyond Human / За Гранью Человека» в книге
//  вместо фиксированных склонностей стоит «как у Характеристики» / «как у
//  Навыка»: талант наследует ОБЕ склонности того объекта, к которому привязан.
//  Поэтому его цена (стр. 23) зависит от выбранной специализации, а не от
//  записи в компендиуме — считаем её через resolveTalentAptitudes().
// ════════════════════════════════════════════════════════════════════════════

// Ключ таланта → чем параметризуется: "char" (характеристика) | "skill" (навык).
export const DYNAMIC_APT_TALENTS = {
  "beyond human": "char",
  "за гранью человека": "char",
  "mastery": "skill",
  "мастерство": "skill"
};

const normName = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Определяет, наследует ли талант склонности от Характеристики/Навыка.
 * Имя может быть двуязычным («Mastery / Мастерство») — проверяем обе части.
 * @returns {"char"|"skill"|null}
 */
export function dynamicAptKind(talentName) {
  for (const part of String(talentName || "").split("/")) {
    const k = DYNAMIC_APT_TALENTS[normName(part)];
    if (k) return k;
  }
  return null;
}

/**
 * Склонности таланта с учётом привязки. Для обычных талантов — их собственные.
 * @param {string} talentName  имя таланта (для определения динамики)
 * @param {string[]} ownApts   склонности из компендиума (запасной вариант)
 * @param {string}   specKey   ключ характеристики ("ws") или навыка ("dodge"/"commonLore")
 * @param {object}   defs      { CHAR_APTITUDES?, skills, groupSkills } — таблицы навыков
 */
export function resolveTalentAptitudes(talentName, ownApts, specKey, defs = {}) {
  const kind = dynamicAptKind(talentName);
  if (!kind || !specKey) return Array.isArray(ownApts) ? ownApts : [];
  if (kind === "char") return CHAR_APTITUDES[specKey] || (Array.isArray(ownApts) ? ownApts : []);
  const def = (defs.skills || {})[specKey] || (defs.groupSkills || {})[specKey];
  return def ? [def.char, def.apt2].filter(Boolean)
             : (Array.isArray(ownApts) ? ownApts : []);
}
