// module/constants/weather-fx.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Интегрированные эффекты погоды, регионы-укрытия и опциональные авто-штрафы
//  (Warhammer DBC · Идея № 8). Чистый, 100% Node-тестируемый модуль без
//  жёсткой привязки к PIXI/DOM.
// ════════════════════════════════════════════════════════════════════════════

import { hasDarkSightUniversal } from "../helpers/vision.mjs";

export const SHELTER_BEHAVIOR_TYPE = "weatherShelter";
export const CORE_SUPPRESS_BEHAVIOR_TYPE = "suppressWeather";

// ── Слои отрисовки на PrimaryCanvasGroup (Foundry v13–v14) ──────────────────
// PrimaryCanvasGroup.SORT_LAYERS: SCENE=0, TILES=500, DRAWINGS=600, TOKENS=700, WEATHER=1000
export const WEATHER_FX_LAYERS = Object.freeze([
  { key: "above",       label: "Поверх токенов и ассетов", short: "Поверх",       elevation: Infinity, sortLayer: 1000, sort: 10 },
  { key: "belowTokens", label: "Под токенами (над тайлами)", short: "Под токенами", elevation: 0,        sortLayer: 650,  sort: 0  },
  { key: "belowAssets", label: "Под токенами и ассетами",   short: "Под ассетами", elevation: 0,        sortLayer: 450,  sort: 0  }
]);
export const WEATHER_FX_LAYER_MAP = Object.freeze(
  Object.fromEntries(WEATHER_FX_LAYERS.map(l => [l.key, l]))
);

// ── 11 встроенных типов погодных частиц ─────────────────────────────────────
export const WEATHER_FX_TYPES = Object.freeze([
  {
    key: "none", label: "Выкл (без частиц)", icon: "fa-ban",
    shape: "none", color: "#9fb4c8", density: 0, lifetime: 1.5, speed: 0,
    angle: 90, size: 10, opacity: 0, wobble: 0, layer: "above", flash: false
  },
  {
    key: "rain", label: "Дождь", icon: "fa-cloud-showers-heavy",
    shape: "streak", color: "#8cc8f0", density: 220, lifetime: 1.15, speed: 920,
    angle: 104, size: 34, opacity: 0.56, wobble: 0, layer: "above", flash: false
  },
  {
    key: "storm", label: "Гроза / ливень", icon: "fa-cloud-bolt",
    shape: "streak", color: "#a8d2ff", density: 340, lifetime: 0.95, speed: 1240,
    angle: 112, size: 42, opacity: 0.68, wobble: 0, layer: "above", flash: true
  },
  {
    key: "acid", label: "Кислотный дождь", icon: "fa-biohazard",
    shape: "streak", color: "#a4e646", density: 230, lifetime: 1.15, speed: 880,
    angle: 102, size: 32, opacity: 0.62, wobble: 0, layer: "above", flash: false
  },
  {
    key: "snow", label: "Снег / метель", icon: "fa-snowflake",
    shape: "flake", color: "#e4f2ff", density: 185, lifetime: 4.8, speed: 135,
    angle: 102, size: 11, opacity: 0.78, wobble: 42, layer: "above", flash: false
  },
  {
    key: "fog", label: "Туман", icon: "fa-smog",
    shape: "cloud", color: "#c2d2dc", density: 32, lifetime: 9.5, speed: 34,
    angle: 8, size: 340, opacity: 0.34, wobble: 18, layer: "belowTokens", flash: false
  },
  {
    key: "smoke", label: "Дым / смог", icon: "fa-cloud",
    shape: "smoke", color: "#8c9282", density: 38, lifetime: 8.2, speed: 48,
    angle: 342, size: 300, opacity: 0.42, wobble: 26, layer: "above", flash: false
  },
  {
    key: "wind", label: "Шквальный ветер", icon: "fa-wind",
    shape: "gust", color: "#d0e4dc", density: 115, lifetime: 1.35, speed: 780,
    angle: 10, size: 96, opacity: 0.42, wobble: 14, layer: "above", flash: false
  },
  {
    key: "ash", label: "Пепельная буря / угли", icon: "fa-volcano",
    shape: "ember", color: "#d89c74", secondaryColor: "#ff7432", density: 170, lifetime: 4.4, speed: 185,
    angle: 22, size: 12, opacity: 0.72, wobble: 38, layer: "above", flash: false
  },
  {
    key: "rad", label: "Радиационная пыль", icon: "fa-radiation",
    shape: "spark", color: "#e6e052", density: 135, lifetime: 3.6, speed: 95,
    angle: 28, size: 11, opacity: 0.56, wobble: 32, layer: "above", flash: false
  },
  {
    key: "warp", label: "Варп-шторм / эмпирей", icon: "fa-tornado",
    shape: "spark", color: "#cc66ff", secondaryColor: "#ff5c9e", density: 155, lifetime: 3.4, speed: 160,
    angle: 325, size: 15, opacity: 0.68, wobble: 54, layer: "above", flash: true
  }
]);
export const WEATHER_FX_MAP = Object.freeze(
  Object.fromEntries(WEATHER_FX_TYPES.map(t => [t.key, t]))
);

