// module/sheets/v2/legacy-sheet.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Перенос листов на ApplicationV2 (Foundry v13+/v14; AppV1 удаляется в v16).
//  Хром корпуса вынесен в cog-chrome.mjs, контроллер вкладок — в legacy-tabs.mjs.
// ─────────────────────────────────────────────────────────────────────────────

import { syncTerminalCasing } from "../../ui/cogitator-terminal.mjs";
import { ensureItemPartTemplate, ensureActorTabTemplate, ensureCharacterCoreTemplates } from "../../helpers/template-loader.mjs";
import { ensureStyle, ensureStyles, ensureActorTabStyle } from "../../helpers/lazy-css.mjs";
import { wrapLegacyDom } from "./dom-compat.mjs";
import {
  LITANIES,
  binaryCant,
  randomLitany,
  themedCant,
  decorateCogFrame,
  syncLockSyncChrome
} from "./cog-chrome.mjs";
import { activateLegacyTabs, activateLegacyTab } from "./legacy-tabs.mjs";
import {
  isSafeSurgicalChange,
  applySurgicalDomPatch,
  captureSheetUiState,
  restoreSheetUiState
} from "./surgical-patch.mjs";

export { wrapLegacyDom, randomLitany, decorateCogFrame, themedCant, binaryCant };

const _CLAIMED_DROP_EVENTS = new WeakSet();

/**
 * Помечает DOM-событие drop как уже обработанное, чтобы оно не сработало повторно
 * при всплытии между дочерним part и корневым this.element (Foundry v13+/v14+ ActorSheetV2).
 */
export function claimDropEvent(event) {
  if (!event || typeof event !== "object") return true;
  if (_CLAIMED_DROP_EVENTS.has(event)) return false;
  _CLAIMED_DROP_EVENTS.add(event);
  event.stopPropagation?.();
  return true;
}

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2, ItemSheetV2 } = foundry.applications.sheets;

