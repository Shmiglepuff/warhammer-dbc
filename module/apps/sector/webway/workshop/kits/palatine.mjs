import { canopyPoint } from "./guilds.mjs";
// Close architecture, built in the same footprint and sharing the district vertex format.
// Angles run from the front (+Z) towards +X. A local frame lets the carver work on
// curved towers and straight galleries with the same pointed apertures.
import {
  iron,
  black,
  steel,
  slate,
  brass,
  gold,
  bone,
  wood,
  red,
  green,
  wine,
  ash,
  cold,
  glass,
  PI,
  TAU,
  sin,
  cos,
  sides,
  row,
  radial,
  polar,
  add,
  mix
} from "./form.mjs";
const alloy = (r, g, b) => ({ col: [r, g, b], mt: 1, em: 0 });
const coal = alloy(0.046, 0.052, 0.064),
  scale = alloy(0.122, 0.146, 0.172),
  lead = alloy(0.256, 0.269, 0.282),
  pewter = alloy(0.448, 0.438, 0.388),
  rust = alloy(0.322, 0.197, 0.133),
  umber = alloy(0.187, 0.137, 0.103),
  veined = alloy(0.107, 0.176, 0.168),
  fired = alloy(0.245, 0.128, 0.116);
const warm = { col: [0.762, 0.357, 0.141], mt: 5, em: 0.64 },
  low = { col: [0.361, 0.162, 0.083], mt: 5, em: 0.44 };
const patina = [scale, black, iron, scale, black, slate, lead, iron];
const frame =
  (x, y, z, a = 0) =>
  (u, v, t = 0) => [x + cos(a) * u + sin(a) * t, y + v, z - sin(a) * u + cos(a) * t];
const along =
  (p, x, y, z = 0) =>
  (u, v, t = 0) =>
    p(x + u, y + v, z + t);
const times = (n, f) => {
  for (let i = 0; i < n; i++) f(i);
};
const fade = (x, y, t) => x * (1 - t) + y * t;
const light = (b, i) =>
  b.k === "coven-spire" || b.k === "clinic" ? (i % 3 ? glass : cold) : i % 5 === 1 ? coal : i % 3 === 0 ? warm : low;

// A lancet arch is a pair of concave curves meeting at a cusp. The glazed
// recess, jamb, splayed reveal and the arris use separate normal directions.
function lancet(b, p, w, h, lit, grade = 1, metal = rust) {
  const N = grade ? 5 : 3,
    R = w * 0.5,
    spring = 0.581;
  const f = (t, r, s, q = 0) => p(s * R * r * (1 - t * t), h * (spring + (1 - spring) * r * t), w * q);
  const inn = grade ? 0.75 : 0.724;
  for (const s of sides) {
    const lower = (r, q) => p(s * R * r, 0, w * q);
    let a = lower(1, 0.016),
      m = lower(0.912, 0.132),
      c = lower(inn, 0.047);
    for (let i = 0; i <= N; i++) {
      const t = i / N,
        A = f(t, 1, s, 0.016),
        M = f(t, 0.912, s, 0.132),
        C = f(t, inn, s, 0.047);
      b.face(grade ? lead : iron, a, A, M, m);
      b.face(grade ? metal : scale, m, M, C, c);
      const Y = i ? h * (spring + ((1 - spring) * inn * (i - 1)) / N) : 0;
      const T = h * (spring + (1 - spring) * inn * t);
      b.face(coal, c, C, p(0, T, w * 0.047), p(0, Y, w * 0.047));
      a = A;
      m = M;
      c = C;
    }
  }
  const pane = (u, v, width, height, mat) => {
    const q = (x, y) => p(w * (u + x * width), h * (v + y * height), w * 0.055);
    b.face(mat, q(-0.5, 0), q(0.5, 0), q(0.5, 0.762), q(-0.5, 0.762));
    b.face(mat, q(-0.5, 0.762), q(0.5, 0.762), q(0, 1));
    if (grade === 2) for (const y of [0.23, 0.482]) b.line(q(-0.5, y), q(0.5, y), w * 0.016, black);
  };
  if (grade) {
    for (const s of sides) pane(s * 0.167, 0.094, 0.185, 0.564, lit);
    pane(0, 0.662, 0.127, 0.158, grade === 2 ? warm : lit);
    b.line(p(-R, 0.036 * h, 0.083 * w), p(R, 0.036 * h, 0.083 * w), w * 0.052, lead);
    if (grade === 2) {
      const Y = h * 0.678;
      for (const s of sides) {
        const profile = (t) => p(s * w * (0.311 - 0.283 * t * t), h * (0.461 + t * 0.239), w * 0.088);
        b.curve(profile, w * 0.026, pewter, 5, w * 0.014);
        b.pipe(
          [
            p(s * R, 0.009, 0.047 * w),
            p(s * R, h * 0.594, 0.047 * w),
            p(s * 0.41 * w, h * 0.821, 0.041 * w),
            p(0, h * 1.065, 0.044 * w)
          ],
          w * 0.026,
          metal,
          4,
          0.013 * w
        );
      }
      b.curve((t) => p(w * 0.123 * cos(t * TAU), Y + w * 0.151 * sin(t * TAU), w * 0.082), 0.016 * w, metal, 10);
    }
  } else pane(0, 0.117, 0.23, 0.651, lit);
}
// A forged strut sweeps a hollow, six-facet blade with a separate cutting edge.
// The local X axis is transverse to its curved spine, local Z runs along its chord.
function talon(b, p, h, r, bend, outset, mat = iron, N = 13, spoke = false) {
  const point = (t, u, l) => {
    const weight = Math.max(0.006, (1 - t) ** 0.81 * (0.671 + 0.37 * sin(PI * t)));
    const sweep = outset * sin(PI * t * 0.987) + bend * t * t;
    return p(u * r * weight, h * t, sweep + r * l * weight);
  };
  if (!b.fine) N = 5;
  const cross = b.fine ? [
    [-0.61, -0.68],
    [-0.54, 0.48],
    [-0.094, 1.42],
    [0.094, 1.42],
    [0.54, 0.48],
    [0.61, -0.68],
    [0, -1.057]
  ] : [[-.61,-.68],[0,1.42],[.61,-.68],[0,-1.057]];
  let base = cross.map(([u, l]) => point(0, u, l));
  for (let j = 1; j <= N; j++) {
    const A = cross.map(([u, l]) => point(j / N, u, l));
    for (let i = 0; i < A.length; i++) {
      const k = (i + 1) % A.length;
      const m = i === 2 ? pewter : i === 0 || i === 4 ? mat : i > 4 ? black : j === 2 ? rust : scale;
      b.face(m, base[i], base[k], A[k], A[i]);
    }
    base = A;
  }
  if (b.fine && spoke) for (const s of sides) b.curve((t) => point(t * 0.811, s * 0.583, -0.309), r * 0.062, brass, 10, r * 0.009);
}

