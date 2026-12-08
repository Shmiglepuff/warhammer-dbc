// module/hooks/dataset.mjs
// Извлечение целей, защищающегося актора и параметров урона из карточки чата.

/** NaN-безопасный парсер целых чисел из data-атрибутов. */
function safeInt(v, fallback = 0) {
  if (v === undefined || v === null || v === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

/** NaN-безопасный парсер необязательного целого числа (undefined, если не задано). */
function safeOptNonNegInt(v) {
  if (v === undefined || v === null || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : undefined;
}

/** Безопасный fromUuidSync без исключений. */
function safeUuidSync(u) {
  if (!u || typeof globalThis.fromUuidSync !== "function") return null;
  try { return globalThis.fromUuidSync(u); } catch { return null; }
}

/** Цели атаки, сохранённые в карточке (uuid токенов). */
export const storedTargets = (message) => message?.getFlag?.("warhammer-dbc", "targets") || [];

/** Кто защищается: своя цель из карточки → выделенный токен. */
export function defenderActor(message) {
  const own = storedTargets(message).map(safeUuidSync).find(d => d?.actor?.isOwner);
  return own?.actor || canvas.tokens?.controlled?.[0]?.actor || null;
}

/** Данные урона из data-атрибутов кнопки «Применить урон». */
export function dmgFromDataset(ds = {}) {
  const distortionRating = Math.max(0, safeInt(ds.distortion, 0));
  const basePenetration = safeOptNonNegInt(ds.basePenetration);
  const out = {
    rawDamage:           Math.max(0, safeInt(ds.damage, 0)),
    penetration:         Math.max(0, safeInt(ds.penetration, 0)),
    damageType:          ds.damageType  || "impact",
    hitLocation:         ds.hitLocation || "Торс",
    side:                ds.vehicleSide || "",
    weaponName:          ds.weaponName  || "",
    attackerName:        ds.attacker    || "",
    attackerTokenUuid:   ds.attackerToken || "",
    felling:             Math.max(0, safeInt(ds.felling, 0)),
    primitive:           ds.primitive    === "1",
    ignoreShield:        ds.ignoreShield === "1",
    ignoreDome:          ds.ignoreDome   === "1",
    ignoreHandShield:    ds.ignoreHandShield === "1",
    warpSoak:            ds.warpSoak     === "1",
    lance:               ds.lance        === "1",
    powerField:          ds.powerField   === "1",
    melta:               ds.melta        === "1",
    meltaDoubled:        ds.meltaDoubled === "1",
    calledShot:          ds.calledShot   === "1",
    deflagrate:          ds.deflagrate   === "1",
    sanctified:          ds.sanctified   === "1",
    force:               ds.force        === "1",
    extreme:             ds.extreme      === "1",
    extremeLevel:        Math.max(0, safeInt(ds.extremeLevel, 0)),
    ignoreDeflector:     ds.ignoreDeflector === "1",
    pointBlank:          ds.pointBlank   === "1",
    devastating:         Math.max(0, safeInt(ds.devastating, 0)),
    hordeHits:           Math.max(0, safeInt(ds.hordeHits, 0)),
    meleeSize:           safeInt(ds.meleeSize, -99),
    subtype:             ds.subtype || "",
    cover:               Math.max(0, safeInt(ds.cover, 0)),
    blastHit:            ds.blast === "1",
    helpless:            ds.helpless === "1",
    critBonus:           safeInt(ds.critBonus, 0),
    shieldRatingPenalty: safeInt(ds.shieldRatingPenalty, 0),
    stunOnly:            ds.stunOnly === "1",
    changeRating:        Math.max(0, safeInt(ds.changeRating, 0)),
    baneRating:          Math.max(0, safeInt(ds.baneRating, 0)),
    distortionRating,
    distortion:          distortionRating > 0
  };
  if (basePenetration !== undefined) out.basePenetration = basePenetration;
  return out;
}
