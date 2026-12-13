// module/helpers/hud-icons.mjs
// Чистый L1-резолвер живописных 40k-иконок для боевого HUD, листов и карточек чата.
// Поддерживает 23 скина (11 базовых фракций/Богов + 12 Легионов Астартес = все 18 Легионов).
// Пользовательский арт (.webp/.png/.jpg вне стоковых SVG и системных моделек) сохраняется без изменений.

import { resolveItemSkin, resolveFolderHintSkin } from "../constants/item-skins.mjs";

export const HUD_ICON_DIR = "systems/warhammer-dbc/assets/rogue-trader/hud-icons";

export const WEAPON_ICON_SLOTS = Object.freeze([
  "pistol", "rifle", "heavy", "chainsword", "axe", "knife", "staff", "gauntlet"
]);

export const NATURAL_WEAPON_ICON_SLOTS = Object.freeze([
  "bite", "claw", "tentacle", "horn", "spit", "whip", "grenade", "bow"
]);

const NATURAL_WEAPON_SLOT_SET = new Set(NATURAL_WEAPON_ICON_SLOTS);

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

const UNIQUE_WEAPON_SLOT_SET = new Set(UNIQUE_WEAPON_SLOTS);

const UNIQUE_WEAPON_RULES = [
  // 1. Имперские реликвии
  ["unq-guardian-spear",       /копь[её]\s+стража|guardian\s+spear/i],
  ["unq-sentinel-blade",       /клинок\s+часового|sentinel\s+blade/i],
  ["unq-castellan-axe",        /топор\s+кастеляна|castellan\s+axe/i],
  ["unq-praesidium-shield",    /щит\s+претория|президиум\s+протектива|praesidium\s+shield/i],
  ["unq-misericordia",         /мизерикорди|misericordia/i],
  ["unq-executioner-greatblade", /клинок\s+палача|executioner\s+greatblade/i],
  ["unq-black-sword",          /ч[её]рн[а-яё]*\s+меч|black\s+sword/i],
  ["unq-simulacrum",           /симулякрум|simulacrum/i],
  // 2. Серые Рыцари
  ["unq-nemesis-dreadfist",    /(?:роков[а-яё]*\s+)?кулак\s+немезис|немезис.*кулак|nemesis\s+dreadfist/i],
  ["unq-nemesis-flail",        /немезис.*кистен|кистен.*немезис|nemesis\s+flail/i],
  ["unq-nemesis-hammer",       /немезис.*(?:молот|булав)|(?:молот|булав).*немезис|nemesis\s+(?:daemon\s+)?(?:great)?hammer|nemesis\s+mace/i],
  ["unq-nemesis-halberd",      /немезис.*(?:алебард|глеф|копь)|(?:алебард|глеф).*немезис|эмпирийн[а-яё]*\s+копь|nemesis\s+(?:halberd|doomglaive)|empyreal\s+lance/i],
  ["unq-nemesis-sword",        /немезис.*(?:меч|фальшион|клинок)|(?:меч|фальшион).*немезис|nemesis\s+(?:force\s+)?(?:great)?sword|nemesis\s+falchion/i],
  ["unq-psycannon",            /псипушк|psycannon/i],
  ["unq-psylencer",            /псиглуш|psylencer/i],
  ["unq-incinerator",          /^(?!.*плазменн).*(?:тяж[её]л[а-яё]*\s+сжигатель|(?:^|[\s(«"'-])сжигатель(?=$|[\s),»"'.:-])|incinerator)/i],
  // 3. Официо Ассасинорум и экзотика
  ["unq-exitus-pistol",        /пистолет\s+экзитус|экзитус.*пистолет|exitus\s+pistol/i],
  ["unq-exitus-rifle",         /винтовк[аи]\s+экзитус|экзитус|exitus\s+rifle/i],
  ["unq-ctan-phase-blade",     /фазов[а-яё]*\s+(?:нож|клинок|меч)\s+к['’`]?тан|c['’`]?tan\s+phase/i],
  ["unq-neural-shredder",      /нейральн[а-яё]*\s+шредд?ер|нерво-?индукционн[а-яё]*\s+шредд?ер|нейро-?срывател|neural\s+shredder|nerve-?induction/i],
  ["unq-animus-speculum",      /анимус\s+спекулюм|арканн[а-яё]*\s+глаз|animus\s+speculum/i],
  ["unq-digital-ring",         /пальцев[а-яё]*\s+(?:лазер|огнем[её]т|мельт|плазм|игольник)|перстень|digital\s+(?:weapon|laser|ring)/i],
  ["unq-webber",               /паутинн[а-яё]*\s+пистолет|паутинник|webber|web\s+pistol/i],
  ["unq-needler",              /игловинтовк|иглопистолет|комби-?игловик|дротиком[её]т|дарткастер|пистолет\s+палача.*игл|needle\s+(?:rifle|pistol)|needler|dartcaster/i],
  // 4. Повелители Ночи и Хаос
  ["unq-chainglaive",          /нострамск[а-яё]*\s+пилоглеф|nostraman\s+chainglaive/i],
  ["unq-nl-relic-claw",        /милосерди[ея].{0,10}прощени[ея]|mercy\s*(?:&|and)\s*forgiveness|когот[ья]\s+последней\s+ночи|когт[а-яё]*\s+ночи|эхо\s+[«"]?ш[её]пота\s+ночи/i],
  ["unq-flayer-cleaver",       /тесак\s+мясника|flayer\s+cleaver/i],
  ["unq-sonic-blaster",        /звуков[а-яё]*\s+(?:пистолет|бластер)|бластмастер|сирена\s+рока|какофони|sonic\s+blaster|blastmaster|doom\s+siren/i],
  ["unq-manreaper",            /жнец\s+людей|manreaper/i],
  ["unq-hellblade",            /адск[а-яё]*\s+клинок|hellblade/i],
  ["unq-black-mace",           /ч[её]рн[а-яё]*\s+булав|black\s+mace/i],
  ["unq-athame",               /жертвенн[а-яё]*\s+атам|(?:^|[\s(«"'-])атам(?=$|[\s),»"'.:-])|\bathame\b/i],
  // 5. Механикум и Тёмная Эра
  ["unq-volkite",              /волькит|нео-?волькит|volkite/i],
  ["unq-grav-hammer",          /гравитонн[а-яё]*\s+(?:молот|таран)|grav(?:iton)?\s*(?:hammer|ram)/i],
  ["unq-grav-weapon",          /гравган|комби-?грав|грав[-\s]*(?:пистолет|пушк|усилитель)|гравитонн|grav-?(?:gun|pistol|cannon|amp)/i],
  ["unq-arquebus",             /трансуранов|гальваническ[а-яё]*\s+винтовк|радиев[а-яё]*\s+джезайл|arquebus/i],
  ["unq-arc-weapon",           /дугов[а-яё]*\s+(?:пистолет|винтовк|пик)|комби-?дуговик|молниев[а-яё]*\s+ружь|arc\s+(?:rifle|pistol|maul|lance)/i],
  ["unq-phosphor",             /фосфорн[а-яё]*\s+(?:пистолет|бласт|серпента)|облучающ[а-яё]*\s+оруди|phosphor/i],
  ["unq-conversion-beamer",    /конверсионн[а-яё]*\s+излучател|искореняющ[а-яё]*\s+излучател|торсионн[а-яё]*\s+пушк|ионофорн|conversion\s+beamer|eradication\s+beamer/i],
  ["unq-transonic",            /трансзвуков|аккордкогот|transonic/i],
  ["unq-men-of-iron",          /болтер\s+железных\s+людей|men\s+of\s+iron/i],
  // 6. Аэльдари и Экзодиты
  ["unq-singing-spear",        /поющ[а-яё]*\s+(?:копь|меч|двуручн)|копь[её]\s+(?:рыцаря\s+экзодита|малан)|singing\s+spear/i],
  ["unq-diresword",            /зловещ[а-яё]*\s+меч|звездн[а-яё]*\s+меч|скользящ[а-яё]*\s+меч|зеркальн[а-яё]*\s+меч|мстящ[а-яё]*\s+меч|меч\s+гнева|осколок\s+анарис|сияющ[а-яё]*\s+клинок|diresword/i],
  ["unq-aeldari-executioner",  /^(?:палач|aeldari\s+executioner)(?:$|[\s(])|зв[её]здн[а-яё]*\s+глеф|ветрян[а-яё]*\s+глеф|трискелион|executioner\s+glaive/i],
  ["unq-firepike",             /огненн[а-яё]*\s+пик|гнев\s+(?:дракон|кхейн)|око\s+ак-?аэлрон|кузниц[аы]\s+ваул|firepike/i],
  ["unq-deathspinner",         /смертопряд|смертоткач|монопряд|тенепряд|душесет|моносетев[а-яё]*\s+(?:винтовк|пистолет)|мононитев|прядильщик|death\s*spinner/i],
  ["unq-prism-rifle",          /призменн[а-яё]*\s+(?:бластер|винтовк|пистолет)|винтовк[аи]\s+теневого\s+фантома|солнечн[а-яё]*\s+(?:пистолет|винтовк)|prism\s+(?:rifle|blaster|cannon)/i],
  ["unq-reaper-launcher",      /ракетниц[аы]\s+бури|череп\s+храма|эми\s+ракетниц|reaper\s+launcher/i],
  ["unq-kurnous-bow",          /лук\s+курноуса|рука\s+курноуса|психокостян[а-яё]*\s+(?:длинн[а-яё]*\s+)?лук|kurnous\s+bow/i],
  // 7. Арлекины и Друкхари
  ["unq-harlequin-kiss",       /поцелуй\s+арлекин|harlequin'?s?\s+kiss/i],
  ["unq-harlequin-embrace",    /объяти[ея]\s+арлекин|harlequin'?s?\s+embrace/i],
  ["unq-cegorach-rose",        /роза\s+цегораха|cegorach'?s?\s+rose/i],
  ["unq-shrieker-cannon",      /крикун|сюрикенн[а-яё]*\s+пушк[аи]\s+(?:шута\s+смерти|арлекинов)|shrieker\s+cannon/i],
  ["unq-huskblade",            /клинок\s+(?:обдиратель|джинна|шаимеш)|бертен-?жар|тело\s+смерти|huskblade|djinn\s+blade/i],
  ["unq-haemonculus-scissor",  /рука-?ножниц|перчатк[аи]\s+плоти|мыслефазов[а-яё]*\s+перчатк|ампутатор|scissorhand/i],
  ["unq-ossefactor",           /оссефактор|разжижител|деструктор|сглаз-?винтовк|ossefactor|liquifier/i],
  ["unq-obsidian-orb",         /обсидианов[а-яё]*\s+сфер|кровав[а-яё]*\s+камен|obsidian\s+orb/i],
  // 8. Тау, Караул Смерти, Серво-рука, Хельмороз, Вихревая и Демон-пушки
  ["unq-tau-pulse",            /импульсн[а-яё]*\s+(?:винтовк[аи]?|карабин|бластер|пистолет)\s*\(тау\)|(?:^|[\s(«"'-])тау(?=$|[\s),»"'.:-]).*импульс|tau\s+pulse/i],
  ["unq-deathwatch-shotgun",   /дробовик\s+караула\s+смерти|deathwatch\s+shotgun/i],
  ["unq-servo-arm",            /серво[-\s]*(?:рук|когот|клешн)|харонитов[а-яё]*\s+клешн|servo[-\s]*arm/i],
  ["unq-frost-weapon",         /морозн[а-яё]*\s+осколок|хельморозн|морозн[а-яё]*\s+(?:топор|клинок|меч)|helfrost|frost\s+(?:blade|axe|sword)/i],
  ["unq-vortex-grenade",       /вихрев[а-яё]*\s*(?:гранат|$)|гранат[аы]?:\s*вихрев|vortex\s+grenade/i],
  ["unq-demon-gun",            /пушк[аи]\s+душ|эктоплазменн|каи-?пушк|адск[а-яё]*\s+копь[её]\s+каи/i],
  // 9. Дополнительные культовые реликвии
  ["unq-crozius",              /крозиус|crozius/i],
  ["unq-balistus",             /баллистус|balistus/i],
  ["unq-vratine-bolter",       /вратинск[а-яё]*\s+болтер|болтер\s+[«"]?полночь|vratine\s+bolter/i],
  ["unq-brute-shield",         /щит\s+громилы|brute\s+shield/i],
  ["unq-plague-blade",         /чумн[а-яё]*\s+(?:нож|меч|клинок)|plague\s+(?:knife|sword|blade)/i],
  ["unq-staff-of-change",      /посох\s+(?:перемен|бедлама|хека)|staff\s+of\s+change/i],
  ["unq-dark-lance",           /т[её]мн[а-яё]*\s+копь[её]|теплов[а-яё]*\s+копь[её]|dark\s+lance|heat\s+lance/i]
];

/** Определяет индивидуальную модель `unq-*` для уникального, реликтового, экзотического или демонического оружия. */
export function resolveUniqueWeaponSlot(weapon) {
  if (!weapon) return "";
  const sys = weapon.system || {};
  const name = String(weapon.name || "").trim();
  if (name) {
    for (const [slot, re] of UNIQUE_WEAPON_RULES) {
      if (re.test(name)) return slot;
    }
  }
  if (sys.demonWeapon?.enabled) {
    const cls = String(sys.weaponClass || "").toLowerCase();
    if (cls === "pistol" || cls === "basic" || cls === "heavy" || cls === "launcher" || cls === "stationary") {
      return "unq-demon-gun";
    }
    return "unq-demon-sword";
  }
  const raw = String(weapon.img || "").trim();
  const m = raw.match(/\/unique\/(unq-[a-z0-9_-]+)\.webp(?:\?.*)?$/i);
  if (m?.[1] && UNIQUE_WEAPON_SLOT_SET.has(m[1].toLowerCase())) {
    return m[1].toLowerCase();
  }
  return "";
}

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

/** Все 22 не-лоялистских скина, имеющих индивидуальные модели оружия (wpn-*) и брони (arm-*). */
export const SKINNED_WEAPON_SKINS = Object.freeze([
  ...SKINNED_CORE_SKINS,
  ...LEGION_WEAPON_SKINS
]);

const SKINNED_CORE_SET   = new Set(SKINNED_CORE_SKINS);
const SKINNED_WEAPON_SET = new Set(SKINNED_WEAPON_SKINS);

/** Родительский скин для естественного оружия (nat-*) 12 легионных скинов. */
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
  alphalegion:   "renegade"
});

function resolveCoreAssetSkin(skin) {
  if (!skin) return "";
  if (SKINNED_CORE_SET.has(skin)) return skin;
  return LEGION_CORE_ASSET_FALLBACK[skin] || "";
}

const STOCK_WEAPON_ICON_RE = /(?:^|\/)(?:assets\/(?:item-icons|actor-icons)\/[^/]+\.svg|icons\/svg\/[^/]+\.svg|mystery-man\.svg)(?:\?.*)?$/i;
const SYSTEM_WEAPON_MODEL_RE = /(?:^|\/)assets\/rogue-trader\/hud-icons\/(?:(?:skins\/[a-z0-9_-]+\/)?(?:wpn-(pistol|rifle|heavy|chainsword|axe|knife|staff|gauntlet)|nat-(bite|claw|tentacle|horn|spit|whip|grenade|bow))|unique\/unq-[a-z0-9_-]+|vehicle\/veh-wpn-[a-z0-9_-]+)\.webp(?:\?.*)?$/i;
const SYSTEM_ARMOR_MODEL_RE  = /(?:^|\/)assets\/rogue-trader\/hud-icons\/(?:(?:skins\/[a-z0-9_-]+\/)?(?:arm-(simple|flak|mesh|carapace|power|terminator|aspect|shield)|mod-armor)|unique\/unq-[a-z0-9_-]+)\.webp(?:\?.*)?$/i;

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

/** Определяет слот модели оружия (8 базовых wpn-* или 8 естественных/экзотических nat-*). */
export function resolveWeaponIconSlot(weapon) {
  const raw = String(weapon?.img || "").trim();
  const cls = String(weapon?.system?.weaponClass || "").toLowerCase();
  const wType = String(weapon?.system?.weaponType || "").toLowerCase();
  const name = String(weapon?.name || "").toLowerCase();
  const lowRaw = raw.toLowerCase();

  // ── Естественное, звериное, демоническое и особое экзотическое оружие ──
  if (
    /укус|клык|челюст|пасть|мандибул|клюв|bite|fang|jaw|maw|mandible|beak/i.test(name)
    && !/пауч[а-яё]*\s+укус|змеин[а-яё]*\s+клык/i.test(name)
  ) {
    return "bite";
  }
  if (/щупальц|щупал|хвост|хобот|язык|отрост|механодендрит|мехадендрит|мехатендрил|tentacle|tail|tendril|proboscis|tongue|mechadendrite/i.test(name)) {
    return "tentacle";
  }
  if (
    /(?:^|[\s(«"'-])рог(?:а|и|ом|ов)?(?=$|[\s),»"'.:-])|бивн|копыт|(?<!гравитонный\s)таран|костян[а-яё]*\s+шип|(?<!мельта-)шип(?:ы|а|ов)?(?=$|[\s),»"'.:-])|horn|gore|tusk|hoof|\bram\b|quill|spine/i.test(name)
    && !/гравитонн[а-яё]*\s+таран|шип\s+ужаса/i.test(name)
  ) {
    return "horn";
  }
  if (
    (wType === "acid" && !/разжижител|деструктор/i.test(name))
    || (/плев[оа]|кислот|рвот|блевот|дыхан|жал[оа]|струя|acid\s*spit|\bspit\b|vomit|\bbile\b|breath|\bsting\b/i.test(name)
      && !/дыхани[ея]\s+иннеад|жалострел|(?:^|[\s(«"'-])жало(?=$|[\s),»"'.:-])/i.test(name))
  ) {
    return "spit";
  }
  if (
    lowRaw.includes("weapon-whip")
    || /хлыст|плеть|плетк|кнут|бич|агонайзер|бритвоцеп|цепь\s+с\s+крюк|кистен|осколочн[а-яё]*\s+сет|whip|\blash\b|scourge|agoni[sz]er|razorflail|flail/i.test(name)
  ) {
    return "whip";
  }
  if (
    (wType === "grenade"
      || /гранат|бомб|мин[аыу](?=$|[\s),»"'.:-])|(?:^|[\s(«"'-])(?:фраг|крак|вихрев[а-яё]*|псайк-?аут|психо-?аут|психотронн[а-яё]*|персофаг|умофаг|мыслепут)(?=$|[\s),»"'.:-])|зв[её]здн[а-яё]*\s+болас|обсидианов[а-яё]*\s+сфер|плазменн[а-яё]*\s+заряд|моносетев[а-яё]*\s+заряд|grenade|bomb|\bmine\b|\bfrag\b|\bkrak\b/i.test(name))
    && !/гранатом[её]т|launcher/i.test(name)
  ) {
    return "grenade";
  }
  if (
    /(?:^|[\s(«"'-])лук(?=$|[\s),»"'.:-])|рука\s+курноуса|арбалет|пращ|гарпун|дротик|longbow|shortbow|\bbow\b|crossbow|sling|harpoon|javelin/i.test(name)
    && !/дротиком[её]т|dartcaster/i.test(name)
  ) {
    return "bow";
  }

  // Силовые/грозовые кулаки, перчатки, серво-руки и арлекинские наручи vs органические когти
  if (
    /кулак|перчатк|рукавиц|кастет|молниев[а-яё]*\s+когт|грозов[а-яё]*\s+когт|силов[а-яё]*\s+когт|когт[а-яё]*\s+(?:варпа|ночи)|когот[ья]\s+(?:варпа|ночи|последней)|поцелуй\s+арлекин|объяти[ея]\s+арлекин|серво[-\s]*(?:рук|клешн)|харонитов|аккордкогот|power\s*fist|chain\s*fist|dreadfist|gauntlet|knuckle|lightning\s*claw/i.test(name)
  ) {
    return "gauntlet";
  }
  if (/когт|когот|лап[аыу]|клешн|талон|естественн[а-яё]*\s+оруж|рука-?ножниц|\bclaws?\b|\btalons?\b|pincer|\bpaw\b|natural\s+weapon/i.test(name)) {
    return "claw";
  }

  if (lowRaw.includes("weapon-staff") || /посох|жезл|крозиус|скипетр|симулякрум|simulacrum|staff|rod|crozius|sceptre/i.test(name)) {
    return "staff";
  }
  if (cls === "pistol" || lowRaw.includes("weapon-pistol")) {
    return "pistol";
  }
  if (
    cls === "heavy" || cls === "launcher" || cls === "stationary"
    || lowRaw.includes("weapon-heavy") || lowRaw.includes("weapon-launcher") || lowRaw.includes("weapon-stationary")
    || /тяж[её]л|автопушк|лазпушк|пулем[её]т|ракет|гранатом[её]т|мульти-?мельт|плазма-?пушк|мельта-?пушк|огнем[её]т|стаббер|псипушк|псиглуш|сжигатель|сублиматор|огнев[а-яё]*\s+прожектор|бластмастер|какофони|эктоплазм|пушк[аи]\s+душ|волькитов[а-яё]*\s+(?:кулеврин|бластер)|грав[-\s]*(?:пушк|усилитель)|облучающ|молниев[а-яё]*\s+ружь|т[её]мнопламенн|трансуранов|искореняющ|торсионн|трансзвуков[а-яё]*\s+пушк|магнарельсов|конверсионн|оссефактор|дезинтегратор|вибро\s+пушк|монопряд|тенепряд|крикун|новапушк|череп\s+храм|огненн[а-яё]*\s+пик|гнев\s+(?:дракон|кхейн)|кузниц[аы]\s+ваул|тайфун|ионофорн|болтер\s+железных\s+людей|heavy|autocannon|lascannon|flamer|launcher|multimelta|cannon|bright\s*lance|dark\s*lance|starcannon|culverin|blastmaster|psycannon|psylencer|incinerator|firepike/i.test(name)
  ) {
    return "heavy";
  }
  if (/пистолет|револьвер|стаб-?пист|серпента|дротиком[её]т|дарткастер|сирена\s+рока|жалострел|крещендо|пальцев[а-яё]*|pistol|revolver|handcannon|dartcaster/i.test(name)) {
    return "pistol";
  }
  if (
    cls === "thrown"
    || lowRaw.includes("weapon-knife") || lowRaw.includes("weapon-thrown")
    || /нож|кинжал|стилет|кортик|метательн|мизерикорди|бритв|атам|пауч[а-яё]*\s+укус|змеин[а-яё]*\s+клык|шип\s+ужаса|дендрит\s+лезви|ампутатор|misericordia|knife|dagger|stiletto|athame/i.test(name)
  ) {
    return "knife";
  }
  if (
    lowRaw.includes("weapon-axe") || lowRaw.includes("weapon-hammer") || lowRaw.includes("weapon-mace") || lowRaw.includes("weapon-spear")
    || /топор|секир|молот|кувалд|булав|палиц|дубин|копь[её]|пик[аи]|алебард|глеф|кос[аы]|трезуб|жнец\s+людей|гравитонн[а-яё]*\s+таран|громовержец|трискелион|axe|chainaxe|hammer|maul|mace|club|spear|lance|halberd|glaive|scythe|manreaper|eviscerator/i.test(name)
  ) {
    return "axe";
  }
  if (
    cls === "melee" || lowRaw.includes("weapon-melee")
    || /меч|пиломеч|клинок|сабл|шпаг|рапир|катан|лезв|клайв|клэйв|тесак|глади|тальвар|талвар|шамшир|sword|chainsword|greatsword|blade|sabre|saber|rapier|falchion|klaive|khopesh|gladius|talwar|tulwar/i.test(name)
  ) {
    return "chainsword";
  }
  const sysMatch = raw.match(SYSTEM_WEAPON_MODEL_RE);
  if (sysMatch?.[1] || sysMatch?.[2]) return (sysMatch[1] || sysMatch[2]).toLowerCase();
  return "rifle";
}

/**
 * Подбирает живописную модель оружия 40k с учётом уникального облика и скина (владелец / Легион / выбор ГМа).
 * Пользовательский арт сохраняется; название предмета никогда не изменяется.
 * Если ГМ вручную сменил скин (или сбросил в "system") — приоритет у выбора ГМа.
 */
export function resolveHudWeaponIcon(weapon, { skin, folderHint = "" } = {}) {
  const raw = String(weapon?.img || "").trim();
  if (raw && !isSystemWeaponIcon(raw)) return raw;

  const skinInfo = skin !== undefined ? null : resolveItemSkin(weapon);
  const manualOverride = skin !== undefined || Boolean(skinInfo?.isCustom);

  if (!manualOverride) {
    if (isVehicleWeaponItem(weapon, folderHint)) {
      return resolveVehicleWeaponIcon(weapon, { folderHint });
    }
    const uniqueSlot = resolveUniqueWeaponSlot(weapon);
    if (uniqueSlot) {
      return `${HUD_ICON_DIR}/unique/${uniqueSlot}.webp`;
    }
  }

  const slot = resolveWeaponIconSlot(weapon);
  const isNatural = NATURAL_WEAPON_SLOT_SET.has(slot);
  const prefix = isNatural ? "nat" : "wpn";
  const resolvedSkin = skin !== undefined
    ? String(skin || "").trim()
    : (skinInfo.key || (!weapon?.parent && !weapon?.actor && folderHint ? resolveFolderHintSkin(folderHint) : ""));

  const targetSkin = isNatural
    ? resolveCoreAssetSkin(resolvedSkin)
    : (SKINNED_WEAPON_SET.has(resolvedSkin) ? resolvedSkin : "");

  if (targetSkin) {
    return `${HUD_ICON_DIR}/skins/${targetSkin}/${prefix}-${slot}.webp`;
  }
  return `${HUD_ICON_DIR}/${prefix}-${slot}.webp`;
}

/** Определяет базовый слот модели брони/щита (simple / flak / mesh / carapace / power / terminator / aspect / shield). */
export function resolveArmorIconSlot(item) {
  const raw = String(item?.img || "").trim();
  const type = String(item?.type || "").toLowerCase();
  const s = item?.system || {};
  const aType = String(s.armorType || "").trim().toLowerCase();
  const name = String(item?.name || "").toLowerCase();

  if (
    type === "forcefield"
    || (Number(s.shieldAP) || 0) > 0
    || /(?:^|[\s(«"'-])щит(?=$|[\s),»"'.:-])|президиум|рефрактор|розари|нимб|тенев[а-яё]+\s+пол|силов[а-яё]+\s+пол|shield|buckler|praesidium|refractor|rosarius|iron\s*halo|shadow\s*field|force\s*field/i.test(name)
  ) {
    return "shield";
  }
  if (
    aType === "terminator"
    || /терминатор|terminator|тактическ[а-яё]+\s+дредноут|катафракт|тартар|алларус|скарабей|blightlord|deathshroud|indomitus|мирмидон|myrmidon|катафрон|kataphron/i.test(name)
  ) {
    return "terminator";
  }
  if (
    aType === "aspect"
    || /аспект|артифис|церемониал|холо-?костюм|инкуб|архонт|аутарх|экзарх|кустод|аурамит|aspect|artificer|holo-?suit|exarch|archon|autarch|auramite|custod/i.test(name)
  ) {
    return "aspect";
  }
  if (aType === "power" || aType === "exosuit" || /силов[а-яё]+\s+(?:брон|доспех)|power\s*armo|рубрик|rubric|мега-?брон|бронекостюм/i.test(name)) {
    return "power";
  }
  if (aType === "carapace" || /панцир|карапас|carapace|штурм[а-яё]+\s+брон|латы/i.test(name)) {
    return "carapace";
  }
  if (aType === "mesh" || /ячеист|сетчат|кольчуг|чешуй|mesh|synth|кабалит|kabalite|призрачн[а-яё]+\s+кост|wraithbone/i.test(name)) {
    return "mesh";
  }
  if (aType === "flak" || /флак|flak|гвардейск|кадианск|бронежилет/i.test(name)) {
    return "flak";
  }
  if (aType === "simple" || /прост|кож|плащ|одежд|мант|ряса|хитин|шкур|ведьмин|wych|tunic|leather|robe|coat|hide|cloak|bodyglove/i.test(name)) {
    return "simple";
  }
  const sysMatch = raw.match(SYSTEM_ARMOR_MODEL_RE);
  if (sysMatch?.[1]) return sysMatch[1].toLowerCase();

  const bodyAp = Number(s.body) || 0;
  if (bodyAp >= 7) return "power";
  if (bodyAp >= 5) return "carapace";
  if (bodyAp >= 3) return "flak";
  return "simple";
}

/**
 * Подбирает живописную модель брони/щита 40k с учётом скина (владелец / выбор ГМа).
 * Пользовательский арт сохраняется; название предмета никогда не изменяется.
 */
export function resolveHudArmorIcon(item, { skin, folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !isSystemArmorIcon(raw)) return raw;

  const skinInfo = skin !== undefined ? null : resolveItemSkin(item);
  const manualOverride = skin !== undefined || Boolean(skinInfo?.isCustom);
  const name = String(item?.name || "").toLowerCase();

  if (!manualOverride && item?.type !== "forcefield" && /аурамит|доспех\s+аллари|алларус|auramite|allarus/i.test(name)) {
    return `${HUD_ICON_DIR}/unique/unq-auramite-armor.webp`;
  }

  const slot = resolveArmorIconSlot(item);
  const resolvedSkin = skin !== undefined
    ? String(skin || "").trim()
    : (skinInfo.key || (!item?.parent && !item?.actor && folderHint ? resolveFolderHintSkin(folderHint) : ""));

  const targetSkin = SKINNED_WEAPON_SET.has(resolvedSkin) ? resolvedSkin : "";
  if (targetSkin) {
    return `${HUD_ICON_DIR}/skins/${targetSkin}/arm-${slot}.webp`;
  }
  return `${HUD_ICON_DIR}/arm-${slot}.webp`;
}

/** Подбирает живописную 40k-иконку дисциплины Псайканы / Навигатора (работает и по индексу компендиума). */
export function resolvePsyIcon(item, { folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const type = String(item?.type || "").toLowerCase();
  const s = item?.system || {};
  const disc = String(s.discipline || "").toLowerCase();
  const sub = String(s.subtype || "").toLowerCase();
  const lowRaw = raw.toLowerCase();
  const ctx = `${disc} ${sub} ${item?.name || ""} ${folderHint}`.toLowerCase();

  if (type === "navigatorpower" || lowRaw.includes("navigatorpower") || /навигатор|третий\s+глаз|астрономикон|сил[аы]\s+навигатора|navigator/i.test(ctx)) {
    return `${HUD_ICON_DIR}/psy/psy-navigator.webp`;
  }
  if (disc === "tzeentch" || disc === "toadtzeentch" || lowRaw.includes("psy-tzeentch") || /тзинч|tzeentch/i.test(ctx)) {
    return `${HUD_ICON_DIR}/psy/psy-tzeentch.webp`;
  }
  if (disc === "nurgle" || disc === "toadnurgle" || lowRaw.includes("psy-nurgle") || /нургл|nurgle/i.test(ctx)) {
    return `${HUD_ICON_DIR}/psy/psy-nurgle.webp`;
  }
  if (disc === "slaanesh" || disc === "toadslaanesh" || lowRaw.includes("psy-slaanesh") || /слаанеш|slaanesh/i.test(ctx)) {
    return `${HUD_ICON_DIR}/psy/psy-slaanesh.webp`;
  }
  if (disc === "bloodmagic" || lowRaw.includes("psy-bloodmagic") || /маги[яи]\s+крови|гемомант|blood\s*magic/i.test(ctx)) {
    return `${HUD_ICON_DIR}/psy/psy-blood.webp`;
  }
  if (disc === "umbramancy" || lowRaw.includes("psy-umbramancy") || /умбрамант|тенемант|umbramancy/i.test(ctx)) {
    return `${HUD_ICON_DIR}/psy/psy-umbra.webp`;
  }
  if (disc === "fulmination" || disc === "cryomancy" || lowRaw.includes("psy-fulmination") || lowRaw.includes("psy-cryomancy") || /фульминац|криомант|fulmination|cryomancy/i.test(ctx)) {
    return `${HUD_ICON_DIR}/psy/psy-storm.webp`;
  }
  if (disc === "technomancy" || disc === "librarium" || disc === "toadastartes" || lowRaw.includes("psy-technomancy") || lowRaw.includes("psy-librarium") || /техномант|либрариум|библиари|technomancy|librarium/i.test(ctx)) {
    return `${HUD_ICON_DIR}/psy/psy-technomancy.webp`;
  }
  if (disc === "divination" || disc === "chronomancy" || disc === "toadweave" || disc === "toadinquisition" || lowRaw.includes("psy-divination") || lowRaw.includes("psy-chronomancy") || /прорицан|хрономант|divination|chronomancy/i.test(ctx)) {
    return `${HUD_ICON_DIR}/psy/psy-divination.webp`;
  }
  if (disc === "pyromancy" || lowRaw.includes("psy-pyromancy") || /пиромант|пламен|огнен|pyromancy/i.test(ctx)) {
    return `${HUD_ICON_DIR}/psy/psy-pyromancy.webp`;
  }
  if (disc === "biomancy" || disc === "worldsinger" || disc === "toadbeasthead" || disc === "toadbeastmen" || lowRaw.includes("psy-biomancy") || /биомант|миров[а-яё]+\s+пев|biomancy/i.test(ctx)) {
    return `${HUD_ICON_DIR}/psy/psy-biomancy.webp`;
  }
  if (disc === "telekinesis" || disc === "geomancy" || disc === "toadwaaagh" || lowRaw.includes("psy-telekinesis") || lowRaw.includes("psy-geomancy") || /телекинез|геомант|telekinesis|geomancy/i.test(ctx)) {
    return `${HUD_ICON_DIR}/psy/psy-telekinesis.webp`;
  }
  if (disc === "farseer" || disc === "warlock" || disc === "spiritseer" || disc === "voiddreamer" || disc === "runesfatebattle" || disc === "revenant" || disc === "toadfarseer" || disc === "toadvoiddreamer" || disc === "toadrevenant" || /psy-(?:farseer|warlock|spiritseer|voiddreamer|runesfatebattle|revenant)/i.test(lowRaw) || /аэльдар|азуриан|провидец|духовидец|колдун\s+аэльдар|руны\s+(?:судьбы|битвы|войны)|пустотн[а-яё]*\s+сновидец|иннеад|farseer|warlock|spiritseer|aeldari/i.test(ctx)) {
    return `${HUD_ICON_DIR}/psy/psy-aeldari.webp`;
  }
  if (disc === "sorcery" || disc === "highsorcery" || disc === "toadsorcery" || /psy-(?:sorcery|highsorcery)/i.test(lowRaw) || /колдовств|малефик|хаос|sorcery|malefic/i.test(ctx)) {
    return `${HUD_ICON_DIR}/psy/psy-chaos.webp`;
  }
  if (disc === "daemonology" || disc === "thaumaturgy" || /psy-(?:daemonology|thaumaturgy)/i.test(lowRaw) || /демонологи|санкц|экзорциз|тауматург|daemonology|sanctic|thaumaturgy/i.test(ctx)) {
    return `${HUD_ICON_DIR}/psy/psy-daemonology.webp`;
  }
  return `${HUD_ICON_DIR}/psy/psy-telepathy.webp`;
}

/** Подбирает живописную 40k-иконку дисциплины/типа Техночуда (работает и по индексу компендиума). */
export function resolveTechIcon(item, { folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const s = item?.system || {};
  const disc = String(s.discipline || "").toLowerCase();
  const mType = String(s.miracleType || "").toLowerCase();
  const sub = String(s.subtype || "").toLowerCase();
  const ctx = `${disc} ${mType} ${sub} ${item?.name || ""} ${folderHint}`.toLowerCase();

  if (/скрапкод|моравек|т[её]мн[а-яё]*\s+механикум|хаос|scrapcode|moravec/i.test(ctx)) {
    return `${HUD_ICON_DIR}/tech/tech-scrapcode.webp`;
  }
  if (/криптек|некрокузнец|некрон|гробнич|подпространств|обфускатрон|йиннит|зикантус|антиматери|трансбъектор|cryptek|necro/i.test(ctx)) {
    return `${HUD_ICON_DIR}/tech/tech-cryptek.webp`;
  }
  if (/техзорцизм|санктус|очищен|techsorcism|sanctus/i.test(ctx)) {
    return `${HUD_ICON_DIR}/tech/tech-techsorcism.webp`;
  }
  if (mType === "doctrine" || mType === "slavoslovie" || /доктрин|славослови|руническ[а-яё]*\s+код|кантат|литани|doctrine|slavoslovie/i.test(ctx)) {
    return `${HUD_ICON_DIR}/tech/tech-doctrine.webp`;
  }
  if (disc === "animatheurgy" || mType === "anima" || /анима|пневматеург|дух\s+машины|animatheurgy/i.test(ctx)) {
    return `${HUD_ICON_DIR}/tech/tech-animatheurgy.webp`;
  }
  if (disc === "nootheurgy" || /ноосфер|ноотеург|инфостраж|инфограж|воксманипул|логис|нумерик|пастырь|nootheurgy|noosphere/i.test(ctx)) {
    return `${HUD_ICON_DIR}/tech/tech-nootheurgy.webp`;
  }
  if (disc === "motivotheurgy" || mType === "compensator" || /мотивотеург|вольтагейст|люминен|феррик|маглев|голограф|инфрапесн|компенсатор|motivotheurgy|volta|luminen|ferric|maglev/i.test(ctx)) {
    return `${HUD_ICON_DIR}/tech/tech-motivotheurgy.webp`;
  }
  return `${HUD_ICON_DIR}/tech/tech-cybertheurgy.webp`;
}

/** Подбирает 40k-иконку для модификации оружия (`weaponMod`). */
export function resolveWeaponModIcon(item, { folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const s = item?.system || {};
  const grp = String(s.modGroup || "").toLowerCase();
  const ctx = `${item?.name || ""} ${folderHint}`.toLowerCase();

  if (/оптическ|телескоп|термальн|джинн-?прицел|окулюс|снайпер|scope|telescop|thermal|omni-?scope/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mod/mod-wpn-scope.webp`;
  }
  if (grp === "sights" || /прицел|коллиматор|лазерн|целеуказат|предсказател|sight|red-?dot|targeter|motion\s+predict/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mod/mod-wpn-sight.webp`;
  }
  if (/глушител|пламегас|компенсатор|дульн|silenc|suppress|muzzle|flash\s*hider/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mod/mod-wpn-silencer.webp`;
  }
  if (grp === "magazines" || /магазин|барабан|лент|обойм|автоподач|перезаряд|clip|mag|drum|loader|backpack\s+ammo/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mod/mod-wpn-mag.webp`;
  }
  if (grp === "melee" || /штык|лезви|шип|подствольн|цепн|клинк|bayonet|auxiliary|underbarrel|chain|blade|mono/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mod/mod-wpn-bayonet.webp`;
  }
  if (/освящ|священ|реликт|мастер|психосил|рун|аэльдар|благослов|щит|sacred|holy|relic|sanctified|psy|force|shield|runic|master/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mod/mod-wpn-sacred.webp`;
  }
  if (/плазм|мельт|лаз|огнем[её]т|охлад|перегруз|катушк|усилител|конденсат|силов|шок|электр|overcharge|cool|plasma|melta|las|flame|power|shock/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mod/mod-wpn-overcharge.webp`;
  }
  return `${HUD_ICON_DIR}/mod/mod-wpn-grip.webp`;
}

/** Подбирает 40k-иконку для модификации брони или системы силовой брони (`armorMod`). */
export function resolveArmorModIcon(item, { folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const s = item?.system || {};
  const grp = String(s.modGroup || "").toLowerCase();
  const ctx = `${item?.name || ""} ${folderHint}`.toLowerCase();

  if (/гексаграмм|пентаграмм|варп|мистическ|вторая\s+кожа|оберег|освят|свящ|hexagram|pentagram|warp|ward|sanctified|mystic/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mod/mod-arm-hexagram.webp`;
  }
  if (/аэльдар|друкхар|арлекин|психокост|призрачн|голо-?кост|ксено|wraithbone|aeldari|drukhari|xeno|holo/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mod/mod-arm-xenotech.webp`;
  }
  if (grp === "helmet" || /шлем|авточувств|визор|вокс|люмен|забрал|фаэтон|горн|оптик|режим\s+охотник|helmet|auto-?sense|visor|vox/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mod/mod-arm-autosenses.webp`;
  }
  if (/био-?монитор|жизнеобесп|осмотическ|переработч|инжектор|медик|диагностор|герметиз|закрыт|пустотн|пен[аы]|охладител|термальн|medicae|bio-?monitor|life\s*support|sealed|void|injector|cooler/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mod/mod-arm-medicae.webp`;
  }
  if (/хамелеол|стелс|скрыт|отражающ|тенев|рефлекс|камуфляж|гидрофоб|cameleoline|stealth|reflec|shadow|cloak|camo/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mod/mod-arm-stealth.webp`;
  }
  if (grp === "backpack" || /ранец|питани|реактор|кабел|ускорител|двигател|backpack|power\s*pack|reactor|thruster|cable/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mod/mod-arm-powerpack.webp`;
  }
  if (grp === "arms" || grp === "legs" || /экзоскелет|серво|подошв|отдач|перчатк|рук|ног|конечност|гидравл|усилител|servo|exo|limb|recoil|mag-?boot|actuator/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mod/mod-arm-servo.webp`;
  }
  return `${HUD_ICON_DIR}/mod/mod-arm-plating.webp`;
}

/** Подбирает 40k-иконку по типу боеприпасов (`ammo`). */
export function resolveAmmoIcon(item, { folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const s = item?.system || {};
  const cat = String(s.ammoCategory || "").toLowerCase();
  const lowRaw = raw.toLowerCase();
  const ctx = `${item?.name || ""} ${folderHint} ${(s.weaponTypes || []).join(" ")}`.toLowerCase();

  if (/(?:^|[\s(«"'-])пси(?:[-\s]|болт|заряд)|психо(?!кост)|свящ|освящ|серебр|варп|демон|экзорц|благослов|сильвер|\bpsy(?:-?bolt|k|chic)?|sanctified|holy|silver|warp|daemon/i.test(ctx)) {
    return `${HUD_ICON_DIR}/ammo/ammo-psy.webp`;
  }
  if (
    ["shuriken_crystals", "monofilament", "arrows", "splinter", "needles"].includes(cat)
    || lowRaw.includes("ammo-arrow")
    || /игл|осколоч|сюрикен|психокост|мононит|моносет|дротик|стрел|ядовит|токсич|splinter|shuriken|needle|arrow|dart|monofilament/i.test(ctx)
  ) {
    return `${HUD_ICON_DIR}/ammo/ammo-needle.webp`;
  }
  if (
    ["missiles", "grenades", "rockets"].includes(cat)
    || /ракет|гранат|(?:^|[\s(«"'-])крак(?=$|[\s),»"'.:-])|(?:^|[\s(«"'-])фраг(?=$|[\s),»"'.:-])|боеголовк|missile|rocket|grenade|\bkrak\b|\bfrag\b/i.test(ctx)
  ) {
    return `${HUD_ICON_DIR}/ammo/ammo-missile.webp`;
  }
  if (["plasma_fuel", "melta_fuel", "darklight_fuel"].includes(cat) || /плазм|мельт|фузион|темносвет|призм|волькит|грав|plasma|melta|fusion|darklight|prism/i.test(ctx)) {
    return `${HUD_ICON_DIR}/ammo/ammo-plasma.webp`;
  }
  if (cat === "flame_fuel" || lowRaw.includes("ammo-fuel") || /промети|огнем[её]т|топлив|напалм|flame|promethium|fuel/i.test(ctx)) {
    return `${HUD_ICON_DIR}/ammo/ammo-fuel.webp`;
  }
  if (cat === "batteries" || lowRaw.includes("ammo-battery") || /батар|энерго|лаз|зарядн|ячейк|battery|charge\s*pack|\blas\b|power\s*cell/i.test(ctx)) {
    return `${HUD_ICON_DIR}/ammo/ammo-las.webp`;
  }
  if (cat === "bolts" || lowRaw.includes("ammo-bolt") || /болт|кракен|адск.*плам|дракон|металл\s+шторм|bolt|kraken|hellfire|dragonfire|vengeance/i.test(ctx)) {
    return `${HUD_ICON_DIR}/ammo/ammo-bolt.webp`;
  }
  return `${HUD_ICON_DIR}/ammo/ammo-shell.webp`;
}

/** Подбирает 40k-иконку по категории химии / препаратов (`drug`). */
export function resolveDrugIcon(item, { folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const s = item?.system || {};
  const cat = String(s.drugCategory || "").toLowerCase();
  const lowRaw = raw.toLowerCase();
  const ctx = `${item?.name || ""} ${folderHint}`.toLowerCase();

  if (cat === "poison" || lowRaw.includes("drug-poison") || /яд|отрав|токсин|кислот|веном|паралит|poison|venom|toxin|acid/i.test(ctx)) {
    return `${HUD_ICON_DIR}/drug/drug-poison.webp`;
  }
  if (/стимм|френзон|слон|адреналин|боевой\s+препарат|ярост|stimm|frenzon|slaught|onslaught|adrenal|combat\s+drug|spur/i.test(ctx)) {
    return `${HUD_ICON_DIR}/drug/drug-stimm.webp`;
  }
  if (cat === "medicine" || lowRaw.includes("drug-medicine") || /медик|детокс|антидот|антитокс|контртокс|кров|синтекож|плумбат|соль|лечеб|medicine|detox|blood|countertox|antidote|healing|medicae/i.test(ctx)) {
    return `${HUD_ICON_DIR}/drug/drug-medicae.webp`;
  }
  if (cat === "narcotic" || cat === "elixir" || lowRaw.includes("drug-narcotic") || lowRaw.includes("drug-elixir") || /наркот|обскур|спук|эликсир|алхим|вино|алкогол|дым|гриб|транс|галлюцин|narcotic|elixir|obscura|spook|lho|amasec/i.test(ctx)) {
    return `${HUD_ICON_DIR}/drug/drug-narcotic.webp`;
  }
  return `${HUD_ICON_DIR}/drug/drug-stimm.webp`;
}

/** Подбирает 40k-иконку по природе болезни (`disease`). */
export function resolveDiseaseIcon(item, { folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const s = item?.system || {};
  const god = String(s.god || "").toLowerCase();
  const dType = String(s.diseaseType || "").toLowerCase();
  const ctx = `${item?.name || ""} ${folderHint}`.toLowerCase();

  if (/скрап|ржавч|механик|желез|машин|кибер|техно|корроз|scrap|rust|tech|iron|machine|cyber|corros/i.test(ctx)) {
    return `${HUD_ICON_DIR}/disease/dis-scrap.webp`;
  }
  if (/кров|геморр|лихорадк|паразит|черв|жук|листери|красн|алый|blood|fever|hemorrh|parasit|crimson|red\s+flux/i.test(ctx)) {
    return `${HUD_ICON_DIR}/disease/dis-blood.webp`;
  }
  if (
    (!s.poxFamily && ["tzeentch", "slaanesh", "khorne", "other"].includes(god))
    || (dType === "artificial" && !/гнил|чум|осп|покс/i.test(ctx))
    || /радиац|лучев|кристалл|стекл|тзинч|слаанеш|кхорн|безум|эфир|radiat|crystal|tzeentch|slaanesh|khorne|blight/i.test(ctx)
  ) {
    return `${HUD_ICON_DIR}/disease/dis-warp.webp`;
  }
  return `${HUD_ICON_DIR}/disease/dis-plague.webp`;
}

/** Подбирает 40k-иконку для импланта, кибернетики, мехадендрита или органа Геносемени Астартес. */
export function resolveImplantIcon(item, { folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const type = String(item?.type || "").toLowerCase();
  const s = item?.system || {};
  const cat = String(s.category || "").toLowerCase();
  const ctx = `${item?.name || ""} ${folderHint}`.toLowerCase();

  if (/геносем|прогеноид|ч[её]рн[а-яё]*\s+панцир|оссмодул|бископе|гемастамен|ларраман|каталептическ|преомнор|омофаге|мульти-?л[её]гк|оккулоб|лиман|сус-?ан|меланохром|оолитическ|нейроглот|мукраноид|бетчер|витые\s+жилы|магнификат|велизариев|орган[а-яё]*\s+астартес|gene-?seed|progenoid|black\s+carapace|astartes\s+organ/i.test(ctx)) {
    return `${HUD_ICON_DIR}/implant/imp-geneseed.webp`;
  }
  if (type === "mechadendrite" || cat === "mechadendrite" || /мехадендрит|механодендрит|мехатендрил|даташип|щупальц|mechadendrite|dataspike/i.test(ctx)) {
    return `${HUD_ICON_DIR}/implant/imp-mechadendrite.webp`;
  }
  if (cat === "psybernetic" || /псибер|эфирн|пси-?имплант|психо|телепат|psyber|psi-|aetheric/i.test(ctx)) {
    return `${HUD_ICON_DIR}/implant/imp-psyber.webp`;
  }
  if (cat === "necrodermal" || cat === "archeotech" || /гробнич|некро|археотех|ксено|древн|т[её]мн[а-яё]*\s+механикум|necro|archeotech|xeno/i.test(ctx)) {
    return `${HUD_ICON_DIR}/implant/imp-necro.webp`;
  }
  if (/глаз|окуляр|зрен|оптик|ухо|слух|чувств|ауспик|визор|линз|eye|ocular|optic|ear|sense|auspex|photovisor/i.test(ctx)) {
    return `${HUD_ICON_DIR}/implant/imp-eye.webp`;
  }
  if (/мозг|череп|кортекс|миу|\bmiu\b|когитатор|вокс|мнемо|память|логис|инфо|нейро|электро-?имплант|ноосфер|cortex|cranial|brain|cogitator|mind\s+impulse|electro-?graft|neural|memlock/i.test(ctx)) {
    return `${HUD_ICON_DIR}/implant/imp-cortex.webp`;
  }
  if (cat === "bioimplant" || cat === "skitarii" || /сердц|л[её]гк|респиратор|подкожн|кож[аи]|орган|желез|почк|кров|манти|потенциа|электу|латы|брон|скелет|heart|lung|respirator|subskin|organ|potentia|mantle|bioimplant|dermal|synth-?muscle/i.test(ctx)) {
    return `${HUD_ICON_DIR}/implant/imp-organ.webp`;
  }
  return `${HUD_ICON_DIR}/implant/imp-limb.webp`;
}

/** Проверяет, является ли орудие стрелковым орудием техники (борт/турель/компендиум Орудий техники). */
export function isVehicleWeaponItem(weapon, folderHint = "") {
  if (!weapon) return false;
  const cls = String(weapon.system?.weaponClass || "").toLowerCase();
  if (cls === "melee" || cls === "thrown") return false;
  const raw = String(weapon.img || "").trim();
  const isMounted = Boolean(weapon.system?.vehicleMount?.isMounted);
  const onVehicle = weapon.parent?.type === "vehicle" || weapon.actor?.type === "vehicle";
  if (onVehicle || isMounted) return true;
  if (/assets\/actor-icons\/vehicle\.svg/i.test(raw)) return true;
  if (/оруди[яй]\s+техники|vehicle-?weapons/i.test(String(folderHint || ""))) return true;
  return false;
}

/** Подбирает 40k-иконку турели / бортового орудия техники. */
export function resolveVehicleWeaponIcon(weapon, { folderHint = "" } = {}) {
  const raw = String(weapon?.img || "").trim();
  if (raw && !isSystemWeaponIcon(raw)) return raw;
  const s = weapon?.system || {};
  const ctx = `${weapon?.name || ""} ${s.weaponType || ""} ${folderHint}`.toLowerCase();

  if (/эктоплазм|адск[а-яё]*\s+(?:автопушк|огнем[её]т|пушк)|аид|балефлейм|скверн|демон|варп-?пушк|чумн[а-яё]*\s+(?:мином[её]т|пушк|изверг)|звуков[а-яё]*|бластмастер|ectoplasma|hades|baleflamer|daemon|soulburner|defiler|helbrute|plagueburst/i.test(ctx)) {
    return `${HUD_ICON_DIR}/vehicle/veh-wpn-daemon.webp`;
  }
  if (/сияющ[а-яё]*\s+копь|т[её]мн[а-яё]*\s+копь|зв[её]здн[а-яё]*\s+пушк|призменн|дезинтегратор|сюрикен|осколочн[а-яё]*\s+пушк|рассеивающ[а-яё]*\s+лазер|искажающ[а-яё]*\s+пушк|теплов[а-яё]*\s+копь|аэльдар|друкхар|арлекин|экзодит|рельсотрон|ионн[а-яё]*\s+пушк|bright\s*lance|dark\s*lance|starcannon|prism\s*cannon|scatter\s*laser|shuriken\s*cannon|splinter\s*cannon|disintegrator|d-?cannon|pulse\s*laser|night\s*spinner|railgun|aeldari|drukhari/i.test(ctx)) {
    return `${HUD_ICON_DIR}/vehicle/veh-wpn-xenos.webp`;
  }
  if (/ракет|мином[её]т|охотник-?убийц|вихр|мантикор|смертоудар|выстрел\s+ада|удар\s+разума|missile|rocket|mortar|whirlwind|manticore|hunter-?killer|havoc|typhoon|cyclone|hellstrike|skyspear/i.test(ctx)) {
    return `${HUD_ICON_DIR}/vehicle/veh-wpn-missile.webp`;
  }
  if (/плазм|волькит|гравитон|грав-?пушк|конверсион|нейтрон|фосфор|эррадикатор|plasma|volkite|grav|neutron|conversion|phosphor/i.test(ctx)) {
    return `${HUD_ICON_DIR}/vehicle/veh-wpn-plasma.webp`;
  }
  if (/огнем[её]т|инферн|сжигатель|мельт|мульти-?мельт|термальн|хим-?пушк|flamer|inferno|incinerator|melta|thermal\s+cannon|chem\s+cannon/i.test(ctx)) {
    return `${HUD_ICON_DIR}/vehicle/veh-wpn-flamer.webp`;
  }
  if (/лазпушк|лазерн|лаз-?резак|лаз-?деструктор|мульти-?лазер|lascannon|laser\s+destroyer|multi-?laser|las-?talon|turbolaser/i.test(ctx)) {
    return `${HUD_ICON_DIR}/vehicle/veh-wpn-lascannon.webp`;
  }
  if (/автопушк|болтер|штурмов[а-яё]*\s+пушк|пулем[её]т|стаббер|карател|гатлинг|роторн|вулкан|икар|гидр|псипушк|псиглуш|autocannon|heavy\s+bolter|assault\s+cannon|punisher|gatling|stubber|hurricane|storm\s+bolter|hydra|icarus|kheres|psycannon|psylencer/i.test(ctx)) {
    return `${HUD_ICON_DIR}/vehicle/veh-wpn-autocannon.webp`;
  }
  return `${HUD_ICON_DIR}/vehicle/veh-wpn-battlecannon.webp`;
}

/** Подбирает 40k-иконку для снаряжения / обвеса техники (`vehicleGear`). */
export function resolveVehicleGearIcon(item, { folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const ctx = `${item?.name || ""} ${item?.system?.category || ""} ${folderHint}`.toLowerCase();

  if (/отвал|бульдозер|плуг|таран|шип|клинк|лезви|dozer|plow|ram|spike|blade|wrecking|chain/i.test(ctx)) {
    return `${HUD_ICON_DIR}/vehicle/veh-gear-dozer.webp`;
  }
  if (/дым|мортирк|прожектор|камуфляж|сетк|распылител|пожаротуш|вспышк|smoke|searchlight|camo|sprinkler|flare|stealth/i.test(ctx)) {
    return `${HUD_ICON_DIR}/vehicle/veh-gear-smoke.webp`;
  }
  if (/авгур|аугур|ауспекс|вокс|кастер|целеуказат|сенсор|сканер|прицел|прометей|когитат|комм|augur|auspex|vox|sensor|targeter|scanner|cogitator|comm/i.test(ctx)) {
    return `${HUD_ICON_DIR}/vehicle/veh-gear-sensor.webp`;
  }
  if (/двигател|саркофаг|гибернац|турбо|ускорител|топлив|реактор|колес|колёс|гусениц|привод|движок|генератор|перезаряд|engine|sarcophagus|hibernation|turbo|booster|wheel|track|reactor|drive|loader/i.test(ctx)) {
    return `${HUD_ICON_DIR}/vehicle/veh-gear-engine.webp`;
  }
  return `${HUD_ICON_DIR}/vehicle/veh-gear-armor.webp`;
}

/** Подбирает 40k-эмблему для черты техники (`vehicleTrait`). */
export function resolveVehicleTraitIcon(item, { folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const s = item?.system || {};
  const fx = s.effects || {};
  const ctx = `${item?.name || ""} ${s.book || ""} ${folderHint}`.toLowerCase();

  if (fx.deflectorDaemonic || fx.ignoreCrewCrits || (Number(fx.fearRating) || 0) > 0 || /демон|хаос|варп|одержим|страх|ужас|порч|скверн|кров|плоть|daemon|chaos|warp|possessed|fear|tainted|corrupt/i.test(ctx)) {
    return `${HUD_ICON_DIR}/vehicle/veh-trt-daemon.webp`;
  }
  if (fx.flyer || fx.holoField || fx.flickerfield || fx.nightShield || fx.swerveReroll || /скиммер|летун|пол[её]т|парящ|антиграв|небес|голопол|мерцающ|домино|ночн[а-яё]*\s+щит|психокост|аэльдар|друкхар|арлекин|быстр|маневр|skimmer|flyer|hover|grav|holo|flicker|night\s*shield|heavens|fast|jet|wraithbone/i.test(ctx)) {
    return `${HUD_ICON_DIR}/vehicle/veh-trt-skimmer.webp`;
  }
  return `${HUD_ICON_DIR}/vehicle/veh-trt-tracks.webp`;
}

/** Подбирает живописную 40k-иконку небесного тела (`celestialBody`, 16 уникальных видов). */
export function resolveCelestialBodyIcon(item, { folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  const s = item?.system || {};
  const bt = String(s.bodyType || "").toLowerCase();
  const legacyStarImg = bt === "star" && /\/star\/star-(?:warp|sun)\.webp$/i.test(raw);
  if (raw && !legacyStarImg && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const wc = String(s.worldClass || "").toLowerCase();
  const env = String(s.worldEnv || "").toLowerCase();
  const clim = String(s.climate || "").toLowerCase();
  const atm = String(s.atmosphereType || "").toLowerCase();
  const hab = String(s.habitability || "").toLowerCase();
  const sc = String(s.starClass || "").toLowerCase();
  const ctx = `${item?.name || ""} ${folderHint}`.toLowerCase();

  if (bt === "star" || /звезд|солнц|карлик|пульсар|нейтрон|ч[её]рн[а-яё]*\s+дыр|протозвезд|star|sun|dwarf|pulsar|black\s*hole|protostar/i.test(ctx)) {
    if (sc === "blackhole" || /ч[её]рн[а-яё]*\s+дыр|сингулярн|black\s*hole/i.test(ctx)) {
      return `${HUD_ICON_DIR}/star/star-blackhole.webp`;
    }
    if (sc === "pulsar" || sc === "neutronstar" || /пульсар|нейтрон|pulsar|neutron/i.test(ctx)) {
      return `${HUD_ICON_DIR}/star/star-pulsar.webp`;
    }
    if (sc === "protostar" || /протозвезд|protostar/i.test(ctx)) {
      return `${HUD_ICON_DIR}/star/star-protostar.webp`;
    }
    if (sc === "bluegiant" || /голуб[а-яё]*\s+гигант|blue\s*giant/i.test(ctx)) {
      return `${HUD_ICON_DIR}/star/star-blue.webp`;
    }
    if (sc === "whitestar" || sc === "whitedwarf" || /бел[а-яё]*\s+(?:звезд|карлик)|white\s*(?:star|dwarf)/i.test(ctx)) {
      return `${HUD_ICON_DIR}/star/star-white.webp`;
    }
    if (sc === "reddwarf" || sc === "redgiant" || /красн[а-яё]*\s+(?:карлик|гигант)|red\s*(?:dwarf|giant)/i.test(ctx)) {
      return `${HUD_ICON_DIR}/star/star-red.webp`;
    }
    if (sc === "orangedwarf" || sc === "flarestar" || /оранжев|вспыхив|orange\s*dwarf|flare/i.test(ctx)) {
      return `${HUD_ICON_DIR}/star/star-orange.webp`;
    }
    return `${HUD_ICON_DIR}/star/star-sun.webp`;
  }
  if (bt === "gasgiant" || /газов[а-яё]*\s+гигант|gas\s*giant/i.test(ctx)) {
    if (clim === "cold" || clim === "ice" || s.exotic || /ледян|холод|син|фиолет|ice|cold|violet/i.test(ctx)) {
      return `${HUD_ICON_DIR}/star/star-gas-cold.webp`;
    }
    return `${HUD_ICON_DIR}/star/star-gas.webp`;
  }
  if (["asteroidbelt", "asteroidfield", "asteroidcluster"].includes(bt) || /астероид|пояс\s+камн|осколочн.*пояс|asteroid/i.test(ctx)) {
    return `${HUD_ICON_DIR}/star/star-asteroid.webp`;
  }
  if (bt === "station" || bt === "derelict" || /станц|орбитал|верф|форт|цитадел|крепост|остов|обломк|station|orbital|spire|derelict|port/i.test(ctx)) {
    return `${HUD_ICON_DIR}/star/star-station.webp`;
  }
  if (["warpgate", "anomaly", "gravityriptide", "radiationfield", "signal", "dustcloud"].includes(bt) || /варп|аномал|разлом|врата|сигнал|радиац|туманност|warp|anomaly|rift|gate/i.test(ctx)) {
    return `${HUD_ICON_DIR}/star/star-warp.webp`;
  }
  if (wc === "forge" || /кузн|механику|индустриал|мануфактор|forge|industrial|factory/i.test(ctx)) {
    return `${HUD_ICON_DIR}/star/star-forge.webp`;
  }
  if (wc === "hive" || /улей|уль|hive/i.test(ctx)) {
    return `${HUD_ICON_DIR}/star/star-hive.webp`;
  }
  if (clim === "burning" || /вулкан|лавов|опал[её]н|выжжен|магм|volcanic|lava|scorched|magma/i.test(ctx)) {
    return `${HUD_ICON_DIR}/star/star-death.webp`;
  }
  if (atm === "toxic" || atm === "corrosive" || /токсич|кислот|ядовит|чумн|гнил|химич|toxic|acid|corrosive|chem/i.test(ctx)) {
    return `${HUD_ICON_DIR}/star/star-toxic.webp`;
  }
  if (env === "ocean" || /океан|водн|морск|архипелаг|ocean|pelagic|water|aquatic/i.test(ctx)) {
    return `${HUD_ICON_DIR}/star/star-ocean.webp`;
  }
  if (env === "jungle" || wc === "feral" || wc === "paradise" || /джунгл|тропич|лесн|райск|дикий\s+мир|jungle|feral|paradise|forest/i.test(ctx)) {
    return `${HUD_ICON_DIR}/star/star-jungle.webp`;
  }
  if (env === "desert" || /пустын|песчан|засуш|бархан|desert|arid|dune|sand/i.test(ctx)) {
    return `${HUD_ICON_DIR}/star/star-desert.webp`;
  }
  if (env === "ice" || clim === "ice" || clim === "cold" || /ледян|мороз|снеж|крио|ice|frozen|glacial|cold/i.test(ctx)) {
    return `${HUD_ICON_DIR}/star/star-ice.webp`;
  }
  if (wc === "death" || env === "death" || clim === "burning" || clim === "hot" || /смерт|вулкан|выжжен|лавов|огнен|пепел|death|volcanic|scorched|lava|burning|ash/i.test(ctx)) {
    return `${HUD_ICON_DIR}/star/star-death.webp`;
  }
  if (env === "temperate" || wc === "agri" || wc === "civilised" || wc === "shrine" || wc === "cardinal" || wc === "knight" || ["liquidwater", "limitedecosystem", "verdant"].includes(hab) || /агро|терра|зелён|зелен|цивилиз|святы|кардинал|рыцар|agri|terra|civilised|shrine|temperate/i.test(ctx)) {
    return `${HUD_ICON_DIR}/star/star-terra.webp`;
  }
  if (bt === "moon" || env === "dead" || /скалист|м[её]ртв|бесплод|луна|спутник|кратер|камен|barren|rocky|dead|moon|crater/i.test(ctx)) {
    return `${HUD_ICON_DIR}/star/star-barren.webp`;
  }
  // Детерминированное разнообразие для неразмеченных планет по id/имени (чтобы не все были одинаковыми)
  const seed = String(item?.id || item?.name || "planet");
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (Math.imul(31, h) + seed.charCodeAt(i)) >>> 0;
  const fallbackPool = ["star-barren", "star-desert", "star-terra", "star-ice", "star-hive", "star-ocean", "star-toxic", "star-death"];
  return `${HUD_ICON_DIR}/star/${fallbackPool[h % fallbackPool.length]}.webp`;
}

/** Подбирает живописную 40k-иконку снаряжения, имплантов, препаратов, боеприпасов и инструментов. */
export function resolveGearIcon(item, { folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const type = String(item?.type || "").toLowerCase();
  const name = String(item?.name || "").toLowerCase();
  const ctx = `${name} ${folderHint}`.toLowerCase();

  if (type === "ammo") return resolveAmmoIcon(item, { folderHint });
  if (type === "drug") return resolveDrugIcon(item, { folderHint });
  if (type === "disease") return resolveDiseaseIcon(item, { folderHint });
  if (type === "weaponmod") return resolveWeaponModIcon(item, { folderHint });
  if (type === "armormod") return resolveArmorModIcon(item, { folderHint });
  if (type === "vehiclegear") return resolveVehicleGearIcon(item, { folderHint });
  if (type === "implant" || type === "cybernetic" || type === "mechadendrite") {
    return resolveImplantIcon(item, { folderHint });
  }

  // Именные и узнаваемые категории снаряжения (вокс-бусина, ауспекс, розетта, сервочереп, прыжковый ранец и т.д.)
  if (/вокс-?визгун|шлем\s+ужаса|атраментар|тсагуальс|плащ\s+из\s+кожи|цепи\s+трофе|трофейн|корон[аы]\s+нокс|кровав[а-яё]*\s+знак|знамя\s+нострамо|шлем\s+злобы|night\s*lord|terror\s*helm|trophy\s*rack/i.test(name)) {
    return `${HUD_ICON_DIR}/gear/gear-nl-trophy.webp`;
  }
  if (/вокс|vox|лингво-?вокс|микробусин|рация|коммуникатор|глушащ[а-яё]*\s+беруш|earplug/i.test(name)) {
    return `${HUD_ICON_DIR}/gear/gear-vox-bead.webp`;
  }
  if (/розетт|инсигни|значок\s+арбитр|rosette|insignia|arbites\s+badge/i.test(name)) {
    return `${HUD_ICON_DIR}/gear/gear-rosette.webp`;
  }
  if (/сервочереп|череп-?инфораб|servo-?skull|infoslave|шлем-?череп/i.test(name)) {
    return `${HUD_ICON_DIR}/gear/gear-servoskull.webp`;
  }
  if (/прыжков[а-яё]*\s+(?:ранец|генератор)|гравишют|jump\s*pack|gravchute/i.test(name)) {
    return `${HUD_ICON_DIR}/gear/gear-jumppack.webp`;
  }
  if (/камень\s+душ|камни\s+душ|духовн[а-яё]*\s+стелл|ключ-?камень\s+паутин|путеводн[а-яё]*\s+камень|руны\s+(?:удачи|битвы|судьбы|свидетельств)|нексолит|анимус\s+витаэ|spirit\s*stone|webway|soulstone|runes\s+of/i.test(name)) {
    return `${HUD_ICON_DIR}/gear/gear-spirit-stone.webp`;
  }
  if (/ауспекс|auspex|сканер|дальномер|сенсор|rangefinder|sensor|детектор|аугур/i.test(name)) {
    return `${HUD_ICON_DIR}/gear/gear-auspex.webp`;
  }
  if (/дата-?планшет|дата-?тиар|когитатор|инфоцит|нетспектр|dataslate|data-?slate|cogitator|data-?tiara|infocyte|netspectre/i.test(name)) {
    return `${HUD_ICON_DIR}/gear/gear-dataslate.webp`;
  }
  if (/аптеч|медкит|медик|нартеци|хирург|бинт|ингалятор|medkit|medicae|narthecium|inhalator/i.test(name)) {
    return `${HUD_ICON_DIR}/gear/gear-medicae.webp`;
  }
  if (/стимм|наркот|яд|эликсир|инжектор|сыворотк|хим-?\s*инжектор|препарат|френзон|обскура|слот|спук|stimm|drug|poison|elixir|chem\s*injector/i.test(name)) {
    return `${HUD_ICON_DIR}/gear/gear-drug.webp`;
  }
  if (/чётк|розари|священн[а-яё]*\s+(?:текст|писани)|реликвар|икон|печат|знамя|амулет|кадил|талисман|молитв|rosarius|holy|scripture|icon\s+of/i.test(name)) {
    return `${HUD_ICON_DIR}/gear/gear-relic.webp`;
  }
  if (/визор|фото-?визор|очки|линз|противогаз|респиратор|ребризер|маск|капюшон|оккулюм|шлем|visor|rebreather|respirator|gas\s*mask|goggles|helm|hood|occulum/i.test(name)) {
    return `${HUD_ICON_DIR}/gear/gear-visor.webp`;
  }
  if (type === "tool" || /инструмент|мультиключ|ремнабор|отмычк|модификац|прицел|глушител|ключ|tool|multikey|sight|scope/i.test(name)) {
    return `${HUD_ICON_DIR}/gear/gear-tool.webp`;
  }
  if (/плащ|роба|мант|униформ|фуражк|рюкзак|бандольер|ремень|кобур|ножны|разгрузк|маг-?сапог|перчатк|ошейник|наручник|cloak|robe|backpack|bandolier|belt|holster|boots|harness|collar|manacles/i.test(name)) {
    return `${HUD_ICON_DIR}/gear/gear-cloak.webp`;
  }
  if (/бион|имплант|кибер|протез|контроллер\s+автомат|bionic|cyber|implant|cortex/i.test(name)) {
    return `${HUD_ICON_DIR}/gear/gear-bionic.webp`;
  }
  if (/повелител[ьия]\s+ноч|нострам/i.test(ctx)) {
    return `${HUD_ICON_DIR}/gear/gear-nl-trophy.webp`;
  }
  if (/аэльдар|азуриан|экзодит|арлекин/i.test(ctx)) {
    return `${HUD_ICON_DIR}/gear/gear-spirit-stone.webp`;
  }
  return `${HUD_ICON_DIR}/gear/gear-tool.webp`;
}

/** Подбирает живописную 40k-иконку корабельного узла, торпеды или малого судна (МЛА). */
export function resolveShipComponentIcon(item, { folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const type = String(item?.type || "").toLowerCase();
  const s = item?.system || {};
  const kind = String(s.kind || "").toLowerCase();
  const craftKind = String(s.craftKind || "").toLowerCase();
  const ctx = `${item?.name || ""} ${folderHint}`.toLowerCase();

  if (type === "torpedo") return `${HUD_ICON_DIR}/ship/ship-torpedo.webp`;

  if (type === "smallcraft") {
    if (craftKind === "bomber" || /бомбардир|ястреб|огонь\s+погибели|ор[её]л|bomber|starhawk/i.test(ctx)) {
      return `${HUD_ICON_DIR}/ship/craft-bomber.webp`;
    }
    if (craftKind === "assaultboat" || /штурм|лодк|акул|клешн|живод[её]р|assault|boarding|shark/i.test(ctx)) {
      return `${HUD_ICON_DIR}/ship/craft-assault.webp`;
    }
    return `${HUD_ICON_DIR}/ship/craft-fighter.webp`;
  }

  if (kind === "weapon") return resolveShipWeaponIcon(item, { folderHint });
  if (kind === "drive") return `${HUD_ICON_DIR}/ship/ship-plasma-drive.webp`;
  if (kind === "warp") return `${HUD_ICON_DIR}/ship/ship-warp-drive.webp`;
  if (kind === "gellar") return `${HUD_ICON_DIR}/ship/ship-geller.webp`;
  if (kind === "voidshield") return `${HUD_ICON_DIR}/ship/ship-void-shield.webp`;
  if (kind === "bridge" || kind === "hull") return `${HUD_ICON_DIR}/ship/ship-bridge.webp`;
  if (kind === "augur") return `${HUD_ICON_DIR}/ship/ship-augur.webp`;
  if (kind === "lifesustainer") return `${HUD_ICON_DIR}/ship/ship-lifesupport.webp`;

  // Классификация по папке/названию (работает и для индекса компендиума без system.kind, и для доп. узлов)
  if (/ангар|пусков[а-яё]*\s+отсек|hangar|launch\s*bay/i.test(ctx)) return `${HUD_ICON_DIR}/ship/ship-hangar.webp`;
  if (/лэнс|lance/i.test(ctx)) return `${HUD_ICON_DIR}/ship/ship-lance.webp`;
  if (/(?:^|[\s(«"'-])нова(?=$|[\s),»"'.:-])|нова-?пушк|nova\s*cannon/i.test(ctx)) return `${HUD_ICON_DIR}/ship/ship-nova.webp`;
  if (/торпед|боеголовк|torpedo/i.test(ctx)) return `${HUD_ICON_DIR}/ship/ship-torpedo.webp`;
  if (/оруди|макро|вооружен|батаре|ракетн|энергетическ|экзотическ|macrobattery/i.test(ctx) && !/плазменн[а-яё]*\s+двигат/i.test(ctx)) {
    return `${HUD_ICON_DIR}/ship/ship-macrobattery.webp`;
  }
  if (/варп-?двигат|стрелов-|марков-|милослав|албанов-|кленова|путешественник|впередсмотрящ|warp\s*drive/i.test(ctx)) {
    return `${HUD_ICON_DIR}/ship/ship-warp-drive.webp`;
  }
  if (/геллер|gellar/i.test(ctx)) return `${HUD_ICON_DIR}/ship/ship-geller.webp`;
  if (/пустотн[а-яё]*\s+щит|щит[а-яё]*\s+(?:восс|кастелян)|репульсорн[а-яё]*\s+щит|квантов[а-яё]*\s+щит|призрачн[а-яё]*\s+пол|комплекс\s+щит|блок\s+щит|void\s*shield/i.test(ctx)) {
    return `${HUD_ICON_DIR}/ship/ship-void-shield.webp`;
  }
  if (/плазменн[а-яё]*\s+двигат|модель\s+(?:юпитер|марс|сатурн|станк|кипр|мези|люциус|грай|монс)|солнечн[а-яё]*\s+парус|безынерционн|мимикрирующ|пиратск[а-яё]*\s+двигат|plasma\s*drive/i.test(ctx)) {
    return `${HUD_ICON_DIR}/ship/ship-plasma-drive.webp`;
  }
  if (/ауспик|авгур|аугур|сканер|сенсор|augur/i.test(ctx)) return `${HUD_ICON_DIR}/ship/ship-augur.webp`;
  if (/мостик|корпус|транспорт|рейдер|фрегат|крейсер|линкор|bridge|hull/i.test(ctx)) return `${HUD_ICON_DIR}/ship/ship-bridge.webp`;
  if (/жизнеобесп|медик|экипаж|жил[а-яё]*\s+отсек|life\s*sustain|quarters/i.test(ctx)) return `${HUD_ICON_DIR}/ship/ship-lifesupport.webp`;

  return `${HUD_ICON_DIR}/ship/ship-aux.webp`;
}

/** Подбирает тематический 40k-медальон для Таланта (работает и по system.aptitudes, и по папке/названию). */
export function resolveTalentIcon(item, { folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const s = item?.system || {};
  const apts = Array.isArray(s.aptitudes) ? s.aptitudes.map(a => String(a).toLowerCase()) : [];
  const ctx = `${item?.name || ""} ${folderHint} ${s.god || ""}`.toLowerCase();

  if (apts.includes("psyker") || /псайкан|псайкер|оккульт|пси-|варп|навигатор|провидец|духовидец|варлок|иннар|вмешательств|psy|warp|aetheric|daemon|ritual/i.test(ctx)) {
    return `${HUD_ICON_DIR}/talent/tal-psy.webp`;
  }
  if (apts.includes("tech") || /механикум|скитари|техно|дух\s+машин|крафт|когитат|оружейник|дредноут|кузнец|ремесленник|пилот|tech|mechanicus|servo|mechadendrite|cogitator|armour-?monger/i.test(ctx)) {
    return `${HUD_ICON_DIR}/talent/tal-tech.webp`;
  }
  if (/рукопашн|берсерк|пугилист|клинок|клинк|меч|натиск|париров|кхейн|двуручн|melee|berserk|frenzy|charge|blade|sword|parry|crushing|furious|blademaster|assault|lightning\s+attack|swift\s+attack/i.test(ctx)) {
    return `${HUD_ICON_DIR}/talent/tal-melee.webp`;
  }
  if (/стрелок|огнем[её]т|метан|арсенал|два\s+оруж|метк|прицел|очеред|выстрел|снайпер|шут\s+смерти|охотник|ballistic|marksman|deadeye|hip\s+shoot|gun|shot|sniper|flame|throw|reload|mighty\s+shot|crack\s+shot|rapid\s+reload/i.test(ctx)) {
    return `${HUD_ICON_DIR}/talent/tal-ranged.webp`;
  }
  if (/стойкост|смелост|геносем|брон|щит|несокруш|железн|живуч|таланты\s+боли|defense|defence|tough|iron\s+jaw|true\s+grit|hard\s+target|bulwark|adamantium|juggernaut|die\s+hard|fearless|nerves\s+of\s+steel|sound\s+constitution/i.test(ctx)) {
    return `${HUD_ICON_DIR}/talent/tal-defense.webp`;
  }
  if (/скорост|разбойник|избеган|внимательност|скрытн|ловк|уклонен|рефлекс|спринт|прыг|следопыт|арлекин|теневидец|солитер|мимик|танцор|воин\s+троп|корсар|друкхари|повелител[ьия]\s+ноч|всадник|агент\s+кабал|agil|stealth|dodge|sprint|leap|reflex|assassin|shadow|catfall|step\s+aside|quick\s+draw|blind\s+fight|paranoia/i.test(ctx)) {
    return `${HUD_ICON_DIR}/talent/tal-agility.webp`;
  }
  if (/лидер|социальн|миньон|команд|влияни|авторитет|аутарх|барон|феларх|владыка|мастер\s+труппы|оратор|интриг|пустоход|пустотн.*волк|command|leader|social|minion|peer|enemy|master\s+orator|air\s+of\s+authority|inspiring|combat\s+formation/i.test(ctx)) {
    return `${HUD_ICON_DIR}/talent/tal-command.webp`;
  }
  if (/медик|мудрец|знани|вер[аы]|чудес|избранн.*иши|уч[её]н|интеллект|память|язык|lore|medicae|faith|miracle|scholar|polyglot|total\s+recall|wisdom|pure\s+faith|holy|litany/i.test(ctx)) {
    return `${HUD_ICON_DIR}/talent/tal-lore.webp`;
  }
  if (apts.includes("ws")) return `${HUD_ICON_DIR}/talent/tal-melee.webp`;
  if (apts.includes("bs")) return `${HUD_ICON_DIR}/talent/tal-ranged.webp`;
  if (apts.includes("defence") || apts.includes("t")) return `${HUD_ICON_DIR}/talent/tal-defense.webp`;
  if (apts.includes("finesse") || apts.includes("ag") || apts.includes("fieldcraft")) return `${HUD_ICON_DIR}/talent/tal-agility.webp`;
  if (apts.includes("social") || apts.includes("fel")) return `${HUD_ICON_DIR}/talent/tal-command.webp`;
  if (apts.includes("offence") || apts.includes("s")) return `${HUD_ICON_DIR}/talent/tal-melee.webp`;
  return `${HUD_ICON_DIR}/talent/tal-lore.webp`;
}

/** Подбирает 40k-эмблему для Черты (Трейта) или Особой способности. */
export function resolveTraitIcon(item, { folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const s = item?.system || {};
  const fx = s.effects || {};
  const ctx = `${item?.name || ""} ${s.source || ""} ${folderHint}`.toLowerCase();

  if (/машин|конструкт|авто-?стабилиз|автомат|кибер|механикум|имплант|серво|дредноут|бронетех|machine|auto-?stabil|automaton|construct|mechanic/i.test(ctx)) {
    return `${HUD_ICON_DIR}/trait/trt-machine.webp`;
  }
  if (/демон|варп|порождени|нематериальн|призрачн|нестабильн|эфирн|daemon|warp|incorporeal|phase|stuff\s+of\s+nightmares/i.test(ctx)) {
    return `${HUD_ICON_DIR}/trait/trt-daemon.webp`;
  }
  if ((Number(fx.fearRating) || 0) > 0 || /страх|ужас|террор|кошмар|зловещ|жутк|fear|terror|fright|horrif|nightmare/i.test(ctx)) {
    return `${HUD_ICON_DIR}/trait/trt-fear.webp`;
  }
  if (/псайкер|неприкасаем|пуст[оа]|затуплен|пси-?|вера|чудо|истинн.*вер|навигатор|psyker|untouchable|blunted|psychic|true\s+faith|null|pariah/i.test(ctx)) {
    return `${HUD_ICON_DIR}/trait/trt-psyker.webp`;
  }
  if (/пол[её]т|парен|крыл|левит|прыг|flyer|hover|wing|glide|amphib/i.test(ctx)) {
    return `${HUD_ICON_DIR}/trait/trt-fly.webp`;
  }
  if (/звер|когт|укус|клык|жало|натиск|естественн.*оруж|хищн|квадрупед|двусоставн|четвероног|ползун|бурильщик|лучш.*чуть|ночн.*зрен|слеп|bestial|claw|bite|fang|natural\s+weapon|brutal\s+charge|quadruped|burrow|crawler|dark\s+sight|stampede|digitigrade/i.test(ctx)) {
    return `${HUD_ICON_DIR}/trait/trt-beast.webp`;
  }
  if (/регенерац|яд|токсич|кислот|аморф|болезн|зараз|живуч|иммун|кров|плоть|regen|toxic|venom|acid|amorphous|plague|disease|undying|from\s+beyond/i.test(ctx)) {
    return `${HUD_ICON_DIR}/trait/trt-regen.webp`;
  }
  return `${HUD_ICON_DIR}/trait/trt-armor.webp`;
}

/** Подбирает 40k-иконку для Мутации, Дара Богов или Ментального расстройства. */
export function resolveMutationIcon(item, { folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const type = String(item?.type || "").toLowerCase();
  const s = item?.system || {};
  const god = String(s.god || "").toLowerCase();
  const ctx = `${item?.name || ""} ${s.source || ""} ${folderHint}`.toLowerCase();

  if (type === "mentaldisorder" || /расстройств|безум|фоби|мани[яи]|параной|галлюцин|шизо|психоз|disorder|madness|phobia|delusion/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mutation/mut-madness.webp`;
  }
  if (god === "khorne" || /кхорн|khorne/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mutation/mut-khorne.webp`;
  }
  if (god === "nurgle" || /нургл|nurgle|миазм|гнил|чум/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mutation/mut-nurgle.webp`;
  }
  if (god === "tzeentch" || /тзинч|tzeentch|перемен|архитектор\s+судеб/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mutation/mut-tzeentch.webp`;
  }
  if (god === "slaanesh" || /слаанеш|slaanesh|жаждущ/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mutation/mut-slaanesh.webp`;
  }
  if (god === "undivided" || /неделим|демоничеств|доспех[а-яё]*\s+богов|икона\s+богохульств|укутанн[а-яё]*\s+в\s+хаос|undivided|daemonhood|chaos\s+spawn/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mutation/mut-undivided.webp`;
  }
  if (/варп|порч|пространственн|вирд|т[её]мн[а-яё]*\s+душ|душевидец|затронут[а-яё]*\s+варп|пожирател[а-яё]*\s+варп|иллюзи|энигм|инфернальн|знания\s+веков|warp|rift|curse|brand/i.test(ctx)) {
    return `${HUD_ICON_DIR}/mutation/mut-warp.webp`;
  }
  return `${HUD_ICON_DIR}/mutation/mut-body.webp`;
}

const _SHEET_ICON_CACHE = new Map();
const _SHEET_ICON_CACHE_MAX = 1600;

function _buildSheetIconCacheKey(item, skin, folderHint) {
  const s = item?.system || {};
  const type = String(item?.type || "").toLowerCase();
  const raw = String(item?.img || "").trim();
  const name = String(item?.name || "");
  const skinArg = skin === undefined ? "~" : String(skin);
  const customSkin = item?.flags?.["warhammer-dbc"]?.skin ?? "";
  let extra = "";
  if (type === "weapon" || type === "armor" || type === "forcefield") {
    const p = item?.parent;
    const ps = p?.system;
    const pKey = p
      ? `${p.type || ""}|${ps?.alignment || ""}|${ps?.chaosGod || ""}|${ps?.allegiance || ""}|${ps?.legion || ""}|${ps?.race || ""}|${ps?.subrace || ""}|${p.flags?.["warhammer-dbc"]?.skin || ""}`
      : "";
    extra = `${customSkin}|${pKey}|${s.class || ""}|${s.group || ""}|${s.weaponClass || ""}|${s.weaponType || ""}|${s.range || ""}|${s.shieldAP || 0}|${s.armorType || ""}|${s.vehicleMount ? 1 : 0}|${s.mount || ""}|${s.special || ""}|${s.demonWeapon?.enabled ? 1 : 0}|${s.demonWeapon?.patron || ""}|${s.ap?.body ?? ""}`;
  } else {
    extra = `${s.discipline || ""}|${s.subtype || ""}|${s.miracleType || ""}|${s.modGroup || ""}|${s.ammoCategory || ""}|${s.drugCategory || ""}|${s.diseaseType || ""}|${s.god || ""}|${s.kind || ""}|${s.bodyType || ""}|${s.worldClass || ""}|${s.starClass || ""}|${s.category || ""}|${s.source || ""}|${s.tier || ""}|${s.gearCategory || ""}|${s.weapon?.wType || ""}|${Array.isArray(s.weaponTypes) ? s.weaponTypes.join(",") : ""}`;
  }
  return `${type}\x01${name}\x01${raw}\x01${skinArg}\x01${folderHint}\x01${extra}`;
}

/**
 * Подбирает живописную 40k-иконку для любого предмета (в листе, компендиуме, библиотеке и сайдбаре),
 * заменяя все стоковые зелёные SVG-схемы на .webp и сохраняя пользовательский арт.
 */
export function resolveSheetItemIcon(item, { skin, folderHint = "" } = {}) {
  if (!item) return `${HUD_ICON_DIR}/mod-skills.webp`;
  const cacheKey = _buildSheetIconCacheKey(item, skin, folderHint);
  const cached = _SHEET_ICON_CACHE.get(cacheKey);
  if (cached !== undefined) return cached;

  const res = _resolveSheetItemIconUncached(item, { skin, folderHint });
  if (_SHEET_ICON_CACHE.size >= _SHEET_ICON_CACHE_MAX) {
    _SHEET_ICON_CACHE.delete(_SHEET_ICON_CACHE.keys().next().value);
  }
  _SHEET_ICON_CACHE.set(cacheKey, res);
  return res;
}

function _resolveSheetItemIconUncached(item, { skin, folderHint = "" } = {}) {
  const raw = String(item?.img || "").trim();
  const type = String(item?.type || "").toLowerCase();
  const name = String(item?.name || "").toLowerCase();
  const s = item?.system || {};

  if (type === "weapon") {
    if (raw && !isSystemWeaponIcon(raw) && !isSystemArmorIcon(raw)) return raw;
    const skinInfo = skin !== undefined ? null : resolveItemSkin(item);
    const manualOverride = skin !== undefined || Boolean(skinInfo?.isCustom);
    if (!manualOverride) {
      if (isVehicleWeaponItem(item, folderHint)) {
        return resolveVehicleWeaponIcon(item, { folderHint });
      }
      const uniqueSlot = resolveUniqueWeaponSlot(item);
      if (uniqueSlot) return `${HUD_ICON_DIR}/unique/${uniqueSlot}.webp`;
    }
    if ((Number(s.shieldAP) || 0) > 0 || /(?:^|[\s(«"'-])щит(?=$|[\s),»"'.:-])|президиум|shield|buckler|praesidium/i.test(name)) {
      return resolveHudArmorIcon(item, { skin, folderHint });
    }
    return resolveHudWeaponIcon(item, { skin, folderHint });
  }
  if (type === "armor" || type === "forcefield") {
    return resolveHudArmorIcon(item, { skin, folderHint });
  }

  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  if (type === "psychicpower" || type === "navigatorpower") {
    return resolvePsyIcon(item, { folderHint });
  }
  if (type === "techpower") {
    return resolveTechIcon(item, { folderHint });
  }
  if (type === "component" || type === "smallcraft" || type === "torpedo") {
    return resolveShipComponentIcon(item, { folderHint });
  }
  if (type === "talent") {
    return resolveTalentIcon(item, { folderHint });
  }
  if (type === "trait" || type === "ability") {
    return resolveTraitIcon(item, { folderHint });
  }
  if (type === "mutation" || type === "mentaldisorder") {
    return resolveMutationIcon(item, { folderHint });
  }
  if (type === "vehiclegear") {
    return resolveVehicleGearIcon(item, { folderHint });
  }
  if (type === "vehicletrait") {
    return resolveVehicleTraitIcon(item, { folderHint });
  }
  if (type === "celestialbody") {
    return resolveCelestialBodyIcon(item, { folderHint });
  }
  if (["gear", "tool", "drug", "disease", "implant", "cybernetic", "mechadendrite", "ammo", "weaponmod", "armormod"].includes(type)) {
    return resolveGearIcon(item, { folderHint });
  }
  return `${HUD_ICON_DIR}/mod-skills.webp`;
}

/**
 * Подбирает живописную 40k-иконку для любой чат-карточки по категории, заголовку и предмету.
 * Сохраняет пользовательский арт, заменяя стоковые неоновые SVG на живописные .webp.
 */
export function resolveChatIcon({ cat = "roll", title = "", rawImg = "", weapon = null, actor = null, skin } = {}) {
  const cleanRaw = String(rawImg || "").trim();
  if (cleanRaw && !isSystemWeaponIcon(cleanRaw)) return cleanRaw;

  const t = String(title || "").toLowerCase();

  if (weapon) return resolveHudWeaponIcon(weapon, { skin });

  const actorSkin = skin !== undefined
    ? skin
    : (actor ? resolveItemSkin({ type: "weapon", parent: actor }).key : "");

  // Реакции и безоружные удары
  if (/уклонени|dodge|вираж|swerve/i.test(t)) return `${HUD_ICON_DIR}/act-dodge.webp`;
  if (/парировани|parry|блок|отраж/i.test(t)) return `${HUD_ICON_DIR}/act-parry.webp`;
  if (/кулак|безоруж|прикладом|удар\s+в\s+упор|пинок|головой/i.test(t)) {
    return resolveHudWeaponIcon({ name: "кулак", img: "" }, { skin: actorSkin });
  }

  // Тематические категории
  if (cat === "psy")          return `${HUD_ICON_DIR}/mod-psy.webp`;
  if (cat === "night")        return `${HUD_ICON_DIR}/mod-night.webp`;
  if (cat === "faith")        return `${HUD_ICON_DIR}/mod-faith.webp`;
  if (cat === "shield") {
    return actorSkin
      ? resolveHudArmorIcon({ type: "forcefield", name: title, img: "" }, { skin: actorSkin })
      : `${HUD_ICON_DIR}/mod-armor.webp`;
  }
  if (cat === "tech" || cat === "noosphere" || cat === "craft") {
    return /био|рост|химер|медика/i.test(t) ? `${HUD_ICON_DIR}/mod-cond.webp` : `${HUD_ICON_DIR}/mod-tech.webp`;
  }
  if (cat === "apothecarion") return `${HUD_ICON_DIR}/mod-cond.webp`;

  // Оружейные атаки — подбираем точный вид оружия (и скин владельца) по заголовку / исходному SVG
  if (cat === "attack" || /атака|выстрел|удар|огонь|залп|очередь/i.test(t)) {
    return resolveHudWeaponIcon({ name: title, img: cleanRaw }, { skin: actorSkin });
  }

  // Броня / Раны / Лечение / Стойкость / Мембрана
  if (/брон|поглощ|окапыван|щит/i.test(t)) return `${HUD_ICON_DIR}/mod-armor.webp`;
  if (/ран|лечен|медика|крит|усталост|мембран|кровотеч|насмешк|здоров/i.test(t)) return `${HUD_ICON_DIR}/mod-cond.webp`;
  if (/вера|молитв|чуд|судьб|бесчест|очищен|отпущен|трон/i.test(t)) return `${HUD_ICON_DIR}/mod-faith.webp`;
  if (/ужас|приговор|ноч|тьм/i.test(t)) return `${HUD_ICON_DIR}/mod-night.webp`;
  if (/когитат|взлом|техн|ремонт|инфо|вокс/i.test(t)) return `${HUD_ICON_DIR}/mod-tech.webp`;

  return `${HUD_ICON_DIR}/mod-skills.webp`;
}

/**
 * Подбирает живописную 40k-иконку для корабельного орудия (макробатарея, лэнс, торпеды, нова, ангар).
 * Сохраняет пользовательский арт, если он не является стоковым SVG.
 */
export function resolveShipWeaponIcon(weaponOrType, { folderHint = "" } = {}) {
  const isObj = weaponOrType && typeof weaponOrType === "object";
  const raw = isObj ? String(weaponOrType.img || "").trim() : "";
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;

  const wType = String(
    isObj ? (weaponOrType.system?.weapon?.wType || weaponOrType.wType || "") : (weaponOrType || "")
  ).toLowerCase();

  if (wType === "lance") return `${HUD_ICON_DIR}/ship/ship-lance.webp`;
  if (wType === "nova") return `${HUD_ICON_DIR}/ship/ship-nova.webp`;
  if (wType === "torpedo") return `${HUD_ICON_DIR}/ship/ship-torpedo.webp`;
  if (wType === "bay") return `${HUD_ICON_DIR}/ship/ship-hangar.webp`;
  if (wType === "macrobattery") return `${HUD_ICON_DIR}/ship/ship-macrobattery.webp`;

  if (isObj) {
    const ctx = `${weaponOrType.name || ""} ${folderHint}`.toLowerCase();
    if (/ангар|пусков[а-яё]*\s+отсек|hangar|launch\s*bay/i.test(ctx)) return `${HUD_ICON_DIR}/ship/ship-hangar.webp`;
    if (/лэнс|lance/i.test(ctx)) return `${HUD_ICON_DIR}/ship/ship-lance.webp`;
    if (/(?:^|[\s(«"'-])нова(?=$|[\s),»"'.:-])|нова-?пушк|nova\s*cannon/i.test(ctx)) return `${HUD_ICON_DIR}/ship/ship-nova.webp`;
    if (/торпед|torpedo/i.test(ctx)) return `${HUD_ICON_DIR}/ship/ship-torpedo.webp`;
  }
  return `${HUD_ICON_DIR}/ship/ship-macrobattery.webp`;
}
