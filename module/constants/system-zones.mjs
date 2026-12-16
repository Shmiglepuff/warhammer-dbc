// module/constants/system-zones.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Крупные внутренние пространственные зоны звёздных систем:
//  радиационные пояса, туманности, пылевые облака, варп-марево и ионные бури.
//  Единый источник правды для схемы, генератора, 3D WebGL2, 2D SVG и листа RT.
// ─────────────────────────────────────────────────────────────────────────────

export const SYSTEM_ZONE_KINDS = Object.freeze({
  radiationZone: {
    label: "Радиационная зона",
    short: "Радиация",
    icon: "☢",
    faIcon: "fa-radiation",
    defaultShape: "belt",
    defaultPalette: "emerald",
    palettes: {
      emerald: { label: "Черенковская зелень", primary: "#39f09c", secondary: "#0f7a58", rim: "#9effd0" },
      amber:   { label: "Солнечный ожог",      primary: "#ffae38", secondary: "#a84410", rim: "#ffe39a" },
      cobalt:  { label: "Гамма-кобальт",       primary: "#4eb8ff", secondary: "#184c96", rim: "#b6e6ff" },
      crimson: { label: "Багровый распад",     primary: "#ff485c", secondary: "#8c1028", rim: "#ff9ea8" }
    },
    rulesByTier: {
      1: "Слабый радиационный фон: −10 к проверкам авгуров внутри зоны; неэкранированные десантные челноки получают помехи связи.",
      2: "Умеренная радиация: −20 к проверкам обнаружения; каждый час нахождения без экранирования снижает мораль и требует проверки Стойкости (0) для внешних палуб.",
      3: "Экстремальный поток: −30 к авгурам, перегрузка пустотных щитов (−1 к рейтингу щитов); незащищённые суда получают 1к5 повреждений корпуса в час."
    },
    defaultDesc: "Обширная область жёсткого ионизирующего излучения и высокоэнергетических частиц, слепящих корабельные авгуры."
  },
  nebula: {
    label: "Внутренняя туманность",
    short: "Туманность",
    icon: "☁",
    faIcon: "fa-smog",
    defaultShape: "arc",
    defaultPalette: "cyan",
    palettes: {
      cyan:    { label: "Ионизированный циан", primary: "#4ad9e8", secondary: "#1a4d78", rim: "#aaf4ff" },
      crimson: { label: "Алая эмиссия",        primary: "#e6486e", secondary: "#6a1834", rim: "#ff9eb8" },
      emerald: { label: "Изумрудный газ",      primary: "#36d98a", secondary: "#125c42", rim: "#9effcc" },
      violet:  { label: "Аметистовая вуаль",   primary: "#a866ff", secondary: "#401a75", rim: "#dfc2ff" },
      gold:    { label: "Золотая корона",      primary: "#f0be56", secondary: "#7a4a12", rim: "#fff0b2" }
    },
    rulesByTier: {
      1: "Разреженный газ: −10 к обнаружению на дальней дистанции; корабли на тихом ходу получают +10 к скрытности.",
      2: "Плотная туманность: −20 к проверкам обнаружения и стрельбы далее 10 ПЕ; +20 к скрытному сближению.",
      3: "Непроницаемая пелена: авгуры действуют лишь в упор (до 5 ПЕ), −30 к наведению; идеальное укрытие для засад и пиратов."
    },
    defaultDesc: "Протяжённое облако ионизированного газа и светящихся волокон, скрывающее силуэты кораблей от дальних сенсоров."
  },
  dustCloud: {
    label: "Пылевое облако",
    short: "Пыль",
    icon: "≈",
    faIcon: "fa-wind",
    defaultShape: "cloud",
    defaultPalette: "ochre",
    palettes: {
      ochre: { label: "Силикатная охра",   primary: "#d8a868", secondary: "#6b4722", rim: "#f5d7a6" },
      ash:   { label: "Углеродный пепел",  primary: "#96a2b2", secondary: "#3c434f", rim: "#cfd8e3" },
      rust:  { label: "Железистая ржа",    primary: "#c96e46", secondary: "#5e2816", rim: "#f0a986" },
      frost: { label: "Ледяная взвесь",    primary: "#8cd4ec", secondary: "#2a5772", rim: "#d2f3ff" }
    },
    rulesByTier: {
      1: "Лёгкая пылевая завеса: −10 к визуальному и активному сканированию; +10 к маскировке малых судов.",
      2: "Густая взвесь: −20 к проверкам обнаружения и стрельбы лэнсами сквозь облако; при форсаже проверка Пилотирования (0).",
      3: "Абразивная буря микрометеоритов: −30 к авгурам, скорость кораблей снижена на 1 ПЕ, щиты искрят от постоянных столкновений."
    },
    defaultDesc: "Колоссальное скопление космической пыли, ледяной крошки и микрометеоритов, рассеивающее лучи лэнсов и лучи авгуров."
  },
  warpMiasma: {
    label: "Варп-марево",
    short: "Варп-марево",
    icon: "✺",
    faIcon: "fa-hurricane",
    defaultShape: "arc",
    defaultPalette: "blood",
    palettes: {
      blood:     { label: "Багрянец Гадекса",  primary: "#e8344c", secondary: "#5a0b22", rim: "#ff889a" },
      amethyst:  { label: "Имматериум",        primary: "#b448ff", secondary: "#3b1066", rim: "#e4b2ff" },
      pestilent: { label: "Чумная зелень",     primary: "#72d83a", secondary: "#244c12", rim: "#c4ff9a" },
      warpfire:  { label: "Пламя перемен",     primary: "#ff48c4", secondary: "#401888", rim: "#ffaee6" }
    },
    rulesByTier: {
      1: "Тонкая Завеса: +10 к силе психосил и +5 к броскам Психических Феноменов; тревожные сны и шёпот по воксу.",
      2: "Просачивание Имматериума: необходимо активировать поле Геллера; +15 к Психическим Феноменам, проверка Силы Воли (−10) для экипажа.",
      3: "Разрыв реальности: без поля Геллера корабль атакуют сущности варпа; автоматические Психические Феномены и искажение хода времени."
    },
    defaultDesc: "Зыбкая завеса просачивающегося Имматериума: здесь реальность истончается, а хронометры сбиваются с ритма."
  },
  ionStorm: {
    label: "Ионная буря",
    short: "Ионный шторм",
    icon: "⚡",
    faIcon: "fa-bolt",
    defaultShape: "cloud",
    defaultPalette: "electric",
    palettes: {
      electric: { label: "Разрядный кобальт", primary: "#56c8ff", secondary: "#18468c", rim: "#c4f0ff" },
      solar:    { label: "Плазменный ветер",  primary: "#ffc448", secondary: "#8f3c10", rim: "#fff0ae" },
      violet:   { label: "Магнетарная дуга",  primary: "#8a78ff", secondary: "#2a2078", rim: "#d2ccff" }
    },
    rulesByTier: {
      1: "Статические разряды: вокс-связь с помехами, −10 к проверкам Техумения при настройке внешних систем.",
      2: "Штормовой фронт: −20 к проверкам авгуров и вокса; при манёврах проверка Пилотирования (−10), сбои щитов.",
      3: "Сверхмощный плазменный вихрь: вокс-связь невозможна, пустотные щиты требуют проверки Техумения (−20) каждый раунд для удержания."
    },
    defaultDesc: "Область бушующих электромагнитных разрядов и потоков заряженной плазмы, парализующих вокс-каналы и перегружающих щиты."
  }
});

