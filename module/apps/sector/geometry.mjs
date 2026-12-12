// ════════════════════════════════════════════════════════════════════════
//  КАРТОГРАФ СЕКТОРА — чистая 2D-геометрия, ГПСЧ, полигоны и размещение.
// ════════════════════════════════════════════════════════════════════════

export function inPoly(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / ((yj - yi) || 1e-9) + xi)) inside = !inside;
  }
  return inside;
}

export function centroid(poly) {
  // Центр масс многоугольника (а не среднее вершин) — подпись не уезжает к краю.
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const f = poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
    a += f; cx += (poly[j][0] + poly[i][0]) * f; cy += (poly[j][1] + poly[i][1]) * f;
  }
  if (Math.abs(a) < 1e-6) {
    let x = 0, y = 0;
    for (const p of poly) { x += p[0]; y += p[1]; }
    return [x / poly.length, y / poly.length];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

export function bbox(poly) {
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
  return { x: Math.min(...xs), y: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
}

export const ptsAttr = poly => poly.map(p => `${Math.round(p[0])},${Math.round(p[1])}`).join(" ");

export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function distToSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

export function distToEdge(p, poly) {
  let m = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) m = Math.min(m, distToSeg(p, poly[j], poly[i]));
  return m;
}

/** Отсечь многоугольник полуплоскостью «ближе к a, чем к b» (Сазерленд — Ходжмен). */
export function clipHalf(poly, a, b) {
  const nx = b[0] - a[0], ny = b[1] - a[1], c = (b[0] * b[0] + b[1] * b[1] - a[0] * a[0] - a[1] * a[1]) / 2;
  const side = p => nx * p[0] + ny * p[1] - c;   // <0 — сторона a
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const P = poly[i], Q = poly[(i + 1) % poly.length], sp = side(P), sq = side(Q);
    if (sp <= 0) out.push(P);
    if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) {
      const t = sp / (sp - sq);
      out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]);
    }
  }
  return out;
}

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function hashStr(str) {
  let h = 2166136261;
  for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function blobPoly(center, rx, ry, seed, n = 18, jit = 0.08) {
  const r = rng(seed), pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, k = 1 - jit + r() * jit * 2;
    pts.push([Math.round(center[0] + Math.cos(a) * rx * k), Math.round(center[1] + Math.sin(a) * ry * k)]);
  }
  return pts;
}

