import { modifier as aet } from "../../constants/necrons/runtime.mjs";
import { isShard, shardFor } from "../../necrons/shard.mjs";
import { combatKey } from "../../necrons/reconstruction.mjs";
import { servitorSoak } from "../../mechanicum/servitor-passives.mjs";
import { chaosNetDamage } from "../../elite/chaos-passives.mjs";
import { actorSuperArmour, actorMachineRating } from "../../constants/necrons/core.mjs";
import { gauss, erosion, hitTraits } from "../../necrons/hit.mjs";
// module/combat/damage/absorption.mjs
// Чистый (без БД и UI) расчёт поглощения урона: AP, Pen, Melta/Ceramite, Lance,
// Primitive, Flak, Cover, Hand-Shield, Power-Armour, Warp-Soak, Felling, T.b.

import { talentDamageIn } from "../../constants/talent-mechanics.mjs";
import { resolveCombatTraits } from "../../constants/combat-traits-mechanics.mjs";
import { archetypeDamageIn } from "../../constants/archetype-passives.mjs";
import { loyalistEliteWave5DamageIn } from "../../constants/loyalist-elites-wave5.mjs";
import { wave5EliteDamageIn } from "../../constants/elites-wave5-passives.mjs";
import { wave6DamageIn } from "../../constants/legion-curses-subraces.mjs";
import { unnaturalRating } from "../../helpers/test.mjs";
import { physiology } from "../../helpers/physiology.mjs";
import { esc } from "../../helpers/html.mjs";
import { isHelmetOffEffective } from "../../constants/power-armour-history.mjs";
import { shieldBlastBonusByLocation } from "../hand-shield.mjs";

export const LOCATION_TO_ARMOR = Object.freeze({
  "Голова":           "head",
  "Торс":             "body",
  "П. Рука":          "rightArm",
  "Л. Рука":          "leftArm",
  "Правая рука":      "rightArm",
  "Левая рука":       "leftArm",
  "Рука":             "rightArm",
  "П. Нога":          "rightLeg",
  "Л. Нога":          "leftLeg",
  "Правая нога":      "rightLeg",
  "Левая нога":       "leftLeg",
  "Нога":             "rightLeg",
  "Сочленение / Шея": "head",
  "Глаз (Голова)":    "head"
});

export const SIDE_RU = Object.freeze({
  front: "Лобовая",
  side: "Бортовая",
  rear: "Кормовая"
});

/** Сторона брони техники по взаимному положению (стр. 270). */
export function vehicleSideFrom(vehToken, fromToken) {
  const v = vehToken?.object ?? vehToken, a = fromToken?.object ?? fromToken;
  if (!v?.center || !a?.center) return "";
  const dx = a.center.x - v.center.x, dy = a.center.y - v.center.y;
  if (!dx && !dy) return "";
  const rot = Number(v.document?.rotation) || 0;
  const ang = Math.atan2(dx, -dy) * 180 / Math.PI;
  const rel = ((ang - rot) % 360 + 540) % 360 - 180;
  const abs = Math.abs(rel);
  return abs <= 45 ? "front" : abs >= 135 ? "rear" : "side";
}

export function lookupVsSub(vsSub, sub) {
  if (!vsSub || typeof vsSub !== "object" || !sub) return 0;
  const low = String(sub).toLowerCase();
  for (const [k, v] of Object.entries(vsSub)) {
    if (String(k).toLowerCase() === low) return Number(v) || 0;
  }
  return 0;
}

/**
 * Чистый расчёт поглощения и непоглощённого урона для персонажа/демона (без БД и диалогов).
 * Если на броне есть ослабленный тыл (absorption.rear), caller предварительно разрешает `rearAttack`.
 */
