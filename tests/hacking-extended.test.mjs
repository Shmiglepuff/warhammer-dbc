import test from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  HACK_EXTENDED_GAME_TYPES,
  HACK_PAIRS_MEMORIZE_OPTIONS
} from "../module/constants/hacking-extended.mjs";
import {
  HACK_GAME_MAP,
  HACK_GAME_TYPES
} from "../module/constants/hacking-minigames.mjs";
import { generateHackPuzzle, sanitizeHackCustom } from "../module/helpers/hacking-engines.mjs";
import {
  applyPolarityClick,
  canCaptureNetmapNode,
  checkHardwareStepAllowed,
  clickPocketCell,
  computeTuneState,
  computeTuneTarget,
  createNetmapState,
  createPocketsState,
  evaluateDialStop,
  evaluateLitanySubmission,
  evaluateShellInput,
  evaluateTuneMatch,
  generateDialsPuzzle,
  generateHardwarePuzzle,
  generateLitanyPuzzle,
  generateNetmapPuzzle,
  generatePairsPuzzle,
  generatePocketsPuzzle,
  generatePolarityPuzzle,
  generateShellPuzzle,
  generateTunePuzzle,
  getNetmapNeighbors,
  getPolarityHint,
  isPolaritySolved,
  stepNetmapCapture,
  stepNetmapIceTurn,
  tickPocketsState
} from "../module/helpers/hacking-engines-ext.mjs";
import {
  evaluateCipherAnswer,
  generateCipherPuzzle,
  generateWiresPuzzle,
  validateWiresBoard
} from "../module/helpers/hacking-engines-extra.mjs";
import {
  validateChallengeStatus,
  validateDoorUnlock,
  validateHackRequest
} from "../module/helpers/socket-auth/validate-hack.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("All 11 extended minigames are registered in HACK_GAME_TYPES (18 total)", () => {
  assert.equal(HACK_EXTENDED_GAME_TYPES.length, 11);
  assert.equal(HACK_GAME_TYPES.length, 18);
  for (const g of HACK_EXTENDED_GAME_TYPES) {
    assert.ok(HACK_GAME_MAP[g.key], `missing in HACK_GAME_MAP: ${g.key}`);
    for (let lv = 1; lv <= 10; lv += 3) {
      const p = generateHackPuzzle(g.key, { level: lv, seed: 100 + lv });
      assert.equal(p.kind, g.key);
      assert.ok(p.timeSec >= 0);
    }
  }
});

