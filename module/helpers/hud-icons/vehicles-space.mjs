// module/helpers/hud-icons/vehicles-space.mjs
// Резолверы иконок техники, корабельных систем/орудий и небесных тел.

import {
  HUD_ICON_DIR,
  STOCK_WEAPON_ICON_RE,
  isSystemWeaponIcon
} from "./registries.mjs";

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
  const legacyStarImg = (bt === "star" && /\/star\/star-(?:warp|sun)\.webp$/i.test(raw))
    || (["radiationfield", "dustcloud", "gravityriptide", "signal"].includes(bt) && /\/star\/star-warp\.webp$/i.test(raw));
  if (raw && !legacyStarImg && !STOCK_WEAPON_ICON_RE.test(raw)) return raw;
  const wc = String(s.worldClass || "").toLowerCase();
  const env = String(s.worldEnv || "").toLowerCase();
  const clim = String(s.climate || "").toLowerCase();
  const atm = String(s.atmosphereType || "").toLowerCase();
  const hab = String(s.habitability || "").toLowerCase();
  const sc = String(s.starClass || "").toLowerCase();
  const ctx = `${item?.name || ""} ${folderHint}`.toLowerCase();

  if (bt === "star" || /звезд|солнц|карлик|пульсар|нейтрон|магнетар|вольф|призмат|ч[её]рн[а-яё]*\s+дыр|бел[а-яё]*\s+дыр|красн[а-яё]*\s+дыр|протозвезд|star|sun|dwarf|pulsar|magnetar|wolf|prismatic|black\s*hole|white\s*hole|red\s*hole|protostar/i.test(ctx)) {
    if (sc === "blackhole" || sc === "darkstar" || /ч[её]рн[а-яё]*\s+дыр|т[её]мн[а-яё]*\s+звезд|сингулярн|black\s*hole|dark\s*star/i.test(ctx)) {
      return `${HUD_ICON_DIR}/star/star-blackhole.webp`;
    }
    if (sc === "redhole" || /красн[а-яё]*\s+дыр|гадекс|red\s*hole|hadex/i.test(ctx)) {
      return `${HUD_ICON_DIR}/star/star-red.webp`;
    }
    if (sc === "whitehole" || /бел[а-яё]*\s+дыр|white\s*hole/i.test(ctx)) {
      return `${HUD_ICON_DIR}/star/star-white.webp`;
    }
    if (sc === "pulsar" || sc === "neutronstar" || sc === "magnetar" || /пульсар|нейтрон|магнетар|pulsar|neutron|magnetar/i.test(ctx)) {
      return `${HUD_ICON_DIR}/star/star-pulsar.webp`;
    }
    if (sc === "protostar" || sc === "violetstar" || /протозвезд|аметист|варп-?звезд|protostar|violet\s*star/i.test(ctx)) {
      return `${HUD_ICON_DIR}/star/star-protostar.webp`;
    }
    if (sc === "bluegiant" || sc === "wolfrayet" || sc === "greenstar" || /голуб[а-яё]*\s+гигант|вольф|зел[её]н[а-яё]*\s+звезд|blue\s*giant|wolf|green\s*star/i.test(ctx)) {
      return `${HUD_ICON_DIR}/star/star-blue.webp`;
    }
    if (sc === "whitestar" || sc === "whitedwarf" || sc === "prismaticstar" || /бел[а-яё]*\s+(?:звезд|карлик)|призмат|white\s*(?:star|dwarf)|prismatic/i.test(ctx)) {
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
  if (bt === "radiationfield" || /радиац|экстерминат|radiation/i.test(ctx)) {
    return "systems/warhammer-dbc/assets/sector/sprites/radiation-0.webp";
  }
  if (bt === "dustcloud" || /пылев[а-яё]*\s+облак|dust\s*cloud/i.test(ctx)) {
    return "systems/warhammer-dbc/assets/sector/sprites/dust-0.webp";
  }
  if (bt === "gravityriptide" || /гравитац[а-яё]*\s+(?:воронк|водоворот|шторм)|gravity\s*riptide/i.test(ctx)) {
    return "systems/warhammer-dbc/assets/sector/sprites/riptide-0.webp";
  }
  if (bt === "signal") {
    return "systems/warhammer-dbc/assets/sector/sprites/signal-0.webp";
  }
  if (["warpgate", "anomaly"].includes(bt) || /варп|аномал|разлом|врата|warp|anomaly|rift|gate/i.test(ctx)) {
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
