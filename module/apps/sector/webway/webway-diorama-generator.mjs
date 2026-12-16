// module/apps/sector/webway/webway-diorama-generator.mjs
// Процедурный Генератор-Строитель внутренних 3D-измерений хабов, городов и узлов Паутины (Уровень 2):
//   • 8 каноничных архитектурных биомов (Аэльдари, Хаб, Друкхари, Корсары, Арлекины, Некроны, Разлом Варпа, Великий Архив).
//   • 5 объёмных 3D-топологий (Ярусная Цитадель, Лучевой Перекрёсток, Двойные Бастионы, Магистральный Проспект, Расколотый Архипелаг).
//   • Масштабные пресеты + точное число объектов (4–36) + чекбоксы гарантированных построек и активных ярусов.
//   • 7 модульных штампов кварталов (1 клик в 3D ставит связанный комплекс из 3–4 зданий).
//   • Утилиты строителя: авто-прокладка мостов (MST + локальные петли), релаксация (разведение пересечений), достройка районов (merge).
// Все 3D-модели строго из верифицированного пула hero+LOD .glb в assets/sector/models/webway/.

import {
  COMMORRAGH_STRATA,
  COMMORRAGH_STRATA_MAP,
  COMMORRAGH_ARCHETYPE_META,
  COMMORRAGH_FACTIONS,
  COMMORRAGH_LINK_TYPES,
  COMMORRAGH_DATA,
  isCommorraghNode,
  dioramaKeyForNode,
  makeDioramaId,
  normalizeDioramaData
} from "./webway-diorama-data.mjs";

