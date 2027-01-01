// ════════════════════════════════════════════════════════════════════════
//  КАРТОГРАФ СЕКТОРА — константы, клиентское состояние и хранилище атласа.
// ════════════════════════════════════════════════════════════════════════

import { getCampaignModeDef } from "../../constants/campaign-modes.mjs";
import {
  W, H, MIN_W, MAX_W, MIN_H, MAX_H, CANVAS_PRESETS, PRIMARY_ID,
  atlasSize, fitViewRect, maxZoomW, distScale, blankAtlas,
  listAtlasEntries, resolveActiveAtlasId, readAtlasFromEnvelope,
  writeAtlasIntoEnvelope, createAtlasInEnvelope, deleteAtlasFromEnvelope,
  setPrimaryAtlasInEnvelope, placedElsewhereSet, findAtlasIdForShip,
  findAtlasIdForSystem, findSystemFlagAcrossAtlases, dedupeShipAcrossAtlases,
  mergeRoutesAndShips, purgeActorFromEnvelope, resizeAtlasData
} from "./atlas-store.mjs";

export {
  W, H, MIN_W, MAX_W, MIN_H, MAX_H, CANVAS_PRESETS, PRIMARY_ID,
  atlasSize, fitViewRect, maxZoomW, distScale, blankAtlas,
  listAtlasEntries, readAtlasFromEnvelope, placedElsewhereSet,
  findAtlasIdForShip, findAtlasIdForSystem, findSystemFlagAcrossAtlases,
  mergeRoutesAndShips, resizeAtlasData
};

export const NS = "warhammer-dbc";
export const KEY = "sectorAtlas";
export const EL_ID = "wh-sector";

// ── Палитра «имперской картографии»: выцветшие, тяжёлые цвета ───────────
export const STAR_COLOR = {
  yellowDwarf: "#e9c46a", orangeDwarf: "#e09a52", redDwarf: "#c8553d", whiteStar: "#e8eef8", blueWhiteStar: "#b7dafa", yellowWhiteStar: "#ffedbb",
  blueGiant: "#7ab8f0", redGiant: "#d04c2c", supergiant: "#f6e2a6", whiteDwarf: "#d9e4f2",
  neutronStar: "#82d4ee", pulsar: "#74dcf2", blackHole: "#e69a42",
  whiteHole: "#eef8ff", redHole: "#ff3348", greenStar: "#38f08c", violetStar: "#c062ff",
  darkStar: "#8c96c6", magnetar: "#5ca6ff", prismaticStar: "#7cf2e2", wolfRayet: "#3ce8e4",
  flareStar: "#e07828", protostar: "#d472a8", variable: "#dfb466"
};

export const FACTION = {
  imperium:    { label: "Империум",           color: "#c9a85c" },
  mechanicus:  { label: "Адептус Механикус",  color: "#a8392c" },
  astartes:    { label: "Адептус Астартес",   color: "#7e93ad" },
  rogueTrader: { label: "Вольные Торговцы",   color: "#c58b2b" },
  humans:      { label: "Люди вне Империума", color: "#5f8f86" },
  xenos:       { label: "Ксеносы",            color: "#6f8f3f" },
  pirates:     { label: "Пираты",             color: "#a8662b" },
  heretics:    { label: "Хаос",               color: "#8e1b24" }
};

// Субсекторы — тусклые «чернильные» тона.
export const PALETTE = [
  "#9c8a5a", "#6f8a7a", "#7a6a8e", "#8e5a4a", "#5f7a8e",
  "#8a7a3e", "#6e4a5e", "#5a6e4a", "#8e6a3a", "#4e6a6e"
];

