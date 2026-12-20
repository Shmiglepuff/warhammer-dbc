// module/apps/action-wheel/controller.mjs
// Контроллер жизненного цикла Колеса действий, перехват TokenHUD и хуки Foundry.

import { clearRange, clearArcs, clearAimArcs, syncArcsForState } from "./canvas-overlays.mjs";
import { SYS, vehicleSectors, shipSectors } from "./sectors-units.mjs";
import { charSectors } from "./sectors-char.mjs";
import { WHEEL_PANEL_GAP, computeWheelPanelPlacement, isPointInSafeTriangle } from "../action-wheel-layout.mjs";
import { R_OUT, preferredWheelSide, wheelTheme, wheelHtml, subsHtml, infoText } from "./view.mjs";
import { ensureStyles } from "../../helpers/lazy-css.mjs";

const CHAR_TYPES = new Set(["character", "daemon", "demonPrince"]);

let W = null;
let BYPASS = false;
let _panRaf = 0;
let _arcsRaf = 0;
let _openTimer = null;
let _canvasRect = null;

function getCanvasRect() {
  if (!_canvasRect) _canvasRect = canvas?.app?.view?.getBoundingClientRect?.() || { left: 0, top: 0 };
  return _canvasRect;
}
if (typeof window !== "undefined") {
  window.addEventListener("resize", () => { _canvasRect = null; }, { passive: true });
}

let PINNED = (() => {
  try { return localStorage.getItem("wh-aw-pinned") === "1"; } catch { return false; }
})();

async function openFoundryTokenHud(token) {
  BYPASS = true;
  try {
    await token?.layer?.hud?.bind?.(token);
  } finally {
    BYPASS = false;
  }
}

function scheduleArcs(focusItem = null) {
  if (_arcsRaf) { cancelAnimationFrame(_arcsRaf); _arcsRaf = 0; }
  _arcsRaf = requestAnimationFrame(() => {
    _arcsRaf = 0;
    syncArcsForState(W, focusItem);
  });
}

function clampPanelToViewport() {
  if (!W?.el) return;
  const panel = W.el.querySelector(".aw-panel");
  if (!panel) return;
  const sb = document.getElementById("sidebar");
  const sbRect = sb?.getBoundingClientRect?.();
  const maxRight = Math.min(innerWidth - 10, (sbRect && sbRect.left > innerWidth * 0.45 ? sbRect.left : innerWidth) - 10);
  const minLeft = 56;
  const margin = 12;
  const wheelX = W.screenX ?? (innerWidth / 2);
  const wheelY = W.screenY ?? (innerHeight / 2);
  const segIndex = W.active ?? 0;
  const totalSectors = W.sectors?.length || 1;
  const initSide = preferredWheelSide(segIndex, totalSectors);

  panel.classList.remove("top", "bottom", "left", "right");
  panel.classList.add(initSide);
  let rect = panel.getBoundingClientRect();
  let pos = computeWheelPanelPlacement({
    segIndex, totalSectors, wheelX, wheelY,
    panelW: rect.width, panelH: rect.height,
    viewportW: innerWidth, viewportH: innerHeight,
    maxRight, minLeft, margin, rOut: R_OUT, gap: WHEEL_PANEL_GAP
  });

  // Если панель переключилась между вертикальным (top/bottom) и боковым (left/right)
  // режимом, её ограничение max-height меняется — перемеряем и пересчитываем координаты.
  const orientChanged = ((initSide === "top" || initSide === "bottom") !== (pos.side === "top" || pos.side === "bottom"));
  if (orientChanged) {
    panel.classList.remove("top", "bottom", "left", "right");
    panel.classList.add(pos.side);
    rect = panel.getBoundingClientRect();
    pos = computeWheelPanelPlacement({
      segIndex, totalSectors, wheelX, wheelY,
      panelW: rect.width, panelH: rect.height,
      viewportW: innerWidth, viewportH: innerHeight,
      maxRight, minLeft, margin, rOut: R_OUT, gap: WHEEL_PANEL_GAP
    });
  }

  panel.classList.remove("top", "bottom", "left", "right");
  panel.classList.add(pos.side);
  panel.dataset.side = pos.side;
  panel.style.left = `${pos.left}px`;
  panel.style.top = `${pos.top}px`;
  W.panelSide = pos.side;
  W.panelRect = {
    left: Math.round(wheelX) + pos.left,
    top: Math.round(wheelY) + pos.top,
    right: Math.round(wheelX) + pos.left + rect.width,
    bottom: Math.round(wheelY) + pos.top + rect.height,
    width: rect.width,
    height: rect.height
  };
}

