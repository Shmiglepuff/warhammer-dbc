// module/seed/world-sync/config.mjs
// Константы, таблицы переименований и списки синхронизируемых полей для world-sync.

export const NS = "warhammer-dbc";

// Обозначения характеристик из строк charBonus / freeTraits книг.
export const CHAR_MAP = Object.freeze({
  WS: "ws", BS: "bs", S: "s", T: "t", A: "ag", "А": "ag",
  I: "int", "І": "int", P: "per", "Р": "per", W: "wp", F: "fel", Inf: "inf"
});

/** Переименования элитных архетипов между редакциями книг (старое → новое). */
export const ELITE_RENAMES = Object.freeze({
  "караул смерти": "Ветеран Караула Смерти",
  "сигиллит": "Последователь Ордена Сигиллитов",
  "орден сигиллитов": "Последователь Ордена Сигиллитов",
  "агент сигиллитов": "Последователь Ордена Сигиллитов"
});

/** Переименования предметов между редакциями книг (type → { normOldName → canonicalName }). */
export const ITEM_RENAMES = Object.freeze({
  weapon: Object.freeze({
    "лонгглаз": "Лонглаз",
    "плазменный калибер": "Плазменный Каливер",
    "плазменный калибер (астартес)": "Плазменный Каливер (Астартес)",
    "волькитовый калибер": "Волькитовый Каливер",
    "стаб карабин [скитарии]": "Стаб Карабин",
    "дробовик отбивная [альт]": "Дробовик Отбивная",
    "дробовик вокс-леги [альт]": "Дробовик Вокс-Леги",
    "дротикомёт": "Дротикомёт Вененум / Venenum Dartcaster",
    "дротикомет": "Дротикомёт Вененум / Venenum Dartcaster",
    "psychotroke / психотронная": "Psychotroke / Психотронная граната",
    "heavy psycannon / тяжёлая психопушка": "Heavy Psycannon / Тяжёлая Псипушка",
    "heavy psycannon / тяжелая психопушка": "Heavy Psycannon / Тяжёлая Псипушка",
    "gatling psilencer / гатлинг-псиглушитель": "Gatling Psylencer / Псиглушитель Гатлинга",
    "heavy incinerator / тяжёлый испепелитель": "Heavy Incinerator / Тяжёлый Сжигатель",
    "heavy incinerator / тяжелый испепелитель": "Heavy Incinerator / Тяжёлый Сжигатель",
    "wraithlord hand / рука призрачного рыцаря": "Wraithknight Hand / Рука Призрачного Рыцаря",
    "deathshroud cannon / пушка покрова смерти": "Deathshroud Cannon / Пушка Саван Смерти",
    "twin pulse laser / сдвоенный импульсный лазер": "Twin Phoenix Pulse Laser / Сдвоенный Импульсный Лазер Феникса",
    "twin doomweaver / сдвоенный ткач рока": "Twin Doomweaver / Сдвоенный Прядильщик Рока",
    "voidspinner array / матрица пустоткача": "Voidspinner Array / Матрица Пустотного Прядильщика",
    "\"firestorm\" scatter laser / рассеивающий лазер \"огнешторм\"": "\"Firestorm\" Scatter Laser / Рассеивающий Лазер \"Огненный Шторм\""
  }),
  armor: Object.freeze({
    "nemesis dreadknight / немезис дредноут рыцарь": "Nemesis Dreadknight / Немезис Дреднайт"
  }),
  gear: Object.freeze({
    "simulacrum nullifcatus / симулякрум нуллифкатус": "Simulacrum Nullificatus / Симулякрум Нуллификатус",
    "phase-steel / фазовое железо": "Phase-Steel Restraints / Оковы из Фазового Железа",
    "медкит эльдар / eldar medkit": "Eldar Medkit / Медкит Эльдар",
    "водоросли (корм экзодитов) / exodite algae feed": "Exodite Algae Feed / Водоросли (Корм Экзодитов)",
    "вокс-бусина друкхари / drukhari vox-bead": "Drukhari Vox-Bead / Вокс-Бусина Друкхари",
    "вокс-бусина эльдар / eldar vox-bead": "Eldar Vox-Bead / Вокс-Бусина Эльдар",
    "медкит друкхари / drukhari medkit": "Drukhari Medkit / Медкит Друкхари"
  }),
  drug: Object.freeze({
    "wyerder / вирдитель": "Wyrder / Виридитель",
    "slaught / тиск (slaught)": "Slaught / Тиск",
    "barkweed juice / корольсовый сок": "Barkweed Juice / Сок Коровника"
  }),
  armorMod: Object.freeze({
    "ообтековые ячейки": "Ублек-Ячейки"
  }),
  weaponMod: Object.freeze({
    "mono": "Mono / Монозаточка",
    "монозаточка / mono": "Mono / Монозаточка"
  }),
  vehicleTrait: Object.freeze({
    "атоматические щиты / atomantic shielding": "Атомантические Щиты / Atomantic Shielding"
  }),
  ammo: Object.freeze({
    "nullbot / нульболт": "Nullbolt / Нульболт"
  }),
  forcefield: Object.freeze({
    "icon of just / икона правосудия": "Icon of the Just / Икона Правосудия"
  }),
  talent: Object.freeze({
    "by the captain's will / по воле капитана": "By the Captain’s Will / По воле капитана",
    "toy of the gods' chosen / игрушка избранника богов": "Toy of the Gods’ Chosen / Игрушка избранника богов",
    "jaw of the claw / хватка когтя": "Pincer / Клещи",
    "jaw of the claw": "Pincer / Клещи",
    "хватка когтя": "Pincer / Клещи"
  })
});

