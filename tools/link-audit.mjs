#!/usr/bin/env node
// tools/link-audit.mjs
// Cross-layer integrity auditor for Warhammer DBC (Foundry VTT):
//   1. DOM <-> JS Action Bindings (dead buttons / orphaned data-action, data-ncr, data-cmd)
//   2. Entity Cross-References (Archetypes/Elites -> Talent & Library registries + duplicate drift)
//   3. Asset Existence & Pixel Resolution Audit (missing files + low-res raster art)
//   4. Localization Parity & Key Leaks (lang/ru.json vs lang/en.json + missing WHDBC.* keys + EN leaks)
//
// Zero external dependencies (Node 24+ ESM). Read-only (except --save-baseline -> .tmp/).
// Usage: node tools/link-audit.mjs [--section all|actions|entities|assets|i18n] [--save-baseline | --baseline] [--strict] [--json] [--max 25]

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT = path.resolve(__dirname, "..");

const SKIP_DIRS = new Set([
  "node_modules", ".git", "dist", ".tmp", "packs", "graphify-out",
  "_audit_backup", "books", ".claude", ".kimi-temp", ".kimi-tmp"
]);

function toPosix(p) {
  return String(p || "").replace(/\\/g, "/");
}

function relPath(abs) {
  return toPosix(path.relative(ROOT, abs));
}

function walkFiles(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
      if (ent.isDirectory()) {
        if (!SKIP_DIRS.has(ent.name)) stack.push(path.join(cur, ent.name));
      } else if (!exts || exts.some(e => ent.name.endsWith(e))) {
        out.push(path.join(cur, ent.name));
      }
    }
  }
  return out.sort();
}

function lineOf(text, idx) {
  let line = 1;
  for (let i = 0; i < idx && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

// ── Binary image dimension readers (PNG / WEBP / JPEG) ───────────────────────
export function readImageDimensions(filePath) {
  let fd;
  try {
    const st = fs.statSync(filePath);
    if (st.size === 0) return { width: 0, height: 0, bytes: 0, format: "empty" };
    const buf = Buffer.alloc(Math.min(st.size, 65536));
    fd = fs.openSync(filePath, "r");
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    // PNG
    if (n >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bytes: st.size, format: "png" };
    }
    // WEBP
    if (n >= 30 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
      const chunk = buf.toString("ascii", 12, 16);
      if (chunk === "VP8X" && n >= 30) {
        const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
        const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
        return { width: w, height: h, bytes: st.size, format: "webp" };
      }
      if (chunk === "VP8 " && n >= 30) {
        const w = buf.readUInt16LE(26) & 0x3fff;
        const h = buf.readUInt16LE(28) & 0x3fff;
        return { width: w, height: h, bytes: st.size, format: "webp" };
      }
      if (chunk === "VP8L" && n >= 25) {
        const bits = buf.readUInt32LE(21);
        const w = (bits & 0x3fff) + 1;
        const h = ((bits >> 14) & 0x3fff) + 1;
        return { width: w, height: h, bytes: st.size, format: "webp" };
      }
      return { width: null, height: null, bytes: st.size, format: "webp" };
    }
    // JPEG
    if (n >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
      let off = 2;
      while (off + 9 < n) {
        if (buf[off] !== 0xff) { off++; continue; }
        const marker = buf[off + 1];
        if (marker === 0xd9 || marker === 0xda) break;
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) { off += 2; continue; }
        const segLen = buf.readUInt16BE(off + 2);
        if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb)) {
          return { width: buf.readUInt16BE(off + 7), height: buf.readUInt16BE(off + 5), bytes: st.size, format: "jpeg" };
        }
        if (segLen < 2) break;
        off += 2 + segLen;
      }
      return { width: null, height: null, bytes: st.size, format: "jpeg" };
    }
    if (filePath.toLowerCase().endsWith(".svg")) {
      return { width: null, height: null, bytes: st.size, format: "svg" };
    }
    return { width: null, height: null, bytes: st.size, format: path.extname(filePath).slice(1) || "bin" };
  } catch {
    return null;
  } finally {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch {} }
  }
}

