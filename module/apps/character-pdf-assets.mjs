// module/apps/character-pdf-assets.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Ресурсы, типографика, палитра и графические примитивы PDF-листа DoomBC:
//  • подлинный фон страниц книги DoomBC (`assets/ui/doombc-page-bg.webp`)
//    и рваная пергаментная врезка (`assets/ui/doombc-callout-bg.webp`);
//  • локальные шрифты (кириллица + латиница!): WH Cormorant SC, WH Philosopher,
//    WH PT Serif, WH PT Sans Narrow, WH Jura;
//  • примитивы имперских рамок (скошенные 45° углы, бордовые ленты, ромбы
//    мастерства навыков) и очистка описаний талантов/трейтов без «•…».
// ═══════════════════════════════════════════════════════════════════════════

import { IMPROVEMENT_BONUS } from "../constants/characteristics.mjs";
import { WEAPON_PROPERTIES } from "../constants/weapon-properties.mjs";
import { unnaturalRating } from "../helpers/test.mjs";

export const DOSSIER_MODES = Object.freeze({ doombc: "doombc", print: "print" });

export function normalizeDossierMode(mode) {
  return mode === "print" ? "print" : "doombc";
}

export const ALIGN_RU = Object.freeze({
  loyalist: "Лоялист (Империум)",
  heretic:  "Хаос / Еретик",
  renegade: "Ренегат",
  xenos:    "Ксенос",
  unaligned: "Вне фракций"
});

export const VIRTUE_RU = Object.freeze({
  faith: "Вера", valour: "Доблесть", insight: "Прозрение", fortitude: "Стойкость", perfection: "Чистота"
});

export const DMG_ABBR = Object.freeze({ energy: "E", impact: "I", rending: "R", blast: "X", chemical: "C" });
export const RANK_MOD = Object.freeze({ untrained: "−20", knows: "+0", trained: "+10", veteran: "+20", expert: "+30", master: "+40" });
export const RANK_LEVEL = Object.freeze({ untrained: 0, knows: 1, trained: 2, veteran: 3, expert: 4, master: 5 });

export const HIT_ZONES = Object.freeze([
  { key: "head",     label: "Голова",      short: "ГОЛОВА",   roll: "01–10" },
  { key: "rightArm", label: "Правая рука", short: "ПР. РУКА", roll: "11–20" },
  { key: "leftArm",  label: "Левая рука",  short: "ЛВ. РУКА", roll: "21–30" },
  { key: "body",     label: "Торс",        short: "ТОРС",     roll: "31–70" },
  { key: "rightLeg", label: "Правая нога", short: "ПР. НОГА", roll: "71–85" },
  { key: "leftLeg",  label: "Левая нога",  short: "ЛВ. НОГА", roll: "86–00" }
]);

// Шрифтовые стеки (НОЛЬ Calibri / Arial — только подлинные книжные шрифты системы!)
export const F_SC    = '"WH Cormorant SC", "WH Philosopher", Georgia, serif';
export const F_DISP  = '"WH Philosopher", "WH PT Serif", Georgia, serif';
export const F_SERIF = '"WH PT Serif", Georgia, serif';
export const F_COND  = '"WH PT Sans Narrow", "WH Philosopher", sans-serif';
export const F_NUM   = '"WH Jura", "WH PT Sans Narrow", sans-serif';

