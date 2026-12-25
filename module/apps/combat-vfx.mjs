// module/apps/combat-vfx.mjs
// Лёгкий встроенный PIXI-движок боевых VFX и тактических конусов Перехвата (Overwatch).
// Слой L4 (module/apps/*): ноль внешних модулей, zero memory leaks, уважает prefers-reduced-motion.

import { NS } from "../helpers/html.mjs";

export const COMBAT_VFX_SETTING_KEY = "enableCombatVfx";
export const OVERWATCH_OVERLAY_SETTING_KEY = "enableOverwatchOverlay";

const DEG_TO_RAD = Math.PI / 180;

export const WEAPON_VFX_PRESETS = Object.freeze({
  bolt:     Object.freeze({ style: "bolt",     primaryColor: "#ff9b3d", coreColor: "#fff2cc", glowColor: "#ff5a1f", width: 3.2, durationMs: 340, count: 3, isBeam: false, isCone: false }),
  las:      Object.freeze({ style: "las",      primaryColor: "#ff2e4c", coreColor: "#ffe6ec", glowColor: "#ff1133", width: 2.6, durationMs: 260, count: 1, isBeam: true,  isCone: false }),
  plasma:   Object.freeze({ style: "plasma",   primaryColor: "#45e3ff", coreColor: "#e8fdff", glowColor: "#1a8cff", width: 4.6, durationMs: 440, count: 1, isBeam: false, isCone: false }),
  melta:    Object.freeze({ style: "melta",    primaryColor: "#ff7828", coreColor: "#fff6c8", glowColor: "#ff3b00", width: 6.4, durationMs: 420, count: 1, isBeam: true,  isCone: false }),
  flame:    Object.freeze({ style: "flame",    primaryColor: "#ff6a1a", coreColor: "#fff099", glowColor: "#d92600", width: 22,  durationMs: 540, count: 5, isBeam: false, isCone: true  }),
  shuriken: Object.freeze({ style: "shuriken", primaryColor: "#d4f3ff", coreColor: "#ffffff", glowColor: "#66c7ff", width: 2.0, durationMs: 300, count: 5, isBeam: false, isCone: false }),
  splinter: Object.freeze({ style: "splinter", primaryColor: "#7cff52", coreColor: "#eeffdb", glowColor: "#29c43a", width: 2.0, durationMs: 300, count: 5, isBeam: false, isCone: false }),
  lance:    Object.freeze({ style: "lance",    primaryColor: "#ff3858", coreColor: "#fff0f4", glowColor: "#ff1744", width: 6.0, durationMs: 560, count: 1, isBeam: true,  isCone: false }),
  macro:    Object.freeze({ style: "macro",    primaryColor: "#ffb84d", coreColor: "#fff6d6", glowColor: "#ff6d1f", width: 4.8, durationMs: 520, count: 6, isBeam: false, isCone: false }),
  psychic:  Object.freeze({ style: "psychic",  primaryColor: "#b56bff", coreColor: "#f3e6ff", glowColor: "#7a29ff", width: 4.0, durationMs: 500, count: 2, isBeam: true,  isCone: false }),
  melee:    Object.freeze({ style: "melee",    primaryColor: "#e8eef5", coreColor: "#ffffff", glowColor: "#d4af5f", width: 3.6, durationMs: 260, count: 1, isBeam: false, isCone: false })
});

const SHIELD_PALETTES = Object.freeze({
  deflector: Object.freeze({ primary: 0x5ce6ff, accent: 0xffd978, glow: 0x2bb8ff }),
  void:      Object.freeze({ primary: 0x3b7bff, accent: 0x9dc4ff, glow: 0x1c47d6 }),
  warp:      Object.freeze({ primary: 0xb96bff, accent: 0xf0d6ff, glow: 0x7a29e6 }),
  power:     Object.freeze({ primary: 0xffb838, accent: 0xfff0b8, glow: 0xff7e14 })
});

const RE_PSYCHIC = /psychic|warp|witchfire|smite|psych|психо|варп|колдов|молния\s+варп/i;
const RE_LANCE = /лэнс|bright\s*lance|dark\s*lance|pulsar\s*lance|lance\s*batter|копь[её]\s*свет|тёмн[а-яё]*\s*копь/i;
const RE_MACRO = /макробатар|макропушк|макрооруд|нова-?пушк|нова-?оруд|macrobatter|macrocannon|nova\s*cannon|торпед|torpedo|bombard|бомбард/i;
const RE_FLAME = /flam|pyro|incinerat|burna|огнем[её]т|инсинерат|промети|пламем[её]т/i;
const RE_MELTA = /melta|fusion|inferno\s*pistol|thermal|мельт|фузион|термальн/i;
const RE_PLASMA = /plasma|плазм|гекатер/i;
const RE_SPLINTER = /splinter|осколочн|щепком[её]т|иглом[её]т/i;
const RE_SHURIKEN = /shuriken|сюрикен|монофиламент|monofilament/i;
const RE_LAS = /lasgun|laspistol|lascannon|lascarbine|laslock|multilas|hot-?shot|hellgun|darklight|лазган|лазпистол|лазпушк|лазвинтовк|лазкарабин|лазер|мультилаз|хэллган|тёмносвет/i;
const RE_BOLT = /bolt|болт|автопушк|стаб|autocannon|stubber|shotgun|дробовик/i;

