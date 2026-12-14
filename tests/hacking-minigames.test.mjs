// tests/hacking-minigames.test.mjs
// Юнит-тесты для 7 мини-игр взлома, гибридных фор навыков, градации сложности 1–10 и валидатора дверей.

import test from "node:test";
import assert from "node:assert/strict";

import {
  HACK_BUILTIN_PRESETS,
  HACK_DIFFICULTY_TIERS,
  HACK_GAME_MAP,
  HACK_GAME_TYPES,
  hackLevelToTier,
  resolveHackLevel
} from "../module/constants/hacking-minigames.mjs";
import {
  MAZE_E,
  MAZE_N,
  MAZE_S,
  MAZE_W,
  checkMazeSegmentCollision,
  computeHackAssist,
  createMatrixState,
  evaluateLockpickTiming,
  evaluateSkyrimTurn,
  evaluateWordleGuess,
  generateHackPuzzle,
  generateLockpickPuzzle,
  generateMathPuzzle,
  generateMatrixPuzzle,
  generateMazePuzzle,
  generateSignalPuzzle,
  generateWordlePuzzle,
  generateWordsPuzzle,
  pickAutoHackGame,
  rotateSignalCell,
  sanitizeHackCustom,
  shiftSignalColumn,
  stepMatrixState,
  traceSignalFlow
} from "../module/helpers/hacking-engines.mjs";
import { validateChallengeStatus, validateDoorUnlock, validateHackRequest } from "../module/helpers/socket-auth.mjs";

function makeActor({ tech = 40, sec = 40, fatigue = 0, gear = [], isTechpriest = false, uplink = "" } = {}) {
  const items = gear.map((g, i) => ({
    id: `g${i}`,
    type: g.type || "gear",
    name: g.name,
    system: { quality: g.quality || "common" }
  }));
  if (isTechpriest) {
    items.push({ id: "tp", type: "trait", name: "Механикум Импланты", system: {} });
  }
  if (uplink) {
    items.push({ id: "up", type: "implant", name: "Ноосферное Подключение", system: { quality: uplink } });
  }
  return {
    id: "a1",
    name: "Техно-адепт",
    system: {
      characteristics: { int: { value: 40, total: 40, bonus: 4 }, wp: { value: 40, total: 40, bonus: 4 }, t: { value: 40, total: 40, bonus: 4 } },
      skills: {
        techUse: { rank: "trained", total: tech, bonus: 0 },
        security: { rank: "trained", total: sec, bonus: 0 }
      },
      fatigue: { value: fatigue, max: 4 },
      noosphere: { connected: Boolean(uplink) }
    },
    items
  };
}

test("hacking-minigames: 18 mechanics and 5 tiers cover levels 1..10", () => {
  assert.equal(HACK_GAME_TYPES.length, 18);
  for (const key of [
    "math", "words", "wordle", "matrix", "maze", "signal", "lockpick",
    "netmap", "pockets", "pairs", "dials", "tune", "polarity", "shell", "hardware", "litany",
    "wires", "cipher"
  ]) {
    assert.ok(HACK_GAME_MAP[key], `missing game ${key}`);
  }
  assert.equal(HACK_DIFFICULTY_TIERS.length, 5);
  assert.equal(hackLevelToTier(1), 1);
  assert.equal(hackLevelToTier(2), 1);
  assert.equal(hackLevelToTier(5), 3);
  assert.equal(hackLevelToTier(6), 3);
  assert.equal(hackLevelToTier(10), 5);
  assert.equal(resolveHackLevel("open", 0), 1);
  assert.equal(resolveHackLevel("mid", 0), 5);
  assert.equal(resolveHackLevel("max", 0), 10);
  assert.equal(resolveHackLevel("mid", 4), 7);
  assert.equal(resolveHackLevel(10, 5), 10);
});

