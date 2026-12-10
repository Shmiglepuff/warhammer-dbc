// module/constants/ship-apothecarion.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Корабельный Апотекарион Астартес — таблицы и каноничные правила
//  DoomBC Core (стр. 485–490) + протокол Примарис / Рубикон Примарис.
// ═══════════════════════════════════════════════════════════════════════════
import { LEGIONS, getLegion, getChapter } from "./legions.mjs";
import { GENE_SEED_ORGANS, PRIMARIS_GENE_ORGANS, GENE_ORGAN_BY_ID, resolveGeneMuts } from "./gene-seed.mjs";

// ── Уровни оборудования Апотекариона (DoomBC Core, стр. 485) ────────────────
export const APOTHECARION_FACILITY_TIERS = Object.freeze({
  none: {
    key: "none", label: "Нет условий", rarity: 0,
    medMod: 0, flMod: 0, beds: 0, vaultCap: 0, hypnoCapsules: false
  },
  apothecarion: {
    key: "apothecarion", label: "Апотекарион", rarity: 2,
    medMod: 30, flMod: 10, beds: 2, vaultCap: 20, hypnoCapsules: false
  },
  astartes: {
    key: "astartes", label: "Апотекарион Астартес", rarity: 3,
    medMod: 50, flMod: 20, beds: 4, vaultCap: 50, hypnoCapsules: true
  },
  biologis: {
    key: "biologis", label: "Лаборатория Биологис", rarity: 4,
    medMod: 70, flMod: 30, beds: 6, vaultCap: 100, hypnoCapsules: true
  }
});

// ── Модификаторы Качества узла (DoomBC Core, стр. 485) ──────────────────────
export const APOTHECARION_QUALITY_MODS = Object.freeze({
  poor:   { key: "poor",   label: "Poor.Q", mod: -10, bedsBonus: -1, vaultMult: 0.5 },
  common: { key: "common", label: "Comm.Q", mod: 0,   bedsBonus: 0,  vaultMult: 1.0 },
  good:   { key: "good",   label: "Good.Q", mod: 10,  bedsBonus: 2,  vaultMult: 1.5 },
  best:   { key: "best",   label: "Best.Q", mod: 20,  bedsBonus: 4,  vaultMult: 2.5 }
});

// ── Форматы хранения в Генном Своде ─────────────────────────────────────────
export const PROGENOID_KINDS = Object.freeze({
  progenoid:   { key: "progenoid",   label: "Зрелый прогеноид",    short: "Прогеноид", icon: "fa-vial" },
  organSet:    { key: "organSet",    label: "Комплект органов",    short: "Комплект",  icon: "fa-boxes-stacked" },
  singleOrgan: { key: "singleOrgan", label: "Отдельный орган",     short: "Орган",     icon: "fa-heart-pulse" }
});

// ── Поколение геносемени ────────────────────────────────────────────────────
export const PROGENOID_GENERATIONS = Object.freeze({
  firstborn: { key: "firstborn", label: "Перворождённый (19 органов)", short: "Перворожд." },
  primaris:  { key: "primaris",  label: "Примарис · Сангримортус (22 органа)", short: "Примарис" }
});

// ── Источник прогеноида → Редкость торговли (DoomBC Core, стр. 488) ─────────
export const PROGENOID_SOURCES = Object.freeze({
  farm:      { key: "farm",      label: "Ферма Геносемени", rarity: 2, priceHint: "Постыдная родословная (R 2)" },
  newborn:   { key: "newborn",   label: "Новорождённый",    rarity: 3, priceHint: "Раптор-Формула (R 3)" },
  legionary: { key: "legionary", label: "Легионер",         rarity: 4, priceHint: "Боевой Брат (R 4, жертва Богам)" },
  officer:   { key: "officer",   label: "Офицер / Ветеран", rarity: 5, priceHint: "Элита ордена/легиона (R 5, высшая жертва)" }
});

// ── Выдержка прогеноида → Качество (DoomBC Core, стр. 488) ──────────────────
export const PROGENOID_MATURITY = Object.freeze({
  "10-15":  { key: "10-15",  label: "10–15 лет (Poor.Q)",  quality: "poor",   qLabel: "Poor.Q", mod: 0 },
  "16-90":  { key: "16-90",  label: "16–90 лет (Comm.Q)",  quality: "common", qLabel: "Comm.Q", mod: 0 },
  "91-300": { key: "91-300", label: "91–300 лет (Good.Q)", quality: "good",   qLabel: "Good.Q", mod: 5 },
  "301+":   { key: "301+",   label: "301+ лет (Best.Q)",   quality: "best",   qLabel: "Best.Q", mod: 10 }
});

