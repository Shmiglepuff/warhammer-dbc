// module/sheets/actor/infamy-controller.mjs
// Контроллер полосы Очков Бесчестия / Судьбы / Боли / Мёртвого Могущества.
// Подмешивается в WarhammerCharacterSheet; Демон и Демон-Принц переопределяют геттеры.

import { changeInfamy, restoreInfamy, spendInfamy, spendPain, spendDeadMight, VIRTUE_MIRROR } from "../../apps/infamy-points.mjs";
import { chaosPatronMeta } from "../../constants/chaos-patron.mjs";
import { loyalVirtueByKey } from "../../constants/imperial-faith.mjs";

export const AELDARI_NO_VIRTUE = new Set(["azuriane", "drukhari", "harlequin", "exodite", "ynnari", "corsair"]);

export class InfamyControllerMixin {
  get _infamyEnabled() { return true; }
  get _showPatronPicker() { return true; }
  get _infamyPath() { return "system.fate.value"; }
  get _infamyMax() { return Math.max(0, Number(this.actor.system.fate?.max) || 0); }
  get _infamyShowCounter() { return false; }

  /** Лоялист-персонаж (кроме Аэльдари без Добродетели): Очки Судьбы Книги Трона. */
  get _infamyLoyal() {
    const s = this.actor.system;
    return this.actor.type === "character" && s.alignment === "loyalist" && !AELDARI_NO_VIRTUE.has(s.race);
  }

  get _infamyKey() {
    return this._infamyLoyal
      ? (VIRTUE_MIRROR[this.actor.system.virtue] || "undivided")
      : (this.actor.system.patronGod || "undivided");
  }

  _infamyMeta() {
    if (this._infamyLoyal) {
      const v = loyalVirtueByKey(this.actor.system.virtue) || loyalVirtueByKey("faith");
      return { gc: v.color, gc2: v.gc2, sigil: v.sigil };
    }
    const p = chaosPatronMeta(this._infamyKey);
    return { gc: p.color, gc2: p.gc2, sigil: p.sigil };
  }

  _ipChange(delta) {
    if (this.actor.type === "character" && this.actor.system.race === "ynnari") {
      return changeInfamy(this.actor, "system.deadMight.value", Number(this.actor.system.deadMight?.max) || 0, delta);
    }
    return changeInfamy(this.actor, this._infamyPath, this._infamyMax, delta);
  }

  async _ipRestore() {
    if (this.actor.getFlag("warhammer-dbc", "saintFreeMiracles")) {
      await this.actor.unsetFlag("warhammer-dbc", "saintFreeMiracles");
    }
    if (this.actor.type === "character" && this.actor.system.race === "ynnari") {
      return restoreInfamy(
        this.actor, "system.deadMight.value", Number(this.actor.system.deadMight?.max) || 0,
        { gc: "#b57aff", gc2: "#4b1f6e", sigil: "" }, { loyal: false }
      );
    }
    return restoreInfamy(this.actor, this._infamyPath, this._infamyMax, this._infamyMeta(), { loyal: this._infamyLoyal });
  }

  _ipSpend(abilityKey) {
    if (!abilityKey) return;
    if (this.actor.type === "character" && this.actor.system.race === "drukhari") return spendPain(this.actor, abilityKey);
    if (this.actor.type === "character" && this.actor.system.race === "ynnari") return spendDeadMight(this.actor, abilityKey);
    return spendInfamy(this.actor, abilityKey, {
      godKey: this._infamyKey,
      ipFullPath: this._infamyPath,
      ipMax: this._infamyMax,
      meta: this._infamyMeta(),
      loyal: this._infamyLoyal
    });
  }
}
