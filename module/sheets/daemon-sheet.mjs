// module/sheets/daemon-sheet.mjs
// Тонкий фасад листа демона: тяжёлая логика, дары, локусы и автоматизация (~110 КБ)
// подгружаются лениво из ./daemon/runtime.mjs при первом открытии листа демона.

import { WarhammerCharacterSheet } from "./actor-sheet.mjs";
import { daemonSigilMeta } from "../constants/demon-core.mjs";

let _daemonRt = null;
let _daemonRtPromise = null;

async function _ensureDaemonRuntime(SheetClass) {
  if (_daemonRt) {
    _daemonRt.attachDaemonMixins(SheetClass);
    return _daemonRt;
  }
  if (!_daemonRtPromise) {
    _daemonRtPromise = import("./daemon/runtime.mjs")
      .then(m => {
        _daemonRt = m;
        m.attachDaemonMixins(SheetClass);
        return m;
      })
      .catch(err => {
        _daemonRtPromise = null;
        throw err;
      });
  }
  return _daemonRtPromise;
}

export class WarhammerDaemonSheet extends WarhammerCharacterSheet {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["warhammer-dbc", "sheet", "actor", "daemon", "wh-holo", "wh-daemon"],
      template: "systems/warhammer-dbc/templates/actor/daemon-sheet.hbs",
      width: 1060,
      height: 920,
      tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "stats" }]
    });
  }

  // Очки Бесчестия Герольдов / Высших демонов (Книга Хаоса, стр. 26: Inf.b, без Чудесного Спасения от изгнания).
  get _infamyEnabled()     { return ["herald", "greater", "prince", "lord"].includes(this.actor.system.rank); }
  get _infamyPath()        { return "system.infamyPoints"; }
  get _infamyMax()         { return Math.max(1, Number(this.actor.system.characteristics?.inf?.bonus) || 0); }
  get _infamyShowCounter() { return true; }
  get _infamyLoyal()       { return false; }
  get _infamyKey()         { return this.actor.system.allegiance || "undivided"; }
  get _showPatronPicker()  { return false; }

  _infamyMeta() {
    const a = daemonSigilMeta(this._infamyKey);
    return { gc: a.color, gc2: a.gc2, sigil: a.sigil };
  }

  async _prepareContext(options) {
    await _ensureDaemonRuntime(this.constructor);
    return super._prepareContext(options);
  }

  async getData(options = {}) {
    const rtP = _ensureDaemonRuntime(this.constructor);
    const context = await super.getData(options);
    const rt = await rtP;
    return rt.buildDaemonContext(this, context);
  }

  activateListeners(html) {
    super.activateListeners(html);
    if (_daemonRt) {
      _daemonRt.activateDaemonListeners(this, html);
    } else {
      _ensureDaemonRuntime(this.constructor)
        .then(rt => { if (this.rendered) rt.activateDaemonListeners(this, html); })
        .catch(err => console.error("warhammer-dbc | daemon runtime:", err));
    }
  }
}
