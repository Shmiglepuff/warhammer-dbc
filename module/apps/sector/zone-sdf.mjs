// module/apps/sector/zone-sdf.mjs
// Точная ориентированная оболочка (PCA OBB) и 2D Signed Distance Field (SDF) по сглаженному полигону зоны,
// чтобы узкие, диагональные, изогнутые и каноничные варп-штормы, туманности и пустоты точно держали свои границы в WebGL2.

export const ZONE_SDF_SIZE = 64;

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

/** Замкнутый сплайн Catmull-Rom (1-в-1 совпадает с пунктирным контуром в map-overlay2d.mjs). */
export function sampleClosedCatmullRom(poly, stepsPerSeg = 5) {
  const n = poly?.length || 0;
  if (n < 3) return [];
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = poly[(i - 1 + n) % n];
    const p1 = poly[i];
    const p2 = poly[(i + 1) % n];
    const p3 = poly[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg, mt = 1 - t;
      const x = mt * mt * mt * p1[0] + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * p2[0];
      const y = mt * mt * mt * p1[1] + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * p2[1];
      out.push([x, y]);
    }
  }
  return out;
}

/**
 * Вычисляет плотную ориентированную рамку (PCA OBB) и растровое поле знакового расстояния (R8 SDF)
 * для произвольного полигона зоны (узкого диагонального шрама, дуги, вытянутой туманности и т.д.).
 * Кодировка texel [0..255]: 128 = граница полигона (sd=0), >128 = внутри, <128 = снаружи.
 */
