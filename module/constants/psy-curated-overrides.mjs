// module/constants/psy-curated-overrides.mjs
// Кураторские точные переопределения для знаковых / сложных психосил.

import { PSY_CURATED_WAVE8_OVERRIDES } from "./psy-curated-wave8.mjs";
import { PSY_CURATED_WAVE9_AELDARI } from "./psy-curated-wave9-aeldari.mjs";
import { PSY_CURATED_WAVE9_CHAOS_ELEM } from "./psy-curated-wave9-chaos-elem.mjs";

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
  },

  // ── Wave 1A: toadAstartes (Книга Трона Revised, гл. V) ───────────────────
  "Soul Sight / Видение Душ": {
    targetMode: "ally",
    maxTargets: "2*PR",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "awareness", label: "Видение Душ (обнаружение и преследование)", mod: 30, formula: "", adv: false, dis: false }],
      specialTags: ["divination"]
    }
  },
  "Machine Curse / Проклятие Машины": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "attack", label: "Проклятие Машины (избирательные атаки по системам)", mod: 20, formula: "", adv: false, dis: false }],
      specialTags: ["techDisrupt", "ignoreArmor"]
    }
  },
  "Aspect of Stone / Аспект Камня": {
    targetMode: "self",
    profiles: [
      { label: "Аспект Камня (+1d10 к безоружной атаке)", damage: "1d10", damageType: "impact", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "self",
      charBonuses: [{ stat: "t", value: 0, formula: "min(4,½PR(окр.▲))" }]
    }
  },
  "Stonebane / Камнебийца": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "ws", label: "Камнебийца (удар молотом)", mod: 30, formula: "", adv: false, dis: false }],
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "force", rating: 0 }, { key: "wrecker", rating: 0, ratingF: "PR" }]
      }
    }
  },
  "Curse of the Raven / Проклятие Ворона": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "attack", label: "Проклятие Ворона (атаки в сочленения)", mod: 20, formula: "", adv: false, dis: false }],
      weaponBuff: {
        enabled: true, scope: "all",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "min(6,PR)", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: []
      }
    }
  },
  "Burning Hands / Горящие Руки": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "energy", damageSubtype: "Fl",
        addProps: [{ key: "blinding", rating: 1 }, { key: "flame", rating: 0, ratingF: "2d10+PR" }]
      }
    }
  },
  "Heat of Furnace / Жар Печи": {
    targetMode: "self",
    profiles: [
      { label: "Жар Печи (аура PR м, A−20)", damage: "1d10+2*PR", damageType: "energy", damageSubtype: "Fl", penFormula: "4", penetration: 4, propsText: "Flame (1d10+PR), Spray" }
    ],
    effects: {
      targetScope: "self",
      grantedTraits: "Deadly Natural Weapons (PR)",
      specialTags: ["immuneFlame", "aura"],
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "energy", damageSubtype: "Fl",
        addProps: [{ key: "blinding", rating: 3 }, { key: "flame", rating: 0, ratingF: "2d10+2*PR" }]
      }
    }
  },
  "A Smack on the Back / Хлопок по Спине": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "2*PR", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "blast", damageSubtype: "",
        addProps: []
      }
    }
  },
  "Fenris’s Frosts / Холода Фенриса": {
    targetMode: "weapon",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "2*PR", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: []
      },
      testMods: [{ scope: "ag", label: "Холода Фенриса (против Flame)", mod: 30, formula: "", adv: false, dis: false }]
    }
  },
  "Empyric Amplification / Эмпирическое Усиление": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      weaponBuff: {
        enabled: true, scope: "force",
        damageMod: 0, damageFormula: "PR", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: []
      }
    }
  },
  "Inescapable Pursuit / Неизбежная Погоня": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      speedFormula: "½PR(окр.▲)"
    }
  },
  "Warp Shaping / Варп-Формообразование": {
    targetMode: "aoe",
    variants: [
      { label: "Укрепление (бастион AP PR×2, макс. 16)", testMod: 0, note: "Стена до PR×2×3 м, AP PR×2 (макс. 16)" },
      { label: "Формирование (предмет до R2 Good.Q)", testMod: 0, note: "Временный предмет до R2, Good.Q" }
    ],
    effects: {
      targetScope: "aoe",
      armourFormula: "min(16,2*PR)",
      specialTags: ["summon"]
    }
  },
  "Premorphic Resonance / Преморфный Резонанс": {
    duration: "1 Раунд",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "all", label: "Преморфный Резонанс (следующий тест)", mod: 0, formula: "min(30,4*PR)", adv: false, dis: false }],
      specialTags: ["divination"]
    }
  },
  "Razor Blades / Лезвия Бритвы": {
    targetMode: "weapon",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "tearing", rating: 0 }, { key: "reinforced", rating: 0 }]
      }
    }
  },
  "Void Hammer / Молот Пустоты": {
    targetMode: "enemy",
    profiles: [
      { label: "Молот Пустоты (автопопадание)", damage: "2d10+3*PR", damageType: "impact", damageSubtype: "Cr", penFormula: "PR", penetration: 0, propsText: "Blast (S.b), Wrecker (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["autoHit"],
      inflictConditions: [{ key: "prone", rounds: "", level: "", resistChar: "s", resistMod: -20, note: "Отбрасывание на PR м" }]
    }
  },
  "Raptor’s Legs / Ноги Рапторов": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      grantedTraits: "Deadly Natural Weapons (PR), Digitigrade (PR)"
    }
  },
  "Hunting / Охота": {
    duration: "3 Раунда",
    targetMode: "ally",
    maxTargets: "min(5,½PR(окр.▲))",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "stealth", label: "Охота (невидимость)", mod: 30, formula: "", adv: false, dis: false }],
      specialTags: ["invisibility"]
    }
  },
  "Bone Breaker / Сокрушение Костей": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "extreme", rating: 0, ratingF: "max(7,min(10,13-PR))" }]
      }
    }
  },
  "Take And Break / Взять и Сломать": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "crunch", rating: 0 }, { key: "extreme", rating: 9, rating2: -1 }]
      }
    }
  },
  "Hammer Of Man / Молот Человека": {
    targetMode: "aoe",
    profiles: [
      { label: "Молот Человека (ксеносы в ауре)", damage: "min(2*PR,2*Провалы)", damageType: "energy", damageSubtype: "", penFormula: "4", penetration: 4, propsText: "Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["aura", "antiXenos", "autoHit"],
      testMods: [{ scope: "all", label: "Молот Человека (ксеносы)", mod: 0, formula: "max(-15,-2*Провалы)", adv: false, dis: false }]
    }
  },
  "Screaming Eagles / Кричащие Орлы": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "bs", label: "Кричащие Орлы (сумеречное облако)", mod: -10, formula: "", adv: false, dis: false },
        { scope: "per", label: "Кричащие Орлы (проверки зрения)", mod: -10, formula: "", adv: false, dis: false }
      ],
      inflictConditions: [{ key: "stupor", rounds: "1d3", level: "", resistChar: "wp", resistMod: 0, note: "В конце Хода тест W+0 для выхода" }]
    }
  },
  "Word Of The Codex Astartes / Слово Кодекса Астартес": {
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      clearFatigue: "1",
      clearConditions: ["stupor"],
      testMods: [{ scope: "wp", label: "Слово Кодекса (сопротивление психосилам)", mod: 0, formula: "min(25,5*PR)", adv: false, dis: false }],
      specialTags: ["aura"]
    }
  },
  "An Oath For An Oath / Клятва за Клятву": {
    targetMode: "ally",
    maxTargets: "PR+1",
    variants: [
      { label: "Клятва Честного Боя (+20 WS, без стрельбы)", testMod: 0, note: "+20 к тестам WS; запрет стрелкового/метательного оружия" },
      { label: "Клятва Охотника (+20 BS, без ближн. оружия)", testMod: 0, note: "+20 к тестам BS; запрет рукопашного оружия" },
      { label: "Клятва Неостановимого (Fearless, +2 Раны)", testMod: 0, note: "Fearless и +2 Раны; запрет отступать" },
      { label: "Клятва Гордости (+20 Страх, иммун. Подавление)", testMod: 0, note: "+20 против Страха, иммунитет к Подавлению, −1 Крит./Экстр. урон" },
      { label: "Клятва Глашатая (+PR Инициатива)", testMod: 0, note: "+PR к Инициативе; запрет скрытности" },
      { label: "Клятва Непоколебимой Веры (+10 T и W)", testMod: 0, note: "+10 к тестам T и W; порог Усталости T.b+W.b+PR" }
    ],
    effects: {
      targetScope: "allies",
      charValueBonuses: [],
      testMods: []
    }
  },

  // ── Wave 1A: runesFateBattle (Руны Судьбы и Битвы Аэльдари) ──────────────
  "Isha's Grace / Милость Иши": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      clearConditions: ["poisoned"]
    }
  },
  "Asuryan’s Wrath / Гнев Азуриана": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      rerollRule: "fail",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 1, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: []
      }
    }
  },
  "Double Fortune / Двукратная Фортуна": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      rerollRule: "fail"
    }
  },
  "Hide The Presence / Скрыть Присутствие": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "stealth", label: "Скрыть Присутствие (невидимость)", mod: 20, formula: "", adv: false, dis: false }],
      specialTags: ["invisibility"]
    }
  },
  "Dragon Scales / Чешуя Дракона": {
    duration: "PR Раундов",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      armourFormula: "PR",
      grantedTraits: "Natural Armour (+PR)",
      specialTags: ["immuneFlame"]
    }
  },
  "Hunter's Resilience / Стойкость Охотника": {
    duration: "PR Раундов",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      clearFatigue: "all",
      grantedTraits: "Immunity (Fatigue, Vacuum, Weather)"
    }
  },
  "Ancient Fearlessness / Древнее Бесстрашие": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "fear", label: "Древнее Бесстрашие", mod: 0, formula: "10*floor(Успехи/2)", adv: false, dis: false }],
      specialTags: ["immuneFear"]
    }
  },
  "Psychic Resistance / Психическое Сопротивление": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      rerollRule: "fail",
      testMods: [{ scope: "wp", label: "Психическое Сопротивление (против психосил)", mod: 0, formula: "5*PR", adv: false, dis: false }],
      specialTags: ["antiWarp"]
    }
  },
  "Fortress of the Soul / Крепость Души": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      grantedTraits: "Крепость Души (PR)",
      specialTags: ["antiWarp", "dispel"]
    }
  },

  // ── Wave 1A: spiritSeer (Провидец Духа) ──────────────────────────────────
  "Call to Battle / Воззвание к Битве": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charValueBonuses: [
        { stat: "ws", value: 0, formula: "3*PR" },
        { stat: "bs", value: 0, formula: "3*PR" },
        { stat: "ag", value: 0, formula: "3*PR" },
        { stat: "s", value: 0, formula: "3*PR" }
      ],
      extraReactions: 1,
      grantedTraits: "Regeneration (+3)",
      testMods: [{ scope: "wp", label: "Воззвание к Битве (против Варпа)", mod: -30, formula: "", adv: false, dis: false }]
    }
  },
  "Geirfarath / Быстрое Сотворение": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "trade", label: "Быстрое Сотворение (Крафт)", mod: 0, formula: "5*PR", adv: false, dis: false },
        { scope: "psy", label: "Быстрое Сотворение (Провидец Духа)", mod: 0, formula: "3*PR", adv: false, dis: false }
      ]
    }
  },
  "False Soul / Ложная Душа": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      charValueBonuses: [{ stat: "wp", value: 0, formula: "5*бPR" }]
    }
  },
  "Fighting / Борьба": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "ws", label: "Борьба (Захват/Борьба)", mod: 0, formula: "3*PR", adv: false, dis: false },
        { scope: "s", label: "Борьба (Захват/Борьба)", mod: 0, formula: "3*PR", adv: false, dis: false }
      ]
    }
  },
  "Defence / Оборона": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      grantedTraits: "Blade Shield, Баланс 2"
    }
  },
  "Deceive / Обман": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "ws", label: "Обман (Финт / Давление)", mod: 0, formula: "3*PR", adv: false, dis: false }]
    }
  },
  "Absorbing / Поглощение": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charBonuses: [{ stat: "t", value: 0, formula: "PR" }]
    }
  },
  "Wings of the Falcon / Крылья Сокола": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      speedFormula: "PR",
      testMods: [{ scope: "operate", label: "Крылья Сокола (Манёвренность)", mod: 0, formula: "2*PR", adv: false, dis: false }]
    }
  },
  "Vaul's Resistance / Стойкость Ваула": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      armourFormula: "PR"
    }
  },
  "Khaine's Wrath / Гнев Кхейна": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      weaponBuff: {
        enabled: true, scope: "all",
        damageMod: 0, damageFormula: "PR", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: []
      }
    }
  },

  // ── Wave 1A: soulWard (Духовная Опека — Книга Пустоты) ───────────────────
  "Heresy’s Price / Цена ереси": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      charValueBonuses: [
        { stat: "ws", value: 0, formula: "max(-30,-3*PR)" },
        { stat: "bs", value: 0, formula: "max(-30,-3*PR)" }
      ],
      testMods: [{ scope: "dodge", label: "Цена ереси (Уклонение)", mod: 0, formula: "max(-30,-3*PR)", adv: false, dis: false }]
    }
  },
  "Call of Faith / Призыв веры": {
    duration: "1 Раунд",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      grantedTraits: "Игнорирование Критических эффектов"
    }
  },

  // ── Wave 1A: toadHiveMind (Коллективный Разум Тиранид) ───────────────────
  "Leech Essence / Эссенция Пиявки": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      healFormula: "W.b",
      specialTags: ["aura"]
    }
  },
  "Null Zone / Нуль Зона (Жаба)": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "psy", label: "Нуль Зона (Тень в Варпе)", mod: 0, formula: "-25-PR-W.b", adv: false, dis: false }],
      specialTags: ["aura", "antiWarp"]
    }
  },
  "Aura Of Torment / Аура Мучения": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "stunned", rounds: "1", level: "", resistChar: "wp", resistMod: 10, note: "Потеря действия/реакции при провале W+10" }],
      specialTags: ["aura"]
    }
  },
  "Synaptic Pulse / Синаптический Импульс": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "command", label: "Синаптический Импульс", mod: 0, formula: "3*PR", adv: false, dis: false }],
      specialTags: ["aura"]
    }
  },
  "Psychostatic Disruption / Психостатическое Нарушение": {
    targetMode: "aoe",
    profiles: [
      { label: "Психостатическое Нарушение (по Machine)", damage: "0", damageType: "energy", damageSubtype: "El", penFormula: "0", penetration: 0, propsText: "Haywire (0, 1d10+PR)" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["aura", "techDisrupt"]
    }
  },

  // ── Wave 1A: toadWaaagh (ВАААГХ! Орков) ──────────────────────────────────
  "Da Jump / Прыжок": {
    targetMode: "ally",
    maxTargets: "5*PR",
    effects: {
      targetScope: "allies",
      specialTags: ["teleport"],
      inflictConditions: [{ key: "blinded", rounds: "1", level: "", resistChar: "ag", resistMod: 0, note: "Вспышка Blast (PR×3), Blinding (0) при выходе" }]
    }
  },
  "‘Ere We Go! / А Вот И Мы!": {
    targetMode: "ally",
    maxTargets: "3*PR",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "s", label: "А Вот И Мы! (Напролом)", mod: 0, formula: "5*PR", adv: false, dis: false }]
    }
  },
  "Fists Of Gork / Кулаки Горки": {
    targetMode: "weapon",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      grantedTraits: "Unarmed Warrior, Unarmed Master",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "PR", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "concussive", rating: -1 }, { key: "force", rating: 0 }, { key: "mighty", rating: 0 }]
      }
    }
  },

  // ── Wave 1A: chronomancy (Хрономантия) ───────────────────────────────────
  "Stasis / Стазис": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "helpless", rounds: "", level: "", resistChar: "", resistMod: 0, note: "Заключение в Стазис (радиус −2м/ход)" }],
      specialTags: ["time"]
    }
  },
  "Chronostasis / Хроностазис": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      flyerFormula: "A.b",
      grantedTraits: "Phase, +1 Полудействие/Успех (макс. 2×PR)",
      specialTags: ["time"]
    }
  },
  "Rewind / Перемотка": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      clearFatigue: "all",
      specialTags: ["time", "resurrect"]
    }
  },

  // ── Wave 1A: sorcery (Колдовство) ────────────────────────────────────────
  "Umbral Halo / Мрачный Нимб": {
    targetMode: "aoe",
    effects: {
      targetScope: "self",
      fearRating: 2,
      fearAura: true,
      grantedTraits: "Dark Sight",
      specialTags: ["aura", "antiLaser"]
    }
  },
  "Realm of Chaos / Царство Хаоса": {
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      testMods: [{ scope: "all", label: "Царство Хаоса (кроме T/Cor)", mod: 0, formula: "-3*PR", adv: false, dis: false }],
      specialTags: ["aura"]
    }
  },
  "Hatestorm / Шторм Ненависти": {
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      grantedTraits: "Cold Fury",
      inflictConditions: [{ key: "frenzied", rounds: "", level: "", resistChar: "", resistMod: 0, note: "Немедленная Ярость в ауре" }],
      specialTags: ["aura"]
    }
  },
  "Hephaestus / Гефест": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      grantedTraits: "Unarmed Warrior, Unarmed Master",
      testMods: [{ scope: "techUse", label: "Гефест (работа по металлу)", mod: 0, formula: "min(60,5*PR)", adv: false, dis: false }],
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "PR", rangeMod: 0,
        damageType: "energy", damageSubtype: "",
        addProps: [{ key: "concussive", rating: 0 }, { key: "powerField", rating: 0 }]
      }
    }
  },
  "Omen / Предзнаменование": {
    duration: "Провалы Ходов",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      rerollRule: "pass",
      testMods: [{ scope: "wp", label: "Предзнаменование (переброс успехов W)", mod: 0, formula: "", adv: false, dis: true }]
    }
  },
  "Phantom Flame / Фантомное Пламя": {
    targetMode: "weapon",
    profiles: [
      { label: "Фантомное Пламя (безоружная атака)", damage: "1d10+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "PR", penetration: 0, propsText: "Flame, Contained" }
    ],
    effects: {
      targetScope: "self",
      specialTags: ["invisibility"]
    }
  },
  "Loom Aflame / Веретено в Огне": {
    duration: "PR Раундов",
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      rerollRule: "pass",
      testMods: [{ scope: "evade", label: "Веретено в Огне (против E(Fl))", mod: 0, formula: "", adv: false, dis: true }],
      specialTags: ["summon"]
    }
  },

  // ── Wave 1A: divination (Прорицание) ─────────────────────────────────────
  "Glimpse / Проблеск": {
    duration: "1 Раунд",
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "all", label: "Проблеск (следующий не-атакующий тест)", mod: 0, formula: "5*PR", adv: false, dis: false }],
      specialTags: ["divination"]
    }
  },
  "Precognitive Strike / Прекогнитивный Удар": {
    duration: "1 Раунд",
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "attack", label: "Прекогнитивный Удар", mod: 0, formula: "5*PR", adv: false, dis: false }],
      specialTags: ["divination"]
    }
  },
  "Precision / Точность": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "attack", label: "Точность (избирательные/размер)", mod: 0, formula: "5*PR", adv: false, dis: false },
        { scope: "techUse", label: "Точность (тонкие манипуляции)", mod: 0, formula: "5*PR", adv: false, dis: false }
      ],
      specialTags: ["divination"]
    }
  },
  "Warp-Sight / Варп-Зрение": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      grantedTraits: "Warp Sight",
      testMods: [{ scope: "psyniscience", label: "Варп-Зрение (+PR Успехов)", mod: 0, formula: "", adv: true, dis: false }],
      specialTags: ["divination"]
    }
  },
  "Guidance / Указание": {
    targetMode: "ally",
    maxTargets: "2*PR",
    effects: {
      targetScope: "allies",
      rerollRule: "fail",
      specialTags: ["divination"]
    }
  },
  "Doom / Рок": {
    duration: "1 Раунд",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "evade", label: "Рок (≤PR Успехов = провал)", mod: 0, formula: "", adv: false, dis: true }],
      specialTags: ["divination"]
    }
  },
  "Salvation / Спасение": {
    duration: "1 Раунд",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "evade", label: "Спасение (≤PR Успехов → PR)", mod: 0, formula: "", adv: true, dis: false }],
      specialTags: ["divination"]
    }
  },
  "Ineptitude / Неумелость": {
    duration: "½Успехи(окр.▲) Раундов",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "all", label: "Неумелость (≤PR Успехов = провал)", mod: 0, formula: "", adv: false, dis: true }],
      specialTags: ["divination"]
    }
  },
  "Expertise / Экспертиза": {
    duration: "½Успехи(окр.▲) Раундов",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "all", label: "Экспертиза (≤PR Успехов → PR)", mod: 0, formula: "", adv: true, dis: false }],
      specialTags: ["divination"]
    }
  },

  // ── Wave 1A: telepathy (Телепатия) ───────────────────────────────────────
  "Nightmare Mantle / Мантия Кошмаров": {
    targetMode: "aoe",
    effects: {
      targetScope: "self",
      fearFormula: "min(4,½PR(окр.▲))",
      fearAura: true,
      specialTags: ["aura"]
    }
  },
  "Blur / Размытие": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "attack", label: "Размытие (физ. атаки)", mod: 0, formula: "-5*PR", adv: false, dis: false }]
    }
  },
  "See Me Not / Не Зри Меня": {
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "awareness", label: "Не Зри Меня (по следам)", mod: -20, formula: "", adv: false, dis: false }],
      specialTags: ["invisibility"]
    }
  },
  "Sensory Deprivation / Сенсорная Депривация": {
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "blinded", rounds: "", level: "", resistChar: "wp", resistMod: 0, note: "Лишение всех чувств" },
        { key: "deafened", rounds: "", level: "", resistChar: "wp", resistMod: 0, note: "Лишение всех чувств" }
      ]
    }
  },
  "Invisibility / Невидимость": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "stealth", label: "Невидимость", mod: 0, formula: "5*PR", adv: false, dis: false }],
      specialTags: ["aura", "invisibility"]
    }
  },

  // ── Wave 1A: thaumaturgy (Тауматургия) ───────────────────────────────────
  "Tangle Weave / Запутывание Плетения": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "forbiddenLore", label: "Запутывание Плетения (расшифровка −5×PR)", mod: 0, formula: "-5*PR", adv: false, dis: false }]
    }
  },
  "Counterweave / Контрплетение": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "psyniscience", label: "Контрплетение (зона помех Пси-Чутья)", mod: 0, formula: "-5*PR", adv: false, dis: false }],
      specialTags: ["dispel", "antiWarp"]
    }
  },
  "Second Sight / Второе Зрение": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      grantedTraits: "Dark Sight",
      clearConditions: ["blinded"]
    }
  },

  // ── Wave 1A: biomancy (Биомантия) ────────────────────────────────────────
  "Open Wounds / Открыть Раны": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      specialTags: ["unsoakable"],
      inflictConditions: [{ key: "bleeding", rounds: "", level: "1", resistChar: "t", resistMod: 0, note: "Непоглощаемый R-урон равен недостающим и недавно вылеченным Ранам" }]
    }
  },
  "Cellular Control / Клеточный Контроль": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      clearConditions: ["poisoned"],
      grantedTraits: "Sprint / Иммунитет (яды, Усталость, вакуум)"
    }
  },
  "Living Sword / Живой Меч": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "force", rating: 0 }]
      },
      specialTags: ["summon"]
    }
  },
  "Endurance / Выносливость": {
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      healFormula: "PR",
      specialTags: ["aura"]
    }
  },
  "Blood Boil / Кипящая Кровь": {
    targetMode: "enemy",
    profiles: [
      { label: "Кипящая Кровь (при потере сознания)", damage: "1d10+PR", damageType: "rending", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies",
      fatigueTarget: "½Успехи(окр.▲)",
      inflictConditions: [{ key: "fatigued", rounds: "", level: "½Успехи(окр.▲)", resistChar: "t", resistMod: 0, note: "1 Усталость за нечётный Успех" }],
      specialTags: ["unsoakable"]
    }
  },
  "Living Bomb / Живая Бомба": {
    targetMode: "enemy",
    profiles: [
      { label: "Живая Бомба (каждый Ход)", damage: "1d5", damageType: "blast", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies",
      fearRating: 1,
      specialTags: ["unsoakable"]
    }
  },
  "Hammerhand / Молоторукий": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      grantedTraits: "Unarmed Warrior, Unarmed Master",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "PR", penMod: 0, penFormula: "½PR(окр.▲)", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "corrosive", rating: 0, ratingF: "½PR(окр.▲)" }]
      }
    }
  },

  // ── Wave 1A: telekinesis (Телекинез) ─────────────────────────────────────
  "Force Barrier / Силовой Барьер": {
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      armourFormula: "4*PR",
      specialTags: ["summon"]
    }
  },
  "Telekinetic Dome / Телекинетический Купол": {
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      armourFormula: "PR",
      specialTags: ["aura"]
    }
  },
  "Force Prison / Силовая Темница": {
    duration: "Успехи Раундов",
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      armourFormula: "4*PR",
      specialTags: ["summon", "antiWarp"]
    }
  },
  "Precision Telekinesis / Точный Телекинез": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      grantedTraits: "Multiple Arms (+2)",
      specialTags: ["summon"]
    }
  },
  "Personal Gravity / Личная Гравитация": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "acrobatics", label: "Личная Гравитация (смена поверхности)", mod: 0, formula: "3*PR", adv: false, dis: false },
        { scope: "operate", label: "Личная Гравитация (манёвры)", mod: -40, formula: "3*PR", adv: false, dis: false }
      ]
    }
  },
  "Exile / Ссылка": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "attack", label: "Ссылка (искривлённое пространство)", mod: -20, formula: "", adv: false, dis: false }],
      specialTags: ["teleport"]
    }
  },
  ...PSY_CURATED_WAVE8_OVERRIDES,
  ...PSY_CURATED_WAVE9_AELDARI,
  ...PSY_CURATED_WAVE9_CHAOS_ELEM
});

export const CURATED_PSY_OVERRIDES = PSY_CURATED_OVERRIDES;