test("netmap: guaranteed solvable path in infiltrate & working duel vs ICE AI", () => {
  for (let lv = 1; lv <= 10; lv++) {
    const p = generateNetmapPuzzle({ level: lv, seed: 400 + lv, custom: { netmapMode: "infiltrate" } });
    assert.ok(p.solutionPath.length >= 2);
    assert.equal(p.solutionPath[0], p.startId);
    assert.equal(p.solutionPath[p.solutionPath.length - 1], p.coreId);
    assert.ok(p.candlesMax >= p.minSafeCost);

    let st = createNetmapState(p);
    for (let i = 1; i < p.solutionPath.length; i++) {
      const nextId = p.solutionPath[i];
      const chk = canCaptureNetmapNode(p, st, nextId);
      assert.equal(chk.ok, true, `lv=${lv} step=${i} node=${nextId} failed: ${chk.reason}`);
      const step = stepNetmapCapture(p, st, nextId);
      assert.equal(step.ok, true);
      st = step.state;
      if (st.status !== "playing") break;
    }
    assert.ok(st.status === "won" || st.detection >= 100, `lv=${lv} unexpected status ${st.status}`);
  }

  // Lv 10 Duel mode: wider odd-col field (7 cols), equidistant /core, ICE NEVER captures green sanctum, 100% winnable across 20 seeds!
  const bfsDist = (p, from, to) => {
    const seen = new Map([[from, 0]]);
    const q = [from];
    while (q.length) {
      const u = q.shift();
      if (u === to) return seen.get(u);
      for (const v of getNetmapNeighbors(p, u)) {
        if (!seen.has(v)) { seen.set(v, seen.get(u) + 1); q.push(v); }
      }
    }
    return Infinity;
  };
  for (let s = 1; s <= 20; s++) {
    const duel = generateNetmapPuzzle({ level: 10, seed: 1000 + s, custom: { netmapMode: "duel" } });
    assert.equal(duel.mode, "duel");
    assert.equal(duel.cols, 7, `duel lv10 seed ${s} should widen to 7 odd cols`);
    assert.ok(duel.iceStartId >= 0);
    const dPlayer = bfsDist(duel, duel.startId, duel.coreId);
    const dIce = bfsDist(duel, duel.iceStartId, duel.coreId);
    assert.ok(dPlayer <= dIce, `duel lv10 seed ${s}: player dist (${dPlayer}) must be <= ICE dist (${dIce})`);

    // Проходим по solutionPath в живой дуэли против ИСБ — игрок обязан победить и ИСБ никогда не займёт sanctum!
    let dst = createNetmapState(duel);
    for (let i = 1; i < duel.solutionPath.length; i++) {
      const nextId = duel.solutionPath[i];
      const chk = canCaptureNetmapNode(duel, dst, nextId);
      assert.equal(chk.ok, true, `duel lv10 seed ${s} step ${i}: ${chk.reason}`);
      dst = stepNetmapCapture(duel, dst, nextId).state;
      if (dst.status !== "playing") break;
      const ice = stepNetmapIceTurn(duel, dst, () => 0.05);
      dst = ice.state;
      for (const iceId of dst.iceOwned) {
        const nd = duel.nodes.find(n => n.id === iceId);
        assert.notEqual(nd?.type, "sanctum", `duel lv10 seed ${s}: ICE must NEVER capture green sanctum node!`);
      }
      if (dst.status !== "playing") break;
    }
    assert.equal(dst.status, "won", `duel lv10 seed ${s}: player following solutionPath must win!`);
  }
});

test("pockets: zero-softlock respawn and full sequence collection", () => {
  const p = generatePocketsPuzzle({ level: 6, seed: 55, custom: { pocketsCustomSeq: "INIT AUTH BYPASS ROOT" } });
  assert.deepEqual(p.targetSeq, ["INIT", "AUTH", "BYPASS", "ROOT"]);
  const st = createPocketsState(p, () => 0.25);

  let steps = 0;
  while (st.status === "playing" && steps < 40) {
    steps++;
    const needed = p.targetSeq[st.progress];
    const idx = st.slots.findIndex(s => s && !s.isDecoy && s.token === needed);
    if (idx >= 0) {
      const res = clickPocketCell(p, st, idx, () => 0.25);
      assert.equal(res.ok, true);
    } else {
      tickPocketsState(p, st, 0.5, () => 0.25);
    }
  }
  assert.equal(st.status, "won");
  assert.equal(st.progress, 4);
});

test("pairs: exact memorize presets (2..30s), flip cards, and custom GM pairs", () => {
  for (const sec of HACK_PAIRS_MEMORIZE_OPTIONS) {
    const p = generatePairsPuzzle({ level: 5, seed: 77, custom: { pairsMode: "memorize", pairsMemorizeSec: sec } });
    assert.equal(p.memorizeSec, sec);
    assert.equal(p.left.length, p.pairCount);
    assert.equal(p.right.length, p.pairCount);
    assert.deepEqual([...p.left.map(x => x.pairId)].sort(), [...p.right.map(x => x.pairId)].sort());
  }

  const flip = generatePairsPuzzle({
    level: 4,
    seed: 99,
    custom: { pairsMode: "flip", pairsCustomList: "ALPHA = 001\nBETA = 010\nGAMMA = 100" }
  });
  assert.equal(flip.mode, "flip");
  assert.equal(flip.pairCount, 3);
  assert.equal(flip.cards.length, 6);
});

