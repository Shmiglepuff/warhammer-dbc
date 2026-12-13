// module/helpers/hacking-engines.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Чистые движки (генераторы + валидаторы) для всех 7 мини-игр взлома
//  и гибридного расчёта фор от навыков персонажа Warhammer DBC.
//  100% Node-тестируемый слой без зависимости от DOM / Foundry UI.
// ═════════════════════════════════════════════════════════════════════════════

import {
  HACK_DIFFICULTY_TIERS,
  HACK_GAME_MAP,
  HACK_MATRIX_ALPHABETS,
  HACK_MATRIX_BYTES,
  HACK_WORD_PAIRS_2,
  HACK_WORD_TRIPLES_3,
  HACK_WORDLE_CLEAN,
  hackLevelToTier,
  resolveHackLevel
} from "../constants/hacking-minigames.mjs";
import { computeActorCyberDefense, resolveSkillEffectiveTotal } from "./noosphere-hacking.mjs";
import { evaluateFatiguePenalty } from "./fatigue.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const optInt = (v, lo, hi) => {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) && n > 0 ? clamp(n, lo, hi) : 0;
};
const optNonNeg = (v, lo, hi) => {
  if (v === "" || v === null || v === undefined) return -1;
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) && n >= 0 ? clamp(n, lo, hi) : -1;
};
const optFloat = (v, lo, hi) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? clamp(n, lo, hi) : 0;
};

/** Санитизировать и нормализовать объект тонкой настройки мини-игры. */
export function sanitizeHackCustom(raw = {}) {
  const c = (raw && typeof raw === "object") ? raw : {};
  const opsSet = new Set(["auto", "addsub", "mul", "all", "twostep"]);
  const strictSet = new Set(["wide", "normal", "tight"]);
  const lpModeSet = new Set(["both", "timing", "skyrim"]);
  const alphaSet = new Set(["hex", "bin", "runes"]);
  const swSet = new Set(["off", "light", "normal", "strong"]);
  const cleanText = (v, max = 900) => String(v ?? "").trim().slice(0, max);
  const cleanWord = (v) => String(v ?? "").trim().toUpperCase().replace(/[^А-ЯA-Z0-9Ё]/g, "").replace(/Ё/g, "Е").slice(0, 10);
  const rawSeed = (c.seed === "" || c.seed === null || c.seed === undefined) ? null : Math.trunc(Number(c.seed));
  return {
    timeSec: optInt(c.timeSec, 10, 600),
    noTimer: Boolean(c.noTimer),
    timeScale: optFloat(c.timeScale, 0.5, 2.5) || 1,
    maxMistakes: optInt(c.maxMistakes, 1, 12),
    hints: optNonNeg(c.hints, 0, 5),
    hybrid: c.hybrid !== false && c.skillWeight !== "off",
    skillWeight: swSet.has(String(c.skillWeight)) ? String(c.skillWeight) : (c.hybrid === false ? "off" : "normal"),
    seed: Number.isFinite(rawSeed) && rawSeed > 0 ? rawSeed : null,
    mathCount: optInt(c.mathCount, 1, 20),
    mathOps: opsSet.has(String(c.mathOps)) ? String(c.mathOps) : "auto",
    mathCustomItems: cleanText(c.mathCustomItems, 900),
    wordsCols: (Number(c.wordsCols) === 2 || Number(c.wordsCols) === 3) ? Number(c.wordsCols) : 0,
    wordsCount: optInt(c.wordsCount, 2, 10),
    wordsCustomList: cleanText(c.wordsCustomList, 900),
    wordleLen: optInt(c.wordleLen, 4, 10),
    wordleCandidates: optInt(c.wordleCandidates, 4, 20),
    wordleDecoys: optNonNeg(c.wordleDecoys, 0, 6),
    wordleCustomPassword: cleanWord(c.wordleCustomPassword),
    wordleCustomPool: cleanText(c.wordleCustomPool, 900),
    matrixSize: optInt(c.matrixSize, 4, 7),
    matrixSeqLen: optInt(c.matrixSeqLen, 2, 6),
    matrixBuffer: optInt(c.matrixBuffer, 3, 9),
    matrixAlphabet: alphaSet.has(String(c.matrixAlphabet)) ? String(c.matrixAlphabet) : "hex",
    mazeCols: optInt(c.mazeCols, 5, 15),
    mazeRows: optInt(c.mazeRows, 4, 10),
    mazeShields: optNonNeg(c.mazeShields, 0, 3),
    mazeStrictness: strictSet.has(String(c.mazeStrictness)) ? String(c.mazeStrictness) : "normal",
    mazeFog: Boolean(c.mazeFog),
    signalSize: optInt(c.signalSize, 4, 7),
    signalEditableCols: optInt(c.signalEditableCols, 2, 7),
    signalRelays: optNonNeg(c.signalRelays, 0, 3),
    lockpickMode: lpModeSet.has(String(c.lockpickMode)) ? String(c.lockpickMode) : "both",
    lockpickPins: optInt(c.lockpickPins, 1, 7),
    lockpickZoneScale: optFloat(c.lockpickZoneScale, 0.5, 1.8),
    lockpickSpeedScale: optFloat(c.lockpickSpeedScale, 0.5, 1.8),
    lockpickPicks: optInt(c.lockpickPicks, 1, 10),
    lockpickReverse: Boolean(c.lockpickReverse)
  };
}

function applyTimeCustom(autoSec, custom) {
  const c = sanitizeHackCustom(custom);
  if (c.noTimer) return 0;
  if (c.timeSec > 0) return c.timeSec;
  return clamp(Math.round(autoSec * c.timeScale), 12, 600);
}

function buildMathChoices(answer, rng) {
  const opts = new Set([answer]);
  const offsets = [-10, -5, -3, -2, -1, 1, 2, 3, 5, 10, 12, -12];
  let guard = 0;
  while (opts.size < 4 && guard++ < 40) {
    const d = pickOne(rng, offsets);
    const cand = answer + d;
    if (cand >= 0 && cand !== answer) opts.add(cand);
  }
  let fallback = 1;
  while (opts.size < 4) opts.add(answer + fallback++);
  return shuffle(rng, [...opts]);
}

function parseCustomMathItems(raw, rng) {
  if (!raw) return [];
  const out = [];
  for (const line of String(raw).split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const eqIdx = t.lastIndexOf("=");
    if (eqIdx <= 0) continue;
    const expr = t.slice(0, eqIdx).trim();
    const ans = Number(t.slice(eqIdx + 1).trim());
    if (!expr || !Number.isFinite(ans)) continue;
    const answer = Math.round(ans);
    out.push({ expr, answer, choices: buildMathChoices(answer, rng) });
  }
  return out.slice(0, 20);
}

function parseCustomWordsList(raw) {
  if (!raw) return [];
  const out = [];
  for (const line of String(raw).split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const parts = t.split("|").map(s => s.trim().toUpperCase()).filter(Boolean);
    if (parts.length === 2 || parts.length === 3) out.push(parts);
  }
  return out;
}

