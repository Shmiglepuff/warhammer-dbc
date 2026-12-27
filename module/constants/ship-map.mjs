// module/constants/ship-map.mjs
// ════════════════════════════════════════════════════════════════════════
//  Интерактивная карта корабля (режим группы Нексуса Сцен):
//   • каталог встроенных 90°-профилей корпусов;
//   • нормализация конфигурации shipMap и Секторов-хабов (nodes);
//   • формулы дистанции и примерного времени перемещения между отсеками;
//   • эвристика умной авторасстановки сцен по палубам и секторам.
//  Чистый ES-модуль без жёсткой привязки к Foundry globals (покрыт unit-тестами).
// ════════════════════════════════════════════════════════════════════════

const PROFILES_BASE = "systems/warhammer-dbc/assets/ships/profiles";

/** Встроенные 90° ортографические профили корпусов кораблей. */
export const SHIP_MAP_HULLS = Object.freeze([
  Object.freeze({
    id: "tyrant-nl",
    label: "Крейсер «Тиран» (Повелители Ночи)",
    cls: "Крейсер",
    lengthKm: 5.1,
    heightKm: 0.85,
    img: `${PROFILES_BASE}/tyrant-nl.webp`
  }),
  Object.freeze({
    id: "imperial-cruiser",
    label: "Имперский крейсер («Лунный» / «Марс»)",
    cls: "Крейсер",
    lengthKm: 5.0,
    heightKm: 0.85,
    img: `${PROFILES_BASE}/imperial-cruiser.webp`
  }),
  Object.freeze({
    id: "chaos-cruiser",
    label: "Крейсер Хаоса («Убийца» / «Бойня»)",
    cls: "Крейсер",
    lengthKm: 4.9,
    heightKm: 0.80,
    img: `${PROFILES_BASE}/chaos-cruiser.webp`
  }),
  Object.freeze({
    id: "rogue-trader",
    label: "Флагман / Галион Вольного Торговца",
    cls: "Лёгкий крейсер",
    lengthKm: 4.2,
    heightKm: 0.75,
    img: `${PROFILES_BASE}/rogue-trader.webp`
  }),
  Object.freeze({
    id: "grand-battleship",
    label: "Линкор / Боевая баржа",
    cls: "Линкор",
    lengthKm: 8.5,
    heightKm: 1.40,
    img: `${PROFILES_BASE}/grand-battleship.webp`
  }),
  Object.freeze({
    id: "aeldari-drukhari",
    label: "Рейдер Аэльдари / Друкхари",
    cls: "Корсар",
    lengthKm: 3.2,
    heightKm: 0.55,
    img: `${PROFILES_BASE}/aeldari-drukhari.webp`
  }),
  Object.freeze({
    id: "schematic",
    label: "Тактический ауспекс-срез (векторный)",
    cls: "Схема",
    lengthKm: 5.1,
    heightKm: 0.85,
    img: ""
  }),
  Object.freeze({
    id: "custom",
    label: "Свой файл корпуса (FilePicker)",
    cls: "Свой",
    lengthKm: 5.1,
    heightKm: 0.85,
    img: ""
  })
]);

const HULL_MAP = new Map(SHIP_MAP_HULLS.map(h => [h.id, h]));

export function getShipMapHull(id) {
  return HULL_MAP.get(id) || HULL_MAP.get("tyrant-nl");
}

/** Профили скорости передвижения по кораблю. */
export const SHIP_MAP_SPEEDS = Object.freeze({
  mortal:   Object.freeze({ key: "mortal",   label: "Смертный пешком",    short: "Смертный", kmh: 4.0,  liftMin: 4.0, approachMin: 0, icon: "fa-person-walking" }),
  astartes: Object.freeze({ key: "astartes", label: "Астартес / марш",    short: "Астартес", kmh: 7.5,  liftMin: 2.5, approachMin: 0, icon: "fa-shield-halved" }),
  transit:  Object.freeze({ key: "transit",  label: "Маглев / турболифт", short: "Маглев",   kmh: 26.0, liftMin: 1.5, approachMin: 3.0, icon: "fa-train-subway" }),
  stealth:  Object.freeze({ key: "stealth",  label: "Скрытно / техходами",short: "Скрытно",  kmh: 2.2,  liftMin: 6.0, approachMin: 1.0, icon: "fa-user-secret" })
});

