// module/apps/chargen/constants.mjs
// Чистые константы, таблицы и правила отбора мастера создания персонажа («Реестр Империума»).

import { RACES, SUBRACE_DATA, AELDARI_RACES } from "../../constants/races.mjs";
import { ARCHETYPES } from "../../constants/archetypes.mjs";
import { AZURIANE_PATHS } from "../../constants/aeldari-paths.mjs";

// ── Очки Снаряжения (корбук, стр. 23): бюджет = Inf.b, цены по Редкости ──
export const GP_KINDS = [
  ["weapons", "Оружие", "fa-gun"], ["armor", "Броня", "fa-shield-halved"], ["implants", "Импланты", "fa-microchip"],
  ["gear", "Снаряжение", "fa-toolbox"], ["tools", "Инструменты", "fa-screwdriver-wrench"],
  ["ammunition", "Боеприпасы", "fa-box"], ["weapon-mods", "Мод. оружия", "fa-crosshairs"], ["armor-mods", "Мод. брони", "fa-shield"]
];

export const GP_QUALITY = { common: "Обычное", good: "Хорошее", best: "Лучшее" };

/** Стоимость корзины в Очках Снаряжения (таблица корбука, стр. 23). */
export function gearPointCost(cart) {
  const n = (f) => cart.filter(f).length, lo = c => c.rarity <= 1, hi = c => c.rarity >= 2;
  const items = Math.ceil(n(c => c.rarity <= -1) / 50) + Math.ceil(n(c => c.rarity === 0) / 10) + Math.ceil(n(c => c.rarity === 1) / 3)
    + n(c => c.rarity === 2) + 2 * n(c => c.rarity === 3) + 5 * n(c => c.rarity >= 4);
  // Качество: +1 трём предметам R≤1 — 1 очко; +2 одному R≤1 — 1 очко; +1 предмету R2–4 — 1 очко.
  const quality = Math.ceil(n(c => lo(c) && c.quality === "good") / 3) + n(c => lo(c) && c.quality === "best")
    + n(c => hi(c) && c.quality === "good") + 2 * n(c => hi(c) && c.quality === "best");
  return items + quality;
}

export const CH = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];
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

// Иллюстрации этапов (локальный арт книг, сжатый в assets/chargen-art).
export const RACE_ART = {
  human: "race-human", ratling: "race-human", astartes: "race-astartes", custodes: "race-custodes", ogryn: "race-ogryn",
  azuriane: "race-aeldari", drukhari: "race-aeldari", ynnari: "race-aeldari", halfEldar: "race-aeldari", harlequin: "race-aeldari", exodite: "race-aeldari"
};

export const ARCH_ART = [
  [/инквизитор|аколит/i, "arch-inquisitor"], [/комиссар/i, "arch-commissar"], [/кулексус|безмолви|пария/i, "arch-culexus"],
  [/виндикар/i, "arch-vindicare"], [/эверсор/i, "arch-eversor"], [/каллидус|ассасин|убийц|ванус|венен/i, "arch-assassin"],
  [/серы[йе] рыцар/i, "arch-greyknight"], [/капеллан|апостол/i, "arch-chaplain"], [/библиари|псайкер|чародей|колдун|астропат|видящ|ведьм/i, "arch-psyker"],
  [/магос|механикус|скитари/i, "arch-magos"], [/техножрец|еретех|технодесант|кузнец|техник/i, "arch-techpriest"],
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
  sslyth:    { fa: "fa-worm",                c: "#86c06a" }
};

export const ALIGNS = [
  { key: "loyalist", name: "Лоялист", img: "rogue-trader/icons/rt-aquila.webp", c: "#d9bd7a",
    motto: "«Император защищает»",
    text: "Служит Трону словом и болтом. Империум для него — не идея, а дом, который надо удержать любой ценой." },
  { key: "renegade", name: "Ренегат", img: "rogue-trader/icons/rt-pirate-void.webp", c: "#d0623a",
    motto: "«Ни Трону, ни Тьме»",
    text: "Отрёкся от Империума, но не склонился перед Губительными Силами. Сам себе закон — пока хватает воли." },
  { key: "heretic", name: "Хаосит", img: "elite-icons/elite-chaos-undivided.webp", c: "#c2303a",
    motto: "«Смерть Ложному Императору»",
    text: "Присягнул Восьмиконечной Звезде. Тёмные Боги дарят силу и требуют платы — рано или поздно." }
];

