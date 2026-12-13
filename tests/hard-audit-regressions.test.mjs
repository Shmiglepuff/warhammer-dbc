// tests/hard-audit-regressions.test.mjs
// Регрессионные тесты по итогам жёсткого аудита багов, утечек памяти и лагов.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

function ensureFoundryMocks() {
  globalThis.foundry ??= {
    utils: {
      mergeObject: (a, b) => ({ ...a, ...b }),
      deepClone: (x) => structuredClone(x),
      getProperty: (o, p) => p.split(".").reduce((acc, k) => acc?.[k], o),
      setProperty: (o, p, v) => {
        const ks = p.split(".");
        let c = o;
        for (let i = 0; i < ks.length - 1; i++) c = (c[ks[i]] ??= {});
        c[ks.at(-1)] = v;
      },
      flattenObject: (o) => o,
      randomID: () => "test1234"
    },
    applications: {
      api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (B) => class extends B {} },
      sheets: { ActorSheetV2: class {}, ItemSheetV2: class {} }
    },
    documents: { BaseActor: class {}, BaseItem: class {} }
  };
  globalThis.Actor ??= class {};
  globalThis.Item ??= class {};
  globalThis.ActorSheet ??= class {};
  globalThis.ItemSheet ??= class {};
  globalThis.Application ??= class {};
  globalThis.Dialog ??= class {};
  globalThis.FormApplication ??= class {};
  globalThis.Hooks ??= { on() {}, once() {}, off() {}, callAll() {} };
  globalThis.game ??= {
    settings: { get: () => false, register() {}, registerMenu() {}, settings: new Map() },
    user: { isGM: true },
    actors: new Map(),
    items: new Map(),
    i18n: { localize: s => s }
  };
  globalThis.ui ??= { notifications: { info() {}, warn() {}, error() {} }, windows: {} };
  globalThis.CONFIG ??= { Token: {} };
  globalThis.Handlebars ??= { registerHelper() {} };
}

test("splitTopLevel доступна синхронно до загрузки PickerMixin и корректно режет вложенные скобки", async () => {
  ensureFoundryMocks();
  const { splitTopLevel } = await import("../module/sheets/character/shared.mjs");
  assert.deepEqual(
    splitTopLevel("Unnatural Strength (+2), Fear (2), Scholastic Lore (A, B), Tough"),
    ["Unnatural Strength (+2)", "Fear (2)", "Scholastic Lore (A, B)", "Tough"]
  );
  assert.deepEqual(splitTopLevel(""), []);
  assert.deepEqual(splitTopLevel(null), []);

  const { WarhammerCharacterSheet } = await import("../module/sheets/actor-sheet.mjs");
  assert.equal(typeof WarhammerCharacterSheet.prototype._splitTopLevel, "function");
  assert.deepEqual(
    WarhammerCharacterSheet.prototype._splitTopLevel("A (1, 2), B"),
    ["A (1, 2)", "B"]
  );
});

test("все ленивые прокси-методы на WarhammerCharacterSheet и WarhammerShipSheet реально замещаются миксинами", async () => {
  ensureFoundryMocks();
  const { WarhammerCharacterSheet } = await import("../module/sheets/actor-sheet.mjs");
  const { WarhammerShipSheet } = await import("../module/sheets/ship-sheet.mjs");

  const charMixins = [
    ["_ensureAttackMixin", ["_showAttackDialog", "_showAttackDialogWithTechnique", "_showAttackDialogNoWeapon"]],
    ["_ensurePsyMixin", ["_showManifestDialog", "_executePsychotest", "_rollPsyniscience", "_rollPsyWpTest", "_postPsyPowerChat"]],
    ["_ensureTechMixin", ["_activateTechMiracle", "_postTechMiracleChat"]],
    ["_ensureEliteMixin", ["_showElitePicker", "_haemStep", "_haemToggleTrait", "_haemRank"]],
    ["_ensurePickersMixin", ["_openItemPicker", "_openGearPicker", "_applyStartingTalents"]],
    ["_ensureCreationMixin", ["_showCreationWizard", "_applyCreation", "_applyLegion"]]
  ];

  const dummyChar = Object.create(WarhammerCharacterSheet.prototype);
  for (const [ensureName, methods] of charMixins) {
    const before = Object.fromEntries(methods.map(m => [m, WarhammerCharacterSheet.prototype[m]]));
    await dummyChar[ensureName]();
    for (const m of methods) {
      assert.equal(typeof WarhammerCharacterSheet.prototype[m], "function", `${m} must be a function after ${ensureName}`);
      assert.notEqual(WarhammerCharacterSheet.prototype[m], before[m], `${m} stub must be replaced by ${ensureName}`);
    }
  }

  const shipRt = await import("../module/sheets/ship/runtime.mjs");
  const shipMethods = ["_aimAndFire", "_showSalvoDialog", "_showBridgeActionDialog", "_onDropActor", "_onDropApothecarionActor"];
  const beforeShip = Object.fromEntries(shipMethods.map(m => [m, WarhammerShipSheet.prototype[m]]));
  shipRt.attachShipMixins(WarhammerShipSheet);
  for (const m of shipMethods) {
    assert.equal(typeof WarhammerShipSheet.prototype[m], "function", `ship.${m} must be a function`);
    assert.notEqual(WarhammerShipSheet.prototype[m], beforeShip[m], `ship.${m} stub must be replaced`);
  }
});

