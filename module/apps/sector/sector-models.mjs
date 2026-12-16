// module/apps/sector/sector-models.mjs
// Реестр и разрешение 22 каноничных 3D-моделей сектора (.glb из Blender 5.3 / Meshy 7.1) для 3D-гололита и оррерия.
// Модуль чистый (без прямых зависимостей от DOM и Foundry runtime) для удобства модульного тестирования.

export const SECTOR_MODELS_DIR = "systems/warhammer-dbc/assets/sector/models/silence-reach";

export const SECTOR_MODEL_IDS = Object.freeze({
  "world-hive":        Object.freeze({ file: "world-hive.glb",        label: "Мир-улей (пепельные пустоши и орбитальные доки)" }),
  "world-forge":       Object.freeze({ file: "world-forge.glb",       label: "Мир-кузница (мануфакториумы и Кольцо Железа)" }),
  "world-tomb":        Object.freeze({ file: "world-tomb.glb",        label: "Мёртвый мир Экстерминатуса / монолиты ноктилита" }),
  "world-shrine":      Object.freeze({ file: "world-shrine.glb",      label: "Мир-собор (базилики и орбитальные святилища)" }),
  "world-agri":        Object.freeze({ file: "world-agri.glb",        label: "Агримир (изумрудные океаны и орбитальное кольцо силосов)" }),
  "world-ocean":       Object.freeze({ file: "world-ocean.glb",       label: "Океанический архипелаг (космопорты и навигационные маяки)" }),
  "world-penal":       Object.freeze({ file: "world-penal.glb",       label: "Каторжно-рудный мир (магматические карьеры и тюремное кольцо)" }),
  "world-plague":      Object.freeze({ file: "world-plague.glb",      label: "Чумной мир (токсичные кратеры и орбитальные баржи Скверны)" }),
  "world-fortress":    Object.freeze({ file: "world-fortress.glb",    label: "Ледяной мир-крепость (бастионы и орбитальные батареи)" }),
  "world-ice":         Object.freeze({ file: "world-ice.glb",         label: "Ледяная луна / замёрзший мёртвый мир (разломы и руины)" }),
  "world-desert":      Object.freeze({ file: "world-desert.glb",      label: "Пустошный / индустриальный мир (бастионы и орбитальный лом)" }),
  "gasgiant-ringed":   Object.freeze({ file: "gasgiant-ringed.glb",   label: "Газовый гигант с кольцами и станцией-сборщиком" }),
  "star-binary":       Object.freeze({ file: "star-binary.glb",       label: "Двойная звезда с поясом обломков" }),
  "fortress-naval":    Object.freeze({ file: "fortress-naval.glb",    label: "Звёздная крепость класса «Рамилиес»" }),
  "citadel-navigator": Object.freeze({ file: "citadel-navigator.glb", label: "Цитадель Дома Навигаторов" }),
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
  // I. Рубеж Арктурия
  "Станция «Сумеречный Крюк»":    "outpost-asteroid",  // twilight_den
  "Схрон «Восьмой Коготь»":       "outpost-asteroid",  // legacy alias for twilight_den
  "Нокс-IV":                      "world-ice",         // twilight_den
  "Умбра-Прайм":                  "gasgiant-ringed",   // twilight_den
  "Тень Клыка":                   "world-tomb",         // twilight_den
  "Пепельный Порог":              "world-penal",       // navigator_eye
  "Башня Влавствующих":           "citadel-navigator", // navigator_eye
  "Каллиста":                     "world-ocean",       // navigator_eye
  "Борей":                        "gasgiant-ringed",   // navigator_eye
  "Кровопад":                     "world-desert",      // thramas_wedge
  "Пепельный Предел":             "world-ice",         // thramas_wedge
  "Кладбище «Меча и Когтя»":      "cruiser-wreck",     // thramas_wedge (derelict, masked when unscouted)
  "Дозор Калибана":               "fortress-naval",    // thramas_wedge (station, masked when unscouted)
  "Титан-IX":                     "gasgiant-ringed",   // thramas_wedge
  "Бастион Арктурия":             "world-fortress",    // gloomdale
  "Шлак-2":                       "world-penal",       // gloomdale
  "Порт-Сторож":                  "fortress-naval",    // gloomdale
  "Аквилон-IV":                   "world-ice",         // gloomdale
  "Осколок-VIII":                 "world-ice",         // curze_crypt (GM-hidden vault)
  "«Ночной Плач»":                "cruiser-wreck",     // curze_crypt (derelict, masked)
  "Тихий Саван":                  "gasgiant-ringed",   // curze_crypt (GM-hidden)
  "Бастион Ночи":                 "bastion-defense",   // curze_crypt (GM-hidden)
  // II. Марка Рэнос
  "Рэнос I":                      "world-penal",       // renos
  "Рэнос Прайм":                  "world-hive",        // renos
  "Зайрокс-Луна":                 "world-desert",      // renos
  "Кольцо Десятины":              "dock-void",         // renos
  "Рэнос-V":                      "gasgiant-ringed",   // renos
  "Венец Аквилы":                 "world-shrine",      // aquila_crown
  "Нива Праведных":               "world-agri",        // aquila_crown
  "Колокол Веры":                 "citadel-navigator", // aquila_crown
  "Осанна":                       "gasgiant-ringed",   // aquila_crown
  "«Свет Мучеников»":             "cruiser-wreck",     // aquila_crown (derelict, masked)
  "Жатва Севера":                 "world-agri",        // northern_harvest
  "Фактория «Золотой Якорь»":    "dock-void",         // northern_harvest
  "Вердант-III":                  "world-ocean",       // northern_harvest
  "Сеятель-IV":                   "gasgiant-ringed",   // northern_harvest
  "Кандалы Валдрана":             "world-penal",       // valdran_chains
  "Серный Котёл":                 "world-desert",      // valdran_chains
  "Ордонанс-Бастион Валдрана":    "bastion-defense",   // valdran_chains
  "Причал Безликих":              "outpost-asteroid",  // valdran_chains (masked when unscouted)
  "Сепулькрум-IX":                "world-tomb",        // condemned_ix
  "Пепелище-IX":                  "world-desert",      // condemned_ix
  "Авто-маяк Инквизиции":         "buoy-border",       // condemned_ix
  // III. Пепельные Кузни
  "Шлак-I":                       "world-penal",       // ferrum_noctis
  "Феррум-Ноктис":                "world-forge",       // ferrum_noctis
  "Кольцо Железного Обета":       "dock-void",         // ferrum_noctis
  "Звёздный Форт Карна":          "bastion-defense",   // ferrum_noctis
  "Тигель-IV":                    "gasgiant-ringed",   // ferrum_noctis
  "Вулкан-III":                   "world-penal",       // tartarus_crucible
  "Копоть":                       "world-forge",       // tartarus_crucible
  "Рудовоз-7":                    "dock-void",         // tartarus_crucible
  "Вольная Верфь «Остов Титана»": "dock-void",         // reach_shipyard
  "Порт-Сумрак":                  "world-desert",      // reach_shipyard
  "Хлад-II":                      "world-ice",         // reach_shipyard
  "«Гнев Сегментума»":            "cruiser-wreck",     // reach_shipyard (derelict, masked)
  "Виридис-Гниль":                "world-plague",      // plague_cradle (GM-hidden)
  "«Колыбель Слизи»":             "outpost-asteroid",  // plague_cradle (masked)
  "Гнилой Пузырь":                "gasgiant-ringed",   // plague_cradle (GM-hidden)
  "«Моровой Ковчег»":             "cruiser-wreck",     // plague_cradle (derelict, masked)
  "Новый Горизонт":               "world-ocean",       // eastern_beacon
  "Восточный Маяк-III":           "buoy-border",       // eastern_beacon
  "Пост «Шёлковый Путь»":         "citadel-navigator", // eastern_beacon (masked)
  "Крайний Рубеж":                "world-ice",         // eastern_beacon
  // IV. Кромка Упырей
  "Пепельный Осколок":            "world-desert",      // maw_of_silence
  "Мёртвый Саван":                "world-ice",         // maw_of_silence
  "Хронометр Тёмной Эры":         "buoy-border",       // maw_of_silence (masked)
  "Костяной Причал":              "outpost-asteroid",  // bone_berth
  "Ржавчина":                     "world-desert",      // bone_berth
  "Мамонт":                       "gasgiant-ringed",   // bone_berth
  "Шпиль Чёрной Слезы":           "gate-webway",       // shadow_gate (masked)
  "Арена Мёртвого Света":         "world-tomb",        // shadow_gate
  "Тень Комморры":                "world-ice",         // shadow_gate
  "Бастион Освежёванных":         "bastion-defense",   // shadow_gate
  "Железный Клык":                "world-desert",      // dusk_shard
  "Орочья Наковальня":            "world-penal",       // dusk_shard
  "База Меков «Громыхало»":       "outpost-asteroid",  // dusk_shard
  "Монолиты Упырей":              "world-ice"          // dusk_shard (masked)
});

