// module/apps/sector/system3d/void-fx.mjs
// Тактические 3D-эффекты пустотного боя на карте звёздной системы:
// состояние, сокет-синхронизация, Hook warhammer-dbc.voidCombatFx и поповер «Пустотная тактика».

import { esc, SOCK } from "../../../helpers/html.mjs";
import { playAuspexPing, playRelayClick } from "../holo-audio.mjs";
import { isGmView } from "../state-storage.mjs";
import {
  VOID_FX_KINDS,
  LANCE_PALETTES,
  normalizeVoidFxKind,
  cleanHex,
  renderVoidFxLayers
} from "./void-fx-render.mjs";

export {
  VOID_FX_KINDS,
  LANCE_PALETTES,
  normalizeVoidFxKind,
  shipBasisFromYaw,
  computeFiringArcPolygon,
  buildShipFiringArcs,
  evalQuadraticBezier3D,
  evalCubicBezier3D,
  sampleVoidProjectile
} from "./void-fx-render.mjs";

const MAX_VOID_FX = 24;
const MAX_MANEUVER_ARROWS = 16;
const STYLE_ID = "wh-sv3d-voidfx-style";

const _activeFx = [];
const _sysState = new Map();
const _listeners = new Map();
let _socketWired = false;
let _hookWired = false;
let _liveUiCtx = null;

const vec3OrNull = p => (Array.isArray(p) && p.length >= 3 ? [Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0] : null);

function hashText(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}

/** Возвращает (или создаёт) клиентское тактическое состояние системы. */
export function getVoidFxSystemState(sysId = "") {
  const key = String(sysId || "__default__");
  let st = _sysState.get(key);
  if (!st) {
    st = { showFiringArcs: false, showManeuverArrows: true, maneuverArrows: [], drawerOpen: false, selectedKind: "lance", selectedPalette: "ruby", selectedFrom: "", selectedTo: "" };
    _sysState.set(key, st);
  }
  return st;
}

/** Обновляет клиентские тактические переключатели системы и уведомляет слушателей. */
export function setVoidFxToggles(sysId = "", patch = {}) {
  const st = getVoidFxSystemState(sysId);
  if (typeof patch.showFiringArcs === "boolean") st.showFiringArcs = patch.showFiringArcs;
  if (typeof patch.showManeuverArrows === "boolean") st.showManeuverArrows = patch.showManeuverArrows;
  if (typeof patch.drawerOpen === "boolean") st.drawerOpen = patch.drawerOpen;
  if (patch.selectedKind) st.selectedKind = normalizeVoidFxKind(patch.selectedKind);
  if (patch.selectedPalette && LANCE_PALETTES[patch.selectedPalette]) st.selectedPalette = patch.selectedPalette;
  if (typeof patch.selectedFrom === "string") st.selectedFrom = patch.selectedFrom;
  if (typeof patch.selectedTo === "string") st.selectedTo = patch.selectedTo;
  notifyVoidFxListeners({ sysId: String(sysId || ""), reason: "toggle" });
  return st;
}

/** Добавляет ручной тактический вектор манёвра на карту системы. */
export function addManeuverArrow(sysId = "", arrow = {}) {
  const st = getVoidFxSystemState(sysId);
  const entry = {
    id: String(arrow.id || `mv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`),
    fromKind: String(arrow.fromKind || "ship"), fromId: String(arrow.fromId || ""), fromPos: vec3OrNull(arrow.fromPos),
    toKind: String(arrow.toKind || "body"), toId: String(arrow.toId || ""), toPos: vec3OrNull(arrow.toPos),
    color: cleanHex(arrow.color, "#74e2ff"), label: String(arrow.label || "").slice(0, 48)
  };
  st.maneuverArrows.push(entry);
  while (st.maneuverArrows.length > MAX_MANEUVER_ARROWS) st.maneuverArrows.shift();
  st.showManeuverArrows = true;
  notifyVoidFxListeners({ sysId: String(sysId || ""), reason: "maneuver" });
  return entry;
}