test("computeHackAssist: skilled operator with tools gets concrete advantages over untrained", () => {
  const rookie = makeActor({ tech: 20, sec: 20, fatigue: 3 });
  const master = makeActor({
    tech: 75,
    sec: 70,
    gear: [{ name: "Мультиключ / Multikey", quality: "best", type: "tool" }, { name: "Комби-инструмент", quality: "best", type: "tool" }],
    isTechpriest: true,
    uplink: "best"
  });

  const aRookie = computeHackAssist(rookie, { gameKey: "matrix", level: 5 });
  const aMaster = computeHackAssist(master, { gameKey: "matrix", level: 5 });
  assert.ok(aMaster.d100Threshold > aRookie.d100Threshold);
  assert.ok(aMaster.timeMult > aRookie.timeMult);
  assert.ok(aMaster.extraBuffer >= aRookie.extraBuffer);
  assert.ok(aMaster.hints >= aRookie.hints);

  // Mechanical lockpick relies on Security + Multikey
  const lpMaster = computeHackAssist(master, { gameKey: "lockpick", level: 5 });
  assert.ok(lpMaster.zoneScale > 1);
  assert.ok(lpMaster.extraAttempts >= 1);
});

test("game 1 (math): generates solvable integer expressions across all 10 levels", () => {
  for (let lv = 1; lv <= 10; lv++) {
    const assist = computeHackAssist(null, { gameKey: "math", level: lv });
    const p = generateMathPuzzle({ level: lv, assist, seed: 100 + lv });
    assert.equal(p.kind, "math");
    assert.ok(p.items.length >= 3);
    for (const it of p.items) {
      assert.ok(Number.isInteger(it.answer), `Lv ${lv}: non-integer answer`);
      assert.equal(it.choices.length, 4);
      assert.equal(new Set(it.choices).size, 4);
      assert.ok(it.choices.includes(it.answer));
    }
  }
});

test("game 2 (words): 2 cols on Lv 1..5, 3 cols on Lv 6..10, unique fragments per column", () => {
  for (let lv = 1; lv <= 10; lv++) {
    const assist = computeHackAssist(null, { gameKey: "words", level: lv });
    const p = generateWordsPuzzle({ level: lv, assist, seed: 200 + lv });
    assert.equal(p.kind, "words");
    assert.equal(p.colCount, lv <= 5 ? 2 : 3);
    assert.equal(p.columns.length, p.colCount);
    for (const col of p.columns) {
      const texts = col.map(f => f.text);
      assert.equal(new Set(texts).size, texts.length, `Lv ${lv}: duplicate fragment in column`);
    }
    for (const w of p.words) {
      assert.equal(w.parts.join(""), w.full);
    }
  }
});

test("game 3 (wordle): target in wall and exact duplicate-letter evaluation", () => {
  const ev = evaluateWordleGuess("АБАТ", "ААББ");
  assert.deepEqual(ev.states, ["exact", "present", "present", "absent"]);
  assert.equal(ev.exactCount, 1);
  assert.equal(ev.presentCount, 2);

  for (let lv = 1; lv <= 10; lv++) {
    const assist = computeHackAssist(null, { gameKey: "wordle", level: lv });
    const p = generateWordlePuzzle({ level: lv, assist, seed: 300 + lv });
    assert.equal(p.kind, "wordle");
    assert.ok(p.candidates.includes(p.target));
    const wallWords = p.wallLines.flatMap(l => l.segs.filter(t => t.type === "word").map(t => t.text));
    assert.ok(wallWords.includes(p.target), `Lv ${lv}: target missing from memory wall`);
    if (lv >= 4) {
      assert.ok(wallWords.some(w => w.length !== p.wordLen), `Lv ${lv}: expected decoy words`);
    }
  }
});

test("game 4 (matrix): solutionPath always solves generated matrix across levels 1..10", () => {
  for (let lv = 1; lv <= 10; lv++) {
    for (let s = 0; s < 3; s++) {
      const assist = computeHackAssist(null, { gameKey: "matrix", level: lv });
      const p = generateMatrixPuzzle({ level: lv, assist, seed: 400 + lv * 10 + s });
      assert.equal(p.kind, "matrix");
      assert.ok(p.bufferSize >= p.targetSeq.length);
      let st = createMatrixState(p);
      // Off-axis move rejected on first step (must be row 0)
      if (p.size > 1) {
        const bad = stepMatrixState(p, st, 1, 0);
        assert.equal(bad.ok, false);
      }
      for (const step of p.solutionPath) {
        const res = stepMatrixState(p, st, step.r, step.c);
        assert.equal(res.ok, true, `Lv ${lv} seed ${s}: solution step rejected`);
        st = res.state;
        if (st.status === "won") break;
      }
      assert.equal(st.status, "won", `Lv ${lv} seed ${s}: solutionPath did not win`);
    }
  }
});

