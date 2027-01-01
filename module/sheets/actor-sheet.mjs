// module/sheets/actor-sheet.mjs — тонкий фасад листа персонажа: рендер, getData, слушатели.
// Контекст вкладок вынесен в module/sheets/actor/*.mjs, методы — в module/sheets/character/*.mjs,
// рантайм-хелперы, поповер и ленивые миксины — в module/sheets/actor-sheet-runtime.mjs.

import { wireEngine } from "../loyalists/engine.mjs";
import { servitorBase } from "../mechanicum/servitor-bases.mjs";
import { wireCoreEngines } from "../automation/apps/elite-hub/sheet-panel.mjs";
import { handleStaleChunkError } from "../helpers/chunk-guard.mjs";
import { fatiguePenaltyForActor } from "../data/derived/character.mjs";
export { fatiguePenaltyForActor };
import { ensureActorTabTemplate, ensureCharacterCoreTemplates } from "../helpers/template-loader.mjs";
import { ensureStyle, ensureActorTabStyle } from "../helpers/lazy-css.mjs";
import { buildGetData } from "./sheet-helpers.mjs";
import { WhActorSheetBase, wrapLegacyDom } from "./v2/legacy-sheet.mjs";
import { closeContextMenu } from "./v2/dom-compat.mjs";
import { applyOriginFactionsContext } from "./actor/context-origin-factions.mjs";
import { applyVitalsSensorsContext } from "./actor/context-vitals-sensors.mjs";
import { InfamyControllerMixin } from "./actor/infamy-controller.mjs";
import { SAFE_VIEW_SELECTOR, needContextBlock, needListener, resolveTabNeed, tabNeedsDraggableItems } from "./actor/lazy-tabs.mjs";
import { registerRelationsRefresher, unregisterRelationsRefresher } from "../apps/relations/boot.mjs";
import { RollMixin } from "./character/rolls.mjs";
import { applyMixins, splitTopLevel } from "./character/shared.mjs";
import { wireElitePanel } from "./character/elite-panel-controls.mjs";
import { bindGeneral } from "./character/listeners/general.mjs";
import { bindAdvance } from "./character/listeners/advance.mjs";
import { bindPaths } from "./character/listeners/paths.mjs";
import { bindPowers } from "./character/listeners/powers.mjs";
import { bindItems } from "./character/listeners/items.mjs";
import { bindConditions, bindConditionsUI } from "./character/listeners/conditions.mjs";
import { bindActiveBuffs, bindActiveBuffsUI } from "./character/listeners/active-buffs.mjs";
import { bindCombat } from "./character/listeners/combat.mjs";
import { bindMinions, bindMinionsUI } from "./character/listeners/minions.mjs";
import {
  normalizeSubmitRaceData,
  handleSheetDropItem,
  handleSheetDropActor,
  resolveOtherTargetActor,
  applySheetThemeClasses,
  cleanupFatePopover,
  syncFatePopoverDom,
  bindFatePopover,
  installCharacterLazyMixins
} from "./actor-sheet-runtime.mjs";

function bindRelationsUI(html) {
  const relRoot = html?.[0] ?? html;
  relRoot?.querySelectorAll?.("[data-rel-act='graph']").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      import("../apps/relations-graph.mjs").then(m => m.openRelationsGraph({ focusActorId: this.actor.id, onlyFocusCircle: true }));
    });
  });
  if (relRoot?.querySelector?.(".rel-tab, .rel-flt, .rel-card-open, [data-rel-act='graph-edge']")) {
    import("./character/listeners/relations.mjs")
      .then(m => m.bindRelationsUI.call(this, html))
      .catch(err => console.error("warhammer-dbc | bindRelationsUI:", err));
  }
}

export class WarhammerCharacterSheet extends WhActorSheetBase {

