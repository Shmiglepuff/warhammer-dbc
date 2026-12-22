// module/helpers/elites.mjs
// Утилиты мульти-элитных архетипов персонажа (Doomsday Core стр. 23: цена ×2^n,
// Книга Аэльдари, Ответвления: Экзодиты, Развалина, Боец Ямы, Сибарит, Аэльдарии, Изгнанник, Иннари).
// Не зависит от Foundry globals — безопасно для unit-тестов в Node.

import { isImperialLoyalist } from "../constants/races.mjs";

/** Регексп требований Пути Азуриана в строке req элитного архетипа. */
export const PATH_REQ_RE = /(?:Пут(?:ь|и|ей)\s+(?!Трона(?=$|[\s.,;)])|Истинной(?=$|[\s.,;)]))|Мастер\s*(?:Пути|\/\s*Заблудившийся)|Идущий|Заблудившийся)/i;

/** Карта расовых меток элитных архетипов → ключи race / subrace. */
export const ELITE_RACE_MAP = Object.freeze({
  "Космодесантник": ["astartes"],
  "Астартес": ["astartes"],
  "Кустодий": ["custodes"],
  "Огрин": ["ogryn"],
  "Ратлинг": ["ratling"],
  "Скват": ["squat"],
  "Человек": ["human"],
  "Зверолюд": ["beastman", "slaangor", "pestigor", "khorngor", "tzaangor"],
  // Метка «Друкхари» покрывает субрасы, КРОМЕ Мандрагор (Книга Аэльдари: Ответвления).
  "Друкхари": ["drukhari", "truebornDrukhari", "trueborn", "wrack"],
  "Друкхари Истиннорожденный": ["truebornDrukhari", "trueborn"],
  "Друкхари Истиннорождённый": ["truebornDrukhari", "trueborn"],
  "Сслит": ["sslyth"],
  "Мандрагора": ["mandrake"],
  "Развалина": ["wrack"],
  // «Книга Аэльдари» стр. 75: «Аэльдари» — все эльдары, кроме Полуэльдар, Иннари и Арлекинов;
  // «Эльдар» — любые эльдары.
  "Азуриане": ["azuriane", "eldanar"],
  "Азуриани": ["azuriane", "eldanar"],
  "Аэльдари": ["azuriane", "eldanar", "drukhari", "truebornDrukhari", "trueborn", "mandrake", "wrack", "exodite"],
  "Эльдар": ["azuriane", "eldanar", "drukhari", "truebornDrukhari", "trueborn", "mandrake", "wrack", "exodite", "ynnari", "harlequin"],
  "Экзодит": ["exodite"],
  "Арлекин": ["harlequin"],
  "Иннари": ["ynnari"]
});

/** Ветви эльдар, к элитным архетипам которых Иннари имеют кросс-ветвевой доступ (Ответвления, The Reborn). */
const YNNARI_CROSS_BRANCH_LABELS = new Set([
  "Эльдар", "Азуриане", "Азуриани", "Друкхари", "Экзодит", "Арлекин", "Аэльдари", "Иннари"
]);

/** Проверка, является ли персонаж Истиннорождённым Друкхари. */
export function isTruebornDrukhari(actor) {
  const sub = String(actor?.system?.subrace || "").trim().toLowerCase();
  return sub === "trueborn" || sub === "trueborndrukhari" || /истиннорожд/i.test(sub);
}

/** Проверка, является ли персонаж Развалиной (Wrack). */
export function isWrackActor(actor) {
  const sub = String(actor?.system?.subrace || "").trim().toLowerCase();
  return sub === "wrack" || /развалин/i.test(sub);
}

/** Проверка, является ли персонаж Экзодитом (или Иннари с прошлым Экзодита). */
export function isExoditeActor(actor) {
  const sys = actor?.system || {};
  return sys.race === "exodite" || (sys.race === "ynnari" && sys.ynnariPast === "exodite");
}

/** Проверка, является ли персонаж Бойцом Ямы / Арены Друкхари (drPitFighter). */
export function isPitFighterActor(actor) {
  const sys = actor?.system || {};
  const arch = String(sys.archetype || sys.archetypeKey || "").trim();
  if (/^drPitFighter$|Боец\s+(?:Ямы|Арены)|Pit\s*Fighter/i.test(arch)) return true;
  return (actor?.items || []).some(i => i.type === "trait" && /The Old Days|Старые Деньки/i.test(String(i.name || "")));
}

