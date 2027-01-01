import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  SCREEN_MODES,
  CORE_SCREEN_MODES,
  COLOR_SCREEN_MODES,
  WARP_TABS,
  evaluateTerminalState,
  applyScreenMode,
  resolveHitScan
} from "../module/ui/cogitator-terminal.mjs";
import { SETTING_MAP, filterSettings } from "../module/apps/settings/schema.mjs";
import { renderAppearanceSection } from "../module/apps/settings/render-sections.mjs";

test("SCREEN_MODES defines 3 core modes and 10 opt-in color highlight palettes for Imperium Cogitator", () => {
  const expectedColors = ["pink", "violet", "blue", "cyan", "magenta", "indigo", "teal", "orange", "crimson", "darkgreen"];
  assert.deepEqual(
    SCREEN_MODES.map(m => m.key),
    ["phosphor", "amber", "contrast", ...expectedColors]
  );
  assert.deepEqual(CORE_SCREEN_MODES.map(m => m.key), ["phosphor", "amber", "contrast"]);
  assert.deepEqual(COLOR_SCREEN_MODES.map(m => m.key), expectedColors);

  // Default remains phosphor (opt-in only, never forced automatically)
  assert.equal(SETTING_MAP.uiScreenMode.default, "phosphor");

  for (const mode of SCREEN_MODES) {
    assert.equal(applyScreenMode(mode.key), mode.key);
    assert.ok(mode.title && mode.desc && mode.bg && mode.border && mode.fg, `Incomplete metadata for ${mode.key}`);
  }
  assert.equal(applyScreenMode("invalid-mode"), "phosphor");
});

