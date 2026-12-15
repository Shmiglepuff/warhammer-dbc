// module/helpers/hacking/ext/pockets-pairs.mjs
// Движки №9 (Карманы памяти) и №10 (Бинарные пары).

import { HACK_PAIR_SETS, HACK_POCKET_TOKENS } from "../../../constants/hacking-extended.mjs";
import { applyTime, clamp, makeRng, pickOne, shuffle } from "../rng.mjs";
import { sanitizeExtendedHackCustom } from "./custom.mjs";

// ── 9. КАРМАНЫ ПАМЯТИ (ВРЕМЕННО АКТИВНЫЕ ФРАГМЕНТЫ КОДА) ─────────────────────

export function generatePocketsPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const ext = sanitizeExtendedHackCustom(custom);
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);

  const customSeq = ext.pocketsCustomSeq
    ? ext.pocketsCustomSeq.split(/[\s|,;]+/).map(s => s.trim().toUpperCase()).filter(Boolean).slice(0, 8)
    : [];
  const seqLen = customSeq.length >= 2 ? customSeq.length : (ext.pocketsSeqLen || clamp(3 + Math.floor(lv / 2), 3, 7));
  const pool = lv >= 6 ? [...HACK_POCKET_TOKENS.hex, ...HACK_POCKET_TOKENS.ops] : HACK_POCKET_TOKENS.ops;
  const targetSeq = customSeq.length >= 2 ? customSeq : shuffle(rng, pool).slice(0, seqLen);

  const pocketCount = ext.pocketsCount || (lv <= 3 ? 6 : lv <= 7 ? 9 : 12);
  const baseTtl = clamp(7.2 - lv * 0.42, 2.8, 7.2);
  const ttlSec = ext.pocketsTtlSec || Number(clamp(baseTtl * (assist?.timeMult || 1), 2.4, 11).toFixed(1));
  const maxActive = clamp(Math.min(pocketCount - 1, 3 + Math.floor(lv / 3)), 3, 6);
  const maxMistakes = custom?.maxMistakes || clamp(Math.max(2, 5 - Math.floor(lv / 3)) + (assist?.extraAttempts || 0), 1, 7);
  const timeSec = applyTime(Math.round((34 + seqLen * 8) * (assist?.timeMult || 1)), custom);

  const pockets = Array.from({ length: pocketCount }, (_, i) => ({
    idx: i,
    addr: `0x${(0xA0 + i).toString(16).toUpperCase()}`
  }));

  return {
    kind: "pockets",
    level: lv,
    pocketCount,
    pockets,
    targetSeq,
    seqLen: targetSeq.length,
    ttlSec,
    maxActive,
    maxMistakes,
    timeSec,
    decoyChance: lv <= 3 ? 0.15 : lv <= 6 ? 0.32 : 0.45
  };
}

export function createPocketsState(puzzle, rng = Math.random) {
  const slots = Array.from({ length: puzzle.pocketCount }, () => null);
  const st = { slots, progress: 0, mistakes: 0, status: "playing", respawnCd: 0 };
  tickPocketsState(puzzle, st, 0, rng);
  return st;
}

export function tickPocketsState(puzzle, state, dtSec, rng = Math.random) {
  if (state.status !== "playing") return state;
  for (let i = 0; i < state.slots.length; i++) {
    const sl = state.slots[i];
    if (!sl) continue;
    sl.ttl -= dtSec;
    if (sl.ttl <= 0) state.slots[i] = null;
  }

  const neededToken = puzzle.targetSeq[state.progress];
  const hasNeeded = state.slots.some(s => s && s.token === neededToken && !s.isDecoy);
  const freeIdx = [];
  for (let i = 0; i < state.slots.length; i++) if (!state.slots[i]) freeIdx.push(i);

  // Гарантируем, что следующий нужный фрагмент всегда быстро появляется в памяти (0 софтлоков!)
  if (!hasNeeded && freeIdx.length) {
    state.respawnCd -= dtSec;
    if (state.respawnCd <= 0) {
      const idx = pickOne(rng, freeIdx);
      state.slots[idx] = { token: neededToken, ttl: puzzle.ttlSec, maxTtl: puzzle.ttlSec, isDecoy: false };
      freeIdx.splice(freeIdx.indexOf(idx), 1);
      state.respawnCd = 0.4;
    }
  }

  let activeCount = state.slots.filter(Boolean).length;
  const activeTokens = new Set(state.slots.filter(Boolean).map(s => s.token));
  while (activeCount < puzzle.maxActive && freeIdx.length) {
    const idx = pickOne(rng, freeIdx);
    freeIdx.splice(freeIdx.indexOf(idx), 1);
    const futureTokens = puzzle.targetSeq.slice(state.progress + 1).filter(t => !activeTokens.has(t));
    const useDecoy = !futureTokens.length || rng() < puzzle.decoyChance;
    const token = useDecoy
      ? pickOne(rng, HACK_POCKET_TOKENS.decoys.filter(d => !activeTokens.has(d)).concat(HACK_POCKET_TOKENS.decoys))
      : pickOne(rng, futureTokens);
    const life = Number((puzzle.ttlSec * (0.72 + rng() * 0.45)).toFixed(2));
    state.slots[idx] = { token, ttl: life, maxTtl: life, isDecoy: useDecoy };
    activeTokens.add(token);
    activeCount++;
  }
  return state;
}

