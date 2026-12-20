// module/sheets/v2/legacy-app.mjs
// Адаптер окон Application V1 -> ApplicationV2 + HandlebarsApplicationMixin (Foundry v13+/v14+).
import { decorateCogFrame, randomLitany } from "./legacy-sheet.mjs";
import { wrapLegacyDom } from "./dom-compat.mjs";

function _api() {
  return globalThis.foundry?.applications?.api || {};
}

function _FallbackBase() {
  return class {};
}

/**
 * Создаёт базовый класс окна ApplicationV2 с контрактом V1
 * (`static get defaultOptions()`, `getData()`, `activateListeners($part)`).
 * Работает как в Foundry (лежит в глобальном `foundry.applications.api`),
 * так и в Node-тестах через мок `globalThis.foundry.applications.api`.
 */
export function createWhAppBase() {
  const { ApplicationV2, HandlebarsApplicationMixin } = _api();
  const CoreBase = (ApplicationV2 && HandlebarsApplicationMixin)
    ? HandlebarsApplicationMixin(ApplicationV2)
    : _FallbackBase();

  return class WhAppBase extends CoreBase {
    static get defaultOptions() {
      return {
        id: "",
        classes: [],
        title: "",
        template: "",
        width: 520,
        height: "auto",
        resizable: true,
        minimizable: true,
        tabs: [],
        scrollY: []
      };
    }

    static DEFAULT_OPTIONS = {
      window: { resizable: true, minimizable: true },
      classes: ["warhammer-dbc"]
    };

    static get PARTS() {
      const d = this.defaultOptions;
      return {
        main: {
          template: d.template || "",
          scrollable: ["", ...(d.scrollY || [])]
        }
      };
    }

    _legacyTabs = {};
    _litany = randomLitany();
    _cantSeed = Math.floor(Math.random() * 1e5);

    _initializeApplicationOptions(options = {}) {
      const d = this.constructor.defaultOptions || {};
      const vw = Number(globalThis.innerWidth) || 0;
      const vh = Number(globalThis.innerHeight) || 0;
      const rawW = d.width ?? 520;
      const rawH = d.height ?? "auto";
      const initW = (typeof rawW === "number" && vw >= 320) ? Math.min(rawW, Math.max(280, vw - 20)) : rawW;
      const initH = (typeof rawH === "number" && vh >= 240) ? Math.min(rawH, Math.max(200, vh - 20)) : rawH;
      const mapped = {
        classes: [...(d.classes || [])],
        position: { width: initW, height: initH },
        window: {
          title: d.title || "",
          resizable: d.resizable ?? true,
          minimizable: d.minimizable ?? true
        }
      };
      if (d.id) mapped.id = d.id;
      const mergeFn = globalThis.foundry?.utils?.mergeObject
        ?? ((a, b) => ({ ...a, ...b }));
      return super._initializeApplicationOptions
        ? super._initializeApplicationOptions(mergeFn(mapped, options, { inplace: false }))
        : mergeFn(mapped, options, { inplace: false });
    }

    get title() {
      return this.options?.title || this.options?.window?.title || super.title || "";
    }

    async getData() {
      return {};
    }

    async _prepareContext(options) {
      const base = super._prepareContext ? await super._prepareContext(options) : {};
      const legacy = await this.getData(options);
      return Object.assign({}, base, legacy);
    }

    activateListeners() {}

    _getHeaderButtons() {
      return [];
    }

    _getHeaderControls() {
      const base = super._getHeaderControls ? super._getHeaderControls() : [];
      if (typeof this._getHeaderButtons !== "function") return base;
      const legacy = this._getHeaderButtons() || [];
      if (!legacy.length) return base;
      this._legacyHeaderBtns = new Map();
      const mapped = [];
      for (let i = 0; i < legacy.length; i++) {
        const b = legacy[i];
        if (!b) continue;
        const slug = String(b.class || b.action || `legacy-${i}`).trim().replace(/\s+/g, "-");
        const action = `wh-hdr-${slug}`;
        this._legacyHeaderBtns.set(action, b);
        mapped.push({
          action,
          icon: b.icon || "fa-solid fa-gear",
          label: b.label || slug
        });
      }
      const seen = new Set(mapped.map(c => c.action));
      return [...mapped, ...base.filter(c => !seen.has(c.action))];
    }

    _onClickAction(event, target) {
      const action = target?.dataset?.action;
      const btn = action ? this._legacyHeaderBtns?.get(action) : null;
      if (typeof btn?.onclick === "function") {
        event?.preventDefault?.();
        return btn.onclick(event, target);
      }
      return super._onClickAction ? super._onClickAction(event, target) : undefined;
    }

    close(options) {
      const next = options && typeof options === "object"
        ? (options.animate === undefined ? { ...options, animate: false } : options)
        : { animate: false };
      return super.close ? super.close(next) : this;
    }

    render(options = {}, _options = {}) {
      if (typeof options === "boolean") {
        return super.render ? super.render({ force: options }) : this;
      }
      return super.render ? super.render(options, _options) : this;
    }

    _activateLegacyTabs(root) {
      for (const cfg of (this.constructor.defaultOptions?.tabs || [])) {
        const nav = root?.querySelector?.(cfg.navSelector);
        const content = cfg.contentSelector ? root?.querySelector?.(cfg.contentSelector) : root;
        if (!nav || !content) continue;
        const group = nav.dataset.group || cfg.group || "primary";
        const items = [...nav.querySelectorAll("[data-tab]")];
        const getPanes = () => [...content.querySelectorAll(".tab[data-tab]")]
          .filter(p => !p.dataset.group || p.dataset.group === group)
          .filter(p => p.closest(cfg.contentSelector || "*") === content || !cfg.contentSelector);
        const names = new Set(items.map(i => i.dataset.tab));
        let active = this._legacyTabs[group];
        if (!active || !names.has(active)) {
          active = names.has(cfg.initial) ? cfg.initial : items[0]?.dataset.tab;
        }
        const apply = (tab, { fromRender = false } = {}) => {
          const sameTabRender = fromRender && this._legacyTabs[group] === tab;
          this._legacyTabs[group] = tab;
          for (const i of items) i.classList.toggle("active", i.dataset.tab === tab);
          for (const p of getPanes()) {
            const isAct = p.dataset.tab === tab;
            if (isAct && sameTabRender) p.dataset.noEnter = "1";
            else delete p.dataset.noEnter;
            p.classList.toggle("active", isAct);
          }
        };
        apply(active, { fromRender: true });
        for (const i of items) {
          i.addEventListener("click", ev => {
            ev.preventDefault();
            if (i.dataset.tab !== this._legacyTabs[group]) apply(i.dataset.tab);
          });
        }
      }
    }

    async _onRender(context, options) {
      if (super._onRender) await super._onRender(context, options);
      const part = this.element?.querySelector?.('[data-application-part="main"]') ?? this.element;
      if (this.element?.classList?.contains?.("wh-cog")) {
        decorateCogFrame(this.element, this._litany, this._cantSeed);
      }
      this._activateLegacyTabs(part);
      const wrapped = wrapLegacyDom(part);
      this.activateListeners(wrapped);
    }
  };
}

export const WhAppBase = createWhAppBase();
