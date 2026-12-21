// module/constants/star-system-extended.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Расширения звёздных систем (Layer 1 — без зависимостей от apps/sheets):
//   • Тесные взаимодействующие двойные звёзды (аккреционный поток / шторм)
//   • Варп-разломы внутри систем (3 уровня угрозы)
//   • Планетоиды и Расколотые миры
//   • Композитное Поле битвы / Кладбище флотов с фракционными 3D-остовами (.glb)
// ─────────────────────────────────────────────────────────────────────────────

const routePath = p => globalThis.foundry?.utils?.getRoute?.(p) ?? `/${String(p || "").replace(/^\/+/, "")}`;

function _makeRng(seed) {
  let s = (Number(seed) >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Режимы взаимодействия тесной двойной звезды (starGroup: 0 с ≥ 2 светилами). */
export const BINARY_INTERACTION_MODES = Object.freeze({
  none:            "Независимые орбиты",
  accretionStream: "Аккреционный поток (перетекание плазмы)",
  contactStorm:    "Звёздный шторм (слияние в центре)"
});

export const BINARY_INTERACTION_PROFILES = Object.freeze({
  accretionStream: Object.freeze({
    tag: "Полуразделённая двойная · Перетекание Роша",
    summary: "Ослепительный поток раскалённой плазмы срывается с оболочки более крупной звезды и закручивается в спиральный аккреционный вихрь вокруг её компактного соседа.",
    rules: "Во Внутреннем Котле бушуют корональные выбросы: −20 к проверкам авгуров, +10 к тепловой заметности; при полёте ближе 8 ПЕ к центру проверка Техумения (−10) для удержания щитов."
  }),
  contactStorm: Object.freeze({
    tag: "Контактная двойная · Центральный шторм плазмы",
    summary: "Два светила вращаются вплотную, смешивая свои хромосферы в единый неистовый вихрь раскалённой плазмы в центре системы.",
    rules: "Экстремальный солнечный шторм во Внутреннем Котле: −30 к авгурам, пустотные щиты вблизи центра теряют 1 единицу рейтинга; возможна добыча редчайших плазменных изотопов."
  })
});

/** Уровни силы внутрисистемного Варп-разлома (bodyType: "warpRift"). */
export const WARP_RIFT_TIERS = Object.freeze({
  1: Object.freeze({
    tier: 1,
    label: "Локальная брешь",
    scale: 0.85,
    summary: "Нестабильный шрам в ткани реальности, сочащийся бледным сиянием Имматериума.",
    rules: "Вблизи разлома +10 к броскам Психических Феноменов и −10 к авгурам; при подходе ближе 5 ПЕ рекомендуется активация поля Геллера."
  }),
  2: Object.freeze({
    tier: 2,
    label: "Штормовой разлом",
    scale: 1.25,
    summary: "Рваная кровоточащая прореха Варпа с разрядами эфирных молний и искажением гравитации.",
    rules: "Вся система под влиянием тонкой Завесы (+15 к Психическим Феноменам, сбой хронометров); без поля Геллера в пределах зоны разлома экипаж проходит проверку Силы Воли (−10) каждый час."
  }),
  3: Object.freeze({
    tier: 3,
    label: "Малый Цикатрикс",
    scale: 1.72,
    summary: "Колоссальный разрыв пространства, выбрасывающий обломки древних флотов и шёпот Древних Богов.",
    rules: "Экстремальная Варп-турбулентность (+25 к Психическим Феноменам, −20 к Навигации в Варпе); разлом способен заменять звезду в центре бесзвёздной системы."
  })
});

/** Палитры Имматериума для нарисованных и локальных внутрисистемных Варп-разломов. */
export const WARP_RIFT_PALETTES = Object.freeze({
  cicatrix: Object.freeze({
    key: "cicatrix",
    label: "Цикатрикс (Багрово-пурпурный)",
    hex: "#e8388a",
    abyssRgb: [0.04, 0.01, 0.09],
    edgeRgb:  [0.92, 0.16, 0.50],
    coreRgb:  [1.00, 0.72, 0.90],
    boltRgb:  [1.00, 0.86, 0.96]
  }),
  tzeentch: Object.freeze({
    key: "tzeentch",
    label: "Пламя перемен (Аметист и лазурь)",
    hex: "#8854ff",
    abyssRgb: [0.02, 0.03, 0.12],
    edgeRgb:  [0.44, 0.24, 0.96],
    coreRgb:  [0.54, 0.92, 1.00],
    boltRgb:  [0.80, 0.96, 1.00]
  }),
  khorne: Object.freeze({
    key: "khorne",
    label: "Медный раскол (Кроваво-алый)",
    hex: "#e62834",
    abyssRgb: [0.07, 0.01, 0.02],
    edgeRgb:  [0.92, 0.12, 0.16],
    coreRgb:  [1.00, 0.56, 0.28],
    boltRgb:  [1.00, 0.86, 0.64]
  }),
  nurgle: Object.freeze({
    key: "nurgle",
    label: "Чумной гнойник (Ядовито-изумрудный)",
    hex: "#58d464",
    abyssRgb: [0.02, 0.06, 0.03],
    edgeRgb:  [0.24, 0.76, 0.30],
    coreRgb:  [0.78, 0.98, 0.42],
    boltRgb:  [0.88, 1.00, 0.72]
  }),
  void: Object.freeze({
    key: "void",
    label: "Зев Пустоты (Холодный индиго)",
    hex: "#6e7cff",
    abyssRgb: [0.01, 0.01, 0.05],
    edgeRgb:  [0.28, 0.36, 0.84],
    coreRgb:  [0.74, 0.84, 1.00],
    boltRgb:  [0.92, 0.96, 1.00]
  })
});

export function resolveRiftPalette(key = "cicatrix") {
  return WARP_RIFT_PALETTES[key] || WARP_RIFT_PALETTES.cicatrix;
}

/** Очищает и нормализует массив мировых XZ-координат нарисованного внутрисистемного разлома. */
export function normalizeRiftPath(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (let i = 0; i < raw.length && out.length < 24; i++) {
    const pt = raw[i];
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const x = Number(pt[0]);
    const z = Number(pt[1]);
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    out.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10]);
  }
  return out;
}

