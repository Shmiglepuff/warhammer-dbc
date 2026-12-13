// module/apps/cogitator/scene-pins.mjs
// Интерактивные кнопки-ссылки на когитаторы прямо на сцене Foundry (перетаскивание ГМом,
// клик для открытия консоли, ПКМ-меню ГМа, синхронизация с панорамированием/зумом 60 FPS).

import { esc } from "../../helpers/html.mjs";
import { COG_PRESETS } from "../cogitator-gen.mjs";
import { NS, getCog, isCog, rid, refreshCogManager } from "./model.mjs";
import { safeCssColor } from "./render-text.mjs";

const openCog = (...a) => import("./console.mjs").then(m => m.openCogitator(...a));
const getCast = () => import("./cast.mjs").then(m => m.CogCast);

export const SCENE_PINS_FLAG = "cogPins";
const OVERLAY_ID = "wh-cog-scene-pins";
const PLACE_BAR_ID = "wh-cog-place-bar";

let _placing = null; // { journalId, cleanup }
let _pinCtxCleanup = null;
let _rafPos = 0;
let _boardRect = null;

if (typeof window !== "undefined") {
  window.addEventListener("resize", () => { _boardRect = null; }, { passive: true });
}

/** Чистое чтение массива кнопок когитаторов на сцене (Node-safe). */
export function listSceneCogPins(scene) {
  const raw = scene?.getFlag?.(NS, SCENE_PINS_FLAG) ?? scene?.flags?.[NS]?.[SCENE_PINS_FLAG];
  if (!Array.isArray(raw)) return [];
  return raw.filter(p => p && typeof p.id === "string" && typeof p.journalId === "string");
}

/** Преобразование мировых координат сцены в экранные CSS-пиксели (Node-safe). */
export function projectWorldToScreen(x, y, worldTransform, boardRect) {
  if (!worldTransform || !boardRect) return null;
  const tx = Number(x) || 0;
  const ty = Number(y) || 0;
  const sx = (worldTransform.a ?? 1) * tx + (worldTransform.c ?? 0) * ty + (worldTransform.tx ?? 0);
  const sy = (worldTransform.b ?? 0) * tx + (worldTransform.d ?? 1) * ty + (worldTransform.ty ?? 0);
  return { x: boardRect.left + sx, y: boardRect.top + sy };
}

/** Обратное преобразование клиентских координат мыши в мировые координаты сцены. */
export function clientToWorldCoords(clientX, clientY) {
  try {
    if (typeof canvas?.canvasCoordinatesFromClient === "function") {
      const pt = canvas.canvasCoordinatesFromClient({ x: clientX, y: clientY });
      if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
        return { x: Math.round(pt.x), y: Math.round(pt.y) };
      }
    }
  } catch { /* fallback ниже */ }
  const board = document.getElementById("board");
  const wt = canvas?.stage?.worldTransform;
  if (!board || !wt) return { x: 400, y: 300 };
  const r = board.getBoundingClientRect();
  const lx = clientX - r.left;
  const ly = clientY - r.top;
  const pt = wt.applyInverse({ x: lx, y: ly });
  return { x: Math.round(pt.x), y: Math.round(pt.y) };
}

function getViewportCenterWorld() {
  const vp = canvas?.scene?._viewPosition;
  if (vp && Number.isFinite(vp.x) && Number.isFinite(vp.y)) {
    return { x: Math.round(vp.x), y: Math.round(vp.y) };
  }
  const st = canvas?.stage?.pivot;
  if (st && Number.isFinite(st.x) && Number.isFinite(st.y) && (st.x || st.y)) {
    return { x: Math.round(st.x), y: Math.round(st.y) };
  }
  const d = canvas?.dimensions;
  return { x: Math.round((d?.width || 1600) / 2), y: Math.round((d?.height || 1000) / 2) };
}

async function _writePins(scene, pins) {
  if (!scene || !game.user?.isGM) return false;
  await scene.setFlag(NS, SCENE_PINS_FLAG, pins);
  return true;
}

