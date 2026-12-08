// ════════════════════════════════════════════════════════════════════════
//  Чистый (Foundry-free) движок происхождения и разбора характеристик Аэльдари.
//  Объединяет все 5 ветвей Аэльдари: Азуриане, Иннари, Друкхари, Арлекины, Экзодиты.
// ════════════════════════════════════════════════════════════════════════

import { getWorld, getBand } from "./aeldari-origins.mjs";
import { getDrukhariDistrict, getDrukhariFaction } from "./drukhari-factions.mjs";
import { getMasque, getHarlequinRoleMask } from "./harlequin-masques.mjs";

export const AELDARI_BRANCHES = ["azuriane", "ynnari", "drukhari", "harlequin", "exodite"];

/** Девять основных характеристик (без Inf и Cor) — пул для «любых характеристик». */
export const AELDARI_MAIN_STATS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];

const STAT_ABBR = {
  ws: "WS", bs: "BS", s: "S", t: "T", ag: "A", int: "I", per: "P", wp: "W", fel: "F", inf: "Inf"
};

const STAT_TOKEN_MAP = {
  ws: "ws", bs: "bs",
  s: "s", str: "s",
  t: "t", tou: "t",
  a: "ag", ag: "ag", agi: "ag",
  i: "int", int: "int",
  p: "per", per: "per",
  w: "wp", wp: "wp",
  f: "fel", fel: "fel",
  inf: "inf"
};

/** Проверка принадлежности расы к ветвям Аэльдари (без Полуэльдаров). */
export function isAeldariBranch(raceKey) {
  return AELDARI_BRANCHES.includes(raceKey);
}

/**
 * Эффективная культурная ветвь Аэльдари:
 * для Иннари возвращает выбранное Прошлое (по умолчанию "azuriane"),
 * для остальных ветвей Аэльдари — саму ветвь, иначе "".
 */
export function effectiveAeldariBranch(raceKey, pastKey = "") {
  if (raceKey === "ynnari") return pastKey || "azuriane";
  return isAeldariBranch(raceKey) ? raceKey : "";
}

/** Разрешённые эльдарские пси-дисциплины по ветви (для Иннари: revenant + дисциплины Прошлого). */
export const AELDARI_PSY_DISCIPLINES_BY_BRANCH = {
  azuriane:  ["warlock", "farseer", "spiritSeer", "voidDreamer", "runesFateBattle"],
  exodite:   ["worldSinger", "warlock", "farseer", "spiritSeer", "voidDreamer", "runesFateBattle"],
  harlequin: ["phantasmagoria"],
  drukhari:  [],
  ynnari:    ["revenant"]
};

/** Полный список разрешённых эльдарских пси-дисциплин с учётом Прошлого Иннари. */
export function getAllowedAeldariPsyDisciplines(raceKey, pastKey = "") {
  if (raceKey === "ynnari") {
    const pastDiscs = AELDARI_PSY_DISCIPLINES_BY_BRANCH[pastKey || "azuriane"] || [];
    return [...new Set(["revenant", ...pastDiscs])];
  }
  return [...(AELDARI_PSY_DISCIPLINES_BY_BRANCH[raceKey] || [])];
}

// ── Девичьи Миры Экзодитов (врезка «Почему у экзодитов T 30?», Ответвления) ──
export const EXODITE_MAIDEN_WORLDS = [
  {
    id: "standard",
    label: "Девичий Мир (Стандартный)",
    name: "Девичий Мир (Стандартный)",
    mods: {},
    chars: "База (S 25, T 30)",
    special: "Классический Девичий Мир Экзодитов — жизнь в гармонии с Духом Мира и тяжёлый труд закаляют тело (базовые S 25, T 30)."
  },
  {
    id: "hunter",
    label: "Мир Хищников и Охоты",
    name: "Мир Хищников и Охоты",
    mods: { s: 5, t: -5 },
    chars: "+5 S, –5 T (S 30, T 25)",
    special: "Опциональный вариант книги (стр. Экзодитов): акцент на физическую силу и охоту на гигантских зверей вместо выносливости."
  },
  {
    id: "primal",
    label: "Первобытный Мир Смерти (ГМ)",
    name: "Первобытный Мир Смерти (ГМ)",
    mods: { s: 5 },
    chars: "+5 S (S 30, T 30 · опция ГМ)",
    special: "Опциональный вариант книги по согласованию ГМ: суровые джунгли и хищники закаляют и Силу, и Стойкость (30/30)."
  },
  {
    id: "garden",
    label: "Древний Сад-Оазис",
    name: "Древний Сад-Оазис",
    mods: { t: -5 },
    chars: "–5 T (S 25, T 25)",
    special: "Опциональный вариант книги: мягкий, плодородный Девичий Мир без изнурительного выживания (стандартная эльдарская база 25/25)."
  }
];