// ── 1. DOM <-> JS Action Bindings ────────────────────────────────────────────
export function auditActionBindings(rootDir = ROOT) {
  const hbsFiles = walkFiles(path.join(rootDir, "templates"), [".hbs"]);
  const mjsFiles = [
    ...walkFiles(path.join(rootDir, "module"), [".mjs"]),
    path.join(rootDir, "warhammer-dbc.mjs")
  ].filter(f => fs.existsSync(f));

  const mjsCorpus = new Map();
  let allJsText = "";
  for (const f of mjsFiles) {
    const src = fs.readFileSync(f, "utf8");
    mjsCorpus.set(relPath(f), src);
    allJsText += "\n" + src;
  }

  // Extract explicit static action attributes ONLY from HTML tag markup (<tag ... data-action="foo">),
  // NOT from JS CSS selectors (`[data-action="foo"]`)!
  const ACTION_HTML_RE = /<[a-zA-Z][^>]*?\bdata-(action|ncr|cmd|cg-act|sec-act|bhq-act|veil-act|nx-act)\s*=\s*["']([a-zA-Z0-9_.:-]+)["']/g;
  const declared = new Map(); // key = `${attr}:${val}` -> [{file, line}]

  const scanFile = (filePath, text) => {
    const rel = relPath(filePath);
    for (const m of text.matchAll(ACTION_HTML_RE)) {
      const attr = m[1];
      const val = m[2];
      // Skip obvious placeholders / Foundry built-ins
      if (/^(?:close|submit|editImage|configure|copyUuid|toggle|select|open|delete|edit|create|add|remove|reset|save|cancel|roll|play|stop)$/i.test(val)) continue;
      if (val.length < 3) continue;
      const key = `data-${attr}="${val}"`;
      if (!declared.has(key)) declared.set(key, { attr, val, locs: [] });
      declared.get(key).locs.push({ file: rel, line: lineOf(text, m.index) });
    }
  };

  for (const f of hbsFiles) scanFile(f, fs.readFileSync(f, "utf8"));
  for (const [rel, src] of mjsCorpus) {
    if (src.includes("data-action=") || src.includes("data-ncr=") || src.includes("data-cmd=")) {
      scanFile(path.join(rootDir, rel), src);
    }
  }

  // For each declared HTML action, verify a JS handler exists (CSS selector `[data-attr="val"]` OR handler key/comparison)
  const orphaned = [];
  for (const [key, entry] of declared) {
    const { attr, val, locs } = entry;
    const esc = val.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const cssSelRe = new RegExp(`\\[\\s*data-${attr}\\s*=\\s*["'\\\\]*${esc}["'\\\\]*\\s*\\]`);
    const handlerRe = new RegExp(
      `(?:case\\s+["'\`]${esc}["'\`]|===?\\s*["'\`]${esc}["'\`]|["'\`]${esc}["'\`]\\s*===?|["'\`]${esc}["'\`]\\s*:|\\b${esc}\\s*:\\s*(?:async\\s*)?(?:function|\\(|[a-zA-Z_$])|\\[\\s*["'\`]${esc}["'\`]\\s*\\]|\\.(?:get|has)\\s*\\(\\s*["'\`]${esc}["'\`]\\s*\\)|\\bactions\\s*[:=][\\s\\S]{0,600}\\b${esc}\\b)`,
      "m"
    );
    let foundHandler = false;
    for (const [, src] of mjsCorpus) {
      if (!src.includes(val)) continue;
      if (cssSelRe.test(src) || handlerRe.test(src)) { foundHandler = true; break; }
      // Strip HTML attribute markup `<... data-attr="val">` and check if val still appears in JS string logic
      const stripped = src.replace(new RegExp(`(<[a-zA-Z][^>]*?)data-${attr}\\s*=\\s*["']${esc}["']`, "g"), "$1");
      if (new RegExp(`["'\`]${esc}["'\`]`).test(stripped)) {
        foundHandler = true;
        break;
      }
    }
    if (!foundHandler) {
      orphaned.push({ key, attr, val, count: locs.length, locations: locs.slice(0, 4) });
    }
  }

  return {
    checkedActions: declared.size,
    orphanedCount: orphaned.length,
    orphaned
  };
}

// ── 2. Entity Cross-Reference & Duplicate Drift Audit ────────────────────────
function normName(s) {
  return String(s || "")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/[«»"'`’]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function splitBilingual(raw) {
  const parts = String(raw || "").split(/\s*\/\s*/).map(normName).filter(Boolean);
  return [...new Set([normName(raw), ...parts].filter(Boolean))];
}

function ensureMinimalFoundryShim() {
  if (!globalThis.game) {
    globalThis.game = {
      i18n: { localize: k => k, format: k => k, has: () => false },
      settings: { get: () => undefined, register: () => {} },
      packs: new Map(),
      items: [],
      actors: []
    };
  }
  if (!globalThis.foundry) {
    globalThis.foundry = {
      utils: {
        deepClone: x => structuredClone(x),
        mergeObject: (a, b) => Object.assign({}, a, b),
        randomID: () => "shim000000000000"
      }
    };
  }
  if (!globalThis.CONFIG) globalThis.CONFIG = {};
  if (!globalThis.Hooks) globalThis.Hooks = { on: () => {}, once: () => {}, callAll: () => {} };
}

async function safeModImport(rel) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) return null;
  try {
    return await import(pathToFileURL(full).href);
  } catch {
    return null;
  }
}