// Автоматическая привязка обстановки (WEATHER.key) к типу частиц
export const WEATHER_TO_DEFAULT_FX = Object.freeze({
  clear:       "none",
  clouds:      "none",
  rain:        "rain",
  storm:       "storm",
  snow:        "snow",
  fog:         "fog",
  wind:        "wind",
  heat:        "ash",
  ash:         "ash",
  acid:        "acid",
  toxic:       "smoke",
  radstorm:    "rad",
  shipnorm:    "none",
  materium:    "none",
  orbit:       "none",
  void:        "none",
  translation: "warp",
  warp:        "warp",
  warpstorm:   "warp",
  gellar:      "warp",
  breach:      "wind"
});

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function hexToPixiColor(hex, fallback = 0xffffff) {
  const s = String(hex || "").trim();
  if (!HEX_COLOR_RE.test(s)) return fallback;
  return parseInt(s.slice(1), 16);
}

export function defaultWeatherFx() {
  return {
    enabled: true,
    type: "auto",       // "auto" → по env.weather, либо явный ключ из WEATHER_FX_MAP
    density: 1.0,       // множитель 0.1..3.0
    lifetime: 1.0,      // множитель 0.4..3.0
    speed: 1.0,         // множитель 0.2..3.0
    size: 1.0,          // множитель 0.4..2.5
    opacity: null,      // null → по пресету, либо 0.1..1.0
    angle: null,        // null → по пресету, либо 0..360
    color: "",          // "" → по пресету, либо "#rrggbb"
    layer: "auto"       // "auto" → по пресету, либо "above" | "belowTokens" | "belowAssets"
  };
}

export function normalizeWeatherFx(raw) {
  const d = defaultWeatherFx();
  if (!raw || typeof raw !== "object") return d;
  const rawType = String(raw.type || "auto");
  const type = rawType === "auto" || WEATHER_FX_MAP[rawType] ? rawType : "auto";
  const rawLayer = String(raw.layer || "auto");
  const layer = rawLayer === "auto" || WEATHER_FX_LAYER_MAP[rawLayer] ? rawLayer : "auto";
  const rawColor = String(raw.color || "").trim();
  const color = HEX_COLOR_RE.test(rawColor) ? rawColor.toLowerCase() : "";
  return {
    enabled:  raw.enabled === undefined ? d.enabled : Boolean(raw.enabled),
    type,
    density:  Math.round(clampNum(raw.density,  0.1, 3.0, d.density)  * 100) / 100,
    lifetime: Math.round(clampNum(raw.lifetime, 0.4, 3.0, d.lifetime) * 100) / 100,
    speed:    Math.round(clampNum(raw.speed,    0.2, 3.0, d.speed)    * 100) / 100,
    size:     Math.round(clampNum(raw.size,     0.4, 2.5, d.size)     * 100) / 100,
    opacity:  raw.opacity == null || raw.opacity === "" ? null : Math.round(clampNum(raw.opacity, 0.1, 1.0, 0.6) * 100) / 100,
    angle:    raw.angle == null || raw.angle === "" ? null : Math.round(((Number(raw.angle) || 0) % 360 + 360) % 360),
    color,
    layer
  };
}

