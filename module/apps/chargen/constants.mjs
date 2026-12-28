// module/apps/chargen/constants.mjs
// Чистые константы, таблицы и правила отбора мастера создания персонажа («Реестр Империума»).

import { RACES, SUBRACE_DATA, AELDARI_RACES } from "../../constants/races.mjs";
import { ARCHETYPES } from "../../constants/archetypes.mjs";
import { AZURIANE_PATHS } from "../../constants/aeldari-paths.mjs";
import { startingPathStepsForXp } from "../../constants/aeldari-path-engine.mjs";
import { TALENT_LIBRARY } from "../../constants/talents-library.mjs";

export { startingPathStepsForXp };

export const TRUEBORN_UPGRADE_GP = 0;
export const TRUEBORN_UPGRADE_SLOTS = 6;
/** Истиннорождённый Друкхари получает 0 обычных ОС и до 6 бесплатных модификаций стартового снаряжения (≤ R2). */
export function truebornBonusGp() {
  return 0;
}
/** Количество бесплатных модификаций стартового снаряжения (≤ R2) для Истиннорождённого Друкхари. */
export function truebornUpgradeSlots(subKey) {
  return (subKey === "truebornDrukhari" || subKey === "trueborn") ? TRUEBORN_UPGRADE_SLOTS : 0;
}

export const WRACK_UPGRADE_GP_COST = 3;
/** Варианты улучшения одной черты Тела Развалины за 3 ОС (Книга Аэльдари: Ответвления). */
export const WRACK_TRAIT_UPGRADES = [
  { id: "machine4",       label: "Машина (2) → Машина (4)",                             name: "Machine",             ruName: "Машина",                     aliases: ["Machine", "Машина"],                         value: "4", desc: "Повышает черту «Машина (2)» до «Машина (4)» (+4 Брони во всех зонах)." },
  { id: "multipleArms4",  label: "Множественные руки (2) → Множественные руки (4)",     name: "Multiple Arms",       ruName: "Множественные руки",         aliases: ["Multiple Arms", "Множественные руки"],       value: "4", desc: "Наделяет чертой «Множественные руки (4)» — четыре полноценные руки." },
  { id: "naturalArmour4", label: "Естественная броня (0) → Естественная броня (4)",     name: "Natural Armour",      ruName: "Естественная броня",         aliases: ["Natural Armour", "Естественная броня"],      value: "4", desc: "Повышает «Естественную броню» до (4); складывается с «Машиной»." },
  { id: "toxic4",         label: "Токсичный (2) → Токсичный (4)",                       name: "Toxic",               ruName: "Токсичный",                  aliases: ["Toxic", "Токсичность", "Токсичный"],         value: "4", desc: "Повышает черту «Токсичный (2)» до «Токсичный (4)»." },
  { id: "unnaturalS4",    label: "Сверхъест. Сила (2) → Сверхъест. Сила (4)",           name: "Unnatural Strength",  ruName: "Сверхъестественная Сила",    aliases: ["Unnatural S", "Unnatural Strength", "Сверхъест. Сила", "Сверхъестественная Сила"], value: "4", desc: "Повышает «Сверхъестественную Силу (2)» до (4)." },
  { id: "unnaturalT4",    label: "Сверхъест. Стойкость (2) → Сверхъест. Стойкость (4)", name: "Unnatural Toughness", ruName: "Сверхъестественная Стойкость", aliases: ["Unnatural T", "Unnatural Toughness", "Сверхъест. Стойкость", "Сверхъестественная Стойкость"], value: "4", desc: "Повышает «Сверхъестественную Стойкость (2)» до (4)." },
  { id: "size1",          label: "Размер (0) → Размер (1) и +7 Ран",                    name: "Size",                ruName: "Размер",                     aliases: ["Size", "Размер"],                             value: "1", woundsBonus: 7, desc: "Повышает Размер с «Размер (0)» до «Размер (1)» и даёт +7 к максимуму Ран." }
];

export const SEER_PATH_KEYS = new Set(["warlock", "farseer", "spiritseer", "bonesinger", "civilPsyker", "wayseer"]);
/** Записи Психических Сил для Пути Видящих (2 ОС → 3 копии по таблице бPR). */
export const SEER_RECORD_TIERS = [
  { key: "bpr1_2", name: "Запись Психической Силы (бPR 1–2, ×3 копии)", rarity: 0, label: "бPR 1–2 · R0 (10 шт. за 1 ОС)" },
  { key: "bpr3_4", name: "Запись Психической Силы (бPR 3–4, ×3 копии)", rarity: 1, label: "бPR 3–4 · R1 (3 шт. за 1 ОС)" },
  { key: "bpr5_6", name: "Запись Психической Силы (бPR 5–6, ×3 копии)", rarity: 2, label: "бPR 5–6 · R2 (1 шт. за 1 ОС)" },
  { key: "bpr7_8", name: "Запись Психической Силы (бPR 7–8, ×3 копии)", rarity: 3, label: "бPR 7–8 · R3 (2 ОС за 1 шт.)" }
];

export const CH = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];
export const POINT_BUY_MIN = 2;
export const POINT_BUY_MAX = 20;

