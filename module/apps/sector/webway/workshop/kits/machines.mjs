import {
  iron,
  black,
  steel,
  slate,
  brass,
  wood,
  red,
  green,
  wine,
  window,
  PI,
  sin,
  cos,
  sides,
  row,
  radial,
  polar,
  add
} from "./form.mjs";
import { wheel, winch, pier, hull, sailcloth, dynamos, conduit } from "./shipyard.mjs";
function pulley(b, x, y, z, r, n = 6, m = brass) {
  if(b.fine)wheel(b,x,y,z,r,n,m);
  b.hoop(x, y, z, r, r * 0.084, m, true, n * 2);
  b.line([x, y, z - r * 0.211], [x, y, z + r * 0.211], r * 0.23, iron, r * 0.23, 7);
  radial(n, (a, i) => {
    const p = (r0) => [x + sin(a) * r * r0, y + cos(a) * r * r0, z];
    b.line(p(0.13), p(1), r * 0.062, steel);
    b.box(...p(1.043), r * 0.164, r * 0.256, r * 0.187, i % 2 ? m : iron, 0, 0, -a);
  });
}
function crane(b) {
  winch(b);
  const { w, h, d, v, trim, light } = b;
  const y = h * 0.553;
  b.turn(
    0,
    0,
    -1.03,
    [
      [0, 1.52],
      [0.264, 1.43],
      [0.37, 1.474, trim],
      [y * 0.86, 0.527, iron],
      [y * 0.94, 0.794, trim],
      [y, 0.672, black]
    ],
    slate,
    8
  );
  for (const s of sides) {
    const x = s * 1.167;
    b.pipe(
      [
        [x, 0.197, -1.778],
        [s * 0.69, y * 0.76, -1.719],
        [s * 0.34, y * 1.517, -1.713]
      ],
      0.138,
      steel,
      5,
      0.082
    );
    b.line([x, 0.197, -1.778], [s * 0.46, y * 0.69, -0.673], 0.164, iron, 0.096);
  }
  if (v === 1 || v === 4) pulley(b, 0, y, -0.149, 0.896, 8, trim);
  if (v === 2 || v === 4) b.box(0, y, -1.232, 2.34, 1.265, 1.261, iron);
  if (v === 0 || v === 1 || v === 5)
    row(4, (u) => b.line([-0.938, y * (0.5 + u * 0.88), -1.355], [0.938, y * (0.5 + u * 0.88), -1.355], 0.058, trim));
  b.box(0, y, -1.923, 1.038, 1.187, 1.014, black);
  for (const s of v === 2 ? sides : [0]) {
    const tip = [s * 1.43, v === 4 ? h * 0.987 : h * 0.763, 2.788];
    const bar = [s * 0.346, y, -0.972],
      cap = [s * 0.416, h * 0.924, -1.745];
    b.pipe([[0, y, -2.36], bar, [s * 0.897, y + 1.18, 1.292], tip], 0.251, trim, 5, 0.139);
    b.line(cap, tip, 0.037, steel);
    b.line(cap, [0, y, -2.36], 0.067, iron);
    b.line([0, y, -1], cap, 0.118, brass);
    const length = v === 3 ? 4.637 : 2.178 + 0.427 * v;
    b.line(tip, add(tip, [0, -length, 0]), 0.038, steel);
    b.lantern(...tip, 0.154, 0.412, light);
    for (const e of sides)
      b.pipe(
        [
          add(tip, [0, -length + 0.083, 0]),
          add(tip, [e * 0.25, -length - 0.296, 0]),
          add(tip, [e * 0.11, -length - 0.571, 0])
        ],
        0.078,
        trim,
        4,
        0.013
      );
    if (v === 3) b.drum(tip[0], tip[1] - length - 0.633, tip[2], 0.781, 0.35, black, 8, 0.503);
    if (v === 5) b.box(0, tip[1] - length - 0.943, tip[2], 1.29, 0.772, 1.23, wood);
  }
}
function dock(b) {
  pier(b);
  const { w, h, d, v, trim } = b;
  const n = 6 + v;
  b.box(0, 0.29, -2.79, w, 0.58, 2.399, black);
  const width = v === 3 ? 1.83 : 2.926;
  for (const s of v === 3 ? [-1, 0, 1] : sides) {
    const x = s * (v === 3 ? 4.97 : 4.39);
    b.box(x, 0.381, 0.428, width, 0.494, 7.138, slate);
    row(n, (u, i) => b.box(x, 0.694, 0.458 + u * 6.912, width - 0.082, 0.132, 6.912 / n - 0.068, i % 3 ? iron : trim));
    b.pipe(
      [
        [x + s * width * 0.366, 0.778, -2.03],
        [x + s * width * 0.366, 0.93, 2.196],
        [x + s * width * 0.328, 1.551, 3.911]
      ],
      0.112,
      trim
    );
    for (const z of [-2.848, 0.291, 3.183]) {
      b.drum(x, 0.73, z, 0.199, 0.582, black, 6, 0.233);
      b.lantern(x, 1.311, z, 0.159, 0.39);
    }
    if (s === 0) continue;
    b.drum(x, 0.421, -3.16, 0.728, h * 0.561, iron, 6, 0.317);
    b.blade(x, 1.68, -3.148, -s * 1.176, h * 0.701, trim, 0, 0.189);
    b.curve((u) => [x, h * 0.756 - u * 2.589 - 0.934 * sin(PI * u), -3.15 + u * 6.185], 0.044, brass, 8);
    if (v === 4 || v === 1) {
      b.line([x, h * 0.67, -3], [x - s * 2.12, h * 0.782, 0.578], 0.138, trim);
      b.line([x - s * 2.12, h * 0.782, 0.578], [x - s * 2.12, 2.083, 0.578], 0.048, steel);
    }
  }
  b.arch(0, 0.62, -3.023, 4.259, h * 0.668, trim, 0.184);
  if (v === 1) b.box(0, 0.193, 0, w * 0.583, 0.24, d * 0.882, black);
  if (v === 2 || v === 5) {
    b.box(0, 1.346, -3.04, 3.137, 1.393, 1.586, v === 2 ? green : slate);
    b.box(0, 2.071, -3.04, 3.673, 0.168, 1.931, trim);
    row(4, (u) => b.box(2.84 * u, 1.587, -2.221, 0.136, 0.463, 0.113, window));
  }
}
function skiff(b) {
  const { v, trim, light } = b;
  const sail = v === 2 || v === 6;
  const rings = [
    [-3.13, 0.533, 0.311],
    [-1.631, 1.04, 0.569],
    [0.849, 0.933, 0.441],
    [2.619, 0.416, 0.597],
    [3.594, 0.026, 0.833]
  ];
  hull(b,rings);
  for(const s of sides){
    const point = (i, u, q = 0) => [rings[i][1] * u * s, rings[i][2] + q, rings[i][0]];
    const root = point(1, 0.891, 0.211);
    b.pipe([root, [s * 1.403, 0.796, -2.828], [s * 1.49, 1.247, -3.277]], 0.163, iron, 4, 0.015);
    b.line([s * 0.714, 0.41, -2.846], [s * 0.714, 0.41, -1.14], 0.209, steel, 0.117, 6);
    b.jewel(s * 0.714, 0.41, -2.903, 0.18, 0.337, light);
    if (v === 4 || v === 1) b.line([s * 0.802, 0.629, 0.622], [s * 0.766, 0.682, 3.133], 0.103, iron, 0.019);
    if (v === 0 || v === 5) b.blade(s * 0.591, 0.499, -0.92, 0.881, 1.449, wine, PI / 2, 0.095);
  }
  b.box(0, 0.782, -0.926, 0.944, 0.415, 1.462, slate);
  if (v === 4)
    for (const e of sides)
      b.pipe(
        [
          [e * 0.761, 0.55, -1.891],
          [e * 1.622, 0.613, -0.798],
          [e * 1.741, 0.713, 0.879],
          [e * 1.262, 0.836, 1.371]
        ],
        0.148,
        steel,
        5,
        0.051
      );
  if (v === 5) b.line([0, 0.631, 0.69], [0, 1.251, 3.911], 0.143, steel, 0.025);
  if (v === 3 || v === 6) row(3, (u, i) => b.box(0, 0.893, u * 2.431 + 0.849, 1.072, 0.549, 0.692, i % 2 ? wood : brass));
  if (sail) {
    b.line([0, 0.297, 0], [0, 2.586, -0.472], 0.087, trim, 0.041);
    for (const s of sides) sailcloth(b,s);
  } else if (v !== 3) b.arch(0, 0.461, -0.826, 1.074, 0.943, trim, 0.066);
}
function pump(b) {
  dynamos(b);
  const { k, w, h, d, v, trim, light } = b;
  const big = k === "engine";
  b.drum(0, 0, 0, w * 0.5, h * 0.146, black, 8, w * 0.481, d / w);
  b.drum(0, 0.1, 0, w * 0.316, h * 0.548, iron, 7, w * 0.207);
  if (big)
    radial(4 + v, (a, i) => {
      const P = (t) => polar(a + t * 0.824, w * (0.347 + 0.102 * sin(PI * t)), h * (0.143 + t * 0.711));
      b.curve(P, 0.116, i % 2 ? steel : trim, 6, 0.046);
      if (v === 2 || v === 4) b.jewel(...P(0.815), 0.215, 1.164, light);
    });
  const r = big ? 1.42 : 0.748;
  pulley(b, 0, h * 0.591, d * 0.271, r, 5 + v, trim);
  if (v === 4 || v === 1 || big) {
    b.hoop(0, h * 0.627, 0, w * 0.376, 0.074, trim, false, 14);
    b.jewel(0, h * 0.807, 0, r * 0.338, h * 0.451, light);
  }
  for (const s of sides) {
    const x = s * w * 0.382;
    b.drum(x, 0.099, 0, r * 0.294, h * (v % 2 ? 0.741 : 0.501), v === 2 ? green : black, 6, r * 0.263);
    b.pipe(
      [
        [x, 0.341, -0.411],
        [x, h * 0.791, -0.411],
        [x * 0.647, h * 0.93, -0.271],
        [0, h * 0.693, 0]
      ],
      0.086,
      trim,
      5
    );
    if (big || v === 3) b.blade(x, 0.152, 0, s * 0.789, h * 0.856, steel);
  }
  if (v === 0 || v === 5) b.lantern(0, h * 0.329, d * 0.469, w * 0.081, h * 0.244);
}
function pipe(b) {
  const { w, h, d, v, trim } = b;
  const count = [1, 4, 2, 1, 1, 3][v];
  row(count, (q, i) => {
    const r = 0.496 / Math.sqrt(count),
      z = d * q;
    const body = v === 1 ? black : v === 5 ? green : iron;
    const A = (t) => [w * (t - 0.5), 0.838 + 0.08 * sin(t * PI), z];
    if (v === 4){
      b.pipe(
        [
          [-w / 2, 0.621, -0.328],
          [0.849, 0.621, -0.328],
          [1.381, 0.621, 0.221],
          [1.381, 0.621, d / 2]
        ],
        r,
        steel,
        b.fine?14:7
      );
      conduit(b,1.381,.621,.746,r,"z");
    }else b.curve(A, r, body, 4, r,b.fine?14:7);
    const begin=A(0);
    conduit(b,-w/2+.108,v===4?.621:begin[1],v===4?-.328:z,r,"x",true);
    if(v!==4)conduit(b,w/2-.108,begin[1],z,r,"x");
    if(b.fine&&v!==4)for(const e of sides)
      b.curve(t=>add(A(t),[0,r*.702,e*r*.706]),r*.032,steel,7);
    row(4, (u, j) => {
      if (v === 4 && u > 0) return;
      const x = w * u;
      conduit(b,x,v===4?.621:A(u+.5)[1],v===4?-.328:z,r,"x");
      if(!i&&b.fine)for(const s of sides){
        b.box(x,.381,s*d*.348,.196,.387,.149,iron);
        b.line([x,.611,s*d*.309],[x,.205,s*d*.421],.051,brass);
        b.drum(x,.323,s*d*.426,.074,.079,steel,6);
      }
      if (!i) b.box(x, 0.167, 0, 0.351, 0.333, d, slate);
    });
  });
  if (v === 3) pulley(b, 0, 1.277, 0.396, 0.587, 6, red);
}
function hoist(b) {
  winch(b);
  const { w, d, h, v, trim } = b;
  for (const s of sides)
    for (const e of sides) {
      const x = s * w * 0.446,
        z = e * d * 0.446;
      b.box(x, h * 0.5, z, 0.229, h, 0.231, iron);
      b.lantern(x, h, z, 0.122, 0.38);
      b.line([x * 0.898, 0.156, z * 0.898], [x * 0.898, h * 0.926, z * 0.898], 0.036, brass);
    }
  b.box(0, h * 0.932, 0, w, 0.25, d, slate);
  if (v === 2) row(5, (u) => b.box(0, h * (u + 0.497), -d * 0.433, w * 0.953, 0.223, 0.157, trim));
  b.box(0, v === 1 ? h * 0.382 : 0.143, 0, w * 0.88, 0.251, d * 0.88, trim);
  for (const s of sides) {
    b.line([s * w * 0.449, 0, -d * 0.421], [s * w * 0.449, h * 0.93, d * 0.421], 0.132, steel);
    if (v === 0 || v === 2)
      row(5, (u) => b.line([u * w * 0.855, 0, s * d * 0.396], [u * w * 0.855, h * 0.461, s * d * 0.396], 0.062, iron));
  }
  if (v >= 3) {
    pulley(b, 0, h * 0.738, 0.537, 1.1, 6 + v, trim);
    b.line([1.13, h * 0.733, 0.537], [1.13, 1.217, 0.537], 0.067, brass);
  }
}
export const machines = { crane, dock, skiff, pump, engine: pump, pipe, hoist };
export { pulley };