export function getExoditeWorld(id) {
  return EXODITE_MAIDEN_WORLDS.find(w => w.id === id) || null;
}

export function buildExoditeWorldOptions(selectedId) {
  let html = "";
  const active = selectedId || "standard";
  for (const w of EXODITE_MAIDEN_WORLDS) {
    const sel = w.id === active ? " selected" : "";
    html += `<option value="${w.id}"${sel}>${w.label} — ${w.chars}</option>`;
  }
  return html;
}

// ── Три брата Братства Солнечной Вспышки (корсарская банда) ──────────────────
export const SOLAR_FLARE_BROTHERS = [
  {
    id: "faendris",
    name: "Фаэндрис",
    label: "Фаэндрис (+3 WS, +3 S, –3 A)",
    chars: "+3 WS, +3 S, –3 A",
    short: "Против Людей: +10 (+20 с Hatred) на состязания против людских психосил и техночудес."
  },
  {
    id: "siriolas",
    name: "Сириолас",
    label: "Сириолас (+3 BS, +3 P, –3 W)",
    chars: "+3 BS, +3 P, –3 W",
    short: "Против Некронов: вдвое (▲) снижает трейт Machine (игнорирует при Избирательных атаках)."
  },
  {
    id: "erandael",
    name: "Эрандаэль",
    label: "Эрандаэль (+3 I, +3 W или F, –3 WS или BS)",
    chars: "+3 I, +3 W или F, –3 WS или BS",
    short: "Против Орков: +2 к Экстремальному Урону и +1 к критическим эффектам."
  }
];

export function getSolarFlareBrother(id) {
  return SOLAR_FLARE_BROTHERS.find(b => b.id === id) || null;
}

// ── Каноничные числовые бонусы происхождений из текста особенностей ──────────
const ORIGIN_FATE_MODS = {
  altansar: 1,
  crowSpirits: -2
};

const ORIGIN_GP_BONUSES = {
  kaelor:                 { gp: 3, scope: "боевые стимуляторы Друкхари" },
  thornsCoronus:          { gp: 2, scope: "" },
  ellarionRaiders:        { gp: 3, scope: "имперское снаряжение" },
  dist_pandaymon:         { gp: 3, scope: "оружие и броня Друкхари" },
  kab_bushuyushchey_buri: { gp: 3, scope: "имперское снаряжение" },
  wych_nasiliya:          { gp: 2, scope: "" },
  wych_trinadcatoy_nochi: { gp: 3, scope: "" }
};

const ORIGIN_INF_BONUSES = {
  dist_vysokiy_kommorag: 6
};

const ORIGIN_WOUNDS_MODS = {
  idrahae: 4,
  cov_dvenadcati: -3
};

const ORIGIN_PR_BONUSES = {
  furtaRith: 1,
  eysikTann: 1
};

// ════════════════════════════════════════════════════════════════════════
//  Универсальный парсер модификаторов характеристик (parseCharModifierSpec)
// ════════════════════════════════════════════════════════════════════════

