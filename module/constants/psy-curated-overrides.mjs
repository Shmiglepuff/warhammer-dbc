// module/constants/psy-curated-overrides.mjs
// Кураторские точные переопределения для знаковых / сложных психосил.

export const PSY_CURATED_OVERRIDES = Object.freeze({
  "Might of Heroes / Мощь Героев": {
    duration: "PR Раундов",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charBonuses: [
        { stat: "s", value: 0, formula: "½PR(окр.▲)" },
        { stat: "t", value: 0, formula: "½PR(окр.▲)" }
      ]
    }
  },
  "Godkin / Богорождённый": {
    duration: "PR Раундов",
    targetMode: "self",
    effects: {
      targetScope: "self",
      charBonuses: [
        { stat: "s", value: 4, formula: "" },
        { stat: "t", value: 4, formula: "" },
        { stat: "ag", value: 4, formula: "" }
      ],
      ablativeFormula: "3*PR",
      grantedTraits: "Regeneration (10)",
      testMods: [
        { scope: "ws", label: "Богорождённый", mod: 30, formula: "", adv: false, dis: false },
        { scope: "bs", label: "Богорождённый", mod: 30, formula: "", adv: false, dis: false }
      ]
    }
  },
  "Daemonblood / Кровь Демонов": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      ablativeFormula: "3*PR",
      grantedTraits: "Daemonic (+½PR окр.▲)"
    }
  },
  "Umbral Form / Мрачная Форма": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      forceFieldFormula: "min(80,20+5*PR)"
    }
  },
  "Psychic Barrier / Психический Барьер": {
    duration: "PR Ходов",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      forceFieldFormula: "20+5*PR"
    }
  },
  "Halo of Lightning / Нимб Молний": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      forceFieldFormula: "20+5*PR"
    }
  },
  "Enveloping Darkness / Оплетающая Тьма": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      armourFormula: "PR",
      testMods: [{ scope: "stealth", label: "Оплетающая Тьма", mod: 0, formula: "2*PR", adv: false, dis: false }]
    }
  },
  "Daemon Speed / Демоническая Скорость": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      speedFormula: "PR",
      initFormula: "PR",
      extraReactions: 1
    }
  },
  "Quicksilver / Ртуть": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      speedFormula: "PR",
      initFormula: "PR",
      extraReactions: 1
    }
  },
  "Levitation / Левитация": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      flyerFormula: "W.b"
    }
  },
  "Riding Flame / Верхом на Пламени": {
    targetMode: "self",
    profiles: [
      { label: "Парные пистолеты пламени", damage: "1d10+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "PR", penetration: 0, propsText: "Flame" }
    ],
    effects: {
      targetScope: "self",
      flyerFormula: "2*PR",
      specialTags: ["immuneFlame"]
    }
  },
  "Dancing Sun / Танцующее Солнце": {
    profiles: [
      { label: "Аура жара (PR×1м)", damage: "1d10+2*PR", damageType: "energy", damageSubtype: "Fl", penFormula: "0", penetration: 0, propsText: "Blast (PR)" }
    ],
    effects: {
      targetScope: "aoe",
      specialTags: ["aura", "summon", "immuneFlame"]
    }
  },
  "Blazing Blade / Пылающий Клинок": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "equipped",
        damageMod: 0, damageFormula: "PR", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "energy", damageSubtype: "Fl",
        addProps: [{ key: "flame", rating: 0 }]
      }
    }
  },
  "Radiant / Сияющий": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "equipped",
        damageMod: 0, damageFormula: "PR", penMod: 0, penFormula: "PR", rangeMod: 0,
        damageType: "energy", damageSubtype: "Ls",
        addProps: [{ key: "powerField", rating: 0 }]
      }
    }
  },
  "Force Blade / Психосиловой Клинок": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "equipped",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "force", rating: 0 }]
      },
      testMods: [{ scope: "intimidate", label: "Психосиловой Клинок", mod: 10, formula: "", adv: false, dis: false }]
    }
  },
  "The Golden Son / Золотой Сын": {
    duration: "PR Раундов",
    targetMode: "self",
    effects: {
      targetScope: "self",
      charBonuses: [{ stat: "t", value: 2, formula: "" }],
      ablativeFormula: "PR",
      fearRating: 3,
      fearAura: true,
      grantedTraits: "Regeneration (3)"
    }
  },
  "Drakeskin / Драконья Кожа": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      armourFormula: "PR",
      specialTags: ["immuneFlame"]
    }
  },
  "Psysteel Armour / Псисталевая Броня": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      armourFormula: "PR"
    }
  },
  "Warpmetal Armour / Броня из Варпметалла": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      armourFormula: "PR"
    }
  },
  "Fortify Veil / Укрепить Вуаль": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      veilDelta: -1,
      phenomenaMod: -20,
      specialTags: ["dispel"]
    }
  },
  "Psychic Fortress / Психическая Крепость": {
    targetMode: "ally",
    maxTargets: "2*PR",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "fear", label: "Психическая Крепость (Мораль)", mod: 0, formula: "", adv: true, dis: false }]
    }
  },
  "Transhuman Dread / Трансчеловеческий Ужас": {
    targetMode: "ally",
    maxTargets: "2*PR",
    effects: {
      targetScope: "allies",
      fearAura: true,
      specialTags: ["aura"]
    }
  },
  "Ancestral Hand / Рука Предков": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "attack", label: "Длань Предков (Атака)", mod: 0, formula: "3*PR", adv: false, dis: false },
        { scope: "evade",  label: "Длань Предков (Избегание)", mod: 0, formula: "3*PR", adv: false, dis: false },
        { scope: "all",    label: "Длань Предков (прочие)", mod: 0, formula: "2*PR", adv: false, dis: false }
      ]
    }
  },
  "Celeritous Senses / Стремительные Чувства": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "evade", label: "Стремительные Чувства", mod: 0, formula: "5*PR", adv: false, dis: false },
        { scope: "per",   label: "Стремительные Чувства", mod: 0, formula: "5*PR", adv: false, dis: false }
      ]
    }
  },
  "Pain / Боль": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "per", label: "Боль (P)", mod: -40, formula: "", adv: false, dis: false },
        { scope: "int", label: "Боль (ментальные)", mod: -20, formula: "", adv: false, dis: false },
        { scope: "wp",  label: "Боль (ментальные)", mod: -20, formula: "", adv: false, dis: false }
      ]
    }
  },
  "Terrify / Ужас": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      fearFormula: "min(4,ceil(Успехи/2))",
      fearAura: true
    }
  },
  "Acquiescence / Уступчивость": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "stunned", rounds: "1", level: "", resistChar: "wp", resistMod: 0, note: "При 3+ Успехах — без сознания" }]
    }
  },
  "Flash / Вспышка": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "blinded", rounds: "1d5", level: "", resistChar: "ag", resistMod: 0, note: "Ослепление (Blinding)" }]
    }
  },
  "Misfortune / Несчастье": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      rerollRule: "pass",
      testMods: [{ scope: "all", label: "Неудача (переброс успехов)", mod: 0, formula: "", adv: false, dis: true }]
    }
  },
  "Luck / Удача": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      rerollRule: "fail",
      testMods: [{ scope: "all", label: "Удача (переброс провалов)", mod: 0, formula: "", adv: true, dis: false }]
    }
  },
  "Black Palm / Чёрная Длань": {
    targetMode: "enemy",
    effects: { targetScope: "enemies", rerollRule: "all10" }
  },
  "White Palm / Белая Длань": {
    targetMode: "ally",
    effects: { targetScope: "allies", rerollRule: "all1" }
  },
  "Isha's Touch / Прикосновение Иши (Синос-Иша)": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      healFormula: "3*PR",
      clearFatigue: "all",
      clearConditions: ["bleeding", "haemorrhaging", "burning", "poisoned", "stunned", "blinded", "deafened", "crippling"]
    }
  },
  "Flame Eater / Пожиратель Пламени": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      healFormula: "1d5+PR",
      specialTags: ["immuneFlame"]
    }
  },
  "Mercy of Asuryan / Милость Азуриана": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      clearConditions: ["bleeding", "crippling"]
    }
  },
  "Unburnt / Неопалимый": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      specialTags: ["immuneFlame"]
    }
  },
  "Lightning Rod / Громоотвод": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      specialTags: ["immuneElectric"]
    }
  },
  "Fiery Form / Огненная Форма": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      grantedTraits: "Stuff of Nightmares",
      specialTags: ["immuneFlame"]
    }
  },
  "Spontaneous Combustion / Самовозгорание": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      specialTags: ["unsoakable"],
      inflictConditions: [{ key: "burning", rounds: "", level: "1", resistChar: "ag", resistMod: 0, note: "Непоглощаемый урон E(Fl) и горение" }]
    }
  },
  "Wrath of Ages / Гнев Веков": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "pinned", rounds: "", level: "", resistChar: "wp", resistMod: -20, note: "Тест Подавление−20" }]
    }
  },
  "Blood Shards / Осколки Крови": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "bleeding", rounds: "", level: "1", resistChar: "t", resistMod: 10, note: "Пробившие броню: T+10 или Кровотечение" }]
    }
  },
  "Blood Strings / Кровавые Нити": {
    charDamageStat: "ag",
    charDamageFormula: "PR",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      charBonuses: [
        { stat: "s", value: 0, formula: "PR" },
        { stat: "t", value: 0, formula: "PR" },
        { stat: "ag", value: 0, formula: "PR" }
      ],
      specialTags: ["mindControl"]
    }
  },
  "Pangs of Misery / Уколы Страдания": {
    charDamageStat: "wp",
    charDamageFormula: "2d10",
    targetMode: "enemy",
    effects: { targetScope: "enemies" }
  },
  "Bloody Desiccation / Кровавое Иссушение": {
    charDamageStat: "t",
    charDamageFormula: "1d5+Успехи",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      healFormula: "1d5+Успехи"
    }
  },
  "World Spirit / Мировой Дух (Аштайнн)": {
    duration: "3 хода",
    charDamageStat: "wp",
    charDamageFormula: "1d10+5",
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      corGain: "1d10"
    }
  },
  "Might Of Titan / Могущество Титана": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      charBonuses: [{ stat: "s", value: 0, formula: "min(4,½PR(окр.▲))" }]
    }
  },
  "Psyphon / Псифон": {
    charDamageStat: "wp",
    charDamageFormula: "2d10",
    targetMode: "enemy",
    effects: {
      targetScope: "self",
      charBonuses: [{ stat: "wp", value: 1, formula: "" }]
    }
  },
  "Fatal Precognition / Роковое Предсказание": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      fearRating: 0,
      fearFormula: "",
      fearAura: false,
      specialTags: ["unsoakable"],
      testMods: [{ scope: "all", label: "Роковое Предсказание", mod: 0, formula: "-PR", adv: false, dis: false }],
      inflictConditions: [
        { key: "stupor", rounds: "Провалы", level: "", resistChar: "wp", resistMod: -30, note: "Добровольно впасть в Ступор на число Провалов (макс. PR) или нести штраф −PR и получать PR непоглощаемого X урона в Голову" },
        { key: "bleeding", rounds: "", level: "1", resistChar: "wp", resistMod: -30, note: "Кровоизлияние в мозг (органические цели)" }
      ]
    }
  }
});

export const CURATED_PSY_OVERRIDES = PSY_CURATED_OVERRIDES;
