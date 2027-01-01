// module/apps/sector/sector-models.mjs
// Реестр и разрешение каноничных 3D-моделей сектора (.glb из Blender 5.3 / Meshy 7.1) для 3D-гололита и оррерия.
// Планеты, луны, газовые гиганты и звёзды всегда рендерятся полноценными процедурными 3D-сферами;
// 3D-меши (.glb) применяются для станций, крепостей, верфей, бастионов, врат Паутины, остовов и кораблей флота.
// Модуль чистый (без прямых зависимостей от DOM и Foundry runtime) для удобства модульного тестирования.

export const SECTOR_MODELS_DIR = "systems/warhammer-dbc/assets/sector/models/silence-reach";

export const SECTOR_MODEL_IDS = Object.freeze({
  "world-hive":        Object.freeze({ file: "world-hive.glb",        label: "Мир-улей (архивная модель)" }),
  "world-forge":       Object.freeze({ file: "world-forge.glb",       label: "Мир-кузница (архивная модель)" }),
  "world-tomb":        Object.freeze({ file: "world-tomb.glb",        label: "Мёртвый мир (архивная модель)" }),
  "world-shrine":      Object.freeze({ file: "world-shrine.glb",      label: "Мир-собор (архивная модель)" }),
  "world-agri":        Object.freeze({ file: "world-agri.glb",        label: "Агримир (архивная модель)" }),
  "world-ocean":       Object.freeze({ file: "world-ocean.glb",       label: "Океанический мир (архивная модель)" }),
  "world-penal":       Object.freeze({ file: "world-penal.glb",       label: "Каторжный мир (архивная модель)" }),
  "world-plague":      Object.freeze({ file: "world-plague.glb",      label: "Чумной мир (архивная модель)" }),
  "world-fortress":    Object.freeze({ file: "world-fortress.glb",    label: "Мир-крепость (архивная модель)" }),
  "world-ice":         Object.freeze({ file: "world-ice.glb",         label: "Ледяной мир (архивная модель)" }),
  "world-desert":      Object.freeze({ file: "world-desert.glb",      label: "Пустошный мир (архивная модель)" }),
  "gasgiant-ringed":   Object.freeze({ file: "gasgiant-ringed.glb",   label: "Газовый гигант (архивная модель)" }),
  "star-binary":       Object.freeze({ file: "star-binary.glb",       label: "Двойная звезда (архивная модель)" }),
  "fortress-naval":    Object.freeze({ file: "fortress-naval.glb",    label: "Звёздная крепость класса «Рамилиес»" }),
  "citadel-navigator": Object.freeze({ file: "citadel-navigator.glb", label: "Цитадель Дома Навигаторов" }),
  "dock-tithe":        Object.freeze({ file: "dock-tithe.glb",        label: "Кольцо Десятины · Рэнос" }),
  "dock-void":         Object.freeze({ file: "dock-void.glb",         label: "Имперская орбитальная верфь" }),
  "outpost-asteroid":  Object.freeze({ file: "outpost-asteroid.glb",  label: "Астероидный аванпост" }),
  "bastion-defense":   Object.freeze({ file: "bastion-defense.glb",   label: "Орбитальная оборонная платформа" }),
  "buoy-border":       Object.freeze({ file: "buoy-border.glb",       label: "Пограничный буй Инквизиции" }),
  "cruiser-wreck":     Object.freeze({ file: "cruiser-wreck.glb",     label: "Остов имперского крейсера (разбитый корпус)" }),
  "gate-webway":       Object.freeze({ file: "gate-webway.glb",       label: "Врата Паутины Друкхари (шпиль из чёрного стекла и кости)" }),
  "ship-imperial":     Object.freeze({ file: "ship-imperial.glb",     label: "Имперский готический крейсер (3D-флагман флота)" }),
  "ship-raider":       Object.freeze({ file: "ship-raider.glb",       label: "Готический корсарский рейдер (3D-флагман пустотников)" })
});

