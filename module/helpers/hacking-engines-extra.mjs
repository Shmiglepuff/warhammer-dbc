// module/helpers/hacking-engines-extra.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Чистые движки (L1, 100% Node-тестируемые) для 2 новых механик:
//   17) wires  — «Разводка Проводов» (планарная трассировка без пересечений)
//   18) cipher — «Ксеношифр / Кодекс» (Вокс-Морзе, Руны Аэльдари, Глифы Орков, Бинарик)
// ═════════════════════════════════════════════════════════════════════════════

import {
  HACK_CIPHER_ALPHABETS,
  HACK_CIPHER_PHRASES,
  HACK_WIRE_COLORS
} from "../constants/hacking-extended.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function makeRng(seed = null) {
  if (seed === null || seed === undefined) return Math.random;
  let t = (Number(seed) >>> 0) || 0x6d2b79f5;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
const pickOne = (rng, arr) => arr[Math.floor(rng() * arr.length)];
function shuffle(rng, arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function applyTime(autoSec, custom) {
  if (custom?.noTimer) return 0;
  if (custom?.timeSec > 0) return custom.timeSec;
  const scale = Number(custom?.timeScale) > 0 ? Number(custom.timeScale) : 1;
  return clamp(Math.round(autoSec * scale), 20, 600);
}

// ── 17. РАЗВОДКА ПРОВОДОВ (ПЛАНАРНЫЕ НЕПЕРЕСЕКАЮЩИЕСЯ КАБЕЛИ) ────────────────

const DIRS4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];

/**
 * Генерирует гарантированно решаемое поле Numberlink / Flow (size×size, 3..8 цветных пар).
 * Алгоритм строит змеевидный Гамильтонов путь по всей плате, затем режет его на K
 * непрерывных изгибающихся сегментов длиной >= 3 (и с несоседними концами, если возможно),
 * с рандомным обращением/поворотом сетки. 100% непересекаемое решение всегда существует!
 */
function buildSerpentineWalk(size, rng) {
  // Начинаем со змеевидного пути, затем делаем локальные backbite-перевороты (метод Backbite)
  // для получения непредсказуемого лабиринтообразного Гамильтонова пути без пересечений!
  const path = [];
  for (let r = 0; r < size; r++) {
    if (r % 2 === 0) {
      for (let c = 0; c < size; c++) path.push([r, c]);
    } else {
      for (let c = size - 1; c >= 0; c--) path.push([r, c]);
    }
  }
  const idxOf = (r, c) => path.findIndex(([pr, pc]) => pr === r && pc === c);

  // Backbite-перестановки гарантированно сохраняют Гамильтоновость и планарность пути!
  const iters = size * size * 8;
  for (let it = 0; it < iters; it++) {
    const fromEnd = rng() < 0.5;
    const [er, ec] = fromEnd ? path[path.length - 1] : path[0];
    const nbs = [];
    for (const [dr, dc] of DIRS4) {
      const nr = er + dr, nc = ec + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      const ni = idxOf(nr, nc);
      if (fromEnd && ni >= 0 && ni < path.length - 2) nbs.push(ni);
      if (!fromEnd && ni > 1) nbs.push(ni);
    }
    if (!nbs.length) continue;
    const pick = pickOne(rng, nbs);
    if (fromEnd) {
      // Переворачиваем хвост (pick + 1 .. end)
      let l = pick + 1, r = path.length - 1;
      while (l < r) { [path[l], path[r]] = [path[r], path[l]]; l++; r--; }
    } else {
      // Переворачиваем голову (0 .. pick - 1)
      let l = 0, r = pick - 1;
      while (l < r) { [path[l], path[r]] = [path[r], path[l]]; l++; r--; }
    }
  }
  return path;
}