/** Простой детерминированный PRNG (mulberry32) при передаче seed, иначе Math.random. */
export function makeRng(seed = null) {
  if (seed === null || seed === undefined) return Math.random;
  let t = (Number(seed) >>> 0) || 0x6d2b79f5;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function pickOne(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function shuffle(rng, arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ── Гибридный расчёт фор от навыков персонажа ────────────────────────────────

const LOCKPICK_TOOL_RE = /multikey|мультиключ|отмычк|lockpick|ауспекс|auspex|combi-?tool|комби-?инструмент|инструмент.*взлом/i;
const CYBER_TOOL_RE = /combi-?tool|комби-?инструмент|data-?slate|дата-?слэйт|инфопланшет|ауспекс|auspex|дешифратор|когитатор.*взлом|мехадендрит|mechadendrite|comm-?leech|комм-?пиявк/i;

function detectGearBonus(actor, isMechanical) {
  const items = actor?.items ? [...actor.items] : [];
  const rx = isMechanical ? LOCKPICK_TOOL_RE : CYBER_TOOL_RE;
  let bonus = 0;
  let label = "";
  for (const it of items) {
    if (!it || !["gear", "tool", "implant", "cybernetic"].includes(it.type)) continue;
    const nm = String(it.name || "");
    if (!rx.test(nm)) continue;
    const q = String(it.system?.quality || "common").toLowerCase();
    const b = q === "best" || q === "artisan" ? 20 : q === "good" ? 15 : 10;
    if (b > bonus) {
      bonus = b;
      label = nm.split("/")[0].trim();
    }
  }
  return { bonus, label };
}

/**
 * Рассчитывает профиль сложности и конкретные игровые форы от навыков персонажа.
 * Работает как с живым Actor, так и без него (тренировочный / чистый режим).
 */
export function computeHackAssist(actor, {
  gameKey = "matrix",
  level = null,
  security = "medium",
  infoWard = 0,
  extraMod = 0,
  hybrid = true,
  skillWeight = "normal"
} = {}) {
  const effHybrid = hybrid !== false && skillWeight !== "off";
  const weightK = skillWeight === "strong" ? 1.45 : skillWeight === "light" ? 0.55 : skillWeight === "off" ? 0 : 1;
  const effLevel = resolveHackLevel(level ?? security, infoWard);
  const tier = hackLevelToTier(effLevel);
  const tierMeta = HACK_DIFFICULTY_TIERS[tier - 1] || HACK_DIFFICULTY_TIERS[2];
  const gameMeta = HACK_GAME_MAP[gameKey] || HACK_GAME_MAP.matrix;
  const isMechanical = gameMeta.skill === "security";
  const ward = Math.max(0, Math.trunc(Number(infoWard) || 0));
  const extMod = Number(extraMod) || 0;

  let techTotal = 0;
  let secTotal = 0;
  let uplinkMod = 0;
  let fatPen = 0;
  let gear = { bonus: 0, label: "" };
  let isTechpriest = false;

  if (actor?.system) {
    const def = computeActorCyberDefense(actor);
    techTotal = def.techUseTotal;
    secTotal = def.securityTotal;
    uplinkMod = (!isMechanical && def.connected) ? (def.uplink?.testMod || 0) : 0;
    fatPen = evaluateFatiguePenalty(actor, "int").penalty;
    gear = detectGearBonus(actor, isMechanical);
    isTechpriest = Boolean(def.isTechpriest);
  } else {
    techTotal = 35;
    secTotal = 35;
  }

  const baseSkill = isMechanical
    ? secTotal
    : Math.min(techTotal + uplinkMod, secTotal);
  const skillLabel = isMechanical
    ? `Security(I) ${secTotal}`
    : `min(Tech-Use ${techTotal}${uplinkMod ? `${uplinkMod > 0 ? "+" : ""}${uplinkMod}` : ""}, Security ${secTotal})`;

  const d100Threshold = clamp(
    baseSkill + tierMeta.mod + gear.bonus + fatPen + extMod,
    1,
    99
  );

  // Ожидаемый «средний» порог для данного тира ~ 40; разница даёт фору или усложнение.
  const delta = effHybrid && actor?.system ? (d100Threshold - 40) * weightK : 0;
  const assistRank = !effHybrid || !actor?.system
    ? 0
    : delta >= 35 ? 3
    : delta >= 20 ? 2
    : delta >= 8  ? 1
    : delta <= -20 ? -2
    : delta <= -8  ? -1
    : 0;

  const timeMult = clamp(1 + assistRank * 0.14 * weightK + (effHybrid && isTechpriest && !isMechanical ? 0.08 * weightK : 0), 0.72, 1.65);
  const extraAttempts = effHybrid ? (assistRank >= 2 ? 2 : assistRank >= 1 ? 1 : 0) : 0;
  const extraBuffer = effHybrid ? (assistRank >= 2 ? 2 : assistRank >= 1 ? 1 : 0) : 0;
  const zoneScale = clamp(1 + assistRank * 0.12 * weightK, 0.8, 1.45);
  const hints = !effHybrid ? 0 : (assistRank >= 2 || isTechpriest ? 2 : assistRank >= 0 ? 1 : 0);
  const mazeShield = (effHybrid && assistRank >= 2 && effLevel <= 6) ? 1 : 0;

  const chips = [];
  if (actor?.system && effHybrid) {
    const pct = Math.round((timeMult - 1) * 100);
    if (pct !== 0) chips.push({ tone: pct > 0 ? "ok" : "warn", text: `Время ${pct > 0 ? "+" : ""}${pct}%` });
    if (extraAttempts > 0) chips.push({ tone: "ok", text: `Попытки +${extraAttempts}` });
    if (gameKey === "matrix" && extraBuffer > 0) chips.push({ tone: "ok", text: `Буфер +${extraBuffer}` });
    if (gameKey === "lockpick" && zoneScale !== 1) {
      const zp = Math.round((zoneScale - 1) * 100);
      chips.push({ tone: zp > 0 ? "ok" : "warn", text: `Зона ${zp > 0 ? "+" : ""}${zp}%` });
    }
    if (gameKey === "maze" && mazeShield > 0) chips.push({ tone: "ok", text: `Щит касания ×${mazeShield}` });
    if (hints > 0) chips.push({ tone: "info", text: `Подсказки ×${hints}` });
    if (gear.bonus > 0) chips.push({ tone: "info", text: `${gear.label} (+${gear.bonus})` });
    if (isTechpriest && !isMechanical) chips.push({ tone: "info", text: "Дух Машины (+8% время)" });
  }
  if (ward > 0) chips.push({ tone: "warn", text: `Инфограждение ${ward}` });

  return {
    level: effLevel,
    tier,
    tierMeta,
    gameKey,
    gameMeta,
    isMechanical,
    infoWard: ward,
    techTotal,
    secTotal,
    uplinkMod,
    fatPen,
    gearBonus: gear.bonus,
    gearLabel: gear.label,
    skillLabel,
    d100Threshold,
    assistRank,
    timeMult,
    extraAttempts,
    extraBuffer,
    zoneScale,
    hints,
    mazeShield,
    chips
  };
}

// ── 1. МАТЕМАТИКА («Арифметика Логиса») ──────────────────────────────────────

function makeMathItem(level, rng) {
  let expr = "";
  let answer = 0;
  if (level <= 2) {
    const isAdd = rng() < 0.55;
    if (isAdd) {
      const a = randInt(rng, 4, level === 1 ? 24 : 45);
      const b = randInt(rng, 3, level === 1 ? 19 : 38);
      expr = `${a} + ${b}`;
      answer = a + b;
    } else {
      const a = randInt(rng, 12, level === 1 ? 35 : 60);
      const b = randInt(rng, 3, a - 1);
      expr = `${a} − ${b}`;
      answer = a - b;
    }
  } else if (level <= 4) {
    const op = randInt(rng, 0, 2);
    if (op === 0) {
      const a = randInt(rng, 18, 75), b = randInt(rng, 12, 65);
      expr = `${a} + ${b}`; answer = a + b;
    } else if (op === 1) {
      const a = randInt(rng, 25, 95), b = randInt(rng, 9, a - 4);
      expr = `${a} − ${b}`; answer = a - b;
    } else {
      const a = randInt(rng, 3, level === 3 ? 9 : 12);
      const b = randInt(rng, 3, level === 3 ? 9 : 11);
      expr = `${a} × ${b}`; answer = a * b;
    }
  } else if (level <= 6) {
    const op = randInt(rng, 0, 3);
    if (op === 0) {
      const a = randInt(rng, 35, 140), b = randInt(rng, 24, 120);
      expr = `${a} + ${b}`; answer = a + b;
    } else if (op === 1) {
      const a = randInt(rng, 60, 180), b = randInt(rng, 19, a - 10);
      expr = `${a} − ${b}`; answer = a - b;
    } else if (op === 2) {
      const a = randInt(rng, 6, 15), b = randInt(rng, 4, 13);
      expr = `${a} × ${b}`; answer = a * b;
    } else {
      const b = randInt(rng, 3, 12), ans = randInt(rng, 4, 16);
      expr = `${b * ans} ÷ ${b}`; answer = ans;
    }
  } else if (level <= 8) {
    const mode = randInt(rng, 0, 3);
    if (mode === 0) {
      const a = randInt(rng, 6, 14), b = randInt(rng, 4, 12), c = randInt(rng, 5, 35);
      expr = `${a} × ${b} + ${c}`; answer = a * b + c;
    } else if (mode === 1) {
      const a = randInt(rng, 7, 15), b = randInt(rng, 5, 12);
      const prod = a * b;
      const c = randInt(rng, 6, Math.min(45, prod - 3));
      expr = `${a} × ${b} − ${c}`; answer = prod - c;
    } else if (mode === 2) {
      const b = randInt(rng, 4, 14), ans = randInt(rng, 6, 19);
      expr = `${b * ans} ÷ ${b}`; answer = ans;
    } else {
      const a = randInt(rng, 4, 16), b = randInt(rng, 3, 12), c = randInt(rng, 2, 7);
      expr = `(${a} + ${b}) × ${c}`; answer = (a + b) * c;
    }
  } else {
    const mode = randInt(rng, 0, 3);
    if (mode === 0) {
      const a = randInt(rng, 8, 17), b = randInt(rng, 6, 14), c = randInt(rng, 12, 48);
      expr = `${a} × ${b} + ${c}`; answer = a * b + c;
    } else if (mode === 1) {
      const a = randInt(rng, 14, 34), b = randInt(rng, 4, a - 4), c = randInt(rng, 3, 9);
      expr = `(${a} − ${b}) × ${c}`; answer = (a - b) * c;
    } else if (mode === 2) {
      const b = randInt(rng, 5, 13), q = randInt(rng, 5, 16), c = randInt(rng, 7, 29);
      expr = `${b * q} ÷ ${b} + ${c}`; answer = q + c;
    } else {
      const a = randInt(rng, 9, 18), b = randInt(rng, 7, 13);
      const prod = a * b;
      const c = randInt(rng, 11, Math.min(60, prod - 5));
      expr = `${a} × ${b} − ${c}`; answer = prod - c;
    }
  }

  // 4 правдоподобных варианта ответа (для быстрого клика наряду с вводом с клавиатуры)
  const opts = new Set([answer]);
  const offsets = [-10, -5, -3, -2, -1, 1, 2, 3, 5, 10, 12, -12];
  let guard = 0;
  while (opts.size < 4 && guard++ < 40) {
    const d = pickOne(rng, offsets);
    const cand = answer + d;
    if (cand >= 0 && cand !== answer) opts.add(cand);
  }
  let fallback = 1;
  while (opts.size < 4) opts.add(answer + fallback++);

  return { expr, answer, choices: shuffle(rng, [...opts]) };
}

export function generateMathPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const c = sanitizeHackCustom(custom);
  const rng = makeRng(seed ?? c.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const opLevel = c.mathOps === "addsub" ? 2
    : c.mathOps === "mul" ? 4
    : c.mathOps === "all" ? 6
    : c.mathOps === "twostep" ? 9
    : lv;
  const customItems = parseCustomMathItems(c.mathCustomItems, rng);
  const count = customItems.length || c.mathCount || clamp(2 + Math.ceil(lv * 0.6), 3, 8);
  const baseSec = Math.round(count * (11.5 - lv * 0.55));
  const timeSec = applyTimeCustom(Math.max(18, Math.round(baseSec * (assist?.timeMult || 1))), c);
  const maxMistakes = c.maxMistakes || clamp(Math.max(1, 3 - Math.floor(lv / 4)) + (assist?.extraAttempts || 0), 1, 5);
  const items = customItems.length
    ? customItems
    : Array.from({ length: count }, () => makeMathItem(opLevel, rng));
  return { kind: "math", level: lv, count: items.length, timeSec, maxMistakes, items };
}

// ── 2. СБОРКА СЛОВ ИЗ ФРАГМЕНТОВ (Drag & Drop) ──────────────────────────────

export function generateWordsPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const c = sanitizeHackCustom(custom);
  const rng = makeRng(seed ?? c.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const customParsed = parseCustomWordsList(c.wordsCustomList);
  const inferredCols = customParsed.length ? customParsed[0].length : 0;
  const colCount = c.wordsCols || inferredCols || (lv >= 6 ? 3 : 2);
  const matchingCustom = customParsed.filter(p => p.length === colCount);
  const wordCount = matchingCustom.length
    ? clamp(c.wordsCount || matchingCustom.length, 2, Math.max(2, matchingCustom.length))
    : (c.wordsCount || (colCount === 2
      ? clamp(2 + Math.ceil(lv * 0.8), 3, 6)
      : clamp(3 + Math.floor((lv - 6) * 0.75), 3, 6)));

  const fallbackPool = shuffle(rng, colCount === 2 ? HACK_WORD_PAIRS_2 : HACK_WORD_TRIPLES_3);
  const pool = matchingCustom.length >= 2 ? [...matchingCustom, ...fallbackPool] : fallbackPool;
  const picked = [];
  const usedCols = Array.from({ length: colCount }, () => new Set());
  for (const parts of pool) {
    if (picked.length >= wordCount) break;
    let dup = false;
    for (let c = 0; c < colCount; c++) {
      if (usedCols[c].has(parts[c])) { dup = true; break; }
    }
    if (dup) continue;
    for (let c = 0; c < colCount; c++) usedCols[c].add(parts[c]);
    picked.push({ id: `w${picked.length}`, parts: [...parts], full: parts.join("") });
  }

  // Строим перемешанные колонки, гарантируя что правые колонки не стоят 1-в-1 напротив левой.
  const columns = [];
  for (let c = 0; c < colCount; c++) {
    let entries = picked.map(w => ({ wordId: w.id, text: w.parts[c], col: c }));
    entries = shuffle(rng, entries);
    if (c > 0 && entries.length > 1 && entries.every((e, i) => e.wordId === columns[0][i].wordId)) {
      [entries[0], entries[1]] = [entries[1], entries[0]];
    }
    columns.push(entries);
  }

  const baseSec = colCount === 2 ? (38 + wordCount * 7) : (52 + wordCount * 10);
  const timeSec = applyTimeCustom(Math.max(25, Math.round(baseSec * (assist?.timeMult || 1))), c);
  const maxMistakes = c.maxMistakes || clamp(Math.max(2, 5 - Math.floor(lv / 3)) + (assist?.extraAttempts || 0), 2, 7);
  return {
    kind: "words",
    level: lv,
    colCount,
    wordCount: picked.length,
    timeSec,
    maxMistakes,
    words: picked,
    columns
  };
}

// ── 3. СТЕНА ТЕКСТА / «ВОРДЛ НАОБОРОТ» ──────────────────────────────────────

export function evaluateWordleGuess(guess, target) {
  const g = String(guess || "").toUpperCase();
  const t = String(target || "").toUpperCase();
  const len = t.length;
  const states = Array(g.length).fill("absent");
  const freq = {};
  for (let i = 0; i < len; i++) {
    if (g[i] === t[i]) {
      states[i] = "exact";
    } else {
      freq[t[i]] = (freq[t[i]] || 0) + 1;
    }
  }
  for (let i = 0; i < g.length; i++) {
    if (states[i] === "exact") continue;
    const ch = g[i];
    if (freq[ch] > 0) {
      states[i] = "present";
      freq[ch]--;
    }
  }
  const exactCount = states.filter(s => s === "exact").length;
  const presentCount = states.filter(s => s === "present").length;
  return {
    guess: g,
    states,
    exactCount,
    presentCount,
    correct: g === t
  };
}

const NOISE_CHARS = "!@#$%^&*()-_=+[]{}|;:,.<>?/~";

export function generateWordlePuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const c = sanitizeHackCustom(custom);
  const rng = makeRng(seed ?? c.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const tier = hackLevelToTier(lv);

  const customPw = c.wordleCustomPassword && c.wordleCustomPassword.length >= 4 ? c.wordleCustomPassword : "";
  const customPoolWords = String(c.wordleCustomPool || "")
    .split(/[\r\n,;]+/)
    .map(w => w.trim().toUpperCase().replace(/[^А-ЯA-Z0-9Ё]/g, "").replace(/Ё/g, "Е"))
    .filter(w => w.length >= 4 && w.length <= 10);

  const wordLen = customPw ? customPw.length : (c.wordleLen || clamp(3 + tier, 4, 8));
  const builtinPool = shuffle(rng, HACK_WORDLE_CLEAN[wordLen] || HACK_WORDLE_CLEAN[Math.min(8, Math.max(4, wordLen))] || HACK_WORDLE_CLEAN[5]);
  const sameLenCustom = [...new Set(customPoolWords.filter(w => w.length === wordLen))];
  const merged = [...new Set([...(customPw ? [customPw] : []), ...sameLenCustom, ...builtinPool.filter(w => w.length === wordLen)])];

  const mainCount = clamp(c.wordleCandidates || (7 + lv), Math.min(4, merged.length), Math.min(20, merged.length));
  const candidates = merged.slice(0, Math.max(1, mainCount));
  if (customPw && !candidates.includes(customPw)) candidates[0] = customPw;
  const target = customPw || pickOne(rng, candidates);

  // На средней/высокой сложности добавляем слова-обманки другой длины
  const decoys = [];
  const customDiffLen = customPoolWords.filter(w => w.length !== wordLen);
  const wantDecoys = c.wordleDecoys >= 0 ? c.wordleDecoys : (lv >= 4 ? clamp(Math.floor((lv - 2) * 0.7), 2, 5) : 0);
  if (wantDecoys > 0 || customDiffLen.length > 0) {
    const targetDecoys = Math.max(wantDecoys, Math.min(6, customDiffLen.length));
    const otherLens = [4, 5, 6, 7, 8].filter(n => n !== wordLen);
    const decoyPool = [...new Set([...customDiffLen, ...shuffle(rng, otherLens.flatMap(n => HACK_WORDLE_CLEAN[n] || []))])];
    for (const w of decoyPool) {
      if (decoys.length >= targetDecoys) break;
      if (!candidates.includes(w)) decoys.push(w);
    }
  }

  const allWords = shuffle(rng, [
    ...candidates.map(w => ({ word: w, isDecoy: false })),
    ...decoys.map(w => ({ word: w, isDecoy: true }))
  ]);

  // Строим «стену текста» с 16-ричными адресами и шумовыми символами вокруг слов.
  const baseAddr = randInt(rng, 0x1000, 0xE000) & 0xFFF0;
  const wallLines = [];
  let lineIdx = 0;
  for (let i = 0; i < allWords.length; i += 2) {
    const a = allWords[i];
    const b = allWords[i + 1] || null;
    const noise = (n) => Array.from({ length: n }, () => NOISE_CHARS[Math.floor(rng() * NOISE_CHARS.length)]).join("");
    const segs = [];
    segs.push({ type: "noise", text: noise(randInt(rng, 2, 5)) });
    segs.push({ type: "word", text: a.word, isDecoy: a.isDecoy });
    segs.push({ type: "noise", text: noise(randInt(rng, 3, 6)) });
    if (b) {
      segs.push({ type: "word", text: b.word, isDecoy: b.isDecoy });
      segs.push({ type: "noise", text: noise(randInt(rng, 2, 5)) });
    }
    const addr = `0x${(baseAddr + lineIdx * 16).toString(16).toUpperCase().padStart(4, "0")}`;
    wallLines.push({ addr, segs });
    lineIdx++;
  }

  const maxAttempts = c.maxMistakes || clamp(6 - Math.floor((lv - 1) / 4) + (assist?.extraAttempts || 0), 3, 8);
  const timeSec = applyTimeCustom(Math.max(40, Math.round((65 + lv * 5) * (assist?.timeMult || 1))), c);

  return {
    kind: "wordle",
    level: lv,
    wordLen,
    target,
    candidates,
    decoys,
    wallLines,
    maxAttempts,
    timeSec
  };
}

// ── 4. МАТРИЦА БАЙТОВ (Cyberpunk 2077 Breach Protocol) ───────────────────────

export function generateMatrixPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const c = sanitizeHackCustom(custom);
  const rng = makeRng(seed ?? c.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const size = c.matrixSize || (lv <= 2 ? 4 : lv <= 5 ? 5 : lv <= 8 ? 6 : 7);
  const seqLen = clamp(c.matrixSeqLen || (lv <= 2 ? 3 : lv <= 5 ? 4 : lv <= 8 ? 5 : 6), 2, Math.min(6, size + 1));
  const autoLead = lv >= 5 ? 2 : 1;
  const requestedBuf = c.matrixBuffer || (seqLen + autoLead + (assist?.extraBuffer || 0));
  const bufferSize = clamp(Math.max(seqLen, requestedBuf), seqLen, 9);
  const leadIn = clamp(Math.min(autoLead, bufferSize - seqLen), 0, 2);
  const alphaBank = HACK_MATRIX_ALPHABETS[c.matrixAlphabet] || HACK_MATRIX_BYTES;
  const alphabetCount = clamp(5 + Math.floor(lv / 2), 5, alphaBank.length);
  const alphabet = alphaBank.slice(0, alphabetCount);

  // 1. Прокладываем гарантированно валидный чередующийся путь (строка 0 → столбец → строка ...)
  const totalPathLen = seqLen + leadIn;
  let path = null;
  for (let attempt = 0; attempt < 40 && !path; attempt++) {
    const used = new Set();
    const curPath = [];
    let axis = "row";
    let fixedIdx = 0; // начинаем строго с 1-й строки (row 0)
    let ok = true;
    for (let step = 0; step < totalPathLen; step++) {
      const options = [];
      for (let i = 0; i < size; i++) {
        const r = axis === "row" ? fixedIdx : i;
        const c = axis === "row" ? i : fixedIdx;
        if (!used.has(`${r}:${c}`)) options.push({ r, c });
      }
      if (!options.length) { ok = false; break; }
      const pick = pickOne(rng, options);
      used.add(`${pick.r}:${pick.c}`);
      curPath.push(pick);
      fixedIdx = axis === "row" ? pick.c : pick.r;
      axis = axis === "row" ? "col" : "row";
    }
    if (ok) path = curPath;
  }

  // Заполняем всю матрицу случайными байтами, затем считываем целевую последовательность с хвоста пути.
  const grid = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => pickOne(rng, alphabet))
  );
  const targetSeq = path.slice(leadIn).map(p => grid[p.r][p.c]);

  const timeSec = applyTimeCustom(Math.max(30, Math.round((45 + size * 6 + seqLen * 4) * (assist?.timeMult || 1))), c);
  return {
    kind: "matrix",
    level: lv,
    size,
    alphabet: c.matrixAlphabet,
    grid,
    targetSeq,
    bufferSize,
    leadIn,
    solutionPath: path,
    timeSec
  };
}

/** Проверяет, содержится ли `target` как непрерывная подпоследовательность внутри `buffer`, и считает текущий прогресс. */
export function evaluateMatrixBuffer(buffer, targetSeq) {
  const bLen = buffer.length;
  const tLen = targetSeq.length;
  for (let i = 0; i <= bLen - tLen; i++) {
    let all = true;
    for (let j = 0; j < tLen; j++) {
      if (buffer[i + j] !== targetSeq[j]) { all = false; break; }
    }
    if (all) return { matched: true, prefixLen: tLen };
  }
  // Наибольший суффикс буфера, совпадающий с префиксом цели
  let best = 0;
  for (let k = Math.min(bLen, tLen - 1); k >= 1; k--) {
    let ok = true;
    for (let j = 0; j < k; j++) {
      if (buffer[bLen - k + j] !== targetSeq[j]) { ok = false; break; }
    }
    if (ok) { best = k; break; }
  }
  return { matched: false, prefixLen: best };
}

export function createMatrixState(puzzle) {
  return {
    axis: "row",
    activeIndex: 0,
    used: new Set(),
    buffer: [],
    moves: [],
    prefixLen: 0,
    status: "playing"
  };
}

export function stepMatrixState(puzzle, state, r, c) {
  if (state.status !== "playing") return { ok: false, reason: "finished" };
  if (state.axis === "row" && r !== state.activeIndex) return { ok: false, reason: "wrong-row" };
  if (state.axis === "col" && c !== state.activeIndex) return { ok: false, reason: "wrong-col" };
  const key = `${r}:${c}`;
  if (state.used.has(key)) return { ok: false, reason: "used" };

  const byte = puzzle.grid[r][c];
  const nextUsed = new Set(state.used);
  nextUsed.add(key);
  const nextBuffer = [...state.buffer, byte];
  const nextMoves = [...state.moves, { r, c, byte }];
  const nextAxis = state.axis === "row" ? "col" : "row";
  const nextIndex = state.axis === "row" ? c : r;

  const ev = evaluateMatrixBuffer(nextBuffer, puzzle.targetSeq);
  let status = "playing";
  if (ev.matched) {
    status = "won";
  } else if (nextBuffer.length >= puzzle.bufferSize) {
    status = "lost";
  } else {
    // Проверяем, есть ли хотя бы одна доступная ячейка в следующей линии и хватает ли остатка буфера
    const remaining = puzzle.bufferSize - nextBuffer.length;
    const needed = puzzle.targetSeq.length - ev.prefixLen;
    let hasCell = false;
    for (let i = 0; i < puzzle.size; i++) {
      const nr = nextAxis === "row" ? nextIndex : i;
      const nc = nextAxis === "row" ? i : nextIndex;
      if (!nextUsed.has(`${nr}:${nc}`)) { hasCell = true; break; }
    }
    if (!hasCell || remaining < needed) status = "lost";
  }

  return {
    ok: true,
    state: {
      axis: nextAxis,
      activeIndex: nextIndex,
      used: nextUsed,
      buffer: nextBuffer,
      moves: nextMoves,
      prefixLen: ev.prefixLen,
      status
    }
  };
}

// ── 5. ЛАБИРИНТ С КУРСОРОМ («Канал Трассировки») ─────────────────────────────

// Битовые маски открытых проходов в ячейке лабиринта
export const MAZE_N = 1;
export const MAZE_E = 2;
export const MAZE_S = 4;
export const MAZE_W = 8;

const MAZE_DIRS = [
  { bit: MAZE_N, opp: MAZE_S, dr: -1, dc: 0 },
  { bit: MAZE_E, opp: MAZE_W, dr: 0, dc: 1 },
  { bit: MAZE_S, opp: MAZE_N, dr: 1, dc: 0 },
  { bit: MAZE_W, opp: MAZE_E, dr: 0, dc: -1 }
];

export function generateMazePuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const c = sanitizeHackCustom(custom);
  const rng = makeRng(seed ?? c.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const dims = [
    [6, 4], [7, 5], [8, 5], [9, 6], [10, 6],
    [11, 7], [12, 8], [13, 8], [14, 9], [15, 10]
  ][lv - 1];
  const cols = c.mazeCols || dims[0];
  const rows = c.mazeRows || dims[1];

  // Итеративный DFS (гарантированное связное дерево без замкнутых комнат)
  const cells = Array.from({ length: rows }, () => Array(cols).fill(0));
  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
  const stack = [{ r: 0, c: 0 }];
  visited[0][0] = true;

  while (stack.length) {
    const cur = stack[stack.length - 1];
    const dirs = shuffle(rng, MAZE_DIRS);
    let moved = false;
    for (const d of dirs) {
      const nr = cur.r + d.dr;
      const nc = cur.c + d.dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !visited[nr][nc]) {
        cells[cur.r][cur.c] |= d.bit;
        cells[nr][nc] |= d.opp;
        visited[nr][nc] = true;
        stack.push({ r: nr, c: nc });
        moved = true;
        break;
      }
    }
    if (!moved) stack.pop();
  }

  // Находим кратчайший путь BFS (для подсказки маршрута и проверки связности)
  const parent = new Map();
  const q = [{ r: 0, c: 0 }];
  parent.set("0:0", null);
  while (q.length) {
    const cur = q.shift();
    if (cur.r === rows - 1 && cur.c === cols - 1) break;
    for (const d of MAZE_DIRS) {
      if (!(cells[cur.r][cur.c] & d.bit)) continue;
      const nr = cur.r + d.dr, nc = cur.c + d.dc;
      const k = `${nr}:${nc}`;
      if (!parent.has(k)) { parent.set(k, cur); q.push({ r: nr, c: nc }); }
    }
  }
  const solution = [];
  let ptr = { r: rows - 1, c: cols - 1 };
  while (ptr) {
    solution.unshift(ptr);
    ptr = parent.get(`${ptr.r}:${ptr.c}`) || null;
  }

  // Геометрия холста (фиксированная логическая система координат для чёткого хит-теста)
  const width = 560;
  const height = 360;
  const pad = 12;
  const cellW = (width - pad * 2) / cols;
  const cellH = (height - pad * 2) / rows;
  const strictFactor = c.mazeStrictness === "wide" ? 0.78 : c.mazeStrictness === "tight" ? 1.24 : 1;
  const wallHalf = clamp(Math.min(cellW, cellH) * (0.11 + lv * 0.009) * strictFactor, 2.0, 7.2);
  const cursorRadius = clamp(Math.min(cellW, cellH) * 0.14 * strictFactor, 2.5, 6.8);
  const timeSec = applyTimeCustom(Math.max(20, Math.round((32 + lv * 3.5) * (assist?.timeMult || 1))), c);
  const shields = c.mazeShields >= 0 ? c.mazeShields : (assist?.mazeShield || 0);

  return {
    kind: "maze",
    level: lv,
    cols,
    rows,
    cells,
    solution,
    width,
    height,
    fog: Boolean(c.mazeFog),
    pad,
    cellW,
    cellH,
    wallHalf,
    cursorRadius,
    start: { r: 0, c: 0 },
    goal: { r: rows - 1, c: cols - 1 },
    shields,
    timeSec
  };
}

