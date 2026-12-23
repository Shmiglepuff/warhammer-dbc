// module/constants/star-appearance.mjs
// Единый источник истины для внешности звёзд и сингулярностей (Чёрных, Белых и Красных дыр):
// готовые цветовые шаблоны, произвольный hex-цвет, шкала размеров 1–10 и генератор звёзд.

import { STAR_CLASSES, SINGULARITY_STARS, EXOTIC_STARS } from "./star-system.mjs";

export const STAR_SIZE_MIN = 1;
export const STAR_SIZE_MAX = 10;

// Базовая таблица размеров (1..10) для звёзд и для сингулярностей (дыр).
export const STAR_SIZE_TIERS = Object.freeze({
  1:  { tier: 1,  scale: 0.50, sectorScale: 0.72, label: "Микрокарлик",       holeLabel: "Микросингулярность",  desc: "Крошечное сверхплотное светило с узкой зоной прогрева." },
  2:  { tier: 2,  scale: 0.62, sectorScale: 0.78, label: "Карликовая",        holeLabel: "Малый коллапсар",     desc: "Компактное тело малой светимости и умеренного радиуса." },
  3:  { tier: 3,  scale: 0.74, sectorScale: 0.85, label: "Малая",             holeLabel: "Компактная дыра",     desc: "Небольшое светило; близкие орбиты подходят к самой короне." },
  4:  { tier: 4,  scale: 0.87, sectorScale: 0.92, label: "Умеренная",         holeLabel: "Звёздная масса",      desc: "Чуть меньше стандартного солнечного эталона." },
  5:  { tier: 5,  scale: 1.00, sectorScale: 1.00, label: "Стандартная",       holeLabel: "Стандартная дыра",    desc: "Эталонный размер жёлтого светила / классической сингулярности." },
  6:  { tier: 6,  scale: 1.16, sectorScale: 1.09, label: "Крупная",           holeLabel: "Тяжёлая сингулярность", desc: "Увеличенный диск, мощная корона и широкий гравитационный колодец." },
  7:  { tier: 7,  scale: 1.34, sectorScale: 1.18, label: "Гигант",            holeLabel: "Массивный провал",    desc: "Величественное светило, заметно оттесняющее внутренние орбиты." },
  8:  { tier: 8,  scale: 1.54, sectorScale: 1.28, label: "Сверхгигант",       holeLabel: "Гигантский разлом",   desc: "Исполинский радиус; корона и приливные силы доминируют в системе." },
  9:  { tier: 9,  scale: 1.76, sectorScale: 1.38, label: "Гипергигант",       holeLabel: "Сверхмассивная",      desc: "Колоссальный объект, сравнимый с целой внутренней зоной орбит." },
  10: { tier: 10, scale: 2.00, sectorScale: 1.48, label: "Колосс-левиафан",   holeLabel: "Галактическое ядро",  desc: "Предельный масштаб (×4 к карлику): чудовищное светило или бездна." }
});

// Естественный размер по умолчанию (1..10) для каждого из 22 классов, когда starSize === 0 (Авто).
export const DEFAULT_STAR_SIZE_BY_CLASS = Object.freeze({
  neutronStar: 2,
  whiteDwarf: 2,
  pulsar: 3,
  magnetar: 3,
  redDwarf: 3,
  orangeDwarf: 4,
  flareStar: 4,
  variable: 4,
  darkStar: 5,
  yellowDwarf: 5,
  whiteStar: 5, blueWhiteStar: 6, yellowWhiteStar: 5,
  greenStar: 5,
  violetStar: 5,
  protostar: 6,
  prismaticStar: 6,
  blackHole: 6,
  whiteHole: 6,
  redHole: 7,
  wolfRayet: 7,
  blueGiant: 8,
  redGiant: 8,
  supergiant: 9
});