function position() {
  if (!W?.el) return;
  let x = innerWidth / 2, y = innerHeight / 2;
  if (canvas?.ready && canvas.stage && W.token?.center) {
    const p = canvas.stage.worldTransform.apply(W.token.center);
    const b = getCanvasRect();
    const mx = R_OUT + 48;
    const my = Math.min(Math.round(innerHeight * 0.3), Math.max(R_OUT + 64, 230));
    x = Math.min(innerWidth - mx, Math.max(mx, b.left + p.x));
    y = Math.min(innerHeight - my, Math.max(my, b.top + p.y));
  }
  W.screenX = x;
  W.screenY = y;
  W.el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  clampPanelToViewport();
}

function schedulePosition() {
  if (!W?.el || _panRaf) return;
  _panRaf = requestAnimationFrame(() => { _panRaf = 0; position(); });
}

function render() {
  if (!W) return;
  W.sectors = W.actor.type === "ship" ? shipSectors(W.actor, W.token, openFoundryTokenHud)
    : W.actor.type === "vehicle" ? vehicleSectors(W.actor, W.token, openFoundryTokenHud)
    : charSectors(W.actor, W.token, openFoundryTokenHud);
  if (W.active != null && W.active >= W.sectors.length) W.active = 0;
  W.focusSub = null;
  const th = wheelTheme(W.actor);
  W.el.className = `wh-aw ${th} ${PINNED ? "pinned" : ""}`.trim();
  W.el.innerHTML = wheelHtml(W, PINNED);
  position();
  if (W.active != null) {
    W.el.querySelector(".aw-subs").innerHTML = subsHtml(W, W.active);
    clampPanelToViewport();
  }
  scheduleArcs();
}

function cancelPendingSeg() {
  if (!W) return;
  if (W.pendingTimer) { clearTimeout(W.pendingTimer); W.pendingTimer = null; }
  W.pendingSeg = null;
}

function setActive(i, force = false) {
  if (!W || (W.active === i && !force)) return;
  cancelPendingSeg();
  W.active = i;
  W.focusSub = null;
  W.el.querySelectorAll(".aw-seg").forEach(g => g.classList.toggle("on", Number(g.dataset.seg) === i));
  W.el.querySelector(".aw-subs").innerHTML = subsHtml(W, i);
  clampPanelToViewport();
  syncArcsForState(W);
}

async function runSubAction(subIdx, { quick = false } = {}) {
  if (!W) return;
  const it = W.sectors[W.active]?.items?.[subIdx];
  if (!it || it.off) return;
  const fn = (quick && it.quickRun) ? it.quickRun : it.run;
  const close = it.close && !PINNED;
  if (close) closeWheel();
  try { await fn(); } catch (e) { console.error("Колесо действий:", e); }
  // Избегаем двойной перерисовки DOM и PIXI: render() уже перестраивает активную панель и дуги.
  if (!close && W) render();
}

export function closeWheel() {
  if (_openTimer) { clearTimeout(_openTimer); _openTimer = null; }
  if (_arcsRaf) { cancelAnimationFrame(_arcsRaf); _arcsRaf = 0; }
  if (!W) return;
  cancelPendingSeg();
  if (_panRaf) { cancelAnimationFrame(_panRaf); _panRaf = 0; }
  W.el.remove(); W = null; clearArcs();
  document.removeEventListener("pointerdown", onOutside, true);
  document.removeEventListener("keydown", onKey, true);
}

