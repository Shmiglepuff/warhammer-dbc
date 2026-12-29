// module/seed/libraries/sync-keys.mjs
// Константы ключей синхронизации, таблиц переименований, имен книжных папок и логгер сидеров.

import { seedMode } from "../runner.mjs";
import { BOOKS } from "../organize.mjs";

export const seedLog = (...args) => {
  let dbg = false;
  try { dbg = !!globalThis.game?.settings?.get?.("warhammer-dbc", "debugLogging"); } catch (e) {}
  if (seedMode.sync || dbg) console.log(...args);
};

export const BOOK_FOLDER_NAMES = new Set(Object.values(BOOKS));

export const BOOK_ROOT_STRIP_BY_NAME = new Map([
  [BOOKS.noctis,              /^Повелители Ночи$/i],
  [BOOKS.toad,                /^Жабья Книга/i],
  [BOOKS.throne,              /^Книга Трона$/i],
  [BOOKS.void,                /^Книга Пустоты$/i],
  [BOOKS.aeldari,             /^(?:Книга Аэльдари|АЭЛЬДАРИ)$/i],
  [BOOKS["aeldari-branches"], /^Книга Аэльдари:\s*Ответвления$/i],
  [BOOKS["aeldari-tech"],     /^Книга Аэльдари:\s*Техника$/i],
  [BOOKS.machines,            /^DoomBC Machines$/i],
  [BOOKS.mechanicum,          /^(?:Механикум и Сервиторы|Арсенал Механикум|Механикум)$/i],
  [BOOKS.deathcult,           /^(?:Ассасин и Культ Смерти|Культ[ы]? Смерти)$/i],
  [BOOKS.necrons,             /^(?:Liber Aeternum|Книга Некронтир|Книга Некрон|Некронтир|Некроны)$/i],
  [BOOKS.houserules,          /^Хоумрулы$/i]
]);

export const CATALOG_WATCH_FILES = [];

export const WEAPON_SYNC_KEYS = [
  "weaponClass", "weaponType", "category", "range", "reach", "rof_single", "rof_semi", "rof_full",
  "damage", "damageType", "damageSubtype", "penetration", "magazineMax", "reload",
  "availability", "weight", "attackBonus", "special", "description", "notes", "weaponProps",
  "rangeBands", "balance", "profiles", "profileLabel", "grips",
  "offProfile", "gripProps2h", "corEffects",
  "shieldAP", "shieldZones", "shieldForm", "drukhari", "book", "source", "houserule", "slug"
];

export const AMMO_SYNC_KEYS = [
  "description", "weaponTypes", "ammoCategory", "rarity", "weight",
  "availability", "attackMod", "damageMod", "damageDiceMod",
  "damageTypeOverride", "damageSubtype", "penetrationMod", "rangeMod",
  "rangeMultiplier", "reliabilityMod", "clipMult", "clipMod", "clipSet",
  "rofSemiMod", "rofFullMod", "rofSemiSet", "rofFullSet",
  "semiMod", "fullMod", "aimMod", "critBonus", "targetEvadeMod",
  "shieldRatingPenalty", "noDamage", "dieSizeOverride", "tearingExtra",
  "special", "properties", "removeProps", "propDeltas", "condMods",
  "drukhari", "book", "source"
];

export const GEAR_SYNC_KEYS = [
  "linkedWeapon", "effect", "reminder", "availability", "weight", "worn",
  "description", "gearCategory", "toolCategory", "qualityEffects",
  "isRig", "rig", "itemSize", "bonuses", "effects", "drukhari", "eldar", "book", "source", "slug"
];

export const ARMOR_SYNC_KEYS = [
  "armorType", "head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg",
  "maxAgility", "strengthBonus", "woundsBonus", "woundsFormula", "wpBonus", "availability", "weight",
  "properties", "propRatings", "apSecond", "agPenalty", "unS", "sizeMin",
  "special", "description", "drukhari", "auramite", "book", "source", "slug"
];

export const MOD_SYNC_KEYS = [
  "availability", "weight", "modGroup", "category", "special", "drukhari",
  "activatable", "book", "weaponProps", "body", "head", "leftArm", "leftLeg",
  "rightArm", "rightLeg", "maxAgility", "strengthBonus", "wpBonus", "stacks",
  "attackBonus", "damage", "damageType", "damageSubtype", "grips", "magazineMax",
  "penetration", "profileLabel", "range", "reload", "rof_full", "rof_semi",
  "rof_single", "sacred", "daemonWeapon", "legacyWeapon", "weaponClass", "weaponType"
];

export const TALENT_SYNC_KEYS = [
  "tier", "aptitudes", "specialization", "book", "weaponProps", "testChar", "testMod", "cost"
];

export const TRAIT_SYNC_KEYS = [
  "hasRating", "rating", "hasRating2", "rating2", "weaponProps", "book", "requirement"
];

export const MUTATION_SYNC_KEYS = [
  "roll", "god", "source", "book", "tier", "specialization", "testChar", "testMod"
];

export const IMPLANT_SYNC_KEYS = [
  "effect", "description", "availability", "weight", "category",
  "linkedWeapon", "bonuses", "book", "source", "slug"
];

export const SHIP_COMPONENT_SYNC_KEYS = [
  "kind", "power", "space", "sp", "rarity", "hulls", "aspects",
  "description", "notes", "essential", "external", "lcBonus", "pcBonus",
  "modChar", "modValue", "shipProps", "hull", "chars", "voidId", "voidName", "voidPage", "voidSection", "augurRange", "maxPower", "weapon", "book", "source"
];

