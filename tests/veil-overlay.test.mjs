// tests/veil-overlay.test.mjs
// Проверка шрифтов, шифра Энунции, профилей голосов, диалогов, скримеров и HUD-безопасных зон Завесы.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  VEIL_FONT_PATHS, VEIL_ASSET_PATHS, VEIL_PROFILES, VEIL_WHISPERS,
  VEIL_DIALOGUES, VEIL_PERSONAL_TEMPLATES, VEIL_SCRAWLS, VEIL_BREACH_IMPERATIVES,
  COGITATOR_GLITCHES, scrambleEnuncia,
  computeVeilFxTier, veilFxProfile, isBurstTriggerDelta, pickWhisperZone
} from "../module/apps/veil-fx-data.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("Хоррор-движок Завесы (голоса с шифром Энунции + скримеры 25-го кадра)", () => {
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

  it("подключает все 5 локальных кириллических шрифтов Богов и проверяет ассеты", () => {
    for (const rel of VEIL_FONT_PATHS) {
      const full = path.join(ROOT, rel);
      assert.ok(fs.existsSync(full), `Отсутствует локальный шрифт Завесы: ${rel}`);
      assert.ok(fs.statSync(full).size > 5000, `Повреждённый шрифт: ${rel}`);
    }
    for (const rel of VEIL_ASSET_PATHS) {
      const full = path.join(ROOT, rel);
      assert.ok(fs.existsSync(full), `Отсутствует ассет Завесы: ${rel}`);
    }

    assert.equal(veilFxProfile(-2, "khorne").key, "sacred");
    assert.equal(veilFxProfile(4, "khorne").voiceStyle, "burned");
    assert.equal(veilFxProfile(4, "nurgle").voiceStyle, "rot");
    assert.equal(veilFxProfile(4, "tzeentch").voiceStyle, "glitch");
    assert.equal(veilFxProfile(4, "slaanesh").voiceStyle, "script");
    assert.equal(veilFxProfile(4, "").voiceStyle, "scrawl");

    for (const key of ["undivided", "khorne", "nurgle", "tzeentch", "slaanesh"]) {
      const prof = VEIL_PROFILES[key];
      assert.ok(prof.cipherGlyphs.length >= 8, `шифр Энунции для ${key}`);
      assert.ok(prof.screamers.length >= 2 && prof.breachScreamer, `скримеры для ${key}`);
      assert.ok(VEIL_WHISPERS[key]?.length >= 25, `шёпоты для ${key} (>= 25)`);
      assert.ok(VEIL_DIALOGUES[key]?.length >= 6, `диалоги голосов для ${key} (>= 6)`);
      assert.ok(VEIL_PERSONAL_TEMPLATES[key]?.length >= 7, `личные обращения для ${key} (>= 7)`);
      assert.ok(VEIL_SCRAWLS[key]?.length >= 4, `царапины безумия для ${key} (>= 4)`);
      assert.ok(VEIL_BREACH_IMPERATIVES[key]?.length >= 7, `императивы прорыва для ${key} (>= 7)`);
      assert.ok(COGITATOR_GLITCHES[key]?.length >= 5, `сбои Когитатора для ${key} (>= 5)`);
    }
  });

  it("шифр Энунции корректно скремблирует буквы, сохраняя пробелы и пунктуацию", () => {
    const src = "…не оборачивайся, Маркор…";
    const glyphs = VEIL_PROFILES.undivided.cipherGlyphs;
    const locked = scrambleEnuncia(src, glyphs, 0, () => 0.25);
    assert.equal([...locked].length, [...src].length);
    assert.notEqual(locked, src);
    assert.ok(locked.startsWith("…") && locked.endsWith("…"));
    assert.ok(locked.includes(" ") && locked.includes(","));
    assert.equal(scrambleEnuncia(src, glyphs, 1), src);
  });

  it("периферийные зоны голосов (левая и правая) не перекрывают док сцены и HUD", () => {
    for (let i = 0; i < 40; i++) {
      const rng = () => ((i * 37) % 100) / 100;
      for (const side of ["", "left", "right"]) {
        const z = pickWhisperZone(rng, side);
        assert.ok(z.x >= 9 && z.x <= 76, `x=${z.x} вне безопасной полосы`);
        assert.ok(z.y >= 14 && z.y <= 66, `y=${z.y} вне безопасной полосы`);
        assert.ok(!(z.x < 40 && z.y < 28), `x=${z.x}, y=${z.y} перекрывает док сцены`);
        if (side) assert.equal(z.side, side);
      }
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
