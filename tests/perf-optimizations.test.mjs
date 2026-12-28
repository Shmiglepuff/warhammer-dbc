import test from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { TALENT_LIBRARY } from "../module/constants/talents-library.mjs";
import { TRAIT_LIBRARY } from "../module/constants/traits-library.mjs";
import { getTalentFolderMap, getTalentRuMap, getTraitRuMap } from "../module/constants/talent-trait-index.mjs";
import { GEAR_LIBRARY_NAMES } from "../module/constants/gear-localization-names.mjs";
import { GEAR_LIBRARY } from "../module/constants/gear-library.mjs";
import { TOOLS_LIBRARY } from "../module/constants/tools-library.mjs";
import { normalizeGearName, gearNameRu, gearTextRu } from "../module/constants/gear-localization.mjs";
import { SHIP_HULL_CATEGORIES } from "../module/constants/ship-hull-categories.mjs";
import { SHIP_COMPONENTS } from "../module/constants/ship-components.mjs";
import {
  HOT_TEMPLATES,
  DEFERRED_TEMPLATES,
  ITEM_PART_TEMPLATES,
  RARE_ACTOR_TABS
} from "../module/helpers/template-loader.mjs";
import { installFastWindowClose, installSafeWaitForImages, installSafeChatPopout } from "../module/helpers/perf.mjs";
import { minifyCssSafe } from "../tools/build-release.mjs";
import { NL_ELITES } from "../module/nightlords/elites.mjs";
import { NL } from "../module/constants/nightlords-data.mjs";
import { eliteTalentNames } from "../module/sheets/character/elite-become.mjs";
import { eliteTalents, indexEliteTalents } from "../module/sheets/character/elite-view.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("GEAR_LIBRARY_NAMES stays 100% in sync with GEAR_LIBRARY + TOOLS_LIBRARY without eager boot imports", () => {
  const expected = {};
  for (const entry of [...GEAR_LIBRARY, ...TOOLS_LIBRARY]) {
    const parts = String(entry?.name || "").split("/").map(p => p.trim()).filter(Boolean);
    if (parts.length > 1) expected[normalizeGearName(parts[0])] = parts.at(-1);
  }
  assert.deepEqual(GEAR_LIBRARY_NAMES, expected);
  assert.equal(gearNameRu("Lasgun"), "лазган");
  assert.ok(gearTextRu("Good.Q Lasgun with Mono").includes("Хор.К"));
});

test("SHIP_HULL_CATEGORIES stays 100% in sync with SHIP_COMPONENTS without eager boot imports", () => {
  const expected = {};
  for (const c of SHIP_COMPONENTS) {
    if (c.system?.kind !== "hull") continue;
    const cat = Array.isArray(c.folder) ? c.folder[c.folder.length - 1] : null;
    if (!cat) continue;
    (expected[c.name] ??= []);
    if (!expected[c.name].includes(cat)) expected[c.name].push(cat);
  }
  const actualKeys = Object.keys(SHIP_HULL_CATEGORIES).sort();
  const expectedKeys = Object.keys(expected).sort();
  assert.deepEqual(actualKeys, expectedKeys);
  for (const k of expectedKeys) {
    assert.deepEqual([...SHIP_HULL_CATEGORIES[k]].sort(), [...expected[k]].sort(), `Hull category mismatch for ${k}`);
  }
});