/** Замкнутый сглаженный контур (Катмулл — Ром → кубические Безье). */
export function smoothPath(poly) {
  const n = poly.length;
  if (n < 3) return "";
  const P = i => poly[(i + n) % n];
  let d = `M${P(0)[0].toFixed(1)} ${P(0)[1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d + "Z";
}

/**
 * Равномерная дискретизация замкнутого сплайна Катмулла — Рома с внешними единичными нормалями
 * и накопленной длиной дуги (для гравированных границ сектора и субсекторов).
 */
export function sampleClosedCatmull(poly, segsPerEdge = 10) {
  const n = poly?.length || 0;
  if (n < 3) return { samples: [], totalLen: 0 };
  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    area2 += a[0] * b[1] - b[0] * a[1];
  }
  // В SVG (+y вниз) area2 > 0 означает обход по часовой стрелке → внешняя нормаль (+ty, -tx).
  const outSign = area2 >= 0 ? 1 : -1;
  const P = i => poly[(i + n) % n];
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    for (let s = 0; s < segsPerEdge; s++) {
      const t = s / segsPerEdge, u = 1 - t;
      const x = u * u * u * p1[0] + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * p2[0];
      const y = u * u * u * p1[1] + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * p2[1];
      const dx = 3 * u * u * (c1x - p1[0]) + 6 * u * t * (c2x - c1x) + 3 * t * t * (p2[0] - c2x);
      const dy = 3 * u * u * (c1y - p1[1]) + 6 * u * t * (c2y - c1y) + 3 * t * t * (p2[1] - c2y);
      const len = Math.hypot(dx, dy) || 1;
      const tx = dx / len, ty = dy / len;
      raw.push({ x, y, tx, ty, nx: outSign * ty, ny: -outSign * tx, dist: 0 });
    }
  }
  let totalLen = 0;
  for (let i = 0; i < raw.length; i++) {
    raw[i].dist = totalLen;
    const nxt = raw[(i + 1) % raw.length];
    totalLen += Math.hypot(nxt.x - raw[i].x, nxt.y - raw[i].y);
  }
  return { samples: raw, totalLen };
}

/** Интерполяция точки, касательной и внешней нормали на замкнутом контуре на расстоянии `s`. */
function sampleAtArc(samples, totalLen, targetDist) {
  const m = samples.length;
  if (!m || totalLen <= 1e-6) return null;
  const d = ((targetDist % totalLen) + totalLen) % totalLen;
  let lo = 0, hi = m - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].dist <= d) lo = mid;
    else hi = mid - 1;
  }
  const a = samples[lo], b = samples[(lo + 1) % m];
  const segLen = (lo === m - 1 ? totalLen : b.dist) - a.dist;
  const f = segLen > 1e-6 ? Math.max(0, Math.min(1, (d - a.dist) / segLen)) : 0;
  const nx = a.nx + (b.nx - a.nx) * f, ny = a.ny + (b.ny - a.ny) * f;
  const nl = Math.hypot(nx, ny) || 1;
  const unx = nx / nl, uny = ny / nl;
  const tx = a.tx + (b.tx - a.tx) * f, ty = a.ty + (b.ty - a.ty) * f;
  const tl = Math.hypot(tx, ty) || 1;
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    nx: unx, ny: uny,
    tx: tx / tl, ty: ty / tl
  };
}

/** Смещённый замкнутый SVG-путь вдоль внешней нормали (`offset > 0` — наружу, `< 0` — внутрь). */
export function offsetCurvePath(samples, offset) {
  if (!samples?.length) return "";
  const parts = new Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const ox = (p.x + p.nx * offset).toFixed(1);
    const oy = (p.y + p.ny * offset).toFixed(1);
    parts[i] = i === 0 ? `M${ox} ${oy}` : `L${ox} ${oy}`;
  }
  return parts.join("") + "Z";
}

/**
 * Оригинальная имперская астрографическая граница сектора (Ordo Cartographica):
 * двойной смещённый контур, перпендикулярная градусная шкала-верньер и ромбовидные маяки-пилоны.
 */
export function buildSectorFrontier(poly, k = 1) {
  const { samples, totalLen } = sampleClosedCatmull(poly, 10);
  if (!samples.length || totalLen < 40) {
    return { outerRail: "", innerRail: "", ticksPath: "", beaconsPath: "" };
  }
  const outerRail = offsetCurvePath(samples, 6.2 * k);
  const innerRail = offsetCurvePath(samples, -4.4 * k);

  // Перпендикулярные деления астролябии (равномерно замыкаются по периметру без стыка)
  const nTicks = Math.max(36, Math.min(140, Math.round(totalLen / (26 * k))));
  const tickParts = [];
  for (let i = 0; i < nTicks; i++) {
    const p = sampleAtArc(samples, totalLen, (i / nTicks) * totalLen);
    if (!p) continue;
    const maj = i % 5 === 0;
    const d0 = maj ? -5.0 * k : 0.4 * k;
    const d1 = maj ? 7.8 * k : 4.6 * k;
    tickParts.push(
      `M${(p.x + p.nx * d0).toFixed(1)} ${(p.y + p.ny * d0).toFixed(1)}L${(p.x + p.nx * d1).toFixed(1)} ${(p.y + p.ny * d1).toFixed(1)}`
    );
  }

  // Ромбовидные межевые маяки Ордо Картографика вдоль периметра
  const nBeacons = Math.max(6, Math.min(26, Math.round(totalLen / (220 * k))));
  const beaconParts = [];
  const rn = 4.2 * k, rt = 2.9 * k;
  for (let i = 0; i < nBeacons; i++) {
    const p = sampleAtArc(samples, totalLen, ((i + 0.5) / nBeacons) * totalLen);
    if (!p) continue;
    const cx = p.x + p.nx * (1.0 * k), cy = p.y + p.ny * (1.0 * k);
    const p1x = (cx + p.nx * rn).toFixed(1), p1y = (cy + p.ny * rn).toFixed(1);
    const p2x = (cx + p.tx * rt).toFixed(1), p2y = (cy + p.ty * rt).toFixed(1);
    const p3x = (cx - p.nx * rn).toFixed(1), p3y = (cy - p.ny * rn).toFixed(1);
    const p4x = (cx - p.tx * rt).toFixed(1), p4y = (cy - p.ty * rt).toFixed(1);
    beaconParts.push(`M${p1x} ${p1y}L${p2x} ${p2y}L${p3x} ${p3y}L${p4x} ${p4y}Z`);
  }
  return {
    outerRail,
    innerRail,
    ticksPath: tickParts.join(""),
    beaconsPath: beaconParts.join("")
  };
}

/**
 * Оформление границы субсектора: мягкая внутренняя акварельная кайма и межевые ромбики-пины.
 */
export function buildSubsectorMarks(poly, k = 1) {
  const { samples, totalLen } = sampleClosedCatmull(poly, 8);
  if (!samples.length || totalLen < 40) return { ribbonPath: "", pinsPath: "" };
  const ribbonPath = offsetCurvePath(samples, -3.5 * k);
  const nPins = Math.max(4, Math.min(18, Math.round(totalLen / (165 * k))));
  const pinParts = [];
  const rn = 2.6 * k, rt = 2.1 * k;
  for (let i = 0; i < nPins; i++) {
    const p = sampleAtArc(samples, totalLen, ((i + 0.5) / nPins) * totalLen);
    if (!p) continue;
    const p1x = (p.x + p.nx * rn).toFixed(1), p1y = (p.y + p.ny * rn).toFixed(1);
    const p2x = (p.x + p.tx * rt).toFixed(1), p2y = (p.y + p.ty * rt).toFixed(1);
    const p3x = (p.x - p.nx * rn).toFixed(1), p3y = (p.y - p.ny * rn).toFixed(1);
    const p4x = (p.x - p.tx * rt).toFixed(1), p4y = (p.y - p.ty * rt).toFixed(1);
    pinParts.push(`M${p1x} ${p1y}L${p2x} ${p2y}L${p3x} ${p3y}L${p4x} ${p4y}Z`);
  }
  return { ribbonPath, pinsPath: pinParts.join("") };
}

/** Расстояние от точки до прямоугольника [x1,y1,x2,y2] (0 — внутри). */
export function distBox(p, b) {
  const dx = Math.max(b[0] - p[0], 0, p[0] - b[2]);
  const dy = Math.max(b[1] - p[1], 0, p[1] - b[3]);
  return Math.hypot(dx, dy);
}

/** Две строки для длинного имени (разрез по словам, ближе к середине). */
export function splitName(name, minLen = 16) {
  const words = String(name).split(/\s+/);
  if (name.length <= minLen || words.length < 2) return [name];
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const l = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const m = Math.max(l[0].length, l[1].length);
    if (!best || m < best.m) best = { m, l };
  }
  return best.l;
}

export const boxHit = (r, boxes) => boxes.some(o => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1]);

/**
 * Подпись области: перебор кегля сверху вниз, для каждого — 1 или 2 строки и точки сетки;
 * прямоугольник текста целиком внутри контура и без пересечений с подписями, звёздами и кораблями.
 * Если строгий отступ от края не влезает, выполняется мягкий проход (центр внутри полигона, но без наложений!).
 */
export function placeArea(name, poly, boxes, k, maxFs, minFs, em) {
  const oneLine = [String(name)];
  const twoLine = splitName(name, 9);
  const variants = twoLine.length > 1 ? [oneLine, twoLine] : [oneLine];
  const c = centroid(poly), b = bbox(poly);

  const search = (strict) => {
    for (let f = maxFs; f >= minFs; f -= 1.5) {
      const F = f * k;
      for (const lines of variants) {
        const longest = Math.max(...lines.map(l => l.length));
        const w = longest * F * em + F * 0.55, h = lines.length * F * 1.16;
        const pad = strict ? F * 0.35 : 0;
        if (strict && w > (b.x2 - b.x) * 0.96) continue;
        const step = Math.max(10 * k, F * 0.65, Math.max(b.x2 - b.x, b.y2 - b.y) / 32);
        const y0 = strict ? b.y + h / 2 + pad : b.y + h * 0.35;
        const y1 = strict ? b.y2 - h / 2 - pad : b.y2 - h * 0.35;
        const x0 = strict ? b.x + w / 2 + pad : b.x + w * 0.25;
        const x1 = strict ? b.x2 - w / 2 - pad : b.x2 - w * 0.25;
        let best = null, bd = Infinity;
        for (let y = y0; y <= y1; y += step) {
          for (let x = x0; x <= x1; x += step) {
            const r = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
            const d = dist([x, y], c);
            if (d >= bd) continue;
            if (strict) {
              const corners = [
                [r[0] - pad, r[1] - pad], [r[2] + pad, r[1] - pad],
                [r[0] - pad, r[3] + pad], [r[2] + pad, r[3] + pad],
                [x, r[1] - pad], [x, r[3] + pad]
              ];
              if (!corners.every(p => inPoly(p, poly))) continue;
            } else {
              if (!inPoly([x, y], poly)) continue;
            }
            if (boxHit(r, boxes)) continue;
            best = [x, y]; bd = d;
          }
        }
        if (best) {
          return {
            lines, fs: F, x: best[0], y: best[1] - h / 2 + F * 0.88,
            rect: [best[0] - w / 2 - 2 * k, best[1] - h / 2 - 2 * k, best[0] + w / 2 + 2 * k, best[1] + h / 2 + 2 * k]
          };
        }
      }
    }
    return null;
  };

  return search(true) || search(false);
}

/** Точки внутри многоугольника с максимальным разносом (лучший кандидат Митчелла). */
export function scatterIn(poly, n, existing = [], seed = 1) {
  const r = rng(seed), b = bbox(poly), out = [];
  for (let i = 0; i < n; i++) {
    let best = null, bestD = -1;
    for (let c = 0; c < 60; c++) {
      const p = [b.x + r() * (b.x2 - b.x), b.y + r() * (b.y2 - b.y)];
      if (!inPoly(p, poly)) continue;
      const edge = distToEdge(p, poly);
      if (edge < 38) continue;
      const near = Math.min(Infinity, ...[...existing, ...out].map(q => dist(q, p)));
      const score = Math.min(near, edge * 2.2);
      if (score > bestD) { bestD = score; best = p; }
    }
    out.push((best || centroid(poly)).map(Math.round));
  }
  return out;
}
