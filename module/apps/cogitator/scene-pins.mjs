// module/apps/cogitator/scene-pins.mjs
// Интерактивные кнопки-ссылки на когитаторы прямо на сцене Foundry (перетаскивание ГМом,
// задаваемый мастером фиксированный размер без сползания масштаба, высокая видимость,
// ПКМ-меню ГМа и 60 FPS синхронизация с панорамированием).

import { esc } from "../../helpers/html.mjs";
import { ensureStyle } from "../../helpers/lazy-css.mjs";
import { NS, getCog, isCog, rid, refreshCogManager } from "./model.mjs";
import { safeCssColor } from "./render-text.mjs";

const openCog = (...a) => import("./console.mjs").then(m => m.openCogitator(...a));
const getCast = () => import("./cast.mjs").then(m => m.CogCast);

export const SCENE_PINS_FLAG = "cogPins";
export const DEFAULT_PIN_SIZE = 84;
export const MIN_PIN_SIZE = 36;
export const MAX_PIN_SIZE = 240;
export const PIN_SIZE_PRESETS = Object.freeze([
  { key: "sm", label: "S", size: 56 },
  { key: "md", label: "M", size: 84 },
  { key: "lg", label: "L", size: 128 },
  { key: "xl", label: "XL", size: 180 }
]);

const OVERLAY_ID = "wh-cog-scene-pins";
const PLACE_BAR_ID = "wh-cog-place-bar";
const LAST_SIZE_KEY = "wh-cog-pin-size";
const PIN_MONITOR_ART = globalThis.foundry?.utils?.getRoute?.("systems/warhammer-dbc/assets/rogue-trader/ui/rt-cogitator-pin.webp")
  ?? "/systems/warhammer-dbc/assets/rogue-trader/ui/rt-cogitator-pin.webp";

let _placing = null; // { journalId, cleanup }
let _pinCtxCleanup = null;
let _cancelPinDrag = null;
let _rafPos = 0;
let _boardRect = null;

if (typeof window !== "undefined") {
  window.addEventListener("resize", () => { _boardRect = null; }, { passive: true });
}

/** Безопасное ограничение размера кнопки когитатора на сцене (Node-safe). */
export function clampPinSize(v, fallback = DEFAULT_PIN_SIZE) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(MIN_PIN_SIZE, Math.min(MAX_PIN_SIZE, Math.round(n)));
}

function getLastPinSize() {
  try {
    const saved = localStorage.getItem(LAST_SIZE_KEY);
    if (saved) return clampPinSize(saved);
  } catch { /* ignore */ }
  return DEFAULT_PIN_SIZE;
}