test("game 5 (maze): connected BFS path and continuous segment wall collision detection", () => {
  for (let lv = 1; lv <= 10; lv++) {
    const assist = computeHackAssist(null, { gameKey: "maze", level: lv });
    const p = generateMazePuzzle({ level: lv, assist, seed: 500 + lv });
    assert.equal(p.kind, "maze");
    assert.ok(p.solution.length >= p.rows + p.cols - 1);
    const first = p.solution[0];
    const last = p.solution[p.solution.length - 1];
    assert.deepEqual(first, p.start);
    assert.deepEqual(last, p.goal);

    // Every adjacent step in BFS solution must have matching open passage
    for (let i = 0; i < p.solution.length - 1; i++) {
      const a = p.solution[i];
      const b = p.solution[i + 1];
      const dr = b.r - a.r;
      const dc = b.c - a.c;
      const mask = p.cells[a.r][a.c];
      if (dc === 1) assert.ok(mask & MAZE_E);
      else if (dc === -1) assert.ok(mask & MAZE_W);
      else if (dr === 1) assert.ok(mask & MAZE_S);
      else if (dr === -1) assert.ok(mask & MAZE_N);
      else assert.fail("non-adjacent BFS cells");
    }

    // Center-to-center along the first open edge MUST NOT collide
    const cx = (c) => p.pad + (c + 0.5) * p.cellW;
    const cy = (r) => p.pad + (r + 0.5) * p.cellH;
    const p0 = { x: cx(first.c), y: cy(first.r) };
    const p1 = { x: cx(p.solution[1].c), y: cy(p.solution[1].r) };
    assert.equal(checkMazeSegmentCollision(p, p0.x, p0.y, p1.x, p1.y, p.cursorRadius).hit, false);

    // Crossing the outer boundary MUST collide
    assert.equal(checkMazeSegmentCollision(p, p0.x, p0.y, 1, p0.y, p.cursorRadius).hit, true);
  }
});

test("game 6 (signal): scrambled initially and always solvable across levels 1..10", () => {
  for (let lv = 1; lv <= 10; lv++) {
    for (let s = 0; s < 3; s++) {
      const assist = computeHackAssist(null, { gameKey: "signal", level: lv });
      const p = generateSignalPuzzle({ level: lv, assist, seed: 600 + lv * 10 + s });
      assert.equal(p.kind, "signal");
      assert.equal(traceSignalFlow(p).reachedExit, false, `Lv ${lv} seed ${s}: puzzle already solved at start`);

      // Undo every column shift and rotate rotatable relay cells until solvedMasks match
      let solved = p;
      for (let c = 0; c < p.cols; c++) {
        const sh = p.colShifts[c] || 0;
        const need = (p.rows - sh) % p.rows;
        for (let k = 0; k < need; k++) solved = shiftSignalColumn(solved, c, 1);
      }
      for (const key of (solved.rotatableCells || [])) {
        const [r, c] = key.split(":").map(Number);
        let tries = 0;
        while (solved.grid[r][c] !== solved.solvedMasks[r][c] && tries < 4) {
          solved = rotateSignalCell(solved, r, c);
          tries++;
        }
      }
      assert.equal(traceSignalFlow(solved).reachedExit, true, `Lv ${lv} seed ${s}: unscrambled board failed to reach exit`);
    }
  }
});