// Базовые канонические цвета классов (используются, если не заданы ни шаблон, ни свой цвет).
export const CLASS_DEFAULT_HEX = Object.freeze({
  yellowDwarf: "#ffd65a",
  orangeDwarf: "#ffa04d",
  redDwarf: "#ff6a4d",
  whiteStar: "#eef4ff", blueWhiteStar: "#b9dfff", yellowWhiteStar: "#fff1bd",
  blueGiant: "#7ab8ff",
  redGiant: "#ff5040",
  supergiant: "#ffe9a8",
  whiteDwarf: "#dfe8ff",
  neutronStar: "#82d4ee",
  pulsar: "#74dcf2",
  blackHole: "#b878ff",
  whiteHole: "#eef8ff",
  redHole: "#ff2d42",
  greenStar: "#38f08c",
  violetStar: "#c062ff",
  darkStar: "#8c96c6",
  magnetar: "#5ca6ff",
  prismaticStar: "#7cf2e2",
  wolfRayet: "#3ce8e4",
  flareStar: "#e07828",
  protostar: "#ff7ad0",
  variable: "#ffcf7a"
});

// Группы готовых цветовых шаблонов для UI генератора.
export const STAR_COLOR_PRESET_GROUPS = Object.freeze([
  { key: "classic",     label: "Классические спектры" },
  { key: "exotic",      label: "Экзотика и Варп" },
  { key: "singularity", label: "Дыры и сингулярности" }
]);

// 18 готовых шаблонов цвета звёзд и сингулярностей.
export const STAR_COLOR_PRESETS = Object.freeze({
  solarGold: {
    key: "solarGold", group: "classic", label: "Солнечное золото",
    hex: "#ffd65a",
    colA: [1.00, 0.84, 0.44], colB: [0.88, 0.45, 0.12], atmo: [1.00, 0.78, 0.34]
  },
  amberForge: {
    key: "amberForge", group: "classic", label: "Янтарное горнило",
    hex: "#ff9a3c",
    colA: [1.00, 0.66, 0.28], colB: [0.82, 0.28, 0.08], atmo: [1.00, 0.54, 0.20]
  },
  crimsonEmber: {
    key: "crimsonEmber", group: "classic", label: "Багровый гигант",
    hex: "#ff4636",
    colA: [1.00, 0.42, 0.22], colB: [0.68, 0.10, 0.08], atmo: [0.98, 0.30, 0.18]
  },
  ivoryCrown: {
    key: "ivoryCrown", group: "classic", label: "Слоновая кость",
    hex: "#fff0ba",
    colA: [1.00, 0.94, 0.72], colB: [0.84, 0.68, 0.36], atmo: [1.00, 0.90, 0.62]
  },
  arcticWhite: {
    key: "arcticWhite", group: "classic", label: "Ослепительно-белая",
    hex: "#eef5ff",
    colA: [0.95, 0.97, 1.00], colB: [0.56, 0.68, 0.88], atmo: [0.82, 0.90, 1.00]
  },
  ceruleanGiant: {
    key: "ceruleanGiant", group: "classic", label: "Лазурный гигант",
    hex: "#6cb8ff",
    colA: [0.68, 0.88, 1.00], colB: [0.20, 0.48, 0.96], atmo: [0.46, 0.78, 1.00]
  },
  cobaltPlasma: {
    key: "cobaltPlasma", group: "classic", label: "Кобальтовая плазма",
    hex: "#3d74ff",
    colA: [0.46, 0.68, 1.00], colB: [0.12, 0.24, 0.84], atmo: [0.34, 0.58, 1.00]
  },
  emeraldWarp: {
    key: "emeraldWarp", group: "exotic", label: "Изумрудный огонь",
    hex: "#36f08c",
    colA: [0.34, 1.00, 0.62], colB: [0.06, 0.44, 0.24], atmo: [0.24, 0.96, 0.58]
  },
  turquoiseWind: {
    key: "turquoiseWind", group: "exotic", label: "Бирюза Вольфа-Райе",
    hex: "#38eae4",
    colA: [0.44, 0.98, 1.00], colB: [0.10, 0.44, 0.70], atmo: [0.28, 0.92, 0.96]
  },
  amethystWarp: {
    key: "amethystWarp", group: "exotic", label: "Аметист Имматериума",
    hex: "#c062ff",
    colA: [0.84, 0.46, 1.00], colB: [0.34, 0.08, 0.64], atmo: [0.76, 0.36, 1.00]
  },
  magentaExcess: {
    key: "magentaExcess", group: "exotic", label: "Пурпурный экстаз",
    hex: "#ff52c8",
    colA: [1.00, 0.48, 0.84], colB: [0.58, 0.10, 0.44], atmo: [1.00, 0.36, 0.78]
  },
  toxicBlight: {
    key: "toxicBlight", group: "exotic", label: "Чумная кислота",
    hex: "#a6eb34",
    colA: [0.74, 0.98, 0.32], colB: [0.28, 0.46, 0.06], atmo: [0.66, 0.94, 0.24]
  },
  obsidianEclipse: {
    key: "obsidianEclipse", group: "exotic", label: "Серебро затмения",
    hex: "#94a2dc",
    colA: [0.68, 0.76, 0.98], colB: [0.18, 0.20, 0.38], atmo: [0.76, 0.82, 1.00]
  },
  prismaticSpectrum: {
    key: "prismaticSpectrum", group: "exotic", label: "Призматический спектр",
    hex: "#7cf2e2", prismatic: true,
    colA: [0.62, 0.96, 0.92], colB: [0.86, 0.44, 0.94], atmo: [0.74, 0.94, 1.00]
  },
  gargantuaGold: {
    key: "gargantuaGold", group: "singularity", label: "Релятивистское золото",
    hex: "#f2a444",
    colA: [1.00, 0.74, 0.36], colB: [0.74, 0.30, 0.08], atmo: [1.00, 0.66, 0.28]
  },
  voidViolet: {
    key: "voidViolet", group: "singularity", label: "Бездна пустоты",
    hex: "#a864ff",
    colA: [0.84, 0.56, 1.00], colB: [0.42, 0.16, 0.78], atmo: [0.76, 0.44, 1.00]
  },
  hadexBlood: {
    key: "hadexBlood", group: "singularity", label: "Кровь Гадекса",
    hex: "#ff263e",
    colA: [1.00, 0.22, 0.24], colB: [0.58, 0.04, 0.14], atmo: [1.00, 0.18, 0.34]
  },
  antimatterCyan: {
    key: "antimatterCyan", group: "singularity", label: "Антиматерия Белой дыры",
    hex: "#bceeff",
    colA: [0.96, 0.98, 1.00], colB: [0.46, 0.84, 1.00], atmo: [0.74, 0.94, 1.00]
  }
});

