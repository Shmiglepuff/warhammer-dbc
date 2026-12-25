// module/combat/elevation-3d.mjs
// 3D-высота, Преимущество высоты (+10), высота падения и поддержка Foundry v14 Scene Levels.
// Слой L3 (module/combat/*): чистая математика, 100% тестируется в Node без глобалов Foundry.

import { unitToMetersFactor } from "./tactical-geometry-templates.mjs";

const EPS = 1e-6;

function _cleanZero(n) {
  return Math.abs(n) < EPS ? 0 : n;
}

function _round1(n) {
  return _cleanZero(Math.round(n * 10) / 10);
}

function _round2(n) {
  return _cleanZero(Math.round(n * 100) / 100);
}

function _resolveUnits(units, scene) {
  if (units !== undefined && units !== null && String(units).trim() !== "") return String(units).trim();
  const sUnits = scene?.grid?.units
    ?? globalThis.canvas?.scene?.grid?.units
    ?? globalThis.canvas?.dimensions?.units;
  return String(sUnits || "м").trim() || "м";
}

function _extractLevelBounds(lvl) {
  if (!lvl || typeof lvl !== "object") return null;
  const elev = lvl.elevation;
  if (!elev || typeof elev !== "object") return null;

  const rawBottom = elev.bottom;
  const rawTop = elev.top;
  const rawBase = elev.base;
  const bottom = (rawBottom !== undefined && rawBottom !== null && Number.isFinite(Number(rawBottom)))
    ? Number(rawBottom)
    : null;
  const top = (rawTop !== undefined && rawTop !== null && Number.isFinite(Number(rawTop)))
    ? Number(rawTop)
    : null;
  const base = (rawBase !== undefined && rawBase !== null && Number.isFinite(Number(rawBase)))
    ? Number(rawBase)
    : (bottom !== null ? bottom : (top !== null ? Math.min(top, 0) : null));

  if (base === null && bottom === null) return null;
  return { level: lvl, bottom, top, base: base ?? bottom };
}

/**
 * Находит уровень Foundry v14 (`scene.levels`) по ID или имени и возвращает его границы высоты.
 */
export function resolveSceneLevelElevation(levelId, scene = null) {
  if (!levelId) return null;
  if (typeof levelId === "object") {
    const direct = _extractLevelBounds(levelId);
    if (direct) return direct;
    const objKey = levelId.id ?? levelId._id ?? levelId.name ?? "";
    if (!objKey) return null;
    levelId = objKey;
  }
  const sc = scene ?? globalThis.canvas?.scene ?? null;
  const levels = sc?.levels;
  if (!levels) return null;

  const key = String(levelId);
  let found = null;
  if (typeof levels.get === "function") {
    found = levels.get(key) || null;
  }
  if (!found) {
    const arr = Array.isArray(levels) ? levels : (typeof levels[Symbol.iterator] === "function" ? [...levels] : []);
    found = arr.find(l => l && (String(l.id ?? l._id ?? "") === key || String(l.name ?? "") === key)) || null;
  }
  return _extractLevelBounds(found);
}

/**
 * Извлекает абсолютную высоту токена в метрах.
 * Учитывает `token.document.elevation ?? token.elevation` и уровни сцены Foundry v14 (`token.document.level` → `scene.levels`).
 */
export function extractTokenElevationMeters(token, { units = null, scene = null } = {}) {
  if (!token || typeof token !== "object") return 0;
  const doc = token.document ?? token;
  const sc = scene ?? doc?.parent ?? token.scene ?? globalThis.canvas?.scene ?? null;
  const effUnits = _resolveUnits(units, sc);
  const factor = unitToMetersFactor(effUnits);

  const rawElev = doc?.elevation !== undefined ? doc.elevation : token.elevation;
  const hasExplicitElev = rawElev !== undefined && rawElev !== null && rawElev !== "" && Number.isFinite(Number(rawElev));
  let sceneElev = hasExplicitElev ? Number(rawElev) : 0;

  const levelId = doc?.level ?? token.level ?? null;
  if (levelId && (sc?.levels || typeof levelId === "object")) {
    const lvlInfo = resolveSceneLevelElevation(levelId, sc);
    if (lvlInfo && Number.isFinite(lvlInfo.base)) {
      const hasFiniteTop = lvlInfo.top !== null && Number.isFinite(lvlInfo.top);
      if (!hasExplicitElev) {
        sceneElev = lvlInfo.base;
      } else if (sceneElev < lvlInfo.base) {
        sceneElev = lvlInfo.base;
      } else if (hasFiniteTop && lvlInfo.base < 0 && sceneElev === 0 && lvlInfo.top <= 0) {
        sceneElev = lvlInfo.base;
      }
    }
  }

  return _round2(sceneElev * factor);
}

/**
 * Вычисляет истинную 3D-дистанцию в метрах по горизонтальной дистанции и высотам двух точек.
 * Когда высоты равны, `distance3DMeters` строго совпадает с `horizontalMeters` (без дрейфа 2D-тестов).
 */
