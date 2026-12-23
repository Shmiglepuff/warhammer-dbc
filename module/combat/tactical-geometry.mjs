import { isLobotomizedKataphron, servitorWillBonus } from "../mechanicum/servitor-passives.mjs";
import { nightSupport, wallArmor } from "../elite/night-support.mjs";
// module/combat/tactical-geometry.mjs
// Тактическая геометрия боя DoomBC: дистанции, полосы дальности, окружение/фланг,
// укрытия, шаблоны (Взрыв/Конус/Линия) и Подавляющий огонь (Suppressive Fire).
// Все чистые математические функции работают в Node без глобалов Foundry.

import { actionCostForRof, spendAP } from "./auto-combat/budget.mjs";
import { esc } from "../helpers/html.mjs";
import { evalTest, testNotes, testOpts } from "../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { evaluateTokenCoverRegions } from "../regions/tactical-regions.mjs";

const SYS = "warhammer-dbc";
const EPS = 1e-6;

export const DOOMBC_RANGE_BANDS = Object.freeze({
  pointBlank: { band: "pointBlank", rzKey: "pb",  label: "В упор",        modifier: 30,  inRange: true },
  short:      { band: "short",      rzKey: "sh",  label: "Короткая",      modifier: 10,  inRange: true },
  standard:   { band: "standard",   rzKey: "cb",  label: "Боевая",        modifier: 0,   inRange: true },
  long:       { band: "long",       rzKey: "lg",  label: "Дальняя",       modifier: -10, inRange: true },
  extreme:    { band: "extreme",    rzKey: "ex",  label: "Экстремальная", modifier: -30, inRange: true },
  outOfRange: { band: "outOfRange", rzKey: "out", label: "Вне дальности", modifier: null, inRange: false }
});

/** Коэффициент перевода единиц сцены в метры (м/m, фт/ft, ярд/yd, км/km, см/cm). */
export function unitToMetersFactor(units = "м") {
  const u = String(units ?? "").trim().toLowerCase();
  if (!u || u === "м" || u === "m" || u === "meter" || u === "meters" || u === "метр" || u === "метров" || u === "метра") return 1;
  if (u === "ft" || u === "фт" || u === "foot" || u === "feet" || u === "фут" || u === "фута" || u === "футов" || u === "'") return 0.3048;
  if (u === "yd" || u === "yds" || u === "yard" || u === "yards" || u === "ярд" || u === "ярдов") return 0.9144;
  if (u === "km" || u === "км") return 1000;
  if (u === "cm" || u === "см") return 0.01;
  return 1;
}

function _extractCenter(pt, gridSize = 100) {
  if (!pt || typeof pt !== "object") return null;
  const obj = pt.object ?? pt;
  if (obj.center && Number.isFinite(Number(obj.center.x)) && Number.isFinite(Number(obj.center.y))) {
    return { x: Number(obj.center.x), y: Number(obj.center.y) };
  }
  if (Number.isFinite(Number(obj.x)) && Number.isFinite(Number(obj.y))) {
    const doc = obj.document ?? obj;
    const w = Number(doc.width);
    const h = Number(doc.height);
    if (Number.isFinite(w) && Number.isFinite(h) && (obj.document || obj.actor || obj.texture)) {
      const gs = Number(gridSize) || 100;
      return { x: Number(obj.x) + (w * gs) / 2, y: Number(obj.y) + (h * gs) / 2 };
    }
    return { x: Number(obj.x), y: Number(obj.y) };
  }
  const doc = obj.document;
  if (doc && Number.isFinite(Number(doc.x)) && Number.isFinite(Number(doc.y))) {
    const gs = Number(gridSize) || 100;
    const w = Number(doc.width) || 1;
    const h = Number(doc.height) || 1;
    return { x: Number(doc.x) + (w * gs) / 2, y: Number(doc.y) + (h * gs) / 2 };
  }
  return null;
}

function _tokenId(tok) {
  return String(tok?.id ?? tok?.document?.id ?? "");
}

function _tokenName(tok) {
  return String(tok?.name ?? tok?.document?.name ?? tok?.actor?.name ?? "Цель");
}

function _tokenDisposition(tok) {
  const raw = tok?.document?.disposition ?? tok?.disposition;
  return Number.isFinite(Number(raw)) ? Number(raw) : null;
}

function _tokenRotation(tok) {
  const raw = tok?.document?.rotation ?? tok?.rotation;
  return Number.isFinite(Number(raw)) ? Number(raw) : null;
}

function _isTokenIncapacitated(tok) {
  if (!tok) return true;
  if (tok.defeated === true || tok.document?.hidden === true) return true;
  const cond = tok.actor?.system?.conditions;
  if (cond?.unconscious) return true;
  if (tok.actor?.statuses?.has?.("dead")) return true;
  return false;
}

function _normalizeAngleDeg(deg) {
  return ((Number(deg) % 360) + 360) % 360;
}

function _absAngleDiffDeg(a, b) {
  const diff = Math.abs(_normalizeAngleDeg(a) - _normalizeAngleDeg(b));
  return diff > 180 ? 360 - diff : diff;
}

function _resolveGrid(grid = null) {
  const g = grid || {};
  const cGrid = globalThis.canvas?.grid;
  const cDim = globalThis.canvas?.dimensions;
  const sGrid = globalThis.canvas?.scene?.grid;
  const gridSize = Number(g.gridSize ?? g.size ?? cDim?.size ?? cGrid?.size ?? sGrid?.size) || 100;
  const gridDistance = Number(g.gridDistance ?? g.distance ?? cDim?.distance ?? sGrid?.distance) || 2;
  const units = String(g.units ?? sGrid?.units ?? cDim?.units ?? "м").trim() || "м";
  return { gridSize, gridDistance, units };
}

/**
 * Переводит расстояние между центрами двух точек/токенов на канвасе в метры.
 * Поддерживает `m`/`м`, `ft`/`фт`, `yd`, `km`, `cm`.
 */