/** Очищает все ручные тактические векторы манёвров в системе. */
export function clearManeuverArrows(sysId = "") {
  getVoidFxSystemState(sysId).maneuverArrows.length = 0;
  notifyVoidFxListeners({ sysId: String(sysId || ""), reason: "maneuver" });
}

/** Сигнатура постоянных тактических слоёв (для idle-детектора RAF). */
export function getVoidFxStateSig(sysId = "") {
  const st = getVoidFxSystemState(sysId);
  return `${st.showFiringArcs ? 1 : 0}:${st.showManeuverArrows ? 1 : 0}:${st.maneuverArrows.length}:${st.drawerOpen ? 1 : 0}`;
}

export function isVoidFxOverlayActive(sysId = "") {
  const st = getVoidFxSystemState(sysId);
  return Boolean(st.showFiringArcs || st.maneuverArrows.length > 0 || st.drawerOpen);
}

/** Удаляет истёкшие временные эффекты пустотного боя. */
export function clearExpiredVoidFx(nowMs = performance.now()) {
  for (let i = _activeFx.length - 1; i >= 0; i--) {
    if (!_activeFx[i] || (nowMs - _activeFx[i].t0) >= _activeFx[i].dur) _activeFx.splice(i, 1);
  }
}

/** Добавляет временный боевой эффект в локальную очередь рендера. */
export function pushVoidFx(raw, nowMs = performance.now()) {
  if (!raw || typeof raw !== "object") return null;
  clearExpiredVoidFx(nowMs);
  const id = String(raw.id || `vfx-${Math.round(nowMs)}-${Math.random().toString(36).slice(2, 7)}`);
  if (_activeFx.some(item => item.id === id)) return null;
  const kind = normalizeVoidFxKind(raw.kind || raw.weaponType);
  const spec = VOID_FX_KINDS[kind] || VOID_FX_KINDS.lance;
  const palette = LANCE_PALETTES[raw.palette] ? String(raw.palette) : "ruby";
  const defCol = kind === "lance" ? LANCE_PALETTES[palette].beam : spec.color;
  const durRaw = Number(raw.dur);
  const salvoRaw = Number(raw.salvoCount);
  const entry = {
    id, sysId: String(raw.sysId || ""), kind, palette,
    fromKind: String(raw.fromKind || "ship"), fromId: String(raw.fromId || raw.attackerId || ""), fromPos: vec3OrNull(raw.fromPos),
    toKind: String(raw.toKind || (kind === "bombardment" ? "body" : "ship")), toId: String(raw.toId || raw.targetId || raw.targetBodyId || ""), toPos: vec3OrNull(raw.toPos),
    color: cleanHex(raw.color, defCol), label: String(raw.label || "").slice(0, 64),
    salvoCount: Number.isFinite(salvoRaw) ? Math.max(1, Math.min(12, Math.round(salvoRaw))) : ({ macrobattery: 7, torpedo: 4, boarding: 6, bombardment: 5 }[kind] || 1),
    seed: Number.isFinite(Number(raw.seed)) ? Number(raw.seed) : hashText(id),
    t0: Number.isFinite(Number(nowMs)) ? Number(nowMs) : performance.now(),
    dur: Number.isFinite(durRaw) ? Math.max(800, Math.min(8000, Math.round(durRaw))) : spec.dur
  };
  _activeFx.push(entry);
  while (_activeFx.length > MAX_VOID_FX) _activeFx.shift();
  return entry;
}

/** Возвращает все активные временные эффекты для указанной системы. */
export function getActiveVoidFx(nowMs = performance.now(), sysId = "") {
  clearExpiredVoidFx(nowMs);
  return sysId ? _activeFx.filter(fx => !fx.sysId || fx.sysId === sysId) : _activeFx.slice();
}

export const hasActiveVoidFx = (nowMs = performance.now(), sysId = "") => getActiveVoidFx(nowMs, sysId).length > 0;

/** Очищает все временные боевые VFX (в указанной системе или глобально). */
export function clearAllVoidFx(sysId = "") {
  if (!sysId) { _activeFx.length = 0; return; }
  for (let i = _activeFx.length - 1; i >= 0; i--) if (_activeFx[i].sysId === sysId) _activeFx.splice(i, 1);
}