export async function auditEntities(rootDir = ROOT) {
  ensureMinimalFoundryShim();
  const talentSet = new Set();
  const talentByNorm = new Map(); // norm -> [{source, name, tier}]
  const registerTalent = (name, source, tier = null) => {
    for (const k of splitBilingual(name)) {
      talentSet.add(k);
      if (!talentByNorm.has(k)) talentByNorm.set(k, []);
      talentByNorm.get(k).push({ source, name: String(name), tier });
    }
  };

  // Load main talent library + necron talents + throne/loyalist/aeldari/nightlords talents + JSON data libraries
  const tlMod = await safeModImport("module/constants/talents-library.mjs");
  for (const t of tlMod?.TALENT_LIBRARY || []) registerTalent(t.name || t.en || t.ru, "talents-library.mjs", t.tier);

  const ntlMod = await safeModImport("module/constants/necrons/talents.mjs");
  for (const t of ntlMod?.NECRON_TALENTS_LIBRARY || []) registerTalent(t.name, "necrons/talents.mjs", t.tier);

  // Also load JSON libraries in data/libraries if present
  const libDir = path.join(rootDir, "data", "libraries");
  if (fs.existsSync(libDir)) {
    for (const f of walkFiles(libDir, [".json"])) {
      try {
        const parsed = JSON.parse(fs.readFileSync(f, "utf8"));
        const arr = Array.isArray(parsed) ? parsed : (parsed?.items || parsed?.talents || []);
        for (const it of arr) {
          if (it?.type === "talent" || /talent/i.test(path.basename(f))) {
            registerTalent(it.name || it.en, relPath(f), it.system?.tier ?? it.tier ?? null);
          }
        }
      } catch {}
    }
  }

  // Also scan seed talent files & elite inline talents so elite-granted talents are known
  const seedModDir = path.join(rootDir, "module", "seed");
  const extraTalentNameRe = /name:\s*["']([^"']{3,80})["']/g;
  for (const f of walkFiles(seedModDir, [".mjs"])) {
    if (!/talent|loyalist|aeldari|night|necron|throne/i.test(path.basename(f))) continue;
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(extraTalentNameRe)) {
      for (const k of splitBilingual(m[1])) talentSet.add(k);
    }
  }
  const loyalData = await safeModImport("module/constants/loyalist-throne-data.mjs");
  if (loyalData) {
    for (const v of Object.values(loyalData)) {
      if (Array.isArray(v)) {
        for (const it of v) {
          if (it?.name) for (const k of splitBilingual(it.name)) talentSet.add(k);
        }
      }
    }
  }
  const elitesMod = await safeModImport("module/constants/elite-archetypes.mjs");
  const necElitesMod = await safeModImport("module/constants/necrons/elites.mjs");
  for (const e of [...(elitesMod?.ELITE_ARCHETYPES || []), ...(necElitesMod?.NECRON_ELITES || [])]) {
    for (const t of e?.talents || []) {
      const nm = Array.isArray(t) ? t[0] : (t?.name || t);
      if (nm) for (const k of splitBilingual(nm)) talentSet.add(k);
    }
  }

  // Non-talent narrative phrases that appear in talent lists intentionally
  const IGNORE_TALENT_RX = /^(?:\d+\s*xp|\+\d+\s+протокол|\+\d+\s+силы|\d+\s+силы|конструктор|иммунитет|все\s+\d+|любой|любые|на\s+выбор|компенсация|psy\s*rating|навык|бесплатн|талант|cr\s*\d|мехадендрит|2\s+силы)/i;
  const SKILL_RANK_RX = /\+\s*\d+$/;

  const splitTopCommas = (str) => {
    const out = [];
    let depth = 0, cur = "";
    for (const ch of String(str || "")) {
      if (ch === "(") depth++;
      else if (ch === ")" && depth > 0) depth--;
      if ((ch === "," || ch === ";") && depth === 0) {
        if (cur.trim()) out.push(cur.trim());
        cur = "";
      } else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  };

  const checkTalentToken = (rawTok) => {
    const clean = String(rawTok || "")
      .replace(/^\s*[-•*]\s*/, "")
      .replace(/\(.*?\)/g, "")
      .replace(/[.!?]+$/g, "")
      .replace(/\s+или\s+/gi, "||")
      .trim();
    const alts = clean.split("||").map(s => s.replace(/[.!?]+$/g, "").trim()).filter(Boolean);
    const missing = [];
    for (const alt of alts) {
      if (!alt || alt.length < 3 || IGNORE_TALENT_RX.test(alt) || SKILL_RANK_RX.test(alt)) continue;
      const parts = splitBilingual(alt);
      const hit = parts.some(p => talentSet.has(p));
      if (!hit) missing.push(alt);
    }
    return missing;
  };

  const missingRefs = [];
  const necChargen = await safeModImport("module/constants/necrons/chargen.mjs");
  for (const a of necChargen?.NECRON_ARCHETYPES || []) {
    for (const raw of a.talents || []) {
      for (const m of checkTalentToken(raw)) {
        missingRefs.push({ source: `NECRON_ARCHETYPES:${a.name}`, talent: m });
      }
    }
  }
  const loyalArch = await safeModImport("module/constants/loyalist-archetypes.mjs");
  for (const a of Object.values(loyalArch?.LOYALIST_ARCHETYPES || {})) {
    for (const raw of splitTopCommas(a.talents)) {
      for (const m of checkTalentToken(raw)) {
        missingRefs.push({ source: `LOYALIST_ARCHETYPES:${a.name}`, talent: m });
      }
    }
  }
  for (const e of necElitesMod?.NECRON_ELITES || []) {
    for (const raw of splitTopCommas(e.freeTalents)) {
      for (const m of checkTalentToken(raw)) {
        missingRefs.push({ source: `NECRON_ELITES:${e.name}`, talent: m });
      }
    }
  }

  // Duplicate tier drift between TALENT_LIBRARY and NECRON_TALENTS_LIBRARY
  const tierDrifts = [];
  for (const [k, entries] of talentByNorm) {
    const tiers = new Set(entries.map(e => e.tier).filter(t => t != null));
    const sources = new Set(entries.map(e => e.source));
    if (tiers.size > 1 && sources.size > 1) {
      tierDrifts.push({ key: k, entries });
    }
  }

  return {
    indexedTalents: talentSet.size,
    missingTalentRefsCount: missingRefs.length,
    missingTalentRefs: missingRefs,
    tierDriftCount: tierDrifts.length,
    tierDrifts
  };
}

