import { lightningFingers } from "../elite/chaos-rules.mjs";
// ════════════════════════════════════════════════════════════════════════
//  Разгрузки: размеры предметов, слоты, проверка вместимости и масштабирование
//  от Качества (Poor.Q / Comm.Q / Good.Q / Best.Q / Arts.Q — DoomBC Core).
//  Модель — слотовая: у разгрузки набор именованных слотов фикс-размера
//  (rig.slots / rig.magLocks) и/или контейнер-рюкзак. Качество динамически
//  меняет слоты, магнитные замки, удобство (Quick Draw), скрытность, скорость
//  движения и скидки веса Ношения, не разрушая базовые данные предмета.
//  Размещение хранится на акторе во флаге warhammer-dbc.stowage = { <itemId>: <location> },
//  где location:
//    "<slotId>"        — конкретный слот разгрузки,
//    "bp:<rigItemId>"  — в контейнере-рюкзаке.
// ════════════════════════════════════════════════════════════════════════

// Что можно разместить на разгрузке (броня носится, не стоуится; моды — часть оружия/брони).
export const STOWABLE_TYPES = ["weapon", "ammo", "gear", "tool", "drug", "forcefield"];

export const RIG_COMFORT_LABEL = {
  normal:      "Удобная",
  awkward:     "Неудобная",
  veryAwkward: "Очень неудобная"
};

export const RIG_COMFORT_HINT = {
  normal:      "",
  awkward:     "Неудобная: не даёт пользоваться Quick Draw.",
  veryAwkward: "Очень неудобная: не даёт Quick Draw и перемещаться в Ход снятия/укладки."
};

const COMFORT_ORDER = ["normal", "awkward", "veryAwkward"];

/** Типы брони со встроенной разгрузкой силовой брони (12 магнитных замков + пояс спереди). */
export const POWER_ARMOR_RIG_TYPES = Object.freeze(new Set(["power", "terminator", "exosuit", "drukhari"]));
const RE_POWER_HARNESS = /силов[а-яё]*\s+сбру|power\s+harness/i;

/** Конфигурация боковых пар переднего пояса силовой брони (2 кармана 1×1 ↔ кобура 2×1). */
export const PA_BELT_SIDE_MODES = Object.freeze({
  pockets: { key: "pockets", label: "2 кармана (1×1)" },
  holster: { key: "holster", label: "Кобура (2×1)" }
});

/** 12 встроенных магнитных замков стандартной силовой брони (DoomBC Core — «Разгрузка»). */
export const POWER_ARMOR_MAG_LOCKS = Object.freeze([
  { size: "4x1", count: 2, comfort: "normal",      idSuffix: "thigh",     note: "на бёдрах",                    zone: "mag" },
  { size: "3x1", count: 2, comfort: "normal",      idSuffix: "cuirass",   note: "на боках кирасы",              zone: "mag" },
  { size: "1x1", count: 2, comfort: "normal",      idSuffix: "forearm",   note: "на предплечьях · 1×1 или щит", zone: "mag", accept: "forearmShield" },
  { size: "4x1", count: 1, comfort: "awkward",     idSuffix: "backbelt",  note: "пояс сзади · неудобный",       zone: "mag" },
  { size: "2x1", count: 2, comfort: "awkward",     idSuffix: "shinfront", note: "голень спереди · неудобный",   zone: "mag" },
  { size: "2x1", count: 2, comfort: "veryAwkward", idSuffix: "shinback",  note: "голень сзади · оч. неудобный", zone: "mag" },
  { size: "5x3", count: 1, comfort: "veryAwkward", idSuffix: "packback",  note: "сзади ранца · оч. неудобный",  zone: "mag" }
]);

/** Является ли предмет силовой или друкхарской бронёй со встроенной разгрузкой (исключая «Силовую Сбрую»). */
export function isPowerArmorForRig(item) {
  if (!item || item.type !== "armor") return false;
  const at = String(item.system?.armorType || "").toLowerCase();
  if (!POWER_ARMOR_RIG_TYPES.has(at)) return false;
  if (RE_POWER_HARNESS.test(String(item.name || ""))) return false;
  return true;
}

/** Является ли предмет друкхарской бронёй со встроенной разгрузкой (+1 к удобности всех слотов, макс. Удобная). */
export function isDrukhariArmorForRig(item) {
  return Boolean(item && item.type === "armor" && String(item.system?.armorType || "").toLowerCase() === "drukhari");
}

function _paMagLockNote(baseNote, comfort) {
  const clean = String(baseNote || "").replace(/\s*·\s*(?:оч\.\s*)?неудобный$/i, "").trim();
  if (comfort === "veryAwkward") return `${clean} · оч. неудобный`;
  if (comfort === "awkward") return `${clean} · неудобный`;
  return clean;
}

/** Нормализует выбор боковых пар переднего пояса силовой брони. */
export function normalizePaBeltConfig(raw) {
  const src = (raw && typeof raw === "object") ? raw : {};
  return {
    left:  src.left  === "holster" ? "holster" : "pockets",
    right: src.right === "holster" ? "holster" : "pockets"
  };
}

function readPaBeltConfig(armorItem, actor) {
  const armorId = armorItem?.id ?? armorItem?._id;
  if (!armorId || !actor) return normalizePaBeltConfig(null);
  const all = typeof actor.getFlag === "function"
    ? actor.getFlag("warhammer-dbc", "paBeltConfig")
    : actor.flags?.["warhammer-dbc"]?.paBeltConfig;
  return normalizePaBeltConfig(all?.[armorId]);
}

// Размер по классу оружия (первоисточник, таблица размеров).
const WEAPON_SIZE = {
  pistol: "2x1", basic: "4x1", heavy: "5x2", launcher: "5x2",
  thrown: "2x1", melee: "4x1", stationary: "5x2"
};

/** Допустимые режимы двух боковых креплений Ремня (DoomBC Core). */
export const BELT_MOUNT_MODES = {
  holster: {
    key: "holster",
    label: "Кобура (2×1)",
    short: "Кобура",
    size: "2x1",
    accept: "holster",
    note: "кобура под пистолет / нож (2×1)"
  },
  sheath: {
    key: "sheath",
    label: "Ножны (нож / меч / дл. меч)",
    short: "Ножны",
    size: "5x1",
    accept: "swordSheath",
    note: "ножны под нож, меч или длинный меч"
  },
  loop: {
    key: "loop",
    label: "Петля (топор / молот / булава / кнут / баклер · неуд.)",
    short: "Петля",
    size: "4x1",
    accept: "meleeLoop",
    note: "неудобная петля: топор, крюк, молот, булава, кнут, баклер"
  }
};

const _propKeys = (sys) => new Set(
  (Array.isArray(sys?.weaponProps) ? sys.weaponProps : [])
    .map(p => String(typeof p === "string" ? p : p?.key || "").toLowerCase())
    .filter(Boolean)
);

