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
  HACK_WORD_DECOYS,
  HACK_WORD_PAIRS_2,
  HACK_WORD_TRIPLES_3,
  HACK_WORDLE_CLEAN,
  hackLevelToTier,
  resolveHackLevel
} from "../constants/hacking-minigames.mjs";
import { computeActorCyberDefense, resolveSkillEffectiveTotal } from "./noosphere-hacking.mjs";
import { evaluateFatiguePenalty } from "./fatigue.mjs";
import {
  generateExtendedHackPuzzle,
  sanitizeExtendedHackCustom
} from "./hacking-engines-ext.mjs";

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
    wordleCandidates: optInt(c.wordleCandidates, 4, 24),
    wordleDecoys: optNonNeg(c.wordleDecoys, 0, 8),
    wordleCustomPassword: cleanWord(c.wordleCustomPassword),
    wordleCustomPool: cleanText(c.wordleCustomPool, 900),
    matrixSize: optInt(c.matrixSize, 4, 8),
    matrixSeqLen: optInt(c.matrixSeqLen, 2, 7),
    matrixBuffer: optInt(c.matrixBuffer, 3, 10),
    matrixAlphabet: alphaSet.has(String(c.matrixAlphabet)) ? String(c.matrixAlphabet) : "hex",
    mazeCols: optInt(c.mazeCols, 5, 15),
    mazeRows: optInt(c.mazeRows, 4, 10),
    mazeShields: optNonNeg(c.mazeShields, 0, 3),
    mazeStrictness: strictSet.has(String(c.mazeStrictness)) ? String(c.mazeStrictness) : "normal",
    mazeFog: Boolean(c.mazeFog),
    signalSize: optInt(c.signalSize, 4, 8),
    signalEditableCols: optInt(c.signalEditableCols, 2, 8),
    signalRelays: optNonNeg(c.signalRelays, 0, 6),
    lockpickMode: lpModeSet.has(String(c.lockpickMode)) ? String(c.lockpickMode) : "both",
    lockpickPins: optInt(c.lockpickPins, 1, 7),
    lockpickZoneScale: optFloat(c.lockpickZoneScale, 0.5, 1.8),
    lockpickSpeedScale: optFloat(c.lockpickSpeedScale, 0.5, 1.8),
    lockpickPicks: optInt(c.lockpickPicks, 1, 10),
    lockpickReverse: Boolean(c.lockpickReverse),
    ...sanitizeExtendedHackCustom(c)
  };
}

function applyTimeCustom(autoSec, custom) {
  const c = sanitizeHackCustom(custom);
  if (c.noTimer) return 0;
  if (c.timeSec > 0) return c.timeSec;
  return clamp(Math.round(autoSec * c.timeScale), 12, 600);
}