export function generateWiresPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);

  const reqSize = Math.trunc(Number(custom?.wiresSize) || 0);
  const size = reqSize >= 5 && reqSize <= 8 ? reqSize : (lv <= 3 ? 5 : lv <= 6 ? 6 : lv <= 8 ? 7 : 8);
  const totalCells = size * size;
  const maxPossiblePairs = Math.min(8, Math.floor(totalCells / 4));
  const autoPairs = lv <= 2 ? 4 : lv <= 4 ? 5 : lv <= 6 ? 6 : lv <= 8 ? 7 : 8;
  const reqPairs = Math.trunc(Number(custom?.wiresCount) || 0);
  const pairCount = clamp(reqPairs >= 3 && reqPairs <= 8 ? reqPairs : autoPairs, 3, maxPossiblePairs);
  const fillAll = custom?.wiresFillAll === true || custom?.wiresFillAll === "true" || lv >= 8;

  // Строим 4 кандидата и выбираем тот, у которого меньше всего соседних пар концов (интереснее решать!)
  let bestSegments = null;
  let bestScore = -Infinity;

  for (let attempt = 0; attempt < 6; attempt++) {
    const walk = buildSerpentineWalk(size, rng);
    // Разрезаем Гамильтонов путь на pairCount сегментов длиной >= 3
    const minLen = 3;
    let slack = walk.length - pairCount * minLen;
    const lengths = Array(pairCount).fill(minLen);
    while (slack > 0) {
      const i = Math.floor(rng() * pairCount);
      lengths[i]++;
      slack--;
    }
    const segs = [];
    let pos = 0;
    for (let i = 0; i < pairCount; i++) {
      segs.push(walk.slice(pos, pos + lengths[i]));
      pos += lengths[i];
    }
    let score = 0;
    for (const seg of segs) {
      const a = seg[0], b = seg[seg.length - 1];
      const manh = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
      score += manh >= 2 ? 4 : -6; // штрафуем тривиальные смежные клеммы
      score += Math.min(4, seg.length - 2);
    }
    if (score > bestScore) {
      bestScore = score;
      bestSegments = segs;
    }
  }

  const palette = HACK_WIRE_COLORS.slice(0, pairCount);
  const pairs = bestSegments.map((seg, i) => ({
    id: i,
    key: palette[i].key,
    label: palette[i].label,
    hex: palette[i].hex,
    start: seg[0],
    end: seg[seg.length - 1],
    solutionPath: seg
  }));

  const timeSec = applyTime(Math.round((42 + pairCount * 10 + size * 3) * (assist?.timeMult || 1)), custom);

  return {
    kind: "wires",
    level: lv,
    size,
    pairCount,
    fillAll,
    pairs,
    timeSec
  };
}

export function validateWiresBoard(puzzle, pathsById) {
  const occupied = new Set();
  let connectedCount = 0;
  let hasOverlap = false;

  for (const p of puzzle.pairs) {
    const path = pathsById[p.id];
    if (!Array.isArray(path) || path.length < 2) continue;
    const first = path[0];
    const last = path[path.length - 1];
    const fwd = first[0] === p.start[0] && first[1] === p.start[1] && last[0] === p.end[0] && last[1] === p.end[1];
    const rev = first[0] === p.end[0] && first[1] === p.end[1] && last[0] === p.start[0] && last[1] === p.start[1];

    let stepOk = true;
    const localSeen = new Set();
    for (let i = 0; i < path.length; i++) {
      const [r, c] = path[i];
      if (r < 0 || r >= puzzle.size || c < 0 || c >= puzzle.size) { stepOk = false; break; }
      const k = `${r}:${c}`;
      if (localSeen.has(k) || occupied.has(k)) { hasOverlap = true; stepOk = false; break; }
      localSeen.add(k);
      occupied.add(k);
      if (i > 0) {
        const dist = Math.abs(r - path[i - 1][0]) + Math.abs(c - path[i - 1][1]);
        if (dist !== 1) { stepOk = false; break; }
      }
    }
    if (stepOk && (fwd || rev)) connectedCount++;
  }

  const allConnected = connectedCount === puzzle.pairCount && !hasOverlap;
  const fillOk = !puzzle.fillAll || occupied.size === puzzle.size * puzzle.size;
  return {
    connectedCount,
    totalPairs: puzzle.pairCount,
    occupiedCount: occupied.size,
    totalCells: puzzle.size * puzzle.size,
    hasOverlap,
    solved: allConnected && fillOk
  };
}

// ── 18. КСЕНОШИФР / КОДЕКС (МОРЗЕ, РУНЫ АЭЛЬДАРИ, ГЛИФЫ ОРКОВ, БИНАРИК) ─────

const ALPHABET_KEYS = ["morse", "aeldari", "ork", "mechanicus"];