const RE_KNIFE = /(?:^|[^а-яёa-z])(?:(?:пило|сило|лаз|моно|психо|боевой\s+|метательн[а-яё]*\s+)?нож(?:а|у|ом|е|и|ей|ик[а-яё]*)?|кинжал[а-яё]*|стилет[а-яё]*|мизерикорд[а-яё]*|кортик[а-яё]*|заточк[а-яё]*|крис(?:а|ом|ы)?|атам(?:а|ом|ы)?|штык[а-яё]*|танто|кукри|скальпел[а-яё]*|бритв[а-яё]*|кастет[а-яё]*|knife|knives|dagger|stiletto|misericorde|dirk|shiv|bayonet|athame|kris|chainknife|tanto|kukri|scalpel)(?=$|[^а-яёa-z])/i;
const RE_LONGSWORD = /(?:длинн[а-яё]*\s+(?:[а-яё]+\s+)?меч|полуторн[а-яё]*\s+меч|long\s*sword|bastard\s*sword)/i;
const RE_TWOHAND_NAME = /(?:двуруч|двухруч|greatsword|great\s*(?:weapon|axe|hammer|blade|sword)|eviscerator|эвисцератор|клеймор|claymore|эспадон|алебард|halberd|глеф|glaive|нагинат|копь[ёе]|spear|пик[аи](?=$|[^а-яё])|pike\b|посох|staff\b|молот\s+грома|thunder\s*hammer|коса(?=$|[^а-яё])|scythe\b|двуручн)/i;
const RE_SWORD_BLADE = /(?:(?:пило|сило|психо|энерго|моно)?меч[а-яё]*|гладиус|gladius|сабл[яией]|шпаг[аиу]|рапир[аиу]|катан[аиу]|фальчион|палаш|шашк[аиу]|ятаган|кхопеш|мачете|sword|sabre|saber|rapier|katana|falchion|machete|scimitar|wakizashi|вакидзаси|клинок|blade)/i;
const RE_LOOP_MELEE = /(?:(?:пило|сило|психо|боевой\s+)?топор[а-яё]*|секир[а-яё]*|томагавк|крюк[а-яё]*|молот[а-яё]*|кувалд[а-яё]*|булав[а-яё]*|палиц[а-яё]*|дубин[а-яё]*|маул|крозиус|цеп(?:а|ом|ы)?(?=$|[^а-яё])|кнут[а-яё]*|плет[ьия]|хлыст[а-яё]*|бич(?:а|ом|и)?(?=$|[^а-яё])|лопат[а-яё]*|шанцев[а-яё]*|кирк[аиу]|axe\b|hatchet|tomahawk|hook\b|hammer|maul\b|mace\b|club\b|crozius|flail|whip|lash|scourge|entrenching|pick\b)/i;
const RE_BUCKLER = /(?:баклер|тарг(?=$|[^а-яё])|кулачн[а-яё]*\s+щит|buckler|targe\b)/i;
const RE_SHIELD_WEAPON = /(?:щит(?=$|[^а-яё])|павез|павиз|баклер|тарг(?=$|[^а-яё])|shield|pavise|buckler|targe\b)/i;
const RE_BOMB = /(?:бомб|мельта[- ]?бомб|крак[- ]?бомб|демо[- ]?заряд|подрывн[а-яё]*\s+заряд|мина(?=$|[^а-яё])|фугас|\bbomb\b|demo\s*charge|satchel|mine\b)/i;
const RE_GRENADE = /(?:гранат|grenade|дымов[а-яё]*|оглушающ[а-яё]*|осколочн[а-яё]*|светошум|фосфекс|газов[а-яё]*\s+гранат|солярн[а-яё]*|эми[- ]?гранат)/i;
const RE_COMPACT_BASIC = /(?:компакт|compact|обрез|sawn[- ]?off|пистолет[- ]?пулем[ёе]т|\bsmg\b|машин[- ]?пистол|machine\s*pistol|автопистолет)/i;
const RE_CARBINE = /(?:карабин|осколкарабин|лазкарабин|болткарабин|carbine)/i;
const RE_LONG_RIFLE = /(?:длинн[а-яё]*\s+(?:лаз|винт|руж)|длиннолаз|long[- ]?las|long\s*rifle|снайпер|sniper|игольн[а-яё]*\s+винт|needle\s*rifle|рельсотрон|rail\s*rifle|антиматер|охотнич[а-яё]*\s+ружь)/i;
const RE_GLADIUS_3X1 = /(?:гладиус|gladius|коротк[а-яё]*\s+меч|short\s*sword|вакидзаси|wakizashi)/i;

/** Классифицирует оружие для разгрузки и креплений Ремня (DoomBC Core). */
export function classifyWeaponForRig(item) {
  if (item?.type !== "weapon") return { kind: "other", isTwoHanded: false, isLongsword: false, isKnife: false, isSword: false, isLoopMelee: false, isBuckler: false, isShield: false };
  const s = item.system || {};
  const cls = String(s.weaponClass || "").toLowerCase();
  const nm = String(item.name || "");
  const grips = String(s.grips || "").toLowerCase();
  const props = _propKeys(s);
  const isLongsword = RE_LONGSWORD.test(nm);
  const onlyTwoHandGrip = /(?:^|[^1])2[рh]\b/i.test(grips) && !/1[рh]\b/i.test(grips);
  const isTwoHanded = !isLongsword && (onlyTwoHandGrip || RE_TWOHAND_NAME.test(nm) || (cls === "melee" && props.has("unwieldy") && /двуруч|great|тяж/i.test(nm)));
  const isBuckler = RE_BUCKLER.test(nm) || /баклер|тарг|buckler|targe/i.test(String(s.shieldForm || ""));
  const isShield = isBuckler || Number(s.shieldAP) > 0 || Boolean(s.shieldForm) || (cls === "melee" && RE_SHIELD_WEAPON.test(nm));
  const isKnife = (cls === "melee" || cls === "thrown") && !isTwoHanded && !isShield && RE_KNIFE.test(nm);
  const isSword = cls === "melee" && !isTwoHanded && !isShield && (isLongsword || RE_SWORD_BLADE.test(nm));
  const isLoopMelee = cls === "melee" && !isTwoHanded && (isBuckler || (!isShield && RE_LOOP_MELEE.test(nm)));
  return { kind: cls, isTwoHanded, isLongsword, isKnife, isSword, isLoopMelee, isBuckler, isShield };
}

function inferWeaponSize(item) {
  const s = item?.system || {};
  const cls = String(s.weaponClass || "").toLowerCase();
  const nm = String(item?.name || "");
  const props = _propKeys(s);
  const info = classifyWeaponForRig(item);

  if (info.isShield) return "3x3";
  if (cls === "pistol") return "2x1";
  if (cls === "thrown") {
    if (RE_BOMB.test(nm)) return "2x1";
    if (s.weaponType === "grenade" || RE_GRENADE.test(nm)) return "1x1";
    return "2x1";
  }
  if (cls === "basic") {
    if (props.has("compact") || RE_COMPACT_BASIC.test(nm)) return "2x1";
    if (RE_LONG_RIFLE.test(nm)) return "5x1";
    if (props.has("carbine") || RE_CARBINE.test(nm)) return "3x1";
    return "4x1";
  }
  if (cls === "melee") {
    if (info.isLongsword || info.isTwoHanded) return "5x1";
    if (info.isKnife) return "2x1";
    if (RE_GLADIUS_3X1.test(nm) || info.isLoopMelee) return "3x1";
    return "4x1";
  }
  if (cls === "heavy" || cls === "launcher" || cls === "stationary") return "5x2";
  return WEAPON_SIZE[cls] || "4x1";
}

function inferAmmoSize(item) {
  const s = item?.system || {};
  const nm = String(item?.name || "");
  if (s.ammoCategory === "missiles" || /ракет|missile|rocket/i.test(nm)) return "3x1";
  if (/тяж[ёе]л[а-яё]*\s+(?:магаз|лент|короб|батаре|болт|оруж)|heavy\s+(?:mag|belt|box|ammo|bolter|stubber|flamer)|лент[аы]\s+патрон|топливн[а-яё]*\s+бак/i.test(nm)) {
    return "2x1";
  }
  return "1x1";
}

