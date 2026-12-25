// module/helpers/hud-icons/registries.mjs
// Реестры слотов, скинов и базовые классификаторы системных путей 40k-иконок.

export const HUD_ICON_DIR = "systems/warhammer-dbc/assets/rogue-trader/hud-icons";

export const WEAPON_ICON_SLOTS = Object.freeze([
  "pistol", "rifle", "heavy", "chainsword", "axe", "knife", "staff", "gauntlet"
]);

export const NATURAL_WEAPON_ICON_SLOTS = Object.freeze([
  "bite", "claw", "tentacle", "horn", "spit", "whip", "grenade", "bow"
]);

export const NATURAL_WEAPON_SLOT_SET = new Set(NATURAL_WEAPON_ICON_SLOTS);

export const ARMOR_ICON_SLOTS = Object.freeze([
  "simple", "flak", "mesh", "carapace", "power", "terminator", "aspect", "shield"
]);

/** Все 71 уникальная живописная 40k-модель оружия (реликвии, экзотика, ксено, Механикум, Хаос, Демон-оружие). */
export const UNIQUE_WEAPON_SLOTS = Object.freeze([
  // 1. Кустодес, Сёстры Безмолвия, Чёрные Храмовники, Экклезиархия
  "unq-guardian-spear", "unq-sentinel-blade", "unq-castellan-axe", "unq-praesidium-shield",
  "unq-misericordia", "unq-executioner-greatblade", "unq-black-sword", "unq-simulacrum",
  // 2. Серые Рыцари (Немезис и анти-варп)
  "unq-nemesis-sword", "unq-nemesis-halberd", "unq-nemesis-hammer", "unq-nemesis-flail",
  "unq-nemesis-dreadfist", "unq-psycannon", "unq-psylencer", "unq-incinerator",
  // 3. Официо Ассасинорум и имперская экзотика
  "unq-exitus-rifle", "unq-exitus-pistol", "unq-ctan-phase-blade", "unq-neural-shredder",
  "unq-animus-speculum", "unq-digital-ring", "unq-webber", "unq-needler",
  // 4. Реликвии Повелителей Ночи и Хаоса
  "unq-chainglaive", "unq-nl-relic-claw", "unq-flayer-cleaver", "unq-sonic-blaster",
  "unq-manreaper", "unq-hellblade", "unq-black-mace", "unq-athame",
  // 5. Адептус Механикус и Тёмная Эра Технологий
  "unq-volkite", "unq-grav-weapon", "unq-arquebus", "unq-arc-weapon",
  "unq-phosphor", "unq-conversion-beamer", "unq-transonic", "unq-men-of-iron",
  // 6. Аэльдари и Экзодиты
  "unq-singing-spear", "unq-diresword", "unq-aeldari-executioner", "unq-firepike",
  "unq-deathspinner", "unq-prism-rifle", "unq-reaper-launcher", "unq-kurnous-bow",
  // 7. Арлекины и Друкхари
  "unq-harlequin-kiss", "unq-harlequin-embrace", "unq-cegorach-rose", "unq-shrieker-cannon",
  "unq-huskblade", "unq-haemonculus-scissor", "unq-ossefactor", "unq-obsidian-orb",
  // 8. Тау, Караул Смерти, Грав-молот, Серво-рука, Хельмороз, Вихревая и Демон-оружие
  "unq-tau-pulse", "unq-deathwatch-shotgun", "unq-grav-hammer", "unq-servo-arm",
  "unq-frost-weapon", "unq-vortex-grenade", "unq-demon-sword", "unq-demon-gun",
  // 9. Дополнительные культовые реликвии (Крозиус, Баллистус, Вратинский Болтер, Щит Громилы, Чумной Клинок, Посох Перемен, Тёмное Копьё)
  "unq-crozius", "unq-balistus", "unq-vratine-bolter", "unq-brute-shield",
  "unq-plague-blade", "unq-staff-of-change", "unq-dark-lance"
]);

export const UNIQUE_WEAPON_SLOT_SET = new Set(UNIQUE_WEAPON_SLOTS);

export const UNIQUE_ARMOR_SLOTS = Object.freeze([
  "unq-auramite-armor"
]);

export const PSY_ICON_SLOTS = Object.freeze([
  "psy-telepathy", "psy-pyromancy", "psy-biomancy", "psy-telekinesis",
  "psy-divination", "psy-daemonology", "psy-chaos", "psy-aeldari",
  "psy-navigator", "psy-tzeentch", "psy-nurgle", "psy-slaanesh",
  "psy-blood", "psy-umbra", "psy-storm", "psy-technomancy"
]);