export function computeTokenDistanceMeters(aCenter, bCenter, { gridSize = 100, gridDistance = 2, units = "м" } = {}) {
  const gs = Number(gridSize);
  const gd = Number(gridDistance);
  if (!Number.isFinite(gs) || gs <= 0 || !Number.isFinite(gd) || gd <= 0) return null;
  const a = _extractCenter(aCenter, gs);
  const b = _extractCenter(bCenter, gs);
  if (!a || !b) return null;
  const pxDist = Math.hypot(b.x - a.x, b.y - a.y);
  const sceneDist = (pxDist / gs) * gd;
  const meters = sceneDist * unitToMetersFactor(units);
  return Math.round(meters * 100) / 100;
}

/**
 * Каноническая полоса дистанции DoomBC:
 *  • pointBlank ≤ 2 м (+30) [или pointBlankMeters из мода]
 *  • short ≤ R/2 (+10)
 *  • standard ≤ R (0)
 *  • long ≤ 2R (−10)
 *  • extreme ≤ 3R (−30; с Гиростабилизатором −10)
 *  • outOfRange > 3R (modifier: null)
 */
export function resolveDoomBCRangeBand(
  distMeters,
  weaponRangeMeters,
  { isMelee = false, isThrown = false, isSpray = false, pointBlankMeters = 2, gyroStabilized = false } = {}
) {
  const d = Number(distMeters);
  const R = Number(weaponRangeMeters) || 0;
  if (!Number.isFinite(d) || d < 0) {
    return { ...DOOMBC_RANGE_BANDS.outOfRange, distMeters: null };
  }
  if (isMelee) {
    const reach = R > 0 ? R : 2;
    if (d <= reach + EPS) {
      return { band: "melee", rzKey: null, label: "Ближний бой", modifier: 0, inRange: true, distMeters: d };
    }
    return { band: "outOfRange", rzKey: "out", label: "Вне досягаемости", modifier: null, inRange: false, distMeters: d };
  }
  if (isSpray) {
    const coneLen = R > 0 ? R : 30;
    if (d <= coneLen + EPS) {
      return { band: "spray", rzKey: "cb", label: "Спрей (в конусе)", modifier: 0, inRange: true, distMeters: d };
    }
    return { ...DOOMBC_RANGE_BANDS.outOfRange, distMeters: d };
  }
  if (R <= 0) {
    return { ...DOOMBC_RANGE_BANDS.outOfRange, distMeters: d };
  }
  const pb = (Number.isFinite(Number(pointBlankMeters)) && Number(pointBlankMeters) > 0)
    ? Number(pointBlankMeters)
    : 2;
  if (d <= pb + EPS) {
    return { ...DOOMBC_RANGE_BANDS.pointBlank, distMeters: d, isThrown: !!isThrown };
  }
  if (d <= R / 2 + EPS) {
    return { ...DOOMBC_RANGE_BANDS.short, distMeters: d, isThrown: !!isThrown };
  }
  if (d <= R + EPS) {
    return { ...DOOMBC_RANGE_BANDS.standard, distMeters: d, isThrown: !!isThrown };
  }
  if (d <= R * 2 + EPS) {
    return { ...DOOMBC_RANGE_BANDS.long, distMeters: d, isThrown: !!isThrown };
  }
  if (d <= R * 3 + EPS) {
    return {
      ...DOOMBC_RANGE_BANDS.extreme,
      modifier: gyroStabilized ? -10 : -30,
      distMeters: d,
      isThrown: !!isThrown
    };
  }
  return { ...DOOMBC_RANGE_BANDS.outOfRange, distMeters: d, isThrown: !!isThrown };
}

/**
 * Оценивает окружение / численный перевес (2:1 → +10, 3:1+ → +20), фланг (клещи ≥ 120°)
 * и заход в тыл цели (135°–180° от направления взгляда цели), а для стрельбы — стрельбу в рукопашную.
 */
