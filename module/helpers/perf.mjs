// module/helpers/perf.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Экономия анимаций интерфейса. Листы и окна держат десятки бесконечных
//  анимаций (свечения, развёртки, пульсы); когда открыто несколько окон, все они
//  перерисовываются каждый кадр — отсюда лаги. Режимы (клиентская настройка):
//   • full  — всё анимировано всегда;
//   • focus — (по умолчанию) зацикленные анимации идут только в активном окне
//             и в окне под курсором; фоновые и свёрнутые окна стоят на паузе;
//   • off   — без зацикленных анимаций и с мгновенными переходами.
// ─────────────────────────────────────────────────────────────────────────────

const NS = "warhammer-dbc";
const WIN = ".app.window-app, .application";

let _live = null;
let _dragWin = null;
let _dragActive = false;
let _cancelActiveGpuDrag = null;
let _perfInstalled = false;

function markLive(win) {
  if (_live && !_live.isConnected) _live = null;
  if (!win || win === _live) return;
  _live?.classList.remove("wh-live");
  _live = win;
  win.classList.add("wh-live");
}

function endDrag() {
  if (_dragActive) {
    globalThis.document?.body?.classList?.remove("wh-dragging");
    _dragActive = false;
  }
  if (_dragWin) {
    _dragWin.classList.remove("wh-drag-target", "wh-drag-move");
    _dragWin = null;
  }
}

/**
 * Отключает задержку закрытия окон ApplicationV2 / DialogV2 (Foundry v14 по умолчанию
 * схлопывает окно до шапки и ждёт transitionend до 1000 мс — особенно заметно на диалогах
 * проверок и листах предметов). Сворачивание двойным кликом по шапке (minimize) не затрагивается.
 */
export function installFastWindowClose() {
  const AppV2 = globalThis.foundry?.applications?.api?.ApplicationV2;
  const proto = AppV2?.prototype;
  if (!proto || typeof proto.close !== "function" || proto._whFastClose) return;
  proto._whFastClose = true;
  const origClose = proto.close;
  proto.close = function (options) {
    const el = this.element?.[0] ?? this.element;
    if (el && _dragWin && (el === _dragWin || !_dragWin.isConnected)) {
      if (typeof _cancelActiveGpuDrag === "function") _cancelActiveGpuDrag();
      else endDrag();
    }
    if (el && _live === el) _live = null;
    const next = options && typeof options === "object"
      ? (options.animate === undefined ? { ...options, animate: false } : options)
      : { animate: false };
    return origClose.call(this, next);
  };
}

/**
 * Переводит перетаскивание окон Foundry с setPosition(left/top) на GPU-композитор
 * (transform: translate3d): во время движения браузер не делает ни Layout, ни Paint,
 * а финальные left/top записываются ровно один раз при отпускании кнопки мыши.
 */
