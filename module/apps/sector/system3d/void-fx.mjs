// module/apps/sector/system3d/void-fx.mjs
// Тактические 3D-эффекты пустотного боя на карте звёздной системы:
// секторы огня (90°/270°), лэнсы, макробатареи, торпеды, абордаж, орбитальная бомбардировка,
// векторы манёвров, сокет-синхронизация, Hook warhammer-dbc.voidCombatFx и поповер «Пустотная тактика».

import { esc, SOCK } from "../../../helpers/html.mjs";
import { hexToRgba } from "../holo-visual.mjs";
import { playAuspexPing, playRelayClick } from "../holo-audio.mjs";

const DEG = Math.PI / 180;
const FONT_MONO = '"IBM Plex Mono", ui-monospace, monospace';
const MAX_VOID_FX = 24;
const MAX_MANEUVER_ARROWS = 16;
const STYLE_ID = "wh-sv3d-voidfx-style";

/** Каталог поддерживаемых типов боевых VFX пустотного боя. */
export const VOID_FX_KINDS = Object.freeze({
  lance:        Object.freeze({ key: "lance",        label: "Лэнс-луч",                 short: "Лэнс",          icon: "fa-bolt",        dur: 2200, color: "#ff3b5c" }),
  macrobattery: Object.freeze({ key: "macrobattery", label: "Макробатарея",             short: "Макро",         icon: "fa-burst",       dur: 2400, color: "#ffb44c" }),
  torpedo:      Object.freeze({ key: "torpedo",      label: "Торпедный залп",           short: "Торпеды",       icon: "fa-rocket",      dur: 2800, color: "#ff6b3d" }),
  boarding:     Object.freeze({ key: "boarding",     label: "Абордаж (штурмботы)",      short: "Абордаж",       icon: "fa-jet-fighter", dur: 3200, color: "#6ce8a8" }),
  bombardment:  Object.freeze({ key: "bombardment",  label: "Орбитальная бомбардировка", short: "Бомбардировка", icon: "fa-meteor",      dur: 3000, color: "#ff5638" })
});

/** Палитры лучей лэнс-излучателей (рубин / золото / лазурь). */
export const LANCE_PALETTES = Object.freeze({
  ruby:  Object.freeze({ label: "Рубин",  beam: "#ff3858", core: "#ffe6ec", glow: "#ff2048" }),
  gold:  Object.freeze({ label: "Золото", beam: "#f4c24e", core: "#fff9dc", glow: "#ffaa24" }),
  azure: Object.freeze({ label: "Лазурь", beam: "#40d4ff", core: "#e8fbff", glow: "#1ca4ff" })
});

const _activeFx = [];
const _sysState = new Map();
const _listeners = new Map();
let _socketWired = false;
let _hookWired = false;
let _liveUiCtx = null;

// Zero-allocation scratch projection points for 60 FPS overlay
const _vA = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const _vB = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const _vC = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };

