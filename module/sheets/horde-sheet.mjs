// module/sheets/horde-sheet.mjs
// Тонкий фасад листа Орды: боевой диалог и слушатели (~25 КБ) подгружаются лениво
// из ./horde/runtime.mjs при первом открытии листа Орды.

import { WhActorSheetBase } from "./v2/legacy-sheet.mjs";

export const HORDE_FALLBACK_IMG = "systems/warhammer-dbc/assets/rogue-trader/icons/rt-horde-swarm.webp";

let _hordeRt = null;
let _hordeRtPromise = null;

async function _ensureHordeRuntime(SheetClass) {
  if (_hordeRt) {
    _hordeRt.attachHordeMixins(SheetClass);
    return _hordeRt;
  }
  if (!_hordeRtPromise) {
    _hordeRtPromise = import("./horde/runtime.mjs")
      .then(m => {
        _hordeRt = m;
        m.attachHordeMixins(SheetClass);
        return m;
      })
      .catch(err => {
        _hordeRtPromise = null;
        throw err;
      });
  }
  return _hordeRtPromise;
}

export class WarhammerHordeSheet extends WhActorSheetBase {

  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["warhammer-dbc", "sheet", "actor", "horde", "wh-holo"],
      template: "systems/warhammer-dbc/templates/actor/horde-sheet.hbs",
      width: 980, height: 760, resizable: true,
      tabs: [{ navSelector: ".horde-tabs", contentSelector: ".horde-body", initial: "battle" }]
    });
  }

  async _prepareContext(options) {
    await _ensureHordeRuntime(this.constructor);
    return super._prepareContext(options);
  }

  async getData(options) {
    const [context, rt] = await Promise.all([super.getData(options), _ensureHordeRuntime(this.constructor)]);
    return rt.buildHordeContext(this, context);
  }

  activateListeners(html) {
    super.activateListeners(html);
    if (_hordeRt) {
      _hordeRt.activateHordeListeners(this, html);
    } else {
      _ensureHordeRuntime(this.constructor)
        .then(rt => { if (this.rendered) rt.activateHordeListeners(this, html); })
        .catch(err => console.error("warhammer-dbc | horde runtime:", err));
    }
  }

  async _magChange(dMag, dPsych) {
    const s = this.actor.system;
    const start = Number(s.magnitude?.start) || 0;
    const cur   = Number(s.magnitude?.value) || 0;
    const psych = Number(s.psychDamage) || 0;
    let effMag   = dMag;
    let effPsych = dPsych;
    // Психологический урон не может превысить остаток Магнитуды (иначе лечение психоурона регенерирует Магнитуду сверх потерь).
    if (dPsych > 0 && dMag < 0) {
      effPsych = Math.min(dPsych, cur);
    }
    // Снятие психологического урона восстанавливает Магнитуду только в пределах имеющегося psychDamage.
    if (dPsych < 0) {
      const healed = Math.min(psych, -dPsych);
      if (healed <= 0) return;
      effPsych = -healed;
      effMag   = dMag > 0 ? Math.min(dMag, healed) : dMag;
    }
    const newVal   = Math.max(0, cur + effMag);
    const cap = start > 0 ? start : Infinity;
    const clamped  = Math.min(newVal, cap);
    const newPsych = Math.max(0, psych + effPsych);
    await this.actor.update({ "system.magnitude.value": clamped, "system.psychDamage": newPsych });
  }

  async _hordeAttackDialog(itemId) {
    const rt = await _ensureHordeRuntime(this.constructor);
    return rt.HordeRuntimeMethods.prototype._hordeAttackDialog.call(this, itemId);
  }

  async _rollChar(key) {
    const rt = await _ensureHordeRuntime(this.constructor);
    return rt.HordeRuntimeMethods.prototype._rollChar.call(this, key);
  }

  async _magReset() {
    const rt = await _ensureHordeRuntime(this.constructor);
    return rt.HordeRuntimeMethods.prototype._magReset.call(this);
  }
}
