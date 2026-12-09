// module/sheets/v2/dom-compat.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Foundry v14/v16 jQuery-hygiene bridge for sheets and ApplicationV2 windows:
//   • `wrapLegacyDom(target)` — uses global `$` while Foundry provides it
//     (v13/v14) and seamlessly falls back to a lightweight native DOM wrapper
//     (`NativeDomList`) when global `$` is absent (Foundry v16 / Node tests).
//   • `openContextMenu` / `closeContextMenu` — native DOM floating context menu
//     manager replacing ad-hoc jQuery `.wh-context-menu` and document click handlers.
// ─────────────────────────────────────────────────────────────────────────────

import { registerDomWrapper } from "../../helpers/dialog.mjs";

const _listenerStore = new WeakMap();

function _kebabToCamel(key) {
  return String(key || "").replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

function _parseDataValue(raw) {
  if (raw === undefined || raw === null) return undefined;
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (raw === "null") return null;
  if (raw !== "" && String(Number(raw)) === raw) return Number(raw);
  return raw;
}

function _normSelector(selector) {
  if (typeof selector !== "string") return "";
  return selector.replace(/:selected\b/g, ":checked");
}

function _closestEl(node, selector) {
  const el = node?.nodeType === 1 ? node : node?.parentElement;
  return el?.closest?.(selector) ?? null;
}

function _matchesSelector(el, selector) {
  if (!el || typeof selector !== "string") return false;
  const s = selector.trim();
  if (s === ":checked") return Boolean(el.checked || el.selected);
  if (s === ":disabled") return Boolean(el.disabled);
  if (s === ":visible") return el.offsetParent !== null;
  if (s === ":hidden") return el.offsetParent === null;
  if (typeof el.matches !== "function") return false;
  try {
    return el.matches(_normSelector(s));
  } catch {
    return false;
  }
}

function _parseEvents(eventsStr) {
  return String(eventsStr || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(tok => {
      const dot = tok.indexOf(".");
      return dot >= 0
        ? { type: tok.slice(0, dot), ns: tok.slice(dot + 1) }
        : { type: tok, ns: "" };
    });
}

function _eventProxy(ev, currentTarget) {
  return new Proxy(ev, {
    get(target, prop) {
      if (prop === "currentTarget") return currentTarget;
      const val = Reflect.get(target, prop, target);
      return typeof val === "function" ? val.bind(target) : val;
    }
  });
}

function _getRecords(el) {
  let list = _listenerStore.get(el);
  if (!list) {
    list = [];
    _listenerStore.set(el, list);
  }
  return list;
}

function _parseHtmlFragment(htmlStr) {
  if (typeof document === "undefined") return [];
  const tpl = document.createElement("template");
  tpl.innerHTML = String(htmlStr);
  return [...tpl.content.childNodes];
}

function _collectNodes(input) {
  if (!input) return [];
  if (input instanceof NativeDomList) return [...input];
  if (typeof input === "string") return _parseHtmlFragment(input);
  if (typeof input === "object" && (typeof input.nodeType === "number" || typeof input.querySelectorAll === "function" || typeof input.addEventListener === "function")) {
    return [input];
  }
  if (Array.isArray(input) || (typeof input.length === "number" && typeof input !== "function")) {
    const out = [];
    for (let i = 0; i < input.length; i++) {
      if (input[i]) out.push(input[i]);
    }
    return out;
  }
  return [input];
}

export class NativeDomList {
  constructor(nodes) {
    const unique = [];
    const seen = new Set();
    for (const n of _collectNodes(nodes)) {
      if (n && !seen.has(n)) {
        seen.add(n);
        unique.push(n);
      }
    }
    this.length = unique.length;
    for (let i = 0; i < unique.length; i++) this[i] = unique[i];
  }

  [Symbol.iterator]() {
    let i = 0;
    return {
      next: () => (i < this.length ? { value: this[i++], done: false } : { done: true })
    };
  }

  get id() { return this[0]?.id; }

  get(index) {
    if (index === undefined) return [...this];
    const i = index < 0 ? this.length + index : index;
    return this[i];
  }

  first() { return new NativeDomList(this[0] ? [this[0]] : []); }
  eq(index) {
    const el = this.get(index);
    return new NativeDomList(el ? [el] : []);
  }

  find(selector) {
    const norm = _normSelector(selector);
    const out = [];
    for (const el of this) {
      if (typeof el?.querySelectorAll !== "function") continue;
      try {
        out.push(...el.querySelectorAll(norm));
      } catch {
        // Unsupported pseudo-selector fallback: ignore gracefully
      }
    }
    return new NativeDomList(out);
  }

  closest(selector) {
    const norm = _normSelector(selector);
    const out = [];
    for (const el of this) {
      const hit = _closestEl(el, norm);
      if (hit) out.push(hit);
    }
    return new NativeDomList(out);
  }

  filter(selOrFn) {
    const out = [];
    for (let i = 0; i < this.length; i++) {
      const el = this[i];
      const ok = typeof selOrFn === "function"
        ? Boolean(selOrFn.call(el, i, el))
        : _matchesSelector(el, selOrFn);
      if (ok) out.push(el);
    }
    return new NativeDomList(out);
  }

  is(selOrFn) {
    for (let i = 0; i < this.length; i++) {
      const el = this[i];
      if (typeof selOrFn === "function" ? selOrFn.call(el, i, el) : _matchesSelector(el, selOrFn)) {
        return true;
      }
    }
    return false;
  }

  each(fn) {
    if (typeof fn !== "function") return this;
    for (let i = 0; i < this.length; i++) {
      if (fn.call(this[i], i, this[i]) === false) break;
    }
    return this;
  }

  map(fn) {
    const out = [];
    if (typeof fn === "function") {
      for (let i = 0; i < this.length; i++) {
        const res = fn.call(this[i], i, this[i]);
        if (res !== null && res !== undefined) out.push(res);
      }
    }
    return {
      length: out.length,
      get: (idx) => (idx === undefined ? out : out[idx < 0 ? out.length + idx : idx]),
      [Symbol.iterator]: () => out[Symbol.iterator]()
    };
  }

  on(events, selectorOrHandler, maybeHandler, _once = false) {
    const delegated = typeof selectorOrHandler === "string" && typeof maybeHandler === "function";
    const selector = delegated ? _normSelector(selectorOrHandler) : null;
    const handler = delegated ? maybeHandler : selectorOrHandler;
    if (typeof handler !== "function") return this;

    const specs = _parseEvents(events);
    for (const el of this) {
      if (typeof el?.addEventListener !== "function") continue;
      const records = _getRecords(el);
      for (const { type, ns } of specs) {
        if (!type) continue;
        const wrapped = (ev) => {
          if (selector) {
            const matched = _closestEl(ev.target, selector);
            if (!matched || (typeof el.contains === "function" && !el.contains(matched))) return;
            if (_once) {
              el.removeEventListener(type, wrapped);
              const idx = records.findIndex(r => r.wrapped === wrapped);
              if (idx >= 0) records.splice(idx, 1);
            }
            handler.call(matched, _eventProxy(ev, matched));
          } else {
            if (_once) {
              el.removeEventListener(type, wrapped);
              const idx = records.findIndex(r => r.wrapped === wrapped);
              if (idx >= 0) records.splice(idx, 1);
            }
            handler.call(el, ev);
          }
        };
        el.addEventListener(type, wrapped);
        records.push({ type, ns, selector, handler, wrapped });
      }
    }
    return this;
  }

  one(events, selectorOrHandler, maybeHandler) {
    return this.on(events, selectorOrHandler, maybeHandler, true);
  }

  off(events, selectorOrHandler, maybeHandler) {
    let selector = null;
    let handler = null;
    if (typeof selectorOrHandler === "string") {
      selector = _normSelector(selectorOrHandler);
      handler = typeof maybeHandler === "function" ? maybeHandler : null;
    } else if (typeof selectorOrHandler === "function") {
      handler = selectorOrHandler;
    }
    const specs = events ? _parseEvents(events) : [{ type: "", ns: "" }];
    for (const el of this) {
      const records = _listenerStore.get(el);
      if (!records?.length) continue;
      for (let i = records.length - 1; i >= 0; i--) {
        const rec = records[i];
        const match = specs.some(s =>
          (!s.type || s.type === rec.type) &&
          (!s.ns || s.ns === rec.ns) &&
          (selector === null || selector === rec.selector) &&
          (!handler || handler === rec.handler)
        );
        if (match) {
          el.removeEventListener?.(rec.type, rec.wrapped);
          records.splice(i, 1);
        }
      }
    }
    return this;
  }

  trigger(eventName) {
    const type = String(eventName || "").split(".")[0];
    if (!type) return this;
    for (const el of this) {
      if (typeof el?.dispatchEvent !== "function") continue;
      const ev = type === "click" && typeof MouseEvent === "function"
        ? new MouseEvent("click", { bubbles: true, cancelable: true })
        : new Event(type, { bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
    }
    return this;
  }

  val(value) {
    if (arguments.length === 0) return this[0]?.value;
    for (const el of this) {
      if (el && "value" in el) el.value = value ?? "";
    }
    return this;
  }

  prop(name, value) {
    if (arguments.length === 1) return this[0]?.[name];
    for (const el of this) {
      if (el) el[name] = value;
    }
    return this;
  }

  attr(name, value) {
    if (arguments.length === 1) return this[0]?.getAttribute?.(name) ?? undefined;
    for (const el of this) {
      if (value === null || value === undefined || value === false) el?.removeAttribute?.(name);
      else el?.setAttribute?.(name, String(value));
    }
    return this;
  }

  removeAttr(name) {
    for (const el of this) el?.removeAttribute?.(name);
    return this;
  }

  data(key, value) {
    if (arguments.length === 0) return this[0]?.dataset ? { ...this[0].dataset } : {};
    const camel = _kebabToCamel(key);
    if (arguments.length === 1) {
      const ds = this[0]?.dataset;
      if (!ds || !(camel in ds)) return undefined;
      return _parseDataValue(ds[camel]);
    }
    for (const el of this) {
      if (el?.dataset) el.dataset[camel] = String(value);
    }
    return this;
  }

  text(value) {
    if (arguments.length === 0) {
      let out = "";
      for (const el of this) out += el?.textContent ?? "";
      return out;
    }
    const str = value == null ? "" : String(value);
    for (const el of this) {
      if (el) el.textContent = str;
    }
    return this;
  }

  html(value) {
    if (arguments.length === 0) return this[0]?.innerHTML;
    const str = value == null ? "" : String(value);
    for (const el of this) {
      if (el) el.innerHTML = str;
    }
    return this;
  }

  empty() {
    for (const el of this) {
      if (el) el.textContent = "";
    }
    return this;
  }

  append(content) {
    for (const el of this) {
      if (!el?.append) continue;
      if (typeof content === "string") {
        el.insertAdjacentHTML?.("beforeend", content);
      } else if (content instanceof NativeDomList) {
        for (const child of content) el.append(child);
      } else if (content) {
        el.append(content);
      }
    }
    return this;
  }

  remove() {
    for (const el of this) el?.remove?.();
    return this;
  }

  addClass(cls) {
    const names = String(cls || "").trim().split(/\s+/).filter(Boolean);
    for (const el of this) el?.classList?.add?.(...names);
    return this;
  }

  removeClass(cls) {
    const names = String(cls || "").trim().split(/\s+/).filter(Boolean);
    for (const el of this) el?.classList?.remove?.(...names);
    return this;
  }

  toggleClass(cls, force) {
    const names = String(cls || "").trim().split(/\s+/).filter(Boolean);
    for (const el of this) {
      if (!el?.classList) continue;
      for (const n of names) {
        if (force === undefined) el.classList.toggle(n);
        else el.classList.toggle(n, Boolean(force));
      }
    }
    return this;
  }

  hasClass(cls) {
    for (const el of this) {
      if (el?.classList?.contains?.(cls)) return true;
    }
    return false;
  }

  css(propOrObj, value) {
    if (typeof propOrObj === "string" && arguments.length === 1) {
      const el = this[0];
      if (!el) return undefined;
      return el.style?.[propOrObj] || (typeof getComputedStyle === "function" ? getComputedStyle(el)[propOrObj] : "");
    }
    const entries = typeof propOrObj === "string"
      ? [[propOrObj, value]]
      : Object.entries(propOrObj || {});
    for (const el of this) {
      if (!el?.style) continue;
      for (const [k, v] of entries) el.style[k] = v ?? "";
    }
    return this;
  }

  show() {
    for (const el of this) {
      if (el?.style) el.style.display = "";
    }
    return this;
  }

  hide() {
    for (const el of this) {
      if (el?.style) el.style.display = "none";
    }
    return this;
  }

  toggle(force) {
    for (const el of this) {
      if (!el?.style) continue;
      const show = force !== undefined ? Boolean(force) : el.style.display === "none";
      el.style.display = show ? "" : "none";
    }
    return this;
  }
}

for (const evName of ["click", "change", "input", "keydown", "keyup", "submit", "contextmenu", "focus", "blur"]) {
  NativeDomList.prototype[evName] = function (fn) {
    return typeof fn === "function" ? this.on(evName, fn) : this.trigger(evName);
  };
}

/**
 * Wrap a DOM node for legacy `activateListeners(html)` / `_bindTabListeners(html)`
 * consumers. Uses Foundry's `$` while present (v13/v14) and falls back to
 * `NativeDomList` when global `$` is unavailable (Foundry v16 / Node).
 */
export function wrapLegacyDom(target) {
  if (!target) return target;
  if (typeof globalThis.$ === "function") return globalThis.$(target);
  if (target instanceof NativeDomList) return target;
  return new NativeDomList(target);
}

registerDomWrapper(wrapLegacyDom);

// ── Native DOM floating context menu (`.wh-context-menu`) ───────────────────

let _activeCtx = null;

/** Close and clean up any active `.wh-context-menu` and its document listeners. */
export function closeContextMenu() {
  if (_activeCtx) {
    if (_activeCtx.timer) clearTimeout(_activeCtx.timer);
    if (typeof document !== "undefined") {
      if (_activeCtx.onDocClick) document.removeEventListener("click", _activeCtx.onDocClick);
      if (_activeCtx.onDocKey) document.removeEventListener("keydown", _activeCtx.onDocKey);
    }
    _activeCtx.el?.remove?.();
    _activeCtx = null;
  }
  if (typeof document !== "undefined") {
    document.querySelectorAll(".wh-context-menu").forEach(el => el.remove());
  }
}

/**
 * Mount a floating `.wh-context-menu` via native DOM with automatic dismissal
 * on outside click and (optionally) Escape key.
 */
export function openContextMenu({ html, x = 0, y = 0, delay = 50, escape = true, clamp = null } = {}) {
  closeContextMenu();
  if (typeof document === "undefined" || !html) return null;
  const tpl = document.createElement("template");
  tpl.innerHTML = String(html).trim();
  const menu = tpl.content.firstElementChild;
  if (!menu) return null;
  menu.style.position = "fixed";
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
  document.body.appendChild(menu);
  if (typeof clamp === "function") {
    const pos = clamp(menu.getBoundingClientRect());
    if (pos) {
      menu.style.left = `${pos.left}px`;
      menu.style.top = `${pos.top}px`;
    }
  }
  const state = { el: menu, timer: null, onDocClick: null, onDocKey: null };
  _activeCtx = state;
  state.timer = setTimeout(() => {
    state.timer = null;
    if (_activeCtx !== state) return;
    state.onDocClick = () => closeContextMenu();
    document.addEventListener("click", state.onDocClick, { once: true });
    if (escape) {
      state.onDocKey = (e) => { if (e.key === "Escape") closeContextMenu(); };
      document.addEventListener("keydown", state.onDocKey);
    }
  }, delay);
  return { menu, close: closeContextMenu };
}