export function calculateDamageAbsorption(actor, damageData = {}, { rearAttack = false } = {}) {
  const {
    penetration = 0,
    damageType = "impact",
    hitLocation = "Торс",
    weaponName = "",
    felling = 0,
    primitive = false,
    warpSoak = false,
    lance = false,
    powerField = false,
    melta = false,
    sanctified = false,
    ignoreHandShield = false,
    force = false,
    extreme: extremeIn = false,
    subtype = "",
    cover = 0,
    blastHit = false,
    helpless = false,
    changeRating = 0,
    distortion = false,
    distortionRating = 0,
    unsoakable = false,
    halfTargetTb = false,
    tripleNetDamage = false,
    soakWithWp = false,
    ignoreOrganicTb = false,
    bypassMeltaPen = 0,
    unarmedAttack = false
  } = damageData;

  const distRating = Math.max(0, Number(distortionRating) || (typeof distortion === "number" ? distortion : (distortion ? 1 : 0)));
  const hasDistortion = distRating > 0;
  const baseRawDamage = Math.max(0, Number(damageData.rawDamage) || 0);
  let rawDamage = helpless ? baseRawDamage * 2 : baseRawDamage;
  let extreme = Boolean(extremeIn);

  const system     = actor.system || {};
  const absorption = system.absorption || {};
  const armorKey   = LOCATION_TO_ARMOR[hitLocation] || "body";
  const isJoint    = hitLocation === "Сочленение / Шея";
  const isEye      = hitLocation === "Глаз (Голова)";
  const sub        = String(subtype || "").toLowerCase();
  const phys       = physiology(actor);
  const dmgIn      = talentDamageIn(actor);
  const ct         = resolveCombatTraits(actor);
  const armorNotes = [];

  const weaponPropsList = Array.isArray(damageData.weaponProps)
    ? damageData.weaponProps.map(p => (typeof p === "string" ? p : p?.key)).filter(Boolean)
    : typeof damageData.weaponProps === "string"
      ? damageData.weaponProps.split(",").map(s => s.trim()).filter(Boolean)
      : [];
  const hasWeaponProp = (k) => weaponPropsList.includes(k);

  if (isShard(actor) && ["pistol","basic","thrown"].includes(damageData.weaponClass) &&
      !unsoakable && !force && !warpSoak && !hasDistortion && !melta && !lance && felling<4 &&
      !damageData.antiArmourRating && !damageData.antiCtan && !damageData.destroyer && penetration<99 && !(damageData.fromPsy && damageData.psyRating>=4)) {
    rawDamage=Math.max(0,rawDamage-5);
    armorNotes.push("Фрагментация Материи: −5");
  }
  // Робы Мучения (Слаанеш): +1 входящий урон в тело и конечности (любые попадания кроме головы).
  if (absorption.chaosTorment && !unsoakable && armorKey !== "head" && rawDamage > 0) {
    rawDamage += 1;
    armorNotes.push("Робы Мучения (Слаанеш): +1 входящий урон в тело/конечности");
  }

  let tb;
  let armorAP;
  let effArmorAP;
  let totalAbsorption;
  let effectivePenetration = Math.max(0, Number(penetration) || 0);
  const isRearAttack = Boolean(rearAttack);

  // Иммунитет к Выгоранию (Deflagrate, напр. Керамит): отменяет урон от Выгорания.
  const isDeflagrateHit = Boolean(damageData.deflagrate) || /Выгорание|Deflagrate/i.test(String(weaponName || ""));
  if (absorption.immuneDeflagrate && isDeflagrateHit) {
    rawDamage = 0;
    extreme = false;
    armorNotes.push("Керамит: иммунитет к Выгоранию (Deflagrate) — урон отменён");
  }

  // Био-Плавильня Best #2 (Термальная броня) ИЛИ Самосожжение (Immortolator): иммунитет к E(Fl).
  if ((absorption.immuneFl || dmgIn.immortolatorActive) && sub === "fl" && rawDamage > 0) {
    rawDamage = 0;
    extreme = false;
    armorNotes.push(dmgIn.immortolatorActive
      ? "Самосожжение (Immortolator): иммунитет к E(Fl) — урон отменён"
      : "Термальная броня (Био-Плавильня): иммунитет к E(Fl) — урон отменён");
  } else if (dmgIn.immortolatorActive && damageType === "energy" && sub !== "fl" && rawDamage > 0) {
    const beforeImm = rawDamage;
    rawDamage = Math.floor(rawDamage / 2);
    armorNotes.push(`Самосожжение (Immortolator): прочий E урон ÷2 ▼ (${beforeImm} → ${rawDamage})`);
  }

  // Бесплотный / Фаза (Incorporeal / Phase): нематериальное существо неуязвимо к обычному физ. оружию.
  const bypassIncorporeal = Boolean(
    unsoakable || warpSoak || force || sanctified || powerField
    || damageData.ignoreIncorporeal
    || damageData.isDaemon || damageData.daemonic || damageData.daemonWeapon
    || damageData.tainted || damageData.psyAttack || damageData.psychic
    || damageData.bypassIncorporeal
    || damageType === "warp" || sub === "warp"
    || hasWeaponProp("force") || hasWeaponProp("warpWeapon") || hasWeaponProp("sanctified")
    || hasWeaponProp("powerField") || hasWeaponProp("tainted")
  );
  if (ct.incorporeal && !bypassIncorporeal && rawDamage > 0) {
    rawDamage = 0;
    extreme = false;
    armorNotes.push("Бесплотный / Фаза: немагическое оружие не причиняет вреда");
  }

  // Канонический контекст защитных модификаторов Волны 5 / Волны 6 (иммунитеты, ½ Energy, Варп-броня, снижение урона).
  const w5DmgCtx = {
    damageType,
    dmgType: damageType,
    subtype: sub,
    pen: penetration,
    isDaemon: Boolean(damageData.isDaemon || damageData.attackerIsDaemon),
    isHeretic: Boolean(damageData.isHeretic || damageData.attackerIsHeretic),
    fromPsy: Boolean(damageData.fromPsy || damageData.isPsy || damageData.psyAttack || warpSoak),
    isPsy: Boolean(damageData.fromPsy || damageData.isPsy || damageData.psyAttack || warpSoak),
    isBlast: Boolean(damageData.blastHit || damageData.isBlast),
    isPossessed: Boolean(damageData.isPossessed),
    isWarpWeapon: Boolean(warpSoak),
    isPowerField: Boolean(damageData.isPowerField || powerField),
    isMelta: Boolean(damageData.melta),
    isLance: Boolean(damageData.lance),
    isExtreme: Boolean((Number(damageData.extremeLevel) || 0) > 0 || extreme),
    incomingDamage: rawDamage,
    toxicRating: Number(damageData.toxicRating) || 0,
    isRanged: Boolean(damageData.isRanged ?? (damageData.isMelee === false)),
    fromDisease: Boolean(damageData.fromDisease)
  };
  const loyalW5In = loyalistEliteWave5DamageIn(actor, w5DmgCtx);
  const w5In      = wave5EliteDamageIn(actor, w5DmgCtx);
  const w6In      = wave6DamageIn(actor, w5DmgCtx);

  let w5HalfEnergyDeduct = 0;
  if (w5In?.immuneFire && !unsoakable && rawDamage > 0) {
    rawDamage = 0;
    extreme = false;
    armorNotes.push(w5In.notes?.[0] || "Иммунитет к огню (E(Fl)) — урон отменён");
  } else if (w5In?.halfEnergy && !dmgIn.immortolatorActive && !unsoakable && rawDamage > 0) {
    const beforeHalfE = rawDamage;
    const halfVal = Math.floor(beforeHalfE / 2);
    w5HalfEnergyDeduct = halfVal;
    rawDamage = halfVal;
    armorNotes.push(`${w5In.notes?.[0] || "Снижение E урона вдвое"} (${beforeHalfE} → ${rawDamage})`);
  }

  if (damageData.ignoreStuffOfNightmares) {
    armorNotes.push("Игнорирует Stuff of Nightmares (Ткань Кошмаров)");
  }

  if (hasDistortion) {
    armorNotes.push(`Деформирование (${distRating}): щиты кроме исключений игнорируются (исключения −${distRating * 5}); тест T−${distRating * 10} → +${distRating}+Провалы непоглощ. X`);
  }

  // Полулаты Катафрон (Теплоотвод): первый за бой урон от Overheats → 1 непоглощаемый E в торс.
  const heatCombat = damageData.overheat && globalThis.game?.combat?.id;
  const spentHeatSink = damageData.kataphronOverheatUsed ||
    (heatCombat && actor.flags?.["warhammer-dbc"]?.kataphronHeatCombat === heatCombat);
  if (damageData.overheat && absorption.kataphronOverheatSink && !spentHeatSink && rawDamage > 0) {
    armorNotes.push("Полулаты Катафрон (теплоотвод): первый Перегрев за бой снижен до 1 непоглощаемого E в торс");
    return {
      kataphronSink: true, heatCombat,
      armorKey: "body", isJoint: false, isEye: false, sub: "fl", phys,
      baseRawDamage, rawDamage: 1, extreme: false, tb: 0, armorAP: 0, effArmorAP: 0,
      effectivePenetration: 0, totalAbsorption: 0, netDamage: 1, armorNotes,
      distRating, hasDistortion, isRearAttack
    };
  }

  // Притуплённый (Blunted X): отменяет игнорирование брони и T.b от Warp Weapon.
  let effectiveWarpSoak = Boolean(warpSoak);
  if (effectiveWarpSoak && !unsoakable && ct.bluntedRating > 0) {
    effectiveWarpSoak = false;
    armorNotes.push(`Притуплённый (${ct.bluntedRating}): отменяет игнорирование брони/T.b от Warp Weapon`);
  }

  if (unsoakable) {
    tb = 0; armorAP = 0; effArmorAP = 0; totalAbsorption = 0;
    armorNotes.push("Непоглощаемый урон: игнорирует AP и T.b");
  } else if (effectiveWarpSoak) {
    tb = 0; armorAP = 0; effArmorAP = 0;
    totalAbsorption = system.characteristics?.wp?.bonus ?? 0;
    const hs = dmgIn.warpSoak;
    if (hs) { totalAbsorption += hs; armorNotes.push(`Hardened Soul: +${hs} к поглощению`); }
    const soulShield = actor.items?.find?.(i => i.type === "psychicPower" && i.system?.isSustained
      && /Soul Shield|Щит Души/i.test(i.name || ""));
    if (soulShield) {
      const ssPR = Number(soulShield.system?.manifestedEPR) || Number(system.psyker?.currentRating) || Number(system.psyker?.rating) || 0;
      if (ssPR > 0) {
        totalAbsorption += ssPR;
        armorNotes.push(`Щит Души: +${ssPR} к поглощению Варп-оружия`);
      }
    }
    const warpAllAP = Number(absorption.vsSub?.warp) || 0;
    const warpTorsoAP = Number(absorption.vsSub?.warpTorso) || 0;
    const legacyTorsoOnly = Boolean(absorption.vsSubWarpTorsoOnly && warpTorsoAP === 0);
    const warpExtraAP = (legacyTorsoOnly ? (armorKey === "body" ? warpAllAP : 0) : warpAllAP)
      + (armorKey === "body" ? warpTorsoAP : 0);
    const warpNoteTorsoOnly = (legacyTorsoOnly && warpAllAP > 0) || (warpTorsoAP > 0 && warpAllAP === 0);
    const allowApVsWarp = Boolean(absorption.apVsWarpWeapon || dmgIn.apVsWarpWeapon);
    const w5WarpArmour = damageData.ignoreNaturalArmour ? 0 : Math.max(0, Number(w5In?.warpArmour) || 0);
    if (allowApVsWarp || warpExtraAP > 0 || w5WarpArmour > 0) {
      let wAp = 0;
      if (allowApVsWarp && !damageData.ignoreArmor) {
        const baseApSet = absorption.armorOnly;
        const zoneTb = absorption.tbByZone?.[armorKey] ?? absorption.toughnessBonus ?? 0;
        wAp = baseApSet ? (baseApSet[armorKey] ?? 0) : Math.max(0, (absorption[armorKey] ?? 0) - zoneTb);
        if (damageData.ignoreNaturalArmour) {
          const natW = Math.max(0, Number(absorption.natural?.[armorKey]) || 0);
          if (natW > 0) wAp = Math.max(0, wAp - natW);
        }
        if (isEye && absorption.natural) {
          const vis = Number(absorption.visorAP ?? system.armorQualityMods?.visorAP) || 0;
          wAp = (damageData.ignoreNaturalArmour ? 0 : (absorption.natural.head ?? 0)) + vis;
        } else if (isJoint) {
          wAp = Math.floor(wAp / 3);
        }
        if (lance && wAp > 20) wAp = 20;
      }
      if (w5WarpArmour > 0) {
        if (!allowApVsWarp) wAp += w5WarpArmour;
        else if (wAp < w5WarpArmour) wAp = w5WarpArmour;
      }
      if (warpExtraAP > 0) wAp += warpExtraAP;
      armorAP = wAp;
      effectivePenetration = Math.max(0, Number(penetration) || 0);
      effArmorAP = Math.max(0, armorAP - effectivePenetration);
      totalAbsorption += effArmorAP;
      if (allowApVsWarp) {
        armorNotes.push(`Защита от Варп-оружия: AP ${armorAP}${effectivePenetration ? ` − Pen ${effectivePenetration} = ${effArmorAP}` : ""}`);
      } else if (w5WarpArmour > 0) {
        armorNotes.push(`Варп-броня (элита): +${w5WarpArmour} AP против Варп-оружия`);
      }
      if (warpExtraAP > 0) {
        armorNotes.push(`Руническая защита от Варп-оружия: +${warpExtraAP} AP${warpNoteTorsoOnly ? " (Торс)" : ""}`);
      }
    }
    // Психокостяная бионика Аэльдари (рука/нога): +2 к Поглощению урона этой конечностью, включая Варп-урон.
    const wbLimbSoak = Number(absorption.wraithboneLimbs?.[armorKey]) || 0;
    if (wbLimbSoak > 0) {
      totalAbsorption += wbLimbSoak;
      armorNotes.push(`Психокостяная бионика: +${wbLimbSoak} к поглощению Варп-оружия`);
    }
  } else {
    tb = absorption.tbByZone?.[armorKey] ?? absorption.toughnessBonus ?? 0;
    if (soakWithWp) {
      tb = system.characteristics?.wp?.bonus ?? 0;
      armorNotes.push(`Нейро-атака: поглощение через W.b (${tb}) вместо T.b`);
    } else if (dmgIn.witchbladeOfIsha) {
      const wpb = system.characteristics?.wp?.bonus ?? 0;
      if (wpb > tb) {
        tb = wpb;
        armorNotes.push(`Ведьмин Клинок Иши: W.b (${wpb}) вместо T.b в поглощении`);
      }
    }
    if (ignoreOrganicTb && !soakWithWp) {
      const isMachineOrDaemon = actor.type === "daemon" || actor.type === "demonPrince"
        || actor.items?.some?.(i => i.type === "trait" && /Machine|Daemonic|Машина|Демоническ/i.test(i.name || ""));
      if (!isMachineOrDaemon) {
        tb = 0;
        armorNotes.push("Пустотная Сабля: игнорирует органический T.b");
      }
    }
    if ((Number(absorption.tbMult) || 1) > 1 && !soakWithWp) {
      armorNotes.push(`Клеточная Броня (×${absorption.tbMult} T.b поглощения физ. урона)`);
    }
    if (isRearAttack && !isJoint && !isEye && (Number(absorption.rearTbBonus) || 0) > 0) {
      tb += Number(absorption.rearTbBonus);
      armorNotes.push(`Брюхо-Носильщик (тыл): +${absorption.rearTbBonus} T.b поглощения`);
    }
    const dTb = Number(system.daemonicTb) || 0;
    const reduceDaemonic = Math.max(0, Number(damageData.reduceDaemonic) || 0);
    if (dTb > 0 && (sanctified || force || damageData.ignoreDaemonic)) {
      tb = Math.max(0, tb - dTb);
      armorNotes.push(`Daemonic −${dTb} T.b${damageData.ignoreDaemonic && !sanctified && !force ? " (игнор Daemonic)" : ""}`);
    } else if (dTb > 0 && reduceDaemonic > 0) {
      const drop = Math.min(dTb, reduceDaemonic);
      tb = Math.max(0, tb - drop);
      armorNotes.push(`Daemonic −${drop} T.b (снижено атакой)`);
    }
    if (felling > 0 && !soakWithWp) {
      const unnaturalT = Math.max(0, unnaturalRating(actor, "t"));
      tb = Math.max(0, tb - Math.min(felling, unnaturalT));
    }
    if (damageData.ignoreTargetTb && !soakWithWp && tb > 0) {
      tb = 0;
      armorNotes.push("Игнорирует T.b цели");
    }
    if (halfTargetTb && tb > 0) {
      const prevTb = tb;
      tb = Math.floor(tb / 2);
      armorNotes.push(`Ампутатор: ½ T.b цели ▼ (${prevTb} → ${tb})`);
    }
    if (unarmedAttack && dmgIn.rollingWithPunches) {
      const rwp = Math.ceil((system.characteristics?.ag?.bonus ?? 0) / 2);
      if (rwp > 0) {
        tb += rwp;
        armorNotes.push(`Уход от Ударов (Rolling With Punches): +${rwp} к поглощению безоружного удара`);
      }
    }
    if (sub === "cr" && phys.hollowBones && tb > 0) {
      tb = Math.ceil(tb / 2);
      armorNotes.push(`Полые Кости: ½ T.b против I(Cr) (${tb})`);
    }
    if (sub === "fl" && phys.fireSoak > 0) {
      tb += phys.fireSoak;
      armorNotes.push(`Мукраноид Саламандр: +${phys.fireSoak} против E(Fl)`);
    }

    if (damageData.ignoreArmor) {
      armorAP = 0;
      effArmorAP = 0;
      armorNotes.push("Игнорирует броню");
      const fieldProt = Number(system.fieldProtective) || 0;
      const envProt = damageData.environmental ? (Number(absorption.envProtective) || 0) : 0;
      const totalProt = Math.max(fieldProt, envProt);
      if (envProt > 0 && envProt >= fieldProt) {
        armorNotes.push(`Protective (${envProt}): +${envProt} AP против урона среды`);
      } else if (fieldProt > 0) {
        armorNotes.push(system.implantProtectiveTb
          ? `Окостенелый Двигатель (Protective): +${fieldProt} к поглощению`
          : `Амортизирующее поле (Protective): +${fieldProt} к поглощению`);
      }
      totalAbsorption = tb + totalProt;
    } else {
      let apSet = absorption.armorOnly;
      if (sub === "cr" && absorption.noSoft)       { apSet = absorption.noSoft;       armorNotes.push("I(Cr): Мягкая броня не работает"); }
      if (sub === "el" && absorption.noConductive) { apSet = absorption.noConductive; armorNotes.push("E(El): Проводящая броня не работает"); }
      if ((damageData.isMelee === false || isJoint) && absorption.noRods && (absorption.noRods[armorKey] ?? 0) < (apSet?.[armorKey] ?? 0)) {
        apSet = absorption.noRods;
        armorNotes.push("Стержни (Rods): нет AP против стрельбы / сочленений");
      }
      const zoneTb = absorption.tbByZone?.[armorKey] ?? absorption.toughnessBonus ?? 0;
      armorAP = apSet ? (apSet[armorKey] ?? 0) : Math.max(0, (absorption[armorKey] ?? 0) - zoneTb);
      if (damageData.ignoreNaturalArmour) {
        const natAp = Math.max(0, Number(absorption.natural?.[armorKey]) || 0);
        if (natAp > 0) {
          armorAP = Math.max(0, armorAP - natAp);
          armorNotes.push(`Игнор Natural Armour: −${natAp} AP`);
        } else {
          armorNotes.push("Игнор Natural Armour");
        }
      }

      if (absorption.rear && !isJoint && !isEye && isRearAttack) {
        const rearAp = absorption.rear[armorKey] ?? armorAP;
        armorAP = Math.min(armorAP, rearAp);
        armorNotes.push("Атака с тыла: второй профиль AP");
      }
      // Крылья Бичевателя (+1 погл., Крылья Дракона +4 AP) в торс/руки/ноги с задней арки 180°.
      if (isRearAttack && !isJoint && !isEye && armorKey !== "head" && (Number(absorption.rearApBonus) || 0) > 0) {
        armorAP += Number(absorption.rearApBonus);
        armorNotes.push(`Крылья (задняя арка 180°): +${absorption.rearApBonus} AP`);
      }
      if (armorKey === "head" && actor.items?.some?.(i => i.type === "armor" && i.system?.equipped && isHelmetOffEffective(i))) {
        armorNotes.push("Шлем снят (0 AP брони)");
      }
      if (ignoreHandShield) {
        const shLoc = Number(system.shieldArmor?.[armorKey]) || 0;
        if (shLoc > 0) armorAP = Math.max(0, armorAP - shLoc);
        armorNotes.push("Омывание: без AP ручных щитов");
      } else if (blastHit) {
        const shBlast = Number(shieldBlastBonusByLocation(actor)?.[armorKey]) || 0;
        if (shBlast > 0) {
          armorAP += shBlast;
          armorNotes.push(`Взрывное Экранирование (щит ×2 от взрыва): +${shBlast} AP`);
        }
      }
      const normDmgType = damageType === "explosive" ? "blast" : damageType;
      const aqm = system.armorQualityMods || {};
      const hasAuramiteMastery = Boolean(
        system.auramite && (powerField || melta)
        && actor.items?.some(i => i.type === "talent" && /Auramite Mastery|Мастер Аурамита/i.test(i.name))
      );

      const isFaceShot = Boolean(damageData.faceShot) || hitLocation === "Лицо (Голова)";
      if (isEye && absorption.natural) {
        const vis = Number(absorption.visorAP ?? aqm.visorAP) || 0;
        armorAP = (damageData.ignoreNaturalArmour ? 0 : (absorption.natural.head ?? 0)) + vis;
        armorNotes.push(vis ? `Глаз: линзы/визор ${vis} AP` : "Глаз: AP шлема игнорируется");
        if (aqm.jointApBonus && vis > 0) { armorAP += aqm.jointApBonus; armorNotes.push(`Best.Q визор: +${aqm.jointApBonus} AP`); }
      } else if (isFaceShot && armorKey === "head" && absorption.openHelmet && absorption.natural) {
        armorAP = damageData.ignoreNaturalArmour ? 0 : (absorption.natural.head ?? 0);
        armorNotes.push("Открытый шлем (Open): избирательная атака в лицо игнорирует AP шлема");
      } else {
        if (damageData.calledShot && armorKey === "head" && !isJoint && absorption.openHelmet) {
          armorNotes.push("Открытый шлем (Open): прицельный удар в лицо игнорирует AP шлема");
        }
        if (sub === "fr" && blastHit && (absorption.flak?.[armorKey] ?? 0) > 0) {
          armorAP += absorption.flak[armorKey];
          armorNotes.push(`Флак ×2 против X(Fr): +${absorption.flak[armorKey]} AP`);
        }
        if (sub === "fl" && (absorption.fireDragonFl?.[armorKey] ?? 0) > 0) {
          armorAP += absorption.fireDragonFl[armorKey];
          armorNotes.push(`Броня Огненного Дракона (×2 против E(Fl)): +${absorption.fireDragonFl[armorKey]} AP`);
        }
        armorAP += (absorption.vsType?.[normDmgType] ?? 0);
        const subAp = sub ? lookupVsSub(absorption.vsSub, sub) : 0;
        if (subAp) {
          armorAP += subAp;
          armorNotes.push(`Модификация против (${esc(subtype)}): ${subAp > 0 ? "+" : ""}${subAp} AP`);
        }
        if (primitive && armorAP > 0) {
          const hiTech = Math.max(0, armorAP - (absorption.primitive?.[armorKey] ?? 0) - (absorption.natural?.[armorKey] ?? 0));
          if (hiTech > 0) armorAP += Math.min(hiTech, 6);
        }
        if (hasAuramiteMastery) {
          armorAP += 2;
          armorNotes.push("Auramite Mastery: +2 AP против Силового поля/Мельты");
        }
        // Безопасная Гарда (рукопашная): +2 AP в руку с оружием против рукопашных атак.
        if (damageData.isMelee && !isJoint && !isEye && (armorKey === "leftArm" || armorKey === "rightArm") && (Number(absorption.safeGuardArmAp) || 0) > 0) {
          const sgAp = Number(absorption.safeGuardArmAp) || 0;
          armorAP += sgAp;
          armorNotes.push(`Безопасная Гарда: +${sgAp} AP в руку (рукопашная)`);
        }
        if (dmgIn.fireDragonAp && normDmgType === "energy" && armorAP > 0) {
          const ib = Math.max(0, Number(system.characteristics?.int?.bonus) || 0);
          const fdAdd = sub === "fl" ? ib * 2 : ib;
          if (fdAdd > 0) {
            armorAP += fdAdd;
            armorNotes.push(`Экзарх Огненных Драконов: +${fdAdd} AP против ${sub === "fl" ? "E(Fl)" : "E"}`);
          }
        }
        if (isJoint) {
          armorAP = Math.floor(armorAP / 3);
          armorNotes.push("Сочленение: ⅓ AP");
          if (aqm.jointApBonus) { armorAP += aqm.jointApBonus; armorNotes.push(`Best.Q сочленение: +${aqm.jointApBonus} AP`); }
        } else if (sub === "cr" && armorKey === "head") {
          armorAP = Math.floor(armorAP / 2);
          armorNotes.push("I(Cr) в голову: ½ AP (Оглушающее −1)");
        }
      }

      const hasRunesProp = (absorption.armorProps || []).includes("runesOfProtection") || (Number(absorption.runesOfProtection) || 0) > 0;
      const syn = damageData.synapticRating && hitTraits(actor,damageData).organic ? 2*damageData.synapticRating : 0;
      const shellData=actor.flags?.["warhammer-dbc"]?.necron || {};
      const guard=shellData.activeProtocol?.id==="undying_guardian";
      if (actor.system?.race==="necron" && !isJoint && !isEye && !damageData.ignoreNaturalArmour) {
        const shift=shellData.flowingMode==="bastion" ? (isRearAttack ? -2 : damageData.overhead ? 0 : 2) : 0;
        const shellBonus=Number((shellData.shellId==="guard" && (damageData.blastHit || damageData.spray)) ||
          (shellData.shellId==="reinforced" && ["impact","rending"].includes(damageType)));
        if (shift || shellBonus) {
          const cap=actorMachineRating(actor)+4+(absorption.shieldAP?.[armorKey] || 0);
          armorAP=Math.max(0,Math.min(cap,armorAP+shift+shellBonus));
          armorNotes.push("Оболочка и Текучесть: AP "+armorAP);
        }
      }
      const lost = erosion(actor,armorKey);
      if (lost || syn) {
        armorAP = Math.max(0, armorAP - lost - syn);
        armorNotes.push("Износ −"+lost+" AP, синаптическое −"+syn+" AP");
      }
      if (hasRunesProp && !isEye && !damageData.noctilithRating) {
        const runesPR = (Number(system.psyker?.rating) || 0) + (Number(absorption.runesOfProtection) || 0);
        if (runesPR > 0) {
          armorNotes.push(`Защитные Руны (бPR ${runesPR}): тест W+${runesPR * 5} → +(${runesPR}+Усп.+4) AP, при провале +${runesPR} AP`);
        }
      }

      const bypassCover = damageData.ignoreCover || (damageData.transdimensional && Number(damageData.coverMeters ?? 2) <= 2);
      const effCover = bypassCover ? 0 : Math.max(0, (Number(cover) || 0) - (Number(changeRating) || 0));
      if (cover > 0 && bypassCover) {
        armorNotes.push(`Укрытие (${cover} AP) проигнорировано`);
      } else if (cover > 0 && !ignoreHandShield) {
        let mult = 1;
        if (blastHit) mult = (normDmgType === "blast") ? (sub === "fr" ? 4 : 3) : 2;
        armorAP += effCover * mult;
        armorNotes.push(`Укрытие ${effCover} AP${changeRating ? ` (−${changeRating} Перемены)` : ""}${mult > 1 ? ` ×${mult}` : ""}`);
      }
      if (lance && armorAP > 20) armorAP = 20;

      // Иммунитет к Мельте (Керамит или Династия Нигилах): отменяет удвоение Pen ТОЛЬКО когда удвоение действительно применялось (meltaDoubled === true).
      const necronDynasty = String(
        (typeof actor.getFlag === "function" ? actor.getFlag("warhammer-dbc", "necron")?.dynasty : actor.flags?.["warhammer-dbc"]?.necron?.dynasty) || ""
      ).toLowerCase();
      const isNihilakh = necronDynasty === "nihilakh";
      const meltaImmune = Boolean(absorption.immuneMelta || isNihilakh);
      const meltaImmSrc = (!absorption.immuneMelta && isNihilakh) ? "Династия Нигилах" : "Керамит";
      let penBase = Math.max(0, Number(penetration) || 0);
      if (bypassMeltaPen > 0 && meltaImmune && !damageData.ignoreMeltaImmunity && penBase > bypassMeltaPen) {
        armorNotes.push(`Иммунитет к Мельте (${meltaImmSrc}): Pen ${penBase} → ${bypassMeltaPen}`);
        penBase = bypassMeltaPen;
      }
      const meltaNegated = Boolean(melta && meltaImmune && !damageData.ignoreMeltaImmunity);
      if (melta && meltaImmune && damageData.ignoreMeltaImmunity) {
        armorNotes.push("Иммунитет цели к Мельте проигнорирован");
      }
      if (meltaNegated) {
        if (damageData.meltaDoubled === true) {
          if (damageData.basePenetration !== undefined && Number.isFinite(Number(damageData.basePenetration))) {
            const bp = Math.max(0, Number(damageData.basePenetration));
            armorNotes.push(`${meltaImmSrc}: иммунитет к Мельте (Pen ${penBase} → ${bp})`);
            penBase = bp;
          } else if (penBase > 0) {
            const halved = Math.floor(penBase / 2);
            armorNotes.push(`${meltaImmSrc}: иммунитет к Мельте (удвоение Pen отменено: ${penBase} → ${halved})`);
            penBase = halved;
          }
        } else {
          armorNotes.push(`${meltaImmSrc}: иммунитет к Мельте (на дальней дистанции Pen не удваивался)`);
        }
      }

      const auramite = system.auramite ? ((powerField || (melta && !meltaNegated) || lance) ? 1 : 2) : 0;

      const isSoulless = !!actor.system?.isBlank
        || actor.system?.race === "necron"
        || actor.items?.some(i => i.type === "trait" && /Machine|Automaton|Soulless|Untouchable|Машина|Бездушн/i.test(i.name));
      const changePenAdd = (changeRating > 0 && isSoulless) ? changeRating : 0;
      if (changePenAdd > 0) armorNotes.push(`Перемены (+${changePenAdd} Pen против бездушного)`);

      let necSuper = actorSuperArmour(actor);
      if (guard && cover>0) necSuper = Math.min(actorMachineRating(actor)<=7 ? 4 : 7,Math.max(3,necSuper+1));
      let rawSuperT = (isJoint || isEye) ? 0 : Math.max(Math.min(7,absorption.superAP?.[armorKey] ?? 0),necSuper);
      if (isShard(actor)) {
        const shard = shardFor(actor);
        if (shard.phase>=2 && shard.tier>=3) rawSuperT=Math.max(0,rawSuperT-2);
        if (damageData.attackSuccesses>=2 && (warpSoak || hasDistortion || damageData.force || damageData.destroyer || penetration>=99)) rawSuperT=0;
      }
      if (!isJoint && !isEye) rawSuperT=Math.max(0,Math.max(rawSuperT,aet(actor,"superAP"))-aet(actor,"superLoss"));
      const gp = gauss(damageData).pen;
      const aa = damageData.antiArmourRating ? hitTraits(actor,damageData).aa : 0;
      if (gp) armorNotes.push("Гаусс: +"+gp+" Pen");
      if (aa) armorNotes.push("Противоброневое: −"+aa+" Сверхброни");
      effectivePenetration = Math.max(0, penBase + changePenAdd + gp + aet(actor,"markPen") - auramite);
      if (auramite && effectivePenetration !== penBase) {
        armorNotes.push(`Аурамит: Pen ${penBase} → ${effectivePenetration}`);
      }

      const superT = rawSuperT<=Number(damageData.superCut||0)?0:Math.max(0,rawSuperT - aa);
      if (superT > 0 && effectivePenetration <= superT) {
        const before = rawDamage;
        rawDamage = Math.ceil(rawDamage / 2);
        extreme = false;
        armorNotes.push(`Сверхброня (Pen ${effectivePenetration} ≤ ${superT}): урон ½ ${before} → ${rawDamage}, без Экстремального`);
      }

      if (guard && shellData.activeProtocol.dir==="dir2" && combatKey() && shellData.guardRound!==combatKey() && !hasDistortion && effectivePenetration<99) {
        effectivePenetration=Math.max(0,effectivePenetration-2);
        armorNotes.push("Страж: −2 Pen после проверки Сверхброни");
      }
      effArmorAP = Math.max(0, armorAP - effectivePenetration);
      const fieldProt = Number(system.fieldProtective) || 0;
      const envProt = damageData.environmental ? (Number(absorption.envProtective) || 0) : 0;
      const totalProt = Math.max(fieldProt, envProt);
      if (envProt > 0 && envProt >= fieldProt) {
        armorNotes.push(`Protective (${envProt}): +${envProt} AP против урона среды`);
      } else if (fieldProt > 0) {
        armorNotes.push(system.implantProtectiveTb
          ? `Окостенелый Двигатель (Protective): +${fieldProt} к поглощению`
          : `Амортизирующее поле (Protective): +${fieldProt} к поглощению`);
      }
      totalAbsorption = effArmorAP + tb + totalProt;
    }
  }

  // Умножается итоговое Поглощение, уже с учётом пробития и игнорирования AP.
  const servoFactor = servitorSoak(actor, damageType, sub, totalAbsorption);
  if (servoFactor > 1) {
    totalAbsorption *= servoFactor;
    armorNotes.push(servoFactor === 2 ? "Инсендио · поглощение E(Fl) ×2" : "Орда херувимов · поглощение ×5");
  }
  let netDamage = Math.max(0, rawDamage - totalAbsorption);
  // Ампутатор (Друкхари): непоглощённый урон утраивается.
  if (tripleNetDamage && netDamage > 0) {
    const beforeAmp = netDamage;
    netDamage = Math.ceil(netDamage * 3);
    armorNotes.push(`Ампутатор: непоглощённый урон ×3 (${beforeAmp} → ${netDamage})`);
  }
  if (dmgIn.superagility && netDamage > 0 && damageData.attackVisible !== false &&
      !damageData.environmental && !damageData.overheat && !system.conditions?.blinded && !actor.statuses?.has?.("blinded")) {
    const reduction = Math.ceil(Math.max(0, Number(system.characteristics?.ag?.bonus) || 0) / 2);
    const beforeSa = netDamage;
    netDamage = Math.max(1, netDamage - reduction);
    if (netDamage < beforeSa) armorNotes.push(`Сверхловкость · −${beforeSa - netDamage} урона (½ A.b вверх, мин. 1)`);
  }
  // Экзодит «Решительность Сражаться» (Determination To Fight): при Ранах < 0 (critical > 0) урон −W.b (мин 1) и −WS.b в Защитной стойке.
  const isInCritical = (Number(system.wounds?.critical) || 0) > 0 || (Number(system.wounds?.value) || 0) < 0;
  if (dmgIn.determinationToFight && netDamage > 0 && isInCritical) {
    const wb = Math.max(0, Number(system.characteristics?.wp?.bonus) || 0);
    const wsb = system.meleeStance === "defensive" ? Math.max(0, Number(system.characteristics?.ws?.bonus) || 0) : 0;
    const red = wb + wsb;
    if (red > 0) {
      const beforeDtf = netDamage;
      netDamage = Math.max(1, netDamage - red);
      if (netDamage < beforeDtf) armorNotes.push(`Решительность Сражаться (<0 Ран): −${beforeDtf - netDamage} урона (W.b${wsb ? "+WS.b" : ""}, мин 1)`);
    }
  }
  // Живая Кровь Best #3 (Алхимическая лава): E(Fl) урон после поглощения ÷2 (окр.▲).
  if (absorption.halfFlPostSoak && sub === "fl" && netDamage > 0) {
    const beforeHalf = netDamage;
    netDamage = Math.ceil(netDamage / 2);
    armorNotes.push(`Живая Кровь (Алхимическая лава): E(Fl) после поглощения ÷2 ▲ (${beforeHalf} → ${netDamage})`);
  }
  netDamage = chaosNetDamage(actor, { netDamage, armorKey, damageData, armorNotes });
  // Рой (Swarm): половина урона (▲) от атак без Blast/Flame/Spray/Scatter; иммунитет к обычным критэффектам.
  const isSwarmVuln = Boolean(
    blastHit || damageData.template || damageData.spray || damageData.scatter || damageData.flame
    || sub === "fl" || damageType === "flame" || damageType === "fire"
    || hasWeaponProp("blast") || hasWeaponProp("flame") || hasWeaponProp("spray") || hasWeaponProp("scatter")
  );
  if (ct.swarm && !unsoakable && !isSwarmVuln && netDamage > 0) {
    const beforeSwarm = netDamage;
    netDamage = Math.ceil(netDamage / 2);
    armorNotes.push(`Рой (Swarm): ½ урона от атаки без Blast/Flame/Spray/Scatter (${beforeSwarm} → ${netDamage}); иммунитет к обычным критэффектам`);
  }
  // Отвратительная Стойкость (Disgustingly Resilient): −2 входящего не-святого урона после поглощения.
  if (ct.disgustinglyResilient && !unsoakable && netDamage > 0) {
    if (sanctified) {
      armorNotes.push("Отвратительная Стойкость: Священное оружие (Sanctified) игнорирует снижение урона");
    } else {
      const beforeDr = netDamage;
      netDamage = Math.max(0, netDamage - 2);
      armorNotes.push(`Отвратительная Стойкость: −2 входящего урона (${beforeDr} → ${netDamage})`);
    }
  }
  const archDmgIn = archetypeDamageIn(actor, w5DmgCtx);
  if (archDmgIn.dmgReduce > 0 && !unsoakable && netDamage > 0) {
    const beforeArch = netDamage;
    netDamage = Math.max(0, netDamage - archDmgIn.dmgReduce);
    armorNotes.push(`${archDmgIn.notes?.[0] || "Архетип / Орден"}: −${beforeArch - netDamage} урона (${beforeArch} → ${netDamage})`);
  }
  const w5EffReduce = Math.max(0, (Number(w5In?.dmgReduce) || 0) - w5HalfEnergyDeduct);
  for (const [srcIn, effRed] of [[loyalW5In, Number(loyalW5In?.dmgReduce) || 0], [w5In, w5EffReduce], [w6In, Number(w6In?.dmgReduce) || 0]]) {
    if (effRed > 0 && !unsoakable && netDamage > 0) {
      const beforeW5 = netDamage;
      netDamage = Math.max(0, netDamage - effRed);
      armorNotes.push(`${srcIn?.notes?.[0] || "Элитный архетип"}: −${beforeW5 - netDamage} урона (${beforeW5} → ${netDamage})`);
    }
  }
  const minGauss = gauss(damageData).min;
  if (minGauss && rawDamage > 0 && netDamage < minGauss) {
    netDamage = minGauss;
    armorNotes.push("Гаусс, 10 на кубе: минимум "+minGauss);
  } else if (extreme && netDamage === 0) {
    netDamage = 1;
    armorNotes.push("Экстремальный урон: минимум 1");
  }
  if (helpless) {
    armorNotes.push(`Цель Беспомощна: урон ×2 (${baseRawDamage} → ${rawDamage})`);
  }

  return {
    armorKey,
    isJoint,
    isEye,
    sub,
    phys,
    baseRawDamage,
    rawDamage,
    extreme,
    tb,
    armorAP,
    effArmorAP,
    effectivePenetration,
    totalAbsorption,
    netDamage,
    armorNotes,
    distRating,
    hasDistortion,
    isRearAttack,
    swarmImmuneCrit: Boolean(ct.swarm),
    ignoreStuffOfNightmares: Boolean(damageData.ignoreStuffOfNightmares)
  };
}
