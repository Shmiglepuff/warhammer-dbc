// module/constants/ammo.mjs
// Категории боеприпасов и чистые L1-хелперы чтения структурированной механики боеприпасов.

export const AMMO_CATEGORIES = {
  bullets:        { label: "Пули",                   weaponTypes: ["solid","lowtech"] },
  shotgun_shells: { label: "Патроны для Дробовика",  weaponTypes: ["solid"] },
  auto_shells:    { label: "Снаряды для Автопушки",  weaponTypes: ["solid"] },
  batteries:      { label: "Батареи",                weaponTypes: ["laser"] },
  bolts:          { label: "Болты",                  weaponTypes: ["bolt"] },
  plasma_fuel:    { label: "Плазменное топливо",     weaponTypes: ["plasma"] },
  melta_fuel:     { label: "Мельта-топливо",         weaponTypes: ["melta"] },
  flame_fuel:     { label: "Огнемётное топливо",     weaponTypes: ["flame"] },
  arrows:         { label: "Стрелы",                 weaponTypes: ["lowtech"] },
  exotic:         { label: "Экзотические",           weaponTypes: ["exotic"] },
  mechanus:       { label: "Боеприпасы Механикум",   weaponTypes: ["exotic"] },
  splinter_crystals: { label: "Ядокристаллы (осколочное)", weaponTypes: ["splinter"] },
  shuriken_crystals: { label: "Сюрикены (психокристаллы)", weaponTypes: ["shuriken"] },
  monofilament:      { label: "Моносети",                  weaponTypes: ["monofilament"] },
  darklight_fuel:    { label: "Темносветовое топливо",     weaponTypes: ["darklight"] }
};

export const AMMO_STRUCTURED_FIELD_KEYS = Object.freeze([
  "attackMod",
  "damageMod",
  "damageDiceMod",
  "damageTypeOverride",
  "damageSubtype",
  "penetrationMod",
  "rangeMod",
  "rangeMultiplier",
  "reliabilityMod",
  "clipMult",
  "clipMod",
  "clipSet",
  "clipInfinite",
  "rofSemiMod",
  "rofFullMod",
  "rofSemiSet",
  "rofFullSet",
  "semiMod",
  "fullMod",
  "aimMod",
  "critBonus",
  "targetEvadeMod",
  "shieldRatingPenalty",
  "noDamage",
  "dieSizeOverride",
  "tearingExtra",
  "ignoreShield",
  "ignoreIncorporeal",
  "ignoreDaemonic",
  "ignoreCover",
  "ignoreNaturalArmour",
  "ignoreOrganicTb",
  "silenced",
  "properties",
  "removeProps",
  "propDeltas",
  "condMods",
  "onHitEffect"
]);

function _ammoSys(ammo) {
  if (!ammo || typeof ammo !== "object") return null;
  return ammo.system && typeof ammo.system === "object" ? ammo.system : ammo;
}

function _normProp(p) {
  if (!p) return null;
  if (typeof p === "string") return p ? { key: p, rating: 0, rating2: 0 } : null;
  if (!p.key) return null;
  return { key: String(p.key), rating: p.rating ?? 0, rating2: p.rating2 ?? 0 };
}

/**
 * Извлекает все структурированные механические поля боеприпаса (Item или item.system)
 * в едином нормализованном виде (включая `ignoreShield`, `ignoreIncorporeal`, `clipInfinite`,
 * `ignoreDaemonic`, `ignoreCover`, `ignoreNaturalArmour`, `silenced`, `onHitEffect` и `addProps`).
 */
export function extractAmmoMechanics(ammo) {
  const s = _ammoSys(ammo) || {};
  const properties = (Array.isArray(s.properties) ? s.properties : (Array.isArray(s.addProps) ? s.addProps : []))
    .map(_normProp)
    .filter(Boolean);
  const removeProps = Array.isArray(s.removeProps) ? s.removeProps.map(String).filter(Boolean) : [];
  const propDeltas = Array.isArray(s.propDeltas) ? s.propDeltas.filter(d => d && d.key).map(d => ({ ...d })) : [];
  const condMods = Array.isArray(s.condMods) ? s.condMods.filter(Boolean).map(c => ({ ...c })) : [];
  const onHitEffect = s.onHitEffect && typeof s.onHitEffect === "object" ? { ...s.onHitEffect } : null;

  const rangeMultiplier = Number(s.rangeMultiplier) > 0 ? Number(s.rangeMultiplier) : 1.0;
  const clipMult = Number(s.clipMult) > 0 ? Number(s.clipMult) : 1.0;
  const rofSemiSet = s.rofSemiSet !== undefined && s.rofSemiSet !== null ? Number(s.rofSemiSet) : -1;
  const rofFullSet = s.rofFullSet !== undefined && s.rofFullSet !== null ? Number(s.rofFullSet) : -1;

  const out = {
    attackMod:           Number(s.attackMod) || 0,
    damageMod:           Number(s.damageMod) || 0,
    damageDiceMod:       Number(s.damageDiceMod) || 0,
    damageTypeOverride:  String(s.damageTypeOverride || ""),
    damageSubtype:       String(s.damageSubtype || ""),
    penetrationMod:      Number(s.penetrationMod) || 0,
    rangeMod:            Number(s.rangeMod) || 0,
    rangeMultiplier,
    reliabilityMod:      Number(s.reliabilityMod) || 0,
    clipMult,
    clipMod:             Number(s.clipMod) || 0,
    clipSet:             Number(s.clipSet) || 0,
    clipInfinite:        Boolean(s.clipInfinite),
    rofSemiMod:          Number(s.rofSemiMod) || 0,
    rofFullMod:          Number(s.rofFullMod) || 0,
    rofSemiSet,
    rofFullSet,
    semiMod:             Number(s.semiMod) || 0,
    fullMod:             Number(s.fullMod) || 0,
    aimMod:              Number(s.aimMod) || 0,
    critBonus:           Number(s.critBonus) || 0,
    targetEvadeMod:      Number(s.targetEvadeMod) || 0,
    shieldRatingPenalty: Number(s.shieldRatingPenalty) || 0,
    noDamage:            Boolean(s.noDamage),
    dieSizeOverride:     Number(s.dieSizeOverride) || 0,
    tearingExtra:        Number(s.tearingExtra) || 0,
    ignoreShield:        Boolean(s.ignoreShield),
    ignoreIncorporeal:   Boolean(s.ignoreIncorporeal),
    ignoreDaemonic:      Boolean(s.ignoreDaemonic),
    ignoreCover:         Boolean(s.ignoreCover),
    ignoreNaturalArmour: Boolean(s.ignoreNaturalArmour),
    ignoreOrganicTb:     Boolean(s.ignoreOrganicTb),
    silenced:            Boolean(s.silenced),
    properties,
    addProps:            properties,
    removeProps,
    propDeltas,
    condMods,
    onHitEffect
  };

  out.hasStructuredMechanics = hasStructuredAmmoMechanics(out);
  return out;
}