function installGpuWindowDrag() {
  const ctors = new Set();
  if (foundry.applications?.ux?.Draggable?.implementation) ctors.add(foundry.applications.ux.Draggable.implementation);
  if (typeof foundry.applications?.ux?.Draggable === "function") ctors.add(foundry.applications.ux.Draggable);
  if (typeof globalThis.Draggable === "function") ctors.add(globalThis.Draggable);
  for (const Ctor of ctors) {
    const proto = Ctor?.prototype;
    if (!proto || proto._whGpuDrag) continue;
    const mDown = typeof proto._onDragMouseDown === "function" ? "_onDragMouseDown" : (typeof proto._onDragPointerDown === "function" ? "_onDragPointerDown" : null);
    const mMove = typeof proto._onDragMouseMove === "function" ? "_onDragMouseMove" : (typeof proto._onDragPointerMove === "function" ? "_onDragPointerMove" : null);
    const mUp   = typeof proto._onDragMouseUp   === "function" ? "_onDragMouseUp"   : (typeof proto._onDragPointerUp   === "function" ? "_onDragPointerUp"   : null);
    if (!mDown || !mMove || !mUp) continue;
    proto._whGpuDrag = true;

    const origDown = proto[mDown];
    const origMove = proto[mMove];
    const origUp   = proto[mUp];

    proto[mDown] = function (event) {
      if (this._whDrag) {
        const prev = this._whDrag;
        this._whDrag = null;
        prev.detachFallbacks?.();
        if (_cancelActiveGpuDrag === prev.abortDrag) _cancelActiveGpuDrag = null;
        if (prev.raf) { cancelAnimationFrame(prev.raf); prev.raf = 0; }
        prev.el.style.transform = prev.origTransform;
        endDrag();
        try { origUp.call(this, event); } catch { /* cleanup prior Draggable listeners */ }
      }
      const res = origDown.call(this, event);
      const el = this.element?.[0] ?? this.element;
      const app = this.app;
      const target = event?.target;
      const onControl = target instanceof Element && target.closest("button, a, input, select, textarea, .header-control, .header-button");
      if (!onControl && event?.button === 0 && el instanceof HTMLElement && app?.position && typeof app.setPosition === "function") {
        const rect = el.getBoundingClientRect();
        const startLeft = Number.isFinite(app.position.left) ? app.position.left : rect.left;
        const startTop  = Number.isFinite(app.position.top)  ? app.position.top  : rect.top;
        this._whDrag = {
          el, startLeft, startTop,
          startX: event.clientX, startY: event.clientY,
          dx: 0, dy: 0, moved: false, raf: 0,
          origTransform: el.style.transform || ""
        };
      } else {
        this._whDrag = null;
      }
      return res;
    };

    proto[mMove] = function (event) {
      const st = this._whDrag;
      if (!st) return origMove.call(this, event);
      const rawDx = event.clientX - st.startX;
      const rawDy = event.clientY - st.startY;
      if (!st.moved && Math.abs(rawDx) + Math.abs(rawDy) < 2) return;
      if (!st.moved) {
        st.moved = true;
        _dragWin = st.el;
        _dragActive = true;
        st.el.classList.add("wh-drag-target", "wh-drag-move");
        document.body.classList.add("wh-dragging");

        const detachFallbacks = () => {
          window.removeEventListener("blur", abortDrag);
          window.removeEventListener("pointercancel", abortDrag, true);
          window.removeEventListener("mouseup", onFallbackMouseUp);
          window.removeEventListener("keydown", onFallbackKeyDown, true);
        };
        const abortDrag = (abortEv) => {
          detachFallbacks();
          if (_cancelActiveGpuDrag === abortDrag) _cancelActiveGpuDrag = null;
          if (this._whDrag !== st) {
            endDrag();
            return;
          }
          this._whDrag = null;
          if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
          st.el.style.transform = st.origTransform;
          endDrag();
          try {
            origUp.call(this, abortEv || { preventDefault() {}, stopPropagation() {} });
          } catch { /* release Foundry Draggable window listeners */ }
        };
        const onFallbackMouseUp = () => {
          // Ждём микрозадачу, чтобы штатный proto[mUp] успел применить setPosition;
          // если mUp не сработал (окно/слушатель потерян), снимаем wh-dragging принудительно.
          queueMicrotask(() => {
            if (this._whDrag === st) abortDrag();
          });
        };
        const onFallbackKeyDown = (kev) => {
          if (kev.key === "Escape") abortDrag();
        };
        st.detachFallbacks = detachFallbacks;
        st.abortDrag = abortDrag;
        _cancelActiveGpuDrag = abortDrag;
        window.addEventListener("blur", abortDrag, { passive: true });
        window.addEventListener("pointercancel", abortDrag, { capture: true, passive: true });
        window.addEventListener("mouseup", onFallbackMouseUp, { passive: true });
        window.addEventListener("keydown", onFallbackKeyDown, { capture: true, passive: true });
      }
      // Не даём утащить шапку окна за пределы экрана (как в ядре Foundry).
      const maxTop = Math.max(0, window.innerHeight - 32);
      const nextTop = Math.max(0, Math.min(maxTop, st.startTop + rawDy));
      st.dx = Math.round(rawDx);
      st.dy = Math.round(nextTop - st.startTop);
      if (!st.raf) {
        st.raf = requestAnimationFrame(() => {
          st.raf = 0;
          if (!this._whDrag) return;
          const tx = `translate3d(${st.dx}px, ${st.dy}px, 0)`;
          st.el.style.transform = st.origTransform ? `${st.origTransform} ${tx}` : tx;
        });
      }
    };

    proto[mUp] = function (event) {
      const st = this._whDrag;
      this._whDrag = null;
      if (st) {
        st.detachFallbacks?.();
        if (_cancelActiveGpuDrag === st.abortDrag) _cancelActiveGpuDrag = null;
        if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
        st.el.style.transform = st.origTransform;
        endDrag();
        if (st.moved) {
          const finalLeft = st.startLeft + st.dx;
          const finalTop  = st.startTop + st.dy;
          try {
            this.app.setPosition({ left: finalLeft, top: finalTop });
          } catch (e) { /* окно могло закрыться */ }
        }
      }
      return origUp.call(this, event);
    };
  }
}

