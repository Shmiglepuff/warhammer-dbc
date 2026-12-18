// module/data/derived/vehicle/traits-effects.mjs
// Сбор флагов и числовых эффектов от черт, снаряжения, опций и правил техники.

import { actorItemsArray } from "../../../helpers/utils.mjs";

export function createEmptyVehicleTraitFlags() {
  return {
    openTopped: false, manoeuvreMod: 0, spdMod: 0, spdDamageReduce: 0, noMove: false,
    swerveDisabled: false, swerveMod: 0, swerveReroll: false, extraSwerveReaction: false,
    fullMoveSpdMult: 0, smallMoveOnly: false, ignoreDifficultTerrain: false,
    critHalved: false, trackHitsToHull: false, siege: false, reloadRapid: false,
    commandBonus: 0, repairBonus: 0,
    deflector: 0, deflectorDaemonic: false, ignoreCrewCrits: false,
    autonomous: false, autonomousBS: 0, autonomousOperate: 0, autonomousAwareness: 0,
    holoField: false, flickerfield: false, rangedHitPenalty: 0, sizeModHit: 0,
    nightShield: false, ceramite: false, conductive: false, warded: false,
    haywireImmune: false, wraithbone: false, eldarWalker: false,
    volatile: false, voidShieldsMax: 0, damageControl: false, heroicPresence: false,
    apFront: 0, apSide: 0, apRear: 0, apAll: 0, apVsDaemons: 0, apVsLaserCover: 0,
    extraArmourSave: 0, fireResistBonus: 0, terrainMod: 0, trackCritMod: 0,
    ignoreWheelSpdDmg: false, fearRating: 0, flyerRating: 0,
    sizeMod: 0, structureMod: 0, mineAblative: 0, wsMod: 0, bsMod: 0, unnaturalSMod: 0,
    multipleArms: 0, orbitalDeployment: false, vectorThrusters: false, openToppedCover: "",
    ramDamageType: "", ramPen: 0, ramBonusDice: 0, ramBonusFlat: 0, ramNoDodgeBonus: false,
    dozerBlade: false, spikes: false, trackGuards: false, extraArmour: false, fireSuppressors: false
  };
}