/**
 * Стоимость прибавки delta (2..20) к одной характеристике в режиме «Сборка» (DoomBC_Core.pdf, стр. 4):
 *   2..18: 1 очко за +1 (т.е. delta)
 *   18→19: +2 очка (итого 20)
 *   19→20: +3 очка (итого 23).
 */
export function pointBuyCost(delta) {
  const d = Math.max(0, Math.floor(Number(delta) || 0));
  if (d <= 18) return d;
  if (d === 19) return 20;
  return 23 + (d - 20) * 3;
}

/** Стоимость следующего шага +1 от текущей прибавки delta в режиме «Сборка». */
export function pointBuyStepCost(currentDelta) {
  const d = Math.max(0, Math.floor(Number(currentDelta) || 0));
  if (d < 18) return 1;
  if (d === 18) return 2;
  return 3;
}

/** Суммарная потраченная стоимость карты прибавок { ws, bs, ... } по 9 основным характеристикам. */
export function pointBuyTotalCost(deltas = {}) {
  let sum = 0;
  for (const k of CH) sum += pointBuyCost(deltas?.[k] ?? POINT_BUY_MIN);
  return sum;
}

/**
 * Стартовый бюджет очков «Сборки» (100 + bonusPoints):
 *   107 — Азуриане / Друкхари / Экзодит / Сслит / Серый Человек / Астартес / Кустодий
 *   110 — Арлекин
 *   111 — Человек / Полуэльдар / Истиннорождённый Друкхари.
 */
export function pointBuyBudget(race, sub = null, past = null) {
  const baseBp = race?.bonusPoints ?? past?.bonusPoints ?? 11;
  let bp;
  if (sub?.bonusPoints != null) bp = Number(sub.bonusPoints);
  else if (sub?.bonusRollsAdd) bp = Number(baseBp) + Number(sub.bonusRollsAdd) * 2;
  else bp = Number(baseBp);
  return 100 + (Number.isFinite(bp) ? bp : 11);
}

/** Бюджет «Смещений Характеристик» (−5 / +5, никогда не Inf/Cor): 1 для Аэльдари/Сслита/Серого Человека, 2 для Человека/Полуэльдара, 0 для Астартес/Кустодия. */
export function charShiftBudget(race, sub = null, past = null) {
  if (sub?.charShift != null) return Math.max(0, Number(sub.charShift) || 0);
  if (race?.charShift != null) return Math.max(0, Number(race.charShift) || 0);
  if (past?.charShift != null) return Math.max(0, Number(past.charShift) || 0);
  return 1;
}

/** Вычисляет суммарные сдвиги ±5 по 9 основным характеристикам из списка [{ from, to }]. */
export function applyCharShifts(shifts = [], maxShifts = 2) {
  const out = {};
  const limit = Math.max(0, Number(maxShifts) || 0);
  if (!Array.isArray(shifts) || !limit) return out;
  let used = 0;
  for (const s of shifts) {
    if (used >= limit) break;
    const from = String(s?.from || "");
    const to = String(s?.to || "");
    if (!CH.includes(from) || !CH.includes(to) || from === to) continue;
    out[from] = (out[from] || 0) - 5;
    out[to] = (out[to] || 0) + 5;
    if (!out[from]) delete out[from];
    if (!out[to]) delete out[to];
    used++;
  }
  return out;
}

/** Разбор формулы стартовой Судьбы вида "1d10: 1-5 → 1, 6-10 → 2". */
export function parseFateRollTable(spec) {
  const str = String(spec || "").trim();
  if (!str) return null;
  const colonIdx = str.indexOf(":");
  const formula = (colonIdx > 0 ? str.slice(0, colonIdx) : "1d10").trim() || "1d10";
  const body = colonIdx > 0 ? str.slice(colonIdx + 1) : str;
  const entries = [];
  for (const m of body.matchAll(/(\d+)(?:\s*[-–—]\s*(\d+))?\s*(?:→|->)\s*(\d+)/g)) {
    const min = Number(m[1]);
    const max = m[2] != null ? Number(m[2]) : min;
    const value = Number(m[3]);
    if (Number.isFinite(min) && Number.isFinite(max) && Number.isFinite(value)) {
      entries.push({ min, max, value });
    }
  }
  if (!entries.length) return null;
  const values = [...new Set(entries.map(e => e.value))].sort((a, b) => a - b);
  return { formula, entries, values };
}

/** Вычисляет стартовые Очки Судьбы по таблице race.fateRoll и результату броска. */
export function evaluateFateRoll(spec, rollTotal) {
  const table = parseFateRollTable(spec);
  if (!table) return null;
  const n = Number(rollTotal);
  const hit = table.entries.find(e => n >= e.min && n <= e.max);
  if (hit) return hit.value;
  return n < table.entries[0].min ? table.entries[0].value : table.entries.at(-1).value;
}

