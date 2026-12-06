// module/data/derived/vehicle.mjs

/**
 * Производные данные Техники: эффективная SPD (с учётом повреждений Ходовой),
 * дистанции хода, суммарный модификатор Маневрирования (Ходовая + повреждения),
 * состояние (полуразрушена при Структуре ≤ 0).
 */
export function prepareVehicleData(actor, system = actor.system) {
  const ch   = system.chassis || (system.chassis = {});
  const type = ch.type || "tracked";

  const tf = {
    openTopped: false, manoeuvreMod: 0, spdMod: 0, spdDamageReduce: 0, noMove: false,
    swerveDisabled: false, fullMoveSpdMult: 0, smallMoveOnly: false, ignoreDifficultTerrain: false,
    critHalved: false, trackHitsToHull: false, siege: false, reloadRapid: false,
    commandBonus: 0, repairBonus: 0,
    deflector: 0, deflectorDaemonic: false, ignoreCrewCrits: false,
    autonomous: false, autonomousBS: 0, autonomousOperate: 0, autonomousAwareness: 0,
    flickerfield: false, ceramite: false, conductive: false, warded: false,
    volatile: false, voidShieldsMax: 0, damageControl: false, heroicPresence: false,
    dozerBlade: false, spikes: false, trackGuards: false, extraArmour: false, fireSuppressors: false
  };
  for (const it of (actor?.items || [])) {
    if (it.type === "vehicleGear") {
      if (it.system?.active === false) continue;
      const n = String(it.name || "");
      if (/Dozer Blade|Отвал/i.test(n)) tf.dozerBlade = true;
      if (/Spikes|Шип/i.test(n)) tf.spikes = true;
      if (/Track Guards|Защита Гусениц/i.test(n)) tf.trackGuards = true;
      if (/Extra Armour|Доп(\.|олнительная)? Брон/i.test(n)) tf.extraArmour = true;
      if (/Fire Suppressor|Распылител|Пожаротуш/i.test(n)) tf.fireSuppressors = true;
      continue;
    }
    if (it.type !== "vehicleTrait") continue;
    const e = it.system.effects || {};
    const nm = String(it.name || "");
    if (e.openTopped)             tf.openTopped = true;
    if (e.noMove)                 tf.noMove = true;
    if (e.swerveDisabled)         tf.swerveDisabled = true;
    if (e.smallMoveOnly)          tf.smallMoveOnly = true;
    if (e.ignoreDifficultTerrain) tf.ignoreDifficultTerrain = true;
    if (e.critHalved)             tf.critHalved = true;
    if (e.trackHitsToHull)        tf.trackHitsToHull = true;
    if (e.siege)                  tf.siege = true;
    if (e.reloadRapid)            tf.reloadRapid = true;
    if (e.ignoreCrewCrits)        tf.ignoreCrewCrits = true;
    if (e.flickerfield)           tf.flickerfield = true;
    if (e.ceramite || /Ceramite|Керамит/i.test(nm)) tf.ceramite = true;
    if (e.conductive || /Conductive|Проводящ/i.test(nm)) tf.conductive = true;
    if (e.warded || /Warded|Оберегаем|Заговор/i.test(nm)) tf.warded = true;
    if (e.volatile || /Volatile|Взрывоопас/i.test(nm)) tf.volatile = true;
    if (e.damageControl || /Damage Control|Контроль Поврежд/i.test(nm)) tf.damageControl = true;
    if (e.heroicPresence || /Heroic Presence|Героическ/i.test(nm)) tf.heroicPresence = true;
    if (e.voidShields || /Void Shield|Пустотн.*Щит/i.test(nm)) {
      tf.voidShieldsMax = Math.max(tf.voidShieldsMax, Number(it.system.rating) || 1);
    }
    if (e.deflectorShield) {
      const x = Number(it.system.rating) || 0;
      if (x > tf.deflector) { tf.deflector = x; tf.deflectorDaemonic = !!e.deflectorDaemonic; }
    }
    if (e.autonomous) {
      tf.autonomous = true;
      tf.autonomousOperate   = Math.max(tf.autonomousOperate,   Number(it.system.rating)  || 0);
      tf.autonomousBS        = Math.max(tf.autonomousBS,        Number(it.system.rating2) || 0);
      tf.autonomousAwareness = Math.max(tf.autonomousAwareness, Number(it.system.rating3) || 0);
    }
    tf.manoeuvreMod    += Number(e.manoeuvreMod)    || 0;
    tf.spdMod          += Number(e.spdMod)          || 0;
    if (e.spdDamageReduce !== undefined || /Multi-Legged|Многоног/i.test(nm)) {
      tf.spdDamageReduce += (Number(it.system.rating) || Number(e.spdDamageReduce) || 0);
    }
    tf.commandBonus    += Number(e.commandBonus)    || 0;
    tf.repairBonus     += Number(e.repairBonus)     || 0;
    const fm = Number(e.fullMoveSpdMult) || 0;
    if (fm > tf.fullMoveSpdMult) tf.fullMoveSpdMult = fm;
  }
  system.openTopped = tf.openTopped;

  const dStates = Array.isArray(system.damageStates) ? system.damageStates : [];
  let damagePenalty = 0, firePenalty = 0, onFire = false, tracksBroken = false;
  for (const s of dStates) {
    const txt = typeof s === "string" ? s : String(s?.label || s?.name || s?.key || "");
    if (/Критическ.*Поврежд/i.test(txt)) damagePenalty -= 20;
    else if (/Тяж[её]л.*Поврежд/i.test(txt)) damagePenalty -= 10;
    if (/^Пожар\b|\bПожар(?!отуш)/i.test(txt) && !/Последствия Пожара/i.test(txt)) { onFire = true; damagePenalty -= 20; }
    else if (/Последствия Пожара/i.test(txt)) damagePenalty -= 10;
    if (/Прицельн.*Уничтож/i.test(txt)) firePenalty -= 20;
    if (/Ходовая.*(Сломан|Уничтож)/i.test(txt)) tracksBroken = true;
  }

  const baseSpd = Number(ch.spd) || 0;
  const spdDmg  = Math.max(0, (Number(ch.spdDamage) || 0) - tf.spdDamageReduce);
  let effSpd    = Math.max(0, baseSpd + tf.spdMod - spdDmg);
  if (tf.noMove || tracksBroken) effSpd = 0;

  const CHASSIS_BONUS = { wheeled: 10, tracked: 0, walker: 0, skimmer: 10, plane: 0 };
  const manoeuvreDmg  = Math.max(0, Number(ch.manoeuvreDamage) || 0);
  const manoeuvreMod  = (Number(system.manoeuvrability) || 0)
                      + (CHASSIS_BONUS[type] || 0)
                      - manoeuvreDmg + tf.manoeuvreMod + damagePenalty;

  const runMult = type === "walker" ? 4 : 6;
  const fullMult = tf.fullMoveSpdMult > 0 ? tf.fullMoveSpdMult : 2;
  const fullMove = tf.smallMoveOnly ? effSpd : effSpd * fullMult;

  const strMod = Number(ch.strength) || 0;
  const unS    = Number(ch.unnaturalS) || 0;
  const sBonus = Math.floor(strMod / 10) + unS;

  const structVal = Number(system.structure?.value) || 0;
  const structMax = Number(system.structure?.max) || 0;
  const vsMax = Math.max(Number(system.voidShields?.max) || 0, tf.voidShieldsMax);
  const vsCount = vsMax > 0 ? Math.min(vsMax, Number(system.voidShields?.count ?? vsMax)) : 0;

  system.derived = {
    chassisType:  type,
    effSpd,
    spdDamaged:   spdDmg > 0,
    movement: {
      smallMove: effSpd,
      fullMove,
      run:       effSpd * runMult
    },
    manoeuvreMod,
    damagePenalty,
    firePenalty:  firePenalty + damagePenalty,
    onFire,
    tracksBroken,
    voidShieldsMax: vsMax,
    voidShieldsActive: vsCount,
    swerveMod:    -(Number(system.size) || 0) * 10 + (type === "tracked" ? -10 : 0) + damagePenalty,
    swerveDisabled: tf.swerveDisabled || tf.noMove || tracksBroken,
    walker:       type === "walker",
    skimmer:      type === "skimmer",
    plane:        type === "plane",
    strengthBonus: sBonus,
    liftKg:       sBonus * 2,
    halfWrecked:  structMax > 0 && structVal <= 0,
    deflector:    tf.deflector,
    deflectorDaemonic: tf.deflectorDaemonic,
    ignoreCrewCrits:   tf.ignoreCrewCrits,
    autonomous:        tf.autonomous,
    autonomousBS:      tf.autonomousBS,
    autonomousOperate: tf.autonomousOperate,
    autonomousAwareness: tf.autonomousAwareness,
    flickerfield:      tf.flickerfield,
    traitFlags:   tf
  };
}
