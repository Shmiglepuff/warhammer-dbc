// module/apps/sector/webway/diorama/generator-biomes.mjs
// Каталог верифицированных 3D-модулей по ролям и 8 каноничных биомов Генератора-Строителя Уровня 2.

export const BIOME_SPECS = Object.freeze({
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
