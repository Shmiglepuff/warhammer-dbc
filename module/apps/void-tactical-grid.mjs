// module/apps/void-tactical-grid.mjs
// Тактическая сетка пустотного боя на канвасе (Foundry VTT v14, pure PIXI, 0 внешних зависимостей).
// Слой L4 (module/apps/*): чистая Node-тестируемая геометрия + PIXI-рендерер и жизненный цикл.

import { effectiveWeapon } from "../constants/ship-quality.mjs";
import { isShipNodeDown, WC_ORDER } from "../constants/ship.mjs";
import { NS } from "../helpers/html.mjs";
import { shipArcAngles } from "./action-wheel/canvas-overlays.mjs";

export const VOID_GRID_SETTING_KEY = "enableVoidTacticalGrid";

const DEG_TO_RAD = Math.PI / 180;
const ESCORT_TYPES = new Set(["transport", "raider", "frigate"]);
const DEFAULT_SPEED_BY_TYPE = Object.freeze({
  raider: 10, frigate: 8, transport: 6, lightCruiser: 6,
  cruiser: 5, battlecruiser: 5, grandCruiser: 4, battleship: 4, other: 6
});

export const VOID_ARC_META = Object.freeze({
  prow:   Object.freeze({ key: "prow",   shortLabel: "Н",  label: "Нос",         color: "#ffbf52", colorInt: 0xffbf52 }),
  port:   Object.freeze({ key: "port",   shortLabel: "ЛБ", label: "Левый борт",  color: "#ff5a5a", colorInt: 0xff5a5a }),
  star:   Object.freeze({ key: "star",   shortLabel: "ПБ", label: "Правый борт", color: "#56d8ff", colorInt: 0x56d8ff }),
  dorsal: Object.freeze({ key: "dorsal", shortLabel: "НП", label: "Надпалубное", color: "#b07cff", colorInt: 0xb07cff }),
  keel:   Object.freeze({ key: "keel",   shortLabel: "К",  label: "Киль",        color: "#6dffb0", colorInt: 0x6dffb0 })
});

const ARC_DRAW_ORDER = Object.freeze(["keel", "dorsal", "port", "star", "prow"]);
const RE_VU_UNITS = /пе|vu|void/i;
const RE_ORDNANCE_TOKEN = /торпед|torpedo|эскадр|squadron|истребит|fighter|бомбардир|bomber|штурмбот|assault\s*boat|ордонанс|ordnance/i;

let _gridContainer = null;
let _hooksRegistered = false;
let _localToggleFallback = true;
let _rafId = 0;

function _itemsArray(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  if (typeof actor.items.values === "function") return [...actor.items.values()];
  return Array.isArray(actor.items.contents) ? actor.items.contents : [...actor.items];
}