// ── 3. Asset Existence & Resolution Auditor ──────────────────────────────────
export function auditAssets(rootDir = ROOT) {
  const scanFiles = [
    ...walkFiles(path.join(rootDir, "module"), [".mjs"]),
    ...walkFiles(path.join(rootDir, "templates"), [".hbs"]),
    ...walkFiles(path.join(rootDir, "styles"), [".css"]),
    ...walkFiles(path.join(rootDir, "data"), [".json"]),
    path.join(rootDir, "system.json"),
    path.join(rootDir, "warhammer-dbc.mjs")
  ].filter(f => fs.existsSync(f));

  const ASSET_RE = /systems\/warhammer-dbc\/(assets\/[A-Za-z0-9_./-]+\.(?:png|webp|jpe?g|svg|gif|mp3|ogg|wav|glb|gltf|woff2?|ttf|otf))/gi;
  const CSS_URL_RE = /url\(\s*["']?(\.\.?\/[^)"']+\.(?:png|webp|jpe?g|svg|gif|woff2?|ttf|otf))(?:\?[^)"']*)?["']?\s*\)/gi;

  const referenced = new Map(); // relAsset -> [{file, line}]
  const addRef = (relAsset, file, line) => {
    const norm = toPosix(relAsset).replace(/^\/+/, "");
    if (!referenced.has(norm)) referenced.set(norm, []);
    referenced.get(norm).push({ file, line });
  };

  for (const f of scanFiles) {
    const txt = fs.readFileSync(f, "utf8");
    const rel = relPath(f);
    for (const m of txt.matchAll(ASSET_RE)) {
      addRef(m[1], rel, lineOf(txt, m.index));
    }
    if (f.endsWith(".css")) {
      const dir = path.dirname(f);
      for (const m of txt.matchAll(CSS_URL_RE)) {
        const resolved = path.resolve(dir, m[1]);
        const r = relPath(resolved);
        if (r.startsWith("assets/")) addRef(r, rel, lineOf(txt, m.index));
      }
    }
  }

  const missing = [];
  const lowRes = [];
  const corrupt = [];
  const RASTER_RX = /\.(?:png|webp|jpe?g)$/i;
  const LARGE_ASSET_RX = /(?:banner|backdrop|scene|map|hero|bg|cover|panorama|portrait|archetypes\/|dynast|veil-art|reliquary)/i;

  for (const [assetRel, refs] of referenced) {
    const abs = path.join(rootDir, assetRel);
    if (!fs.existsSync(abs)) {
      missing.push({ asset: assetRel, refs: refs.slice(0, 3) });
      continue;
    }
    if (RASTER_RX.test(assetRel)) {
      const info = readImageDimensions(abs);
      if (!info || info.bytes === 0) {
        corrupt.push({ asset: assetRel, refs: refs.slice(0, 2) });
      } else if (info.width && info.height) {
        const minSide = Math.min(info.width, info.height);
        const maxSide = Math.max(info.width, info.height);
        const isLargeRole = LARGE_ASSET_RX.test(assetRel) && !/icon|ic-|thumb|mini|glyph|pip|dot/i.test(assetRel);
        if (isLargeRole && maxSide < 256) {
          lowRes.push({ asset: assetRel, width: info.width, height: info.height, bytes: info.bytes, reason: "large-role <256px" });
        } else if (minSide < 32) {
          lowRes.push({ asset: assetRel, width: info.width, height: info.height, bytes: info.bytes, reason: "tiny <32px" });
        }
      }
    }
  }

  return {
    referencedAssets: referenced.size,
    missingCount: missing.length,
    missing,
    corruptCount: corrupt.length,
    corrupt,
    lowResCount: lowRes.length,
    lowRes
  };
}

// ── 4. Localization Parity & Raw Key Leak Audit ──────────────────────────────
function flattenObj(obj, prefix = "", out = new Map()) {
  if (!obj || typeof obj !== "object") return out;
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flattenObj(v, full, out);
    else out.set(full, String(v ?? ""));
  }
  return out;
}

