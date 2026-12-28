import { readNecronHit } from "../necrons/hit.mjs";
// module/hooks/dataset.mjs
// Извлечение целей, защищающегося актора и параметров урона из карточки чата.

import { WEAPON_PROPERTIES } from "../constants/weapon-properties.mjs";
import { safeUuidSync } from "../helpers/actor-resolve.mjs";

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

function parseDatasetWeaponProps(raw) {
  if (!raw) return undefined;
  let parsed = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try { parsed = JSON.parse(trimmed); } catch { return undefined; }
    } else {
      parsed = trimmed.split(",").map(s => s.trim()).filter(Boolean);
    }
  }
  if (Array.isArray(parsed)) {
    const out = [];
    for (const p of parsed.slice(0, 20)) {
      const key = typeof p === "string" ? p.trim() : (typeof p?.key === "string" ? p.key.trim() : "");
      if (key && WEAPON_PROPERTIES[key]) out.push(typeof p === "string" ? key : { ...p, key });
    }
    return out.length ? out : undefined;
  }
  if (parsed && typeof parsed === "object") {
    const out = {};
    let count = 0;
    for (const [k, v] of Object.entries(parsed)) {
      if (count >= 20) break;
      if (WEAPON_PROPERTIES[k]) { out[k] = Boolean(v); count++; }
    }
    return count > 0 ? out : undefined;
  }
  return undefined;
}

/** Цели атаки, сохранённые в карточке (uuid токенов). */
export const storedTargets = (message) => message?.getFlag?.("warhammer-dbc", "targets") || [];

/** Кто защищается: своя цель из карточки → свой выделенный токен. */
export function defenderActor(message) {
  const own = storedTargets(message).map(safeUuidSync).find(d => d?.actor?.isOwner);
  if (own?.actor) return own.actor;
  const ctrl = (canvas.tokens?.controlled || []).find(t => t?.actor?.isOwner);
  return ctrl?.actor || null;
}

/** Данные урона из data-атрибутов кнопки «Применить урон». */
export function dmgFromDataset(ds = {}) {
  const distortionRating = Math.max(0, safeInt(ds.distortionRating, 0) || safeInt(ds.distortion, 0));
  const rawCorrosive     = String(ds.corrosiveRating ?? ds.corrosive ?? "").trim();
  const corrosiveFormula = /^\d+\s*d\s*\d+(?:\s*[+-]\s*\d+)?$/i.test(rawCorrosive) ? rawCorrosive : "";
  const corrosiveRating  = corrosiveFormula ? 0 : Math.max(0, safeInt(rawCorrosive, 0));
  const cripplingRating  = Math.max(0, safeInt(ds.cripplingRating, 0) || safeInt(ds.crippling, 0));
  const piercingRating   = Math.max(0, safeInt(ds.piercingRating, 0) || safeInt(ds.piercing, 0));
  const basePenetration = safeOptNonNegInt(ds.basePenetration);
  const weaponProps = parseDatasetWeaponProps(ds.weaponProps);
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
    ignoreIncorporeal:   ds.ignoreIncorporeal === "1",
    ignoreCover:         ds.ignoreCover === "1",
    ignoreDaemonic:      ds.ignoreDaemonic === "1",
    ignoreNaturalArmour: ds.ignoreNaturalArmour === "1",
    ignoreStuffOfNightmares: ds.ignoreStuffOfNightmares === "1",
    reduceDaemonic:      Math.max(0, safeInt(ds.reduceDaemonic, 0)),
    ignoreTargetTb:      ds.ignoreTargetTb === "1",
    ignoreMeltaImmunity: ds.ignoreMeltaImmunity === "1",
    shieldOverloadBonus: Math.max(0, safeInt(ds.shieldOverloadBonus, 0)),
    ignoreDome:          ds.ignoreDome   === "1",
    ignoreHandShield:    ds.ignoreHandShield === "1",
    ignoreArmor:         ds.ignoreArmor  === "1",
    unsoakable:          ds.unsoakable   === "1",
    halfTargetTb:        ds.halfTargetTb === "1",
    tripleNetDamage:     ds.tripleNet    === "1",
    soakWithWp:          ds.soakWithWp   === "1",
    ignoreOrganicTb:     ds.ignoreOrganicTb === "1",
    bypassMeltaPen:      Math.max(0, safeInt(ds.bypassMeltaPen, 0)),
    unarmedAttack:       ds.unarmedAttack === "1",
    isMelee:             ds.isMelee === "1",
    ...(ds.attackVisible === "0" ? { attackVisible: false } : {}),
    nightMaskApplied:    ds.nightMaskApplied === "1",
    warpSoak:            ds.warpSoak     === "1",
    lance:               ds.lance        === "1",
    powerField:          ds.powerField   === "1",
    melta:               ds.melta        === "1",
    meltaDoubled:        ds.meltaDoubled === "1",
    calledShot:          ds.calledShot   === "1",
    deflagrate:          ds.deflagrate   === "1",
    sanctified:          ds.sanctified   === "1",
    force:               ds.force        === "1",
    tainted:             ds.tainted      === "1",
    isDaemon:            ds.isDaemon     === "1",
    isPsy:               ds.isPsy        === "1",
    template:            ds.template     === "1",
    extreme:             ds.extreme      === "1",
    extremeLevel:        Math.max(0, safeInt(ds.extremeLevel, 0)),
    ignoreDeflector:     ds.ignoreDeflector === "1",
    pointBlank:          ds.pointBlank   === "1",
    devastating:         Math.max(0, safeInt(ds.devastating, 0)),
    hordeHits:           Math.max(0, safeInt(ds.hordeHits, 0)),
    meleeSize:           safeInt(ds.meleeSize, -99),
    subtype:             ds.subtype || ds.damageSubtype || "",
    cover:               Math.max(0, safeInt(ds.cover, 0)),
    blastHit:            safeInt(ds.blast, 0) > 0,
    helpless:            ds.helpless === "1",
    critBonus:           safeInt(ds.critBonus, 0),
    shieldRatingPenalty: safeInt(ds.shieldRatingPenalty, 0),
    stunOnly:            ds.stunOnly === "1",
    changeRating:        Math.max(0, safeInt(ds.changeRating, 0)),
    baneRating:          Math.max(0, safeInt(ds.baneRating, 0)),
    painOnHit:           Math.max(0, safeInt(ds.painOnHit, 0)),
    painOnLiving:        Math.max(0, safeInt(ds.painLiving, 0)),
    painBonus:           Math.max(0, safeInt(ds.painBonus, 0)),
    naturalRoll:         Math.max(0, safeInt(ds.naturalRoll, 0)),
    isSplinter:          ds.isSplinter === "1",
    toxicRating:         Math.max(0, safeInt(ds.toxicRating, 0)),
    corrosiveRating,
    ...(corrosiveFormula ? { corrosiveFormula } : {}),
    cripplingRating,
    piercingRating,
    piercing:            piercingRating > 0,
    distortionRating,
    distortion:          distortionRating > 0
  };
  if (basePenetration !== undefined) out.basePenetration = basePenetration;
  if (ds.arenaHit) out.arenaHit = ds.arenaHit;
  if (weaponProps !== undefined) out.weaponProps = weaponProps;
  Object.assign(out,readNecronHit(ds));
  return out;
}