/** Точечный тест касания стенки лабиринта (и выхода за рамки поля). */
export function isMazePointBlocked(maze, x, y, radius = maze.cursorRadius) {
  const { pad, width, height, cols, rows, cellW, cellH, cells, wallHalf } = maze;
  const r = Math.max(1, Number(radius) || 2) + wallHalf;
  if (x - r < pad || x + r > width - pad || y - r < pad || y + r > height - pad) return true;

  const c = clamp(Math.floor((x - pad) / cellW), 0, cols - 1);
  const row = clamp(Math.floor((y - pad) / cellH), 0, rows - 1);
  const lx = x - (pad + c * cellW);
  const ly = y - (pad + row * cellH);
  const mask = cells[row][c];

  if (!(mask & MAZE_N) && ly < r) return true;
  if (!(mask & MAZE_S) && ly > cellH - r) return true;
  if (!(mask & MAZE_W) && lx < r) return true;
  if (!(mask & MAZE_E) && lx > cellW - r) return true;

  // Проверяем угловые столбики (пересечения стен)
  const corners = [
    [0, 0], [cellW, 0], [0, cellH], [cellW, cellH]
  ];
  for (const [cx, cy] of corners) {
    if (Math.hypot(lx - cx, ly - cy) < r * 0.92) return true;
  }
  return false;
}

