import { modifier as aet } from "../../../constants/necrons/runtime.mjs";
// module/data/derived/character/encumbrance-movement.mjs
// Stage 9: вес и грузоподъёмность, пассив Мириады Масок Арлекина,
// итоговый размер (sizeTotal), скорости движения, полёт (flyer) и Инициатива.

import { _calcMaxCarry } from "../../../helpers/utils.mjs";
import { getArmorModEffects } from "../../../combat/armor-mods.mjs";
import { getSceneGravity, computeGravityWeightFactor } from "../../../combat/environment-hazards.mjs";
import { getHarlequinRoleMask } from "../../../constants/harlequin-role-masks.mjs";
import { itemHasMech } from "../../../constants/mech-slugs.mjs";
import { computeRigEncumbranceAndMove } from "../../../constants/rig.mjs";
import { qualityEffects } from "../../../constants/quality.mjs";
import { resolveCombatTraits } from "../../../constants/combat-traits-mechanics.mjs";
import { calcMovement } from "../movement.mjs";
import { POWER_ARMOR_TYPES, _findItem, _getFlag, feudalCarryBonusForActor } from "./predicates.mjs";

// Таблица «Максимальный вес», Корбук с. 27. В строках 0, 9 и 13
// подъём задан отдельно, для остальных равен удвоенному ношению.
function liftKg(index) {
  const i = Math.max(0, Math.floor(index));
  return ({0:2.25, 9:134, 13:450})[i] ?? 2 * _calcMaxCarry(i);
}

