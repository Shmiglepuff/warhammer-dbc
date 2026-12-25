// module/constants/death-cult.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Книга «Ассасин и Культ Смерти» (DoomBC) — чистые статические данные:
//   • Базовый архетип «Ассасин» + черта «Anatomy of Death / Анатомия Смерти»
//   • Арсенал Культов Смерти: 6 ед. оружия, 2 мод. оружия, 2 снаряжения, 2 яда
//   • Бестиарий: 4 противника + 1 Орда Культа Смерти (стр. 6–7)
//   • Таблицы генерации ячейки Культа (4×1d10), сюжетные зацепки и тактика ГМа
//  Листовой модуль без импортов из module/automation/* или module/sheets/*.
// ════════════════════════════════════════════════════════════════════════════

export const DEATH_CULT_BOOK_KEY = "deathcult";
export const DEATH_CULT_SOURCE = "Ассасин и Культ Смерти";

const IMG_WEAPON = "icons/svg/sword.svg";
const IMG_MOD    = "icons/svg/upgrade.svg";
const IMG_GEAR   = "icons/svg/item-bag.svg";
const IMG_TRAIT  = "icons/svg/item-bag.svg";
const IMG_DRUG   = "icons/svg/item-bag.svg";
const IMG_ACTOR  = "icons/svg/mystery-man.svg";

const prop = (key, rating = 0, rating2 = 0) => ({ key, rating, rating2 });
const FX0 = {
  charBonusStat: "", charBonusValue: 0, charBonuses: [], charValueBonuses: [],
  armourAll: 0, naturalArmour: 0,
  apAll: 0, apHead: 0, apBody: 0, apArms: 0, apLegs: 0,
  fearRating: 0, sizeMod: 0, initMod: 0, speedMod: 0, woundsBonus: 0,
  flyer: 0, reactionsMod: 0
};
const TRAIT_FX0 = { charBonusStat: "", charBonusValue: 0, armourAll: 0, fearRating: 0, sizeMod: 0 };

// ── Базовый архетип «Ассасин» (стр. 1) ─────────────────────────────────────
export const DEATH_CULT_ARCHETYPE = {
  name: "Ассасин",
  race: "human",
  allowLoyalist: true,
  book: DEATH_CULT_BOOK_KEY,
  wounds: "10+1d5",
  charBonus: { ag: 5, per: 2 },
  skills: "Acrobatics, Awareness, Dodge+10, Stealth+10, Athletics или Parry, Deceive или Scrutiny, Security или Sleight of Hand, Medicae или Survival, Trade (Chymist) или Common Lore (любой 1), Acrobatics+10 или Awareness+10, Parry+10 или Security+10 или Sleight of Hand+10",
  talents: "Jaded, Quick Draw, Lightning Reflexes, Melee Training (любые 2), Weapon Training (любые 3), Exotic Weapon Training (любое 1), Backstab или Deadeye Shot или Snake Eater, Catfall или Leap Up или Unremarkable, Ambidextrous или Pirouette или Light Sleeper, Sure Strike или Marksman или Takedown, Close Quarters или Street Fighting или Disarm, Knife Fighter или Sharpshooter или Poisoner или Two Weapon Wielder (любой 1)",
  gear: "Sniper Rifle (Good.Q) или Long-Las или Needler Pistol или Power Weapon (до R2), 2×Knife (Best.Q, +Mono) или Dartcaster или Hand Crossbow (Best.Q) или Autopistol (Good.Q, +Silencer), 5 Модификаций для оружия (до R2), Syntskin Bodyglove + Chameleoline Cloak или Mesh Armour + Chameleoline Cloak, 3 Модификации для брони (до R2), 2 порции Ядов (до R1) + Injector (Good.Q) или Disguise Kit (Best.Q) или Multi-Key (Best.Q), Photo-Visor (Best.Q) или Stummer или Magnoculars (Best.Q)",
  trait: {
    name: "Anatomy of Death / Анатомия Смерти",
    benefit: "Ассасин хорошо знает, где проходят крупные артерии и стыки брони. Потратив Полудействие на изучение видимой цели (либо бесплатно при атаке Врасплох или с типом Незримое), он подготавливает следующую атаку по ней до конца своего следующего Хода. В расчёте Пробития Брони удвоенная или утроенная AP цели уменьшается на P.b Ассасина (не ниже базовой AP), а штраф Избирательной атаки снижается на 10. При попадании Ассасин узнаёт точные AP поражённой части тела и T.b цели."
  },
  desc: "Наёмный убийца, привыкший работать тихо и наверняка. Доступен расам: Человек, Ратлинг, Гарпия, Нага, Сплайс, Йигори."
};

// ── Базовая черта архетипа для компендиума traits ──────────────────────────
export const DEATH_CULT_BASE_TRAITS = [
  {
    name: "Anatomy of Death / Анатомия Смерти",
    type: "trait",
    img: IMG_TRAIT,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      description: DEATH_CULT_ARCHETYPE.trait.benefit,
      benefit: "Полудействие (либо бесплатно Врасплох / с типом Незримое): до конца след. Хода удвоенная/утроенная AP цели −P.b (не ниже базовой AP), штраф Избирательной атаки −10; при попадании раскрывает AP локации и T.b цели.",
      hasRating: false,
      rating: 0,
      hasRating2: false,
      rating2: 0,
      effects: { ...TRAIT_FX0 }
    }
  }
];

// ── Арсенал Культов Смерти: Оружие (стр. 4) ────────────────────────────────
const DC_WEP_MELEE  = ["Культы Смерти", "Рукопашное"];
const DC_WEP_THROWN = ["Культы Смерти", "Метательное"];