/** Детерминированный генератор псевдослучайных чисел (FNV-1a → Mulberry32). */
export function createDioramaRng(seedInput = "") {
  const str = String(seedInput || "webway-dio");
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = (h >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (arr, rng) => arr[Math.floor(rng() * arr.length) % arr.length];
const randRange = (rng, min, max) => min + rng() * (max - min);
const randInt = (rng, min, max) => Math.floor(randRange(rng, min, max + 0.999));
const seededDioramaId = (prefix, rng, seq = 0) => `${prefix}_${seq.toString(36)}_${Math.floor(rng() * 0x7fffffff).toString(36)}`;

export const DIORAMA_SCALE_PRESETS = Object.freeze({
  outpost:   { key: "outpost",   label: "Аванпост / Застава (6–8)",     min: 6,  max: 8,  spread: 34 },
  hub:       { key: "hub",       label: "Хаб / Порт (11–14)",           min: 11, max: 14, spread: 44 },
  citadel:   { key: "citadel",   label: "Цитадель / Суб-город (17–22)", min: 17, max: 22, spread: 56 },
  megapolis: { key: "megapolis", label: "Мегаполис (26–32)",            min: 26, max: 32, spread: 68 },
  custom:    { key: "custom",    label: "Точное число объектов",        min: 4,  max: 36, spread: 50 }
});

export const DIORAMA_LAYOUTS = Object.freeze({
  citadel_tiers: {
    key: "citadel_tiers",
    label: "Ярусная Цитадель",
    desc: "Центральное ядро на верхнем ярусе, концентрические кольца портов, шпилей и подбрюшья."
  },
  radial_hub: {
    key: "radial_hub",
    label: "Лучевой Перекрёсток",
    desc: "Мощный центр-нексус с 4–5 расходящимися проспектами врат, причалов и заставок."
  },
  twin_spires: {
    key: "twin_spires",
    label: "Двойные Бастионы",
    desc: "Два противостоящих комплекса по разные стороны пропасти, связанные цепями и виадуками."
  },
  spine_concourse: {
    key: "spine_concourse",
    label: "Магистральный Проспект",
    desc: "Вытянутая ось от Входных Врат через Космопорт и Променад к Главной Цитадели."
  },
  shattered_archipelago: {
    key: "shattered_archipelago",
    label: "Расколотый Архипелаг",
    desc: "Парящие острова, перевёрнутые шпили и изолированные сектора на резких перепадах высот."
  }
});

// ── Каталог верифицированных 3D-модулей по ролям и биомам ──────────────────
const BIOME_SPECS = Object.freeze({
  aeldari_sanctum: {
    key: "aeldari_sanctum",
    label: "Святилище / Город Аэльдари",
    icon: "fa-chess-rook",
    color: "#38e8ff",
    skyMood: "aeldari",
    hasRiver: false,
    hasTraffic: true,
    defaultLayout: "citadel_tiers",
    defaultLinkType: "webway",
    subtitle: "Святилище Призрачной Кости",
    factions: ["aeldari_craft", "aeldari_ancient"],
    rulers: ["Совет Провидцев", "Хранители Бесконечности", "Костоправы Свода", "Стражи Врат", "Навигаторы Троп"],
    core: {
      archetype: "black_heart_citadel", glbFile: "webway-city.glb", glbScale: 11.4, glbYOff: -0.6,
      stratum: "high", scale: 1.32,
      names: ["Цитадель Поющей Кости", "Главный Свод Ясновидящих", "Хрустальный Чертог Мира-Корабля", "Алтарь Вечного Контура"],
      sub: "Центральный чертог из психокости",
      lore: "Древний собор из выращенной психокости, гармонизирующий локальные нити Паутины."
    },
    gate: {
      archetype: "webway_gate", glbFile: "webway-gate.glb", glbScale: 9.6, glbYOff: -0.4,
      stratum: "mid", scale: 1.3,
      names: ["Врата Звёздного Пути", "Арка Азуриана", "Магистральный Портал", "Серебряные Врата Свода"],
      sub: "Входной портал Паутины",
      lore: "Сияющая арка из психокости, открывающая проход в главные артерии Паутины."
    },
    sun: {
      archetype: "ilmaea_sun", glbFile: "webway-pocket.glb", glbScale: 8.8, glbYOff: -0.4,
      stratum: "ilmaea", scale: 1.12,
      names: ["Астральное Светило", "Маяк Иши", "Око Эфирного Свода", "Сердце Звёздного Купола"],
      sub: "Энергетический маяк Аэльдари",
      lore: "Искусственный источник ровного эфирного света, питающий резонанс святилища."
    },
    port: {
      archetype: "subrealm_island", glbFile: "webway-hub.glb", glbScale: 9.2, glbYOff: -0.5,
      stratum: "mid", scale: 1.2,
      names: ["Причал Призрачной Кости", "Доки Звёздных Парусов", "Гавань Лунных Крейсеров", "Небесная Пристань"],
      sub: "Парящий причал Аэльдари",
      lore: "Перевалочная платформа из поющей психокости для патрулей и пустотных кораблей."
    },
    landmark: {
      archetype: "archon_bastion", glbFile: "webway-horizon-citadel.glb", glbScale: 9.8, glbYOff: -0.5,
      stratum: "high", scale: 1.18,
      names: ["Шпиль Ясновидящих", "Обсерватория Нитей Судьбы", "Башня Пророков", "Светоносный Бастион"],
      sub: "Обсерватория Призрачной Кости",
      lore: "Изящный шпиль наблюдения за стабильностью соседних магистралей и тенями Варпа."
    },
    underbelly: {
      archetype: "incubus_shrine", glbFile: "webway-horizon-vault.glb", glbScale: 9.2, glbYOff: -0.5,
      stratum: "low", scale: 1.15,
      names: ["Зал Камней Душ", "Нижний Свод Памяти", "Крипта Костоправов", "Хранилище Рунических Ключей"],
      sub: "Нижний ярус памяти",
      lore: "Тихие сводчатые галереи, где в призрачных кристаллах хранятся схемы утраченных троп."
    },
    breach: {
      archetype: "khaines_gate", glbFile: "webway-seal-ward.glb", glbScale: 8.8, glbYOff: -0.3,
      stratum: "abyss", scale: 1.15,
      names: ["Руническая Печать Бездны", "Запечатанная Трещина", "Барьер Провидцев", "Сдержанный Пролом"],
      sub: "Укреплённая печать Паутины",
      lore: "Огненные руны сдерживают древнюю трещину, не давая шёпоту Имматериума проникнуть в узел."
    },
    fillers: [
      { archetype: "scourge_aerie", glbFile: "webway-terminal.glb", glbScale: 8.6, glbYOff: -0.4, strata: ["mid", "high"],
        names: ["Кристалл Навигации", "Резонатор Троп", "Узел Картографа", "Осколок Астролябии"], sub: "Навигационный маяк",
        lore: "Психический кристалл, направляющий корабли сквозь переплетения развилок." },
      { archetype: "foundations_monument", glbFile: "webway-astrolabe-ring.glb", glbScale: 9.0, glbYOff: -0.2, strata: ["high", "ilmaea"],
        names: ["Кольцо Астролябии", "Армиллярный Контур", "Солнечный Резонатор", "Орбитальный Обруч"], sub: "Эфирный ориентир",
        lore: "Медленно вращающееся кольцо с выгравированными рунами глубинных слоёв." },
      { archetype: "skyboard_coliseum", glbFile: "webway-horizon-viaduct.glb", glbScale: 9.0, glbYOff: -0.5, strata: ["mid", "low"],
        names: ["Хрустальный Виадук", "Галерея Тишины", "Пролёт Певцов Кости", "Переход Бесконечности"], sub: "Пролёт-галерея",
        lore: "Ажурный мост из полупрозрачной психокости, соединяющий дальние причалы." },
      { archetype: "subrealm_island", glbFile: "webway-junction.glb", glbScale: 8.8, glbYOff: -0.5, strata: ["mid", "low"],
        names: ["Развилка Трёх Лучей", "Пристань Разведчиков", "Застава Внешнего Кольца", "Площадь Отражений"], sub: "Переходный узел",
        lore: "Укреплённая перекрёстная платформа, контролирующая боковые ответвления." },
      { archetype: "incubus_shrine", glbFile: "webway-special.glb", glbScale: 9.8, glbYOff: -0.6, strata: ["high", "low"],
        names: ["Чертог Аспектов", "Зал Кристальных Хор", "Святилище Хранителей", "Капелла Безмолвного Пения"], sub: "Внутреннее святилище",
        lore: "Закрытый зал, где воины-аспекты и ясновидцы держат дозор." }
    ]
  },

  aeldari_hub: {
    key: "aeldari_hub",
    label: "Торговый Хаб / Перекрёсток",
    icon: "fa-dharmachakra",
    color: "#25f4c8",
    skyMood: "aeldari",
    hasRiver: false,
    hasTraffic: true,
    defaultLayout: "radial_hub",
    defaultLinkType: "webway",
    subtitle: "Узловой перекрёсток и порт Паутины",
    factions: ["aeldari_craft", "null_city", "aeldari_ancient"],
    rulers: ["Капитаны Корсаров", "Совет Причала", "Хранители Перекрёстка", "Вольные Лоцманы", "Навигаторы Хаба"],
    core: {
      archetype: "subrealm_island", glbFile: "webway-nexus.glb", glbScale: 11.4, glbYOff: -0.6,
      stratum: "mid", scale: 1.32,
      names: ["Центральный Перекрёсток", "Великий Узел Причалов", "Кольцо Тысячи Троп", "Сердце Хаба"],
      sub: "Магистральный распределитель",
      lore: "Огромный многоуровневый узел-развязка, где сходятся торговые и военные коридоры."
    },
    gate: {
      archetype: "webway_gate", glbFile: "webway-gate.glb", glbScale: 9.6, glbYOff: -0.4,
      stratum: "mid", scale: 1.3,
      names: ["Северные Врата Хаба", "Врата Магистрали", "Портал Прибытия", "Врата Дальних Трасс"],
      sub: "Главные врата хаба",
      lore: "Широкие врата, способные принимать целые эскадры эскортных судов."
    },
    sun: {
      archetype: "ilmaea_sun", glbFile: "webway-pocket.glb", glbScale: 8.8, glbYOff: -0.4,
      stratum: "ilmaea", scale: 1.1,
      names: ["Навигационный Фонарь", "Эфирное Светило", "Звезда Перекрёстка", "Купольный Маяк"],
      sub: "Ориентир дальнего захода",
      lore: "Яркий эфирный маяк, видимый за многие лиги по магистральным туннелям."
    },
    port: {
      archetype: "obsidian_starport", glbFile: "webway-hub.glb", glbScale: 9.6, glbYOff: -0.5,
      stratum: "mid", scale: 1.24,
      names: ["Главный Причал Хаба", "Доки Перегрузки", "Терминал Парусников", "Гавань Вольных Флотов"],
      sub: "Узловые доки",
      lore: "Ярусы стыковочных причалов для корсарских рейдеров и челноков миров-кораблей."
    },
    landmark: {
      archetype: "slave_promenade", glbFile: "webway-horizon-viaduct.glb", glbScale: 9.4, glbYOff: -0.5,
      stratum: "high", scale: 1.18,
      names: ["Небесный Базар", "Галерея Обмена", "Мост Лоцманов", "Променад Звёздных Купцов"],
      sub: "Торговая галерея хаба",
      lore: "Оживлённый пролёт, где корсары, изгои и посланники обмениваются картами и артефактами."
    },
    underbelly: {
      archetype: "null_city_enclave", glbFile: "webway-horizon-vault.glb", glbScale: 9.0, glbYOff: -0.5,
      stratum: "low", scale: 1.15,
      names: ["Нижние Доки Контрабандистов", "Склады Ремонтников", "Отстойник Повреждённых Судов", "Убежище Изгоев"],
      sub: "Нижний ярус хаба",
      lore: "Скрытые от лишних глаз причалы под основной платформой, куда заходят беглецы."
    },
    breach: {
      archetype: "dysjunction_chasm", glbFile: "webway-dead-end.glb", glbScale: 8.6, glbYOff: -0.5,
      stratum: "abyss", scale: 1.15,
      names: ["Обрушенный Рукав", "Заброшенная Арка", "Закрытый Шлюз Бездны", "Треснувший Переход"],
      sub: "Опасный сектор",
      lore: "Древняя ветвь хаба, отрезанная после прорыва и закрытая руническими заслонами."
    },
    fillers: [
      { archetype: "scourge_aerie", glbFile: "webway-terminal.glb", glbScale: 8.6, glbYOff: -0.4, strata: ["mid", "high"],
        names: ["Терминал Разведки", "Кристалл Лоцманов", "Пост Учёта Трасс", "Узел Астронавигации"], sub: "Станция картографии",
        lore: "Информационный терминал, хранящий актуальное состояние ближайших коридоров." },
      { archetype: "webway_gate", glbFile: "webway-gate.glb", glbScale: 8.6, glbYOff: -0.4, strata: ["mid", "low"],
        names: ["Боковые Врата", "Врата Внешней Ветви", "Запасной Портал", "Арка Разведчиков"], sub: "Вспомогательный портал",
        lore: "Малые врата для быстрой переброски курьеров и патрульных отрядов." },
      { archetype: "subrealm_island", glbFile: "webway-junction.glb", glbScale: 8.8, glbYOff: -0.5, strata: ["mid", "high"],
        names: ["Платформа Досмотра", "Опорный Остров", "Блокпост Артерии", "Карантинный Причал"], sub: "Контрольная платформа",
        lore: "Парящий остров досмотра, контролирующий подходы к центру хаба." },
      { archetype: "foundations_monument", glbFile: "webway-seal-ward.glb", glbScale: 8.4, glbYOff: -0.3, strata: ["high", "low"],
        names: ["Рунический Заслон", "Маяк Стабилизации", "Печать Причала", "Обелиск Тишины"], sub: "Защитный контур",
        lore: "Охранный рунический столб, подавляющий колебания Завесы." },
      { archetype: "archon_bastion", glbFile: "webway-horizon-citadel.glb", glbScale: 9.2, glbYOff: -0.5, strata: ["high"],
        names: ["Башня Коменданта", "Цитадель Дозора", "Шпиль Командования", "Резиденция Навигатора"], sub: "Командный шпиль",
        lore: "Высокий шпиль с обзором всех стыковочных платформ и подходов." }
    ]
  },

  drukhari_subrealm: {
    key: "drukhari_subrealm",
    label: "Суб-реальность Друкхари",
    icon: "fa-skull",
    color: "#fb7185",
    skyMood: "commorragh",
    hasRiver: true,
    hasTraffic: true,
    defaultLayout: "citadel_tiers",
    defaultLinkType: "raid_route",
    subtitle: "Суб-реальность шпилей, арен и ковенов",
    factions: ["black_heart", "obsidian_rose", "flayed_skull", "cult_of_strife", "prophets_of_flesh", "incubi", "mandrakes"],
    rulers: ["Архонт Правящего Кабала", "Суккуб Культа Ведьм", "Мастер-Гомункул Ковена", "Клавекс Инкубов", "Стаи Бичевателей"],
    core: {
      archetype: "black_heart_citadel", glbFile: "commorragh-black-heart.glb", glbScale: 12.2, glbYOff: -1.5,
      stratum: "high", scale: 1.35,
      names: ["Цитадель Архонта", "Обсидиановый Шпиль Владыки", "Твердыня Кровавого Трона", "Шпиль Вечной Пытки"],
      sub: "Политическое сердце суб-реальности",
      lore: "Исполинская обсидиановая цитадель, нависающая над прочими шпилями суб-реальности."
    },
    gate: {
      archetype: "webway_gate", glbFile: "webway-gate.glb", glbScale: 9.2, glbYOff: -0.4,
      stratum: "mid", scale: 1.28,
      names: ["Врата Реальных Налётов", "Портал Кровавой Жатвы", "Арка Рейдеров", "Шлюз Охоты"],
      sub: "Магистральный портал налётов",
      lore: "Укреплённые врата, через которые флотилии уходят на жатву в реальное пространство."
    },
    sun: {
      archetype: "ilmaea_sun", glbFile: "webway-ilmaea-cage.glb", glbScale: 9.6, glbYOff: -0.4,
      stratum: "ilmaea", scale: 1.25,
      names: ["Пленённое Солнце Ильмеа", "Умирающая Звезда Свода", "Алое Ильмеа", "Окованное Светило"],
      sub: "Украденная звезда в клетке",
      lore: "Похищенная из реального космоса звезда, заливающая шпили багровыми сумерками."
    },
    port: {
      archetype: "obsidian_starport", glbFile: "commorragh-starport.glb", glbScale: 9.4, glbYOff: -1.4,
      stratum: "mid", scale: 1.24,
      names: ["Обсидиановый Космопорт", "Пирс Рейдеров", "Порт Багровых Парусов", "Доки Охотников"],
      sub: "Звёздный порт кабалов",
      lore: "Острые как бритвы доки-шпили для «Рейдеров», «Веномов» и корсарских крейсеров."
    },
    landmark: {
      archetype: "grand_crucibael", glbFile: "commorragh-crucibael.glb", glbScale: 9.0, glbYOff: -0.4,
      stratum: "high", scale: 1.22,
      names: ["Арена Крови и Вихря", "Колизей Тысячи Клинков", "Малый Крусибаэль", "Чаша Экстаза"],
      sub: "Гладиаторская арена Культа Ведьм",
      lore: "Многоярусная арена над пропастью, где зрелища боли насыщают души тёмных сородичей."
    },
    underbelly: {
      archetype: "coven_glass_spire", glbFile: "commorragh-coven-spire.glb", glbScale: 9.0, glbYOff: -0.5,
      stratum: "underbelly", scale: 1.2,
      names: ["Стеклянная Башня Амниочанов", "Лаборатории Плоти", "Шпиль Хирургов", "Анатомический Собор"],
      sub: "Владения Ковена Гомункулов",
      lore: "Башни из чёрного стекла и светящихся колб, где творятся гротески и возрождаются павшие."
    },
    breach: {
      archetype: "khaines_gate", glbFile: "commorragh-khaines-gate.glb", glbScale: 10.2, glbYOff: -0.3,
      stratum: "abyss", scale: 1.25,
      names: ["Запечатанная Брешь Кхейна", "Провал Дисъюнкции", "Цепи Карантина", "Теневая Бездна"],
      sub: "Угроза прорыва Имматериума",
      lore: "Скованная звёздными цепями трещина в бездне под суб-реальностью."
    },
    fillers: [
      { archetype: "kabal_spire", glbFile: "webway-drukhari-spire.glb", glbScale: 8.8, glbYOff: -1.0, strata: ["high", "mid"],
        names: ["Шпиль Вассального Кабала", "Башня Оружейников", "Игла Кровавых Контрактов", "Шпиль Ядовитой Розы"], sub: "Цитадель кабала",
        lore: "Узкая бритвенная башня соперничающего кабала, увешанная трофеями." },
      { archetype: "inverted_spire", glbFile: "webway-drukhari-spire.glb", glbScale: 8.6, glbYOff: -0.9, strata: ["high"], inverted: true,
        names: ["Перевёрнутая Игла Интриг", "Висячий Шпиль Шпионов", "Опрокинутый Чертог"], sub: "Перевёрнутая цитадель",
        lore: "Свисающий остриём вниз шпиль искусственной гравитации, доступный лишь по воздуху." },
      { archetype: "incubus_shrine", glbFile: "commorragh-shrine.glb", glbScale: 7.8, glbYOff: -0.4, strata: ["mid", "high"],
        names: ["Святилище Инкубов", "Храм Острого Клайва", "Зал Безмолвных Дуэлянтов"], sub: "Храм наёмных воинов",
        lore: "Суровый обсидиановый храм, где Инкубы оттачивают искусство меча." },
      { archetype: "skyboard_coliseum", glbFile: "commorragh-sky-track.glb", glbScale: 8.8, glbYOff: -0.4, strata: ["mid", "high"],
        names: ["Воздушный Трек Реверов", "Кольцо Геллионов", "Смертельный Виадук"], sub: "Гоночная трасса над бездной",
        lore: "Завитые бритвенные рельсы для смертельных гонок байкеров и геллионов." },
      { archetype: "slave_promenade", glbFile: "commorragh-slave-promenade.glb", glbScale: 8.6, glbYOff: -0.8, strata: ["low", "mid"],
        names: ["Променад Клеток", "Рынок Пленников", "Мост Невольников"], sub: "Невольничий рынок",
        lore: "Многоярусные мосты, увешанные тысячами подвесных клеток с добычей из реального космоса." },
      { archetype: "bone_pits", glbFile: "commorragh-bone-pits.glb", glbScale: 8.6, glbYOff: -0.9, strata: ["underbelly", "low"],
        names: ["Костяные Ямы", "Котлованы Гротесков", "Ямы Экспериментов"], sub: "Угодья Гомункулов",
        lore: "Светящиеся кислотные котлованы, из которых поднимаются сшитые чудовища." },
      { archetype: "sprawls_ruin", glbFile: "commorragh-sprawls.glb", glbScale: 8.2, glbYOff: -0.9, strata: ["low"],
        names: ["Трущобы Иссохших", "Свалка Сломанных Шпилей", "Нижний Разлом"], sub: "Заброшенные руины",
        lore: "Полуразрушенные кварталы, где рыщут одичавшие Иссохшие и банды изгоев." },
      { archetype: "aelindrach_rift", glbFile: "webway-warp-rift.glb", glbScale: 8.8, glbYOff: -0.4, strata: ["abyss", "underbelly"],
        names: ["Теневая Щель Элиндраха", "Провал Мандрагор", "Безлунный Разрыв"], sub: "Граница живых теней",
        lore: "Холодная брешь, из которой выходят бесшумные охотники-мандрагоры." }
    ]
  },

  corsair_haven: {
    key: "corsair_haven",
    label: "Корсарский Порт / Вольный Анклав",
    icon: "fa-anchor",
    color: "#f59e0b",
    skyMood: "commorragh",
    hasRiver: false,
    hasTraffic: true,
    defaultLayout: "spine_concourse",
    defaultLinkType: "chainbridge",
    subtitle: "Вольная гавань ксенонаёмников и корсаров",
    factions: ["null_city", "aeldari_craft", "reaving_tempest", "iron_thorn"],
    rulers: ["Принц Корсаров", "Вольные Военачальники", "Совет Капитанов", "Синдикат Скупщиков", "Наёмники Анклава"],
    core: {
      archetype: "null_city_enclave", glbFile: "commorragh-sec-maegra.glb", glbScale: 9.8, glbYOff: -1.1,
      stratum: "mid", scale: 1.32,
      names: ["Вольный Анклав", "Нулевая Гавань", "Цитадель Принца Корсаров", "Бастион Вольных Клинков"],
      sub: "Центр корсарского анклава",
      lore: "Хаотичное сплетение доков, башен и фортификаций, удерживаемое кодексом корсаров."
    },
    gate: {
      archetype: "webway_gate", glbFile: "webway-gate.glb", glbScale: 9.4, glbYOff: -0.4,
      stratum: "mid", scale: 1.28,
      names: ["Врата Вольных Трасс", "Тайный Портал Корсаров", "Входная Арка Гавани"],
      sub: "Контрабандные врата",
      lore: "Скрытый портал, известный лишь капитанам вольных банд и немногим лоцманам."
    },
    sun: {
      archetype: "ilmaea_sun", glbFile: "webway-pocket.glb", glbScale: 8.8, glbYOff: -0.4,
      stratum: "ilmaea", scale: 1.1,
      names: ["Маяк Звёздных Странников", "Янтарный Фонарь", "Сигнальное Светило"],
      sub: "Портовый маяк",
      lore: "Мерцающее искусственное светило, отмечающее безопасную зону стоянки."
    },
    port: {
      archetype: "obsidian_starport", glbFile: "commorragh-starport.glb", glbScale: 9.2, glbYOff: -1.4,
      stratum: "mid", scale: 1.24,
      names: ["Причалы Стервятников", "Доки Корсарской Флотилии", "Верфь Звёздных Разбойников"],
      sub: "Ремонтные доки и верфи",
      lore: "Загруженные верфи, где чинят трофейные фрегаты и эльдарские «Затмения»."
    },
    landmark: {
      archetype: "slave_promenade", glbFile: "commorragh-slave-promenade.glb", glbScale: 8.8, glbYOff: -0.8,
      stratum: "mid", scale: 1.18,
      names: ["Чёрный Базар Паутины", "Променад Контрабандистов", "Торговый Мост Трофеев"],
      sub: "Рынок редких трофеев и карт",
      lore: "Здесь можно купить карты тайных коридоров, редкое ксено-оружие и услуги наёмников."
    },
    underbelly: {
      archetype: "sprawls_ruin", glbFile: "commorragh-sprawls.glb", glbScale: 8.4, glbYOff: -0.9,
      stratum: "low", scale: 1.18,
      names: ["Трущобы Беглецов", "Свалка Обломков Флота", "Нижние Казематы"],
      sub: "Ничейная зона внизу",
      lore: "Опасный лабиринт разбитых корпусов и обрушенных причалов под главной платформой."
    },
    breach: {
      archetype: "dysjunction_chasm", glbFile: "webway-dead-end.glb", glbScale: 8.6, glbYOff: -0.5,
      stratum: "abyss", scale: 1.15,
      names: ["Обрыв Старой Трассы", "Заминированный Разлом", "Пропасть Обломков"],
      sub: "Отрезанный сектор",
      lore: "Разрушенная часть гавани, превращённая в ловушку для преследователей."
    },
    fillers: [
      { archetype: "subrealm_island", glbFile: "webway-chasm-island.glb", glbScale: 8.4, glbYOff: -1.0, strata: ["mid", "low"],
        names: ["Парящий Причал", "Остров Заставы", "Тайник Контрабанды", "Аванпост Наёмников"], sub: "Опорный остров",
        lore: "Каменно-костяная платформа, заякоренная цепями к основной гавани." },
      { archetype: "subrealm_island", glbFile: "webway-hub.glb", glbScale: 9.0, glbYOff: -0.5, strata: ["mid", "high"],
        names: ["Причал Союзников", "Док Скоростных Баркасов", "Платформа Эльдарских Изгоев"], sub: "Стоянка судов",
        lore: "Изящная платформа из психокости, приспособленная под быструю стоянку." },
      { archetype: "skyboard_coliseum", glbFile: "commorragh-sky-track.glb", glbScale: 8.6, glbYOff: -0.4, strata: ["high", "mid"],
        names: ["Арена Испытаний", "Кольцо Гонщиков", "Трасса Охотников"], sub: "Увеселительный сектор",
        lore: "Место дуэлей, ставок и воздушных гонок между командами корсаров." },
      { archetype: "scourge_aerie", glbFile: "webway-terminal.glb", glbScale: 8.4, glbYOff: -0.4, strata: ["high", "mid"],
        names: ["Маяк Наблюдения", "Станция Перехвата", "Кристалл Лоцмана"], sub: "Разведывательный пост",
        lore: "Перепрошитый кристалл Паутины, отслеживающий приближение чужих флотов." },
      { archetype: "kabal_spire", glbFile: "webway-drukhari-spire.glb", glbScale: 8.4, glbYOff: -0.9, strata: ["high"],
        names: ["Шпиль Покровителя", "Резиденция Барона", "Оружейная Башня"], sub: "Укреплённая резиденция",
        lore: "Башня влиятельного корсарского барона, защищённая турелями." }
    ]
  },

  harlequin_theatre: {
    key: "harlequin_theatre",
    label: "Чертог Арлекинов / Сцена Цегораха",
    icon: "fa-masks-theater",
    color: "#e879f9",
    skyMood: "aeldari",
    hasRiver: false,
    hasTraffic: true,
    defaultLayout: "shattered_archipelago",
    defaultLinkType: "webway",
    subtitle: "Иллюзорная сцена Смеющегося Бога",
    factions: ["harlequins_troupe", "aeldari_ancient"],
    rulers: ["Провидец Теней", "Мастер Труппы", "Шут Смерти", "Хранители Чёрной Библиотеки"],
    core: {
      archetype: "grand_crucibael", glbFile: "webway-special.glb", glbScale: 11.4, glbYOff: -0.6,
      stratum: "high", scale: 1.32,
      names: ["Великая Сцена Смеющегося Бога", "Амфитеатр Мириады Масок", "Чертог Вечного Представления", "Свод Иллюзий"],
      sub: "Центральный театр Труппы",
      lore: "Многомерная арена из переливающейся психокости, где прошлое и будущее разыгрываются заново."
    },
    gate: {
      archetype: "webway_gate", glbFile: "webway-gate.glb", glbScale: 9.4, glbYOff: -0.4,
      stratum: "mid", scale: 1.28,
      names: ["Зеркальные Врата", "Портал Маски", "Кулисы Паутины", "Врата Трёх Улыбок"],
      sub: "Скрытый вход в чертог",
      lore: "Проход, открывающийся лишь тем, кто знает шаг танца или получил приглашение Труппы."
    },
    sun: {
      archetype: "ilmaea_sun", glbFile: "webway-astrolabe-ring.glb", glbScale: 9.8, glbYOff: -0.2,
      stratum: "ilmaea", scale: 1.2,
      names: ["Астролябия Цегораха", "Светило Призм", "Око Смеющегося Бога"],
      sub: "Иллюзорное светило",
      lore: "Вращающиеся призматические кольца, рассыпающие по ярусам калейдоскоп света."
    },
    port: {
      archetype: "subrealm_island", glbFile: "webway-hub.glb", glbScale: 9.0, glbYOff: -0.5,
      stratum: "mid", scale: 1.18,
      names: ["Причал Звёздных Ткачей", "Площадка Призрачных Челноков", "Остров Выхода"],
      sub: "Тайная пристань труппы",
      lore: "Парящая платформа, на которой приземляются «Звёздные Ткачи» и «Пустотные Ткачи»."
    },
    landmark: {
      archetype: "incubus_shrine", glbFile: "webway-horizon-vault.glb", glbScale: 9.4, glbYOff: -0.5,
      stratum: "high", scale: 1.2,
      names: ["Зал Забытых Масок", "Свод Скрытых Хроник", "Галерея Падения"],
      sub: "Архив драматургии",
      lore: "Сводчатая галерея, где запечатлены трагедии Падения и грядущей Последней Битвы."
    },
    underbelly: {
      archetype: "inverted_spire", glbFile: "webway-horizon-citadel.glb", glbScale: 9.2, glbYOff: -0.5,
      stratum: "low", scale: 1.15, inverted: true,
      names: ["Перевёрнутое Закулисье", "Шпиль Солитера", "Отражённый Чертог"],
      sub: "Зеркальное отражение",
      lore: "Опрокинутый в бездну шпиль с изменённой гравитацией — ловушка для незваных гостей."
    },
    breach: {
      archetype: "aelindrach_rift", glbFile: "webway-seal-ward.glb", glbScale: 8.8, glbYOff: -0.3,
      stratum: "abyss", scale: 1.18,
      names: ["Печать Той-Что-Жаждет", "Запертый Занавес", "Бездна Забытых Ролей"],
      sub: "Охранная печать Арлекинов",
      lore: "Тончайшая иллюзорная завеса, скрывающая чертог от взора Губительных Сил."
    },
    fillers: [
      { archetype: "skyboard_coliseum", glbFile: "webway-horizon-viaduct.glb", glbScale: 9.0, glbYOff: -0.5, strata: ["mid", "high"],
        names: ["Зеркальный Мост", "Виадук Призрачных Шагов", "Пролёт Теней"], sub: "Иллюзорный переход",
        lore: "Мост, видимый лишь под определённым углом и меняющий длину при ходьбе." },
      { archetype: "scourge_aerie", glbFile: "webway-terminal.glb", glbScale: 8.6, glbYOff: -0.4, strata: ["mid", "high"],
        names: ["Призма Памяти", "Маяк Труппы", "Кристалл Реплик"], sub: "Навигационная призма",
        lore: "Поющий кристалл, указывающий тайные короткие пути к Чёрной Библиотеке." },
      { archetype: "subrealm_island", glbFile: "webway-chasm-island.glb", glbScale: 8.2, glbYOff: -1.0, strata: ["low", "mid"],
        names: ["Парящая Ложа", "Остров Мимов", "Терраса Сумерек"], sub: "Отделённый фрагмент",
        lore: "Подвешенный в пустоте остров, окружённый голографической дымкой." },
      { archetype: "foundations_monument", glbFile: "webway-seal-ward.glb", glbScale: 8.4, glbYOff: -0.3, strata: ["high", "low"],
        names: ["Страж-Печать", "Руна Смеха", "Обелиск Завесы"], sub: "Защитная руна",
        lore: "Светящаяся руна, сбивающая с толку колдунов и демонов." }
    ]
  },

  necron_dolmen: {
    key: "necron_dolmen",
    label: "Дольменный Узел Некронов",
    icon: "fa-monument",
    color: "#22c55e",
    skyMood: "necron",
    hasRiver: false,
    hasTraffic: false,
    defaultLayout: "twin_spires",
    defaultLinkType: "skybridge",
    subtitle: "Насильственный пробой Чёрного Камня",
    factions: ["necron_dynasty", "warp_anomaly"],
    rulers: ["Криптеки Династии", "Владыка-Надзиратель", "Стражи Гробницы", "Каноптековый Контур"],
    core: {
      archetype: "foundations_monument", glbFile: "webway-necron-pylon.glb", glbScale: 11.4, glbYOff: -0.7,
      stratum: "high", scale: 1.34,
      names: ["Ноктилитовый Монолит", "Ядро Поля Безмолвия", "Центральный Пилон Династии", "Трон Криптека"],
      sub: "Генератор Поля Безмолвия",
      lore: "Колоссальный пилон Чёрного Камня, подавляющий псайкерский резонанс и удерживающий пробой."
    },
    gate: {
      archetype: "webway_gate", glbFile: "webway-dolmen.glb", glbScale: 10.4, glbYOff: -0.6,
      stratum: "mid", scale: 1.32,
      names: ["Дольменные Врата", "Взломный Портал Династии", "Арка Живого Металла"],
      sub: "Насильственный вход Некронов",
      lore: "Исполинские врата из некродермиса и чёрного камня, взломавшие древнюю оболочку Паутины."
    },
    sun: {
      archetype: "ilmaea_sun", glbFile: "webway-astrolabe-ring.glb", glbScale: 9.2, glbYOff: -0.2,
      stratum: "ilmaea", scale: 1.15,
      names: ["Фазовый Резонатор Свода", "Тессерактовое Кольцо", "Корона Ноктилита"],
      sub: "Верхний стабилизатор",
      lore: "Изумрудное кольцо фазового поля, принудительно удерживающее свод от схлопывания."
    },
    port: {
      archetype: "subrealm_island", glbFile: "webway-chasm-island.glb", glbScale: 8.8, glbYOff: -1.0,
      stratum: "mid", scale: 1.2,
      names: ["Плацдарм Монолитов", "Платформа Фазовой Высадки", "Причал Косы Смерти"],
      sub: "Десантная платформа Некронов",
      lore: "Геометрически выверенная платформа из чёрного металла для развёртывания фаланг."
    },
    landmark: {
      archetype: "archon_bastion", glbFile: "webway-necron-pylon.glb", glbScale: 9.6, glbYOff: -0.6,
      stratum: "high", scale: 1.2,
      names: ["Бастион Ноктилита", "Матрица Подавления", "Обелиск Техноманта"],
      sub: "Узел антипсайкерской матрицы",
      lore: "Мощный узел Чёрного Камня, гасящий любые проявления Варпа в радиусе действия."
    },
    underbelly: {
      archetype: "bone_pits", glbFile: "webway-necron-pylon.glb", glbScale: 8.6, glbYOff: -0.6,
      stratum: "underbelly", scale: 1.15,
      names: ["Каноптековые Гнёзда", "Сектор Реанимации", "Нижние Якоря Фазы"],
      sub: "Техническое подбрюшье гробницы",
      lore: "Помещения ремонтных скарабеев, непрерывно латающих стены от отторжения Паутины."
    },
    breach: {
      archetype: "dysjunction_chasm", glbFile: "webway-warp-rift.glb", glbScale: 8.8, glbYOff: -0.4,
      stratum: "abyss", scale: 1.2,
      names: ["Провал Отторжения Паутины", "Схлопывающаяся Бездна", "Зона Иммунной Реакции"],
      sub: "Отторжение инородного клина",
      lore: "Живая ткань Паутины пытается сбросить дольменный клин Некронов в бездну Варпа."
    },
    fillers: [
      { archetype: "incubus_shrine", glbFile: "webway-necron-pylon.glb", glbScale: 8.6, glbYOff: -0.6, strata: ["mid", "high"],
        names: ["Обелиск Удержания", "Столп Стабилизации", "Пилон Гаусс-Обороны", "Якорный Монолит"], sub: "Опорный пилон",
        lore: "Живой металл подпирает распадающиеся психокостные арки." },
      { archetype: "webway_gate", glbFile: "webway-dolmen.glb", glbScale: 9.0, glbYOff: -0.5, strata: ["mid", "low"],
        names: ["Малый Дольмен", "Шлюз Фаланги", "Портал Разведки"], sub: "Боковой пробой",
        lore: "Второстепенный дольменный шлюз, ведущий в соседний коридор." },
      { archetype: "scourge_aerie", glbFile: "webway-terminal.glb", glbScale: 8.2, glbYOff: -0.4, strata: ["mid", "high"],
        names: ["Узел Картографии Криптека", "Хронометрический Маяк", "Сенсорный Обелиск"], sub: "Аналитический узел",
        lore: "Некронский когитатор, взламывающий маршрутную сеть Древних." },
      { archetype: "sprawls_ruin", glbFile: "webway-dead-end.glb", glbScale: 8.4, glbYOff: -0.5, strata: ["low", "abyss"],
        names: ["Осколок Сломанной Арки", "Омертвевший Туннель", "Раздавленный Пролёт"], sub: "Разрушенная психокость",
        lore: "Психокость, почерневшая и рассыпавшаяся при вторжении Династии." }
    ]
  },

  warp_breach: {
    key: "warp_breach",
    label: "Прорыв Варпа / Демонический Бастион",
    icon: "fa-burst",
    color: "#d946ef",
    skyMood: "breach",
    hasRiver: false,
    hasTraffic: false,
    defaultLayout: "shattered_archipelago",
    defaultLinkType: "chainbridge",
    subtitle: "Эпицентр прорыва Имматериума",
    factions: ["warp_anomaly", "mandrakes", "thirteen_scars"],
    rulers: ["Нерождённые", "Владыки Разлома", "Карантин Паутины", "Искажённые Духи"],
    core: {
      archetype: "khaines_gate", glbFile: "webway-warp-rift.glb", glbScale: 10.6, glbYOff: -0.4,
      stratum: "mid", scale: 1.4,
      names: ["Око Прорыва", "Эпицентр Бреши", "Пасть Имматериума", "Рана Паутины"],
      sub: "Открытый прорыв в Варп",
      lore: "Кровоточащая пурпурная воронка, через которую в Паутину вливаются потоки Имматериума."
    },
    gate: {
      archetype: "webway_gate", glbFile: "webway-dead-end.glb", glbScale: 9.0, glbYOff: -0.5,
      stratum: "mid", scale: 1.26,
      names: ["Расколотые Врата", "Обрушенный Портал", "Треснувшая Арка Входа"],
      sub: "Повреждённый входной портал",
      lore: "Половина древней арки сорвана штормом, но проход ещё держится на остатках рун."
    },
    sun: {
      archetype: "ilmaea_sun", glbFile: "webway-ilmaea-cage.glb", glbScale: 9.2, glbYOff: -0.4,
      stratum: "ilmaea", scale: 1.15,
      names: ["Искажённый Маяк", "Чёрная Корона Варпа", "Пульсирующее Око"],
      sub: "Аномальное светило",
      lore: "Изуродованное светило, чьи вспышки отзываются психическими бурями."
    },
    port: {
      archetype: "subrealm_island", glbFile: "webway-chasm-island.glb", glbScale: 8.6, glbYOff: -1.0,
      stratum: "mid", scale: 1.18,
      names: ["Остров Уцелевших Причалов", "Обломок Гавани", "Карантинный Причал"],
      sub: "Оторванная платформа",
      lore: "Клочок уцелевшей психокости, дрейфующий на краю варп-воронки."
    },
    landmark: {
      archetype: "flesh_tower", glbFile: "webway-daemon-bastion.glb", glbScale: 9.4, glbYOff: -0.8,
      stratum: "high", scale: 1.24,
      names: ["Демонический Бастион", "Цитадель Нерождённых", "Шпиль Мутировавшей Кости"],
      sub: "Оплот сил Хаоса в Паутине",
      lore: "Психокость, скрученная шёпотом Имматериума в зловещую пульсирующую твердыню."
    },
    underbelly: {
      archetype: "aelindrach_rift", glbFile: "webway-warp-rift.glb", glbScale: 8.8, glbYOff: -0.4,
      stratum: "underbelly", scale: 1.2,
      names: ["Теневая Сингулярность", "Омут Шёпота", "Вторичный Разрыв"],
      sub: "Глубинная аномалия",
      lore: "Провал, поглощающий свет и притягивающий блуждающие души."
    },
    breach: {
      archetype: "dysjunction_chasm", glbFile: "commorragh-khaines-gate.glb", glbScale: 9.8, glbYOff: -0.3,
      stratum: "abyss", scale: 1.25,
      names: ["Расколотая Печать Бездны", "Сорванный Заслон", "Пропасть Невозврата"],
      sub: "Дно прорыва",
      lore: "Место, где древние печати не выдержали натиска Дисъюнкции."
    },
    fillers: [
      { archetype: "dysjunction_chasm", glbFile: "webway-daemon-bastion.glb", glbScale: 8.2, glbYOff: -0.8, strata: ["low", "high", "underbelly"],
        names: ["Осколок Свода", "Опора Искажения", "Алтарь Разлома", "Осквернённая Башня"], sub: "Захваченный фрагмент",
        lore: "Искажённые обломки древнего узла, зависшие над воронкой." },
      { archetype: "sprawls_ruin", glbFile: "webway-dead-end.glb", glbScale: 8.4, glbYOff: -0.5, strata: ["mid", "low"],
        names: ["Оборванный Проход", "Руины Коридора", "Сломанный Шлюз"], sub: "Разрушенная арка",
        lore: "Коридор, резко обрывающийся в пурпурную пустоту." },
      { archetype: "foundations_monument", glbFile: "webway-seal-ward.glb", glbScale: 8.2, glbYOff: -0.3, strata: ["high", "mid"],
        names: ["Угасающая Печать", "Последний Барьер", "Треснувшая Руна"], sub: "Древняя защита",
        lore: "Последняя уцелевшая руна, не дающая прорыву поглотить соседний сектор." },
      { archetype: "subrealm_island", glbFile: "webway-chasm-island.glb", glbScale: 8.0, glbYOff: -1.0, strata: ["mid", "low"],
        names: ["Дрейфующий Остров", "Осколок Психокости", "Мёртвый Причал"], sub: "Дрейфующая скала",
        lore: "Безжизненный фрагмент древней платформы." }
    ]
  },

  great_archive: {
    key: "great_archive",
    label: "Великая Библиотека / Особое Святилище",
    icon: "fa-book-atlas",
    color: "#f6c453",
    skyMood: "aeldari",
    hasRiver: false,
    hasTraffic: true,
    defaultLayout: "citadel_tiers",
    defaultLinkType: "webway",
    subtitle: "Запретное хранилище знаний Древних",
    factions: ["aeldari_ancient", "harlequins_troupe", "aeldari_craft"],
    rulers: ["Белые Провидцы", "Хранители Архива", "Стражи Запретных Томов", "Совет Древних"],
    core: {
      archetype: "black_heart_citadel", glbFile: "webway-special.glb", glbScale: 12.0, glbYOff: -0.6,
      stratum: "high", scale: 1.36,
      names: ["Великий Чертог Знаний", "Сердце Библиотеки", "Золотой Собор Архивов", "Хранилище Вечности"],
      sub: "Главный зал особой территории",
      lore: "Монументальное святилище из поющей психокости, хранящее хроники со времён Войны в Небесах."
    },
    gate: {
      archetype: "webway_gate", glbFile: "webway-gate.glb", glbScale: 9.6, glbYOff: -0.4,
      stratum: "mid", scale: 1.3,
      names: ["Врата Испытания", "Портал Хранителей", "Арка Допуска"],
      sub: "Охраняемый вход в архив",
      lore: "Врата, пропускающие только чистых разумом или приглашённых Хранителями."
    },
    sun: {
      archetype: "ilmaea_sun", glbFile: "webway-astrolabe-ring.glb", glbScale: 9.8, glbYOff: -0.2,
      stratum: "ilmaea", scale: 1.22,
      names: ["Великая Астролябия", "Сфера Тысячи Эпох", "Солнечный Индекс"],
      sub: "Небесный ориентир архива",
      lore: "Колоссальное золотое кольцо с движущимися рунами всех созвездий галактики."
    },
    port: {
      archetype: "subrealm_island", glbFile: "webway-hub.glb", glbScale: 9.2, glbYOff: -0.5,
      stratum: "mid", scale: 1.2,
      names: ["Причал Посланников", "Пристань Пилигримов", "Внешняя Гавань Архива"],
      sub: "Приёмная платформа",
      lore: "Тихий причал, где гости оставляют оружие и суда перед входом в залы знаний."
    },
    landmark: {
      archetype: "archon_bastion", glbFile: "webway-horizon-citadel.glb", glbScale: 9.8, glbYOff: -0.5,
      stratum: "high", scale: 1.2,
      names: ["Башня Пророчеств", "Шпиль Запретных Хроник", "Обсерватория Эпох"],
      sub: "Высший сектор архива",
      lore: "Высокий шпиль, куда допущены лишь старшие провидцы и белые хранители."
    },
    underbelly: {
      archetype: "incubus_shrine", glbFile: "webway-horizon-vault.glb", glbScale: 9.4, glbYOff: -0.5,
      stratum: "low", scale: 1.18,
      names: ["Свод Запечатанных Томов", "Крипта Памяти Древних", "Нижние Каталоги"],
      sub: "Запретное хранилище",
      lore: "Глубинный ярус, где под семью печатями покоятся опаснейшие знания о Хаосе."
    },
    breach: {
      archetype: "khaines_gate", glbFile: "webway-seal-ward.glb", glbScale: 9.0, glbYOff: -0.3,
      stratum: "abyss", scale: 1.18,
      names: ["Печать Запретного Крыла", "Рунический Замок Бездны", "Карантин Архива"],
      sub: "Магический заслон",
      lore: "Мощнейший рунический контур, изолирующий осквернённые артефакты."
    },
    fillers: [
      { archetype: "scourge_aerie", glbFile: "webway-terminal.glb", glbScale: 8.6, glbYOff: -0.4, strata: ["mid", "high"],
        names: ["Кристалл Каталога", "Индекс Паутины", "Резонатор Поиска", "Зеркало Хроник"], sub: "Узел доступа",
        lore: "Кристаллический терминал, откликающийся на психический запрос читателя." },
      { archetype: "skyboard_coliseum", glbFile: "webway-horizon-viaduct.glb", glbScale: 9.0, glbYOff: -0.5, strata: ["mid", "high"],
        names: ["Галерея Свитков", "Виадук Памяти", "Мост Тишины"], sub: "Крытая галерея",
        lore: "Парящая галерея со стеллажами кристаллических скрижалей." },
      { archetype: "subrealm_island", glbFile: "webway-nexus.glb", glbScale: 9.8, glbYOff: -0.5, strata: ["mid"],
        names: ["Узел Тайных Троп", "Зал Схождения Путей", "Кольцо Хранителей"], sub: "Внутренний нексус",
        lore: "Внутренний перекрёсток, связывающий удалённые крылья архива." },
      { archetype: "foundations_monument", glbFile: "webway-seal-ward.glb", glbScale: 8.4, glbYOff: -0.3, strata: ["high", "low"],
        names: ["Охранная Печать", "Столп Безмолвия", "Руна Отведения"], sub: "Защитный столб",
        lore: "Охранный монумент, отводящий чужой взгляд." }
    ]
  }
});

export const DIORAMA_BIOME_PRESETS = Object.freeze(
  Object.fromEntries(Object.values(BIOME_SPECS).map(b => [
    b.key,
    {
      key: b.key,
      label: b.label,
      icon: b.icon,
      color: b.color,
      skyMood: b.skyMood,
      hasRiver: b.hasRiver,
      hasTraffic: b.hasTraffic,
      defaultLayout: b.defaultLayout,
      defaultLinkType: b.defaultLinkType,
      subtitle: b.subtitle
    }
  ]))
);

/** 7 модульных 3D-штампов кварталов (1 клик в 3D ставит связанный комплекс из 3–4 зданий). */
export const DIORAMA_DISTRICT_STAMPS = Object.freeze([
  {
    key: "aeldari_port",
    label: "Порт Аэльдари",
    icon: "fa-torii-gate",
    color: "#38e8ff",
    desc: "Врата Паутины + Причал Призрачной Кости + Кристалл Навигации",
    defaultStratum: "mid",
    linkType: "webway",
    factionId: "aeldari_craft",
    pieces: [
      { dx: 0,   dy: 0, dz: 0,   archetype: "webway_gate",     glbFile: "webway-gate.glb",     glbScale: 9.4, glbYOff: -0.4, scale: 1.25, name: "Врата Причала",       sub: "Входной портал" },
      { dx: -15, dy: 0, dz: -10, archetype: "subrealm_island", glbFile: "webway-hub.glb",      glbScale: 9.2, glbYOff: -0.5, scale: 1.18, name: "Причал Кости",        sub: "Стыковочный док" },
      { dx: 14,  dy: 2, dz: -9,  archetype: "scourge_aerie",   glbFile: "webway-terminal.glb", glbScale: 8.6, glbYOff: -0.4, scale: 1.08, name: "Кристалл Навигации",  sub: "Маяк захода" }
    ],
    links: [[0, 1, "Артерия Прибытия"], [0, 2, "Луч Навигации"], [1, 2, "Служебный мост"]]
  },
  {
    key: "aeldari_sanctum",
    label: "Святилище",
    icon: "fa-chess-rook",
    color: "#f6c453",
    desc: "Шпиль Ясновидящих + Зал Камней Душ + Кольцо Астролябии",
    defaultStratum: "high",
    linkType: "webway",
    factionId: "aeldari_ancient",
    pieces: [
      { dx: 0,   dy: 0,  dz: 0,   archetype: "archon_bastion",       glbFile: "webway-horizon-citadel.glb", glbScale: 9.8, glbYOff: -0.5, scale: 1.25, name: "Шпиль Ясновидящих", sub: "Обсерватория" },
      { dx: -14, dy: -6, dz: 11,  archetype: "incubus_shrine",       glbFile: "webway-horizon-vault.glb",   glbScale: 9.2, glbYOff: -0.5, scale: 1.12, name: "Зал Камней Душ",    sub: "Свод памяти" },
      { dx: 13,  dy: 5,  dz: -10, archetype: "foundations_monument", glbFile: "webway-astrolabe-ring.glb",  glbScale: 9.0, glbYOff: -0.2, scale: 1.1,  name: "Кольцо Астролябии", sub: "Эфирный контур" }
    ],
    links: [[0, 1, "Спуск Памяти"], [0, 2, "Галерея Провидцев"]]
  },
  {
    key: "kabal_enclave",
    label: "Анклав Кабала",
    icon: "fa-dungeon",
    color: "#fb7185",
    desc: "Цитадель/Шпиль Кабала + Перевёрнутая Игла + Святилище Инкубов",
    defaultStratum: "high",
    linkType: "skybridge",
    factionId: "black_heart",
    pieces: [
      { dx: 0,   dy: 0,  dz: 0,   archetype: "kabal_spire",    glbFile: "webway-drukhari-spire.glb", glbScale: 9.2, glbYOff: -1.0, scale: 1.28, name: "Шпиль Кабала",        sub: "Цитадель Архонта" },
      { dx: -14, dy: 5,  dz: -11, archetype: "inverted_spire", glbFile: "webway-drukhari-spire.glb", glbScale: 8.4, glbYOff: -0.9, scale: 1.12, inverted: true, name: "Перевёрнутая Игла", sub: "Башня интриг" },
      { dx: 15,  dy: -3, dz: 9,   archetype: "incubus_shrine", glbFile: "commorragh-shrine.glb",     glbScale: 7.8, glbYOff: -0.4, scale: 1.12, name: "Святилище Инкубов",   sub: "Охранный храм" }
    ],
    links: [[0, 1, "Цепи Интриг"], [0, 2, "Путь Клайва"]]
  },
  {
    key: "arena_quarter",
    label: "Арена и Трек",
    icon: "fa-trophy",
    color: "#f97316",
    desc: "Арена Крусибаэль + Воздушный Трек + Променад зрителей",
    defaultStratum: "mid",
    linkType: "raid_route",
    factionId: "cult_of_strife",
    pieces: [
      { dx: 0,   dy: 0,  dz: 0,   archetype: "grand_crucibael",   glbFile: "commorragh-crucibael.glb",       glbScale: 8.8, glbYOff: -0.4, scale: 1.24, name: "Арена Клинков",      sub: "Колизей Культа Ведьм" },
      { dx: 16,  dy: 2,  dz: -8,  archetype: "skyboard_coliseum", glbFile: "commorragh-sky-track.glb",       glbScale: 8.6, glbYOff: -0.4, scale: 1.15, name: "Воздушный Трек",     sub: "Трасса реверов" },
      { dx: -14, dy: -4, dz: 11,  archetype: "slave_promenade",   glbFile: "commorragh-slave-promenade.glb", glbScale: 8.4, glbYOff: -0.8, scale: 1.12, name: "Променад Зрителей",  sub: "Торговый мост" }
    ],
    links: [[0, 1, "Трасса Арены"], [0, 2, "Мост Трибун"]]
  },
  {
    key: "coven_underbelly",
    label: "Ковен Плоти",
    icon: "fa-flask-vial",
    color: "#84cc16",
    desc: "Стеклянная Башня Ковена + Костяные Ямы + Трущобы",
    defaultStratum: "underbelly",
    linkType: "chainbridge",
    factionId: "prophets_of_flesh",
    pieces: [
      { dx: 0,   dy: 0,  dz: 0,   archetype: "coven_glass_spire", glbFile: "commorragh-coven-spire.glb", glbScale: 9.0, glbYOff: -0.5, scale: 1.24, name: "Башня Амниочанов", sub: "Лаборатория Ковена" },
      { dx: -15, dy: -2, dz: 9,   archetype: "bone_pits",         glbFile: "commorragh-bone-pits.glb",   glbScale: 8.6, glbYOff: -0.9, scale: 1.18, name: "Костяные Ямы",     sub: "Котлованы плоти" },
      { dx: 14,  dy: 3,  dz: 10,  archetype: "sprawls_ruin",      glbFile: "commorragh-sprawls.glb",     glbScale: 8.2, glbYOff: -0.9, scale: 1.1,  name: "Сектор Опытов",    sub: "Нижние ярусы" }
    ],
    links: [[0, 1, "Лифты Плоти"], [0, 2, "Спуск к Ямам"], [1, 2, "Подбрюшный мост"]]
  },
  {
    key: "necron_outpost",
    label: "Застава Некронов",
    icon: "fa-monument",
    color: "#22c55e",
    desc: "Дольменные Врата + 2 Ноктилитовых Пилона с фазовыми мостами",
    defaultStratum: "mid",
    linkType: "skybridge",
    factionId: "necron_dynasty",
    pieces: [
      { dx: 0,   dy: 0, dz: 10,  archetype: "webway_gate",          glbFile: "webway-dolmen.glb",       glbScale: 10.2, glbYOff: -0.6, scale: 1.25, name: "Дольменные Врата",    sub: "Пробой Династии" },
      { dx: -14, dy: 4, dz: -9,  archetype: "foundations_monument", glbFile: "webway-necron-pylon.glb", glbScale: 9.6,  glbYOff: -0.6, scale: 1.18, name: "Ноктилитовый Пилон I", sub: "Поле Безмолвия" },
      { dx: 14,  dy: 4, dz: -9,  archetype: "foundations_monument", glbFile: "webway-necron-pylon.glb", glbScale: 9.6,  glbYOff: -0.6, scale: 1.18, name: "Ноктилитовый Пилон II", sub: "Якорь стабилизации" }
    ],
    links: [[0, 1, "Фазовый мост"], [0, 2, "Фазовый мост"], [1, 2, "Контур Безмолвия"]]
  },
  {
    key: "warp_anomaly_cluster",
    label: "Зона Прорыва",
    icon: "fa-burst",
    color: "#d946ef",
    desc: "Разрыв Имматериума + Демонический Бастион + Обрушенная Арка",
    defaultStratum: "abyss",
    linkType: "chainbridge",
    factionId: "warp_anomaly",
    pieces: [
      { dx: 0,   dy: 0, dz: 0,   archetype: "khaines_gate",      glbFile: "webway-warp-rift.glb",      glbScale: 9.4, glbYOff: -0.4, scale: 1.3,  name: "Око Бреши",           sub: "Прорыв Варпа" },
      { dx: -15, dy: 4, dz: -10, archetype: "flesh_tower",       glbFile: "webway-daemon-bastion.glb", glbScale: 8.6, glbYOff: -0.8, scale: 1.18, name: "Демонический Бастион", sub: "Оплот Нерождённых" },
      { dx: 15,  dy: -3, dz: 9,  archetype: "dysjunction_chasm", glbFile: "webway-dead-end.glb",       glbScale: 8.4, glbYOff: -0.5, scale: 1.14, name: "Обрушенная Арка",     sub: "Расколотый сектор" }
    ],
    links: [[0, 1, "Искажённый переход"], [0, 2, "Цепи сдерживания"]]
  }
]);

/** Подобрать рекомендуемый биом, масштаб и планировку по параметрам узла Паутины Уровня 1. */
export function inferDioramaPresetForNode(node) {
  if (!node) {
    return {
      biome: "drukhari_subrealm",
      scale: "citadel",
      layout: "citadel_tiers",
      title: "Суб-реальность Паутины",
      subtitle: BIOME_SPECS.drukhari_subrealm.subtitle
    };
  }
  const kind = String(node.kind || "hub");
  const owner = String(node.owner || "");
  const isBreach = kind === "warpRift" || owner === "daemons" || node.stability === "breached";
  const isNecron = kind === "dolmenGate" || owner === "necrons";
  const isDrukhari = owner === "drukhari";
  const isHarlequin = owner === "harlequins";
  const isCorsair = owner === "corsairs" || owner === "contested";

  let biome = "aeldari_sanctum";
  if (isBreach && !isDrukhari) biome = "warp_breach";
  else if (isDrukhari) biome = "drukhari_subrealm";
  else if (isNecron) biome = "necron_dolmen";
  else if (isHarlequin) biome = "harlequin_theatre";
  else if (isCorsair) biome = "corsair_haven";
  else if (kind === "special") biome = "great_archive";
  else if (kind === "hub" || kind === "nexus" || kind === "junction" || kind === "webwayGate" || kind === "terminal") biome = "aeldari_hub";
  else if (kind === "city") biome = "aeldari_sanctum";

  let scale = "hub";
  if (kind === "city" || kind === "nexus") scale = "citadel";
  else if (kind === "hub" || kind === "special") scale = "hub";
  else scale = "outpost";

  const spec = BIOME_SPECS[biome] || BIOME_SPECS.aeldari_sanctum;
  return {
    biome,
    scale,
    layout: spec.defaultLayout,
    title: node.name || spec.label,
    subtitle: node.special?.category || spec.subtitle
  };
}

function uniqueName(baseName, usedSet) {
  const clean = String(baseName || "Локация").trim() || "Локация";
  if (!usedSet.has(clean)) {
    usedSet.add(clean);
    return clean;
  }
  const romans = ["II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
  for (const r of romans) {
    const cand = `${clean} ${r}`;
    if (!usedSet.has(cand)) {
      usedSet.add(cand);
      return cand;
    }
  }
  let k = 11;
  while (usedSet.has(`${clean} ${k}`)) k++;
  const cand = `${clean} ${k}`;
  usedSet.add(cand);
  return cand;
}

function resolveAllowedStratum(preferred, activeStrataSet, rng) {
  if (activeStrataSet.has(preferred)) return preferred;
  const arr = [...activeStrataSet];
  if (!arr.length) return "mid";
  const prefY = COMMORRAGH_STRATA_MAP[preferred]?.elevationY ?? 0;
  let best = arr[0], bestDist = Infinity;
  for (const sid of arr) {
    const d = Math.abs((COMMORRAGH_STRATA_MAP[sid]?.elevationY ?? 0) - prefY);
    if (d < bestDist) { bestDist = d; best = sid; }
  }
  return best || pick(arr, rng);
}

/** Вычислить 3D-позицию для элемента в соответствии с выбранной планировкой. */
function computeLayoutPos(index, total, stratum, layout, spread, rng) {
  const stY = COMMORRAGH_STRATA_MAP[stratum]?.elevationY ?? 0;
  const yJitter = stratum === "ilmaea" ? randRange(rng, 0, 5) : randRange(rng, -2.5, 2.5);
  const y = Math.max(-44, Math.min(40, Math.round((stY + yJitter) * 10) / 10));

  if (index === 0) {
    return { x: 0, y, z: layout === "spine_concourse" ? -16 : 0 };
  }

  const t = index / Math.max(1, total - 1);
  let x = 0, z = 0;

  if (layout === "radial_hub") {
    const arms = 4 + (total >= 16 ? 1 : 0);
    const arm = (index - 1) % arms;
    const tier = Math.floor((index - 1) / arms) + 1;
    const ang = (arm / arms) * Math.PI * 2 + tier * 0.22 + randRange(rng, -0.14, 0.14);
    const rad = Math.min(spread * 1.15, 16 + tier * (spread * 0.34) + randRange(rng, -3, 3));
    x = Math.cos(ang) * rad;
    z = Math.sin(ang) * rad;
  } else if (layout === "twin_spires") {
    const side = index % 2 === 1 ? -1 : 1;
    const rank = Math.floor((index - 1) / 2);
    const ang = randRange(rng, -1.15, 1.15);
    const rad = Math.min(spread * 0.55, 10 + rank * 5.2);
    x = side * (spread * 0.48 + Math.cos(ang) * rad * 0.55);
    z = Math.sin(ang) * spread * 0.68 + randRange(rng, -5, 5);
  } else if (layout === "spine_concourse") {
    const frac = (index - 1) / Math.max(1, total - 2);
    z = (frac - 0.5) * spread * 1.65;
    const side = index % 2 === 0 ? 1 : -1;
    const wing = (index % 3 === 0 ? 0.35 : 0.78) * spread * 0.42;
    x = side * wing + randRange(rng, -5, 5);
  } else if (layout === "shattered_archipelago") {
    const ang = index * 2.39996 + randRange(rng, -0.25, 0.25);
    const rad = Math.min(spread * 1.15, 15 + Math.sqrt(t) * spread * 0.92);
    x = Math.cos(ang) * rad;
    z = Math.sin(ang) * rad;
  } else {
    // citadel_tiers — золотая спираль вокруг центра с ярусным расширением
    const ang = index * 2.39996 + randRange(rng, -0.18, 0.18);
    const ringFactor = stratum === "high" ? 0.62 : (stratum === "ilmaea" ? 0.56 : (stratum === "abyss" ? 0.78 : 0.92));
    const rad = Math.min(spread * 1.08, (14 + Math.sqrt(t) * spread * 0.82) * ringFactor);
    x = Math.cos(ang) * rad;
    z = Math.sin(ang) * rad;
  }

  return {
    x: Math.max(-78, Math.min(78, Math.round(x * 10) / 10)),
    y,
    z: Math.max(-78, Math.min(78, Math.round(z * 10) / 10))
  };
}

/**
 * Мягко развести перекрывающиеся 3D-объекты по горизонтали (XZ) с учётом радиуса зданий,
 * сохраняя вертикальные ярусы (Y).
 */
export function relaxDioramaLayout(data, { iterations = 18, minGap = 15 } = {}) {
  if (!data?.nodes || data.nodes.length < 2) return 0;
  const nodes = data.nodes;
  const startPos = nodes.map(n => [n.x, n.z]);

  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      const radA = (COMMORRAGH_ARCHETYPE_META[a.archetype]?.footprint || 4.5) * (a.scale || 1.1) * 1.35;
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        // На сильно разных ярусах по Y здания могут красиво нависать друг над другом, лишь чуть смещаем
        const dy = Math.abs((a.y || 0) - (b.y || 0));
        const radB = (COMMORRAGH_ARCHETYPE_META[b.archetype]?.footprint || 4.5) * (b.scale || 1.1) * 1.35;
        const target = dy > 16 ? Math.max(7, minGap * 0.45) : Math.max(minGap, radA + radB);
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        if (d < 0.01) {
          dx = Math.cos((i * 7 + j * 13) * 0.9);
          dz = Math.sin((i * 7 + j * 13) * 0.9);
          d = 1;
        }
        if (d < target) {
          const push = (target - d) * 0.42;
          const ux = dx / d, uz = dz / d;
          const wA = i === 0 ? 0.2 : 0.5;
          const wB = 1 - wA;
          a.x = Math.max(-80, Math.min(80, a.x - ux * push * wA));
          a.z = Math.max(-80, Math.min(80, a.z - uz * push * wA));
          b.x = Math.max(-80, Math.min(80, b.x + ux * push * wB));
          b.z = Math.max(-80, Math.min(80, b.z + uz * push * wB));
        }
      }
    }
  }

  let moved = 0;
  for (let i = 0; i < nodes.length; i++) {
    nodes[i].x = Math.round(nodes[i].x * 10) / 10;
    nodes[i].z = Math.round(nodes[i].z * 10) / 10;
    if (Math.hypot(nodes[i].x - startPos[i][0], nodes[i].z - startPos[i][1]) >= 0.4) moved++;
  }
  return moved;
}