/** Вычисляет общую длину, центр тяжести и размах пути разлома. */
export function measureRiftPath(pathPts) {
  const pts = normalizeRiftPath(pathPts);
  if (!pts.length) return { length: 0, centroid: [0, 0], radius: 0, count: 0 };
  let totalLen = 0;
  let sx = pts[0][0], sz = pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    totalLen += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    sx += pts[i][0];
    sz += pts[i][1];
  }
  const cx = Math.round((sx / pts.length) * 10) / 10;
  const cz = Math.round((sz / pts.length) * 10) / 10;
  let maxR = 0;
  for (let i = 0; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - cx, pts[i][1] - cz);
    if (d > maxR) maxR = d;
  }
  return { length: totalLen, centroid: [cx, cz], radius: maxR, count: pts.length };
}

/**
 * Пересэмплирует сырой штрих кисти в 4..maxPts гладких опорных точек с равномерным шагом по дуге.
 * Возвращает `{ path, length, centroid, radius, suggestedTier }`.
 */
export function resampleRiftPath(rawPts, maxPts = 14) {
  const src = normalizeRiftPath(rawPts);
  if (src.length < 2) {
    return { path: src, length: 0, centroid: src[0] || [0, 0], radius: 0, suggestedTier: 1 };
  }
  // Убираем микро-дубликаты
  const clean = [src[0]];
  for (let i = 1; i < src.length; i++) {
    const prev = clean[clean.length - 1];
    if (Math.hypot(src[i][0] - prev[0], src[i][1] - prev[1]) >= 4.0) clean.push(src[i]);
  }
  if (clean.length < 2) {
    return { path: src.slice(0, 2), length: 0, centroid: src[0], radius: 0, suggestedTier: 1 };
  }
  const cum = [0];
  for (let i = 1; i < clean.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(clean[i][0] - clean[i - 1][0], clean[i][1] - clean[i - 1][1]));
  }
  const totalLen = cum[cum.length - 1];
  if (totalLen < 12) {
    return { path: [clean[0], clean[clean.length - 1]], length: totalLen, centroid: clean[0], radius: totalLen * 0.5, suggestedTier: 1 };
  }
  const targetN = Math.max(4, Math.min(maxPts, Math.round(totalLen / 38) + 2));
  const out = [];
  let seg = 0;
  for (let k = 0; k < targetN; k++) {
    const dTarget = (k / (targetN - 1)) * totalLen;
    while (seg < cum.length - 2 && cum[seg + 1] < dTarget) seg++;
    const segLen = Math.max(1e-5, cum[seg + 1] - cum[seg]);
    const t = Math.max(0, Math.min(1, (dTarget - cum[seg]) / segLen));
    const x = clean[seg][0] + (clean[seg + 1][0] - clean[seg][0]) * t;
    const z = clean[seg][1] + (clean[seg + 1][1] - clean[seg][1]) * t;
    out.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10]);
  }
  const m = measureRiftPath(out);
  const suggestedTier = totalLen >= 420 ? 3 : totalLen >= 180 ? 2 : 1;
  return { path: out, length: totalLen, centroid: m.centroid, radius: m.radius, suggestedTier };
}