export const DEATH_CULT_WEAPONS = [
  {
    name: "Misericorde / Мизерикорд",
    type: "weapon",
    img: IMG_WEAPON,
    folder: DC_WEP_MELEE,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      weaponClass: "melee",
      weaponType: "lowtech",
      range: 1,
      balance: 0,
      grips: "1р (Об)",
      profileLabel: "Нож",
      rof_single: 0, rof_semi: 0, rof_full: 0,
      damage: "1d5+1",
      damageType: "rending",
      penetration: 3,
      magazineCur: 0, magazineMax: 0, reload: "–",
      quality: "common",
      availability: 1,
      weight: 0.2,
      weaponProps: [prop("precise"), prop("razorSharp")],
      rangeBands: [],
      special: "Нож; Хват 1р [Об]; Досягаемость 1. При Избирательной атаке в сочленение или глаз с приёмом Выпад дополнительно снижает штраф на 10.",
      description: "Узкий трёхгранный стилет, выкованный для прокола сочленений доспехов и визоров. При Избирательной атаке в сочленение или глаз с приёмом Выпад дополнительно снижает штраф на 10."
    }
  },
  {
    name: "Sanguine Falx / Багровый Фалькс",
    type: "weapon",
    img: IMG_WEAPON,
    folder: DC_WEP_MELEE,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      weaponClass: "melee",
      weaponType: "lowtech",
      range: 2,
      balance: 1,
      grips: "1р (Об)",
      profileLabel: "Меч",
      rof_single: 0, rof_semi: 0, rof_full: 0,
      damage: "1d10+1",
      damageType: "rending",
      penetration: 2,
      magazineCur: 0, magazineMax: 0, reload: "–",
      quality: "common",
      availability: 1,
      weight: 0.8,
      weaponProps: [prop("tearing")],
      rangeBands: [],
      special: "Меч; Хват 1р [Об]; Досягаемость 1–2. Бесшумен; тесты Medicae на остановку Кровотечения от ран этим оружием получают штраф −10.",
      description: "Короткий изогнутый клинок с волнистым зазубренным лезвием, любимый у Моритат и Кровавой Паутины. В отличие от цепных аналогов работает бесшумно; тесты Medicae на остановку Кровотечения от ран этим оружием получают штраф −10."
    }
  },
  {
    name: "Death Cult Power Blade / Силовой Клинок Культа",
    type: "weapon",
    img: IMG_WEAPON,
    folder: DC_WEP_MELEE,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      weaponClass: "melee",
      weaponType: "power",
      range: 3,
      balance: 2,
      grips: "1р (Об)",
      profileLabel: "Сабля",
      rof_single: 0, rof_semi: 0, rof_full: 0,
      damage: "1d10+4",
      damageType: "rending",
      penetration: 6,
      magazineCur: 0, magazineMax: 0, reload: "–",
      quality: "common",
      availability: 3,
      weight: 0.8,
      weaponProps: [prop("powerField"), prop("precise")],
      rangeBands: [],
      special: "Сабля; Хват 1р [Об]; Досягаемость 2–3. Наносит режущий R-Dmg, не светится и не гудит во включённом состоянии, но на него нельзя устанавливать другие излучатели силовых полей.",
      description: "Тонкий, сбалансированный силовой клинок со стабильным полем. Наносит режущий R-Dmg, не светится и не гудит во включённом состоянии, но на него нельзя устанавливать другие излучатели силовых полей."
    }
  },
  {
    name: "Executioner's Greatblade / Клинок Палача",
    type: "weapon",
    img: IMG_WEAPON,
    folder: DC_WEP_MELEE,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      weaponClass: "melee",
      weaponType: "lowtech",
      range: 5,
      balance: -1,
      grips: "2р (Бл)",
      profileLabel: "Меч",
      rof_single: 0, rof_semi: 0, rof_full: 0,
      damage: "2d10+2",
      damageType: "rending",
      penetration: 4,
      magazineCur: 0, magazineMax: 0, reload: "–",
      quality: "common",
      availability: 2,
      weight: 3.2,
      weaponProps: [prop("extreme", 9), prop("felling", 2)],
      rangeBands: [],
      special: "Меч; Хват 2р [Бл]; Досягаемость 3–5. Длинный безгардовый меч с утяжелённым обухом для ритуальных казней.",
      description: "Длинный безгардовый меч с утяжелённым обухом для ритуальных казней. Встречается и силовой вариант (Power, R: 3): +3 Dmg, +3 Pen (Pen 7), тип урона E и свойство Power Field."
    }
  },
  {
    name: "Power Executioner's Greatblade / Силовой Клинок Палача",
    type: "weapon",
    img: IMG_WEAPON,
    folder: DC_WEP_MELEE,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      weaponClass: "melee",
      weaponType: "power",
      range: 5,
      balance: -1,
      grips: "2р (Бл)",
      profileLabel: "Меч",
      rof_single: 0, rof_semi: 0, rof_full: 0,
      damage: "2d10+5",
      damageType: "energy",
      penetration: 7,
      magazineCur: 0, magazineMax: 0, reload: "–",
      quality: "common",
      availability: 3,
      weight: 3.2,
      weaponProps: [prop("extreme", 9), prop("felling", 2), prop("powerField")],
      rangeBands: [],
      special: "Меч; Хват 2р [Бл]; Досягаемость 3–5. Силовой вариант Клинка Палача: +3 Dmg, Pen 7, E-Dmg, Power Field.",
      description: "Силовой вариант длинного безгардового меча Палачей Культа Смерти (+3 Dmg, Pen 7, тип урона E и свойство Power Field)."
    }
  },
  {
    name: "Mortis Needles / Иглы Смерти",
    type: "weapon",
    img: IMG_WEAPON,
    folder: DC_WEP_THROWN,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      weaponClass: "thrown",
      weaponType: "lowtech",
      range: 0,
      balance: 0,
      grips: "1р",
      profileLabel: "Метат.",
      rof_single: 1, rof_semi: 0, rof_full: 0,
      damage: "1d5-1",
      damageType: "rending",
      penetration: 3,
      magazineCur: 0, magazineMax: 0, reload: "–",
      quality: "common",
      availability: 0,
      weight: 0.05,
      weaponProps: [prop("precise"), prop("razorSharp")],
      rangeBands: [],
      special: "Метат.; Хват 1р; Дальность S.b×4 м (+S.b к урону; +A.b при Dance of Death). +10 на сокрытие через Sleight of Hand; реквизируются наборами по 10 штук; могут нести яды вектора Рана.",
      description: "Тонкие утяжелённые стальные иглы, которые прячут в рукавах и складках покрова (+10 на сокрытие через Sleight of Hand). Реквизируются наборами по 10 штук; могут нести яды вектора Рана."
    }
  }
];

// ── Модификации оружия Культов Смерти (стр. 4) ─────────────────────────────
const WMOD_FX0 = {
  attackMod: 0, damageMod: 0, dmgDiceMod: 0, penMod: 0,
  rangeMod: 0, rangeMult: 1,
  clipMod: 0, clipMult: 1, clipSet: 0,
  rofSemiMod: 0, rofFullMod: 0, rofSemiSet: -1, rofFullSet: -1,
  reliabilityMod: 0, balanceMod: 0, balanceSet: "", penSet: 0,
  parryMod: 0, shieldApMod: 0, shieldBlastDouble: false,
  singleShotMod: 0, semiMod: 0, fullMod: 0, aimMod: 0, calledShotMod: 0,
  singleDmgMod: 0, semiDmgMod: 0, fullDmgMod: 0,
  reloadMod: 0, reloadMult: 1, pointBlankRange: 0,
  critFailMod: 0, critBonus: 0, targetEvadeMod: 0, shieldRatingPenalty: 0,
  damageTypeOverride: "", damageSubtype: "",
  weightPct: 0, addProps: [], removeProps: [], propDeltas: [], condMods: []
};

