#!/usr/bin/env node
// tools/ui-audit.mjs
// Dual-mode UI/UX, Theme Contrast, Button Consistency, Overflow-Risk & Live Foundry Auditor.
// Zero external dependencies (Node 24+ built-in fetch & WebSocket).
//
// Modes:
//   node tools/ui-audit.mjs [--save-baseline | --baseline] [--strict]
//                                                   # Static offline audit of CSS, themes, buttons, HBS, contrast
//   node tools/ui-audit.mjs --cdp http://127.0.0.1:9222 [--themes imperium,chaos,necron]
//                                                   # Live Chrome DevTools Protocol audit on running Foundry
//   node tools/ui-audit.mjs --emit-js               # Print live browser audit JS payload for foundry-browser MCP
//   node tools/ui-audit.mjs --json                  # Machine-readable JSON output

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildBrowserAuditScript } from "./ui-audit-browser.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT = path.resolve(__dirname, "..");

const THEMES = ["default", "chaos", "night", "aeldari", "drukhari", "haemonculi", "harlequin", "necron"];

function toPosix(p) { return String(p || "").replace(/\\/g, "/"); }
function relPath(abs) { return toPosix(path.relative(ROOT, abs)); }

function walkFiles(dir, ext) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) stack.push(full);
      else if (ent.name.endsWith(ext)) out.push(full);
    }
  }
  return out.sort();
}

function stripCssComments(css) {
  return String(css || "").replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " "));
}

// ── Color & WCAG 2.1 math ────────────────────────────────────────────────────
function parseHex(hex) {
  const h = String(hex || "").trim().replace(/^#/, "");
  if (h.length === 3) return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16), 1];
  if (h.length === 6) return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  if (h.length === 8) return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), parseInt(h.slice(6, 8), 16) / 255];
  return null;
}