export const ZONE_PALETTE = [
  { hex: "#d4a84f", label: "Золото Протектората" },
  { hex: "#2fa874", label: "Изумруд дома" },
  { hex: "#4d82c8", label: "Кобальт ордена" },
  { hex: "#c9be9c", label: "Кость Экклезиархии" },
  { hex: "#9844e8", label: "Фиолет Имматериума" },
  { hex: "#d6366e", label: "Багровый Цикатрикс" },
  { hex: "#3aa4d8", label: "Ионная лазурь" },
  { hex: "#58b848", label: "Изумруд ксеносов" },
  { hex: "#c8242e", label: "Кровь Кхорна" },
  { hex: "#d88a28", label: "Янтарь карантина" },
  { hex: "#5e52d8", label: "Индиго Тзинча" },
  { hex: "#5e6a7c", label: "Пепел пустоты" }
];

export const ZONE_KINDS = {
  warpstorm: { label: "Варп-шторм",          short: "Варп-шторм",      color: "#9844e8", icon: "fa-hurricane" },
  nebula:    { label: "Туманность",          short: "Туманность",      color: "#3aa4d8", icon: "fa-cloud" },
  void:      { label: "Мёртвая пустота",     short: "Пустота",         color: "#6c7686", icon: "fa-circle-half-stroke" },
  xenos:     { label: "Территория ксеносов", short: "Ксеносы",         color: "#58b848", icon: "fa-dragon" },
  chaos:     { label: "Владения Хаоса",      short: "Хаос",            color: "#c8242e", icon: "fa-skull" },
  hazard:    { label: "Запретная зона",      short: "Карантин",        color: "#d88a28", icon: "fa-triangle-exclamation" },
  territory: { label: "Территория",          short: "Территория",      color: "#d4a84f", icon: "fa-flag" }
};

export const ROUTE_KINDS = {
  stable:    { label: "Стабильный",   color: "#6ad69c", dash: "",      mult: 1, note: "" },
  unstable:  { label: "Нестабильный", color: "#e8b84e", dash: "10 6",  mult: 2, note: "Продолжительность ×2" },
  perilous:  { label: "Гибельный",    color: "#e86a30", dash: "4 5",   mult: 2, note: "×2, +10 к Галлюцинациям" },
  uncharted: { label: "Неизведанный", color: "#c8323e", dash: "1 6",   mult: 3, note: "Продолжительность ×3, маршрут не записан" }
};

export const TOOLS = [
  { key: "select",    group: "main", keycap: "V", icon: "fa-arrow-pointer", short: "Выбор",     label: "Выделять, перетаскивать объекты и править контуры (V)" },
  { key: "erase",     group: "main", keycap: "X", icon: "fa-eraser",        short: "Ластик",    label: "Удалить любой объект по клику (X)" },
  { key: "system",    group: "main", keycap: "N", icon: "fa-sun",           short: "Система",   label: "Создать или поставить звёздную систему на карту (N)" },
  { key: "route",     group: "main", keycap: "R", icon: "fa-route",         short: "Маршрут",   label: "Соединить две системы варп-маршрутом (R)" },
  { key: "zone",      group: "main", keycap: "Z", icon: "fa-hurricane",     short: "Зона",      label: "Нарисовать варп-шторм, туманность, территорию, пустоту, ксено-зону (Z)" },
  { key: "subsector", group: "main", keycap: "U", icon: "fa-vector-square", short: "Субсектор", label: "Нарисовать область субсектора (U)" },
  { key: "sector",    group: "main", keycap: "B", icon: "fa-draw-polygon",  short: "Сектор",    label: "Нарисовать внешнюю границу сектора (B)" },
  { key: "label",     group: "main", keycap: "T", icon: "fa-font",          short: "Подпись",   label: "Поставить текстовую пометку на карту (T)" }
];

