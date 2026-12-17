// module/apps/sector/webgl/scene-packing.mjs
// Генератор звёздного поля и упаковка юниформов зон (OBB + SDF) и источников света гололита.

import { atlasSize } from "../atlas-geometry.mjs";
import { hashStr } from "../geometry.mjs";
import { hexToRgb01 } from "../holo-visual.mjs";
import { ZONE_SDF_SIZE, buildZoneSdfLayer, buildCircleSdfLayer } from "../zone-sdf.mjs";
import { MAX_ZONES, MAX_LIGHTS } from "./shaders.mjs";
import { resolveStarAppearance } from "../../../constants/star-appearance.mjs";

export function makeRng(seed) {
  let s = (Math.abs(Math.round(seed)) >>> 0) || 1337;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Собирает детерминированный буфер звёзд и космической пыли для конкретного сектора (7 float на звезду: pos, attr, zoneAtten). */
export function buildStarFieldData(cw, ch, seed, starDensity, spiralGain) {
  const rng = makeRng(seed);
  const diskScale = Math.max(cw, ch) * 0.68;
  const areaBoost = Math.max(1.0, Math.min(2.2, Math.sqrt((cw * ch) / (2000 * 1200))));
  const nDisk = Math.round(6500 * starDensity * areaBoost);
  const nClusters = Math.round(280 * Math.min(1.4, Math.max(0.5, starDensity)) * areaBoost);
  const nBg = Math.round(1200 * Math.min(1.4, Math.max(0.5, starDensity)) * areaBoost);
  const nDust = Math.round(240 * Math.min(1.3, Math.max(0.4, starDensity)) * areaBoost);
  const total = nDisk + nClusters + nBg + nDust;
  const data = new Float32Array(total * 7);
  const seedAng = ((seed * 0.00137) % 1) * Math.PI * 2;
  let off = 0;

  // 1. Звёзды галактического диска
  for (let i = 0; i < nDisk; i++) {
    let wx, wy, wz;
    const mode = rng();
    if (mode < 0.62 * Math.min(1.1, Math.max(0.2, spiralGain))) {
      const arm = Math.floor(rng() * 2);
      const rNorm = Math.pow(rng(), 0.76) * 1.85;
      const twist = Math.log(rNorm + 0.22) * (2.55 * Math.max(0.15, spiralGain));
      const spread = (rng() + rng() - 1.0) * (0.48 + rNorm * 0.22);
      const ang = arm * Math.PI - twist - seedAng + spread;
      const r = rNorm * diskScale;
      wx = Math.cos(ang) * r + diskScale * 0.08;
      wz = Math.sin(ang) * r - diskScale * 0.06;
      wy = (rng() + rng() - 1.0) * (24 + rNorm * 22);
    } else if (mode < 0.78) {
      const ang = rng() * Math.PI * 2;
      const r = Math.pow(rng(), 1.65) * diskScale * 0.72;
      wx = Math.cos(ang) * r + diskScale * 0.08;
      wz = Math.sin(ang) * r - diskScale * 0.06;
      wy = (rng() + rng() - 1.0) * 32;
    } else {
      wx = (rng() - 0.5) * cw * 2.9;
      wz = (rng() - 0.5) * ch * 2.9;
      wy = (rng() + rng() - 1.0) * 58;
    }
    const sz = 0.42 + Math.pow(rng(), 2.4) * 1.55;
    const temp = rng();
    const s = rng();
    data[off++] = wx; data[off++] = wy; data[off++] = wz;
    data[off++] = sz; data[off++] = temp; data[off++] = s;
    data[off++] = 1.0;
  }

  // 1b. OB-скопления ярких звёзд вдоль рукавов
  const clusterCnt = 18;
  const perCluster = Math.max(10, Math.floor(nClusters / clusterCnt));
  let cWritten = 0;
  for (let c = 0; c < clusterCnt && cWritten < nClusters; c++) {
    const arm = c % 2;
    const rNorm = 0.28 + rng() * 1.12;
    const twist = Math.log(rNorm + 0.22) * (2.55 * Math.max(0.15, spiralGain));
    const ang = arm * Math.PI - twist - seedAng + (rng() - 0.5) * 0.35;
    const cx = Math.cos(ang) * rNorm * diskScale + diskScale * 0.08;
    const cz = Math.sin(ang) * rNorm * diskScale - diskScale * 0.06;
    const cy = (rng() - 0.5) * 18;
    const rad = 18 + rng() * 34;
    const cTemp = rng() < 0.65 ? (0.04 + rng() * 0.24) : (0.55 + rng() * 0.35);
    for (let j = 0; j < perCluster && cWritten < nClusters; j++, cWritten++) {
      const a2 = rng() * Math.PI * 2;
      const d2 = Math.pow(rng(), 1.8) * rad;
      data[off++] = cx + Math.cos(a2) * d2;
      data[off++] = cy + (rng() - 0.5) * 12;
      data[off++] = cz + Math.sin(a2) * d2;
      data[off++] = 0.55 + Math.pow(rng(), 2.0) * 1.65;
      data[off++] = Math.max(0, Math.min(1, cTemp + (rng() - 0.5) * 0.14));
      data[off++] = 0.45 + rng() * 0.55;
      data[off++] = 1.0;
    }
  }
  while (cWritten < nClusters) {
    data[off++] = 0; data[off++] = 0; data[off++] = 0;
    data[off++] = 0.5; data[off++] = 0.3; data[off++] = 0.2;
    data[off++] = 1.0;
    cWritten++;
  }

  // 2. Трёхслойные дальние фоновые звёзды параллакса
  const layers = [-240, -520, 185];
  for (let i = 0; i < nBg; i++) {
    const ly = layers[i % 3];
    const span = ly < -300 ? 4.2 : 3.2;
    data[off++] = (rng() - 0.5) * cw * span;
    data[off++] = ly + (rng() - 0.5) * 90;
    data[off++] = (rng() - 0.5) * ch * span;
    data[off++] = 0.45 + Math.pow(rng(), 2.8) * 1.15;
    data[off++] = rng() * 0.78;
    data[off++] = rng() * 0.85;
    data[off++] = 1.0;
  }

  // 3. Частицы космической пыли
  for (let i = 0; i < nDust; i++) {
    const arm = Math.floor(rng() * 2);
    const rNorm = Math.pow(rng(), 0.72) * 1.65;
    const twist = Math.log(rNorm + 0.22) * (2.55 * Math.max(0.15, spiralGain));
    const spread = (rng() + rng() - 1.0) * 0.62;
    const ang = arm * Math.PI - twist - seedAng + spread;
    const r = rNorm * diskScale;
    data[off++] = Math.cos(ang) * r + diskScale * 0.08;
    data[off++] = (rng() - 0.5) * 44;
    data[off++] = Math.sin(ang) * r - diskScale * 0.06;
    data[off++] = -(8.0 + rng() * 16.0);
    data[off++] = 0.22 + rng() * 0.58;
    data[off++] = rng();
    data[off++] = 1.0;
  }

  return { data, count: total, diskCount: nDisk };
}

/** Предварительно запекает ослабление звёзд от варп-штормов и пустотных зон (заменяет цикл текстур в STAR_VS). */
export function bakeStarZoneAtten(starData, starCount, zoneCount, zonePosRad, zoneMeta, zoneSdfBuf, sdfSize = ZONE_SDF_SIZE) {
  if (!starData || !starCount) return;
  const active = [];
  for (let z = 0; z < zoneCount; z++) {
    const kind = Math.round(zoneMeta[z * 4]);
    if (kind !== 2 && kind !== 1) continue;
    const rot = zoneMeta[z * 4 + 1];
    active.push({
      z,
      kind,
      cx: zonePosRad[z * 4],
      cz: zonePosRad[z * 4 + 1],
      invRx: 1.0 / Math.max(zonePosRad[z * 4 + 2], 20.0),
      invRy: 1.0 / Math.max(zonePosRad[z * 4 + 3], 20.0),
      ca: Math.cos(rot),
      sa: Math.sin(rot)
    });
  }
  const stride = sdfSize * sdfSize;
  const maxIdx = sdfSize - 1;
  for (let i = 0; i < starCount; i++) {
    const base = i * 7;
    if (!active.length || !zoneSdfBuf) {
      starData[base + 6] = 1.0;
      continue;
    }
    const wx = starData[base];
    const wz = starData[base + 2];
    let atten = 1.0;
    for (let k = 0; k < active.length; k++) {
      const a = active[k];
      const dpX = wx - a.cx;
      const dpZ = wz - a.cz;
      const qx = (dpX * a.ca + dpZ * a.sa) * a.invRx;
      const qy = (-dpX * a.sa + dpZ * a.ca) * a.invRy;
      if (Math.abs(qx) >= 1.0 || Math.abs(qy) >= 1.0) continue;
      const fx = Math.max(0, Math.min(maxIdx, (qx * 0.5 + 0.5) * maxIdx));
      const fy = Math.max(0, Math.min(maxIdx, (qy * 0.5 + 0.5) * maxIdx));
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const x1 = Math.min(maxIdx, x0 + 1), y1 = Math.min(maxIdx, y0 + 1);
      const tx = fx - x0, ty = fy - y0;
      const layer = a.z * stride;
      const r0 = zoneSdfBuf[layer + y0 * sdfSize + x0] * (1 - tx) + zoneSdfBuf[layer + y0 * sdfSize + x1] * tx;
      const r1 = zoneSdfBuf[layer + y1 * sdfSize + x0] * (1 - tx) + zoneSdfBuf[layer + y1 * sdfSize + x1] * tx;
      const texVal = (r0 * (1 - ty) + r1 * ty) / 255.0;
      const sdf = (0.5 - texVal) * 2.0;
      if (sdf < 0.35) {
        const t = Math.max(0, Math.min(1, (sdf + 0.32) / 0.60));
        const m = 1.0 - t * t * (3.0 - 2.0 * t);
        atten *= (a.kind === 2) ? (1.0 - m * 0.94) : (1.0 - m * 0.34);
      }
    }
    starData[base + 6] = atten;
  }
}

/** Упаковывает зоны (OBB + 2D SDF слои), встроенную тьму Чёрных Дыр и источники света систем. */
export function packSceneUniforms(host, A, systems, starColors, isGM, zoneKindId) {
  const { w: cw, h: ch } = atlasSize(A);
  const zones = (A?.zones || []).filter(z => (isGM || !z.gmOnly) && Array.isArray(z.poly) && z.poly.length >= 3);
  const pri = z => z.kind === "void" ? 4 : (z.kind === "warpstorm" || z.kind === "chaos") ? 3 : z.kind === "nebula" ? 2 : 1;
  const sortedZones = zones.slice().sort((a, b) => pri(b) - pri(a)).slice(0, MAX_ZONES);
  const placed = (systems || []).filter(s => s.pos && !s.lost);
  const visWorlds = (A?.worlds || []).filter(w => (isGM || !w.gmOnly) && Number.isFinite(w.x) && Number.isFinite(w.y) && !w.lost)
    .map(w => ({ pos: [w.x, w.y], key: !!w.key, capital: !!w.capital, prot: false, starClass: w.starClass || "yellowDwarf", role: w.role || "" }));
  const combined = [...placed, ...visWorlds];
  const blackHoles = combined.filter(bh => bh.starClass === "blackHole" || bh.starClass === "redHole").slice(0, Math.max(0, MAX_ZONES - sortedZones.length));

  let sdfKey = `${cw}x${ch}`;
  for (let i = 0; i < sortedZones.length; i++) {
    const poly = sortedZones[i].poly;
    sdfKey += `|z${i}:${sortedZones[i].kind || ""}:`;
    for (let k = 0; k < poly.length; k++) sdfKey += `${Math.round(poly[k][0])},${Math.round(poly[k][1])};`;
  }
  for (let i = 0; i < blackHoles.length; i++) {
    sdfKey += `|b${i}:${Math.round(blackHoles[i].pos[0])},${Math.round(blackHoles[i].pos[1])}:${blackHoles[i].starSize || 0}:${blackHoles[i].starColor || ""}`;
  }

  const rebuildSdf = sdfKey !== host._zoneSdfKey;
  const layerStride = ZONE_SDF_SIZE * ZONE_SDF_SIZE;
  if (rebuildSdf) {
    host._zoneSdfKey = sdfKey;
    host._zoneObbCache = [];
    host._zoneSdfBuf.fill(0);
  }

  host._zoneCount = sortedZones.length;
  host._zoneIds = [];
  for (let i = 0; i < sortedZones.length; i++) {
    const z = sortedZones[i];
    const obb = rebuildSdf
      ? (host._zoneObbCache[i] = buildZoneSdfLayer(z.poly, cw, ch, host._zoneSdfBuf, i * layerStride, ZONE_SDF_SIZE))
      : host._zoneObbCache[i];
    const kindId = zoneKindId[z.kind] || 5;
    const h = hashStr(z.id || z.name || String(i));
    const col = hexToRgb01(z.color || (kindId === 1 ? "#8b2f88" : kindId === 3 ? "#3e7aa8" : kindId === 4 ? "#5a9a3c" : kindId === 6 ? "#d4a84f" : "#b86428"));
    const zDens = Number.isFinite(Number(z.density)) ? Math.max(0.15, Math.min(2.2, Number(z.density))) : 1.0;
    host._zoneIds[i]            = z.id || "";
    host._zonePosRad[i * 4]     = obb.cx;
    host._zonePosRad[i * 4 + 1] = obb.cz;
    host._zonePosRad[i * 4 + 2] = obb.rx;
    host._zonePosRad[i * 4 + 3] = obb.ry;
    host._zoneMeta[i * 4]       = kindId;
    host._zoneMeta[i * 4 + 1]   = obb.rot;
    host._zoneMeta[i * 4 + 2]   = zDens;
    host._zoneMeta[i * 4 + 3]   = (h % 997) / 997;
    host._zoneCol[i * 3]        = col[0];
    host._zoneCol[i * 3 + 1]    = col[1];
    host._zoneCol[i * 3 + 2]    = col[2];
  }

  for (let bIdx = 0; bIdx < blackHoles.length; bIdx++) {
    const bh = blackHoles[bIdx];
    const idx = host._zoneCount++;
    const h = hashStr(bh.id || bh.name || "bh");
    const bhCx = bh.pos[0] - cw * 0.5;
    const bhCz = bh.pos[1] - ch * 0.5;
    const bhScale = Number(bh.starSectorScale) > 0
      ? Number(bh.starSectorScale)
      : (Number(bh.starSize) > 0 ? resolveStarAppearance(bh).sectorScale : 1.0);
    const baseBhRx = Math.min(520, Math.max(185, cw * 0.115));
    const baseBhRy = Math.min(410, Math.max(150, ch * 0.125));
    const bhRx = Math.min(680, Math.max(130, baseBhRx * bhScale));
    const bhRy = Math.min(540, Math.max(105, baseBhRy * bhScale));
    const obb = rebuildSdf
      ? (host._zoneObbCache[idx] = buildCircleSdfLayer(bhCx, bhCz, bhRx, bhRy, -0.14, host._zoneSdfBuf, idx * layerStride, ZONE_SDF_SIZE))
      : host._zoneObbCache[idx];
    const isRedHole = bh.starClass === "redHole";
    const redCol = isRedHole && bh.starColor ? hexToRgb01(bh.starColor) : [0.85, 0.10, 0.18];
    host._zoneIds[idx]            = "";
    host._zonePosRad[idx * 4]     = obb.cx;
    host._zonePosRad[idx * 4 + 1] = obb.cz;
    host._zonePosRad[idx * 4 + 2] = obb.rx;
    host._zonePosRad[idx * 4 + 3] = obb.ry;
    host._zoneMeta[idx * 4]       = isRedHole ? 1 : 2;
    host._zoneMeta[idx * 4 + 1]   = obb.rot;
    host._zoneMeta[idx * 4 + 2]   = isRedHole ? 0.95 : -1.0;
    host._zoneMeta[idx * 4 + 3]   = (h % 997) / 997;
    host._zoneCol[idx * 3]        = isRedHole ? redCol[0] : 0.02;
    host._zoneCol[idx * 3 + 1]    = isRedHole ? redCol[1] : 0.03;
    host._zoneCol[idx * 3 + 2]    = isRedHole ? redCol[2] : 0.05;
  }
  if (rebuildSdf) host._zoneSdfDirty = true;

  const luminous = combined.filter(s => s.starClass !== "blackHole");
  const ranked = luminous.slice().sort((a, b) => ((b.capital ? 20 : 0) + (b.key ? 10 : 0) + (b.prot ? 3 : 0)) - ((a.capital ? 20 : 0) + (a.key ? 10 : 0) + (a.prot ? 3 : 0))).slice(0, MAX_LIGHTS);
  host._lightCount = ranked.length;
  const beacon = ranked.find(s => s.role === "beacon") || ranked.find(s => s.capital) || ranked[0] || null;
  if (beacon) {
    host._beaconPos[0] = beacon.pos[0] - cw * 0.5;
    host._beaconPos[1] = beacon.pos[1] - ch * 0.5;
    host._beaconPos[2] = (beacon.role === "beacon" || beacon.capital) ? 1.15 : 0.78;
  } else {
    host._beaconPos[2] = 0;
  }
  const lightScale = Math.max(1.0, Math.min(3.5, Math.sqrt(Math.max(cw, ch) / 2000)));
  for (let i = 0; i < ranked.length; i++) {
    const s = ranked[i];
    const wx = s.pos[0] - cw * 0.5;
    const wz = s.pos[1] - ch * 0.5;
    const isKey = !!(s.key || s.capital);
    const szMul = Number(s.starSectorScale) > 0
      ? Number(s.starSectorScale)
      : (Number(s.starSize) > 0 ? resolveStarAppearance(s).sectorScale : 1.0);
    const col = hexToRgb01(s.starColor || starColors?.[s.starClass] || "#e9c46a");
    host._lightPos[i * 4]     = wx;
    host._lightPos[i * 4 + 1] = wz;
    host._lightPos[i * 4 + 2] = (isKey ? 130 : 88) * lightScale * (0.65 + 0.35 * szMul);
    host._lightPos[i * 4 + 3] = (isKey ? 0.95 : 0.48) * (0.75 + 0.25 * szMul);
    host._lightCol[i * 3]     = col[0];
    host._lightCol[i * 3 + 1] = col[1];
    host._lightCol[i * 3 + 2] = col[2];
  }
}