// ── Чистота / стабильность образца ──────────────────────────────────────────
export const PROGENOID_PURITY = Object.freeze({
  exemplar: { key: "exemplar", label: "Эталонное",        mod: 10,  tone: "ok",   tainted: false, note: "+10 к тестам; пригодно для Десятины Марса" },
  stable:   { key: "stable",   label: "Стабильное",       mod: 0,   tone: "ok",   tainted: false, note: "Стандартное чистое геносемя" },
  degraded: { key: "degraded", label: "Деградировавшее",  mod: -10, tone: "warn", tainted: false, note: "−10 к имплантации/культивации; риск дефекта органа" },
  tainted:  { key: "tainted",  label: "Осквернённое",     mod: -20, tone: "bad",  tainted: true,  note: "−20 и +1d5 Порчи (кроме Консорциума/очистки в Лаб. Биологис); без еретических методов некультивируемо" }
});

export const PURITY_ORDER = Object.freeze(["exemplar", "stable", "degraded", "tainted"]);

// ── 13 точных хирургических операций имплантации (стр. 485–487 + Примарис) ──
export const IMPLANT_OPERATIONS = Object.freeze([
  {
    id: "op1_core", order: 1, group: "I · Фундамент плоти",
    name: "1–3. Второе Сердце, Оссмодула, Бископея",
    organIds: ["heart2", "ossmodula", "biscopea"],
    ageMin: 10, ageMax: 12, duration: "1 смена (8 ч)",
    medStat: "int", medMod: -30, flMod: 0,
    noAnesthesia: true, canSalvage: true,
    failText: "Аспирант получает Провалы d10 урона в T. Операция БЕЗ наркоза: аспирант дополнительно проходит T−40+5×X и W−30+5×X (X = Успехи операции); при провале — Провалы d10 в T и W (при W=0 — ментальное расстройство)."
  },
  {
    id: "op1p_primaris", order: 1.5, group: "I · Фундамент плоти (Примарис)",
    name: "3а–3в. Витые Жилы, Магнификат, Велизариево Горнило",
    organIds: ["sinewCoils", "magnificat", "belisarianFurnace"],
    primarisOnly: true,
    ageMin: 10, ageMax: 14, duration: "1 смена (8 ч)",
    medStat: "int", medMod: -30, flMod: 0,
    noAnesthesia: false, canSalvage: true,
    failText: "Провал: 1d10 урона в T аспиранту. Устанавливается между Бископеей и Гемастаменом (итог UnS 6 и UnT 6)."
  },
  {
    id: "op2_blood", order: 2, group: "I · Фундамент плоти",
    name: "4–5. Гемастамен и Орган Ларрамана",
    organIds: ["haemastamen", "larraman"],
    ageMin: 12, ageMax: 14, duration: "2 часа",
    medStat: "ag", medMod: -20, flMod: 0,
    noAnesthesia: false, canSalvage: true,
    failText: "Провал: Провалы d5 урона в T."
  },
  {
    id: "op3_catalepsean", order: 3, group: "II · Метаболизм и Разум",
    name: "6. Каталептический Узел",
    organIds: ["catalepsean"],
    ageMin: 14, ageMax: 17, duration: "1 смена (8 ч)",
    medStat: "ag", medMod: -30, flMod: 10,
    noAnesthesia: false, canSalvage: true, unlocksHypno: true,
    failText: "Провал: Провалы d5 урона в I, P и W (отдельно на каждую). За каждые полные 10 урона — перманентно −1 к этой характеристике."
  },
  {
    id: "op4_viscera", order: 4, group: "II · Метаболизм и Разум",
    name: "7–9. Преомнор, Омофагея, Мульти-лёгкое",
    organIds: ["preomnor", "omophagea", "multilung"],
    ageMin: 14, ageMax: 17, duration: "4 часа",
    medStat: "int", medMod: -10, flMod: 10,
    noAnesthesia: false, canSalvage: true,
    failText: "Провал: R Критический Эффект (степень = Провалы) в торс."
  },
  {
    id: "op5_occulobe", order: 5, group: "III · Чувства и Стойкость",
    name: "10. Оккулоб",
    organIds: ["occulobe"],
    ageMin: 14, ageMax: 17, duration: "1 смена (8 ч)",
    medStat: "ag", medMod: -10, flMod: 20,
    noAnesthesia: false, canSalvage: true,
    failText: "Провал: R Критический Эффект (степень = Провалы) в голову."
  },
  {
    id: "op6_lyman", order: 6, group: "III · Чувства и Стойкость",
    name: "11. Ухо Лимана",
    organIds: ["lyman"],
    ageMin: 14, ageMax: 17, duration: "1 смена (8 ч)",
    medStat: "ag", medMod: -10, flMod: 20,
    noAnesthesia: false, canSalvage: true,
    failText: "Провал: R Критический Эффект (Провалы) в голову и глухота на правое ухо (−20 слух до успешной имплантации)."
  },
  {
    id: "op7_susan", order: 7, group: "III · Чувства и Стойкость",
    name: "12. Сус-ан Мембрана",
    organIds: ["susan"],
    ageMin: 15, ageMax: 17, duration: "1 смена (8 ч)",
    medStat: "ag", medMod: -10, flMod: 20,
    noAnesthesia: false, canSalvage: false,
    failText: "Провал: R Критический Эффект (Провалы) в голову; орган уничтожается без шанса спасти его."
  },
  {
    id: "op8_melanochrome", order: 8, group: "III · Чувства и Стойкость",
    name: "13. Меланохром",
    organIds: ["melanochrome"],
    ageMin: 15, ageMax: 17, duration: "1 смена (8 ч)",
    medStat: "int", medMod: -10, flMod: 20,
    noAnesthesia: false, canSalvage: true,
    failText: "Провал: R Критический Эффект (Провалы) в торс."
  },
  {
    id: "op9_filter", order: 9, group: "III · Чувства и Стойкость",
    name: "14–15. Оолитическая Почка и Нейроглотис",
    organIds: ["oolitic", "neuroglottis"],
    ageMin: 15, ageMax: 17, duration: "1 смена (8 ч)",
    medStat: "ag", medMod: -30, flMod: 10,
    noAnesthesia: false, canSalvage: true,
    failText: "Провал: Провалы d5 урона в T."
  },
  {
    id: "op10_mucranoid", order: 10, group: "III · Чувства и Стойкость",
    name: "16. Мукраноид",
    organIds: ["mucranoid"],
    ageMin: 16, ageMax: 17, duration: "1 час",
    medStat: "int", medMod: -10, flMod: 20,
    noAnesthesia: false, canSalvage: true,
    failText: "Провал: без прямой угрозы, требуется обычное время на восстановление."
  },
  {
    id: "op11_betcher", order: 11, group: "III · Чувства и Стойкость",
    name: "17. Железа Бетчера",
    organIds: ["betcher"],
    ageMin: 16, ageMax: 17, duration: "1 час",
    medStat: "int", medMod: -10, flMod: 20,
    noAnesthesia: false, canSalvage: true,
    failText: "Провал: без прямой угрозы, требуется обычное время на восстановление."
  },
  {
    id: "op12_progenoids", order: 12, group: "IV · Вознесение",
    name: "18. Прогеноиды",
    organIds: ["progenoids"],
    ageMin: 16, ageMax: 18, duration: "1 час",
    medStat: "int", medMod: -10, flMod: 20,
    noAnesthesia: false, canSalvage: true,
    failText: "Провал: без прямой угрозы, восстановление. ВАЖНО: должны быть вживлены ДО Чёрного Панциря, иначе начинается смертельное отторжение!"
  },
  {
    id: "op13_carapace", order: 13, group: "IV · Вознесение",
    name: "19. Чёрный Панцирь",
    organIds: ["carapace"],
    ageMin: 17, ageMax: 18, duration: "1 смена (8 ч)",
    medStat: "int", medMod: -20, flMod: 10,
    noAnesthesia: false, canSalvage: true, requiresProgenoids: true,
    failText: "Провал: без прямой угрозы, но 3 недели настоящего постельного режима. Успех: завершает вознесение (откат ступеней продвижения характеристик на 1 шаг назад)."
  }
]);

