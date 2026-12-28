import { xenosRangedStat } from "../../elite/xenos-passives.mjs";
// module/combat/auto-combat/quick-attack.mjs
// «⚡ Быстрая атака» без диалога (Shift+Клик по оружию).

import { resolveDoomBCRangeBand, unitToMetersFactor } from "../tactical-geometry.mjs";
import { isHandShield } from "../hand-shield.mjs";
import { MELEE_STANCES, GRIPS, resolveWeaponGrips, gripEffects } from "../../constants/combat.mjs";
import { resolveWeaponPropsList, aggregateAuto } from "../weapon-properties.mjs";
import { getModEffects, mergeWeaponPropEntries, effectiveRange, effectiveClip, effectiveRoF } from "../weapon-mods.mjs";
import { qualityEffects } from "../../constants/quality.mjs";
import { talentAttackContext } from "../../constants/talent-mechanics.mjs";
import { getCommandModifiers } from "../command.mjs";
import { computeAimBonus, computeTargetAttackModifiers } from "../target-modifiers.mjs";
import { vehicleTargetAttackMods } from "../vehicle-defense.mjs";
import { _executeAttackRoll } from "../attack.mjs";
import { evaluateFatiguePenalty } from "../../helpers/fatigue.mjs";

/** A district shot is measured in world space, including the vertical component.
 * Other callers continue using the scene's ordinary path measurement. */
export function quickAttackDistance(attacker, target, district = false) {
  const grid = canvas.scene?.grid;
  const factor = unitToMetersFactor(grid?.units);
  if (district && grid?.size > 0 && grid.distance > 0) {
    const scale = grid.distance / grid.size;
    return Math.hypot((target.center.x - attacker.center.x) * scale,
      (target.center.y - attacker.center.y) * scale,
      target.document.elevation - attacker.document.elevation) * factor;
  }
  return Number(canvas.grid.measurePath([attacker.center, target.center])?.distance) * factor;
}

