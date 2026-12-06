// tests/system-settings.test.mjs
// Регрессионные тесты пульта настроек Warhammer DBC:
// схема 35 ключей, соответствие реальным game.settings.register в коде,
// поиск, пресеты, роли ГМ/игрок, рендер всех разделов и защита от XSS.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  SETTINGS_SECTIONS,
  SETTINGS_PRESETS,
  SETTING_ITEMS,
  SETTING_MAP,
  coerceSettingValue,
  isSettingModified,
  filterSettings,
  computeSettingsStats,
  isPresetActive
} from "../module/apps/settings/schema.mjs";
import { renderSettingsHubHTML } from "../module/apps/settings/render.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

function collectRegisteredSettingKeys() {
  const keys = new Set();
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile() && ent.name.endsWith(".mjs")) {
        const src = fs.readFileSync(full, "utf8");
        for (const m of src.matchAll(/(?:game\.)?settings\.register\([^,]+,\s*["'`]([^"'`]+)["'`]/g)) {
          keys.add(m[1]);
        }
        for (const m of src.matchAll(/\breg\(\s*["'`]([^"'`]+)["'`]/g)) {
          keys.add(m[1]);
        }
        for (const m of src.matchAll(/const\s+SETTING\s*=\s*["'`]([^"'`]+)["'`]/g)) {
          keys.add(m[1]);
        }
        for (const m of src.matchAll(/\bkey:\s*["'`](enable[A-Za-z0-9]+|autoAbsorbAblative)["'`]/g)) {
          keys.add(m[1]);
        }
      }
    }
  };
  walk(path.join(ROOT, "module"));
  return keys;
}

function defaultValues() {
  return Object.fromEntries(SETTING_ITEMS.map(i => [i.key, i.default]));
}

test("every setting key in SETTING_ITEMS is uniquely defined and registered in system code", () => {
  const registered = collectRegisteredSettingKeys();
  assert.ok(SETTING_ITEMS.length >= 34, `Expected >= 34 settings, got ${SETTING_ITEMS.length}`);
  assert.equal(Object.keys(SETTING_MAP).length, SETTING_ITEMS.length, "Duplicate keys detected in SETTING_ITEMS");

  const sectionIds = new Set(SETTINGS_SECTIONS.map(s => s.id));
  for (const item of SETTING_ITEMS) {
    assert.ok(sectionIds.has(item.section), `Setting ${item.key} references unknown section ${item.section}`);
    assert.ok(registered.has(item.key), `Setting ${item.key} is not registered via game.settings.register in module/`);
  }
});

test("all SETTINGS_PRESETS reference valid keys and isPresetActive tracks active presets", () => {
  const vals = defaultValues();
  for (const [group, list] of Object.entries(SETTINGS_PRESETS)) {
    assert.ok(list.length >= 2, `Preset group ${group} should have >= 2 presets`);
    for (const pr of list) {
      for (const key of Object.keys(pr.values)) {
        assert.ok(SETTING_MAP[key], `Preset ${pr.id} references unknown setting key ${key}`);
      }
    }
  }

  assert.equal(isPresetActive(SETTINGS_PRESETS.interface[1], vals), true, "Default interface matches Balanced preset");
  assert.equal(isPresetActive(SETTINGS_PRESETS.toad[0], vals), true, "Default rules match Core Toad preset");

  const toadHard = { ...vals, ...SETTINGS_PRESETS.toad[2].values };
  assert.equal(isPresetActive(SETTINGS_PRESETS.toad[2], toadHard), true);
  assert.equal(isPresetActive(SETTINGS_PRESETS.toad[0], toadHard), false);
});

test("filterSettings and computeSettingsStats handle search, modified count, and GM locking", () => {
  const vals = { ...defaultValues(), uiTheme: "night", toadPhenTables: true, cogAudioMaster: 75 };
  const stats = computeSettingsStats(vals);
  assert.equal(stats.totalModified, 3);
  assert.equal(stats.clientModified, 2);
  assert.equal(stats.worldModified, 1);
  assert.equal(stats.bySection.appearance.modified, 1);
  assert.equal(stats.bySection.audio.modified, 1);
  assert.equal(stats.bySection.rules.modified, 1);

  const toadHits = filterSettings(vals, { query: "жаба", isGM: false });
  assert.equal(toadHits.length, 5, "Search 'жаба' should match all 5 Toad settings");
  assert.ok(toadHits.every(h => h.locked), "World settings must be marked locked for non-GM player");

  const modHits = filterSettings(vals, { onlyModified: true, isGM: true });
  assert.equal(modHits.length, 3);
  assert.equal(isSettingModified(SETTING_MAP.cogAudioMaster, "75"), true);
  assert.equal(coerceSettingValue(SETTING_MAP.toadFailPhen, "3"), 3);
});

test("renderSettingsHubHTML renders all 6 sections, search results, reload footer, and escapes XSS", () => {
  const vals = defaultValues();
  const stats = computeSettingsStats(vals);
  const themes = {
    imperium: { label: "Империум", desc: "Тест", swatches: ["#000", "#111", "#222"] },
    chaos: { label: "Скверна", desc: "Тест", swatches: ["#000", "#111", "#222"] },
    night: { label: "Нострамо", desc: "Тест", swatches: ["#000", "#111", "#222"] }
  };
  const accents = { khorne: ["Кхорн", "#e2412f"], nurgle: ["Нургл", "#9bc04a"] };

  for (const sec of SETTINGS_SECTIONS) {
    const html = renderSettingsHubHTML({
      activeSection: sec.id,
      values: vals,
      stats,
      isGM: true,
      themes,
      accents,
      seeders: [{ id: "arsenal", files: ["weapons.mjs"], done: true }]
    });
    assert.ok(html.includes(sec.title), `Missing title for section ${sec.id}`);
    assert.ok(html.includes('role="switch"') || sec.id === "appearance", `Missing switches in ${sec.id}`);
  }

  const playerCombat = renderSettingsHubHTML({
    activeSection: "combat",
    values: vals,
    stats,
    isGM: false,
    themes,
    accents
  });
  assert.ok(playerCombat.includes("whs-gm-banner"), "Player view on world tab must show GM read-only banner");

  const xssPayload = `<img src=x onerror="alert(1)">`;
  const xssHtml = renderSettingsHubHTML({
    activeSection: "appearance",
    values: vals,
    stats,
    searchQuery: xssPayload,
    filteredItems: [],
    needsReload: true,
    lastSavedText: xssPayload,
    themes,
    accents
  });
  assert.ok(!xssHtml.includes("<img src=x"), "Raw XSS payload leaked into settings HTML");
  assert.ok(xssHtml.includes('data-act="reload-world"'), "Reload button should render when needsReload is true");
});
