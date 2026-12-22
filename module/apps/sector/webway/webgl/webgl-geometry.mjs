// module/apps/sector/webway/webgl/webgl-geometry.mjs
// CPU-построители 3D-геометрии Паутины Уровня 1: органические 3D-кривые коридоров,
// экструзия труб, единичная сфера, облако пыли, объёмные зоны, ауры, феномены и лучи Врат.

import { webwaySphereRadius, nodeWorldY, nodeWorldScale, zoneWorldY } from "../webway-meshes-gl.mjs";
import { ZONE_KIND_ID, nodeFactionAuraId } from "./webgl-assets.mjs";

/** Детерминированный хеш пары узлов для органической S-кривизны нейро-лабиринта Паутины. */
function edgeOrganicHash(idA, idB) {
  const s = `${idA || "a"}|${idB || "b"}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

/**
 * Органическая биологическая 3D-кривая (нейросеть / корневая артерия Паутины):
 * плавный боковой изгиб + S-волна в пространстве XZ и мягкая 3D-арка по Y.
 * Строго начинается в nA (t=0) и заканчивается в nB (t=1).
 */
export function corridor3DPoint(nA, nB, bend, archH, t, cw, ch) {
  const wRef = { width: cw, height: ch };
  const ax = nA.x - cw * 0.5, az = nA.y - ch * 0.5, ay = nodeWorldY(nA, wRef);
  const bx = nB.x - cw * 0.5, bz = nB.y - ch * 0.5, by = nodeWorldY(nB, wRef);
  const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const xzLen = Math.hypot(dx, dz);
  const len3 = Math.hypot(dx, dy, dz) || 1;

  const h1 = edgeOrganicHash(nA.id, nB.id);
  const h2 = edgeOrganicHash(nB.id, nA.id);
  const sign1 = h1 > 0.5 ? 1 : -1;
  const sign2 = h2 > 0.5 ? 1 : -1;

  let px, pz;
  if (xzLen > 12) {
    px = -dz / xzLen;
    pz = dx / xzLen;
  } else {
    const a = h1 * Math.PI * 2;
    px = Math.cos(a);
    pz = Math.sin(a);
  }

  const userBend = Number(bend) || 0;
  const organicBow = Math.abs(userBend) < 14
    ? userBend + sign1 * Math.min(96, Math.max(24, len3 * (0.095 + (h1 % 0.075))))
    : userBend;
  let cx = mx + px * organicBow;
  let cz = mz + pz * organicBow;
  const archDir = (ay + by) < -360 ? -0.45 : 1.0;
  let cy = (ay + by) * 0.5 + archH * archDir;

  const maxCurveR = webwaySphereRadius(wRef) * 0.94;
  const cRad = Math.hypot(cx, cy, cz);
  if (cRad > maxCurveR && cRad > 1) {
    const s = maxCurveR / cRad;
    cx *= s; cy *= s; cz *= s;
  }

  const u = 1 - t;
  const sWave = Math.sin(t * Math.PI * 2);
  const sAmp = sign2 * Math.min(58, Math.max(14, len3 * (0.052 + (h2 % 0.042))));
  const vAmp = sign1 * Math.min(34, Math.max(8, len3 * 0.032));

  const x = u * u * ax + 2 * u * t * cx + t * t * bx + px * sWave * sAmp;
  const y = u * u * ay + 2 * u * t * cy + t * t * by + sWave * vAmp;
  const z = u * u * az + 2 * u * t * cz + t * t * bz + pz * sWave * sAmp;
  return [x, y, z];
}

export function corridorArchHeight(edge, distLen) {
  if (edge.isNexusLink) return Math.min(185, Math.max(92, distLen * 0.22));
  if (edge.widthClass === "giant") return Math.min(72, Math.max(28, distLen * 0.095));
  if (edge.widthClass === "medium") return Math.min(54, Math.max(20, distLen * 0.075));
  return Math.min(40, Math.max(14, distLen * 0.06));
}

/**
 * Экструдирует скульптурный 3D-туннель Призрачной Кости вдоль 3D-кривой с каннелюрами,
 * плавным сужением-стыковкой в монументы и CCW-ориентацией наружу.
 */
export function extrudeTube3D(pts, baseRadius, worldLen, mode, phase, wRank, boost, verts, idx, vBase, { radial = 10, taperEnds = true, fluteAmp = 0.0, ribSwell = 0.0 } = {}) {
  const nPts = pts.length;
  if (nPts < 2) return vBase;
  const ringW = radial + 1;

  let t0x = pts[1][0] - pts[0][0], t0y = pts[1][1] - pts[0][1], t0z = pts[1][2] - pts[0][2];
  let tl = Math.hypot(t0x, t0y, t0z) || 1;
  t0x /= tl; t0y /= tl; t0z /= tl;
  let upX = 0, upY = 1, upZ = 0;
  if (Math.abs(t0y) > 0.92) { upX = 1; upY = 0; upZ = 0; }
  let nx = upY * t0z - upZ * t0y;
  let ny = upZ * t0x - upX * t0z;
  let nz = upX * t0y - upY * t0x;
  let nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;

  const ribCount = Math.max(3, Math.round(worldLen / (wRank > 2.5 ? 44 : 52)));

  for (let s = 0; s < nPts; s++) {
    const pPrev = pts[Math.max(0, s - 1)];
    const pNext = pts[Math.min(nPts - 1, s + 1)];
    let tx = pNext[0] - pPrev[0], ty = pNext[1] - pPrev[1], tz = pNext[2] - pPrev[2];
    tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;

    const dotNT = nx * tx + ny * ty + nz * tz;
    nx -= tx * dotNT; ny -= ty * dotNT; nz -= tz * dotNT;
    nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-5) {
      nx = Math.abs(ty) < 0.9 ? -tz : 1;
      ny = 0;
      nz = Math.abs(ty) < 0.9 ? tx : 0;
      nl = Math.hypot(nx, ny, nz) || 1;
    }
    nx /= nl; ny /= nl; nz /= nl;

    const bx = ty * nz - tz * ny;
    const by = tz * nx - tx * nz;
    const bz = tx * ny - ty * nx;

    const u = s / (nPts - 1);
    const e0 = Math.min(1, u / 0.08);
    const e1 = Math.min(1, (1 - u) / 0.08);
    const smoothEnd = e0 * e0 * (3 - 2 * e0) * e1 * e1 * (3 - 2 * e1);
    const endScale = taperEnds ? (0.76 + 0.24 * smoothEnd) : 1.0;
    const ribPulse = ribSwell > 0 ? Math.pow(0.5 + 0.5 * Math.cos(u * ribCount * Math.PI * 2), 4) * ribSwell * smoothEnd : 0;
    const ringRad = baseRadius * endScale * (1.0 + ribPulse);
    const p = pts[s];

    for (let r = 0; r < ringW; r++) {
      const th = r / radial;
      const a = th * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const rad = fluteAmp > 0 ? ringRad * (1.0 + fluteAmp * Math.cos(a * 4.0)) : ringRad;
      const onx = nx * ca + bx * sa;
      const ony = ny * ca + by * sa;
      const onz = nz * ca + bz * sa;
      verts.push(
        p[0] + onx * rad, p[1] + ony * rad, p[2] + onz * rad,
        onx, ony, onz,
        u, th,
        worldLen, mode, phase, wRank,
        boost
      );
    }
  }

  for (let s = 0; s < nPts - 1; s++) {
    const r0 = vBase + s * ringW;
    const r1 = r0 + ringW;
    for (let r = 0; r < radial; r++) {
      const v0 = r0 + r, v1 = v0 + 1, v2 = r1 + r, v3 = v2 + 1;
      idx.push(v0, v1, v2, v1, v3, v2);
    }
  }
  return vBase + nPts * ringW;
}

/** Построить гладкую единичную 3D-сферу для мембранных куполов узловых камер и Карманных измерений. */
export function buildUnitSphereData(lat = 14, lon = 22) {
  const verts = [];
  const idx = [];
  for (let i = 0; i <= lat; i++) {
    const phi = (i / lat) * Math.PI;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    for (let j = 0; j <= lon; j++) {
      const th = (j / lon) * Math.PI * 2;
      const x = sp * Math.cos(th);
      const y = cp;
      const z = sp * Math.sin(th);
      verts.push(x, y, z, x, y, z);
    }
  }
  const stride = lon + 1;
  for (let i = 0; i < lat; i++) {
    for (let j = 0; j < lon; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  return { vertices: new Float32Array(verts), indices: new Uint16Array(idx), count: idx.length };
}

/** Построить сферическое 3D-облако пылинок эфира Призрачной Кости. */
export function buildDustCloudData(w, h) {
  const N = 820;
  const buf = new Float32Array(N * 6);
  const R = webwaySphereRadius({ width: w, height: h });
  let s = 133791;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < N; i++) {
    const layerRoll = rnd();
    const kind = layerRoll < 0.28 ? 2.0 : (layerRoll < 0.56 ? 1.0 : 0.0);
    const theta = rnd() * Math.PI * 2;
    const cosP = rnd() * 2 - 1;
    const sinP = Math.sqrt(Math.max(0, 1 - cosP * cosP));
    const rad = R * (0.15 + 1.08 * Math.cbrt(rnd()));
    buf[i * 6 + 0] = sinP * Math.cos(theta) * rad;
    buf[i * 6 + 1] = cosP * rad;
    buf[i * 6 + 2] = sinP * Math.sin(theta) * rad;
    buf[i * 6 + 3] = (kind > 1.5 ? 2.6 : 2.1) + rnd() * 4.2;
    buf[i * 6 + 4] = rnd();
    buf[i * 6 + 5] = kind;
  }
  return { buf, count: N };
}

/** Построить буферы 3D-коридоров (твёрдых и сияющих), искр потока, печатей и вихрей разломов. */
export function buildCorridorBuffers(W, view, { selId, hovId, showArt, showSec, showBrk, pathSet, intelSet, pathNodes = [] }) {
  const cw = W.width || 2400, ch = W.height || 1500;
  const byId = new Map(view.nodes.map(n => [n.id, n]));
  const verts = [];
  const idx = [];
  const gVerts = [];
  const gIdx = [];
  const sparks = [];
  const ribs = [];
  const seals = [];
  const SEGS = 30;
  let vBase = 0;
  let gBase = 0;

  const pushFrameAt = (targetArr, pts, sIdx, scale, extra) => {
    const i0 = Math.max(0, sIdx - 1), i1 = Math.min(pts.length - 1, sIdx + 1);
    let tx = pts[i1][0] - pts[i0][0], ty = pts[i1][1] - pts[i0][1], tz = pts[i1][2] - pts[i0][2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;
    let upX = 0, upY = 1, upZ = 0;
    if (Math.abs(ty) > 0.92) { upX = 1; upY = 0; upZ = 0; }
    let nx = upY * tz - upZ * ty;
    let ny = upZ * tx - upX * tz;
    let nz = upX * ty - upY * tx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const bx = ty * nz - tz * ny;
    const by = tz * nx - tx * nz;
    const bz = tx * ny - ty * nx;
    const p = pts[sIdx];
    targetArr.push({ px: p[0], py: p[1], pz: p[2], nx, ny, nz, bx, by, bz, tx, ty, tz, scale, ...extra });
  };

  // Прозрачные трубы не пишут глубину. Накладываем выбранный маршрут
  // последним и анимируем искры от начала маршрута к цели.
  const order = Array.from(view.edges.keys());
  const steps = new Map(pathNodes.map((id, i) => [id, i]));
  if (pathSet.size) order.sort((a, b) => Number(pathSet.has(view.edges[a].id)) - Number(pathSet.has(view.edges[b].id)));
  for (const ei of order) {
    const e = view.edges[ei];
    const nA = byId.get(e.a), nB = byId.get(e.b);
    if (!nA || !nB) continue;
    const inPath = pathSet.has(e.id);
    const isSel = selId === e.id;
    if (!inPath && !isSel) {
      if (e.stability === "breached" && !showBrk) continue;
      if (!e.isNexusLink && e.stability !== "breached") {
        if (e.widthClass === "giant" && !showArt) continue;
        if (e.widthClass !== "giant" && !showSec) continue;
      }
    }
    const distLen = Math.hypot(nB.x - nA.x, nB.y - nA.y);
    const archH = corridorArchHeight(e, distLen);
    const inIntel = Boolean(intelSet?.has(e.id));
    const isHov = hovId === e.id;

    let mode = 0;
    if (inPath) mode = 4;
    else if (inIntel) mode = 5;
    else if (e.isNexusLink) mode = 3;
    else if (e.stability === "breached") mode = 1;
    else if (e.stability === "sealed") mode = 2;

    const wRank = e.isNexusLink
      ? 0
      : (e.widthClass === "giant" ? 3 : (e.widthClass === "medium" ? 2 : 1));
    const baseRad = e.isNexusLink
      ? 2.1
      : e.widthClass === "giant"
        ? 6.3
        : e.widthClass === "medium"
          ? 4.2
          : 2.7;
    const radius = inPath ? (Math.max(baseRad, 6.6)) : baseRad;
    const boost = isSel ? 1.0 : (isHov ? 0.55 : (inPath ? 0.45 : (pathSet.size && !inIntel ? -1 : 0)));
    const phase = ((ei * 0.371) % 1);

    const pts = [];
    for (let s = 0; s <= SEGS; s++) {
      pts.push(corridor3DPoint(nA, nB, e.bend, archH, s / SEGS, cw, ch));
    }
    if (inPath && steps.get(e.b) < steps.get(e.a)) pts.reverse();
    const worldLen = Math.hypot(distLen, nodeWorldY(nB, W) - nodeWorldY(nA, W));
    if (mode === 1 || mode === 2) {
      vBase = extrudeTube3D(pts, radius, worldLen, mode, phase, wRank, boost, verts, idx, vBase, {
        radial: e.widthClass === "narrow" ? 8 : 10,
        taperEnds: true,
        fluteAmp: 0.0,
        ribSwell: 0.0
      });
    } else {
      gBase = extrudeTube3D(pts, radius, worldLen, mode, phase, wRank, boost, gVerts, gIdx, gBase, {
        radial: e.widthClass === "giant" ? 12 : (e.widthClass === "medium" ? 10 : 8),
        taperEnds: !e.isNexusLink,
        fluteAmp: 0.0,
        ribSwell: e.widthClass === "giant" ? 0.045 : 0.0
      });
    }

    if (boost >= 0 && !e.isNexusLink && e.stability !== "sealed" && (e.widthClass === "giant" || e.widthClass === "medium") && worldLen > 165) {
      const strandCnt = e.widthClass === "giant" ? 2 : 1;
      const tRank = e.stability === "breached" ? 0.0 : (e.widthClass === "giant" ? 3.0 : 2.0);
      const orbitR = radius * 1.48;
      const turns = e.widthClass === "giant" ? 2.1 : 1.5;
      for (let st = 0; st < strandCnt; st++) {
        const tPts = [];
        const stOff = st * Math.PI + ei * 1.1;
        for (let s = 0; s <= SEGS; s++) {
          const p = pts[s];
          const p0 = pts[Math.max(0, s - 1)], p1 = pts[Math.min(SEGS, s + 1)];
          let tx = p1[0] - p0[0], ty = p1[1] - p0[1], tz = p1[2] - p0[2];
          const tl = Math.hypot(tx, ty, tz) || 1;
          tx /= tl; ty /= tl; tz /= tl;
          let ux = 0, uy = 1, uz = 0;
          if (Math.abs(ty) > 0.92) { ux = 1; uy = 0; uz = 0; }
          let nx = uy * tz - uz * ty, ny = uz * tx - ux * tz, nz = ux * ty - uy * tx;
          const nl = Math.hypot(nx, ny, nz) || 1;
          nx /= nl; ny /= nl; nz /= nl;
          const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
          const u = s / SEGS;
          const env = Math.sin(u * Math.PI);
          const ang = u * Math.PI * 2 * turns + stOff;
          const ca = Math.cos(ang) * orbitR * env, sa = Math.sin(ang) * orbitR * env;
          tPts.push([p[0] + nx * ca + bx * sa, p[1] + ny * ca + by * sa, p[2] + nz * ca + bz * sa]);
        }
        gBase = extrudeTube3D(tPts, e.widthClass === "giant" ? 1.45 : 1.10, worldLen, 7.0, (phase + st * 0.4) % 1, tRank, 0.0, gVerts, gIdx, gBase, {
          radial: 5,
          taperEnds: false
        });
      }
    }

    if (!e.isNexusLink && worldLen > 140 && e.stability === "sealed") {
      const sealScale = Math.max(8.2, radius * 1.12);
      pushFrameAt(seals, pts, Math.round(SEGS * 0.50), sealScale, { breached: false });
      if (worldLen > 340) {
        pushFrameAt(seals, pts, Math.round(SEGS * 0.30), sealScale * 0.90, { breached: false });
        pushFrameAt(seals, pts, Math.round(SEGS * 0.70), sealScale * 0.90, { breached: false });
      }
    }

    const pStart = pts[0];
    const pMid = pts[Math.round(SEGS * 0.5)];
    const pEnd = pts[SEGS];
    const cx = 2 * pMid[0] - 0.5 * (pStart[0] + pEnd[0]);
    const cy = 2 * pMid[1] - 0.5 * (pStart[1] + pEnd[1]);
    const cz = 2 * pMid[2] - 0.5 * (pStart[2] + pEnd[2]);
    const sparkCnt = inPath ? 3 : (boost < 0 || e.stability === "sealed" ? 0 : (e.widthClass === "giant" ? 2 : 1));
    const sparkMode = inPath ? 4 : (inIntel ? 5 : (mode === 0 ? (wRank >= 2.5 ? 0 : 5) : mode));
    const baseSpeed = e.stability === "sealed" ? 0.05 : (inPath ? 0.24 : (e.stability === "breached" ? 0.16 : 0.12));
    const baseSz = inPath ? 7.0 : (e.widthClass === "giant" ? 4.6 : 3.6);
    for (let k = 0; k < sparkCnt; k++) {
      const dir = (k % 2 === 0 || inPath) ? 1 : -1;
      const pA = dir > 0 ? pStart : pEnd;
      const pB = dir > 0 ? pEnd : pStart;
      const ph = (phase + k / sparkCnt) % 1;
      sparks.push(
        pA[0], pA[1], pA[2],
        cx, cy, cz,
        pB[0], pB[1], pB[2],
        baseSpeed * (0.82 + ((k * 0.29) % 0.36)), ph, baseSz * (0.85 + ((k * 0.19) % 0.35)), sparkMode
      );
    }
  }

  for (let ni = 0; ni < view.nodes.length; ni++) {
    const n = view.nodes[ni];
    if (n._maskedDeadEnd) continue;
    const wx = n.x - cw * 0.5, wy = nodeWorldY(n, W) + 8, wz = n.y - ch * 0.5;
    if (n.deadEnd) {
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2 + ni * 0.7;
        const rad = 26 + (k % 4) * 16;
        sparks.push(
          wx, wy, wz,
          Math.cos(ang) * rad, 6 + (k % 3) * 10, Math.sin(ang) * rad,
          -Math.sin(ang), 0.4, Math.cos(ang),
          0.16 + (k % 3) * 0.05, (k / 12 + ni * 0.17) % 1, 5.4 + (k % 3) * 1.4, 6.0
        );
      }
    }
    if (showBrk && (n.kind === "warpRift" || (n.stability === "breached" && n.owner === "daemons"))) {
      for (let k = 0; k < 24; k++) {
        const ph = (k / 24 + ni * 0.13) % 1;
        const swirlDir = (k % 2 === 0) ? 1.0 : -1.0;
        const tilt = ((k % 5) - 2) * 0.34;
        sparks.push(
          wx, wy + 10, wz,
          52 + (k % 4) * 18, swirlDir, tilt,
          (k / 24) * Math.PI * 2, 22 + (k % 3) * 10, (k % 3) / 3,
          0.14 + (k % 4) * 0.04, ph, 5.2 + (k % 3) * 2.1, 7.0
        );
      }
    }
  }
  if (showBrk) {
    for (let zi = 0; zi < (view.zones || []).length; zi++) {
      const z = view.zones[zi];
      if (z.kind !== "warpTear") continue;
      const wx = z.x - cw * 0.5, wz = z.y - ch * 0.5, wy = zoneWorldY(z, view.nodes, W);
      const rad = Math.min(180, Math.max(70, ((z.rx || 180) + (z.ry || 150)) * 0.42));
      for (let k = 0; k < 22; k++) {
        sparks.push(
          wx, wy, wz,
          rad, (k % 2 === 0) ? 1.0 : -1.0, ((k % 5) - 2) * 0.28,
          (k / 22) * Math.PI * 2 + zi, 34, (k % 3) / 3,
          0.10 + (k % 3) * 0.035, (k / 22 + zi * 0.19) % 1, 6.0 + (k % 3) * 2.2, 7.0
        );
      }
    }
  }

  return {
    verts: new Float32Array(verts),
    idx: new Uint32Array(idx),
    gVerts: new Float32Array(gVerts),
    gIdx: new Uint32Array(gIdx),
    sparks: new Float32Array(sparks),
    sparkCount: Math.floor(sparks.length / 13),
    ribs,
    seals
  };
}

/** Построить буферы объёмных 3D-зон и наклонных рунных орбит вокруг сферы. */
export function buildVolZoneBuffers(W, view, { selZ, showBrk, showRings }) {
  const cw = W.width || 2400, ch = W.height || 1500;
  const zones = view.zones || [];
  const verts = [];
  const idx = [];
  let base = 0;

  const pushPlane = (cx, cy, cz, uAxis, vAxis, norm, kindId, isSel, phase, sliceId) => {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [cu, cv] of corners) {
      verts.push(
        cx + uAxis[0] * cu + vAxis[0] * cv,
        cy + uAxis[1] * cu + vAxis[1] * cv,
        cz + uAxis[2] * cu + vAxis[2] * cv,
        norm[0], norm[1], norm[2],
        cu, cv,
        kindId, isSel, phase, sliceId
      );
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    base += 4;
  };

  for (let zi = 0; zi < zones.length; zi++) {
    const z = zones[zi];
    if (!showBrk && (z.kind === "warpTear" || z.kind === "breached")) continue;
    const wx = z.x - cw * 0.5;
    const wz = z.y - ch * 0.5;
    const rx = Math.max(80, z.rx || 200) * 1.15;
    const ry = Math.max(80, z.ry || 160) * 1.15;
    const rot = z.rot || 0;
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const kindId = ZONE_KIND_ID[z.kind] || 2;
    const isSel = z.id === selZ ? 1.0 : 0.0;
    const ph = (zi * 0.431) % 1;
    const wy = zoneWorldY(z, view.nodes, W);

    const u0 = [cr * rx, 0, sr * rx];
    const v0 = [-sr * ry, 0, cr * ry];
    pushPlane(wx, wy, wz, u0, v0, [0, 1, 0], kindId, isSel, ph, 0.0);

    const tilt = 0.62;
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    const v1 = [-sr * ry * ct, ry * st * 0.72, cr * ry * ct];
    const n1 = [sr * st, ct, -cr * st];
    pushPlane(wx, wy + 8, wz, u0, v1, n1, kindId, isSel, ph + 0.33, 1.0);

    const u2 = [cr * rx * ct, -rx * st * 0.72, sr * rx * ct];
    const n2 = [cr * st, ct, sr * st];
    pushPlane(wx, wy - 8, wz, u2, v0, n2, kindId, isSel, ph + 0.67, 2.0);
  }

  if (showRings) {
    const sphR = webwaySphereRadius(W);
    const addOrbitalRuneBand = (rad, tiltX, tiltZ, phase, sliceId) => {
      const cx = Math.cos(tiltX), sx = Math.sin(tiltX);
      const cz = Math.cos(tiltZ), sz = Math.sin(tiltZ);
      const uA = [cz * rad, sz * rad, 0];
      const vA = [sx * sz * rad, -sx * cz * rad, cx * rad];
      const nA = [-cx * sz, cx * cz, sx];
      pushPlane(0, 0, 0, uA, vA, nA, 7.0, 0.0, phase, sliceId);
    };
    addOrbitalRuneBand(sphR * 1.10, 0.13, 0.04, 0.12, 0.0);
    addOrbitalRuneBand(sphR * 1.16, -0.36, 0.22, 0.58, 1.0);
    addOrbitalRuneBand(sphR * 1.22, 0.28, -0.32, 0.34, 2.0);
  }

  return { verts: new Float32Array(verts), idx: new Uint32Array(idx) };
}

/** Построить буферы 3D рунических кругов, фракционных аур, печатей и возвышенных феноменов. */
export function buildAuraAndPhenomBuffers(W, view, selN) {
  const cw = W.width || 2400, ch = W.height || 1500;
  const aVerts = [];
  const aIdx = [];
  let aBase = 0;
  const pushFloorQuad = (wx, wy, wz, rad, style, ownerId, phase, emp) => {
    aVerts.push(
      wx - rad, wy, wz - rad, -1, -1, style, ownerId, phase, emp,
      wx + rad, wy, wz - rad, +1, -1, style, ownerId, phase, emp,
      wx + rad, wy, wz + rad, +1, +1, style, ownerId, phase, emp,
      wx - rad, wy, wz + rad, -1, +1, style, ownerId, phase, emp
    );
    aIdx.push(aBase, aBase + 1, aBase + 2, aBase, aBase + 2, aBase + 3);
    aBase += 4;
  };

  const pVerts = [];
  const pIdx = [];
  let pBase = 0;
  const pushPhenom = (wx, wy, wz, kind, size, phase, bobAmp) => {
    pVerts.push(
      wx, wy, wz, -1, -1, kind, size, phase, bobAmp,
      wx, wy, wz, +1, -1, kind, size, phase, bobAmp,
      wx, wy, wz, +1, +1, kind, size, phase, bobAmp,
      wx, wy, wz, -1, +1, kind, size, phase, bobAmp
    );
    pIdx.push(pBase, pBase + 1, pBase + 2, pBase, pBase + 2, pBase + 3);
    pBase += 4;
  };

  const byId = view._nodeMap || new Map(view.nodes.map(n => [n.id, n]));
  for (let i = 0; i < view.nodes.length; i++) {
    const n = view.nodes[i];
    if (n._maskedDeadEnd) continue;
    const wx = n.x - cw * 0.5;
    const wz = n.y - ch * 0.5;
    const wy = nodeWorldY(n, W);
    const sc = nodeWorldScale(n);
    const emp = n.id === selN ? 1.0 : 0.0;
    const ph = (i * 0.618034) % 1;
    const ownerId = nodeFactionAuraId(n);
    const ringY = wy - sc * 0.22;

    if (n.kind === "nexus") pushFloorQuad(wx, ringY, wz, 112, 1.0, ownerId, ph, emp);
    else if (n.kind === "webwayGate") pushFloorQuad(wx, ringY, wz, 62, 2.0, ownerId, ph, emp);
    else if (n.kind === "special") pushFloorQuad(wx, ringY, wz, 82, 3.0, ownerId, ph, emp);
    else if (n.kind === "terminal") pushFloorQuad(wx, ringY, wz, 54, 4.0, ownerId, ph, emp);
    else if (n.kind === "warpRift") pushFloorQuad(wx, ringY, wz, 72, 7.0, ownerId, ph, emp);

    if (ownerId > 0 && n.kind !== "warpRift") {
      const fRad = n.kind === "city" || n.kind === "nexus" ? 94 : (n.kind === "special" || n.kind === "pocket" ? 78 : 64);
      pushFloorQuad(wx, ringY - 1.5, wz, fRad, 5.0, ownerId, ph + 0.25, emp);
    }

    if (n.stability === "sealed") {
      pushFloorQuad(wx, wy + 2.0, wz, sc * 1.9, 6.0, 0, ph, emp);
    }

    if (ownerId === 2 && (n.kind === "city" || n.kind === "hub" || n.kind === "pocket" || n.kind === "special" || n.kind === "warpRift")) {
      pushPhenom(wx, wy + sc * 2.05, wz, 2.0, n.kind === "city" ? 40 : 32, ph, 3.0);
    } else if (ownerId === 3 && (n.kind === "city" || n.kind === "hub" || n.kind === "pocket" || n.kind === "special" || n.kind === "dolmenGate")) {
      pushPhenom(wx, wy + sc * 2.1, wz, 3.0, 32, ph, 2.2);
    } else if (ownerId === 4 && (n.kind === "city" || n.kind === "hub" || n.kind === "pocket" || n.kind === "special")) {
      pushPhenom(wx, wy + sc * 2.0, wz, 4.0, 34, ph, 3.8);
    } else if (ownerId === 5 && (n.kind === "city" || n.kind === "hub" || n.kind === "special")) {
      pushPhenom(wx, wy + sc * 2.15, wz, 5.0, 26, ph, 2.6);
    }
  }

  for (let ei = 0; ei < view.edges.length; ei++) {
    const e = view.edges[ei];
    if (e.stability !== "sealed" || e.isNexusLink) continue;
    const nA = byId.get(e.a), nB = byId.get(e.b);
    if (!nA || !nB) continue;
    const distLen = Math.hypot(nB.x - nA.x, nB.y - nA.y);
    const archH = corridorArchHeight(e, distLen);
    const mid = corridor3DPoint(nA, nB, e.bend, archH, 0.5, cw, ch);
    const wardR = e.widthClass === "giant" ? 36 : (e.widthClass === "medium" ? 28 : 22);
    pushFloorQuad(mid[0], mid[1] + 2.0, mid[2], wardR, 6.0, 0, (ei * 0.29) % 1, 0.4);
  }

  return {
    aVerts: new Float32Array(aVerts),
    aIdx: new Uint32Array(aIdx),
    pVerts: new Float32Array(pVerts),
    pIdx: new Uint32Array(pIdx)
  };
}

/** Построить радиальные лучи якорей Врат к внешней хрустальной оболочке сферы Материума. */
export function buildPlumbLineBuffer(W, view) {
  const cw = W.width || 2400, ch = W.height || 1500;
  const sphR = webwaySphereRadius(W);
  const verts = [];
  for (const n of view.nodes) {
    const wx = n.x - cw * 0.5;
    const wz = n.y - ch * 0.5;
    const wy = nodeWorldY(n, W);
    const isBad = n.stability === "breached" || n.kind === "warpRift";
    const isGate = !n._maskedDeadEnd && (n.kind === "webwayGate" || n.kind === "dolmenGate" || n.kind === "warpRift");
    if (isGate) {
      const len = Math.hypot(wx, wy, wz) || 1;
      const sx = (wx / len) * sphR;
      const sy = (wy / len) * sphR;
      const sz = (wz / len) * sphR;
      const r = isBad ? 0.92 : (n.kind === "dolmenGate" ? 0.24 : 0.42);
      const g = isBad ? 0.26 : (n.kind === "dolmenGate" ? 0.92 : 0.90);
      const b = isBad ? 0.76 : (n.kind === "dolmenGate" ? 0.58 : 0.98);
      verts.push(wx, wy, wz, r, g, b, 0.42);
      verts.push(sx, sy, sz, r, g, b, 0.08);
    }
  }
  return { verts: new Float32Array(verts), count: verts.length / 7 };
}
