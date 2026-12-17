// module/apps/sector/holo-pings.mjs
// Сетевые тактические пинги на карте сектора и внутри звёздной системы (Shift + ЛКМ, трансляция через сокет Foundry).

const SOCKET_CHANNEL = "system.warhammer-dbc";
const DEFAULT_PING_DUR = 4200;
const MAX_PINGS = 12;

const _pings = [];
const _sysPings = [];
let _socketInstalled = false;
let _onPingCallback = null;
const _sysPingListeners = new Map();

function resolvePingColor(explicitColor = "") {
  const user = globalThis.game?.user;
  const rawUserCol = user?.color?.css ?? user?.color;
  const userColor = (typeof rawUserCol === "string" && /^#[0-9a-f]{6}$/i.test(rawUserCol)) ? rawUserCol : "#f0c86e";
  if (typeof explicitColor === "string" && /^#[0-9a-f]{6}$/i.test(explicitColor)) return explicitColor;
  return userColor;
}

/** Удаляет устаревшие тактические пинги сектора. */
export function clearExpiredPings(nowMs = performance.now()) {
  for (let i = _pings.length - 1; i >= 0; i--) {
    const p = _pings[i];
    if (!p || (nowMs - p.t0) >= p.dur) _pings.splice(i, 1);
  }
}

/** Удаляет устаревшие тактические пинги звёздных систем. */
export function clearExpiredSystemPings(nowMs = performance.now()) {
  for (let i = _sysPings.length - 1; i >= 0; i--) {
    const p = _sysPings[i];
    if (!p || (nowMs - p.t0) >= p.dur) _sysPings.splice(i, 1);
  }
}

function pushPing(raw, nowMs = performance.now()) {
  if (!raw || !Number.isFinite(Number(raw.ax)) || !Number.isFinite(Number(raw.ay))) return null;
  clearExpiredPings(nowMs);
  const id = String(raw.id || `${nowMs}-${Math.random().toString(36).slice(2, 7)}`);
  if (_pings.some(p => p.id === id)) return null;
  const entry = {
    id,
    ax: Number(raw.ax),
    ay: Number(raw.ay),
    color: String(raw.color || "#f0c86e"),
    label: String(raw.label || "").slice(0, 64),
    userName: String(raw.userName || "").slice(0, 40),
    atlasId: String(raw.atlasId || ""),
    t0: nowMs,
    dur: Math.max(1200, Math.min(8000, Number(raw.dur) || DEFAULT_PING_DUR))
  };
  _pings.push(entry);
  while (_pings.length > MAX_PINGS) _pings.shift();
  return entry;
}

function pushSystemPing(raw, nowMs = performance.now()) {
  if (!raw || !Number.isFinite(Number(raw.wx)) || !Number.isFinite(Number(raw.wz))) return null;
  clearExpiredSystemPings(nowMs);
  const id = String(raw.id || `${nowMs}-${Math.random().toString(36).slice(2, 7)}`);
  if (_sysPings.some(p => p.id === id)) return null;
  const kind = String(raw.targetKind || "");
  const entry = {
    id,
    sysId: String(raw.sysId || ""),
    wx: Number(raw.wx),
    wz: Number(raw.wz),
    targetKind: ["body", "ship", "zone"].includes(kind) ? kind : "",
    targetId: String(raw.targetId || ""),
    color: String(raw.color || "#f0c86e"),
    label: String(raw.label || "").slice(0, 64),
    userName: String(raw.userName || "").slice(0, 40),
    atlasId: String(raw.atlasId || ""),
    t0: nowMs,
    dur: Math.max(1200, Math.min(8000, Number(raw.dur) || DEFAULT_PING_DUR))
  };
  _sysPings.push(entry);
  while (_sysPings.length > MAX_PINGS) _sysPings.shift();
  return entry;
}

/** Регистрирует приём тактических пингов сектора и систем по сокету (идемпотентно). */
export function installSectorPingSocket(onPing = null) {
  if (typeof onPing === "function") _onPingCallback = onPing;
  if (_socketInstalled) return true;
  const sock = globalThis.game?.socket;
  if (typeof sock?.on !== "function") return false;
  _socketInstalled = true;
  sock.on(SOCKET_CHANNEL, data => {
    if (!data) return;
    if (data.senderId && globalThis.game?.user?.id && data.senderId === globalThis.game.user.id) return;
    if (data.type === "sectorPing") {
      const entry = pushPing(data, performance.now());
      if (entry && typeof _onPingCallback === "function") _onPingCallback(entry);
    } else if (data.type === "systemPing") {
      const entry = pushSystemPing(data, performance.now());
      if (entry) {
        for (const cb of _sysPingListeners.values()) {
          try { cb(entry); } catch { /* ignore */ }
        }
      }
    }
  });
  return true;
}

/** Подписывает именованный обработчик на входящие тактические пинги систем (null — отписка). */
export function setSystemPingListener(key, cb) {
  const k = String(key || "default");
  if (typeof cb === "function") {
    _sysPingListeners.set(k, cb);
    installSectorPingSocket();
  } else {
    _sysPingListeners.delete(k);
  }
}

/** Отправляет тактический пинг сектора локально и всем остальным клиентам стола. */
export function emitSectorPing(ax, ay, { label = "", color = "#f0c86e", atlasId = "", dur = DEFAULT_PING_DUR } = {}) {
  const user = globalThis.game?.user;
  const payload = {
    type: "sectorPing",
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    senderId: user?.id || "",
    userName: user?.name || "Навигатор",
    ax: Math.round(Number(ax) || 0),
    ay: Math.round(Number(ay) || 0),
    label: String(label || "").slice(0, 64),
    color: resolvePingColor(color),
    atlasId: String(atlasId || ""),
    dur
  };
  const entry = pushPing(payload, performance.now());
  try {
    globalThis.game?.socket?.emit?.(SOCKET_CHANNEL, payload);
  } catch { /* ignore */ }
  return entry;
}

/** Отправляет тактический пинг внутри звёздной системы (3D и 2D) локально и по сокету Foundry. */
export function emitSystemPing(sysId, wx, wz, {
  targetKind = "", targetId = "", label = "", color = "", atlasId = "", dur = DEFAULT_PING_DUR
} = {}) {
  const user = globalThis.game?.user;
  const kind = ["body", "ship", "zone"].includes(String(targetKind || "")) ? String(targetKind) : "";
  const payload = {
    type: "systemPing",
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    senderId: user?.id || "",
    userName: user?.name || "Навигатор",
    sysId: String(sysId || ""),
    wx: Math.round(Number(wx) || 0),
    wz: Math.round(Number(wz) || 0),
    targetKind: kind,
    targetId: kind ? String(targetId || "") : "",
    label: String(label || "").slice(0, 64),
    color: resolvePingColor(color),
    atlasId: String(atlasId || ""),
    dur
  };
  const entry = pushSystemPing(payload, performance.now());
  try {
    globalThis.game?.socket?.emit?.(SOCKET_CHANNEL, payload);
  } catch { /* ignore */ }
  return entry;
}

/** Возвращает активные тактические пинги для данного атласа. */
export function getActiveSectorPings(nowMs = performance.now(), atlasId = "") {
  clearExpiredPings(nowMs);
  if (!atlasId) return _pings.slice();
  return _pings.filter(p => !p.atlasId || p.atlasId === atlasId);
}

/** Возвращает активные тактические пинги для данной звёздной системы. */
export function getActiveSystemPings(nowMs = performance.now(), sysId = "") {
  clearExpiredSystemPings(nowMs);
  if (!sysId) return _sysPings.slice();
  return _sysPings.filter(p => !p.sysId || p.sysId === sysId);
}