function onOutside(ev) {
  if (!W || W.el.contains(ev.target) || PINNED) return;
  if (ev.target.closest?.(".application, .window-app, #tooltip, .tooltip")) return;
  closeWheel();
}

function onKey(ev) {
  if (!W) return;
  if (ev.key === "Escape") {
    if (ev.defaultPrevented) return;
    const active = document.activeElement;
    if (active && (active.matches?.("input, textarea, select, [contenteditable]") || active.closest?.("[contenteditable]"))) return;
    if (document.getElementById("wh-select-popup")?.classList.contains("is-open")) return;
    if (document.querySelector("dialog[open], .application.dialog, .app.dialog, .dialog.window-app, [role='dialog']:not(#wh-action-wheel), [role='alertdialog'], #context-menu")) return;
    ev.preventDefault();
    ev.stopPropagation();
    closeWheel();
    return;
  }
  const dm = /^(?:Digit|Numpad)([1-9])$/.exec(ev.code || "") || /^([1-9])$/.exec(ev.key || "");
  if (dm && !ev.ctrlKey && !ev.altKey && !ev.metaKey) {
    const active = document.activeElement;
    const tag = active?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || active?.isContentEditable || active?.closest?.("[contenteditable]")) return;
    const idx = Number(dm[1]) - 1;
    if (ev.shiftKey) {
      if (idx < W.sectors.length) { ev.preventDefault(); ev.stopPropagation(); setActive(idx); }
    } else if (W.active != null && W.sectors[W.active]?.items?.[idx]) {
      ev.preventDefault(); ev.stopPropagation(); runSubAction(idx);
    }
  }
}