/** Добавить кнопку когитатора на указанную (или текущую) сцену. */
export async function addSceneCogPin(journalId, { scene = canvas?.scene, x, y, label = "", hidden = false, locked = false } = {}) {
  if (!game.user?.isGM) return null;
  if (!scene) {
    ui.notifications?.warn("Сначала откройте сцену, чтобы разместить на ней кнопку когитатора.");
    return null;
  }
  const j = game.journal?.get(journalId);
  const cog = j ? getCog(j) : null;
  if (!j || !cog) return null;

  const pos = (Number.isFinite(x) && Number.isFinite(y)) ? { x: Math.round(x), y: Math.round(y) } : getViewportCenterWorld();
  const existing = listSceneCogPins(scene);
  const pin = {
    id: rid(),
    journalId: j.id,
    label: (label || cog.title || j.name || "КОГИТАТОР").replace(/^Когитатор:\s*/i, "").trim(),
    x: pos.x,
    y: pos.y,
    hidden: Boolean(hidden),
    locked: Boolean(locked)
  };
  await _writePins(scene, [...existing, pin]);

  // Если кнопка видна игрокам, но сам журнал скрыт — автоматически откроем Наблюдателя, чтобы клик работал сразу.
  const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
  if (!pin.hidden && (j.ownership?.default ?? 0) < L.OBSERVER) {
    await j.update({ "ownership.default": L.OBSERVER });
  }
  refreshSceneCogPins();
  refreshCogManager();
  ui.notifications?.info(`Кнопка «${pin.label}» размещена на сцене «${scene.name}».`);
  return pin;
}

/** Обновить параметры кнопки на сцене (позиция, скрытость, блокировка, подпись). */
export async function updateSceneCogPin(pinId, patch, scene = canvas?.scene) {
  if (!game.user?.isGM || !scene) return false;
  const pins = listSceneCogPins(scene);
  const next = pins.map(p => p.id === pinId ? { ...p, ...patch } : p);
  await _writePins(scene, next);
  refreshSceneCogPins();
  refreshCogManager();
  return true;
}

/** Удалить кнопку когитатора со сцены. */
export async function removeSceneCogPin(pinId, scene = canvas?.scene) {
  if (!game.user?.isGM || !scene) return false;
  const pins = listSceneCogPins(scene).filter(p => p.id !== pinId);
  await _writePins(scene, pins);
  refreshSceneCogPins();
  refreshCogManager();
  return true;
}

/** Удалить все кнопки указанного когитатора на текущей сцене (или всех сценах при удалении журнала). */
export async function cleanupPinsForJournal(journalId) {
  if (!game.user?.isGM || !journalId) return;
  for (const sc of (game.scenes || [])) {
    const pins = listSceneCogPins(sc);
    if (pins.some(p => p.journalId === journalId)) {
      await _writePins(sc, pins.filter(p => p.journalId !== journalId));
    }
  }
  refreshSceneCogPins();
}

/** Переместить камеру на кнопку когитатора на текущей сцене. */
export function panToSceneCogPin(pinId, scene = canvas?.scene) {
  const pin = listSceneCogPins(scene).find(p => p.id === pinId);
  if (!pin || !canvas?.animatePan) return;
  canvas.animatePan({ x: pin.x, y: pin.y, duration: 380 });
}

export function cancelPinPlacement() {
  if (!_placing) return;
  _placing.cleanup();
  _placing = null;
  document.getElementById(PLACE_BAR_ID)?.remove();
  document.body.classList.remove("wh-cog-placing");
}