test("game 7 (lockpick): circular wraparound timing and Skyrim torque evaluation", () => {
  assert.equal(evaluateLockpickTiming(1, 358, 28).perfect, true);
  assert.equal(evaluateLockpickTiming(348, 358, 28).hit, true);
  assert.equal(evaluateLockpickTiming(348, 358, 28).perfect, false);
  assert.equal(evaluateLockpickTiming(180, 358, 28).hit, false);

  const goodSky = evaluateSkyrimTurn(94, 90, 10);
  assert.equal(goodSky.unlocked, true);
  assert.equal(goodSky.maxTurnDeg, 90);
  const farSky = evaluateSkyrimTurn(20, 90, 10);
  assert.equal(farSky.unlocked, false);
  assert.ok(farSky.maxTurnDeg < 45);

  for (let lv = 1; lv <= 10; lv++) {
    const assist = computeHackAssist(null, { gameKey: "lockpick", level: lv });
    const p = generateLockpickPuzzle({ level: lv, assist, seed: 700 + lv });
    assert.equal(p.kind, "lockpick");
    assert.ok(p.pins.length >= 2);
    assert.ok(p.skyrimTumblers.length >= 1);
  }
});

test("generateHackPuzzle and pickAutoHackGame dispatch cleanly", () => {
  assert.equal(pickAutoHackGame({ context: "door_mech" }), "lockpick");
  const assist = computeHackAssist(null, { gameKey: "signal", level: 4 });
  const p = generateHackPuzzle("signal", { level: 4, assist, seed: 99 });
  assert.equal(p.kind, "signal");
  assert.ok(p.timeSec > 0);
});

test("validateDoorUnlock: enforces scene permission, locked door state, hackBlocked, and participation", () => {
  const gm = { id: "gm", isGM: true };
  const player = { id: "p1", isGM: false };
  const outsider = { id: "p2", isGM: false };
  const users = new Map([["gm", gm], ["p1", player], ["p2", outsider]]);

  const actor = { id: "act1", ownership: { p1: 3 } };
  const scene = {
    id: "sc1",
    active: true,
    tokens: [{ actor }],
    testUserPermission: (u) => u.id === "p1"
  };
  const secretScene = {
    id: "sc2",
    active: false,
    tokens: [{ actor }],
    testUserPermission: () => false
  };
  const lockedDoor = { id: "w1", door: 1, ds: 2, flags: {} };
  const unlockedDoor = { id: "w2", door: 1, ds: 0, flags: {} };
  const plainWall = { id: "w3", door: 0, ds: 0, flags: {} };
  const blockedDoor = { id: "w4", door: 1, ds: 2, flags: { "warhammer-dbc": { hackBlocked: true } } };

  // Valid player unlock
  const okRes = validateDoorUnlock({ userId: "p1", sceneId: "sc1", wallId: "w1", gameKey: "lockpick", level: 5 }, { users, scene, wall: lockedDoor });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.nextDs, 0);

  // Valid GM unlock even on non-active scene
  const gmRes = validateDoorUnlock({ userId: "gm", sceneId: "sc2", wallId: "w1" }, { users, scene: secretScene, wall: lockedDoor });
  assert.equal(gmRes.ok, true);

  // Rejections
  assert.equal(validateDoorUnlock({ userId: "unknown" }, { users, scene, wall: lockedDoor }).ok, false);
  assert.equal(validateDoorUnlock({ userId: "p1" }, { users, scene: secretScene, wall: lockedDoor }).ok, false);
  assert.equal(validateDoorUnlock({ userId: "p1" }, { users, scene: scene, wall: unlockedDoor }).ok, false);
  assert.equal(validateDoorUnlock({ userId: "p1" }, { users, scene: scene, wall: plainWall }).ok, false);
  assert.equal(validateDoorUnlock({ userId: "p1" }, { users, scene: scene, wall: blockedDoor }).ok, false);
  assert.equal(validateDoorUnlock({ userId: "p2" }, { users, scene: scene, wall: lockedDoor }).ok, false);
});

