// module/ui/select-skin.mjs
// Универсальное тематическое выпадающее меню для всех <select> в Warhammer DBC.
// Декомпозирован в select-skin-theme.mjs и select-skin-popup.mjs.

import { isSkinnedSelect, isOptionDisabled } from "./select-skin-theme.mjs";
import {
  getPopup, getActiveSelect, getPopupItems, getFocusIdx,
  setActiveItem, findNextEnabled, commitOption, handleTypeaheadChar,
  closeSelectPopup, openSelectPopup
} from "./select-skin-popup.mjs";

export { closeSelectPopup, openSelectPopup };

let _installed = false;

function onDocumentMouseDown(ev) {
  const target = ev.target;
  const active = getActiveSelect();
  const popup = getPopup();
  if (active && !active.isConnected) {
    closeSelectPopup();
  }
  if (ev.button !== 0) {
    if (getActiveSelect() && !(popup && target instanceof Node && popup.contains(target))) {
      closeSelectPopup();
    }
    return;
  }
  if (popup && target instanceof Node && popup.contains(target)) return;

  const select = target instanceof Element ? target.closest("select") : null;
  if (select && isSkinnedSelect(select)) {
    ev.preventDefault();
    try { select.focus({ preventScroll: true }); } catch { /* ignore */ }
    openSelectPopup(select);
    return;
  }

  if (getActiveSelect()) {
    closeSelectPopup();
  }
}

function onDocumentContextMenu() {
  if (getActiveSelect()) {
    closeSelectPopup();
  }
}

function onDocumentTouchStart(ev) {
  const active = getActiveSelect();
  if (!active) return;
  if (!active.isConnected) {
    closeSelectPopup();
    return;
  }
  const target = ev.target;
  const popup = getPopup();
  if (popup && target instanceof Node && popup.contains(target)) return;
  if (target instanceof Node && active.contains(target)) return;
  closeSelectPopup();
}

function onDocumentClick(ev) {
  const target = ev.target;
  const popup = getPopup();
  if (popup && target instanceof Node && popup.contains(target)) return;
  const select = target instanceof Element ? target.closest("select") : null;
  if (select && isSkinnedSelect(select)) {
    ev.preventDefault();
  }
}

function onDocumentKeyDown(ev) {
  const activeSelect = getActiveSelect();
  if (activeSelect) {
    if (!activeSelect.isConnected) {
      closeSelectPopup();
      return;
    }
    const items = getPopupItems();
    const focusIdx = getFocusIdx();
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      closeSelectPopup({ restoreFocus: true });
      return;
    }
    if (ev.key === "Tab") {
      closeSelectPopup();
      return;
    }
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      ev.stopPropagation();
      const next = findNextEnabled(focusIdx < 0 ? -1 : focusIdx, 1);
      if (next >= 0) setActiveItem(next, true);
      return;
    }
    if (ev.key === "ArrowUp") {
      ev.preventDefault();
      ev.stopPropagation();
      const prev = findNextEnabled(focusIdx < 0 ? 0 : focusIdx, -1);
      if (prev >= 0) setActiveItem(prev, true);
      return;
    }
    if (ev.key === "Home") {
      ev.preventDefault();
      const first = findNextEnabled(-1, 1);
      if (first >= 0) setActiveItem(first, true);
      return;
    }
    if (ev.key === "End") {
      ev.preventDefault();
      const last = findNextEnabled(0, -1);
      if (last >= 0) setActiveItem(last, true);
      return;
    }
    if (ev.key === "PageDown") {
      ev.preventDefault();
      ev.stopPropagation();
      const targetIdx = Math.min(items.length - 1, (focusIdx < 0 ? 0 : focusIdx) + 8);
      const next = findNextEnabled(targetIdx - 1, 1);
      if (next >= 0) setActiveItem(next, true);
      return;
    }
    if (ev.key === "PageUp") {
      ev.preventDefault();
      ev.stopPropagation();
      const targetIdx = Math.max(0, (focusIdx < 0 ? 0 : focusIdx) - 8);
      const prev = findNextEnabled(targetIdx + 1, -1);
      if (prev >= 0) setActiveItem(prev, true);
      return;
    }
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      ev.stopPropagation();
      if (focusIdx >= 0 && items[focusIdx] && !isOptionDisabled(items[focusIdx].opt)) {
        commitOption(items[focusIdx].opt.index);
      } else {
        closeSelectPopup({ restoreFocus: true });
      }
      return;
    }
    if (ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      if (handleTypeaheadChar(ev.key)) ev.preventDefault();
      return;
    }
    return;
  }

  const active = document.activeElement;
  if (active && isSkinnedSelect(active) && (ev.key === " " || ev.key === "Enter" || (ev.altKey && ev.key === "ArrowDown"))) {
    ev.preventDefault();
    ev.stopPropagation();
    openSelectPopup(active);
  }
}

