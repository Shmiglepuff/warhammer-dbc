// module/seed/world-sync/catalog.mjs
// Построение и ленивая загрузка канонического каталога библиотек системы.

import { inferMechSlug } from "../../constants/mech-slugs.mjs";
import { normSyncName, enHalf, ruHalf, addToBucket } from "./utils.mjs";

/** Привести сырую запись щита (SHIELD_COMPENDIUM / ELDAR_SHIELDS) к формату Item. */
function normalizeShieldEntry(s, isEldar = false) {
  if (s?.type === "forcefield" && s?.system) return s;
  const sys = {
    shieldNature: s.shieldNature,
    shieldType: s.shieldType,
    ratingMin: s.ratingMin,
    ratingMax: s.ratingMax,
    overloadThreshold: s.overloadThreshold,
    isSpecialRating: s.isSpecialRating,
    availability: s.availability,
    weight: s.weight,
    description: s.description,
    ...(s.drukhari !== undefined ? { drukhari: s.drukhari } : {}),
    ...(s.book !== undefined ? { book: s.book } : (isEldar ? { book: "aeldari" } : {})),
    ...(s.source !== undefined ? { source: s.source } : {}),
    ...(s.slug ? { slug: s.slug } : {})
  };
  const slug = sys.slug || inferMechSlug({ name: s.name, type: "forcefield", system: sys });
  if (slug) sys.slug = slug;
  return { name: s.name, type: "forcefield", img: s.img, system: sys };
}

function withResolvedSlug(entry, fallbackType) {
  const type = entry?.type || fallbackType || "";
  const sys = entry?.system ? { ...entry.system } : {};
  if (!sys.slug && type) {
    const slug = inferMechSlug({ ...entry, type, system: sys });
    if (slug) sys.slug = slug;
  }
  if (type === "talent" && !(sys.aptitudes || []).filter(Boolean).length) {
    sys.aptitudes = ["general"];
  }
  return { ...entry, type, system: sys };
}

/**
 * Собрать быстрый индекс канонических записей из всех библиотек системы.
 * @param {object} sources — словарь массивов библиотек (см. loadCanonicalCatalog)
 */
export function buildCanonicalCatalog(sources = {}) {
  const byType = new Map();       // type → { exact: Map, en: Map, ru: Map, list: [] }
  const elitesByName = new Map(); // normName → entry
  const eliteTraitsByElite = new Map();   // normEliteName → [traitItem, ...]
  const eliteTalentsByElite = new Map();  // normEliteName → [talentItem, ...]
  const obsoleteEliteTraitsByElite = new Map(); // normEliteName → Set(normTraitName)

  const bucketOf = (type) => {
    let b = byType.get(type);
    if (!b) {
      b = { voidIds: new Map(), exact: new Map(), en: new Map(), ru: new Map(), list: [] };
      byType.set(type, b);
    }
    return b;
  };

  const registerItems = (items, fallbackType, { isVehicleWeapon = false } = {}) => {
    for (const raw of (items || [])) {
      if (!raw?.name) continue;
      const item = withResolvedSlug(raw, fallbackType);
      if (isVehicleWeapon && item.type === "weapon") {
        item.system = { ...item.system, vehicleMount: true };
      }
      const b = bucketOf(item.type);
      b.list.push(item);
      if (item.system?.voidId) addToBucket(b.voidIds, item.system.voidId, item);
      const nk = normSyncName(item.name);
      addToBucket(b.exact, nk, item);
      const ek = enHalf(item.name);
      if (ek && ek !== nk) addToBucket(b.en, ek, item);
      else if (ek) addToBucket(b.en, ek, item);
      const rk = ruHalf(item.name);
      if (rk) addToBucket(b.ru, rk, item);
    }
  };

  registerItems(sources.weapons, "weapon");
  registerItems(sources.vehicleWeapons, "weapon", { isVehicleWeapon: true });
  registerItems(sources.armor, "armor");
  registerItems((sources.shields || []).map(s => normalizeShieldEntry(s, false)), "forcefield");
  registerItems((sources.eldarShields || []).map(s => normalizeShieldEntry(s, true)), "forcefield");
  registerItems(sources.ammo, "ammo");
  registerItems(sources.gear, "gear");
  registerItems(sources.tools, "tool");
  registerItems(sources.drugs, "drug");
  registerItems(sources.implants, "implant");
  registerItems(sources.armorMods, "armorMod");
  registerItems(sources.weaponMods, "weaponMod");
  registerItems(sources.talents, "talent");
  registerItems(sources.traits, "trait");
  registerItems(sources.mutations, "mutation");
  registerItems(sources.diseases, "disease");
  registerItems(sources.psychicPowers, "psychicPower");
  registerItems(sources.techPowers, "techPower");
  registerItems(sources.navigatorPowers, "navigatorPower");
  registerItems(sources.shipComponents, "component");
  registerItems(sources.shipEquipment, "cargo");
  registerItems(sources.vehicleEquipment, "vehicleGear");
  registerItems(sources.vehicleTraits, "vehicleTrait");

  for (const arch of (sources.elites || [])) {
    if (!arch?.name) continue;
    elitesByName.set(normSyncName(arch.name), arch);
  }
  for (const tr of (sources.eliteTraits || [])) {
    const src = String(tr?.system?.source || "");
    const m = src.match(/^Элитный\s+архетип\s*:\s*(.+)$/i);
    const ename = m ? m[1].trim() : String(tr?.folder || "").trim();
    if (ename) addToBucket(eliteTraitsByElite, normSyncName(ename), withResolvedSlug(tr, "trait"));
  }
  for (const tl of (sources.eliteTalents || [])) {
    const spec = String(tl?.system?.specialization || "");
    const m = spec.match(/^Элитный\s+архетип\s*:\s*(.+)$/i);
    const ename = m ? m[1].trim() : String(tl?.folder || "").trim();
    if (ename) addToBucket(eliteTalentsByElite, normSyncName(ename), withResolvedSlug(tl, "talent"));
  }

  for (const grp of (sources.obsoleteElites || [])) {
    if (!grp?.folder || !Array.isArray(grp.traits)) continue;
    const key = normSyncName(grp.folder);
    let set = obsoleteEliteTraitsByElite.get(key);
    if (!set) { set = new Set(); obsoleteEliteTraitsByElite.set(key, set); }
    for (const tn of grp.traits) set.add(normSyncName(tn));
  }

  const vehicles = { exact: new Map(), en: new Map(), ru: new Map(), cls: new Map(), list: [] };
  for (const v of (sources.vehicles || [])) {
    if (!v?.name) continue;
    vehicles.list.push(v);
    const nk = normSyncName(v.name);
    addToBucket(vehicles.exact, nk, v);
    const ek = enHalf(v.name);
    if (ek) addToBucket(vehicles.en, ek, v);
    const rk = ruHalf(v.name);
    if (rk) addToBucket(vehicles.ru, rk, v);
    const ck = normSyncName(v.system?.vehicleClass || "");
    if (ck) addToBucket(vehicles.cls, ck, v);
  }

  return {
    byType,
    vehicles,
    elitesByName,
    eliteTraitsByElite,
    eliteTalentsByElite,
    obsoleteEliteTraitsByElite
  };
}