test("custom per-mechanic overrides and built-in GM presets apply cleanly across all 7 games", () => {
  const c = sanitizeHackCustom({ timeSec: 45, maxMistakes: 2, hints: 0, mathCount: 11, mathOps: "addsub" });
  assert.equal(c.timeSec, 45);
  assert.equal(c.hints, 0);

  const pm = generateMathPuzzle({ level: 8, seed: 12, custom: { timeSec: 77, maxMistakes: 2, mathCount: 11, mathOps: "addsub" } });
  assert.equal(pm.count, 11);
  assert.equal(pm.timeSec, 77);
  assert.equal(pm.maxMistakes, 2);

  const pw = generateWordsPuzzle({ level: 2, seed: 13, custom: { wordsCols: 3, wordsCount: 4 } });
  assert.equal(pw.colCount, 3);
  assert.equal(pw.wordCount, 4);

  const pwl = generateWordlePuzzle({ level: 2, seed: 14, custom: { wordleLen: 7, wordleDecoys: 3 } });
  assert.equal(pwl.wordLen, 7);
  assert.equal(pwl.decoys.length, 3);

  const pmx = generateMatrixPuzzle({ level: 2, seed: 15, custom: { matrixSize: 6, matrixSeqLen: 5, matrixBuffer: 7 } });
  assert.equal(pmx.size, 6);
  assert.equal(pmx.targetSeq.length, 5);
  assert.equal(pmx.bufferSize, 7);

  const pmz = generateMazePuzzle({ level: 5, seed: 16, custom: { mazeCols: 8, mazeRows: 6, mazeShields: 2, mazeStrictness: "tight" } });
  assert.equal(pmz.cols, 8);
  assert.equal(pmz.rows, 6);
  assert.equal(pmz.shields, 2);

  const psig = generateSignalPuzzle({ level: 3, seed: 17, custom: { signalSize: 6, signalEditableCols: 4, signalRelays: 2 } });
  assert.equal(psig.cols, 6);
  assert.equal(psig.editableCols.length, 4);

  const plp = generateLockpickPuzzle({ level: 5, seed: 18, custom: { lockpickMode: "skyrim", lockpickPins: 6, lockpickPicks: 8 } });
  assert.equal(plp.subMode, "skyrim");
  assert.equal(plp.lockMode, "skyrim");
  assert.equal(plp.pinsCount, 6);
  assert.equal(plp.picksMax, 8);

  assert.ok(HACK_BUILTIN_PRESETS.length >= 5);
  for (const preset of HACK_BUILTIN_PRESETS) {
    const assist = computeHackAssist(null, { gameKey: preset.gameKey, level: preset.level, infoWard: preset.infoWard });
    const pz = generateHackPuzzle(preset.gameKey, { level: preset.level, assist, seed: 42, custom: preset.custom });
    assert.equal(pz.kind, preset.gameKey);
  }
});

test("validateChallengeStatus: validates GM challenge live status reports", () => {
  const users = new Map([["p1", { id: "p1", name: "Игрок 1", isGM: false }]]);
  const ok = validateChallengeStatus({
    userId: "p1",
    challengeId: "hk-12345",
    state: "progress",
    actorId: "act1",
    gameKey: "matrix",
    stageIdx: 1,
    stageCount: 3,
    timeLeft: 42,
    noTimer: false,
    elapsedSec: 18.5,
    mistakes: 1,
    dos: 0
  }, { users });
  assert.equal(ok.ok, true);
  assert.equal(ok.state, "progress");
  assert.equal(ok.stageIdx, 1);
  assert.equal(ok.stageCount, 3);
  assert.equal(ok.timeLeft, 42);
  assert.equal(ok.actorId, "act1");

  const won = validateChallengeStatus({
    userId: "p1",
    challengeId: "hk-12345",
    state: "won",
    gameKey: "matrix",
    elapsedSec: 18.5,
    mistakes: 0,
    dos: 4
  }, { users });
  assert.equal(won.ok, true);
  assert.equal(won.dos, 4);

  assert.equal(validateChallengeStatus({ userId: "p1", challengeId: "", state: "won" }, { users }).ok, false);
  assert.equal(validateChallengeStatus({ userId: "p1", challengeId: "hk-1", state: "hacked" }, { users }).ok, false);
  assert.equal(validateChallengeStatus({ userId: "ghost", challengeId: "hk-1", state: "won" }, { users }).ok, false);
});