function notifyVoidFxListeners(payload) {
  for (const cb of _listeners.values()) { try { cb(payload); } catch { /* ignore */ } }
}

/** Устанавливает сокет `system.warhammer-dbc` (type: "sysVoidFx") и Hook `warhammer-dbc.voidCombatFx`. */
const _vfxRateBySender = new Map();
const _allowVoidFxSender = (senderId) => {
  const now = Date.now();
  const key = String(senderId || "_anon");
  const list = (_vfxRateBySender.get(key) || []).filter(t => now - t < 1500);
  if (list.length >= 6) return false;
  list.push(now);
  _vfxRateBySender.set(key, list);
  return true;
};

export function installVoidFxRuntime() {
  if (!_socketWired && typeof globalThis.game?.socket?.on === "function") {
    _socketWired = true;
    globalThis.game.socket.on(SOCK, (data, senderId) => {
      if (!data || data.type !== "sysVoidFx") return;
      const g = globalThis.game;
      const authSenderId = typeof senderId === "string" && senderId ? senderId : (data.senderId || "");
      if (authSenderId && g?.user?.id && authSenderId === g.user.id) return;
      if (typeof g?.users?.get === "function") {
        const sender = authSenderId ? g.users.get(authSenderId) : null;
        if (!sender?.isGM) return;
      }
      if (!_allowVoidFxSender(authSenderId)) return;
      const entry = pushVoidFx(data, performance.now());
      if (entry) { playAuspexPing(); notifyVoidFxListeners({ sysId: entry.sysId, entry, reason: "socket" }); }
    });
  }
  if (!_hookWired && typeof globalThis.Hooks?.on === "function") {
    _hookWired = true;
    globalThis.Hooks.on("warhammer-dbc.voidCombatFx", payload => {
      if (!payload || typeof payload !== "object") return;
      const sysId = String(payload.sysId || _liveUiCtx?.sysId || "");
      const fxPayload = {
        ...payload,
        kind: normalizeVoidFxKind(payload.kind || payload.weaponType),
        fromId: payload.fromId || payload.attackerId || payload.attackerActor?.id || "",
        toId: payload.toId || payload.targetId || payload.targetBodyId || payload.targetActor?.id || "",
        toKind: payload.toKind || (payload.targetBodyId ? "body" : (payload.targetActor?.type === "ship" ? "ship" : "body"))
      };
      if (payload.localOnly) {
        const entry = pushVoidFx({ ...fxPayload, sysId }, performance.now());
        if (entry) notifyVoidFxListeners({ sysId: entry.sysId, entry, reason: "hook" });
      } else {
        emitSystemVoidFx(sysId, fxPayload);
      }
    });
  }
  return _socketWired || _hookWired;
}

/** Подписывает именованный обработчик на изменения/запуск void-fx (null — отписка). */
export function setVoidFxListener(key, cb) {
  const k = String(key || "default");
  if (typeof cb === "function") { _listeners.set(k, cb); installVoidFxRuntime(); }
  else _listeners.delete(k);
}

