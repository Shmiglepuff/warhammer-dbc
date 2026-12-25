// module/constants/psy-curated-wave8.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Волна 8 (Block 3A) — 172 кураторских боевых и тактических переопределения
//  психосил по 6 целевым дисциплинам:
//   • toadAstartes (70)
//   • sorcery (24)
//   • thaumaturgy (20)
//   • runesFateBattle (22)
//   • spiritSeer (18)
//   • divination (18)
//  Строго L1: ноль импортов вне module/constants/ (листовой файл).
//  Все ключи строго совпадают с PSYCHIC_POWERS_LIBRARY[i].name.
// ═════════════════════════════════════════════════════════════════════════════

export const PSY_CURATED_WAVE8_OVERRIDES = Object.freeze({
  // ═══════════════════════════════════════════════════════════════════════════
  // 1. toadAstartes — Книга Трона Revised, гл. V (62 силы)
  // ═══════════════════════════════════════════════════════════════════════════
  "The Avenger / Мститель": {
    targetMode: "enemy",
    profiles: [
      { label: "Мститель (огонь Легиона)", damage: "1d10+12+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "6", penetration: 6, propsText: "Blast (PR), Flame (1d10+PR), Linger (1d5)" },
      { label: "Мститель (против Хаоса)", damage: "1d10+12+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "6", penetration: 6, propsText: "Blast (PR), Flame (2d10+PR), Linger (5)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "burning", rounds: "1d5", level: "", resistChar: "ag", resistMod: 0, note: "Против Хаоса Linger (5) и Flame (2d10+PR)" }],
      specialTags: ["summon", "antiDaemon"]
    }
  },
  "Fear of the Darkness / Страх Темноты": {
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      fearRating: 2,
      grantedTraits: "",
      testMods: [{ scope: "fear", label: "Страх Темноты (против неопытных/слабовольных)", mod: -30, formula: "", adv: false, dis: false }],
      specialTags: ["antiDaemon", "antiXenos"]
    }
  },
  "Fury of the Ancients / Гнев Древних": {
    targetMode: "enemy",
    profiles: [
      { label: "Гнев Древних (конус пламени)", damage: "1d10+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "2*PR", penetration: 0, propsText: "Melta, Spray" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["antiDaemon"]
    }
  },
  "Might of the Ancients / Мощь Древних": {
    duration: "PR Раундов",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charBonuses: [{ stat: "ag", value: 2, formula: "" }],
      extraReactions: 1
    }
  },
  "Storm of the Emperor’s Wrath / Шторм Гнева Императора": {
    targetMode: "enemy",
    profiles: [
      { label: "Шторм Гнева Императора", damage: "2d10+2*PR", damageType: "blast", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Extreme (9), Tearing" }
    ],
    effects: {
      targetScope: "enemies",
      fatigueSelf: "T.b+W.b",
      inflictConditions: [{ key: "hallucinogenic", rounds: "", level: "7", resistChar: "wp", resistMod: 0, note: "Считается Страхом; результат 7 по таблице Hallucinogenic" }]
    }
  },
  "Hallucination / Галлюцинация": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "hallucinogenic", rounds: "1", level: "1", resistChar: "wp", resistMod: 0, note: "Незримый психообстрел галлюцинаций" }]
    }
  },
  "Mind Raid / Набег на Разум": {
    targetMode: "enemy",
    charDamageStat: "int",
    charDamageFormula: "1d3",
    effects: {
      targetScope: "enemies",
      specialTags: ["mindControl"]
    }
  },
  "The Shrouding / Покров": {
    targetMode: "enemy",
    maxTargets: "2*PR",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "bs", label: "Покров (нет Прицеливания, дистанция ≥ Дальней)", mod: -10, formula: "", adv: false, dis: true }],
      specialTags: ["invisibility"]
    }
  },
  "Temporal Corridor / Темпоральный Коридор": {
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      speedFormula: "A.b",
      extraReactions: 1,
      specialTags: ["time", "teleport", "summon"]
    }
  },
  "Tenebrous Curse / Проклятие Мрака": {
    duration: "1d3 Раунда",
    targetMode: "enemy",
    maxTargets: "½PR(окр.▼)",
    profiles: [
      { label: "Ожившая тень", damage: "1d10+PR", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      grantedTraits: "",
      inflictConditions: [{ key: "stupor", rounds: "1d3", level: "", resistChar: "wp", resistMod: -30, note: "Или тест T−20; при провале поднимается тень (PR×2 Ран)" }],
      specialTags: ["summon"]
    }
  },
  "Fury of Mars / Гнев Марса": {
    targetMode: "enemy",
    profiles: [
      { label: "Гнев Марса", damage: "1d10+4*PR", damageType: "energy", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Blast (PR), Haywire (PR)" },
      { label: "Гнев Марса (не почитающим Омниссию)", damage: "2d10+4*PR", damageType: "energy", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Blast (PR), Haywire (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["techDisrupt"]
    }
  },
  "Reforge / Перековка": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      armourFormula: "PR",
      testMods: [
        { scope: "techUse", label: "Перековка (ремонт машины)", mod: 0, formula: "5*PR", adv: false, dis: false }
      ],
      specialTags: ["techDisrupt"]
    }
  },
  "Machine Flense / Свежевание Машины": {
    targetMode: "enemy",
    profiles: [
      { label: "Свежевание Машины (пробитие брони)", damage: "½PR(окр.▲)d10+2*PR", damageType: "blast", damageSubtype: "Fr", penFormula: "4", penetration: 4, propsText: "Crippling (3), Tearing" },
      { label: "Свежевание Машины (Крит. эффект)", damage: "PRd10+3*PR", damageType: "blast", damageSubtype: "Fr", penFormula: "4", penetration: 4, propsText: "Crippling (3), Tearing" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["techDisrupt"]
    }
  },
  "Two Poles / Два Полюса": {
    duration: "PR Раундов",
    targetMode: "utility",
    effects: {
      targetScope: "target",
      testMods: [{ scope: "operate", label: "Сбитый Полюс (управление техникой)", mod: -30, formula: "", adv: false, dis: false }],
      specialTags: ["techDisrupt"]
    }
  },
  "Sanguine Boil / Кипение Крови Сангвиния": {
    targetMode: "enemy",
    profiles: [
      { label: "Кипение Крови Сангвиния", damage: "1d10+2*PR", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Warp Weapon" },
      { label: "Взрыв погибшей цели", damage: "2d10", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Blast (T.b)" }
    ],
    effects: {
      targetScope: "enemies",
      fearRating: 1,
      inflictConditions: [{ key: "bleeding", rounds: "", level: "1", resistChar: "t", resistMod: -10, note: "Неизбегаемое попадание при провале встречного T−10" }],
      specialTags: ["bloodSacrifice", "autoHit"]
    }
  },
  "The Blood Lance / Кровавое Копьё": {
    targetMode: "enemy",
    profiles: [
      { label: "Кровавое Копьё (навылет до ½PR целей)", damage: "PRd10", damageType: "rending", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Felling (4)" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["bloodSacrifice"]
    }
  },
  "The Sanguine Sword / Кровавый Меч": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "force",
        damageMod: 0, damageFormula: "min(10,PR)", penMod: 0, penFormula: "min(10,PR)", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: []
      },
      inflictConditions: [{ key: "bleeding", rounds: "", level: "1", resistChar: "t", resistMod: 20, note: "R-оружие вызывает Кровотечение при непоглощённом уроне" }],
      specialTags: ["bloodSacrifice"]
    }
  },
  "The Sanguine Visage / Кровавый Лик": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      fearRating: 2,
      fearAura: true,
      testMods: [{ scope: "fear", label: "Кровавый Лик (Мораль сынов IX Легиона)", mod: 0, formula: "min(20,3*PR)", adv: false, dis: false }],
      specialTags: ["bloodSacrifice", "aura"]
    }
  },
  "Wings of Sanguinius / Крылья Сангвиния": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      flyerFormula: "min(24,3*PR)",
      specialTags: ["bloodSacrifice"]
    }
  },
  "Shield of Sanguinius / Щит Сангвиния": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      ablativeFormula: "min(16,2*PR)",
      specialTags: ["bloodSacrifice"]
    }
  },
  "Unleash Rage / Высвободить Ярость": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charValueBonuses: [
        { stat: "ws", value: 20, formula: "" },
        { stat: "s",  value: 20, formula: "" },
        { stat: "t",  value: 20, formula: "" }
      ],
      fatigueSelf: "W.b",
      inflictConditions: [{ key: "frenzied", rounds: "", level: "", resistChar: "wp", resistMod: 10, note: "Управляемый Чёрный Гнев (×2 бонусы); при потере контроля W+10" }],
      specialTags: ["immuneFear"]
    }
  },
  "Engulfing Fear / Всепоглощающий Страх": {
    targetMode: "enemy",
    maxTargets: "2*PR",
    effects: {
      targetScope: "enemies",
      fearRating: 1,
      testMods: [{ scope: "fear", label: "Всепоглощающий Страх (против Подавления)", mod: 0, formula: "-2*PR", adv: false, dis: false }]
    }
  },
  "True Strike / Вещий Удар": {
    targetMode: "self",
    profiles: [
      { label: "Вещий Удар (по псайкеру)", damage: "2*PR", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "self",
      inflictConditions: [{ key: "stunned", rounds: "1", level: "", resistChar: "wp", resistMod: -20, note: "Второй тест W−20: запрет манифестации в след. Раунде" }],
      testMods: [{ scope: "interrogate", label: "Вещий Удар (Пытки)", mod: 0, formula: "min(20,3*PR)", adv: false, dis: false }],
      specialTags: ["unsoakable", "antiWarp"]
    }
  },
  "Mind Worm / Червь Разума": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "all", label: "Червь Разума (WS/BS/S/A/I/F)", mod: 0, formula: "max(-25,-3*Провалы)", adv: false, dis: false },
        { scope: "interrogate", label: "Червь Разума (допрос)", mod: 0, formula: "min(20,3*PR)", adv: false, dis: false }
      ],
      specialTags: ["mindControl"]
    }
  },
  "Aversion / Отвращение": {
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      fearRating: 2,
      testMods: [
        { scope: "attack", label: "Отвращение (атаки против псайкера)", mod: 0, formula: "max(-25,-3*PR)", adv: false, dis: false },
        { scope: "interrogate", label: "Отвращение (Пытки)", mod: 0, formula: "min(20,3*PR)", adv: false, dis: false }
      ]
    }
  },
  "Mask of Shadows / Маска Теней": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "deceive", label: "Маска Теней (допрос: штраф жертве)", mod: 0, formula: "max(-25,-3*PR)", adv: false, dis: false }],
      specialTags: ["immuneFear", "antiWarp"]
    }
  },
  "Weaken Resolves / Ослабление Воли": {
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      charValueBonuses: [{ stat: "wp", value: 0, formula: "max(-15,-2*PR)" }]
    }
  },
  "Tephination / Тефинирование": {
    targetMode: "enemy",
    charDamageStat: "wp",
    charDamageFormula: "1d10+PR",
    effects: {
      targetScope: "enemies",
      specialTags: ["mindControl"]
    }
  },
  "Ultimate Sacrifice / Абсолютная Жертва": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      charBonuses: [{ stat: "t", value: 2, formula: "" }],
      extraReactions: 1,
      specialTags: ["aura"]
    }
  },
  "Iron Inferno / Железный Ад": {
    targetMode: "aoe",
    profiles: [
      { label: "Раскалённая броня", damage: "1d10+4", damageType: "energy", damageSubtype: "Fl", penFormula: "0", penetration: 0, propsText: "" },
      { label: "Раскалённая балка (3 м)", damage: "1d10+6", damageType: "energy", damageSubtype: "Fl", penFormula: "2", penetration: 2, propsText: "Flame (1d5)" },
      { label: "Тяжёлая техника (5 м)", damage: "1d10+12", damageType: "energy", damageSubtype: "Fl", penFormula: "4", penetration: 4, propsText: "Flame" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["aura", "techDisrupt", "ignoreArmor"]
    }
  },
  "Into the Crucible / В Горнило": {
    targetMode: "summon",
    effects: {
      targetScope: "allies",
      grantedTraits: "Regeneration (min(3, ½бPR окр.▲))",
      testMods: [{ scope: "fear", label: "В Горнило (стрельба вызывает Подавление)", mod: 0, formula: "-2*PR", adv: false, dis: false }],
      specialTags: ["summon"]
    }
  },
  "Wave of Penance / Волна Покаяния": {
    targetMode: "aoe",
    profiles: [
      { label: "Волна Покаяния (вокруг псайкера)", damage: "1d10+2*PR", damageType: "rending", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Blast (2*PR), Shocking" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "stunned", rounds: "1", level: "", resistChar: "t", resistMod: -20, note: "Shocking от волны агонии" }]
    }
  },
  "Tectonic Purge / Тектоническая Очистка": {
    duration: "1d3 Раунда",
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "prone", rounds: "", level: "", resistChar: "s", resistMod: -30, note: "Отбрасывает на PR×2+Успехи м с уроном от падения; отключает маяки" }],
      specialTags: ["techDisrupt"]
    }
  },
  "Fortify / Укрепление": {
    targetMode: "summon",
    effects: {
      targetScope: "aoe",
      armourFormula: "min(16,2*PR)",
      fatigueSelf: "T.b+W.b",
      specialTags: ["summon"]
    }
  },
  "Betrayal of Flesh / Предательство Плоти": {
    targetMode: "enemy",
    profiles: [
      { label: "Предательство Плоти (конус 60°)", damage: "1d10+3*PR", damageType: "rending", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Felling (PR), Spray" }
    ],
    effects: {
      targetScope: "enemies",
      grantedTraits: "",
      inflictConditions: [{ key: "bleeding", rounds: "", level: "1", resistChar: "t", resistMod: -10, note: "Не действует на Daemonic, Machine, Stuff of Nightmares" }]
    }
  },
  "Punish the Weak / Наказывай Слабых": {
    targetMode: "aoe",
    profiles: [
      { label: "Наказывай Слабых", damage: "3d10+2*PR", damageType: "rending", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Blast (PR), Felling (PR), Linger (PR/1d10)" }
    ],
    effects: {
      targetScope: "aoe",
      specialTags: ["autoHit"]
    }
  },
  "Fury of Medusa / Гнев Медузы": {
    targetMode: "aoe",
    profiles: [
      { label: "Шторм Медузы", damage: "2d10+2*PR", damageType: "rending", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Blast (3*PR), Haywire (PR)" },
      { label: "Удар молнии Медузы", damage: "2d10+10", damageType: "energy", damageSubtype: "El", penFormula: "5", penetration: 5, propsText: "Arc (6/2d10+5), Blinding (0), Haywire (3), Shocking" }
    ],
    effects: {
      targetScope: "aoe",
      specialTags: ["techDisrupt"]
    }
  },
  "Blessing of the Machine God / Благословение Бога Машины": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      charValueBonuses: [{ stat: "s", value: 0, formula: "min(6,PR)" }],
      weaponBuff: {
        enabled: true, scope: "equipped",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "powerField", rating: 0 }, { key: "reinforced", rating: 0 }, { key: "proven", rating: 3 }]
      },
      specialTags: ["techDisrupt"]
    }
  },
  "Objuraction Mechanicum / Отвращение Механикум": {
    duration: "1 Раунд",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      charValueBonuses: [{ stat: "ag", value: -20, formula: "" }],
      speedMod: -1,
      specialTags: ["techDisrupt"]
    }
  },
  "Deus Ex Ferrum / Бог из Стали": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charBonuses: [
        { stat: "s",  value: 2, formula: "" },
        { stat: "t",  value: 2, formula: "" },
        { stat: "ag", value: 2, formula: "" }
      ],
      grantedTraits: "Undying, Regeneration (2)",
      fatigueSelf: "T.b+W.b"
    }
  },
  "Assimilation to the Symbol / Уподобление Символу": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      armourAll: -2,
      fearRating: 2,
      healFormula: "1d3",
      grantedTraits: "Deadly Natural Weapons (PR, Укус, Когти)",
      testMods: [{ scope: "athletics", label: "Уподобление Символу (Карабканье)", mod: 0, formula: "min(30,5*PR)", adv: false, dis: false }]
    }
  },
  "A Murder of Ravens / Стая Воронов": {
    duration: "PR Раундов",
    targetMode: "ally",
    maxTargets: "½PR(окр.▲)",
    effects: {
      targetScope: "allies",
      fearRating: 2,
      flyerFormula: "3*A.b",
      armourFormula: "½PR(окр.▲)",
      charBonuses: [
        { stat: "s",  value: 2, formula: "" },
        { stat: "t",  value: 2, formula: "" },
        { stat: "ag", value: 2, formula: "" }
      ],
      grantedTraits: "Dark Sight, Deadly Natural Weapons (PR, Укус, Когти)",
      testMods: [
        { scope: "stealth", label: "Стая Воронов (ночью)", mod: 20, formula: "", adv: false, dis: false },
        { scope: "athletics", label: "Стая Воронов (Карабканье)", mod: 0, formula: "min(30,5*PR)", adv: false, dis: false }
      ],
      fatigueSelf: "T.b+W.b"
    }
  },
  "Flaming Blast / Огненный Взрыв": {
    targetMode: "enemy",
    profiles: [
      { label: "Огненный Взрыв", damage: "1d10+3*PR", damageType: "energy", damageSubtype: "Fl", penFormula: "PR", penetration: 0, propsText: "Blast (PR), Blinding (2), Flame (1d10+PR)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "blinded", rounds: "2", level: "", resistChar: "ag", resistMod: 0, note: "Ослепление в радиусе Blast (PR×3)" }]
    }
  },
  "Fury of Nocturne / Гнев Ноктюрна": {
    targetMode: "enemy",
    profiles: [
      { label: "Гнев Ноктюрна", damage: "2d10+3*PR", damageType: "energy", damageSubtype: "Fl", penFormula: "PR", penetration: 0, propsText: "Blast (2*PR), Flame (2d10+PR), Linger (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "burning", rounds: "PR", level: "", resistChar: "ag", resistMod: 0, note: "Трудный Ландшафт (−20) из магмы" }]
    }
  },
  "Draconic Aspect / Драконий Аспект": {
    targetMode: "self",
    effects: {
      targetScope: "enemies",
      fearAura: true,
      testMods: [{ scope: "fear", label: "Драконий Аспект (Мораль врагов)", mod: 0, formula: "max(-20,-3*PR)", adv: false, dis: false }],
      specialTags: ["aura"]
    }
  },
  "Vulkan’s Anvil / Наковальня Вулкана": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      charValueBonuses: [
        { stat: "s",  value: 0, formula: "2*PR" },
        { stat: "ag", value: 0, formula: "-2*PR" }
      ],
      charBonuses: [{ stat: "t", value: 2, formula: "" }],
      ablativeFormula: "T.b",
      grantedTraits: "Auto-Stabilized, Sturdy"
    }
  },
  "Nocturne’s Fire / Пламя Ноктюрна": {
    targetMode: "aoe",
    profiles: [
      { label: "Пламя Ноктюрна", damage: "3d10+2*PR", damageType: "energy", damageSubtype: "Fl", penFormula: "min(16,2*PR)", penetration: 0, propsText: "Blast (2*бPR), Flame (2d10+PR), Linger (PR/1d10)" }
    ],
    effects: {
      targetScope: "aoe",
      specialTags: ["immuneFlame"]
    }
  },
  "Predict the Warp Tide / Предсказать Варп Отлив-Прилив": {
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      testMods: [{ scope: "psy", label: "Отлив-Прилив Варпа (±PR×2, макс. ±20)", mod: 0, formula: "min(20,2*PR)", adv: false, dis: false }],
      specialTags: ["aura"]
    }
  },
  "Pack of Wolves / Стая Волков": {
    targetMode: "enemy",
    profiles: [
      { label: "Стая Волков (ледяной конус)", damage: "1d10+3*PR", damageType: "rending", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Crippling (PR), Tearing, Spray" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "fatigued", rounds: "½PR(окр.▲)", level: "1", resistChar: "t", resistMod: 0, note: "Гипотермия при непоглощённом уроне" }]
    }
  },
  "Thunderclap / Громовой Хлопок": {
    targetMode: "aoe",
    profiles: [
      { label: "Громовой Хлопок", damage: "2d10+3*PR", damageType: "blast", damageSubtype: "", penFormula: "2*PR", penetration: 0, propsText: "Blast (PR), Wrecker (2)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "prone", rounds: "", level: "", resistChar: "s", resistMod: -20, note: "Отлетают на Успехи×0,5 м" }]
    }
  },
  "Jaws of the World Wolf / Пасть Мирового Волка": {
    targetMode: "enemy",
    profiles: [
      { label: "Пасть Мирового Волка", damage: "½PR(окр.▲)d10+2*PR", damageType: "blast", damageSubtype: "", penFormula: "min(16,2*PR)", penetration: 0, propsText: "Crippling (PR), Tearing" }
    ],
    effects: {
      targetScope: "enemies"
    }
  },
  "Instincts Awoken / Пробуждение Инстинктов": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charBonuses: [
        { stat: "s",  value: 2, formula: "" },
        { stat: "t",  value: 2, formula: "" },
        { stat: "ag", value: 2, formula: "" }
      ],
      grantedTraits: "Digitigrade (2), Deadly Natural Weapons (3, Когти, Укус)",
      testMods: [{ scope: "command", label: "Пробуждение Инстинктов (Command через W)", mod: 0, formula: "min(20,3*PR)", adv: false, dis: false }]
    }
  },
  "Telepathic Assault / Телепатическое Нападение": {
    targetMode: "weapon",
    charDamageStat: "wp",
    charDamageFormula: "PR",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "force",
        damageMod: 0, damageFormula: "тPR", penMod: 0, penFormula: "тPR", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: []
      },
      testMods: [{ scope: "psy", label: "Телепатическое Нападение (прочие психосилы)", mod: -10, formula: "", adv: false, dis: false }]
    }
  },
  "Formation of Macragge / Построение Макрагга": {
    targetMode: "ally",
    maxTargets: "2*F.b",
    effects: {
      targetScope: "allies",
      ablativeFormula: "PR",
      charValueBonuses: [
        { stat: "ws", value: 2, formula: "" },
        { stat: "bs", value: 2, formula: "" },
        { stat: "wp", value: 2, formula: "" }
      ],
      grantedTraits: "Sturdy"
    }
  },
  "Wreath of Ultramar / Венок Ультрамара": {
    duration: "1 Раунд",
    targetMode: "aoe",
    profiles: [
      { label: "Венок Ультрамара", damage: "2d10", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Blast (5*PR)" },
      { label: "Венок Ультрамара (Хаос/Демоны)", damage: "3d10", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Blast (5*PR)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "stupor", rounds: "1", level: "", resistChar: "wp", resistMod: -15, note: "Хаос/Демоны: 1d3 Раунда; Божественные дисциплины −30" }],
      testMods: [{ scope: "psy", label: "Венок Ультрамара (Божественные дисциплины Хаоса)", mod: -30, formula: "", adv: false, dis: false }],
      fatigueSelf: "T.b+W.b",
      specialTags: ["antiDaemon", "unsoakable"]
    }
  },
  "Storm-Weathered / Охваченные Бурей": {
    targetMode: "ally",
    maxTargets: "PR",
    profiles: [
      { label: "Ответный разряд бури", damage: "1d10+3*PR", damageType: "energy", damageSubtype: "El", penFormula: "4", penetration: 4, propsText: "Arc (6/2d10+PR), Blinding (0), Shocking" }
    ],
    effects: {
      targetScope: "allies",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "energy", damageSubtype: "El",
        addProps: [{ key: "arc", rating: 8 }, { key: "shocking", rating: 0 }]
      }
    }
  },
  "Tempest of Chogoris / Гроза Чогориса": {
    duration: "1 Раунд",
    targetMode: "enemy",
    profiles: [
      { label: "Гроза Чогориса (удар молнии)", damage: "2d10+2*PR", damageType: "energy", damageSubtype: "El", penFormula: "PR", penetration: 0, propsText: "Arc (7/2d10), Blast (1), Blinding (0), Shocking" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "deafened", rounds: "1", level: "", resistChar: "per", resistMod: 0, note: "Глухота за каждый нечётный Провал; Haywire (PR) в конце" }],
      specialTags: ["aura", "techDisrupt"]
    }
  },
  "Heart of the Khan / Сердце Хана": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      charBonuses: [{ stat: "ag", value: 3, formula: "" }],
      initMod: 10,
      grantedTraits: "Brutal Charge (+PR), Nimble (+6), Regeneration (3), Undying",
      testMods: [
        { scope: "ws", label: "Сердце Хана (Быстрая/Молниеносная атака)", mod: 20, formula: "", adv: false, dis: false },
        { scope: "command", label: "Сердце Хана (Белые Шрамы)", mod: 40, formula: "", adv: false, dis: false }
      ],
      rerollRule: "fail",
      fatigueSelf: "T.b+W.b"
    }
  },
  "Fires Of Covenant / Огни Завета": {
    targetMode: "enemy",
    profiles: [
      { label: "Огни Завета (конус освящённого пламени)", damage: "2d10+9+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "6", penetration: 6, propsText: "Blinding (1), Extreme (7), Flame (2d10+PR), Linger (1d5+PR), Sanctified, Spray" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["antiDaemon"]
    }
  },
  "Ghostly Bonds / Призрачные Узы": {
    targetMode: "aoe",
    profiles: [
      { label: "Выталкивание в Варп (Warp-Instability)", damage: "1d10", damageType: "blast", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies",
      speedFormula: "-PR",
      initFormula: "-PR",
      specialTags: ["aura", "antiDaemon", "unsoakable"]
    }
  },
  "Symphonic Strike / Симфонный Удар": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      extraReactions: 1,
      grantedTraits: "Dark Sight",
      testMods: [
        { scope: "per", label: "Симфонный Удар (Чувства)", mod: 0, formula: "2*PR", adv: false, dis: false },
        { scope: "awareness", label: "Симфонный Удар (Бдительность)", mod: 0, formula: "2*PR", adv: false, dis: false }
      ]
    }
  },
  "Warp Rift / Варп-Разрыв": {
    targetMode: "enemy",
    profiles: [
      { label: "Варп-Разрыв", damage: "3d10+PR", damageType: "energy", damageSubtype: "", penFormula: "2*PR", penetration: 0, propsText: "Blast (½PR(окр.▲)), Warp Weapon, Wrecker (½PR(окр.▲))" },
      { label: "Затягивание в разлом", damage: "1d10", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "prone", rounds: "", level: "", resistChar: "s", resistMod: -20, note: "Или W−20; гибель утягивает тело в Варп" }],
      specialTags: ["unsoakable", "techDisrupt"]
    }
  },
  "Heroic Sacrifice / Героическая Жертва": {
    duration: "W.b Раундов",
    targetMode: "self",
    effects: {
      targetScope: "self",
      grantedTraits: "Undying",
      testMods: [
        { scope: "attack", label: "Героическая Жертва", mod: 0, formula: "min(30,3*PR)", adv: false, dis: false },
        { scope: "evade",  label: "Героическая Жертва", mod: 0, formula: "min(30,3*PR)", adv: false, dis: false }
      ],
      specialTags: ["antiDaemon"]
    }
  },
  "Paladin Holocaust / Паладинское Всесожжение": {
    targetMode: "enemy",
    profiles: [
      { label: "Паладинское Всесожжение", damage: "2d10+3*PR", damageType: "energy", damageSubtype: "Fl", penFormula: "PR", penetration: 0, propsText: "Blast (2*PR), Blinding (PR), Flame (3d10+PR), Sanctified" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "blinded", rounds: "PR", level: "", resistChar: "ag", resistMod: 0, note: "Освящённое пламя Паладинов" }],
      specialTags: ["antiDaemon"]
    }
  },
  "Enduring Duty / Несокрушимость Долга": {
    duration: "min(6,PR) Раундов",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      healFormula: "PR",
      grantedTraits: "Undying, Regeneration (2)"
    }
  },
  "Immutability / Незыблемость": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      armourFormula: "min(6,PR)",
      grantedTraits: "Auto-Stabilized, Sturdy",
      inflictConditions: []
    }
  },
  "Flaying Blade / Свежующее Лезвие": {
    targetMode: "weapon",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      grantedTraits: "",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "razorSharp", rating: 0 }]
      }
    }
  },
  "Bloody Rage / Кровавая Ярость": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charBonuses: [
        { stat: "s", value: 2, formula: "" },
        { stat: "t", value: 2, formula: "" }
      ],
      healFormula: "T.b+PR",
      rerollRule: "damage",
      testMods: [{ scope: "attack", label: "Кровавая Ярость (по Кровоточащим)", mod: 0, formula: "", adv: true, dis: false }]
    }
  },
  "Unstoppable Boarding / Неостановимый Абордаж": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      armourFormula: "min(4,½PR(окр.▲))",
      forceFieldFormula: "min(35,5*PR)",
      shieldType: "deflector",
      testMods: [{ scope: "s", label: "Неостановимый Абордаж (против сбивания/сдвига)", mod: 0, formula: "min(25,3*PR)", adv: false, dis: false }]
    }
  },
  "Righteous of the God / Праведник Бога": {
    duration: "3 Раунда",
    targetMode: "self",
    profiles: [
      { label: "Аура Выжигания (13 м, Cor 20+)", damage: "Cor.b", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" },
      { label: "Кара по Демону (рукопашная)", damage: "3d10", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Sanctified" }
    ],
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "all",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "sanctified", rating: 0 }]
      },
      fatigueSelf: "T.b+W.b",
      specialTags: ["antiDaemon", "antiWarp", "unsoakable", "aura"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. sorcery — Колдовство (24 силы)
  // ═══════════════════════════════════════════════════════════════════════════
  "Doombolt / Снаряд Рока": {
    targetMode: "enemy",
    profiles: [
      { label: "Снаряд Рока", damage: "1d10+PR", damageType: "energy", damageSubtype: "", penFormula: "8", penetration: 8, propsText: "" }
    ],
    effects: {
      targetScope: "enemies"
    }
  },
  "Lashing / Хлестанье": {
    targetMode: "enemy",
    profiles: [
      { label: "Хлестанье", damage: "1d10+2*PR", damageType: "rending", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies"
    }
  },
  "Foul Cage / Проклятая Клеть": {
    targetMode: "enemy",
    profiles: [
      { label: "Захват Клетью (урон в конце Хода)", damage: "1d10+3", damageType: "rending", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Blast (PR), Snare (2), Crippling (½PR(окр.▲)), Tearing" }
    ],
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "dodge", label: "Проклятая Клеть (Уклонение при пересечении)", mod: -20, formula: "", adv: false, dis: false }],
      specialTags: ["dispel"]
    }
  },
  "Hex of Decrepitude / Проклятье Дряхлости": {
    duration: "1d5 Ходов",
    targetMode: "enemy",
    charDamageStat: "t",
    charDamageFormula: "1d10",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "int", label: "Проклятье Дряхлости (мудрость старости)", mod: 10, formula: "", adv: false, dis: false },
        { scope: "wp",  label: "Проклятье Дряхлости (мудрость старости)", mod: 10, formula: "", adv: false, dis: false }
      ]
    }
  },
  "Mark of Certain Doom / Метка Верной Гибели": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      extraReactions: 1,
      testMods: [
        { scope: "wp",  label: "Метка Верной Гибели", mod: -10, formula: "", adv: false, dis: false },
        { scope: "fel", label: "Метка Верной Гибели", mod: -10, formula: "", adv: false, dis: false }
      ],
      specialTags: ["dispel"]
    }
  },
  "Space Slip / Пространственное Скольжение": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      specialTags: ["teleport"]
    }
  },
  "Key To All Doors / Ключ от Всех Дверей": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      grantedTraits: "Phase"
    }
  },
  "Warptime / Искажение Времени": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      charBonuses: [
        { stat: "ws", value: 0, formula: "PR" },
        { stat: "bs", value: 0, formula: "PR" },
        { stat: "ag", value: 0, formula: "PR" }
      ],
      specialTags: ["time"]
    }
  },
  "Iron Bastion / Железный Бастион": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      forceFieldFormula: "100",
      shieldType: "dome",
      specialTags: ["dispel"]
    }
  },
  "Wings of Glory / Крылья Славы": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      flyerFormula: "2*PR"
    }
  },
  "Diabolic Strength / Дьявольская Сила": {
    duration: "1 Раунд",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      charBonuses: [{ stat: "s", value: 0, formula: "½PR(окр.▼)" }]
    }
  },
  "Gift of Chaos / Дар Хаоса": {
    targetMode: "enemy",
    profiles: [
      { label: "Дар Хаоса", damage: "1d10+2*Провалы", damageType: "rending", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "helpless", rounds: "", level: "", resistChar: "t", resistMod: 0, note: "Случайная Мутация (маловажные обращаются в Отродье)" }]
    }
  },
  "Pact of Flesh / Пакт Плоти": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      healFormula: "Cor.b",
      clearFatigue: "all",
      clearConditions: ["pinned", "burning"],
      specialTags: ["antiDaemon"]
    }
  },
  "Wind of Chaos / Ветер Хаоса": {
    targetMode: "enemy",
    profiles: [
      { label: "Ветер Хаоса", damage: "1d10+PR", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Tainted, Spray, Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies"
    }
  },
  "Abhorrent Ward / Отталкивающий Оберег": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      phenomenaMod: 20,
      testMods: [{ scope: "wp", label: "Отталкивающий Оберег (тест атакующего W−5×PR)", mod: 0, formula: "-5*PR", adv: false, dis: false }]
    }
  },
  "Dark Awakening / Тёмное Пробуждение": {
    duration: "½Cor.b(окр.▼) Раундов",
    targetMode: "self",
    effects: {
      targetScope: "self",
      specialTags: ["unsoakable"]
    }
  },
  "Butcher's Offering / Подношение Мясника": {
    duration: "1 Раунд",
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "all", label: "Подношение Мясника (награда за убийство)", mod: 10, formula: "", adv: false, dis: false }],
      grantedTraits: "Jaded, Nerves of Steel, Resistance (Fear)"
    }
  },
  "Host of Fiends / Хозяин Извергов": {
    duration: "PR Раундов",
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      corTarget: "1d5",
      testMods: [{ scope: "wp", label: "Хозяин Извергов (тесты W в ауре)", mod: 0, formula: "-2*PR", adv: false, dis: false }],
      specialTags: ["aura", "antiDaemon"]
    }
  },
  "Empyragheist / Эмпирагейст": {
    targetMode: "enemy",
    profiles: [
      { label: "Эмпирагейст (волна)", damage: "1d5+PR", damageType: "rending", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Concussive (-1), Spray, Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "stunned", rounds: "1", level: "", resistChar: "t", resistMod: -10, note: "Оглушение/убийство запускает повторную волну" }]
    }
  },
  "Infernal Claws / Инфернальные Когти": {
    targetMode: "enemy",
    profiles: [
      { label: "Инфернальные Когти (при Выжигании Души)", damage: "2d10", damageType: "rending", damageSubtype: "", penFormula: "½PR(окр.▲)", penetration: 0, propsText: "Contained, Extreme (9)" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["summon"]
    }
  },
  "Blade of Baleful Might / Клинок Гибельной Мощи": {
    duration: "1 Раунд",
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "force",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "powerField", rating: 0 }, { key: "tainted", rating: 0 }]
      },
      testMods: [{ scope: "intimidate", label: "Клинок Гибельной Мощи", mod: 10, formula: "", adv: false, dis: false }]
    }
  },
  "Warp Vortex / Варп-Вихрь": {
    targetMode: "aoe",
    profiles: [
      { label: "Варп-Вихрь (в начале Хода)", damage: "2d10", damageType: "impact", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Blast (PR)" }
    ],
    effects: {
      targetScope: "aoe",
      inflictConditions: [{ key: "prone", rounds: "", level: "", resistChar: "t", resistMod: 0, note: "Тянет 2 м к центру; стрельба сквозь зону −20" }],
      testMods: [{ scope: "bs", label: "Варп-Вихрь (стрельба сквозь зону)", mod: -20, formula: "", adv: false, dis: false }],
      specialTags: ["summon"]
    }
  },
  "Echo of Malice / Эхо Злобы": {
    duration: "1 Раунд",
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "all", label: "Эхо Злобы (враги в ауре, кроме T)", mod: 0, formula: "-2*PR", adv: false, dis: false }],
      specialTags: ["aura"]
    }
  },
  "Eruption / Извержение": {
    duration: "1 Раунд",
    targetMode: "enemy",
    profiles: [
      { label: "Извержение (столб пламени)", damage: "1d10+2*PR", damageType: "energy", damageSubtype: "Fl", penFormula: "0", penetration: 0, propsText: "Blast (1), Flame, Linger (1)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "burning", rounds: "1", level: "", resistChar: "ag", resistMod: 0, note: "Выталкивает из шаблона; столб стоит до след. Хода" }]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. thaumaturgy — Тауматургия (20 сил; Spark/Wisp/Stench не трогаем!)
  // ═══════════════════════════════════════════════════════════════════════════
  "Abjure the Vessel / Ограждение судна": {
    targetMode: "utility",
    effects: {
      targetScope: "self",
      specialTags: ["void", "dispel", "antiWarp"]
    }
  },
  "Astropathic Jamming / Астропатическое подавление": {
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      specialTags: ["void", "antiWarp", "aura"]
    }
  },
  "Seek the Peer / Поиск равных": {
    targetMode: "utility",
    effects: {
      targetScope: "target",
      specialTags: ["void", "divination"]
    }
  },
  "Repel / Отгонять": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      fearRating: 1,
      fearAura: true,
      specialTags: ["aura"]
    }
  },
  "Howl / Вопль": {
    duration: "1 Раунд",
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      testMods: [{ scope: "awareness", label: "Вопль (заглушает обычные звуки)", mod: -20, formula: "", adv: false, dis: false }],
      specialTags: ["aura"]
    }
  },
  "Wierding / Странность": {
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      specialTags: ["aura"]
    }
  },
  "Misericordia / Мизерикорд": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      specialTags: ["dispel", "antiWarp"]
    }
  },
  "Resist Possession / Сопротивление Одержимости": {
    targetMode: "self",
    charDamageStat: "wp",
    charDamageFormula: "1d10",
    effects: {
      targetScope: "self",
      specialTags: ["antiDaemon", "antiWarp", "dispel"]
    }
  },
  "Soul Shield / Щит Души": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      armourFormula: "PR",
      testMods: [{ scope: "wp", label: "Щит Души (против контроля разума/чувств)", mod: 0, formula: "5*PR", adv: false, dis: false }],
      specialTags: ["antiWarp", "mindControl"]
    }
  },
  "Sense Presence / Чутьё Присутствия": {
    targetMode: "aoe",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "psyniscience", label: "Чутьё Присутствия (души в ауре)", mod: 10, formula: "", adv: false, dis: false }],
      specialTags: ["aura", "antiDaemon", "antiXenos"]
    }
  },
  "Weave Reader / Чтец Плетения": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "psyniscience", label: "Чтец Плетения (распознавание психосил)", mod: 10, formula: "", adv: false, dis: false }],
      specialTags: ["divination"]
    }
  },
  "Warp-Hound / Варп-Гончая": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "psyniscience", label: "Варп-Гончая (выслеживание пси-следа)", mod: 10, formula: "", adv: false, dis: false }],
      specialTags: ["divination"]
    }
  },
  "Sense Potential / Чутьё Потенциала": {
    targetMode: "aoe",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "psyniscience", label: "Чутьё Потенциала (псайкеры/демоны/парии)", mod: 15, formula: "", adv: false, dis: false }],
      specialTags: ["aura", "antiDaemon", "divination"]
    }
  },
  "Reverse Weave / Обратное Плетение": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      specialTags: ["invisibility", "antiWarp"]
    }
  },
  "Smite / Сокрушение": {
    targetMode: "enemy",
    profiles: [
      { label: "Сокрушение", damage: "2d10+PR", damageType: "energy", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies"
    }
  },
  "Psychic Maelstrom / Психический Вихрь": {
    targetMode: "enemy",
    profiles: [
      { label: "Психический Вихрь (конус 30 м)", damage: "2d10+2*PR", damageType: "energy", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Spray" }
    ],
    effects: {
      targetScope: "enemies"
    }
  },
  "Mist Shroud / Саван Тумана": {
    targetMode: "aoe",
    maxTargets: "3*PR",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "stealth", label: "Саван Тумана (дым радиусом 2×PR м)", mod: 20, formula: "", adv: false, dis: false }],
      specialTags: ["summon", "invisibility"]
    }
  },
  "Missile Halt / Остановка Снаряда": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      specialTags: ["dispel"]
    }
  },
  "Blade Bonding / Связывание с Клинком": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "force",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: []
      },
      specialTags: ["forceFocus"]
    }
  },
  "Blade Weaver / Ткач Клинком": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      specialTags: ["dispel", "antiWarp", "forceFocus"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. runesFateBattle — Руны Судьбы / Битвы (22 силы)
  // ═══════════════════════════════════════════════════════════════════════════
  "Isha's Gift / Дар Иши": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      healFormula: "1d10+2*PR",
      clearConditions: ["bleeding", "crippling"]
    }
  },
  "Isha's Touch / Прикосновение Иши": {
    duration: "1 Раунд",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      clearConditions: ["bleeding", "haemorrhaging", "stunned", "poisoned", "blinded", "deafened", "burning", "hallucinogenic", "crippling"],
      inflictConditions: []
    }
  },
  "Isha’s Kindness / Доброта Иши": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      ablativeFormula: "3*PR",
      armourFormula: "PR"
    }
  },
  "Asuryan’s Strength / Сила Азуриана": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charBonuses: [{ stat: "s", value: 0, formula: "PR" }],
      rerollRule: "fail",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "reinforced", rating: 0 }]
      }
    }
  },
  "Asuryan’s Will / Воля Азуриана": {
    duration: "3 Хода",
    targetMode: "self",
    effects: {
      targetScope: "self",
      charBonuses: [{ stat: "wp", value: 0, formula: "PR" }],
      phenomenaMod: 10,
      testMods: [
        { scope: "wp",  label: "Воля Азуриана (соревновательные W)", mod: 0, formula: "3*W.b", adv: false, dis: false },
        { scope: "int", label: "Воля Азуриана (соревновательные I)", mod: 0, formula: "3*W.b", adv: false, dis: false }
      ]
    }
  },
  "Asuryan’s Sword / Меч Азуриана": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charBonuses: [{ stat: "ws", value: 0, formula: "PR" }],
      testMods: [{ scope: "ws", label: "Меч Азуриана (рукопашная схватка)", mod: 0, formula: "3*PR", adv: false, dis: false }]
    }
  },
  "Phoenix Power / Сила Феникса": {
    duration: "3 Хода",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      charBonuses: [
        { stat: "ag",  value: 0, formula: "PR" },
        { stat: "s",   value: 0, formula: "PR" },
        { stat: "per", value: 0, formula: "PR" }
      ],
      grantedTraits: "Deadly Natural Weapons (PR, Когти)",
      testMods: [{ scope: "ws", label: "Сила Феникса (Молниеносная Атака)", mod: 20, formula: "", adv: false, dis: false }],
      fatigueTarget: "1d10"
    }
  },
  "Wings of the Phoenix / Крылья Феникса": {
    targetMode: "ally",
    maxTargets: "PR",
    profiles: [
      { label: "Пикирующее приземление", damage: "1d10+2*PR", damageType: "energy", damageSubtype: "Fl", penFormula: "PR", penetration: 0, propsText: "Blast (1d10), Flame (2d10), Independent" }
    ],
    effects: {
      targetScope: "allies",
      flyerFormula: "2*(A.b+PR)",
      armourFormula: "PR",
      forceFieldFormula: "min(66,3*PR)",
      shieldType: "deflector",
      testMods: [{ scope: "operate", label: "Крылья Феникса (Aeronautica манёвры)", mod: 30, formula: "", adv: false, dis: false }],
      specialTags: ["immuneFlame"]
    }
  },
  "Devastating Rain / Опустошительный Дождь": {
    targetMode: "enemy",
    profiles: [
      { label: "Опустошительный Дождь (Пламя)", damage: "1d10+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "PR", penetration: 0, propsText: "Blast (3*(PR+Успехи)), Devastating (2*PR)" },
      { label: "Опустошительный Дождь (Кислота)", damage: "1d10+PR", damageType: "chemical", damageSubtype: "Tx", penFormula: "PR", penetration: 0, propsText: "Blast (3*(PR+Успехи)), Devastating (2*PR)" }
    ],
    effects: {
      targetScope: "enemies",
      fearRating: 2,
      fearAura: true
    }
  },
  "Devastating Touch / Опустошительное Касание": {
    targetMode: "enemy",
    profiles: [
      { label: "Опустошительное Касание", damage: "4d10+PR", damageType: "rending", damageSubtype: "", penFormula: "999", penetration: 999, propsText: "Shocking" }
    ],
    effects: {
      targetScope: "enemies",
      fearRating: 3,
      inflictConditions: [{ key: "stunned", rounds: "", level: "", resistChar: "t", resistMod: -10, note: "Паралич агонии; не опускает ниже 0 Ран" }],
      specialTags: ["ignoreArmor"]
    }
  },
  "Devastating Wounds / Опустошительные Раны": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      inflictConditions: [{ key: "helpless", rounds: "1", level: "", resistChar: "wp", resistMod: 0, note: "Экстрем. урон +½PR окр.▲; при крите враг W+0 или Беспомощен" }]
    }
  },
  "Devastating Skill / Опустошительное Мастерство": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charValueBonuses: [
        { stat: "ws", value: 0, formula: "2*PR" },
        { stat: "bs", value: 0, formula: "2*PR" }
      ],
      rerollRule: "all10"
    }
  },
  "Overdrive / Перегрузка": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "logic",   label: "Перегрузка (обучение/анализ)", mod: 0, formula: "5*PR", adv: false, dis: false },
        { scope: "techUse", label: "Перегрузка (технопользование)", mod: 0, formula: "5*PR", adv: false, dis: false },
        { scope: "trade",   label: "Перегрузка (ремесло/знания)", mod: 0, formula: "5*PR", adv: false, dis: false }
      ]
    }
  },
  "Hammer of Vaul / Молот Ваула": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "trade",   label: "Молот Ваула (крафт)", mod: 0, formula: "5*PR", adv: false, dis: false },
        { scope: "techUse", label: "Молот Ваула (крафт)", mod: 0, formula: "5*PR", adv: false, dis: false }
      ]
    }
  },
  "Death of Machines / Смерть Машин": {
    targetMode: "aoe",
    profiles: [
      { label: "Смерть Машин (импульс Haywire)", damage: "0", damageType: "energy", damageSubtype: "El", penFormula: "0", penetration: 0, propsText: "Haywire (3*PR)" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["aura", "techDisrupt"]
    }
  },
  "Claws of Kurnous / Когти Курноуса": {
    targetMode: "summon",
    maxTargets: "PR",
    profiles: [
      { label: "Ловушка Когти Курноуса", damage: "1d10+PR", damageType: "rending", damageSubtype: "", penFormula: "2*PR", penetration: 0, propsText: "Crippling (PR), Felling (½PR(окр.▲))" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["summon", "autoHit"]
    }
  },
  "Kurnous Nets / Сети Курноуса": {
    targetMode: "summon",
    maxTargets: "PR",
    profiles: [
      { label: "Сети Курноуса (Snare)", damage: "1d5+T.b", damageType: "impact", damageSubtype: "", penFormula: "2*PR", penetration: 0, propsText: "Snare (PR)" },
      { label: "Сети Курноуса (Monofilament)", damage: "1d5+T.b", damageType: "rending", damageSubtype: "", penFormula: "2*PR", penetration: 0, propsText: "Monofilament" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["summon", "autoHit"]
    }
  },
  "Kurnous Darts / Дротики Курноуса": {
    targetMode: "enemy",
    profiles: [
      { label: "Дротики Курноуса", damage: "1d5+PR+2*T.b", damageType: "rending", damageSubtype: "", penFormula: "2*PR", penetration: 0, propsText: "Toxic (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "poisoned", rounds: "", level: "PR", resistChar: "t", resistMod: 0, note: "Яд действует даже на демонов и машины; вместо смерти — паралич" }],
      specialTags: ["antiDaemon", "techDisrupt"]
    }
  },
  "Kurnous Camouflage / Камуфляж Курноуса": {
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "stealth", label: "Камуфляж Курноуса (купол тишины)", mod: 30, formula: "", adv: true, dis: false }],
      specialTags: ["aura", "invisibility"]
    }
  },
  "Phoenix's Speed / Скорость Феникса": {
    duration: "PR Раундов",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      initFormula: "PR",
      speedFormula: "PR",
      extraReactions: 1,
      grantedTraits: ""
    }
  },
  "Unprecedented Power / Невиданная Сила": {
    duration: "PR Раундов",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charValueBonuses: [{ stat: "s", value: 0, formula: "3*PR" }],
      charBonuses: [{ stat: "s", value: 0, formula: "PR" }],
      testMods: [{ scope: "athletics", label: "Невиданная Сила", mod: 0, formula: "5*PR", adv: false, dis: false }]
    }
  },
  "Labyrinth of Consciousness / Лабиринт Сознания": {
    targetMode: "ally",
    maxTargets: "PR",
    profiles: [
      { label: "Обратный удар Лабиринта", damage: "1d5+Провалы", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "wp", label: "Лабиринт Сознания (против телепатии)", mod: 20, formula: "", adv: false, dis: false }],
      inflictConditions: [{ key: "helpless", rounds: "Провалы+3", level: "", resistChar: "wp", resistMod: -30, note: "При 5+ Провалах разум вражеского псайкера запирается" }],
      specialTags: ["unsoakable", "antiWarp"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. spiritSeer — Духовидец (18 сил; Wisdom of Asuryan / Remove the Chain сохраняют тесты!)
  // ═══════════════════════════════════════════════════════════════════════════
  "Leramtainn / Язык Душ": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "command", label: "Язык Душ (телепатия с конструктами ×10×PR)", mod: 10, formula: "", adv: false, dis: false }],
      specialTags: ["mindControl"]
    }
  },
  "Instant Recovery / Моментальное Восстановление": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      healFormula: "PR",
      specialTags: ["techDisrupt"]
    }
  },
  "Arsenal / Арсенал (Аэльдари)": {
    targetMode: "weapon",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "attack", label: "Встроенное оружие Призрачного Воина (×3 боезапас)", mod: 18, formula: "", adv: false, dis: false }]
    }
  },
  "Spirit Mark / Метка Духа": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      grantedTraits: "Touched by the Fate (½PR окр.▼)"
    }
  },
  "Guide's Order / Приказ Направляющего": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "command", label: "Приказ Направляющего (−1 ОД на команды конструктам)", mod: 10, formula: "", adv: false, dis: false }]
    }
  },
  "Restraining Bonds / Удерживающие Узы": {
    targetMode: "self",
    effects: {
      targetScope: "allies",
      clearConditions: ["unconscious", "helpless", "stupor", "stunned"],
      inflictConditions: []
    }
  },
  "Chain Armour / Броня Цепей": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      armourFormula: "½PR(окр.▲)",
      testMods: [{ scope: "evade", label: "Броня Цепей (штраф за участника цепи)", mod: 0, formula: "-PR", adv: false, dis: false }]
    }
  },
  "Chained Together / Скованные Одной Цепью": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charValueBonuses: [
        { stat: "ws", value: 0, formula: "5*PR" },
        { stat: "bs", value: 0, formula: "5*PR" }
      ]
    }
  },
  "Remove the Chain / Сорвать Цепь": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      charValueBonuses: [
        { stat: "s",  value: 0, formula: "5*PR" },
        { stat: "t",  value: 0, formula: "5*PR" },
        { stat: "ag", value: 0, formula: "5*PR" }
      ],
      extraReactions: 1,
      corTarget: "2",
      testMods: [{ scope: "all", label: "Сорвать Цепь (1 тест в Раунд)", mod: 0, formula: "", adv: true, dis: false }]
    }
  },
  "Sharpness / Острота": {
    targetMode: "weapon",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "PR", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "eldarRazorSharp", rating: 0 }]
      }
    }
  },
  "Crushing / Дробление": {
    targetMode: "weapon",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "2*PR", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "concussive", rating: 0, ratingF: "floor(PR/3)" }]
      }
    }
  },
  "Piercing / Пронзание": {
    targetMode: "weapon",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "duelingWeapon", rating: 0 }, { key: "eldarPrecise", rating: 0 }, { key: "stepByStep", rating: 0 }]
      }
    }
  },
  "Protection / Защита": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      armourFormula: "2*PR"
    }
  },
  "Evasion / Избегание": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      extraReactions: 1,
      testMods: [{ scope: "dodge", label: "Избегание (Грань конструктов)", mod: 0, formula: "3*PR", adv: false, dis: false }]
    }
  },
  "Parry / Парирование": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      extraReactions: 1,
      testMods: [{ scope: "parry", label: "Парирование (Грань конструктов)", mod: 0, formula: "3*PR", adv: false, dis: false }]
    }
  },
  "Resistance / Сопротивление": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      inflictConditions: [],
      testMods: [
        { scope: "t",  label: "Сопротивление (Холод/Жар/Яд/Оглуш./Ослеп.)", mod: 0, formula: "10*PR", adv: false, dis: false },
        { scope: "wp", label: "Сопротивление (против психосил)", mod: 0, formula: "2*PR", adv: false, dis: false }
      ]
    }
  },
  "Persistency / Настойчивость": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "wp", label: "Настойчивость (Реакция снижения урона на 2×СУ+2×PR)", mod: 30, formula: "", adv: false, dis: false }]
    }
  },
  "Grace of Isha / Благодать Иши": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      healFormula: "½PR(окр.▲)",
      specialTags: ["techDisrupt"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. divination — Прорицание (18 сил; Personal Augury не трогаем!)
  // ═══════════════════════════════════════════════════════════════════════════
  "Divining the Way / Прорицание пути": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "operate", label: "Прорицание пути (+1d5 СУ к манёвру корабля)", mod: 10, formula: "", adv: false, dis: false }],
      specialTags: ["divination", "void"]
    }
  },
  "Taking the Shot / Рассчитанный выстрел": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "bs", label: "Рассчитанный выстрел (стрельба корабля, макс. +30)", mod: 0, formula: "min(30,10*Успехи)", adv: false, dis: false }],
      specialTags: ["divination", "void"]
    }
  },
  "Premonition / Предчувствие": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "attack", label: "Предчувствие (штраф вражеским атакам по кораблю)", mod: -10, formula: "", adv: false, dis: false }],
      specialTags: ["divination", "void"]
    }
  },
  "Precognition / Предвиденье": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "evade", label: "Предвиденье", mod: 0, formula: "2*PR", adv: false, dis: false }],
      specialTags: ["divination"]
    }
  },
  "Precognitive Dodge / Прекогнитивное Уклонение": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "evade", label: "Прекогнитивное Уклонение (Реакция после попадания)", mod: 0, formula: "", adv: true, dis: false }],
      specialTags: ["divination"]
    }
  },
  "Doom Strike / Роковой Удар": {
    duration: "1 Раунд",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "evade", label: "Роковой Удар (штраф цели на Избегание)", mod: 0, formula: "-3*PR", adv: false, dis: false }],
      specialTags: ["divination"]
    }
  },
  "Shieldbreaker / Щитобой": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      specialTags: ["divination", "dispel"]
    }
  },
  "Probability Cloud / Облако Вероятностей": {
    duration: "½PR(окр.▲) Раундов",
    targetMode: "self",
    effects: {
      targetScope: "self",
      fatigueSelf: "1",
      testMods: [{ scope: "all", label: "Облако Вероятностей (все тесты кроме психотестов)", mod: 0, formula: "3*PR", adv: false, dis: false }],
      specialTags: ["divination", "dispel"]
    }
  },
  "Harbinger / Предвестник": {
    duration: "2*PR Ходов",
    targetMode: "self",
    effects: {
      targetScope: "self",
      extraReactions: 1,
      fatigueSelf: "1d5",
      specialTags: ["divination"]
    }
  },
  "Preternatural Awareness / Сверхъестественное Чутьё": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      charBonuses: [{ stat: "per", value: 0, formula: "PR" }],
      initFormula: "Успехи",
      specialTags: ["divination"]
    }
  },
  "True Sight / Истинное Зрение": {
    targetMode: "aoe",
    effects: {
      targetScope: "self",
      grantedTraits: "Dark Sight",
      testMods: [{ scope: "awareness", label: "Истинное Зрение (круговой обзор сквозь стены)", mod: 20, formula: "", adv: false, dis: false }],
      specialTags: ["divination", "aura"]
    }
  },
  "Astral Projection / Астральная Проекция": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      grantedTraits: "Incorporeal",
      armourFormula: "PR",
      speedFormula: "10*W.b",
      inflictConditions: [{ key: "helpless", rounds: "", level: "", resistChar: "", resistMod: 0, note: "Физическое тело парализовано на время проекции" }],
      specialTags: ["divination"]
    }
  },
  "Perfect Timing / Идеальное Время": {
    targetMode: "ally",
    maxTargets: "2*PR",
    effects: {
      targetScope: "allies",
      specialTags: ["divination", "ignoreArmor"]
    }
  },
  "Vigilance / Бдительность": {
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      extraReactions: 1,
      testMods: [
        { scope: "command", label: "Бдительность (передача Реакции)", mod: 0, formula: "5*PR", adv: false, dis: false },
        { scope: "evade",   label: "Бдительность (Избегание союзника)", mod: 0, formula: "2*PR", adv: false, dis: false }
      ],
      specialTags: ["divination", "aura"]
    }
  },
  "Achilles Heel / Ахиллесова Пята": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      specialTags: ["divination", "autoHit"]
    }
  },
  "Guardian of Fate / Страж Судьбы": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      specialTags: ["divination", "dispel", "antiWarp"]
    }
  },
  "Favour / Благосклонность": {
    duration: "PR Раундов",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      rerollRule: "fail",
      initFormula: "½PR(окр.▼)",
      testMods: [{ scope: "all", label: "Благосклонность (Усиление за ОБ/ОС)", mod: 0, formula: "2*PR", adv: false, dis: false }],
      specialTags: ["divination"]
    }
  },
  "Fall of the Mighty / Падение Могучих": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      specialTags: ["divination", "aura", "dispel"]
    }
  }
});
