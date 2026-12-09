// module/ui/select-skin-popup.mjs
// Управление DOM выпадающего меню <select>, позиционированием, навигацией, typeahead и очисткой при закрытии <dialog>.

import { isSkinnedSelect, isOptionDisabled, resolvePopupHost, syncThemeTokens } from "./select-skin-theme.mjs";

let _popup = null;
let _activeSelect = null;
let _items = [];
let _focusIdx = -1;
let _typeBuf = "";
let _typeTimer = null;
let _boundDialog = null;

function _onHostDialogClose() {
  closeSelectPopup();
}

function _unbindDialogClose() {
  if (_boundDialog) {
    try { _boundDialog.removeEventListener("close", _onHostDialogClose); } catch { /* ignore */ }
    _boundDialog = null;
  }
}

export function getPopup() { return _popup; }
export function getActiveSelect() { return _activeSelect; }
export function getPopupItems() { return _items; }
export function getFocusIdx() { return _focusIdx; }

export function resetTypeahead() {
  if (_typeTimer) {
    clearTimeout(_typeTimer);
    _typeTimer = null;
  }
  _typeBuf = "";
}

export function _getTypeaheadStateForTests() {
  return { buf: _typeBuf, timerActive: _typeTimer !== null, activeSelect: _activeSelect };
}

export function handleTypeaheadChar(ch) {
  _typeBuf += String(ch).toLowerCase();
  if (_typeTimer) clearTimeout(_typeTimer);
  _typeTimer = setTimeout(() => {
    _typeTimer = null;
    _typeBuf = "";
  }, 650);
  const hit = _items.findIndex(it => !isOptionDisabled(it.opt) && (it.opt.textContent || "").trim().toLowerCase().startsWith(_typeBuf));
  if (hit >= 0) {
    setActiveItem(hit, true);
    return true;
  }
  return false;
}

export function setActiveItem(idx, scroll = true) {
  if (!_items.length) {
    _focusIdx = -1;
    _activeSelect?.removeAttribute?.("aria-activedescendant");
    return;
  }
  const bounded = Math.max(0, Math.min(_items.length - 1, idx));
  for (let i = 0; i < _items.length; i++) {
    _items[i].btn.classList.toggle("is-active", i === bounded);
  }
  _focusIdx = bounded;
  if (_activeSelect && _items[bounded]?.btn?.id) {
    _activeSelect.setAttribute("aria-activedescendant", _items[bounded].btn.id);
  }
  if (scroll) {
    _items[bounded].btn.scrollIntoView({ block: "nearest" });
  }
}

export function findNextEnabled(start, delta) {
  if (!_items.length) return -1;
  let i = start;
  for (let steps = 0; steps < _items.length; steps++) {
    i = (i + delta + _items.length) % _items.length;
    if (!isOptionDisabled(_items[i].opt)) return i;
  }
  return -1;
}

function buildOptionsDOM(popup, select) {
  popup.innerHTML = "";
  _items = [];
  const list = document.createElement("div");
  list.className = "wh-sel-list";

  const addOption = (opt, indented = false) => {
    if (opt.hidden) return;
    const disabled = isOptionDisabled(opt);
    const itemIdx = _items.length;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = `wh-sel-opt-${itemIdx}`;
    btn.className = "wh-sel-opt";
    if (indented) btn.classList.add("is-grouped");
    if (disabled) btn.classList.add("is-disabled");
    if (opt.value === "") btn.classList.add("is-empty");
    if (opt.selected) btn.classList.add("is-selected");
    btn.disabled = disabled;
    btn.setAttribute("role", "option");
    btn.setAttribute("aria-selected", opt.selected ? "true" : "false");
    if (disabled) btn.setAttribute("aria-disabled", "true");
    btn.dataset.optIndex = String(opt.index);

    const mark = document.createElement("span");
    mark.className = "wh-sel-check";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = opt.selected ? "✓" : "";

    const label = document.createElement("span");
    label.className = "wh-sel-label";
    label.textContent = opt.textContent?.trim() ?? "";

    btn.append(mark, label);

    btn.addEventListener("pointerenter", () => {
      if (!isOptionDisabled(opt)) setActiveItem(itemIdx, false);
    });
    btn.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (isOptionDisabled(opt)) return;
      commitOption(opt.index);
    });

    _items.push({ btn, opt });
    list.append(btn);
  };

  for (const child of select.children) {
    if (child.tagName === "OPTGROUP") {
      if (child.hidden) continue;
      const grp = document.createElement("div");
      grp.className = "wh-sel-group";
      if (child.disabled) grp.classList.add("is-disabled");
      grp.setAttribute("role", "presentation");
      grp.textContent = child.label || "";
      list.append(grp);
      for (const opt of child.children) {
        if (opt.tagName === "OPTION") addOption(opt, true);
      }
    } else if (child.tagName === "OPTION") {
      addOption(child, false);
    }
  }

  popup.append(list);
}

