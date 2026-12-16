// module/apps/sector/webway/webway-meshes-gl.mjs
// Процедурная библиотека 3D-монументов Паутины Древних (чистая геометрия для WebGL2, 0 внешних зависимостей).
// Каждый тип узла Паутины — узнаваемая 3D-скульптура из Призрачной Кости, золота, кристалла или Чёрного Камня.

function hashStr(s) {
  let h = 2166136261;
  for (const ch of String(s || "ww")) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Единый радиус внешней голографической сферы Паутины Аэльдари для данного поля `W`.
 * Используется согласованно в генераторе, модели, 3D-рендере, камере и оверлее.
 */
export function webwaySphereRadius(W = null) {
  const cw = W?.width || 2200;
  const ch = W?.height || 2200;
  return Math.max(760, Math.round(Math.max(cw, ch) * 0.56));
}

/**
 * Истинная объёмная 3D-высота узла по ВСЕМУ шару Паутины (от южного до северного полюса сферы):
 * - Если у узла задана явная 3D-высота `node.z` (из 3D-генератора или редактора ГМа) — используется она (строго внутри сферы).
 * - Для старых сохранённых карт (`node.z == null`) вычисляет детерминированную сферическую высоту по всему объёму купола
 *   с тематическим эшелонированием: верхний купол (святилища/врата/порты) ↔ ядро (Нексусы/хабы) ↔ нижние глубины (Друкхари/Варп/Дольмены).
 * - Замаскированный тупик (`_maskedDeadEnd`) строго остаётся в нейтральном поясе и никогда не выдаёт фракцию или реальную глубину.
 */
export function nodeWorldY(node, W = null) {
  if (!node) return 0;
  const h = (hashStr(node.id) % 1000) / 1000;
  const h2 = (hashStr(`${node.id}_tier`) % 1000) / 1000;
  if (node._maskedDeadEnd) return -45 + h * 110;

  const R = webwaySphereRadius(W);
  const maxR = R * 0.85;
  const cw = W?.width || 2200;
  const ch = W?.height || 2200;
  const wx = Number.isFinite(node.x) ? (node.x - cw * 0.5) : 0;
  const wz = Number.isFinite(node.y) ? (node.y - ch * 0.5) : 0;
  const rXZ = Math.hypot(wx, wz);
  // Максимальная высота внутри купола сферы при данном горизонтальном удалении от оси
  const yDome = Math.max(220, Math.sqrt(Math.max(0, maxR * maxR - Math.min(rXZ, maxR * 0.92) ** 2)));

  if (node.z != null && Number.isFinite(Number(node.z))) {
    const cap = Math.max(280, Math.min(maxR * 0.94, yDome * 1.06));
    return Math.max(-cap, Math.min(cap, Number(node.z)));
  }

  const isDarkSubRealm = node.owner === "drukhari" || node.owner === "daemons";
  const span = yDome * 0.88;
  switch (node.kind) {
    case "nexus":      return Math.round(span * (0.20 + h * 0.38));
    case "special":    return Math.round(isDarkSubRealm ? -span * (0.38 + h * 0.48) : span * (0.32 + h * 0.56));
    case "city":       return Math.round(isDarkSubRealm ? -span * (0.42 + h * 0.48) : span * (0.14 + h * 0.68));
    case "pocket":     return Math.round((h2 > 0.48 ? 1 : -1) * span * (0.38 + h * 0.50));
    case "terminal":   return Math.round(span * (-0.30 + h * 1.08));
    case "hub":        return Math.round(isDarkSubRealm ? -span * (0.28 + h * 0.54) : span * (-0.72 + h * 1.48));
    case "webwayGate": return Math.round(span * (-0.64 + h * 1.48));
    case "dolmenGate": return Math.round(-span * (0.22 + h * 0.62));
    case "warpRift":   return Math.round(-span * (0.30 + h * 0.62));
    case "deadEnd":    return Math.round(span * (-0.86 + h * 1.72));
    default:           return Math.round(span * (-0.84 + h * 1.68));
  }
}

/** Масштаб 3D-монумента по типу узла. */
export function nodeWorldScale(node) {
  if (!node || node._maskedDeadEnd) return 11;
  switch (node.kind) {
    case "nexus":      return 34;
    case "city":       return 28;
    case "special":    return 25;
    case "pocket":     return 24;
    case "webwayGate": return 22;
    case "dolmenGate": return 21;
    case "warpRift":   return 22;
    case "hub":        return 21;
    case "terminal":   return 19;
    case "deadEnd":    return 15;
    default:           return 14;
  }
}

/**
 * Вычисляет истинную 3D-высоту центра объёмной зоны Паутины по её полю `zone.z` или узлам внутри неё,
 * чтобы 3D-облака, варп-разломы и их картуши-заголовки совпадали по глубине по всему объёму сферы.
 */
export function zoneWorldY(zone, nodes = [], W = null) {
  if (!zone) return 0;
  const maxY = webwaySphereRadius(W) * 0.80;
  if (zone.z != null && Number.isFinite(Number(zone.z))) {
    return Math.max(-maxY, Math.min(maxY, Number(zone.z)));
  }
  const rx = Math.max(40, zone.rx || 200);
  const ry = Math.max(40, zone.ry || 160);
  let ySum = 0, yCnt = 0;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const dx = (n.x - zone.x) / rx;
    const dy = (n.y - zone.y) / ry;
    if (dx * dx + dy * dy <= 1.25) {
      ySum += nodeWorldY(n, W);
      yCnt++;
    }
  }
  if (yCnt > 0) return Math.max(-maxY, Math.min(maxY, ySum / yCnt));
  const h = (hashStr(zone.id || zone.name) % 1000) / 1000;
  if (zone.kind === "warpTear") return Math.round(-maxY * (0.28 + h * 0.44));
  if (zone.kind === "necronNull") return Math.round(-maxY * (0.20 + h * 0.40));
  if (zone.kind === "webwayNebula") return Math.round(maxY * (-0.30 + h * 0.85));
  return Math.round(maxY * (-0.45 + h * 0.90));
}

