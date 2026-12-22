// Secondary city structures are generated in world units around the archetype's existing dock.
// Ribbons and curved structural tubes share their vertices along the sweep. The flat facets of
// the older towers remain sharp, and all supplemental work stays in the three existing batches.
import { palette } from "./mesh.mjs";
const { onyx, plate, steel, edge, brass, gold, ash, wine, liver, marrow, bone, oil, lamp, fire, jade, mirror } = palette;
const { sin, cos, PI } = Math,
  TAU = 2 * PI;
const add = (a, b) => a.map((v, i) => v + b[i]),
  sub = (a, b) => a.map((v, i) => v - b[i]),
  mul = (a, n) => a.map((v) => v * n);
const unit = (v) => mul(v, 1 / (Math.hypot(...v) || 1));
const cross = ([x, y, z], [X, Y, Z]) => [y * Z - z * Y, z * X - x * Z, x * Y - y * X];
const mix = (a, b, t) => add(a, mul(sub(b, a), t));
const up = [0, 1, 0];
const polar = (a, r, y) => [cos(a) * r, y, sin(a) * r];
const circle = (n, f, phase = 0) => {
  for (let i = 0; i < n; i++) f((TAU * i) / n + phase, i);
};
const lift = (p, h) => [p[0], p[1] + h, p[2]];
const arc =
  (a, b, h = 0) =>
  (t) =>
    lift(mix(a, b, t), 4 * h * t * (1 - t));
const ragged = (i) => 0.5 + 0.5 * sin(i * 435.192 + 0.37);

