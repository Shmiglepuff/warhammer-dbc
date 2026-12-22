import { Mesh, palette } from "./mesh.mjs";
import { architecture } from "./districts.mjs";
import { COMMORRAGH_ASSETS } from "../../module/apps/sector/webway/diorama/commorragh-assets.mjs";
import { mkdirSync } from "node:fs";
const root = new URL("../../assets/sector/models/webway/commorragh/", import.meta.url);
mkdirSync(new URL("lod/", root), { recursive: true });
const { onyx, plate, steel, edge, brass, gold, bone, marrow, oil, jade, liver, wine, ash, mirror, deep, lamp, fire } =
  palette;
const { sin, cos, PI } = Math,
  tau = 2 * PI;
const polar = (a, r, y, x = 0, z = 0) => [x + r * cos(a), y, z + r * sin(a)];
const add = (a, b) => a.map((x, i) => x + b[i]);
const each = (n, fn) => {
  for (let i = 0; i < n; i++) fn((i * tau) / n, i);
};
function sculpt(key, lod) {
  const cfg = COMMORRAGH_ASSETS[key];
  const cold = /glass|webway|subrealm|bone|river|marches/.test(key),
    rift = /rift|chasm/.test(key);
  const mesh = new Mesh(
    key,
    lod,
    cfg.scale,
    cold ? [0.12, 0.64, 0.56] : rift ? [0.41, 0.138, 0.49] : [0.93, 0.074, 0.016]
  );
  let seed = 10093;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const quad = (a, b, c, d, mat, k) => mesh.face([a, b, c, d], mat, k);
  function wall(A, B, c) {
    for (let i = 0; i < A.length; i++) {
      const j = (i + 1) % A.length;
      quad(A[i], B[i], B[j], A[j], c, 0.93 + 0.07 * sin(i * 7.9));
    }
  }
  // Polygonal lathe. Each step describes height, radius and the finish of the preceding riser.
  function turn([x, y, z], profile, n = 8, ang = 0, squash = 1) {
    let prev;
    for (const [h, r, c = plate, dx = 0, dz = 0] of profile) {
      const ring = Array.from({ length: n }, (_, i) => [
        x + r * cos(ang + (i * tau) / n) + dx,
        y + h,
        z + r * sin(ang + (i * tau) / n) * squash + dz
      ]);
      if (prev) wall(prev, ring, c);
      prev = ring;
    }
  }
  // A spine of four-edged cross sections, swept radially with separate bevels and flanks.
  function rib(origin, a, steps, skin = plate, trim = edge) {
    let old;
    for (const [r, h, w, t, offset = 0] of steps) {
      const p = (u, v) =>
        add(origin, [(r + u) * cos(a) - (v + offset) * sin(a), h, (r + u) * sin(a) + (v + offset) * cos(a)]);
      const ring = [p(t, 0), p(0, w), p(-t, 0), p(0, -w)];
      if (old)
        for (let k = 0; k < 4; k++)
          quad(old[k], ring[k], ring[(k + 1) % 4], old[(k + 1) % 4], [trim, skin, skin, skin][k]);
      old = ring;
    }
  }
  function fang(o, a, r, h, w, bend, c = plate, g = steel, twist = 0) {
    const steps = [],
      n = lod ? 4 : 10;
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        b = w * (1 - 0.98 * t * t);
      steps.push([r + Math.abs(bend) * 0.44 * sin(t * PI) - bend * t * t, h * t, b, b * 0.52, twist * t]);
    }
    rib(o, a, steps, c, g);
    if (!lod)
      rib(
        o,
        a,
        steps.slice(0, -1).map(([v, h, u, t, d]) => [v + t, h, u * 0.085, t * 0.15, d]),
        brass,
        gold
      );
    if (h > 7.5 && w > 0.35) {
      const inlay = steps
        .slice(lod ? 1 : 3, lod ? 4 : 8)
        .map(([v, h, u, t, d]) => [v + t * 1.09, h, u * (lod ? 0.21 : 0.109), t * 0.12, d]);
      rib(o, a, inlay, brass, cold ? fire : lamp);
    }
  }
  function halo(o, r, y, w, c, tilt = 0, spin = 0, ratio = 1, start = 0, len = tau) {
    const n = Math.ceil(((lod ? 18 : 40) * len) / tau);
    let prev;
    for (let i = 0; i <= n; i++) {
      const a = (i * len) / n + start;
      const p = (q, t) => {
        const X = cos(a) * (r + q),
          Z = sin(a) * (r + q) * ratio;
        const z = Z * cos(tilt) - t * sin(tilt);
        return add(o, [X * cos(spin) - z * sin(spin), y + Z * sin(tilt) + t * cos(tilt), X * sin(spin) + z * cos(spin)]);
      };
      const ring = [p(w, 0), p(0, w), p(-w, 0), p(0, -w)];
      if (prev) wall(prev, ring, c);
      prev = ring;
    }
  }
  // Carved luminous lancets at city scale. No flat billboard faces across a portal.
  function lancets(o, r, y, h, n, rows = 1, tone = lamp, panels = 5) {
    each(n, (a, i) => {
      const step = (1 / n) * tau,
        R = r * cos(step * 0.5),
        A = a + step * 0.5;
      const panelWidth = r * sin(step * 0.5);
      const q = (u, v, k = 0) => add(o, polar(A, R + k, y + h * v, -u * panelWidth * sin(A), u * panelWidth * cos(A)));
      for (let j = 0; j < rows; j++) {
        for (let l = 0; l < panels; l++) {
          if (!lod && (i * 19 + j * 9 + l * 3) % 11 < 3) continue;
          const x = ((l + 0.5) * 1.76) / panels - 0.88,
            b = (lod ? 0.56 : 0.4) / panels;
          const U = j / rows,
            V = (j + 0.55) / rows;
          quad(q(x - b, U), q(x - b * 0.89, V), q(x + b * 0.89, V), q(x + b, U), tone);
          if (!lod) mesh.face([q(x - b * 0.89, V), q(x, (j + 0.83) / rows), q(x + b * 0.89, V)], tone);
        }
      }
    });
  }
  function bind(p, r, y, h, n) {
    turn(
      add(p, up(y)),
      [
        [0, r],
        [h * 0.11, r * 1.08, steel],
        [h * 0.2, r * 1.08, gold],
        [h * 0.27, r, brass],
        [h * 0.86, r, onyx],
        [h * 0.93, r * 1.1, steel],
        [h, r * 1.1, brass]
      ],
      n
    );
    lancets(p, r * 1.021, y + h * 0.32, h * 0.52, n, 1, lamp, lod ? 1 : 4);
  }
  function arch(o, a, r, height, w, material) {
    const q = (x, y, z) => add(o, polar(a, r + z, y, -x * sin(a), x * cos(a)));
    for (let s of [-1, 1]) {
      const points = [
        [0, 1],
        [0.3, 0.98],
        [0.62, 0.92],
        [0.78, 0.74],
        [0.93, 0.32],
        [1, 0]
      ];
      let last;
      for (const [t, u] of points) {
        const y = t * height,
          x = s * w * u,
          b = w * (0.12 - 0.07 * t);
        const ring = [q(x, y, b), q(x + b, y, 0), q(x, y, -b), q(x - b, y, 0)];
        if (last) wall(last, ring, material);
        last = ring;
      }
    }
  }
  function spire(p, r, h, c = plate, quality = 1, lean = 0) {
    const n = quality === 2 ? (lod ? 8 : 12) : quality === 1 ? 6 : 4;
    const steps =
      lod || !quality
        ? [
            [0, 1],
            [0.5, 0.75, c],
            [0.59, 0.83, brass],
            [0.68, 0.56, c],
            [1, 0.01, steel, lean]
          ]
        : [
            [0, 1],
            [0.26, 0.91, c],
            [0.29, 0.99, steel],
            [0.31, 0.82, onyx],
            [0.52, 0.68, c],
            [0.54, 0.87, steel],
            [0.55, 0.88, brass],
            [0.57, 0.78, onyx],
            [0.68, 0.58, c],
            [0.71, 0.56, gold],
            [0.72, 0.39, brass],
            [0.88, 0.18, steel, lean * 0.4],
            [1, 0.009, edge, lean]
          ];
    turn(
      p,
      steps.map(([y, b, m, d = 0]) => [y * h, r * b, m, d]),
      n
    );
    if (quality === 2) {
      bind(p, r * 0.927, h * 0.24, h * 0.065, n);
      bind(p, r * 0.86, h * 0.52, h * 0.07, n);
      if (!lod) {
        bind(p, r * 0.6, h * 0.68, h * 0.039, n);
        each(n, (a, i) => {
          const A = a + PI / n;
          const q = (u, v, t) => add(p, polar(A, r * u, h * v, -r * t * sin(A), r * t * cos(A)));
          const k = i % 2 ? edge : brass;
          quad(q(0.573, 0.695, 0.026), q(0.168, 0.891, 0.012), q(0.168, 0.891, -0.012), q(0.573, 0.695, -0.026), k);
          if (i % 2 === 0) arch(add(p, up(h * 0.29)), A, r * 0.871, h * 0.27, r * 0.224, brass);
        });
      }
    }
    if (!quality && h > 2.66) {
      lancets(p, r * 0.978, h * 0.17, h * 0.21, n, 1, lamp, 1);
    }
    if (quality)
      each(n, (a, i) => {
        if (lod && i % 3 === 2 && quality !== 2) return;
        const A = a + PI / n,
          R = r * cos(PI / n);
        const q = (v, t, u) => add(p, polar(A, R * v, h * t, -u * r * sin(A), u * r * cos(A)));
        const slit = (t, c, b) =>
          quad(
            q(1 - t * 0.37, t, -b),
            q(0.97 - t * 0.37, t + 0.087, -b * 0.48),
            q(0.97 - t * 0.37, t + 0.087, b * 0.48),
            q(1 - t * 0.37, t, b),
            c
          );
        slit(0.13, i % 3 ? lamp : fire, lod ? 0.183 : 0.073);
        if (lod) slit(0.36, i % 3 ? lamp : fire, 0.13);
        if (!lod) {
          slit(0.35, i % 3 ? lamp : fire, 0.055);
          rib(
            p,
            a,
            [
              [r * 0.97, 0, 0.12 * r, 0.14 * r],
              [r * 0.9, 0.4 * h, 0.13 * r, 0.11 * r],
              [r * 0.99, 0.57 * h, 0.08 * r, 0.09 * r],
              [r * 0.55, 0.76 * h, 0.01, 0.01]
            ],
            steel,
            i % 2 ? edge : brass
          );
          if (quality === 2 && !(i % 2)) fang(p, a, r * 0.93, h * 0.79, r * 0.18, r * 0.52, plate, brass);
        }
      });
  }
  const O = [0, 0, 0],
    up = (y) => [0, y, 0];
  function deck(r, d = 3, n = 12) {
    turn(
      O,
      [
        [-d, 0.05],
        [-d * 0.52, r * 0.28, onyx],
        [-d * 0.39, r * 0.42, brass],
        [-0.65, r * 0.93, plate],
        [-0.44, r, steel],
        [-0.28, r * 0.95, onyx],
        [-0.13, r * 0.99, brass],
        [0.03, r, steel],
        [0.06, 0.02, onyx]
      ],
      n
    );
    each(n, (a, i) => {
      const h = d * (0.87 + 0.28 * cos(i * 21.2));
      const A = a + PI / n;
      const F = (u, g) => polar(A + (u * PI) / n, r * 1.015 * cos(PI / n), g);
      if (i % 4 !== 1) {
        const lights = lod ? 2 : 8;
        for (let l = 0; l < lights; l++) {
          if (!lod && (i * 3 + l * 5) % 9 < 2) continue;
          const x = ((l + 0.5) * 1.51) / lights - 0.755,
            b = 0.46 / lights;
          quad(F(x - b, -0.37), F(x - b * 0.7, -0.19), F(x + b * 0.7, -0.19), F(x + b, -0.37), i % 4 ? lamp : fire);
        }
      }
      if (!lod)
        for (const y of [-0.49, -0.13]) quad(F(-0.95, y), F(-0.95, y + 0.054), F(0.95, y + 0.054), F(0.95, y), brass);
      rib(
        O,
        a,
        [
          [r * 0.46, -h, 0.016, 0.02],
          [r * 0.77, -0.88, 0.31, 0.25],
          [r, -0.15, 0.22, 0.21],
          [r * 0.98, 0.33, 0.02, 0.02]
        ],
        plate,
        brass
      );
      if (!lod) {
        const b = a + PI / n;
        spire(polar(b, r * 0.68, -0.65), 0.23, -h * 0.55, onyx, 0);

        // Braced undersides and an open maintenance slot, visible from the lower city.
        const foot = polar(b, r * 0.59, -0.76 - h * 0.37);
        for (const s of [-1, 1]) {
          mesh.face([F(0.84 * s, -0.41), F(0.72 * s, -0.56), foot], steel);
          mesh.face([polar(a, r * 0.78, -0.89), F(0.89 * s, -0.44), foot], onyx, 0.64);
        }

        rib(
          O,
          b,
          [
            [r * 0.12, 0.07, 0.07, 0.03],
            [r * 0.86, 0.085, 0.12, 0.08],
            [r * 0.95, 0.09, 0.04, 0.02]
          ],
          plate,
          steel
        );
      }
    });
  }
  // A bastion with cut-back shoulders and pierced vertical galleries.
  function tenement(o, h, r, n = 5, t = plate) {
    turn(
      o,
      [
        [0, r],
        [h * 0.49, r, t],
        [h * 0.51, r * 1.1, brass],
        [h * 0.56, r * 1.1, steel],
        [h * 0.57, r * 0.88, onyx],
        [h * 0.92, r * 0.88, t],
        [h, r * 0.75, brass],
        [h, 0.02, onyx]
      ],
      n
    );
    lancets(o, r * 1.014, h * 0.13, h * 0.32, n, lod ? 1 : 3, lamp, lod ? 1 : 3);
    if (!lod) lancets(o, r * 0.898, h * 0.62, h * 0.28, n, 2, lamp, 3);
  }
  function skyline(r, h, n, c = plate) {
    each(n, (a, i) => {
      const v = 0.51 + 0.49 * rand();
      spire(polar(a, r * (0.79 + 0.2 * rand()), 0.03), (r / n) * 2.35, h * v, i % 4 ? c : steel, lod ? 0 : 1);
    });
  }
  function crown(n, r, h, w, bend, c = plate, g = steel) {
    each(n, (a, i) => fang(O, a, r, h * (i % 2 ? 0.71 : 1), w, bend, c, g, 0.42));
  }
  function dais(y, r, h, c = plate) {
    turn(
      up(y),
      [
        [0, r],
        [h * 0.26, r * 0.98, c],
        [h * 0.31, r, brass],
        [h * 0.73, r * 0.91, c],
        [h * 0.86, r * 0.98, steel],
        [h, r * 0.9, c],
        [h, 0.02, onyx]
      ],
      lod ? 10 : 20
    );
  }
  switch (key) {
    case "black_heart_citadel":
      deck(5.3, 5.8, 16);
      dais(0, 4.7, 2.4);
      spire(up(1.7), 2.02, 22, onyx, 2);
      skyline(3.43, 14.4, 11);
      crown(8, 4.25, 18.3, 0.79, 3.8, onyx, steel);
      halo(O, 3.32, 10, 0.12, brass);
      halo(O, 2.52, 13, 0.065, fire);
      each(4, (a, i) => {
        const p = polar(a, 4.96, 0);
        spire(p, 0.77, 11.4, steel, 1);

        fang(O, a, 4.92, 12.88, 0.5, -2.36, plate, brass);
        rib(
          O,
          a,
          [
            [4.48, 2.1, 0.48, 0.54],
            [5.8, 5.4, 0.51, 0.22],
            [1.11, 9.46, 0.18, 0.11]
          ],
          onyx,
          steel
        );
        rib(
          O,
          a,
          [
            [1.46, 7.23, 0.29, 0.26],
            [5.81, 5.2, 0.35, 0.32],
            [6.68, 6.05, 0.014, 0.017]
          ],
          brass,
          gold
        );
        if (!lod) {
          arch(up(0.22), a + 0.35, 4.78, 4.81, 1.09, brass);
          for (let j = 0; j < 4; j++) spire(polar(a + 0.19 * (j - 1.6), 4.75, 0.49), 0.32, j * 1.19 + 4.4, plate, 0);
        }
      });
      bind(O, 4.77, 1.08, 1.11, 16);
      each(6, (a, i) => spire(polar(a, 2.09, 9.3), 0.43, 7.4 + 0.84 * (i % 2), plate, lod ? 0 : 1));
      break;
    case "kabal_spire":
      deck(3.4, 4);
      spire(O, 1.52, 17, plate, 2);
      skyline(2.14, 8, 7);
      crown(6, 2.83, 12, 0.49, 2.1, onyx, brass);
      break;
    case "inverted_spire":
      deck(3.4, 1.8);
      spire(O, 1.42, 15.7, wine, 2);
      skyline(2.65, 7, 9, onyx);
      crown(6, 2.7, 9, 0.51, -1, steel, brass);
      halo(O, 3.3, 6, 0.22, onyx);
      halo(O, 3.3, 6.21, 0.074, fire);
      break;
    case "archon_bastion":
      deck(4.5);
      dais(0, 4.1, 2.5);
      dais(2.45, 3.2, 2);
      each(6, (a, i) => spire(polar(a, 3.6, 0.1), 0.98, i % 2 ? 7 : 9, plate, 1));
      spire(up(4.3), 1.49, 8.5, onyx, 2);
      halo(O, 2.7, 7, 0.21, brass, 1.1);
      halo(O, 2.39, 7, 0.13, steel, 1.1, 1.4);
      break;
    case "foundations_monument":
      deck(4);
      dais(0, 4, 1.25, ash);
      dais(1.2, 2.8, 0.74, ash);
      each(13, (a) => spire(polar(a, 3.4, 1.1), 0.45, 4.4, marrow, lod ? 0 : 1));
      turn(
        up(1.65),
        [
          [0, 1.8],
          [0.45, 1.34, gold],
          [8.65, 1.01, onyx],
          [10.5, 0.01, brass]
        ],
        4,
        0.78
      );
      crown(4, 1.55, 9, 0.31, -0.34, steel, gold);
      each(4, (a) => {
        const A = a + PI * 0.5 - 0.006;
        rib(
          O,
          A,
          [
            [1.25, 4, 0.012, 0.02],
            [1.24, 6.72, 0.45, 0.28],
            [1.04, 9, 0.01, 0.01]
          ],
          brass,
          gold
        );
        rib(
          O,
          A,
          [
            [1.54, 5.5, 0.012, 0.02],
            [1.54, 6.72, 0.156, 0.14],
            [1.32, 7.97, 0.01, 0.01]
          ],
          fire,
          fire
        );
      });
      break;
    case "grand_crucibael":
    case "spire_pit_arena": {
      const pit = key === "spire_pit_arena",
        r = pit ? 4.6 : 6.25,
        h = pit ? 6 : 3.3;
      deck(r * 0.8, 4);
      turn(
        O,
        [
          [0, r * 0.66],
          [h * 0.54, r * 0.85, plate],
          [h * 0.7, r * 0.92, brass],
          [h, r, plate],
          [h + 0.25, r * 0.96, steel],
          [h + 0.25, r * 0.86, gold],
          [0.38, r * 0.39, wine],
          [0.34, 0.04, liver]
        ],
        lod ? 16 : 32
      );
      each(pit ? 8 : 16, (a, i) => {
        rib(
          O,
          a,
          [
            [r * 0.67, 0, 0.32, 0.28],
            [r, h, 0.46, 0.39],
            [r - 0.7, h + 2.7, 0.01, 0.01]
          ],
          plate,
          steel
        );
        if (i % 2 === 0) fang(O, a, r * 0.77, h + 5, 0.4, pit ? 1.8 : -0.93, onyx, brass);
      });
      const steps = lod ? 3 : 8;
      for (let i = 0; i <= steps; i++)
        halo(O, r * (0.39 + (i / steps) * 0.47), 0.46 + ((h - 0.24) * i) / steps, 0.089, i % 2 ? steel : brass);
      const arcade = pit ? 12 : 24;
      bind(O, r * 0.923, h * 0.676, 0.46, arcade);
      each(arcade, (a, i) => {
        if (!(i % 3)) spire(polar(a, r * 0.93, h - 0.3), 0.45, pit ? 2.45 : 3.85, onyx, lod ? 0 : 1);
        if (!lod) {
          arch(up(h * 0.35), a, r * 0.92, h * 0.65, r * 0.116, brass);
          rib(
            O,
            a,
            [
              [r * 0.43, 0.48, 0.14, 0.08],
              [r * 0.89, h + 0.3, 0.07, 0.07]
            ],
            plate,
            gold
          );
        }
      });
      halo(O, r * 0.88, h * 0.62, 0.108, fire);
      halo(O, r * 0.29, 0.44, 0.066, fire);
      if (pit) crown(4, 3.14, 12.41, 0.4, 2.72);
      break;
    }
    case "skyboard_coliseum":
      deck(4.95);
      skyline(3.29, 4.85, 9);
      for (const s of [-1, 1]) {
        halo(O, 5.5, 5, 0.25, steel, 1.54, s * 0.4, 1.12);
        halo(O, 5.16, 5, 0.074, fire, 1.54, s * 0.4, 1.12);
        halo(O, 5.91, 5, 0.061, brass, 1.54, s * 0.4, 1.12);
        spire([s * 4.52, 0, 0], 0.71, 7.44, onyx, 1);
      }
      break;

    case "coven_glass_spire":
    case "anatomical_opera":
    case "flesh_tower":
    case "bone_pits": {
      const pit = key === "bone_pits",
        g = key === "coven_glass_spire",
        op = key === "anatomical_opera";
      deck(pit ? 5.12 : 4.16, 4);
      if (pit || op) {
        dais(0, 4, 0.91, marrow);
        halo(O, 3.8, 1, 0.15, bone);
        skyline(2.5, pit ? 3 : 5, 12, pit ? bone : liver);
      }
      if (!pit) {
        spire(O, 1.96, op ? 10 : g ? 15.7 : 14, g ? jade : liver, 2);
        for (let j = 0; j < 5; j++) halo(O, 1.95, j * 1.72 + 1, 0.144, bone, 0.18, j);
      }
      const n = op ? 7 : 12;
      each(n, (a, i) => {
        const h = (i % 2 ? 0.66 : 1) * (pit ? 6.7 : g ? 12.3 : 9.6);
        fang(O, a, pit ? 4.1 : 3.49, h, 0.52, pit ? 3.7 : 2.46, g ? jade : marrow, g ? steel : bone);
        if (!lod) spire(polar(a, 3.3, 0), 0.33, h * 0.61, g ? mirror : bone, 1);
      });
      if (g)
        each(3, (a) => {
          const p = polar(a, 3.82, 1);
          turn(
            p,
            [
              [-0.55, 0.02],
              [0.13, 0.77, steel],
              [6, 0.66, jade],
              [6.67, 0.88, steel],
              [7.25, 0.04, brass]
            ],
            8
          );
          bind(p, 0.83, 3, 0.54, 8);
          bind(p, 0.73, 5.76, 0.64, 8);
          rib(
            O,
            a,
            [
              [1.42, 12, 0.01, 0.01],
              [3.79, 7.25, 0.29, 0.28],
              [3.77, 6.34, 0.32, 0.43]
            ],
            onyx,
            steel
          );
        });
      if (!pit && !g && !op)
        each(9, (a, i) => {
          const r = 2.2 + i * 0.05,
            y = i * 1.02 + 0.24;
          const p = polar(a, r, y);
          spire(p, 0.57, 2.5, liver, 0);
          halo(O, 2.38, y, 0.17, i % 3 ? marrow : bone, 0.45, a, 0.84);
        });
      if (op) halo(O, 3.47, 6, 0.22, brass, 1.58);
      break;
    }
    case "webway_gate":
    case "khaines_gate":
    case "aelindrach_rift":
    case "dysjunction_chasm": {
      const kh = key === "khaines_gate",
        w = kh ? 5.5 : 4.26;
      deck(w, 4);
      if (key === "dysjunction_chasm") {
        each(16, (a, i) => {
          const h = 3 + 6 * rand();
          fang(O, a, w * 0.85, h, 0.73, -1, onyx, wine);
          const p = polar(a, 3.6, h * 0.2);
          // Fractured pylons line a torn ring. Their broken shadows point into the aperture.
          turn(
            p,
            [
              [-1.58, 0.01],
              [-0.37, 0.78, onyx],
              [0.38, 0.75, plate],
              [1.23, 0.1, brass]
            ],
            5
          );
          if (!lod) spire(p, 0.42, -3.81, plate, 0);
        });
        for (let j = 0; j < 4; j++)
          halo(
            O,
            3.51 - 0.18 * j,
            1.12 + j * 0.42,
            j ? 0.094 : 0.19,
            j % 2 ? fire : wine,
            0.14 * j,
            2.4 * j,
            0.91,
            j * 1.94,
            3.19
          );
        break;
      }
      for (let i = 0; i < 5; i++) {
        const r = w * (0.65 + i * 0.096);
        halo(
          O,
          r,
          w + 1,
          0.11 + i * 0.026,
          i === 0 ? fire : i % 2 ? steel : brass,
          1.57,
          i % 2 ? 0.13 : -0.13,
          1.12,
          rift ? i * 0.8 : 0,
          rift ? 4.9 : tau
        );
      }
      if (rift)
        each(10, (a, i) => {
          const x = cos(a) * 3.76,
            z = sin(a) * 2.46;
          spire([x, 0, z], 0.41, 1.3 + 2 * (i % 3), wine, 0, 0.54);
        });
      for (const s of [-1, 1]) {
        const a = s === 1 ? 0 : PI;
        fang(O, a, w * 0.72, w * 3.1, 0.79, w * 0.72, onyx, steel);
        spire([s * w, 0.01, 0.58], 0.82, w * 2.15, plate, 1);
        spire([s * w * 0.86, 0.01, -1.37], 0.72, w * 1.89, plate, 1);
      }
      each(lod ? 16 : 32, (a, i) => {
        const shell = w * 1.01,
          inner = w * (i % 4 ? 0.75 : 0.62),
          outer = w * (i % 4 ? 1.06 : 1.23);
        const p = (u, r, z) => [cos(a + u) * r, w + 1 + sin(a + u) * r * 1.12, z];
        if (rift && i % 3 === 0) return;
        const c = rift ? wine : i % 4 ? brass : steel;
        const b = lod ? 0.075 : 0.044;
        const k = p(0, inner, 0.12),
          q = p(-b, shell, 0.21),
          v = p(0, outer, -0.11),
          f = p(b, shell, 0.19);
        quad(k, q, v, f, c);
        if (!lod) {
          quad(k, q, p(0, outer, 0.51), f, steel);
          mesh.face([p(-b * 0.46, shell, 0.42), p(0, outer, 0.6), p(b * 0.46, shell, 0.42)], fire);
        }
      });
      if (kh) {
        each(12, (a) => spire(polar(a, w * 0.84, 0), 0.36, 2.4, steel, 1));
        fang(O, 0, 0.06, 13, 0.44, 0, wine, gold);
      }
      break;
    }
    case "vertinex_hangar":
    case "obsidian_starport":
    case "subrealm_island": {
      const port = key === "obsidian_starport",
        realm = key === "subrealm_island";
      deck(realm ? 6.4 : 4.6, realm ? 5.7 : 3.25);
      skyline(2.9, port ? 9 : 5.7, 9, realm ? jade : plate);
      spire(O, 1.36, port ? 15 : 7.6, plate, 2);
      each(realm ? 6 : port ? 8 : 4, (a, i) => {
        const l = realm ? 6.3 : i % 2 ? 6.75 : 8.31;
        for (const s of [-1, 1])
          rib(
            O,
            a,
            [
              [2, 0.22, 0.38, 0.42, s * 0.62],
              [l * 0.67, 0.69, 0.32, 0.54, s * 0.86],
              [l, 1.3, 0.16, 0.29, s * 0.5],
              [l + 0.67, 2, 0.012, 0.014, s * 0.41]
            ],
            steel,
            brass
          );
        spire(polar(a, l * 0.59, 0.1), 0.43, 3.15, onyx, 1);
      });
      if (port) {
        bind(O, 4.21, 0.51, 0.79, 16);
        each(8, (a, i) => {
          const h = i % 2 ? 6.7 : 8.61;
          const lift = [0, 1.37, 0];
          rib(
            lift,
            a,
            [
              [1.13, 3.81, 0.71, 0.51],
              [4.12, 2.25, 0.57, 0.53],
              [h, 0.63, 0.1, 0.18],
              [h + 0.51, 1.27, 0.01, 0.01]
            ],
            onyx,
            steel
          );
          rib(
            lift,
            a,
            [
              [0.82, 3.69, 0.13, 0.11],
              [3.99, 2.32, 0.19, 0.16],
              [h, 0.89, 0.06, 0.062]
            ],
            brass,
            gold
          );
          if (!lod)
            for (const s of [-1, 1])
              for (let j = 0; j < 9; j++) {
                const r = 3 + j * 0.43;
                rib(
                  O,
                  a,
                  [
                    [r, 0.51 + j * 0.11, 0.08, 0.04, s * 0.88],
                    [r + 0.06, 1.13 + j * 0.11, 0.075, 0.04, s * 0.78]
                  ],
                  j % 3 ? plate : lamp,
                  brass
                );
              }
        });
      }
      if (realm) halo(O, 6.53, 1.7, 0.13, steel, 0.23);
      break;
    }
    case "incubus_shrine":
      deck(3.82);
      spire(O, 1.46, 10, onyx, 2);
      crown(6, 3, 13, 0.55, 2.84, wine, brass);
      halo(O, 2.96, 5, 0.24, gold, 1.57);
      break;
    case "scourge_aerie":
      each(3, (a) => {
        const o = up(4.6);
        rib(
          o,
          a,
          [
            [0.5, 0.9, 0.42, 0.25],
            [2.43, 0.78, 0.37, 0.22],
            [5, 1.42, 0.02, 0.025]
          ],
          plate,
          steel
        );
        fang(o, a, 1.32, 6.83, 0.34, -1.94, steel, edge);
      });
      deck(2.9, 5);
      spire(O, 1.37, 16, steel, 2);
      each(6, (a) => fang(O, a, 0.91, 11, 0.51, -3.3, steel, brass));
      halo(O, 2.38, 6, 0.23, plate);
      break;
    case "iconoclast_mound":
    case "sprawls_ruin":
    case "null_city_enclave":
    case "slave_promenade": {
      const rich = key === "slave_promenade",
        nullcity = key === "null_city_enclave";
      deck(nullcity ? 5.6 : 4.73, 3.31, 16);
      dais(0, 3.85, 1.29, ash);
      each(14, (a, i) => {
        const h = 0.68 + (rich ? 3.9 : nullcity ? 4.6 : 2.7) * rand();
        tenement(polar(a, 4.02, 0), h, 0.72, 4, i % 3 ? plate : ash);
        if (!lod) spire(polar(a, 4.02, h), 0.24, h * 0.42, onyx, 0);
      });
      skyline(2.73, nullcity ? 6 : 4, 14, onyx);
      spire(O, 1.45, nullcity ? 9 : 6.53, rich ? brass : ash, 2);
      if (rich) {
        halo(O, 4.4, 3.68, 0.22, gold);
        halo(O, 4.15, 3.56, 0.14, lamp);
      }
      if (key === "iconoclast_mound") halo(O, 4.93, 2, 0.53, ash, 0.87, 2, 1, 0.5, 3.86);
      if (nullcity) {
        skyline(1.43, 7.15, 7, plate);
        each(4, (a) => fang(O, a, 5.1, 6.53, 0.39, -1.23, onyx, brass));
      }
      if (rich) each(8, (a) => arch(up(0.1), a, 4.4, 4.9, 1.59, gold));
      break;
    }
    case "river": {
      // Divided wharf. Both banks follow the same meandering toxic canal.
      const n = lod ? 14 : 28;
      const bank = (i, k, y) => {
        const x = (i / n) * 12.6 - 6.3;
        return [x, y, k + sin(x * 0.67) * 0.71];
      };
      for (let i = 0; i < n; i++) {
        quad(bank(i, -0.97, 0.04), bank(i, 1, 0.04), bank(i + 1, 1, 0.04), bank(i + 1, -0.97, 0.04), jade);
        for (const s of [-1, 1]) {
          const end = (u, k, y) => bank(i + u, k * s, y);
          quad(end(0, 1.04, 0.61), end(0, 0.94, -1.23), end(1, 0.94, -1.23), end(1, 1.04, 0.61), plate);
          quad(end(0, 1, 0.57), end(1, 1, 0.57), end(1, 2.7, 0.64), end(0, 2.7, 0.64), onyx);
          quad(end(0, 2.7, 0.64), end(1, 2.7, 0.64), end(1, 2.7, -0.81), end(0, 2.7, -0.81), ash);
          quad(end(0, 2.7, -0.81), end(1, 2.7, -0.81), end(1, 0.94, -1.23), end(0, 0.94, -1.23), onyx);
          quad(end(0, 0.83, 0.053), end(1, 0.83, 0.053), end(1, 0.9, 0.053), end(0, 0.9, 0.053), fire);
          if (!lod)
            for (const d of [0.14, 0.43, 0.72]) {
              const a = d + Math.sin(i * 2.7 + d * 6) * 0.12,
                b = a + (i % 4) * 0.018;
              mesh.face([end(0.15, a, 0.056), end(0.87, b, 0.056), end(0.62, a + 0.033, 0.056)], i % 2 ? fire : oil);
            }
        }
      }
      for (const s of [-1, 1]) {
        for (let j = 0; j < 7; j++) {
          const p = bank((j * n) / 8 + n / 8, s * 2.17, 0.53);
          const h = 0.95 + rand() * 1.24;
          tenement(p, h, 0.57, 4, oil);
          spire(add(p, up(0.42 * h)), 0.46, h * 1.04, plate, lod ? 0 : 1);
          spire(add(p, up(-1.25)), 0.56, -h, onyx, 0);
        }
      }
      for (const X of [-3, 2]) {
        const z = sin(X * 0.67) * 0.71,
          mid = [X, 0.64, z];
        for (const q of [-1, 1]) {
          const b = add(mid, [0.56 * q, 0, 0]);
          arch(b, 0, 0, 1.74, 2.34, steel);
          rib(
            mid,
            PI * 0.5,
            [
              [q * 2.71, 0, 0.49, 0.18],
              [q * 1.2, 1.33, 0.55, 0.13],
              [0, 1.6, 0.59, 0.19]
            ],
            plate,
            brass
          );
          spire(add(mid, [0, 0.15, q * 1.14]), 0.39, 4.52, plate, lod ? 0 : 1);
        }
      }
      break;
    }
    case "marches": {
      // A cutaway of a pocket world with an offset citadel, a second plateau and a lone moon ring.
      turn(
        O,
        [
          [-5, 0.05],
          [-4.8, 1.5, onyx],
          [-4.03, 3.54, oil],
          [-2.8, 4.89, jade],
          [-1.2, 5.55, oil],
          [0, 5.7, plate],
          [0.11, 4.77, brass],
          [0.05, 0.01, oil]
        ],
        lod ? 16 : 32
      );
      each(16, (a, i) => {
        const r = 3.63 + 0.99 * cos(i * 1.98);
        const h = 1 + rand() * 2.4;
        turn(
          polar(a, r, 0),
          [
            [0, 1.42],
            [h * 0.47, 1.1, oil],
            [h * 0.61, 0.77, plate],
            [h * 0.88, 0.34, steel, 0.14, 0.21],
            [h, 0.02, bone, 0.18, 0.27]
          ],
          7,
          a
        );
        if (!lod) for (const s of [-1, 1]) spire(polar(a + s * 0.11, r + 0.44, 0), 0.55, h * 0.79, jade, 0);
      });
      halo(O, 6.83, -0.44, 0.113, brass, 0.55, 0.79);
      halo(O, 6.43, -0.44, 0.063, steel, 0.55, 0.79);
      const castle = [-1.42, 0.24, 0];
      tenement(castle, 3.89, 2, 8, ash);
      spire(add(castle, up(3.77)), 1.44, 4.36, bone, 2);
      each(6, (a) => spire(polar(a, 1.87, 0.1, -1.42), 0.63, 5.12, steel, lod ? 0 : 1));
      break;
    }
    case "carmine": {
      // Two hostile harbour authorities, separated by the gap between their loading piers.
      for (const side of [-1, 1]) {
        const P = [side * 3.4, 0, 0];
        turn(
          P,
          [
            [-3.61, 0.01],
            [-0.83, 2.43, onyx],
            [-0.28, 2.81, wine],
            [0.03, 2.62, plate],
            [0.05, 0.01, liver]
          ],
          10
        );
        spire(P, 1.22, 10.8 + side * 2.2, side > 0 ? wine : onyx, 2, -side * 1.3);
        each(6, (a, i) => spire(polar(a, 1.73, 0, P[0]), 0.51, 2.88 + rand() * 3, ash, lod ? 0 : 1));
        for (let i = 0; i < 5; i++) {
          const a = (i - 2) * 0.7 + (side > 0 ? 0 : PI),
            l = 3.1 + (i % 2) * 1.9;
          rib(
            P,
            a,
            [
              [0.8, 0, 0.5, 0.5],
              [l, 0.25, 0.49, 0.32],
              [l + 1.25, 1.25, 0.04, 0.06]
            ],
            liver,
            steel
          );
          rib(
            P,
            a,
            [
              [1, 0.37, 0.11, 0.08],
              [l, 0.6, 0.16, 0.12],
              [l + 0.67, 0.97, 0.05, 0.04]
            ],
            fire,
            brass
          );
        }
      }
      for (const q of [-1, 1]) arch(O, PI * 0.5, 1.1 * q, 3.87, 3.3, steel);
      break;
    }
    case "old_city": {
      // Segmented industrial furnace block and chimneys.
      deck(4.65, 4.3, 14);
      dais(0, 3.74, 2.11, ash);
      bind(O, 3.64, 1, 0.82, 14);
      for (let i = 0; i < 7; i++) {
        const p = polar((i * tau) / 7, 2.6, 1.9),
          h = 2.7 + rand() * 6.65;
        turn(
          p,
          [
            [0, 1.04],
            [h * 0.43, 0.89, onyx],
            [h * 0.48, 0.94, brass],
            [h, 0.63, plate],
            [h + 0.26, 0.74, brass],
            [h + 0.42, 0.7, edge],
            [h + 0.42, 0.51, steel],
            [h - 0.66, 0.49, liver],
            [h - 0.66, 0.03, fire]
          ],
          8
        );
        bind(p, 0.91, h * 0.36, 0.62, 8);
        bind(p, 0.73, h - 0.96, 0.51, 8);
        if (!lod)
          each(4, (a) =>
            rib(
              p,
              a,
              [
                [0.93, 0, 0.17, 0.14],
                [0.7, h, 0.13, 0.15],
                [0.77, h + 1, 0.007, 0.01]
              ],
              plate,
              brass
            )
          );
      }
      halo(O, 3.52, 2.53, 0.39, brass);
      halo(O, 3.52, 2.85, 0.13, fire);
      spire(up(2), 1.2, 8.5, onyx, 2);
      break;
    }
    case "pandaimon": {
      // Shipyard with a nearly completed keel on four ribbed cradles.
      deck(6.23, 5.62, 16);
      for (let j = 0; j < 5; j++) {
        const x = j * 2.04 - 4.08,
          extent = 3.01 + 0.7 * cos(j - 2);
        const p = [x, 0.13, 0];
        for (const s of [-1, 1]) {
          const a = s * PI * 0.5;
          fang(p, a, extent, 5.1 + cos(j - 2) * 2.1, 0.42, extent * 0.87, steel, brass, 0.42);
          spire(add(p, [0, 0, s * extent]), 0.45, 3.43, onyx, lod ? 0 : 1);
          if (!lod)
            rib(
              p,
              a,
              [
                [0, 1.12, 0.13, 0.1],
                [extent, 0.71, 0.24, 0.14],
                [extent + 0.7, 1.77, 0.04, 0.03]
              ],
              steel,
              brass
            );
        }
      }
      const keel = [0, 3.1, 0];
      rib(
        keel,
        0,
        [
          [-6.58, -0.2, 0.03, 0.03],
          [-4.4, 0, 1.21, 0.56],
          [1, 0.42, 1.62, 1.08],
          [5.3, 0.91, 0.93, 0.6],
          [7.28, 2, 0.017, 0.024]
        ],
        onyx,
        steel
      );
      for (const s of [-1, 1])
        rib(
          keel,
          0,
          [
            [-6.8, 0, 0.02, 0.02, s * 2],
            [-3.1, 0.11, 0.45, 0.54, s * 1.5],
            [3, 0.87, 0.19, 0.25, s * 0.61]
          ],
          brass,
          edge
        );
      spire([-5.34, 0.08, 0], 0.73, 9.28, plate, 1);
      break;
    }
    default:
      throw Error(key);
  }
  architecture(mesh, { turn, arch });
  return mesh.write(new URL((lod ? "lod/" : "") + key + ".glb", root));
}
for (const key of Object.keys(COMMORRAGH_ASSETS)) console.log(key, sculpt(key, true), sculpt(key, false));
