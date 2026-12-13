// module/combat/turn-dock.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Нижняя панель быстрой передачи хода (#wh-turn-dock) в 7-темном стиле Реликвария.
//  Появляется только во время активного боя прямо над #wh-hud:
//   • портрет и имя текущего участника (или «ВАШ ХОД» для игрока), номер раунда;
//   • подсказка следующего живого участника;
//   • 1-кликовая кнопка «Передать ход» для владельца токена и ГМа (+ «Назад» для ГМа).
// ─────────────────────────────────────────────────────────────────────────────

import { esc } from "../helpers/html.mjs";
import { isCombatantDead, findNextLivingTurn } from "./initiative.mjs";

const DOCK_ID = "wh-turn-dock";
const POS_KEY = "wh-turn-dock-pos";

let _registered = false;
let _raf = 0;
let _hudObserver = null;
let _observedHud = null;

/** Чистый расчёт состояния нижней панели хода (Node-safe). */
export function buildTurnDockState(combat, user = globalThis.game?.user) {
  if (!combat?.started || !combat.combatant) return null;
  const cb = combat.combatant;
  const turns = Array.isArray(combat.turns) ? combat.turns : [];
  const curIdx = turns.findIndex(t => t?.id === cb.id);
  const nextRes = findNextLivingTurn(turns, curIdx, 1, isCombatantDead);
  const nextCb = (nextRes && nextRes.turn !== curIdx) ? turns[nextRes.turn] : null;
  const isGM = Boolean(user?.isGM);
  const isOwner = Boolean(cb.isOwner || cb.actor?.isOwner);
  const canPass = isGM || isOwner;
  const isMyTurn = !isGM && isOwner;
  const c = cb.actor?.system?.conditions || {};
  const passLabel = (c.stunned || c.unconscious) ? "Пропустить ход" : "Передать ход";
  const img = cb.img || cb.actor?.img || "icons/svg/mystery-man.svg";
  const visibleName = (!isGM && cb.hidden) ? "Скрытый участник" : (cb.name || cb.actor?.name || "Участник");
  const nextName = nextCb
    ? ((!isGM && nextCb.hidden) ? "Скрытый участник" : (nextCb.name || nextCb.actor?.name || ""))
    : "";
  return {
    combatId: combat.id || "",
    combatantId: cb.id || "",
    round: Math.max(1, Number(combat.round) || 1),
    turnNum: curIdx >= 0 ? curIdx + 1 : 1,
    totalTurns: turns.length || 1,
    name: visibleName,
    nextName,
    img,
    isGM,
    isMyTurn,
    canPass,
    passLabel,
    dead: isCombatantDead(cb)
  };
}

function positionTurnDock(el) {
  if (!el) return;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(POS_KEY) || "null"); } catch { /* ignore */ }
  if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
    const maxL = Math.max(12, (window.innerWidth || 1280) - Math.max(220, el.offsetWidth || 260) - 12);
    const maxT = Math.max(12, (window.innerHeight || 720) - (el.offsetHeight || 52) - 12);
    el.style.left = `${Math.max(12, Math.min(maxL, saved.left))}px`;
    el.style.top = `${Math.max(12, Math.min(maxT, saved.top))}px`;
    el.style.bottom = "auto";
    el.style.transform = "";
    return;
  }
  const hud = document.getElementById("wh-hud");
  const hotbar = document.getElementById("hotbar");
  const hudRect = hud?.getBoundingClientRect?.();
  const hbRect = hotbar?.getBoundingClientRect?.();
  const vh = window.innerHeight || 720;
  let topMost = vh;
  if (hudRect && hudRect.height > 8 && hudRect.top > vh * 0.5) topMost = Math.min(topMost, hudRect.top);
  if (hbRect && hbRect.height > 8 && hbRect.top > vh * 0.65) topMost = Math.min(topMost, hbRect.top);
  const fromBottom = Math.round(vh - topMost);
  el.style.left = "50%";
  el.style.top = "auto";
  el.style.bottom = `${Math.max(16, Math.min(280, fromBottom + 10))}px`;
  el.style.transform = "translateX(-50%)";
}

function ensureHudResizeObserver() {
  if (typeof ResizeObserver === "undefined") return;
  const hud = document.getElementById("wh-hud");
  if (!hud || hud === _observedHud) return;
  _hudObserver?.disconnect();
  _observedHud = hud;
  _hudObserver = new ResizeObserver(() => {
    const dock = document.getElementById(DOCK_ID);
    if (dock) positionTurnDock(dock);
  });
  _hudObserver.observe(hud);
}

