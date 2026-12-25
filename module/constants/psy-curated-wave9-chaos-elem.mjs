// module/constants/psy-curated-wave9-chaos-elem.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Волна 9 (Pillar 2B) — 203 кураторских боевых и тактических переопределения
//  психосил по всем 14 оставшимся дисциплинам Хаоса, Стихий, Инквизиции и Ксеносов:
//   • toadTzeentch (36)
//   • toadSorcery (30)
//   • toadNurgle (16)
//   • nurgle (14)
//   • toadSlaanesh (10)
//   • highSorcery (10)
//   • toadInquisition (14)
//   • cryomancy (11)
//   • technomancy (11)
//   • geomancy (11)
//   • void (8)
//   • toadBeastmen (16)
//   • toadBroodMind (8)
//   • toadBeasthead (8)
//  Строго L1: ноль импортов (чистый листовой файл без зависимостей).
//  Все ключи досимвольно совпадают с PSYCHIC_POWERS_LIBRARY[i].name.
// ═════════════════════════════════════════════════════════════════════════════

export const PSY_CURATED_WAVE9_CHAOS_ELEM = Object.freeze({
  // ═══════════════════════════════════════════════════════════════════════════
  // 1. toadTzeentch — Дисциплина Тзинча («Жабья Книга Псайкеров», 36 сил)
  // ═══════════════════════════════════════════════════════════════════════════
  "Pink Fire Of Tzeentch / Розовое Пламя Тзинча": {
    targetMode: "enemy",
    profiles: [
      { label: "Розовое Пламя (Выстрел +0 / Обстрел −10)", damage: "1d10+4+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "4", penetration: 4, propsText: "Change (PR), Flame" },
      { label: "Розовое Пламя (Взрыв −15)", damage: "1d10+4+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "4", penetration: 4, propsText: "Blast (PR), Change (PR), Flame" },
      { label: "Розовое Пламя (Дыхание −15, PR×10м)", damage: "1d10+4+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "4", penetration: 4, propsText: "Change (PR), Flame, Spray" },
      { label: "Розовое Пламя (Шторм −20)", damage: "1d10+4+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "4", penetration: 4, propsText: "Change (PR), Flame" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "burning", rounds: "", level: "", resistChar: "ag", resistMod: 0, note: "5 режимов манифестации; Change (PR) и Flame" }]
    }
  },
  "Breath Of Chaos / Дыхание Хаоса": {
    targetMode: "aoe",
    profiles: [
      { label: "Дыхание Хаоса", damage: "1d10+9+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "PR", penetration: 0, propsText: "Devastating (1), Flame (1d10+9), Flush, Spray" }
    ],
    effects: {
      targetScope: "enemies",
      corTarget: "1d5",
      inflictConditions: [{ key: "burning", rounds: "", level: "", resistChar: "ag", resistMod: 0, note: "Flame (1d10+9); +1d5 Cor (кроме Тзинча); неважные цели гибнут от мутаций" }]
    }
  },
  "Flickering Fire Of Tzeentch / Мерцающее Пламя Тзинча": {
    targetMode: "enemy",
    profiles: [
      { label: "Мерцающее Пламя Тзинча", damage: "1d10+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "6", penetration: 6, propsText: "Flame (1d10+PR)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "burning", rounds: "", level: "", resistChar: "ag", resistMod: 0, note: "Игнорирует анти-Flame модификации брони и силовые щиты-купола" }],
      specialTags: ["antiWarp"]
    }
  },
  "Gaze Of Hate / Взгляд Ненависти": {
    targetMode: "enemy",
    profiles: [
      { label: "Взгляд Ненависти", damage: "1d10+PR", damageType: "energy", damageSubtype: "", penFormula: "Cor.b", penetration: 0, propsText: "Tainted" },
      { label: "Взгляд Ненависти (против цели Hatred)", damage: "2d10+PR", damageType: "energy", damageSubtype: "", penFormula: "Cor.b", penetration: 0, propsText: "Tainted" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["antiDaemon"]
    }
  },
  "Temporal Manipulation / Темпоральная Манипуляция": {
    duration: "PR минут",
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "medicae", label: "Темпоральная Манипуляция (−1 ОД на медицинские действия)", mod: 10, formula: "", adv: false, dis: false }],
      grantedTraits: "Сфера PR м: заживление ускорено на PR мин/ход; ускоряет действие наркотиков",
      specialTags: ["time", "summon", "aura"]
    }
  },
  "Psychic Duel / Психическая Дуэль": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "psy", label: "Психическая Дуэль (цель лишена манифестации; псайкер −30)", mod: -30, formula: "", adv: false, dis: false }],
      grantedTraits: "Цель не может манифестировать психосилы и техночудеса (тест в конце хода)",
      specialTags: ["antiWarp", "dispel", "unsoakable"]
    }
  },
  "Psychic Stalk / Психическая Слежка": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      grantedTraits: "Warp Sight; силы Flame получают Warp Weapon против цели; Sanctified/Tainted/Warp Weapon +30 по псайкеру",
      testMods: [{ scope: "awareness", label: "Психическая Слежка (видение душ)", mod: 20, formula: "", adv: false, dis: false }],
      weaponBuff: {
        enabled: true, scope: "all",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "warpWeapon", rating: 0 }]
      },
      specialTags: ["divination"]
    }
  },
  "Temporal Surge / Темпоральный Скачок": {
    targetMode: "aoe",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      extraReactions: 1,
      grantedTraits: "До PR врагов: −1 Полудействие и −1 Реакция; до PR союзников: +1 Полудействие (не атака/мент.) и +1 Реакция",
      specialTags: ["time"]
    }
  },
  "Perplex / Смута": {
    duration: "1 Раунд",
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      grantedTraits: "Incorporeal (1 Раунд)",
      inflictConditions: [{ key: "helpless", rounds: "Провалы", level: "", resistChar: "wp", resistMod: 20, note: "Тест T/P/W +20−3×PR после выхода из Incorporeal или Беспомощна на Провалы р." }]
    }
  },
  "Capering Imps / Резвые Черти": {
    targetMode: "aoe",
    profiles: [
      { label: "Резвые Черти (открытая цель)", damage: "1d10+PR", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Concussive (0), Flush, Spray, Warp Weapon" },
      { label: "Резвые Черти (цель в Укрытии, ×2 до поглощения)", damage: "2d10+2*PR", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Concussive (0), Flush, Spray, Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "stunned", rounds: "", level: "", resistChar: "t", resistMod: 0, note: "Concussive (0); цель может Реакцией выпрыгнуть из Укрытия" }],
      specialTags: ["antiDaemon", "summon"]
    }
  },
  "Baleful Devolution / Гибельная Деградация": {
    targetMode: "enemy",
    charDamageStat: "int",
    charDamageFormula: "1d10+PR",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "stupor", rounds: "", level: "", resistChar: "", resistMod: 0, note: "Повторные попадания 1d5+PR в I; при I=0 теряет навыки/таланты I/Knw/Tec/Fc" }]
    }
  },
  "Boon of Change / Дар Перемен": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      rerollRule: "fail",
      grantedTraits: "Числовые Трейты меняются на 1d10 (×2 для Daemonic Presence/Unnatural Senses; PR 9+ до 3 перебросов)"
    }
  },
  "Empyric Guidance / Эмпирическое Направление": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "bs", label: "Эмпирическое Направление (по до PR отмеченным целям)", mod: 20, formula: "", adv: false, dis: false }],
      weaponBuff: {
        enabled: true, scope: "ranged",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "energy", damageSubtype: "",
        addProps: [{ key: "flush", rating: 0 }, { key: "antiAir", rating: 0 }]
      },
      grantedTraits: "Урон стрельбы → E; игнор укрытий/скорости/высоты/ближнего боя; при Уклонении цели снаряд разворачивается",
      specialTags: ["antiDaemon"]
    }
  },
  "Glamour of Tzeentch / Гламур Тзинча": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "stealth", label: "Гламур Тзинча (искажение восприятия врагов)", mod: 0, formula: "5*PR", adv: true, dis: false }],
      grantedTraits: "Враги при провале Awareness+20−бонус бPR не замечают целей (кроме урона/разрушения)",
      specialTags: ["invisibility", "mindControl"]
    }
  },
  "Infernal Flames / Адское Пламя": {
    targetMode: "aoe",
    maxTargets: "PR",
    profiles: [
      { label: "Адское Пламя (вокруг порченных союзников)", damage: "1d10+2*PR", damageType: "energy", damageSubtype: "Fl", penFormula: "4", penetration: 4, propsText: "Blast (PR), Flame (1d10+PR), Linger (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "burning", rounds: "PR", level: "", resistChar: "ag", resistMod: 0, note: "Союзники иммунны к первому взрыву, но не к Linger (PR)" }]
    }
  },
  "Bladed Maelstrom / Клинковый Вихрь": {
    targetMode: "aoe",
    profiles: [
      { label: "Клинковый Вихрь (за каждый Успех)", damage: "2d10+PR", damageType: "rending", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Blast (PR), Crippling (2), Tearing" }
    ],
    effects: {
      targetScope: "enemies",
      grantedTraits: "+1 Успех за каждое истончение Завесы; +1d10 Dmg за каждые +2 Завесы",
      specialTags: ["antiDaemon", "summon"]
    }
  },
  "Mutated Invocation / Мутированное Обращение": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "tainted", rating: 0 }]
      },
      grantedTraits: "Удвоение бонусов мутаций; атаки мутаций +1d10 Dmg и Tainted; субмутации → 9 (Тзинч)"
    }
  },
  "Swelled By Warp / Поглощенный Варпом": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      charBonuses: [{ stat: "s", value: 0, formula: "PR" }],
      armourFormula: "PR",
      flyerFormula: "PR+A.b",
      grantedTraits: "Deadly Natural Weapons (PR, Когти/Копыта/Укус), Natural Armour (+PR), PR×Дополнительная Рука (9)"
    }
  },
  "Weaves Of Fate / Плетения Судьбы": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      rerollRule: "fail",
      testMods: [{ scope: "command", label: "Плетения Судьбы (+2 ОД, 1/р провал → 9 Успехов)", mod: 0, formula: "5*PR", adv: true, dis: false }],
      grantedTraits: "Command / Common Lore (War) / For. Lore (Codex, Xenos) / Tactica Imperialis +20",
      specialTags: ["antiDaemon", "divination"]
    }
  },
  "Withering Gaze / Иссушающий Взгляд": {
    targetMode: "self",
    profiles: [
      { label: "Иссушающий Взгляд (неизбегаемый удар)", damage: "1d10+PR", damageType: "energy", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Concussive (1), Warp Weapon" }
    ],
    effects: {
      targetScope: "self",
      fearRating: 3,
      fearAura: true,
      grantedTraits: "Пробивает иммунитет к Страху при взгляде на лицо псайкера",
      specialTags: ["autoHit"]
    }
  },
  "Desecration Of Worlds / Осквернение Миров": {
    targetMode: "summon",
    effects: {
      targetScope: "aoe",
      veilDelta: 2,
      corTarget: "1",
      fatigueSelf: "1",
      grantedTraits: "Зона PR×5м: Завеса +⅓PR(окр.▲); демоны авто-проходят Warp Instability; Полное действие → +1d5 Cor всем",
      specialTags: ["summon", "aura", "antiDaemon"]
    }
  },
  "Diabolic Savant / Демонический Слуга": {
    targetMode: "summon",
    effects: {
      targetScope: "aoe",
      grantedTraits: "Пасть-разлом: 4×PR Ран, PR AP; колдует известные силы (+1 ОД за каждое Истончение Завесы, без лимита/раунд)",
      specialTags: ["summon", "antiDaemon", "dispel"]
    }
  },
  "Pyric Flux / Огненный Поток": {
    targetMode: "self",
    profiles: [
      { label: "Огненный Поток (импульс в начале Хода)", damage: "1d10+2*PR", damageType: "energy", damageSubtype: "Fl", penFormula: "4", penetration: 4, propsText: "Blast (Cor.b), Flame (1d10+Cor.b+PR), Warp Weapon" }
    ],
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "energy", damageSubtype: "Fl",
        addProps: [{ key: "warpWeapon", rating: 0 }, { key: "tainted", rating: 0 }]
      },
      grantedTraits: "Все силы Пиромантии получают Tainted (треб. Fiery Form)",
      specialTags: ["aura", "immuneFlame", "dispel"]
    }
  },
  "Reckoning Of Tzeentch / Счисление Путей Тзинча": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "psyniscience", label: "Счисление Путей Тзинча (Прорицание через Psyniscience(W))", mod: 10, formula: "", adv: false, dis: false }],
      grantedTraits: "Манифестация всех психосил Прорицания через Psyniscience(W)",
      specialTags: ["divination"]
    }
  },
  "Cacadaemonic Curse / Какодемоническое Проклятие": {
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "attack", label: "Какодемоническое Проклятие (непокорное демоническое оружие, W.b 3)", mod: -20, formula: "", adv: false, dis: true }],
      specialTags: ["antiDaemon", "summon"]
    }
  },
  "Boon of Mutation / Дар Мутации": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      charBonuses: [
        { stat: "s", value: 0, formula: "½PR(окр.▲)" },
        { stat: "t", value: 0, formula: "½PR(окр.▼)" }
      ],
      rerollRule: "fail",
      grantedTraits: "+PR Сверхъестественных хар-к (распределяются свободно); 1 переброс/раунд"
    }
  },
  "Binding Flames / Связующее Пламя": {
    targetMode: "ally",
    maxTargets: "9",
    effects: {
      targetScope: "allies",
      armourFormula: "PR",
      grantedTraits: "Regeneration (PR), +PR к Поглощению (только Големы Рубрики)",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "PR", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "energy", damageSubtype: "Fl",
        addProps: [{ key: "flame", rating: 0, ratingF: "1d10+PR" }, { key: "warpWeapon", rating: 0 }]
      }
    }
  },
  "Gaze Of Fate / Взгляд Судьбы": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      rerollRule: "fail",
      phenomenaMod: -10,
      grantedTraits: "PR перебросов любых тестов (до 3× на один тест); каждый вызывает Феномен −10",
      specialTags: ["divination"]
    }
  },
  "Malefic Maelstrom / Зловещий Вихрь": {
    targetMode: "aoe",
    profiles: [
      { label: "Зловещий Вихрь (Крикуны Тзинча)", damage: "2d10+9", damageType: "energy", damageSubtype: "", penFormula: "12", penetration: 12, propsText: "Change (12), Felling (3), Power Field, Tainted" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["summon", "antiDaemon"]
    }
  },
  "Dark Blessings / Темные Благословения": {
    targetMode: "aoe",
    profiles: [
      { label: "Тёмные Благословения (дождь рока)", damage: "2d10+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "8", penetration: 8, propsText: "Blast (3), Corrosive (1), Extreme (8), Felling (4), Flame" }
    ],
    effects: {
      targetScope: "enemies",
      corTarget: "1",
      phenomenaMod: 20,
      grantedTraits: "За каждые 5 убитых появляется подчинённое Отродье Хаоса Тзинча",
      specialTags: ["aura", "summon"]
    }
  },
  "Visions Of Doom / Видения Погибели": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "hallucinogenic", rounds: "Провалы", level: "", resistChar: "wp", resistMod: 0, note: "Цель тратит все действия на избегание видений на Провалы р." }],
      testMods: [{ scope: "all", label: "Видения Погибели (прочие тесты)", mod: 0, formula: "-3*PR", adv: false, dis: false }],
      specialTags: ["mindControl"]
    }
  },
  "Infernal Gates / Адские Врата": {
    targetMode: "aoe",
    profiles: [
      { label: "Адские Врата (разлом в Стеклянный Лабиринт)", damage: "", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Blast (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      veilDelta: 1,
      inflictConditions: [{ key: "helpless", rounds: "", level: "", resistChar: "", resistMod: 0, note: "Все в радиусе Blast (PR) уничтожаются и выбрасываются в Варп (только Усиленный режим)" }],
      specialTags: ["teleport", "unsoakable"]
    }
  },
  "Thief Of Fate / Похититель Судьбы": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      rerollRule: "fail",
      grantedTraits: "Крадёт по 1 Очку Судьбы/Бесчестия за Успех, превращая в 2 Очка Бесчестия",
      specialTags: ["divination"]
    }
  },
  "Fires Of The Abyss / Пламя Бездны": {
    duration: "До PR Раундов",
    targetMode: "summon",
    effects: {
      targetScope: "aoe",
      grantedTraits: "Призыв Возвышенного Огневика (до PR раундов; в 1-й раунд +2 ОД и до 3 атак)",
      specialTags: ["summon", "antiDaemon"]
    }
  },
  "Twisting Path / Извилистый Путь": {
    duration: "1 минута / раунд",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      corTarget: "floor(Успехи/3)",
      grantedTraits: "Чтение/закладка памяти за Успех; 10+ Cor на неважной цели — обращение в Хаос",
      specialTags: ["mindControl", "divination"]
    }
  },
  "Glimpse Of Eternity / Взор Бесконечности": {
    duration: "5 минут",
    targetMode: "summon",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "psyniscience", label: "Взор Бесконечности (ответы Повелителя Перемен, до +100)", mod: 30, formula: "", adv: true, dis: false }],
      grantedTraits: "Успехи истинных ответов от Повелителя Перемен Кайроса; провал призывает враждебного Герольда",
      specialTags: ["summon", "antiDaemon", "divination"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. toadSorcery — Колдовство Хаоса («Жабья Книга Псайкеров», 30 сил)
  // ═══════════════════════════════════════════════════════════════════════════
  "Dark Invigoration / Темное Воодушевление": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      healFormula: "Успехи+PR+Cor.b",
      testMods: [{ scope: "wp", label: "Тёмное Воодушевление (тест Демонического Владычества)", mod: 0, formula: "5*PR", adv: false, dis: false }],
      specialTags: ["antiDaemon", "techDisrupt"]
    }
  },
  "Sacrifice / Жертва": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      healFormula: "W.b*Cor.b",
      armourFormula: "W.b",
      grantedTraits: "Исцеление демонической оболочки: +W.b AP и W.b×Cor.b Структуры за душу",
      specialTags: ["antiDaemon", "techDisrupt"]
    }
  },
  "Possession / Вселение": {
    targetMode: "utility",
    effects: {
      targetScope: "self",
      grantedTraits: "При убийстве цели с душой мгновенно вселяет союзного демона без хоста в труп",
      specialTags: ["antiDaemon", "summon"]
    }
  },
  "Litany Of Despair / Литания Отчаяния": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "fear", label: "Литания Отчаяния (тесты Морали / Страха)", mod: 0, formula: "-3*PR", adv: false, dis: false },
        { scope: "command", label: "Литания Отчаяния (−½PR окр.▲ Успехов Командования)", mod: 0, formula: "-5*PR", adv: false, dis: false }
      ],
      specialTags: ["aura"]
    }
  },
  "Betraying Shades / Оттенки Предательства": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "psy", label: "Оттенки Предательства (автоуспех следующего встречного психотеста)", mod: 0, formula: "", adv: true, dis: false }],
      specialTags: ["mindControl"]
    }
  },
  "Mutated Invigoration / Мутированное Воодушевление": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      corTarget: "1d5",
      fatigueTarget: "1",
      grantedTraits: "Дарует выбранную мутацию Хаоса; при развеивании +1d5 Cor, 1d10 непоглощ. C(Tx), +1 Уст.",
      specialTags: ["dispel", "antiDaemon", "unsoakable"]
    }
  },
  "Illusory Supplication / Иллюзорная Мольба": {
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "bs", label: "Иллюзорная Мольба (Awareness+0 стрельба / +20 ближний или удар в двойника)", mod: 0, formula: "", adv: false, dis: true }],
      grantedTraits: "Неуязвимые иллюзорные двойники для союзников в ауре",
      specialTags: ["summon", "holo", "aura"]
    }
  },
  "Prescience / Предвидение": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charValueBonuses: [
        { stat: "ws", value: 0, formula: "3*PR" },
        { stat: "bs", value: 0, formula: "3*PR" }
      ],
      specialTags: ["divination"]
    }
  },
  "Omens Of Potency / Предзнаменование Потенциала": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      phenomenaMod: "5*Cor.b",
      grantedTraits: "Следующая психосила получает +Cor.b эPR и гарантированный Феномен (+5×Cor.b)",
      specialTags: ["dispel"]
    }
  },
  "Armour Of Hatred / Броня Ненависти": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      armourFormula: "Cor.b",
      grantedTraits: "Работает против Warp Weapon; ×2 AP против существ с Hatred"
    }
  },
  "Warp-Sight Plea / Мольба Варп-Взора": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      weaponBuff: {
        enabled: true, scope: "ranged",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "flush", rating: 0 }]
      },
      grantedTraits: "Стрельба и потоки пламени целей игнорируют укрытия"
    }
  },
  "Warp Fate / Варп Судьба": {
    duration: "2 Раунда",
    targetMode: "self",
    effects: {
      targetScope: "self",
      rerollRule: "fail",
      grantedTraits: "+бPR Очков Бесчестия на 1 Раунд; затем +бPR Провалов на все тесты на 1 Раунд"
    }
  },
  "Death Hex / Проклятие Смерти": {
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      grantedTraits: "Силовые щиты целей: −3×PR к рейтингу, +2×PR к порогу перегрузки",
      specialTags: ["antiWarp", "dispel"]
    }
  },
  "Boon Of The Iron Beast / Благословение Железного Зверя": {
    duration: "1 сутки",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      armourFormula: "PR",
      healFormula: "2*PR",
      grantedTraits: "Союзная не-демоническая машина: +PR AP и +2×PR Структуры",
      specialTags: ["antiDaemon", "techDisrupt"]
    }
  },
  "Corrupt Machine / Порча Машин": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      extraReactions: 1,
      grantedTraits: "За каждый Успех захватывает 1 систему/орудие машины и даёт доп. ход управления ею",
      specialTags: ["mindControl", "techDisrupt"]
    }
  },
  "Fleshmetal Hide / Плотеметаллическая Шкура": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      armourFormula: "PR",
      grantedTraits: "Machine (+PR), Regeneration (1) (лечится как органика; Haywire не оглушает)",
      specialTags: ["techDisrupt"]
    }
  },
  "Coruscating Blaze / Сверкающее Пламя": {
    targetMode: "enemy",
    profiles: [
      { label: "Сверкающее Пламя", damage: "1d10+6+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "4", penetration: 4, propsText: "Devastating (Cor.b), Flame (PR), Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      phenomenaMod: 30,
      inflictConditions: [{ key: "burning", rounds: "", level: "", resistChar: "ag", resistMod: 0, note: "Мгновенный Flame (PR); при убийстве перепрыгивает с +Cor.b+W.b Dmg" }]
    }
  },
  "Pall Of Despair / Око Отчаяние": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      fearRating: 3,
      inflictConditions: [{ key: "fatigued", rounds: "", level: "1", resistChar: "wp", resistMod: 0, note: "При провале Fear (3) — Удушье на всё время Шока" }]
    }
  },
  "Daemonshriek / Демонический Вопль": {
    duration: "3 Раунда",
    targetMode: "enemy",
    maxTargets: "PR+Успехи",
    effects: {
      targetScope: "enemies",
      grantedTraits: "Отключает PR+Успехи энергоприборов на 3 Раунда (техника: 2×Size+3 Успехов)",
      specialTags: ["antiDaemon", "techDisrupt"]
    }
  },
  "Empyric Shield / Эмпирический Щит": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      forceFieldFormula: "min(100,10*Cor.b)",
      shieldNature: "warp",
      shieldType: "dome",
      corTarget: "1d5",
      inflictConditions: [{ key: "prone", rounds: "", level: "", resistChar: "s", resistMod: -20, note: "Перегрузка (3×Cor.b): взрыв Cor.b×3м, S−20 или Ничком, Чистые +1d5 Cor" }]
    }
  },
  "Warpshock / Варп-Шок": {
    targetMode: "aoe",
    profiles: [
      { label: "Варп-Шок (основной взрыв)", damage: "1d10+6+PR", damageType: "energy", damageSubtype: "El", penFormula: "7", penetration: 7, propsText: "Arc (1/1d10+Cor.b), Blast (PR)" },
      { label: "Варп-Шок (вторичная дуга Arc)", damage: "1d10+Cor.b", damageType: "energy", damageSubtype: "El", penFormula: "5", penetration: 5, propsText: "Arc (8/1d10)" }
    ],
    effects: {
      targetScope: "enemies"
    }
  },
  "Earthly Anathema / Земная Анафема": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "awareness", label: "Земная Анафема (видимость сквозь природный туман)", mod: 10, formula: "", adv: false, dis: false }],
      grantedTraits: "Игнорирование природного Трудного Ландшафта, тумана и минных полей"
    }
  },
  "Rupture / Разрыв": {
    targetMode: "aoe",
    profiles: [
      { label: "Разрыв (магма и лава)", damage: "2d10+3*PR", damageType: "energy", damageSubtype: "Fl", penFormula: "5", penetration: 5, propsText: "Blast (3*PR), Flame (3d10)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "burning", rounds: "", level: "", resistChar: "ag", resistMod: 0, note: "Flame (3d10); Трудный Ландшафт −20; бьёт цели на Низкой Высоте" }]
    }
  },
  "Torturer Of Worlds / Мучитель Миров": {
    targetMode: "aoe",
    profiles: [
      { label: "Мучитель Миров (разрушение построек)", damage: "", damageType: "impact", damageSubtype: "Cr", penFormula: "0", penetration: 0, propsText: "Blast (5*PR), Wrecker (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "athletics", label: "Мучитель Миров (Трудный Ландшафт −5×PR)", mod: 0, formula: "-5*PR", adv: false, dis: false }],
      specialTags: ["techDisrupt"]
    }
  },
  "Benediction Of Darkness / Благословение Тьмы": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      armourFormula: "2*Cor.b",
      grantedTraits: "AP работает по правилам Daemonic; непроглядный туман PR м вокруг псайкера",
      specialTags: ["invisibility", "aura"]
    }
  },
  "Mass Mutation / Массовая Мутация": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      grantedTraits: "ceil(Cor.b/3) мутаций Хаоса (или 400 XP Одержимому); при развеивании 1d5 непоглощ. C(Tx)",
      inflictConditions: [],
      specialTags: ["dispel", "antiDaemon", "unsoakable"]
    }
  },
  "Fury Of The Gods / Гнев Богов": {
    targetMode: "aoe",
    profiles: [
      { label: "Гнев Богов (Неделимый)", damage: "2d10+PR", damageType: "energy", damageSubtype: "", penFormula: "8", penetration: 8, propsText: "Blast (Cor.b), Tainted" },
      { label: "Гнев Богов (Слаанеш)", damage: "2d10+PR", damageType: "energy", damageSubtype: "", penFormula: "8", penetration: 8, propsText: "Blast (Cor.b), Shocking" },
      { label: "Гнев Богов (Нургл)", damage: "2d10+PR", damageType: "energy", damageSubtype: "", penFormula: "8", penetration: 8, propsText: "Blast (Cor.b), Toxic (1)" },
      { label: "Гнев Богов (Кхорн)", damage: "2d10+PR", damageType: "energy", damageSubtype: "", penFormula: "8", penetration: 8, propsText: "Blast (Cor.b), Extreme (8)" },
      { label: "Гнев Богов (Тзинч)", damage: "2d10+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "8", penetration: 8, propsText: "Blast (Cor.b), Flame (1d10+Cor.b)" }
    ],
    effects: {
      targetScope: "enemies"
    }
  },
  "Penumbral Curse / Проклятие Пенумбры": {
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "attack", label: "Проклятие Пенумбры (оружие без Warp Weapon не наносит вреда)", mod: 0, formula: "", adv: false, dis: true }],
      specialTags: ["dispel"]
    }
  },
  "Electromortis / Электросмерть": {
    targetMode: "enemy",
    profiles: [
      { label: "Электросмерть (взрыв реактора по экипажу)", damage: "2d10", damageType: "impact", damageSubtype: "", penFormula: "2", penetration: 2, propsText: "Crippling (1), Flame" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "burning", rounds: "", level: "", resistChar: "ag", resistMod: 0, note: "Пожар в машине при наборе Size+2 Успехов" }],
      specialTags: ["techDisrupt"]
    }
  },
  "Flayerstorm / Свежующий Шторм": {
    targetMode: "aoe",
    profiles: [
      { label: "Свежующий Шторм (техника и Machine)", damage: "1d10+PR", damageType: "chemical", damageSubtype: "Tx", penFormula: "4", penetration: 4, propsText: "Corrosive (max(0,PR-5))" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["techDisrupt"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. toadNurgle — Дисциплина Нургла («Жабья Книга Псайкеров», 16 сил)
  // ═══════════════════════════════════════════════════════════════════════════
  "Affliction / Недуг": {
    targetMode: "enemy",
    profiles: [
      { label: "Недуг", damage: "1d10+PR", damageType: "chemical", damageSubtype: "Tx", penFormula: "4", penetration: 4, propsText: "Bane (1), Corrosive (1), Toxic (1)" }
    ],
    effects: {
      targetScope: "enemies"
    }
  },
  "Aura Of Decay / Аура Разложения": {
    targetMode: "aoe",
    profiles: [
      { label: "Отдача Ауры Разложения (если атака не нанесла урона)", damage: "1", damageType: "chemical", damageSubtype: "Tx", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "allies",
      armourFormula: "PR",
      grantedTraits: "Атаки без Покровительства Нургла теряют −PR Dmg; 0 урона → 1 непоглощ. C(Tx) атакующему",
      specialTags: ["aura", "unsoakable"]
    }
  },
  "Nausea / Тошнота": {
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "poisoned", rounds: "Провалы", level: "", resistChar: "t", resistMod: 10, note: "Отравление на Провалы Раундов" }]
    }
  },
  "Miasma Of Pestilence / Миазмы Чумы": {
    targetMode: "summon",
    profiles: [
      { label: "Миазмы Чумы (внутри облака, без Избегания)", damage: "1d10+PR", damageType: "chemical", damageSubtype: "Tx", penFormula: "0", penetration: 0, propsText: "Toxic (1)" }
    ],
    effects: {
      targetScope: "enemies",
      speedFormula: "-Провалы",
      inflictConditions: [{ key: "helpless", rounds: "", level: "", resistChar: "t", resistMod: 20, note: "T+20−5×PR (+30 фильтрация): −Провалы SPD; SPD 0 → паралич; пробивает негерметичную броню" }],
      specialTags: ["summon", "autoHit", "ignoreArmor"]
    }
  },
  "Malodorous Pall / Зловонная Пелена": {
    duration: "1 Раунд",
    targetMode: "aoe",
    profiles: [
      { label: "Зловонная Пелена (конус 60°)", damage: "1d10+7+PR", damageType: "chemical", damageSubtype: "Tx", penFormula: "4", penetration: 4, propsText: "Flush, Toxic (3), Spray" }
    ],
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "bs", label: "Зловонная Пелена (провал S+10 / Ag+10 от мух)", mod: -20, formula: "", adv: false, dis: false }]
    }
  },
  "Feculent Beseechment / Плодотворное Обращение": {
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      charBonuses: [{ stat: "t", value: 0, formula: "PR" }],
      grantedTraits: "Stuff of Nightmares",
      specialTags: ["aura", "dispel"]
    }
  },
  "Fleshly Abundance / Мясистое Изобилие": {
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      ablativeFormula: "3*PR",
      charValueBonuses: [{ stat: "ag", value: 0, formula: "-3*PR" }],
      grantedTraits: "Regeneration (1)",
      specialTags: ["aura"]
    }
  },
  "Nurgle’s Dance / Танец Нургла": {
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "evade", label: "Танец Нургла (−3×(PR+T.b) к Избеганию)", mod: 0, formula: "-3*(PR+T.b)", adv: false, dis: false }],
      inflictConditions: [{ key: "stupor", rounds: "", level: "", resistChar: "wp", resistMod: 10, note: "Без стоек и хватов; 7+ Провалов — потеря 1 Реакции" }]
    }
  },
  "Putrescent Vitality / Гнилостная Жизненная Сила": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      healFormula: "5",
      grantedTraits: "+5 Ран за каждую болезнь и психотравму (только в Критическом состоянии, 1/бой)"
    }
  },
  "Gift Of Contigation / Дар Заражения": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "poisoned", rounds: "", level: "4", resistChar: "ag", resistMod: 0, note: "Попавшие в конус PR×7м заболевают Гнилью Нургла (треб. Nurgle's Rot)" }]
    }
  },
  "Plague Wind / Чумной Ветер": {
    targetMode: "aoe",
    profiles: [
      { label: "Чумной Ветер", damage: "1d10+7+PR", damageType: "chemical", damageSubtype: "Tx", penFormula: "4", penetration: 4, propsText: "Flush, Toxic (1), Spray" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "prone", rounds: "", level: "", resistChar: "s", resistMod: 10, note: "Поднятие на ноги требует на +1 ОД больше" }]
    }
  },
  "Putrid Miasma / Гнилостные Миазмы": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      armourFormula: "PR",
      grantedTraits: "AP миазмов не деградирует (кроме Flame и E(Fl))"
    }
  },
  "Weapon Virus / Чума Оружия": {
    targetMode: "enemy",
    maxTargets: "PR",
    profiles: [
      { label: "Чума Оружия (урон при провале теста)", damage: "1d10+2*PR", damageType: "chemical", damageSubtype: "Tx", penFormula: "PR", penetration: 0, propsText: "Toxic (2)" }
    ],
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "attack", label: "Чума Оружия (Poor.Q, Very Unreliable)", mod: 0, formula: "-2*PR", adv: false, dis: false }],
      specialTags: ["autoHit", "techDisrupt"]
    }
  },
  "Shivering Pox / Оспа Усыхания": {
    targetMode: "aoe",
    profiles: [
      { label: "Оспа Усыхания", damage: "1d10+14", damageType: "chemical", damageSubtype: "Tx", penFormula: "4", penetration: 4, propsText: "Felling (PR), Flush, Toxic (2), Spray" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "poisoned", rounds: "Провалы", level: "2", resistChar: "t", resistMod: -20, note: "При непоглощённом уроне T−20 или лишается T.b в поглощении на Провалы р." }],
      specialTags: ["ignoreToughness"]
    }
  },
  "Stream Of Corruption / Поток Порчи": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      corTarget: "Успехи",
      grantedTraits: "Неважные цели при 7+ Cor → Отродье Хаоса (при T 40+ — союзное Нургла)",
      specialTags: ["summon"]
    }
  },
  "Virulent Blessing / Вирусное Благословение": {
    targetMode: "weapon",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      weaponBuff: {
        enabled: true, scope: "equipped",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "bane", rating: 1 }, { key: "tainted", rating: 0 }]
      },
      grantedTraits: "Дар Демонического Оружия Нургла (бросок 1d100+5×PR; +1 Уст. для смены)",
      specialTags: ["antiDaemon"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. nurgle — Чумная магия Нургла (Корбук, 14 сил)
  // ═══════════════════════════════════════════════════════════════════════════
  "Choir of Poxes / Хор Хворей": {
    targetMode: "aoe",
    profiles: [
      { label: "Хор Хворей (аура 30 м)", damage: "1d10+PR", damageType: "chemical", damageSubtype: "Tx", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "stunned", rounds: "1", level: "", resistChar: "t", resistMod: 0, note: "До начала своего Хода; Heightened Senses (Hearing) −10 ко встречному" }],
      specialTags: ["aura"]
    }
  },
  "Brain Fever / Мозговая Горячка": {
    duration: "PR Раундов",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      fatigueTarget: "1",
      inflictConditions: [{ key: "fatigued", rounds: "PR", level: "1", resistChar: "t", resistMod: 0, note: "При каждом Ментальном действии W+0 или +1 Усталость и потеря действия" }]
    }
  },
  "Rain of Foulness / Отвратный Дождь": {
    targetMode: "aoe",
    profiles: [
      { label: "Отвратный Дождь", damage: "1d10+7", damageType: "chemical", damageSubtype: "Tx", penFormula: "PR", penetration: 0, propsText: "Blast (1+Успехи), Corrosive (1), Toxic (3)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "pinned", rounds: "", level: "", resistChar: "wp", resistMod: 0, note: "Попавшие без покровительства Нургла проходят тест Подавления+0" }]
    }
  },
  "Putrefying Embrace / Гнилостные Объятья": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      grantedTraits: "Deadly Natural Weapons (PR) (безоружные: ½S.b окр.▲ к урону)",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "chemical", damageSubtype: "Tx",
        addProps: [{ key: "toxic", rating: 3 }]
      }
    }
  },
  "Field of Pestilence / Моровое Поле": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "prone", rounds: "", level: "", resistChar: "ag", resistMod: 0, note: "Серо-зелёное болото: Ag+0 при пересечении или падение (не встал за Ход — тонет)" }],
      specialTags: ["aura"]
    }
  },
  "Acidium Vitae / Кислотная Кровь": {
    targetMode: "self",
    profiles: [
      { label: "Всплеск Кислотной Крови (3 м)", damage: "1d10+PR", damageType: "chemical", damageSubtype: "Tx", penFormula: "5", penetration: 5, propsText: "Corrosive (1), Toxic (1)" }
    ],
    effects: {
      targetScope: "self",
      clearConditions: ["bleeding"],
      grantedTraits: "Иммунитет к Кровотечению; при R/I/X уроне брызги в 3м (Ag−10)"
    }
  },
  "Corpse Burst / Трупный Взрыв": {
    duration: "1 Раунд",
    targetMode: "aoe",
    profiles: [
      { label: "Трупный Взрыв", damage: "1d10+PR", damageType: "chemical", damageSubtype: "Tx", penFormula: "0", penetration: 0, propsText: "Blast (PR), Toxic (2)" }
    ],
    effects: {
      targetScope: "enemies",
      fearRating: 2,
      fearAura: true,
      testMods: [
        { scope: "ws", label: "Трупный Взрыв (провал Ag+0)", mod: -10, formula: "", adv: false, dis: false },
        { scope: "bs", label: "Трупный Взрыв (провал Ag+0)", mod: -10, formula: "", adv: false, dis: false }
      ]
    }
  },
  "Tendrils of Corrosion / Жилы Коррозии": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      armourAll: -2,
      testMods: [{ scope: "attack", label: "Жилы Коррозии (оружие/снаряжение → Poor.Q)", mod: -10, formula: "", adv: false, dis: false }],
      specialTags: ["techDisrupt"]
    }
  },
  "Dirge of Decay / Панихида Разложения": {
    targetMode: "aoe",
    profiles: [
      { label: "Панихида Разложения (аура раненым)", damage: "PR", damageType: "chemical", damageSubtype: "Tx", penFormula: "0", penetration: 0, propsText: "" },
      { label: "Инкантация Разложения (без Избегания)", damage: "1d10+7", damageType: "chemical", damageSubtype: "Tx", penFormula: "7", penetration: 7, propsText: "Toxic (2)" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["aura", "unsoakable", "autoHit"]
    }
  },
  "Inviolable Flesh / Нерушимая Плоть": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      charBonuses: [{ stat: "t", value: 0, formula: "PR" }],
      charValueBonuses: [{ stat: "ag", value: -10, formula: "" }]
    }
  },
  "Ward of Worms / Оберег Червей": {
    duration: "2*PR Раундов",
    targetMode: "self",
    profiles: [
      { label: "Оберег Червей (ответ / досрочный шторм PR×5м)", damage: "1d10+PR", damageType: "chemical", damageSubtype: "Tx", penFormula: "5", penetration: 5, propsText: "Tearing, Toxic (2)" }
    ],
    effects: {
      targetScope: "self",
      extraReactions: 1,
      grantedTraits: "Ответ червями в ближнем бою (без траты Реакции); убитые встают зомби",
      specialTags: ["summon", "ignoreArmor"]
    }
  },
  "Nurgle's Rot / Гниль Нургла": {
    targetMode: "aoe",
    profiles: [
      { label: "Гниль Нургла (аура PR×5 м)", damage: "1d10+PR", damageType: "chemical", damageSubtype: "Tx", penFormula: "0", penetration: 0, propsText: "Tainted, Toxic (4)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "poisoned", rounds: "", level: "4", resistChar: "t", resistMod: -30, note: "Игнорирует негерметичную броню; выжившие T−30 или заражаются Гнилью Нургла" }],
      specialTags: ["aura", "ignoreArmor"]
    }
  },
  "Vile Contagion / Гнусное Заражение": {
    targetMode: "ally",
    maxTargets: "½Успехи(окр.▲)",
    profiles: [
      { label: "Аура разносчика Гнили (PR×5 м)", damage: "1d10+PR", damageType: "chemical", damageSubtype: "Tx", penFormula: "0", penetration: 0, propsText: "Tainted, Toxic (4)" }
    ],
    effects: {
      targetScope: "aoe",
      specialTags: ["aura"]
    }
  },
  "Leper's Curse / Проклятье Прокажённого": {
    duration: "7 часов",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "crippling", rounds: "", level: "1", resistChar: "", resistMod: 0, note: "Без урона в Раны: инвертированный бросок 1d10 по таблице C Критических Эффектов" }],
      specialTags: ["ignoreArmor", "ignoreToughness"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. toadSlaanesh — Дисциплина Слаанеш («Жабья Книга Псайкеров», 10 сил)
  // ═══════════════════════════════════════════════════════════════════════════
  "Hysterical Frenzy / Истерическое Безумие": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "all", label: "Истерическое Безумие (в состоянии Ярости)", mod: 6, formula: "", adv: false, dis: false }],
      grantedTraits: "Иммунитет к пост-эффектам наркотиков и контролю разума"
    }
  },
  "She Who Thirst / Та, Что Жаждет": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      fearRating: 3,
      fearAura: true,
      healFormula: "W.b",
      grantedTraits: "Реакция на убийство в ближнем бою: враги проходят Fear (3), псайкер лечит W.b жертвы",
      specialTags: ["antiDaemon"]
    }
  },
  "Sensory Overload / Сенсорная Перегрузка": {
    duration: "Поддержание / 1 час",
    targetMode: "enemy",
    profiles: [
      { label: "Сенсорная Перегрузка (боль от раздражителя)", damage: "1d5", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "helpless", rounds: "", level: "", resistChar: "t", resistMod: -10, note: "При раздражителе T−10 или 1d5 непоглощ. E; летальный → Беспомощен 1 час" }],
      specialTags: ["unsoakable"]
    }
  },
  "Lash Of Slaanesh / Плеть Слаанеш": {
    targetMode: "aoe",
    profiles: [
      { label: "Плеть Слаанеш", damage: "1d10+2*PR", damageType: "rending", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Crippling (PR), Devastating (3), Flush, Spray, Shocking" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "stunned", rounds: "", level: "", resistChar: "t", resistMod: 0, note: "Shocking + Crippling (PR)" }]
    }
  },
  "Delightful Agonies / Восхитительная Агония": {
    targetMode: "self",
    profiles: [
      { label: "Восхитительная Агония (ответ в голову)", damage: "2d10", damageType: "blast", damageSubtype: "", penFormula: "6", penetration: 6, propsText: "Warp Weapon" }
    ],
    effects: {
      targetScope: "self",
      grantedTraits: "Реакция при чтении мыслей/ментальной силе: ответный удар в голову и знание позиции",
      specialTags: ["antiWarp"]
    }
  },
  "Phantasmagoria / Фантасмагория": {
    targetMode: "enemy",
    profiles: [
      { label: "Фантасмагория (разрыв разума в голову за Провал)", damage: "1d10", damageType: "blast", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies",
      grantedTraits: "",
      inflictConditions: [{ key: "frenzied", rounds: "Провалы", level: "", resistChar: "wp", resistMod: -15, note: "Выбор: Ярость (атакует себя) на Провалы р. или 1d10 непоглощ. X в голову за Провал" }],
      specialTags: ["unsoakable", "mindControl"]
    }
  },
  "Fueled By Pain / Запитываемый Болью": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "psy", label: "Запитываемый Болью (экстаз от ранений)", mod: 10, formula: "", adv: false, dis: false }],
      grantedTraits: "Легко ран. +1 тPR / Тяжело ран. +2 тPR / Критически ран. +4 тPR"
    }
  },
  "Touch Of Slaanesh / Прикосновение Слаанеш": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      inflictConditions: [{ key: "stupor", rounds: "", level: "", resistChar: "wp", resistMod: 0, note: "Безоружные атаки получают Dreaming (PR)" }],
      testMods: [{ scope: "charm", label: "Прикосновение Слаанеш (Обаяние / Торговля при касании)", mod: 0, formula: "5*PR", adv: false, dis: false }],
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "dreaming", rating: 0, ratingF: "PR" }]
      }
    }
  },
  "Siren / Сирена": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "fel", label: "Сирена (социальные тесты псайкера против цели)", mod: 0, formula: "10*PR", adv: false, dis: false },
        { scope: "attack", label: "Сирена (атака псайкера: W+0 или отказ; защита псайкера: W+20)", mod: 0, formula: "", adv: false, dis: true }
      ],
      specialTags: ["mindControl", "holo"]
    }
  },
  "Pavane Of Slaanesh / Паване Слаанеш": {
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      fatigueTarget: "1",
      inflictConditions: [{ key: "helpless", rounds: "", level: "", resistChar: "ag", resistMod: 0, note: "За каждый Успех разницы Trade(Dancer) цель теряет Реакции → ОД → +1 Усталость" }],
      specialTags: ["mindControl"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. highSorcery — Высшее Колдовство (Корбук, 10 сил)
  // ═══════════════════════════════════════════════════════════════════════════
  "Hellish Blast / Адский Взрыв": {
    targetMode: "aoe",
    profiles: [
      { label: "Адский Взрыв", damage: "3d10+2*PR", damageType: "energy", damageSubtype: "Fl", penFormula: "10", penetration: 10, propsText: "Blast (PR), Flame, Tearing" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "burning", rounds: "", level: "", resistChar: "ag", resistMod: 0, note: "Адское пламя (Flame)" }]
    }
  },
  "Unbalanced Mind / Разбалансированный Разум": {
    duration: "1 Раунд",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      phenomenaMod: "5*Успехи",
      inflictConditions: [{ key: "stupor", rounds: "1", level: "", resistChar: "wp", resistMod: 0, note: "Отменяет или перенаправляет вражескую силу; жертва вызывает Феномен +5×Успехи" }],
      specialTags: ["dispel", "antiWarp", "aura"]
    }
  },
  "Shattertime / Разбитое Время": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      charBonuses: [
        { stat: "ws", value: 0, formula: "PR" },
        { stat: "bs", value: 0, formula: "PR" },
        { stat: "ag", value: 0, formula: "PR" }
      ],
      rerollRule: "pass",
      grantedTraits: "Выход из потока времени на до PR Раундов (до Успехи раз); враги перебрасывают успешные Избегания",
      specialTags: ["time", "teleport"]
    }
  },
  "Sunder the Veil / Расщепить Завесу": {
    targetMode: "summon",
    effects: {
      targetScope: "aoe",
      veilDelta: 1,
      phenomenaMod: 20,
      testMods: [{ scope: "int", label: "Ритуалы For.Lore(Daemons) в разрыве Завесы", mod: 0, formula: "3*PR", adv: false, dis: false }],
      grantedTraits: "Все силы только Усиленные; Warp Instability авто-успех; 1 низший демон за 4 Успеха",
      specialTags: ["summon", "aura", "antiDaemon"]
    }
  },
  "Blasphemy Made Flesh / Святотатство во Плоти": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      fearRating: 3,
      fearAura: true,
      veilDelta: 1,
      phenomenaMod: 30,
      testMods: [{ scope: "wp", label: "Святотатство во Плоти (атакующий: W−3×PR или замирает)", mod: 0, formula: "-3*PR", adv: false, dis: false }],
      inflictConditions: [{ key: "stupor", rounds: "1", level: "", resistChar: "wp", resistMod: 0, note: "Атакующий при провале W−3×PR теряет действия; все Феномены в 30 м → Прорыв" }]
    }
  },
  "Mantle of the Daemon Prince / Мантия Демон-Принца": {
    duration: "PR+1 Раундов",
    targetMode: "self",
    effects: {
      targetScope: "self",
      fearRating: 3,
      fearAura: true,
      grantedTraits: "Daemonic (½PR окр.▲), Warp Instability, Stuff of Nightmares, Deadly Natural Weapons (2)",
      inflictConditions: [],
      specialTags: ["antiDaemon"]
    }
  },
  "Aegis of Euphedros / Эгида Эфедроса": {
    duration: "PR+1 Раундов",
    targetMode: "self",
    effects: {
      targetScope: "self",
      flyerFormula: "6",
      rerollRule: "phenomena",
      grantedTraits: "Hoverer (6), Incorporeal, Демоны не приближаются ближе 10 м",
      testMods: [{ scope: "psy", label: "Эгида Эфедроса (психотесты; враждебные по псайкеру −10)", mod: 20, formula: "", adv: false, dis: false }],
      weaponBuff: {
        enabled: true, scope: "all",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "warpWeapon", rating: 0 }, { key: "tainted", rating: 0 }]
      },
      specialTags: ["antiDaemon", "antiWarp"]
    }
  },
  "The Murder Sword / Меч Убийства": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "ws", label: "Меч Убийства (против назначенной цели)", mod: 30, formula: "", adv: false, dis: false }],
      weaponBuff: {
        enabled: true, scope: "equipped",
        damageMod: 0, damageFormula: "2*PR", penMod: 0, penFormula: "2*PR", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "warpWeapon", rating: 0 }]
      },
      grantedTraits: "Щиты цели −5×PR против клинка; попадания не перенаправляются; смертельное ранение сжигает 2 Судьбы",
      specialTags: ["dispel"]
    }
  },
  "Wither Hex / Проклятье Праха": {
    duration: "Поддержание",
    targetMode: "enemy",
    charDamageStat: "t",
    charDamageFormula: "2d10+PR",
    effects: {
      targetScope: "enemies",
      fatigueTarget: "1d5",
      inflictConditions: [
        { key: "stunned", rounds: "1", level: "", resistChar: "t", resistMod: -10, note: "2d10+PR урона в S, T и Ag каждый Ход; T=0 — смерть в прах" },
        { key: "fatigued", rounds: "", level: "1d5", resistChar: "t", resistMod: -10, note: "1d5 Усталости каждый Ход при поражении во встречном тесте" }
      ]
    }
  },
  "Primordial Annihilation / Изначальное Уничтожение": {
    targetMode: "aoe",
    profiles: [
      { label: "Изначальное Уничтожение", damage: "PRd10", damageType: "energy", damageSubtype: "Fl", penFormula: "0", penetration: 0, propsText: "Blast (10*PR), Flame, Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      veilDelta: 2,
      phenomenaMod: 50,
      inflictConditions: [{ key: "burning", rounds: "", level: "", resistChar: "ag", resistMod: 0, note: "Только Усиленный режим; поражает и бездушные объекты; автоматически 2 Прорыва" }],
      specialTags: ["aura"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. toadInquisition — Дисциплина Инквизиции («Книга Трона Revised», 14 сил)
  // ═══════════════════════════════════════════════════════════════════════════
  "Castigation / Кара": {
    targetMode: "enemy",
    profiles: [
      { label: "Кара (Cor.b цели, макс. 10)", damage: "1d10+2*Cor.b", damageType: "energy", damageSubtype: "Fl", penFormula: "PR", penetration: 0, propsText: "Flame (1d10+2*Cor.b)" },
      { label: "Кара (против Демонов)", damage: "1d10+2*Cor.b", damageType: "energy", damageSubtype: "Fl", penFormula: "PR", penetration: 0, propsText: "Flame (1d10+2*Cor.b), Sanctified" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "burning", rounds: "", level: "", resistChar: "ag", resistMod: 0, note: "Очищающее пламя (Sanctified против Демонов)" }],
      specialTags: ["antiDaemon"]
    }
  },
  "Dominate / Доминация": {
    duration: "PR Раундов",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      charValueBonuses: [
        { stat: "ws", value: 0, formula: "PR" },
        { stat: "bs", value: 0, formula: "PR" },
        { stat: "s", value: 0, formula: "PR" },
        { stat: "t", value: 0, formula: "PR" },
        { stat: "ag", value: 0, formula: "PR" },
        { stat: "int", value: 0, formula: "PR" },
        { stat: "per", value: 0, formula: "PR" },
        { stat: "wp", value: 0, formula: "PR" },
        { stat: "fel", value: 0, formula: "PR" },
        { stat: "inf", value: 0, formula: "PR" }
      ],
      grantedTraits: "Срывает Демоническое Владычество; демон атакует бывшего демонолога PR Раундов",
      specialTags: ["antiDaemon", "mindControl"]
    }
  },
  "Mental Interrogation / Психический Допрос": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      corGain: "1",
      testMods: [{ scope: "interrogate", label: "Психический Допрос (макс. +30 с талантами; W+30 или +1 Порча)", mod: 0, formula: "min(30,5*PR)", adv: false, dis: false }]
    }
  },
  "Psychic Fortitude / Психическая Стойкость": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      armourFormula: "½W.b(окр.▲)",
      grantedTraits: "Поглощение от психосил, демонов и Warp Weapon: T.b + ½W.b(окр.▲)",
      specialTags: ["antiDaemon", "antiWarp"]
    }
  },
  "Psychic Pursuit / Психическая Погоня": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [{ scope: "awareness", label: "Психическая Погоня (отслеживание души до PR×10 км)", mod: 30, formula: "", adv: true, dis: false }],
      grantedTraits: "Псайкер получает ½ непоглощённого урона от Warp Weapon по цели",
      specialTags: ["divination"]
    }
  },
  "Ascertainment / Выяснение": {
    targetMode: "enemy",
    charDamageStat: "int",
    charDamageFormula: "1d10",
    effects: {
      targetScope: "enemies",
      grantedTraits: "Мгновенный Mind Probe (4 Хода); 1d10 врем. урона в I и W цели и псайкеру",
      specialTags: ["divination", "mindControl"]
    }
  },
  "Divine Pronouncement / Божественное Изречение": {
    targetMode: "aoe",
    profiles: [
      { label: "Божественное Изречение (изгнание Демонов)", damage: "2d10", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Sanctified" }
    ],
    effects: {
      targetScope: "enemies",
      fearRating: 3,
      fearAura: true,
      grantedTraits: "",
      specialTags: ["antiDaemon", "aura", "unsoakable"]
    }
  },
  "His Will Be Done / Его Воля Исполнится": {
    targetMode: "weapon",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      weaponBuff: {
        enabled: true, scope: "all",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "sanctified", rating: 0 }, { key: "extreme", rating: 9 }]
      },
      grantedTraits: "Против Демонов и Еретиков-Астартес порог снижается до Extreme (8)",
      specialTags: ["antiDaemon"]
    }
  },
  "Purgatus / Очищение": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "stupor", rounds: "min(4,1+floor((Cor.b+Провалы)/2))", level: "", resistChar: "wp", resistMod: 10, note: "В конце Хода W+0 для выхода; Еретики-Астартес +40; демоны/Inf 70+ иммунны" }],
      specialTags: ["antiDaemon", "mindControl"]
    }
  },
  "Scourging / Бичевание": {
    targetMode: "enemy",
    profiles: [
      { label: "Бичевание (основные молнии, Cor > 20)", damage: "1d10+Cor.b", damageType: "energy", damageSubtype: "El", penFormula: "PR", penetration: 0, propsText: "Arc (7/1d10+PR), Warp Weapon" },
      { label: "Бичевание (вторичная дуга Arc)", damage: "1d10+PR", damageType: "energy", damageSubtype: "El", penFormula: "2", penetration: 2, propsText: "Arc (8/1d10), Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["antiDaemon"]
    }
  },
  "Word of the Emperor / Слово Императора": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      fearRating: 2,
      fearAura: true,
      testMods: [{ scope: "all", label: "Слово Императора (иммунные к Страху при провале W+20)", mod: -10, formula: "", adv: false, dis: false }],
      specialTags: ["antiDaemon", "aura"]
    }
  },
  "Destroy Daemon / Уничтожь Демона": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "sanctified", rating: 0 }]
      },
      grantedTraits: "Истинная Смерть демонам (рукопашные / Sanctified / Force атаки ниже −(Макс.Ран+1))",
      specialTags: ["antiDaemon"]
    }
  },
  "Psychic Barrage / Психический Обстрел": {
    targetMode: "aoe",
    profiles: [
      { label: "Психический Обстрел (хор псайкеров, X союзников)", damage: "2d10+PR+3*X", damageType: "energy", damageSubtype: "", penFormula: "PR+2*X", penetration: 0, propsText: "Blast (PR+3*X), Wrecker (X)" }
    ],
    effects: {
      targetScope: "enemies",
      grantedTraits: "Каждый присоединившийся псайкер (X ≤ бPR) получает +1 Усталость и не колдует 2 Раунда",
      specialTags: ["aura"]
    }
  },
  "Power Through Knowledge / Сила Через Знание": {
    targetMode: "aoe",
    maxTargets: "½PR(окр.▲)",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "int", label: "Сила Через Знание (общие Lore/Linguistics до +20)", mod: 20, formula: "", adv: false, dis: false }],
      grantedTraits: "Делит до ½PR(окр.▲) навыков Lore/Linguistics между союзниками в ауре (макс. +20)",
      specialTags: ["aura", "divination", "antiDaemon"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 8. cryomancy — Криомантия (11 сил)
  // ═══════════════════════════════════════════════════════════════════════════
  "Psychic Ice / Психический Лёд": {
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      testMods: [{ scope: "athletics", label: "Психический Лёд (изморозь, Трудный Ландшафт)", mod: -10, formula: "", adv: false, dis: false }],
      grantedTraits: "Температура −5×PR° (мин. −40°); стрелковое −1 Надёжность (−2 E(Ls)); гасит мелкое пламя",
      specialTags: ["aura", "immuneFlame", "antiLaser"]
    }
  },
  "Cold Blood / Холодная Кровь": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "awareness", label: "Холодная Кровь (снег/вьюга не мешают обзору)", mod: 10, formula: "", adv: false, dis: false }],
      grantedTraits: "Иммунитет к экстремальному холоду; игнорирует снег/лёд"
    }
  },
  "Architect of Ice / Архитектор Льда": {
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      armourAll: 8,
      inflictConditions: [{ key: "helpless", rounds: "", level: "", resistChar: "t", resistMod: 20, note: "Заключаемые в лёд: Snare (−2), при провале T+20 или Гипотермия" }],
      grantedTraits: "Ледяные укрытия (1 м³ = AP 8; E(Fl) −2 AP)",
      specialTags: ["aura", "summon"]
    }
  },
  "Ice Grasp / Ледяная Хватка": {
    duration: "½PR(окр.▲) Раундов",
    targetMode: "enemy",
    profiles: [
      { label: "Ледяная Хватка (при 6+ Успехах, в торс)", damage: "PR", damageType: "rending", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies",
      fatigueTarget: "1",
      inflictConditions: [{ key: "fatigued", rounds: "½PR(окр.▲)", level: "1", resistChar: "t", resistMod: 0, note: "Гипотермия на ½PR(окр.▲) Раундов; 6+ Успехов → PR непоглощ. R в торс" }],
      specialTags: ["unsoakable"]
    }
  },
  "Glacial Carapace / Ледниковый Панцирь": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      armourFormula: "PR",
      grantedTraits: "Нивелирует Flame/Crippling/Concussive/Snare (−1 AP при ударе); без Thermal — T+0 или Гипотермия",
      specialTags: ["immuneFlame", "dispel"]
    }
  },
  "Icy Veins / Ледяные Жилы": {
    targetMode: "enemy",
    profiles: [
      { label: "Ледяные Жилы (открытая плоть, непоглощ.)", damage: "1d5+PR", damageType: "rending", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" },
      { label: "Ледяные Жилы (камень / рокрит)", damage: "PRd10", damageType: "impact", damageSubtype: "Cr", penFormula: "10", penetration: 10, propsText: "Wrecker (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      armourFormula: "-PR",
      inflictConditions: [{ key: "fatigued", rounds: "", level: "1", resistChar: "t", resistMod: -10, note: "Твёрдая броня −PR AP; открытая плоть T−10 или Гипотермия" }],
      specialTags: ["unsoakable"]
    }
  },
  "Cocytus / Коцит": {
    targetMode: "enemy",
    profiles: [
      { label: "Коцит (ледяная тюрьма)", damage: "1d10+2*PR", damageType: "rending", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Snare (PR), Crippling (3)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "helpless", rounds: "", level: "", resistChar: "s", resistMod: 0, note: "Snare (PR) + удушье; только тест S для освобождения" },
        { key: "crippling", rounds: "", level: "3", resistChar: "", resistMod: 0, note: "Crippling (3)" }
      ]
    }
  },
  "Winter Claws / Когти Зимы": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      clearConditions: ["crippling"],
      grantedTraits: "Deadly Natural Weapons (0, Когти Зимы); урон от Crippling → T+0 или Гипотермия",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "rending", damageSubtype: "",
        addProps: [{ key: "force", rating: 0 }, { key: "crippling", rating: 0, ratingF: "½PR(окр.▲)" }]
      },
      specialTags: ["dispel"]
    }
  },
  "Boreas / Борей": {
    targetMode: "aoe",
    profiles: [
      { label: "Борей (ледяное дыхание)", damage: "1d10+2*PR", damageType: "rending", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Spray, Linger (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "fatigued", rounds: "", level: "1", resistChar: "t", resistMod: -10, note: "Раненые: T−10 или Гипотермия; остающийся шаблон — Трудный Ландшафт −10" }]
    }
  },
  "Blizzard / Метель": {
    targetMode: "aoe",
    profiles: [
      { label: "Град Метели (Полное действие)", damage: "1d10+PR", damageType: "impact", damageSubtype: "Cr", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "attack", label: "Метель (физ. действия с распознаванием цели >2 м)", mod: -20, formula: "", adv: false, dis: false },
        { scope: "awareness", label: "Метель (обзор заблокирован далее 2 м)", mod: -20, formula: "", adv: false, dis: false }
      ],
      specialTags: ["aura"]
    }
  },
  "The Beast of Winter / Зимний Зверь": {
    targetMode: "summon",
    profiles: [
      { label: "Когти Зимнего Зверя", damage: "1d10+2", damageType: "rending", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Crippling (½PR(окр.▲))" }
    ],
    effects: {
      targetScope: "aoe",
      grantedTraits: "Natural Armour (PR), Regeneration (½PR окр.▲), Stuff of Nightmares, Quadruped, From Beyond",
      specialTags: ["summon"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 9. technomancy — Техномантия (11 сил)
  // ═══════════════════════════════════════════════════════════════════════════
  "Eureka / Эврика": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "techUse", label: "Эврика (Tech-Use / Trade / Lore по технологиям)", mod: 0, formula: "5*PR", adv: false, dis: false }]
    }
  },
  "Binary Oracle / Бинарный Оракул": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "techUse", label: "Бинарный Оракул (общение на бинарном канте)", mod: 10, formula: "", adv: false, dis: false }],
      grantedTraits: "Понимает бинарный кант и бинарный код без имплантов Механикум",
      specialTags: ["techDisrupt"]
    }
  },
  "Machine Heal / Машинное Исцеление": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      healFormula: "Успехи",
      grantedTraits: "Мгновенный ремонт духа машины (1 Рана / Структура за Успех)",
      specialTags: ["techDisrupt"]
    }
  },
  "Knowledge Absorption / Поглощение Знаний": {
    targetMode: "utility",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "int", label: "Поглощение Знаний (чтение носителей, игнор шифрования)", mod: 20, formula: "", adv: false, dis: false }],
      specialTags: ["divination", "techDisrupt"]
    }
  },
  "Sate Machine Hunger / Утоление Машинного Голода": {
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      grantedTraits: "Технологические устройства в ауре не тратят топливо и энергию",
      specialTags: ["aura", "techDisrupt"]
    }
  },
  "Boon of the Machine / Дар Машины": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      testMods: [{ scope: "techUse", label: "Дар Машины (Best.Q, тесты использования кроме атак)", mod: 0, formula: "2*PR", adv: false, dis: false }],
      weaponBuff: {
        enabled: true, scope: "equipped",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "reliable", rating: 0 }]
      },
      specialTags: ["techDisrupt"]
    }
  },
  "Warp-Metal / Варп-Металл": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      armourAll: 2,
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 2, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "reinforced", rating: 0 }]
      },
      grantedTraits: "За Успех: броня AP 6 / +2 AP жёсткой брони / примитивное оружие с Hardened+Mono+Reinforced",
      specialTags: ["dispel", "techDisrupt"]
    }
  },
  "Scrapcode Curse / Проклятье Скрапкода": {
    targetMode: "aoe",
    profiles: [
      { label: "Проклятье Скрапкода (ЭМИ-взрыв)", damage: "", damageType: "energy", damageSubtype: "El", penFormula: "0", penetration: 0, propsText: "Blast (PR), Haywire (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      grantedTraits: "Броски Haywire +1 за каждые 3 PR; демонические машины иммунны",
      specialTags: ["antiDaemon", "techDisrupt"]
    }
  },
  "Subdue Machine / Подчинение Машины": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "helpless", rounds: "", level: "", resistChar: "s", resistMod: 0, note: "Подчиняет все устройства (Размер ≤1) или ½PR(окр.▲) систем; силовая броня: встречный S каждый Ход" }],
      specialTags: ["mindControl", "techDisrupt"]
    }
  },
  "Uprising of Metal / Восстание Металла": {
    duration: "2*PR Раундов",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      grantedTraits: "Ожившая подвижная машина (хар-ки 3d10+20+3×PR), враждебна всем (приоритет — бывшие пилоты)",
      specialTags: ["mindControl", "techDisrupt", "summon"]
    }
  },
  "Mechromancy / Мехромантия": {
    targetMode: "ally",
    profiles: [
      { label: "Взрыв машины при уничтожении", damage: "1d10+2*PR", damageType: "energy", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Blast (PR), Tearing" }
    ],
    effects: {
      targetScope: "self",
      healFormula: "2*PR",
      inflictConditions: [{ key: "stupor", rounds: "", level: "", resistChar: "", resistMod: 0, note: "Тело псайкера в Ступоре, сознание управляет остовом (Размер ≤4)" }],
      specialTags: ["dispel", "techDisrupt", "mindControl"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 10. geomancy — Геомантия (11 сил)
  // ═══════════════════════════════════════════════════════════════════════════
  "Tremor Sense / Чувство Дрожи": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [{ scope: "awareness", label: "Чувство Дрожи (объекты на земле/камне в PR×25м)", mod: 20, formula: "", adv: true, dis: false }],
      grantedTraits: "Unnatural Senses (PR×25 м, вибрации по земле; танки PR×50 м, артиллерия PR×1 км)",
      specialTags: ["aura", "divination"]
    }
  },
  "Rockfist / Каменный Кулак": {
    targetMode: "enemy",
    profiles: [
      { label: "Каменный Кулак", damage: "1d10+2*PR", damageType: "impact", damageSubtype: "Cr", penFormula: "0", penetration: 0, propsText: "Concussive (½PR(окр.▲))" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "stunned", rounds: "", level: "", resistChar: "t", resistMod: 0, note: "Concussive (½PR окр.▲)" }]
    }
  },
  "Earth Mould / Формирование Земли": {
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      armourAll: 16,
      inflictConditions: [{ key: "helpless", rounds: "", level: "", resistChar: "s", resistMod: -30, note: "Заключение в землю/камень/кристалл: Snare (3)" }],
      grantedTraits: "Укрытия: земля AP 8, камень AP 16, кристалл AP 24",
      specialTags: ["aura", "summon"]
    }
  },
  "Ley-Leach / Лей-Поглощение": {
    duration: "10 минут",
    targetMode: "ally",
    maxTargets: "½PR(окр.▲)",
    effects: {
      targetScope: "allies",
      healFormula: "PR",
      clearFatigue: "½PR(окр.▲)",
      clearConditions: ["poisoned"],
      grantedTraits: "Иммунитет к ядам, болезням, холоду, жаре и вакууму (истощает лей-линии в 5 км)"
    }
  },
  "Impale / Пронзание": {
    targetMode: "enemy",
    profiles: [
      { label: "Пронзание (каменные шипы)", damage: "1d10+2*PR", damageType: "rending", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Piercing, Primitive" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "helpless", rounds: "", level: "", resistChar: "s", resistMod: 0, note: "S/Athletics −3×PR+5×Размер или сдвиг / пришпиливание к опоре" }]
    }
  },
  "Earthshield / Щит Земли": {
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      armourFormula: "2*PR",
      extraReactions: 1,
      grantedTraits: "До ½PR(окр.▲) раз/Раунд: полное Укрытие AP 2×PR на пути видимой атаки",
      specialTags: ["aura"]
    }
  },
  "Stonewalker / Камнеходец": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      grantedTraits: "Burrower (PR), игнорирование Трудного Ландшафта от обломков и землетрясений"
    }
  },
  "Rockmaw / Каменная Пасть": {
    targetMode: "enemy",
    profiles: [
      { label: "Каменная Пасть", damage: "2d10+PR", damageType: "rending", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Primitive, Snare (½PR(окр.▲))" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "helpless", rounds: "", level: "", resistChar: "s", resistMod: 0, note: "Провал Snare (½PR окр.▲) — затягивает под землю (только тест S)" }]
    }
  },
  "Demolition / Снос": {
    targetMode: "aoe",
    profiles: [
      { label: "Снос (по земле/камню/кристаллу)", damage: "2*PRd10+10", damageType: "impact", damageSubtype: "Cr", penFormula: "0", penetration: 0, propsText: "Blast (5*PR), Wrecker (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["techDisrupt"]
    }
  },
  "Worldwrithe / Терзатель Мира": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "athletics", label: "Терзатель Мира (Трудный Ландшафт −20)", mod: -20, formula: "", adv: false, dis: false },
        { scope: "ag", label: "Терзатель Мира (удержание равновесия при сдвиге)", mod: -20, formula: "", adv: false, dis: false }
      ],
      grantedTraits: "Перемещение сферы земли PR×5м на PR×10м Свободным действием",
      specialTags: ["aura"]
    }
  },
  "Landquake / Сотрясение": {
    targetMode: "aoe",
    profiles: [
      { label: "Сотрясение (по Лежащим, без Избегания)", damage: "2d10+2*PR", damageType: "impact", damageSubtype: "Cr", penFormula: "0", penetration: 0, propsText: "Concussive (0)" },
      { label: "Сотрясение (по каменным объектам)", damage: "2*PRd10", damageType: "impact", damageSubtype: "Cr", penFormula: "0", penetration: 0, propsText: "Wrecker (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "attack", label: "Сотрясение (заземлённые: физ. действия)", mod: -20, formula: "", adv: false, dis: false },
        { scope: "athletics", label: "Сотрясение (Трудный Ландшафт −40)", mod: -40, formula: "", adv: false, dis: false }
      ],
      specialTags: ["aura", "autoHit"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 11. void — Дисциплина Пустоты (8 сил)
  // ═══════════════════════════════════════════════════════════════════════════
  "Ward the Chill / Оберег от стужи": {
    targetMode: "ally",
    maxTargets: "1+Успехи",
    effects: {
      targetScope: "allies",
      grantedTraits: "Пузырь тепла и воздуха: выживание в вакууме для псайкера и Успехи союзников",
      specialTags: ["void", "aura"]
    }
  },
  "Embrace of Emptiness / Объятия пустоты": {
    duration: "До PR дней (стазис)",
    targetMode: "utility",
    effects: {
      targetScope: "target",
      fatigueTarget: "1",
      clearConditions: ["bleeding", "haemorrhaging"],
      inflictConditions: [{ key: "fatigued", rounds: "1", level: "1", resistChar: "t", resistMod: 0, note: "Сопротивляющаяся цель: −50% SPD; при согласии или потере сознания — стазис до PR дней" }],
      specialTags: ["time", "void"]
    }
  },
  "The Void’s Touch / Прикосновение пустоты": {
    targetMode: "enemy",
    profiles: [
      { label: "Прикосновение пустоты (полоса инея)", damage: "1d5+PR", damageType: "energy", damageSubtype: "", penFormula: "6+PR", penetration: 0, propsText: "Flush" }
    ],
    effects: {
      targetScope: "enemies",
      fatigueTarget: "1",
      inflictConditions: [{ key: "fatigued", rounds: "1", level: "1", resistChar: "t", resistMod: 0, note: "Получивший урон: T+0 или −50% SPD; Dodge −5×Успехи на той же поверхности" }],
      specialTags: ["void"]
    }
  },
  "Quest for Warmth / Поиск тепла": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "awareness", label: "Поиск тепла (обнаружение разумов в 2 ПЕ×PR)", mod: 0, formula: "", adv: true, dis: false },
        { scope: "wp", label: "Поиск тепла (против враждебных психосил)", mod: -20, formula: "", adv: false, dis: false }
      ],
      specialTags: ["void", "divination"]
    }
  },
  "Breathstealing Barrage / Оглушающий град": {
    targetMode: "enemy",
    maxTargets: "PR",
    profiles: [
      { label: "Оглушающий град (разряд пустоты)", damage: "1d10+PR", damageType: "energy", damageSubtype: "", penFormula: "4+PR", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies",
      fatigueTarget: "1",
      inflictConditions: [{ key: "fatigued", rounds: "", level: "1", resistChar: "t", resistMod: 0, note: "+уровень Усталости цели к урону; 1+floor(Успехи/2) разрядов (макс. PR)" }],
      specialTags: ["void"]
    }
  },
  "Black Sleep / Чёрное бездействие": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      fatigueSelf: "1",
      fatigueTarget: "1+floor(Провалы/3)",
      inflictConditions: [
        { key: "fatigued", rounds: "", level: "1+floor(Провалы/3)", resistChar: "wp", resistMod: 0, note: "Радиус PR м (живые цели кроме демонов и машин)" },
        { key: "unconscious", rounds: "", level: "", resistChar: "wp", resistMod: 0, note: "Потерявшую сознание цель можно заморозить (выживает в вакууме, I-урон игнорирует T.b)" }
      ],
      specialTags: ["void", "aura"]
    }
  },
  "Void Substantiation / Поддержка пустоты": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      grantedTraits: "Resistance (Cold), Resistance (Poisons), Иммунитет к вакууму и удушью",
      testMods: [{ scope: "ws", label: "Поддержка пустоты (атакующий в ближнем бою: T−5×Успехи или −10 и +1 Уст.)", mod: -10, formula: "", adv: false, dis: false }],
      specialTags: ["void"]
    }
  },
  "Freeze the Soul / Замораживание души": {
    targetMode: "aoe",
    profiles: [
      { label: "Замораживание души (ледяной взрыв)", damage: "2d10+PR", damageType: "energy", damageSubtype: "", penFormula: "6+PR", penetration: 0, propsText: "Blast (2*PR), Snare (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "helpless", rounds: "", level: "", resistChar: "ag", resistMod: 0, note: "Snare (PR) ледяной коркой; +уровень Усталости цели к урону" }],
      specialTags: ["void"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 12. toadBeastmen — Дисциплина Зверолюдов («Жабья Книга Псайкеров», 16 сил)
  // ═══════════════════════════════════════════════════════════════════════════
  "Predator’s Cunning / Хитрость Хищника": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      grantedTraits: "Sentry, Зрение сквозь туман, дым и обычную темноту",
      testMods: [
        { scope: "per", label: "Хитрость Хищника (обоняние и слух)", mod: 0, formula: "5*PR", adv: false, dis: false },
        { scope: "awareness", label: "Хитрость Хищника (обнаружение кровоточащих / по запаху)", mod: 0, formula: "", adv: true, dis: false }
      ]
    }
  },
  "Boneshard Volley / Залп Костных Обломков": {
    targetMode: "enemy",
    profiles: [
      { label: "Залп Костных Обломков", damage: "1d10+4+PR", damageType: "rending", damageSubtype: "", penFormula: "4", penetration: 4, propsText: "Razor Sharp, Scatter, Toxic (1)" }
    ],
    effects: {
      targetScope: "enemies"
    }
  },
  "Herd Unity / Единство Стада": {
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      initMod: 2,
      testMods: [
        { scope: "wp", label: "Единство Стада (тесты W)", mod: 10, formula: "", adv: false, dis: false },
        { scope: "fear", label: "Единство Стада (против Страха)", mod: 10, formula: "", adv: false, dis: false }
      ],
      grantedTraits: "Реакция: перераспределить 1 непоглощённый урон между существами в ауре",
      specialTags: ["aura"]
    }
  },
  "Call Of Feral Kin / Зов Дикой Родни": {
    duration: "1 час",
    targetMode: "summon",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      grantedTraits: "Призыв ближайших диких зверей (Int ≤ 2×PR, Размер ≤ ceil(PR/3)) на 1 час",
      specialTags: ["summon"]
    }
  },
  "Viletide / Гнилостная Волна": {
    targetMode: "aoe",
    profiles: [
      { label: "Гнилостная Волна", damage: "1d10+T.b+PR", damageType: "chemical", damageSubtype: "Tx", penFormula: "4", penetration: 4, propsText: "Corrosive (2), Flush, Toxic (0), Spray" }
    ],
    effects: {
      targetScope: "enemies",
      fatigueTarget: "1",
      inflictConditions: [{ key: "fatigued", rounds: "", level: "1", resistChar: "t", resistMod: 0, note: "При непоглощённом уроне T+0 или +1 Усталость за каждый нечётный Провал" }]
    }
  },
  "Amber Pelt / Янтарная Шкура": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      armourFormula: "2*PR",
      speedMod: -3,
      grantedTraits: "Natural Armour (2×PR, защищает от Warp Weapon), Иммунитет к Corrosive/Crippling/Piercing"
    }
  },
  "Flock Of Doom / Стая Погибели": {
    targetMode: "aoe",
    profiles: [
      { label: "Стая Погибели (в сочленение, без Избегания)", damage: "1d10+PR", damageType: "rending", damageSubtype: "", penFormula: "1", penetration: 1, propsText: "Tearing" }
    ],
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "bs", label: "Стая Погибели (хлопанье крыльев)", mod: -10, formula: "", adv: false, dis: false },
        { scope: "per", label: "Стая Погибели (какофония)", mod: -10, formula: "", adv: false, dis: false }
      ],
      specialTags: ["summon", "autoHit", "aura"]
    }
  },
  "Wyrd-Bones / Колдовские Кости": {
    duration: "PR Раундов",
    targetMode: "self",
    effects: {
      targetScope: "self",
      phenomenaMod: -5,
      testMods: [{ scope: "psy", label: "Колдовские Кости (раздавить костяной осколок)", mod: 10, formula: "", adv: false, dis: false }],
      grantedTraits: "Добывает T.b (или Cor.b) осколков: +10 к психотесту и −5 к шансу Феномена",
      specialTags: ["forceFocus", "dispel"]
    }
  },
  "Savage Onslaught / Дикий Натиск": {
    targetMode: "ally",
    maxTargets: "PR+1",
    effects: {
      targetScope: "allies",
      charBonuses: [{ stat: "s", value: 2, formula: "" }],
      charValueBonuses: [
        { stat: "s", value: 0, formula: "3*PR" },
        { stat: "t", value: 0, formula: "3*PR" }
      ],
      grantedTraits: "Ярость, Brutal Charge (+PR); при развеивании +2 Усталости и потеря Реакций на 2 р.",
      specialTags: ["dispel"]
    }
  },
  "Curse Of The Weakling / Проклятие Слабака": {
    targetMode: "enemy",
    maxTargets: "PR+1",
    effects: {
      targetScope: "enemies",
      charValueBonuses: [
        { stat: "t", value: 0, formula: "-3*PR" },
        { stat: "s", value: -10, formula: "" }
      ],
      inflictConditions: [{ key: "helpless", rounds: "", level: "", resistChar: "t", resistMod: 0, note: "Если T падает до 0 от проклятия — паралич вместо смерти" }]
    }
  },
  "Pelt Of Midnight / Шкура Полуночи": {
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      rerollRule: "fail",
      testMods: [
        { scope: "stealth", label: "Шкура Полуночи (Скрытность в сумерках/тьме/природе)", mod: 0, formula: "5*PR", adv: false, dis: false },
        { scope: "dodge", label: "Шкура Полуночи (стрельба по целям −20 без Dark Sight; переброс Dodge 1/р)", mod: 20, formula: "", adv: false, dis: false }
      ],
      specialTags: ["invisibility"]
    }
  },
  "Carrion Renewal / Возобновление Падалью": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      healFormula: "T.b+PR",
      clearFatigue: "PR",
      clearConditions: ["poisoned"],
      grantedTraits: "Ритуальные органы трупа (T.b шт.): лечат T.b+PR Ран, снимают PR Усталости и 1 яд"
    }
  },
  "Stomp Of The Great Beast / Топот Великого Зверя": {
    targetMode: "aoe",
    profiles: [
      { label: "Топот Великого Зверя", damage: "2d10+PR", damageType: "impact", damageSubtype: "Cr", penFormula: "4", penetration: 4, propsText: "Blast (3*PR), Wrecker (½PR(окр.▼))" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "prone", rounds: "", level: "", resistChar: "s", resistMod: -20, note: "S−20 (транспорт Operate−20) или сбитие с ног; Трудный Ландшафт −20 до конца боя" }]
    }
  },
  "Claws Of The Warp Beast / Когти Варп-Зверя": {
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "2*PR", penMod: 0, penFormula: "PR", rangeMod: 0,
        damageType: "rending", damageSubtype: "",
        addProps: [
          { key: "force", rating: 0 },
          { key: "razorSharp", rating: 0 },
          { key: "reinforced", rating: 0 },
          { key: "powerField", rating: 0 }
        ]
      }
    }
  },
  "Bellow of the Herd-Storm / Рев Стадного Шторма": {
    targetMode: "aoe",
    profiles: [
      { label: "Рёв Стадного Шторма", damage: "1d10+2*PR", damageType: "impact", damageSubtype: "", penFormula: "4", penetration: 4, propsText: "Flush, Spray, Shocking, Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "prone", rounds: "", level: "", resistChar: "s", resistMod: -30, note: "Отбрасывает на 2×Провалы м" },
        { key: "stunned", rounds: "", level: "", resistChar: "t", resistMod: 0, note: "Штраф −3×PR на тест против Shocking" }
      ]
    }
  },
  "Mantle Of The Alpha / Мантия Альфы": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      charValueBonuses: [
        { stat: "ws", value: 0, formula: "2*PR" },
        { stat: "bs", value: 0, formula: "2*PR" },
        { stat: "s", value: 0, formula: "2*PR" },
        { stat: "t", value: 0, formula: "2*PR" },
        { stat: "ag", value: 0, formula: "2*PR" },
        { stat: "int", value: 0, formula: "2*PR" },
        { stat: "per", value: 0, formula: "2*PR" },
        { stat: "wp", value: 0, formula: "2*PR" },
        { stat: "fel", value: 0, formula: "2*PR" },
        { stat: "inf", value: 0, formula: "2*PR" }
      ],
      woundsFormula: "PR",
      extraReactions: 1,
      rerollRule: "fail",
      testMods: [
        { scope: "all", label: "Мантия Альфы (подчинённым +PR ко всем тестам)", mod: 0, formula: "PR", adv: false, dis: false },
        { scope: "command", label: "Мантия Альфы (+PR Успехов Командования зверолюдьми)", mod: 0, formula: "10*PR", adv: false, dis: false }
      ],
      grantedTraits: "Псайкеру +1 ОД и 1 переброс/раунд; подчинённым +PR Макс. Ран и иммунитет к Страху/Подавлению",
      specialTags: ["immuneFear", "aura"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 13. toadBroodMind — Разум Выводка («Жабья Книга Псайкеров», 8 сил)
  // ═══════════════════════════════════════════════════════════════════════════
  "Mass Hypnosis / Массовый Гипноз": {
    targetMode: "enemy",
    maxTargets: "PR+3",
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "stupor", rounds: "", level: "", resistChar: "wp", resistMod: -10, note: "Транс Патриарха пока поддерживается" },
        { key: "helpless", rounds: "", level: "", resistChar: "wp", resistMod: -10, note: "Полностью беспомощны в гипнозе" }
      ],
      specialTags: ["mindControl"]
    }
  },
  "Mental Onslaught / Ментальный Натиск": {
    targetMode: "enemy",
    charDamageStat: "int",
    charDamageFormula: "3d10+PR",
    profiles: [
      { label: "Разрыв мозга (при падении I или W до 0, в голову)", damage: "2d10", damageType: "blast", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies",
      grantedTraits: "3d10+PR урона одновременно в I и W; при обнулении → 2d10 непоглощ. X в голову",
      specialTags: ["unsoakable", "ignoreArmor", "ignoreToughness"]
    }
  },
  "Might From Beyond / Сила Не От Мира Сего": {
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      charValueBonuses: [
        { stat: "ws", value: 10, formula: "" },
        { stat: "s", value: 10, formula: "" }
      ],
      inflictConditions: [],
      grantedTraits: "+10 к ½PR(окр.▲) выбранным хар-кам генокультистов (при гибели псайкера W−20 или Оглушение)",
      specialTags: ["aura"]
    }
  },
  "Mind Control / Контроль Сознание": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "stupor", rounds: "", level: "", resistChar: "wp", resistMod: 0, note: "Полное подчинение (вкл. атаку союзников и суицидальные приказы); тест освобождения в конце Хода" }],
      specialTags: ["mindControl"]
    }
  },
  "Psionic Blast / Псионический Взрыв": {
    targetMode: "aoe",
    profiles: [
      { label: "Псионический Взрыв", damage: "2d10+3*PR", damageType: "energy", damageSubtype: "", penFormula: "3*PR", penetration: 0, propsText: "Blast (PR), Tearing" }
    ],
    effects: {
      targetScope: "enemies"
    }
  },
  "Psionic Cascade / Псионический Каскад": {
    targetMode: "aoe",
    profiles: [
      { label: "Псионический Каскад (1 взрыв за каждый нечётный Успех)", damage: "2d10+2*PR", damageType: "energy", damageSubtype: "", penFormula: "3*PR", penetration: 0, propsText: "Blast (PR), Tearing" }
    ],
    effects: {
      targetScope: "enemies"
    }
  },
  "Psionic Shield / Псионический Щит": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      forceFieldFormula: "4*PR",
      shieldNature: "warp",
      shieldType: "dome",
      grantedTraits: "С Патриархом Генокульта в радиусе усиливается до 1–6×PR/—"
    }
  },
  "Psychic Stimulus / Психические Стимулы": {
    targetMode: "weapon",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      grantedTraits: "Everything a Weapon, баланс ≥ −1, Быстрая Атака импровизированным оружием без таланта",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "mighty", rating: 0 }, { key: "reinforced", rating: 0 }]
      }
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 14. toadBeasthead — Дисциплина Звероголовых («Жабья Книга Псайкеров», 8 сил)
  // ═══════════════════════════════════════════════════════════════════════════
  "Beastscent / Звериный Нюх": {
    targetMode: "aoe",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "awareness", label: "Звериный Нюх (тесты Нюха и обнаружение засад)", mod: 40, formula: "", adv: false, dis: false },
        { scope: "t", label: "Звериный Нюх (сопротивление вдыхаемым Ядам)", mod: -10, formula: "", adv: false, dis: false }
      ],
      specialTags: ["aura", "divination"]
    }
  },
  "Bitin’ Jaws / Кусущие Пасти": {
    targetMode: "enemy",
    profiles: [
      { label: "Кусущие Пасти (укус при Напролом)", damage: "1d10+3*PR", damageType: "rending", damageSubtype: "", penFormula: "2*PR", penetration: 0, propsText: "Tearing" }
    ],
    effects: {
      targetScope: "self",
      grantedTraits: "Deadly Natural Weapons (2×PR, Укус; прогрызает преграды с AP < Pen)",
      testMods: [{ scope: "athletics", label: "Кусущие Пасти (Напролом +3×PR; 5+ Провалов цели → 2 укуса)", mod: 0, formula: "3*PR", adv: false, dis: false }]
    }
  },
  "Beasthead Frazzle / В Клочья! По-Звероголовски": {
    targetMode: "aoe",
    profiles: [
      { label: "В Клочья! По-Звероголовски", damage: "2d10+2*PR", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Blast (3*PR), Blinding (0), Tearing" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "blinded", rounds: "", level: "", resistChar: "per", resistMod: 0, note: "Blinding (0); взрыв центрируется на псайкере" }]
    }
  },
  "Roar Of Mork / Рык Морки": {
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      fearFormula: "½PR(окр.▲)",
      fearAura: true,
      testMods: [
        { scope: "wp", label: "Рык Морки (тесты W)", mod: 0, formula: "-2*PR", adv: false, dis: false },
        { scope: "int", label: "Рык Морки (тесты I)", mod: 0, formula: "-2*PR", adv: false, dis: false }
      ],
      specialTags: ["aura"]
    }
  },
  "Spirit Of Gork / Дух Горки": {
    targetMode: "ally",
    maxTargets: "3*PR",
    effects: {
      targetScope: "allies",
      speedFormula: "PR",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "PR", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: []
      },
      grantedTraits: "Контролируемая Ярость Сквигов (+PR SPD и +PR Dmg природным оружием)",
      specialTags: ["mindControl"]
    }
  },
  "Squiggly Curse / Сквигово Проклятье": {
    duration: "Постоянно / Поддержание",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "helpless", rounds: "", level: "", resistChar: "wp", resistMod: -10, note: "Обращение в дикого Сквига (Важные цели: W−40 vs W+0; Очко Судьбы спасает)" }]
    }
  },
  "Zoggin’ Big Squig! / Огромный, Мать Его, Сквиг!": {
    duration: "PR часов",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      sizeMod: 1,
      woundsFormula: "PR",
      armourFormula: "½PR(окр.▲)",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "PR", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: []
      },
      grantedTraits: "Natural Armour (+½PR окр.▲), до 5 стаков на Сквига (+1 Усталость за стак при сдувании)"
    }
  },
  "Gut-Rot / Гнилые Кишки": {
    targetMode: "aoe",
    profiles: [
      { label: "Гнилые Кишки (подрыв Сквига, X = Размер+1)", damage: "Xd10+3*X", damageType: "energy", damageSubtype: "", penFormula: "3*X", penetration: 0, propsText: "Blast (3*X), Blinding (X)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [{ key: "blinded", rounds: "", level: "", resistChar: "per", resistMod: 0, note: "Blinding (X), где X = Размер сквига + 1" }]
    }
  }
});
