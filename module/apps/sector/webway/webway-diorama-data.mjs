// module/apps/sector/webway/webway-diorama-data.mjs
// Исходная компоновка Уровня 2 (3D-диорамы внутренних узлов Паутины):
//   • Комморра — 20 записей фракций, 6 вертикальных ярусов, 26 архитектурных архетипов, 34 локации и 36 связей.
//   • Детерминированный генератор тематических 3D-диорам для любых узлов Паутины
//     (Варп-разломы, Дольмены Некронов, Друкхарские порты, Святилища/Библиотеки Аэльдари, Нексусы, Карманы, Хабы).

export const COMMORRAGH_FACTIONS = Object.freeze({
  black_heart:      { name: "Кабал Чёрного Сердца",            color: "#10b981" },
  obsidian_rose:    { name: "Кабал Обсидиановой Розы",         color: "#e11d48" },
  poisoned_tongue:  { name: "Кабал Отравленного Языка",        color: "#6366f1" },
  flayed_skull:     { name: "Кабал Освежёванного Черепа",      color: "#ef4444" },
  dying_sun:        { name: "Кабал Умирающего Солнца",         color: "#f59e0b" },
  iron_thorn:       { name: "Повелители Железного Шипа",       color: "#94a3b8" },
  reaving_tempest:  { name: "Кабал Пожинающей Бури",           color: "#06b6d4" },
  cult_of_strife:   { name: "Культ Раздора",                   color: "#dc2626" },
  red_grief:        { name: "Культ Красной Скорби",            color: "#f97316" },
  prophets_of_flesh:{ name: "Пророки Плоти",                   color: "#22d3ee" },
  thirteen_scars:   { name: "Ковен Тринадцати Шрамов",         color: "#84cc16" },
  incubi:           { name: "Ордены Инкубов",                  color: "#eab308" },
  scourges:         { name: "Стаи Бичевателей",                color: "#fb923c" },
  mandrakes:        { name: "Мандрагоры Элиндраха",            color: "#a855f7" },
  null_city:        { name: "Наёмники Сек-Мегра / Порты",      color: "#f59e0b" },
  warp_anomaly:     { name: "Аномалии Паутины / Ильмеа",       color: "#d946ef" },
  aeldari_craft:    { name: "Хранители Искусственных Миров",   color: "#38e8ff" },
  aeldari_ancient:  { name: "Древние Хранители Паутины",       color: "#f6c453" },
  harlequins_troupe:{ name: "Труппы Арлекинов Цегораха",       color: "#e879f9" },
  necron_dynasty:   { name: "Династии Некронов",               color: "#22c55e" }
});

export const COMMORRAGH_STRATA = Object.freeze([
  { id: "ilmaea",     short: "Ильмеа",  name: "Небеса Ильмеа",            elevationY:  28, color: "#ff7b3b" },
  { id: "high",       short: "Верх",    name: "Верхний Коммораг",         elevationY:  13, color: "#25f4c8" },
  { id: "mid",        short: "Порты",   name: "Средние Ярусы и Порты",    elevationY:   0, color: "#38bdf8" },
  { id: "low",        short: "Низы",    name: "Нижний Коммораг",          elevationY: -13, color: "#f59e0b" },
  { id: "underbelly", short: "Ковены",  name: "Подбрюшье Ковенов",        elevationY: -25, color: "#84cc16" },
  { id: "abyss",      short: "Бездна",  name: "Бездна и Суб-реальности",  elevationY: -37, color: "#c026d3" }
]);

export const COMMORRAGH_STRATA_MAP = Object.freeze(
  Object.fromEntries(COMMORRAGH_STRATA.map(s => [s.id, s]))
);

export const COMMORRAGH_ARCHETYPE_META = Object.freeze({
  black_heart_citadel:  { footprint: 5.5, height: 24 },
  kabal_spire:          { footprint: 3.4, height: 17 },
  inverted_spire:       { footprint: 3.5, height: 16 },
  archon_bastion:       { footprint: 4.5, height: 13 },
  foundations_monument: { footprint: 4.0, height: 12 },
  grand_crucibael:      { footprint: 6.2, height: 10 },
  spire_pit_arena:      { footprint: 4.4, height: 13 },
  skyboard_coliseum:    { footprint: 5.0, height:  9 },
  coven_glass_spire:    { footprint: 3.8, height: 15 },
  anatomical_opera:     { footprint: 5.0, height: 11 },
  flesh_tower:          { footprint: 4.0, height: 14 },
  bone_pits:            { footprint: 5.2, height:  7 },
  webway_gate:          { footprint: 4.5, height: 14 },
  khaines_gate:         { footprint: 6.0, height: 18 },
  obsidian_starport:    { footprint: 5.8, height: 16 },
  vertinex_hangar:      { footprint: 5.4, height:  9 },
  iconoclast_mound:     { footprint: 4.6, height:  8 },
  incubus_shrine:       { footprint: 3.8, height: 13 },
  scourge_aerie:        { footprint: 3.0, height: 16 },
  null_city_enclave:    { footprint: 5.5, height:  9 },
  sprawls_ruin:         { footprint: 4.8, height:  8 },
  slave_promenade:      { footprint: 4.8, height:  8 },
  ilmaea_sun:           { footprint: 5.5, height: 11 },
  aelindrach_rift:      { footprint: 5.8, height: 12 },
  subrealm_island:      { footprint: 6.8, height:  7 },
  dysjunction_chasm:    { footprint: 5.6, height: 10 }
});

export const COMMORRAGH_LINK_TYPES = Object.freeze({
  skybridge:   { name: "Небесный Виадук",  color: "#38bdf8" },
  chainbridge: { name: "Цепной Мост",      color: "#f59e0b" },
  webway:      { name: "Туннель Паутины",  color: "#25f4c8" },
  raid_route:  { name: "Маршрут Рейдеров", color: "#ff3b6b" }
});

export const DIORAMA_SKY_MOODS = Object.freeze({
  commorragh: { key: "commorragh", label: "Комморраг (багровые сумерки)" },
  aeldari:    { key: "aeldari",    label: "Святилище Аэльдари (бирюза и золото)" },
  necron:     { key: "necron",     label: "Гробница Некронов (изумруд)" },
  breach:     { key: "breach",     label: "Разрыв Варпа (пурпурный шторм)" }
});

export const DIORAMA_ARCHETYPE_LABELS = Object.freeze({
  black_heart_citadel:  "Цитадель / Великий Шпиль",
  kabal_spire:          "Шпиль Кабала",
  inverted_spire:       "Перевёрнутый Шпиль",
  archon_bastion:       "Бастион / Обсерватория",
  foundations_monument: "Монумент / Монолит",
  grand_crucibael:      "Великая Арена",
  spire_pit_arena:      "Арена «Яма»",
  skyboard_coliseum:    "Воздушный Колизей / Трек",
  coven_glass_spire:    "Стеклянная Башня Ковена",
  anatomical_opera:     "Анатомическая Опера",
  flesh_tower:          "Башня Плоти",
  bone_pits:            "Костяные Ямы",
  webway_gate:          "Врата Паутины",
  khaines_gate:         "Врата Кхейна / Печать",
  obsidian_starport:    "Звёздный Порт / Доки",
  vertinex_hangar:      "Небесный Ангар",
  iconoclast_mound:     "Курган Руин",
  incubus_shrine:       "Святилище / Храм",
  scourge_aerie:        "Высотная Игла / Маяк",
  null_city_enclave:    "Анклав / Нулевой Город",
  sprawls_ruin:         "Руины / Трущобы",
  slave_promenade:      "Торговый Променад",
  ilmaea_sun:           "Светило / Пленённое Солнце",
  aelindrach_rift:      "Теневой Провал",
  subrealm_island:      "Парящий Остров / Причал",
  dysjunction_chasm:    "Пропасть Дисъюнкции"
});