export const DEATH_CULT_WEAPON_MODS = [
  {
    name: "Reverse-Balanced Hilt / Рукоять Обратного Хвата",
    type: "weaponMod",
    img: IMG_MOD,
    folderParent: "Рукопашное",
    folder: "Клинки",
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      description: "Рукоять с перенесённым центром тяжести и упором под мизинец. Убирает штраф −10 на тесты WS в Обратном Хвате и даёт +5 к Финтам в этом хвате, но накладывает −5 на тесты WS в обычном хвате.",
      notes: "",
      category: "melee",
      modGroup: "blades",
      requirement: "Одноручный нож, меч или сабля с хватом [Об]. Установка: Tech-Use+0 или Trade (Weaponsmith)+20 (если не с оружием).",
      installedOn: "",
      weight: 0,
      availability: 1,
      quality: "common",
      effects: {
        ...WMOD_FX0,
        attackMod: -5,
        condMods: [
          {
            label: "Обратный Хват (убирает −10 WS и −5 обычного хвата, +5 к Финтам)",
            atk: 15,
            dmg: 0,
            pen: 0,
            dmgDice: 0,
            wp: [],
            rm: [],
            note: "В Обратном Хвате убирает штраф −10 WS и даёт +5 к Финтам; в обычном хвате −5 WS."
          }
        ]
      }
    }
  },
  {
    name: "Blood Reservoir / Кровавый Канал",
    type: "weaponMod",
    img: IMG_MOD,
    folderParent: "Рукопашное",
    folder: "Клинки",
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      description: "Полые микроканалы в лезвии, соединённые с вакуумной колбой в навершии (вмещает 3 пробы крови). Раз в Ход при Пробитии Брони цель получает +1 непоглощаемого R-Dmg, а если она уже страдает от Кровотечения — штраф −1 на следующий тест на смерть от Кровотечения (до −2 за Раунд).",
      notes: "",
      category: "melee",
      modGroup: "blades",
      requirement: "Рукопашное оружие с R-Dmg, не цепное. Установка: Tech-Use+0 или Trade (Weaponsmith)+20 (если не с оружием).",
      installedOn: "",
      weight: 0,
      availability: 1,
      quality: "common",
      effects: {
        ...WMOD_FX0,
        condMods: [
          {
            label: "Кровавый Канал (1/Ход при Пробитии Брони: +1 непогл. R-Dmg; при Кровотечении −1 на тест смерти)",
            atk: 0,
            dmg: 0,
            pen: 0,
            dmgDice: 0,
            wp: [],
            rm: [],
            note: "Вмещает 3 пробы крови. 1/Ход при Пробитии Брони: +1 непоглощаемого R-Dmg и −1 на следующий тест смерти от Кровотечения (до −2/Раунд)."
          }
        ]
      }
    }
  }
];

// ── Снаряжение Культов Смерти (стр. 4) ─────────────────────────────────────
export const DEATH_CULT_GEAR = [
  {
    name: "Death Cult Shroud / Ритуальный Покров",
    type: "gear",
    img: IMG_GEAR,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      gearCategory: "misc",
      availability: 1,
      weight: 1,
      quantity: 1,
      quality: "common",
      worn: "Плащ / Капюшон",
      description: "Пропитанное сажей и пеплом многослойное одеяние с маской-капюшоном (надевается поверх мягкой брони, не нарушает Лёгкий Покров и не совмещается с другими плащами). Даёт +10 на Stealth в тенях, +20 на Sleight of Hand для сокрытия лёгкого оружия (Rng ≤ 3 и пистолетов) и +10 на тесты против газов и дыма.",
      effect: "+10 Stealth в тенях; +20 Sleight of Hand на сокрытие лёгкого оружия (Rng ≤ 3 и пистолетов); +10 против газов и дыма. Не нарушает Лёгкий Покров; не совмещается с другими плащами.",
      reminder: "Покров Культа: +10 Stealth в тенях, +20 Sleight of Hand (сокрытие оружия), +10 против газов/дыма",
      isRig: false,
      rig: { comfort: "normal", backSlot: false, slots: [], magLocks: [] },
      itemSize: "",
      linkedWeapon: "",
      qualityEffects: { poor: "", good: "", best: "" },
      bonuses: [
        { skill: "stealth", value: 10, cond: "в тенях" },
        { skill: "sleightOfHand", value: 20, cond: "сокрытие лёгкого оружия (Rng ≤ 3 и пистолетов)" },
        { skill: "t", value: 10, cond: "против газов и дыма" }
      ],
      effects: { ...FX0 }
    }
  },
  {
    name: "Exsanguinator Vial / Фляга Эксангвинатора",
    type: "gear",
    img: IMG_GEAR,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      gearCategory: "misc",
      availability: 1,
      weight: 0.2,
      quantity: 1,
      quality: "common",
      worn: "Пояс",
      description: "Поясной набор из 5 ритуальных склянок для сбора жертвенной крови (каждая сохраняет собранную с раненого или убитого врага кровь свежей до суток). Выпив за Полудействие свежую кровь достойного противника, адепт Культа Смерти снимает 1 Усталости и получает +10 на тесты Страха и Подавления до конца сцены (1 раз за сцену).",
      effect: "5 склянок (хранят кровь до суток). Полудействие (1/сцена): выпить свежую кровь достойного врага → −1 Усталость и +10 на Страх и Подавление до конца сцены.",
      reminder: "Фляга Эксангвинатора (1/сцена): −1 Усталость и +10 Страх/Подавление",
      isRig: false,
      rig: { comfort: "normal", backSlot: false, slots: [], magLocks: [] },
      itemSize: "",
      linkedWeapon: "",
      qualityEffects: { poor: "", good: "", best: "" },
      bonuses: [],
      effects: { ...FX0 }
    }
  }
];

