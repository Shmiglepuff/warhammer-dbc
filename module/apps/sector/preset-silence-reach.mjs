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
import { loadJsonData } from "../../helpers/json-data.mjs";

export const SILENCE_REACH_VISUAL = Object.freeze({
  preset: "silenceReach",
  tilt: 50,
  yaw: -12,
  starDensity: 1.2,
  nebulaGain: 0.14,
  spiralGain: 0.78,
  bloom: 1.04,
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


// Статические данные сектора вынесены в data/sector/preset-silence-reach.json.
const _PRESET_DATA = await loadJsonData("sector/preset-silence-reach.json");

// Соответствие прежних имён новым для аккуратной миграции без дублей.
const LEGACY_FOLDER_RENAMES = { "Нострамский Клин": "Рубеж Арктурия" };
const LEGACY_SYSTEM_NAMES = {
  twilight_den:  ["Сумеречный Затон", "Сумеречный Схрон"],
  thramas_wedge: ["Порог Скорби", "Клин Трамаса"],
  curze_crypt:   ["Ковчег Молчания", "Склеп Кёрза"],
  shadow_gate:   ["Багровый Кокон", "Врата Теней"],
  plague_cradle: ["Виридис", "Гнилостное Ложе"]
};

export const SILENCE_REACH_TRADE_MARKETS = Object.freeze(
  (_PRESET_DATA.tradeMarkets || []).map(m => Object.freeze({ ...m, demand: Object.freeze({ ...(m.demand || {}) }) }))
);

export async function ensureSilenceReachTradeMarkets() {
  if (!globalThis.game?.user?.isGM || !globalThis.game?.settings) return false;
  let cur;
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
  const clone = (v) => structuredClone(v);
  const systems = (_PRESET_DATA.systems || []).map(spec => {
    const rawItems = spec.items || [];
    const ids = rawItems.map(() => docId());
    const items = rawItems.map((raw, idx) => {
      const parentId = (raw._parentIdx != null && raw._parentIdx >= 0 && ids[raw._parentIdx]) ? ids[raw._parentIdx] : "";
      const sys = clone(raw.system || {});
      sys.parentId = parentId;
      if (Array.isArray(sys.improvements)) {
        sys.improvements = sys.improvements.map(im => ({ id: rid(), ...im }));
      }
      const canonicalModel = SILENCE_REACH_BODY_MODEL_BY_NAME[raw.name] || "";
      const extraFlags = raw.flags ? clone(raw.flags) : {};
      const nsFlags = {
        ...(canonicalModel ? { sectorModel: canonicalModel } : {}),
        ...(extraFlags[NS] || {})
      };
      const mergedFlags = (Object.keys(extraFlags).length || Object.keys(nsFlags).length)
        ? { ...extraFlags, ...(Object.keys(nsFlags).length ? { [NS]: nsFlags } : {}) }
        : null;
      const item = {
        _id: ids[idx],
        type: raw.type || "celestialBody",
        name: raw.name,
        ...(mergedFlags ? { flags: mergedFlags } : {}),
        system: sys
      };
      item.img = raw.img || resolveCelestialBodyIcon(item);
      return item;
    });
    const primaryStar = items.find(b => b.system?.bodyType === "star");
    return {
      key: spec.key,
      name: spec.name,
      region: spec.region,
      pos: [...spec.pos],
      discovered: spec.discovered ?? true,
      flags: { ...(spec.flags || {}) },
      actorData: {
        name: spec.name,
        type: "starSystem",
        img: starSystemImg(primaryStar?.system?.starClass),
        flags: { [NS]: { sectorModel: SILENCE_REACH_MODEL_BY_KEY[spec.key] ?? "none" } },
        ownership: { default: (spec.discovered ?? true) ? CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER : CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
        system: clone(spec.actorSystem || {}),
        items
      }
    };
  });

  return {
    width: Number(_PRESET_DATA.width) || W,
    height: Number(_PRESET_DATA.height) || H,
    sector: { id: rid(), ...clone(_PRESET_DATA.sector) },
    subsectors: (_PRESET_DATA.subsectors || []).map(s => ({ id: rid(), ...clone(s) })),
    zones: (_PRESET_DATA.zones || []).map(z => ({ id: rid(), ...clone(z) })),
    labels: (_PRESET_DATA.labels || []).map(l => ({ id: rid(), ...clone(l) })),
    systems,
    routes: (_PRESET_DATA.routes || []).map(r => [...r])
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

    const sx = 4800 / Math.max(1, Number(bp?.width) || W);
    const sy = 2880 / Math.max(1, Number(bp?.height) || H);
    const starLights = [];
    for (const sys of (bp?.systems || [])) {
      if (sys.discovered === false || !Array.isArray(sys.pos)) continue;
      const star = (sys.actorData?.items || []).find(i => i?.system?.bodyType === "star");
      const starClass = star?.system?.starClass || "yellowDwarf";
      const color = STAR_COLOR[starClass] || STAR_COLOR.yellowDwarf || "#e9c46a";
      starLights.push({
        x: Math.round(sys.pos[0] * sx),
        y: Math.round(sys.pos[1] * sy),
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
      let sx0 = 0, sy0 = 0;
      for (const p of poly) { sx0 += Number(p[0]) || 0; sy0 += Number(p[1]) || 0; }
      return [sx0 / poly.length, sy0 / poly.length];
    };
    const mawSys = (bp?.systems || []).find(s => s.key === "maw_of_silence" && s.discovered !== false && Array.isArray(s.pos));
    if (mawSys) {
      starLights.push({
        x: Math.round(mawSys.pos[0] * sx),
        y: Math.round(mawSys.pos[1] * sy),
        config: { dim: 240, bright: 95, alpha: 0.34, color: "#9844e8", animation: { type: "pulse", speed: 2, intensity: 3 } },
        flags: { [NS]: { silenceReachStar: "zone_maw_glow" } }
      });
    }
    const wsZone = (bp?.zones || []).find(z => !z.gmOnly && z.kind === "warpstorm");
    const wsC = zoneCentroid(wsZone?.poly);
    if (wsC) {
      starLights.push({
        x: Math.round(wsC[0] * sx),
        y: Math.round(wsC[1] * sy),
        config: { dim: 320, bright: 110, alpha: 0.26, color: "#a844ee", animation: { type: "pulse", speed: 2, intensity: 3 } },
        flags: { [NS]: { silenceReachStar: "zone_warpstorm_glow" } }
      });
    }
    const hzZone = (bp?.zones || []).find(z => !z.gmOnly && z.kind === "hazard");
    const hzC = zoneCentroid(hzZone?.poly);
    if (hzC) {
      starLights.push({
        x: Math.round(hzC[0] * sx),
        y: Math.round(hzC[1] * sy),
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
  const bpW = Number(bp.width) || W;
  const bpH = Number(bp.height) || H;
  let targetSlotId = srEntry?.id || activeAtlasId() || PRIMARY_ID;
  let targetIsPrimary = srEntry ? srEntry.primary : !hasOtherAtlas;
  if (!srEntry && hasOtherAtlas) {
    targetSlotId = await createSectorAtlas({
      name: SECTOR_NAME,
      subtitle: SECTOR_SUBTITLE,
      width: bpW,
      height: bpH,
      presetKey: "silence-reach",
      withContour: false
    });
    targetIsPrimary = false;
  }

  // Сохраняем существующую Паутину, хронику и корабли при обновлении существующего слота
  const latestEnv = rawEnvelope();
  const prevPriId = latestEnv?._primaryMeta?.id || PRIMARY_ID;
  const prevSlot = srEntry
    ? (targetSlotId === prevPriId ? latestEnv : latestEnv?._extra?.[targetSlotId])
    : null;
  const ships = prevSlot?.ships && typeof prevSlot.ships === "object"
    ? foundry.utils.deepClone(prevSlot.ships)
    : {};
  const twilightSys = keyToActor.twilight_den;
  const twilightDock = twilightSys?.items.find(i => i.type === "celestialBody" && i.system.bodyType === "station");
  const gloomSys = keyToActor.gloomdale;
  const ferrumSys = keyToActor.ferrum_noctis;

  const isPlacedInOtherSector = (shipId) => {
    const locId = findAtlasIdForShip(latestEnv, shipId);
    if (!locId || locId === targetSlotId) return false;
    return locId === prevPriId ? !!latestEnv?.ships?.[shipId] : !!latestEnv?._extra?.[locId]?.ships?.[shipId];
  };

  for (const sh of game.actors.filter(a => a.type === "ship")) {
    if (ships[sh.id] || isPlacedInOtherSector(sh.id)) continue;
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
    width: bpW,
    height: bpH,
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
    chronicle: Array.isArray(prevSlot?.chronicle) ? foundry.utils.deepClone(prevSlot.chronicle) : [],
    webway: prevSlot?.webway ? foundry.utils.deepClone(prevSlot.webway) : null,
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