  static SAFE_VIEW_SELECTOR = SAFE_VIEW_SELECTOR;

  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["warhammer-dbc", "sheet", "actor", "character", "wh-holo"],
      template: "systems/warhammer-dbc/templates/actor/character-sheet.hbs",
      width: 1140, height: 940,
      tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "stats" }]
    });
  }

  _savedScrollTops = {};
  _geneSeedOpen = false;
  _combatCollapse = { stance: false, tech: false };
  _gearCollapse = {};
  _gearHostCollapse = new Set();
  _wizardPrompted = false;

  _saveScrollPositions() {
    const root = this.element;
    if (!(root instanceof HTMLElement)) return;
    root.querySelectorAll(".sheet-body, .skills-advance-scroll").forEach((el, i) => {
      this._savedScrollTops[i] = el.scrollTop;
    });
  }

  _restoreScrollPositions() {
    const root = this.element;
    if (!(root instanceof HTMLElement)) return;
    root.querySelectorAll(".sheet-body, .skills-advance-scroll").forEach((el, i) => {
      if (this._savedScrollTops[i] !== undefined) el.scrollTop = this._savedScrollTops[i];
    });
  }

  async _prepareContext(options) {
    this._saveScrollPositions();
    return super._prepareContext(options);
  }

  _applyGearHostCollapse(html, hid) {
    const collapsed = !!this._gearHostCollapse?.has(hid);
    html.find(`.gear-modsub-row[data-host-id="${hid}"]`).css("display", collapsed ? "none" : "");
    if (collapsed) html.find(`.ability-detail-row[data-host-id="${hid}"]`).css("display", "none");
    html.find(`.gear-mods-toggle[data-host-id="${hid}"]`).toggleClass("collapsed", collapsed);
  }

  // ── getData ───────────────────────────────────────────────────────────────

  async getData(options = {}) {
    const context = super.getData();
    const system  = this.actor.system;
    const { whTabOn, tabNeed } = resolveTabNeed(this, options);
    context.whTabOn = whTabOn;
    context.servitorBase = servitorBase(this.actor);
    if (context.servitorBase && whTabOn.cogitator) await ensureActorTabTemplate("cogitator");
    context.canCreateServitor = !!globalThis.game?.user?.can?.("ACTOR_CREATE");
    context.svgUid = String(this.actor.uuid || this.actor.id || "x").replace(/[^A-Za-z0-9_-]/g, "-");

    const isChar = this.actor.type === "character";
    const hasItems = (this.actor.items?.size ?? this.actor.items?.length ?? 0) > 0;
    const isBlankCharacter = isChar
      && !this.actor.getFlag("warhammer-dbc", "setupDone")
      && !this.actor.getFlag("warhammer-dbc", "bestiary")
      && !system.race
      && !system.archetype
      && !hasItems;
    if (this.isEditable && isBlankCharacter) {
      context.setupWelcome = {
        title: "Зарегистрировать нового персонажа",
        description: "Мастер проведёт через выбор мировоззрения, расы, архетипа, склонностей и снаряжения, а затем автоматически заполнит лист.",
        icon: "fa-user-plus",
        buttonClass: "char-wizard-btn",
        buttonIcon: "fa-wand-magic-sparkles",
        buttonLabel: "Открыть мастер создания",
        hint: "Позже мастер и выбор элитного архетипа доступны на вкладке «Способности»."
      };
    }

    Object.assign(context, buildGetData(this.actor, tabNeed));
    await applyOriginFactionsContext(this, context, tabNeed);
    applyVitalsSensorsContext(this, context, tabNeed);
    if (this.actor.type !== "horde" && needContextBlock(tabNeed, "relations")) {
      const [, relCtxMod] = await Promise.all([ensureStyle("relations"), import("./actor/relations-context.mjs")]);
      context.relations = relCtxMod.buildRelationsContext(this.actor, this);
    }
    return context;
  }

  async _processSubmitData(event, form, submitData, options) {
    const prevSub = String(this.actor.system?.subrace || "");
    const { nextSub } = normalizeSubmitRaceData(this.actor, submitData);
    const res = await super._processSubmitData(event, form, submitData, options);
    if (nextSub !== undefined && nextSub !== prevSub && this.actor?.type === "character") {
      const { applySubraceChange } = await import("./character/subrace-apply.mjs");
      await applySubraceChange(this, prevSub, nextSub);
    }
    return res;
  }

  async _onDropItem(event, data) {
    return handleSheetDropItem(this, event, data);
  }

  async _onDropActor(event, data) {
    return handleSheetDropActor(this, event, data);
  }

  // ── Вспомогательные методы ────────────────────────────────────────────────

  _getFatiguePenalty(charKey) {
    return fatiguePenaltyForActor(this.actor, charKey, {
      nightFlag: globalThis.canvas?.scene?.getFlag?.("warhammer-dbc", "night")
    });
  }

  _resolveOtherTargetActor() {
    return resolveOtherTargetActor(this);
  }

  _applyThemeClasses() {
    applySheetThemeClasses(this);
  }

  // ── Ленивая достройка вкладок ─────────────────────────────────────────────

  async _hydrateLazyTab(pane, tab) {
    if (!pane || pane.dataset.hydrating || this.actor.type !== "character") {
      if (this.actor.type !== "character") this.render({ force: true });
      return;
    }
    const tpl = `systems/warhammer-dbc/templates/actor/parts/tab-${tab}.hbs`;
    pane.dataset.hydrating = "1";
    try {
      await Promise.all([ensureCharacterCoreTemplates(), ensureActorTabTemplate(tab), ensureActorTabStyle(tab)]);
      const ctx = await this.getData({ onlyTab: tab });
      const htmlStr = await foundry.applications.handlebars.renderTemplate(tpl, ctx);
      if (!pane.isConnected) return;
      const tmp = document.createElement("template");
      tmp.innerHTML = htmlStr.trim();
      const next = tmp.content.firstElementChild;
      if (!next) { this.render({ force: true }); return; }
      if (this._legacyTabs?.primary === tab) next.classList.add("active");
      pane.replaceWith(next);
      this._bindTabListeners(wrapLegacyDom(next), tab);
      if (!this.isEditable) {
        next.querySelectorAll("input, select, textarea, button").forEach(el => {
          if (el.matches(SAFE_VIEW_SELECTOR)) return;
          el.disabled = true;
        });
        this._unlockSafeViewControls(next);
      }
    } catch (e) {
      console.error(`Warhammer DBC | Ленивая вкладка «${tab}»:`, e);
      delete pane.dataset.hydrating;
      this.render({ force: true });
    }
  }

  /** Точечная перерисовка одной открытой вкладки персонажа без пересоздания шапки и всего листа. */
  async refreshTabPart(tab = this._legacyTabs?.primary || "stats") {
    if (!this.rendered || !this.element || this.actor.type !== "character") return false;
    const pane = this.element.querySelector(`.sheet-body > .tab[data-tab="${tab}"]`);
    if (!pane) return false;
    const prevTop = pane.scrollTop;
    const tpl = `systems/warhammer-dbc/templates/actor/parts/tab-${tab}.hbs`;
    await Promise.all([ensureCharacterCoreTemplates(), ensureActorTabTemplate(tab), ensureActorTabStyle(tab)]);
    const ctx = await this.getData({ onlyTab: tab });
    const htmlStr = await foundry.applications.handlebars.renderTemplate(tpl, ctx);
    if (!pane.isConnected) return false;
    const tmp = document.createElement("template");
    tmp.innerHTML = htmlStr.trim();
    const next = tmp.content.firstElementChild;
    if (!next) return false;
    if (this._legacyTabs?.primary === tab) next.classList.add("active");
    pane.replaceWith(next);
    next.scrollTop = prevTop;
    this._bindTabListeners(wrapLegacyDom(next), tab);
    if (!this.isEditable) {
      next.querySelectorAll("input, select, textarea, button").forEach(el => {
        if (el.matches(SAFE_VIEW_SELECTOR)) return;
        el.disabled = true;
      });
      this._unlockSafeViewControls(next);
    }
    return true;
  }

  _mountNightTab(root) {
    const host = root instanceof HTMLElement ? root : root?.[0];
    const nlRoot = host?.querySelector?.('.tab[data-tab="night"] > .nlt-root, .nlt-tab > .nlt-root');
    if (!nlRoot || nlRoot.dataset.nlMounted) return;
    nlRoot.dataset.nlMounted = "1";
    this._nightTabRendered = true;
    Promise.all([ensureStyle("nightlords"), import("../nightlords/tab.mjs")])
      .then(([, m]) => { if (nlRoot.isConnected) return m.renderNightTab(this, nlRoot); })
      .catch(e => { delete nlRoot.dataset.nlMounted; console.error("warhammer-dbc | вкладка НОЧЬ", e); });
  }

  _mountNecronTab(root) {
    const host = root instanceof HTMLElement ? root : root?.[0];
    const ncrRoot = host?.querySelector?.('.tab[data-tab="necron"] > .ncr-root, .ncr-tab > .ncr-root');
    if (!ncrRoot || ncrRoot.dataset.ncrMounted) return;
    ncrRoot.dataset.ncrMounted = "1";
    this._necronTabRendered = true;
    Promise.all([ensureActorTabStyle("necron"), import("../necrons/tab.mjs")])
      .then(([, m]) => { if (ncrRoot.isConnected) return m.mountNecronTab(this, ncrRoot); })
      .catch(e => { delete ncrRoot.dataset.ncrMounted; console.error("warhammer-dbc | вкладка ГРОБНИЦА/НЕКРОКУЗНЯ", e); });
  }

  _onLegacyTabChange(tab, group) {
    if (group === "primary") {
      ensureActorTabStyle(tab).catch?.(() => {});
      if (tab === "night") this._mountNightTab(this.element);
      if (tab === "necron") this._mountNecronTab(this.element);
    }
  }

  // ── Слушатели ─────────────────────────────────────────────────────────────

  activateListeners(html) {
    requestAnimationFrame(() => { this._restoreScrollPositions(); });
    super.activateListeners(html);

    if (this._legacyTabs?.primary === "night") this._mountNightTab(html);
    if (this._legacyTabs?.primary === "necron") this._mountNecronTab(html);

    this._bindFatePopover(html);
    if (this.isEditable) {
      const poolOf = (el) => el?.dataset?.pool || el?.closest?.("[data-pool]")?.dataset?.pool || "";
      html.find(".dp-ip-minus").click(ev => {
        ev.preventDefault(); ev.stopPropagation();
        this._fateMenuOpen = true;
        this._ipChange(-1, poolOf(ev.currentTarget));
      });
      html.find(".dp-ip-plus").click(ev => {
        ev.preventDefault(); ev.stopPropagation();
        this._fateMenuOpen = true;
        this._ipChange(+1, poolOf(ev.currentTarget));
      });
      html.find(".dp-ip-restore").click(ev => {
        ev.preventDefault(); ev.stopPropagation();
        this._fateMenuOpen = true;
        this._ipRestore(poolOf(ev.currentTarget));
      });
      html.find(".dp-ip-spend[data-ability]").click(ev => {
        ev.preventDefault(); ev.stopPropagation();
        const pool = poolOf(ev.currentTarget);
        const ability = ev.currentTarget.dataset.ability;
        if (!ev.currentTarget.classList.contains("cg-dm-quick")) {
          this._fateMenuOpen = false;
          this._syncFatePopoverDom();
        }
        this._ipSpend(ability, pool);
      });
    }

    this._applyThemeClasses();
    if (!this._onRelationsSync) {
      this._onRelationsSync = () => {
        // Не перерисовываем лист персонажа на правках связей, если вкладка «Связи» сейчас не открыта.
        if (this.rendered && this._legacyTabs?.primary === "relations") {
          this.render();
        }
      };
    }
    registerRelationsRefresher(this._onRelationsSync);
    this._bindTabListeners(html);
  }

  _cleanupFatePopover() {
    cleanupFatePopover(this);
  }

  _syncFatePopoverDom() {
    syncFatePopoverDom(this);
  }

  _bindFatePopover(html) {
    bindFatePopover(this, html);
  }

  _cleanupNavEye() {
    if (this._navEyeCancel) {
      this._navEyeCancel();
      this._navEyeCancel = null;
    }
    if (this._navEyeHandler) {
      const target = this._navEyeTarget || (this.element instanceof HTMLElement ? this.element : null);
      target?.removeEventListener("mousemove", this._navEyeHandler);
      this._navEyeHandler = null;
      this._navEyeTarget = null;
    }
  }

  close(options) {
    closeContextMenu();
    this._cleanupNavEye();
    this._cleanupFatePopover();
    this._fateMenuOpen = false;
    if (this._onRelationsSync) unregisterRelationsRefresher(this._onRelationsSync);
    return super.close(options);
  }

  _onClose(options) {
    closeContextMenu();
    this._cleanupNavEye();
    this._cleanupFatePopover();
    this._fateMenuOpen = false;
    if (this._onRelationsSync) unregisterRelationsRefresher(this._onRelationsSync);
    super._onClose?.(options);
  }

  /** Немутирующие раскрывалки/просмотровые кнопки — доступны наблюдателям до проверки isEditable. */
  _bindReadOnlyToggles(html) {
    const rootEl = html?.[0] ?? html;
    if (!rootEl || typeof rootEl.querySelectorAll !== "function") return;

    rootEl.querySelectorAll(".ability-detail-toggle").forEach(btn => {
      if (btn.dataset.whBound) return;
      btn.dataset.whBound = "1";
      btn.addEventListener("click", ev => {
        ev.preventDefault(); ev.stopPropagation();
        const id = btn.dataset.itemId;
        const row = html.find(`.ability-detail-row[data-item-id="${id}"]`);
        const shown = row.toggle().is(":visible");
        btn.textContent = shown ? "▾" : "▸";
        btn.closest("tr")?.classList.toggle("ability-row-open", shown);
      });
    });

    if (this._geneSeedOpen) {
      html.find(".gene-organs").removeClass("collapsed");
      html.find(".gene-toggle-btn").text("▾ Импланты");
    }
    rootEl.querySelectorAll(".gene-toggle-btn").forEach(btn => {
      if (btn.dataset.whBound) return;
      btn.dataset.whBound = "1";
      btn.addEventListener("click", ev => {
        ev.preventDefault(); ev.stopPropagation();
        this._geneSeedOpen = !this._geneSeedOpen;
        html.find(".gene-organs").toggleClass("collapsed", !this._geneSeedOpen);
        btn.textContent = (this._geneSeedOpen ? "▾" : "▸") + " Импланты";
      });
    });

    rootEl.querySelectorAll(".fb-tool.abx-open").forEach(btn => {
      if (btn.dataset.whBound) return;
      btn.dataset.whBound = "1";
      btn.addEventListener("click", ev => {
        ev.preventDefault();
        const id = btn.dataset.itemId || btn.closest(".item-row")?.dataset.itemId;
        if (id) this.actor.items.get(id)?.sheet?.render(true);
      });
    });

    rootEl.querySelectorAll(".advtal-bought[data-item-id]").forEach(row => {
      if (row.dataset.whBound) return;
      row.dataset.whBound = "1";
      row.addEventListener("click", ev => {
        if (ev.target.closest("button, input, select")) return;
        ev.preventDefault();
        const id = row.dataset.itemId || ev.target.closest("[data-item-id]")?.dataset.itemId;
        if (id) this.actor.items.get(id)?.sheet?.render(true);
      });
    });

    if (this._pathsOpen === false) {
      html.find(".paths-collapse").addClass("collapsed");
      html.find(".paths-toggle-btn").text("▸ Пути");
    }
    rootEl.querySelectorAll(".paths-toggle-btn").forEach(btn => {
      if (btn.dataset.whBound) return;
      btn.dataset.whBound = "1";
      btn.addEventListener("click", ev => {
        ev.preventDefault();
        const nowOpen = this._pathsOpen === false;
        this._pathsOpen = nowOpen;
        html.find(".paths-collapse").toggleClass("collapsed", !nowOpen);
        btn.textContent = (nowOpen ? "▾" : "▸") + " Пути";
      });
    });

    rootEl.querySelectorAll(".psy-chat-btn[data-item-id]").forEach(btn => {
      if (btn.dataset.whBound) return;
      btn.dataset.whBound = "1";
      btn.addEventListener("click", async ev => {
        ev.preventDefault(); ev.stopPropagation();
        const item = this.actor.items.get(btn.dataset.itemId);
        if (item) await this._postPsyPowerChat(item);
      });
    });

    rootEl.querySelectorAll(".tech-chat-btn[data-item-id]").forEach(btn => {
      if (btn.dataset.whBound) return;
      btn.dataset.whBound = "1";
      btn.addEventListener("click", async ev => {
        ev.preventDefault(); ev.stopPropagation();
        const item = this.actor.items.get(btn.dataset.itemId);
        if (item) await this._postTechMiracleChat(item);
      });
    });
  }

  _bindTabListeners(html, onlyTab = null) {
    const need = (binder) => needListener(onlyTab, binder);
    if (need("cogitator")) {
      html.find("[data-sv-console]").each((_i, root) => {
        import("../mechanicum/servitor-ui.mjs").then(m => {
          if (root.isConnected) m.mountCogitator(root, {actor:this.actor, editable:this.isEditable});
        }).catch(e => { root.textContent = e.message; console.error("Warhammer DBC | Когитатор",e); });
      });
    }

    if (need("haemReadOnly")) {
      html.find(".haem-step-head").click(ev => {
        const step = ev.currentTarget.closest(".haem-step");
        const body = step.querySelector(".haem-step-body");
        const show = body.style.display === "none";
        body.style.display = show ? "" : "none";
        step.classList.toggle("is-expanded", show);
      });
    }

    if (need("navEye")) {
      if (!onlyTab) this._cleanupNavEye();
      const eyeMove = html.find(".nav-eye-move")[0];
      const eyeSvg  = html.find(".nav-eye")[0];
      if (eyeMove && eyeSvg) {
        const rootEl = this.element instanceof HTMLElement ? this.element : html[0];
        const MAX = 11;
        let eyeRaf = 0, lastX = 0, lastY = 0;
        const isQuickHidden = () => !eyeSvg.isConnected || !eyeSvg.closest(".tab.active");
        const updateEye = () => {
          eyeRaf = 0;
          if (isQuickHidden()) return;
          const r = eyeSvg.getBoundingClientRect();
          if (!r.width) return;
          let dx = (lastX - (r.left + r.width / 2)) / (r.width / 2);
          let dy = (lastY - (r.top + r.height / 2)) / (r.height / 2);
          const len = Math.hypot(dx, dy);
          if (len > 1) { dx /= len; dy /= len; }
          eyeMove.style.transform = `translate(${(dx * MAX).toFixed(2)}px, ${(dy * MAX).toFixed(2)}px)`;
        };
        const onEye = (ev) => {
          if (isQuickHidden()) return;
          lastX = ev.clientX; lastY = ev.clientY;
          if (!eyeRaf) eyeRaf = requestAnimationFrame(updateEye);
        };
        this._cleanupNavEye();
        this._navEyeHandler = onEye;
        this._navEyeTarget = rootEl;
        this._navEyeCancel = () => { if (eyeRaf) { cancelAnimationFrame(eyeRaf); eyeRaf = 0; } };
        rootEl?.addEventListener("mousemove", onEye, { passive: true });
      }
    }

    if (need("gearCollapse")) {
      html.find(".gear-cat-head[data-gear-cat]").on("click", ev => {
        if (ev.target.closest("button, select, input, a")) return;
        const key = ev.currentTarget.dataset.gearCat;
        if (!this._gearCollapse) this._gearCollapse = {};
        this._gearCollapse[key] = !this._gearCollapse[key];
        ev.currentTarget.closest(".gear-cat")?.classList.toggle("collapsed", this._gearCollapse[key]);
      });

      if (!this._gearHostCollapse) this._gearHostCollapse = new Set();
      for (const hid of this._gearHostCollapse) this._applyGearHostCollapse(html, hid);
      html.find(".gear-mods-toggle[data-host-id]").on("click", ev => {
        ev.preventDefault(); ev.stopPropagation();
        const hid = ev.currentTarget.dataset.hostId;
        if (this._gearHostCollapse.has(hid)) this._gearHostCollapse.delete(hid);
        else this._gearHostCollapse.add(hid);
        this._applyGearHostCollapse(html, hid);
      });
    }

    if (tabNeedsDraggableItems(onlyTab)) {
      html.find(".item-row[data-item-id]").each((i, el) => {
        const item = this.actor.items.get(el.dataset.itemId);
        if (!item) return;
        el.setAttribute("draggable", "true");
        el.addEventListener("dragstart", ev => {
          ev.stopPropagation();
          ev.dataTransfer.setData("text/plain", JSON.stringify({ type: "Item", uuid: item.uuid }));
          ev.dataTransfer.effectAllowed = "copy";
        });
      });
    }

    if (need("conditionsUI")) {
      bindConditionsUI.call(this, html);
      this._bindReadOnlyToggles(html);
    }
    if (need("activeBuffsUI")) bindActiveBuffsUI.call(this, html);
    if (need("minionsUI"))     bindMinionsUI.call(this, html);
    if (need("retinueUI")) {
      import("./character/retinue-command.mjs")
        .then(m => m.bindRetinueUI(this, html))
        .catch(err => console.error("warhammer-dbc | bindRetinueUI:", err));
    }
    if (need("cryptekUI")) {
      import("../necrons/cryptek-tab.mjs")
        .then(m => m.bindCryptekTabListeners(this, html))
        .catch(err => console.error("warhammer-dbc | bindCryptekTabListeners:", err));
    }
    if (!onlyTab || need("relationsUI")) bindRelationsUI.call(this, html);
    if (need("loyalEngine")) {
      wireCoreEngines(html, this.actor);
      wireElitePanel(html, this);
    }

    if (!this.isEditable) return;

    if (need("elitePick")) {
      html.find(".elite-pick-btn").click(ev => {
        ev.preventDefault();
        Promise.resolve(this._showElitePicker()).catch(err => {
          console.error("warhammer-dbc | _showElitePicker:", err);
          if (handleStaleChunkError(err, "Реестр элитных архетипов")) return;
          ui.notifications?.error(`Не удалось открыть реестр элитных архетипов: ${err?.message || err}`);
        });
      });
    }

    if (need("haemEdit")) {
      html.find(".haem-advance-btn").click(() => this._haemStep(1));
      html.find(".haem-descend-btn").click(() => this._haemStep(-1));
      html.find(".haem-toggle-btn").click(ev => {
        const d = ev.currentTarget.dataset;
        this._haemToggleTrait(d.kind, d.key);
      });
      html.find(".haem-rank-btn").click(ev => {
        const d = ev.currentTarget.dataset;
        this._haemRank(d.kind, d.key, Number(d.delta));
      });
    }

    if (need("loyalEngine")) {
      wireEngine(html, this.actor);
    }

    if (need("surgeon")) {
      html.find(".bc-surgeon-btn").click(ev => {
        ev.preventDefault();
        ev.stopPropagation();
        import("../apps/surgeon.mjs")
          .then(m => m.openSurgeon(this.actor))
          .catch(err => {
            console.error("warhammer-dbc | openSurgeon:", err);
            if (handleStaleChunkError(err, "Хирургеон")) return;
            ui.notifications?.error(`Не удалось открыть Хирургеон: ${err?.message || err}`);
          });
      });
    }

    if (need("general"))    bindGeneral.call(this, html);
    if (need("advance"))    bindAdvance.call(this, html);
    if (need("paths"))      bindPaths.call(this, html);
    if (need("powers"))     bindPowers.call(this, html);
    if (need("items"))      bindItems.call(this, html);
    if (need("conditions"))  bindConditions.call(this, html);
    if (need("activeBuffs")) bindActiveBuffs.call(this, html);
    if (need("combat"))      bindCombat.call(this, html);
    if (need("minions")) {
      bindMinions.call(this, html);
      html.find("[data-sv-retinue]").click(ev => {
        ev.preventDefault();
        game.warhammerDBC.openServitorCreator(this.actor);
      });
    }
    if (need("relations")) {
      import("./character/listeners/relations.mjs")
        .then(m => m.bindRelations.call(this, html))
        .catch(err => console.error("warhammer-dbc | bindRelations:", err));
    }
  }
}

applyMixins(WarhammerCharacterSheet, [
  InfamyControllerMixin,
  RollMixin
]);

// Синхронный разбор списков верхнего уровня должен быть доступен всегда,
// не дожидаясь ленивой загрузки PickerMixin (используется в EliteMixin / EliteBecomeMixin).
WarhammerCharacterSheet.prototype._splitTopLevel = function _splitTopLevel(str) {
  return splitTopLevel(str);
};

installCharacterLazyMixins(WarhammerCharacterSheet);