let _cachedCatalog = null;

/** Освободить ~45 МБ кэша канонического каталога после окончания массовой синхронизации мира. */
export function clearCanonicalCatalogCache() {
  _cachedCatalog = null;
}

export async function loadCanonicalCatalog({ forceReload = false } = {}) {
  if (_cachedCatalog && !forceReload) return _cachedCatalog;

  const [
    wepMod,
    armMod,
    impMod,
    ammoMod,
    shMod,
    gearMod,
    toolMod,
    chemMod,
    implMod,
    aModsMod,
    wModsMod,
    pasMod,
    talMod,
    trMod,
    mutMod,
    disMod,
    psyMod,
    techMod,
    navMod,
    shipMod,
    vWepMod,
    vEqMod,
    vTrMod,
    vLibMod,
    loyMod,
    possMod,
    eliteMod,
    nlMod,
    dcMod,
    mechMod, arcana, powerDocs
  ] = await Promise.all([
    import("../../constants/aeldari-weapons.mjs"),
    import("../../constants/aeldari-armor.mjs"),
    import("../../constants/imperial-arsenal.mjs"),
    import("../../constants/ammo-library.mjs"),
    import("../../constants/shields.mjs"),
    import("../../constants/gear-library.mjs"),
    import("../../constants/tools-library.mjs"),
    import("../../constants/chemistry-library.mjs"),
    import("../../constants/implants.mjs"),
    import("../../constants/armor-mods-library.mjs"),
    import("../../constants/weapon-mods-library.mjs"),
    import("../../constants/power-armour-systems.mjs"),
    import("../../constants/talents-library.mjs"),
    import("../../constants/traits-library.mjs"),
    import("../../constants/mutations.mjs"),
    import("../../constants/diseases.mjs"),
    import("../../constants/psychic-powers-library.mjs"),
    import("../../constants/tech-powers-library.mjs"),
    import("../../constants/navigator-powers.mjs"),
    import("../../constants/ship-components.mjs"),
    import("../../constants/vehicle-weapons-library.mjs"),
    import("../../constants/vehicle-equipment.mjs"),
    import("../../constants/vehicle-traits.mjs"),
    import("../../constants/vehicle-library.mjs"),
    import("../../constants/loyalists.mjs"),
    import("../../constants/possession.mjs"),
    import("../../constants/elite-archetypes.mjs"),
    import("../../constants/nightlords-library.mjs"),
    import("../../constants/death-cult.mjs"),
    import("../../constants/mechanicum-arsenal.mjs"),
    import("../../constants/necrons/arcana-powers.mjs"),
    import("../../constants/necrons/power-doc.mjs")
  ]);

  const obsoleteElites = [
    ...(nlMod.NL_ELITES_OBSOLETE || []),
    ...(nlMod.NL_NECRO_OBSOLETE ? [{ folder: "Некрокузнец", traits: nlMod.NL_NECRO_OBSOLETE.traits }] : [])
  ];

  _cachedCatalog = buildCanonicalCatalog({
    weapons: [
      ...(wepMod.AELDARI_WEAPONS || []),
      ...(wepMod.MECHADENDRITE_WEAPONS || []),
      ...(impMod.IMPERIAL_WEAPONS || []),
      ...(nlMod.NL_WEAPONS || []),
      ...(dcMod.DEATH_CULT_WEAPONS || []),
      ...(mechMod.MECHANICUM_WEAPONS || [])
    ],
    vehicleWeapons: vWepMod.VEHICLE_WEAPONS || [],
    armor: [
      ...(armMod.AELDARI_ARMOR || []),
      ...(impMod.IMPERIAL_ARMOR || []),
      ...(mechMod.MECHANICUM_ARMOR || [])
    ],
    shields: shMod.SHIELD_COMPENDIUM || [],
    eldarShields: shMod.ELDAR_SHIELDS || [],
    ammo: ammoMod.AMMO_LIBRARY || [],
    gear: [...(gearMod.GEAR_LIBRARY || []), ...(nlMod.NL_GEAR || [])],
    tools: toolMod.TOOLS_LIBRARY || [],
    drugs: chemMod.CHEMISTRY_LIBRARY || [],
    implants: implMod.IMPLANT_LIBRARY || [],
    armorMods: [...(aModsMod.ARMOR_MODS_LIBRARY || []), ...(nlMod.NL_ARMOR_MODS || []), ...(pasMod.POWER_ARMOUR_SYSTEMS || [])],
    weaponMods: wModsMod.WEAPON_MODS_LIBRARY || [],
    talents: [
      ...(talMod.TALENT_LIBRARY || []),
      ...(loyMod.LOYALIST_TALENTS_LIBRARY || []),
      ...(loyMod.LOYALIST_PRAYERS_LIBRARY || []),
      ...(possMod.POSSESSION_LIBRARY || []),
      ...(eliteMod.ELITE_TALENTS_LIBRARY || []),
      ...(nlMod.NL_TALENTS_LIBRARY || [])
    ],
    traits: [
      ...(trMod.TRAIT_LIBRARY || []),
      ...(trMod.BEASTMAN_RACE_TRAITS || []),
      ...(trMod.PRIMARIS_RACE_TRAITS || []),
      ...(loyMod.LOYALIST_TRAITS_LIBRARY || []),
      ...(eliteMod.ELITE_TRAITS_LIBRARY || []),
      ...(nlMod.NL_TRAITS_LIBRARY || [])
    ],
    mutations: [...(mutMod.MUTATION_LIBRARY || []), ...(mutMod.GOD_GIFT_LIBRARY || [])],
    diseases: disMod.DISEASE_LIBRARY || [],
    psychicPowers: psyMod.PSYCHIC_POWERS_LIBRARY || [],
    techPowers: [...(techMod.TECH_POWERS_LIBRARY || []), ...(nlMod.NL_CRYPTEK_RITES || []),
      ...[...arcana.ALL_CRYPTEK_POWERS, ...arcana.CRYPTEK_ANTITHETICS].map(powerDocs.toTechPowerDoc)],
    navigatorPowers: navMod.NAVIGATOR_POWER_LIBRARY || [],
    shipComponents: [...(shipMod.SHIP_COMPONENTS || []), ...(nlMod.NL_SHIP_COMPONENTS || [])],
    shipEquipment: shipMod.SHIP_EQUIPMENT || [],
    vehicleEquipment: vEqMod.VEHICLE_EQUIPMENT || [],
    vehicleTraits: vTrMod.VEHICLE_TRAITS || [],
    vehicles: vLibMod.VEHICLE_LIBRARY || [],
    elites: eliteMod.ELITE_ARCHETYPES || [],
    eliteTraits: eliteMod.ELITE_TRAITS_LIBRARY || [],
    eliteTalents: eliteMod.ELITE_TALENTS_LIBRARY || [],
    obsoleteElites
  });

  return _cachedCatalog;
}
