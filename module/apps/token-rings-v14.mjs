// module/apps/token-rings-v14.mjs
// Динамические кольца токенов Foundry VTT v14 (Warhammer DBC).
// Слой L4 (module/apps/*): чистый state-резолвер, безопасное управление token.ring
// с полным фоллбэком для v13/headless и уважением prefers-reduced-motion.

import { NS } from "../helpers/html.mjs";

export const TOKEN_RING_SETTING_KEY = "enableDynamicTokenRings";

export const TOKEN_RING_PALETTE = Object.freeze({
  turn:       0xe6c15c, // имперское золото — активный ход
  critical:   0xd93636, // багровый — критический урон / 0 ран
  bleeding:   0xb52424, // тёмно-алый — кровотечение / обескровливание
  overwatch:  0xf0a830, // янтарь — Перехват (Overwatch)
  warp:       0xa855f7, // фиолетовый — Варп-феномены / психосилы
  shield:     0x4fd1ff, // циан — блок энергощита / дефлектора
  voidShield: 0x3b82f6, // кобальт — Пустотный щит (Void Shield)
  squad:      0x52e5a8, // изумруд — отрядная синергия / ремгруппа
  defeated:   0x555b66  // пепельно-стальной — выбыл из боя
});

const TOKEN_RING_BG_PALETTE = Object.freeze({
  turn:       0x33270d,
  critical:   0x3b0b0b,
  bleeding:   0x2e0909,
  overwatch:  0x362107,
  warp:       0x26103b,
  shield:     0x0b2a38,
  voidShield: 0x0d1f42,
  squad:      0x0d3024,
  defeated:   0x1b1e24
});

const NONE_STATE = Object.freeze({
  key: "none",
  color: null,
  pulse: false,
  backgroundColor: null,
  reason: ""
});

let _hooksRegistered = false;
let _refreshRafId = 0;
const _styledTokenIds = new Set();

function _isReducedMotion() {
  try { return Boolean(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches); } catch { return false; }
}

function _isDynamicRingsEnabled() {
  try {
    if (typeof globalThis.game?.settings?.get === "function") return Boolean(globalThis.game.settings.get(NS, TOKEN_RING_SETTING_KEY));
  } catch { /* setting not registered yet */ }
  return true;
}

