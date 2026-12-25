// module/constants/psy-effects-compiler.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Детерминированный компилятор структурированных механических эффектов
//  для всех 1 139 психосил (Корбук DoomBC, Книга Аэльдари, Жабья Книга,
//  Книга Трона Revised, гл. V).
//  Чистый листовой модуль L0 без глобалов Foundry и DOM — 100% тестируется в Node.
// ═════════════════════════════════════════════════════════════════════════════

import { parsePsyProps, psyExpr } from "./psy-formula.mjs";
import { createBlankPsyEffects } from "./psy-constructor.mjs";
import { PSY_CURATED_OVERRIDES } from "./psy-curated-overrides.mjs";

const CHAR_TOKEN_MAP = Object.freeze({
  ws: "ws", bs: "bs", s: "s", "с": "s", t: "t", "т": "t",
  a: "ag", ag: "ag", "а": "ag", i: "int", int: "int", "і": "int",
  p: "per", per: "per", "р": "per", w: "wp", wp: "wp", f: "fel", fel: "fel", inf: "inf"
});

const ALL_CHAR_KEYS = Object.freeze(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]);

const MOD_EXPR_SRC = "([+-](?:½\\s*(?:\\([^)]*\\)\\s*)?PR(?:\\s*\\([^)]*\\))?|\\d+\\s*[×*]\\s*PR|PR\\s*[×*]\\s*\\d+|PR|\\d+))";
const CAP_OPT_SRC = "(?:\\s*\\(\\s*макс(?:имум)?\\.?\\s*([+-]?\\d+)[^)]*\\))?";
const STAT_TOK_SRC = "(?:WS|BS|Inf|WP|Ag|Int|Per|Fel|[WTSAIPF])";
const STAT_LIST_SRC = `(${STAT_TOK_SRC}(?!\\.[bв]|[а-яёa-z0-9_])(?:(?:\\s*,\\s*|\\s+и\\s+)${STAT_TOK_SRC}(?!\\.[bв]|[а-яёa-z0-9_]))*)`;

const HEADER_TAG_SEG = "(?:Корабельная\\s+психотехника|Атака|Аура|Вливание|Изменение|Усиление|Призыв|Длительн[а-яё]*|Касание|Концентрация|Сосредоточен[а-яё]*|Ментальн[а-яё]*|Психическ[а-яё]*(?:\\s+[А-ЯЁа-яё]+)?|Цикл|Реагирован[а-яё]*|Реакция|Избегание|Стрельба|Незрим[а-яё]*|Непрям[а-яё]*|Физическ[а-яё]*|Рукопашн[а-яё]*|Биоманипуляц[а-яё]*|Истинн[а-яё]*\\s+Плоть|Контакт\\s+Плот[иь]|Открыт[а-яё]*\\s+Плам[а-яё]*|Личн[а-яё]*\\s+Плам[а-яё]*|Заземлен[а-яё]*|Генн[а-яё]*\\s+Наслед[а-яё]*|Кровав[а-яё]*\\s+Жертв[а-яё]*|Грань|Кристалл|Секрет\\s+(?:Отряда|Братства)|Малая|Кин|Особое|Аэльдари)(?:\\s*\\((?:[^()]|\\([^()]*\\))*\\))?";
const LEADING_HEADER_RE = new RegExp(`^\\s*${HEADER_TAG_SEG}(?:\\s*[·,/]\\s*${HEADER_TAG_SEG})*\\.\\s*`, "i");

const EXTRA_TYPE_PATTERNS = Object.freeze([
  ["unseen", "Незримое", /Незрим[а-яё]*/i],
  ["indirect", "Непрямое", /Непрям[а-яё]*/i],
  ["concentration", "Концентрация", /Концентрац[а-яё]*|Сосредоточен[а-яё]*/i],
  ["reaction", "Реагирование", /Реагирован[а-яё]*/i],
  ["physical", "Физическое", /Физическ[а-яё]*/i],
  ["melee", "Рукопашное", /Рукопашн[а-яё]*/i],
  ["biomanip", "Биоманипуляция", /Биоманипуляц[а-яё]*/i],
  ["trueFlesh", "Истинная Плоть", /Истинн[а-яё]*\s+Плоть/i],
  ["fleshContact", "Контакт Плоти", /Контакт\s+Плот/i],
  ["openFlame", "Открытое Пламя", /Открыт[а-яё]*\s+Плам/i],
  ["personalFlame", "Личное Пламя", /Личн[а-яё]*\s+Плам/i],
  ["grounding", "Заземление", /Заземлен[а-яё]*/i],
  ["geneLegacy", "Генное Наследие", /Генн[а-яё]*\s+Наслед/i],
  ["bloodSac", "Кровавая Жертва", /Кровав[а-яё]*\s+Жертв[а-яё]*(?:\s*\(([^)]+)\))?/i, true],
  ["facet", "Грань", /(?<![а-яёa-z0-9_])Грань(?![а-яёa-z0-9_])/i],
  ["crystal", "Кристалл", /(?<![а-яёa-z0-9_])Кристалл(?![а-яёa-z0-9_])/i],
  ["squadSecret", "Секрет Отряда", /Секрет\s+Отряда(?:\s*\(([^)]+)\))?/i, true],
  ["minor", "Малая", /(?<![а-яёa-z0-9_])Малая(?![а-яёa-z0-9_])|Малые\s+психосил/i]
]);

