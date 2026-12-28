// tests/veil-overlay.test.mjs
// Проверка профилей, ярусов, периферийных зон шёпота и триггеров ударной волны Завесы.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  VEIL_PROFILES, VEIL_WHISPERS, COGITATOR_GLITCHES,
  computeVeilFxTier, veilFxProfile, isBurstTriggerDelta, pickWhisperZone
} from "../module/apps/veil-fx-data.mjs";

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

  it("выбирает уникальные профили материи Богов и освящённое поле при отрицательной Завесе", () => {
    assert.equal(veilFxProfile(-2, "khorne").key, "sacred");
    assert.equal(veilFxProfile(4, "khorne").particleKind, "embers");
    assert.equal(veilFxProfile(4, "khorne").heartbeat, true);
    assert.equal(veilFxProfile(4, "nurgle").particleKind, "spores");
    assert.equal(veilFxProfile(4, "tzeentch").crackStyle, "prism");
    assert.equal(veilFxProfile(4, "slaanesh").crackStyle, "porcelain");
    assert.equal(veilFxProfile(4, "").key, "undivided");

    for (const key of ["undivided", "khorne", "nurgle", "tzeentch", "slaanesh"]) {
      assert.ok(VEIL_PROFILES[key], `Профиль ${key} существует`);
      assert.ok(VEIL_WHISPERS[key]?.length >= 8, `Шёпоты ${key} заполнены`);
      assert.ok(COGITATOR_GLITCHES[key]?.length >= 3, `Сбои Когитатора ${key} заполнены`);
    }
  });

  it("периферийные зоны шёпота всегда в безопасных границах и не перекрывают HUD", () => {
    for (let i = 0; i < 40; i++) {
      const z = pickWhisperZone(() => ((i * 37) % 100) / 100);
      assert.ok(z.x >= 10 && z.x <= 75, `x=${z.x} вне безопасной полосы`);
      assert.ok(z.y >= 13 && z.y <= 66, `y=${z.y} вне безопасной полосы`);
      // Никогда не залезает на верхне-левый док сцены
      assert.ok(!(z.x < 40 && z.y < 28), `x=${z.x}, y=${z.y} перекрывает док сцены`);
      assert.ok(z.align === "left" || z.align === "right");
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