/** Применить грантованные трейты из `effects.grantTraits[]` к аккумулятору `tf`. */
export function applyGrantedTraits(tf, grantTraits) {
  if (!Array.isArray(grantTraits)) return;
  for (const raw of grantTraits) {
    const gt = String(raw || "");
    if (!gt) continue;
    if (/Warded|Огражд[её]н|Оберегаем/i.test(gt)) tf.warded = true;
    if (/Holofield|Голопол|Domino\s+Field|Домино\s+Пол/i.test(gt)) {
      tf.holoField = true;
      tf.flickerfield = true;
      tf.rangedHitPenalty = Math.min(tf.rangedHitPenalty, -20);
      tf.sizeModHit = Math.min(tf.sizeModHit, /Титаническ.*Голопол|Titanic.*Holofield/i.test(gt) ? -3 : -2);
    }
    if (/Flickerfield|Мерцающ/i.test(gt)) {
      tf.flickerfield = true;
      tf.rangedHitPenalty = Math.min(tf.rangedHitPenalty, -20);
      tf.sizeModHit = Math.min(tf.sizeModHit, -2);
    }
    if (/Night\s+Shield|Ночн.*Щит/i.test(gt)) tf.nightShield = true;
    if (/Wraithbone|Психокость/i.test(gt)) { tf.wraithbone = true; tf.haywireImmune = true; }
    if (/Open\s+Topped|Открыт/i.test(gt)) {
      tf.openTopped = true;
      const m = gt.match(/\(([^)]+)\)/);
      if (m && m[1]) tf.openToppedCover = m[1].trim();
    }
    if (/Siege|Осадн/i.test(gt)) tf.siege = true;
    if (/Reinforced\s+Armou?r|Укрепл[её]нн.*Брон/i.test(gt)) tf.critHalved = true;
    if (/Fast|Быстр/i.test(gt)) tf.fullMoveSpdMult = Math.max(tf.fullMoveSpdMult, 3);
    if (/Autonomous|Автономн/i.test(gt)) {
      tf.autonomous = true;
      const m3 = gt.match(/(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)/);
      if (m3) {
        tf.autonomousOperate   = Math.max(tf.autonomousOperate,   Number(m3[1]) || 0);
        tf.autonomousBS        = Math.max(tf.autonomousBS,        Number(m3[2]) || 0);
        tf.autonomousAwareness = Math.max(tf.autonomousAwareness, Number(m3[3]) || 0);
      } else {
        const m1 = gt.match(/\((\d+)\)/);
        if (m1) {
          const v = Number(m1[1]) || 0;
          tf.autonomousOperate   = Math.max(tf.autonomousOperate,   v);
          tf.autonomousBS        = Math.max(tf.autonomousBS,        v);
          tf.autonomousAwareness = Math.max(tf.autonomousAwareness, v);
        }
      }
    }
    if (/Multi-?Legged|Многоног/i.test(gt)) {
      const m = gt.match(/\((\d+)\)/);
      const n = m ? (Number(m[1]) || 0) : 1;
      if (n > 0) tf.spdDamageReduce = Math.max(tf.spdDamageReduce, n);
    }
    if (/Multiple\s+Arms|Множественн[а-яё]*\s+Рук/i.test(gt)) {
      const m = gt.match(/\((\d+)\)/);
      const n = m ? (Number(m[1]) || 0) : 2;
      if (n > 0) tf.multipleArms = Math.max(tf.multipleArms, n);
    }
    if (/Orbital\s+Deployment|Орбитальн[а-яё]*\s+Высадк/i.test(gt)) tf.orbitalDeployment = true;
    if (/Vector\s+Thrusters|Векторн[а-яё]*\s+Двигател/i.test(gt)) tf.vectorThrusters = true;
    if (/Fear|Страх/i.test(gt)) {
      const m = gt.match(/\((\d+)\)/);
      tf.fearRating = Math.max(tf.fearRating, m ? (Number(m[1]) || 1) : 1);
    }
    if (/Flyer|Пол[её]т|Летун/i.test(gt)) {
      const m = gt.match(/\((\d+)\)/);
      if (m) tf.flyerRating = Math.max(tf.flyerRating, Number(m[1]) || 0);
    }
    if (/Void\s+Shields?|Пустотн[а-яё]*\s+Щит/i.test(gt)) {
      const m = gt.match(/\((\d+)\)/);
      tf.voidShieldsMax = Math.max(tf.voidShieldsMax, m ? (Number(m[1]) || 1) : 1);
    }
    if (/Deflector|Дефлектор/i.test(gt)) {
      const m = gt.match(/\((\d+)\)/);
      if (m) tf.deflector = Math.max(tf.deflector, Number(m[1]) || 0);
    }
    if (/Eldar\s+Walker|Эльдарский\s+Шагоход/i.test(gt)) {
      tf.eldarWalker = true;
      tf.ignoreDifficultTerrain = true;
    }
  }
}