function carvedShaft(b, x, y, z, r, h, grade, metal = iron, n = 8) {
  const R = (u, t) => [h * t, r * u];
  const levels = [
    [...R(1, 0)],
    [...R(0.998, 0.029), slate],
    [...R(0.914, 0.043), rust],
    [...R(0.898, 0.055), lead],
    [...R(0.788, 0.104), black],
    [...R(0.788, 0.334), metal],
    [...R(0.728, 0.351), coal],
    [...R(0.867, 0.369), steel],
    [...R(0.869, 0.388), scale],
    [...R(0.801, 0.397), rust],
    [...R(0.676, 0.421), coal],
    [...R(0.676, 0.634), metal],
    [...R(0.693, 0.649), lead],
    [...R(0.731, 0.657), black],
    [...R(0.727, 0.668), rust],
    [...R(0.577, 0.689), black],
    [...R(0.524, 0.742), metal],
    [...R(0.309, 0.816), black],
    [...R(0.185, 0.883), scale],
    [...R(0.077, 0.917), steel],
    [...R(0.029, 0.963), black],
    [...R(0.004, 1), pewter]
  ];
  if (!b.fine) {
    const rings = (grade ? [0,4,5,7,10,11,14,16,18,21] : [0,4,7,11,16,18,21]).map(i => levels[i]);
    b.turn(x, y, z, rings, metal, n, 1, PI / n, false);
    if (grade) radial(n, (a, i) => {
      const p = frame(x, y, z, a);
      const wall = 0.676 * r * cos(PI / n) + 0.003;
      b.face(light(b, i + b.v), p(-r * .04, h * .45, wall), p(r * .04, h * .45, wall),
        p(r * .04, h * .59, wall), p(-r * .04, h * .59, wall));
    });
    return;
  }
  b.turn(x, y, z, levels, metal, n, 1, PI / n, false);
  const pitch = cos(PI / n);
  radial(
    n,
    (a, i) => {
      const p = (u, t, q = 0) => frame(x, y, z, a)(u * r, t * h, q * r);
      const wall = (t, r0) => frame(...p(0, t, r0 * pitch + 0.002), a);
      const lit = light(b, i + b.v);
      const span = 2 * r * sin(PI / n);
      if (grade || i % 2 === 0) lancet(b, wall(0.439, 0.676), span * 0.521, h * 0.178, lit, grade > 1 ? 1 : 0);
      if (grade)
        lancet(b, wall(0.141, 0.788), span * 0.608, h * 0.18, light(b, i + 3), grade === 2 ? (i % 2 === 0 ? 2 : 1) : 0);
      const Q = frame(x, y, z, a + PI / n);
      if (grade > 0 || i % 2 === 0) {
        b.pipe(
          [
            [0.888, 0.036],
            [0.827, 0.162],
            [0.832, 0.341],
            [0.927, 0.377],
            [0.728, 0.43],
            [0.724, 0.616],
            [0.789, 0.671],
            [0.557, 0.743],
            [0.303, 0.841],
            [0.132, 0.93]
          ].map(([u, t]) => Q(0, t * h, u * r)),
          r * 0.058,
          i % 2 ? lead : black,
          grade === 2 ? 6 : 4,
          r * 0.007
        );
        if (grade > 0) {
          b.pipe(
            [
              Q(0, h * 0.227, r * 0.772),
              Q(0, h * 0.311, r * 0.936),
              Q(0, h * 0.428, r * 0.913),
              Q(0, h * 0.559, r * 0.701)
            ],
            r * 0.038,
            grade === 2 ? rust : steel,
            4,
            r * 0.019
          );
        }
      }
      if (grade === 2) {
        const mount = frame(...p(0, 0.503, 0.698), a);
        talon(b, mount, h * (i % 2 ? 0.387 : 0.441), r * 0.153, -r * 0.569, r * (i % 2 ? 0.066 : 0.312), metal, 9);
        if (i % 2 !== 0) b.jewel(...p(0, 0.396, 0.828), 0.038 * r, 0.044 * h, low, 0.671);
      }
    },
    0
  );
  if (grade === 2) {
    for (const [f, R] of [
      [0.377, 0.871],
      [0.651, 0.736],
      [0.703, 0.568],
      [0.87, 0.209]
    ])
      b.hoop(x, y + h * f, z, r * R, r * 0.018, f > 0.67 ? steel : brass, false, n * 2);
  }
}
// A high central doorway with its stone voussoirs, separate leaves, vertical
// hardware, oculus and a deep hood. The stair head meets the threshold.
function vestibule(b, x, y, z, w, h, ornate = true, angle = 0) {
  const p = frame(x, y, z, angle),
    q = (u, t, d = 0) => p(w * u, h * t, w * d);
  const metal = b.k === "coven-spire" ? bone : brass;
  const f = (s, t) => [s * (1 - t * t) * 0.493, 0.541 + t * 0.459];
  for (const s of sides) {
    if (!b.fine) {
      for (const [d, span, m] of [[.046, 1, lead], [.116, .746, metal]]) {
        const pts = [q(s * .493 * span, 0, d)];
        for (let i=0;i<=4;i++) {
          const [u,v] = f(s,i/4);
          pts.push(q(u * span, v * span, d));
        }
        b.pipe(pts, w * .028, m, 4, w * .016);
      }
    } else for (const [d, span, m] of [
      [0.046, 1, iron],
      [0.082, 0.919, lead],
      [0.13, 0.834, black],
      [0.116, 0.746, metal],
      [0.071, 0.701, coal]
    ]) {
      const point = ([u, v]) => q(u * span, v * span, d);
      const pts = [q(s * 0.493 * span, 0, d), ...Array.from({ length: 10 }, (_, i) => point(f(s, i / 9)))];
      b.pipe(pts, w * 0.029, m, 5, w * 0.016);
    }
    const door = [
      [0, 0],
      [0.351, 0],
      [0.351, 0.371],
      [0.283, 0.521],
      [0.18, 0.602],
      [0, 0.681]
    ];
    for (let i = 1; i < door.length - 1; i++) {
      const v = (j) => q(s * door[j][0], door[j][1], 0.05);
      b.face(i % 2 ? scale : black, v(0), v(i), v(i + 1));
    }
    if (!b.fine) {
      b.line(q(.562*s,.019,.132),q(.562*s,.799,.132),w*.08,iron,w*.012);
      b.jewel(...q(.563*s,.417,.218),w*.06,h*.109,warm);
      continue;
    }
    times(4, (i) => {
      const u = s * (0.051 + 0.081 * i);
      b.line(q(u, 0.016, 0.063), q(u, 0.63 - 0.029 * i * i, 0.063), w * 0.009, iron);
    });
    for (const t of [0.093, 0.311, 0.427]) b.line(q(s * 0.311, t, 0.071), q(s * 0.026, t, 0.071), w * 0.013, rust);
    b.jewel(...q(0.069 * s, 0.301, 0.096), 0.042 * w, h * 0.082, gold);
    if (ornate) {
      const pillar = q(0.562 * s, 0.019, 0.132);
      b.turn(
        ...pillar,
        [
          [0, 0.106 * w],
          [0.057 * h, 0.131 * w, rust],
          [0.093 * h, 0.066 * w, lead],
          [0.561 * h, 0.047 * w, iron],
          [0.589 * h, 0.081 * w, metal],
          [0.641 * h, 0.044 * w, scale],
          [0.799 * h, 0, lead]
        ],
        black,
        7
      );
      b.lantern(...q(0.563 * s, 0.417, 0.218), w * 0.06, h * 0.109, warm);
      b.line(q(0.555 * s, 0.462, 0.138), q(0.563 * s, 0.462, 0.228), w * 0.028, black);
    }
  }
  b.line(q(0, 0.018, 0.087), q(0, 0.623, 0.087), w * 0.011, brass);
  // A triangular hood covers the segment above the carved lintel.
  for (const s of sides) {
    b.face(scale, q(s * 0.592, 0.911, -0.289), q(s * 0.592, 0.911, 0.059), q(0, 1.176, 0.059), q(0, 1.176, -0.289));
    b.face(black, q(s * 0.592, 0.911, 0.059), q(0, 0.911, 0.059), q(0, 1.176, 0.059));
    b.line(q(s * 0.644, 0.873, 0.088), q(0, 1.186, 0.088), w * 0.034, lead, w * 0.019);
    b.line(q(s * 0.593, 0.879, 0.079), q(s * 0.526, 0.614, 0.158), w * 0.023, brass, 0.019);
  }
  b.jewel(...q(0, 1.185, 0.044), w * 0.041, h * 0.221, lead);
  const center = 0.777;
  if (b.fine) b.curve((t) => q(0.132 * sin(TAU * t), center + ((0.137 * w) / h) * cos(TAU * t), 0.148), w * 0.017, brass, 18);
  radial(6, (a) => {
    const pt = (t, s) => q(0.119 * t * sin(a + s), center + ((0.119 * t * w) / h) * cos(a + s), 0.14);
    b.face(warm, pt(0.24, 0), pt(0.621, -0.308), pt(1, 0), pt(0.621, 0.308));
  });
  b.jewel(...q(0, 0.936, 0.147), 0.039 * w, 0.127 * h, steel);
  if (ornate)
    times(7, (i) => {
      const u = i / 7;
      b.box(
        ...q(0, -0.013 - i * 0.024, 0.147 + u * 0.481),
        w * (1.233 + u * 0.231),
        h * 0.026,
        w * 0.127,
        i === 0 ? rust : iron,
        angle
      );
    });
}
// Multi-storey gallery with voussoirs, inset glass and finials on the parapet.
function gallery(b, x, y, z, a, length, h, n, grade, skin = slate, entrance = false) {
  const p = frame(x, y, z, a),
    span = length / n;
  if (!b.fine) {
    b.box(...p(0, .92*h, .025), length+.05, h*.07, .28, lead, a);
    row(n, (u, i) => {
      if (entrance && Math.abs(u) < .201) return;
      const window = (s,t,d) => p(u*length + s*span, h*t, d);
      for (const [r,d,m] of [[.35,.025,black],[.063,.033,light(b,i+b.v)]]) {
        b.face(m,window(-r,.15,d),window(r,.15,d),window(r,.64,d),window(-r,.64,d));
        b.face(m,window(-r,.64,d),window(r,.64,d),window(0,.83,d));
      }
    });
    return;
  }
  for (const [t, d, q, m] of [
    [0.018, 0.034, 0.157, black],
    [0.052, 0.032, 0.138, lead],
    [0.118, 0.015, 0.047, rust],
    [0.879, 0.021, 0.092, scale],
    [0.916, 0.049, 0.153, lead],
    [0.956, 0.023, 0.174, brass],
    [0.986, 0.031, 0.138, black]
  ]) {
    b.box(...p(0, t * h, 0.025), length + 0.051, q > 0 ? h * d : 0.01, q * 2, m, a);
  }
  row(n, (u, i) => {
    const U = u * length;
    if (entrance && Math.abs(u) < 0.201) return;
    const source = along(p, U, 0.156 * h, 0.016);
    const W = 0.732 * span;
    lancet(b, source, W, h * 0.673, light(b, i + b.v), grade, grade === 2 ? rust : iron);
    for (const s of sides) {
      const b0 = U + s * span * 0.44;
      b.pipe(
        [p(b0, 0.038 * h, 0.111), p(b0, 0.188 * h, 0.146), p(b0, 0.678 * h, 0.138), p(b0, 0.929 * h, 0.279)],
        span * 0.053,
        i % 2 ? skin : scale,
        5,
        span * 0.033
      );
      if (grade === 2) b.line(p(b0, 0.164 * h, 0.186), p(b0, 0.767 * h, 0.158), span * 0.018, brass);
    }
    if (grade === 2 && i % 2 === 0) {
      b.drum(...p(U, 0.941 * h, 0.154), span * 0.121, h * 0.171, lead, 5, 0.008);
      b.jewel(...p(U, 0.86 * h, 0.169), span * 0.043, 0.072 * h, low);
    }
  });
}