export const SILENCE_REACH_MODEL_BY_KEY = Object.freeze({
  twilight_den:      "outpost-asteroid",
  navigator_eye:     "citadel-navigator",
  thramas_wedge:     "star-binary",
  gloomdale:         "world-fortress",
  curze_crypt:       "world-ice",
  renos:             "world-hive",
  aquila_crown:      "world-shrine",
  northern_harvest:  "world-agri",
  valdran_chains:    "world-penal",
  condemned_ix:      "buoy-border",
  ferrum_noctis:     "world-forge",
  tartarus_crucible: "world-penal",
  reach_shipyard:    "dock-void",
  plague_cradle:     "world-plague",
  eastern_beacon:    "world-ocean",
  maw_of_silence:    null,
  bone_berth:        "outpost-asteroid",
  shadow_gate:       null,
  dusk_shard:        "star-binary"
});

export const ROLE_MODEL_FALLBACK = Object.freeze({
  hive:     "world-hive",
  forge:    "world-forge",
  shrine:   "world-shrine",
  agri:     "world-agri",
  fortress: "world-fortress",
  beacon:   "citadel-navigator",
  shipyard: "dock-void",
  pirate:   "outpost-asteroid",
  chaos:    "world-plague"
});

/** Модели планет, допускающие подмену главного мира в 3D-оррерии системы. */
export const PLANETARY_SECTOR_MODELS = new Set([
  "world-hive", "world-forge", "world-tomb", "world-shrine",
  "world-agri", "world-ocean", "world-penal", "world-plague",
  "world-fortress", "world-ice", "world-desert", "gasgiant-ringed"
]);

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
 * Определяет ID 3D-модели сектора для звёздной системы / узла на карте.
 * Приоритет:
 *   1. Если это обзорный галактический атлас (`A.visual.galacticOverlay`) → null.
 *   2. Явный флаг актёра `flags.warhammer-dbc.sectorModel` ("none" → null).
 *   3. Fallback по роли системы (`ROLE_MODEL_FALLBACK`).
 */
