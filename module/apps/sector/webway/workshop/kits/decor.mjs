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
  window,
  blood,
  cold,
  glass,
  white,
  PI,
  sin,
  cos,
  sides,
  row,
  radial,
  polar
} from "./form.mjs";
import { pulley } from "./machines.mjs";
function cage(b) {
  const { w, h, v, trim } = b;
  const y = v === 4 ? 0.581 : 0.014,
    n = 7 + v;
  b.turn(
    0,
    y,
    0,
    [
      [0, 0.96],
      [0.142, 0.993],
      [0.18, 0.927, trim]
    ],
    black,
    n
  );
  b.hoop(0, 1.123, 0, 0.953, 0.063, trim, false, n);
  b.hoop(0, 2.117, 0, 0.867, 0.068, iron, false, n);
  radial(n, (a, i) => {
    if (v === 5 && (i === 0 || i === 1)) return;
    const p = (u, t) => polar(a, u, t);
    const form = v === 2 ? bone : v === 3 ? steel : iron;
    b.pipe(
      [p(0.877, y + 0.151), p(0.961, 1.136), p(0.869, 2.096), p(0.491, 2.527), p(0.071, 2.68)],
      v === 2 ? 0.085 : 0.045,
      form,
      4,
      0.036
    );
    if (v === 1 || v === 3) b.line(p(0.944, 1.264), p(0.616, 1.017), 0.076, trim, 0.006);
    if (v === 0 && i % 2 === 0) b.line(p(0.886, 2.098), p(0.942, 2.639), 0.083, brass, 0.019);
  });
  b.hoop(0, 2.782, 0, 0.177, 0.051, brass, true, 9);
  if (v === 4) {
    b.arch(0, 0, 0, 2.293, 3.719, steel, 0.091);
    b.line([0, 2.891, 0], [0, 3.633, 0], 0.046, iron);
  }
  if (v === 5) b.box(0.909, 1.162, 0.934, 0.796, 1.854, 0.049, iron, 0.841);
}
function rack(b) {
  const { k, w, h, d, v, trim } = b;
  const post = k === "stock";
  const table = !post && (v === 0 || v === 1 || v === 3);
  const deck = post ? 0.174 : table ? 0.951 : 0.378;
  b.box(0, 0.084, 0, w, 0.168, d, slate);
  if (table) b.box(0, deck, 0, w * 0.966, 0.197, d * 0.771, v === 1 ? steel : wood);
  for (const s of sides) {
    const x = s * w * 0.387;
    if (post || !table) {
      b.box(x, h * 0.438, 0, 0.172, h * 0.876, 0.173, iron);
      b.blade(x, h * 0.679, 0, s * 0.369, h * 0.393, v === 4 ? bone : trim);
      b.hoop(x, h * 0.644, 0.127, 0.133, 0.036, brass, true, 8);
    } else
      for (const e of sides) {
        const z = e * 0.631;
        b.box(x, deck * 0.5, z, 0.113, deck, 0.138, iron);
        b.hoop(x, deck + 0.221, z, 0.154, 0.034, trim, true, 9);
      }
  }
  if (!table) b.box(0, h * 0.771, 0, w, 0.149, 0.174, trim);
  if (v === 0 && post) {
    for (const s of sides) b.box(0, 1.218 + s * 0.146, 0.121, w, 0.221, 0.133, wood);
    b.hoop(0, 1.221, 0.221, 0.211, 0.065, black, true, 9);
  } else if (v === 5 || (v === 2 && !post)) {
    if (post) {
      b.turn(
        0,
        0.146,
        0,
        [
          [0, 0.462],
          [1.046, 0.563],
          [1.55, 0.477, trim],
          [2.125, 0.216, iron]
        ],
        black,
        7,
        0.853
      );
      b.line([0, 0.24, 0.591], [0, 1.914, 0.393], 0.053, brass);
    } else {
      pulley(b, 0, h * 0.497, 0.196, 0.946, v === 5 ? 9 : 5, trim);
      if (v === 2) for (const e of sides) b.hoop(e * 0.785, h * 0.735, 0.218, 0.221, 0.042, gold, true, 8);
    }
  } else if (post || v === 4) {
    row(v + 2, (u, i) => {
      const x = u * w * 0.719,
        y = h * (0.431 + 0.08 * sin(i * 2.7));
      b.pipe(
        [
          [x, h * 0.771, 0.123],
          [x, y, 0.123],
          [x + 0.103, y - 0.093, 0.121],
          [x + 0.18, y + 0.061, 0.123]
        ],
        0.034,
        i % 2 ? steel : brass,
        4,
        0.013
      );
    });
  } else if (v === 3) {
    row(9, (u) => row(4, (q) => b.drum(u * w * 0.733, 1.02, q * d * 0.692, 0.061, 0.438, steel, 4, 0)));
  } else {
    b.line([-1.146, 1.423, -0.683], [1.146, 1.423, -0.683], 0.101, iron);
    for (const s of sides) b.line([s * 1.14, deck, -0.685], [s * 1.14, 1.713, -0.685], 0.047, trim);
    if (v === 0) pulley(b, -1, 1.41, -0.49, 0.332, 6, wood);
    else b.lantern(0.76, 1.417, -0.662, 0.185, 0.572, cold);
  }
}
function lamp(b) {
  const { k, h, w, v, trim, light } = b;
  const basin = k === "fountain",
    fire = k === "brazier",
    r = w / 2;
  if (basin) {
    b.turn(
      0,
      0,
      0,
      [
        [0, 1.76],
        [0.24, 2],
        [0.54, 1.98, trim],
        [0.57, 1.82],
        [0.43, 1.681, [glass, green, wine, green, black][v]]
      ],
      slate,
      12
    );
    b.drum(0, 0.417, 0, 0.626, 1.923, iron, 7, 0.29);
    b.turn(
      0,
      1.816,
      0,
      [
        [0, 0.32],
        [0.349, 1.132, brass],
        [0.48, 1.062, trim]
      ],
      black,
      10
    );
    radial(4 + v, (a) => {
      if (v === 4) b.blade(...polar(a, 1.539, 0.514), 0.482, 1.927, steel, a - PI / 2);
      b.curve(
        (t) => polar(a, 0.897 + t * 0.739, 2.296 - 1.833 * t * t),
        0.046,
        [glass, steel, red, green, ash][v],
        6,
        0.021
      );
    });
    b.jewel(0, 2.681, 0, 0.29, 1.161, light);
    return;
  }
  if (fire) {
    b.turn(
      0,
      0,
      0,
      [
        [0, 0.521],
        [0.143, 0.452],
        [0.57, 0.246, iron],
        [0.85, 0.674, trim],
        [0.926, 0.673, black],
        [0.95, 0.545, v === 3 ? cold : blood]
      ],
      slate,
      7
    );
    radial(7, (a) =>
      b.pipe(
        [polar(a, 0.483, 0.088), polar(a, 0.288, 0.525), polar(a, 0.663, 0.862), polar(a, 0.731, 1.172)],
        0.061,
        trim,
        4,
        0.013
      )
    );
    radial(4 + v, (a, i) => {
      b.curve(
        (u) => polar(a + u * 0.823, 0.307 * (1 - u * 0.682), 0.964 + u * (0.421 + 0.206 * sin(i + v))),
        0.125,
        v === 3 ? cold : i % 2 ? window : blood,
        4,
        0.006
      );
      if (v === 4 && i % 3 === 0) b.line(polar(a, 0.671, 0), polar(a, 0.449, 0.773), 0.067, iron);
      if (v === 2) b.line(polar(a, 0.647, 0.871), polar(a, 0.117, 1.561), 0.037, gold);
    });
    if (v === 0 || v === 3) b.jewel(0, 1.324, 0, 0.206, 0.921, v === 3 ? white : window);
    return;
  }
  b.turn(
    0,
    0,
    0,
    [
      [0, 0.35],
      [0.09, 0.391, trim],
      [0.311, 0.204],
      [0.493, 0.126, brass],
      [2.087, 0.077],
      [2.172, 0.191, trim]
    ],
    iron,
    6
  );
  if (v === 2) {
    b.curve((t) => [0.689 * t, 2.086 + 0.746 * sin(PI * t), 0], 0.056, brass, 7);
    b.lantern(0.689, 1.557, 0, 0.236, 0.53, window);
  } else {
    b.lantern(0, 2.163, 0, v === 4 ? 0.436 : 0.23, 0.846, light);
    if (v === 1 || v === 5 || v === 6)
      for (const s of sides) {
        b.pipe(
          [
            [0, 1.619, 0],
            [s * 0.432, 1.784, 0],
            [s * 0.486, 2.036, 0]
          ],
          0.056,
          v === 6 ? bone : trim
        );
        b.lantern(s * 0.486, 2.041, 0, 0.136, 0.452, v === 6 ? cold : light);
      }
    if (v === 3 || v === 0) b.hoop(0, 2.532, 0, 0.444, 0.033, trim, true, v === 3 ? 4 : 12);
    if (v === 5) for (const s of sides) b.lantern(s * 0.273, 2.206, 0, 0.081, 0.529, window);
    if (v === 6) b.hoop(0, 2.153, 0, 0.596, 0.071, bone, true, 10);
  }
}
function cargo(b) {
  const { v, w, h, d, k, trim } = b;
  if (k === "barrel") {
    const curve = [0.461, 0.369, 0.223, 0.412, 0.596, 0.276][v];
    b.turn(
      0,
      0,
      0,
      [
        [0, 0.432],
        [0.116, 0.481, trim],
        [0.534, 0.593],
        [0.936, 0.58],
        [1.299, curve],
        [1.384, curve + 0.04, trim],
        [1.551, curve * 0.87, black]
      ],
      v === 2 ? ash : v % 2 ? iron : wood,
      9
    );
    for (const y of [0.365, 1.099]) b.hoop(0, y, 0, 0.551, 0.043, brass, false, 9);
    if (v === 3 || v === 1) b.drum(0, 1.551, 0, 0.127, 0.202, steel, 6);
    if (v === 5 || v === 2) b.hoop(0.421, 1.131, 0, 0.292, 0.061, trim, true, 9);
    return;
  }
  b.box(0, 0.476, 0, w * 0.929, 0.946, d * 0.928, v === 0 || v === 4 ? wood : iron);
  b.box(0, 0.983, 0, w, 0.168, d, trim);
  for (const s of sides) {
    b.box(s * w * 0.358, 0.533, 0, 0.088, 1.084, d * 0.978, black);
    if (v === 3 || v === 1) b.line([-w * 0.426, 0.127, s * d * 0.471], [w * 0.426, 0.856, s * d * 0.471], 0.052, steel);
    if (v === 5 || v === 4) b.hoop(s * 0.62, 0.792, 0, 0.185, 0.046, brass, true, 8);
  }
  b.box(0, 0.818, d * 0.493, v === 2 ? 0.329 : 0.177, 0.228, 0.094, v === 1 ? red : brass);
  if (v === 2) b.hoop(0, 0.862, 0.64, 0.084, 0.023, black, true, 8);
  if (v === 3) b.line([-0.57, 0.63, 0.572], [0.57, 0.63, 0.572], 0.031, cold);
  if (v === 5) for (const e of sides) b.box(0, 0.557, e * 0.576, 1.517, 0.161, 0.067, brass);
  if (v === 4) b.cloth(0, 1.121, 0.626, 0.511, 0.811, wine);
}
function furniture(b) {
  const { v, k, w, h, d, trim } = b;
  const seat = k === "seat",
    base = seat ? 0.483 : 0.663;
  b.box(0, base, 0, w, 0.149, d, v === 1 ? iron : wood);
  for (const s of sides)
    for (const e of sides) b.line([w * 0.42 * s, 0, d * 0.42 * e], [w * 0.381 * s, base, d * 0.381 * e], 0.076, trim);
  if (seat) {
    if (v === 2) {
      b.box(0, base + 0.126, 0, w * 0.831, 0.168, d * 0.857, red);
      return;
    }
    b.box(0, base + 0.451, -d * 0.427, w * 0.953, 0.921, 0.135, v === 4 ? bone : wine);
    for (const s of sides) {
      b.blade(s * w * 0.391, base, -d * 0.436, s * 0.317, h * (v === 0 ? 0.751 : 0.491), v === 4 ? bone : trim, 0, 0.061);
      if (v !== 3) b.line([s * w * 0.421, base + 0.299, -0.418], [s * w * 0.421, base + 0.299, 0.394], 0.076, brass);
    }
    if (v === 0 || v === 4) b.jewel(0, base + 0.866, -0.328, 0.158, 0.487, gold);
    return;
  }
  if (v === 4) b.box(0, base + 0.091, 0, 1.371, 0.029, 0.864, bone, -0.09);
  row(3 + v, (u, i) => {
    if (v === 1 || v === 2)
      b.line(
        [u * w * 0.917, base + 0.114, -0.34],
        [u * w * 0.917 + 0.21, base + 0.114, 0.328],
        0.049,
        v === 2 ? bone : steel
      );
    else
      b.drum(w * u * 0.781, base + 0.091, 0.312 * cos(i * 2), 0.097, 0.081 + 0.167 * (i % 2), v === 3 ? green : brass, 6);
  });
}
function banner(b) {
  const { v, w, h, d, trim } = b;
  b.drum(0, 0, 0, 0.31, 0.217, iron, 5, 0.238);
  b.line([0, 0.147, 0], [0, h, 0], 0.089, brass, 0.049);
  b.jewel(0, h, 0, 0.184, 0.619, v === 2 ? bone : trim);
  const n = v === 1 ? 2 : v === 4 ? 4 : 1;
  row(n, (u, i) =>
    b.cloth(
      u * w,
      h * 0.911,
      0.096,
      w / n - 0.036,
      h * (0.751 - 0.079 * (i % 3)),
      [black, red, green, slate, wine, red][v]
    )
  );
  if (v === 3 || v === 5) for (const s of sides) b.blade(s * 0.329, h * 0.844, 0, s * 0.567, 0.927, trim, 0, 0.06);
  if (v === 0 || v === 3) b.hoop(0, h * 0.652, 0.187, 0.589, 0.053, gold, true, v === 0 ? 10 : 4);
}
function rubble(b) {
  const { v, trim } = b;
  radial(6 + v, (a, i) => {
    const p = polar(a, 0.841 + 0.291 * sin(2.94 * i), 0.18 + 0.093 * cos(i + v));
    if (v === 2) b.blade(...p, 0.571, 0.639 + 0.276 * sin(i), bone, a, 0.097);
    else if (v >= 3) b.drum(...p, 0.422, 0.406 + 0.191 * sin(i * 1.713), v === 3 ? ash : wood, 6, 0.344);
    else b.box(...p, v === 1 ? 0.976 : 0.669, 0.443, 0.533, v === 1 ? iron : slate, a, 0.31 * sin(i), 0.317 * cos(i));
  });
  b.box(0, 0.612, 0, 1.67, 0.561, 0.573, trim, v + 0.293, 0.271, 0.231);
}
export const decor = {
  cage,
  rack,
  stock: rack,
  lamp,
  brazier: lamp,
  fountain: lamp,
  crate: cargo,
  barrel: cargo,
  table: furniture,
  seat: furniture,
  banner,
  rubble
};