function mapStatToken(raw) {
  let t = String(raw || "").trim();
  // Защита от случайных кириллических омоглифов в однобуквенных аббревиатурах
  const homoglyphs = { "А": "A", "а": "a", "Р": "P", "р": "p", "Т": "T", "т": "t", "С": "C", "с": "c", "І": "I", "і": "i" };
  if (t.length === 1 && homoglyphs[t]) t = homoglyphs[t];
  return STAT_TOKEN_MAP[t.toLowerCase()] || null;
}

function fmtSigned(n) {
  return n >= 0 ? `+${n}` : `–${Math.abs(n)}`;
}

function fmtPoolLabel(delta, count, pool, isDistinct = false) {
  const s = fmtSigned(delta);
  if (pool.length === AELDARI_MAIN_STATS.length) {
    if (count === 1) return isDistinct ? `${s} к другой характеристике` : `${s} к любой характеристике`;
    if (count === 2) return `${s} к двум характеристикам`;
    if (count === 3) return `${s} к трём характеристикам`;
    return `${s} к ${count} характеристикам`;
  }
  const abbrs = pool.map(k => STAT_ABBR[k] || k.toUpperCase()).join(" / ");
  return count > 1 ? `${s} к ${count} из (${abbrs})` : `${s} к ${abbrs}`;
}

function parseRussianCountWord(str) {
  const s = str.toLowerCase().replace(/ё/g, "е");
  if (/(?:^|[\s(])(?:четырем|четыре|4)(?=$|[\s.,)])/.test(s)) return 4;
  if (/(?:^|[\s(])(?:трем|три|3)(?=$|[\s.,)])/.test(s)) return 3;
  if (/(?:^|[\s(])(?:двум|две|два|2)(?=$|[\s.,)])/.test(s)) return 2;
  return 1;
}

function addMod(target, key, delta) {
  if (!key || !delta) return;
  target[key] = (target[key] || 0) + delta;
  if (target[key] === 0) delete target[key];
}

/**
 * Разбирает строку модификаторов характеристик из книг DoomBC Аэльдари / архетипов / субрас.
 * Возвращает:
 *   { fixed: Record<string, number>, choices: Array<ChoiceSpec>, corExprs: string[], brotherMode: boolean, brothers?: Array }
 */
