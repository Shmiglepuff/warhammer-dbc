// module/apps/chargen/events-combo.mjs
// Тонкий фасад событий DOM, drag-and-drop, фильтров и комбобокса мастера создания персонажа.
// Декомпозирован в pick-helpers, events-click-origin, events-click-build, events-change-input, combo-widget.

import { decorateCogFrame } from "../../sheets/v2/legacy-sheet.mjs";
import { syncTerminalCasing } from "../../ui/cogitator-terminal.mjs";
import { CH, STEPS } from "./constants.mjs";
import { resetAeldariOriginFields, addCustomHomeworldLore, updateTrainingWild } from "./pick-helpers.mjs";
import { handleOriginClick } from "./events-click-origin.mjs";
import { handleBuildClick, handleActClick } from "./events-click-build.mjs";
import { handleCharGenChange, handleCharGenInput } from "./events-change-input.mjs";
import { ensureComboMenu, openCombo, positionCombo, pickCombo, closeCombo, comboKeydown } from "./combo-widget.mjs";

const CLICK_SELECTOR = "[data-go],[data-act],[data-group],[data-race],[data-sub],[data-nav-house],[data-nav-mutation],[data-splice-base],[data-splice-extra],[data-splice-unnat],[data-past],[data-align],[data-virtue],[data-agroup],[data-arch],[data-faith],[data-prayer],[data-miracle],[data-legion],[data-nl-origin],[data-chapter],[data-set],[data-reroll],[data-gear-detail],[data-loy-mind],[data-loy-origin],[data-loy-affil],[data-hw-key],[data-hw-stat],[data-hw-opt],[data-hw-skill],[data-hw-talent],[data-hw-lore],[data-hw-lore-rm],[data-gp-kind],[data-gp-add],[data-gp-del],[data-upg-pool],[data-upg-kind],[data-upg-add],[data-upg-del],[data-sgp-pool],[data-sgp-kind],[data-sgp-add],[data-sgp-del],[data-wrack-upg],[data-eld-char],[data-eld-skill],[data-apt],[data-apt-rm],[data-apt-preset],[data-apt-swap],[data-aspir-roll],[data-aspir-clear],[data-aspir-choice],[data-div-up],[data-div-down],[data-div-talent],.cg-pool .cg-val,[data-char],[data-path],[data-pgroup],[data-pgrade],[data-pdel],[data-path-active],[data-ael-tab],[data-dr-fcat],[data-ael-world],[data-ael-band],[data-dr-dist],[data-dr-fac],[data-hq-masque],[data-hq-role],[data-ex-world],[data-solar-brother],[data-nec-tab],[data-nec-dynasty],[data-nec-subrace],[data-nec-chassis],[data-nec-echo],[data-nec-maynarkh],[data-nec-quirk],[data-nec-principle],[data-nec-disc],[data-char-mode],[data-pb-dec],[data-pb-inc],[data-shift-clear],[data-xp-preset],[data-fate-val],[data-he-unnat-mode],[data-he-psy],[data-free-talent-tab],[data-skill-upgrade],[data-gear-ex-toggle],[data-gear-ex-inc],[data-gear-ex-dec]";