export const TECH_ICON_SLOTS = Object.freeze([
  "tech-motivotheurgy", "tech-cybertheurgy", "tech-nootheurgy", "tech-animatheurgy",
  "tech-doctrine", "tech-scrapcode", "tech-techsorcism", "tech-cryptek"
]);

export const GEAR_ICON_SLOTS = Object.freeze([
  "gear-vox-bead", "gear-auspex", "gear-rosette", "gear-servoskull",
  "gear-jumppack", "gear-medicae", "gear-relic", "gear-visor",
  "gear-bionic", "gear-cloak", "gear-spirit-stone", "gear-drug",
  "gear-nl-trophy", "gear-ammo", "gear-tool", "gear-dataslate"
]);

export const SHIP_ICON_SLOTS = Object.freeze([
  "ship-macrobattery", "ship-lance", "ship-nova", "ship-torpedo",
  "ship-hangar", "craft-fighter", "craft-bomber", "craft-assault",
  "ship-plasma-drive", "ship-warp-drive", "ship-geller", "ship-void-shield",
  "ship-bridge", "ship-augur", "ship-lifesupport", "ship-aux"
]);

export const TALENT_ICON_SLOTS = Object.freeze([
  "tal-melee", "tal-ranged", "tal-defense", "tal-agility",
  "tal-psy", "tal-tech", "tal-command", "tal-lore"
]);

export const TRAIT_ICON_SLOTS = Object.freeze([
  "trt-armor", "trt-beast", "trt-fly", "trt-machine",
  "trt-daemon", "trt-fear", "trt-psyker", "trt-regen"
]);

export const MUTATION_ICON_SLOTS = Object.freeze([
  "mut-body", "mut-khorne", "mut-nurgle", "mut-tzeentch",
  "mut-slaanesh", "mut-undivided", "mut-warp", "mut-madness"
]);

export const WEAPON_MOD_ICON_SLOTS = Object.freeze([
  "mod-wpn-scope", "mod-wpn-sight", "mod-wpn-silencer", "mod-wpn-mag",
  "mod-wpn-bayonet", "mod-wpn-grip", "mod-wpn-overcharge", "mod-wpn-sacred"
]);

export const ARMOR_MOD_ICON_SLOTS = Object.freeze([
  "mod-arm-autosenses", "mod-arm-servo", "mod-arm-plating", "mod-arm-stealth",
  "mod-arm-medicae", "mod-arm-hexagram", "mod-arm-powerpack", "mod-arm-xenotech"
]);

export const AMMO_ICON_SLOTS = Object.freeze([
  "ammo-bolt", "ammo-las", "ammo-plasma", "ammo-fuel",
  "ammo-shell", "ammo-missile", "ammo-needle", "ammo-psy"
]);

export const DRUG_ICON_SLOTS = Object.freeze([
  "drug-stimm", "drug-medicae", "drug-poison", "drug-narcotic"
]);

export const DISEASE_ICON_SLOTS = Object.freeze([
  "dis-plague", "dis-blood", "dis-scrap", "dis-warp"
]);

export const IMPLANT_ICON_SLOTS = Object.freeze([
  "imp-limb", "imp-eye", "imp-cortex", "imp-organ",
  "imp-mechadendrite", "imp-geneseed", "imp-psyber", "imp-necro"
]);

export const VEHICLE_WEAPON_ICON_SLOTS = Object.freeze([
  "veh-wpn-battlecannon", "veh-wpn-autocannon", "veh-wpn-lascannon", "veh-wpn-missile",
  "veh-wpn-flamer", "veh-wpn-plasma", "veh-wpn-xenos", "veh-wpn-daemon"
]);

export const VEHICLE_GEAR_ICON_SLOTS = Object.freeze([
  "veh-gear-dozer", "veh-gear-armor", "veh-gear-smoke", "veh-gear-sensor", "veh-gear-engine"
]);

export const VEHICLE_TRAIT_ICON_SLOTS = Object.freeze([
  "veh-trt-tracks", "veh-trt-skimmer", "veh-trt-daemon"
]);

export const STAR_ICON_SLOTS = Object.freeze([
  "star-sun", "star-orange", "star-red", "star-blue", "star-white",
  "star-pulsar", "star-protostar", "star-blackhole",
  "star-hive", "star-forge", "star-ice",
  "star-death", "star-gas", "star-station", "star-warp",
  "star-terra", "star-ocean", "star-desert", "star-jungle",
  "star-toxic", "star-barren", "star-gas-cold", "star-asteroid"
]);