// ── Яды Культов Смерти (стр. 4) ────────────────────────────────────────────
export const DEATH_CULT_POISONS = [
  {
    name: "Mute-Venom / Некротик Тишины",
    type: "drug",
    img: IMG_DRUG,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      description: "Парализует гортань и сжимает бронхи жертвы. Вектор: Рана, Инъекция. Эффект: 5.",
      drugCategory: "poison",
      deliveryMethod: "wound",
      availability: 1,
      weight: 0.05,
      quantity: 1,
      duration: "1d5 Раундов",
      effect: "Эффект 5. Вектор: Рана, Инъекция. Тест T−10 при попадании.",
      poisonVector: ["wound", "injection"],
      poisonTestChar: "t",
      poisonTestMod: -10,
      poisonGrantsCondition: "poisoned",
      poisonGrantsConditionLevel: 1,
      poisonEffect: "При провале теста T−10 на 1d5 Раундов цель не может кричать, отдавать Команды и читать вербальные психосилы, а её тесты Athletics и Dodge получают штраф −10."
    }
  },
  {
    name: "Sanguine Bloom / Алый Цвет",
    type: "drug",
    img: IMG_DRUG,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      description: "Агрессивный гемотоксин-антикоагулянт. Вектор: Рана, Инъекция. Эффект: 5.",
      drugCategory: "poison",
      deliveryMethod: "wound",
      availability: 2,
      weight: 0.05,
      quantity: 1,
      duration: "До снятия яда",
      effect: "Эффект 5. Вектор: Рана, Инъекция. Тест T−10 при попадании.",
      poisonVector: ["wound", "injection"],
      poisonTestChar: "t",
      poisonTestMod: -10,
      poisonGrantsCondition: "bleeding",
      poisonGrantsConditionLevel: 1,
      poisonEffect: "При провале теста T−10 цель немедленно получает Кровотечение (если уже кровоточит — сразу +2 уровня Обескровливания), а тесты Medicae на его остановку получают штраф −20 до снятия яда."
    }
  }
];

// ── Бестиарий Культов Смерти (стр. 6–7) ────────────────────────────────────
const makeChars = (m) => {
  const o = {};
  for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]) {
    const base = m[k] ?? 0;
    o[k] = { base, advance: 0, supernatural: 0, improvement: "none", total: base, bonus: Math.floor(base / 10), cost: 0 };
  }
  return o;
};
const makeHordeChars = (m) => {
  const o = {};
  for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"]) {
    const base = m[k] ?? 0;
    o[k] = { base, advance: 0, total: base, bonus: Math.floor(base / 10) };
  }
  return o;
};
const makeSkills = (m) => {
  const o = {};
  for (const [k, rank] of Object.entries(m)) o[k] = { rank, cost: 0, total: 0 };
  return o;
};
const dcTrait = (name, benefit, effects = {}, rating = 0, hasRating = false) => ({
  inline: {
    name,
    type: "trait",
    img: IMG_TRAIT,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      description: "",
      benefit,
      hasRating,
      rating,
      hasRating2: false,
      rating2: 0,
      effects: { ...TRAIT_FX0, ...effects }
    }
  }
});
const dcTal = (q) => ({ pack: "talents", q });
const dcArmor = (name, ap, quality = "common", special = "") => ({
  inline: {
    name,
    type: "armor",
    img: "icons/svg/shield.svg",
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      armorType: "mesh",
      head: ap, body: ap, leftArm: ap, rightArm: ap, leftLeg: ap, rightLeg: ap,
      maxAgility: 100,
      strengthBonus: 0, wpBonus: 0,
      quality, availability: 0, weight: 2,
      properties: [], propRatings: {},
      equipped: true,
      special,
      description: special
    }
  }
});
const dcWep = (name, o) => ({
  inline: {
    name,
    type: "weapon",
    img: IMG_WEAPON,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      weaponClass: o.cls || "melee",
      weaponType: o.wtype || "lowtech",
      range: o.range ?? 1,
      balance: o.balance ?? 0,
      grips: o.grips || "1р (Об)",
      profileLabel: o.profileLabel || "",
      rof_single: o.rof?.[0] ?? 0,
      rof_semi: o.rof?.[1] ?? 0,
      rof_full: o.rof?.[2] ?? 0,
      damage: o.dmg,
      damageType: o.dtype || "rending",
      penetration: o.pen ?? 0,
      magazineCur: o.clip ?? 0,
      magazineMax: o.clip ?? 0,
      reload: o.reload || "–",
      quality: o.quality || "common",
      availability: o.r ?? 0,
      weight: o.weight ?? 0.5,
      equipped: o.equipped ?? true,
      weaponProps: (o.props || []).map(p => typeof p === "string" ? prop(p) : prop(p.key, p.rating || 0, p.rating2 || 0)),
      rangeBands: [],
      special: o.special || "",
      description: o.special || ""
    }
  }
});

