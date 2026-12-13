// module/nightlords/chargen.mjs
// Liber Noctis для мастера создания: архетипы Легиона и слуг, Происхождения
// сынов Нострамо и «Путь во тьму» Приёмных Сынов (гл. III).
// Лёгкий модуль (данные — nightlords-chargen.mjs, ~20 КБ): грузится вместе с архетипами.
import { NL_CHARGEN } from "../constants/nightlords-chargen.mjs";

export const NL_LEGION = "VIII";
const FX0 = { charBonusStat: "", charBonusValue: 0, charBonuses: [], charValueBonuses: [], armourAll: 0, fearRating: 0, sizeMod: 0, initMod: 0, speedMod: 0 };
const NOSTRAMAN = "Linguistics (Nostraman)";

/** Архетипы: у Астартес — только при крови или культуре VIII; у смертных — общие черты и навыки слуг. */
export const NL_ARCHETYPES = Object.fromEntries(Object.entries(NL_CHARGEN.archetypes).map(([k, a]) => [k, {
  ...a,
  ...(a.race === "human" ? { skills: [a.skills, NL_CHARGEN.servant.skills].filter(Boolean).join(", "), extraTraits: NL_CHARGEN.servant.traits } : {}),
  trait: a.trait?.name ? { name: a.trait.name, benefit: a.trait.benefit } : null
}]));

// Механика Происхождений (Liber Noctis Revised, гл. III): что ещё выдать при создании.
const ORIGIN_EXTRAS = {
  "Терранец":            { skills: ["Scholastic Lore (Tactica Imperialis)"] },
  "Нострамец Улья":      { skills: ["Stealth", "Intimidate"] },
  "Шахтёрская Глубь":    { talents: ["Die Hard"], skills: ["Common Lore (Industrial Worlds — шахты Нострамо)"] },
  "Похищенный":          { skills: ["Survival+10"] },
  "Рождённый в Пустоте": { skills: ["Operate (Voidship)+10"] },
  "Пробуждённый":        { skills: ["Forbidden Lore (Horus Heresy and Long War)+10"] },
  "Сын Тсагуальсы":      {},
  // Приёмные Сыны
  "Ренегат Ордена":             { skills: ["Scholastic Lore (Tactica Imperialis)"] },
  "Беглец Чёрного Легиона":     { skills: ["Command"] },
  "Красный Корсар":             { skills: ["Operate (Voidship)"] },
  "Сломанный Пленник":          {},
  "Наёмник по Контракту":       { skills: ["Charm", "Deceive"] },
  "Последний из Павшей Банды":  { skills: ["Survival"] },
  "Падший":                     { skills: ["Forbidden Lore (Astartes)+10"], talents: ["Hatred (Тёмные Ангелы)"] },
  "Призванный Видением":        {}
};
const build = (list, prefix, cloaked) => list.map((o, i) => ({
  key: `${prefix}${i + 1}`, cloaked, ...o, skills: [], talents: [], ...(ORIGIN_EXTRAS[o.name] || {})
}));
/** Происхождения сынов Нострамо (nlo*) и Пути во тьму Приёмных Сынов (nlc*). */
export const NL_ORIGINS = build(NL_CHARGEN.origins, "nlo", false);
export const NL_CLOAKED_ORIGINS = build(NL_CHARGEN.cloaked?.origins || [], "nlc", true);
export const nlOrigin = (key) => NL_ORIGINS.find(o => o.key === key) || NL_CLOAKED_ORIGINS.find(o => o.key === key) || null;
/** Список для броска/выбора: кровь — Происхождения, иначе — Путь во тьму. */
export const originsFor = (cloaked) => cloaked ? NL_CLOAKED_ORIGINS : NL_ORIGINS;
/** d10 → запись таблицы. */
export const originByRoll = (list, r) => list.find(o => { const [a, b = a] = String(o.roll).split(/[–-]/).map(Number); return r >= a && r <= b; }) || null;

/** Навыки и таланты, которые даёт Повелителю Ночи создание (Наследие + Происхождение). */
export function nlCreationExtras({ blood, culture, origin }) {
  if (!blood && !culture) return { skills: [], talents: [] };
  // Наследие (Revised гл. III): Linguistics (Nostraman)+0 сверх стартового расового выбора языка
  // (стандартный выбор Battle Cant или High Gothic остаётся одиночным).
  return { skills: [NOSTRAMAN, ...(origin?.skills || [])], talents: [...(origin?.talents || [])] };
}

/** Черта Происхождения (гл. III): прибавки к значениям характеристик — эффектами. */
export function originTraitData(o) {
  return {
    name: `${o.cloaked ? "Путь во тьму" : "Происхождение"}: ${o.name}`, type: "trait", img: "icons/svg/upgrade.svg",
    system: { description: "", notes: "", benefit: o.text, source: "Liber Noctis, гл. III", hasRating: false, rating: 0, hasRating2: false, rating2: 0,
      effects: { ...FX0, charValueBonuses: Object.entries(o.charValue || {}).map(([stat, value]) => ({ stat, value })) } },
    flags: { "warhammer-dbc": { nlOrigin: o.key } }
  };
}
/** Трейт «Приёмный Сын» (гл. III). */
export function cloakedTraitData() {
  const c = NL_CHARGEN.cloaked || {};
  return {
    name: "Приёмный Сын", type: "trait", img: "icons/svg/terror.svg",
    system: { description: "", notes: "", benefit: `${c.trait || ""}\n\nКровавое Крещение: ${c.baptism || ""}`, source: "Liber Noctis, гл. III",
      hasRating: false, rating: 0, hasRating2: false, rating2: 0, effects: { ...FX0 } },
    flags: { "warhammer-dbc": { nlCloaked: true } }
  };
}

/** Доступен ли архетип Легиона: кровь VIII или культура VIII (Приёмные Сыны). */
export function archAllowed(arch, legion, cultLegion = "") {
  return !arch?.legion || arch.legion === legion || arch.legion === (cultLegion || legion);
}
