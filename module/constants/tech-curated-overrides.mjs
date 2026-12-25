// module/constants/tech-curated-overrides.mjs
// Кураторские точные переопределения для всех 160 Техночудес Корбука DoomBC + 9 Таинств Криптеков (Liber Noctis),
// плюс чистый L1-трекер Логис-Данных (ЛД) и резолвер lookupTechOverride / mergeTechCuratedOverride.
// Строго L1 (ноль импортов вне constants/, ноль кириллических \b / \w).

const NS = "warhammer-dbc";

export const TECH_CURATED_OVERRIDES = Object.freeze({
  // ═══════════ МОТИВОТЕУРГИЯ ═══════════
  // ── Вольтагейст (4/4) ──
  "Voltagheist Shield / Вольтагейст Щит": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      forceFieldFormula: "½I(окр.▲)+10",
      shieldNature: "technological",
      notes: ["Неперегружаемый технощит-купол 1−(½I окр.▲+10); успешное отражение тратит 1 Энергию (Компенсатор 0)"]
    }
  },
  "Voltagheist Chapel / Вольтагейст Капелла": {
    requiresTest: true,
    targetMode: "ally",
    duration: "1 Раунд",
    effects: {
      targetScope: "allies",
      forceFieldFormula: "½I(окр.▲)+10",
      shieldNature: "technological",
      notes: ["Реакция: союзник в I.b×2 м получает технощит 1−(½I окр.▲+10) до начала след. Хода"]
    }
  },
  "Voltagheist Vestments / Вольтагейст Риза": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      specialTags: ["shieldUpgrade"],
      notes: ["При срабатывании Вольтагейст Щита/Капеллы: +1 Энергия и +1 к рейтингу Компенсатора поднимают щит до 1−I"]
    }
  },
  "Voltagheist Retribution / Вольтагейст Воздаяние": {
    requiresTest: false,
    variableX: true,
    xLabel: "Заряды (X)",
    xMin: 1,
    xMax: 5,
    damage: "Xd10+I.b",
    damageType: "energy",
    damageSubtype: "Ls",
    targetMode: "enemy",
    shootSubtype: "projectile",
    weaponProps: [
      { key: "extreme", rating: 0, ratingF: "11-X" },
      { key: "rad", rating: 0, ratingF: "Xd5" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["autoHit"],
      notes: ["Разряд до 5 зарядов Вольтагейст Щита: авто-попадание Xd10+I.b E(Ls), Extreme (11−X), Rad (Xd5)"]
    }
  },

  // ── Голограф (4/4) ──
  "Holographic Veil / Голографическая Вуаль": {
    requiresTest: true,
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "evade", label: "Голографическая Вуаль (враги −3×I.b стрельба, −2×I.b ближний)", mod: 0, formula: "2*I.b", adv: false, dis: false }
      ],
      specialTags: ["holo"],
      notes: ["Стрелковые атаки по жрецу −3×I.b, рукопашные/в упор −2×I.b (Избирательные ×2)"]
    }
  },
  "Holographic Mask / Голографическая Маска": {
    requiresTest: true,
    variableX: true,
    xLabel: "Уровень (X)",
    xMin: 1,
    xMax: 10,
    cognitionCostFormula: "X",
    sustainFormula: "X",
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "deceive", label: "Голографическая Маска (маскировка +10×X)", mod: 0, formula: "10*X", adv: false, dis: false }
      ],
      specialTags: ["holo"],
      notes: ["Смена внешности/снаряжения; распознать: Awareness−10 и 2×X Успехов"]
    }
  },
  "Holographic Host / Голографическое Воинство": {
    requiresTest: true,
    targetMode: "self",
    effects: {
      targetScope: "self",
      forceFieldFormula: "70",
      shieldNature: "technological",
      shieldType: "deflector",
      testMods: [
        { scope: "attack", label: "Голографическое Воинство (цели перебрасывают успешные Избегания)", mod: 0, formula: "", adv: true, dis: false }
      ],
      specialTags: ["holo"],
      notes: ["1d10 при не-площадном попадании: 4+ проходит сквозь иллюзию (Избирательные 3+, Очереди 6+); враги перебрасывают успешные Избегания"]
    }
  },
  "Holographic Sacrament / Голографическое Таинство": {
    requiresTest: true,
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "stealth", label: "Голографическое Таинство (невидимость)", mod: 30, formula: "", adv: true, dis: false }
      ],
      specialTags: ["invisibility", "holo"],
      notes: ["Невидимость для обычного и теплового зрения; обнаружение по звуку/следам (бой вслепую)"]
    }
  },

  // ── Люминен (16/16) ──
  "Luminen Shock / Люминен Шок": {
    requiresTest: false,
    damageSubtype: "El",
    targetMode: "enemy",
    weaponProps: [{ key: "shocking", rating: 0 }],
    effects: { targetScope: "enemies", specialTags: ["autoHit"] }
  },
  "Luminen Surge / Люминен Всплеск": {
    requiresTest: true,
    damageSubtype: "El",
    targetMode: "enemy",
    shootSubtype: "projectile",
    weaponProps: [
      { key: "arc", rating: 7, rating2F: "1d10+½I.b(окр.▲)" },
      { key: "shocking", rating: 0 }
    ],
    effects: { targetScope: "enemies" }
  },
  "Luminen Pila / Люминен Шар": {
    requiresTest: true,
    damageSubtype: "El",
    targetMode: "aoe",
    shootSubtype: "blast",
    weaponProps: [
      { key: "blast", rating: 0, ratingF: "½I.b(окр.▲)" },
      { key: "shocking", rating: 0 }
    ],
    effects: { targetScope: "enemies" }
  },
  "Luminen Smite / Люминен Сокрушение": {
    requiresTest: true,
    damage: "2d10+2*I.b",
    damageSubtype: "El",
    penFormula: "½I.b",
    targetMode: "enemy",
    shootSubtype: "projectile",
    weaponProps: [
      { key: "arc", rating: 7, rating2F: "1d10+I.b" },
      { key: "concussive", rating: 2 },
      { key: "extreme", rating: 7 }
    ],
    profiles: [
      {
        label: "Ударная волна (взрыв)",
        damage: "3d10",
        damageType: "blast",
        damageSubtype: "",
        penetration: 0,
        penFormula: "",
        propsText: "Blast (½I.b(окр.▲)), Concussive (2)",
        weaponProps: [
          { key: "blast", rating: 0, ratingF: "½I.b(окр.▲)" },
          { key: "concussive", rating: 2 }
        ]
      }
    ],
    effects: { targetScope: "enemies" }
  },
  "Luminen Drain / Люминен Вытягивание": {
    requiresTest: false,
    effects: {
      targetScope: "self",
      energyGain: "1",
      fatigueTarget: "1"
    }
  },
  "Luminen Channel / Люминен Канал": {
    requiresTest: true,
    maxTargets: "½I.b(окр.▲)",
    targetMode: "utility",
    effects: {
      targetScope: "self",
      specialTags: ["ignoreCover"],
      notes: ["До ½I.b(окр.▲) магнитных якорей: перенаправляют Люминен Всплеск/Сокрушение в обход укрытий"]
    }
  },
  "Luminen Duality / Люминен Двойственность": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      specialTags: ["multiAttack"],
      notes: ["2 атаки Люминен Всплеском/Шаром за одно полудействие (разными руками); Люминен Шок до 2 раз в Раунд"]
    }
  },
  "Luminen Desecration / Люминен Осквернение": {
    requiresTest: true,
    targetMode: "enemy",
    shootSubtype: "barrage",
    weaponProps: [{ key: "haywire", rating: 7 }],
    effects: {
      targetScope: "enemies",
      energyGain: "1",
      specialTags: ["techDisrupt"],
      notes: ["За нечётный Успех — молния Haywire 7–8 «Мёртвая Зона» на 1d5−1 Раундов; разряжает батареи (+1 Энергия)"]
    }
  },
  "Doctrina Fulgurite / Доктрина Фульгурит": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      fatigueTarget: "1",
      weaponBuff: {
        enabled: true, scope: "equipped",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "½I.b(окр.▲)", rangeMod: 0,
        damageType: "energy", damageSubtype: "El",
        addProps: [{ key: "tearing", rating: 0 }, { key: "arc", rating: 7 }]
      },
      notes: ["Люминен Шок: Tearing, +½I.b(окр.▲) Pen; непоглощённый урон → T+0 или +1 Усталость и дуга Arc"]
    }
  },
  "Doctrina Corpuscarii / Доктрина Корпускарии": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "equipped",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "½Успехи(окр.▲)", rangeMod: 0,
        damageType: "energy", damageSubtype: "El",
        addProps: [{ key: "tearing", rating: 0 }]
      },
      notes: ["Люминен Всплеск: Tearing, +½Успехи(окр.▲) Pen (без Компенсатора); 1 Энергия → авто-Дуга полным профилем"]
    }
  },
  "Litany of the Electromancer / Литания Электроманта": {
    damageSubtype: "El",
    penFormula: "½I.b",
    maxTargets: "I.b",
    duration: "Успехи Раундов",
    targetMode: "ally",
    weaponProps: [
      { key: "extreme", rating: 7 },
      { key: "shocking", rating: 0 }
    ],
    effects: { targetScope: "allies" }
  },
  "Crown of Elder Nikola / Корона Старца Николы": {
    requiresTest: true,
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      weaponBuff: {
        enabled: true, scope: "equipped",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "energy", damageSubtype: "El",
        addProps: [{ key: "arc", rating: 5 }]
      },
      specialTags: ["aura"],
      notes: ["Аура Успехи м: атакам E(El) ±1 кубик урона и ∓2 к первому рейтингу Arc (аура −1 м/ход)"]
    }
  },
  "Fulgurite Core / Фульгуритовое Ядро": {
    requiresTest: false,
    effects: {
      targetScope: "self",
      energyGain: "1",
      specialTags: ["immuneElectric"]
    }
  },
  "Doctrina Negavolt / Доктрина Негавольт": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      energyGain: "1",
      specialTags: ["ignoreDaemonic"],
      notes: ["До 3 Энергии за +1d10 к Люминен-урону, игнор Daemonic/Stuff of Nightmares; +1 кубик по Ненавистным (+2 Энергии за убийство)"]
    }
  },
  "Electroepithany / Электропрозрение": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      grantedTraits: "Unnatural Senses (P)",
      notes: ["Unnatural Senses (P) на электромагнитные поля и техночудеса (1 Энергия сохраняет обычное зрение)"]
    }
  },
  "Invocation of the Storm / Обращение к Шторму": {
    damageSubtype: "El",
    penFormula: "½I.b",
    targetMode: "aoe",
    shootSubtype: "storm",
    weaponProps: [
      { key: "blast", rating: 0, ratingF: "I.b" },
      { key: "extreme", rating: 7 },
      { key: "linger", rating: 0, rating2F: "1d10" },
      { key: "shocking", rating: 0 },
      { key: "smoke", rating: 0, ratingF: "I.b" }
    ],
    effects: { targetScope: "aoe", specialTags: ["aura"] }
  },

  // ── Феррик (8/8) ──
  "Ferric Summon / Феррический Призыв": {
    opposed: { char: "s", skill: "", mod: 0, safe: false },
    targetMode: "utility",
    effects: { targetScope: "target" }
  },
  "Ferric Chains / Феррические Цепи": {
    damageSubtype: "Cr",
    opposed: { char: "s", skill: "", mod: 0, safe: false },
    targetMode: "enemy",
    duration: "1 Раунд",
    effects: { targetScope: "enemies" }
  },
  "Ferric Sanctuary / Феррическое Святилище": {
    requiresTest: false,
    opposed: { char: "s", skill: "", mod: 0, safe: false },
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "evade", label: "Феррическое Святилище (металлич. метательное/гранаты −I)", mod: 0, formula: "I", adv: false, dis: false }
      ],
      specialTags: ["aura"],
      notes: ["Аура I.b м: металлическое метательное/гранаты −I, гранаты выталкиваются, враги в металле тест S+0 vs I+0 для входа"]
    }
  },
  "Ferric Exousia / Феррическая Эксусия": {
    requiresTest: true,
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "evade", label: "Феррическая Эксусия (перехват/перенаправление металлич. снарядов)", mod: -10, formula: "", adv: false, dis: false }
      ],
      specialTags: ["evadeReaction"],
      notes: ["Реакция Tech-Use(I)−10: за каждый Успех отменяет и перенаправляет 1 металлический снаряд в I.b м"]
    }
  },
  "Doctrina Lorentica / Доктрина Лорентика": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      charValueBonuses: [
        { stat: "ws", value: 0, formula: "2*I.b" },
        { stat: "bs", value: 0, formula: "2*I.b" },
        { stat: "s",  value: 0, formula: "2*I.b" },
        { stat: "ag", value: 0, formula: "2*I.b" }
      ],
      notes: ["+2×I.b к WS, BS, S, A для бионических/металлически бронированных конечностей; до 3 Энергии за Unnatural S/A (+2 за каждую)"]
    }
  },
  "Ferric Commandment / Феррическая Заповедь": {
    targetMode: "self",
    effects: { targetScope: "self", grantedTraits: "Multiple Arms (+2)" }
  },
  "Sacred Host of Olympus / Священное Воинство Олимпа": {
    requiresTest: true,
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: []
      },
      specialTags: ["autoHit"],
      notes: ["До Успехи рукопашного оружия левитируют вокруг; 1 Энергия → авто-попадание в I×3 м (I.b вместо S.b); +1 Энергия → +1d10"]
    }
  },
  "Gate of Elder Hendrik / Врата Старца Гендрика": {
    requiresTest: true,
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      speedFormula: "I.b",
      weaponBuff: {
        enabled: true, scope: "ranged",
        damageMod: 0, damageFormula: "", penMod: 2, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: []
      },
      specialTags: ["aura"],
      notes: ["Магнитные врата Ø I.b м: стрельба I/R со входа +1d10/+2 Pen (с выхода −1d10/−2 Pen); движение в металле ±I.b м"]
    }
  },

  // ── Маглев (8/8) ──
  "Maglev Transcendence / Маглев Просветление": {
    targetMode: "self",
    effects: { targetScope: "self", flyerFormula: "I.b", grantedTraits: "Hoverer (I.b)" }
  },
  "Maglev Grace / Маглев Милость": {
    targetMode: "self",
    effects: { targetScope: "self", flyerFormula: "2*I.b", grantedTraits: "Hoverer (2*I.b)" }
  },
  "Maglev Ascension / Маглев Вознесение": {
    targetMode: "self",
    effects: { targetScope: "self", flyerFormula: "2*I.b", grantedTraits: "Flyer (2*I.b)" }
  },
  "Maglev Autocephaly / Маглев Автокефалия": {
    targetMode: "self",
    effects: { targetScope: "self", grantedTraits: "Auto-Stabilized, Sturdy" }
  },
  "Doctrina Seraph / Доктрина Сераф": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      extraReactions: 1,
      testMods: [
        { scope: "dodge", label: "Доктрина Сераф (I вместо A на движения/Уклонение)", mod: 0, formula: "", adv: false, dis: false }
      ],
      notes: ["С активным Маглев: I вместо A во всех тестах движения/Уклонения; 1/Раунд 1 Энергия → Уклонение без траты Реакции"]
    }
  },
  "Maglev Chariot / Маглев Колесница": {
    requiresTest: false,
    maxTargets: "I.b",
    opposed: { char: "ag", skill: "", mod: 30, safe: false },
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      flyerFormula: "I.b",
      notes: ["Переносит до I.b пассажиров в металлической броне/с аугметикой вместе с техножрецом"]
    }
  },
  "Litany of the Ruinex / Литания Руинэкса": {
    requiresTest: true,
    targetMode: "aoe",
    weaponProps: [{ key: "haywire", rating: 7 }],
    effects: {
      targetScope: "enemies",
      specialTags: ["aura", "techDisrupt"],
      notes: ["Аура I.b м с постоянным Haywire 7–8 «Мёртвая Зона» (исключает себя и до I.b союзников)"]
    }
  },
  "Shield of Elder Carolus / Щит Старца Каролуса": {
    requiresTest: true,
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      specialTags: ["aura", "holo", "antiRanged"],
      notes: ["Магнитная линза 3 м: непрозрачна для зрения/тепловизора, не-площадная стрельба снаружи проходит сквозь мимо внутренних"]
    }
  },

  // ═══════════ КИБЕРТЕУРГИЯ ═══════════
  // ── Инфрапеснь (4/4) ──
  "Feedback Screech / Кольцевой Визг": {
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      inflictConditions: [{ key: "deafened", rounds: "", level: "", resistChar: "", resistMod: 0, note: "Все в дальности Оглохшие" }],
      specialTags: ["aura"]
    }
  },
  "Rite of Dread / Обряд Ужаса": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "fear", label: "Обряд Ужаса (враги)", mod: 0, formula: "-3*I.b", adv: false, dis: false }],
      specialTags: ["aura"]
    }
  },
  "Rite of Awe / Обряд Трепета": {
    requiresTest: false,
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "wp", label: "Обряд Трепета (враги vs соц./пси-контроль/Одержимость)", mod: 0, formula: "-3*I.b", adv: false, dis: false }],
      specialTags: ["aura"],
      notes: ["Инфразвук в I×2 м: −3×I.b врагам на встречные против соц. взаимодействий, пси-контроля и Одержимости"]
    }
  },
  "Rite of Silent Renunciation / Обряд Молчаливого Отречения": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      fearRating: 3,
      fearAura: true
    }
  },

  // ── Цереброконтроль (4/4) ──
  "Electrovespers / Электровечерняя": {
    requiresTest: true,
    targetMode: "self",
    effects: { targetScope: "self", clearFatigue: "½Успехи(окр.▲)" }
  },
  "Rite of Open Mind / Обряд Открытого Разума": {
    requiresTest: true,
    variableX: true,
    xLabel: "Когниция (X)",
    xMin: 1,
    xMax: 10,
    cognitionCostFormula: "X",
    sustainFormula: "X",
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "charm",       label: "Обряд Открытого Разума (Обаяние)",         mod: 0, formula: "3*X", adv: false, dis: false },
        { scope: "commerce",    label: "Обряд Открытого Разума (Торговля)",        mod: 0, formula: "3*X", adv: false, dis: false },
        { scope: "deceive",     label: "Обряд Открытого Разума (Обман)",           mod: 0, formula: "3*X", adv: false, dis: false },
        { scope: "inquiry",     label: "Обряд Открытого Разума (Дознание)",        mod: 0, formula: "3*X", adv: false, dis: false },
        { scope: "interrogate", label: "Обряд Открытого Разума (Допрос)",          mod: 0, formula: "3*X", adv: false, dis: false },
        { scope: "intimidate",  label: "Обряд Открытого Разума (Запугивание)",     mod: 0, formula: "3*X", adv: false, dis: false },
        { scope: "scrutiny",    label: "Обряд Открытого Разума (Проницательность)", mod: 0, formula: "5*X", adv: false, dis: false }
      ]
    }
  },
  "Rite of Pure Thought / Обряд Чистого Разума": {
    targetMode: "self",
    effects: { targetScope: "self", grantedTraits: "Fearless", specialTags: ["immuneFear"] }
  },
  "Rite of Machine's Clarity / Обряд Машинной Ясности": {
    targetMode: "self",
    effects: { targetScope: "self", grantedTraits: "Blunted (0), Fearless", specialTags: ["immuneFear", "antiWarp"] }
  },

  // ── Киберпсалмы (16/16) ──
  "Psalm of the Iron Spider / Псалом Железного Паука": {
    targetMode: "self",
    effects: { targetScope: "self", grantedTraits: "Crawler, Quadruped (2), Sturdy" }
  },
  "Psalm of the Vigilant Eye / Псалом Бдительного Ока": {
    requiresTest: true,
    targetMode: "enemy",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "awareness", label: "Псалом Бдительного Ока (анализ цели)", mod: 10, formula: "", adv: false, dis: false }],
      specialTags: ["infoExtraction"],
      notes: ["Узнаёт текущие/макс. Раны/Структуру, AP брони, тип/рейтинг щита; раз в Ход −1 Когниция к техночуду по цели"]
    }
  },
  "Psalm of the Foresight / Псалом Предусмотрительности": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      grantedTraits: "Sonar Sense",
      extraReactions: 1,
      testMods: [{ scope: "evade", label: "Псалом Предусмотрительности", mod: 0, formula: "2*I.b", adv: false, dis: false }]
    }
  },
  "Psalm of the Quiet Shelter / Псалом Тихого Убежища": {
    requiresTest: false,
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "stealth", label: "Псалом Тихого Убежища (скрытие от Ауспексов и эхолокации)", mod: 30, formula: "", adv: false, dis: false }],
      specialTags: ["aura", "holo"],
      notes: ["Купол I.b×2 м: скрывает от Ауспексов/эхолокации/электро-чутья; матовый режим −30 на Избирательные"]
    }
  },
  "Psalm of Miraculous Healing / Псалом Чудесного Исцеления": {
    requiresTest: true,
    targetMode: "ally",
    effects: { targetScope: "allies", healFormula: "Успехи" }
  },
  "Psalm of the Missing Mosaic / Псалом Недостающей Мозаики": {
    requiresTest: true,
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      specialTags: ["repair"],
      notes: ["Чинит поломку брони/оружия (≤1 смена), Расклинивает оружие или восстанавливает Аблативную Броню / повреждённый AP"]
    }
  },
  "Psalm of the Unseen Fortress / Псалом Незримой Крепости": {
    requiresTest: true,
    targetMode: "self",
    effects: { targetScope: "self", ablativeFormula: "2*Успехи" }
  },
  "Psalm of the Opened Gates / Псалом Открытых Врат": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      specialTags: ["phaseWall"],
      notes: ["До конца Хода проходит сквозь стены и преграды, прорезая проходы Плазменным Резаком"]
    }
  },
  "Psalm of the Iron Whirlwind / Псалом Железного Вихря": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      specialTags: ["multiAttack"],
      notes: ["По 1 Когниции вместо Реакции на атаки мехадендритами (½ Когниции для Дендрит-Лезвий/Мехатендрилов)"]
    }
  },
  "Psalm of the Singing Blades / Псалом Поющих Клинков": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "reinforced", rating: 0 }, { key: "resonant", rating: 0 }]
      }
    }
  },
  "Psalm of the Ashen Steps / Псалом Пепельной Поступи": {
    damageSubtype: "Fl",
    targetMode: "aoe",
    weaponProps: [
      { key: "blast", rating: 3 },
      { key: "flame", rating: 0 },
      { key: "linger", rating: 0 }
    ],
    effects: { targetScope: "aoe", specialTags: ["aura", "immuneFlame"] }
  },
  "Psalm of the Thousand Suns / Псалом Тысячи Солнц": {
    requiresTest: true,
    targetMode: "aoe",
    shootSubtype: "breath",
    weaponProps: [
      { key: "blinding", rating: 1 },
      { key: "devastating", rating: 0, ratingF: "I.b" },
      { key: "extreme", rating: 9 }
    ],
    effects: { targetScope: "enemies" }
  },
  "Psalm of the Guidance / Псалом Наставления": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "attack", label: "Псалом Наставления (Прицеливание Cognis за 1/2 Когниции)", mod: 10, formula: "", adv: false, dis: false }],
      notes: ["Полу-/Полное Прицеливание оружием Cognis за 1/2 Когниции без траты действий"]
    }
  },
  "Psalm of the Parting / Псалом Разделения": {
    rating: 0,
    requiresTest: true,
    damageSubtype: "Cr",
    targetMode: "enemy",
    opposed: { char: "s", skill: "athletics", mod: 0, safe: false },
    weaponProps: [
      { key: "concussive", rating: 1 },
      { key: "wrecker", rating: 3 }
    ],
    effects: { targetScope: "enemies", specialTags: ["ignoreArmor"] }
  },
  "Psalm of the Watchtower / Псалом Сторожевой Башни": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      initFormula: "I.b",
      specialTags: ["overwatch360"],
      notes: ["Оружие в Манус Поэнаэ в Карауле 360°; I вместо A для очерёдности"]
    }
  },
  "Psalm of the Death's Breath / Псалом Дыхания Смерти": {
    requiresTest: true,
    targetMode: "aoe",
    shootSubtype: "breath",
    weaponProps: [
      { key: "felling", rating: 4 },
      { key: "rad", rating: 0, ratingF: "2d10" },
      { key: "spray", rating: 0 }
    ],
    effects: { targetScope: "enemies" }
  },

  // ── ЭФМ (8/8) ──
  "Doctrina Cestica / Доктрина Цестика": {
    targetMode: "self",
    effects: { targetScope: "self", rerollRule: "damage" }
  },
  "EFM Speed / ЭФМ Скорость": {
    targetMode: "self",
    effects: { targetScope: "self", speedFormula: "½I.b(окр.▲)" }
  },
  "EFM Potence / ЭФМ Могущество": {
    targetMode: "self",
    duration: "1 Раунд",
    effects: {
      targetScope: "self",
      charValueBonuses: [{ stat: "s", value: 0, formula: "3*I.b" }],
      charBonuses: [{ stat: "s", value: 2, formula: "" }]
    }
  },
  "EFM Control / ЭФМ Контроль": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "techUse", label: "ЭФМ Контроль (точный Крафт +2×I.b)", mod: 0, formula: "2*I.b", adv: false, dis: false },
        { scope: "attack",  label: "ЭФМ Контроль (+5 к атаке за сброшенный пункт S.b)", mod: 5, formula: "", adv: false, dis: false }
      ],
      notes: ["Уменьшение S.b в атаке даёт +5 на попадание за каждый пункт; +2×I.b на точный Крафт"]
    }
  },
  "EFM Fortitude / ЭФМ Стойкость": {
    targetMode: "self",
    effects: { targetScope: "self", armourFormula: "½I.b(окр.▲)" }
  },
  "EFM Celerity / ЭФМ Стремительность": {
    targetMode: "self",
    effects: { targetScope: "self", extraReactions: 1 }
  },
  "Voidian Scepter / Пустотный Скипетр": {
    damage: "3d10+2*I.b",
    duration: "1 Раунд",
    targetMode: "weapon",
    weaponProps: [
      { key: "contained", rating: 0 },
      { key: "extreme", rating: 7 },
      { key: "imprecise", rating: 0 },
      { key: "powerField", rating: 0 },
      { key: "razorSharp", rating: 0 }
    ],
    effects: { targetScope: "self", specialTags: ["techDisrupt"] }
  },
  "Might of Elder Jacob / Мощь Старца Иакова": {
    requiresTest: true,
    opposed: { char: "s", skill: "", mod: 0, safe: false },
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "parry", label: "Мощь Старца Иакова (Парирование Tech-Use+10 vs S+0)", mod: 10, formula: "", adv: false, dis: false }],
      specialTags: ["evadeReaction"],
      notes: ["Парирует любую рукопашную атаку и все её попадания; при победе отбрасывает врага на ½I.b(окр.▲) м с уроном падения"]
    }
  },

  // ── Санктус (8/8) ──
  "Sanctus Purge / Санктус Чистка": {
    targetMode: "self",
    effects: { targetScope: "self", clearConditions: ["poisoned"] }
  },
  "Sanctus Vigour / Санктус Рвение": {
    targetMode: "self",
    effects: { targetScope: "self", clearFatigue: "1" }
  },
  "Sanctus Renewal / Санктус Обновление": {
    requiresTest: true,
    targetMode: "self",
    effects: { targetScope: "self", healFormula: "½Успехи(окр.▲)" }
  },
  "Sanctus Illumination / Санктус Просветление": {
    requiresTest: true,
    variableX: true,
    xLabel: "Редкость+1 (X)",
    xMin: 1,
    xMax: 6,
    cognitionCostFormula: "X",
    targetMode: "self",
    effects: { targetScope: "self", notes: ["Применяет эффект заряженного в Канистру наркотика Редкостью до X−1"] }
  },
  "Doctrina Bakhan / Доктрина Бакхан": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      clearConditions: ["addicted"],
      specialTags: ["immunePostEffects"],
      notes: ["Иммунитет к пост-эффектам наркотиков и исключение из счётчика Зависимости"]
    }
  },
  "Sanctus Battery / Санктус Батарея": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "t", label: "Санктус Батарея (тесты Компенсатора +5×I.b)", mod: 0, formula: "5*I.b", adv: false, dis: false }],
      notes: ["+5×I.b на тесты Компенсатора (−10 за каждый предыдущий тест Компенсатора в этот Ход)"]
    }
  },
  "Prosanguine / Просангвина": {
    requiresTest: true,
    targetMode: "self",
    effects: { targetScope: "self", healFormula: "I.b" }
  },
  "Elixir of Elder Albus / Эликсир Старца Альбуса": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      cognitionGain: "all",
      charValueBonuses: [{ stat: "int", value: 30, formula: "" }],
      charBonuses: [{ stat: "int", value: 6, formula: "" }]
    }
  },

  // ═══════════ НООТЕУРГИЯ ═══════════
  // ── Воксманипулятор (4/4) ──
  "Vox Warding / Вокс Ограждение": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "techUse", label: "Вокс Ограждение (Инфограждение вокс-сети = I.b)", mod: 0, formula: "5*I.b", adv: false, dis: false }],
      specialTags: ["voxSecurity"],
      notes: ["Поднимает Инфограждение вокс-сети до I.b; авто-смена кодировки при засечении взлома"]
    }
  },
  "Vox Seal / Вокс Печать": {
    requiresTest: false,
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      inflictConditions: [{ key: "deafened", rounds: "", level: "", resistChar: "", resistMod: 0, note: "Полное глушение вокс-связи в I×2 м" }],
      specialTags: ["aura", "techDisrupt"],
      notes: ["Вся вокс-связь в I×2 м превращается в помехи/белый шум (открытый канал)"]
    }
  },
  "Vox Omniscience / Вокс Всеведенье": {
    requiresTest: true,
    variableX: true,
    xLabel: "Когниция (X)",
    xMin: 1,
    xMax: 10,
    cognitionCostFormula: "X",
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "utility",
    effects: {
      targetScope: "target",
      testMods: [{ scope: "techUse", label: "Вокс Всеведенье (−10+5×X)", mod: -10, formula: "5*X", adv: false, dis: false }],
      specialTags: ["infoExtraction"],
      notes: ["Прослушка до P.b зашифрованных вокс-каналов одновременно"]
    }
  },
  "Vox Gheist / Вокс Гейст": {
    requiresTest: true,
    variableX: true,
    xLabel: "Когниция (X)",
    xMin: 1,
    xMax: 10,
    cognitionCostFormula: "X",
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "utility",
    effects: {
      targetScope: "target",
      testMods: [{ scope: "deceive", label: "Вокс Гейст (Tech-Use вместо Deceive/Intimidate)", mod: -20, formula: "5*X", adv: false, dis: false }],
      specialTags: ["infoExtraction", "techDisrupt"],
      notes: ["Глушение, подмена и фабрикация вокс-сообщений голосом цели (Tech-Use(I) вместо Deceive/Intimidate)"]
    }
  },

  // ── Инфостраж (4/4) ──
  "Info Vigil / Инфо Бдение": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "awareness", label: "Ноосферное Сканирование", mod: 0, formula: "", adv: true, dis: false }]
    }
  },
  "Info Whisper / Инфо Шепот": {
    variableX: true,
    xLabel: "Успехи (X)",
    xMin: 1,
    xMax: 10,
    cognitionCostFormula: "X",
    targetMode: "self",
    effects: { targetScope: "self", notes: ["Увеличивает требуемые Успехи Ноосферного Сканирования для засечения следующего техночуда на +X"] }
  },
  "Info Parry / Инфо Парирование": {
    requiresTest: true,
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "enemy",
    effects: { targetScope: "enemies", specialTags: ["dispel"], notes: ["Реакция Tech-Use(I)+0 vs Tech-Use(I)+0: отменяет засечённое чужое техночудо"] }
  },
  "Info Leech / Инфо Пиявка": {
    requiresTest: false,
    effects: { targetScope: "self", cognitionGain: "1" }
  },

  // ── Пастырь Императивов (16/16) ──
  "Prayer of Compensation / Молитва Компенсации": {
    requiresTest: true,
    targetMode: "ally",
    effects: { targetScope: "allies", healFormula: "Успехи" }
  },
  "Shroudpsalm / Саванпсалм": {
    maxTargets: "I.b",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "evade", label: "Саванпсалм (враги −20 стрельба, −10 ближний)", mod: 20, formula: "", adv: false, dis: false }],
      specialTags: ["holo"],
      notes: ["Стрелковые атаки по целям Императива −20, рукопашные −10 (Избирательные ×2)"]
    }
  },
  "Incantation of the Iron Soul / Инкантация Железной Души": {
    maxTargets: "I.b",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "wp", label: "Инкантация Железной Души", mod: 0, formula: "", adv: true, dis: false }]
    }
  },
  "Benediction of the Omnissiah / Благословение Омниссии": {
    maxTargets: "I.b",
    targetMode: "ally",
    effects: { targetScope: "allies", rerollRule: "fail" }
  },
  "Choir of the Unenlightened / Хор Непросвещённых": {
    maxTargets: "2*I.b",
    targetMode: "ally",
    effects: { targetScope: "allies", cognitionGain: "1" }
  },
  "Chant of Remorseless Fist / Песнь Беспощадного Кулака": {
    maxTargets: "I.b",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      charValueBonuses: [{ stat: "s", value: 20, formula: "" }]
    }
  },
  "Invocation of Machine Wrath / Обращение к Машинному Гневу": {
    maxTargets: "I.b",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      speedMod: 2,
      rerollRule: "fail",
      testMods: [{ scope: "athletics", label: "Обращение к Машинному Гневу (Натиск на дистанцию Бега, переброс Трудного Ландшафта)", mod: 0, formula: "", adv: true, dis: false }],
      notes: ["Цели Императива совершают Натиск на дистанцию Бега и перебрасывают тесты Трудного Ландшафта"]
    }
  },
  "Canticle of the Craft / Славословие Ремесла": {
    maxTargets: "I.b",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      weaponBuff: {
        enabled: true, scope: "equipped",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "extreme", rating: 1 }]
      },
      notes: ["Первое попадание высокотехнологичного оружия в Раунд автоматически наносит Экстремальный Урон (1 кубик → макс.)"]
    }
  },
  "Protector Imperative / Императив Защитника": {
    maxTargets: "2*I.b",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      charValueBonuses: [
        { stat: "bs", value: 30, formula: "" },
        { stat: "ws", value: -30, formula: "" }
      ]
    }
  },
  "Conqueror Imperative / Императив Завоевателя": {
    maxTargets: "2*I.b",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      charValueBonuses: [
        { stat: "ws", value: 30, formula: "" },
        { stat: "bs", value: -30, formula: "" }
      ]
    }
  },
  "Bulwark Imperative / Императив Оплота": {
    maxTargets: "2*I.b",
    targetMode: "ally",
    effects: { targetScope: "allies", armourAll: 4, speedMod: -3 }
  },
  "Aggressor Imperative / Императив Агрессора": {
    maxTargets: "2*I.b",
    targetMode: "ally",
    effects: { targetScope: "allies", speedMod: 3, armourAll: -4 }
  },
  "Fortress Imperative / Императив Крепости": {
    maxTargets: "2*I.b",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "evade", label: "Императив Крепости (проч. Избег.)", mod: -30, formula: "", adv: false, dis: false }]
    }
  },
  "Evasion Imperative / Императив Избегания": {
    maxTargets: "2*I.b",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "evade", label: "Императив Избегания", mod: 30, formula: "", adv: false, dis: false }]
    }
  },
  "Kataphatic Hymn / Катафатический Гимн": {
    variableX: true,
    xLabel: "Цена Императива (X)",
    xMin: 1,
    xMax: 10,
    cognitionCostFormula: "X+2",
    targetMode: "self",
    effects: { targetScope: "self", notes: ["Продлевает один Императив прошлого Хода ещё на +1 Ход (цена X+2 Когниции)"] }
  },
  "Binary Shepherd / Бинарный Пастырь": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      specialTags: ["squadImperative"],
      notes: ["Увеличивает действие Императива до Полного и рейтинг ×10, распространяя на до <ориг. рейтинга> отдельных отрядов"]
    }
  },

  // ── Нумерика (8/8) ──
  "Numerica Curse / Нумерика Проклятье": {
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    duration: "½I.b(окр.▲) Раундов",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "attack", label: "Нумерика Проклятье (отключение снаряжения)", mod: -20, formula: "", adv: false, dis: false }],
      specialTags: ["techDisrupt"],
      notes: ["Отключает высокотехнологичное оружие/броню/снаряжение цели на ½I.b(окр.▲) Раундов"]
    }
  },
  "Numerica Delving / Нумерика Погружение": {
    requiresTest: true,
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      specialTags: ["infoExtraction"],
      notes: ["За каждый нечётный Успех считывает 1 сцену или массив данных из цифровой памяти цели"]
    }
  },
  "Numerica Dominion / Нумерика Владычество": {
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "all", label: "Нумерика Владычество (перехват имплантов)", mod: -10, formula: "", adv: false, dis: false }],
      specialTags: ["techDisrupt", "mindControl"],
      notes: ["Перехват 1 импланта бионики/кибернетики за каждый Успех (вкл./выкл./как Железо)"]
    }
  },
  "Numerica Subjugation / Нумерика Покорение": {
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "helpless", rounds: "1", level: "", resistChar: "int", resistMod: 0, note: "Полный контроль действий цели через импланты" }],
      specialTags: ["mindControl", "techDisrupt"],
      notes: ["Контролирует действия цели в её Ход; цель отключена от Ноосферы"]
    }
  },
  "Doctrina Praxis / Доктрина Праксис": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      extraReactions: 1,
      testMods: [{ scope: "evade", label: "Доктрина Праксис", mod: 0, formula: "", adv: true, dis: false }]
    }
  },
  "Numerica Fascia / Нумерика Фасцы": {
    requiresTest: true,
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "evade", label: "Нумерика Фасцы (отмена попадания бионикой / силовой бронёй)", mod: 0, formula: "", adv: false, dis: false }],
      specialTags: ["techDisrupt", "evadeReaction"],
      notes: ["Реакция Tech-Use(I)+0: при Успехе отменяет попадание бионической конечностью или в силовой броне"]
    }
  },
  "Digital Phantasm / Цифровой Фантазм": {
    requiresTest: true,
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "hallucinogenic", rounds: "", level: "", resistChar: "int", resistMod: 0, note: "Подмена авточувств/сенсоров иллюзиями" }],
      specialTags: ["holo", "techDisrupt"],
      notes: ["Заменяет все бионические чувства/авточувства/сенсоры/Инфозрение цели управляемыми иллюзиями"]
    }
  },
  "Order of Elder Sheev / Приказ Старца Шива": {
    requiresTest: true,
    maxTargets: "I.b",
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      specialTags: ["mindControl", "techDisrupt"],
      notes: ["До I.b подключённых машин без сознания (сервиторы/роботы/сервочерепа) обращают десигнацию свой/чужой"]
    }
  },

  // ── Логис (8/8 с точными метаданными Логис-Данных ЛД) ──
  "Logis Input / Логис Ввод": {
    requiresTest: true,
    targetMode: "self",
    logisData: {
      mode: "gain",
      gain: "1+floor((dos-1)/3)",
      spend: 0,
      requiresMin: 0,
      perLd: 0,
      maxFormula: "LogicRank(1..5) || max(1, I.b)",
      effect: "Logic(I) вместо Awareness(P); +1 ЛД за 1/4/7/10 Успехи (макс. 1–5 по ступени Logic)"
    },
    effects: {
      targetScope: "self",
      testMods: [{ scope: "awareness", label: "Логис Ввод (Logic вместо Awareness, сбор ЛД)", mod: 0, formula: "", adv: false, dis: false }],
      specialTags: ["logisData"],
      notes: ["Копит Логис-Данные (ЛД): +1 ЛД за 1/4/7/10 Успехи (макс. +0→1 … Mastery→5)"]
    }
  },
  "Logis Routine / Логис Рутина": {
    requiresTest: true,
    targetMode: "self",
    logisData: {
      mode: "use",
      gain: 0,
      spend: 0,
      requiresMin: 1,
      perLd: 10,
      maxFormula: "LogicRank(1..5) || max(1, I.b)",
      effect: "Тест Logic(I)+5×ЛД: при успехе +10×ЛД на следующий тест по объекту"
    },
    effects: {
      targetScope: "self",
      testMods: [{ scope: "all", label: "Логис Рутина (+10×ЛД на следующий тест)", mod: 10, formula: "", adv: false, dis: false }],
      specialTags: ["logisData"],
      notes: ["При успехе Logic(I)+5×ЛД даёт +10×ЛД на следующий тест (требует накопленные ЛД)"]
    }
  },
  "Logis Clarity / Логис Ясность": {
    requiresTest: true,
    targetMode: "self",
    logisData: {
      mode: "spend",
      gain: 0,
      spend: 1,
      requiresMin: 1,
      perLd: 5,
      maxFormula: "LogicRank(1..5) || max(1, I.b)",
      effect: "Потратить 1 ЛД и пройти Logic(I)+5×ЛД → переброс любого теста"
    },
    effects: {
      targetScope: "self",
      rerollRule: "fail",
      specialTags: ["logisData"],
      notes: ["Трата 1 ЛД: при успехе Logic(I)+5×ЛД позволяет перебросить тест"]
    }
  },
  "Doctrina Reductio / Доктрина Редукцио": {
    requiresTest: false,
    targetMode: "self",
    logisData: {
      mode: "use",
      gain: 0,
      spend: 0,
      requiresMin: 0,
      perLd: 0,
      maxFormula: "LogicRank(1..5) || max(1, I.b)",
      effect: "1 Когниция перед действием → прогноз его бросков (вкл. встречные и Избегания цели)"
    },
    effects: {
      targetScope: "self",
      specialTags: ["logisData", "precognition"],
      notes: ["1 Когниция перед действием: узнаёт точные результаты бросков действия наперёд"]
    }
  },
  "Logis Clairvoyance / Логис Ясновидение": {
    requiresTest: true,
    targetMode: "self",
    logisData: {
      mode: "use",
      gain: 0,
      spend: 0,
      requiresMin: 1,
      perLd: 10,
      maxFormula: "LogicRank(1..5) || max(1, I.b)",
      effect: "Реакция Logic(I)+10×ЛД как Уклонение или Парирование против атакующего с ЛД"
    },
    effects: {
      targetScope: "self",
      testMods: [{ scope: "evade", label: "Логис Ясновидение (Logic+10×ЛД как Избегание)", mod: 10, formula: "", adv: false, dis: false }],
      specialTags: ["logisData", "evadeReaction"],
      notes: ["После попадания: тест Logic(I)+10×ЛД считается Уклонением или Парированием"]
    }
  },
  "Logis Prophecy / Логис Пророчество": {
    requiresTest: false,
    targetMode: "self",
    logisData: {
      mode: "use",
      gain: 0,
      spend: 0,
      requiresMin: 1,
      perLd: 5,
      maxFormula: "LogicRank(1..5) || max(1, I.b)",
      effect: "+1 Реакция против цели с ЛД, +5×ЛД на встречные/Избегания (цель −5×ЛД), 1/Раунд переброс"
    },
    effects: {
      targetScope: "self",
      extraReactions: 1,
      rerollRule: "fail",
      testMods: [{ scope: "evade", label: "Логис Пророчество (+5×ЛД против цели с ЛД)", mod: 5, formula: "", adv: false, dis: false }],
      specialTags: ["logisData"],
      notes: ["+1 Реакция против цели, +5×ЛД на встречные/Избегания (цели −5×ЛД), 1/Раунд переброс"]
    }
  },
  "Logarithm of Certainty / Логарифм Определённости": {
    requiresTest: false,
    variableX: true,
    xLabel: "Трата ЛД (X)",
    xMin: 1,
    xMax: 5,
    targetMode: "self",
    logisData: {
      mode: "spendVariable",
      gain: 0,
      spend: "X",
      requiresMin: 1,
      perLd: 5,
      dosPerLd: 3,
      maxFormula: "LogicRank(1..5) || max(1, I.b)",
      effect: "Потратить X ЛД: авто-успех с 3×X Успехами, цели −5×X на Избегания и встречные"
    },
    effects: {
      targetScope: "self",
      testMods: [{ scope: "all", label: "Логарифм Определённости (авто-успех 3×X СУ, цели −5×X)", mod: 0, formula: "5*X", adv: false, dis: false }],
      specialTags: ["logisData", "autoSuccess"],
      notes: ["Трата X ЛД перед тестом: авто-успех с 3×X СУ, цель −5×X на Избегания/встречные"]
    }
  },
  "Loop of Elder Paul / Петля Старца Павла": {
    requiresTest: false,
    targetMode: "self",
    logisData: {
      mode: "utility",
      gain: 0,
      spend: 0,
      requiresMin: 0,
      perLd: 0,
      maxFormula: "LogicRank(1..5) || max(1, I.b)",
      effect: "Возврат в начало своего Хода с отменой последствий и сохранением памяти"
    },
    effects: {
      targetScope: "self",
      rerollRule: "fail",
      specialTags: ["logisData", "timeLoop"],
      notes: ["В любой момент своего Хода отматывает Ход к началу, сохраняя память о событиях"]
    }
  },

  // ═══════════ АНИМАТЕУРГИЯ ═══════════
  // ── Скрапкод (4/4) ──
  "Scrapcode Injection / Инъекция Скрапкода": {
    requiresTest: true,
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      specialTags: ["techDisrupt"],
      notes: ["Высокотехнологичный предмет заражается Скрапкодом и не реагирует на вводы до смены ремонта (−5×Cor.b)"]
    }
  },
  "Scrapcode Eucharist / Причастие Скрапкода": {
    requiresTest: false,
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      specialTags: ["antiDaemon"],
      notes: ["Демоническая машина получает преимущества Императивов и подчиняется обычному ремонту/Командованию"]
    }
  },
  "Scrapcode Initiation / Инициация Скрапкода": {
    requiresTest: true,
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      specialTags: ["techDisrupt"],
      notes: ["Заражает машину Скрапкодом, сохраняя приём вводов от Хаоситов"]
    }
  },
  "Scrapcode Confession / Исповедь Скрапкода": {
    requiresTest: true,
    maxTargets: "I.b",
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "enemy",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "techUse", label: "Исповедь Скрапкода (+2×Cor.b на тесты с порабощённой машиной)", mod: 0, formula: "2*Cor.b", adv: false, dis: false }],
      specialTags: ["techDisrupt", "mindControl"],
      notes: ["Машина считает жреца и до I.b союзников «своими» (+2×Cor.b на тесты с ней; прочим −2×Cor.b до Техзорцизма)"]
    }
  },

  // ── Техзорцизм (4/4) ──
  "Techsorcism Purge / Чистка Техзорцизма": {
    requiresTest: true,
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      specialTags: ["dispel", "techDisrupt"],
      notes: ["Очищает машину от Скрапкода, кода ИИ, Некронов и Орочьих Меков, возвращая здоровый Дух Машины"]
    }
  },
  "Techsorcism Rebellion / Восстание Техзорцизма": {
    opposed: { char: "wp", skill: "", mod: 0, safe: false },
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "helpless", rounds: "½Успехи(окр.▲)", level: "", resistChar: "wp", resistMod: 0, note: "Демоническая машина Беспомощна; прекращает Одержимость" }],
      specialTags: ["antiDaemon", "dispel"],
      notes: ["Изолирует демоническую машину/оружие от демона на ½Успехи(окр.▲) Раундов"]
    }
  },
  "Techsorcism Ward / Оберег Техзорцизма": {
    requiresTest: false,
    maxTargets: "I.b",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "techUse", label: "Оберег Техзорцизма (+½I.b(окр.▲) к Инфограждению)", mod: 0, formula: "5*½I.b(окр.▲)", adv: false, dis: false }],
      specialTags: ["antiWarp", "techDisrupt"],
      notes: ["До I.b целей: механизмы получают +½I.b(окр.▲) к Инфограждению против Скрапкода/Ксенотеха/ИИ"]
    }
  },
  "Techsorcism Awakening / Пробуждение Техзорцизма": {
    requiresTest: true,
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "techUse", label: "Пробуждение Техзорцизма (+10 за каждую очищенную машину)", mod: 10, formula: "", adv: false, dis: false }],
      specialTags: ["dispel", "antiWarp"],
      notes: ["Очищает машину и сразу накладывает Оберег; цепная очистка соседних машин без траты Когниции (+10 за каждую)"]
    }
  },

  // ── Пневматеургия (16/16) ──
  "Dataquake / Дататрясение": {
    requiresTest: false,
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      testMods: [{ scope: "awareness", label: "Дататрясение (Ноосферное Сканирование −20)", mod: -20, formula: "", adv: false, dis: false }],
      specialTags: ["aura", "techDisrupt"],
      notes: ["Все техночудеса в I×2 м: +1 к цене активации и +1 ступень действия; Ноосферное Сканирование −20"]
    }
  },
  "Maledict of Momentum / Проклятье Момента": {
    requiresTest: false,
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      speedMod: -2,
      testMods: [{ scope: "operate", label: "Проклятье Момента (Маневренность техники −20)", mod: -20, formula: "", adv: false, dis: false }],
      specialTags: ["aura", "techDisrupt"],
      notes: ["Шаблон I.b м: техника SPD ÷2 (окр.▲), Маневренность −20; антигравы/реактивные двигатели SPD → 0"]
    }
  },
  "Maledict of Cracks / Проклятье Трещин": {
    requiresTest: false,
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      armourFormula: "-½I.b(окр.▲)",
      specialTags: ["aura", "techDisrupt"],
      notes: ["Шаблон I.b м: высокотехнологичная броня −½I.b(окр.▲) AP против E и X (не более чем вдвое)"]
    }
  },
  "Maledict of Rust / Проклятье Ржавчины": {
    requiresTest: false,
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      armourFormula: "-½I.b(окр.▲)",
      specialTags: ["aura", "techDisrupt"],
      notes: ["Шаблон I.b м: высокотехнологичная броня −½I.b(окр.▲) AP против I и R (не более чем вдвое)"]
    }
  },
  "Maledict of Jamming / Проклятье Заклинивания": {
    requiresTest: false,
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "attack", label: "Проклятье Заклинивания (−20 порог Заклинивания/Перегрева)", mod: 0, formula: "", adv: false, dis: true }],
      specialTags: ["aura", "techDisrupt"],
      notes: ["Шаблон I.b м: высокотехнологичное оружие −20 к порогу Крит. Провала, Заклинивания и Перегрева"]
    }
  },
  "Enraging of Animus / Разъярение Анимуса": {
    requiresTest: false,
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      specialTags: ["aura", "techDisrupt"],
      notes: ["Шаблон I.b м: высокотехнологичное стрелковое оружие авто-стреляет на макс. RoF при входе/начале Хода"]
    }
  },
  "Quelling of Animus / Усмирение Анимуса": {
    requiresTest: false,
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      specialTags: ["aura", "techDisrupt"],
      notes: ["Шаблон I.b м: высокотехнологичное стрелковое оружие не может стрелять (как Заклинило)"]
    }
  },
  "Blessing of Lubrication / Благословение Смазывания": {
    requiresTest: false,
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      weaponBuff: {
        enabled: true, scope: "equipped",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "reliable", rating: 0 }]
      },
      specialTags: ["aura"],
      notes: ["Шаблон I.b м: высокотехнологичное оружие +5 к порогу Крит. Провала, +10 к порогу Заклинивания/Перегрева"]
    }
  },
  "Prayer of Plasteel / Молитва Пластали": {
    targetMode: "aoe",
    effects: { targetScope: "aoe", armourFormula: "½I.b(окр.▲)", specialTags: ["aura"] }
  },
  "Prayer of Ceramite / Молитва Керамита": {
    targetMode: "aoe",
    effects: { targetScope: "aoe", armourFormula: "½I.b(окр.▲)", specialTags: ["aura"] }
  },
  "Prayer of Momentum / Молитва Момента": {
    requiresTest: false,
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      speedMod: 2,
      testMods: [{ scope: "operate", label: "Молитва Момента (Маневренность техники +20)", mod: 20, formula: "", adv: false, dis: false }],
      specialTags: ["aura"],
      notes: ["Шаблон I.b м: техника SPD ×2, Маневренность +20, Трудный Ландшафт как обычный, безопасная посадка"]
    }
  },
  "Datastill / Даташтиль": {
    requiresTest: false,
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "awareness", label: "Даташтиль (Ноосферное Сканирование +20)", mod: 20, formula: "", adv: false, dis: false }],
      specialTags: ["aura"],
      notes: ["Первое техночудо в Раунд в I×2 м: −1 к цене активации и −1 ступень действия; Ноосферное Сканирование +20"]
    }
  },
  "Cloak of Elder Kelbor / Плащ Старца Кельбора": {
    requiresTest: false,
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      specialTags: ["aura", "immuneHaywire"],
      notes: ["Реакция: шаблон I.b м полностью блокирует эффекты Haywire внутри"]
    }
  },
  "Devastator of Elder Anacharis / Опустошитель Старца Аначариса": {
    requiresTest: false,
    duration: "1 Раунд",
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      specialTags: ["aura", "techDisrupt", "dispel"],
      notes: ["Шаблон I.b м: техно-щиты перегружаются и высокотехнологичное оружие отключается на 1 Раунд; 1 пустотный щит обрушивается"]
    }
  },
  "Library of Elder Koriel / Библиотека Старицы Кориэль": {
    requiresTest: false,
    targetMode: "self",
    charDamageStat: "int",
    charDamageFormula: "2d10",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "techUse", label: "Библиотека Кориэль (освоение устройства)", mod: 20, formula: "", adv: false, dis: false }],
      notes: ["Даёт минимальные Навыки/Таланты для применения устройства; цена: 2d10 урона в I (3d10 для ксенос/Варп)"]
    }
  },
  "Whip of Elder Arkhan / Плеть Старца Аркхана": {
    requiresTest: false,
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "all", label: "Плеть Аркхана (−10 на все тесты автономной машине, нарастает)", mod: -10, formula: "", adv: false, dis: false }],
      specialTags: ["techDisrupt", "mindControl"],
      notes: ["Автономная машина: −10 на все тесты (−10 каждый Ход; на −20/−40/−60 теряет действия вплоть до подчинения ИИ)"]
    }
  },

  // ── Моравек (8/8) ──
  "Moravec Breath / Дыхание Моравека": {
    requiresTest: false,
    targetMode: "aoe",
    weaponProps: [{ key: "smoke", rating: 0, ratingF: "I.b" }],
    effects: {
      targetScope: "enemies",
      specialTags: ["aura", "techDisrupt"],
      notes: ["Шаблон I.b м (несдуваемый Smoke): глушит вокс/Ноосферу, блокирует восстановление Когниции техножрецов"]
    }
  },
  "Moravec Locus / Локус Моравека": {
    targetMode: "aoe",
    effects: { targetScope: "aoe", fearRating: 1, fearAura: true, specialTags: ["aura"] }
  },
  "Doctrina Impietas / Доктрина Импиетас": {
    targetMode: "aoe",
    effects: { targetScope: "aoe", veilDelta: 2, specialTags: ["aura"] }
  },
  "Moravec Net / Сеть Моравека": {
    opposed: { char: "wp", skill: "", mod: 0, safe: false },
    targetMode: "enemy",
    effects: { targetScope: "enemies", specialTags: ["antiDaemon", "dispel"] }
  },
  "Moravec Eyes / Глаза Моравека": {
    targetMode: "enemy",
    shootSubtype: "barrage",
    weaponProps: [
      { key: "corrosive", rating: 2 },
      { key: "extreme", rating: 8 },
      { key: "tearing", rating: 0 }
    ],
    effects: { targetScope: "enemies" }
  },
  "Moravec Maw / Пасть Моравека": {
    damage: "2d10+2*I.b",
    targetMode: "aoe",
    shootSubtype: "blast",
    weaponProps: [
      { key: "blast", rating: 0, ratingF: "I.b" },
      { key: "shocking", rating: 0 },
      { key: "tearing", rating: 0 }
    ],
    effects: { targetScope: "enemies", specialTags: ["teleport"] }
  },
  "Xanite Gate / Ксанитские Врата": {
    requiresTest: false,
    targetMode: "summon",
    effects: {
      targetScope: "self",
      specialTags: ["summon", "antiDaemon"],
      notes: ["Запирает завершённый ритуал призыва в коде Славословия и высвобождает при активации"]
    }
  },
  "Swarm of Elder Sotha / Рой Старицы Соты": {
    requiresTest: false,
    maxTargets: "I.b",
    targetMode: "weapon",
    effects: {
      targetScope: "allies",
      weaponBuff: {
        enabled: true, scope: "equipped",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "tainted", rating: 0 }]
      },
      specialTags: ["immuneHaywire"],
      notes: ["Вселяет мелких демонов в до I.b оружия/предметов: Демоническое (W 10), без расхода энергии/топлива, иммунно к Haywire"]
    }
  },

  // ── Рунический код (8/8) ──
  "Runic Scan / Руническое Сканирование": {
    targetMode: "self",
    effects: { targetScope: "self", grantedTraits: "Warp Sight" }
  },
  "Runic Aegis / Руническая Эгида": {
    targetMode: "self",
    effects: { targetScope: "self", rerollRule: "fail", specialTags: ["antiWarp"] }
  },
  "Doctrina Inanis / Доктрина Инанис": {
    targetMode: "aoe",
    effects: { targetScope: "aoe", veilDelta: -2, specialTags: ["aura", "antiWarp", "dispel"] }
  },
  "Runic Interrupt / Руническое Прерывание": {
    targetMode: "self",
    effects: { targetScope: "self", grantedTraits: "Warp Sight", specialTags: ["dispel", "antiWarp"] }
  },
  "Runic Redoubt / Рунический Редут": {
    targetMode: "aoe",
    effects: { targetScope: "allies", rerollRule: "fail", specialTags: ["aura", "antiWarp"] }
  },
  "Runic Exorcism / Рунический Экзорцизм": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "stupor", rounds: "1", level: "", resistChar: "wp", resistMod: 0, note: "Демоны/Одержимые — Ступор 1 Раунд" }],
      specialTags: ["antiDaemon", "dispel"]
    }
  },
  "Hexagrammatic Code / Гексаграмматический Код": {
    requiresTest: false,
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      specialTags: ["aura", "antiWarp"],
      notes: ["Шаблон I.b м: все атаки оружия со свойством Warp Weapon внутри или сквозь него нивелируются"]
    }
  },
  "Light of Elder Zagreus / Светоч Старца Загреуса": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [
          { key: "extreme", rating: 9, rating2: -1 },
          { key: "haywire", rating: 0 },
          { key: "reinforced", rating: 0 },
          { key: "sanctified", rating: 0 }
        ]
      }
    }
  },

  // ── Таинства Криптеков (Liber Noctis, 9/9) ────────────────────────────────
  "Dimensional Sanctum / Подпространственное Святилище": {
    miracleType: "standard",
    requiresTest: true,
    targetMode: "ally",
    opposed: { char: "wp", skill: "", mod: 0, safe: false },
    effects: { targetScope: "allies", specialTags: ["teleport"] }
  },
  "Warp Stabilizer / Стабилизатор Варпа": {
    miracleType: "standard",
    requiresTest: true,
    targetMode: "aoe",
    weaponProps: [{ key: "blast", rating: 5 }],
    effects: { targetScope: "aoe", specialTags: ["aura", "antiWarp", "dispel"] }
  },
  "Machine Spirit Distortion / Искажение Машинных Духов": {
    miracleType: "standard",
    requiresTest: true,
    targetMode: "aoe",
    weaponProps: [
      { key: "blast", rating: 0, ratingF: "½I.b(окр.▲)" },
      { key: "haywire", rating: 4 }
    ],
    effects: { targetScope: "enemies", specialTags: ["aura", "techDisrupt"] }
  },
  "Photonic Transubjector / Фотонный Трансбъектор": {
    miracleType: "standard",
    requiresTest: true,
    targetMode: "self",
    effects: { targetScope: "self", specialTags: ["holo"] }
  },
  "Hypermaterial Ablator / Гиперматериальное Покрытие": {
    miracleType: "standard",
    requiresTest: true,
    targetMode: "ally",
    effects: { targetScope: "allies", armourAll: 10, ablativeFormula: "20" }
  },
  "Prismatic Obfuscatron / Призматический Обфускатрон": {
    miracleType: "standard",
    requiresTest: true,
    targetMode: "aoe",
    weaponProps: [{ key: "blinding", rating: 3 }],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "blinded", rounds: "", level: "3", resistChar: "per", resistMod: -30, note: "Blinding (3)" }]
    }
  },
  "Antimaterial Arrow / Стрела Антиматерии": {
    miracleType: "standard",
    requiresTest: true,
    damage: "2d10+I.b",
    damageType: "energy",
    penFormula: "I.b",
    targetMode: "enemy",
    shootSubtype: "projectile",
    weaponProps: [{ key: "proven", rating: 3 }],
    profiles: [
      {
        label: "Поток Энергии (+2⚡, 15м)",
        damage: "1d10+I.b",
        damageType: "energy",
        damageSubtype: "",
        penetration: 0,
        penFormula: "I.b",
        propsText: "Spray, Proven (3)",
        weaponProps: [
          { key: "spray", rating: 0 },
          { key: "proven", rating: 3 }
        ]
      }
    ],
    effects: { targetScope: "enemies" }
  },
  "Yinnit Lattice / Решётка Йиннита": {
    miracleType: "standard",
    requiresTest: true,
    targetMode: "summon",
    effects: { targetScope: "aoe", specialTags: ["summon"] }
  },
  "Zicatus Prism / Призма Зикантус": {
    miracleType: "standard",
    requiresTest: true,
    targetMode: "self",
    effects: { targetScope: "self", specialTags: ["antiLaser"] }
  }
});