/** Проверка, является ли персонаж Аэльдарии (Гражданин, aelAeldarii). */
export function isAeldariiActor(actor) {
  const sys = actor?.system || {};
  const arch = String(sys.archetype || sys.archetypeKey || "").trim();
  if (/^aelAeldarii$|Аэльдари[ий]|Aeldarii/i.test(arch)) return true;
  return (actor?.items || []).some(i => i.type === "trait" && /Gaze of Fate|Взор Судьбы|Just Civilian|Просто Гражданский/i.test(String(i.name || "")));
}

/** Проверка, является ли персонаж Изгнанником Экзодитов (exExile). */
export function isExoditeExileActor(actor) {
  const sys = actor?.system || {};
  const arch = String(sys.archetype || sys.archetypeKey || "").trim();
  if (/^exExile$|Изгнанник|Eternal\s+Exile/i.test(arch)) return true;
  if (/^Изгой(?=$|[\s(/:—–-])/i.test(arch) && (isExoditeActor(actor) || ["azuriane", "ynnari", "harlequin"].includes(sys.race))) return true;
  return (actor?.items || []).some(i => i.type === "trait" && /Eternal Exile|Вечное Изгнание/i.test(String(i.name || "")));
}

/** Число избранных элитных архетипов с фиксированной ценой ×1 (1 для Аэльдарии, 2 для Изгнанника Экзодитов, иначе 0). */
export function chosenEliteSlotLimit(actor) {
  if (isExoditeExileActor(actor)) return 2;
  if (isAeldariiActor(actor)) return 1;
  return 0;
}

/** Подходит ли персонаж по расе под запись элитного архетипа (включая кросс-доступ Иннари). */
export function eliteRaceMatch(entry, actor) {
  const sys = actor?.system || {};
  const r = String(entry?.race || "Любая");
  const race = sys.race || "";
  const sub  = sys.subrace || "";
  const arch = String(sys.archetype || "");
  if (/люб(?:ая)?(?:\s+имперск)?/i.test(r)) {
    if (/имперск/i.test(r)) {
      return ["human", "astartes", "custodes", "ogryn", "ratling", "navigator", "squat"].includes(race) || isImperialLoyalist(actor);
    }
    return true;
  }
  // Метка может перечислять несколько рас через запятую, слэш или «или».
  return r.split(/[,/]|\s+или\s+/i).some(part => {
    const label = part.trim();
    if (!label) return false;
    if (/(?<!не\s+)Пария/i.test(label)) return sub === "pariah";
    if (/Скват-Техножрец/i.test(label)) return (race === "squat" || sub === "squat") && /техножрец|tech-?priest|магос/i.test(arch);
    if (/Ратлинг-Адепт/i.test(label)) return (race === "ratling" || sub === "ratling") && /адепт|adept|писец/i.test(arch);
    if (/иная имперская/i.test(label)) return ["human", "astartes", "custodes", "ogryn", "ratling", "navigator", "squat"].includes(race);
    const matchedKey = ELITE_RACE_MAP[label] ? label : Object.keys(ELITE_RACE_MAP).find(k => label.startsWith(k + " ("));
    if (!matchedKey) return false;
    // Иннари («Ответвления», The Reborn): доступ к элитным архетипам любых ветвей эльдар.
    if (race === "ynnari" && YNNARI_CROSS_BRANCH_LABELS.has(matchedKey)) return true;
    // Мандрагоры не подходят под общую метку «Друкхари» (только под явное «Мандрагора», «Аэльдари», «Эльдар»).
    if (matchedKey === "Друкхари" && sub === "mandrake") return false;
    const keys = ELITE_RACE_MAP[matchedKey];
    return keys.includes(race) || keys.includes(sub);
  }) || (sys.harlequinMasque === "shatteredMirage" && /^(?:Ведьма|Суккуб|Укротитель|Кровавая Невеста|Кровавый Танцор|Геллион|Ривер)$/i.test(String(entry?.name || "").trim()));
}

/**
 * Экзодиты (и Иннари с прошлым Экзодита) игнорируют требования Путей для доступных
 * им элитных архетипов Эльдар («Книга Аэльдари», гл. IV).
 */
export function exoditeIgnoresPathReq(actor, entry) {
  if (!isExoditeActor(actor) || !entry) return false;
  if (!PATH_REQ_RE.test(String(entry.req || ""))) return false;
  if (entry.race && !eliteRaceMatch(entry, actor)) return false;
  return true;
}

/** Извлечь базовую цену в XP из поля xpCost или строки req элитного архетипа. */
export function parseEliteBaseXp(entry) {
  const explicit = Number(entry?.xpCost);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const req = String(entry?.req || "");
  if (!req) return 0;
  const candidates = [];
  const re = /(\d[\d\s]*)\s*xp/gi;
  let m;
  while ((m = re.exec(req)) !== null) {
    const val = Number(m[1].replace(/\s/g, "")) || 0;
    if (!val) continue;
    const before = req.slice(Math.max(0, m.index - 24), m.index);
    const after  = req.slice(m.index + m[0].length, m.index + m[0].length + 24);
    if (/(?:потрачен[аоы]?|spent)\s*$/i.test(before)) continue;
    if (/^\s*(?:потрачен|spent)/i.test(after)) continue;
    const isConditionalFor = /^\s*для(?=$|[\s.,;)])/i.test(after);
    candidates.push({ val, isConditionalFor });
  }
  if (!candidates.length) return 0;
  const unconditional = candidates.filter(c => !c.isConditionalFor);
  if (unconditional.length) return unconditional[unconditional.length - 1].val;
  return candidates[0].val;
}