/** 10 базовых фракционных/божественных скинов, имеющих полный набор (wpn-* + nat-* + arm-*). */
export const SKINNED_CORE_SKINS = Object.freeze([
  "renegade", "nightlords", "undivided", "khorne", "nurgle",
  "tzeentch", "slaanesh", "aeldari", "drukhari", "mechanicus"
]);

/** 12 дополнительных скинов Легионов Астартес с собственными моделями оружия (wpn-*) и брони (arm-*). */
export const LEGION_WEAPON_SKINS = Object.freeze([
  "darkangels", "ironwarriors", "whitescars", "spacewolves",
  "imperialfists", "bloodangels", "ironhands", "ultramarines",
  "wordbearers", "salamanders", "ravenguard", "alphalegion"
]);

/** 3 дополнительных фракционных скина (Гемункулы, Арлекины, Некронтир) с собственными моделями оружия (wpn-*) и брони (arm-*). */
export const EXTRA_FACTION_WEAPON_SKINS = Object.freeze([
  "haemonculi", "harlequin", "necron"
]);

/** Все 24 не-лоялистских скина, имеющих индивидуальные модели оружия (wpn-*) и брони (arm-*). */
export const SKINNED_WEAPON_SKINS = Object.freeze([
  ...SKINNED_CORE_SKINS,
  ...LEGION_WEAPON_SKINS,
  ...EXTRA_FACTION_WEAPON_SKINS
]);

export const SKINNED_CORE_SET = new Set(SKINNED_CORE_SKINS);
export const SKINNED_WEAPON_SET = new Set(SKINNED_WEAPON_SKINS);

/** Родительский скин для естественного оружия (nat-*) 12 легионных и доп. фракционных скинов. */
export const LEGION_CORE_ASSET_FALLBACK = Object.freeze({
  darkangels:    "",
  ironwarriors:  "renegade",
  whitescars:    "",
  spacewolves:   "",
  imperialfists: "",
  bloodangels:   "",
  ironhands:     "mechanicus",
  ultramarines:  "",
  wordbearers:   "undivided",
  salamanders:   "",
  ravenguard:    "",
  alphalegion:   "renegade",
  haemonculi:    "drukhari",
  harlequin:     "aeldari",
  necron:        "mechanicus"
});

export function resolveCoreAssetSkin(skin) {
  if (!skin) return "";
  if (SKINNED_CORE_SET.has(skin)) return skin;
  return LEGION_CORE_ASSET_FALLBACK[skin] || "";
}

export const STOCK_WEAPON_ICON_RE = /(?:^|\/)(?:assets\/(?:item-icons|actor-icons)\/[^/]+\.svg|icons\/svg\/[^/]+\.svg|mystery-man\.svg)(?:\?.*)?$/i;
export const SYSTEM_WEAPON_MODEL_RE = /(?:^|\/)assets\/rogue-trader\/hud-icons\/(?:(?:skins\/[a-z0-9_-]+\/)?(?:wpn-(pistol|rifle|heavy|chainsword|axe|knife|staff|gauntlet)|nat-(bite|claw|tentacle|horn|spit|whip|grenade|bow))|unique\/unq-[a-z0-9_-]+|vehicle\/veh-wpn-[a-z0-9_-]+)\.webp(?:\?.*)?$/i;
export const SYSTEM_ARMOR_MODEL_RE  = /(?:^|\/)assets\/rogue-trader\/hud-icons\/(?:(?:skins\/[a-z0-9_-]+\/)?(?:arm-(simple|flak|mesh|carapace|power|terminator|aspect|shield)|mod-armor)|unique\/unq-[a-z0-9_-]+)\.webp(?:\?.*)?$/i;

/** Проверяет, является ли путь стоковой SVG-заглушкой системы или Foundry (можно безопасно заменить на 40k-арт). */
export function isStockSystemIcon(src) {
  const s = String(src || "").trim();
  return !s || STOCK_WEAPON_ICON_RE.test(s);
}

/** Проверяет, является ли путь системной иконкой/моделью оружия (которую можно перекрашивать скином). */
export function isSystemWeaponIcon(src) {
  const s = String(src || "").trim();
  return !s || STOCK_WEAPON_ICON_RE.test(s) || SYSTEM_WEAPON_MODEL_RE.test(s);
}

/** Проверяет, является ли путь системной иконкой/моделью брони или щита (которую можно перекрашивать скином). */
export function isSystemArmorIcon(src) {
  const s = String(src || "").trim();
  return !s || STOCK_WEAPON_ICON_RE.test(s) || SYSTEM_ARMOR_MODEL_RE.test(s);
}