export function auditI18n(rootDir = ROOT) {
  const ruPath = path.join(rootDir, "lang", "ru.json");
  const enPath = path.join(rootDir, "lang", "en.json");
  const ru = fs.existsSync(ruPath) ? flattenObj(JSON.parse(fs.readFileSync(ruPath, "utf8"))) : new Map();
  const en = fs.existsSync(enPath) ? flattenObj(JSON.parse(fs.readFileSync(enPath, "utf8"))) : new Map();

  const missingInRu = [];
  const missingInEn = [];
  const untranslatedInRu = [];

  for (const k of en.keys()) {
    if (!ru.has(k)) missingInRu.push(k);
  }
  for (const [k, val] of ru) {
    if (en.size && !en.has(k)) missingInEn.push(k);
    // Flag Russian values that have 2+ plain English words and ZERO Cyrillic
    const stripped = val.replace(/\{[^}]+\}/g, "").replace(/\b(?:Foundry|VTT|Warhammer|DoomBC|HTML|CSS|JSON|CSV|URL|API|ID|XP|HP|AP|PR|WS|BS|PF|IP|CP|WP|CR|GLB|WebGL|RGB|OK|PDF|DM|GM|NPC|PC|Best\.Q|Good\.Q|Poor\.Q|Comm\.Q|Relic\.Q)\b/gi, "").trim();
    const engWords = stripped.match(/[A-Za-z]{4,}/g) || [];
    if (engWords.length >= 2 && !/[А-Яа-яЁё]/.test(stripped)) {
      untranslatedInRu.push({ key: k, value: val.slice(0, 80) });
    }
  }

  // Scan templates & JS for WHDBC.* localization keys missing from ru.json
  const scanFiles = [
    ...walkFiles(path.join(rootDir, "templates"), [".hbs"]),
    ...walkFiles(path.join(rootDir, "module"), [".mjs"])
  ];
  const KEY_RE = /["'](WHDBC\.[A-Za-z0-9_.-]+)["']/g;
  const missingUsedKeys = new Map();
  for (const f of scanFiles) {
    const txt = fs.readFileSync(f, "utf8");
    const rel = relPath(f);
    for (const m of txt.matchAll(KEY_RE)) {
      const k = m[1];
      if (k.endsWith(".") || k.includes("${")) continue;
      if (!ru.has(k)) {
        if (!missingUsedKeys.has(k)) missingUsedKeys.set(k, []);
        missingUsedKeys.get(k).push({ file: rel, line: lineOf(txt, m.index) });
      }
    }
  }

  return {
    ruKeys: ru.size,
    enKeys: en.size,
    missingInRuCount: missingInRu.length,
    missingInRu,
    missingInEnCount: missingInEn.length,
    missingInEn,
    untranslatedInRuCount: untranslatedInRu.length,
    untranslatedInRu,
    missingUsedKeysCount: missingUsedKeys.size,
    missingUsedKeys: [...missingUsedKeys.entries()].map(([key, locs]) => ({ key, locs: locs.slice(0, 3) }))
  };
}