export const SILENCE_REACH_BODY_MODEL_BY_NAME = Object.freeze({
  // Настоящие 3D-модели сооружений, крепостей, верфей, врат и остовов (планеты/луны/гиганты рендерятся полноценными 3D-сферами)
  // I. Рубеж Арктурия
  "Станция «Сумеречный Крюк»":    "outpost-asteroid",  // twilight_den
  "Схрон «Восьмой Коготь»":       "outpost-asteroid",  // legacy alias for twilight_den
  "Башня Влавствующих":           "citadel-navigator", // navigator_eye
  "Кладбище «Меча и Когтя»":      "cruiser-wreck",     // thramas_wedge (derelict, masked when unscouted)
  "Дозор Калибана":               "fortress-naval",    // thramas_wedge (station, masked when unscouted)
  "Порт-Сторож":                  "fortress-naval",    // gloomdale
  "«Ночной Плач»":                "cruiser-wreck",     // curze_crypt (derelict, masked)
  "Бастион Ночи":                 "bastion-defense",   // curze_crypt (GM-hidden)
  // II. Марка Рэнос
  "Кольцо Десятины":              "dock-tithe",         // renos
  "Колокол Веры":                 "citadel-navigator", // aquila_crown
  "«Свет Мучеников»":             "cruiser-wreck",     // aquila_crown (derelict, masked)
  "Фактория «Золотой Якорь»":    "dock-void",         // northern_harvest
  "Ордонанс-Бастион Валдрана":    "bastion-defense",   // valdran_chains
  "Причал Безликих":              "outpost-asteroid",  // valdran_chains (masked when unscouted)
  "Авто-маяк Инквизиции":         "buoy-border",       // condemned_ix
  // III. Пепельные Кузни
  "Кольцо Железного Обета":       "dock-void",         // ferrum_noctis
  "Звёздный Форт Карна":          "bastion-defense",   // ferrum_noctis
  "Рудовоз-7":                    "dock-void",         // tartarus_crucible
  "Вольная Верфь «Остов Титана»": "dock-void",         // reach_shipyard
  "«Гнев Сегментума»":            "cruiser-wreck",     // reach_shipyard (derelict, masked)
  "«Колыбель Слизи»":             "outpost-asteroid",  // plague_cradle (masked)
  "«Моровой Ковчег»":             "cruiser-wreck",     // plague_cradle (derelict, masked)
  "Восточный Маяк-III":           "buoy-border",       // eastern_beacon
  "Пост «Шёлковый Путь»":         "citadel-navigator", // eastern_beacon (masked)
  // IV. Кромка Упырей
  "Хронометр Тёмной Эры":         "buoy-border",       // maw_of_silence (masked)
  "Костяной Причал":              "outpost-asteroid",  // bone_berth
  "Шпиль Чёрной Слезы":           "gate-webway",       // shadow_gate (masked)
  "Бастион Освежёванных":         "bastion-defense",   // shadow_gate
  "База Меков «Громыхало»":       "outpost-asteroid",  // dusk_shard
  // V. Новые рубежи органического Предела Безмолвия
  "Скиталец «Железный Плач»":     "cruiser-wreck",     // sorrow_ridge
  "Орбитальная Обитель «Бдение»": "bastion-defense",   // ionas_crown
  "Якорная «Зубная Дуга»":        "outpost-asteroid",  // corsair_reef
  "Мерцающий Призрак Врат":       "gate-webway",       // corsair_reef
  "Орбитальный Сифон «Прометей-IX»": "dock-void",      // ash_siphon
  "Звёздная Крепость «Бастион Утра»": "fortress-naval", // rift_fang
  "Форт-Таможня «Западные Врата»": "dock-tithe",       // dusk_bastion
  "Флагман-Скиталец «Несокрушимая Вера»": "cruiser-wreck" // aegis_graveyard
});