/** Извлекает упорядоченный список уникальных ключей погоды (поддержка мульти-погоды и legacy `env.weather`). */
export function extractEnvWeatherKeys(env = {}) {
  const rawW = String(env?.weather || "").trim();
  const hasArr = Array.isArray(env?.weathers) && env.weathers.length > 0;
  const src = hasArr ? env.weathers : [rawW || "clear"];
  const out = [];
  const seen = new Set();
  for (const raw of src) {
    const k = String(raw || "").trim();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(k);
  }
  const nonClear = out.filter(k => k !== "clear");
  const fromArr = nonClear.length ? nonClear : ["clear"];
  if (hasArr && rawW && rawW !== "clear" && !fromArr.includes(rawW)) {
    return [rawW];
  }
  return fromArr;
}

function _buildFxEntry(fx, resolvedKey, autoKey, weatherKey = "clear", { isMultiLayer = false } = {}) {
  const preset = WEATHER_FX_MAP[resolvedKey] || WEATHER_FX_MAP.none;
  // Для «Зноя» делаем редкие лёгкие искры по умолчанию, не полноценную пепельную бурю.
  const heatScale = (fx.type === "auto" && weatherKey === "heat") ? 0.35 : 1.0;

  const active = Boolean(fx.enabled && resolvedKey !== "none" && preset.density > 0);
  const colorHex = (!isMultiLayer && fx.color) || (fx.color && fx.type !== "auto") ? fx.color : (fx.color || preset.color);
  const layerKey = fx.layer === "auto" ? preset.layer : fx.layer;
  const layerMeta = WEATHER_FX_LAYER_MAP[layerKey] || WEATHER_FX_LAYER_MAP.above;
  const opacity = fx.opacity != null ? fx.opacity : preset.opacity;
  const angleDeg = fx.angle != null ? fx.angle : preset.angle;

  return {
    raw: fx,
    active,
    type: resolvedKey,
    autoType: autoKey,
    weatherKey,
    preset,
    shape: preset.shape,
    label: preset.label,
    icon: preset.icon,
    colorHex,
    colorInt: hexToPixiColor(colorHex, 0xffffff),
    secondaryColorInt: hexToPixiColor(preset.secondaryColor || colorHex, 0xffffff),
    densityPerMpx: Math.round(preset.density * fx.density * heatScale),
    densityMult: fx.density,
    lifetimeSec: Math.max(0.25, Number((preset.lifetime * fx.lifetime).toFixed(2))),
    lifetimeMult: fx.lifetime,
    speedPx: Math.round(preset.speed * fx.speed),
    speedMult: fx.speed,
    sizePx: Math.max(2, Number((preset.size * fx.size).toFixed(1))),
    sizeMult: fx.size,
    opacity,
    angleDeg,
    wobble: preset.wobble,
    flash: Boolean(preset.flash),
    layer: layerKey,
    layerMeta
  };
}

/**
 * Возвращает список всех активных слоёв визуальных частиц погоды (для мульти-погоды).
 * При ручном выборе `fx.type !== "auto"` возвращает 1 слой; при `auto` — по слою на каждый уникальный тип FX.
 */
export function resolveEffectiveWeatherFxList(env = {}) {
  const fx = normalizeWeatherFx(env?.fx);
  if (!fx.enabled) return [];
  const weatherKeys = extractEnvWeatherKeys(env);
  if (fx.type !== "auto") {
    const primaryKey = weatherKeys[0] || "clear";
    const autoKey = WEATHER_TO_DEFAULT_FX[primaryKey] || "none";
    const entry = _buildFxEntry(fx, fx.type, autoKey, primaryKey);
    return entry.active ? [entry] : [];
  }
  const seenTypes = new Set();
  const list = [];
  for (const wk of weatherKeys) {
    const autoKey = WEATHER_TO_DEFAULT_FX[wk] || "none";
    if (!autoKey || autoKey === "none" || seenTypes.has(autoKey)) continue;
    seenTypes.add(autoKey);
    const entry = _buildFxEntry(fx, autoKey, autoKey, wk, { isMultiLayer: weatherKeys.length > 1 });
    if (entry.active) list.push(entry);
  }
  return list;
}

