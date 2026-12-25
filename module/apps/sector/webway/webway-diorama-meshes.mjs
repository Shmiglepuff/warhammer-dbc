// module/apps/sector/webway/webway-diorama-meshes.mjs
// Процедурный генератор 3D-геометрии для Уровня 2 (Комморраг и тематические диорамы узлов Паутины):
//   • Все 26 каноничных архитектурных архетипов (Цитадель Чёрного Сердца, Крусибаэль, Яма,
//     Перевёрнутый шпиль, Костяные Ямы, Анатомическая Опера, Башня Плоти, Врата Кхейна,
//     Пленённое Солнце Ильмеа, Элиндрах, Пандаймон, Сек-Мегра и др.).
//   • 42 дальних шпиля-силуэта, кислотная река Кхайдес, 4 типа 3D-мостов/маршрутов.
//   • 0 внешних зависимостей (чистая математика для WebGL2 и unit-тестов Node.js).

import { COMMORRAGH_FACTIONS, COMMORRAGH_ARCHETYPE_META, COMMORRAGH_LINK_TYPES } from "./webway-diorama-data.mjs";

export const DIORAMA_VERT_STRIDE = 11; // x,y,z, nx,ny,nz, r,g,b, em, matType

export function hexToRgb(hex, fallback = [0.15, 0.96, 0.78]) {
  const s = String(hex || "").replace("#", "");
  if (s.length !== 6) return fallback;
  const n = parseInt(s, 16);
  if (!Number.isFinite(n)) return fallback;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// Пресеты материалов: [rgb, emissive, matType]
// matType: 0=spire(lit slit windows), 1=metallic(obsidian/gunmetal/chain/gold), 2=organic(bone/rock/flesh), 3=ruin, 4=glass, 5=emissive
const MAT_OBS   = { col: [0.15, 0.13, 0.24], em: 0.02, mt: 1 };
const MAT_GUN   = { col: [0.23, 0.25, 0.36], em: 0.03, mt: 1 };
const MAT_BRZ   = { col: [0.41, 0.30, 0.22], em: 0.04, mt: 1 };
const MAT_CHAIN = { col: [0.23, 0.21, 0.27], em: 0.02, mt: 1 };
const MAT_GOLD  = { col: [0.78, 0.61, 0.27], em: 0.22, mt: 1 };
const MAT_BONE  = { col: [0.73, 0.68, 0.59], em: 0.04, mt: 2 };
const MAT_ROCK  = { col: [0.17, 0.14, 0.23], em: 0.01, mt: 2 };
const MAT_FLESH = { col: [0.42, 0.12, 0.18], em: 0.22, mt: 2 };
const MAT_RUIN  = { col: [0.16, 0.13, 0.12], em: 0.18, mt: 3 };
const MAT_GLASS = { col: [0.40, 0.91, 0.98], em: 0.38, mt: 4 };

const matSpire = rgb => ({ col: rgb, em: 0.52, mt: 0 });
const matEmiss = (rgb, em = 1.65) => ({ col: rgb, em, mt: 5 });

function xformPt(p, rx, ry, rz, tx, ty, tz, sx = 1, sy = 1, sz = 1) {
  let x = p[0] * sx, y = p[1] * sy, z = p[2] * sz;
  if (rx) { const c = Math.cos(rx), s = Math.sin(rx); const ny = y * c - z * s; z = y * s + z * c; y = ny; }
  if (rz) { const c = Math.cos(rz), s = Math.sin(rz); const nx = x * c - y * s; y = x * s + y * c; x = nx; }
  if (ry) { const c = Math.cos(ry), s = Math.sin(ry); const nx = x * c + z * s; z = -x * s + z * c; x = nx; }
  return [x + tx, y + ty, z + tz];
}

/** Сборщик 3D-геометрии с трансформациями и плоскими/гладкими нормалями. */
export class DioramaMeshBuilder {
  constructor() {
    this.verts = [];
    this.idx = [];
  }

  _pushTri(p0, p1, p2, mat) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const base = this.verts.length / DIORAMA_VERT_STRIDE;
    const c = mat.col, em = mat.em, mt = mat.mt;
    this.verts.push(
      p0[0], p0[1], p0[2], nx, ny, nz, c[0], c[1], c[2], em, mt,
      p1[0], p1[1], p1[2], nx, ny, nz, c[0], c[1], c[2], em, mt,
      p2[0], p2[1], p2[2], nx, ny, nz, c[0], c[1], c[2], em, mt
    );
    this.idx.push(base, base + 1, base + 2);
  }

  _pushQuad(p0, p1, p2, p3, mat) {
    this._pushTri(p0, p1, p2, mat);
    this._pushTri(p0, p2, p3, mat);
  }

  addCylinder({ x = 0, y = 0, z = 0, rTop = 1, rBot = 1, h = 2, segs = 8, rx = 0, ry = 0, rz = 0, open = false, mat = MAT_OBS }) {
    const h2 = h * 0.5;
    const topR = [], botR = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      botR.push(xformPt([ca * rBot, -h2, sa * rBot], rx, ry, rz, x, y, z));
      topR.push(xformPt([ca * rTop, +h2, sa * rTop], rx, ry, rz, x, y, z));
    }
    const cTop = xformPt([0, +h2, 0], rx, ry, rz, x, y, z);
    const cBot = xformPt([0, -h2, 0], rx, ry, rz, x, y, z);
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      if (rTop > 1e-4 && rBot > 1e-4) {
        this._pushQuad(botR[i], botR[j], topR[j], topR[i], mat);
      } else if (rTop <= 1e-4) {
        this._pushTri(botR[i], botR[j], cTop, mat);
      } else {
        this._pushTri(cBot, topR[j], topR[i], mat);
      }
      if (!open && rTop > 1e-4) this._pushTri(cTop, topR[i], topR[j], mat);
      if (!open && rBot > 1e-4) this._pushTri(cBot, botR[j], botR[i], mat);
    }
  }

  addCone({ x = 0, y = 0, z = 0, r = 1, h = 2, segs = 6, rx = 0, ry = 0, rz = 0, mat = MAT_OBS }) {
    this.addCylinder({ x, y, z, rTop: 0, rBot: r, h, segs, rx, ry, rz, mat });
  }

  addBox({ x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, mat = MAT_OBS }) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const raw = [
      [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
      [-hx, -hy,  hz], [hx, -hy,  hz], [hx, hy,  hz], [-hx, hy,  hz]
    ];
    const c = raw.map(p => xformPt(p, rx, ry, rz, x, y, z));
    this._pushQuad(c[4], c[5], c[6], c[7], mat);
    this._pushQuad(c[1], c[0], c[3], c[2], mat);
    this._pushQuad(c[5], c[1], c[2], c[6], mat);
    this._pushQuad(c[0], c[4], c[7], c[3], mat);
    this._pushQuad(c[7], c[6], c[2], c[3], mat);
    this._pushQuad(c[0], c[1], c[5], c[4], mat);
  }

  addOctahedron({ x = 0, y = 0, z = 0, r = 1, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, mat = MAT_OBS }) {
    const raw = [
      [0, r, 0], [0, -r, 0],
      [r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r]
    ];
    const p = raw.map(q => xformPt(q, rx, ry, rz, x, y, z, sx, sy, sz));
    const ring = [p[2], p[3], p[4], p[5]];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this._pushTri(ring[j], ring[i], p[0], mat);
      this._pushTri(ring[i], ring[j], p[1], mat);
    }
  }

  addSphere({ x = 0, y = 0, z = 0, r = 1, sx = 1, sy = 1, sz = 1, lat = 8, lon = 12, phiEnd = Math.PI, mat = MAT_OBS }) {
    const rings = [];
    for (let i = 0; i <= lat; i++) {
      const phi = (i / lat) * phiEnd;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      const ring = [];
      for (let j = 0; j < lon; j++) {
        const th = (j / lon) * Math.PI * 2;
        ring.push([x + r * sx * sp * Math.cos(th), y + r * sy * cp, z + r * sz * sp * Math.sin(th)]);
      }
      rings.push(ring);
    }
    for (let i = 0; i < lat; i++) {
      for (let j = 0; j < lon; j++) {
        const jn = (j + 1) % lon;
        if (i > 0) this._pushTri(rings[i][j], rings[i + 1][j], rings[i][jn], mat);
        if (i < lat - 1 || phiEnd < Math.PI - 0.01) {
          this._pushTri(rings[i][jn], rings[i + 1][j], rings[i + 1][jn], mat);
        }
      }
    }
  }

  addTorus({ x = 0, y = 0, z = 0, R = 3, r = 0.2, segs = 20, tube = 6, arc = Math.PI * 2, rx = 0, ry = 0, rz = 0, mat = MAT_OBS }) {
    const closed = arc >= Math.PI * 2 - 0.01;
    const steps = closed ? segs : segs;
    const rings = [];
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps) * arc;
      const cu = Math.cos(u), su = Math.sin(u);
      const ring = [];
      for (let j = 0; j < tube; j++) {
        const v = (j / tube) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        const rr = R + r * cv;
        ring.push(xformPt([rr * cu, rr * su, r * sv], rx, ry, rz, x, y, z));
      }
      rings.push(ring);
    }
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < tube; j++) {
        const jn = (j + 1) % tube;
        this._pushQuad(rings[i][j], rings[i + 1][j], rings[i + 1][jn], rings[i][jn], mat);
      }
    }
  }

  /** Изогнутое бритвенное лезвие-контрфорс друкхари (2D-силуэт, экструдированный по толщине). */
  addBladeFin({ x = 0, y = 0, z = 0, h = 12, w = 3, depth = 0.24, rx = 0, ry = 0, rz = 0, mat = MAT_OBS }) {
    const hd = depth * 0.5;
    const prof = [
      [0, 0],
      [w * 0.85, h * 0.18],
      [w * 0.82, h * 0.42],
      [w * 0.42, h * 0.72],
      [0, h],
      [-w * 0.08, h * 0.16]
    ];
    const front = prof.map(([px, py]) => xformPt([px, py, +hd], rx, ry, rz, x, y, z));
    const back  = prof.map(([px, py]) => xformPt([px, py, -hd], rx, ry, rz, x, y, z));
    for (let i = 1; i < prof.length - 1; i++) {
      this._pushTri(front[0], front[i], front[i + 1], mat);
      this._pushTri(back[0], back[i + 1], back[i], mat);
    }
    for (let i = 0; i < prof.length; i++) {
      const j = (i + 1) % prof.length;
      this._pushQuad(front[i], back[i], back[j], front[j], mat);
    }
  }

  /** Скально-обсидиановое основание парящего шпиля с неоновым ободком. */
  addCragBase(rad, h, rimMat) {
    this.addCylinder({ y: -h * 0.14, rTop: rad, rBot: rad * 0.76, h: h * 0.28, segs: 8, mat: MAT_OBS });
    this.addCone({ y: -h * 0.68, r: rad * 0.78, h, segs: 7, rx: Math.PI, mat: MAT_ROCK });
    this.addTorus({ y: -0.05, R: rad * 0.94, r: 0.12, segs: 18, tube: 5, rx: Math.PI * 0.5, mat: rimMat });
  }

  /** Подвесные клетки невольников на цепях по периметру платформ. */
  addHangingCages(rad, yTop, count) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + 0.3;
      const cx = Math.cos(a) * rad, cz = Math.sin(a) * rad;
      this.addCylinder({ x: cx, y: yTop - 1.1, z: cz, rTop: 0.03, rBot: 0.03, h: 2.2, segs: 4, mat: MAT_CHAIN });
      this.addOctahedron({ x: cx, y: yTop - 2.3, z: cz, r: 0.3, sx: 0.8, sy: 1.35, sz: 0.8, mat: MAT_BRZ });
    }
  }

  /** Парящий штурмовой «Рейдер» друкхари с бритвенным парусом. */
  addRaiderSkimmer(x, y, z, rotY, sailMat) {
    this.addCone({ x, y, z, r: 0.45, h: 2.5, segs: 4, rx: Math.PI * 0.5, ry: rotY, mat: MAT_GUN });
    this.addBladeFin({ x, y: y + 0.1, z, h: 1.5, w: 0.9, depth: 0.07, ry: rotY + Math.PI * 0.5, mat: sailMat });
  }

  /** Экструзия 3D-трубы вдоль списка точек (для мостов, виадуков, реки Кхайдес). */
  addTube(pts, rad, radial = 6, mat = MAT_OBS) {
    if (pts.length < 2) return;
    const rings = [];
    for (let s = 0; s < pts.length; s++) {
      const p0 = pts[Math.max(0, s - 1)], p1 = pts[Math.min(pts.length - 1, s + 1)];
      let tx = p1[0] - p0[0], ty = p1[1] - p0[1], tz = p1[2] - p0[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      let ux = 0, uy = 1, uz = 0;
      if (Math.abs(ty) > 0.92) { ux = 1; uy = 0; uz = 0; }
      let nx = uy * tz - uz * ty, ny = uz * tx - ux * tz, nz = ux * ty - uy * tx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      const p = pts[s];
      const ring = [];
      for (let j = 0; j < radial; j++) {
        const a = (j / radial) * Math.PI * 2;
        const ca = Math.cos(a) * rad, sa = Math.sin(a) * rad;
        ring.push([p[0] + nx * ca + bx * sa, p[1] + ny * ca + by * sa, p[2] + nz * ca + bz * sa]);
      }
      rings.push(ring);
    }
    for (let s = 0; s < pts.length - 1; s++) {
      for (let j = 0; j < radial; j++) {
        const jn = (j + 1) % radial;
        this._pushQuad(rings[s][j], rings[s + 1][j], rings[s + 1][jn], rings[s][jn], mat);
      }
    }
  }

  finish() {
    return {
      vertices: new Float32Array(this.verts),
      indices: new Uint32Array(this.idx)
    };
  }
}