/** Непрерывный хит-тест отрезка перемещения курсора (не позволяет «перепрыгнуть» стену). */
export function checkMazeSegmentCollision(maze, x0, y0, x1, y1, radius = maze.cursorRadius) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const step = Math.max(1.5, (maze.wallHalf || 3) * 0.6);
  const n = Math.max(1, Math.ceil(dist / step));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const px = x0 + (x1 - x0) * t;
    const py = y0 + (y1 - y0) * t;
    if (isMazePointBlocked(maze, px, py, radius)) return { hit: true, x: px, y: py };
  }
  return { hit: false };
}

// ── 6. МАРШРУТ СИГНАЛА (Helldivers 2 Pipeline) ───────────────────────────────

export const PIPE_N = 1;
export const PIPE_E = 2;
export const PIPE_S = 4;
export const PIPE_W = 8;

const PIPE_DIRS = [
  { bit: PIPE_N, opp: PIPE_S, dr: -1, dc: 0 },
  { bit: PIPE_E, opp: PIPE_W, dr: 0, dc: 1 },
  { bit: PIPE_S, opp: PIPE_N, dr: 1, dc: 0 },
  { bit: PIPE_W, opp: PIPE_E, dr: 0, dc: -1 }
];

export function rotatePipeMask(mask, times = 1) {
  let m = mask & 15;
  const k = ((times % 4) + 4) % 4;
  for (let i = 0; i < k; i++) {
    let next = 0;
    if (m & PIPE_N) next |= PIPE_E;
    if (m & PIPE_E) next |= PIPE_S;
    if (m & PIPE_S) next |= PIPE_W;
    if (m & PIPE_W) next |= PIPE_N;
    m = next;
  }
  return m;
}

