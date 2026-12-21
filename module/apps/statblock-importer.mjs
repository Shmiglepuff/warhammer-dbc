// module/apps/statblock-importer.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Импортёр текстовых статблоков из книг DoomBC / DH / BC / RT / DW в готового
//  актора Foundry (character / daemon / demonPrince / horde) со статами,
//  навыками, оружием, броней, талантами, чертами и психосилами.
//  • `parseDoomBcStatblock(rawText)` и `buildActorCreateDataFromStatblock(...)`
//    — 100% чистые функции (работают в Node-тестах без Foundry).
// ═══════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../constants/skills.mjs";
import { esc } from "../helpers/html.mjs";

const DIALOG_ID = "wh-statblock-importer-modal";

const CHAR_ORDER = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"];

const CHAR_ALIASES = Object.freeze({
  ws:  ["ws", "нр", "бб", "рукопашная", "рукопашный"],
  bs:  ["bs", "нс", "стрельба", "стрелковый"],
  s:   ["s", "str", "с", "сил", "сила"],
  t:   ["t", "tou", "ст", "вын", "стойкость"],
  ag:  ["ag", "agi", "л", "лов", "ловкость"],
  int: ["int", "ин", "инт", "интеллект"],
  per: ["per", "вс", "вос", "восприятие"],
  wp:  ["wp", "св", "вол", "воля"],
  fel: ["fel", "об", "тов", "общительность", "товарищество"],
  inf: ["inf", "вл", "бесч", "влияние", "бесчестие"]
});

const SUPERSCRIPT_MAP = Object.freeze({
  "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4",
  "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9"
});

const UNNATURAL_CHAR_PATTERNS = Object.freeze([
  ["ws",  /(?:unnatural\s+weapon\s*skill|сверхъестественн[а-яё]*\s+(?:навык\s+рукопаш|рукопаш|нр))/i],
  ["bs",  /(?:unnatural\s+ballistic\s*skill|сверхъестественн[а-яё]*\s+(?:навык\s+стрельб|стрельб|нс))/i],
  ["s",   /(?:unnatural\s+strength|сверхъестественн[а-яё]*\s+сил[аыу])/i],
  ["t",   /(?:unnatural\s+toughness|сверхъестественн[а-яё]*\s+(?:стойкост|выносливост))/i],
  ["ag",  /(?:unnatural\s+agility|сверхъестественн[а-яё]*\s+ловкост)/i],
  ["int", /(?:unnatural\s+intelligence|сверхъестественн[а-яё]*\s+интеллект)/i],
  ["per", /(?:unnatural\s+perception|сверхъестественн[а-яё]*\s+восприят)/i],
  ["wp",  /(?:unnatural\s+willpower|сверхъестественн[а-яё]*\s+вол[яи])/i],
  ["fel", /(?:unnatural\s+fellowship|сверхъестественн[а-яё]*\s+(?:товариществ|общительност))/i],
  ["inf", /(?:unnatural\s+influence|сверхъестественн[а-яё]*\s+влиян)/i]
]);

export const SAMPLE_STATBLOCKS = Object.freeze([
  {
    id: "csm",
    label: "Космодесантник Хаоса",
    text: `Космодесантник Повелителей Ночи (Ветеран)
WS 52, BS 46, S ²48, T ²46, Ag 45, Int 38, Per 44, WP 42, Fel 34, Inf 45
Раны: 22
Движение: 5/10/15/30
Броня: Силовая броня Легиона (Голова 8, Тело 10, Руки 8, Ноги 8)
Бесчестие: 3
Навыки: Бдительность +10, Уклонение +10, Запугивание +20, Парирование +10, Скрытность +10, Запретные знания (Адептус Астартес) +10
Таланты: Быстрое Выхватывание, Молниеносная Атака, Страх (1), Свободное Обращение (Болтеры)
Черты: Сверхъестественная Сила (+4), Сверхъестественная Стойкость (+4), Тёмное Зрение, Чёрный Панцирь
Оружие: Болтер Легиона (100 м; О/3/—; 1d10+9 X; Проб. 4; Маг. 24; Разрывное), Цепной меч Легиона (ББ; 1d10+6 R; Проб. 3; Разрывное, Сбалансированное)
Снаряжение: Вокс-бусина, Магнитный пояс, Крак-граната ×2`
  },
  {
    id: "bloodletter",
    label: "Кровопускатель Кхорна",
    text: `Кровопускатель Кхорна (Демон)
WS  BS  S    T    Ag  Int Per WP  Fel Inf
55  20  ²48  ²44  45  28  40  45  20  35
Раны: 16
Движение: 5/10/15/30
Броня: Демоническая аура (Все 4)
Навыки: Атлетика +10, Бдительность +10, Парирование +10, Запугивание +20
Таланты: Яростный Натиск, Бесстрашие, Сокрушительный Удар
Черты: Демонический (4), Из-за Пределов, Страх (2), Сверхъестественная Сила (+2), Сверхъестественная Стойкость (+2), Варп-нестабильность
Оружие: Адский клинок (ББ; 1d10+6 E; Проб. 4; Демоническое, Разрывное)`
  }
]);

function _norm(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[«»"'`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function _decodeSuperscript(str) {
  return String(str || "").replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, ch => SUPERSCRIPT_MAP[ch] ?? ch);
}