const RE_AMMO_PACK = /ранец\s+с\s+боеприпас|ранцев[а-яё]*\s+питани|ammo\s*pack|backpack\s+ammo/i;
const RE_PACK_4X3 = /jump\s*pack|прыжков[а-яё]*\s+ранец|\bbackpack\b|рюкзак|vox\s*caster|вокс[- ]?кастер|missile\s*rack|ракетн[а-яё]*\s+ранец|gravchute|гравишют/i;
const RE_KIT_3X1 = /аптечк|medikit|набор\s+инструмент|tool\s*kit|multikey|комби[- ]?тул|ремонтн[а-яё]*\s+набор/i;

function inferGearOrToolSize(item) {
  const s = item?.system || {};
  const nm = String(item?.name || "");
  if (RE_AMMO_PACK.test(nm)) return "5x3";
  if (RE_PACK_4X3.test(nm)) return "4x3";
  if ((item?.type === "tool" && s.toolCategory === "kits") || RE_KIT_3X1.test(nm)) return "3x1";
  return "1x1";
}

// «Отпечаток» предмета "WxH". У снаряжения/инструментов — своё поле itemSize;
// иначе выводим по каноничной таблице размеров DoomBC.
export function itemSizeStr(item) {
  const s = item?.system || {};
  if (s.itemSize) return String(s.itemSize).toLowerCase().replace(/\s/g, "");
  switch (item?.type) {
    case "weapon":     return inferWeaponSize(item);
    case "ammo":       return inferAmmoSize(item);
    case "forcefield": return "3x3";
    case "gear":
    case "tool":       return inferGearOrToolSize(item);
    default:           return "1x1"; // drug без явного размера
  }
}

export function parseSize(str) {
  const m = String(str || "1x1").toLowerCase().match(/(\d+)\s*[x×]\s*(\d+)/);
  return m ? { w: +m[1], h: +m[2] } : { w: 1, h: 1 };
}

// Помещается ли предмет в слот (учитываем поворот на 90°).
export function fits(itemSize, slotSize) {
  const i = parseSize(itemSize), s = parseSize(slotSize);
  return (i.w <= s.w && i.h <= s.h) || (i.h <= s.w && i.w <= s.h);
}

/**
 * Проверяет, помещается ли конкретный предмет в слот разгрузки с учётом
 * особых правил креплений Ремня (ножны под нож/меч/длинный меч, петля под
 * одноручное топор/крюк/молот/булаву/кнут/баклер, магнитные замки Good/Best).
 */
export function itemFitsSlot(item, slot) {
  if (!item || !slot) return false;
  const accept = slot.accept || "";
  if (accept === "swordSheath") {
    if (item.type !== "weapon") return false;
    const info = classifyWeaponForRig(item);
    return !info.isTwoHanded && !info.isShield && (info.isKnife || info.isSword || info.isLongsword);
  }
  if (accept === "meleeLoop") {
    if (item.type !== "weapon") return false;
    const info = classifyWeaponForRig(item);
    return !info.isTwoHanded && info.isLoopMelee;
  }
  if (accept === "beltMag") {
    if (fits(itemSizeStr(item), slot.size || "2x1")) return true;
    if (item.type !== "weapon") return false;
    const info = classifyWeaponForRig(item);
    // Good.Q / Best.Q Ремень: магнитный замок 2×1, одноручное рукопашное или длинный меч.
    return info.kind === "melee" && (!info.isTwoHanded || info.isLongsword) && (!info.isShield || info.isBuckler);
  }
  if (accept === "forearmShield") {
    if (fits(itemSizeStr(item), slot.size || "1x1")) return true;
    if (item.type === "weapon") return classifyWeaponForRig(item).isShield;
    if (item.type === "gear" && RE_SHIELD_WEAPON.test(String(item.name || ""))) return true;
    return false;
  }
  return fits(itemSizeStr(item), slot.size);
}

/** Нормализует конфигурацию двух боковых креплений Ремня (по умолчанию 2 кобуры). */
export function normalizeBeltMounts(raw) {
  const valid = new Set(Object.keys(BELT_MOUNT_MODES));
  const arr = Array.isArray(raw) ? raw : [];
  return [0, 1].map(i => (valid.has(arr[i]) ? arr[i] : "holster"));
}

function normRigQuality(q) {
  const k = String(q || "common").toLowerCase();
  if (k === "poor" || k === "common" || k === "good" || k === "best" || k === "artisan") return k;
  return "common";
}

function shiftComfort(comfort, delta) {
  const idx = COMFORT_ORDER.indexOf(comfort);
  const base = idx >= 0 ? idx : 0;
  return COMFORT_ORDER[Math.max(0, Math.min(COMFORT_ORDER.length - 1, base + delta))];
}

function cloneSlotList(arr = [], fallbackComfort = "") {
  return (Array.isArray(arr) ? arr : [])
    .filter(e => e && e.size && (Number(e.count) || 1) > 0)
    .map(e => ({
      size: String(e.size),
      count: Math.max(1, Math.floor(Number(e.count) || 1)),
      note: String(e.note || ""),
      ...(e.comfort ? { comfort: e.comfort } : (fallbackComfort ? { comfort: fallbackComfort } : {}))
    }));
}