export const SYSTEM_ZONE_SHAPES = Object.freeze({
  cloud: "Облако / Сгусток",
  belt:  "Орбитальный пояс (360°)",
  arc:   "Орбитальный сектор / Дуга"
});

export const SYSTEM_ZONE_INTENSITIES = Object.freeze({
  1: "Слабая",
  2: "Умеренная",
  3: "Экстремальная"
});

export const SYSTEM_ZONE_KIND_INDEX = Object.freeze({
  radiationZone: 0,
  nebula:        1,
  dustCloud:     2,
  warpMiasma:    3,
  ionStorm:      4
});

export const SYSTEM_ZONE_SHAPE_INDEX = Object.freeze({
  cloud: 0,
  belt:  1,
  arc:   2
});

const TWO_PI = Math.PI * 2;
const DEG = Math.PI / 180;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function normDeg(a) {
  let d = Number(a) || 0;
  d = d % 360;
  return d < 0 ? d + 360 : d;
}

function hashId(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || "zone");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/** Преобразует `#rrggbb` / `#rgb` в `[r, g, b]` в диапазоне `0..1`. */
export function hexToRgb01(hex, fallback = [0.4, 0.8, 0.9]) {
  const s = String(hex || "").trim();
  const m6 = /^#([0-9a-f]{6})$/i.exec(s);
  if (m6) {
    const n = parseInt(m6[1], 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  const m3 = /^#([0-9a-f]{3})$/i.exec(s);
  if (m3) {
    const h = m3[1];
    return [parseInt(h[0] + h[0], 16) / 255, parseInt(h[1] + h[1], 16) / 255, parseInt(h[2] + h[2], 16) / 255];
  }
  return fallback;
}

function rgb01ToHex(rgb) {
  const c = (x) => clamp(Math.round((Number(x) || 0) * 255), 0, 255).toString(16).padStart(2, "0");
  return `#${c(rgb[0])}${c(rgb[1])}${c(rgb[2])}`;
}

/** Возвращает цвета зоны (hex + WebGL `[r, g, b]`) с учётом пользовательского цвета `customColor`. */
export function resolveZoneColors(z) {
  const kindCfg = SYSTEM_ZONE_KINDS[z?.kind] || SYSTEM_ZONE_KINDS.nebula;
  const pal = kindCfg.palettes[z?.palette] || kindCfg.palettes[kindCfg.defaultPalette] || Object.values(kindCfg.palettes)[0];
  const custom = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(z?.customColor || "").trim())
    ? String(z.customColor).trim() : "";
  if (custom) {
    const colA = hexToRgb01(custom);
    const colB = [colA[0] * 0.42, colA[1] * 0.42, colA[2] * 0.42];
    const rim  = [Math.min(1, colA[0] * 0.55 + 0.45), Math.min(1, colA[1] * 0.55 + 0.45), Math.min(1, colA[2] * 0.55 + 0.45)];
    return { primaryHex: custom, secondaryHex: rgb01ToHex(colB), rimHex: rgb01ToHex(rim), colA, colB, rim };
  }
  return {
    primaryHex: pal.primary,
    secondaryHex: pal.secondary,
    rimHex: pal.rim,
    colA: hexToRgb01(pal.primary),
    colB: hexToRgb01(pal.secondary),
    rim:  hexToRgb01(pal.rim)
  };
}

/** Создаёт уникальный ID пространственной зоны. */
export function makeSystemZoneId() {
  return `sz_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/** Нормализует сырую запись `systemZones[i]` к надёжной и безопасной структуре. */
export function normalizeSystemZone(raw, idx = 0) {
  const r = raw && typeof raw === "object" ? raw : {};
  const kind = SYSTEM_ZONE_KINDS[r.kind] ? r.kind : "nebula";
  const cfg = SYSTEM_ZONE_KINDS[kind];
  const shape = SYSTEM_ZONE_SHAPES[r.shape] ? r.shape : cfg.defaultShape;
  const palette = cfg.palettes[r.palette] ? r.palette : cfg.defaultPalette;
  const customColor = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(r.customColor || "").trim())
    ? String(r.customColor).trim() : "";
  const id = String(r.id || "").trim() || `sz_${idx}_${hashId(`${kind}:${r.name || idx}`).toString(36)}`;
  const intensity = clamp(Math.round(Number(r.intensity) || 2), 1, 3);
  const density = clamp(Number.isFinite(Number(r.density)) ? Number(r.density) : 0.65, 0.15, 1.0);
  const x = clamp(Number.isFinite(Number(r.x)) ? Number(r.x) : 0, -2200, 2200);
  const z = clamp(Number.isFinite(Number(r.z)) ? Number(r.z) : 0, -2200, 2200);
  const rx = clamp(Number.isFinite(Number(r.rx)) ? Number(r.rx) : 165, 40, 1200);
  const rz = clamp(Number.isFinite(Number(r.rz)) ? Number(r.rz) : 120, 40, 1200);
  const rot = normDeg(r.rot);
  let rIn = clamp(Number.isFinite(Number(r.rIn)) ? Number(r.rIn) : 150, 55, 1600);
  let rOut = clamp(Number.isFinite(Number(r.rOut)) ? Number(r.rOut) : 290, 85, 1900);
  if (rOut < rIn + 30) rOut = Math.min(1900, rIn + 40);
  const aStart = normDeg(Number.isFinite(Number(r.aStart)) ? Number(r.aStart) : 20);
  const rawSpan = Number.isFinite(Number(r.aEnd))
    ? normDeg(Number(r.aEnd) - aStart)
    : 110;
  const span = rawSpan < 15 ? 60 : rawSpan > 350 ? 350 : rawSpan;
  const aEnd = normDeg(aStart + span);
  const seed = Number.isFinite(Number(r.seed)) && Number(r.seed) > 0
    ? Math.round(Number(r.seed))
    : ((hashId(id) % 9973) + 17);
  const name = String(r.name || "").trim() || `${cfg.label} ${idx + 1}`;
  const description = String(r.description ?? "").trim();
  const rules = String(r.rules ?? "").trim();
  const gmNotes = String(r.gmNotes ?? "").trim();
  return {
    id,
    name,
    kind,
    shape,
    palette,
    customColor,
    x: Math.round(x),
    z: Math.round(z),
    rx: Math.round(rx),
    rz: Math.round(rz),
    rot: Math.round(rot),
    rIn: Math.round(rIn),
    rOut: Math.round(rOut),
    aStart: Math.round(aStart),
    aEnd: Math.round(aEnd),
    density: Math.round(density * 100) / 100,
    intensity,
    yOff: clamp(Number.isFinite(Number(r.yOff)) ? Number(r.yOff) : (-3.5 - (idx % 4) * 1.1), -24, 12),
    seed,
    hidden: Boolean(r.hidden),
    scouted: r.scouted === undefined ? true : Boolean(r.scouted),
    description: description || cfg.defaultDesc,
    rules: rules || cfg.rulesByTier[intensity] || cfg.rulesByTier[2],
    gmNotes
  };
}

/** Нормализует массив зон системы. */
export function normalizeSystemZones(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const nz = normalizeSystemZone(list[i], i);
    if (seen.has(nz.id)) nz.id = `${nz.id}_${i}`;
    seen.add(nz.id);
    out.push(nz);
  }
  return out;
}

/** Возвращает видимые для текущего пользователя зоны системы. */
export function visibleSystemZones(actorOrList, isGM = true) {
  const raw = Array.isArray(actorOrList) ? actorOrList : (actorOrList?.system?.systemZones || []);
  const norm = normalizeSystemZones(raw);
  return isGM ? norm : norm.filter(z => !z.hidden);
}

/** Якорная точка (x, z) в координатах эклиптики системы для подписи и тактического маркера. */
export function systemZoneAnchor(z) {
  if (!z) return { x: 0, z: 0 };
  if (z.shape === "cloud") return { x: z.x, z: z.z };
  const midR = (z.rIn + z.rOut) * 0.5;
  if (z.shape === "belt") {
    const a = ((z.rot || ((hashId(z.id) % 360))) * DEG);
    return { x: Math.cos(a) * midR, z: Math.sin(a) * midR };
  }
  const span = normDeg(z.aEnd - z.aStart) || 90;
  const midA = (z.aStart + span * 0.5) * DEG;
  return { x: Math.cos(midA) * midR, z: Math.sin(midA) * midR };
}

/** Проверка попадания точки (wx, wz) эклиптики внутрь зоны. */
export function pointInSystemZone(z, wx, wz) {
  if (!z || !Number.isFinite(wx) || !Number.isFinite(wz)) return false;
  if (z.shape === "cloud") {
    const dx = wx - z.x;
    const dz = wz - z.z;
    const rad = -(z.rot || 0) * DEG;
    const c = Math.cos(rad), s = Math.sin(rad);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const nx = lx / Math.max(20, z.rx);
    const nz = lz / Math.max(20, z.rz);
    return (nx * nx + nz * nz) <= 1.05;
  }
  const r = Math.hypot(wx, wz);
  if (r < z.rIn || r > z.rOut) return false;
  if (z.shape === "belt") return true;
  // arc: проверяем попадание угла в [aStart, aEnd] с учётом перехода через 360°
  const ang = normDeg(Math.atan2(wz, wx) / DEG);
  const span = normDeg(z.aEnd - z.aStart) || 90;
  const rel = normDeg(ang - z.aStart);
  return rel <= span;
}

/**
 * Генерирует SVG-путь `<path d="...">` для 2D-вида системы и карты Rogue Trader.
 * Поддерживает анизотропное масштабирование `(scaleX, scaleY)` для эллиптического листа системы.
 */
export function systemZoneSvgPath(z, cx, cy, scaleX = 1, scaleY = scaleX) {
  if (!z) return "";
  const fmt = (n) => Number(n).toFixed(1);
  if (z.shape === "cloud") {
    // Строим плавный 12-точечный органически-деформированный замкнутый контур (через квадратичные кривые)
    const nPts = 14;
    const rotRad = (z.rot || 0) * DEG;
    const cr = Math.cos(rotRad), sr = Math.sin(rotRad);
    const h = hashId(z.id || z.name);
    const pts = [];
    for (let i = 0; i < nPts; i++) {
      const a = (i / nPts) * TWO_PI;
      const wob = 1.0
        + 0.14 * Math.sin(a * 3 + (h % 31) * 0.37)
        + 0.08 * Math.cos(a * 5 - (h % 19) * 0.51);
      const lx = Math.cos(a) * z.rx * wob;
      const lz = Math.sin(a) * z.rz * wob;
      const wx = z.x + lx * cr - lz * sr;
      const wz = z.z + lx * sr + lz * cr;
      pts.push([cx + wx * scaleX, cy + wz * scaleY]);
    }
    const mid = (p, q) => [(p[0] + q[0]) * 0.5, (p[1] + q[1]) * 0.5];
    const m0 = mid(pts[nPts - 1], pts[0]);
    let d = `M ${fmt(m0[0])} ${fmt(m0[1])}`;
    for (let i = 0; i < nPts; i++) {
      const nxt = pts[(i + 1) % nPts];
      const m = mid(pts[i], nxt);
      d += ` Q ${fmt(pts[i][0])} ${fmt(pts[i][1])} ${fmt(m[0])} ${fmt(m[1])}`;
    }
    return d + " Z";
  }
  if (z.shape === "belt") {
    // Два концентрических эллипса (outer CW, inner CCW) → с fill-rule="evenodd" получается чистое кольцо!
    const ox = z.rOut * scaleX, oy = z.rOut * scaleY;
    const ix = z.rIn * scaleX,  iy = z.rIn * scaleY;
    return [
      `M ${fmt(cx - ox)} ${fmt(cy)}`,
      `A ${fmt(ox)} ${fmt(oy)} 0 1 0 ${fmt(cx + ox)} ${fmt(cy)}`,
      `A ${fmt(ox)} ${fmt(oy)} 0 1 0 ${fmt(cx - ox)} ${fmt(cy)} Z`,
      `M ${fmt(cx - ix)} ${fmt(cy)}`,
      `A ${fmt(ix)} ${fmt(iy)} 0 1 1 ${fmt(cx + ix)} ${fmt(cy)}`,
      `A ${fmt(ix)} ${fmt(iy)} 0 1 1 ${fmt(cx - ix)} ${fmt(cy)} Z`
    ].join(" ");
  }
  // arc: кольцевой сектор от aStart до aEnd
  const span = normDeg(z.aEnd - z.aStart) || 90;
  const a0 = z.aStart * DEG;
  const a1 = (z.aStart + span) * DEG;
  const largeArc = span > 180 ? 1 : 0;
  const ox = z.rOut * scaleX, oy = z.rOut * scaleY;
  const ix = z.rIn * scaleX,  iy = z.rIn * scaleY;
  const x0o = cx + Math.cos(a0) * ox, y0o = cy + Math.sin(a0) * oy;
  const x1o = cx + Math.cos(a1) * ox, y1o = cy + Math.sin(a1) * oy;
  const x1i = cx + Math.cos(a1) * ix, y1i = cy + Math.sin(a1) * iy;
  const x0i = cx + Math.cos(a0) * ix, y0i = cy + Math.sin(a0) * iy;
  return [
    `M ${fmt(x0o)} ${fmt(y0o)}`,
    `A ${fmt(ox)} ${fmt(oy)} 0 ${largeArc} 1 ${fmt(x1o)} ${fmt(y1o)}`,
    `L ${fmt(x1i)} ${fmt(y1i)}`,
    `A ${fmt(ix)} ${fmt(iy)} 0 ${largeArc} 0 ${fmt(x0i)} ${fmt(y0i)} Z`
  ].join(" ");
}

// ── Тематический генератор внутренних зон ────────────────────────────────────
const ZONE_NAMES = {
  radiationZone: [
    "Пояс Черенкова", "Радиационная Корона", "Кольцо Гамма-Ожога",
    "Внутренняя Зона Распада", "Пелена Изотопов", "Смертельный Венец"
  ],
  nebula: [
    "Шлейф Ионизации", "Внутренняя Туманность", "Вуаль Звёздного Ветра",
    "Газовый Рукав", "Туманный Серп", "Эмиссионная Пелена"
  ],
  dustCloud: [
    "Пылевой Покров", "Шлейф Обломков", "Силикатная Мгла",
    "Холодная Взвесь", "Пепельное Облако", "Облако Праха"
  ],
  warpMiasma: [
    "Багряное Марево", "Кровоточащая Завеса", "Прилив Имматериума",
    "Шрам Реальности", "Пелена Гадекса", "Варп-Дымка"
  ],
  ionStorm: [
    "Плазменный Фронт", "Ионный Вихрь", "Магнитная Буря",
    "Корональный Шторм", "Эфирная Гроза", "Дуга Разрядов"
  ]
};

/**
 * Генерирует тематические внутренние зоны звёздной системы.
 * @param {object} o { starClass, density, features, mode, rng, zoneR }
 */
export function generateSystemZones(o = {}) {
  const mode = o.mode ?? "auto";
  if (mode === "none") return [];

  const rnd = typeof o.rng === "function" ? o.rng : Math.random;
  const pick = (arr) => arr[Math.floor(rnd() * arr.length) % arr.length];
  const rRange = (a, b) => a + rnd() * (b - a);
  const starClass = String(o.starClass || "yellowDwarf");
  const density = String(o.density || "normal");
  const feats = o.features instanceof Set ? o.features : new Set(o.features || []);
  const zR = o.zoneR || {
    innerCauldron:    [136, 255],
    primaryBiosphere: [255, 420],
    outerReaches:     [420, 585]
  };
  const usedNames = new Set();
  const pickName = (kind) => {
    const pool = ZONE_NAMES[kind] || ZONE_NAMES.nebula;
    const avail = pool.filter(n => !usedNames.has(n));
    const chosen = avail.length ? pick(avail) : `${SYSTEM_ZONE_KINDS[kind].label} ${usedNames.size + 1}`;
    usedNames.add(chosen);
    return chosen;
  };

  const zones = [];
  const pushZone = (spec) => {
    const idx = zones.length;
    zones.push(normalizeSystemZone({
      id: makeSystemZoneId(),
      name: spec.name || pickName(spec.kind),
      ...spec
    }, idx));
  };

  // 1. Фирменные тематические зоны для экзотических звёзд и сингулярностей
  if (starClass === "redHole") {
    const a0 = Math.round(rRange(0, 360));
    pushZone({
      kind: "warpMiasma", shape: "arc", palette: "blood", intensity: 3, density: 0.82,
      rIn: Math.round(zR.innerCauldron[0] - 8), rOut: Math.round(zR.primaryBiosphere[1] + 20),
      aStart: a0, aEnd: normDeg(a0 + Math.round(rRange(150, 235))),
      name: "Багряное Марево Разлома",
      description: "Кроваво-алое облако просачивающегося Имматериума, питаемое Красной Дырой. В его толще мелькают призрачные силуэты судов из иных эпох."
    });
    pushZone({
      kind: "dustCloud", shape: "cloud", palette: "rust", intensity: 2, density: 0.70,
      x: Math.round(Math.cos((a0 + 185) * DEG) * rRange(260, 410)),
      z: Math.round(Math.sin((a0 + 185) * DEG) * rRange(260, 410)),
      rx: Math.round(rRange(150, 220)), rz: Math.round(rRange(105, 160)), rot: Math.round(rRange(0, 180)),
      name: "Шлейф Выброшенных Обломков",
      description: "Огромное облако металлической пыли, обломков брони и замороженной атмосферы — след бесчисленных кораблей, выплюнутых аномалией."
    });
  } else if (starClass === "whiteHole") {
    pushZone({
      kind: "radiationZone", shape: "belt", palette: "amber", intensity: 3, density: 0.78,
      rIn: Math.round(zR.innerCauldron[0] - 6), rOut: Math.round(zR.innerCauldron[1] + 35),
      name: "Пояс Релятивистского Выброса",
      description: "Ослепительное кольцо жёсткого излучения и потоков частиц, непрерывным валом расходящееся от горизонта Белой Дыры."
    });
    const a0 = Math.round(rRange(0, 360));
    pushZone({
      kind: "ionStorm", shape: "arc", palette: "electric", intensity: 2, density: 0.66,
      rIn: Math.round(zR.primaryBiosphere[0]), rOut: Math.round(zR.outerReaches[0] + 55),
      aStart: a0, aEnd: normDeg(a0 + Math.round(rRange(95, 165))),
      name: "Фронт Исходящей Плазмы"
    });
  } else if (starClass === "greenStar") {
    const a0 = Math.round(rRange(0, 360));
    pushZone({
      kind: "nebula", shape: "arc", palette: "emerald", intensity: 2, density: 0.72,
      rIn: Math.round(zR.primaryBiosphere[0] - 25), rOut: Math.round(zR.outerReaches[0] + 65),
      aStart: a0, aEnd: normDeg(a0 + Math.round(rRange(115, 195))),
      name: "Изумрудная Эмиссионная Туманность",
      description: "Протяжённое облако ионизированного кислорода и экзотических частиц, вспыхивающее нефритовым свечением в лучах зелёной звезды."
    });
    if (mode !== "few") {
      pushZone({
        kind: "radiationZone", shape: "belt", palette: "emerald", intensity: 2, density: 0.56,
        rIn: Math.round(zR.innerCauldron[0]), rOut: Math.round(zR.innerCauldron[1] + 10)
      });
    }
  } else if (starClass === "violetStar") {
    const a0 = Math.round(rRange(0, 360));
    pushZone({
      kind: "warpMiasma", shape: "arc", palette: "amethyst", intensity: 2, density: 0.72,
      rIn: Math.round(zR.innerCauldron[1] - 20), rOut: Math.round(zR.outerReaches[0] + 50),
      aStart: a0, aEnd: normDeg(a0 + Math.round(rRange(110, 185))),
      name: "Аметистовая Вуаль Имматериума"
    });
  } else if (starClass === "darkStar" || starClass === "blackHole") {
    pushZone({
      kind: "radiationZone", shape: "belt", palette: starClass === "darkStar" ? "cobalt" : "crimson",
      intensity: 2, density: 0.62,
      rIn: Math.round(zR.innerCauldron[0]), rOut: Math.round(zR.innerCauldron[1] + 15)
    });
  } else if (starClass === "magnetar" || starClass === "pulsar") {
    pushZone({
      kind: "ionStorm", shape: "belt", palette: "violet", intensity: 3, density: 0.72,
      rIn: Math.round(zR.innerCauldron[0]), rOut: Math.round(zR.primaryBiosphere[0] + 45),
      name: "Магнитосферный Штормовой Пояс"
    });
  } else if (starClass === "wolfRayet") {
    const a0 = Math.round(rRange(0, 360));
    pushZone({
      kind: "nebula", shape: "belt", palette: "cyan", intensity: 2, density: 0.68,
      rIn: Math.round(zR.primaryBiosphere[0] - 10), rOut: Math.round(zR.outerReaches[0] + 30),
      name: "Оболочка Звёздного Ветра",
      description: "Гигантская сброшенная оболочка перегретого газа, пронизанная быстрыми потоками звёздного ветра."
    });
    if (mode !== "few") {
      pushZone({
        kind: "radiationZone", shape: "arc", palette: "cobalt", intensity: 2, density: 0.60,
        rIn: Math.round(zR.innerCauldron[0]), rOut: Math.round(zR.innerCauldron[1] + 25),
        aStart: a0, aEnd: normDeg(a0 + 140)
      });
    }
  } else if (starClass === "prismaticStar") {
    const a0 = Math.round(rRange(0, 360));
    pushZone({
      kind: "nebula", shape: "arc", palette: "gold", intensity: 2, density: 0.68,
      rIn: Math.round(zR.primaryBiosphere[0]), rOut: Math.round(zR.outerReaches[1] - 20),
      aStart: a0, aEnd: normDeg(a0 + 150),
      name: "Призматическая Туманность"
    });
  } else if (starClass === "protostar") {
    pushZone({
      kind: "dustCloud", shape: "belt", palette: "ochre", intensity: 2, density: 0.72,
      rIn: Math.round(zR.innerCauldron[1] - 10), rOut: Math.round(zR.outerReaches[0] + 40),
      name: "Протопланетный Пылевой Диск"
    });
  }

  // 2. Определяем целевое число зон по режиму / плотности
  let target = zones.length;
  if (mode === "few") {
    target = Math.max(1, Math.min(2, zones.length || 1));
  } else if (mode === "many") {
    target = Math.max(zones.length, density === "rich" ? 4 : 3);
  } else {
    // auto: для обычных звёзд 65% шанс 1–2 зон (если rich — до 3); для экзотических уже есть 1–2
    if (zones.length === 0) {
      const prob = density === "sparse" ? 0.45 : density === "rich" ? 0.85 : 0.65;
      if (rnd() < prob || feats.has("warpTurbulence") || feats.has("stellarAnomaly")) {
        target = density === "rich" ? (rnd() < 0.55 ? 2 : 3) : (rnd() < 0.6 ? 1 : 2);
      }
    } else if (density === "rich" && rnd() < 0.5) {
      target = zones.length + 1;
    }
  }

  // 3. Добиваем недостающими естественными зонами (туманность / пыль / радиация / варп-марево / ионная буря)
  const extraKinds = ["dustCloud", "nebula", "radiationZone", "ionStorm"];
  if (feats.has("warpTurbulence") || feats.has("illOmened")) extraKinds.push("warpMiasma", "warpMiasma");
  while (zones.length < target) {
    const kind = pick(extraKinds);
    const cfg = SYSTEM_ZONE_KINDS[kind];
    const palKeys = Object.keys(cfg.palettes);
    const palette = pick(palKeys);
    const shape = kind === "radiationZone"
      ? (rnd() < 0.55 ? "belt" : "arc")
      : (rnd() < 0.55 ? "cloud" : "arc");
    const intensity = pick([1, 2, 2, 3]);
    if (shape === "cloud") {
      const dist = rRange(zR.innerCauldron[1] - 10, zR.outerReaches[1] - 35);
      const ang = rRange(0, TWO_PI);
      pushZone({
        kind, shape, palette, intensity,
        density: Math.round(rRange(0.45, 0.78) * 100) / 100,
        x: Math.round(Math.cos(ang) * dist),
        z: Math.round(Math.sin(ang) * dist),
        rx: Math.round(rRange(125, 225)),
        rz: Math.round(rRange(90, 165)),
        rot: Math.round(rRange(0, 180))
      });
    } else if (shape === "belt") {
      const inner = rnd() < 0.6;
      const rIn = Math.round(inner ? zR.innerCauldron[0] + 6 : zR.primaryBiosphere[1] - 20);
      const rOut = Math.round(rIn + rRange(75, 130));
      pushZone({
        kind, shape, palette, intensity,
        density: Math.round(rRange(0.42, 0.72) * 100) / 100,
        rIn, rOut
      });
    } else {
      const band = pick(["innerCauldron", "primaryBiosphere", "outerReaches"]);
      const [b0, b1] = zR[band];
      const a0 = Math.round(rRange(0, 360));
      const span = Math.round(rRange(75, 165));
      pushZone({
        kind, shape, palette, intensity,
        density: Math.round(rRange(0.48, 0.78) * 100) / 100,
        rIn: Math.round(b0), rOut: Math.round(b1 + rRange(15, 55)),
        aStart: a0, aEnd: normDeg(a0 + span)
      });
    }
  }

  return zones;
}
