// module/apps/sector/atlas-geometry.mjs
// Размеры холста сектора, масштабирование, пресеты и нормализация одиночного атласа.

export const W = 2000;
export const H = 1200;
export const MIN_W = 1200;
export const MAX_W = 24000;
export const MIN_H = 800;
export const MAX_H = 15000;
export const PRIMARY_ID = "primary";

export const CANVAS_PRESETS = Object.freeze([
  Object.freeze({ key: "standard",  label: "Стандартный",          w: 2000,  h: 1200,  hint: "до ~25 систем" }),
  Object.freeze({ key: "large",     label: "Крупный",              w: 3200,  h: 2000,  hint: "до ~50 систем" }),
  Object.freeze({ key: "calixis",   label: "Огромный (Каликсида)", w: 4800,  h: 3000,  hint: "60–100+ систем" }),
  Object.freeze({ key: "segmentum", label: "Сегментум",            w: 6400,  h: 4000,  hint: "мультисектор" }),
  Object.freeze({ key: "koronus",   label: "Простор Коронуса",     w: 12000, h: 7500,  hint: "100–250+ систем" }),
  Object.freeze({ key: "expanse",   label: "Мега-простор",         w: 16000, h: 10000, hint: "150–300+ систем" }),
  Object.freeze({ key: "max",       label: "Максимум (Сегментум+)", w: 24000, h: 15000, hint: "до 500+ систем" })
]);

const BASE_DIAG = Math.hypot(W, H);

export const ATLAS_KEYS = Object.freeze([
  "width", "height", "sectors", "subsectors", "zones",
  "routes", "labels", "worlds", "pos", "flags", "ships", "plan", "jump", "visual",
  "eras", "activeEra", "chronicle", "webway"
]);

export function cloneAtlasVal(val) {
  if (val == null || typeof val !== "object") return val;
  if (typeof structuredClone === "function") return structuredClone(val);
  return JSON.parse(JSON.stringify(val));
}

export function makeLocalId(prefix = "sec") {
  const rnd = Math.floor(Math.random() * 1e9).toString(36);
  const ts = Date.now().toString(36).slice(-5);
  return `${prefix}_${ts}${rnd}`.slice(0, 16);
}

export function defaultContourPoly(w, h, seedStr = "") {
  let s = 2166136261;
  for (const ch of String(seedStr || `${w}x${h}`)) {
    s ^= ch.charCodeAt(0);
    s = Math.imul(s, 16777619);
  }
  s = (s >>> 0) || 1;
  const nextR = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const n = 22, cx = w / 2, cy = h / 2, rx = w * 0.44, ry = h * 0.43;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 0.94 + nextR() * 0.12;
    pts.push([Math.round(cx + Math.cos(a) * rx * k), Math.round(cy + Math.sin(a) * ry * k)]);
  }
  return pts;
}

/** Зажать размеры холста в допустимый диапазон `[MIN_W..MAX_W] × [MIN_H..MAX_H]`. */
export function clampSize(w, h) {
  const nw = Number(w), nh = Number(h);
  const cw = Number.isFinite(nw) && nw > 0 ? Math.max(MIN_W, Math.min(MAX_W, Math.round(nw))) : W;
  const ch = Number.isFinite(nh) && nh > 0 ? Math.max(MIN_H, Math.min(MAX_H, Math.round(nh))) : H;
  return { w: cw, h: ch };
}

/** Фактические размеры холста атласа (с безопасным фоллбеком к 2000×1200). */
export function atlasSize(A) {
  return clampSize(A?.width ?? W, A?.height ?? H);
}

