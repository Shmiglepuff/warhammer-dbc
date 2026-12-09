// module/constants/tech-curated-overrides.mjs
// Кураторские точные переопределения для знаковых / сложных Техночудес и Таинств Криптеков.

export const TECH_CURATED_OVERRIDES = Object.freeze({
  "Voltagheist Shield / Вольтагейст Щит": {
    requiresTest: false,
    targetMode: "self",
    effects: {
      targetScope: "self",
      forceFieldFormula: "½I(окр.▲)+10",
      shieldNature: "technological"
    }
  },
  "Voltagheist Chapel / Вольтагейст Капелла": {
    requiresTest: true,
    targetMode: "ally",
    duration: "1 Раунд",
    effects: {
      targetScope: "allies",
      forceFieldFormula: "½I(окр.▲)+10",
      shieldNature: "technological"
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
      specialTags: ["autoHit"]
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
    effects: { targetScope: "self", specialTags: ["holo"] }
  },
  "Holographic Sacrament / Голографическое Таинство": {
    targetMode: "self",
    effects: { targetScope: "self", specialTags: ["invisibility", "holo"] }
  },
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
  "Fulgurite Core / Фульгуритовое Ядро": {
    requiresTest: false,
    effects: {
      targetScope: "self",
      energyGain: "1",
      specialTags: ["immuneElectric"]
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
  "Ferric Commandment / Феррическая Заповедь": {
    targetMode: "self",
    effects: { targetScope: "self", grantedTraits: "Multiple Arms (+2)" }
  },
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
  "Rite of Silent Renunciation / Обряд Молчаливого Отречения": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      fearRating: 3,
      fearAura: true
    }
  },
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
    effects: { targetScope: "self" }
  },
  "Rite of Pure Thought / Обряд Чистого Разума": {
    targetMode: "self",
    effects: { targetScope: "self", grantedTraits: "Fearless", specialTags: ["immuneFear"] }
  },
  "Rite of Machine's Clarity / Обряд Машинной Ясности": {
    targetMode: "self",
    effects: { targetScope: "self", grantedTraits: "Blunted (0), Fearless", specialTags: ["immuneFear", "antiWarp"] }
  },
  "Psalm of the Iron Spider / Псалом Железного Паука": {
    targetMode: "self",
    effects: { targetScope: "self", grantedTraits: "Crawler, Quadruped (2), Sturdy" }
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
  "Psalm of Miraculous Healing / Псалом Чудесного Исцеления": {
    requiresTest: true,
    targetMode: "ally",
    effects: { targetScope: "allies", healFormula: "Успехи" }
  },
  "Psalm of the Unseen Fortress / Псалом Незримой Крепости": {
    requiresTest: true,
    targetMode: "self",
    effects: { targetScope: "self", ablativeFormula: "2*Успехи" }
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
    effects: { targetScope: "self" }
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
  "Vox Omniscience / Вокс Всеведенье": {
    requiresTest: true,
    variableX: true,
    xLabel: "Когниция (X)",
    xMin: 1,
    xMax: 10,
    cognitionCostFormula: "X",
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "utility",
    effects: { targetScope: "target" }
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
    effects: { targetScope: "target" }
  },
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
    effects: { targetScope: "self" }
  },
  "Info Parry / Инфо Парирование": {
    requiresTest: true,
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "enemy",
    effects: { targetScope: "enemies", specialTags: ["dispel"] }
  },
  "Info Leech / Инфо Пиявка": {
    requiresTest: false,
    effects: { targetScope: "self", cognitionGain: "1" }
  },
  "Prayer of Compensation / Молитва Компенсации": {
    requiresTest: true,
    targetMode: "ally",
    effects: { targetScope: "allies", healFormula: "Успехи" }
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
    effects: { targetScope: "self" }
  },
  "Numerica Curse / Нумерика Проклятье": {
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    duration: "½I.b(окр.▲) Раундов",
    targetMode: "enemy",
    effects: { targetScope: "enemies", specialTags: ["techDisrupt"] }
  },
  "Numerica Dominion / Нумерика Владычество": {
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "enemy",
    effects: { targetScope: "enemies", specialTags: ["techDisrupt"] }
  },
  "Numerica Subjugation / Нумерика Покорение": {
    opposed: { char: "int", skill: "techUse", mod: 0, safe: false },
    targetMode: "enemy",
    effects: { targetScope: "enemies", specialTags: ["mindControl", "techDisrupt"] }
  },
  "Doctrina Praxis / Доктрина Праксис": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      extraReactions: 1,
      testMods: [{ scope: "evade", label: "Доктрина Праксис", mod: 0, formula: "", adv: true, dis: false }]
    }
  },
  "Logis Prophecy / Логис Пророчество": {
    requiresTest: false,
    targetMode: "self",
    effects: { targetScope: "self", extraReactions: 1 }
  },
  "Logarithm of Certainty / Логарифм Определённости": {
    requiresTest: false,
    targetMode: "self",
    effects: { targetScope: "self" }
  },
  "Techsorcism Rebellion / Восстание Техзорцизма": {
    opposed: { char: "wp", skill: "", mod: 0, safe: false },
    targetMode: "enemy",
    effects: { targetScope: "enemies", specialTags: ["antiDaemon", "dispel"] }
  },
  "Prayer of Plasteel / Молитва Пластали": {
    targetMode: "aoe",
    effects: { targetScope: "aoe", armourFormula: "½I.b(окр.▲)", specialTags: ["aura"] }
  },
  "Prayer of Ceramite / Молитва Керамита": {
    targetMode: "aoe",
    effects: { targetScope: "aoe", armourFormula: "½I.b(окр.▲)", specialTags: ["aura"] }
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

  // ── Таинства Криптеков (Liber Noctis) ─────────────────────────────────────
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