/** Запускает эффект пустотного боя локально и транслирует всем клиентам через сокет Foundry. */
export function emitSystemVoidFx(sysId, fxPayload = {}) {
  const kind = normalizeVoidFxKind(fxPayload.kind || fxPayload.weaponType);
  const spec = VOID_FX_KINDS[kind] || VOID_FX_KINDS.lance;
  const palette = LANCE_PALETTES[fxPayload.palette] ? String(fxPayload.palette) : "ruby";
  const id = String(fxPayload.id || `vfx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`);
  const payload = {
    type: "sysVoidFx", id, senderId: globalThis.game?.user?.id || "", sysId: String(sysId || ""),
    kind, palette,
    fromKind: String(fxPayload.fromKind || "ship"), fromId: String(fxPayload.fromId || fxPayload.attackerId || ""), fromPos: vec3OrNull(fxPayload.fromPos),
    toKind: String(fxPayload.toKind || (kind === "bombardment" ? "body" : "ship")), toId: String(fxPayload.toId || fxPayload.targetId || fxPayload.targetBodyId || ""), toPos: vec3OrNull(fxPayload.toPos),
    color: cleanHex(fxPayload.color, kind === "lance" ? LANCE_PALETTES[palette].beam : spec.color),
    label: String(fxPayload.label || "").slice(0, 64),
    salvoCount: Number.isFinite(Number(fxPayload.salvoCount)) ? Number(fxPayload.salvoCount) : undefined,
    dur: Number.isFinite(Number(fxPayload.dur)) ? Number(fxPayload.dur) : spec.dur,
    seed: Number.isFinite(Number(fxPayload.seed)) ? Number(fxPayload.seed) : hashText(id)
  };
  const entry = pushVoidFx(payload, performance.now());
  if (entry) { playAuspexPing(); notifyVoidFxListeners({ sysId: entry.sysId, entry, reason: "emit" }); }
  try { globalThis.game?.socket?.emit?.(SOCK, payload); } catch { /* ignore */ }
  return entry;
}

/** Основной 2D-проецированный рендерер пустотной тактики и боевых VFX поверх 3D-оррерия. */
export function renderVoidFxOverlay2D(S3D, ctx, { now, lay, bodies3D = [], ships3D = [], vis } = {}) {
  if (!S3D || !ctx || !S3D.cam) return;
  const sysId = S3D.actorId || lay?.actorId || "";
  const st = getVoidFxSystemState(sysId);
  const activeFx = getActiveVoidFx(now, sysId);
  renderVoidFxLayers(S3D, ctx, { now, st, activeFx, bodies3D, ships3D, vis });
}

// ── Компактный поповер «Пустотная тактика» внутри .sv3d-stage ──────────────

function ensureVoidFxStyles() {
  if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
  const st = document.createElement("style");
  st.id = STYLE_ID;
  st.textContent = [
    "#wh-sector .sv3d-vfx-pop{position:absolute;left:12px;bottom:48px;z-index:16;width:296px;max-height:calc(100% - 76px);overflow-y:auto;display:none;flex-direction:column;gap:8px;padding:10px 11px;background:rgba(8,12,20,0.96);border:1px solid rgba(212,176,104,0.68);box-shadow:0 12px 28px rgba(0,0,0,0.82),inset 0 1px 0 rgba(255,228,166,0.16);color:#ece2c6;font:500 11.5px var(--f-label,system-ui,sans-serif);pointer-events:auto}",
    "#wh-sector .sv3d-vfx-pop.on{display:flex}",
    "#wh-sector .sv3d-vfx-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:6px;border-bottom:1px solid rgba(196,162,96,0.28)}",
    "#wh-sector .sv3d-vfx-hd b{font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:#f3d48a}",
    "#wh-sector .sv3d-vfx-x{width:22px;height:22px;display:grid;place-items:center;border:1px solid rgba(196,162,96,0.34);background:rgba(20,24,34,0.9);color:#d8c494;cursor:pointer;padding:0}",
    "#wh-sector .sv3d-vfx-x:hover{border-color:#f3d48a;color:#fff}",
    "#wh-sector .sv3d-vfx-togs,#wh-sector .sv3d-vfx-kinds{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}",
    "#wh-sector .sv3d-vfx-tog,#wh-sector .sv3d-vfx-kbtn{display:flex;align-items:center;gap:5px;padding:5px 6px;border:1px solid rgba(196,162,96,0.32);background:rgba(18,24,36,0.88);color:#d4c8aa;font-size:10.5px;cursor:pointer}",
    "#wh-sector .sv3d-vfx-tog{justify-content:center;text-transform:uppercase;letter-spacing:.03em}",
    "#wh-sector .sv3d-vfx-tog.on,#wh-sector .sv3d-vfx-kbtn.on{border-color:#f3d48a;background:rgba(196,154,68,0.24);color:#fff6dc}",
    "#wh-sector .sv3d-vfx-fld{display:flex;flex-direction:column;gap:3px;font-size:10.5px;color:#b8ad94}",
    "#wh-sector .sv3d-vfx-fld select{width:100%;height:26px;padding:2px 6px;background:rgba(12,16,26,0.95);border:1px solid rgba(196,162,96,0.38);color:#f2e6c8;font-size:11px}",
    "#wh-sector .sv3d-vfx-pals,#wh-sector .sv3d-vfx-acts{display:flex;align-items:center;gap:5px;flex-wrap:wrap}",
    "#wh-sector .sv3d-vfx-pal{flex:1;padding:3px 5px;border:1px solid rgba(196,162,96,0.28);background:rgba(14,18,28,0.9);color:#dcd0b8;font-size:10px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:4px}",
    "#wh-sector .sv3d-vfx-pal i{width:8px;height:8px;border-radius:50%;display:inline-block}",
    "#wh-sector .sv3d-vfx-pal.on{border-color:#fff2cc;color:#fff}",
    "#wh-sector .sv3d-vfx-fire{flex:1;padding:6px 8px;border:1px solid #e6b858;background:linear-gradient(180deg,rgba(164,56,42,0.92),rgba(104,26,22,0.96));color:#fff7e2;font-weight:700;font-size:11px;letter-spacing:.06em;text-transform:uppercase;cursor:pointer}",
    "#wh-sector .sv3d-vfx-fire:hover{border-color:#fff0bd;background:linear-gradient(180deg,rgba(196,68,52,0.96),rgba(128,32,26,0.98))}",
    "#wh-sector .sv3d-vfx-sub{padding:5px 7px;border:1px solid rgba(116,216,248,0.42);background:rgba(16,32,46,0.9);color:#bfefff;font-size:10.5px;cursor:pointer}",
    "#wh-sector .sv3d-vfx-sub:hover{border-color:#96e8ff;color:#fff}",
    "#wh-sector .sv3d-vfx-note{font-size:10.5px;color:#a89e86;font-style:italic;line-height:1.35}"
  ].join("\n");
  document.head?.appendChild?.(st);
}

