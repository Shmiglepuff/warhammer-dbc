// module/constants/poison-alchemy-rules.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Чистые константы и резолверы L1 для Ядов, Алхимии Друкхари и Интоксикации.
//  Импортирует ТОЛЬКО из module/constants/* (без combat/helpers/sheets/apps).
// ════════════════════════════════════════════════════════════════════════════

import { DRUG_QUALITY } from "./items.mjs";

/**
 * Нормализация названия препарата/яда для поиска в справочнике.
 * Убирает кавычки, скобки, лишние пробелы и приводит к нижнему регистру.
 */
export function normalizeChemKey(raw) {
  return String(raw ?? "")
    .replace(/[«»"'`’‘]/g, "")
    .replace(/[–—−]/g, "-")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Извлекает все поисковые ключи из двуязычного имени «EN / RU».
 */
function chemLookupKeys(name) {
  const full = normalizeChemKey(name);
  if (!full) return [];
  const out = [full];
  for (const part of String(name ?? "").split("/")) {
    const k = normalizeChemKey(part);
    if (k && !out.includes(k)) out.push(k);
  }
  return out;
}

const _DUR_UNIT_ROUND_RE = /(?:раунд[а-яё]*|ходов|хода|ход(?:$|[^а-яёa-z])|rounds?|turns?)/i;
const _DUR_UNIT_HOUR_RE = /(?:час[а-яё]*|hours?|(?:^|[^а-яёa-z])ч\.?(?:$|[^а-яёa-z]))/i;
const _DUR_UNIT_DAY_RE = /(?:суток|сутк[а-яё]*|дней|дня|день|days?|недел[а-яё]*|weeks?|месяц[а-яё]*|months?|лет(?:$|[^а-яёa-z])|год[а-яё]*|years?|сцен[а-яё]*|scenes?)/i;
const _DUR_UNIT_MIN_RE = /(?:минут[а-яё]*|мин\.?(?:$|[^а-яёa-z])|minutes?|mins?(?:$|[^а-яёa-z]))/i;
const _DUR_EFF_NUM_UNIT_RE = /(?:\d|d\d|\.b)\s*(раунд[а-яё]*|ходов|хода|ход(?:$|[^а-яёa-z])|rounds?|turns?|час[а-яё]*|hours?|ч\.(?:$|[^а-яёa-z])|суток|сутк[а-яё]*|дней|дня|день|days?|недел[а-яё]*|weeks?|месяц[а-яё]*|months?|сцен[а-яё]*|scenes?|минут[а-яё]*|мин\.?(?:$|[^а-яёa-z])|minutes?|mins?(?:$|[^а-яёa-z]))/i;

function _classifyDurationUnit(text) {
  const s = String(text ?? "").trim();
  if (!s) return "";
  if (_DUR_UNIT_ROUND_RE.test(s)) return "round";
  if (_DUR_UNIT_HOUR_RE.test(s)) return "hour";
  if (_DUR_UNIT_DAY_RE.test(s)) return "day";
  if (_DUR_UNIT_MIN_RE.test(s)) return "min";
  return "";
}

/**
 * Извлекает бросаемую формулу длительности в боевых раундах из поля `duration`
 * (и при отсутствии единиц в `duration` — из текста эффекта `effectText`):
 *  • Раунды/Ходы («1d5 Раундов», «1d5+T.b», «2*Per.b») → формула как есть.
 *  • Часы / Дни / Сутки / Сцены («3 часа», «T.b+2» + «суток», «2d5» + «часов») → «» (не тикаются по раундам).
 *  • Явные минуты («10 минут» → «120» раундов при целом числе N×12; бросковые минуты → «»).
 *  • Нарративные строки («До снятия яда», «см. эффект») → «».
 */
export function extractDurationFormula(rawDuration, effectText = "") {
  const s = String(rawDuration ?? "").trim();
  if (!s) return "";
  const cleaned = s.replace(/[–—−]/g, "-").replace(/×/g, "*");
  // Начинается с формулы кубов/характеристик/числа, после чего могут идти рус./англ. единицы
  const m = cleaned.match(
    /^((?:\d+\s*[*/+-]\s*)?(?:\d*d\d+|(?:Int|Inf|Cor|Per|Fel|WS|BS|Ag|WP|S|T|A|I|P|W|F)\.b|\d+)(?:\s*[+-/*]\s*(?:\d*d\d+|(?:Int|Inf|Cor|Per|Fel|WS|BS|Ag|WP|S|T|A|I|P|W|F)\.b|\d+))*)/i
  );
  if (!m) return "";
  const formula = m[1].replace(/\s+/g, "");
  const tail = cleaned.slice(m[0].length).trim();

  let unit = _classifyDurationUnit(tail);
  if (!unit && effectText) {
    const effLead = String(effectText).trim().slice(0, 100);
    const numUnitMatch = effLead.match(_DUR_EFF_NUM_UNIT_RE);
    if (numUnitMatch) {
      unit = _classifyDurationUnit(numUnitMatch[1]);
    } else {
      unit = _classifyDurationUnit(effLead.split(/[.;\n]/)[0]);
    }
  }

  if (unit === "hour" || unit === "day") return "";
  if (unit === "min") {
    return /^\d+$/.test(formula) ? String(Number(formula) * 12) : "";
  }
  return formula;
}

/**
 * Превращает все кости d10 в d5 для активного Контртокса (Countertox).
 * Не затрагивает d100 и прочие грани.
 */
export function downgradeDiceForCountertox(formula) {
  return String(formula ?? "").replace(/(\d*)d10(?![0-9])/gi, "$1d5");
}

/**
 * Справочник всех 40+ канонических ядов системы (Core, Aeldari, Drukhari, Death Cult, Cold Trade).
 * Ключ — нормализованное основное (EN или RU) имя; резолвер индексирует все алиасы.
 */
const _RAW_POISON_SPECS = [
  // ── Яды Друкхари (drukhari-bio.mjs) ──
  {
    aliases: ["Металлотоксин", "Metallotoxin"],
    vectors: ["gas"], testChar: "t", testMod: 0,
    damageFormula: "", damageType: "chemical",
    ignoresArmorSealed: true, ignoresResistanceTalents: true,
    note: "Газ Corrosive (2) по броне (пробивает респираторы/противогазы, не вредит органике). По технике Corrosive (4); по Machine — урон Corrosive."
  },
  {
    aliases: ["Токсин Нихтовермида", "Nichtovermid Toxin"],
    vectors: ["wound", "injection", "contact"], testChar: "t", testMod: -60,
    grantsCondition: "blinded", grantsConditionLevel: 2, duration: "3",
    ignoresResistanceTalents: true, detoxRollThreshold: 9,
    note: "Тест T−60: за 2 раунда потеря Natural Armour, T.b и зрения; 3-й раунд кокон (2 AP, T.b×5 ран); Детокс 1d10 (1–9 не выводит)."
  },

  // ── Яды Культов Смерти (death-cult.mjs) ──
  {
    aliases: ["Mute-Venom", "Некротик Тишины"],
    vectors: ["wound", "injection"], testChar: "t", testMod: -10,
    grantsCondition: "poisoned", grantsConditionLevel: 1, duration: "1d5",
    note: "На 1d5 Раундов цель не может кричать, отдавать Команды и читать вербальные психосилы; −10 Athletics и Dodge."
  },
  {
    aliases: ["Sanguine Bloom", "Алый Цвет"],
    vectors: ["wound", "injection"], testChar: "t", testMod: -10,
    grantsCondition: "bleeding", grantsConditionLevel: 1, bleedingUpgradeHaemorrhaging: 2,
    note: "Накладывает Кровотечение (если уже кровоточит — сразу +2 уровня Обескровливания); Medicae −20 до снятия яда."
  },

  // ── Базовые Яды Корбука (chemistry-library.mjs) ──
  {
    aliases: ["Choking Gas", "Душащий Газ"],
    vectors: ["gas_contact"], testChar: "t", testMod: 0,
    damageFormula: "1d10", damageType: "chemical",
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    note: "Toxic (1–3 по качеству): при провале 1d10 непоглощаемого C урона."
  },
  {
    aliases: ["Deadly Poison", "Смертельная Отрава"],
    vectors: ["food"], testChar: "t", testMod: -10,
    damageFormula: "1d10", damageType: "chemical", hitLocation: "Торс",
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    note: "1d10 непоглощаемого урона в торс; повторять тест каждую минуту, пока не умрёт или не пройдёт."
  },
  {
    aliases: ["Deadly Venom", "Смертельный Яд"],
    vectors: ["wound", "injection"], testChar: "t", testMod: 0,
    damageFormula: "1d10", damageType: "chemical",
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    note: "Toxic (0–3 по качеству): при провале 1d10 непоглощаемого C урона."
  },
  {
    aliases: ["Tear Gas", "Слезоточивый Газ"],
    vectors: ["contact", "gas_eye"], testChar: "t", testMod: -10,
    grantsCondition: "blinded", grantsConditionLevel: 1, duration: "1d5",
    statMods: { ws: -30, bs: -30 },
    note: "Кожа: зуд и штрафы. Глаза: Ослеплён и −30 WS/BS (Blind Fighting нивелирует)."
  },
  {
    aliases: ["Deadlock", "Тупик"],
    vectors: ["wound", "injection"], testChar: "t", testMod: -10,
    charDamageStat: "ag", charDamageFormula: "1d10",
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    note: "1d10 урона в A и торпор; за каждый Провал — нарастающее замедление."
  },
  {
    aliases: ["Hallucinogen", "Галлюциноген"],
    vectors: ["wound", "injection", "gas_contact"], testChar: "t", testMod: 0,
    grantsCondition: "hallucinogenic", grantsConditionLevel: 1, duration: "1d10",
    note: "Hallucinogenic (1–3 по качеству): галлюцинации."
  },
  {
    aliases: ["Midnighter", "Полуночник"],
    vectors: ["gas_contact"], testChar: "t", testMod: 10,
    grantsFatigue: 1, fatigueOddDof: true,
    note: "+1 Усталость на каждый нечётный Провал (1, 3, 5, 7…)."
  },
  {
    aliases: ["Thorn", "Шип"],
    vectors: ["gas_contact"], testChar: "t", testMod: -10,
    charDamageStat: "s", charDamageFormula: "1d10", extraCharDamageStats: ["ws", "bs", "s"],
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    note: "1d10 урона в WS, BS и S за каждый Провал."
  },
  {
    aliases: ["Tranq", "Транк"],
    vectors: ["injection"], testChar: "t", testMod: 0,
    grantsCondition: "unconscious", grantsConditionLevel: 1, duration: "60",
    note: "Без сознания 1 час (обычные стимуляторы не пробуждают)."
  },
  {
    aliases: ["Untangler", "Распутыватель"],
    vectors: ["injection"], testChar: "t", testMod: -20,
    grantsCondition: "poisoned", grantsConditionLevel: 1, duration: "1d5",
    note: "Не может лгать; Deceive со штрафом −60; напор даёт допрашивающему +30."
  },
  {
    aliases: ["Escape", "Побег"],
    vectors: ["food"], testChar: "t", testMod: -40,
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    note: "Крайне доверчив; Deceive против жертвы авто-успех."
  },
  {
    aliases: ["Childbless", "Детское Благословение"],
    vectors: ["food"], testChar: "t", testMod: -40,
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    note: "Крайне доверчив; Deceive против жертвы авто-успех (кроме абсурдной лжи)."
  },
  {
    aliases: ["Mercurio", "Меркурий"],
    vectors: ["injection"], testChar: "t", testMod: -70,
    grantsCondition: "unconscious", grantsConditionLevel: 1, duration: "60",
    note: "В конце Хода засыпает на 1 час; накапливающийся штраф −5 на повторный тест."
  },
  {
    aliases: ["Mindwipe", "Разумочист"],
    vectors: ["injection"], testChar: "wp", testMod: 0,
    grantsCondition: "stupor", grantsConditionLevel: 1,
    note: "Ступор; теряет воспоминания последней сцены/минуты и формирует ложную версию."
  },
  {
    aliases: ["Rattle", "Трещотка"],
    vectors: ["wound", "injection"], testChar: "t", testMod: -10,
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    note: "Не может использовать Ментальные действия (Провалы ходов)."
  },
  {
    aliases: ["Throne", "Трон"],
    vectors: ["contact"], testChar: "t", testMod: -10,
    damageFormula: "1d10", damageType: "chemical", hitLocation: "Торс",
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    note: "1d10 непоглощаемого C урона в торс; повторять каждую минуту до успеха или смерти."
  },
  {
    aliases: ["Agent Delta", "Агент Дельта"],
    vectors: ["injection"], testChar: "wp", testMod: 0,
    grantsCondition: "poisoned", grantsConditionLevel: 1, duration: "15",
    note: "Жертва получает Обет; провал — выполняет, успех — нет; не помнит. Разлагается за 15 минут."
  },
  {
    aliases: ["Agent Sigma", "Агент Сигма"],
    vectors: ["gas_contact"], testChar: "wp", testMod: 0,
    grantsCondition: "hallucinogenic", grantsConditionLevel: 1,
    note: "Hallucinogenic (2) с фильтром Мир Грёз; активируется психосилой."
  },
  {
    aliases: ["Gate", "Врата"],
    vectors: ["wound", "injection"], testChar: "t", testMod: -20,
    grantsCondition: "hallucinogenic", grantsConditionLevel: 1, duration: "2d10",
    note: "2d10 Раундов галлюцинации демонов в Истинной форме; псайкер реально призывает демонов."
  },
  {
    aliases: ["Mindmend", "Разумочин"],
    vectors: ["injection"], testChar: "wp", testMod: 0,
    grantsCondition: "unconscious", grantsConditionLevel: 1, duration: "30",
    note: "Засыпает; через 30 минут стирает/изменяет воспоминания (телепатия)."
  },
  {
    aliases: ["Morpeus", "Морфей", "Morpheus"],
    vectors: ["injection"], testChar: "t", testMod: 0,
    grantsCondition: "unconscious", grantsConditionLevel: 1, duration: "1d5+1",
    note: "Через 1d5+1 Раундов жертва засыпает на 1d10 часов (обычные стимуляторы не пробуждают; урон пробуждает)."
  },
  {
    aliases: ["Pale Tongue", "Бледный Язык"],
    vectors: ["food"], testChar: "t", testMod: -10,
    grantsFatigue: 1, grantsCondition: "poisoned", grantsConditionLevel: 1,
    note: "Провалы дней не снимает Усталость отдыхом; каждый час тест T+0 или +1 Усталость; смерть при 2×T.b Усталости."
  },
  {
    aliases: ["Red Drop", "Красная Капля"],
    vectors: ["injection"], testChar: "t", testMod: -10,
    grantsCondition: "frenzied", grantsConditionLevel: 1, duration: "1d5",
    note: "Ярость (выйти нельзя 1d5 Раундов за каждый Провал); атакует всё живое вокруг."
  },
  {
    aliases: ["Thrall Brand", "Рабская Метка"],
    vectors: ["wound", "injection"], testChar: "t", testMod: -20,
    grantsCondition: "poisoned", grantsConditionLevel: 1, duration: "1d10",
    note: "Автопровал встречных тестов против психосил, чародейских даров и демонической одержимости."
  },
  {
    aliases: ["Whiteblood", "Белокровка"],
    vectors: ["injection"], testChar: "t", testMod: -20,
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    note: "Провалы Ходов перебрасывает успешные тесты Страха/Подавления/Запугивания (Страх 4)."
  },
  {
    aliases: ["Discharge", "Разрядка"],
    vectors: ["wound", "injection", "contact"], testChar: "t", testMod: -30,
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    note: "Псайкер: провал T−30 → манифестирует мощнейшую атакующую психосилу в Усиленном режиме по ближайшей цели."
  },
  {
    aliases: ["Lhamean Kiss", "Ламийский Поцелуй"],
    vectors: ["injection"], testChar: "t", testMod: -30,
    damageFormula: "1d5+1", damageType: "chemical", hitLocation: "Голова",
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    statMods: { ws: -30, bs: -30, s: -30, t: -30, ag: -30, int: -30, per: -30, wp: -30, fel: -30 },
    detoxRollThreshold: 8,
    note: "−30 на все тесты, только полудействие, 1d5+1 непогл. C урона в голову/Раунд; Детокс 1d8 не выводит."
  },
  {
    aliases: ["Mjod", "Мёд"],
    vectors: ["food"], testChar: "t", testMod: 0,
    damageFormula: "1d10", damageType: "chemical", hitLocation: "Торс",
    grantsCondition: "poisoned", grantsConditionLevel: 1, astartesSafe: true,
    note: "Космодесант: 1d5 ч Resistance (Poisons) + алкоголь; для прочих — Best.Q Смертельная Отрава."
  },
  {
    aliases: ["Shaimesh Wine", "Вино Шаимеша"],
    vectors: ["food"], testChar: "t", testMod: -10,
    damageFormula: "1d10", damageType: "chemical", hitLocation: "Голова",
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    note: "1d10 непогл. C урона в голову каждый Ход до 3 успехов или смерти; нейрологик не засекает."
  },
  {
    aliases: ["Sweet Milk", "Сладкое Молоко"],
    vectors: ["food", "wound", "contact"], testChar: "wp", testMod: -40,
    grantsCondition: "stupor", grantsConditionLevel: 1,
    note: "Ступор; видения сбываются; повтор в конце каждого Хода, иначе депрессия на 1 час (−10 на все кроме T)."
  },
  {
    aliases: ["TP-III", "ТП-III"],
    vectors: ["gas_contact", "contact"], testChar: "t", testMod: -10,
    damageFormula: "1d5", damageType: "chemical",
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    ignoresArmorSealed: true,
    note: "Контакт: Corrosive (1) по всей броне, 1d5 непогл. C/Ход; разъедает фильтры. Газ: Toxic (4)."
  },
  {
    aliases: ["Genophage", "Генофаг"],
    vectors: ["wound", "injection", "contact"], testChar: "t", testMod: 0,
    damageFormula: "1d10", damageType: "chemical",
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    detoxRollThreshold: 14,
    note: "Настроенная жертва умирает в конце след. Хода (без теста); Детокс 1d10 (1–14 не выводит). Против остальных — Best.Q Смертельный Яд."
  },

  // ── Яды Аэльдари (chemistry-library.mjs) ──
  {
    aliases: ["Suinsaim", "Воющая Кобра"],
    vectors: ["gas", "gas_contact", "wound"], testChar: "t", testMod: -10,
    charDamageStat: "t", charDamageFormula: "1d5", extraCharDamageStats: ["s", "t"],
    grantsCondition: "poisoned", grantsConditionLevel: 1, duration: "5",
    note: "5 раундов: не-настроенные — T+0 (1d5 S/T), T−10 (Провалы непогл. R), потеря Unnatural T и Resistance; разъедает фильтр."
  },
  {
    aliases: ["Crystal Poison", "Кристаллический Яд"],
    vectors: ["contact"], testChar: "t", testMod: -30,
    charDamageStat: "t", charDamageFormula: "1d10", extraCharDamageStats: ["s", "t"],
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    note: "Кристаллизация поражённой части: 1d10+бPR урона в S и T; голова — Ослепление и Оглушение."
  },
  {
    aliases: ["Knightsbane", "Погибель Рыцарей"],
    vectors: ["wound"], testChar: "t", testMod: -20,
    damageFormula: "1d10+1", damageType: "chemical", hitLocation: "Торс",
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    ignoresResistanceTalents: true,
    note: "Игнорирует Snake Eater, Resistance (Poison) и органы Астартес; Провалы Ходов по 1d10+1 непогл. C(Tx) в торс."
  },

  // ── Холодная Торговля (cold-trade-catalog.mjs) & Общий Токсин ──
  {
    aliases: ["Дистиллят Стеклянный Язык", "Стеклянный Язык", "Truth Distillate"],
    vectors: ["food"], testChar: "t", testMod: -10,
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    note: "1 сцена: −20 Deceive и −10 W против выведывания и допроса; со стиммом — тест T−10 или кома."
  },
  {
    aliases: ["Toxic", "Токсин", "Generic Poison", "Яд"],
    vectors: ["wound", "injection"], testChar: "t", testMod: 0,
    damageFormula: "1d10", damageType: "chemical",
    grantsCondition: "poisoned", grantsConditionLevel: 1,
    note: "Стандартный токсин: при провале теста T — 1d10 непоглощаемого C урона."
  }
];

/**
 * Словарь спецификаций ядов, проиндексированный по всем нормализованным EN/RU ключам.
 */
export const POISON_SPECS = Object.freeze(
  _RAW_POISON_SPECS.reduce((acc, spec) => {
    const frozen = Object.freeze({ ...spec });
    for (const alias of spec.aliases) {
      const k = normalizeChemKey(alias);
      if (k) acc[k] = frozen;
    }
    if (spec.aliases.length >= 2) {
      acc[normalizeChemKey(`${spec.aliases[0]} / ${spec.aliases[1]}`)] = frozen;
      acc[normalizeChemKey(`${spec.aliases[1]} / ${spec.aliases[0]}`)] = frozen;
    }
    return acc;
  }, {})
);

/**
 * Найти спецификацию яда из `POISON_SPECS` по имени предмета.
 */
export function findPoisonSpec(name) {
  for (const key of chemLookupKeys(name)) {
    if (POISON_SPECS[key]) return POISON_SPECS[key];
  }
  return null;
}

/**
 * Разрешить полный нормализованный профиль яда для любого `drug`-предмета категории `poison`.
 * Читает поля `item.system` и дополняет любые пробелы из `POISON_SPECS`.
 */
export function resolvePoisonProfile(item) {
  const sys = item?.system || {};
  const spec = findPoisonSpec(item?.name);

  const rawVecs = Array.isArray(sys.poisonVector) && sys.poisonVector.length
    ? sys.poisonVector
    : (spec?.vectors?.length ? spec.vectors : (sys.deliveryMethod ? [sys.deliveryMethod] : ["wound"]));
  const vectors = [...new Set(rawVecs.map(v => String(v || "").trim().toLowerCase()).filter(Boolean))];

  const rawChar = String(sys.poisonTestChar || spec?.testChar || "t").toLowerCase();
  const testChar = ["t", "wp", "s", "ag"].includes(rawChar) ? rawChar : "t";

  const hasSysMod = sys.poisonTestMod !== undefined && sys.poisonTestMod !== null && sys.poisonTestMod !== "";
  const baseTestMod = hasSysMod ? (Number(sys.poisonTestMod) || 0) : (Number(spec?.testMod) || 0);
  const qKey = String(sys.quality || "common").toLowerCase();
  const qualityMod = DRUG_QUALITY[qKey]?.poisonMod ?? 0;
  const testMod = baseTestMod + qualityMod;

  const damageFormula = String(
    sys.poisonDamageFormula || sys.specialEffects?.woundDamage || spec?.damageFormula || ""
  ).trim();
  const damageType = "chemical";

  const charDamageStat = String(
    sys.poisonCharDamage?.stat || sys.afterEffectCharDamage?.stat || spec?.charDamageStat || ""
  ).toLowerCase();
  const charDamageFormula = String(
    sys.poisonCharDamage?.formula || sys.afterEffectCharDamage?.formula || spec?.charDamageFormula || ""
  ).trim();
  const extraCharDamageStats = Array.isArray(sys.poisonExtraCharDamageStats)
    ? sys.poisonExtraCharDamageStats
    : (Array.isArray(spec?.extraCharDamageStats) ? [...spec.extraCharDamageStats] : (charDamageStat ? [charDamageStat] : []));

  const grantsCondition = String(
    sys.poisonGrantsCondition || sys.specialEffects?.grantsCondition || spec?.grantsCondition || ""
  ).trim();
  const grantsConditionLevel = Number(
    sys.poisonGrantsConditionLevel ?? sys.specialEffects?.grantsConditionLevel ?? spec?.grantsConditionLevel ?? (grantsCondition ? 1 : 0)
  ) || (grantsCondition ? 1 : 0);

  const grantsFatigue = Number(
    sys.poisonGrantsFatigue ?? sys.specialEffects?.grantsFatigue ?? spec?.grantsFatigue ?? 0
  ) || 0;

  const duration = String(sys.duration || spec?.duration || "").trim();
  const ignoresArmorSealed = Boolean(sys.ignoresArmorSealed || spec?.ignoresArmorSealed);
  const ignoresResistanceTalents = Boolean(
    sys.ignoresResistanceTalents || sys.drukhari || spec?.ignoresResistanceTalents
  );
  const hitLocation = String(sys.poisonHitLocation || spec?.hitLocation || "").trim();
  const statMods = (sys.statMods && Object.values(sys.statMods).some(v => Number(v) !== 0))
    ? { ...sys.statMods }
    : (spec?.statMods ? { ...spec.statMods } : {});
  const detoxRollThreshold = Number(sys.detoxRollThreshold) || Number(spec?.detoxRollThreshold) || 0;
  const bleedingUpgradeHaemorrhaging = Number(spec?.bleedingUpgradeHaemorrhaging) || 0;
  const fatigueOddDof = Boolean(spec?.fatigueOddDof);
  const astartesSafe = Boolean(spec?.astartesSafe);
  const note = String(sys.poisonEffect || sys.effect || spec?.note || "").trim();

  return {
    vectors,
    testChar,
    baseTestMod,
    qualityMod,
    testMod,
    damageFormula,
    damageType,
    charDamageStat,
    charDamageFormula,
    extraCharDamageStats,
    grantsCondition,
    grantsConditionLevel,
    grantsFatigue,
    duration,
    ignoresArmorSealed,
    ignoresResistanceTalents,
    hitLocation,
    statMods,
    detoxRollThreshold,
    bleedingUpgradeHaemorrhaging,
    fatigueOddDof,
    astartesSafe,
    note
  };
}

// Паттерн имплантов и снаряжения, защищающих от газовых ядов (без кириллического \b).
const GAS_PROTECT_RE = /(?:gas-?resistant\s+lungs|газоустойчив[а-яё]*\s+л[её]гк|rebreather|ребризер|respirator|респиратор|противогаз|void\s*suit|вакуумн[а-яё]*\s+костюм|скафандр|environmental\s+bodyglove|folding\s+respirator|складн[а-яё]*\s+маск)/i;
const COUNTERTOX_RE = /(?:countertox|контртокс)/i;
const GAS_ONLY_VECTORS = new Set(["gas", "gas_eye", "smoke"]);
const CONTACT_OR_GAS_VECTORS = new Set(["contact", "gas_contact", "gas", "gas_eye", "smoke"]);

function _itemsArray(actor) {
  const raw = actor?.items;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.contents)) return raw.contents;
  if (typeof raw.values === "function") return [...raw.values()];
  if (typeof raw[Symbol.iterator] === "function") return [...raw];
  return [];
}

function _isImplantInstalled(item) {
  if (!item) return false;
  if (typeof item.getFlag === "function") {
    try { if (item.getFlag("warhammer-dbc", "installed")) return true; } catch { /* noop */ }
  }
  if (item.flags?.["warhammer-dbc"]?.installed) return true;
  if (item._installed === true) return true;
  if (item.system?.installed === true) return true;
  return false;
}

function _isWornOrActiveGear(item) {
  if (!item) return false;
  if (item.system?.equipped === false) return false;
  const w = item.system?.worn;
  if (w === false || w === 0) return false;
  if (typeof w === "string" && ["false", "0", "no", "off"].includes(w.trim().toLowerCase())) return false;
  return true;
}

function _armorCoversAllLocations(armorItem) {
  const s = armorItem?.system || {};
  const head = Number(s.head) || 0;
  const body = Number(s.body) || 0;
  const arms = Math.max(Number(s.leftArm) || 0, Number(s.rightArm) || 0);
  const legs = Math.max(Number(s.leftLeg) || 0, Number(s.rightLeg) || 0);
  // Если в мок-объекте локации не заданы вообще, но свойство sealed/void указано явно — считаем полной бронёй.
  const anyLocSet = head > 0 || body > 0 || arms > 0 || legs > 0;
  if (!anyLocSet) return true;
  return head > 0 && body > 0 && arms > 0 && legs > 0;
}

/**
 * Проверить, заблокирован ли яд иммунитетом, герметичной бронёй или респиратором,
 * а также собрать бонусы от активных противоядий (в т.ч. Контртокс).
 */
export function checkPoisonVectorBlocked(actor, vectors, opts = {}) {
  const vecs = (Array.isArray(vectors) ? vectors : [vectors])
    .map(v => String(v || "").trim().toLowerCase())
    .filter(Boolean);
  const ignoresArmorSealed = Boolean(opts?.ignoresArmorSealed);
  const ignoresRes = Boolean(opts?.ignoresResistanceTalents);
  const abs = actor?.system?.absorption || {};
  const items = _itemsArray(actor);

  const isDaemonTarget = actor?.type === "daemon" || actor?.type === "demonPrince"
    || Boolean(abs.daemonic) || Number(actor?.system?.daemonic) > 0
    || items.some(it => it?.type === "trait" && /^(?:daemonic|демоническ)/i.test(String(it.name || "").trim()));
  const isPureMachineTarget = actor?.type === "vehicle" || actor?.type === "ship"
    || Boolean(actor?.system?.isPureMachine || abs.pureMachine)
    || /^(?:necron|automaton|machine|некрон|автоматон|машина)$/i.test(String(actor?.system?.race || "").trim())
    || items.some(it => it?.type === "trait" && /^(?:unliving|нежив[а-яё]*|automaton|автоматон|pure\s+machine|чистая\s+машина)(?:$|[^а-яёa-z])/i.test(String(it.name || "").trim()));

  let immuneDrugName = "";
  let bonusMod = 0;
  let countertoxActive = false;

  // 1. Активные препараты на цели (иммунитет к ядам, Countertox +20 / d10→d5 / ½ длительности)
  for (const it of items) {
    if (it?.type !== "drug") continue;
    const ae = it.system?.activeEffect;
    if (!ae?.isActive || ae.isAfterEffect) continue;
    const fx = it.system?.specialEffects || {};
    if (fx.immuneToPoisons) immuneDrugName = it.name || "Препарат";
    const bvp = Number(fx.bonusVsPoisons) || 0;
    const isCountertox = COUNTERTOX_RE.test(String(it.name || "")) || Boolean(fx.countertox);
    if (isCountertox) {
      countertoxActive = true;
      bonusMod += bvp > 0 ? bvp : 20;
    } else if (bvp !== 0) {
      bonusMod += bvp;
    }
  }

  let bypassedImmunity = false;
  if (immuneDrugName) {
    if (!ignoresRes) {
      return {
        blocked: true,
        reason: `Иммунитет к ядам от препарата (${immuneDrugName})`,
        bonusMod,
        countertoxActive
      };
    }
    bypassedImmunity = true;
  }

  if (abs.immunePoison) {
    if (!ignoresRes || isDaemonTarget || isPureMachineTarget) {
      return {
        blocked: true,
        reason: "Иммунитет к ядам",
        bonusMod,
        countertoxActive
      };
    }
    bypassedImmunity = true;
  }

  // 2. Герметичная броня (sealed / void) и защита дыхания (respirator / gasImmune / импланты / снаряжение)
  const absProps = Array.isArray(abs.armorProps) ? abs.armorProps : [];
  let hasSealedProp = Boolean(abs.sealed) || absProps.includes("sealed") || absProps.includes("void");
  let hasFullSealed = Boolean(abs.sealed);
  let hasGasProtection = Boolean(abs.gasImmune || abs.respirator || hasSealedProp);

  for (const it of items) {
    if (!it) continue;
    if (it.type === "armor" && it.system?.equipped !== false) {
      const helmetOff = Boolean(it.flags?.["warhammer-dbc"]?.helmetOff);
      if (helmetOff) continue;
      const props = Array.isArray(it.system?.properties) ? it.system.properties : [];
      if (props.includes("sealed") || props.includes("void")) {
        hasSealedProp = true;
        hasGasProtection = true;
        if (_armorCoversAllLocations(it)) hasFullSealed = true;
      }
    } else if (it.type === "implant" || it.type === "cybernetic") {
      if (!_isImplantInstalled(it)) continue;
      const nm = String(it.name || "");
      const eff = String(it.system?.effect || "");
      const q = String(it.system?.quality || "common").toLowerCase();
      const isFleshLungsGood = /(?:flesh-?crafted\s+lungs|биологическ[а-яё]*\s+л[её]гк)/i.test(nm)
        && (q === "good" || q === "best" || q === "artisan");
      if (GAS_PROTECT_RE.test(nm) || /иммунитет\s+к\s+ядовит[а-яё]*\s+газ/i.test(eff) || isFleshLungsGood) {
        hasGasProtection = true;
      }
    } else if (it.type === "gear" || it.type === "tool") {
      if (!_isWornOrActiveGear(it)) continue;
      const nm = String(it.name || "");
      if (GAS_PROTECT_RE.test(nm)) {
        hasGasProtection = true;
        if (/void\s*suit|вакуумн[а-яё]*\s+костюм|скафандр|environmental\s+bodyglove/i.test(nm)) {
          hasFullSealed = true;
        }
      }
    }
  }
  // Если в absorption.armorProps указано sealed/void и нет надетой неполной брони — считаем полной герметизацией.
  if (!hasFullSealed && hasSealedProp && !items.some(i => i?.type === "armor" && i.system?.equipped !== false)) {
    hasFullSealed = true;
  }

  if (!ignoresArmorSealed && vecs.length > 0) {
    if (vecs.every(v => GAS_ONLY_VECTORS.has(v)) && (hasGasProtection || hasSealedProp)) {
      return {
        blocked: true,
        reason: "Герметичная броня / респиратор защищает от газового яда",
        bonusMod,
        countertoxActive
      };
    }
    if (vecs.every(v => v === "contact") && hasFullSealed) {
      return {
        blocked: true,
        reason: "Герметичная броня защищает от контактного яда",
        bonusMod,
        countertoxActive
      };
    }
    if (vecs.every(v => CONTACT_OR_GAS_VECTORS.has(v)) && hasFullSealed) {
      return {
        blocked: true,
        reason: "Герметичная броня защищает от газово-контактного яда",
        bonusMod,
        countertoxActive
      };
    }
  }

  const notes = [];
  if (ignoresArmorSealed && (hasGasProtection || hasFullSealed)) {
    notes.push("Яд разъедает герметичную броню / респиратор");
  }
  if (bypassedImmunity) {
    notes.push("Яд игнорирует иммунитет и таланты сопротивления");
  }

  return {
    blocked: false,
    reason: notes.join("; "),
    bonusMod,
    countertoxActive
  };
}

/**
 * Рассчитать прирост Токсичности (Интоксикации Друкхари) от приёма препарата.
 * По правилам `DETOX.note` и `DRUKHARI_ALCHEMY_RULES`:
 *  - Моментальные препараты (без длительности и без длящихся эффектов, `instant: true`, Детокс) → 0.
 *  - Базовая химия (адаптированная друкхари) → 1.
 *  - Алхимия Друкхари (`drukhari: true` / `toxicity: 2`) → 2.
 *  - Эскалация: +1, если на акторе уже активен другой препарат или пост-эффект.
 */
export function resolveDrugToxicity(item, actor) {
  const sys = item?.system || {};
  const fx = sys.specialEffects || {};

  if (sys.drugCategory === "poison" || fx.counteractsDrugs || sys.instant === true) {
    return {
      baseToxicity: 0,
      escalation: 0,
      totalAdded: 0,
      isInstant: true,
      isDrukhariChem: Boolean(sys.drukhari)
    };
  }

  const durFormula = extractDurationFormula(sys.duration, sys.effect);
  const hasDuration = Boolean(durFormula) || (Boolean(String(sys.duration || "").trim()) && !/мгновен/i.test(String(sys.duration || "")));
  const hasOngoingStatMods = Object.values(sys.statMods || {}).some(v => typeof v === "number" && v !== 0);
  const hasOngoingFx = Boolean(fx.healsWoundsPerRound || fx.immuneToPoisons || fx.bonusVsPoisons || fx.noSleepNeeded || fx.noFatigueFromMarch);

  const hasExplicitTox = typeof sys.toxicity === "number" && Number.isFinite(sys.toxicity) && sys.toxicity > 0;
  const isDrukhariChem = Boolean(sys.drukhari);

  let baseToxicity = 0;
  let isInstant = false;

  if (hasExplicitTox) {
    baseToxicity = Math.max(0, Math.floor(sys.toxicity));
    isInstant = baseToxicity === 0;
  } else if (!hasDuration && !hasOngoingStatMods && !hasOngoingFx) {
    baseToxicity = 0;
    isInstant = true;
  } else if (isDrukhariChem) {
    baseToxicity = 2;
  } else {
    baseToxicity = 1;
  }

  const itemId = item?.id ?? item?._id ?? null;
  const hasOtherActive = _itemsArray(actor).some(it => {
    if (!it || it.type !== "drug") return false;
    const itId = it.id ?? it._id ?? null;
    if (itemId && itId && itId === itemId) return false;
    if (it === item) return false;
    return Boolean(it.system?.activeEffect?.isActive);
  });

  const escalation = (!isInstant && baseToxicity > 0 && hasOtherActive) ? 1 : 0;
  const totalAdded = isInstant ? 0 : (baseToxicity + escalation);

  return {
    baseToxicity,
    escalation,
    totalAdded,
    isInstant,
    isDrukhariChem
  };
}
