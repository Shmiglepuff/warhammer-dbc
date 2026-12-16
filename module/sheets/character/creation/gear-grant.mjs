// module/sheets/character/creation/gear-grant.mjs
// План, выдача и пикеры стартового снаряжения, встроенные моды силовой брони и Очки Снаряжения.

import { Dialog, ruGearString } from "../shared.mjs";
import { GEAR_NAME_ALIASES, gearNameRu } from "../../../constants/gear-localization.mjs";
import { classifyImplant } from "../../../constants/body-map.mjs";
import { packDocs, packIndex } from "../../../helpers/pack-cache.mjs";
import { esc } from "../../../helpers/html.mjs";
import {
  POWER_ARMOUR_BUILT_INS,
  creationGearRarity,
  resolveRequestQuality,
  creationGearRequest,
  effectiveGearRarity,
  creationGearDocAllowed,
  isPrimarisContext
} from "./gear-rules.mjs";

const GEAR_PACK_NAMES = ["weapons", "armor", "gear", "ammunition", "shields", "tools", "armour-systems", "weapon-mods", "implants"];

/** Стартовое снаряжение расы Астартес для начинающего игру Примарис (Mk X Primaris + альтернативный выбор оружия). */
export const PRIMARIS_RACE_GEAR = "Mk X Primaris, L. Bolter или L. Bolt Pistol или L. Heavy Bolt Pistol или L. Bolt Rifle, Astartes Combat Knife";

const PRIMARIS_ARCH_GEAR = {
  chosen:   "L. Chain Weapon (до R1) или L. Flamer или Pyreblaster, L. Meltagun или L. Plasmagun или Plasma Incinerator или Assault Plasma Incinerator или Melta Rifle",
  seeker:   "L. Combi-Bolter / L. Storm Bolter / L. Stalker Bolter / Atrox Bolt Rifle / Auto Bolt Rifle / Heavy Bolt Rifle / Shrike Bolt Rifle / Las-Fusil; +Ammo Selector; 4 магазина болтов до R2 и 2 до R3 или 20 обойм Хот-Шот Дампер для Лаз Фузеи за каждую замену магазина болтов R2 и 40 за каждую замену болтов R3; L. Combi-Flamer (Best.Q) / L. Combi-Melta (Good.Q) / L. Combi-Plasma / L. Auxiliary Grenade Launcher (Best.Q)",
  havoc:    "L. Heavy Bolter / L. Plasma Cannon / L. Multimelta / L. Autocannon / Assault Bolter / Plasma Exterminator / Heavy Melta Rifle / Accelerator Autocannon, Backpack Feed или Heavy Power Cable",
  sorcerer: "L. Bolt Pistol или Heavy Bolt Pistol, L. Force Weapon (до R4)"
};

const PRIMARIS_ARCH_BY_NAME = {
  "избранный": "chosen",
  "искатель":  "seeker",
  "хавок":     "havoc",
  "чародей":   "sorcerer"
};

/**
 * Разделяет строку снаряжения на верхнем уровне по `,` и `;` (не разрывая текст внутри скобок).
 */
function splitGearTopSegments(str) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of String(str || "")) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0 && (ch === "," || ch === ";")) {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/**
 * Заменяет стартовое снаряжение архетипа для Примарис:
 * - применяет альтернативные наборы оружия Избранного, Искателя, Хавока и Чародея;
 * - убирает дублирующуюся стартовую броню архетипа (напр. Scout Carapace или L. Power Armour (Эгида)),
 *   поскольку любой выбор стартовой брони Примарис заменяется на Mk X Primaris.
 */
export function primarisOverrideArchGear(arch, archKey = "") {
  const key = String(archKey || "").trim().toLowerCase()
    || PRIMARIS_ARCH_BY_NAME[String(arch?.name || "").trim().toLowerCase()]
    || "";
  const raw = PRIMARIS_ARCH_GEAR[key] ?? String(arch?.gear || "");
  if (!raw.trim()) return "";
  const kept = splitGearTopSegments(raw).filter(seg => {
    if (/модификац|систем[а-я]*\s+для\s+брони|шлем-череп|интегрирован/i.test(seg)) return true;
    if (/терминатор|экзо[\s-]?костюм|terminator|exo[\s-]?suit/i.test(seg)) return true;
    return !/\b(?:power\s+armou?r|scout\s+carapace|carapace|flak\s+armou?r|mesh\s+armou?r)\b|силов[а-я]*\s+брон|панцирь\s+скаут/i.test(seg);
  });
  return kept.join(", ");
}

const LINKED_CUSTODES_WEAPONS = {
  "Копьё Стража": "Болт-Каст (Копьё Стража)",
  "Клинок Часового": "Болт-Каст (Клинок Часового)",
  "Топор Кастеляна": "Болт-Каст (Топор Кастеляна)",
  "Доспех Аллари": "Наручный Гранатомёт «Баллистус»",
  "Executioner Pistol / Пистолет Палача (проф. 1: Болт)": "Пистолет Палача (проф. 2: Игла)"
};

// Локальные псевдонимы стартового снаряжения (Мандрагора, Примарис, Астартес), чтобы точно резолвились в паках.
const EXTRA_GEAR_ALIASES = {
  "glimmersteel blade": "блестящий клинок",
  "xenohide tunic": "туника из ксеношкуры",
  "stalker bolter": "сталкер болтер",
  "atrox bolt rifle": "болт винтовка атрокс",
  "storm bolter": "шторм болтер",
  "ammo selector": "селектор патронов",
  "mk x primaris": "мк x примарис",
  "heavy bolt pistol": "тяжёлый болт пистолет",
  "bolt rifle": "болт винтовка",
  "auto bolt rifle": "авто болт винтовка",
  "heavy bolt rifle": "тяжёлая болт винтовка",
  "shrike bolt rifle": "болт винтовка сорокопут",
  "las fusil": "лаз фузея",
  "assault bolter": "штурмовой болтер",
  "pyreblaster": "пиробластер",
  "plasma incinerator": "плазменный испепелитель",
  "assault plasma incinerator": "штурмовой плазменный испепелитель",
  "heavy plasma incinerator": "тяжёлый плазменный испепелитель",
  "plasma exterminator": "плазменный экстерминатор",
  "melta rifle": "мельта винтовка",
  "heavy melta rifle": "тяжёлая мельта винтовка",
  "accelerator autocannon": "ускорительная автопушка",
  "autogun": "автоган",
  "crozius arcanum": "крозиус арканум",
  "agaith": "ложное лицо agaith",
  "dathedhi": "голокостюм dathedi",
  "smoke grenade": "дымовая",
  "corsair jet pack": "corsar jet pack",
  "серворука": "серво рука"
};

const normGear = s => String(s || "").toLowerCase().replace(/[‑–—]/g, "-")
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const PAIRED_IMPLANT_KINDS = new Set(["eye", "arm", "leg"]);
const isPairedImplant = doc => PAIRED_IMPLANT_KINDS.has(classifyImplant(doc?.name, doc?.system?.installed)?.kind);

const cleanGearName = txt => String(txt).replace(/\*\*/g, "").replace(/^\s*\d+\s*(?:×|x)?\s*/i, "")
  .replace(/^[^:]{2,}:\s*/, "").replace(/^l\.\s*/i, "").replace(/^\+/, "").replace(/\([^)]*\)/g, "")
  .replace(/[.;]+$/g, "").replace(/\s+—.*$/, "").trim();

