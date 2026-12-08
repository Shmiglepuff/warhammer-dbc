// module/hooks/dataset.mjs
// Извлечение целей, защищающегося актора и параметров урона из карточки чата.

/** Цели атаки, сохранённые в карточке (uuid токенов). */
export const storedTargets = (message) => message?.getFlag?.("warhammer-dbc", "targets") || [];

/** Кто защищается: своя цель из карточки → выделенный токен. */
export function defenderActor(message) {
  const own = storedTargets(message).map(u => fromUuidSync(u)).find(d => d?.actor?.isOwner);
  return own?.actor || canvas.tokens?.controlled?.[0]?.actor || null;
}

/** Данные урона из data-атрибутов кнопки «Применить урон». */
export function dmgFromDataset(ds) {
  return {
    rawDamage:        parseInt(ds.damage      || "0"),
    penetration:      parseInt(ds.penetration || "0"),
    damageType:       ds.damageType  || "impact",
    hitLocation:      ds.hitLocation || "Торс",
    side:             ds.vehicleSide || "",
    weaponName:       ds.weaponName  || "",
    attackerName:     ds.attacker    || "",
    attackerTokenUuid: ds.attackerToken || "",
    felling:          parseInt(ds.felling || "0"),
    primitive:        ds.primitive    === "1",
    ignoreShield:     ds.ignoreShield === "1",
    ignoreDome:       ds.ignoreDome   === "1",
    ignoreHandShield: ds.ignoreHandShield === "1",
    warpSoak:         ds.warpSoak     === "1",
    lance:            ds.lance        === "1",
    powerField:       ds.powerField   === "1",
    melta:            ds.melta        === "1",
    sanctified:       ds.sanctified   === "1",
    force:            ds.force        === "1",
    extreme:          ds.extreme      === "1",
    extremeLevel:     parseInt(ds.extremeLevel || "0") || 0,
    ignoreDeflector:  ds.ignoreDeflector === "1",
    pointBlank:       ds.pointBlank   === "1",
    devastating:      parseInt(ds.devastating || "0") || 0,
    hordeHits:        parseInt(ds.hordeHits   || "0") || 0,
    meleeSize:        parseInt(ds.meleeSize ?? "-99"),
    subtype:          ds.subtype || "",
    cover:            parseInt(ds.cover || "0") || 0,
    blastHit:         ds.blast === "1",
    helpless:         ds.helpless === "1",
    critBonus:        parseInt(ds.critBonus || "0") || 0,
    shieldRatingPenalty: parseInt(ds.shieldRatingPenalty || "0") || 0,
    stunOnly:         ds.stunOnly === "1",
    changeRating:     parseInt(ds.changeRating || "0") || 0,
    baneRating:       parseInt(ds.baneRating   || "0") || 0,
    distortion:       ds.distortion === "1"
  };
}
