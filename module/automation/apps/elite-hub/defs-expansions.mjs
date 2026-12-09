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
  }
};