// Short arched viaducts, supported from beneath rather than isolated bands in the air.
function viaduct(b, A, B, w, arched = true) {
  if (!b.fine) return b.line(A,B,w*.43,slate);
  const dx = B[0] - A[0],
    dz = B[2] - A[2],
    d = Math.hypot(dx, dz);
  const p = (u, t, v = 0) => add(mix(A, B, t), [(u * dz) / d, v, (-u * dx) / d]);
  const q = (s, t) => p(s * w * 0.5, t, -w * (0.179 + 0.653 * (1 - sin(t * PI))));
  times(8, (i) => {
    const a = i / 8,
      c = (i + 1) / 8;
    b.face(i % 3 ? slate : iron, p(0.5 * w, a), p(-0.5 * w, a), p(-0.5 * w, c), p(0.5 * w, c));
    for (const s of sides) b.face(black, p(s * w * 0.5, a), q(s, a), q(s, c), p(s * w * 0.5, c));
  });
  for (const s of sides) {
    b.curve((t) => q(s, t), 0.048, lead, 8);
    b.line(p(s * w * 0.48, 0, 0.284), p(s * w * 0.48, 1, 0.284), 0.032, brass);
    row(8, (u) => b.line(p(s * w * 0.489, u + 0.5), p(s * w * 0.489, u + 0.5, 0.314), 0.02, iron));
    if (arched) b.curve((t) => p(s * w * 0.505, t, 0.201 + 0.61 * sin(PI * t)), 0.053, steel, 8);
  }
}
function standard(b, x, y, z, w, h, coat, a = 0) {
  const p = frame(x, y, z, a),
    q = (u, t) =>
      p(
        w * (u - 0.5 + 0.037 * sin(4 * t)),
        -h * t * (1 - 0.337 * Math.abs(2 * u - 1)),
        w * t * (0.093 * cos(11 * u + 3 * t) + 0.119 * sin(4 * t))
      );
  if (!b.fine) return b.cloth(x,y,z,w,h,coat,a);
  b.line(q(-0.13, 0), q(1.13, 0), w * 0.047, brass);
  times(8, (i) =>
    times(8, (j) => {
      const u = i / 8,
        t = j / 8;
      b.face(i === 0 || i === 7 ? rust : coat, q(u, t), q(u, t + 0.125), q(u + 0.125, t + 0.125), q(u + 0.125, t));
    })
  );
  for (const s of sides)
    b.curve((t) => add(q(0.5 + s * 0.174 * sin(PI * t), 0.171 + t * 0.316), [0, 0, 0.016]), w * 0.021, brass, 9);
}
// Both levels use the same plan, stair landing, doorway, roofs and tower axes.
// At a distance simplify cross sections and ornament, never move the wings.
function court(b) {
  const { w, d, h, k, v } = b;
  const palace = k === "archon-palace",
    temple = k === "cathedral";
  const skin = temple ? wine : v === 3 ? green : scale;
  const L = w * 0.644,
    Z = d * 0.587;
  const height = h * (temple ? 0.471 : 0.429);
  // A low polygonal podium and open stairs leave room for negative space between wings.
  b.turn(
    0,
    0,
    0,
    [
      [0, w * 0.488],
      [0.137, w * 0.496, slate],
      [0.243, w * 0.491, lead],
      [0.377, w * 0.468, scale],
      [0.436, w * 0.462, rust],
      [0.521, w * 0.456, iron]
    ],
    black,
    12,
    d / w,
    PI / 12
  );
  b.box(0, height * 0.5, 0, L, height, Z, skin);
  const N = palace ? 9 : 7,
    half = height * 0.5;
  for (const s of sides) {
    const front = s > 0,
      grade = palace ? (front ? 2 : 1) : 0;
    gallery(b, 0, 0.334, (s * Z) / 2, front ? 0 : PI, L, half - 0.33, N, grade, skin, front);
    gallery(b, 0, half, (s * Z) / 2, front ? 0 : PI, L, half, N, grade, skin, front);
    if (palace) gallery(b, s * L * 0.5, 0.414, 0, (s * PI) / 2, Z, height - 0.411, 6, 1, slate);
  }
  const entranceH = height * 0.834,
    entranceW = w * 0.226;
  b.box(0, height * 0.524, Z * 0.507, L * 0.314, height * 0.961, 0.621, black);
  vestibule(b, 0, entranceH * 0.157 + 0.164, Z * 0.5 + 0.336, entranceW, entranceH, true);
  if (palace)
    for (const e of sides) {
      standard(b, L * 0.247 * e, height * 0.926, Z * 0.5 + 0.285, w * 0.063, height * 0.621, v % 2 ? green : wine);
      b.lantern(L * 0.262 * e, height * 0.224, Z * 0.5 + 0.213, 0.155, 0.596, warm);
    }
  const spireCount = v === 2 ? 2 : 1;
  // Fluted roofs of the side aisles sweep into the upper nave. The valley
  // remains clear between the flying buttresses when viewed from above.
  for (const s of sides) {
    const shape = (u, t) => [s * (L * 0.498 - L * 0.313 * t), height + 0.049 + h * 0.088 * t * t, u * Z];
    if (!b.fine) {
      for (const [lo,hi] of [[0,.5],[.5,1]]) {
        b.face(scale,shape(-.5,lo),shape(-.5,hi),shape(.5,hi),shape(.5,lo));
      }
      continue;
    }
    row(11, (u, i) => {
      const a = u - 0.5 / 11,
        c = u + 0.5 / 11;
      times(5, (j) => {
        const lo = j / 5,
          hi = (j + 1) / 5;
        b.face(i % 3 ? scale : black, shape(a, lo), shape(a, hi), shape(c, hi), shape(c, lo));
      });
      b.curve((t) => shape(a, t), 0.043, i % 3 ? iron : lead, 4, 0.023);
    });
    for (const e of sides) {
      const Q = frame(s * L * 0.277, height - 0.112, e * Z * 0.477, (s * PI) / 2);
      talon(b, Q, h * 0.217, 0.183, -L * 0.123, 0.259, black, 8);
    }
    if (palace)
      for (const e of sides) {
        b.line(
          [s * L * 0.481, height + 0.132, e * Z * 0.483],
          [s * L * 0.126, height + h * 0.149, e * Z * 0.307],
          0.117,
          iron,
          0.043,
          5
        );
        b.pipe(
          [
            [s * L * 0.471, height + 0.17, e * Z * 0.473],
            [s * L * 0.323, height + 0.357, e * Z * 0.421],
            [s * L * 0.121, height + h * 0.179, e * Z * 0.306]
          ],
          0.042,
          rust
        );
      }
  }
  b.turn(
    0,
    height - 0.032,
    -d * 0.058,
    [
      [0, L * 0.327],
      [0.172, L * 0.348, steel],
      [0.326, L * 0.324, iron],
      [0.478, L * 0.306, rust],
      [0.89, L * 0.278, black]
    ],
    scale,
    12
  );
  if (palace && b.fine)
    radial(12, (a, i) => {
      const P = (t) => polar(a, L * (0.309 - 0.182 * t), height + 0.52 + t * h * 0.219, 0, -d * 0.058);
      b.pipe([P(0), add(P(0.5), [0, -0.321, 0]), P(1)], i % 2 ? 0.048 : 0.081, scale, 6, 0.023);
    });
  if (spireCount === 1)
    carvedShaft(b, 0, height * 0.882, -d * 0.058, w * 0.18, h - height * 0.882, palace ? 2 : 1, skin, 8);
  else
    for (const s of sides)
      carvedShaft(b, s * w * 0.118, height * 0.844, -d * 0.051, w * 0.117, h - height * 0.844, palace ? 1 : 0, skin, 7);
  // The inner court and upper transept are framed by four curving sabres.
  for (const s of sides) {
    const x = s * w * 0.387;
    for (const e of sides) {
      const big = e === -1;
      const z = e * d * 0.249,
        hh = h * ((big ? 0.739 : 0.617) + 0.027 * sin(v * 1.72 + e * 1.248));
      const r = w * (big ? 0.109 : 0.092);
      carvedShaft(b, x, 0.072, z, r, hh, palace ? 1 : 0, big ? slate : skin, 6);
      const tip = frame(x + s * r * 0.633, 0.437, z, (s * PI) / 2);
      talon(b, tip, hh * 0.879, r * 0.224, -r * 0.593, r * 0.391, skin, 12, palace);
      const spine = (t, u) => [
        x * (1 - 0.667 * t),
        hh * (0.416 + t * 0.555) - 0.193 * hh * sin(PI * t),
        z * (1 - 0.753 * t) + u
      ];
      b.curve((t) => spine(t, 0), 0.139, iron, b.fine ? 10 : 4, 0.072, b.fine ? 6 : 4);
      if (palace && b.fine) {
        b.curve((t) => spine(t, 0.123), 0.047, rust, 10, 0.018);
        b.curve((t) => add(spine(t, 0), [0, -0.382 * sin(PI * t), 0]), 0.038, steel, 10);
        row(5, (t) => b.line(spine(t + 0.5, 0), add(spine(t + 0.5, 0), [0, -0.382 * cos(PI * t), 0]), 0.026, brass));
        b.cloth(x, hh * 0.491, z + r * 0.856, 0.487, hh * 0.199, v % 2 ? green : red);
      }
    }
    viaduct(b, [x, height * 0.914, -d * 0.237], [x, height * 0.852, d * 0.224], w * 0.069, palace);
    if (palace) {
      const Y = height * 0.41;
      viaduct(b, [x, Y, -d * 0.214], [x, Y, d * 0.238], w * 0.11, false);
      row(3, (u, i) => {
        const Z = u * d * 0.38;
        carvedShaft(b, x, 0.112, Z, radius(i) * w, height * (i === 1 ? 1.147 : 0.849), 0, black, 5);
      });
    }
    const fan = frame(s * L * 0.163, height * 0.609, Z * 0.536, (PI / 2) * s);
    talon(b, fan, h * (v === 4 ? 0.354 : 0.419), 0.159, -w * 0.104, 0.746, iron, 13, palace);
    if (temple) b.cloth(s * w * 0.179, height * 0.862, Z * 0.553, 0.691, 2.733, red);
  }
  if (v === 4 || temple) {
    const y = height * 0.826,
      r = w * 0.132,
      z = Z * 0.613;
    b.hoop(0, y, z, r, 0.067, lead, true, 20);
    radial(9, (a) => b.line([0, y, z], [sin(a) * r, y + cos(a) * r, z], 0.029, rust));
  }
  if (v === 1 || v === 5) {
    for (const s of sides)
      carvedShaft(b, w * s * 0.162, height * 0.913, -d * 0.21, 0.641, 3.892, 0, b.v === 1 ? slate : lead, 6);
  }
  if (v === 3) {
    row(4, (u, i) => b.drum(u * L * 0.883, height, -Z * 0.37, 0.341, 2.783 + (i % 2), steel, 5, 0.008));
    b.hoop(0, height * 1.421, 0, w * 0.201, 0.043, brass, false, 18);
  }
  function radius(i) {
    return i === 1 ? 0.051 : 0.038;
  }
}

