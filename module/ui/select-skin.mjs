// module/ui/select-skin.mjs
// Универсальное тематическое выпадающее меню для всех <select> в Warhammer DBC.
// Решает проблему нативных серых списков в Firefox / Safari / Electron / браузерах без `appearance: base-select`,
// а также гарантирует 100% единый стиль во всех 3 темах (Империум, Хаос + 5 Богов, Повелители Ночи),
// полную поддержку <optgroup>, клавиатуры, поиска по вводу и авто-позиционирования.

const SELECT_ROOT_SELECTOR = [
  ".warhammer-dbc",
  ".wh-cog",
  ".wh-cgn",
  ".wda-window",
  ".wda-dialog",
  ".wda-twf-dialog",
  ".wh-elite-picker-dialog",
  ".wh-elite-become-dlg",
  "#wh-hud",
  "#wh-sector",
  "#wh-nl-widget",
  "#wh-env-widget",
  "#sidebar",
  "#settings",
  "#chat-controls",
  ".application",
  ".app.window-app"
].join(", ");

const COPY_VARS = [
  "--u-bg", "--u-bg2", "--u-rim", "--u-hi", "--u-acc", "--u-acc-hi", "--u-text", "--u-glow", "--u-r", "--u-ink",
  "--th-bg00", "--th-bg0", "--th-bg1", "--th-bg2", "--th-acc", "--th-mid", "--th-text", "--th-text-hi",
  "--wt-bg", "--wt-bg2", "--wt-rim", "--wt-acc", "--wt-text",
  "--hw-crt", "--hw-crt-hi", "--hw-crt-dim", "--hw-crt-glow",
  "--rt-rim", "--rt-rim-hi", "--rt-plate", "--rt-plate-2", "--rt-well", "--rt-title", "--rt-bone",
  "--wfz", "--wfz2", "--wf-label", "--wf-data", "--pp-font-label", "--cog-font-data"
];

const SCREEN_MODE_POPUP_VARS = {
  amber: {
    "--u-bg": "#100b05",
    "--u-bg2": "#1c1308",
    "--u-rim": "#d49e46",
    "--u-hi": "#ffb845",
    "--u-acc": "#ffb845",
    "--u-acc-hi": "#ffecc2",
    "--u-text": "#f5e3be",
    "--u-glow": "rgba(255, 184, 69, 0.44)",
    "--th-bg00": "#0c0803",
    "--th-bg1": "#1c1308",
    "--th-mid": "#d49e46",
    "--th-acc": "#ffb845",
    "--th-text": "#f5e3be",
    "--th-text-hi": "#ffecc2"
  },
  contrast: {
    "--u-bg": "#020304",
    "--u-bg2": "#0d1015",
    "--u-rim": "#e5c678",
    "--u-hi": "#fff1c2",
    "--u-acc": "#ffffff",
    "--u-acc-hi": "#ffffff",
    "--u-text": "#ffffff",
    "--u-glow": "rgba(255, 255, 255, 0.35)",
    "--th-bg00": "#020304",
    "--th-bg1": "#0d1015",
    "--th-mid": "#e5c678",
    "--th-acc": "#ffffff",
    "--th-text": "#ffffff",
    "--th-text-hi": "#ffffff"
  }
};

let _installed = false;
let _popup = null;
let _activeSelect = null;
let _items = [];
let _focusIdx = -1;
let _typeBuf = "";
let _typeTimer = null;

function isSkinnedSelect(el) {
  if (!el || el.tagName !== "SELECT") return false;
  if (el.disabled || el.multiple) return false;
  if (Number(el.size) > 1) return false;
  if (el.dataset.nativeSelect === "true" || el.dataset.whNative === "1") return false;
  if (!el.closest(SELECT_ROOT_SELECTOR)) return false;
  return true;
}