export function evaluateTacticalFlankAndOutnumber(
  attackerToken,
  targetToken,
  allTokens = [],
  { isMelee = true, reachMeters = 3, grid = null } = {}
) {
  const empty = {
    isMelee: Boolean(isMelee),
    friendlyCount: 0,
    defenderCount: 1,
    outnumberBonus: 0,
    outnumberRatio: "",
    outnumberLabel: "",
    modCheckboxLabel: "",
    isFlanking: false,
    isRearArc: false,
    flankLabel: "",
    shootingIntoMelee: false,
    engagedAllyIds: []
  };
  if (!attackerToken || !targetToken) return empty;

  const g = _resolveGrid(grid);
  const atkCenter = _extractCenter(attackerToken, g.gridSize);
  const tgtCenter = _extractCenter(targetToken, g.gridSize);
  if (!atkCenter || !tgtCenter) return empty;

  const reach = Math.max(0.5, Number(reachMeters) || 3);
  const atkId = _tokenId(attackerToken);
  const tgtId = _tokenId(targetToken);
  const atkDisp = _tokenDisposition(attackerToken);
  const tgtDisp = _tokenDisposition(targetToken);

  const rawList = Array.isArray(allTokens) ? allTokens : [...(allTokens || [])];
  const seen = new Set();
  const engagedAllies = [];
  let defenderSupport = 0;

  const addCandidate = (tok, forceFriendly = false) => {
    if (!tok || tok === targetToken) return;
    const tid = _tokenId(tok);
    if (tid && tgtId && tid === tgtId) return;
    const key = tid || tok;
    if (seen.has(key)) return;
    seen.add(key);
    if (!forceFriendly && _isTokenIncapacitated(tok)) return;
    const c = _extractCenter(tok, g.gridSize);
    if (!c) return;
    const dToTgt = computeTokenDistanceMeters(c, tgtCenter, g);
    if (dToTgt === null) return;

    const disp = _tokenDisposition(tok);
    const isSelf = tok === attackerToken || (atkId && tid && tid === atkId);
    const isFriendly = forceFriendly || isSelf
      || (atkDisp !== null && disp !== null ? disp === atkDisp : (tgtDisp !== null && disp !== null ? disp !== tgtDisp : false));
    const isDefenderAlly = !isFriendly && (tgtDisp !== null && disp !== null ? disp === tgtDisp : false);

    if (isFriendly && dToTgt <= reach + EPS) {
      engagedAllies.push({ token: tok, id: tid, center: c, isSelf });
    } else if (isDefenderAlly && isMelee) {
      const dToAtk = computeTokenDistanceMeters(c, atkCenter, g);
      if (dToAtk !== null && dToAtk <= reach + EPS) defenderSupport += 1;
    }
  };

  for (const t of rawList) addCandidate(t, false);
  if (isMelee) addCandidate(attackerToken, true);

  const friendlyCount = engagedAllies.length;
  const defenderCount = 1 + defenderSupport;
  const alliesOtherThanAtk = engagedAllies.filter(a => !a.isSelf);
  const shootingIntoMelee = !isMelee && alliesOtherThanAtk.length > 0;

  let outnumberBonus = 0;
  let outnumberRatio = "";
  let outnumberLabel = "";
  let modCheckboxLabel = "";
  if (isMelee && friendlyCount >= 2) {
    const ratio = friendlyCount / Math.max(1, defenderCount);
    if (ratio >= 3) {
      outnumberBonus = 20;
      outnumberRatio = "3:1";
      outnumberLabel = "Окружение 3:1 (+20)";
      modCheckboxLabel = "Числ. перевес 3к1";
    } else if (ratio >= 2) {
      outnumberBonus = 10;
      outnumberRatio = "2:1";
      outnumberLabel = "Окружение 2:1 (+10)";
      modCheckboxLabel = "Числ. перевес 2к1";
    }
  }

  // Проверка фланга (союзник на противоположной стороне цели ≥ 120°)
  let isFlanking = false;
  if (isMelee && alliesOtherThanAtk.length > 0) {
    const atkAng = Math.atan2(atkCenter.y - tgtCenter.y, atkCenter.x - tgtCenter.x) * 180 / Math.PI;
    for (const ally of alliesOtherThanAtk) {
      const allyAng = Math.atan2(ally.center.y - tgtCenter.y, ally.center.x - tgtCenter.x) * 180 / Math.PI;
      if (_absAngleDiffDeg(atkAng, allyAng) >= 120 - EPS) {
        isFlanking = true;
        break;
      }
    }
  }

  // Проверка тыловой дуги (соответствует конвенции vehicleSideFrom: 0° = Север −Y, тыл ≥ 135°)
  let isRearArc = false;
  const tgtRot = _tokenRotation(targetToken);
  if (tgtRot !== null && (atkCenter.x !== tgtCenter.x || atkCenter.y !== tgtCenter.y)) {
    const bearing = Math.atan2(atkCenter.x - tgtCenter.x, -(atkCenter.y - tgtCenter.y)) * 180 / Math.PI;
    const rel = ((bearing - tgtRot) % 360 + 540) % 360 - 180;
    isRearArc = Math.abs(rel) >= 135;
  }

  const flankLabel = isRearArc ? "Тыл" : (isFlanking ? "Фланг" : "");

  return {
    isMelee: Boolean(isMelee),
    friendlyCount,
    defenderCount,
    outnumberBonus,
    outnumberRatio,
    outnumberLabel,
    modCheckboxLabel,
    isFlanking,
    isRearArc,
    flankLabel,
    shootingIntoMelee,
    engagedAllyIds: engagedAllies.map(a => a.id).filter(Boolean)
  };
}

function _segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const rX = bx - ax;
  const rY = by - ay;
  const sX = dx - cx;
  const sY = dy - cy;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-9) return false;
  const qpX = cx - ax;
  const qpY = cy - ay;
  const t = (qpX * sY - qpY * sX) / denom;
  const u = (qpX * rY - qpY * rX) / denom;
  return t > EPS && t < 1 - EPS && u >= -EPS && u <= 1 + EPS;
}

function _extractWallGeometry(wall) {
  if (!wall || typeof wall !== "object") return null;
  const doc = wall.document ?? wall;
  let x1, y1, x2, y2;
  if (Array.isArray(doc.c) && doc.c.length >= 4) {
    [x1, y1, x2, y2] = doc.c.map(Number);
  } else if (Number.isFinite(Number(doc.x1)) && Number.isFinite(Number(doc.y1))
      && Number.isFinite(Number(doc.x2)) && Number.isFinite(Number(doc.y2))) {
    x1 = Number(doc.x1); y1 = Number(doc.y1);
    x2 = Number(doc.x2); y2 = Number(doc.y2);
  } else {
    return null;
  }
  if (![x1, y1, x2, y2].every(Number.isFinite)) return null;
  const door = Number(doc.door) || 0;
  const ds = Number(doc.ds) || 0;
  // Открытая дверь (ds === 1) не даёт укрытия
  if (door > 0 && ds === 1) return null;

  const move = doc.move === undefined ? 20 : Number(doc.move);
  const sight = doc.sight === undefined ? 20 : Number(doc.sight);
  const flagCover = Number(doc.getFlag?.(SYS, "coverAP") ?? doc.flags?.[SYS]?.coverAP ?? doc.coverAP);
  const flagLabel = String(doc.getFlag?.(SYS, "coverLabel") ?? doc.flags?.[SYS]?.coverLabel ?? doc.label ?? "").trim();

  if (Number.isFinite(flagCover) && flagCover > 0) {
    return { x1, y1, x2, y2, coverAP: flagCover, label: flagLabel || `Укрытие (AP ${flagCover})`, source: "wall" };
  }
  if (move <= 0 && sight <= 0 && !doc.isCover) return null;

  // Дверь (закрыта/заперта) → 8 AP; низкая/ограничивающая преграда (блокирует движение или частичный обзор) → 8 AP; стена → 16 AP
  if (door > 0) {
    return { x1, y1, x2, y2, coverAP: 8, label: flagLabel || "Дверь / переборка (AP 8)", source: "wall" };
  }
  if (doc.isCover || (move > 0 && sight === 0) || sight === 10 || doc.partialCover) {
    return { x1, y1, x2, y2, coverAP: 8, label: flagLabel || "Частичное укрытие (AP 8)", source: "wall" };
  }
  return { x1, y1, x2, y2, coverAP: 16, label: flagLabel || "Сплошное укрытие (AP 16)", source: "wall" };
}