/** Чистая генерация HTML поповера «Пустотная тактика» (полностью экранировано через `esc()`). */
export function buildVoidFxPopoverHtml({ isGM = false, state = {}, ships = [], bodies = [] } = {}) {
  const opts = [
    ...ships.map(s => ({ val: `ship:${s.id}`, label: `🚀 ${s.name || "Корабль"}` })),
    ...bodies.map(b => ({ val: `body:${b.id}`, label: `◉ ${b.name || "Объект"}` }))
  ];
  const defFrom = state.selectedFrom && opts.some(o => o.val === state.selectedFrom) ? state.selectedFrom : (opts[0]?.val || "");
  const defTo = state.selectedTo && opts.some(o => o.val === state.selectedTo) ? state.selectedTo : (opts.find(o => o.val !== defFrom)?.val || opts[0]?.val || "");
  const selKind = normalizeVoidFxKind(state.selectedKind || "lance");
  const selPal = LANCE_PALETTES[state.selectedPalette] ? state.selectedPalette : "ruby";
  const renderOpts = (list, sel) => list.length
    ? list.map(o => `<option value="${esc(o.val)}" ${o.val === sel ? "selected" : ""}>${esc(o.label)}</option>`).join("")
    : `<option value="">Нет целей в системе</option>`;

  const gmControls = isGM ? `
    <label class="sv3d-vfx-fld">Атакующий / источник<select data-vfx-sel="from">${renderOpts(opts, defFrom)}</select></label>
    <label class="sv3d-vfx-fld">Цель (корабль или планета)<select data-vfx-sel="to">${renderOpts(opts, defTo)}</select></label>
    <div class="sv3d-vfx-kinds">${Object.values(VOID_FX_KINDS).map(k => `<button type="button" class="sv3d-vfx-kbtn ${k.key === selKind ? "on" : ""}" data-vfx-kind="${esc(k.key)}"><i class="fa-solid ${esc(k.icon)}"></i><span>${esc(k.short)}</span></button>`).join("")}</div>
    ${selKind === "lance" ? `<div class="sv3d-vfx-pals">${Object.entries(LANCE_PALETTES).map(([pk, pv]) => `<button type="button" class="sv3d-vfx-pal ${pk === selPal ? "on" : ""}" data-vfx-pal="${esc(pk)}"><i style="background:${esc(pv.beam)}"></i>${esc(pv.label)}</button>`).join("")}</div>` : ""}
    <div class="sv3d-vfx-acts">
      <button type="button" class="sv3d-vfx-fire" data-vfx-btn="fire"><i class="fa-solid fa-crosshairs"></i> Огонь!</button>
      <button type="button" class="sv3d-vfx-sub" data-vfx-btn="arrow" title="Добавить тактический вектор манёвра"><i class="fa-solid fa-arrow-trend-up"></i> Вектор</button>
      ${(state.maneuverArrows?.length || 0) > 0 ? `<button type="button" class="sv3d-vfx-sub" data-vfx-btn="clear-arrows" title="Убрать все векторы"><i class="fa-solid fa-eraser"></i></button>` : ""}
    </div>` : `<div class="sv3d-vfx-note">Отображение секторов огня и векторов доступно всем; запуск боевых залпов и бомбардировок выполняет Мастер.</div>`;

  return `<div class="sv3d-vfx-hd"><b><i class="fa-solid fa-crosshairs"></i> Пустотная тактика</b><button type="button" class="sv3d-vfx-x" data-vfx-btn="close" title="Закрыть"><i class="fa-solid fa-xmark"></i></button></div>
    <div class="sv3d-vfx-togs">
      <button type="button" class="sv3d-vfx-tog ${state.showFiringArcs ? "on" : ""}" data-vfx-btn="toggle-arcs"><i class="fa-solid fa-bullseye"></i><span>Секторы огня</span></button>
      <button type="button" class="sv3d-vfx-tog ${state.showManeuverArrows ? "on" : ""}" data-vfx-btn="toggle-arrows"><i class="fa-solid fa-route"></i><span>Манёвры</span></button>
    </div>${gmControls}`;
}

