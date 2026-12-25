// module/helpers/hud-icons/weapons-armor.mjs
// Резолверы уникального/обычного оружия и брони/щитов с поддержкой 23 фракционных и легионных скинов.

import { resolveItemSkin, resolveFolderHintSkin } from "../../constants/item-skins.mjs";
import {
  HUD_ICON_DIR,
  NATURAL_WEAPON_SLOT_SET,
  SKINNED_WEAPON_SET,
  SYSTEM_ARMOR_MODEL_RE,
  SYSTEM_WEAPON_MODEL_RE,
  UNIQUE_WEAPON_SLOT_SET,
  isSystemArmorIcon,
  isSystemWeaponIcon,
  resolveCoreAssetSkin
} from "./registries.mjs";
import { isVehicleWeaponItem, resolveVehicleWeaponIcon } from "./vehicles-space.mjs";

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
  if (sys.daemonWeapon?.bound || sys.demonWeapon?.enabled) {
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
    || /хлыст|плеть|плетк|кнут|бич|агонатор|агонайзер|бритвоцеп|цепь\s+с\s+крюк|кистен|осколочн[а-яё]*\s+сет|whip|\blash\b|scourge|agoni[sz]er|razorflail|flail/i.test(name)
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
  if (aType === "mesh" || aType === "drukhari" || /ячеист|сетчат|кольчуг|чешуй|mesh|synth|кабалит|kabalite|призрачн[а-яё]+\s+кост|wraithbone/i.test(name)) {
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