/** Проверяет, задано ли у боеприпаса хотя бы одно структурированное механическое поле. */
export function hasStructuredAmmoMechanics(ammo) {
  const s = _ammoSys(ammo);
  if (!s) return false;
  return Boolean(
    Number(s.attackMod)
    || Number(s.damageMod)
    || Number(s.damageDiceMod)
    || s.damageTypeOverride
    || s.damageSubtype
    || Number(s.penetrationMod)
    || Number(s.rangeMod)
    || (Number(s.rangeMultiplier) > 0 && Number(s.rangeMultiplier) !== 1)
    || Number(s.reliabilityMod)
    || (Number(s.clipMult) > 0 && Number(s.clipMult) !== 1)
    || Number(s.clipMod)
    || Number(s.clipSet)
    || s.clipInfinite
    || Number(s.rofSemiMod)
    || Number(s.rofFullMod)
    || (s.rofSemiSet !== undefined && s.rofSemiSet !== null && Number(s.rofSemiSet) >= 0)
    || (s.rofFullSet !== undefined && s.rofFullSet !== null && Number(s.rofFullSet) >= 0)
    || Number(s.semiMod)
    || Number(s.fullMod)
    || Number(s.aimMod)
    || Number(s.critBonus)
    || Number(s.targetEvadeMod)
    || Number(s.shieldRatingPenalty)
    || s.noDamage
    || Number(s.dieSizeOverride)
    || Number(s.tearingExtra)
    || s.ignoreShield
    || s.ignoreIncorporeal
    || s.ignoreDaemonic
    || s.ignoreCover
    || s.ignoreNaturalArmour
    || s.ignoreOrganicTb
    || s.silenced
    || (Array.isArray(s.properties) && s.properties.length > 0)
    || (Array.isArray(s.addProps) && s.addProps.length > 0)
    || (Array.isArray(s.removeProps) && s.removeProps.length > 0)
    || (Array.isArray(s.propDeltas) && s.propDeltas.length > 0)
    || (Array.isArray(s.condMods) && s.condMods.length > 0)
    || (s.onHitEffect && typeof s.onHitEffect === "object" && Object.keys(s.onHitEffect).length > 0)
  );
}

/** Короткие читаемые русские теги механических эффектов боеприпаса (для карточек и UI). */
export function formatAmmoMechanicTags(ammo) {
  const m = extractAmmoMechanics(ammo);
  const tags = [];
  const sgn = (n) => `${n > 0 ? "+" : "−"}${Math.abs(n)}`;
  if (m.attackMod) tags.push(`Атака ${sgn(m.attackMod)}`);
  if (m.damageMod) tags.push(`Урон ${sgn(m.damageMod)}`);
  if (m.damageDiceMod) tags.push(`${sgn(m.damageDiceMod)}d10`);
  if (m.penetrationMod) tags.push(`Pen ${sgn(m.penetrationMod)}`);
  if (m.damageTypeOverride) tags.push(`Тип: ${m.damageTypeOverride}${m.damageSubtype ? `(${m.damageSubtype})` : ""}`);
  if (m.rangeMod) tags.push(`Дальн. ${sgn(m.rangeMod)} м`);
  if (m.rangeMultiplier !== 1) tags.push(`Дальн. ×${m.rangeMultiplier}`);
  if (m.reliabilityMod) tags.push(`Надёжность ${sgn(m.reliabilityMod)}`);
  if (m.clipInfinite) tags.push("∞ Магазин");
  else if (m.clipSet > 0) tags.push(`Магазин = ${m.clipSet}`);
  else if (m.clipMult !== 1) tags.push(`Магазин ×${m.clipMult}`);
  if (m.ignoreShield) tags.push("Игнор щитов");
  if (m.ignoreIncorporeal) tags.push("Игнор Бесплотных");
  if (m.ignoreDaemonic) tags.push("Игнор Daemonic");
  if (m.ignoreCover) tags.push("Игнор укрытий");
  if (m.ignoreNaturalArmour) tags.push("Игнор Natural Armour");
  if (m.ignoreOrganicTb) tags.push("Игнор орг. T.b");
  if (m.silenced) tags.push("Тихий выстрел");
  if (m.shieldRatingPenalty) tags.push(`Щит −${m.shieldRatingPenalty}`);
  if (m.targetEvadeMod) tags.push(`Избегание цели ${sgn(m.targetEvadeMod)}`);
  if (m.critBonus) tags.push(`Крит ${sgn(m.critBonus)}`);
  if (m.noDamage) tags.push("Без урона");
  return tags;
}