export const IMPLANT_OP_BY_ID = Object.freeze(
  Object.fromEntries(IMPLANT_OPERATIONS.map(op => [op.id, op]))
);

// ── Гипно-индоктринация (DoomBC Core, стр. 486) ─────────────────────────────
export const HYPNO_TARGETS = Object.freeze([
  { id: "preomnor",     label: "Преомнор (осознанный контроль)" },
  { id: "omophagea",    label: "Омофагея (чтение памяти)" },
  { id: "susan",        label: "Сус-ан Мембрана (анабиоз)" },
  { id: "neuroglottis", label: "Нейроглотис (анализ на вкус)" },
  { id: "betcher",      label: "Железа Бетчера (кислотный плевок)" },
  { id: "carapace",     label: "Чёрный Панцирь (интерфейс ЭФМ)" },
  { id: "lwt",          label: "Legion Weapon Training (владение оружием Легиона)" }
]);

// ── Псевдо-Астартес: имплантация взрослым 19–50 лет (стр. 488) ──────────────
// Эффекты накапливаются с каждой возрастной ступенью!
export const PSEUDO_ASTARTES_BANDS = Object.freeze([
  {
    min: 19, max: 25, mod: -10, unDrop: 1,
    offOrgans: ["progenoids"],
    notes: ["−1 к Unnatural S и Unnatural T", "Прогеноиды никогда не созреют", "Каталептический Узел: до 1 недели без сна"]
  },
  {
    min: 26, max: 30, mod: -15, unDrop: 1,
    offOrgans: ["omophagea", "neuroglottis"],
    notes: ["Ещё −1 к Unnatural S и Unnatural T", "Омофагея и Нейроглотис не работают", "Второе Сердце без ускор. лечения; Почка без иммунитетов к болезням/слабым ядам"]
  },
  {
    min: 31, max: 35, mod: -20, unDrop: 1,
    offOrgans: ["melanochrome", "mucranoid"],
    notes: ["Ещё −1 к Unnatural S и Unnatural T", "Меланохром и Мукраноид не работают", "Оссмодула без увеличения Размера вне брони; Сус-ан на W+0; Мульти-лёгкое без дыхания водой"]
  },
  {
    min: 36, max: 40, mod: -25, unDrop: 1,
    offOrgans: ["susan"],
    notes: ["Ещё −1 к Unnatural S и Unnatural T", "Сус-ан Мембрана не работает", "Железа Бетчера без плевка; Каталептический Узел: 5 ч сна и нельзя без сна"]
  },
  {
    min: 41, max: 50, mod: -30, unDrop: 0,
    offOrgans: ["betcher"],
    noCarapaceNimble: true,
    notes: ["Чёрный Панцирь не сохраняет Nimble (сохраняет связь ЭФМ/сенсоры)", "Железа Бетчера не работает", "Орган Ларрамана работает через T−20 вместо T+0"]
  }
]);