function _toColor(value) {
  if (value === null || value === undefined || value === "") return null;
  const ColorCls = globalThis.foundry?.utils?.Color ?? globalThis.Color;
  if (typeof ColorCls?.from === "function") {
    try { return ColorCls.from(value); } catch { /* fallback below */ }
  }
  if (typeof value === "number" && Number.isFinite(value)) return value >>> 0;
  const clean = String(value).trim().replace(/^#/, "");
  return /^[0-9a-f]{6}$/i.test(clean) ? parseInt(clean, 16) : null;
}

function _resolveRingEffectsEnum() {
  const fx = (globalThis.foundry?.canvas?.placeables?.tokens?.TokenRing ?? globalThis.TokenRing)?.effects || {};
  return { DISABLED: Number(fx.DISABLED) || 0, ENABLED: Number(fx.ENABLED) || 1, RING_PULSE: Number(fx.RING_PULSE) || 2 };
}

const _resolveTokenId = (token) => String(token?.id ?? token?.document?.id ?? "");

function _hasStatus(actor, statusId) {
  if (!actor) return false;
  if (actor.statuses?.has?.(statusId)) return true;
  for (const ef of (actor.effects || [])) {
    if (ef && !ef.disabled && ef.statuses?.has?.(statusId)) return true;
  }
  return false;
}

function _readFlag(doc, key) {
  if (!doc) return undefined;
  try { if (typeof doc.getFlag === "function") return doc.getFlag(NS, key); } catch { /* fallback */ }
  return doc.flags?.[NS]?.[key];
}

function _hasActiveOverwatch(actor, tokenDoc) {
  for (const holder of [actor, tokenDoc]) {
    const ow = _readFlag(holder, "overwatch");
    if (ow === true || (ow && typeof ow === "object" && ow.active === true)) return true;
  }
  return false;
}

function _isTokenDefeated(token, actor, combat, tokenId) {
  if (token?.defeated === true || token?.combatant?.defeated === true) return true;
  if (_hasStatus(actor, "dead")) return true;
  if (actor?.type === "horde") {
    const start = Number(actor.system?.magnitude?.start) || 0;
    if (start > 0 && (Number(actor.system?.magnitude?.value) || 0) <= 0) return true;
  }
  if (combat?.combatants && tokenId) {
    for (const c of combat.combatants) {
      const cid = String(c?.tokenId ?? c?.token?.id ?? "");
      if (cid === tokenId && (c.defeated === true || c.isDefeated === true)) return true;
    }
  }
  return false;
}

function _isActorCritical(actor) {
  const wounds = actor?.system?.wounds;
  if (!wounds || typeof wounds !== "object") return false;
  if ((Number(wounds.critical) || 0) > 0) return true;
  if (wounds.value === undefined || wounds.value === null || wounds.value === "") return false;
  const val = Number(wounds.value);
  if (!Number.isFinite(val) || val > 0) return false;
  // Исключаем технику/корабли/орды с незаполненными wounds { value: 0, max: 0 }
  if (actor.type === "vehicle" || actor.type === "ship" || actor.type === "horde") return false;
  if (wounds.max !== undefined && wounds.max !== null && Number(wounds.max) === 0 && val === 0) return false;
  return true;
}

function _isActorBleeding(actor) {
  if (!actor) return false;
  const cond = actor.system?.conditions || {};
  if (cond.bleeding || cond.haemorrhaging) return true;
  if ((Number(cond.bleedingLevel) || 0) > 0 || (Number(cond.haemorrhagingLevel) || 0) > 0) return true;
  return _hasStatus(actor, "bleeding") || _hasStatus(actor, "haemorrhaging");
}

/**
 * Чистый резолвер состояния динамического кольца токена (100% тестируется в Node).
 * Приоритет: defeated → critical → bleeding → turn → overwatch → none.
 */
export function resolveTokenRingState(token, { activeCombatantTokenId = "", combat = null } = {}) {
  if (!token || typeof token !== "object") return { ...NONE_STATE };

  const doc = token.document ?? token;
  const actor = token.actor ?? doc?.actor ?? null;
  const tokenId = _resolveTokenId(token);
  const effCombat = combat ?? globalThis.game?.combat ?? null;
  const activeId = activeCombatantTokenId
    ? String(activeCombatantTokenId)
    : String(effCombat?.combatant?.tokenId ?? effCombat?.combatant?.token?.id ?? "");

  if (_isTokenDefeated(token, actor, effCombat, tokenId)) {
    return { key: "defeated", color: TOKEN_RING_PALETTE.defeated, pulse: false, backgroundColor: TOKEN_RING_BG_PALETTE.defeated, reason: "Выбыл из боя" };
  }
  if (_isActorCritical(actor)) {
    return { key: "critical", color: TOKEN_RING_PALETTE.critical, pulse: true, backgroundColor: TOKEN_RING_BG_PALETTE.critical, reason: "Критический урон" };
  }
  if (_isActorBleeding(actor)) {
    return { key: "bleeding", color: TOKEN_RING_PALETTE.bleeding, pulse: true, backgroundColor: TOKEN_RING_BG_PALETTE.bleeding, reason: "Кровотечение" };
  }
  if (activeId && tokenId && tokenId === activeId) {
    return { key: "turn", color: TOKEN_RING_PALETTE.turn, pulse: true, backgroundColor: TOKEN_RING_BG_PALETTE.turn, reason: "Активный ход" };
  }
  if (_hasActiveOverwatch(actor, doc)) {
    return { key: "overwatch", color: TOKEN_RING_PALETTE.overwatch, pulse: false, backgroundColor: TOKEN_RING_BG_PALETTE.overwatch, reason: "Перехват (Overwatch)" };
  }
  return { ...NONE_STATE };
}

/**
 * Безопасно применяет визуальное состояние к нативному кольцу Foundry v14 (`token.ring`).
 * Никогда не бросает исключения на v13, выключенных кольцах или в headless-среде.
 */
export function applyTokenRingVisual(token, state, { force = false } = {}) {
  if (!token || token.destroyed) return false;
  if (!force && !_isDynamicRingsEnabled()) return false;
  const ring = token.ring;
  if (!ring?.enabled || typeof ring.configureVisuals !== "function") return false;

  const st = state && typeof state === "object" ? state : NONE_STATE;
  const fx = _resolveRingEffectsEnum();
  const reduced = _isReducedMotion();
  const tid = _resolveTokenId(token);

  try {
    if (!st.key || st.key === "none" || st.color === null || st.color === undefined) {
      const docRing = token.document?.ring;
      const docRingCol = docRing?.colors?.ring;
      const docBgCol = docRing?.colors?.background;
      const resetPayload = {};
      if (docRingCol !== undefined && docRingCol !== null && docRingCol !== "") {
        resetPayload.ringColor = _toColor(docRingCol);
      }
      if (docBgCol !== undefined && docBgCol !== null && docBgCol !== "") {
        resetPayload.backgroundColor = _toColor(docBgCol);
      }
      if (Number.isFinite(Number(docRing?.effects))) {
        resetPayload.effects = Number(docRing.effects);
      }
      ring.configureVisuals(resetPayload);
      if (tid) _styledTokenIds.delete(tid);
      return true;
    }

    const ringColor = _toColor(st.color);
    if (ringColor === null) return false;
    const backgroundColor = st.backgroundColor !== null && st.backgroundColor !== undefined
      ? _toColor(st.backgroundColor)
      : null;
    const effects = (st.pulse && !reduced) ? (fx.ENABLED | fx.RING_PULSE) : fx.ENABLED;
    const visuals = { ringColor, effects };
    if (backgroundColor !== null) visuals.backgroundColor = backgroundColor;

    ring.configureVisuals(visuals);
    if (tid) _styledTokenIds.add(tid);
    return true;
  } catch {
    return false;
  }
}

/**
 * Запускает разовую вспышку кольца токена Foundry v14 (`token.ring.flashColor`).
 * Уважает настройку клиента `enableDynamicTokenRings` и `prefers-reduced-motion`.
 */
export function flashTokenRing(token, { color = TOKEN_RING_PALETTE.turn, duration = 900, kind = "pulse" } = {}) {
  if (!token || token.destroyed || !_isDynamicRingsEnabled() || _isReducedMotion()) return false;
  const ring = token.ring;
  if (!ring?.enabled || typeof ring.flashColor !== "function") return false;

  const colorObj = _toColor(color);
  if (colorObj === null) return false;

  const dur = Math.max(150, Math.min(3000, Math.round(Number(duration) || 900)));
  const animOpts = { duration: dur };
  const trCls = globalThis.foundry?.canvas?.placeables?.tokens?.TokenRing ?? globalThis.TokenRing;
  if (typeof trCls?.createSpikeEasing === "function" && (kind === "pulse" || kind === "spike")) {
    try {
      animOpts.easing = trCls.createSpikeEasing(0.25);
    } catch {
      /* optional easing */
    }
  }

  try {
    ring.flashColor(colorObj, animOpts);
    return true;
  } catch {
    return false;
  }
}

function _findCanvasToken({ tokenUuid = "", tokenId = "", actorUuid = "", actorId = "" } = {}) {
  const tokens = globalThis.canvas?.tokens?.placeables || [];
  if (!tokens.length) return null;
  if (tokenUuid) {
    const byUuid = tokens.find(t => (t?.document?.uuid || t?.uuid) === tokenUuid);
    if (byUuid) return byUuid;
  }
  if (tokenId) {
    const byId = tokens.find(t => _resolveTokenId(t) === String(tokenId));
    if (byId) return byId;
  }
  if (actorUuid) {
    const byActorUuid = tokens.find(t => (t?.actor?.uuid || t?.document?.actor?.uuid) === actorUuid);
    if (byActorUuid) return byActorUuid;
  }
  if (actorId) {
    const byActorId = tokens.find(t => (t?.actor?.id || t?.document?.actorId) === String(actorId));
    if (byActorId) return byActorId;
  }
  return null;
}

function _resolveEventTokens(payload) {
  const fromToken = _findCanvasToken({
    tokenUuid: payload.attackerTokenUuid || payload.fromTokenUuid || payload.casterTokenUuid || "",
    tokenId: payload.attackerTokenId || payload.fromTokenId || payload.casterTokenId || "",
    actorUuid: payload.attackerUuid || payload.casterUuid || "",
    actorId: payload.attackerId || payload.fromId || payload.casterId || payload.attackerActor?.id || ""
  });
  const toToken = _findCanvasToken({
    tokenUuid: payload.targetTokenUuid || payload.toTokenUuid || "",
    tokenId: payload.targetTokenId || payload.toTokenId || "",
    actorUuid: payload.targetUuid || "",
    actorId: payload.targetId || payload.toId || payload.targetActor?.id || ""
  });
  const subjectToken = _findCanvasToken({
    tokenUuid: payload.tokenUuid || "",
    tokenId: payload.tokenId || "",
    actorUuid: payload.actorUuid || "",
    actorId: payload.actorId || ""
  });
  return { fromToken, toToken, subjectToken };
}

/** Реагирует на хук `warhammer-dbc.combatVfx`, подсвечивая кольцо щита или Варпа. */
export function handleCombatVfxRingFlash(payload) {
  if (!payload || typeof payload !== "object") return false;
  const kind = String(payload.kind || payload.type || "").trim().toLowerCase();
  const { fromToken, toToken, subjectToken } = _resolveEventTokens(payload);

  if (kind === "shield" || kind === "shieldripple" || kind === "deflector" || kind === "voidshield" || payload.shieldBlocked || payload.shieldKind) {
    const tok = toToken || subjectToken || fromToken;
    const isVoid = kind === "voidshield" || String(payload.shieldKind || "").toLowerCase() === "void";
    return flashTokenRing(tok, {
      color: isVoid ? TOKEN_RING_PALETTE.voidShield : TOKEN_RING_PALETTE.shield,
      duration: 850,
      kind: "pulse"
    });
  }

  if (kind === "warp" || kind === "warppulse" || kind === "psychic" || kind === "phenomena" || kind === "perils") {
    const tok = fromToken || subjectToken || toToken;
    const severe = Boolean(payload.phenomena || kind === "phenomena" || kind === "perils");
    return flashTokenRing(tok, {
      color: TOKEN_RING_PALETTE.warp,
      duration: severe ? 1200 : 900,
      kind: "pulse"
    });
  }

  if (kind === "squad" || kind === "command") {
    const tok = subjectToken || toToken || fromToken;
    return flashTokenRing(tok, { color: TOKEN_RING_PALETTE.squad, duration: 850, kind: "pulse" });
  }

  return false;
}

/** Реагирует на хук `warhammer-dbc.voidCombatFx`, подсвечивая Пустотный щит и криты кораблей. */
export function handleVoidCombatFxRingFlash(payload) {
  if (!payload || typeof payload !== "object") return false;
  const kind = String(payload.kind || payload.weaponType || "").trim().toLowerCase();
  const { fromToken, toToken, subjectToken } = _resolveEventTokens(payload);

  if (kind === "voidshield" || kind === "shield") {
    const tok = toToken || fromToken || subjectToken;
    return flashTokenRing(tok, { color: TOKEN_RING_PALETTE.voidShield, duration: 950, kind: "pulse" });
  }
  if (kind === "criticalhit") {
    const tok = toToken || subjectToken;
    return flashTokenRing(tok, { color: TOKEN_RING_PALETTE.critical, duration: 1150, kind: "pulse" });
  }
  if (kind === "damagecontrol") {
    const tok = toToken || subjectToken || fromToken;
    return flashTokenRing(tok, { color: TOKEN_RING_PALETTE.squad, duration: 900, kind: "pulse" });
  }
  return false;
}

/** Пересчитывает и обновляет динамические кольца для всех токенов на активной сцене. */
export function refreshAllTokenRings({ combat = null } = {}) {
  const c = globalThis.canvas;
  if (!c?.ready) return 0;
  const tokens = c.tokens?.placeables || [];
  if (!tokens.length) return 0;

  if (!_isDynamicRingsEnabled()) {
    let cleared = 0;
    for (const tok of tokens) {
      const tid = _resolveTokenId(tok);
      if (tid && _styledTokenIds.has(tid)) {
        if (applyTokenRingVisual(tok, NONE_STATE, { force: true })) cleared++;
      }
    }
    _styledTokenIds.clear();
    return cleared;
  }

  const effCombat = combat ?? globalThis.game?.combat ?? null;
  const activeCombatantTokenId = String(effCombat?.combatant?.tokenId ?? effCombat?.combatant?.token?.id ?? "");
  let updated = 0;
  for (const tok of tokens) {
    if (!tok || tok.destroyed || !tok.ring?.enabled) continue;
    const state = resolveTokenRingState(tok, { activeCombatantTokenId, combat: effCombat });
    const tid = _resolveTokenId(tok);
    if (state.key === "none" && tid && !_styledTokenIds.has(tid)) continue;
    if (applyTokenRingVisual(tok, state)) updated++;
  }
  return updated;
}

/** Останавливает запланированные обновления и очищает отслеживаемые кольца при выгрузке сцены. */
export function teardownDynamicTokenRings() {
  if (_refreshRafId && typeof globalThis.cancelAnimationFrame === "function") {
    globalThis.cancelAnimationFrame(_refreshRafId);
  }
  _refreshRafId = 0;
  const tokens = globalThis.canvas?.tokens?.placeables || [];
  for (const tok of tokens) {
    const tid = _resolveTokenId(tok);
    if (tid && _styledTokenIds.has(tid)) {
      applyTokenRingVisual(tok, NONE_STATE, { force: true });
    }
  }
  _styledTokenIds.clear();
}

function _scheduleRefresh() {
  if (_refreshRafId) return;
  if (typeof globalThis.requestAnimationFrame === "function") {
    _refreshRafId = globalThis.requestAnimationFrame(() => {
      _refreshRafId = 0;
      refreshAllTokenRings();
    });
  } else {
    refreshAllTokenRings();
  }
}

function _isRelevantActorChange(change) {
  if (!change || typeof change !== "object") return true;
  const sys = change.system;
  if (sys && ("wounds" in sys || "conditions" in sys || "magnitude" in sys)) return true;
  const wh = change.flags?.[NS];
  if (wh && typeof wh === "object" && ("overwatch" in wh || "-=overwatch" in wh)) return true;
  return false;
}

function _isRelevantTokenChange(change) {
  if (!change || typeof change !== "object") return true;
  return "ring" in change || "hidden" in change || "flags" in change || "delta" in change || "actorData" in change;
}

/** Регистрирует клиентскую настройку динамических колец токенов (идемпотентно). */
export function registerDynamicTokenRingSettings() {
  if (typeof globalThis.game?.settings?.register !== "function") return false;
  if (globalThis.game.settings.settings?.has?.("warhammer-dbc.enableDynamicTokenRings")) return false;
  globalThis.game.settings.register("warhammer-dbc", "enableDynamicTokenRings", {
    name: "Динамические кольца токенов (Foundry v14)",
    hint: "Автоматическая подсветка и вспышки нативных колец токенов v14: активный ход, крит/кровотечение, Перехват, блок щита и Варп-феномены.",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => refreshAllTokenRings()
  });
  return true;
}

/** Идемпотентно подключает все хуки жизненного цикла динамических колец токенов v14. */
export function initDynamicTokenRings() {
  if (_hooksRegistered || typeof globalThis.Hooks?.on !== "function") return false;
  _hooksRegistered = true;
  globalThis.Hooks.on("canvasReady", () => refreshAllTokenRings());
  globalThis.Hooks.on("updateCombat", () => _scheduleRefresh());
  globalThis.Hooks.on("updateCombatant", (_cb, change) => { if (!change || "defeated" in change || "initiative" in change) _scheduleRefresh(); });
  globalThis.Hooks.on("deleteCombat", () => _scheduleRefresh());
  globalThis.Hooks.on("updateActor", (_actor, change) => { if (_isRelevantActorChange(change)) _scheduleRefresh(); });
  globalThis.Hooks.on("updateToken", (_doc, change) => { if (_isRelevantTokenChange(change)) _scheduleRefresh(); });
  const onEffect = (eff) => { if (eff?.parent?.documentName === "Actor" || eff?.statuses?.size) _scheduleRefresh(); };
  globalThis.Hooks.on("createActiveEffect", onEffect);
  globalThis.Hooks.on("updateActiveEffect", onEffect);
  globalThis.Hooks.on("deleteActiveEffect", onEffect);
  globalThis.Hooks.on("warhammer-dbc.combatVfx", payload => handleCombatVfxRingFlash(payload));
  globalThis.Hooks.on("warhammer-dbc.voidCombatFx", payload => handleVoidCombatFxRingFlash(payload));
  globalThis.Hooks.on("canvasTearDown", () => teardownDynamicTokenRings());
  return true;
}
