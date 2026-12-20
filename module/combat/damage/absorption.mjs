// module/combat/damage/absorption.mjs
// Чистый (без БД и UI) расчёт поглощения урона: AP, Pen, Melta/Ceramite, Lance,
// Primitive, Flak, Cover, Hand-Shield, Power-Armour, Warp-Soak, Felling, T.b.

import { talentDamageIn } from "../../constants/talent-mechanics.mjs";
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
    unsoakable = false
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
  const armorNotes = [];

  let tb = 0;
  let armorAP = 0;
  let effArmorAP = 0;
  let totalAbsorption = 0;
  let effectivePenetration = Math.max(0, Number(penetration) || 0);
  const isRearAttack = Boolean(rearAttack);

  // Иммунитет к Выгоранию (Deflagrate, напр. Керамит): отменяет урон от Выгорания.
  const isDeflagrateHit = Boolean(damageData.deflagrate) || /Выгорание|Deflagrate/i.test(String(weaponName || ""));
  if (absorption.immuneDeflagrate && isDeflagrateHit) {
    rawDamage = 0;
    extreme = false;
    armorNotes.push("Керамит: иммунитет к Выгоранию (Deflagrate) — урон отменён");
  }

  if (hasDistortion) {
    armorNotes.push(`Деформирование (${distRating}): щиты кроме исключений игнорируются (исключения −${distRating * 5}); тест T−${distRating * 10} → +${distRating}+Провалы непоглощ. X`);
  }

  if (unsoakable) {
    tb = 0; armorAP = 0; effArmorAP = 0; totalAbsorption = 0;
    armorNotes.push("Непоглощаемый урон: игнорирует AP и T.b");
  } else if (warpSoak) {
    tb = 0; armorAP = 0; effArmorAP = 0;
    totalAbsorption = system.characteristics?.wp?.bonus ?? 0;
    const hs = talentDamageIn(actor).warpSoak;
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
    if (absorption.apVsWarpWeapon || warpExtraAP > 0) {
      let wAp = 0;
      if (absorption.apVsWarpWeapon && !damageData.ignoreArmor) {
        const baseApSet = absorption.armorOnly;
        const zoneTb = absorption.tbByZone?.[armorKey] ?? absorption.toughnessBonus ?? 0;
        wAp = baseApSet ? (baseApSet[armorKey] ?? 0) : Math.max(0, (absorption[armorKey] ?? 0) - zoneTb);
        if (isEye && absorption.natural) {
          const vis = Number(absorption.visorAP ?? system.armorQualityMods?.visorAP) || 0;
          wAp = (absorption.natural.head ?? 0) + vis;
        } else if (isJoint) {
          wAp = Math.floor(wAp / 3);
        }
        if (lance && wAp > 20) wAp = 20;
      }
      if (warpExtraAP > 0) wAp += warpExtraAP;
      armorAP = wAp;
      effectivePenetration = Math.max(0, Number(penetration) || 0);
      effArmorAP = Math.max(0, armorAP - effectivePenetration);
      totalAbsorption += effArmorAP;
      if (absorption.apVsWarpWeapon) {
        armorNotes.push(`Защита от Варп-оружия: AP ${armorAP}${effectivePenetration ? ` − Pen ${effectivePenetration} = ${effArmorAP}` : ""}`);
      }
      if (warpExtraAP > 0) {
        armorNotes.push(`Руническая защита от Варп-оружия: +${warpExtraAP} AP${warpNoteTorsoOnly ? " (Торс)" : ""}`);
      }
    }
  } else {
    tb = absorption.tbByZone?.[armorKey] ?? absorption.toughnessBonus ?? 0;
    const dTb = Number(system.daemonicTb) || 0;
    if (dTb > 0 && (sanctified || force)) {
      tb = Math.max(0, tb - dTb);
      armorNotes.push(`Daemonic −${dTb} T.b`);
    }
    if (felling > 0) {
      const unnaturalT = Math.max(0, unnaturalRating(actor, "t"));
      tb = Math.max(0, tb - Math.min(felling, unnaturalT));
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
      if (fieldProt > 0) armorNotes.push(`Амортизирующее поле (Protective): +${fieldProt} к поглощению`);
      totalAbsorption = tb + fieldProt;
    } else {
      let apSet = absorption.armorOnly;
      if (sub === "cr" && absorption.noSoft)       { apSet = absorption.noSoft;       armorNotes.push("I(Cr): Мягкая броня не работает"); }
      if (sub === "el" && absorption.noConductive) { apSet = absorption.noConductive; armorNotes.push("E(El): Проводящая броня не работает"); }
      const zoneTb = absorption.tbByZone?.[armorKey] ?? absorption.toughnessBonus ?? 0;
      armorAP = apSet ? (apSet[armorKey] ?? 0) : Math.max(0, (absorption[armorKey] ?? 0) - zoneTb);

      if (absorption.rear && !isJoint && !isEye && isRearAttack) {
        const rearAp = absorption.rear[armorKey] ?? armorAP;
        armorAP = Math.min(armorAP, rearAp);
        armorNotes.push("Атака с тыла: второй профиль AP");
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

      if (isEye && absorption.natural) {
        const vis = Number(absorption.visorAP ?? aqm.visorAP) || 0;
        armorAP = (absorption.natural.head ?? 0) + vis;
        armorNotes.push(vis ? `Глаз: линзы/визор ${vis} AP` : "Глаз: AP шлема игнорируется");
        if (aqm.jointApBonus && vis > 0) { armorAP += aqm.jointApBonus; armorNotes.push(`Best.Q визор: +${aqm.jointApBonus} AP`); }
      } else {
        if (sub === "fr" && blastHit && (absorption.flak?.[armorKey] ?? 0) > 0) {
          armorAP += absorption.flak[armorKey];
          armorNotes.push(`Флак ×2 против X(Fr): +${absorption.flak[armorKey]} AP`);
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
      if (hasRunesProp && !isEye) {
        const runesPR = (Number(system.psyker?.rating) || 0) + (Number(absorption.runesOfProtection) || 0);
        if (runesPR > 0) {
          armorNotes.push(`Защитные Руны (бPR ${runesPR}): тест W+${runesPR * 5} → +(${runesPR}+Усп.+4) AP, при провале +${runesPR} AP`);
        }
      }

      const effCover = Math.max(0, (Number(cover) || 0) - (Number(changeRating) || 0));
      if (cover > 0 && !ignoreHandShield) {
        let mult = 1;
        if (blastHit) mult = (normDmgType === "blast") ? (sub === "fr" ? 4 : 3) : 2;
        armorAP += effCover * mult;
        armorNotes.push(`Укрытие ${effCover} AP${changeRating ? ` (−${changeRating} Перемены)` : ""}${mult > 1 ? ` ×${mult}` : ""}`);
      }
      if (lance && armorAP > 20) armorAP = 20;

      // Иммунитет к Мельте (Керамит): отменяет удвоение Pen ТОЛЬКО когда удвоение действительно применялось (meltaDoubled === true).
      let penBase = Math.max(0, Number(penetration) || 0);
      const meltaNegated = Boolean(melta && absorption.immuneMelta);
      if (meltaNegated) {
        if (damageData.meltaDoubled === true) {
          if (damageData.basePenetration !== undefined && Number.isFinite(Number(damageData.basePenetration))) {
            const bp = Math.max(0, Number(damageData.basePenetration));
            armorNotes.push(`Керамит: иммунитет к Мельте (Pen ${penBase} → ${bp})`);
            penBase = bp;
          } else if (penBase > 0) {
            const halved = Math.floor(penBase / 2);
            armorNotes.push(`Керамит: иммунитет к Мельте (удвоение Pen отменено: ${penBase} → ${halved})`);
            penBase = halved;
          }
        } else {
          armorNotes.push("Керамит: иммунитет к Мельте (на дальней дистанции Pen не удваивался)");
        }
      }

      const auramite = system.auramite ? ((powerField || (melta && !meltaNegated) || lance) ? 1 : 2) : 0;

      const isSoulless = !!actor.system?.isBlank
        || actor.system?.race === "necron"
        || actor.items?.some(i => i.type === "trait" && /Machine|Automaton|Soulless|Untouchable|Машина|Бездушн/i.test(i.name));
      const changePenAdd = (changeRating > 0 && isSoulless) ? changeRating : 0;
      if (changePenAdd > 0) armorNotes.push(`Перемены (+${changePenAdd} Pen против бездушного)`);

      effectivePenetration = Math.max(0, penBase + changePenAdd - auramite);
      if (auramite && effectivePenetration !== penBase) {
        armorNotes.push(`Аурамит: Pen ${penBase} → ${effectivePenetration}`);
      }

      const superT = (isJoint || isEye) ? 0 : (absorption.superAP?.[armorKey] ?? 0);
      if (superT > 0 && effectivePenetration <= superT) {
        const before = rawDamage;
        rawDamage = Math.ceil(rawDamage / 2);
        extreme = false;
        armorNotes.push(`Сверхброня (Pen ${effectivePenetration} ≤ ${superT}): урон ½ ${before} → ${rawDamage}, без Экстремального`);
      }

      effArmorAP = Math.max(0, armorAP - effectivePenetration);
      const fieldProt = Number(system.fieldProtective) || 0;
      if (fieldProt > 0) armorNotes.push(`Амортизирующее поле (Protective): +${fieldProt} к поглощению`);
      totalAbsorption = effArmorAP + tb + fieldProt;
    }
  }

  let netDamage = Math.max(0, rawDamage - totalAbsorption);
  if (extreme && netDamage === 0) {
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
    isRearAttack
  };
}