// ── Протоколы Вознесения (привязаны к тумблерам в настройках DBC) ───────────
export const ASCENSION_PROTOCOLS = Object.freeze({
  classic: {
    key: "classic", label: "Классический (Кодекс)", settingKey: null,
    duration: "6–8 лет (ЖВ: 2 года)", fastSingleTest: false, primaris: false,
    medMod: 0, flMod: 0, corruptionGain: 0, dpGain: 0,
    desc: "Поэтапная имплантация 19 органов по канону DoomBC Core (стр. 485–487)."
  },
  primaris: {
    key: "primaris", label: "Примарис (22 органа)", settingKey: "shipApothecarionPrimaris",
    duration: "6–8 лет + матрица Коула", fastSingleTest: false, primaris: true,
    medMod: 0, flMod: 0, corruptionGain: 0, dpGain: 0,
    desc: "Классический цикл + вставка Витых Жил, Магнификата и Велизариева Горнила между Бископеей и Гемастаменом (UnS 6 / UnT 6)."
  },
  raptor: {
    key: "raptor", label: "Раптор-Формула («Колыбель Новорождённых»)", settingKey: "shipApothecarionRaptorPseudo",
    duration: "2 месяца", fastSingleTest: true, primaris: false,
    medMod: -40, flMod: -10, rejectionChance: 30,
    statPenalties: { int: -5, fel: -5, wp: -10 }, corruptionGain: 0, dpGain: 0,
    desc: "Стр. 488: единый тест Medicae(I)−40 + FL(AI)−10. Провал убивает; при успехе 30% шанс отторжения (0% у ЖВ). Перманентно −5 I, −5 F, −10 W, стигма «Новорождённый»."
  },
  pseudo: {
    key: "pseudo", label: "Псевдо-Астартес (взрослый 19–50 лет)", settingKey: "shipApothecarionRaptorPseudo",
    duration: "от 1 года", fastSingleTest: false, primaris: false, isPseudo: true,
    medMod: 0, flMod: 0, corruptionGain: 0, dpGain: 0,
    desc: "Стр. 488: для взрослых мужчин 19–50 лет; требует Mastery (Medicae) и Mastery (FL: Astartes Implants). Накапливающиеся возрастные штрафы и ослабление органов."
  },
  chimeric: {
    key: "chimeric", label: "Химерная спайка (2 линии геносемени)", settingKey: "shipApothecarionHeresy",
    duration: "4–6 лет", fastSingleTest: false, primaris: false, chimeric: true,
    medMod: -15, flMod: -10, corruptionGain: 5, dpGain: 1,
    desc: "Запретное скрещивание геносемени двух легионов (напр. IV + VII): требует Лабораторию Биологис или Консорциум; +5 Порчи кандидату, +1 DP кораблю."
  },
  hereticVat: {
    key: "hereticVat", label: "Еретические био-чаны (ускоренный синтез)", settingKey: "shipApothecarionHeresy",
    duration: "1 месяц", fastSingleTest: true, primaris: false,
    medMod: -30, flMod: -20, rejectionChance: 40,
    statPenalties: { wp: -5, fel: -5 }, corruptionGain: 15, dpGain: 3,
    desc: "Стр. 488 («Щепотка ереси»): обход возрастных ограничений и работа с осквернённым/мутировавшим семенем за 1 месяц ценой +15 Порчи выпускнику и +3 DP кораблю."
  }
});