const LINK_LABELS_BY_TYPE = Object.freeze({
  webway:      ["Туннель Паутины", "Эфирная Артерия", "Луч Перехода", "Галерея Свода", "Тропа Кости"],
  skybridge:   ["Небесный Виадук", "Парящий Пролёт", "Мост Высоких Шпилей", "Хрустальный Мост"],
  chainbridge: ["Цепной Мост", "Якорная Цепь", "Спуск в Подбрюшье", "Переброс Цепей"],
  raid_route:  ["Маршрут Рейдеров", "Воздушный Коридор", "Подъём Флота", "Трасса Перехвата"]
});

function pickLinkTypeBetween(nA, nB, defaultType) {
  if (nA.archetype === "webway_gate" || nB.archetype === "webway_gate") return "webway";
  if (nA.stratum === "abyss" || nB.stratum === "abyss" || nA.stratum === "underbelly" || nB.stratum === "underbelly") {
    return defaultType === "webway" ? "webway" : "chainbridge";
  }
  if (Math.abs((nA.y || 0) - (nB.y || 0)) >= 14) {
    return defaultType === "raid_route" ? "raid_route" : "chainbridge";
  }
  return COMMORRAGH_LINK_TYPES[defaultType] ? defaultType : "webway";
}

/**
 * Автоматически проложить связную 3D-сеть мостов и туннелей (остов MST + локальные петли)
 * между объектами диорамы, не создавая дубликатов и не трогая существующие связи.
 */
