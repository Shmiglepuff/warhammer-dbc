// tests/tools-smoke.test.mjs
// Self-check smoke tests ensuring all developer CLI tools in tools/ stay healthy
// across core refactors (zero broken imports, valid browser payloads, accurate engines).

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { auditActionBindings, auditAssets, auditI18n, readImageDimensions } from "../tools/link-audit.mjs";
import { syncIncremental, computeDeps } from "../tools/dbc-map.mjs";
import { runStaticUiAudit } from "../tools/ui-audit.mjs";
import { buildBrowserAuditScript } from "../tools/ui-audit-browser.mjs";
import { PRESETS, simulateDuel, simulateSquadVsBoss } from "../tools/balance-sim.mjs";

test("link-audit: DOM action bindings, assets, and i18n checks run cleanly with 0 hard errors", () => {
  const actions = auditActionBindings();
  assert.ok(actions.checkedActions >= 100, `expected >=100 actions, got ${actions.checkedActions}`);
  assert.equal(actions.orphanedCount, 0, `orphaned DOM actions: ${JSON.stringify(actions.orphaned)}`);

  const assets = auditAssets();
  assert.ok(assets.referencedAssets >= 500, `expected >=500 assets, got ${assets.referencedAssets}`);
  assert.equal(assets.missingCount, 0, `missing assets: ${JSON.stringify(assets.missing)}`);
  assert.equal(assets.corruptCount, 0, `corrupt assets: ${JSON.stringify(assets.corrupt)}`);

  const i18n = auditI18n();
  assert.equal(i18n.missingUsedKeysCount, 0, `missing WHDBC.* keys: ${JSON.stringify(i18n.missingUsedKeys)}`);
  assert.equal(i18n.missingInRuCount, 0);
});

test("dbc-map: incremental SQLite sync and reverse dependency blast-radius work", () => {
  const st = syncIncremental();
  assert.ok(st.files >= 1000, `expected >=1000 indexed files, got ${st.files}`);
  const dep = computeDeps("module/constants/necrons/chargen.mjs", 3, { autoSync: false });
  assert.equal(dep.target, "module/constants/necrons/chargen.mjs");
  assert.ok(dep.directReverse.length >= 5);
  assert.ok(dep.affectedTests.includes("tests/necrons.test.mjs"));
});

test("ui-audit: static WCAG contrast & overflow traps are 0 and browser payload parses cleanly", () => {
  const rep = runStaticUiAudit();
  assert.ok(rep.cssFilesScanned >= 100);
  assert.equal(rep.lowContrastCount, 0, `low contrast CSS rules: ${JSON.stringify(rep.lowContrastSample)}`);
  assert.equal(rep.fixedWidthTrapsCount, 0);

  const browserJs = buildBrowserAuditScript({ checkThemes: ["default", "necron"] });
  assert.doesNotThrow(() => new Function(browserJs));
});

test("balance-sim: Monte Carlo duel and squad-vs-boss engines return valid distributions", () => {
  const duel = simulateDuel(PRESETS["necron-envoy"], PRESETS["rt-aristocrat"], 400);
  assert.equal(duel.trials, 400);
  assert.ok(duel.winRateA + duel.winRateB + duel.drawRate >= 99.5 && duel.winRateA + duel.winRateB + duel.drawRate <= 100.5);
  assert.ok(duel.winRateA > duel.winRateB, "Necron Emissary should beat baseline RT Aristocrat in 1v1");

  const squad = simulateSquadVsBoss(
    [PRESETS["rt-aristocrat"], PRESETS["rt-tempestus"], PRESETS["necron-envoy"]],
    PRESETS["terminator-lord"],
    300
  );
  assert.equal(squad.partySize, 3);
  assert.ok(squad.avgRounds > 0);
});

test("readImageDimensions parses real repo PNG/WEBP assets without external dependencies", () => {
  const sample = path.resolve("assets/sector/maps/silence-reach/silence-reach-scene.webp");
  if (fs.existsSync(sample)) {
    const info = readImageDimensions(sample);
    assert.ok(info && info.width >= 512 && info.height >= 256, `unexpected dims: ${JSON.stringify(info)}`);
  }
});
