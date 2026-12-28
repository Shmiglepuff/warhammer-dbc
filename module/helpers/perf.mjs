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

/** Извлекает HTMLElement из AppV2.element (в т.ч. HTMLFormElement, где [0] — первый <input>!) или jQuery-обёртки. */
function resolveEl(v) {
  if (!v || typeof v !== "object") return null;
  if (typeof globalThis.HTMLElement === "function") {
    if (v instanceof globalThis.HTMLElement) return v;
  } else if (v.nodeType === 1) {
    return v;
  }
  return v[0] ?? v;
}

let _live = null;
let _dragWin = null;
let _dragActive = false;
let _cancelActiveGpuDrag = null;
let _perfInstalled = false;
let _chatPopoutEscInstalled = false;
let _viewportResizeInstalled = false;

const FIXED_FOUNDRY_APP_IDS = new Set([
  "sidebar", "chat", "combat", "scenes", "actors", "items", "journal", "tables",
  "cards", "playlists", "compendium", "settings", "hotbar", "players",
  "notifications", "navigation", "scene-navigation", "controls", "scene-controls",
  "camera-views", "pause", "fps", "chat-notifications"
]);

function getExpandedSidebarWidth() {
  const doc = globalThis.document;
  if (!doc) return 0;
  const sb = doc.getElementById?.("sidebar");
  if (!sb) return 0;
  if (sb.classList?.contains?.("collapsed") || sb.dataset?.expanded === "false") return 0;
  const rect = sb.getBoundingClientRect?.();
  const w = Number(rect?.width) || 0;
  return w >= 180 && w <= 520 ? Math.round(w) : 0;
}

/**
 * Чистый расчёт безопасных размеров и позиции плавающего окна в пределах viewport.
 * Гарантирует, что окно не превышает (vw - margin) × (vh - margin), заголовок с крестиком
 * всегда в зоне доступа, а на небольших мониторах (<= 1480px) при первом открытии широкие
 * окна стараются поместиться слева от раскрытого сайдбара Foundry.
 */
export function clampWindowPositionToViewport(pos, {
  vw = globalThis.innerWidth || 0,
  vh = globalThis.innerHeight || 0,
  sidebarWidth = 0,
  margin = 16,
  minWidth = 320,
  minHeight = 220,
  preferCanvasArea = false
} = {}) {
  if (!pos || typeof pos !== "object") return pos;
  if (!Number.isFinite(vw) || vw < 320 || !Number.isFinite(vh) || vh < 240) return pos;

  const out = { ...pos };
  const maxW = Math.max(280, Math.floor(vw - margin));
  const maxH = Math.max(200, Math.floor(vh - margin));
  let targetMaxW = maxW;
  if (preferCanvasArea && sidebarWidth > 0 && vw <= 1480) {
    const canvasW = Math.floor(vw - sidebarWidth - 20);
    if (canvasW >= 680) targetMaxW = Math.min(maxW, canvasW);
  }

  const effMinW = Math.min(minWidth, targetMaxW);
  const effMinH = Math.min(minHeight, maxH);

  if (typeof out.width === "number" && Number.isFinite(out.width)) {
    out.width = Math.max(effMinW, Math.min(targetMaxW, Math.round(out.width)));
  }
  if (typeof out.height === "number" && Number.isFinite(out.height)) {
    out.height = Math.max(effMinH, Math.min(maxH, Math.round(out.height)));
  }

  const effW = (typeof out.width === "number" && Number.isFinite(out.width)) ? out.width : Math.min(640, targetMaxW);
  const effH = (typeof out.height === "number" && Number.isFinite(out.height)) ? out.height : Math.min(480, maxH);

  if (typeof out.top === "number" && Number.isFinite(out.top)) {
    const maxTop = Math.max(4, Math.floor(vh - 44));
    let nextTop = Math.max(4, Math.min(maxTop, Math.round(out.top)));
    if (preferCanvasArea && nextTop + effH > vh - 6) {
      nextTop = Math.max(4, Math.floor((vh - effH) / 2));
    }
    out.top = nextTop;
  }
  if (typeof out.left === "number" && Number.isFinite(out.left)) {
    const minLeft = preferCanvasArea ? 6 : -Math.max(0, effW - 120);
    const maxLeft = preferCanvasArea
      ? Math.max(6, targetMaxW - effW + 8)
      : Math.max(6, Math.floor(vw - 120));
    out.left = Math.max(minLeft, Math.min(maxLeft, Math.round(out.left)));
  }

  return out;
}

