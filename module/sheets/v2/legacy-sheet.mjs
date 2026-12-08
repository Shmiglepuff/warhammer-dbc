// module/sheets/v2/legacy-sheet.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Перенос листов на ApplicationV2 (Foundry v13+/v14; AppV1 удаляется в v16).
//
//  Листы системы написаны в стиле V1: static get defaultOptions(), getData(),
//  activateListeners(html /* jQuery */). Этот миксин даёт им корпус V2
//  (HandlebarsApplicationMixin + ActorSheetV2/ItemSheetV2), сохраняя прежний
//  контракт — вся игровая логика листов работает без переписывания:
//   • defaultOptions → классы, размер, шаблон (PARTS) и вкладки;
//   • getData() → _prepareContext();
//   • activateListeners($part) → после каждого рендера, на свежем DOM части
//     (обработчики не копятся на корне окна);
//   • вкладки V1 (nav[data-tab] + .tab[data-tab]) — свой контроллер,
//     активная вкладка переживает перерисовку;
//   • прокрутка .sheet-body и др. сохраняется средствами V2 (scrollable).
//  Плюс общий «корпус когитатора»: латунная шапка, литании, печать чистоты.
// ─────────────────────────────────────────────────────────────────────────────

import { syncTerminalCasing } from "../../ui/cogitator-terminal.mjs";
import { ensureItemPartTemplate, ensureActorTabTemplate } from "../../helpers/template-loader.mjs";
import { esc } from "../../helpers/html.mjs";
import { wrapLegacyDom } from "./dom-compat.mjs";

export { wrapLegacyDom };

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2, ItemSheetV2 } = foundry.applications.sheets;

// Литании для нижней строки корпуса (меняются при каждом открытии).
const LITANIES = [
  "+++ ДУХ МАШИНЫ БЛАГОСЛОВЕН +++",
  "+++ ЗНАНИЕ ЕСТЬ СИЛА · ХРАНИ ЕГО +++",
  "+++ ИМПЕРАТОР ЗАЩИЩАЕТ +++",
  "+++ IMPERIUM HUMANI GENERIS +++",
  "+++ AVE OMNISSIAH +++",
  "+++ НЕВИННОСТЬ НИЧЕГО НЕ ДОКАЗЫВАЕТ +++",
  "+++ ПЛОТЬ СЛАБА · СТАЛЬ ВЕЧНА +++",
  "+++ СОМНЕНИЕ — ПЕРВЫЙ ШАГ К ЕРЕСИ +++",
  "+++ ЗАПРОС ПРИНЯТ · ПОЖАЛУЙСТА, ОЖИДАЙТЕ +++",
  "+++ ДАННЫЕ ОСВЯЩЕНЫ ЛИТАНИЕЙ ЦЕЛОСТНОСТИ +++"
];

/** 01-последовательность «бинарного канта» для декоративной ленты. */
function binaryCant(seed, len = 96) {
  let x = (seed * 9301 + 49297) % 233280, out = "";
  for (let i = 0; i < len; i++) {
    x = (x * 9301 + 49297) % 233280;
    out += (x / 233280) > 0.5 ? "1" : "0";
    if (i % 8 === 7) out += " ";
  }
  return out.trim();
}

/** Случайная литания для нового окна. */
export const randomLitany = () => LITANIES[Math.floor(Math.random() * LITANIES.length)];

// Ленты корпуса для тем Скверна и Нострамо (CSS показывает вариант активной темы).
const LITANIES_CHAOS = [
  "✶ КРОВЬ КРОВАВОМУ БОГУ ✶", "✶ ВСЁ ИЗМЕНИТСЯ ✶", "✶ ДЕНЬ ГРЯДЁТ — БОГИ ЖДУТ ✶", "✶ СМЕРТЬ ЛОЖНОМУ ИМПЕРАТОРУ ✶",
  "✶ ВАРП ПОМНИТ ТВОЁ ИМЯ ✶", "✶ ЖЕРТВА ПРИНЯТА ✶", "✶ ВОСЕМЬ ПУТЕЙ — ОДНА ЦЕЛЬ ✶"
];
const LITANIES_NIGHT = [
  "— МЫ ПРИШЛИ ЗА ТОБОЙ —", "— НОСТРАМО НЕ ЗНАЕТ РАССВЕТА —", "— СТРАХ ЕСТЬ ОРУЖИЕ —", "— ВО ТЬМЕ МЫ ДОМА —",
  "— ОТЕЦ ВИДЕЛ ЭТО —", "— ПРАВОСУДИЕ ВОЗДАЁТСЯ КРОВЬЮ —", "— КОГОТЬ ЖДЁТ ПРИКАЗА —"
];
const RUNES = "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ✶";
/** Рунная лента (Скверна) и «вокс-пеленг» (Нострамо) — детерминированно от seed. */
function themedCant(seed, kind, len = 40) {
  let x = (seed * 7919 + 104729) % 233280, out = "";
  for (let i = 0; i < len; i++) {
    x = (x * 9301 + 49297) % 233280;
    const r = x / 233280;
    if (kind === "chaos") out += RUNES[Math.floor(r * RUNES.length)];
    else out += r < 0.45 ? "·" : r < 0.75 ? "–" : r < 0.9 ? "—" : " ";
  }
  return out;
}
const pickOf = (arr, seed) => arr[seed % arr.length];