// Грузим ОБА диапазона (cyrillic + latin) для каждого семейства, чтобы латинские
// термины (Misericorde, Quick Draw, Comm.Q, WS/BS) не выпадали в системный шрифт!
const FONT_SPECS = Object.freeze([
  ["WH Cormorant SC",   "assets/fonts/CormorantSC-normal-700-cyrillic.woff2",  { weight: "700" }],
  ["WH Cormorant SC",   "assets/fonts/CormorantSC-normal-700-latin.woff2",     { weight: "700" }],
  ["WH Cormorant SC",   "assets/fonts/CormorantSC-normal-600-cyrillic.woff2",  { weight: "600" }],
  ["WH Cormorant SC",   "assets/fonts/CormorantSC-normal-600-latin.woff2",     { weight: "600" }],
  ["WH Philosopher",    "assets/fonts/Philosopher-normal-700-cyrillic.woff2",  { weight: "700" }],
  ["WH Philosopher",    "assets/fonts/Philosopher-normal-700-latin.woff2",     { weight: "700" }],
  ["WH Philosopher",    "assets/fonts/Philosopher-normal-400-cyrillic.woff2",  { weight: "400" }],
  ["WH Philosopher",    "assets/fonts/Philosopher-normal-400-latin.woff2",     { weight: "400" }],
  ["WH Philosopher",    "assets/fonts/Philosopher-italic-400-cyrillic.woff2",  { weight: "400", style: "italic" }],
  ["WH Philosopher",    "assets/fonts/Philosopher-italic-400-latin.woff2",     { weight: "400", style: "italic" }],
  ["WH PT Serif",       "assets/fonts/PTSerif-normal-700-cyrillic.woff2",      { weight: "700" }],
  ["WH PT Serif",       "assets/fonts/PTSerif-normal-700-latin.woff2",         { weight: "700" }],
  ["WH PT Serif",       "assets/fonts/PTSerif-normal-400-cyrillic.woff2",      { weight: "400" }],
  ["WH PT Serif",       "assets/fonts/PTSerif-normal-400-latin.woff2",         { weight: "400" }],
  ["WH PT Serif",       "assets/fonts/PTSerif-italic-400-cyrillic.woff2",      { weight: "400", style: "italic" }],
  ["WH PT Serif",       "assets/fonts/PTSerif-italic-400-latin.woff2",         { weight: "400", style: "italic" }],
  ["WH PT Sans Narrow", "assets/fonts/PTSansNarrow-normal-700-cyrillic.woff2", { weight: "700" }],
  ["WH PT Sans Narrow", "assets/fonts/PTSansNarrow-normal-700-latin.woff2",    { weight: "700" }],
  ["WH PT Sans Narrow", "assets/fonts/PTSansNarrow-normal-400-cyrillic.woff2", { weight: "400" }],
  ["WH PT Sans Narrow", "assets/fonts/PTSansNarrow-normal-400-latin.woff2",    { weight: "400" }],
  ["WH Jura",           "assets/fonts/Jura-normal-500-cyrillic.woff2",         { weight: "500" }],
  ["WH Jura",           "assets/fonts/Jura-normal-500-latin.woff2",            { weight: "500" }]
]);

const BODY_ZONES = Object.freeze(["head", "body", "left-arm", "right-arm", "left-leg", "right-leg"]);

let _fontsLoadedPromise = null;
const _imgCache = new Map();

