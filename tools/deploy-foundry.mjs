// tools/deploy-foundry.mjs
// Безопасное зеркалирование исходного кода и 3D/4K-ассетов сектора в живой Foundry VTT
// (C:\Users\User\AppData\Local\FoundryVTT\Data\systems\warhammer-dbc).
// НИКОГДА не трогает packs/ (где находятся LevelDB-базы работающего Foundry).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SECTOR_MODEL_IDS } from "../module/apps/sector/sector-models.mjs";
import { WEBWAY_GLB_FILES, WEBWAY_HORIZON_GLB_FILES } from "../module/apps/sector/webway/webway-webgl.mjs";
import { COMMORRAGH_GLB_FILES } from "../module/apps/sector/webway/webway-diorama-webgl.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_DEST = "C:\\Users\\User\\AppData\\Local\\FoundryVTT\\Data\\systems\\warhammer-dbc";

const SYNC_FILES = ["warhammer-dbc.mjs", "system.json"];
const SYNC_DIRS = ["module", "styles", "templates", "lang", "assets/sector", "assets/rogue-trader", "assets/themes"];

function mirrorDir(srcDir, dstDir, stats) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(dstDir, { recursive: true });
  const srcEntries = fs.readdirSync(srcDir, { withFileTypes: true });
  const keepNames = new Set(srcEntries.map(e => e.name));

  if (fs.existsSync(dstDir)) {
    for (const existing of fs.readdirSync(dstDir, { withFileTypes: true })) {
      if (!keepNames.has(existing.name)) {
        const rmPath = path.join(dstDir, existing.name);
        fs.rmSync(rmPath, { recursive: true, force: true });
        stats.removed += 1;
      }
    }
  }

  for (const entry of srcEntries) {
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      mirrorDir(srcPath, dstPath, stats);
    } else if (entry.isFile()) {
      const sStat = fs.statSync(srcPath);
      const dStat = fs.existsSync(dstPath) ? fs.statSync(dstPath) : null;
      if (!dStat || dStat.size !== sStat.size || Math.floor(dStat.mtimeMs) !== Math.floor(sStat.mtimeMs)) {
        fs.copyFileSync(srcPath, dstPath);
        try { fs.utimesSync(dstPath, sStat.atime, sStat.mtime); } catch { /* ignore */ }
        stats.copied += 1;
      } else {
        stats.skipped += 1;
      }
    }
  }
}

function assertExactFile(relPath, destRoot) {
  const srcPath = path.join(ROOT, relPath);
  const dstPath = path.join(destRoot, relPath);
  if (!fs.existsSync(srcPath)) throw new Error(`Missing source asset: ${srcPath}`);
  if (!fs.existsSync(dstPath)) throw new Error(`Deploy verification failed — missing at destination: ${dstPath}`);
  const sSz = fs.statSync(srcPath).size;
  const dSz = fs.statSync(dstPath).size;
  if (sSz !== dSz) throw new Error(`Size mismatch for ${relPath}: src=${sSz}, dst=${dSz}`);
  return dSz;
}

function main() {
  const destRoot = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_DEST;
  if (!fs.existsSync(destRoot)) {
    throw new Error(`Foundry system target directory does not exist: ${destRoot}`);
  }

  const stats = { copied: 0, skipped: 0, removed: 0 };

  for (const rel of SYNC_FILES) {
    const src = path.join(ROOT, rel);
    const dst = path.join(destRoot, rel);
    if (!fs.existsSync(src)) continue;
    fs.copyFileSync(src, dst);
    stats.copied += 1;
  }

  for (const relDir of SYNC_DIRS) {
    if (relDir.startsWith("packs")) continue;
    mirrorDir(path.join(ROOT, relDir), path.join(destRoot, relDir), stats);
  }

  // Проверка всех Meshy GLB-моделей (оригиналы + LOD) и 4K-карт
  const modelIds = Object.values(SECTOR_MODEL_IDS).map(v => v.file);
  for (const file of modelIds) {
    assertExactFile(path.join("assets/sector/models/silence-reach", file), destRoot);
    assertExactFile(path.join("assets/sector/models/silence-reach/lod", file), destRoot);
  }
  const wwFiles = Object.values(WEBWAY_GLB_FILES);
  for (const file of wwFiles) {
    assertExactFile(path.join("assets/sector/models/webway", file), destRoot);
    assertExactFile(path.join("assets/sector/models/webway/lod", file), destRoot);
  }
  const wwHorizonFiles = Object.values(WEBWAY_HORIZON_GLB_FILES);
  for (const file of wwHorizonFiles) {
    assertExactFile(path.join("assets/sector/models/webway", file), destRoot);
    assertExactFile(path.join("assets/sector/models/webway/lod", file), destRoot);
  }
  const commFiles = Object.values(COMMORRAGH_GLB_FILES);
  for (const file of commFiles) {
    assertExactFile(path.join("assets/sector/models/webway", file), destRoot);
    assertExactFile(path.join("assets/sector/models/webway/lod", file), destRoot);
  }
  for (const mapFile of ["silence-reach-scene.webp", "silence-reach-backdrop.webp"]) {
    assertExactFile(path.join("assets/sector/maps/silence-reach", mapFile), destRoot);
  }
  for (const wwTex of ["ww-panel-bg.webp", "ww-card-frame.webp", "ww-sky-panorama.webp"]) {
    assertExactFile(path.join("assets/sector/webway", wwTex), destRoot);
  }

  console.log(
    `[DEPLOY] Synced to ${destRoot} -> copied=${stats.copied}, unchanged=${stats.skipped}, removed=${stats.removed}, verifiedModels=${modelIds.length}x2 (hero+lod), verifiedWebwayModels=${wwFiles.length + wwHorizonFiles.length + commFiles.length}x2 (hero+lod), verifiedWebwayUI=3, verifiedMaps=2 (packs/ untouched)`
  );
}

main();