/**
 * Сэмплирует гладкий Catmull-Rom сплайн по контрольным точкам разлома.
 * Возвращает массив `{ x, z, tx, tz, nx, nz, u, arc }` для 3D-геометрии, частиц, hit-test и 2D SVG.
 */
export function sampleRiftSpline(rawPts, steps = 56) {
  const pts = normalizeRiftPath(rawPts);
  const n = pts.length;
  if (n < 2) return [];
  const count = Math.max(6, Math.min(128, Math.round(Number(steps) || 56)));
  const getPt = idx => pts[Math.max(0, Math.min(n - 1, idx))];
  const raw = [];
  for (let i = 0; i <= count; i++) {
    const f = (i / count) * (n - 1);
    const sIdx = Math.min(n - 2, Math.floor(f));
    const t = f - sIdx;
    const t2 = t * t, t3 = t2 * t;
    const p0 = getPt(sIdx - 1), p1 = getPt(sIdx), p2 = getPt(sIdx + 1), p3 = getPt(sIdx + 2);
    const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
    const z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
    raw.push({ x, z, arc: 0 });
  }
  let totalArc = 0;
  for (let i = 1; i < raw.length; i++) {
    totalArc += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z);
    raw[i].arc = totalArc;
  }
  const invArc = totalArc > 1e-4 ? 1 / totalArc : 1;
  return raw.map((pt, i) => {
    const prev = raw[Math.max(0, i - 1)];
    const next = raw[Math.min(raw.length - 1, i + 1)];
    let tx = next.x - prev.x, tz = next.z - prev.z;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl; tz /= tl;
    return { x: pt.x, z: pt.z, tx, tz, nx: -tz, nz: tx, u: pt.arc * invArc, arc: pt.arc, totalArc };
  });
}

/** Фракции 3D-остовов для Поля битвы / Кладбища флотов. */
export const WRECK_FACTIONS = Object.freeze({
  imperial: Object.freeze({
    key: "imperial",
    label: "Империум",
    short: "Имп.",
    color: "#d4ae60",
    glbRel: "systems/warhammer-dbc/assets/sector/models/wrecks/wreck-imperial.glb"
  }),
  chaos: Object.freeze({
    key: "chaos",
    label: "Хаос",
    short: "Хаос",
    color: "#e84a68",
    glbRel: "systems/warhammer-dbc/assets/sector/models/wrecks/wreck-chaos.glb"
  }),
  aeldari: Object.freeze({
    key: "aeldari",
    label: "Аэльдари",
    short: "Эльдар",
    color: "#4be4d8",
    glbRel: "systems/warhammer-dbc/assets/sector/models/wrecks/wreck-aeldari.glb"
  }),
  drukhari: Object.freeze({
    key: "drukhari",
    label: "Друкхари",
    short: "Друкх.",
    color: "#b46cff",
    glbRel: "systems/warhammer-dbc/assets/sector/models/wrecks/wreck-drukhari.glb"
  }),
  ork: Object.freeze({
    key: "ork",
    label: "Орки",
    short: "Орки",
    color: "#e67c3a",
    glbRel: "systems/warhammer-dbc/assets/sector/models/wrecks/wreck-ork.glb"
  }),
  necron: Object.freeze({
    key: "necron",
    label: "Некроны",
    short: "Некр.",
    color: "#36f088",
    glbRel: "systems/warhammer-dbc/assets/sector/models/wrecks/wreck-necron.glb"
  }),
  tyranid: Object.freeze({
    key: "tyranid",
    label: "Тираниды",
    short: "Тиран.",
    color: "#c8d854",
    glbRel: "systems/warhammer-dbc/assets/sector/models/wrecks/wreck-tyranid.glb"
  }),
  hulk: Object.freeze({
    key: "hulk",
    label: "Скитальцы / Форты",
    short: "Скит.",
    color: "#9aa8b8",
    glbRel: "systems/warhammer-dbc/assets/sector/models/derelict-hulk.glb"
  })
});