// Якорный оттенок (в градусах HSL) исходных анимированных спрайтов WebP (для точного hue-rotate).
const BASE_SPRITE_HUE = Object.freeze({
  yellowDwarf: 42, orangeDwarf: 26, redDwarf: 10, redGiant: 12, supergiant: 42,
  blueGiant: 212, whiteStar: null, blueWhiteStar: 207, yellowWhiteStar: 48, whiteDwarf: null, neutronStar: 196, pulsar: 196,
  blackHole: 30, whiteHole: null, redHole: 30, greenStar: 42, violetStar: 312,
  darkStar: 30, magnetar: 196, prismaticStar: null, wolfRayet: 212,
  flareStar: 24, protostar: 312, variable: 42
});

function clamp01(v) { return Math.max(0, Math.min(1, Number(v) || 0)); }

/** Нормализует пользовательский hex-цвет звезды к строгому `#rrggbb` (или `""`). */
export function normalizeStarHex(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const m6 = s.match(/^#?([0-9a-f]{6})$/i);
  if (m6) return `#${m6[1].toLowerCase()}`;
  const m3 = s.match(/^#?([0-9a-f]{3})$/i);
  if (m3) {
    const [a, b, c] = m3[1].toLowerCase();
    return `#${a}${a}${b}${b}${c}${c}`;
  }
  return "";
}

/** Нормализует размер звезды / дыры: `0` (Авто по классу) или целое `1..10`. */
export function normalizeStarSize(raw) {
  if (raw === null || raw === undefined || raw === "") return 0;
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.max(STAR_SIZE_MIN, Math.min(STAR_SIZE_MAX, n));
}

export function hexToRgb01(hex) {
  const clean = normalizeStarHex(hex);
  if (!clean) return null;
  const n = parseInt(clean.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function rgb01ToHsl([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h * 360, s, l];
}

export function hslToRgb01([hDeg, s, l]) {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const S = clamp01(s), L = clamp01(l);
  if (S < 1e-4) return [L, L, L];
  const q = L < 0.5 ? L * (1 + S) : L + S - L * S;
  const p = 2 * L - q;
  const hue2rgb = t => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [hue2rgb(h + 1 / 3), hue2rgb(h), hue2rgb(h - 1 / 3)];
}

/** Извлекает данные звезды как из Item (`{ system: {...} }`), так и из плоского объекта `{ starClass, ... }`. */
function extractStarFields(src) {
  if (!src || typeof src !== "object") {
    return { starClass: "yellowDwarf", starColorPreset: "", starCustomColor: "", starSize: 0 };
  }
  const s = (src.system && typeof src.system === "object") ? src.system : src;
  const starClass = (s.starClass && STAR_CLASSES[s.starClass]) ? s.starClass : "yellowDwarf";
  const starColorPreset = (s.starColorPreset && STAR_COLOR_PRESETS[s.starColorPreset]) ? s.starColorPreset : "";
  const starCustomColor = normalizeStarHex(s.starCustomColor || "");
  const starSize = normalizeStarSize(s.starSize);
  return { starClass, starColorPreset, starCustomColor, starSize };
}

/** Возвращает эффективный уровень размера (1..10): явный или канонический по классу. */
export function effectiveStarSizeTier(src) {
  const { starClass, starSize } = extractStarFields(src);
  if (starSize >= STAR_SIZE_MIN && starSize <= STAR_SIZE_MAX) return starSize;
  return DEFAULT_STAR_SIZE_BY_CLASS[starClass] || 5;
}

/** Человекочитаемое название размера (1..10) с учётом того, звезда это или дыра. */
export function starSizeLabel(tierOrSrc, starClassOpt = "") {
  let tier = 5;
  let sc = starClassOpt;
  if (typeof tierOrSrc === "number") {
    tier = Math.max(STAR_SIZE_MIN, Math.min(STAR_SIZE_MAX, Math.round(tierOrSrc) || 5));
  } else {
    const f = extractStarFields(tierOrSrc);
    tier = effectiveStarSizeTier(f);
    sc = sc || f.starClass;
  }
  const info = STAR_SIZE_TIERS[tier] || STAR_SIZE_TIERS[5];
  return SINGULARITY_STARS.has(sc) ? info.holeLabel : info.label;
}

/**
 * Вычисляет полноценную 3D/2D цветовую палитру (`colA`, `colB`, `atmo`, `moodA`, `moodB`)
 * из произвольного `#rrggbb` с сохранением контраста конвекции, короны и аккреционного диска.
 */
export function deriveStarPaletteFromHex(hex, starClass = "yellowDwarf") {
  const clean = normalizeStarHex(hex) || CLASS_DEFAULT_HEX[starClass] || "#ffd65a";
  const rgb = hexToRgb01(clean) || [1.0, 0.84, 0.44];
  const [h, s, l] = rgb01ToHsl(rgb);
  const isHole = SINGULARITY_STARS.has(starClass);
  const isWhiteHole = starClass === "whiteHole";
  const isDarkStar = starClass === "darkStar";

  // colA: яркий основной тон фотосферы / внутреннего диска
  const colA = isWhiteHole
    ? hslToRgb01([h, Math.min(0.65, s * 0.65), Math.max(0.82, l)])
    : isDarkStar
      ? hslToRgb01([h, Math.min(0.85, s * 0.9), Math.max(0.54, Math.min(0.82, l + 0.14))])
      : hslToRgb01([h, Math.min(1, s * 1.02), Math.max(0.46, Math.min(0.86, l < 0.42 ? 0.50 : l + 0.06))]);

  // colB: более глубокий, чуть сдвинутый по спектру тон для пор / внешнего аккреционного диска
  const hueShiftB = (h >= 180 && h <= 300) ? 14 : -14;
  const colB = isWhiteHole
    ? hslToRgb01([h, Math.min(0.95, Math.max(0.42, s * 0.95)), Math.max(0.48, Math.min(0.76, l))])
    : isHole
      ? hslToRgb01([h + hueShiftB, Math.min(1, Math.max(0.40, s)), Math.max(0.18, Math.min(0.42, l * 0.56))])
      : hslToRgb01([h + hueShiftB, Math.min(1, s * 1.05), Math.max(0.18, Math.min(0.46, l * 0.52))]);

  // atmo: насыщенная корона, ореол, джеты и Френель-лимб
  const atmo = hslToRgb01([h, Math.min(1, Math.max(s, isWhiteHole ? 0.45 : 0.62)), Math.max(0.50, Math.min(0.84, l + 0.08))]);

  // moodA / moodB: атмосферная подсветка космического фона 3D-системы
  const moodA = hslToRgb01([h + hueShiftB * 0.7, Math.min(0.82, s * 0.82), 0.14]);
  const moodB = hslToRgb01([h, Math.min(0.88, s * 0.88), 0.42]);

  return { hex: clean, colA, colB, atmo, moodA, moodB };
}

/**
 * Вычисляет чёткий CSS-фильтр для 2D анимированного спрайта звезды/дыры при кастомном цвете.
 * Если кастомный цвет и шаблон не заданы — возвращает `null` (вызывающий использует стандартный `STAR_FILTER[sc]`).
 */
export function resolveCustomStarCssFilter(hex, starClass = "yellowDwarf") {
  const clean = normalizeStarHex(hex);
  if (!clean) return null;
  const rgb = hexToRgb01(clean);
  if (!rgb) return null;
  const [targetH, targetS, targetL] = rgb01ToHsl(rgb);

  if (starClass === "whiteHole") {
    const sat = (1.1 + targetS * 1.15).toFixed(2);
    return `brightness(1.34) saturate(${sat}) drop-shadow(0 0 13px ${clean})`;
  }
  const baseHue = BASE_SPRITE_HUE[starClass];
  if (starClass === "blackHole" || starClass === "redHole" || starClass === "darkStar") {
    // Сохраняем абсолютно чёрное ядро горизонта событий: hue-rotate не трогает чёрные пиксели!
    const delta = Math.round(((targetH - 30) % 360 + 540) % 360 - 180);
    const sat = targetS < 0.12 ? "0.22" : (1.15 + targetS * 0.95).toFixed(2);
    const br = starClass === "darkStar" ? "0.78" : (0.94 + Math.max(0, targetL - 0.5) * 0.35).toFixed(2);
    return `hue-rotate(${delta}deg) saturate(${sat}) brightness(${br}) drop-shadow(0 0 11px ${clean})`;
  }
  if (baseHue === null || baseHue === undefined) {
    // Аchromatic base (star-white.webp): переводим в сепию (~38°) и точно поворачиваем в целевой оттенок
    if (targetS < 0.12) {
      const br = (0.82 + targetL * 0.42).toFixed(2);
      return `grayscale(0.9) brightness(${br}) drop-shadow(0 0 10px ${clean})`;
    }
    const delta = Math.round(((targetH - 38) % 360 + 540) % 360 - 180);
    const sat = (1.65 + targetS * 1.55).toFixed(2);
    const br = (0.92 + Math.max(0, targetL - 0.5) * 0.30).toFixed(2);
    return `sepia(1) saturate(${sat}) hue-rotate(${delta}deg) brightness(${br}) drop-shadow(0 0 10px ${clean})`;
  }
  if (targetS < 0.12) {
    const br = (0.86 + targetL * 0.38).toFixed(2);
    return `grayscale(0.88) brightness(${br}) drop-shadow(0 0 10px ${clean})`;
  }
  const delta = Math.round(((targetH - baseHue) % 360 + 540) % 360 - 180);
  const sat = (1.05 + targetS * 0.85).toFixed(2);
  const br = (0.94 + Math.max(0, targetL - 0.5) * 0.28).toFixed(2);
  return `hue-rotate(${delta}deg) saturate(${sat}) brightness(${br}) drop-shadow(0 0 10px ${clean})`;
}

/**
 * Единая точка разрешения внешности и масштаба звезды или сингулярности.
 * При `starSize === 0`, `starColorPreset === ""` и `starCustomColor === ""` полностью
 * сохраняет прежнее каноническое поведение системы (100% обратная совместимость).
 */
export function resolveStarAppearance(src = {}, opts = {}) {
  const { starClass, starColorPreset, starCustomColor, starSize } = extractStarFields(src);
  const isSingularity = SINGULARITY_STARS.has(starClass);
  const isExotic = EXOTIC_STARS.has(starClass);
  const hasExplicitSize = starSize >= STAR_SIZE_MIN && starSize <= STAR_SIZE_MAX;
  const sizeTier = effectiveStarSizeTier({ starClass, starSize });
  const tierInfo = STAR_SIZE_TIERS[sizeTier] || STAR_SIZE_TIERS[5];

  const presetObj = starColorPreset ? STAR_COLOR_PRESETS[starColorPreset] : null;
  const hasCustomColor = Boolean(starCustomColor || presetObj);
  const isPrismaticPreset = Boolean(presetObj?.prismatic);

  let hex = CLASS_DEFAULT_HEX[starClass] || "#ffd65a";
  let colA = null;
  let colB = null;
  let atmo = null;
  let moodA = null;
  let moodB = null;

  if (starCustomColor) {
    const derived = deriveStarPaletteFromHex(starCustomColor, starClass);
    hex = derived.hex;
    colA = derived.colA;
    colB = derived.colB;
    atmo = derived.atmo;
    moodA = derived.moodA;
    moodB = derived.moodB;
  } else if (presetObj) {
    const derived = deriveStarPaletteFromHex(presetObj.hex, starClass);
    hex = presetObj.hex;
    colA = [...presetObj.colA];
    colB = [...presetObj.colB];
    atmo = [...presetObj.atmo];
    moodA = derived.moodA;
    moodB = derived.moodB;
  }

  // Масштабы для всех рендеров:
  // • 3D-система: базовый радиус 74 при размере 5 (37 при 1, 148 при 10)
  // • 2D-система: базовый диаметр 94px при размере 5 (47px при 1, 188px при 10)
  // • Карта сектора: аккуратный диапазон 0.72×..1.48×, чтобы гиганты читались, но не накрывали соседей
  // • Превью 3D-генератора: 0.62..1.26 (чтобы ползунок 1..10 наглядно менял размер шара/дыры в окне!)
  const radius3D = Math.round(74 * tierInfo.scale);
  const diameter2D = Math.round(94 * tierInfo.scale);
  const chartSize = Math.round(78 * (0.64 + (sizeTier - 1) * 0.105));
  const previewScale = Number((0.60 + (sizeTier - 1) * 0.072).toFixed(3));
  const sectorScale = tierInfo.sectorScale;

  // Запас внутренней орбиты вокруг звезды/дыры (чтобы размер 8–10 не глотал ближайшие планеты!)
  const clearanceR = Math.round(diameter2D * (isSingularity ? 0.86 : 0.74));

  const customCssFilter = (hasCustomColor && !(isPrismaticPreset && starClass === "prismaticStar"))
    ? resolveCustomStarCssFilter(hex, starClass)
    : null;

  return {
    starClass,
    starColorPreset,
    starCustomColor,
    starSize,
    sizeTier,
    hasExplicitSize,
    hasCustomColor,
    isSingularity,
    isExotic,
    isPrismaticMode: (starClass === "prismaticStar" && (!hasCustomColor || isPrismaticPreset)) || (isPrismaticPreset && !isSingularity),
    hex,
    colA,
    colB,
    atmo,
    moodA,
    moodB,
    scale: tierInfo.scale,
    sectorScale,
    radius3D,
    diameter2D,
    chartSize,
    previewScale,
    clearanceR,
    sizeLabel: isSingularity ? tierInfo.holeLabel : tierInfo.label,
    sizeDesc: tierInfo.desc,
    customCssFilter,
    presetLabel: presetObj?.label || "",
    ...(opts.fallbackTint && !hasCustomColor ? { hex: opts.fallbackTint } : {})
  };
}

const CLASSIC_STAR_CLASSES = Object.freeze(
  Object.keys(STAR_CLASSES).filter(k => !SINGULARITY_STARS.has(k) && !EXOTIC_STARS.has(k))
);
const EXOTIC_ONLY_CLASSES = Object.freeze(
  Object.keys(STAR_CLASSES).filter(k => EXOTIC_STARS.has(k) && !SINGULARITY_STARS.has(k))
);
const HOLE_CLASSES = Object.freeze([...SINGULARITY_STARS]);
const ALL_STAR_CLASSES = Object.freeze(Object.keys(STAR_CLASSES));

/**
 * Процедурный генератор одной звезды или сингулярности (Чёрная / Белая / Красная дыра).
 * @param {object} opts { category: "all"|"classic"|"exotic"|"hole", randomizeColor: boolean, randomizeSize: boolean, rng?: () => number }
 */
export function rollRandomStar(opts = {}) {
  const rand = typeof opts.rng === "function" ? opts.rng : Math.random;
  const pickOne = arr => arr[Math.floor(rand() * arr.length) % arr.length];
  const cat = opts.category || "all";
  const pool = cat === "classic" ? CLASSIC_STAR_CLASSES
    : cat === "exotic" ? EXOTIC_ONLY_CLASSES
    : cat === "hole" ? HOLE_CLASSES
    : ALL_STAR_CLASSES;
  const starClass = pickOne(pool) || "yellowDwarf";

  let starSize = 0;
  if (opts.randomizeSize !== false) {
    // 1..10 с акцентом на интересные контрастные размеры вокруг естественного тира класса
    const defTier = DEFAULT_STAR_SIZE_BY_CLASS[starClass] || 5;
    if (opts.wildSize) {
      starSize = STAR_SIZE_MIN + Math.floor(rand() * STAR_SIZE_MAX);
    } else {
      const jitter = Math.floor(rand() * 7) - 3; // -3..+3
      starSize = Math.max(STAR_SIZE_MIN, Math.min(STAR_SIZE_MAX, defTier + jitter));
    }
  }

  let starColorPreset = "";
  let starCustomColor = "";
  if (opts.randomizeColor) {
    const presetPool = Object.values(STAR_COLOR_PRESETS).filter(p => {
      if (cat === "hole" || SINGULARITY_STARS.has(starClass)) return p.group === "singularity" || p.group === "exotic";
      if (cat === "classic") return p.group === "classic";
      return true;
    });
    if (opts.allowCustomHex && rand() < 0.35) {
      const h = Math.floor(rand() * 360);
      const s = 0.65 + rand() * 0.32;
      const l = 0.48 + rand() * 0.24;
      const [r, g, b] = hslToRgb01([h, s, l]);
      const toHex = c => Math.max(0, Math.min(255, Math.round(c * 255))).toString(16).padStart(2, "0");
      starCustomColor = `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    } else if (presetPool.length) {
      starColorPreset = pickOne(presetPool).key;
    }
  }

  return {
    starClass,
    starColorPreset,
    starCustomColor,
    starSize
  };
}
