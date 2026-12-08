// module/apps/action-wheel/controller.mjs
// Контроллер жизненного цикла Колеса действий, перехват TokenHUD и хуки Foundry.

import { clearRange, clearArcs, clearAimArcs, syncArcsForState } from "./canvas-overlays.mjs";
import { SYS, vehicleSectors, shipSectors } from "./sectors-units.mjs";
import { charSectors } from "./sectors-char.mjs";
import { R_OUT, wheelTheme, wheelHtml, subsHtml, infoText } from "./view.mjs";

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
  panel.style.top = "";
  const sb = document.getElementById("sidebar");
  const sbRect = sb?.getBoundingClientRect?.();
  const maxRight = Math.min(innerWidth - 10, (sbRect && sbRect.left > innerWidth * 0.45 ? sbRect.left : innerWidth) - 10);
  const minLeft = 56;
  let rect = panel.getBoundingClientRect();
  if (panel.classList.contains("right") && rect.right > maxRight) {
    const leftEdgeIfFlipped = (W.screenX ?? innerWidth / 2) - (R_OUT + 18) - rect.width;
    if (leftEdgeIfFlipped >= minLeft) {
      panel.classList.remove("right");
      panel.classList.add("left");
      rect = panel.getBoundingClientRect();
    } else {
      const shift = Math.min(rect.right - maxRight, Math.max(0, (W.screenX ?? innerWidth / 2) - (R_OUT + minLeft)));
      if (shift > 0) {
        W.screenX = (W.screenX ?? innerWidth / 2) - shift;
        W.el.style.transform = `translate3d(${Math.round(W.screenX)}px, ${Math.round(W.screenY ?? innerHeight / 2)}px, 0)`;
        rect = panel.getBoundingClientRect();
      }
    }
  } else if (panel.classList.contains("left") && rect.left < minLeft) {
    const rightEdgeIfFlipped = (W.screenX ?? innerWidth / 2) + (R_OUT + 18) + rect.width;
    if (rightEdgeIfFlipped <= maxRight) {
      panel.classList.remove("left");
      panel.classList.add("right");
      rect = panel.getBoundingClientRect();
    } else {
      const shift = Math.min(minLeft - rect.left, Math.max(0, maxRight - R_OUT - (W.screenX ?? innerWidth / 2)));
      if (shift > 0) {
        W.screenX = (W.screenX ?? innerWidth / 2) + shift;
        W.el.style.transform = `translate3d(${Math.round(W.screenX)}px, ${Math.round(W.screenY ?? innerHeight / 2)}px, 0)`;
        rect = panel.getBoundingClientRect();
      }
    }
  }
  let dy = 0;
  if (rect.top < 12) dy = 12 - rect.top;
  else if (rect.bottom > innerHeight - 12) dy = (innerHeight - 12) - rect.bottom;
  if (Math.abs(dy) > 0.5) panel.style.top = `${Math.round(dy)}px`;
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

function setActive(i, force = false) {
  if (!W || (W.active === i && !force)) return;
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
  closeWheel();
  _canvasRect = null;
  const el = document.createElement("div");
  el.id = "wh-action-wheel"; el.className = "wh-aw";
  document.body.appendChild(el);
  W = { el, token, actor: token.actor, active: null, focusSub: null, sectors: [], opened: Date.now() };
  render();
  const firstFull = W.sectors.findIndex(s => s.items?.length);
  if (firstFull >= 0) setActive(firstFull);
  el.addEventListener("pointerover", ev => {
    const g = ev.target.closest?.(".aw-seg");
    if (g) { setActive(Number(g.dataset.seg)); return; }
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

export function registerActionWheel() {
  game.settings.register(SYS, "actionWheel", {
    name: "Колесо действий вместо меню токена",
    hint: "ПКМ по токену персонажа, корабля или техники открывает полупрозрачное радиальное колесо действий. Стандартное меню Foundry — Shift+ПКМ или «Ещё → Меню Foundry».",
    scope: "client", config: true, type: Boolean, default: true
  });
  const C = CONFIG.Token?.hudClass ?? foundry.applications?.hud?.TokenHUD;
  if (!C || C.prototype._whWheel) return;
  const orig = C.prototype.bind;
  C.prototype.bind = async function (object, ...rest) {
    if (useWheel(object)) {
      try { await this.close?.(); } catch { /* ignore */ }
      openWheel(object);
      return this;
    }
    BYPASS = false;
    return await orig.call(this, object, ...rest);
  };
  C.prototype._whWheel = true;
  Hooks.on("canvasPan", () => schedulePosition());
  Hooks.on("canvasTearDown", () => {
    closeWheel();
    clearRange();
    clearAimArcs();
  });
  Hooks.on("deleteToken", doc => { if (W?.token?.document === doc) closeWheel(); });
  Hooks.on("updateToken", doc => { if (W?.token?.document === doc) requestAnimationFrame(() => { position(); syncArcsForState(W); }); });
  const sameWheelActor = (doc) => {
    if (!W?.actor || !doc) return false;
    const a = doc === W.actor ? doc : doc?.parent;
    if (!a) return false;
    return (W.actor.uuid && a.uuid) ? a.uuid === W.actor.uuid : a === W.actor;
  };
  const refresh = (doc) => { if (W && sameWheelActor(doc)) render(); };
  Hooks.on("updateActor", refresh);
  Hooks.on("deleteActor", doc => { if (W && sameWheelActor(doc)) closeWheel(); });
  Hooks.on("createItem", refresh);
  Hooks.on("updateItem", refresh);
  Hooks.on("deleteItem", refresh);
  Hooks.on("createActiveEffect", refresh);
  Hooks.on("updateActiveEffect", refresh);
  Hooks.on("deleteActiveEffect", refresh);
}