test("GM custom content, skillWeight, noTimer, fog, alphabets, and multi-stage presets", () => {
  const master = makeActor({ tech: 80, sec: 75, isTechpriest: true, uplink: "best" });
  const aOff = computeHackAssist(master, { gameKey: "matrix", level: 5, skillWeight: "off" });
  const aStrong = computeHackAssist(master, { gameKey: "matrix", level: 5, skillWeight: "strong" });
  assert.equal(aOff.timeMult, 1);
  assert.equal(aOff.hints, 0);
  assert.ok(aStrong.timeMult > 1);
  assert.ok(aStrong.hints >= 1);

  // Custom Math equations + noTimer
  const pm = generateMathPuzzle({
    level: 5,
    seed: 101,
    custom: { noTimer: true, mathCustomItems: "14 * 3 = 42\n90 - 15 = 75\n7 + 8 = 15" }
  });
  assert.equal(pm.timeSec, 0);
  assert.equal(pm.items.length, 3);
  assert.equal(pm.items[0].answer, 42);
  assert.equal(pm.items[1].answer, 75);

  // Custom Words
  const pw = generateWordsPuzzle({
    level: 5,
    seed: 102,
    custom: { wordsCustomList: "ИНКВИ|ЗИ|ТОР\nАСТРО|НОМИ|КОН\nРЕЛИК|ВА|РИЙ" }
  });
  assert.equal(pw.colCount, 3);
  assert.equal(pw.words.length, 3);
  assert.ok(pw.words.some(w => w.full === "ИНКВИЗИТОР"));

  // Custom Wordle exact password + custom pool
  const pwl = generateWordlePuzzle({
    level: 5,
    seed: 103,
    custom: { wordleCustomPassword: "СЕКТОР", wordleCustomPool: "СЕКТОР ЗАТВОР ШЛЮЗЫЙ КАБЕЛЬ МОДУЛЬ БУНКЕР" }
  });
  assert.equal(pwl.target, "СЕКТОР");
  assert.equal(pwl.wordLen, 6);
  assert.ok(pwl.candidates.includes("СЕКТОР"));

  // Matrix custom alphabet (runes) + deterministic seed
  const mx1 = generateMatrixPuzzle({ level: 5, seed: 777, custom: { matrixAlphabet: "runes" } });
  const mx2 = generateMatrixPuzzle({ level: 5, seed: 777, custom: { matrixAlphabet: "runes" } });
  assert.deepEqual(mx1.grid, mx2.grid);
  assert.equal(mx1.alphabet, "runes");
  assert.ok(mx1.grid.flat().some(cell => /[ΩΨΔΦΛΣΘΞΠΧЖЯ]/.test(cell)));

  // Maze fog of war
  const mz = generateMazePuzzle({ level: 6, seed: 104, custom: { mazeFog: true } });
  assert.equal(mz.fog, true);

  // Lockpick reverse
  const lp = generateLockpickPuzzle({ level: 5, seed: 105, custom: { lockpickReverse: true, lockpickPins: 4 } });
  assert.equal(lp.pins.length, 4);
  assert.equal(lp.pins[0].dir, 1);
  assert.equal(lp.pins[1].dir, -1);

  // Multi-stage presets validate every single stage
  for (const preset of HACK_BUILTIN_PRESETS) {
    assert.ok(Array.isArray(preset.stages) && preset.stages.length >= 1);
    for (const st of preset.stages) {
      const pz = generateHackPuzzle(st.gameKey, { level: st.level, seed: 42, custom: st.custom });
      assert.equal(pz.kind, st.gameKey);
    }
  }
});