export const HALF_ELDAR_UNNATURAL_META = {
  ws:  { en: "Unnatural WS",           ru: "Сверхъест. WS" },
  bs:  { en: "Unnatural BS",           ru: "Сверхъест. BS" },
  s:   { en: "Unnatural Strength",     ru: "Сверхъест. Сила" },
  t:   { en: "Unnatural Toughness",    ru: "Сверхъест. Стойкость" },
  ag:  { en: "Unnatural Agility",      ru: "Сверхъест. Ловкость" },
  int: { en: "Unnatural Intelligence", ru: "Сверхъест. Интеллект" },
  per: { en: "Unnatural Perception",   ru: "Сверхъест. Восприятие" },
  wp:  { en: "Unnatural Willpower",    ru: "Сверхъест. Воля" },
  fel: { en: "Unnatural Fellowship",   ru: "Сверхъест. Товарищество" }
};

// ── Очки Снаряжения (корбук, стр. 23): бюджет = Inf.b, цены по Редкости ──
export const GP_KINDS = [
  ["weapons", "Оружие", "fa-gun"], ["armor", "Броня", "fa-shield-halved"], ["shields", "Силовые щиты", "fa-atom"],
  ["implants", "Импланты", "fa-microchip"], ["gear", "Снаряжение", "fa-toolbox"],
  ["tools", "Инструменты", "fa-screwdriver-wrench"], ["chemistry", "Химия и яды", "fa-flask"],
  ["ammunition", "Боеприпасы", "fa-box"],
  ["weapon-mods", "Мод. оружия", "fa-crosshairs"], ["armor-mods", "Мод. брони", "fa-shield"],
  ["armour-systems", "Системы брони", "fa-gears"]
];

/**
 * Категории Очков Снаряжения, логически доступные выбранной расе/архетипу:
 *  • Некроны не носят доспехи, не колют химию и не ставят имперские системы брони (только арсенал Гробницы);
 *  • чистые Аэльдари не используют имперские Системы Силовой Брони (а не-Друкхари — боевую химию).
 */
export function gpKindsForRace(raceKey, archKey = "") {
  const rk = String(raceKey || "").toLowerCase();
  if (rk === "necron") {
    const base = [
      ["weapons", "Оружие Гробницы", "fa-gun"],
      ["shields", "Фазовые щиты", "fa-atom"],
      ["implants", "Модули Гл. VI", "fa-microchip"],
      ["gear", "Аркана и Снаряжение", "fa-toolbox"],
      ["weapon-mods", "Мод. оружия", "fa-crosshairs"]
    ];
    if (String(archKey || "") === "necExile") {
      base.push(["tools", "Инструменты", "fa-screwdriver-wrench"], ["ammunition", "Боеприпасы", "fa-box"]);
    }
    return base;
  }
  if (rk === "azuriane" || rk === "exodite" || rk === "harlequin") {
    return GP_KINDS.filter(([k]) => k !== "armour-systems" && k !== "chemistry");
  }
  if (rk === "drukhari" || rk === "ynnari") {
    return GP_KINDS.filter(([k]) => k !== "armour-systems");
  }
  return GP_KINDS;
}

export const GP_QUALITY = { common: "Обычное", good: "Хорошее", best: "Высшее" };

/** Стоимость корзины в Очках Снаряжения (таблица корбука, стр. 23). */
export function gearPointCost(cart) {
  const n = (f) => cart.filter(f).length, lo = c => c.rarity <= 1, hi = c => c.rarity >= 2;
  const hasQual = c => c.kind !== "ammunition" && !String(c.ref || "").startsWith("ammunition|");
  const items = Math.ceil(n(c => c.rarity <= -1) / 50) + Math.ceil(n(c => c.rarity === 0) / 10) + Math.ceil(n(c => c.rarity === 1) / 3)
    + n(c => c.rarity === 2) + 2 * n(c => c.rarity === 3) + 5 * n(c => c.rarity >= 4);
  // Качество: +1 трём предметам R≤1 — 1 очко; +2 одному R≤1 — 1 очко; +1 предмету R2–4 — 1 очко. Боеприпасы не имеют качества.
  const quality = Math.ceil(n(c => hasQual(c) && lo(c) && c.quality === "good") / 3) + n(c => hasQual(c) && lo(c) && c.quality === "best")
    + n(c => hasQual(c) && hi(c) && c.quality === "good") + 2 * n(c => hasQual(c) && hi(c) && c.quality === "best");
  return items + quality;
}

export const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

export const TAROT_CIPHERS = [
  { num: "I",     code: "TR-01", name: "Золотой Трон",     omen: "Воля сильнее стали — судьба ведёт к долгу." },
  { num: "IV",    code: "TR-04", name: "Око Астрономикана", omen: "Сквозь бурю Варпа виден верный курс." },
  { num: "VII",   code: "TR-07", name: "Аквила Войны",     omen: "Клинок и слово — две головы одной клятвы." },
  { num: "IX",    code: "TR-09", name: "Механикус Логис",  omen: "Плоть слаба, расчёт безупречен." },
  { num: "XI",    code: "TR-11", name: "Инквизитор",       omen: "Невинность ничего не доказывает." },
  { num: "XIII",  code: "TR-13", name: "Тень Варпа",       omen: "Тот, кто глядит в бездну, слышит шёпот." },
  { num: "XVI",   code: "TR-16", name: "Разбитая Корона",  omen: "Власть принадлежит тем, кто рискнёт её взять." },
  { num: "XVIII", code: "TR-18", name: "Звезда Изгоя",     omen: "Ни Трон, ни Тьма не диктуют твой путь." },
  { num: "XX",    code: "TR-20", name: "Мученик",          omen: "Цена победы измеряется кровью и верой." },
  { num: "XXII",  code: "TR-22", name: "Вольный Торговец", omen: "За гранью сектора ждут слава и прибыль." }
];