export function autoConnectDioramaLinks(data, { density = "balanced", defaultType = "webway", rng = Math.random, deterministicIds = false } = {}) {
  if (!data?.nodes || data.nodes.length < 2) return 0;
  if (!Array.isArray(data.links)) data.links = [];

  // Светила (ilmaea_sun) соединяем только если они единственные или при плотной сети — иначе оставляем парить над городом
  const connectables = data.nodes.filter(n => n.archetype !== "ilmaea_sun");
  const pool = connectables.length >= 2 ? connectables : data.nodes;
  const byId = new Map(pool.map(n => [n.id, n]));

  const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const existing = new Set(data.links.map(l => pairKey(l.fromId, l.toId)));
  const deg = new Map(pool.map(n => [n.id, 0]));
  for (const l of data.links) {
    if (deg.has(l.fromId)) deg.set(l.fromId, deg.get(l.fromId) + 1);
    if (deg.has(l.toId)) deg.set(l.toId, deg.get(l.toId) + 1);
  }

  // Union-Find по текущим связям
  const parent = new Map(pool.map(n => [n.id, n.id]));
  const find = (x) => {
    let cur = x;
    while (parent.get(cur) !== cur) cur = parent.get(cur);
    let p = x;
    while (p !== cur) { const nx = parent.get(p); parent.set(p, cur); p = nx; }
    return cur;
  };
  const union = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra === rb) return false;
    parent.set(ra, rb);
    return true;
  };
  for (const l of data.links) {
    if (parent.has(l.fromId) && parent.has(l.toId)) union(l.fromId, l.toId);
  }

  const candEdges = [];
  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      const a = pool[i], b = pool[j];
      const pk = pairKey(a.id, b.id);
      if (existing.has(pk)) continue;
      const dist = Math.hypot(a.x - b.x, (a.y - b.y) * 1.15, a.z - b.z);
      candEdges.push({ a: a.id, b: b.id, dist, pk });
    }
  }
  candEdges.sort((e1, e2) => e1.dist - e2.dist);

  let added = 0;
  const pushLink = (aId, bId, pk) => {
    const nA = byId.get(aId), nB = byId.get(bId);
    if (!nA || !nB) return;
    const type = pickLinkTypeBetween(nA, nB, defaultType);
    const lblPool = LINK_LABELS_BY_TYPE[type] || LINK_LABELS_BY_TYPE.webway;
    data.links.push({
      id: deterministicIds ? seededDioramaId("dl", rng, data.links.length) : makeDioramaId("dl"),
      fromId: aId,
      toId: bId,
      type,
      label: pick(lblPool, rng)
    });
    existing.add(pk);
    deg.set(aId, (deg.get(aId) || 0) + 1);
    deg.set(bId, (deg.get(bId) || 0) + 1);
    added++;
  };

  // Шаг 1: гарантированная связность всех компонент (Kruskal MST)
  for (const e of candEdges) {
    if (union(e.a, e.b)) {
      pushLink(e.a, e.b, e.pk);
    }
  }

  // Шаг 2: дополнительные поперечные мосты и петли по плотности
  const extraRatio = density === "sparse" ? 0.12 : (density === "dense" ? 0.55 : 0.28);
  const targetExtra = Math.max(0, Math.round(pool.length * extraRatio));
  const maxDeg = density === "sparse" ? 3 : (density === "dense" ? 5 : 4);
  let extraAdded = 0;
  for (const e of candEdges) {
    if (extraAdded >= targetExtra) break;
    if (existing.has(e.pk)) continue;
    if (e.dist > 46) continue;
    if ((deg.get(e.a) || 0) >= maxDeg || (deg.get(e.b) || 0) >= maxDeg) continue;
    pushLink(e.a, e.b, e.pk);
    extraAdded++;
  }

  return added;
}

