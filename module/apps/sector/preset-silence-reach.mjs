// ════════════════════════════════════════════════════════════════════════
//  ПРЕСЕТ СЕКТОРА «ПРЕДЕЛ БЕЗМОЛВИЯ» (М42 · Империум Нигилус · Восточный Рубеж)
//  Клин между Звёздами Сомниум, Звёздами Упырей и Внешними Марками Ультима.
//  Официальная имперская картография (Ордо Картографика): без «еретических»
//  названий на карте — все следы VIII Легиона, Тёмных Ангелов, Роты Сколопендры
//  и Друкхари спрятаны в неразведанных сигналах и заметках Мастера.
// ════════════════════════════════════════════════════════════════════════

import {
  NS, W, H, PRIMARY_ID, CB, D, STAR_COLOR, atlasRaw, rawEnvelope, listAtlasEntries,
  activeAtlasId, setActiveAtlas, saveAtlasById, createSectorAtlas,
  fitViewRect, findAtlasIdForShip
} from "./state-storage.mjs";
import { sceneGroups, createGroup, setGroupColor, addSceneToGroup } from "../../constants/scene-nexus.mjs";
import { ensureTwilightHookNPCs } from "./twilight-hook-npcs.mjs";
import { resolveCelestialBodyIcon, HUD_ICON_DIR } from "../../helpers/hud-icons.mjs";
import { SILENCE_REACH_MODEL_BY_KEY, SILENCE_REACH_BODY_MODEL_BY_NAME } from "./sector-models.mjs";
import { DEFAULT_ERAS_M41_M42 } from "./holo-visual.mjs";

export const SILENCE_REACH_VISUAL = Object.freeze({
  preset: "silenceReach",
  tilt: 48,
  yaw: -14,
  starDensity: 1.18,
  nebulaGain: 0.0,
  spiralGain: 0.74,
  bloom: 1.02,
  grid: true,
  galacticOverlay: false
});

const docId = () => foundry.utils.randomID(16);
const rid = docId;

const SECTOR_NAME = "Предел Безмолвия";
const SECTOR_SUBTITLE = "Империум Нигилус · Восточный Рубеж · М42";
const SECTOR_DESC =
  "Отрезанный Великим Разломом клин Восточного Рубежа между Звёздами Сомниум, Внешними Марками Ультима и мёртвой кромкой Звёзд Упырей. Свет Астрономикона сюда не доходит; бывшие имперские ульи и кузни держатся на страхе, клятвах и редких конвоях, а в тенях между рваными течениями варпа охотятся корсары, ксеносы и древние призраки забытых войн.";

const SYS_IMG = "systems/warhammer-dbc/assets/map-icons/system.svg";
const STAR_CLASS_ICON_FILE = {
  blackHole:     "star-blackhole.webp",
  whiteHole:     "star-white.webp",
  redHole:       "star-red.webp",
  greenStar:     "star-blue.webp",
  violetStar:    "star-protostar.webp",
  darkStar:      "star-blackhole.webp",
  magnetar:      "star-pulsar.webp",
  prismaticStar: "star-white.webp",
  wolfRayet:     "star-blue.webp",
  protostar:     "star-protostar.webp",
  pulsar:        "star-pulsar.webp",
  neutronStar:   "star-pulsar.webp",
  blueGiant:     "star-blue.webp",
  whiteStar:     "star-white.webp",
  whiteDwarf:    "star-white.webp",
  redDwarf:      "star-red.webp",
  redGiant:      "star-red.webp",
  orangeDwarf:   "star-orange.webp",
  flareStar:     "star-orange.webp"
};
const starSystemImg = (cls) =>
  `${HUD_ICON_DIR}/star/${STAR_CLASS_ICON_FILE[cls] || "star-sun.webp"}`;
const HOOK_ART = {
  exterior: "systems/warhammer-dbc/assets/sector/locations/twilight-hook/exterior.webp",
  docks:    "systems/warhammer-dbc/assets/sector/locations/twilight-hook/docks.webp",
  market:   "systems/warhammer-dbc/assets/sector/locations/twilight-hook/market.webp",
  tavern:   "systems/warhammer-dbc/assets/sector/locations/twilight-hook/tavern.webp",
  council:  "systems/warhammer-dbc/assets/sector/locations/twilight-hook/council.webp"
};
const STATION_NAME = "Станция «Сумеречный Крюк»";
const STATION_LEGACY_NAMES = ["Схрон «Восьмой Коготь»", STATION_NAME];
const SECTOR_SCENE_IMG = "systems/warhammer-dbc/assets/sector/maps/silence-reach/silence-reach-scene.webp";
const SECTOR_SCENE_NAME = "Сектор: Предел Безмолвия";

const SUBSECTORS = [
  {
    name: "Рубеж Арктурия",
    color: "#5d7ea8",
    poly: [
      [195, 195], [470, 145], [760, 128], [975, 142],
      [995, 315], [965, 485], [720, 480], [495, 505],
      [255, 495], [140, 395]
    ],
    desc: "Северо-западное военное пограничье, названное по миру-крепости Бастион Арктурия. Ионная Туманность Савана глушит дальние ауспексы, а за старым имперским трактом тянутся мёртвые поля сражений забытых крестовых походов."
  },
  {
    name: "Марка Рэнос",
    color: "#c29b54",
    poly: [
      [145, 535], [460, 515], [745, 498], [955, 545],
      [960, 775], [935, 1025], [645, 1055], [345, 1020],
      [165, 865], [125, 675]
    ],
    desc: "Расколотый имперский оплот, прижатый с юго-запада отрогом Великого Разлома. Сердце Марки — мир-улей Рэнос Прайм и его житница Жатва Севера; без света Астрономикона власть губернаторов и Экклезиархии держится на штыках и страхе."
  },
  {
    name: "Пепельные Кузни",
    color: "#ad5345",
    poly: [
      [985, 548], [1295, 520], [1565, 545], [1815, 615],
      [1845, 815], [1740, 995], [1445, 1045], [1120, 1055],
      [965, 1015], [975, 765]
    ],
    desc: "Индустриальный пояс на краю Шрама Сомниум. Мир-кузница Феррум-Ноктис отрезан от Марса и диктует собственные правила, Вольная Верфь стала перекрёстком вольных капитанов, а на дальнем востоке уже ходят слухи о чужаках Пятой Сферы."
  },
  {
    name: "Кромка Упырей",
    color: "#618268",
    poly: [
      [1015, 148], [1345, 142], [1645, 170], [1815, 255],
      [1855, 435], [1760, 555], [1485, 515], [1195, 510],
      [1010, 485], [1025, 315]
    ],
    desc: "Холодный край обитаемого космоса перед Звёздами Упырей. Чёрные дыры, мёртвые звёзды, невольничьи причалы корсаров и полосы необъяснимых исчезновений имперских транспортов."
  }
];

const ZONES = [
  {
    name: "Пелена Разлома",
    kind: "warpstorm",
    poly: [
      [88, 845], [225, 862], [320, 912], [455, 922], [585, 995],
      [560, 1085], [405, 1072], [250, 1088], [125, 1030], [72, 935]
    ],
    desc: "Юго-западный отрог Цикатрикс Маледиктум. Варп здесь кипит алой пеной: навигация затруднена (−20), а любая ошибка выбрасывает корабли к каторжным верфям Валдрана.",
    gmOnly: false
  },
  {
    name: "Туманность Савана",
    kind: "nebula",
    poly: [
      [158, 228], [295, 178], [435, 212], [492, 305], [430, 412],
      [310, 455], [195, 430], [142, 340]
    ],
    desc: "Плотная сине-угольная ионная туманность. Ослепляет дальние имперские ауспексы и скрывает старые корсарские схроны, включая тайную стоянку «Первого Полумрака».",
    gmOnly: false
  },
  {
    name: "Шрам Сомниум",
    kind: "warpstorm",
    poly: [
      [1745, 385], [1875, 415], [1915, 525], [1868, 635],
      [1902, 745], [1785, 765], [1695, 680], [1725, 565], [1675, 465]
    ],
    desc: "Рваный варп-шторм у восточного рубежа, отделяющий Предел Безмолвия от Звёзд Сомниум и основных флотов Империи Тау.",
    gmOnly: false
  },
  {
    name: "Полоса Пропавших",
    kind: "xenos",
    variant: "drukhari",
    poly: [
      [1495, 185], [1660, 175], [1815, 230], [1835, 345],
      [1725, 378], [1565, 350], [1485, 270]
    ],
    desc: "Область бесследных исчезновений целых транспортов. Опытные капитаны знают: здесь в реальность открываются тайные проколы ксеносов-налётчиков.",
    gmOnly: false
  },
  {
    name: "Безмолвный Провал",
    kind: "void",
    poly: [
      [1068, 146], [1265, 138], [1435, 182], [1425, 336],
      [1245, 355], [1085, 320], [1048, 228]
    ],
    desc: "Ледяная полоса мёртвого космоса вокруг чёрной дыры Пасть Безмолвия. Астропатическая связь здесь гаснет, а хронометры сбиваются.",
    gmOnly: false
  },
  {
    name: "Карантин Ордо",
    kind: "hazard",
    poly: [
      [739, 785], [831, 785], [895, 849], [895, 941],
      [831, 1005], [739, 1005], [675, 941], [675, 849]
    ],
    desc: "Запретная зона вокруг Осуждённого-IX. Автоматические буи Инквизиции до сих пор вещают указ Экстерминатуса и запрет на приближение.",
    gmOnly: false
  },
  {
    name: "Гнилостный Очаг",
    kind: "chaos",
    poly: [
      [1392, 818], [1515, 785], [1628, 825], [1655, 922],
      [1585, 998], [1445, 995], [1372, 915]
    ],
    desc: "Заражённый варп-миазмами мешок на юго-востоке Кузниц — скрытый плацдарм Роты Сколопендры (Чумных Десантников Нургла). Вызывает +10 к Галлюцинациям при проходе сквозь зону.",
    gmOnly: true
  }
];

// Внешние картографические подписи — вынесены чисто в тёмную рамку ЗА контуром сектора
// (левая верхняя смещена правее картуша «Предел Безмолвия», чтобы никогда не перекрываться им).
const LABELS = [
  { text: "← Внешние Марки Ультима", x: 890, y: 62, size: 14, color: "#9eb4dc", desc: "К западу тянутся разорённые системы древнего восточного фронтира — исторического театра Трамасского крестового похода." },
  { text: "Звёзды Упырей →", x: 1645, y: 62, size: 15, color: "#9ec29d", desc: "За северо-восточной границей лежит запретная бездна Звёзд Упырей — владения древних ужасов, падальщиков и ксеносов." },
  { text: "К Звёздам Сомниум →", x: 1595, y: 1114, size: 14, color: "#deb584", desc: "За Шрамом Сомниум лежат Звёзды Сомниум и далёкий край Пятой Сферы Расширения Тау." },
  { text: "↑ Отрог Цикатрикс Маледиктум", x: 635, y: 1114, size: 14, color: "#df7a7a", desc: "Великий Разлом отрезал Предел Безмолвия от Терры и света Астрономикона." }
];

// Соответствие прежних имён новым для аккуратной миграции без дублей.
const LEGACY_FOLDER_RENAMES = { "Нострамский Клин": "Рубеж Арктурия" };
const LEGACY_SYSTEM_NAMES = {
  twilight_den:  ["Сумеречный Затон", "Сумеречный Схрон"],
  thramas_wedge: ["Порог Скорби", "Клин Трамаса"],
  curze_crypt:   ["Ковчег Молчания", "Склеп Кёрза"],
  shadow_gate:   ["Багровый Кокон", "Врата Теней"],
  plague_cradle: ["Виридис", "Гнилостное Ложе"]
};

const emptyRes = (o = {}) => ({
  ore: 0, promethium: 0, adamantium: 0, phlogiston: 0, organics: 0,
  plasteel: 0, weapons: 0, tech: 0, provisions: 0, manpower: 0,
  archeotech: 0, xenotech: 0, heretek: 0, notes: "", ...o
});
const imp = (name, cat, desc, res = {}, { hidden = false, secret = false } = {}) => ({
  id: rid(), name, cat, desc, res, hidden, secret
});
const starBody = (id, name, starClass, { starGroup = 0, orbitalFeatures = "" } = {}) => {
  const item = {
    _id: id, type: "celestialBody", name,
    system: { bodyType: "star", starClass, parentId: "", starGroup, scouted: true, orbitalFeatures }
  };
  item.img = resolveCelestialBodyIcon(item);
  return item;
};
const body = (id, name, sys = {}, extra = {}) => {
  const canonicalModel = SILENCE_REACH_BODY_MODEL_BY_NAME[name] || "";
  const extraFlags = extra.flags || {};
  const nsFlags = {
    ...(canonicalModel ? { sectorModel: canonicalModel } : {}),
    ...(extraFlags[NS] || {})
  };
  const mergedFlags = (Object.keys(extraFlags).length || Object.keys(nsFlags).length)
    ? { ...extraFlags, ...(Object.keys(nsFlags).length ? { [NS]: nsFlags } : {}) }
    : null;
  const item = {
    _id: (id && id.length === 16) ? id : docId(), type: "celestialBody", name,
    ...(mergedFlags ? { flags: mergedFlags } : {}),
    system: {
      bodyType: "planet", zone: "primaryBiosphere", parentId: "",
      scouted: true, revealed: false, signal: false,
      improvements: sys.improvements || [],
      ...sys,
      resources: emptyRes(sys.resources),
      defense: { weapons: "", garrison: "", patrols: "", strength: "", notes: "", ...(sys.defense || {}) },
      population: { species: "", size: "", notes: "", ...(sys.population || {}) }
    }
  };
  item.img = extra.img || resolveCelestialBodyIcon(item);
  return item;
};

export const SILENCE_REACH_TRADE_MARKETS = Object.freeze([
  {
    key: "hook_hunters",
    group: "Станция «Сумеречный Крюк»",
    name: "Охотники Пустоты (Ксенотех)",
    short: "Охотники Пустоты",
    reqPolicy: "forbidden",
    jurisdiction: "Станция отступников · 1-е Клеймо",
    spread: 0.22,
    brokerSkill: 50,
    maxRarity: 4,
    acceptsHeretic: true,
    acceptsXenos: true,
    acceptsContraband: true,
    desc: "Холодные торговцы, ксеноброкеры и контрабандисты Сумеречного Крюка. Имперские бумаги здесь вызывают смех — расчёт идёт ксенотрофеями, редкой химией, стазис-фауной и драгметаллом.",
    demand: {
      xenoArtefacts: 1.45, xenoFauna: 1.35, archeotech: 1.35, contraband: 1.30,
      medicaments: 1.25, luxury: 1.20, slave_noble: 1.35, dataCharts: 1.20,
      provisions: 0.65, minerals: 0.60, materials: 0.65, holyGifts: 0.45
    }
  },
  {
    key: "hook_covenant",
    group: "Станция «Сумеречный Крюк»",
    name: "Пепельный Завет (Культ и XVII Легион)",
    short: "Пепельный Завет",
    reqPolicy: "chaos_only",
    jurisdiction: "Станция отступников · 2-е Клеймо",
    spread: 0.25,
    brokerSkill: 52,
    maxRarity: 4,
    acceptsHeretic: true,
    acceptsXenos: true,
    acceptsContraband: true,
    desc: "Тёмные проповедники и советники Несущих Слово. Имперская реквизиция мертва; в цене пленные псайкеры, жертвенные рабы, запретные гримуары, варп-реликвии и геносемя.",
    demand: {
      hereticTrophies: 1.45, slave_psyker: 1.55, slave_sacrificial: 1.50, geneseed: 1.55,
      livingCargo: 1.30, dataCharts: 1.20, rareMinerals: 1.25, ammo: 1.15,
      provisions: 0.65, materials: 0.65, holyGifts: 0.55, minerals: 0.60
    }
  },
  {
    key: "hook_cleaver",
    group: "Станция «Сумеречный Крюк»",
    name: "Железная Сеча (Яма и Разорители)",
    short: "Железная Сеча",
    reqPolicy: "forbidden",
    jurisdiction: "Станция отступников · 3-е Клеймо",
    spread: 0.20,
    brokerSkill: 42,
    maxRarity: 3,
    acceptsHeretic: true,
    acceptsXenos: true,
    acceptsContraband: true,
    desc: "Абордажники, наёмники и хозяева бойцовской ямы «Последний Варп-прыжок». Берут оружие, броню, взрывчатку, боевые стимуляторы, боевых рабов и выпивку.",
    demand: {
      weaponry: 1.35, armor: 1.35, ammo: 1.35, explosives: 1.35,
      slave_combat: 1.45, livingCargo: 1.25, medicaments: 1.25, provisions: 1.15,
      holyGifts: 0.40, dataCharts: 0.70, luxury: 0.80
    }
  },
  {
    key: "hook_leviathan",
    group: "Станция «Сумеречный Крюк»",
    name: "Доки «Чрево Левиафана» (Верфь)",
    short: "Чрево Левиафана",
    reqPolicy: "forbidden",
    jurisdiction: "Станция отступников · Сухие стапели",
    spread: 0.18,
    brokerSkill: 46,
    maxRarity: 3,
    acceptsHeretic: true,
    acceptsXenos: true,
    acceptsContraband: true,
    desc: "Вырубленные в древнем крейсере ремонтные доки. Чинят корабли всех мастей — но строго за запчасти, срезанные с судов узлы, адамантий, топливо и технорабов.",
    demand: {
      parts: 1.45, machinery: 1.35, slave_tech: 1.45, archeotech: 1.45,
      plasma: 1.35, fuel: 1.30, materials: 1.30, rareMinerals: 1.35,
      minerals: 1.25, livingCargo: 1.20, voidTrophies: 1.25, chemicals: 1.20,
      holyGifts: 0.35, luxury: 0.70
    }
  }
]);