export const APT_MAX = 8;
export const APT_CHAR_KEYS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];

export const APT_SPEC_META = [
  { key: "offence",    icon: "fa-khanda",          hint: "WS, S · атакующие таланты" },
  { key: "defence",    icon: "fa-shield-halved",   hint: "T · Уклонение, Парирование" },
  { key: "finesse",    icon: "fa-crosshairs",      hint: "BS, Ag · Ловкость рук, точность" },
  { key: "fieldcraft", icon: "fa-compass",         hint: "Per · Бдительность, Скрытность, Выживание" },
  { key: "knowledge",  icon: "fa-book-open",       hint: "Int · Логика, Запретные и Учёные знания" },
  { key: "social",     icon: "fa-comments",        hint: "Fel · Обаяние, Обман, Дознание, Запугивание" },
  { key: "tech",       icon: "fa-gears",           hint: "Техпользование, Безопасность, аугметика" },
  { key: "psyker",     icon: "fa-brain",           hint: "WP · Психонаука, псайкерские таланты" }
];

export const APT_CHAR_ICON = {
  ws: "fa-hand-fist", bs: "fa-bullseye", s: "fa-dumbbell", t: "fa-heart-pulse", ag: "fa-wind",
  int: "fa-lightbulb", per: "fa-eye", wp: "fa-fire", fel: "fa-handshake"
};

export const APT_PRESETS = [
  { key: "melee",      label: "Ближний бой",        icon: "fa-khanda",        apts: ["ws", "s", "t", "ag", "offence", "defence", "finesse", "fieldcraft"] },
  { key: "ranged",     label: "Стрелок",            icon: "fa-crosshairs",    apts: ["bs", "ag", "per", "t", "finesse", "offence", "defence", "fieldcraft"] },
  { key: "psyker",     label: "Псайкер",            icon: "fa-brain",         apts: ["wp", "int", "per", "t", "psyker", "knowledge", "defence", "fieldcraft"] },
  { key: "techpriest", label: "Техножрец",          icon: "fa-gears",         apts: ["int", "t", "bs", "wp", "tech", "knowledge", "defence", "finesse"] },
  { key: "scout",      label: "Разведчик",          icon: "fa-compass",       apts: ["ag", "per", "bs", "ws", "fieldcraft", "finesse", "defence", "offence"] },
  { key: "social",     label: "Социал / Командир",  icon: "fa-comments",      apts: ["fel", "wp", "int", "per", "social", "knowledge", "defence", "finesse"] },
  { key: "tank",       label: "Танк / Живучесть",   icon: "fa-shield-halved", apts: ["t", "ws", "s", "wp", "defence", "offence", "fieldcraft", "social"] }
];

export const STEPS = [
  { key: "origin",      title: "Происхождение",  sub: "Раса, субраса и прошлое" },
  { key: "align",       title: "Мировоззрение",  sub: "Кому принадлежит душа" },
  { key: "arch",        title: "Архетип",        sub: "Роль и выучка" },
  { key: "training",    title: "Выучка",         sub: "Навыки, таланты и специализации" },
  { key: "faith",       title: "Вера",           sub: "Традиция Имперского Культа" },
  { key: "aspirations", title: "Стремления",     sub: "Гордость, Мотивация и Позор" },
  { key: "chars",       title: "Характеристики", sub: "Бросок 2d10 и раскладка" },
  { key: "aptitudes",   title: "Склонности",     sub: "8 склонностей развития" },
  { key: "gear",        title: "Снаряжение",     sub: "Арсенал и свободный выбор" },
  { key: "dossier",     title: "Досье",          sub: "Проверка и запись в реестр" }
];

// Панорамные атмосферные баннеры шапки для каждой из 19 рас (assets/chargen-art/banners/).
export const RACE_ART = {
  human:     "banners/banner-human",
  astartes:  "banners/banner-astartes",
  custodes:  "banners/banner-custodes",
  ogryn:     "banners/banner-ogryn",
  ratling:   "banners/banner-ratling",
  beastman:  "banners/banner-beastman",
  replicant: "banners/banner-replicant",
  yigori:    "banners/banner-yigori",
  harpy:     "banners/banner-harpy",
  naga:      "banners/banner-naga",
  splice:    "banners/banner-splice",
  azuriane:  "banners/banner-azuriane",
  drukhari:  "banners/banner-drukhari",
  ynnari:    "banners/banner-ynnari",
  halfEldar: "banners/banner-halfEldar",
  harlequin: "banners/banner-harlequin",
  exodite:   "banners/banner-exodite",
  squat:     "banners/banner-squat",
  sslyth:    "banners/banner-sslyth",
  necron:    "banners/banner-necron"
};