/**
 * Сгенерировать полноценную процедурную 3D-диораму для любого хаба, города или узла Паутины.
 */
export function generateDioramaLayout({
  id = "",
  title = "",
  subtitle = "",
  biome = "aeldari_sanctum",
  layout = "",
  scale = "hub",
  exactCount = null,
  seed = "",
  strata = null,
  linkDensity = "balanced",
  threatLevel = 3,
  gmSecretPct = 0,
  hasRiver = null,
  hasTraffic = null,
  ensureGate = true,
  ensureSun = true,
  ensurePort = true,
  ensureLandmark = true,
  ensureUnderbelly = false,
  ensureBreach = false,
  sourceNode = null
} = {}) {
  const spec = BIOME_SPECS[biome] || BIOME_SPECS.aeldari_sanctum;
  const effLayout = DIORAMA_LAYOUTS[layout] ? layout : spec.defaultLayout;
  const scaleDef = DIORAMA_SCALE_PRESETS[scale] || DIORAMA_SCALE_PRESETS.hub;
  const effSeed = String(seed || `${id || title || biome}-${biome}-${effLayout}`);
  const rng = createDioramaRng(effSeed);

  const count = scale === "custom" && Number.isFinite(Number(exactCount))
    ? Math.max(4, Math.min(36, Math.round(Number(exactCount))))
    : randInt(rng, scaleDef.min, scaleDef.max);
  const spread = scale === "custom"
    ? Math.max(30, Math.min(72, 24 + count * 1.45))
    : scaleDef.spread;

  const activeStrata = Array.isArray(strata) && strata.length
    ? new Set(strata.filter(s => COMMORRAGH_STRATA_MAP[s]))
    : new Set(COMMORRAGH_STRATA.map(s => s.id));
  if (!activeStrata.size) activeStrata.add("mid");

  const usedNames = new Set();
  const spHalls = Array.isArray(sourceNode?.special?.halls) ? [...sourceNode.special.halls] : [];
  let hallIdx = 0;
  const takeHallOrName = (nameList) => {
    if (hallIdx < spHalls.length && spHalls[hallIdx]) {
      return uniqueName(spHalls[hallIdx++], usedNames);
    }
    return uniqueName(pick(nameList, rng), usedNames);
  };

  const baseThreat = Math.max(1, Math.min(5, Math.round(Number(threatLevel) || 3)));
  const nodes = [];

  const pushSpecNode = (itemSpec, roleIdx, { fixedName = "", forcedStratum = "", isCore = false, allowGmSecret = false } = {}) => {
    const prefStratum = forcedStratum
      || (Array.isArray(itemSpec.strata) ? pick(itemSpec.strata, rng) : (itemSpec.stratum || "mid"));
    const stratum = resolveAllowedStratum(prefStratum, activeStrata, rng);
    const pos = computeLayoutPos(roleIdx, count, stratum, effLayout, spread, rng);
    // Входным вратам даём выраженное фасадное положение по +Z в магистральном/ярусном плане
    if (itemSpec === spec.gate && effLayout !== "twin_spires") {
      pos.x = Math.round(randRange(rng, -8, 8) * 10) / 10;
      pos.z = Math.min(72, Math.round((spread * 0.72) * 10) / 10);
    }
    const fac = pick(spec.factions, rng);
    const nm = fixedName ? uniqueName(fixedName, usedNames) : takeHallOrName(itemSpec.names || ["Локация"]);
    const thr = Math.max(1, Math.min(5, baseThreat + (isCore ? 1 : randInt(rng, -1, 1))));
    const sc = Number.isFinite(itemSpec.scale)
      ? Math.round((itemSpec.scale * randRange(rng, 0.92, 1.08)) * 100) / 100
      : Math.round(randRange(rng, 0.95, 1.22) * 100) / 100;
    const secretChance = Math.max(0, Math.min(50, Number(gmSecretPct) || 0)) / 100;
    const gmOnly = Boolean(allowGmSecret && secretChance > 0 && rng() < secretChance);
    nodes.push({
      id: seededDioramaId("dn", rng, nodes.length),
      archetype: itemSpec.archetype || "kabal_spire",
      glbFile: itemSpec.glbFile || "",
      glbScale: itemSpec.glbScale || 9.0,
      glbYOff: itemSpec.glbYOff ?? -0.5,
      name: nm,
      subtitle: itemSpec.sub || "",
      factionId: itemSpec === spec.sun || itemSpec === spec.breach ? (spec.skyMood === "aeldari" && itemSpec === spec.sun ? "aeldari_ancient" : "warp_anomaly") : fac,
      stratum,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      rotationY: Math.round(randRange(rng, 0, Math.PI * 2) * 100) / 100,
      scale: sc,
      inverted: Boolean(itemSpec.inverted),
      threatLevel: thr,
      ruler: pick(spec.rulers, rng),
      lore: (isCore && sourceNode?.notes) ? sourceNode.notes : (itemSpec.lore || "Архитектурный комплекс в глубинах Паутины."),
      gmOnly
    });
  };

  // 1. Ядро узла (всегда первый объект)
  const coreName = title
    ? (spec.key === "warp_breach" || spec.key === "necron_dolmen" ? title : `${pick(spec.core.names, rng)}: ${title}`)
    : pick(spec.core.names, rng);
  pushSpecNode(spec.core, 0, { fixedName: coreName, isCore: true });

  // 2. Обязательные гарантированные элементы
  if (ensureGate && nodes.length < count)       pushSpecNode(spec.gate, nodes.length);
  if (ensurePort && nodes.length < count)       pushSpecNode(spec.port, nodes.length);
  if (ensureLandmark && nodes.length < count)   pushSpecNode(spec.landmark, nodes.length);
  if (ensureSun && nodes.length < count && activeStrata.has("ilmaea")) pushSpecNode(spec.sun, nodes.length);
  if (ensureUnderbelly && nodes.length < count) pushSpecNode(spec.underbelly, nodes.length, { allowGmSecret: true });
  if (ensureBreach && nodes.length < count)     pushSpecNode(spec.breach, nodes.length, { allowGmSecret: true });

  // 3. Дополнительные здания до целевого числа из пула биома
  const fillerPool = [
    ...spec.fillers,
    spec.port,
    spec.landmark,
    spec.underbelly
  ].filter(Boolean);
  let safety = 0;
  while (nodes.length < count && safety++ < 120) {
    const f = pick(fillerPool, rng);
    pushSpecNode(f, nodes.length, { allowGmSecret: true });
  }

  const out = normalizeDioramaData({
    id: String(id || sourceNode?.id || seededDioramaId("dio", rng, 0)),
    title: String(title || sourceNode?.name || spec.label).trim(),
    subtitle: String(subtitle || sourceNode?.special?.category || spec.subtitle).trim(),
    hasRiver: hasRiver !== null ? Boolean(hasRiver) : Boolean(spec.hasRiver),
    hasTraffic: hasTraffic !== null ? Boolean(hasTraffic) : Boolean(spec.hasTraffic),
    skyMood: spec.skyMood,
    nodes,
    links: []
  }, id || sourceNode?.id || "diorama");

  relaxDioramaLayout(out, { iterations: 22, minGap: 15 });
  autoConnectDioramaLinks(out, { density: linkDensity, defaultType: spec.defaultLinkType, rng, deterministicIds: true });
  return out;
}