/** Режим размещения: ГМ кликает в любое место сцены — там появляется кнопка когитатора. */
export function startPinPlacement(journalId) {
  if (!game.user?.isGM) return;
  if (!canvas?.scene) {
    ui.notifications?.warn("Откройте сцену, чтобы разместить кнопку когитатора.");
    return;
  }
  const j = game.journal?.get(journalId);
  const cog = j ? getCog(j) : null;
  if (!j || !cog) return;

  cancelPinPlacement();
  document.body.classList.add("wh-cog-placing");

  const bar = document.createElement("div");
  bar.id = PLACE_BAR_ID;
  bar.setAttribute("role", "status");
  bar.innerHTML = `
    <span class="wh-cpb-ico"><i class="fa-solid fa-map-pin"></i></span>
    <span class="wh-cpb-txt">Кликните по сцене, чтобы поставить кнопку: <b>${esc(cog.title || j.name)}</b></span>
    <button type="button" class="wh-cpb-btn" data-cpb="center"><i class="fa-solid fa-crosshairs"></i> По центру</button>
    <button type="button" class="wh-cpb-btn cancel" data-cpb="cancel"><i class="fa-solid fa-xmark"></i> Отмена</button>`;
  document.body.appendChild(bar);

  const onBoardClick = async (ev) => {
    if (ev.button !== 0) return;
    if (ev.target?.closest?.(`#${PLACE_BAR_ID}, .application, .app, #sidebar, #ui-left, #ui-right`)) return;
    ev.preventDefault();
    ev.stopPropagation();
    const { x, y } = clientToWorldCoords(ev.clientX, ev.clientY);
    cancelPinPlacement();
    await addSceneCogPin(journalId, { x, y });
  };
  const onKey = (ev) => {
    if (ev.key === "Escape") { ev.preventDefault(); cancelPinPlacement(); }
  };

  bar.querySelector('[data-cpb="center"]')?.addEventListener("click", async () => {
    cancelPinPlacement();
    await addSceneCogPin(journalId);
  });
  bar.querySelector('[data-cpb="cancel"]')?.addEventListener("click", () => cancelPinPlacement());

  const board = document.getElementById("board") || document.body;
  board.addEventListener("pointerdown", onBoardClick, true);
  window.addEventListener("keydown", onKey, true);

  _placing = {
    journalId,
    cleanup: () => {
      board.removeEventListener("pointerdown", onBoardClick, true);
      window.removeEventListener("keydown", onKey, true);
    }
  };
}

function closePinContextMenu() {
  if (_pinCtxCleanup) { _pinCtxCleanup(); _pinCtxCleanup = null; }
}