export async function executeQuickAttack(actor, item, targetToken = null, districtToken = null) {
  if (!actor || !item) return null;
  if (districtToken && (districtToken.actor !== actor || districtToken.document?.parent !== canvas.scene ||
    targetToken?.document?.parent !== canvas.scene || !districtToken.document.isOwner)) return null;
  const sys = item.system || {};
  const isMelee = sys.weaponClass === "melee";
  const isThrown = sys.weaponClass === "thrown";
  const charKey = isMelee ? "ws" : xenosRangedStat(actor, item);
  const ac = actor.system?.conditions || {};
  if (ac.unconscious || ac.stunned || ac.stupor || ac.helpless) {
    return ui.notifications?.warn("Персонаж не может действовать в текущем состоянии.");
  }
  if (ac.blinded && !isMelee) return ui.notifications?.warn("Ослеплённый персонаж не может стрелять.");

  const modFx = getModEffects(actor, item);
  const loadedAmmo = (!isMelee && sys.loadedAmmoId)
    ? (typeof actor.items?.get === "function"
      ? actor.items.get(sys.loadedAmmoId)
      : [...(actor.items || [])].find(i => i?.id === sys.loadedAmmoId)) || null
    : null;
  const effMagMax = effectiveClip(item, modFx, loadedAmmo);
  if (!isMelee && !isThrown && effMagMax > 0 && (Number(sys.magazineCur) || 0) <= 0) {
    return ui.notifications?.warn(`${item.name}: магазин пуст — сначала перезарядите!`);
  }
  if (!isMelee && sys.needsRecharge) {
    return ui.notifications?.warn(`${item.name}: оружие на подзарядке в этот Ход.`);
  }

  const tgt = targetToken || [...(game.user?.targets ?? [])][0] || null;
  if (tgt && !tgt.isTargeted) tgt.setTarget?.(true, { releaseOthers: true });

  const gripList = isMelee ? resolveWeaponGrips(item) : [];
  const primGrip = gripList[0] || "";
  const requestedGrip = isMelee ? item.getFlag?.("warhammer-dbc", "hudGrip") : "";
  const savedGripKey = GRIPS[requestedGrip] && gripList.includes(requestedGrip) ? requestedGrip : primGrip;
  const gripDef = (isMelee && GRIPS[savedGripKey]) ? gripEffects(savedGripKey, savedGripKey !== primGrip) : null;
  const atkProfiles = Array.isArray(sys.profiles) ? sys.profiles : [];
  const rawProfIdx = item.getFlag?.("warhammer-dbc", "hudProfile");
  const profIdx = Number.isFinite(Number(rawProfIdx)) ? Number(rawProfIdx) : -1;
  const activeProfile = profIdx >= 0 ? (atkProfiles[profIdx] || null) : null;

  const propSource = (activeProfile && Array.isArray(activeProfile.weaponProps) && activeProfile.weaponProps.length)
    ? { type: item.type, name: item.name, flags: item.flags, system: { ...(item.system || {}), weaponProps: activeProfile.weaponProps } }
    : item;
  const entries = mergeWeaponPropEntries(propSource, modFx, loadedAmmo);
  if (Array.isArray(gripDef?.addProps) && gripDef.addProps.length) {
    for (const gp of gripDef.addProps) entries.push(typeof gp === "string" ? { key: gp } : gp);
  }
  const wp = aggregateAuto(resolveWeaponPropsList(entries));
  const qMod = isMelee ? (qualityEffects(item).auto.testMod || 0) : 0;
  const stance = MELEE_STANCES[actor.system?.meleeStance || "standard"] || {};
  const shieldAttack = isMelee && stance.noAttack;
  if (shieldAttack && !actor.items?.some(w => w.system.equipped && isHandShield(w))) {
    return ui.notifications?.warn("В Защитной стойке для атаки нужен щит.");
  }
  const stanceBonus = isMelee ? (stance.wsBonus ?? 0) : 0;
  const gripWsMod = isMelee ? (Number(gripDef?.ws) || 0) : 0;
  const curAim = actor.system?.aiming || "none";
  const aimExtra = (curAim !== "none" && !wp.noAim)
    ? ((modFx.aimMod || 0) + (loadedAmmo?.system?.aimMod || 0))
    : 0;
  const ammoMod = loadedAmmo?.system?.attackMod ?? 0;

  const tCtx = ["character", "daemon", "demonPrince"].includes(actor.type)
    ? talentAttackContext(actor, item, { isMelee })
    : { hit: [], range: new Set() };
  let rangeMod = 0, pointBlank = false, shortRange = false;
  const atkTok = districtToken ?? actor.token?.object ?? canvas?.tokens?.controlled?.find(t => t.actor === actor) ?? actor.getActiveTokens?.()[0] ?? null;
  if (tgt && atkTok && canvas?.grid?.measurePath) {
    const baseRng = effectiveRange(actor, item, modFx).eff;
    const rng = (isThrown && baseRng <= 0)
      ? Math.max(1, (Number(actor.system?.characteristics?.s?.bonus) || 0) * 3)
      : baseRng;
    if (rng > 0 || isMelee || wp.spray) {
      const dist = quickAttackDistance(atkTok, tgt, !!districtToken);
      const zone = resolveDoomBCRangeBand(dist, rng, { isMelee, isSpray: wp.spray, isThrown });
      if (!zone.inRange) return ui.notifications?.warn(`${item.name}: цель вне дальности (${Math.round(dist * 100) / 100} м).`);
      if (!isMelee) {
        const pbRange = (Number(modFx.pointBlankRange) > 0) ? Number(modFx.pointBlankRange) : 3;
        if (dist <= pbRange) { rangeMod = 30; pointBlank = true; }
        else if (dist <= Math.ceil(rng / 2)) { rangeMod = 10; shortRange = true; }
        else if (dist > rng * 2) { rangeMod = wp.gyroStabilized ? -10 : -30; }
        else if (dist > rng) { rangeMod = -10; }
        if (wp.scatter && (pointBlank || shortRange)) rangeMod += 10;
        if (rangeMod < 0 && tCtx.range?.has("noLongPenalty")) rangeMod = 0;
      }
    }
  }

  // Модификаторы цели (Размер, Nimble, Голо-Поле, Клон-поле, Стойка, Оглушён, Лежит, Беспомощен, поля техники)
  const tgtActor = tgt?.actor ?? null;
  const isLaserAttack = !isMelee && (
    String(loadedAmmo?.system?.damageSubtype || modFx.damageSubtype || sys.damageSubtype || "").toLowerCase() === "ls"
    || sys.weaponType === "laser" || sys.weaponType === "las"
  );
  const vehDef = tgtActor?.type === "vehicle"
    ? vehicleTargetAttackMods(tgtActor, { isMelee, isPointBlank: pointBlank, isLaser: isLaserAttack })
    : null;
  const tgtMods = computeTargetAttackModifiers(tgtActor, { isMelee, pointBlank, wp, vehDef, aiming:curAim });
  const tgtMod = tgtMods.totalMod;
  const helpless = tgtMods.helpless;

  let atkCondMod = ac.blinded ? -30 : 0;
  if (isMelee && ac.prone) atkCondMod -= 20;
  if (!isMelee && ac.pinned) atkCondMod -= 20;
  const isEncumbered = (Number(actor.system?.encumbrance?.current) || 0) > (Number(actor.system?.encumbrance?.max) || Infinity);
  if (isEncumbered) atkCondMod -= 10;
  if (!isMelee && !isThrown && sys.weaponClass === "heavy" && !tCtx.range?.has("noUnbraced")) {
    atkCondMod += wp.gyroStabilized ? -10 : -30;
  }

  const cmdAtk = getCommandModifiers(actor, { kind: "attack", isMelee });
  const fatPen = evaluateFatiguePenalty(actor, charKey).penalty;
  const effRof = (!isMelee && !isThrown) ? effectiveRoF(item, modFx, loadedAmmo) : null;
  const rofMode = isMelee ? "melee"
    : isThrown ? "throw"
    : (effRof.single > 0 ? "single" : effRof.semi > 0 ? "semi" : effRof.full > 0 ? "full" : "single");
  // Стандартная рукопашная +10, одиночный +10, короткая очередь 0, длинная очередь −10, метательное ±0 (корбук, стр. 35, 37)
  const rofBonus = isMelee ? 10
    : rofMode === "single" ? (10 + (modFx.singleShotMod || 0))
    : rofMode === "semi" ? ((modFx.semiMod || 0) + (Number(loadedAmmo?.system?.semiMod) || 0))
    : rofMode === "full" ? (-10 + (modFx.fullMod || 0) + (Number(loadedAmmo?.system?.fullMod) || 0))
    : 0;
  const aimBlocked = Boolean(wp.noAim || (vehDef?.blockAim && !pointBlank));
  const aimBonus = computeAimBonus(curAim, wp, rofMode, { blocked: aimBlocked, extraAimMod: tgtMods.prism ? (loadedAmmo?.system?.aimMod || 0) : aimExtra });
  const talentHitMod = (tCtx.hit || [])
    .filter(h => h.auto && (!h.rof || h.rof.includes(rofMode)))
    .reduce((sum, h) => sum + (Number(h.mod) || 0), 0);

  const base = (actor.system?.characteristics?.[charKey]?.total ?? 0)
    + (sys.attackBonus || 0) + (wp.attackMod || 0) + (modFx.attackMod || 0) + qMod
    + stanceBonus + gripWsMod + aimBonus + ammoMod + rangeMod + tgtMod + atkCondMod + talentHitMod
    + (cmdAtk.bonus || 0) + fatPen + rofBonus;

  // Документы держим только на время броска, не записываем их в opts карточки.
  const attackTargets = targetToken ? [targetToken] : [...(game.user?.targets ?? [])];
  if (curAim !== "none") await actor.update({ "system.aiming": "none" });

  const quickNote = [
    gripDef && gripList.length > 1 ? `Хват: ${gripDef.label}` : "",
    activeProfile?.label ? `Профиль: ${activeProfile.label}` : "",
    tgtMods.parts.length ? `Цель: ${tgtMods.parts.join(", ")}` : ""
  ].filter(Boolean).join(" · ");
  await _executeAttackRoll(actor, item, charKey, base, rofMode, null, {
    shortRange, pointBlank, helpless,
    gripKey: savedGripKey,
    gripProps: gripDef ? gripDef.addProps : [],
    gripDmgFlat: gripDef ? gripDef.dmgFlat : 0,
    gripSbHalf: gripDef ? gripDef.sbHalf : false,
    gripSecDieDrop: !!(gripDef?.secDieDrop),
    profile: activeProfile,
    aimed: curAim !== "none" && !aimBlocked,
    aimingLabel: (curAim !== "none" && !aimBlocked)
      ? (curAim === "half" ? `Полу-прицеливание (+${aimBonus})` : `Полное прицеливание (+${aimBonus})`)
      : "",
    attackNote: quickNote,
    commandPresence: !!cmdAtk.presence.extreme,
    fullAction: !!shieldAttack
  }, attackTargets);
  return true;
}
