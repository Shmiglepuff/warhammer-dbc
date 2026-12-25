// module/constants/psy-curated-wave9-aeldari.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Волна 9 (Pillar 2A) — 140 кураторских боевых и тактических переопределений
//  психосил по всем 7 ранее некурированным дисциплинам Аэльдари / Иннари /
//  Арлекинов / Пустотных Мечтателей / Плетения:
//   • voidDreamer     (31 из 36)
//   • revenant        (34 из 36)
//   • phantasmagoria  (34 из 36)
//   • toadFarseer     (16 из 17)
//   • toadVoidDreamer (12 из 12)
//   • toadWeave       (11 из 12)
//   • toadRevenant    ( 2 из  2)
//  Строго L1: ноль импортов (чистый листовой модуль).
//  Все ключи строго совпадают с PSYCHIC_POWERS_LIBRARY[i].name.
// ═════════════════════════════════════════════════════════════════════════════

export const PSY_CURATED_WAVE9_AELDARI = Object.freeze({
  // ═══════════════════════════════════════════════════════════════════════════
  // 1. voidDreamer — Мечтатель Пустоты (31 сила из 36)
  // ═══════════════════════════════════════════════════════════════════════════
  "Sticks In The Wheel / Палки В Колеса": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "navigate", label: "Палки В Колёса (заметание варп-следа преследователям)", mod: -20, formula: "", adv: false, dis: false }
      ],
      specialTags: ["void", "invisibility"]
    }
  },
  "Psychic Calm / Психический Штиль": {
    duration: "W.b Дней",
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "int", label: "Психический Штиль (ментальные действия в системе)", mod: 0, formula: "-PR", adv: false, dis: false },
        { scope: "wp",  label: "Психический Штиль (ментальные действия в системе)", mod: 0, formula: "-PR", adv: false, dis: false }
      ],
      specialTags: ["void", "aura", "antiWarp"]
    }
  },
  "Psychic Winds / Психические Ветра": {
    duration: "W.b Дней",
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "int", label: "Психические Ветра (ментальные действия; глушит астропатию)", mod: 0, formula: "-2*PR", adv: false, dis: false },
        { scope: "wp",  label: "Психические Ветра (ментальные действия; глушит астропатию)", mod: 0, formula: "-2*PR", adv: false, dis: false }
      ],
      specialTags: ["void", "aura", "antiWarp"]
    }
  },
  "Strong Psychic Winds / Сильные Психические Ветра": {
    duration: "W.b Дней",
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "int", label: "Сильные Психические Ветра (ментальные действия; сбой авгуров)", mod: 0, formula: "-3*PR", adv: false, dis: false },
        { scope: "wp",  label: "Сильные Психические Ветра (ментальные действия; −1 качество телепортов)", mod: 0, formula: "-3*PR", adv: false, dis: false }
      ],
      specialTags: ["void", "aura", "antiWarp", "techDisrupt"]
    }
  },
  "Psychic Hurricane / Психический Ураган": {
    duration: "W.b Дней",
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      phenomenaMod: 20,
      testMods: [
        { scope: "int", label: "Психический Ураган (ментальные действия)", mod: 0, formula: "-4*PR", adv: false, dis: false },
        { scope: "wp",  label: "Психический Ураган (ментальные действия)", mod: 0, formula: "-4*PR", adv: false, dis: false },
        { scope: "psy", label: "Психический Ураган (ритуалы в системе; Феномены/Прорывы +20)", mod: -30, formula: "", adv: false, dis: false }
      ],
      specialTags: ["void", "aura", "antiWarp", "techDisrupt"]
    }
  },
  "Psychic Storm / Психический Шторм": {
    duration: "W.b Дней",
    targetMode: "aoe",
    profiles: [
      { label: "Психический Шторм (псайкеры бPR 2+, W+0 ежедневно)", damage: "1d5", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies",
      phenomenaMod: 30,
      testMods: [
        { scope: "int", label: "Психический Шторм (ментальные действия)", mod: 0, formula: "-5*PR", adv: false, dis: false },
        { scope: "wp",  label: "Психический Шторм (ментальные действия)", mod: 0, formula: "-5*PR", adv: false, dis: false },
        { scope: "psy", label: "Психический Шторм (ритуалы −50; Феномены/Прорывы +30)", mod: -50, formula: "", adv: false, dis: false }
      ],
      specialTags: ["void", "aura", "antiWarp", "techDisrupt", "unsoakable"]
    }
  },
  "Warp Storm / Варп Шторм": {
    duration: "W.b Дней",
    targetMode: "aoe",
    profiles: [
      { label: "Варп Шторм (псайкеры бPR 2+, W+0 ежедневно)", damage: "1d10", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" },
      { label: "Варп Шторм (структура кораблей)", damage: "1d5", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies",
      phenomenaMod: 50,
      testMods: [
        { scope: "int", label: "Варп Шторм (ментальные действия)", mod: 0, formula: "-6*PR", adv: false, dis: false },
        { scope: "wp",  label: "Варп Шторм (ментальные действия)", mod: 0, formula: "-6*PR", adv: false, dis: false },
        { scope: "psy", label: "Варп Шторм (ритуалы −90; Феномены/Прорывы +50)", mod: -90, formula: "", adv: false, dis: false }
      ],
      specialTags: ["void", "aura", "antiWarp", "techDisrupt", "unsoakable"]
    }
  },
  "Click of Mind / Щелчок Разума": {
    duration: "1d5 Ходов",
    targetMode: "enemy",
    maxTargets: "бPR",
    charDamageStat: "int",
    charDamageFormula: "1",
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "unconscious", rounds: "1", level: "", resistChar: "wp", resistMod: -10, note: "1 урон в I или W за выбор; при >10 урона — тест W/I−10 или без сознания на 1 раунд" }
      ],
      specialTags: ["mindControl"]
    }
  },
  "Click of Doubt / Щелчок Сомнений": {
    duration: "Поддержание",
    targetMode: "enemy",
    maxTargets: "бPR",
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "unconscious", rounds: "1d5+1", level: "", resistChar: "wp", resistMod: 10, note: "1 Сомнение за нечётный провал (отмена действия встречным W); при крит. провале — без сознания 1d5+1 раундов" }
      ],
      specialTags: ["mindControl"]
    }
  },
  "Mind Numbing / Ошеломление Разума": {
    duration: "Поддержание",
    targetMode: "enemy",
    maxTargets: "бPR",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "all", label: "Ошеломление Разума (−1 ступень навыка / −1 ментальный талант за нечётный СУ)", mod: -10, formula: "", adv: false, dis: false }
      ],
      inflictConditions: [
        { key: "unconscious", rounds: "", level: "", resistChar: "wp", resistMod: 0, note: "4+ СУ: отключение конечности на бPR раундов; 6+ СУ: без сознания на сутки" }
      ],
      specialTags: ["mindControl"]
    }
  },
  "Mind Deprivation / Депривация Разума": {
    duration: "Поддержание",
    targetMode: "enemy",
    maxTargets: "бPR",
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "unconscious", rounds: "", level: "", resistChar: "wp", resistMod: 0, note: "Блокирует психосилы/техночудеса/силы Навигатора (−1 ОД и −1 Реакция при провале); не-псайкеры теряют сознание" }
      ],
      specialTags: ["dispel", "antiWarp", "techDisrupt", "mindControl"]
    }
  },
  "Explosion of Mind / Взрыв Ума": {
    targetMode: "enemy",
    maxTargets: "бPR",
    charDamageStat: "int",
    charDamageFormula: "3d10+2*PR",
    effects: {
      targetScope: "enemies",
      insanityTarget: "1d5+1",
      inflictConditions: [
        { key: "stupor", rounds: "", level: "", resistChar: "wp", resistMod: -10, note: "Тест W−(урон в I): ментальное расстройство тяжестью 1d5+1; техночудеса отключены до излечения I" }
      ],
      specialTags: ["techDisrupt", "mindControl"]
    }
  },
  "Death of Mind / Смерть Ума": {
    duration: "1d5 Недель",
    targetMode: "enemy",
    charDamageStat: "int",
    charDamageFormula: "1",
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "unconscious", rounds: "", level: "", resistChar: "wp", resistMod: -20, note: "Без сознания 1d5 недель; ежедневно W+0 или 1 урон в I (до −3×I.b → распад личности; неважных убивает)" }
      ],
      specialTags: ["mindControl"]
    }
  },
  "Gaze of the Abyss / Взор Бездны": {
    duration: "1 Раунд",
    targetMode: "enemy",
    profiles: [
      { label: "Взор Бездны", damage: "1d10+2*PR", damageType: "energy", damageSubtype: "", penFormula: "P.b", penetration: 0, propsText: "Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "blinded", rounds: "1", level: "", resistChar: "per", resistMod: -20, note: "Встречный P−20: Ослепление 1 раунд за каждый чётный провал (+1 раунд при повторном попадании)" }
      ]
    }
  },
  "Wave of the Abyss / Волна Бездны": {
    duration: "1 Раунд",
    targetMode: "aoe",
    profiles: [
      { label: "Волна Бездны (сверхъестественная тьма, растворяет E(Ls))", damage: "1d10+5+2*PR", damageType: "energy", damageSubtype: "", penFormula: "P.b", penetration: 0, propsText: "Flush, Spray, Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "blinded", rounds: "1", level: "", resistChar: "per", resistMod: -20, note: "Встречный P−20: Ослепление 1 раунд за чётный провал; тьма 1 раунд гасит все E(Ls) атаки" }
      ],
      specialTags: ["antiLaser"]
    }
  },
  "Splash of the Abyss / Всплеск Бездны": {
    duration: "1 Раунд",
    targetMode: "aoe",
    profiles: [
      { label: "Всплеск Бездны (от псайкера; тьма растворяет E(Ls))", damage: "1d10+6+3*PR", damageType: "energy", damageSubtype: "", penFormula: "P.b", penetration: 0, propsText: "Blast (2*PR), Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "blinded", rounds: "1", level: "", resistChar: "per", resistMod: -20, note: "Псайкер иммунен; Ослепление 1 раунд за чётный провал; тьма гасит E(Ls) атаки" }
      ],
      specialTags: ["antiLaser"]
    }
  },
  "Darkness of the Abyss / Тьма Бездны": {
    duration: "Поддержание",
    targetMode: "aoe",
    profiles: [
      { label: "Тьма Бездны (каждый раунд W−20 или неизбегаемое попадание)", damage: "1d5+PR", damageType: "energy", damageSubtype: "", penFormula: "P.b", penetration: 0, propsText: "Blast (10*PR), Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "blinded",  rounds: "1", level: "", resistChar: "per", resistMod: -20, note: "Сверхъестественная тьма гасит E(Ls); в начале раунда враги W−20 или повторное попадание" },
        { key: "deafened", rounds: "1", level: "", resistChar: "",    resistMod: 0,   note: "Внутри тьмы полностью заглушаются звуки и запахи" }
      ],
      specialTags: ["antiLaser", "aura"]
    }
  },
  "Hand of the Abyss / Длань Бездны": {
    duration: "Поддержание",
    targetMode: "enemy",
    profiles: [
      { label: "Длань Бездны (Захват: Size 2, S/WS=5×PR, Unnatural S(PR), 3×PR Ран)", damage: "1d5+5*PR", damageType: "energy", damageSubtype: "", penFormula: "2*P.b", penetration: 0, propsText: "Wrecker (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "blinded", rounds: "1", level: "", resistChar: "per", resistMod: -20, note: "Ослепление за чётный провал; при попадании Длань берёт в Захват (неуязвима к E(Ls), 16 AP укрытие)" }
      ],
      specialTags: ["summon", "antiLaser"]
    }
  },
  "Barathrum / Бездна": {
    duration: "Поддержание",
    targetMode: "aoe",
    profiles: [
      { label: "Бездна (открытый космос: вакуум и гарантированное Rad (PR) каждый раунд)", damage: "0", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Blast (20*PR), Rad (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "t", label: "Бездна (тесты против вакуума в нулевой гравитации)", mod: 0, formula: "-5*PR", adv: false, dis: false }
      ],
      inflictConditions: [
        { key: "radiation", rounds: "", level: "PR", resistChar: "", resistMod: 0, note: "Вакуум, невесомость, экстремальный холод; каждый раунд гарантированное пробитие Rad (PR)" }
      ],
      specialTags: ["aura", "void", "ignoreArmor"]
    }
  },
  "Click of Energy / Щелчок Энергии": {
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "operate", label: "Щелчок Энергии (корабельные системы: +1 провал, +1 за 5 своб. энергии)", mod: -10, formula: "", adv: false, dis: false }
      ],
      specialTags: ["void", "techDisrupt"]
    }
  },
  "Energy Collapse / Энергетический Коллапс": {
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "operate", label: "Энергетический Коллапс (выбранный узел: +3 провала, +2 за 5 своб. энергии)", mod: -30, formula: "", adv: false, dis: false }
      ],
      specialTags: ["void", "techDisrupt"]
    }
  },
  "Meltdown / Расплавление": {
    duration: "2 Раунда",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "techUse", label: "Расплавление (отключение выбранного узла корабля на 2 раунда)", mod: -50, formula: "", adv: false, dis: false }
      ],
      specialTags: ["void", "techDisrupt"]
    }
  },
  "Energy Surge / Скачок Энергии": {
    targetMode: "enemy",
    profiles: [
      { label: "Луч Энергии (корабельный масштаб; +1 попадание за каждые 3 СУ)", damage: "1d5+½PR(окр.▲)", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Razor Sharp" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["void", "ignoreArmor", "techDisrupt"]
    }
  },
  "Weakness of Reality / Слабость Реальности": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      fatigueSelf: "1d5+3",
      specialTags: ["void", "teleport", "antiWarp"]
    }
  },
  "Micronova / Микронова": {
    duration: "3 Раунда",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "techUse", label: "Микронова (на 3-й раунд — крит 11 «Взрыв Плазменного Двигателя»)", mod: -40, formula: "", adv: false, dis: false }
      ],
      specialTags: ["void", "techDisrupt"]
    }
  },
  "All-Seeing Eye / Всевидящее Око": {
    duration: "Поддержание",
    targetMode: "utility",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "awareness", label: "Всевидящее Око (скрытная авгурия на всю звёздную систему)", mod: 0, formula: "3*PR", adv: false, dis: false }
      ],
      specialTags: ["void", "divination"]
    }
  },
  "Binocular / Бинокуляр": {
    duration: "Поддержание",
    targetMode: "utility",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "awareness", label: "Бинокуляр (детальная авгурия в конусе 30°)", mod: 0, formula: "5*PR", adv: false, dis: false }
      ],
      specialTags: ["void", "divination"]
    }
  },
  "Eye Interference / Помехи Ока": {
    duration: "Поддержание",
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "stealth", label: "Помехи Ока (подмена показаний вражеских авгуров при 3+ СУ)", mod: 20, formula: "", adv: false, dis: false }
      ],
      specialTags: ["void", "aura", "invisibility", "techDisrupt"]
    }
  },
  "Empty Order / Пустой Приказ": {
    duration: "Поддержание",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      specialTags: ["void", "techDisrupt", "mindControl"]
    }
  },
  "Storm of Dreams / Шторм Мечтаний": {
    duration: "Поддержание",
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "all", label: "Шторм Мечтаний (все тесты, кроме T/Cor/Inf, и тесты кораблей)", mod: 0, formula: "-3*PR", adv: false, dis: false },
        { scope: "psy", label: "Шторм Мечтаний (психосилы/песни кости/дроны — удвоенный штраф)", mod: 0, formula: "-6*PR", adv: false, dis: false }
      ],
      specialTags: ["void", "aura", "antiWarp", "techDisrupt"]
    }
  },
  "Challenge / Бросить Вызов": {
    duration: "PR Страт. Раундов",
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "unconscious", rounds: "PR", level: "", resistChar: "wp", resistMod: -40, note: "3 встречных теста: отключает направляющего и перехватывает контроль над кораблём на PR раундов" }
      ],
      specialTags: ["void", "aura", "mindControl", "techDisrupt"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. revenant — Ревенант / Иннари (34 силы из 36)
  // ═══════════════════════════════════════════════════════════════════════════
  "Fleeting Moment / Мимолетное Мгновение": {
    targetMode: "enemy",
    profiles: [
      { label: "Мимолётное Мгновение (попадание за каждый нечётный провал)", damage: "1d5+бPR", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies"
    }
  },
  "Look Of Death / Взгляд Смерти": {
    targetMode: "aoe",
    charDamageStat: "t",
    charDamageFormula: "PR+Провалы",
    effects: {
      targetScope: "enemies",
      specialTags: ["aura", "ignoreArmor"]
    }
  },
  "Reaper's Gaze / Взгляд Жнеца": {
    duration: "Поддержание",
    targetMode: "self",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "psyniscience", label: "Взгляд Жнеца (зрение душ в PR×20м; наведение Warp Weapon сквозь преграды)", mod: 10, formula: "", adv: false, dis: false }
      ],
      specialTags: ["divination"]
    }
  },
  "Gaze Of Ynnead / Взор Иннеада": {
    targetMode: "aoe",
    profiles: [
      { label: "Взор Иннеада (мгновенная гибель неважных персонажей)", damage: "3d10+2*PR", damageType: "energy", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["ignoreArmor"]
    }
  },
  "Gaze of Doom / Взор Погибели": {
    duration: "Провалы Раундов",
    targetMode: "enemy",
    maxTargets: "бPR",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "wp", label: "Взор Погибели (Warp Instability −5×PR; откл. Daemonic / Stuff of Nightmares / развеивание)", mod: 0, formula: "-5*PR", adv: false, dis: false }
      ],
      specialTags: ["antiDaemon", "antiWarp", "dispel"]
    }
  },
  "God’s Gaze / Взгляд Бога": {
    targetMode: "aoe",
    profiles: [
      { label: "Взгляд Бога (конус 60°, тест A−30; пламя Warp Weapon горит 1 раунд)", damage: "PRd10+PR", damageType: "energy", damageSubtype: "Fl", penFormula: "0", penetration: 0, propsText: "Felling (PR), Flame (2d10), Flush, Spray, Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      fearRating: 4,
      fearAura: true,
      inflictConditions: [
        { key: "burning", rounds: "1", level: "2d10", resistChar: "ag", resistMod: -30, note: "Синее пламя с Warp Weapon; горящие цели доступны для Выжигания Души вне видимости" }
      ]
    }
  },
  "Word Of Doom / Слово Погибели": {
    targetMode: "enemy",
    profiles: [
      { label: "Слово Погибели (Незримый психообстрел)", damage: "1d10+PR", damageType: "blast", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies"
    }
  },
  "Whisper Of Doom / Шепот Погибели": {
    targetMode: "aoe",
    profiles: [
      { label: "Шёпот Погибели (область холода и инея)", damage: "1d10+PR", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Blast (3*PR)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "fatigued", rounds: "", level: "1", resistChar: "t", resistMod: 0, note: "Цели, получившие попадание в зоне инея, страдают от гипотермии" }
      ]
    }
  },
  "Deadly Charisma / Смертоносная Харизма": {
    duration: "Поддержание",
    targetMode: "self",
    effects: {
      targetScope: "self",
      charBonuses: [{ stat: "fel", value: 4, formula: "" }],
      testMods: [
        { scope: "command", label: "Смертоносная Харизма (+Мёртвое Могущество к F; ×2 бонусы Командования)", mod: 10, formula: "", adv: false, dis: false }
      ]
    }
  },
  "Storm of Whispers / Шторм Шепотов": {
    duration: "Поддержание",
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      fearRating: 1,
      fearAura: true,
      testMods: [
        { scope: "fear", label: "Шторм Шёпотов (сложность Страха −2×PR; без иммунитета в шаблоне Blast(3×PR))", mod: 0, formula: "-2*PR", adv: false, dis: false }
      ],
      specialTags: ["aura"]
    }
  },
  "Choir Of Dead / Хор Мертвых": {
    duration: "PR Раундов",
    targetMode: "aoe",
    profiles: [
      { label: "Хор Мёртвых (лёд и иней — Трудный Ландшафт+0)", damage: "1d10+PR", damageType: "blast", damageSubtype: "", penFormula: "6", penetration: 6, propsText: "Blast (5*PR), Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "fatigued", rounds: "PR", level: "1", resistChar: "t", resistMod: -30, note: "Провал T−30: гипотермия на PR раундов; провал W−30: W цели вдвое (▲) на PR раундов" }
      ],
      specialTags: ["aura"]
    }
  },
  "Whispering Storm / Шепчущая Буря": {
    duration: "PR Раундов",
    targetMode: "aoe",
    profiles: [
      { label: "Шепчущая Буря (−1 AP брони; +1 эPR за погибшего до +10)", damage: "1d10+3*PR", damageType: "blast", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Blast (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "fatigued", rounds: "PR", level: "1", resistChar: "wp", resistMod: -50, note: "Провал W−50: гипотермия на PR раундов; зона — Трудный Ландшафт−30" }
      ],
      specialTags: ["aura"]
    }
  },
  "Second Chance / Второй Шанс": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      healFormula: "max(1,Успехи)",
      clearConditions: ["bleeding", "crippling"],
      specialTags: ["resurrect"]
    }
  },
  "Ynnead’s Gift / Дар Иннеада": {
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      clearConditions: ["bleeding", "haemorrhaging", "crippling", "stunned"],
      specialTags: ["resurrect"]
    }
  },
  "Gift of Life / Дар Жизни": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      healFormula: "PR",
      clearConditions: ["bleeding"]
    }
  },
  "Denial of Death / Отрицание Гибели": {
    duration: "PR Дней",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      clearConditions: ["bleeding", "haemorrhaging"],
      specialTags: ["resurrect", "time"]
    }
  },
  "Phoenix Wing / Крыло Феникса": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      grantedTraits: "Regeneration (PR)",
      specialTags: ["resurrect"]
    }
  },
  "Word Of Phoenix / Слово Феникса": {
    duration: "Поддержание",
    targetMode: "aoe",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      healFormula: "1",
      specialTags: ["aura", "resurrect"]
    }
  },
  "See The Threads / Узреть Нити": {
    duration: "Поддержание",
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      specialTags: ["aura", "divination"]
    }
  },
  "Scissors / Ножницы": {
    duration: "1 Раунд",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "int", label: "Ножницы (ментальные действия; −½PR(▲) ступеней всех навыков)", mod: 0, formula: "-3*PR", adv: false, dis: false },
        { scope: "wp",  label: "Ножницы (ментальные действия; блок талантов Лидерства/Псайканы/Оккультизма)", mod: 0, formula: "-3*PR", adv: false, dis: false }
      ],
      specialTags: ["antiWarp"]
    }
  },
  "Unbind Soul / Отвязывание Души": {
    duration: "Поддержание",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      specialTags: ["ignoreArmor", "antiDaemon"]
    }
  },
  "Soulfalling / Душепадение": {
    duration: "3 Раунда",
    targetMode: "aoe",
    profiles: [
      { label: "Душепадение (Незримое; не опускает ниже 0 Ран; 3 Мёртвого Могущества Иннари)", damage: "PR", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "ws",  label: "Душепадение (физические действия)", mod: -10, formula: "", adv: false, dis: false },
        { scope: "bs",  label: "Душепадение (физические действия)", mod: -10, formula: "", adv: false, dis: false },
        { scope: "ag",  label: "Душепадение (физические действия)", mod: -10, formula: "", adv: false, dis: false },
        { scope: "int", label: "Душепадение (ментальные действия)", mod: -30, formula: "", adv: false, dis: false },
        { scope: "wp",  label: "Душепадение (ментальные действия)", mod: -30, formula: "", adv: false, dis: false }
      ],
      specialTags: ["unsoakable"]
    }
  },
  "The Guillotine / Гильотина": {
    targetMode: "enemy",
    profiles: [
      { label: "Гильотина (Незримое; при убийстве — Выжигание Души и 15 Мёртвого Могущества)", damage: "2d10+3*PR", damageType: "energy", damageSubtype: "", penFormula: "6", penetration: 6, propsText: "Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["ignoreArmor"]
    }
  },
  "Resilience Of A Deadman / Стойкость Мертвеца": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      armourFormula: "½PR(окр.▲)"
    }
  },
  "Unchangeable / Неизменное": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      specialTags: ["dispel"]
    }
  },
  "Aura of Death / Аура Смерти": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      ablativeFormula: "min(15,2*PR)",
      specialTags: ["aura"]
    }
  },
  "Shield of Ynnead / Щит Иннеада": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      forceFieldFormula: "3*PR",
      shieldNature: "warp",
      shieldType: "dome",
      overloadThreshold: 0
    }
  },
  "Eternal Guarantor / Вечный Гарант": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      rerollRule: "fail",
      specialTags: ["antiWarp"]
    }
  },
  "Undead / Немертвый": {
    duration: "Поддержание",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      charBonuses: [{ stat: "t", value: 0, formula: "PR" }],
      grantedTraits: "From Beyond, Regeneration (PR), Stuff of Nightmares, Undying",
      specialTags: ["immuneFear", "resurrect"]
    }
  },
  "Blade Of Doom / Клинок Погибели": {
    duration: "Поддержание",
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 1, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: []
      },
      specialTags: ["aura"]
    }
  },
  "Advice From The Past / Совет Из Прошлого": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      rerollRule: "fail",
      specialTags: ["divination"]
    }
  },
  "Cleaving Sword / Рассекающий Меч": {
    duration: "Поддержание",
    targetMode: "weapon",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "warpWeapon", rating: 0 }]
      }
    }
  },
  "Soul Blade / Клинок Души": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "ws", label: "Клинок Души (W вместо WS; +5 за каждое Мёртвое Могущество к рукопашным тестам)", mod: 5, formula: "", adv: false, dis: false }
      ],
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: []
      }
    }
  },
  "Ancestor’s Grace / Благодать Предков": {
    duration: "Поддержание",
    targetMode: "summon",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "fear",   label: "Благодать Предков (Страх, Шок, Подавление; складывается от разных духов)", mod: 30, formula: "", adv: false, dis: false },
        { scope: "attack", label: "Благодать Предков (Атаки)", mod: 10, formula: "", adv: false, dis: false },
        { scope: "evade",  label: "Благодать Предков (Избегание)", mod: 10, formula: "", adv: false, dis: false }
      ],
      specialTags: ["summon", "aura"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. phantasmagoria — Фантасмагория / Арлекины (34 силы из 36)
  // ═══════════════════════════════════════════════════════════════════════════
  "The Coming Dusk / Наступающий Сумрак": {
    duration: "Поддержание",
    targetMode: "summon",
    effects: {
      targetScope: "allies",
      speedFormula: "PR",
      specialTags: ["summon", "aura", "invisibility"]
    }
  },
  "The Deceptive Way / Обманчивый Путь": {
    duration: "1 Раунд",
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      specialTags: ["mindControl"]
    }
  },
  "Shadow Games / Игры Теней": {
    duration: "Поддержание",
    targetMode: "summon",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "bs", label: "Игры Теней (+PR к стрельбе за каждую теневую копию)", mod: 0, formula: "PR", adv: false, dis: false },
        { scope: "ws", label: "Игры Теней (копии считаются союзными бойцами в ближнем бою)", mod: 0, formula: "PR", adv: false, dis: false }
      ],
      specialTags: ["summon", "holo"]
    }
  },
  "Threads of Deception / Нити Обмана": {
    duration: "Поддержание",
    targetMode: "enemy",
    maxTargets: "PR",
    charDamageStat: "int",
    charDamageFormula: "1d5",
    effects: {
      targetScope: "enemies",
      fatigueTarget: "1d5",
      inflictConditions: [
        { key: "stupor", rounds: "1", level: "", resistChar: "wp", resistMod: 10, note: "Полный контроль действий; при выходе из дальности — Ступор на 1 раунд" }
      ],
      specialTags: ["mindControl"]
    }
  },
  "Twilight Pathways / Сумрачные Пути": {
    duration: "Поддержание",
    targetMode: "summon",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      speedFormula: "PR",
      specialTags: ["summon", "teleport"]
    }
  },
  "Mirror / Зеркало": {
    duration: "Поддержание",
    targetMode: "summon",
    effects: {
      targetScope: "allies",
      specialTags: ["summon", "holo"]
    }
  },
  "The Complex Illusion / Комплексная Иллюзия": {
    targetMode: "self",
    effects: {
      targetScope: "self",
      fatigueSelf: "1",
      specialTags: ["holo"]
    }
  },
  "A Close Dream / Близкая Греза": {
    targetMode: "enemy",
    profiles: [
      { label: "Близкая Грёза (рукопашная иллюзорная атака)", damage: "0", damageType: "energy", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Hallucinogenic (PR), Shocking, Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "hallucinogenic", rounds: "1", level: "PR", resistChar: "t", resistMod: 0, note: "Hallucinogenic (PR) + Warp Weapon" },
        { key: "stunned",        rounds: "1", level: "",   resistChar: "t", resistMod: 0, note: "Shocking при пробитии брони" }
      ],
      specialTags: ["holo"]
    }
  },
  "Treacherous Illusion / Предательская Иллюзия": {
    duration: "Поддержание",
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      specialTags: ["holo", "techDisrupt"]
    }
  },
  "A Distant Dream / Далекая Греза": {
    duration: "Поддержание",
    targetMode: "self",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "all",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "hallucinogenic", rating: 0, ratingF: "PR" }]
      },
      specialTags: ["holo"]
    }
  },
  "Impossible Geometry / Невозможная Геометрия": {
    duration: "Поддержание",
    targetMode: "summon",
    effects: {
      targetScope: "aoe",
      specialTags: ["summon", "holo", "aura"]
    }
  },
  "Fog of Dreams / Туман Грез": {
    targetMode: "aoe",
    profiles: [
      { label: "Туман Грёз (конус; при непоглощённом уроне — свободный Blur)", damage: "1d10+3+PR", damageType: "energy", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Hallucinogenic (½PR(окр.▼)), Shocking, Spray, Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      fearRating: 2,
      fearAura: true,
      inflictConditions: [
        { key: "hallucinogenic", rounds: "1", level: "½PR(окр.▼)", resistChar: "wp", resistMod: -30, note: "Пробивает даже иммунитет к Страху (с +20); Hallucinogenic (½PR окр.▼)" },
        { key: "stunned",        rounds: "1", level: "",           resistChar: "t",  resistMod: 0,   note: "Shocking при пробитии брони" }
      ],
      specialTags: ["holo"]
    }
  },
  "Worst Version of Yourself / Худшая Версия Себя": {
    duration: "Успехи Раундов",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      specialTags: ["time", "dispel"]
    }
  },
  "Barrier of Consciousness / Барьер Сознания": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      grantedTraits: "From Beyond",
      testMods: [
        { scope: "wp", label: "Барьер Сознания (сопротивление всем остальным психосилам)", mod: 0, formula: "2*PR", adv: false, dis: false }
      ],
      specialTags: ["antiWarp", "immuneFear"]
    }
  },
  "Best Version of Yourself / Лучшая Версия Себя": {
    duration: "Успехи Раундов",
    targetMode: "ally",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "all", label: "Лучшая Версия Себя (1 хар-ка/навык на 3 бPR: макс. продвижение / Mastery / +2d10)", mod: 20, formula: "", adv: false, dis: false }
      ],
      specialTags: ["time"]
    }
  },
  "Retaliatory Maneuver / Ответный Маневр": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      specialTags: ["dispel", "antiWarp"]
    }
  },
  "Mirror of Minds / Зеркало Сознаний": {
    targetMode: "enemy",
    charDamageStat: "int",
    charDamageFormula: "1d5",
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "unconscious", rounds: "", level: "", resistChar: "wp", resistMod: 0, note: "1d5 урона в I и W за каждый провал; при 0 — перманентная кома (смерть)" }
      ],
      specialTags: ["mindControl"]
    }
  },
  "Dance of Shadows / Танец Теней": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "stealth", label: "Танец Теней (ослепляющие вспышки днём и ночью)", mod: -30, formula: "", adv: false, dis: false }
      ],
      inflictConditions: [
        { key: "blinded",        rounds: "1", level: "PR", resistChar: "per", resistMod: 0, note: "Смотрящие на цель враги проходят тест против Blinding (PR)" },
        { key: "hallucinogenic", rounds: "1", level: "PR", resistChar: "t",   resistMod: 0, note: "Смотрящие на цель враги проходят тест против Hallucinogenic (PR)" }
      ],
      specialTags: ["holo", "invisibility"]
    }
  },
  "Spider's Web / Паутина Паука": {
    duration: "Поддержание",
    targetMode: "summon",
    effects: {
      targetScope: "self",
      testMods: [
        { scope: "psy", label: "Паутина Паука (манифестация против целей в Blast(бPR); +1 ОД за врага в зоне)", mod: 0, formula: "3*PR", adv: false, dis: false }
      ],
      specialTags: ["summon", "aura"]
    }
  },
  "Crowd Scene / Массовка": {
    duration: "Поддержание",
    targetMode: "summon",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      ablativeFormula: "3*(PR+Успехи)",
      specialTags: ["summon", "holo"]
    }
  },
  "Long Quiet / Долгий Покой": {
    duration: "Поддержание",
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      fatigueSelf: "1",
      fatigueTarget: "1",
      inflictConditions: [
        { key: "fatigued", rounds: "", level: "1", resistChar: "t", resistMod: -20, note: "1 Усталость за нечётный провал (T−20/W+0); при поддержании не падает ниже полученной" }
      ]
    }
  },
  "Veil of Tears / Вуаль Слез": {
    duration: "Поддержание",
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "stealth", label: "Вуаль Слёз (полная невидимость, тишина, скрытность от тех/пси/ритуалов до атаки)", mod: 30, formula: "", adv: true, dis: false }
      ],
      specialTags: ["aura", "invisibility", "holo"]
    }
  },
  "Closure / Закрытие": {
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      specialTags: ["teleport", "dispel", "antiWarp"]
    }
  },
  "Laugh of Sorrows / Смех Печали": {
    targetMode: "enemy",
    charDamageStat: "wp",
    charDamageFormula: "1",
    effects: {
      targetScope: "enemies",
      specialTags: ["mindControl"]
    }
  },
  "Blank Canvas / Чистый Холст": {
    targetMode: "aoe",
    profiles: [
      { label: "Чистый Холст (+PR к перегрузке щита / −PR к рейтингу щита за попадание)", damage: "1d5", damageType: "blast", damageSubtype: "", penFormula: "4", penetration: 4, propsText: "Storm (2)" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["dispel", "techDisrupt"]
    }
  },
  "Peal of Discord / Раскат Раздора": {
    targetMode: "aoe",
    charDamageStat: "wp",
    charDamageFormula: "PR",
    profiles: [
      { label: "Раскат Раздора (автопопадание в голову; союзники иммунны)", damage: "1d10+3*PR", damageType: "blast", damageSubtype: "", penFormula: "4", penetration: 4, propsText: "Blast (3*PR), Concussive (PR), Flush" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "bleeding", rounds: "",  level: "",   resistChar: "t", resistMod: -20, note: "При непоглощённом уроне тест T−20 или Кровотечение" },
        { key: "stunned",  rounds: "1", level: "PR", resistChar: "t", resistMod: 0,   note: "Провал Concussive также наносит PR урона в W и I" }
      ],
      specialTags: ["autoHit"]
    }
  },
  "Scourge of Laughter / Плеть Смеха": {
    duration: "1d5 Раундов",
    targetMode: "enemy",
    profiles: [
      { label: "Плеть Смеха (развеивает и блокирует психосилу на 1d5 раундов)", damage: "1d10+3*PR", damageType: "rending", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Shocking" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "stunned", rounds: "1", level: "", resistChar: "t", resistMod: 0, note: "Shocking; псайкер развеивает 1+ психосилу и не может применять её 1d5 раундов" }
      ],
      specialTags: ["dispel", "antiWarp"]
    }
  },
  "Shards of Light / Осколки Света": {
    targetMode: "aoe",
    profiles: [
      { label: "Осколки Света (Психический Шторм иллюзий)", damage: "1d10+PR", damageType: "rending", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Blinding (½PR(окр.▼)), Hallucinogenic (2), Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "blinded",        rounds: "1", level: "½PR(окр.▼)", resistChar: "per", resistMod: 0,   note: "Blinding (½PR окр.▼)" },
        { key: "hallucinogenic", rounds: "1", level: "2",          resistChar: "t",   resistMod: -20, note: "Hallucinogenic (2)" }
      ],
      specialTags: ["holo"]
    }
  },
  "Absorption / Поглощение": {
    targetMode: "aoe",
    profiles: [
      { label: "Поглощение (разлом в Паутину; провал S+0 и A+0 затягивает в узел)", damage: "0", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Blast (бPR)" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["summon", "teleport"]
    }
  },
  "Released Energy / Высвобожденная Энергия": {
    duration: "Поддержание",
    targetMode: "aoe",
    effects: {
      targetScope: "aoe",
      veilDelta: -1,
      phenomenaMod: 10,
      specialTags: ["aura", "antiWarp"]
    }
  },
  "Truth of Cegorach / Истина Цегораха": {
    duration: "Поддержание",
    targetMode: "self",
    effects: {
      targetScope: "self",
      rerollRule: "phenomena",
      testMods: [
        { scope: "psy", label: "Истина Цегораха (+1 тPR/раунд; Преимущество на манифестацию всех психосил)", mod: 0, formula: "", adv: true, dis: false },
        { scope: "int", label: "Истина Цегораха (все тесты Lore и Trade)", mod: 0, formula: "3*PR", adv: false, dis: false }
      ],
      specialTags: ["divination"]
    }
  },
  "Uncertainty / Неопределенность": {
    duration: "Поддержание",
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "stupor", rounds: "1", level: "", resistChar: "wp", resistMod: -20, note: "Физ. действие: W−10 (перенаправление); мент.: W−20 (бездействие); оба: W−30 (контроль)" }
      ],
      specialTags: ["mindControl", "holo"]
    }
  },
  "Webway Dance / Танец Паутины": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "16",
    profiles: [
      { label: "Вспышка входа/выхода из Паутины", damage: "0", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Blast (3), Blinding (1)" }
    ],
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "evade", label: "Танец Паутины (враги −30 к Избеганию/Финтам против целей; без Свободных атак)", mod: -30, formula: "", adv: false, dis: false }
      ],
      inflictConditions: [
        { key: "blinded", rounds: "1", level: "1", resistChar: "per", resistMod: -10, note: "Blast (3), Blinding (1) в точках входа и выхода из Паутины" }
      ],
      specialTags: ["teleport", "holo"]
    }
  },
  "Illusion of Impossibility / Иллюзия Невозможности": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "stealth", label: "Иллюзия Невозможности (Полихроматический камуфляж; автопромах стрельбы с >30м)", mod: 20, formula: "", adv: false, dis: false }
      ],
      specialTags: ["holo", "invisibility"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. toadFarseer — Провидец (Жабья Книга, 16 сил из 17)
  // ═══════════════════════════════════════════════════════════════════════════
  "Battle Fate / Судьба Битвы": {
    duration: "Поддержание",
    targetMode: "self",
    effects: {
      targetScope: "allies",
      extraReactions: 1,
      testMods: [
        { scope: "command", label: "Судьба Битвы (Command от W/P; цели Коротких команд +1 Реакция на Избегание)", mod: 0, formula: "2*PR", adv: false, dis: false }
      ],
      specialTags: ["divination"]
    }
  },
  "Crushing Orb / Сокрушающая Сфера": {
    duration: "Поддержание",
    targetMode: "enemy",
    profiles: [
      { label: "Сокрушающая Сфера (Реакция на Натиск; удерживает гравитацией)", damage: "1d10+3*PR", damageType: "impact", damageSubtype: "Cr", penFormula: "0", penetration: 0, propsText: "Snare (½PR(окр.▲))" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "helpless", rounds: "", level: "½PR(окр.▲)", resistChar: "ag", resistMod: 0, note: "Snare (½PR окр.▲) останавливает и удерживает цель под давлением гравитации" }
      ]
    }
  },
  "Eternal Doom / Вечный Рок": {
    duration: "PR Раундов",
    targetMode: "enemy",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "all", label: "Вечный Рок (все провалы — критические; успехи не более 1 СУ)", mod: 0, formula: "", adv: false, dis: true }
      ],
      specialTags: ["divination"]
    }
  },
  "Empower Of Past / Наделение Прошлого": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      specialTags: ["divination"]
    }
  },
  "Focus Will / Фокусировка Воли": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "wp", label: "Фокусировка Воли (+5 за каждую союзную цель к сопротивлению психосилам)", mod: 0, formula: "5*PR", adv: false, dis: false }
      ],
      specialTags: ["antiWarp"]
    }
  },
  "Force Of Asuryan / Сила Азуриана": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charValueBonuses: [
        { stat: "ws",  value: 0, formula: "2*PR" },
        { stat: "bs",  value: 0, formula: "2*PR" },
        { stat: "s",   value: 0, formula: "2*PR" },
        { stat: "t",   value: 0, formula: "2*PR" },
        { stat: "ag",  value: 0, formula: "2*PR" },
        { stat: "int", value: 0, formula: "2*PR" },
        { stat: "per", value: 0, formula: "2*PR" },
        { stat: "wp",  value: 0, formula: "2*PR" },
        { stat: "fel", value: 0, formula: "2*PR" },
        { stat: "inf", value: 0, formula: "2*PR" }
      ],
      testMods: [
        { scope: "attack", label: "Сила Азуриана (тесты атак)", mod: 0, formula: "3*PR", adv: false, dis: false },
        { scope: "evade",  label: "Сила Азуриана (физические избегания)", mod: 0, formula: "3*PR", adv: false, dis: false }
      ]
    }
  },
  "Fortune / Фортуна": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "evade", label: "Фортуна (нельзя застать врасплох; избегание Незримых атак)", mod: 0, formula: "3*PR", adv: false, dis: false }
      ],
      specialTags: ["divination"]
    }
  },
  "Ghostwalk / Призрачный Шаг": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      speedFormula: "PR",
      initFormula: "PR",
      testMods: [
        { scope: "athletics", label: "Призрачный Шаг (автопроход Трудного Ландшафта; +50 против Graviton)", mod: 50, formula: "", adv: false, dis: false }
      ]
    }
  },
  "Guide / Направление": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charValueBonuses: [{ stat: "bs", value: 0, formula: "3*PR" }],
      specialTags: ["divination", "dispel"]
    }
  },
  "Impair Senses / Ослабление Чувств": {
    duration: "Поддержание",
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "evade", label: "Ослабление Чувств (−3×PR к Избеганию; −5×PR с талантом Paranoia)", mod: 0, formula: "-3*PR", adv: false, dis: false }
      ],
      inflictConditions: [
        { key: "stupor", rounds: "", level: "", resistChar: "wp", resistMod: -20, note: "Перед каждым действием тест W−20 или цель бездействует, теряя ОД" }
      ],
      specialTags: ["mindControl", "holo"]
    }
  },
  "Mind War / Война Умов": {
    duration: "1 Раунд",
    targetMode: "enemy",
    charDamageStat: "int",
    charDamageFormula: "1d3",
    profiles: [
      { label: "Война Умов (неизбегаемое попадание за успех; при смерти — Fear (2))", damage: "1d10+PR", damageType: "blast", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      fearRating: 2,
      specialTags: ["autoHit", "dispel", "antiWarp", "techDisrupt"]
    }
  },
  "Phoenix Spirit / Дух Феникса": {
    duration: "Поддержание",
    targetMode: "summon",
    effects: {
      targetScope: "allies",
      specialTags: ["summon", "aura", "resurrect"]
    }
  },
  "Quicken Of Reality / Ускорение Реальности": {
    duration: "Поддержание",
    targetMode: "aoe",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      speedFormula: "-PR",
      testMods: [
        { scope: "athletics", label: "Ускорение Реальности (окружающая реальность — Трудный Ландшафт−30)", mod: -30, formula: "", adv: false, dis: false }
      ],
      specialTags: ["aura", "time"]
    }
  },
  "Temporal Weave / Временное Плетение": {
    duration: "1d5+1 Раундов",
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "helpless", rounds: "1d5+1", level: "", resistChar: "wp", resistMod: -30, note: "Стазис на 1d5+1 раундов (+1 за чётный СУ, или за каждый СУ при сопротивлении)" }
      ],
      specialTags: ["time"]
    }
  },
  "Will Of Asuryan / Воля Азуриана": {
    duration: "Поддержание",
    targetMode: "aoe",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "fear", label: "Воля Азуриана (Страх, Шок и Подавление)", mod: 0, formula: "10*PR", adv: false, dis: false }
      ],
      specialTags: ["aura"]
    }
  },
  "Witch Strike / Удар Ведьмы": {
    duration: "Поддержание",
    targetMode: "weapon",
    effects: {
      targetScope: "self",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "PR", penMod: 0, penFormula: "PR", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "force", rating: 0 }, { key: "blinding", rating: 1 }]
      },
      specialTags: ["forceFocus"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. toadVoidDreamer — Мечтатель Пустоты (Жабья Книга, все 12 из 12)
  // ═══════════════════════════════════════════════════════════════════════════
  "Aethersense / Эфирное Чувство": {
    duration: "Поддержание",
    targetMode: "aoe",
    effects: {
      targetScope: "self",
      grantedTraits: "Unnatural Senses (PR×25м)",
      testMods: [
        { scope: "awareness", label: "Эфирное Чувство (ощущение душ в варпе и предчувствие засад)", mod: 10, formula: "", adv: false, dis: false }
      ],
      specialTags: ["aura", "divination"]
    }
  },
  "Dispersion Field / Дисперсионное Поле": {
    duration: "Поддержание",
    targetMode: "self",
    effects: {
      targetScope: "self",
      armourFormula: "PR",
      specialTags: ["teleport"]
    }
  },
  "Dread of Deep Void / Страх Глубокой Пустоты": {
    duration: "½PR(окр.▼) Раундов",
    targetMode: "aoe",
    profiles: [
      { label: "Страх Глубокой Пустоты (имплозия: 1d5 непоглощ. X за провал T−10)", damage: "1d5", damageType: "blast", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Rad (2d10), Spray" },
      { label: "Страх Глубокой Пустоты (центр шаблона — вспышка жара)", damage: "2d10", damageType: "energy", damageSubtype: "Fl", penFormula: "0", penetration: 0, propsText: "Spray" }
    ],
    effects: {
      targetScope: "enemies",
      fatigueSelf: "1d3",
      inflictConditions: [
        { key: "radiation", rounds: "", level: "2d10", resistChar: "",  resistMod: 0,   note: "Взрывная декомпрессия (½PR окр.▼ раундов вакуума) + пробивающее броню Rad (2d10)" },
        { key: "bleeding",  rounds: "", level: "",     resistChar: "t", resistMod: -10, note: "Имплозия: T−10 (или Trade(Voidfarer)+10) — 1d5 непоглощ. X и тесты на Кровотечение" }
      ],
      specialTags: ["void", "unsoakable", "ignoreArmor"]
    }
  },
  "Path-Ward / Оберегающий Путь": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "athletics", label: "Оберегающий Путь (Трудный Ландшафт; автопроход мин; без Караула/Свободных атак)", mod: 30, formula: "", adv: false, dis: false }
      ],
      specialTags: ["invisibility"]
    }
  },
  "Spiritshield / Духовный Щит": {
    duration: "Поддержание",
    targetMode: "self",
    effects: {
      targetScope: "self",
      forceFieldFormula: "7*PR",
      shieldNature: "warp",
      shieldType: "dome",
      overloadThreshold: 0,
      specialTags: ["antiWarp", "antiDaemon"]
    }
  },
  "Soul Scry / Духовное Гадание": {
    duration: "1d5+1 Раундов",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      grantedTraits: "Fearless",
      testMods: [
        { scope: "fear", label: "Духовное Гадание (+15×Успехи против Страха и Подавления; 5+ СУ → +1 ОС)", mod: 0, formula: "max(15,15*Успехи)", adv: false, dis: false }
      ],
      specialTags: ["divination", "immuneFear"]
    }
  },
  "Warp Blink / Варп-Миг": {
    targetMode: "aoe",
    effects: {
      targetScope: "self",
      flyerFormula: "PR",
      veilDelta: -1,
      fatigueSelf: "1",
      specialTags: ["aura", "teleport", "void"]
    }
  },
  "Warp Tunnel / Варп-Туннель": {
    duration: "Поддержание",
    targetMode: "summon",
    effects: {
      targetScope: "aoe",
      fearRating: 1,
      specialTags: ["summon", "teleport", "void"]
    }
  },
  "Webway Breach / Брешь в Паутине": {
    duration: "Поддержание",
    targetMode: "summon",
    maxTargets: "10*PR",
    effects: {
      targetScope: "allies",
      specialTags: ["summon", "teleport", "time"]
    }
  },
  "Webway Maze / Лабиринт Паутины": {
    duration: "Поддержание",
    targetMode: "aoe",
    profiles: [
      { label: "Лабиринт Паутины (заточение в случайный узел Паутины 1d10)", damage: "0", damageType: "energy", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Blast (PR)" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["teleport", "void"]
    }
  },
  "Webway Rift / Разлом в Паутине": {
    targetMode: "aoe",
    profiles: [
      { label: "Разлом в Паутине (случайный тип урона 1d5: I/R/X/E/C)", damage: "5d10", damageType: "energy", damageSubtype: "", penFormula: "1d10", penetration: 0, propsText: "Flame, Spray, Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      corTarget: "1d10",
      inflictConditions: [
        { key: "burning", rounds: "", level: "", resistChar: "ag", resistMod: 0, note: "Flame + Warp Weapon; +1d10 Cor (или +1d5 Cor при Cor 20–89)" }
      ],
      specialTags: ["antiDaemon", "void"]
    }
  },
  "Withering Radiance / Иссушающее Сияние": {
    targetMode: "enemy",
    profiles: [
      { label: "Иссушающее Сияние (при непоглощённом уроне — T−10 или столько же урона в S/T/A)", damage: "2d10+PR", damageType: "rending", damageSubtype: "", penFormula: "10", penetration: 10, propsText: "Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["ignoreArmor"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. toadWeave — Плетение / Таинства Фэйна (Жабья Книга, 11 сил из 12)
  // ═══════════════════════════════════════════════════════════════════════════
  "Ancestral Gaze / Взор Предков": {
    targetMode: "enemy",
    profiles: [
      { label: "Взор Предков", damage: "2d10+PR", damageType: "energy", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "" },
      { label: "Взор Предков (с талантом Hatred: +10 к попаданию)", damage: "2d10+2*PR", damageType: "energy", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "" }
    ],
    effects: {
      targetScope: "enemies"
    }
  },
  "Feel The Contempt / Почувствуй Презрение": {
    duration: "Поддержание",
    targetMode: "enemy",
    maxTargets: "бPR",
    effects: {
      targetScope: "enemies",
      speedFormula: "-PR",
      fearRating: 1,
      testMods: [
        { scope: "ws", label: "Почувствуй Презрение (физические действия)", mod: 0, formula: "-5*max(1,Успехи)", adv: false, dis: false },
        { scope: "bs", label: "Почувствуй Презрение (физические действия)", mod: 0, formula: "-5*max(1,Успехи)", adv: false, dis: false },
        { scope: "ag", label: "Почувствуй Презрение (физические действия)", mod: 0, formula: "-5*max(1,Успехи)", adv: false, dis: false }
      ],
      inflictConditions: [
        { key: "prone", rounds: "", level: "", resistChar: "wp", resistMod: 20, note: "Особо слабые цели падают ниц; псайкер получает Fear (1) до конца битвы" }
      ]
    }
  },
  "Ancestral Wrath / Гнев Предков": {
    targetMode: "enemy",
    profiles: [
      { label: "Гнев Предков (двойной Tearing: +2 куба, выбрать лучший)", damage: "2d10+PR", damageType: "energy", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Blast (1), Devastating (3), Tearing" },
      { label: "Гнев Предков (с талантом Hatred: +10 к попаданию)", damage: "2d10+2*PR", damageType: "energy", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Blast (1), Devastating (3), Tearing" }
    ],
    effects: {
      targetScope: "enemies"
    }
  },
  "Crushing Contempt / Подавляющее Презрение": {
    duration: "Поддержание",
    targetMode: "aoe",
    effects: {
      targetScope: "enemies",
      speedFormula: "-PR",
      testMods: [
        { scope: "ws", label: "Подавляющее Презрение (физические действия)", mod: 0, formula: "-5*max(1,Успехи)", adv: false, dis: false },
        { scope: "bs", label: "Подавляющее Презрение (физические действия)", mod: 0, formula: "-5*max(1,Успехи)", adv: false, dis: false },
        { scope: "ag", label: "Подавляющее Презрение (физические действия)", mod: 0, formula: "-5*max(1,Успехи)", adv: false, dis: false }
      ],
      inflictConditions: [
        { key: "prone", rounds: "", level: "", resistChar: "s", resistMod: -10, note: "Сбивает с ног; для Движения/Отскока/Уворота нужен тест S−10 или вновь сбит с ног" }
      ],
      specialTags: ["aura"]
    }
  },
  "Fortify (Weave) / Укрепление (Плетение)": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      charBonuses: [{ stat: "t", value: 0, formula: "½PR(окр.▲)" }],
      testMods: [
        { scope: "t", label: "Укрепление (сопротивление Холоду/Жаре/Ядам/Болезням/Оглуш./Ослеп./Глухоте)", mod: 0, formula: "3*PR", adv: false, dis: false }
      ]
    }
  },
  "Grudge / Обида": {
    duration: "Поддержание",
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      testMods: [
        { scope: "attack", label: "Обида (+5 скватам / +3 прочим за Обиду; 5+ Обид — Преимущество, 10 — +1d10 Dmg)", mod: 0, formula: "max(5,min(50,5*Успехи))", adv: false, dis: false },
        { scope: "evade",  label: "Обида (+5 скватам / +3 прочим к Избеганию атак цели за Обиду)", mod: 0, formula: "max(5,min(50,5*Успехи))", adv: false, dis: false }
      ]
    }
  },
  "Power of Fortify / Сила Укрепления": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "wp", label: "Сила Укрепления (реактивный тест W+20 / +40 против Hatred: −1 урон за СУ)", mod: 20, formula: "", adv: false, dis: false }
      ]
    }
  },
  "Grudgepyre / Погребающая Обида": {
    targetMode: "enemy",
    profiles: [
      { label: "Погребающая Обида (X = число Обид на цели)", damage: "2d10+3*X", damageType: "energy", damageSubtype: "Fl", penFormula: "3*X", penetration: 0, propsText: "Blast (3), Flame (2d10+X)" },
      { label: "Погребающая Обида (против цели с Hatred)", damage: "3d10+3*X", damageType: "energy", damageSubtype: "Fl", penFormula: "3*X", penetration: 0, propsText: "Blast (3), Flame (2d10+X)" }
    ],
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "burning", rounds: "", level: "2d10+X", resistChar: "ag", resistMod: 0, note: "Flame (2d10+X), где X — количество Обид на цели" }
      ]
    }
  },
  "Interface Echo / Эхо Интерфейса": {
    duration: "Поддержание",
    targetMode: "ally",
    maxTargets: "10*PR",
    effects: {
      targetScope: "allies",
      testMods: [
        { scope: "command", label: "Эхо Интерфейса (командир +10 к Командованию; союзники берут его лучшие навыки)", mod: 10, formula: "", adv: false, dis: false }
      ],
      specialTags: ["divination"]
    }
  },
  "Null Vortex / Нуль Вихрь": {
    duration: "Поддержание",
    targetMode: "enemy",
    maxTargets: "PR",
    effects: {
      targetScope: "enemies",
      inflictConditions: [
        { key: "nullField", rounds: "", level: "", resistChar: "wp", resistMod: -40, note: "Отключает все силовые щиты, голополя и технологии щитов (кроме броневых дефлекторов)" }
      ],
      specialTags: ["dispel", "techDisrupt", "antiWarp", "forceFocus"]
    }
  },
  "Blót / Блот": {
    duration: "Поддержание",
    targetMode: "enemy",
    profiles: [
      { label: "Блот (касание: 1d5 непоглощ. C или X по машинам за провал T−20)", damage: "1d5", damageType: "chemical", damageSubtype: "", penFormula: "0", penetration: 0, propsText: "Corrosive (1d5+1)" }
    ],
    effects: {
      targetScope: "enemies",
      weaponBuff: {
        enabled: true, scope: "melee",
        damageMod: 0, damageFormula: "", penMod: 0, penFormula: "", rangeMod: 0,
        damageType: "", damageSubtype: "",
        addProps: [{ key: "corrosive", rating: 0, ratingF: "1d5+1" }]
      },
      inflictConditions: [
        { key: "poisoned", rounds: "1", level: "", resistChar: "t", resistMod: -20, note: "Опьянение на Провалы+1 раундов и 1d5 непоглощ. C/X за провал; безоружные атаки с Corrosive (1d5+1)" }
      ],
      specialTags: ["unsoakable", "techDisrupt"]
    }
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. toadRevenant — Ревенант (Жабья Книга, все 2 из 2)
  // ═══════════════════════════════════════════════════════════════════════════
  "Gaze of Ynnead / Взор Иннеада (Жаба)": {
    targetMode: "aoe",
    profiles: [
      { label: "Взор Иннеада (Жаба — мгновенная гибель неважных персонажей)", damage: "3d10+2*PR", damageType: "energy", damageSubtype: "", penFormula: "PR", penetration: 0, propsText: "Warp Weapon" }
    ],
    effects: {
      targetScope: "enemies",
      specialTags: ["ignoreArmor"]
    }
  },
  "Word of Phoenix / Слово Феникса (Жаба)": {
    duration: "Поддержание",
    targetMode: "aoe",
    maxTargets: "PR",
    effects: {
      targetScope: "allies",
      healFormula: "1",
      specialTags: ["aura", "resurrect"]
    }
  }
});