export const SHIP_MAP_SPEED_ORDER = Object.freeze(["mortal", "astartes", "transit", "stealth"]);

/** Режимы тревоги корабля (влияют на время прохода через переборки и работу лифтов). */
export const SHIP_MAP_ALERTS = Object.freeze({
  normal:    Object.freeze({ key: "normal",    label: "Штатный режим",         short: "Штатный",      mult: 1.0, disableTransit: false }),
  alert:     Object.freeze({ key: "alert",     label: "Боевая тревога",        short: "Тревога ×1.8", mult: 1.8, disableTransit: false }),
  emergency: Object.freeze({ key: "emergency", label: "Аварийный (без лифтов)",short: "Авария ×2.5",  mult: 2.5, disableTransit: true })
});

export const SHIP_MAP_ALERT_ORDER = Object.freeze(["normal", "alert", "emergency"]);

/** Палитра акцентов ярусов палуб по умолчанию. */
export const SHIP_MAP_DECK_COLORS = Object.freeze([
  "#58c7ff", // Ярус 0 — Верхние палубы / надстройка
  "#5ee39a", // Ярус 1 — Средние палубы / мидель
  "#ef6c5d", // Ярус 2 — Нижние палубы / киль
  "#e4b85e", // Ярус 3+
  "#b78bfa",
  "#5ce1d6"
]);

export function deckColorForTier(tier = 1) {
  const idx = Math.max(0, Math.round(Number(tier) || 0)) % SHIP_MAP_DECK_COLORS.length;
  return SHIP_MAP_DECK_COLORS[idx];
}

/** Определяет ярус палубы (0 = верхние, 1 = средние, 2 = нижние) по названию подгруппы. */
export function inferDeckTier(name = "", fallbackIndex = 1) {
  const s = String(name || "").toLowerCase();
  if (/(верх|шпил|мостик|надстро|команд|капитан|upper|spire|bridge)/i.test(s)) return 0;
  if (/(средн|мидел|основн|боев|mid|main)/i.test(s)) return 1;
  if (/(нижн|трюм|кил|подпалуб|брюх|lower|bilge|keel)/i.test(s)) return 2;
  return Math.max(0, Math.min(3, Number(fallbackIndex) || 0));
}

function clamp(v, lo, hi, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, n));
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

export function defaultShipMap() {
  return {
    hullPreset: "tyrant-nl",
    customImg: "",
    shipActorId: "",
    lengthKm: 5.1,
    heightKm: 0.85,
    corridorFactor: 1.25,
    alertMode: "normal",
    defaultSpeed: "astartes",
    showGrid: true,
    showLabels: false,
    announceTravel: false,
    nodes: []
  };
}

export function normalizeShipMapNode(raw, idx = 0) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || "").trim() || `node_${idx + 1}`;
  const seen = new Set();
  const sceneIds = [];
  for (const sid of (Array.isArray(raw.sceneIds) ? raw.sceneIds : [])) {
    const s = String(sid || "").trim();
    if (s && !seen.has(s)) { seen.add(s); sceneIds.push(s); }
  }
  const x = round1(clamp(raw.x, 2, 98, 50));
  const y = round1(clamp(raw.y, 4, 96, 50));
  return {
    id,
    name: String(raw.name || "").trim(),
    deckSubId: String(raw.deckSubId || "").trim(),
    x,
    y,
    labelAbove: typeof raw.labelAbove === "boolean" ? raw.labelAbove : y < 38,
    sceneIds
  };
}