function isClampableFloatingApp(app) {
  if (!app || typeof app !== "object") return false;
  if (app.options?.window?.frame === false) return false;
  const id = String(app.id || "");
  if (FIXED_FOUNDRY_APP_IDS.has(id)) return false;
  if (app.tabName && !app.isPopout) return false;
  const classes = app.options?.classes || [];
  if (Array.isArray(classes) && (classes.includes("wh-sector-drawer") || classes.includes("wh-hud"))) return false;
  const el = resolveEl(app.element);
  if (el?.closest?.("#sidebar, #ui-left, #ui-right, #ui-top, #ui-bottom, #wh-sector")) return false;
  return true;
}

/**
 * Автоматически подгоняет все плавающие окна ApplicationV2 / DialogV2 под текущий размер
 * монитора и мягко поджимает уже открытые окна при уменьшении окна браузера.
 */
export function installViewportWindowClamping() {
  const AppV2 = globalThis.foundry?.applications?.api?.ApplicationV2;
  const proto = AppV2?.prototype;
  if (proto && typeof proto._updatePosition === "function" && !proto._whViewportClamp) {
    proto._whViewportClamp = true;
    const origUpdatePos = proto._updatePosition;
    proto._updatePosition = function (position) {
      const resolved = origUpdatePos.call(this, position);
      if (!resolved || !isClampableFloatingApp(this)) return resolved;
      const vw = globalThis.innerWidth || 0;
      const vh = globalThis.innerHeight || 0;
      if (vw < 320 || vh < 240) return resolved;

      const isInitial = !this._whInitClamped;
      const sidebarWidth = isInitial ? getExpandedSidebarWidth() : 0;
      const clamped = clampWindowPositionToViewport(resolved, {
        vw,
        vh,
        sidebarWidth,
        margin: 16,
        minWidth: this._whMinSize?.minWidth ?? 280,
        minHeight: this._whMinSize?.minHeight ?? 180,
        preferCanvasArea: isInitial && (typeof resolved.width === "number" ? resolved.width >= 680 : false)
      });
      if (isInitial && typeof clamped?.left === "number" && typeof clamped?.top === "number") {
        this._whInitClamped = true;
      }
      Object.assign(resolved, clamped);
      return resolved;
    };
  }

  if (!_viewportResizeInstalled && typeof globalThis.window?.addEventListener === "function") {
    _viewportResizeInstalled = true;
    let resizeTimer = 0;
    globalThis.window.addEventListener("resize", () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        resizeTimer = 0;
        const vw = globalThis.innerWidth || 0;
        const vh = globalThis.innerHeight || 0;
        if (vw < 320 || vh < 240) return;
        const instances = globalThis.foundry?.applications?.instances;
        if (!instances || typeof instances.values !== "function") return;
        for (const app of instances.values()) {
          if (!app?.rendered || app.minimized || !isClampableFloatingApp(app)) continue;
          const cur = app.position;
          if (!cur || typeof app.setPosition !== "function") continue;
          const maxW = Math.max(280, Math.floor(vw - 16));
          const maxH = Math.max(200, Math.floor(vh - 16));
          const needsFit =
            (typeof cur.width === "number" && cur.width > maxW)
            || (typeof cur.height === "number" && cur.height > maxH)
            || (typeof cur.top === "number" && (cur.top < 0 || cur.top > vh - 44))
            || (typeof cur.left === "number" && cur.left > vw - 120);
          if (!needsFit) continue;
          const next = clampWindowPositionToViewport(cur, {
            vw, vh, margin: 16,
            minWidth: app._whMinSize?.minWidth ?? 280,
            minHeight: app._whMinSize?.minHeight ?? 180,
            preferCanvasArea: false
          });
          try { app.setPosition(next); } catch { /* ignore */ }
        }
      }, 160);
    }, { passive: true });
  }
}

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
    this._whInitClamped = false;
    const el = resolveEl(this.element);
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
 * Защита от вечного дедлока Foundry v14 в ApplicationV2.waitForImages(el):
 * при открытии откреплённого окна чата (ПКМ → ChatLog popout) _postRender внутри
 * #semaphore вызывает scrollBottom({ waitImages: true }). Штатный waitForImages ждёт
 * onload ВСЕХ <img> в .chat-scroll без таймаута, включая внеэкранные loading="lazy"
 * (которые браузер не грузит до прокрутки). В результате #semaphore зависает навсегда:
 * окно чата невозможно закрыть крестиком, а Esc зависает в #onDismiss и не открывает меню.
 */