const _activeAnimations = new Set();
let _overwatchContainer = null;
let _hooksRegistered = false;
let _overwatchRafId = 0;

function _hexToInt(color, fallback = 0xffffff) {
  if (typeof color === "number" && Number.isFinite(color)) return color >>> 0;
  const clean = String(color || "").trim().replace(/^#/, "");
  return /^[0-9a-f]{6}$/i.test(clean) ? parseInt(clean, 16) : fallback;
}

const _clamp01 = v => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const _nowMs = () => (typeof globalThis.performance?.now === "function" ? globalThis.performance.now() : Date.now());

function _isReducedMotion() {
  try { return Boolean(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches); } catch { return false; }
}

function _getClientSetting(key, fallback = true) {
  try {
    if (typeof globalThis.game?.settings?.get === "function") return Boolean(globalThis.game.settings.get(NS, key));
  } catch { /* setting not registered yet */ }
  return fallback;
}

function _normalizePropKeys(props, weapon) {
  const out = new Set();
  const push = (val) => {
    if (!val) return;
    if (typeof val === "string") {
      for (const tok of val.split(/[,;/|]+/)) {
        const clean = tok.trim().toLowerCase().replace(/\([^)]*\)/g, "").trim();
        if (clean) out.add(clean);
      }
    } else if (typeof val === "object") {
      const k = String(val.key || val.id || val.name || "").trim().toLowerCase();
      if (k) out.add(k);
    }
  };
  if (Array.isArray(props) || props instanceof Set) props.forEach(push);
  else if (typeof props === "string") push(props);
  else if (props && typeof props === "object") for (const [k, v] of Object.entries(props)) if (v) push(k);
  const sys = weapon?.system || {};
  if (typeof sys.special === "string") push(sys.special);
  if (Array.isArray(sys.shipProps)) sys.shipProps.forEach(push);
  if (Array.isArray(sys.properties)) sys.properties.forEach(push);
  return out;
}

/**
 * Классифицирует оружие / психосилу в один из 11 стилей визуальных эффектов:
 * bolt, las, plasma, melta, flame, shuriken, splinter, lance, macro, psychic, melee.
 */
export function classifyWeaponVfx(weapon = null, {
  damageType = "", subtype = "", props = [], name = "", isPsychic = false, isMelee = false
} = {}) {
  const sys = weapon?.system || {};
  const itemType = String(weapon?.type || "").trim().toLowerCase();
  const wName = String(name || weapon?.name || "").trim().toLowerCase();
  const wType = String(sys.weaponType || weapon?.weaponType || "").trim().toLowerCase();
  const wClass = String(sys.weaponClass || weapon?.weaponClass || "").trim().toLowerCase();
  const shipWType = String(sys.weapon?.wType || weapon?.wType || "").trim().toLowerCase();
  const dt = String(damageType || sys.damageType || weapon?.damageType || "").trim().toLowerCase();
  const sub = String(subtype || sys.damageSubtype || weapon?.subtype || "").trim().toLowerCase();
  const propKeys = _normalizePropKeys(props, weapon);
  const meleeFlag = Boolean(isMelee || wClass === "melee");

  let style = "bolt";
  if (isPsychic || itemType === "psychicpower" || itemType === "navigatorpower"
    || dt === "warp" || sub === "warp" || propKeys.has("warpweapon") || propKeys.has("psychic")
    || (!meleeFlag && (wType === "psychic" || RE_PSYCHIC.test(wName)))) {
    style = "psychic";
  } else if (shipWType === "lance" || (!meleeFlag && RE_LANCE.test(wName))) {
    style = "lance";
  } else if (shipWType === "macrobattery" || shipWType === "nova" || shipWType === "torpedo" || (!meleeFlag && RE_MACRO.test(wName))) {
    style = "macro";
  } else if (meleeFlag
    || (!wClass && ["chain", "power", "shock", "primitive"].includes(wType)
      && !RE_BOLT.test(wName) && !RE_LAS.test(wName) && !RE_PLASMA.test(wName))) {
    style = "melee";
  } else if (wType === "flame" || sub === "fl" || dt === "flame" || dt === "fire"
    || propKeys.has("flame") || propKeys.has("spray") || RE_FLAME.test(wName)) {
    style = "flame";
  } else if (wType === "melta" || wType === "fusion" || sub === "ml" || propKeys.has("melta") || RE_MELTA.test(wName)) {
    style = "melta";
  } else if (wType === "plasma" || sub === "pl" || propKeys.has("maximal") || RE_PLASMA.test(wName)) {
    style = "plasma";
  } else if (wType === "splinter" || propKeys.has("splinter") || RE_SPLINTER.test(wName)) {
    style = "splinter";
  } else if (wType === "shuriken" || wType === "monofilament" || propKeys.has("shuriken") || RE_SHURIKEN.test(wName)) {
    style = "shuriken";
  } else if (wType === "laser" || wType === "darklight" || wType === "prisma" || sub === "ls" || RE_LAS.test(wName) || dt === "energy") {
    style = "las";
  }
  return { ...WEAPON_VFX_PRESETS[style] };
}