/**
 * Вычисляет итоговые параметры визуального эффекта погоды с учётом обстановки сцены
 * и пользовательских переопределений (плюс массив `layers` для одновременной погоды).
 */
export function resolveEffectiveWeatherFx(env = {}) {
  const fx = normalizeWeatherFx(env?.fx);
  const weatherKeys = extractEnvWeatherKeys(env);
  const primaryWeather = weatherKeys[0] || "clear";
  const layers = resolveEffectiveWeatherFxList(env);
  if (layers.length) {
    const first = layers[0];
    if (layers.length === 1) return { ...first, layers };
    const topLayer = layers.reduce((best, l) => ((l.layerMeta?.sortLayer ?? 0) > (best.layerMeta?.sortLayer ?? 0) ? l : best), first);
    const layerKey = fx.layer === "auto" ? topLayer.layer : fx.layer;
    const layerMeta = WEATHER_FX_LAYER_MAP[layerKey] || topLayer.layerMeta;
    return {
      ...first,
      label: layers.map(l => l.label).join(" + "),
      flash: layers.some(l => l.flash),
      layer: layerKey,
      layerMeta,
      layers
    };
  }
  const autoKey = WEATHER_TO_DEFAULT_FX[primaryWeather] || "none";
  const resolvedKey = fx.type === "auto" ? autoKey : fx.type;
  return { ..._buildFxEntry(fx, resolvedKey, autoKey, primaryWeather), layers: [] };
}

// ── Каноничные авто-штрафы 40k от погоды и ночи (опционально) ───────────────
// Все модификаторы кратны 10 (стандарт DoomBC / Dark Heresy / Rogue Trader).
export const WEATHER_PENALTIES = Object.freeze({
  rain: {
    label: "Дождь",
    ranged: -10, melee: 0,
    skills: { awareness: -10, stealth: 10 },
    note: "Дождь ухудшает видимость и приглушает шаги."
  },
  storm: {
    label: "Гроза / ливень",
    ranged: -20, melee: 0,
    skills: { awareness: -20, acrobatics: -10, athletics: -10, operate: -10, stealth: 20 },
    note: "Ливень и гром сильно снижают видимость и устойчивость, но скрывают шум."
  },
  fog: {
    label: "Туман",
    ranged: -20, melee: 0,
    skills: { awareness: -20, stealth: 20 },
    note: "Густой туман скрывает цели на дистанции и облегчает скрытность."
  },
  smoke: {
    label: "Дым / смог",
    ranged: -20, melee: 0,
    skills: { awareness: -20, stealth: 10 },
    note: "Плотная дымовая завеса ограничивает обзор."
  },
  toxic: {
    label: "Токсичный смог",
    ranged: -20, melee: 0,
    skills: { awareness: -20, stealth: 10 },
    chars: { t: -10 },
    note: "Едкий смог затрудняет обзор и дыхание без защиты."
  },
  wind: {
    label: "Шквальный ветер",
    ranged: -20, melee: 0, laserImmune: true,
    skills: { awareness: -10, acrobatics: -10, operate: -10 },
    note: "Порывы сносят пули, снаряды и метательное (лазерное оружие не страдает)."
  },
  snow: {
    label: "Снег / метель",
    ranged: -20, melee: 0,
    skills: { awareness: -10, acrobatics: -10, athletics: -10, stealth: 10 },
    note: "Метель ухудшает стрельбу, обзор и движение по снегу."
  },
  ash: {
    label: "Пепельная буря",
    ranged: -20, melee: -10,
    skills: { awareness: -20, stealth: 10 },
    note: "Пепел и гарь режут глаза в ближнем и дальнем бою."
  },
  acid: {
    label: "Кислотный дождь",
    ranged: -10, melee: 0,
    skills: { awareness: -10, stealth: 10 },
    note: "Кислотная взвесь ухудшает обзор и разъедает открытые участки."
  },
  radstorm: {
    label: "Радиационная буря",
    ranged: -20, melee: 0,
    skills: { awareness: -20, techUse: -10 },
    note: "Радиоактивная буря слепит оптику и создаёт помехи электронике."
  },
  heat: {
    label: "Зной",
    ranged: 0, melee: 0,
    skills: { athletics: -10 },
    note: "Изнуряющий зной затрудняет физические нагрузки."
  },
  warpstorm: {
    label: "Варп-шторм",
    ranged: -10, melee: 0,
    skills: { awareness: -10, navigation: -20, techUse: -20 },
    note: "Искажения Эмпирея сбивают прицелы, ауспексы и навигацию."
  },
  gellar: {
    label: "Сбой Гелларова поля",
    ranged: 0, melee: 0,
    skills: { awareness: -10, techUse: -20, navigation: -20 },
    note: "Эмпирей просачивается сквозь переборки, глуша системы корабля."
  },
  breach: {
    label: "Разгерметизация",
    ranged: -10, melee: 0,
    skills: { acrobatics: -20, athletics: -20 },
    note: "Поток уходящего воздуха срывает с ног и мешает прицеливанию."
  }
});

