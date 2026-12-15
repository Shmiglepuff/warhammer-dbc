// module/apps/sector/holo-pings.mjs
// Сетевые тактические пинги на гололите сектора (Shift + ЛКМ, трансляция через сокет Foundry).

const SOCKET_CHANNEL = "system.warhammer-dbc";
const DEFAULT_PING_DUR = 4200;
const MAX_PINGS = 12;

const _pings = [];
let _socketInstalled = false;
let _onPingCallback = null;

/** Удаляет устаревшие тактические пинги. */
export function clearExpiredPings(nowMs = performance.now()) {
  for (let i = _pings.length - 1; i >= 0; i--) {
    const p = _pings[i];
    if (!p || (nowMs - p.t0) >= p.dur) _pings.splice(i, 1);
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

/** Регистрирует приём тактических пингов по сокету (идемпотентно). */
export function installSectorPingSocket(onPing = null) {
  if (typeof onPing === "function") _onPingCallback = onPing;
  if (_socketInstalled) return true;
  const sock = globalThis.game?.socket;
  if (typeof sock?.on !== "function") return false;
  _socketInstalled = true;
  sock.on(SOCKET_CHANNEL, data => {
    if (!data || data.type !== "sectorPing") return;
    if (data.senderId && globalThis.game?.user?.id && data.senderId === globalThis.game.user.id) return;
    const entry = pushPing(data, performance.now());
    if (entry && typeof _onPingCallback === "function") _onPingCallback(entry);
  });
  return true;
}

/** Отправляет тактический пинг локально и всем остальным клиентам стола. */
export function emitSectorPing(ax, ay, { label = "", color = "#f0c86e", atlasId = "", dur = DEFAULT_PING_DUR } = {}) {
  const user = globalThis.game?.user;
  const userColor = (typeof user?.color === "string" && /^#[0-9a-f]{6}$/i.test(user.color)) ? user.color : color;
  const payload = {
    type: "sectorPing",
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    senderId: user?.id || "",
    userName: user?.name || "Навигатор",
    ax: Math.round(Number(ax) || 0),
    ay: Math.round(Number(ay) || 0),
    label: String(label || "").slice(0, 64),
    color: color || userColor,
    atlasId: String(atlasId || ""),
    dur
  };
  const entry = pushPing(payload, performance.now());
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