function _hexToInt(color, fallback = 0xe8c468) {
  if (typeof color === "number" && Number.isFinite(color)) return color >>> 0;
  const clean = String(color || "").trim().replace(/^#/, "");
  return /^[0-9a-f]{6}$/i.test(clean) ? parseInt(clean, 16) : fallback;
}

function _parseTurnDegree(raw) {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return Math.max(15, Math.min(180, Math.round(raw)));
  const str = String(raw ?? "").trim();
  if (!str || str === "—" || str === "-") return null;
  const m = str.match(/(\d+(?:\.\d+)?)/);
  const val = m ? Number(m[1]) : NaN;
  return Number.isFinite(val) && val > 0 ? Math.max(15, Math.min(180, Math.round(val))) : null;
}

function _positiveNum(...candidates) {
  for (const c of candidates) {
    const n = Number(c);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

function _weaponRangeBonus(item, shipActor, wType, arcKey) {
  const props = Array.isArray(item?.system?.shipProps) ? item.system.shipProps : [];
  const own = props.filter(p => p?.key === "effectiveDistance" || p?.key === "longRange")
    .reduce((acc, p) => acc + (Number(p.rating) || 0), 0);
  const shipRng = shipActor?.system?.derived?.combat?.effectiveDistance || {};
  const ops = shipActor?.system?.voidStores || {};
  const boost = ops.rangeGun && ops.rangeGun === item?.id ? (Number(ops.rangeBoost) || 0) : 0;
  const isLance = wType === "lance", isMacro = wType === "macrobattery";
  const broadside = (isLance || isMacro) && (arcKey === "port" || arcKey === "star") ? (Number(shipRng.broadside) || 0) : 0;
  return own + boost + (Number(shipRng.all) || 0) + broadside
    + (isLance ? (Number(shipRng.lance) || 0) : 0) + (isMacro ? (Number(shipRng.macrobattery) || 0) : 0);
}

/** Извлекает чистый тактический профиль пустотного корабля (без зависимостей от PIXI/canvas). */
export function extractShipTacticalProfile(actor) {
  const sys = actor?.system || {};
  const derived = sys.derived || {};
  const items = _itemsArray(actor);
  const comps = items.filter(i => i?.type === "component");
  const hullItem = comps.find(i => i.system?.kind === "hull" && !isShipNodeDown(i.system))
    || comps.find(i => i.system?.kind === "hull") || null;

  const shipType = String(derived.shipType || hullItem?.system?.hull?.shipType || sys.shipType || "transport").trim() || "transport";
  const isEscort = ESCORT_TYPES.has(shipType);
  const fallbackSpeed = DEFAULT_SPEED_BY_TYPE[shipType] ?? (isEscort ? 8 : 5);
  const speedVU = derived.onFumes ? 1
    : (_positiveNum(derived.chars?.speed, sys.chars?.speed, hullItem?.system?.chars?.speed, sys.speed) ?? fallbackSpeed);
  const halfMoveVU = speedVU > 0 ? Math.max(1, Math.ceil(speedVU / 2)) : 0;

  const turnDegree = _parseTurnDegree(sys.turnDegree)
    ?? _parseTurnDegree(sys.hull?.turnDegree)
    ?? _parseTurnDegree(hullItem?.system?.hull?.turnDegree)
    ?? _parseTurnDegree(derived.turnArc)
    ?? _parseTurnDegree(hullItem?.system?.hull?.turnArc)
    ?? _parseTurnDegree(sys.hull?.turnArc)
    ?? _parseTurnDegree(sys.turnArc)
    ?? (isEscort ? 90 : 45);

  const maneuverability = Number(
    derived.chars?.manoeuvrability ?? sys.chars?.manoeuvrability ?? hullItem?.system?.chars?.manoeuvrability
    ?? sys.maneuverability ?? sys.manoeuvrability ?? 0
  ) || 0;

  const shimActor = { system: { shipType } };
  const byArc = new Map();
  let maxWeaponRangeVU = 0, hasNovaCannon = false;
  let torpedoTubeCount = 0, torpedoTubeMag = 0, torpedoTubeStrength = 0;
  let launchBayCount = 0, launchBayStrength = 0;

  const weaponInputs = [
    ...comps.filter(c => c.system?.kind === "weapon"),
    ...(Array.isArray(sys.weapons) ? sys.weapons : []).map((w, idx) =>
      w?.system ? w : { id: w?.id || `w-${idx}`, name: w?.name || "Орудие", system: { kind: "weapon", weapon: w } })
  ];

  for (const item of weaponInputs) {
    const down = isShipNodeDown(item.system);
    const wp = effectiveWeapon(item.system);
    const wType = String(wp.wType || item.system?.weapon?.wType || "macrobattery").trim();
    const arcKey = String(item.system?.weapon?.arc || wp.arc || "").trim();

    if (wType === "bay") {
      if (!down) { launchBayCount += 1; launchBayStrength += Math.max(0, Number(wp.strength) || 0); }
      continue;
    }
    if (wType === "torpedo" && !down) {
      torpedoTubeCount += 1;
      torpedoTubeMag += Math.max(0, Number(wp.magazine) || 0);
      torpedoTubeStrength += Math.max(0, Number(wp.strength) || 0);
    }
    if (wType === "nova" && !down) hasNovaCannon = true;
    if (down || !VOID_ARC_META[arcKey]) continue;

    const bounds = shipArcAngles(shimActor, arcKey, wType);
    if (!bounds) continue;
    const [deg0, deg1] = bounds;
    const baseRange = Math.max(0, Number(wp.range) || 0);
    const bonus = _weaponRangeBonus(item, actor, wType, arcKey);
    const rangeVU = baseRange > 0 ? baseRange + bonus : (wType === "torpedo" ? Math.max(0, bonus) : 0);
    if (rangeVU > maxWeaponRangeVU) maxWeaponRangeVU = rangeVU;

    const meta = VOID_ARC_META[arcKey];
    const entry = byArc.get(arcKey) || {
      key: arcKey, shortLabel: meta.shortLabel, label: meta.label, color: meta.color,
      deg0, deg1, weaponCount: 0, maxRangeVU: 0, weapons: []
    };
    entry.deg0 = Math.min(entry.deg0, deg0);
    entry.deg1 = Math.max(entry.deg1, deg1);
    entry.weaponCount += 1;
    entry.maxRangeVU = Math.max(entry.maxRangeVU, rangeVU);
    entry.weapons.push({
      id: String(item.id || ""), name: String(item.name || "Орудие"),
      wType, rangeVU, strength: Math.max(0, Number(wp.strength) || 0), deg0, deg1
    });
    byArc.set(arcKey, entry);
  }

  const arcs = WC_ORDER.map(k => byArc.get(k)).filter(Boolean);

  let torpStock = 0;
  for (const t of [...items.filter(i => i?.type === "torpedo"), ...(Array.isArray(sys.torpedoes) ? sys.torpedoes : [])]) {
    const q = Number(t?.system?.quantity ?? t?.quantity ?? 0);
    if (Number.isFinite(q) && q > 0) torpStock += Math.trunc(q);
  }
  const ordnanceCount = torpStock > 0 ? torpStock : (torpedoTubeMag > 0 ? torpedoTubeMag : torpedoTubeStrength);

  let craftStock = 0;
  for (const sc of [...items.filter(i => i?.type === "smallCraft"), ...(Array.isArray(sys.smallCraft) ? sys.smallCraft : [])]) {
    if (String(sc?.system?.state ?? sc?.state ?? "stored").toLowerCase() === "destroyed") continue;
    const rawQty = sc?.system?.qty ?? sc?.qty;
    const q = rawQty === undefined || rawQty === null ? 1 : Number(rawQty);
    if (Number.isFinite(q) && q > 0) craftStock += Math.trunc(q);
  }
  const squadronsCount = craftStock > 0 ? craftStock : launchBayStrength;

  return {
    shipName: String(actor?.name || "Корабль"),
    shipType, isEscort, speedVU, halfMoveVU, turnDegree, maneuverability, maxWeaponRangeVU, arcs,
    ordnanceCount, squadronsCount, hasNovaCannon,
    hasTorpedoes: ordnanceCount > 0 || torpedoTubeCount > 0,
    hasLaunchBays: launchBayCount > 0 || squadronsCount > 0,
    torpedoTubeCount, launchBayCount,
    voidShields: Math.max(0, Number(derived.chars?.voidShields ?? sys.chars?.voidShields) || 0),
    voidShieldsDown: Boolean(sys.voidShieldsDown)
  };
}

/**
 * Вычисляет векторы прямого хода (½ SPD сплошной, полный SPD пунктиром с делениями по 1 ПЕ)
 * и ветви разворота влево/вправо из точки половинного хода на ±turnDegree.
 * Конвенция кораблей Warhammer DBC: rotationDeg = 0° смотрит вверх (-Y), по часовой.
 */
export function computeTurnTrajectories(profile, {
  originX = 0, originY = 0, rotationDeg = 0, hullRadiusPx = 0, vuPx = 100
} = {}) {
  const ox = Number(originX) || 0, oy = Number(originY) || 0;
  const rot = Number(rotationDeg) || 0;
  const pxPerVu = Math.max(1, Number(vuPx) || 100);
  const hullR = Math.max(0, Number(hullRadiusPx) || 0);

  const speedVU = Math.max(0, Number(profile?.speedVU) || 0);
  const rawHalf = Number(profile?.halfMoveVU);
  const halfMoveVU = Number.isFinite(rawHalf) && rawHalf >= 0
    ? Math.min(speedVU, rawHalf)
    : (speedVU > 0 ? Math.max(1, Math.ceil(speedVU / 2)) : 0);
  const remainingVU = Math.max(0, speedVU - halfMoveVU);
  const turnDegree = Math.max(15, Math.min(180, Number(profile?.turnDegree) || (profile?.isEscort ? 90 : 45)));

  const headingRad = (rot - 90) * DEG_TO_RAD;
  const fx = Math.cos(headingRad), fy = Math.sin(headingRad);
  const startOffset = Math.min(hullR, halfMoveVU * pxPerVu);
  const start = { x: ox + fx * startOffset, y: oy + fy * startOffset };
  const pivot = { x: ox + fx * (halfMoveVU * pxPerVu), y: oy + fy * (halfMoveVU * pxPerVu), vu: halfMoveVU };
  const fullEnd = { x: ox + fx * (speedVU * pxPerVu), y: oy + fy * (speedVU * pxPerVu), vu: speedVU };

  const straightTicks = [];
  for (let vu = 1; vu <= Math.floor(speedVU); vu++) {
    straightTicks.push({
      vu, x: ox + fx * (vu * pxPerVu), y: oy + fy * (vu * pxPerVu),
      isHalf: vu === halfMoveVU, isFull: vu === speedVU
    });
  }

  const buildBranch = (side, deltaDeg) => {
    const angleDeg = rot + deltaDeg;
    const angleRad = (angleDeg - 90) * DEG_TO_RAD;
    const bx = Math.cos(angleRad), by = Math.sin(angleRad);
    const ticks = [];
    for (let s = 1; s <= Math.floor(remainingVU); s++) {
      ticks.push({ vu: halfMoveVU + s, x: pivot.x + bx * (s * pxPerVu), y: pivot.y + by * (s * pxPerVu) });
    }
    return {
      side, angleDeg, angleRad, deltaDeg,
      start: { x: pivot.x, y: pivot.y },
      end: { x: pivot.x + bx * (remainingVU * pxPerVu), y: pivot.y + by * (remainingVU * pxPerVu) },
      distanceVU: remainingVU, ticks
    };
  };

  return {
    origin: { x: ox, y: oy }, start, headingDeg: rot, headingRad,
    speedVU, halfMoveVU, remainingVU, turnDegree, pivot,
    straight: { halfEnd: { x: pivot.x, y: pivot.y, vu: halfMoveVU }, fullEnd, ticks: straightTicks },
    portTurn: buildBranch("port", -turnDegree),
    starboardTurn: buildBranch("starboard", turnDegree)
  };
}

function _tokenDimensions(token, gridSize) {
  const doc = token?.document || {};
  const w = Number(token?.w) || ((Number(doc.width) || 1) * gridSize);
  const h = Number(token?.h) || ((Number(doc.height) || 1) * gridSize);
  const cx = Number.isFinite(token?.center?.x) ? token.center.x : ((Number(doc.x ?? token?.x) || 0) + w * 0.5);
  const cy = Number.isFinite(token?.center?.y) ? token.center.y : ((Number(doc.y ?? token?.y) || 0) + h * 0.5);
  return { cx, cy, w, h, rot: Number(doc.rotation ?? token?.rotation) || 0 };
}

function _isOrdnanceToken(tok, shipToken) {
  if (!tok || tok === shipToken || tok.visible === false) return null;
  const flags = tok.document?.flags?.[NS] || tok.flags?.[NS] || {};
  if (flags.voidOrdnance) {
    return { kind: String(flags.voidOrdnance.kind || "ordnance"), label: String(flags.voidOrdnance.label || tok.name || "Ордонанс") };
  }
  const actorType = String(tok.actor?.type || "");
  const name = String(tok.name || tok.document?.name || tok.actor?.name || "");
  if (actorType === "smallCraft" || actorType === "torpedo") {
    return { kind: actorType, label: name || (actorType === "torpedo" ? "Торпеды" : "МЛА") };
  }
  if (actorType !== "ship" && RE_ORDNANCE_TOKEN.test(name)) {
    return { kind: /торпед|torpedo/i.test(name) ? "torpedo" : "squadron", label: name };
  }
  return null;
}

/** Чистая раскладка всей тактической сетки корабля (для PIXI-рендерера и Node unit-тестов). */
export function computeVoidGridLayout(token, actor, {
  gridSize = 100, gridDistance = 1, gridUnits = "",
  showArcs = true, showRangeRings = true, showTurnArc = true, showOrdnance = true, sceneTokens = null
} = {}) {
  const gSize = Math.max(16, Number(gridSize) || 100);
  const gDist = Math.max(0.1, Number(gridDistance) || 1);
  const isVU = RE_VU_UNITS.test(String(gridUnits || "").trim());
  const vuPx = isVU ? (gSize / gDist) : gSize;
  const unitLabel = isVU ? "ПЕ" : "ПЕ*";

  const { cx, cy, w, h, rot } = _tokenDimensions(token, gSize);
  const hullRadiusPx = Math.max(w, h) * 0.45;
  const rotRad = (rot - 90) * DEG_TO_RAD;
  const profile = extractShipTacticalProfile(actor || token?.actor);

  const compassTicks = Array.from({ length: 8 }, (_, i) => {
    const rad = (rot + i * 45 - 90) * DEG_TO_RAD;
    const len = i % 2 === 0 ? 9 : 5;
    return {
      deg: i * 45, major: i % 2 === 0,
      x0: Math.cos(rad) * (hullRadiusPx + 2), y0: Math.sin(rad) * (hullRadiusPx + 2),
      x1: Math.cos(rad) * (hullRadiusPx + 2 + len), y1: Math.sin(rad) * (hullRadiusPx + 2 + len)
    };
  });
  const noseBaseR = hullRadiusPx + 10;
  const compass = {
    hullRadiusPx, ticks: compassTicks,
    noseTip:   { x: Math.cos(rotRad) * (noseBaseR + 14), y: Math.sin(rotRad) * (noseBaseR + 14) },
    noseLeft:  { x: Math.cos(rotRad - 0.16) * noseBaseR, y: Math.sin(rotRad - 0.16) * noseBaseR },
    noseRight: { x: Math.cos(rotRad + 0.16) * noseBaseR, y: Math.sin(rotRad + 0.16) * noseBaseR }
  };

  const arcs = [];
  if (showArcs) {
    const byKey = new Map(profile.arcs.map(a => [a.key, a]));
    for (const key of ARC_DRAW_ORDER) {
      const arc = byKey.get(key);
      if (!arc) continue;
      const fullCircle = (arc.deg1 - arc.deg0) >= 360;
      const a0Rad = (rot + arc.deg0 - 90) * DEG_TO_RAD;
      const a1Rad = (rot + arc.deg1 - 90) * DEG_TO_RAD;
      const midRad = fullCircle ? (rotRad + Math.PI) : ((a0Rad + a1Rad) * 0.5);
      const fallbackMult = key === "keel" ? 1.4 : key === "dorsal" ? 1.65 : 1.9;
      const outerRadiusPx = arc.maxRangeVU > 0 ? hullRadiusPx + arc.maxRangeVU * vuPx : hullRadiusPx + Math.max(w, h) * fallbackMult;
      const labelR = Math.min(outerRadiusPx - 20, Math.max(hullRadiusPx + 38, outerRadiusPx * 0.76));
      const narrowSubArcs = arc.weapons
        .filter(wp => wp.deg0 > arc.deg0 || wp.deg1 < arc.deg1)
        .map(wp => ({
          id: wp.id, name: wp.name, wType: wp.wType,
          a0Rad: (rot + wp.deg0 - 90) * DEG_TO_RAD, a1Rad: (rot + wp.deg1 - 90) * DEG_TO_RAD,
          outerRadiusPx: wp.rangeVU > 0 ? hullRadiusPx + wp.rangeVU * vuPx : outerRadiusPx
        }));
      arcs.push({
        ...arc, colorInt: _hexToInt(arc.color, 0xffbf52), fullCircle, a0Rad, a1Rad, midRad,
        innerRadiusPx: hullRadiusPx, outerRadiusPx, narrowSubArcs,
        labelPos: { x: Math.cos(midRad) * labelR, y: Math.sin(midRad) * labelR },
        labelText: `${arc.shortLabel}${arc.weaponCount > 1 ? ` ×${arc.weaponCount}` : ""}${arc.maxRangeVU > 0 ? ` · ${arc.maxRangeVU} ${unitLabel}` : ""}`
      });
    }
  }

  const rangeRings = [];
  if (showRangeRings) {
    const rawMax = Math.max(profile.maxWeaponRangeVU, profile.speedVU);
    if (rawMax > 0) {
      const capVU = Math.min(40, rawMax);
      const badgeRad = rotRad + Math.PI;
      const pushRing = (vu, isMaxEdge = false) => {
        const rPx = hullRadiusPx + vu * vuPx;
        rangeRings.push({
          vu, radiusPx: rPx, label: `${vu} ${unitLabel}`, isMaxEdge,
          badgePos: { x: Math.cos(badgeRad) * rPx, y: Math.sin(badgeRad) * rPx }
        });
      };
      if (capVU < 5) {
        pushRing(capVU, true);
      } else {
        for (let vu = 5; vu <= capVU; vu += 5) pushRing(vu, false);
        if (capVU % 5 !== 0 && profile.maxWeaponRangeVU === capVU) pushRing(capVU, true);
      }
    }
  }

  const trajectories = showTurnArc
    ? computeTurnTrajectories(profile, { originX: 0, originY: 0, rotationDeg: rot, hullRadiusPx, vuPx })
    : null;

  const ordnanceBadges = [];
  const sceneMarkers = [];
  if (showOrdnance) {
    if (profile.ordnanceCount > 0 || profile.torpedoTubeCount > 0) {
      ordnanceBadges.push({
        kind: "torpedo", color: "#ff7e47", colorInt: 0xff7e47, count: profile.ordnanceCount,
        text: profile.ordnanceCount > 0 ? `ТОРП ×${profile.ordnanceCount}` : `ТА ×${profile.torpedoTubeCount}`
      });
    }
    if (profile.squadronsCount > 0 || profile.launchBayCount > 0) {
      ordnanceBadges.push({
        kind: "squadron", color: "#7ae8b4", colorInt: 0x7ae8b4, count: profile.squadronsCount,
        text: profile.squadronsCount > 0 ? `МЛА ×${profile.squadronsCount}` : `АНГ ×${profile.launchBayCount}`
      });
    }
    for (const other of (Array.isArray(sceneTokens) ? sceneTokens : [])) {
      const info = _isOrdnanceToken(other, token);
      if (!info) continue;
      const od = _tokenDimensions(other, gSize);
      const isTorp = info.kind === "torpedo";
      sceneMarkers.push({
        tokenId: String(other.id || other.document?.id || ""),
        kind: info.kind, label: info.label, x: od.cx - cx, y: od.cy - cy,
        radiusPx: Math.max(od.w, od.h) * 0.58 + 6,
        color: isTorp ? "#ff7e47" : "#7ae8b4", colorInt: isTorp ? 0xff7e47 : 0x7ae8b4
      });
    }
  }

  return {
    origin: { x: cx, y: cy }, rotationDeg: rot, hullRadiusPx, vuPx, isVU, unitLabel,
    profile, compass, arcs, rangeRings, trajectories,
    ordnance: { ordnanceCount: profile.ordnanceCount, squadronsCount: profile.squadronsCount, badges: ordnanceBadges, sceneMarkers }
  };
}

// ── PIXI-примитивы и рендерер ────────────────────────────────────────────────

function _drawDashedLine(g, x0, y0, x1, y1, colorInt, width = 2, alpha = 0.85, dashPx = 12, gapPx = 8) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
  if (len <= 0.5) return;
  const ux = dx / len, uy = dy / len, step = Math.max(dashPx + gapPx, len / 250);
  g.lineStyle(width, colorInt, alpha);
  for (let d = 0; d < len; d += step) {
    const end = Math.min(len, d + dashPx);
    g.moveTo(x0 + ux * d, y0 + uy * d);
    g.lineTo(x0 + ux * end, y0 + uy * end);
  }
}

function _drawDashedArc(g, radius, a0, a1, colorInt, width = 1.6, alpha = 0.55, dashPx = 14, gapPx = 10) {
  if (radius <= 1 || a1 <= a0) return;
  const dashA = dashPx / radius, stepA = Math.max(0.01, (dashPx + gapPx) / radius);
  g.lineStyle(width, colorInt, alpha);
  for (let a = a0; a < a1; a += stepA) {
    const end = Math.min(a1, a + dashA);
    g.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
    g.arc(0, 0, radius, a, end);
  }
}

function _drawAnnularSector(g, rIn, rOut, a0, a1, fullCircle) {
  if (fullCircle) {
    g.drawCircle(0, 0, rOut);
    if (rIn > 0) g.beginHole().drawCircle(0, 0, rIn).endHole();
    return;
  }
  g.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
  g.lineTo(Math.cos(a0) * rOut, Math.sin(a0) * rOut);
  g.arc(0, 0, rOut, a0, a1, false);
  g.lineTo(Math.cos(a1) * rIn, Math.sin(a1) * rIn);
  g.arc(0, 0, rIn, a1, a0, true);
  g.closePath();
}

function _drawArrowHead(g, tipX, tipY, angleRad, colorInt, size = 10, alpha = 0.92) {
  g.lineStyle(0).beginFill(colorInt, alpha);
  g.moveTo(tipX, tipY);
  g.lineTo(tipX - Math.cos(angleRad - 0.42) * size, tipY - Math.sin(angleRad - 0.42) * size);
  g.lineTo(tipX - Math.cos(angleRad + 0.42) * size, tipY - Math.sin(angleRad + 0.42) * size);
  g.closePath().endFill();
}

function _makeBadge(PIXI, text, colorInt, fontSize, bgAlpha = 0.78) {
  const wrap = new PIXI.Container();
  wrap.eventMode = "none";
  wrap.interactiveChildren = false;
  const t = new PIXI.Text(text, {
    fontFamily: "Bahnschrift, Arial, sans-serif", fontWeight: "700", fontSize,
    fill: colorInt, stroke: 0x05070c, strokeThickness: 3, align: "center"
  });
  t.anchor.set(0.5);
  const tw = Number(t.width) || (String(text).length * fontSize * 0.6);
  const th = Number(t.height) || (fontSize * 1.25);
  const bg = new PIXI.Graphics();
  bg.lineStyle(1, colorInt, 0.55).beginFill(0x090b10, bgAlpha)
    .drawRoundedRect(-(tw * 0.5) - 7, -(th * 0.5) - 3, tw + 14, th + 6, 4).endFill();
  wrap.addChild(bg, t);
  return wrap;
}

function _buildGridContainer(PIXI, layout, fontSize) {
  const root = new PIXI.Container();
  root.name = "warhammer-dbc-void-tactical-grid";
  root.position.set(layout.origin.x, layout.origin.y);
  root.eventMode = "none";
  root.interactiveChildren = false;
  root.zIndex = -10;

  if (layout.arcs.length) {
    const arcsLayer = new PIXI.Container();
    arcsLayer.eventMode = "none";
    arcsLayer.interactiveChildren = false;
    for (const arc of layout.arcs) {
      const g = new PIXI.Graphics();
      g.lineStyle(1.8, arc.colorInt, 0.72).beginFill(arc.colorInt, 0.065);
      _drawAnnularSector(g, arc.innerRadiusPx, arc.outerRadiusPx, arc.a0Rad, arc.a1Rad, arc.fullCircle);
      g.endFill();
      for (const sub of arc.narrowSubArcs) {
        _drawDashedArc(g, sub.outerRadiusPx, sub.a0Rad, sub.a1Rad, 0xffe49e, 1.5, 0.75, 10, 8);
        _drawDashedLine(g, Math.cos(sub.a0Rad) * arc.innerRadiusPx, Math.sin(sub.a0Rad) * arc.innerRadiusPx,
          Math.cos(sub.a0Rad) * sub.outerRadiusPx, Math.sin(sub.a0Rad) * sub.outerRadiusPx, 0xffe49e, 1.3, 0.6, 8, 6);
        _drawDashedLine(g, Math.cos(sub.a1Rad) * arc.innerRadiusPx, Math.sin(sub.a1Rad) * arc.innerRadiusPx,
          Math.cos(sub.a1Rad) * sub.outerRadiusPx, Math.sin(sub.a1Rad) * sub.outerRadiusPx, 0xffe49e, 1.3, 0.6, 8, 6);
      }
      arcsLayer.addChild(g);
      const badge = _makeBadge(PIXI, arc.labelText, arc.colorInt, fontSize);
      badge.position.set(arc.labelPos.x, arc.labelPos.y);
      arcsLayer.addChild(badge);
    }
    root.addChild(arcsLayer);
  }

  if (layout.rangeRings.length) {
    const ringsG = new PIXI.Graphics();
    root.addChild(ringsG);
    for (const ring of layout.rangeRings) {
      _drawDashedArc(ringsG, ring.radiusPx, 0, Math.PI * 2, 0xc9a86a, ring.isMaxEdge ? 1.8 : 1.3, ring.isMaxEdge ? 0.68 : 0.45, 14, 12);
      const badge = _makeBadge(PIXI, ring.label, 0xd9be82, Math.max(11, fontSize - 2), 0.72);
      badge.position.set(ring.badgePos.x, ring.badgePos.y);
      root.addChild(badge);
    }
  }

  const tr = layout.trajectories;
  if (tr && tr.speedVU > 0) {
    const moveG = new PIXI.Graphics();
    moveG.lineStyle(2.6, 0xe8c468, 0.92).moveTo(tr.start.x, tr.start.y).lineTo(tr.pivot.x, tr.pivot.y);
    if (tr.remainingVU > 0) {
      _drawDashedLine(moveG, tr.pivot.x, tr.pivot.y, tr.straight.fullEnd.x, tr.straight.fullEnd.y, 0xe8c468, 2.1, 0.78, 12, 8);
    }
    const perpX = -Math.sin(tr.headingRad), perpY = Math.cos(tr.headingRad);
    for (const tick of tr.straight.ticks) {
      const sz = tick.isHalf || tick.isFull ? 8 : 5;
      moveG.lineStyle(tick.isHalf ? 2.4 : 1.6, 0xf6de9a, 0.9);
      moveG.moveTo(tick.x - perpX * sz, tick.y - perpY * sz).lineTo(tick.x + perpX * sz, tick.y + perpY * sz);
    }
    _drawArrowHead(moveG, tr.straight.fullEnd.x, tr.straight.fullEnd.y, tr.headingRad, 0xf3d482, 11, 0.92);

    if (tr.remainingVU > 0) {
      const arcR = Math.min(34, layout.vuPx * 0.42);
      moveG.lineStyle(1.4, 0xffe4a0, 0.65)
        .moveTo(tr.pivot.x + Math.cos(tr.portTurn.angleRad) * arcR, tr.pivot.y + Math.sin(tr.portTurn.angleRad) * arcR)
        .arc(tr.pivot.x, tr.pivot.y, arcR, tr.portTurn.angleRad, tr.starboardTurn.angleRad, false);
      for (const branch of [tr.portTurn, tr.starboardTurn]) {
        const col = branch.side === "port" ? 0xff9a6b : 0x7ad8ff;
        _drawDashedLine(moveG, branch.start.x, branch.start.y, branch.end.x, branch.end.y, col, 2.0, 0.85, 10, 7);
        _drawArrowHead(moveG, branch.end.x, branch.end.y, branch.angleRad, col, 10, 0.9);
      }
    }
    moveG.lineStyle(1.6, 0x090b10, 0.9).beginFill(0xffd978, 0.95)
      .moveTo(tr.pivot.x, tr.pivot.y - 6).lineTo(tr.pivot.x + 6, tr.pivot.y)
      .lineTo(tr.pivot.x, tr.pivot.y + 6).lineTo(tr.pivot.x - 6, tr.pivot.y).closePath().endFill();
    root.addChild(moveG);

    const pivBadge = _makeBadge(PIXI, `½ · ${tr.halfMoveVU} ${layout.unitLabel} · ±${tr.turnDegree}°`, 0xf6de9a, Math.max(11, fontSize - 2), 0.84);
    pivBadge.position.set(tr.pivot.x + perpX * 42, tr.pivot.y + perpY * 42);
    root.addChild(pivBadge);
  }

  const hullG = new PIXI.Graphics();
  hullG.lineStyle(1.4, 0xd4b068, 0.55).drawCircle(0, 0, layout.compass.hullRadiusPx + 2);
  for (const tk of layout.compass.ticks) {
    hullG.lineStyle(tk.major ? 2 : 1.2, 0xe8c468, tk.major ? 0.85 : 0.45).moveTo(tk.x0, tk.y0).lineTo(tk.x1, tk.y1);
  }
  hullG.lineStyle(1.8, 0xf6de9a, 0.95).beginFill(0xe8c468, 0.9)
    .moveTo(layout.compass.noseTip.x, layout.compass.noseTip.y)
    .lineTo(layout.compass.noseLeft.x, layout.compass.noseLeft.y)
    .lineTo(layout.compass.noseRight.x, layout.compass.noseRight.y).closePath().endFill();
  root.addChild(hullG);

  if (layout.ordnance.badges.length) {
    const baseY = layout.compass.hullRadiusPx + 24;
    const total = layout.ordnance.badges.length;
    layout.ordnance.badges.forEach((b, idx) => {
      const chip = _makeBadge(PIXI, b.text, b.colorInt, Math.max(11, fontSize - 2), 0.85);
      chip.position.set(total > 1 ? (idx - (total - 1) * 0.5) * 86 : 0, baseY);
      root.addChild(chip);
    });
  }
  if (layout.ordnance.sceneMarkers.length) {
    const ordG = new PIXI.Graphics();
    root.addChild(ordG);
    for (const mk of layout.ordnance.sceneMarkers) {
      ordG.lineStyle(2.2, mk.colorInt, 0.88).beginFill(mk.colorInt, 0.1).drawCircle(mk.x, mk.y, mk.radiusPx).endFill();
      const chip = _makeBadge(PIXI, mk.label, mk.colorInt, Math.max(10, fontSize - 3), 0.82);
      chip.position.set(mk.x, mk.y - mk.radiusPx - 12);
      root.addChild(chip);
    }
  }
  return root;
}

// ── Настройки, переключение и хуки ──────────────────────────────────────────

/** Регистрирует клиентскую настройку тактической сетки пустотного боя (идемпотентно). */
export function registerVoidTacticalGridSettings() {
  if (typeof globalThis.game?.settings?.register !== "function") return false;
  if (globalThis.game.settings.settings?.has?.("warhammer-dbc.enableVoidTacticalGrid")) return false;
  globalThis.game.settings.register("warhammer-dbc", "enableVoidTacticalGrid", {
    name: "Тактическая сетка пустотного боя",
    hint: "При выборе токена корабля отображает на канвасе дуги обстрела (Н/ЛБ/ПБ/К/НП), кольца дальности в ПЕ, траекторию поворота и маркеры ордонанса.",
    scope: "client", config: true, type: Boolean, default: true,
    onChange: () => refreshVoidTacticalGrid()
  });
  return true;
}

/** Возвращает текущее состояние клиентской настройки тактической сетки. */
export function isVoidTacticalGridEnabled() {
  try {
    if (typeof globalThis.game?.settings?.get === "function") {
      return Boolean(globalThis.game.settings.get(NS, VOID_GRID_SETTING_KEY));
    }
  } catch { /* not registered yet */ }
  return _localToggleFallback;
}

/** Полностью очищает и уничтожает контейнер тактической сетки на канвасе. */
export function teardownVoidTacticalGrid() {
  if (_rafId && typeof globalThis.cancelAnimationFrame === "function") globalThis.cancelAnimationFrame(_rafId);
  _rafId = 0;
  if (_gridContainer) {
    try { _gridContainer.parent?.removeChild?.(_gridContainer); } catch { /* ignore */ }
    try { _gridContainer.destroy?.({ children: true, texture: true }); } catch { /* ignore */ }
    _gridContainer = null;
  }
}

/** Перерисовывает тактическую сетку для выбранного (или переданного) токена корабля. */
export function refreshVoidTacticalGrid(explicitToken = null) {
  teardownVoidTacticalGrid();
  if (!isVoidTacticalGridEnabled()) return null;
  const c = globalThis.canvas, PIXI = globalThis.PIXI;
  if (!c?.ready || !PIXI?.Container || !PIXI?.Graphics || !PIXI?.Text) return null;

  const token = explicitToken
    || c.tokens?.controlled?.find?.(t => t?.actor?.type === "ship" && t.visible !== false && !t.destroyed) || null;
  if (!token || token.destroyed || token.actor?.type !== "ship") return null;

  const parent = c.controls || c.interface || c.stage;
  if (!parent?.addChild) return null;

  const d = c.dimensions || {};
  const layout = computeVoidGridLayout(token, token.actor, {
    gridSize: d.size || 100, gridDistance: d.distance || 1,
    gridUnits: c.scene?.grid?.units || "", sceneTokens: c.tokens?.placeables || []
  });
  const fontSize = Math.max(12, Math.min(22, Math.round((d.size || 100) * 0.16)));
  const container = _buildGridContainer(PIXI, layout, fontSize);
  parent.addChild(container);
  _gridContainer = container;
  return layout;
}

/** Переключает отображение тактической сетки и возвращает новое состояние. */
export async function toggleVoidTacticalGrid() {
  const next = !isVoidTacticalGridEnabled();
  _localToggleFallback = next;
  try {
    if (typeof globalThis.game?.settings?.set === "function") {
      await globalThis.game.settings.set(NS, VOID_GRID_SETTING_KEY, next);
    }
  } catch { /* fallback to local state */ }
  refreshVoidTacticalGrid();
  return next;
}

function _scheduleRefresh() {
  if (_rafId) return;
  if (typeof globalThis.requestAnimationFrame === "function") {
    _rafId = globalThis.requestAnimationFrame(() => { _rafId = 0; refreshVoidTacticalGrid(); });
  } else {
    refreshVoidTacticalGrid();
  }
}

function _isRelevantTokenUpdate(doc, change) {
  if (!change || typeof change !== "object") return true;
  if (!("x" in change || "y" in change || "rotation" in change || "width" in change || "height" in change || "hidden" in change || "flags" in change)) {
    return false;
  }
  return doc?.actor?.type === "ship" || Boolean(globalThis.canvas?.tokens?.controlled?.some?.(t => t?.actor?.type === "ship"));
}

/** Идемпотентно подключает хуки канваса для авто-обновления и очистки тактической сетки. */
export function initVoidTacticalGrid() {
  if (_hooksRegistered || typeof globalThis.Hooks?.on !== "function") return false;
  _hooksRegistered = true;
  globalThis.Hooks.on("canvasReady", () => refreshVoidTacticalGrid());
  globalThis.Hooks.on("controlToken", () => _scheduleRefresh());
  globalThis.Hooks.on("updateToken", (doc, change) => { if (_isRelevantTokenUpdate(doc, change)) _scheduleRefresh(); });
  globalThis.Hooks.on("updateActor", (actor) => { if (actor?.type === "ship") _scheduleRefresh(); });
  globalThis.Hooks.on("deleteToken", () => _scheduleRefresh());
  globalThis.Hooks.on("canvasTearDown", () => teardownVoidTacticalGrid());
  return true;
}