/**
 * Нормализованный список элитных архетипов персонажа: [{ name, xp, order }].
 * Читает system.eliteArchetypes[]; если пуст — делает фоллбэк на legacy string system.eliteArchetype.
 */
export function actorEliteEntries(actor) {
  const sys = actor?.system || {};
  const raw = Array.isArray(sys.eliteArchetypes) ? sys.eliteArchetypes : [];
  if (raw.length) {
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const e = raw[i];
      const name = typeof e === "string" ? e.trim() : String(e?.name || "").trim();
      if (!name) continue;
      out.push({
        name,
        xp: Math.max(0, Number(typeof e === "object" ? e?.xp : 0) || 0),
        order: Number.isFinite(Number(e?.order)) ? Number(e.order) : out.length
      });
    }
    if (out.length) return out;
  }
  const legacy = String(sys.eliteArchetype || "").trim();
  if (!legacy) return [];
  const totalSpent = Math.max(0, Number(sys.experience?.spentElite) || 0);
  return [{ name: legacy, xp: totalSpent, order: 0 }];
}

/** Список имён элитных архетипов персонажа. */
export function actorEliteList(actor) {
  return actorEliteEntries(actor).map(e => e.name);
}

/** 5 базовых талантов Ведьмы (все, кроме Кровавой Невесты), снимающие удвоение цены других элитных архетипов. */
const WYCH_BASE_TALENT_PATTERNS = [
  /Shaving Dance|Бритвенный Танец/i,
  /Agonizing Dance|Агонизирующий Танец/i,
  /Power Dance|Силовой Танец/i,
  /Yraqnae|Иракнае/i,
  /Hydrae|Гидрае/i
];

/** Есть ли у персонажа все 5 базовых талантов Ведьмы (кроме Кровавой Невесты). */
export function hasAllWychBaseTalents(actor) {
  const items = Array.isArray(actor?.items) ? actor.items : [...(actor?.items || [])];
  const talents = items.filter(i => i?.type === "talent");
  if (talents.length < WYCH_BASE_TALENT_PATTERNS.length) return false;
  return WYCH_BASE_TALENT_PATTERNS.every(re => talents.some(t => re.test(String(t?.name || ""))));
}

/**
 * Число имеющихся элитных архетипов, которые повышают цену следующих (×2^n):
 * - Сибарит («Ответвления»): не увеличивает цену других элитных архетипов.
 * - Гладиатор у Бойца Ямы Друкхари (drPitFighter) или Ведьмы: не увеличивает цену других элитных архетипов.
 * - Ведьма со всеми 5 базовыми талантами (кроме Кровавой Невесты): не увеличивает цену остальных элитных архетипов.
 */
