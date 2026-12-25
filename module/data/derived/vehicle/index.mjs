// module/data/derived/vehicle/index.mjs
// Оркестратор расчёта производных данных техники.

import { VEHICLE_ALTITUDE_BANDS } from "../../../constants/vehicle.mjs";
import { collectVehicleTraitFlags } from "./traits-effects.mjs";
import {
  resolveStationActor,
  readDriverOperateTotal,
  getVehicleCrewTalents,
  evaluateLegionCrewCompatibility
} from "./crew-operate.mjs";

const CHASSIS_BONUS = { wheeled: 10, tracked: 0, walker: 0, skimmer: 10, plane: 0 };
const AELDARI_FACTIONS = new Set(["asuryani", "drukhari", "harlequins", "exodites"]);

/**
 * Производные данные Техники: эффективная SPD (с учётом повреждений Ходовой и талантов экипажа),
 * дистанции хода, суммарный модификатор Маневрирования (Ходовая + повреждения + экипаж + высота),
 * унифицированные эффекты черт/снаряжения/опций/правил, броня по проекциям,
 * Operate водителя/пилота, активные таланты экипажа, эшелон высоты и признак Дредноута.
 */
export function prepareVehicleData(actor, system = actor.system) {
  const ch   = system.chassis || (system.chassis = {});
  const type = ch.type || "tracked";

  const tf = collectVehicleTraitFlags(actor, system);
  // Не перезаписываем сохранённое вручную system.openTopped — объединяем в derived.openTopped.
  const isOpenTopped = Boolean(system.openTopped || tf.openTopped);
  tf.openTopped = isOpenTopped;

  const dStates = Array.isArray(system.damageStates) ? system.damageStates : [];
  let damagePenalty = 0, firePenalty = 0, onFire = false, tracksBroken = false;
  for (const s of dStates) {
    const txt = typeof s === "string" ? s : String(s?.label || s?.name || s?.key || "");
    if (/Критическ.*Поврежд/i.test(txt)) damagePenalty -= 20;
    else if (/Тяж[её]л.*Поврежд/i.test(txt)) damagePenalty -= 10;
    if (/(?:^|[^а-яёa-z0-9_])Пожар(?!отуш)/i.test(txt) && !/Последствия Пожара/i.test(txt)) { onFire = true; damagePenalty -= 20; }
    else if (/Последствия Пожара/i.test(txt)) damagePenalty -= 10;
    if (/Прицельн.*Уничтож/i.test(txt)) firePenalty -= 20;
    if (/Ходовая.*(Сломан|Уничтож)/i.test(txt)) tracksBroken = true;
  }

  const structVal = Number(system.structure?.value) || 0;
  const structMax = Math.max(0, (Number(system.structure?.max) || 0) + tf.structureMod);
  const effSize   = (Number(system.size) || 0) + tf.sizeMod;

  const isAeldari = AELDARI_FACTIONS.has(system.faction) || system.book === "aeldari-tech";
  const isDaemonShell = Boolean(system.daemonShell?.enabled || system.houserule === "daemonShells");
  const isDreadnought = !isAeldari && !isDaemonShell && (
    system.dreadnought?.enabled === true
    || system.faction === "dreadnought"
    || /дредноут|dreadnought/i.test(`${actor?.name || ""} ${system.vehicleClass || ""}`)
  );

  // Таланты посаженного экипажа и пилота Дредноута.
  const ct = getVehicleCrewTalents(actor, system, {
    structureValue: structVal,
    structureMax: structMax,
    isDreadnought
  });

  // Эшелон высоты (ground / low / high / orbit).
  const rawAlt = String(system.altitude || "ground");
  const altKey = VEHICLE_ALTITUDE_BANDS[rawAlt] ? rawAlt : "ground";
  const altBand = VEHICLE_ALTITUDE_BANDS[altKey];
  const canFly = Boolean(
    type === "skimmer" || type === "plane"
    || tf.flyerRating > 0 || tf.vtol || tf.voidcraft || tf.orbitalDeployment
  );
  // Техника Небес: −10 к Маневренности за каждый Размер > 0 выше Приземной высоты.
  const craftAltManPenalty = (tf.craftOfHeavens && altKey !== "ground" && effSize > 0)
    ? (-effSize * 10)
    : 0;

  const stations = Array.isArray(system.stations) ? system.stations : [];
  const driverSeat = ["driver", "pilot"]
    .map(r => stations.find(s => s?.role === r && (s.uuid || s.actorUuid || s.actorId || s.actor)))
    .find(Boolean) || null;
  const driverActor = driverSeat ? resolveStationActor(driverSeat) : null;
  const legionCompat = evaluateLegionCrewCompatibility(driverActor, tf);

  const baseSpd = Number(ch.spd) || 0;
  const spdDmg  = Math.max(0, (Number(ch.spdDamage) || 0) - tf.spdDamageReduce);
  let effSpd    = Math.max(0, baseSpd + tf.spdMod + ct.spdBonus - spdDmg);
  if (tf.noMove || tracksBroken) effSpd = 0;

  const manoeuvreDmg = Math.max(0, Number(ch.manoeuvreDamage) || 0);
  const manoeuvreMod = (Number(system.manoeuvrability) || 0)
                     + (CHASSIS_BONUS[type] || 0)
                     - manoeuvreDmg + tf.manoeuvreMod + ct.manoeuvreBonus
                     + legionCompat.penalty + craftAltManPenalty + damagePenalty;

  const runMult  = type === "walker" ? 4 : 6;
  const fullMult = tf.fullMoveSpdMult > 0 ? tf.fullMoveSpdMult : 2;
  const fullMove = tf.smallMoveOnly ? effSpd : effSpd * fullMult;

  const strMod = Number(ch.strength) || 0;
  const unS    = (Number(ch.unnaturalS) || 0) + tf.unnaturalSMod + ct.unnaturalSBonus;
  const sBonus = Math.floor(strMod / 10) + unS;

  const vsMax     = Math.max(Number(system.voidShields?.max) || 0, tf.voidShieldsMax);
  const rawVsVal  = system.voidShields?.count;
  const rawVs     = (rawVsVal === undefined || rawVsVal === null || (typeof rawVsVal === "string" && !rawVsVal.trim()))
    ? vsMax
    : Number(rawVsVal);
  const vsCount = vsMax > 0
    ? Math.max(0, Math.min(vsMax, Number.isFinite(rawVs) ? rawVs : vsMax))
    : 0;

  const baseFront = Number(system.armour?.front) || 0;
  const baseSide  = Number(system.armour?.side)  || 0;
  const baseRear  = Number(system.armour?.rear)  || 0;
  const effFront  = Math.max(0, baseFront + tf.apFront + tf.apAll + ct.apAllBonus + ct.apFrontBonus);
  const effSide   = Math.max(0, baseSide  + tf.apSide  + tf.apAll + ct.apAllBonus);
  const effRear   = Math.max(0, baseRear  + tf.apRear  + tf.apAll + ct.apAllBonus);
  const effRoof   = tf.siege ? effFront : effSide;
  const effBottom = tf.siege ? effSide  : effRear;

  const seatedOperate = (driverActor && driverActor !== actor)
    ? readDriverOperateTotal(driverActor, type, tf.eldarWalker)
    : null;
  const manualOperate = Number(system.operate) || 0;
  const effectiveOperate = seatedOperate !== null
    ? seatedOperate
    : (manualOperate > 0 ? manualOperate : (tf.autonomousOperate || manualOperate));

  const effIgnoreTerrain = Boolean(tf.ignoreDifficultTerrain || ct.ignoreTerrainPenalty);
  if (effIgnoreTerrain) tf.ignoreDifficultTerrain = true;
  if (ct.reloadRapid) tf.reloadRapid = true;

  system.derived = {
    chassisType:  type,
    effSpd,
    spdDamaged:   spdDmg > 0,
    movement: { smallMove: effSpd, fullMove, run: effSpd * runMult },
    armour: { front: effFront, side: effSide, rear: effRear, roof: effRoof, bottom: effBottom },
    manoeuvreMod,
    damagePenalty,
    firePenalty:  firePenalty + damagePenalty,
    onFire,
    tracksBroken,
    voidShieldsMax: vsMax,
    voidShieldsActive: vsCount,
    swerveMod:    -effSize * 10 + (type === "tracked" ? -10 : 0) + tf.swerveMod + ct.swerveBonus + damagePenalty,
    swerveDisabled: tf.swerveDisabled || tf.noMove || tracksBroken,
    sizeMod:      tf.sizeMod,
    sizeTotal:    effSize,
    structureMod: tf.structureMod,
    structureMax: structMax,
    walker:       type === "walker",
    skimmer:      type === "skimmer",
    plane:        type === "plane",
    strengthBonus: sBonus,
    liftKg:       sBonus * 2,
    halfWrecked:  structMax > 0 && structVal <= 0,
    commandBonus: tf.commandBonus + ct.commandAuraBonus,
    mineAblative: tf.mineAblative,
    wsMod:        tf.wsMod + ct.wsBonus,
    bsMod:        tf.bsMod + ct.bsBonus,
    unnaturalSMod: tf.unnaturalSMod + ct.unnaturalSBonus,
    multipleArms: tf.multipleArms,
    orbitalDeployment: tf.orbitalDeployment,
    vectorThrusters: tf.vectorThrusters,
    openTopped:   isOpenTopped,
    openToppedCover: tf.openToppedCover,
    deflector:    tf.deflector,
    deflectorDaemonic: tf.deflectorDaemonic,
    ignoreCrewCrits:   tf.ignoreCrewCrits,
    autonomous:        tf.autonomous,
    autonomousBS:      tf.autonomousBS,
    autonomousOperate: tf.autonomousOperate,
    autonomousAwareness: tf.autonomousAwareness,
    holoField:         tf.holoField,
    flickerfield:      tf.flickerfield,
    rangedHitPenalty:  tf.rangedHitPenalty,
    sizeModHit:        tf.sizeModHit,
    nightShield:       tf.nightShield,
    warded:            tf.warded,
    haywireImmune:     tf.haywireImmune,
    wraithbone:        tf.wraithbone,
    swerveReroll:      Boolean(tf.swerveReroll || ct.swerveReroll),
    extraSwerveReaction: tf.extraSwerveReaction,
    eldarWalker:       tf.eldarWalker,
    apVsDaemons:       tf.apVsDaemons,
    apVsLaserCover:    tf.apVsLaserCover,
    extraArmourSave:   tf.extraArmourSave,
    fireResistBonus:   tf.fireResistBonus + ct.fireExtinguishBonus,
    terrainMod:        tf.terrainMod,
    trackCritMod:      tf.trackCritMod,
    ignoreWheelSpdDmg: tf.ignoreWheelSpdDmg,
    fearRating:        tf.fearRating,
    flyerRating:       tf.flyerRating,
    // Новые производные флаги P3.13 (черты, Щит Волнореза, эшелон высоты, экипаж)
    advancedControls:      tf.advancedControls,
    advancedTargeting:     tf.advancedTargeting,
    amphibious:            tf.amphibious,
    assaultRamp:           tf.assaultRamp,
    enclosed:              tf.enclosed,
    fallBreaks:            tf.fallBreaks,
    indestructibleChassis: tf.indestructibleChassis,
    landResupply:          tf.landResupply,
    legion:                tf.legion,
    legionSynergy:         legionCompat.synergy,
    legionPenalty:         legionCompat.penalty,
    legionNote:            legionCompat.note,
    multiLegged:           tf.multiLegged,
    multiTargeter:         tf.multiTargeter,
    onslaught:             tf.onslaught,
    sealed:                tf.sealed,
    sideHatches:           tf.sideHatches,
    superHeavy:            tf.superHeavy,
    voidcraft:             tf.voidcraft,
    vtol:                  tf.vtol,
    craftOfHeavens:        tf.craftOfHeavens,
    warOfHeavens:          tf.warOfHeavens,
    waveSerpentShield:     tf.waveSerpentShield,
    waveSerpentDischarged: tf.waveSerpentDischarged,
    waveSerpentDeflector:  tf.waveSerpentDeflector,
    waveSerpentStrength:   tf.waveSerpentStrength,
    altitude:              altKey,
    altitudeLabel:         altBand.label,
    altitudeRangedMod:     altBand.rangedFromGroundMod,
    canFly,
    critReduce:            ct.critReduce + (tf.indestructibleChassis ? 1 : 0),
    sarcophagusBonus:      ct.sarcophagusBonus,
    extraReaction:         ct.extraReaction,
    crewTalents:           ct,
    ramMods: {
      damageType:    tf.ramDamageType,
      pen:           tf.ramPen + ct.ramPen,
      bonusDice:     tf.ramBonusDice + ct.ramBonusDice,
      bonusFlat:     tf.ramBonusFlat + ct.ramBonusFlat,
      counterReduce: ct.ramCounterReduce,
      noDodgeBonus:  tf.ramNoDodgeBonus
    },
    effectiveOperate,
    isDreadnought,
    traitFlags:   tf
  };
}
