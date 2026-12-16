// module/apps/scene-dock-layout.mjs
// Состояние раскладки (полный / компактный) и свободное перетаскивание панели сцены (#wh-scene-dock)
// с сохранением позиции в localStorage, защитой от выхода за экран и умным разворотом поповера.

const NS = "warhammer-dbc";
const STYLE_STORAGE_KEY = "wh-scene-dock-style";
const POS_STORAGE_KEY = "wh-scene-dock-pos";
const DRAG_THRESHOLD_PX = 6;
const VIEWPORT_MARGIN = 6;

const VALID_STYLES = new Set(["full", "compact"]);

let _styleCache = null;
let _posCache = undefined; // undefined = не загружено, null = домашний угол, {x,y} = свободная позиция
let _settingRegistered = false;

function readStorage(key) {
  try { return globalThis.localStorage?.getItem?.(key) ?? null; } catch { return null; }
}

function writeStorage(key, val) {
  try {
    if (val === null || val === undefined) globalThis.localStorage?.removeItem?.(key);
    else globalThis.localStorage?.setItem?.(key, String(val));
  } catch { /* ignore */ }
}

export function normalizeDockStyle(raw) {
  return VALID_STYLES.has(raw) ? raw : "full";
}

export function getSceneDockStyle() {
  try {
    if (globalThis.game?.settings?.settings?.has?.(`${NS}.sceneDockStyle`)) {
      const v = normalizeDockStyle(globalThis.game.settings.get(NS, "sceneDockStyle"));
      _styleCache = v;
      return v;
    }
  } catch { /* ignore */ }
  if (_styleCache === null) {
    _styleCache = normalizeDockStyle(readStorage(STYLE_STORAGE_KEY));
  }
  return _styleCache;
}

export function setSceneDockStyle(style, { fromSetting = false, onChanged = null } = {}) {
  const next = normalizeDockStyle(style);
  const changed = _styleCache !== next;
  _styleCache = next;
  writeStorage(STYLE_STORAGE_KEY, next);
  if (!fromSetting) {
    try {
      if (globalThis.game?.settings?.settings?.has?.(`${NS}.sceneDockStyle`)) {
        const cur = globalThis.game.settings.get(NS, "sceneDockStyle");
        if (cur !== next) {
          Promise.resolve(globalThis.game.settings.set(NS, "sceneDockStyle", next)).catch(() => {});
        }
      }
    } catch { /* ignore */ }
  }
  if (changed || fromSetting) onChanged?.(next);
  return next;
}

export function registerSceneDockSettings(onStyleChange) {
  if (_settingRegistered) return;
  const reg = globalThis.game?.settings?.register;
  if (typeof reg !== "function") return;
  _settingRegistered = true;
  try {
    globalThis.game.settings.register(NS, "sceneDockStyle", {
      name: "Вид панели сцены (Нексус Сцен)",
      hint: "Переключение между полным скульптурным корпусом и компактной реликвийной плашкой.",
      scope: "client",
      config: false,
      type: String,
      default: normalizeDockStyle(readStorage(STYLE_STORAGE_KEY)),
      choices: {
        full: "Полный корпус",
        compact: "Компактный"
      },
      onChange: (val) => {
        setSceneDockStyle(val, { fromSetting: true, onChanged: onStyleChange });
      }
    });
  } catch { /* already registered */ }
}

/** Ограничить позицию панели в пределах видимого окна браузера. */
export function clampDockPos(x, y, width, height, viewportW, viewportH, margin = VIEWPORT_MARGIN) {
  const vw = Math.max(240, Number(viewportW) || 1280);
  const vh = Math.max(180, Number(viewportH) || 720);
  const w = Math.max(40, Math.min(Number(width) || 260, vw - margin * 2));
  const h = Math.max(40, Math.min(Number(height) || 80, vh - margin * 2));
  const maxX = Math.max(margin, vw - w - margin);
  const maxY = Math.max(margin, vh - h - margin);
  return {
    x: Math.round(Math.max(margin, Math.min(maxX, Number(x) || margin))),
    y: Math.round(Math.max(margin, Math.min(maxY, Number(y) || margin)))
  };
}

/** Вычислить направление раскрытия поповера «Показания ауспекса» относительно позиции дока. */
export function computePopoverPlacement(rect, viewportW, viewportH, popW = 372, popH = 380) {
  if (!rect) return { flipUp: false, alignRight: false };
  const vw = Math.max(320, Number(viewportW) || 1280);
  const vh = Math.max(240, Number(viewportH) || 720);
  const spaceBelow = vh - rect.bottom;
  const spaceAbove = rect.top;
  const flipUp = spaceBelow < popH && spaceAbove > spaceBelow;
  const alignRight = (rect.left + popW > vw - VIEWPORT_MARGIN) && (rect.right > popW * 0.65);
  return { flipUp, alignRight };
}

export function getSceneDockPos() {
  if (_posCache !== undefined) return _posCache;
  const raw = readStorage(POS_STORAGE_KEY);
  if (!raw) {
    _posCache = null;
    return null;
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
      _posCache = { x: Math.round(parsed.x), y: Math.round(parsed.y) };
      return _posCache;
    }
  } catch { /* ignore */ }
  _posCache = null;
  return null;
}

export function setSceneDockPos(pos) {
  if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) {
    _posCache = null;
    writeStorage(POS_STORAGE_KEY, null);
    return null;
  }
  _posCache = { x: Math.round(pos.x), y: Math.round(pos.y) };
  writeStorage(POS_STORAGE_KEY, JSON.stringify(_posCache));
  return _posCache;
}

