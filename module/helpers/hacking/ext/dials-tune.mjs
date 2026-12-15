// module/helpers/hacking/ext/dials-tune.mjs
// Движки №11 (Криптекс-роторы) и №12 (Вокс-осциллограф).

import { HACK_DIAL_WORDS, HACK_TUNE_MESSAGES } from "../../../constants/hacking-extended.mjs";
import { applyTime, clamp, makeRng, pickOne, randInt, shuffle } from "../rng.mjs";
import { sanitizeExtendedHackCustom } from "./custom.mjs";

// ── 11. КРИПТЕКС-РОТОРЫ (АНАЛОГОВЫЕ КОЛЁСИКИ С БУКВАМИ) ──────────────────────

const RU_ALPHA = "АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЫЭЮЯ";
const EN_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export function generateDialsPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const ext = sanitizeExtendedHackCustom(custom);
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);
  const mode = ext.dialsMode || "drift";

  const customWord = ext.dialsCustomWord && ext.dialsCustomWord.length >= 3 ? ext.dialsCustomWord : "";
  const wantLen = customWord ? customWord.length : clamp(ext.dialsLen || (lv <= 2 ? 4 : lv <= 5 ? 5 : lv <= 8 ? 6 : 7), 4, 8);
  const pool = HACK_DIAL_WORDS[clamp(wantLen, 4, 8)] || HACK_DIAL_WORDS[5];
  const entry = customWord ? { word: customWord, hint: ext.dialsCustomHint || "Кодовое слово доступа" } : pickOne(rng, pool);
  const targetWord = entry.word;
  const isLatin = /[A-Z0-9]/.test(targetWord) && !/[А-Я]/.test(targetWord);
  const alpha = isLatin ? EN_ALPHA : RU_ALPHA;

  const wheelLen = clamp(8 + Math.floor(lv * 0.6), 8, 14);
  const stepDeg = 360 / wheelLen;
  const tolScale = assist?.zoneScale || 1;
  const toleranceDeg = clamp(Math.round((stepDeg * 0.46) * tolScale), 8, Math.round(stepDeg * 0.49));

  const rotors = [...targetWord].map((ch, i) => {
    const others = shuffle(rng, [...alpha].filter(c => c !== ch)).slice(0, wheelLen - 1);
    const targetIdx = randInt(rng, 0, wheelLen - 1);
    const wheel = [...others];
    wheel.splice(targetIdx, 0, ch);
    const targetDeg = Math.round(targetIdx * stepDeg);
    const startOffset = randInt(rng, 2, wheelLen - 2);
    const startDeg = ((targetIdx + startOffset) % wheelLen) * stepDeg;
    const baseSpeed = mode === "manual" ? 0 : Math.round((34 + lv * 10 + i * 7) * (i % 2 === 1 && lv >= 5 ? -1 : 1));
    return {
      idx: i,
      wheel,
      wheelLen,
      stepDeg,
      targetChar: ch,
      targetIdx,
      targetDeg,
      startDeg,
      driftSpeed: baseSpeed,
      toleranceDeg
    };
  });

  const maxMistakes = custom?.maxMistakes || clamp(Math.max(2, 5 - Math.floor(lv / 3)) + (assist?.extraAttempts || 0), 1, 7);
  const timeSec = applyTime(Math.round((34 + rotors.length * 10) * (assist?.timeMult || 1)), custom);

  return {
    kind: "dials",
    mode,
    level: lv,
    targetWord,
    hintText: entry.hint,
    rotors,
    maxMistakes,
    timeSec
  };
}

export function evaluateDialStop(rotor, angleDeg) {
  const norm = ((Number(angleDeg) % 360) + 360) % 360;
  const rawDiff = Math.abs(norm - rotor.targetDeg);
  const diff = Math.min(rawDiff, 360 - rawDiff);
  const idx = Math.round(norm / rotor.stepDeg) % rotor.wheelLen;
  const closeness = clamp(1 - diff / 90, 0, 1);
  return {
    hit: diff <= rotor.toleranceDeg,
    closeness,
    diff,
    currentChar: rotor.wheel[idx] || rotor.wheel[0]
  };
}

// ── 12. ВОКС-ОСЦИЛЛОГРАФ (НАСТРОЙКА КАНАЛОВ И УДЕРЖАНИЕ НЕСТАБИЛЬНОГО СИГНАЛА) ─