function onViewportChange(ev) {
  const active = getActiveSelect();
  if (!active) return;
  if (!active.isConnected) {
    closeSelectPopup();
    return;
  }
  if (ev?.type === "scroll") {
    const t = ev.target;
    const popup = getPopup();
    if (popup && t instanceof Node && popup.contains(t)) {
      return;
    }
    const affectsSelect = t === document || t === window
      || (t instanceof Node && t.contains(active));
    if (!affectsSelect) return;
  }
  closeSelectPopup();
}

function onDialogClose(ev) {
  const active = getActiveSelect();
  if (!active) return;
  const dlg = ev?.target;
  if (!active.isConnected || (dlg instanceof Node && dlg.contains(active))) {
    closeSelectPopup();
  }
}

function onAppLifecycle() {
  const active = getActiveSelect();
  if (active && !active.isConnected) {
    closeSelectPopup();
  }
}

const _selectSkinHooks = [];

export function initSelectSkin() {
  if (_installed || typeof document === "undefined") return;
  _installed = true;
  document.body?.classList?.add("wh-select-skin");
  document.addEventListener("mousedown", onDocumentMouseDown, true);
  document.addEventListener("contextmenu", onDocumentContextMenu, true);
  document.addEventListener("touchstart", onDocumentTouchStart, { capture: true, passive: true });
  document.addEventListener("click", onDocumentClick, true);
  document.addEventListener("keydown", onDocumentKeyDown, true);
  document.addEventListener("close", onDialogClose, true);
  window.addEventListener("resize", onViewportChange, { passive: true });
  window.addEventListener("blur", onViewportChange, { passive: true });
  document.addEventListener("scroll", onViewportChange, { capture: true, passive: true });
  if (globalThis.Hooks?.on) {
    _selectSkinHooks.push(["renderApplicationV2", Hooks.on("renderApplicationV2", onAppLifecycle)]);
    _selectSkinHooks.push(["closeApplicationV2", Hooks.on("closeApplicationV2", onAppLifecycle)]);
  }
}

export function destroySelectSkin() {
  if (!_installed || typeof document === "undefined") return;
  _installed = false;
  closeSelectPopup();
  document.body?.classList?.remove("wh-select-skin");
  document.removeEventListener("mousedown", onDocumentMouseDown, true);
  document.removeEventListener("contextmenu", onDocumentContextMenu, true);
  document.removeEventListener("touchstart", onDocumentTouchStart, true);
  document.removeEventListener("click", onDocumentClick, true);
  document.removeEventListener("keydown", onDocumentKeyDown, true);
  document.removeEventListener("close", onDialogClose, true);
  window.removeEventListener("resize", onViewportChange);
  window.removeEventListener("blur", onViewportChange);
  document.removeEventListener("scroll", onViewportChange, true);
  while (_selectSkinHooks.length) {
    const [name, id] = _selectSkinHooks.pop();
    globalThis.Hooks?.off?.(name, id);
  }
}