test("dials: rotor alignment evaluation and custom word/hint", () => {
  const p = generateDialsPuzzle({
    level: 7,
    seed: 123,
    custom: { dialsMode: "manual", dialsCustomWord: "МАРС", dialsCustomHint: "Кузница" }
  });
  assert.equal(p.targetWord, "МАРС");
  assert.equal(p.hintText, "Кузница");
  assert.equal(p.rotors.length, 4);
  for (const r of p.rotors) {
    const hit = evaluateDialStop(r, r.targetDeg);
    assert.equal(hit.hit, true);
    assert.equal(hit.currentChar, r.targetChar);
    const miss = evaluateDialStop(r, (r.targetDeg + 180) % 360);
    assert.equal(miss.hit, false);
  }
});

test("tune: sequential single-channel drift with shrinking telegraph warning & staged mode", () => {
  for (const ch of [2, 3]) {
    const p = generateTunePuzzle({ level: 10, seed: 300 + ch, custom: { tuneChannels: ch, tuneCustomMessage: "ТЕСТ-40К" } });
    assert.equal(p.mode, "sequential");
    assert.equal(p.channelCount, ch);
    assert.equal(p.message, "ТЕСТ-40К");

    // В любой момент дрейфа движется не более 1 канала!
    const tA = computeTuneState(p, 0.2);
    const tB = computeTuneState(p, 0.8);
    assert.equal(tA.warning, false);
    assert.equal(tA.driftIdx, 0);
    let movedCount = 0;
    for (let i = 0; i < ch; i++) {
      if (Math.abs(tB.targets[i] - tA.targets[i]) > 1e-6) movedCount++;
    }
    assert.ok(movedCount <= 1, `at most 1 channel may drift simultaneously, got ${movedCount}`);

    // Во время фазы предупреждения ВСЕ каналы заморожены и указан следующий канал!
    const w1 = computeTuneState(p, p.driftDur + 0.1);
    const w2 = computeTuneState(p, p.driftDur + Math.min(0.6, p.warnSec - 0.1));
    assert.equal(w1.warning, true);
    assert.equal(w1.driftIdx, -1);
    assert.equal(w1.nextDriftIdx, 1 % ch);
    assert.deepEqual(w1.targets, w2.targets, "all channels must freeze during telegraph warning");

    const ev = evaluateTuneMatch(p, tB.targets, 0.8);
    assert.equal(ev.locked, true);
    assert.ok(ev.match > 0.99);
  }

  // Время предупреждения строго уменьшается с ростом сложности
  const pLow = generateTunePuzzle({ level: 1, seed: 11 });
  const pHigh = generateTunePuzzle({ level: 10, seed: 11 });
  assert.ok(pLow.warnSec > pHigh.warnSec, `warnSec should shrink from Lv1 (${pLow.warnSec}) to Lv10 (${pHigh.warnSec})`);

  // Поэтапный режим staged: цели статичны
  const staged = generateTunePuzzle({ level: 10, seed: 19, custom: { tuneMode: "staged" } });
  assert.equal(staged.mode, "staged");
  assert.deepEqual(computeTuneTarget(staged, 0), computeTuneTarget(staged, 12.5));
});