export const DEATH_CULT_BESTIARY = [
  {
    name: "Послушник Культа Смерти / Death Cult Novice",
    folderParent: "Культы Смерти",
    folder: "Адепты Культа",
    img: IMG_ACTOR,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      race: "human",
      alignment: "renegade",
      size: 0,
      characteristics: makeChars({ ws: 38, bs: 32, s: 32, t: 34, ag: 44, int: 30, per: 38, wp: 36, fel: 22, inf: 0 }),
      wounds: { value: 12, max: 12, critical: 0, firstAidUsed: false },
      corruption: { value: 0, threshold: 0 },
      fate: { value: 0, max: 0 },
      skills: makeSkills({ acrobatics: "trained", awareness: "knows", dodge: "trained", stealth: "trained" }),
      notes: "<p>Младший адепт ячейки, прошедший первые испытания темнотой и клинком. У него ещё нет сверхчеловеческой скорости старших братьев, но он уже умеет выслеживать цель в тенях и бить в стыки брони.</p>"
        + "<p><b>Броня:</b> Syntskin Bodyglove 2/2/2/2 (T.b 3 · Погл. 5/5/5/5) · <b>SPD:</b> 4/8/12/24 · <b>Init:</b> 4.</p>"
        + "<p><b>Снаряжение:</b> Дымовая граната.</p>"
        + "<p><b>Поведение:</b> Послушники избегают открытых схваток. Они держатся во мраке, тратят Полудействие на Anatomy of Death или бьют из засады Избирательной атакой с типом Незримое ножом в сочленение (удваивая куб Dmg через Backstab), а при раскрытии бросают дым и отходят к старшим адептам.</p>"
    },
    kit: [
      dcArmor("Syntskin Bodyglove / Комбинезон из Синтекожи", 2, "common", "Мягкая броня 2/2/2/2 (Лёгкий Покров)."),
      dcWep("Combat Knife / Боевой Нож (×2)", { cls: "melee", wtype: "lowtech", range: 1, balance: 0, grips: "1р (Об)", profileLabel: "Нож", dmg: "1d5", dtype: "rending", pen: 2, props: ["precise"], weight: 0.5, special: "1р [Об] · Нож · Rng 0–1 · с S.b 3 даёт 1d5+3 R, Pen 2, Precise." }),
      dcWep("Misericorde / Мизерикорд", { cls: "melee", wtype: "lowtech", range: 1, balance: 0, grips: "1р (Об)", profileLabel: "Нож", dmg: "1d5+1", dtype: "rending", pen: 3, props: ["precise", "razorSharp"], weight: 0.2, equipped: false, special: "Альтернатива: 1р [Об] · Нож · Rng 1 · с S.b 3 даёт 1d5+4 R, Pen 3, Precise, Razor Sharp; Выпад в стык/глаз −10 штрафа." }),
      dcWep("Mortis Needles / Иглы Смерти (×3)", { cls: "thrown", wtype: "lowtech", range: 12, grips: "1р", profileLabel: "Метат.", rof: [1, 0, 0], dmg: "1d5-1", dtype: "rending", pen: 3, props: ["precise", "razorSharp"], weight: 0.15, special: "Метат. · 12 м · с S.b 3 даёт 1d5+2 R, Pen 3, Precise, Razor Sharp." }),
      dcTrait("Anatomy of Death / Анатомия Смерти", "Полудействие (либо бесплатно Врасплох / с типом Незримое): до конца след. Хода удвоенная/утроенная AP цели −3 (P.b), штраф Избирательной атаки −10; при попадании узнаёт AP и T.b цели."),
      dcTal(["Ambidextrous", "Амбидекстр"]),
      dcTal(["Backstab", "Удар в Спину"]),
      dcTal(["Catfall", "Кошачья Грация"]),
      dcTal(["Jaded", "Закалённый"]),
      dcTal(["Quick Draw", "Быстрое Извлечение"]),
      dcTal(["Two Weapon Wielder", "Бой с Двумя Оружиями"])
    ]
  },
  {
    name: "Адепт-Сангвинарий (Моритат) / Sanguinary Adept",
    folderParent: "Культы Смерти",
    folder: "Адепты Культа",
    img: IMG_ACTOR,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      race: "human",
      alignment: "renegade",
      size: 0,
      characteristics: makeChars({ ws: 52, bs: 36, s: 35, t: 38, ag: 56, int: 32, per: 44, wp: 42, fel: 25, inf: 28 }),
      wounds: { value: 16, max: 16, critical: 0, firstAidUsed: false },
      corruption: { value: 15, threshold: 0 },
      fate: { value: 0, max: 0 },
      skills: makeSkills({ acrobatics: "veteran", awareness: "trained", dodge: "veteran", medicae: "knows", stealth: "veteran" }),
      notes: "<p>Боец-фанатик из кровопускательных сект, почитающий каждую вскрытую артерию как подношение. Сражается парой зазубренных фальксов в Обратном Хвате, наносит глубокие рваные раны и сразу уходит в дым или темноту.</p>"
        + "<p><b>Броня:</b> Mesh Armour 4/4/4/4 (T.b 3 · Погл. 7/7/7/7) · <b>SPD:</b> 7/14/21/42 · <b>Init:</b> 7 · <b>Реакции:</b> 3.</p>"
        + "<p><b>Снаряжение:</b> Venom Drip с ядом Sanguine Bloom, Chameleoline Cloak. *Pen 6 при Ударе с Хода.</p>"
        + "<p><b>Поведение:</b> Начинает с разбега 3+ м, бьёт парной атакой в Обратном Хвате через Split Focus (обе руки получают +4 Pen, Extreme (9) и вешают Кровотечение + Sanguine Bloom), после чего откатывается через Assassin Strike обратно во мрак и скрывается.</p>"
    },
    kit: [
      dcArmor("Mesh Armour / Сетчатая Броня", 4, "common", "Мягкая броня 4/4/4/4 (Лёгкий Покров)."),
      dcWep("Sanguine Falx / Багровый Фалькс (×2, с Venom Drip)", { cls: "melee", wtype: "lowtech", range: 2, balance: 1, grips: "1р (Об)", profileLabel: "Меч", dmg: "1d10+1", dtype: "rending", pen: 2, props: ["tearing"], weight: 1.6, special: "×2 с Venom Drip (яд Sanguine Bloom). С Dance of Death (A.b 7): 1d10+8 R, Pen 2 (6 при Ударе с Хода), Tearing, Medicae −10; в Обратном Хвате: Rng 0, Extreme (9)." }),
      { pack: "gear", q: ["Chameleoline Cloak", "Хамелеолиновый Плащ"] },
      { pack: "chemistry", q: ["Sanguine Bloom", "Алый Цвет"] },
      dcTrait("Creed of the Cult (Сангвинарии) / Кредо Культа", "При Пробитии Брони клинком/метат. с R-Dmg цель получает Кровотечение (или +1 ур. Обескровливания). Клинки в Обратном Хвате получают Tearing (или Extreme (9/−1), если Tearing уже есть)."),
      dcTrait("Dance of Death / Танец Смерти", "(Лёгкий Покров) Dmg рукопашного/метат. от A.b (7); Удар с Хода +4 Pen и −15 Избег. (игнор штрафов Обр. Хвата); +1 Реакция на Избегание и Скользящий Шаг 3 м."),
      dcTrait("Darkness — My Old Friend / Тень — Мой Давний Друг", "Переброс Stealth и Sleight of Hand; +20 Stealth в сумерках/дыму/темноте; 1/Раунд св. действ. скрыться (Незримое)."),
      dcTrait("Nimble (10) / Проворный (10)", "Атакующим по нему −10 к попаданию.", {}, 10, true),
      dcTrait("Unnatural Agility (+2) / Сверхъест. Ловкость (+2)", "+2 к Бонусу Ловкости (A.b 7).", { charBonusStat: "ag", charBonusValue: 2 }, 2, true),
      dcTrait("Unnatural WS (+2) / Сверхъест. WS (+2)", "+2 к Бонусу WS (WS.b 7).", { charBonusStat: "ws", charBonusValue: 2 }, 2, true),
      dcTal(["Ambidextrous", "Амбидекстр"]),
      dcTal(["Assassin Strike", "Удар Ассасина"]),
      dcTal(["Blind Fighting", "Слепой Бой"]),
      dcTal(["Blood Momentum", "Инерция Казни"]),
      dcTal(["Flip", "Кувырок"]),
      dcTal(["Hard Target", "Трудная Цель"]),
      dcTal(["Jaded", "Закалённый"]),
      dcTal(["Quick Draw", "Быстрое Извлечение"]),
      dcTal(["Split Focus", "Разделённый Взор"]),
      dcTal(["Step Aside", "Шаг в Сторону"]),
      dcTal(["Sure Strike", "Верный Удар"]),
      dcTal(["Two Weapon Wielder", "Бой с Двумя Оружиями"])
    ]
  },
  {
    name: "Выводок Послушников / Орда Культа Смерти",
    type: "horde",
    folderParent: "Культы Смерти",
    folder: "Адепты Культа",
    img: IMG_ACTOR,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      speciesName: "Послушники Культа Смерти",
      faction: "Культы Смерти",
      descriptor: "Засадная орда послушников Культа Смерти со стилетами и ножами",
      characteristics: makeHordeChars({ ws: 38, bs: 32, s: 32, t: 34, ag: 44, int: 30, per: 38, wp: 36, fel: 22 }),
      magnitude: { value: 20, start: 20 },
      psychDamage: 0,
      absorption: 5,
      sizeMod: 0,
      movement: { halfMove: 4, move: 8, charge: 12, run: 24 },
      enemiesInMelee: 0,
      immuneFear: false,
      traits: "Правила Орд (не может Избегать, атакует до Магнитуда/5 целей в базовом контакте, минимум 1). Засада во мраке: в темноте или дыму Орда получает +20 на Stealth, а пока её Магнитуда 15+, добавляет +1d5 Dmg рукопашным атакам. Навыки Послушника: Acrobatics +10 (54), Awareness +0 (38), Dodge +10 (54), Stealth +10 (54).",
      notes: "Использует характеристики и навыки Послушника Культа Смерти по правилам Орд (Магнитуда 20 | Размер 2 | Погл. 5 | SPD 4/8/12/24). Вооружена стилетами и ножами (1d5+4 R, Pen 3, Precise). Засада во мраке: в темноте или дыму Орда получает +20 на Stealth, а пока её Магнитуда 15+, добавляет +1d5 Dmg рукопашным атакам."
    },
    kit: [
      dcWep("Стилеты и ножи Послушников", { cls: "melee", wtype: "lowtech", range: 1, balance: 0, grips: "1р (Об)", profileLabel: "Нож", dmg: "1d5+1", dtype: "rending", pen: 3, props: ["precise"], weight: 0.3, special: "С S.b 3 даёт 1d5+4 R, Pen 3, Precise. При Магнитуде 15+ добавляет +1d5 Dmg рукопашным атакам (Засада во мраке)." })
    ]
  },
  {
    name: "Тихий Клинок Упокоителей / Silent Blade",
    folderParent: "Культы Смерти",
    folder: "Мастера и Ассасины",
    img: IMG_ACTOR,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      race: "human",
      alignment: "loyalist",
      size: 0,
      characteristics: makeChars({ ws: 46, bs: 52, s: 34, t: 38, ag: 58, int: 36, per: 48, wp: 44, fel: 28, inf: 30 }),
      wounds: { value: 15, max: 15, critical: 0, firstAidUsed: false },
      corruption: { value: 0, threshold: 0 },
      fate: { value: 0, max: 0 },
      skills: makeSkills({ acrobatics: "veteran", awareness: "veteran", dodge: "veteran", medicae: "trained", security: "trained", stealth: "expert" }),
      notes: "<p>Диверсант из Ордена Упокоённой Плоти, обученный бесшумным убийствам. Не засекается обычными ауспексами и сонарными датчиками; предпочитает снимать командиров и псайкеров отравленными иглами из дымовой завесы.</p>"
        + "<p><b>Броня:</b> Syntskin + Shroud 2/2/2/2 (T.b 3 · Погл. 5/5/5/5) · <b>SPD:</b> 7/14/21/42 · <b>Init:</b> 7 · <b>Реакции:</b> 3.</p>"
        + "<p><b>Снаряжение:</b> Death Cult Shroud, 2×дымовые гранаты, Photo-Visor (Best.Q). *При Ударе с Хода; †Pen 6 на 3+ Успеха.</p>"
        + "<p><b>Поведение:</b> Занимает верхние балки через Gotta Stay Fast, сбрасывает дым и делает бесшумный Избирательный выстрел в голову или сочленение (Оглушение, немота и увечье Severing Strike). В ближнем бою ловит удар на Phantom Step и перерезает горло стилетом с Mute-Venom.</p>"
    },
    kit: [
      dcArmor("Syntskin Bodyglove / Комбинезон из Синтекожи", 2, "common", "Мягкая броня 2/2/2/2 (Лёгкий Покров)."),
      dcWep("Needler Pistol / Иглострел (Good.Q, бесшумный)", { cls: "pistol", wtype: "needler", range: 45, grips: "1р", profileLabel: "Пист.", rof: [1, 3, 5], dmg: "1d10+1", dtype: "rending", pen: 2, clip: 10, reload: "1", quality: "good", props: ["accurate", "precise", { key: "toxic", rating: 1 }], weight: 1.5, special: "Good.Q, бесшумный, +Scope. При Ударе с Хода (A.b 7): +4 Dmg и +4 Pen." }),
      dcWep("Misericorde / Мизерикорд (с Mute-Venom)", { cls: "melee", wtype: "lowtech", range: 1, balance: 0, grips: "1р (Об)", profileLabel: "Нож", dmg: "1d5+1", dtype: "rending", pen: 3, props: ["precise", "razorSharp"], weight: 0.2, special: "Покрыт Mute-Venom. С Dance of Death (A.b 7): 1d5+8 R, Pen 3 (6 на 3+ Успеха, +4 Pen при Ударе с Хода)." }),
      { pack: "gear", q: ["Death Cult Shroud", "Ритуальный Покров"] },
      { pack: "gear", q: ["Photo-Visor", "Фотовизор"] },
      { pack: "chemistry", q: ["Mute-Venom", "Некротик Тишины"] },
      dcTrait("Creed of the Cult (Упокоители) / Кредо Культа", "(Лёгкий Покров) Невидим для режимов Звук/Жизнь Ауспексов и Sonar Sense; атаки с Ударом с Хода/Незримое бесшумны (жертва не может кричать до след. Хода) и 1/Раунд при Пробитии Брони тест T+0 (T−10 Незримое) или Оглушение на 1 Раунд (Machine теряет 1 Полудействие)."),
      dcTrait("Dance of Death / Танец Смерти", "(Лёгкий Покров) Dmg рукопашного/метат. от A.b (7); Удар с Хода +4 Pen (+4 Dmg стрельбе вблизи) и −15 Избег.; +1 Реакция на Избегание и Скользящий Шаг 3 м."),
      dcTrait("Darkness — My Old Friend / Тень — Мой Давний Друг", "Переброс Stealth и Sleight of Hand; +20 Stealth в сумерках/дыму/темноте; 1/Раунд св. действ. скрыться (Незримое)."),
      dcTrait("Nimble (10) / Проворный (10)", "Атакующим по нему −10 к попаданию.", {}, 10, true),
      dcTrait("Unnatural Agility (+2) / Сверхъест. Ловкость (+2)", "+2 к Бонусу Ловкости (A.b 7).", { charBonusStat: "ag", charBonusValue: 2 }, 2, true),
      dcTrait("Unnatural BS (+2) / Сверхъест. BS (+2)", "+2 к Бонусу BS (BS.b 7).", { charBonusStat: "bs", charBonusValue: 2 }, 2, true),
      dcTal(["Ambidextrous", "Амбидекстр"]),
      dcTal(["Assassin Strike", "Удар Ассасина"]),
      dcTal(["Blind Fighting", "Слепой Бой"]),
      dcTal(["Deadeye Shot", "Снайперский Выстрел"]),
      dcTal(["Flip", "Кувырок"]),
      dcTal(["Gotta Stay Fast", "Нельзя Останавливаться"]),
      dcTal(["Hard Target", "Трудная Цель"]),
      dcTal(["Jaded", "Закалённый"]),
      dcTal(["Phantom Step", "Шаг за Гранью"]),
      dcTal(["Severing Strike", "Рассекающий Удар"]),
      dcTal(["Sharpshooter", "Меткий Стрелок"]),
      dcTal(["Step Aside", "Шаг в Сторону"])
    ]
  },
  {
    name: "Мастер-Палач Культа / Executioner Master",
    folderParent: "Культы Смерти",
    folder: "Мастера и Ассасины",
    img: IMG_ACTOR,
    system: {
      book: DEATH_CULT_BOOK_KEY,
      source: DEATH_CULT_SOURCE,
      race: "human",
      alignment: "renegade",
      size: 0,
      characteristics: makeChars({ ws: 64, bs: 48, s: 42, t: 44, ag: 65, int: 38, per: 50, wp: 48, fel: 34, inf: 45 }),
      wounds: { value: 22, max: 22, critical: 0, firstAidUsed: false },
      corruption: { value: 30, threshold: 0 },
      fate: { value: 2, max: 2 },
      skills: makeSkills({ acrobatics: "expert", awareness: "veteran", dodge: "expert", medicae: "trained", parry: "veteran", stealth: "veteran" }),
      notes: "<p>Старший наставник ячейки, прошедший десятки ритуальных дуэлей и заказных казней. В бою полагается на длинный силовой клинок палача или пару культовых сабель, вскрывая силовые доспехи и обходя защитные поля Избирательными ударами.</p>"
        + "<p><b>Броня:</b> Mesh Armour (Good.Q) 4/4/4/4 + Subdermal Armour (T.b 4 · Погл. 8/10/10/10) · <b>SPD:</b> 8/16/24/48 · <b>Init:</b> 8 · <b>Реакции:</b> 3.</p>"
        + "<p><b>Снаряжение:</b> Exsanguinator Vial, 2×дымовые гранаты. *Суммарный Pen с Ударом с Хода.</p>"
        + "<p><b>Поведение:</b> Открывает бой The Reaping сквозь строй партии (до 4 целей с Pen 13), против сильнейшего врага наносит One Strike, One Death (Proven 7, обход щита) + Death Dealer; держит 2 Реакции под Master of Evasion, если на нём фокусируют огонь.</p>"
    },
    kit: [
      dcArmor("Mesh Armour / Сетчатая Броня (Good.Q)", 4, "good", "Мягкая броня Good.Q 4/4/4/4 (Лёгкий Покров). В паре с Subdermal Armour даёт Поглощение 8/10/10/10."),
      { pack: "implants", q: ["Subdermal Armour", "Подкожная Броня"] },
      dcWep("Power Executioner's Greatblade / Силовой Клинок Палача", { cls: "melee", wtype: "power", range: 5, balance: 0, grips: "2р (Бл)", profileLabel: "Меч", dmg: "2d10+5", dtype: "energy", pen: 7, props: [{ key: "extreme", rating: 9 }, { key: "felling", rating: 2 }, "powerField"], weight: 3.2, special: "2р [Бл] · Меч · Rng 3–5 · Баланс 0 (Кредо Палачей). С Dance of Death (A.b 8): 2d10+13 E, Pen 7 (13 с Ударом с Хода + Палачи)." }),
      dcWep("Death Cult Power Blade / Силовой Клинок Культа (×2, альт.)", { cls: "melee", wtype: "power", range: 3, balance: 2, grips: "1р (Об)", profileLabel: "Сабля", dmg: "1d10+4", dtype: "rending", pen: 6, props: ["powerField", "precise"], weight: 1.6, equipped: false, special: "1р [Об] · Сабля · Rng 2–3 · тихий. С Dance of Death (A.b 8): 1d10+12 R, Pen 6 (10 с Ударом с Хода)." }),
      { pack: "gear", q: ["Exsanguinator Vial", "Фляга Эксангвинатора"] },
      dcTrait("Creed of the Cult (Палачи) / Кредо Культа", "Двуручные клинки, косы и секиры имеют Баланс ≥ 0 (для Парир., Приёмов и Талантов) и +2 Pen при Ударе с Хода; пистолеты получают Precise; одиночный прицельный выстрел в упор/Короткой на 3+ Успеха → +1d10 Dmg."),
      dcTrait("Dance of Death / Танец Смерти", "(Лёгкий Покров) Dmg рукопашного/метат. от A.b (8); Удар с Хода +4 Pen и −15 Избег.; +1 Реакция на Избегание и Скользящий Шаг 3 м."),
      dcTrait("Darkness — My Old Friend / Тень — Мой Давний Друг", "Переброс Stealth и Sleight of Hand; +20 Stealth в сумерках/дыму/темноте; 1/Раунд св. действ. скрыться (Незримое)."),
      dcTrait("Nimble (10) / Проворный (10)", "Атакующим по нему −10 к попаданию.", {}, 10, true),
      dcTrait("Unnatural Agility (+2) / Сверхъест. Ловкость (+2)", "+2 к Бонусу Ловкости (A.b 8).", { charBonusStat: "ag", charBonusValue: 2 }, 2, true),
      dcTrait("Unnatural WS (+2) / Сверхъест. WS (+2)", "+2 к Бонусу WS (WS.b 8).", { charBonusStat: "ws", charBonusValue: 2 }, 2, true),
      dcTal(["Ambidextrous", "Амбидекстр"]),
      dcTal(["Assassin Strike", "Удар Ассасина"]),
      dcTal(["Blind Fighting", "Слепой Бой"]),
      dcTal(["Death Dealer", "Торговец Смертью"]),
      dcTal(["Flip", "Кувырок"]),
      dcTal(["Hard Target", "Трудная Цель"]),
      dcTal(["Gotta Stay Fast", "Нельзя Останавливаться"]),
      dcTal(["Jaded", "Закалённый"]),
      dcTal(["Step Aside", "Шаг в Сторону"]),
      dcTal(["Master of Evasion", "Мастер Уклонения"]),
      dcTal(["One Strike, One Death", "Один Удар — Одна Смерть"]),
      dcTal(["Severing Strike", "Рассекающий Удар"]),
      dcTal(["Sure Strike", "Верный Удар"]),
      dcTal(["Precise Blow", "Точный Удар"]),
      dcTal(["Swift Attack", "Быстрая Атака"]),
      dcTal(["The Reaping", "Жатва"])
    ]
  }
];