function parseTargetPair(raw) {
  const s = String(raw || ""), idx = s.indexOf(":");
  return idx < 0 ? { kind: "", id: "" } : { kind: s.slice(0, idx), id: s.slice(idx + 1) };
}

/** Обновляет живой контекст UI-поповера для активной 3D-сцены системы. */
export function syncVoidFxUiContext(ctx) {
  _liveUiCtx = ctx || null;
  if (!ctx?.stageEl) return;
  const sysId = ctx.sysId || "";
  const btn = ctx.stageEl.querySelector('[data-act="sv3d-void-fx"]');
  if (btn) btn.classList.toggle("on", isVoidFxOverlayActive(sysId));
  const pop = ctx.stageEl.querySelector(".sv3d-vfx-pop");
  if (pop && getVoidFxSystemState(sysId).drawerOpen) renderVoidFxPopoverElement(pop, ctx);
}

function renderVoidFxPopoverElement(pop, ctx) {
  const sysId = ctx?.sysId || "";
  const ships = (ctx?.getShips?.() || []).map(s => ({ id: s.id, name: s.name }));
  const bodies = (ctx?.getBodies?.() || []).map(b => ({ id: b.id, name: b.name }));
  const html = buildVoidFxPopoverHtml({
    isGM: isGmView(),
    state: getVoidFxSystemState(sysId),
    ships,
    bodies
  });
  pop.innerHTML = html;
}