function gearPackIdsForKind(kind) {
  if (kind === "any") return ["weapons", "armor", "gear", "tools"];
  if (kind === "implant") return ["implants"];
  if (kind === "chemistry") return ["chemistry"];
  if (kind === "ammo") return ["ammunition"];
  if (kind === "weaponMod") return ["weapon-mods"];
  if (kind === "armorMod") return ["armor-mods"];
  if (kind === "system") return ["armour-systems"];
  if (kind === "melee" || kind === "ranged" || kind === "weapons") return ["weapons"];
  if (kind === "armor") return ["armor"];
  return ["gear", "tools"];
}

/** Нормализует составные фразы «X или Y (до R1)» так, чтобы обе ветви сохраняли тип, количество и редкость. */
function normalizeCompoundGearChoice(entry) {
  let s = String(entry || "").trim();
  s = s.replace(
    /^(\d+\s+модификац[а-яё]+)\s+для\s+оружия\s+или\s+брони(.*)$/i,
    "$1 для оружия$2 или $1 для брони$2"
  );
  s = s.replace(
    /^(\d+)\s+(модификац[а-яё]+)\s+или\s+(систем[а-яё]*)\s+для\s+брони(.*)$/i,
    "$1 $2 для брони$4 или $1 $3 для брони$4"
  );
  s = s.replace(
    /^(\d+)\s+(модификац[а-яё]+\s+для\s+брони)\s+или\s+(систем[а-яё]*\s+для\s+брони)(.*)$/i,
    "$1 $2$4 или $1 $3$4"
  );
  s = s.replace(
    /^(\d+\s+(?:люб[а-яё]+|стандартн[а-яё]+)\s+(?:примитивн[а-яё]+\s+)?)рукопашн[а-яё]+\s+или\s+стрелков[а-яё]+\s+(оружи[а-яё]+.*)$/i,
    "$1рукопашных $2 или $1стрелковых $2"
  );
  s = s.replace(
    /^(\d+)\s+(бионик[а-яё]*)\s*(?:\/|\s+или\s+)\s*(кибернетик[а-яё]*)(.*)$/i,
    "$1 $2$4 или $1 $3$4"
  );
  s = s.replace(
    /^(\d+)\s+(ядов)\s*(?:\/|\s+или\s+)\s*(наркотик[а-яё]*)(.*)$/i,
    "$1 $2$4 или $1 $3$4"
  );
  s = s.replace(
    /^(\d+\s+оружи[а-яё]+\s+типа\s+)меч\s+или\s+копь[ёе](.*)$/i,
    "$1Меч$2 или $1Копьё$2"
  );
  s = s.replace(
    /^Power\s*\/\s*Wraithbone\s+Weapon(.*)$/i,
    "Power Weapon$1 или Wraithbone Weapon$1"
  );
  s = s.replace(
    /^(\d+\s+мистическ[а-яё]+\s+)(снаряжен[а-яё]+)\s+или\s+(инструмент[а-яё]*)(.*)$/i,
    "$1$2$4 или $1$3$4"
  );
  s = s.replace(
    /^(\d+\s+L\.\s+)(гранат[а-яё]*)\s+или\s+(бомб[а-яё]*)(.*)$/i,
    "$1$2$4 или $1$3$4"
  );
  s = s.replace(
    /^(.+?\s+и\s+)?(\d+)\s+([A-Za-z]+)\s+или\s+([A-Za-z]+)\s+(Grenades?)(.*)$/i,
    (_, lead = "", n, a, b, unit, tail) => `${lead}${n} ${a} ${unit}${tail} или ${lead}${n} ${b} ${unit}${tail}`
  );
  return s;
}