export const ARCH_ART = [
  [/инквизитор|аколит/i, "arch-inquisitor"], [/комиссар/i, "arch-commissar"], [/кулексус|безмолви|пария/i, "arch-culexus"],
  [/виндикар/i, "arch-vindicare"], [/эверсор/i, "arch-eversor"], [/каллидус|ассасин|убийц|ванус|венен/i, "arch-assassin"],
  [/серы[йе] рыцар/i, "arch-greyknight"], [/капеллан|апостол/i, "arch-chaplain"], [/библиари|псайкер|чародей|колдун|астропат|видящ|ведьм/i, "arch-psyker"],
  [/магос|механикус|скитари/i, "arch-magos"], [/техножрец|еретех|технодесант|кузнец|техник/i, "arch-techpriest"],
  [/арбитр-отступник/i, "arch-nl-rogue-arbiter"], [/оружейник когтя/i, "arch-nl-armourer"],
  [/арбитр|силовик|судья|правосуди/i, "arch-arbites"], [/сестр|сороритас|целестин|репенти|канонисс/i, "arch-sororitas"],
  [/штурмовик|темпестус|скион/i, "arch-stormtrooper"], [/ветеран/i, "arch-veteran"], [/гвардеец|солдат|милитарум|офицер/i, "arch-guard"],
  [/проповедник|исповедник|миссионер|фанатик|пилигрим/i, "arch-preacher"], [/святой|святая|мучени/i, "arch-saint"],
  [/торговец|изгой|пират|контрабанд|наёмник|авантюр/i, "arch-rogue"], [/крестонос|рыцар|паладин/i, "arch-crusader"],
  [/адепт|писарь|учён|летописец|схоласт/i, "arch-adept"], [/кающ|покаян/i, "arch-penance"]
];

export const NL_ART = [
  [/раптор|крылат/i, "arch-nl-winged"], [/терминатор|атрамент/i, "arch-nl-atramentar"], [/колдун|чародей|провид|пророк/i, "arch-nl-sorcerer"],
  [/свежеват|апотекар/i, "arch-nl-flayer"], [/повелитель когтя|коготь/i, "arch-nl-clawlord"], [/охотни|разведчик/i, "arch-nl-hunter"],
  [/палач|пытат/i, "arch-nl-torturer"], [/некрокузн/i, "arch-nl-necrosmith"], [/контекар/i, "arch-nl-contekar"], [/ужас/i, "arch-nl-terrorsq"]
];

export const ALIGN_ART = { loyalist: "align-loyalist", renegade: "align-renegade", heretic: "align-heretic" };

/** Гербы рас — глиф FontAwesome + цвет медальона. Человек — аквила (маска SVG). */
export const RACE_LOOK = {
  human:     { aquila: true,                 c: "#d9bd7a" },
  astartes:  { fa: "fa-shield-halved",       c: "#c8a24e" },
  ogryn:     { fa: "fa-hand-fist",           c: "#b08a5a" },
  ratling:   { fa: "fa-crosshairs",          c: "#9fbf6a" },
  beastman:  { fa: "fa-paw",                 c: "#b8743a" },
  replicant: { fa: "fa-dna",                 c: "#74e8ff" },
  yigori:    { fa: "fa-eye",                 c: "#c9a0ff" },
  harpy:     { fa: "fa-feather-pointed",     c: "#e0b070" },
  naga:      { fa: "fa-staff-snake",         c: "#7fd38a" },
  splice:    { fa: "fa-flask",               c: "#9dffc9" },
  azuriane:  { fa: "fa-gem",                 c: "#6fd6ff" },
  drukhari:  { fa: "fa-skull-crossbones",    c: "#c25bff" },
  ynnari:    { fa: "fa-ghost",               c: "#ff7a9a" },
  halfEldar: { fa: "fa-yin-yang",            c: "#9fd0ff" },
  harlequin: { fa: "fa-masks-theater",       c: "#ff5f9e" },
  exodite:   { fa: "fa-dragon",              c: "#8fd36a" },
  squat:     { fa: "fa-hammer",              c: "#d0a050" },
  sslyth:    { fa: "fa-worm",                c: "#86c06a" },
  necron:    { fa: "fa-ankh",                c: "#2ce67a" }
};

export const ALIGNS = [
  { key: "loyalist", name: "Лоялист", img: "rogue-trader/icons/rt-aquila.webp", c: "#d9bd7a",
    motto: "«Император защищает»",
    text: "Служит Трону словом и болтом. Империум для него — не идея, а дом, который надо удержать любой ценой." },
  { key: "renegade", name: "Ренегат", img: "rogue-trader/icons/rt-pirate-void.webp", c: "#d0623a",
    motto: "«Ни Трону, ни Тьме»",
    text: "Отрёкся от Империума, но не склонился перед Губительными Силами. Сам себе закон — пока хватает воли." },
  { key: "heretic", name: "Еретик", img: "elite-icons/elite-chaos-undivided.webp", c: "#c2303a",
    motto: "«Смерть Ложному Императору»",
    text: "Присягнул Восьмиконечной Звезде. Тёмные Боги дарят силу и требуют платы — рано или поздно." }
];

export const GEAR_QUALITY_LABEL = {
  "poor.q": "Плохое качество", "comm.q": "Обычное качество", "common.q": "Обычное качество",
  "good.q": "Хорошее качество", "best.q": "Лучшее качество"
};

