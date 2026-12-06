import test from "node:test";
import assert from "node:assert/strict";
import {
  COGITATOR_CUES,
  CUE_LEVEL_TRIM,
  MOTION_MODES,
  effectiveCueGain,
  applyMotionMode,
  resolveCogitatorClickCue,
  play,
  playCue,
  _resetAudioStateForTests
} from "../module/ui/cogitator-audio.mjs";
import { SFX_NAMES, SFX_LEVEL_TRIM } from "../module/ui/sfx.mjs";
import {
  SAFE_LOOKAHEAD_SEC,
  MIN_ATTACK_SEC,
  MIN_BURST_DUR_SEC,
  computeRms,
  createDeterministicNoiseData,
  createDeterministicIrData,
  getDeterministicNoiseOffset,
  isAudioContextReady
} from "../module/ui/audio-dsp.mjs";

const REQUIRED_CUES = [
  "channel-switch",
  "step-select",
  "step-confirm",
  "map-ping",
  "map-select",
  "craft-slot",
  "craft-run",
  "craft-complete",
  "roll-dispatch",
  "chat-card",
  "alert-warn",
  "alert-critical"
];

function mockSettings(values) {
  const map = new Map(Object.entries(values));
  return {
    settings: {
      settings: map,
      get(ns, key) {
        const full = `${ns}.${key}`;
        if (!map.has(full)) throw new Error(`Unknown setting ${full}`);
        return map.get(full);
      }
    }
  };
}

test("COGITATOR_CUES registers all 12 semantic cues with anti-spam cooldowns", () => {
  for (const cue of REQUIRED_CUES) {
    const meta = COGITATOR_CUES[cue];
    assert.ok(meta, `Missing cue: ${cue}`);
    assert.ok(["ui", "mapCraft", "alertChat"].includes(meta.bus));
    assert.ok(meta.cooldown >= 60, `Cooldown too short for ${cue}: ${meta.cooldown}`);
    assert.ok(meta.dur > 0 && meta.dur <= 0.6);
  }
});

test("effectiveCueGain respects enabled flag, 0% volume, bus sliders, and core.globalInterfaceVolume", () => {
  const prevGame = globalThis.game;
  try {
    globalThis.game = mockSettings({
      "warhammer-dbc.cogAudioEnabled": true,
      "warhammer-dbc.cogAudioMaster": 100,
      "warhammer-dbc.cogAudioVolUi": 100,
      "warhammer-dbc.cogAudioVolMapCraft": 50,
      "warhammer-dbc.cogAudioVolAlertChat": 0,
      "core.globalInterfaceVolume": 0.5
    });
    const uiGain = effectiveCueGain("ui", 1);
    const mapGain = effectiveCueGain("mapCraft", 1);
    const alertGain = effectiveCueGain("alertChat", 1);
    assert.ok(uiGain > 0 && uiGain <= 0.25);
    assert.ok(Math.abs(mapGain - uiGain * 0.5) < 1e-6);
    assert.equal(alertGain, 0);

    globalThis.game = mockSettings({
      "warhammer-dbc.cogAudioEnabled": false,
      "warhammer-dbc.cogAudioMaster": 100,
      "warhammer-dbc.cogAudioVolUi": 100,
      "core.globalInterfaceVolume": 1
    });
    assert.equal(effectiveCueGain("ui", 1), 0);

    globalThis.game = mockSettings({
      "warhammer-dbc.cogAudioEnabled": true,
      "warhammer-dbc.cogAudioMaster": 0,
      "warhammer-dbc.cogAudioVolUi": 100,
      "core.globalInterfaceVolume": 1
    });
    assert.equal(effectiveCueGain("ui", 1), 0);
  } finally {
    globalThis.game = prevGame;
  }
});

test("applyMotionMode validates modes and falls back safely", () => {
  assert.deepEqual(Object.keys(MOTION_MODES), ["full", "subtle", "off"]);
  assert.equal(applyMotionMode("full"), "full");
  assert.equal(applyMotionMode("subtle"), "subtle");
  assert.equal(applyMotionMode("off"), "off");
  assert.equal(applyMotionMode("unknown-mode"), "full");
});

test("play and playCue fail cleanly in headless Node without AudioContext and reject unknown cues", () => {
  _resetAudioStateForTests();
  assert.equal(play("non-existent-cue"), false);
  assert.equal(playCue("channel-switch"), false);
});