test("HOT_TEMPLATES and DEFERRED_TEMPLATES reference only existing .hbs files on disk", () => {
  const all = [
    ...HOT_TEMPLATES,
    ...DEFERRED_TEMPLATES,
    ...Object.values(ITEM_PART_TEMPLATES),
    ...Object.values(RARE_ACTOR_TABS)
  ];
  assert.ok(HOT_TEMPLATES.length <= 15, `Hot template boot batch should stay lean: ${HOT_TEMPLATES.length}`);
  for (const tpl of new Set(all)) {
    const rel = tpl.replace(/^systems\/warhammer-dbc\//, "");
    const abs = path.join(root, rel);
    assert.ok(fs.existsSync(abs), `Missing template file: ${rel}`);
  }
});

test("eager JS boot graph excludes catalog patches (item-patches, new-items, vehicle-patches) and GM seed/libraries", () => {
  const visited = new Set();
  const walk = file => {
    const full = path.resolve(file);
    if (visited.has(full) || !fs.existsSync(full)) return;
    visited.add(full);
    const src = fs.readFileSync(full, "utf8");
    const re = /(?:^|\n)\s*(?:import|export)\s+(?:[^"'`]*?\s+from\s+)?["'](\.[^"']+)["']/g;
    let m;
    while ((m = re.exec(src))) walk(path.resolve(path.dirname(full), m[1]));
  };
  walk(path.join(root, "warhammer-dbc.mjs"));
  const rels = new Set([...visited].map(f => path.relative(root, f).replace(/\\/g, "/")));
  for (const heavy of [
    "module/constants/catalog/item-patches.mjs",
    "module/constants/catalog/new-items.mjs",
    "module/constants/catalog/vehicle-patches.mjs",
    "module/constants/catalog/apply-catalog.mjs",
    "module/constants/elite-archetypes.mjs",
    "module/constants/loyalists.mjs",
    "module/constants/talents-library.mjs",
    "module/constants/traits-library.mjs",
    "module/constants/toad-extra.mjs",
    "module/constants/drukhari-factions.mjs",
    "module/constants/aeldari-origins.mjs",
    "module/constants/houserule-diseases.mjs",
    "module/constants/diseases.mjs",
    "module/constants/tech-powers-library.mjs",
    "module/constants/archetypes.mjs",
    "module/seed/libraries.mjs",
    "module/seed/talent-apt-fix.mjs",
    "module/apps/library-browser.mjs"
  ]) {
    assert.ok(!rels.has(heavy), `Heavy module leaked back into eager boot graph: ${heavy}`);
  }
});

test("talent-trait-index stays 100% in sync with TALENT_LIBRARY and TRAIT_LIBRARY without eager boot imports", () => {
  const expectedFolders = new Map(TALENT_LIBRARY.map(t => [String(t.name).toLowerCase(), t.folder || ""]));
  assert.deepEqual([...getTalentFolderMap().entries()], [...expectedFolders.entries()]);

  const toRuMap = lib => new Map(lib.map(entry => {
    const parts = String(entry?.name || "").split("/").map(x => x.trim()).filter(Boolean);
    if (parts.length < 2) return null;
    const a = parts[0], b = parts.at(-1);
    const aRu = /[а-яё]/i.test(a), bRu = /[а-яё]/i.test(b);
    let en = a, ru = b;
    if (aRu && !bRu) { en = b; ru = a; }
    else if (aRu && bRu) {
      const aLat = (a.match(/[a-z]/gi) || []).length;
      const bLat = (b.match(/[a-z]/gi) || []).length;
      if (aLat < bLat) { en = b; ru = a; }
    }
    return [en.toLowerCase().replace(/\s+/g, " ").trim(), ru];
  }).filter(Boolean));
  assert.deepEqual([...getTalentRuMap().entries()], [...toRuMap(TALENT_LIBRARY).entries()]);
  assert.deepEqual([...getTraitRuMap().entries()], [...toRuMap(TRAIT_LIBRARY).entries()]);
});

test("installFastWindowClose defaults ApplicationV2#close to animate: false while preserving explicit animate: true", () => {
  const prevFoundry = globalThis.foundry;
  const calls = [];
  class MockAppV2 {
    close(options) { calls.push(options); return this; }
  }
  globalThis.foundry = { applications: { api: { ApplicationV2: MockAppV2 } } };
  try {
    installFastWindowClose();
    installFastWindowClose(); // idempotent
    const app = new MockAppV2();
    app.close();
    app.close({ submitted: true });
    app.close({ animate: true });
    assert.deepEqual(calls, [
      { animate: false },
      { submitted: true, animate: false },
      { animate: true }
    ]);
  } finally {
    globalThis.foundry = prevFoundry;
  }
});

test("NL_ELITES stays in sync with NL.elites without importing nightlords-data.mjs", () => {
  assert.equal(NL_ELITES.length, NL.elites.length);
  assert.deepEqual(NL_ELITES.map(e => e.name), NL.elites.map(e => e.name));
  const elitesSrc = fs.readFileSync(path.join(root, "module/nightlords/elites.mjs"), "utf8");
  assert.ok(!/from\s+["'][^"']*nightlords-data\.mjs["']/.test(elitesSrc), "nightlords/elites.mjs must import lightweight nightlords-elites.mjs");
});

test("eliteTalentNames reads pack.index directly without invoking pack.getDocuments()", async () => {
  const prevGame = globalThis.game;
  let getDocsCalls = 0;
  const mockPack = {
    index: new Map([
      ["1", { name: "Swift Attack / Быстрая Атака" }],
      ["2", { name: "Cleave / Рассечение" }]
    ]),
    getDocuments: async () => { getDocsCalls++; return []; }
  };
  globalThis.game = { packs: new Map([["warhammer-dbc.talents", mockPack]]) };
  try {
    const names = await eliteTalentNames();
    assert.equal(getDocsCalls, 0);
    assert.ok(names.has("swift attack"));
    assert.ok(names.has("cleave"));
  } finally {
    globalThis.game = prevGame;
  }
});

test("indexEliteTalents + eliteTalents resolves folder IDs and specialization in O(1)", () => {
  const entry = {
    name: "Атхистаур (Мимик)",
    talents: [["Inline Talent / Встроенный", 1, "Нет", "Текст"]]
  };
  const folderMap = new Map([["f1", { name: "Арлекины — Мимик" }]]);
  const indexRows = [
    { name: "Mime Step / Шаг Мима", folder: "f1", system: { tier: 2, requirement: "A 40", benefit: "Описание" } },
    { name: "Spec Talent / По спец.", folder: null, system: { tier: 3, specialization: "Элитный архетип: Атхистаур (Мимик)", benefit: "Эффект" } },
    { name: "Other / Чужой", folder: "f2", system: { tier: 1, benefit: "Нет" } }
  ];
  const lookup = indexEliteTalents(indexRows, folderMap);
  const owned = new Set(["mime step"]);
  const res = eliteTalents(entry, lookup, owned);
  assert.deepEqual(res.map(t => [t.name, t.tier, t.owned]), [
    ["Inline Talent / Встроенный", 1, false],
    ["Mime Step / Шаг Мима", 2, true],
    ["Spec Talent / По спец.", 3, false]
  ]);
});

test("Chaos pause sigil stays upright (no whpSpin) and cogitator casing does not override ApplicationV2 close transition", () => {
  const uiCss = fs.readFileSync(path.join(root, "styles/themes/ui.css"), "utf8");
  const chaosSigil = uiCss.match(/html\.wh-theme-chaos\s+#pause\s+\.whp-sigil\s*\{[^}]*\}/)?.[0] || "";
  assert.ok(chaosSigil.length > 0, "Expected Chaos pause sigil rule");
  assert.ok(!/whpSpin/.test(chaosSigil), "Chaos pause sigil must not rotate continuously");
  const hwCss = fs.readFileSync(path.join(root, "styles/themes/cogitator-hardware.css"), "utf8");
  const cogRule = hwCss.match(/\.application\.wh-cog\.wh-cog\s*\{[^}]*\}/)?.[0] || "";
  assert.ok(!/transition\s*:/.test(cogRule), ".application.wh-cog.wh-cog must not override Foundry close/minimize transition");
});

test("Background tab and boot reveal animations never freeze at opacity:0 and .wpx-card does not clip WPN-01 badge", () => {
  const motionCss = fs.readFileSync(path.join(root, "styles/cogitator-motion.css"), "utf8");
  assert.match(motionCss, /:not\(\[data-no-enter\]\)/, "Same-tab rerenders must skip whCogTabEnter");
  assert.match(motionCss, /:not\(\.wh-live\)\s*:is\(\[data-application-part\],\s*\.tab\.active[\s\S]*?animation:\s*none\s*!important/,
    "Background/non-live windows must disable [data-application-part] and .tab.active reveal animations without :not(:hover) mismatch");

  const compCss = fs.readFileSync(path.join(root, "styles/cog/cog-components.css"), "utf8");
  assert.match(compCss, /:not\(\.wh-live\)\s*>\s*\.window-content\s*>\s*\[data-application-part\][\s\S]*?animation:\s*none\s*!important/,
    "cogBoot must not pause at opacity:0 in non-live windows");

  const popCss = fs.readFileSync(path.join(root, "styles/cog/cog-popups.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const wpxCv = popCss.match(/\.wpx-card[\s\S]{0,120}content-visibility\s*:\s*auto/);
  assert.equal(wpxCv, null, ".wpx-card must not use content-visibility:auto (contain:paint clips WPN-01 badge)");
});

test("installSafeWaitForImages skips loading=lazy and empty-src images so ChatLog popout never deadlocks close/Esc", async () => {
  const prevFoundry = globalThis.foundry;
  class MockAppV2 {
    static async waitForImages() { throw new Error("should be replaced"); }
  }
  globalThis.foundry = { applications: { api: { ApplicationV2: MockAppV2 } } };
  try {
    installSafeWaitForImages();
    assert.equal(MockAppV2._whSafeWaitImages, true);

    // 1. Lazy off-screen images + empty src must resolve immediately (never hang #semaphore).
    const mkImg = ({ complete = false, loading = "", src = "a.webp" } = {}) => {
      const listeners = new Map();
      return {
        complete,
        loading,
        src,
        getAttribute: k => (k === "loading" ? loading : k === "src" ? src : null),
        addEventListener(ev, fn) { (listeners.get(ev) || listeners.set(ev, []).get(ev)).push(fn); },
        removeEventListener(ev, fn) { const l = listeners.get(ev); if (l) listeners.set(ev, l.filter(x => x !== fn)); },
        fire(ev) { (listeners.get(ev) || []).forEach(fn => fn()); }
      };
    };
    const lazyImg = mkImg({ complete: false, loading: "lazy", src: "offscreen.webp" });
    const emptyImg = mkImg({ complete: false, loading: "", src: "" });
    const doneImg = mkImg({ complete: true, loading: "", src: "done.webp" });
    const t0 = Date.now();
    await MockAppV2.waitForImages({ querySelectorAll: () => [lazyImg, emptyImg, doneImg] });
    assert.ok(Date.now() - t0 < 200, "waitForImages must not wait on lazy or empty-src images");

    // 2. Eager incomplete image resolves immediately once load fires.
    const eagerImg = mkImg({ complete: false, loading: "", src: "card.webp" });
    setTimeout(() => { eagerImg.complete = true; eagerImg.fire("load"); }, 10);
    const t1 = Date.now();
    await MockAppV2.waitForImages({ querySelectorAll: () => [eagerImg] });
    assert.ok(Date.now() - t1 < 500, "waitForImages must resolve on eager image load");

    // 3. chat-enhance must not emit loading="lazy" on chat card icons (neither facade nor submodules).
    const chatEnhanceFiles = [
      "module/helpers/chat-enhance.mjs",
      "module/helpers/chat-enhance/dom-builders.mjs",
      "module/helpers/chat-enhance/cards-combat.mjs",
      "module/helpers/chat-enhance/cards-misc.mjs",
      "module/helpers/chat-enhance/cards-powers.mjs"
    ];
    for (const rel of chatEnhanceFiles) {
      const full = path.join(root, rel);
      if (!fs.existsSync(full)) continue;
      const src = fs.readFileSync(full, "utf8");
      assert.doesNotMatch(src, /loading\s*=\s*["']lazy["']/, `${rel} must not emit loading=lazy in chat messages`);
    }
  } finally {
    globalThis.foundry = prevFoundry;
  }
});

test("installSafeChatPopout recovers from _preClose/close errors, unblocks Esc from ProseMirror focus, and styles #chat-popout without collapse or clipping", async () => {
  const prevFoundry = globalThis.foundry;
  const prevDoc = globalThis.document;
  const prevUi = globalThis.ui;
  const prevWarn = console.warn;
  const prevErr = console.error;
  console.warn = () => {};
  console.error = () => {};

  const instances = new Map();
  const popouts = {};
  const chatFormAppended = [];
  const chatControls = { id: "chat-controls", isConnected: true };
  const chatMessage = { id: "chat-message", isConnected: true };
  const popoutEl = {
    isConnected: true,
    removed: false,
    contains: (n) => n === chatControls || n === chatMessage,
    remove() { this.removed = true; this.isConnected = false; },
    querySelector: () => null
  };
  const chatForm = { append(...nodes) { chatFormAppended.push(...nodes); } };
  const keyListeners = [];
  let blurred = false;

  const activeEditor = {
    isContentEditable: true,
    blur() { blurred = true; },
    closest(sel) {
      if (sel === "#chat-popout") return popoutEl;
      if (sel.includes("[contenteditable]")) return this;
      return null;
    }
  };

  globalThis.document = {
    activeElement: activeEditor,
    getElementById: (id) => (id === "chat-controls" ? chatControls : id === "chat-message" ? chatMessage : null),
    querySelector: (sel) => (sel === "#chat .chat-form" ? chatForm : null),
    addEventListener(type, fn) { if (type === "keydown") keyListeners.push(fn); }
  };

  class MockAppV2 {
    static async waitForImages() {}
  }
  class MockChatLog extends MockAppV2 {
    constructor({ hangClose = false, failPreClose = false } = {}) {
      super();
      this.id = "chat-popout";
      this.tabName = "chat";
      this.isPopout = true;
      this.rendered = true;
      this.element = popoutEl;
      this._hangClose = hangClose;
      this._failPreClose = failPreClose;
      this.closedCount = 0;
    }
    async _preClose() {
      if (this._failPreClose) throw new TypeError("simulated _toggleNotifications failure");
    }
    async _postRender() { return "ok"; }
    async scrollBottom() { return "scrolled"; }
    async close(options) {
      if (this._hangClose) return new Promise(() => {}); // simulates deadlocked #semaphore
      await this._preClose(options);
      this.closedCount++;
      this.rendered = false;
      instances.delete(this.id);
      return this;
    }
  }

  globalThis.foundry = {
    applications: {
      api: { ApplicationV2: MockAppV2 },
      sidebar: { tabs: { ChatLog: MockChatLog } },
      instances
    }
  };
  globalThis.ui = {
    chat: { element: { querySelector: () => chatForm }, popout: null },
    sidebar: { popouts }
  };

  try {
    installSafeWaitForImages();
    installSafeChatPopout();
    assert.equal(MockChatLog.waitForImages, MockAppV2.waitForImages);

    // 1. Throwing _preClose is recovered: input rescued, window closes cleanly (never aborts Esc #onDismiss).
    const pop1 = new MockChatLog({ failPreClose: true });
    instances.set(pop1.id, pop1);
    popouts.chat = pop1;
    await pop1.close({ closeKey: true });
    assert.equal(pop1.rendered, false, "popout must finish closing even if _preClose throws");
    assert.equal(pop1.closedCount, 1);
    assert.ok(chatFormAppended.includes(chatControls) && chatFormAppended.includes(chatMessage),
      "chat controls & message editor must be rescued back to #chat .chat-form");

    // 2. Deadlocked close() (#semaphore stuck) resolves via watchdog fallback and clears instances/popouts.
    chatFormAppended.length = 0;
    popoutEl.removed = false;
    popoutEl.isConnected = true;
    const pop2 = new MockChatLog({ hangClose: true });
    instances.set(pop2.id, pop2);
    popouts.chat = pop2;
    const t0 = Date.now();
    await pop2.close({ closeKey: true, _whCloseTimeoutMs: 40 });
    assert.ok(Date.now() - t0 < 500, "stuck ChatLog popout close must settle via fallback watchdog");
    assert.equal(popoutEl.removed, true, "fallback must remove stuck #chat-popout element from DOM");
    assert.equal(instances.has("chat-popout"), false, "fallback must unregister chat-popout from instances");
    assert.equal(popouts.chat, undefined, "fallback must clear ui.sidebar.popouts.chat");

    // 3. Pressing Escape while focused inside #chat-popout ProseMirror blurs editor and closes popout.
    const pop3 = new MockChatLog();
    instances.set(pop3.id, pop3);
    globalThis.ui.chat.popout = pop3;
    let prevented = false;
    let stopped = false;
    assert.ok(keyListeners.length >= 1, "Escape listener for #chat-popout must be registered");
    keyListeners[keyListeners.length - 1]({
      key: "Escape",
      defaultPrevented: false,
      preventDefault() { prevented = true; },
      stopPropagation() { stopped = true; }
    });
    await new Promise(r => setTimeout(r, 15));
    assert.equal(blurred, true, "Escape inside #chat-popout ProseMirror must blur active editable element");
    assert.equal(prevented, true);
    assert.equal(stopped, true);
    assert.equal(pop3.rendered, false, "Escape inside #chat-popout must close the popout so next Esc opens Esc menu");

    // 4. CSS gives #chat-popout explicit height so .chat-scroll never collapses to 0px and .chat-form never clips.
    const chatVoxCss = fs.readFileSync(path.join(root, "styles/cog/cog-chat-vox.css"), "utf8");
    assert.match(chatVoxCss, /#chat-popout\.application\.sidebar-popout[\s\S]*?min-height:\s*360px/,
      "#chat-popout must declare explicit height/min-height so .chat-scroll does not collapse to 0px");
    assert.match(chatVoxCss, /#chat-popout\s+\.chat-form[\s\S]*?width:\s*100%\s*!important/,
      "#chat-popout .chat-form must use width: 100% so 12px reliquary border does not clip right controls");
  } finally {
    console.warn = prevWarn;
    console.error = prevErr;
    globalThis.foundry = prevFoundry;
    globalThis.document = prevDoc;
    globalThis.ui = prevUi;
  }
});

test("LegacySheetMixin awaits ensureCharacterCoreTemplates on character/daemon sheets and minifyCssSafe keeps --prop:0px", () => {
  const legacySrc = fs.readFileSync(path.join(root, "module/sheets/v2/legacy-sheet.mjs"), "utf8");
  assert.match(legacySrc, /ensureCharacterCoreTemplates\(\)/,
    "LegacySheetMixin._prepareContext must await HOT_TEMPLATES before rendering character/daemon sheets");
  const actorSheetSrc = fs.readFileSync(path.join(root, "module/sheets/actor-sheet.mjs"), "utf8");
  assert.match(actorSheetSrc, /ensureCharacterCoreTemplates\(\)/,
    "_hydrateLazyTab must await core character templates");

  const min = minifyCssSafe(":root { --u-r: 0px; --hx-r: 0px; margin: 0px; padding: 0px 4px; color: #ffffff; }");
  assert.match(min, /--u-r:0px;/, "CSS custom property 0px must keep px unit for calc()");
  assert.match(min, /--hx-r:0px;/, "CSS custom property 0px must keep px unit for calc()");
  assert.match(min, /margin:0;/, "Regular property 0px should still minify to 0");
  assert.match(min, /color:#fff/, "Short hex minification should still work");
});

test("refactoring invariants: auto-indexes in sync, catalog overlay removed, lazy JSON libraries valid, and eager boot excludes lazy runtimes", async () => {
  // 1. Auto-generated indexes stay 100% in sync via tools/sync-indexes.mjs
  const { syncAllIndexes } = await import("../tools/sync-indexes.mjs");
  const idxRes = await syncAllIndexes({ root, check: true });
  assert.deepEqual(idxRes.stale, [], `Auto-generated indexes out of sync (run npm run sync-indexes): ${idxRes.stale.join(", ")}`);

  // 2. Patch-overlay layer module/constants/catalog/ stays permanently removed
  assert.equal(fs.existsSync(path.join(root, "module/constants/catalog")), false,
    "Baked catalog overlay directory module/constants/catalog/ must stay removed");

  // 3. Lazy JSON data libraries exist and parse cleanly
  for (const rel of [
    "data/libraries/toad-psy.json",
    "data/libraries/aeldari-psy.json",
    "data/libraries/aeldari-vehicles-book.json",
    "data/libraries/loyalists.json",
    "data/sector/preset-silence-reach.json"
  ]) {
    const full = path.join(root, rel);
    assert.ok(fs.existsSync(full), `Missing lazy JSON library: ${rel}`);
    assert.doesNotThrow(() => JSON.parse(fs.readFileSync(full, "utf8")), `Invalid JSON in ${rel}`);
  }

  // 4. Eager boot graph excludes lazy-split rare sheets, demon catalogs, surgeon-catalog, relations store & automation UI views
  const visited = new Set();
  const walk = (file) => {
    const full = path.resolve(file);
    if (visited.has(full) || !fs.existsSync(full)) return;
    visited.add(full);
    const src = fs.readFileSync(full, "utf8");
    const re = /(?:^|\n)\s*(?:import|export)\s+(?:[^"'`]*?\s+from\s+)?["'](\.[^"']+)["']/g;
    let m;
    while ((m = re.exec(src))) walk(path.resolve(path.dirname(full), m[1]));
  };
  walk(path.join(root, "warhammer-dbc.mjs"));
  const rels = new Set([...visited].map(f => path.relative(root, f).replace(/\\/g, "/")));
  for (const lazyMod of [
    "module/sheets/daemon/runtime.mjs",
    "module/sheets/demon-prince/runtime.mjs",
    "module/sheets/horde/runtime.mjs",
    "module/constants/demon-mechanics.mjs",
    "module/constants/demon-prince.mjs",
    "module/apps/surgeon-catalog.mjs",
    "module/automation/apps/elite-hub/view.mjs",
    "module/automation/apps/minions/view.mjs",
    "module/automation/apps/minions/templates.mjs",
    "module/apps/relations/mutations.mjs",
    "module/apps/relations/layout.mjs",
    "module/apps/relations/sanitize.mjs"
  ]) {
    assert.ok(!rels.has(lazyMod), `Lazy-split module leaked back into eager boot graph: ${lazyMod}`);
  }
});