async function showPinContextMenu(ev, pin) {
  if (!game.user?.isGM) return;
  ev.preventDefault();
  ev.stopPropagation();
  closePinContextMenu();

  const menu = document.createElement("div");
  menu.className = "wh-cog-pinctx";
  menu.setAttribute("role", "menu");
  const CogCast = await getCast();
  const isCast = CogCast.isCasting(pin.journalId);
  const items = [
    { icon: "fa-terminal", label: "Открыть консоль", fn: () => openCog(pin.journalId, false) },
    { icon: "fa-pen", label: "Редактировать когитатор", fn: () => openCog(pin.journalId, true) },
    { icon: pin.hidden ? "fa-eye" : "fa-eye-slash", label: pin.hidden ? "Показать кнопку игрокам" : "Скрыть кнопку от игроков", fn: () => updateSceneCogPin(pin.id, { hidden: !pin.hidden }) },
    { icon: pin.locked ? "fa-unlock" : "fa-lock", label: pin.locked ? "Снять блокировку терминала" : "Запереть (требует взлом/пароль)", fn: () => updateSceneCogPin(pin.id, { locked: !pin.locked }) },
    { icon: "fa-tag", label: "Переименовать кнопку…", fn: async () => {
      const next = await foundry.applications.api.DialogV2.prompt({
        classes: ["warhammer-dbc"],
        window: { title: "Подпись кнопки на сцене" },
        content: `<div class="cog-dlg"><label>Подпись кнопки<input name="lbl" value="${esc(pin.label)}" autofocus/></label></div>`,
        ok: { label: "Сохранить", callback: (_e, btn) => (btn.form?.querySelector("[name=lbl]")?.value || "").trim() },
        rejectClose: false
      });
      if (next) await updateSceneCogPin(pin.id, { label: next });
    } },
    { icon: "fa-tower-broadcast", label: isCast ? "Остановить трансляцию" : "Вывести всем на экран", fn: async () => {
      if (isCast) CogCast.stop();
      else {
        const app = await openCog(pin.journalId, false);
        await app._lastRenderPromise;
        await CogCast.start(app);
        await app.render(false);
      }
      refreshCogManager();
    } },
    { icon: "fa-trash", label: "Убрать кнопку со сцены", danger: true, fn: () => removeSceneCogPin(pin.id) }
  ];

  for (const it of items) {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("role", "menuitem");
    b.className = "wh-cog-pinctx-item" + (it.danger ? " danger" : "");
    b.innerHTML = `<i class="fa-solid ${it.icon}" aria-hidden="true"></i><span>${esc(it.label)}</span>`;
    b.addEventListener("click", () => { closePinContextMenu(); it.fn(); });
    menu.appendChild(b);
  }

  menu.style.left = `${ev.clientX}px`;
  menu.style.top = `${ev.clientY}px`;
  document.body.appendChild(menu);
  const r = menu.getBoundingClientRect();
  if (r.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - r.width - 8)}px`;
  if (r.bottom > window.innerHeight - 8) menu.style.top = `${Math.max(8, window.innerHeight - r.height - 8)}px`;

  const onOut = (e2) => { if (!menu.contains(e2.target)) closePinContextMenu(); };
  const onEsc = (e2) => { if (e2.key === "Escape") closePinContextMenu(); };
  let attachTimer = setTimeout(() => {
    attachTimer = null;
    document.addEventListener("pointerdown", onOut, true);
    window.addEventListener("keydown", onEsc, true);
  }, 0);
  _pinCtxCleanup = () => {
    if (attachTimer !== null) { clearTimeout(attachTimer); attachTimer = null; }
    menu.remove();
    document.removeEventListener("pointerdown", onOut, true);
    window.removeEventListener("keydown", onEsc, true);
  };
}

function ensureOverlay() {
  let root = document.getElementById(OVERLAY_ID);
  if (!root) {
    root = document.createElement("div");
    root.id = OVERLAY_ID;
    root.setAttribute("aria-label", "Терминалы когитаторов на сцене");
    document.body.appendChild(root);
  }
  return root;
}

/** Обновить экранные координаты уже отрисованных кнопок (60 FPS на canvasPan). */
export function repositionSceneCogPins() {
  const root = document.getElementById(OVERLAY_ID);
  if (!root || !root.childElementCount) return;
  const board = document.getElementById("board");
  const wt = canvas?.stage?.worldTransform;
  if (!board || !wt) return;
  const rect = _boardRect || (_boardRect = board.getBoundingClientRect());
  const scale = Math.max(0.84, Math.min(1.12, Math.hypot(wt.a, wt.b) * 0.98));
  for (const el of root.children) {
    const wx = Number(el.dataset.wx);
    const wy = Number(el.dataset.wy);
    const pt = projectWorldToScreen(wx, wy, wt, rect);
    if (!pt) continue;
    el.style.transform = `translate3d(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
  }
}

export function scheduleRepositionSceneCogPins() {
  if (_rafPos) return;
  _rafPos = requestAnimationFrame(() => {
    _rafPos = 0;
    repositionSceneCogPins();
  });
}