export function compute3DDistanceMeters(horizontalMeters, elevAMeters = 0, elevBMeters = 0) {
  const h = Number(horizontalMeters);
  if (!Number.isFinite(h) || h < 0) return null;
  const eA = Number.isFinite(Number(elevAMeters)) ? Number(elevAMeters) : 0;
  const eB = Number.isFinite(Number(elevBMeters)) ? Number(elevBMeters) : 0;
  const rawDiff = eA - eB;
  const rawAbs = Math.abs(rawDiff);

  const elevationDiffMeters = _round1(rawDiff);
  const verticalDeltaMeters = _round1(rawAbs);
  const distance3DMeters = rawAbs < EPS ? _cleanZero(h) : _round1(Math.hypot(h, rawAbs));

  return {
    horizontalMeters: _cleanZero(h),
    verticalDeltaMeters,
    distance3DMeters,
    elevationDiffMeters
  };
}

/**
 * Определяет Преимущество высоты (+10 к атаке, когда атакующий выше цели минимум на `thresholdMeters` м).
 */
export function resolveHighGroundMod(attackerToken, targetToken, { thresholdMeters = 2, units = null, scene = null } = {}) {
  const thr = (Number.isFinite(Number(thresholdMeters)) && Number(thresholdMeters) > 0)
    ? Number(thresholdMeters)
    : 2;
  const label = "Преимущество высоты (+10)";

  if (!attackerToken || !targetToken) {
    return {
      active: false,
      mod: 0,
      deltaMeters: 0,
      attackerElevationMeters: 0,
      targetElevationMeters: 0,
      thresholdMeters: thr,
      label,
      note: "Недостаточно данных для расчёта высоты"
    };
  }

  const atkElev = extractTokenElevationMeters(attackerToken, { units, scene });
  const tgtElev = extractTokenElevationMeters(targetToken, { units, scene });
  const deltaMeters = _round1(atkElev - tgtElev);
  const active = deltaMeters >= thr - EPS;
  const mod = active ? 10 : 0;

  let note = `Перепад высоты ${deltaMeters} м (порог ${thr} м)`;
  if (active) {
    note = `Атакующий выше цели на ${deltaMeters} м (≥ ${thr} м) → +10 к атаке`;
  } else if (deltaMeters <= -thr + EPS) {
    note = `Цель выше атакующего на ${_round1(Math.abs(deltaMeters))} м`;
  }

  return {
    active,
    mod,
    deltaMeters,
    attackerElevationMeters: atkElev,
    targetElevationMeters: tgtElev,
    thresholdMeters: thr,
    label,
    note
  };
}

/**
 * Вычисляет точную высоту падения (в метрах) от исходного токена до целевого токена,
 * уровня сцены Foundry v14 (`Level` или `levelId`) или заданной отметки высоты.
 * Результат (`fallHeightMeters`) напрямую передаётся в `calculateFallDamage({ heightM })`.
 */
export function computeFallHeightBetweenLevels(fromToken, toTargetOrElevation = 0, { units = null, scene = null } = {}) {
  const doc = fromToken?.document ?? fromToken;
  const sc = scene ?? doc?.parent ?? fromToken?.scene ?? globalThis.canvas?.scene ?? null;
  const effUnits = _resolveUnits(units, sc);
  const factor = unitToMetersFactor(effUnits);

  const fromElevationMeters = (typeof fromToken === "number" && Number.isFinite(fromToken))
    ? _round2(fromToken * factor)
    : extractTokenElevationMeters(fromToken, { units: effUnits, scene: sc });

  let toElevationMeters = 0;
  if (typeof toTargetOrElevation === "number" && Number.isFinite(toTargetOrElevation)) {
    toElevationMeters = _round2(toTargetOrElevation * factor);
  } else if (typeof toTargetOrElevation === "string") {
    const trimmed = toTargetOrElevation.trim();
    const lvlInfo = resolveSceneLevelElevation(trimmed, sc);
    if (lvlInfo && Number.isFinite(lvlInfo.base)) {
      toElevationMeters = _round2(lvlInfo.base * factor);
    } else if (trimmed !== "" && Number.isFinite(Number(trimmed))) {
      toElevationMeters = _round2(Number(trimmed) * factor);
    }
  } else if (toTargetOrElevation && typeof toTargetOrElevation === "object") {
    if (Number.isFinite(Number(toTargetOrElevation.elevationMeters))) {
      toElevationMeters = _round2(Number(toTargetOrElevation.elevationMeters));
    } else if (toTargetOrElevation.elevation && typeof toTargetOrElevation.elevation === "object") {
      const bounds = _extractLevelBounds(toTargetOrElevation);
      if (bounds && Number.isFinite(bounds.base)) {
        toElevationMeters = _round2(bounds.base * factor);
      }
    } else if (toTargetOrElevation.levelId) {
      const lvlInfo = resolveSceneLevelElevation(toTargetOrElevation.levelId, sc);
      if (lvlInfo && Number.isFinite(lvlInfo.base)) {
        toElevationMeters = _round2(lvlInfo.base * factor);
      }
    } else {
      toElevationMeters = extractTokenElevationMeters(toTargetOrElevation, { units: effUnits, scene: sc });
    }
  }

  const rawDrop = fromElevationMeters - toElevationMeters;
  const fallHeightMeters = rawDrop > EPS ? _round2(rawDrop) : 0;

  return {
    fromElevationMeters,
    toElevationMeters,
    fallHeightMeters,
    isFall: fallHeightMeters > 0
  };
}
