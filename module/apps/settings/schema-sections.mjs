// module/apps/settings/schema-sections.mjs
// Разделы навигации, быстрые пресеты и подписи сидеров окна настроек Warhammer DBC.

export const SETTINGS_NS = "warhammer-dbc";

/** Разделы левой навигационной рейки. */
export const SETTINGS_SECTIONS = Object.freeze([
  {
    id: "appearance",
    group: "personal",
    label: "Облик и тема",
    icon: "fa-solid fa-palette",
    title: "Облик и тема",
    subtitle: "Личное оформление интерфейса на этом компьютере — меняется мгновенно без перезагрузки."
  },
  {
    id: "audio",
    group: "personal",
    label: "Звук и пульт",
    icon: "fa-solid fa-sliders",
    title: "Звуковой пульт",
    subtitle: "Отдельные шины громкости когитатора, тактильные щелчки и проверка сигналов в один клик."
  },
  {
    id: "interface",
    group: "personal",
    label: "Интерфейс и FPS",
    icon: "fa-solid fa-gauge-high",
    title: "Интерфейс и плавность",
    subtitle: "Колесо действий токена, авто-фокус камеры и баланс между визуальными эффектами и 60 FPS."
  },
  {
    id: "combat",
    group: "world",
    label: "Бой и тактика",
    icon: "fa-solid fa-crosshairs",
    title: "Бой и тактическая автоматика",
    subtitle: "Мировые правила расчёта инициативы, урона, критов, реакций и действий на карточках чата."
  },
  {
    id: "rules",
    group: "world",
    label: "Правила и Жаба",
    icon: "fa-solid fa-book-skull",
    title: "Механики и опциональные правила",
    subtitle: "Встроенные модули системы, элитные архетипы и опциональные правила «Жабьей Книги Псайкеров»."
  },
  {
    id: "world",
    group: "world",
    label: "Сцена и архив",
    icon: "fa-solid fa-books",
    title: "Сцена, токены и библиотеки",
    subtitle: "Вид космических токенов, маркеры карты, диагностика и управление встроенными компендиумами."
  }
]);