export const WRECK_FACTION_ORDER = Object.freeze([
  "imperial", "chaos", "aeldari", "drukhari", "ork", "necron", "tyranid", "hulk"
]);

export const SHATTERED_SHARDS_GLB_REL = "systems/warhammer-dbc/assets/sector/models/shattered-shards.glb";

export function resolveShatteredShardsGlbUrl() {
  return routePath(SHATTERED_SHARDS_GLB_REL);
}

export function resolveWreckGlbUrl(factionKey) {
  const def = WRECK_FACTIONS[factionKey] || WRECK_FACTIONS.imperial;
  return routePath(def.glbRel);
}

/** Геометрия распределения остовов на поле битвы. */
export const GRAVEYARD_SHAPES = Object.freeze({
  cluster: "Плотное скопление",
  arc:     "Орбитальная дуга битвы",
  ring:    "Кольцо обломков"
});

/** Готовые пресеты фракционного состава поля битвы. */
export const GRAVEYARD_PRESETS = Object.freeze({
  imperialVsChaos: Object.freeze({
    label: "Империум vs Хаос (55 / 45)",
    count: 24,
    spread: 76,
    shape: "cluster",
    includeHulks: true,
    mix: { imperial: 55, chaos: 45, aeldari: 0, drukhari: 0, ork: 0, necron: 0, tyranid: 0, hulk: 0 }
  }),
  aeldariAmbush: Object.freeze({
    label: "Засада Аэльдари и Друкхари",
    count: 18,
    spread: 68,
    shape: "arc",
    includeHulks: false,
    mix: { imperial: 40, chaos: 0, aeldari: 35, drukhari: 25, ork: 0, necron: 0, tyranid: 0, hulk: 0 }
  }),
  orkWaaagh: Object.freeze({
    label: "Орочий ВАААГХ! vs Флот",
    count: 30,
    spread: 86,
    shape: "cluster",
    includeHulks: true,
    mix: { imperial: 45, chaos: 0, aeldari: 0, drukhari: 0, ork: 50, necron: 0, tyranid: 0, hulk: 5 }
  }),
  necronHarvest: Object.freeze({
    label: "Некронская бойня",
    count: 20,
    spread: 72,
    shape: "arc",
    includeHulks: false,
    mix: { imperial: 55, chaos: 15, aeldari: 0, drukhari: 0, ork: 0, necron: 30, tyranid: 0, hulk: 0 }
  }),
  tyranidHive: Object.freeze({
    label: "Осколки Флота-Улья",
    count: 26,
    spread: 82,
    shape: "ring",
    includeHulks: false,
    mix: { imperial: 40, chaos: 0, aeldari: 10, drukhari: 0, ork: 0, necron: 0, tyranid: 50, hulk: 0 }
  }),
  ancientMix: Object.freeze({
    label: "Древняя свалка всех эпох",
    count: 32,
    spread: 95,
    shape: "cluster",
    includeHulks: true,
    mix: { imperial: 30, chaos: 20, aeldari: 12, drukhari: 8, ork: 12, necron: 8, tyranid: 4, hulk: 6 }
  })
});

export function defaultGraveyardConfig(seed = 1001) {
  return {
    count: 18,
    spread: 72,
    shape: "cluster",
    seed: Math.max(1, Math.round(Number(seed) || 1001)),
    includeHulks: true,
    mix: { imperial: 60, chaos: 40, aeldari: 0, drukhari: 0, ork: 0, necron: 0, tyranid: 0, hulk: 0 }
  };
}