export function normalizeShipMap(raw) {
  const def = defaultShipMap();
  if (!raw || typeof raw !== "object") return def;
  const hullPreset = HULL_MAP.has(raw.hullPreset) ? raw.hullPreset : def.hullPreset;
  const hull = getShipMapHull(hullPreset);
  const usedScenes = new Set();
  const usedIds = new Set();
  const nodes = [];
  for (const [i, item] of (Array.isArray(raw.nodes) ? raw.nodes : []).entries()) {
    const n = normalizeShipMapNode(item, i);
    if (!n) continue;
    // Каждая сцена может входить только в один узел на карте.
    n.sceneIds = n.sceneIds.filter(sid => {
      if (usedScenes.has(sid)) return false;
      usedScenes.add(sid);
      return true;
    });
    if (!n.sceneIds.length) continue;
    let uid = n.id;
    let k = 2;
    while (usedIds.has(uid)) uid = `${n.id}_${k++}`;
    n.id = uid;
    usedIds.add(uid);
    nodes.push(n);
  }
  return {
    hullPreset,
    customImg: String(raw.customImg || "").trim(),
    shipActorId: String(raw.shipActorId || "").trim(),
    lengthKm: round1(clamp(raw.lengthKm, 0.2, 50, hull.lengthKm)),
    heightKm: round1(clamp(raw.heightKm, 0.05, 10, hull.heightKm)),
    corridorFactor: Math.round(clamp(raw.corridorFactor, 1.0, 2.5, def.corridorFactor) * 100) / 100,
    alertMode: SHIP_MAP_ALERTS[raw.alertMode] ? raw.alertMode : def.alertMode,
    defaultSpeed: SHIP_MAP_SPEEDS[raw.defaultSpeed] ? raw.defaultSpeed : def.defaultSpeed,
    showGrid: raw.showGrid !== false,
    showLabels: Boolean(raw.showLabels),
    announceTravel: Boolean(raw.announceTravel),
    nodes
  };
}

/** Возвращает путь к изображению корпуса (или "" для векторного тактического среза). */
export function resolveShipMapImage(shipMap) {
  const sm = normalizeShipMap(shipMap);
  if (sm.hullPreset === "schematic") return "";
  if (sm.hullPreset === "custom") return sm.customImg || "";
  return getShipMapHull(sm.hullPreset)?.img || "";
}

/** Форматирует время в минутах («~14 мин», «~1 ч 15 мин»). */
export function formatTransitMinutes(mins) {
  const m = Math.max(1, Math.round(Number(mins) || 1));
  if (m < 60) return `~${m} мин`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `~${h} ч ${rem} мин` : `~${h} ч`;
}

/** Форматирует перепад палуб/ярусов. */
export function formatTierDelta(delta) {
  const d = Math.round(Number(delta) || 0);
  if (d === 0) return "та же палуба";
  const abs = Math.abs(d);
  const word = abs === 1 ? "ярус" : (abs < 5 ? "яруса" : "ярусов");
  return `${abs} ${word} ${d > 0 ? "вниз" : "вверх"}`;
}

/**
 * Определяет ярус (0/1/2/…) узла по его подгруппе (deckSubId) или по координате Y.
 */
export function resolveNodeDeckTier(node, subgroups = []) {
  if (node?.deckSubId) {
    const idx = subgroups.findIndex(s => s.id === node.deckSubId);
    if (idx >= 0) {
      const sub = subgroups[idx];
      return Number.isFinite(Number(sub.deckTier)) ? Number(sub.deckTier) : inferDeckTier(sub.name, idx);
    }
  }
  const y = Number(node?.y) || 50;
  if (y < 39) return 0;
  if (y < 57) return 1;
  return 2;
}

/**
 * Рассчитывает расстояние и примерное время перемещения между двумя сценами на карте корабля.
 * Возвращает null, если сцены совпадают или одна из них не размещена на карте.
 */