// ── CLI Runner ───────────────────────────────────────────────────────────────
export async function runLinkAudit({ section = "all", rootDir = ROOT } = {}) {
  const report = { root: toPosix(rootDir), sections: {} };
  if (section === "all" || section === "actions") report.sections.actions = auditActionBindings(rootDir);
  if (section === "all" || section === "entities") report.sections.entities = await auditEntities(rootDir);
  if (section === "all" || section === "assets") report.sections.assets = auditAssets(rootDir);
  if (section === "all" || section === "i18n") report.sections.i18n = auditI18n(rootDir);
  return report;
}

function printHuman(report, max = 20) {
  console.log("=== WARHAMMER-DBC LINK & INTEGRITY AUDIT ===");
  const s = report.sections;
  if (s.actions) {
    const a = s.actions;
    console.log(`\n[1] DOM <-> JS Actions: checked=${a.checkedActions}, orphaned=${a.orphanedCount}`);
    for (const it of a.orphaned.slice(0, max)) {
      const loc = it.locations.map(l => `${l.file}:${l.line}`).join(", ");
      console.log(`  - ${it.key} (${it.count}x) @ ${loc}`);
    }
    if (a.orphanedCount > max) console.log(`  ... +${a.orphanedCount - max} more`);
  }
  if (s.entities) {
    const e = s.entities;
    console.log(`\n[2] Entity Cross-Refs: indexedTalents=${e.indexedTalents}, missingRefs=${e.missingTalentRefsCount}, tierDrifts=${e.tierDriftCount}`);
    for (const it of e.missingTalentRefs.slice(0, max)) {
      console.log(`  - [MISSING] ${it.source} -> "${it.talent}"`);
    }
    if (e.missingTalentRefsCount > max) console.log(`  ... +${e.missingTalentRefsCount - max} more`);
    for (const d of e.tierDrifts.slice(0, max)) {
      console.log(`  - [TIER-DRIFT] ${d.key}: ${d.entries.map(x => `${x.source}=T${x.tier}`).join(" vs ")}`);
    }
  }
  if (s.assets) {
    const a = s.assets;
    console.log(`\n[3] Assets & Resolution: referenced=${a.referencedAssets}, missing=${a.missingCount}, corrupt=${a.corruptCount}, lowRes=${a.lowResCount}`);
    for (const it of a.missing.slice(0, max)) {
      console.log(`  - [MISSING] ${it.asset} <- ${it.refs.map(r => `${r.file}:${r.line}`).join(", ")}`);
    }
    for (const it of a.corrupt.slice(0, max)) {
      console.log(`  - [CORRUPT] ${it.asset}`);
    }
    for (const it of a.lowRes.slice(0, max)) {
      console.log(`  - [LOW-RES] ${it.asset} (${it.width}x${it.height}, ${it.reason})`);
    }
  }
  if (s.i18n) {
    const i = s.i18n;
    console.log(`\n[4] Localization (i18n): ru=${i.ruKeys}, en=${i.enKeys}, missingInRu=${i.missingInRuCount}, missingUsedKeys=${i.missingUsedKeysCount}, untranslatedRu=${i.untranslatedInRuCount}`);
    for (const it of i.missingUsedKeys.slice(0, max)) {
      console.log(`  - [MISSING-KEY] ${it.key} <- ${it.locs.map(l => `${l.file}:${l.line}`).join(", ")}`);
    }
    for (const it of i.untranslatedInRu.slice(0, max)) {
      console.log(`  - [EN-IN-RU] ${it.key} = "${it.value}"`);
    }
    if (i.untranslatedInRuCount > max) console.log(`  ... +${i.untranslatedInRuCount - max} more`);
  }
}

