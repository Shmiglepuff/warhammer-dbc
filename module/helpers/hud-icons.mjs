// module/helpers/hud-icons.mjs
// Чистый L1-резолвер живописных 40k-иконок для боевого HUD, листов и карточек чата.
// Поддерживает 23 скина (11 базовых фракций/Богов + 12 Легионов Астартес = все 18 Легионов).
// Пользовательский арт (.webp/.png/.jpg вне стоковых SVG и системных моделек) сохраняется без изменений.

import { resolveItemSkin } from "../constants/item-skins.mjs";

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

const STOCK_WEAPON_ICON_RE = /(?:^|\/)(?:assets\/item-icons\/[^/]+\.svg|icons\/svg\/[^/]+\.svg|mystery-man\.svg)(?:\?.*)?$/i;
const SYSTEM_WEAPON_MODEL_RE = /(?:^|\/)assets\/rogue-trader\/hud-icons\/(?:(?:skins\/[a-z0-9_-]+\/)?(?:wpn-(pistol|rifle|heavy|chainsword|axe|knife|staff|gauntlet)|nat-(bite|claw|tentacle|horn|spit|whip|grenade|bow))|unique\/unq-[a-z0-9_-]+)\.webp(?:\?.*)?$/i;
const SYSTEM_ARMOR_MODEL_RE  = /(?:^|\/)assets\/rogue-trader\/hud-icons\/(?:skins\/[a-z0-9_-]+\/)?(?:arm-(simple|flak|mesh|carapace|power|terminator|aspect|shield)|mod-armor)\.webp(?:\?.*)?$/i;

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
    || /хлыст|плеть|плетк|кнут|бич|агонайзер|бритвоцеп|цепь\s+с\s+крюк|кистен|осколочн[а-яё]*\s+сет|whip|lash|scourge|agoni[sz]er|razorflail|flail/i.test(name)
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
 * Подбирает живописную модель оружия 40k с учётом скина (владелец / Легион / выбор ГМа).
 * Пользовательский арт сохраняется; название предмета никогда не изменяется.
 */