export function parseCharModifierSpec(text, prefix = "orig") {
  const result = { fixed: {}, choices: [], corExprs: [], brotherMode: false };
  if (!text || typeof text !== "string") return result;

  let clean = text
    .replace(/\r?\n/g, " ")
    .replace(/[–—−]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/,{2,}/g, ",")
    .replace(/\(\s*по\s+книге[^)]*\)/gi, "")
    .replace(/\(\s*(?:на\s+выбор|по\s+выбору|на\s+усмотрение)\s*\)/gi, "")
    .replace(/\(\s*S\s+\d+\s*,\s*T\s+\d+[^)]*\)/gi, "")
    .replace(/(?:^|\s)База(?=$|\s)/gi, " ")
    .replace(/([+-])\s+(\d)/g, "$1$2")
    .trim();

  if (!clean) return result;

  // Спец-режим Братства Солнечной Вспышки (3 ветви-пресета через «или +...»)
  const branchParts = clean.split(/(?:\s*;\s*|\s+)или\s+(?=[+-]\d)/i).map(s => s.trim()).filter(Boolean);
  if (branchParts.length >= 2 && branchParts.every(p => p.includes(","))) {
    result.brotherMode = true;
    const isSolarFlare = branchParts.length === 3 && /WS/i.test(branchParts[0]) && /BS/i.test(branchParts[1]) && /I/i.test(branchParts[2]);
    const brothers = branchParts.map((part, idx) => {
      const def = isSolarFlare ? SOLAR_FLARE_BROTHERS[idx] : null;
      const id = def?.id || `branch_${idx}`;
      const label = def?.label || `Вариант ${idx + 1} (${part})`;
      return {
        id,
        name: def?.name || `Вариант ${idx + 1}`,
        label,
        chars: part,
        short: def?.short || "",
        parsed: parseCharModifierSpec(part, `${prefix}_${id}`)
      };
    });
    result.brothers = brothers;
    result.choices.push({
      id: `${prefix}_brother`,
      kind: "preset",
      label: isSolarFlare ? "Брат-командир (Братство Солнечной Вспышки)" : "Вариант характеристик",
      delta: 0,
      count: 1,
      pool: [],
      options: brothers.map(b => ({ id: b.id, label: b.label, short: b.short }))
    });
    return result;
  }

  // Разделяем на клаузы только перед следующим знаком ±число (сохраняя списки «WS, BS или I»)
  const rawClauses = [];
  // Сначала проверяем слитный общий пул «+5 и +2 к WS/BS/S/T/I»
  const sharedPoolRe = /^([+-]\d+)\s+и\s+([+-]\d+)\s+к\s+(.+)$/i;
  const roughParts = clean.split(/(?:[,;]\s*)(?=[+-]\d)/).map(s => s.trim()).filter(Boolean);
  for (const part of roughParts) {
    const sp = part.match(sharedPoolRe);
    if (sp) {
      rawClauses.push({ kind: "sharedPool", d1: Number(sp[1]), d2: Number(sp[2]), body: sp[3].trim() });
    } else {
      // Разделяем «+6 к одной Характеристике и +3 к другой» по « и (?=[+-]\d)»
      const subParts = part.split(/\s+и\s+(?=[+-]\d)/i).map(s => s.trim()).filter(Boolean);
      for (const s of subParts) rawClauses.push({ kind: "clause", text: s });
    }
  }

  let choiceIdx = 0;
  let lastAnyChoiceId = null;
  let lastAnyChoiceSign = 0;
  let lastChoiceId = null;

  const pushChoice = (delta, count, pool, isDistinct = false, explicitDistinctId = null) => {
    const id = `${prefix}_c${choiceIdx++}`;
    const distinctFrom = explicitDistinctId || (isDistinct ? lastChoiceId : null);
    const spec = {
      id,
      delta,
      count,
      pool: [...pool],
      label: fmtPoolLabel(delta, count, pool, Boolean(distinctFrom))
    };
    if (distinctFrom) spec.distinctFrom = distinctFrom;
    result.choices.push(spec);
    lastChoiceId = id;
    if (pool.length === AELDARI_MAIN_STATS.length) {
      lastAnyChoiceId = id;
      lastAnyChoiceSign = Math.sign(delta);
    }
    return id;
  };

  for (const item of rawClauses) {
    if (item.kind === "sharedPool") {
      const tokens = item.body.split(/\s*(?:или|[\/|,])\s*/i).map(mapStatToken).filter(Boolean);
      const pool = tokens.length ? [...new Set(tokens)] : AELDARI_MAIN_STATS;
      const firstId = pushChoice(item.d1, 1, pool, false);
      pushChoice(item.d2, 1, pool, true, firstId);
      continue;
    }

    const c = item.text.replace(/[.;]+$/, "").trim();
    if (!c) continue;

    // 1. Порча: +10 Cor, +2d10 Cor, +6d5 Cor, +70 Cor
    const corMatch = c.match(/^([+-])(\d+(?:d\d+)?)\s*Cor\b/i);
    if (corMatch) {
      const expr = corMatch[1] === "-" ? `-${corMatch[2]}` : corMatch[2];
      result.corExprs.push(expr);
      continue;
    }

    // 2. Ко всем характеристикам: +3 ко всем характеристикам
    const allMatch = c.match(/^([+-]\d+)\s+ко\s+всем\s+(?:характеристик|х-?к)/i);
    if (allMatch) {
      const d = Number(allMatch[1]);
      for (const st of AELDARI_MAIN_STATS) addMod(result.fixed, st, d);
      continue;
    }

    // 3. Извлекаем ведущий ±delta и тело клаузы
    const headMatch = c.match(/^([+-]\d+)\s*(.+)$/);
    if (!headMatch) continue;
    const delta = Number(headMatch[1]);
    const bodyRaw = headMatch[2].trim();
    const bodyNorm = bodyRaw.toLowerCase().replace(/ё/g, "е");

    // 4. Выбор из N любых характеристик (к трем / к двум / к одной / к характеристике / любая / другой)
    const isAnyStat =
      /^(?:к\s+)?(?:одной|двум|трем|четырем|\d+)(?=$|[\s.,)])/.test(bodyNorm) ||
      /^(?:к\s+)?(?:характеристик|х-?к|люб(?:ой|ая|ую|ым)|друг(?:ой|ая|ую|им))/.test(bodyNorm) ||
      /^\(\s*(?:люб(?:ой|ая|ую)|друг(?:ой|ая|ую))\s*\)$/.test(bodyNorm);

    if (isAnyStat) {
      const count = parseRussianCountWord(bodyNorm);
      const isExplicitOther = /друг(?:ой|ая|ую|им)/.test(bodyNorm);
      // Если на одном происхождении идёт «+X к N, –Y к M» — не позволяем класть + и – на один и тот же стат
      const isOppositePair = !isExplicitOther && lastAnyChoiceId && lastAnyChoiceSign !== 0 && Math.sign(delta) !== lastAnyChoiceSign;
      const distinctId = isExplicitOther ? lastChoiceId : (isOppositePair ? lastAnyChoiceId : null);
      pushChoice(delta, count, AELDARI_MAIN_STATS, Boolean(distinctId), distinctId);
      continue;
    }

    // 5. Явный список статов: фиксированные («+5 WS», «-5 к WS, BS») или выбор («+5 WS или BS», «-3 S/T», «-5 WS|BS|I», «-5 к WS, BS или I»)
    let statBody = bodyRaw
      .replace(/^к\s+/i, "")
      .replace(/\s+(?:на\s+выбор|по\s+выбору|на\s+усмотрение)$/i, "")
      .trim();
    if (statBody.startsWith("(") && statBody.endsWith(")")) {
      statBody = statBody.slice(1, -1).trim();
    }

    const isChoiceSep = /(?:^|\s)или(?:\s|$)|[\/|]/i.test(statBody);
    const statParts = statBody.split(/(?:\s+или\s+|\s*[\/|,]\s*)/i).map(s => s.trim()).filter(Boolean);
    const mapped = statParts.map(mapStatToken).filter(Boolean);

    if (mapped.length > 0) {
      const unique = [...new Set(mapped)];
      if (isChoiceSep && unique.length > 1) {
        pushChoice(delta, 1, unique, false);
      } else {
        for (const st of unique) addMod(result.fixed, st, delta);
      }
    }
  }

  return result;
}

