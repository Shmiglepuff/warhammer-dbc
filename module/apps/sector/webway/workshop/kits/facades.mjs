import { coronet, streetFrame, canopy, wares, lanternRoof, brokenNave } from "./guilds.mjs";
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
  PI,
  sin,
  sides,
  row,
} from "./form.mjs";
import { tower, fineStreet, fineMarket } from "./palatine.mjs";
// Small rooftop needles for pavilions.
function needle(b, x, y, z, r, h, skin, sides) {
  const { trim } = b;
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
}

function spire(b) {
  coronet(b);
  tower(b);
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
  if (ruin) return brokenNave(b, main);
  streetFrame(b, main, slab);
  lanternRoof(b, main + (b.fine ? 0.135 : 0.028));
  for (let level = 0; level < floors; level++) {
    const y = level * slab;
    const width = w * (0.91 - 0.052 * level),
      offset = ((v % 3) - 1) * level * 0.154,
      depth = d * (0.886 - level * 0.017);
    b.box(offset, y + slab * 0.5, 0, width, slab, depth, skin);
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
        // The near facade owns the complete opening and the recessed sill.
        if (b.fine) return;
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
      b.hoop(e * w * 0.336, main * 0.492, d * 0.46, 0.873, 0.143, trim, true, b.fine ? 18 : 10);
    }
    if (!b.fine && (v === 1 || v === 3)) b.box(0, main * 0.471, d * 0.488, 3.257, main * 0.727, 0.341, black);
  }
  if (lab || hall) {
    for (const s of sides) {
      b.blade(s * w * 0.394, 0.341, d * 0.477, s * w * 0.103, h * (v % 2 ? 0.872 : 0.542), lab ? bone : trim, 0, 0.143);
      if (v === 1 || v === 4) b.cloth(s * w * 0.339, main * 0.921, d * 0.531, 1.266, h * 0.426, wine);
    }
    if (lab && !b.fine) b.hoop(0, main * 0.681, d * 0.489, 1.181, 0.097, brass, true, 8 + v);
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
  } else {
    for (const s of sides) {
      const x = s * w * 0.42;
      b.blade(x, main - 0.325, 0, s * 0.591, h * 0.357, trim, 0, 0.226);
      if (hall || v === 4) b.cloth(x, main - 0.156, d * 0.522, w * 0.201, slab * 1.28, red);
    }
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
      if (b.fine && stall) return;
      const x = u * w * (stall ? 1.773 : 1.209);
      b.drum(x, 0, z, w * 0.018, top, trim, 5, w * 0.011);
      b.jewel(x, top, z, w * 0.031, h * 0.238, gold);
      if (palace) needle(b, x, 0.031, z, 0.469, h * 0.821, black, 5);
    });
    b.line([-w * 0.5, top, z], [w * 0.5, top, z], (0.05 * w) / 4, brass);
    if (side < 0 || !stall) {
      const counter = z * 0.731;
      b.box(0, h * 0.154, counter, w * 0.801, h * 0.244, d * 0.166, wood);
      if (b.fine) {
        b.box(0, h * 0.27, counter, w * 0.826, h * 0.024, d * 0.181, black);
        for (const e of sides) {
          const Z = counter + e * d * 0.086;
          for (const y of [0.087, 0.253]) b.line([-w * 0.408, h * y, Z], [w * 0.408, h * y, Z], w * 0.004, brass);
          row(cols, (u) => {
            const x = u * w * 0.785;
            for (const s of sides) {
              const X = x + s * w * 0.331 / cols;
              b.line([X, h * 0.237, Z], [x, h * 0.086, Z], w * 0.0028, trim);
            }
          });
        }
      }
      row(cols, (u, i) => {
        const x = u * w * 0.789;
        wares(b, x, counter, w * 0.789 / cols, d * 0.166, h * (b.fine ? 0.282 : 0.276), i);
      });
    }
  }
  canopy(b, cols, roof);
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
    lanternRoof(b, h * 0.891);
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