const DECOY_PIPES = [
  PIPE_E | PIPE_W,
  PIPE_N | PIPE_S,
  PIPE_N | PIPE_E,
  PIPE_E | PIPE_S,
  PIPE_S | PIPE_W,
  PIPE_W | PIPE_N,
  PIPE_N | PIPE_E | PIPE_S,
  PIPE_E | PIPE_S | PIPE_W,
  PIPE_N | PIPE_E | PIPE_S | PIPE_W
];

export function generateSignalPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const c = sanitizeHackCustom(custom);
  const rng = makeRng(seed ?? c.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const dim = c.signalSize || (lv <= 2 ? 4 : lv <= 5 ? 5 : lv <= 8 ? 6 : 7);
  const cols = dim;
  const rows = dim;

  // Строим монотонный по колонкам (или с аккуратными вертикальными поворотами) путь слева направо.
  const entryRow = randInt(rng, 0, rows - 1);
  let curRow = entryRow;
  const path = [{ r: curRow, c: 0 }];
  for (let c = 0; c < cols - 1; c++) {
    // На текущем столбце можем сместиться вверх/вниз на 0..2 клетки (создавая Г/L-повороты!)
    const maxShift = lv <= 2 ? 1 : Math.min(2, rows - 1);
    const wantShift = rng() < (0.45 + lv * 0.04) ? randInt(rng, -maxShift, maxShift) : 0;
    const targetRow = clamp(curRow + wantShift, 0, rows - 1);
    while (curRow !== targetRow) {
      curRow += targetRow > curRow ? 1 : -1;
      path.push({ r: curRow, c });
    }
    path.push({ r: curRow, c: c + 1 });
  }
  const exitRow = curRow;

  // Преобразуем путь в маски сегментов (─, │, ┌, ┐, └, ┘)
  const solvedMasks = Array.from({ length: rows }, () => Array(cols).fill(0));
  for (let i = 0; i < path.length; i++) {
    const cur = path[i];
    const prev = i > 0 ? path[i - 1] : null;
    const next = i < path.length - 1 ? path[i + 1] : null;
    let mask = 0;
    if (!prev) mask |= PIPE_W; // вход слева (точка A)
    else {
      if (prev.r < cur.r) mask |= PIPE_N;
      else if (prev.r > cur.r) mask |= PIPE_S;
      else if (prev.c < cur.c) mask |= PIPE_W;
      else if (prev.c > cur.c) mask |= PIPE_E;
    }
    if (!next) mask |= PIPE_E; // выход справа (точка B)
    else {
      if (next.r < cur.r) mask |= PIPE_N;
      else if (next.r > cur.r) mask |= PIPE_S;
      else if (next.c < cur.c) mask |= PIPE_W;
      else if (next.c > cur.c) mask |= PIPE_E;
    }
    solvedMasks[cur.r][cur.c] = mask;
  }

  // На высоких тирах делаем 1–2 узла пути перекрёстком/тройником для сложности,
  // а пустые клетки заполняем декоративными/обманными сегментами (не создавая ложного сквозного решения).
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (solvedMasks[r][c] !== 0) continue;
      solvedMasks[r][c] = rng() < (0.52 + lv * 0.03) ? pickOne(rng, DECOY_PIPES) : 0;
    }
  }

  // Выбираем активные колонки, которые сдвигаются циклически (как в Helldivers 2!).
  // Часть колонок остаётся уже выровненной («когда путь уже почти готов»).
  const activeCount = clamp(c.signalEditableCols || Math.min(cols, 1 + Math.ceil(lv * 0.65)), 2, cols);
  const editableCols = shuffle(rng, Array.from({ length: cols }, (_, i) => i)).slice(0, activeCount).sort((a, b) => a - b);
  const editableSet = new Set(editableCols);

  const grid = solvedMasks.map(row => [...row]);
  const colShifts = Array(cols).fill(0);
  const targetShifts = Array(cols).fill(0);

  for (const colIdx of editableCols) {
    const shift = randInt(rng, 1, rows - 1);
    colShifts[colIdx] = shift;
    const origCol = Array.from({ length: rows }, (_, r) => solvedMasks[r][colIdx]);
    for (let r = 0; r < rows; r++) {
      grid[(r + shift) % rows][colIdx] = origCol[r];
    }
  }

  // На высокой сложности (Lv 7–10) или по настройке поворачиваем 1–3 релейных узла
  const rotatableCells = new Set();
  const rotTarget = c.signalRelays >= 0 ? c.signalRelays : (lv >= 9 ? 2 : lv >= 7 ? 1 : 0);
  if (rotTarget > 0) {
    const candidates = shuffle(rng, path.filter(p => editableSet.has(p.c) && solvedMasks[p.r][p.c] !== (PIPE_N | PIPE_E | PIPE_S | PIPE_W)));
    for (const p of candidates.slice(0, rotTarget)) {
      const shiftedR = (p.r + colShifts[p.c]) % rows;
      const curM = grid[shiftedR][p.c];
      const rot = rotatePipeMask(curM, randInt(rng, 1, 3));
      if (rot !== curM) {
        grid[shiftedR][p.c] = rot;
        rotatableCells.add(`${shiftedR}:${p.c}`);
      }
    }
  }

  // Гарантируем, что сдвинутая сетка НЕ решена на старте из-за случайного обманного сегмента
  let guardTries = 0;
  while (traceSignalFlow({ rows, cols, entryRow, exitRow, grid }).reachedExit && guardTries < 6) {
    guardTries++;
    const colIdx = editableCols[guardTries % editableCols.length];
    const origCol = Array.from({ length: rows }, (_, r) => grid[r][colIdx]);
    for (let r = 0; r < rows; r++) grid[(r + 1) % rows][colIdx] = origCol[r];
    colShifts[colIdx] = (colShifts[colIdx] + 1) % rows;
    if (rotatableCells.size) {
      const nextRot = new Set([...rotatableCells].filter(k => Number(k.split(":")[1]) !== colIdx));
      for (const k of rotatableCells) {
        const [rr, cc] = k.split(":").map(Number);
        if (cc === colIdx) nextRot.add(`${(rr + 1) % rows}:${colIdx}`);
      }
      rotatableCells.clear();
      for (const k of nextRot) rotatableCells.add(k);
    }
  }

  const timeSec = applyTimeCustom(Math.max(30, Math.round((45 + cols * 7) * (assist?.timeMult || 1))), c);
  return {
    kind: "signal",
    level: lv,
    cols,
    rows,
    entryRow,
    exitRow,
    grid,
    editableCols,
    colShifts,
    targetShifts,
    rotatableCells: [...rotatableCells],
    solvedMasks,
    timeSec
  };
}