export function countEscalatingElites(actor, { excludeName = "", beforeName = "" } = {}) {
  const pitFighter = isPitFighterActor(actor);
  const isWych = hasElite(actor, /^Ведьма$/i);
  const wychAllTalents = isWych && hasAllWychBaseTalents(actor);
  const excl = String(excludeName || "").trim().toLowerCase();
  let count = 0;
  for (const name of actorEliteList(actor)) {
    const low = name.toLowerCase();
    if (beforeName && low === beforeName.trim().toLowerCase()) break;
    if (excl && low === excl) continue;
    if (/^сибарит$/i.test(name)) continue;
    if (/^феларх$/i.test(name)) continue;
    if ((pitFighter || isWych) && /^гладиатор$/i.test(name)) continue;
    if (wychAllTalents && /^ведьма$/i.test(name)) continue;
    count++;
  }
  return count;
}

/** Проверить наличие элитного архетипа по подстроке или RegExp (учитывает мульти-элиты и legacy). */
export function hasElite(actor, matcher) {
  const list = actorEliteList(actor);
  const legacy = String(actor?.system?.eliteArchetype || "").trim();
  const candidates = legacy && !list.includes(legacy) ? [...list, legacy] : list;
  if (!candidates.length || matcher == null) return false;
  if (matcher instanceof RegExp) return candidates.some(n => matcher.test(n));
  const needle = String(matcher).trim().toLowerCase();
  return candidates.some(n => n.toLowerCase().includes(needle));
}

/** Множитель цены слота элитного архетипа (Core p. 23): 1-й = ×1, 2-й = ×2, 3-й = ×4… */
export function eliteMultiplier(slotIndex) {
  const idx = Math.max(0, Math.floor(Number(slotIndex) || 0));
  return 2 ** idx;
}

/**
 * Итоговая цена в XP для элитного архетипа с учётом слота (×2^n) и особых правил:
 * - Обряд Возведения (Книга Трона Revised, гл. III): Дознаватель → Инквизитор стоит 2500 XP без удвоения 2^(k-1)
 * - Ламия: 2500 XP для Истиннорождённого Друкхари; Медуза: 2500 XP для Друкхари
 * - Экзодиты (Книга Аэльдари, гл. IV): скидка на элитные архетипы с требованием Пути (−2000 при 5000+, −1000 при 4000–4999, −500 при 3000–3999)
 * - Развалина (Wrack): Гемункул вдвое дешевле (50%, 3000 → 1500 XP)
 * - Боец Ямы Друкхари (drPitFighter): Гладиатор −1000 XP и не масштабируется (×1), не повышает цену других
 * - Сибарит: взятие Сибарита не повышает цену других элитных архетипов
 * - Аэльдарии (1 избранный) и Изгнанник Экзодитов (2 избранных): freezeSlot (×1) и burnFate (−1500 XP, мин. 500 XP)
 * - Нумен (стр. 21, Fated Path): −1000 XP
 * - Кустодии (Книга Трона Revised, стр. 17): без скидки −500 XP (полная цена)
 */