function splitCssArgs(str) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of str) {
    if (ch === "(") depth++;
    else if (ch === ")" && depth > 0) depth--;
    if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function resolveVars(raw, tokenMap) {
  let s = String(raw || "").replace(/!important/gi, "").trim();
  for (let hop = 0; hop < 6; hop++) {
    let changed = false;
    // Match innermost var(--tok[, fallback]) without nested parens inside fallback
    s = s.replace(/var\(\s*(--[a-z0-9-]+)(?:\s*,\s*([^()]+))?\)/gi, (full, name, fb) => {
      const resolved = tokenMap.get(name);
      if (resolved !== undefined) { changed = true; return resolved.trim(); }
      if (fb !== undefined) { changed = true; return fb.trim(); }
      return full;
    });
    if (!changed) break;
  }
  return s;
}

function evalColorMix(expr, tokenMap) {
  const inner = expr.slice(expr.indexOf("(") + 1, expr.lastIndexOf(")"));
  const parts = splitCssArgs(inner);
  if (parts.length < 3) return null;
  const parsePart = (p) => {
    const pctM = p.match(/(\d+(?:\.\d+)?)%/);
    const pct = pctM ? parseFloat(pctM[1]) / 100 : null;
    const colStr = p.replace(/\d+(?:\.\d+)?%/g, "").trim();
    const col = /^transparent$/i.test(colStr) ? [0, 0, 0, 0] : parseCssColor(colStr, tokenMap);
    return { col, pct };
  };
  const a = parsePart(parts[1]);
  const b = parsePart(parts[2]);
  if (!a.col || !b.col) return null;
  let wa = a.pct, wb = b.pct;
  if (wa == null && wb == null) { wa = 0.5; wb = 0.5; }
  else if (wa == null) wa = Math.max(0, 1 - wb);
  else if (wb == null) wb = Math.max(0, 1 - wa);
  const sum = wa + wb || 1;
  wa /= sum; wb /= sum;
  // Premultiplied sRGB interpolation per CSS Color 5
  const aA = a.col[3] ?? 1, bA = b.col[3] ?? 1;
  const outA = wa * aA + wb * bA;
  if (outA < 0.001) return [0, 0, 0, 0];
  return [
    (a.col[0] * aA * wa + b.col[0] * bA * wb) / outA,
    (a.col[1] * aA * wa + b.col[1] * bA * wb) / outA,
    (a.col[2] * aA * wa + b.col[2] * bA * wb) / outA,
    outA
  ];
}

function parseCssColor(raw, tokenMap) {
  if (!raw) return null;
  let s = resolveVars(raw, tokenMap);
  if (!s || /var\(/i.test(s)) return null; // unresolved dynamic runtime token (e.g. --wv-tier)
  if (/^transparent$/i.test(s)) return [0, 0, 0, 0];
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return parseHex(s);
  if (/^white$/i.test(s)) return [255, 255, 255, 1];
  if (/^black$/i.test(s)) return [0, 0, 0, 1];
  const rgba = s.match(/^rgba?\(\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/i);
  if (rgba) {
    let a = 1;
    if (rgba[4] !== undefined) a = rgba[4].endsWith("%") ? parseFloat(rgba[4]) / 100 : parseFloat(rgba[4]);
    return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), a];
  }
  if (/^color-mix\(/i.test(s)) return evalColorMix(s, tokenMap);
  // If background is linear/radial gradient, sample middle stop(s) accurately instead of thin 0% bevel edge
  const gradM = s.match(/(?:repeating-)?(?:linear|radial)-gradient\(([\s\S]+)\)/i);
  if (gradM) {
    const args = splitCssArgs(gradM[1]);
    const stopCols = [];
    for (const a of args) {
      if (/^(?:\d+deg|to\s+|circle|ellipse|at\s+|\d+%)/i.test(a) && !/#|rgb|color-mix/i.test(a)) continue;
      // Strip trailing stop percentages like "18%" or "70%" outside parens
      const cleanStop = a.replace(/\s+\d+(?:\.\d+)?%(?:\s+\d+(?:\.\d+)?%)?\s*$/, "").trim();
      const c = parseCssColor(cleanStop, tokenMap);
      if (c) stopCols.push(c);
    }
    if (!stopCols.length) return null;
    // Average interior stops if >=3 stops (ignores thin edge bevel stops), otherwise average all stops
    const use = stopCols.length >= 3 ? stopCols.slice(1, -1) : stopCols;
    const avg = [0, 0, 0, 0];
    for (const c of use) for (let i = 0; i < 4; i++) avg[i] += c[i] / use.length;
    return avg;
  }
  return null;
}

function blendOver(fg, bg = [14, 15, 18, 1]) {
  const a = fg[3] ?? 1;
  return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1];
}

function relLuminance([r, g, b]) {
  const f = v => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function wcagContrast(c1, c2) {
  const l1 = relLuminance(c1), l2 = relLuminance(c2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

// ── Parse tokens.css per theme ───────────────────────────────────────────────
function loadThemeTokens(rootDir = ROOT) {
  const p = path.join(rootDir, "styles", "themes", "tokens.css");
  const base = new Map();
  const byTheme = Object.fromEntries(THEMES.map(t => [t, new Map()]));
  if (!fs.existsSync(p)) return { base, byTheme };
  const src = stripCssComments(fs.readFileSync(p, "utf8"));
  const BLOCK_RE = /([^{}]+)\{([^{}]*)\}/g;
  const DECL_RE = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  for (const m of src.matchAll(BLOCK_RE)) {
    const sel = m[1].trim();
    const body = m[2];
    if (sel === ":root") {
      for (const d of body.matchAll(DECL_RE)) base.set(d[1], d[2].trim());
    } else {
      const tm = sel.match(/html\.wh-theme-([a-z0-9-]+)/i);
      if (tm && byTheme[tm[1]]) {
        for (const d of body.matchAll(DECL_RE)) byTheme[tm[1]].set(d[1], d[2].trim());
      }
    }
  }
  // Merge base into each theme
  for (const t of THEMES) {
    const merged = new Map(base);
    for (const [k, v] of byTheme[t]) merged.set(k, v);
    byTheme[t] = merged;
  }
  return { base, byTheme };
}

// ── Static Offline UI Audit ──────────────────────────────────────────────────
export function runStaticUiAudit(rootDir = ROOT) {
  const { byTheme } = loadThemeTokens(rootDir);
  const cssFiles = walkFiles(path.join(rootDir, "styles"), ".css")
    .filter(f => !f.endsWith("tokens.css"));

  const lowContrastRules = [];
  const buttonHeights = []; // { file, selector, heightPx, minHeightPx, fontSizePx }
  const fixedWidthTraps = []; // narrow width + nowrap on buttons/tabs
  const importantAbuse = new Map(); // file -> count

  const BLOCK_RE = /([^{}@]+)\{([^{}]*)\}/g;
  const BTN_SEL_RX = /(?:button|\.btn\b|-btn\b|\.tab\b|__btn\b|\.action\b|\.chip\b)/i;

  for (const abs of cssFiles) {
    const rel = relPath(abs);
    const raw = stripCssComments(fs.readFileSync(abs, "utf8"));
    const impMatches = raw.match(/!important/gi);
    if (impMatches && impMatches.length >= 25) importantAbuse.set(rel, impMatches.length);

    for (const m of raw.matchAll(BLOCK_RE)) {
      const sel = m[1].trim().replace(/\s+/g, " ");
      if (!sel || sel.startsWith("@") || sel.startsWith("from") || sel.startsWith("to") || /^\d+%/.test(sel)) continue;
      const body = m[2];
      const decls = new Map();
      for (const line of body.split(";")) {
        const colon = line.indexOf(":");
        if (colon < 0) continue;
        const prop = line.slice(0, colon).trim().toLowerCase();
        const val = line.slice(colon + 1).trim();
        if (prop && val) decls.set(prop, val);
      }

      // 1) Contrast check for rules declaring BOTH color and background(-color) (skip decorative ::before/::after)
      const colRaw = decls.get("color");
      const bgRaw = decls.get("background-color") || decls.get("background");
      const isPseudo = /::(?:before|after)\b/i.test(sel);
      if (!isPseudo && colRaw && bgRaw && !/transparent|inherit|currentcolor|none/i.test(colRaw) && !/transparent|inherit|none|url\(/i.test(bgRaw)) {
        const themeMatch = sel.match(/html\.wh-theme-([a-z0-9-]+)/i);
        const testThemes = themeMatch ? [themeMatch[1]] : ["default", "chaos", "necron", "aeldari"];
        for (const th of testThemes) {
          const tmap = byTheme[th] || byTheme.default;
          const fg = parseCssColor(colRaw, tmap);
          const bg = parseCssColor(bgRaw, tmap);
          if (fg && bg && (fg[3] ?? 1) >= 0.45 && (bg[3] ?? 1) >= 0.25) {
            const effBg = blendOver(bg);
            const effFg = blendOver(fg, effBg);
            const ratio = wcagContrast(effFg, effBg);
            const isBtn = BTN_SEL_RX.test(sel);
            const threshold = isBtn ? 3.0 : 2.6;
            if (ratio < threshold && !/:disabled|\.disabled|\.is-locked|\.muted/i.test(sel)) {
              lowContrastRules.push({
                file: rel,
                theme: th,
                selector: sel.slice(0, 90),
                ratio: Number(ratio.toFixed(2)),
                isBtn
              });
              break; // report worst/first failing theme per selector
            }
          }
        }
      }

      // 2) Button height & fixed-width Russian overflow trap check
      if (BTN_SEL_RX.test(sel)) {
        const h = decls.get("height");
        const mh = decls.get("min-height");
        const fsVal = decls.get("font-size");
        const w = decls.get("width");
        const nw = decls.get("white-space");

        const hPx = h && /^(\d+(?:\.\d+)?)px$/i.test(h) ? parseFloat(h) : null;
        const mhPx = mh && /^(\d+(?:\.\d+)?)px$/i.test(mh) ? parseFloat(mh) : null;
        const fsPx = fsVal && /^(\d+(?:\.\d+)?)px$/i.test(fsVal) ? parseFloat(fsVal) : null;
        const effH = hPx ?? mhPx;
        if (effH !== null && effH >= 14 && effH <= 80) {
          buttonHeights.push({ file: rel, selector: sel.slice(0, 80), heightPx: effH, fontSizePx: fsPx });
        }
        if (w && /^(\d+(?:\.\d+)?)px$/i.test(w)) {
          const wPx = parseFloat(w);
          // Skip square icon buttons (width ~= height <= 44px)
          const isSquareIcon = effH !== null && Math.abs(wPx - effH) <= 6 && wPx <= 44;
          if (!isSquareIcon && wPx > 44 && wPx <= 110 && nw && /nowrap/i.test(nw)) {
            fixedWidthTraps.push({ file: rel, selector: sel.slice(0, 80), widthPx: wPx, whiteSpace: nw });
          }
        }
      }
    }
  }

  // Summarize button height distribution & outliers
  const heightsSorted = buttonHeights.map(b => b.heightPx).sort((a, b) => a - b);
  const medianH = heightsSorted.length ? heightsSorted[Math.floor(heightsSorted.length / 2)] : 0;
  const heightBuckets = {};
  for (const b of buttonHeights) {
    const k = `${Math.round(b.heightPx)}px`;
    heightBuckets[k] = (heightBuckets[k] || 0) + 1;
  }
  const topHeights = Object.entries(heightBuckets).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const outlierButtons = buttonHeights.filter(b => b.heightPx < 22 || b.heightPx > 46);

  // Detect cross-theme button height drift: same base button selector having different heights across themes
  const byBaseSel = new Map();
  for (const b of buttonHeights) {
    const thM = b.selector.match(/html\.wh-theme-([a-z0-9-]+)\s+(.+)/i);
    if (!thM) continue;
    const theme = thM[1];
    const baseSel = thM[2].trim();
    if (!byBaseSel.has(baseSel)) byBaseSel.set(baseSel, new Map());
    byBaseSel.get(baseSel).set(theme, b.heightPx);
  }
  const themeHeightDrift = [];
  for (const [baseSel, tmap] of byBaseSel) {
    const vals = [...tmap.values()];
    if (vals.length >= 2 && Math.max(...vals) - Math.min(...vals) >= 2) {
      themeHeightDrift.push({
        selector: baseSel,
        spreadPx: Math.max(...vals) - Math.min(...vals),
        byTheme: Object.fromEntries(tmap)
      });
    }
  }

  // Check theme CSS files parity
  const themesDir = path.join(rootDir, "styles", "themes");
  const themeFiles = fs.existsSync(themesDir) ? fs.readdirSync(themesDir).filter(f => f.endsWith(".css")).sort() : [];

  return {
    cssFilesScanned: cssFiles.length,
    themeFiles,
    lowContrastCount: lowContrastRules.length,
    lowContrastSample: lowContrastRules.sort((a, b) => a.ratio - b.ratio).slice(0, 30),
    buttonRulesCount: buttonHeights.length,
    buttonMedianHeightPx: medianH,
    topButtonHeights: topHeights,
    buttonHeightOutliersCount: outlierButtons.length,
    buttonHeightOutliersSample: outlierButtons,
    themeHeightDriftCount: themeHeightDrift.length,
    themeHeightDrift,
    fixedWidthTrapsCount: fixedWidthTraps.length,
    fixedWidthTrapsSample: fixedWidthTraps.slice(0, 20),
    heavyImportantFiles: [...importantAbuse.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)
  };
}

// ── Live Chrome DevTools Protocol runner (Node 24 native fetch + WebSocket) ──
async function runLiveCdpAudit(cdpUrl, themes = null) {
  const base = cdpUrl.replace(/\/+$/, "");
  const targets = await fetch(`${base}/json/list`).then(r => r.json());
  const page = targets.find(t => t.type === "page" && /foundry|game|warhammer|localhost|127\.0\.0\.1/i.test(t.url || t.title || ""))
    || targets.find(t => t.type === "page");
  if (!page?.webSocketDebuggerUrl) {
    throw new Error(`No inspectable Foundry page found at ${base}/json/list`);
  }

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });

  let nextId = 1;
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    const onMsg = ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id !== id) return;
      ws.removeEventListener("message", onMsg);
      if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else resolve(msg.result);
    };
    ws.addEventListener("message", onMsg);
    ws.send(JSON.stringify({ id, method, params }));
  });

  const expr = `(${buildBrowserAuditScript({ checkThemes: themes })})()`;
  const res = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  ws.close();
  if (res.exceptionDetails) {
    throw new Error(`Browser eval exception: ${res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)}`);
  }
  return res.result?.value;
}