/** Сборщик 3D-мешей: позиции (3), нормали (3), цвет (3), свечение emissive (1) + индексы. */
class MeshBuilder {
  constructor() {
    this.verts = []; // stride 10: x,y,z, nx,ny,nz, r,g,b, emissive
    this.idx = [];
  }

  _pushTri(p0, p1, p2, col, em = 0) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const base = this.verts.length / 10;
    for (const p of [p0, p1, p2]) {
      this.verts.push(p[0], p[1], p[2], nx, ny, nz, col[0], col[1], col[2], em);
    }
    this.idx.push(base, base + 1, base + 2);
  }

  _pushQuad(p0, p1, p2, p3, col, em = 0) {
    this._pushTri(p0, p1, p2, col, em);
    this._pushTri(p0, p2, p3, col, em);
  }

  /** Усечённая пирамида / призма / обелиск вдоль оси Y. */
  addFrustum({ x = 0, y0 = 0, y1 = 1, z = 0, r0 = 0.5, r1 = 0.2, segs = 8, rot = 0, col = [1, 0.94, 0.8], em = 0, capTop = true, capBot = true }) {
    const ring0 = [], ring1 = [];
    for (let i = 0; i < segs; i++) {
      const a = rot + (i / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      ring0.push([x + ca * r0, y0, z + sa * r0]);
      ring1.push([x + ca * r1, y1, z + sa * r1]);
    }
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      if (r1 > 1e-4 && r0 > 1e-4) {
        this._pushQuad(ring0[i], ring0[j], ring1[j], ring1[i], col, em);
      } else if (r1 <= 1e-4) {
        this._pushTri(ring0[i], ring0[j], [x, y1, z], col, em);
      } else {
        this._pushTri([x, y0, z], ring1[j], ring1[i], col, em);
      }
      if (capTop && r1 > 1e-4) this._pushTri([x, y1, z], ring1[i], ring1[j], col, em);
      if (capBot && r0 > 1e-4) this._pushTri([x, y0, z], ring0[j], ring0[i], col, em);
    }
  }

  /** Прямоугольный блок (пилон / перемычка). */
  addBox({ x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, col = [1, 1, 1], em = 0 }) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const c = [
      [x - hx, y - hy, z - hz], [x + hx, y - hy, z - hz],
      [x + hx, y + hy, z - hz], [x - hx, y + hy, z - hz],
      [x - hx, y - hy, z + hz], [x + hx, y - hy, z + hz],
      [x + hx, y + hy, z + hz], [x - hx, y + hy, z + hz]
    ];
    this._pushQuad(c[4], c[5], c[6], c[7], col, em); // +Z
    this._pushQuad(c[1], c[0], c[3], c[2], col, em); // -Z
    this._pushQuad(c[5], c[1], c[2], c[6], col, em); // +X
    this._pushQuad(c[0], c[4], c[7], c[3], col, em); // -X
    this._pushQuad(c[7], c[6], c[2], c[3], col, em); // +Y
    this._pushQuad(c[0], c[1], c[5], c[4], col, em); // -Y
  }

  /** Октаэдр / кристалл. */
  addCrystal({ x = 0, y = 0, z = 0, rx = 0.4, ry = 0.8, rz = 0.4, segs = 6, col = [1, 0.88, 0.5], em = 0.55 }) {
    this.addFrustum({ x, y0: y, y1: y + ry, z, r0: rx, r1: 0, segs, col, em, capBot: false });
    this.addFrustum({ x, y0: y - ry, y1: y, z, r0: 0, r1: rx, segs, col, em, capTop: false });
    if (Math.abs(rx - rz) > 0.01) { /* symmetric by default */ }
  }

  /** Низкополигональная сфера (для карманных звёзд / вихрей / сфер). */
  addSphere({ x = 0, y = 0, z = 0, r = 0.5, lat = 7, lon = 12, col = [1, 0.9, 0.6], em = 0.4 }) {
    const rings = [];
    for (let i = 0; i <= lat; i++) {
      const phi = (i / lat) * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      const ring = [];
      for (let j = 0; j < lon; j++) {
        const th = (j / lon) * Math.PI * 2;
        ring.push([x + r * sp * Math.cos(th), y + r * cp, z + r * sp * Math.sin(th)]);
      }
      rings.push(ring);
    }
    for (let i = 0; i < lat; i++) {
      for (let j = 0; j < lon; j++) {
        const jn = (j + 1) % lon;
        const a = rings[i][j], b = rings[i][jn], c = rings[i + 1][jn], d = rings[i + 1][j];
        if (i === 0) this._pushTri(a, d, c, col, em);
        else if (i === lat - 1) this._pushTri(a, d, b, col, em);
        else this._pushQuad(a, d, c, b, col, em);
      }
    }
  }

  /** 3D-кольцо (тор) с произвольным наклоном tiltX / tiltZ. */
  addTorus({ x = 0, y = 0, z = 0, R = 0.8, r = 0.07, segU = 22, segV = 6, tiltX = 0, tiltZ = 0, arc = Math.PI * 2, col = [0.95, 0.78, 0.36], em = 0.25 }) {
    const cx = Math.cos(tiltX), sx = Math.sin(tiltX);
    const cz = Math.cos(tiltZ), sz = Math.sin(tiltZ);
    const xf = (px, py, pz) => {
      const y1 = py * cx - pz * sx;
      const z1 = py * sx + pz * cx;
      const x2 = px * cz - y1 * sz;
      const y2 = px * sz + y1 * cz;
      return [x + x2, y + y2, z + z1];
    };
    const closed = Math.abs(arc - Math.PI * 2) < 0.01;
    const rings = [];
    const steps = closed ? segU : segU + 1;
    for (let i = 0; i < steps; i++) {
      const u = (i / segU) * arc;
      const cu = Math.cos(u), su = Math.sin(u);
      const ring = [];
      for (let j = 0; j < segV; j++) {
        const v = (j / segV) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        const rr = R + r * cv;
        ring.push(xf(rr * cu, r * sv, rr * su));
      }
      rings.push(ring);
    }
    const maxI = closed ? segU : segU;
    for (let i = 0; i < maxI; i++) {
      const ni = closed ? (i + 1) % segU : i + 1;
      for (let j = 0; j < segV; j++) {
        const nj = (j + 1) % segV;
        this._pushQuad(rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj], col, em);
      }
    }
  }

  /** Вертикальная эльдарская арка Врат в плоскости XY (дуга над землёй). */
  addPortalArch({ y = 0, rx = 0.72, ry = 1.05, thick = 0.12, segs = 16, arcStart = -0.15, arcEnd = Math.PI + 0.15, col = [0.98, 0.94, 0.82], em = 0.12 }) {
    const prof = 6;
    const rings = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const a = arcStart + (arcEnd - arcStart) * t;
      const cx = Math.cos(a) * rx;
      const cy = y + Math.sin(a) * ry;
      const tx = -Math.sin(a) * rx;
      const ty = Math.cos(a) * ry;
      const tl = Math.hypot(tx, ty) || 1;
      const nx = ty / tl, ny = -tx / tl;
      // Сужение к вершине арки — изящный силуэт Призрачной Кости
      const taper = 1.0 - 0.34 * Math.sin(t * Math.PI);
      const rad = thick * taper;
      const ring = [];
      for (let j = 0; j < prof; j++) {
        const v = (j / prof) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        ring.push([cx + nx * rad * cv, cy + ny * rad * cv, rad * sv * 0.82]);
      }
      rings.push(ring);
    }
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < prof; j++) {
        const nj = (j + 1) % prof;
        this._pushQuad(rings[i][j], rings[i + 1][j], rings[i + 1][nj], rings[i][nj], col, em);
      }
    }
  }

  build() {
    return {
      vertices: new Float32Array(this.verts),
      indices: new Uint16Array(this.idx),
      indexCount: this.idx.length
    };
  }
}