export function calcEliteXpCost(entry, actor, { slotIndex = null, freezeSlot = false, burnFate = false } = {}) {
  const sys = actor?.system || {};
  const entryName = String(entry?.name || "").trim();
  const req = String(entry?.req || "");
  const isRiteAscension = /^Инквизитор$/i.test(entryName) && hasElite(actor, "Дознаватель");
  if (isRiteAscension) return 2500;

  let base = parseEliteBaseXp(entry);
  if (base <= 0) return 0;

  // Условные базовые цены из req (Ламия для Истиннорождённого, Медуза для Друкхари).
  if ((/^Ламия$/i.test(entryName) || /2500\s+для\s+Истиннорожд/i.test(req)) && isTruebornDrukhari(actor)) {
    base = 2500;
  } else if ((/^Медуза$/i.test(entryName) || /2500\s+для\s+Друкхари/i.test(req)) && (sys.race === "drukhari" || (sys.race === "ynnari" && sys.ynnariPast === "drukhari"))) {
    base = 2500;
  }

  // Экзодиты (и Иннари с прошлым Экзодита): скидка на элитки с требованием Пути.
  if (exoditeIgnoresPathReq(actor, entry)) {
    if (base >= 5000) base -= 2000;
    else if (base >= 4000) base -= 1000;
    else if (base >= 3000) base -= 500;
    base = Math.max(0, base);
  }

  // Развалина (Wrack): Гемункул вдвое дешевле.
  if (isWrackActor(actor) && /^Гемункул$/i.test(entryName)) {
    base = Math.floor(base / 2);
  }

  // Чистокровный (Weight of Ages / Груз Веков): Ветеран Долгой Войны со скидкой 50%.
  const actorItems = Array.isArray(actor?.items) ? actor.items : [...(actor?.items || [])];
  const hasWeightOfAges = sys.subrace === "pureSeeded"
    || actorItems.some(i => i?.type === "trait" && /Weight of Ages|Груз Веков/i.test(String(i.name || "")));
  if (hasWeightOfAges && /Ветеран Долгой Войны|Veteran of the Long War/i.test(entryName)) {
    base = Math.floor(base / 2);
  }

  // Боец Ямы Друкхари (drPitFighter) и Ведьма (Gladiators of Commoragh): Гладиатор со скидкой и без удвоения слота.
  const isWychGladiator = hasElite(actor, /^Ведьма$/i) && /^Гладиатор$/i.test(entryName);
  const isPitGladiator = isPitFighterActor(actor) && /^Гладиатор$/i.test(entryName);
  if (isWychGladiator) {
    base = 500;
  } else if (isPitGladiator) {
    base = Math.max(0, base - 1000);
  }

  // Скидки происхождений Аэльдари/Друкхари/Арлекинов на элитные архетипы
  if (sys.world === "uthuriel" && /^Странник Хоека$/i.test(entryName)) {
    base = Math.max(0, base - 1000);
  }
  if (sys.drukhariFaction === "kab_klinkov_zhelaniya" && /^(?:Ведьма|Суккуб|Укротитель|Кровавая Невеста|Кровавый Танцор|Геллион|Ривер|Бичеватель)$/i.test(entryName)) {
    base = Math.max(0, base - 750);
  }
  if ((sys.drukhariFaction === "kab_slomannogo_pozvonochnika" || sys.drukhariFaction === "wych_yarosti" || sys.drukhariFaction === "kab_bagryanoy_bedy") && /^Укротитель$/i.test(entryName)) {
    base = Math.max(0, base - 750);
  }
  if (sys.drukhariFaction === "kab_voshodyashchego_izverga" && /^(?:Укротитель|Ведьма|Медуза|Бичеватель)$/i.test(entryName)) {
    base = Math.max(0, base - 500);
  }
  if (sys.drukhariFaction === "kab_krovavogo_krika" && /^Бичеватель$/i.test(entryName)) {
    base = Math.min(base, 1000);
  }
  if (sys.drukhariDistrict === "dist_elindrah" && sys.subrace === "mandrake" && /^(?:Ночной Демон|Житель Бездны|Избиратель Плоти|Скорбные Пасти|Тенеткач)$/i.test(entryName)) {
    base = Math.max(0, base - 1000);
  }
  if (sys.drukhariFaction === "kab_chernoy_slezy" && /^Ламия$/i.test(entryName)) {
    base = Math.max(0, base - 1000);
  }
  if (sys.harlequinMasque === "reaperMirth" && sys.harlequinRoleMask === "night" && /Шут\s+Смерти/i.test(entryName)) {
    base = Math.max(0, base - 1500);
  }

  const isChosenFrozen = Boolean(freezeSlot)
    || (chosenEliteSlotLimit(actor) > 0 && Array.isArray(sys.chosenElites)
      && sys.chosenElites.some(n => String(n || "").trim().toLowerCase() === entryName.toLowerCase()));

  const idx = (isWychGladiator || isPitGladiator || isChosenFrozen)
    ? 0
    : (slotIndex != null ? slotIndex : countEscalatingElites(actor));

  let scaled = base * eliteMultiplier(idx);

  // Сжигание 1 Очка Судьбы (Аэльдарии / Изгнанник): −1500 XP, но не ниже 500 XP.
  if (burnFate && isChosenFrozen && scaled > 0) {
    scaled = Math.max(500, scaled - 1500);
  }

  const numen = /Нумен|numen/i.test(String(sys.archetype || "")) ? 1000 : 0;
  return Math.max(0, scaled - numen);
}

/** Сформировать сводную строку для legacy-поля system.eliteArchetype. */
export function formatEliteSummary(entries) {
  return (Array.isArray(entries) ? entries : [])
    .map(e => (typeof e === "string" ? e : e?.name || "").trim())
    .filter(Boolean)
    .join(", ");
}