export function resolveHudWeaponIcon(weapon, { skin } = {}) {
  const raw = String(weapon?.img || "").trim();
  if (raw && !isSystemWeaponIcon(raw)) return raw;

  const slot = resolveWeaponIconSlot(weapon);
  const isNatural = NATURAL_WEAPON_SLOT_SET.has(slot);
  const prefix = isNatural ? "nat" : "wpn";
  const resolvedSkin = skin !== undefined
    ? String(skin || "").trim()
    : resolveItemSkin(weapon).key;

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
export function resolveHudArmorIcon(item, { skin } = {}) {
  const raw = String(item?.img || "").trim();
  if (raw && !isSystemArmorIcon(raw)) return raw;

  const slot = resolveArmorIconSlot(item);
  const resolvedSkin = skin !== undefined
    ? String(skin || "").trim()
    : resolveItemSkin(item).key;

  const targetSkin = SKINNED_WEAPON_SET.has(resolvedSkin) ? resolvedSkin : "";
  if (targetSkin) {
    return `${HUD_ICON_DIR}/skins/${targetSkin}/arm-${slot}.webp`;
  }
  return `${HUD_ICON_DIR}/arm-${slot}.webp`;
}

/**
 * Подбирает живописную 40k-иконку для любого предмета в листе персонажа (Бой и Снаряжение),
 * заменяя все стоковые зелёные SVG-схемы на .webp и сохраняя пользовательский арт.
 */
export function resolveSheetItemIcon(item, { skin } = {}) {
  const raw = String(item?.img || "").trim();
  const type = String(item?.type || "").toLowerCase();
  const name = String(item?.name || "").toLowerCase();
  const s = item?.system || {};

  if (type === "weapon") {
    if (raw && !isSystemWeaponIcon(raw) && !isSystemArmorIcon(raw)) return raw;
    if ((Number(s.shieldAP) || 0) > 0 || /(?:^|[\s(«"'-])щит(?=$|[\s),»"'.:-])|президиум|shield|buckler|praesidium/i.test(name)) {
      return resolveHudArmorIcon(item, { skin });
    }
    return resolveHudWeaponIcon(item, { skin });
  }
  if (type === "armor" || type === "forcefield") {
    return resolveHudArmorIcon(item, { skin });
  }

  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  if (type === "armormod") {
    return `${HUD_ICON_DIR}/mod-armor.webp`;
  }
  if (type === "ammo") {
    const wt = Array.isArray(s.weaponTypes) ? s.weaponTypes.join(" ").toLowerCase() : "";
    if (/тяж|ракет|снаряд|топлив|промети|гранат|heavy|launcher|fuel|flame|shell/i.test(`${name} ${wt}`)) {
      return `${HUD_ICON_DIR}/wpn-heavy.webp`;
    }
    if (/пистол|револьв|стрел|болт-?пист|pistol|arrow/i.test(`${name} ${wt}`)) {
      return `${HUD_ICON_DIR}/wpn-pistol.webp`;
    }
    return `${HUD_ICON_DIR}/wpn-rifle.webp`;
  }
  if (type === "implant" || type === "cybernetic" || type === "mechadendrite") {
    const cat = String(s.category || "").toLowerCase();
    if (cat === "bioimplant" || /биоимпл|сердц|лёгк|печен|орган|медик/i.test(name)) {
      return `${HUD_ICON_DIR}/mod-cond.webp`;
    }
    if (cat === "psybernetic" || /пси|варп|psy/i.test(name)) {
      return `${HUD_ICON_DIR}/mod-psy.webp`;
    }
    return `${HUD_ICON_DIR}/mod-tech.webp`;
  }
  if (type === "tool" || type === "weaponmod" || type === "techpower") {
    return `${HUD_ICON_DIR}/mod-tech.webp`;
  }
  if (type === "drug" || type === "disease") {
    return `${HUD_ICON_DIR}/mod-cond.webp`;
  }
  if (type === "psychicpower" || type === "navigatorpower") {
    return `${HUD_ICON_DIR}/mod-psy.webp`;
  }
  if (type === "gear") {
    if (/аптеч|медик|хирург|стим|бинт|нарко|лекар|эликсир|medicae|medkit|stimm/i.test(name)) {
      return `${HUD_ICON_DIR}/mod-cond.webp`;
    }
    if (/реликвар|икон|печат|розари|амулет|кадил|чётк|молитв|свят|purity|rosarius|charm|icon/i.test(name)) {
      return `${HUD_ICON_DIR}/mod-faith.webp`;
    }
    if (/варп|псай|рун|кристалл|фокус|талисман|psy|warp|rune|focus/i.test(name)) {
      return `${HUD_ICON_DIR}/mod-psy.webp`;
    }
    if (/тьм|ноч|тень|ужас|призрак|night|shadow|shroud|terror/i.test(name)) {
      return `${HUD_ICON_DIR}/mod-night.webp`;
    }
    if (/брон|шлем|щит|поле|рефракт|разгруз|панцир|armor|armour|helm|shield|field|rig/i.test(name)) {
      return `${HUD_ICON_DIR}/mod-armor.webp`;
    }
    if (/ауспекс|вокс|когитатор|серво|скан|люмен|генерат|батаре|ранец|комби|auspex|vox|cogitator|servo|lumen|pack|tech/i.test(name)) {
      return `${HUD_ICON_DIR}/mod-tech.webp`;
    }
    return `${HUD_ICON_DIR}/mod-skills.webp`;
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
export function resolveShipWeaponIcon(weaponOrType) {
  const isObj = weaponOrType && typeof weaponOrType === "object";
  const raw = isObj ? String(weaponOrType.img || "").trim() : "";
  if (raw && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;

  const wType = String(
    isObj ? (weaponOrType.system?.weapon?.wType || weaponOrType.wType || "") : (weaponOrType || "")
  ).toLowerCase();

  if (wType === "lance") return `${HUD_ICON_DIR}/wpn-rifle.webp`;
  if (wType === "nova") return `${HUD_ICON_DIR}/mod-psy.webp`;
  if (wType === "torpedo") return `${HUD_ICON_DIR}/wpn-heavy.webp`;
  if (wType === "bay") return `${HUD_ICON_DIR}/act-dodge.webp`;
  return `${HUD_ICON_DIR}/wpn-heavy.webp`;
}
