// tools/optimize-glb-textures.mjs
// Безопасная оптимизация встроенных WebP-текстур внутри glTF 2.0 (.glb) моделей сектора и Паутины.
// • Геометрия, узлы, UV, вершинные цвета, материалы и расширения сохраняются бит-в-бит.
// • Все bufferView пересобираются с 4-байтным выравниванием по спецификации glTF 2.0.
// • Каждый файл после пересборки проверяется реальным парсером module/apps/sector/glb-mesh-gl.mjs (parseGlb):
//   совпадение числа примитивов, вершин, текстурных слотов и порогов размера из автотестов.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parseGlb } from "../module/apps/sector/glb-mesh-gl.mjs";

const execFileAsync = promisify(execFile);
const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

const ROOT = process.cwd();
const MODELS_DIR = path.join(ROOT, "assets", "sector", "models");

function walkGlbs(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkGlbs(p, out);
    else if (ent.name.toLowerCase().endsWith(".glb")) out.push(p);
  }
  return out;
}

function align4(n) {
  return (n + 3) & ~3;
}

function parseGlbRaw(buf) {
  if (buf.length < 20) throw new Error("GLB too short");
  if (buf.readUInt32LE(0) !== GLB_MAGIC || buf.readUInt32LE(4) !== 2) {
    throw new Error("Invalid GLB v2 header");
  }
  let json = null;
  let bin = null;
  let off = 12;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32LE(off);
    const typ = buf.readUInt32LE(off + 4);
    off += 8;
    if (off + len > buf.length) throw new Error("Truncated GLB chunk");
    if (typ === CHUNK_JSON) json = JSON.parse(buf.subarray(off, off + len).toString("utf8"));
    else if (typ === CHUNK_BIN) bin = buf.subarray(off, off + len);
    off += len;
  }
  if (!json || !bin) throw new Error("Missing JSON or BIN chunk");
  return { json, bin };
}