// Авто-штрафы ночи/освещения для навыков (атаки уже учитываются в nightlords/boot.mjs,
// но при включённых авто-штрафах погоды добавляются также зрение и скрытность!)
export const NIGHT_SKILL_PENALTIES = Object.freeze({
  dim:  { label: "Полутьма", awareness: -10, stealth: 10 },
  dark: { label: "Тьма / Ночь", awareness: -20, stealth: 20 }
});

/** Разрешить ВСЕ действующие профили штрафов для обстановки сцены (поддержка нескольких погодных условий). */
export function resolveWeatherPenaltyProfiles(env = {}) {
  const weatherKeys = extractEnvWeatherKeys(env);
  const fx = normalizeWeatherFx(env?.fx);
  const out = [];
  const seen = new Set();
  for (const wk of weatherKeys) {
    if (WEATHER_PENALTIES[wk] && !seen.has(wk)) {
      seen.add(wk);
      out.push({ key: wk, ...WEATHER_PENALTIES[wk] });
    }
  }
  if (fx.enabled && fx.type !== "auto" && fx.type !== "none" && WEATHER_PENALTIES[fx.type] && !seen.has(fx.type)) {
    const onlyNeutral = weatherKeys.every(wk => wk === "clear" || wk === "clouds" || wk === "shipnorm");
    if (onlyNeutral) {
      seen.add(fx.type);
      out.push({ key: fx.type, ...WEATHER_PENALTIES[fx.type] });
    }
  }
  return out;
}

/** Разрешить первый действующий профиль штрафов (обратная совместимость). */
export function resolveWeatherPenaltyProfile(env = {}) {
  return resolveWeatherPenaltyProfiles(env)[0] || null;
}

/** Определяет, включены ли авто-штрафы от погоды (переопределение сцены → мировая настройка). */
export function isWeatherPenaltiesEnabled(env = {}, worldDefault = false) {
  if (env?.penaltiesEnabled === true) return true;
  if (env?.penaltiesEnabled === false) return false;
  return Boolean(worldDefault);
}

/**
 * Список активных регионов-укрытий на сцене (как системных `weatherShelter`, так и базовых `suppressWeather`).
 */