export function tower(b) {
  const { w, d, h, v, k } = b;
  if (k === "archon-palace" || k === "cathedral") return court(b);
  const watch = k === "watch",
    coven = k === "coven-spire",
    shrine = k === "shrine",
    twin = v === 2 && !watch;
  const skin = coven ? veined : shrine ? wine : patina[v];
  const r = w * 0.5,
    base = h * (watch ? 0.154 : 0.135),
    n = watch ? 8 : v % 2 ? 7 : 8;
  b.turn(
    0,
    0,
    0,
    [
      [0, r * 0.991],
      [0.17, r, lead],
      [0.268, r * 0.982, black],
      [0.345, r * 0.916, rust],
      [base * 0.744, r * 0.723, scale],
      [base * 0.911, r * 0.696, black],
      [base * 0.961, r * 0.723, steel],
      [base, r * 0.717, skin]
    ],
    slate,
    12,
    d / w,
    PI / 12
  );
  const start = base * 0.692;
  if (twin) {
    for (const s of sides) carvedShaft(b, s * r * 0.266, start, -0.257, r * 0.376, h - start, 1, skin, 7);
    viaduct(b, [-r * 0.241, h * 0.641, -0.157], [r * 0.241, h * 0.641, -0.157], 0.682);
  } else carvedShaft(b, 0, start, 0, r * (watch ? 0.716 : 0.577), h - start, 2, skin, n);
  // Ribbed two-storey entry gallery. Leave a gap for the doorway.
  const doorH = h * (watch ? 0.268 : 0.253),
    doorW = w * (watch ? 0.377 : 0.304);
  const sill = doorH * 0.168 + 0.047,
    z = w * 0.362;
  b.box(0, (sill + doorH) * 0.5, z - 0.43, doorW * 1.166, doorH + sill, 0.914, black);
  vestibule(b, 0, sill, z + 0.037, doorW, doorH, true);
  const f = watch ? 6 : 8;
  radial(
    f,
    (a, i) => {
      if (i === 0) return;
      const point = (u, t) => polar(a, r * u, h * t);
      const mount = frame(...point(0.741, 0.031), a);
      const reach = watch ? 0.549 : 0.712;
      talon(
        b,
        mount,
        h * (reach + 0.044 * cos(v + i * 2)),
        r * (watch ? 0.122 : 0.084),
        -r * 0.549,
        r * (watch ? 0.236 : 0.369),
        coven ? bone : skin,
        11,
        watch || i % 2 === 0
      );
      if (i % 2 !== 0) {
        const l = h * (0.301 + 0.057 * (1 + sin(v + i * 2.087)));
        carvedShaft(b, ...point(0.672, 0.036), r * (watch ? 0.173 : 0.208), l, 0, skin, 5);
        if (coven) {
          const p = point(0.837, 0.169);
          b.turn(
            ...p,
            [
              [0, 0.163],
              [0.562, 0.493, bone],
              [2.233, 0.472, glass],
              [2.672, 0.276, brass],
              [3.022, 0, black]
            ],
            iron,
            8
          );
          if (b.fine) for (const s of sides)
            b.curve(
              (t) => add(mount(0.451 * s, 0.29 * h + 2.139 * t, 0.23), [0, 0.591 * sin(t * PI), 0]),
              0.048,
              bone,
              6,
              0.019
            );
        }
      }
      if (b.fine && !watch) {
        const edge = (u, t) => polar(a + u, 0.477 * r + 0.337 * r * sin(t * PI), base + t * h * 0.341);
        b.curve((t) => edge(0.298 * t, t), 0.089, steel, 10, 0.022);
        b.curve((t) => edge(-0.298 * t, t), 0.059, rust, 10, 0.021);
      }
    },
    0
  );
  if (watch || v === 3 || v === 6) {
    const y = h * (watch ? 0.589 : 0.562);
    b.turn(
      0,
      y,
      0,
      [
        [0, r * 0.371],
        [0.283, r * 0.741, iron],
        [0.38, r * 0.827, black],
        [0.453, r * 0.826, rust],
        [0.489, r * 0.794, lead]
      ],
      black,
      12
    );
    if (b.fine) b.hoop(0, y + 0.808, 0, r * 0.778, 0.029, brass, false, 16);
    if (b.fine) radial(16, (a, i) => {
      const p = (t, u) => polar(a, r * u, y + t);
      b.line(p(0.421, 0.774), p(0.91, 0.776), 0.037, steel, 0.017);
      if (i % 2 === 0) b.line(p(0.421, 0.711), p(-0.414, 0.341), 0.062, scale, 0.031);
      if (i % 4 === 0) b.lantern(...p(0.471, 0.789), 0.093, 0.372);
    });
  }
  if (v === 4 || v === 7 || shrine) b.hoop(0, h * 0.591, -w * 0.193, r * 0.762, 0.059, shrine ? brass : lead, true, 24);
  if (v === 1 || v === 5)
    for (const s of sides) standard(b, s * r * 0.438, base * 0.833 + h * 0.227, z, 0.557, h * 0.163, wine);
}
// Inhabited blocks retain their asymmetric setbacks. Cut galleries into the
// two blank return walls, following exactly the floor and offset of each storey.
export function fineStreet(b) {
  const { w, h, d, k, v } = b;
  const shack = k === "shack",
    factory = k === "factory",
    hall = k === "wych-hall",
    lab = k === "clinic",
    ruin = k === "ruin";
  const floors = shack ? 1 : factory || hall || lab ? 2 : 3 + (v % 2);
  const main = h * (factory ? 0.694 : shack ? 0.861 : 0.76),
    slab = main / floors;
  if (ruin) return;
  times(floors, (l) => {
    const y = slab * l,
      offset = ((v % 3) - 1) * l * 0.154,
      half = w * (0.91 - 0.052 * l) * 0.5,
      depth = d * (0.886 - l * 0.017);
    for (const s of sides) {
      gallery(
        b,
        offset + s * half,
        y,
        0,
        (s * PI) / 2,
        depth,
        slab,
        shack ? 3 : factory ? 6 : 5,
        l === 0 ? 1 : 0,
        lab ? veined : scale
      );
      const p = frame(offset + s * (half - 0.131), y, depth * 0.506);
      b.turn(
        ...p(0, 0, 0.087),
        [
          [0, 0.159],
          [0.119, 0.182, lead],
          [0.231, 0.107, brass],
          [slab * 0.76, 0.084, iron],
          [slab * 0.92, 0.174, lead],
          [slab, 0.166, scale]
        ],
        black,
        6
      );
      const n = shack ? 3 : factory ? 7 : 5;
      const span = (2 * half) / n;
      const face = frame(offset, y, s * depth * 0.5, s < 0 ? PI : 0);
      row(n, (u, i) => {
        if (s > 0 && !l && i === (n - 1) / 2) return;
        const x = u * half * 2;
        const grade = !l && s > 0 && (hall || lab || factory) ? 2 : s > 0 || !l ? 1 : 0;
        const opening = along(face, x, slab * 0.15, 0.016);
        const trim = hall ? brass : lab ? bone : shack ? wood : steel;
        lancet(b, opening, span * 0.627, slab * 0.665, light(b, l + i + v), grade, trim);
        if (grade) {
          for (const e of sides) {
            const post = (t, q) => face(x + e * span * 0.414, slab * t, q);
            b.pipe([post(0.018, 0.103), post(0.284, 0.087), post(0.759, 0.074), post(0.931, 0.138)], 0.042, trim, 4, 0.03);
            b.line(post(0.703, 0.074), face(x, slab * 0.846, 0.131), 0.028, scale);
          }
          b.jewel(...face(x, slab * 0.854, 0.134), span * 0.056, slab * 0.093, trim);
        }
      });
    }
  });
  vestibule(b, 0, slab * 0.141, d * 0.46, w * (shack ? 0.251 : 0.203), slab * 0.792, hall || lab || factory);
  if (hall || lab) {
    for (const s of sides) {
      const x = s * w * 0.321;
      carvedShaft(b, x, main * 0.792, -d * 0.322, w * 0.077, h * 0.368, 0, lab ? veined : wine, 6);
      talon(b, frame(x, 0.163, d * 0.462, (s * PI) / 2), main * 0.952, 0.185, -0.321, 0.763, lab ? bone : lead, 10);
      standard(b, x, main * 0.83, d * 0.531, 0.771, slab * 0.726, hall ? red : green);
    }
  } else if (factory) {
    row(3, (u, i) => {
      const x = u * w * 0.924;
      b.turn(
        x,
        main,
        -d * 0.171,
        [
          [0, 0.452],
          [0.31, 0.514, lead],
          [0.49, 0.409, black],
          [h * (0.152 + 0.048 * (i % 2)), 0.347, iron],
          [h * (0.177 + 0.048 * (i % 2)), 0.471, rust]
        ],
        scale,
        9
      );
      for (const s of sides)
        b.pipe(
          [
            [x + s * 0.231, main + 0.751, -d * 0.171],
            [x + s * 0.593, main + 0.643, -d * 0.14],
            [x + s * 0.748, main + 0.236, d * 0.166],
            [x + s * 0.847, main + 0.078, d * 0.247]
          ],
          0.082,
          steel,
          6
        );
    });
  } else {
    if (!shack && v % 2 === 0) b.cloth(-w * 0.283, main * 0.811, d * 0.551, 0.641, 1.719, green);
  }
}
export function fineMarket(b) {
  const { w, h, d, k, v } = b;
  const stall = k === "stall",
    pavilion = k === "pavilion";
  const n = stall ? 3 : 6 + (v % 3);
  const ridge = (x, q) => canopyPoint(b, x, q);
  for (const s of sides) {
    const z = s * d * 0.427;
    for (const e of sides) {
      b.turn(
        e * w * 0.441,
        0,
        z,
        [
          [0, w * 0.04],
          [0.176, w * 0.044, rust],
          [0.266, w * 0.021, lead],
          [h * 0.689, w * 0.018, iron],
          [h * 0.779, w * 0.041, brass],
          [h * 0.844, w * 0.027, scale]
        ],
        iron,
        6
      );
      b.line([e * w * 0.441, h * 0.489, z], [e * w * 0.236, h * 0.819, z], 0.05, steel, 0.037);
    }
    row(n, (u, i) => {
      b.curve((t) => ridge(u + 0.5 / n, t * s), (0.024 * w) / 4, i % 2 ? rust : brass, 5);
      if (i % 2 !== 0) {
        const at = ridge(u, s);
        const mount = [w * u, h * 0.665, s * d * 0.413];
        b.line(at, mount, 0.017, brass);
        b.lantern(w * u, h * 0.561, s * d * 0.413, 0.09, h * 0.104, light(b, i));
      }
      if (s === 1 && !pavilion && i % 2 === 0) {
        const x = u * w * 0.849;
        b.drum(x, 0.131, d * 0.141, 0.166, 0.417, wood, 7, 0.139);
        b.hoop(x, 0.484, d * 0.141, 0.151, 0.023, brass, false, 8);
      }
    });
  }
  if (pavilion) {
    for (const s of sides)
      for (const e of sides) {
        const p = frame(s * w * 0.437, h * 0.51, e * d * 0.426, (s * PI) / 2);
        talon(b, p, h * 0.581, 0.179, -w * 0.132, 0.411, scale, 8);
        b.cloth(...p(0, h * 0.22, 0.113), 0.681, 1.31, wine, (s * PI) / 2);
      }
  }
}