test("polarity: 100% guaranteed solvable via solutionClicks & exact XOR hint across all modes", () => {
  const combos = [
    { size: 3, pattern: "cross", goal: "all" },
    { size: 4, pattern: "cross", goal: "zone" },
    { size: 4, pattern: "diag", goal: "all" },
    { size: 5, pattern: "line", goal: "all" },
    { size: 5, pattern: "cross", goal: "zone" }
  ];
  for (let i = 0; i < combos.length; i++) {
    const c = combos[i];
    const p = generatePolarityPuzzle({
      level: 5 + i,
      seed: 900 + i,
      custom: { polaritySize: c.size, polarityPattern: c.pattern, polarityGoal: c.goal }
    });
    assert.equal(isPolaritySolved(p, p.initialGrid), false, "must not start already solved");

    // Решение через solutionClicks
    let g = p.initialGrid.map(r => [...r]);
    for (const [r, col] of p.solutionClicks) {
      g = applyPolarityClick(g, r, col, p.pattern);
    }
    assert.equal(isPolaritySolved(p, g), true);

    // Решение через getPolarityHint после 1 ошибочного клика игрока
    let g2 = applyPolarityClick(p.initialGrid, 0, 0, p.pattern);
    const toggled = new Set(["0:0"]);
    for (let step = 0; step < 20 && !isPolaritySolved(p, g2); step++) {
      const h = getPolarityHint(p, toggled);
      assert.ok(h, "hint must exist while unsolved");
      g2 = applyPolarityClick(g2, h.r, h.c, p.pattern);
      const k = `${h.r}:${h.c}`;
      if (toggled.has(k)) toggled.delete(k); else toggled.add(k);
    }
    assert.equal(isPolaritySolved(p, g2), true);
  }
});

test("shell: up to 10 steps on Lv10 with ps/route math, stealth trace concealment & masked chips", () => {
  const p = generateShellPuzzle({ level: 10, seed: 42 });
  assert.equal(p.steps.length, 10);
  assert.equal(p.stealthEnabled, true);
  assert.equal(p.maskChips, true);
  assert.ok(p.steps.some(s => s.cmd === "ps"), "Lv10 should include ps --watch");
  assert.ok(p.steps.some(s => s.cmd === "route"), "Lv10 should include port sum route");
  assert.ok(p.steps.some(s => s.phase === "stealth"), "Lv10 should include stealth trace concealment phase");
  assert.ok(p.commandChips.some(ch => ch.includes("<")), "Lv10 chips should mask dynamic arguments");

  assert.equal(evaluateShellInput(p, 0, "help").kind, "help");
  assert.equal(evaluateShellInput(p, 0, "man scan").kind, "help");
  assert.equal(evaluateShellInput(p, 0, "hint").kind, "hint");
  assert.equal(evaluateShellInput(p, 0, "clear").kind, "clear");
  assert.equal(evaluateShellInput(p, 0, "wrongcmd").kind, "error");

  let stepIdx = 0;
  let done = false;
  for (const st of p.steps) {
    const res = evaluateShellInput(p, stepIdx, st.expected);
    assert.equal(res.kind, "ok");
    stepIdx = res.nextStep;
    done = res.done;
  }
  assert.equal(done, true);

  const custom = generateShellPuzzle({
    level: 5,
    custom: { shellCustomScript: "open gate | Откройте врата | > ОТКРЫТО\nsudo seal | Закрепите | > ГОТОВО" }
  });
  assert.equal(custom.steps.length, 2);
  assert.equal(evaluateShellInput(custom, 0, "open gate").kind, "ok");
  assert.equal(evaluateShellInput(custom, 1, "sudo seal").done, true);
});