const BONE     = [0.97, 0.94, 0.84];
const IVORY    = [0.92, 0.86, 0.72];
const GOLD     = [0.89, 0.69, 0.24];
const GOLD_HI  = [1.00, 0.88, 0.48];
const TEAL     = [0.18, 0.76, 0.84];
const CRIMSON  = [0.84, 0.18, 0.38];
const VIOLET   = [0.58, 0.22, 0.82];
const OBSIDIAN = [0.14, 0.17, 0.16];
const EMERALD  = [0.16, 0.88, 0.54];
const AMETHYST = [0.54, 0.36, 0.90];
const RUST     = [0.68, 0.28, 0.22];

/** Собрать словарь всех 11 каноничных 3D-монументов Паутины. */
export function buildWebwayMonumentMeshes() {
  const meshes = {};

  // 1. Врата в Паутину — легендарная психокостяная арка Аэльдари с бирюзово-золотым зеркалом
  {
    const m = new MeshBuilder();
    m.addFrustum({ y0: -0.18, y1: 0.0, r0: 0.95, r1: 0.76, segs: 12, col: IVORY, em: 0.08 });
    m.addFrustum({ y0: -0.02, y1: 0.08, r0: 0.82, r1: 0.74, segs: 12, col: GOLD, em: 0.22 });
    m.addPortalArch({ y: 0.16, rx: 0.74, ry: 1.12, thick: 0.13, col: BONE, em: 0.12 });
    m.addPortalArch({ y: 0.16, rx: 0.88, ry: 1.24, thick: 0.045, col: GOLD, em: 0.35 });
    // Внутренний светящийся портальный диск
    m.addCrystal({ y: 0.70, rx: 0.48, ry: 0.56, segs: 8, col: TEAL, em: 0.78 });
    // Верхний камень духа
    m.addCrystal({ y: 1.38, rx: 0.11, ry: 0.24, segs: 6, col: GOLD_HI, em: 0.85 });
    meshes.webwayGate = m.build();
  }

  // 2. Варп-разлом — разорванные психокостяные осколки вокруг тёмно-багрового вихря Имматериума
  {
    const m = new MeshBuilder();
    m.addSphere({ y: 0.55, r: 0.48, lat: 7, lon: 10, col: CRIMSON, em: 0.82 });
    m.addTorus({ y: 0.55, R: 0.78, r: 0.075, tiltX: 0.62, tiltZ: 0.35, col: VIOLET, em: 0.72 });
    m.addTorus({ y: 0.55, R: 0.94, r: 0.055, tiltX: -0.58, tiltZ: -0.42, col: CRIMSON, em: 0.68 });
    // 5 острых рваных шипов вокруг разлома
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      m.addFrustum({ x: Math.cos(a) * 0.72, y0: 0.0, y1: 1.05 + (i % 2) * 0.28, z: Math.sin(a) * 0.72, r0: 0.14, r1: 0, segs: 4, col: [0.36, 0.12, 0.24], em: 0.2 });
    }
    meshes.warpRift = m.build();
  }

  // 3. Дольменные врата — некронский обсидиановый монолит-арка с изумрудным ядром Гаусса
  {
    const m = new MeshBuilder();
    m.addFrustum({ y0: -0.16, y1: 0.04, r0: 0.96, r1: 0.82, segs: 4, rot: Math.PI / 4, col: OBSIDIAN, em: 0.05 });
    m.addBox({ x: -0.56, y: 0.62, z: 0, sx: 0.28, sy: 1.18, sz: 0.34, col: OBSIDIAN, em: 0.04 });
    m.addBox({ x: 0.56, y: 0.62, z: 0, sx: 0.28, sy: 1.18, sz: 0.34, col: OBSIDIAN, em: 0.04 });
    m.addBox({ x: 0, y: 1.24, z: 0, sx: 1.48, sy: 0.24, sz: 0.38, col: OBSIDIAN, em: 0.05 });
    // Изумрудный гаусс-кристалл внутри проёма и светящаяся руна сверху
    m.addCrystal({ y: 0.62, rx: 0.24, ry: 0.44, segs: 4, col: EMERALD, em: 0.95 });
    m.addBox({ x: 0, y: 1.24, z: 0.20, sx: 0.64, sy: 0.06, sz: 0.04, col: EMERALD, em: 0.95 });
    m.addBox({ x: 0, y: 1.24, z: -0.20, sx: 0.64, sy: 0.06, sz: 0.04, col: EMERALD, em: 0.95 });
    meshes.dolmenGate = m.build();
  }

  // 4. Нексус-зона — исполинский Золотой Собор-Астролябия с перекрещёнными кольцами и сияющим ядром
  {
    const m = new MeshBuilder();
    m.addFrustum({ y0: -0.22, y1: 0.02, r0: 1.15, r1: 0.96, segs: 16, col: BONE, em: 0.16 });
    m.addFrustum({ y0: 0.02, y1: 0.14, r0: 0.96, r1: 0.78, segs: 16, col: GOLD, em: 0.34 });
    m.addCrystal({ y: 0.78, rx: 0.34, ry: 0.62, segs: 8, col: GOLD_HI, em: 0.92 });
    m.addTorus({ y: 0.78, R: 0.88, r: 0.065, tiltX: 0.72, tiltZ: 0.20, col: GOLD_HI, em: 0.58 });
    m.addTorus({ y: 0.78, R: 1.06, r: 0.055, tiltX: -0.68, tiltZ: 0.82, col: BONE, em: 0.44 });
    m.addTorus({ y: 0.78, R: 1.20, r: 0.038, tiltX: 0.0, tiltZ: 0.0, col: TEAL, em: 0.66 });
    // 4 угловых лучевых шпиля
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      m.addFrustum({ x: Math.cos(a) * 0.82, y0: 0.10, y1: 0.92, z: Math.sin(a) * 0.82, r0: 0.09, r1: 0, segs: 5, col: BONE, em: 0.20 });
    }
    meshes.nexus = m.build();
  }

  // 5. Хаб Паутины — изящный эльдарский малый порт с ребристым куполом и маячным шпилем
  {
    const m = new MeshBuilder();
    m.addFrustum({ y0: -0.14, y1: 0.04, r0: 0.92, r1: 0.80, segs: 12, col: IVORY, em: 0.10 });
    m.addSphere({ y: 0.10, r: 0.60, lat: 6, lon: 12, col: BONE, em: 0.14 });
    m.addFrustum({ y0: 0.55, y1: 1.25, r0: 0.12, r1: 0, segs: 6, col: GOLD, em: 0.38 });
    m.addTorus({ y: 0.14, R: 0.86, r: 0.045, col: GOLD, em: 0.36 });
    meshes.hub = m.build();
  }

  // 6. Терминал Паутины — парящий бирюзовый рунный обелиск-кристалл с кольцом данных
  {
    const m = new MeshBuilder();
    m.addFrustum({ y0: -0.12, y1: 0.02, r0: 0.68, r1: 0.52, segs: 8, col: BONE, em: 0.12 });
    m.addCrystal({ y: 0.72, rx: 0.34, ry: 0.68, segs: 4, col: TEAL, em: 0.88 });
    m.addTorus({ y: 0.72, R: 0.68, r: 0.045, tiltX: 0.42, tiltZ: 0.25, col: GOLD_HI, em: 0.55 });
    meshes.terminal = m.build();
  }

  // 7. Карманное измерение — пленённая мини-звезда/суб-реальность в двойном орбитальном кольце
  {
    const m = new MeshBuilder();
    m.addSphere({ y: 0.64, r: 0.42, lat: 8, lon: 14, col: AMETHYST, em: 0.78 });
    m.addTorus({ y: 0.64, R: 0.82, r: 0.045, tiltX: 0.48, tiltZ: 0.22, col: GOLD_HI, em: 0.58 });
    m.addTorus({ y: 0.64, R: 1.06, r: 0.036, tiltX: -0.44, tiltZ: 0.52, col: BONE, em: 0.42 });
    // Пара крошечных карманных планет на орбите
    m.addSphere({ x: 0.80, y: 0.78, z: 0.18, r: 0.12, lat: 5, lon: 8, col: GOLD_HI, em: 0.5 });
    m.addSphere({ x: -0.92, y: 0.48, z: -0.35, r: 0.10, lat: 5, lon: 8, col: TEAL, em: 0.6 });
    meshes.pocket = m.build();
  }

  // 8. Город-порт Паутины — парящая многошпильная кристальная цитадель Аэльдари
  {
    const m = new MeshBuilder();
    m.addFrustum({ y0: -0.20, y1: 0.06, r0: 1.08, r1: 0.94, segs: 14, col: IVORY, em: 0.12 });
    m.addTorus({ y: 0.06, R: 1.04, r: 0.055, col: GOLD, em: 0.42 });
    // Центральная игла-цитадель
    m.addFrustum({ y0: 0.06, y1: 1.56, r0: 0.28, r1: 0, segs: 8, col: BONE, em: 0.22 });
    m.addCrystal({ y: 1.62, rx: 0.10, ry: 0.20, segs: 6, col: GOLD_HI, em: 0.86 });
    // 5 окружающих шпилей-башен
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const h = 0.82 + (i % 2) * 0.26;
      m.addFrustum({ x: Math.cos(a) * 0.58, y0: 0.04, y1: h, z: Math.sin(a) * 0.58, r0: 0.15, r1: 0, segs: 6, col: i % 2 ? BONE : GOLD, em: 0.20 });
    }
    meshes.city = m.build();
  }

  // 9. Особая территория (Великая Библиотека, Верфь, Порт и др.) — золотой священный реликвийный собор
  {
    const m = new MeshBuilder();
    m.addFrustum({ y0: -0.18, y1: 0.06, r0: 1.02, r1: 0.86, segs: 8, col: GOLD, em: 0.26 });
    m.addFrustum({ y0: 0.06, y1: 0.24, r0: 0.78, r1: 0.66, segs: 8, col: BONE, em: 0.18 });
    m.addPortalArch({ y: 0.22, rx: 0.72, ry: 1.04, thick: 0.09, col: GOLD_HI, em: 0.36 });
    m.addCrystal({ y: 0.78, rx: 0.28, ry: 0.46, segs: 6, col: [1.0, 0.92, 0.64], em: 0.88 });
    m.addTorus({ y: 0.84, R: 0.92, r: 0.04, tiltX: 0.24, col: GOLD_HI, em: 0.52 });
    meshes.special = m.build();
  }

  // 10. Развилка лабиринта (и замаскированный «?») — контрастный бронзово-золотой узел с бирюзовым кристаллом
  {
    const m = new MeshBuilder();
    m.addCrystal({ y: 0.28, rx: 0.36, ry: 0.44, segs: 6, col: TEAL, em: 0.82 });
    m.addTorus({ y: 0.28, R: 0.68, r: 0.085, col: [0.48, 0.32, 0.08], em: 0.14 });
    m.addTorus({ y: 0.28, R: 0.82, r: 0.045, tiltX: 0.65, col: GOLD_HI, em: 0.52 });
    meshes.junction = m.build();
  }

  // 11. Тупик (обрыв) — расколотая, оборванная психокостяная полуарка с багровым знаком обрыва
  {
    const m = new MeshBuilder();
    m.addFrustum({ y0: -0.12, y1: 0.04, r0: 0.72, r1: 0.60, segs: 8, col: IVORY, em: 0.08 });
    m.addPortalArch({ y: 0.12, rx: 0.60, ry: 0.92, thick: 0.11, segs: 9, arcStart: -0.1, arcEnd: Math.PI * 0.56, col: RUST, em: 0.26 });
    m.addCrystal({ y: 0.46, rx: 0.20, ry: 0.28, segs: 4, col: CRIMSON, em: 0.75 });
    meshes.deadEnd = m.build();
  }

  return meshes;
}