/** Центрированный viewBox, плотно вписывающий сектор и звёздные системы без лишних пустых полей. */
export function fitViewRect(A) {
  const { w, h } = atlasSize(A);
  const aspect = h / w;
  const pts = Object.values(A?.pos || {}).filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (pts.length >= 3) {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const [px, py] of pts) {
      if (px < x1) x1 = px;
      if (py < y1) y1 = py;
      if (px > x2) x2 = px;
      if (py > y2) y2 = py;
    }
    const spanX = Math.max(420, x2 - x1);
    const spanY = Math.max(280, y2 - y1);
    const padX = Math.max(150, spanX * 0.14);
    const padY = Math.max(125, spanY * 0.17);
    const boxW = Math.min(w * 1.04, spanX + padX * 2);
    const boxH = Math.min(h * 1.04, spanY + padY * 2);
    const vw = Math.max(boxW, boxH / aspect);
    const vh = vw * aspect;
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    return { x: cx - vw / 2, y: cy - vh / 2, w: vw, h: vh };
  }
  const padX = Math.max(36, w * 0.02);
  const padY = Math.max(32, h * 0.025);
  const vw = Math.max(w + padX * 2, (h + padY * 2) / aspect);
  const vh = vw * aspect;
  return { x: (w - vw) / 2, y: (h - vh) / 2, w: vw, h: vh };
}

/** Максимальная ширина viewBox при отдалении камеры. */
export function maxZoomW(A) {
  const { w, h } = atlasSize(A);
  return Math.max(3400, Math.round(Math.max(w, h) * 1.7));
}

/** Масштабный коэффициент дистанций (ровно 1.0 при 2000×1200 или без width/height). */
export function distScale(A) {
  if (!A || (A.width == null && A.height == null)) return 1;
  const { w, h } = atlasSize(A);
  if (w === W && h === H) return 1;
  return Math.hypot(w, h) / BASE_DIAG;
}

export function blankAtlas({ width = W, height = H } = {}) {
  const { w, h } = clampSize(width, height);
  return {
    width: w, height: h,
    sectors: [], subsectors: [], zones: [],
    routes: [], labels: [], worlds: [],
    pos: {}, flags: {}, ships: {},
    plan: null, jump: null, visual: {},
    eras: [], activeEra: "", chronicle: [],
    webway: null
  };
}

export function normalizeSingleAtlas(raw) {
  const a = raw && typeof raw === "object" ? raw : {};
  const { w, h } = clampSize(a.width ?? W, a.height ?? H);
  return {
    width: w,
    height: h,
    sectors: Array.isArray(a.sectors) ? cloneAtlasVal(a.sectors) : [],
    subsectors: Array.isArray(a.subsectors) ? cloneAtlasVal(a.subsectors) : [],
    zones: Array.isArray(a.zones) ? cloneAtlasVal(a.zones) : [],
    routes: Array.isArray(a.routes) ? cloneAtlasVal(a.routes) : [],
    labels: Array.isArray(a.labels) ? cloneAtlasVal(a.labels) : [],
    worlds: Array.isArray(a.worlds) ? cloneAtlasVal(a.worlds) : [],
    pos: a.pos && typeof a.pos === "object" && !Array.isArray(a.pos) ? cloneAtlasVal(a.pos) : {},
    flags: a.flags && typeof a.flags === "object" && !Array.isArray(a.flags) ? cloneAtlasVal(a.flags) : {},
    ships: a.ships && typeof a.ships === "object" && !Array.isArray(a.ships) ? cloneAtlasVal(a.ships) : {},
    plan: a.plan && typeof a.plan === "object" ? cloneAtlasVal(a.plan) : null,
    jump: a.jump && typeof a.jump === "object" ? cloneAtlasVal(a.jump) : null,
    visual: a.visual && typeof a.visual === "object" && !Array.isArray(a.visual) ? cloneAtlasVal(a.visual) : {},
    eras: Array.isArray(a.eras) ? cloneAtlasVal(a.eras) : [],
    activeEra: typeof a.activeEra === "string" ? a.activeEra : "",
    chronicle: Array.isArray(a.chronicle) ? cloneAtlasVal(a.chronicle) : [],
    webway: a.webway && typeof a.webway === "object" && !Array.isArray(a.webway) ? cloneAtlasVal(a.webway) : null
  };
}