export function LegacySheetMixin(Base) {
  return class LegacySheet extends HandlebarsApplicationMixin(Base) {

    /** Значения V1 по умолчанию; подклассы расширяют через super.defaultOptions. */
    static get defaultOptions() {
      return { classes: [], template: "", width: 720, height: 800, resizable: true, tabs: [], scrollY: [] };
    }

    static DEFAULT_OPTIONS = {
      form: { submitOnChange: true, closeOnSubmit: false },
      window: { resizable: true },
      classes: ["warhammer-dbc", "wh-cog"],
      actions: {
        syncFromLibraries: async function () {
          if (this.document?.documentName !== "Actor") return;
          const ok = await foundry.applications.api.DialogV2.confirm({
            classes: ["warhammer-dbc", "wh-holo"],
            window: { title: `Обновить «${this.document.name}»?` },
            content: "<p>Статы и тексты стандартных предметов, талантов, черт, психосил и элитных архетипов будут обновлены из актуальных библиотек системы.</p><p>Надетое снаряжение, патроны, качество, опыт, раны и пользовательские предметы <b>сохранятся</b>.</p>"
          });
          if (!ok) return;
          const syncFn = globalThis.game?.warhammerDBC?.syncActor;
          if (typeof syncFn === "function") {
            await syncFn(this.document, { notify: true });
          } else {
            Hooks.callAll("warhammerDBC.syncActorFromLibraries", this.document, { notify: true });
          }
        },
        toggleLockSync: async function (event) {
          const doc = this.document;
          if (!doc || !this.isEditable) return;
          if (doc.documentName !== "Actor" && doc.documentName !== "Item") return;
          if (!game.user?.isGM && !doc.isOwner) return;
          if (event?.shiftKey && doc.documentName === "Item") {
            const curManual = doc.getFlag?.("warhammer-dbc", "manualFields");
            if (Array.isArray(curManual) && curManual.length) {
              await doc.unsetFlag("warhammer-dbc", "manualFields");
              ui.notifications?.info(`«${doc.name}»: защита ручных правок снята (при обновлении поля смогут подтянуться из библиотек).`);
              this._syncLockSyncChrome?.();
              return;
            }
          }
          const locked = Boolean(doc.getFlag?.("warhammer-dbc", "lockSync"));
          if (locked) await doc.unsetFlag("warhammer-dbc", "lockSync");
          else await doc.setFlag("warhammer-dbc", "lockSync", true);
          ui.notifications?.info(locked
            ? `«${doc.name}»: защита от авто-синхронизации снята.`
            : `«${doc.name}»: защищено от синхронизации с библиотеками.`);
          this._syncLockSyncChrome?.();
        },
        openQuickReference: async function () {
          const m = await import("../../apps/quick-reference.mjs");
          await m.openQuickReference?.();
        },
        exportPdfSheet: async function () {
          const allowed = new Set(["character", "ship", "vehicle", "daemon", "demonPrince"]);
          if (this.document?.documentName !== "Actor" || !allowed.has(this.document?.type)) return;
          const m = await import("../../apps/character-pdf-export.mjs");
          await m.exportCharacterPdf?.(this.document);
        }
      }
    };

    _getHeaderControls() {
      const controls = super._getHeaderControls ? [...super._getHeaderControls()] : [];
      const doc = this.document;
      const pdfTypes = new Set(["character", "ship", "vehicle", "daemon", "demonPrince"]);
      if (doc?.documentName === "Actor" && pdfTypes.has(doc?.type)) {
        const pdfLabels = {
          character: "Печать / PDF-чарник",
          ship: "Печать / PDF-досье корабля",
          vehicle: "Печать / PDF-лист техники",
          daemon: "Печать / PDF-гримуар демона",
          demonPrince: "Печать / PDF-гримуар ДП"
        };
        controls.push({
          icon: "fa-solid fa-file-pdf",
          label: pdfLabels[doc.type] || "Печать / PDF-лист",
          action: "exportPdfSheet"
        });
      }
      controls.push({
        icon: "fa-solid fa-book-open",
        label: "Шпаргалка правил 40k",
        action: "openQuickReference"
      });
      if (doc?.documentName === "Actor" && this.isEditable) {
        controls.push({
          icon: "fa-solid fa-rotate",
          label: "Обновить из библиотек",
          action: "syncFromLibraries"
        });
      }
      if ((doc?.documentName === "Actor" || doc?.documentName === "Item") && this.isEditable && (game.user?.isGM || doc.isOwner)) {
        const locked = Boolean(doc.getFlag?.("warhammer-dbc", "lockSync"));
        controls.push({
          icon: locked ? "fa-solid fa-lock" : "fa-solid fa-lock-open",
          label: locked ? "Защищено от синхронизации" : "Защитить от авто-синхронизации",
          action: "toggleLockSync"
        });
      }
      return controls;
    }

    /** Одна часть — шаблон из defaultOptions; прокрутку сохраняет V2. */
    static get PARTS() {
      const d = this.defaultOptions;
      return {
        sheet: {
          template: d.template,
          scrollable: ["", ".sheet-body", ".skills-advance-scroll", ".horde-body", ".bcx-pane", ...(d.scrollY || [])]
        }
      };
    }

    /** Вычисляем минимальный размер окна из defaultOptions, не раздувая sealed #position. */
    _getMinSize() {
      const d = this.constructor.defaultOptions;
      const w = Number(d.width) || 720;
      const h = Number(d.height) || 800;
      const minWidth = d.minWidth ?? Math.min(w, w >= 900 ? 520 : 400);
      const minHeight = d.minHeight ?? Math.min(h, h >= 600 ? 360 : 280);
      const vw = globalThis.innerWidth ? Math.max(300, globalThis.innerWidth - 24) : minWidth;
      const vh = globalThis.innerHeight ? Math.max(220, globalThis.innerHeight - 24) : minHeight;
      return { minWidth: Math.min(minWidth, vw), minHeight: Math.min(minHeight, vh) };
    }

    /** Переносим классы/размер из defaultOptions в опции V2 с подгонкой под viewport. */
    _initializeApplicationOptions(options) {
      const d = this.constructor.defaultOptions;
      const vw = globalThis.innerWidth || 0;
      const vh = globalThis.innerHeight || 0;
      const rawW = d.width ?? 720;
      const rawH = d.height ?? 800;
      const initW = (typeof rawW === "number" && vw >= 320) ? Math.min(rawW, Math.max(300, vw - 20)) : rawW;
      const initH = (typeof rawH === "number" && vh >= 240) ? Math.min(rawH, Math.max(220, vh - 20)) : rawH;
      const mapped = {
        classes: [...(d.classes || [])],
        position: { width: initW, height: initH },
        window: { resizable: d.resizable ?? true }
      };
      this._whMinSize = this._getMinSize();
      return super._initializeApplicationOptions(foundry.utils.mergeObject(mapped, options, { inplace: false }));
    }

    _updatePosition(position) {
      const resolved = super._updatePosition ? super._updatePosition(position) : position;
      if (!resolved) return resolved;
      const { minWidth, minHeight } = this._getMinSize();
      const vw = globalThis.innerWidth || 0;
      const vh = globalThis.innerHeight || 0;
      const maxW = vw >= 320 ? Math.max(minWidth, vw - 16) : Infinity;
      const maxH = vh >= 240 ? Math.max(minHeight, vh - 16) : Infinity;
      if (typeof resolved.width === "number" && Number.isFinite(resolved.width)) {
        resolved.width = Math.min(maxW, Math.max(minWidth, resolved.width));
      }
      if (typeof resolved.height === "number" && Number.isFinite(resolved.height)) {
        resolved.height = Math.min(maxH, Math.max(minHeight, resolved.height));
      }
      return resolved;
    }

    /** Попытка хирургического обновления DOM при точечных скалярных правках без полного перерендера. */
    _trySurgicalPatch(changes) {
      if (!this.rendered || !this.element || !changes) return false;
      if (!isSafeSurgicalChange(this.document, changes)) return false;
      const part = this.element.querySelector('[data-application-part="sheet"]') ?? this.element;
      return applySurgicalDomPatch(part, this.document, changes);
    }

    /** Склейка частых перерисовок от пачек обновлений документа (окно 40 мс) + сохранение фокуса и скролла. */
    render(options = {}, _options = {}) {
      const normOpts = typeof options === "boolean"
        ? { ...(_options && typeof _options === "object" ? _options : {}), force: options }
        : (options && typeof options === "object" ? options : {});
      const normExtra = _options && typeof _options === "object" ? _options : {};
      // Хирургический fast-path при обновлении скалярных виталов из Foundry (без перерисовки всего листа)
      if (this.rendered && !normOpts.force && normOpts.renderContext && normOpts.renderData && !this._whBatch) {
        if (this._trySurgicalPatch(normOpts.renderData)) {
          return Promise.resolve(this);
        }
      }
      if (!this.rendered || normOpts.force) {
        if (this.rendered && this.element) {
          this._whUiState = captureSheetUiState(this.element);
        }
        if (this._whBatch) {
          clearTimeout(this._whBatch.t);
          const b = this._whBatch;
          this._whBatch = null;
          const p = super.render(normOpts, normExtra);
          p.then(r => b.done.forEach(f => f(r)), () => b.done.forEach(f => f(this)));
          return p;
        }
        return super.render(normOpts, normExtra);
      }
      const b = this._whBatch ??= { done: [], t: 0, opts: {}, extra: {} };
      b.opts = foundry.utils.mergeObject(b.opts, normOpts, { inplace: false });
      b.extra = foundry.utils.mergeObject(b.extra, normExtra, { inplace: false });
      clearTimeout(b.t);
      return new Promise(resolve => {
        b.done.push(resolve);
        b.t = setTimeout(() => {
          if (this._whBatch !== b) return;
          this._whBatch = null;
          if (!this.rendered) { b.done.forEach(f => f(this)); return; }
          if (this.element) this._whUiState = captureSheetUiState(this.element);
          super.render(b.opts, b.extra).then(r => b.done.forEach(f => f(r)), () => b.done.forEach(f => f(this)));
        }, 40);
      });
    }

    close(options) {
      const next = options && typeof options === "object"
        ? (options.animate === undefined ? { ...options, animate: false } : options)
        : { animate: false };
      return super.close ? super.close(next) : this;
    }

    _onClose(options) {
      if (this._whBatch) {
        clearTimeout(this._whBatch.t);
        const b = this._whBatch;
        this._whBatch = null;
        b.done.forEach(f => f(this));
      }
      super._onClose?.(options);
    }

    /** Состояние вкладок по группам (переживает перерисовку). */
    _legacyTabs = {};
    /** Литания и «бинарный кант» этого окна. */
    _litany = LITANIES[Math.floor(Math.random() * LITANIES.length)];
    _cantSeed = Math.floor(Math.random() * 1e5);

    /** Контекст в духе V1 ActorSheet/ItemSheet#getData. */
    getData() {
      const doc = this.document;
      const ctx = {
        document: doc,
        system: doc.system,
        owner: doc.isOwner,
        limited: doc.limited,
        editable: this.isEditable,
        isEditable: this.isEditable,
        isGM: game.user.isGM,
        options: this.options,
        cssClass: this.isEditable ? "editable" : "locked",
        config: CONFIG.WARHAMMER,
        cog: { litany: this._litany, cant: binaryCant(this._cantSeed) }
      };
      let _data, _items, _effects;
      Object.defineProperty(ctx, "data", {
        enumerable: true, configurable: true,
        get: () => (_data ??= doc.toObject(false))
      });
      if (doc.documentName === "Actor") {
        ctx.actor = doc;
        Object.defineProperties(ctx, {
          items: {
            enumerable: true, configurable: true,
            get: () => (_items ??= doc.items.contents.map(i => i.toObject(false)).sort((a, b) => (a.sort || 0) - (b.sort || 0)))
          },
          effects: {
            enumerable: true, configurable: true,
            get: () => (_effects ??= doc.effects.contents.map(e => e.toObject(false)))
          }
        });
      } else {
        ctx.item = doc;
      }
      return ctx;
    }

    async _prepareContext(options) {
      const doc = this.document;
      if (doc?.documentName === "Item") {
        const needsTech = doc.type === "implant" || doc.type === "cybernetic";
        await Promise.all([
          needsTech ? ensureStyles(["item", "actor-tech"]) : ensureStyle("item"),
          ensureItemPartTemplate(doc.type)
        ]);
      } else if (doc?.type === "character") {
        const tabs = new Set(["stats", this._legacyTabs?.primary || "stats", ...(this._whWarm || [])]);
        if (options?.onlyTab) tabs.add(options.onlyTab);
        await Promise.all([
          ensureStyles(["actor-sheet-pre", "actor-sheet-rt"]),
          ensureCharacterCoreTemplates(),
          ...[...tabs].flatMap(t => [ensureActorTabTemplate(t), ensureActorTabStyle(t)])
        ]);
      } else if (doc?.type === "daemon" || doc?.type === "demonPrince") {
        await Promise.all([
          ensureStyles(["actor-sheet-pre", "actor-sheet-rt", "actors-extra", "actor-psy", "actor-possession"]),
          ensureCharacterCoreTemplates(),
          ensureActorTabTemplate("gear"),
          ensureActorTabTemplate("combat")
        ]);
      } else if (doc?.type === "horde") {
        await ensureStyles(["actor-sheet-pre", "actors-extra"]);
      } else if (doc?.type === "vehicle" || doc?.type === "starSystem") {
        await ensureStyle("actors-extra");
      }
      const base = await super._prepareContext(options);
      const legacy = await this.getData(options);
      if (legacy && typeof legacy === "object") {
        const descs = Object.getOwnPropertyDescriptors(legacy);
        for (const [key, desc] of Object.entries(descs)) {
          const existing = Object.getOwnPropertyDescriptor(base, key);
          if (existing && !existing.configurable) {
            if (existing.writable && !desc.get) base[key] = desc.value;
            continue;
          }
          Object.defineProperty(base, key, desc);
        }
      }
      return base;
    }

    // ── Drag-and-Drop V1 → ApplicationV2 (Foundry v13+/v14+) ────────────────
    _canDragStart(_selector) { return this.isEditable; }
    _canDragDrop(_selector)  { return this.isEditable; }

    _onDragStart(event) {
      const li = event.currentTarget;
      if (!li?.dataset?.itemId || !this.document?.items) return;
      const item = this.document.items.get(li.dataset.itemId);
      if (!item) return;
      const payload = typeof item.toDragData === "function"
        ? item.toDragData()
        : { type: "Item", uuid: item.uuid };
      event.dataTransfer?.setData("text/plain", JSON.stringify(payload));
    }

    async _onDrop(event) {
      if (!claimDropEvent(event)) return false;
      const TextEditorCls = globalThis.foundry?.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
      let data = TextEditorCls?.getDragEventData?.(event) ?? null;
      if (!data) {
        try { data = JSON.parse(event.dataTransfer?.getData("text/plain") || "null"); } catch { data = null; }
      }
      if (!data || typeof data !== "object") return false;
      if (data.type === "Item") return this._onDropItem(event, data);
      if ((data.type === "Actor" || data.type === "Token") && typeof this._onDropActor === "function") {
        return this._onDropActor(event, data);
      }
      return false;
    }

    async _onDropItem(event, data) {
      if (!this.document || this.document.documentName !== "Actor") return false;
      if (!this.document.isOwner) return false;
      const ItemCls = globalThis.Item;
      if (typeof ItemCls?.fromDropData !== "function") return false;
      const item = await ItemCls.fromDropData(data);
      if (!item) return false;
      if (item.parent?.uuid && item.parent.uuid === this.document.uuid) return false;
      const obj = item.toObject();
      delete obj._id;
      delete obj.folder;
      delete obj.sort;
      return this.document.createEmbeddedDocuments("Item", [obj]);
    }

    _bindLegacyDragDrop(part) {
      // Foundry v13+/v14+ ActorSheetV2 уже привязывает встроенный this._dragDrop к this.element
      // в super._onRender; повторная привязка DragDrop на дочерний part приводит к двойному
      // вызову _onDrop при всплытии события и дублированию перетаскиваемых предметов.
      if (this._dragDrop) return;
      if (!part || part.dataset?.whDragBound) return;
      const DragDropCls = globalThis.foundry?.applications?.ux?.DragDrop?.implementation
        ?? globalThis.foundry?.applications?.ux?.DragDrop
        ?? globalThis.DragDrop;
      if (typeof DragDropCls !== "function") return;
      if (typeof this._onDrop !== "function" && typeof this._canDragDrop !== "function") return;
      if (part.dataset) part.dataset.whDragBound = "1";
      new DragDropCls({
        dragSelector: "[data-item-id]:not([draggable='false'])",
        dropSelector: null,
        permissions: {
          dragstart: this._canDragStart.bind(this),
          drop: this._canDragDrop.bind(this)
        },
        callbacks: {
          dragstart: this._onDragStart.bind(this),
          drop: this._onDrop.bind(this)
        }
      }).bind(part);
    }

    /** Базовые V1-обработчики: первичная настройка и правка картинки. */
    activateListeners(html) {
      if (!this.isEditable || typeof html?.find !== "function") return;
      html.find(".setup-manual-start").on("click", async ev => {
        ev.preventDefault();
        await this.document.setFlag("warhammer-dbc", "setupDone", true);
      });
      html.find("img[data-edit]").each((_, img) => {
        if (img.dataset.action) return;
        img.addEventListener("click", ev => this._legacyEditImage(ev, img));
      });
    }

    async _legacyEditImage(ev, img) {
      const attr = img.dataset.edit;
      const current = foundry.utils.getProperty(this.document._source, attr);
      const FP = foundry.applications.apps.FilePicker.implementation;
      await new FP({
        type: "image", current,
        callback: path => this.document.update({ [attr]: path }),
        position: { top: (this.position.top ?? 0) + 40, left: (this.position.left ?? 0) + 10 }
      }).browse();
    }

    /** Возвращает активность безопасным элементам просмотра для наблюдателей после _toggleDisabled(true). */
    _unlockSafeViewControls(root = this.element) {
      const sel = this.constructor?.SAFE_VIEW_SELECTOR;
      if (!sel || !root || typeof root.querySelectorAll !== "function") return;
      root.querySelectorAll(sel).forEach(el => {
        if ("disabled" in el) el.disabled = false;
        el.removeAttribute?.("disabled");
      });
    }

    _toggleDisabled(disabled) {
      super._toggleDisabled?.(disabled);
      if (disabled) this._unlockSafeViewControls(this.element);
    }

    async _onFirstRender(context, options) {
      await super._onFirstRender?.(context, options);
      if (this.hasFrame && this.element?.style) {
        const { minWidth, minHeight } = this._whMinSize || this._getMinSize();
        this.element.style.setProperty("--wh-min-w", `${minWidth}px`);
        this.element.style.setProperty("--wh-min-h", `${minHeight}px`);
      }
    }

    async _onRender(context, options) {
      await super._onRender(context, options);
      const part = this.element.querySelector('[data-application-part="sheet"]') ?? this.element;
      this._decorateFrame();
      this._activateLegacyTabs(part);
      this._bindLegacyDragDrop(part);
      const wrapped = wrapLegacyDom(part);
      this.activateListeners(wrapped);
      if (!this.isEditable) this._unlockSafeViewControls(part);
      if (this._whUiState) {
        const snap = this._whUiState;
        this._whUiState = null;
        restoreSheetUiState(this.element, snap);
        const raf = globalThis.requestAnimationFrame;
        if (typeof raf === "function") raf(() => { if (this.rendered && this.element) restoreSheetUiState(this.element, snap); });
      }
    }

    _activateLegacyTabs(root) {
      activateLegacyTabs(this, root);
    }

    activateLegacyTab(tab, group = "primary") {
      activateLegacyTab(this, tab, group);
    }

    _syncLockSyncChrome() {
      syncLockSyncChrome(this);
    }

    _decorateFrame() {
      decorateCogFrame(this.element, this._litany, this._cantSeed);
      this._syncLockSyncChrome();
      syncTerminalCasing(this.element, {
        actor: this.document || null,
        activeTab: this._legacyTabs?.primary || "",
        onXpClick: () => this.activateLegacyTab("advance")
      });
    }
  };
}

export const WhActorSheetBase = LegacySheetMixin(ActorSheetV2);
export const WhItemSheetBase  = LegacySheetMixin(ItemSheetV2);