export const TECH_POWER_SYNC_KEYS = [
  "cryptekCR", "cryptekTag", "process", "test", "xp", "prereq", "branch",
  "miracleType", "rating", "cost", "requirement", "iron", "ironOptional", "extraTypes",
  "variableX", "xLabel", "xMin", "xMax",
  "cognitionCost", "cognitionCostFormula", "energyCost", "energyCostFormula",
  "sustainable", "sustainCost", "sustainHalf", "sustainEnergyCost", "sustainFormula", "sustainConditional", "sustainAction",
  "requiresTest", "testSkill", "testMod", "action", "range", "duration",
  "targetMode", "maxTargets", "shootSubtype",
  "damage", "damageType", "damageSubtype", "penetration", "penFormula",
  "opposed", "weaponProps", "charDamageStat", "charDamageFormula",
  "profiles", "variants",
  "effect", "description", "notes", "discipline", "subtype", "book", "source"
];

export const SHIELD_SYNC_KEYS = [
  "description", "shieldNature", "shieldType", "ratingMin", "ratingMax",
  "overloadThreshold", "isSpecialRating", "availability", "weight",
  "drukhari", "book", "source", "slug"
];

export const CARGO_SYNC_KEYS = [
  "cargoType", "lc", "voidId", "rarity", "rarityManual", "baseRarity", "shipSupply",
  "xenos", "astartes", "archeotech", "contraband", "heretical", "perishable", "volatile",
  "price", "origin", "consignee", "buyers",
  "description", "notes", "book", "source"
];

export const VE_SYNC_KEYS = [
  "availability", "description", "notes", "book", "source", "slug",
  "houserule", "category", "compatible", "effects"
];

export const VT_SYNC_KEYS = [
  "description", "notes", "benefit", "availability",
  "hasRating", "rating", "ratingLabel", "hasRating2", "rating2", "hasRating3", "rating3",
  "book", "source", "effects"
];

export const SC_SYNC_KEYS = [
  "cr", "crAlt", "spd", "squadronSize", "craftKind", "props",
  "description", "notes", "faction", "rarity", "role", "book", "source"
];

export const RENAMES = {
  "warhammer-dbc.weapons": {
    "Лонгглаз": "Лонглаз",
    "Плазменный Калибер": "Плазменный Каливер",
    "Плазменный Калибер (Астартес)": "Плазменный Каливер (Астартес)",
    "Волькитовый Калибер": "Волькитовый Каливер",
    "Стаб Карабин [Скитарии]": "Стаб Карабин",
    "Дробовик Отбивная [Альт]": "Дробовик Отбивная",
    "Дробовик Вокс-Леги [Альт]": "Дробовик Вокс-Леги"
  },
  "warhammer-dbc.vehicle-weapons": {
    "Wraithlord Hand / Рука Призрачного Рыцаря": "Wraithknight Hand / Рука Призрачного Рыцаря",
    "Deathshroud Cannon / Пушка Покрова Смерти": "Deathshroud Cannon / Пушка Саван Смерти",
    "Twin Pulse Laser / Сдвоенный Импульсный Лазер": "Twin Phoenix Pulse Laser / Сдвоенный Импульсный Лазер Феникса",
    "Twin Doomweaver / Сдвоенный Ткач Рока": "Twin Doomweaver / Сдвоенный Прядильщик Рока",
    "Voidspinner Array / Матрица Пустоткача": "Voidspinner Array / Матрица Пустотного Прядильщика",
    "\"Firestorm\" Scatter Laser / Рассеивающий Лазер \"Огнешторм\"": "\"Firestorm\" Scatter Laser / Рассеивающий Лазер \"Огненный Шторм\""
  },
  "warhammer-dbc.chemistry": {
    "Wyerder / Вирдитель": "Wyrder / Виридитель",
    "Slaught / Тиск (Slaught)": "Slaught / Тиск",
    "Barkweed Juice / Корольсовый Сок": "Barkweed Juice / Сок Коровника"
  },
  "warhammer-dbc.armor-mods": {
    "Ообтековые Ячейки": "Ублек-Ячейки"
  },
  "warhammer-dbc.weapon-mods": {
    "Mono": "Mono / Монозаточка",
    "Монозаточка / Mono": "Mono / Монозаточка"
  },
  "warhammer-dbc.vehicle-traits": {
    "Атоматические Щиты / Atomantic Shielding": "Атомантические Щиты / Atomantic Shielding"
  },
  "warhammer-dbc.gear": {
    "Медкит Эльдар / Eldar Medkit": "Eldar Medkit / Медкит Эльдар",
    "Водоросли (Корм Экзодитов) / Exodite Algae Feed": "Exodite Algae Feed / Водоросли (Корм Экзодитов)",
    "Вокс-Бусина Друкхари / Drukhari Vox-Bead": "Drukhari Vox-Bead / Вокс-Бусина Друкхари",
    "Вокс-Бусина Эльдар / Eldar Vox-Bead": "Eldar Vox-Bead / Вокс-Бусина Эльдар",
    "Медкит Друкхари / Drukhari Medkit": "Drukhari Medkit / Медкит Друкхари"
  }
};

/**
 * Условные переименования: старое имя продолжает существовать как отдельный каноничный предмет
 * (например, имперский «Бласт Пистолет» из корбука и друкхарский «Бласт Пистолет (Друкхари)»),
 * поэтому переименовываем только записи, прошедшие предикат `when(doc)`.
 */
export const CONDITIONAL_RENAMES = {
  "warhammer-dbc.weapons": {
    "Бласт Пистолет": { to: "Бласт Пистолет (Друкхари)", when: (d) => d?.system?.drukhari === true },
    "Гекатрийский Клинок": { to: "Гекатрийский Клинок (Друкхари)", when: (d) => d?.system?.drukhari === true }
  }
};