export const DIORAMA_GLB_PRESETS = Object.freeze([
  { file: "",                              label: "По умолчанию архетипа",             group: "Базовые",    scale: 9.0,  yOff: -0.5 },
  { file: "webway-gate.glb",               label: "Врата Паутины (Аэльдари)",          group: "Аэльдари",   scale: 9.4,  yOff: -0.4 },
  { file: "webway-nexus.glb",              label: "Великий Нексус Паутины",            group: "Аэльдари",   scale: 11.5, yOff: -0.6 },
  { file: "webway-city.glb",               label: "Город-Порт Призрачной Кости",       group: "Аэльдари",   scale: 10.5, yOff: -0.6 },
  { file: "webway-hub.glb",                label: "Причал / Хаб Аэльдари",             group: "Аэльдари",   scale: 9.2,  yOff: -0.5 },
  { file: "webway-pocket.glb",             label: "Астральное Светило / Карман",       group: "Аэльдари",   scale: 8.8,  yOff: -0.4 },
  { file: "webway-terminal.glb",           label: "Кристалл Навигации / Терминал",     group: "Аэльдари",   scale: 8.6,  yOff: -0.4 },
  { file: "webway-special.glb",            label: "Особое Святилище / Библиотека",     group: "Аэльдари",   scale: 10.8, yOff: -0.6 },
  { file: "webway-horizon-citadel.glb",    label: "Шпиль Ясновидящих (Цитадель)",      group: "Аэльдари",   scale: 9.8,  yOff: -0.5 },
  { file: "webway-horizon-vault.glb",      label: "Зал Камней Душ (Свод)",             group: "Аэльдари",   scale: 9.2,  yOff: -0.5 },
  { file: "webway-horizon-viaduct.glb",    label: "Хрустальный Виадук",                group: "Аэльдари",   scale: 9.0,  yOff: -0.5 },
  { file: "webway-astrolabe-ring.glb",     label: "Кольцо Астролябии",                 group: "Аэльдари",   scale: 9.0,  yOff: -0.2 },
  { file: "webway-seal-ward.glb",          label: "Руническая Печать",                 group: "Аэльдари",   scale: 8.2,  yOff: -0.3 },
  { file: "commorragh-black-heart.glb",    label: "Цитадель Чёрного Сердца",           group: "Друкхари",   scale: 12.6, yOff: -1.6 },
  { file: "webway-drukhari-spire.glb",     label: "Шпиль Друкхари",                    group: "Друкхари",   scale: 8.8,  yOff: -1.0 },
  { file: "commorragh-crucibael.glb",      label: "Арена Крусибаэль",                  group: "Друкхари",   scale: 8.8,  yOff: -0.4 },
  { file: "commorragh-starport.glb",       label: "Обсидиановый Космопорт",            group: "Друкхари",   scale: 9.2,  yOff: -1.4 },
  { file: "commorragh-shrine.glb",         label: "Святилище Инкубов",                 group: "Друкхари",   scale: 7.8,  yOff: -0.4 },
  { file: "commorragh-coven-spire.glb",    label: "Стеклянная Башня Ковена",           group: "Друкхари",   scale: 9.0,  yOff: -0.5 },
  { file: "commorragh-bone-pits.glb",      label: "Костяные Ямы Гомункулов",           group: "Друкхари",   scale: 8.6,  yOff: -0.9 },
  { file: "commorragh-sec-maegra.glb",     label: "Нулевой Город (Сек-Мегра)",         group: "Друкхари",   scale: 9.4,  yOff: -1.1 },
  { file: "commorragh-slave-promenade.glb",label: "Променад Невольников",              group: "Друкхари",   scale: 8.6,  yOff: -0.8 },
  { file: "commorragh-sprawls.glb",        label: "Трущобы / Руины Шпилей",            group: "Друкхари",   scale: 8.2,  yOff: -0.9 },
  { file: "commorragh-sky-track.glb",      label: "Воздушный Трек",                    group: "Друкхари",   scale: 8.8,  yOff: -0.4 },
  { file: "commorragh-khaines-gate.glb",   label: "Врата Кхейна",                      group: "Друкхари",   scale: 10.6, yOff: -0.3 },
  { file: "webway-ilmaea-cage.glb",        label: "Клетка Пленённого Солнца",          group: "Аномалии",   scale: 9.2,  yOff: -0.4 },
  { file: "webway-chasm-island.glb",       label: "Парящий Остров Суб-реальности",     group: "Аномалии",   scale: 8.2,  yOff: -1.0 },
  { file: "webway-warp-rift.glb",          label: "Разрыв Имматериума",                group: "Аномалии",   scale: 8.8,  yOff: -0.4 },
  { file: "webway-daemon-bastion.glb",     label: "Демонический Бастион",              group: "Аномалии",   scale: 8.4,  yOff: -0.8 },
  { file: "webway-dead-end.glb",           label: "Обрыв / Разрушенная Арка",          group: "Аномалии",   scale: 8.4,  yOff: -0.5 },
  { file: "webway-dolmen.glb",             label: "Дольменные Врата Некронов",         group: "Некроны",    scale: 10.2, yOff: -0.6 },
  { file: "webway-necron-pylon.glb",       label: "Ноктилитовый Пилон Некронов",       group: "Некроны",    scale: 9.6,  yOff: -0.6 }
]);

export const DIORAMA_QUICK_PRESETS = Object.freeze([
  { key: "gate",     label: "Врата",      icon: "fa-torii-gate",      color: "#38e8ff", archetype: "webway_gate",         glbFile: "webway-gate.glb",            stratum: "mid",        factionId: "aeldari_craft" },
  { key: "sanctum",  label: "Святилище",  icon: "fa-chess-rook",      color: "#f6c453", archetype: "black_heart_citadel", glbFile: "webway-horizon-citadel.glb", stratum: "high",       factionId: "aeldari_ancient" },
  { key: "spire",    label: "Шпиль",      icon: "fa-dungeon",         color: "#c084fc", archetype: "kabal_spire",         glbFile: "webway-drukhari-spire.glb",  stratum: "high",       factionId: "black_heart" },
  { key: "island",   label: "Причал",     icon: "fa-mountain",        color: "#25f4c8", archetype: "subrealm_island",     glbFile: "webway-hub.glb",             stratum: "mid",        factionId: "aeldari_craft" },
  { key: "port",     label: "Космопорт",  icon: "fa-shuttle-space",   color: "#38bdf8", archetype: "obsidian_starport",   glbFile: "commorragh-starport.glb",    stratum: "mid",        factionId: "null_city" },
  { key: "sun",      label: "Светило",    icon: "fa-sun",             color: "#ff9b42", archetype: "ilmaea_sun",          glbFile: "webway-pocket.glb",          stratum: "ilmaea",     factionId: "warp_anomaly" },
  { key: "rift",     label: "Разлом",     icon: "fa-burst",           color: "#fb7185", archetype: "khaines_gate",        glbFile: "commorragh-khaines-gate.glb",stratum: "abyss",      factionId: "warp_anomaly" },
  { key: "pylon",    label: "Пилон",      icon: "fa-monument",        color: "#22c55e", archetype: "foundations_monument",glbFile: "webway-necron-pylon.glb",    stratum: "high",       factionId: "necron_dynasty" }
]);

