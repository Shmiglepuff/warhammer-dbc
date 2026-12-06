// module/helpers/dialog.mjs
// Адаптер классического Dialog V1 -> foundry.applications.api.DialogV2 (Foundry v13+/v14+).

function wrapHtml(el) {
  if (!el) return el;
  return typeof globalThis.$ === "function" ? globalThis.$(el) : el;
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
    const src = this.data.buttons || {};
    const def = this.data.default;
    const out = [];
    for (const [action, btn] of Object.entries(src)) {
      if (!btn || btn.condition === false) continue;
      const entry = {
        action,
        label: btn.label || action,
        default: action === def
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
      const rawContent = String(this.data.content || "");
      const cleanHtml = globalThis.foundry?.utils?.cleanHTML;
      const content = typeof cleanHtml === "function" ? cleanHtml(rawContent) : rawContent;
      const builtButtons = this._buildButtons();
      if (this._v2.options) {
        this._v2.options.content = content;
        if (this._v2.options.window && this.data.title !== undefined) {
          this._v2.options.window.title = this.data.title || "";
        }
        const btnMap = {};
        for (const b of builtButtons) {
          btnMap[b.action] = b;
          if (this._v2.options.actions && DialogV2._onClickButton) {
            this._v2.options.actions[b.action] = DialogV2._onClickButton;
          }
        }
        this._v2.options.buttons = btnMap;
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
    const owner = this;

    class LegacyBridgeDialogV2 extends DialogV2 {
      async _onRender(context, renderOpts) {
        if (super._onRender) await super._onRender(context, renderOpts);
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
        if (typeof d.close === "function") d.close(wrapHtml(el));
        return res;
      }
    }

    const pos = {};
    if (o.width !== undefined) pos.width = o.width;
    if (o.height !== undefined) pos.height = o.height;
    if (o.top !== undefined) pos.top = o.top;
    if (o.left !== undefined) pos.left = o.left;

    const hasCallerButtons = Object.values(d.buttons || {}).some(b => b && b.condition !== false);
    const classes = normalizeClasses([
      ...(Array.isArray(o.classes) ? o.classes : typeof o.classes === "string" ? o.classes.split(/\s+/) : []),
      ...(hasCallerButtons ? [] : ["wh-dialog-no-buttons"])
    ]);
    const buttons = this._buildButtons();

    this._v2 = new LegacyBridgeDialogV2({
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
    owner._v2 = this._v2;
    this._v2.render({ force: !!force });
    return this;
  }

  static async confirm({ title = "", content = "", yes, no, defaultYes = true, rejectClose = false, options = {} } = {}) {
    const DialogV2 = resolveDialogV2();
    if (!DialogV2?.confirm) {
      throw new Error("DialogV2.confirm is unavailable");
    }
    const res = await DialogV2.confirm({
      window: { title },
      classes: normalizeClasses(options?.classes),
      position: options?.width ? { width: options.width } : {},
      content,
      defaultYes,
      rejectClose,
      yes: yes ? { callback: (_ev, _btn, dlg) => yes(wrapHtml(dlg?.element)) } : undefined,
      no: no ? { callback: (_ev, _btn, dlg) => no(wrapHtml(dlg?.element)) } : undefined
    });
    return res;
  }

  static async prompt({ title = "", content = "", label = "OK", callback, rejectClose = false, options = {} } = {}) {
    const DialogV2 = resolveDialogV2();
    if (!DialogV2?.prompt) {
      throw new Error("DialogV2.prompt is unavailable");
    }
    return DialogV2.prompt({
      window: { title },
      classes: normalizeClasses(options?.classes),
      position: options?.width ? { width: options.width } : {},
      content,
      ok: {
        label,
        callback: callback ? (_ev, _btn, dlg) => callback(wrapHtml(dlg?.element)) : undefined
      },
      rejectClose
    });
  }
}
