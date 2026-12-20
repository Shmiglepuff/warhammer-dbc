// module/apps/sector/webway/diorama/generator-stamps.mjs
// Пресеты масштаба, 5 3D-планировок и 7 модульных 3D-штампов кварталов Уровня 2.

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