/**
 * Определяет наличие укрытия между атакующим и целью по флагам цели и стенам сцены.
 * Безопасно работает при отсутствии canvas/стен.
 */
export function evaluateTokenCover(attackerCenter, targetCenter, { walls = null, targetToken = null, scene = null, regions = null, isMelee = false } = {}) {
  let best = { hasCover: false, coverAP: 0, label: "", source: "" };
  const effTargetToken = targetToken || (targetCenter && (targetCenter.document || targetCenter.center) ? targetCenter : null);

  // 1. Явный флаг/поле укрытия на токене или акторе цели
  const tgtDoc = effTargetToken?.document ?? effTargetToken;
  const flagAP = Number(
    tgtDoc?.getFlag?.(SYS, "coverAP")
    ?? tgtDoc?.flags?.[SYS]?.coverAP
    ?? effTargetToken?.coverAP
    ?? effTargetToken?.actor?.system?.coverAP
    ?? 0
  );
  if (Number.isFinite(flagAP) && flagAP > 0) {
    const customLbl = String(
      tgtDoc?.getFlag?.(SYS, "coverLabel")
      ?? tgtDoc?.flags?.[SYS]?.coverLabel
      ?? effTargetToken?.coverLabel
      ?? ""
    ).trim();
    best = {
      hasCover: true,
      coverAP: flagAP,
      label: customLbl || `Укрытие цели (AP ${flagAP})`,
      source: "token"
    };
  }

  // Для Стены Ночи проверьте, что огонь действительно идёт через защитника.
  const wall = !isMelee && nightSupport(effTargetToken?.actor, "wall");
  if (wall && wall.scene === globalThis.canvas?.scene?.id) {
    const guard = canvas.tokens?.get?.(wall.token);
    const ap = guard?.actor?.uuid === wall.from ? wallArmor(guard.actor) : 0;
    const g = _extractCenter(guard), a = _extractCenter(attackerCenter), b = _extractCenter(effTargetToken);
    if (ap > best.coverAP && g && a && b) {
      const grid = canvas.scene.grid;
      const meters = computeTokenDistanceMeters(g, b, { gridSize:grid.size, gridDistance:grid.distance, units:grid.units });
      const dx = b.x - a.x, dy = b.y - a.y;
      const offset = Math.abs(dx * (g.y - a.y) - dy * (g.x - a.x)) / Math.hypot(dx, dy);
      const between = (a.x - g.x) * (b.x - g.x) + (a.y - g.y) * (b.y - g.y) < 0;
      if (between && meters != null && meters <= 2 && offset <= (guard.w || grid.size) / 2)
        best = { hasCover:true, coverAP:ap, label:"Стена Ночи", source:"token", guardUuid:guard.actor.uuid };
    }
  }

  // 1b. Нативный регион укрытия Foundry v14 (`tacticalCover`)
  if (effTargetToken || Array.isArray(regions)) {
    const regCov = evaluateTokenCoverRegions(effTargetToken, { scene, regions, isMelee });
    if (regCov.hasCover && (!best.hasCover || regCov.coverAP > best.coverAP)) {
      best = { hasCover: true, coverAP: regCov.coverAP, label: regCov.label, source: "region" };
    }
  }

  // 2. Пересечение луча со стенами / преградами
  const a = _extractCenter(attackerCenter);
  const b = _extractCenter(targetCenter);
  if (a && b && (a.x !== b.x || a.y !== b.y)) {
    let wallList = walls;
    if (wallList == null) {
      wallList = globalThis.canvas?.walls?.placeables ?? globalThis.canvas?.scene?.walls ?? [];
    }
    const arr = Array.isArray(wallList) ? wallList : [...(wallList || [])];
    for (const w of arr) {
      const wg = _extractWallGeometry(w);
      if (!wg) continue;
      if (_segmentsIntersect(a.x, a.y, b.x, b.y, wg.x1, wg.y1, wg.x2, wg.y2)) {
        if (!best.hasCover || wg.coverAP > best.coverAP) {
          best = { hasCover: true, coverAP: wg.coverAP, label: wg.label, source: wg.source };
        }
      }
    }
  }

  return best;
}

/**
 * Собирает токены внутри шаблона (`circle` — Взрыв, `cone` — Огнемёт/Спрей, `ray` — Луч/Линия).
 * Возвращает список, отсортированный по возрастанию дистанции от центра/источника шаблона.
 */
