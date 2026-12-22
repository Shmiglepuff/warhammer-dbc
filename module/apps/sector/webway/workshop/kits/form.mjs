// Small indexed surfaces for the district editor. Faces are flat for dressed stone,
// continuous along wrought rails. No per-object texture or scene data is retained.
import { shadeMetal } from "./visibility.mjs";
import { chamfer, rolledProfile } from "./metalwork.mjs";
import { DioramaMeshBuilder, DIORAMA_VERT_STRIDE as STRIDE } from "../../webway-diorama-meshes.mjs";
const metal = (r, g, b, mt = 1, em = 0) => ({ col: [r, g, b], mt, em });
export const iron = metal(0.215, 0.247, 0.277),
  black = metal(0.091, 0.109, 0.137),
  steel = metal(0.38, 0.41, 0.429),
  slate = metal(0.164, 0.176, 0.201, 3),
  brass = metal(0.439, 0.275, 0.153),
  gold = metal(0.592, 0.418, 0.22),
  bone = metal(0.579, 0.493, 0.385, 2),
  wood = metal(0.25, 0.173, 0.123, 3),
  red = metal(0.267, 0.069, 0.081, 2),
  green = metal(0.095, 0.217, 0.216),
  wine = metal(0.169, 0.063, 0.078),
  ash = metal(0.345, 0.339, 0.319, 3),
  window = metal(0.936, 0.485, 0.194, 5, 0.82),
  blood = metal(0.736, 0.129, 0.072, 5, 0.65),
  cold = metal(0.27, 0.625, 0.573, 5, 0.62),
  violet = metal(0.397, 0.311, 0.543, 5, 0.53),
  glass = metal(0.156, 0.333, 0.32, 4, 0.09),
  white = metal(0.785, 0.716, 0.537, 5, 0.43);
export const { PI, sin, cos } = Math,
  TAU = 2 * PI,
  sides = [-1, 1];