// ── Машинные правила создания для легионов и орденов (из legions.mjs) ───────
const LEGION_RULES = Object.freeze({
  IV: {
    rejectionChance: 0, implantBonus: 20, ageMin: 10, ageMax: 18,
    years: 2, allowOnePhysMut: true,
    notes: "IV Железные Воины: 0% отторжения (включая Раптор-Формулу), +20 на все тесты имплантации, окно возраста 10–18 лет (полный цикл 2 года), допускается 1 физическая мутация."
  },
  VI: {
    ageMaxBonus: 5, requiresCanisHelix: true,
    notes: "VI Космические Волки: перед Операцией 1 обязательна инъекция Канис Хеликс (иначе смерть от отторжения); +5 лет к верхнему возрасту имплантации всех органов."
  },
  IX: {
    sarcophagusYears: 2, allowNearHuman: true,
    notes: "IX Кровавые Ангелы: после Операции 1 — 2 года в Инсангвинационном Саркофаге с ежемесячным переливанием крови Сангвиния; совместимы с «почти-людьми» миров смерти."
  },
  XV: {
    psykerLine: true,
    notes: "XV Тысяча Сынов: Каталептический Узел пробуждает Вирд (связанный псайкер) и Талант Psy Rating."
  },
  GK: {
    psykerLine: true,
    notes: "Серые Рыцари: принимаются только проверенные кандидаты-псайкеры высокой чистоты."
  }
});

const CHAPTER_RULES = Object.freeze({
  consortium: {
    geneseedAdvantage: true, taintedNoPenalty: true,
    notes: "Консорциум (Прародители): Преимущество на работу с Геносеменем; выращивание органов из мутировавших/осквернённых прогеноидов без штрафа."
  },
  invaders: {
    allowNearHuman: true,
    notes: "Захватчики: прогеноиды совместимы с «почти-людьми» экстремальных миров смерти."
  },
  destroyers: {
    rejectionChance: 50,
    notes: "Уничтожители: 50% шанс генетической несовместимости прогеноидов."
  }
});

/** Полный список линий геносемени (19 легионов + 98 орденов/варбанд + неизвестное). */
export function allGeneseedLineages() {
  const list = [
    { key: "unknown", legionId: "", chapterId: "", label: "Неизвестное / Утраченный род", isLegion: true }
  ];
  for (const leg of LEGIONS) {
    list.push({
      key: leg.id, legionId: leg.id, chapterId: "",
      label: `${leg.num} — ${leg.name}`,
      isLegion: true
    });
    for (const ch of (leg.chapters || [])) {
      list.push({
        key: `${leg.id}:${ch.id}`, legionId: leg.id, chapterId: ch.id,
        label: `   ↳ ${ch.name} (${leg.num})`,
        shortLabel: `${ch.name} (${leg.num})`,
        isLegion: false
      });
    }
  }
  return list;
}