/**
 * Построить 3D-геометрию и спецэффекты для любого из 26 архитектурных архетипов Комморрага.
 * Возвращает `{ staticMesh, spinParts: [{ mesh, pivot, axis, speed, bobAmp }], effects: [...] }`.
 */
export function buildArchetypeGeometry(archetype, accentHex = "#25f4c8") {
  const b = new DioramaMeshBuilder();
  const spinParts = [];
  const effects = [];

  const accRgb   = hexToRgb(accentHex);
  const spireMat = matSpire(accRgb);
  const emMat    = matEmiss(accRgb, 1.85);
  const emRed    = matEmiss(hexToRgb("#ff2a55"), 2.0);
  const emCyan   = matEmiss(hexToRgb("#22d3ee"), 1.9);
  const emAmber  = matEmiss(hexToRgb("#ff9438"), 1.9);
  const emViolet = matEmiss(hexToRgb("#d946ef"), 2.2);
  const emGreen  = matEmiss(hexToRgb("#84cc16"), 1.6);

  const pushSpinner = (buildFn, pivot = [0, 0, 0], speed = 0.25, bobAmp = 0) => {
    const sb = new DioramaMeshBuilder();
    buildFn(sb);
    spinParts.push({ mesh: sb.finish(), pivot, speed, bobAmp });
  };

  switch (archetype) {
    case "black_heart_citadel": {
      b.addCragBase(5.2, 5.5, emMat);
      b.addCylinder({ y: 10.5, rTop: 0.25, rBot: 2.4, h: 21, segs: 6, mat: spireMat });
      b.addCone({ y: 22.8, r: 0.55, h: 5.2, segs: 6, mat: MAT_GUN });
      for (let i = 0; i < 6; i++) b.addBladeFin({ y: 0.6, h: 15.5, w: 3.8, depth: 0.3, ry: (i / 6) * Math.PI * 2, mat: i % 2 === 0 ? MAT_OBS : MAT_GUN });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        b.addCone({ x: Math.cos(a) * 3.4, y: 5.5, z: Math.sin(a) * 3.4, r: 0.85, h: 11.5, segs: 5, mat: spireMat });
      }
      pushSpinner(sb => sb.addTorus({ R: 3.5, r: 0.14, segs: 24, tube: 6, rx: Math.PI * 0.5, mat: emMat }), [0, 12.2, 0], 0.32, 0);
      pushSpinner(sb => {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          sb.addOctahedron({ x: Math.cos(a) * 4.7, y: 0, z: Math.sin(a) * 4.7, r: 0.65, sx: 0.55, sy: 2.4, sz: 0.55, mat: emMat });
        }
      }, [0, 15.0, 0], -0.24, 0.35);
      b.addHangingCages(4.4, -0.4, 6);
      break;
    }
    case "kabal_spire": {
      b.addCragBase(3.3, 4.2, emMat);
      b.addCylinder({ y: 8, rTop: 0.18, rBot: 1.65, h: 16, segs: 6, mat: spireMat });
      for (let i = 0; i < 4; i++) b.addBladeFin({ y: 0.3, h: 12.5, w: 2.7, depth: 0.22, ry: (i / 4) * Math.PI * 2, mat: MAT_GUN });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        b.addCylinder({ x: Math.cos(a) * 1.05, y: 7, z: Math.sin(a) * 1.05, rTop: 0.05, rBot: 0.08, h: 13.5, segs: 4, mat: emMat });
      }
      pushSpinner(sb => sb.addOctahedron({ r: 0.55, mat: emMat }), [0, 16.9, 0], 0.55, 0.28);
      break;
    }
    case "inverted_spire": {
      b.addCragBase(3.6, 3.2, emMat);
      b.addTorus({ y: 0.2, R: 3.8, r: 0.2, segs: 22, tube: 6, rx: Math.PI * 0.5, mat: MAT_GUN });
      b.addCylinder({ y: 7.75, rTop: 0.16, rBot: 1.85, h: 15.5, segs: 6, mat: spireMat });
      for (let i = 0; i < 5; i++) b.addBladeFin({ y: 0.5, h: 11.5, w: 2.9, depth: 0.2, ry: (i / 5) * Math.PI * 2, mat: MAT_OBS });
      pushSpinner(sb => sb.addTorus({ R: 2.3, r: 0.11, segs: 20, tube: 5, rx: Math.PI * 0.5, mat: emMat }), [0, 9.5, 0], 0.35, 0);
      break;
    }
    case "archon_bastion": {
      b.addCragBase(4.5, 4.2, emMat);
      b.addCylinder({ y: 2.25, rTop: 3.2, rBot: 3.9, h: 4.5, segs: 8, mat: spireMat });
      b.addSphere({ y: 4.4, r: 2.6, lat: 7, lon: 12, phiEnd: Math.PI * 0.52, mat: MAT_GLASS });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        b.addCone({ x: Math.cos(a) * 3.4, y: 6.2, z: Math.sin(a) * 3.4, r: 0.75, h: 11.5, segs: 5, mat: spireMat });
        b.addOctahedron({ x: Math.cos(a) * 3.4, y: 12.2, z: Math.sin(a) * 3.4, r: 0.28, mat: emMat });
      }
      for (const sx of [-4.2, 4.2]) b.addBox({ x: sx, y: 2.2, sx: 4.2, sy: 0.3, sz: 1.4, mat: MAT_GUN });
      break;
    }
    case "foundations_monument": {
      b.addCragBase(4.2, 3.5, emMat);
      b.addCylinder({ y: 0.9, rTop: 3.4, rBot: 4.0, h: 1.8, segs: 12, mat: MAT_OBS });
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2, h = 5.5 + (i % 3) * 1.4;
        b.addCylinder({ x: Math.cos(a) * 2.7, y: 1.8 + h * 0.5, z: Math.sin(a) * 2.7, rTop: 0.18, rBot: 0.45, h, segs: 4, ry: -a, mat: MAT_GUN });
      }
      b.addCylinder({ y: 6.8, rTop: 0.25, rBot: 1.1, h: 12.2, segs: 5, mat: spireMat });
      pushSpinner(sb => sb.addTorus({ R: 1.4, r: 0.1, segs: 16, tube: 5, rx: Math.PI * 0.5, mat: emMat }), [0, 9.5, 0], 0.36, 0);
      break;
    }
    case "grand_crucibael": {
      b.addCragBase(6.2, 4.6, emRed);
      b.addCylinder({ y: 1.9, rTop: 5.8, rBot: 4.8, h: 3.8, segs: 20, open: true, mat: spireMat });
      b.addTorus({ y: 3.8, R: 5.8, r: 0.45, segs: 24, tube: 6, rx: Math.PI * 0.5, mat: MAT_GUN });
      b.addCylinder({ y: 0.5, rTop: 4.4, rBot: 4.4, h: 0.4, segs: 20, mat: MAT_FLESH });
      pushSpinner(sb => sb.addTorus({ R: 4.3, r: 0.12, segs: 26, tube: 6, rx: Math.PI * 0.5, mat: emMat }), [0, 4.6, 0], 0.28, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        b.addBladeFin({ x: Math.cos(a) * 5.6, y: 1, z: Math.sin(a) * 5.6, h: 8.5, w: 1.8, depth: 0.25, ry: -a, mat: MAT_OBS });
        b.addOctahedron({ x: Math.cos(a) * 5.6, y: 9.7, z: Math.sin(a) * 5.6, r: 0.32, mat: emMat });
      }
      break;
    }
    case "spire_pit_arena": {
      b.addCone({ y: -4.5, r: 2.6, h: 11, segs: 7, rx: Math.PI, mat: spireMat });
      b.addTorus({ y: 1.2, R: 3.4, r: 0.35, segs: 20, tube: 6, rx: Math.PI * 0.5, mat: MAT_GUN });
      for (let i = 0; i < 3; i++) {
        const rad = 3.8 + i * 0.65;
        pushSpinner(sb => sb.addTorus({ R: rad, r: 0.2, segs: 20, tube: 5, rx: Math.PI * 0.5, mat: MAT_GLASS }), [0, 2.8 + i * 1.45, 0], (i % 2 === 0 ? 0.22 : -0.18), 0);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        b.addBladeFin({ x: Math.cos(a) * 3.4, y: 0.5, z: Math.sin(a) * 3.4, h: 8.2, w: 1.4, depth: 0.2, ry: -a, mat: MAT_OBS });
      }
      b.addTorus({ y: 1.4, R: 2.2, r: 0.09, segs: 20, tube: 5, rx: Math.PI * 0.5, mat: emMat });
      break;
    }
    case "skyboard_coliseum": {
      b.addOctahedron({ y: 2.5, r: 1.4, sy: 2.8, mat: spireMat });
      b.addTorus({ y: 2.8, R: 4.8, r: 0.28, segs: 28, tube: 6, rx: Math.PI * 0.5 + 0.28, ry: 0.2, mat: MAT_GUN });
      pushSpinner(sb => sb.addTorus({ R: 4.8, r: 0.1, segs: 28, tube: 5, rx: Math.PI * 0.5 + 0.28, mat: emMat }), [0, 3.1, 0], 0.42, 0);
      pushSpinner(sb => sb.addTorus({ R: 3.6, r: 0.16, segs: 24, tube: 5, rx: Math.PI * 0.5 - 0.45, rz: 0.35, mat: emAmber }), [0, 4.0, 0], -0.34, 0);
      break;
    }
    case "coven_glass_spire": {
      b.addCragBase(3.8, 4.0, emCyan);
      b.addCylinder({ y: 6.75, rTop: 0.45, rBot: 1.8, h: 13.5, segs: 8, mat: MAT_OBS });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        b.addCylinder({ x: Math.cos(a) * 1.9, y: 3.6, z: Math.sin(a) * 1.9, rTop: 0.42, rBot: 0.42, h: 5.2, segs: 8, mat: emCyan });
        b.addTorus({ x: Math.cos(a) * 1.7, y: 5.5, z: Math.sin(a) * 1.7, R: 1.1, r: 0.13, segs: 10, tube: 5, arc: Math.PI, ry: -a + Math.PI * 0.5, mat: MAT_BONE });
      }
      b.addCone({ y: 14.5, r: 1.2, h: 4.5, segs: 6, mat: MAT_GLASS });
      break;
    }
    case "anatomical_opera": {
      b.addCragBase(5.0, 3.8, emCyan);
      b.addCylinder({ y: 1.4, rTop: 4.2, rBot: 4.8, h: 2.8, segs: 12, mat: MAT_OBS });
      b.addSphere({ y: 2.6, r: 3.4, lat: 7, lon: 12, phiEnd: Math.PI * 0.55, mat: MAT_BONE });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        b.addCylinder({ x: Math.cos(a) * 4.1, y: 3.0, z: Math.sin(a) * 4.1, rTop: 0.32, rBot: 0.32, h: 4.2, segs: 8, mat: emCyan });
      }
      b.addCone({ y: 8.4, r: 0.55, h: 6.2, segs: 6, mat: MAT_GUN });
      effects.push({ kind: "acid", pos: [0, 6.05, 0], radius: 2.8, col: hexToRgb("#22d3ee"), rotX: -Math.PI * 0.5 });
      break;
    }
    case "flesh_tower": {
      b.addCragBase(4.0, 3.6, emRed);
      for (let i = 0; i < 5; i++) {
        const t = i / 5;
        const sx = Math.sin(i * 1.4) * 0.65, sy = 1.8 + i * 2.4, sz = Math.cos(i * 1.3) * 0.65;
        b.addSphere({ x: sx, y: sy, z: sz, r: 2.3 - t * 0.9, sx: 1.1, sy: 1.45, sz: 0.95, lat: 6, lon: 9, mat: MAT_FLESH });
        for (let j = 0; j < 3; j++) {
          const a = (j / 3) * Math.PI * 2 + i;
          b.addCone({ x: sx + Math.cos(a) * 1.7, y: sy + 0.4, z: sz + Math.sin(a) * 1.7, r: 0.24, h: 2.8, segs: 5, rx: Math.sin(a) * 0.9, rz: -Math.cos(a) * 0.9, mat: MAT_BONE });
        }
      }
      pushSpinner(sb => sb.addSphere({ r: 1.1, lat: 6, lon: 10, mat: emRed }), [0, 13.6, 0], 0.4, 0.32);
      break;
    }
    case "bone_pits": {
      b.addCragBase(5.2, 4.0, emCyan);
      b.addTorus({ y: 1.0, R: 4.5, r: 0.75, segs: 18, tube: 6, rx: Math.PI * 0.5, mat: MAT_ROCK });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        b.addCone({ x: Math.cos(a) * 4.6, y: 2.8, z: Math.sin(a) * 4.6, r: 0.35, h: 5.4, segs: 5, rx: -Math.sin(a) * 0.42, rz: Math.cos(a) * 0.42, mat: MAT_BONE });
      }
      effects.push({ kind: "acid", pos: [0, 0.78, 0], radius: 4.1, col: hexToRgb("#52ff9a"), rotX: -Math.PI * 0.5 });
      break;
    }
    case "webway_gate": {
      b.addCragBase(4.6, 3.2, emMat);
      b.addCylinder({ x: -3.4, y: 5.8, rTop: 0.45, rBot: 0.95, h: 11.5, segs: 6, rz: -0.14, mat: spireMat });
      b.addCylinder({ x:  3.4, y: 5.8, rTop: 0.45, rBot: 0.95, h: 11.5, segs: 6, rz:  0.14, mat: spireMat });
      b.addTorus({ y: 8.4, R: 3.6, r: 0.45, segs: 20, tube: 6, arc: Math.PI, mat: MAT_GUN });
      b.addCone({ y: 13.8, r: 0.7, h: 4.2, segs: 4, mat: emMat });
      effects.push({ kind: "webway_portal", pos: [0, 6.2, 0], radius: 3.45, scaleY: 1.45, col: accRgb });
      break;
    }
    case "khaines_gate": {
      b.addCragBase(6.0, 4.8, emViolet);
      b.addBox({ x: -4.6, y: 7.2, sx: 1.8, sy: 14.5, sz: 2.2, mat: MAT_OBS });
      b.addBox({ x:  4.6, y: 7.2, sx: 1.8, sy: 14.5, sz: 2.2, mat: MAT_OBS });
      b.addTorus({ y: 11.2, R: 4.8, r: 0.85, segs: 20, tube: 6, arc: Math.PI, mat: MAT_GUN });
      for (let i = 0; i < 4; i++) {
        b.addCylinder({ y: 4.2 + i * 2.4, z: 0.55, rTop: 0.14, rBot: 0.14, h: 11.2, segs: 6, rz: (i % 2 === 0 ? 1 : -1) * 1.18, mat: MAT_CHAIN });
      }
      for (const sx of [-5.2, 5.2]) {
        pushSpinner(sb => sb.addOctahedron({ r: 0.85, mat: emRed }), [sx, 15.2, 0], 0.45, 0.35);
      }
      effects.push({ kind: "khaines_seal", pos: [0, 7.4, 0], radius: 4.3, scaleY: 1.48, col: hexToRgb("#f43f8e") });
      break;
    }
    case "obsidian_starport": {
      b.addCragBase(5.8, 4.5, emMat);
      b.addCylinder({ y: 7.8, rTop: 0.35, rBot: 1.9, h: 15.5, segs: 6, mat: spireMat });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        b.addBox({ x: Math.cos(a) * 3.8, y: 1.5, z: Math.sin(a) * 3.8, sx: 5.6, sy: 0.45, sz: 1.6, ry: -a, mat: MAT_GUN });
        b.addBox({ x: Math.cos(a) * 3.8, y: 1.78, z: Math.sin(a) * 3.8, sx: 5.2, sy: 0.1, sz: 0.16, ry: -a, mat: emMat });
        b.addRaiderSkimmer(Math.cos(a) * 5.6, 2.4, Math.sin(a) * 5.6, -a + Math.PI * 0.5, emMat);
      }
      pushSpinner(sb => sb.addTorus({ R: 2.6, r: 0.12, segs: 20, tube: 5, rx: Math.PI * 0.5, mat: emMat }), [0, 10.5, 0], 0.34, 0);
      break;
    }
    case "vertinex_hangar": {
      b.addBox({ y: 1.0, sx: 9.6, sy: 0.55, sz: 5.2, mat: MAT_OBS });
      b.addBox({ y: 4.2, sx: 8.2, sy: 0.45, sz: 4.2, mat: MAT_GUN });
      for (let x = -3.4; x <= 3.4; x += 2.2) {
        b.addTorus({ x, y: 4.2, R: 2.6, r: 0.22, segs: 14, tube: 5, arc: Math.PI, ry: Math.PI * 0.5, mat: spireMat });
      }
      for (const x of [-2.4, 0, 2.4]) b.addRaiderSkimmer(x, 2.2, 0, 0, emMat);
      b.addBox({ y: 0.65, sx: 8.6, sy: 0.14, sz: 4.4, mat: emMat });
      b.addHangingCages(3.6, 0.6, 6);
      break;
    }
    case "iconoclast_mound": {
      b.addCragBase(4.6, 3.5, emAmber);
      b.addTorus({ y: 0.8, R: 4.0, r: 0.7, segs: 16, tube: 6, rx: Math.PI * 0.5, mat: MAT_ROCK });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        b.addCylinder({ x: Math.cos(a) * 1.8, y: 1.5, z: Math.sin(a) * 1.8, rTop: 0.3, rBot: 0.48, h: 3.4, segs: 6, rx: 0.6 + (i % 3) * 0.3, ry: a, rz: 0.5, mat: MAT_GOLD });
      }
      b.addCone({ y: 2.0, r: 1.5, h: 3.2, segs: 6, mat: matEmiss(hexToRgb("#34f5c5"), 1.85) });
      break;
    }
    case "incubus_shrine": {
      b.addCragBase(3.8, 3.8, emAmber);
      for (let i = 0; i < 3; i++) b.addBox({ y: 0.9 + i * 1.8, sx: 5.2 - i * 1.2, sy: 1.8, sz: 5.2 - i * 1.2, mat: MAT_OBS });
      b.addBladeFin({ x: -1.1, y: 4.5, h: 8.5, w: 1.4, depth: 0.16, rz: -0.35, mat: MAT_GUN });
      b.addBladeFin({ x:  1.1, y: 4.5, h: 8.5, w: 1.4, depth: 0.16, ry: Math.PI, rz: 0.35, mat: MAT_GUN });
      pushSpinner(sb => sb.addOctahedron({ r: 0.75, mat: emAmber }), [0, 8.4, 0], 0.5, 0.32);
      break;
    }
    case "scourge_aerie": {
      b.addCragBase(2.4, 4.0, emAmber);
      b.addCylinder({ y: 7.5, rTop: 0.1, rBot: 0.9, h: 15, segs: 6, mat: spireMat });
      for (let i = 0; i < 4; i++) b.addTorus({ y: 3.5 + i * 3, R: 2.6 - i * 0.4, r: 0.12, segs: 16, tube: 5, rx: Math.PI * 0.5, mat: MAT_GUN });
      pushSpinner(sb => sb.addOctahedron({ r: 0.65, mat: emAmber }), [0, 15.8, 0], 0.55, 0.3);
      break;
    }
    case "null_city_enclave": {
      b.addCragBase(5.5, 3.4, emAmber);
      [[0, 2.4, 0, 4, 4.8, 3.8], [-2.8, 1.8, 1.6, 2.6, 3.6, 2.8], [2.6, 2, -1.8, 2.8, 4, 2.6], [2.2, 1.4, 2.2, 2.4, 2.8, 2.2], [-2.4, 2.8, -2, 2, 5.6, 2]]
        .forEach(([x, y, z, sx, sy, sz]) => b.addBox({ x, y, z, sx, sy, sz, mat: MAT_RUIN }));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.5;
        b.addCylinder({ x: Math.cos(a) * 3.2, y: 3.9, z: Math.sin(a) * 3.2, rTop: 0.22, rBot: 0.34, h: 7.8, segs: 6, mat: MAT_BRZ });
      }
      b.addOctahedron({ y: 5.5, r: 0.58, mat: emAmber });
      break;
    }
    case "sprawls_ruin": {
      b.addCragBase(4.8, 3.2, emGreen);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2, h = 3.5 + (i % 3) * 2.2;
        b.addCone({ x: Math.cos(a) * 2.6, y: h * 0.42, z: Math.sin(a) * 2.6, r: 0.9, h, segs: 5, rx: 0.18, rz: (i % 2 === 0 ? 1 : -1) * 0.28, mat: MAT_RUIN });
      }
      b.addHangingCages(3.5, -0.3, 5);
      break;
    }
    case "slave_promenade": {
      b.addCragBase(4.8, 3.2, emRed);
      b.addCylinder({ y: 0.45, rTop: 4.6, rBot: 4.2, h: 0.9, segs: 10, mat: MAT_OBS });
      b.addCylinder({ y: 1.6, rTop: 1.8, rBot: 2.4, h: 1.8, segs: 8, mat: MAT_GUN });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        b.addCylinder({ x: Math.cos(a) * 3.8, y: 3.2, z: Math.sin(a) * 3.8, rTop: 0.14, rBot: 0.22, h: 6.2, segs: 5, mat: MAT_GUN });
        b.addOctahedron({ x: Math.cos(a) * 3.8, y: 6.4, z: Math.sin(a) * 3.8, r: 0.42, mat: emRed });
      }
      b.addHangingCages(4.2, 0.2, 8);
      break;
    }
    case "ilmaea_sun": {
      pushSpinner(sb => sb.addTorus({ R: 4.7, r: 0.22, segs: 28, tube: 6, rx: 0.65, ry: 0.3, mat: MAT_OBS }), [0, 4.5, 0], 0.26, 0);
      pushSpinner(sb => sb.addTorus({ R: 5.3, r: 0.16, segs: 28, tube: 6, rx: -0.85, ry: 0.5, rz: 0.4, mat: MAT_BRZ }), [0, 4.5, 0], -0.20, 0);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        b.addBladeFin({ x: Math.cos(a) * 5.2, y: 3.0, z: Math.sin(a) * 5.2, h: 3.5, w: 1.3, depth: 0.16, ry: -a, mat: MAT_GUN });
      }
      effects.push({ kind: "ilmaea_sun", pos: [0, 4.5, 0], radius: 3.4, col: hexToRgb("#ff6a33") });
      break;
    }
    case "aelindrach_rift": {
      pushSpinner(sb => {
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          sb.addCone({
            x: Math.cos(a) * (4.4 + (i % 2) * 0.9),
            y: ((i % 3) - 1) * 1.4,
            z: Math.sin(a) * (4.4 + (i % 2) * 0.9),
            r: 0.45, h: 3.8 + (i % 3), segs: 4, rx: 0.3, ry: a, rz: 0.5, mat: MAT_OBS
          });
        }
      }, [0, 4.6, 0], 0.28, 0);
      b.addTorus({ y: 1.6, R: 5.2, r: 0.16, segs: 26, tube: 6, rx: Math.PI * 0.5, mat: matEmiss(hexToRgb("#9333ea"), 2.0) });
      effects.push({ kind: "aelindrach_void", pos: [0, 4.6, 0], radius: 3.3, col: hexToRgb("#a855f7") });
      break;
    }
    case "subrealm_island": {
      b.addCylinder({ y: 0, rTop: 6.4, rBot: 5.2, h: 1.4, segs: 9, mat: MAT_OBS });
      b.addCone({ y: -3.8, r: 5.3, h: 6.2, segs: 8, rx: Math.PI, mat: MAT_ROCK });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        b.addCylinder({ x: Math.cos(a) * 3.4, y: 3.0, z: Math.sin(a) * 3.4, rTop: 0.45, rBot: 0.95, h: 5.4, segs: 6, mat: MAT_GUN });
      }
      b.addTorus({ y: 0.72, R: 6.3, r: 0.14, segs: 22, tube: 5, rx: Math.PI * 0.5, mat: emMat });
      break;
    }
    case "dysjunction_chasm": {
      b.addTorus({ y: 0.35, R: 5.5, r: 0.42, segs: 18, tube: 6, rx: Math.PI * 0.5, mat: MAT_OBS });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.25;
        b.addCone({ x: Math.cos(a) * 5.6, y: 1.9, z: Math.sin(a) * 5.6, r: 0.85, h: 4.4, segs: 5, rx: 0.22, ry: a, rz: -0.25, mat: MAT_ROCK });
      }
      pushSpinner(sb => {
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2, r = 3.2 + (i % 2) * 1.4;
          sb.addBox({ x: Math.cos(a) * r, y: 1.8 + (i % 3) * 1.3, z: Math.sin(a) * r, sx: 2.1, sy: 0.85, sz: 1.8, rx: 0.35 * (i % 2 ? 1 : -1), ry: a, rz: 0.45, mat: MAT_ROCK });
          if (i % 2 === 0) sb.addCone({ x: Math.cos(a) * r, y: 4.2 + (i % 3), z: Math.sin(a) * r, r: 0.55, h: 4.5, segs: 5, rz: 0.45, mat: spireMat });
        }
      }, [0, 0, 0], 0.22, 0.36);
      effects.push({ kind: "khaines_seal", pos: [0, 0.4, 0], radius: 5.2, rotX: -Math.PI * 0.5, col: hexToRgb("#d946ef") });
      break;
    }
    default: {
      b.addCragBase(3.5, 4.0, emMat);
      b.addCone({ y: 6.0, r: 1.6, h: 12.0, segs: 6, mat: spireMat });
      break;
    }
  }

  return { staticMesh: b.finish(), spinParts, effects };
}

