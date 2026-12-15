// module/helpers/hacking/core/math-words-wordle.mjs
// Базовые движки №1 (Арифметика Логиса), №2 (Сборка слов) и №3 (Стена текста / Wordle).

import {
  HACK_WORD_DECOYS,
  HACK_WORD_PAIRS_2,
  HACK_WORD_TRIPLES_3,
  HACK_WORDLE_CLEAN,
  hackLevelToTier
} from "../../../constants/hacking-minigames.mjs";
import { clamp, makeRng, pickOne, randInt, shuffle } from "../rng.mjs";
import { applyTimeCustom, sanitizeHackCustom } from "./custom.mjs";

// ── 1. МАТЕМАТИКА («Арифметика Логиса») ──────────────────────────────────────

function buildMathChoices(answer, rng, { level = 5, traps = [] } = {}) {
  const opts = new Set([answer]);
  if (level >= 7) {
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