/** Сдвигает все ячейки в колонке `col` вверх (`delta = -1`) или вниз (`delta = +1`). */
export function shiftSignalColumn(puzzle, col, delta) {
  if (!puzzle.editableCols.includes(col)) return puzzle;
  const { rows } = puzzle;
  const d = ((delta % rows) + rows) % rows;
  const nextGrid = puzzle.grid.map(r => [...r]);
  const prevCol = Array.from({ length: rows }, (_, r) => puzzle.grid[r][col]);
  const prevRot = new Set(puzzle.rotatableCells || []);
  const nextRot = new Set([...prevRot].filter(k => Number(k.split(":")[1]) !== col));
  for (let r = 0; r < rows; r++) {
    const nr = (r + d) % rows;
    nextGrid[nr][col] = prevCol[r];
    if (prevRot.has(`${r}:${col}`)) nextRot.add(`${nr}:${col}`);
  }
  const nextShifts = [...puzzle.colShifts];
  nextShifts[col] = (nextShifts[col] + d) % rows;
  return { ...puzzle, grid: nextGrid, colShifts: nextShifts, rotatableCells: [...nextRot] };
}

/** Поворачивает сегмент реле в ячейке `(r, c)` на 90° по часовой стрелке. */
export function rotateSignalCell(puzzle, r, c) {
  const nextGrid = puzzle.grid.map(row => [...row]);
  nextGrid[r][c] = rotatePipeMask(nextGrid[r][c], 1);
  return { ...puzzle, grid: nextGrid };
}