/** 42 дальних готических шпиля-силуэта вокруг бездны Комморрага (в т.ч. перевёрнутых). */
export function buildHorizonSilhouetteSpireMesh() {
  const b = new DioramaMeshBuilder();
  const silMat = { col: [0.055, 0.045, 0.095], em: 0.08, mt: 2 };
  let s = 133740;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2 + (rnd() - 0.5) * 0.1;
    const r = 105 + rnd() * 58;
    const h = 38 + rnd() * 75;
    const rad = 1.6 + rnd() * 3.4;
    const inv = rnd() > 0.72;
    const wy = inv ? (36 + rnd() * 25) : (-42 + h * 0.45 + (rnd() - 0.5) * 18);
    b.addCone({ x: Math.cos(a) * r, y: wy, z: Math.sin(a) * r, r: rad, h, segs: 5, rx: inv ? Math.PI : 0, mat: silMat });
  }
  return b.finish();
}

/** Светящаяся кислотная река Кхайдес (органический сплайн в нижнем ярусе). */
export function buildKhaidesRiverMesh() {
  const ctrl = [
    [-42, -11, 8], [-24, -12, -24], [14, -12, -26],
    [38, -10, -4], [34, -11, 26], [8, -13, 38]
  ];
  const pts = [];
  const SEGS = 48;
  for (let i = 0; i <= SEGS; i++) {
    const t = (i / SEGS) * (ctrl.length - 1);
    const k = Math.min(ctrl.length - 2, Math.floor(t));
    const lt = t - k;
    const p0 = ctrl[Math.max(0, k - 1)];
    const p1 = ctrl[k];
    const p2 = ctrl[k + 1];
    const p3 = ctrl[Math.min(ctrl.length - 1, k + 2)];
    const t2 = lt * lt, t3 = t2 * lt;
    const cm = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * lt + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
    pts.push([cm(p0[0], p1[0], p2[0], p3[0]), cm(p0[1], p1[1], p2[1], p3[1]), cm(p0[2], p1[2], p2[2], p3[2])]);
  }
  const b = new DioramaMeshBuilder();
  b.addTube(pts, 0.40, 6, matEmiss(hexToRgb("#128c56"), 0.36));
  return b.finish();
}