// ── Состояние шторки (клиентское) ────────────────────────────────────────
export const D = {
  open: false, tab: "map", returnTab: "", edit: false, asPlayer: false, tool: "select", sel: null,
  atlasId: "", zoneKind: "warpstorm", routeKind: "stable",
  drawMode: "brush", brushWidth: 56, zoneDensity: 1.0,
  view: fitViewRect({ width: W, height: H }), pts: [], routeFrom: null,
  editShape: null, placing: null, search: "", cursor: null, drag: null,
  layer: "sector", sysId: null, body: null, sysZoneId: null, prevView: null, // слой системы (приближение к звезде)
  sysTool: "select", riftBrushWidth: 56, riftRedrawId: "",   // инструмент редактора системы и кисть Варп-разлома
  course: null, plan: null, activeShip: null, spin: true,     // прокладка курса корабля и активный флагман
  itab: {}, ixq: "",                                          // вкладки досье, фильтр списка систем
  protTab: "bal", protSys: "", protDynEdit: false, protZoom: 1, // консоль Протектората v2
  overlay: "normal", ruler: false, rulerFrom: null, rulerTo: null, // слои карты и дальномер
  ptab: "bal", psel: null, pdynEdit: false, legend: false,    // совместимость, легенда
  engine: "hololith", holoPaused: false, holoTacMode: false, // движок карты: "hololith" | "classic", тактический режим мостика
  archiveOpen: false, archiveMode: "all", archiveQ: "", archiveSub: "", archiveRole: "", archiveObjCat: "", // левый «Архивный индекс» (свёрнут по умолчанию ради карты)
  inspWide: false, inspCollapsed: true,                       // правое досье (свёрнуто на старте, раскрывается по клику на объект)
  layersOpen: false, eraId: "",                               // поповер «Вид и слои» и выбранная эпоха просмотра
  layers: { routes: true, labels: true, subsectors: true, zones: true, grid: true, ships: true }
};
export const PROT_ZOOM_MIN = 0.75;
export const PROT_ZOOM_MAX = 1.75;

/** Нормализует масштаб консоли Протектората (75%..175%, шаг 5%). */
export function clampProtZoom(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 1;
  const clamped = Math.max(PROT_ZOOM_MIN, Math.min(PROT_ZOOM_MAX, n));
  return Math.round(clamped * 20) / 20;
}

/** Сохраняет масштаб Протектората локально на клиенте игрока. */
export function setProtZoom(v) {
  const next = clampProtZoom(v);
  D.protZoom = next;
  try { localStorage.setItem("wh-sector-prot-zoom", String(next)); } catch (e) { /* ignore */ }
  return next;
}

try {
  D.open = localStorage.getItem("wh-sector-open") === "1";
  D.atlasId = localStorage.getItem("wh-sector-atlas") || "";
  const savedEng = localStorage.getItem("wh-sector-engine");
  if (savedEng === "classic" || savedEng === "hololith") D.engine = savedEng;
  const savedArch = localStorage.getItem("wh-sector-archive");
  if (savedArch === "0" || savedArch === "1") D.archiveOpen = savedArch === "1";
  const savedInsp = localStorage.getItem("wh-sector-insp");
  if (savedInsp === "0" || savedInsp === "1") D.inspCollapsed = savedInsp === "0";
  const savedPZ = localStorage.getItem("wh-sector-prot-zoom");
  if (savedPZ != null && savedPZ !== "") D.protZoom = clampProtZoom(savedPZ);
  D.holoTacMode = localStorage.getItem("wh-holo-tac") === "1";
} catch (e) { /* приватный режим */ }

/** Переходные рантайм-ссылки (таймеры, камера, кэш контекста и инспектора). */
export const RT = {
  ctx: null,
  busy: false,
  mapT: null,
  lastRenderW: 0,
  jumpSeen: null,
  jumpT: null,
  svCam: null,
  svSig: "",
  svDrag: null,
  svMoved: false,
  anim: null,
  inspKey: "",
  inspObj: ""
};

/** Реестр межмодульных коллбэков (устраняет циклические импорты). */
export const CB = {
  refresh: () => {},
  toggle: () => {},
  focusSystem: () => {},
  setView: () => {},
  scheduleMap: () => {}
};

export function registerSectorCallbacks(fns) {
  Object.assign(CB, fns);
}

/** Реальный ли пользователь Мастер (без учёта режима предпросмотра игрока). */
export function isRealGM() {
  return Boolean(globalThis.game?.user?.isGM);
}

/**
 * Активен ли «вид Мастера»: true только для ГМа вне режима «Вид игрока».
 * Все фильтры видимости карты сектора, систем и Паутины опираются на эту функцию.
 */