export function computeShipTransit(shipMapRaw, subgroups = [], fromSceneId, toSceneId, opts = {}) {
  if (!fromSceneId || !toSceneId || fromSceneId === toSceneId) return null;
  const sm = normalizeShipMap(shipMapRaw);
  const na = sm.nodes.find(n => n.sceneIds.includes(fromSceneId));
  const nb = sm.nodes.find(n => n.sceneIds.includes(toSceneId));
  if (!na || !nb) return null;

  const speedKey = SHIP_MAP_SPEEDS[opts.speed] ? opts.speed : sm.defaultSpeed;
  const alertKey = SHIP_MAP_ALERTS[opts.alert] ? opts.alert : sm.alertMode;
  const alert = SHIP_MAP_ALERTS[alertKey];

  if (na.id === nb.id) {
    const mins = Math.max(1, Math.round(2 * alert.mult));
    return {
      sameSector: true,
      fromNodeId: na.id,
      toNodeId: nb.id,
      distKm: 0.08,
      distText: "рядом",
      tierDelta: 0,
      tierText: "внутри сектора",
      minutes: mins,
      timeText: formatTransitMinutes(mins),
      speedKey,
      speedLabel: SHIP_MAP_SPEEDS[speedKey].short,
      alertKey,
      alertLabel: alert.label,
      transitDisabled: false
    };
  }

  const transitDisabled = Boolean(alert.disableTransit && speedKey === "transit");
  const effSpeed = SHIP_MAP_SPEEDS[transitDisabled ? "mortal" : speedKey];
  const dxKm = (Math.abs(nb.x - na.x) / 100) * sm.lengthKm * sm.corridorFactor;
  const dyKm = (Math.abs(nb.y - na.y) / 100) * sm.heightKm * 0.45;
  const distKm = Math.max(0.1, Math.round((dxKm + dyKm) * 100) / 100);

  const tierA = resolveNodeDeckTier(na, subgroups);
  const tierB = resolveNodeDeckTier(nb, subgroups);
  const tierDelta = tierB - tierA;

  const rawMin = (distKm / effSpeed.kmh) * 60 + Math.abs(tierDelta) * effSpeed.liftMin + effSpeed.approachMin;
  const minutes = Math.max(1, Math.round(rawMin * alert.mult));

  return {
    sameSector: false,
    fromNodeId: na.id,
    toNodeId: nb.id,
    distKm,
    distText: `${distKm.toFixed(1)} км`,
    tierDelta,
    tierText: formatTierDelta(tierDelta),
    minutes,
    timeText: formatTransitMinutes(minutes),
    speedKey,
    speedLabel: effSpeed.short,
    alertKey,
    alertLabel: alert.label,
    transitDisabled
  };
}

/** Оценивает длину корабля (в км) по установленному узлу корпуса у актёра типа ship. */
export function inferShipLengthFromActor(actor) {
  if (!actor) return null;
  const items = Array.isArray(actor.items) ? actor.items : [...(actor.items?.values?.() ?? [])];
  const hull = items.find(i => i?.type === "component" && !i.system?.stored && i.system?.kind === "hull");
  const text = `${hull?.name || ""} ${hull?.system?.hull?.shipClass || ""} ${actor.name || ""}`.toLowerCase();
  if (/(линкор|баржа|battleship|gloriana|barge)/i.test(text)) return { lengthKm: 8.5, heightKm: 1.4, hullPreset: "grand-battleship" };
  if (/(гранд|тяж[её]л.*крейс|линейн|grand|battlecruiser)/i.test(text)) return { lengthKm: 7.2, heightKm: 1.15, hullPreset: "grand-battleship" };
  if (/(некрон|гробниц|tomb|cairn|scythe)/i.test(text)) return { lengthKm: 6.0, heightKm: 1.1, hullPreset: "schematic" };
  if (/(эльдар|друкхар|корсар|aeldari|drukhari|eclipse)/i.test(text)) return { lengthKm: 3.2, heightKm: 0.55, hullPreset: "aeldari-drukhari" };
  if (/(тиран|полумрак|ноч|tyrant)/i.test(text)) return { lengthKm: 5.1, heightKm: 0.85, hullPreset: "tyrant-nl" };
  if (/(убийц|бойн|хаос|slaughter|murder|carnage|devastation)/i.test(text)) return { lengthKm: 4.9, heightKm: 0.8, hullPreset: "chaos-cruiser" };
  if (/(галион|торгов|вольно|galleon|conquest)/i.test(text)) return { lengthKm: 4.2, heightKm: 0.75, hullPreset: "rogue-trader" };
  if (/(л[её]гк.*крейс|light cruiser|dauntless)/i.test(text)) return { lengthKm: 3.8, heightKm: 0.65, hullPreset: "rogue-trader" };
  if (/(фрегат|эсмин|рейдер|транспорт|корвет|frigate|destroyer|raider|transport)/i.test(text)) return { lengthKm: 1.6, heightKm: 0.35, hullPreset: "imperial-cruiser" };
  if (/(крейс|лунн|марс|диктатор|cruiser|lunar|mars)/i.test(text)) return { lengthKm: 5.0, heightKm: 0.85, hullPreset: "imperial-cruiser" };
  return { lengthKm: 5.1, heightKm: 0.85, hullPreset: "tyrant-nl" };
}