export const radial = (n, f, start = 0) => {
  for (let i = 0; i < n; i++) f(start + (i * TAU) / n, i);
};
export const row = (n, f) => {
  for (let i = 0; i < n; i++) f((i + 0.5) / n - 0.5, i);
};
export const polar = (a, r, y, x = 0, z = 0) => [x + sin(a) * r, y, z + cos(a) * r];
export const mix = (p, q, t) => p.map((v, i) => v * (1 - t) + q[i] * t);
export const add = (p, q) => p.map((v, i) => v + q[i]);
const sub = (p, q) => p.map((v, i) => v - q[i]);
const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];
const unit = (p) => {
  const n = Math.hypot(...p);
  return n < 1e-10 ? null : p.map((v) => v / n);
};
const tilt = (x, y, z, a = 0) => [x * cos(a) + z * sin(a), y, z * cos(a) - x * sin(a)];
export class Form extends DioramaMeshBuilder {
  constructor({ item, key, variant }, fine = false) {
    super();
    this.fine = fine;
    this.w = item.width;
    this.h = item.height;
    this.d = item.depth;
    this.k = key;
    this.v = variant;
    this.trim = [brass, steel, gold, iron, bone, brass, green, wine][variant % 8];
    this.light = [window, window, blood, cold, window, violet, white, blood][variant % 8];
  }
  vertex(p, n, m) {
    const idx = this.verts.length / STRIDE;
    const shade = m.mt === 5 ? 1 : 0.92 + 0.075 * n[1] + 0.034 * sin(p[0] * 2.7 + p[2] * 1.3 + p[1] * 3.2);
    this.verts.push(...p, ...n, m.col[0] * shade, m.col[1] * shade, m.col[2] * shade, m.em, m.mt);
    return idx;
  }
  face(m, a, b, c, d) {
    const n = unit(cross(sub(b, a), sub(c, a)));
    if (!n) {
      if (d) this.face(m, a, c, d);
      return;
    }
    const start = this.vertex(a, n, m);
    this.vertex(b, n, m);
    this.vertex(c, n, m);
    this.idx.push(start, start + 1, start + 2);
    if (d && unit(cross(sub(c, a), sub(d, a)))) this.idx.push(start, start + 2, this.vertex(d, n, m));
  }
  _pushQuad(a, b, c, d, m) {
    this.face(m, a, b, c, d);
  }
  _pushTri(a, b, c, m) {
    this.face(m, a, b, c);
  }
  box(x, y, z, w, h, d, m = iron, a = 0, rx = 0, rz = 0) {
    if (this.fine && m.mt !== 5 && Math.min(w,h,d) > .017) return chamfer(this,x,y,z,w,h,d,m,a,rx,rz);
    this.addBox({ x, y, z, sx: w, sy: h, sz: d, mat: m, ry: a, rx, rz });
  }
  // Extrude the table of (height, radius, incoming material) in ascending order.
  turn(x, y, z, levels, m = iron, n = 8, depth = 1, angle = 0, cap = true) {
    if (this.fine && n >= 7 && (levels.length <= 3 || ["barrel","lamp","brazier","pump","engine","crane","fountain","pipe"].includes(this.k))) {
      if (n >= 8) n *= 2;
      levels = rolledProfile(levels);
    }
    let prev;
    for (let i = 0; i < levels.length; i++) {
      const [dy, r, mat = m] = levels[i];
      const ring = [];
      radial(n, (a) => ring.push([x + r * sin(a), y + dy, z + r * depth * cos(a)]), angle);
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n;
        if (prev) this.face(mat, prev[k], prev[j], ring[j], ring[k]);
        if (cap && r > 0 && (i === 0 || i === levels.length - 1)) {
          if (i === 0) this.face(mat, [x, y + dy, z], ring[j], ring[k]);
          else this.face(mat, [x, y + dy, z], ring[k], ring[j]);
        }
      }
      prev = ring;
    }
  }
  drum(x, y, z, r, h, m = iron, n = 8, top = r, depth = 1) {
    this.turn(
      x,
      y,
      z,
      [
        [0, r],
        [h, top]
      ],
      m,
      n,
      depth
    );
  }
  jewel(x, y, z, r, h, m = window, depth = 1) {
    this.turn(
      x,
      y,
      z,
      [
        [-h / 2, 0],
        [0, r],
        [h / 2, 0]
      ],
      m,
      5,
      depth
    );
  }
  // Transport the orthogonal frame around bends instead of resetting at verticals.
  pipe(points, r, m = iron, n = 4, end = r) {
    if (this.fine && r>.033 && n<=6) n+=2;
    let prev = null,
      normal;
    for (let i = 0; i < points.length; i++) {
      const p = points[i],
        t = i / (points.length - 1);
      const T = unit(sub(points[Math.min(i + 1, points.length - 1)], points[Math.max(0, i - 1)]));
      if (!T) continue;
      const B = (normal && unit(cross(T, normal))) || unit(cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
      normal = cross(B, T);
      const size = Math.max(0.001, r * (1 - t) + end * t),
        start = this.verts.length / STRIDE;
      radial(n, (a) => {
        const N = normal.map((v, k) => v * cos(a) + B[k] * sin(a));
        this.vertex(
          p.map((v, k) => v + N[k] * size),
          N,
          m
        );
      });
      if (prev !== null)
        for (let k = 0; k < n; k++) {
          const j = (k + 1) % n;
          this.idx.push(prev + k, prev + j, start + j, prev + k, start + j, start + k);
        }
      prev = start;
    }
  }
  line(a, b, r, m = iron, end = r, n = 4) {
    this.pipe([a, b], r, m, n, end);
  }
  curve(f, r, m = iron, count = 7, end = r, n = 4) {
    this.pipe(
      Array.from({ length: (this.fine ? count*2 : count) + 1 }, (_, i) => f(i / (this.fine ? count*2 : count))),
      r,
      m,
      n,
      end
    );
  }
  hoop(x, y, z, r, t, m = brass, vertical = false, n = 14, depth = 1) {
    this.curve(
      (u) => [
        x + sin(u * TAU) * r,
        y + (vertical ? cos(u * TAU) * r * depth : 0),
        z + (vertical ? 0 : cos(u * TAU) * r * depth)
      ],
      t,
      m,
      n
    );
  }
  // Chamfered armour, inset with vertical light slits and an overhanging cornice.
  lantern(x, y, z, r, h, m = this.light) {
    if (this.fine) {
      // Blackened tracery keeps the glass legible even in direct light.
      const panes = { ...m, col: m.col.map((v,i)=>v*[.89,.71,.64][i]), em:m.em*.86 };
      const legs = 6;
      this.turn(x, y, z, [
        [0,r*.69],[h*.065,r,brass],[h*.11,r,black],[h*.16,r*.74,steel],
        [h*.22,r*.76,brass],[h*.67,r*.76,panes],[h*.72,r*.99,black],
        [h*.76,r,brass],[h*.8,r*.89,iron],[h*.91,r*.33,black],[h*.937,r*.31,brass],[h,0,steel]
      ],iron,legs);
      radial(legs, a=>{
        const pt=(t,s,u=0)=>polar(a+u,r*s,y+t*h,x,z);
        this.pipe([pt(.09,1),pt(.22,.848),pt(.68,.864),pt(.753,1.02),pt(.936,.315)],r*.079,black,4,r*.048);
        for(const s of sides) this.line(pt(.458,.813),pt(.666,.755,s*PI/6),r*.039,brass,r*.029);
      });
      return;
    }
    this.turn(
      x,
      y,
      z,
      [
        [0, r],
        [h * 0.18, r * 0.82, brass],
        [h * 0.74, r * 0.84, m],
        [h * 0.81, r, iron],
        [h, 0, black]
      ],
      iron,
      5
    );
  }
  blade(x, y, z, w, h, m = iron, a = 0, depth = 0.1) {
    const pt = (s, t, l = 0) => add([x, y, z], tilt(s * w, t * h, l * depth, a));
    const profile = [
      [0, 0],
      [0.5, 0.14],
      [0.83, 0.41],
      [0.69, 0.67],
      [0, 1],
      [-0.08, 0.12]
    ];
    if (w < 0) profile.reverse();
    const front = profile.map(([u, v]) => pt(u, v, 0.5)),
      back = profile.map(([u, v]) => pt(u, v, -0.5));
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      this.face(i === 2 ? this.trim : m, back[i], back[j], front[j], front[i]);
      this.face(m, front[i], front[j], pt(0.29, 0.38, 1.3));
      this.face(black, back[j], back[i], pt(0.29, 0.38, -1.3));
    }
  }
  cloth(x, y, z, w, h, m, a = 0) {
    const pt = (u, v) =>
      add([x, y, z], tilt(w * (u - 0.5), -v * h * (1 - 0.18 * Math.abs(2 * u - 1)), 0.092 * w * sin(7 * u + v) * v, a));
    for (let i = 0; i < 6; i++) {
      const u = i / 6,
        r = (i + 1) / 6;
      this.face(i === 0 || i === 5 ? brass : m, pt(u, 0), pt(u, 1), pt(r, 1), pt(r, 0));
    }
    this.line(pt(0, 0), pt(1, 0), 0.04 * w, brass);
    const mid = pt(0.5, 0.4);
    this.jewel(...mid, w * 0.093, h * 0.31, brass);
  }
  arch(x, y, z, w, h, m = iron, thickness = 0.11) {
    for (const s of sides) {
      this.pipe(
        [
          [x + (s * w) / 2, y, z],
          [x + (s * w) / 2, y + h * 0.54, z],
          [x + s * w * 0.42, y + h * 0.72, z],
          [x + s * w * 0.25, y + h * 0.85, z],
          [x, y + h, z]
        ],
        thickness,
        m,
        5,
        thickness * 0.64
      );
    }
  }
  // Exact bounds simplify snapping, picking and placement even for asymmetric pieces.
  finish() {
    const lo = [Infinity, Infinity, Infinity],
      hi = lo.map((v) => -v);
    for (let i = 0; i < this.verts.length; i += STRIDE)
      for (let j = 0; j < 3; j++) {
        const c = this.verts[i + j];
        lo[j] = Math.min(lo[j], c);
        hi[j] = Math.max(hi[j], c);
      }
    const size = [this.w, this.h, this.d],
      scale = size.map((v, j) => v / (hi[j] - lo[j]));
    for (let i = 0; i < this.verts.length; i += STRIDE) {
      let mag = 0;
      for (let j = 0; j < 3; j++) {
        this.verts[i + j] = (this.verts[i + j] - lo[j]) * scale[j] - (j === 1 ? 0 : size[j] / 2);
        this.verts[i + 3 + j] /= scale[j];
        mag += this.verts[i + 3 + j] ** 2;
      }
      mag = Math.sqrt(mag);
      for (let j = 3; j < 6; j++) this.verts[i + j] /= mag;
    }
    const mesh = super.finish();
    return this.fine ? shadeMetal(mesh, STRIDE) : mesh;
  }
}