export class CharGenEventsComboMixin {
  _bindEvents() {
    const el = this.element;
    el.addEventListener("click", ev => { void this._onClick(ev); });
    el.addEventListener("change", ev => { void this._onChange(ev); });
    el.addEventListener("keydown", ev => {
      if (this._comboKeydown(ev)) return;
      if (ev.key === "Enter" && ev.target.matches?.("[data-hw-lore-custom]")) {
        ev.preventDefault();
        this._addCustomHomeworldLore();
        return;
      }
      const typing = ev.target.closest?.("input, textarea, select, button, a, summary, [contenteditable]");
      if ((ev.key === "Enter" && !typing && !ev.shiftKey) || (ev.altKey && ev.key === "ArrowRight")) {
        ev.preventDefault();
        const vis = this._visibleSteps();
        if (this.S.step === vis[vis.length - 1]) { if (this._firstBlocked() < 0) this._create(); }
        else if (!this._blocker(this.S.step)) this._go(this._stepDir(1));
      } else if (ev.altKey && ev.key === "ArrowLeft") {
        ev.preventDefault();
        this._go(this._stepDir(-1));
      }
    });
    el.addEventListener("focusin", ev => {
      const combo = ev.target.closest?.(".cg-combo");
      if (combo && ev.target.matches("input")) this._openCombo(combo);
    });
    el.addEventListener("pointerdown", ev => {
      if (ev.target.closest?.(".cg-combo-menu")) return;
      const btn = ev.target.closest?.("[data-combo-toggle]");
      if (btn) {
        ev.preventDefault();
        const combo = btn.closest(".cg-combo");
        if (this._comboEl === combo && this._comboMenu?.classList.contains("open")) this._closeCombo();
        else { combo?.querySelector("input")?.focus(); this._openCombo(combo, { showAll: true }); }
        return;
      }
      if (!ev.target.closest?.(".cg-combo")) this._closeCombo();
    });
    el.addEventListener("scroll", () => { if (this._comboEl) this._positionCombo(); }, { capture: true, passive: true });
    el.addEventListener("pointerover", ev => {
      const card = ev.target.closest?.("[data-gear-detail]");
      if (card && !card.contains(ev.relatedTarget)) this._showGearDetail(card.dataset.gearDetail);
    });
    el.addEventListener("input", ev => {
      if (ev.target.matches("[data-name]")) {
        this.S.name = ev.target.value;
        for (const other of this.element.querySelectorAll("[data-name]")) if (other !== ev.target) other.value = ev.target.value;
        this._saveDraft();
      }
      this._onInput(ev);
    });
    el.addEventListener("dragstart", ev => {
      const v = ev.target.closest?.("[data-vi][draggable]"); if (!v) return;
      ev.dataTransfer.setData("text/plain", v.dataset.vi); ev.dataTransfer.effectAllowed = "move";
      v.classList.add("dragging");
    });
    el.addEventListener("dragend", ev => ev.target.closest?.(".dragging")?.classList.remove("dragging"));
    el.addEventListener("dragover", ev => {
      const t = ev.target.closest?.("[data-char], [data-pool]"); if (!t) return;
      ev.preventDefault(); el.querySelectorAll(".drop").forEach(x => x !== t && x.classList.remove("drop")); t.classList.add("drop");
    });
    el.addEventListener("dragleave", ev => ev.target.closest?.(".drop")?.classList.remove("drop"));
    el.addEventListener("drop", ev => {
      const t = ev.target.closest?.("[data-char], [data-pool]"); if (!t) return;
      ev.preventDefault();
      const raw = ev.dataTransfer.getData("text/plain").trim();
      if (!raw) return;
      const vi = Number(raw);
      const vals = this.S.sets?.[this.S.active]?.vals || [];
      if (!Number.isInteger(vi) || vi < 0 || vi >= vals.length) return;
      if (t.dataset.char) this._assign(t.dataset.char, vi);
      else { const k = CH.find(c => this.S.assign[c] === vi); if (k) delete this.S.assign[k]; }
      this.render();
    });
  }

  _afterRender() {
    decorateCogFrame(this.element, "+++ ДАННЫЕ ОСВЯЩЕНЫ ЛИТАНИЕЙ ЦЕЛОСТНОСТИ +++");
    syncTerminalCasing(this.element, { actor: this.actor, activeTab: STEPS[this.S.step]?.key || "origin" });
    this._saveDraft();
    this._prewarm();
    if (STEPS[this.S.step].key === "chars" && this.S.charMode !== "pointbuy" && !this.S.rolled) this._animateRoll();
    for (const input of this.element.querySelectorAll("[data-gear-search]")) {
      const q = input.value.trim().toLocaleLowerCase("ru");
      if (!q) continue;
      const request = input.closest(".cg-gear-request");
      for (const option of request?.querySelectorAll(".cg-gear-option") || []) {
        option.hidden = !option.dataset.search.includes(q);
      }
    }
    for (const input of this.element.querySelectorAll("[data-psy-search], [data-tech-search], [data-ael-search], [data-free-talent-search], [data-hw-search], [data-arch-search]")) {
      if (input.value.trim()) this._onInput({ target: input });
    }
  }

  _resetAeldariOriginFields(opts = {}) { return resetAeldariOriginFields(this.S, opts); }
  _addCustomHomeworldLore() { return addCustomHomeworldLore(this); }
  _updateTrainingWild(input) { return updateTrainingWild(this, input); }

  async _onClick(ev) {
    try {
      const t = ev.target.closest(CLICK_SELECTOR);
      if (!t || !this.element.contains(t)) return;
      if (t.matches?.('input[type="checkbox"]')) return;
      const d = t.dataset;
      if (await handleBuildClick(this, t, d, ev)) return;
      if (await handleOriginClick(this, t, d)) return;
      await handleActClick(this, d);
    } catch (err) {
      console.error("warhammer-dbc | CharGen _onClick:", err);
      ui.notifications?.error("Мастер создания: ошибка обработки действия (см. консоль F12).");
    }
  }

  async _onChange(ev) {
    try {
      await handleCharGenChange(this, ev);
    } catch (err) {
      console.error("warhammer-dbc | CharGen _onChange:", err);
      ui.notifications?.error("Мастер создания: ошибка обновления поля (см. консоль F12).");
    }
  }

  _onInput(ev) { return handleCharGenInput(this, ev); }

  _ensureComboMenu() { return ensureComboMenu(this); }
  _openCombo(combo, opts) { return openCombo(this, combo, opts); }
  _positionCombo() { return positionCombo(this); }
  _pickCombo(val) { return pickCombo(this, val); }
  _closeCombo() { return closeCombo(this); }
  _comboKeydown(ev) { return comboKeydown(this, ev); }
}
