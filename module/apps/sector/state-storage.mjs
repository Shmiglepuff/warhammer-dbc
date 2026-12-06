// ════════════════════════════════════════════════════════════════════════
//  КАРТОГРАФ СЕКТОРА — константы, клиентское состояние и хранилище атласа.
// ════════════════════════════════════════════════════════════════════════

export const NS = "warhammer-dbc";
export const KEY = "sectorAtlas";
export const W = 2000;
export const H = 1200;
export const EL_ID = "wh-sector";

// ── Палитра «имперской картографии»: выцветшие, тяжёлые цвета ───────────
export const STAR_COLOR = {
  yellowDwarf: "#e9c46a", orangeDwarf: "#e09a52", redDwarf: "#c8553d", whiteStar: "#e8e2d0",
  blueGiant: "#8fb3d9", redGiant: "#b8442f", supergiant: "#f0dca0", whiteDwarf: "#d9dccf",
  neutronStar: "#a9c9d6", pulsar: "#9fd0d0", blackHole: "#7b4e8e", flareStar: "#d9822b",
  protostar: "#c2709a", variable: "#d9b26a"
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

export const ZONE_KINDS = {
  warpstorm: { label: "Варп-шторм",          color: "#6e3a86", icon: "fa-hurricane" },
  nebula:    { label: "Туманность",          color: "#3e6a86", icon: "fa-cloud" },
  void:      { label: "Мёртвая пустота",     color: "#4a4a4a", icon: "fa-circle-notch" },
  xenos:     { label: "Территория ксеносов", color: "#5a7a2e", icon: "fa-dragon" },
  chaos:     { label: "Владения Хаоса",      color: "#8e1b24", icon: "fa-skull" },
  hazard:    { label: "Запретная зона",      color: "#8a5a1e", icon: "fa-triangle-exclamation" }
};

export const ROUTE_KINDS = {
  stable:    { label: "Стабильный",   color: "#c9b98a", dash: "",      mult: 1, note: "" },
  unstable:  { label: "Нестабильный", color: "#b08a3a", dash: "10 6",  mult: 2, note: "Продолжительность ×2" },
  perilous:  { label: "Гибельный",    color: "#9e2a2a", dash: "4 5",   mult: 2, note: "×2, +10 к Галлюцинациям" },
  uncharted: { label: "Неизведанный", color: "#6e6a5e", dash: "1 6",   mult: 3, note: "Продолжительность ×3, маршрут не записан" }
};

export const TOOLS = [
  { key: "select",    icon: "fa-arrow-pointer", label: "Выбор и перемещение (системы, подписи)" },
  { key: "sector",    icon: "fa-draw-polygon",  label: "Нарисовать сектор" },
  { key: "subsector", icon: "fa-vector-square", label: "Нарисовать субсектор" },
  { key: "zone",      icon: "fa-hurricane",     label: "Нарисовать зону (шторм, туманность, скверна…)" },
  { key: "route",     icon: "fa-route",         label: "Проложить варп-маршрут: система → система" },
  { key: "label",     icon: "fa-font",          label: "Подпись на карте" },
  { key: "system",    icon: "fa-sun",           label: "Новая звёздная система в точке" },
  { key: "erase",     icon: "fa-eraser",        label: "Ластик: удалить элемент карты" }
];

// ── Состояние шторки (клиентское) ────────────────────────────────────────
export const D = {
  open: false, tab: "map", edit: false, tool: "select", sel: null,
  view: { x: -40, y: -40, w: W + 80, h: (W + 80) * H / W }, pts: [], routeFrom: null,
  editShape: null, placing: null, search: "", cursor: null, drag: null,
  layer: "sector", sysId: null, body: null, prevView: null,   // слой системы (приближение к звезде)
  course: null, plan: null, spin: true,                       // прокладка курса корабля
  itab: {}, ixq: "",                                          // вкладки досье, фильтр списка систем
  protTab: "bal", protSys: "", protDynEdit: false,            // консоль Протектората v2
  overlay: "normal", ruler: false, rulerFrom: null, rulerTo: null, // слои карты и дальномер
  ptab: "bal", psel: null, pdynEdit: false, legend: false     // совместимость, легенда
};
try { D.open = localStorage.getItem("wh-sector-open") === "1"; } catch (e) { /* приватный режим */ }

/** Переходные рантайм-ссылки (таймеры, камера, кэш контекста и инспектора). */
export const RT = {
  ctx: null,
  busy: false,
  mapT: null,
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

export const editing = () => game.user.isGM && D.edit;

export function setOpenFlag(open) {
  D.open = !!open;
  try { localStorage.setItem("wh-sector-open", D.open ? "1" : "0"); } catch (e) { /* приватный режим */ }
}

// ── Хранилище ────────────────────────────────────────────────────────────
export function registerSectorSettings() {
  game.settings.register(NS, KEY, {
    scope: "world", config: false, type: Object, default: {},
    onChange: () => CB.refresh()
  });
}

/** Быстрое чтение настроек атласа без deepClone (только для чтения). */
export function atlasRaw() {
  return game.settings.get(NS, KEY) || {};
}

/** Клонированная и нормализованная копия атласа (безопасна для изменений). */
export function atlas() {
  const a = foundry.utils.deepClone(atlasRaw());
  return {
    sectors: a.sectors || [], subsectors: a.subsectors || [], zones: a.zones || [],
    routes: a.routes || [], labels: a.labels || [], worlds: a.worlds || [],
    pos: a.pos || {}, flags: a.flags || {}, ships: a.ships || {}, plan: a.plan || null, jump: a.jump || null
  };
}

export async function saveAtlas(a) {
  if (game.user.isGM) await game.settings.set(NS, KEY, a);
}

export const rid = () => foundry.utils.randomID(10);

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
  `${D.layer}|${D.sysId || ""}|${D.body || ""}|${D.sel?.kind || ""}:${D.sel?.id || ""}`;