function rememberPinSize(size) {
  try { localStorage.setItem(LAST_SIZE_KEY, String(clampPinSize(size))); } catch { /* ignore */ }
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
export async function addSceneCogPin(journalId, {
  scene = canvas?.scene, x, y, label = "", hidden = false, locked = false,
  size = getLastPinSize(), showLabel = true, screenFixed = false
} = {}) {
  if (!game.user?.isGM) return null;
  if (!scene) {
    ui.notifications?.warn("Сначала откройте сцену, чтобы разместить на ней кнопку когитатора.");
    return null;
  }
  const j = game.journal?.get(journalId);
  const cog = j ? getCog(j) : null;
  if (!j || !cog) return null;

  const finalSize = clampPinSize(size);
  rememberPinSize(finalSize);
  const pos = (Number.isFinite(x) && Number.isFinite(y)) ? { x: Math.round(x), y: Math.round(y) } : getViewportCenterWorld();
  const existing = listSceneCogPins(scene);
  const pin = {
    id: rid(),
    journalId: j.id,
    label: (label || cog.title || j.name || "КОГИТАТОР").replace(/^Когитатор:\s*/i, "").trim(),
    x: pos.x,
    y: pos.y,
    size: finalSize,
    showLabel: showLabel !== false,
    screenFixed: Boolean(screenFixed),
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
  ui.notifications?.info(`Кнопка «${pin.label}» (${finalSize} px) размещена на сцене «${scene.name}».`);
  return pin;
}

/** Обновить параметры кнопки на сцене (позиция, размер, подпись, скрытость, блокировка). */
export async function updateSceneCogPin(pinId, patch, scene = canvas?.scene) {
  if (!game.user?.isGM || !scene) return false;
  const cleanPatch = { ...patch };
  if ("size" in cleanPatch) {
    cleanPatch.size = clampPinSize(cleanPatch.size);
    rememberPinSize(cleanPatch.size);
  }
  const pins = listSceneCogPins(scene);
  const next = pins.map(p => p.id === pinId ? { ...p, ...cleanPatch } : p);
  await _writePins(scene, next);
  refreshSceneCogPins();
  refreshCogManager();
  return true;
}

/** Диалог настройки размера и отображения кнопки когитатора на сцене (ГМ). */
export async function promptPinSize(pin, scene = canvas?.scene) {
  if (!game.user?.isGM || !pin) return false;
  const curSize = clampPinSize(pin.size);
  const showLabel = pin.showLabel !== false;
  const screenFixed = Boolean(pin.screenFixed);
  const presetsHtml = PIN_SIZE_PRESETS.map(p =>
    `<button type="button" class="wh-cp-preset ${curSize === p.size ? "on" : ""}" data-preset-sz="${p.size}">${p.label} · ${p.size}</button>`
  ).join("");

  const res = await foundry.applications.api.DialogV2.prompt({
    classes: ["warhammer-dbc"],
    window: { title: `Размер кнопки — ${pin.label || "Когитатор"}` },
    content: `<div class="cog-dlg">
      <label>Размер иконки на сцене: <b class="wh-cp-out">${curSize} px</b>
        <input type="range" name="size" min="${MIN_PIN_SIZE}" max="${MAX_PIN_SIZE}" step="2" value="${curSize}"/>
      </label>
      <div class="wh-cp-presets">${presetsHtml}</div>
      <label style="flex-direction:row;align-items:center;gap:6px;margin-top:8px;">
        <input type="checkbox" name="showLabel" ${showLabel ? "checked" : ""}/>
        <span>Всегда показывать подпись под кнопкой</span>
      </label>
      <label style="flex-direction:row;align-items:center;gap:6px;">
        <input type="checkbox" name="screenFixed" ${screenFixed ? "checked" : ""}/>
        <span>Фиксировать размер в пикселях экрана (иначе жёстко привязан к карте, как токен)</span>
      </label>
    </div>`,
    render: (_ev, dlg) => {
      const root = dlg?.element;
      const rng = root?.querySelector?.('[name="size"]');
      const out = root?.querySelector?.(".wh-cp-out");
      const liveBtn = document.querySelector(`#${OVERLAY_ID} .wh-cog-pin[data-pin-id="${CSS.escape(pin.id)}"]`);
      const applyPreview = (val) => {
        const sz = clampPinSize(val);
        if (rng) rng.value = String(sz);
        if (out) out.textContent = `${sz} px`;
        root?.querySelectorAll?.("[data-preset-sz]").forEach(b => b.classList.toggle("on", Number(b.dataset.presetSz) === sz));
        if (liveBtn) liveBtn.style.setProperty("--pin-size", `${sz}px`);
      };
      rng?.addEventListener("input", () => applyPreview(rng.value));
      root?.querySelectorAll?.("[data-preset-sz]").forEach(b => b.addEventListener("click", () => applyPreview(b.dataset.presetSz)));
    },
    ok: {
      label: "Применить",
      callback: (_e, btn) => ({
        size: clampPinSize(btn.form?.elements?.size?.value, curSize),
        showLabel: Boolean(btn.form?.elements?.showLabel?.checked),
        screenFixed: Boolean(btn.form?.elements?.screenFixed?.checked)
      })
    },
    rejectClose: false
  });
  if (!res) {
    // Если отменили — откатываем live-превью к сохранённому размеру
    refreshSceneCogPins();
    return false;
  }
  return updateSceneCogPin(pin.id, res, scene);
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

/** Режим размещения: ГМ выбирает размер и кликает в любое место сцены — там появляется кнопка когитатора. */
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
  let chosenSize = getLastPinSize();

  const bar = document.createElement("div");
  bar.id = PLACE_BAR_ID;
  bar.setAttribute("role", "status");
  const sizeBtns = PIN_SIZE_PRESETS.map(p =>
    `<button type="button" class="wh-cpb-sz ${chosenSize === p.size ? "on" : ""}" data-cpb-sz="${p.size}" title="${p.size} px">${p.label}</button>`
  ).join("");
  bar.innerHTML = `
    <span class="wh-cpb-ico"><i class="fa-solid fa-map-pin"></i></span>
    <span class="wh-cpb-txt">Кликните по сцене: <b>${esc(cog.title || j.name)}</b></span>
    <span class="wh-cpb-sizes" role="group" aria-label="Размер кнопки">
      <span class="wh-cpb-szlbl">Размер:</span>
      ${sizeBtns}
      <em class="wh-cpb-px">${chosenSize}px</em>
    </span>
    <button type="button" class="wh-cpb-btn" data-cpb="center"><i class="fa-solid fa-crosshairs"></i> По центру</button>
    <button type="button" class="wh-cpb-btn cancel" data-cpb="cancel"><i class="fa-solid fa-xmark"></i> Отмена</button>`;
  document.body.appendChild(bar);

  bar.querySelectorAll("[data-cpb-sz]").forEach(btn => btn.addEventListener("click", () => {
    chosenSize = clampPinSize(btn.dataset.cpbSz);
    rememberPinSize(chosenSize);
    bar.querySelectorAll("[data-cpb-sz]").forEach(b => b.classList.toggle("on", Number(b.dataset.cpbSz) === chosenSize));
    const px = bar.querySelector(".wh-cpb-px");
    if (px) px.textContent = `${chosenSize}px`;
  }));

  const onBoardClick = async (ev) => {
    if (ev.button !== 0) return;
    if (ev.target?.closest?.(`#${PLACE_BAR_ID}, .application, .app, #sidebar, #ui-left, #ui-right`)) return;
    ev.preventDefault();
    ev.stopPropagation();
    const { x, y } = clientToWorldCoords(ev.clientX, ev.clientY);
    const size = chosenSize;
    cancelPinPlacement();
    await addSceneCogPin(journalId, { x, y, size });
  };
  const onKey = (ev) => {
    if (ev.key === "Escape") { ev.preventDefault(); cancelPinPlacement(); }
  };

  bar.querySelector('[data-cpb="center"]')?.addEventListener("click", async () => {
    const size = chosenSize;
    cancelPinPlacement();
    await addSceneCogPin(journalId, { size });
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

async function showPinContextMenu(ev, pin, pinEl) {
  if (!game.user?.isGM) return;
  ev.preventDefault();
  ev.stopPropagation();
  closePinContextMenu();

  const curSize = clampPinSize(pin.size);
  const showLabel = pin.showLabel !== false;
  const screenFixed = Boolean(pin.screenFixed);

  const menu = document.createElement("div");
  menu.className = "wh-cog-pinctx";
  menu.setAttribute("role", "menu");

  // Верхняя панель мгновенного изменения размера прямо на сцене
  const sizeBox = document.createElement("div");
  sizeBox.className = "wh-cog-pinctx-size";
  sizeBox.innerHTML = `
    <div class="wh-cog-pinctx-szh">
      <span><i class="fa-solid fa-up-right-and-down-left-from-center"></i> Размер кнопки</span>
      <b class="wh-cog-pinctx-px">${curSize} px</b>
    </div>
    <input type="range" class="wh-cog-pinctx-range" min="${MIN_PIN_SIZE}" max="${MAX_PIN_SIZE}" step="2" value="${curSize}"/>
    <div class="wh-cog-pinctx-presets">
      ${PIN_SIZE_PRESETS.map(p => `<button type="button" class="wh-cog-pinctx-szbtn ${curSize === p.size ? "on" : ""}" data-sz="${p.size}">${p.label} ${p.size}</button>`).join("")}
    </div>`;
  menu.appendChild(sizeBox);

  const range = sizeBox.querySelector(".wh-cog-pinctx-range");
  const pxOut = sizeBox.querySelector(".wh-cog-pinctx-px");
  const syncLiveSize = (sz) => {
    const clean = clampPinSize(sz);
    if (range) range.value = String(clean);
    if (pxOut) pxOut.textContent = `${clean} px`;
    sizeBox.querySelectorAll("[data-sz]").forEach(b => b.classList.toggle("on", Number(b.dataset.sz) === clean));
    if (pinEl?.isConnected) pinEl.style.setProperty("--pin-size", `${clean}px`);
  };
  range?.addEventListener("input", () => syncLiveSize(range.value));
  range?.addEventListener("change", () => { updateSceneCogPin(pin.id, { size: clampPinSize(range.value) }); });
  sizeBox.querySelectorAll("[data-sz]").forEach(b => b.addEventListener("click", () => {
    const sz = clampPinSize(b.dataset.sz);
    syncLiveSize(sz);
    updateSceneCogPin(pin.id, { size: sz });
  }));

  const CogCast = await getCast();
  const isCast = CogCast.isCasting(pin.journalId);
  const items = [
    { icon: "fa-terminal", label: "Открыть консоль", fn: () => openCog(pin.journalId, false) },
    { icon: "fa-pen", label: "Редактировать когитатор", fn: () => openCog(pin.journalId, true) },
    { icon: showLabel ? "fa-font" : "fa-comment-dots", label: showLabel ? "Скрыть подпись под кнопкой" : "Показать подпись под кнопкой", fn: () => updateSceneCogPin(pin.id, { showLabel: !showLabel }) },
    { icon: screenFixed ? "fa-anchor" : "fa-up-right-and-down-left-from-center", label: screenFixed ? "Привязка: к экрану → к карте (как токен)" : "Привязка: к карте (как токен) → к экрану", fn: () => updateSceneCogPin(pin.id, { screenFixed: !screenFixed }) },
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

/**
 * Обновить экранные координаты уже отрисованных кнопок (60 FPS на canvasPan).
 * По умолчанию кнопка жёстко привязана к мировым координатам и масштабу сцены (1:1 как токен,
 * поэтому при скролле не «раздувается» и не «усыхает» относительно объектов на карте).
 */
export function repositionSceneCogPins() {
  const root = document.getElementById(OVERLAY_ID);
  if (!root || !root.childElementCount) return;
  const board = document.getElementById("board");
  const wt = canvas?.stage?.worldTransform;
  if (!board || !wt) return;
  const rect = _boardRect || (_boardRect = board.getBoundingClientRect());
  const stageScale = Math.max(0.1, Math.min(8, Math.hypot(wt.a, wt.b) || 1));
  for (const el of root.children) {
    const wx = Number(el.dataset.wx);
    const wy = Number(el.dataset.wy);
    const pt = projectWorldToScreen(wx, wy, wt, rect);
    if (!pt) continue;
    if (el.dataset.screenFixed === "1") {
      el.style.transform = `translate3d(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    } else {
      el.style.transform = `translate3d(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${stageScale.toFixed(4)})`;
    }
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
  _cancelPinDrag?.();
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

  Promise.resolve(ensureStyle("cogitator")).then(() => scheduleRepositionSceneCogPins()).catch(() => {});
  const root = ensureOverlay();
  root.innerHTML = "";

  for (const pin of pins) {
    const j = game.journal.get(pin.journalId);
    const cog = getCog(j);
    const fg = safeCssColor(cog?.theme?.fg, "#33ff66");
    const hacked = Array.isArray(cog?.hackedPages) && cog.hackedPages.length > 0;
    const isLocked = Boolean(pin.locked) && !hacked;
    const size = clampPinSize(pin.size);
    const showLabel = pin.showLabel !== false;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "wh-cog-pin"
      + (pin.hidden ? " is-hidden" : "")
      + (isLocked ? " is-locked" : "")
      + (hacked ? " is-hacked" : "")
      + (showLabel ? " has-label" : "");
    btn.dataset.pinId = pin.id;
    btn.dataset.journalId = pin.journalId;
    btn.dataset.wx = String(pin.x);
    btn.dataset.wy = String(pin.y);
    btn.dataset.screenFixed = pin.screenFixed ? "1" : "0";
    btn.style.setProperty("--pin-fg", fg);
    btn.style.setProperty("--pin-size", `${size}px`);
    const tip = isGM
      ? `${pin.label} (${size} px) · ЛКМ: открыть · Перетащить: переместить · ПКМ: размер и настройки`
      : `${pin.label} · Нажмите, чтобы подключиться к когитатору`;
    btn.title = tip;
    btn.setAttribute("aria-label", pin.label);

    btn.innerHTML = `
      <span class="wh-cog-pin-halo" aria-hidden="true"></span>
      <span class="wh-cog-pin-plate" aria-hidden="true">
        <img class="wh-cog-pin-art" src="${esc(PIN_MONITOR_ART)}" alt="" draggable="false"/>
      </span>
      <span class="wh-cog-pin-led" aria-hidden="true"></span>
      ${isLocked ? `<span class="wh-cog-pin-st" aria-hidden="true"><i class="fa-solid fa-lock"></i></span>` : (hacked ? `<span class="wh-cog-pin-st ok" aria-hidden="true"><i class="fa-solid fa-unlock"></i></span>` : "")}
      ${(isGM && pin.hidden) ? `<span class="wh-cog-pin-hid" aria-hidden="true"><i class="fa-solid fa-eye-slash"></i></span>` : ""}
      <span class="wh-cog-pin-tip" aria-hidden="true">${esc(pin.label)}</span>`;

    let dragged = false;
    if (isGM) {
      btn.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0 || _cancelPinDrag) return;
        const startX = ev.clientX, startY = ev.clientY;
        dragged = false;
        let ended = false;
        let moveRaf = 0;
        let lastX = startX, lastY = startY;
        try { btn.setPointerCapture?.(ev.pointerId); } catch { /* window still tracks this pointer */ }

        const cleanupDrag = () => {
          if (ended) return false;
          ended = true;
          _cancelPinDrag = null;
          btn.removeEventListener("lostpointercapture", onCancel);
          if (moveRaf) { cancelAnimationFrame(moveRaf); moveRaf = 0; }
          window.removeEventListener("pointermove", onMove, true);
          window.removeEventListener("pointerup", onUp, true);
          window.removeEventListener("pointercancel", onCancel, true);
          window.removeEventListener("blur", onCancel);
          try { btn.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }
          btn.classList.remove("is-dragging");
          return true;
        };
        function onMove(mv) {
          if (mv.pointerId !== ev.pointerId) return;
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
        }
        function onCancel(event) {
          if (event?.pointerId != null && event.pointerId !== ev.pointerId) return;
          if (!cleanupDrag()) return;
          if (dragged) {
            btn.dataset.wx = String(pin.x);
            btn.dataset.wy = String(pin.y);
            repositionSceneCogPins();
          }
        }
        async function onUp(up) {
          if (up.pointerId !== ev.pointerId || !cleanupDrag()) return;
          if (dragged && canvas?.scene === scene && btn.isConnected) {
            const w = clientToWorldCoords(up.clientX, up.clientY);
            await updateSceneCogPin(pin.id, { x: w.x, y: w.y }, scene);
          }
        }
        _cancelPinDrag = onCancel;
        btn.addEventListener("lostpointercapture", onCancel);
        window.addEventListener("pointermove", onMove, { capture: true, passive: true });
        window.addEventListener("pointerup", onUp, true);
        window.addEventListener("pointercancel", onCancel, true);
        window.addEventListener("blur", onCancel);
      });
      btn.addEventListener("contextmenu", (ev) => showPinContextMenu(ev, pin, btn));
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
  _cancelPinDrag?.();
  closePinContextMenu();
  const root = document.getElementById(OVERLAY_ID);
  if (root) root.innerHTML = "";
}
