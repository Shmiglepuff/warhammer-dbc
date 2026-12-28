// tests/veil-overlay.test.mjs
// Проверка профилей, живописных WebP-ассетов, периферийных зон и триггеров ударной волны Завесы.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  VEIL_ASSET_PATHS, VEIL_PROFILES, VEIL_WHISPERS, COGITATOR_GLITCHES,
  computeVeilFxTier, veilFxProfile, isBurstTriggerDelta,
  pickWhisperZone, pickApparitionZone
} from "../module/apps/veil-fx-data.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("Атмосферный движок Завесы (veil-fx-data)", () => {
  it("корректно классифицирует все 6 ярусов Завесы (от Освящённой -3 до Инфернальной +5)", () => {
    assert.equal(computeVeilFxTier(-4), "sacred");
    assert.equal(computeVeilFxTier(-3), "sacred");
    assert.equal(computeVeilFxTier(-1), "dense");
    assert.equal(computeVeilFxTier(0), "stable");
    assert.equal(computeVeilFxTier(1), "thin");
    assert.equal(computeVeilFxTier(2), "thin");
    assert.equal(computeVeilFxTier(3), "torn");
    assert.equal(computeVeilFxTier(4), "torn");
    assert.equal(computeVeilFxTier(5), "infernal");
    assert.equal(computeVeilFxTier(8), "infernal");
  });

  it("выбирает уникальные профили материи Богов и проверяет наличие всех живописных WebP-полотен", () => {
    assert.equal(veilFxProfile(-2, "khorne").key, "sacred");
    assert.equal(veilFxProfile(4, "khorne").particleKind, "embers");
    assert.equal(veilFxProfile(4, "khorne").heartbeat, true);
    assert.equal(veilFxProfile(4, "nurgle").particleKind, "spores");
    assert.equal(veilFxProfile(4, "tzeentch").riftArt, "assets/veil/rift-tzeentch.webp");
    assert.equal(veilFxProfile(4, "slaanesh").riftArt, "assets/veil/rift-slaanesh.webp");
    assert.equal(veilFxProfile(4, "").key, "undivided");

    for (const rel of VEIL_ASSET_PATHS) {
      const full = path.join(ROOT, rel);
      assert.ok(fs.existsSync(full), `Отсутствует живописный слой Завесы: ${rel}`);
      assert.ok(fs.statSync(full).size > 8000, `Слишком маленький файл слоя: ${rel}`);
    }

    for (const key of ["undivided", "khorne", "nurgle", "tzeentch", "slaanesh"]) {
      const prof = VEIL_PROFILES[key];
      assert.ok(prof?.riftArt && fs.existsSync(path.join(ROOT, prof.riftArt)), `riftArt для ${key}`);
      assert.ok(prof.apparitions?.length >= 2, `apparitions для ${key} (>= 2)`);
      assert.ok(prof.breachApparition && fs.existsSync(path.join(ROOT, prof.breachApparition)), `breachApparition для ${key}`);
      assert.ok(prof.boardTorn && prof.boardInfernal && prof.fogFilter, `цветокор и туман для ${key}`);
      assert.ok(VEIL_WHISPERS[key]?.length >= 8, `Шёпоты ${key} заполнены`);
      assert.ok(COGITATOR_GLITCHES[key]?.length >= 3, `Сбои Когитатора ${key} заполнены`);
    }
  });

  it("периферийные зоны шёпота и призраков не перекрывают док сцены и HUD", () => {
    for (let i = 0; i < 40; i++) {
      const z = pickWhisperZone(() => ((i * 37) % 100) / 100);
      assert.ok(z.x >= 10 && z.x <= 75, `whisper x=${z.x} вне безопасной полосы`);
      assert.ok(z.y >= 13 && z.y <= 66, `whisper y=${z.y} вне безопасной полосы`);
      assert.ok(!(z.x < 40 && z.y < 28), `whisper x=${z.x}, y=${z.y} перекрывает док сцены`);
      assert.ok(z.align === "left" || z.align === "right");

      const a = pickApparitionZone(() => ((i * 29) % 100) / 100);
      assert.ok(!(a.x < 42 && a.y < 32), `apparition x=${a.x}, y=${a.y} перекрывает док сцены`);
      assert.ok(a.y <= 70, `apparition y=${a.y} залезает на нижний HUD`);
    }
  });

  it("ударная волна срабатывает только при опасном росте Истончения вверх", () => {
    assert.equal(isBurstTriggerDelta(0, 1), false);
    assert.equal(isBurstTriggerDelta(2, 3), true);
    assert.equal(isBurstTriggerDelta(3, 4), true);
    assert.equal(isBurstTriggerDelta(4, 5), true);
    assert.equal(isBurstTriggerDelta(5, 3), false);
    assert.equal(isBurstTriggerDelta(4, 4), false);
  });
});
