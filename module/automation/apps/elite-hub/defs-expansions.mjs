// module/automation/apps/elite-hub/defs-expansions.mjs
// Определения двигателей Элитных Архетипов Неделимого Хаоса и кастома (Мастер Казней, Тёмный Апостол, Загонщик).

export const DEFS_EXPANSIONS = {
  "Мастер Казней": {
    key: "Мастер Казней",
    slug: "master-of-executions",
    name: "Мастер Казней",
    subtitle: "Хаос Неделимый · Трофеи Черепов и Приговор Казни",
    god: "Неделимый",
    theme: "chaos",
    icon: "fa-solid fa-axe-battle",
    matcher: /мастер\s*казн|master\s*of\s*executions/i,
    hasStages: false,
    maxStage: 0,
    primaryCounter: "trophies",
    dynamicCaps: {
      maxTrophies: { char: "per", min: 1 }
    },
    capLabels: [
      { key: "maxTrophies", label: "Макс. Трофеев (P.b)" }
    ],
    counters: [
      { key: "trophies", label: "Трофеи Черепов", capKey: "maxTrophies", defaultValue: 0, resetTo: "zero" }
    ],
    toggles: [
      {
        key: "executionCharge",
        label: "Заряд на Казнь",
        minStage: 0,
        hint: "Активный Приговор Казни: фокус цели боя (Преимущество на Казнь / заряд Окончательной Казни)."
      }
    ],
    lists: [
      {
        key: "executionTargets",
        label: "Приговор Казни (Фокус цели)",
        max: 3,
        placeholder: "Имя достойной трофея цели..."
      }
    ],
    spends: [
      {
        id: "trophy-as-infamy",
        name: "Трофей как Очко Бесчестия",
        counter: "trophies",
        cost: 1,
        minStage: 0,
        text: "Потратить 1 Трофей как Очко Бесчестия на выслеживание, преследование или бой с офицером, чемпионом или чудовищем."
      },
      {
        id: "mark-execution-prey",
        name: "Приговор Казни (Отмеченная Добыча)",
        counter: "trophies",
        cost: 1,
        minStage: 0,
        fx: { setToggle: { key: "executionCharge", value: true } },
        text: "За свободное действие отметить достойную трофея цель: Преимущество на все атаки Казни по ней и Unnatural Senses до P метров."
      },
      {
        id: "mist-leap",
        name: "Туманный Прыжок (Mist Leap)",
        counter: "trophies",
        cost: 1,
        minStage: 0,
        text: "За полное действие телепортироваться Mistwalker в базовый контакт с достойной добычей, считая это Натиском."
      },
      {
        id: "final-execution",
        name: "Окончательная Казнь (Заряд)",
        counter: "trophies",
        cost: 1,
        minStage: 0,
        fx: { setToggle: { key: "executionCharge", value: true } },
        text: "Первая атака Казни получает Extreme (9) и Proven (5), каждая следующая — −1 к Extreme и +1 к Proven; убийство даёт Fear (2) на 1 раунд."
      }
    ]
  },

  "Тёмный Апостол": {
    key: "Тёмный Апостол",
    slug: "dark-apostle",
    name: "Тёмный Апостол",
    subtitle: "Хаос Неделимый · Пул Литаний и Тёмное Красноречие",
    god: "Неделимый",
    theme: "chaos",
    icon: "fa-solid fa-book-skull",
    matcher: /т[её]мный\s*апостол|dark\s*apostle/i,
    hasStages: false,
    maxStage: 0,
    primaryCounter: "litanies",
    dynamicCaps: {
      maxLitanies: { char: "fel", min: 1 }
    },
    capLabels: [
      { key: "maxLitanies", label: "Пул Литаний (F.b)" }
    ],
    counters: [
      { key: "litanies", label: "Пул Литаний", capKey: "maxLitanies", defaultValue: "max", resetTo: "max" }
    ],
    toggles: [
      {
        key: "fanaticAura",
        label: "Аура Фанатизма активна",
        minStage: 0,
        hint: "Командное Присутствие усиливает фанатизм и стойкость паствы."
      }
    ],
    lists: [],
    spends: [
      {
        id: "aura-of-fanaticism",
        name: "Аура Фанатизма",
        counter: "litanies",
        cost: 1,
        minStage: 0,
        fx: { setToggle: { key: "fanaticAura", value: true } },
        text: "Вдохнуть неистовую веру в паству в Командном Присутствии: подчинённые получают Fanatic и сопротивление страху до конца сцены."
      },
      {
        id: "dark-eloquence-reroll",
        name: "Тёмное Красноречие (Реролл Морали)",
        counter: "litanies",
        cost: 1,
        minStage: 0,
        text: "Перебросить неудачное социальное взаимодействие или тест Морали/Командования с бонусом +10 на переброс."
      },
      {
        id: "squad-blessing-litany",
        name: "Благословение Отряда (Литания Хаоса)",
        counter: "litanies",
        cost: 1,
        minStage: 0,
        text: "До конца боя дать подчинённым в Командном Присутствии благословение Покровителя (Неделимый: Extreme 9/−1; Кхорн: Frenzy+Hatred; Нургл: игнор ландшафта; Тзинч: Fanatic; Слаанеш: +30 Command)."
      },
      {
        id: "unholy-rally-word",
        name: "Слово Нечестивого Единения",
        counter: "litanies",
        cost: 2,
        minStage: 0,
        text: "Мгновенно снять Подавление и Шок с союзников в Командном Присутствии и дать +10 к их следующей атаке."
      }
    ]
  },

  "Загонщик": {
    key: "Загонщик",
    slug: "zagonshchik",
    isCustom: true,
    name: "Загонщик",
    subtitle: "Падший Арбитр · Двойной Контур (Зверь/Машина) и Кольцо Загона",
    god: "Отступник / Core",
    theme: "arbites",
    icon: "fa-solid fa-crosshairs",
    matcher: /загонщик|zagonshchik/i,
    hasStages: false,
    maxStage: 0,
    primaryCounter: "trophyNodes",
    dynamicCaps: {
      maxPack: { maxOf: ["per", "int"], min: 2 },
      maxNodes: 3,
      maxElectro: 3,
      maxReroll: 1
    },
    capLabels: [
      { key: "maxPack", label: "Поток телеметрии (P.b; лимит Миньонов max(P.b, I.b))" },
      { key: "maxNodes", label: "Трофейные узлы (Потрошение Хрома)" }
    ],
    counters: [
      { key: "trophyNodes", label: "Трофейные узлы (Хром)", capKey: "maxNodes", defaultValue: 0, resetTo: 0 },
      { key: "electroCharges", label: "Электрокожух (3/бой)", capKey: "maxElectro", defaultValue: 3, resetTo: 3 },
      { key: "aquilaReroll", label: "Спиленная Аквила (1/сцена)", capKey: "maxReroll", defaultValue: 1, resetTo: 1 }
    ],
    toggles: [
      {
        key: "mastiff1Machine",
        label: "Пёс 1: Режим «Машина» (выкл. = «Зверь»)",
        minStage: 0,
        hint: "«Зверь»: Лояльность=P, +2 SPD, Unnatural P(+2), преследование при Выходе из боя. «Машина»: Лояльность=I, From Beyond, Sturdy, −1 SPD, снятие штрафов тьмы/дыма/лёгкого укрытия в 5 м."
      },
      {
        key: "mastiff2Machine",
        label: "Пёс 2: Режим «Машина» (выкл. = «Зверь»)",
        minStage: 0,
        hint: "Повторное переключение того же мастифа чаще чем раз в 2 Раунда перегревает мост: 1 Усталость («Зверь») или 1d5 непогл. E в голову («Машина»)."
      },
      {
        key: "triangulation",
        label: "Кольцо Загона (Триангуляция ≥90°, Размер цели ≤ +1)",
        minStage: 0,
        hint: "Цель окружена Загонщиком и мастифом (или 2 мастифами) под углом ≥90°: Реакция Свободной Атаки +10 при Избегании и отрезание пути отхода (Размер ≤ +1)."
      },
      {
        key: "corticalOverride",
        label: "Синхронный Срыв (Перегрузка Моста · I.b Раундов)",
        minStage: 0,
        hint: "1/бой: мастиф получает оба режима («Зверь» + «Машина») и +1 Реакцию; по окончании — 1d10 непогл. E в голову до ремонта (Tech-Use−10)."
      }
    ],
    lists: [
      {
        key: "markedPrey",
        label: "Цели в Кольце Загона / Установленные узлы",
        max: 4,
        placeholder: "Цель или модификация мастифа..."
      }
    ],
    spends: [
      {
        id: "dual-cortex-switch",
        name: "Двойной Контур: Переключить режим",
        counter: "trophyNodes",
        cost: 0,
        minStage: 0,
        text: "В начале Хода переключить 1 мастифа за Свободное действие (или всю свору за Полудействие) между «Зверем» и «Машиной». Чаще 1 раза в 2 Раунда — перегрев (1 Усталость или 1d5 E в голову)."
      },
      {
        id: "triangulation-strike",
        name: "Кольцо Загона: Свободная Атака (+10)",
        counter: "trophyNodes",
        cost: 0,
        minStage: 0,
        text: "Цель в Кольце Загона успешно Избежала атаки: другой участник Кольца тратит Реакцию на Свободную Атаку или приём (Повалить/Захват/Обезоруживание) с +10 (1/Раунд на цель)."
      },
      {
        id: "triangulation-cutoff",
        name: "Кольцо Загона: Отрезать отход (Размер ≤ +1)",
        counter: "trophyNodes",
        cost: 0,
        minStage: 0,
        text: "Реакция при начале движения/отступления цели Размера ≤ +1: встречный тест Command(P) или Tech-Use(I) против A цели — сместить её вектор движения до Полудвижения."
      },
      {
        id: "broken-aquila-reroll",
        name: "Спиленная Аквила: Переброс (1/сцена)",
        counter: "aquilaReroll",
        cost: 1,
        minStage: 0,
        text: "Перебросить проваленный тест Security, Stealth или ухода от погони в имперских городах и на кораблях."
      },
      {
        id: "electro-carapace",
        name: "Электрокожух: Разряд 1d5+2 E(El)",
        counter: "electroCharges",
        cost: 1,
        minStage: 0,
        text: "Поразить атакующего мастифа в рукопашной или Борьбе разрядом 1d5+2 E(El) со свойством Shocking (3 раза за бой)."
      },
      {
        id: "chain-hunt",
        name: "Закон Бродячей Стаи: Цепная Травля (1 ОС/ОБ)",
        counter: "trophyNodes",
        cost: 0,
        minStage: 0,
        text: "1/бой при срабатывании Триангуляции за 1 Очко Судьбы / Бесчестия: каждое попадание в Кольце даёт следующему участнику бесплатную Свободную Атаку (до 2 доп. атак, всего до 3 ударов в цепи)."
      }
    ]
  },

  "Холодный Торговец": {
    key: "Холодный Торговец",
    slug: "cold-trader",
    isCustom: true,
    name: "Холодный Торговец",
    subtitle: "Фауна, Бионика и Омоложение · Сеть Поставщиков, Услуги и Сыворотка",
    god: "Теневой Свет / Core & Throne",
    theme: "chaos",
    icon: "fa-solid fa-gem",
    matcher: /холодн[а-яё]*\s*торгов|хладн[а-яё]*\s*торг|cold\s*trader/i,
    hasStages: false,
    maxStage: 0,
    primaryCounter: "favors",
    dynamicCaps: {
      maxNetwork: 5,
      maxFavors: {
        char: "fel",
        min: 1,
        max: 4,
        bonusIfTalent: { matcher: /Crown of the Syndicate|Некоронованный Брокер/i, value: 1 }
      },
      maxSearch: 2,
      maxRejuvenat: { char: "int", halfCeil: true, min: 2 },
      maxExit: 1,
      maxReserve: 1,
      maxSecretContract: 1,
      maxSpecialOrder: 1
    },
    capLabels: [
      { key: "maxNetwork", label: "Сеть Поставщиков (0–5 каналов в системе; Cover Up удерживает ≥ 1)" },
      { key: "maxFavors", label: "Макс. Услуг (F.b до 4; +1 с Некоронованным Брокером → макс. 5)" },
      { key: "maxRejuvenat", label: "Сыворотка Бледного Шпиля (½ I.b▲, мин. 2 дозы/сессия)" }
    ],
    counters: [
      { key: "network", label: "Сеть Поставщиков (Каналы)", capKey: "maxNetwork", defaultValue: 1, resetTo: "keep" },
      { key: "favors", label: "Услуги (Вексели Влияния)", capKey: "maxFavors", defaultValue: 1, resetTo: 1 },
      { key: "searchUses", label: "Поиск Связей (2/сессия)", capKey: "maxSearch", defaultValue: "max", resetTo: "max" },
      { key: "rejuvenatDoses", label: "Сыворотка Бледного Шпиля", capKey: "maxRejuvenat", defaultValue: "max", resetTo: "max" },
      { key: "cleanExit", label: "Светский Уход (1/сцена)", capKey: "maxExit", defaultValue: 1, resetTo: 1 },
      { key: "reserveCall", label: "Активация Резерва (1/сессия)", capKey: "maxReserve", defaultValue: 1, resetTo: 1 },
      { key: "secretContract", label: "Тайный Контракт R 4 (1/арка)", capKey: "maxSecretContract", defaultValue: 1, resetTo: "keep" },
      { key: "specialOrder", label: "Особый Заказ Сети 5 (1/сессия)", capKey: "maxSpecialOrder", defaultValue: 1, resetTo: "max" }
    ],
    toggles: [
      {
        key: "alibiActive",
        label: "Подставная Контора в порту (−20 к отслеживанию; Сеть ≥ 1)",
        minStage: 0,
        hint: "Безупречное Прикрытие: удерживает базовую Сеть ≥ 1 в системе и даёт −20 к Inquiry/Logic против ваших грузов, контактов и связи с Инквизицией."
      },
      {
        key: "velvetReady",
        label: "Бархатный Кинжал готов (1/сцена: +10, +1 Pen / +2 Dmg без брони)",
        minStage: 0,
        hint: "Первый удар скрытым оружием по цели, не ожидавшей атаки (или Врасплох)."
      }
    ],
    lists: [
      {
        key: "suppliers",
        label: "Контакты и Поставщики (Зверолов / Хирургеон / Информатор / Курьер)",
        max: 8,
        placeholder: "Имя — профиль (Зверолов / Хирургеон / Информатор / Курьер), мир/шпиль..."
      }
    ],
    spends: [
      {
        id: "search-contact",
        name: "Выйти на Поставщика (+1 Канал · тест Inquiry/Commerce/Charm)",
        counter: "searchUses",
        cost: 1,
        minStage: 0,
        fx: { adjustCounter: { key: "network", delta: 1 } },
        text: "½ дня (или 1 сцена в порту/улье) + тест Inquiry+0 / Commerce+0 / Charm+0 (−10 на закрытых мирах): при успехе +1 Канал Сети выбранного профиля (Зверолов / Хирургеон / Информатор / Курьер); 3+ Успеха → Надёжный Поставщик (+1 Услуга в лимите или наводка до R 3). При провале отмените +1 вручную (при 3+ Провалах снимите 1 Канал)."
      },
      {
        id: "recruit-channel",
        name: "Активация Резерва (2 Услуги → +1 Канал · 1/сессия)",
        counter: "favors",
        cost: 2,
        extraCost: { reserveCall: 1 },
        minStage: 0,
        fx: { adjustCounter: { key: "network", delta: 1 } },
        text: "Поднять старые векселя и мгновенно установить +1 Канал Сети выбранного профиля в текущей системе без броска (либо экстренно восстановить сорванный контакт)."
      },
      {
        id: "salon-access",
        name: "Приглашение в Закрытый Салон / Зверинец",
        counter: "favors",
        cost: 1,
        minStage: 0,
        text: "Мгновенно получить доступ на закрытый приём шпиля, в частный зверинец, ложу гладиаторской ямы или к главе синдиката без теста на пропуск."
      },
      {
        id: "customs-silence",
        name: "Тихая Проводка по Каналу (Живой груз / Бионика)",
        counter: "favors",
        cost: 1,
        minStage: 0,
        text: "Провести партию контрабанды (клетки, бионику, сыворотки) или личное скрытое снаряжение через кордон и ауспекс без досмотра через контакта при Сети ≥ 2 (при Сети 0–1 даёт +20 к Deceive/Commerce)."
      },
      {
        id: "trump-card",
        name: "Козырь из Рукава (+10 или Переброс)",
        counter: "favors",
        cost: 1,
        minStage: 0,
        text: "Добавить +10 до броска либо перебросить проваленный тест Charm, Commerce, Deceive, Inquiry, Реквизиции или Торговли (не складывается с прочими разовыми бонусами)."
      },
      {
        id: "pale-spire-dose",
        name: "Сыворотка Бледного Шпиля (1 доза)",
        counter: "rejuvenatDoses",
        cost: 1,
        minStage: 0,
        text: "Вколоть или преподнести клиенту дозу сомнительного омоложения: на 1 сцену +10 к F/A/P, игнорирование 2 Усталости или +3 Аблативных Раны (после сцены тест T+0 или 1 Усталость + заметный ксено-след на 1d5 ч); в свете с гедонистом/аристократом даёт +15 к Charm/Commerce/Deceive (не складывается с др. бонусами архетипа; 3+ Успеха → +1 Услуга, макс. 1/сессия)."
      },
      {
        id: "silk-exit",
        name: "Светский Уход (1/сцена)",
        counter: "cleanExit",
        cost: 1,
        minStage: 0,
        text: "Свободным действием активировать отвлекающий трюк (ампула / ложная тревога / замок клетки): Выход из Боя выполняется за Полудействие + на выбор: −10 к первой атаке/перехвату по вам до следующего Хода ЛИБО выхватить скрытое оружие Свободным действием."
      },
      {
        id: "steal-supplier",
        name: "Некоронованный Брокер: Перехват Поставщика (+2 Канала · T3 · 1/сессия)",
        counter: "favors",
        cost: 1,
        minStage: 0,
        fx: { adjustCounter: { key: "network", delta: 2 } },
        text: "1/сессия после успешного встречного теста Deceive−10 / Commerce−10 vs Scrutiny+0 соперника (при провале отмените +2 вручную): переманить ценного поставщика или информатора у конкурента → +2 Канала Сети (до 5) и лишить соперника его канала."
      },
      {
        id: "closed-auction",
        name: "Покровитель Ям: Закрытый Аукцион (−1 Канал → +2 Услуги · T3 · 1/сессия)",
        counter: "network",
        cost: 1,
        minCounter: { network: 2 },
        minStage: 0,
        fx: { adjustCounter: { key: "favors", delta: 2 } },
        text: "Требует Сети ≥ 2, 1 день подготовки и тест Commerce−10 (Услуги на тест тратить нельзя). Расходует 1 Канал (при 3+ Провалах спишите ещё −1 и откатите Услуги). При успехе: +2 Услуги (+3 при 3+ Успехах — добавьте +1 вручную) и торговый профицит +15 на одну следующую Реквизицию/Торговлю в системе."
      },
      {
        id: "network-query",
        name: "Запрос по Сети (+10 Inquiry / Lore · Сеть ≥ 2 · 1/сцена)",
        counter: "favors",
        cost: 0,
        minCounter: { network: 2 },
        minStage: 0,
        text: "Ступень Сети 2+: 1/сцена быстрый запрос по каналам даёт +10 к Inquiry, Common Lore или Forbidden Lore о товаре, персоне или маршруте в системе (без стекинга с другими бонусами архетипа)."
      },
      {
        id: "special-order",
        name: "Особый Заказ (Сеть 5 · Монополия · 1/сессия)",
        counter: "specialOrder",
        cost: 1,
        minCounter: { network: 5 },
        minStage: 0,
        text: "Ступень Сети 5 (Монополия): 1/сессия снизить цену траты 1 Услуги («Салон», «Проводка» или «Козырь») до 0 ЛИБО взять у профильного поставщика образец/снаряжение из Каталога до R 2 на 1 сцену."
      },
      {
        id: "channel-guarantee",
        name: "Тайный Контракт: Гарантия Канала (T3 · Сеть ≥ 3 · 1 Услуга)",
        counter: "favors",
        cost: 1,
        minCounter: { network: 3 },
        requireTalent: { matcher: /Secret Contract|Тайный Контракт/i, label: "Тайный Контракт (T3)" },
        minStage: 0,
        text: "1/сессия при сделке или Реквизиции контрабанды R 1–R 3 через профильного поставщика: при провале на 3+ Провалах Канал Сети не сгорает, а при успехе добавляется +1 дополнительный Успех (не складывается с бонусом 3-й ступени Сети)."
      },
      {
        id: "secret-contract",
        name: "Тайный Контракт R 4 (T3 · Сеть ≥ 3 · −1 Канал · 1/арка)",
        counter: "network",
        cost: 1,
        minCounter: { network: 3 },
        extraCost: { secretContract: 1 },
        requireTalent: { matcher: /Secret Contract|Тайный Контракт/i, label: "Тайный Контракт (T3)" },
        minStage: 0,
        text: "Требует талант T3 «Тайный Контракт» и Сеть ≥ 3 (по согласованию с ГМом): открывает заказ конкретной редкости R 4 из закрытого Каталога (Ур-Гул Шайш, Сердце-Фантом, Мнемо-Шунт Джокаэро, Амброзия или Устройство Гало) без отказа «невозможно достать». Закрытие контракта истощает 1 Канал Сети."
      }
    ]
  }
};