export function installSafeWaitForImages() {
  const AppV2 = globalThis.foundry?.applications?.api?.ApplicationV2;
  if (!AppV2 || typeof AppV2.waitForImages !== "function") return;
  if (!AppV2._whSafeWaitImages) {
    AppV2._whSafeWaitImages = true;
    AppV2.waitForImages = async function (element) {
      if (!element || typeof element.querySelectorAll !== "function") return;
      const images = Array.from(element.querySelectorAll("img")).filter(img => {
        if (!img || img.complete) return false;
        const loading = String(img.getAttribute?.("loading") || img.loading || "").toLowerCase();
        if (loading === "lazy") return false;
        const src = String(img.getAttribute?.("src") || img.currentSrc || img.src || "").trim();
        return Boolean(src);
      });
      if (!images.length) return;
      await new Promise(resolve => {
        let remaining = images.length;
        let settled = false;
        const onDone = event => {
          // При смене src один элемент может прислать и error, и load.
          const img = event?.currentTarget;
          img?.removeEventListener?.("load", onDone);
          img?.removeEventListener?.("error", onDone);
          remaining--;
          if (remaining <= 0) finish();
        };
        const timer = setTimeout(finish, 1500);
        function finish() {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          for (const img of images) {
            img.removeEventListener?.("load", onDone);
            img.removeEventListener?.("error", onDone);
          }
          resolve();
        }
        for (const img of images) {
          if (img.complete) {
            remaining--;
          } else {
            img.addEventListener?.("load", onDone, { once: true });
            img.addEventListener?.("error", onDone, { once: true });
          }
        }
        if (remaining <= 0) finish();
      });
    };
  }
  // Страховка на случай, если подкласс ChatLog или модуль переопределил/скопировал static waitForImages.
  const ChatLogCls = globalThis.foundry?.applications?.sidebar?.tabs?.ChatLog ?? globalThis.CONFIG?.ui?.chat;
  if (ChatLogCls && ChatLogCls.waitForImages !== AppV2.waitForImages) {
    ChatLogCls.waitForImages = AppV2.waitForImages;
  }
}

/**
 * Возвращает #chat-controls и #chat-message из закрываемого #chat-popout обратно
 * в основную панель чата (#chat .chat-form или #chat-notifications), если штатный
 * _toggleNotifications({ closing: true }) упал с ошибкой или не успел их перенести.
 */
function rescueChatPopoutInput(popoutEl) {
  const doc = globalThis.document;
  if (!doc) return;
  const chatControls = doc.getElementById?.("chat-controls");
  const chatMessage = doc.getElementById?.("chat-message");
  const needRescue = (node) => Boolean(node && (popoutEl?.contains?.(node) || !node.isConnected));
  if (!needRescue(chatControls) && !needRescue(chatMessage)) return;
  const chatForm = globalThis.ui?.chat?.element?.querySelector?.(".chat-form")
    ?? doc.querySelector?.("#chat .chat-form");
  const notifications = doc.getElementById?.("chat-notifications");
  if (chatForm) {
    try {
      const nodes = [chatControls, chatMessage].filter(Boolean);
      if (nodes.length) chatForm.append(...nodes);
      return;
    } catch { /* fallback below */ }
  }
  if (notifications) {
    try {
      const nodes = [chatMessage, chatControls].filter(Boolean);
      if (nodes.length) notifications.append(...nodes);
    } catch { /* ignore */ }
  }
}

/**
 * Защита откреплённого окна чата (ПКМ по вкладке Чата → #chat-popout) в Foundry v14:
 *  1. В _preClose / _postRender / scrollBottom не даём исключению или зависшему
 *     промису заблокировать #semaphore окна и сорвать ClientKeybindings.#onDismiss (Esc-меню).
 *  2. В close() для popout-чата добавляем отказоустойчивый fallback (catch + watchdog):
 *     окно гарантированно закрывается, контролы чата возвращаются в сайдбар, а Esc
 *     никогда не зависает в Promise.all(closingApps).
 *  3. Снимаем «ловушку фокуса» ProseMirror на клавише Escape внутри #chat-popout:
 *     Foundry v14 фокусирует <prose-mirror id="chat-message"> (contenteditable), из-за
 *     чего KeyboardManager.hasFocus === true и Esc полностью игнорируется.
 */