/**
 * Применяет пользовательские выборы к массиву ChoiceSpec:
 * фильтрует по pool, убирает дубликаты внутри слота, соблюдает distinctFrom и лимит count.
 * Возвращает { mods: Record<string, number>, picks: Record<string, string[]> }.
 */
export function resolveChoicePicks(specs = [], picksMap = {}) {
  const mods = {};
  const picks = {};
  const chosenById = new Map();

  for (const spec of specs) {
    if (!spec || spec.kind === "preset") continue;
    const raw = picksMap?.[spec.id];
    const arr = Array.isArray(raw) ? raw : (raw ? [raw] : []);
    const allowed = new Set(spec.pool || []);
    const forbidden = spec.distinctFrom ? (chosenById.get(spec.distinctFrom) || new Set()) : new Set();

    const clean = [];
    for (const val of arr) {
      const st = mapStatToken(val) || val;
      if (!allowed.has(st) || forbidden.has(st) || clean.includes(st)) continue;
      clean.push(st);
      if (clean.length >= (spec.count || 1)) break;
    }

    picks[spec.id] = clean;
    chosenById.set(spec.id, new Set(clean));
    for (const st of clean) addMod(mods, st, spec.delta || 0);
  }

  return { mods, picks };
}

// ════════════════════════════════════════════════════════════════════════
//  Вспомогательные выжимки особенностей и единый расчёт происхождения
// ════════════════════════════════════════════════════════════════════════