/** Разбирает токен характеристики: "²48", "48(2)", "48 (+4)", "48/2" → { base, unnatural }. */
function _parseCharToken(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  // Ведущие надстрочные цифры: ²48
  const supM = s.match(/^([⁰¹²³⁴⁵⁶⁷⁸⁹]+)\s*(\d{1,3})$/);
  if (supM) {
    return { base: Math.min(150, Number(supM[2]) || 0), unnatural: Math.max(0, Number(_decodeSuperscript(supM[1])) || 0) };
  }
  // Формат "48(2)" / "48 (+4)" / "48 [2]"
  const brM = s.match(/^(\d{1,3})\s*[([]\s*\+?(\d{1,2})\s*[)\]]$/);
  if (brM) {
    return { base: Math.min(150, Number(brM[1]) || 0), unnatural: Math.max(0, Number(brM[2]) || 0) };
  }
  // Просто число "45"
  const numM = s.match(/^(\d{1,3})$/);
  if (numM) {
    return { base: Math.min(150, Number(numM[1]) || 0), unnatural: 0 };
  }
  return null;
}

/** Умное разбиение списка по запятым/точкам с запятой, игнорируя разделители внутри скобок. */
function _splitListSmart(text) {
  const out = [];
  let cur = "";
  let depth = 0;
  for (const ch of String(text || "")) {
    if (ch === "(" || ch === "[" || ch === "«") depth++;
    else if ((ch === ")" || ch === "]" || ch === "»") && depth > 0) depth--;
    if ((ch === "," || ch === ";" || ch === "\n") && depth === 0) {
      const piece = cur.trim();
      if (piece) out.push(piece);
      cur = "";
    } else {
      cur += ch;
    }
  }
  const tail = cur.trim();
  if (tail) out.push(tail);
  return out;
}

const SECTION_PATTERNS = [
  ["wounds",    /^(?:раны|wounds|здоровье|хп|hp)\s*[:—–-]\s*(.+)$/i],
  ["magnitude", /^(?:магнитуда|magnitude|численность\s+орды)\s*[:—–-]\s*(.+)$/i],
  ["movement",  /^(?:движение|скорость|movement|move)\s*[:—–-]\s*(.+)$/i],
  ["armor",     /^(?:броня|доспех|armou?r)\s*[:—–-]\s*(.+)$/i],
  ["fate",      /^(?:очки\s+судьбы|судьба|fate(?:\s+points?)?|очки\s+бесчестия|бесчестие|infamy(?:\s+points?)?)\s*[:—–-]\s*(.+)$/i],
  ["psyRating", /^(?:пси[- ]?рейтинг|psy\s*rating|pr)\s*[:—–-]\s*(.+)$/i],
  ["size",      /^(?:размер|size)\s*[:—–-]\s*(.+)$/i],
  ["skills",    /^(?:навыки|умения|skills)\s*[:—–-]\s*(.*)$/i],
  ["talents",   /^(?:таланты|talents)\s*[:—–-]\s*(.*)$/i],
  ["traits",    /^(?:черты|трейты|особенности|traits)\s*[:—–-]\s*(.*)$/i],
  ["psyPowers", /^(?:психосилы|психические\s+силы|psychic\s+powers|powers)\s*[:—–-]\s*(.*)$/i],
  ["weapons",   /^(?:оружие|вооружение|weapons|attacks)\s*[:—–-]\s*(.*)$/i],
  ["gear",      /^(?:снаряжение|экипировка|инвентарь|gear|equipment)\s*[:—–-]\s*(.*)$/i],
  ["notes",     /^(?:заметки|описание|примечания|notes|special\s+rules)\s*[:—–-]\s*(.*)$/i]
];

