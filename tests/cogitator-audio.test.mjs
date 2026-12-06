import test from "node:test";
import assert from "node:assert/strict";
import {
  COGITATOR_CUES,
  CUE_LEVEL_TRIM,
  MOTION_MODES,
  effectiveCueGain,
  applyMotionMode,
  play,
  playCue,
  _resetAudioStateForTests
} from "../module/ui/cogitator-audio.mjs";
import { SFX_NAMES, SFX_LEVEL_TRIM } from "../module/ui/sfx.mjs";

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