export function openWheel(token) {
  if (W?.token === token) { closeWheel(); return; }
  ensureStyles(["action-wheel", "action-wheel-rt"]).catch(() => {});
  closeWheel();
  _canvasRect = null;
  const el = document.createElement("div");
  el.id = "wh-action-wheel"; el.className = "wh-aw";
  document.body.appendChild(el);
  W = {
    el, token, actor: token.actor, active: null, focusSub: null, sectors: [],
    panelSide: null, lastSegPtr: null, prevPtr: null, curPtr: null,
    pendingSeg: null, pendingTimer: null, opened: Date.now()
  };
  render();
  const firstFull = W.sectors.findIndex(s => s.items?.length);
  if (firstFull >= 0) setActive(firstFull);
  el.addEventListener("pointermove", ev => {
    if (!W) return;
    W.prevPtr = W.curPtr;
    W.curPtr = { x: ev.clientX, y: ev.clientY };
    if (ev.target.closest?.(".aw-panel")) {
      cancelPendingSeg();
      return;
    }
    const g = ev.target.closest?.(".aw-seg");
    if (!g) return;
    const idx = Number(g.dataset.seg);
    if (idx === W.active) {
      W.lastSegPtr = { x: ev.clientX, y: ev.clientY };
      cancelPendingSeg();
      return;
    }
    if (W.pendingSeg === idx) {
      const pRect = W.panelRect || W.el.querySelector(".aw-panel")?.getBoundingClientRect();
      const inCone = pRect && isPointInSafeTriangle(
        ev.clientX, ev.clientY, W.lastSegPtr, pRect, W.panelSide,
        { prev: W.prevPtr }
      );
      if (!inCone) {
        cancelPendingSeg();
        W.lastSegPtr = { x: ev.clientX, y: ev.clientY };
        setActive(idx);
      }
    }
  }, { passive: true });
  el.addEventListener("pointerover", ev => {
    if (!W) return;
    if (ev.target.closest?.(".aw-panel")) cancelPendingSeg();
    const g = ev.target.closest?.(".aw-seg");
    if (g) {
      const idx = Number(g.dataset.seg);
      if (idx === W.active) {
        cancelPendingSeg();
        W.lastSegPtr = { x: ev.clientX, y: ev.clientY };
        return;
      }
      const pRect = W.panelRect || W.el.querySelector(".aw-panel")?.getBoundingClientRect();
      const inCone = pRect && W.panelSide && W.lastSegPtr && isPointInSafeTriangle(
        ev.clientX, ev.clientY, W.lastSegPtr, pRect, W.panelSide,
        { prev: W.curPtr || W.prevPtr }
      );
      if (inCone) {
        if (W.pendingSeg !== idx) {
          cancelPendingSeg();
          W.pendingSeg = idx;
          W.pendingTimer = setTimeout(() => {
            if (!W || W.pendingSeg !== idx) return;
            W.pendingTimer = null;
            W.pendingSeg = null;
            if (W.curPtr) W.lastSegPtr = { ...W.curPtr };
            setActive(idx);
          }, 180);
        }
        return;
      }
      cancelPendingSeg();
      W.lastSegPtr = { x: ev.clientX, y: ev.clientY };
      setActive(idx);
      return;
    }
    const b = ev.target.closest?.(".aw-sub");
    const subIdx = b ? Number(b.dataset.sub) : null;
    if (subIdx === W.focusSub) return;
    W.focusSub = subIdx;
    const foot = W?.el.querySelector(".aw-panel-foot");
    const it = subIdx != null ? W.sectors[W.active]?.items?.[subIdx] : null;
    if (foot) foot.innerHTML = infoText(W, it);
    if (W?.sectors[W.active]?.key === "fire") syncArcsForState(W, it);
  });
  el.addEventListener("click", async ev => {
    const seg = ev.target.closest(".aw-seg");
    if (seg && W) {
      cancelPendingSeg();
      W.lastSegPtr = { x: ev.clientX, y: ev.clientY };
      setActive(Number(seg.dataset.seg));
      return;
    }
    if (ev.target.closest(".aw-pin")) {
      PINNED = !PINNED; try { localStorage.setItem("wh-aw-pinned", PINNED ? "1" : "0"); } catch { /* приватный режим */ }
      W.el.classList.toggle("pinned", PINNED); W.el.querySelector(".aw-pin")?.classList.toggle("on", PINNED); return;
    }
    if (ev.target.closest(".aw-sheet")) { const a = W?.actor; if (!PINNED) closeWheel(); a?.sheet?.render(true); return; }
    if (ev.target.closest(".aw-close")) { closeWheel(); return; }
    if (ev.target.closest(".aw-tgt-clr")) {
      // На последней цели передаём groupSelection: false, чтобы Foundry разослал сброс целей ГМу и остальным клиентам.
      const arr = [...(game.user?.targets ?? [])];
      arr.forEach((t, i) => t.setTarget(false, { releaseOthers: false, groupSelection: i < arr.length - 1 }));
      if (W) render();
      return;
    }
    const q = ev.target.closest(".aw-qatk");
    if (q && W) {
      ev.preventDefault(); ev.stopPropagation();
      await runSubAction(Number(q.dataset.qsub), { quick: true });
      return;
    }
    const b = ev.target.closest(".aw-sub"); if (!b || !W) return;
    await runSubAction(Number(b.dataset.sub), { quick: ev.shiftKey });
  });
  el.addEventListener("contextmenu", ev => ev.preventDefault());
  _openTimer = setTimeout(() => {
    _openTimer = null;
    if (!W) return;
    document.addEventListener("pointerdown", onOutside, true);
    document.addEventListener("keydown", onKey, true);
  }, 0);
}

function useWheel(token) {
  if (BYPASS) return false;
  try { if (!game.settings.get(SYS, "actionWheel")) return false; } catch { return false; }
  if (game.keyboard?.isModifierActive?.("Shift")) return false;
  const a = token?.actor;
  return !!a && a.isOwner && (CHAR_TYPES.has(a.type) || a.type === "ship" || a.type === "vehicle");
}