export function buildZoneSdfLayer(poly, cw, ch, outBuf, layerOffset = 0, gridSize = ZONE_SDF_SIZE) {
  const steps = poly.length > 18 ? 2 : (poly.length > 10 ? 3 : 5);
  const smooth = sampleClosedCatmullRom(poly, steps);
  const m = smooth.length;
  if (m < 3) {
    return buildCircleSdfLayer(0, 0, 80, 80, 0, outBuf, layerOffset, gridSize);
  }

  const hw = cw * 0.5, hh = ch * 0.5;
  const wx = new Float32Array(m);
  const wz = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    wx[i] = smooth[i][0] - hw;
    wz[i] = smooth[i][1] - hh;
  }

  // Взвешенный по длине рёбер центр и главная ось (PCA) — устойчиво даже при неравномерных точках
  let sumW = 0, mx = 0, mz = 0;
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m;
    const len = Math.hypot(wx[j] - wx[i], wz[j] - wz[i]) + 1e-3;
    mx += (wx[i] + wx[j]) * 0.5 * len;
    mz += (wz[i] + wz[j]) * 0.5 * len;
    sumW += len;
  }
  mx /= Math.max(1e-4, sumW);
  mz /= Math.max(1e-4, sumW);

  let cxx = 0, czz = 0, cxz = 0;
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m;
    const len = Math.hypot(wx[j] - wx[i], wz[j] - wz[i]) + 1e-3;
    const dx = (wx[i] + wx[j]) * 0.5 - mx;
    const dz = (wz[i] + wz[j]) * 0.5 - mz;
    cxx += dx * dx * len;
    czz += dz * dz * len;
    cxz += dx * dz * len;
  }
  const rot = 0.5 * Math.atan2(2 * cxz, cxx - czz);
  const ca = Math.cos(rot), sa = Math.sin(rot);

  // Проекция вершин в локальный базис OBB: lx = dp·u, ly = dp·v
  const lxArr = new Float32Array(m);
  const lyArr = new Float32Array(m);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < m; i++) {
    const dx = wx[i] - mx, dz = wz[i] - mz;
    const lx = dx * ca + dz * sa;
    const ly = -dx * sa + dz * ca;
    lxArr[i] = lx;
    lyArr[i] = ly;
    if (lx < minX) minX = lx;
    if (lx > maxX) maxX = lx;
    if (ly < minY) minY = ly;
    if (ly > maxY) maxY = ly;
  }

  const midX = (minX + maxX) * 0.5;
  const midY = (minY + maxY) * 0.5;
  const cx = mx + midX * ca - midY * sa;
  const cz = mz + midX * sa + midY * ca;

  for (let i = 0; i < m; i++) {
    lxArr[i] -= midX;
    lyArr[i] -= midY;
  }

  const rawRx = Math.max(10, (maxX - minX) * 0.5);
  const rawRy = Math.max(10, (maxY - minY) * 0.5);
  const minor = Math.min(rawRx, rawRy);
  const edgeSpan = Math.max(14, Math.min(92, minor * 0.82));
  const pad = Math.max(12, edgeSpan * 0.72);
  const rx = rawRx + pad;
  const ry = rawRy + pad;

  // Предвычисляем отрезки контура в плоских массивах для быстрого точного SDF
  const segAx = lxArr;
  const segAy = lyArr;
  const segBx = new Float32Array(m);
  const segBy = new Float32Array(m);
  const segDx = new Float32Array(m);
  const segDy = new Float32Array(m);
  const segInvL2 = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m;
    const dx = lxArr[j] - lxArr[i];
    const dy = lyArr[j] - lyArr[i];
    const l2 = dx * dx + dy * dy;
    segBx[i] = lxArr[j];
    segBy[i] = lyArr[j];
    segDx[i] = dx;
    segDy[i] = dy;
    segInvL2[i] = l2 > 1e-6 ? 1 / l2 : 0;
  }

  const invEdge = 1 / edgeSpan;
  const invGrid = 1 / gridSize;
  let ptr = layerOffset;
  for (let iy = 0; iy < gridSize; iy++) {
    const py = ((iy + 0.5) * invGrid * 2 - 1) * ry;
    for (let ix = 0; ix < gridSize; ix++) {
      const px = ((ix + 0.5) * invGrid * 2 - 1) * rx;
      let minD2 = Infinity;
      let inside = false;
      for (let k = 0; k < m; k++) {
        const ax = segAx[k], ay = segAy[k];
        const dx = segDx[k], dy = segDy[k];
        const t = clamp(((px - ax) * dx + (py - ay) * dy) * segInvL2[k], 0, 1);
        const ex = px - (ax + t * dx);
        const ey = py - (ay + t * dy);
        const d2 = ex * ex + ey * ey;
        if (d2 < minD2) minD2 = d2;

        const by = segBy[k];
        if ((ay > py) !== (by > py)) {
          const xCross = ax + ((py - ay) * dx) / (by - ay);
          if (px < xCross) inside = !inside;
        }
      }
      const sdNorm = (inside ? -1 : 1) * Math.sqrt(minD2) * invEdge;
      outBuf[ptr++] = Math.round(clamp(0.5 - sdNorm * 0.5, 0, 1) * 255);
    }
  }

  return { cx, cz, rx, ry, rot };
}

/** Записывает гладкое круговое SDF-поле (используется для встроенной тьмы Чёрных Дыр без полигона). */
export function buildCircleSdfLayer(cx, cz, rawRx, rawRy, rot, outBuf, layerOffset = 0, gridSize = ZONE_SDF_SIZE) {
  const rx = Math.max(24, rawRx);
  const ry = Math.max(24, rawRy);
  const invGrid = 1 / gridSize;
  let ptr = layerOffset;
  for (let iy = 0; iy < gridSize; iy++) {
    const qy = (iy + 0.5) * invGrid * 2 - 1;
    for (let ix = 0; ix < gridSize; ix++) {
      const qx = (ix + 0.5) * invGrid * 2 - 1;
      // Внутри r < 0.72: sd < 0, на границе r = 0.72: sd = 0, на краю r = 1.0: sd > +0.65
      const sdNorm = (Math.hypot(qx, qy) - 0.70) * 2.4;
      outBuf[ptr++] = Math.round(clamp(0.5 - sdNorm * 0.5, 0, 1) * 255);
    }
  }
  return { cx, cz, rx, ry, rot };
}