test("extended color highlight schemes and Cogitator palette bar are wired in Settings UI, CSS layers, and select popups", () => {
  const colorKeys = ["pink", "violet", "blue", "cyan", "magenta", "indigo", "teal", "orange", "crimson", "darkgreen"];
  const themes = {
    imperium: { label: "Империум", desc: "Тест", swatches: ["#000", "#111", "#222"] },
    chaos: { label: "Скверна", desc: "Тест", swatches: ["#000", "#111", "#222"] },
    night: { label: "Нострамо", desc: "Тест", swatches: ["#000", "#111", "#222"] }
  };
  const accents = { khorne: ["Кхорн", "#e2412f"] };

  const html = renderAppearanceSection(
    { uiTheme: "imperium", uiAccent: "khorne", uiScreenMode: "pink", uiTextSize: "1" },
    { themes, accents }
  );
  assert.ok(html.includes('class="whs-screen-grid is-color"'), "Missing separate opt-in color highlight grid");
  assert.ok(html.includes('data-act="pick-cogitator-color"'), "Missing Cogitator palette quick bar");
  assert.ok(html.includes("--wtm-imp-acc:#ff6eb8"), "Imperium theme card should reflect active pink Cogitator palette");
  for (const key of ["phosphor", "amber", "contrast", ...colorKeys]) {
    assert.ok(html.includes(`data-setting-choice="uiScreenMode" data-value="${key}"`), `Missing card for ${key}`);
    assert.ok(html.includes(`data-act="pick-cogitator-color" data-value="${key}"`), `Missing Cogitator pill for ${key}`);
  }
  assert.ok(
    html.includes('data-setting-choice="uiScreenMode" data-value="pink"\n      aria-pressed="true"') ||
    (html.includes('data-value="pink"') && html.includes('aria-pressed="true"')),
    "Active color mode card should carry aria-pressed=true"
  );

  // Search keywords find uiScreenMode by Russian color names including pink/blue/violet/teal/magenta/indigo/orange
  for (const kw of ["розовый", "синий", "фиолетовый", "бирюзовый", "фуксия", "индиго", "оранжевый", "красный", "палитра", "подсветка"]) {
    const hits = filterSettings({ uiScreenMode: "phosphor" }, { query: kw, isGM: false });
    assert.ok(hits.some(h => h.key === "uiScreenMode"), `Search '${kw}' should surface uiScreenMode`);
  }

  // CSS layers and native select popup theme define every color mode
  const cssFiles = [
    "styles/themes/themes.css",
    "styles/themes/rogue-trader.css",
    "styles/themes/cogitator-hardware.css",
    "styles/cog/cog-reliquary-tokens.css",
    "styles/cog/cog-hud.css",
    "styles/cog/cog-ship-hud.css",
    "styles/cog/cog-ship-reliquary.css"
  ];
  for (const rel of cssFiles) {
    const src = readFileSync(resolve(process.cwd(), rel), "utf8");
    for (const key of colorKeys) {
      assert.ok(src.includes(`wh-mode-${key}`), `Missing .wh-mode-${key} rule in ${rel}`);
    }
  }
  const selectSkinSrc = readFileSync(resolve(process.cwd(), "module/ui/select-skin-theme.mjs"), "utf8");
  for (const key of colorKeys) {
    assert.ok(selectSkinSrc.includes(`${key}:`), `Missing popup palette for ${key} in select-skin-theme.mjs`);
  }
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

test("Cogitator hack reset button is wired in Console, Manager, and Edit-Access tab with live session sync", async () => {
  const prevGame = globalThis.game;
  const prevFoundry = globalThis.foundry;
  let updatedPatch = null;
  const fakeJournal = {
    id: "cogTest1",
    name: "Когитатор: Тест",
    update: async (patch) => { updatedPatch = patch; }
  };

  try {
    if (!globalThis.foundry) {
      globalThis.foundry = {
        applications: {
          api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (Base) => class extends Base {}, DialogV2: class {} },
          sheets: { ActorSheetV2: class {}, ItemSheetV2: class {} },
          ux: { TextEditor: { implementation: {} } }
        },
        utils: { mergeObject: (a, b) => ({ ...a, ...b }), deepClone: (x) => structuredClone(x) }
      };
    }
    const { resetCogitatorHacks, syncSessionHackedPages } = await import("../module/apps/cogitator/console.mjs");

    // Non-GM cannot reset hacks
    globalThis.game = { user: { id: "p1", isGM: false } };
    assert.equal(await resetCogitatorHacks(fakeJournal), false);
    assert.equal(updatedPatch, null);

    // GM resets hackedPages cleanly
    globalThis.game = { user: { id: "gm1", isGM: true } };
    assert.equal(await resetCogitatorHacks(fakeJournal), true);
    assert.deepEqual(updatedPatch, { "flags.warhammer-dbc.cogitator.hackedPages": [] });
    assert.equal(syncSessionHackedPages("cogTest1", []), false);
  } finally {
    globalThis.game = prevGame;
    globalThis.foundry = prevFoundry;
  }

  const cogHbs = readFileSync(resolve(process.cwd(), "templates/apps/cogitator.hbs"), "utf8");
  const mgrHbs = readFileSync(resolve(process.cwd(), "templates/apps/cogitator-manager.hbs"), "utf8");
  const mgrJs = readFileSync(resolve(process.cwd(), "module/apps/cogitator/manager.mjs"), "utf8");
  assert.ok(cogHbs.split(/\r?\n/).length < 300, "cogitator.hbs must stay < 300 LOC");
  assert.ok(mgrHbs.split(/\r?\n/).length < 300, "cogitator-manager.hbs must stay < 300 LOC");
  assert.ok(cogHbs.includes('data-act="reset-hacks"'), "console bar must expose reset-hacks button");
  assert.ok(cogHbs.includes('data-act="reset-hacks-edit"'), "edit Access tab must expose reset-hacks-edit button");
  assert.ok(mgrHbs.includes('data-reset-hack="{{c.id}}"'), "manager card must expose 1-click data-reset-hack button");
  assert.ok(mgrJs.includes("resetCogitatorHacks"), "manager must wire resetCogitatorHacks");
});
