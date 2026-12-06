import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { SCREEN_MODES, WARP_TABS, evaluateTerminalState, applyScreenMode, resolveHitScan } from "../module/ui/cogitator-terminal.mjs";

test("SCREEN_MODES defines phosphor, amber, and contrast modes", () => {
  assert.deepEqual(SCREEN_MODES.map(m => m.key), ["phosphor", "amber", "contrast"]);
  assert.equal(applyScreenMode("amber"), "amber");
  assert.equal(applyScreenMode("invalid-mode"), "phosphor");
});

test("evaluateTerminalState computes integrity, warpDrift, XP, and subjectId", () => {
  const healthy = evaluateTerminalState({
    id: "ab12cd99",
    type: "character",
    system: {
      wounds: { value: 14, max: 16, critical: 0 },
      fatigue: { value: 0, max: 6 },
      corruption: { value: 5 },
      insanity: { value: 10 },
      experience: { current: 500, spent: 1500, total: 2000 }
    }
  });
  assert.equal(healthy.subjectId, "SUBJ-AB12CD");
  assert.equal(healthy.integrity, "nominal");
  assert.equal(healthy.warpDrift, "none");
  assert.deepEqual(healthy.xp, { current: 500, spent: 1500, total: 2000 });

  const warned = evaluateTerminalState({
    id: "ff0011",
    type: "character",
    system: {
      wounds: { value: 8, max: 16, critical: 0 },
      corruption: { value: 22 },
      insanity: { value: 0 }
    }
  });
  assert.equal(warned.integrity, "warning");
  assert.equal(warned.warpDrift, "low");

  const crit = evaluateTerminalState({
    id: "dead01",
    type: "character",
    system: {
      wounds: { value: 2, max: 16, critical: 3 },
      corruption: { value: 75 },
      insanity: { value: 12 }
    }
  });
  assert.equal(crit.integrity, "critical");
  assert.equal(crit.integrityLabel, "CRITICAL INTEGRITY");
  assert.equal(crit.warpDrift, "critical");
  assert.equal(WARP_TABS.has("psy"), true);

  const itemState = evaluateTerminalState({ id: "9a8b7c6d", documentName: "Item", type: "weapon", system: {} });
  assert.equal(itemState.subjectId, "ITEM-9A8B7C");
  assert.equal(itemState.integrity, "nominal");
  assert.equal(itemState.xp, null);
});

test("resolveHitScan maps core races and origins to existing scan assets", () => {
  const cases = [
    [{ system: { race: "human" } }, "human"],
    [{ system: { race: "astartes" } }, "astartes"],
    [{ system: { race: "custodes" } }, "custodes"],
    [{ system: { race: "ogryn" } }, "ogryn"],
    [{ system: { race: "squat" } }, "squat"],
    [{ system: { race: "azuriane" } }, "azuriane"],
    [{ system: { race: "halfEldar" } }, "halfEldar"],
    [{ system: { race: "human", isTechpriest: true } }, "mechanicus"],
    [{ system: { race: "human", archetype: "Техножрец Эксплоратор" } }, "mechanicus"],
    [{ system: { race: "human", archetype: "Сестра Битвы" } }, "sororitas"],
    [{ system: { race: "human", isPsyker: true } }, "psyker"],
    [{ system: { race: "human", subrace: "navigator" } }, "sub-navigator"]
  ];

  const seenKeys = new Set();
  for (const [actor, expectedKey] of cases) {
    const scan = resolveHitScan(actor);
    assert.equal(scan.key, expectedKey);
    assert.ok(scan.code.length > 0);
    assert.ok(scan.label.length > 0);
    const relPath = scan.src.replace(/^systems\/warhammer-dbc\//, "");
    assert.equal(existsSync(resolve(process.cwd(), relPath)), true, `Missing scan asset: ${relPath}`);
    seenKeys.add(scan.key);
  }
  assert.equal(seenKeys.size, 11);
});