/**
 * Нормализует настройки Кладбища кораблей и рассчитывает точные проценты по фракциям (сумма = 100%).
 */
export function normalizeGraveyardConfig(raw = null, fallbackSeed = 1001) {
  const src = (raw && typeof raw === "object") ? raw : {};
  const count = Math.max(3, Math.min(80, Math.round(Number(src.count) || 18)));
  const spread = Math.max(24, Math.min(240, Math.round(Number(src.spread) || 72)));
  const shape = GRAVEYARD_SHAPES[src.shape] ? src.shape : "cluster";
  const seed = Math.max(1, Math.round(Number(src.seed) || Number(fallbackSeed) || 1001));
  const includeHulks = src.includeHulks !== false;

  const rawMix = (src.mix && typeof src.mix === "object") ? src.mix : {};
  const mix = {};
  let sum = 0;
  for (const fk of WRECK_FACTION_ORDER) {
    const v = Math.max(0, Math.min(100, Math.round(Number(rawMix[fk]) || 0)));
    mix[fk] = v;
    sum += v;
  }
  if (sum <= 0) {
    mix.imperial = 60;
    mix.chaos = 40;
    sum = 100;
  }

  // Точные проценты с суммой ровно 100 (метод наибольших остатков).
  const pcts = {};
  const rems = [];
  let acc = 0;
  for (const fk of WRECK_FACTION_ORDER) {
    const exact = (mix[fk] / sum) * 100;
    const fl = Math.floor(exact);
    pcts[fk] = fl;
    acc += fl;
    rems.push({ fk, rem: exact - fl });
  }
  rems.sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < 100 - acc && i < rems.length; i++) {
    if (mix[rems[i].fk] > 0) pcts[rems[i].fk] += 1;
  }

  return { count, spread, shape, seed, includeHulks, mix, pcts };
}

/**
 * Детерминированно раскладывает Кладбище кораблей на массив 3D-экземпляров остовов.
 * Все игроки и ГМ видят абсолютно идентичное поле битвы по `seed`.
 */
