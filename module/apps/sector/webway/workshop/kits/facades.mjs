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
  cold,
  glass,
  PI,
  sin,
  cos,
  sides,
  row,
  radial,
  polar,
  add
} from "./form.mjs";
import { fineSpire, fineStreet, fineMarket } from "./palatine.mjs";
// Façades have real recesses, narrow lit slits and outer ribs. Reuse this form for
// satellite towers without paying for separate mesh instances or materials.
function needle(b, x, y, z, r, h, detail = 1, skin = iron, sides = 7) {
  const { trim, light, v } = b;
  const ring = (radius, dy, m) => [h * dy, r * radius, m];
  b.turn(
    x,
    y,
    z,
    [
      ring(1, 0),
      ring(0.92, 0.066, trim),
      ring(0.77, 0.12),
      ring(0.67, 0.485),
      ring(0.84, 0.507, black),
      ring(0.86, 0.526, trim),
      ring(0.63, 0.565),
      ring(0.535, 0.72),
      ring(0.66, 0.735, trim),
      ring(0, 1, black)
    ],
    skin,
    sides
  );
  if (!detail) return;
  radial(sides, (a, i) => {
    const p = (u, e, t = 0) => polar(a, r * u, y + h * e, x + cos(a) * r * t, z - sin(a) * r * t);
    b.pipe(
      [p(0.96, 0.059), p(0.847, 0.192), p(0.729, 0.471), p(0.89, 0.516), p(0.58, 0.737), p(0.104, 0.936)],
      r * 0.065,
      i % 3 ? black : trim,
      4,
      r * 0.012
    );
    if (i % 2 !== v % 2 || detail === 2) {
      const af = a + PI / sides;
      for (const [dy, len, dist] of [
        [0.206, 0.188, 0.701],
        [0.583, 0.104, 0.579]
      ]) {
        const P = (u, q) =>
          polar(af, r * (dist - 0.049 * q), y + h * (dy + len * q), x + cos(af) * r * u, z - sin(af) * r * u);
        const m = (i + v) % 4 ? light : brass;
        b.face(m, P(-0.062, 0), P(0.062, 0), P(0.047, 0.72), P(-0.047, 0.72));
        b.face(m, P(-0.047, 0.72), P(0.047, 0.72), P(0, 1));
      }
    }
    if (detail === 2 && i % 2 === 0) b.blade(...p(0.859, 0.16), 0.69 * r, 0.523 * h, trim, a - PI / 2, r * 0.051);
  });
}
function spire(b) {
  if (b.fine) return fineSpire(b);
  const { w, h, d, k, v, trim, light } = b;
  const r = w / 2,
    palace = k === "archon-palace",
    small = k === "watch",
    coven = k === "coven-spire",
    cult = k === "shrine",
    temple = k === "cathedral";
  const skin = coven ? green : cult || temple ? wine : iron;
  const n = [6, 5, 4, 8, 7, 6, 9, 5][v],
    siblings = small ? 0 : palace || temple ? 6 : 3 + (v % 3);
  const y = h * (small ? 0.18 : 0.12);
  b.turn(
    0,
    0,
    0,
    [
      [0, r],
      [0.15, r, trim],
      [y * 0.86, r * 0.816, black],
      [y, r * 0.873, skin],
      [y * 1.04, r * 0.839, trim]
    ],
    slate,
    8,
    d / w,
    PI / 8
  );
  if (v === 2 && !small) {
    for (const s of sides) needle(b, s * r * 0.237, y, 0, r * 0.338, h - y, 2, skin, 6);
    b.arch(0, y + h * 0.306, 0, r * 0.48, h * 0.26, brass, 0.135);
  } else needle(b, 0, y, 0, r * (palace ? 0.432 : 0.544), h - y, 2, skin, n);
  if (temple || palace) {
    b.box(0, y + h * 0.132, 0, w * 0.716, h * 0.29, d * 0.614, slate);
    const a = d * 0.31;
    for (const s of sides) {
      b.box(0, y + h * 0.281, s * a, w * 0.746, 0.247, 0.306, trim);
      row(7, (u, i) => {
        const x = u * w * 0.682;
        b.arch(x, y, s * a, w * 0.078, h * (i % 2 ? 0.185 : 0.235), trim, 0.059);
        b.box(x, y + h * 0.087, s * a, 0.084, h * 0.135, 0.077, i % 3 ? light : black);
      });
    }
  }
  radial(
    siblings,
    (a, i) => {
      const point = (u, t, q = 0) => polar(a, u * r, t * h, cos(a) * q, -sin(a) * q);
      const top = 0.435 + 0.179 * sin(i * 2.03 + v) + (v === 3 ? 0.135 : 0);
      const p = point(0.704, 0.055);
      needle(b, ...p, r * (palace ? 0.278 : 0.204), top * h, 0, i % 2 ? skin : slate, 5);
      const walk = point(0.736, top * 0.561);
      b.line(point(0.195, top * 0.551), walk, 0.218, black, 0.19);
      b.pipe([point(0.319, top * 0.61), point(0.563, top * 0.543), point(0.705, top * 0.594)], 0.041, trim);
      if (v === 5 || v === 1 || temple)
        b.cloth(...point(0.877, top * 0.561), r * 0.32, h * 0.158, temple ? red : green, a);
      if (coven) {
        const q = point(0.871, 0.294);
        b.turn(
          ...q,
          [
            [-1.13, 0.061],
            [-0.69, 0.42, bone],
            [0.638, 0.399, glass],
            [0.76, 0.48, brass],
            [1.28, 0, black]
          ],
          iron,
          6
        );
        b.curve((t) => point(0.759 + 0.249 * sin(t * PI), 0.34 + t * 0.259), 0.089, bone, 6, 0.019);
      }
    },
    siblings ? PI / siblings : 0
  );
  // Crowns are separate architectural features, readable even in the palette icons.
  if (v === 1) for (const s of sides) b.blade(s * r * 0.738, y, r * 0.2, s * r * 0.527, h * 0.702, skin, 0, r * 0.075);
  if (v === 3 || v === 7) {
    b.turn(
      0,
      h * 0.63,
      0,
      [
        [0, r * 0.338],
        [h * 0.081, r * 0.814, trim],
        [h * 0.133, r * 0.757, black],
        [h * 0.153, r * 0.491, trim]
      ],
      skin,
      8
    );
    radial(7, (a, i) => b.drum(...polar(a, r * 0.67, h * 0.741), 0.176, h * (i % 2 ? 0.091 : 0.164), steel, 5, 0));
  }
  if (v === 4) {
    b.hoop(0, h * 0.682, -0.39, r * 0.859, 0.205, iron, true, 20);
    radial(12, (a) => b.jewel(r * 0.859 * sin(a), h * 0.682 + r * 0.859 * cos(a), -0.19, 0.147, 0.46, trim));
  }
  if (v === 5) {
    b.arch(0, y, -0.253, r * 1.93, h * 0.922, trim, 0.221);
    b.line([-r * 0.812, h * 0.517, 0.172], [r * 0.812, h * 0.517, 0.172], 0.233, black);
  }
  if (v === 6) radial(4, (a) => needle(b, ...polar(a, r * 0.734, y), r * 0.177, h * 0.656, 0, trim, 4));
  if (coven && v % 2)
    for (const s of sides)
      b.turn(
        s * r * 0.761,
        y,
        0,
        [
          [0, 0.476],
          [1.566, 0.735, bone],
          [5.173, 0.821, glass],
          [5.817, 0.421, trim],
          [6.419, 0, bone]
        ],
        black,
        7
      );
  radial(
    small ? 4 : 6,
    (a, i) => {
      const p = (r0, t) => polar(a, r * r0, h * t);
      const peak = [0.85, 0.68, 0.94, 0.71, 0.76, 0.93, 0.79, 0.64][v];
      if (!small && (i % 2 === 0 || coven)) {
        const arc = (t) => p(0.924 + 0.182 * sin(PI * t) - 0.731 * t * t, 0.054 + t * (peak - 0.052));
        b.curve(arc, r * 0.051, coven ? bone : trim, 8, 0.014, 5);
        if (v === 0 || v === 6)
          b.curve((t) => p(0.846 + 0.29 * sin(PI * t) - 0.661 * t, 0.096 + 0.733 * t), 0.079, black, 7, 0.011);
      }
      if (i === 1 || i === 4) b.lantern(...p(0.952, 0.088), 0.166, 0.661);
    },
    PI / 6
  );
  if (v === 7 || v === 6 || coven) {
    for (const s of sides)
      b.hoop(0, h * (0.572 + s * 0.042), 0, r * (0.627 + 0.081 * s), 0.051, coven ? bone : gold, false, 14);
    if (v === 7) b.hoop(0, h * 0.716, 0, r * 0.69, 0.113, trim, true, 16);
  }
  if (v === 4 || cult || temple) {
    for (const s of sides) b.blade(s * r * 0.45, h * 0.092, r * 0.699, s * r * 0.442, h * 0.521, skin);
    b.arch(0, 0.021, r * 0.843, r * 0.876, h * 0.376, brass, 0.157);
    b.jewel(0, h * 0.33, r * 0.892, r * 0.083, h * 0.134, light);
  }
}
function quarter(b) {
  if (b.fine) fineStreet(b);
  const { w, h, d, k, v, trim, light } = b;
  const ruin = k === "ruin",
    factory = k === "factory",
    hall = k === "wych-hall",
    lab = k === "clinic",
    shack = k === "shack";
  const floors = shack ? 1 : factory || hall || lab ? 2 : 3 + (v % 2);
  const main = h * (factory ? 0.694 : shack ? 0.861 : 0.76);
  const slab = main / floors,
    skin = shack ? wood : lab ? green : hall ? wine : slate;
  b.box(0, 0.21, 0, w, 0.42, d, black);
  for (let level = 0; level < floors; level++) {
    const y = level * slab;
    const width = w * (0.91 - 0.052 * level),
      offset = ((v % 3) - 1) * level * 0.154,
      depth = d * (0.886 - level * 0.017);
    if (!ruin) b.box(offset, y + slab * 0.5, 0, width, slab, depth, skin);
    else {
      row(6, (u, i) => {
        const hh = slab * (0.59 + 0.327 * cos((v + i) * 3.54));
        if (level / floors < 0.62 + 0.4 * cos(i + v))
          b.box(width * u, y + hh / 2, 0, width / 6 - 0.041, hh, depth * 0.956, slate, 0, 0, 0.043 * sin(i * 2));
      });
      if (level === floors - 1) break;
    }
    b.box(offset, y + slab - (b.fine ? 0.072 : 0.09), 0, width + 0.322, 0.18, depth + 0.278, trim);
    if (b.fine && level === floors - 1) {
      // Standing seam roof. Keep the deck and the cornice at distinct depths.
      b.box(offset, main + 0.046, 0, width + 0.14, 0.084, depth + 0.12, black);
      row(9, (u, i) => {
        b.box(offset + u * width, main + 0.088, 0, width / 9 - 0.032, 0.03, depth, i % 3 ? slate : iron);
        b.line([offset + u * width, main + 0.113, -depth / 2], [offset + u * width, main + 0.113, depth / 2], 0.021, steel);
      });
    }
    for (const s of sides) {
      const z = s * (depth * 0.5 + 0.021);
      const n = shack ? 3 : factory ? 7 : 5;
      row(n, (u, i) => {
        const x = width * u + offset;
        const tall = i === Math.floor(n / 2) && level === 0;
        const aperture = (width / n) * (tall ? 0.58 : 0.317);
        if (ruin && i % 3 === 0) return;
        b.box(x, y + slab * 0.451, z, aperture, slab * (tall ? 0.844 : 0.512), 0.058, black);
        if (tall || hall || lab)
          b.arch(x, y + slab * 0.045, z * 1.025, aperture * 1.09, slab * 0.863, lab ? bone : brass, 0.044);
        if (!tall)
          b.box(
            x,
            y + slab * 0.482,
            z + s * 0.038,
            0.067,
            slab * 0.342,
            0.026,
            (level + i + v) % 4 === 0 ? black : light
          );
        if (i % 2 === 0 || v % 2)
          b.box(x - aperture * 0.73, y + slab * 0.469, z, 0.106, slab * 0.934, 0.194, i % 2 ? trim : iron);
      });
      if (level && (v === 1 || v === 6 || v === 3)) {
        b.box(offset, y, z + s * 0.278, width * 0.84, 0.107, 0.639, iron);
        b.line(
          [offset - width * 0.38, y + 0.51, z + s * 0.562],
          [offset + width * 0.38, y + 0.51, z + s * 0.562],
          0.038,
          steel
        );
        row(6, (u) =>
          b.line(
            [u * width * 0.89 + offset, y, z + s * 0.562],
            [u * width * 0.89 + offset, y + 0.52, z + s * 0.562],
            0.035,
            brass
          )
        );
      }
    }
  }
  const n = 2 + (v % 3);
  if (factory) {
    for (const e of sides) {
      b.pipe(
        [
          [e * w * 0.427, main + 0.032, 0],
          [e * w * 0.563, main - 0.624, 0],
          [e * w * 0.563, 0.928, 0],
          [e * w * 0.481, 0.771, d * 0.323]
        ],
        0.184,
        steel,
        6
      );
      b.hoop(e * w * 0.336, main * 0.492, d * 0.46, 0.873, 0.143, trim, true, 10);
    }
    if (v === 1 || v === 3) b.box(0, main * 0.471, d * 0.488, 3.257, main * 0.727, 0.341, black);
  }
  if (lab || hall) {
    for (const s of sides) {
      b.blade(s * w * 0.394, 0.341, d * 0.477, s * w * 0.103, h * (v % 2 ? 0.872 : 0.542), lab ? bone : trim, 0, 0.143);
      if (v === 1 || v === 4) b.cloth(s * w * 0.339, main * 0.921, d * 0.531, 1.266, h * 0.426, wine);
    }
    if (lab) b.hoop(0, main * 0.681, d * 0.489, 1.181, 0.097, brass, true, 8 + v);
    if (hall) row(3 + v, (u) => b.drum(u * w * 0.731, main, 0.831, 0.511, 1.591, iron, 4, 0));
  }
  if (shack && v % 2 === 0)
    for (const e of sides) b.box(e * w * 0.376, h * 0.612, 0, 0.231, h * 1.133, d * 0.876, wood, 0, 0.176);
  if (factory || lab || v === 0 || v === 5) {
    row(n, (u, i) => {
      const x = u * w * 0.772,
        z = -d * 0.19;
      const H = h * (0.187 + 0.19 * (i === 0 ? 1 : 0.176));
      b.turn(
        x,
        main - 0.281,
        z,
        [
          [0, 0.478],
          [H * 0.77, 0.325],
          [H * 0.803, 0.405, trim],
          [H * 0.942, 0.359, black],
          [H, 0.416, trim]
        ],
        iron,
        7
      );
      if (lab) b.jewel(x, main + H - 0.19, z, 0.36, 0.91, cold);
      b.curve((t) => [x + t * 0.414, main - 0.18 + 0.63 * sin(t * PI), z + d * 0.47 * t], 0.09, steel, 6);
    });
  } else if (!ruin) {
    for (const s of sides) {
      const x = s * w * 0.42;
      b.blade(x, main - 0.325, 0, s * 0.591, h * 0.357, trim, 0, 0.226);
      if (hall || v === 4) b.cloth(x, main - 0.156, d * 0.522, w * 0.201, slab * 1.28, red);
    }
    b.turn(
      0,
      main,
      0,
      [
        [0, w * 0.38],
        [h * 0.143, w * 0.124, black],
        [h * 0.232, 0, trim]
      ],
      slate,
      4,
      d / w,
      PI / 4
    );
  }
  if (ruin) {
    row(9, (u, i) =>
      b.box(
        u * w,
        0.44 + (0.233 * i) / floors,
        sin(i + v) * d * 0.322,
        0.891,
        0.883,
        1.1,
        iron,
        0.76 * i,
        0.117 * i,
        0.471 * i
      )
    );
    b.line([-w * 0.42, 0.23, -d * 0.313], [w * 0.402, main * 0.765, d * 0.391], 0.077, steel);
  }
  if (v === 2 || v === 3 || v === 6 || hall) {
    const z = d * 0.492;
    b.face(
      hall ? wine : green,
      [-w * 0.38, slab * 0.78, z],
      [w * 0.38, slab * 0.78, z],
      [w * 0.37, slab * 0.623, z + 0.83],
      [-w * 0.37, slab * 0.623, z + 0.83]
    );
    for (const s of sides) b.line([s * w * 0.37, 0, z + 0.82], [s * w * 0.37, slab * 0.623, z + 0.83], 0.062, brass);
  }
}
function market(b) {
  if (b.fine) fineMarket(b);
  const { w, h, d, v, k, trim } = b;
  const palace = k === "pavilion",
    stall = k === "stall",
    cols = stall ? 3 : 6 + (v % 3);
  const top = h * 0.817;
  const roof = [red, green, iron, wood, wine, slate][v];
  b.box(0, 0.069, 0, w, 0.138, d, black);
  for (const side of sides) {
    const z = side * d * 0.417;
    row(stall ? 2 : 4, (u) => {
      const x = u * w * (stall ? 1.773 : 1.209);
      b.drum(x, 0, z, w * 0.018, top, trim, 5, w * 0.011);
      b.jewel(x, top, z, w * 0.031, h * 0.238, gold);
      if (palace) needle(b, x, 0.031, z, 0.469, h * 0.821, 0, black, 5);
    });
    b.line([-w * 0.5, top, z], [w * 0.5, top, z], (0.05 * w) / 4, brass);
    if (side < 0 || !stall) {
      b.box(0, h * 0.154, z * 0.731, w * 0.801, h * 0.244, d * 0.166, wood);
      row(cols, (u, i) => {
        const x = u * w * 0.789;
        if ((v + i) % 3 === 0) b.drum(x, h * 0.28, z * 0.731, w * 0.039, h * 0.16, green, 6, w * 0.018);
        else b.box(x, h * 0.324, z * 0.731, w * 0.054, h * 0.092, d * 0.088, i % 2 ? iron : brass);
      });
    }
  }
  const point = (x, q) => [
    w * x,
    h * (1 - 0.18 * Math.abs(q) - 0.063 * sin((x + 0.5) * PI) - 0.042 * cos(q * PI)),
    q * d * 0.5
  ];
  row(cols, (u, i) => {
    const p = u - 0.5 / cols,
      q = u + 0.5 / cols;
    for (const s of sides) {
      b.face(i % 3 ? roof : trim, point(p, 0), point(p, s), point(q, s), point(q, 0));
      b.face(i % 2 ? roof : trim, point(p, s), add(point(u, s), [0, -h * (v === 3 ? 0.27 : 0.119), 0]), point(q, s));
    }
  });
  if (!stall) {
    for (const s of sides) b.arch(s * w * 0.264, 0.093, d * 0.418, w * 0.351, top * 0.849, trim, 0.067);
    if (v % 2 || palace) b.cloth(0, top * 0.941, d * 0.483, w * 0.177, top * 0.52, red);
  }
  if (v === 1) row(4, (u) => b.lantern(w * u * 0.833, top * 0.646, d * 0.392, 0.091, h * 0.187, cold));
  if (v === 4)
    row(5, (u, i) => b.box(u * w * 0.933, top * 0.817, d * 0.432, w * 0.073, 0.441, 0.093, i % 2 ? brass : wood));
  if (v === 5) for (const e of sides) b.cloth(e * w * 0.358, top * 0.921, d * 0.416, 0.572, h * 0.486, green);
  if (palace) {
    if (v === 0 || v === 3) for (const s of sides) b.arch(s * w * 0.29, 0, d * 0.343, 2.163, h * 0.881, brass, 0.112);
    b.drum(0, h * 0.912, 0, w * 0.278, h * (v % 2 ? 0.239 : 0.41), trim, 4, 0);
  }
}
export const facades = {
  "kabal-tower": spire,
  "archon-palace": spire,
  "coven-spire": spire,
  watch: spire,
  shrine: spire,
  cathedral: spire,
  tenement: quarter,
  shack: quarter,
  "wych-hall": quarter,
  ruin: quarter,
  factory: quarter,
  clinic: quarter,
  bazaar: market,
  pavilion: market,
  stall: market
};