export function isGmView() {
  return isRealGM() && !D.asPlayer;
}

/**
 * Проверяет видимость актёра (системы / корабля) в текущем режиме просмотра.
 * При включённом «Виде игрока» у ГМа НЕ срабатывает short-circuit Foundry `testUserPermission(gm) === true` —
 * проверяются реальные права не-ГМ игроков (`ownership.default` или права любого игрока).
 */
export function isActorVisibleInCurrentView(actor, minLevel = (globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OBSERVER ?? 2)) {
  if (!actor) return false;
  if (isGmView()) return true;
  if (!isRealGM()) {
    return typeof actor.testUserPermission === "function"
      ? Boolean(actor.testUserPermission(globalThis.game?.user, minLevel))
      : ((actor.ownership?.default ?? 0) >= minLevel);
  }
  const own = actor.ownership || {};
  if ((own.default ?? 0) >= minLevel) return true;
  const users = globalThis.game?.users;
  if (users) {
    for (const u of users) {
      if (!u?.isGM && (own[u.id] ?? 0) >= minLevel) return true;
    }
  }
  return false;
}

/** Владеет ли игрок кораблём в текущем режиме просмотра (для скрытых кораблей и прав управления). */
export function isShipOwnedInCurrentView(actor) {
  if (!actor) return false;
  if (isGmView()) return true;
  if (!isRealGM()) return Boolean(actor.isOwner || actor.testUserPermission?.(globalThis.game?.user, "OWNER"));
  const ownerLvl = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  if (actor.hasPlayerOwner) return true;
  return isActorVisibleInCurrentView(actor, ownerLvl);
}

/** Переключить режим «Вид игрока» (только для ГМа). Сбрасывает редактирование и кэши. */
export function setPlayerViewMode(next) {
  if (!isRealGM()) {
    D.asPlayer = false;
    return false;
  }
  const on = Boolean(next);
  D.asPlayer = on;
  if (on) {
    D.edit = false;
    D.tool = "select";
    D.sysTool = "select";
    D.pts = [];
    D.routeFrom = null;
    D.placing = null;
    D.editShape = null;
    D.course = null;
    for (const k of ["sector", "system", "region", "zone", "route", "label"]) {
      if (D.itab[k] === "edit" || D.itab[k] === "gm") D.itab[k] = "main";
    }
  }
  RT.inspKey = "";
  RT.svSig = "";
  return D.asPlayer;
}

export const editing = () => isGmView() && D.edit;

/** Включён ли Протекторат в текущем мире (по умолчанию true; можно скрыть/удалить в «Протекторат → ГМ»). */
export function isProtectorateEnabled() {
  try {
    const st = game.settings?.get?.(NS, "protectorateState");
    return st?.enabled !== false;
  } catch {
    return true;
  }
}

/** Метаданные активного режима кампании (для динамической вкладки Картографа без загрузки тяжёлого движка). */
export function getActiveCampaignTabMeta() {
  try {
    const st = game.settings?.get?.(NS, "protectorateState");
    return getCampaignModeDef(st?.campaign?.mode || "rogueTrader");
  } catch {
    return getCampaignModeDef("rogueTrader");
  }
}

export function setOpenFlag(open) {
  D.open = !!open;
  try { localStorage.setItem("wh-sector-open", D.open ? "1" : "0"); } catch (e) { /* приватный режим */ }
}

export function setSectorEngine(mode) {
  const next = mode === "classic" ? "classic" : "hololith";
  D.engine = next;
  try { localStorage.setItem("wh-sector-engine", next); } catch (e) { /* приватный режим */ }
  try {
    if (game.settings?.settings?.has?.(`${NS}.sectorMapEngine`) && game.settings.get(NS, "sectorMapEngine") !== next) {
      game.settings.set(NS, "sectorMapEngine", next);
    }
  } catch (e) { /* настройка ещё не готова */ }
  return next;
}