export function collectTokensInTemplate(
  templateShape,
  tokens = [],
  { gridSize = 100, gridDistance = 2, units = "м", excludeTokenId = null } = {}
) {
  if (!templateShape || typeof templateShape !== "object") return [];
  const type = String(templateShape.type || templateShape.t || "circle").toLowerCase();
  const ox = Number(templateShape.x);
  const oy = Number(templateShape.y);
  if (!Number.isFinite(ox) || !Number.isFinite(oy)) return [];

  const g = { gridSize: Number(gridSize) || 100, gridDistance: Number(gridDistance) || 2, units };
  const meterPerPx = (g.gridDistance / g.gridSize) * unitToMetersFactor(units);
  const excludeId = excludeTokenId ? String(excludeTokenId) : "";
  const list = Array.isArray(tokens) ? tokens : [...(tokens || [])];
  const matches = [];

  for (const tok of list) {
    if (!tok) continue;
    const tid = _tokenId(tok);
    if (excludeId && tid && tid === excludeId) continue;
    const c = _extractCenter(tok, g.gridSize);
    if (!c) continue;

    const dxPx = c.x - ox;
    const dyPx = c.y - oy;
    const dxM = dxPx * meterPerPx;
    const dyM = dyPx * meterPerPx;
    const distMeters = Math.round(Math.hypot(dxM, dyM) * 100) / 100;
    const tokAngleDeg = _normalizeAngleDeg(Math.atan2(dyPx, dxPx) * 180 / Math.PI);

    let inside = false;
    if (type === "circle") {
      const radius = Number(templateShape.radiusMeters ?? templateShape.distanceMeters ?? templateShape.distance ?? 0);
      if (radius > 0 && distMeters <= radius + EPS) inside = true;
    } else if (type === "cone") {
      const distMax = Number(templateShape.distanceMeters ?? templateShape.distance ?? templateShape.radiusMeters ?? 0);
      const angleDeg = Number(templateShape.angleDeg ?? templateShape.angle ?? 30);
      const dirDeg = Number(templateShape.directionDeg ?? templateShape.direction ?? 0);
      if (distMax > 0 && angleDeg > 0 && distMeters <= distMax + EPS) {
        inside = distMeters <= EPS || _absAngleDiffDeg(tokAngleDeg, dirDeg) <= (angleDeg / 2) + EPS;
      }
    } else if (type === "ray" || type === "line") {
      const lenMax = Number(templateShape.distanceMeters ?? templateShape.distance ?? 0);
      const widthM = Number(templateShape.widthMeters ?? templateShape.width ?? 2);
      const dirRad = (Number(templateShape.directionDeg ?? templateShape.direction ?? 0) * Math.PI) / 180;
      const ux = Math.cos(dirRad);
      const uy = Math.sin(dirRad);
      const along = dxM * ux + dyM * uy;
      const perp = Math.abs(-dxM * uy + dyM * ux);
      if (lenMax > 0 && widthM > 0 && along >= -EPS && along <= lenMax + EPS && perp <= (widthM / 2) + EPS) {
        inside = true;
      }
    }

    if (inside) {
      matches.push({
        token: tok,
        id: tid,
        name: _tokenName(tok),
        distanceMeters: distMeters,
        angleDeg: Math.round(tokAngleDeg * 10) / 10
      });
    }
  }

  matches.sort((a, b) => a.distanceMeters - b.distanceMeters || a.name.localeCompare(b.name, "ru"));
  return matches;
}

/** Извлекает параметры шаблонного оружия (Blast / Spray / Flame / Barrage). */
export function detectWeaponTemplateSpec(item, wProps = [], wp = {}, atkRange = 0) {
  const props = Array.isArray(wProps) && wProps.length
    ? wProps
    : (Array.isArray(item?.system?.weaponProps) ? item.system.weaponProps : []);
  const blastProp = props.find(p => p?.key === "blast");
  const barrageProp = props.find(p => p?.key === "barrage");
  const smokeProp = props.find(p => p?.key === "smoke");
  const haywireProp = props.find(p => p?.key === "haywire");
  const isSpray = Boolean(
    wp?.spray
    || props.some(p => p?.key === "spray" || p?.key === "flame")
    || /огнем|flamer|spray/i.test(String(item?.system?.weaponType || ""))
  );
  const isBarrage = Boolean(barrageProp || /barrage|залп/i.test(String(item?.system?.weaponType || "")));
  const blastMeters = Math.max(
    Number(blastProp?.rating) || 0,
    Number(barrageProp?.rating) || (isBarrage ? 4 : 0),
    Number(smokeProp?.rating) || 0,
    Number(haywireProp?.rating) || 0
  );
  const rangeMeters = Number(atkRange || item?.system?.range) || (isSpray ? 30 : 0);
  const hasTemplate = blastMeters > 0 || isSpray || isBarrage;
  return { hasTemplate, blastMeters, isSpray, isBarrage, rangeMeters };
}

/**
 * Находит цели в активном MeasuredTemplate на канвасе или строит виртуальный
 * шаблон Blast(X) вокруг цели / конус Spray 30° от стрелка к цели.
 */
