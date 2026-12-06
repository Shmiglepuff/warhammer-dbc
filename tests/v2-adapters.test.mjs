import test from "node:test";
import assert from "node:assert/strict";
import { WhDialog } from "../module/helpers/dialog.mjs";

function installMockFoundryV2() {
  const prevFoundry = globalThis.foundry;
  const calls = { renderOpts: [], bringToFront: 0, confirm: null, prompt: null };

  class MockApplicationV2 {
    constructor(options = {}) {
      this.options = this._initializeApplicationOptions(options);
      this.rendered = false;
      this.element = {
        classList: { contains: () => false },
        querySelector: () => ({ querySelectorAll: () => [] })
      };
    }
    _initializeApplicationOptions(opts = {}) {
      return opts;
    }
    async _prepareContext() {
      return { baseKey: "base" };
    }
    async _onRender() {}
    render(opts) {
      this.rendered = true;
      calls.renderOpts.push(opts);
      return this;
    }
    async close() {
      this.rendered = false;
      return this;
    }
    bringToFront() {
      calls.bringToFront++;
      return this;
    }
  }

  class MockDialogV2 {
    constructor(config = {}) {
      this.config = config;
      this.rendered = false;
      this.element = { id: "dlg-el" };
      this.position = { ...(config.position || {}) };
    }
    render(opts) {
      this.rendered = true;
      calls.renderOpts.push(opts);
      return this;
    }
    async _onRender() {}
    bringToFront() {
      calls.bringToFront++;
    }
    setPosition(pos) {
      Object.assign(this.position, pos);
    }
    async close() {
      this.rendered = false;
    }
    static async confirm(cfg) {
      calls.confirm = cfg;
      if (cfg.yes?.callback) return cfg.yes.callback(null, null, { element: { id: "confirm-el" } });
      return true;
    }
    static async prompt(cfg) {
      calls.prompt = cfg;
      if (cfg.ok?.callback) return cfg.ok.callback(null, null, { element: { id: "prompt-el" } });
      return "ok";
    }
  }

  globalThis.foundry = {
    utils: {
      mergeObject: (a, b) => ({
        ...a,
        ...b,
        window: { ...(a.window || {}), ...(b.window || {}) },
        position: { ...(a.position || {}), ...(b.position || {}) }
      })
    },
    applications: {
      api: {
        ApplicationV2: MockApplicationV2,
        HandlebarsApplicationMixin: (Base) => class extends Base {},
        DialogV2: MockDialogV2
      },
      sheets: {
        ActorSheetV2: class {},
        ItemSheetV2: class {}
      }
    }
  };

  return {
    calls,
    restore() {
      if (prevFoundry === undefined) delete globalThis.foundry;
      else globalThis.foundry = prevFoundry;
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

    app.render(true);
    assert.deepEqual(env.calls.renderOpts.at(-1), { force: true });

    await app._onRender(ctx, {});
    assert.ok(listenersEl);
  } finally {
    env.restore();
  }
});

test("WhDialog адаптирует Dialog V1 (render/buttons/close/bringToFront/confirm/prompt) к DialogV2", async () => {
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
    assert.equal(dlg.rendered, true);
    assert.equal(dlg._v2.config.window.title, "Проверка");
    assert.equal(dlg._v2.config.buttons.length, 1);
    assert.equal(dlg._v2.config.buttons[0].icon, "fa-solid fa-check");
    assert.equal(dlg._v2.config.buttons[0].default, true);

    await dlg._v2._onRender({}, {});
    assert.equal(renderedEl.id, "dlg-el");

    const btnResult = dlg._v2.config.buttons[0].callback(null, null, dlg._v2);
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
