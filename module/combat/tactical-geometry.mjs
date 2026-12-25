import { nightSupport, wallArmor } from "../elite/night-support.mjs";
// module/combat/tactical-geometry.mjs
// Тактическая геометрия боя DoomBC: дистанции, полосы дальности, окружение/фланг,
// укрытия, шаблоны (Взрыв/Конус/Линия) и Подавляющий огонь (Suppressive Fire).
// Все чистые математические функции работают в Node без глобалов Foundry.

import { evaluateTokenCoverRegions } from "../regions/tactical-regions.mjs";
import {
  resolveSceneLevelElevation,
  extractTokenElevationMeters,
  compute3DDistanceMeters,
  resolveHighGroundMod,
  computeFallHeightBetweenLevels
} from "./elevation-3d.mjs";
import {
  EPS,
  unitToMetersFactor,
  _extractCenter,
  _tokenId,
  _tokenDisposition,
  _tokenRotation,
  _isTokenIncapacitated,
  _absAngleDiffDeg,
  _resolveGrid,
  collectTokensInTemplate,
  detectWeaponTemplateSpec,
  resolveCanvasTemplateTargets,
  computeSuppressiveHits,
  buildSuppressiveFirePlan,
  buildSuppressiveChatHtml,
  executeSuppressiveFire,
  wireSuppressiveChatActions
} from "./tactical-geometry-templates.mjs";

export {
  resolveSceneLevelElevation,
  extractTokenElevationMeters,
  compute3DDistanceMeters,
  resolveHighGroundMod,
  computeFallHeightBetweenLevels,
  unitToMetersFactor,
  collectTokensInTemplate,
  detectWeaponTemplateSpec,
  resolveCanvasTemplateTargets,
  computeSuppressiveHits,
  buildSuppressiveFirePlan,
  buildSuppressiveChatHtml,
  executeSuppressiveFire,
  wireSuppressiveChatActions
};

const SYS = "warhammer-dbc";

export const DOOMBC_RANGE_BANDS = Object.freeze({
  pointBlank: { band: "pointBlank", rzKey: "pb",  label: "В упор",        modifier: 30,  inRange: true },
  short:      { band: "short",      rzKey: "sh",  label: "Короткая",      modifier: 10,  inRange: true },
  standard:   { band: "standard",   rzKey: "cb",  label: "Боевая",        modifier: 0,   inRange: true },
  long:       { band: "long",       rzKey: "lg",  label: "Дальняя",       modifier: -10, inRange: true },
  extreme:    { band: "extreme",    rzKey: "ex",  label: "Экстремальная", modifier: -30, inRange: true },
  outOfRange: { band: "outOfRange", rzKey: "out", label: "Вне дальности", modifier: null, inRange: false }
});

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
 * Вычисляет 2D- и 3D-дистанцию между двумя токенами, перепад высоты (с поддержкой v14 Scene Levels)
 * и Преимущество высоты (+10). При равной высоте `distance3DMeters === distanceMeters`.
 */
export function computeTokenDistance(
  attackerToken,
  targetToken,
  { gridSize = 100, gridDistance = 2, units = "м", scene = null, highGroundThreshold = 2 } = {}
) {
  const distanceMeters = computeTokenDistanceMeters(attackerToken, targetToken, { gridSize, gridDistance, units });
  if (distanceMeters === null) return null;
  const attackerElevationMeters = extractTokenElevationMeters(attackerToken, { units, scene });
  const targetElevationMeters = extractTokenElevationMeters(targetToken, { units, scene });
  const d3 = compute3DDistanceMeters(distanceMeters, attackerElevationMeters, targetElevationMeters);
  const highGround = resolveHighGroundMod(attackerToken, targetToken, {
    thresholdMeters: highGroundThreshold,
    units,
    scene
  });
  return {
    distanceMeters,
    horizontalMeters: distanceMeters,
    elevationDeltaMeters: d3.elevationDiffMeters,
    verticalDeltaMeters: d3.verticalDeltaMeters,
    distance3DMeters: d3.distance3DMeters,
    attackerElevationMeters,
    targetElevationMeters,
    highGround
  };
}