/** Разбирает ключ линии вида "IV" или "VII:blacktemplars" → { legion, chapter, label, muts, rules }. */
export function getLineageMeta(lineageKey = "") {
  const raw = String(lineageKey || "").trim();
  if (!raw || raw === "unknown") {
    return {
      key: "unknown", legionId: "", chapterId: "",
      legion: null, chapter: null,
      label: "Неизвестное / Утраченный род",
      muts: { off: [], val: {}, init: 0, wounds: 0, tests: [], traits: [] },
      rules: getLegionCreationRules("", "")
    };
  }
  const [legId, chId = ""] = raw.split(":");
  const legion = getLegion(legId);
  const chapter = (legion && chId) ? getChapter(legId, chId) : null;
  const label = chapter
    ? `${chapter.name} (${legion.num} ${legion.name})`
    : legion ? `${legion.num} ${legion.name}` : raw;
  const muts = legion ? resolveGeneMuts(legion, chapter) : { off: [], val: {}, init: 0, wounds: 0, tests: [], traits: [] };
  const rules = getLegionCreationRules(legion?.id || "", chapter?.id || "");
  return { key: raw, legionId: legion?.id || "", chapterId: chapter?.id || "", legion, chapter, label, muts, rules };
}

/** Сводные правила создания Астартес для выбранного легиона/ордена. */
export function getLegionCreationRules(legionId = "", chapterId = "") {
  const L = LEGION_RULES[legionId] || {};
  const C = CHAPTER_RULES[chapterId] || {};
  return {
    rejectionChance: C.rejectionChance ?? L.rejectionChance ?? 30,
    implantBonus:    (L.implantBonus || 0) + (C.implantBonus || 0),
    ageMin:          C.ageMin ?? L.ageMin ?? null,
    ageMax:          C.ageMax ?? L.ageMax ?? null,
    ageMaxBonus:     (L.ageMaxBonus || 0) + (C.ageMaxBonus || 0),
    years:           C.years ?? L.years ?? 7,
    allowOnePhysMut: !!(L.allowOnePhysMut || C.allowOnePhysMut),
    allowNearHuman:  !!(L.allowNearHuman || C.allowNearHuman),
    requiresCanisHelix: !!(L.requiresCanisHelix || C.requiresCanisHelix),
    sarcophagusYears: C.sarcophagusYears ?? L.sarcophagusYears ?? 0,
    psykerLine:      !!(L.psykerLine || C.psykerLine),
    geneseedAdvantage: !!(L.geneseedAdvantage || C.geneseedAdvantage),
    taintedNoPenalty:  !!(L.taintedNoPenalty || C.taintedNoPenalty),
    notes: [L.notes, C.notes].filter(Boolean).join(" ")
  };
}

/**
 * Штраф возраста для конкретной операции (стр. 485):
 * −5 за каждый год вне идеального окна (с учётом правил ЖВ 10–18 и Волков +5).
 */
export function calcAgePenalty(age, op, rules = {}) {
  const a = Number(age);
  if (!Number.isFinite(a) || !op) return 0;
  const min = rules.ageMin ?? op.ageMin ?? 10;
  const max = (rules.ageMax ?? op.ageMax ?? 18) + (rules.ageMaxBonus || 0);
  if (a < min) return -(min - a) * 5;
  if (a > max) return -(a - max) * 5;
  return 0;
}

/**
 * Кумулятивные штрафы Псевдо-Астартес для взрослого возраста 19–50 лет (стр. 488).
 */
export function calcPseudoAstartesSummary(age) {
  const a = Math.max(19, Math.min(50, Number(age) || 19));
  let mod = 0;
  let unDrop = 0;
  const offOrgans = new Set();
  const notes = [];
  let noCarapaceNimble = false;
  for (const band of PSEUDO_ASTARTES_BANDS) {
    if (a >= band.min) {
      mod = band.mod; // в таблице для ступени указан конкретный штраф (−10/−15/−20/−25/−30)
      unDrop += band.unDrop;
      for (const o of (band.offOrgans || [])) offOrgans.add(o);
      for (const n of (band.notes || [])) notes.push(n);
      if (band.noCarapaceNimble) noCarapaceNimble = true;
    }
  }
  return {
    age: a, mod, unDrop,
    offOrgans: [...offOrgans],
    noCarapaceNimble,
    notes
  };
}