export function generateTunePuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const ext = sanitizeExtendedHackCustom(custom);
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);

  const mode = ext.tuneMode || "sequential";
  const channelCount = ext.tuneChannels || (lv <= 4 ? 2 : 3);
  const holdSec = ext.tuneHoldSec || clamp(4 + Math.floor(lv * 0.4), 4, 8);
  const driftK = ext.tuneDrift === "low" ? 0.55 : ext.tuneDrift === "storm" ? 1.45 : 1;
  const names = [
    { key: "freq", label: "Частота (Hz)", unit: "Hz" },
    { key: "amp",  label: "Амплитуда (dB)", unit: "dB" },
    { key: "phase", label: "Фаза (φ)", unit: "°" }
  ];
  const baseTol = clamp(14 - lv * 0.65, 7.2, 14);
  const tolerance = Number(clamp(baseTol * (assist?.zoneScale || 1), 6.8, 19).toFixed(1));

  // Поочерёдный дрейф с предупреждением: чем выше сложность, тем меньше время предупреждения!
  const warnSec = Number(clamp(3.6 - lv * 0.25, 1.1, 3.4).toFixed(2));
  const driftDur = Number(clamp(4.4 - lv * 0.14, 2.8, 4.4).toFixed(2));

  const channels = names.slice(0, channelCount).map((m, i) => ({
    ...m,
    idx: i,
    baseTarget: randInt(rng, 22, 78),
    startVal: randInt(rng, 10, 90),
    driftAmp: Number(((5 + lv * 1.1) * driftK).toFixed(1)),
    driftFreq: Number(((0.24 + i * 0.08 + lv * 0.025) * driftK).toFixed(3)),
    driftPhase: Number((rng() * Math.PI * 2).toFixed(2))
  }));

  const message = ext.tuneCustomMessage || pickOne(rng, HACK_TUNE_MESSAGES);
  const decayRate = lv <= 3 ? 0.1 : lv <= 6 ? 0.18 : 0.26;
  const timeSec = applyTime(Math.round((38 + holdSec * 4.5 + channelCount * 8) * (assist?.timeMult || 1)), custom);

  return {
    kind: "tune",
    mode,
    level: lv,
    channelCount,
    channels,
    holdSec,
    tolerance,
    decayRate,
    warnSec,
    driftDur,
    message,
    timeSec
  };
}

/**
 * Вычисляет состояние всех каналов в момент elapsedSec:
 * - В режиме «sequential» в любой момент дрейфует НЕ БОЛЕЕ ОДНОГО канала;
 *   затем канал замирает и даётся телеграф-предупреждение warnSec о том, какой канал
 *   сдвинется следующим — человек с одной мышкой всегда успевает реагировать даже на Ур.10!
 * - В режиме «staged» целевые частоты статичны (фиксация каналов поэтапно 1 → 2 → 3).
 */
export function computeTuneState(puzzle, elapsedSec) {
  const n = puzzle.channels.length;
  const t = Math.max(0, Number(elapsedSec) || 0);
  if (puzzle.mode === "staged") {
    return {
      targets: puzzle.channels.map(ch => clamp(ch.baseTarget, 8, 92)),
      driftIdx: -1,
      warning: false,
      nextDriftIdx: -1,
      warnLeftSec: 0
    };
  }

  const driftDur = Math.max(1.5, Number(puzzle.driftDur) || 3.4);
  const warnSec = Math.max(0.8, Number(puzzle.warnSec) || 2.0);
  const cycleSec = driftDur + warnSec;
  const cycleIdx = Math.floor(t / cycleSec);
  const inCycle = t - cycleIdx * cycleSec;
  const curChannel = cycleIdx % n;
  const nextChannel = (cycleIdx + 1) % n;
  const warning = inCycle >= driftDur;
  const warnLeftSec = warning ? Math.max(0, cycleSec - inCycle) : 0;

  // Кумулятивное время дрейфа каждого канала (100% непрерывная траектория без скачков!)
  const activeTime = Array(n).fill(0);
  const fullRounds = Math.floor(cycleIdx / n);
  for (let i = 0; i < n; i++) activeTime[i] = fullRounds * driftDur;
  const remCycles = cycleIdx % n;
  for (let i = 0; i < remCycles; i++) activeTime[i] += driftDur;
  activeTime[curChannel] += Math.min(inCycle, driftDur);

  const targets = puzzle.channels.map((ch, i) =>
    clamp(ch.baseTarget + Math.sin(activeTime[i] * ch.driftFreq + ch.driftPhase) * ch.driftAmp, 8, 92)
  );
  return {
    targets,
    driftIdx: warning ? -1 : curChannel,
    warning,
    nextDriftIdx: nextChannel,
    warnLeftSec
  };
}

export function computeTuneTarget(puzzle, elapsedSec) {
  return computeTuneState(puzzle, elapsedSec).targets;
}

export function evaluateTuneMatch(puzzle, values, elapsedSec) {
  const st = computeTuneState(puzzle, elapsedSec);
  const channelMatches = puzzle.channels.map((ch, i) => {
    const val = Number(values[i]) || 0;
    const diff = Math.abs(val - st.targets[i]);
    const inBand = diff <= puzzle.tolerance;
    const score = clamp(1 - diff / (puzzle.tolerance * 3.2), 0, 1);
    return { diff, inBand, score, target: st.targets[i] };
  });
  const avg = channelMatches.reduce((s, c) => s + c.score, 0) / Math.max(1, channelMatches.length);
  const locked = channelMatches.every(c => c.inBand);
  return { ...st, channelMatches, match: avg, locked };
}