/**
 * Поля system.<key>, синхронизируемые на предметах ГОТОВЫХ АКТЁРОВ.
 * Намеренно исключены все поля состояния экземпляра и потраченного опыта:
 * equipped, installed, magazineCur, ablative.value, quantity, quality,
 * loadedAmmoId, installedOn, granted, cost, xpCost, rating/rating2, specialization (особая логика),
 * sustained, active, status, currentRating, stage, damaged, notes пользователя.
 */
export const ACTOR_SYNC_KEYS = Object.freeze({
  weapon: Object.freeze([
    "weaponClass", "weaponType", "category", "range", "reach", "rof_single", "rof_semi", "rof_full",
    "damage", "damageType", "damageSubtype", "penetration", "magazineMax", "reload",
    "availability", "weight", "attackBonus", "special", "description", "weaponProps",
    "rangeBands", "balance", "profiles", "profileLabel", "grips",
    "offProfile", "gripProps2h", "corEffects",
    "shieldAP", "shieldZones", "shieldForm", "drukhari", "houserule", "book", "source", "slug"
  ]),
  armor: Object.freeze([
    "armorType", "head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg",
    "maxAgility", "strengthBonus", "woundsBonus", "woundsFormula", "wpBonus", "availability", "weight",
    "properties", "propRatings", "apSecond", "agPenalty", "unS", "sizeMin",
    "special", "description", "drukhari", "auramite", "book", "source", "slug"
  ]),
  forcefield: Object.freeze([
    "description", "shieldNature", "shieldType", "ratingMin", "ratingMax",
    "overloadThreshold", "isSpecialRating", "availability", "weight",
    "drukhari", "book", "source", "slug"
  ]),
  ammo: Object.freeze([
    "description", "weaponTypes", "ammoCategory", "rarity", "weight",
    "availability", "attackMod", "damageMod", "damageDiceMod",
    "damageTypeOverride", "damageSubtype", "penetrationMod", "rangeMod",
    "rangeMultiplier", "reliabilityMod", "clipMult", "clipMod", "clipSet",
    "rofSemiMod", "rofFullMod", "rofSemiSet", "rofFullSet",
    "semiMod", "fullMod", "aimMod", "critBonus", "targetEvadeMod",
    "shieldRatingPenalty", "noDamage", "dieSizeOverride", "tearingExtra",
    "special", "properties", "removeProps", "propDeltas", "condMods",
    "drukhari", "book", "source"
  ]),
  gear: Object.freeze([
    "linkedWeapon", "effect", "reminder", "availability", "weight", "worn",
    "description", "gearCategory", "qualityEffects",
    "isRig", "rig", "itemSize", "bonuses", "effects", "drukhari", "eldar", "book", "source", "slug"
  ]),
  tool: Object.freeze([
    "linkedWeapon", "effect", "reminder", "availability", "weight", "worn",
    "description", "toolCategory", "qualityEffects",
    "isRig", "rig", "itemSize", "bonuses", "effects", "drukhari", "book", "source", "slug"
  ]),
  drug: Object.freeze([
    "description", "effect", "afterEffect", "drugCategory", "deliveryMethod",
    "statMods", "afterEffectStatMods", "specialEffects", "afterEffectSpecial",
    "duration", "availability", "weight", "hasAfterEffect",
    "afterEffectDice", "afterEffectCharDamage", "poisonVector",
    "poisonTestChar", "poisonTestMod", "poisonEffect", "drukhari", "book", "source"
  ]),
  implant: Object.freeze([
    "effect", "description", "availability", "weight", "category",
    "linkedWeapon", "effects", "bonuses", "eldar", "book", "source", "slug"
  ]),
  armorMod: Object.freeze([
    "description", "benefit", "requirement", "availability", "weight",
    "modGroup", "category", "special", "drukhari", "activatable",
    "book", "source", "slug", "weaponProps", "effects",
    "body", "head", "leftArm", "leftLeg", "rightArm", "rightLeg",
    "maxAgility", "strengthBonus", "wpBonus", "stacks"
  ]),
  weaponMod: Object.freeze([
    "description", "benefit", "requirement", "availability", "weight",
    "modGroup", "category", "special", "drukhari", "activatable",
    "book", "source", "slug", "weaponProps", "effects",
    "attackBonus", "damage", "damageType", "damageSubtype", "grips",
    "magazineMax", "penetration", "profileLabel", "range", "reload",
    "rof_full", "rof_semi", "rof_single", "sacred", "daemonWeapon",
    "legacyWeapon", "weaponClass", "weaponType", "stacks"
  ]),
  talent: Object.freeze([
    "tier", "aptitudes", "requirement", "benefit", "description", "god",
    "book", "source", "slug", "weaponProps", "testChar", "testMod"
  ]),
  trait: Object.freeze([
    "description", "benefit", "requirement", "source", "book", "slug",
    "hasRating", "hasRating2", "weaponProps"
  ]),
  mutation: Object.freeze([
    "description", "benefit", "roll", "god", "source", "book", "slug",
    "tier", "testChar", "testMod"
  ]),
  disease: Object.freeze([
    "diseaseType", "severity", "god", "contagion", "incubation",
    "symptoms", "vectors", "cure", "description",
    "houserule", "fanmade", "poxFamily", "book", "source"
  ]),
  psychicPower: Object.freeze([
    "prRequired", "testMod", "testChar", "action", "range", "powerType",
    "extraTypes", "requirement", "duration", "targetMode", "maxTargets",
    "sustainable", "sustainCost", "sustainAction", "damage", "damageType",
    "penetration", "effect", "description", "discipline", "subtype",
    "penFormula", "opposed", "weaponProps", "damageSubtype", "shootSubtype",
    "cycle", "charDamageStat", "charDamageFormula",
    "profiles", "variants", "book", "source"
  ]),
  techPower: Object.freeze([
    "cryptekCR", "cryptekTag", "process", "branch", "test", "prereq",
    "miracleType", "rating", "requirement", "iron", "ironOptional", "extraTypes",
    "variableX", "xLabel", "xMin", "xMax",
    "cognitionCost", "cognitionCostFormula", "energyCost", "energyCostFormula",
    "sustainable", "sustainCost", "sustainHalf", "sustainEnergyCost", "sustainFormula", "sustainConditional", "sustainAction",
    "requiresTest", "testSkill", "testMod", "action", "range", "duration",
    "targetMode", "maxTargets", "shootSubtype",
    "damage", "damageType", "damageSubtype", "penetration", "penFormula",
    "opposed", "weaponProps", "charDamageStat", "charDamageFormula",
    "profiles", "variants",
    "effect", "description", "discipline", "subtype", "book", "source"
  ]),
  navigatorPower: Object.freeze([
    "description", "requirement", "action", "sustainable", "freeSustain",
    "testChar", "testMod", "opposed", "range", "powerKind",
    "damage", "damageType", "penetration", "effect", "book", "source"
  ]),
  component: Object.freeze([
    "kind", "power", "space", "sp", "rarity", "hulls", "aspects",
    "description", "essential", "external", "lcBonus", "pcBonus",
    "modChar", "modValue", "shipProps", "hull", "chars", "voidId", "voidName", "voidPage", "voidSection", "augurRange", "maxPower", "book", "source"
  ]),
  cargo: Object.freeze([
    "description", "cargoType", "lc", "voidId", "rarity", "rarityManual", "baseRarity",
    "shipSupply", "xenos", "astartes", "archeotech", "contraband", "heretical", "perishable", "volatile",
    "book", "source"
  ]),
  vehicleGear: Object.freeze([
    "description", "availability", "category", "compatible",
    "houserule", "book", "source", "slug", "effects"
  ]),
  vehicleTrait: Object.freeze([
    "description", "benefit", "ratingLabel", "book", "source", "effects"
  ])
});