/**
 * Поставить модульный 3D-штамп квартала (3–4 связанных здания) в точку (x, y, z)
 * с авто-переименованием и опциональной связью к ближайшему существующему объекту.
 */
export function stampDioramaCluster(data, {
  stampKey = "aeldari_port",
  x = 0,
  y = null,
  z = 0,
  stratum = "",
  autoLink = true,
  gmOnly = false,
  seed = ""
} = {}) {
  const stamp = DIORAMA_DISTRICT_STAMPS.find(s => s.key === stampKey) || DIORAMA_DISTRICT_STAMPS[0];
  if (!data || !stamp) return { nodes: [], links: [] };
  if (!Array.isArray(data.nodes)) data.nodes = [];
  if (!Array.isArray(data.links)) data.links = [];

  const effStratum = COMMORRAGH_STRATA_MAP[stratum] ? stratum : stamp.defaultStratum;
  const baseY = Number.isFinite(Number(y)) ? Number(y) : (COMMORRAGH_STRATA_MAP[effStratum]?.elevationY ?? 0);
  const rng = createDioramaRng(seed || `${stampKey}-${Math.round(x)}-${Math.round(z)}-${data.nodes.length}`);
  const rot = randRange(rng, 0, Math.PI * 2);
  const cosR = Math.cos(rot), sinR = Math.sin(rot);
  const usedNames = new Set(data.nodes.map(n => n.name));

  // Найти ближайший существующий объект ДО добавления штампа (для авто-моста)
  let nearest = null, bestD = 58;
  if (autoLink && data.nodes.length) {
    for (const n of data.nodes) {
      const d = Math.hypot(n.x - x, (n.y - baseY) * 0.9, n.z - z);
      if (d < bestD) { bestD = d; nearest = n; }
    }
  }

  const createdNodes = [];
  for (const p of stamp.pieces) {
    const rx = p.dx * cosR - p.dz * sinR;
    const rz = p.dx * sinR + p.dz * cosR;
    const nx = Math.max(-84, Math.min(84, Math.round((x + rx) * 10) / 10));
    const ny = Math.max(-48, Math.min(46, Math.round((baseY + (p.dy || 0)) * 10) / 10));
    const nz = Math.max(-84, Math.min(84, Math.round((z + rz) * 10) / 10));
    const node = {
      id: makeDioramaId("dn"),
      archetype: p.archetype,
      glbFile: p.glbFile,
      glbScale: p.glbScale || 9.0,
      glbYOff: p.glbYOff ?? -0.5,
      name: uniqueName(p.name, usedNames),
      subtitle: p.sub || stamp.label,
      factionId: stamp.factionId,
      stratum: effStratum,
      x: nx,
      y: ny,
      z: nz,
      rotationY: Math.round(randRange(rng, 0, Math.PI * 2) * 100) / 100,
      scale: p.scale || 1.15,
      inverted: Boolean(p.inverted),
      threatLevel: 3,
      ruler: COMMORRAGH_FACTIONS[stamp.factionId]?.name || "Хранители",
      lore: `Модульный квартал «${stamp.label}»: ${stamp.desc}.`,
      gmOnly: Boolean(gmOnly)
    };
    data.nodes.push(node);
    createdNodes.push(node);
  }

  const createdLinks = [];
  for (const [ia, ib, lbl] of (stamp.links || [])) {
    const nA = createdNodes[ia], nB = createdNodes[ib];
    if (!nA || !nB) continue;
    const l = {
      id: makeDioramaId("dl"),
      fromId: nA.id,
      toId: nB.id,
      type: stamp.linkType || "webway",
      label: lbl || COMMORRAGH_LINK_TYPES[stamp.linkType || "webway"].name
    };
    data.links.push(l);
    createdLinks.push(l);
  }

  if (nearest && createdNodes[0]) {
    const l = {
      id: makeDioramaId("dl"),
      fromId: nearest.id,
      toId: createdNodes[0].id,
      type: stamp.linkType || "webway",
      label: `Переход к «${createdNodes[0].name}»`
    };
    data.links.push(l);
    createdLinks.push(l);
  }

  return { nodes: createdNodes, links: createdLinks };
}