/** Каноничный Комморраг — 34 узла на 6 ярусах и 36 связей. */
export const COMMORRAGH_DATA = Object.freeze({
  id: "commorragh",
  title: "Тёмный город Паутины",
  subtitle: "Вечный город шпилей, арен и пленённых солнц",
  hasRiver: true,
  hasTraffic: true,
  skyMood: "commorragh",
  nodes: Object.freeze([
    { id: "ilmaea-prime", archetype: "ilmaea_sun", name: "Ильмеа Прим (Чёрное Солнце)", subtitle: "Пленённая звезда · Высший Свод", factionId: "warp_anomaly", stratum: "ilmaea", x: -54, y: 34, z: -38, rotationY: 0.4, scale: 1.97, inverted: false, threatLevel: 5, ruler: "Солнечные Коллекторы Векта", lore: "Колоссальная умирающая звезда, похищенная из реального космоса и скованная многомерной сетью сдерживания. Заливает Верхний Коммораг багрово-янтарными сумерками." },
    { id: "ilmaea-crimson", archetype: "ilmaea_sun", name: "Багровое Ильмеа Крусибаэля", subtitle: "Пленённая звезда · Восточный Свод", factionId: "warp_anomaly", stratum: "ilmaea", x: 52, y: 26, z: -42, rotationY: 1.8, scale: 1.09, inverted: false, threatLevel: 5, ruler: "Культ Раздора / Чёрное Сердце", lore: "Второе скованное солнце Комморага, чьи яростные алые вспышки подсвечивают трибуны Крусибаэля и хрустальные галереи «Ямы»." },
    { id: "ilmaea-violet", archetype: "ilmaea_sun", name: "Угасающее Ильмеа Внешних Игл", subtitle: "Пленённая звезда · Западный Свод", factionId: "warp_anomaly", stratum: "ilmaea", x: 70, y: 18, z: -22, rotationY: 2.7, scale: 0.68, inverted: false, threatLevel: 4, ruler: "Неустойчивая сеть сдерживания", lore: "Больное, почти выгоревшее светило над Портом Кармин и промышленными суб-реальностями." },
    { id: "scourge-aerie-north", archetype: "scourge_aerie", name: "Высокие Иглы Бичевателей", subtitle: "Гнёзда Соляритов · Небеса Ильмеа", factionId: "scourges", stratum: "ilmaea", x: -22, y: 20, z: -30, rotationY: 0.6, scale: 0.84, inverted: false, threatLevel: 3, ruler: "Соляриты Верхних Вершин", lore: "Заброшенные коммуникационные пики под самыми лучами Ильмеа, где гнездятся крылатые наёмники-вестники." },
    { id: "scourge-aerie-east", archetype: "scourge_aerie", name: "Шпиль Солнечных Крыльев", subtitle: "Насест Бичевателей · Небеса Ильмеа", factionId: "scourges", stratum: "ilmaea", x: 31, y: 20, z: -28, rotationY: 2.1, scale: 0.72, inverted: false, threatLevel: 3, ruler: "Свободные стаи гонцов", lore: "Высотная дозорная мачта между Коршпуром и Крусибаэлем, откуда Бичеватели разносят тайные послания архонтов." },
    { id: "corespur-black-heart", archetype: "black_heart_citadel", name: "Коршпур — Цитадель Чёрного Сердца", subtitle: "Сердце Верхнего Комморага", factionId: "black_heart", stratum: "high", x: 0, y: 8, z: -20, rotationY: 0, scale: 1.77, inverted: false, threatLevel: 5, ruler: "Верховный Владыка Асдрубаэль Вект", lore: "Неприступное политическое и географическое ядро Тёмного Города. Высочайшие обсидиановые иглы Чёрного Сердца сжимают главные узлы Паутины." },
    { id: "foundations-vengeance", origin: 13, archetype: "foundations_monument", name: "Основания Возмездия", subtitle: "Тринадцать колоссов Векта", factionId: "black_heart", stratum: "high", x: -14, y: 6, z: -6, rotationY: 0.5, scale: 0.88, inverted: false, threatLevel: 4, ruler: "Асдрубаэль Вект", lore: "Тринадцать гигантских чёрных статуй Асдрубаэля Векта, возведённых над сожжёнными руинами древних благородных домов." },
    { id: "vertinex-span", archetype: "vertinex_hangar", name: "Вертинекс Спэн", subtitle: "Небесный ангар элиты", factionId: "black_heart", stratum: "high", x: 13, y: 6, z: -6, rotationY: -0.35, scale: 0.76, inverted: false, threatLevel: 4, ruler: "Флоты Верхних Шпилей", lore: "Колоссальный парящий небесный пролёт, уставленный пустотными крейсерами, «Рейдерами» и парящими орудийными платформами." },
    { id: "crucibael-arena", archetype: "grand_crucibael", name: "Крусибаэль", subtitle: "Великая Гладиаторская Арена", factionId: "cult_of_strife", stratum: "high", x: 34, y: 4, z: -12, rotationY: 0.2, scale: 1.42, inverted: false, threatLevel: 5, ruler: "Суккуб Лелит Гесперакс", lore: "Главный колизей Комморага, вмещающий миллионы зрителей. Кровавые зрелища здесь насыщают души друкари." },
    { id: "the-pit-arena", archetype: "spire_pit_arena", name: "Арена «Яма»", subtitle: "Хрустальные галереи · Красная Скорбь", factionId: "red_grief", stratum: "high", x: 55, y: 6, z: -21, rotationY: 1.2, scale: 0.79, inverted: false, threatLevel: 4, ruler: "Суккуб Лиландра", lore: "Смертоносная арена, высеченная в острие шпиля, с хрустальными кольцами над бездонным провалом в Иннеалид." },
    { id: "poisoned-crown", archetype: "kabal_spire", name: "Отравленная Корона", subtitle: "Цитадель Освежёванного Черепа", factionId: "flayed_skull", stratum: "high", x: -38, y: 8, z: -17, rotationY: 0.9, scale: 1.04, inverted: false, threatLevel: 4, ruler: "Архонт Враэск Малидрах", lore: "Зазубренный комплекс токсичных дымоходов и стыковочных платформ для стремительных воздушных орд." },
    { id: "pinnacle-disdain", archetype: "archon_bastion", name: "Пик Презрения", subtitle: "Твердыня Умирающего Солнца", factionId: "dying_sun", stratum: "high", x: 16, y: 12, z: -23, rotationY: 2.3, scale: 0.94, inverted: false, threatLevel: 5, ruler: "Архонт Ворл-Ксоэль", lore: "Неприступная крепость-гора, набитая запретным до-паденческим археотехом и оружием, способным гасить звёзды." },
    { id: "obsidian-rose-forges", archetype: "kabal_spire", name: "Кузницы Обсидиановой Розы", subtitle: "Оружейные шпили", factionId: "obsidian_rose", stratum: "high", x: -60, y: 6, z: -14, rotationY: -0.8, scale: 1.14, inverted: false, threatLevel: 4, ruler: "Архонт Эстра Хромис", lore: "Безупречные оружейные цитадели, удерживающие монополию на производство элитных тёмных копий и бластеров." },
    { id: "poisoned-tongue-inverted", archetype: "inverted_spire", name: "Шпиль Отравленного Языка", subtitle: "Перевёрнутая цитадель интриг", factionId: "poisoned_tongue", stratum: "high", x: -27, y: 12, z: -2, rotationY: 1.5, scale: 0.78, inverted: true, threatLevel: 5, ruler: "Леди Аурелия Малис", lore: "Зловещий перевёрнутый шпиль, свисающий остриём вниз над бездной благодаря искусственной гравитации." },
    { id: "reaving-tempest-spire", archetype: "archon_bastion", name: "Шпиль Пожинающей Бури", subtitle: "Аристократическая крепость", factionId: "reaving_tempest", stratum: "high", x: 62, y: 2, z: -3, rotationY: -1.1, scale: 0.89, inverted: false, threatLevel: 4, ruler: "Архонт Иремерисс / Маражай", lore: "Отполированные тёмные залы, бритвенные арки и коварные ловушки над головокружительной пропастью." },
    { id: "port-lost-souls", origin: 8, archetype: "obsidian_starport", name: "Порт Заблудших Душ", subtitle: "Главный космопорт Комморага", factionId: "black_heart", stratum: "mid", x: -20, y: -2, z: 7, rotationY: 0, scale: 1.26, inverted: false, threatLevel: 5, ruler: "Кабал Чёрного Сердца", lore: "Крупнейший звёздный порт Тёмного Города. Через его доки-шпили уходят рейдовые армады в реальное пространство." },
    { id: "great-webway-gate", archetype: "webway_gate", name: "Великие Врата Реальных Налётов", subtitle: "Магистральный портал Паутины", factionId: "black_heart", stratum: "mid", x: -2, y: -4, z: 16, rotationY: 0, scale: 1.08, inverted: false, threatLevel: 5, ruler: "Стража Врат Векта", lore: "Колоссальная изумрудная арка Паутины — главные морские ворота Комморага." },
    { id: "port-carmine", origin: 7, archetype: "obsidian_starport", name: "Порт Кармин", subtitle: "Оспариваемый звёздный порт", factionId: "flayed_skull", stratum: "mid", x: -48, y: -2, z: 9, rotationY: 0.7, scale: 1.07, inverted: false, threatLevel: 4, ruler: "Война Кабалов", lore: "Второй по жестокости порт Комморага, беспрерывно раздираемый уличными войнами соперничающих кабалов." },
    { id: "iconoclast-mound", archetype: "iconoclast_mound", name: "Курган Иконоборца", subtitle: "Яма разбитых богов", factionId: "null_city", stratum: "mid", x: -70, y: -4, z: 0, rotationY: 0.3, scale: 0.98, inverted: false, threatLevel: 3, ruler: "Ничейная зона", lore: "Глубокая чаша близ Порта Кармин, заваленная тысячами похищенных статуй и поруганных святынь со всей Галактики." },
    { id: "iron-thorn-pandaimon", origin: 6, realm: "Пандаймон", archetype: "subrealm_island", name: "Верфи Железного Шипа (Пандаймон)", subtitle: "Промышленная суб-реальность", factionId: "iron_thorn", stratum: "mid", x: 48, y: -3, z: 9, rotationY: 1.1, scale: 1.17, inverted: false, threatLevel: 4, ruler: "Повелители Железного Шипа", lore: "Гигантская скально-обсидиановая платформа и индустриальная кузня, выпускающая лучшие «Рейдеры» и «Веномы»." },
    { id: "incubus-shrine-coiled", archetype: "incubus_shrine", name: "Святилище Свитого Клинка", subtitle: "Обсидиановый храм Инкубов", factionId: "incubi", stratum: "mid", x: 8, y: -2, z: 3, rotationY: -0.6, scale: 0.78, inverted: false, threatLevel: 5, ruler: "Дражар / Клавексы", lore: "Суровое обсидиановое святилище мастеров клайвов, где чтят кровавую дисциплину Кхейна." },
    { id: "khaides-sky-track", origin: 10, archetype: "skyboard_coliseum", name: "Виадук Реки Кхайдес", subtitle: "Воздушный трек над кислотной рекой", factionId: "red_grief", stratum: "mid", x: 25, y: -1, z: 4, rotationY: 0.4, scale: 1.01, inverted: false, threatLevel: 3, ruler: "Банды реверов и геллионов", lore: "Смертельная гоночная трасса, зависшая над ядовито-зелёными водами реки Кхайдес." },
    { id: "sec-maegra", origin: 12, archetype: "null_city_enclave", name: "Сек-Мегра (Нулевой Город)", subtitle: "Континент наёмников · Иннеалид", factionId: "null_city", stratum: "low", x: -32, y: -10, z: 20, rotationY: 0.4, scale: 1.12, inverted: false, threatLevel: 4, ruler: "Вольные военачальники", lore: "Огромный трущобный мегаполис, вечно охваченный гражданскими войнами ксенонаёмников." },
    { id: "the-sprawls", origin: 4, archetype: "sprawls_ruin", name: "Трущобы Иссохших", subtitle: "Руины древних портов", factionId: "null_city", stratum: "low", x: -50, y: -12, z: 16, rotationY: 1.7, scale: 1, inverted: false, threatLevel: 4, ruler: "Стаи Иссохших", lore: "Обрушенные торговые районы под Портом Кармин, населённые одичавшими Иссохшими." },
    { id: "mangled-sector", archetype: "sprawls_ruin", name: "Изувеченный Сектор", subtitle: "Свалка сломанных шпилей", factionId: "reaving_tempest", stratum: "low", x: 39, y: -9, z: 18, rotationY: -0.9, scale: 0.89, inverted: false, threatLevel: 4, ruler: "Банды изгоев", lore: "Хаос скрученного чёрного сплава, плазменных костров и ядовитых стоков под Шпилем Пожинающей Бури." },
    { id: "slave-promenade-mid", archetype: "slave_promenade", name: "Променад Тысячи Клеток", subtitle: "Великий невольничий рынок", factionId: "black_heart", stratum: "low", x: 11, y: -10, z: 17, rotationY: 0.1, scale: 1.1, inverted: false, threatLevel: 3, ruler: "Синдикаты работорговцев", lore: "Многоярусные торговые мосты под Портом Заблудших Душ, увешанные тысячами подвесных клеток." },
    { id: "prophets-bone-pits", archetype: "bone_pits", name: "Костяные Ямы Пророков Плоти", subtitle: "Цитадель Уриена Ракарта", factionId: "prophets_of_flesh", stratum: "underbelly", x: -17, y: -18, z: 18, rotationY: 0.5, scale: 0.9, inverted: false, threatLevel: 5, ruler: "Мастер-Гомункул Уриен Ракарт", lore: "Сердце могущественнейшего Ковена Гомункулов. В светящихся мутагенных котлованах рождаются гротески." },
    { id: "coven-glass-towers", archetype: "coven_glass_spire", name: "Стеклянные Башни Амниочанов", subtitle: "Инкубаторы полукровок", factionId: "prophets_of_flesh", stratum: "underbelly", x: -21, y: -25, z: 30, rotationY: 1.3, scale: 0.97, inverted: false, threatLevel: 5, ruler: "Ковен Пророков Плоти", lore: "Исполинские башни из чёрного стекла и светящихся бирюзовых колб, где выращивают полукровок." },
    { id: "anatomical-opera", archetype: "anatomical_opera", name: "Анатомическая Опера", subtitle: "Собор Архимахинатора", factionId: "thirteen_scars", stratum: "underbelly", x: 26, y: -18, z: 26, rotationY: -0.7, scale: 1.01, inverted: false, threatLevel: 5, ruler: "Тервантиас Архимахинатор", lore: "Зловещий собор хирургического искусства, где полированный обсидиан переплетён с костью и колбами образцов." },
    { id: "tower-of-flesh", archetype: "flesh_tower", name: "Башня Плоти", subtitle: "Живой бастион", factionId: "thirteen_scars", stratum: "underbelly", x: 52, y: -20, z: 22, rotationY: 2.0, scale: 0.86, inverted: false, threatLevel: 5, ruler: "Ковен Тринадцати Шрамов", lore: "Чудовищная живая крепость, сшитая из модифицированной плоти пленников." },
    { id: "khaines-gate-core", origin: 0, archetype: "khaines_gate", name: "Врата Кхейна", subtitle: "Треснувшая печать Варпа", factionId: "warp_anomaly", stratum: "abyss", x: 0, y: -28, z: 36, rotationY: 0, scale: 1.13, inverted: false, threatLevel: 5, ruler: "Цепи Векта (угроза прорыва)", lore: "Древнейшая запечатанная брешь в Варп, скованная цепями из звёздной стали." },
    { id: "chasm-of-woe", origin: -1, realm: "Пропасть Скорби", archetype: "dysjunction_chasm", name: "Пропасть Скорби", subtitle: "Отсечённые сектора · Бездна", factionId: "warp_anomaly", stratum: "abyss", x: 17, y: -32, z: 36, rotationY: 0.8, scale: 0.92, inverted: false, threatLevel: 5, ruler: "Демонический карантин", lore: "Чудовищный провал в пустоте, возникший, когда Вект физически отрубил заражённые демонами суб-реальности." },
    { id: "aelindrach-shadow", origin: 17, realm: "Элиндрах", archetype: "aelindrach_rift", name: "Элиндрах", subtitle: "Царство живых теней", factionId: "mandrakes", stratum: "abyss", x: -16, y: -32, z: 41, rotationY: -0.5, scale: 0.79, inverted: false, threatLevel: 5, ruler: "Кхерадруак Обезглавливатель", lore: "Бессветная суб-реальность, существующая в нескольких измерениях одновременно, где сама тьма обретает плоть." },
    { id: "shaa-dom-ruins", origin: -1, realm: "Шаа-Дом", archetype: "dysjunction_chasm", name: "Карантин: Руины Шаа-дома", subtitle: "Уничтоженная суб-реальность", factionId: "warp_anomaly", stratum: "abyss", x: -41, y: -27, z: 37, rotationY: 2.2, scale: 0.88, inverted: false, threatLevel: 5, ruler: "Запечатано навсегда (Вект)", lore: "Некогда блистательный город-соперник, погубленный Вектом с помощью имперского линкора с детонирующим варп-двигателем." }
  ]),
  links: Object.freeze([
    { id: "lnk-1",  fromId: "corespur-black-heart",  toId: "foundations-vengeance",    type: "skybridge",   label: "Мост Возмездия" },
    { id: "lnk-2",  fromId: "corespur-black-heart",  toId: "crucibael-arena",          type: "skybridge",   label: "Кровавый Пролёт" },
    { id: "lnk-3",  fromId: "corespur-black-heart",  toId: "vertinex-span",            type: "skybridge",   label: "Небесный Виадук" },
    { id: "lnk-4",  fromId: "corespur-black-heart",  toId: "poisoned-crown",           type: "skybridge",   label: "Шов Отравленной Короны" },
    { id: "lnk-5",  fromId: "corespur-black-heart",  toId: "pinnacle-disdain",         type: "skybridge",   label: "Гребень Презрения" },
    { id: "lnk-6",  fromId: "crucibael-arena",       toId: "the-pit-arena",            type: "raid_route",  label: "Трасса Арен" },
    { id: "lnk-7",  fromId: "vertinex-span",         toId: "reaving-tempest-spire",    type: "skybridge",   label: "Мост Бури" },
    { id: "lnk-8",  fromId: "foundations-vengeance", toId: "obsidian-rose-forges",     type: "skybridge",   label: "Оружейный Виадук" },
    { id: "lnk-9",  fromId: "poisoned-crown",        toId: "poisoned-tongue-inverted", type: "chainbridge", label: "Цепи Интриг" },
    { id: "lnk-10", fromId: "pinnacle-disdain",      toId: "poisoned-tongue-inverted", type: "webway",      label: "Зеркальная Тропа" },
    { id: "lnk-11", fromId: "corespur-black-heart",  toId: "scourge-aerie-north",      type: "raid_route",  label: "Коридор Соляритов" },
    { id: "lnk-12", fromId: "crucibael-arena",       toId: "scourge-aerie-east",       type: "raid_route",  label: "Крылатый Маршрут" },
    { id: "lnk-13", fromId: "great-webway-gate",     toId: "port-lost-souls",          type: "webway",      label: "Артерия Налётов" },
    { id: "lnk-14", fromId: "port-lost-souls",       toId: "vertinex-span",            type: "raid_route",  label: "Подъём Флотов" },
    { id: "lnk-15", fromId: "port-lost-souls",       toId: "corespur-black-heart",     type: "webway",      label: "Десятина Векта" },
    { id: "lnk-16", fromId: "port-lost-souls",       toId: "port-carmine",             type: "raid_route",  label: "Корсарская Магистраль" },
    { id: "lnk-17", fromId: "port-carmine",          toId: "iconoclast-mound",         type: "chainbridge", label: "Спуск к Кургану" },
    { id: "lnk-18", fromId: "port-carmine",          toId: "iron-thorn-pandaimon",     type: "webway",      label: "Портал Верфей" },
    { id: "lnk-19", fromId: "iron-thorn-pandaimon",  toId: "obsidian-rose-forges",     type: "raid_route",  label: "Поставки Оружия" },
    { id: "lnk-20", fromId: "corespur-black-heart",  toId: "incubus-shrine-coiled",    type: "skybridge",   label: "Путь Клайва" },
    { id: "lnk-21", fromId: "crucibael-arena",       toId: "khaides-sky-track",        type: "raid_route",  label: "Гонка над Кхайдес" },
    { id: "lnk-22", fromId: "port-lost-souls",       toId: "slave-promenade-mid",      type: "chainbridge", label: "Цепи Невольников" },
    { id: "lnk-23", fromId: "slave-promenade-mid",   toId: "sec-maegra",               type: "chainbridge", label: "Тропа Наёмников" },
    { id: "lnk-24", fromId: "sec-maegra",            toId: "the-sprawls",              type: "chainbridge", label: "Рубеж Иссохших" },
    { id: "lnk-25", fromId: "port-carmine",          toId: "the-sprawls",              type: "chainbridge", label: "Провал Кармина" },
    { id: "lnk-26", fromId: "reaving-tempest-spire", toId: "mangled-sector",           type: "chainbridge", label: "Сброс в Сектор" },
    { id: "lnk-27", fromId: "slave-promenade-mid",   toId: "mangled-sector",           type: "chainbridge", label: "Мост Падальщиков" },
    { id: "lnk-28", fromId: "slave-promenade-mid",   toId: "prophets-bone-pits",       type: "chainbridge", label: "Лифты Плоти" },
    { id: "lnk-29", fromId: "prophets-bone-pits",    toId: "coven-glass-towers",       type: "skybridge",   label: "Галерея Чанов" },
    { id: "lnk-30", fromId: "mangled-sector",        toId: "anatomical-opera",         type: "chainbridge", label: "Спуск к Опере" },
    { id: "lnk-31", fromId: "prophets-bone-pits",    toId: "anatomical-opera",         type: "webway",      label: "Подбрюшный Туннель" },
    { id: "lnk-32", fromId: "incubus-shrine-coiled", toId: "tower-of-flesh",           type: "chainbridge", label: "Кровавая Шахта" },
    { id: "lnk-33", fromId: "prophets-bone-pits",    toId: "khaines-gate-core",        type: "webway",      label: "Запечатанный Спуск" },
    { id: "lnk-34", fromId: "khaines-gate-core",     toId: "chasm-of-woe",             type: "webway",      label: "Разлом Дисъюнкции" },
    { id: "lnk-35", fromId: "coven-glass-towers",    toId: "aelindrach-shadow",        type: "webway",      label: "Теневая Граница" },
    { id: "lnk-36", fromId: "aelindrach-shadow",     toId: "shaa-dom-ruins",           type: "webway",      label: "Запретная Печать Шаа-дома" }
  ])
});