/** Определяет каноничный тип разгрузки DoomBC по имени предмета. */
export function detectRigKind(rigItem) {
  if (isPowerArmorForRig(rigItem)) return "powerArmor";
  const name = String(rigItem?.name || "");
  if (!name) return "custom";
  if (RE_AMMO_PACK.test(name)) return "ammoPack";
  if (/frostfather|пояс\s+морозного\s+отца/i.test(name)) return "frostfatherBelt";
  if (/missile\s*rack|ракетн[а-яё]*\s+ранец/i.test(name)) return "missileRack";
  if (/back\s*sheath|заплечн[а-яё]*\s+ножн/i.test(name)) return "backSheath";
  if (/boot\s*holster|кобур[а-яё]*\s+в\s+сапог/i.test(name)) return "bootHolster";
  if (/concealed\s*holster|скрыт[а-яё]*\s+кобур/i.test(name)) return "concealedHolster";
  if (/hip\s*holster|набедренн[а-яё]*\s+кобур/i.test(name)) return "hipHolster";
  if (/helmet\s*hook|крюк\s+для\s+шлем/i.test(name)) return "helmetHook";
  if (/\bejector\b|выбрасывател/i.test(name)) return "ejector";
  if (/\bbandolier\b|бандольер/i.test(name)) return "bandolier";
  if ((/\bbackpack\b|рюкзак/i.test(name)) && !/chirurgeon|хирургеон|хор|choir|jump|прыжков|grav|грави|vox|вокс/i.test(name)) {
    return "backpack";
  }
  if ((/\bbelt\b|(?:^|[\s/])ремень(?=$|[\s/(])|(?:^|[\s/])пояс(?=$|[\s/(])/i.test(name))
      && !/flip\s*belt|кувырк|прыгун|ammo\s*belt|лент/i.test(name)) {
    return "belt";
  }
  return "custom";
}

function isNonCargoBackDevice(rigItem) {
  const name = String(rigItem?.name || "");
  return /jump\s*pack|прыжков|gravchute|гравишют|vox\s*caster|вокс\s*кастер|chirurgeon|хирургеон|nightmare\s*choir|кошмарн[а-яё]*\s+хор/i.test(name);
}

/**
 * Единый движок расчёта разгрузки с учётом Качества (DoomBC Core).
 * Никогда не мутирует исходный предмет — вычисляет актуальные слоты, магнитные замки,
 * удобство, варианты компоновки и автоматические эффекты веса/движения.
 */
export function resolveRigProfile(rigItem, actor = null) {
  const sys = rigItem?.system || {};
  const r = sys.rig || {};
  const quality = normRigQuality(sys.quality);
  const tier = quality === "artisan" ? "best" : quality;
  const kind = detectRigKind(rigItem);
  const rawVariant = String(r.variant || "").trim();
  const baseComfort = COMFORT_ORDER.includes(r.comfort) ? r.comfort : "normal";
  const backSlot = !!r.backSlot;
  const baseSlots = cloneSlotList(r.slots);
  const baseMagLocks = cloneSlotList(r.magLocks);
  const qe = sys.qualityEffects || {};
  const customQualityText = String(qe[tier] || "").trim();

  let comfort = baseComfort;
  let drawComfort = null;
  let storeComfort = null;
  let container = false;
  let slots = baseSlots;
  let magLocks = baseMagLocks;
  let variants = null;
  let variant = "";
  let noRun = false;
  let loadedSpeedDrop = false;
  let containerWeightDiscount = 0;
  let ignoreRigAndContentsWeight = false;
  let multiActionPair = false;
  let stealthMod = null;
  let qualityIgnored = false;
  let qualitySummary = "";
  const qualityBadges = [];
  let isPowerArmorRig = false;
  let isDrukhariRig = false;
  let paBeltConfig = null;

  const isLegion = actor?.system?.race === "astartes"
    || /легион|legion|астартес|astartes/i.test(String(rigItem?.name || ""));

  switch (kind) {
    case "powerArmor": {
      isPowerArmorRig = true;
      isDrukhariRig = isDrukhariArmorForRig(rigItem);
      qualityIgnored = true;
      comfort = "normal";
      paBeltConfig = readPaBeltConfig(rigItem, actor);
      const beltSlots = [];
      if (paBeltConfig.left === "holster") {
        beltSlots.push({ size: "2x1", count: 1, comfort: "normal", idPrefix: "flh", note: "пояс спереди · лево (кобура)", zone: "belt", paBeltSide: "left" });
      } else {
        beltSlots.push({ size: "1x1", count: 2, comfort: "normal", idPrefix: "fl", note: "пояс спереди · лево (карман)", zone: "belt", paBeltSide: "left" });
      }
      beltSlots.push({ size: "1x1", count: 4, comfort: "normal", idPrefix: "fc", note: "пояс спереди · карман", zone: "belt" });
      if (paBeltConfig.right === "holster") {
        beltSlots.push({ size: "2x1", count: 1, comfort: "normal", idPrefix: "frh", note: "пояс спереди · право (кобура)", zone: "belt", paBeltSide: "right" });
      } else {
        beltSlots.push({ size: "1x1", count: 2, comfort: "normal", idPrefix: "fr", note: "пояс спереди · право (карман)", zone: "belt", paBeltSide: "right" });
      }
      slots = beltSlots;
      magLocks = POWER_ARMOR_MAG_LOCKS.map(e => {
        const effComfort = isDrukhariRig ? shiftComfort(e.comfort, -1) : e.comfort;
        return {
          ...e,
          comfort: effComfort,
          note: isDrukhariRig ? _paMagLockNote(e.note, effComfort) : e.note,
          idPrefix: e.idSuffix
        };
      });
      const pocketsCount = (paBeltConfig.left === "pockets" ? 2 : 0) + 4 + (paBeltConfig.right === "pockets" ? 2 : 0);
      const holstersCount = (paBeltConfig.left === "holster" ? 1 : 0) + (paBeltConfig.right === "holster" ? 1 : 0);
      const beltLabel = holstersCount > 0
        ? `Пояс: ${pocketsCount} карм. + ${holstersCount} коб. 2×1`
        : "Пояс: 8 карманов 1×1";
      qualitySummary = isDrukhariRig
        ? "Встроенная разгрузка друкхарской брони: 12 магнитных замков (предплечья держат щит 3×3) + пояс спереди — как у силовой брони, но удобность всех слотов повышена на +1 (макс. Удобная)."
        : "Встроенная разгрузка силовой брони: 12 магнитных замков (предплечья держат щит 3×3) + пояс спереди (крайние пары карманов заменяются на кобуры 2×1).";
      qualityBadges.push(
        { label: "12 маг. замков", tone: "mag" },
        ...(isDrukhariRig ? [{ label: "Удобность +1 (Друкхари)", tone: "ok" }] : []),
        { label: beltLabel, tone: "ok" },
        { label: "Предплечья: 1×1 или щит", tone: "info" }
      );
      break;
    }

    case "ammoPack": {
      comfort = "normal";
      slots = baseSlots;
      magLocks = baseMagLocks.length
        ? baseMagLocks
        : [{ size: "5x2", count: 1, comfort: "normal", note: "собственный маг. замок ранца (тяж. оружие)" }];
      qualityBadges.push({ label: "Собств. маг. замок 5×2", tone: "mag" });
      break;
    }

    case "backpack": {
      container = true;
      comfort = "normal";
      slots = [];
      magLocks = [];
      if (tier === "poor") {
        noRun = true;
        qualitySummary = "Низкое: не позволяет совершать Бег.";
        qualityBadges.push({ label: "Без Бега", tone: "warn" });
      } else if (tier === "good") {
        containerWeightDiscount = 20;
        qualitySummary = "Хорошее: жёсткий каркас (−20 кг содержимого в весе Ношения; защищает от ударов/падения).";
        qualityBadges.push({ label: "−20 кг в Ношении", tone: "ok" }, { label: "Жёсткий каркас", tone: "info" });
      } else if (tier === "best") {
        containerWeightDiscount = 20;
        magLocks = [
          { size: "3x3", count: 1, note: "сзади · оч. неудобный", comfort: "veryAwkward" },
          { size: "5x1", count: 2, note: "на боку · неудобный", comfort: "awkward" },
          { size: "3x1", count: 1, note: "под ранцем · неудобный", comfort: "awkward" }
        ];
        qualitySummary = "Высшее: −20 кг содержимого в весе Ношения + 4 магнитных замка (3×3 сзади, 5×1 ×2 на боках, 3×1 под ранцем).";
        qualityBadges.push(
          { label: "−20 кг в Ношении", tone: "ok" },
          { label: "4 маг. замка", tone: "mag" },
          { label: "Жёсткий каркас", tone: "info" }
        );
      }
      break;
    }

    case "bandolier": {
      if (tier === "poor") {
        comfort = "awkward";
        slots = [{ size: "1x1", count: 4, note: "спереди" }];
        magLocks = [];
        qualitySummary = "Низкое: считается неудобным (без Quick Draw).";
        qualityBadges.push({ label: "Неудобный", tone: "warn" });
      } else if (tier === "common") {
        comfort = "normal";
        slots = [{ size: "1x1", count: 4, note: "спереди" }];
        magLocks = [];
      } else {
        comfort = "normal";
        variants = [
          { key: "mag2",    label: "2 маг. замка 2×1" },
          { key: "hybrid",  label: "2 кармана 1×1 + 1 замок 2×1" },
          { key: "pockets", label: "4 кармана 1×1" }
        ];
        variant = variants.some(v => v.key === rawVariant) ? rawVariant : "mag2";
        if (variant === "hybrid") {
          slots = [{ size: "1x1", count: 2, note: "спереди" }];
          magLocks = [{ size: "2x1", count: 1, note: "спереди · маг. замок" }];
        } else if (variant === "pockets") {
          slots = [{ size: "1x1", count: 4, note: "спереди" }];
          magLocks = [];
        } else {
          slots = [];
          magLocks = [{ size: "2x1", count: 2, note: "спереди · маг. замки" }];
        }
        qualityBadges.push({ label: variant === "pockets" ? "4 кармана 1×1" : (variant === "hybrid" ? "2×(1×1) + 1 замок" : "2 маг. замка 2×1"), tone: variant === "pockets" ? "info" : "mag" });
        if (tier === "best") {
          multiActionPair = true;
          qualitySummary = "Высшее: замена карманов на маг. замки 2×1; взятие/складывание двух предметов с бандольера считается как одно.";
          qualityBadges.push({ label: "2 предмета = 1 действие", tone: "ok" });
        } else {
          qualitySummary = "Хорошее: заменяет все карманы двумя магнитными замками 2×1 (или два кармана одним замком 2×1).";
        }
      }
      break;
    }

    case "belt": {
      comfort = "normal";
      const beltMounts = normalizeBeltMounts(r.beltMounts);
      const makeBeltSideSlots = (isPoor) => beltMounts.map((modeKey, idx) => {
        const def = BELT_MOUNT_MODES[modeKey] || BELT_MOUNT_MODES.holster;
        const slComfort = modeKey === "loop"
          ? (isPoor ? "veryAwkward" : "awkward")
          : (isPoor ? "awkward" : "normal");
        const poorSuffix = isPoor ? (modeKey === "loop" ? " · оч. неуд." : " · неуд.") : "";
        return {
          size: def.size,
          count: 1,
          idSuffix: `1:${idx}`,
          accept: def.accept,
          beltMountIndex: idx,
          beltMountMode: modeKey,
          note: `${def.note}${poorSuffix}`,
          comfort: slComfort
        };
      });
      if (tier === "poor") {
        slots = [
          { size: "1x1", count: 4, note: "спереди", comfort: "normal" },
          ...makeBeltSideSlots(true)
        ];
        magLocks = [];
        qualitySummary = "Низкое: кобуры и ножны на поясе считаются неудобными (без Quick Draw), петли — очень неудобными.";
        qualityBadges.push({ label: "Кобуры и ножны неудобные", tone: "warn" });
      } else if (tier === "common") {
        slots = [
          { size: "1x1", count: 4, note: "спереди", comfort: "normal" },
          ...makeBeltSideSlots(false)
        ];
        magLocks = [];
      } else {
        variants = [
          { key: "mag",      label: "4 кармана + 2 маг. замка 2×1 (одноручн. / дл. меч)" },
          { key: "holsters", label: "4 кармана + 2 кобуры / ножны / петли" }
        ];
        variant = variants.some(v => v.key === rawVariant) ? rawVariant : "mag";
        slots = [{ size: "1x1", count: 4, note: "спереди", comfort: "normal" }];
        if (variant === "holsters") {
          slots.push(...makeBeltSideSlots(false));
          magLocks = [];
        } else {
          magLocks = [{ size: "2x1", count: 2, accept: "beltMag", note: "2×1, одноручн. рукопашное или длинный меч" }];
          qualityBadges.push({ label: "2 маг. замка (2×1 / меч)", tone: "mag" });
        }
        if (tier === "best") {
          multiActionPair = true;
          qualitySummary = "Высшее: кобуры заменены на маг. замки 2×1 (одноручное рукопашное или длинный меч); взятие/складывание двух предметов с замков считается как одно.";
          qualityBadges.push({ label: "2 с замков = 1 действие", tone: "ok" });
        } else {
          qualitySummary = "Хорошее: заменяет кобуры двумя магнитными замками 2×1 (одноручное рукопашное или длинный меч).";
        }
      }
      break;
    }

    case "backSheath": {
      if (tier === "poor") {
        comfort = "veryAwkward";
        loadedSpeedDrop = true;
        slots = [{ size: "5x1", count: 1, note: "двуручное рукопашное" }];
        magLocks = [];
        qualitySummary = "Низкое: со сложенным оружием скорость Бега → Натиск, Натиск → Полное Движение.";
        qualityBadges.push({ label: "С оружием: Бег→Натиск, Натиск→Ход", tone: "warn" });
      } else if (tier === "common") {
        comfort = "veryAwkward";
        slots = [{ size: "5x1", count: 1, note: "двуручное рукопашное" }];
        magLocks = [];
      } else if (tier === "good") {
        comfort = "awkward";
        slots = [{ size: "5x1", count: 1, note: "двуручное рукопашное" }];
        magLocks = [];
        qualitySummary = "Хорошее: считается неудобной (вместо очень неудобной).";
        qualityBadges.push({ label: "Неудобная (лучше)", tone: "ok" });
      } else {
        comfort = "awkward";
        drawComfort = "awkward";
        storeComfort = "normal";
        slots = [];
        magLocks = [{ size: "5x1", count: 1, note: "двуручн. · неуд. взять / удобн. сложить", comfort: "awkward" }];
        qualitySummary = "Высшее: магнитный замок 5×1 — неудобный для Взятия, удобный для Складывания.";
        qualityBadges.push({ label: "Маг. замок 5×1", tone: "mag" }, { label: "Складывание удобно ✓", tone: "ok" });
      }
      break;
    }

    case "bootHolster": {
      slots = [{ size: "2x1", count: 1, note: "пистолет ≤1.5кг / нож" }];
      magLocks = [];
      if (tier === "poor") {
        comfort = "veryAwkward";
        stealthMod = -10;
        qualitySummary = "Низкое: штраф на обнаружение уменьшен до Awareness −10.";
        qualityBadges.push({ label: "Скрытность −10", tone: "warn" });
      } else if (tier === "common") {
        comfort = "veryAwkward";
        stealthMod = -30;
        qualityBadges.push({ label: "Awareness −30", tone: "info" });
      } else if (tier === "good") {
        comfort = "awkward";
        stealthMod = -30;
        qualitySummary = "Хорошее: считается неудобной (вместо очень неудобной).";
        qualityBadges.push({ label: "Неудобная (лучше)", tone: "ok" }, { label: "Awareness −30", tone: "info" });
      } else {
        comfort = "normal";
        drawComfort = "normal";
        storeComfort = "awkward";
        stealthMod = -30;
        qualitySummary = "Высшее: пружина выбрасывает оружие вверх движением ноги — удобная для Взятия (Quick Draw ✓).";
        qualityBadges.push({ label: "Пружина: удобн. Взятие ✓", tone: "ok" }, { label: "Awareness −30", tone: "info" });
      }
      break;
    }

    case "concealedHolster": {
      slots = [{ size: "2x1", count: 1, note: "пистолет ≤1.5кг / нож" }];
      magLocks = [];
      if (tier === "poor") {
        comfort = "veryAwkward";
        stealthMod = -30;
        qualitySummary = "Низкое: считается очень неудобной.";
        qualityBadges.push({ label: "Очень неудобная", tone: "warn" }, { label: "Awareness −30", tone: "info" });
      } else if (tier === "common") {
        comfort = "awkward";
        stealthMod = -30;
        qualityBadges.push({ label: "Awareness −30", tone: "info" });
      } else if (tier === "good") {
        comfort = "normal";
        stealthMod = -30;
        qualitySummary = "Хорошее: считается удобной (Quick Draw ✓).";
        qualityBadges.push({ label: "Удобная ✓", tone: "ok" }, { label: "Awareness −30", tone: "info" });
      } else {
        comfort = "normal";
        stealthMod = -60;
        qualitySummary = "Высшее: удобная; встраивается в нагрудник Жёсткой брони (без одежды поверх), обнаружение Awareness −60.";
        qualityBadges.push({ label: "Удобная ✓", tone: "ok" }, { label: "В жёсткую броню · Awareness −60", tone: "mag" });
      }
      break;
    }

    case "hipHolster": {
      if (tier === "poor") {
        comfort = "awkward";
        slots = [{ size: "2x1", count: 1, note: "пистолет/компакт-винтовка/нож/гладиус" }];
        magLocks = [];
        qualitySummary = "Низкое: считается неудобной (без Quick Draw).";
        qualityBadges.push({ label: "Неудобная", tone: "warn" });
      } else if (tier === "common") {
        comfort = "normal";
        slots = [{ size: "2x1", count: 1, note: "пистолет/компакт-винтовка/нож/гладиус" }];
        magLocks = [];
      } else if (tier === "good") {
        comfort = "normal";
        slots = [];
        magLocks = [{ size: "2x1", count: 1, note: "пистолет/компакт-винтовка/нож/гладиус" }];
        qualitySummary = "Хорошее: заменяется магнитным замком 2×1.";
        qualityBadges.push({ label: "Маг. замок 2×1", tone: "mag" });
      } else {
        comfort = "normal";
        slots = [];
        magLocks = [{ size: "2x1", count: 1, note: "пистолет/компакт-винтовка/нож/гладиус" }];
        multiActionPair = true;
        qualitySummary = "Высшее: магнитный замок 2×1; взятие/складывание двух предметов с замков считается как одно.";
        qualityBadges.push({ label: "Маг. замок 2×1", tone: "mag" }, { label: "2 предмета = 1 действие", tone: "ok" });
      }
      break;
    }

    case "helmetHook": {
      comfort = "normal";
      qualityIgnored = true;
      slots = [{ size: "3x3", count: 1, note: "шлем" }];
      magLocks = [];
      if (tier !== "common") {
        qualitySummary = "Не получает механических эффектов от Качества — только внешний вид.";
        qualityBadges.push({ label: "Качество: только внешний вид", tone: "info" });
      }
      break;
    }

    case "missileRack": {
      comfort = "normal";
      const count = tier === "best" ? (isLegion ? 20 : 10) : (isLegion ? 14 : 7);
      slots = [{ size: "3x1", count, note: isLegion ? "ракеты (Легион)" : "ракеты" }];
      magLocks = [];
      if (tier === "poor") {
        qualitySummary = "Низкое: при попадании в торс с задней арки 90° случайная ракета детонирует в носителя.";
        qualityBadges.push({ label: "⚠ Детонация сзади (90°)", tone: "warn" });
      } else if (tier === "common") {
        qualityBadges.push({ label: "Только без перемещения", tone: "info" });
      } else if (tier === "good") {
        qualitySummary = "Хорошее: может использоваться на ходу.";
        qualityBadges.push({ label: "Можно на ходу ✓", tone: "ok" });
      } else {
        ignoreRigAndContentsWeight = true;
        qualitySummary = `Высшее: на ходу, вместимость ${count} ракет, микро-репульсоры (вес ранца и ракет не учитывается в Ношении).`;
        qualityBadges.push(
          { label: `${count} ракет`, tone: "mag" },
          { label: "На ходу ✓", tone: "ok" },
          { label: "0 кг в Ношении", tone: "ok" }
        );
      }
      break;
    }

    case "ejector": {
      slots = [{ size: "2x1", count: 1, note: "компакт-пистолет / нож" }];
      magLocks = [];
      drawComfort = "normal";
      if (tier === "poor") {
        comfort = "veryAwkward";
        storeComfort = "veryAwkward";
        qualitySummary = "Низкое: при выхватывании — тест A+30 или выронить оружие. Складывание очень неудобное.";
        qualityBadges.push({ label: "Выхват: A+30 или выронить", tone: "warn" });
      } else if (tier === "common") {
        comfort = "veryAwkward";
        storeComfort = "veryAwkward";
        qualityBadges.push({ label: "Выхват: свободн. · Складыв.: оч. неуд.", tone: "info" });
      } else if (tier === "good") {
        comfort = "normal";
        storeComfort = "normal";
        qualitySummary = "Хорошее: механизм втягивает оружие — удобен и для Складывания.";
        qualityBadges.push({ label: "Удобн. Складывание ✓", tone: "ok" });
      } else {
        comfort = "normal";
        storeComfort = "normal";
        qualitySummary = "Высшее: удобен для Складывания; запасной магазин ускоряет перезарядку пистолета вдвое (окр.▼).";
        qualityBadges.push({ label: "Удобн. Складывание ✓", tone: "ok" }, { label: "Перезарядка ×½", tone: "mag" });
      }
      break;
    }

    case "frostfatherBelt": {
      comfort = "normal";
      magLocks = [];
      if (tier === "poor") {
        slots = [
          { size: "4x1", count: 2, note: "связанные ножны/петли" },
          { size: "4x1", count: 2, note: "обычные (без связи)" }
        ];
        qualitySummary = "Низкое: мистически связывается только с 2 ножнами/петлями.";
        qualityBadges.push({ label: "Связь: 2 из 4 слотов", tone: "warn" });
      } else if (tier === "good") {
        slots = [{ size: "4x1", count: 4, note: "ножны/петли или колчан" }];
        qualitySummary = "Хорошее: можно намеренно подавить возвращение снарядов/оружия.";
        qualityBadges.push({ label: "Подавление возврата ✓", tone: "ok" });
      } else if (tier === "best") {
        slots = [{ size: "4x1", count: 4, note: "ножны/петли или колчан" }];
        qualitySummary = "Высшее: можно подавить возврат; за полудействие вернуть оружие/снаряд из чужих рук.";
        qualityBadges.push({ label: "Возврат из чужих рук (½ д.)", tone: "mag" });
      } else {
        slots = [{ size: "4x1", count: 4, note: "ножны/петли или колчан" }];
      }
      break;
    }

    default: {
      // Кастомная разгрузка или заплечный гаджет (Jump Pack, Gravchute, Vox Caster и т.д.).
      container = !isNonCargoBackDevice(rigItem)
        && (r.container === true || (backSlot && !baseSlots.length && !baseMagLocks.length && sys.gearCategory === "rig"));
      if (sys.gearCategory === "rig" && (baseSlots.length || baseMagLocks.length)) {
        if (tier === "poor") comfort = shiftComfort(baseComfort, +1);
        else if (tier === "good") comfort = shiftComfort(baseComfort, -1);
        else if (tier === "best") comfort = "normal";
      }
      if (customQualityText) {
        qualitySummary = customQualityText;
        qualityBadges.push({ label: tier === "poor" ? "Низкое кач." : tier === "good" ? "Хорошее кач." : "Высшее кач.", tone: tier === "poor" ? "warn" : "ok" });
      } else if (comfort !== baseComfort) {
        qualitySummary = `Качество изменяет удобство: ${RIG_COMFORT_LABEL[baseComfort]} → ${RIG_COMFORT_LABEL[comfort]}.`;
        qualityBadges.push({ label: RIG_COMFORT_LABEL[comfort], tone: tier === "poor" ? "warn" : "ok" });
      }
      break;
    }
  }

  const effDrawComfort = drawComfort || comfort;
  const effStoreComfort = storeComfort || comfort;
  const canQuickDraw = effDrawComfort === "normal";

  return {
    kind,
    quality,
    effectiveTier: tier,
    comfort,
    drawComfort: effDrawComfort,
    storeComfort: effStoreComfort,
    canQuickDraw,
    backSlot,
    container,
    slots,
    magLocks,
    variants,
    variant,
    noRun,
    loadedSpeedDrop,
    containerWeightDiscount,
    ignoreRigAndContentsWeight,
    multiActionPair,
    stealthMod,
    qualityIgnored,
    qualitySummary,
    qualityBadges,
    isPowerArmorRig,
    isDrukhariRig,
    paBeltConfig
  };
}

// Разворачивает конфиг разгрузки (с учётом Качества) в плоский список слотов с уникальными id.
export function expandSlots(rigItem, actor = null) {
  const prof = resolveRigProfile(rigItem, actor);
  const rigKey = prof.isPowerArmorRig ? `pa:${rigItem.id}` : rigItem.id;
  const out = [];
  (prof.slots || []).forEach((e, ei) => {
    const slComfort = e.comfort || prof.comfort;
    for (let c = 0; c < (e.count || 1); c++) {
      const id = e.idPrefix
        ? `${rigKey}:s:${e.idPrefix}:${c}`
        : (e.idSuffix ? `${rigKey}:s:${e.idSuffix}` : `${rigKey}:s:${ei}:${c}`);
      out.push({
        id,
        size: e.size,
        note: e.note || "",
        accept: e.accept || "",
        zone: e.zone || "slot",
        paZone: e.zone === "belt" ? "frontbelt" : (e.idSuffix || ""),
        paBeltSide: e.paBeltSide || "",
        beltMountIndex: Number.isInteger(e.beltMountIndex) ? e.beltMountIndex : null,
        beltMountMode: e.beltMountMode || "",
        isMag: false,
        comfort: slComfort,
        canQuickDraw: slComfort === "normal",
        noMoveOnDraw: slComfort === "veryAwkward"
      });
    }
  });
  (prof.magLocks || []).forEach((e, ei) => {
    const slComfort = e.comfort || prof.comfort;
    for (let c = 0; c < (e.count || 1); c++) {
      const id = e.idPrefix
        ? `${rigKey}:m:${e.idPrefix}:${c}`
        : (e.idSuffix ? `${rigKey}:m:${e.idSuffix}` : `${rigKey}:m:${ei}:${c}`);
      out.push({
        id,
        size: e.size,
        note: e.note || "",
        accept: e.accept || "",
        zone: e.zone || "mag",
        paZone: e.idSuffix || "",
        paBeltSide: "",
        beltMountIndex: null,
        beltMountMode: "",
        isMag: true,
        comfort: slComfort,
        canQuickDraw: slComfort === "normal",
        noMoveOnDraw: slComfort === "veryAwkward"
      });
    }
  });
  return out;
}

// Разгрузка-контейнер (рюкзак): вмещает произвольные предметы, доставание = полное действие.
// Для Best.Q Рюкзака остаётся true даже при наличии 4 магнитных замков; не срабатывает на Прыжковый Ранец / Вокс Кастер.
export function isContainerRig(rigItem, actor = null) {
  return resolveRigProfile(rigItem, actor).container;
}

/**
 * Рассчитывает автоматические эффекты разгрузок (с учётом их Качества) на вес Ношения и Движение:
 *  - Backpack Poor.Q: запрет Бега (noRun = true);
 *  - Backpack Good.Q / Best.Q: −20 кг переносимого в рюкзаке в расчёте веса Ношения;
 *  - Missile Rack Best.Q: вес ранца и всех ракет в нём не учитывается в Ношении (микро-репульсоры);
 *  - Back Sheath Poor.Q (при наличии сложенного оружия): Бег → Натиск, Натиск → Полное Движение.
 */
export function computeRigEncumbranceAndMove(actor, items = [], stow = null) {
  const stowMap = stow ?? (typeof actor?.getFlag === "function"
    ? actor.getFlag("warhammer-dbc", "stowage")
    : actor?.flags?.["warhammer-dbc"]?.stowage) ?? {};
  const list = Array.isArray(items) ? items : [...(items || [])];
  const itemWeight = (it) => {
    const s = it?.system || {};
    const w = parseFloat(s.weight) || 0;
    if (["gear", "drug", "tool", "ammo"].includes(it?.type)) {
      const rawQty = (s.quantity === undefined || s.quantity === null || s.quantity === "") ? 1 : Number(s.quantity);
      const qty = Number.isFinite(rawQty) ? Math.max(0, Math.floor(rawQty)) : 1;
      return w * qty;
    }
    return w;
  };

  const exemptItemIds = new Set();
  let weightDiscount = 0;
  let ignoredWeight = 0;
  let noRun = false;
  let speedDrop = false;
  const notes = [];

  for (const rig of list) {
    if (rig?.type !== "gear" || !rig.system?.isRig) continue;
    const rawQty = (rig.system?.quantity === undefined || rig.system?.quantity === null || rig.system?.quantity === "") ? 1 : Number(rig.system.quantity);
    if (Number.isFinite(rawQty) && rawQty <= 0) continue;
    // Если сама разгрузка спрятана внутри другой разгрузки — не применяем её активные эффекты ношения.
    // Исключение: внешнее крепление на магнитном замке ранца силовой брони (pa:*).
    if (stowMap[rig.id] && !String(stowMap[rig.id]).startsWith("pa:")) continue;

    const prof = resolveRigProfile(rig, actor);

    if (prof.noRun) {
      noRun = true;
      notes.push(`${rig.name} (Poor.Q): нельзя совершать Бег.`);
    }

    if (prof.containerWeightDiscount > 0 && prof.container) {
      const bpLoc = `bp:${rig.id}`;
      let bpW = 0;
      for (const it of list) {
        if (it.id !== rig.id && stowMap[it.id] === bpLoc) bpW += itemWeight(it);
      }
      const saved = Math.round(Math.min(bpW, prof.containerWeightDiscount) * 100) / 100;
      if (saved > 0) {
        weightDiscount += saved;
        notes.push(`${rig.name} (${prof.effectiveTier === "best" ? "Best.Q" : "Good.Q"}): −${saved} кг содержимого в Ношении.`);
      }
    }

    if (prof.ignoreRigAndContentsWeight) {
      exemptItemIds.add(rig.id);
      let saved = itemWeight(rig);
      const validIds = new Set(expandSlots(rig, actor).map(sl => sl.id));
      for (const it of list) {
        if (it.id !== rig.id && validIds.has(stowMap[it.id])) {
          exemptItemIds.add(it.id);
          saved += itemWeight(it);
        }
      }
      saved = Math.round(saved * 100) / 100;
      if (saved > 0) {
        ignoredWeight += saved;
        notes.push(`${rig.name} (Best.Q): микро-репульсоры (−${saved} кг).`);
      }
    }

    if (prof.loadedSpeedDrop) {
      const validIds = new Set(expandSlots(rig, actor).map(sl => sl.id));
      const hasLoaded = list.some(it => it.id !== rig.id && validIds.has(stowMap[it.id]));
      if (hasLoaded) {
        speedDrop = true;
        notes.push(`${rig.name} (Poor.Q): сложенное оружие снижает Бег → Натиск, Натиск → Полное Движение.`);
      }
    }
  }

  return {
    exemptItemIds,
    weightDiscount: Math.round(weightDiscount * 100) / 100,
    ignoredWeight: Math.round(ignoredWeight * 100) / 100,
    noRun,
    speedDrop,
    notes
  };
}

function _readActorStowage(actor) {
  if (!actor) return {};
  return (typeof actor.getFlag === "function"
    ? actor.getFlag("warhammer-dbc", "stowage")
    : actor.flags?.["warhammer-dbc"]?.stowage) || {};
}

function _actorItemList(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  if (Array.isArray(actor.items.contents)) return actor.items.contents;
  return [...actor.items];
}

/**
 * Определяет реальное положение оружия в разгрузках актёра (включая встроенную разгрузку силовой брони)
 * и вытекающие боевые правила выхватывания (Quick Draw, Полное действие из рюкзака, запрет перемещения).
 */
export function resolveWeaponRigState(actor, weapon) {
  const base = {
    stowed: false,
    slotId: "",
    rigId: "",
    rigName: "",
    slotNote: "",
    paZone: "",
    comfort: "normal",
    isMag: false,
    inBackpack: false,
    canQuickDraw: true,
    noMoveOnDraw: false,
    drawActionCost: "half",
    drawHint: ""
  };
  if (!actor || !weapon) return base;
  const weaponId = String(weapon.id ?? weapon._id ?? "");
  if (!weaponId) return base;

  const stow = _readActorStowage(actor);
  const loc = typeof stow[weaponId] === "string" ? stow[weaponId] : "";
  if (!loc) return base;

  const items = _actorItemList(actor);
  if (loc.startsWith("bp:")) {
    const rigId = loc.slice(3);
    const rig = items.find(i => String(i.id ?? i._id ?? "") === rigId) || null;
    return {
      ...base,
      stowed: true,
      slotId: loc,
      rigId,
      rigName: rig?.name || "Рюкзак",
      slotNote: "в рюкзаке",
      comfort: "veryAwkward",
      inBackpack: true,
      canQuickDraw: false,
      noMoveOnDraw: false,
      drawActionCost: "full",
      drawHint: `В рюкзаке (${rig?.name || "Рюкзак"}): доставание — Полное действие (Quick Draw недоступен).`
    };
  }

  const activeRigs = items.filter(i =>
    (i.type === "armor" && i.system?.equipped && isPowerArmorForRig(i))
    || (i.type === "gear" && i.system?.isRig)
  );
  for (const rig of activeRigs) {
    const slots = expandSlots(rig, actor);
    const sl = slots.find(s => s.id === loc);
    if (!sl) continue;
    const comfort = lightningFingers(actor, weapon) ? "normal" : (sl.comfort || "normal");
    const noMoveOnDraw = comfort === "veryAwkward";
    const canQuickDraw = comfort === "normal";
    let drawHint = "";
    if (comfort === "veryAwkward") {
      drawHint = `Очень неудобный слот (${sl.note || rig.name}): Quick Draw недоступен и нельзя перемещаться в Ход снятия/укладки.`;
    } else if (comfort === "awkward") {
      drawHint = `Неудобный слот (${sl.note || rig.name}): Quick Draw недоступен.`;
    } else if (sl.isMag) {
      drawHint = `Магнитный замок (${sl.note || rig.name}): Quick Draw ✓ · защита от вырывания (S−30).`;
    } else {
      drawHint = `Удобная разгрузка (${sl.note || rig.name}): Quick Draw ✓.`;
    }
    return {
      ...base,
      stowed: true,
      slotId: sl.id,
      rigId: String(rig.id ?? rig._id ?? ""),
      rigName: rig.name || "",
      slotNote: sl.note || "",
      paZone: sl.paZone || "",
      comfort,
      isMag: Boolean(sl.isMag),
      inBackpack: false,
      canQuickDraw,
      noMoveOnDraw,
      drawActionCost: "half",
      drawHint
    };
  }
  return base;
}

/**
 * Подсчитывает запасные магазины/боеприпасы для оружия с учётом их расположения в разгрузке
 * (доступные карманы/замки, очень неудобные слоты, рюкзак, вне разгрузки).
 */
export function countRigReloadMagazines(actor, weapon) {
  const empty = {
    totalMags: 0,
    accessibleMags: 0,
    veryAwkwardMags: 0,
    backpackMags: 0,
    unstowedMags: 0,
    onlyInBackpack: false,
    hint: ""
  };
  if (!actor || !weapon) return empty;
  const items = _actorItemList(actor);
  const wType = String(weapon.system?.weaponType || "").toLowerCase();
  const wAmmo = String(weapon.system?.ammoType || "").toLowerCase();
  const wName = String(weapon.name || "").toLowerCase();

  const ammoItems = items.filter(i => {
    if (i?.type !== "ammo") return false;
    const qty = Number(i.system?.quantity);
    if (Number.isFinite(qty) && qty <= 0) return false;
    const aCat = String(i.system?.ammoCategory || i.system?.weaponType || "").toLowerCase();
    const aName = String(i.name || "").toLowerCase();
    if (wAmmo && (aName.includes(wAmmo) || aCat.includes(wAmmo))) return true;
    if (wType && aCat && (aCat.includes(wType) || wType.includes(aCat))) return true;
    if (/болт|bolt/i.test(wName) && /болт|bolt/i.test(aName)) return true;
    if (/лаз|las/i.test(wName) && /лаз|las|батар|charge\s*pack/i.test(aName)) return true;
    if (/плазм|plasm/i.test(wName) && /плазм|plasm|колб|flask/i.test(aName)) return true;
    if (/мельт|melt/i.test(wName) && /мельт|melt|канистр/i.test(aName)) return true;
    if (/огнем|flam/i.test(wName) && /промет|топлив|flam|fuel/i.test(aName)) return true;
    if (/авто|стаб|stub|auto|sp\b/i.test(wName) && /пул|патрон|авто|стаб|stub|solid|bullet|sp\b/i.test(aName)) return true;
    return false;
  });
  if (!ammoItems.length) return empty;

  let totalMags = 0;
  let accessibleMags = 0;
  let veryAwkwardMags = 0;
  let backpackMags = 0;
  let unstowedMags = 0;

  for (const am of ammoItems) {
    const qty = Number.isFinite(Number(am.system?.quantity)) ? Math.max(1, Math.floor(Number(am.system.quantity))) : 1;
    totalMags += qty;
    const st = resolveWeaponRigState(actor, am);
    if (!st.stowed) unstowedMags += qty;
    else if (st.inBackpack) backpackMags += qty;
    else if (st.comfort === "veryAwkward") veryAwkwardMags += qty;
    else accessibleMags += qty;
  }

  const onlyInBackpack = totalMags > 0 && accessibleMags === 0 && veryAwkwardMags === 0 && unstowedMags === 0 && backpackMags > 0;
  const hint = onlyInBackpack
    ? `Все запасные магазины (${backpackMags}) в рюкзаке: +Полное действие на извлечение.`
    : accessibleMags > 0
      ? `В быстром доступе разгрузки: ${accessibleMags} из ${totalMags} маг.`
      : "";

  return { totalMags, accessibleMags, veryAwkwardMags, backpackMags, unstowedMags, onlyInBackpack, hint };
}
