// module/automation/apps/elite-hub/defs-core.mjs
// Определения двигателей Core Pact Элитных Архетипов (Вампир, Мейстер, Ревенант, Когитор).

export const DEFS_CORE = {
  "Вампир": {
    key: "Вампир",
    slug: "vampire",
    name: "Вампир",
    subtitle: "Пакт Слаанеш · Жажда, Боевая Форма и Рабы Крови",
    god: "Слаанеш",
    theme: "slaanesh",
    icon: "fa-solid fa-droplet",
    matcher: /вампир|vampire/i,
    hasStages: true,
    maxStage: 5,
    primaryCounter: "thirst",
    stageCaps: {
      maxThirst:      [6, 9, 12, 15, 18, 24],
      thirstPerRound: [2, 3, 4, 5, 6, 7],
      thirstAsInfamy: [2, 3, 3, 4, 4, 5],
      maxUnnatural:   ["нет", "+2", "+2", "+3", "+3", "+4"],
      psyRating:      ["нет", "нет", 3, 4, 5, 6]
    },
    capLabels: [
      { key: "maxThirst",      label: "Макс. Жажды" },
      { key: "thirstPerRound", label: "Жажда / Раунд" },
      { key: "thirstAsInfamy", label: "Как ОБ / Раунд" },
      { key: "maxUnnatural",   label: "Макс. Unnatural" },
      { key: "psyRating",      label: "бPR (Слаанеш)" }
    ],
    counters: [
      { key: "thirst", label: "Жажда", capKey: "maxThirst", defaultValue: 0, resetTo: "keep" }
    ],
    toggles: [
      {
        key: "combatForm",
        label: "Боевая форма",
        minStage: 2,
        hint: "+10 S/T/A, Deadly Natural Weapons (3, Когти/Укус), Fear (1), Flyer (A.b×2). Стадия 3+: ещё +10 к одной из S, T, A на выбор и Natural Armour (+2). Стадия 4+: Daemonic Presence (10/10), Nimble (10)."
      }
    ],
    lists: [
      {
        key: "bloodThralls",
        label: "Рабы Крови (Стадия 3+)",
        max: 8,
        placeholder: "Имя Раба Крови (или возвышенного)..."
      }
    ],
    spends: [
      {
        id: "thirst-as-infamy",
        name: "Жажда как Очко Бесчестия",
        counter: "thirst",
        cost: 1,
        minStage: 0,
        text: "Потратить 1 Жажды как Очко Бесчестия (считая Cor 0–19; не выше лимита Жажды/ОБ за Раунд для текущей Стадии Пакта)."
      },
      {
        id: "vampire-unnatural-boost",
        name: "Усиление Unnatural S/T/A (+1) (Стадия 1)",
        counter: "thirst",
        cost: 1,
        minStage: 1,
        text: "Получить Unnatural S, T или A (+1) на 1 мин (Стадия 3: ¼Cor.b мин; Стадия 4+: Cor.b мин), складываясь до капа Стадии Пакта."
      },
      {
        id: "enter-combat-form",
        name: "Принять Боевую форму (Стадия 2)",
        counter: "thirst",
        cost: 3,
        minStage: 2,
        fx: { setToggle: { key: "combatForm", value: true } },
        text: "За ментальное полудействие (3 Жажды) трансформироваться в боевую форму на Cor.b×10 мин (+10 S/T/A, Когти/Укус DNW 3, Fear 1, Flyer A.b×2)."
      },
      {
        id: "vampire-psy-manifest",
        name: "Манифестация за Жажду (Стадия 2)",
        counter: "thirst",
        cost: 1,
        minStage: 2,
        text: "Вложить Жажду в манифестацию психосилы (1 Жажда = 1 эPR, вплоть до бPR текущей Стадии; при большем эPR спишите доп. очки вручную)."
      },
      {
        id: "vampire-thirst-reaction",
        name: "Доп. Реакция за Жажду (Стадия 5)",
        counter: "thirst",
        cost: 1,
        minStage: 5,
        text: "Раз в Раунд потратить 1 Жажды вместо Реакции."
      },
      {
        id: "vampire-thirst-half-action",
        name: "Доп. Полудействие за Жажду (Стадия 5)",
        counter: "thirst",
        cost: 2,
        minStage: 5,
        text: "Раз за Ход потратить 2 Жажды и получить 1 полудействие (физическое действие, психосила Слаанеш или трансформация в боевую форму)."
      }
    ]
  },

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
  }
};