/** Квадратичная кривая Безье для связи Комморрага (мост / цепь / туннель / рейд). */
export function computeDioramaLinkControl(link, fromNode, toNode) {
  const ax = fromNode.x, ay = fromNode.y + 1.8, az = fromNode.z;
  const bx = toNode.x,   by = toNode.y + 1.8,   bz = toNode.z;
  const dist = Math.hypot(bx - ax, by - ay, bz - az);
  const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
  let my = (ay + by) * 0.5;
  if (link.type === "chainbridge") my -= Math.min(8, dist * 0.16);
  else if (link.type === "webway") my += Math.min(10, dist * 0.18);
  else if (link.type === "raid_route") my += Math.min(13, dist * 0.24);
  else my += Math.min(4.5, dist * 0.08);
  return { a: [ax, ay, az], m: [mx, my, mz], b: [bx, by, bz] };
}

export function evalQuadBezier(ctrl, t) {
  const u = 1 - t;
  return [
    u * u * ctrl.a[0] + 2 * u * t * ctrl.m[0] + t * t * ctrl.b[0],
    u * u * ctrl.a[1] + 2 * u * t * ctrl.m[1] + t * t * ctrl.b[1],
    u * u * ctrl.a[2] + 2 * u * t * ctrl.m[2] + t * t * ctrl.b[2]
  ];
}