function extractOriginTrait(obj, sourceLabel, extraNote = "") {
  if (!obj || !obj.special) return null;
  const full = String(obj.special).trim();
  const colonIdx = full.indexOf(":");
  const hasTitle = colonIdx > 1 && colonIdx <= 65;
  const title = hasTitle ? full.slice(0, colonIdx).trim() : (obj.label || sourceLabel);
  const body = hasTitle ? full.slice(colonIdx + 1).trim() : full;

  // Короткое резюме: предпочитаем предложения с механикой, ограничиваем длину
  const sentences = body.split(/(?<=[.!?])\s+/).filter(Boolean);
  const mech = sentences.filter(s =>
    /(?:Персонаж|получает|начинает|игнорирует|Очк|Hatred|Peer|Enemy|Fear|Unnatural|PR|Cor|Inf|R\d|трейт|талант|навык|[+–−-]\d)/i.test(s)
  );
  let summary = (mech.length ? mech.slice(0, 2).join(" ") : sentences[0] || body).trim();
  if (summary.length > 220) summary = `${summary.slice(0, 217).trim()}…`;
  if (extraNote) summary = `${extraNote} · ${summary}`;

  return {
    name: `${title} (${obj.label || sourceLabel})`,
    source: obj.label || sourceLabel,
    benefit: extraNote ? `${extraNote}\n${full}` : full,
    summary
  };
}

/**
 * Единый расчёт всех происхождений, модификаторов характеристик, выборов, Порчи, Судьбы,
 * Очков Снаряжения, Влияния и черт происхождения для Аэльдари (мастер создания и лист актора).
 */
