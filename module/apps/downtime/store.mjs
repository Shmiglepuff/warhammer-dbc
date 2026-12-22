// module/apps/downtime/store.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Хранилище и синхронизация Межсессионки / Варп-перелёта (Warhammer DBC).
//  Мировая настройка `downtimeState` + серверно-аутентифицированный GM-релей.
// ════════════════════════════════════════════════════════════════════════════

import { NS } from "../../helpers/html.mjs";
import {
  isPlainObject,
  hasOwnerPerm,
  registerGmRequestHandler,
  installGmRelay,
  sendGmRequest
} from "../../helpers/socket-auth.mjs";
import { DOWNTIME_ACTIVITIES, WARP_SEVERITY_META } from "./engine.mjs";

export const DOWNTIME_SETTING = "downtimeState";
export const MAX_DOWNTIME_ASSIGNMENTS = 40;
export const MAX_DOWNTIME_HISTORY = 30;

const VALID_MODES = new Set(["downtime", "warp"]);
const _refreshers = new Set();
let _writeQueue = Promise.resolve();
let _registered = false;

function _clampInt(v, min, max, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function _safeStr(v, maxLen = 160, fallback = "") {
  if (typeof v !== "string") return fallback;
  return v.slice(0, maxLen);
}

function _safeId(v, maxLen = 48) {
  const s = _safeStr(String(v ?? "").trim(), maxLen, "");
  return /^[a-zA-Z0-9_-]{1,48}$/.test(s) ? s : "";
}

function _genId(prefix = "dt") {
  const rnd = globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rnd}`;
}

export function createDefaultDowntimeState() {
  return {
    title: "Цикл межсессионки",
    mode: "downtime",
    days: 7,
    gellerActive: true,
    hasNavigator: true,
    shipId: "",
    assignments: [],
    history: []
  };
}

export function sanitizeDowntimeAssignment(raw) {
  if (!isPlainObject(raw)) return null;
  const kind = DOWNTIME_ACTIVITIES[raw.kind] ? raw.kind : "craft";
  return {
    id: _safeId(raw.id) || _genId("asg"),
    actorId: _safeId(raw.actorId, 64),
    actorName: _safeStr(String(raw.actorName ?? "").trim(), 120, ""),
    kind,
    targetLabel: _safeStr(String(raw.targetLabel ?? "").trim(), 140, ""),
    projectId: _safeId(raw.projectId, 48),
    note: _safeStr(String(raw.note ?? "").trim(), 280, ""),
    shifts: _clampInt(raw.shifts, 0, 180, 0),
    done: Boolean(raw.done),
    createdBy: _safeId(raw.createdBy, 64)
  };
}

export function sanitizeDowntimeHistoryEntry(raw) {
  if (!isPlainObject(raw)) return null;
  const mode = VALID_MODES.has(raw.mode) ? raw.mode : "downtime";
  const sev = WARP_SEVERITY_META[raw.worstSeverity] ? raw.worstSeverity : "calm";
  return {
    id: _safeId(raw.id) || _genId("dh"),
    at: _clampInt(raw.at, 0, 9e15, Date.now()),
    dateLabel: _safeStr(String(raw.dateLabel ?? ""), 32, ""),
    title: _safeStr(String(raw.title ?? "").trim(), 120, "") || (mode === "warp" ? "Варп-перелёт" : "Цикл межсессионки"),
    mode,
    days: _clampInt(raw.days, 1, 365, 7),
    shipId: _safeId(raw.shipId, 64),
    shipName: _safeStr(String(raw.shipName ?? ""), 120, ""),
    totalShifts: _clampInt(raw.totalShifts, 0, 9999, 0),
    suppliesUsed: _clampInt(raw.suppliesUsed, 0, 999, 0),
    assignmentsCount: _clampInt(raw.assignmentsCount, 0, 200, 0),
    warpEventsCount: _clampInt(raw.warpEventsCount, 0, 40, 0),
    worstSeverity: sev,
    summary: _safeStr(String(raw.summary ?? ""), 320, "")
  };
}

/** Нормализует состояние Межсессионки / Варп-перелёта (история ограничена 30 записями). */
export function normalizeDowntimeState(raw) {
  const def = createDefaultDowntimeState();
  if (!isPlainObject(raw)) return def;

  const assignments = [];
  const seenAsg = new Set();
  if (Array.isArray(raw.assignments)) {
    for (const item of raw.assignments) {
      const clean = sanitizeDowntimeAssignment(item);
      if (!clean || seenAsg.has(clean.id)) continue;
      seenAsg.add(clean.id);
      assignments.push(clean);
      if (assignments.length >= MAX_DOWNTIME_ASSIGNMENTS) break;
    }
  }

  const history = [];
  const seenHist = new Set();
  if (Array.isArray(raw.history)) {
    for (const item of raw.history) {
      const clean = sanitizeDowntimeHistoryEntry(item);
      if (!clean || seenHist.has(clean.id)) continue;
      seenHist.add(clean.id);
      history.push(clean);
      if (history.length >= MAX_DOWNTIME_HISTORY) break;
    }
  }

  const mode = VALID_MODES.has(raw.mode) ? raw.mode : def.mode;
  const title = _safeStr(String(raw.title ?? "").trim(), 120, "");
  return {
    title: title || (mode === "warp" ? "Варп-перелёт" : def.title),
    mode,
    days: _clampInt(raw.days, 1, 365, def.days),
    gellerActive: "gellerActive" in raw ? Boolean(raw.gellerActive) : def.gellerActive,
    hasNavigator: "hasNavigator" in raw ? Boolean(raw.hasNavigator) : def.hasNavigator,
    shipId: _safeId(raw.shipId, 64),
    pendingTransit: raw.pendingTransit === true,
    assignments,
    history
  };
}

export function canEditDowntimeAssignment(asg, user = globalThis.game?.user) {
  if (!user) return false;
  if (user.isGM) return true;
  if (!asg) return true;
  if (asg.actorId) {
    const actor = globalThis.game?.actors?.get?.(asg.actorId);
    if (actor) return hasOwnerPerm(actor, user);
  }
  return Boolean(asg.createdBy && asg.createdBy === user.id);
}

export function registerDowntimeRefresher(fn) {
  if (typeof fn === "function") _refreshers.add(fn);
}

export function unregisterDowntimeRefresher(fn) {
  _refreshers.delete(fn);
}

export function notifyDowntimeRefresh() {
  for (const fn of [..._refreshers]) {
    try { fn(); } catch (err) { console.warn("warhammer-dbc | downtime refresh:", err); }
  }
}

function _enqueueWrite(fn) {
  const next = _writeQueue.then(fn, fn);
  _writeQueue = next.catch(() => {});
  return next;
}

export function loadDowntimeState() {
  let raw = null;
  try { raw = globalThis.game?.settings?.get?.(NS, DOWNTIME_SETTING); } catch { raw = null; }
  return normalizeDowntimeState(raw);
}

export async function applyDowntimeOpAsGM(req, requester) {
  const g = globalThis.game;
  const isAuthGM = Boolean(g?.user?.isGM && (!g.users?.activeGM || g.user === g.users.activeGM));
  if (!isPlainObject(req) || !requester || !isAuthGM) return false;
  const op = String(req.op || "");
  const isReqGM = Boolean(requester.isGM);

  return _enqueueWrite(async () => {
    const current = loadDowntimeState();

    if (op === "saveState") {
      if (!isPlainObject(req.state)) return false;
      if (isReqGM) {
        const next = normalizeDowntimeState(req.state);
        await g.settings.set(NS, DOWNTIME_SETTING, next);
        notifyDowntimeRefresh();
        return true;
      }
      // Игрок может менять только назначения, к которым имеет право владельца; параметры перелёта и историю хранит ГМ.
      const incoming = normalizeDowntimeState(req.state);
      const curById = new Map(current.assignments.map(a => [a.id, a]));
      const incById = new Map(incoming.assignments.map(a => [a.id, a]));
      const merged = [];
      for (const curAsg of current.assignments) {
        if (!canEditDowntimeAssignment(curAsg, requester)) {
          merged.push(curAsg);
        } else if (incById.has(curAsg.id)) {
          const upd = incById.get(curAsg.id);
          if (canEditDowntimeAssignment(upd, requester)) {
            merged.push({ ...upd, createdBy: curAsg.createdBy || requester.id });
          } else {
            merged.push(curAsg);
          }
        }
      }
      for (const incAsg of incoming.assignments) {
        if (curById.has(incAsg.id)) continue;
        if (merged.length >= MAX_DOWNTIME_ASSIGNMENTS) break;
        const candidate = { ...incAsg, createdBy: requester.id };
        if (canEditDowntimeAssignment(candidate, requester)) merged.push(candidate);
      }
      const next = normalizeDowntimeState({ ...current, assignments: merged });
      await g.settings.set(NS, DOWNTIME_SETTING, next);
      notifyDowntimeRefresh();
      return true;
    }

    return false;
  });
}

export async function saveDowntimeState(state) {
  const g = globalThis.game;
  if (!g?.user) return false;
  const norm = normalizeDowntimeState(state);
  if (g.user.isGM && (!g.users?.activeGM || g.user === g.users.activeGM)) {
    return _enqueueWrite(async () => {
      await g.settings.set(NS, DOWNTIME_SETTING, norm);
      notifyDowntimeRefresh();
      return true;
    });
  }
  if (!g.users?.activeGM) {
    globalThis.ui?.notifications?.warn?.("Для синхронизации межсессионки нужен активный ГМ в сети.");
    return false;
  }
  return Boolean(await sendGmRequest("whDowntimeOp", { op: "saveState", state: norm, ts: Date.now() }));
}

/** Идемпотентная регистрация мировой настройки `downtimeState` и GM-релея (вызывается на init). */
export function registerDowntimeSync() {
  if (_registered) return;
  _registered = true;
  const g = globalThis.game;
  if (g?.settings?.register) {
    if (!g.settings.settings?.has?.(`${NS}.${DOWNTIME_SETTING}`)) {
      g.settings.register(NS, DOWNTIME_SETTING, {
        scope: "world",
        config: false,
        type: Object,
        default: createDefaultDowntimeState(),
        onChange: () => notifyDowntimeRefresh()
      });
    }
  }
  installGmRelay();
  registerGmRequestHandler("whDowntimeOp", async (req, user) => {
    try { await applyDowntimeOpAsGM(req, user); }
    catch (err) { console.error("Warhammer DBC | Downtime whDowntimeOp:", err); }
  });
}