export function generateGraveyardInstances(rawCfg = null, centerPos = [0, 0, 0], anchorRadius = 0) {
  const cfg = normalizeGraveyardConfig(rawCfg);
  const rnd = _makeRng(cfg.seed * 7919 + cfg.count * 31);

  // Точное число кораблей каждой фракции (метод наибольших остатков для count).
  const factionPool = [];
  const totalW = WRECK_FACTION_ORDER.reduce((a, k) => a + (cfg.mix[k] || 0), 0) || 1;
  const counts = {};
  const remList = [];
  let assigned = 0;
  for (const fk of WRECK_FACTION_ORDER) {
    const exact = ((cfg.mix[fk] || 0) / totalW) * cfg.count;
    const fl = Math.floor(exact);
    counts[fk] = fl;
    assigned += fl;
    remList.push({ fk, rem: exact - fl });
  }
  remList.sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < cfg.count - assigned && i < remList.length; i++) {
    if (cfg.mix[remList[i].fk] > 0) counts[remList[i].fk] += 1;
  }
  for (const fk of WRECK_FACTION_ORDER) {
    for (let k = 0; k < (counts[fk] || 0); k++) factionPool.push(fk);
  }
  // Fisher-Yates shuffle по детерминированному seed
  for (let i = factionPool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = factionPool[i];
    factionPool[i] = factionPool[j];
    factionPool[j] = tmp;
  }

  const cx = Number(centerPos?.[0]) || 0;
  const cy = Number(centerPos?.[1]) || 0;
  const cz = Number(centerPos?.[2]) || 0;
  const orbitR = Math.max(0, Number(anchorRadius) || Math.hypot(cx, cz));
  const baseAng = Math.atan2(cz, cx);

  const out = [];
  const placed = [];
  const nTotal = Math.max(1, factionPool.length);
  for (let i = 0; i < factionPool.length; i++) {
    let fk = factionPool[i];
    // Если включены Скитальцы, 1–2 центральных крупных флагмана становятся hulk
    const isCenterHulk = cfg.includeHulks && cfg.count >= 8 && i === 0 && cfg.mix.hulk === 0;
    if (isCenterHulk) fk = "hulk";
    const meta = WRECK_FACTIONS[fk] || WRECK_FACTIONS.imperial;

    // 3-уровневая иерархия масштаба (флагманы, крейсеры, эскорты) для читаемой композиции поля битвы
    const tierRoll = i / nTotal;
    const baseScale = isCenterHulk
      ? (1.42 + rnd() * 0.28)
      : tierRoll < 0.20
        ? (1.06 + rnd() * 0.28)
        : tierRoll < 0.68
          ? (0.72 + rnd() * 0.28)
          : (0.46 + rnd() * 0.22);

    // Детерминированное размещение с мягким анти-слипанием (до 6 попыток), чтобы остовы не слипались в ком
    const minGap = Math.max(9.5, 11.5 * baseScale);
    let dx = 0, dy = 0, dz = 0;
    for (let attempt = 0; attempt < 6; attempt++) {
      let cxTry = 0, cyTry = 0, czTry = 0;
      if (cfg.shape === "ring") {
        const a = (i / nTotal) * Math.PI * 2 + (rnd() - 0.5) * 0.28;
        const rRing = Math.max(24, cfg.spread * (0.74 + (rnd() - 0.5) * 0.42));
        cxTry = Math.cos(a) * rRing;
        czTry = Math.sin(a) * rRing;
        cyTry = (rnd() - 0.5) * Math.min(24, cfg.spread * 0.26);
      } else if (cfg.shape === "arc" && orbitR > 40) {
        const spanRad = Math.min(Math.PI * 1.15, (cfg.spread * 2.2) / Math.max(60, orbitR));
        const a = baseAng + (rnd() - 0.5) * spanRad;
        const rVar = orbitR + (rnd() + rnd() - 1) * (cfg.spread * 0.38);
        cxTry = Math.cos(a) * rVar - cx;
        czTry = Math.sin(a) * rVar - cz;
        cyTry = (rnd() - 0.5) * Math.min(26, cfg.spread * 0.28);
      } else {
        const a = rnd() * Math.PI * 2;
        const rMin = isCenterHulk ? 0 : Math.min(cfg.spread * 0.24, 18);
        const r = isCenterHulk
          ? (rnd() * cfg.spread * 0.14)
          : (rMin + Math.pow(rnd(), 0.68) * Math.max(10, cfg.spread - rMin));
        cxTry = Math.cos(a) * r;
        czTry = Math.sin(a) * r;
        cyTry = (rnd() + rnd() - 1) * Math.min(30, cfg.spread * 0.30);
      }
      dx = cxTry; dy = cyTry; dz = czTry;
      let tooClose = false;
      for (let p = 0; p < placed.length; p++) {
        const q = placed[p];
        const d3 = Math.hypot(dx - q[0], (dy - q[1]) * 1.4, dz - q[2]);
        if (d3 < (minGap + q[3]) * 0.56) { tooClose = true; break; }
      }
      if (!tooClose) break;
    }
    placed.push([dx, dy, dz, minGap]);

    out.push({
      idx: i,
      faction: fk,
      glbUrl: resolveWreckGlbUrl(fk),
      colorHex: meta.color,
      offset: [dx, dy, dz],
      pos: [cx + dx, cy + dy, cz + dz],
      scale: Math.round(baseScale * 100) / 100,
      rot: [
        (rnd() - 0.5) * 0.72,
        rnd() * Math.PI * 2,
        (rnd() - 0.5) * 0.68
      ],
      spinRate: (rnd() > 0.5 ? 1 : -1) * (0.008 + rnd() * 0.016)
    });
  }
  return out;
}

/** Краткая сводка состава поля битвы для инспектора и досье. */
export function formatGraveyardMixSummary(rawCfg = null) {
  const cfg = normalizeGraveyardConfig(rawCfg);
  const parts = WRECK_FACTION_ORDER
    .filter(k => cfg.pcts[k] > 0)
    .sort((a, b) => cfg.pcts[b] - cfg.pcts[a])
    .map(k => `${WRECK_FACTIONS[k].label} ${cfg.pcts[k]}%`);
  return `${cfg.count} ост.: ${parts.join(", ")}`;
}