export const isAeldari = rk => AELDARI_RACES.includes(rk);
/** Расы вне тройки Лоялист/Ренегат/Еретик (Аэльдари кроме Полуэльдаров + Сслиты + Некроны). */
export const isNoAlignRace = rk => (isAeldari(rk) && rk !== "halfEldar") || rk === "sslyth" || rk === "necron";

const ELDAR_ARCH_RACES = ["azuriane", "drukhari", "harlequin", "exodite"];
const OWN_ARCH_RACES = ["astartes", "custodes", "necron", ...ELDAR_ARCH_RACES];
const archByRace = r => r === "human"
  ? Object.entries(ARCHETYPES).filter(([, a]) => !OWN_ARCH_RACES.includes(a.race))
  : Object.entries(ARCHETYPES).filter(([, a]) => a.race === r);

/** Субрасы расы, включая унаследованные от Прошлого для Иннари и Арлекинов. */
export function inheritedSubracesOf(raceKey, ynnariPast = "", harlequinPast = "") {
  if (raceKey === "ynnari") return ynnariPast ? [...(RACES[ynnariPast]?.subraces || [])] : [];
  if (raceKey === "harlequin") return harlequinPast ? [...(RACES[harlequinPast]?.subraces || [])] : [];
  return [...(RACES[raceKey]?.subraces || [])];
}

/**
 * Архетипы, доступные расе и субрасе. Источник — книги:
 *  · Астартес/Азуриане/Друкхари/Арлекин/Экзодит — свои; Иннари — любые эльдарские (кроме Придворного без Истиннорождённого);
 *  · Полуэльдар — людские или эльдарские (archFrom); Серый Человек — людские;
 *  · Сслит — 5 друкхарийских (archOnly); прочие — людские;
 *  · субрасы сужают/расширяют список (Навигатор, Пария, Мандрагора, Истиннорождённый…).
 */
export function archetypesFor(rk, subKey = "") {
  const race = RACES[rk], sub = SUBRACE_DATA[subKey];
  const pick = keys => keys.map(k => [k, ARCHETYPES[k]]).filter(([, a]) => a);
  if (rk === "ynnari") {
    let list = ELDAR_ARCH_RACES.flatMap(archByRace);
    if (subKey !== "truebornDrukhari") list = list.filter(([k]) => k !== "drCourtier");
    return list;
  }
  if (rk === "harlequin") {
    return archByRace("harlequin");
  }
  let list;
  if (sub?.archOnlyRace) list = archByRace(sub.archOnlyRace);
  else if (race?.archOnly) list = pick(race.archOnly);
  else if (race?.archFrom) list = race.archFrom.flatMap(archByRace);
  else if (OWN_ARCH_RACES.includes(rk)) list = archByRace(rk);
  else list = archByRace("human");
  // Ограничение корбука и Книги Трона Revised (гл. II, стр. 14) по расе:
  // у абхуманов и мутантов на стороне Лоялиста доступен свой допустимый список имперских архетипов
  // (штрафные/вспомогательные полки Гвардии, пустотники, свита радикальных инквизиторов и т.д.),
  // чтобы выбор расы при мировоззрении «Лоялист» никогда не оставлял персонажа без архетипов.
  const LOYAL_ABHUMAN_ARCH = {
    ogryn:     new Set(["loyal02", "loyal14"]),
    ratling:   new Set(["loyal02", "loyal09", "loyal14", "loyal13"]),
    squat:     new Set(["loyal02", "loyal14", "loyal12", "loyal05"]),
    splice:    new Set(["loyal02", "loyal09", "loyal14", "loyal05"]),
    beastman:  new Set(["loyal02", "loyal14", "loyal09", "loyal10"]),
    harpy:     new Set(["loyal02", "loyal14", "loyal09", "loyal10"]),
    replicant: new Set(["loyal02", "loyal14", "loyal05", "loyal09"]),
    yigori:    new Set(["loyal02", "loyal09", "loyal14", "loyal05", "loyal10"]),
    naga:      new Set(["loyal02", "loyal14", "loyal09"])
  };
  if (!sub?.archOnlyRace && !race?.archOnly && !OWN_ARCH_RACES.includes(rk)
      && Array.isArray(race?.archetypes) && race.archetypes.length
      && !race.archetypes.some(x => /^Все(?=$|\s)/i.test(String(x)))) {
    const okSet = new Set(race.archetypes.map(x => String(x).trim().toLowerCase()));
    const loyalOk = LOYAL_ABHUMAN_ARCH[rk] || null;
    list = list.filter(([k, a]) => {
      if (k.startsWith("loyal")) return !!loyalOk?.has(k);
      return okSet.has(k.toLowerCase()) || okSet.has(String(a.name || "").trim().toLowerCase());
    });
  }
  const drop = new Set([...(race?.archExclude || []), ...(sub?.archExclude || [])]);
  list = list.filter(([k]) => !drop.has(k));
  if (sub?.archOnly) list = list.filter(([k]) => sub.archOnly.includes(k));
  if (sub?.archAdd) list = [...list, ...pick(sub.archAdd).filter(([k]) => !list.some(([x]) => x === k))];
  return list;
}