/** Трассировка энергии от входа A (слева) к выходу B (справа) по текущему состоянию сетки. */
export function traceSignalFlow(puzzle) {
  const { rows, cols, entryRow, exitRow, grid } = puzzle;
  const powered = new Set();
  const q = [];
  if (grid[entryRow]?.[0] & PIPE_W) {
    powered.add(`${entryRow}:0`);
    q.push({ r: entryRow, c: 0 });
  }
  let maxCol = -1;
  while (q.length) {
    const { r, c } = q.shift();
    if (c > maxCol) maxCol = c;
    const m = grid[r][c];
    for (const d of PIPE_DIRS) {
      if (!(m & d.bit)) continue;
      const nr = r + d.dr;
      const nc = c + d.dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nm = grid[nr][nc];
      if (!(nm & d.opp)) continue;
      const k = `${nr}:${nc}`;
      if (!powered.has(k)) {
        powered.add(k);
        q.push({ r: nr, c: nc });
      }
    }
  }
  const reachedExit = powered.has(`${exitRow}:${cols - 1}`) && Boolean(grid[exitRow][cols - 1] & PIPE_E);
  return { powered, reachedExit, maxCol };
}

// ── 7. МЕХАНИЧЕСКИЕ ЗАМКИ / ОТМЫЧКИ И ТАЙМИНГ ────────────────────────────────