function wireTurnDock(el) {
  const drag = el.querySelector(".whtd-drag");
  if (drag) {
    drag.addEventListener("dblclick", () => {
      try { localStorage.removeItem(POS_KEY); } catch { /* ignore */ }
      positionTurnDock(el);
    });
    drag.onpointerdown = (ev) => {
      if (ev.button !== 0 || ev.target?.closest?.("button, a")) return;
      el._endDrag?.();
      const r = el.getBoundingClientRect();
      const startLeft = r.left, startTop = r.top, startX = ev.clientX, startY = ev.clientY;
      let moved = false;
      const move = (e) => {
        if (!el.isConnected) { up(); return; }
        const dx = e.clientX - startX, dy = e.clientY - startY;
        if (!moved && Math.hypot(dx, dy) < 5) return;
        moved = true;
        el.style.bottom = "auto";
        el.style.transform = "";
        el.style.left = `${Math.max(12, Math.min((window.innerWidth || 1280) - r.width - 12, startLeft + dx))}px`;
        el.style.top = `${Math.max(12, Math.min((window.innerHeight || 720) - r.height - 12, startTop + dy))}px`;
      };
      const up = () => {
        removeEventListener("pointermove", move);
        removeEventListener("pointerup", up);
        removeEventListener("pointercancel", up);
        if (el._endDrag === up) el._endDrag = null;
        if (moved && el.isConnected) {
          const fr = el.getBoundingClientRect();
          try { localStorage.setItem(POS_KEY, JSON.stringify({ left: Math.round(fr.left), top: Math.round(fr.top) })); } catch { /* ignore */ }
        }
      };
      el._endDrag = up;
      addEventListener("pointermove", move, { passive: true });
      addEventListener("pointerup", up);
      addEventListener("pointercancel", up);
    };
  }

  el.querySelector("[data-whtd='focus']")?.addEventListener("click", () => {
    const cb = game.combat?.combatant;
    const tok = cb?.token?.object;
    if (!tok) return;
    if (game.user.isGM || cb.isOwner) tok.control?.({ releaseOthers: true });
    canvas?.animatePan?.({ x: tok.center.x, y: tok.center.y, duration: 280 });
  });

  el.querySelector("[data-whtd='next']")?.addEventListener("click", async (ev) => {
    const btn = ev.currentTarget;
    if (btn.disabled || !game.combat?.started) return;
    btn.disabled = true;
    try { await game.combat.nextTurn(); }
    catch (err) { console.warn("warhammer-dbc | turnDock nextTurn:", err); }
    finally { if (btn.isConnected) btn.disabled = false; }
  });

  el.querySelector("[data-whtd='prev']")?.addEventListener("click", async (ev) => {
    const btn = ev.currentTarget;
    if (btn.disabled || !game.combat?.started || !game.user?.isGM) return;
    btn.disabled = true;
    try { await game.combat.previousTurn(); }
    catch (err) { console.warn("warhammer-dbc | turnDock previousTurn:", err); }
    finally { if (btn.isConnected) btn.disabled = false; }
  });
}

export function refreshTurnDock() {
  if (typeof document === "undefined") return;
  const st = buildTurnDockState(game?.combat, game?.user);
  let el = document.getElementById(DOCK_ID);
  if (!st) {
    el?._endDrag?.();
    el?.remove();
    return;
  }
  ensureHudResizeObserver();
  if (!el) {
    el = document.createElement("aside");
    el.id = DOCK_ID;
    el.setAttribute("aria-label", "Управление ходом боя");
    document.body.appendChild(el);
  }
  el._endDrag?.();
  el.className = st.isMyTurn ? "is-my-turn" : (st.canPass ? "can-pass" : "is-wait");
  el.innerHTML = `<div class="whtd-inner">
    <div class="whtd-drag" data-tooltip="Перетащить панель · Двойной клик — вернуть по центру">
      <button type="button" class="cg-raw whtd-port" data-whtd="focus" data-tooltip="Перейти к токену: ${esc(st.name)}">
        <img src="${esc(st.img)}" alt=""/>
      </button>
      <div class="whtd-meta">
        <div class="whtd-top">
          <span class="whtd-round">Р.${st.round}</span>
          <span class="whtd-eyebrow">${st.isMyTurn ? "ВАШ ХОД" : "ХОД БОЯ"}</span>
          ${st.nextName ? `<span class="whtd-next" title="Следующий живой участник">→ ${esc(st.nextName)}</span>` : ""}
        </div>
        <b class="whtd-name">${esc(st.name)}</b>
      </div>
    </div>
    ${st.canPass ? `<div class="whtd-acts">
      ${st.isGM ? `<button type="button" class="cg-raw whtd-prev" data-whtd="prev" data-tooltip="Предыдущий ход (ГМ)" aria-label="Предыдущий ход"><i class="fa-solid fa-backward-step" aria-hidden="true"></i></button>` : ""}
      <button type="button" class="cg-raw whtd-pass" data-whtd="next" data-tooltip="${esc(st.passLabel)} (мёртвые пропускаются автоматически)">
        <span>${esc(st.passLabel)}</span>
        <i class="fa-solid fa-forward-step" aria-hidden="true"></i>
      </button>
    </div>` : ""}
  </div>`;
  wireTurnDock(el);
  positionTurnDock(el);
}

export function scheduleTurnDock() {
  if (_raf) return;
  _raf = requestAnimationFrame(() => {
    _raf = 0;
    refreshTurnDock();
  });
}

export function registerTurnDock() {
  if (_registered) return;
  _registered = true;
  for (const hook of [
    "combatStart", "combatTurn", "combatRound", "combatTurnChange",
    "createCombat", "updateCombat", "deleteCombat",
    "createCombatant", "updateCombatant", "deleteCombatant",
    "controlToken", "canvasReady"
  ]) {
    Hooks.on(hook, scheduleTurnDock);
  }
  window.addEventListener("resize", () => {
    const dock = document.getElementById(DOCK_ID);
    if (dock) positionTurnDock(dock);
  }, { passive: true });
  Hooks.once("ready", scheduleTurnDock);
}