export function listSceneShelterRegions(scene) {
  const raw = scene?.regions;
  if (!raw) return [];
  const regions = Array.isArray(raw) ? raw : (raw.contents || [...raw]);
  const out = [];
  for (const r of regions) {
    if (!r || r.hidden) continue;
    const behaviors = Array.isArray(r.behaviors) ? r.behaviors : (r.behaviors?.contents || [...(r.behaviors || [])]);
    let suppressVisual = false;
    let suppressPenalties = false;
    let suppressDarkness = false;
    let radShield = 0;
    let customLabel = "";
    let matched = false;
    for (const b of behaviors) {
      if (!b || b.disabled || b.active === false) continue;
      if (b.type === SHELTER_BEHAVIOR_TYPE) {
        matched = true;
        const sys = b.system || {};
        if (sys.suppressVisual !== false) suppressVisual = true;
        if (sys.suppressPenalties !== false) suppressPenalties = true;
        if (sys.suppressDarkness === true) suppressDarkness = true;
        radShield = Math.max(radShield, Math.max(0, Math.min(10, Math.round(Number(sys.radShield) || 0))));
        if (!customLabel && sys.label) customLabel = String(sys.label).trim();
      } else if (b.type === CORE_SUPPRESS_BEHAVIOR_TYPE) {
        matched = true;
        suppressVisual = true;
        suppressPenalties = true;
      }
    }
    if (matched) {
      out.push({
        id: r.id,
        name: customLabel || r.name || "Укрытие",
        region: r,
        viewed: r.viewed !== false,
        suppressVisual,
        suppressPenalties,
        suppressDarkness,
        radShield
      });
    }
  }
  return out;
}