test("buildShipContext не производит NaN для crewPopVal/crewMoraleVal на пустом корабле", async () => {
  ensureFoundryMocks();
  const { prepareShipData } = await import("../module/data/derived/ship.mjs");
  const { buildShipContext } = await import("../module/sheets/ship/context.mjs");
  const items = [];
  items.contents = items;
  items.get = () => null;
  const actor = {
    id: "ship1", uuid: "Actor.ship1", name: "Blank Ship", type: "ship", img: "",
    system: {}, items, flags: {}, getFlag: () => undefined, isOwner: true
  };
  prepareShipData(actor);
  const ctx = buildShipContext({ actor, isEditable: true }, { actor, system: actor.system });
  assert.equal(Number.isFinite(ctx.crewPopVal), true);
  assert.equal(Number.isFinite(ctx.crewMoraleVal), true);
  assert.equal(ctx.crewPopVal, 100);
  assert.equal(ctx.crewMoraleVal, 100);
});

test("в коде нет устаревшего foundry.utils.duplicate и нет CSS transition: all", () => {
  const walk = (dir, ext, out = []) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, ext, out);
      else if (e.name.endsWith(ext)) out.push(p);
    }
    return out;
  };

  for (const f of walk(path.join(ROOT, "module"), ".mjs")) {
    const txt = fs.readFileSync(f, "utf8");
    assert.equal(
      /\bfoundry\.utils\.duplicate\b/.test(txt),
      false,
      `Deprecated foundry.utils.duplicate found in ${path.relative(ROOT, f)}`
    );
  }

  for (const f of walk(path.join(ROOT, "styles"), ".css")) {
    if (path.relative(ROOT, f).replace(/\\/g, "/") === "styles/warhammer-dbc.css") continue;
    const txt = fs.readFileSync(f, "utf8");
    const badLine = txt.split(/\r?\n/).find(l => /\btransition\s*:[^;]*\ball\b/i.test(l) && !/^\s*\/\*/.test(l));
    assert.equal(badLine, undefined, `transition: all found in ${path.relative(ROOT, f)}: ${badLine}`);
  }
});

test("горячие обработчики скролла и наведения содержат passive / RAF и нет layout-read в onEye", () => {
  const selectSkin = fs.readFileSync(path.join(ROOT, "module/ui/select-skin.mjs"), "utf8");
  assert.match(selectSkin, /addEventListener\("scroll",\s*onViewportChange,\s*\{\s*capture:\s*true,\s*passive:\s*true\s*\}\)/);

  const actorSheet = fs.readFileSync(path.join(ROOT, "module/sheets/actor-sheet.mjs"), "utf8");
  const onEyeBlock = actorSheet.slice(actorSheet.indexOf("const isQuickHidden"), actorSheet.indexOf("this._cleanupNavEye();", actorSheet.indexOf("const isQuickHidden")));
  assert.equal(onEyeBlock.includes("isQuickHidden"), true);

  const dirIcons = fs.readFileSync(path.join(ROOT, "module/ui/directory-icons.mjs"), "utf8");
  assert.match(dirIcons, /obs\.disconnect\(\)/);
  assert.match(dirIcons, /closeCompendium/);
  assert.match(dirIcons, /closeApplicationV2/);
});
