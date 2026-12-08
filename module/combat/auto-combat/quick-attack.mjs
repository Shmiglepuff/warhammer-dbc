// module/combat/auto-combat/quick-attack.mjs
// «⚡ Быстрая атака» без диалога (Shift+Клик по оружию).

import { MELEE_STANCES } from "../../constants/combat.mjs";
import { resolveWeaponPropsList, aggregateAuto } from "../weapon-properties.mjs";
import { getModEffects, mergeWeaponPropEntries, effectiveRange, effectiveClip } from "../weapon-mods.mjs";
import { qualityEffects } from "../../constants/quality.mjs";
import { talentAttackContext } from "../../constants/talent-mechanics.mjs";
import { getCommandModifiers } from "../command.mjs";
import { _executeAttackRoll } from "../attack.mjs";
import { evaluateFatiguePenalty } from "../../automation/combat/reaction-tracker.mjs";

export async function executeQuickAttack(actor, item, targetToken = null) {
  if (!actor || !item) return null;
  const sys = item.system || {};
  const isMelee = sys.weaponClass === "melee";
  const isThrown = sys.weaponClass === "thrown";
  const charKey = isMelee ? "ws" : "bs";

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

  const entries = mergeWeaponPropEntries(item, modFx, loadedAmmo);
  const wp = aggregateAuto(resolveWeaponPropsList(entries));
  const qMod = isMelee ? (qualityEffects(item).auto.testMod || 0) : 0;
  const stance = MELEE_STANCES[actor.system?.meleeStance || "standard"] || {};
  const stanceBonus = isMelee ? (stance.wsBonus ?? 0) : 0;
  const curAim = actor.system?.aiming || "none";
  const aimRaw = curAim === "half" ? 10 : curAim === "full" ? 20 : 0;
  const aimExtra = (curAim !== "none" && !wp.noAim)
    ? ((modFx.aimMod || 0) + (loadedAmmo?.system?.aimMod || 0))
    : 0;
  const aimBonus = wp.noAim ? 0 : aimRaw * ((wp.eldarAccurate || (wp.accurate && !isMelee)) ? 2 : 1) + aimExtra;
  const ammoMod = loadedAmmo?.system?.attackMod ?? 0;

  const tCtx = ["character", "daemon", "demonPrince"].includes(actor.type)
    ? talentAttackContext(actor, item, { isMelee })
    : { hit: [], range: new Set() };
  let rangeMod = 0, pointBlank = false, shortRange = false;
  const atkTok = actor.token?.object ?? actor.getActiveTokens?.()[0] ?? null;
  if (!isMelee && tgt && atkTok && canvas?.grid?.measurePath) {
    const rng = effectiveRange(actor, item, modFx).eff;
    if (rng > 0) {
      const dist = canvas.grid.measurePath([atkTok.center, tgt.center])?.distance ?? 0;
      if (dist > rng * 3) {
        return ui.notifications?.warn(`${item.name}: цель слишком далеко (${Math.round(dist)} м > ${rng * 3} м).`);
      }
      const pbRange = (Number(modFx.pointBlankRange) > 0) ? Number(modFx.pointBlankRange) : 3;
      if (dist <= pbRange) { rangeMod = 30; pointBlank = true; }
      else if (dist <= rng / 2) { rangeMod = 10; shortRange = true; }
      else if (dist > rng * 2) { rangeMod = wp.gyroStabilized ? -10 : -30; }
      else if (dist > rng) { rangeMod = -10; }
      if (rangeMod < 0 && tCtx.range?.has("noLongPenalty")) rangeMod = 0;
    }
  }

  let tgtMod = 0;
  let helpless = false;
  if (tgt?.actor) {
    const ts = tgt.actor.system || {};
    const sz = Number(ts.sizeTotal ?? ts.size) || 0;
    if (sz) tgtMod += sz * 10;
    if (ts.conditions?.stunned) tgtMod += 20;
    if (ts.conditions?.prone) tgtMod += isMelee ? 20 : (pointBlank ? 0 : -20);
    if (ts.conditions?.helpless || ts.conditions?.unconscious) helpless = true;
  }
  const ac = actor.system?.conditions || {};
  let atkCondMod = 0;
  if (ac.blinded) atkCondMod += isMelee ? -30 : -999;
  if (isMelee && ac.prone) atkCondMod -= 20;
  if (!isMelee && ac.pinned) atkCondMod -= 20;

  const cmdAtk = getCommandModifiers(actor, { kind: "attack", isMelee });
  const fatPen = evaluateFatiguePenalty(actor, charKey).penalty;
  const rofMode = isMelee ? "melee" : (isThrown ? "throw" : "single");
  const rofBonus = isMelee ? 10 : (rofMode === "single" ? (modFx.singleShotMod || 0) : 0);
  const talentHitMod = (tCtx.hit || [])
    .filter(h => h.auto && (!h.rof || h.rof.includes(rofMode)))
    .reduce((sum, h) => sum + (Number(h.mod) || 0), 0);

  const base = (actor.system?.characteristics?.[charKey]?.total ?? 0)
    + (sys.attackBonus || 0) + (wp.attackMod || 0) + (modFx.attackMod || 0) + qMod
    + stanceBonus + aimBonus + ammoMod + rangeMod + tgtMod + atkCondMod + talentHitMod
    + (cmdAtk.bonus || 0) + fatPen + rofBonus;

  if (curAim !== "none") await actor.update({ "system.aiming": "none" });

  await _executeAttackRoll(actor, item, charKey, base, rofMode, null, {
    shortRange, pointBlank, helpless,
    aimed: curAim !== "none" && !wp.noAim,
    aimingLabel: curAim === "half" ? "Полу-прицеливание (+10)" : curAim === "full" ? "Полное прицеливание (+20)" : "",
    commandPresence: !!cmdAtk.presence.extreme
  });
  return true;
}