test("validateHackRequest: validates player door/cogitator requests and enforces permissions", () => {
  const gm = { id: "gm", name: "ГМ", isGM: true };
  const p1 = { id: "p1", name: "Игрок 1", isGM: false };
  const users = new Map([["gm", gm], ["p1", p1]]);

  const scene = { id: "sc1", active: true, testUserPermission: () => true };
  const hiddenScene = { id: "sc2", active: false, testUserPermission: () => false };
  const doorWall = { id: "w1", door: 1, ds: 2 };
  const plainWall = { id: "w2", door: 0, ds: 0 };
  const visibleJournal = { id: "j1", testUserPermission: (u) => u.id === "p1" };
  const hiddenJournal = { id: "j2", testUserPermission: () => false };

  const okDoor = validateHackRequest({ userId: "p1", kind: "door", targetTitle: "Шлюз", level: 6, gameKey: "lockpick" }, { users, scene, wall: doorWall });
  assert.equal(okDoor.ok, true);
  assert.equal(okDoor.linkedDoor.wallId, "w1");

  const okCog = validateHackRequest({ userId: "p1", kind: "cogitator", targetTitle: "Терминал", pageId: "pg1" }, { users, journal: visibleJournal });
  assert.equal(okCog.ok, true);
  assert.equal(okCog.linkedCogitator.journalId, "j1");
  assert.equal(okCog.linkedCogitator.pageId, "pg1");

  // Rejections
  assert.equal(validateHackRequest({ userId: "ghost", kind: "custom" }, { users }).ok, false);
  assert.equal(validateHackRequest({ userId: "p1", kind: "door" }, { users, scene: hiddenScene, wall: doorWall }).ok, false);
  assert.equal(validateHackRequest({ userId: "p1", kind: "door" }, { users, scene, wall: plainWall }).ok, false);
  assert.equal(validateHackRequest({ userId: "p1", kind: "cogitator" }, { users, journal: hiddenJournal }).ok, false);
});

test("signal (pipes) CSS renders horizontal grid rows via --sg-c and styles active/powered/relay states", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const css = fs.readFileSync(path.resolve(import.meta.dirname, "../styles/ui/hack-minigames.css"), "utf8");
  assert.doesNotMatch(css, /\.hk-sig-cells\s*\{[^}]*flex-direction:\s*column/, "hk-sig-cells must NOT stack cells into 1 vertical column");
  assert.match(css, /\.hk-sig-ctrls,\s*\.hk-sig-cells\s*\{[^}]*display:\s*grid;[^}]*repeat\(var\(--sg-c/);
  assert.match(css, /\.hk-sig-row\s*\{[^}]*grid-template-columns:\s*44px auto 44px/);
  assert.match(css, /\.hk-sig-cell\.is-on/);
  assert.match(css, /\.hk-pipe-svg\.is-on \.hk-pipe-lines/);
  assert.match(css, /\.hk-pipe-rot\s*\{[^}]*fill:\s*none;/);
});