const BASELINE_PATH = path.join(ROOT, ".tmp", "link-audit-baseline.json");

function extractSignatureSet(report) {
  const sigs = [];
  for (const a of report.sections.actions?.orphaned || []) sigs.push(`action:${a.key}`);
  for (const e of report.sections.entities?.missingTalentRefs || []) sigs.push(`entity:${e.source}->${e.talent}`);
  for (const d of report.sections.entities?.tierDrifts || []) sigs.push(`drift:${d.key}`);
  for (const m of report.sections.assets?.missing || []) sigs.push(`asset-miss:${m.asset}`);
  for (const c of report.sections.assets?.corrupt || []) sigs.push(`asset-bad:${c.asset}`);
  for (const l of report.sections.assets?.lowRes || []) sigs.push(`asset-low:${l.asset}`);
  for (const k of report.sections.i18n?.missingUsedKeys || []) sigs.push(`i18n-miss:${k.key}`);
  for (const u of report.sections.i18n?.untranslatedInRu || []) sigs.push(`i18n-en:${u.key}`);
  return [...new Set(sigs)].sort();
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const args = process.argv.slice(2);
  let section = "all", asJson = false, strict = false, max = 20;
  const saveBaseline = args.includes("--save-baseline");
  const useBaseline = args.includes("--baseline");
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--json") asJson = true;
    else if (args[i] === "--strict") strict = true;
    else if (args[i] === "--section" && args[i + 1]) section = args[++i];
    else if (args[i] === "--max" && args[i + 1]) max = Number(args[++i]) || 20;
  }
  const report = await runLinkAudit({ section });
  const sigs = extractSignatureSet(report);

  if (saveBaseline) {
    fs.mkdirSync(path.dirname(BASELINE_PATH), { recursive: true });
    fs.writeFileSync(BASELINE_PATH, JSON.stringify({ createdAt: new Date().toISOString(), count: sigs.length, items: sigs }, null, 2), "utf8");
    console.log(`[LINK-AUDIT] Saved baseline (${sigs.length} known items) -> ${toPosix(BASELINE_PATH)}`);
    process.exit(0);
  }

  if (useBaseline && fs.existsSync(BASELINE_PATH)) {
    const base = new Set(JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8")).items || []);
    const newItems = sigs.filter(s => !base.has(s));
    const fixedItems = [...base].filter(s => !sigs.includes(s));
    if (asJson) {
      console.log(JSON.stringify({ baselineCount: base.size, newCount: newItems.length, fixedCount: fixedItems.length, newItems, fixedItems }, null, 2));
    } else {
      console.log(`=== LINK-AUDIT BASELINE DIFF (known=${base.size}) ===`);
      console.log(`New regressions: ${newItems.length} | Resolved since baseline: ${fixedItems.length}`);
      for (const n of newItems.slice(0, max)) console.log(`  [NEW] ${n}`);
      for (const f of fixedItems.slice(0, 10)) console.log(`  [FIXED] ${f}`);
    }
    if (strict && newItems.length > 0) process.exit(1);
    process.exit(0);
  }

  if (asJson) console.log(JSON.stringify(report, null, 2));
  else printHuman(report, max);

  const hardErrors = (report.sections.assets?.missingCount || 0)
    + (report.sections.assets?.corruptCount || 0)
    + (report.sections.i18n?.missingUsedKeysCount || 0);
  if (strict && hardErrors > 0) process.exit(1);
}