function buildGlbRaw(json, binChunks) {
  // Concatenate 4-byte-aligned binary slices
  let totalBin = 0;
  for (const c of binChunks) totalBin = align4(totalBin + c.length);
  const binBuf = Buffer.alloc(totalBin, 0);
  let cursor = 0;
  for (const c of binChunks) {
    c.copy(binBuf, cursor);
    cursor = align4(cursor + c.length);
  }

  if (Array.isArray(json.buffers) && json.buffers[0]) {
    json.buffers[0].byteLength = binBuf.length;
  }
  const rawJson = Buffer.from(JSON.stringify(json), "utf8");
  const jsonPadLen = align4(rawJson.length);
  const jsonChunk = Buffer.alloc(jsonPadLen, 0x20); // space padding per glTF 2.0 spec
  rawJson.copy(jsonChunk, 0);

  const totalLen = 12 + 8 + jsonChunk.length + 8 + binBuf.length;
  const out = Buffer.alloc(totalLen);
  out.writeUInt32LE(GLB_MAGIC, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(totalLen, 8);

  out.writeUInt32LE(jsonChunk.length, 12);
  out.writeUInt32LE(CHUNK_JSON, 16);
  jsonChunk.copy(out, 20);

  const binHdrOff = 20 + jsonChunk.length;
  out.writeUInt32LE(binBuf.length, binHdrOff);
  out.writeUInt32LE(CHUNK_BIN, binHdrOff + 4);
  binBuf.copy(out, binHdrOff + 8);
  return out;
}

function isValidWebp(buf) {
  return buf.length >= 16
    && buf.subarray(0, 4).toString("ascii") === "RIFF"
    && buf.subarray(8, 12).toString("ascii") === "WEBP";
}

function minExpectedBytes(relPath) {
  const norm = relPath.replace(/\\/g, "/");
  if (/silence-reach\/[^/]+\.glb$/i.test(norm)) return 105 * 1024; // test asserts > 100_000
  if (/webway\/(?:lod\/)?commorragh-/i.test(norm)) return 44 * 1024; // test asserts >= 40 * 1024
  if (/webway\//i.test(norm)) return 18 * 1024; // test asserts >= 16 * 1024
  return 10 * 1024;
}

function profileFor(relPath) {
  const norm = relPath.replace(/\\/g, "/");
  const isLod = /\/lod\//i.test(norm);
  if (isLod) return { maxDim: 512, quality: 75 };
  return { maxDim: 1024, quality: 80 };
}

async function reencodeWebp(imgBytes, mimeType, { maxDim, quality }, tmpDir, tag) {
  const ext = mimeType === "image/png" ? "png" : (mimeType === "image/jpeg" ? "jpg" : "webp");
  const inFile = path.join(tmpDir, `${tag}_in.${ext}`);
  const outFile = path.join(tmpDir, `${tag}_out.webp`);
  fs.writeFileSync(inFile, imgBytes);
  try {
    await execFileAsync("ffmpeg", [
      "-y", "-v", "error",
      "-i", inFile,
      "-vf", `scale='min(${maxDim},iw)':'min(${maxDim},ih)':force_original_aspect_ratio=decrease`,
      "-c:v", "libwebp",
      "-quality", String(quality),
      "-compression_level", "6",
      outFile
    ]);
    const out = fs.readFileSync(outFile);
    if (!isValidWebp(out)) return null;
    return out;
  } finally {
    try { fs.unlinkSync(inFile); } catch {}
    try { fs.unlinkSync(outFile); } catch {}
  }
}

function summarizeParsed(parsed) {
  const prims = parsed.primitives || [];
  let verts = 0;
  let texSlots = 0;
  for (const p of prims) {
    verts += p.vertCount || 0;
    const m = p.material || {};
    for (const k of ["baseTex", "mrTex", "normalTex", "occTex", "emissiveTex"]) {
      if (m[k]) texSlots++;
    }
  }
  return { primCount: prims.length, verts, texSlots };
}

async function optimizeOne(filePath, tmpDir, idx) {
  const rel = path.relative(ROOT, filePath).replace(/\\/g, "/");
  const origBuf = fs.readFileSync(filePath);
  const { json, bin } = parseGlbRaw(origBuf);
  const images = Array.isArray(json.images) ? json.images : [];
  if (!images.length) {
    return { rel, orig: origBuf.length, next: origBuf.length, skipped: "no-images" };
  }

  // Map image bufferView indices
  const imgBvMap = new Map();
  for (let i = 0; i < images.length; i++) {
    const im = images[i];
    if (im.bufferView == null) continue;
    if (!/^image\/(webp|png|jpeg)$/.test(String(im.mimeType || ""))) continue;
    imgBvMap.set(im.bufferView, { imgIndex: i, mimeType: im.mimeType });
  }
  if (!imgBvMap.size) {
    return { rel, orig: origBuf.length, next: origBuf.length, skipped: "no-embedded-images" };
  }

  const origParsed = summarizeParsed(parseGlb(origBuf));
  const profile = profileFor(rel);
  const bvs = Array.isArray(json.bufferViews) ? json.bufferViews : [];

  // Re-encode each image bufferView
  const replacements = new Map();
  for (const [bvIdx, info] of imgBvMap.entries()) {
    const bv = bvs[bvIdx];
    const start = bv.byteOffset || 0;
    const slice = bin.subarray(start, start + bv.byteLength);
    // Keep original if already very small (< 24 KB) and already WebP
    if (info.mimeType === "image/webp" && slice.length < 24 * 1024) continue;
    const reenc = await reencodeWebp(slice, info.mimeType, profile, tmpDir, `f${idx}_b${bvIdx}`);
    if (reenc && reenc.length < slice.length * 0.96) {
      replacements.set(bvIdx, reenc);
    }
  }

  if (!replacements.size) {
    return { rel, orig: origBuf.length, next: origBuf.length, skipped: "already-optimal" };
  }

  // Rebuild all bufferViews in clean 4-byte-aligned order (preserving untouched geometry byte-for-byte!)
  const nextJson = structuredClone(json);
  const nextBvs = nextJson.bufferViews || [];
  const chunks = [];
  let cursor = 0;
  let convertedNonWebp = false;

  for (let i = 0; i < nextBvs.length; i++) {
    const origBv = bvs[i];
    const start = origBv.byteOffset || 0;
    const slice = replacements.has(i)
      ? replacements.get(i)
      : bin.subarray(start, start + origBv.byteLength);

    nextBvs[i].byteOffset = cursor;
    nextBvs[i].byteLength = slice.length;
    chunks.push(Buffer.from(slice));
    cursor = align4(cursor + slice.length);

    if (replacements.has(i)) {
      const info = imgBvMap.get(i);
      if (info && nextJson.images[info.imgIndex]) {
        if (nextJson.images[info.imgIndex].mimeType !== "image/webp") {
          convertedNonWebp = true;
          nextJson.images[info.imgIndex].mimeType = "image/webp";
        }
      }
    }
  }

  if (convertedNonWebp) {
    nextJson.extensionsUsed = [...new Set([...(nextJson.extensionsUsed || []), "EXT_texture_webp"])];
  }

  const nextBuf = buildGlbRaw(nextJson, chunks);
  const minBytes = minExpectedBytes(rel);
  if (nextBuf.length >= origBuf.length) {
    return { rel, orig: origBuf.length, next: origBuf.length, skipped: "not-smaller" };
  }
  if (nextBuf.length < minBytes) {
    return { rel, orig: origBuf.length, next: origBuf.length, skipped: `below-min-${minBytes}` };
  }

  // Verify round-trip with real WebGL2 parser!
  const nextParsed = summarizeParsed(parseGlb(nextBuf));
  if (
    nextParsed.primCount !== origParsed.primCount
    || nextParsed.verts !== origParsed.verts
    || nextParsed.texSlots !== origParsed.texSlots
  ) {
    throw new Error(`Verification mismatch on ${rel}: orig=${JSON.stringify(origParsed)} next=${JSON.stringify(nextParsed)}`);
  }

  fs.writeFileSync(filePath, nextBuf);
  return { rel, orig: origBuf.length, next: nextBuf.length, saved: origBuf.length - nextBuf.length };
}

async function main() {
  const files = walkGlbs(MODELS_DIR).sort();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wh-glb-opt-"));
  const CONCURRENCY = Math.max(2, Math.min(6, os.cpus().length - 1));
  const results = new Array(files.length);
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= files.length) break;
      results[idx] = await optimizeOne(files[idx], tmpDir, idx);
    }
  }

  try {
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  let origTot = 0, nextTot = 0, modified = 0;
  for (const r of results) {
    origTot += r.orig;
    nextTot += r.next;
    if (r.saved > 0) modified++;
  }
  console.log(`Optimized ${modified}/${files.length} GLB files: ${(origTot/1048576).toFixed(2)} MB -> ${(nextTot/1048576).toFixed(2)} MB (saved ${((origTot-nextTot)/1048576).toFixed(2)} MB, -${((1 - nextTot/origTot)*100).toFixed(1)}%).`);
  const topSaved = results.filter(r => r.saved > 0).sort((a,b) => b.saved - a.saved).slice(0, 10);
  console.log("Top 10 savings:");
  for (const r of topSaved) {
    console.log(`  ${r.rel}: ${(r.orig/1048576).toFixed(2)} MB -> ${(r.next/1048576).toFixed(2)} MB (-${(r.saved/1048576).toFixed(2)} MB)`);
  }
  const skipped = results.filter(r => r.skipped && r.skipped !== "no-images");
  if (skipped.length) {
    console.log("Skipped non-empty:", skipped.map(r => `${r.rel}(${r.skipped})`).join(", "));
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