export async function ensureSilenceReachTradeMarkets() {
  if (!globalThis.game?.user?.isGM || !globalThis.game?.settings) return false;
  let cur = [];
  try { cur = globalThis.game.settings.get(NS, "customTradeMarkets") || []; } catch { cur = []; }
  const existing = new Set((Array.isArray(cur) ? cur : []).map(m => m?.key));
  const additions = SILENCE_REACH_TRADE_MARKETS
    .filter(m => !existing.has(m.key))
    .map(m => ({ ...m, demand: { ...m.demand }, isCustom: true }));
  if (!additions.length) return false;
  await globalThis.game.settings.set(NS, "customTradeMarkets", [...(Array.isArray(cur) ? cur : []), ...additions]);
  return true;
}

/** Полный каталог 19 звёздных систем сектора «Предел Безмолвия». */
export function buildSilenceReachBlueprint() {
  const mkSys = (key, spec) => {
    const starId = docId();
    const bodies = spec.buildBodies(starId);
    const primaryStar = bodies.find(b => b.system?.bodyType === "star");
    return {
      key,
      name: spec.name,
      region: spec.region,
      pos: spec.pos,
      discovered: spec.discovered ?? true,
      flags: { key: !!spec.isKey, lost: !!spec.isLost },
      actorData: {
        name: spec.name,
        type: "starSystem",
        img: starSystemImg(primaryStar?.system?.starClass),
        flags: { [NS]: { sectorModel: SILENCE_REACH_MODEL_BY_KEY[key] ?? "none" } },
        ownership: { default: (spec.discovered ?? true) ? CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER : CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
        system: {
          sector: SECTOR_NAME,
          region: spec.region,
          dominantStar: bodies[0]?.name || spec.name,
          starConfig: spec.starConfig || "Одиночная",
          systemFeatures: spec.features || [],
          inhabitants: spec.inhabitants || [],
          xenosSpecies: spec.xenosSpecies || "",
          description: spec.desc || "",
          gmNotes: spec.gmNotes || "",
          discovered: spec.discovered ?? true,
          inProtectorate: false
        },
        items: bodies
      }
    };
  };

  const systems = [
    // ═══ I. РУБЕЖ АРКТУРИЯ ═════════════════════════════════════════════════
    mkSys("twilight_den", {
      name: "Сумеречный Затон",
      region: "Рубеж Арктурия",
      pos: [250, 345],
      inhabitants: ["pirates", "humans", "rogueTrader"],
      features: ["pirateDen", "haven"],
      desc: "Тусклый красный карлик в глубине ионной Туманности Савана. Для имперских реестров — пустая брошенная система без ценности; на деле здесь укрыта крупная независимая пиратская станция «Сумеречный Крюк», где сходятся корсары, контрабандисты, еретехи, дезертиры и вольные варбанды со всего Предела Безмолвия.",
      gmNotes: "Главная перевалочная гавань отступников в северной части сектора. Станция НЕ принадлежит Повелителям Ночи: «Первый Полумрак» стоит здесь на правах опасного гостя и платящего клиента, которого боятся и терпят в тяжёлых доках. Ионный фон Туманности Савана даёт −30 к дальним имперским ауспексам. На внешней орбите дрейфует древний спящий маяк 9-й роты VIII Легиона — он откликается только на нострамские коды.",
      buildBodies: (st) => {
        const nox = rid(), umbra = rid();
        return [
          starBody(st, "Сумеречный Затон", "redDwarf", { orbitalFeatures: "Тусклый красный карлик в плотной ионной пыли Туманности Савана." }),
          body(rid(), STATION_NAME, {
            bodyType: "station", zone: "innerCauldron", parentId: st,
            allegiance: "humans", stationType: "Вольная пиратская станция и гавань отступников",
            government: "Совет Трёх Клейм («Охотники Пустоты», «Пепельный Завет», «Железная Сеча»)",
            presence: "Независимая пиратская гавань отступников",
            population: { species: "Отступники, контрабандисты ксенотеха, культисты Хаоса, варвары-разорители, пустотники, наёмники", size: "около 65 тысяч жителей + экипажи до 15 кораблей" },
            description: "Исполинский выдолбленный никелевый астероид, сросшийся со ржавыми остовами приваренных имперских крейсеров и покосившимися готическими шпилями. Станция не принадлежит ни одной внешней фракции: её делят три правящие банды — Совет Трёх Клейм: контрабандисты ксенотеха «Охотники Пустоты», религиозный культ «Пепельный Завет» и варвары-абордажники «Железная Сеча». Под сводами гавани действует жёсткий закон — «сталь в ножнах в доках, кровь — на арене».",
            gmNotes: "Станция — полноценный нейтрально-криминальный хаб кампании (в духе Футфолла), где власть делят три банды (Клейма): (1) «Охотники Пустоты» барона Векса и еретеха Ворна-9 держат доки и чёрный рынок ксенотеха; (2) «Пепельный Завет» Проповедницы Марты Пепельной управляет нижними палубами и молельнями под теневым руководством советника из Несущих Слово (Тёмный Проповедник Кор-Малек, XVII Легион); (3) «Железная Сеча» вождя Торга «Кровавого Борта» контролирует пушки, абордажные роты и бойцовскую Яму. Повелители Ночи здесь не хозяева: «Первый Полумрак» терпят как опасного гостя и щедрого клиента.",
            resources: { plasteel: 40, promethium: 45, weapons: 40, manpower: 55, tech: 30, xenotech: 20, provisions: 25 },
            defense: { weapons: "снятые с остовов лэнс-батареи, макропушки и минные пояса", garrison: "наёмная стража Совета Клейм и абордажные роты корсаров", patrols: "3–5 рейдерских катеров и эскадрильи перехватчиков", strength: "Сильная" },
            improvements: [
              imp("Доки «Чрево Левиафана»", "infra", "Вырубленные в скале и корпусе крейсера стапели: ремонт, заправка и переоборудование кораблей без лишних вопросов.", { plasteel: 20, tech: 15 }),
              imp("Чёрный рынок «Ржавая Арка»", "decree", "Многоуровневый пассаж контрабандистов: трофейное оружие, аугметика, невольники и запрещённый ксенотех.", { weapons: 15, xenotech: 15 }),
              imp("Таверна-яма «Последний Варп-прыжок»", "raw", "Прокуренный зал в старом генераторном отсеке с бойцовской клеткой, вербовкой команд и торговлей слухами.", { manpower: 25 }),
              imp("Шпиль «Совета Трёх Клейм»", "military", "Верхняя цитадель управления гаванью, дальние глушители ауспексов и координация обороны.", { weapons: 10, tech: 10 }),
              imp("Тайный причал «Тёмный Шлюз»", "arcane", "Изолированный глубокий док для особо опасных клиентов (вроде Астартес-ренегатов), оплачиваемый отдельно.", { plasteel: 10, promethium: 15 }, { secret: true })
            ]
          }, { img: HOOK_ART.exterior }),
          body(nox, "Нокс-IV", {
            zone: "primaryBiosphere", parentId: st,
            bodySize: "large", gravity: "normal", atmospherePresence: "thin", atmosphereType: "tainted",
            climate: "cold", habitability: "trappedWater", worldEnv: "ice",
            allegiance: "abandoned", presence: "заледенелые склады прометия",
            description: "Сумеречный ледяной мир под вечно тёмным небом. На полюсах сохранились старые буровые вышки эпохи Великого Крестового похода.",
            resources: { promethium: 45, ore: 35 }
          }),
          body(rid(), "Осколки Завесы", {
            bodyType: "asteroidBelt", zone: "primaryBiosphere", parentId: st,
            description: "Густой металлический пояс, идеально поглощающий сенсорные сигнатуры.",
            resources: { ore: 40, adamantium: 20 }
          }),
          body(umbra, "Умбра-Прайм", {
            bodyType: "gasGiant", zone: "outerReaches", parentId: st,
            bodySize: "vast", gravity: "high", climate: "cold", exotic: true,
            description: "Лилово-синий газовый гигант, из верхних слоёв которого «Первый Полумрак» черпает топливо.",
            resources: { phlogiston: 60, promethium: 30 }
          }),
          body(rid(), "Тень Клыка", {
            bodyType: "moon", zone: "outerReaches", parentId: umbra,
            bodySize: "small", gravity: "low", atmospherePresence: "none", climate: "ice", worldEnv: "dead",
            description: "Угольно-чёрная луна — идеальный наблюдательный пост у точки выхода из варпа."
          }),
          body(rid(), "Маяк Девятой Роты", {
            bodyType: "anomaly", zone: "outerReaches", parentId: st,
            scouted: false, signal: true,
            description: "Прерывистый зашифрованный импульс на древней частоте эпохи Крестового похода.",
            gmNotes: "Дрейфующий стазис-контейнер времён Трамаса: внутри 4 неповреждённые капсулы геносемени VIII Легиона, нострамская глефа и звёздная карта, ведущая к тайной системе «Ковчег Молчания»!",
            resources: { archeotech: 55 }
          })
        ];
      }
    }),

    mkSys("navigator_eye", {
      name: "Око Навигатора",
      region: "Рубеж Арктурия",
      pos: [660, 212],
      isKey: true,
      inhabitants: ["imperium", "rogueTrader"],
      features: ["starfarers", "bountiful"],
      desc: "Ослепительный голубой гигант, служащий последним стабильным ориентиром в тёмном небе Нигилуса. Здесь возвышается цитадель Дома Влавствующих — гильдии Навигаторов, продающей маршруты и карты за золото и тайны.",
      gmNotes: "Личная ветка Рипсидии Офферед! Матриарх Башни Влавствующих знает о её исчезновении и считает её ценным активом (или беглянкой). В архивах Башни хранится засекреченный маршрут к системе «Ковчег Молчания».",
      buildBodies: (st) => {
        const kal = rid(), bor = rid();
        return [
          starBody(st, "Астра-Люкс", "blueGiant", { orbitalFeatures: "Сверхъяркий голубой гигант — естественный маяк для слепых прыжков." }),
          body(rid(), "Пепельный Порог", {
            zone: "innerCauldron", parentId: st,
            bodySize: "small", gravity: "normal", atmospherePresence: "thin", atmosphereType: "deadly",
            climate: "burning", habitability: "inhospitable", worldEnv: "dead",
            description: "Раскалённый базальтовый мир с реками магмы вблизи голубого гиганта.",
            resources: { adamantium: 45, ore: 50 }
          }),
          body(rid(), "Башня Влавствующих", {
            bodyType: "station", zone: "primaryBiosphere", parentId: st,
            allegiance: "imperial", stationType: "Цитадель Навигаторов и астропатический хор",
            government: "Матриарх Дома Влавствующих", presence: "Орбитальный шпиль Навигаторов",
            population: { species: "люди, Навигаторы, слуги Дома", size: "десятки тысяч" },
            description: "Роскошная и мрачная станция-шпиль из белого мрамора и латуни с гигантским окулумом наблюдения. Сюда стекаются вольные торговцы и капитаны за свежими картами течений.",
            gmNotes: "Связь с Рипсидией Офферед: внутри архива хранятся карты скрытых троп Рубежа Арктурия (включая «Ковчег Молчания»). Дом нанимает телохранителей и охотников — можно проникнуть, шантажировать или заключить теневую сделку.",
            resources: { tech: 35, archeotech: 25, manpower: 20 },
            defense: { weapons: "тяжёлые макробатареи и пустотные щиты", garrison: "домашняя гвардия Влавствующих", patrols: "2 курьерских фрегата", strength: "Сильная" },
            improvements: [
              imp("Астрографический архив", "research", "Сводка варп-течений Нигилуса.", { tech: 20 }),
              imp("Запечатанные карты Рубежа", "arcane", "Засекреченный сейф с координатами Ковчега Молчания.", { archeotech: 20 }, { secret: true })
            ]
          }),
          body(kal, "Каллиста", {
            zone: "primaryBiosphere", parentId: st,
            bodySize: "large", gravity: "normal", atmospherePresence: "moderate", atmosphereType: "pure",
            climate: "temperate", habitability: "verdant", worldClass: "civilised", worldEnv: "ocean",
            tithe: "decumaSecundus", allegiance: "imperial", government: "Торговый Совет Каллисты",
            presence: "Цивилизованный мир-архипелаг",
            population: { species: "люди", size: "120 миллионов" },
            description: "Богатый океанический мир с городами на скалистых островах и космопортами, обслуживающими Башню Влавствующих.",
            resources: { provisions: 40, manpower: 35, plasteel: 20, organics: 30 },
            defense: { weapons: "орбитальные платформы ПКО", garrison: "СПО Каллисты", patrols: "системные корветы", strength: "Умеренная" },
            improvements: [
              imp("Орбитальные космопорты", "infra", "Приём торговых конвоев и снабжение.", { plasteel: 10, provisions: 15 }),
              imp("Морские фермы", "raw", "Обильная добыча провизии и органики.", { provisions: 25, organics: 15 })
            ]
          }),
          body(bor, "Борей", {
            bodyType: "gasGiant", zone: "outerReaches", parentId: st,
            bodySize: "gargantuan", gravity: "high", climate: "ice",
            description: "Холодный голубоватый газовый гигант с яркими ледяными кольцами.",
            resources: { phlogiston: 50 }
          }),
          body(rid(), "Эхо Астрономикона", {
            bodyType: "anomaly", zone: "outerReaches", parentId: st,
            scouted: false, signal: true,
            description: "Странная золотистая рябь на краю системы, сводящая с ума неподготовленных псайкеров.",
            gmNotes: "Осколок психического резонанса от разорванного хора астропатов; Навигатор, изучивший его, получает +10 к навигации в Рубеже Арктурия."
          })
        ];
      }
    }),

    mkSys("thramas_wedge", {
      name: "Порог Скорби",
      region: "Рубеж Арктурия",
      pos: [445, 435],
      starConfig: "Тесная двойная",
      inhabitants: ["uninhabited", "astartes"],
      features: ["ruinedEmpire", "illOmened"],
      desc: "Мёртвая двойная оранжево-красная система, усеянная обломками древнего флота с давно забытой войны. Имперские лоции предписывают проходить Порог Скорби без остановки.",
      gmNotes: "ДРЕВНЕЕ ПОЛЕ БИТВЫ ТРАМАССКОГО КРЕСТОВОГО ПОХОДА И ЗАСАДА ТЁМНЫХ АНГЕЛОВ! На дальней орбите прячется стелс-станция «Дозор Калибана», с которой ударный отряд Тёмных Ангелов (или их наследников) отслеживает активность Повелителей Ночи в Пределе Безмолвия.",
      buildBodies: (st) => {
        const st2 = rid();
        return [
          starBody(st, "Скорбь-Альфа", "orangeDwarf", { starGroup: 0, orbitalFeatures: "Тесная двойная пара — оранжевый и красный карлики." }),
          starBody(st2, "Скорбь-Бета", "redDwarf", { starGroup: 0 }),
          body(rid(), "Кровопад", {
            zone: "primaryBiosphere", parentId: st,
            bodySize: "large", gravity: "normal", atmospherePresence: "thin", atmosphereType: "toxic",
            climate: "cold", habitability: "inhospitable", worldEnv: "dead",
            allegiance: "abandoned", presence: "руины: остекленевшие бастионы древней войны",
            description: "Разбомбленный десять тысяч лет назад мир-поле боя. Поверхность устлана остекленевшими кратерами и ржавыми остовами древней бронетехники.",
            gmNotes: "Под руинами Цитадели Четвёртой Тени лежат трофейные комплекты древней силовой брони Mk IV/V и плазменное оружие времён Трамасского крестового похода (I против VIII Легиона), но зону периодически прочёсывают разведчики Тёмных Ангелов.",
            resources: { archeotech: 60, ore: 30, weapons: 20 }
          }),
          body(rid(), "Пепельный Предел", {
            zone: "innerCauldron", parentId: st,
            bodySize: "small", gravity: "normal", atmospherePresence: "none",
            climate: "ice", habitability: "inhospitable", worldEnv: "ice",
            allegiance: "abandoned", presence: "скованная льдом каменистая планета",
            description: "Вымороженный мир со следами орбитальной бомбардировки на тёмной стороне.",
            resources: { ore: 35, plasteel: 15 }
          }),
          body(rid(), "Кладбище «Меча и Когтя»", {
            bodyType: "derelict", zone: "primaryBiosphere", parentId: st,
            scouted: false, signal: true, allegiance: "abandoned",
            stationType: "Расколотый ударный крейсер древней эпохи",
            description: "Исполинский остов боевого корабля Легионес Астартес, дрейфующий в облаке мёртвого металла.",
            gmNotes: "Корпус крейсера VIII Легиона, протараненного фрегатом Тёмных Ангелов времён Ереси. Внутри запертые сервиторы, стазис-арсенал и спящий дредноут, сошедший с ума в темноте.",
            resources: { archeotech: 50, plasteel: 40, weapons: 30 }
          }),
          body(rid(), "Дозор Калибана", {
            bodyType: "station", zone: "outerReaches", parentId: st,
            scouted: false, signal: true, allegiance: "astartes",
            stationType: "Скрытый наблюдательный пост Тёмных Ангелов",
            government: "Капеллан-Дознаватель I Легиона", presence: "Тайная база охотников",
            population: { species: "Адептус Астартес (Тёмные Ангелы)", size: "отделение ветеранов и сервиторы" },
            description: "Чёрная угловатая станция с поглощающей обшивкой, затаившаяся в гравитационной тени внешнего газового гиганта.",
            gmNotes: "ГЛАВНАЯ УГРОЗА ОТ I ЛЕГИОНА: Тёмные Ангелы уже засекли следы «Первого Полумрака» у Рэнос Прайм и ищут точную позицию «Сумеречного Затона». Взятие этой станции даст ценнейшие разведданные и трофеи — либо станет смертельной ловушкой.",
            resources: { weapons: 35, tech: 35, archeotech: 30 },
            defense: { weapons: "скрытые лэнс-излучатели и торпедные аппараты", garrison: "отделение Тёмных Ангелов с терминатором-командиром", patrols: "стелс-катер", strength: "Сильная" }
          }),
          body(rid(), "Титан-IX", {
            bodyType: "gasGiant", zone: "outerReaches", parentId: st,
            bodySize: "vast", gravity: "high", climate: "cold",
            description: "Огромный тусклый газовый гигант, чьё магнитное поле мешает дальнему сканированию.",
            resources: { phlogiston: 40 }
          })
        ];
      }
    }),

    mkSys("gloomdale", {
      name: "Мракодол",
      region: "Рубеж Арктурия",
      pos: [850, 375],
      inhabitants: ["imperium"],
      features: ["gravityTides"],
      desc: "Холодный белый карлик на стыке трёх субсекторов. Укреплённый мир-крепость Бастион Арктурия и орбитальный Порт-Сторож остаются главным военным замком Имперского Флота в северной половине Предела.",
      gmNotes: "Здесь базируется фрегат «Неусыпный Меч Терры» (актёр уже есть в мире!). Командор-капитан Арктурии пытается удерживать порядок силами двух потрёпанных эсминцев и отчаянно нуждается в провизии и ремонте.",
      buildBodies: (st) => {
        const bast = rid();
        return [
          starBody(st, "Мракодол", "whiteDwarf", { orbitalFeatures: "Плотный белый карлик с резкими гравитационными приливами." }),
          body(bast, "Бастион Арктурия", {
            zone: "innerCauldron", parentId: st,
            bodySize: "large", gravity: "high", atmospherePresence: "moderate", atmosphereType: "tainted",
            climate: "cold", habitability: "limitedEcosystem", worldClass: "fortress", worldEnv: "ice",
            tithe: "aptusNon", allegiance: "imperial", government: "Лорд-Кастелян Арктурии",
            presence: "Мир-крепость Империума",
            population: { species: "люди (гарнизон и военные семьи)", size: "18 миллионов" },
            description: "Закованный в ледники и ферробетон мир-цитадель. Вся поверхность испещрена бункерами, аэродромами «Валькирий» и пусковыми шахтами ПКО.",
            gmNotes: "Лобовой штурм бессмысленен, но гарнизон истощён после потери связи с Террой; психологический террор, диверсия на Порту-Стороже или захват конвоев с «Жатвы Севера» выманивают фрегаты из-под защиты пушек.",
            resources: { weapons: 55, plasteel: 40, manpower: 45 },
            defense: { weapons: "тяжёлые орбитальные батареи ПКО", garrison: "3 полка арктурийских гренадеров", patrols: "фрегат «Неусыпный Меч Терры» и системные корветы", strength: "Грозная" },
            improvements: [
              imp("Цитадель-бастион", "military", "Укреплённая сеть планетарной обороны.", { weapons: 20, manpower: 15 }),
              imp("Арсенал сектора", "manufactory", "Производство боеприпасов и брони.", { weapons: 30, plasteel: 20 })
            ]
          }),
          body(rid(), "Шлак-2", {
            bodyType: "moon", zone: "innerCauldron", parentId: bast,
            bodySize: "small", gravity: "low", atmospherePresence: "heavy", atmosphereType: "toxic",
            climate: "cold", habitability: "inhospitable", worldEnv: "dead",
            description: "Отравленная промышленными сбросами луна с автоматическими насосными станциями.",
            resources: { promethium: 30, ore: 25 }
          }),
          body(rid(), "Порт-Сторож", {
            bodyType: "station", zone: "primaryBiosphere", parentId: st,
            allegiance: "imperial", stationType: "Военно-морская база и ремонтные доки",
            government: "Адмиралтейство Предела", presence: "Флотский узел",
            population: { species: "люди (офицеры и пустотники)", size: "40 тысяч" },
            description: "Тяжёлая станция Имперского Флота с полуразбитым внешним кольцом доков и таможенными заставами.",
            resources: { plasteel: 25, tech: 20, weapons: 20 },
            defense: { weapons: "макропушки и эскадрильи «Фурий»", garrison: "морская пехота флота", patrols: "мониторы", strength: "Сильная" }
          }),
          body(rid(), "Аквилон-IV", {
            zone: "outerReaches", parentId: st,
            bodySize: "large", gravity: "normal", atmospherePresence: "thin", atmosphereType: "pure",
            climate: "ice", habitability: "trappedWater", worldEnv: "ice",
            allegiance: "imperial", presence: "наблюдательный ледяной форпост и водозаборники",
            description: "Дальняя ледяная планета, откуда фрегаты Мракодола набирают воду для реакторов и прячут сигнальные буи.",
            resources: { promethium: 25, ore: 20 }
          }),
          body(rid(), "Железный Венец", {
            bodyType: "asteroidBelt", zone: "outerReaches", parentId: st,
            description: "Богатый железной рудой пояс, где ходят конвойные рудовозы.",
            resources: { ore: 55, plasteel: 15 }
          })
        ];
      }
    }),

    mkSys("curze_crypt", {
      name: "Ковчег Молчания",
      region: "Рубеж Арктурия",
      pos: [835, 190],
      discovered: false,
      inhabitants: ["uncharted"],
      features: ["stellarAnomaly", "warpStasis"],
      desc: "Мёртвая нейтронная звезда, вымаранная со всех имперских карт М42. Глухое и неестественно тихое место вдали от обычных течений варпа.",
      gmNotes: "СЕКРЕТНЫЙ ТАЙНИК VIII ЛЕГИОНА (скрыт от игроков, пока они не найдут координаты в Маяке Девятой Роты или Башне Влавствующих). Запечатанный ещё до падения Нострамо реликварий времён Конрада Кёрза и остов фрегата «Ночной Плач».",
      buildBodies: (st) => [
        starBody(st, "Холодный Судья", "neutronStar", { orbitalFeatures: "Бешеный гравитационный колодец и мёртвое синее сияние." }),
        body(rid(), "Осколок-VIII", {
          zone: "primaryBiosphere", parentId: st,
          bodySize: "small", gravity: "high", atmospherePresence: "none", climate: "ice",
          habitability: "inhospitable", worldEnv: "dead", scouted: false,
          allegiance: "abandoned", presence: "запечатанное хранилище древней эпохи",
          description: "Чёрная адамантиевая глыба, искусственно выжженная и испещрённая стёртыми барельефами.",
          gmNotes: "Тайный бункер-реликварий VIII Легиона времён Кёрза: нострамская сталь, когитатор с пророчествами, 2 комплекта терминаторской брони «Катафракт» (нуждаются в ремонте у Драйзена), защищён древними ловушками и авто-стражами.",
          resources: { archeotech: 85, adamantium: 60, weapons: 45 }
        }),
        body(rid(), "«Ночной Плач»", {
          bodyType: "derelict", zone: "primaryBiosphere", parentId: st,
          scouted: false, signal: true, allegiance: "abandoned",
          stationType: "Остов ударного фрегата VIII Легиона",
          description: "Неподвижный силуэт древнего корабля в синеватом свете нейтронной звезды.",
          gmNotes: "Внутри можно снять исправный древний компонент корабля (ауспекс или плазменный привод) для «Первого Полумрака».",
          resources: { archeotech: 50, tech: 35 }
        }),
        body(rid(), "Бастион Ночи", {
          bodyType: "station", zone: "outerReaches", parentId: st,
          scouted: false, signal: true, allegiance: "abandoned",
          stationType: "Орбитальный страж-бастион эпохи Ереси",
          description: "Застывшая чёрная орудийная платформа с мёртвыми люмен-окнами на дальней орбите тайника.",
          resources: { weapons: 30, plasteel: 25, archeotech: 35 }
        }),
        body(rid(), "Тихий Саван", {
          bodyType: "gasGiant", zone: "outerReaches", parentId: st,
          bodySize: "vast", gravity: "high", climate: "ice", scouted: false,
          description: "Бледно-синий безмолвный газовый гигант, чьи ледяные кольца скрывают тайный ковчег от дальнего сканирования.",
          resources: { phlogiston: 45, promethium: 20 }
        }),
        body(rid(), "Воронка Истины", {
          bodyType: "gravityRiptide", zone: "outerReaches", parentId: st,
          scouted: false,
          description: "Смертельно опасные гравитационные сдвиги, рвущие неосторожные корпуса."
        })
      ]
    }),

    // ═══ II. МАРКА РЭНОС ═══════════════════════════════════════════════════
    mkSys("renos", {
      name: "Рэнос",
      region: "Марка Рэнос",
      pos: [485, 705],
      isKey: true,
      inhabitants: ["imperium", "mechanicus"],
      features: ["bountiful"],
      desc: "Столичная система Марки Рэнос и крупнейший оплот человечества во всём Пределе Безмолвия. Миллиарды душ теснятся в шпилях Рэнос Прайм — прежде всего в гигантском Улье «Зайрокс» и величественном Храме Анима-Сигнус.",
      gmNotes: "КЛЮЧЕВАЯ АРЕНА КАМПАНИИ (привязана к существующим сценам мира: Улей «Зайрокс», Храм Анима-Сигнус, Энергоядро Улья!). Губернатор и Совет Шпилей панически боятся голода и бунтов: поставки с «Жатвы Севера» нестабильны, а в нижних уровнях уже шепчутся о «Детях Теней».",
      buildBodies: (st) => {
        const prime = rid(), gas = rid();
        return [
          starBody(st, "Рэнос", "yellowDwarf", { orbitalFeatures: "Спокойный жёлтый карлик — сердце имперской Марки." }),
          body(rid(), "Рэнос I", {
            zone: "innerCauldron", parentId: st,
            bodySize: "small", gravity: "normal", atmospherePresence: "thin", atmosphereType: "corrosive",
            climate: "burning", habitability: "inhospitable", worldEnv: "dead",
            description: "Опалённый лавовый шар у самой звезды, богатый тугоплавкими рудами.",
            resources: { ore: 55, adamantium: 35 }
          }),
          body(prime, "Рэнос Прайм", {
            zone: "primaryBiosphere", parentId: st,
            bodySize: "large", gravity: "normal", atmospherePresence: "heavy", atmosphereType: "tainted",
            climate: "temperate", habitability: "limitedEcosystem", worldClass: "hive", worldEnv: "temperate",
            tithe: "exactisSecundus", allegiance: "imperial", government: "Планетарный Губернатор и Совет Шпилей",
            presence: "Мир-улей (Улей «Зайрокс», Храм Анима-Сигнус)",
            population: { species: "люди", size: "14 миллиардов (улей-город)" },
            description: "Перенаселённый мир-улей с закопчёнными небесами и шпилями, пробивающими смог. Главный центр власти — Улей «Зайрокс», чьи фабрики питаются от колоссального Энергоядра Улья, а духовенство стянуто вокруг Храма Анима-Сигнус.",
            gmNotes: "Уязвимое место — Энергоядро Улья «Зайрокс» и зависимость от продовольствия с «Жатвы Севера». Повелители Ночи могут посеять всеобщий ужас, отрубив свет и вокс, либо подчинить Совет Шпилей шантажом. Под Храмом Анима-Сигнус спрятан древний пси-реликвийный склеп.",
            resources: { manpower: 95, plasteel: 70, weapons: 55, tech: 40, ore: 30 },
            defense: { weapons: "орбитальные лэнс-форты над Ульем «Зайрокс»", garrison: "12 полков СПО и Адептус Арбитрес", patrols: "системные мониторы и эскадрильи перехватчиков", strength: "Грозная", notes: "При падении Энергоядра Улья наземная ПКО слепнет на 1d5 часов." },
            improvements: [
              imp("Улей «Зайрокс» и мануфактории", "manufactory", "Сердце индустрии Марки Рэнос.", { plasteel: 35, weapons: 25, manpower: 30 }),
              imp("Храм Анима-Сигнус", "faith", "Главный собор Экклезиархии; сдерживает панику населения.", { manpower: 15 }),
              imp("Энергоядро Улья", "infra", "Древний геотермально-плазменный реактор, питающий шпиль и щиты.", { tech: 20, plasteel: 15 }),
              imp("Тайный склеп Анима-Сигнус", "arcane", "Запечатанное хранилище реликвий под алтарём.", { archeotech: 30 }, { secret: true })
            ]
          }),
          body(rid(), "Зайрокс-Луна", {
            bodyType: "moon", zone: "primaryBiosphere", parentId: prime,
            bodySize: "small", gravity: "low", atmospherePresence: "thin", atmosphereType: "toxic",
            climate: "cold", habitability: "inhospitable", worldClass: "mining", worldEnv: "dead",
            allegiance: "imperial", government: "Горный синдикат Рэноса", presence: "Добывающая луна и склады",
            population: { species: "люди (шахтёры и каторжники)", size: "800 тысяч" },
            description: "Изрытая шахтами луна на орбите Рэнос Прайм с перевалочными резервуарами прометия.",
            resources: { ore: 45, promethium: 40 }
          }),
          body(rid(), "Кольцо Десятины", {
            bodyType: "station", zone: "primaryBiosphere", parentId: st,
            allegiance: "imperial", stationType: "Орбитальный порт и склады Десятины",
            government: "Адептус Администратум", presence: "Перевалочная станция",
            population: { species: "люди", size: "65 тысяч" },
            description: "Огромное орбитальное кольцо, где скапливаются десятилетние недовывезенные запасы имперской десятины — золото, оружие, пласталь и рабы.",
            gmNotes: "Невероятно лакомая цель для дерзкого абордажа: десятину не забирали с момента открытия Великого Разлома!",
            resources: { plasteel: 30, weapons: 30, provisions: 20 }
          }),
          body(gas, "Рэнос-V", {
            bodyType: "gasGiant", zone: "outerReaches", parentId: st,
            bodySize: "vast", gravity: "high", climate: "cold",
            description: "Янтарный газовый гигант, у которого держатся топливные баржи.",
            resources: { phlogiston: 55, promethium: 25 }
          }),
          body(rid(), "Вуаль Рэноса", {
            bodyType: "dustCloud", zone: "outerReaches", parentId: st,
            description: "Пылевая завеса у внешней границы системы — удобная точка скрытого сближения."
          })
        ];
      }
    }),

    mkSys("aquila_crown", {
      name: "Венец Аквилы",
      region: "Марка Рэнос",
      pos: [285, 635],
      inhabitants: ["imperium"],
      features: ["haven"],
      desc: "Сияющая белая звезда и мир-собор, ставший духовным оплотом отрезанной Марки. Миллионы паломников и фанатиков верят, что сам Император хранит золотые шпили Венца Аквилы от тьмы Нигилуса.",
      gmNotes: "Привязано к папке актёров «Венец Аквилы». Идеальная цель для доктрины ужаса Повелителей Ночи: показательная казнь кардинала или осквернение вокс-собора обрушит боевой дух всей Марки Рэнос.",
      buildBodies: (st) => {
        const crown = rid();
        return [
          starBody(st, "Аквила Люмен", "whiteStar", { orbitalFeatures: "Яркая белая звезда, почитаемая паломниками как Знак Трона." }),
          body(crown, "Венец Аквилы", {
            zone: "primaryBiosphere", parentId: st,
            bodySize: "large", gravity: "normal", atmospherePresence: "moderate", atmosphereType: "pure",
            climate: "temperate", habitability: "verdant", worldClass: "cardinal", worldEnv: "temperate",
            tithe: "solutioExtremis", allegiance: "imperial", government: "Кардинал-Регент и Конклав Экклезиархии",
            presence: "Кардинальский мир-собор",
            population: { species: "люди (духовенство, паломники, ополчение)", size: "450 миллионов" },
            description: "Величественный мир из белого известняка, исполинских готических соборов и монастырских цитаделей. Воздух пропитан ладаном и хорами проповедников.",
            gmNotes: "Здесь расквартирован конвент Сестёр Битвы (Адепта Сороритас) и хранятся священные реликвии — ценная добыча или рычаг давления.",
            resources: { manpower: 55, provisions: 40, archeotech: 20, plasteel: 20 },
            defense: { weapons: "соборные лэнс-шпили", garrison: "конвент Сороритас и фанатики Фратерис Милиция", patrols: "вооружённые паломнические галеоны", strength: "Сильная" },
            improvements: [
              imp("Великий Собор Аквилы", "faith", "Духовное сердце сектора, укрепляет порядок.", { manpower: 25 }),
              imp("Монастырские житницы", "raw", "Запасы зерна и медикаментов.", { provisions: 30 })
            ]
          }),
          body(rid(), "Нива Праведных", {
            bodyType: "moon", zone: "primaryBiosphere", parentId: crown,
            bodySize: "small", gravity: "normal", atmospherePresence: "moderate", atmosphereType: "pure",
            climate: "temperate", habitability: "verdant", worldClass: "agri", worldEnv: "temperate",
            allegiance: "imperial", presence: "Агро-спутник соборов",
            population: { species: "люди", size: "12 миллионов" },
            description: "Зелёная луна, покрытая монастырскими садами и полями.",
            resources: { provisions: 45, organics: 35 }
          }),
          body(rid(), "Колокол Веры", {
            bodyType: "station", zone: "primaryBiosphere", parentId: st,
            allegiance: "imperial", stationType: "Орбитальный вокс-маяк и собор-станция",
            government: "Экклезиархия", presence: "Пропагандистский ретранслятор",
            population: { species: "люди", size: "15 тысяч" },
            description: "Золочёная станция, круглосуточно транслирующая литании на всю систему.",
            gmNotes: "Если Повелители Ночи захватят «Колокол Веры» — смогут обрушить вокс-крики и трансляции казней прямо в каждый дом Венца Аквилы!"
          }),
          body(rid(), "Осанна", {
            bodyType: "gasGiant", zone: "outerReaches", parentId: st,
            bodySize: "vast", gravity: "high", climate: "cold",
            description: "Величественный палевый газовый гигант с золотистыми кольцами, мимо которого идут паломнические караваны.",
            resources: { phlogiston: 45, promethium: 25 }
          }),
          body(rid(), "«Свет Мучеников»", {
            bodyType: "derelict", zone: "outerReaches", parentId: st,
            scouted: false, signal: true, allegiance: "abandoned",
            stationType: "Остов паломнического транспорта",
            description: "Дрейфующий корпус лайнера со следами тонких режущих пробоин — явно не имперского оружия.",
            gmNotes: "След недавнего налёта Друкхари из системы «Багровый Кокон» — выживших забрали живьём в Комморру."
          })
        ];
      }
    }),

    mkSys("northern_harvest", {
      name: "Жатва Севера",
      region: "Марка Рэнос",
      pos: [685, 625],
      inhabitants: ["imperium", "rogueTrader"],
      features: ["bountiful", "starfarers"],
      desc: "Плодородный перекрёсток торговых путей между Рэнос Прайм, Мракодолом и Феррум-Ноктис. Океанический агримир Жатва Севера кормит миллиарды жителей Улья «Зайрокс».",
      gmNotes: "СТРАТЕГИЧЕСКОЕ ГОРЛЫШКО СЕКТОРА: тот, кто держит или грабит «Жатву Севера», держит за глотку и Рэнос Прайм, и гарнизон Мракодола. Рота Сколопендры с Виридиса тайно готовит заражение здешних урожаев.",
      buildBodies: (st) => [
        starBody(st, "Гелиос-Младший", "yellowDwarf"),
        body(rid(), "Жатва Севера", {
          zone: "primaryBiosphere", parentId: st,
          bodySize: "large", gravity: "normal", atmospherePresence: "moderate", atmosphereType: "pure",
          climate: "temperate", habitability: "verdant", worldClass: "agri", worldEnv: "ocean",
          tithe: "exactisTertius", allegiance: "imperial", government: "Аграрный Консорциум",
          presence: "Агримир-житница",
          population: { species: "люди", size: "90 миллионов" },
          description: "Планета тёплых морей, плавучих водорослевых ферм и бесконечных хлебных архипелагов. Огромные грузовые лихтеры ежедневно поднимают зерно на орбиту.",
          resources: { provisions: 95, organics: 70, manpower: 30 },
          defense: { weapons: "лёгкие орбитальные батареи", garrison: "местная стража и наёмники", patrols: "2 вооружённых транспорта", strength: "Умеренная" },
          improvements: [
            imp("Океанские агрокомбинаты", "raw", "Главный источник продовольствия в секторе.", { provisions: 50, organics: 30 }),
            imp("Зерновые элеваторы на орбите", "infra", "Быстрая погрузка конвоев.", { provisions: 20 })
          ]
        }),
        body(rid(), "Фактория «Золотой Якорь»", {
          bodyType: "station", zone: "primaryBiosphere", parentId: st,
          allegiance: "rogueTrader", stationType: "Торговая станция Вольных Торговцев",
          government: "Синдикат Вольных Капитанов", presence: "Коммерческий порт",
          population: { species: "люди", size: "30 тысяч" },
          description: "Оживлённая перевалочная станция, где торгуют провизией, запчастями и слухами без лишних вопросов.",
          resources: { provisions: 25, plasteel: 20, tech: 15 }
        }),
        body(rid(), "Вердант-III", {
          zone: "primaryBiosphere", parentId: st,
          bodySize: "large", gravity: "high", atmospherePresence: "heavy", atmosphereType: "tainted",
          climate: "hot", habitability: "verdant", worldClass: "feral", worldEnv: "jungle",
          allegiance: "humans", presence: "Дикие племена в хищных джунглях",
          population: { species: "люди (дикари)", size: "2 миллиона" },
          description: "Непроходимые изумрудные джунгли с гигантскими хищниками — источник редких ядов и биообразцов.",
          gmNotes: "Отличное место для охоты и экспериментов Гемункула Церейны: местные токсины и мегафауна бесценны.",
          resources: { organics: 65, manpower: 15 }
        }),
        body(rid(), "Сеятель-IV", {
          bodyType: "gasGiant", zone: "outerReaches", parentId: st,
          bodySize: "vast", gravity: "high", climate: "temperate",
          description: "Обширный зелёно-голубой газовый гигант с атмосферными заправщиками для зерновозов.",
          resources: { phlogiston: 50, promethium: 30 }
        }),
        body(rid(), "Зерновой Пояс", {
          bodyType: "asteroidBelt", zone: "outerReaches", parentId: st,
          description: "Разреженный пояс, где часто прячутся рейдеры в ожидании зерновозов.",
          resources: { ore: 30 }
        })
      ]
    }),

    mkSys("valdran_chains", {
      name: "Кандалы Валдрана",
      region: "Марка Рэнос",
      pos: [330, 865],
      inhabitants: ["imperium", "pirates"],
      features: ["warpTurbulence", "pirateDen"],
      desc: "Раздутый багровый гигант у самого края Пелены Разлома. Каторжный мир-тюрьма и ядовитые прометиевые промыслы живут под вечным кровавым сиянием Цикатрикса.",
      gmNotes: "Идеальный «источник кадров» для «Первого Полумрака»: можно устроить побег на каторжном мире, захватить тысячи отчаянных головорезов в экипаж и разграбить склады адамантия.",
      buildBodies: (st) => [
        starBody(st, "Валдран", "redGiant", { orbitalFeatures: "Умирающий красный гигант, заливающий систему кровавым светом." }),
        body(rid(), "Кандалы Валдрана", {
          zone: "primaryBiosphere", parentId: st,
          bodySize: "large", gravity: "high", atmospherePresence: "moderate", atmosphereType: "tainted",
          climate: "hot", habitability: "limitedEcosystem", worldClass: "penal", worldEnv: "desert",
          tithe: "decumaExtremis", allegiance: "imperial", government: "Комендатура Адептус Арбитрес",
          presence: "Мир-тюрьма и рудники",
          population: { species: "люди (каторжники и надзиратели)", size: "35 миллионов" },
          description: "Выжженная пустыня с укреплёнными лагерями-шахтами и куполами надзирателей. В пустошах уже действуют банды беглых каторжников.",
          resources: { adamantium: 55, ore: 65, manpower: 60 },
          defense: { weapons: "орбитальные глушилки и точечные батареи", garrison: "роты Арбитрес и штрафные отряды", patrols: "1 сторожевой корвет", strength: "Умеренная" },
          improvements: [
            imp("Адамантиевые копи", "raw", "Каторжная добыча сверхпрочного металла.", { adamantium: 35, ore: 30 })
          ]
        }),
        body(rid(), "Серный Котёл", {
          zone: "innerCauldron", parentId: st,
          bodySize: "large", gravity: "normal", atmospherePresence: "heavy", atmosphereType: "toxic",
          climate: "hot", habitability: "inhospitable", worldEnv: "dead",
          allegiance: "imperial", presence: "автоматические буровые прометия",
          description: "Затянутый жёлто-зелёным едким смогом мир, богатейший на сырой прометий.",
          resources: { promethium: 75, ore: 25 }
        }),
        body(rid(), "Ордонанс-Бастион Валдрана", {
          bodyType: "station", zone: "primaryBiosphere", parentId: st,
          allegiance: "imperial", stationType: "Сторожевой бастион Арбитрес",
          government: "Адептус Арбитрес", presence: "Дозорная станция блокады",
          population: { species: "люди (надзиратели и пустотники)", size: "12 тысяч" },
          description: "Бронированный сторожевой бастион на подходе к Валдрану, отслеживающий побеги с каторги.",
          defense: { weapons: "тяжёлые макропушки", garrison: "отряды Арбитрес", strength: "Умеренная" }
        }),
        body(rid(), "Причал Безликих", {
          bodyType: "station", zone: "outerReaches", parentId: st,
          scouted: false, signal: true, allegiance: "humans",
          stationType: "Скрытая пиратская перевалочная база",
          government: "Атаман Бракк", presence: "Логово контрабандистов",
          population: { species: "люди, мутанты", size: "6 тысяч" },
          description: "Сваренная из трёх списанных рудовозов база в тени внешнего пояса.",
          gmNotes: "Мелкая пиратская шайка, которую варбанда может легко подмять под себя в качестве вассалов и доносчиков.",
          resources: { promethium: 20, weapons: 15, manpower: 20 }
        }),
        body(rid(), "Шёпот Цикатрикса", {
          bodyType: "anomaly", zone: "outerReaches", parentId: st,
          scouted: false, signal: true,
          description: "Пульсирующий алый разрыв на кромке гравитационного колодца.",
          gmNotes: "Местный «клапан» Разлома — при проходе рядом корабельная Завеса растёт, но иногда из него выносит древние обломки из Империума Санктус."
        })
      ]
    }),

    mkSys("condemned_ix", {
      name: "Осуждённый-IX",
      region: "Марка Рэнос",
      pos: [785, 895],
      isLost: true,
      inhabitants: ["uninhabited"],
      features: ["illOmened", "ruinedEmpire"],
      desc: "Мёртвая карантинная система под неровным светом переменной звезды. Осуждённый-IX пережил Экстерминатус столетия назад, и автоматические буи Ордо Ксенос по сей день вещают смертный приговор каждому, кто сойдёт на орбиту.",
      gmNotes: "В недрах Сепулькрума-IX скрыт древний пилон чёрного камня (археотех / некронский штиль), который гасит варп и может быть использован для создания абсолютно невидимой базы — либо пробудит древних стражей.",
      buildBodies: (st) => [
        starBody(st, "Осуждённый", "variable", { orbitalFeatures: "Неровно мерцающая переменная звезда." }),
        body(rid(), "Сепулькрум-IX", {
          zone: "primaryBiosphere", parentId: st,
          bodySize: "large", gravity: "normal", atmospherePresence: "thin", atmosphereType: "deadly",
          climate: "cold", habitability: "inhospitable", worldClass: "quarantine", worldEnv: "death",
          allegiance: "unknown", government: "Запрет Инквизиции", presence: "Остекленевшие руины (Карантин)",
          description: "Пепельный мир мёртвых городов и остекленевших морей. Над северным континентом сенсоры фиксируют неестественную психическую тишину.",
          gmNotes: "Под руинами спит пилон чёрного камня (ноктилита). Драйзен и Адельхейд смогут извлечь бесценный фрагмент для защиты «Первого Полумрака» от демонов и варпа!",
          resources: { archeotech: 80, xenotech: 50 }
        }),
        body(rid(), "Пепелище-IX", {
          zone: "outerReaches", parentId: st,
          bodySize: "small", gravity: "low", atmospherePresence: "none",
          climate: "hot", habitability: "inhospitable", worldEnv: "dead",
          allegiance: "abandoned", presence: "оплавленный каменистый спутник карантинной зоны",
          description: "Безжизненная шлаковая планета, засеянная старыми орбитальными минами.",
          resources: { ore: 30 }
        }),
        body(rid(), "Авто-маяк Инквизиции", {
          bodyType: "station", zone: "primaryBiosphere", parentId: st,
          allegiance: "imperial", stationType: "Автоматическая станция-кордон",
          government: "Авто-когитатор Ордо Ксенос", presence: "Беспилотный карантинный пост",
          description: "Чёрная станция с алым инквизиторским знаком, повторяющая предупреждение на Высоком Готике и наводящая древние лэнсы на любого нарушителя.",
          defense: { weapons: "автоматические лэнс-турели", garrison: "сервиторы-стражи", strength: "Умеренная" }
        }),
        body(rid(), "Пепел Экстерминатуса", {
          bodyType: "radiationField", zone: "innerCauldron", parentId: st,
          description: "Ядовитое радиоактивное облако, оставшееся от сожжения верхних слоёв атмосферы."
        })
      ]
    }),

    // ═══ III. ПЕПЕЛЬНЫЕ КУЗНИ ══════════════════════════════════════════════
    mkSys("ferrum_noctis", {
      name: "Феррум-Ноктис",
      region: "Пепельные Кузни",
      pos: [1165, 695],
      isKey: true,
      inhabitants: ["mechanicus"],
      features: ["bountiful"],
      desc: "Сердце Пепельных Кузниц — мрачный, закованный в металл мир-кузница Механикус. Отрезанный от Марса, Феррум-Ноктис перешёл к холодному прагматизму: его верфи и кузни работают для любого, кто платит редким археотехом, ксенотехом или провизией.",
      gmNotes: "ГЛАВНАЯ ТЕХНО-ПЛОЩАДКА ДЛЯ ДРАЙЗЕНА (НЕКРОКУЗНЕЦА) И АДЕЛЬХЕЙД! Архимагос Секстус Карн тайно поощряет запретные разработки (еретех) и ищет образцы из «Пасти Безмолвия» и «Сепулькрума-IX». Здесь же стоит «Эксплоратор Прима».",
      buildBodies: (st) => {
        const forge = rid();
        return [
          starBody(st, "Гефест-Омега", "orangeDwarf", { orbitalFeatures: "Спокойный оранжевый карлик, окружённый сетью солнечных коллекторов." }),
          body(rid(), "Шлак-I", {
            zone: "innerCauldron", parentId: st,
            bodySize: "small", gravity: "high", atmospherePresence: "none", climate: "burning",
            habitability: "inhospitable", worldEnv: "dead",
            allegiance: "mechanicus", presence: "автоматические плавильни",
            description: "Огненная вулканическая планета, где термостойкие сервиторы Механикус черпают чистый адамантий.",
            resources: { adamantium: 70, ore: 65 }
          }),
          body(forge, "Феррум-Ноктис", {
            zone: "primaryBiosphere", parentId: st,
            bodySize: "large", gravity: "normal", atmospherePresence: "heavy", atmosphereType: "toxic",
            climate: "cold", habitability: "inhospitable", worldClass: "forge", worldEnv: "dead",
            tithe: "aptusNon", allegiance: "mechanicus", government: "Конклав Архимагоса Секстуса Карна",
            presence: "Мир-кузница (полунезависимый)",
            population: { species: "Адептус Механикус, скитарии, сервиторы", size: "3 миллиарда" },
            description: "Вся поверхность мира покрыта многоярусными кузнями, плавильнями, зиккуратами данных и железными океанами шлака. Огни бесконечных фабрик видны с орбиты сквозь рыжий смог.",
            gmNotes: "В глубине Мануфакторума-Ноль работают некрокузнецы-отступники. За крупный трофей археотеха или сделку с Адельхейд/Драйзеном Кузница готова переоборудовать «Первый Полумрак», отковать реликвийное оружие или поставить кибернетику.",
            resources: { plasteel: 95, tech: 90, weapons: 85, heretek: 50, manpower: 55 },
            defense: { weapons: "орбитальные нова-форты и макробатареи", garrison: "легионы скитариев и титан-манипула", patrols: "крейсер «Эксплоратор Прима» и эсминцы Механикус", strength: "Несокрушимая" },
            improvements: [
              imp("Священные Кузни Ноктиса", "manufactory", "Тяжёлое производство пластали, оружия и систем кораблей.", { plasteel: 45, weapons: 40, tech: 35 }),
              imp("Кольцо Железного Обета (верфь)", "infra", "Способно чинить и модернизировать крейсеры.", { plasteel: 25, tech: 25 }),
              imp("Тайные лаборатории Некрокузни", "arcane", "Запрещённые Марсом опыты по сращиванию плоти и машины.", { heretek: 40, tech: 25 }, { secret: true })
            ]
          }),
          body(rid(), "Кольцо Железного Обета", {
            bodyType: "station", zone: "primaryBiosphere", parentId: forge,
            allegiance: "mechanicus", stationType: "Орбитальное кольцо-верфь",
            government: "Магос-Докмастер", presence: "Тяжёлая верфь и таможня",
            population: { species: "техножрецы и сервиторы", size: "120 тысяч" },
            description: "Опоясывающий планету стальной венец из стапелей, доков и складов запчастей.",
            resources: { plasteel: 35, tech: 30 }
          }),
          body(rid(), "Звёздный Форт Карна", {
            bodyType: "station", zone: "primaryBiosphere", parentId: st,
            allegiance: "mechanicus", stationType: "Орбитальный форт обороны Механикус",
            government: "Легион Скитариев", presence: "Внешний оборонительный бастион",
            population: { species: "скитарии и сервиторы-канониры", size: "45 тысяч" },
            description: "Тяжёлая плазма-бастионная платформа, прикрывающая подходы к кузням и орбитальной верфи.",
            resources: { weapons: 30, plasteel: 25 },
            defense: { weapons: "тяжёлые плазменные макробатареи", garrison: "манипула скитариев", strength: "Сильная" }
          }),
          body(rid(), "Тигель-IV", {
            bodyType: "gasGiant", zone: "outerReaches", parentId: st,
            bodySize: "vast", gravity: "high", climate: "cold",
            description: "Бурый газовый гигант с промышленными сборщиками газов Механикус.",
            resources: { phlogiston: 70, promethium: 40 }
          })
        ];
      }
    }),

    mkSys("tartarus_crucible", {
      name: "Горнило Тартара",
      region: "Пепельные Кузни",
      pos: [1090, 950],
      inhabitants: ["mechanicus", "imperium"],
      features: ["bountiful"],
      desc: "Сырьевой придаток Пепельных Кузниц. Под оранжево-алым диском гиганта Тартар трудятся миллионы рудокопов и сервиторов, переправляя руду и прометий в Феррум-Ноктис.",
      gmNotes: "Сюда легко нанести удар, чтобы обрушить экономику Кузниц или перехватить рудовоз с чистым адамантием; также на окраине системы ходят слухи о чумных кораблях, просачивающихся со стороны пропавшего агримира Виридис.",
      buildBodies: (st) => [
        starBody(st, "Тартар", "redGiant"),
        body(rid(), "Вулкан-III", {
          zone: "innerCauldron", parentId: st,
          bodySize: "large", gravity: "high", atmospherePresence: "moderate", atmosphereType: "corrosive",
          climate: "burning", habitability: "inhospitable", worldClass: "quarry", worldEnv: "dead",
          tithe: "decumaTertius", allegiance: "mechanicus", government: "Горный Магос-Надзиратель",
          presence: "Вулканический мир-карьер",
          population: { species: "люди, сервиторы", size: "25 миллионов" },
          description: "Раскалённый тектонический мир с бездонными карьерами, лавовыми реками и бронированными экскаваторами-титанами.",
          resources: { adamantium: 65, ore: 85, promethium: 45 },
          defense: { weapons: "наземные лазерные башни", garrison: "когорта скитариев", strength: "Умеренная" }
        }),
        body(rid(), "Копоть", {
          zone: "primaryBiosphere", parentId: st,
          bodySize: "large", gravity: "normal", atmospherePresence: "heavy", atmosphereType: "toxic",
          climate: "hot", habitability: "inhospitable", worldClass: "industrial", worldEnv: "dead",
          tithe: "decumaSecundus", allegiance: "imperial", government: "Гильдия Плавильщиков",
          presence: "Задымлённый промышленный мир",
          population: { species: "люди", size: "180 миллионов" },
          description: "Планета, укутанная жёлто-зелёным серным смогом, где дымят бесчисленные литейные и химические заводы.",
          resources: { plasteel: 60, tech: 35, promethium: 50, manpower: 40 },
          defense: { weapons: "старые орудийные платформы", garrison: "рабочее ополчение и наёмники", strength: "Умеренная" }
        }),
        body(rid(), "Хребет Тартара", {
          bodyType: "asteroidBelt", zone: "outerReaches", parentId: st,
          description: "Гигантский металлический пояс, пронизанный добывающими баржами.",
          resources: { ore: 75, adamantium: 30 }
        }),
        body(rid(), "Рудовоз-7", {
          bodyType: "station", zone: "outerReaches", parentId: st,
          allegiance: "mechanicus", stationType: "Станция переработки и погрузки руды",
          government: "Адептус Механикус", presence: "Перевалочный терминал",
          population: { species: "техножрецы и рабочие", size: "18 тысяч" },
          description: "Тяжёлый промышленный док у края пояса астероидов.",
          resources: { ore: 30, plasteel: 20 }
        })
      ]
    }),

    mkSys("reach_shipyard", {
      name: "Верфь Предела",
      region: "Пепельные Кузни",
      pos: [1365, 625],
      inhabitants: ["rogueTrader", "humans", "pirates"],
      features: ["starfarers", "haven"],
      desc: "Вольный перекрёсток Восточного Рубежа. После крушения имперского командования полуразрушенную секторную верфь захватила коалиция вольных капитанов, превратив её в вооружённый нейтральный порт.",
      gmNotes: "«Тортуга» сектора: здесь действует закон «не стрелять в доках». Лучшее место, чтобы продать награбленное, нанять экипаж, купить информацию о конвоях и поймать слухи о Тёмных Ангелах, Роте Сколопендры или Тау.",
      buildBodies: (st) => [
        starBody(st, "Альба-Экс", "whiteStar"),
        body(rid(), "Вольная Верфь «Остов Титана»", {
          bodyType: "station", zone: "primaryBiosphere", parentId: st,
          allegiance: "rogueTrader", stationType: "Вольная верфь и нейтральный порт",
          government: "Совет Семи Капитанов", presence: "Крупнейший вольный порт сектора",
          population: { species: "люди, пустотники, наёмники, редкие ксеносы", size: "140 тысяч" },
          description: "Исполинская станция, построенная вокруг перебитого хребта имперского гранд-крейсера. Сюда заходят чиниться и торговать все — от вольных торговцев до ренегатов, если платят звонкой пласталью.",
          resources: { plasteel: 45, tech: 35, weapons: 30, provisions: 25, manpower: 40 },
          defense: { weapons: "снятые с остова корабельные батареи", garrison: "вольные роты наёмников", patrols: "дежурные корветы Совета", strength: "Сильная" },
          improvements: [
            imp("Стапели «Остова Титана»", "infra", "Ремонт любых кораблей за плату без лишних вопросов.", { plasteel: 25, tech: 20 }),
            imp("Чёрный аукцион", "decree", "Торговля трофеями, картами и редким снаряжением.", { archeotech: 15, xenotech: 15 })
          ]
        }),
        body(rid(), "Порт-Сумрак", {
          zone: "primaryBiosphere", parentId: st,
          bodySize: "small", gravity: "normal", atmospherePresence: "moderate", atmosphereType: "pure",
          climate: "temperate", habitability: "limitedEcosystem", worldClass: "frontier", worldEnv: "temperate",
          allegiance: "humans", government: "Вольные бароны Порт-Сумрака", presence: "Пограничная колония контрабандистов",
          population: { species: "люди", size: "9 миллионов" },
          description: "Ветреный степной мир с приземистыми космопортами, складами контрабанды и вербовочными пунктами.",
          resources: { provisions: 30, manpower: 35, promethium: 25 }
        }),
        body(rid(), "Хлад-II", {
          zone: "outerReaches", parentId: st,
          bodySize: "small", gravity: "low", atmospherePresence: "none",
          climate: "ice", habitability: "trappedWater", worldEnv: "ice",
          allegiance: "humans", presence: "ледяные перевалочные бункеры",
          description: "Замёрзшая внешняя планета, где контрабандисты прячут грузы до входа в верфь.",
          resources: { promethium: 25, ore: 20 }
        }),
        body(rid(), "«Гнев Сегментума»", {
          bodyType: "derelict", zone: "outerReaches", parentId: st,
          scouted: false, signal: true, allegiance: "abandoned",
          stationType: "Обломки древнего линкора",
          description: "Разрубленный пополам корпус линейного корабля, вокруг которого снуют мародёры.",
          gmNotes: "Внутри уцелевшей кормовой секции заперт сервитор-навигатор и сейф с векселями Вольного Торговца — но отсеки кишат мутантами-пустотниками."
        }),
        body(rid(), "Кольцо Контрабандистов", {
          bodyType: "asteroidCluster", zone: "outerReaches", parentId: st,
          description: "Скопление полых астероидов, превращённых в тайники."
        })
      ]
    }),

    mkSys("plague_cradle", {
      name: "Виридис",
      region: "Пепельные Кузни",
      pos: [1515, 895],
      discovered: false,
      inhabitants: ["heretics"],
      features: ["illOmened", "warpTurbulence"],
      desc: "Бывший восточный агримир под нестабильной вспыхивающей звездой, связь с которым прервалась вскоре после Великого Разлома. В старых лоциях значится цветущей колонией.",
      gmNotes: "СЕКРЕТНОЕ ЛОГОВО «РОТЫ СКОЛОПЕНДРЫ» (Чумные Десантники Нургла из вашей папки актёров!). Виридис превращён в гниющую оранжерею Нургла; они презирают неверующих Повелителей Ночи как «пустых трусов» и готовят чумной десант на «Жатву Севера» и «Рэнос Прайм».",
      buildBodies: (st) => [
        starBody(st, "Виридис-Прима", "flareStar", { orbitalFeatures: "Нестабильная вспыхивающая звезда больного жёлто-оранжевого цвета." }),
        body(rid(), "Виридис-Гниль", {
          zone: "primaryBiosphere", parentId: st,
          bodySize: "large", gravity: "normal", atmospherePresence: "heavy", atmosphereType: "toxic",
          climate: "hot", habitability: "verdant", worldEnv: "death", scouted: false,
          allegiance: "chaos", government: "Чумной Лорд Роты Сколопендры", presence: "Осквернённый чумной мир",
          population: { species: "чумные культисты, поксволкеры, Чумные Десантники", size: "десятки миллионов заражённых" },
          description: "Захлебнувшийся в болотных джунглях и ядовитых спорах мир. Из гниющих ульев поднимаются столбы зеленоватого тумана.",
          gmNotes: "Ставка Роты Сколопендры. Если игроки уничтожат чумные баржи в орбитальном доке «Колыбель Слизи», они сорвут эпидемию в Марке Рэнос и смогут дорого продать спасение Совету Шпилей (или запугать его до полусмерти).",
          resources: { organics: 70, heretek: 55, manpower: 50, weapons: 30 },
          defense: { weapons: "био-слизистые макропушки", garrison: "Рота Сколопендры и орды поксволкеров", patrols: "чумной эсминец", strength: "Грозная" },
          improvements: [
            imp("Гнилостные ульи", "raw", "Инкубаторы чумы и заражённой биомассы.", { organics: 35, manpower: 25 }),
            imp("Капища Тёмных Богов", "arcane", "Алтари Нургла, истончающие Завесу.", { heretek: 30 }, { secret: true })
          ]
        }),
        body(rid(), "«Колыбель Слизи»", {
          bodyType: "station", zone: "primaryBiosphere", parentId: st,
          scouted: false, allegiance: "chaos", stationType: "Заражённый орбитальный док",
          government: "Рота Сколопендры", presence: "Чумные стапели",
          population: { species: "еретики и чумные десантники", size: "гарнизон" },
          description: "Бывшая станция переработки зерна, оплетённая хитиновыми наростами и сочащимися трубами.",
          resources: { heretek: 30, weapons: 25 }
        }),
        body(rid(), "Гнилой Пузырь", {
          bodyType: "gasGiant", zone: "outerReaches", parentId: st,
          bodySize: "vast", gravity: "high", climate: "hot", scouted: false, exotic: true,
          description: "Мутно-зелёный газовый гигант, над облаками которого вьются споровые бури и сборщики био-ядов.",
          resources: { phlogiston: 40, organics: 35 }
        }),
        body(rid(), "«Моровой Ковчег»", {
          bodyType: "derelict", zone: "outerReaches", parentId: st,
          scouted: false, signal: true, allegiance: "chaos",
          stationType: "Дрейфующий чумной транспорт",
          description: "Разбухший корпус грузового судна, медленно набирающий споры для прыжка в Марку Рэнос."
        })
      ]
    }),

    mkSys("eastern_beacon", {
      name: "Маяк Востока",
      region: "Пепельные Кузни",
      pos: [1715, 795],
      inhabitants: ["humans", "xenos"],
      xenosSpecies: "tau",
      features: ["starfarers"],
      desc: "Самая восточная жилая система сектора, прижатая к Шраму Сомниум. Сюда почти не заглядывают имперские корабли, а местные колонии тайно ведут меновую торговлю с таинственными эмиссарами с той стороны шторма.",
      gmNotes: "Ниточка к Пятой Сфере Расширения Тау (рядом на карте М42!): Водная Каста прощупывает Предел Безмолвия через вольных людей Нового Горизонта. Источник ксенотеха для Драйзена/Адельхейд и богатых трофеев.",
      buildBodies: (st) => [
        starBody(st, "Восток-Прайм", "yellowDwarf"),
        body(rid(), "Новый Горизонт", {
          zone: "primaryBiosphere", parentId: st,
          bodySize: "large", gravity: "normal", atmospherePresence: "moderate", atmosphereType: "pure",
          climate: "temperate", habitability: "verdant", worldClass: "frontier", worldEnv: "ocean",
          allegiance: "humans", government: "Совет Вольных Колоний", presence: "Независимый мир людей",
          population: { species: "люди (гуэ'веса-симпатизанты)", size: "14 миллионов" },
          description: "Светлый океанический мир с чистыми прибрежными городами, подозрительно продвинутыми медцентрами и гладкими белыми челноками в небесах.",
          gmNotes: "Местный совет тайно принимает техническую помощь Водной Касты Тау в обмен на карты Предела Безмолвия. Для Повелителей Ночи — легчайшая цель для грабежа ксенотеха и провизии.",
          resources: { provisions: 45, xenotech: 40, tech: 35, manpower: 25 },
          defense: { weapons: "импульсные батареи ПКО", garrison: "колониальная милиция с ксено-винтовками", strength: "Умеренная" },
          improvements: [
            imp("Тайные обменные доки", "infra", "Поставки ксенотеха из-за Шрама Сомниум.", { xenotech: 25, tech: 15 }, { secret: true })
          ]
        }),
        body(rid(), "Восточный Маяк-III", {
          bodyType: "station", zone: "primaryBiosphere", parentId: st,
          allegiance: "humans", stationType: "Орбитальный маяк и причал колонии",
          government: "Совет Вольных Колоний", presence: "Гражданский космопорт",
          population: { species: "люди", size: "12 тысяч" },
          description: "Приграничный орбитальный пост и таможня торговых судов на краю Шрама Сомниум.",
          resources: { tech: 20, provisions: 20 }
        }),
        body(rid(), "Пост «Шёлковый Путь»", {
          bodyType: "station", zone: "outerReaches", parentId: st,
          scouted: false, signal: true, allegiance: "xenos", xenosSpecies: "tau",
          stationType: "Разведывательный ретранслятор Водной Касты",
          government: "Эмиссары Пятой Сферы Тау", presence: "Скрытый аванпост ксеносов",
          population: { species: "Тау и наёмники Крууты", size: "небольшой контингент" },
          description: "Гладкая обтекаемая станция с бело-охристой обшивкой, затаившаяся среди внешних льдов.",
          gmNotes: "Здесь дежурят переговорщик Водной Касты и охрана в боевых скафандрах — ценнейшие пленные и трофеи.",
          resources: { xenotech: 55, tech: 35 }
        }),
        body(rid(), "Крайний Рубеж", {
          zone: "outerReaches", parentId: st,
          bodySize: "small", gravity: "low", atmospherePresence: "thin", atmosphereType: "pure",
          climate: "ice", habitability: "trappedWater", worldEnv: "ice",
          description: "Ледяная пустынная планета на самой границе системы.",
          resources: { ore: 30, promethium: 25 }
        }),
        body(rid(), "Отблеск Нексуса", {
          bodyType: "anomaly", zone: "outerReaches", parentId: st,
          scouted: false, signal: true,
          description: "Тонкий пространственный всплеск — эхо далёкого Нексуса Начального Прилива."
        })
      ]
    }),

    // ═══ IV. КРОМКА УПЫРЕЙ ═════════════════════════════════════════════════
    mkSys("maw_of_silence", {
      name: "Пасть Безмолвия",
      region: "Кромка Упырей",
      pos: [1235, 245],
      inhabitants: ["uninhabited"],
      features: ["gravityTides", "stellarAnomaly"],
      desc: "Чёрная дыра в сердце Безмолвного Провала, давшая имя всему сектору. Её аккреционный диск светится холодным лиловым огнём, а вокруг горизонта событий кружат обломки кораблей всех эпох.",
      gmNotes: "Сокровищница археотеха Тёмной Эры Технологий. Дрейфующая станция «Хронометр Тёмной Эры» хранит неповреждённый фрагмент СШК / технологию некрокузни — за ним охотится и Феррум-Ноктис, и «Эксплоратор Прима».",
      buildBodies: (st) => [
        starBody(st, "Пасть Безмолвия", "blackHole", { orbitalFeatures: "Сингулярность с лиловым аккреционным диском и искажением времени." }),
        body(rid(), "Пепельный Осколок", {
          zone: "innerCauldron", parentId: st,
          bodySize: "small", gravity: "high", atmospherePresence: "none", climate: "cold",
          habitability: "inhospitable", worldEnv: "dead",
          allegiance: "abandoned", presence: "расколотые обломки древнего мира",
          description: "Искалеченная приливами мёртвая планета с обнажёнными жилами редких металлов.",
          resources: { adamantium: 55, archeotech: 45 }
        }),
        body(rid(), "Мёртвый Саван", {
          zone: "primaryBiosphere", parentId: st,
          bodySize: "large", gravity: "normal", atmospherePresence: "none", climate: "ice",
          habitability: "inhospitable", worldEnv: "ice",
          allegiance: "abandoned", presence: "вымороженный немой мир у сингулярности",
          description: "Покрытый чёрным льдом мир, поглощающий радиосигналы на подходе к Пасти Безмолвия.",
          resources: { ore: 30, archeotech: 25 }
        }),
        body(rid(), "Хронометр Тёмной Эры", {
          bodyType: "derelict", zone: "primaryBiosphere", parentId: st,
          scouted: false, signal: true, allegiance: "abandoned",
          stationType: "Доимперская обсерватория-станция",
          description: "Идеально гладкое чёрное кольцо из неизвестного сплава, не тронутое коррозией за десятки тысячелетий.",
          gmNotes: "Главная археотех-загадка сектора: внутри время идёт вдесятеро медленнее, а когитаторы содержат схемы редких корабельных систем и аугметики для Драйзена и Адельхейд.",
          resources: { archeotech: 90, tech: 50 }
        }),
        body(rid(), "Горизонт Эха", {
          bodyType: "anomaly", zone: "primaryBiosphere", parentId: st,
          scouted: false, signal: true,
          description: "Гравитационная линза, повторяющая древние крики о помощи за секунды до гибели кораблей."
        }),
        body(rid(), "Прилив Бездны", {
          bodyType: "gravityRiptide", zone: "outerReaches", parentId: st,
          description: "Смертельные гравитационные потоки вокруг чёрной дыры."
        })
      ]
    }),

    mkSys("bone_berth", {
      name: "Костяной Причал",
      region: "Кромка Упырей",
      pos: [1230, 445],
      inhabitants: ["pirates", "humans", "xenos"],
      xenosSpecies: "drukhari",
      features: ["pirateDen"],
      desc: "Багровый карлик на границе Кромки Упырей — столица корсаров, работорговцев и изгоев. На орбитальной станции «Костяной Причал» живой товар меняют на прометий, оружие и эликсиры тёмных алхимиков.",
      gmNotes: "Идеальная дипломатическая и криминальная площадка: здесь варбанда может сбывать пленников, покупать редкие импланты и выходить на агентов ковенов Друкхари (связь с Церейной!).",
      buildBodies: (st) => [
        starBody(st, "Багровый Осколок", "redDwarf"),
        body(rid(), "Костяной Причал", {
          bodyType: "station", zone: "primaryBiosphere", parentId: st,
          allegiance: "humans", stationType: "Корсарский невольничий рынок и док",
          government: "Архонт-посредник и Совет Корсаров", presence: "Крупнейший невольничий рынок Предела",
          population: { species: "люди, мутанты, наёмники-ксеносы", size: "85 тысяч" },
          description: "Мрачный лабиринт пристыкованных корпусов, увешанных клетками, трофейными щитами и неоновыми вывесками ям гладиаторов.",
          gmNotes: "Здесь держит лавку посредник Ковена Друкхари — он узнает Церейну и может предложить ей редкие реагенты, информацию о «Багровом Коконе» или заказ на конкретную добычу из Рэнос Прайм.",
          resources: { manpower: 75, weapons: 40, xenotech: 30, promethium: 30 },
          defense: { weapons: "разношёрстные макропушки и мины", garrison: "банды наёмников и корсарские абордажники", patrols: "пиратские рейдеры", strength: "Умеренная" },
          improvements: [
            imp("Невольничий рынок", "raw", "Постоянный приток рабов и экипажа.", { manpower: 40 }),
            imp("Лавки тёмных алхимиков", "arcane", "Контрабандная химия, токсины и ксено-артефакты.", { xenotech: 25 }, { secret: true })
          ]
        }),
        body(rid(), "Ржавчина", {
          zone: "primaryBiosphere", parentId: st,
          bodySize: "large", gravity: "normal", atmospherePresence: "thin", atmosphereType: "tainted",
          climate: "hot", habitability: "trappedWater", worldEnv: "desert",
          allegiance: "humans", presence: "пустынные свалки и рабские рудники",
          population: { species: "люди (рабы и надсмотрщики)", size: "4 миллиона" },
          description: "Оранжевая пыльная пустыня, куда корсары сбрасывают на разборку захваченные транспорты.",
          resources: { ore: 55, plasteel: 35, manpower: 25 }
        }),
        body(rid(), "Мамонт", {
          bodyType: "gasGiant", zone: "outerReaches", parentId: st,
          bodySize: "gargantuan", gravity: "high", climate: "cold",
          description: "Тяжёлый газовый гигант, у которого заправляются пиратские рейдеры.",
          resources: { phlogiston: 60, promethium: 35 }
        }),
        body(rid(), "Зубы Акулы", {
          bodyType: "asteroidField", zone: "outerReaches", parentId: st,
          description: "Опасное поле острых каменных глыб — излюбленное место корсарских засад."
        })
      ]
    }),

    mkSys("shadow_gate", {
      name: "Багровый Кокон",
      region: "Кромка Упырей",
      pos: [1655, 280],
      inhabitants: ["xenos"],
      xenosSpecies: "drukhari",
      features: ["illOmened", "warpStasis"],
      desc: "Недоразвитая протозвезда в фиолетово-алом пылевом коконе на пороге Звёзд Упырей. Отсюда приходят беззвучные ножевидные корабли рейдеров, уводящие целые поселения в темноту.",
      gmNotes: "ЛИЧНАЯ ВЕТКА ЦЕРЕЙНЫ (ГЕМУНКУЛА ДРУКХАРИ)! Вокруг скрытого сигнала «Шпиль Чёрной Слезы» открыты действующие Врата Паутины. Контролирующий их Кабал и соперничающий Ковен ведут кровавую игру — союз, месть или дерзкий захват трофеев!",
      buildBodies: (st) => [
        starBody(st, "Багровый Кокон", "protostar", { orbitalFeatures: "Молодая протозвезда в вихре багровой пыли и тёмного излучения." }),
        body(rid(), "Шпиль Чёрной Слезы", {
          bodyType: "warpGate", zone: "primaryBiosphere", parentId: st,
          scouted: false, signal: true, allegiance: "xenos", xenosSpecies: "drukhari",
          presence: "Действующие Врата Паутины",
          description: "Исполинская костяно-обсидиановая арка, мерцающая холодным изумрудным сиянием посреди пустоты.",
          gmNotes: "Прямой прокол в подпространство Комморры. Главная ставка рейдеров Друкхари в Пределе Безмолвия.",
          resources: { xenotech: 85 }
        }),
        body(rid(), "Арена Мёртвого Света", {
          zone: "primaryBiosphere", parentId: st,
          bodySize: "large", gravity: "normal", atmospherePresence: "moderate", atmosphereType: "tainted",
          climate: "cold", habitability: "limitedEcosystem", worldEnv: "death",
          allegiance: "xenos", xenosSpecies: "drukhari", government: "Кабал и Ковен Багрового Кокона",
          presence: "Охотничьи угодья и загоны рабов",
          population: { species: "Друкхари и тысячи пленников", size: "несколько сотен тысяч" },
          description: "Мрачный скалистый мир с башнями из тёмного стекла, где кабалиты и вичи устраивают охоту на захваченных людей перед отправкой в Паутину.",
          gmNotes: "У Церейны здесь могут быть старые должники, враги-гемункулы или бесценные реагенты — а Повелители Ночи оценят эстетику ужаса.",
          resources: { xenotech: 70, manpower: 40, organics: 35 },
          defense: { weapons: "тёмные копья орбитальных платформ", garrison: "воины Кабала, враксы и гротески", patrols: "рейдеры Друкхари", strength: "Сильная" },
          improvements: [
            imp("Гемункул-лаборатории", "arcane", "Подземные залы плоти и алхимии.", { xenotech: 35, organics: 25 }, { secret: true }),
            imp("Невольничьи загоны", "raw", "Захваченные в налётах пленники.", { manpower: 30 })
          ]
        }),
        body(rid(), "Тень Комморры", {
          zone: "outerReaches", parentId: st,
          bodySize: "small", gravity: "low", atmospherePresence: "none",
          climate: "ice", habitability: "inhospitable", worldEnv: "ice",
          allegiance: "xenos", xenosSpecies: "drukhari", presence: "ледяной форпост налётчиков",
          description: "Бледная ледяная планета, скрывающая потайные стапели рейдеров.",
          resources: { xenotech: 25, promethium: 20 }
        }),
        body(rid(), "Бастион Освежёванных", {
          bodyType: "station", zone: "outerReaches", parentId: st,
          allegiance: "xenos", xenosSpecies: "drukhari", stationType: "Корсарский шпиль-форт",
          government: "Архонт Кабала", presence: "Опорный пункт налётчиков",
          population: { species: "Друкхари", size: "гарнизон" },
          description: "Похожая на перевёрнутый терновый венец станция из чёрного металла.",
          resources: { xenotech: 40, weapons: 30 }
        }),
        body(rid(), "Кровавая Дымка", {
          bodyType: "dustCloud", zone: "outerReaches", parentId: st,
          description: "Алое пылевое облако, скрывающее подходы к Вратам Паутины."
        })
      ]
    }),

    mkSys("dusk_shard", {
      name: "Сумрачный Осколок",
      region: "Кромка Упырей",
      pos: [1555, 455],
      starConfig: "Широкая двойная",
      inhabitants: ["xenos", "pirates"],
      xenosSpecies: "ork",
      features: ["pirateDen", "ruinedEmpire"],
      desc: "Двойная система на границе Кромки Упырей и Пепельных Кузниц: холодный пульсар и далёкий красный карлик-компаньон. Среди астероидного лома окопались орочьи фрибутеры, а на дальней орбите спят жуткие монолиты Звёзд Упырей.",
      gmNotes: "Отличная «разгрузочная» боевая система (орки-фрибутеры — идеальная добыча и источник лома/оружия) плюс жуткая тайна на компаньоне: древние монолиты неизвестной ксенорасы Звёзд Упырей.",
      buildBodies: (st) => {
        const st2 = rid();
        return [
          starBody(st, "Мигающий Череп", "pulsar", { starGroup: 0, orbitalFeatures: "Широкая двойная: пульсар в центре и тлеющий красный карлик на окраине." }),
          starBody(st2, "Тлеющий Глаз", "redDwarf", { starGroup: 1 }),
          body(rid(), "Железный Клык", {
            zone: "primaryBiosphere", parentId: st,
            bodySize: "large", gravity: "normal", atmospherePresence: "moderate", atmosphereType: "tainted",
            climate: "hot", habitability: "limitedEcosystem", worldClass: "feral", worldEnv: "desert",
            allegiance: "xenos", xenosSpecies: "ork", government: "Каптен-Варбосс Горграк",
            presence: "Орочья свалка и фрибутерский притон",
            population: { species: "Орки и гретчины", size: "десятки миллионов" },
            description: "Ржавая пустынная планета, заваленная обломками кораблей, самодельными пушками и дымящими мастерскими меков.",
            resources: { ore: 65, weapons: 55, plasteel: 40 },
            defense: { weapons: "непредсказуемые мега-пушки", garrison: "орда орков-фрибутеров", patrols: "орочьи крузеры и крошки", strength: "Сильная" },
            improvements: [
              imp("Мега-мастерские меков", "manufactory", "Переплавка обломков в пушки и броню.", { weapons: 30, plasteel: 20 })
            ]
          }),
          body(rid(), "Орочья Наковальня", {
            zone: "innerCauldron", parentId: st,
            bodySize: "small", gravity: "high", atmospherePresence: "thin", atmosphereType: "toxic",
            climate: "burning", habitability: "inhospitable", worldClass: "mining", worldEnv: "dead",
            allegiance: "xenos", xenosSpecies: "ork", presence: "горячие рудные копи гретчинов",
            description: "Обожжённая пульсаром рудная планета, с которой меки тянут железо для мега-пушек.",
            resources: { ore: 55, weapons: 25 }
          }),
          body(rid(), "База Меков «Громыхало»", {
            bodyType: "station", zone: "primaryBiosphere", parentId: st,
            allegiance: "xenos", xenosSpecies: "ork", stationType: "Сваренный из хлама орочий рок-аванпост",
            government: "Большой Мек Скрагг", presence: "Астероидная верфь фрибутеров",
            population: { species: "Орки и гретчины", size: "30 тысяч" },
            description: "Гремящий астероид-верфь, облепленный соплами, бронелистами и пушками.",
            resources: { weapons: 35, plasteel: 30 },
            defense: { weapons: "разнокалиберные кастом-пушки", garrison: "бойзы Горграка", strength: "Умеренная" }
          }),
          body(rid(), "Лом Вааагх!", {
            bodyType: "asteroidBelt", zone: "primaryBiosphere", parentId: st,
            description: "Гремящий пояс из скал и сцепленных цепями корабельных остовов.",
            resources: { ore: 50, plasteel: 25 }
          }),
          body(rid(), "Монолиты Упырей", {
            zone: "primaryBiosphere", parentId: st2,
            bodySize: "small", gravity: "low", atmospherePresence: "none", climate: "ice",
            habitability: "inhospitable", worldEnv: "dead", scouted: false, signal: true,
            allegiance: "abandoned", presence: "циклопические нечеловеческие руины",
            description: "Безмолвный спутник далёкого карлика, уставленный чёрными гексагональными столбами до самого горизонта.",
            gmNotes: "Древний след неизвестной вымершей цивилизации Звёзд Упырей — внутри можно найти пугающий ксенотех, но при активации просыпаются психические тени.",
            resources: { xenotech: 75, archeotech: 40 }
          })
        ];
      }
    })
  ];

  // Варп-маршруты по ключам систем (выверенная стратегическая сеть с чёткими узлами)
  const routes = [
    // Рубеж Арктурия
    ["twilight_den",  "thramas_wedge", "unstable",  "Тайная тропа сквозь Туманность Савана"],
    ["twilight_den",  "aquila_crown",  "unstable",  "Рейдерский коридор в Марку Рэнос"],
    ["thramas_wedge", "navigator_eye", "perilous",  "Теневой прокол мимо имперских буёв"],
    ["thramas_wedge", "gloomdale",     "unstable",  "Северный военный разлом"],
    ["navigator_eye", "gloomdale",     "stable",    "Старый имперский тракт"],
    ["navigator_eye", "curze_crypt",   "uncharted", "Забытая нить из древних архивов", true],

    // Марка Рэнос
    ["gloomdale",        "northern_harvest", "stable",   "Флотская линия снабжения"],
    ["northern_harvest", "renos",            "stable",   "Хлебный путь — артерия Улья «Зайрокс»"],
    ["renos",            "aquila_crown",     "stable",   "Паломнический тракт"],
    ["renos",            "valdran_chains",   "unstable", "Каторжный конвой вдоль Пелены Разлома"],
    ["renos",            "condemned_ix",     "perilous", "Закрытый кордон Инквизиции"],
    ["condemned_ix",     "tartarus_crucible","perilous", "Южный обход карантина"],

    // Магистральные мосты между субсекторами
    ["gloomdale",        "bone_berth",    "unstable", "Серый коридор контрабандистов"],
    ["northern_harvest", "ferrum_noctis", "stable",   "Бартерная артерия: зерно в обмен на сталь"],

    // Пепельные Кузни
    ["ferrum_noctis",     "tartarus_crucible", "stable",    "Рудная магистраль Кузни"],
    ["ferrum_noctis",     "reach_shipyard",    "stable",    "Доковый тракт"],
    ["reach_shipyard",    "eastern_beacon",    "unstable",  "Вдоль Шрама Сомниум"],
    ["tartarus_crucible", "plague_cradle",     "uncharted", "Заросшая тропа к Виридису", true],
    ["plague_cradle",     "eastern_beacon",    "perilous",  "Тропа гниения", true],

    // Кромка Упырей
    ["navigator_eye",  "maw_of_silence", "perilous", "Гравитационный снос к Провалу"],
    ["bone_berth",     "maw_of_silence", "unstable", "Тропа охотников за археотехом"],
    ["bone_berth",     "reach_shipyard", "stable",   "Кольцо Вольных Капитанов"],
    ["bone_berth",     "dusk_shard",     "unstable", "Пиратский прогон"],
    ["maw_of_silence", "shadow_gate",    "perilous", "Путь сквозь Мёртвую пустоту"],
    ["dusk_shard",     "shadow_gate",    "perilous", "Рейдерская дуга Друкхари"],
    ["dusk_shard",     "eastern_beacon", "perilous", "Через кромку Шрама Сомниум"]
  ];

  return {
    sector: {
      id: rid(),
      name: SECTOR_NAME,
      subtitle: SECTOR_SUBTITLE,
      desc: SECTOR_DESC,
      poly: [
        [170, 178], [460, 118], [785, 106], [1000, 130], [1345, 118], [1665, 152],
        [1845, 245], [1895, 425], [1845, 585], [1885, 795], [1765, 1020],
        [1460, 1072], [1110, 1084], [945, 1052], [645, 1082], [320, 1045],
        [135, 885], [96, 655], [118, 405]
      ]
    },
    subsectors: SUBSECTORS.map(s => ({ id: rid(), ...s })),
    zones: ZONES.map(z => ({ id: rid(), ...z })),
    labels: LABELS.map(l => ({ id: rid(), ...l })),
    systems,
    routes
  };
}

/** Создаёт или находит папку любого типа документов по имени (с учётом переименований). */
async function ensureFolder(name, type = "Actor", parent = null, color = "#3a2e1a") {
  const pid = parent?.id || null;
  let existing = game.folders.find(f => f.type === type && f.name === name && (f.folder?.id || null) === pid);
  if (!existing && type === "Actor") {
    for (const [oldName, newName] of Object.entries(LEGACY_FOLDER_RENAMES)) {
      if (newName !== name) continue;
      const legacy = game.folders.find(f => f.type === "Actor" && f.name === oldName && (f.folder?.id || null) === pid);
      if (legacy) { await legacy.update({ name }); existing = legacy; break; }
    }
  }
  if (existing) return existing;
  return await Folder.create({ name, type, folder: pid, color });
}
const ensureActorFolder = (name, parent = null) =>
  ensureFolder(name, "Actor", parent, parent ? "#263142" : "#3a2e1a");

/** Создаёт или обновляет 5-страничный иллюстрированный журнал пиратской станции «Сумеречный Крюк». */
async function ensureTwilightHookJournal() {
  const folder = await ensureFolder(SECTOR_NAME, "JournalEntry", null, "#3a2e1a");
  const artBlock = (src, caption) =>
    `<figure style="margin:0 0 14px;border:1px solid var(--cs-rim, rgba(196,162,96,.48));background:var(--cs-bg-0, #05060a);padding:4px;box-shadow:0 6px 18px rgba(0,0,0,.65);">`
    + `<img src="${src}" alt="${caption}" style="width:100%;height:auto;display:block;border:none;"/>`
    + `<figcaption style="padding:5px 8px 3px;font-size:12px;font-style:italic;color:var(--cs-ink, #d8d0b8);text-align:center;">${caption}</figcaption></figure>`;

  const pages = [
    {
      name: "Обзор: Станция «Сумеречный Крюк»",
      type: "text",
      sort: 100000,
      text: {
        format: 1,
        content: `${artBlock(HOOK_ART.exterior, "Станция «Сумеречный Крюк» в ионной дымке Туманности Савана")}
<p><strong>«Сумеречный Крюк»</strong> — крупнейшая вольная гавань отступников северной половины Предела Безмолвия. Выросшая из древнего рудного астероида, к которому за столетия приварили изувеченные корпуса имперских крейсеров и транспортных барж, станция держится на скрежете цепей, ржавом железе и холодном расчёте.</p>
<p>Станция <strong>не принадлежит ни одной внешней варбанде или дому</strong>. Власть здесь поделена между тремя крупными бандами отступников — <strong>Тремя Клеймами</strong>, чьи железные тавра выжигают на переборках подконтрольных палуб. Крупные хищники — вроде крейсера <em>«Первый Полумрак»</em> — приходят сюда как опасные гости и щедрые заказчики, а не как хозяева.</p>
<h3>Что такое «Три Клейма»?</h3>
<ul>
  <li><strong>Клеймо I — «Охотники Пустоты» (Ксенотех и трофеи):</strong> контрабандисты, еретехи и следопыты, одержимые чужими технологиями и ксенотрофеями. Держат доки «Чрево Левиафана» и чёрный рынок «Ржавая Арка».</li>
  <li><strong>Клеймо II — «Пепельный Завет» (Культ Хаоса):</strong> религиозные фанатики Изначальной Истины, держащие нижние палубы, рабочие артели и тайные капища. Их направляет теневой советник из XVII Легиона Несущих Слово.</li>
  <li><strong>Клеймо III — «Железная Сеча» (Варвары-разорители):</strong> безжалостные абордажники и гладиаторы, живущие ради войны, налётов и кровавых схваток. Владеют орудийными батареями, патрульными рейдерами и бойцовской Ямой.</li>
</ul>
<h3>Закон гавани</h3>
<ul>
  <li><strong>Сталь в ножнах в доках:</strong> вооружённые стычки на причалах и рынке караются немедленным закрытием шлюзов и конфискацией челноков силами всех трёх банд сразу.</li>
  <li><strong>Кровь — на арене:</strong> любые споры капитанов и команд решаются в бойцовской яме «Последнего Варп-прыжка» или за пределами минного пояса.</li>
  <li><strong>Никаких маяков и имперских вокс-каналов:</strong> любой, кто включит несанкционированный передатчик в Туманности Савана, выбрасывается в пустоту без скафандра.</li>
</ul>
<section class="secret">
  <h4>Заметки Мастера</h4>
  <p>Три банды ненавидят друг друга и держатся в хрупком перемирии лишь из страха перед Имперским Флотом из Мракодола и ради общей выгоды. Все 12 персонажей Трёх Клейм (главари Совета, лейтенанты, советник Несущих Слово и рядовые бойцы) созданы в папке актёров <em>«Станция «Сумеречный Крюк»»</em>. У капитанов есть слухи о стелс-катерах Тёмных Ангелов у Порога Скорби.</p>
</section>`
      }
    },
    {
      name: "Доки «Чрево Левиафана»",
      type: "text",
      sort: 200000,
      text: {
        format: 1,
        content: `${artBlock(HOOK_ART.docks, "Сухие стапели и ремонтные краны «Чрева Левиафана»")}
<p>Вырубленный сквозь скалу и выпотрошенный корпус древнего линейного крейсера исполинский ангар, вечно затянутый едким дымом сварки, паром и запахом прометия. На цепях толщиной с человека под готическими арками висят побитые рейдеры, десантные челноки и контрабандные баржи.</p>
<h3>Ключевое лицо и услуги</h3>
<ul>
  <li><strong>Архитектон Ворн-9</strong> — изгнанный с Феррум-Ноктис магос-еретех, чья спина увешана ржавыми мехадендритами и резаками. Не задаёт вопросов о происхождении кораблей и технологий, пока ему платят пласталью, редкими когитаторами или обломками археотеха.</li>
  <li><strong>Услуги:</strong> экстренный ремонт корпуса и систем, дозаправка прометием, перебивка транспондеров (подделка сигнатуры под имперский рудовоз), тайная установка трофейных узлов.</li>
</ul>
<section class="secret">
  <h4>Заметки Мастера</h4>
  <p>Глубоко под нижними шлюзами скрыт <strong>«Тёмный Шлюз»</strong> — изолированный причал с глушителями ауспексов, где за отдельную плату швартуют корабли Астартес-ренегатов. Ворн-9 с интересом присматривается к кузнечному искусству Драйзена и готов обменять редкие компоненты на сведения о «Хронометре Тёмной Эры» у Пасти Безмолвия.</p>
</section>`
      }
    },
    {
      name: "Чёрный рынок «Ржавая Арка»",
      type: "text",
      sort: 300000,
      text: {
        format: 1,
        content: `${artBlock(HOOK_ART.market, "Многоуровневый базар отступников «Ржавая Арка»")}
<p>Трёхъярусная галерея ржавых готических переходов, переплетённая кабелями, багровыми люмен-трубками и копотью масляных фонарей. Порядок на рядах держат <strong>«Охотники Пустоты»</strong> барона <em>Векса «Чужого Глаза»</em> и дозорные-сталкеры; здесь рядом торгуют бывшие сержанты СПО, ксено-мародёры, пустотные кочевники и молчаливые фигуры в длинных плащах, чьи лица лучше не рассматривать вблизи.</p>
<h3>Лавки и посредники</h3>
<ul>
  <li><strong>Прилавок Векса и добыча Сиры «Стеклянной Иглы»:</strong> трофейный ксенотех, осколочное и импульсное оружие, чужие линзы и редкие ксенотрофеи из Полосы Пропавших.</li>
  <li><strong>Оружейные ряды Кувалды:</strong> трофейные болтеры, лазганы, нелегальные боеприпасы, ремонт силовой и панцирной брони.</li>
  <li><strong>«Клетки Мадам Келл»:</strong> торговля пленниками, рекрутами-пустотниками, сервиторами и невольниками для нижних палуб.</li>
  <li><strong>«Хранитель Шёпотов»:</strong> закрытый прилавок под алыми шторами — экзотические токсины, запретная химия, редкая аугметика и ксено-артефакты.</li>
  <li><strong>«Зубчатый Скриб»:</strong> полуслепой старый астрограф, торгующий обрывками лоций, расписаниями конвоев Марки Рэнос и кодами буёв.</li>
</ul>
<section class="secret">
  <h4>Заметки Мастера</h4>
  <p>За прилавком «Хранителя Шёпотов» скрывается агент одного из ковенов Друкхари из системы <em>Багровый Кокон</em> — он мгновенно узнаёт Церейну и может передать ей закрытый заказ или редкие реагенты. А у «Зубчатого Скриба» есть зашифрованный фрагмент навигаторского архива с намёком на охоту Дома Влавствующих за Рипсидией.</p>
</section>`
      }
    },
    {
      name: "Таверна и Яма «Последний Варп-прыжок»",
      type: "text",
      sort: 400000,
      text: {
        format: 1,
        content: `${artBlock(HOOK_ART.tavern, "Зал-генераторная и бойцовская клетка «Последнего Варп-прыжка»")}
<p>Бывший машинный зал разбитого гранд-крейсера: огромные заржавевшие турбины до сих пор нависают над ярусами дымных балконов, увешанных простреленными имперскими знамёнами и трофейными черепами. В центре, в лучах режущих прожекторов, стоит окровавленная железная клетка для боёв без правил — вотчина варваров <strong>«Железной Сечи»</strong> вождя <em>Торга «Кровавого Борта»</em>.</p>
<h3>Атмосфера, хозяева и слухи</h3>
<ul>
  <li><strong>Бойцовская клетка «Железной Сечи»:</strong> боями и ставками заправляют чемпионка Ямы <em>Ирида «Железная Глотка»</em> и огрин-вышибала <em>Грокк «Пушечное Мясо»</em>.</li>
  <li><strong>Одноглазый Крек:</strong> бывший боцман Имперского Флота с массивным клешневидным протезом. Держит лучший в Туманности амасек и за горсть тронов сводит капитанов с нужными людьми.</li>
  <li><strong>Слухи за стойкой:</strong>
    <ul>
      <li><em>«В Улье «Зайрокс» на Рэносе перебои с зерном — губернатор сулит горы золота за каждый прорвавшийся транспорт с Жатвы Севера.»</em></li>
      <li><em>«У Порога Скорби пропали два пиратских рейдера — выживший штурман клялся, что их вырезали молчаливые великаны в тёмно-зелёной броне.»</em></li>
      <li><em>«С восточной стороны Кузниц ходят проклятые гниющие баржи — кто подходил к ним, начинал кашлять чёрной жижей.»</em></li>
    </ul>
  </li>
</ul>
<section class="secret">
  <h4>Заметки Мастера</h4>
  <p>Отличная сцена для вербовки наёмников, дуэли чести в клетке или напряжённой встречи с конкурирующей бандой отступников, положившей глаз на ту же добычу, что и игроки.</p>
</section>`
      }
    },
    {
      name: "Зал «Совета Трёх Клейм»",
      type: "text",
      sort: 500000,
      text: {
        format: 1,
        content: `${artBlock(HOOK_ART.council, "Верхний шпиль станции — Зал Совета Трёх Клейм")}
<p>Высокий, промозглый готический зал на самой вершине астероидной скалы. Через огромный бронированный стрельчатый иллюминатор видны синие клубы Туманности Савана и силуэты рейдерских кораблей на якоре. Посреди зала — длинный изрубленный стальной стол с тусклым янтарным гололитом Предела Безмолвия.</p>
<h3>Три вершителя Совета (Три Клейма)</h3>
<ul>
  <li><strong>Векс «Чужой Глаз» (Клеймо I — «Охотники Пустоты»)</strong> — барон-контрабандист, обвешанный ксенотрофеями и чужой оптикой. Держит «Ржавую Арку», сбыт ксенотеха и опирается на еретеха <em>Архитектона Ворна-9</em> и охотницу <em>Сиру «Стеклянную Иглу»</em>.</li>
  <li><strong>Проповедница Марта Пепельная (Клеймо II — «Пепельный Завет»)</strong> — верховная демагог религиозных фанатиков нижних палуб и тайных молелен. За её спиной из теней действует советник из XVII Легиона Несущих Слово — <em>Тёмный Проповедник Кор-Малек</em>, а волю культа карает псайкер <em>Брат Савл «Клеймёный»</em>.</li>
  <li><strong>Вождь Торг «Кровавый Борт» (Клеймо III — «Железная Сеча»)</strong> — атаман варваров-разорителей, живущих ради войны, абордажа и славы в клетке. Командует орудиями станции и абордажными бандами вместе с чемпионкой Ямы <em>Иридой «Железной Глоткой»</em> и огрином-тараном <em>Грокком «Пушечное Мясо»</em>.</li>
</ul>
<section class="secret">
  <h4>Заметки Мастера</h4>
  <p>Векс презирает фанатизм Марты, Торг мечтает выкинуть ксеноторговцев в шлюз, а Кор-Малек тайно готовит превращение всей станции в плацдарм Изначальной Истины. Игроки могут договориться с Советом о доле в налётах на Марку Рэнос, поддержать одно из Клейм или тонко стравить Векса, Марту и Торга ради собственной выгоды. Все 12 персонажей готовы к игре в папке актёров <em>«Станция «Сумеречный Крюк»»</em>.</p>
</section>`
      }
    }
  ];

  const existing = game.journal.find(j => j.name === STATION_NAME);
  if (existing) {
    await existing.update({
      folder: folder?.id ?? null,
      ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER }
    });
    const toUpdate = [];
    const toCreate = [];
    for (const p of pages) {
      const exPage = existing.pages.find(ep => ep.name === p.name);
      if (exPage) toUpdate.push({ _id: exPage.id, sort: p.sort, "text.content": p.text.content });
      else toCreate.push(p);
    }
    if (toUpdate.length) await existing.updateEmbeddedDocuments("JournalEntryPage", toUpdate);
    if (toCreate.length) await existing.createEmbeddedDocuments("JournalEntryPage", toCreate);
    return existing;
  }
  return await JournalEntry.create({
    name: STATION_NAME,
    folder: folder?.id ?? null,
    ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER },
    pages
  });
}