/** Применить структурированный объект `effects` (из vehicleTrait, vehicleGear, option, specialRule). */
export function applyEffectsBlock(tf, e, item = null) {
  if (!e || typeof e !== "object") return;
  const r1 = Number(item?.system?.rating)  || 0;
  const r2 = Number(item?.system?.rating2) || 0;
  const r3 = Number(item?.system?.rating3) || 0;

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
  if (e.ceramite)               tf.ceramite = true;
  if (e.conductive)             tf.conductive = true;
  if (e.warded)                 tf.warded = true;
  if (e.volatile)               tf.volatile = true;
  if (e.damageControl)          tf.damageControl = true;
  if (e.heroicPresence)         tf.heroicPresence = true;
  if (e.nightShield)            tf.nightShield = true;
  if (e.haywireImmune)          tf.haywireImmune = true;
  if (e.wraithbone)             { tf.wraithbone = true; tf.haywireImmune = true; }
  if (e.swerveReroll)           tf.swerveReroll = true;
  if (e.extraSwerveReaction)    tf.extraSwerveReaction = true;
  if (e.eldarWalker)            { tf.eldarWalker = true; tf.ignoreDifficultTerrain = true; }
  if (e.ignoreWheelSpdDmg)      tf.ignoreWheelSpdDmg = true;
  if (e.dozerDeflect)           tf.dozerBlade = true;

  if (e.holoField) {
    tf.holoField = true;
    tf.flickerfield = true;
    tf.rangedHitPenalty = Math.min(tf.rangedHitPenalty, -20);
    tf.sizeModHit = Math.min(tf.sizeModHit, -2);
  }
  if (e.flickerfield) {
    tf.flickerfield = true;
    tf.rangedHitPenalty = Math.min(tf.rangedHitPenalty, -20);
    tf.sizeModHit = Math.min(tf.sizeModHit, -2);
  }
  if (Number(e.rangedHitPenalty) < 0) tf.rangedHitPenalty = Math.min(tf.rangedHitPenalty, Number(e.rangedHitPenalty));
  if (Number(e.sizeModHit) < 0)       tf.sizeModHit = Math.min(tf.sizeModHit, Number(e.sizeModHit));

  if (e.voidShields) tf.voidShieldsMax = Math.max(tf.voidShieldsMax, r1 || Number(e.voidShields) || 1);
  if (e.deflectorShield || Number(e.deflector) > 0) {
    const x = Math.max(Number(e.deflector) || 0, e.deflectorShield ? r1 : 0);
    if (x > tf.deflector) {
      tf.deflector = x;
      tf.deflectorDaemonic = !!e.deflectorDaemonic;
    }
  }

  if (e.autonomous || Number(e.autonomousStat) > 0) {
    const autoStat = Number(e.autonomousStat) || 0;
    tf.autonomous = true;
    tf.autonomousOperate   = Math.max(tf.autonomousOperate,   r1 || Number(e.autonomousOperate)   || autoStat);
    tf.autonomousBS        = Math.max(tf.autonomousBS,        r2 || Number(e.autonomousBS)        || autoStat);
    tf.autonomousAwareness = Math.max(tf.autonomousAwareness, r3 || Number(e.autonomousAwareness) || autoStat);
  }

  tf.apFront        += Number(e.apFront)        || 0;
  tf.apSide         += Number(e.apSide)         || 0;
  tf.apRear         += Number(e.apRear)         || 0;
  tf.apAll          += Number(e.apAll)          || 0;
  tf.apVsDaemons    += Number(e.apVsDaemons)    || 0;
  tf.apVsLaserCover  = Math.max(tf.apVsLaserCover, Number(e.apVsLaserCover) || 0);

  tf.manoeuvreMod    += Number(e.manoeuvreMod)    || 0;
  tf.spdMod          += Number(e.spdMod)          || 0;
  tf.swerveMod       += Number(e.swerveMod)       || 0;
  tf.commandBonus    += Number(e.commandBonus)    || 0;
  tf.repairBonus     += Number(e.repairBonus)     || 0;
  tf.terrainMod      += Number(e.terrainMod)      || 0;
  tf.trackCritMod    += Number(e.trackCritMod)    || 0;
  tf.fireResistBonus += Number(e.fireResistBonus) || 0;
  tf.sizeMod         += Number(e.sizeMod)         || 0;
  tf.structureMod    += Number(e.structureMod)    || 0;
  tf.mineAblative    += Number(e.mineAblative)    || 0;
  tf.wsMod           += Number(e.wsMod)           || 0;
  tf.bsMod           += Number(e.bsMod)           || 0;
  tf.unnaturalSMod   += Number(e.unnaturalSMod)   || 0;
  if (e.spdDamageReduce !== undefined && e.spdDamageReduce !== null && Number(e.spdDamageReduce) > 0) {
    const red = r1 || Number(e.spdDamageReduce) || 0;
    if (red > 0) tf.spdDamageReduce = Math.max(tf.spdDamageReduce, red);
  }

  if (Number(e.extraArmourSave) > 0) {
    const sv = Number(e.extraArmourSave);
    tf.extraArmourSave = tf.extraArmourSave > 0 ? Math.min(tf.extraArmourSave, sv) : sv;
    tf.extraArmour = true;
  }
  if (Number(e.fireResistBonus) > 0) tf.fireSuppressors = true;
  if (Number(e.trackCritMod) < 0) tf.trackGuards = true;

  const fm = Number(e.fullMoveSpdMult) || 0;
  if (fm > tf.fullMoveSpdMult) tf.fullMoveSpdMult = fm;

  if (Number(e.fearRating) > 0) tf.fearRating = Math.max(tf.fearRating, r1 || Number(e.fearRating) || 0);
  if (e.flyer || Number(e.flyerRating) > 0) tf.flyerRating = Math.max(tf.flyerRating, r1 || Number(e.flyerRating) || 0);

  const rPen = Number(e.ramPen) || 0;
  if (e.ramDamageType && (!tf.ramDamageType || rPen >= tf.ramPen)) tf.ramDamageType = String(e.ramDamageType);
  if (rPen > tf.ramPen) tf.ramPen = rPen;
  tf.ramBonusDice += Number(e.ramBonusDice) || 0;
  tf.ramBonusFlat += Number(e.ramBonusFlat) || 0;
  if (e.ramNoDodgeBonus) tf.ramNoDodgeBonus = true;

  applyGrantedTraits(tf, e.grantTraits);
}