function positionPopup(popup, select) {
  const rect = select.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gap = 3;
  const margin = 8;

  const minW = Math.max(rect.width, 160);
  const maxW = Math.min(440, vw - margin * 2);
  popup.style.minWidth = `${Math.round(minW)}px`;
  popup.style.maxWidth = `${Math.round(maxW)}px`;

  const spaceBelow = vh - rect.bottom - margin - gap;
  const spaceAbove = rect.top - margin - gap;
  const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
  const availH = Math.max(120, Math.min(380, openUp ? spaceAbove : spaceBelow));
  popup.style.maxHeight = `${Math.round(availH)}px`;

  const pRect = popup.getBoundingClientRect();
  let left = rect.left;
  if (left + pRect.width > vw - margin) {
    left = Math.max(margin, vw - margin - pRect.width);
  }
  if (left < margin) left = margin;

  let top = openUp
    ? Math.max(margin, rect.top - pRect.height - gap)
    : Math.max(margin, Math.min(vh - margin - pRect.height, rect.bottom + gap));

  popup.style.left = `${Math.round(left)}px`;
  popup.style.top = `${Math.round(top)}px`;
  popup.classList.toggle("is-above", openUp);
}

function ensurePopup(host = document.body) {
  const targetHost = host && host.isConnected ? host : document.body;
  if (!_popup) {
    const el = document.createElement("div");
    el.id = "wh-select-popup";
    el.className = "wh-sel-popup";
    el.setAttribute("role", "listbox");
    el.style.display = "none";
    if (typeof HTMLElement !== "undefined" && "popover" in HTMLElement.prototype) {
      el.setAttribute("popover", "manual");
    }
    _popup = el;
  }
  if (_popup.parentNode !== targetHost) {
    try {
      if (typeof _popup.hidePopover === "function" && _popup.matches(":popover-open")) {
        _popup.hidePopover();
      }
    } catch { /* ignore */ }
    targetHost.append(_popup);
  }
  return _popup;
}

export function closeSelectPopup({ restoreFocus = false } = {}) {
  resetTypeahead();
  _unbindDialogClose();
  const prev = _activeSelect;
  if (_activeSelect) {
    _activeSelect.classList.remove("wh-sel-open");
    _activeSelect.removeAttribute("aria-expanded");
    _activeSelect.removeAttribute("aria-controls");
    _activeSelect.removeAttribute("aria-activedescendant");
  }
  _activeSelect = null;
  _items = [];
  _focusIdx = -1;
  if (_popup) {
    try {
      if (typeof _popup.hidePopover === "function" && _popup.matches(":popover-open")) {
        _popup.hidePopover();
      }
    } catch { /* ignore */ }
    _popup.classList.remove("is-open", "is-above");
    _popup.style.display = "none";
    if (globalThis.document?.body && _popup.parentNode && _popup.parentNode !== document.body) {
      document.body.append(_popup);
    }
  }
  if (restoreFocus && prev?.isConnected) {
    try { prev.focus({ preventScroll: true }); } catch { /* ignore */ }
  }
}

export function commitOption(optIndex) {
  const select = _activeSelect;
  if (!select || !select.isConnected) {
    closeSelectPopup();
    return;
  }
  const opt = select.options?.[optIndex];
  const prevValue = select.value;
  const prevIdx = select.selectedIndex;
  if (opt && !isOptionDisabled(opt)) {
    select.selectedIndex = optIndex;
    opt.selected = true;
  }
  closeSelectPopup({ restoreFocus: true });
  if (select.value !== prevValue || select.selectedIndex !== prevIdx) {
    select.dispatchEvent(new Event("input", { bubbles: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

export function openSelectPopup(select) {
  if (!isSkinnedSelect(select) || !select.isConnected) return false;
  if (_activeSelect === select && _popup?.classList.contains("is-open")) {
    closeSelectPopup({ restoreFocus: true });
    return true;
  }
  closeSelectPopup();

  // Монтируем меню внутри ближайшего открытого modal <dialog> (top-layer!),
  // иначе модальная инертность блокирует клики по выпадающему списку в DialogV2.
  const host = resolvePopupHost(select);
  const popup = ensurePopup(host);
  _activeSelect = select;
  select.classList.add("wh-sel-open");
  select.setAttribute("aria-expanded", "true");
  select.setAttribute("aria-controls", popup.id);

  // Отслеживаем закрытие родительского <dialog>, чтобы немедленно освободить DOM-ссылки.
  const dlg = host?.tagName === "DIALOG" ? host : select.closest?.("dialog");
  if (dlg && typeof dlg.addEventListener === "function") {
    _boundDialog = dlg;
    dlg.addEventListener("close", _onHostDialogClose);
  }

  syncThemeTokens(popup, select);
  buildOptionsDOM(popup, select);

  popup.style.display = "flex";
  try {
    if (typeof popup.showPopover === "function") {
      popup.showPopover();
    }
  } catch { /* fallback z-index */ }
  popup.classList.add("is-open");
  positionPopup(popup, select);

  const selectedItemIdx = _items.findIndex(it => it.opt.selected && !isOptionDisabled(it.opt));
  const startIdx = selectedItemIdx >= 0 ? selectedItemIdx : findNextEnabled(-1, 1);
  if (startIdx >= 0) setActiveItem(startIdx, true);

  return true;
}