export function resolveSectorModelId(s, A = null) {
  if (!s || A?.visual?.galacticOverlay) return null;
  const flag = readExplicitSectorModelFlag(s);
  if (flag === "none") return null;
  if (flag && SECTOR_MODEL_IDS[flag]) return flag;
  const role = String(s.role || "").trim();
  if (role && ROLE_MODEL_FALLBACK[role]) return ROLE_MODEL_FALLBACK[role];
  return null;
}

/** Определяет явный ID 3D-модели сектора для конкретного небесного тела (`flags.warhammer-dbc.sectorModel`). Звёзды не заменяются. */
export function resolveBodySectorModelId(body) {
  if (!body || typeof body !== "object") return null;
  if ((body.system?.bodyType || body.bodyType) === "star") return null;
  const flag = readExplicitSectorModelFlag(body, { unwrapActor: false });
  if (!flag || flag === "none") return null;
  return SECTOR_MODEL_IDS[flag] ? flag : null;
}

const RAIDER_SHIP_RE = /ноч|полумрак|хаос|рейдер|корсар|пират|пожират|кров|чум|варп|ерет|night|chaos|raider|corsair/i;

/** Определяет ID 3D-модели флагмана флота (`ship-raider` или `ship-imperial`, либо явный флаг актёра). */
export function resolveShipModelId(ship) {
  if (!ship || typeof ship !== "object") return "ship-imperial";
  const flag = readExplicitSectorModelFlag(ship);
  if (flag === "none") return null;
  if (flag && SECTOR_MODEL_IDS[flag]) return flag;
  if (ship.rel === "enemy") return "ship-raider";
  const meta = `${ship.name || ""} ${ship.actor?.system?.shipClass || ""} ${ship.actor?.system?.faction || ""}`;
  if (RAIDER_SHIP_RE.test(meta)) return "ship-raider";
  const cls = typeof document !== "undefined" ? document.documentElement?.classList : null;
  if (ship.rel === "player" && cls && (cls.contains("wh-theme-night") || cls.contains("wh-theme-chaos"))) {
    return "ship-raider";
  }
  return "ship-imperial";
}