test("Lv 10 extreme difficulty: 5 cyber/logic games are genuinely hard and 100% solvable across 40 seeds", () => {
  const master = makeActor({
    tech: 80,
    sec: 75,
    gear: [{ name: "Комби-инструмент", quality: "best", type: "tool" }],
    isTechpriest: true,
    uplink: "best"
  });

  // High-level assist damping on Lv 10 for cyber/logic games (lockpick & maze untouched)
  const neutralLv10 = computeHackAssist(null, { gameKey: "matrix", level: 10 });
  assert.equal(neutralLv10.hints, 0);
  const masterLv10 = computeHackAssist(master, { gameKey: "matrix", level: 10 });
  assert.ok(masterLv10.timeMult <= 1.25);
  assert.ok(masterLv10.extraAttempts <= 1);
  assert.ok(masterLv10.extraBuffer <= 1);
  assert.ok(masterLv10.hints <= 1);

  for (let s = 1; s <= 40; s++) {
    // 1. Math Lv 10: 11 complex expressions, manual input, 1 mistake, tight clock
    const pm = generateMathPuzzle({ level: 10, assist: computeHackAssist(null, { gameKey: "math", level: 10 }), seed: 1000 + s });
    assert.equal(pm.count, 11);
    assert.equal(pm.manualOnly, true);
    assert.equal(pm.maxMistakes, 1);
    assert.ok(pm.timeSec <= 56, `math lv10 timeSec too loose: ${pm.timeSec}`);
    for (const it of pm.items) {
      assert.ok(Number.isInteger(it.answer) && it.answer >= 0, `math lv10 non-negative integer answer expected: ${it.expr} = ${it.answer}`);
      assert.equal(it.choices.length, 4);
      assert.equal(new Set(it.choices).size, 4);
      assert.ok(it.choices.includes(it.answer));
    }

    // 2. Words Lv 10: 8 words + 6 scrap-code decoys across 3 cols, 1 mistake, tight clock
    const pw = generateWordsPuzzle({ level: 10, assist: computeHackAssist(null, { gameKey: "words", level: 10 }), seed: 2000 + s });
    assert.equal(pw.colCount, 3);
    assert.equal(pw.wordCount, 8);
    assert.equal(pw.decoyCount, 6);
    assert.equal(pw.maxMistakes, 1);
    assert.ok(pw.timeSec <= 48, `words lv10 timeSec too loose: ${pw.timeSec}`);
    for (const col of pw.columns) {
      assert.equal(col.length, 10);
      assert.equal(new Set(col.map(e => e.text)).size, col.length);
    }

    // 3. Wordle Lv 10: 20 similar-letter candidates + 7 off-by-1 decoys, 3 attempts, 40s clock
    const pwl = generateWordlePuzzle({ level: 10, assist: computeHackAssist(null, { gameKey: "wordle", level: 10 }), seed: 3000 + s });
    assert.equal(pwl.wordLen, 8);
    assert.ok(pwl.candidates.length >= 19);
    assert.ok(pwl.decoys.length >= 6);
    assert.equal(pwl.maxAttempts, 3);
    assert.ok(pwl.timeSec <= 44, `wordle lv10 timeSec too loose: ${pwl.timeSec}`);
    assert.ok(pwl.candidates.includes(pwl.target));

    // 4. Matrix Lv 10: 8x8, seqLen 7, exact buffer 9 (leadIn 2, 0 spare), no Row-0 shortcut, 100% solvable
    const pmx = generateMatrixPuzzle({ level: 10, assist: computeHackAssist(null, { gameKey: "matrix", level: 10 }), seed: 4000 + s });
    assert.equal(pmx.size, 8);
    assert.equal(pmx.targetSeq.length, 7);
    assert.equal(pmx.leadIn, 2);
    assert.equal(pmx.bufferSize, 9);
    assert.ok(pmx.timeSec <= 44, `matrix lv10 timeSec too loose: ${pmx.timeSec}`);
    let st = createMatrixState(pmx);
    for (const step of pmx.solutionPath) {
      const res = stepMatrixState(pmx, st, step.r, step.c);
      assert.equal(res.ok, true, `matrix lv10 seed ${s}: step rejected`);
      st = res.state;
      if (st.status === "won") break;
    }
    assert.equal(st.status, "won", `matrix lv10 seed ${s}: solutionPath failed to win`);

    // 5. Signal Lv 10: 8x8, all 8 cols editable, relays + decoy relays, move budget, 100% solvable
    const psig = generateSignalPuzzle({ level: 10, assist: computeHackAssist(null, { gameKey: "signal", level: 10 }), seed: 5000 + s });
    assert.equal(psig.cols, 8);
    assert.equal(psig.rows, 8);
    assert.equal(psig.editableCols.length, 8);
    assert.ok(psig.rotatableCells.length >= 5);
    assert.ok(psig.maxMoves > psig.minMoves && psig.maxMoves <= psig.minMoves + 8);
    assert.ok(psig.timeSec <= 42, `signal lv10 timeSec too loose: ${psig.timeSec}`);
    assert.equal(traceSignalFlow(psig).reachedExit, false, `signal lv10 seed ${s}: solved at start`);
    let solved = psig;
    for (let col = 0; col < psig.cols; col++) {
      const need = (psig.rows - (psig.colShifts[col] || 0)) % psig.rows;
      for (let k = 0; k < need; k++) solved = shiftSignalColumn(solved, col, 1);
    }
    for (const key of (solved.rotatableCells || [])) {
      const [rr, cc] = key.split(":").map(Number);
      let tries = 0;
      while (solved.grid[rr][cc] !== solved.solvedMasks[rr][cc] && tries < 4) {
        solved = rotateSignalCell(solved, rr, cc);
        tries++;
      }
    }
    assert.equal(traceSignalFlow(solved).reachedExit, true, `signal lv10 seed ${s}: failed to solve`);
  }
});