/** Fallback-отслеживание ресайза (если тянут за уголок .window-resize-handle). */
function watchWindowResize(ev) {
  if (ev.button !== 0) return;
  const target = ev.target;
  if (!(target instanceof Element) || !target.closest(".window-resize-handle")) return;
  const win = target.closest(WIN);
  if (!win) return;
  const startX = ev.clientX, startY = ev.clientY;
  const onMove = (mev) => {
    if (Math.abs(mev.clientX - startX) + Math.abs(mev.clientY - startY) < 3) return;
    window.removeEventListener("pointermove", onMove, true);
    _dragWin = win;
    _dragActive = true;
    win.classList.add("wh-drag-target");
    document.body.classList.add("wh-dragging");
  };
  const cleanup = () => {
    window.removeEventListener("pointermove", onMove, true);
    window.removeEventListener("pointerup", cleanup, true);
    window.removeEventListener("mouseup", cleanup, true);
    window.removeEventListener("pointercancel", cleanup, true);
    window.removeEventListener("blur", cleanup);
    endDrag();
  };
  window.addEventListener("pointermove", onMove, { capture: true, passive: true });
  window.addEventListener("pointerup", cleanup, { capture: true, passive: true });
  window.addEventListener("mouseup", cleanup, { capture: true, passive: true });
  window.addEventListener("pointercancel", cleanup, { capture: true, passive: true });
  window.addEventListener("blur", cleanup, { passive: true });
}

function applyMode() {
  let mode = "focus";
  try { mode = game.settings.get(NS, "animMode"); } catch (e) { /* до регистрации */ }
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) mode = "off";
  document.body.classList.toggle("wh-anim-focus", mode === "focus");
  document.body.classList.toggle("wh-anim-off", mode === "off");
  document.body.classList.toggle("wh-anim-full", mode === "full");
}

export function installPerf() {
  if (_perfInstalled) return;
  _perfInstalled = true;
  game.settings.register(NS, "animMode", {
    name: "Фоновые анимации и свечения (производительность)",
    hint: "«Экономно» — зацикленные анимации идут только в активном окне, а тяжёлые пульсирующие свечения выключены. «Выключить» отключает все анимации интерфейса.",
    scope: "client", config: true, type: String, default: "focus",
    choices: { full: "Полностью", focus: "Экономно (рекомендуется)", off: "Выключить" },
    onChange: applyMode
  });
  Hooks.once("ready", () => { applyMode(); installGpuWindowDrag(); installFastWindowClose(); });
  installGpuWindowDrag();
  installFastWindowClose();

  // Активное окно — то, с которым взаимодействовали последним, или только что открытое.
  document.addEventListener("pointerdown", ev => {
    const target = ev.target;
    markLive(target?.closest?.(WIN));
    watchWindowResize(ev);
    // Подсказка поля не должна висеть поверх раскрытого списка select.
    if (target?.closest?.("select")) game.tooltip?.deactivate();
  }, { capture: true, passive: true });
  document.addEventListener("focusin", ev => markLive(ev.target?.closest?.(WIN)), true);
  const onRender = (app) => {
    const el = app.element?.[0] ?? app.element;
    if (el instanceof HTMLElement && !el.classList.contains("wh-live") && el.matches(WIN)) {
      // новое окно становится активным, перерисовка старого — нет
      if (!el.dataset.whSeen) { el.dataset.whSeen = "1"; markLive(el); }
    }
  };
  const onClose = (app) => {
    const el = app?.element?.[0] ?? app?.element;
    if (_live && (_live === el || !_live.isConnected)) _live = null;
    if (_dragWin && (_dragWin === el || !_dragWin.isConnected)) {
      if (typeof _cancelActiveGpuDrag === "function") _cancelActiveGpuDrag();
      else endDrag();
    }
  };
  Hooks.on("renderApplicationV2", onRender);
  Hooks.on("renderApplication", onRender);
  Hooks.on("closeApplicationV2", onClose);
  Hooks.on("closeApplication", onClose);
}
