import test from "node:test";
import assert from "node:assert/strict";
import { WhDialog } from "../module/helpers/dialog.mjs";

function makeMockElement(id = "mock-el", { classes = [] } = {}) {
  const cls = new Set(classes);
  const attrs = new Map();
  const styles = new Map();
  const listeners = new Map();
  const children = [];

  const el = {
    id,
    nodeType: 1,
    dataset: {},
    classList: {
      add: (...names) => names.forEach(n => cls.add(n)),
      remove: (...names) => names.forEach(n => cls.delete(n)),
      contains: (n) => cls.has(n),
      toggle: (n, force) => {
        const next = force === undefined ? !cls.has(n) : Boolean(force);
        if (next) cls.add(n); else cls.delete(n);
        return next;
      }
    },
    style: {
      setProperty: (k, v) => styles.set(k, String(v)),
      getPropertyValue: (k) => styles.get(k) || ""
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => attrs.get(k) ?? null,
    addEventListener: (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener: (type, fn) => {
      const arr = listeners.get(type);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatchEvent: (ev) => {
      for (const fn of [...(listeners.get(ev?.type) || [])]) fn(ev);
      return true;
    },
    querySelector: (sel) => {
      for (const c of children) {
        if (c._matches?.(sel)) return c;
        const nested = c.querySelector?.(sel);
        if (nested) return nested;
      }
      return null;
    },
    querySelectorAll: (sel) => {
      const out = [];
      for (const c of children) {
        if (c._matches?.(sel)) out.push(c);
        if (c.querySelectorAll) out.push(...c.querySelectorAll(sel));
      }
      return out;
    },
    closest: () => null,
    _children: children,
    _styles: styles,
    _attrs: attrs,
    _matches: (sel) => {
      if (sel === '[data-application-part="main"]' || sel === '[data-application-part="sheet"]') {
        return el.dataset.applicationPart === (sel.includes("main") ? "main" : "sheet");
      }
      if (sel.startsWith(".")) return cls.has(sel.slice(1));
      if (sel === "[data-tab]") return Boolean(el.dataset.tab);
      if (sel === ".tab[data-tab]") return cls.has("tab") && Boolean(el.dataset.tab);
      return false;
    }
  };
  return el;
}

function deepMerge(a = {}, b = {}) {
  const out = { ...a, ...b };
  if (a.window || b.window) out.window = { ...(a.window || {}), ...(b.window || {}) };
  if (a.position || b.position) out.position = { ...(a.position || {}), ...(b.position || {}) };
  if (a.form || b.form) out.form = { ...(a.form || {}), ...(b.form || {}) };
  if (a.actions || b.actions) out.actions = { ...(a.actions || {}), ...(b.actions || {}) };
  if (Array.isArray(a.classes) || Array.isArray(b.classes)) {
    out.classes = [...new Set([...(a.classes || []), ...(b.classes || [])])];
  }
  return out;
}

function installMockFoundryV2() {
  const prevFoundry = globalThis.foundry;
  const prevGame = globalThis.game;
  const prevConfig = globalThis.CONFIG;
  const calls = {
    renderOpts: [],
    bringToFront: 0,
    confirm: null,
    prompt: null,
    dialogPrepareCount: 0
  };

  class MockApplicationV2 {
    static DEFAULT_OPTIONS = {};

    constructor(options = {}) {
      this.options = this._initializeApplicationOptions(options);
      this.rendered = false;
      this.hasFrame = true;
      this.position = { ...(this.options.position || {}) };
      this.element = makeMockElement(this.options.id || "app-el", { classes: this.options.classes || [] });
      const part = makeMockElement("app-part");
      part.dataset.applicationPart = "main";
      this.element._children.push(part);
    }

    _initializeApplicationOptions(opts = {}) {
      const def = this.constructor.DEFAULT_OPTIONS || {};
      return deepMerge(def, opts);
    }

    _getHeaderControls() {
      return [];
    }

    async _prepareContext() {
      return { baseKey: "base" };
    }

    async _onFirstRender() {}
    async _onRender() {}
    _onClose() {}

    async render(opts = {}) {
      const first = !this.rendered;
      this.rendered = true;
      calls.renderOpts.push(opts);
      const ctx = await this._prepareContext(opts);
      if (first) await this._onFirstRender(ctx, opts);
      await this._onRender(ctx, opts);
      return this;
    }

    async close(opts = {}) {
      this.rendered = false;
      this._onClose(opts);
      return this;
    }

    bringToFront() {
      calls.bringToFront++;
      return this;
    }

    setPosition(pos = {}) {
      Object.assign(this.position, pos);
      return this.position;
    }
  }

  /**
   * Mirrors real Foundry v13/v14 `DialogV2`:
   * - Stores options in `this.options` (NOT `this.config`)
   * - Requires `this.options.buttons` to be an `Array` inside `_prepareContext()`
   * - Performs async render lifecycle (`_prepareContext` -> `_onRender`)
   */
  class MockDialogV2 extends MockApplicationV2 {
    constructor(options = {}) {
      super(options);
      this.element = makeMockElement("dlg-el", { classes: this.options.classes || [] });
      this._lastRenderPromise = null;
    }

    async _prepareContext() {
      if (!Array.isArray(this.options.buttons)) {
        throw new TypeError("DialogV2._prepareContext: this.options.buttons must be an Array");
      }
      calls.dialogPrepareCount++;
      return {
        content: this.options.content || "",
        buttons: this.options.buttons.map(b => ({ ...b }))
      };
    }

    render(opts = {}) {
      // Fail synchronously on invalid options.buttons just like Foundry v13/v14 render pipeline
      if (!Array.isArray(this.options.buttons)) {
        throw new TypeError("DialogV2.render: this.options.buttons must be an Array");
      }
      this.rendered = true;
      calls.renderOpts.push(opts);
      this._lastRenderPromise = (async () => {
        const ctx = await this._prepareContext(opts);
        await this._onRender(ctx, opts);
        return this;
      })();
      return this._lastRenderPromise;
    }

    static async confirm(cfg) {
      calls.confirm = cfg;
      if (cfg.yes?.callback) return cfg.yes.callback(null, null, { element: makeMockElement("confirm-el") });
      return true;
    }

    static async prompt(cfg) {
      calls.prompt = cfg;
      if (cfg.ok?.callback) return cfg.ok.callback(null, null, { element: makeMockElement("prompt-el") });
      return "ok";
    }
  }

  class MockDocumentSheetV2 extends MockApplicationV2 {
    constructor(options = {}) {
      super(options);
      this.document = options.document ?? null;
      this.isEditable = options.editable ?? true;
      const sheetPart = makeMockElement("sheet-part");
      sheetPart.dataset.applicationPart = "sheet";
      this.element._children.length = 0;
      this.element._children.push(sheetPart);
    }
  }

  globalThis.game = { user: { isGM: true } };
  globalThis.CONFIG = { WARHAMMER: { testFlag: true } };
  globalThis.foundry = {
    utils: {
      mergeObject: (a, b) => deepMerge(a, b)
    },
    applications: {
      api: {
        ApplicationV2: MockApplicationV2,
        HandlebarsApplicationMixin: (Base) => class extends Base {},
        DialogV2: MockDialogV2
      },
      sheets: {
        ActorSheetV2: class MockActorSheetV2 extends MockDocumentSheetV2 {},
        ItemSheetV2: class MockItemSheetV2 extends MockDocumentSheetV2 {}
      }
    }
  };

  return {
    calls,
    restore() {
      if (prevFoundry === undefined) delete globalThis.foundry;
      else globalThis.foundry = prevFoundry;
      if (prevGame === undefined) delete globalThis.game;
      else globalThis.game = prevGame;
      if (prevConfig === undefined) delete globalThis.CONFIG;
      else globalThis.CONFIG = prevConfig;
    }
  };
}

test("createWhAppBase адаптирует контракт Application V1 к ApplicationV2", async () => {
  const env = installMockFoundryV2();
  try {
    const { createWhAppBase } = await import("../module/sheets/v2/legacy-app.mjs");
    const WhAppBase = createWhAppBase();
    let listenersEl = null;

    class TestApp extends WhAppBase {
      static get defaultOptions() {
        return {
          ...super.defaultOptions,
          id: "test-app",
          title: "Когитатор",
          template: "systems/warhammer-dbc/templates/apps/test.hbs",
          width: 640,
          classes: ["warhammer-dbc", "wh-holo"]
        };
      }
      async getData() {
        return { rows: [1, 2, 3] };
      }
      activateListeners(el) {
        listenersEl = el;
      }
    }

    assert.equal(TestApp.PARTS.main.template, "systems/warhammer-dbc/templates/apps/test.hbs");
    const app = new TestApp();
    assert.equal(app.title, "Когитатор");
    assert.equal(app.options.position.width, 640);

    const ctx = await app._prepareContext({});
    assert.equal(ctx.baseKey, "base");
    assert.deepEqual(ctx.rows, [1, 2, 3]);

    await app.render(true);
    assert.deepEqual(env.calls.renderOpts.at(-1), { force: true });
    assert.ok(listenersEl);
    assert.equal(typeof listenersEl.find, "function");
  } finally {
    env.restore();
  }
});

test("WhDialog адаптирует Dialog V1 к Foundry v13/v14 DialogV2 через this.options (buttons = Array)", async () => {
  const env = installMockFoundryV2();
  try {
    let renderedEl = null;
    let closedEl = null;
    let okClickedEl = null;

    const dlg = new WhDialog({
      title: "Проверка",
      content: "<p>Контент</p>",
      default: "ok",
      buttons: {
        ok: { icon: '<i class="fa-solid fa-check"></i>', label: "Принять", callback: (html) => { okClickedEl = html; return "done"; } },
        hidden: { label: "Скрыта", condition: false }
      },
      render: (html) => { renderedEl = html; },
      close: (html) => { closedEl = html; }
    }, { width: 480, classes: ["wh-cog"] });

    dlg.render(true);
    await dlg._v2._lastRenderPromise;

    assert.equal(dlg.rendered, true);
    assert.equal(dlg._v2.config, undefined, "Real Foundry DialogV2 stores config on this.options, not this.config");
    assert.equal(dlg._v2.options.window.title, "Проверка");
    assert.equal(Array.isArray(dlg._v2.options.buttons), true);
    assert.equal(dlg._v2.options.buttons.length, 1);
    assert.equal(dlg._v2.options.buttons[0].icon, "fa-solid fa-check");
    assert.equal(dlg._v2.options.buttons[0].default, true);
    assert.equal(renderedEl.id, "dlg-el");

    const btnResult = dlg._v2.options.buttons[0].callback(null, null, dlg._v2);
    assert.equal(btnResult, "done");
    assert.equal(okClickedEl.id, "dlg-el");

    dlg.bringToFront();
    assert.equal(env.calls.bringToFront, 1);
    dlg.setPosition({ left: 120 });
    assert.equal(dlg._v2.position.left, 120);

    await dlg.close();
    assert.equal(closedEl.id, "dlg-el");
    assert.equal(dlg.rendered, false);

    const confRes = await WhDialog.confirm({
      title: "Удалить?",
      yes: (el) => el.id
    });
    assert.equal(confRes, "confirm-el");

    const promptRes = await WhDialog.prompt({
      title: "Ввод",
      callback: (el) => `got:${el.id}`
    });
    assert.equal(promptRes, "got:prompt-el");
  } finally {
    env.restore();
  }
});

test("WhDialog re-render сохраняет Array options.buttons без краша DialogV2 и вызывает close ровно один раз", async () => {
  const env = installMockFoundryV2();
  try {
    let renderCount = 0;
    let closeCount = 0;
    let nextClicked = false;

    const dlg = new WhDialog({
      title: "Шаг 1",
      content: "<p>Первый рендер</p>",
      default: "step1",
      buttons: {
        step1: { label: "Далее", callback: () => "step1" }
      },
      render: () => { renderCount++; },
      close: () => { closeCount++; }
    }, { width: 520 });

    dlg.render(true);
    await dlg._v2._lastRenderPromise;
    assert.equal(renderCount, 1);
    assert.equal(env.calls.dialogPrepareCount, 1);
    assert.equal(Array.isArray(dlg._v2.options.buttons), true);
    assert.equal(dlg._v2.options.buttons[0].action, "step1");

    // Mutate data and trigger V1-style re-render on an already rendered DialogV2
    dlg.data.title = "Шаг 2";
    dlg.data.content = "<p>Повторный рендер</p>";
    dlg.data.default = "finish";
    dlg.data.buttons = {
      back: { label: "Назад", callback: () => "back" },
      finish: { icon: "fa-solid fa-bolt", label: "Завершить", callback: () => { nextClicked = true; return "ok"; } }
    };

    assert.doesNotThrow(() => dlg.render(true));
    await dlg._v2._lastRenderPromise;

    assert.equal(renderCount, 2);
    assert.equal(env.calls.dialogPrepareCount, 2);
    assert.equal(dlg._v2.options.window.title, "Шаг 2");
    assert.equal(dlg._v2.options.content, "<p>Повторный рендер</p>");
    assert.equal(Array.isArray(dlg._v2.options.buttons), true, "Re-render must keep options.buttons as an Array");
    assert.deepEqual(dlg._v2.options.buttons.map(b => b.action), ["back", "finish"]);
    assert.equal(dlg._v2.options.buttons[1].default, true);
    assert.equal(dlg._v2.options.buttons[1].callback(null, null, dlg._v2), "ok");
    assert.equal(nextClicked, true);

    // Calling close() multiple times must invoke legacy `close` callback exactly once
    await dlg.close();
    await dlg.close();
    assert.equal(closeCount, 1);
    assert.equal(dlg.rendered, false);
  } finally {
    env.restore();
  }
});

test("WhActorSheetBase и WhItemSheetBase (LegacySheetMixin) корректно отрабатывают жизненный цикл рендера и закрытия", async () => {
  const env = installMockFoundryV2();
  try {
    const { WhActorSheetBase, WhItemSheetBase } = await import("../module/sheets/v2/legacy-sheet.mjs");

    let actorListenersHtml = null;
    let toObjectCalls = 0;

    class TestActorSheet extends WhActorSheetBase {
      static get defaultOptions() {
        return {
          ...super.defaultOptions,
          classes: ["warhammer-dbc", "sheet", "actor"],
          template: "systems/warhammer-dbc/templates/actor/character-sheet.hbs",
          width: 960,
          height: 820,
          tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "stats" }]
        };
      }
      activateListeners(html) {
        super.activateListeners(html);
        actorListenersHtml = html;
      }
    }

    const mockActor = {
      id: "act01",
      documentName: "Actor",
      type: "character",
      name: "Инквизитор",
      isOwner: true,
      limited: false,
      system: { wounds: { value: 12, max: 14 } },
      items: { contents: [{ toObject: () => ({ name: "Болтер", sort: 10 }) }] },
      effects: { contents: [] },
      getFlag: () => false,
      toObject: () => { toObjectCalls++; return { id: "act01", name: "Инквизитор" }; }
    };

    assert.equal(TestActorSheet.PARTS.sheet.template, "systems/warhammer-dbc/templates/actor/character-sheet.hbs");

    const sheet = new TestActorSheet({ document: mockActor, editable: true });
    assert.equal(sheet.options.position.width, 960);
    assert.equal(sheet.options.position.height, 820);

    // Min-size enforcement on _updatePosition (v0.8.34 small-monitor safe floor: 520x360)
    const clamped = sheet._updatePosition({ width: 100, height: 100 });
    assert.ok(clamped.width >= 520);
    assert.ok(clamped.height >= 360);

    // Header controls for editable Actor
    const actorControls = sheet._getHeaderControls();
    assert.ok(actorControls.some(c => c.action === "syncFromLibraries"));
    assert.ok(actorControls.some(c => c.action === "toggleLockSync"));

    // Lazy V1 getters on getData(): toObject() is deferred and memoized per context
    const rawCtx = sheet.getData();
    assert.equal(toObjectCalls, 0);
    assert.equal(rawCtx.data.name, "Инквизитор");
    assert.equal(rawCtx.data.name, "Инквизитор");
    assert.equal(toObjectCalls, 1);

    // _prepareContext merges base V2 context with legacy getData()
    const ctx = await sheet._prepareContext({});
    assert.equal(ctx.baseKey, "base");
    assert.equal(ctx.actor, mockActor);
    assert.equal(ctx.editable, true);
    assert.equal(ctx.isGM, true);
    assert.equal(ctx.cssClass, "editable");
    assert.equal(ctx.data.name, "Инквизитор");
    assert.equal(ctx.items.length, 1);

    // Force render lifecycle: _onFirstRender sets CSS min-size vars, _onRender invokes activateListeners
    await sheet.render({ force: true });
    assert.equal(sheet.rendered, true);
    assert.ok(sheet.element._styles.get("--wh-min-w"));
    assert.ok(sheet.element._styles.get("--wh-min-h"));
    assert.ok(actorListenersHtml);
    assert.equal(typeof actorListenersHtml.find, "function");

    // Batched non-force renders coalesce and settle cleanly if closed mid-batch
    const p1 = sheet.render({});
    const p2 = sheet.render({});
    await sheet.close();
    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r1, sheet);
    assert.equal(r2, sheet);
    assert.equal(sheet.rendered, false);

    // WhItemSheetBase basic lifecycle
    class TestItemSheet extends WhItemSheetBase {
      static get defaultOptions() {
        return {
          ...super.defaultOptions,
          template: "systems/warhammer-dbc/templates/item/item-sheet.hbs",
          width: 600,
          height: 520
        };
      }
    }
    const mockItem = {
      id: "itm01",
      documentName: "Item",
      type: "weapon",
      name: "Болт-пистолет",
      isOwner: true,
      limited: false,
      system: { damage: "1d10+5" },
      getFlag: () => true,
      toObject: () => ({ id: "itm01", name: "Болт-пистолет" })
    };
    const itemSheet = new TestItemSheet({ document: mockItem, editable: true });
    const itemControls = itemSheet._getHeaderControls();
    assert.equal(itemControls.some(c => c.action === "syncFromLibraries"), false);
    assert.equal(itemControls.some(c => c.action === "toggleLockSync" && c.icon === "fa-solid fa-lock"), true);

    const itemCtx = await itemSheet._prepareContext({});
    assert.equal(itemCtx.item, mockItem);
    assert.equal(itemCtx.system.damage, "1d10+5");

    await itemSheet.render({ force: true });
    assert.equal(itemSheet.rendered, true);
    await itemSheet.close();
    assert.equal(itemSheet.rendered, false);
  } finally {
    env.restore();
  }
});