function _tokenPoint(tokenDoc, scene) {
  if (!tokenDoc) return null;
  if (tokenDoc.center && Number.isFinite(tokenDoc.center.x)) {
    return { x: tokenDoc.center.x, y: tokenDoc.center.y, elevation: Number(tokenDoc.document?.elevation ?? tokenDoc.elevation ?? 0) || 0 };
  }
  const doc = tokenDoc.document || tokenDoc;
  if (doc.object?.center && Number.isFinite(doc.object.center.x)) {
    return { x: doc.object.center.x, y: doc.object.center.y, elevation: Number(doc.elevation ?? 0) || 0 };
  }
  const gridSize = Number(scene?.grid?.size) || 100;
  const x = Number(doc.x);
  const y = Number(doc.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const w = (Number(doc.width) || 1) * gridSize;
  const h = (Number(doc.height) || 1) * gridSize;
  return { x: x + w / 2, y: y + h / 2, elevation: Number(doc.elevation ?? 0) || 0 };
}

function _resolveActorTokenOnScene(actor, scene) {
  if (!actor) return null;
  if (actor.isToken && actor.token) {
    if (!scene || !actor.token.parent || actor.token.parent.id === scene.id) return actor.token;
  }
  // Несколько связанных токенов могут находиться по разные стороны укрытия.
  const selected = (globalThis.canvas?.tokens?.controlled ?? []).filter(t =>
    (t.actor === actor || (actor.uuid && t.actor?.uuid === actor.uuid))
    && (!scene || t.document?.parent?.id === scene.id));
  if (selected.length === 1) return selected[0].document;
  const active = actor.getActiveTokens?.(true, true) || actor.getActiveTokens?.() || [];
  if (active.length) {
    const onScene = scene ? active.find(t => (t?.parent?.id || t?.scene?.id || t?.document?.parent?.id) === scene.id) : active[0];
    if (onScene) return onScene;
  }
  const tokens = scene?.tokens ? (Array.isArray(scene.tokens) ? scene.tokens : (scene.tokens.contents || [...scene.tokens])) : [];
  return tokens.find(t => t && (t.actorId === actor.id || t.actor?.id === actor.id)) || null;
}

function _isTokenInsideRegion(tokenOrDoc, region, scene) {
  const doc = tokenOrDoc?.document || tokenOrDoc;
  if (region?.hidden) return false;
  if (doc?.level && typeof region?.includedInLevel === "function") {
    try { if (!region.includedInLevel(doc.level)) return false; } catch { /* ignore */ }
  }
  if (doc?.regions && typeof doc.regions.has === "function" && doc.regions.has(region)) return true;
  if (region?.tokens && typeof region.tokens.has === "function" && doc && region.tokens.has(doc)) return true;
  const pt = _tokenPoint(tokenOrDoc, scene);
  if (pt && typeof region?.testPoint === "function") {
    try { return Boolean(region.testPoint(pt)); } catch { return false; }
  }
  return false;
}

/**
 * Проверяет, находится ли актёр/токен внутри региона-укрытия на сцене.
 */
export function getShelterStatusForActor(actor, scene, explicitToken = null) {
  const empty = { sheltered: false, suppressVisual: false, suppressPenalties: false, suppressDarkness: false, radShield: 0, regionNames: [] };
  if (!scene) return empty;
  const shelters = listSceneShelterRegions(scene);
  if (!shelters.length) return empty;
  const tok = explicitToken || _resolveActorTokenOnScene(actor, scene);
  if (!tok) return empty;

  const res = { ...empty, regionNames: [] };
  for (const s of shelters) {
    if (!_isTokenInsideRegion(tok, s.region, scene)) continue;
    res.sheltered = true;
    if (s.suppressVisual) res.suppressVisual = true;
    if (s.suppressPenalties) res.suppressPenalties = true;
    if (s.suppressDarkness) res.suppressDarkness = true;
    res.radShield = Math.max(res.radShield, s.radShield);
    res.regionNames.push(s.name);
  }
  return res;
}

/**
 * Возвращает модификаторы для окна теста навыков/характеристик (формат TEST_MOD_PROVIDERS).
 */
export function collectWeatherTestMods(actor, { skillKey = "", charKey = "" } = {}, {
  env = null,
  lightKey = "normal",
  scene = null,
  worldEnabled = false,
  token = null
} = {}) {
  if (!isWeatherPenaltiesEnabled(env, worldEnabled)) return [];
  const out = [];
  const shelter = getShelterStatusForActor(actor, scene, token);
  const darkSight = hasDarkSightUniversal(actor);

  // 1. Погода (поддержка нескольких одновременных условий)
  if (skillKey === "navigate") skillKey = "navigation";
  const profiles = resolveWeatherPenaltyProfiles(env);
  if (profiles.length && !shelter.suppressPenalties) {
    for (const prof of profiles) {
      const skMod = skillKey ? (Number(prof.skills?.[skillKey]) || 0) : 0;
      const chMod = (!skillKey && charKey) ? (Number(prof.chars?.[charKey]) || 0) : 0;
      const mod = skMod || chMod;
      if (mod) {
        out.push({
          key: `wx#test#${prof.key}#${skillKey || charKey}`,
          talent: "Погода",
          label: `Погода (${prof.label})`,
          mod,
          auto: true
        });
      }
    }
  } else if (profiles.length && shelter.suppressPenalties) {
    const affected = profiles.filter(prof => {
      const skMod = skillKey ? (Number(prof.skills?.[skillKey]) || 0) : 0;
      const chMod = (!skillKey && charKey) ? (Number(prof.chars?.[charKey]) || 0) : 0;
      return Boolean(skMod || chMod);
    });
    if (affected.length) {
      const names = affected.map(p => p.label).join(" + ");
      out.push({
        key: `wx#shelter#${affected.map(p => p.key).join("_")}`,
        talent: "Укрытие",
        label: `Укрытие (${shelter.regionNames[0] || "помещение"}): защита от погоды (${names})`,
        mod: 0,
        note: "Токен находится внутри региона-укрытия — погодные штрафы не действуют."
      });
    }
  }

  // 2. Ночь / Полутьма (для Бдительности и Скрытности)
  const nPen = NIGHT_SKILL_PENALTIES[lightKey];
  if (nPen && !shelter.suppressDarkness) {
    if ((skillKey === "awareness" || (!skillKey && charKey === "per")) && nPen.awareness && !darkSight) {
      out.push({
        key: `wx#night#vis#${lightKey}`,
        talent: "Освещение",
        label: `${nPen.label} (зрение)`,
        mod: nPen.awareness,
        auto: true
      });
    }
    if (skillKey === "stealth" && nPen.stealth) {
      out.push({
        key: `wx#night#stealth#${lightKey}`,
        talent: "Освещение",
        label: `${nPen.label} (скрытность)`,
        mod: nPen.stealth,
        auto: true
      });
    }
  } else if (nPen && shelter.suppressDarkness) {
    if ((skillKey === "awareness" || (!skillKey && charKey === "per")) && nPen.awareness && !darkSight) {
      out.push({
        key: `wx#night#shelter#${lightKey}`,
        talent: "Укрытие",
        label: `Укрытие (${shelter.regionNames[0] || "помещение"}): свет внутри снимает штраф «${nPen.label}»`,
        mod: 0,
        note: "Токен находится внутри освещённого укрытия — штраф темноты не действует."
      });
    }
  }

  return out;
}

function _isLaserWeapon(weapon) {
  const sys = weapon?.system || {};
  const wt = String(sys.weaponType || "").toLowerCase();
  const ds = String(sys.damageSubtype || "").toLowerCase();
  return wt === "laser" || wt === "las" || ds === "ls";
}

/**
 * Возвращает модификаторы для окна атаки (формат ATTACK_CTX_PROVIDERS → res.hit).
 */
export function collectWeatherAttackMods(actor, weapon, { isMelee = false } = {}, {
  env = null,
  scene = null,
  worldEnabled = false,
  token = null
} = {}) {
  if (!isWeatherPenaltiesEnabled(env, worldEnabled)) return [];
  const profiles = resolveWeatherPenaltyProfiles(env);
  if (!profiles.length) return [];
  const isLaser = !isMelee && _isLaserWeapon(weapon);
  const matching = [];
  for (const prof of profiles) {
    const pen = isMelee ? (Number(prof.melee) || 0) : (Number(prof.ranged) || 0);
    if (!pen) continue;
    if (isLaser && prof.laserImmune) continue;
    matching.push({ prof, pen });
  }
  if (!matching.length) return [];

  const shelter = getShelterStatusForActor(actor, scene, token);
  if (shelter.suppressPenalties) {
    const names = matching.map(m => m.prof.label).join(" + ");
    return [{
      key: `wx#atk#shelter#${matching.map(m => m.prof.key).join("_")}`,
      label: `Укрытие (${shelter.regionNames[0] || "помещение"}): нет штрафа от «${names}»`,
      mod: 0,
      auto: false
    }];
  }

  return matching.map(({ prof, pen }) => ({
    key: `wx#atk#${prof.key}`,
    label: `Погода: ${prof.label}`,
    mod: pen,
    auto: true
  }));
}

const SKILL_RU_SHORT = {
  awareness: "Бдительность",
  stealth: "Скрытность",
  acrobatics: "Акробатика",
  athletics: "Атлетика",
  operate: "Управление",
  techUse: "Техпользование",
  navigation: "Навигация"
};

/** Краткая сводка штрафов текущей погоды (включая одновременные условия) и освещения для окна «Окружающая Среда». */
export function weatherPenaltySummary(env = {}, lightKey = "normal") {
  const items = [];
  const profiles = resolveWeatherPenaltyProfiles(env);
  const multi = profiles.length > 1;
  for (const prof of profiles) {
    const pref = multi ? `${prof.label}: ` : "";
    if (prof.ranged) items.push({ label: `${pref}Дальний бой${prof.laserImmune ? " (не лазер)" : ""}`, mod: prof.ranged, signed: prof.ranged > 0 ? `+${prof.ranged}` : `${prof.ranged}` });
    if (prof.melee)  items.push({ label: `${pref}Ближний бой`, mod: prof.melee, signed: prof.melee > 0 ? `+${prof.melee}` : `${prof.melee}` });
    for (const [k, v] of Object.entries(prof.skills || {})) {
      if (!v) continue;
      items.push({ label: `${pref}${SKILL_RU_SHORT[k] || k}`, mod: v, signed: v > 0 ? `+${v}` : `${v}` });
    }
    if (prof.chars?.t) items.push({ label: `${pref}Стойкость (T)`, mod: prof.chars.t, signed: `${prof.chars.t}` });
  }
  const nPen = NIGHT_SKILL_PENALTIES[lightKey];
  if (nPen) {
    items.push({ label: `${nPen.label}: Бдительность (без Dark Sight)`, mod: nPen.awareness, signed: `${nPen.awareness}` });
    items.push({ label: `${nPen.label}: Скрытность`, mod: nPen.stealth, signed: `+${nPen.stealth}` });
  }
  return {
    profile: profiles[0] || null,
    profiles,
    items,
    hasItems: items.length > 0,
    note: profiles.map(p => p.note).filter(Boolean).join(" ")
  };
}