function syncThemeTokens(popup, select) {
  // Наследуем тему, акцент Бога Хаоса и режим экрана с <html> (куда их ставят themes.mjs и cogitator-terminal.mjs)
  const root = document.documentElement;
  const body = document.body;
  popup.className = "wh-sel-popup";

  const copyPrefix = (prefix) => {
    const fromRoot = root ? [...root.classList].filter(cls => cls.startsWith(prefix)) : [];
    const list = fromRoot.length
      ? fromRoot
      : (body ? [...body.classList].filter(cls => cls.startsWith(prefix)) : []);
    for (const cls of list) popup.classList.add(cls);
    return list;
  };

  const themeClasses = copyPrefix("wh-theme-");
  const accentClasses = copyPrefix("wh-accent-");
  const modeClasses = copyPrefix("wh-mode-");

  const accentGod = accentClasses[0]?.slice("wh-accent-".length) || "";
  const chaosGod = root?.dataset?.whChaos || body?.dataset?.whChaos
    || (themeClasses.includes("wh-theme-chaos") ? accentGod : "");
  if (chaosGod) popup.dataset.whChaos = chaosGod;
  else delete popup.dataset.whChaos;

  const screenMode = root?.dataset?.whScreenMode
    || modeClasses[0]?.slice("wh-mode-".length)
    || "";
  if (screenMode) popup.dataset.whScreenMode = screenMode;
  else delete popup.dataset.whScreenMode;

  // Проверяем локальные переопределения темы окна/листа (.wh-themed и т.п.)
  const themedScope = select.closest(".wh-themed, .wh-cgn, .wh-elite-picker-dialog, .wh-elite-become-dlg, .wh-cog, .warhammer-dbc, #wh-hud") || select;
  if (select.closest(".wh-themed")) popup.classList.add("is-sheet-themed");
  try {
    const cs = getComputedStyle(themedScope);
    for (const v of COPY_VARS) {
      const val = cs.getPropertyValue(v).trim();
      if (val) popup.style.setProperty(v, val);
      else popup.style.removeProperty(v);
    }
  } catch { /* ignore */ }

  // Режимы экрана «Янтарный логис» и «Высокий контраст» поверх темы документа
  const modeVars = modeClasses.includes("wh-mode-contrast")
    ? SCREEN_MODE_POPUP_VARS.contrast
    : (modeClasses.includes("wh-mode-amber") ? SCREEN_MODE_POPUP_VARS.amber : null);
  if (modeVars) {
    for (const [k, v] of Object.entries(modeVars)) {
      popup.style.setProperty(k, v);
    }
  }
}

function isOptionDisabled(opt) {
  if (!opt) return true;
  if (opt.disabled) return true;
  const parent = opt.parentElement;
  if (parent && parent.tagName === "OPTGROUP" && parent.disabled) return true;
  try {
    if (typeof opt.matches === "function" && opt.matches(":disabled")) return true;
  } catch { /* ignore */ }
  return false;
}