/** Применить сохранённую (или домашнюю) позицию и направление поповера к #wh-scene-dock. */
export function applyDockPosition(dockEl) {
  if (!dockEl || typeof window === "undefined") return;
  const pos = getSceneDockPos();
  if (!pos) {
    dockEl.classList.remove("is-floating");
    dockEl.style.left = "";
    dockEl.style.top = "";
  } else {
    dockEl.classList.add("is-floating");
    const card = dockEl.querySelector(".wh-sd-card, .wh-sd-restore") || dockEl;
    const rect = card.getBoundingClientRect();
    const clamped = clampDockPos(pos.x, pos.y, rect.width || 320, rect.height || 80, window.innerWidth, window.innerHeight);
    dockEl.style.left = `${clamped.x}px`;
    dockEl.style.top = `${clamped.y}px`;
    if (clamped.x !== pos.x || clamped.y !== pos.y) {
      setSceneDockPos(clamped);
    }
  }
  updatePopoverPlacement(dockEl);
}

export function updatePopoverPlacement(dockEl) {
  if (!dockEl || typeof window === "undefined") return;
  const stack = dockEl.querySelector(".wh-sd-stack");
  if (!stack) return;
  const anchor = dockEl.querySelector(".wh-sd-card, .wh-sd-restore") || dockEl;
  const rect = anchor.getBoundingClientRect();
  const { flipUp, alignRight } = computePopoverPlacement(rect, window.innerWidth, window.innerHeight);
  stack.classList.toggle("is-pop-up", flipUp);
  stack.classList.toggle("is-pop-right", alignRight);
}

/**
 * Навесить плавное перетаскивание мышью/тачем на #wh-scene-dock.
 * Работает как за специальную ручку [data-sd-drag-handle], так и за сам корпус дока
 * (после порога движения 6px — обычные клики по медальону, названию и кнопкам сохраняются 1:1).
 */
export function wireDockDragging(dockEl, { onResetPos = null } = {}) {
  if (!dockEl || dockEl.dataset.whDragWired === "1") return;
  dockEl.dataset.whDragWired = "1";

  let dragging = false;
  let moved = false;
  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let originX = 0;
  let originY = 0;
  let boxW = 320;
  let boxH = 80;
  let suppressClickUntil = 0;

  // Перехватываем двойной клик по ручке перетаскивания → мгновенный возврат в домашний угол
  dockEl.addEventListener("dblclick", (ev) => {
    const target = ev.target instanceof Element ? ev.target : null;
    if (!target?.closest("[data-sd-drag-handle]")) return;
    ev.preventDefault();
    ev.stopPropagation();
    setSceneDockPos(null);
    applyDockPosition(dockEl);
    onResetPos?.();
  });

  // Гасим случайный клик сразу после завершения перетаскивания
  dockEl.addEventListener("click", (ev) => {
    if (performance.now() < suppressClickUntil) {
      ev.preventDefault();
      ev.stopPropagation();
    }
  }, true);

  const onMove = (ev) => {
    if (!dragging || ev.pointerId !== pointerId) return;
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (!moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      moved = true;
      dockEl.classList.add("is-floating", "is-dragging");
      try { dockEl.setPointerCapture(pointerId); } catch { /* ignore */ }
    }
    const clamped = clampDockPos(originX + dx, originY + dy, boxW, boxH, window.innerWidth, window.innerHeight);
    dockEl.style.left = `${clamped.x}px`;
    dockEl.style.top = `${clamped.y}px`;
  };

  const finishDrag = (ev) => {
    if (!dragging || (pointerId !== null && ev.pointerId !== pointerId)) return;
    dragging = false;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", finishDrag);
    window.removeEventListener("pointercancel", finishDrag);
    if (moved) {
      try { dockEl.releasePointerCapture(pointerId); } catch { /* ignore */ }
      dockEl.classList.remove("is-dragging");
      suppressClickUntil = performance.now() + 180;
      const left = parseFloat(dockEl.style.left);
      const top = parseFloat(dockEl.style.top);
      if (Number.isFinite(left) && Number.isFinite(top)) {
        setSceneDockPos({ x: left, y: top });
      }
      updatePopoverPlacement(dockEl);
    }
    pointerId = null;
    moved = false;
  };

  dockEl.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    const target = ev.target instanceof Element ? ev.target : null;
    if (!target) return;
    // Не перехватываем перетаскивание внутри выпадающего поповера и полей ввода
    if (target.closest(".wh-sd-popover, input, textarea, select")) return;
    const onHandle = Boolean(target.closest("[data-sd-drag-handle]"));
    const onDockSurface = Boolean(target.closest(".wh-sd-card, .wh-sd-restore"));
    if (!onHandle && !onDockSurface) return;
    // Если клик по маленьким кнопкам управления (скрыть/режим/шестерня), тащим только если это сама ручка
    if (!onHandle && target.closest(".wh-sd-hide, .wh-sd-mode-btn, .wh-sd-aus-gear, .wh-sd-cbtn, .wh-sd-cgear, .wh-sd-orb")) return;

    const anchor = dockEl.querySelector(".wh-sd-card, .wh-sd-restore") || dockEl;
    const rect = anchor.getBoundingClientRect();
    dragging = true;
    moved = false;
    pointerId = ev.pointerId;
    startX = ev.clientX;
    startY = ev.clientY;
    originX = rect.left;
    originY = rect.top;
    boxW = rect.width || 320;
    boxH = rect.height || 80;

    if (onHandle) {
      ev.preventDefault();
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
  });
}