function ensureVoidFxPopover(stageEl) {
  ensureVoidFxStyles();
  let pop = stageEl.querySelector(".sv3d-vfx-pop");
  if (pop) return pop;
  pop = document.createElement("div");
  pop.className = "sv3d-vfx-pop";
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "Пустотная тактика");
  for (const evName of ["pointerdown", "pointermove", "pointerup", "wheel", "dblclick", "contextmenu"]) {
    pop.addEventListener(evName, ev => ev.stopPropagation());
  }
  pop.addEventListener("change", ev => {
    ev.stopPropagation();
    const sel = ev.target?.closest?.("[data-vfx-sel]");
    if (sel && _liveUiCtx) setVoidFxToggles(_liveUiCtx.sysId, sel.dataset.vfxSel === "from" ? { selectedFrom: sel.value } : { selectedTo: sel.value });
  });
  pop.addEventListener("click", ev => {
    ev.stopPropagation();
    const ctx = _liveUiCtx;
    if (!ctx) return;
    const sysId = ctx.sysId || "", st = getVoidFxSystemState(sysId);
    const kBtn = ev.target?.closest?.("[data-vfx-kind]");
    if (kBtn) { playRelayClick(); setVoidFxToggles(sysId, { selectedKind: kBtn.dataset.vfxKind }); renderVoidFxPopoverElement(pop, ctx); return; }
    const pBtn = ev.target?.closest?.("[data-vfx-pal]");
    if (pBtn) { playRelayClick(); setVoidFxToggles(sysId, { selectedPalette: pBtn.dataset.vfxPal }); renderVoidFxPopoverElement(pop, ctx); return; }
    const act = ev.target?.closest?.("[data-vfx-btn]")?.dataset?.vfxBtn;
    if (!act) return;
    if (act === "close") { setVoidFxToggles(sysId, { drawerOpen: false }); pop.classList.remove("on"); syncVoidFxUiContext(ctx); return; }
    if (act === "toggle-arcs") { playRelayClick(); setVoidFxToggles(sysId, { showFiringArcs: !st.showFiringArcs }); syncVoidFxUiContext(ctx); return; }
    if (act === "toggle-arrows") { playRelayClick(); setVoidFxToggles(sysId, { showManeuverArrows: !st.showManeuverArrows }); syncVoidFxUiContext(ctx); return; }
    if (act === "clear-arrows") { playRelayClick(); clearManeuverArrows(sysId); syncVoidFxUiContext(ctx); return; }
    if (!globalThis.game?.user?.isGM) return;
    const fromVal = pop.querySelector('[data-vfx-sel="from"]')?.value || st.selectedFrom;
    const toVal = pop.querySelector('[data-vfx-sel="to"]')?.value || st.selectedTo;
    const src = parseTargetPair(fromVal), dst = parseTargetPair(toVal);
    if (!src.id || !dst.id) { globalThis.ui?.notifications?.warn?.("Выберите источник и цель в системе."); return; }
    setVoidFxToggles(sysId, { selectedFrom: fromVal, selectedTo: toVal });
    if (act === "arrow") {
      playRelayClick();
      addManeuverArrow(sysId, { fromKind: src.kind, fromId: src.id, toKind: dst.kind, toId: dst.id, label: "Манёвр" });
      syncVoidFxUiContext(ctx);
    } else if (act === "fire") {
      emitSystemVoidFx(sysId, { kind: normalizeVoidFxKind(st.selectedKind), palette: st.selectedPalette, fromKind: src.kind, fromId: src.id, toKind: dst.kind, toId: dst.id });
    }
  });
  stageEl.appendChild(pop);
  return pop;
}

/** Переключает видимость поповера «Пустотная тактика» в активной 3D-сцене системы. */
export function toggleVoidFxPopover(stageEl = null) {
  const ctx = _liveUiCtx, stage = stageEl || ctx?.stageEl;
  if (!stage) return false;
  const sysId = ctx?.sysId || "";
  const nextOpen = !getVoidFxSystemState(sysId).drawerOpen;
  setVoidFxToggles(sysId, { drawerOpen: nextOpen });
  const pop = ensureVoidFxPopover(stage);
  if (nextOpen) { renderVoidFxPopoverElement(pop, ctx); pop.classList.add("on"); }
  else pop.classList.remove("on");
  playRelayClick();
  if (ctx) syncVoidFxUiContext(ctx);
  return nextOpen;
}

/** Закрывает и очищает DOM поповера при размонтировании 3D-сцены. */
export function disposeVoidFxPopover(stageEl = null) {
  if (_liveUiCtx?.sysId) getVoidFxSystemState(_liveUiCtx.sysId).drawerOpen = false;
  (stageEl || _liveUiCtx?.stageEl)?.querySelector?.(".sv3d-vfx-pop")?.remove?.();
  _liveUiCtx = null;
}