test("hardware: Lv10 expanded mechanisms (8 switches, 6 wires, candles, valve, dual polarity, auxLevers) + blind timed mode", () => {
  const p = generateHardwarePuzzle({ level: 10, seed: 707, custom: { hardwareStrict: true } });
  assert.equal(p.strictOrder, true);
  assert.equal(p.isBlind, false);
  assert.equal(p.switchCount, 8);
  assert.equal(p.wires.length, 6);
  assert.equal(p.hasCandles, true);
  assert.equal(p.candleCount, 5);
  assert.equal(p.hasValve, true);
  assert.equal(p.hasPolarity, true);
  assert.equal(p.dualPolarity, true);
  assert.equal(p.hasAuxLevers, true);
  assert.equal(p.hasAnoint, true);
  assert.equal(p.steps.length, 9);

  const done = new Set();
  assert.equal(checkHardwareStepAllowed(p, done, "lever").ok, false);
  assert.equal(checkHardwareStepAllowed(p, done, "switches").ok, false);

  for (const st of p.steps) {
    const chk = checkHardwareStepAllowed(p, done, st.id);
    assert.equal(chk.ok, true, `step ${st.id} should be allowed: ${chk.reason}`);
    done.add(st.id);
  }

  // Слепой режим на время: бесконечные ошибки, свободный порядок модулей, рубильник всё равно строго последний!
  const blind = generateHardwarePuzzle({ level: 8, seed: 808, custom: { hardwareMode: "blind" } });
  assert.equal(blind.isBlind, true);
  assert.equal(blind.infiniteMistakes, true);
  assert.equal(blind.strictOrder, false);
  assert.ok(blind.timeSec > 0);
  assert.equal(checkHardwareStepAllowed(blind, new Set(), "switches").ok, true);
  assert.equal(checkHardwareStepAllowed(blind, new Set(), "lever").ok, false);
});

test("wires (#17): 100% guaranteed non-crossing planar solvability across sizes 5..8 & overlap rejection", () => {
  for (let lv = 1; lv <= 10; lv++) {
    for (let s = 0; s < 3; s++) {
      const p = generateWiresPuzzle({ level: lv, seed: 2200 + lv * 10 + s });
      assert.equal(p.kind, "wires");
      assert.ok(p.size >= 5 && p.size <= 8);
      assert.ok(p.pairCount >= 3 && p.pairCount <= 8);

      const solPaths = {};
      for (const pair of p.pairs) solPaths[pair.id] = pair.solutionPath;
      const valid = validateWiresBoard(p, solPaths);
      assert.equal(valid.solved, true, `wires lv=${lv} seed=${s} solutionPath failed validation`);
      assert.equal(valid.hasOverlap, false);
      assert.equal(valid.occupiedCount, p.size * p.size);

      // Искусственное пересечение двух кабелей обязано отклоняться!
      if (p.pairs.length >= 2) {
        const bad = { ...solPaths, [p.pairs[1].id]: [...p.pairs[0].solutionPath] };
        const badRes = validateWiresBoard(p, bad);
        assert.equal(badRes.hasOverlap, true);
        assert.equal(badRes.solved, false);
      }
    }
  }
});

test("cipher (#18): Morse/Aeldari/Ork/Mechanicus alphabets, damaged Codex deduction & custom GM phrase", () => {
  for (const alpha of ["morse", "aeldari", "ork", "mechanicus"]) {
    const p = generateCipherPuzzle({ level: 8, seed: 3300 + alpha.length, custom: { cipherAlphabet: alpha } });
    assert.equal(p.kind, "cipher");
    assert.equal(p.alphabetKey, alpha);
    assert.equal(p.hasMorseAudio, alpha === "morse");
    assert.ok(p.damagedCount >= 1, `${alpha} Lv8 should have damaged Codex entries`);

    // Верная расшифровка решает задачу
    const ans = {};
    for (const t of p.tokens) if (!t.isSpace) ans[t.idx] = t.char;
    const okEv = evaluateCipherAnswer(p, ans);
    assert.equal(okEv.solved, true);
    assert.equal(okEv.exactCount, p.letterCount);

    // Неверная буква помечается wrong
    const first = p.tokens.find(t => !t.isSpace);
    const badAns = { ...ans, [first.idx]: first.char === "А" ? "Б" : "А" };
    const badEv = evaluateCipherAnswer(p, badAns);
    assert.equal(badEv.solved, false);
    assert.equal(badEv.states[first.idx], "wrong");
  }

  // Пользовательская фраза ГМа
  const cust = generateCipherPuzzle({
    level: 5,
    seed: 77,
    custom: { cipherAlphabet: "aeldari", cipherCustomText: "КАДИЯ СТОИТ", cipherCustomHint: "Имперский девиз" }
  });
  assert.equal(cust.targetText, "КАДИЯ СТОИТ");
  assert.equal(cust.hintText, "Имперский девиз");
});

