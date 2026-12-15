// module/apps/sector/holo-visual.mjs
// Палитры, пресеты и нормализация настроек внешнего вида 3D-гололита сектора.

import { hashStr } from "./geometry.mjs";

export const VISUAL_PRESETS = Object.freeze({
  auto:        Object.freeze({ label: "По теме интерфейса", auto: true }),
  imperial:    Object.freeze({ label: "Имперский Золотой", core: "#e6ba6e", arm: "#46586e", rift: "#cc3464", accent: "#e8c87a", frost: "#c4bfa8", bg: "#050608", starTint: "#efe6d4", grid: "#a89d82" }),
  nightlords:  Object.freeze({ label: "Повелители Ночи",   core: "#5c92cc", arm: "#152a60", rift: "#ec3468", accent: "#9ed4ff", frost: "#d8eaff", bg: "#02040a", starTint: "#e4f2ff", grid: "#7caae6" }),
  khorne:      Object.freeze({ label: "Багровый Кхорн",    core: "#e0683a", arm: "#6a1820", rift: "#ff2d34", accent: "#eb8d4c", frost: "#d4a498", bg: "#070304", starTint: "#ffd8c4", grid: "#b55a4a" }),
  nurgle:      Object.freeze({ label: "Мгла Нургла",       core: "#a6be62", arm: "#344f34", rift: "#7ca236", accent: "#c2d47c", frost: "#a4bc9c", bg: "#040705", starTint: "#deeac4", grid: "#7b9668" }),
  tzeentch:    Object.freeze({ label: "Астрал Тзинча",     core: "#72d4f4", arm: "#4c2c96", rift: "#cc44ee", accent: "#8ae2ff", frost: "#b2c8ec", bg: "#04040c", starTint: "#d8ecff", grid: "#7e8cd4" }),
  slaanesh:    Object.freeze({ label: "Аметист Слаанеш",   core: "#ee9ec6", arm: "#662476", rift: "#f03a8e", accent: "#f2bad8", frost: "#ceb6d8", bg: "#070309", starTint: "#ffe2f0", grid: "#b57cb0" }),
  undivided:   Object.freeze({ label: "Хаос Неделимый",    core: "#d89a50", arm: "#542438", rift: "#d22a44", accent: "#e4b46c", frost: "#c8b6a4", bg: "#060406", starTint: "#f2e2ce", grid: "#a48668" }),
  coldVoid:    Object.freeze({ label: "Холодная Пустота",  core: "#82b0d8", arm: "#263e5e", rift: "#6c3c9c", accent: "#a8d2f0", frost: "#96b8d4", bg: "#020408", starTint: "#d6eafc", grid: "#6c92b4" }),
  crimsonRift:  Object.freeze({ label: "Край Цикатрикса",   core: "#e8a866", arm: "#4a2a68", rift: "#ec3478", accent: "#f2c67c", frost: "#b8b4d8", bg: "#05030a", starTint: "#e6def4", grid: "#9280b2" }),
  silenceReach: Object.freeze({ label: "Предел Безмолвия", core: "#e8bc68", arm: "#26467e", rift: "#e42b6a", accent: "#f2cd7a", frost: "#d0dff4", bg: "#02040a", starTint: "#f2eadc", grid: "#b59454" })
});

export const DEFAULT_VISUAL = Object.freeze({
  preset: "auto",
  coreColor: "",
  armColor: "",
  riftColor: "",
  starDensity: 1.0,
  nebulaGain: 1.0,
  spiralGain: 0.9,
  bloom: 0.95,
  tilt: 58,
  yaw: -18,
  grid: true,
  seed: 0
});

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function clampNum(v, lo, hi, fb) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
}

export function cleanHex(v) {
  const s = String(v || "").trim();
  return HEX_RE.test(s) ? s.toLowerCase() : "";
}

/** Нормализует объект `atlas.visual`, безопасно заполняя значения по умолчанию. */
export function normalizeVisual(raw, fallbackKey = "sector") {
  const src = raw && typeof raw === "object" ? raw : {};
  const preset = VISUAL_PRESETS[src.preset] ? src.preset : "auto";
  const defSeed = (hashStr(String(fallbackKey || "sector")) % 89999) + 10000;
  const seedRaw = Number(src.seed);
  const seed = Number.isFinite(seedRaw) && seedRaw > 0 ? Math.max(1, Math.min(999999, Math.round(seedRaw))) : defSeed;
  return {
    preset,
    coreColor: cleanHex(src.coreColor),
    armColor: cleanHex(src.armColor),
    riftColor: cleanHex(src.riftColor),
    starDensity: clampNum(src.starDensity, 0.25, 1.8, DEFAULT_VISUAL.starDensity),
    nebulaGain: clampNum(src.nebulaGain, 0.0, 1.8, DEFAULT_VISUAL.nebulaGain),
    spiralGain: clampNum(src.spiralGain, 0.0, 1.5, DEFAULT_VISUAL.spiralGain),
    bloom: clampNum(src.bloom, 0.0, 1.6, DEFAULT_VISUAL.bloom),
    tilt: clampNum(src.tilt, 24, 89, DEFAULT_VISUAL.tilt),
    yaw: clampNum(src.yaw, -60, 60, DEFAULT_VISUAL.yaw),
    grid: src.grid !== false,
    seed
  };
}