export const SILENCE_REACH_MODEL_BY_KEY = Object.freeze({
  twilight_den:      "outpost-asteroid",
  navigator_eye:     "citadel-navigator",
  thramas_wedge:     null,
  gloomdale:         null,
  curze_crypt:       null,
  renos:             null,
  aquila_crown:      null,
  northern_harvest:  null,
  valdran_chains:    null,
  condemned_ix:      "buoy-border",
  ferrum_noctis:     null,
  tartarus_crucible: null,
  reach_shipyard:    "dock-void",
  plague_cradle:     null,
  eastern_beacon:    null,
  maw_of_silence:    null,
  bone_berth:        "outpost-asteroid",
  shadow_gate:       null,
  dusk_shard:        null,
  sorrow_ridge:      "cruiser-wreck",
  ionas_crown:       null,
  silence_obelisk:   null,
  corsair_reef:      "outpost-asteroid",
  ash_siphon:        "dock-void",
  rift_fang:         "fortress-naval",
  dusk_bastion:      null,
  aegis_graveyard:   "cruiser-wreck"
});

export const ROLE_MODEL_FALLBACK = Object.freeze({
  beacon:   "citadel-navigator",
  shipyard: "dock-void",
  pirate:   "outpost-asteroid"
});

/** Устаревшие Meshy-заглушки планет/звёзд (обрезанные полусферы и комки) — не подменяют полноценные сферические 3D-планеты. */
export const PLANETARY_SECTOR_MODELS = new Set([
  "world-hive", "world-forge", "world-tomb", "world-shrine",
  "world-agri", "world-ocean", "world-penal", "world-plague",
  "world-fortress", "world-ice", "world-desert", "gasgiant-ringed",
  "star-binary"
]);

/** Типы сферических небесных тел, которые всегда отображаются полноценными процедурными 3D-сферами. */
export const SPHERICAL_BODY_TYPES = new Set(["star", "planet", "planetoid", "moon", "gasGiant"]);

/** Возвращает true, если ID модели относится к устаревшим планетарным/звёздным заглушкам. */
export function isPlanetarySectorModel(id) {
  return Boolean(id && PLANETARY_SECTOR_MODELS.has(id));
}

/** Только реальные 3D-модели сооружений, станций, врат, остовов и кораблей (для выпадающих списков редактора). */
export const STRUCTURE_SECTOR_MODEL_IDS = Object.freeze(
  Object.fromEntries(Object.entries(SECTOR_MODEL_IDS).filter(([id]) => !PLANETARY_SECTOR_MODELS.has(id)))
);

/** Возвращает URL .glb-модели сектора по идентификатору (или null). При `lod: true` возвращает облегчённую LOD-версию для 3D-карты сектора. */
export function sectorModelUrl(id, { lod = false } = {}) {
  const spec = id ? SECTOR_MODEL_IDS[id] : null;
  if (!spec) return null;
  const rel = lod ? `${SECTOR_MODELS_DIR}/lod/${spec.file}` : `${SECTOR_MODELS_DIR}/${spec.file}`;
  if (typeof globalThis.foundry?.utils?.getRoute === "function") {
    return globalThis.foundry.utils.getRoute(rel);
  }
  return `/${rel}`;
}

/** Возвращает URL пререндеренного прозрачного WebP-превью 3D-модели сектора (28–116 КБ) или null. */
export function sectorModelPreviewUrl(id) {
  const spec = id ? SECTOR_MODEL_IDS[id] : null;
  if (!spec) return null;
  const webpFile = spec.file.replace(/\.glb$/i, ".webp");
  const rel = `${SECTOR_MODELS_DIR}/previews/${webpFile}`;
  if (typeof globalThis.foundry?.utils?.getRoute === "function") {
    return globalThis.foundry.utils.getRoute(rel);
  }
  return `/${rel}`;
}