// ── Культы Смерти в кампании: таблицы 4×1d10, зацепки и тактика ГМа (стр. 5, 7) ─
export const DEATH_CULT_CAMPAIGN_TABLES = Object.freeze({
  hideout: Object.freeze([
    "Нижние трюмы и вентиляция пустотного корабля",
    "Склепы и осуарии мира-храма или собора",
    "Подкупольные коллекторы и стоки мира-улья",
    "Заброшенный мануфакторум и мясные бойни",
    "Костяные катакомбы феодального мира",
    "Дрейфующий сектор Космического Скитальца",
    "Подпольный театр масок и бордель знати",
    "Тайная свита аристократического шпиля",
    "Гладиаторские ямы под аренами нижнего улья",
    "Кочующий паломнический барк-ковчег"
  ]),
  initiation: Object.freeze([
    "Приём Mortis и сутки в замурованном гробу",
    "Слепая дуэль на ножах в полной темноте",
    "Убийство наставника или прежнего напарника",
    "Казнь жертвы без единой капли крови на полу",
    "Семь дней поста, молчания и кровопускания",
    "Охота на зверя мира смерти с одним стилетом",
    "Выживание в камере с ядовитыми испарениями",
    "Ритуальное клеймение костей и снятие кожи",
    "Убийство цели в толпе, не подняв тревоги",
    "Клятва кровью на древнем клинке-реликвии"
  ]),
  dogma: Object.freeze([
    "Лики мёртвых: скрывают лица под костяными масками",
    "Счёт крови: собирают пробы жертв в хрустальные фиалы",
    "Обет немоты, закреплённый шрамами или швами на губах",
    "Боевой транс под перезвон костяных подвесок и алых лент",
    "Весы Судьбы: выбирают цели гаданием кровью на Таро",
    "Культ Бритвы: требуют чистой казни без лишних ран",
    "Снимают с убитых врагов посмертные маски и хранят в склепе",
    "Ночные Крылья: выходят на охоту только в полной темноте",
    "Алые Плакальщики, шепчущие литании над телами",
    "Чистая Пряжа: стремятся убивать жертву одним ударом"
  ]),
  patron: Object.freeze([
    "Радикальный Инквизитор держит ячейку на поводке",
    "Вольный Торговец чистит династию и конкурентов",
    "Автономная секта, верная «Голосу Трона»",
    "Знатный дом шпиля для тайных вендетт",
    "Тайно направляется агентами Хаоса (адепты не знают)",
    "Кхорнитские еретики под имперской литургией",
    "Секта Слаанеш, ищущая идеальное убийство",
    "Фанатичные охотники на псайкеров и мутантов",
    "Мстители, вырезающие виновников гибели их мира",
    "Аскеты-наёмники, берущие плату «долгом крови»"
  ]),
  hooks: Object.freeze([
    {
      title: "Контракт на голову",
      text: "Один из врагов партии нанял ячейку Культа. Ещё до нападения герои находят знаки: костяную карту Таро в каюте, надрезанный ремень доспеха и следы на верхней вентиляции."
    },
    {
      title: "Кровный долг",
      text: "Персонаж-адепт обязан партии жизнью или прислан ячейкой охранять одного из героев, пока не исполнится пророчество. Никто не знает, в какой момент Культ потребует ответную услугу."
    },
    {
      title: "Раскол в ячейке",
      text: "Старый Мастер хранит ортодоксальный кодекс, а молодые послушники тайно связались с Хаосом или картелем. Игрокам предстоит выбрать сторону до начала резни в убежище."
    },
    {
      title: "Тень на нижней палубе",
      text: "На корабле или базе партии каждую вахту находят обескровленные тела без следов борьбы. Ауспексы ничего не фиксируют: внутри отсеков работает ячейка Упокоителей."
    }
  ]),
  gmTactics: Object.freeze({
    environment: "Убийцы Культа почти никогда не сражаются в чистом поле. Выбитый свет, задымлённый отсек, узкие переборки и потолочные балки раскрывают Darkness — My Old Friend и Gotta Stay Fast в полную силу.",
    weaknesses: "Подавление, сети и захваты (Snare / Борьба) выключают разбег 3 м для Удара с Хода; массовые атаки, огнемёты и сфокусированный огонь быстро сжигают 3 Реакции и пробивают лёгкую броню AP 4."
  })
});

/** Сгенерировать случайную ячейку Культа Смерти по 4 таблицам 1d10 (чистая функция). */
export function rollDeathCultCell(rng = Math.random) {
  const d10 = () => Math.max(0, Math.min(9, Math.floor(rng() * 10)));
  const hIdx = d10(), iIdx = d10(), dIdx = d10(), pIdx = d10();
  const hookIdx = Math.max(0, Math.min(DEATH_CULT_CAMPAIGN_TABLES.hooks.length - 1, Math.floor(rng() * DEATH_CULT_CAMPAIGN_TABLES.hooks.length)));
  return {
    rolls: { hideout: hIdx + 1, initiation: iIdx + 1, dogma: dIdx + 1, patron: pIdx + 1 },
    hideout: DEATH_CULT_CAMPAIGN_TABLES.hideout[hIdx],
    initiation: DEATH_CULT_CAMPAIGN_TABLES.initiation[iIdx],
    dogma: DEATH_CULT_CAMPAIGN_TABLES.dogma[dIdx],
    patron: DEATH_CULT_CAMPAIGN_TABLES.patron[pIdx],
    hook: DEATH_CULT_CAMPAIGN_TABLES.hooks[hookIdx]
  };
}