// ── Умная авторасстановка неразмещённых сцен по палубам и Секторам-хабам ───
const AUTO_BUCKETS = Object.freeze([
  { key: "bridge",  re: /(мостик|планиров|стратег|каюта\s+капитан|капитанск|команд|bridge|command)/i, name: "Цитадель Мостика", x: 70.0, y: 26.5, tier: 0 },
  { key: "occulum", re: /(оккулум|навигатор|астропат|шпил|ауспекс|сканер|occulum|navigator|astropath)/i, name: "Оккулум Навигатора", x: 48.0, y: 27.5, tier: 0 },
  { key: "upcor",   re: /(коридор.*верх|верхн.*коридор|хребет)/i, name: "Верхний хребет", x: 59.0, y: 34.0, tier: 0 },
  { key: "board",   re: /(абордаж|штурм|торпед|носов|лэнс|орудийн|каземат|boarding|torpedo|prow)/i, name: "Штурмовая палуба", x: 24.5, y: 50.0, tier: 1 },
  { key: "forge",   re: /(мануфактор|кузн|хранилищ|пси-защ|арсенал|оружейн|manufactorum|vault|armoury)/i, name: "Мануфакторум и Сейф", x: 34.5, y: 52.0, tier: 1 },
  { key: "arena",   re: /(тренир|арен|зал\s+бо|training|duel)/i, name: "Тренировочный зал", x: 44.5, y: 51.5, tier: 1 },
  { key: "hangar",  re: /(ангар|шлюз|коридор.*средн|средн.*коридор|магистрал|трамва|hangar|bay)/i, name: "Ангар и магистраль", x: 54.5, y: 51.5, tier: 1 },
  { key: "cells",   re: /(каюта|кель|жилые\s+астартес|квартал\s+офиц|cabin|quarter|cell)/i, name: "Кельи Астартес", x: 67.0, y: 45.0, tier: 1, excludeRe: /(капитан|рабск)/i },
  { key: "med",     re: /(апотекар|медикар|хирург|лазарет|apothecar|medicae)/i, name: "Медицинский блок", x: 74.5, y: 54.0, tier: 1 },
  { key: "gellar",  re: /(геллер|щит|пустотн|gellar|void\s*shield)/i, name: "Поле Геллера", x: 79.5, y: 42.0, tier: 1 },
  { key: "warp",    re: /(варп|реактор|warp)/i, name: "Варп-Реактор", x: 84.5, y: 50.5, tier: 1 },
  { key: "engine",  re: /(энжинариум|плазмен|двигател|машинн|enginarium|plasma|drive)/i, name: "Энжинариум", x: 89.5, y: 53.0, tier: 2 },
  { key: "press",   re: /(набранн|насильн|рекрут|press)/i, name: "Отсеки набранных", x: 37.0, y: 63.0, tier: 2 },
  { key: "lab",     re: /(гемункул|лаборатор|пыточ|карцер|кричащ|haemonc|lab|prison|cellblock)/i, name: "Закрытые камеры", x: 47.5, y: 62.5, tier: 2 },
  { key: "bilge",   re: /(нижн|рабск|трюм|жизнеобес|крыс|склад|bilge|lower|cargo|slave)/i, name: "Жилые трюмы", x: 57.5, y: 64.0, tier: 2 },
  { key: "shrine",  re: /(храм|святилищ|часовн|алтар|духа\s+ночи|shrine|chapel|temple)/i, name: "Храм Духа Ночи", x: 74.2, y: 76.5, tier: 2 }
]);

/**
 * Автоматически раскладывает все ещё не размещённые сцены группы на карте корабля,
 * группируя смежные комнаты (мостик, каюты, медблок, трюмы) в Сектора-хабы без наложений.
 * @param {object} group - объект группы из sceneGroups
 * @param {Map<string, {id:string, name:string}>|Record<string, {id:string, name:string}>} sceneLookup
 * @param {() => string} [idGen]
 * @returns {{ nodes: Array<object>, placedCount: number }}
 */