export function resolveCanvasTemplateTargets({
  actor = null,
  attackerToken = null,
  weapon = null,
  rangeMeters = 0,
  blastMeters = 0,
  isSpray = false,
  applyTargets = false
} = {}) {
  const c = globalThis.canvas;
  if (!c?.ready) return { source: "none", shape: null, matches: [], count: 0 };

  const g = _resolveGrid();
  const unitFactor = unitToMetersFactor(g.units);
  const atkTok = attackerToken || actor?.getActiveTokens?.()?.[0] || null;
  const userTargets = [...(globalThis.game?.user?.targets ?? [])];
  const primaryTgt = userTargets[0] || null;
  const allTokens = c.tokens?.placeables || [];

  let source = "none";
  let shape = null;

  // 1. Активный MeasuredTemplate на сцене (приоритет шаблону текущего игрока)
  const templates = [...(c.templates?.placeables || [])].filter(t => {
    const tt = String(t?.document?.t || "").toLowerCase();
    return tt === "circle" || tt === "cone" || tt === "ray";
  });
  if (templates.length) {
    const uid = globalThis.game?.user?.id;
    const owned = templates.filter(t => t.document?.author?.id === uid || t.document?.user?.id === uid);
    const picked = (owned.length ? owned : templates)[(owned.length ? owned : templates).length - 1];
    const doc = picked.document;
    const tType = String(doc.t || "circle").toLowerCase();
    const distM = (Number(doc.distance) || 0) * unitFactor;
    shape = {
      type: tType,
      x: Number(doc.x) || 0,
      y: Number(doc.y) || 0,
      radiusMeters: distM,
      distanceMeters: distM,
      directionDeg: Number(doc.direction) || 0,
      angleDeg: Number(doc.angle) || 30,
      widthMeters: (Number(doc.width) || 2) * unitFactor
    };
    source = "measured";
  } else if (isSpray && atkTok) {
    // 2. Виртуальный 30° конус Spray от стрелка к цели (или по направлению токена)
    const aC = _extractCenter(atkTok, g.gridSize);
    const tC = primaryTgt ? _extractCenter(primaryTgt, g.gridSize) : null;
    let dirDeg = 0;
    if (aC && tC && (tC.x !== aC.x || tC.y !== aC.y)) {
      dirDeg = _normalizeAngleDeg(Math.atan2(tC.y - aC.y, tC.x - aC.x) * 180 / Math.PI);
    } else {
      const rot = _tokenRotation(atkTok) ?? 0;
      dirDeg = _normalizeAngleDeg(rot - 90);
    }
    shape = {
      type: "cone",
      x: aC?.x ?? 0,
      y: aC?.y ?? 0,
      directionDeg: dirDeg,
      distanceMeters: Number(rangeMeters || weapon?.system?.range) || 30,
      angleDeg: 30
    };
    source = "virtual";
  } else if (Number(blastMeters) > 0 && primaryTgt) {
    // 3. Виртуальный круг Blast(X) вокруг текущей цели
    const tC = _extractCenter(primaryTgt, g.gridSize);
    shape = {
      type: "circle",
      x: tC?.x ?? 0,
      y: tC?.y ?? 0,
      radiusMeters: Number(blastMeters)
    };
    source = "virtual";
  }

  if (!shape) return { source: "none", shape: null, matches: [], count: 0 };

  const excludeTokenId = (source === "virtual" && shape.type === "cone") ? _tokenId(atkTok) : null;
  const matches = collectTokensInTemplate(shape, allTokens, { ...g, excludeTokenId });

  let applied = false;
  const user = globalThis.game?.user;
  if (applyTargets && user && matches.length) {
    const wanted = new Set(matches.map(m => m.token));
    const changes = [...(user.targets || [])].filter(t => !wanted.has(t));
    changes.push(...[...wanted].filter(t => !user.targets?.has?.(t)));
    if (changes.every(t => typeof t?.setTarget === "function")) {
      changes.forEach((t, i) => t.setTarget(wanted.has(t), { releaseOthers: false, groupSelection: i + 1 < changes.length }));
    } else user.updateTokenTargets?.(matches.map(m => m.id));
    applied = user.targets?.size === wanted.size && [...wanted].every(t => user.targets.has(t));
  }

  return { source, shape, matches, count: matches.length, applied };
}

/** Число попаданий Подавляющего огня: 1 попадание за каждые 2 Успеха (нечётные СУ: 1, 3, 5…), до maxHits. */
export function computeSuppressiveHits(success, dos, maxHits = 10) {
  if (!success) return 0;
  const d = Math.max(0, Math.trunc(Number(dos) || 0));
  if (d <= 0) return 0;
  const cap = Math.max(1, Math.trunc(Number(maxHits) || 10));
  return Math.min(Math.ceil(d / 2), cap);
}

/**
 * План Подавляющего огня (DoomBC, стр. 35):
 *  • Полное действие (Full Action), модификатор BS −20, сектор 45°;
 *  • Расход: Full Auto RoF (или 10 патронов, если rof_full не задан);
 *  • Попадания: 1 за каждые 2 Успеха (нечётные СУ) до RoF;
 *  • Тест на Подавление: WP −20 (`pinningMod = -20`).
 */
export function buildSuppressiveFirePlan({ actor = null, weapon = null, bsBase = null, extraMod = 0, targetTokens = [] } = {}) {
  const sys = weapon?.system ?? weapon ?? {};
  const rofFull = Number(sys.rof_full ?? sys.rofFull) || 0;
  const rofSemi = Number(sys.rof_semi ?? sys.rofSemi) || 0;
  const ammoCost = rofFull > 0 ? rofFull : 10;
  const bsVal = bsBase !== null && bsBase !== undefined
    ? Number(bsBase) || 0
    : ((Number(actor?.system?.characteristics?.bs?.total) || 0) + (Number(sys.attackBonus) || 0));
  const modExtra = Number(extraMod) || 0;
  const bsMod = -20;
  const threshold = bsVal + bsMod + modExtra;
  const pinningMod = -20;
  const magMax = Number(sys.magazineMax) || 0;
  const magCur = Number(sys.magazineCur) || 0;
  const hasMagazine = magMax > 0;
  const ammoSufficient = !hasMagazine || magCur > 0;

  const list = Array.isArray(targetTokens) ? targetTokens : [...(targetTokens || [])];
  const targets = list.filter(Boolean).map(t => ({
    id: _tokenId(t),
    tokenUuid: String(t.document?.uuid ?? t.uuid ?? ""),
    actorUuid: String(t.actor?.uuid ?? t.document?.actor?.uuid ?? ""),
    name: _tokenName(t)
  }));

  return {
    actionCost: "full",
    actionLabel: "Полное действие",
    bsBase: bsVal,
    bsMod,
    extraMod: modExtra,
    threshold,
    zoneAngleDeg: 45,
    rofFull,
    rofSemi,
    ammoCost,
    pinningMod,
    pinningChar: "wp",
    hasMagazine,
    magCur,
    magMax,
    ammoSufficient,
    targets,
    hitsForDoS: (dos, success = true) => computeSuppressiveHits(success, dos, ammoCost)
  };
}

