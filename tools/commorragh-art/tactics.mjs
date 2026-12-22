// Offline production tool. Launch Chromium headlessly using the locally installed Playwright.
import { tacticalLayout } from "../../module/apps/sector/webway/commorragh/tactics.mjs";
import { writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url);
let chromium;
try {
  chromium = require("playwright").chromium;
} catch {
  chromium = require(path.join(process.env.APPDATA, "npm/node_modules/@playwright/cli/node_modules/playwright")).chromium;
}
const dir = new URL("../../assets/sector/commorragh-battlemaps/", import.meta.url);
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM_HEADLESS,
  args: ["--disable-gpu"]
});
try {
  const pg = await browser.newPage();
  for (const kind of ["arena", "docks", "spire"]) {
    const url = await pg.evaluate(
      ({ kind, borders, covers }) => {
        const w = 3200,
          h = 2400,
          X = 1600,
          Y = 1180,
          T = Math.PI * 2;
        const a = document.createElement("canvas");
        a.width = w;
        a.height = h;
        const c = a.getContext("2d", { alpha: false, willReadFrequently: true });
        let seed = 437;
        const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
        const gold = "#b18b5f",
          iron = "#495356",
          pit = "#070b11",
          steel = "#95a1a0",
          rust = "#703822",
          red = "#d85235";
        const rect = (x, y, W, H, f) => {
          c.fillStyle = f;
          c.fillRect(x, y, W, H);
        };
        const line = (x, y, u, v, col, size = 2) => {
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(u, v);
          c.strokeStyle = col;
          c.lineWidth = size;
          c.stroke();
        };
        function circle(x, y, R, f, t = 0, k = 1) {
          c.beginPath();
          c.ellipse(x, y, R, R * k, 0, 0, T);
          if (t) {
            c.lineWidth = t;
            c.strokeStyle = f;
            c.stroke();
          } else {
            c.fillStyle = f;
            c.fill();
          }
        }
        function glow(x, y, R, col) {
          const g = c.createRadialGradient(x, y, 0, x, y, R);
          g.addColorStop(0, col);
          g.addColorStop(1, "transparent");
          rect(x - R, y - R, 2 * R, 2 * R, g);
        }
        function flame(x, y, col) {
          glow(x, y, 136, col + "70");
          glow(x, y, 51, col);
          circle(x, y, 10, "#ffe9b2");
        }
        function polar(x, y, n, cb) {
          for (let i = 0; i < n; i++) {
            c.save();
            c.translate(x, y);
            c.rotate((i * T) / n);
            cb(i);
            c.restore();
          }
        }
        function blade(x, y, L, W, col) {
          c.beginPath();
          c.moveTo(x, y - L);
          c.quadraticCurveTo(x - W, y - L * 0.3, x, y);
          c.quadraticCurveTo(x + W, y - L * 0.3, x, y - L);
          c.fillStyle = col;
          c.fill();
          line(x, y - L, x, y, gold, 2);
        }
        function panel(x, y, U, V, f) {
          rect(x, y, U, V, pit);
          rect(x + 3, y + 3, U - 6, V - 6, f);
          line(x + 3, y + 3, x + U - 6, y + 3, "#b8b8b43b", 3);
          line(x + 3, y + 3, x + 3, y + V - 6, "#b8b8b430", 3);
          for (const i of [x + 12, x + U - 12]) for (const j of [y + 12, y + V - 12]) circle(i, j, 3, "#10151a");
        }
        rect(0, 0, w, h, "#101118");
        for (let i = 0; i < 1300; i++) {
          let x = r() * w,
            y = r() * h,
            L = 28 + 170 * r();
          rect(x, y, L * 0.52, L, "#080c14");
          for (let j = 0; j < 13; j++) rect(x + r() * L * 0.45, y + r() * L, 3, 7, r() < 0.25 ? "#dc8152" : "#394349");
        }
        for (let y = 0; y < 2400; y += 300)
          for (let x = 400; x < 2800; x += 400) {
            panel(x, y, 400, 300, r() < 0.5 ? "#353c40" : "#30373b");
            for (let i = 0; i < 24; i++) rect(x + 22 + r() * 338, y + 30 + r() * 224, 18, 2, "#d7e1d70f");
          }
        if (kind === "arena") {
          rect(0, 0, w, h, "#130d13");
          for (let R = 1920; R >= 1280; R -= 63) {
            circle(X, Y, R, "#271d21", 56, 0.802);
            circle(X, Y, R + 24, rust, 4, 0.802);
          }
          for (let j = 0; j < 3700; j++) {
            let v = r() * T,
              b = 1360 + 535 * r();
            circle(X + b * Math.cos(v), Y + b * 0.802 * Math.sin(v), 4 + r() * 8, r() < 0.1 ? "#bd6338" : "#0a0a11");
          }
          circle(X, Y, 1310, "#493935", 0, 0.802);
          for (let i = 0; i < 1800; i++)
            glow(X + 2600 * (r() - 0.5), Y + 2080 * (r() - 0.5), 24 + 115 * r(), r() < 0.4 ? "#97614a31" : "#07080f50");
          c.save();
          c.translate(X, Y);
          c.scale(1, 0.802);
          polar(0, 0, 48, (i) => {
            line(0, 550, 0, 1300, "#100d134f", 4);
            blade(0, 1240, 235, 44, "#1b1820ad");
          });
          for (let R of [240, 265, 430, 480, 515, 883, 907, 1210, 1255])
            circle(0, 0, R, R === 480 ? gold : "#19161b99", R === 480 ? 8 : 5);
          polar(0, 0, 8, (i) => {
            blade(0, -95, i % 2 ? 213 : 349, 77, "#23171b");
            blade(0, -140, 112, 26, rust);
          });
          circle(0, 0, 87, "#131114");
          circle(0, 0, 76, gold, 6);
          c.restore();
          for (let i = 0; i < 34; i++) {
            let x = X + 1800 * (r() - 0.5),
              y = Y + 1400 * (r() - 0.5);
            for (let j = 0; j < 100; j++) {
              let q = r() * T,
                d = r() ** 3 * 108;
              circle(x + d * Math.cos(q), y + d * Math.sin(q), 1 + 10 * r() ** 5, "#4e0a09b0");
            }
          }
          for (let y of [0, 2150]) {
            panel(1350, y, 500, 250, "#392c2a");
            for (let j = 0; j < 8; j++) line(1360, y + 18 + j * 30, 1840, y + 18 + j * 30, "#17131a", 5);
          }
        }
        if (kind === "docks") {
          for (let x of [500, 2450]) {
            rect(x, 0, 250, h, "#20272b");
            for (let y = 0; y < h; y += 54) {
              line(x + 18, y, x + 212, y + 44, iron, 10);
              line(x + 10, y, x + 205, y + 42, pit, 4);
            }
          }
          for (let x of [850, 1400, 1800, 2350]) {
            rect(x - 30, 0, 60, h, pit);
            rect(x - 13, 0, 26, h, iron);
            rect(x - 6, 0, 4, h, steel);
            for (let y = 10; y < h; y += 115) panel(x - 25, y, 50, 37, iron);
          }
          for (let y = 150; y < 2400; y += 490)
            for (let x of [0, 2650]) {
              panel(x, y, 530, 117, "#282e33");
              for (let i = 0; i < 15; i++) line(x + i * 34, y + 19, x + i * 34 + 31, y + 91, gold, 11);
              flame(x + 256, y + 50, "#f97028");
            }
          for (let x of [1220, 1980]) for (let i = 0; i < 29; i++) rect(x, 10 + i * 84, 7, 51, "#b77f3a");
          for (let i = 0; i < 4; i++) {
            const y = 280 + i * 590;
            line(1460, y, 1600, y - 76, "#b38348", 17);
            line(1600, y - 76, 1740, y, "#b38348", 17);
          }
        }
        if (kind === "spire") {
          for (let x of [760, 2440])
            for (let y of [190, 880, 1570, 2260]) {
              circle(x, y, 335, pit, 19);
              circle(x, y, 311, gold, 4);
              polar(x, y, 24, (i) => blade(0, -159, 137, 19, "#101819"));
            }
          rect(1240, 0, 720, h, "#481c23");
          for (let x of [1245, 1280, 1305, 1895, 1920, 1955]) rect(x, 0, 5, h, gold);
          for (let y = 0; y < h; y += 80) for (let x of [1271, 1929]) blade(x, y, 75, 27, "#221620");
          circle(X, Y, 530, "#10141c");
          circle(X, Y, 514, gold, 7);
          circle(X, Y, 488, iron, 19);
          const brass = "#836146";
          polar(X, Y, 24, (i) => {
            blade(0, -120, i % 2 ? 260 : 348, 72, i % 2 ? "#28323b" : "#44474a");
            blade(0, -285, 75, 16, brass);
          });
          circle(X, Y, 144, gold, 6);
          circle(X, Y, 110, iron, 6);
          polar(X, Y, 8, (i) => blade(0, 0, 105, 22, brass));
        }
        for (const [x, y, u, v] of borders) {
          line(x, y, u, v, pit, 61);
          line(x, y, u, v, iron, 45);
          line(x, y, u, v, gold, 6);
          for (let j = 0; j < 6; j++) {
            const p = x + ((u - x) * j) / 6,
              q = y + ((v - y) * j) / 6;
            circle(p, q, 10, pit);
            circle(p, q, 5, steel);
            if (!j || kind !== "arena") flame(p, q, kind === "spire" ? "#65c5bc" : "#ff7935");
          }
        }
        for (const { x, y, w: U, h: V, style } of covers) {
          const A = x + U / 2,
            B = y + V / 2;
          c.save();
          c.shadowColor = "#000";
          c.shadowBlur = 42;
          c.shadowOffsetX = 16;
          c.shadowOffsetY = 27;
          rect(x, y, U, V, pit);
          c.restore();
          panel(x, y, U, V, iron);
          panel(x + 10, y + 10, U - 20, V - 20, pit);
          if (style === "pylon") {
            circle(A, B, 85, iron);
            circle(A, B, 76, gold, 6);
            circle(A, B, 69, pit);
            polar(A, B, 8, (i) => {
              blade(0, -9, 80, 40, i % 2 ? steel : iron);
            });
            circle(A, B, 37, pit);
            circle(A, B, 30, gold, 6);
            flame(A, B, "#fb6430");
          } else if (style === "cargo") {
            for (let i = 0; i < U; i += 100)
              for (let j = 0; j < V; j += 100) {
                const u = x + i,
                  v = y + j;
                panel(u + 4, v + 4, 92, 92, r() > 0.5 ? "#704736" : "#41494c");
                for (let k = 0; k < 6; k++) rect(u + 18 + k * 12, v + 21, 5, 58, pit);
                line(u + 15, v + 13, u + 85, v + 87, gold, 5);
                line(u + 85, v + 13, u + 15, v + 87, gold, 5);
              }
            flame(x + 16, y + 16, "#fc6b31");
          } else {
            for (let i = 0; i < 4; i++) line(i % 2 ? x + U - 15 : x + 15, i < 2 ? y + 15 : y + V - 15, A, B, gold, 7);
            circle(A, B, 34, iron);
            circle(A, B, 20, pit);
            flame(A, B, "#e64427");
          }
        }
        for (let i = 0; i < 25000; i++) {
          const x = w * r(),
            y = h * r();
          line(x, y, x + 20 * r(), y + 10 * r(), r() < 0.5 ? "#04051550" : "#c6af8a21", 1.8);
        }
        const img = c.getImageData(0, 0, w, h),
          d = img.data;
        for (let y = 0, j = 0; y < h; y++)
          for (let x = 0; x < w; x++, j += 4) {
            const k = 1.34 - 0.38 * ((x - X) ** 2 / X ** 2 + (y - Y) ** 2 / Y ** 2),
              v = (r() - 0.5) * 18;
            d[j] = k * d[j] + v;
            d[j + 1] = k * d[j + 1] + v;
            d[j + 2] = k * d[j + 2] + v;
          }
        c.putImageData(img, 0, 0);
        return a.toDataURL("image/webp", 0.94).split(",")[1];
      },
      { kind, ...tacticalLayout(kind) }
    );
    const bytes = Buffer.from(url, "base64");
    writeFileSync(new URL(kind + ".webp", dir), bytes);
    console.log(kind, bytes.length);
  }
} finally {
  await browser.close();
}
