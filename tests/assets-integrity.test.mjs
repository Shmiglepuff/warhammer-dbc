import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const ASSETS = path.join(ROOT, "assets");

const REQUIRED_FILES = [
  "aquila-white.png",
  "Chaos.png",
  "NightLords.png",
  "mechanicus.png",
  "renegade.png",
  "ui-icons/check.svg",
  "ui-icons/cross.svg",
  "cogitator/bezel-corner.svg",
  "cogitator/cable-gland.svg",
  "cogitator/hit-matrix.svg",
  "cogitator/metal-grain.webp",
  "cogitator/scans/scan-human.webp",
  "cogitator/scans/scan-astartes.webp",
  "themes/banner-imperium.webp",
  "themes/banner-chaos.webp",
  "themes/banner-night.webp"
];

const REQUIRED_DIRS_MIN_FILES = {
  fonts: 60,
  "icons/gi": 300,
  "item-icons": 80,
  "cogitator/scans": 56,
  "elite-icons": 20,
  "rogue-trader/icons": 15,
  bestiary: 200,
  body: 36,
  "chargen-art": 50,
  sector: 70,
  ships: 400,
  "tarot-card": 70,
  virtues: 5
};

function countFiles(dir) {
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) n += countFiles(p);
    else n++;
  }
  return n;
}

test("all core static assets, fonts, icons, sigils, and scans exist in assets/", () => {
  for (const rel of REQUIRED_FILES) {
    const full = path.join(ASSETS, ...rel.split("/"));
    assert.ok(fs.existsSync(full), `Missing required asset: assets/${rel}`);
  }
  for (const [relDir, minCount] of Object.entries(REQUIRED_DIRS_MIN_FILES)) {
    const fullDir = path.join(ASSETS, ...relDir.split("/"));
    const count = countFiles(fullDir);
    assert.ok(count >= minCount, `Expected at least ${minCount} files in assets/${relDir}, got ${count}`);
  }
  const fontsCss = fs.readFileSync(path.join(ROOT, "styles/themes/fonts.css"), "utf8");
  const referencedFonts = new Set();
  for (const m of fontsCss.matchAll(/url\("\.\.\/\.\.\/assets\/fonts\/([^"]+)"\)/g)) {
    referencedFonts.add(m[1]);
    assert.ok(fs.existsSync(path.join(ASSETS, "fonts", m[1])), `Missing font referenced in fonts.css: ${m[1]}`);
  }
  for (const f of fs.readdirSync(path.join(ASSETS, "fonts"))) {
    assert.ok(referencedFonts.has(f), `Orphan unreferenced font file in assets/fonts/: ${f}`);
  }
});