/** Сборка безопасной Reliquary HTML-карточки Подавляющего огня с кнопками теста WP −20. */
export function buildSuppressiveChatHtml(plan, evalRes, {
  actorName = "",
  weaponName = "Оружие",
  rollTotal = 0,
  magAfter = null,
  magMax = 0,
  hasMag = false
} = {}) {
  const hits = computeSuppressiveHits(evalRes?.success, evalRes?.deg, plan.ammoCost);
  const outcome = evalRes?.success
    ? `<span class="roll-success">Подавляющий залп — ${evalRes.deg} ${_degWord(evalRes.deg)} · Попаданий: <b>${hits}</b> (в Торс)</span>`
    : `<span class="roll-failure">Мимо (${evalRes?.deg ?? 1} ${_degWord(evalRes?.deg ?? 1)}) — но зона подавлена!</span>`;
  const modStr = plan.extraMod ? ` ${plan.extraMod >= 0 ? "+" : ""}${plan.extraMod}` : "";
  const ammoRow = hasMag
    ? `<div class="roll-ammo-block">Расход: <b>${plan.ammoCost}</b> · Магазин: <b>${magAfter ?? plan.magCur}/${magMax || plan.magMax}</b></div>`
    : `<div class="roll-ammo-block">Расход очереди: <b>${plan.ammoCost}</b> выстр.</div>`;

  const pinBtns = plan.targets.length
    ? plan.targets.map(t => `
        <button type="button" class="wh-dodge-btn wh-pinning-btn" data-act="wh-pinning-test"
          data-target-token-uuid="${esc(t.tokenUuid)}"
          data-target-actor-uuid="${esc(t.actorUuid)}"
          data-target-name="${esc(t.name)}"
          data-pinning-mod="${plan.pinningMod}">
          Тест на Подавление (WP ${plan.pinningMod}): ${esc(t.name)}
        </button>`).join("")
    : `<button type="button" class="wh-dodge-btn wh-pinning-btn" data-act="wh-pinning-test"
        data-pinning-mod="${plan.pinningMod}">
        Тест на Подавление (WP ${plan.pinningMod}) — выбранный токен
      </button>`;

  return `
    <div class="wh-roll-result wh-suppressive-card">
      <div class="roll-header">${rollIcon("target", "#ffb84d")}Подавляющий огонь — ${esc(weaponName)}</div>
      <div class="roll-threshold">
        ${esc(actorName)} · ${esc(plan.actionLabel)} · Сектор ${plan.zoneAngleDeg}° ·
        BS ${plan.bsBase} − 20${modStr} → Порог: <b>${plan.threshold}</b>
      </div>
      <div class="roll-dice">Бросок 1d100: <b>${rollTotal}</b></div>
      <div class="roll-outcome">${outcome}${testNotes(evalRes || {})}</div>
      <div class="roll-suppression">
        Все цели в секторе <b>${plan.zoneAngleDeg}°</b> обязаны пройти тест на Подавление (<b>WP ${plan.pinningMod}</b>), даже при промахе!
        ${hits > 0 ? `<br>ГМ распределяет <b>${hits}</b> попадан${hits === 1 ? "ие" : hits < 5 ? "ия" : "ий"} в Торс среди целей в секторе.` : ""}
      </div>
      ${ammoRow}
      <div class="roll-defense-section">
        <div class="roll-section-head">Подавление целей (WP ${plan.pinningMod})</div>
        <div class="roll-defense-btns">${pinBtns}</div>
      </div>
    </div>`;
}

/** Выполняет Подавляющий огонь (BS −20, расход патронов, карточка чата с кнопками WP −20). */
export async function executeSuppressiveFire(actor, weapon, { attackerToken = null, targetTokens = null, extraMod = 0 } = {}) {
  if (!actor || !weapon) return null;
  if (weapon.system?.needsRecharge) {
    globalThis.ui?.notifications?.warn?.(`${weapon.name}: оружие на подзарядке в этот Ход.`);
    return { ok: false, reason: "recharge" };
  }
  const atkTok = attackerToken || actor.getActiveTokens?.()?.[0] || null;
  let targets = targetTokens != null ? [...targetTokens] : [...(globalThis.game?.user?.targets ?? [])];

  // Если цели не выбраны — пробуем собрать цели в 45° конусе перед стрелком
  if (!targets.length && atkTok && globalThis.canvas?.ready) {
    const g = _resolveGrid();
    const aC = _extractCenter(atkTok, g.gridSize);
    const rot = _tokenRotation(atkTok) ?? 0;
    const rangeM = Number(weapon.system?.range) || 30;
    const matches = collectTokensInTemplate(
      { type: "cone", x: aC?.x ?? 0, y: aC?.y ?? 0, directionDeg: _normalizeAngleDeg(rot - 90), distanceMeters: rangeM, angleDeg: 45 },
      globalThis.canvas.tokens?.placeables || [],
      { ...g, excludeTokenId: _tokenId(atkTok) }
    );
    targets = matches.map(m => m.token);
  }

  const plan = buildSuppressiveFirePlan({ actor, weapon, extraMod, targetTokens: targets });
  if (!plan.ammoSufficient) {
    globalThis.ui?.notifications?.warn?.(`${weapon.name}: магазин пуст — перезарядите оружие перед Подавляющим огнём!`);
    return { ok: false, reason: "empty_mag", plan };
  }

  const RollCls = globalThis.Roll;
  const roll = await new RollCls("1d100").evaluate();
  const rv = roll.total;
  const res = evalTest(rv, plan.threshold, testOpts(actor, "bs"));
  const hits = computeSuppressiveHits(res.success, res.deg, plan.ammoCost);

  let magAfter = plan.magCur;
  if (plan.hasMagazine) {
    magAfter = Math.max(0, plan.magCur - plan.ammoCost);
    await weapon.update?.({ "system.magazineCur": magAfter });
  }

  await spendAP(actor, actionCostForRof("suppression"));
  const content = buildSuppressiveChatHtml(plan, res, {
    actorName: actor.name,
    weaponName: weapon.name,
    rollTotal: rv,
    magAfter,
    magMax: plan.magMax,
    hasMag: plan.hasMagazine
  });

  if (globalThis.ChatMessage?.create) {
    const msgData = {
      speaker: globalThis.ChatMessage.getSpeaker?.({ actor }) ?? { alias: actor.name },
      content,
      rolls: [roll],
      sound: globalThis.CONFIG?.sounds?.dice
    };
    const finalMsg = globalThis.game?.settings ? applyChatMode(msgData, chatMode()) : msgData;
    await globalThis.ChatMessage.create(finalMsg);
  }

  return { ok: true, plan, roll, evalResult: res, hits, magAfter };
}