export function computeAeldariOriginBundle(S = {}, { arch = null, sub = null } = {}) {
  const branch = S?.raceKey || S?.race || "";
  const pastKey = branch === "ynnari"
    ? (S?.ynnariPast || "")
    : branch === "harlequin"
      ? (S?.harlequinPast || "")
      : "";
  const effBranch = effectiveAeldariBranch(branch, pastKey);

  const worldId        = S?.world || S?.aelWorld || "";
  const bandId         = S?.band || S?.aelBand || "";
  const districtId     = S?.drukhariDistrict || "";
  const factionId      = S?.drukhariFaction || "";
  const masqueId       = S?.harlequinMasque || "";
  const roleMaskId     = S?.harlequinRoleMask || "";
  const exoditeWorldId = S?.exoditeWorld || (effBranch === "exodite" ? "standard" : "");

  const worldObj        = effBranch === "azuriane"  ? getWorld(worldId) : null;
  const bandObj         = isAeldariBranch(branch)   ? getBand(bandId) : null;
  const districtObj     = effBranch === "drukhari"  ? getDrukhariDistrict(districtId) : null;
  const factionObj      = effBranch === "drukhari"  ? getDrukhariFaction(factionId) : null;
  const masqueObj       = effBranch === "harlequin" ? getMasque(masqueId) : null;
  const roleMaskObj     = effBranch === "harlequin" ? getHarlequinRoleMask(roleMaskId) : null;
  const exoditeWorldObj = effBranch === "exodite"   ? (getExoditeWorld(exoditeWorldId) || getExoditeWorld("standard")) : null;

  const fixedMods = {};
  const choiceSpecs = [];
  const corExprs = [];
  const originTraits = [];
  const summaryLines = [];

  let fateMod = 0;
  let gpBonus = 0;
  let infBonus = 0;
  let woundsMod = 0;
  let prBonus = 0;

  const originPicks = S?.aelOriginPicks || {};

  const applyOriginBonuses = (obj) => {
    if (!obj) return;
    if (ORIGIN_FATE_MODS[obj.id])   fateMod += ORIGIN_FATE_MODS[obj.id];
    if (ORIGIN_GP_BONUSES[obj.id])  gpBonus += ORIGIN_GP_BONUSES[obj.id].gp;
    if (ORIGIN_INF_BONUSES[obj.id]) infBonus += ORIGIN_INF_BONUSES[obj.id];
    if (ORIGIN_WOUNDS_MODS[obj.id]) woundsMod += ORIGIN_WOUNDS_MODS[obj.id];
    if (ORIGIN_PR_BONUSES[obj.id])  prBonus += ORIGIN_PR_BONUSES[obj.id];
  };

  const applyParsedOrigin = (obj, prefix, sourceKind, skipStats = false) => {
    if (!obj) return;
    applyOriginBonuses(obj);

    if (!skipStats && obj.chars) {
      const parsed = parseCharModifierSpec(obj.chars, prefix);
      for (const [k, v] of Object.entries(parsed.fixed)) {
        if (k === "inf") infBonus += v;
        else addMod(fixedMods, k, v);
      }
      corExprs.push(...parsed.corExprs);

      if (parsed.brotherMode && Array.isArray(parsed.brothers)) {
        const presetChoice = { ...parsed.choices[0], source: obj.label };
        choiceSpecs.push(presetChoice);
        const rawPick = originPicks[presetChoice.id] ?? S?.solarFlareBrother ?? "";
        const selectedId = Array.isArray(rawPick) ? (rawPick[0] || "") : String(rawPick || "");
        const brother = parsed.brothers.find(b => b.id === selectedId) || null;
        if (brother) {
          for (const [k, v] of Object.entries(brother.parsed.fixed)) addMod(fixedMods, k, v);
          for (const ch of brother.parsed.choices) {
            choiceSpecs.push({ ...ch, source: `${obj.label} (${brother.name})` });
          }
          corExprs.push(...brother.parsed.corExprs);
        }
        const tr = extractOriginTrait(obj, sourceKind, brother ? `Командир: ${brother.name} — ${brother.short}` : "");
        if (tr) originTraits.push(tr);
        summaryLines.push(`${sourceKind}: ${obj.label}${brother ? ` (${brother.name}: ${brother.chars})` : " (выберите брата)"}`);
        return;
      }

      for (const ch of parsed.choices) {
        choiceSpecs.push({ ...ch, source: obj.label });
      }
    }

    const tr = extractOriginTrait(obj, sourceKind);
    if (tr) originTraits.push(tr);
    summaryLines.push(
      skipStats
        ? `${sourceKind}: ${obj.label} (только особенность, без модификаторов характеристик)`
        : `${sourceKind}: ${obj.label}${obj.chars ? ` (${obj.chars})` : ""}`
    );
  };

  if (worldObj)    applyParsedOrigin(worldObj, "world", "Мир-Корабль", false);
  if (bandObj)     applyParsedOrigin(bandObj, "band", "Корсарская Банда", Boolean(S?.aelBandNoStats));
  if (districtObj) applyParsedOrigin(districtObj, "district", "Район Комморага", false);
  if (factionObj)  applyParsedOrigin(factionObj, "faction", "Фракция Друкхари", Boolean(S?.drukhariFactionNoStats));
  if (masqueObj)   applyParsedOrigin(masqueObj, "masque", "Маска Арлекинов", false);

  if (roleMaskObj) {
    originTraits.push({
      name: `${roleMaskObj.name} (${roleMaskObj.rune})`,
      source: "Мириада Масок",
      benefit: roleMaskObj.benefit,
      summary: roleMaskObj.short
    });
    summaryLines.push(`Маска роли: ${roleMaskObj.name} (${roleMaskObj.rune}) — ${roleMaskObj.short}`);
  }

  if (exoditeWorldObj) {
    for (const [k, v] of Object.entries(exoditeWorldObj.mods || {})) addMod(fixedMods, k, v);
    summaryLines.push(`Девичий Мир: ${exoditeWorldObj.label} (${exoditeWorldObj.chars})`);
  }

  // Резолвим пользовательские выборы по происхождениям
  const resolvedOrigin = resolveChoicePicks(choiceSpecs, originPicks);
  const resolvedMods = { ...fixedMods };
  for (const [k, v] of Object.entries(resolvedOrigin.mods)) addMod(resolvedMods, k, v);

  // Выборы характеристик архетипа (arch.charChoice)
  const archParsed = arch?.charChoice ? parseCharModifierSpec(arch.charChoice, "arch") : null;
  const archChoiceSpecs = (archParsed?.choices || []).map(ch => ({ ...ch, source: arch?.name || "Архетип" }));
  const resolvedArchPicks = resolveChoicePicks(archChoiceSpecs, S?.archCharPicks || {});
  const resolvedArchMods = { ...(archParsed?.fixed || {}) };
  for (const [k, v] of Object.entries(resolvedArchPicks.mods)) addMod(resolvedArchMods, k, v);

  // Выборы характеристик субрасы (sub.charChoice, напр. Эльданар «+2 к трём на выбор»)
  const subParsed = sub?.charChoice ? parseCharModifierSpec(sub.charChoice, "sub") : null;
  const subChoiceSpecs = (subParsed?.choices || []).map(ch => ({ ...ch, source: sub?.label || "Субраса" }));
  const resolvedSubPicks = resolveChoicePicks(subChoiceSpecs, S?.subCharPicks || {});
  const resolvedSubMods = { ...(subParsed?.fixed || {}) };
  for (const [k, v] of Object.entries(resolvedSubPicks.mods)) addMod(resolvedSubMods, k, v);

  // Итоговые сводные теги для досье и боковой панели
  if (fateMod)   summaryLines.push(`Очки Судьбы от происхождения: ${fmtSigned(fateMod)}`);
  if (gpBonus)   summaryLines.push(`Очки Снаряжения от происхождения: +${gpBonus}`);
  if (infBonus)  summaryLines.push(`Влияние от происхождения: +${infBonus} Inf`);
  if (woundsMod) summaryLines.push(`Раны от происхождения: ${fmtSigned(woundsMod)}`);
  if (prBonus)   summaryLines.push(`Пси-рейтинг от происхождения: +${prBonus} PR`);
  if (corExprs.length) summaryLines.push(`Порча от происхождения: +${corExprs.join(" + ")} Cor`);

  return {
    branch,
    effBranch,
    worldObj,
    bandObj,
    districtObj,
    factionObj,
    masqueObj,
    roleMaskObj,
    exoditeWorldObj,
    fixedMods,
    choiceSpecs,
    resolvedMods,
    archChoiceSpecs,
    resolvedArchMods,
    subChoiceSpecs,
    resolvedSubMods,
    corExprs,
    fateMod,
    gpBonus,
    infBonus,
    woundsMod,
    prBonus,
    originTraits,
    summaryLines
  };
}