/**
 * Безопасно достроить сгенерированный район к существующей 3D-диораме:
 * смещает входящие объекты в свободный квадрант, избегает коллизий ID/имён и связывает мостом с ближайшим узлом базы.
 */
export function mergeDioramaData(base, incoming, { autoBridge = true } = {}) {
  if (!base?.nodes?.length) return normalizeDioramaData(incoming, base?.id || incoming?.id || "diorama");
  if (!incoming?.nodes?.length) return normalizeDioramaData(base, base.id);

  const out = normalizeDioramaData(base, base.id);
  const usedIds = new Set(out.nodes.map(n => n.id));
  const usedLinkIds = new Set(out.links.map(l => l.id));
  const usedNames = new Set(out.nodes.map(n => n.name));

  // Определяем наименее заселённый угол вокруг центра базы
  const quadrantCounts = [0, 0, 0, 0];
  for (const n of out.nodes) {
    const q = (n.x >= 0 ? 0 : 1) + (n.z >= 0 ? 0 : 2);
    quadrantCounts[q]++;
  }
  const bestQ = quadrantCounts.indexOf(Math.min(...quadrantCounts));
  const offX = (bestQ % 2 === 0 ? 1 : -1) * 34;
  const offZ = (bestQ < 2 ? 1 : -1) * 34;

  const idMap = new Map();
  const addedNodes = [];
  for (const n of incoming.nodes) {
    let id = n.id || makeDioramaId("dn");
    while (usedIds.has(id)) id = makeDioramaId("dn");
    usedIds.add(id);
    idMap.set(n.id, id);
    const copy = {
      ...n,
      id,
      name: uniqueName(n.name, usedNames),
      x: Math.max(-84, Math.min(84, Math.round((n.x * 0.65 + offX) * 10) / 10)),
      z: Math.max(-84, Math.min(84, Math.round((n.z * 0.65 + offZ) * 10) / 10))
    };
    out.nodes.push(copy);
    addedNodes.push(copy);
  }

  for (const l of (incoming.links || [])) {
    const fromId = idMap.get(l.fromId);
    const toId = idMap.get(l.toId);
    if (!fromId || !toId || fromId === toId) continue;
    let id = l.id || makeDioramaId("dl");
    while (usedLinkIds.has(id)) id = makeDioramaId("dl");
    usedLinkIds.add(id);
    out.links.push({ ...l, id, fromId, toId });
  }

  if (autoBridge && addedNodes.length && base.nodes.length) {
    let bestPair = null, bestD = Infinity;
    for (const a of base.nodes) {
      if (a.archetype === "ilmaea_sun") continue;
      for (const b of addedNodes) {
        if (b.archetype === "ilmaea_sun") continue;
        const d = Math.hypot(a.x - b.x, (a.y - b.y) * 0.9, a.z - b.z);
        if (d < bestD) { bestD = d; bestPair = [a, b]; }
      }
    }
    if (bestPair) {
      out.links.push({
        id: makeDioramaId("dl"),
        fromId: bestPair[0].id,
        toId: bestPair[1].id,
        type: "webway",
        label: `Магистраль к «${bestPair[1].name}»`
      });
    }
  }

  relaxDioramaLayout(out, { iterations: 12, minGap: 14 });
  return normalizeDioramaData(out, out.id);
}