// Поля определения встроенного щита импланта (runtime-поля status, currentRating, equipped сохраняются).
export const IMPLANT_SHIELD_DEF_KEYS = Object.freeze([
  "enabled", "shieldNature", "shieldType", "ratingMin",
  "ratingMax", "overloadThreshold", "isSpecialRating"
]);

// Статические поля орудия корабельного компонента (сектор обстрела weapon.arc — состояние установки на корабле).
export const COMPONENT_WEAPON_DEF_KEYS = Object.freeze([
  "wType", "strength", "damage", "crit", "range", "minRange", "magazine"
]);

// Статические поля зависимости препарата (runtime-флаг addiction.isAddicted сохраняется).
export const DRUG_ADDICTION_DEF_KEYS = Object.freeze([
  "hasAddiction", "minDose", "testChar", "testMod", "frequency", "penalty"
]);

export const TRAIT_FX0 = Object.freeze({
  charBonusStat: "",
  charBonusValue: 0,
  charBonuses: [],
  charValueBonuses: [],
  armourAll: 0,
  naturalArmour: 0,
  apAll: 0,
  apHead: 0,
  apBody: 0,
  apArms: 0,
  apLegs: 0,
  fearRating: 0,
  sizeMod: 0,
  initMod: 0,
  speedMod: 0,
  woundsBonus: 0,
  machine: 0,
  flyer: 0,
  reactionsMod: 0,
  stacksNaturalArmourWithMachine: false
});