/** Определяет активную тему интерфейса Foundry (`wh-theme-*`) для авто-пресета. */
export function detectActiveThemePreset() {
  if (typeof document === "undefined") return "imperial";
  const cl = document.documentElement?.classList;
  if (!cl) return "imperial";
  if (cl.contains("wh-theme-night")) return "nightlords";
  if (cl.contains("wh-theme-khorne")) return "khorne";
  if (cl.contains("wh-theme-nurgle")) return "nurgle";
  if (cl.contains("wh-theme-tzeentch")) return "tzeentch";
  if (cl.contains("wh-theme-slaanesh")) return "slaanesh";
  if (cl.contains("wh-theme-chaos")) return "undivided";
  return "imperial";
}

export function hexToRgb01(hex, fb = [0.85, 0.72, 0.45]) {
  const s = cleanHex(hex);
  if (!s) return fb;
  return [
    parseInt(s.slice(1, 3), 16) / 255,
    parseInt(s.slice(3, 5), 16) / 255,
    parseInt(s.slice(5, 7), 16) / 255
  ];
}

export function hexToRgba(hex, alpha = 1) {
  const [r, g, b] = hexToRgb01(hex, [0.85, 0.72, 0.45]);
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${alpha})`;
}

/** Возвращает полную готовую палитру и численные параметры для WebGL2 и 2D-оверлея. */
export function resolveVisualPalette(rawVisual, fallbackKey = "sector") {
  const v = normalizeVisual(rawVisual, fallbackKey);
  const presetKey = v.preset === "auto" ? detectActiveThemePreset() : v.preset;
  const base = VISUAL_PRESETS[presetKey] || VISUAL_PRESETS.imperial;
  const coreHex = v.coreColor || base.core;
  const armHex = v.armColor || base.arm;
  const riftHex = v.riftColor || base.rift;
  const accentHex = v.coreColor || base.accent;
  return {
    ...v,
    resolvedPreset: presetKey,
    coreHex,
    armHex,
    riftHex,
    accentHex,
    frostHex: base.frost,
    bgHex: base.bg,
    starTintHex: base.starTint,
    gridHex: base.grid,
    coreRgb: hexToRgb01(coreHex),
    armRgb: hexToRgb01(armHex),
    riftRgb: hexToRgb01(riftHex),
    bgRgb: hexToRgb01(base.bg, [0.016, 0.024, 0.047]),
    starTintRgb: hexToRgb01(base.starTint, [0.85, 0.9, 1.0]),
    gridRgb: hexToRgb01(base.grid, [0.53, 0.64, 0.77])
  };
}

/** Стандартная пара эпох кампании (M41 До Трещины ↔ M42 Индомитус / Эпоха Разлома). */
export const DEFAULT_ERAS_M41_M42 = Object.freeze([
  Object.freeze({
    id: "m41",
    code: "M41",
    label: "До Трещины",
    riftIntensity: 0.28,
    beaconGain: 1.25,
    nihilus: false,
    desc: "Свет Астрономикона ещё пробивается к дальним маркам; старые варп-тракты открыты, а Цикатрикс Маледиктум не разорвал галактику."
  }),
  Object.freeze({
    id: "m42",
    code: "M42",
    label: "Эпоха Разлома",
    riftIntensity: 1.05,
    beaconGain: 0.62,
    nihilus: true,
    desc: "После падения Кадии Великий Разлом расколол Империум надвое; варп-бури бушуют на рубежах, а Империум Нигилус погружён во тьму."
  })
]);

export const ERA_STATUS_META = Object.freeze({
  intact:    Object.freeze({ label: "Действует",         color: "#76d69e", badge: "ok" }),
  fortified: Object.freeze({ label: "Укреплён",          color: "#8ac6f2", badge: "ok" }),
  besieged:  Object.freeze({ label: "В осаде",           color: "#f0b44c", badge: "gold" }),
  warpCut:   Object.freeze({ label: "Отрезан бурей",     color: "#c87ae8", badge: "dim" }),
  lost:      Object.freeze({ label: "Потерян / Разрушен", color: "#e65c64", badge: "bad" })
});

/** Возвращает список эпох сектора (или [] если эпохи отключены). */
export function sectorEras(A) {
  return Array.isArray(A?.eras) ? A.eras.filter(e => e && typeof e === "object" && e.id) : [];
}

/** Разрешает активную эпоху просмотра с учётом клиентского переключателя и дефолта сектора. */
export function resolveActiveEra(A, clientEraId = "") {
  const list = sectorEras(A);
  if (!list.length) return null;
  if (clientEraId) {
    const hit = list.find(e => e.id === clientEraId);
    if (hit) return hit;
  }
  if (A?.activeEra) {
    const hit = list.find(e => e.id === A.activeEra);
    if (hit) return hit;
  }
  return list[list.length - 1];
}

/** Статус системы или мира в активной эпохе (`intact` | `fortified` | `besieged` | `warpCut` | `lost`). */
export function resolveEraNodeState(era, node) {
  if (!node) return { status: "intact", statusText: "", lost: false, besieged: false };
  const eraId = era?.id || "";
  const override = era?.systemStates?.[node.id] || node.eraStates?.[eraId] || null;
  const status = typeof override === "string"
    ? override
    : (override?.status || (node.lost ? "lost" : "intact"));
  const statusText = typeof override === "object" && override?.text
    ? String(override.text)
    : (node.eraStatus?.[eraId] || (ERA_STATUS_META[status]?.label || ""));
  return {
    status,
    statusText,
    lost: status === "lost",
    besieged: status === "besieged",
    warpCut: status === "warpCut"
  };
}

