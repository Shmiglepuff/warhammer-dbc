// module/automation/apps/elite-hub/definitions.mjs
// Статический реестр интерактивных двигателей Элитных Архетипов (Core Chaos Pact + Кастом «Загонщик»)
// и резолверы определений с учётом настройки `enableCustomElites`.

import { getSetting, actorHasElite } from "../../core/utils.mjs";

/**
 * Словарь интерактивных двигателей для Core Chaos Elites + «Загонщик».
 */
export const CORE_ELITE_ENGINES = {
  "Мейстер": {
    key: "Мейстер",
    slug: "maester",
    name: "Мейстер",
    subtitle: "Пакт Нургла · Вирус Жизни и Культивация",
    god: "Нургл",
    theme: "nurgle",
    icon: "fa-solid fa-biohazard",
    matcher: /мейстер|maester/i,
    hasStages: true,
    maxStage: 5,
    primaryCounter: "cultivation",
    stageCaps: {
      maxPatients:    [3, 3, 4, 5, 6, 7],
      ablativeWounds: [7, 8, 9, 10, 11, 12],
      overhealCap:    [0, 14, 16, 18, 20, 22],
      maxInjections:  [7, 7, 9, 11, 12, 14],
      maxCultivation: [3, 3, 4, 5, 6, 7],
      regen:          [1, 1, 2, 2, 3, 3],
      regenBonus:     ["нет", "+10", "+15", "+20", "+30", "Авто"]
    },
    capLabels: [
      { key: "ablativeWounds", label: "Аблативные Раны" },
      { key: "overhealCap",    label: "Сверхукрепление" },
      { key: "regen",          label: "Regeneration", prefix: "+" },
      { key: "regenBonus",     label: "Бонус регена" },
      { key: "maxPatients",    label: "Макс. пациентов" }
    ],
    counters: [
      { key: "cultivation", label: "Культивация",       capKey: "maxCultivation", defaultValue: 0,     resetTo: "zero" },
      { key: "injections",  label: "Инъекции",          capKey: "maxInjections",  defaultValue: "max", resetTo: "max"  },
      { key: "patients",    label: "Активные пациенты", capKey: "maxPatients",    defaultValue: 0,     resetTo: "zero" }
    ],
    toggles: [],
    lists: [],
    spends: [
      {
        id: "replace-medicae-regen",
        name: "Замена провала Medicae / Regeneration",
        counter: "cultivation",
        cost: 1,
        minStage: 0,
        text: "При провале теста Medicae или теста T для Regeneration заменить провал 1 Успехом."
      },
      {
        id: "disease-protection",
        name: "Защита от болезни / зависимости",
        counter: "cultivation",
        cost: 1,
        minStage: 0,
        text: "При инъекции Вируса Жизни дать пациенту 1 раз заменить 1 Успехом провал теста против болезни или снятия Зависимости."
      },
      {
        id: "revive-stage-2",
        name: "Оживление (Стадия 2)",
        counter: "cultivation",
        cost: 2,
        extraCost: { injections: 1 },
        minStage: 2,
        text: "За полудействие (2 Культивации + 1 Инъекция) вернуть к жизни существо, умершее ≤ 1 мин (12 раундов) назад; сохраняет крит. эффекты смерти, Беспомощно до −7 Ран."
      },
      {
        id: "remove-temp-crit-stage-4",
        name: "Снятие временного крита (Стадия 4)",
        counter: "cultivation",
        cost: 2,
        minStage: 4,
        text: "Через Целительный Прожектор снять любой временный Критический Эффект (бесполезная конечность, длительный штраф)."
      },
      {
        id: "remove-perm-crit-stage-4",
        name: "Снятие постоянного крита (Стадия 4)",
        counter: "cultivation",
        cost: 3,
        minStage: 4,
        text: "Через Целительный Прожектор снять любой постоянный Критический Эффект (потерянные органы и конечности отрастают за секунды)."
      },
      {
        id: "life-virus-injection",
        name: "Инъекция Вируса Жизни (Аблативные Раны)",
        counter: "injections",
        cost: 1,
        minStage: 0,
        fx: { addAblativeFromCap: "ablativeWounds", ablativeLabel: "Вирус Жизни" },
        text: "Ввести Вирус Жизни выбранной цели (отмеченный/выделенный токен, иначе себе): цель получает Аблативные Раны по текущей Стадии Пакта (7–12)."
      }
    ]
  },

  "Ревенант": {
    key: "Ревенант",
    slug: "revenant",
    name: "Ревенант",
    subtitle: "Пакт Кхорна · Мстительный Дух и Грозная Форма",
    god: "Кхорн",
    theme: "khorne",
    icon: "fa-solid fa-skull",
    matcher: /ревенант|revenant/i,
    hasStages: true,
    maxStage: 5,
    primaryCounter: "vengeance",
    stageCaps: {
      maxVengeance:      [3, 4, 5, 6, 7, 8],
      spiritStats:       [30, 34, 38, 42, 46, 50],
      spiritSkillBonus:  [0, 0, 10, 10, 20, 30],
      legacyMutations:   [1, 1, 2, 2, 3, 3],
      daemonWeaponProps: [0, 1, 1, 2, 2, 3],
      maxSwornEnemies:   [8, 8, 8, 8, 8, 8]
    },
    capLabels: [
      { key: "maxVengeance",      label: "Очки Мести" },
      { key: "spiritStats",       label: "Х-ки Духа" },
      { key: "spiritSkillBonus",  label: "Навыки Духа", prefix: "+" },
      { key: "legacyMutations",   label: "Мутации Наследия" },
      { key: "daemonWeaponProps", label: "Свойства Дем. оружия" }
    ],
    counters: [
      { key: "vengeance", label: "Очки Мести", capKey: "maxVengeance", defaultValue: "max", resetTo: "max" }
    ],
    toggles: [
      {
        key: "dreadForm",
        label: "Грозная Форма",
        minStage: 2,
        hint: "Преимущество на Interrogate/Intimidate; переброс атак по Ненавистным, Преимущество по Заклятым Врагам. На Стадии 3+: Fear (1), −10/−20 к атакам по Ревенанту."
      }
    ],
    lists: [
      {
        key: "swornEnemies",
        label: "Заклятые Враги",
        max: 8,
        placeholder: "Имя Заклятого Врага (макс. 8)..."
      }
    ],
    spends: [
      {
        id: "replace-sworn-attack-fail",
        name: "Замена провала атаки по Заклятому",
        counter: "vengeance",
        cost: 1,
        minStage: 0,
        text: "При провале атаки по Ненавистной цели или Заклятому Врагу заменить провал 1 Успехом."
      },
      {
        id: "win-stealth-awareness",
        name: "Победа Stealth / Awareness",
        counter: "vengeance",
        cost: 1,
        minStage: 0,
        text: "При проигрыше Stealth vs Awareness (обойти охрану цели) или Awareness vs Stealth (выследить её) — вместо этого победить."
      },
      {
        id: "legacy-weapon-vengeance",
        name: "Оружие Наследия (Оружие Отмщения)",
        counter: "vengeance",
        cost: 1,
        minStage: 0,
        text: "Сделать Оружие Отмщения Оружием Наследия Гнева до конца боя (мутации по Стадии Пакта)."
      },
      {
        id: "legacy-weapon-other",
        name: "Оружие Наследия (обычное оружие)",
        counter: "vengeance",
        cost: 2,
        minStage: 0,
        text: "Сделать обычное оружие (не Оружие Отмщения) Оружием Наследия Гнева до конца боя."
      },
      {
        id: "enter-dread-form",
        name: "Принять Грозную Форму (Стадия 2)",
        counter: "vengeance",
        cost: 1,
        minStage: 2,
        fx: { setToggle: { key: "dreadForm", value: true } },
        text: "За свободное действие принять Грозную Форму до конца боя или сцены."
      },
      {
        id: "miraculous-escape",
        name: "Чудесное Спасение (Стадия 3)",
        counter: "vengeance",
        cost: 1,
        minStage: 3,
        text: "Раз за бой или сцену отменить смерть без траты Очка Бесчестия и получения Порчи."
      }
    ]
  },

  "Когитор": {
    key: "Когитор",
    slug: "cogitor",
    name: "Когитор",
    subtitle: "Пакт Тзинча · Инфернальное Вдохновение и Каменное Сердце",
    god: "Тзинч",
    theme: "tzeentch",
    icon: "fa-solid fa-eye",
    matcher: /когитор|cogitor/i,
    hasStages: true,
    maxStage: 5,
    primaryCounter: "inspiration",
    stageCaps: {
      maxInspiration:     [4, 5, 6, 7, 8, 9],
      regenPerMeditation: [1, 1, 1, 2, 2, 3],
      machineRating:      [0, 1, 2, 3, 4, 5],
      mentalAccelPenalty: [0, -20, -15, -10, -5, 0],
      otherAccelPenalty:  [0, -10, -10, -5, -5, 0]
    },
    capLabels: [
      { key: "maxInspiration",     label: "Вдохновение" },
      { key: "regenPerMeditation", label: "Реген / 9 ч" },
      { key: "machineRating",      label: "Machine", prefix: "+" },
      { key: "mentalAccelPenalty", label: "Штраф ментал." },
      { key: "otherAccelPenalty",  label: "Штраф проч." }
    ],
    counters: [
      { key: "inspiration", label: "Очки Вдохновения", capKey: "maxInspiration", defaultValue: "max", resetTo: "max" }
    ],
    toggles: [],
    lists: [],
    spends: [
      {
        id: "replace-iw-fail",
        name: "Замена провала I / W",
        counter: "inspiration",
        cost: 1,
        minStage: 0,
        text: "При провале любого теста Интеллекта (I) или Воли (W) заменить провал 1 Успехом."
      },
      {
        id: "bonus-10-iw",
        name: "+10 к тесту I / W",
        counter: "inspiration",
        cost: 1,
        minStage: 0,
        text: "Добавить +10 к любому тесту Интеллекта (I) или Воли (W) (эффект складывается)."
      },
      {
        id: "accelerate-mind",
        name: "Ускорение Сознания (Стадия 1)",
        counter: "inspiration",
        cost: 1,
        minStage: 1,
        text: "Раз в Ход получить дополнительное ментальное полудействие (штрафы на действия хода зависят от Стадии Пакта)."
      },
      {
        id: "temp-skill-lore-trade",
        name: "Временный навык Lore / Trade на 9 ч (Стадия 2)",
        counter: "inspiration",
        cost: 1,
        minStage: 2,
        text: "На 9 часов получить любой навык групп Lore, Linguistics или Trade на +0 (либо базовое владение известным снаряжением)."
      },
      {
        id: "clear-all-fatigue",
        name: "Полное снятие Усталости",
        counter: "inspiration",
        cost: 1,
        minStage: 0,
        fx: { clearAllFatigue: true },
        text: "Мгновенно получить аналог полноценного сна: снять всю Усталость и восстановить до 2d10 урона в I и W."
      }
    ]
  },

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

/**
 * Найти определение двигателя по ключу (русское имя, slug или нечёткое совпадение е/ё).
 */
export function resolveEngineDef(engineKeyOrDef) {
  if (!engineKeyOrDef) return null;
  if (typeof engineKeyOrDef === "object" && engineKeyOrDef.key && CORE_ELITE_ENGINES[engineKeyOrDef.key]) {
    return CORE_ELITE_ENGINES[engineKeyOrDef.key];
  }
  const raw = String(engineKeyOrDef).trim();
  if (!raw) return null;
  if (CORE_ELITE_ENGINES[raw]) return CORE_ELITE_ENGINES[raw];
  const norm = raw.toLowerCase().replace(/ё/g, "е");
  for (const def of Object.values(CORE_ELITE_ENGINES)) {
    if (def.slug === norm) return def;
    if (def.key.toLowerCase().replace(/ё/g, "е") === norm) return def;
    if (def.matcher?.test(raw)) return def;
  }
  return null;
}

/**
 * Вернуть список всех доступных двигателей с учётом настройки `enableCustomElites`.
 */
export function getAvailableEngineDefs() {
  const customEnabled = getSetting("enableCustomElites", true);
  return Object.values(CORE_ELITE_ENGINES).filter(d => customEnabled || d.slug !== "zagonshchik");
}

/**
 * Получить список всех двигателей CORE_ELITE_ENGINES, подходящих данному актору (поддержка мульти-элиток).
 */
export function getEngineDefsForActor(actor) {
  if (!actor) return [];
  const available = getAvailableEngineDefs();
  const matched = [];
  for (const def of available) {
    if (actorHasElite(actor, def.matcher)) {
      matched.push(def);
    }
  }
  return matched;
}