export function clickPocketCell(puzzle, state, cellIdx, rng = Math.random) {
  if (state.status !== "playing") return { ok: false, reason: "ended" };
  const sl = state.slots[cellIdx];
  if (!sl) return { ok: false, reason: "empty" };
  const expected = puzzle.targetSeq[state.progress];
  state.slots[cellIdx] = null;
  if (!sl.isDecoy && sl.token === expected) {
    state.progress++;
    if (state.progress >= puzzle.seqLen) {
      state.status = "won";
      return { ok: true, won: true, token: sl.token };
    }
    state.respawnCd = 0;
    tickPocketsState(puzzle, state, 0, rng);
    return { ok: true, won: false, token: sl.token };
  }
  state.mistakes++;
  if (state.mistakes >= puzzle.maxMistakes) {
    state.status = "lost";
  }
  return { ok: false, mistake: true, token: sl.token, lost: state.status === "lost" };
}

// ── 10. БИНАРНЫЕ ПАРЫ (ЗАПОМИНАНИЕ 2–30 С И ЗАМЫКАНИЕ ЦЕПИ / СКРЫТЫЕ КАРТЫ) ──

function parseCustomPairs(raw) {
  if (!raw) return [];
  const out = [];
  for (const line of String(raw).split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const sep = t.includes("=") ? "=" : (t.includes("|") ? "|" : "");
    if (!sep) continue;
    const [a, b] = t.split(sep).map(s => s.trim());
    if (a && b) out.push({ a: a.slice(0, 24), b: b.slice(0, 24), code: `C${out.length + 1}` });
  }
  return out.slice(0, 10);
}

export function generatePairsPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const ext = sanitizeExtendedHackCustom(custom);
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const mode = ext.pairsMode || "memorize";

  const customPairs = parseCustomPairs(ext.pairsCustomList);
  const bank = HACK_PAIR_SETS[ext.pairsSymbolSet] || HACK_PAIR_SETS.binary;
  const autoCount = mode === "flip"
    ? (lv <= 2 ? 4 : lv <= 5 ? 6 : lv <= 8 ? 8 : 10)
    : (lv <= 2 ? 4 : lv <= 4 ? 5 : lv <= 6 ? 6 : lv <= 8 ? 7 : 8);
  const pairCount = customPairs.length >= 3
    ? customPairs.length
    : clamp(ext.pairsCount || autoCount, 3, Math.min(10, bank.length));

  const chosen = (customPairs.length >= 3 ? customPairs : shuffle(rng, bank).slice(0, pairCount))
    .map((p, idx) => ({ pairId: idx, a: p.a, b: p.b, code: p.code || `P${idx + 1}` }));

  const autoMem = lv <= 2 ? 15 : lv <= 4 ? 10 : lv <= 6 ? 10 : lv <= 8 ? 5 : 5;
  const memorizeSec = ext.pairsMemorizeSec || clamp(Math.round(autoMem * (assist?.timeMult || 1)), 2, 30);

  const left = chosen.map((p, idx) => ({ slot: idx, pairId: p.pairId, text: p.a, code: `L${idx + 1}` }));
  let right = shuffle(rng, chosen.map((p, idx) => ({ slot: idx, pairId: p.pairId, text: p.b, code: `R${idx + 1}` })));
  if (right.length > 1 && right.every((r, i) => r.pairId === left[i].pairId)) {
    [right[0], right[1]] = [right[1], right[0]];
  }
  right = right.map((r, i) => ({ ...r, slot: i, code: `R${i + 1}` }));

  const cards = shuffle(rng, chosen.flatMap(p => ([
    { cardId: `${p.pairId}_a`, pairId: p.pairId, text: p.a, side: "a" },
    { cardId: `${p.pairId}_b`, pairId: p.pairId, text: p.b, side: "b" }
  ])));

  const maxMistakes = custom?.maxMistakes || clamp(
    (mode === "flip" ? Math.max(4, pairCount + 3 - Math.floor(lv / 2)) : Math.max(2, 5 - Math.floor(lv / 3))) + (assist?.extraAttempts || 0),
    1,
    14
  );
  const timeSec = applyTime(Math.round((memorizeSec + 28 + pairCount * 6) * (assist?.timeMult || 1)), custom);

  return {
    kind: "pairs",
    mode,
    level: lv,
    pairCount: chosen.length,
    memorizeSec,
    pairs: chosen,
    left,
    right,
    cards,
    maxMistakes,
    timeSec
  };
}