function cleanCipherText(raw) {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/Ё/g, "Е")
    .replace(/[^А-ЯA-Z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .slice(0, 36)
    .trim();
}

export function generateCipherPuzzle({ level = 5, assist = null, seed = null, custom = null } = {}) {
  const rng = makeRng(seed ?? custom?.seed);
  const lv = clamp(Math.round(Number(level) || 5), 1, 10);

  const reqAlpha = String(custom?.cipherAlphabet || "auto");
  const alphaKey = ALPHABET_KEYS.includes(reqAlpha) ? reqAlpha : pickOne(rng, ALPHABET_KEYS);
  const alphabet = HACK_CIPHER_ALPHABETS[alphaKey] || HACK_CIPHER_ALPHABETS.morse;

  const customText = cleanCipherText(custom?.cipherCustomText);
  let targetText = "";
  let hintText = "";
  if (customText && customText.replace(/\s/g, "").length >= 3) {
    targetText = customText;
    hintText = String(custom?.cipherCustomHint || "").trim() || "Расшифруйте перехваченное сообщение ГМа";
  } else {
    const bucket = lv <= 3 ? HACK_CIPHER_PHRASES.short : lv <= 6 ? HACK_CIPHER_PHRASES.medium : HACK_CIPHER_PHRASES.long;
    const picked = pickOne(rng, bucket);
    targetText = picked.text;
    hintText = picked.hint;
  }

  // Строим токены шифра
  const chars = [...targetText];
  const uniqueLetters = [...new Set(chars.filter(ch => ch !== " " && alphabet.map[ch]))];
  const tokens = chars.map((ch, idx) => {
    if (ch === " ") return { idx, isSpace: true, char: " ", code: " " };
    return {
      idx,
      isSpace: false,
      char: ch,
      code: alphabet.map[ch] || ch
    };
  });

  // Вычисляем долю повреждённых (скрытых) символов в Кодексе
  const rawMissing = (custom?.cipherMissingPct !== "" && custom?.cipherMissingPct !== undefined && custom?.cipherMissingPct !== null)
    ? Number(custom.cipherMissingPct)
    : -1;
  const autoMissingPct = lv <= 3 ? 0 : lv <= 5 ? 18 : lv <= 7 ? 28 : lv <= 9 ? 38 : 44;
  const missingPct = rawMissing >= 0 ? clamp(rawMissing, 0, 50) : autoMissingPct;

  // Скрываем часть уникальных букв (но всегда оставляем >= 2 открытыми, и отдаём приоритет повторяющимся буквам!)
  const freq = new Map();
  for (const t of tokens) {
    if (!t.isSpace) freq.set(t.char, (freq.get(t.char) || 0) + 1);
  }
  const maxHide = Math.max(0, Math.min(uniqueLetters.length - 2, Math.floor((uniqueLetters.length * missingPct) / 100)));
  const hideCandidates = shuffle(rng, uniqueLetters).sort((a, b) => (freq.get(b) || 0) - (freq.get(a) || 0));
  const hiddenSet = new Set(hideCandidates.slice(0, maxHide));

  // Добавляем 3–6 лишних символов того же письма в таблицу Кодекса (чтобы таблица выглядела настоящим справочником)
  const isLatin = /[A-Z]/.test(targetText) && !/[А-Я]/.test(targetText);
  const fullPool = isLatin ? [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"] : [..."АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЫЬЭЮЯ"];
  const extraCount = clamp(3 + Math.floor(lv / 2), 3, 7);
  const extras = shuffle(rng, fullPool.filter(ch => !uniqueLetters.includes(ch) && alphabet.map[ch])).slice(0, extraCount);

  const codex = shuffle(rng, [
    ...uniqueLetters.map(ch => ({ char: ch, code: alphabet.map[ch], damaged: hiddenSet.has(ch), inWord: true })),
    ...extras.map(ch => ({ char: ch, code: alphabet.map[ch], damaged: false, inWord: false }))
  ]);

  const letterCount = tokens.filter(t => !t.isSpace).length;
  const maxMistakes = custom?.maxMistakes || clamp(Math.max(2, 5 - Math.floor(lv / 3)) + (assist?.extraAttempts || 0), 1, 7);
  const timeSec = applyTime(Math.round((40 + letterCount * 7 + hiddenSet.size * 8) * (assist?.timeMult || 1)), custom);

  return {
    kind: "cipher",
    level: lv,
    alphabetKey: alphaKey,
    alphabetLabel: alphabet.label,
    hasMorseAudio: Boolean(alphabet.audio),
    targetText,
    hintText,
    tokens,
    letterCount,
    damagedCount: hiddenSet.size,
    codex,
    maxMistakes,
    timeSec
  };
}

export function evaluateCipherAnswer(puzzle, userByIdx) {
  const states = {};
  let exactCount = 0;
  for (const t of puzzle.tokens) {
    if (t.isSpace) continue;
    const got = String(userByIdx[t.idx] || "").trim().toUpperCase().replace(/Ё/g, "Е");
    if (!got) {
      states[t.idx] = "empty";
    } else if (got === t.char) {
      states[t.idx] = "exact";
      exactCount++;
    } else {
      states[t.idx] = "wrong";
    }
  }
  return {
    exactCount,
    totalCount: puzzle.letterCount,
    states,
    solved: exactCount === puzzle.letterCount
  };
}