test("litany: multi-prayer sequence, decoys detection, and custom GM prayers", () => {
  const p = generateLitanyPuzzle({ level: 9, seed: 999 });
  assert.equal(p.prayerCount, 3);
  for (const pr of p.prayers) {
    const okEv = evaluateLitanySubmission(pr, pr.expectedIds);
    assert.equal(okEv.correct, true);
    assert.equal(okEv.exactCount, pr.slotCount);

    const decoy = pr.bank.find(b => b.isDecoy);
    if (decoy) {
      const badIds = [decoy.id, ...pr.expectedIds.slice(1)];
      const badEv = evaluateLitanySubmission(pr, badIds);
      assert.equal(badEv.correct, false);
      assert.equal(badEv.decoyCount, 1);
      assert.equal(badEv.states[0], "decoy");
    }
  }

  const custom = generateLitanyPuzzle({
    level: 3,
    custom: { litanyCustomList: "Слава Омниссии | прими дары | пробудись | !ересь" }
  });
  assert.equal(custom.prayerCount, 1);
  assert.equal(custom.prayers[0].slotCount, 3);
  assert.ok(custom.prayers[0].bank.some(b => b.isDecoy && b.text === "ересь"));
});

test("socket validators & sanitizeHackCustom accept all 11 extended game keys", () => {
  const users = new Map([["u1", { id: "u1", name: "Techpriest", isGM: false }]]);
  const scene = { id: "s1", active: true, tokens: [{ actor: { testUserPermission: () => true } }] };
  const wall = { id: "w1", door: 1, ds: 2, flags: {} };

  for (const g of HACK_EXTENDED_GAME_TYPES) {
    const st = validateChallengeStatus({ userId: "u1", challengeId: "ch1", state: "won", gameKey: g.key }, { users });
    assert.equal(st.ok, true);
    assert.equal(st.gameKey, g.key);

    const req = validateHackRequest({ userId: "u1", kind: "custom", gameKey: g.key, level: 5 }, { users });
    assert.equal(req.ok, true);
    assert.equal(req.gameKey, g.key);

    const du = validateDoorUnlock({ userId: "u1", gameKey: g.key, level: 5 }, { users, scene, wall });
    assert.equal(du.ok, true);
    assert.equal(du.gameKey, g.key);
  }

  const san = sanitizeHackCustom({ pairsMemorizeSec: 25, netmapMode: "duel", polarityGoal: "zone" });
  assert.equal(san.pairsMemorizeSec, 25);
  assert.equal(san.netmapMode, "duel");
  assert.equal(san.polarityGoal, "zone");
});

test("invariants: hack-hub-gm.hbs < 300 LOC, zero backdrop-filter, zero XSS {{{ sinks", () => {
  const gmHbs = fs.readFileSync(path.join(ROOT, "templates/apps/hack-hub-gm.hbs"), "utf8");
  const gmLines = gmHbs.split(/\r?\n/).length;
  assert.ok(gmLines < 300, `hack-hub-gm.hbs must stay < 300 LOC (got ${gmLines})`);

  for (const tpl of ["hack-hub.hbs", "hack-hub-gm.hbs", "hack-hub-library.hbs", "hack-hub-live.hbs", "hack-minigame.hbs"]) {
    const src = fs.readFileSync(path.join(ROOT, "templates/apps", tpl), "utf8");
    assert.equal(src.includes("{{{"), false, `no raw {{{ XSS sink in ${tpl}`);
  }

  const css = fs.readFileSync(path.join(ROOT, "styles/ui/hack-minigames.css"), "utf8");
  const nonCommentCss = css.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.equal(/backdrop-filter\s*:/i.test(nonCommentCss), false, "zero backdrop-filter allowed");
});