/** Форматирует компактную строку тактической телеметрии для бейджа в диалоге атаки. */
export function formatTacticalTelemetryText({ rangeBand = null, distMeters = null, flank = null, cover = null, isMelee = false } = {}) {
  const parts = [];
  if (Number.isFinite(Number(distMeters))) {
    const dStr = `${Math.round(Number(distMeters) * 10) / 10} м`;
    if (rangeBand && rangeBand.label) {
      const modTxt = rangeBand.modifier === null
        ? "невозможен"
        : (rangeBand.modifier > 0 ? `+${rangeBand.modifier}` : rangeBand.modifier < 0 ? `${rangeBand.modifier}` : "±0");
      parts.push(`Дистанция: ${dStr} → ${rangeBand.label} (${modTxt})`);
    } else {
      parts.push(`Дистанция: ${dStr}`);
    }
  }
  if (flank?.outnumberLabel) parts.push(flank.outnumberLabel);
  if (flank?.flankLabel) parts.push(flank.flankLabel);
  if (!isMelee && flank?.shootingIntoMelee) parts.push("В рукопашной (−20)");
  if (!isMelee && cover?.hasCover) parts.push(cover.label || `Укрытие (AP ${cover.coverAP})`);
  return parts.join(" · ");
}

let _suppressiveChatHooked = false;

async function _resolvePinningTargetActor(btn) {
  const tokUuid = btn.dataset.targetTokenUuid || "";
  const actUuid = btn.dataset.targetActorUuid || "";
  let doc = null;
  try {
    if (tokUuid && typeof globalThis.fromUuid === "function") doc = await globalThis.fromUuid(tokUuid);
    if (!doc && actUuid && typeof globalThis.fromUuid === "function") doc = await globalThis.fromUuid(actUuid);
  } catch { /* ignore */ }
  const resolved = doc?.actor ?? doc ?? null;
  if (resolved) return resolved;
  if (tokUuid || actUuid) return null;
  return globalThis.canvas?.tokens?.controlled?.[0]?.actor ?? null;
}

/** Регистрирует обработчик кнопки `[data-act="wh-pinning-test"]` на карточках чата (идемпотентно). */
export function wireSuppressiveChatActions() {
  if (_suppressiveChatHooked) return false;
  if (typeof globalThis.Hooks?.on !== "function") return false;
  _suppressiveChatHooked = true;

  globalThis.Hooks.on("renderChatMessageHTML", (_message, html) => {
    const root = html?.[0] ?? html;
    if (!root?.querySelectorAll) return;
    root.querySelectorAll('[data-act="wh-pinning-test"]').forEach(btn => {
      if (btn.dataset.pinWired) return;
      btn.dataset.pinWired = "1";
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        if (btn.disabled) return;
        const targetActor = await _resolvePinningTargetActor(btn);
        if (!targetActor) {
          globalThis.ui?.notifications?.warn?.("Выберите токен цели для прохождения теста на Подавление.");
          return;
        }
        if (!targetActor.isOwner && !globalThis.game?.user?.isGM) {
          globalThis.ui?.notifications?.warn?.(`Нет прав на бросок за «${targetActor.name}».`);
          return;
        }
        btn.disabled = true;
        try {
          const pinMod = parseInt(btn.dataset.pinningMod ?? "-20", 10) || -20;
          const wpTotal = Number(targetActor.system?.characteristics?.wp?.total) || 0;
          if (isLobotomizedKataphron(targetActor)) {
            const immune = {
              speaker: globalThis.ChatMessage.getSpeaker?.({ actor: targetActor }) ?? { alias: targetActor.name },
              content: `<div class="wh-roll-result"><div class="roll-header">${esc(targetActor.name)}</div>
                <div class="roll-success">Полная лоботомия Катафрона · иммунитет к Подавлению.</div></div>`
            };
            await globalThis.ChatMessage.create(globalThis.game?.settings ? applyChatMode(immune, chatMode()) : immune);
            return;
          }
          const servoBonus = servitorWillBonus(targetActor);
          const threshold = wpTotal + pinMod + servoBonus;
          const roll = await new globalThis.Roll("1d100").evaluate();
          const res = evalTest(roll.total, threshold, testOpts(targetActor, "wp"));
          const pinnedNow = !res.success;
          if (pinnedNow) {
            await targetActor.update?.({ "system.conditions.pinned": true });
          }
          const outcomeHtml = res.success
            ? `<span class="roll-success">Выстоял! (${res.deg} ${_degWord(res.deg)}) — Подавление не наложено.</span>`
            : `<span class="roll-failure">Провал (${res.deg} ${_degWord(res.deg)}) — цель <b>Подавлена (Pinned)</b>!</span>`;
          const pinMsg = {
            speaker: globalThis.ChatMessage.getSpeaker?.({ actor: targetActor }) ?? { alias: targetActor.name },
            content: `<div class="wh-roll-result">
              <div class="roll-header">${rollIcon("shield", pinnedNow ? "#ff6b6b" : "#4dffa6")}Тест на Подавление — ${esc(targetActor.name)}</div>
              <div class="roll-threshold">WP ${wpTotal} ${pinMod >= 0 ? `+${pinMod}` : pinMod}${servoBonus ? " +20 (Профильный Боец)" : ""} → Порог: <b>${threshold}</b></div>
              <div class="roll-dice">Бросок 1d100: <b>${roll.total}</b></div>
              <div class="roll-outcome">${outcomeHtml}${testNotes(res)}</div>
            </div>`,
            rolls: [roll],
            sound: globalThis.CONFIG?.sounds?.dice
          };
          await globalThis.ChatMessage?.create?.(globalThis.game?.settings ? applyChatMode(pinMsg, chatMode()) : pinMsg);
        } finally {
          btn.disabled = false;
        }
      });
    });
  });
  return true;
}

// Авто-регистрация в Foundry-окружении (безопасна при запуске в Node).
wireSuppressiveChatActions();