export function autoPlaceShipNodes(group, sceneLookup, idGen = () => `n_${Math.random().toString(36).slice(2, 9)}`) {
  const sm = normalizeShipMap(group?.shipMap);
  const subs = Array.isArray(group?.subgroups) ? group.subgroups : [];
  const subByScene = new Map();
  for (const [idx, sb] of subs.entries()) {
    const tier = Number.isFinite(Number(sb.deckTier)) ? Number(sb.deckTier) : inferDeckTier(sb.name, idx);
    for (const sid of (sb.sceneIds || [])) subByScene.set(sid, { subId: sb.id, tier });
  }
  const subByTier = new Map();
  for (const [idx, sb] of subs.entries()) {
    const tier = Number.isFinite(Number(sb.deckTier)) ? Number(sb.deckTier) : inferDeckTier(sb.name, idx);
    if (!subByTier.has(tier)) subByTier.set(tier, sb.id);
  }

  const getScene = (sid) => (sceneLookup instanceof Map ? sceneLookup.get(sid) : sceneLookup?.[sid]) || null;
  const nodes = sm.nodes.map(n => ({ ...n, sceneIds: [...n.sceneIds] }));
  const alreadyPlaced = new Set(nodes.flatMap(n => n.sceneIds));
  const unplaced = (group?.sceneIds || []).filter(sid => !alreadyPlaced.has(sid) && getScene(sid));
  if (!unplaced.length) return { nodes, placedCount: 0 };

  // Индекс существующих узлов по имени (для долива в уже созданные сектора)
  const byBucket = new Map();
  const findBucket = (name) => AUTO_BUCKETS.find(b => b.re.test(name) && (!b.excludeRe || !b.excludeRe.test(name))) || null;

  const fallbackQueue = [];
  let placedCount = 0;

  for (const sid of unplaced) {
    const sc = getScene(sid);
    const sName = String(sc?.name || sid);
    // Исключаем внешнюю «общую» картинку самого корабля из внутренней карты, если её имя содержит «вид»
    if (/(?:^|[\s\-–—(«"'])(?:вид|снаружи|exterior)(?:$|[\s.,\-–—)»"'])/i.test(sName)) continue;

    const bucket = findBucket(sName);
    const subInfo = subByScene.get(sid);
    if (bucket) {
      let node = byBucket.get(bucket.key)
        || nodes.find(n => n.name.toLowerCase() === bucket.name.toLowerCase()
          || (Math.abs(n.x - bucket.x) < 4 && Math.abs(n.y - bucket.y) < 4));
      if (!node) {
        node = {
          id: idGen(),
          name: bucket.name,
          deckSubId: subInfo?.subId || subByTier.get(bucket.tier) || "",
          x: bucket.x,
          y: bucket.y,
          labelAbove: bucket.y < 38,
          sceneIds: []
        };
        nodes.push(node);
      }
      byBucket.set(bucket.key, node);
      if (!node.sceneIds.includes(sid)) {
        node.sceneIds.push(sid);
        placedCount++;
      }
    } else {
      fallbackQueue.push({ sid, name: sName, subInfo });
    }
  }

  // Если в сгруппированном узле осталась ровно 1 сцена — даём узлу имя самой сцены (аккуратнее, чем «Медицинский блок» для одного Апотекариона).
  for (const node of byBucket.values()) {
    if (node.sceneIds.length === 1) {
      const only = getScene(node.sceneIds[0]);
      if (only?.name) node.name = only.name;
    }
  }

  // Раскладываем оставшиеся нераспознанные сцены ровными рядами по их палубе без наложения на существующие узлы.
  const yForTier = (t) => (t === 0 ? 31.5 : t === 2 ? 62.0 : 49.0);
  for (const item of fallbackQueue) {
    const tier = item.subInfo?.tier ?? 1;
    const baseY = yForTier(tier);
    let x = 28;
    let y = baseY;
    for (let attempt = 0; attempt < 24; attempt++) {
      const candX = 24 + ((attempt * 9.5) % 66);
      const candY = baseY + (attempt >= 8 ? (attempt % 2 ? 4.5 : -4.5) : 0);
      const busy = nodes.some(n => Math.hypot(n.x - candX, (n.y - candY) * 1.4) < 7.5);
      if (!busy) { x = round1(candX); y = round1(candY); break; }
    }
    nodes.push({
      id: idGen(),
      name: item.name,
      deckSubId: item.subInfo?.subId || "",
      x,
      y,
      labelAbove: y < 38,
      sceneIds: [item.sid]
    });
    placedCount++;
  }

  return { nodes, placedCount };
}