export const GEAR_QUALITY_LABEL = {
  "poor.q": "Плохое качество", "comm.q": "Обычное качество", "common.q": "Обычное качество",
  "good.q": "Хорошее качество", "best.q": "Лучшее качество"
};

export const isAeldari = rk => AELDARI_RACES.includes(rk);

const ELDAR_ARCH_RACES = ["azuriane", "drukhari", "harlequin", "exodite"];
const OWN_ARCH_RACES = ["astartes", "custodes", ...ELDAR_ARCH_RACES];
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
  // у абхуманов доступен строго указанный список архетипов (Огрин, Ратлинг, Скват, Сплайс);
  // зверолюды/гарпии/наги/репликанты/йигори не берут лоялистские архетипы без решения ГМа.
  const LOYAL_ABHUMAN_ARCH = {
    ogryn:   new Set(["loyal02", "loyal14"]),
    ratling: new Set(["loyal02", "loyal09", "loyal14", "loyal13"]),
    squat:   new Set(["loyal02", "loyal14", "loyal12", "loyal05"]),
    splice:  new Set(["loyal02", "loyal09", "loyal14", "loyal05"])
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

const RACE_GROUP_LABEL = { azuriane: "Азуриане", drukhari: "Друкхари", harlequin: "Арлекины", exodite: "Экзодиты", astartes: "Легионеры" };
export const archGroupOf = a => a.group || RACE_GROUP_LABEL[a.race] || (a.race === "mechanicus" ? "Механикус" : a.isPsyker ? "Псайкеры" : "Люди");

/** Идёт ли персонаж Путями (Азуриане и Иннари из мира-корабля). */
export const walksPaths = S => S.raceKey === "azuriane" || (S.raceKey === "ynnari" && S.ynnariPast === "azuriane");
export const PATH_GROUP_ICON = { "Путь Видящих": "fa-eye", "Путь Воина": "fa-khanda", "Малые Аспекты": "fa-shield-halved" };
export const PATH_GROUP_COLOR = { "Путь Видящих": "#6fd6ff", "Путь Воина": "#ff7a6a", "Малые Аспекты": "#ffb35a" };
export const PATH_START = 2; // «Житель Мира-Корабля»: 2 Пути на «Следующем» (= 4 Шага)
export const PATH_START_STEPS = 4; // Стартовый бюджет: 4 Шага в Путях Азуриан
export const PATH_STEP_COST = { novice: 1, next: 2, master: 3, lost: 4 };
export const pathStepsUsed = (paths = []) => (Array.isArray(paths) ? paths : []).reduce((sum, p) => sum + (PATH_STEP_COST[p?.grade] || 1), 0);

/** Пути, названные в requiredPath архетипа («Путь Изгоя или Путь Мореплавателя»). */
export const requiredPathKeys = arch => {
  const txt = String(arch?.requiredPath || "").toLowerCase().replace(/ё/g, "е");
  if (!txt || /любой/.test(txt)) return [];
  // Сравнение по основам слов: «Путь Жалящего Скорпиона» ~ «Меантокатх (Жалящие Скорпионы)»,
  // «Путь Изгоя» ~ «Путь Изгоя (Отступника)»; «Путь Воина» — вся группа Путей Воина.
  const stems = str => String(str).toLowerCase().replace(/ё/g, "е").split(/[^а-яa-z]+/)
    .filter(w => w.length > 3 && w !== "путь" && w !== "пути").map(w => w.slice(0, 5));
  const out = new Set();
  for (const alt of txt.split(/\s+или\s+/)) {
    const need = stems(alt);
    if (!need.length) continue;
    for (const [k, p] of Object.entries(AZURIANE_PATHS)) {
      const have = new Set([...stems(p.label), ...stems(p.group || "")]);
      if (need.every(w => have.has(w))) out.add(k);
    }
  }
  return [...out];
};

export const RACE_FACTS = r => [
  r?.size ? ["Размер", `${r.size > 0 ? "+" : ""}${r.size}`] : null,
  r?.bonusPoints != null ? ["Бонус. очки", r.bonusPoints] : null,
  r?.charShift != null ? ["Смещение", r.charShift] : null,
  r?.startCor ? ["Порча", r.startCor] : null,
  r?.fateRoll ? ["Судьба", (v => `${Math.min(...v)}–${Math.max(...v)}`)([...String(r.fateRoll).matchAll(/→\s*(\d+)/g)].map(m => +m[1])), r.fateRoll] : null
].filter(Boolean);