let _wheelHooksInstalled = false;

export function isWheelBypassed() { return BYPASS; }
export function clearWheelBypass() { BYPASS = false; }
export function refreshWheelIfOpen() { if (W) render(); }

export function ensureWheelHooks() {
  if (_wheelHooksInstalled) return;
  _wheelHooksInstalled = true;
  Hooks.on("canvasPan", () => schedulePosition());
  Hooks.on("canvasTearDown", () => {
    closeWheel();
    clearRange();
    clearAimArcs();
  });
  Hooks.on("deleteToken", doc => { if (W?.token?.document === doc) closeWheel(); });
  Hooks.on("updateToken", doc => { if (W?.token?.document === doc) { schedulePosition(); scheduleArcs(); } });
  const sameWheelActor = (doc) => {
    if (!W?.actor || !doc) return false;
    const a = doc === W.actor ? doc : doc?.parent;
    if (!a) return false;
    return (W.actor.uuid && a.uuid) ? a.uuid === W.actor.uuid : a === W.actor;
  };
  let _renderRaf = 0;
  const scheduleRender = () => {
    if (!W || _renderRaf) return;
    _renderRaf = requestAnimationFrame(() => {
      _renderRaf = 0;
      if (W) render();
    });
  };
  const refresh = (doc) => { if (W && sameWheelActor(doc)) scheduleRender(); };
  Hooks.on("updateActor", refresh);
  Hooks.on("deleteActor", doc => { if (W && sameWheelActor(doc)) closeWheel(); });
  Hooks.on("createItem", refresh);
  Hooks.on("updateItem", refresh);
  Hooks.on("deleteItem", refresh);
  Hooks.on("createActiveEffect", refresh);
  Hooks.on("updateActiveEffect", refresh);
  Hooks.on("deleteActiveEffect", refresh);
  Hooks.on("createCombatant", scheduleRender);
  Hooks.on("updateCombatant", scheduleRender);
  Hooks.on("deleteCombatant", scheduleRender);
  Hooks.on("updateCombat", scheduleRender);
  Hooks.on("targetToken", scheduleRender);
  Hooks.on("controlToken", scheduleRender);
}

export function registerActionWheel() {
  if (!game.settings?.settings?.has?.(`${SYS}.actionWheel`)) {
    game.settings.register(SYS, "actionWheel", {
      name: "Колесо действий вместо меню токена",
      hint: "ПКМ по токену персонажа, корабля или техники открывает полупрозрачное радиальное колесо действий. Стандартное меню Foundry — Shift+ПКМ или «Ещё → Меню Foundry».",
      scope: "client", config: true, type: Boolean, default: true
    });
  }
  if (!game.settings?.settings?.has?.(`${SYS}.actionWheelMultiToken`)) {
    game.settings.register(SYS, "actionWheelMultiToken", {
      name: "Колесо действий: массовые команды для выделенных токенов",
      hint: "Кнопки «В бой», «Скрыть/Показать» и «Цель» в секторе «Ещё» срабатывают сразу на все выделенные токены.",
      scope: "client", config: true, type: Boolean, default: true,
      onChange: () => { if (W) render(); }
    });
  }
  const C = CONFIG.Token?.hudClass ?? foundry.applications?.hud?.TokenHUD;
  if (!C || C.prototype._whWheel) return;
  const orig = C.prototype.bind;
  C.prototype.bind = async function (object, ...rest) {
    if (useWheel(object)) {
      try { await this.close?.(); } catch { /* ignore */ }
      await ensureStyles(["action-wheel", "action-wheel-rt"]);
      openWheel(object);
      return this;
    }
    BYPASS = false;
    return await orig.call(this, object, ...rest);
  };
  C.prototype._whWheel = true;
  ensureWheelHooks();
}