/** Построить 3D-геометрию одной связи (моста / виадука / цепи / маршрута). */
export function buildDioramaLinkMesh(link, fromNode, toNode) {
  const ctrl = computeDioramaLinkControl(link, fromNode, toNode);
  const pts = [];
  const SEGS = 22;
  for (let i = 0; i <= SEGS; i++) pts.push(evalQuadBezier(ctrl, i / SEGS));
  const col = hexToRgb((COMMORRAGH_LINK_TYPES[link.type] || COMMORRAGH_LINK_TYPES.skybridge).color);
  const b = new DioramaMeshBuilder();
  if (link.type === "skybridge") {
    b.addTube(pts, 0.14, 4, MAT_OBS);
    b.addTube(pts.map(p => [p[0], p[1] + 0.11, p[2]]), 0.036, 4, matEmiss(col, 0.52));
  } else if (link.type === "chainbridge") {
    b.addTube(pts, 0.075, 5, MAT_CHAIN);
    b.addTube(pts.map(p => [p[0], p[1] + 0.06, p[2]]), 0.022, 4, matEmiss(col, 0.42));
  } else if (link.type === "webway") {
    b.addTube(pts, 0.052, 6, matEmiss(col, 0.68));
  } else {
    b.addTube(pts, 0.036, 5, matEmiss(col, 0.56));
  }
  return { mesh: b.finish(), ctrl, col };
}

/** Сборка всех 26 архетипов для проверки целостности (также используется для предпрогретых мешей). */
export function listAllDioramaArchetypes() {
  return Object.keys(COMMORRAGH_ARCHETYPE_META);
}

export function resolveDioramaFactionColor(factionId) {
  return (COMMORRAGH_FACTIONS[factionId] || { color: "#25f4c8" }).color;
}