const RACE_GROUP_LABEL = { azuriane: "Азуриане", drukhari: "Друкхари", harlequin: "Арлекины", exodite: "Экзодиты", astartes: "Легионеры", necron: "Некроны" };
const LOYAL_HUMAN_GROUP_RULES = [
  [/милитарум|темпестус|префектус|флот/i, "Военные силы и Флот"],
  [/ордос|арбитрес|инквизиц/i,             "Ордосы и Закон"],
  [/сороритас|госпитальер|экклезиарх/i,    "Экклезиархия и Вера"],
  [/механикус/i,                           "Механикус"],
  [/телепатика|псайкер/i,                  "Псайкеры"],
  [/администратум|знать/i,                 "Администратум и Знать"]
];
const LOYAL_ASTARTES_GROUP_RULES = [
  [/серые рыцари/i,                                             "Серые Рыцари"],
  [/геносемен|кузня|либрариум|хранитель душ/i,                  "Специалисты Ордена"],
  [/боевая линия|ангелы смерти|огневая поддержка|десятая рота|клинок ордена/i, "Боевые Роты"]
];
export const ARCH_GROUP_ORDER = [
  "Военные силы и Флот", "Ордосы и Закон", "Экклезиархия и Вера",
  "Боевые Роты", "Специалисты Ордена", "Серые Рыцари",
  "Люди", "Легионеры", "Механикус", "Псайкеры", "Администратум и Знать",
  "Повелители Ночи — Архетипы Легиона", "Повелители Ночи — Слуги Легиона",
  "Жители Мира-Корабля", "Отступники", "Друкхари", "Арлекины", "Экзодиты",
  "Знать и Гвардия", "Наука и Конструкты", "Специалисты и Разведка"
];
export const archGroupOf = (a, align = "") => {
  const raw = String(a?.group || "").trim();
  if (raw && /^Империум\s*—/i.test(raw)) {
    const body = raw.replace(/^Империум\s*—\s*/i, "");
    const rules = a?.race === "astartes" ? LOYAL_ASTARTES_GROUP_RULES : LOYAL_HUMAN_GROUP_RULES;
    const hit = rules.find(([re]) => re.test(body));
    if (hit) return hit[1];
    return body;
  }
  if (align === "loyalist" && a?.race === "human" && !raw && /ассасин/i.test(String(a?.name || ""))) {
    return "Ордосы и Закон";
  }
  return raw || RACE_GROUP_LABEL[a?.race] || (a?.race === "mechanicus" ? "Механикус" : a?.isPsyker ? "Псайкеры" : "Люди");
};
/** Подпись конкретной организации/ветви на карточке архетипа (без префикса «Империум — »). */
export const archSubgroupLabel = (a, align = "") => {
  const raw = String(a?.group || "").trim();
  if (raw) return raw.replace(/^Империум\s*—\s*/i, "");
  if (align === "loyalist" && /ассасин/i.test(String(a?.name || ""))) return "Культ Смерти";
  return archGroupOf(a, align);
};

/** Идёт ли персонаж Путями (Азуриане и Иннари из мира-корабля). */
export const walksPaths = S => S.raceKey === "azuriane" || (S.raceKey === "ynnari" && S.ynnariPast === "azuriane");
export const PATH_GROUP_ICON = { "Путь Видящих": "fa-eye", "Путь Воина": "fa-khanda", "Малые Аспекты": "fa-shield-halved" };
export const PATH_GROUP_COLOR = { "Путь Видящих": "#6fd6ff", "Путь Воина": "#ff7a6a", "Малые Аспекты": "#ffb35a" };
export const PATH_START = 2; // «Житель Мира-Корабля»: 2 Пути на «Идущем» (= 4 Шага)
export const PATH_START_STEPS = 4; // Стартовый бюджет: 4 Шага в Путях Азуриан
export const PATH_STEP_COST = { novice: 1, next: 2, master: 3, lost: 4 };
export const pathStepsUsed = (paths = []) => (Array.isArray(paths) ? paths : []).reduce((sum, p) => sum + (PATH_STEP_COST[p?.grade] || 1), 0);

/** Пути, названные в requiredPath архетипа («Путь Изгоя или Путь Мореплавателя», «Путь Воина» → все 16 Аспектов). */
export const requiredPathKeys = arch => {
  const txt = String(arch?.requiredPath || "").toLowerCase().replace(/ё/g, "е");
  if (!txt || /любой/.test(txt)) return [];
  // Сравнение по основам слов: «Путь Жалящего Скорпиона» ~ «Меантокатх (Жалящие Скорпионы)»,
  // «Путь Изгоя» ~ «Путь Изгоя (Отступника)»; «Путь Воина» — все 10 Больших и 6 Малых Аспектов.
  const stems = str => String(str).toLowerCase().replace(/ё/g, "е").split(/[^а-яa-z]+/)
    .filter(w => w.length > 3 && w !== "путь" && w !== "пути").map(w => w.slice(0, 5));
  const out = new Set();
  for (const alt of txt.split(/\s+или\s+/)) {
    if (/путь\s+воин/i.test(alt)) {
      for (const [k, p] of Object.entries(AZURIANE_PATHS)) {
        if (p.group === "Путь Воина" || p.group === "Малые Аспекты") out.add(k);
      }
      continue;
    }
    const need = stems(alt);
    if (!need.length) continue;
    for (const [k, p] of Object.entries(AZURIANE_PATHS)) {
      const have = new Set([...stems(p.label), ...stems(p.group || "")]);
      if (need.every(w => have.has(w))) out.add(k);
    }
  }
  return [...out];
};