function _parseArmorLine(raw) {
  const s = String(raw || "").trim();
  const zones = { head: 0, body: 0, rightArm: 0, leftArm: 0, rightLeg: 0, leftLeg: 0 };
  if (!s) return { name: "", zones, any: false };

  const nameMatch = s.match(/^([^(0-9]+?)(?:\s*\(|\s+\d|$)/);
  const name = (nameMatch?.[1] || "").replace(/[:—–-]\s*$/, "").trim();

  // "Все 8" / "All 8" / "All: 6"
  const allM = s.match(/(?:все|all|везде)\s*[:=]?\s*(\d{1,2})/i);
  if (allM) {
    const v = Number(allM[1]) || 0;
    for (const k of Object.keys(zones)) zones[k] = v;
    return { name: name || "Броня", zones, any: v > 0 };
  }

  // "8/9/8/8" (Голова/Тело/Руки/Ноги) или "8/9/8/8/8/8"
  const slashM = s.match(/(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{1,2})\s*\/\s*(\d{1,2}))?/);
  if (slashM) {
    zones.head = Number(slashM[1]) || 0;
    zones.body = Number(slashM[2]) || 0;
    zones.rightArm = Number(slashM[3]) || 0;
    zones.leftArm = Number(slashM[5] ? slashM[4] : slashM[3]) || 0;
    zones.rightLeg = Number(slashM[5] ? slashM[5] : slashM[4]) || 0;
    zones.leftLeg = Number(slashM[6] ? slashM[6] : zones.rightLeg) || 0;
    return { name: name || "Броня", zones, any: true };
  }

  // Именованные зоны: "Голова 8, Тело 10, Руки 8, Ноги 8" / "Head 6, Body 8, Arms 6, Legs 6"
  const headM = s.match(/(?:голова|head)\s*[:=]?\s*(\d{1,2})/i);
  const bodyM = s.match(/(?:тело|торс|корпус|body)\s*[:=]?\s*(\d{1,2})/i);
  const armsM = s.match(/(?:руки|arms?)\s*[:=]?\s*(\d{1,2})/i);
  const legsM = s.match(/(?:ноги|legs?)\s*[:=]?\s*(\d{1,2})/i);
  if (headM || bodyM || armsM || legsM) {
    zones.head = Number(headM?.[1]) || 0;
    zones.body = Number(bodyM?.[1]) || 0;
    zones.rightArm = zones.leftArm = Number(armsM?.[1]) || 0;
    zones.rightLeg = zones.leftLeg = Number(legsM?.[1]) || 0;
    return { name: name || "Броня", zones, any: true };
  }

  // Одиночное число в строке брони
  const singleM = s.match(/(\d{1,2})/);
  if (singleM) {
    const v = Number(singleM[1]) || 0;
    for (const k of Object.keys(zones)) zones[k] = v;
    return { name: name || "Броня", zones, any: v > 0 };
  }
  return { name: name || s, zones, any: false };
}

function _parseSkillEntry(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  const bonusM = s.match(/\+\s*(10|20|30|0)\b/);
  const bonus = bonusM ? Number(bonusM[1]) : 0;
  const rank = bonus >= 30 ? "veteran" : bonus >= 20 ? "experienced" : bonus >= 10 ? "trained" : "known";
  const withoutBonus = s.replace(/\s*\+\s*(?:10|20|30|0)\b.*$/, "").trim();
  const specM = withoutBonus.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  const baseName = (specM ? specM[1] : withoutBonus).trim();
  const specialty = specM ? specM[2].trim() : "";
  const needle = _norm(baseName);

  for (const [key, def] of Object.entries(SKILLS_DEF)) {
    if (_norm(def.label) === needle || _norm(def.en) === needle || _norm(key) === needle) {
      return { kind: "single", key, label: def.label, rank, bonus, raw: s };
    }
  }
  for (const [key, def] of Object.entries(GROUP_SKILLS_DEF)) {
    if (_norm(def.label) === needle || _norm(def.en) === needle || _norm(key) === needle) {
      return { kind: "group", key, label: def.label, specialty: specialty || "Общее", rank, bonus, raw: s };
    }
  }
  return { kind: "unknown", key: "", label: baseName, specialty, rank, bonus, raw: s };
}

function _parseWeaponEntry(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  const m = s.match(/^([^(]+?)(?:\s*\(([^)]+)\))?$/);
  const name = (m?.[1] || s).trim();
  const inner = (m?.[2] || "").trim();
  const out = {
    name,
    weaponClass: "melee",
    range: "",
    rof: "",
    damage: "1d10+3",
    damageType: "I",
    penetration: 0,
    clipMax: 0,
    reload: "",
    propsText: "",
    raw: s
  };
  if (!inner) {
    if (/болт|лаз|плазм|мельт|стаб|авто|винтов|пистол|пул|ружь|bolter|lasgun|plasma|melta|pistol|rifle/i.test(name)) {
      out.weaponClass = /пистол|pistol/i.test(name) ? "pistol" : "basic";
    }
    return out;
  }

  const parts = inner.split(";").map(p => p.trim()).filter(Boolean);
  const leftoverProps = [];
  for (const p of parts) {
    if (/^(?:бб|melee|ближн)/i.test(p)) {
      out.weaponClass = "melee";
      continue;
    }
    if (/^\d+\s*(?:м|m)\b/i.test(p)) {
      out.range = p.replace(/\s*m\b/i, " м");
      if (out.weaponClass === "melee") out.weaponClass = /пистол|pistol/i.test(name) ? "pistol" : "basic";
      continue;
    }
    if (/^[оsс\d-]+\s*\/\s*[\d—-]+\s*\/\s*[\d—-]+$/i.test(p)) {
      out.rof = p;
      if (out.weaponClass === "melee") out.weaponClass = /пистол|pistol/i.test(name) ? "pistol" : "basic";
      continue;
    }
    const dmgM = p.match(/^(\d+d\d+(?:\s*[+-]\s*\d+)?)\s*([IERXУЭРВ])?$/i);
    if (dmgM) {
      out.damage = dmgM[1].replace(/\s+/g, "");
      const dt = String(dmgM[2] || "I").toUpperCase();
      out.damageType = ({ "У": "I", "Э": "E", "Р": "R", "В": "X" }[dt] || dt);
      continue;
    }
    const penM = p.match(/^(?:проб\.?|pen\.?)\s*[:=]?\s*(\d+)$/i);
    if (penM) {
      out.penetration = Number(penM[1]) || 0;
      continue;
    }
    const clipM = p.match(/^(?:маг\.?|обойм[аы]?\.?|clip)\s*[:=]?\s*(\d+)$/i);
    if (clipM) {
      out.clipMax = Number(clipM[1]) || 0;
      continue;
    }
    const relM = p.match(/^(?:перезар\.?|reload|rld)\s*[:=]?\s*(.+)$/i);
    if (relM) {
      out.reload = relM[1].trim();
      continue;
    }
    leftoverProps.push(p);
  }
  out.propsText = leftoverProps.join(", ");
  return out;
}

/**
 * Разбирает текстовый статблок DoomBC / DH / BC / RT / DW в структурированный объект.
 * 100% чистая функция без зависимости от Foundry globals.
 */
export function parseDoomBcStatblock(rawText) {
  const text = String(rawText || "").replace(/\r\n?/g, "\n").trim();
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);

  const chars = {};
  for (const k of CHAR_ORDER) chars[k] = { base: 30, unnatural: 0 };

  const result = {
    name: "Новый Противник",
    actorType: "character",
    race: "human",
    alignment: "heretic",
    patronGod: "",
    characteristics: chars,
    parsedCharCount: 0,
    wounds: 12,
    magnitude: 0,
    movement: { halfMove: 3, move: 6, charge: 9, run: 18 },
    armor: { name: "", zones: { head: 0, body: 0, rightArm: 0, leftArm: 0, rightLeg: 0, leftLeg: 0 }, any: false },
    fate: 0,
    psyRating: 0,
    size: 4,
    skills: [],
    talents: [],
    traits: [],
    psyPowers: [],
    weapons: [],
    gear: [],
    notes: ""
  };
  if (!lines.length) return result;

  // 1. Имя из первой строки (если это не строка заголовка таблицы и не ключ-значение)
  const first = lines[0];
  const explicitName = first.match(/^(?:имя|название|name)\s*[:—–-]\s*(.+)$/i);
  if (explicitName) {
    result.name = explicitName[1].trim();
  } else if (!/^(?:ws|нр|раны|wounds|навыки|skills)\b/i.test(first)) {
    result.name = first.replace(/^#+\s*/, "").trim();
  }

  // 2. Автоопределение типа актёра, расы и бога Хаоса по всему тексту
  const fullLow = _norm(text);
  if (/демон[- ]?принц|daemon\s*prince/i.test(fullLow)) {
    result.actorType = "demonPrince";
  } else if (/(?:^|[^а-яё])орда(?=$|[^а-яё])|\bhorde\b|магнитуда|magnitude/i.test(fullLow)) {
    result.actorType = "horde";
  } else if (/демон(?=$|[^а-яё])|кровопускател|чумонос|демонет|розов[а-яё]*\s+ужас|варп[- ]?нестабильност|daemonic\s*\(|\bdaemon\b/i.test(fullLow)) {
    result.actorType = "daemon";
  }

  if (/астартес|космодесант|черн[а-яё]*\s+панцир|повелител[а-яё]*\s+ночи|space\s*marine|astartes|black\s*carapace/i.test(fullLow)) {
    result.race = "astartes";
  } else if (/друкхари|темн[а-яё]*\s+эльдар|drukhari/i.test(fullLow)) {
    result.race = "drukhari";
  } else if (/арлекин|harlequin/i.test(fullLow)) {
    result.race = "harlequin";
  } else if (/аэльдари|эльдар|aeldari|eldar/i.test(fullLow)) {
    result.race = "azuriane";
  }

  if (/кхорн|khorne|кровопускател|bloodletter/i.test(fullLow)) result.patronGod = "khorne";
  else if (/нургл|nurgle|чумонос|plaguebearer/i.test(fullLow)) result.patronGod = "nurgle";
  else if (/тзинч|tzeentch/i.test(fullLow)) result.patronGod = "tzeentch";
  else if (/слаанеш|slaanesh|демонет/i.test(fullLow)) result.patronGod = "slaanesh";

  if (/инквизиц|имперск[а-яё]*\s+гвард|комиссар|сестр[аы]\s+битв|лоялист|inquisit|imperial\s+guard/i.test(fullLow) && !result.patronGod) {
    result.alignment = "loyalist";
  }

  // 3. Парсинг характеристик: (а) двухстрочная таблица "WS BS S T ..." + значения; (б) пары "WS 55"
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const headerTokens = ln.split(/[\s|,;]+/).filter(Boolean);
    const matchedCols = [];
    for (const tok of headerTokens) {
      const lowTok = _norm(tok).replace(/[:.]/g, "");
      const found = CHAR_ORDER.find(k => CHAR_ALIASES[k].includes(lowTok));
      if (found) matchedCols.push(found);
    }
    if (matchedCols.length >= 6 && lines[i + 1]) {
      const valTokens = lines[i + 1].match(/[⁰¹²³⁴⁵⁶⁷⁸⁹]*\d{1,3}(?:\s*[([]\+?\d{1,2}[)\]])?/g) || [];
      if (valTokens.length >= 6) {
        matchedCols.forEach((k, idx) => {
          const parsed = _parseCharToken(valTokens[idx]);
          if (parsed) {
            chars[k] = parsed;
            result.parsedCharCount++;
          }
        });
        break;
      }
    }
  }

  if (result.parsedCharCount < 5) {
    for (const key of CHAR_ORDER) {
      const alts = CHAR_ALIASES[key].map(a => a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
      const re = new RegExp(`(?:^|[\\s,;(|])(?:${alts})\\s*[:=]?\\s*([⁰¹²³⁴⁵⁶⁷⁸⁹]*\\d{1,3}(?:\\s*[([]\\+?\\d{1,2}[)\\]])?)(?=$|[\\s,;)|])`, "i");
      const m = text.match(re);
      if (m) {
        const parsed = _parseCharToken(m[1]);
        if (parsed) {
          chars[key] = parsed;
          result.parsedCharCount++;
        }
      }
    }
  }

  // 4. Разбор секций (Раны, Броня, Навыки, Таланты, Черты, Психосилы, Оружие, Снаряжение)
  const buckets = { skills: [], talents: [], traits: [], psyPowers: [], weapons: [], gear: [], notes: [] };
  let activeListBucket = "";

  for (let i = 1; i < lines.length; i++) {
    const ln = lines[i];
    let matchedSection = false;
    for (const [secKey, re] of SECTION_PATTERNS) {
      const m = ln.match(re);
      if (!m) continue;
      matchedSection = true;
      const val = (m[1] || "").trim();
      if (secKey === "wounds") {
        const num = val.match(/\d+/);
        if (num) result.wounds = Math.max(1, Number(num[0]));
        activeListBucket = "";
      } else if (secKey === "magnitude") {
        const num = val.match(/\d+/);
        if (num) result.magnitude = Math.max(1, Number(num[0]));
        activeListBucket = "";
      } else if (secKey === "movement") {
        const nums = val.match(/\d+/g);
        if (nums && nums.length >= 4) {
          result.movement = { halfMove: Number(nums[0]), move: Number(nums[1]), charge: Number(nums[2]), run: Number(nums[3]) };
        } else if (nums && nums.length >= 1) {
          const b = Number(nums[0]);
          result.movement = { halfMove: b, move: b * 2, charge: b * 3, run: b * 6 };
        }
        activeListBucket = "";
      } else if (secKey === "armor") {
        result.armor = _parseArmorLine(val);
        activeListBucket = "";
      } else if (secKey === "fate") {
        const num = val.match(/\d+/);
        if (num) result.fate = Math.max(0, Number(num[0]));
        activeListBucket = "";
      } else if (secKey === "psyRating") {
        const num = val.match(/\d+/);
        if (num) result.psyRating = Math.max(0, Number(num[0]));
        activeListBucket = "";
      } else if (secKey === "size") {
        const num = val.match(/\d+/);
        if (num) result.size = Math.max(1, Math.min(10, Number(num[0])));
        activeListBucket = "";
      } else {
        activeListBucket = secKey;
        if (val) buckets[secKey].push(val);
      }
      break;
    }
    if (!matchedSection && activeListBucket && /^[-•*]\s+/.test(ln)) {
      buckets[activeListBucket].push(ln.replace(/^[-•*]\s+/, "").trim());
    }
  }

  result.skills = _splitListSmart(buckets.skills.join(", ")).map(_parseSkillEntry).filter(Boolean);
  result.talents = _splitListSmart(buckets.talents.join(", ")).map(t => {
    const m = t.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
    return { name: (m ? m[1] : t).trim(), specialization: m ? m[2].trim() : "", raw: t };
  });
  result.traits = _splitListSmart(buckets.traits.join(", ")).map(t => {
    const m = t.match(/^(.+?)\s*\(\+?(\d+)\)\s*$/);
    return { name: (m ? m[1] : t).trim(), rating: m ? Number(m[2]) : 0, hasRating: Boolean(m), raw: t };
  });
  result.psyPowers = _splitListSmart(buckets.psyPowers.join(", "));
  result.weapons = _splitListSmart(buckets.weapons.join(", ")).map(_parseWeaponEntry).filter(Boolean);
  result.gear = _splitListSmart(buckets.gear.join(", ")).map(g => {
    const qm = g.match(/^(.+?)\s*[×x*]\s*(\d+)$/i);
    return { name: (qm ? qm[1] : g).trim(), quantity: qm ? Math.max(1, Number(qm[2])) : 1 };
  });
  result.notes = buckets.notes.join("\n").trim();

  // Синхронизируем Сверхъестественные Характеристики из списка черт, если в таблице они не были указаны
  for (const tr of result.traits) {
    if (!tr.rating) continue;
    for (const [ck, re] of UNNATURAL_CHAR_PATTERNS) {
      if (re.test(tr.name) && chars[ck].unnatural < tr.rating) {
        chars[ck].unnatural = tr.rating;
      }
    }
  }

  // Если не указано Движение, рассчитываем базовое по Ag.b
  const agBonus = Math.floor((chars.ag.base || 30) / 10) + (chars.ag.unnatural || 0);
  if (!/движение|скорость|movement|move/i.test(text) && agBonus > 0) {
    result.movement = { halfMove: agBonus, move: agBonus * 2, charge: agBonus * 3, run: agBonus * 6 };
  }

  return result;
}

function _matchFromLibrary(name, list) {
  if (!Array.isArray(list) || !list.length) return null;
  const needle = _norm(name);
  if (!needle) return null;
  return list.find(e => _norm(e?.name) === needle || _norm(e?.en) === needle)
    || list.find(e => _norm(e?.name).includes(needle) || needle.includes(_norm(e?.name)))
    || null;
}

/**
 * Превращает результат `parseDoomBcStatblock` в готовые `{ actorData, items, summary }`
 * для `Actor.create(...)` в Foundry VTT.
 */
export function buildActorCreateDataFromStatblock(parsed, { actorTypeOverride = "", libraries = {} } = {}) {
  const type = actorTypeOverride || parsed?.actorType || "character";
  const items = [];
  const summary = { matchedLibrary: 0, customCreated: 0 };

  const charSystem = {};
  for (const k of CHAR_ORDER) {
    const c = parsed?.characteristics?.[k] || { base: 30, unnatural: 0 };
    if (type === "horde" && k === "inf") continue;
    charSystem[k] = {
      base: Number(c.base) || 30,
      advance: 0,
      ...(type !== "horde" ? { unnatural: Number(c.unnatural) || 0 } : {})
    };
  }

  const skillsSystem = {};
  const groupSkillsSystem = {};
  for (const sk of (parsed?.skills || [])) {
    if (sk.kind === "single" && sk.key) {
      skillsSystem[sk.key] = { rank: sk.rank, misc: 0 };
    } else if (sk.kind === "group" && sk.key) {
      groupSkillsSystem[sk.key] ??= [];
      groupSkillsSystem[sk.key].push({ name: sk.specialty || "Общее", rank: sk.rank, misc: 0 });
    }
  }

  // Броня
  if (parsed?.armor?.any) {
    const z = parsed.armor.zones;
    const isPA = /силов|power\s*armou?r/i.test(parsed.armor.name || "");
    items.push({
      name: parsed.armor.name || "Броня",
      type: "armor",
      system: {
        equipped: true,
        armorType: isPA ? "power" : "flak",
        ap: { ...z }
      }
    });
    summary.customCreated++;
  }

  // Оружие
  for (const w of (parsed?.weapons || [])) {
    const libHit = _matchFromLibrary(w.name, libraries.weapons);
    if (libHit) {
      items.push({
        name: libHit.name || w.name,
        type: "weapon",
        system: { ...(libHit.system || libHit), equipped: true }
      });
      summary.matchedLibrary++;
    } else {
      items.push({
        name: w.name,
        type: "weapon",
        system: {
          equipped: true,
          weaponClass: w.weaponClass || "melee",
          range: w.range || "",
          rof: w.rof || "",
          damage: w.damage || "1d10+3",
          damageType: w.damageType || "I",
          penetration: Number(w.penetration) || 0,
          clip: { value: Number(w.clipMax) || 0, max: Number(w.clipMax) || 0 },
          reload: w.reload || "",
          description: w.propsText || ""
        }
      });
      summary.customCreated++;
    }
  }

  // Таланты
  for (const t of (parsed?.talents || [])) {
    const libHit = _matchFromLibrary(t.name, libraries.talents);
    if (libHit) {
      items.push({
        name: libHit.name || t.name,
        type: "talent",
        system: {
          tier: Number(libHit.tier) || 1,
          specialization: t.specialization || libHit.specialization || "",
          benefit: libHit.benefit || libHit.description || ""
        }
      });
      summary.matchedLibrary++;
    } else {
      items.push({
        name: t.name,
        type: "talent",
        system: { tier: 1, specialization: t.specialization || "", benefit: "" }
      });
      summary.customCreated++;
    }
  }

  // Черты
  for (const tr of (parsed?.traits || [])) {
    const libHit = _matchFromLibrary(tr.name, libraries.traits);
    if (libHit) {
      items.push({
        name: libHit.name || tr.name,
        type: "trait",
        system: {
          hasRating: Boolean(tr.hasRating || libHit.hasRating),
          rating: tr.hasRating ? tr.rating : (Number(libHit.rating) || 0),
          benefit: libHit.benefit || libHit.description || ""
        }
      });
      summary.matchedLibrary++;
    } else {
      items.push({
        name: tr.name,
        type: "trait",
        system: { hasRating: Boolean(tr.hasRating), rating: Number(tr.rating) || 0, benefit: "" }
      });
      summary.customCreated++;
    }
  }

  // Психосилы
  for (const pName of (parsed?.psyPowers || [])) {
    const libHit = _matchFromLibrary(pName, libraries.psyPowers);
    items.push({
      name: libHit?.name || pName,
      type: "psychicPower",
      system: libHit ? { ...(libHit.system || libHit) } : { discipline: "telepathy", action: "half", effect: "" }
    });
    if (libHit) summary.matchedLibrary++; else summary.customCreated++;
  }

  // Снаряжение
  for (const g of (parsed?.gear || [])) {
    items.push({
      name: g.name,
      type: "gear",
      system: { quantity: Number(g.quantity) || 1 }
    });
    summary.customCreated++;
  }

  let actorSystem;
  if (type === "horde") {
    const mag = Math.max(10, Number(parsed?.magnitude || parsed?.wounds) || 30);
    actorSystem = {
      speciesName: parsed?.name || "Орда",
      characteristics: charSystem,
      magnitude: { value: mag, start: mag },
      absorption: Number(parsed?.armor?.zones?.body) || 0,
      movement: { ...(parsed?.movement || {}) },
      traits: (parsed?.traits || []).map(t => t.raw).join(", "),
      notes: parsed?.notes || ""
    };
  } else {
    const wnd = Math.max(1, Number(parsed?.wounds) || 12);
    actorSystem = {
      race: parsed?.race || "human",
      alignment: parsed?.alignment || "heretic",
      patronGod: parsed?.patronGod || "",
      ...(type === "daemon" || type === "demonPrince" ? { allegiance: parsed?.patronGod || "undivided", isDaemon: true } : {}),
      characteristics: charSystem,
      wounds: { value: wnd, max: wnd, critical: 0 },
      fate: { value: Number(parsed?.fate) || 0, max: Number(parsed?.fate) || 0 },
      movement: { ...(parsed?.movement || {}) },
      size: Number(parsed?.size) || 4,
      skills: skillsSystem,
      groupSkills: groupSkillsSystem,
      isPsyker: Boolean((parsed?.psyRating || 0) > 0 || (parsed?.psyPowers || []).length > 0),
      psyker: { rating: Number(parsed?.psyRating) || ((parsed?.psyPowers || []).length ? 3 : 0), class: "unbound" },
      notes: parsed?.notes || ""
    };
  }

  return {
    actorData: {
      name: parsed?.name || "Импортированный Актор",
      type,
      system: actorSystem,
      items
    },
    items,
    summary
  };
}

async function _loadSystemLibraries() {
  const [tMod, trMod, pMod] = await Promise.all([
    import("../constants/talents-library.mjs").catch(() => null),
    import("../constants/traits-library.mjs").catch(() => null),
    import("../constants/psychic-powers-library.mjs").catch(() => null)
  ]);
  let weapons = [];
  try {
    const pack = globalThis.game?.packs?.get?.("warhammer-dbc.weapons");
    if (pack?.getDocuments) {
      const docs = await pack.getDocuments();
      weapons = docs.map(d => ({ name: d.name, system: foundry.utils?.deepClone ? foundry.utils.deepClone(d.system) : { ...(d.system || {}) } }));
    }
  } catch { /* ignore */ }
  return {
    weapons,
    talents: Array.isArray(tMod?.TALENTS_LIBRARY) ? tMod.TALENTS_LIBRARY : [],
    traits: Array.isArray(trMod?.TRAITS_LIBRARY) ? trMod.TRAITS_LIBRARY : [],
    psyPowers: Array.isArray(pMod?.PSYCHIC_POWERS_LIBRARY) ? pMod.PSYCHIC_POWERS_LIBRARY : []
  };
}

function _renderPreviewHtml(parsed, typeOverride) {
  const effType = typeOverride || parsed.actorType;
  const typeNames = { character: "Персонаж / NPC", daemon: "Демон Варпа", demonPrince: "Демон-Принц", horde: "Орда" };
  const statCells = CHAR_ORDER.map(k => {
    const c = parsed.characteristics[k];
    const un = c.unnatural > 0 ? `<sup>${c.unnatural}</sup>` : "";
    return `<div class="wh-si-stat"><small>${esc(CHARACTERISTICS[k]?.abbr || k.toUpperCase())}</small><b>${un}${c.base}</b></div>`;
  }).join("");
  const z = parsed.armor.zones;
  const armorStr = parsed.armor.any ? `${esc(parsed.armor.name)} (${z.head}/${z.body}/${z.rightArm}/${z.rightLeg})` : "нет";

  return `
    <div class="wh-si-phead">
      <strong>${esc(parsed.name)}</strong>
      <span class="wh-si-badge">${esc(typeNames[effType] || effType)}</span>
      ${parsed.patronGod ? `<span class="wh-si-badge is-chaos">${esc(parsed.patronGod.toUpperCase())}</span>` : ""}
    </div>
    <div class="wh-si-stats">${statCells}</div>
    <div class="wh-si-meta">
      <span><b>${effType === "horde" ? "Магнитуда" : "Раны"}:</b> ${effType === "horde" ? (parsed.magnitude || parsed.wounds) : parsed.wounds}</span>
      <span><b>Броня:</b> ${armorStr}</span>
      <span><b>Движ.:</b> ${parsed.movement.halfMove}/${parsed.movement.move}/${parsed.movement.charge}/${parsed.movement.run}</span>
      ${parsed.psyRating ? `<span><b>PR:</b> ${parsed.psyRating}</span>` : ""}
    </div>
    <div class="wh-si-lists">
      <div><b>Навыки (${parsed.skills.length}):</b> ${parsed.skills.map(s => esc(`${s.label}${s.specialty ? ` (${s.specialty})` : ""}${s.bonus ? ` +${s.bonus}` : ""}`)).join(", ") || "—"}</div>
      <div><b>Оружие (${parsed.weapons.length}):</b> ${parsed.weapons.map(w => esc(`${w.name} (${w.damage}${w.damageType}, Проб. ${w.penetration})`)).join("; ") || "—"}</div>
      <div><b>Таланты (${parsed.talents.length}):</b> ${parsed.talents.map(t => esc(t.raw)).join(", ") || "—"}</div>
      <div><b>Черты (${parsed.traits.length}):</b> ${parsed.traits.map(t => esc(t.raw)).join(", ") || "—"}</div>
      ${parsed.psyPowers.length ? `<div><b>Психосилы (${parsed.psyPowers.length}):</b> ${parsed.psyPowers.map(esc).join(", ")}</div>` : ""}
      ${parsed.gear.length ? `<div><b>Снаряжение (${parsed.gear.length}):</b> ${parsed.gear.map(g => esc(`${g.name}${g.quantity > 1 ? ` ×${g.quantity}` : ""}`)).join(", ")}</div>` : ""}
    </div>`;
}

/** Открывает интерактивный импортёр статблоков DoomBC (ГМ). */
export function openStatblockImporter({ initialText = "" } = {}) {
  if (!globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.("Импорт статблоков доступен только Ведущему (ГМ).");
    return null;
  }
  if (typeof document === "undefined" || !document.body) return null;

  document.getElementById(DIALOG_ID)?.remove();
  const dlg = document.createElement("dialog");
  dlg.id = DIALOG_ID;
  dlg.className = "warhammer-dbc wh-si-dialog";
  dlg.innerHTML = `
    <style>
      #${DIALOG_ID} { width: min(980px, 94vw); max-height: 90vh; padding: 0; border: 1.5px solid var(--cs-rim, #c49c4e); background: var(--cs-bg-0, #0a0d0e); color: var(--cs-ink, #e6dcc6); border-radius: 3px; box-shadow: 0 22px 60px rgba(0,0,0,.78); overflow: hidden; }
      #${DIALOG_ID}::backdrop { background: rgba(0,0,0,.68); backdrop-filter: blur(2px); }
      .wh-si-wrap { display: flex; flex-direction: column; max-height: 90vh; font-family: var(--cs-f-ui, sans-serif); }
      .wh-si-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; background: linear-gradient(180deg, rgba(196,156,78,.16), rgba(0,0,0,.35)); border-bottom: 1px solid var(--cs-line, rgba(196,156,78,.34)); }
      .wh-si-head h3 { margin: 0; font-family: var(--cs-f-title, Georgia, serif); font-size: 16px; color: var(--cs-rim-hi, #f0d48a); letter-spacing: .04em; text-transform: uppercase; }
      .wh-si-samples { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
      .wh-si-btn { padding: 4px 10px; border: 1px solid var(--cs-line, rgba(196,156,78,.45)); background: rgba(20,24,26,.9); color: var(--cs-ink-hi, #f6edd6); border-radius: 2px; font-size: 12px; cursor: pointer; }
      .wh-si-btn:hover { border-color: var(--cs-rim-hi, #f0d48a); filter: brightness(1.15); }
      .wh-si-btn.is-primary { background: #5e1c1b; border-color: #d9ba73; font-weight: 700; }
      .wh-si-grid { display: grid; grid-template-columns: 1.05fr 0.95fr; gap: 12px; padding: 12px 14px; overflow-y: auto; flex: 1 1 auto; }
      @media (max-width: 760px) { .wh-si-grid { grid-template-columns: 1fr; } }
      .wh-si-ta { width: 100%; min-height: 320px; resize: vertical; padding: 10px; background: rgba(4,7,8,.92); color: var(--cs-ink-hi, #f6edd6); border: 1px solid var(--cs-line, rgba(196,156,78,.36)); border-radius: 2px; font-family: ui-monospace, Consolas, monospace; font-size: 12.5px; line-height: 1.42; }
      .wh-si-preview { padding: 10px 12px; background: rgba(10,14,15,.85); border: 1px solid var(--cs-line, rgba(196,156,78,.32)); border-radius: 2px; display: flex; flex-direction: column; gap: 9px; font-size: 12.5px; }
      .wh-si-phead { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 15px; color: var(--cs-rim-hi, #f0d48a); }
      .wh-si-badge { padding: 1px 7px; font-size: 10.5px; font-weight: 700; text-transform: uppercase; border-radius: 2px; background: rgba(91,240,168,.16); border: 1px solid rgba(91,240,168,.45); color: #9df7cb; }
      .wh-si-badge.is-chaos { background: rgba(210,60,60,.22); border-color: rgba(255,112,112,.55); color: #ffb3b3; }
      .wh-si-stats { display: grid; grid-template-columns: repeat(5, 1fr); gap: 5px; }
      .wh-si-stat { text-align: center; padding: 4px; background: rgba(0,0,0,.4); border: 1px solid rgba(196,156,78,.28); }
      .wh-si-stat small { display: block; font-size: 10px; color: var(--cs-muted, #92a99c); }
      .wh-si-stat b { font-size: 14px; color: var(--cs-ink-hi, #f6edd6); }
      .wh-si-stat sup { color: #ff8a80; margin-right: 1px; }
      .wh-si-meta { display: flex; flex-wrap: wrap; gap: 8px 14px; padding: 6px 8px; background: rgba(196,156,78,.09); border-left: 2px solid var(--cs-rim, #c49c4e); }
      .wh-si-lists { display: flex; flex-direction: column; gap: 5px; line-height: 1.38; }
      .wh-si-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 10px 14px; border-top: 1px solid var(--cs-line, rgba(196,156,78,.34)); background: rgba(0,0,0,.36); }
      .wh-si-opts { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 12px; }
    </style>
    <div class="wh-si-wrap">
      <header class="wh-si-head">
        <h3><i class="fa-solid fa-file-import"></i> Импорт статблока DoomBC → Актор</h3>
        <div class="wh-si-samples">
          <span>Примеры:</span>
          ${SAMPLE_STATBLOCKS.map(s => `<button type="button" class="wh-si-btn" data-si-sample="${esc(s.id)}">${esc(s.label)}</button>`).join("")}
          <button type="button" class="wh-si-btn" data-si-act="close" title="Закрыть">✕</button>
        </div>
      </header>
      <div class="wh-si-grid">
        <div>
          <textarea class="wh-si-ta" data-si-input placeholder="Вставьте статблок из книги правил DoomBC / DH / BC / RT (рус. или англ.)...">${esc(initialText || SAMPLE_STATBLOCKS[0].text)}</textarea>
        </div>
        <div class="wh-si-preview" data-si-preview></div>
      </div>
      <footer class="wh-si-foot">
        <div class="wh-si-opts">
          <label>Тип актёра:
            <select data-si-type class="wh-si-btn">
              <option value="">Автоопределение</option>
              <option value="character">Персонаж / NPC</option>
              <option value="daemon">Демон Варпа</option>
              <option value="demonPrince">Демон-Принц</option>
              <option value="horde">Орда</option>
            </select>
          </label>
          <label><input type="checkbox" data-si-open checked/> Открыть лист после создания</label>
        </div>
        <div class="wh-si-samples">
          <button type="button" class="wh-si-btn" data-si-act="close">Отмена</button>
          <button type="button" class="wh-si-btn is-primary" data-si-act="create"><i class="fa-solid fa-wand-magic-sparkles"></i> Создать Актёра</button>
        </div>
      </footer>
    </div>`;

  const ta = dlg.querySelector("[data-si-input]");
  const preview = dlg.querySelector("[data-si-preview]");
  const typeSel = dlg.querySelector("[data-si-type]");
  const openChk = dlg.querySelector("[data-si-open]");

  const refresh = () => {
    const parsed = parseDoomBcStatblock(ta.value);
    preview.innerHTML = _renderPreviewHtml(parsed, typeSel.value);
  };

  ta.addEventListener("input", refresh);
  typeSel.addEventListener("change", refresh);
  dlg.addEventListener("click", async (ev) => {
    const sampleBtn = ev.target.closest("[data-si-sample]");
    if (sampleBtn) {
      const sample = SAMPLE_STATBLOCKS.find(s => s.id === sampleBtn.dataset.siSample);
      if (sample) { ta.value = sample.text; refresh(); }
      return;
    }
    const actBtn = ev.target.closest("[data-si-act]");
    if (!actBtn) return;
    if (actBtn.dataset.siAct === "close") {
      dlg.close();
      dlg.remove();
      return;
    }
    if (actBtn.dataset.siAct === "create") {
      actBtn.disabled = true;
      try {
        const parsed = parseDoomBcStatblock(ta.value);
        const libraries = await _loadSystemLibraries();
        const { actorData, summary } = buildActorCreateDataFromStatblock(parsed, {
          actorTypeOverride: typeSel.value,
          libraries
        });
        const created = await globalThis.Actor.create(actorData);
        globalThis.ui?.notifications?.info?.(
          `Импорт статблока: создан «${created.name}» (из библиотек: ${summary.matchedLibrary}, кастомных: ${summary.customCreated}).`
        );
        dlg.close();
        dlg.remove();
        if (openChk.checked) created.sheet?.render?.({ force: true });
      } catch (err) {
        console.error("warhammer-dbc | Statblock import failed:", err);
        globalThis.ui?.notifications?.error?.(`Ошибка импорта: ${err?.message || err}`);
        actBtn.disabled = false;
      }
    }
  });

  document.body.appendChild(dlg);
  refresh();
  dlg.showModal();
  return dlg;
}