const COND_PATTERNS = Object.freeze([
  ["stunned", /(?:Оглушен[а-яё]*|Оглушён[а-яё]*|Stunned)/i],
  ["blinded", /(?:Ослеплен[а-яё]*|Ослеплён[а-яё]*|Blinded)/i],
  ["deafened", /(?:Оглох[а-яё]*|Оглушён[а-яё]* звуком|Deafened)/i],
  ["prone", /(?:сбит[а-яё]*\s+с\s+ног|пада(?:ет|ют)\s+ниц|Prone|Knockdown)/i],
  ["pinned", /(?:тест\s+Подавлен|Подавлен[а-яё]*\s*\(|Pinned)/i],
  ["burning", /(?:воспламеня|загора(?:ет|ют)ся|получа(?:ет|ют)\s+Горение|поджига)/i],
  ["bleeding", /(?:получа(?:ет|ют)\s+Кровотечен|или\s+Кровотечен|вызыва(?:ет|ют)\s+Кровотечен)/i],
  ["haemorrhaging", /(?:Кровоизлиян)/i],
  ["unconscious", /(?:теря(?:ет|ют)\s+сознан|без\s+сознан|Unconscious)/i],
  ["helpless", /(?:Беспомощн[а-яё]*|Парализован[а-яё]*|Helpless)/i],
  ["stupor", /(?:Ступор)/i],
  ["hallucinogenic", /(?:Галлюцинац|Hallucinogenic)/i],
  ["poisoned", /(?:Отравлен[а-яё]*|Poisoned)/i]
]);

const mkScopeRe = (bodySrc) => new RegExp(`${MOD_EXPR_SRC}${CAP_OPT_SRC}\\s+(?:к|на|ко)\\s+(?:все[а-яё]*\\s+(?:сво[а-яё]*\\s+|её\\s+|его\\s+|их\\s+)?|люб[а-яё]*\\s+)?${bodySrc}${CAP_OPT_SRC}`, "gi");

const TEST_SCOPE_PATTERNS = Object.freeze([
  ["stealth",      mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:Скрытност[а-яё]*|Stealth)"), "Скрытность"],
  ["awareness",    mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:Внимательност[а-яё]*|Бдительност[а-яё]*|Awareness)"), "Бдительность"],
  ["command",      mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:Командован[а-яё]*|Command)"), "Командование"],
  ["intimidate",   mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:Запугиван[а-яё]*|Intimidate)"), "Запугивание"],
  ["interrogate",  mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:Допрос[а-яё]*|Interrogate)"), "Допрос"],
  ["deceive",      mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:Обман[а-яё]*|Deceive)"), "Обман"],
  ["charm",        mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:Обаяни[а-яё]*|Charm)"), "Обаяние"],
  ["scrutiny",     mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:Проницательност[а-яё]*|Scrutiny)"), "Проницательность"],
  ["medicae",      mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:хирургическ[а-яё]*\\s+)?(?:Медик[а-яё]*|Medicae)"), "Медика"],
  ["techUse",      mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:Технопользован[а-яё]*|Техпользован[а-яё]*|Tech-?Use)"), "Технопользование"],
  ["acrobatics",   mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:Акробатик[а-яё]*|Acrobatics)"), "Акробатика"],
  ["athletics",    mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:Атлетик[а-яё]*|Athletics|Карабкан[а-яё]*|Плаван[а-яё]*)"), "Атлетика"],
  ["psyniscience", mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:Псинаук[а-яё]*|Психонаук[а-яё]*|Пси-?[Чч]уть[а-яё]*|Psyniscience)"), "Псинаука"],
  ["dodge",        mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:Уклонен[а-яё]*|Уворот[а-яё]*|Dodge)"), "Уклонение"],
  ["parry",        mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:Парирован[а-яё]*|Parry)"), "Парирование"],
  ["evade",        mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?Избеган[а-яё]*"), "Избегание"],
  ["fear",         mkScopeRe("(?:тест[а-яё]*\\s+)?(?:против\\s+)?(?:Страх[а-яё]*|Морал[а-яё]*|Подавлен[а-яё]*|Fear|Pinning)"), "Страх / Мораль"],
  ["fel",          mkScopeRe("(?:встречн[а-яё]*\\s+)?социальн[а-яё]*\\s+(?:тест[а-яё]*|взаимодействи[а-яё]*)"), "Социальные тесты"],
  ["ws",           mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:рукопашн[а-яё]*\\s+(?:атак[а-яё]*|бо[йяю]|тест[а-яё]*)|ближн[а-яё]*\\s+бо[йяю])"), "Ближний бой (WS)"],
  ["bs",           mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:стрельб[а-яё]*|стрелков[а-яё]*\\s+атак[а-яё]*)"), "Стрельба (BS)"],
  ["attack",       mkScopeRe("(?:тест[а-яё]*\\s+(?:на\\s+)?)?(?:атак[а-яё]*|попадан[а-яё]*)"), "Атаки"],
  ["per",          mkScopeRe("(?:тест[а-яё]*\\s+)?(?:всех\\s+)?Чувств(?![а-яёa-z0-9_])"), "Восприятие (Чувства)"]
]);

const ADV_DIS_SCOPES = Object.freeze([
  ["fear",         /(?:против\s+)?(?:Страх|Морал|Подавлен|Fear|Pinning)/i, "Страх / Мораль"],
  ["awareness",    /(?:обнаружен|Внимательност|Бдительност|Awareness)/i, "Бдительность"],
  ["stealth",      /(?:Скрытност|Stealth)/i, "Скрытность"],
  ["command",      /(?:Командован|Command)/i, "Командование"],
  ["dodge",        /(?:Уворот|Уклонен|Dodge)/i, "Уклонение"],
  ["parry",        /(?:Парирован|Parry)/i, "Парирование"],
  ["evade",        /(?:Избеган)/i, "Избегание"],
  ["ws",           /(?:рукопашн[а-яё]*\s+(?:атак|тест|броск)|ближн[а-яё]*\s+бо)/i, "Ближний бой (WS)"],
  ["bs",           /(?:стрелков[а-яё]*\s+атак|стрельб)/i, "Стрельба (BS)"],
  ["attack",       /(?:атак|попадан)/i, "Атаки"],
  ["athletics",    /(?:Карабкан|Плаван|Атлетик|Athletics)/i, "Атлетика"],
  ["psyniscience", /(?:Псинаук|Психонаук|Пси-?[Чч]уть|Psyniscience)/i, "Псинаука"],
  ["psy",          /(?:манифестац[а-яё]*\s+(?:всех\s+)?психосил|психотест)/i, "Психотесты"],
  ["fel",          /(?:социальн[а-яё]*\s+(?:тест|взаимодейств))/i, "Социальные тесты"],
  ["all",          /(?:^(?:все\s+|один\s+|следующ[а-яё]*\s+|любой\s+)?(?:тест|бросок|выбранный\s+[^.;]{0,25}вид\s+действ))/i, "Все тесты"]
]);

const GRANTED_TRAIT_NAMES = ["Dark Sight", "Fearless", "Stuff of Nightmares", "Phase", "Quadruped", "Hoverer", "Incorporeal"];

const VALIDATION_CTX = Object.freeze({
  pr: 5, basePR: 5, currentPR: 5, deg: 3, dof: 2, size: 1, x: 2,
  bonuses: { ws: 4, bs: 4, s: 4, t: 4, ag: 4, int: 4, per: 4, wp: 5, fel: 4, inf: 4, cor: 2, ins: 1 }
});

/** Создаёт чистую копию базового блока system.effects (autoGenerated: true). */
export function createEmptyPsyEffects() {
  return { ...createBlankPsyEffects(), autoGenerated: true };
}

function isValidFormula(raw) {
  const s = String(raw || "").trim();
  if (!s) return false;
  const res = psyExpr(s, VALIDATION_CTX);
  return res !== null && !/NaN|undefined/.test(res);
}

function cleanFormula(raw) {
  return String(raw || "")
    .trim()
    .replace(/[–−—]/g, "-").replace(/[×]/g, "*").replace(/(\d),(\d)/g, "$1.$2")
    .replace(/([бb])[PП][RР]/gi, "бPR").replace(/([эe])[PП][RР]/gi, "PR").replace(/([тt])[PП][RР]/gi, "тPR")
    .replace(/ПР/g, "PR")
    .replace(/(Cor|W|T|S|A|I|P|F|Inf)\.b\s+псайкера/gi, "$1.b")
    .replace(/окр\.?\s*вверх/gi, "окр.▲").replace(/окр\.?\s*вниз/gi, "окр.▼")
    .replace(/,\s*максимум\s*\+?(\d+)/gi, ", макс. $1")
    .replace(/⅓\s*\(\s*окр\.\s*▲\s*\)\s*PR/gi, "ceil(PR/3)")
    .replace(/⅓\s*PR\s*,?\s*\(\s*окр\.\s*▲\s*\)/gi, "ceil(PR/3)")
    .replace(/⅓\s*PR\s*,?\s*окр\.\s*▲/gi, "ceil(PR/3)").replace(/⅓\s*PR\s*▲/gi, "ceil(PR/3)")
    .replace(/⅓\s*\(\s*окр\.\s*▼\s*\)\s*PR/gi, "floor(PR/3)")
    .replace(/⅓\s*PR\s*,?\s*\(\s*окр\.\s*▼\s*\)/gi, "floor(PR/3)")
    .replace(/⅓\s*PR\s*,?\s*окр\.\s*▼/gi, "floor(PR/3)").replace(/⅓\s*PR\s*▼/gi, "floor(PR/3)")
    .replace(/⅓\s*PR/gi, "floor(PR/3)")
    .replace(/½\s*\(\s*окр\.\s*▲\s*\)\s*PR/gi, "½PR(окр.▲)")
    .replace(/½\s*PR\s*,?\s*\(\s*окр\.\s*▲\s*\)/gi, "½PR(окр.▲)")
    .replace(/½\s*PR\s*,?\s*окр\.\s*▲/gi, "½PR(окр.▲)").replace(/½\s*PR\s*▲/gi, "½PR(окр.▲)")
    .replace(/½\s*\(\s*окр\.\s*▼\s*\)\s*PR/gi, "½PR(окр.▼)")
    .replace(/½\s*PR\s*,?\s*\(\s*окр\.\s*▼\s*\)/gi, "½PR(окр.▼)")
    .replace(/½\s*PR\s*,?\s*окр\.\s*▼/gi, "½PR(окр.▼)").replace(/½\s*PR\s*▼/gi, "½PR(окр.▼)")
    .replace(/½\s*Успех(?:и|ов|а)?\s*\(\s*окр\.\s*▲\s*\)/gi, "½Успехи(окр.▲)")
    .replace(/½\s*Успех(?:и|ов|а)?\s*▲/gi, "½Успехи(окр.▲)")
    .replace(/\s+/g, " ").replace(/^\+/, "").trim();
}

function applyFormulaCap(rawFormula, rawCap) {
  const f = cleanFormula(rawFormula);
  if (!f) return "";
  if (/^-?\d+$/.test(f)) return f;
  const capClean = String(rawCap || "").trim().replace(/[–−—]/g, "-").replace(/^\+/, "");
  if (!capClean) return f;
  const capNum = Number(capClean);
  if (!Number.isFinite(capNum) || capNum === 0) return f;
  const absCap = Math.abs(capNum);
  if (f.startsWith("-")) return `max(-${absCap},${f})`;
  return `min(${absCap},${f})`;
}

function normStat(tok) {
  return CHAR_TOKEN_MAP[String(tok || "").trim().toLowerCase()] || "";
}

function normRuStat(tok) {
  const s = String(tok || "").trim().toLowerCase().replace(/ё/g, "е");
  if (!s) return "";
  const direct = CHAR_TOKEN_MAP[s];
  if (direct) return direct;
  if (/^рукопаш|^нр$/.test(s)) return "ws";
  if (/^стрелков|^нс$/.test(s)) return "bs";
  if (/^сил[аеуы]?\s+вол/.test(s) || /^вол[ияюе]/.test(s)) return "wp";
  if (/^сил[аеуы]?$/.test(s)) return "s";
  if (/^стойкост/.test(s)) return "t";
  if (/^ловкост/.test(s)) return "ag";
  if (/^интеллект/.test(s)) return "int";
  if (/^восприят/.test(s)) return "per";
  if (/^товарищест|^общительност|^харизм/.test(s)) return "fel";
  if (/^влиян/.test(s)) return "inf";
  return "";
}

function parseStatList(rawList) {
  const out = [];
  const re = new RegExp(`(?<![A-Za-zА-Яа-яЁё0-9_])${STAT_TOK_SRC}(?!\\.[bв]|[а-яёa-z0-9_])`, "g");
  for (const m of String(rawList || "").matchAll(re)) {
    const k = normStat(m[0]);
    if (k && !out.includes(k)) out.push(k);
  }
  return out;
}

function extractMechanicsBody(fxNorm) {
  let s = String(fxNorm || "").replace(/◆[^◆]+$/g, "").trim();
  // Убираем префикс в квадратных скобках (напр. «[Малая · Цикл (1)] »), не теряя саму механику
  s = s.replace(/^\[[^\]]+\]\s*/, "");
  // Срезаем первую фразу ТОЛЬКО если это чисто заголовок тегов (без потерь первой механической фразы)
  const hdrM = s.match(LEADING_HEADER_RE);
  if (hdrM && hdrM[0].length < s.length) {
    s = s.slice(hdrM[0].length);
  }
  // Срезаем служебные блоки Психотест / Треб. / Поддержание (не обрывая на For.Lore / Schol.Lore / W.b / Good.Q)
  s = s
    .replace(/Психотест\s+(?:(?:For|Schol|Com|Comm)\.\s*Lore|\.(?=b\b|в(?![а-яёa-z]))|[^.])+\.+\s*/gi, "")
    .replace(/Треб\.:\s*(?:(?:For|Schol|Com|Comm)\.\s*Lore|\.(?=[bQ]\b|в(?![а-яёa-z]))|[^.])+\.+\s*/gi, "")
    .replace(/Поддержание:\s*(?:[^.]|\.(?=\s*\)))+\.+\s*/gi, "")
    .trim();
  return s;
}