export function generateLockpickPuzzle({ level = 5, assist = null, seed = null, subMode = "timing", custom = null } = {}) {
  const c = sanitizeHackCustom(custom);
  const rng = makeRng(seed ?? c.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const zoneScale = (assist?.zoneScale || 1) * (c.lockpickZoneScale || 1);
  const speedScale = c.lockpickSpeedScale || 1;
  const pinsCount = c.lockpickPins || (lv <= 1 ? 2 : lv <= 3 ? 3 : lv <= 6 ? 4 : lv <= 8 ? 5 : 6);
  const skyrimPins = c.lockpickPins ? clamp(Math.ceil(c.lockpickPins / 2), 1, 4) : (lv <= 3 ? 1 : lv <= 7 ? 2 : 3);

  // Параметры для режима «Тайминг штифтов»
  const baseHalfDeg = clamp(32 - lv * 2.1, 11, 32);
  const sweetHalfDeg = clamp(Math.round(baseHalfDeg * zoneScale), 7, 48);
  const baseSpeed = (105 + lv * 20) * speedScale; // градусов в секунду

  const pins = Array.from({ length: pinsCount }, (_, i) => ({
    idx: i,
    targetDeg: randInt(rng, 25, 335),
    halfDeg: clamp(sweetHalfDeg - Math.floor(i * 0.8), 7, 48),
    speedDegPerSec: Math.round(baseSpeed * (1 + i * 0.08)),
    dir: ((lv >= 5 || c.lockpickReverse) && i % 2 === 1) ? -1 : 1,
    locked: false
  }));

  // Параметры для режима «Скважина (Skyrim)»
  const skyrimSweetTolerance = clamp(Math.round((22 - lv * 1.45) * zoneScale), 5, 30);
  const skyrimTumblers = Array.from({ length: skyrimPins }, (_, i) => ({
    idx: i,
    sweetAngle: randInt(rng, 18, 162),
    tolerance: skyrimSweetTolerance,
    unlocked: false
  }));

  const picksMax = c.lockpickPicks || c.maxMistakes || clamp(Math.max(2, 5 - Math.floor(lv / 4)) + (assist?.extraAttempts || 0), 2, 7);
  const timeSec = applyTimeCustom(Math.max(25, Math.round((35 + pinsCount * 8) * (assist?.timeMult || 1))), c);
  const effectiveSub = c.lockpickMode === "skyrim"
    ? "skyrim"
    : c.lockpickMode === "timing"
    ? "timing"
    : (subMode === "skyrim" ? "skyrim" : "timing");

  return {
    kind: "lockpick",
    subMode: effectiveSub,
    lockMode: c.lockpickMode,
    level: lv,
    pinsCount,
    pins,
    skyrimTumblers,
    picksMax,
    timeSec
  };
}

/** Оценка попадания иглы в зону штифта (с учётом круговой разницы 0°/360°). */
export function evaluateLockpickTiming(angleDeg, targetDeg, halfDeg) {
  const norm = (a) => ((a % 360) + 360) % 360;
  const rawDiff = Math.abs(norm(angleDeg) - norm(targetDeg));
  const diff = Math.min(rawDiff, 360 - rawDiff);
  if (diff <= halfDeg * 0.35) return { hit: true, perfect: true, diff };
  if (diff <= halfDeg) return { hit: true, perfect: false, diff };
  return { hit: false, perfect: false, diff };
}

/** Оценка максимального угла поворота цилиндра (0°..90°) в режиме «Скважина (Skyrim)». */
export function evaluateSkyrimTurn(pickAngle, sweetAngle, tolerance) {
  const dist = Math.abs(Number(pickAngle) - Number(sweetAngle));
  if (dist <= tolerance) return { unlocked: true, maxTurnDeg: 90, closeness: 1 };
  const falloff = clamp(1 - (dist - tolerance) / 70, 0, 0.92);
  const maxTurnDeg = Math.round(8 + falloff * 74);
  return { unlocked: false, maxTurnDeg, closeness: falloff };
}

/** Единая точка создания головоломки по ключу механики. */
export function generateHackPuzzle(gameKey, opts = {}) {
  switch (gameKey) {
    case "math":     return generateMathPuzzle(opts);
    case "words":    return generateWordsPuzzle(opts);
    case "wordle":   return generateWordlePuzzle(opts);
    case "matrix":   return generateMatrixPuzzle(opts);
    case "maze":     return generateMazePuzzle(opts);
    case "signal":   return generateSignalPuzzle(opts);
    case "lockpick": return generateLockpickPuzzle(opts);
    default:         return generateMatrixPuzzle(opts);
  }
}

/** Выбор подходящей мини-игры для объекта при режиме `"auto"`. */
export function pickAutoHackGame({ context = "cogitator", preset = "", level = 5, rng = Math.random } = {}) {
  if (context === "door_mech") return "lockpick";
  if (context === "door_elec") return pickOne(rng, ["signal", "matrix", "math", "maze"]);
  if (context === "vox") return pickOne(rng, ["signal", "words", "math"]);
  if (context === "scrapcode") return pickOne(rng, ["maze", "matrix", "wordle"]);
  if (context === "cyber_item") return pickOne(rng, ["matrix", "signal", "math", "maze"]);
  if (preset === "mechanicus") return pickOne(rng, ["matrix", "signal", "math", "maze"]);
  if (preset === "admin" || preset === "imperial" || preset === "medical") return pickOne(rng, ["wordle", "words", "math"]);
  if (preset === "heretic") return pickOne(rng, ["maze", "wordle", "matrix"]);
  if (preset === "ship" || preset === "military") return pickOne(rng, ["signal", "matrix", "words"]);
  const lv = Number(level) || 5;
  return lv >= 7
    ? pickOne(rng, ["matrix", "maze", "wordle", "signal"])
    : pickOne(rng, ["math", "words", "wordle", "signal", "matrix"]);
}

export { resolveSkillEffectiveTotal };