const UI_BASELINE_PATH = path.join(ROOT, ".tmp", "ui-audit-baseline.json");

function extractUiSignatures(rep) {
  const out = [];
  for (const c of rep.lowContrastSample || []) out.push(`contrast:${c.file}::${c.selector}`);
  for (const o of rep.buttonHeightOutliersSample || []) out.push(`height:${o.file}::${o.selector}=${o.heightPx}px`);
  for (const t of rep.fixedWidthTrapsSample || []) out.push(`trap:${t.file}::${t.selector}=${t.widthPx}px`);
  return [...new Set(out)].sort();
}

// ── CLI ──────────────────────────────────────────────────────────────────────
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const args = process.argv.slice(2);
  const asJson = args.includes("--json");
  const emitJs = args.includes("--emit-js");
  const strict = args.includes("--strict");
  const saveBaseline = args.includes("--save-baseline");
  const useBaseline = args.includes("--baseline");
  const cdpIdx = args.indexOf("--cdp");
  const cdpUrl = cdpIdx >= 0 ? args[cdpIdx + 1] : null;
  const thIdx = args.indexOf("--themes");
  const themes = thIdx >= 0 && args[thIdx + 1] ? args[thIdx + 1].split(",").map(s => s.trim()).filter(Boolean) : null;

  if (emitJs) {
    console.log(buildBrowserAuditScript({ checkThemes: themes }));
    process.exit(0);
  }

  if (cdpUrl) {
    const live = await runLiveCdpAudit(cdpUrl, themes);
    console.log(JSON.stringify(live, null, 2));
    process.exit(0);
  }

  const rep = runStaticUiAudit();
  const sigs = extractUiSignatures(rep);

  if (saveBaseline) {
    fs.mkdirSync(path.dirname(UI_BASELINE_PATH), { recursive: true });
    fs.writeFileSync(UI_BASELINE_PATH, JSON.stringify({ createdAt: new Date().toISOString(), count: sigs.length, items: sigs }, null, 2), "utf8");
    console.log(`[UI-AUDIT] Saved baseline (${sigs.length} known items) -> ${toPosix(UI_BASELINE_PATH)}`);
    process.exit(0);
  }

  if (useBaseline && fs.existsSync(UI_BASELINE_PATH)) {
    const base = new Set(JSON.parse(fs.readFileSync(UI_BASELINE_PATH, "utf8")).items || []);
    const newItems = sigs.filter(s => !base.has(s));
    const fixedItems = [...base].filter(s => !sigs.includes(s));
    if (asJson) {
      console.log(JSON.stringify({ baselineCount: base.size, newCount: newItems.length, fixedCount: fixedItems.length, newItems, fixedItems }, null, 2));
    } else {
      console.log(`=== UI-AUDIT BASELINE DIFF (known=${base.size}) ===`);
      console.log(`New UI regressions: ${newItems.length} | Resolved since baseline: ${fixedItems.length}`);
      for (const n of newItems.slice(0, 20)) console.log(`  [NEW] ${n}`);
      for (const f of fixedItems.slice(0, 10)) console.log(`  [FIXED] ${f}`);
    }
    if (strict && newItems.length > 0) process.exit(1);
    process.exit(0);
  }

  if (asJson) {
    console.log(JSON.stringify(rep, null, 2));
  } else {
    console.log("=== WARHAMMER-DBC STATIC UI & THEME AUDIT ===");
    console.log(`CSS files: ${rep.cssFilesScanned} | Themes: ${rep.themeFiles.join(", ")}`);
    console.log(`\n[1] Button Sizing Consistency: ${rep.buttonRulesCount} rules | median height=${rep.buttonMedianHeightPx}px | outliers(<22 or >46px)=${rep.buttonHeightOutliersCount}`);
    console.log(`  Top heights: ${rep.topButtonHeights.map(([k, c]) => `${k}(${c})`).join(", ")}`);
    for (const o of rep.buttonHeightOutliersSample.slice(0, 10)) {
      console.log(`  - ${o.heightPx}px  ${o.file} :: ${o.selector}`);
    }
    console.log(`\n[2] Low-Contrast CSS Rules (WCAG): ${rep.lowContrastCount} flagged`);
    for (const c of rep.lowContrastSample.slice(0, 20)) {
      console.log(`  - ratio=${c.ratio} [${c.theme}${c.isBtn ? " BTN" : ""}] ${c.file} :: ${c.selector}`);
    }
    if (rep.themeHeightDriftCount) {
      console.log(`\n[2b] Cross-Theme Button Height Drift: ${rep.themeHeightDriftCount}`);
      for (const d of rep.themeHeightDrift) {
        console.log(`  - spread=${d.spreadPx}px :: ${d.selector} -> ${JSON.stringify(d.byTheme)}`);
      }
    }
    console.log(`\n[3] Narrow Fixed-Width + nowrap Button Traps (RU overflow risk): ${rep.fixedWidthTrapsCount}`);
    for (const t of rep.fixedWidthTrapsSample.slice(0, 12)) {
      console.log(`  - width=${t.widthPx}px  ${t.file} :: ${t.selector}`);
    }
    if (rep.heavyImportantFiles.length) {
      console.log(`\n[4] Heavy !important CSS files (>=25):`);
      for (const [f, cnt] of rep.heavyImportantFiles.slice(0, 8)) console.log(`  - ${cnt}x  ${f}`);
    }
    console.log(`\nTip: Use --save-baseline / --baseline for zero-noise regression gating, or --emit-js / --cdp for live Foundry DOM audit.`);
  }
  if (strict && (rep.lowContrastCount > 0 || rep.fixedWidthTrapsCount > 0)) process.exit(1);
}