/** Создаёт или обновляет 5 готовых атмосферных сцен (16:9, чёрный фон #000000) и добавляет их в группу Нексуса Сцен. */
async function ensureTwilightHookScenes() {
  const folder = await ensureFolder(STATION_NAME, "Scene", null, "#2c2218");
  const defs = [
    { name: "Сумеречный Крюк — Общий вид",                    src: HOOK_ART.exterior, navOrder: 1 },
    { name: "Сумеречный Крюк — Доки «Чрево Левиафана»",       src: HOOK_ART.docks,    navOrder: 2 },
    { name: "Сумеречный Крюк — Рынок «Ржавая Арка»",          src: HOOK_ART.market,   navOrder: 3 },
    { name: "Сумеречный Крюк — Таверна «Последний Варп-прыжок»", src: HOOK_ART.tavern, navOrder: 4 },
    { name: "Сумеречный Крюк — Зал Совета Трёх Клейм",        src: HOOK_ART.council,  navOrder: 5 }
  ];
  const isV14Levels = Boolean(foundry?.documents?.BaseLevel);
  const fogDisabled = CONST.FOG_EXPLORATION_MODES?.DISABLED ?? 0;
  const createdOrUpdated = [];

  for (const d of defs) {
    const basePayload = {
      name: d.name,
      folder: folder?.id ?? null,
      navigation: false,
      thumb: d.src,
      width: 1600,
      height: 900,
      padding: 0.05,
      grid: { type: 0, size: 100, alpha: 0 },
      tokenVision: false,
      fog: isV14Levels ? { mode: fogDisabled } : { exploration: false },
      environment: { globalLight: { enabled: true } }
    };
    if (!isV14Levels) {
      basePayload.background = { src: d.src };
      basePayload.backgroundColor = "#000000";
    }

    const existing = game.scenes.find(sc => sc.name === d.name);
    if (existing) {
      await existing.update(basePayload);
      if (isV14Levels) {
        const lvl = existing.initialLevel || existing.firstLevel || existing.levels?.contents?.[0];
        if (lvl) {
          await existing.updateEmbeddedDocuments("Level", [{
            _id: lvl.id,
            "background.src": d.src,
            "background.color": "#000000"
          }]);
        } else {
          const [createdLvl] = await existing.createEmbeddedDocuments("Level", [{
            name: "Основной уровень",
            background: { src: d.src, color: "#000000" }
          }]);
          if (createdLvl) await existing.update({ initialLevel: createdLvl.id });
        }
      }
      createdOrUpdated.push(existing);
    } else {
      let sc;
      if (isV14Levels) {
        const lvlId = docId();
        sc = await Scene.create({
          ...basePayload,
          initialLevel: lvlId,
          levels: [{
            _id: lvlId,
            name: "Основной уровень",
            background: { src: d.src, color: "#000000" }
          }]
        }, { keepEmbeddedIds: true });
      } else {
        sc = await Scene.create(basePayload);
      }
      if (sc) createdOrUpdated.push(sc);
    }
  }

  // Сразу регистрируем все созданные сцены в группе Нексус Сцен (идемпотентно, без дублей)
  try {
    let grp = sceneGroups().find(g => g.name === STATION_NAME);
    let grpId = grp?.id;
    if (!grpId) {
      grpId = await createGroup(STATION_NAME);
      await setGroupColor(grpId, "#c29b54");
    }
    for (const sc of createdOrUpdated) {
      if (sc?.id) await addSceneToGroup(grpId, sc.id);
    }
  } catch (err) {
    console.warn(`[${NS}] Не удалось добавить сцены «${STATION_NAME}» в Нексус Сцен:`, err);
  }

  return createdOrUpdated;
}