/** Извлекает явный флаг `flags.warhammer-dbc.sectorModel` из объекта системы / актёра или самого тела (не проваливаясь в Item.actor). */
export function readExplicitSectorModelFlag(s, { unwrapActor = true } = {}) {
  if (!s || typeof s !== "object") return "";
  const isDocumentOrItem = s.documentName === "Item" || s.type === "celestialBody" || typeof s.getFlag === "function";
  const target = (!unwrapActor || isDocumentOrItem) ? s : (s.actor || s);
  let val = "";
  if (typeof target?.getFlag === "function") {
    try { val = target.getFlag("warhammer-dbc", "sectorModel") || ""; } catch { val = ""; }
  }
  if (!val) {
    val = target?.flags?.["warhammer-dbc"]?.sectorModel ?? "";
    if (!val && target === s) val = s.sectorModel ?? "";
  }
  return String(val || "").trim();
}

/**
 * Определяет ID 3D-модели сооружения для звёздной системы (планеты всегда рендерятся полноценными 3D-сферами).
 * Приоритет:
 *   1. Если это обзорный галактический атлас (`A.visual.galacticOverlay`) → null.
 *   2. Явный флаг актёра `flags.warhammer-dbc.sectorModel` ("none" или устаревшая заглушка планеты → null).
 *   3. Fallback по роли системы (`ROLE_MODEL_FALLBACK`, только для станций/верфей/маяков).
 */
export function resolveSectorModelId(s, A = null) {
  if (!s || A?.visual?.galacticOverlay) return null;
  const flag = readExplicitSectorModelFlag(s);
  if (flag === "none" || isPlanetarySectorModel(flag)) return null;
  if (flag && SECTOR_MODEL_IDS[flag]) return flag;
  const role = String(s.role || "").trim();
  if (role && ROLE_MODEL_FALLBACK[role] && !isPlanetarySectorModel(ROLE_MODEL_FALLBACK[role])) {
    return ROLE_MODEL_FALLBACK[role];
  }
  return null;
}

/** Старый пресет использовал общую верфь. Не изменяем документы при чтении.
 * Выбор через редактор всегда приоритетнее совместимости с пресетом. */
export function readBodyModelFlag(body) {
  const flag = readExplicitSectorModelFlag(body, { unwrapActor: false });
  if (flag === "dock-void" && !body?.flags?.["warhammer-dbc"]?.sectorModelManual &&
      body?.name === "Кольцо Десятины" && body.system?.bodyType === "station" &&
      body.system.stationType === "Орбитальный порт и склады Десятины") return "dock-tithe";
  return flag;
}

/** Определяет явный ID 3D-модели сооружения для конкретного небесного тела (`flags.warhammer-dbc.sectorModel`). Сферические тела (звёзды, планеты, луны, гиганты) не подменяются. */
export function resolveBodySectorModelId(body) {
  if (!body || typeof body !== "object") return null;
  const bt = body.system?.bodyType || body.bodyType || "";
  if (SPHERICAL_BODY_TYPES.has(bt)) return null;
  const flag = readBodyModelFlag(body);
  if (!flag || flag === "none" || isPlanetarySectorModel(flag)) return null;
  return SECTOR_MODEL_IDS[flag] ? flag : null;
}

const RAIDER_SHIP_RE = /ноч|полумрак|хаос|рейдер|корсар|пират|пожират|кров|чум|варп|ерет|night|chaos|raider|corsair/i;

/** Определяет ID 3D-модели флагмана флота (`ship-raider` или `ship-imperial`, либо явный флаг актёра). */
export function resolveShipModelId(ship) {
  if (!ship || typeof ship !== "object") return "ship-imperial";
  const flag = readExplicitSectorModelFlag(ship);
  if (flag === "none") return null;
  if (flag && SECTOR_MODEL_IDS[flag] && !isPlanetarySectorModel(flag)) return flag;
  if (ship.rel === "enemy") return "ship-raider";
  const meta = `${ship.name || ""} ${ship.actor?.system?.shipClass || ""} ${ship.actor?.system?.faction || ""}`;
  if (RAIDER_SHIP_RE.test(meta)) return "ship-raider";
  const cls = typeof document !== "undefined" ? document.documentElement?.classList : null;
  if (ship.rel === "player" && cls && (cls.contains("wh-theme-night") || cls.contains("wh-theme-chaos"))) {
    return "ship-raider";
  }
  return "ship-imperial";
}