export function stripHtml(raw) {
  return String(raw || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&mdash;/gi, "—")
    .replace(/&ndash;/gi, "–")
    .replace(/\.\.\./g, "…")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Аккуратно очищает и сжимает описание таланта/трейта/препарата для книжной колонки:
 * убирает лишние пустые строки, склеивает рваные маркеры и никогда не оставляет висячее «•…».
 */
export function sanitizeCardText(raw, maxLen = 210) {
  const s = stripHtml(raw)
    .split(/\r?\n/)
    .map(ln => ln.replace(/^[\s•·\-–—]+/, "").trim())
    .filter(Boolean)
    .join(" · ")
    .replace(/:\s*·\s*/g, ": ")
    .replace(/\s{2,}/g, " ");
  if (!s) return "";
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const sp = cut.lastIndexOf(" ");
  const clean = (sp > maxLen * 0.62 ? cut.slice(0, sp) : cut)
    .replace(/[\s,;:·•\-–—(]+$/, "");
  return `${clean}…`;
}

export function truncateNote(raw, maxLen = 210) {
  return sanitizeCardText(raw, maxLen);
}

export function collectElites(sys) {
  const out = [], seen = new Set();
  const push = (val) => {
    const s = String(val || "").trim();
    if (s && !seen.has(s.toLowerCase())) { seen.add(s.toLowerCase()); out.push(s); }
  };
  push(sys.eliteArchetype);
  for (const e of (Array.isArray(sys.eliteArchetypes) ? sys.eliteArchetypes : [])) push(typeof e === "string" ? e : (e?.name || e?.label));
  for (const e of (Array.isArray(sys.chosenElites) ? sys.chosenElites : [])) push(typeof e === "string" ? e : (e?.name || e?.label));
  return out;
}

export function fmtWeaponProp(p) {
  if (!p) return "";
  const key = typeof p === "string" ? p : p.key;
  if (!key) return "";
  const label = WEAPON_PROPERTIES[key]?.label || key;
  if (typeof p === "string") return label;
  const r = p.rating;
  if (r !== undefined && r !== null && r !== "" && r !== 0) {
    const r2 = p.rating2;
    return (r2 !== undefined && r2 !== null && r2 !== "" && r2 !== 0) ? `${label} (${r}/${r2})` : `${label} (${r})`;
  }
  return label;
}

export function fmtRof(sys) {
  if (sys.weaponClass === "melee") return "ББ";
  const s = Number(sys.rof_single) > 0 ? "S" : "—";
  const semi = Number(sys.rof_semi) > 0 ? String(sys.rof_semi) : "—";
  const full = Number(sys.rof_full) > 0 ? String(sys.rof_full) : "—";
  return `${s}/${semi}/${full}`;
}

export function charMetricsOf(actor, key) {
  const c = actor?.system?.characteristics?.[key] || {};
  const base = Number(c.base) || 0;
  const imp = IMPROVEMENT_BONUS[c.improvement] || 0;
  const adv = (Number(c.advance) || 0) + imp;
  const computedTotal = Math.max(0, base + adv);
  const rawTotal = Number(c.total);
  const total = (Number.isFinite(rawTotal) && (rawTotal > 0 || computedTotal === 0)) ? rawTotal : computedTotal;
  const naturalBonus = Math.floor(total / 10);
  const unFromHelper = unnaturalRating(actor, key);
  const rawBonus = Number(c.bonus);
  const derivedBonus = (Number.isFinite(rawBonus) && (rawBonus > 0 || naturalBonus === 0)) ? rawBonus : (naturalBonus + unFromHelper);
  const unnatural = Math.max(unFromHelper, Math.max(0, derivedBonus - naturalBonus));
  const bonus = Math.max(derivedBonus, naturalBonus + unnatural);
  return { base, adv, total, bonus, unnatural };
}

export function fitSingleLine(ctx, text, maxW) {
  const s = String(text ?? "");
  if (ctx.measureText(s).width <= maxW) return s;
  let lo = 0, hi = s.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(`${s.slice(0, mid)}…`).width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  const trimmed = s.slice(0, Math.max(0, lo)).replace(/[\s,;:·•\-–—(]+$/, "");
  return `${trimmed}…`;
}

export function wrapTextLines(ctx, text, maxW, maxLines = 999) {
  const raw = String(text || "");
  if (!raw.trim()) return [];
  const lines = [];
  let truncated = false;
  for (const para of raw.split(/\r?\n/)) {
    if (!para.trim()) { if (lines.length && lines.length < maxLines) lines.push(""); continue; }
    let cur = "";
    for (const w of para.split(/\s+/)) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width <= maxW) { cur = test; continue; }
      if (cur) { lines.push(cur); if (lines.length >= maxLines) { truncated = true; cur = ""; break; } }
      if (ctx.measureText(w).width > maxW) {
        let part = "";
        for (const ch of w) {
          if (ctx.measureText(part + ch).width > maxW && part) {
            lines.push(part);
            if (lines.length >= maxLines) { truncated = true; part = ""; break; }
            part = ch;
          } else part += ch;
        }
        if (truncated) { cur = ""; break; }
        cur = part;
      } else cur = w;
    }
    if (cur) { if (lines.length < maxLines) lines.push(cur); else truncated = true; }
    if (truncated) break;
  }
  if (truncated && lines.length) {
    lines[lines.length - 1] = fitSingleLine(ctx, `${lines[lines.length - 1].replace(/[\s,;:·•\-–—(]+$/, "")}…`, maxW);
  }
  return lines;
}

/** Путь со скошенными 45° имперскими углами (фирменная геометрия листов WH40K / DoomBC). */
export function traceChamferPath(ctx, x, y, w, h, cut = 8) {
  const c = Math.min(cut, w / 4, h / 4);
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

/** Рисует скошенную рамку бланка персонажа с полупрозрачной пергаментной подложкой и двойной обводкой. */
export function drawChamferPanel(ctx, x, y, w, h, pal, { cut = 9, fill = pal.vellumFill, stroke = pal.line, inner = true } = {}) {
  traceChamferPath(ctx, x, y, w, h, cut);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  if (inner && w > 24 && h > 24) {
    traceChamferPath(ctx, x + 3, y + 3, w - 6, h - 6, Math.max(4, cut - 2));
    ctx.strokeStyle = pal.brassSoft;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
}

/** Рисует фирменную бордовую ленту заголовка раздела DoomBC с золотистым кантом и ромбом. */
export function drawRibbonHeader(ctx, x, y, w, h, title, rightNote, pal) {
  const cut = Math.min(7, h * 0.28);
  traceChamferPath(ctx, x, y, w, h, cut);
  ctx.fillStyle = pal.statBarBg;
  ctx.fill();
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Тонкий латунный нижний кант внутри ленты
  ctx.strokeStyle = pal.brassLine;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x + cut + 4, y + h - 2.5);
  ctx.lineTo(x + w - cut - 4, y + h - 2.5);
  ctx.stroke();

  // Декоративный ромб слева
  const cy = y + h / 2;
  ctx.fillStyle = pal.brassHi;
  ctx.beginPath();
  ctx.moveTo(x + 12, cy - 3.5);
  ctx.lineTo(x + 15.5, cy);
  ctx.lineTo(x + 12, cy + 3.5);
  ctx.lineTo(x + 8.5, cy);
  ctx.closePath();
  ctx.fill();

  const rightW = rightNote ? Math.min(w * 0.45, 220) : 0;
  ctx.fillStyle = pal.statBarText;
  ctx.font = `700 ${h >= 28 ? 17 : 14.5}px ${F_SC}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(fitSingleLine(ctx, String(title || "").toUpperCase(), w - 34 - rightW), x + 22, cy + 0.5);

  if (rightNote) {
    ctx.fillStyle = pal.ribbonSubText;
    ctx.font = `700 12.5px ${F_COND}`;
    ctx.textAlign = "right";
    ctx.fillText(fitSingleLine(ctx, rightNote, rightW), x + w - 12, cy + 0.5);
  }
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

/** Рисует 4 ромба мастерства навыка (+0 / +10 / +20 / +30, и золотую точку для +40). */
export function drawMasteryPips(ctx, x, cy, rankKey, pal) {
  const lvl = RANK_LEVEL[rankKey] ?? 1;
  const r = 3.5, step = 10.5;
  for (let i = 0; i < 4; i++) {
    const px = x + i * step + r;
    ctx.beginPath();
    ctx.moveTo(px, cy - r);
    ctx.lineTo(px + r, cy);
    ctx.lineTo(px, cy + r);
    ctx.lineTo(px - r, cy);
    ctx.closePath();
    if (i < lvl) {
      ctx.fillStyle = lvl >= 5 ? pal.redAccent : pal.statBarBg;
      ctx.fill();
    } else {
      ctx.fillStyle = pal.pipEmpty;
      ctx.fill();
    }
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
}

export function resolveSystemAssetUrl(relPath) {
  const clean = String(relPath || "").replace(/^\/+/, "");
  if (!clean) return "";
  if (/^(?:https?:|data:image\/)/i.test(clean)) return clean;
  const withSys = clean.startsWith("systems/") ? clean : `systems/warhammer-dbc/${clean}`;
  try {
    if (typeof globalThis.foundry?.utils?.getRoute === "function") return globalThis.foundry.utils.getRoute(withSys);
  } catch { /* ignore */ }
  return `/${withSys}`;
}

export function resolveActorImageUrl(raw) {
  const s = String(raw || "").trim();
  if (!s || /^(?:javascript|vbscript|data:text\/html)/i.test(s)) return "";
  if (/^(?:https?:|data:image\/)/i.test(s)) return s;
  try {
    if (typeof globalThis.foundry?.utils?.getRoute === "function") return globalThis.foundry.utils.getRoute(s);
  } catch { /* ignore */ }
  return s.startsWith("/") ? s : `/${s}`;
}

export function ensureDossierFonts() {
  const FontFaceCtor = globalThis.FontFace;
  if (typeof document === "undefined" || typeof FontFaceCtor !== "function" || !document.fonts) return Promise.resolve();
  if (_fontsLoadedPromise) return _fontsLoadedPromise;
  _fontsLoadedPromise = (async () => {
    const jobs = FONT_SPECS.map(async ([family, rel, desc]) => {
      try {
        const face = new FontFaceCtor(family, `url("${resolveSystemAssetUrl(rel)}") format("woff2")`, desc);
        const loaded = await face.load();
        document.fonts.add(loaded);
      } catch { /* ignore */ }
    });
    await Promise.allSettled(jobs);
    try { await document.fonts.ready; } catch { /* ignore */ }
  })();
  return _fontsLoadedPromise;
}

export function loadDossierImage(url) {
  if (!url || typeof Image === "undefined") return Promise.resolve(null);
  if (_imgCache.has(url)) return _imgCache.get(url);
  const p = new Promise(resolve => {
    const img = new Image();
    let done = false;
    const finish = (v) => { if (!done) { done = true; clearTimeout(t); resolve(v); } };
    const t = setTimeout(() => finish(null), 3000);
    if (!url.startsWith("data:")) img.crossOrigin = "anonymous";
    img.onload = () => finish(img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null);
    img.onerror = () => finish(null);
    img.src = url;
  });
  _imgCache.set(url, p);
  return p;
}

/** Аутентичная книжная палитра DoomBC (`doombc` — подлинный пергамент книги, `print` — печатный лист). */
export function buildDossierPalette(baseTheme, mode = "doombc") {
  const isPrint = normalizeDossierMode(mode) === "print";
  return {
    mode: isPrint ? "print" : "doombc",
    isPrint,
    pageBg: isPrint ? "#ffffff" : "#f3e7c6",
    vellumFill: isPrint ? "rgba(250, 248, 243, 0.92)" : "rgba(252, 245, 224, 0.56)",
    vellumStrong: isPrint ? "#f4f1e8" : "rgba(247, 236, 206, 0.78)",
    statBarBg: "#5e1c1b",
    statBarText: "#faf2df",
    ribbonSubText: "#e6d5b1",
    oliveBarBg: isPrint ? "#b7af82" : "#8c804c",
    oliveBarText: "#14100c",
    oliveSoft: isPrint ? "rgba(140, 128, 76, 0.16)" : "rgba(140, 128, 76, 0.24)",
    rowTint: isPrint ? "rgba(140, 128, 76, 0.12)" : "rgba(140, 128, 76, 0.17)",
    brassLine: "rgba(199, 168, 102, 0.72)",
    brassHi: "#d9ba73",
    brassSoft: "rgba(120, 96, 56, 0.45)",
    calloutFallbackBg: isPrint ? "#f7f4ea" : "#e7d2a3",
    calloutBorder: isPrint ? "#8c7f52" : "#785d37",
    redAccent: "#9c181d",
    crimsonRule: "#632423",
    ink: "#15110d",
    inkSoft: "#2b231b",
    inkMuted: "#5e503d",
    line: "#1d1712",
    lineSoft: "rgba(42, 33, 22, 0.30)",
    pipEmpty: isPrint ? "#ffffff" : "rgba(252, 245, 224, 0.72)",
    bodyLine: "#231b14",
    bodyFill: isPrint ? "rgba(140, 128, 76, 0.18)" : "rgba(128, 114, 68, 0.28)",
    pageNumBg: "#f2e7c9",
    pageBgRel: isPrint ? "" : "assets/ui/doombc-page-bg.webp",
    calloutBgRel: isPrint ? "" : "assets/ui/doombc-callout-bg.webp",
    seal: baseTheme?.seal || "DOOMBC · ЛИСТ ПЕРСОНАЖА"
  };
}

export async function buildTintedBodyDiagram(isFemale, { fillColor, lineColor }) {
  if (typeof document === "undefined") return null;
  const folder = isFemale ? "assets/body/female/scan" : "assets/body/scan";
  const [fills, lines] = await Promise.all([
    Promise.all(BODY_ZONES.map(z => loadDossierImage(resolveSystemAssetUrl(`${folder}/${z}-fill.png`)))),
    Promise.all(BODY_ZONES.map(z => loadDossierImage(resolveSystemAssetUrl(`${folder}/${z}-line.png`))))
  ]);
  const sample = lines.find(Boolean) || fills.find(Boolean);
  if (!sample) return null;
  const w = sample.naturalWidth, h = sample.naturalHeight;
  const tint = (imgs, color) => {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    for (const im of imgs) if (im) g.drawImage(im, 0, 0, w, h);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    return c;
  };
  const out = document.createElement("canvas");
  out.width = w; out.height = h;
  const g = out.getContext("2d");
  g.drawImage(tint(fills, fillColor), 0, 0);
  g.drawImage(tint(lines, lineColor), 0, 0);
  return out;
}

export async function loadDossierArtBundle(actor, palette) {
  const isFemale = /жен|fem|девуш|woman|she/i.test(String(actor?.system?.bio?.gender || ""));
  const [pageBg, calloutBg, portrait, bodyDiagram] = await Promise.all([
    palette.pageBgRel ? loadDossierImage(resolveSystemAssetUrl(palette.pageBgRel)) : Promise.resolve(null),
    palette.calloutBgRel ? loadDossierImage(resolveSystemAssetUrl(palette.calloutBgRel)) : Promise.resolve(null),
    loadDossierImage(resolveActorImageUrl(actor?.img)),
    buildTintedBodyDiagram(isFemale, { fillColor: palette.bodyFill, lineColor: palette.bodyLine })
  ]);
  return { pageBg, calloutBg, portrait, bodyDiagram };
}