/** Собрать агрегированные флаги черт/снаряжения/опций/правил техники. */
export function collectVehicleTraitFlags(actor, system) {
  const tf = createEmptyVehicleTraitFlags();

  for (const it of actorItemsArray(actor)) {
    if (it.type === "vehicleGear") {
      if (it.system?.active === false) continue;
      const e = it.system?.effects || {};
      const n = String(it.name || "");
      applyEffectsBlock(tf, e, it);

      if (/Dozer Blade|Отвал|Mine Plow|Минный Плуг/i.test(n)) {
        tf.dozerBlade = true;
        if (!Number(e.terrainMod)) tf.terrainMod += 10;
      }
      if (/Spikes|Шип/i.test(n)) {
        tf.spikes = true;
        if (!e.ramDamageType && !tf.ramDamageType) tf.ramDamageType = "rending";
        if (!Number(e.ramPen)) tf.ramPen = Math.max(tf.ramPen, 2);
        tf.ramNoDodgeBonus = true;
      }
      if (/Track Guards|Защита Гусениц/i.test(n)) {
        tf.trackGuards = true;
        if (!Number(e.trackCritMod)) tf.trackCritMod -= 2;
      }
      if (/Extra Armour|Доп(\.|олнительная)? Брон/i.test(n)) {
        tf.extraArmour = true;
        if (!Number(e.extraArmourSave)) tf.extraArmourSave = tf.extraArmourSave > 0 ? Math.min(tf.extraArmourSave, 5) : 5;
      }
      if (/Fire Suppressor|Распылител|Пожаротуш|Sprinkler/i.test(n)) {
        tf.fireSuppressors = true;
        if (!Number(e.fireResistBonus)) tf.fireResistBonus += 20;
      }
      if (/Foamed Wheels|Запен[её]нн.*Кол[её]с/i.test(n)) tf.ignoreWheelSpdDmg = true;
      if (/Спектральн.*Пол|Spectral\s+Field/i.test(n) && !Number(e.apVsLaserCover)) {
        tf.apVsLaserCover = Math.max(tf.apVsLaserCover, 20);
      }
      continue;
    }

    if (it.type !== "vehicleTrait") continue;
    const e = it.system?.effects || {};
    const nm = String(it.name || "");
    applyEffectsBlock(tf, e, it);

    if (/Ceramite|Керамит/i.test(nm)) tf.ceramite = true;
    if (/Conductive|Проводящ/i.test(nm)) tf.conductive = true;
    if (/Warded|Огражд[её]н|Оберегаем|Заговор/i.test(nm)) tf.warded = true;
    if (/Volatile|Взрывоопас/i.test(nm)) tf.volatile = true;
    if (/Damage Control|Контроль Поврежд|Саморемонт/i.test(nm)) tf.damageControl = true;
    if (/Heroic Presence|Героическ/i.test(nm)) tf.heroicPresence = true;
    if (/Void Shield|Пустотн.*Щит/i.test(nm)) {
      tf.voidShieldsMax = Math.max(tf.voidShieldsMax, Number(it.system?.rating) || 1);
    }
    if (/Holofield|Голопол|Domino\s+Field|Домино\s+Пол/i.test(nm)) {
      tf.holoField = true;
      tf.flickerfield = true;
      tf.rangedHitPenalty = Math.min(tf.rangedHitPenalty, -20);
      tf.sizeModHit = Math.min(tf.sizeModHit, /Титаническ.*Голопол|Titanic.*Holofield/i.test(nm) ? -3 : -2);
    }
    if (/Flickerfield|Мерцающ/i.test(nm)) {
      tf.flickerfield = true;
      tf.rangedHitPenalty = Math.min(tf.rangedHitPenalty, -20);
      tf.sizeModHit = Math.min(tf.sizeModHit, -2);
    }
    if (/Night\s+Shield|Ночн.*Щит/i.test(nm)) tf.nightShield = true;
    if (/Wraithbone|Психокость/i.test(nm)) { tf.wraithbone = true; tf.haywireImmune = true; }
    if (/Craft of Heavens|Техника Небес|War of Heavens|Война Небес/i.test(nm)) {
      tf.swerveReroll = true;
      tf.extraSwerveReaction = true;
    }
    if (/Eldar Walker|Эльдарский Шагоход/i.test(nm)) {
      tf.eldarWalker = true;
      tf.ignoreDifficultTerrain = true;
    }
    if (/Fear|Страх/i.test(nm)) {
      tf.fearRating = Math.max(tf.fearRating, Number(it.system?.rating) || Number(e.fearRating) || 1);
    }
    if (/Flyer|Пол[её]т/i.test(nm)) {
      tf.flyerRating = Math.max(tf.flyerRating, Number(it.system?.rating) || Number(e.flyerRating) || 0);
    }
    if (/Multi-?Legged|Многоног/i.test(nm) && !(Number(e.spdDamageReduce) > 0)) {
      const red = Number(it.system?.rating) || 0;
      if (red > 0) tf.spdDamageReduce = Math.max(tf.spdDamageReduce, red);
    }
  }

  for (const opt of (Array.isArray(system.options) ? system.options : [])) {
    if (opt?.active === true && opt.effects) applyEffectsBlock(tf, opt.effects);
  }
  const allRules = [
    ...(Array.isArray(system.factionRules) ? system.factionRules : []),
    ...(Array.isArray(system.specialRules) ? system.specialRules : [])
  ];
  for (const r of allRules) {
    if (!r) continue;
    if (r.effects) applyEffectsBlock(tf, r.effects);
    const rn = String(r.name || "");
    if (/Голополе Эльдар|Титаническое Голополе|Мерцающее Поле Друкхари|Домино Поле Арлекинов/i.test(rn)) {
      tf.holoField = true;
      tf.flickerfield = true;
      tf.rangedHitPenalty = Math.min(tf.rangedHitPenalty, -20);
      tf.sizeModHit = Math.min(tf.sizeModHit, /Титаническ.*Голопол/i.test(rn) ? -3 : -2);
    }
    if (/Психокость/i.test(rn)) { tf.wraithbone = true; tf.haywireImmune = true; }
    if (/Техника Небес|Война Небес|Техника Войны Небес/i.test(rn)) {
      tf.swerveReroll = true;
      tf.extraSwerveReaction = true;
    } else if (/Сверхъестественная ловкость техники Аэльдари/i.test(rn)) {
      tf.swerveReroll = true;
    }
    if (/Эльдарский Шагоход/i.test(rn)) { tf.eldarWalker = true; tf.ignoreDifficultTerrain = true; }
    if (/Энергополе Шагохода/i.test(rn) && 35 > tf.deflector) { tf.deflector = 35; tf.deflectorDaemonic = false; }
    if (/Волнорез/i.test(rn) && 30 > tf.deflector)           { tf.deflector = 30; tf.deflectorDaemonic = false; }
    if (/Энергополе Вампира/i.test(rn) && 60 > tf.deflector) { tf.deflector = 60; tf.deflectorDaemonic = false; }
    if (/Медные Руны Кхорна/i.test(rn)) tf.warded = true;
  }

  return tf;
}