export function architecture(mesh, { turn, arch }) {
  const { name: key, lod, scale } = mesh;
  const face = (a, b, c, d, mat) => mesh.face([a, b, c, d], mat);
  // A continuous narrow tube, twisted only by parallel transport of its local cross-section.
  // A small radius at the tip avoids duplicate vertices at tapered ends.
  function tube(at, R, col, spans = 7, sides = 5, flute = 0) {
    const n = lod ? Math.max(2, Math.round(spans * 0.45)) : spans,
      count = lod ? 3 : sides;
    const p = mesh.parts[col[3] || 0],
      textured = !lod && p === mesh.parts[0];
    let prev = null,
      normal = null,
      last = null,
      distance = 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        P = at(t),
        T = unit(sub(at(Math.min(1, t + 0.002)), at(Math.max(0, t - 0.002))));
      if (!normal) normal = Math.abs(T[1]) < 0.98 ? up : [1, 0, 0];
      const B = unit(cross(T, normal));
      normal = unit(cross(B, T));
      const rad = Math.max(0.005, typeof R === "number" ? R : R(t));
      const start = p.pos.length / 3,
        ring = [];
      if (last) distance += Math.hypot(...sub(P, last));
      for (let j = 0; j < count; j++) {
        const a = (TAU * j) / count,
          s = 1 + (j % 2 ? flute : 0);
        const N = add(mul(normal, cos(a)), mul(B, sin(a)));
        const v = add(P, mul(N, rad * s));
        p.pos.push(...mul(v, 1 / scale));
        p.normal.push(...N);
        const val = 0.82 + 0.14 * cos(a) + 0.045 * sin(t * 24);
        p.color.push(Math.round(col[0] * val), Math.round(col[1] * val), Math.round(col[2] * val), 255);
        if (textured) {
          p.uv.push(distance * 0.34, sin(a) * rad * 0.7);
          p.tan.push(...T, -1);
        }
        ring.push(start + j);
      }
      if (prev)
        for (let k = 0; k < count; k++) {
          const k2 = (k + 1) % count;
          p.idx.push(prev[k], prev[k2], ring[k2], prev[k], ring[k2], ring[k]);
        }
      prev = ring;
      last = P;
    }
  }
  // Distressed split pennants. A physical rolled selvedge frames the oblique cloth;
  // their projection is kept inside the silhouette of the supporting towers.
  function standard(anchor, angle, width, length, torn = false) {
    const at = (u, t) => {
      const end = 1 - 0.31 * (1 - Math.abs(2 * u - 1)) - (torn ? 0.16 * Math.abs(sin(11 * u)) : 0);
      return add(
        anchor,
        add(
          polar(angle, 0.13 * t + width * (0.11 * sin(t * 5 + u * 7) + 0.33 * t * t), -length * t * end),
          polar(angle + PI / 2, width * (u - 0.5) + 0.188 * t * t, 0)
        )
      );
    };
    if (lod) {
      face(at(0, 0), at(0, 1), at(0.5, 1), at(0.5, 0), wine);
      face(at(0.5, 0), at(0.5, 1), at(1, 1), at(1, 0), wine);
      return;
    }
    tube((t) => at(t, 0), 0.044, gold, 6, 5);
    for (let j = 0; j < 7; j++)
      for (let i = 0; i < 8; i++) {
        const u = i / 8,
          v = (i + 1) / 8,
          a = j / 7,
          b = (j + 1) / 7;
        face(at(u, a), at(u, b), at(v, b), at(v, a), i % 4 ? wine : liver);
      }
    for (const e of [0, 1]) tube((t) => at(e, t), 0.015, brass, 7, 4);
    for (const s of [-1, 1]) {
      const q = (t, k) => add(at(0.5 + s * 0.22 * sin(PI * t) + k, 0.115 + t * 0.51), polar(angle, 0.024, 0));
      for (let i = 0; i < 6; i++) face(q(i / 6, 0), q(i / 6, 0.036), q((i + 1) / 6, 0.036), q((i + 1) / 6, 0), gold);
    }
  }
  // A bridge has a thin deep-web floor, rail fillets and a suspended second load path.
  function viaduct(A, B, w, sag, braced = true) {
    const lateral = unit(cross(up, sub(B, A)));
    const point = (t, e = 0, y = 0) => lift(add(arc(A, B, -sag)(t), mul(lateral, e * w)), y);
    const count = lod ? 3 : 7;
    for (let j = 0; j < count; j++) {
      const a = j / count,
        b = (j + 1) / count;
      face(point(a, -1), point(a, 1), point(b, 1), point(b, -1), j % 2 ? plate : steel);
      for (const e of [-1, 1]) {
        face(point(a, e), point(b, e), point(b, e, -0.125), point(a, e, -0.125), j % 2 ? brass : onyx);
        if (!lod && braced) {
          const upper = (t) => point(t, e, 0.14);
          const lower = (t) => point(t, e, -0.14 - 0.45 * sag * sin(PI * t));
          face(point(a, e, -0.073), lower(b), lift(lower(b), -0.042), point(a, e, -0.115), edge);
          face(point(b, e, -0.08), lower(a), lift(lower(a), -0.042), point(b, e, -0.122), brass);
          tube(arc(point(a, e), upper(a)), 0.021, brass, 1, 3);
        }
      }
    }
    if (!lod)
      for (const e of [-1, 1]) {
        tube((t) => point(t, e, 0.14), 0.021, edge, 7, 3);
        if (braced) tube((t) => point(t, e, -0.14 - 0.45 * sag * sin(PI * t)), 0.036, steel, 7, 4);
      }
  }
  // Buttressed balcony. Each side narrows into a needle above a lit, recessed front.
  function chapel(A, a, H, W, c, lit = true) {
    const P = (r, h, s = 0) =>
      add(
        A,
        polar(a, r * W, h * H).map((v, i) => v + [-sin(a) * s * W, 0, cos(a) * s * W][i])
      );
    const shape = [
      [-0.12, 0.025, 0.02],
      [0, 0.91, 0.29],
      [0.07, 1, 0.43],
      [0.38, 0.96, 0.53],
      [0.44, 1, 0.65],
      [0.49, 0.89, 0.54],
      [0.73, 0.62, 0.22],
      [1, 0.02, -0.18]
    ];
    for (let i = 1; i < shape.length; i++) {
      const [t, w, r] = shape[i - 1],
        [u, v, k] = shape[i];
      const shade = i === 2 ? brass : i === 4 ? edge : i === 5 ? gold : c;
      face(P(r, t, -w), P(r, t, w), P(k, u, v), P(k, u, -v), shade);
      for (const e of [-1, 1])
        face(P(r, t, w * e), P(-0.68, t, w * e * 0.82), P(-0.77, u, v * e * 0.82), P(k, u, v * e), i % 2 ? onyx : plate);
      face(P(-0.68, t, -w * 0.82), P(-0.68, t, w * 0.82), P(-0.77, u, v * 0.82), P(-0.77, u, -v * 0.82), onyx);
    }
    if (lit) {
      const glow = c === wine ? fire : lamp;
      for (const k of lod ? [0] : [-0.48, 0, 0.48]) {
        const d = lod ? 0.39 : 0.124;
        face(
          P(0.47, 0.115, k - d),
          P(0.55, 0.35, k - d * 0.62),
          P(0.55, 0.35, k + d * 0.62),
          P(0.47, 0.115, k + d),
          glow
        );
        mesh.face([P(0.55, 0.35, k - d * 0.62), P(0.58, 0.418, k), P(0.55, 0.35, k + d * 0.62)], glow);
      }
    }
    if (!lod)
      for (const e of [-1, 1]) {
        tube(
          (t) => P(0.68 - 0.35 * t * t, 0.06 + t * 0.71, e * (0.98 - 0.43 * t * t)),
          (t) => W * (0.114 - 0.109 * t),
          brass,
          6,
          4
        );
      }
  }
  function boulevard(r, h, n, d, mat = plate) {
    circle(
      n,
      (a, i) => {
        const g = TAU / n,
          b = a + g;
        const anchor = (q) => polar(q, r, h + 0.19 * sin(3 * q));
        const p = anchor(a);
        const H = d * (1 + 0.29 * sin(i * 8.6));
        viaduct(p, anchor(b), 0.21, d * 0.09, !lod && i % 2 === 0);
        chapel(lift(p, -0.34 * H), a, H, 0.38, mat, i % 4 !== 1);
        if (lod) return;
        tube(arc(lift(p, -H * 0.22), polar(a, r * 0.61, 0.12), -0.39), (t) => 0.112 - 0.061 * t, onyx, 5, 4);
        tube(arc(lift(p, H * 0.26), lift(anchor(b), d * 0.2), -0.45), 0.035, steel, 8, 4);
        if (i % 2 === 0) viaduct(p, polar(a + 0.3, r * 0.48, h + 0.19), 0.17, 0.23, false);
      },
      PI / n
    );
  }
  // Independent balconies puncture the major front. The slanting joint breaks
  // the radial symmetry of aristocratic districts seen from a high camera.
  function highCity(r, h, n) {
    boulevard(r * 0.93, h * 0.239, n, Math.min(h * 0.36, 4.52));
    circle(n, (a, i) => {
      const top = polar(a + 0.22, r * 0.65, h * (0.42 + 0.2 * ragged(i)));
      const foot = polar(a, r * 0.85, 0.14);
      if (i % 2 === 0) {
        const end = polar(a - 0.43, r * 0.13, h * 0.674);
        standard(polar(a + 0.035, r * 0.97, h * 0.234), a, 0.67, Math.min(2.94, h * 0.182));
        tube(
          (t) => mix(mix(foot, polar(a - 0.24, r * 1.12, h * 0.58), t), mix(top, end, t), t),
          (t) => 0.19 * (1 - t * 0.86),
          edge,
          12,
          6
        );
        if (!lod) viaduct(top, polar(a + TAU / n + 0.13, r * 0.65, h * (0.42 + 0.2 * ragged(i + 1))), 0.17, 0.39);
      }
      if (lod) return;
      const side = polar(a + 0.32, r * 0.46, h * 0.13);
      chapel(side, a, h * 0.38, 0.44, onyx);
      chapel(lift(top, -h * 0.13), a, h * 0.24, 0.34, i % 3 ? steel : brass);
      tube(arc(top, polar(a - 0.28, 0.16, h * 0.72), -h * 0.17), 0.044, brass, 12, 4);
      const pier = polar(a, r * 0.91, h * 0.24);
      for (const e of [-1, 1])
        tube(arc(pier, polar(a + (e * TAU) / n, r * 0.91, h * 0.24), -h * (e < 0 ? 0.08 : 0.14)), 0.031, steel, 11, 4);
    });
  }
  function arena(r, h, n) {
    // Concertina of raised seating. Each bench has a riser and a visible tread.
    if (!lod) {
      for (let i = 0; i < 7; i++) {
        const radius = r * (0.403 + i * 0.063),
          y = 0.49 + ((h - 0.14) * i) / 7;
        turn(
          [0, y, 0],
          [
            [0, radius],
            [(h - 0.1) / 7, radius, i % 2 ? ash : wine],
            [(h - 0.1) / 7, radius + r * 0.057, plate]
          ],
          32
        );
        // Narrow tier openings and groups of aisle lamps. Their spacing follows the riser.
        circle(64, (a, j) => {
          if (j % 8 === 0) return;
          const q = (w, v) => polar(a + w, radius * 0.987, y + v * ((h - 0.1) / 7));
          face(q(-0.031, 0.22), q(-0.031, 0.82), q(0.031, 0.82), q(0.031, 0.22), j % 8 === 1 && i % 2 ? lamp : onyx);
        });
      }
      // Grating above the lift at the centre of the pit.
      const G = r * 0.24;
      turn(
        [0, 0.36, 0],
        [
          [0, G],
          [0.08, G, brass],
          [0.11, G * 0.93, gold],
          [0.12, 0.01, onyx]
        ],
        24
      );
      for (let i = -6; i <= 6; i++) {
        const z = (G * i) / 7,
          b = Math.sqrt(G * G - z * z);
        face([-b, 0.495, z - 0.033], [-b, 0.495, z + 0.033], [b, 0.495, z + 0.033], [b, 0.495, z - 0.033], steel);
      }
    }
    circle(
      n,
      (a, i) => {
        const p = polar(a, r * 0.98, h + 0.23);
        const q = polar(a + TAU / n, r * 0.98, h + 0.23);
        if (i % 2 === 0) {
          standard(lift(p, 0.57), a, r * 0.137, h * 0.73, true);
          const edgeR = polar(a, r * 0.685, h + 2.17);
          tube(
            (t) => add(mix(p, edgeR, t), polar(a, 0.69 * sin(t * PI), 0.45 * sin(t * PI))),
            (t) => 0.184 - 0.159 * t,
            brass,
            10,
            6
          );
          if (!lod) {
            const tip = polar(a + 0.19, r * 0.7, h + 1.79);
            mesh.face([p, tip, edgeR], wine);
            tube(arc(edgeR, tip, -0.22), 0.036, edge, 7, 4);
          }
        }
        tube(arc(lift(p, 1.34), lift(q, 1.34), -0.95), 0.038, steel, 8, 4);
        if (lod) return;
        if (i % 4 === 1) {
          // Noble boxes suspended above the stands, with a folded canopy and outer rail.
          const point = (k, t, h0) => polar(a + k * 0.139, r * t, h + h0);
          face(point(-1, 0.625, 0.36), point(-1, 0.97, 0.36), point(1, 0.97, 0.36), point(1, 0.625, 0.36), brass);
          for (let j = -4; j < 4; j++) {
            const awning = (k) => point(k, 0.63, 1.58 + 0.18 * cos(k * TAU));
            face(
              awning(j / 4),
              awning((j + 1) / 4),
              point((j + 1) / 4, 0.985, 2.1),
              point(j / 4, 0.985, 2.1),
              j % 2 ? liver : wine
            );
            const P = point(j / 4, 0.63, 0.36);
            tube(arc(P, lift(P, 0.29)), 0.025, brass, 1, 4);
          }
          for (const e of [-1, 1]) {
            tube(arc(point(e, 0.63, 0.36), point(e, 0.63, 1.8)), 0.048, gold, 2, 5);
            tube(arc(point(e, 0.63, 0.36), point(e, 0.83, -0.66)), 0.085, steel, 3, 4);
          }
          tube((t) => point(t * 2 - 1, 0.63, 0.65), 0.034, edge, 7, 4);
        }
        chapel(polar(a, r * 0.956, h * 0.57), a, h * 0.52, 0.31, onyx);
        const aisle = polar(a, r * 0.42, 0.61);
        for (const s of [-1, 1]) {
          const f = lift(polar(a + s * 0.025, r * 0.881, h + 0.31), 0.08);
          tube(arc(aisle, f), 0.043, gold, 2, 4);
          tube(arc(f, polar(a + s * 0.14, r * 0.952, h + 0.68), 0.26), 0.056, brass, 4, 4);
        }
        if (i % 2 === 0) arch([0, h + 0.25, 0], a, r * 0.89, 1.47, 0.56, brass);
      },
      PI / n
    );
  }
  function vivarium(r, h, n, ossuary) {
    // Crescent ribs spring from a shared keel and curl into paired seed vats.
    const last = ossuary ? marrow : steel;
    circle(
      n,
      (a, i) => {
        const y = h * (0.31 + 0.37 * ragged(i)),
          p = polar(a, r * 0.81, y);
        const tendril = (t) => polar(a + 0.35 * sin(t * PI), r * (0.39 + 0.51 * sin(PI * t * 0.84)), 0.12 + y * t);
        tube(tendril, (t) => 0.047 + 0.15 * (1 - t) ** 0.52, last, 14, 7, 0.16);
        if (!lod) {
          const col = i % 3 ? bone : marrow;
          for (let j = 0; j < 4; j++) {
            const k = (j + 1) * 0.172;
            const start = tendril(k);
            const end = polar(a + 0.81, r * 0.52, y * k + 1.04);
            tube(
              (t) => add(mix(start, end, t), polar(a + 0.23, 0.55 * sin(t * PI), 0.51 * sin(t * PI))),
              (t) => 0.117 * (1 - 0.89 * t),
              col,
              7,
              5
            );
          }
          tube((t) => polar(a - 0.53 * t, r * (0.83 - 0.51 * t), y - 0.26 - 0.71 * sin(t * PI)), 0.057, wine, 8, 5);
        }
        const size = 0.32 + 0.14 * (i % 2);
        const ph = ossuary ? 1.32 : 1.88;
        tube(
          (t) => lift(p, (t - 0.5) * ph),
          (t) => size * Math.pow(0.002 + sin(PI * t), 0.55),
          i % 2 ? (ossuary ? bone : jade) : wine,
          9,
          8,
          0.08
        );
        if (!lod) {
          for (const s of [-1, 1])
            tube(
              (t) => add(lift(p, (t - 0.5) * ph), polar(a + s * 1.27, size * 1.15 * sin(t * PI) ** 0.54, 0)),
              0.047,
              brass,
              9,
              4
            );
          for (const yy of [-0.38, 0.27]) {
            turn(
              lift(p, yy),
              [
                [0, size * 1.08],
                [0.07, size * 1.13, gold],
                [0.13, size * 1.09, brass]
              ],
              8
            );
          }
        }
      },
      0.12
    );
    if (!lod) boulevard(r * 0.88, 1.14, 6, 2.38, ossuary ? marrow : oil);
  }

  // Bone-white pointed cranes. The rotating upper arms have nested housings,
  // a hanging hook and a second tension line anchored at the rear trunnion.
  function crane(a, r, h, l, dir = 1) {
    const p = (u, v, q = 0) => add(polar(a, r + u, v), polar(a + PI / 2, q, 0));
    const base = p(0, 0.1),
      pivot = p(0, h),
      top = p(-0.35, h * 1.35);
    const head = p(l, h * 1.16, 0.41 * dir),
      counter = p(-0.83, h + 0.09, -0.27 * dir);
    tube(arc(base, pivot), (t) => 0.21 - 0.11 * t, plate, 3, 7);
    tube(arc(pivot, top), 0.081, steel, 2, 5);
    tube(
      (t) => lift(mix(counter, head, t), 0.38 * sin(t * PI)),
      (t) => 0.21 - 0.128 * t,
      brass,
      7,
      5
    );
    tube(arc(top, head, -0.06), 0.033, edge, 5, 4);
    if (lod) return;
    tube(arc(counter, top), 0.04, edge, 3, 4);
    tube(arc(p(-0.52, 0.04), pivot), 0.074, steel, 3, 5);
    const hook = lift(head, -h * 0.64);
    for (const s of [-1, 1]) {
      tube(arc(head, add(hook, polar(a + PI / 2, s * 0.06, 0))), 0.02, edge, 1, 4);
      tube((t) => add(hook, polar(a, s * 0.142 * sin(PI * t), -0.3 * t)), 0.036, brass, 6, 5);
    }
    turn(
      base,
      [
        [0.06, 0.53],
        [0.26, 0.46, steel],
        [0.36, 0.41, brass],
        [0.56, 0.31, plate]
      ],
      8
    );
    turn(
      lift(pivot, -0.23),
      [
        [0, 0.27],
        [0.33, 0.27, onyx],
        [0.407, 0.33, gold],
        [0.45, 0.31, steel]
      ],
      8
    );
    // Paired winding drums, captive cables and six-spoke ratchets.
    for (const sign of [-1, 1]) {
      const drum = (q, k = 0.24, d = 0.27) => p(k * cos(q), h + k * sin(q), d * sign);
      tube((t) => drum(0, 0, 0.1 + 0.23 * t), 0.142, onyx, 2, 8);
      tube((t) => drum(t * TAU), 0.036, brass, 18, 4);
      circle(6, (q) => {
        tube((t) => drum(q, 0.05 + 0.194 * t), 0.033, steel, 1, 4);
        const Q = drum(q, 0.29);
        mesh.face([drum(q), Q, drum(q + 0.29)], brass);
      });
      tube(arc(drum(0.5 * PI), head, -0.14), 0.018, ash, 6, 4);
    }
  }
  function harbour() {
    const high = key === "obsidian_starport";
    const n = high ? 8 : 4;
    if (high) boulevard(3.8, 3.83, 6, 3.28);
    else boulevard(3.39, 1.51, 5, 2.4);
    circle(n, (a, i) => {
      const l = i % 2 ? 6.75 : 8.31;
      const p = (r, y, q) => add(polar(a, r, y), polar(a + PI / 2, q, 0));
      const y = high ? 4.6 : 2.7;
      const P = p(1.43, y, 0),
        D = p(l, 1.2, 0);
      if (i % 2 !== 0) crane(a, 4.81, high ? 4.47 : 3.72, 1.75, i % 3 ? -1 : 1);
      if (lod) return;
      // Open portals at the end of the slips. Back faces and hinges remain visible from beneath.
      arch([0, 1.12, 0], a, l * 0.685, 1.22, 0.84, steel);
      viaduct(p(2.46, 0.21, 0), D, 0.37, 0.09, false);
      for (const s of [-1, 1]) {
        const root = p(2.31, y - 0.11, 0.47 * s),
          tip = p(l * 0.823, 1.16, s * 0.51);
        tube(arc(root, tip, -0.62), 0.031, steel, 8, 4);
        tube(arc(p(l - 0.63, 0.94, s * 0.46), p(4.01, -0.33, 0), -0.35), 0.098, onyx, 4, 5);
        if (i % 2 === 0)
          for (let k = 0; k < 4; k++) {
            const q = lift(arc(root, tip, -0.62)((k + 1) / 6), 0.04);
            tube(arc(q, lift(q, -0.57)), 0.034, brass, 2, 4);
          }
      }
      if (i % 2 === 0) tube(arc(P, p(l - 0.1, 1.23, 0), -0.88), 0.044, gold, 9, 5);
    });
  }
  function portal() {
    const blood = key === "khaines_gate",
      shades = key === "aelindrach_rift";
    const r = blood ? 5.5 : 4.26;
    const meridian = (t, m, z) => [cos(t) * m, r + 1 + 1.12 * m * sin(t), z];
    const count = shades ? 9 : blood ? 16 : 12;
    circle(count, (a, i) => {
      const p = (f, z = 0) => meridian(a + f * 0.42, r * (1.025 + 0.085 * sin(f * PI)), z);
      const left = p(0, -0.17),
        right = p(1, -0.12);
      if (shades && !(i % 3)) return;
      tube(
        (t) => p(t, 0.39 * sin(PI * t)),
        (t) => 0.028 + 0.099 * sin(PI * t),
        shades ? mirror : brass,
        8,
        5
      );
      if (lod) return;
      const nail = meridian(a + 0.13, r * (i % 3 ? 1.09 : 1.16), 0.49);
      for (const q of [-1, 1]) {
        const base = meridian(a, r * 0.84, q * 0.42);
        tube((t) => mix(mix(base, nail, t), mix(nail, right, t), t), 0.067, shades ? steel : gold, 8, 5);
        tube(arc(base, left), 0.097, onyx, 3, 4);
      }
      tube(
        (t) => meridian(a + 0.124, r * 1.035, 0.13 + 0.62 * t),
        (t) => 0.131 * (1 - 0.956 * t),
        i % 4 ? brass : fire,
        5,
        5
      );
    });
    for (const e of [-1, 1]) {
      const ca = e > 0 ? 0 : PI;
      chapel([e * r, 0.1, 1.27], ca + 0.57, r * 1.49, 0.62, onyx);
      if (!lod)
        for (const z of [-1, 1]) {
          const start = [e * 0.58 * r, 0.18, z * 1.4];
          tube(
            (t) => lift(mix(start, [e * r, 1.4 * r, z * 0.43], t), 1.6 * sin(t * PI)),
            (t) => 0.22 - 0.18 * t,
            steel,
            9,
            6
          );
          if (blood)
            tube(
              (t) => lift(mix([e * r, 1.63 * r, z * 0.44], [0.04, 2.18 * r, z * 0.12], t), -1.6 * sin(t * PI)),
              0.054,
              brass,
              9,
              6
            );
        }
    }
  }
  function canyon() {
    // Broken stone teeth and canted platforms lean into the fissure.
    circle(9, (a, i) => {
      const p = polar(a, 3.57, 0.14),
        z = 2.14 + ragged(i) * 3.11;
      chapel(p, a, z, 0.6, wine, i % 2 === 0);
      tube(
        (t) => polar(a + 0.16 * t, 3.92 - 0.77 * t, z * t + 1.81 * sin(t * PI)),
        (t) => 0.19 - 0.16 * t,
        ash,
        7,
        4
      );
      if (lod) return;
      const end = polar(a + 0.41, 3.42, z * 0.73);
      viaduct(lift(p, z * 0.45), end, 0.19, 0.23, false);
      tube(
        (t) => polar(a + t * 0.51 + sin(t * PI) * 0.17, 3.96 - 2.31 * t, z * 0.7 - t * 1.15),
        (t) => 0.15 - 0.135 * t,
        steel,
        9,
        4
      );
    });
  }
  function shore() {
    for (const e of [-1, 1]) {
      const p = (t, h, r = 0) => [t, h, sin(t * 0.67) * 0.71 + e * (1.27 + r)];
      const path = (t, h, z) => p(t * 11.54 - 5.77, h, z);
      tube((t) => path(t, 1.09, 0), 0.052, steel, 22, 4);
      if (!lod) tube((t) => path(t, 0.86, -0.25), 0.095, jade, 24, 7);
      for (let j = 0; j < 7; j++) {
        const x = -5.4 + j * 1.75;
        const H = 1.81 + ragged(j * e) * 1.3;
        const head = p(x, H, 0.46);
        tube(arc(p(x, 0.56), head), 0.052, edge, 2, 4);
        if (j < 6) tube(arc(head, p(x + 1.75, 1.81 + ragged((j + 1) * e) * 1.3, 0.46), -0.58), 0.034, brass, 6, 4);
        if (lod) continue;
        turn(
          head,
          [
            [0, 0.14],
            [0.26, 0.17, lamp],
            [0.33, 0.23, brass],
            [0.69, 0.01, steel]
          ],
          6
        );
        // Vent pipes open over the water. A dark inner annulus reads as an actual outlet.
        tube((t) => p(x, 0.18 + 1.43 * (1 - t) ** 1.44, 0.52 - 1.12 * t), 0.161, oil, 9, 6);
        tube((t) => p(x, 0.15 + 0.17 * t, -0.55), 0.199, brass, 2, 8);
      }
    }
  }
  function workshop() {
    // Tangled power feeds between adjacent furnaces rather than a separate ring around each.
    circle(7, (a, i) => {
      const p = polar(a, 2.6, 0.18),
        q = polar(a + TAU / 7, 2.6, 0.18);
      const h = 4.07 + 0.91 * ragged(i);
      tube((t) => lift(mix(p, q, t), h - 0.91 * sin(PI * t)), 0.13, brass, 10, 6);
      if (lod) return;
      const raise = (t) => lift(add(p, polar(a + t * 0.82, 1.17, 0)), 0.01 + 5 * t);
      tube(raise, 0.14, plate, 9, 6);
      for (let j = 1; j < 6; j++) tube((t) => raise(j / 7 + 0.029 * t), 0.19, j % 2 ? brass : oil, 2, 6);
    });
    boulevard(4.23, 1.81, 8, 2.13, ash);
  }
  function court() {
    // Triangular light wells punctuate the otherwise dark lower streets.
    const forge = key === "null_city_enclave",
      bazaar = key === "slave_promenade";
    const r = forge ? 4.95 : 4.27;
    circle(7, (a, i) => {
      const p = polar(a, r, 1.52 + 0.48 * ragged(i)),
        q = polar(a + TAU / 7, r, 1.52 + 0.48 * ragged(i + 1));
      const B = polar(a + 0.22, 2.6, 2.32 + 0.79 * ragged(i));
      if (bazaar || i % 2 === 0) viaduct(p, q, 0.26, 0.38);
      if (i % 2 === 0) viaduct(p, B, 0.18, 0.079, false);
      if (lod) return;
      if (bazaar) {
        const apex = lift(B, 0.68);
        for (let j = 0; j < 5; j++) {
          const Q = (t) => lift(mix(p, q, t), -0.29 * sin(PI * t) + 0.64);
          mesh.face([Q(j / 5), Q((j + 1) / 5), apex], j % 2 ? brass : wine);
          tube(arc(Q(j / 5), apex), 0.039, edge, 2, 3);
        }
      } else {
        const R = lift(p, 1.63 + ragged(i) * 0.79);
        tube(arc(p, R), 0.076, steel, 2, 4);
        tube(arc(R, lift(q, 1.37), -0.83), 0.022, steel, 7, 4);
        if (forge) {
          const Q = lift(B, 0.61);
          tube(arc(Q, R), 0.061, ash, 5, 3);
          turn(
            Q,
            [
              [0, 0.32],
              [0.36, 0.29, plate],
              [0.48, 0.24, brass],
              [0.61, 0.12, fire]
            ],
            5
          );
        }
      }
    });
  }
  switch (key) {
    case "black_heart_citadel":
      highCity(5.43, 19.42, 10);
      if (!lod) {
        boulevard(3.19, 10.03, 7, 3.8, onyx);
        circle(8, (a, i) => {
          const root = polar(a, 2.6, 10),
            tip = polar(a + 0.31, 1.81, 18.42);
          tube(
            (t) => lift(add(mix(root, tip, t), polar(a, 1.84 * sin(PI * t), 0)), 0.72 * sin(PI * t)),
            (t) => 0.182 - 0.142 * t,
            brass,
            12,
            6
          );
          if (i % 2) viaduct(root, polar(a - PI / 4, 2.32, 10), 0.17, 0.23, false);
        });
      }
      break;
    case "kabal_spire":
      highCity(3.27, 14.4, 6);
      break;
    case "inverted_spire":
      highCity(3.34, 11.38, 6);
      circle(5, (a) =>
        tube(
          (t) => polar(a + 0.73 * t, 3.23 - 2.38 * t, 6.21 + 6.46 * t),
          (t) => 0.09 - 0.048 * t,
          steel,
          10,
          5
        )
      );
      break;
    case "scourge_aerie":
      highCity(2.88, 14, 5);
      break;
    case "incubus_shrine":
      highCity(3.42, 11.1, 7);
      break;
    case "archon_bastion":
      highCity(4.33, 10.42, 8);
      if (!lod) circle(4, (a) => arch([0, 3.67, 0], a, 3.47, 3.99, 1.35, brass));
      break;
    case "foundations_monument":
      boulevard(3.52, 2.49, 13, 1.89, ash);
      if (!lod)
        circle(4, (a) => {
          const f = (t) => polar(a, 1.38 - 0.41 * t, 2.31 + t * 7.7);
          tube(f, 0.076, brass, 6, 5);
          for (let i = 1; i < 8; i++)
            tube(
              (t) => polar(a + (t - 0.5) * 0.51, 1.36 - 0.04 * i, 2.56 + i * 0.84 + 0.25 * sin(PI * t)),
              0.057,
              gold,
              8,
              4
            );
        });
      break;
    case "grand_crucibael":
      arena(6.25, 3.3, 16);
      break;
    case "spire_pit_arena":
      arena(4.6, 6, 10);
      break;
    case "skyboard_coliseum":
      boulevard(4.47, 1.79, 7, 2.22, steel);
      // Transverse tie bars follow the pitched track rather than the portal deck.
      circle(lod ? 10 : 24, (a, i) => {
        const A = 5.5 * cos(a),
          B = 5.5 * 1.12 * sin(a) * cos(1.54);
        const track = (t) => [A * cos(t) - B * sin(t), 5 + 5.5 * 1.12 * sin(a) * sin(1.54), A * sin(t) + B * cos(t)];
        if (Math.abs(A) > 1.4) tube((t) => track(t * 0.8 - 0.4), i % 4 ? 0.049 : 0.096, brass, 5, 4);
      });
      break;
    case "coven_glass_spire":
      vivarium(4.08, 13.3, 8, false);
      break;
    case "anatomical_opera":
      vivarium(4.21, 10, 7, false);
      break;
    case "flesh_tower":
      vivarium(4.19, 11, 8, false);
      break;
    case "bone_pits":
      vivarium(4.95, 6.9, 8, true);
      break;
    case "webway_gate":
    case "khaines_gate":
    case "aelindrach_rift":
      portal();
      break;
    case "dysjunction_chasm":
      canyon();
      break;
    case "obsidian_starport":
    case "vertinex_hangar":
      harbour();
      break;
    case "subrealm_island":
      boulevard(5.41, 1.49, 9, 2.68);
      break;
    case "pandaimon":
      for (const side of [0, PI]) crane(side + PI / 2, 4.43, 5.63, 1.65);
      boulevard(5.34, 2.19, 8, 2.46);
      break;
    case "carmine":
      for (const e of [-1, 1]) {
        const A = [e * 3.4, 5.38, 0],
          B = [e * 3.4, 3.47, 0];
        for (const z of [-1, 1]) {
          const P = [e * 3.44, 2.04, z * 2.08];
          viaduct(B, P, 0.28, 0.21);
          tube(arc(A, P, -0.47), 0.043, brass, 7, 4);
          chapel(lift(P, -1.34), (z * PI) / 2, 3.1, 0.38, wine);
        }
        if (!lod) crane(e > 0 ? 0.02 : PI, 4.51, 4.61, 2.06);
      }
      break;
    case "river":
      shore();
      break;
    case "marches":
      boulevard(3.8, 1.02, 6, 1.78, marrow);
      if (!lod)
        circle(6, (a) =>
          tube(
            (t) => polar(a + 0.23 * t, 4.41 - 0.68 * t, 1 + 2.44 * t),
            (t) => 0.143 - 0.139 * t,
            marrow,
            9,
            6
          )
        );
      break;
    case "old_city":
      workshop();
      break;
    case "null_city_enclave":
    case "sprawls_ruin":
    case "iconoclast_mound":
    case "slave_promenade":
      court();
      break;
    default:
      throw Error("No district architecture for " + key);
  }
}