export function installSafeChatPopout() {
  const ChatLogCls = globalThis.foundry?.applications?.sidebar?.tabs?.ChatLog ?? globalThis.CONFIG?.ui?.chat;
  const proto = ChatLogCls?.prototype;
  if (proto && !proto._whSafeChatPopout) {
    proto._whSafeChatPopout = true;

    const origToggleNotif = proto._toggleNotifications;
    if (typeof origToggleNotif === "function") {
      proto._toggleNotifications = function (options) {
        try {
          return origToggleNotif.call(this, options);
        } catch (err) {
          console.error("warhammer-dbc | ChatLog _toggleNotifications error (recovered):", err);
          if (options?.closing || this?.isPopout) {
            rescueChatPopoutInput(resolveEl(this?.element));
          }
        }
      };
    }

    const origPreClose = proto._preClose;
    if (typeof origPreClose === "function") {
      proto._preClose = async function (options) {
        if (!this?.isPopout) return origPreClose.call(this, options);
        const el = resolveEl(this.element);
        try {
          return await origPreClose.call(this, options);
        } catch (err) {
          console.error("warhammer-dbc | ChatLog popout _preClose error (recovered):", err);
          rescueChatPopoutInput(el);
        }
      };
    }

    const origPostRender = proto._postRender;
    if (typeof origPostRender === "function") {
      proto._postRender = async function (context, options) {
        if (!this?.isPopout) return origPostRender.call(this, context, options);
        let timer = 0;
        try {
          await Promise.race([
            Promise.resolve(origPostRender.call(this, context, options)).catch(err => {
              console.warn("warhammer-dbc | ChatLog popout _postRender error (recovered):", err);
            }),
            new Promise(resolve => { timer = setTimeout(resolve, 2000); })
          ]);
        } finally {
          if (timer) clearTimeout(timer);
        }
      };
    }

    const origScrollBottom = proto.scrollBottom;
    if (typeof origScrollBottom === "function") {
      proto.scrollBottom = async function (opts) {
        try {
          const el = this?.element;
          if (!this?.rendered || !el || !el.querySelector?.(".chat-scroll")) return;
          return await origScrollBottom.call(this, opts);
        } catch (err) {
          console.warn("warhammer-dbc | ChatLog scrollBottom error (recovered):", err);
        }
      };
    }

    const origClose = proto.close;
    if (typeof origClose === "function") {
      proto.close = function (options) {
        if (!this?.isPopout) return origClose.call(this, options);
        const el = resolveEl(this.element);
        const forceCleanup = (reason) => {
          if (reason) console.warn("warhammer-dbc | ChatLog popout close fallback:", reason);
          rescueChatPopoutInput(el);
          try { el?.remove?.(); } catch { /* ignore */ }
          try { globalThis.foundry?.applications?.instances?.delete?.(this.id); } catch { /* ignore */ }
          try {
            if (globalThis.ui?.sidebar?.popouts?.[this.tabName] === this) {
              delete globalThis.ui.sidebar.popouts[this.tabName];
            }
          } catch { /* ignore */ }
          return this;
        };
        let p;
        try {
          p = Promise.resolve(origClose.call(this, options));
        } catch (err) {
          return Promise.resolve(forceCleanup(err));
        }
        const timeoutMs = Number(options?._whCloseTimeoutMs) > 0 ? Number(options._whCloseTimeoutMs) : 2500;
        let timer = 0;
        let settled = false;
        return new Promise(resolve => {
          const done = (val) => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            resolve(val);
          };
          timer = setTimeout(() => {
            if (this.rendered || el?.isConnected) {
              done(forceCleanup("timeout waiting for ChatLog popout semaphore"));
            } else {
              done(this);
            }
          }, timeoutMs);
          p.then(
            val => done(val),
            err => done(forceCleanup(err))
          );
        });
      };
    }
  }

  if (!_chatPopoutEscInstalled && typeof globalThis.document?.addEventListener === "function") {
    _chatPopoutEscInstalled = true;
    globalThis.document.addEventListener("keydown", (ev) => {
      if (ev.key !== "Escape" || ev.defaultPrevented) return;
      const doc = globalThis.document;
      const active = doc?.activeElement;
      if (!active || typeof active.closest !== "function") return;
      const popoutEl = active.closest("#chat-popout");
      if (!popoutEl) return;
      const inEditable = Boolean(
        active.isContentEditable
        || (active.tagName === "BUTTON" && active.form)
        || active.closest("[contenteditable], prose-mirror, input, textarea, select")
      );
      if (!inEditable) return;
      // Не мешаем закрытию открытых модальных диалогов, контекстных меню и выпадающих меню ProseMirror.
      if (doc.querySelector(
        "dialog[open], .application.dialog, .app.dialog, #context-menu, #wh-select-popup.is-open, "
        + "#prosemirror-dropdown, #chat-popout .pm-dropdown ul.active, #chat-popout menu .active ul"
      )) return;
      try { active.blur?.(); } catch { /* ignore */ }
      ev.preventDefault();
      ev.stopPropagation();
      const popoutApp = globalThis.foundry?.applications?.instances?.get?.("chat-popout")
        ?? globalThis.ui?.chat?.popout
        ?? globalThis.ui?.sidebar?.popouts?.chat;
      if (popoutApp && typeof popoutApp.close === "function") {
        popoutApp.close({ closeKey: true }).catch?.(() => {});
      }
    }, true);
  }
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
  if (!ctors.size && typeof globalThis.Draggable === "function") ctors.add(globalThis.Draggable);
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
      const el = resolveEl(this.element);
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
          try { window.scrollTo?.(0, 0); } catch { /* ignore */ }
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
        function detachFallbacks() {
          window.removeEventListener("blur", abortDrag);
          window.removeEventListener("pointercancel", abortDrag, true);
          window.removeEventListener("mouseup", onFallbackMouseUp);
          window.removeEventListener("keydown", onFallbackKeyDown, true);
        }
        st.detachFallbacks = detachFallbacks;
        st.abortDrag = abortDrag;
        _cancelActiveGpuDrag = abortDrag;
        window.addEventListener("blur", abortDrag, { passive: true });
        window.addEventListener("pointercancel", abortDrag, { capture: true, passive: true });
        window.addEventListener("mouseup", onFallbackMouseUp, { passive: true });
        window.addEventListener("keydown", onFallbackKeyDown, { capture: true, passive: true });
      }
      // Не даём утащить окно за пределы экрана по обеим осям (предотвращает горизонтальный скролл #interface).
      const elW = Number(st.el?.offsetWidth) || 360;
      const minLeft = -Math.max(0, elW - 140);
      const maxLeft = Math.max(0, window.innerWidth - 140);
      const maxTop = Math.max(0, window.innerHeight - 32);
      const nextLeft = Math.max(minLeft, Math.min(maxLeft, st.startLeft + rawDx));
      const nextTop = Math.max(0, Math.min(maxTop, st.startTop + rawDy));
      st.dx = Math.round(nextLeft - st.startLeft);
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
        try { window.scrollTo?.(0, 0); } catch { /* ignore */ }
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

