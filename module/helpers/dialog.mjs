// module/helpers/dialog.mjs
// Адаптер классического Dialog V1 -> foundry.applications.api.DialogV2 (Foundry v13+/v14+).

let _domWrapper = null;
let _sectorDialogTopZ = 140;

function elevateAboveSectorDrawer(el) {
  if (!el?.style) return;
  const sec = globalThis.document?.getElementById?.("wh-sector");
  if (!sec?.classList?.contains?.("open")) return;
  const cur = Number.parseInt(el.style.zIndex || "0", 10) || 0;
  if (cur < 140) {
    _sectorDialogTopZ += 1;
    el.style.zIndex = String(_sectorDialogTopZ);
  }
}

/**
 * Регистрация резервной DOM-обёртки (вызывается из sheets/v2/dom-compat.mjs при загрузке),
 * чтобы `dialog.mjs` не имел запрещённых импортов вверх из `sheets/` и поддерживал
 * jQuery-подобные колбэки в Foundry v16 без глобального `$`.
 */
export function registerDomWrapper(fn) {
  _domWrapper = typeof fn === "function" ? fn : null;
}

function wrapHtml(el) {
  if (!el) return el;
  if (typeof globalThis.$ === "function") return globalThis.$(el);
  return _domWrapper ? _domWrapper(el) : el;
}

function parseIconClass(iconHtml) {
  if (!iconHtml) return "";
  const m = String(iconHtml).match(/class\s*=\s*["']([^"']+)["']/i);
  if (m) return m[1];
  if (/^fa[-\s]/i.test(String(iconHtml).trim())) return String(iconHtml).trim();
  return "";
}

function resolveDialogV2() {
  return globalThis.foundry?.applications?.api?.DialogV2;
}

function normalizeClasses(cls) {
  const extra = Array.isArray(cls)
    ? cls
    : typeof cls === "string"
      ? cls.split(/\s+/)
      : [];
  return [...new Set(["warhammer-dbc", ...extra].filter(Boolean))];
}

function buildDialogPosition(o = {}) {
  const pos = {};
  const vw = Number(globalThis.innerWidth) || 0;
  const vh = Number(globalThis.innerHeight) || 0;
  if (o?.width !== undefined) {
    pos.width = (typeof o.width === "number" && vw >= 320)
      ? Math.min(o.width, Math.max(280, vw - 24))
      : o.width;
  }
  if (o?.height !== undefined) {
    pos.height = (typeof o.height === "number" && vh >= 240)
      ? Math.min(o.height, Math.max(200, vh - 24))
      : o.height;
  }
  if (o?.top !== undefined) pos.top = o.top;
  if (o?.left !== undefined) pos.left = o.left;
  return pos;
}

/**
 * Полноценный переходник Dialog V1 → DialogV2:
 * поддерживает `new WhDialog(data, options).render(true)`, `dlg.close()`,
 * `dlg.bringToFront()`, jQuery-колбэки `render(html)` и `button.callback(html)`,
 * а также `WhDialog.confirm(...)` и `WhDialog.prompt(...)`.
 */
export class WhDialog {
  constructor(data = {}, options = {}) {
    this.data = data || {};
    this.options = options || {};
    this._v2 = null;
  }

  get element() { return this._v2?.element ?? null; }
  get rendered() { return !!this._v2?.rendered; }

  bringToFront() { return this._v2?.bringToFront?.(); }
  setPosition(pos) { return this._v2?.setPosition?.(pos); }
  close(opts) {
    const next = opts && typeof opts === "object"
      ? (opts.animate === undefined ? { ...opts, animate: false } : opts)
      : { animate: false };
    return this._v2?.close?.(next);
  }

  _buildButtons() {
    const src = this.data.buttons;
    const def = this.data.default;
    const entries = Array.isArray(src)
      ? src.map((btn, i) => [btn?.action || `btn${i}`, btn])
      : Object.entries(src || {});
    const out = [];
    for (const [action, btn] of entries) {
      if (!btn || btn.condition === false) continue;
      const entry = {
        action,
        label: btn.label || action,
        default: btn.default !== undefined ? Boolean(btn.default) : action === def
      };
      const iconCls = parseIconClass(btn.icon);
      if (iconCls) entry.icon = iconCls;
      if (typeof btn.callback === "function") {
        entry.callback = (_ev, _button, dialog) => {
          const el = dialog?.element ?? this._v2?.element;
          return btn.callback(wrapHtml(el));
        };
      }
      out.push(entry);
    }
    if (!out.length) {
      // Foundry v14 DialogV2 требует хотя бы одну кнопку в config.buttons.
      out.push({ action: "close", label: "Закрыть", icon: "fa-solid fa-xmark", default: true });
    }
    return out;
  }