/**
 * Разрешить 3D-диораму для узла Паутины:
 *  1) Сохранённая кастомная версия ГМа из `W.dioramas[key]` → вернуть её.
 *  2) Комморраг → каноническая 34-узловая 6-ярусная диорама `COMMORRAGH_DATA`.
 *  3) Любой другой хаб / город / нексус / особая территория / врата → детерминированный процедурный узел по его ID.
 */
export function resolveOrGenerateDioramaForNode(W, nodeOrNull) {
  const key = dioramaKeyForNode(nodeOrNull);
  const saved = W?.dioramas && typeof W.dioramas === "object" ? W.dioramas[key] : null;
  if (saved && typeof saved === "object") {
    return normalizeDioramaData(saved, key);
  }
  if (!nodeOrNull || isCommorraghNode(nodeOrNull)) {
    return normalizeDioramaData(COMMORRAGH_DATA, "commorragh");
  }
  const preset = inferDioramaPresetForNode(nodeOrNull);
  const isDru = preset.biome === "drukhari_subrealm";
  const isBreach = preset.biome === "warp_breach" || nodeOrNull.stability === "breached";
  return generateDioramaLayout({
    id: key,
    title: preset.title,
    subtitle: preset.subtitle,
    biome: preset.biome,
    layout: preset.layout,
    scale: preset.scale,
    seed: `node-${nodeOrNull.id || nodeOrNull.name || "ww"}`,
    threatLevel: isBreach ? 5 : (isDru ? 4 : 3),
    ensureGate: true,
    ensureSun: preset.scale !== "outpost" || isDru,
    ensurePort: true,
    ensureLandmark: true,
    ensureUnderbelly: isDru || preset.scale === "citadel" || preset.scale === "megapolis",
    ensureBreach: isBreach || (isDru && preset.scale !== "outpost"),
    sourceNode: nodeOrNull
  });
}