test("loudness normalization tables cover every cue in cogitator-audio.mjs and every themed sound in sfx.mjs", () => {
  for (const cue of REQUIRED_CUES) {
    const trim = CUE_LEVEL_TRIM[cue];
    assert.ok(typeof trim === "number" && trim > 0 && trim <= 4, `Invalid CUE_LEVEL_TRIM for ${cue}: ${trim}`);
  }
  for (const name of SFX_NAMES) {
    if (name === "unpause") continue;
    const trim = SFX_LEVEL_TRIM[name];
    assert.ok(typeof trim === "number" && trim > 0 && trim <= 3, `Invalid SFX_LEVEL_TRIM for ${name}: ${trim}`);
  }
});

test("deterministic DSP noise and IR have uniform RMS across 44.1kHz, 48kHz, and 96kHz sample rates", () => {
  assert.ok(SAFE_LOOKAHEAD_SEC >= 0.01);
  assert.ok(MIN_ATTACK_SEC >= 0.003);
  assert.ok(MIN_BURST_DUR_SEC >= 0.012);

  for (const kind of ["white", "pink", "brown", "cogitator"]) {
    const r44 = computeRms(createDeterministicNoiseData(kind, 1.0, 44100, 0x12345));
    const r48 = computeRms(createDeterministicNoiseData(kind, 1.0, 48000, 0x12345));
    const r96 = computeRms(createDeterministicNoiseData(kind, 1.0, 96000, 0x12345));
    assert.ok(Math.abs(r44 - 0.26) < 0.01, `${kind} @44.1kHz RMS drift: ${r44}`);
    assert.ok(Math.abs(r48 - 0.26) < 0.01, `${kind} @48kHz RMS drift: ${r48}`);
    assert.ok(Math.abs(r96 - 0.26) < 0.01, `${kind} @96kHz RMS drift: ${r96}`);
    // Identical across repeated calls (deterministic PRNG)
    const a = createDeterministicNoiseData(kind, 0.25, 48000, 0x9999);
    const b = createDeterministicNoiseData(kind, 0.25, 48000, 0x9999);
    assert.deepEqual(a, b);
  }

  // Deterministic IR L2 energy matches across sample rates
  const l2 = ch => Math.sqrt(ch.reduce((s, x) => s + x * x, 0));
  const ir44 = createDeterministicIrData({ dur: 0.34, sampleRate: 44100, seed: 777 });
  const ir48 = createDeterministicIrData({ dur: 0.34, sampleRate: 48000, seed: 777 });
  const ir96 = createDeterministicIrData({ dur: 0.34, sampleRate: 96000, seed: 777 });
  assert.ok(Math.abs(l2(ir44[0]) - l2(ir48[0])) < 0.02);
  assert.ok(Math.abs(l2(ir96[0]) - l2(ir48[0])) < 0.02);

  // Deterministic cyclic noise offsets stay within buffer bounds
  for (let i = 0; i < 16; i++) {
    const off = getDeterministicNoiseOffset(1.5, 0.02, i);
    assert.ok(off >= 0 && off <= 1.44);
  }
});

test("isAudioContextReady unlocks suspended context silently and prevents burst clicks", () => {
  let resumed = false;
  const suspendedCtx = { state: "suspended", resume() { resumed = true; return Promise.resolve(); } };
  assert.equal(isAudioContextReady(suspendedCtx), false);
  assert.equal(resumed, true);
  assert.equal(isAudioContextReady({ state: "running" }), true);
  assert.equal(isAudioContextReady(null), false);
});

test("resolveCogitatorClickCue identifies cogitator controls so themes.mjs never double-fires", () => {
  const mockEl = (selectors) => ({
    closest(sel) {
      return selectors.some(s => sel.includes(s)) ? {} : null;
    }
  });
  assert.equal(resolveCogitatorClickCue(mockEl([".sheet-tabs .item"])), "channel-switch");
  assert.equal(resolveCogitatorClickCue(mockEl([".char-roll"])), "roll-dispatch");
  assert.equal(resolveCogitatorClickCue(mockEl(["[data-no-click-sfx]", ".sheet-tabs .item"])), null);
  assert.equal(resolveCogitatorClickCue(mockEl([".ordinary-btn"])), null);
  assert.equal(resolveCogitatorClickCue(null), null);
});