/** Создаёт или обновляет 4K-сцену карты сектора «Сектор: Предел Безмолвия» со звёздным светом (без GM-спойлеров). */
async function ensureSilenceReachSectorScene(bp) {
  const folder = await ensureFolder(SECTOR_NAME, "Scene", null, "#3a2e1a");
  const isV14Levels = Boolean(foundry?.documents?.BaseLevel);
  const fogDisabled = CONST.FOG_EXPLORATION_MODES?.DISABLED ?? 0;

  const basePayload = {
    name: SECTOR_SCENE_NAME,
    folder: folder?.id ?? null,
    navigation: false,
    thumb: SECTOR_SCENE_IMG,
    width: 4800,
    height: 2880,
    padding: 0.04,
    grid: { type: 0, size: 100, alpha: 0 },
    tokenVision: false,
    fog: isV14Levels ? { mode: fogDisabled } : { exploration: false },
    environment: { globalLight: { enabled: true } }
  };
  if (!isV14Levels) {
    basePayload.background = { src: SECTOR_SCENE_IMG };
    basePayload.backgroundColor = "#03060d";
  }

  let scene = game.scenes.find(sc => sc.name === SECTOR_SCENE_NAME);
  if (scene) {
    await scene.update(basePayload);
    if (isV14Levels) {
      const lvl = scene.initialLevel || scene.firstLevel || scene.levels?.contents?.[0];
      if (lvl) {
        await scene.updateEmbeddedDocuments("Level", [{
          _id: lvl.id,
          "background.src": SECTOR_SCENE_IMG,
          "background.color": "#03060d"
        }]);
      } else {
        const [createdLvl] = await scene.createEmbeddedDocuments("Level", [{
          name: "Основной уровень",
          background: { src: SECTOR_SCENE_IMG, color: "#03060d" }
        }]);
        if (createdLvl) await scene.update({ initialLevel: createdLvl.id });
      }
    }
  } else if (isV14Levels) {
    const lvlId = docId();
    scene = await Scene.create({
      ...basePayload,
      initialLevel: lvlId,
      levels: [{
        _id: lvlId,
        name: "Основной уровень",
        background: { src: SECTOR_SCENE_IMG, color: "#03060d" }
      }]
    }, { keepEmbeddedIds: true });
  } else {
    scene = await Scene.create(basePayload);
  }

  if (scene) {
    const staleIds = (scene.lights?.contents || [])
      .filter(l => l.flags?.[NS]?.silenceReachStar || (typeof l.getFlag === "function" && l.getFlag(NS, "silenceReachStar")))
      .map(l => l.id)
      .filter(Boolean);
    if (staleIds.length) {
      await scene.deleteEmbeddedDocuments("AmbientLight", staleIds);
    }

    const starLights = [];
    for (const sys of (bp?.systems || [])) {
      if (sys.discovered === false || !Array.isArray(sys.pos)) continue;
      const star = (sys.actorData?.items || []).find(i => i?.system?.bodyType === "star");
      const starClass = star?.system?.starClass || "yellowDwarf";
      const color = STAR_COLOR[starClass] || STAR_COLOR.yellowDwarf || "#e9c46a";
      starLights.push({
        x: Math.round(sys.pos[0] * 2.4),
        y: Math.round(sys.pos[1] * 2.4),
        config: {
          dim: 130,
          bright: 45,
          alpha: 0.28,
          color,
          animation: { type: "pulse", speed: 1, intensity: 2 }
        },
        flags: { [NS]: { silenceReachStar: sys.key } }
      });
    }
    const zoneCentroid = (poly) => {
      if (!Array.isArray(poly) || !poly.length) return null;
      let sx = 0, sy = 0;
      for (const p of poly) { sx += Number(p[0]) || 0; sy += Number(p[1]) || 0; }
      return [sx / poly.length, sy / poly.length];
    };
    const mawSys = (bp?.systems || []).find(s => s.key === "maw_of_silence" && s.discovered !== false && Array.isArray(s.pos));
    if (mawSys) {
      starLights.push({
        x: Math.round(mawSys.pos[0] * 2.4),
        y: Math.round(mawSys.pos[1] * 2.4),
        config: { dim: 240, bright: 95, alpha: 0.34, color: "#9844e8", animation: { type: "pulse", speed: 2, intensity: 3 } },
        flags: { [NS]: { silenceReachStar: "zone_maw_glow" } }
      });
    }
    const wsZone = (bp?.zones || []).find(z => !z.gmOnly && z.kind === "warpstorm");
    const wsC = zoneCentroid(wsZone?.poly);
    if (wsC) {
      starLights.push({
        x: Math.round(wsC[0] * 2.4),
        y: Math.round(wsC[1] * 2.4),
        config: { dim: 320, bright: 110, alpha: 0.26, color: "#a844ee", animation: { type: "pulse", speed: 2, intensity: 3 } },
        flags: { [NS]: { silenceReachStar: "zone_warpstorm_glow" } }
      });
    }
    const hzZone = (bp?.zones || []).find(z => !z.gmOnly && z.kind === "hazard");
    const hzC = zoneCentroid(hzZone?.poly);
    if (hzC) {
      starLights.push({
        x: Math.round(hzC[0] * 2.4),
        y: Math.round(hzC[1] * 2.4),
        config: { dim: 260, bright: 90, alpha: 0.24, color: "#e2542e", animation: { type: "pulse", speed: 1, intensity: 2 } },
        flags: { [NS]: { silenceReachStar: "zone_quarantine_glow" } }
      });
    }
    if (starLights.length) {
      await scene.createEmbeddedDocuments("AmbientLight", starLights);
    }

    try {
      let grp = sceneGroups().find(g => g.name === SECTOR_NAME);
      let grpId = grp?.id;
      if (!grpId) {
        grpId = await createGroup(SECTOR_NAME);
        await setGroupColor(grpId, "#c29b54");
      }
      if (scene.id) await addSceneToGroup(grpId, scene.id);
    } catch (err) {
      console.warn(`[${NS}] Не удалось добавить сцену «${SECTOR_SCENE_NAME}» в Нексус Сцен:`, err);
    }
  }

  return scene;
}