function buildMathChoices(answer, rng, { level = 5, traps = [] } = {}) {
  const opts = new Set([answer]);
  if (level >= 7) {
    // На высокой сложности подсовываем ловушки с той же последней цифрой и ошибками порядка действий
    const cleanTraps = shuffle(rng, traps.filter(v => Number.isInteger(v) && v >= 0 && v !== answer));
    for (const t of cleanTraps) {
      if (opts.size >= 4) break;
      opts.add(t);
    }
    const sameDigitOffsets = [-30, -20, -10, 10, 20, 30, -40, 40, -100, 100];
    let guard = 0;
    while (opts.size < 4 && guard++ < 40) {
      const cand = answer + pickOne(rng, sameDigitOffsets);
      if (cand >= 0 && cand !== answer) opts.add(cand);
    }
  } else if (level >= 5) {
    const midOffsets = [-20, -10, -4, -2, 2, 4, 10, 20];
    let guard = 0;
    while (opts.size < 4 && guard++ < 40) {
      const cand = answer + pickOne(rng, midOffsets);
      if (cand >= 0 && cand !== answer) opts.add(cand);
    }
  }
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

  // Лабиринт и отмычки сохраняют прежнюю кривую фор; у 5 логико-кибернетических игр на ур. 7–10
  // высокая криптозащита демпфирует форы, чтобы ур. 9–10 оставался напряжённым даже для техножреца.
  const keepClassicAssist = isMechanical || gameKey === "maze";
  const isHigh = !keepClassicAssist && effLevel >= 7;
  const isExtreme = !keepClassicAssist && effLevel >= 9;

  const timeStep = isExtreme ? 0.08 : isHigh ? 0.11 : 0.14;
  const tpBonus = isExtreme ? 0.05 : 0.08;
  const timeCap = isExtreme ? 1.25 : isHigh ? 1.38 : 1.65;
  const timeMult = clamp(1 + assistRank * timeStep * weightK + (effHybrid && isTechpriest && !isMechanical ? tpBonus * weightK : 0), 0.72, timeCap);
  const extraAttempts = !effHybrid ? 0
    : isExtreme ? (assistRank >= 2 ? 1 : 0)
    : isHigh ? (assistRank >= 1 ? 1 : 0)
    : (assistRank >= 2 ? 2 : assistRank >= 1 ? 1 : 0);
  const extraBuffer = !effHybrid ? 0
    : isExtreme ? (assistRank >= 3 ? 1 : 0)
    : isHigh ? (assistRank >= 2 ? 1 : 0)
    : (assistRank >= 2 ? 2 : assistRank >= 1 ? 1 : 0);
  const zoneScale = clamp(1 + assistRank * 0.12 * weightK, 0.8, 1.45);
  const hints = !effHybrid ? 0
    : isExtreme ? (assistRank >= 2 || (isTechpriest && assistRank >= 1) ? 1 : 0)
    : isHigh ? (assistRank >= 2 || isTechpriest ? 1 : 0)
    : (assistRank >= 2 || isTechpriest ? 2 : assistRank >= 0 ? 1 : 0);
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
  const traps = [];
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
    const op = randInt(rng, 0, level === 6 ? 4 : 3);
    if (op === 0) {
      const a = randInt(rng, 45, 165), b = randInt(rng, 28, 135);
      expr = `${a} + ${b}`; answer = a + b;
    } else if (op === 1) {
      const a = randInt(rng, 75, 210), b = randInt(rng, 24, a - 12);
      expr = `${a} − ${b}`; answer = a - b;
    } else if (op === 2) {
      const a = randInt(rng, 7, 16), b = randInt(rng, 5, 14);
      expr = `${a} × ${b}`; answer = a * b;
    } else if (op === 3) {
      const b = randInt(rng, 4, 13), ans = randInt(rng, 5, 18);
      expr = `${b * ans} ÷ ${b}`; answer = ans;
    } else {
      const a = randInt(rng, 6, 13), b = randInt(rng, 4, 11), c = randInt(rng, 11, 39);
      expr = `${a} × ${b} + ${c}`; answer = a * b + c;
    }
  } else if (level <= 8) {
    const mode = randInt(rng, 0, 3);
    if (mode === 0) {
      const a = randInt(rng, 8, 16), b = randInt(rng, 5, 12), c = randInt(rng, 5, 11), d = randInt(rng, 4, 9);
      expr = `${a} × ${b} + ${c} × ${d}`;
      answer = a * b + c * d;
      traps.push(answer + 10, answer - 10, answer + 20, answer + a, answer - b);
    } else if (mode === 1) {
      const a = randInt(rng, 11, 24), b = randInt(rng, 7, 18), c = randInt(rng, 4, 9);
      const prod = (a + b) * c;
      const d = randInt(rng, 12, Math.min(54, prod - 6));
      expr = `(${a} + ${b}) × ${c} − ${d}`;
      answer = prod - d;
      traps.push(a + b * c - d, answer + 10, answer - 10, answer + c);
    } else if (mode === 2) {
      const a = randInt(rng, 11, 19), b = randInt(rng, 7, 13);
      const c = randInt(rng, 4, 9), d = randInt(rng, 4, 8);
      const big = a * b, small = c * d;
      if (big > small + 6) {
        expr = `${a} × ${b} − ${c} × ${d}`;
        answer = big - small;
      } else {
        expr = `${a} × ${b} + ${c} × ${d}`;
        answer = big + small;
      }
      traps.push(answer + 10, answer - 10, answer + 20, answer - a);
    } else {
      const b = randInt(rng, 5, 14), q = randInt(rng, 6, 18), a = randInt(rng, 5, 13), c = randInt(rng, 4, 9);
      expr = `${b * q} ÷ ${b} + ${a} × ${c}`;
      answer = q + a * c;
      traps.push((q + a) * c, answer + 10, answer - 10, answer + c);
    }
  } else {
    const mode = randInt(rng, 0, level >= 10 ? 5 : 4);
    if (mode === 0) {
      const a = randInt(rng, 12, 24), b = randInt(rng, 7, 15), c = randInt(rng, 8, 16), d = randInt(rng, 6, 12);
      expr = `${a} × ${b} + ${c} × ${d}`;
      answer = a * b + c * d;
      traps.push(answer + 10, answer - 10, answer + 20, answer + a);
    } else if (mode === 1) {
      const a = randInt(rng, 15, 26), b = randInt(rng, 8, 16);
      const c = randInt(rng, 6, 13), d = randInt(rng, 5, 10);
      const big = a * b, small = c * d;
      expr = `${a} × ${b} − ${c} × ${d}`;
      answer = big - small;
      traps.push(answer + 10, answer - 10, answer + 20, answer - a);
    } else if (mode === 2) {
      const a = randInt(rng, 13, 25), b = randInt(rng, 9, 19), c = randInt(rng, 5, 9);
      const d = randInt(rng, 5, 11), e = randInt(rng, 4, 8);
      expr = `(${a} + ${b}) × ${c} − ${d} × ${e}`;
      answer = (a + b) * c - d * e;
      traps.push(a + b * c - d * e, answer + 10, answer - 10, answer + 20);
    } else if (mode === 3) {
      const b = randInt(rng, 6, 15), q = randInt(rng, 7, 17), m = randInt(rng, 4, 9);
      const c = randInt(rng, 13, Math.min(57, q * m - 6));
      expr = `${b * q} ÷ ${b} × ${m} − ${c}`;
      answer = q * m - c;
      traps.push(answer + 10, answer - 10, answer + m, answer - m);
    } else if (mode === 4) {
      const a = randInt(rng, 12, 22), b = randInt(rng, 6, 13), c = randInt(rng, 5, 10), d = randInt(rng, 11, 47);
      expr = `${a}² − ${b} × ${c} + ${d}`;
      answer = a * a - b * c + d;
      traps.push(answer + 10, answer - 10, answer + 20, answer - 20);
    } else {
      const a = randInt(rng, 24, 39), b = randInt(rng, 7, 15), c = randInt(rng, 6, 13), d = randInt(rng, 5, 11);
      const prod = (a - b) * (c + d);
      const e = randInt(rng, 14, Math.min(69, prod - 8));
      expr = `(${a} − ${b}) × (${c} + ${d}) − ${e}`;
      answer = prod - e;
      traps.push(answer + 10, answer - 10, answer + 20, answer - 20);
    }
  }

  return { expr, answer, choices: buildMathChoices(answer, rng, { level, traps }) };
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
  const autoCount = lv <= 2 ? 2 + lv : lv <= 4 ? 5 : clamp(lv + 1, 6, 11);
  const count = customItems.length || c.mathCount || autoCount;
  const secPerItem = lv <= 2 ? 10.5 : lv <= 4 ? 8.5 : lv <= 6 ? 7.2 : lv === 7 ? 6.0 : lv === 8 ? 5.5 : lv === 9 ? 5.1 : 4.7;
  const baseSec = Math.round(count * secPerItem);
  const timeSec = applyTimeCustom(Math.max(18, Math.round(baseSec * (assist?.timeMult || 1))), c);
  const maxMistakes = c.maxMistakes || clamp(Math.max(1, 3 - Math.floor(lv / 4)) + (assist?.extraAttempts || 0), 1, 5);
  const manualOnly = lv >= 9 && !customItems.length;
  const items = customItems.length
    ? customItems
    : Array.from({ length: count }, () => makeMathItem(opLevel, rng));
  return { kind: "math", level: lv, count: items.length, timeSec, maxMistakes, manualOnly, items };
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
  const autoWords3 = lv <= 6 ? 5 : lv === 7 ? 6 : lv <= 9 ? 7 : 8;
  const wordCount = matchingCustom.length
    ? clamp(c.wordsCount || matchingCustom.length, 2, Math.max(2, matchingCustom.length))
    : (c.wordsCount || (colCount === 2 ? clamp(2 + Math.ceil(lv * 0.8), 3, 6) : autoWords3));

  const fallbackPool = shuffle(rng, colCount === 2 ? HACK_WORD_PAIRS_2 : HACK_WORD_TRIPLES_3);
  const pool = matchingCustom.length >= 2 ? [...matchingCustom, ...fallbackPool] : fallbackPool;
  const picked = [];
  const unused = [];
  const usedCols = Array.from({ length: colCount }, () => new Set());
  for (const parts of pool) {
    if (picked.length >= wordCount) {
      unused.push(parts);
      continue;
    }
    let dup = false;
    for (let ci = 0; ci < colCount; ci++) {
      if (usedCols[ci].has(parts[ci])) { dup = true; break; }
    }
    if (dup) {
      unused.push(parts);
      continue;
    }
    for (let ci = 0; ci < colCount; ci++) usedCols[ci].add(parts[ci]);
    picked.push({ id: `w${picked.length}`, parts: [...parts], full: parts.join("") });
  }

  // На ур. 6–10 добавляем ложные фрагменты скрап-кода, чтобы нельзя было добивать остаток методом исключения.
  const decoyPlan = (matchingCustom.length || colCount !== 3 || lv < 6)
    ? [0, 0, 0]
    : lv === 6 ? [0, 0, 1]
    : lv === 7 ? [0, 1, 1]
    : lv === 8 ? [1, 1, 1]
    : lv === 9 ? [1, 2, 2]
    : [2, 2, 2];

  const columns = [];
  let decoyCount = 0;
  for (let ci = 0; ci < colCount; ci++) {
    let entries = picked.map(w => ({ wordId: w.id, text: w.parts[ci], col: ci, isDecoy: false }));
    const wantDec = decoyPlan[ci] || 0;
    if (wantDec > 0) {
      const candidateTexts = shuffle(rng, [
        ...unused.map(u => u[ci]).filter(Boolean),
        ...(HACK_WORD_DECOYS[ci] || [])
      ]);
      let added = 0;
      for (const txt of candidateTexts) {
        if (added >= wantDec) break;
        if (usedCols[ci].has(txt)) continue;
        usedCols[ci].add(txt);
        entries.push({ wordId: `decoy_${ci}_${added}`, text: txt, col: ci, isDecoy: true });
        added++;
        decoyCount++;
      }
    }
    entries = shuffle(rng, entries);
    if (ci > 0 && entries.length > 1 && entries.length === columns[0].length && entries.every((e, i) => e.wordId === columns[0][i].wordId)) {
      [entries[0], entries[1]] = [entries[1], entries[0]];
    }
    columns.push(entries);
  }

  const perWord3 = Math.max(2.6, 4.8 - Math.max(0, lv - 6) * 0.55);
  const baseSec = colCount === 2 ? Math.round(24 + wordCount * 4.6) : Math.round(22 + wordCount * perWord3);
  const timeSec = applyTimeCustom(Math.max(24, Math.round(baseSec * (assist?.timeMult || 1))), c);
  const baseMistakes = lv >= 9 ? 1 : lv >= 5 ? 2 : Math.max(2, 5 - Math.floor(lv / 2));
  const maxMistakes = c.maxMistakes || clamp(baseMistakes + (assist?.extraAttempts || 0), 1, 7);
  return {
    kind: "words",
    level: lv,
    colCount,
    wordCount: picked.length,
    decoyCount,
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

  const autoCandidates = lv <= 4 ? (7 + lv) : lv <= 6 ? (12 + (lv - 5) * 2) : lv <= 8 ? (16 + (lv - 7) * 2) : (19 + (lv - 9));
  const mainCount = clamp(c.wordleCandidates || autoCandidates, Math.min(4, merged.length), Math.min(24, merged.length));
  const target = customPw || pickOne(rng, merged);

  // На ур. 5–10 подбираем кандидатов с высокой пересекаемостью букв и позиций (как в Fallout Terminal),
  // чтобы один случайный клик не вычёркивал сразу всю стену памяти.
  let candidates;
  if (lv >= 5 && merged.length > mainCount) {
    const tSet = new Set(target);
    const jitter = lv >= 9 ? 0.65 : lv >= 7 ? 1.45 : 3.2;
    const customSet = new Set(sameLenCustom);
    const others = merged
      .filter(w => w !== target)
      .map(w => {
        let exact = 0;
        for (let i = 0; i < Math.min(w.length, target.length); i++) {
          if (w[i] === target[i]) exact++;
        }
        let shared = 0;
        for (const ch of new Set(w)) if (tSet.has(ch)) shared++;
        const customBoost = customSet.has(w) ? 50 : 0;
        return { w, score: customBoost + exact * 2.4 + shared * 1.15 + rng() * jitter };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.max(0, mainCount - 1))
      .map(e => e.w);
    candidates = shuffle(rng, [target, ...others]);
  } else {
    candidates = merged.slice(0, Math.max(1, mainCount));
    if (!candidates.includes(target)) candidates[0] = target;
  }

  // На средней/высокой сложности добавляем слова-обманки (приоритет ±1 буква от пароля — ловушка на скорость!)
  const decoys = [];
  const customDiffLen = customPoolWords.filter(w => w.length !== wordLen);
  const autoDecoys = lv < 4 ? 0 : lv <= 5 ? 2 : lv <= 7 ? 4 : lv === 8 ? 5 : lv === 9 ? 6 : 7;
  const wantDecoys = c.wordleDecoys >= 0 ? c.wordleDecoys : autoDecoys;
  if (wantDecoys > 0 || customDiffLen.length > 0) {
    const targetDecoys = Math.max(wantDecoys, Math.min(8, customDiffLen.length));
    const otherLens = [4, 5, 6, 7, 8]
      .filter(n => n !== wordLen)
      .sort((a, b) => Math.abs(a - wordLen) - Math.abs(b - wordLen));
    const orderedPools = otherLens.flatMap(n => shuffle(rng, HACK_WORDLE_CLEAN[n] || []));
    const decoyPool = [...new Set([...customDiffLen, ...orderedPools])];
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

  const baseAttempts = lv <= 2 ? 6 : lv <= 4 ? 5 : lv <= 8 ? 4 : 3;
  const maxAttempts = c.maxMistakes || clamp(baseAttempts + (assist?.extraAttempts || 0), 2, 8);
  const baseSec = lv <= 2 ? 60 : lv <= 4 ? 58 : lv <= 6 ? 54 : lv <= 8 ? 48 : lv === 9 ? 44 : 40;
  const timeSec = applyTimeCustom(Math.max(28, Math.round(baseSec * (assist?.timeMult || 1))), c);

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
  const size = c.matrixSize || (lv <= 2 ? 4 : lv <= 5 ? 5 : lv <= 7 ? 6 : lv <= 9 ? 7 : 8);
  const seqLen = clamp(c.matrixSeqLen || (lv <= 2 ? 3 : lv <= 5 ? 4 : lv <= 7 ? 5 : lv <= 9 ? 6 : 7), 2, Math.min(7, size + 1));
  const autoLead = lv <= 2 ? 0 : lv <= 5 ? 1 : 2;
  const freeSlack = lv <= 4 ? 1 : 0;
  const requestedBuf = c.matrixBuffer || (seqLen + autoLead + freeSlack + (assist?.extraBuffer || 0));
  const bufferSize = clamp(Math.max(seqLen, requestedBuf), seqLen, 10);
  const leadIn = clamp(Math.min(autoLead, bufferSize - seqLen), 0, 2);
  const alphaBank = HACK_MATRIX_ALPHABETS[c.matrixAlphabet] || HACK_MATRIX_BYTES;
  const alphabetCount = clamp(5 + lv, 6, alphaBank.length);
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
        const cl = axis === "row" ? i : fixedIdx;
        if (!used.has(`${r}:${cl}`)) options.push({ r, c: cl });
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
  const seqPathKeys = new Set(path.slice(leadIn).map(p => `${p.r}:${p.c}`));
  const allPathKeys = new Set(path.map(p => `${p.r}:${p.c}`));

  // Анти-шорткат: при наличии транзитных прыжков убираем лишние копии targetSeq[0] из 1-й строки,
  // чтобы игрок действительно планировал выход на линию через 1–2 транзитных слота.
  if (leadIn >= 1 && alphabet.length > 2) {
    const firstByte = targetSeq[0];
    const altBytes = alphabet.filter(b => b !== firstByte);
    for (let cl = 0; cl < size; cl++) {
      if (!seqPathKeys.has(`0:${cl}`) && grid[0][cl] === firstByte) {
        grid[0][cl] = pickOne(rng, altBytes);
      }
    }
  }

  // На ур. 7–10 сажаем 2–3 ложных «почти верных» начала (targetSeq[0] → targetSeq[1] в тупик без targetSeq[2]),
  // не затрагивая ни одной клетки истинного пути.
  if (lv >= 7 && targetSeq.length >= 3 && alphabet.length > 3) {
    const decoyCount = lv >= 9 ? 3 : 2;
    const altNoThird = alphabet.filter(b => b !== targetSeq[2]);
    let planted = 0;
    for (let tries = 0; tries < 30 && planted < decoyCount; tries++) {
      const r1 = randInt(rng, 1, size - 1);
      const c1 = randInt(rng, 0, size - 1);
      if (allPathKeys.has(`${r1}:${c1}`)) continue;
      const r2 = randInt(rng, 0, size - 1);
      if (r2 === r1 || allPathKeys.has(`${r2}:${c1}`)) continue;
      grid[r1][c1] = targetSeq[0];
      grid[r2][c1] = targetSeq[1];
      for (let cl = 0; cl < size; cl++) {
        if (!allPathKeys.has(`${r2}:${cl}`) && grid[r2][cl] === targetSeq[2]) {
          grid[r2][cl] = pickOne(rng, altNoThird);
        }
      }
      planted++;
    }
  }

  const baseSec = lv <= 6 ? 46 : lv <= 8 ? 44 : lv === 9 ? 42 : 40;
  const timeSec = applyTimeCustom(Math.max(26, Math.round(baseSec * (assist?.timeMult || 1))), c);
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

const TRAP_DECOY_PIPES = [
  PIPE_N | PIPE_W,
  PIPE_S | PIPE_W,
  PIPE_N | PIPE_E | PIPE_W,
  PIPE_E | PIPE_S | PIPE_W,
  PIPE_N | PIPE_S | PIPE_W,
  PIPE_N | PIPE_E,
  PIPE_E | PIPE_S,
  PIPE_N | PIPE_E | PIPE_S
];

export function generateSignalPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const c = sanitizeHackCustom(custom);
  const rng = makeRng(seed ?? c.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const dim = c.signalSize || (lv <= 2 ? 4 : lv <= 5 ? 5 : lv <= 7 ? 6 : lv === 8 ? 7 : 8);
  const cols = dim;
  const rows = dim;

  // Строим путь слева направо; на ур. 7–10 принудительно создаём извилистые вертикальные змейки.
  const entryRow = randInt(rng, 0, rows - 1);
  let curRow = entryRow;
  const path = [{ r: curRow, c: 0 }];
  let flatStreak = 0;
  for (let col = 0; col < cols - 1; col++) {
    const maxShift = lv <= 2 ? 1 : lv <= 5 ? Math.min(2, rows - 1) : lv <= 8 ? Math.min(3, rows - 1) : Math.min(4, rows - 1);
    const shiftProb = lv >= 7 ? 0.88 : (0.48 + lv * 0.05);
    let wantShift = rng() < shiftProb ? randInt(rng, -maxShift, maxShift) : 0;
    if (lv >= 7 && (wantShift === 0 && flatStreak >= 1)) {
      const canUp = curRow >= 2;
      const canDown = rows - 1 - curRow >= 2;
      const dir = (canUp && canDown) ? (rng() < 0.5 ? -1 : 1) : (canUp ? -1 : 1);
      wantShift = dir * randInt(rng, 1, Math.min(maxShift, dir < 0 ? curRow : rows - 1 - curRow));
    }
    const targetRow = clamp(curRow + wantShift, 0, rows - 1);
    flatStreak = targetRow === curRow ? flatStreak + 1 : 0;
    while (curRow !== targetRow) {
      curRow += targetRow > curRow ? 1 : -1;
      path.push({ r: curRow, c: col });
    }
    path.push({ r: curRow, c: col + 1 });
  }
  const exitRow = curRow;

  // Преобразуем путь в маски сегментов (─, │, ┌, ┐, └, ┘)
  const solvedMasks = Array.from({ length: rows }, () => Array(cols).fill(0));
  const pathSet = new Set();
  for (let i = 0; i < path.length; i++) {
    const cur = path[i];
    pathSet.add(`${cur.r}:${cur.c}`);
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

  // Пустые клетки плотно забиваем обманными тройниками и углами (на ур. 7–10 — с множеством ложных засветов слева!).
  const fillProb = lv >= 6 ? Math.min(0.93, 0.68 + (lv - 5) * 0.05) : (0.52 + lv * 0.03);
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      if (solvedMasks[r][col] !== 0) continue;
      if (rng() < fillProb) {
        solvedMasks[r][col] = lv >= 7 && rng() < 0.7 ? pickOne(rng, TRAP_DECOY_PIPES) : pickOne(rng, DECOY_PIPES);
      }
    }
  }

  // Выбираем активные колонки, которые сдвигаются циклически (на ур. 8–10 сдвигаются ВСЕ колонки!).
  const autoActive = lv >= 8 ? cols : Math.min(cols, 1 + Math.ceil(lv * 0.72));
  const activeCount = clamp(c.signalEditableCols || autoActive, 2, cols);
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

  // Поворотные реле: на ур. 6–10 поворачиваем 1–5 узлов на пути + на ур. 7–10 добавляем ложные реле-обманки,
  // чтобы голубые кольца не выдавали точный маршрут.
  const rotatableCells = new Set();
  const autoRelays = lv <= 5 ? 0 : lv === 6 ? 1 : lv === 7 ? 2 : lv === 8 ? 3 : lv === 9 ? 4 : 5;
  const rotTarget = c.signalRelays >= 0 ? c.signalRelays : autoRelays;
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

  if (c.signalRelays < 0 && lv >= 7) {
    const decoyRelays = lv === 7 ? 1 : lv === 8 ? 2 : lv === 9 ? 3 : 4;
    const decoyCands = [];
    for (let r = 0; r < rows; r++) {
      for (const colIdx of editableCols) {
        if (pathSet.has(`${r}:${colIdx}`)) continue;
        const m = solvedMasks[r][colIdx];
        if (!m || m === (PIPE_N | PIPE_E | PIPE_S | PIPE_W)) continue;
        decoyCands.push({ r, c: colIdx });
      }
    }
    for (const d of shuffle(rng, decoyCands).slice(0, decoyRelays)) {
      const shiftedR = (d.r + colShifts[d.c]) % rows;
      const curM = grid[shiftedR][d.c];
      const rot = rotatePipeMask(curM, randInt(rng, 1, 3));
      if (rot !== curM) {
        grid[shiftedR][d.c] = rot;
        rotatableCells.add(`${shiftedR}:${d.c}`);
      }
    }
  }

  // Гарантируем, что сдвинутая сетка НЕ решена на старте из-за случайного обманного сегмента
  let guardTries = 0;
  while (traceSignalFlow({ rows, cols, entryRow, exitRow, grid }).reachedExit && guardTries < 12) {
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

  // Точный минимум ходов до решения и жёсткий лимит переключений на ур. 7–10 (исключает слепое прокликивание).
  let minMoves = 0;
  for (const colIdx of editableCols) {
    const sh = colShifts[colIdx] % rows;
    minMoves += Math.min(sh, (rows - sh) % rows);
  }
  for (const p of path) {
    const sr = (p.r + colShifts[p.c]) % rows;
    if (!rotatableCells.has(`${sr}:${p.c}`)) continue;
    let cur = grid[sr][p.c];
    for (let k = 1; k <= 3; k++) {
      cur = rotatePipeMask(cur, 1);
      if (cur === solvedMasks[p.r][p.c]) { minMoves += k; break; }
    }
  }
  const moveSlack = lv === 7 ? 14 : lv === 8 ? 10 : lv === 9 ? 7 : 5;
  const maxMoves = lv >= 7 ? Math.max(minMoves + 3, minMoves + moveSlack + (assist?.extraAttempts || 0) * 3) : 0;

  const baseSec = lv <= 2 ? 48 : lv <= 4 ? 50 : lv <= 6 ? 48 : lv <= 8 ? 44 : lv === 9 ? 40 : 38;
  const timeSec = applyTimeCustom(Math.max(24, Math.round(baseSec * (assist?.timeMult || 1))), c);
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
    minMoves,
    maxMoves,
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
  const ext = generateExtendedHackPuzzle(gameKey, opts);
  if (ext) return ext;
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
  if (context === "door_elec") return pickOne(rng, ["signal", "matrix", "math", "maze", "polarity", "pairs", "hardware", "wires"]);
  if (context === "vox") return pickOne(rng, ["tune", "signal", "words", "math", "pockets", "cipher"]);
  if (context === "scrapcode") return pickOne(rng, ["netmap", "litany", "maze", "matrix", "wordle", "shell", "cipher"]);
  if (context === "cyber_item") return pickOne(rng, ["matrix", "signal", "math", "maze", "pockets", "polarity", "netmap", "wires"]);
  if (preset === "mechanicus") return pickOne(rng, ["netmap", "hardware", "litany", "matrix", "signal", "shell", "wires"]);
  if (preset === "admin" || preset === "imperial" || preset === "medical") return pickOne(rng, ["wordle", "words", "math", "pairs", "shell", "cipher"]);
  if (preset === "heretic") return pickOne(rng, ["netmap", "litany", "maze", "wordle", "matrix", "cipher"]);
  if (preset === "ship" || preset === "military") return pickOne(rng, ["tune", "signal", "matrix", "pockets", "hardware", "wires"]);
  const lv = Number(level) || 5;
  return lv >= 7
    ? pickOne(rng, ["netmap", "shell", "litany", "matrix", "maze", "wordle", "signal", "polarity", "wires", "cipher"])
    : pickOne(rng, ["math", "words", "wordle", "signal", "matrix", "pairs", "pockets", "tune", "hardware", "wires", "cipher"]);
}

export { resolveSkillEffectiveTotal };