function _parseRangeNumber(raw) {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  const m = String(raw ?? "").match(/(\d+(?:\.\d+)?)/);
  const n = m ? Number(m[1]) : NaN;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function _findActorWeapon(actor, weaponId) {
  if (!actor || !weaponId) return null;
  if (typeof actor.items?.get === "function") return actor.items.get(weaponId) || null;
  const arr = Array.isArray(actor.items) ? actor.items : (actor.items?.contents || []);
  return arr.find(i => (i?.id ?? i?._id) === weaponId) || null;
}

/**
 * Вычисляет геометрию тактического конуса Перехвата (Overwatch) для токена.
 * Направление: Foundry Token facing (`rotation = 0°` → +Y / юг), либо `directionRad`/`targetPoint`.
 */
export function computeOverwatchConeGeometry(token, flagData = {}, { gridSize = 100, gridDistance = 1, gridUnits = "" } = {}) {
  const gSize = Math.max(16, Number(gridSize) || 100);
  const gDist = Math.max(0.1, Number(gridDistance) || 1);
  const doc = token?.document || {};
  const w = Number(token?.w) || ((Number(doc.width) || 1) * gSize);
  const h = Number(token?.h) || ((Number(doc.height) || 1) * gSize);
  const ox = Number.isFinite(token?.center?.x) ? token.center.x : ((Number(doc.x ?? token?.x) || 0) + w * 0.5);
  const oy = Number.isFinite(token?.center?.y) ? token.center.y : ((Number(doc.y ?? token?.y) || 0) + h * 0.5);
  const hullRadiusPx = Math.max(w, h) * 0.48;

  const flag = (flagData && typeof flagData === "object") ? flagData : {};
  let directionRad;
  if (Number.isFinite(Number(flag.directionRad))) {
    directionRad = Number(flag.directionRad);
  } else if (flag.targetPoint && Number.isFinite(Number(flag.targetPoint.x)) && Number.isFinite(Number(flag.targetPoint.y))) {
    directionRad = Math.atan2(Number(flag.targetPoint.y) - oy, Number(flag.targetPoint.x) - ox);
  } else {
    const rotDeg = Number.isFinite(Number(flag.directionDeg))
      ? Number(flag.directionDeg)
      : (Number(doc.rotation ?? token?.rotation) || 0);
    directionRad = (rotDeg + 90) * DEG_TO_RAD;
  }

  const angleDeg = Math.max(15, Math.min(360, Number(flag.coneAngle ?? flag.angleDeg) || 45));
  const halfAngleRad = (angleDeg * 0.5) * DEG_TO_RAD;
  const weapon = _findActorWeapon(token?.actor, flag.weaponId);
  const weaponName = String(flag.weaponName || weapon?.name || "").trim();
  const weaponRangeMeters = _parseRangeNumber(flag.rangeMeters ?? flag.range ?? weapon?.system?.range);
  const minR = gSize * 2.5;
  const maxR = Number.isFinite(Number(flag.maxRadiusPx)) && Number(flag.maxRadiusPx) > 0 ? Number(flag.maxRadiusPx) : gSize * 10;

  let radiusPx;
  if (Number.isFinite(Number(flag.radiusPx)) && Number(flag.radiusPx) > 0) {
    radiusPx = Number(flag.radiusPx);
  } else {
    const meters = weaponRangeMeters > 0 ? weaponRangeMeters : 12;
    radiusPx = Math.max(minR, Math.min(maxR, (meters / gDist) * gSize));
  }

  const label = weaponName ? `ПЕРЕХВАТ · ${weaponName}` : "ПЕРЕХВАТ";
  const labelR = Math.max(hullRadiusPx + 28, radiusPx * 0.62);
  return {
    origin: { x: ox, y: oy }, hullRadiusPx, directionRad, angleDeg, halfAngleRad,
    startRad: directionRad - halfAngleRad, endRad: directionRad + halfAngleRad,
    radiusPx, weaponRangeMeters, weaponName, mode: String(flag.mode || "single"),
    gridUnits: String(gridUnits || ""), label,
    labelPos: { x: ox + Math.cos(directionRad) * labelR, y: oy + Math.sin(directionRad) * labelR }
  };
}

// ── Планировщик анимаций PIXI с гарантированной очисткой ─────────────────────

function _getVfxParent() {
  const c = globalThis.canvas;
  return c?.ready ? (c.controls || c.interface || c.stage || null) : null;
}

function _startTimedAnimation(durationMs, onFrame) {
  if (!_getClientSetting(COMBAT_VFX_SETTING_KEY, true) || _isReducedMotion()) return null;
  const PIXI = globalThis.PIXI, parent = _getVfxParent();
  if (!PIXI?.Container || !PIXI?.Graphics || !parent?.addChild) return null;

  const container = new PIXI.Container();
  container.name = "warhammer-dbc-combat-vfx";
  container.eventMode = "none";
  container.interactiveChildren = false;
  container.zIndex = 60;
  const gfx = new PIXI.Graphics();
  gfx.eventMode = "none";
  container.addChild(gfx);
  parent.addChild(container);

  const dur = Math.max(80, Number(durationMs) || 350);
  const startAt = _nowMs();
  const ticker = globalThis.canvas?.app?.ticker || PIXI.Ticker?.shared || null;

  const handle = {
    container, ticker, onTick: null, rafId: 0, done: false,
    cancel() {
      if (handle.done) return;
      handle.done = true;
      if (handle.onTick && handle.ticker?.remove) {
        try { handle.ticker.remove(handle.onTick); } catch { /* ignore */ }
      }
      if (handle.rafId && typeof globalThis.cancelAnimationFrame === "function") globalThis.cancelAnimationFrame(handle.rafId);
      handle.onTick = null;
      handle.rafId = 0;
      try { container.parent?.removeChild?.(container); } catch { /* ignore */ }
      try { container.destroy?.({ children: true }); } catch { /* ignore */ }
      _activeAnimations.delete(handle);
    }
  };
  if (_activeAnimations.size >= 32) { _activeAnimations.values().next().value?.cancel?.(); }
  _activeAnimations.add(handle);

  const step = () => {
    if (handle.done || container.destroyed) { handle.cancel(); return; }
    const u = _clamp01((_nowMs() - startAt) / dur);
    try { gfx.clear(); onFrame(gfx, u); } catch { handle.cancel(); return; }
    if (u >= 1) handle.cancel();
    else if (!handle.onTick && typeof globalThis.requestAnimationFrame === "function") {
      handle.rafId = globalThis.requestAnimationFrame(step);
    }
  };

  if (ticker?.add && ticker?.remove) {
    handle.onTick = () => step();
    ticker.add(handle.onTick);
    step();
  } else if (typeof globalThis.requestAnimationFrame === "function") {
    step();
  } else {
    step();
    handle.cancel();
  }
  return handle;
}

// ── Встроенные PIXI-эффекты: трассеры, щиты, варп-импульс ───────────────────

/** Проигрывает трассер снаряда, луч, огнемётный конус или дугу ближнего боя. */
export function playWeaponTracer(fromPt, toPt, vfxSpec = null) {
  if (!fromPt || !toPt) return null;
  const fx = Number(fromPt.x), fy = Number(fromPt.y), tx = Number(toPt.x), ty = Number(toPt.y);
  if (![fx, fy, tx, ty].every(Number.isFinite)) return null;

  const spec = { ...WEAPON_VFX_PRESETS.bolt, ...(vfxSpec || {}) };
  const primary = _hexToInt(spec.primaryColor, 0xff9b3d);
  const core = _hexToInt(spec.coreColor, 0xffffff);
  const glow = _hexToInt(spec.glowColor, primary);
  const width = Math.max(1.4, Number(spec.width) || 3);
  const count = Math.max(1, Math.min(8, Math.round(Number(spec.count) || 1)));
  const dx = tx - fx, dy = ty - fy, dist = Math.hypot(dx, dy) || 1;
  const ang = Math.atan2(dy, dx), nx = -dy / dist, ny = dx / dist;

  return _startTimedAnimation(spec.durationMs, (g, u) => {
    const fade = u < 0.7 ? 1 : (1 - (u - 0.7) / 0.3);

    if (spec.isCone) {
      const reach = Math.max(60, Math.min(dist, 420)) * Math.min(1, u * 1.45);
      const halfSpread = 0.28 + u * 0.08;
      const a0 = ang - halfSpread, a1 = ang + halfSpread;
      g.lineStyle(0).beginFill(glow, 0.28 * fade)
        .moveTo(fx, fy).lineTo(fx + Math.cos(a0) * reach, fy + Math.sin(a0) * reach).arc(fx, fy, reach, a0, a1, false).closePath().endFill();
      const innerR = reach * 0.72, i0 = ang - halfSpread * 0.65, i1 = ang + halfSpread * 0.65;
      g.beginFill(primary, 0.42 * fade)
        .moveTo(fx, fy).lineTo(fx + Math.cos(i0) * innerR, fy + Math.sin(i0) * innerR).arc(fx, fy, innerR, i0, i1, false).closePath().endFill();
      for (let i = 0; i < count; i++) {
        const sa = ang + (((i + 0.5) / count) - 0.5) * halfSpread * 1.6;
        const sr = reach * (0.35 + ((u * 1.3 + i * 0.19) % 0.65));
        g.beginFill(core, 0.85 * fade).drawCircle(fx + Math.cos(sa) * sr, fy + Math.sin(sa) * sr, 2.8 + (1 - u) * 3).endFill();
      }
      return;
    }

    if (spec.style === "melee") {
      const sweepR = Math.max(28, Math.min(54, dist * 0.45 + 24));
      const s0 = ang - 0.825, curEnd = s0 + 1.65 * Math.min(1, u * 1.5), trailStart = s0 + 1.65 * Math.max(0, (u - 0.22) * 1.25);
      const cx = fx + dx * 0.65, cy = fy + dy * 0.65;
      if (curEnd > trailStart) {
        g.lineStyle(width * 2.4, glow, 0.35 * fade).moveTo(cx + Math.cos(trailStart) * sweepR, cy + Math.sin(trailStart) * sweepR).arc(cx, cy, sweepR, trailStart, curEnd, false);
        g.lineStyle(width, core, 0.95 * fade).moveTo(cx + Math.cos(trailStart) * sweepR, cy + Math.sin(trailStart) * sweepR).arc(cx, cy, sweepR, trailStart, curEnd, false);
      }
      g.lineStyle(1.6, glow, 0.7 * fade).drawCircle(tx, ty, 6 + u * 18);
      return;
    }

    if (spec.isBeam) {
      const alpha = u < 0.15 ? (u / 0.15) : (u < 0.65 ? 1 : (1 - (u - 0.65) / 0.35));
      const drawPath = (wPx, col, a) => {
        g.lineStyle(wPx, col, a).moveTo(fx, fy);
        if (spec.style === "psychic") {
          for (let i = 1; i < 7; i++) {
            const frac = i / 7, jitter = Math.sin(u * 28 + i * 2.3) * 9;
            g.lineTo(fx + dx * frac + nx * jitter, fy + dy * frac + ny * jitter);
          }
        }
        g.lineTo(tx, ty);
      };
      drawPath(width * 2.8, glow, 0.28 * alpha);
      drawPath(width * 1.3, primary, 0.85 * alpha);
      drawPath(Math.max(1.2, width * 0.5), core, 0.96 * alpha);
      g.lineStyle(0).beginFill(core, 0.85 * alpha).drawCircle(fx, fy, width * 1.3).endFill();
      g.lineStyle(1.8, primary, 0.85 * alpha).drawCircle(tx, ty, 5 + u * 20);
      return;
    }

    const stagger = count > 1 ? 0.36 / (count - 1) : 0;
    for (let i = 0; i < count; i++) {
      const lu = (u - i * stagger) / 0.62;
      if (lu < 0) continue;
      const lat = Math.sin(Math.PI * Math.min(1, lu)) * (count > 1 ? (((i / (count - 1)) - 0.5) * 14) : 0);
      if (lu <= 1) {
        const tailU = Math.max(0, lu - 0.22);
        const hx = fx + dx * lu + nx * lat, hy = fy + dy * lu + ny * lat;
        const sx = fx + dx * tailU + nx * (lat * 0.5), sy = fy + dy * tailU + ny * (lat * 0.5);
        g.lineStyle(width * 2.1, glow, 0.32).moveTo(sx, sy).lineTo(hx, hy);
        g.lineStyle(width, primary, 0.92).moveTo(sx, sy).lineTo(hx, hy);
        g.lineStyle(0).beginFill(core, 0.95).drawCircle(hx, hy, Math.max(2, width * 0.7)).endFill();
      } else {
        const impU = _clamp01((lu - 1) / 0.38), impFade = 1 - impU;
        if (impFade > 0.02) {
          g.lineStyle(1.8, primary, 0.85 * impFade).drawCircle(tx, ty, 4 + impU * 18);
          g.lineStyle(0).beginFill(core, 0.8 * impFade).drawCircle(tx, ty, 3 * impFade).endFill();
        }
      }
    }
  });
}

/** Проигрывает рябь энергетического / пустотного / варп-щита в точке `centerPt`. */
export function playShieldRipple(centerPt, radiusPx = 56, { kind = "deflector", blocked = true } = {}) {
  if (!centerPt) return null;
  const cx = Number(centerPt.x), cy = Number(centerPt.y);
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
  const baseR = Math.max(20, Number(radiusPx) || 56);
  const pal = SHIELD_PALETTES[String(kind || "deflector").toLowerCase()] || SHIELD_PALETTES.deflector;

  return _startTimedAnimation(blocked ? 460 : 520, (g, u) => {
    const fade = 1 - u, rOuter = baseR * (0.72 + u * 0.55), rHex = baseR * (0.65 + u * 0.25);
    g.lineStyle(4.5 * fade + 1, pal.glow, 0.3 * fade).drawCircle(cx, cy, rOuter);
    g.lineStyle(2.4, pal.primary, 0.9 * fade).beginFill(pal.primary, (blocked ? 0.14 : 0.07) * fade).drawCircle(cx, cy, rOuter * 0.92).endFill();

    const spin = blocked ? u * 0.25 : u * 0.7;
    g.lineStyle(1.8, pal.accent, 0.85 * fade);
    for (let i = 0; i < 6; i++) {
      const a0 = spin + (i / 6) * Math.PI * 2, a1 = spin + ((i + 1) / 6) * Math.PI * 2;
      const shift = blocked ? 0 : u * 14, midA = (a0 + a1) * 0.5;
      const ox = Math.cos(midA) * shift, oy = Math.sin(midA) * shift;
      g.moveTo(cx + ox + Math.cos(a0) * rHex, cy + oy + Math.sin(a0) * rHex)
        .lineTo(cx + ox + Math.cos(a1) * rHex, cy + oy + Math.sin(a1) * rHex);
    }
    if (blocked && u < 0.65) {
      g.lineStyle(2, pal.accent, 0.95 * (1 - u / 0.65)).drawCircle(cx, cy, baseR * (0.35 + u * 0.7));
    }
  });
}

/** Проигрывает волну варп-импульса (двойное багрово-фиолетовое кольцо при Феноменах/Угрозах). */
export function playWarpPulse(centerPt, { radiusPx = 110, phenomena = false, color = null } = {}) {
  if (!centerPt) return null;
  const cx = Number(centerPt.x), cy = Number(centerPt.y);
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
  const maxR = Math.max(36, Number(radiusPx) || 110);
  const mainCol = _hexToInt(color, phenomena ? 0xff2457 : 0xa855f7);
  const innerCol = phenomena ? 0xb56bff : 0xe9d5ff;
  const sparkCount = phenomena ? 14 : 10;

  return _startTimedAnimation(phenomena ? 720 : 620, (g, u) => {
    const fade = 1 - u, ease = 1 - Math.pow(1 - u, 2), r1 = maxR * (0.18 + ease * 0.82);
    g.lineStyle(5 * fade + 1.2, mainCol, 0.35 * fade).drawCircle(cx, cy, r1);
    g.lineStyle(2.4, mainCol, 0.92 * fade).beginFill(mainCol, 0.09 * fade).drawCircle(cx, cy, r1).endFill();

    if (phenomena) {
      const r2 = maxR * (0.1 + Math.pow(u, 0.75) * 0.68);
      g.lineStyle(2.8, innerCol, 0.88 * fade).drawCircle(cx, cy, r2);
      g.lineStyle(1.4, 0xffd1e0, 0.75 * fade);
      for (let k = 0; k < 4; k++) {
        const a = u * 1.8 + k * (Math.PI * 0.5);
        g.moveTo(cx + Math.cos(a) * (r2 * 0.65), cy + Math.sin(a) * (r2 * 0.65))
          .lineTo(cx + Math.cos(a) * (r1 * 1.05), cy + Math.sin(a) * (r1 * 1.05));
      }
    }
    for (let i = 0; i < sparkCount; i++) {
      const ang = (i / sparkCount) * Math.PI * 2 + u * (i % 2 === 0 ? 0.55 : -0.45);
      const dist = maxR * (0.2 + ease * (0.55 + (i % 3) * 0.16));
      g.lineStyle(0).beginFill(i % 2 === 0 ? innerCol : mainCol, 0.9 * fade)
        .drawCircle(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, 2.2 + fade * 2.4).endFill();
    }
  });
}

// ── Постоянный оверлей конусов Перехвата (Overwatch) ─────────────────────────

/** Удаляет и уничтожает все текущие конусы Перехвата на канвасе. */
export function clearOverwatchCones() {
  if (_overwatchRafId && typeof globalThis.cancelAnimationFrame === "function") globalThis.cancelAnimationFrame(_overwatchRafId);
  _overwatchRafId = 0;
  if (_overwatchContainer) {
    try { _overwatchContainer.parent?.removeChild?.(_overwatchContainer); } catch { /* ignore */ }
    try { _overwatchContainer.destroy?.({ children: true, texture: true }); } catch { /* ignore */ }
    _overwatchContainer = null;
  }
}

function _readOverwatchFlag(actor) {
  if (!actor) return null;
  try {
    const v = typeof actor.getFlag === "function" ? actor.getFlag(NS, "overwatch") : actor.flags?.[NS]?.overwatch;
    return (v && typeof v === "object" && v.active === true) ? v : null;
  } catch {
    const v = actor.flags?.[NS]?.overwatch;
    return (v && typeof v === "object" && v.active === true) ? v : null;
  }
}

/** Перерисовывает янтарные конусы Перехвата для всех видимых токенов с активным флагом. */
export function refreshOverwatchCones() {
  clearOverwatchCones();
  if (!_getClientSetting(OVERWATCH_OVERLAY_SETTING_KEY, true)) return 0;
  const c = globalThis.canvas, PIXI = globalThis.PIXI, parent = _getVfxParent();
  if (!c?.ready || !PIXI?.Container || !PIXI?.Graphics || !PIXI?.Text || !parent?.addChild) return 0;

  const d = c.dimensions || {};
  const gridOpts = { gridSize: d.size || 100, gridDistance: d.distance || 1, gridUnits: c.scene?.grid?.units || "" };
  const activeCones = [];
  for (const tok of (c.tokens?.placeables || [])) {
    if (!tok || tok.visible === false || !tok.actor) continue;
    const ow = _readOverwatchFlag(tok.actor);
    if (ow) activeCones.push(computeOverwatchConeGeometry(tok, ow, gridOpts));
  }
  if (!activeCones.length) return 0;

  const root = new PIXI.Container();
  root.name = "warhammer-dbc-overwatch-cones";
  root.eventMode = "none";
  root.interactiveChildren = false;
  root.zIndex = 20;

  const fontSize = Math.max(11, Math.min(18, Math.round((d.size || 100) * 0.14)));
  for (const cone of activeCones) {
    const g = new PIXI.Graphics();
    const { x: ox, y: oy } = cone.origin, r = cone.radiusPx;
    g.lineStyle(2, 0xf2b138, 0.78).beginFill(0xf2b138, 0.12)
      .moveTo(ox, oy).lineTo(ox + Math.cos(cone.startRad) * r, oy + Math.sin(cone.startRad) * r)
      .arc(ox, oy, r, cone.startRad, cone.endRad, false).lineTo(ox, oy).closePath().endFill();

    const midR = r * 0.55, stepA = 18 / Math.max(20, midR);
    g.lineStyle(1.4, 0xffd978, 0.55);
    for (let a = cone.startRad; a < cone.endRad; a += stepA * 1.8) {
      g.moveTo(ox + Math.cos(a) * midR, oy + Math.sin(a) * midR).arc(ox, oy, midR, a, Math.min(cone.endRad, a + stepA), false);
    }
    root.addChild(g);

    const lbl = new PIXI.Text(cone.label, {
      fontFamily: "Bahnschrift, Arial, sans-serif", fontWeight: "700", fontSize,
      fill: 0xffe296, stroke: 0x090b10, strokeThickness: 3, align: "center"
    });
    lbl.anchor.set(0.5);
    lbl.position.set(cone.labelPos.x, cone.labelPos.y);
    root.addChild(lbl);
  }
  parent.addChild(root);
  _overwatchContainer = root;
  return activeCones.length;
}

// ── Диспетчеризация событий combatVfx / voidCombatFx ─────────────────────────

function _resolveTokenPoint({ tokenUuid = "", tokenId = "", actorUuid = "", actorId = "", point = null } = {}) {
  if (point && Number.isFinite(Number(point.x)) && Number.isFinite(Number(point.y))) {
    return { x: Number(point.x), y: Number(point.y), radiusPx: 56, token: null };
  }
  const tokens = globalThis.canvas?.tokens?.placeables || [];
  const match = (tokenUuid && tokens.find(t => (t?.document?.uuid || t?.uuid) === tokenUuid))
    || (tokenId && tokens.find(t => (t?.id || t?.document?.id) === tokenId))
    || (actorUuid && tokens.find(t => (t?.actor?.uuid || t?.document?.actor?.uuid) === actorUuid))
    || (actorId && tokens.find(t => (t?.actor?.id || t?.document?.actorId) === actorId))
    || null;
  if (!match?.center) return null;
  return { x: match.center.x, y: match.center.y, radiusPx: Math.max(Number(match.w) || 64, Number(match.h) || 64) * 0.55, token: match };
}

function _extractEventPoints(payload) {
  const fromPt = _resolveTokenPoint({
    tokenUuid: payload.attackerTokenUuid || payload.fromTokenUuid || payload.casterTokenUuid || "",
    tokenId: payload.attackerTokenId || payload.fromTokenId || payload.casterTokenId || "",
    actorUuid: payload.attackerUuid || payload.casterUuid || "",
    actorId: payload.attackerId || payload.fromId || payload.casterId || payload.attackerActor?.id || "",
    point: payload.fromPoint || payload.originPoint || null
  });
  const toPt = _resolveTokenPoint({
    tokenUuid: payload.targetTokenUuid || payload.toTokenUuid || "",
    tokenId: payload.targetTokenId || payload.toTokenId || "",
    actorUuid: payload.targetUuid || "",
    actorId: payload.targetId || payload.toId || payload.targetActor?.id || "",
    point: payload.toPoint || payload.targetPoint || null
  });
  const subjectPt = (payload.tokenUuid || payload.tokenId || payload.actorUuid || payload.actorId || payload.point)
    ? _resolveTokenPoint({
        tokenUuid: payload.tokenUuid || "", tokenId: payload.tokenId || "",
        actorUuid: payload.actorUuid || "", actorId: payload.actorId || "", point: payload.point || null
      })
    : null;
  return { fromPt, toPt, subjectPt };
}

/** Обрабатывает событие хука `warhammer-dbc.combatVfx`. */
export function handleCombatVfxEvent(payload) {
  if (!payload || typeof payload !== "object") return null;
  const kind = String(payload.kind || payload.type || "attack").trim().toLowerCase();
  const { fromPt, toPt, subjectPt } = _extractEventPoints(payload);

  if (kind === "shield" || kind === "shieldripple" || kind === "deflector" || kind === "voidshield") {
    const center = toPt || fromPt || subjectPt;
    if (!center) return null;
    return playShieldRipple(center, payload.radiusPx ?? Math.max(48, center.radiusPx), {
      kind: payload.shieldKind || (kind === "voidshield" ? "void" : "deflector"),
      blocked: payload.blocked !== false
    });
  }
  if (kind === "warp" || kind === "warppulse" || kind === "psychic" || kind === "phenomena" || kind === "perils") {
    const center = fromPt || toPt || subjectPt;
    if (!center) return null;
    const pulse = playWarpPulse(center, {
      radiusPx: payload.radiusPx ?? Math.max(96, center.radiusPx * 1.9),
      phenomena: Boolean(payload.phenomena || kind === "phenomena" || kind === "perils"),
      color: payload.color || null
    });
    if (fromPt && toPt && fromPt !== toPt && payload.withTracer !== false) {
      playWeaponTracer(fromPt, toPt, classifyWeaponVfx(payload.weapon, { ...payload, isPsychic: true }));
    }
    return pulse;
  }
  if (fromPt && toPt) {
    const spec = payload.vfxSpec || classifyWeaponVfx(payload.weapon, {
      damageType: payload.damageType, subtype: payload.subtype, props: payload.props,
      name: payload.weaponName || payload.name, isPsychic: Boolean(payload.isPsychic), isMelee: Boolean(payload.isMelee)
    });
    const tracer = playWeaponTracer(fromPt, toPt, spec);
    if (payload.shieldKind || payload.shieldBlocked) {
      playShieldRipple(toPt, Math.max(48, toPt.radiusPx), { kind: payload.shieldKind || "deflector", blocked: payload.blocked !== false });
    }
    return tracer;
  }
  return null;
}

/** Обрабатывает событие хука `warhammer-dbc.voidCombatFx` на 2D-канвасе. */
export function handleVoidCombatFxEvent(payload) {
  if (!payload || typeof payload !== "object") return null;
  const kind = String(payload.kind || payload.weaponType || "").trim().toLowerCase();
  const { fromPt, toPt, subjectPt } = _extractEventPoints(payload);

  if (kind === "criticalhit") {
    const center = toPt || subjectPt;
    return center ? playWarpPulse(center, { radiusPx: Math.max(76, center.radiusPx * 1.25), phenomena: true, color: "#ff4d2e" }) : null;
  }
  if (kind === "damagecontrol") {
    const center = toPt || subjectPt;
    return center ? playShieldRipple(center, Math.max(54, center.radiusPx * 0.95), { kind: "deflector", blocked: true }) : null;
  }
  if (kind === "voidshield" || kind === "shield") {
    const center = toPt || fromPt || subjectPt;
    return center ? playShieldRipple(center, Math.max(64, center.radiusPx * 1.05), { kind: "void", blocked: payload.blocked !== false }) : null;
  }
  if (fromPt && toPt) {
    const base = { ...WEAPON_VFX_PRESETS[/lance|лэнс/.test(kind) ? "lance" : "macro"] };
    if (payload.color) base.primaryColor = payload.color;
    if (Number.isFinite(Number(payload.salvoCount))) base.count = Math.max(1, Math.min(8, Math.round(Number(payload.salvoCount))));
    return playWeaponTracer(fromPt, toPt, base);
  }
  return null;
}

// ── Настройки, жизненный цикл и полная очистка ──────────────────────────────

/** Регистрирует клиентские настройки боевых VFX и оверлея Перехвата (идемпотентно). */
export function registerCombatVfxSettings() {
  if (typeof globalThis.game?.settings?.register !== "function") return false;
  let registeredAny = false;
  if (!globalThis.game.settings.settings?.has?.("warhammer-dbc.enableCombatVfx")) {
    globalThis.game.settings.register("warhammer-dbc", "enableCombatVfx", {
      name: "Боевые визуальные эффекты (PIXI VFX)",
      hint: "Включает лёгкие встроенные анимации трассеров, лучей, щитов и варп-импульсов на канвасе (уважает prefers-reduced-motion).",
      scope: "client", config: true, type: Boolean, default: true
    });
    registeredAny = true;
  }
  if (!globalThis.game.settings.settings?.has?.("warhammer-dbc.enableOverwatchOverlay")) {
    globalThis.game.settings.register("warhammer-dbc", "enableOverwatchOverlay", {
      name: "Сектор перехвата (Overwatch) на канвасе",
      hint: "Отображает янтарный тактический конус 45° для всех видимых токенов в режиме Дозора (Overwatch).",
      scope: "client", config: true, type: Boolean, default: true,
      onChange: () => refreshOverwatchCones()
    });
    registeredAny = true;
  }
  return registeredAny;
}

/** Немедленно отменяет и уничтожает все активные VFX-анимации и конусы Перехвата. */
export function teardownCombatVfx() {
  for (const handle of [..._activeAnimations]) {
    try { handle.cancel(); } catch { /* ignore */ }
  }
  _activeAnimations.clear();
  clearOverwatchCones();
}

/** Диагностический счётчик активных анимаций (удобно для проверок утечек). */
export function getActiveCombatVfxCount() {
  return _activeAnimations.size;
}

function _scheduleOverwatchRefresh() {
  if (_overwatchRafId) return;
  if (typeof globalThis.requestAnimationFrame === "function") {
    _overwatchRafId = globalThis.requestAnimationFrame(() => { _overwatchRafId = 0; refreshOverwatchCones(); });
  } else {
    refreshOverwatchCones();
  }
}

function _isOverwatchTokenChange(change) {
  if (!change || typeof change !== "object") return true;
  return "x" in change || "y" in change || "rotation" in change || "hidden" in change || "flags" in change || "delta" in change || "actorData" in change;
}

function _isOverwatchActorChange(change) {
  if (!change || typeof change !== "object") return true;
  const wh = change.flags?.[NS];
  return Boolean(wh && typeof wh === "object" && ("overwatch" in wh || "-=overwatch" in wh));
}

/** Идемпотентно подключает все хуки боевых VFX и оверлея Перехвата. */
export function initCombatVfx() {
  if (_hooksRegistered || typeof globalThis.Hooks?.on !== "function") return false;
  _hooksRegistered = true;
  globalThis.Hooks.on("warhammer-dbc.combatVfx", payload => handleCombatVfxEvent(payload));
  globalThis.Hooks.on("warhammer-dbc.voidCombatFx", payload => handleVoidCombatFxEvent(payload));
  globalThis.Hooks.on("canvasReady", () => refreshOverwatchCones());
  globalThis.Hooks.on("canvasTearDown", () => teardownCombatVfx());
  globalThis.Hooks.on("updateToken", (_doc, change) => { if (_isOverwatchTokenChange(change)) _scheduleOverwatchRefresh(); });
  globalThis.Hooks.on("updateActor", (_actor, change) => { if (_isOverwatchActorChange(change)) _scheduleOverwatchRefresh(); });
  globalThis.Hooks.on("deleteToken", () => _scheduleOverwatchRefresh());
  return true;
}