export function isCommorraghNode(node) {
  if (!node) return false;
  if (node.id === "commorragh") return true;
  return /комморр|коморр|commorragh/i.test(String(node.name || ""));
}

function seedFromStr(str) {
  let h = 2166136261;
  for (const ch of String(str || "ww")) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

/**
 * Построить 3D-диораму Уровня 2 для любого узла Паутины:
 *  - Комморраг → полный 34-узловой 6-ярусный Тёмный Город.
 *  - Прорыв Варпа / Демоны → Разлом Имматериума с Вратами Кхейна, Элиндрахом и Пропастями.
 *  - Друкхари (суб-город/хаб) → Мини-суб-реальность Шпилей, Арен, Ковенов и Пленённого Солнца Ильмеа.
 *  - Некроны / Дольмен → Чёрнокаменный комплекс и Бастионы Безмолвия.
 *  - Аэльдари / Библиотека / Нексус / Врата → Святилище из Призрачной Кости, Цитадель и Зеркальные Обсерватории.
 */
export function buildDioramaForWebwayNode(node) {
  if (!node || isCommorraghNode(node)) return COMMORRAGH_DATA;

  const s = seedFromStr(node.id || node.name);
  const rotOff = ((s % 628) / 100);
  const isBreach = node.kind === "warpRift" || node.owner === "daemons" || node.stability === "breached";
  const isDrukhari = node.owner === "drukhari";
  const isNecron = node.kind === "dolmenGate" || node.owner === "necrons";
  const isHarlequin = node.owner === "harlequins";

  const mainLore = node.notes || "Древний узел в переплетении многомерных коридоров Паутины.";
  const spHalls = Array.isArray(node.special?.halls) ? node.special.halls : [];

  if (isBreach && !isDrukhari) {
    return {
      id: node.id,
      title: node.name || "Разрыв Варпа",
      subtitle: "Эпицентр прорыва Имматериума",
      hasRiver: false,
      hasTraffic: false,
      skyMood: "breach",
      nodes: [
        { id: "core", archetype: "khaines_gate", name: node.name, subtitle: "Эпицентр прорыва", factionId: "warp_anomaly", stratum: "mid", x: 0, y: 0, z: 0, rotationY: rotOff * 0.2, scale: 1.45, inverted: false, threatLevel: 5, ruler: "Силы Варпа", lore: mainLore },
        { id: "rift-1", archetype: "aelindrach_rift", name: "Теневая Сингулярность", subtitle: "Поглощение света", factionId: "mandrakes", stratum: "high", x: -20, y: 13, z: -14, rotationY: 0.6, scale: 1.2, inverted: false, threatLevel: 5, ruler: "Неизвестно", lore: "Провал в бессветное подпространство, возникший из-за деформации психокости." },
        { id: "chasm-1", archetype: "dysjunction_chasm", name: "Расколотый Свод", subtitle: "Отсечённый сектор", factionId: "warp_anomaly", stratum: "low", x: 22, y: -13, z: 14, rotationY: 1.4, scale: 1.25, inverted: false, threatLevel: 5, ruler: "Карантин", lore: "Обломки древних шпилей, застывшие над варп-воронкой." },
        { id: "flesh-1", archetype: "flesh_tower", name: "Бастион Искажения", subtitle: "Мутировавшая опора", factionId: "thirteen_scars", stratum: "underbelly", x: -16, y: -25, z: 18, rotationY: 2.1, scale: 1.15, inverted: false, threatLevel: 5, ruler: "Нерождённые", lore: "Психокость, скрученная шёпотом Имматериума в пульсирующую цитадель." },
        { id: "sun-1", archetype: "ilmaea_sun", name: "Искажённый Маяк", subtitle: "Нестабильное светило", factionId: "warp_anomaly", stratum: "ilmaea", x: 11, y: 28, z: -18, rotationY: 0, scale: 1.05, inverted: false, threatLevel: 4, ruler: "Аномалия", lore: "Пульсирующий источник света, искажённый близостью прорыва." }
      ],
      links: [
        { id: "tl-1", fromId: "core", toId: "rift-1", type: "webway", label: "Искажённый переход" },
        { id: "tl-2", fromId: "core", toId: "chasm-1", type: "chainbridge", label: "Цепи сдерживания" },
        { id: "tl-3", fromId: "core", toId: "flesh-1", type: "chainbridge", label: "Разлом в подбрюшье" },
        { id: "tl-4", fromId: "rift-1", toId: "sun-1", type: "raid_route", label: "Спираль аномалии" }
      ]
    };
  }

  if (isDrukhari) {
    return {
      id: node.id,
      title: node.name || "Владение Друкхари",
      subtitle: "Суб-реальность Тёмных Эльдар",
      hasRiver: true,
      hasTraffic: true,
      skyMood: "commorragh",
      nodes: [
        { id: "spire-main", archetype: "black_heart_citadel", name: node.name, subtitle: "Цитадель Архонта", factionId: "black_heart", stratum: "high", x: 0, y: 13, z: 0, rotationY: rotOff * 0.3, scale: 1.35, inverted: false, threatLevel: 5, ruler: "Правящий Кабал", lore: mainLore },
        { id: "ilmaea-sub", archetype: "ilmaea_sun", name: "Пленённое Солнце Ильмеа", subtitle: "Окованное светило", factionId: "warp_anomaly", stratum: "ilmaea", x: -16, y: 31, z: -14, rotationY: 0.7, scale: 1.25, inverted: false, threatLevel: 5, ruler: "Коллекторы суб-реальности", lore: "Украденная звезда, озаряющая обсидиановые иглы суб-реальности." },
        { id: "arena-sub", archetype: "grand_crucibael", name: spHalls[0] || "Арена Крови и Вихря", subtitle: "Гладиаторский колизей", factionId: "cult_of_strife", stratum: "high", x: 22, y: 13, z: -8, rotationY: 0.4, scale: 1.15, inverted: false, threatLevel: 4, ruler: "Культ Ведьм", lore: "Круглая арена, где гладиаторы сражаются над пропастью." },
        { id: "port-sub", archetype: "obsidian_starport", name: spHalls[1] || "Пирс Рейдеров", subtitle: "Звёздный порт", factionId: "flayed_skull", stratum: "mid", x: -2, y: 0, z: 24, rotationY: 0, scale: 1.2, inverted: false, threatLevel: 4, ruler: "Флотилии налёта", lore: "Доки штурмовых «Рейдеров» и корсарских крейсеров." },
        { id: "gate-sub", archetype: "webway_gate", name: "Врата Реальных Налётов", subtitle: "Портал суб-реальности", factionId: "black_heart", stratum: "mid", x: 0, y: 0, z: 40, rotationY: 0, scale: 1.25, inverted: false, threatLevel: 5, ruler: "Стража Врат", lore: "Главные ворота в магистрали Паутины." },
        { id: "inv-sub", archetype: "inverted_spire", name: "Перевёрнутая Игла Интриг", subtitle: "Резиденция шпионов", factionId: "poisoned_tongue", stratum: "high", x: -20, y: 18, z: 10, rotationY: 1.2, scale: 1.15, inverted: true, threatLevel: 4, ruler: "Тайный синдикат", lore: "Висящий остриём вниз шпиль искусственной гравитации." },
        { id: "coven-sub", archetype: "coven_glass_spire", name: spHalls[2] || "Шпиль Амниочанов", subtitle: "Лаборатории Гомункулов", factionId: "prophets_of_flesh", stratum: "underbelly", x: -12, y: -25, z: -10, rotationY: 1.8, scale: 1.15, inverted: false, threatLevel: 5, ruler: "Ковен Плоти", lore: "Стеклянные башни с мутагенными чанами в подбрюшье суб-реальности." },
        { id: "shadow-sub", archetype: "aelindrach_rift", name: "Теневая Щель", subtitle: "Граница бездны", factionId: "mandrakes", stratum: "abyss", x: 18, y: -35, z: -20, rotationY: -0.4, scale: 1.2, inverted: false, threatLevel: 5, ruler: "Мандрагоры", lore: "Провал, из которого сочатся живые тени." }
      ],
      links: [
        { id: "dl-1", fromId: "gate-sub",   toId: "port-sub",   type: "webway",      label: "Артерия Налётов" },
        { id: "dl-2", fromId: "port-sub",   toId: "spire-main", type: "raid_route",  label: "Подъём Флота" },
        { id: "dl-3", fromId: "spire-main", toId: "arena-sub",  type: "skybridge",   label: "Кровавый Виадук" },
        { id: "dl-4", fromId: "spire-main", toId: "inv-sub",    type: "chainbridge", label: "Цепи Интриг" },
        { id: "dl-5", fromId: "spire-main", toId: "coven-sub",  type: "chainbridge", label: "Спуск в Ковен" },
        { id: "dl-6", fromId: "coven-sub",  toId: "shadow-sub", type: "webway",      label: "Теневая Тропа" }
      ]
    };
  }

  if (isNecron) {
    return {
      id: node.id,
      title: node.name || "Дольменный Узел Некронов",
      subtitle: "Насильственный пробой Чёрного Камня",
      hasRiver: false,
      hasTraffic: false,
      skyMood: "necron",
      nodes: [
        { id: "dolmen-gate", archetype: "webway_gate", glbFile: "webway-dolmen.glb", glbScale: 10.5, glbYOff: -0.6, name: node.name, subtitle: "Дольменные врата", factionId: "necron_dynasty", stratum: "mid", x: 0, y: 0, z: 22, rotationY: 0, scale: 1.35, inverted: false, threatLevel: 5, ruler: "Криптеки Династии", lore: mainLore },
        { id: "pylon-core", archetype: "foundations_monument", glbFile: "webway-necron-pylon.glb", glbScale: 11.2, glbYOff: -0.7, name: "Ноктилитовый Монолит", subtitle: "Поле Безмолвия", factionId: "necron_dynasty", stratum: "high", x: 0, y: 13, z: -6, rotationY: 0.4, scale: 1.3, inverted: false, threatLevel: 5, ruler: "Владыка-Надзиратель", lore: "Массивный пилон Чёрного Камня, гасящий псайкерский резонанс Паутины." },
        { id: "bast-l", archetype: "incubus_shrine", glbFile: "webway-necron-pylon.glb", glbScale: 8.6, glbYOff: -0.5, name: "Обелиск Удержания I", subtitle: "Опорный узел", factionId: "necron_dynasty", stratum: "mid", x: -24, y: 0, z: -2, rotationY: 0.9, scale: 1.15, inverted: false, threatLevel: 4, ruler: "Стражи Гробницы", lore: "Живой металл удерживает распадающиеся психокостные стены." },
        { id: "bast-r", archetype: "incubus_shrine", glbFile: "webway-necron-pylon.glb", glbScale: 8.6, glbYOff: -0.5, name: "Обелиск Удержания II", subtitle: "Опорный узел", factionId: "necron_dynasty", stratum: "mid", x: 24, y: 0, z: -2, rotationY: -0.9, scale: 1.15, inverted: false, threatLevel: 4, ruler: "Стражи Гробницы", lore: "Второй якорь фазовой стабилизации коридора." },
        { id: "abyss-seal", archetype: "dysjunction_chasm", glbFile: "webway-warp-rift.glb", glbScale: 8.4, glbYOff: -0.4, name: "Запечатанный Провал", subtitle: "Отторжение Паутины", factionId: "warp_anomaly", stratum: "abyss", x: 0, y: -33, z: -24, rotationY: 0, scale: 1.2, inverted: false, threatLevel: 5, ruler: "Поле подавления", lore: "Живая Паутина пытается сбросить инородный клин некронов в Варп." }
      ],
      links: [
        { id: "nl-1", fromId: "dolmen-gate", toId: "pylon-core", type: "webway",    label: "Фазовый мост" },
        { id: "nl-2", fromId: "pylon-core",  toId: "bast-l",     type: "skybridge", label: "Гаусс-виадук" },
        { id: "nl-3", fromId: "pylon-core",  toId: "bast-r",     type: "skybridge", label: "Гаусс-виадук" },
        { id: "nl-4", fromId: "pylon-core",  toId: "abyss-seal", type: "chainbridge", label: "Якорная цепь" }
      ]
    };
  }

  // Аэльдари / Арлекины / Нексус / Великая Библиотека / Порт / Карманное измерение — подлинные 3D-модели Призрачной Кости!
  const fId = isHarlequin ? "harlequins_troupe" : (node.kind === "nexus" || node.kind === "special" ? "aeldari_ancient" : "aeldari_craft");
  const coreGlb = isHarlequin
    ? "webway-special.glb"
    : node.kind === "nexus"
      ? "webway-nexus.glb"
      : node.kind === "special"
        ? "webway-special.glb"
        : node.kind === "pocket"
          ? "webway-pocket.glb"
          : node.kind === "terminal"
            ? "webway-terminal.glb"
            : node.kind === "hub"
              ? "webway-hub.glb"
              : "webway-city.glb";
  return {
    id: node.id,
    title: node.name || "Узел Паутины Аэльдари",
    subtitle: node.special?.category || (isHarlequin ? "Чертог Смеющегося Бога" : "Святилище Призрачной Кости"),
    hasRiver: false,
    hasTraffic: true,
    skyMood: "aeldari",
    nodes: [
      { id: "hub", archetype: "webway_gate", glbFile: "webway-gate.glb", glbScale: 9.4, glbYOff: -0.4, name: `Главные Врата: ${node.name}`, subtitle: "Входной портал узла", factionId: fId, stratum: "mid", x: 0, y: 0, z: 24, rotationY: 0, scale: 1.35, inverted: false, threatLevel: 3, ruler: "Хранители Пути", lore: mainLore },
      { id: "spire-c", archetype: "black_heart_citadel", glbFile: coreGlb, glbScale: 12.0, glbYOff: -0.6, name: spHalls[0] || `Святилище «${node.name}»`, subtitle: "Центральный чертог из психокости", factionId: fId, stratum: "high", x: 0, y: 13, z: -4, rotationY: rotOff * 0.25, scale: 1.28, inverted: false, threatLevel: 4, ruler: isHarlequin ? "Труппа Теней" : "Совет Провидцев", lore: node.special?.mechanics || "Древняя конструкция из психокости, стабилизирующая локальные потоки Паутины." },
      { id: "island-1", archetype: "subrealm_island", glbFile: "webway-hub.glb", glbScale: 9.2, glbYOff: -0.5, name: spHalls[1] || "Причал Призрачной Кости", subtitle: "Парящий причал Аэльдари", factionId: "aeldari_craft", stratum: "mid", x: -26, y: 0, z: 4, rotationY: 0.9, scale: 1.2, inverted: false, threatLevel: 2, ruler: "Гарнизон Врат", lore: "Перевалочная платформа из поющей психокости для кораблей и патрулей Паутины." },
      { id: "inv-1", archetype: "archon_bastion", glbFile: "webway-horizon-citadel.glb", glbScale: 9.8, glbYOff: -0.5, name: spHalls[2] || "Шпиль Ясновидящих", subtitle: "Обсерватория Призрачной Кости", factionId: isHarlequin ? "harlequins_troupe" : "aeldari_craft", stratum: "high", x: 24, y: 15, z: -8, rotationY: 1.8, scale: 1.15, inverted: false, threatLevel: 3, ruler: "Наблюдатели Троп", lore: "Изящный шпиль наблюдения за стабильностью соседних артерий Паутины." },
      { id: "shrine-1", archetype: "incubus_shrine", glbFile: "webway-horizon-vault.glb", glbScale: 9.2, glbYOff: -0.5, name: "Зал Камней Душ", subtitle: "Нижний ярус памяти", factionId: fId, stratum: "low", x: -12, y: -13, z: -18, rotationY: -0.5, scale: 1.15, inverted: false, threatLevel: 3, ruler: "Костоправы", lore: "Тихий сводчатый зал, в чьих кристаллах сохраняются карты утраченных коридоров." },
      { id: "waystone-1", archetype: "scourge_aerie", glbFile: "webway-terminal.glb", glbScale: 8.6, glbYOff: -0.4, name: "Кристалл Навигации", subtitle: "Резонатор троп", factionId: "aeldari_craft", stratum: "mid", x: 22, y: -2, z: 16, rotationY: -0.8, scale: 1.1, inverted: false, threatLevel: 2, ruler: "Певцы Кости", lore: "Психический маяк, направляющий корабли сквозь развилки Паутины." },
      { id: "sun-node", archetype: "ilmaea_sun", glbFile: "webway-pocket.glb", glbScale: 8.8, glbYOff: -0.4, name: "Астральное Светило", subtitle: "Энергетический маяк Аэльдари", factionId: "aeldari_ancient", stratum: "ilmaea", x: -12, y: 30, z: -18, rotationY: 0, scale: 1.1, inverted: false, threatLevel: 3, ruler: "Автономный контур", lore: "Искусственное светило, поддерживающее энергетический баланс святилища." }
    ],
    links: [
      { id: "al-1", fromId: "hub",      toId: "spire-c",    type: "webway",    label: "Центральная артерия" },
      { id: "al-2", fromId: "hub",      toId: "island-1",   type: "skybridge", label: "Мост Прибытия" },
      { id: "al-3", fromId: "spire-c",  toId: "inv-1",      type: "webway",    label: "Галерея Провидцев" },
      { id: "al-4", fromId: "spire-c",  toId: "shrine-1",   type: "webway",    label: "Спуск к Камням Душ" },
      { id: "al-5", fromId: "island-1", toId: "shrine-1",   type: "skybridge", label: "Внешний виадук" },
      { id: "al-6", fromId: "hub",      toId: "waystone-1", type: "webway",    label: "Луч Навигации" }
    ]
  };
}

/** Ключ хранения сохранённой 3D-диорамы внутри `W.dioramas`. */
export function dioramaKeyForNode(nodeOrNull) {
  if (!nodeOrNull || isCommorraghNode(nodeOrNull)) return "commorragh";
  return String(nodeOrNull.id || "diorama");
}

/** Генерация короткого уникального ID для объекта или связи диорамы. */
export function makeDioramaId(prefix = "dn") {
  const rnd = Math.floor(Math.random() * 1e9).toString(36);
  const ts = Date.now().toString(36).slice(-4);
  return `${prefix}_${ts}${rnd}`.slice(0, 16);
}

/** Нормализация и глубокое клонирование данных 3D-диорамы Уровня 2. */
import { withCampaign, projectCampaign } from "./commorragh/fields.mjs";

export function normalizeDioramaData(raw, fallbackId = "diorama") {
  if (!raw || typeof raw !== "object") {
    return {
      id: String(fallbackId || "diorama"),
      title: "Измерение Паутины",
      subtitle: "Пользовательская 3D-диорама",
      hasRiver: false,
      hasTraffic: true,
      skyMood: "aeldari",
      nodes: [],
      links: []
    };
  }
  const skyMood = DIORAMA_SKY_MOODS[raw.skyMood] ? raw.skyMood : "aeldari";
  const nodes = [];
  const nodeIds = new Set();
  for (const n of (Array.isArray(raw.nodes) ? raw.nodes : [])) {
    if (!n || typeof n !== "object") continue;
    let id = String(n.id || makeDioramaId("dn")).trim();
    if (!id || nodeIds.has(id)) continue;
    nodeIds.add(id);
    const archetype = COMMORRAGH_ARCHETYPE_META[n.archetype] ? n.archetype : "kabal_spire";
    const factionId = COMMORRAGH_FACTIONS[n.factionId] ? n.factionId : "aeldari_craft";
    const stratum = COMMORRAGH_STRATA_MAP[n.stratum] ? n.stratum : "mid";
    const defY = COMMORRAGH_STRATA_MAP[stratum]?.elevationY ?? 0;
    const x = Number.isFinite(Number(n.x)) ? Math.max(-92, Math.min(92, Math.round(Number(n.x) * 10) / 10)) : 0;
    const y = Number.isFinite(Number(n.y)) ? Math.max(-52, Math.min(52, Math.round(Number(n.y) * 10) / 10)) : defY;
    const z = Number.isFinite(Number(n.z)) ? Math.max(-92, Math.min(92, Math.round(Number(n.z) * 10) / 10)) : 0;
    const rotationY = Number.isFinite(Number(n.rotationY)) ? Math.round(Number(n.rotationY) * 100) / 100 : 0;
    const scale = Number.isFinite(Number(n.scale)) ? Math.max(0.35, Math.min(2.8, Math.round(Number(n.scale) * 100) / 100)) : 1.15;
    const threatLevel = Math.max(1, Math.min(5, Math.round(Number(n.threatLevel) || 3)));
    const outNode = {
      id,
      archetype,
      name: String(n.name || DIORAMA_ARCHETYPE_LABELS[archetype] || "Локация").trim(),
      subtitle: String(n.subtitle || "").trim(),
      factionId,
      stratum,
      x,
      y,
      z,
      rotationY,
      scale,
      inverted: Boolean(n.inverted),
      threatLevel,
      ruler: String(n.ruler || "").trim(),
      lore: String(n.lore || "").trim(),
      gmOnly: Boolean(n.gmOnly)
    };
    const glbFile = String(n.glbFile || "").trim();
    if (glbFile) {
      outNode.glbFile = glbFile;
      if (Number.isFinite(Number(n.glbScale)) && Number(n.glbScale) > 0) outNode.glbScale = Number(n.glbScale);
      if (Number.isFinite(Number(n.glbYOff))) outNode.glbYOff = Number(n.glbYOff);
    }
    nodes.push(outNode);
  }
  const links = [];
  const linkIds = new Set();
  for (const l of (Array.isArray(raw.links) ? raw.links : [])) {
    if (!l || typeof l !== "object") continue;
    const fromId = String(l.fromId || "").trim();
    const toId = String(l.toId || "").trim();
    if (!fromId || !toId || fromId === toId || !nodeIds.has(fromId) || !nodeIds.has(toId)) continue;
    let id = String(l.id || makeDioramaId("dl")).trim();
    if (!id || linkIds.has(id)) id = makeDioramaId("dl");
    linkIds.add(id);
    const type = COMMORRAGH_LINK_TYPES[l.type] ? l.type : "webway";
    links.push({
      id,
      fromId,
      toId,
      type,
      label: String(l.label || COMMORRAGH_LINK_TYPES[type].name).trim()
    });
  }
  return withCampaign(raw, {
    id: String(raw.id || fallbackId || "diorama"),
    title: String(raw.title || "Измерение Паутины").trim(),
    subtitle: String(raw.subtitle || "").trim(),
    hasRiver: Boolean(raw.hasRiver),
    hasTraffic: raw.hasTraffic !== false,
    skyMood,
    nodes,
    links
  });
}

/** Глубокая изменяемая копия данных 3D-диорамы. */
export function cloneDioramaData(raw, fallbackId = "diorama") {
  return normalizeDioramaData(raw, fallbackId);
}

/** Разрешить 3D-диораму для узла Паутины (или Комморрага): сохранённая кастомная версия ГМа → иначе каноническая/процедурная. */
export function resolveDioramaForWebwayNode(W, nodeOrNull) {
  const key = dioramaKeyForNode(nodeOrNull);
  const saved = W?.dioramas && typeof W.dioramas === "object" ? W.dioramas[key] : null;
  if (saved && typeof saved === "object") {
    return normalizeDioramaData(saved, key);
  }
  const base = nodeOrNull ? buildDioramaForWebwayNode(nodeOrNull) : COMMORRAGH_DATA;
  return normalizeDioramaData(base, key);
}

/** Отфильтровать скрытые от игроков объекты диорамы (gmOnly) для вида игрока. */
export function projectDioramaView(data, { isGM = true, asPlayer = false } = {}) {
  if (!data) return null;
  if (isGM && !asPlayer) return data;
  if (data.id === "commorragh") return projectCampaign(data);
  const visNodes = (data.nodes || []).filter(n => !n.gmOnly);
  const visIds = new Set(visNodes.map(n => n.id));
  const visLinks = (data.links || []).filter(l => visIds.has(l.fromId) && visIds.has(l.toId));
  return { ...data, nodes: visNodes, links: visLinks };
}

/** Дублировать объект внутри 3D-диорамы рядом с исходным. */
export function duplicateDioramaNode(data, nodeId) {
  if (!data?.nodes?.length || !nodeId) return null;
  const src = data.nodes.find(n => n.id === nodeId);
  if (!src) return null;
  const usedIds = new Set(data.nodes.map(n => n.id));
  let id = makeDioramaId("dn");
  while (usedIds.has(id)) id = makeDioramaId("dn");
  const copy = {
    ...src,
    id,
    name: `${src.name} (копия)`,
    x: Math.max(-86, Math.min(86, Math.round((src.x + 12) * 10) / 10)),
    z: Math.max(-86, Math.min(86, Math.round((src.z + 10) * 10) / 10))
  };
  data.nodes.push(copy);
  return copy;
}