function addUniqueTag(arr, tag) {
  if (tag && !arr.includes(tag)) arr.push(tag);
}

function addCondition(list, entry) {
  if (!entry?.key) return;
  const ex = list.find(c => c.key === entry.key);
  if (ex) {
    if (!ex.rounds && entry.rounds) ex.rounds = entry.rounds;
    if (!ex.level && entry.level) ex.level = entry.level;
    if (!ex.resistChar && entry.resistChar) { ex.resistChar = entry.resistChar; ex.resistMod = entry.resistMod ?? 0; }
    return;
  }
  list.push({
    key: entry.key, rounds: String(entry.rounds || ""), level: String(entry.level || ""),
    resistChar: entry.resistChar || "", resistMod: Number(entry.resistMod) || 0, note: String(entry.note || "")
  });
}

function addTestMod(list, entry) {
  if (!entry?.scope) return;
  const key = `${entry.scope}|${entry.mod || 0}|${entry.formula || ""}|${!!entry.adv}|${!!entry.dis}`;
  if (list.some(x => `${x.scope}|${x.mod || 0}|${x.formula || ""}|${!!x.adv}|${!!x.dis}` === key)) return;
  list.push({
    scope: entry.scope, label: entry.label || "", mod: Number(entry.mod) || 0,
    formula: String(entry.formula || ""), adv: Boolean(entry.adv), dis: Boolean(entry.dis)
  });
}

function addCharBonus(list, stat, value, formula = "") {
  const k = normStat(stat);
  if (!k) return;
  const num = Number(value) || 0;
  const form = String(formula || "").trim();
  if (!num && !form) return;
  if (list.some(x => x.stat === k && x.value === num && (x.formula || "") === form)) return;
  list.push({ stat: k, value: num, formula: form });
}

function cloneSystemSafe(rawSys) {
  if (!rawSys || typeof rawSys !== "object") return {};
  try {
    return structuredClone(rawSys);
  } catch {
    return JSON.parse(JSON.stringify(rawSys));
  }
}

function clonePsyEffects(rawEf) {
  const base = createEmptyPsyEffects();
  const src = rawEf && typeof rawEf === "object" ? cloneSystemSafe(rawEf) : {};
  return {
    ...base,
    ...src,
    charBonuses: Array.isArray(src.charBonuses) ? src.charBonuses : [],
    charValueBonuses: Array.isArray(src.charValueBonuses) ? src.charValueBonuses : [],
    clearConditions: Array.isArray(src.clearConditions) ? src.clearConditions : [],
    inflictConditions: Array.isArray(src.inflictConditions) ? src.inflictConditions : [],
    testMods: Array.isArray(src.testMods) ? src.testMods : [],
    specialTags: Array.isArray(src.specialTags) ? src.specialTags : [],
    weaponBuff: {
      ...base.weaponBuff,
      ...(src.weaponBuff && typeof src.weaponBuff === "object" ? src.weaponBuff : {}),
      addProps: Array.isArray(src.weaponBuff?.addProps) ? src.weaponBuff.addProps : []
    }
  };
}

function detectBookAndSource(sys, bookHint) {
  const fx = String(sys?.effect || "");
  const disc = String(sys?.discipline || "");
  if (/«Книга Трона Revised»/i.test(fx)) return { book: "throne", source: "Книга Трона Revised, гл. V" };
  if (/«Жабья Книга Псайкеров»/i.test(fx) || disc.startsWith("toad")) return { book: "toad", source: "Жабья Книга Псайкеров" };
  if (bookHint === "aeldari-branches" || ["revenant", "phantasmagoria", "worldSinger"].includes(disc)) {
    return { book: "aeldari-branches", source: "Книга Аэльдари: Ответвления" };
  }
  if (bookHint === "aeldari" || ["warlock", "spiritSeer", "farseer", "voidDreamer", "runesFateBattle"].includes(disc)) {
    return { book: "aeldari", source: "Книга Аэльдари" };
  }
  return { book: "core", source: "Корбук DoomBC" };
}

/**
 * Компилирует структурированные метаданные и механические эффекты для одной психосилы.
 * Чистая идемпотентная функция: клонирует system/effects без мутации исходного объекта.
 */