/**
 * Собирает единый тактический контекст атаки (2D/3D дистанция, полоса дальности, высота, фланг, укрытие).
 */
export function buildTacticalContext({
  attackerToken = null,
  targetToken = null,
  weaponRangeMeters = 0,
  allTokens = [],
  walls = null,
  scene = null,
  grid = null,
  isMelee = false,
  isThrown = false,
  isSpray = false,
  pointBlankMeters = 2,
  gyroStabilized = false,
  highGroundThreshold = 2
} = {}) {
  const g = _resolveGrid(grid);
  const dist = computeTokenDistance(attackerToken, targetToken, { ...g, scene, highGroundThreshold });
  const effDist = dist ? dist.distance3DMeters : null;
  const rangeBand = effDist !== null
    ? resolveDoomBCRangeBand(effDist, weaponRangeMeters, { isMelee, isThrown, isSpray, pointBlankMeters, gyroStabilized })
    : null;
  const flank = evaluateTacticalFlankAndOutnumber(attackerToken, targetToken, allTokens, { isMelee, grid: g });
  const cover = !isMelee
    ? evaluateTokenCover(attackerToken, targetToken, { walls, targetToken, scene, isMelee })
    : { hasCover: false, coverAP: 0, label: "", source: "" };
  return {
    distanceMeters: dist?.distanceMeters ?? null,
    distance3DMeters: dist?.distance3DMeters ?? null,
    elevationDeltaMeters: dist?.elevationDeltaMeters ?? 0,
    verticalDeltaMeters: dist?.verticalDeltaMeters ?? 0,
    highGround: dist?.highGround ?? resolveHighGroundMod(null, null, { thresholdMeters: highGroundThreshold }),
    rangeBand,
    flank,
    cover
  };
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

/** Форматирует компактную строку тактической телеметрии для бейджа в диалоге атаки. */
export function formatTacticalTelemetryText({
  rangeBand = null,
  distMeters = null,
  dist3DMeters = null,
  elevationDeltaMeters = 0,
  highGround = null,
  flank = null,
  cover = null,
  isMelee = false
} = {}) {
  const parts = [];
  const has2D = distMeters !== null && distMeters !== undefined && Number.isFinite(Number(distMeters));
  const has3D = dist3DMeters !== null && dist3DMeters !== undefined && Number.isFinite(Number(dist3DMeters));
  const primaryDist = has3D ? Number(dist3DMeters) : (has2D ? Number(distMeters) : null);
  if (primaryDist !== null) {
    const show3D = has2D && has3D && Math.abs(Number(dist3DMeters) - Number(distMeters)) >= 0.05;
    const dStr = `${Math.round(primaryDist * 10) / 10} м${show3D ? " (3D)" : ""}`;
    if (rangeBand && rangeBand.label) {
      const modTxt = rangeBand.modifier === null
        ? "невозможен"
        : (rangeBand.modifier > 0 ? `+${rangeBand.modifier}` : rangeBand.modifier < 0 ? `${rangeBand.modifier}` : "±0");
      parts.push(`Дистанция: ${dStr} → ${rangeBand.label} (${modTxt})`);
    } else {
      parts.push(`Дистанция: ${dStr}`);
    }
  }
  if (highGround?.active) {
    const dElev = Number.isFinite(Number(highGround.deltaMeters)) ? Number(highGround.deltaMeters) : Number(elevationDeltaMeters) || 0;
    parts.push(`Высота +${Math.round(dElev * 10) / 10} м (+10)`);
  }
  if (flank?.outnumberLabel) parts.push(flank.outnumberLabel);
  if (flank?.flankLabel) parts.push(flank.flankLabel);
  if (!isMelee && flank?.shootingIntoMelee) parts.push("В рукопашной (−20)");
  if (!isMelee && cover?.hasCover) parts.push(cover.label || `Укрытие (AP ${cover.coverAP})`);
  return parts.join(" · ");
}

// Авто-регистрация в Foundry-окружении (безопасна при запуске в Node).
wireSuppressiveChatActions();