/** Быстрые пресеты для связанных групп настроек. */
export const SETTINGS_PRESETS = Object.freeze({
  interface: [
    {
      id: "perf-full",
      label: "Максимум эффектов",
      hint: "Все анимации и плавные переходы",
      values: { animMode: "full", cogMotionMode: "full" }
    },
    {
      id: "perf-balanced",
      label: "Сбалансированно",
      hint: "Анимации только в активном окне (рекомендуется)",
      values: { animMode: "focus", cogMotionMode: "full" }
    },
    {
      id: "perf-fps",
      label: "Максимум FPS",
      hint: "Без анимаций и свечений для слабых ПК",
      values: { animMode: "off", cogMotionMode: "off" }
    }
  ],
  combat: [
    {
      id: "combat-full",
      label: "Полная автоматика",
      hint: "Инициатива, урон, криты, ходы, реакции и кнопки чата",
      values: {
        autoInitiative: true,
        autoCombatResolve: true,
        autoMarkDefeated: true,
        autoSkipDefeated: true,
        critAutoApply: true,
        turnEffects: true,
        autoAbsorbAblative: true,
        enableUndoDamage: true,
        enableTypedReactions: true,
        enableTurnAutomation: true,
        enableChatActions: true
      }
    },
    {
      id: "combat-manual",
      label: "Ручной стол",
      hint: "Отключить авто-урон, авто-криты и тики ходов; оставить откат и реакции",
      values: {
        autoInitiative: false,
        autoCombatResolve: false,
        autoMarkDefeated: false,
        autoSkipDefeated: true,
        critAutoApply: false,
        turnEffects: false,
        autoAbsorbAblative: true,
        enableUndoDamage: true,
        enableTypedReactions: true,
        enableTurnAutomation: false,
        enableChatActions: true
      }
    }
  ],
  toad: [
    {
      id: "toad-core",
      label: "Чистый корбук",
      hint: "Выключить все правила Жабьей Книги",
      values: {
        toadPhenTables: false,
        toadPrCost: "core",
        toadFailPhen: 0,
        toadBprPhen: false,
        toadSplitEpr: false
      }
    },
    {
      id: "toad-standard",
      label: "Базовая «Жабья Книга»",
      hint: "Таблицы эPR и цена Psy Rating с порогами 750/1000/1500",
      values: {
        toadPhenTables: true,
        toadPrCost: "threshold",
        toadFailPhen: 0,
        toadBprPhen: false,
        toadSplitEpr: false
      }
    },
    {
      id: "toad-hardcore",
      label: "Полная + Арченвальд",
      hint: "Все таблицы, провал (k=3), +2×бPR и деление эPR",
      values: {
        toadPhenTables: true,
        toadPrCost: "threshold",
        toadFailPhen: 3,
        toadBprPhen: true,
        toadSplitEpr: true
      }
    }
  ],
  houserules: [
    {
      id: "hr-core",
      label: "Без хоумрулов (RAW)",
      hint: "Отключить все опциональные хоумрулы кампании",
      values: {
        hrAstartesExtraReaction: false,
        hrAstartesUnnaturalAg: false,
        hrAstartesInitBonus: false,
        hrAstartesWoundsBonus: false,
        hrDivinations: false,
        hrHomeworlds: false,
        hrHelmetlessPowerArmour: false,
        hrPowerArmourHistories: false,
        hrDaemonShells: false,
        hrExpandedDiseases: false
      }
    },
    {
      id: "hr-astartes",
      label: "Усиленные Астартес",
      hint: "Включить все 4 бонуса Астартес (+1 Реакция, +2 Un Ag, +4 Иниц., +5 Ран)",
      values: {
        hrAstartesExtraReaction: true,
        hrAstartesUnnaturalAg: true,
        hrAstartesInitBonus: true,
        hrAstartesWoundsBonus: true
      }
    },
    {
      id: "hr-all",
      label: "Все хоумрулы",
      hint: "Астартес + Родные миры + Предсказания d100 + Снятый шлем + Особенности силовой брони + Демонические Оболочки + Расширенные Болезни",
      values: {
        hrAstartesExtraReaction: true,
        hrAstartesUnnaturalAg: true,
        hrAstartesInitBonus: true,
        hrAstartesWoundsBonus: true,
        hrDivinations: true,
        hrHomeworlds: true,
        hrHelmetlessPowerArmour: true,
        hrPowerArmourHistories: true,
        hrDaemonShells: true,
        hrExpandedDiseases: true
      }
    }
  ],
  apothecarion: [
    {
      id: "apo-full",
      label: "Всё включено",
      hint: "Классика + Примарис/Рубикон + Раптор/Псевдо + Когорты + Химеризация и Стазис",
      values: {
        shipApothecarionEnabled: true,
        shipApothecarionCohorts: true,
        shipApothecarionPrimaris: true,
        shipApothecarionRaptorPseudo: true,
        shipApothecarionHeresy: true,
        shipApothecarionStasisRisk: true
      }
    },
    {
      id: "apo-classic",
      label: "Классический DoomBC",
      hint: "Стр. 485–490: 19 органов, Раптор-Формула, Псевдо-Астартес, Фермы; без Примарис и химеризации",
      values: {
        shipApothecarionEnabled: true,
        shipApothecarionCohorts: true,
        shipApothecarionPrimaris: false,
        shipApothecarionRaptorPseudo: true,
        shipApothecarionHeresy: false,
        shipApothecarionStasisRisk: true
      }
    },
    {
      id: "apo-off",
      label: "Выключено",
      hint: "Полностью скрыть вкладку «Апотекарион» на всех кораблях",
      values: {
        shipApothecarionEnabled: false
      }
    }
  ]
});

/** Подписи 15 встроенных сидеров компендиумов. */
export const SEEDER_LABELS = Object.freeze({
  chemistry: "Химия",
  gear: "Снаряжение",
  tools: "Инструменты",
  traits: "Черты",
  "traits+mutations": "Черты рас, мутации и Дары",
  diseases: "Болезни",
  "armour-systems": "Системы силовой брони",
  "armor-mods+weapon-mods": "Модификации брони и оружия",
  talents: "Таланты",
  implants: "Импланты",
  arsenal: "Арсенал, психосилы, техночудеса, корабли",
  vehicles: "Техника",
  bestiary: "Бестиарий",
  nightlords: "Повелители Ночи (Liber Noctis)",
  "navigator-powers": "Силы Навигатора"
});