/**
 * Проверяет каноничные ограничения сочетания Района Комморага, Фракции Друкхари, субрасы и архетипа.
 * Возвращает массив предупреждений (строк на русском).
 */
export function checkDrukhariOriginRestrictions({ districtId = "", factionId = "", subKey = "", archKey = "" } = {}) {
  const warnings = [];
  const district = districtId ? getDrukhariDistrict(districtId) : null;
  const faction  = factionId ? getDrukhariFaction(factionId) : null;

  if (district?.truebornOnly && subKey !== "truebornDrukhari") {
    warnings.push("Высокий Коммораг — только для Истиннорождённого Кабалита.");
  }
  if (district?.noTrueborn && subKey === "truebornDrukhari") {
    warnings.push("Нижний Коммораг — недоступен Истиннорождённому Кабалиту.");
  }
  if (faction?.districtReq && districtId !== faction.districtReq) {
    warnings.push("Кабал Чёрного Сердца — доступен только персонажам из Высокого Комморага.");
  }
  if (faction?.femaleOnly) {
    warnings.push("Кабал Кастраторов — только для персонажей женского пола.");
  }
  if (faction?.wrackOnly && subKey !== "wrack" && archKey !== "drAlchemist") {
    warnings.push("Ковены Гемункулов — для Развалин (Wrack) и учеников Гемункулов (Алхимик).");
  }
  if (archKey === "drOutcast" && faction) {
    warnings.push("Неприкаянный обычно не состоит в Кабале, Культе Ведьм или Ковене Гемункулов.");
  }

  return warnings;
}