const ELITE_ONLY_PARENTS = new Set(["Элитные архетипы Аэльдари", "Техника", "Таланты Астартес"]);
const ELITE_ONLY_FOLDERS = new Set([
  "Геносемя", "Чудеса Веры", "Ген навигатора", "Вмешательство",
  "Иннари — Авангард Связанных Душами"
]);
const BRANCH_RESTRICTED_FOLDERS = {
  "Скитарии": () => false,
  "Механикум": () => false,
  "Техномистик": () => false,
  "Друкхари": rk => rk === "drukhari" || rk === "ynnari" || rk === "sslyth",
  "Таланты Боли": rk => rk === "drukhari",
  "Азуриани": rk => rk === "azuriane" || rk === "exodite" || rk === "ynnari",
  "Певцы Кости": rk => rk === "azuriane" || rk === "ynnari",
  "Иннари": rk => rk === "ynnari",
  "Арлекины": rk => rk === "harlequin" || rk === "ynnari",
  "Таланты Некронов": rk => rk === "necron"
};

/** Проверка принадлежности таланта к ветке «Смелость» (Bold). */
export function isBoldBranchTalent(talent) {
  const folder = String(talent?.folder || "");
  return /^смелость$/i.test(folder) || /\bbold\b/i.test(folder);
}

/** Исключаемые элитные / системные таланты для свободного пула архетипа. */
export function isEliteOnlyTalent(talent) {
  const folder = String(talent?.folder || "");
  const parent = String(talent?.folderParent || "");
  const spec = String(talent?.system?.specialization || "");
  if (ELITE_ONLY_PARENTS.has(parent) || ELITE_ONLY_FOLDERS.has(folder)) return true;
  if (/^(?:Арлекины|Экзодиты|Иннари)\s*[—–-]/i.test(folder)) return true;
  if (/^Элитный\s+архетип\s*:/i.test(spec)) return true;
  if (spec === "Чудо Веры" || spec === "Молитва Воодушевления") return true;
  return false;
}

/**
 * Список доступных талантов из TALENT_LIBRARY для свободного пула архетипа (`freeTalentPool`) заданного уровня (1/2/3).
 * Исключает элитные таланты и соблюдает `noBoldUntilXp` (напр. 2500 XP для Аэльдарии).
 */
export function freeTalentPoolOptions(tier, { arch = null, startingXp = 0, raceKey = "" } = {}) {
  const wantTier = Number(tier) || 1;
  const noBoldMin = Number(arch?.freeTalentPool?.noBoldUntilXp) || 0;
  const blockBold = noBoldMin > 0 && (Number(startingXp) || 0) < noBoldMin;
  const seen = new Set();
  const out = [];
  for (const t of TALENT_LIBRARY) {
    if (!t || Number(t.system?.tier) !== wantTier) continue;
    if (isEliteOnlyTalent(t)) continue;
    if (blockBold && isBoldBranchTalent(t)) continue;
    const folder = String(t.folder || "Общие");
    const branchCheck = BRANCH_RESTRICTED_FOLDERS[folder];
    if (branchCheck && !branchCheck(raceKey)) continue;
    const parts = String(t.name || "").split("/").map(s => s.trim());
    const enName = parts[0] || String(t.name || "").trim();
    const ruName = parts.length > 1 ? parts.slice(1).join(" / ") : enName;
    const normKey = enName.toLowerCase();
    if (!enName || seen.has(normKey)) continue;
    seen.add(normKey);
    out.push({
      enName,
      ruName,
      name: String(t.name || enName),
      folder,
      tier: wantTier,
      requirement: String(t.system?.requirement || ""),
      benefit: String(t.system?.benefit || ""),
      search: `${t.name || ""} ${folder} ${t.system?.requirement || ""}`.toLocaleLowerCase("ru").replace(/ё/g, "е")
    });
  }
  return out.sort((a, b) => a.folder.localeCompare(b.folder, "ru") || a.ruName.localeCompare(b.ruName, "ru"));
}

export const RACE_FACTS = r => [
  r?.size ? ["Размер", `${r.size > 0 ? "+" : ""}${r.size}`] : null,
  r?.bonusPoints != null ? ["Бонус. очки", r.bonusPoints] : null,
  r?.charShift != null ? ["Смещение", r.charShift] : null,
  r?.startCor ? ["Порча", r.startCor] : null,
  r?.fateRoll ? ["Судьба", (v => v.length ? `${Math.min(...v)}–${Math.max(...v)}` : r.fateRoll)([...String(r.fateRoll).matchAll(/(?:→|->)\s*(\d+)/g)].map(m => +m[1])), r.fateRoll] : null
].filter(Boolean);