  render(force = true) {
    const DialogV2 = resolveDialogV2();
    if (!DialogV2) {
      throw new Error("DialogV2 is unavailable in globalThis.foundry.applications.api");
    }
    if (this._v2?.rendered) {
      const content = String(this.data.content || "");
      const builtButtons = this._buildButtons();
      if (this._v2.options) {
        this._v2.options.content = content;
        if (this._v2.options.window && this.data.title !== undefined) {
          this._v2.options.window.title = this.data.title || "";
        }
        // Foundry v13/v14 DialogV2 хранит options.buttons как массив (Array), а не plain object.
        this._v2.options.buttons = builtButtons;
      }
      if (this._v2.config) {
        this._v2.config.content = content;
        this._v2.config.buttons = builtButtons;
        if (this._v2.config.window && this.data.title !== undefined) {
          this._v2.config.window.title = this.data.title || "";
        }
      }
      this._v2.render({ force: !!force });
      return this;
    }

    const d = this.data;
    const o = this.options;
    let closeFired = false;

    class LegacyBridgeDialogV2 extends DialogV2 {
      async _onRender(context, renderOpts) {
        if (super._onRender) await super._onRender(context, renderOpts);
        elevateAboveSectorDrawer(this.element);
        if (typeof d.render === "function") {
          d.render(wrapHtml(this.element));
        }
      }

      async close(closeOpts) {
        const el = this.element;
        const next = closeOpts && typeof closeOpts === "object"
          ? (closeOpts.animate === undefined ? { ...closeOpts, animate: false } : closeOpts)
          : { animate: false };
        const res = super.close ? await super.close(next) : undefined;
        if (!closeFired && typeof d.close === "function") {
          closeFired = true;
          d.close(wrapHtml(el));
        }
        return res;
      }
    }

    const pos = buildDialogPosition(o);

    const rawBtns = Array.isArray(d.buttons) ? d.buttons : Object.values(d.buttons || {});
    const hasCallerButtons = rawBtns.some(b => b && b.condition !== false);
    const classes = normalizeClasses([
      ...(Array.isArray(o.classes) ? o.classes : typeof o.classes === "string" ? o.classes.split(/\s+/) : []),
      ...(hasCallerButtons ? [] : ["wh-dialog-no-buttons"])
    ]);
    const buttons = this._buildButtons();

    this._v2 = new LegacyBridgeDialogV2({
      ...(o.id ? { id: o.id } : {}),
      window: {
        title: d.title || "",
        resizable: o.resizable ?? false
      },
      position: pos,
      classes,
      content: d.content || "",
      buttons,
      rejectClose: false
    });
    this._v2.render({ force: !!force });
    return this;
  }

  static async confirm({ title = "", content = "", yes, no, render, defaultYes = true, rejectClose = false, options = {} } = {}) {
    const DialogV2 = resolveDialogV2();
    if (!DialogV2?.confirm) {
      throw new Error("DialogV2.confirm is unavailable");
    }
    const res = await DialogV2.confirm({
      ...(options?.id ? { id: options.id } : {}),
      window: {
        title,
        ...(options?.resizable !== undefined ? { resizable: Boolean(options.resizable) } : {})
      },
      classes: normalizeClasses(options?.classes),
      position: buildDialogPosition(options),
      content,
      defaultYes,
      rejectClose,
      render: (_ev, dlg) => {
        elevateAboveSectorDrawer(dlg?.element);
        if (typeof render === "function") render(wrapHtml(dlg?.element));
      },
      yes: yes ? {
        callback: async (_ev, _btn, dlg) => {
          const r = await yes(wrapHtml(dlg?.element));
          return r === undefined ? true : r;
        }
      } : undefined,
      no: no ? { callback: (_ev, _btn, dlg) => no(wrapHtml(dlg?.element)) } : undefined
    });
    return res;
  }

  static async prompt({ title = "", content = "", label = "OK", callback, render, rejectClose = false, options = {} } = {}) {
    const DialogV2 = resolveDialogV2();
    if (!DialogV2?.prompt) {
      throw new Error("DialogV2.prompt is unavailable");
    }
    return DialogV2.prompt({
      ...(options?.id ? { id: options.id } : {}),
      window: {
        title,
        ...(options?.resizable !== undefined ? { resizable: Boolean(options.resizable) } : {})
      },
      classes: normalizeClasses(options?.classes),
      position: buildDialogPosition(options),
      content,
      render: (_ev, dlg) => {
        elevateAboveSectorDrawer(dlg?.element);
        if (typeof render === "function") render(wrapHtml(dlg?.element));
      },
      ok: {
        label,
        callback: callback ? (_ev, _btn, dlg) => callback(wrapHtml(dlg?.element)) : undefined
      },
      rejectClose
    });
  }
}