/** Список операций для выбранного протокола. */
export function getOperationsForProtocol(protocolKey = "classic") {
  const proto = ASCENSION_PROTOCOLS[protocolKey] || ASCENSION_PROTOCOLS.classic;
  if (proto.fastSingleTest) return [];
  return IMPLANT_OPERATIONS.filter(op => !op.primarisOnly || proto.primaris);
}

/**
 * Суммарные модификаторы операции имплантации:
 *  • условия (Апотекарион +30/+10, Апотекарион Астартес +50/+20, Биологис +70/+30)
 *  • качество узла (−10 / +0 / +10 / +20)
 *  • чистота образца (+10 / +0 / −10 / −20; Консорциум игнорирует штраф осквернения)
 *  • выдержка (Good.Q +5 / Best.Q +10)
 *  • бонус легиона (ЖВ +20)
 *  • возрастной штраф (или штраф Псевдо-Астартес)
 *  • протокол (Химера / Раптор / Еретические чаны)
 */
export function calcOperationModifiers({
  op = null,
  protocolKey = "classic",
  age = 12,
  facility = APOTHECARION_FACILITY_TIERS.astartes,
  qualityMod = 0,
  purityKey = "stable",
  maturityKey = "16-90",
  lineageRules = {},
  assistants = 0,
  chiefBonus = 0,
  customMod = 0,
  taintedAllowedNoPenalty = false
} = {}) {
  const proto = ASCENSION_PROTOCOLS[protocolKey] || ASCENSION_PROTOCOLS.classic;
  const pur = PROGENOID_PURITY[purityKey] || PROGENOID_PURITY.stable;
  const mat = PROGENOID_MATURITY[maturityKey] || PROGENOID_MATURITY["16-90"];
  const ignoreTaint = !!(lineageRules.taintedNoPenalty || taintedAllowedNoPenalty);
  const purityMod = (pur.tainted && ignoreTaint) ? 0 : (pur.mod || 0);
  const assistBonus = Math.max(0, Math.min(4, Number(assistants) || 0)) * 5;
  const ageMod = proto.isPseudo
    ? calcPseudoAstartesSummary(age).mod
    : (proto.key === "hereticVat" ? 0 : calcAgePenalty(age, op, lineageRules));
  const legionBonus = Number(lineageRules.implantBonus) || 0;
  const opMed = op ? (op.medMod || 0) : (proto.medMod || 0);
  const opFl  = op ? (op.flMod || 0) : (proto.flMod || 0);
  const protoExtraMed = op ? (proto.medMod || 0) : 0;
  const protoExtraFl  = op ? (proto.flMod || 0) : 0;

  const medTotalMod = (facility?.medMod || 0) + (Number(qualityMod) || 0) + purityMod + (mat.mod || 0)
    + legionBonus + ageMod + opMed + protoExtraMed + assistBonus + (Number(chiefBonus) || 0) + (Number(customMod) || 0);
  const flTotalMod = (facility?.flMod || 0) + (Number(qualityMod) || 0) + purityMod + (mat.mod || 0)
    + legionBonus + ageMod + opFl + protoExtraFl + (Number(customMod) || 0);

  return {
    medTotalMod,
    flTotalMod,
    breakdown: {
      facilityMed: facility?.medMod || 0,
      facilityFl: facility?.flMod || 0,
      qualityMod: Number(qualityMod) || 0,
      purityMod,
      maturityMod: mat.mod || 0,
      legionBonus,
      ageMod,
      opMed: opMed + protoExtraMed,
      opFl: opFl + protoExtraFl,
      assistBonus,
      chiefBonus: Number(chiefBonus) || 0,
      customMod: Number(customMod) || 0
    }
  };
}

/** Расчёт торговой редкости и качества прогеноида по таблице стр. 488. */
export function getProgenoidTradeStats(sourceKey = "legionary", maturityKey = "16-90", generation = "firstborn") {
  const src = PROGENOID_SOURCES[sourceKey] || PROGENOID_SOURCES.legionary;
  const mat = PROGENOID_MATURITY[maturityKey] || PROGENOID_MATURITY["16-90"];
  const rarity = Math.min(5, src.rarity + (generation === "primaris" ? 1 : 0));
  return {
    rarity,
    quality: mat.quality,
    qualityLabel: mat.qLabel,
    sourceLabel: src.label,
    maturityLabel: mat.label
  };
}

export { GENE_SEED_ORGANS, PRIMARIS_GENE_ORGANS, GENE_ORGAN_BY_ID };