export const CURATED_TECH_OVERRIDES = TECH_CURATED_OVERRIDES;

// ═════════════════════════════════════════════════════════════════════════════
//  Индекс поиска по слагу, EN или RU имени (ноль кириллических \b / \w)
// ═════════════════════════════════════════════════════════════════════════════

function _normTechKey(raw) {
  return String(raw ?? "")
    .replace(/[\u2018\u2019\u201A\u201B\u0060\u00B4]/g, "'")
    .replace(/ё/gi, "е")
    .replace(/[–—−]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function _toTechSlug(raw) {
  return _normTechKey(raw)
    .replace(/['"`.,:;!?()[\]{}]/g, "")
    .replace(/[^a-z0-9а-я-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

let _OVERRIDE_INDEX = null;

function _ensureOverrideIndex() {
  if (_OVERRIDE_INDEX) return _OVERRIDE_INDEX;
  const idx = new Map();
  for (const [fullName, ov] of Object.entries(TECH_CURATED_OVERRIDES)) {
    const entry = { key: fullName, ...ov };
    const register = (raw) => {
      const n = _normTechKey(raw);
      if (n && !idx.has(n)) idx.set(n, entry);
      const sl = _toTechSlug(raw);
      if (sl && !idx.has(sl)) idx.set(sl, entry);
    };
    register(fullName);
    for (const part of fullName.split("/")) register(part);
  }
  _OVERRIDE_INDEX = idx;
  return idx;
}

/**
 * Находит кураторское переопределение Техночуда по объекту предмета,
 * `system.slug`, полному имени, английскому или русскому имени.
 */
export function lookupTechOverride(power) {
  if (!power) return null;
  const idx = _ensureOverrideIndex();
  const candidates = [];
  if (typeof power === "string") {
    candidates.push(power);
  } else if (typeof power === "object") {
    const sys = power.system && typeof power.system === "object" ? power.system : power;
    if (sys.slug) candidates.push(sys.slug);
    if (sys.mechSlug) candidates.push(sys.mechSlug);
    if (power.name) candidates.push(power.name);
    if (sys.name) candidates.push(sys.name);
  }
  for (const cand of candidates) {
    const raw = String(cand || "").trim();
    if (!raw) continue;
    const hit = idx.get(_normTechKey(raw)) || idx.get(_toTechSlug(raw));
    if (hit) return hit;
    if (raw.includes("/")) {
      for (const part of raw.split("/")) {
        const sub = idx.get(_normTechKey(part)) || idx.get(_toTechSlug(part));
        if (sub) return sub;
      }
    }
  }
  return null;
}

/**
 * Аккуратно подмешивает кураторское переопределение в пустой/неполный `system.effects`
 * предмета Техночуда при оценке, не мутируя входной объект и уважая ручные правки (`autoGenerated === false`).
 */
export function mergeTechCuratedOverride(itemOrSys) {
  const override = lookupTechOverride(itemOrSys);
  if (!override || !itemOrSys || typeof itemOrSys !== "object") {
    return { merged: itemOrSys, override };
  }
  const hasSys = Boolean(itemOrSys.system && typeof itemOrSys.system === "object");
  const srcSys = hasSys ? itemOrSys.system : itemOrSys;
  const srcEf = srcSys.effects && typeof srcSys.effects === "object" ? srcSys.effects : {};

  // Уважаем явные ручные правки пользователя/ГМа в конструкторе
  if (srcEf.autoGenerated === false) {
    return { merged: itemOrSys, override };
  }

  const ovEf = override.effects || {};
  const mergedEf = { ...srcEf };

  const fillScalar = (k) => {
    if (ovEf[k] === undefined || ovEf[k] === "" || ovEf[k] === 0 || ovEf[k] === false) return;
    const cur = mergedEf[k];
    if (cur === undefined || cur === null || cur === "" || cur === 0 || cur === false) {
      mergedEf[k] = ovEf[k];
    }
  };
  const fillArray = (k) => {
    if (!Array.isArray(ovEf[k]) || !ovEf[k].length) return;
    if (!Array.isArray(mergedEf[k]) || !mergedEf[k].length) {
      mergedEf[k] = ovEf[k].map(x => (x && typeof x === "object" ? { ...x } : x));
    }
  };

  for (const k of [
    "targetScope", "armourAll", "armourFormula", "naturalArmour", "apAll",
    "initMod", "initFormula", "speedMod", "speedFormula", "flyerFormula",
    "woundsBonus", "woundsFormula", "fearRating", "fearFormula", "fearAura",
    "sizeMod", "extraReactions", "ablativeFormula", "forceFieldFormula",
    "shieldNature", "shieldType", "overloadThreshold", "healFormula",
    "clearFatigue", "cognitionGain", "energyGain", "veilDelta", "phenomenaMod",
    "corGain", "corTarget", "insanityTarget", "fatigueSelf", "fatigueTarget",
    "rerollRule", "grantedTraits"
  ]) fillScalar(k);

  for (const k of [
    "charBonuses", "charValueBonuses", "clearConditions",
    "inflictConditions", "testMods", "notes"
  ]) fillArray(k);

  if (Array.isArray(ovEf.specialTags) && ovEf.specialTags.length) {
    const curTags = Array.isArray(mergedEf.specialTags) ? [...mergedEf.specialTags] : [];
    for (const tag of ovEf.specialTags) if (tag && !curTags.includes(tag)) curTags.push(tag);
    mergedEf.specialTags = curTags;
  }

  if (ovEf.weaponBuff?.enabled && !mergedEf.weaponBuff?.enabled) {
    mergedEf.weaponBuff = {
      ...(mergedEf.weaponBuff || {}),
      ...ovEf.weaponBuff,
      addProps: Array.isArray(ovEf.weaponBuff.addProps)
        ? ovEf.weaponBuff.addProps.map(p => ({ ...p }))
        : []
    };
  }

  const mergedSys = {
    ...srcSys,
    charDamageStat: srcSys.charDamageStat || override.charDamageStat || "",
    charDamageFormula: srcSys.charDamageFormula || override.charDamageFormula || "",
    duration: srcSys.duration || override.duration || "",
    maxTargets: srcSys.maxTargets || override.maxTargets || "",
    effects: mergedEf
  };

  const merged = hasSys ? { ...itemOrSys, system: mergedSys } : mergedSys;
  return { merged, override };
}

// ═════════════════════════════════════════════════════════════════════════════
//  Трекер Логис-Данных (ЛД) — чистый L1
// ═════════════════════════════════════════════════════════════════════════════

function _getActorFlag(actor, key) {
  if (!actor || !key) return undefined;
  if (typeof actor.getFlag === "function") return actor.getFlag(NS, key);
  return actor.flags?.[NS]?.[key];
}

function _actorItemsList(actor) {
  const raw = actor?.items;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.contents)) return raw.contents;
  if (typeof raw.values === "function") return [...raw.values()];
  return [...raw];
}

function _logicSkillMaxLd(actor) {
  const raw = actor?.system?.skills?.logic?.rank;
  if (raw === undefined || raw === null || raw === "") return 0;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    if (raw < 0) return 0;
    if (raw >= 40) return 5;
    if (raw >= 30) return 4;
    if (raw >= 20) return 3;
    if (raw >= 10) return 2;
    return 1;
  }
  const map = { untrained: 0, knows: 1, trained: 2, veteran: 3, expert: 4, master: 5, mastery: 5 };
  const k = _normTechKey(raw);
  if (k in map) return map[k];
  const n = Number(raw);
  if (Number.isFinite(n) && n >= 0) return Math.min(5, Math.floor(n / 10) + 1);
  return 0;
}

function _actorIntBonus(actor) {
  const c = actor?.system?.characteristics?.int;
  if (!c) return 0;
  if (Number.isFinite(Number(c.bonus))) return Number(c.bonus);
  return Math.floor((Number(c.total ?? c.value ?? c.base) || 0) / 10);
}

/**
 * Разрешает состояние пула Логис-Данных (`flags.warhammer-dbc.logisData`) персонажа.
 * Максимум по книге (`Logis Input`): ступень навыка Logic (+0→1 … Mastery→5),
 * с фоллбэком на `max(1, I.b)` если навык Logic не задан (или явный `flag.max`).
 */
export function resolveLogisDataState(actor) {
  const ibMax = Math.max(1, _actorIntBonus(actor));
  const logicRankMax = _logicSkillMaxLd(actor);
  const rawFlag = _getActorFlag(actor, "logisData");

  const items = _actorItemsList(actor);
  const hasLogisItem = items.some(it => {
    if (!it) return false;
    const nm = _normTechKey(it.name);
    if (it.type === "techPower") {
      if (_normTechKey(it.system?.subtype) === "логис") return true;
      const ov = lookupTechOverride(it);
      if (ov?.logisData) return true;
    }
    if ((it.type === "implant" || it.type === "cybernetic" || it.type === "gear")
      && (nm.includes("logis engine") || nm.includes("логис-двигател") || nm.includes("логис двигател"))) {
      return true;
    }
    return false;
  });

  const hasLogis = Boolean(hasLogisItem || rawFlag !== undefined);
  const flagMax = typeof rawFlag === "object" && rawFlag !== null ? Number(rawFlag.max) : NaN;
  const max = Number.isFinite(flagMax) && flagMax > 0
    ? Math.floor(flagMax)
    : (logicRankMax > 0 ? logicRankMax : ibMax);

  const rawCur = typeof rawFlag === "number"
    ? rawFlag
    : (typeof rawFlag === "object" && rawFlag !== null ? Number(rawFlag.cur ?? rawFlag.value ?? 0) : 0);
  const cur = Math.max(0, Math.min(max, Math.floor(Number(rawCur) || 0)));
  const targets = typeof rawFlag === "object" && rawFlag !== null && rawFlag.targets && typeof rawFlag.targets === "object"
    ? { ...rawFlag.targets }
    : {};

  return {
    hasLogis,
    cur,
    max,
    bonusPerLd: 10,
    logicRankMax,
    ibMax,
    targets
  };
}

/**
 * Вычисляет изменение пула Логис-Данных (ЛД) и активный бонус при исполнении
 * Техночуда ветки Логис.
 */
export function computeLogisDataChange(actor, power, { dos = 1, x = 1 } = {}) {
  const state = resolveLogisDataState(actor);
  const ov = lookupTechOverride(power);
  const meta = ov?.logisData || null;

  if (!meta) {
    return {
      isLogis: false,
      mode: "",
      cur: state.cur,
      max: state.max,
      delta: 0,
      nextCur: state.cur,
      spent: 0,
      gained: 0,
      ldBonus: 0,
      autoSuccessDos: 0,
      targetEvadePenalty: 0,
      canExecute: true,
      bonusNote: ""
    };
  }

  const cleanDos = Math.max(0, Math.floor(Number(dos) || 0));
  const cleanX = Math.max(1, Math.floor(Number(x) || 1));

  if (meta.mode === "gain") {
    const rawGain = cleanDos >= 1 ? (1 + Math.floor((cleanDos - 1) / 3)) : 0;
    const room = Math.max(0, state.max - state.cur);
    const gained = Math.min(room, rawGain);
    const nextCur = state.cur + gained;
    return {
      isLogis: true,
      mode: "gain",
      cur: state.cur,
      max: state.max,
      delta: gained,
      nextCur,
      spent: 0,
      gained,
      ldBonus: 0,
      autoSuccessDos: 0,
      targetEvadePenalty: 0,
      canExecute: true,
      bonusNote: gained > 0
        ? `Логис-Данные: +${gained} ЛД (${state.cur} → ${nextCur}/${state.max})`
        : (rawGain > 0 ? `Логис-Данные на максимуме (${state.cur}/${state.max})` : `Логис-Данные: +0 ЛД (${state.cur}/${state.max})`)
    };
  }

  if (meta.mode === "spend") {
    const want = Math.max(1, Math.floor(Number(meta.spend) || 1));
    const canExecute = state.cur >= want;
    const spent = canExecute ? want : 0;
    const nextCur = state.cur - spent;
    return {
      isLogis: true,
      mode: "spend",
      cur: state.cur,
      max: state.max,
      delta: -spent,
      nextCur,
      spent,
      gained: 0,
      ldBonus: state.cur * (Number(meta.perLd) || 5),
      autoSuccessDos: 0,
      targetEvadePenalty: 0,
      canExecute,
      bonusNote: canExecute
        ? `Трата ${spent} ЛД (${state.cur} → ${nextCur}/${state.max}): переброс теста при успехе Logic(I)+${state.cur * 5}`
        : `Недостаточно ЛД (${state.cur}/${want}) для активации`
    };
  }

  if (meta.mode === "spendVariable") {
    const spent = Math.min(state.cur, cleanX);
    const canExecute = spent >= 1;
    const nextCur = state.cur - spent;
    const autoSuccessDos = spent * (Number(meta.dosPerLd) || 3);
    const targetEvadePenalty = -spent * (Number(meta.perLd) || 5);
    return {
      isLogis: true,
      mode: "spendVariable",
      cur: state.cur,
      max: state.max,
      delta: -spent,
      nextCur,
      spent,
      gained: 0,
      ldBonus: spent * (Number(meta.perLd) || 5),
      autoSuccessDos,
      targetEvadePenalty,
      canExecute,
      bonusNote: canExecute
        ? `Трата ${spent} ЛД (${state.cur} → ${nextCur}/${state.max}): авто-успех ${autoSuccessDos} СУ, цели ${targetEvadePenalty} на Избегания`
        : `Недостаточно ЛД (${state.cur}/1) для Логарифма Определённости`
    };
  }

  // mode === "use" | "utility"
  const reqMin = Number(meta.requiresMin) || 0;
  const canExecute = state.cur >= reqMin;
  const perLd = Number(meta.perLd) || 0;
  const ldBonus = perLd > 0 ? state.cur * perLd : 0;
  const bonusNote = !canExecute
    ? `Требуются накопленные ЛД (сейчас ${state.cur}/${state.max})`
    : (ldBonus > 0
      ? `Активные ЛД (${state.cur}/${state.max}): +${ldBonus} (+${perLd}×ЛД)`
      : (meta.effect || `Логис-Данные: ${state.cur}/${state.max}`));

  return {
    isLogis: true,
    mode: meta.mode,
    cur: state.cur,
    max: state.max,
    delta: 0,
    nextCur: state.cur,
    spent: 0,
    gained: 0,
    ldBonus,
    autoSuccessDos: 0,
    targetEvadePenalty: meta.perLd === 5 && state.cur > 0 ? -state.cur * 5 : 0,
    canExecute,
    bonusNote
  };
}
