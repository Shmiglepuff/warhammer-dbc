// module/sheets/demon-prince-sheet.mjs
// Тонкий фасад листа Демон-Принца: Фавор, Дары, Возвышение и манифестация (~65 КБ)
// подгружаются лениво из ./demon-prince/runtime.mjs при первом открытии листа.

import { WarhammerCharacterSheet } from "./actor-sheet.mjs";
import { daemonSigilMeta } from "../constants/demon-core.mjs";

let _dpRt = null;
let _dpRtPromise = null;

async function _ensureDemonPrinceRuntime(SheetClass) {
  if (_dpRt) {
    _dpRt.attachDemonPrinceMixins(SheetClass);
    return _dpRt;
  }
  if (!_dpRtPromise) {
    _dpRtPromise = import("./demon-prince/runtime.mjs")
      .then(m => {
        _dpRt = m;
        m.attachDemonPrinceMixins(SheetClass);
        return m;
      })
      .catch(err => {
        _dpRtPromise = null;
        throw err;
      });
  }
  return _dpRtPromise;
}

export class WarhammerDemonPrinceSheet extends WarhammerCharacterSheet {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["warhammer-dbc", "sheet", "actor", "demon-prince", "wh-holo", "wh-dp"],
      template: "systems/warhammer-dbc/templates/actor/demon-prince-sheet.hbs",
      width: 1080,
      height: 920,
      tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "stats" }]
    });
  }

  get _showPatronPicker()  { return false; }
  get _infamyPath()        { return "system.dp.ip"; }
  get _infamyMax()         { return Math.max(0, this.actor.system.characteristics?.inf?.bonus ?? 0); }
  get _infamyShowCounter() { return true; }
  get _infamyKey()         { return this.actor.system.allegiance || "undivided"; }

  _infamyMeta() {
    const g = daemonSigilMeta(this._infamyKey);
    return { gc: g.color, gc2: g.gc2, sigil: g.sigil };
  }

  async _prepareContext(options) {
    await _ensureDemonPrinceRuntime(this.constructor);
    return super._prepareContext(options);
  }

  async getData(options = {}) {
    const rtP = _ensureDemonPrinceRuntime(this.constructor);
    const context = await super.getData(options);
    const rt = await rtP;
    return rt.buildDemonPrinceContext(this, context);
  }

  activateListeners(html) {
    super.activateListeners(html);
    if (_dpRt) {
      _dpRt.activateDemonPrinceListeners(this, html);
    } else {
      _ensureDemonPrinceRuntime(this.constructor)
        .then(rt => { if (this.rendered) rt.activateDemonPrinceListeners(this, html); })
        .catch(err => console.error("warhammer-dbc | demon-prince runtime:", err));
    }
  }
}