// ── Хранилище ────────────────────────────────────────────────────────────
export function registerSectorSettings() {
  if (!game.settings?.settings?.has?.(`${NS}.${KEY}`)) {
    game.settings.register(NS, KEY, {
      scope: "world", config: false, type: Object, default: {},
      onChange: () => CB.refresh()
    });
  }
  if (!game.settings?.settings?.has?.(`${NS}.sectorMapEngine`)) {
    game.settings.register(NS, "sectorMapEngine", {
      name: "Карта сектора: движок рендера",
      hint: "«3D Гололит» — процедурная карта WebGL2 + чёткий 2D-оверлей с 3D-камерой и инерцией. «Классическая карта (SVG)» — мгновенный откат к прежнему рендеру.",
      scope: "client",
      config: true,
      type: String,
      choices: {
        hololith: "3D Гололит (WebGL2 + 2D)",
        classic: "Классическая карта (SVG)"
      },
      default: "hololith",
      onChange: val => {
        D.engine = val === "classic" ? "classic" : "hololith";
        try { localStorage.setItem("wh-sector-engine", D.engine); } catch (e) { /* ignore */ }
        CB.refresh();
      }
    });
  }
  try {
    const cur = game.settings?.get?.(NS, "sectorMapEngine");
    if (cur === "classic" || cur === "hololith") D.engine = cur;
  } catch (e) { /* ignore */ }
}

function defaultSectorName() {
  try { return game.settings?.get?.(NS, "defaultSector") || "Сектор"; } catch (e) { return "Сектор"; }
}

/** Сырой объект настройки sectorAtlas (конверт v3 или плоский legacy). */
export function rawEnvelope() {
  return game.settings.get(NS, KEY) || {};
}

/** Видимый пользователю список секторов в мире. */
export function atlasEntries({ isGM = isGmView() } = {}) {
  return listAtlasEntries(rawEnvelope(), { isGM, defaultName: defaultSectorName() });
}

/** Разрешённый id активного сектора для текущего пользователя (ГМ в «Виде игрока» остаётся в текущем секторе с предупреждением). */
export function activeAtlasId() {
  return resolveActiveAtlasId(rawEnvelope(), D.atlasId, { isGM: isRealGM() });
}

/** Метаданные активного сектора. */
export function activeAtlasMeta() {
  const entries = atlasEntries({ isGM: isRealGM() });
  const id = activeAtlasId();
  return entries.find(e => e.id === id) || entries[0] || {
    id: PRIMARY_ID, name: defaultSectorName(), gmOnly: false, primary: true,
    presetKey: "", width: W, height: H, systemCount: 0
  };
}

/** Отображаемое имя активного сектора. */
export function activeAtlasName() {
  return activeAtlasMeta()?.name || defaultSectorName();
}

/** Переключить активный сектор и сбросить состояние выбора/камеры под новый холст. */
export function setActiveAtlas(id) {
  const resolved = resolveActiveAtlasId(rawEnvelope(), id, { isGM: !!game.user?.isGM }) || "";
  D.atlasId = resolved;
  try { localStorage.setItem("wh-sector-atlas", D.atlasId); } catch (e) { /* приватный режим */ }
  D.sel = null;
  D.editShape = null;
  D.pts = [];
  D.routeFrom = null;
  D.placing = null;
  D.course = null;
  D.plan = null;
  D.rulerFrom = null;
  D.rulerTo = null;
  D.archiveSub = "";
  D.archiveRole = "";
  D.archiveQ = "";
  D.eraId = "";
  D.layer = "sector";
  D.sysId = null;
  D.body = null;
  D.prevView = null;
  RT.svCam = null;
  RT.svSig = "";
  RT.inspKey = "";
  D.view = fitViewRect(atlas());
  try { globalThis.document?.dispatchEvent?.(new CustomEvent("wh-sector-changed")); } catch { /* ignore */ }
  return D.atlasId;
}

/** Быстрое чтение активного атласа без deepClone (только для чтения). */
export function atlasRaw() {
  const env = rawEnvelope();
  const id = activeAtlasId();
  if (!id) return blankAtlas();
  const priId = env?._primaryMeta?.id || PRIMARY_ID;
  if (id === priId) return env;
  return env?._extra?.[id] || env;
}