/** Разбивка варианта снаряжения с учётом вложенности скобок (не рвёт ступени «R1 (Best.Q) / R2 (Good.Q) / R3»). */
function splitGearChoice(str) {
  const norm = normalizeCompoundGearChoice(str);
  const raw = [];
  let d = 0, cur = "", i = 0;
  while (i < norm.length) {
    const ch = norm[i];
    if (ch === "(") d++; else if (ch === ")") d = Math.max(0, d - 1);
    if (d === 0 && ch === "/") { raw.push({ text: cur, sep: " / " }); cur = ""; i++; continue; }
    const m = d === 0 ? norm.slice(i).match(/^\s+или\s+/i) : null;
    if (m) { raw.push({ text: cur, sep: " или " }); cur = ""; i += m[0].length; continue; }
    cur += ch; i++;
  }
  if (cur.trim()) raw.push({ text: cur, sep: "" });
  const merged = [];
  for (let k = 0; k < raw.length; k++) {
    const part = raw[k].text.trim();
    if (!part) continue;
    const prevSep = k > 0 ? raw[k - 1].sep : "";
    if (merged.length && /^R\s*-?\d+(?:\b|\s|\()/i.test(part)) {
      merged[merged.length - 1] += `${prevSep}${part}`;
    } else {
      merged.push(part);
    }
  }
  return merged.filter(Boolean);
}

/** Разделяет связку «и» / «+» ТОЛЬКО на верхнем уровне скобок (не ломает «(2 Good.Q и 1 Best.Q)»). */
function splitGearConjunctions(value) {
  const s = String(value || "").trim().replace(
    /(\d+)\s+(магазин[а-яё]*\s+болтов)\s+(до\s+R\s*-?\d+)\s+и\s+(\d+)\s+(до\s+R\s*-?\d+)/gi,
    "$1 $2 $3 и $4 $2 $5"
  );
  if (!s) return [];
  const out = [];
  let depth = 0, cur = "";
  const SINGLE_PHRASE_RE = /^(?:инструмент|друкхари|санк|домин|остальн|брони|оружия|модификац|систем|механикум)/i;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0) {
      const rest = s.slice(i);
      const mPlus = rest.match(/^\s+\+\s+(?=[A-ZА-ЯЁ])/);
      if (mPlus) {
        if (cur.trim()) out.push(cur.trim());
        cur = "";
        i += mPlus[0].length - 1;
        continue;
      }
      const mAnd = rest.match(/^\s+и\s+/i);
      if (mAnd) {
        const after = rest.slice(mAnd[0].length);
        const isSplitTarget = /^\d+\s/.test(after)
          || /^(?:L\.\s*[A-Z]|Vulcanized Cloak\b|Щит Претория|Священный Текст)/.test(after)
          || (/^[A-ZА-ЯЁ]/.test(after) && !SINGLE_PHRASE_RE.test(after) && cur.trim().length > 3);
        if (isSplitTarget) {
          if (cur.trim()) out.push(cur.trim());
          cur = "";
          i += mAnd[0].length - 1;
          continue;
        }
      }
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter(Boolean);
}

function parseGearLayout(raw, splitTopLevel) {
  const entries = raw.trim()
    ? splitTopLevel(raw.replace(/\*\*/g, "")
      .replace(/Снаряжения\/Инструментов/g, "Снаряжения и Инструментов")
      .replace(/Аэльдари\s+или\s+Друкхари/gi, "Аэльдари либо Друкхари")
      .replace(/,\s*или\s+/gi, " или ")
      .replace(/;\s*/g, ", ")
      .replace(/(?<!\bL)\.\s+(?=[A-ZА-ЯЁ])/g, ", "))
    : [];
  const layout = [], choiceDefs = [];
  for (const entry of entries) {
    const parts = splitGearChoice(entry);
    if (parts.length > 1) { layout.push({ ci: choiceDefs.length }); choiceDefs.push(parts); }
    else layout.push({ fixed: entry });
  }
  return { layout, choiceDefs };
}

function resolveGearEntries(layout, choiceDefs, picks, fallbackFirst = false) {
  return layout.flatMap(entry => {
    const value = entry.fixed != null
      ? entry.fixed
      : (picks[entry.ci] || (fallbackFirst ? choiceDefs[entry.ci]?.[0] : "") || "");
    return splitGearConjunctions(value);
  });
}

function composeCreationGearRaw({ race, past, sub, arch, archKey = "", subKey = "" }) {
  const isPrimaris = isPrimarisContext({ sub, subKey });
  const archGearBase = isPrimaris
    ? primarisOverrideArchGear(arch, archKey)
    : String(arch?.gear || "");
  const archGear = archGearBase.replace(/как у Еретеха \(корбук, стр\. 20\),?\s*(?:но без запретных томов:\s*)?/i, "");
  let raceGear = isPrimaris ? PRIMARIS_RACE_GEAR : String(race?.gear || "");
  if (/заменяет\s+стартов[а-яё]*\s+силов[а-яё]*\s+брон/i.test(archGear)) {
    raceGear = splitGearTopSegments(raceGear)
      .filter(seg => !/\bpower\s+armou?r\b|силов[а-яё]*\s+брон/i.test(seg))
      .join(", ");
  }
  const subGear = Array.isArray(sub?.gear) ? sub.gear.filter(Boolean).join(", ") : String(sub?.gear || "");
  if (sub?.replacesBaseGear) {
    // Субраса вроде Мандрагоры заменяет боевое стартовое снаряжение, сохраняя лишь базовые «снаряжение и инструменты».
    const keepTools = [race?.gear, past?.gear]
      .filter(Boolean)
      .flatMap(g => String(g).split(/\s*[;,]\s*/))
      .filter(part => /снаряжен|инструмент/i.test(part));
    const raw = [...keepTools, subGear].filter(Boolean).join(", ");
    return { archGear: "", archHasArmor: /armou?r|carapace|брон[яиюей]|доспех|панцирь|tunic|туника/i.test(subGear), raw };
  }
  const archHasArmor = /armou?r|carapace|брон[яиюей]|доспех|панцирь/i.test(archGear);
  const raw = [archGear, raceGear, past?.gear, subGear].filter(Boolean).join(", ");
  return { archGear, archHasArmor, raw };
}

function extractGearRequests(resolved) {
  const requests = [];
  for (let ri = 0; ri < resolved.length; ri++) {
    const r = resolved[ri];
    if (/хот-?шот\s+дампер/i.test(r)) continue;
    if (!/люб|модификац|систем[а-яё]*\s+для\s+брони|доз|химии|магазин|бионик|биоимплант|кибернетик|мехадендрит|элемент|предмет[а-яё]*\s+арсенала|стандартных|снаряжения|броня\s+до|броня\s+эльдар|комплект\s+брони|оружие\s+типа|ближн[а-яё]*\s+оружи|стрелков[а-яё]*\s+оружи|ядов|наркотик[а-яё]*\s+до/i.test(r)) continue;
    const isArsenal = /элемент[а-яё]*\s+арсенала|предмет[а-яё]*\s+арсенала/i.test(r);
    const kind = isArsenal ? "any"
      : /мехадендрит|бионик|биоимплант|кибернетик/i.test(r) ? "implant"
      : /доз|химии|ядов|реагент|наркотик/i.test(r) ? "chemistry"
      : /магазин/i.test(r) ? "ammo"
      : /систем[а-яё]*\s+для\s+брони/i.test(r) ? "system"
      : /модификац.*брони/i.test(r) ? "armorMod"
      : /модификац/i.test(r) ? "weaponMod"
      : /рукопашн|ближн|оружие\s+типа\s+(?:меч|копь[ёе])/i.test(r) ? "melee"
      : /стрелков/i.test(r) ? "ranged"
      : /любое\s+(?:человеческое\s+)?оружие|оружие\s+до\s+R/i.test(r) ? "weapons"
      : /броня\s+до|комплект\s+брони|броня\s+эльдар|любая\s+броня/i.test(r) ? "armor" : "gear";
    const req = creationGearRequest(ri, r, kind);
    if (/друкхари|drukhari/i.test(r)) req.allowDrukhari = true;
    requests.push(req);
  }
  return requests;
}

export class GearGrantCreationMixin {
  /** Модель этапа снаряжения: те же исходные строки и правила, что при выдаче. */
  _buildCreationGearPlan({ race, past, sub, arch, archKey = "", subKey = "", isAstartes, picks = [] }) {
    const { archGear, archHasArmor, raw } = composeCreationGearRaw({ race, past, sub, arch, archKey, subKey });
    const { layout, choiceDefs } = parseGearLayout(raw, s => this._splitTopLevel(s));
    const resolved = resolveGearEntries(layout, choiceDefs, picks, true);
    const requests = extractGearRequests(resolved);
    return { archGear, archHasArmor, raw, layout, choiceDefs, resolved, requests };
  }

  /**
   * Стартовое снаряжение архетипа/расы (стр. 5-21, корбук снаряжение с 165):
   * разбирает строку gear, разрешает выборы «A/B/C»/«A или B» диалогом (с учётом
   * скобок), затем создаёт найденные в компендиумах предметы и постит карту в чат
   * с итоговым списком (нераспознанное/«любое»/количества — выдаются вручную).
   */
  async _grantCreationGear({
    race, past, sub, arch, archKey = "", subKey = "", align = "", isAstartes,
    raceKey = "", ynnariPast = "", harlequinPast = "", harlequinMasque = "", aeldariOrigin = null,
    talents = null, gearPicks = null, gearLibraryPicks = null
  }) {
    const { archGear, archHasArmor, raw } = composeCreationGearRaw({ race, past, sub, arch, archKey, subKey });
    if (!raw.trim() && !isAstartes) return 0;

    const { layout, choiceDefs } = parseGearLayout(raw, s => this._splitTopLevel(s));
    const picks = gearPicks ?? await this._promptGearChoices(choiceDefs);
    // Связку внутри выбора («Клинок и Щит») разбираем только после выбора,
    // чтобы не разорвать её на независимые и потому неверные варианты.
    const resolved = resolveGearEntries(layout, choiceDefs, picks, false);

    // Создаём конкретные предметы из компендиев; абстрактные категории оставляем GM.
    const created = [], matched = new Map();
    let actualAdded = 0;
    try {
      const packs = GEAR_PACK_NAMES
        .map(p => game.packs.get(`warhammer-dbc.${p}`)).filter(Boolean);
      const packIndices = await Promise.all(packs.map(pk => packIndex(pk.collection)));
      const index = new Map(), all = [];
      packs.forEach((pk, idx) => {
        for (const e of packIndices[idx] || []) {
          const ref = { pack: pk, id: e._id, name: e.name };
          all.push(ref);
          for (const part of String(e.name).split("/")) {
            const k = normGear(part); if (k && !index.has(k)) index.set(k, ref);
          }
        }
      });

      const findItem = txt => {
        const s = cleanGearName(txt), legion = isAstartes || /^\s*L\./i.test(txt);
        const rawKey = normGear(s);
        if (!rawKey || /^гранат[аы]?$/i.test(rawKey)) return null;
        const candidates = [
          EXTRA_GEAR_ALIASES[rawKey] ? normGear(EXTRA_GEAR_ALIASES[rawKey]) : "",
          rawKey,
          GEAR_NAME_ALIASES[rawKey] ? normGear(GEAR_NAME_ALIASES[rawKey]) : ""
        ].filter((v, i, a) => v && a.indexOf(v) === i);
        for (const k of candidates) {
          if (legion) {
            const variants = all.filter(r => /астартес/i.test(r.name));
            const hit = variants.find(r => r.name.split("/").some(p => normGear(p).replace(/ астартес/g, "").trim() === k));
            if (hit) return hit;
          }
          if (index.has(k)) return index.get(k);
        }
        const k = candidates[0] || rawKey;
        for (const [name, ref] of index) {
          if (k.length > 4 && (name.includes(k) || k.includes(name)) && Math.abs(name.length - k.length) < 6) return ref;
        }
        return null;
      };

      // Для идемпотентности повторного прогона учитываем ТОЛЬКО предметы,
      // ранее выданные самим мастером (creationGear: true), не блокируя ручное снаряжение
      // и не срезая перекрывающиеся стартовые предметы расы/архетипа/свободного выбора.
      const existingCreation = new Map();
      for (const item of this.actor.items) {
        const isCreation = typeof item.getFlag === "function"
          ? Boolean(item.getFlag("warhammer-dbc", "creationGear"))
          : Boolean(item.flags?.["warhammer-dbc"]?.creationGear);
        if (!isCreation) continue;
        const k = normGear(item.name);
        existingCreation.set(k, (existingCreation.get(k) || 0) + 1);
      }

      const toCreate = [];
      const requests = extractGearRequests(resolved);
      const libraryPicks = gearLibraryPicks ?? await this._promptGearLibraryChoices(requests, {
        race, past, sub, arch, archKey, subKey, align, isAstartes, raceKey, ynnariPast, harlequinPast, harlequinMasque, aeldariOrigin,
        talents, actorItems: [...this.actor.items]
      });

      // Батч-загрузка документов выбранных из библиотеки предметов (1 RTT вместо N).
      const libEntries = [...libraryPicks];
      const uniqueLibJobs = new Map();
      for (const [, pick] of libEntries) {
        for (const value of pick.refs) {
          if (uniqueLibJobs.has(value)) continue;
          const [packId, id] = value.split("|");
          const pack = game.packs.get(`warhammer-dbc.${packId}`);
          if (pack && id) uniqueLibJobs.set(value, { pack, id });
        }
      }
      const libKeys = [...uniqueLibJobs.keys()];
      const libDocsArr = libKeys.length
        ? await Promise.all([...uniqueLibJobs.values()].map(j => j.pack.getDocument(j.id)))
        : [];
      const libDocMap = new Map(libKeys.map((k, i) => [k, libDocsArr[i]]));

      const implantCounts = new Map();
      for (const item of this.actor.items) {
        if (item.type !== "implant" && item.type !== "cybernetic") continue;
        const k = normGear(item.name);
        if (k) implantCounts.set(k, (implantCounts.get(k) || 0) + 1);
      }
      for (const [ri, pick] of libEntries) {
        let slotIdx = 0;
        let fulfilled = 0;
        for (const value of pick.refs) {
          const doc = libDocMap.get(value);
          if (!doc) continue;
          const curSlot = slotIdx++;
          const dk = normGear(doc.name);
          // При повторном запуске создания не дублируем уже выданные creationGear-копии; парные импланты <= 2, остальные импланты <= 1.
          const prevCreation = existingCreation.get(dk) || 0;
          if (prevCreation > 0) {
            existingCreation.set(dk, prevCreation - 1);
            fulfilled++;
            continue;
          }
          const isImp = doc.type === "implant" || doc.type === "cybernetic";
          if (isImp && (implantCounts.get(dk) || 0) >= (isPairedImplant(doc) ? 2 : 1)) { fulfilled++; continue; }
          const data = doc.toObject(); delete data._id; delete data.folder; delete data.sort;
          const itemRarity = creationGearRarity(doc);
          const itemQuality = resolveRequestQuality(pick, itemRarity, curSlot);
          data.system = { ...(data.system || {}), quality: itemQuality,
            ...(doc.type === "armor" ? { equipped: !archHasArmor || archGear.includes(resolved[ri] || "") } : {}) };
          data.flags = { ...(data.flags || {}), "warhammer-dbc": {
            ...((data.flags || {})["warhammer-dbc"] || {}), creationGear: true,
            ...(isImp ? { installed: true } : {}) } };
          toCreate.push(data);
          if (isImp) implantCounts.set(dk, (implantCounts.get(dk) || 0) + 1);
          fulfilled++;
          created.push(doc.name);
        }
        if (fulfilled) matched.set(ri, true);
      }

      // Батч-загрузка фиксированных стартовых предметов из индексов компендиумов.
      const fixedPending = [];
      const uniqueFixedRefs = new Map();
      for (let ri = 0; ri < resolved.length; ri++) {
        if (matched.get(ri)) continue;
        const r = resolved[ri];
        if (/люб|модификац|доз|магазин|бионик|биоимплант|кибернетик|мехадендрит|ядов|реагент|элемент[а-я]*\s+арсенала|предмет[а-я]*\s+арсенала/i.test(r)
            || /по архетипу/i.test(r) || /^(?:импланты механикум|mechanicum implants)/i.test(r)) continue;
        const qty = Number(r.match(/^\s*(\d+)/)?.[1] || 1);
        const ref = findItem(r);
        if (!ref) continue;
        const refKey = `${ref.pack.collection}|${ref.id}`;
        if (!uniqueFixedRefs.has(refKey)) uniqueFixedRefs.set(refKey, ref);
        fixedPending.push({ ri, r, qty, refKey });
      }
      const fixedKeys = [...uniqueFixedRefs.keys()];
      const fixedDocsArr = fixedKeys.length
        ? await Promise.all([...uniqueFixedRefs.values()].map(ref => ref.pack.getDocument(ref.id)))
        : [];
      const fixedDocMap = new Map(fixedKeys.map((k, i) => [k, fixedDocsArr[i]]));

      const linkedRefs = new Map();
      const linkedSeen = new Set();
      for (const { ri, r, qty, refKey } of fixedPending) {
        const doc = fixedDocMap.get(refKey);
        if (!doc) continue;
        const key = normGear(doc.name);
        const alreadyHave = existingCreation.get(key) || 0;
        const skipCount = Math.min(alreadyHave, qty);
        if (skipCount > 0) existingCreation.set(key, alreadyHave - skipCount);
        const addQty = Math.max(0, qty - skipCount);
        const quality = /best\.?q/i.test(r) ? "best" : /good\.?q/i.test(r) ? "good" : /poor\.?q/i.test(r) ? "poor" : "common";
        const isImplant = doc.type === "implant" || doc.type === "cybernetic";
        for (let n = 0; n < addQty; n++) {
          const data = doc.toObject();
          delete data._id; delete data.folder; delete data.sort;
          data.system = { ...(data.system || {}), quality,
            ...(doc.type === "armor" ? { equipped: !archHasArmor || archGear.includes(r) } : {}) };
          data.flags = { ...(data.flags || {}), "warhammer-dbc": {
            ...((data.flags || {})["warhammer-dbc"] || {}), creationGear: true,
            ...(isImplant ? { installed: true } : {}) } };
          toCreate.push(data);
        }
        // Встроенный Болт-Каст Кустодиев выдаётся отдельным боевым профилем.
        const linkedName = LINKED_CUSTODES_WEAPONS[doc.name];
        const linkedKey = linkedName ? normGear(linkedName) : "";
        if (linkedName && !linkedSeen.has(linkedKey) && !(existingCreation.get(linkedKey) > 0)) {
          const linkedRef = index.get(linkedKey);
          if (linkedRef) {
            linkedRefs.set(`${linkedRef.pack.collection}|${linkedRef.id}`, linkedRef);
            linkedSeen.add(linkedKey);
          }
        }
        matched.set(ri, true); created.push(doc.name);
      }

      if (linkedRefs.size) {
        const linkedDocs = await Promise.all([...linkedRefs.values()].map(ref => ref.pack.getDocument(ref.id)));
        for (const linked of linkedDocs) {
          if (!linked) continue;
          const data = linked.toObject(); delete data._id; delete data.folder; delete data.sort;
          data.flags = { ...(data.flags || {}), "warhammer-dbc": { ...((data.flags || {})["warhammer-dbc"] || {}), creationGear: true } };
          toCreate.push(data);
        }
      }

      const made = toCreate.length ? await this.actor.createEmbeddedDocuments("Item", toCreate) : [];
      actualAdded = toCreate.length;
      // Корбук, стр. 233: в любую силовую броню встроены модификации Thermal, Foam Sealant,
      // Thrusters и Cooler (+ когитатор Good.Q) — ставим их на броню, а не даём выбирать.
      const builtIn = await this._powerArmourBuiltIns(made);
      if (builtIn) { actualAdded += builtIn; created.push(`встроенные модификации силовой брони ×${builtIn}`); }
    } catch (e) { console.warn("warhammer-dbc | grant gear", e); }

    // Карта в чат: конкретное снаряжение создано, выборы и особые комплекты — вручную.
    const rows = resolved.map((r, i) => {
      const done = matched.get(i);
      return `<li${done ? ' style="color:var(--cs-acc-hi, var(--rt-acc-hi, #b8ffdc));"' : ""}>${done ? "✓ " : "▫ "}${esc(r)}</li>`;
    }).join("");
    const builtInRow = created.find(c => /встроенные модификации силовой брони/.test(c));
    const astartes = builtInRow
      ? `<div style="margin-top:6px;padding-top:5px;border-top:1px solid var(--cs-line, rgba(196,156,78,0.34));"><b>✓ Силовая броня: встроены Термальная, Герметизирующая Пена, Сопла и Охладитель</b> (корбук, стр. 233).</div>`
      : "";
    ChatMessage.create({
      content: `<div class="wh-roll-result"><div class="roll-header">🎒 Стартовое снаряжение — ${esc(arch?.name || race?.label || "персонаж")}</div>
        <ul style="margin:4px 0;padding-left:16px;font-size:.9em;">${rows || "<li>—</li>"}</ul>${astartes}
        <div style="font-size:.8em;opacity:.7;margin-top:4px;">✓ — добавлено на лист. ▫ — выдать вручную (компендиумы Оружие/Броня/Снаряжение или ＋ на вкладке «Снаряжение»).</div></div>`,
      whisper: ChatMessage.getWhisperRecipients?.("GM") || [],
      speaker: { alias: this.actor.name }
    });
    return actualAdded;
  }

  /**
   * Встроенные модификации силовой брони (корбук, стр. 233): Thermal, Foam Sealant,
   * Thrusters, Cooler — ставятся на каждую выданную силовую броню (installedOn).
   * Возвращает число созданных модификаций.
   */
  async _powerArmourBuiltIns(items = []) {
    const armours = items.filter(i => i?.type === "armor" && (i.system?.armorType === "power" || /power armou?r|силов[а-я]*\s+бро/i.test(i.name)));
    if (!armours.length) return 0;
    const pack = game.packs.get("warhammer-dbc.armor-mods");
    if (!pack) return 0;
    const indexEntries = [...(await packIndex(pack.collection))];
    const matchedEntries = POWER_ARMOUR_BUILT_INS
      .map(name => indexEntries.find(e => e.name === name))
      .filter(Boolean);
    const docs = matchedEntries.length
      ? await Promise.all(matchedEntries.map(entry => pack.getDocument(entry._id)))
      : [];
    const data = armours.flatMap(armour => docs.filter(Boolean).map(doc => {
      const d = doc.toObject(); delete d._id; delete d.folder; delete d.sort;
      d.system = { ...(d.system || {}), installedOn: armour.id, quality: "common" };
      d.flags = { ...(d.flags || {}), "warhammer-dbc": { ...((d.flags || {})["warhammer-dbc"] || {}), creationGear: true, builtIn: true } };
      return d;
    }));
    if (data.length) await this.actor.createEmbeddedDocuments("Item", data);
    return data.length;
  }

  /**
   * Покупки на Очки Снаряжения (корбук, стр. 23): предметы из компендиумов с выбранным
   * качеством; оружие сразу получает 4 полных магазина (магазин заполнен на листе).
   */
  async _grantGearPoints(picks) {
    const uniquePacks = [...new Set(picks.map(p => String(p.ref).split("|")[0]).filter(Boolean))];
    const packMap = new Map(await Promise.all(uniquePacks.map(async pid => [pid, await packDocs(`warhammer-dbc.${pid}`)])));
    const implantCounts = new Map();
    for (const item of this.actor.items) {
      if (item.type !== "implant" && item.type !== "cybernetic") continue;
      const k = normGear(item.name);
      if (k) implantCounts.set(k, (implantCounts.get(k) || 0) + 1);
    }
    const data = [], names = [];
    for (const { ref, quality } of picks) {
      const [packId, id] = String(ref).split("|");
      const docs = packMap.get(packId) || [];
      const doc = docs.find(d => d.id === id);
      if (!doc) continue;
      const isImplant = doc.type === "implant" || doc.type === "cybernetic";
      if (isImplant) {
        const k = normGear(doc.name);
        const limit = isPairedImplant(doc) ? 2 : 1;
        const have = implantCounts.get(k) || 0;
        if (have >= limit) continue;
        implantCounts.set(k, have + 1);
      }
      const d = doc.toObject(); delete d._id; delete d.folder; delete d.sort;
      d.system = { ...(d.system || {}), quality: quality || "common" };
      d.flags = { ...(d.flags || {}), "warhammer-dbc": {
        ...((d.flags || {})["warhammer-dbc"] || {}), creationGear: true, gearPoints: true,
        ...(isImplant ? { installed: true } : {}) } };
      data.push(d); names.push(`${gearNameRu(doc.name)}${quality && quality !== "common" ? ` (${quality === "best" ? "Best" : "Good"}.Q)` : ""}`);
    }
    if (!data.length) return 0;
    const made = await this.actor.createEmbeddedDocuments("Item", data);
    const builtIn = await this._powerArmourBuiltIns(made);
    ChatMessage.create({
      content: `<div class="wh-roll-result"><div class="roll-header">🪙 Очки Снаряжения — ${esc(this.actor.name)}</div>
        <ul style="margin:4px 0;padding-left:16px;font-size:.9em;">${names.map(n => `<li>${esc(n)}</li>`).join("")}</ul>
        ${builtIn ? `<div style="margin-top:4px;font-size:.82em;color:var(--cs-acc-hi, var(--rt-acc-hi, #b8ffdc));">✓ В силовую броню встроены базовые модификации (×${builtIn}).</div>` : ""}
        <div style="font-size:.8em;opacity:.7;">Корбук, стр. 23. Каждому оружию полагается 4 полных магазина или 20 боеприпасов.</div></div>`,
      whisper: ChatMessage.getWhisperRecipients?.("GM") || [], speaker: { alias: this.actor.name }
    });
    return data.length + builtIn;
  }

  /** Разрешённые варианты свободной выдачи для встроенного этапа мастера. */
  async _creationGearOptions(req, context = {}) {
    const validPacks = gearPackIdsForKind(req.kind)
      .map(id => ({ id, pack: game.packs.get(`warhammer-dbc.${id}`) }))
      .filter(p => p.pack);
    const packDocLists = await Promise.all(validPacks.map(p => packDocs(p.pack.collection)));
    const options = [];
    validPacks.forEach(({ id }, idx) => {
      for (const doc of packDocLists[idx] || []) {
        if (!creationGearDocAllowed(doc, req, context)) continue;
        const name = gearNameRu(doc.name);
        const eff = effectiveGearRarity(doc, context);
        options.push({
          value: `${id}|${doc.id || doc._id}`, name, rawName: doc.name, img: doc.img,
          rarity: eff.rarity, baseRarity: eff.base, rarityShift: eff.shift,
          description: doc.system?.description || doc.system?.benefit || doc.system?.effect || "",
          search: `${doc.name} ${name}`.toLocaleLowerCase("ru")
        });
      }
    });
    return options.sort((a, b) => a.name.localeCompare(b.name, "ru"));
  }

  /** Компактный выбор только разрешённых стартовых предметов: фракция, тип, редкость. */
  async _promptGearLibraryChoices(requests, context = {}) {
    const result = new Map();
    if (!requests.length) return result;
    // Нужны папки: без них нельзя отличить обычную имперскую броню от
    // Кустодес, Астартес, Арлекинов и прочих закрытых арсеналов.
    const uniquePackIds = [...new Set(requests.flatMap(req => gearPackIdsForKind(req.kind)))];
    const docsByPackId = new Map(await Promise.all(uniquePackIds.map(async id => {
      const pack = game.packs.get(`warhammer-dbc.${id}`);
      return [id, pack ? await packDocs(pack.collection) : []];
    })));
    const rows = [];
    for (const req of requests) {
      const options = [];
      for (const id of gearPackIdsForKind(req.kind)) {
        for (const doc of docsByPackId.get(id) || []) {
          if (!creationGearDocAllowed(doc, req, context)) continue;
          const rarity = effectiveGearRarity(doc, context).rarity;
          options.push({ value: `${id}|${doc.id || doc._id}`, name: gearNameRu(doc.name), rarity });
        }
      }
      options.sort((a, b) => a.name.localeCompare(b.name, "ru"));
      if (!options.length) continue;
      const optionHtml = options.map(o => `<label class="fgc-option" data-search="${esc(o.name.toLowerCase())}">
        <input type="checkbox" value="${esc(o.value)}"/><span>${esc(o.name)}</span><small>R ${o.rarity}</small></label>`).join("");
      rows.push(`<details class="fgc-request" data-i="${req.index}" data-qty="${req.qty}"${rows.length ? "" : " open"}>
        <summary><span class="fgc-title" title="${esc(ruGearString(req.label))}">${esc(ruGearString(req.label))}</span><span class="fgc-count">0 / ${req.qty}</span></summary>
        <div class="fgc-body"><input type="search" class="fgc-search" placeholder="Найти предмет…" autocomplete="off"/>
          <div class="fgc-list">${optionHtml}</div>
          <small>Доступно: ${options.length}. Можно выбрать не более ${req.qty}; качество применится после выдачи.</small>
        </div></details>`);
    }
    if (!rows.length) return result;
    await new Promise(resolve => {
      new Dialog({
        title: "Стартовое снаряжение: свободный выбор",
        content: `<div class="wh-talent-choices wh-gear-library"><p class="wtc-hint">Показаны только предметы, разрешённые типом, фракцией и редкостью этого выбора.</p>${rows.join("")}</div>`,
        buttons: { ok: { label: "Добавить выбранное", callback: html => {
          html.find(".fgc-request").each((_, el) => {
            const req = requests.find(r => r.index === Number(el.dataset.i));
            const selected = [...el.querySelectorAll("input[type=checkbox]:checked")].map(o => o.value);
            if (!req || !selected.length) return;
            result.set(req.index, {
              refs: selected.slice(0, req.qty),
              qty: req.qty,
              quality: req.quality,
              qualities: req.qualities,
              tierQualities: req.tierQualities
            });
          });
          resolve();
        } } },
        default: "ok", close: () => resolve(),
        render: html => {
          html.find(".fgc-request").each((_, el) => {
            const qty = Number(el.dataset.qty) || 1;
            const checks = [...el.querySelectorAll(".fgc-option input[type=checkbox]")];
            const countEl = el.querySelector(".fgc-count");
            const update = () => {
              const n = checks.filter(input => input.checked).length;
              if (countEl) countEl.textContent = `${n} / ${qty}`;
              for (const input of checks) input.disabled = n >= qty && !input.checked;
            };
            el.querySelector(".fgc-search")?.addEventListener("input", ev => {
              const q = String(ev.currentTarget.value || "").toLowerCase().trim();
              el.querySelectorAll(".fgc-option").forEach(row => {
                row.hidden = !!q && !(row.dataset.search || "").includes(q);
              });
            });
            for (const input of checks) input.addEventListener("change", update);
            update();
          });
        }
      }, { width: 700, classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-talent-dialog", "wh-gear-library-dialog"] }).render(true);
    });
    return result;
  }

  /** Диалог выбора «на выбор» снаряжения. choiceDefs — массивы строк; возвращает выбранные[]. */
  _promptGearChoices(choiceDefs) {
    if (!choiceDefs?.length) return Promise.resolve([]);
    const rows = choiceDefs.map((opts, i) =>
      `<div class="atk-dlg-row wtc-row"><label class="wtc-lbl">Снаряжение:</label><select class="wtc-sel" data-i="${i}">${opts.map(o => `<option value="${esc(o)}">${esc(ruGearString(o))}</option>`).join("")}</select></div>`
    ).join("");
    return new Promise(resolve => {
      new Dialog({
        title: "Выбор стартового снаряжения",
        content: `<div class="wh-talent-choices"><p class="wtc-hint">Архетип/раса даёт снаряжение на выбор — уточни:</p>${rows}</div>`,
        buttons: { ok: { label: "Применить", callback: html => {
          const res = []; html.find("select[data-i]").each((_, el) => { res[Number(el.dataset.i)] = el.value; }); resolve(res);
        } } },
        default: "ok", close: () => resolve(choiceDefs.map(o => o[0]))
      }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-talent-dialog"], width: 480 }).render(true);
    });
  }
}