/**
 * Защита от бага ядра Foundry v14 (CombatTracker._onRender):
 * если обновляется фоновый бой (не текущий ui.combat.viewed), options.renderData
 * не содержит запись viewed-боя, и `find()` возвращает undefined, после чего ядро
 * бросает `TypeError: Cannot use 'in' operator to search for 'turn' in undefined`.
 */
export function installSafeCombatTrackerRender() {
  const TrackerCls = globalThis.foundry?.applications?.sidebar?.tabs?.CombatTracker ?? globalThis.CONFIG?.ui?.combat;
  const proto = TrackerCls?.prototype;
  if (!proto || typeof proto._onRender !== "function" || proto._whSafeCombatRender) return;
  proto._whSafeCombatRender = true;
  const origOnRender = proto._onRender;
  proto._onRender = async function (context, options) {
    try {
      return await origOnRender.call(this, context, options);
    } catch (err) {
      if (err instanceof TypeError && /'turn' in undefined|Cannot use 'in' operator/.test(err.message)) {
        return;
      }
      throw err;
    }
  };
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
  Hooks.once("ready", () => {
    applyMode();
    installGpuWindowDrag();
    installFastWindowClose();
    installViewportWindowClamping();
    installSafeWaitForImages();
    installSafeChatPopout();
    installSafeCombatTrackerRender();
  });
  installGpuWindowDrag();
  installFastWindowClose();
  installViewportWindowClamping();
  installSafeWaitForImages();
  installSafeChatPopout();
  installSafeCombatTrackerRender();

  // Активное окно — то, с которым взаимодействовали последним, или только что открытое.
  document.addEventListener("pointerdown", ev => {
    const target = ev.target;
    markLive(target?.closest?.(WIN));
    watchWindowResize(ev);
    // Подсказка поля не должна висеть поверх раскрытого списка select.
    if (target?.closest?.("select")) game.tooltip?.deactivate();
  }, { capture: true, passive: true });
  document.addEventListener("focusin", ev => markLive(ev.target?.closest?.(WIN)), true);
  const onRender = (app, _el, _ctx, options) => {
    const el = resolveEl(app?.element);
    if (el instanceof HTMLElement && !el.classList.contains("wh-live") && el.matches(WIN)) {
      // Новое или явно открываемое/фокусируемое окно (force/isFirstRender) сразу становится активным.
      if (!el.dataset.whSeen || options?.isFirstRender || options?.force) {
        el.dataset.whSeen = "1";
        markLive(el);
      }
    }
  };
  const onClose = (app) => {
    const el = resolveEl(app?.element);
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