/**
 * Корпус когитатора для любого окна ApplicationV2 (листы, Хирургеон и т.д.):
 * заклёпки, печать чистоты, нижняя строка с литанией и «бинарным кантом».
 * Окну нужны классы `wh-cog` (+ `wh-holo` для компонентов).
 */
export function decorateCogFrame(el, litany = randomLitany(), seed = Math.floor(Math.random() * 1e5)) {
  if (!el || typeof document === "undefined" || el.querySelector(":scope > .whc-casing")) return;
  const casing = document.createElement("div");
  casing.className = "whc-casing wh-gi-skip";
  casing.innerHTML = `
    <i class="whc-bezel tl" aria-hidden="true"></i><i class="whc-bezel tr" aria-hidden="true"></i>
    <i class="whc-bezel bl" aria-hidden="true"></i><i class="whc-bezel br" aria-hidden="true"></i>
    <i class="whc-gland l" aria-hidden="true"></i><i class="whc-gland r" aria-hidden="true"></i>
    <i class="whc-rivet tl"></i><i class="whc-rivet tr"></i><i class="whc-rivet bl"></i><i class="whc-rivet br"></i>
    <div class="whc-footer" aria-hidden="true">
      <span class="whc-led"></span><span class="whc-litany" data-t="imperium">${litany}</span><span class="whc-litany" data-t="chaos">${pickOf(LITANIES_CHAOS, seed)}</span><span class="whc-litany" data-t="night">${pickOf(LITANIES_NIGHT, seed)}</span>
      <span class="whc-cant" data-t="imperium">${binaryCant(seed, 48)}</span><span class="whc-cant" data-t="chaos">${themedCant(seed, "chaos")}</span><span class="whc-cant" data-t="night">${themedCant(seed, "night", 56)}</span>
    </div>`;
  el.appendChild(casing);
  // «Включение экрана» — только при первом открытии; потом перерисовки без вспышки.
  setTimeout(() => el.classList.add("whc-booted"), 150);
}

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
            window: { title: `Обновить «${esc(this.document.name)}»?` },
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
        toggleLockSync: async function () {
          const doc = this.document;
          if (!doc || !this.isEditable) return;
          if (doc.documentName !== "Actor" && doc.documentName !== "Item") return;
          if (!game.user?.isGM && !doc.isOwner) return;
          const locked = Boolean(doc.getFlag?.("warhammer-dbc", "lockSync"));
          if (locked) await doc.unsetFlag("warhammer-dbc", "lockSync");
          else await doc.setFlag("warhammer-dbc", "lockSync", true);
          ui.notifications?.info(locked
            ? `«${doc.name}»: защита от авто-синхронизации снята.`
            : `«${doc.name}»: защищено от синхронизации с библиотеками.`);
          this._syncLockSyncChrome?.();
        }
      }
    };

    _getHeaderControls() {
      const controls = super._getHeaderControls ? [...super._getHeaderControls()] : [];
      const doc = this.document;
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
      const minWidth = d.minWidth ?? Math.min(w, w >= 900 ? 640 : 480);
      const minHeight = d.minHeight ?? Math.min(h, 420);
      const vw = globalThis.innerWidth ? Math.max(320, globalThis.innerWidth - 32) : minWidth;
      const vh = globalThis.innerHeight ? Math.max(240, globalThis.innerHeight - 32) : minHeight;
      return { minWidth: Math.min(minWidth, vw), minHeight: Math.min(minHeight, vh) };
    }

    /** Переносим классы/размер из defaultOptions в опции V2. */
    _initializeApplicationOptions(options) {
      const d = this.constructor.defaultOptions;
      const mapped = {
        classes: [...(d.classes || [])],
        position: { width: d.width ?? 720, height: d.height ?? 800 },
        window: { resizable: d.resizable ?? true }
      };
      this._whMinSize = this._getMinSize();
      return super._initializeApplicationOptions(foundry.utils.mergeObject(mapped, options, { inplace: false }));
    }

    _updatePosition(position) {
      const resolved = super._updatePosition ? super._updatePosition(position) : position;
      if (!resolved) return resolved;
      const { minWidth, minHeight } = this._whMinSize || this._getMinSize();
      if (typeof resolved.width === "number" && Number.isFinite(resolved.width)) {
        resolved.width = Math.max(minWidth, resolved.width);
      }
      if (typeof resolved.height === "number" && Number.isFinite(resolved.height)) {
        resolved.height = Math.max(minHeight, resolved.height);
      }
      return resolved;
    }

    /**
     * Склейка перерисовок. Лист персонажа строится ~80 мс (+20 мс стили), а
     * в бою изменения документа идут пачками (урон → состояния → Усталость →
     * значки): каждое вызывало полную перерисовку, отсюда фризы. Перерисовки
     * от изменений документа, пришедшие в течение 40 мс, сводятся в одну;
     * явное открытие листа (force) рисуется сразу.
     */
    render(options = {}, _options = {}) {
      const normOpts = typeof options === "boolean"
        ? { ...(_options && typeof _options === "object" ? _options : {}), force: options }
        : (options && typeof options === "object" ? options : {});
      const normExtra = _options && typeof _options === "object" ? _options : {};
      if (!this.rendered || normOpts.force) {
        if (this._whBatch) {
          clearTimeout(this._whBatch.t);
          const b = this._whBatch;
          this._whBatch = null;
          const p = super.render(options, _options);
          p.then(r => b.done.forEach(f => f(r)), () => b.done.forEach(f => f(this)));
          return p;
        }
        return super.render(options, _options);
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

    // ── Совместимость с кодом V1 ────────────────────────────────────────────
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
      // Ленивые геттеры для совместимости с V1 (data/items/effects):
      // избегаем трёх глубоких toObject(false) всего актёра и 100+ предметов на каждом рендере.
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
      if (this.document?.documentName === "Item") {
        await ensureItemPartTemplate(this.document.type);
      } else if (this.document?.type === "character") {
        const tabs = [this._legacyTabs?.primary, ...(this._whWarm || [])].filter(Boolean);
        if (tabs.length) await Promise.all(tabs.map(t => ensureActorTabTemplate(t)));
      }
      const base = await super._prepareContext(options);
      const legacy = await this.getData(options);
      if (legacy && typeof legacy === "object") {
        // Копируем дескрипторы свойств без вызова ленивых геттеров (data/items/effects).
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
    _canDragStart(_selector) {
      return this.isEditable;
    }

    _canDragDrop(_selector) {
      return this.isEditable;
    }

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
      if (!part || part.dataset?.whDragBound) return;
      const DragDropCls = globalThis.foundry?.applications?.ux?.DragDrop?.implementation
        ?? globalThis.foundry?.applications?.ux?.DragDrop
        ?? globalThis.DragDrop;
      if (typeof DragDropCls !== "function") return;
      if (typeof this._onDrop !== "function" && typeof this._canDragDrop !== "function") return;
      if (part.dataset) part.dataset.whDragBound = "1";
      new DragDropCls({
        dragSelector: null,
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
        if (img.dataset.action) return;          // уже обработано V2 (data-action="editImage")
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
    }

    // ── Вкладки V1 ──────────────────────────────────────────────────────────
    _activateLegacyTabs(root) {
      for (const cfg of (this.constructor.defaultOptions.tabs || [])) {
        const nav = root.querySelector(cfg.navSelector);
        const content = cfg.contentSelector ? root.querySelector(cfg.contentSelector) : root;
        if (!nav || !content) continue;
        const group = nav.dataset.group || cfg.group || "primary";
        const items = [...nav.querySelectorAll("[data-tab]")];
        const getPanes = () => [...content.querySelectorAll(".tab[data-tab]")]
          .filter(p => !p.dataset.group || p.dataset.group === group)
          .filter(p => p.closest(cfg.contentSelector || "*") === content || !cfg.contentSelector);
        const names = new Set(items.map(i => i.dataset.tab));
        let active = this._legacyTabs[group];
        if (!active || !names.has(active)) active = names.has(cfg.initial) ? cfg.initial : items[0]?.dataset.tab;
        const apply = (tab, { fromRender = false } = {}) => {
          const prev = this._legacyTabs[group];
          const sameTabRender = fromRender && prev === tab;
          this._legacyTabs[group] = tab;
          if (group === "primary" && prev && prev !== tab) this._whWarm = [tab, prev];
          const panes = getPanes();
          for (const i of items) i.classList.toggle("active", i.dataset.tab === tab);
          for (const p of panes) {
            const isAct = p.dataset.tab === tab;
            if (isAct && sameTabRender) p.dataset.noEnter = "1";
            else delete p.dataset.noEnter;
            p.classList.toggle("active", isAct);
          }
          const lazyPane = panes.find(p => p.dataset.tab === tab && p.dataset.lazy);
          if (lazyPane) {
            // Точечная достройка одной вкладки на месте без перерисовки всего окна.
            if (typeof this._hydrateLazyTab === "function") this._hydrateLazyTab(lazyPane, tab);
            else this.render({ force: true });
          }
          if (tab) {
            this.element.setAttribute(`data-tab-${String(group).toLowerCase().replace(/[^a-z0-9-]/g, "")}`, tab);
          }
          if (group === "primary") {
            syncTerminalCasing(this.element, {
              actor: this.document || null,
              activeTab: tab || "",
              onXpClick: () => this.activateLegacyTab("advance")
            });
          }
          this._onLegacyTabChange?.(tab, group);
        };
        apply(active, { fromRender: true });
        for (const i of items) i.addEventListener("click", ev => {
          ev.preventDefault();
          if (i.dataset.tab !== this._legacyTabs[group]) apply(i.dataset.tab);
        });
      }
    }

    /** Программное переключение вкладки (аналог V1 this._tabs[0].activate). */
    activateLegacyTab(tab, group = "primary") {
      const root = this.element;
      const safeTab = String(tab ?? "").replace(/"/g, '\\"');
      let el = null;
      if (root && group) {
        const safeGroup = String(group).replace(/"/g, '\\"');
        el = root.querySelector(`nav[data-group="${safeGroup}"] [data-tab="${safeTab}"], nav [data-group="${safeGroup}"][data-tab="${safeTab}"]`);
        if (!el && group === "primary") {
          el = root.querySelector(`nav:not([data-group]) [data-tab="${safeTab}"]:not([data-group])`);
        }
      } else if (root) {
        el = root.querySelector(`nav [data-tab="${safeTab}"]`);
      }
      if (el) el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      else this._legacyTabs[group] = tab;   // окно ещё не отрисовано — вкладка при рендере
    }

    // ── Корпус когитатора ───────────────────────────────────────────────────
    /** Кнопка защиты от авто-синхронизации (flags.warhammer-dbc.lockSync) в шапке окна. */
    _syncLockSyncChrome() {
      const el = this.element;
      if (!el || typeof el.querySelector !== "function" || typeof document === "undefined") return;
      const header = el.querySelector(":scope > .window-header");
      if (!header) return;
      const doc = this.document;
      const canLock = (doc?.documentName === "Actor" || doc?.documentName === "Item")
        && this.isEditable && (game.user?.isGM || doc.isOwner);
      const existing = header.querySelector(":scope > .wh-lock-sync-btn");
      if (!canLock) { existing?.remove(); return; }
      const locked = Boolean(doc.getFlag?.("warhammer-dbc", "lockSync"));
      const label = locked ? "Защищено от синхронизации" : "Защитить от авто-синхронизации";
      const iconCls = locked ? "fa-solid fa-lock" : "fa-solid fa-lock-open";
      let btn = existing;
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.className = "header-control icon wh-lock-sync-btn";
        btn.dataset.action = "toggleLockSync";
        const firstCtrl = header.querySelector(":scope > .header-control");
        if (firstCtrl) firstCtrl.before(btn);
        else header.appendChild(btn);
      }
      btn.className = `header-control icon wh-lock-sync-btn ${iconCls}${locked ? " is-locked" : ""}`;
      btn.setAttribute("data-tooltip", label);
      btn.setAttribute("aria-label", label);
      btn.setAttribute("aria-pressed", locked ? "true" : "false");
      btn.style.color = locked ? "var(--cog-amber, #f5b942)" : "";

      // Синхронизируем пункт в выпадающем меню шапки, если оно уже отрендерено.
      const menuBtn = el.querySelector('.controls-dropdown [data-action="toggleLockSync"]');
      if (menuBtn) {
        const ico = menuBtn.querySelector("i");
        if (ico) ico.className = iconCls;
        const lbl = menuBtn.querySelector(".control-label");
        if (lbl) lbl.textContent = label;
      }
    }

    /** Латунная шапка: заклёпки, табличка, печать чистоты, строка состояния терминала и литания внизу. */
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