/**
 * Разворачивает или обновляет сектор «Предел Безмолвия» в текущий мир Foundry:
 * создаёт/переименовывает папки и актёры звёздных систем без дубликатов,
 * записывает атлас, настраивает регионы и размещает корабли кампании.
 */
export async function installSilenceReachSector({ confirm = true, upgradeNoneModels = false } = {}) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Установить сектор может только Мастер.");
    return null;
  }
  const env = rawEnvelope();
  const entries = listAtlasEntries(env, { isGM: true });
  const srEntry = entries.find(e => e.presetKey === "silence-reach" || e.name === SECTOR_NAME);
  const hasExisting = !!srEntry || game.actors.some(a => a.type === "starSystem" && a.system?.sector === SECTOR_NAME);
  const rawAtlas = atlasRaw();
  const hasOtherAtlas = !srEntry && !!(rawAtlas?.sectors?.length || Object.keys(rawAtlas?.pos || {}).length);
  if (confirm && (hasExisting || hasOtherAtlas)) {
    const ok = await foundry.applications.api.DialogV2.confirm({
      classes: ["warhammer-dbc", "wh-sx-dlg"],
      window: { title: hasExisting ? `Обновить «${SECTOR_NAME}»?` : `Установить «${SECTOR_NAME}»?` },
      content: hasExisting
        ? `<p>В мире уже есть сектор «${SECTOR_NAME}». Обновить названия, контуры атласа, маршруты и досоздать недостающие системы? Другие секторы не пострадают.</p>`
        : `<p>В мире уже есть другой сектор. Добавить «${SECTOR_NAME}» как отдельный независимый сектор рядом с текущим?</p>`,
      rejectClose: false
    }).catch(() => false);
    if (!ok) return null;
  }

  const bp = buildSilenceReachBlueprint();
  const rootFolder = await ensureActorFolder(SECTOR_NAME, null);
  const subFolders = {};
  for (const sb of bp.subsectors) subFolders[sb.name] = await ensureActorFolder(sb.name, rootFolder);

  const stationJournal = await ensureTwilightHookJournal();
  const stationScenes = await ensureTwilightHookScenes();
  const sectorScene = await ensureSilenceReachSectorScene(bp);
  const stationNpcs = await ensureTwilightHookNPCs();

  // Создаём недостающие или мигрируем существующие актёры starSystem (без дублей!)
  const keyToActor = {};
  const toCreate = [];
  const toUpdate = [];
  const itemRenames = {
    "Сумеречный Схрон": "Сумеречный Затон",
    "Трамас-Альфа": "Скорбь-Альфа",
    "Трамас-Бета": "Скорбь-Бета",
    "Нострамский Осколок": "Осколок-VIII",
    "Чумной Глаз": "Виридис-Прима"
  };

  for (const sys of bp.systems) {
    const aliases = LEGACY_SYSTEM_NAMES[sys.key] || [sys.name];
    const existing = game.actors.find(a => a.type === "starSystem" && aliases.includes(a.name));
    if (existing) {
      keyToActor[sys.key] = existing;
      const targetFolder = subFolders[sys.region]?.id || rootFolder?.id || null;
      const sysPatch = {
        _id: existing.id,
        name: sys.name,
        folder: targetFolder,
        "system.region": sys.region,
        "system.dominantStar": sys.actorData.system.dominantStar,
        "system.inhabitants": sys.actorData.system.inhabitants,
        "system.description": sys.actorData.system.description,
        "system.gmNotes": sys.actorData.system.gmNotes
      };
      if (!existing.img || existing.img === SYS_IMG || existing.img.endsWith("/system.svg") || existing.img.endsWith("/mystery-man.svg")) {
        sysPatch.img = sys.actorData.img;
      }
      const curModelFlag = existing.getFlag?.(NS, "sectorModel") ?? existing.flags?.[NS]?.sectorModel;
      if (!curModelFlag || (upgradeNoneModels && curModelFlag === "none" && SILENCE_REACH_MODEL_BY_KEY[sys.key])) {
        sysPatch[`flags.${NS}.sectorModel`] = SILENCE_REACH_MODEL_BY_KEY[sys.key] ?? "none";
      }
      if (sys.key === "twilight_den" && stationJournal) sysPatch["system.journalUuid"] = stationJournal.uuid;
      toUpdate.push(sysPatch);
      // Аккуратно обновляем переименованные звёзды/тела и пиратскую станцию внутри существующего актёра
      const itemUps = [];
      const bpStation = sys.key === "twilight_den"
        ? sys.actorData.items.find(i => i.name === STATION_NAME)
        : null;
      for (const it of existing.items) {
        if (it.type !== "celestialBody") continue;
        const curBodyModel = it.getFlag?.(NS, "sectorModel") ?? it.flags?.[NS]?.sectorModel;
        if (bpStation && STATION_LEGACY_NAMES.includes(it.name)) {
          const stSys = foundry.utils.deepClone(bpStation.system);
          // Сохраняем существующий parentId (звезду актёра), чтобы орбита не порвалась!
          stSys.parentId = it.system.parentId || existing.items.find(x => x.system?.bodyType === "star")?.id || "";
          const canonStationModel = SILENCE_REACH_BODY_MODEL_BY_NAME[STATION_NAME];
          itemUps.push({
            _id: it.id,
            name: STATION_NAME,
            img: HOOK_ART.exterior,
            system: stSys,
            ...(stationJournal ? { [`flags.${NS}.journalUuid`]: stationJournal.uuid } : {}),
            ...(!curBodyModel && canonStationModel ? { [`flags.${NS}.sectorModel`]: canonStationModel } : {})
          });
        } else {
          const targetName = itemRenames[it.name] || it.name;
          const canonModel = SILENCE_REACH_BODY_MODEL_BY_NAME[targetName];
          const patch = { _id: it.id };
          let changed = false;
          if (itemRenames[it.name]) {
            patch.name = targetName;
            changed = true;
          }
          if (!it.img || /^icons\/svg\/|assets\/map-icons\//i.test(it.img)) {
            patch.img = resolveCelestialBodyIcon(it);
            changed = true;
          }
          if (canonModel && (!curBodyModel || curBodyModel === "none" || (upgradeNoneModels && curBodyModel !== canonModel))) {
            patch[`flags.${NS}.sectorModel`] = canonModel;
            changed = true;
          }
          if (changed) itemUps.push(patch);
        }
      }
      if (itemUps.length) await existing.updateEmbeddedDocuments("Item", itemUps);
      // Досоздаём недостающие небесные тела и станции при обновлении существующего сектора
      const existingNames = new Set(existing.items.filter(i => i.type === "celestialBody").map(i => itemRenames[i.name] || i.name));
      const existingStars = existing.items.filter(i => i.type === "celestialBody" && i.system?.bodyType === "star");
      const bpStars = sys.actorData.items.filter(i => i.type === "celestialBody" && i.system?.bodyType === "star");
      const starIdMap = new Map();
      bpStars.forEach((bs, idx) => {
        const matchStar = existingStars.find(es => (itemRenames[es.name] || es.name) === bs.name) || existingStars[idx] || existingStars[0];
        if (bs._id && matchStar?.id) starIdMap.set(bs._id, matchStar.id);
      });
      const itemCreates = [];
      for (const bpIt of sys.actorData.items) {
        if (bpIt.type !== "celestialBody") continue;
        if (existingNames.has(bpIt.name)) continue;
        const clone = foundry.utils.deepClone(bpIt);
        delete clone._id;
        if (clone.system?.parentId && starIdMap.has(clone.system.parentId)) {
          clone.system.parentId = starIdMap.get(clone.system.parentId);
        } else if (!clone.system?.parentId && clone.system?.bodyType !== "star" && existingStars[0]?.id) {
          clone.system.parentId = existingStars[0].id;
        }
        itemCreates.push(clone);
      }
      if (itemCreates.length) await existing.createEmbeddedDocuments("Item", itemCreates);
    } else {
      const actorPayload = foundry.utils.deepClone(sys.actorData);
      if (sys.key === "twilight_den" && stationJournal) {
        actorPayload.system.journalUuid = stationJournal.uuid;
        const stItem = actorPayload.items.find(i => i.name === STATION_NAME);
        if (stItem) stItem.flags = { ...(stItem.flags || {}), [NS]: { ...(stItem.flags?.[NS] || {}), journalUuid: stationJournal.uuid } };
      }
      toCreate.push({
        key: sys.key,
        data: { ...actorPayload, folder: subFolders[sys.region]?.id || rootFolder?.id || null }
      });
    }
  }
  if (toUpdate.length) await Actor.updateDocuments(toUpdate);
  if (toCreate.length) {
    const keyByName = Object.fromEntries(toCreate.map(x => [x.data.name, x.key]));
    const created = await Actor.createDocuments(toCreate.map(x => x.data), { keepEmbeddedIds: true });
    for (const doc of created) {
      const k = keyByName[doc.name];
      if (k) keyToActor[k] = doc;
    }
  }

  // Собираем позиции, флаги, маршруты и корабли
  const pos = {};
  const flags = {};
  for (const sys of bp.systems) {
    const a = keyToActor[sys.key];
    if (!a) continue;
    pos[a.id] = sys.pos;
    if (sys.flags.key || sys.flags.lost) flags[a.id] = { ...sys.flags };
    if (sys.key === "twilight_den" && stationJournal) {
      flags[a.id] = { ...(flags[a.id] || {}), journal: stationJournal.uuid };
    }
  }

  const routes = [];
  for (const [ak, bk, kind, note, gmOnly = false] of bp.routes) {
    const a = keyToActor[ak], b = keyToActor[bk];
    if (!a || !b) continue;
    routes.push({ id: rid(), a: a.id, b: b.id, kind, note: note || "", gmOnly: !!gmOnly });
  }

  // Целевой слот: существующий слот «Предела Безмолвия», новый независимый слот (если активный занят другим сектором) или текущий.
  let targetSlotId = srEntry?.id || activeAtlasId() || PRIMARY_ID;
  let targetIsPrimary = srEntry ? srEntry.primary : !hasOtherAtlas;
  if (!srEntry && hasOtherAtlas) {
    targetSlotId = await createSectorAtlas({
      name: SECTOR_NAME,
      subtitle: SECTOR_SUBTITLE,
      width: W,
      height: H,
      presetKey: "silence-reach",
      withContour: false
    });
    targetIsPrimary = false;
  }

  // Размещаем корабли кампании, если они есть в мире и не заняты в другом секторе
  const latestEnv = rawEnvelope();
  const ships = {};
  const twilightSys = keyToActor.twilight_den;
  const twilightDock = twilightSys?.items.find(i => i.type === "celestialBody" && i.system.bodyType === "station");
  const gloomSys = keyToActor.gloomdale;
  const ferrumSys = keyToActor.ferrum_noctis;

  const isPlacedInOtherSector = (shipId) => {
    const locId = findAtlasIdForShip(latestEnv, shipId);
    if (!locId || locId === targetSlotId) return false;
    const priId = latestEnv?._primaryMeta?.id || PRIMARY_ID;
    return locId === priId ? !!latestEnv?.ships?.[shipId] : !!latestEnv?._extra?.[locId]?.ships?.[shipId];
  };

  for (const sh of game.actors.filter(a => a.type === "ship")) {
    if (isPlacedInOtherSector(sh.id)) continue;
    const nm = String(sh.name || "").toLowerCase();
    if (/первый полумрак/.test(nm) || sh.system?.shipRelation === "player") {
      if (twilightSys) ships[sh.id] = { sys: twilightSys.id, body: twilightDock?.id || "", hidden: false, inWarp: false, dayAcc: 0 };
    } else if (/неусыпный меч/.test(nm) && gloomSys) {
      ships[sh.id] = { sys: gloomSys.id, body: "", hidden: true, inWarp: false, dayAcc: 0 };
    } else if (/эксплоратор прима/.test(nm) && ferrumSys) {
      ships[sh.id] = { sys: ferrumSys.id, body: "", hidden: true, inWarp: false, dayAcc: 0 };
    }
  }

  const nextAtlas = {
    width: W,
    height: H,
    sectors: [bp.sector],
    subsectors: bp.subsectors,
    zones: bp.zones,
    routes,
    labels: bp.labels,
    worlds: [],
    pos,
    flags,
    ships,
    visual: { ...SILENCE_REACH_VISUAL },
    eras: DEFAULT_ERAS_M41_M42.map(e => ({ ...e })),
    activeEra: "m42",
    plan: null,
    jump: null
  };

  if (targetIsPrimary) await game.settings.set(NS, "defaultSector", SECTOR_NAME);
  const existingRegions = game.settings.get(NS, "regions") || [];
  await game.settings.set(NS, "regions", [...new Set([...existingRegions, ...bp.subsectors.map(s => s.name)])]);
  await saveAtlasById(targetSlotId, nextAtlas, { name: SECTOR_NAME, presetKey: "silence-reach" });
  try { await ensureSilenceReachTradeMarkets(); } catch (e) { console.warn("warhammer-dbc | Silence Reach trade markets:", e); }

  setActiveAtlas(targetSlotId);
  D.edit = false;
  D.view = fitViewRect(nextAtlas);
  CB.refresh();

  ui.notifications?.info(`Сектор «${SECTOR_NAME}» обновлён: ${Object.keys(pos).length} систем, ${bp.subsectors.length} субсектора, ${routes.length} варп-маршрутов, ${stationScenes.length + (sectorScene ? 1 : 0)} сцен и ${stationNpcs.length} NPC «${STATION_NAME}».`);
  return nextAtlas;
}

/**
 * Идемпотентная авто-синхронизация сектора «Предел Безмолвия» в существующем мире (например `test1`)
 * без диалогов и потерь: прописывает новые Meshy-модели, палитру, эпохи и обновляет 4K-сцену.
 */
export async function syncSilenceReachInWorld() {
  if (!globalThis.game?.user?.isGM) return { skipped: true };
  const env = rawEnvelope();
  const entries = listAtlasEntries(env, { isGM: true });
  const srEntry = entries.find(e => e.presetKey === "silence-reach" || e.name === SECTOR_NAME);
  const hasActor = Boolean(globalThis.game.actors?.some?.(a => a.type === "starSystem" && a.system?.sector === SECTOR_NAME));
  if (!srEntry && !hasActor) return { skipped: true };
  await installSilenceReachSector({ confirm: false, upgradeNoneModels: true });
  return { synced: true };
}