export function prepareEncumbranceAndMovement(ctx) {
  const {
    actor, system, items, itemsById, buckets, chars, tb,
    armorModFxByArmor, armorCarrySBonus, armorSize,
    armorNoRun, armorNoMove, armorModFlyer, armorSpeedMod = 0,
    traitSizeMod, traitSizeCategory, traitSizeMin, traitSpeedMod, traitInitMod,
    itemFlyerRating, itemFlyerAgMult = 0, psyFlyerRating, techFlyerRating = 0, hrAstartes, frameState
  } = ctx;

  // ── Вес и грузоподъёмность ────────────────────────────────────────────
  const rigFx = computeRigEncumbranceAndMove(actor, items);
  let totalWeight = 0;
  for (const item of items) {
    if (rigFx.exemptItemIds.has(item.id)||item.flags?.["warhammer-dbc"]?.stowed) continue;
    const s = item.system || {};
    let w = parseFloat(s.weight) || 0;
    if (s.qualityVariant) {
      const qOv = qualityEffects(item)?.auto?.weightOverride;
      if (typeof qOv === "number" && Number.isFinite(qOv) && qOv >= 0) w = qOv;
    }
    if (item.type === "armor" && s.equipped && POWER_ARMOR_TYPES.has(s.armorType)) {
      continue;
    }
    if (item.type === "armor" && s.equipped) {
      const aFx = armorModFxByArmor.get(item) || getArmorModEffects(actor, item);
      const pct = Number(aFx.weightPct) || 0;
      totalWeight += pct ? Math.max(0, w * (1 + pct / 100)) : w;
      continue;
    }
    if (item.type === "armorMod" && s.installedOn) {
      const host = _findItem(actor?.items, items, s.installedOn, itemsById);
      if (host && (!host.type || host.type === "armor") && host.system?.equipped && POWER_ARMOR_TYPES.has(host.system?.armorType)) {
        continue;
      }
    }
    if (["gear", "drug", "tool", "ammo"].includes(item.type)) {
      const rawQty = (s.quantity === undefined || s.quantity === null || s.quantity === "") ? 1 : Number(s.quantity);
      const qty = Number.isFinite(rawQty) ? Math.max(0, Math.floor(rawQty)) : 1;
      totalWeight += w * qty;
    } else {
      totalWeight += w;
    }
  }
  if (rigFx.weightDiscount > 0) {
    totalWeight = Math.max(0, totalWeight - rigFx.weightDiscount);
  }
  const baseWeight = Math.round(totalWeight * 100) / 100;
  const gravScene = ctx.scene ?? actor?.token?.parent ?? globalThis.canvas?.scene ?? globalThis.game?.scenes?.current ?? null;
  const gravityG = getSceneGravity(gravScene);
  const gravInfo = computeGravityWeightFactor(gravityG);
  const carriedWeight = gravityG !== 1
    ? Math.round(baseWeight * gravInfo.weightFactor * 100) / 100
    : baseWeight;
  system.encumbrance.baseWeight = baseWeight;
  system.encumbrance.gravityG = gravityG;
  system.encumbrance.gravityFactor = gravInfo.weightFactor;
  system.encumbrance.gravityLabel = gravInfo.gravityLabel;
  system.encumbrance.current = carriedWeight;
  system.rigEffects = {
    weightDiscount: rigFx.weightDiscount,
    ignoredWeight: rigFx.ignoredWeight,
    noRun: rigFx.noRun,
    speedDrop: rigFx.speedDrop,
    notes: rigFx.notes
  };

  const sb = chars.s?.bonus ?? 0;
  const feudalCarryBonus = feudalCarryBonusForActor(actor);
  system.armorCarrySBonus = armorCarrySBonus;
  system.encumbrance.max = _calcMaxCarry(sb + feudalCarryBonus + armorCarrySBonus + tb);
  if (ctx.chaosDoubleCarry) system.encumbrance.max *= 2;
  const servitor = actor?.flags?.["warhammer-dbc"]?.servitor;
  if (servitor) {
    const index = sb + feudalCarryBonus + armorCarrySBonus + tb;
    system.encumbrance.lift = liftKg(index + (Number(servitor.addLiftBonus) || 0));
    system.encumbrance.push = 2 * liftKg(index + (Number(servitor.addPushBonus) || 0));
  }

  // ── Мириада Масок Арлекина (Ответвления #2858–2864) ───────────────────
  const isHarlequin = system.race === "harlequin"
    || (system.race === "ynnari" && system.ynnariPast === "harlequin");
  const hasMyriadMasks = isHarlequin
    || buckets.trait.some(i => /Myriad Masks|Мириада Масок/i.test(String(i.name || "")));
  const roleMaskObj = hasMyriadMasks ? getHarlequinRoleMask(String(system.harlequinRoleMask || "").trim()) : null;
  const lightMaskBonus = roleMaskObj?.id === "light" ? 1 : 0;
  system.harlequinMaskPassive = roleMaskObj
    ? {
        id: roleMaskObj.id,
        name: roleMaskObj.name,
        rune: roleMaskObj.rune,
        spdMod: lightMaskBonus,
        initMod: lightMaskBonus,
        swiftLightningExtraHit: roleMaskObj.id === "light" ? 1 : 0,
        nightMaskActive: roleMaskObj.id === "night",
        short: roleMaskObj.short,
        benefit: roleMaskObj.benefit
      }
    : null;

  // ── Размер и Движение ─────────────────────────────────────────────────
  const agBonus = chars.ag?.bonus ?? 0;
  const baseFieldSize = Number(system.size) || 0;
  let baseSize = baseFieldSize;
  if (traitSizeCategory !== null) {
    if (baseFieldSize === 0) {
      baseSize = traitSizeCategory;
    } else if ((baseFieldSize > 0 && traitSizeCategory > 0) || (baseFieldSize < 0 && traitSizeCategory < 0)) {
      // Категория Размера задана и в system.size, и расовым трейтом Size (N) — не удваиваем (Кузница Бестиария).
      baseSize = baseFieldSize > 0
        ? Math.max(baseFieldSize, traitSizeCategory)
        : Math.min(baseFieldSize, traitSizeCategory);
    } else {
      baseSize = baseFieldSize + traitSizeCategory;
    }
  }
  const sizeForSpd = Math.max(baseSize + traitSizeMod, armorSize ?? -99, traitSizeMin ?? -99);
  // Редуктор (стр. 274): +1 к Размеру, КРОМЕ как в расчёте SPD (снимается Максимусом).
  const size = sizeForSpd + (frameState?.sizeNonSpdMod || 0);
  system.sizeMod   = size - baseFieldSize;
  system.sizeTotal = size;
  const stance = system.meleeStance || "standard";

  let { spd } = calcMovement(agBonus, sizeForSpd);

  if (traitSpeedMod) spd = Math.max(0.5, spd + traitSpeedMod);
  if (system.race === "necron") {
    const f=actor.flags?.["warhammer-dbc"]?.necron;
    spd = Math.max(0.5, spd + (f?.activeProtocol?.id==="sudden_storm" ? 3 : 0) - Number(f?.flowingMode==="bastion") - Number(f?.haywire>=3 && f?.haywire<=4));
  }
  if (armorSpeedMod) spd = Math.max(0.5, spd + armorSpeedMod);
  if (lightMaskBonus) spd = Math.max(0.5, spd + lightMaskBonus);
  if (items.some(i => itemHasMech(i, "quadruped"))) spd *= 2;
  if (items.some(i => itemHasMech(i, "amorphous"))) spd = Math.max(0.5, Math.ceil(spd / 2));
  if (Number.isFinite(servitor?.setSpeed)) spd = servitor.setSpeed;
  if ((system.encumbrance?.current || 0) > (system.encumbrance?.max || 0) && (system.encumbrance?.max || 0) > 0) {
    spd = Math.max(0.5, spd - 1);
  }
  if (stance === "springing") spd = Math.max(0.5, spd - 2);
  const navigatorMutations = new Set(buckets.mutation
    .map(item => _getFlag(item, "warhammer-dbc", "navigatorMutation.key")).filter(Boolean));
  if (navigatorMutations.has("witheredBody")) spd = Math.max(0.5, spd / 2);
  const isProne = !!system.conditions?.prone;
  if (isProne) spd = Math.max(0.5, spd / 2);
  // Неподвижные организмы (например, защитное щупальце, Книга Пустоты, с. 219).
  const delta=aet(actor,"speed");
  if (delta && spd) spd=Math.max(0,spd+delta);
  if (aet(actor,"slow")) spd/=2;
  if (aet(actor,"immobile")) spd=0;
  if (buckets.trait.some(i => i.system?.effects?.stationary)) spd = 0;

  // Арлекин — Acrobatic Mastery (Ответвления #2783, #2787)
  const hasAcrobaticMastery = isHarlequin
    || buckets.trait.some(i => /Acrobatic Mastery|Акробатическое Мастерство/i.test(String(i.name || "")));
  const hasSprintTalent = buckets.talent.some(i =>
    /^Sprint\b|(?<![а-яё])Спринт(?![а-яё])/i.test(String(i.name || ""))
    && !/Psychic Sprint|Психический Рывок/i.test(String(i.name || "")));

  let halfMove, move, charge, run;
  if (hasAcrobaticMastery) {
    halfMove = spd * 2;
    move     = spd * 4;
    charge   = (isProne || stance === "rapidstrike") ? 0 : spd * 8;
    run      = (isProne || stance === "rapidstrike" || navigatorMutations.has("bloatedBody"))
      ? 0
      : spd * (hasSprintTalent ? 28 : 14);
  } else {
    halfMove = spd * (ctx.xenosDance ? 2 : 1);
    const performance = ctx.xenosDance || ctx.elite?.has("performance");
    move     = spd * (performance ? 3 : 2);
    charge   = (isProne || stance === "rapidstrike") ? 0 : spd * (performance ? 6 : 3);
    run      = (isProne || stance === "rapidstrike" || navigatorMutations.has("bloatedBody")) ? 0 : spd * (performance ? 12 : 6);
  }

  if (charge > 0 && run > charge && buckets.talent.some(i => i.system?.effects?.chargeAtRunSpeed)) charge = run;
  if (ctx.elite?.has("fleshmetal")) charge = Math.min(move, charge);
  if (ctx.elite?.has("giant") || ctx.elite?.has("fleshmetal")) run = 0;

  // Фрейм Ремесленника (стр. 273): скорость Бега уменьшается до скорости Натиска (снимается Максимусом).
  if (frameState?.runEqualsCharge && run > charge) {
    run = charge;
  }

  // Заплечные Ножны Poor.Q со сложенным оружием: Бег → Натиск, Натиск → Полное Движение.
  if (rigFx.speedDrop) {
    run = Math.min(run, charge);
    charge = Math.min(charge, move);
  }

  if (armorNoMove) {
    halfMove = 0;
    move     = 0;
    charge   = 0;
    run      = 0;
  } else if (armorNoRun || rigFx.noRun || servitor?.noRun) {
    run      = 0;
  }

  if (aet(actor,"noRush")) { charge=0; run=0; }
  system.armorNoRun  = servitor?.noRun ? true : armorNoRun;
  system.armorNoMove = armorNoMove;
  system.movement.spd = spd;
  system.movement.halfMove = halfMove;
  system.movement.move     = move;
  system.movement.charge   = charge;
  system.movement.run      = run;
  if (hasAcrobaticMastery && hasSprintTalent && run > 0) {
    system.movement.sprint = spd * 28;
  } else if ("sprint" in system.movement) {
    delete system.movement.sprint;
  }

  // Крылья Бичевателя Друкхари (bioimplant): итерируем только buckets.implant вместо всех items.
  let wingsFlyer = 0;
  let hasScourgeWings = false, hasHollowBones = false, hasModMuscles = false, hasHawkWings = false, hasHawkFeathers = false;
  for (const it of buckets.implant) {
    if (!_getFlag(it, "warhammer-dbc", "installed")) continue;
    if (String(it.system?.category || "").toLowerCase() !== "bioimplant") continue;
    const nm = String(it.name || "");
    if (/hollow\s+bones|полые\s+кости/i.test(nm)) hasHollowBones = true;
    if (/modified\s+muscles|модифицированн[а-яё]*\s+мышц/i.test(nm)) hasModMuscles = true;
    if (/wings\s+of\s+a\s+hawk|крылья\s+ястреба/i.test(nm)) { hasScourgeWings = true; hasHawkWings = true; }
    else if (/feathers\s+of\s+a\s+hawk|перья\s+ястреба/i.test(nm)) hasHawkFeathers = true;
    else if (/^(?:wings|razorwing\s+wings|bat\s+wings|shadow\s+wings|spiral\s+wings|dragon'?s\s+wings|reactive\s+wings|bone\s+wings|aelindrach\s+wings)(?:\s|\/|$)|(?:^|\/\s*)(?:крылья(?:\s|$|\/)|теневые\s+крылья|спиральные\s+крылья|реактивные\s+крылья|костяные\s+крылья)/i.test(nm)) {
      hasScourgeWings = true;
    }
  }
  if (hasScourgeWings) {
    wingsFlyer = (hasHollowBones && hasModMuscles)
      ? Math.max(1, (agBonus + (ctx.xenosFlying ? 0 : 2)) + 4 + (hasHawkWings ? 2 : 0) + (hasHawkFeathers ? 2 : 0))
      : 8;
  }

  const scaledAgFlyer = itemFlyerAgMult > 0 ? Math.max(1, agBonus * itemFlyerAgMult) : 0;
  const effItemFlyer = Math.max(itemFlyerRating, scaledAgFlyer, armorModFlyer, wingsFlyer,aet(actor,"flyer"));
  system.itemFlyerRating = effItemFlyer;
  const effFlyer = Math.max(psyFlyerRating || 0, techFlyerRating || 0, effItemFlyer);
  if (effFlyer > 0) {
    system.movement.flyer = {
      spd: effFlyer,
      halfMove: effFlyer,
      move: effFlyer * 2,
      charge: effFlyer * 3,
      run: effFlyer * 6
    };
  } else if (system.movement.flyer && typeof system.movement.flyer === "object") {
    delete system.movement.flyer;
  }

  // ── Парящий (Hoverer X): скорость парения X м, игнорирует Трудный Ландшафт ─
  const combatTraits = resolveCombatTraits(actor, { chars });
  system.combatTraits = combatTraits;
  const hovererRating = Math.max(Number(combatTraits.hovererRating)||0,aet(actor,"hover"));
  system.hovererRating = hovererRating;
  if (hovererRating > 0) {
    system.movement.hover = {
      spd: hovererRating,
      halfMove: hovererRating,
      move: hovererRating * 2,
      half: hovererRating,
      full: hovererRating * 2,
      charge: hovererRating * 3,
      run: hovererRating * 6,
      ignoresDifficultTerrain: true
    };
  } else if (system.movement.hover && typeof system.movement.hover === "object") {
    delete system.movement.hover;
  }

  // ── Инициатива ────────────────────────────────────────────────────────
  system.initiative = agBonus + (traitInitMod || 0) + (hrAstartes.init || 0) + lightMaskBonus + aet(actor,"initiative");
}
