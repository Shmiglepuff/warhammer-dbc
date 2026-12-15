// module/helpers/hud-icons/powers-traits.mjs
// Резолверы иконок псайканы, техночудес, модификаций, боеприпасов, препаратов, болезней, имплантов, снаряжения, талантов, черт и мутаций.

import { HUD_ICON_DIR, STOCK_WEAPON_ICON_RE } from "./registries.mjs";
import { resolveVehicleGearIcon } from "./vehicles-space.mjs";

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