const clamp01 = v => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const cleanHex = (raw, fb = "#ff3b5c") => (/^#[0-9a-f]{6}$/i.test(String(raw || "").trim()) ? String(raw).trim().toLowerCase() : fb);
const vec3OrNull = p => (Array.isArray(p) && p.length >= 3 ? [Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0] : null);

function seededUnit(seed, salt = 1) {
  let h = ((Number(seed) || 1) * 2654435761 + salt * 374761393) >>> 0;
  h = ((h ^ (h >>> 13)) * 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function hashText(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}

/** Нормализует тип пустотного эффекта из названия/типа оружия. */
export function normalizeVoidFxKind(raw) {
  const k = String(raw || "").trim().toLowerCase();
  if (VOID_FX_KINDS[k]) return k;
  if (/lance|beam|melta|лазер|лэнс/.test(k)) return "lance";
  if (/macro|battery|nova|cannon|макро|батар|нова/.test(k)) return "macrobattery";
  if (/torp|missile|торпед/.test(k)) return "torpedo";
  if (/board|assault|craft|bomber|fighter|абордаж|штурм/.test(k)) return "boarding";
  if (/bombard|orbital|exterminatus|бомбард|орбитал/.test(k)) return "bombardment";
  return "lance";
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
export function installVoidFxRuntime() {
  if (!_socketWired && typeof globalThis.game?.socket?.on === "function") {
    _socketWired = true;
    globalThis.game.socket.on(SOCK, data => {
      if (!data || data.type !== "sysVoidFx") return;
      if (data.senderId && globalThis.game?.user?.id && data.senderId === globalThis.game.user.id) return;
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

// ── Чистая 3D-математика секторов огня и траекторий снарядов ────────────────

/** Базис корабля в мировой плоскости XZ (нос -X = (-cos,0,sin), правый борт -Z = (-sin,0,-cos)). */
export function shipBasisFromYaw(yaw = 0) {
  const y = Number.isFinite(yaw) ? yaw : 0;
  const cy = Math.cos(y), sy = Math.sin(y);
  return { fwd: [-cy, 0, sy], star: [-sy, 0, -cy], port: [sy, 0, cy] };
}

/** Генерирует 3D-полигон сектора огня на орбитальной плоскости корабля (0° = нос, +90° = ПБ, -90° = ЛБ). */
export function computeFiringArcPolygon(originWorld, yaw, startDeg, endDeg, radius, { innerRadius = 0, segments = 14 } = {}) {
  const ox = Number(originWorld?.[0]) || 0, oy = Number(originWorld?.[1]) || 0, oz = Number(originWorld?.[2]) || 0;
  const rOut = Math.max(4, Number(radius) || 80);
  const rIn = Math.max(0, Math.min(rOut - 1, Number(innerRadius) || 0));
  const segs = Math.max(3, Math.min(48, Math.round(Number(segments) || 14)));
  const { fwd, star } = shipBasisFromYaw(yaw);
  const a0 = Number(startDeg) * DEG, a1 = Number(endDeg) * DEG;
  const pts = [];
  const ptAt = (ang, rad) => {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    return [ox + (fwd[0] * ca + star[0] * sa) * rad, oy, oz + (fwd[2] * ca + star[2] * sa) * rad];
  };
  if (rIn <= 0.01) pts.push([ox, oy, oz]);
  for (let i = 0; i <= segs; i++) pts.push(ptAt(a0 + (a1 - a0) * (i / segs), rOut));
  if (rIn > 0.01) for (let i = segs; i >= 0; i--) pts.push(ptAt(a0 + (a1 - a0) * (i / segs), rIn));
  return pts;
}

/** Строит набор секторов огня (Нос 90° / НП 270° / ПБ 90° / ЛБ 90°) с учётом живых `shipWorld` и `yaw`. */
export function buildShipFiringArcs(shipState, { radius = null, includeWideProw = null } = {}) {
  const origin = shipState?.shipWorld || [0, 0, 0];
  let yaw = Number(shipState?.yaw);
  if (!Number.isFinite(yaw)) {
    const prev = shipState?.prevWorld;
    const dx = Array.isArray(prev) ? origin[0] - prev[0] : 0;
    const dz = Array.isArray(prev) ? origin[2] - prev[2] : 0;
    yaw = Math.hypot(dx, dz) > 1e-4 ? Math.atan2(dz, -dx) : 0;
  }
  const st = String(shipState?.f?.actor?.system?.shipType || shipState?.shipType || "");
  const isEscort = st === "transport" || st === "raider" || st === "frigate";
  const wideProw = includeWideProw !== null ? Boolean(includeWideProw) : !isEscort;
  const baseR = Number.isFinite(Number(radius)) ? Number(radius) : (isEscort ? 78 : 98);
  const sCol = cleanHex(shipState?.sCol || shipState?.f?.color, "#e8c47a");
  const mk = (key, label, startDeg, endDeg, r, color, fillAlpha, strokeAlpha, dashed, segs) => ({
    key, label, startDeg, endDeg, radius: r, color, fillAlpha, strokeAlpha, dashed,
    points: computeFiringArcPolygon(origin, yaw, startDeg, endDeg, r, { innerRadius: 14, segments: segs })
  });
  const arcs = [];
  if (wideProw) arcs.push(mk("prow270", "НП 270°", -135, 135, baseR * 0.92, sCol, 0.045, 0.28, true, 24));
  arcs.push(
    mk("prow90", "Н 90°",   -45,   45, baseR,        "#f6cf70", 0.12,  0.62, false, 12),
    mk("star90", "ПБ 90°",   45,  135, baseR * 0.84, "#5ec8ff", 0.085, 0.48, false, 12),
    mk("port90", "ЛБ 90°", -135,  -45, baseR * 0.84, "#ff7a68", 0.085, 0.48, false, 12)
  );
  return { origin, yaw, radius: baseR, wideProw, arcs };
}

/** Оценка 3D квадратичной кривой Безье при `t ∈ [0, 1]`. */
export function evalQuadraticBezier3D(p0, p1, p2, t) {
  const u = clamp01(t), m = 1 - u;
  return [
    m * m * p0[0] + 2 * m * u * p1[0] + u * u * p2[0],
    m * m * p0[1] + 2 * m * u * p1[1] + u * u * p2[1],
    m * m * p0[2] + 2 * m * u * p1[2] + u * u * p2[2]
  ];
}

/** Оценка 3D кубической кривой Безье при `t ∈ [0, 1]`. */
export function evalCubicBezier3D(p0, p1, p2, p3, t) {
  const u = clamp01(t), m = 1 - u, m2 = m * m, u2 = u * u;
  return [
    m2 * m * p0[0] + 3 * m2 * u * p1[0] + 3 * m * u2 * p2[0] + u2 * u * p3[0],
    m2 * m * p0[1] + 3 * m2 * u * p1[1] + 3 * m * u2 * p2[1] + u2 * u * p3[1],
    m2 * m * p0[2] + 3 * m2 * u * p1[2] + 3 * m * u2 * p2[2] + u2 * u * p3[2]
  ];
}

function perpHorizontal(fromPos, toPos) {
  const dx = toPos[0] - fromPos[0], dz = toPos[2] - fromPos[2];
  const len = Math.hypot(dx, dz) || 1;
  return { dx, dz, len, nx: -dz / len, nz: dx / len };
}

/** Детерминированная интерполяция положения/фазы снаряда, штурмботов или луча в 3D. */
export function sampleVoidProjectile(fx, uRaw, fromPos, toPos, slotIdx = 0, slotTotal = 1) {
  const u = clamp01(uRaw);
  const kind = normalizeVoidFxKind(fx?.kind);
  const seed = Number(fx?.seed) || 1;
  const total = Math.max(1, Number(slotTotal) || 1);
  const { dx, dz, len, nx, nz } = perpHorizontal(fromPos, toPos);
  const spread = total > 1 ? ((slotIdx / (total - 1)) - 0.5) * 2 : 0;

  if (kind === "lance") {
    const beamAlpha = u < 0.12 ? (u / 0.12) : u < 0.72 ? 1.0 : Math.max(0, 1 - (u - 0.72) / 0.28);
    return { kind, phase: u < 0.12 ? "charge" : (u < 0.72 ? "beam" : "fade"), pos: toPos, fromPos, toPos, beamAlpha, impactPhase: u < 0.12 ? 0 : clamp01((u - 0.12) / 0.88) };
  }

  if (kind === "macrobattery") {
    const localU = (u - (total > 1 ? (slotIdx / total) * 0.42 : 0)) / 0.44;
    if (localU < 0) return { kind, phase: "queued", localU: 0, pos: fromPos, tailPos: fromPos, impactU: 0 };
    const rLat = (seededUnit(seed, slotIdx * 7 + 3) - 0.5) * Math.min(48, len * 0.18 + 10);
    const rArcY = 8 + seededUnit(seed, slotIdx * 11 + 5) * Math.min(28, len * 0.09 + 10);
    const ctrl = [(fromPos[0] + toPos[0]) * 0.5 + nx * rLat, (fromPos[1] + toPos[1]) * 0.5 + rArcY, (fromPos[2] + toPos[2]) * 0.5 + nz * rLat];
    if (localU <= 1) {
      return { kind, phase: "flight", localU, pos: evalQuadraticBezier3D(fromPos, ctrl, toPos, localU), tailPos: evalQuadraticBezier3D(fromPos, ctrl, toPos, Math.max(0, localU - 0.16)), impactU: 0 };
    }
    const impactU = clamp01((localU - 1) / 0.45);
    return { kind, phase: impactU < 1 ? "impact" : "done", localU: 1, pos: toPos, tailPos: toPos, impactU };
  }

  if (kind === "torpedo") {
    const localU = (u - (total > 1 ? (slotIdx / total) * 0.14 : 0)) / 0.72;
    if (localU < 0) return { kind, phase: "queued", localU: 0, pos: fromPos, trail: [], impactU: 0 };
    const side = (slotIdx % 2 === 0 ? 1 : -1) * (0.45 + Math.abs(spread) * 0.85);
    const bowPush = Math.min(115, Math.max(38, len * 0.38));
    const c1 = [fromPos[0] + dx * 0.24 + nx * side * bowPush, fromPos[1] + 10 + (slotIdx % 3) * 4, fromPos[2] + dz * 0.24 + nz * side * bowPush];
    const c2 = [fromPos[0] + dx * 0.72 + nx * side * bowPush * 0.55, (fromPos[1] + toPos[1]) * 0.5 + 6, fromPos[2] + dz * 0.72 + nz * side * bowPush * 0.55];
    if (localU <= 1) {
      const eased = 0.25 * localU + 0.75 * localU * localU;
      const trail = [];
      const span = Math.min(eased, 0.34);
      for (let k = 0; k <= 10; k++) trail.push(evalCubicBezier3D(fromPos, c1, c2, toPos, Math.max(0, eased - span * (1 - k / 10))));
      return { kind, phase: "flight", localU: eased, pos: evalCubicBezier3D(fromPos, c1, c2, toPos, eased), prev: evalCubicBezier3D(fromPos, c1, c2, toPos, Math.max(0, eased - 0.03)), trail, impactU: 0 };
    }
    const impactU = clamp01((localU - 1) / 0.26);
    return { kind, phase: impactU < 1 ? "impact" : "done", localU: 1, pos: toPos, prev: toPos, trail: [], impactU };
  }

  if (kind === "boarding") {
    const localU = (u - (total > 1 ? (slotIdx / total) * 0.22 : 0)) / 0.68;
    if (localU < 0) return { kind, phase: "queued", localU: 0, pos: fromPos, prev: fromPos, trail: [], impactU: 0 };
    const wingSign = slotIdx % 2 === 0 ? 1 : -1;
    const archSide = wingSign * Math.min(88, Math.max(28, len * 0.28));
    const weaveAmp = Math.min(18, Math.max(6, len * 0.05));
    const weaveFreq = 3.5 + (slotIdx % 3) * 0.8;
    const midC = [(fromPos[0] + toPos[0]) * 0.5 + nx * archSide, (fromPos[1] + toPos[1]) * 0.5 + 14 + wingSign * 4, (fromPos[2] + toPos[2]) * 0.5 + nz * archSide];
    const evalBoat = s => {
      const base = evalQuadraticBezier3D(fromPos, midC, toPos, s);
      const env = Math.sin(Math.PI * s);
      const w = Math.sin(s * Math.PI * weaveFreq + slotIdx * 1.4) * weaveAmp * env;
      return [base[0] + nx * w, base[1] + Math.cos(s * Math.PI * weaveFreq) * 4 * env, base[2] + nz * w];
    };
    if (localU <= 1) {
      const trail = [];
      for (let k = 0; k <= 6; k++) trail.push(evalBoat(Math.max(0, localU - 0.18 * (1 - k / 6))));
      return { kind, phase: "flight", localU, pos: evalBoat(localU), prev: evalBoat(Math.max(0, localU - 0.035)), trail, impactU: 0 };
    }
    const impactU = clamp01((localU - 1) / 0.24);
    return { kind, phase: impactU < 1 ? "impact" : "done", localU: 1, pos: toPos, prev: toPos, trail: [], impactU };
  }

  const localU = (u - (total > 1 ? (slotIdx / total) * 0.45 : 0)) / 0.46;
  const ang = seededUnit(seed, slotIdx * 13 + 7) * Math.PI * 2;
  const rFrac = 0.18 + seededUnit(seed, slotIdx * 17 + 11) * 0.52;
  const targetR = Math.max(10, Number(fx?.targetR) || 18);
  const strikePos = [
    toPos[0] + Math.cos(ang) * targetR * rFrac,
    toPos[1] + (seededUnit(seed, slotIdx * 19 + 2) - 0.5) * targetR * 0.35,
    toPos[2] + Math.sin(ang) * targetR * rFrac
  ];
  if (localU < 0) return { kind: "bombardment", phase: "queued", localU: 0, pos: strikePos, strikePos, beamAlpha: 0, shockU: 0 };
  if (localU <= 1) {
    const beamAlpha = localU < 0.18 ? (localU / 0.18) : localU < 0.65 ? 1 : Math.max(0, 1 - (localU - 0.65) / 0.35);
    return { kind: "bombardment", phase: "strike", localU, pos: strikePos, strikePos, beamAlpha, shockU: clamp01((localU - 0.14) / 0.86) };
  }
  return { kind: "bombardment", phase: "done", localU: 1, pos: strikePos, strikePos, beamAlpha: 0, shockU: 1 };
}

// ── 2D-проецированный 3D-рендерер боевых VFX, секторов и векторов ──────────

function resolveLivePoint(kind, id, fallbackPos, { shipById, bodyById, S3D }) {
  const fromShip = () => {
    const sh = shipById.get(id);
    if (sh?.shipWorld) return { pos: sh.shipWorld, r: 16 };
    const sp = S3D?.shipPosMap?.get?.(id);
    return sp?.pos ? { pos: sp.pos, r: sp.r || 16 } : null;
  };
  const fromBody = () => {
    const b = bodyById.get(id);
    if (b?.pos) return { pos: b.pos, r: b.r || 18 };
    const bp = S3D?.bodyPosMap?.get?.(id);
    return bp?.pos ? { pos: bp.pos, r: bp.r || 18 } : null;
  };
  if (id) {
    const first = kind === "body" ? (fromBody() || fromShip()) : (fromShip() || fromBody());
    if (first) return first;
  }
  return Array.isArray(fallbackPos) && fallbackPos.length >= 3 ? { pos: fallbackPos, r: 16 } : null;
}

function drawProjectedPolygon(ctx, cam, pts, fillStyle, strokeStyle, lineWidth = 1.0, dashed = false) {
  if (!pts || pts.length < 3) return;
  ctx.save();
  ctx.beginPath();
  let pen = false, visibleCount = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = cam.projectWorld(pts[i][0], pts[i][1], pts[i][2], _vA);
    if (p.depth <= 10) { pen = false; continue; }
    visibleCount++;
    if (!pen) { ctx.moveTo(p.x, p.y); pen = true; } else ctx.lineTo(p.x, p.y);
  }
  if (visibleCount < 3) { ctx.restore(); return; }
  ctx.closePath();
  if (fillStyle) { ctx.fillStyle = fillStyle; ctx.fill(); }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle; ctx.lineWidth = lineWidth;
    if (dashed) ctx.setLineDash([4, 4]);
    ctx.stroke();
  }
  ctx.restore();
}

function drawProjectedRing(ctx, cam, center, radW, strokeStyle, lineWidth = 1.5) {
  ctx.save();
  ctx.beginPath();
  let pen = false, allFront = true;
  for (let k = 0; k <= 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    const p = cam.projectWorld(center[0] + Math.cos(a) * radW, center[1], center[2] + Math.sin(a) * radW, _vA);
    if (p.depth <= 10) { pen = false; allFront = false; continue; }
    if (!pen) { ctx.moveTo(p.x, p.y); pen = true; } else ctx.lineTo(p.x, p.y);
  }
  if (allFront && pen) ctx.closePath();
  ctx.strokeStyle = strokeStyle; ctx.lineWidth = lineWidth; ctx.stroke();
  ctx.restore();
}

function drawBeam3Layer(ctx, p0, p1, beamCol, coreCol, alpha, wOuter, wMid, wCore) {
  ctx.lineCap = "round";
  for (const [col, w] of [[hexToRgba(beamCol, 0.26 * alpha), wOuter], [hexToRgba(beamCol, 0.84 * alpha), wMid], [hexToRgba(coreCol, 0.96 * alpha), wCore]]) {
    ctx.strokeStyle = col; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
  }
}

function drawOrientedChevron(ctx, cam, headW, prevW, lenPx, halfW, fillStyle, strokeStyle) {
  const pH = cam.projectWorld(headW[0], headW[1], headW[2], _vA);
  const pP = cam.projectWorld(prevW[0], prevW[1], prevW[2], _vB);
  if (pH.depth <= 10) return;
  const ang = (pP.depth > 10 && Math.hypot(pH.x - pP.x, pH.y - pP.y) > 0.25) ? Math.atan2(pH.y - pP.y, pH.x - pP.x) : 0;
  ctx.save();
  ctx.translate(pH.x, pH.y);
  ctx.rotate(ang);
  ctx.fillStyle = fillStyle; ctx.strokeStyle = strokeStyle; ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(lenPx, 0); ctx.lineTo(-lenPx * 0.55, -halfW); ctx.lineTo(-lenPx * 0.25, 0); ctx.lineTo(-lenPx * 0.55, halfW);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawFiringArcsLayer(ctx, cam, ships3D) {
  for (let i = 0; i < ships3D.length; i++) {
    const sh = ships3D[i];
    if (!sh?.shipWorld) continue;
    const pack = buildShipFiringArcs(sh);
    const { fwd, star } = shipBasisFromYaw(pack.yaw);
    for (let ai = 0; ai < pack.arcs.length; ai++) {
      const arc = pack.arcs[ai];
      drawProjectedPolygon(ctx, cam, arc.points, hexToRgba(arc.color, arc.fillAlpha), hexToRgba(arc.color, arc.strokeAlpha), arc.key === "prow90" ? 1.25 : 0.95, arc.dashed);
      if (cam.dist < 980 && arc.key !== "prow270") {
        const midAng = ((arc.startDeg + arc.endDeg) * 0.5) * DEG;
        const lr = arc.radius * 0.72;
        const lp = cam.projectWorld(
          pack.origin[0] + (fwd[0] * Math.cos(midAng) + star[0] * Math.sin(midAng)) * lr,
          pack.origin[1] + 1,
          pack.origin[2] + (fwd[2] * Math.cos(midAng) + star[2] * Math.sin(midAng)) * lr,
          _vB
        );
        if (lp.visible && lp.depth > 10) {
          ctx.save();
          ctx.font = `600 8.5px ${FONT_MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillStyle = hexToRgba(arc.color, 0.85);
          ctx.fillText(arc.label, lp.x, lp.y);
          ctx.restore();
        }
      }
    }
  }
}

function drawManeuverVector(ctx, cam, fromPos, toPos, color, label = "", dashPhase = 0) {
  const { len, nx, nz } = perpHorizontal(fromPos, toPos);
  if (len < 6) return;
  const ctrl = [(fromPos[0] + toPos[0]) * 0.5 + nx * Math.min(44, len * 0.14), (fromPos[1] + toPos[1]) * 0.5 + Math.min(18, len * 0.05), (fromPos[2] + toPos[2]) * 0.5 + nz * Math.min(44, len * 0.14)];
  ctx.save();
  ctx.beginPath();
  let pen = false, lastP = null, prevP = null;
  for (let i = 0; i <= 18; i++) {
    const w = evalQuadraticBezier3D(fromPos, ctrl, toPos, i / 18);
    const p = cam.projectWorld(w[0], w[1], w[2], i === 18 ? _vB : _vA);
    if (p.depth <= 10) { pen = false; continue; }
    if (!pen) { ctx.moveTo(p.x, p.y); pen = true; } else ctx.lineTo(p.x, p.y);
    if (i === 17) prevP = { x: p.x, y: p.y };
    if (i === 18) lastP = { x: p.x, y: p.y };
  }
  if (pen) {
    ctx.strokeStyle = hexToRgba(color, 0.82); ctx.lineWidth = 1.65;
    ctx.setLineDash([6, 5]); ctx.lineDashOffset = -dashPhase * 24; ctx.stroke(); ctx.setLineDash([]);
  }
  if (lastP && prevP) {
    const ang = Math.atan2(lastP.y - prevP.y, lastP.x - prevP.x);
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(lastP.x, lastP.y);
    ctx.lineTo(lastP.x - Math.cos(ang - 0.45) * 9, lastP.y - Math.sin(ang - 0.45) * 9);
    ctx.lineTo(lastP.x - Math.cos(ang + 0.45) * 9, lastP.y - Math.sin(ang + 0.45) * 9);
    ctx.closePath(); ctx.fill();
  }
  if (label) {
    const mw = evalQuadraticBezier3D(fromPos, ctrl, toPos, 0.5);
    const mp = cam.projectWorld(mw[0], mw[1] + 6, mw[2], _vC);
    if (mp.visible && mp.depth > 10) {
      ctx.font = `600 8.5px ${FONT_MONO}`; ctx.textAlign = "center";
      ctx.strokeStyle = "rgba(4, 7, 14, 0.92)"; ctx.lineWidth = 2.6;
      ctx.strokeText(label.toUpperCase(), mp.x, mp.y);
      ctx.fillStyle = color; ctx.fillText(label.toUpperCase(), mp.x, mp.y);
    }
  }
  ctx.restore();
}

function drawLanceFx(ctx, cam, fx, u, fromPos, toPos) {
  const sample = sampleVoidProjectile(fx, u, fromPos, toPos);
  const pal = LANCE_PALETTES[fx.palette] || LANCE_PALETTES.ruby;
  const beamCol = fx.color || pal.beam;
  const p0 = cam.projectWorld(fromPos[0], fromPos[1], fromPos[2], _vA);
  const p1 = cam.projectWorld(toPos[0], toPos[1], toPos[2], _vB);
  if (p0.depth <= 10 || p1.depth <= 10) return;

  ctx.save();
  if (sample.phase === "charge") {
    ctx.strokeStyle = hexToRgba(beamCol, 0.85); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(p0.x, p0.y, 4 + (1 - u / 0.12) * 14, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = hexToRgba(pal.core, 0.42); ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
    ctx.restore(); return;
  }
  const a = sample.beamAlpha, pulse = 1 + Math.sin(u * 48) * 0.14;
  drawBeam3Layer(ctx, p0, p1, beamCol, pal.core, a, 14 * pulse, 5.4 * pulse, 2.1 * pulse);
  ctx.fillStyle = hexToRgba(pal.core, 0.9 * a);
  ctx.beginPath(); ctx.arc(p0.x, p0.y, 4.5 * pulse, 0, Math.PI * 2); ctx.fill();

  const imp = sample.impactPhase;
  const bloomR = 14 + Math.sin(Math.min(1, imp * 1.4) * Math.PI) * 18;
  const grd = ctx.createRadialGradient(p1.x, p1.y, 1, p1.x, p1.y, bloomR);
  grd.addColorStop(0, hexToRgba(pal.core, 0.95 * a));
  grd.addColorStop(0.45, hexToRgba(beamCol, 0.62 * a));
  grd.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.arc(p1.x, p1.y, bloomR, 0, Math.PI * 2); ctx.fill();

  for (let ei = 0; ei < 12; ei++) {
    const ang = seededUnit(fx.seed, ei * 7 + 1) * Math.PI * 2;
    const spd = 18 + seededUnit(fx.seed, ei * 11 + 3) * 42;
    const elev = (seededUnit(fx.seed, ei * 13 + 5) - 0.3) * 28;
    const ep = cam.projectWorld(toPos[0] + Math.cos(ang) * spd * imp, toPos[1] + elev * imp, toPos[2] + Math.sin(ang) * spd * imp, _vC);
    if (ep.depth <= 10) continue;
    const ea = Math.max(0, (1 - imp) * 0.92);
    ctx.fillStyle = ei % 2 === 0 ? hexToRgba(pal.core, ea) : hexToRgba(beamCol, ea);
    ctx.beginPath(); ctx.arc(ep.x, ep.y, 1.4 + (1 - imp) * 1.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawMacrobatteryFx(ctx, cam, fx, u, fromPos, toPos) {
  const count = fx.salvoCount || 7;
  ctx.save(); ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const st = sampleVoidProjectile(fx, u, fromPos, toPos, i, count);
    if (st.phase === "flight") {
      const pH = cam.projectWorld(st.pos[0], st.pos[1], st.pos[2], _vA);
      const pT = cam.projectWorld(st.tailPos[0], st.tailPos[1], st.tailPos[2], _vB);
      if (pH.depth > 10 && pT.depth > 10) {
        const g = ctx.createLinearGradient(pH.x, pH.y, pT.x, pT.y);
        g.addColorStop(0, "#fff8dc"); g.addColorStop(0.45, hexToRgba(fx.color, 0.92)); g.addColorStop(1, "rgba(255,160,60,0)");
        ctx.strokeStyle = g; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(pT.x, pT.y); ctx.lineTo(pH.x, pH.y); ctx.stroke();
        ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(pH.x, pH.y, 2.3, 0, Math.PI * 2); ctx.fill();
      }
    } else if (st.phase === "impact") {
      const pi = cam.projectWorld(toPos[0], toPos[1], toPos[2], _vA);
      if (pi.depth > 10) {
        const fade = 1 - st.impactU;
        ctx.strokeStyle = hexToRgba(fx.color, 0.85 * fade); ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(pi.x, pi.y, 4 + st.impactU * 18, 0, Math.PI * 2); ctx.stroke();
        for (let sp = 0; sp < 5; sp++) {
          const sa = seededUnit(fx.seed + i * 31, sp * 5 + 2) * Math.PI * 2;
          ctx.strokeStyle = hexToRgba("#fff2c2", 0.9 * fade); ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(pi.x + Math.cos(sa) * (3 + st.impactU * 10), pi.y + Math.sin(sa) * (3 + st.impactU * 10));
          ctx.lineTo(pi.x + Math.cos(sa) * (9 + st.impactU * 22), pi.y + Math.sin(sa) * (9 + st.impactU * 22));
          ctx.stroke();
        }
      }
    }
  }
  ctx.restore();
}

function drawTorpedoFx(ctx, cam, fx, u, fromPos, toPos) {
  const count = fx.salvoCount || 4;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const st = sampleVoidProjectile(fx, u, fromPos, toPos, i, count);
    if (st.phase === "flight") {
      for (let k = 0; k < st.trail.length - 1; k++) {
        const p0 = cam.projectWorld(st.trail[k][0], st.trail[k][1], st.trail[k][2], _vA);
        const p1 = cam.projectWorld(st.trail[k + 1][0], st.trail[k + 1][1], st.trail[k + 1][2], _vB);
        if (p0.depth <= 10 || p1.depth <= 10) continue;
        const f = (k + 1) / (st.trail.length - 1);
        ctx.strokeStyle = f > 0.72 ? hexToRgba(fx.color, 0.85 * f) : `rgba(196,212,228,${(0.38 * f).toFixed(2)})`;
        ctx.lineWidth = 1.2 + (1 - f) * 2.4;
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      }
      drawOrientedChevron(ctx, cam, st.pos, st.prev, 7, 3.2, "#fff0b2", fx.color);
    } else if (st.phase === "impact") {
      const fade = 1 - st.impactU;
      drawProjectedRing(ctx, cam, toPos, 10 + st.impactU * 38, hexToRgba(fx.color, 0.9 * fade), 2.2);
      const pi = cam.projectWorld(toPos[0], toPos[1], toPos[2], _vA);
      if (pi.depth > 10) {
        ctx.fillStyle = hexToRgba("#fff4d0", 0.85 * fade);
        ctx.beginPath(); ctx.arc(pi.x, pi.y, 4 + fade * 10, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawBoardingFx(ctx, cam, fx, u, fromPos, toPos) {
  const count = fx.salvoCount || 6;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const st = sampleVoidProjectile(fx, u, fromPos, toPos, i, count);
    if (st.phase === "flight") {
      if (st.trail.length >= 2) {
        ctx.beginPath();
        let pen = false;
        for (let k = 0; k < st.trail.length; k++) {
          const pt = cam.projectWorld(st.trail[k][0], st.trail[k][1], st.trail[k][2], _vA);
          if (pt.depth <= 10) { pen = false; continue; }
          if (!pen) { ctx.moveTo(pt.x, pt.y); pen = true; } else ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = hexToRgba(fx.color, 0.36); ctx.lineWidth = 1.1; ctx.setLineDash([2, 3]); ctx.stroke(); ctx.setLineDash([]);
      }
      drawOrientedChevron(ctx, cam, st.pos, st.prev, 5.2, 3.4, fx.color, "#e8fff2");
    } else if (st.phase === "impact") {
      const pi = cam.projectWorld(toPos[0], toPos[1], toPos[2], _vA);
      if (pi.depth > 10) {
        ctx.strokeStyle = hexToRgba(fx.color, 0.85 * (1 - st.impactU)); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(pi.x, pi.y, 6 + st.impactU * 14, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function drawBombardmentFx(ctx, cam, fx, u, fromPos, toPos, targetR) {
  const count = fx.salvoCount || 5;
  const fxWithR = { ...fx, targetR: Math.max(12, targetR || 18) };
  ctx.save();
  for (let i = 0; i < count; i++) {
    const st = sampleVoidProjectile(fxWithR, u, fromPos, toPos, i, count);
    if (st.phase !== "strike") continue;
    const pFrom = cam.projectWorld(fromPos[0], fromPos[1], fromPos[2], _vA);
    const pHit = cam.projectWorld(st.strikePos[0], st.strikePos[1], st.strikePos[2], _vB);
    if (pFrom.depth > 10 && pHit.depth > 10 && st.beamAlpha > 0.02) {
      drawBeam3Layer(ctx, pFrom, pHit, fx.color, "#fff4ce", st.beamAlpha, 9.5, 3.2, 1.3);
    }
    if (st.shockU > 0 && st.shockU < 1) {
      const fade = 1 - st.shockU;
      drawProjectedRing(ctx, cam, st.strikePos, 4 + st.shockU * Math.max(22, targetR * 1.45), hexToRgba(fx.color, 0.9 * fade), 2.1);
      if (st.shockU > 0.15) drawProjectedRing(ctx, cam, st.strikePos, 2 + (st.shockU - 0.15) * Math.max(18, targetR * 1.05), hexToRgba("#ffe49e", 0.72 * fade), 1.3);
      if (pHit.depth > 10) {
        ctx.fillStyle = hexToRgba("#fff4cf", 0.92 * fade);
        ctx.beginPath(); ctx.arc(pHit.x, pHit.y, 2.5 + fade * 6, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
}

/** Основной 2D-проецированный рендерер пустотной тактики и боевых VFX поверх 3D-оррерия. */
export function renderVoidFxOverlay2D(S3D, ctx, { now, lay, bodies3D = [], ships3D = [], vis } = {}) {
  if (!S3D || !ctx || !S3D.cam) return;
  const sysId = S3D.actorId || lay?.actorId || "";
  const st = getVoidFxSystemState(sysId);
  const activeFx = getActiveVoidFx(now, sysId);
  const hasManualArrows = st.showManeuverArrows && st.maneuverArrows.length > 0;
  const flyingShips = st.showManeuverArrows ? ships3D.filter(sh => sh && sh.flyU < 1 && sh.arcPts?.length >= 2) : [];
  if (!st.showFiringArcs && !hasManualArrows && !flyingShips.length && !activeFx.length) return;

  const cam = S3D.cam;
  const shipById = new Map();
  for (let i = 0; i < ships3D.length; i++) if (ships3D[i]?.f?.id) shipById.set(ships3D[i].f.id, ships3D[i]);
  const bodyById = new Map();
  for (let i = 0; i < bodies3D.length; i++) if (bodies3D[i]?.id) bodyById.set(bodies3D[i].id, bodies3D[i]);
  const lookup = { shipById, bodyById, S3D };

  if (st.showFiringArcs && ships3D.length) drawFiringArcsLayer(ctx, cam, ships3D);
  for (let i = 0; i < flyingShips.length; i++) {
    const sh = flyingShips[i];
    drawManeuverVector(ctx, cam, sh.shipWorld, sh.arcPts[sh.arcPts.length - 1], sh.sCol || vis?.accentHex || "#74e2ff", "", S3D.time || 0);
  }
  if (hasManualArrows) {
    for (let i = 0; i < st.maneuverArrows.length; i++) {
      const mv = st.maneuverArrows[i];
      const pF = resolveLivePoint(mv.fromKind, mv.fromId, mv.fromPos, lookup);
      const pT = resolveLivePoint(mv.toKind, mv.toId, mv.toPos, lookup);
      if (pF && pT) drawManeuverVector(ctx, cam, pF.pos, pT.pos, mv.color, mv.label, S3D.time || 0);
    }
  }
  for (let i = 0; i < activeFx.length; i++) {
    const fx = activeFx[i];
    const u = clamp01((now - fx.t0) / Math.max(1, fx.dur));
    if (u >= 1) continue;
    const src = resolveLivePoint(fx.fromKind, fx.fromId, fx.fromPos, lookup);
    const dst = resolveLivePoint(fx.toKind, fx.toId, fx.toPos, lookup);
    if (!src || !dst) continue;
    const fromPos = src.pos;
    let toPos = dst.pos;
    if (Math.hypot(toPos[0] - fromPos[0], toPos[1] - fromPos[1], toPos[2] - fromPos[2]) < 2) {
      toPos = [fromPos[0] + 4, Math.max(-12, fromPos[1] - 18), fromPos[2] + 4];
    }
    if (fx.kind === "lance") drawLanceFx(ctx, cam, fx, u, fromPos, toPos);
    else if (fx.kind === "macrobattery") drawMacrobatteryFx(ctx, cam, fx, u, fromPos, toPos);
    else if (fx.kind === "torpedo") drawTorpedoFx(ctx, cam, fx, u, fromPos, toPos);
    else if (fx.kind === "boarding") drawBoardingFx(ctx, cam, fx, u, fromPos, toPos);
    else if (fx.kind === "bombardment") drawBombardmentFx(ctx, cam, fx, u, fromPos, toPos, dst.r || 18);
  }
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
    isGM: Boolean(globalThis.game?.user?.isGM),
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