/** Клонированная и нормализованная копия активного атласа (безопасна для изменений). */
export function atlas() {
  const env = rawEnvelope();
  const id = activeAtlasId();
  if (!id) return blankAtlas();
  return readAtlasFromEnvelope(env, id);
}

let _atlasWriteQueue = Promise.resolve();
function _enqueueAtlasWrite(fn) {
  const next = _atlasWriteQueue.catch(() => {}).then(fn);
  _atlasWriteQueue = next.catch(() => {});
  return next;
}

/** Сохранить атлас в конверт v3 (по умолчанию — активный сектор, сериализовано очередью). */
export function saveAtlas(A, { atlasId = activeAtlasId(), metaPatch = null } = {}) {
  if (!game.user?.isGM) return Promise.resolve();
  return _enqueueAtlasWrite(async () => {
    const raw = rawEnvelope();
    const targetId = atlasId || raw?._primaryMeta?.id || PRIMARY_ID;
    const next = writeAtlasIntoEnvelope(raw, targetId, A, metaPatch);
    await game.settings.set(NS, KEY, next);
  });
}

/** Сохранить атлас в конкретный слот по id. */
export function saveAtlasById(id, A, metaPatch = null) {
  return saveAtlas(A, { atlasId: id, metaPatch });
}

/** Объединённый снимок маршрутов и кораблей со всех секторов для Протектората. */
export function mergedProtectorateAtlas() {
  return mergeRoutesAndShips(rawEnvelope());
}

export const rid = () => foundry.utils.randomID(10);

/** Создать новый независимый сектор, переключиться на него и обновить UI. */
export async function createSectorAtlas(opts = {}) {
  if (!game.user?.isGM) return null;
  const id = await _enqueueAtlasWrite(async () => {
    const raw = rawEnvelope();
    const { raw: next, id: createdId } = createAtlasInEnvelope(raw, { ...opts, id: opts.id || rid() });
    await game.settings.set(NS, KEY, next);
    return createdId;
  });
  setActiveAtlas(id);
  CB.refresh();
  return id;
}

/** Удалить сектор из конверта (акторы систем и кораблей в мире сохраняются). */
export async function deleteSectorAtlas(id = activeAtlasId()) {
  if (!game.user?.isGM) return false;
  return _enqueueAtlasWrite(async () => {
    const raw = rawEnvelope();
    const entries = listAtlasEntries(raw, { isGM: true, defaultName: defaultSectorName() });
    if (entries.length <= 1) {
      ui.notifications?.warn("Нельзя удалить единственный сектор в мире.");
      return false;
    }
    const deletedAtlas = (id === (raw?._primaryMeta?.id || PRIMARY_ID)) ? raw : (raw?._extra?.[id] || raw?.atlases?.[id]);
    const deletedSubNames = new Set(
      (Array.isArray(deletedAtlas?.subsectors) ? deletedAtlas.subsectors : [])
        .map(sb => String(sb?.name || "").trim())
        .filter(Boolean)
    );
    const next = deleteAtlasFromEnvelope(raw, id);
    await game.settings.set(NS, KEY, next);
    if (deletedSubNames.size) {
      const kept = new Set();
      const scan = (a) => {
        if (!Array.isArray(a?.subsectors)) return;
        for (const sb of a.subsectors) {
          const n = String(sb?.name || "").trim();
          if (n) kept.add(n);
        }
      };
      scan(next);
      const keptExtra = next?._extra || next?.atlases;
      if (keptExtra && typeof keptExtra === "object") {
        for (const a of Object.values(keptExtra)) scan(a);
      }
      const prevRegs = Array.isArray(game.settings.get(NS, "regions")) ? game.settings.get(NS, "regions") : [];
      const nextRegs = [...new Set(
        prevRegs.map(x => String(x || "").trim()).filter(x => x && (!deletedSubNames.has(x) || kept.has(x)))
      )].sort((a, b) => a.localeCompare(b, "ru"));
      await game.settings.set(NS, "regions", nextRegs);
    }
    const nextId = resolveActiveAtlasId(next, "", { isGM: true });
    setActiveAtlas(nextId);
    const nextPri = listAtlasEntries(next, { isGM: true, defaultName: defaultSectorName() }).find(e => e.primary);
    if (nextPri?.name) await game.settings.set(NS, "defaultSector", nextPri.name);
    CB.refresh();
    return true;
  });
}