/** Полная перерисовка кнопок когитаторов на активной сцене. */
export function refreshSceneCogPins() {
  if (typeof document === "undefined") return;
  closePinContextMenu();
  const scene = canvas?.scene;
  const existing = document.getElementById(OVERLAY_ID);
  if (!scene || !canvas?.ready) {
    if (existing) existing.innerHTML = "";
    return;
  }
  const isGM = Boolean(game.user?.isGM);
  const pins = listSceneCogPins(scene).filter(pin => {
    const j = game.journal?.get(pin.journalId);
    if (!j || !isCog(j)) return false;
    if (isGM) return true;
    return !pin.hidden && j.testUserPermission(game.user, "OBSERVER");
  });

  if (!pins.length) {
    if (existing) existing.innerHTML = "";
    return;
  }

  const root = ensureOverlay();
  root.innerHTML = "";

  for (const pin of pins) {
    const j = game.journal.get(pin.journalId);
    const cog = getCog(j);
    const fg = safeCssColor(cog?.theme?.fg, "#33ff66");
    const icon = COG_PRESETS[cog?.preset]?.icon || "fa-terminal";
    const hacked = Array.isArray(cog?.hackedPages) && cog.hackedPages.length > 0;
    const isLocked = Boolean(pin.locked) && !hacked;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "wh-cog-pin"
      + (pin.hidden ? " is-hidden" : "")
      + (isLocked ? " is-locked" : "")
      + (hacked ? " is-hacked" : "");
    btn.dataset.pinId = pin.id;
    btn.dataset.journalId = pin.journalId;
    btn.dataset.wx = String(pin.x);
    btn.dataset.wy = String(pin.y);
    btn.style.setProperty("--pin-fg", fg);
    const tip = isGM
      ? `${pin.label} · ЛКМ: открыть · Перетащить: переместить · ПКМ: настройки`
      : `${pin.label} · Нажмите, чтобы подключиться к когитатору`;
    btn.title = tip;
    btn.setAttribute("aria-label", pin.label);

    btn.innerHTML = `
      <span class="wh-cog-pin-led" aria-hidden="true"></span>
      <i class="fa-solid ${esc(icon)} wh-cog-pin-ico" aria-hidden="true"></i>
      <span class="wh-cog-pin-lbl">${esc(pin.label)}</span>
      ${isLocked ? `<i class="fa-solid fa-lock wh-cog-pin-st" aria-hidden="true"></i>` : (hacked ? `<i class="fa-solid fa-unlock wh-cog-pin-st ok" aria-hidden="true"></i>` : "")}
      ${(isGM && pin.hidden) ? `<span class="wh-cog-pin-hid">СКРЫТ</span>` : ""}`;

    let dragged = false;
    if (isGM) {
      btn.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0) return;
        const startX = ev.clientX, startY = ev.clientY;
        dragged = false;
        let ended = false;
        let moveRaf = 0;
        let lastX = startX, lastY = startY;
        btn.setPointerCapture?.(ev.pointerId);

        const cleanupDrag = () => {
          if (ended) return false;
          ended = true;
          if (moveRaf) { cancelAnimationFrame(moveRaf); moveRaf = 0; }
          window.removeEventListener("pointermove", onMove, true);
          window.removeEventListener("pointerup", onUp, true);
          window.removeEventListener("pointercancel", onCancel, true);
          window.removeEventListener("blur", onCancel);
          try { btn.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }
          btn.classList.remove("is-dragging");
          return true;
        };
        const onMove = (mv) => {
          if (!dragged && Math.hypot(mv.clientX - startX, mv.clientY - startY) < 6) return;
          dragged = true;
          btn.classList.add("is-dragging");
          lastX = mv.clientX;
          lastY = mv.clientY;
          if (!moveRaf) {
            moveRaf = requestAnimationFrame(() => {
              moveRaf = 0;
              if (ended) return;
              const w = clientToWorldCoords(lastX, lastY);
              btn.dataset.wx = String(w.x);
              btn.dataset.wy = String(w.y);
              repositionSceneCogPins();
            });
          }
        };
        const onCancel = () => {
          if (!cleanupDrag()) return;
          if (dragged) {
            btn.dataset.wx = String(pin.x);
            btn.dataset.wy = String(pin.y);
            repositionSceneCogPins();
          }
        };
        const onUp = async (up) => {
          if (!cleanupDrag()) return;
          if (dragged) {
            const w = clientToWorldCoords(up.clientX, up.clientY);
            await updateSceneCogPin(pin.id, { x: w.x, y: w.y });
          }
        };
        window.addEventListener("pointermove", onMove, { capture: true, passive: true });
        window.addEventListener("pointerup", onUp, true);
        window.addEventListener("pointercancel", onCancel, true);
        window.addEventListener("blur", onCancel);
      });
      btn.addEventListener("contextmenu", (ev) => showPinContextMenu(ev, pin));
    }

    btn.addEventListener("click", async (ev) => {
      if (dragged) { dragged = false; ev.preventDefault(); return; }
      const app = await openCog(pin.journalId, false);
      if (isLocked && !isGM && app) {
        app.cmdMsg = "> ТЕРМИНАЛ ЗАБЛОКИРОВАН — ТРЕБУЕТСЯ ВЗЛОМ ИЛИ ПАРОЛЬ";
      }
    });

    root.appendChild(btn);
  }

  repositionSceneCogPins();
}

export function teardownSceneCogPins() {
  if (_rafPos) { cancelAnimationFrame(_rafPos); _rafPos = 0; }
  _boardRect = null;
  cancelPinPlacement();
  closePinContextMenu();
  const root = document.getElementById(OVERLAY_ID);
  if (root) root.innerHTML = "";
}