function resolvePopupHost(select) {
  try {
    const modal = select?.closest?.("dialog:modal");
    if (modal && modal.isConnected) return modal;
  } catch { /* fallback if :modal unsupported */ }
  try {
    const openDialog = select?.closest?.("dialog[open]");
    if (openDialog && openDialog.isConnected) return openDialog;
  } catch { /* ignore */ }
  return document.body;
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

function setActiveItem(idx, scroll = true) {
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

function findNextEnabled(start, delta) {
  if (!_items.length) return -1;
  let i = start;
  for (let steps = 0; steps < _items.length; steps++) {
    i = (i + delta + _items.length) % _items.length;
    if (!isOptionDisabled(_items[i].opt)) return i;
  }
  return -1;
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

  // Измеряем реальную ширину/высоту после наполнения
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

export function closeSelectPopup({ restoreFocus = false } = {}) {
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
    if (document.body && _popup.parentNode && _popup.parentNode !== document.body) {
      document.body.append(_popup);
    }
  }
  if (restoreFocus && prev?.isConnected) {
    try { prev.focus({ preventScroll: true }); } catch { /* ignore */ }
  }
}

function commitOption(optIndex) {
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

function ensurePopup(host = document.body) {
  const targetHost = host && host.isConnected ? host : document.body;
  if (!_popup) {
    const el = document.createElement("div");
    el.id = "wh-select-popup";
    el.className = "wh-sel-popup";
    el.setAttribute("role", "listbox");
    el.style.display = "none";
    if ("popover" in HTMLElement.prototype) {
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

function onDocumentMouseDown(ev) {
  const target = ev.target;
  if (_activeSelect && !_activeSelect.isConnected) {
    closeSelectPopup();
  }
  if (ev.button !== 0) {
    if (_activeSelect && !(_popup && target instanceof Node && _popup.contains(target))) {
      closeSelectPopup();
    }
    return;
  }
  if (_popup && target instanceof Node && _popup.contains(target)) return;

  const select = target instanceof Element ? target.closest("select") : null;
  if (select && isSkinnedSelect(select)) {
    ev.preventDefault();
    try { select.focus({ preventScroll: true }); } catch { /* ignore */ }
    openSelectPopup(select);
    return;
  }

  if (_activeSelect) {
    closeSelectPopup();
  }
}

function onDocumentContextMenu() {
  if (_activeSelect) {
    closeSelectPopup();
  }
}

function onDocumentTouchStart(ev) {
  if (!_activeSelect) return;
  const target = ev.target;
  if (_popup && target instanceof Node && _popup.contains(target)) return;
  if (target instanceof Node && _activeSelect.contains(target)) return;
  closeSelectPopup();
}

function onDocumentClick(ev) {
  const target = ev.target;
  if (_popup && target instanceof Node && _popup.contains(target)) return;
  const select = target instanceof Element ? target.closest("select") : null;
  if (select && isSkinnedSelect(select)) {
    // Предотвращаем нативное открытие в браузерах, открывающих select по click
    ev.preventDefault();
  }
}

function onDocumentKeyDown(ev) {
  if (_activeSelect) {
    if (!_activeSelect.isConnected) {
      closeSelectPopup();
      return;
    }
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
      const next = findNextEnabled(_focusIdx < 0 ? -1 : _focusIdx, 1);
      if (next >= 0) setActiveItem(next, true);
      return;
    }
    if (ev.key === "ArrowUp") {
      ev.preventDefault();
      ev.stopPropagation();
      const prev = findNextEnabled(_focusIdx < 0 ? 0 : _focusIdx, -1);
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
      const targetIdx = Math.min(_items.length - 1, (_focusIdx < 0 ? 0 : _focusIdx) + 8);
      const next = findNextEnabled(targetIdx - 1, 1);
      if (next >= 0) setActiveItem(next, true);
      return;
    }
    if (ev.key === "PageUp") {
      ev.preventDefault();
      ev.stopPropagation();
      const targetIdx = Math.max(0, (_focusIdx < 0 ? 0 : _focusIdx) - 8);
      const prev = findNextEnabled(targetIdx + 1, -1);
      if (prev >= 0) setActiveItem(prev, true);
      return;
    }
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      ev.stopPropagation();
      if (_focusIdx >= 0 && _items[_focusIdx] && !isOptionDisabled(_items[_focusIdx].opt)) {
        commitOption(_items[_focusIdx].opt.index);
      } else {
        closeSelectPopup({ restoreFocus: true });
      }
      return;
    }
    // Поиск по набору букв
    if (ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      _typeBuf += ev.key.toLowerCase();
      clearTimeout(_typeTimer);
      _typeTimer = setTimeout(() => { _typeBuf = ""; }, 650);
      const hit = _items.findIndex(it => !isOptionDisabled(it.opt) && (it.opt.textContent || "").trim().toLowerCase().startsWith(_typeBuf));
      if (hit >= 0) {
        ev.preventDefault();
        setActiveItem(hit, true);
      }
      return;
    }
    return;
  }

  // Открытие с клавиатуры при фокусе на <select>
  const active = document.activeElement;
  if (active && isSkinnedSelect(active) && (ev.key === " " || ev.key === "Enter" || (ev.altKey && ev.key === "ArrowDown"))) {
    ev.preventDefault();
    ev.stopPropagation();
    openSelectPopup(active);
  }
}

function onViewportChange(ev) {
  if (!_activeSelect) return;
  if (!_activeSelect.isConnected) {
    closeSelectPopup();
    return;
  }
  if (ev?.type === "scroll") {
    const t = ev.target;
    if (_popup && t instanceof Node && _popup.contains(t)) {
      return; // скролл внутри самого списка
    }
    const affectsSelect = t === document || t === window
      || (t instanceof Node && t.contains(_activeSelect));
    if (!affectsSelect) return; // игнорируем прокрутку чата и посторонних панелей
  }
  closeSelectPopup();
}

function onAppLifecycle() {
  if (_activeSelect && !_activeSelect.isConnected) {
    closeSelectPopup();
  }
}

export function initSelectSkin() {
  if (_installed || typeof document === "undefined") return;
  _installed = true;
  document.body?.classList?.add("wh-select-skin");
  document.addEventListener("mousedown", onDocumentMouseDown, true);
  document.addEventListener("contextmenu", onDocumentContextMenu, true);
  document.addEventListener("touchstart", onDocumentTouchStart, { capture: true, passive: true });
  document.addEventListener("click", onDocumentClick, true);
  document.addEventListener("keydown", onDocumentKeyDown, true);
  window.addEventListener("resize", onViewportChange, { passive: true });
  window.addEventListener("blur", onViewportChange, { passive: true });
  document.addEventListener("scroll", onViewportChange, true);
  if (globalThis.Hooks?.on) {
    Hooks.on("renderApplicationV2", onAppLifecycle);
    Hooks.on("closeApplicationV2", onAppLifecycle);
    Hooks.on("renderApplication", onAppLifecycle);
    Hooks.on("closeApplication", onAppLifecycle);
  }
}