/** Назначить указанный сектор основным (top-level в конверте). */
export async function setPrimarySectorAtlas(id = activeAtlasId()) {
  if (!game.user?.isGM) return false;
  return _enqueueAtlasWrite(async () => {
    const raw = rawEnvelope();
    const next = setPrimaryAtlasInEnvelope(raw, id);
    await game.settings.set(NS, KEY, next);
    const pri = listAtlasEntries(next, { isGM: true, defaultName: defaultSectorName() }).find(e => e.primary);
    if (pri?.name) await game.settings.set(NS, "defaultSector", pri.name);
    CB.refresh();
    return true;
  });
}

/** Изменить размер холста активного сектора и подогнать камеру. */
export async function resizeActiveAtlas(w, h, mode = "center") {
  if (!game.user?.isGM) return null;
  const res = resizeAtlasData(atlas(), w, h, mode);
  await saveAtlas(res.atlas);
  D.view = fitViewRect(res.atlas);
  CB.refresh();
  return res;
}

/** Вычистить удалённый актёр системы/корабля изо всех секторов мира (сериализовано общей очередью атласа). */
export function purgeDeletedActor(actor) {
  if (!actor || (actor.type !== "starSystem" && actor.type !== "ship")) return Promise.resolve(false);
  const isActiveGM = game.users?.activeGM ? game.user === game.users.activeGM : game.user?.isGM;
  if (!isActiveGM) return Promise.resolve(false);
  const actorId = actor.id;
  const actorType = actor.type;
  return _enqueueAtlasWrite(async () => {
    try {
      const raw = rawEnvelope();
      const { changed, raw: next } = purgeActorFromEnvelope(raw, actorId, actorType);
      if (changed) await game.settings.set(NS, KEY, next);
      return changed;
    } catch (err) {
      console.warn("warhammer-dbc | purgeDeletedActor:", err);
      return false;
    }
  });
}

/** Поставить корабль в систему активного сектора, убрав дубликаты из других секторов (сохраняя dayAcc). */
export async function placeShipExclusive(shipId, sysId, bodyId = "") {
  if (!game.user?.isGM || !shipId || !sysId) return null;
  return _enqueueAtlasWrite(async () => {
    const raw = rawEnvelope();
    const id = activeAtlasId() || raw?._primaryMeta?.id || PRIMARY_ID;
    const { raw: deduped, dayAcc } = dedupeShipAcrossAtlases(raw, id, shipId);
    const A = readAtlasFromEnvelope(deduped, id);
    const prev = A.ships[shipId] || {};
    A.ships[shipId] = {
      ...prev,
      sys: sysId,
      body: bodyId || "",
      inWarp: false,
      dayAcc: Number(prev.dayAcc) || Number(dayAcc) || 0
    };
    if (A.plan?.ship === shipId) A.plan = null;
    const next = writeAtlasIntoEnvelope(deduped, id, A);
    await game.settings.set(NS, KEY, next);
    return A;
  });
}

export const plural = (n, a, b, c) =>
  (n % 10 === 1 && n % 100 !== 11) ? a
  : ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)) ? b
  : c;

export function findShape(A, kind, id) {
  const list = { sector: A.sectors, subsector: A.subsectors, zone: A.zones }[kind];
  return list?.find(s => s.id === id) || null;
}

/** Какой объект показывает панель (для решения «сохранять ли прокрутку»). */
export const inspObjKey = () =>
  `${activeAtlasId() || ""}|${D.layer}|${D.sysId || ""}|${D.body || ""}|${D.sel?.kind || ""}:${D.sel?.id || ""}`;