export const TRAIT_SYSTEM_RESET = Object.freeze({
  slug: "",
  description: "",
  benefit: "",
  book: "",
  source: "",
  requirement: "",
  hasRating: false,
  rating: 0,
  hasRating2: false,
  rating2: 0,
  stacksNaturalArmourWithMachine: false,
  weaponProps: []
});

export const PARAMETRIC_TRAIT_RE = /^(?:Unnatural\s+|Сверхъест|Fear\b|Страх(?=$|[^а-яё])|Daemonic\b|Демонич|Natural\s+Armou?r\b|Естеств\.\s*Брон|Size\b|Размер(?=$|[^а-яё])|Regeneration\b|Регенерац|Brutal\s+Charge\b|Жестокий\s+Натиск|Flyer\b|Пол[её]т(?=$|[^а-яё])|Hoverer\b|Парение(?=$|[^а-яё])|Auto-?Stabilised|Machine\b|Машина(?=$|[^а-яё])|Psyker\b|Псайкер(?=$|[^а-яё])|Touched\s+by\s+the\s+Fates?)/i;

export const EFFECTS_OWNER_TYPES = Object.freeze(new Set([
  "weaponMod", "armorMod", "implant", "gear", "tool",
  "vehicleGear", "vehicleTrait", "trait", "talent", "mutation",
  "psychicPower", "techPower"
]));

export const VEHICLE_ACTOR_META_KEYS = Object.freeze([
  "book", "source", "houserule", "faction", "subfaction", "dimensions",
  "lore", "factionRules", "specialRules", "availableEquipment"
]);

export const VEHICLE_DAEMON_SHELL_STATIC_KEYS = Object.freeze([
  "enabled", "god", "allowedDaemons", "modifiers", "resourceLabel", "resourceMax"
]);