export function compilePsychicPowerMechanics(rawPower, { bookHint = "" } = {}) {
  if (!rawPower || typeof rawPower !== "object") return rawPower;
  const sys = cloneSystemSafe(rawPower.system);
  const power = { ...rawPower, system: sys };
  const fx = String(sys.effect || "");
  const fxNorm = fx.replace(/[–−—]/g, "-");

  // 1. Книга и источник
  const { book, source } = detectBookAndSource(sys, bookHint);
  if (!sys.book) sys.book = book;
  if (!sys.source) sys.source = source;

  // Уважаем ручные правки игрока/ГМа
  if (sys.effects?.autoGenerated === false) return power;

  // 2–5. Шапка, Требования, Поддержание, Цикл
  const firstPeriod = fx.indexOf(".");
  const header = firstPeriod > 0 && firstPeriod < 220 ? fx.slice(0, firstPeriod) : fx.slice(0, 140);
  if (!sys.requirement) {
    const reqM = fx.match(/Треб\.:\s*([^.◆]+?)(?:\.|$)/i);
    if (reqM) sys.requirement = reqM[1].trim();
  }
  if (sys.sustainable && (!sys.sustainAction || sys.sustainAction === "free")) {
    const susM = fx.match(/Поддержание:\s*([^.◆]+?)(?:\.|$)/i);
    if (susM) {
      const sv = susM[1].replace(/\([^)]*\)/g, "").trim().toLowerCase();
      if (/своб/.test(sv)) sys.sustainAction = "free";
      else if (/полн/.test(sv)) sys.sustainAction = "full";
      else if (/полу/.test(sv)) sys.sustainAction = "half";
      else if (/реакц/.test(sv)) sys.sustainAction = "reaction";
    }
  }
  if (!sys.cycle) {
    const cycM = fx.match(/Цикл\s*\((\d+)\)/i);
    if (cycM) sys.cycle = Number(cycM[1]) || 0;
  }

  // 6–7. extraTypes, maxTargets, duration
  const extraTypes = Array.isArray(sys.extraTypes) ? [...sys.extraTypes] : [];
  for (const [key, label, re, captureX] of EXTRA_TYPE_PATTERNS) {
    const m = header.match(re);
    if (m && !extraTypes.some(x => x.type === key)) {
      extraTypes.push({ type: key, label, x: captureX && m[1] ? m[1].trim() : "" });
    }
  }
  sys.extraTypes = extraTypes;

  if (!sys.maxTargets) {
    const tgtM = header.match(/(?:Изменение|Вливание|Усиление|Аура)\s*\(([^)]+)\)/i);
    if (tgtM && !/особое/i.test(tgtM[1])) sys.maxTargets = cleanFormula(tgtM[1]);
  }
  if (!sys.duration) {
    const durHdr = header.match(/Длительн[а-яё]*\s*\(([^)]+)\)/i);
    if (durHdr) sys.duration = durHdr[1].trim();
    else {
      const durBody = fxNorm.match(/(?:в течение|на|длится|поддерживается только|сохраняется на)\s+((?:[½\d]+(?:d\d+)?|\d+\s*[×*]\s*PR|PR(?:\s*[×*]\s*\d+)?|Успех(?:и|ов)?|W\.b|T\.b)\s*(?:Раунд[а-яё]*|Ход[а-яё]*|минут[а-яё]*|час[а-яё]*|дн[а-яё]*|недел[а-яё]*|месяц[а-яё]*))/i);
      if (durBody) sys.duration = durBody[1].trim();
      else if (/до начала след(?:ующего|\.)\s+Хода/i.test(fx)) sys.duration = "1 Раунд";
      else if (sys.sustainable) sys.duration = "Поддержание";
    }
  }

  // 8–10. Тело механики, урон характеристике, вариации
  const body = extractMechanicsBody(fxNorm);

  if (!sys.charDamageStat) {
    const cdM = body.match(/(\d+d\d+(?:\s*[+-]\s*(?:PR|Успех[а-яё]*|\d+))?|\bPR\b)\s*(?:ед\.?\s*)?(?:урона\s+)?в\s+(WS|BS|Inf|WP|[WTSAIPFТСАР])(?!\.[bв]|[а-яёa-z0-9_])/i);
    if (cdM && !/псайкер\s+получает|сам\s+псайкер|владелец\s+получает/i.test(body.slice(Math.max(0, cdM.index - 35), cdM.index))) {
      const st = normStat(cdM[2]);
      const cdFormula = cleanFormula(cdM[1]);
      if (st && isValidFormula(cdFormula)) { sys.charDamageStat = st; sys.charDamageFormula = cdFormula; }
    }
  }

  if (!Array.isArray(sys.variants) || !sys.variants.length) {
    const variants = [];
    const altTestM = fxNorm.match(/Психотест\s+[A-Za-zА-Яа-яЁё]+([+-]\d+)\s*\/\s*([A-Za-zА-Яа-яЁё\s()]+)([+-]\d+)/i);
    if (altTestM) {
      const altMod = Number(altTestM[3]) || 0;
      variants.push({
        label: `${altTestM[2].trim()} (${altMod >= 0 ? "+" : ""}${altMod})`,
        testMod: altMod - (Number(sys.testMod) || 0),
        note: `Альтернативный тест: ${altTestM[2].trim()}${altMod >= 0 ? "+" : ""}${altMod}`
      });
    }
    const modeAM = body.match(/(?<![а-яёa-z0-9_])А:\s*([^.;]+)/);
    const modeBM = body.match(/(?<![а-яёa-z0-9_])Б:\s*([^.;]+)/);
    if (modeAM && modeBM) {
      variants.push(
        { label: `Режим А: ${modeAM[1].trim().slice(0, 42)}`, testMod: 0, note: modeAM[1].trim() },
        { label: `Режим Б: ${modeBM[1].trim().slice(0, 42)}`, testMod: 0, note: modeBM[1].trim() }
      );
    }
    if (variants.length) sys.variants = variants;
  }

  // 11. Компиляция структурированного system.effects
  const ef = clonePsyEffects(sys.effects);
  const rangeStr = String(sys.range || "").trim();
  const isSelfRange = /^Сам(?=$|[^а-яёa-z0-9_])/i.test(rangeStr);
  const isAura = sys.powerType === "aura" || /Аура/i.test(rangeStr) || /Аура/i.test(header);
  const isAttackish = ["attack", "psychicShoot", "psychicBlade"].includes(sys.powerType) || Boolean(sys.shootSubtype) || Boolean(sys.damage) || Boolean(sys.opposed?.char);

  if (isSelfRange && !isAura && !isAttackish) { ef.targetScope = "self"; sys.targetMode = "self"; }
  else if (sys.powerType === "summon") { ef.targetScope = "aoe"; sys.targetMode = "summon"; }
  else if (isAura || ["blast", "breath", "storm"].includes(sys.shootSubtype)) { ef.targetScope = isAttackish ? "enemies" : "aoe"; sys.targetMode = "aoe"; }
  else if (isAttackish) { ef.targetScope = "enemies"; sys.targetMode = sys.powerType === "psychicBlade" ? "weapon" : "enemy"; }
  else if (sys.powerType === "infusion") { ef.targetScope = isSelfRange ? "self" : "allies"; sys.targetMode = isSelfRange ? "self" : "ally"; }
  else if (sys.powerType === "change") {
    ef.targetScope = /враг|цель\s+получает\s+штраф|противник|урон/i.test(body) ? "enemies" : "allies";
    sys.targetMode = ef.targetScope === "enemies" ? "enemy" : "ally";
  } else { ef.targetScope = isSelfRange ? "self" : "target"; sys.targetMode = "utility"; }

  // 11a–11b. Unnatural / Сверхъестественные и плоские/PR модификаторы характеристик
  const unRe = /Unnatural\s+(WS|BS|S|T|A|Ag|I|Int|P|Per|W|WP|F|Fel)(?:\s*\/\s*(WS|BS|S|T|A|Ag|I|Int|P|Per|W|WP|F|Fel))?(?:\s*\/\s*(WS|BS|S|T|A|Ag|I|Int|P|Per|W|WP|F|Fel))?\s*\(\s*\+?((?:[^()]|\([^()]*\))+)\)/gi;
  for (const m of body.matchAll(unRe)) {
    if (/теря(?:ет|ют)|лиша(?:ет|ют)/i.test(body.slice(Math.max(0, m.index - 22), m.index))) continue;
    const rawVal = cleanFormula(m[4]);
    const isNum = /^-?\d+$/.test(rawVal);
    if (!isNum && !isValidFormula(rawVal)) continue;
    for (const st of [m[1], m[2], m[3]].filter(Boolean)) addCharBonus(ef.charBonuses, st, isNum ? Number(rawVal) : 0, isNum ? "" : rawVal);
  }
  const ruStatWord = "(?:Сил[аеуы]\\s+Воли|Рукопашн[а-яё]*(?:\\s+Бо[йя])?|Стрелков[а-яё]*(?:\\s+Бо[йя])?|Сил[аеуы]|Стойкост[иь]|Ловкост[иь]|Интеллект[ау]?|Восприяти[еяю]|Вол[ияюе]|Общительност[иь]|Товариществ[аоу]|Харизм[аеуы]|Влияни[еяю]|WS|BS|Ag|Int|Per|WP|Fel|Inf|[WTSAIPF])";
  const ruUnRe = new RegExp(`(?:Сверхъестественн[а-яё]*|Неестественн[а-яё]*)\\s+(${ruStatWord})(?![а-яёa-z0-9_])\\s*\\(\\s*\\+?((?:[^()]|\\([^()]*\\))+)\\)`, "gi");
  for (const m of body.matchAll(ruUnRe)) {
    if (/теря(?:ет|ют)|лиша(?:ет|ют)/i.test(body.slice(Math.max(0, m.index - 22), m.index))) continue;
    const st = normRuStat(m[1]);
    const rawVal = cleanFormula(m[2]);
    const isNum = /^-?\d+$/.test(rawVal);
    if (!st || (!isNum && !isValidFormula(rawVal))) continue;
    addCharBonus(ef.charBonuses, st, isNum ? Number(rawVal) : 0, isNum ? "" : rawVal);
  }
  const unRatingRe = new RegExp(`\\+((?:[^,.;()\\s]|\\([^()]*\\))+)\\s+к\\s+рейтингу\\s+(?:Unnatural|Сверхъестественн[а-яё]*|Неестественн[а-яё]*)\\s+(${ruStatWord})(?:\\s+и\\s+(?:Unnatural|Сверхъестественн[а-яё]*|Неестественн[а-яё]*)\\s+(${ruStatWord}))?`, "gi");
  for (const m of body.matchAll(unRatingRe)) {
    const rawVal = cleanFormula(m[1]);
    const isNum = /^-?\d+$/.test(rawVal);
    if (!isNum && !isValidFormula(rawVal)) continue;
    for (const rawSt of [m[2], m[3]].filter(Boolean)) {
      const st = normRuStat(rawSt);
      if (st) addCharBonus(ef.charBonuses, st, isNum ? Number(rawVal) : 0, isNum ? "" : rawVal);
    }
  }
  const cvbRe = new RegExp(`(?:получа(?:ет|ют)|даёт|дает|дару(?:ет|ют)|бонус|штраф|,\\s*но|и)\\s+${MOD_EXPR_SRC}${CAP_OPT_SRC}\\s+(?:к|на)\\s+${STAT_LIST_SRC}(?!\\s*[-+]|\\s+за\\s+кажд)`, "gi");
  for (const m of body.matchAll(cvbRe)) {
    const after = body.slice(m.index + m[0].length, m.index + m[0].length + 20);
    if (/^\s*(?:на\s+тест|к\s+тест|против\s+этой)/i.test(after)) continue;
    const raw = applyFormulaCap(m[1], m[2]);
    const isNum = /^-?\d+$/.test(raw);
    if (!isNum && !isValidFormula(raw)) continue;
    const stats = parseStatList(m[3]);
    for (const st of stats) addCharBonus(ef.charValueBonuses, st, isNum ? Number(raw) : 0, isNum ? "" : raw);
  }
  const allCharsRe = new RegExp(`(?:получа(?:ет|ют)|даёт|дает|дару(?:ет|ют)|бонус|штраф)\\s+${MOD_EXPR_SRC}${CAP_OPT_SRC}\\s+ко?\\s+всем\\s+характеристик`, "gi");
  for (const m of body.matchAll(allCharsRe)) {
    const raw = applyFormulaCap(m[1], m[2]);
    const isNum = /^-?\d+$/.test(raw);
    if (!isNum && !isValidFormula(raw)) continue;
    for (const st of ALL_CHAR_KEYS) addCharBonus(ef.charValueBonuses, st, isNum ? Number(raw) : 0, isNum ? "" : raw);
  }

  // 11c–11e. Броня, снижение урона, укрытия AP, аблатив, щиты, Феномены, Завеса, исцеление, снятие состояний
  const setArmourFromFormula = (rawF, rawCap = "") => {
    const f = applyFormulaCap(rawF, rawCap);
    if (!f) return;
    if (/^\d+$/.test(f)) ef.armourAll = Number(f);
    else if (isValidFormula(f)) ef.armourFormula = f;
  };
  if (!ef.armourAll && !ef.armourFormula) {
    const apRe = /(?<![\dd])(?:\+|дополнительн[а-яё]*\s+)(⅓\s*(?:\([^)]*\)\s*)?PR(?:\s*\([^)]*\))?|½\s*(?:\([^)]*\)\s*)?PR(?:\s*\([^)]*\))?|Cor\.b(?:\s+псайкера)?\s*[×*]\s*\d+|\d+\s*[×*]\s*Cor\.b|PR\s*[×*]\s*\d+|\d+\s*[×*]\s*PR|PR|\d+)\s*(?:к\s+)?(?:AP|ОБ|брон[еи])(?![а-яёa-z0-9_])(?:[^.;()]{0,28}\(\s*макс(?:имум)?\.?\s*\+?(\d+)(?:\s*(?:AP|ОБ))?[^)]*\))?/gi;
    for (const apM of body.matchAll(apRe)) {
      const prev = body.slice(Math.max(0, apM.index - 36), apM.index);
      if (/стены|бастион|укрыти|пробива|игнорир|снижа|теря(?:ет|ют)|максимум|если\s+у\s+псайкера|то\s+она\s+получает/i.test(prev)) continue;
      setArmourFromFormula(apM[1], apM[2]);
      if (ef.armourAll || ef.armourFormula) break;
    }
  }
  if (!ef.armourAll && !ef.armourFormula) {
    // Прямое снижение входящего урона (напр. Bastion of the Imperium: «урон каждой попавшей в цель атаки уменьшается на PR»)
    const drM = body.match(/(?:урон[^.;]{0,40}?(?:уменьша(?:ет|ют|ется)|снижа(?:ет|ют|ется))\s+на\s+|(?:уменьша(?:ет|ют|ется)|снижа(?:ет|ют|ется))\s+(?:весь\s+)?(?:входящ[а-яё]*\s+|итоговый\s+|получаемый\s+)?урон[^.;]{0,25}?\s+на\s+)(½\s*PR(?:\s*\([^)]*\))?|PR\s*[×*]\s*\d+|\d+\s*[×*]\s*PR|\bPR\b|W\.b|T\.b|\d+)(?![а-яёa-z0-9_%])/i);
    if (drM && !/за\s+кажд[а-яё]*\s+успех|вдвое/i.test(body.slice(Math.max(0, drM.index - 25), drM.index + drM[0].length + 20))) {
      setArmourFromFormula(drM[1]);
    }
  }
  if (!ef.armourAll && !ef.armourFormula) {
    // Укрытия / стены / бастионы с указанным AP (напр. Fortress of Mists: «укрытием AP 3×PR», Force Barrier, Earthshield, Fortify)
    const covM = body.match(/(?:укрыти[а-яё]*|стен[а-яё]*|бастион[а-яё]*|сфер[а-яё]*\s+силы)[^.;]{0,25}?(?:AP|ОБ)\s+(⅓\s*PR(?:\s*\([^)]*\))?|½\s*PR(?:\s*\([^)]*\))?|PR\s*[×*]\s*\d+|\d+\s*[×*]\s*PR|\bPR\b|\d+)(?:\s*\(\s*макс(?:имум)?\.?\s*(\d+)[^)]*\))?/i);
    if (covM && !/теря(?:ет|ют)|снижа|игнорир|пробива/i.test(body.slice(Math.max(0, covM.index - 20), covM.index + 20))) {
      setArmourFromFormula(covM[1], covM[2]);
    }
  }
  if (!ef.ablativeFormula) {
    const ablM = body.match(/(?:\+)?(\d+d\d+(?:\s*\+\s*PR)?|\d+\s*[×*]\s*PR|PR\s*[×*]\s*\d+|½\s*PR(?:\s*\(окр\.\s*▲\))?|\bPR\b|T\.b|W\.b|\d+)\s+(?:дополнительн[а-яё]*\s+)?аблативн[а-яё]*\s+ран/i);
    if (ablM) { const f = cleanFormula(ablM[1]); if (isValidFormula(f)) ef.ablativeFormula = f; }
  }
  if (!ef.forceFieldFormula) {
    const ffRe = /((?:не\s*перегружающ[а-яё]*\s+|неперегружа[а-яё]*\s+)?(?:(?:сквозн[а-яё]*\s+)?(?:силов[а-яё]*|чародейск[а-яё]*|колдовск[а-яё]*|защитн[а-яё]*|псионическ[а-яё]*)\s*[-]?\s*(?:сквозн[а-яё]*\s+)?(?:поле|щит(?:[-\s]*(?:купол|дефлектор))?)|сквозн[а-яё]*\s+(?:чародейск[а-яё]*\s+)?щит|щит-купол|поле\s+с\s+рейтингом))[^.;]{0,28}?(?:1\s*-\s*(?:<([^>]+)>|\(([^)]+)\)|(\d+\s*\+\s*\d+\s*[×*]\s*PR|\d+\s*[×*]\s*(?:PR|Cor\.b|W\.b)|(?:PR|Cor\.b|W\.b)\s*[×*]\s*\d+|\bPR\b|\d+))|(?<!\d)(\d{2,3})(?=\s*\/\s*(?:-|\d)))(\s*\/\s*(?:-|[^\s,.;()]+))?(?:\s*(?:\(\s*макс(?:имум)?\.?\s*(?:1\s*-\s*)?(\d+)[^)]*\)|,\s*(?:но\s+)?не\s+выше\s*(?:1\s*-\s*)?(\d+)))?/gi;
    for (const ffM of body.matchAll(ffRe)) {
      const prev = body.slice(Math.max(0, ffM.index - 32), ffM.index);
      if (/игнорир|снижа|штраф|теря|разруш|перезагруз|с\s+активн|против\s+этого/i.test(prev)) continue;
      const prefix = ffM[1] || "";
      let rawExpr = ffM[2] || ffM[3] || ffM[4] || ffM[5] || "";
      // Отбрасываем повествовательные добавки внутри скобок (напр. «PR×5 + 5 за каждого союзника под аурой»)
      rawExpr = rawExpr.replace(/\s*\+\s*\d+\s+за\s+.*$/i, "").trim();
      const cap = ffM[7] || ffM[8] || "";
      const f = applyFormulaCap(rawExpr, cap);
      if (!isValidFormula(f)) continue;
      ef.forceFieldFormula = f;
      if (/дефлектор/i.test(prefix)) ef.shieldType = "deflector";
      else if (/сквозн/i.test(prefix)) ef.shieldType = "penetrating";
      else ef.shieldType = "dome";
      const ovRaw = String(ffM[6] || "").replace(/^\s*\/\s*/, "").trim();
      if (/^\d+$/.test(ovRaw)) ef.overloadThreshold = Number(ovRaw);
      break;
    }
  }
  if (!ef.woundsBonus && !ef.woundsFormula) {
    const wndM = body.match(/\+(\d+\s*[×*]\s*PR|PR\s*[×*]\s*\d+|\bPR\b|\d+)\s+(?:к\s+)?максимальн[а-яё]*\s+(?:количеств[а-яё]*\s+|числ[а-яё]*\s+)?ран/i);
    if (wndM) {
      const f = cleanFormula(wndM[1]);
      if (/^\d+$/.test(f)) ef.woundsBonus = Number(f);
      else if (isValidFormula(f)) ef.woundsFormula = f;
    }
  }
  if (!ef.phenomenaMod) {
    const phM = body.match(/([+-−]\d+)\s+(?:к|на)\s+(?:броск[а-яё]*\s+)?Феномен/i);
    if (phM) ef.phenomenaMod = Number(phM[1].replace("−", "-")) || 0;
  }
  if (!ef.veilDelta) {
    if (/уменьша(?:ет|ют)\s+(?:Вуаль|Завес)/i.test(body)) ef.veilDelta = -1;
    else if (/увеличива(?:ет|ют)\s+(?:Вуаль|Завес)|истонча(?:ет|ют)\s+(?:Вуаль|Завес)/i.test(body)) ef.veilDelta = 1;
  }
  if (!ef.healFormula) {
    const healM = body.match(/(?:восстанавлива(?:ет|ют)|исцеля(?:ет|ют)|излечива(?:ет|ют)|лечит)\s+(?:цели\s+|себе\s+|до\s+)?(?:\+)?(\d+d\d+(?:\s*\+\s*(?:PR\s*[×*]\s*\d+|\d+\s*[×*]\s*PR|PR|W\.b|Успех[а-яё]*|\d+))?|\d+\s*[×*]\s*PR|PR\s*[×*]\s*\d+|\bPR\b|W\.b|Cor\.b|\d+)\s+(?:потерянных\s+|полученных\s+|обычных\s+)?Ран/i);
    if (healM) {
      const f = cleanFormula(healM[1]);
      if (isValidFormula(f)) { ef.healFormula = f; if (ef.targetScope === "enemies") ef.targetScope = "allies"; }
    }
  }
  if (!ef.clearFatigue) {
    const cfPerDos = body.match(/(?:снима(?:ет|ют)|убира(?:ет|ют)|сбрасыва(?:ет|ют))\s+(?:с\s+(?:него|неё|них|цели|союзника|себя)\s+)?по\s+(\d+)\s+уров(?:е?н[а-яё]*)\s+Усталост[иь]?\s+за\s+кажд[а-яё]*\s+Успех/i);
    if (cfPerDos && !/не\s+$/i.test(body.slice(Math.max(0, cfPerDos.index - 6), cfPerDos.index))) {
      const n = Number(cfPerDos[1]) || 1;
      ef.clearFatigue = n === 1 ? "Успехи" : `${n}*Успехи`;
    } else {
      const cfM = body.match(/(?:снима(?:ет|ют)|убира(?:ет|ют)|сбрасыва(?:ет|ют)|избавля(?:ет|ют)(?:ся)?\s+от|исцеля(?:ет|ют)(?:\s+от)?)\s+(?:с\s+(?:него|неё|них|цели|союзника|себя)\s+)?(?:все\s+(?:очки|уровни)\s+|всю\s+|всей\s+|(?:по\s+)?(\d+|PR|½\s*PR(?:\s*\(окр\.\s*▲\))?|Успех[а-яё]*)\s+(?:очк[а-яё]*\s+|уров(?:е?н[а-яё]*)\s+)?)?Усталост/i);
      if (cfM && !/не\s+$/i.test(body.slice(Math.max(0, cfM.index - 6), cfM.index))) {
        if (cfM[1]) { const f = cleanFormula(cfM[1]); if (isValidFormula(f)) ef.clearFatigue = f; }
        else ef.clearFatigue = "all";
      }
    }
  }
  if (/снима(?:ет|ют)|излечива(?:ет|ют)|останавлива(?:ет|ют)|сбрасыва(?:ет|ют)|избавля(?:ет|ют)|выход(?:ит|ят)\s+из/i.test(body)) {
    if (/кровотечен/i.test(body) && /останавлива|снима|излечива|избавл/i.test(body)) addUniqueTag(ef.clearConditions, "bleeding");
    if (/обескровливан|кровоизлиян/i.test(body) && /останавлива|снима|излечива|избавл/i.test(body)) addUniqueTag(ef.clearConditions, "haemorrhaging");
    if (/горен/i.test(body) && /снима|тушит|избавл/i.test(body)) addUniqueTag(ef.clearConditions, "burning");
    if (/отравлен|токсин|яд/i.test(body) && /снима|излечива|очища|избавл/i.test(body)) addUniqueTag(ef.clearConditions, "poisoned");
    if (/оглуш/i.test(body) && /снима|излечива|избавл|сбрасыва/i.test(body)) addUniqueTag(ef.clearConditions, "stunned");
    if (/ступор/i.test(body) && /снима|сбрасыва|избавл|выход(?:ит|ят)\s+из/i.test(body)) addUniqueTag(ef.clearConditions, "stupor");
    if (/бессознательн/i.test(body) && /снима|сбрасыва|избавл/i.test(body)) addUniqueTag(ef.clearConditions, "unconscious");
    if (/беспомощн/i.test(body) && /снима|сбрасыва|избавл/i.test(body)) addUniqueTag(ef.clearConditions, "helpless");
    if (/подавлен/i.test(body) && /снима|сбрасыва|преодолева|избавл/i.test(body)) addUniqueTag(ef.clearConditions, "pinned");
    if (/crippling|калечен/i.test(body) && /снима|излечива|избавл/i.test(body)) addUniqueTag(ef.clearConditions, "crippling");
  }

  // 11f–11g. Страх, Полёт, Скорость, Инициатива, Реакции, Дарованные черты
  const fearM = body.match(/(?:Fear|Страх(?:а|у|ом)?)\s*\(\s*\+?((?:[^()]|\([^()]*\))+)\)/i);
  if (fearM) {
    const f = cleanFormula(fearM[1]);
    const hasAuraTxt = /пройти\s+тест\s+(?:против\s+)?Страх|проверк[а-яё]*\s+Страх|должн[а-яё]*\s+пройти\s+Страх/i.test(body);
    if (/^\d+$/.test(f)) { ef.fearRating = Math.max(ef.fearRating, Number(f)); if (hasAuraTxt) ef.fearAura = true; }
    else if (!ef.fearFormula && isValidFormula(f)) { ef.fearFormula = f; if (hasAuraTxt) ef.fearAura = true; }
  } else if (/тест\s+(?:против\s+)?Страха\s+(\d)/i.test(body)) {
    const fm2 = body.match(/тест\s+(?:против\s+)?Страха\s+(\d)/i);
    ef.fearRating = Math.max(ef.fearRating, Number(fm2[1]) || 1);
    ef.fearAura = true;
  }
  const flyM = body.match(/Flyer\s*\(((?:[^()]|\([^()]*\))+)\)/i);
  if (flyM && !ef.flyerFormula) { const f = cleanFormula(flyM[1]); if (isValidFormula(f)) ef.flyerFormula = f; }
  const initM = body.match(/([+-](?:\d+|PR|½\s*PR(?:\s*\(окр\.\s*▲\))?))\s+к\s+(?:бонусу\s+)?Инициатив/i);
  if (initM && !ef.initMod && !ef.initFormula) {
    const f = cleanFormula(initM[1]);
    if (/^-?\d+$/.test(f)) ef.initMod = Number(f); else if (isValidFormula(f)) ef.initFormula = f;
  }
  const spdM = body.match(/([+-](?:\d+|PR|½\s*PR(?:\s*\(окр\.\s*▲\))?))\s+к\s+(?:скорости|SPD|Передвижен)/i);
  if (spdM && !ef.speedMod && !ef.speedFormula) {
    const f = cleanFormula(spdM[1]);
    if (/^-?\d+$/.test(f)) ef.speedMod = Number(f); else if (isValidFormula(f)) ef.speedFormula = f;
  }
  if (!ef.extraReactions) {
    const rxNum = body.match(/\+(\d+)\s+(?:дополнительн[а-яё]*\s+)?Реакци/i);
    if (rxNum && !/теря(?:ет|ют)|лимит/i.test(body.slice(Math.max(0, rxNum.index - 22), rxNum.index))) {
      ef.extraReactions = Math.max(1, Math.min(5, Number(rxNum[1]) || 1));
    } else if (/(?:получа(?:ет|ют)|даёт|дает|дару(?:ет|ют))[^.;]{0,55}?(?:одн[уа]\s+дополнительн[а-яё]*|доп\.)\s+Реакци/i.test(body)) {
      ef.extraReactions = 1;
    }
  }

  const regenM = body.match(/Regeneration\s*\(((?:[^()]|\([^()]*\))+)\)/i);
  if (regenM && !ef.grantedTraits.includes("Regeneration")) {
    ef.grantedTraits = ef.grantedTraits ? `${ef.grantedTraits}, Regeneration (${regenM[1].trim()})` : `Regeneration (${regenM[1].trim()})`;
  }
  for (const traitName of GRANTED_TRAIT_NAMES) {
    const idx = body.search(new RegExp(`\\b${traitName}\\b`, "i"));
    if (idx < 0 || /игнорир|лиша|теря|снима/i.test(body.slice(Math.max(0, idx - 25), idx))) continue;
    if (!ef.grantedTraits.includes(traitName)) ef.grantedTraits = ef.grantedTraits ? `${ef.grantedTraits}, ${traitName}` : traitName;
  }

  // 11h. Состояния, усталость, порча, безумие цели
  const findResistNear = (idx) => {
    const rm = body.slice(Math.max(0, idx - 65), Math.min(body.length, idx + 65))
      .match(/(?:тест|проверк[а-яё]*|пройти|провал[а-яё]*)\s+(?:на\s+)?([WTSAIPFТСАР])([+-]\d+)/i);
    return rm ? { resistChar: normStat(rm[1]), resistMod: Number(rm[2]) || 0 } : { resistChar: "", resistMod: 0 };
  };
  const findRoundsNear = (idx) => {
    const dm = body.slice(idx, Math.min(body.length, idx + 55))
      .match(/на\s+(\d+d\d+(?:\+\d+)?|PR|½\s*PR(?:\s*\(окр\.\s*▲\))?|Успех[а-яё]*|\d+)\s*(?:Раунд|Ход)/i);
    return dm ? cleanFormula(dm[1]) : "";
  };
  for (const [key, re] of COND_PATTERNS) {
    const m = body.match(re);
    if (!m) continue;
    if (/иммун|игнорир|снима|излечива|защища|псайкер\s+получает|псайкер\s+теряет|при\s+её\s+завершении/i.test(body.slice(Math.max(0, m.index - 45), m.index))) continue;
    const { resistChar, resistMod } = findResistNear(m.index);
    addCondition(ef.inflictConditions, { key, rounds: findRoundsNear(m.index), resistChar, resistMod });
  }
  const fatTgtM = body.match(/цел[иья]\s+получа(?:ет|ют)\s+(\d+d\d+|\d+|PR|T\.b|W\.b)\s+(?:очк[а-яё]*\s+|уровн[а-яё]*\s+)?Усталост/i);
  if (fatTgtM && !ef.fatigueTarget) {
    const f = cleanFormula(fatTgtM[1]);
    if (isValidFormula(f)) { ef.fatigueTarget = f; addCondition(ef.inflictConditions, { key: "fatigued", level: ef.fatigueTarget }); }
  }
  const corTgtM = body.match(/цел[иья]\s+получа(?:ет|ют)\s+(\d+d\d+(?:\+\d+)?|\d+|PR)\s+(?:очк[а-яё]*\s+)?(?:Порчи|Cor)(?![а-яёa-z0-9_])/i);
  if (corTgtM && !ef.corTarget) { const f = cleanFormula(corTgtM[1]); if (isValidFormula(f)) ef.corTarget = f; }
  const insTgtM = body.match(/цел[иья]\s+получа(?:ет|ют)\s+(\d+d\d+(?:\+\d+)?|\d+|PR)\s+(?:очк[а-яё]*\s+)?(?:Безумия|Ins)(?![а-яёa-z0-9_])/i);
  if (insTgtM && !ef.insanityTarget) { const f = cleanFormula(insTgtM[1]); if (isValidFormula(f)) ef.insanityTarget = f; }

  // 11i–11j. Модификаторы тестов (все области, тесты хар-к, встречные, Преимущество/Помеха) и баффы оружия
  for (const [scope, re, label] of TEST_SCOPE_PATTERNS) {
    for (const m of body.matchAll(re)) {
      const ctxAfter = body.slice(m.index + m[0].length, m.index + m[0].length + 32);
      const ctxBefore = body.slice(Math.max(0, m.index - 32), m.index);
      if (/против\s+этой\s+психосил|за\s+кажд[а-яё]*\s+(?:дополнительн|цел|амулет)|Зависимость:/i.test(ctxBefore + " " + ctxAfter)) continue;
      // Не дублируем «атаки» поверх уже распознанной «рукопашной/стрелковой атаки»
      if (scope === "attack" && ef.testMods.some(t => (t.scope === "ws" || t.scope === "bs") && (t.mod || t.formula))) continue;
      const f = applyFormulaCap(m[1], m[2] || m[3]);
      const isNum = /^-?\d+$/.test(f);
      if (!isNum && !isValidFormula(f)) continue;
      const hasTrailAdv = /^\s*,\s*а\s+также\s+Преимуществ/i.test(ctxAfter);
      addTestMod(ef.testMods, { scope, label, mod: isNum ? Number(f) : 0, formula: isNum ? "" : f, adv: hasTrailAdv });
    }
  }
  // Все / любые тесты («+3×PR на любые тесты», «−10 на все её тесты», «+PR ко всем своим тестам», «−10 на тесты (кроме T)»)
  const allTestsRe = new RegExp(`${MOD_EXPR_SRC}${CAP_OPT_SRC}\\s+(?:к|на|ко)\\s+(?:(?:все[а-яё]*|люб[а-яё]*)(?:\\s+(?:сво[а-яё]*|её|его|их))?\\s+(?:тест[а-яё]*|броск[а-яё]*|бросок)|тест[а-яё]*(?=\\s*\\(кроме))${CAP_OPT_SRC}`, "gi");
  for (const m of body.matchAll(allTestsRe)) {
    const after = body.slice(m.index + m[0].length, m.index + m[0].length + 45);
    if (/^\s*(?:на\s+)?(?:WS|BS|Inf|WP|Ag|Int|Per|Fel|[WTSAIPF](?!\.[bв]|[а-яёa-z0-9_])|Скрытност|Stealth|Внимательност|Бдительност|Awareness|Командован|Command|Запугиван|Intimidate|Допрос|Обман|Обаяни|Проницательност|Медик|Medicae|Техно|Tech|Акробат|Атлетик|Карабк|Плаван|Избеган|Уклонен|Уворот|Парирован|Dodge|Parry|Страх|Морал|Подавлен|атак|попадан|стрельб|рукопаш|ближн|социальн|встречн|сопротивлен|Пси|Psyniscience|обнаружен|Lore|Trade|Чувств|Захват|использован|манифестац|(?:её\s+|его\s+)?ремонт|управлени)/i.test(after)) continue;
    const f = applyFormulaCap(m[1], m[2] || m[3]);
    const isNum = /^-?\d+$/.test(f);
    if (!isNum && !isValidFormula(f)) continue;
    addTestMod(ef.testMods, { scope: "all", label: "Все тесты", mod: isNum ? Number(f) : 0, formula: isNum ? "" : f });
  }
  // Встречные тесты («+5×PR на встречные тесты против психосил», «+30 на все встречные тесты против Финты»)
  const oppTestsRe = new RegExp(`${MOD_EXPR_SRC}${CAP_OPT_SRC}\\s+(?:к|на|ко)\\s+(?:все[а-яё]*\\s+)?встречн[а-яё]*\\s+(?:(рукопашн[а-яё]*)\\s+)?тест[а-яё]*([^.;]{0,45})`, "gi");
  for (const m of body.matchAll(oppTestsRe)) {
    const ctxAround = body.slice(Math.max(0, m.index - 35), m.index + m[0].length + 20);
    if (/против\s+этой\s+психосил|суицидальн|социальн/i.test(ctxAround)) continue;
    const tail = `${m[3] || ""} ${m[4] || ""}`;
    const f = applyFormulaCap(m[1], m[2]);
    const isNum = /^-?\d+$/.test(f);
    if (!isNum && !isValidFormula(f)) continue;
    const scope = /рукопаш|финт|давлен|ближн/i.test(tail) ? "ws" : (/напролом|захват|сбит/i.test(tail) ? "s" : "wp");
    addTestMod(ef.testMods, { scope, label: "Встречные тесты", mod: isNum ? Number(f) : 0, formula: isNum ? "" : f });
  }
  // Тесты конкретных характеристик («−2×PR на тесты W», «+5×PR на тесты P», «+3×PR на тесты I, P, W», «−10 на тесты W и F»)
  const charTestRe = new RegExp(`${MOD_EXPR_SRC}${CAP_OPT_SRC}\\s+(?:к|на|ко)\\s+(?:все[а-яё]*\\s+)?(?:тест[а-яё]*|броск[а-яё]*)\\s+(?:на\\s+)?${STAT_LIST_SRC}${CAP_OPT_SRC}`, "gi");
  for (const m of body.matchAll(charTestRe)) {
    const ctxBefore = body.slice(Math.max(0, m.index - 35), m.index);
    const ctxAfter = body.slice(m.index + m[0].length, m.index + m[0].length + 35);
    if (/Зависимость:|против\s+этой\s+психосил|если\s+источником\s+урона/i.test(ctxBefore + " " + ctxAfter)) continue;
    const f = applyFormulaCap(m[1], m[2] || m[4]);
    const isNum = /^-?\d+$/.test(f);
    if (!isNum && !isValidFormula(f)) continue;
    for (const st of parseStatList(m[3])) {
      addTestMod(ef.testMods, { scope: st, label: `Тесты ${st.toUpperCase()}`, mod: isNum ? Number(f) : 0, formula: isNum ? "" : f });
    }
  }
  // Ментальные действия («−PR к любым ментальным действиям», «−20 на все ментальные действия»)
  const mentalRe = new RegExp(`${MOD_EXPR_SRC}${CAP_OPT_SRC}\\s+(?:к|на|ко)\\s+(?:все[а-яё]*\\s+|люб[а-яё]*\\s+)?ментальн[а-яё]*\\s+действ`, "gi");
  for (const m of body.matchAll(mentalRe)) {
    const f = applyFormulaCap(m[1], m[2]);
    const isNum = /^-?\d+$/.test(f);
    if (!isNum && !isValidFormula(f)) continue;
    addTestMod(ef.testMods, { scope: "int", label: "Ментальные действия", mod: isNum ? Number(f) : 0, formula: isNum ? "" : f });
    addTestMod(ef.testMods, { scope: "wp", label: "Ментальные действия", mod: isNum ? Number(f) : 0, formula: isNum ? "" : f });
  }
  // Психотесты (только постоянный бафф/дебафф, исключая бонус к манифестации за подготовку/цели)
  const psyTestRe = new RegExp(`${MOD_EXPR_SRC}${CAP_OPT_SRC}\\s+(?:к|на|ко)\\s+(?:все[а-яё]*\\s+|сво[а-яё]*\\s+)?(?:психотест[а-яё]*|манифестац[а-яё]*\\s+(?:всех|прочих)\\s+психосил)`, "gi");
  for (const m of body.matchAll(psyTestRe)) {
    const ctxAfter = body.slice(m.index + m[0].length, m.index + m[0].length + 45);
    const ctxBefore = body.slice(Math.max(0, m.index - 60), m.index);
    if (/за\s+кажд|каждые\s+\d+|если\s+он\s+в\s+качестве|против\s+этой|амулет|минут|часов|суток|режим/i.test(ctxBefore + " " + ctxAfter)) continue;
    const f = applyFormulaCap(m[1], m[2]);
    const isNum = /^-?\d+$/.test(f);
    if (!isNum && !isValidFormula(f)) continue;
    addTestMod(ef.testMods, { scope: "psy", label: "Психотесты", mod: isNum ? Number(f) : 0, formula: isNum ? "" : f });
  }
  // Преимущество / Помеха по всем областям тестов (исключая отрицания и художественное «тактическое преимущество»)
  const advDisRe = /(Преимуществ[оа]|Помех[ау])\s+(?:на|к|при)\s+([^.;,]{3,65})/gi;
  for (const m of body.matchAll(advDisRe)) {
    const prev = body.slice(Math.max(0, m.index - 28), m.index);
    if (/не\s+получа|теря(?:ет|ют)|лиша(?:ет|ют)|нет\s+$|против\s+свойств/i.test(prev)) continue;
    const isAdv = /^Преимущ/i.test(m[1]);
    const tail = m[2].trim();
    if (/^над\s+|^в\s+силе/i.test(tail)) continue;
    for (const [scope, scRe, scLabel] of ADV_DIS_SCOPES) {
      if (!scRe.test(tail)) continue;
      addTestMod(ef.testMods, {
        scope,
        label: `${isAdv ? "Преимущество" : "Помеха"} (${scLabel})`,
        mod: 0,
        adv: isAdv,
        dis: !isAdv
      });
      break;
    }
  }
  if (sys.powerType === "psychicBlade" || /оружие\s+получа(?:ет|ют)\s+свойство|наделя(?:ет|ют)\s+оружие/i.test(body)) {
    ef.weaponBuff.enabled = true;
    const wbDmg = body.match(/\+(PR\s*[×*]\s*\d+|\d+\s*[×*]\s*PR|PR|½\s*PR(?:\s*\(окр\.\s*▲\))?|\d+)\s+(?:к\s+)?(?:урону|Dmg)/i);
    if (wbDmg && !ef.weaponBuff.damageFormula && !ef.weaponBuff.damageMod) {
      const f = cleanFormula(wbDmg[1]);
      if (/^\d+$/.test(f)) ef.weaponBuff.damageMod = Number(f); else if (isValidFormula(f)) ef.weaponBuff.damageFormula = f;
    }
    const wbPen = body.match(/\+(PR\s*[×*]\s*\d+|\d+\s*[×*]\s*PR|PR|½\s*PR(?:\s*\(окр\.\s*▲\))?|\d+)\s+(?:к\s+)?(?:пробити|Pen)/i);
    if (wbPen && !ef.weaponBuff.penFormula && !ef.weaponBuff.penMod) {
      const f = cleanFormula(wbPen[1]);
      if (/^\d+$/.test(f)) ef.weaponBuff.penMod = Number(f); else if (isValidFormula(f)) ef.weaponBuff.penFormula = f;
    }
    if (!ef.weaponBuff.addProps.length) {
      if (/\bForce\b/i.test(body)) ef.weaponBuff.addProps.push({ key: "force", rating: 0 });
      if (/\bWarp Weapon\b/i.test(body)) ef.weaponBuff.addProps.push({ key: "warpWeapon", rating: 0 });
      if (/\bPower Field\b/i.test(body)) ef.weaponBuff.addProps.push({ key: "powerField", rating: 0 });
      if (/\bSanctified\b/i.test(body)) ef.weaponBuff.addProps.push({ key: "sanctified", rating: 0 });
    }
  }

  // 11k. Специальные теги
  if (/телепорт|переносится\s+мгновенно|шаг\s+сквозь\s+тени/i.test(body)) addUniqueTag(ef.specialTags, "teleport");
  if (sys.powerType === "summon" || /призыва(?:ет|ют)\s+/i.test(body)) addUniqueTag(ef.specialTags, "summon");
  if (/развеива|отменя(?:ет|ют)\s+(?:психосил|эффект|феномен)|Завес/i.test(body)) addUniqueTag(ef.specialTags, "dispel");
  if (/демон[а-яё]*|варп-существ|нестабильност/i.test(body)) addUniqueTag(ef.specialTags, "antiDaemon");
  if (/ксенос/i.test(body)) addUniqueTag(ef.specialTags, "antiXenos");
  if (sys.discipline === "divination" || /прорицан|предвид|аугур|обнаружива/i.test(body)) addUniqueTag(ef.specialTags, "divination");
  if (sys.discipline === "chronomancy" || /стазис|отматыва|времен[а-яё]*\s+петл/i.test(body)) addUniqueTag(ef.specialTags, "time");
  if (/(?<![а-яёa-z0-9_])ПЕ(?![а-яёa-z0-9_])|Звездн[а-яё]*\s+Систем|корабл[а-яё]*|плазменн[а-яё]*\s+двигател/i.test(body + " " + rangeStr)) addUniqueTag(ef.specialTags, "void");
  if (isAura) addUniqueTag(ef.specialTags, "aura");
  if (/контрол[а-яё]*\s+(?:разум|действи)|подчиня(?:ет|ют)|внуша(?:ет|ют)/i.test(body)) addUniqueTag(ef.specialTags, "mindControl");
  if (/невидим|скрыт\s+от\s+взгляд|маскировк/i.test(body)) addUniqueTag(ef.specialTags, "invisibility");
  if (/непоглощаем/i.test(body)) addUniqueTag(ef.specialTags, "unsoakable");
  if (/игнориру[а-яё]*\s+брон/i.test(body)) addUniqueTag(ef.specialTags, "ignoreArmor");
  if (/игнориру[а-яё]*\s+стойкост/i.test(body)) addUniqueTag(ef.specialTags, "ignoreToughness");
  if (/автоматически\s+попада|не\s+требует\s+броска\s+попадан/i.test(body)) addUniqueTag(ef.specialTags, "autoHit");
  if (/воскреша|возвраща(?:ет|ют)\s+к\s+жизни/i.test(body)) addUniqueTag(ef.specialTags, "resurrect");
  if (/психофокус/i.test(body)) addUniqueTag(ef.specialTags, "forceFocus");
  if (/техник|машин[а-яё]*|Haywire|ЭМИ|заклинива/i.test(body)) addUniqueTag(ef.specialTags, "techDisrupt");
  if (sys.discipline === "bloodMagic" || /Кровав[а-яё]*\s+Жертв/i.test(fx)) addUniqueTag(ef.specialTags, "bloodSacrifice");

  // 12. Кураторские переопределения
  const ov = PSY_CURATED_OVERRIDES[power.name];
  if (ov) {
    for (const k of ["duration", "targetMode", "maxTargets", "charDamageStat", "charDamageFormula"]) {
      if (ov[k] !== undefined) sys[k] = ov[k];
    }
    if (Array.isArray(ov.profiles)) sys.profiles = ov.profiles.map(p => ({ ...p }));
    if (Array.isArray(ov.variants)) sys.variants = ov.variants.map(v => ({ ...v }));
    if (ov.effects) {
      for (const [k, v] of Object.entries(ov.effects)) {
        if (k === "weaponBuff" && v && typeof v === "object") {
          ef.weaponBuff = { ...ef.weaponBuff, ...v, addProps: Array.isArray(v.addProps) ? v.addProps.map(x => ({ ...x })) : ef.weaponBuff.addProps };
        } else if (k === "specialTags" && Array.isArray(v)) {
          for (const t of v) addUniqueTag(ef.specialTags, t);
        } else if (Array.isArray(v)) {
          ef[k] = v.map(x => (x && typeof x === "object" ? { ...x } : x));
        } else {
          ef[k] = v;
        }
      }
    }
  }

  // 13. Защита от пустых weaponProps у профилей с propsText
  if (Array.isArray(sys.profiles)) {
    sys.profiles = sys.profiles.map(pr => ({
      ...pr,
      weaponProps: Array.isArray(pr.weaponProps) && pr.weaponProps.length
        ? pr.weaponProps.map(p => ({ ...p }))
        : (pr.propsText ? parsePsyProps(pr.propsText) : [])
    }));
  }

  ef.autoGenerated = true;
  sys.effects = ef;
  power.system = sys;
  return power;
}
