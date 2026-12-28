import { modifier as fleetMod } from "../../constants/necrons/runtime.mjs";
// module/sheets/ship/weapons-fire.mjs — прицеливание, геометрия дуг, стрельба и залпы макробатарей.
import { effectiveWeapon } from "../../constants/ship-quality.mjs";
import { getShipCrit, torpedoProfile } from "../../constants/ship-combat.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { evalTest } from "../../helpers/test.mjs";
import {
  resolveShipWeaponProperties,
  resolveVoidShieldsAndHull,
  markShipWeaponSlowReload,
  clearShipWeaponSlowReload
} from "../../combat/void-combat.mjs";
import { esc } from "../../helpers/html.mjs";
import { WTYPE_LABELS, ICO, isNodeDown } from "./constants.mjs";

import { VOID_NOVA_SHELLS } from "../../constants/void-warheads.mjs";
import { magazineFor, spendCharges } from "../../helpers/void-stores.mjs";
import { targetDefence } from "../../combat/void-watch.mjs";
import { consumeBridgeEffect, summarizeBridgeEffectModifiers } from "../../combat/void-bridge-orders.mjs";
import { consumeVoidPsychicEffect } from "../../combat/void-psychic-runtime.mjs";
import { isShipInWarpCombat, rollWarpCombatTable } from "../../combat/void-warp-combat.mjs";
import {
  targetUuidMatches,
  readTargetFirePenalty,
  readMyBridgeForTarget,
  vsButton,
  gunStrength,
  ShipWeaponsFireDialogMixin
} from "./weapons-fire-dialog.mjs";

export { targetUuidMatches, readTargetFirePenalty, readMyBridgeForTarget };

async function fleetVolley(actor,target,face,hit) {
  if(!hit||!fleetMod(actor,"strip")||!target||target===actor)return {strip:0,loss:0};
  const {volley}=await import("../../necrons/realm.mjs");
  return volley(actor,target,face);
}
export const ShipWeaponsFireMixin = {
  ...ShipWeaponsFireDialogMixin,

  async _resolveShipAttack(item, o) {
    if (isNodeDown(item.system)) {
      return ui.notifications.warn(`Орудие «${item.name}» выведено из строя.`);
    }
    const w     = effectiveWeapon(item.system);
    const props = resolveShipWeaponProperties(item, this.actor);
    const wt    = w.wType || "macrobattery";
    const allRolls = [];
    const ops = this.actor.system.voidStores || {};
    const s = this.actor.system;
    const bridgeMods = summarizeBridgeEffectModifiers(this.actor);
    if (bridgeMods.noFireThisTurn) return ui.notifications.warn("Корабль выполняет манёвр «Оторваться» и не может вести огонь в этот СХ.");
    const inWarp = isShipInWarpCombat(this.actor);
    if (inWarp && (wt === "torpedo" || wt === "bay")) return ui.notifications.warn("В варп-бою торпеды и МЛА не применяются (Книга Пустоты, с. 148).");
    if (ops.targetUuid && ops.targetUuid === o.tgt?.uuid && ops.sourceArc && ops.sourceArc !== w.arc)
      return ui.notifications.warn("В этом манёвре к цели обращена другая позиция орудий.");
    if (ops.torpedoLock && wt === "torpedo") return ui.notifications.warn("Аппараты заняты перезарядкой.");
    if (wt === "nova" && ops.difficultManeuver) return ui.notifications.warn("Нова-орудие недоступно после манёвра с отрицательным модификатором.");
    if (wt === "nova" && (s.derived?.penalties?.strengthHalved || (o.distance && (o.distance < (w.minRange || 6) || o.distance > Number(w.range) + props.rangeBonus))))
      return ui.notifications.warn("Нова-орудие требует исправного корпуса и дистанции от минимальной до RNG.");
    if (item.system.voidPowerLost) return ui.notifications.warn("Орудие обесточено.");
    const S = await gunStrength(w, allRolls, !!s.derived?.penalties?.strengthHalved);
    const mag = magazineFor(item, this.actor);
    const nova = wt === "nova" ? VOID_NOVA_SHELLS.find(t => t.id === (o.nova || "he")) : null;
    const effS = wt === "torpedo" ? S * (ops.doubleTorpedoes ? 2 : 1)
      : mag && wt !== "nova" && !w.strengthFormula ? Math.min(S, o.launchCount ?? S) : S;
    // Торпеда (боеголовка + наведение) — переопределяет урон/крит/TP/рейтинг наведения.
    const torpItem = (wt === "torpedo" && o.torpedoItemId) ? this.actor.items.get(o.torpedoItemId) : null;
    const torp = torpItem ? torpedoProfile(torpItem.system.warhead, torpItem.system.navSystem) : null;
    // Сколько торпед фактически запущено (≤ effS, ≤ остаток). Если запас исчерпан — запуск невозможен.
    const torpAvail  = torpItem ? Math.max(0, Number(torpItem.system.quantity) || 0) : 0;
    if (torp && torpAvail <= 0) {
      return ui.notifications.warn(`Торпеды «${torpItem.name}» исчерпаны (0 шт.) — выберите другой боезапас или соберите новые.`);
    }
    const launched   = torp ? Math.max(1, Math.min(o.launchCount || 1, effS, torpAvail)) : 0;
    if (wt === "torpedo") {
      if (torp?.id.startsWith("cyclonic-")) return ui.notifications.warn("Циклонные торпеды применяются по планете с орбиты.");
      if (o.spread && launched < 2) return ui.notifications.warn("Для площадного залпа нужны две торпеды.");
      if (mag && mag.value < launched) return ui.notifications.warn("В крюйт-камере аппарата недостаточно торпед.");
      const { reserveTorpedoes } = await import("../../helpers/ship-ammo.mjs");
      if (!torp || !await reserveTorpedoes(torpItem, launched)) {
        return ui.notifications.warn("Пуск отменён. Проверьте остаток торпед.");
      }
    }
    const cost = wt === "torpedo" ? launched : wt === "nova" ? 1 : effS;
    if (mag && !await spendCharges(this.actor, [{ id: item.id, count: cost }]))
      return ui.notifications.warn("Недостаточно зарядов в крюйт-камере. Укажите короткий залп или пополните погреб.");
    if (wt === "torpedo" && ops.doubleTorpedoes) await this.actor.update({ "system.voidStores.torpedoLock": 3 });
    const far = props.effective && o.distance > Number(props.effective.rating);
    const rawDmg = torp?.dmg ?? nova?.dmg ?? (far ? props.effective.scope : w.damage) ?? "";
    const critN  = torp ? (Number(torp.crit) || 0) : (Number(w.crit) || 0);
    // Terminal Penetration (X) по Книге Пустоты v.2 (стр. 6, 195): однократный переброс кубов урона ≤ X (НЕ вычитание брони!).
    const tpReroll = Math.max(torp ? (Number(torp.tp) || 0) : 0, props.terminalPenetration);
    const warheadIgnoreArmour = !!torp?.ignoreArmour;
    const navTR = torp ? (Number(torp.navTR) || 0) : 0;
    // Особые безуроновые боеголовки (Кровопийца, Взломщик): не наносим фиктивный 1d10 урон Прочности.
    const noHullDmg = Boolean((torp || nova) && !String(rawDmg).trim());
    // Очищаем формулу урона от лишнего текста (тип урона и т.п.): «2d10+12 R» → «2d10+12».
    const dmgMatch = String(rawDmg).match(/\(?\d*\s*d\s*\d+\s*(?:[+\-]\s*\d+)?\)?\s*(?:[*x×]\s*\d+)?/i);
    let dmgF  = noHullDmg ? "" : ((dmgMatch ? dmgMatch[0] : rawDmg).replace(/\s+/g, "").replace(/[x×]/i, "*") || "1d10");
    if (dmgF && tpReroll > 0) dmgF = dmgF.replace(/(\d*d\d+)(?!r)/i, `$1ro<=${tpReroll}`);
    if (dmgF && props.devastatingBonus > 0) dmgF = `${dmgF}+${props.devastatingBonus}`;
    const penBS = Number(this.actor.system.derived?.penalties?.bs) || 0;
    const novaPenalty = wt === "nova" ? -20 : 0;
    const threshold = (wt==="torpedo"?Math.min(0,Math.max(-15,fleetMod(o.tgt,"torpedo"))):0) + o.bs + o.aim + o.range + o.mod + novaPenalty + navTR + penBS + (o.spread ? -20 : 0);
    await consumeVoidPsychicEffect(this.actor, "takingTheShot");
    const warpFire = inWarp ? await rollWarpCombatTable(this.actor, "fire", { postChat: false }) : null;
    const roll = await (new Roll("1d100")).evaluate();
    const rv   = roll.total;
    const evalRes = evalTest(rv, threshold);
    const hit = warpFire?.autoMiss ? false : evalRes.success;
    const deg = evalRes.deg;
    allRolls.push(roll);

    let hitsRaw = 0, ignoreArmour = false, shieldsApply = true, sumDamage = true;
    if (wt === "lance")        { hitsRaw = 1 + Math.floor(deg / 3); ignoreArmour = true;  sumDamage = false; }
    else if (wt === "torpedo") { hitsRaw = Math.min(deg, o.spread ? Math.floor(launched / 2) : launched); ignoreArmour = warheadIgnoreArmour; shieldsApply = false; sumDamage = false; }
    else if (wt === "nova")    {
      // С. 118. Цель в радиусе получает 1d5+2, при 3+ СУ выбранная цель — ещё 1d5.
      if (hit) {
        const novaFormula = deg >= 3 ? "2d5+2" : "1d5+2";
        hitsRaw = (await (new Roll(novaFormula)).evaluate().then(r => { allRolls.push(r); return r.total; }));
      }
      ignoreArmour = true; sumDamage = false;
    }
    else                       { hitsRaw = deg; }                 // макробатарея и пр.
    if (props.penetratingArmour || props.isIonDestabilizer) ignoreArmour = true;
    if (props.penetratingShields || nova?.ignoreShields || warpFire?.ignoreShields) shieldsApply = false;
    if (props.barrage && (wt === "lance" || wt === "macrobattery")) hitsRaw = Math.floor(deg * props.barrage);
    hitsRaw = Math.min(hitsRaw, wt === "nova" ? hitsRaw : effS);
    if (hit && warpFire?.bonusHits) hitsRaw += Number(warpFire.bonusHits) || 0;
    if (hit && torp?.hits) {
      const n = hitsRaw;
      hitsRaw = 0;
      const formula = { poor: "1d5+2", good: "1d5+5", best: "10" }[torpItem.system.quality] || torp.hits;
      for (let i = 0; i < n; i++) {
        const r = await new Roll(formula).evaluate();
        allRolls.push(r);
        hitsRaw += r.total;
      }
      sumDamage = true;
    }
    const effectiveTarget = warpFire?.selfHit ? this.actor : o.tgt;
    const selfDef = warpFire?.selfHit ? targetDefence(this.actor, o.face || "side") : null;
    const equation=await fleetVolley(this.actor,effectiveTarget,o.face,hit&&hitsRaw>0&&shieldsApply);
    const effArmour = Math.max(0, selfDef ? selfDef.armour : o.armour+equation.loss);
    const baseShields = selfDef ? selfDef.blocks : Math.max(0, o.shields);
    const effShields = warpFire?.doubleShields ? (baseShields * 2) : baseShields;
    const targetFlickering = Boolean(effectiveTarget?.system?.derived?.combat?.flickeringShield);
    const warpNoteHtml = warpFire
      ? `<div class="roll-threshold" style="font-size:0.84em;">🌀 <b>Варп-бой (${warpFire.bypassed ? "Варп-наведение" : `1d10=${warpFire.roll}`}):</b> ${esc(warpFire.name)} — ${esc(warpFire.text)}${warpFire.code === "echo" && warpFire.subRoll ? ` (цель −${warpFire.subRoll} CM)` : ""}</div>`
      : "";

    let body;
    if (!hit) {
      body = `${warpNoteHtml}<div class="roll-outcome"><span class="roll-failure">${warpFire?.autoMiss ? "Отклонено варпом — промах" : "Промах"}</span></div>`;
      // Нова даже при промахе может задеть — памятка
      if (wt === "nova") body += `<div class="roll-threshold" style="font-size:0.82em;">Нова: смещение ${deg} ПЕ ${rv % 2 ? "к стрелку" : "от стрелка"}. Суда в 1 ПЕ от точки получают 1d5+2 попаданий.</div>`;
    } else {
      let shieldsUsed = 0;
      let flickerFailed = 0;
      const flickerRolls = [];
      if (shieldsApply && effShields > 0 && hitsRaw > 0) {
        const shieldChecks = Math.min(effShields, hitsRaw);
        if (targetFlickering) {
          for (let sIdx = 0; sIdx < shieldChecks; sIdx++) {
            const fr = await (new Roll("1d10")).evaluate();
            allRolls.push(fr);
            flickerRolls.push(fr.total);
            if (fr.total <= 3) flickerFailed++;
            else shieldsUsed++;
          }
        } else {
          shieldsUsed = shieldChecks;
        }
      }
      let hitsAfter = Math.max(0, hitsRaw - shieldsUsed);
      const hitsBeforeVolkite = hitsAfter;
      if (props.volkite && hitsAfter > 0) hitsAfter *= 2;

      let totalHI = 0, critByNova = 0, ionUnpowered = 0;
      const dmgParts = [];
      if (!noHullDmg) {
        for (let i = 0; i < hitsAfter; i++) {
          let dr;
          try {
            dr = await (new Roll(dmgF)).evaluate();
          } catch (e) {
            ui.notifications.warn(`Неверная формула урона орудия «${item.name}»: «${w.damage}». Использую 1d10.`);
            dr = await (new Roll("1d10")).evaluate();
          }
          allRolls.push(dr);
          dmgParts.push(dr.total);
          if (!props.isIonDestabilizer) {
            // У новых снарядов 2d5+X. Натуральная десятка — сумма двух d5 до прибавки.
            if (wt === "nova" && dr.dice?.[0]?.total === 10) critByNova++;
            if (wt === "torpedo" && critN && dr.dice?.[0]?.results?.some(d => d.result >= critN)) critByNova++;
          }
        }
        if (props.isIonDestabilizer) {
          const ionSum = dmgParts.reduce((a, b) => a + b, 0);
          ionUnpowered = Math.floor(ionSum / 5);
          totalHI = 0;
        } else if (sumDamage) {
          const sum = dmgParts.reduce((a, b) => a + b, 0);
          totalHI = ignoreArmour ? sum : Math.max(0, sum - effArmour);
        } else {
          totalHI = dmgParts.reduce((a, b) => a + (ignoreArmour ? b : Math.max(0, b - effArmour)), 0);
        }
      }

      // Уязвимость (Поиск уязвимости): +1d5 урона и +1 к криту на первое попадание (с проверкой targetUuid).
      let vulnDmg = 0;
      let vulnCrit = 0;
      const vulnApplies = !warpFire?.selfHit && readMyBridgeForTarget(this.actor, o.tgt, item.id).vulnApplies;
      if (hitsAfter > 0 && vulnApplies) {
        const vr = await (new Roll("1d5")).evaluate();
        allRolls.push(vr);
        vulnDmg = Number(vr.total) || 0;
        vulnCrit = 1;
        if (!props.isIonDestabilizer && !noHullDmg) totalHI += vulnDmg;
        await consumeBridgeEffect(this.actor, "vulnerability");
      }

      // Критическое попадание (только если хотя бы одно попадание прошло сквозь щиты и не Ионный взрыв)
      let critSection = "";
      const tgtAttr = effectiveTarget?.uuid ? ` data-target-uuid="${esc(effectiveTarget.uuid)}"` : "";
      const tgtLabel = effectiveTarget?.name || "отмеченной цели";
      const penetrated = dmgParts.filter(d => d > effArmour).length;
      if (props.nonLethal || ["virus", "boarding"].includes(torp?.id)) { totalHI = 0; critByNova = 0; }
      const critHappens = !props.nonLethal && !props.isIonDestabilizer && hitsAfter > 0
        && (Boolean(warpFire?.autoCrit) || (wt !== "nova" && wt !== "torpedo" && critN && deg >= critN));
      const talentCritMod = Number(this.actor.system.derived?.crewTalents?.critMod) || 0;
      if (critHappens || critByNova > 0) {
        const cr = await (new Roll("1d5")).evaluate();
        allRolls.push(cr);
        const critRollVal = Math.min(11, cr.total + props.havoc + vulnCrit + talentCritMod + (o.face === "dorsal" ? 1 : 0));
        const ce = getShipCrit(critRollVal);
        const critCount = (critRollVal === 1 || critRollVal === 2) ? props.chainReactionTargets : 1;
        const countAttr = critCount > 1 ? ` data-crit-count="${critCount}"` : "";
        const havocNote = props.havoc ? ` + ${props.havoc} (Havoc) = <b>${critRollVal}</b>` : ` = <b>${critRollVal}</b>`;
        const chainNote = critCount > 1 ? ` · <b>бьёт по ${critCount} узлам!</b>` : "";
        const extra = critByNova > 1 ? ` (×${critByNova} крит. — для нова/торпед бросьте отдельно)` : "";
        critSection = `<div class="roll-damage-section"><div class="roll-damage-label">${ICO.crit} КРИТ! 1d5 (${cr.total})${havocNote} — ${esc(ce?.name || "")}${chainNote}${extra}</div><div class="roll-distort-desc">${esc(ce?.text || "")}</div><button class="wh-ship-crit-apply-btn" type="button" data-crit-roll="${critRollVal}"${countAttr}${tgtAttr}>⚡ Применить крит${critCount > 1 ? ` (×${critCount})` : ""} к узлу → ${esc(tgtLabel)}</button></div>`;
      }
      // Крит без урона Прочности всё равно наносит 1 очко Прочности.
      if (!props.isIonDestabilizer && (critHappens || critByNova > 0) && totalHI === 0) totalHI = 1;

      const extraCpLoss = (!props.isIonDestabilizer && props.lifetakerPerHit > 0 && hitsAfter > 0)
        ? (hitsAfter * props.lifetakerPerHit)
        : 0;
      const cpExtraAttr = extraCpLoss > 0 ? ` data-cp-extra="${extraCpLoss}"` : "";

      // Особые эффекты боеголовок торпед (Книга Пустоты v.2, стр. 138–139, 195).
      let warheadFx = nova || torp ? `<details><summary>${esc((nova || torp).label)}</summary>${esc((nova || torp).special)}</details>` : "";
      if (nova && (hitsAfter || nova.id === "emp")) {
        const fx = { emp: [`1d5+${hitsAfter}`, "Слепота и глухота (СХ)"], doppler: ["1d5", "Подсветка (СР)"], vortex: ["1d5", "Потеря CM"], phosphex: ["1d5", "Снижение брони до ремонта"], grav: ["1d5", "Гравитационный шторм (СР)"] }[nova.id];
        if (fx) {
          const r = await new Roll(fx[0]).evaluate();
          allRolls.push(r);
          warheadFx += `<div>${fx[1]} · ${r.total}</div>`;
        }
      }
      if (torp && hitsAfter > 0) {
        if (torp.id === "melta") {
          warheadFx = `<div class="roll-distort-desc">🔥 <b>Мельта-боеголовка:</b> случайный узел цели автоматически охвачен <b>Пожаром</b>!</div>`;
        } else if (torp.id === "virus" && penetrated > 0) {
          const vcp = await new Roll(`${3 * penetrated}d10`).evaluate(), vcm = await new Roll(`${2 * penetrated}d10`).evaluate();
          allRolls.push(vcp, vcm);
          warheadFx = `<div class="roll-distort-desc">☣️ <b>Вирусная боеголовка:</b> экипаж цели дополнительно теряет <b>${vcp.total} CP</b> и <b>${vcm.total} CM</b>!</div>`;
        } else if (torp.id === "vortex") {
          const vcm = await new Roll("1d5").evaluate();
          allRolls.push(vcm);
          warheadFx = `<div class="roll-distort-desc">🌀 <b>Вортексная боеголовка:</b> броня проигнорирована, цель дополнительно теряет <b>${vcm.total} CM</b>.</div>`;
        } else if (torp.id === "boarding" && penetrated) {
          warheadFx = `<div class="roll-distort-desc">⚔️ <b>Абордажная торпеда:</b> партия пробила обшивку — проведите «Ударил-отступил».</div>`;
        } else if (torp.id === "atomic") {
          warheadFx = `<div class="roll-distort-desc">☢️ <b>Атомная боеголовка:</b> единый залп. При уроне корпусу дополнительно −1d5 CP, в повреждённых узлах радиация 7.</div>`;
        } else if (torp.id === "drukhari") {
          warheadFx = `<div class="roll-distort-desc">🩸 <b>Кровопийца (друкхари):</b> цель теряет <b>−${hitsAfter * 2} SPD</b> и <b>−${hitsAfter * 30}</b> к броскам на увеличение скорости (${hitsAfter} поп.). Снять — Срочным ремонтом.</div>`;
        } else if (torp.id === "sonic") {
          warheadFx = `<div class="roll-distort-desc">🔊 <b>Звуковая (эльдар):</b> урон полностью игнорирует броню цели.</div>`;
        } else if (torp.id === "hacker") {
          const hk = await new Roll(`1d5+${Math.floor((deg - 1) / 2)}`).evaluate();
          allRolls.push(hk);
          warheadFx = `<div class="roll-distort-desc">⚡ <b>Взломщик:</b> хакерская атака выводит из строя <b>${hk.total}</b> случайных систем цели (1d5 + ${Math.floor((deg - 1) / 2)} доп. СУ).</div>`;
        }
      }

      const vsNote = vsButton(tgtAttr, Math.min(effShields,shieldsUsed + flickerFailed + equation.strip), o.face);
      const flickerNote = flickerRolls.length
        ? `<div class="roll-threshold" style="font-size:0.82em;">Мерцающие щиты цели (1d10: ${flickerRolls.join(", ")})${flickerFailed ? ` — <b>${flickerFailed}</b> лок. перегруз.!` : " — устояли."}</div>`
        : "";
      const volkiteNote = (props.volkite && hitsBeforeVolkite > 0)
        ? ` · <b>Волкитное ×2 = ${hitsAfter}</b>`
        : "";
      const lifetakerNote = extraCpLoss > 0
        ? `<div class="roll-threshold" style="font-size:0.82em;">💀 <b>Забирающее жизни:</b> доп. потери экипажа <b>−${extraCpLoss} CP</b> (${hitsAfter} поп. × ${props.lifetakerPerHit}).</div>`
        : "";
      const dtParts = dmgParts.length ? ` <span style="opacity:.7">[${dmgParts.join(" + ")}]</span>` : "";
      const armourNote = noHullDmg ? "особый эффект без урона Прочности"
        : props.isIonDestabilizer ? "Ионный взрыв: игнор брони, 0 HI"
        : ignoreArmour ? `игнор брони${tpReroll ? ` · TP(${tpReroll})` : ""}`
        : `броня ${effArmour}${tpReroll ? ` · TP(${tpReroll}): переброс кубов ≤${tpReroll}` : ""}`;
      const damageBlock = props.isIonDestabilizer
        ? `<div class="roll-damage-section">
            <div class="roll-damage-label">⚡ Ионный взрыв: сумма <b>${dmgParts.reduce((a, b) => a + b, 0)}</b>${dtParts} → обесточено узлов: <b>${ionUnpowered}</b> (0 HI)</div>
            ${ionUnpowered > 0 ? `<button class="wh-ship-ion-btn" type="button" data-ion-count="${ionUnpowered}"${tgtAttr}>⚡ Обесточить ${ionUnpowered} узл. → ${esc(tgtLabel)}</button>` : ""}
          </div>`
        : (!noHullDmg ? `<div class="roll-damage-section">
            <div class="roll-damage-label">${ICO.dmg} Урон Прочности: <b>${totalHI}</b>${dtParts}${extraCpLoss ? ` · <b>−${extraCpLoss} CP</b>` : ""}</div>
            ${(totalHI > 0 || extraCpLoss > 0) ? `<button class="wh-ship-dmg-btn" type="button" data-hi="${totalHI}"${cpExtraAttr}${tgtAttr}>${ICO.dmg} Применить ${totalHI} HI${extraCpLoss ? ` + −${extraCpLoss} CP` : ""} → ${esc(tgtLabel)}</button>` : ""}
          </div>` : "");
      body = `
        ${warpNoteHtml}
        ${warpFire?.selfHit ? `<div class="dmg-critical-block">🪞 <b>ЗЕРКАЛО ВАРПА!</b> Выстрел отразился обратно в «${esc(this.actor.name)}»!</div>` : ""}
        ${vulnDmg ? `<div class="roll-threshold" style="font-size:0.82em;">🎯 <b>Поиск уязвимости:</b> +${vulnDmg} HI урона и +1 к криту (потреблено).</div>` : ""}
        <div class="roll-outcome"><span class="roll-success">${ICO.hit} Попадание — ${deg} ст. успеха</span></div>
        <div class="roll-threshold">Попаданий: <b>${hitsRaw}</b>${shieldsUsed ? ` ${ICO.shield} −щиты ${shieldsUsed} = <b>${hitsBeforeVolkite}</b>` : ""}${volkiteNote} · ${armourNote}</div>
        ${flickerNote}${lifetakerNote}${damageBlock}
        ${warheadFx}
        ${critSection}${vsNote}`;
    }

    if (props.slowReload) {
      await markShipWeaponSlowReload(this.actor, item.id, 2);
      body += `<div class="roll-threshold" style="font-size:0.82em;opacity:.85;">⏳ <b>Медленная перезарядка:</b> орудие пропустит следующий СХ.</div>`;
    }

    const subline = `${WTYPE_LABELS[wt] || wt} · S ${effS}${mag ? ` · расход ${cost} ${mag.unit}` : ""}${critN ? ` · Крит ${critN}${(wt === "torpedo" || wt === "nova") ? "+" : ""}` : ""}${torp ? ` · ${ICO.torp} ${torp.label} ×${launched}${navTR ? ` (наведение +${navTR})` : ""}` : ""}`;
    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${ICO.torp} ${esc(item.name)} — Стрельба</div>
          <div class="roll-threshold">${subline}</div>
          <div class="roll-threshold">BS ${o.bs}${o.aim ? ` ${o.aim > 0 ? "+" : ""}${o.aim} приц.` : ""}${o.range ? ` ${o.range > 0 ? "+" : ""}${o.range} дальн.` : ""}${o.mod ? ` ${o.mod > 0 ? "+" : ""}${o.mod}` : ""}${novaPenalty ? ` ${novaPenalty} нова` : ""}${navTR ? ` ${navTR > 0 ? "+" : ""}${navTR} навед.` : ""}${penBS ? ` ${penBS > 0 ? "+" : ""}${penBS} штраф` : ""} → Порог <b>${threshold}</b></div>
          <div class="roll-dice">${ICO.dice} 1d100: <b>${rv}</b></div>
          ${body}
        </div>`,
      rolls: allRolls, sound: CONFIG.sounds.dice
    }, rollMode));
  },

  async _resolveSalvo(ids, o) {
    const rollMode = chatMode();
    const allRolls = [];
    const penBS = Number(this.actor.system.derived?.penalties?.bs) || 0;
    const halfS = !!this.actor.system.derived?.penalties?.strengthHalved;
    const bInfo = readMyBridgeForTarget(this.actor, o.tgt, ids);
    if (bInfo.bridge.noFireThisTurn) return ui.notifications.warn("Корабль выполняет манёвр «Оторваться» и не может вести огонь в этот СХ.");
    const cleanDmg = (raw) => { const m = String(raw || "").match(/\(?\d*\s*d\s*\d+\s*(?:[+\-]\s*\d+)?\)?\s*(?:[*x×]\s*\d+)?/i); return (m ? m[0] : raw || "1d10").replace(/\s+/g, "").replace(/[x×]/i, "*") || "1d10"; };
    const hits = [];
    const lines = [];
    const requests = [];
    const ops = this.actor.system.voidStores || {};
    const modes = new Set();
    for (const id of ids) {
      const it = this.actor.items.get(id);
      if (!it || isNodeDown(it.system) || (ops.targetUuid && ops.targetUuid === o.tgt?.uuid && ops.sourceArc && it.system.weapon?.arc !== ops.sourceArc))
        return ui.notifications.warn("Проверьте доступность орудий и выбранный борт.");
      modes.add(resolveShipWeaponProperties(it, this.actor).nonLethal);
      requests.push({ id, count: await gunStrength(effectiveWeapon(it.system), allRolls, halfS) });
    }
    if (modes.size > 1) return ui.notifications.warn("Несмертельные орудия требуют отдельного залпа.");
    if (!await spendCharges(this.actor, requests)) return ui.notifications.warn("Не хватает зарядов для полного залпа. Измените состав батарей.");
    await consumeVoidPsychicEffect(this.actor, "takingTheShot");
    const inWarp = isShipInWarpCombat(this.actor);
    const warpFire = inWarp ? await rollWarpCombatTable(this.actor, "fire", { postChat: false }) : null;
    const warpNoteHtml = warpFire
      ? `<div class="roll-threshold" style="font-size:0.84em;">🌀 <b>Варп-бой (${warpFire.bypassed ? "Варп-наведение" : `1d10=${warpFire.roll}`}):</b> ${esc(warpFire.name)} — ${esc(warpFire.text)}${warpFire.code === "echo" && warpFire.subRoll ? ` (цель −${warpFire.subRoll} CM)` : ""}</div>`
      : "";
    for (const { id, count: S } of requests) {
      const it = this.actor.items.get(id);
      const w = effectiveWeapon(it.system);
      const props = resolveShipWeaponProperties(it, this.actor);
      const critN = Number(w.crit) || 0;
      const own = (w.shipProps || it.system.shipProps || []).filter(p => p.key === "aimer").reduce((a, p) => a + (Number(p.rating) || 0), 0);
      const thr = o.bs + o.aim + (props.ignoreLongRange && o.range === -10 ? 0 : o.range) + o.mod + own + props.aimerBonus + penBS;
      const roll = await new Roll("1d100").evaluate(); allRolls.push(roll);
      if (props.slowReload) await markShipWeaponSlowReload(this.actor, it.id, 2);
      const test = evalTest(roll.total, thr);
      if (warpFire?.autoMiss || !test.success) {
        lines.push(`<div class="roll-threshold" style="font-size:0.82em;opacity:.8;">${esc(it.name)}: ${roll.total} vs ${thr} — ${warpFire?.autoMiss ? "отклонено варпом" : "промах"}</div>`);
        continue;
      }
      const deg = test.deg;
      const wHits = Math.min(Math.floor(deg * (props.barrage || 1)), S);
      let dmgF = cleanDmg(props.effective && o.distance > Number(props.effective.rating) ? props.effective.scope : w.damage);
      if (props.terminalPenetration > 0) dmgF = dmgF.replace(/(\d*d\d+)(?!r)/i, `$1ro<=${props.terminalPenetration}`);
      if (props.devastatingBonus > 0) dmgF = `${dmgF}+${props.devastatingBonus}`;
      const wDmgs = [];
      for (let i = 0; i < wHits; i++) { let dr; try { dr = await new Roll(dmgF).evaluate(); } catch (e) { dr = await new Roll("1d10").evaluate(); } allRolls.push(dr); wDmgs.push(dr.total); hits.push({ damage: dr.total, formula: dr.formula, props, crit: critN && deg >= critN }); }
      lines.push(`<div class="roll-threshold" style="font-size:0.82em;">${esc(it.name)}: ${deg} ст. → ${wHits} поп. [${wDmgs.join("+")}]${(!props.isIonDestabilizer && critN && deg >= critN) ? ` <b>крит!</b>` : ""}</div>`);
    }
    if (warpFire?.bonusHits && hits.length > 0) {
      const sample = hits[hits.length - 1];
      for (let bIdx = 0; bIdx < Number(warpFire.bonusHits); bIdx++) {
        const er = await new Roll(sample.formula).evaluate();
        allRolls.push(er);
        hits.push({ ...sample, damage: er.total });
      }
    }
    const effectiveTarget = warpFire?.selfHit ? this.actor : o.tgt;
    const selfDef = warpFire?.selfHit ? targetDefence(this.actor, o.face || "side") : null;
    const equation=await fleetVolley(this.actor,effectiveTarget,o.face,hits.length>0&&!warpFire?.ignoreShields);
    const effArmour = Math.max(0, selfDef ? selfDef.armour : (o.armour || 0)+equation.loss);
    const baseShields = selfDef ? selfDef.blocks : Math.max(0, o.shields || 0);
    const effShields = warpFire?.ignoreShields ? 0 : (warpFire?.doubleShields ? baseShields * 2 : baseShields);
    const targetFlickering = Boolean(effectiveTarget?.system?.derived?.combat?.flickeringShield);
    const flickerRolls = [];
    if (targetFlickering && effShields > 0 && hits.length > 0) {
      const checks = Math.min(effShields, hits.length);
      for (let i = 0; i < checks; i++) {
        const fr = await new Roll("1d10").evaluate();
        allRolls.push(fr);
        flickerRolls.push(fr.total);
      }
    }
    // С. 120. Стрелок задал очерёдность до бросков. Проникающие
    // сквозь щиты залпы не расходуют их и не занимают место в очереди.
    const ordered = hits.filter(h => !h.props.penetratingShields);
    const salvoRes = resolveVoidShieldsAndHull({
      rawDamages: ordered.map(h => h.damage),
      orderedVolley: true,
      voidShields: effShields,
      shieldsApply: !warpFire?.ignoreShields,
      sumDamage: true,
      flickeringShield: targetFlickering,
      flickerRolls
    });
    const shieldsUsed = salvoRes.shieldsUsed;
    const passed = [];
    let volkiteExtra = 0;
    let index = 0;
    for (const hit of hits) {
      if (!hit.props.penetratingShields && !warpFire?.ignoreShields) {
        const pos = index++;
        if (pos < effShields && !salvoRes.flickerDetails[pos]?.failed) continue;
      }
      passed.push(hit);
      if (hit.props.volkite) {
        const extra = await new Roll(hit.formula).evaluate();
        allRolls.push(extra);
        passed.push({ ...hit, damage: extra.total });
        volkiteExtra++;
      }
    }
    const kinetic = passed.filter(h => !h.props.isIonDestabilizer && !h.props.nonLethal);
    const ion = passed.filter(h => h.props.isIonDestabilizer);
    const isIonSalvo = ion.length > 0 && !kinetic.length;
    const sum = group => group.reduce((n, hit) => n + hit.damage, 0);
    const normal = kinetic.filter(h => !h.props.penetratingArmour);
    const allIgnoreArmour = !normal.length;
    let totalHI = sum(kinetic) - Math.min(sum(normal), effArmour);
    let vulnDmg = 0, vulnCrit = 0;
    if (!warpFire?.selfHit && kinetic.length > 0 && bInfo.vulnApplies) {
      const vr = await new Roll("1d5").evaluate();
      allRolls.push(vr);
      vulnDmg = Number(vr.total) || 0;
      vulnCrit = 1;
      totalHI += vulnDmg;
      await consumeBridgeEffect(this.actor, "vulnerability");
    }
    const extraCpLoss = kinetic.reduce((n, h) => n + (h.props.lifetakerPerHit || 0), 0);
    const ionUnpoweredCount = Math.floor(sum(ion) / 5);
    const critical = kinetic.filter(h => h.crit);
    const maxHavoc = Math.max(0, ...critical.map(h => h.props.havoc || 0));
    const maxCritTargets = Math.max(1, ...critical.map(h => h.props.chainReactionTargets || 1));
    const cpExtraAttr = extraCpLoss > 0 ? ` data-cp-extra="${extraCpLoss}"` : "";
    const tgtAttr = effectiveTarget?.uuid ? ` data-target-uuid="${esc(effectiveTarget.uuid)}"` : "";
    const tgtLabel = effectiveTarget?.name || "отмеченной цели";
    let critSection = "";
    const doCrit = critical.length > 0 || Boolean(warpFire?.autoCrit && kinetic.length > 0);
    const talentCritMod = Number(this.actor.system.derived?.crewTalents?.critMod) || 0;
    if (doCrit) {
      const cr = await new Roll("1d5").evaluate(); allRolls.push(cr);
      const critVal = Math.min(11, cr.total + maxHavoc + vulnCrit + talentCritMod + (o.face === "dorsal" ? 1 : 0));
      const ce = getShipCrit(critVal);
      if (totalHI === 0) totalHI = 1;
      const critCount = (critVal === 1 || critVal === 2) ? maxCritTargets : 1;
      const countAttr = critCount > 1 ? ` data-crit-count="${critCount}"` : "";
      critSection = `<div class="roll-damage-section"><div class="roll-damage-label">${ICO.crit} КРИТ! 1d5 (${cr.total})${maxHavoc ? ` + ${maxHavoc} (Havoc)` : ""} = <b>${critVal}</b> — ${esc(ce?.name || "")}${critCount > 1 ? ` · <b>${critCount} узла</b>` : ""}</div><div class="roll-distort-desc">${esc(ce?.text || "")}</div><button class="wh-ship-crit-apply-btn" type="button" data-crit-roll="${critVal}"${countAttr}${tgtAttr}>⚡ Применить крит${critCount > 1 ? ` (×${critCount})` : ""} к узлу → ${esc(tgtLabel)}</button></div>`;
    }
    const vsNote = vsButton(tgtAttr, Math.min(effShields,shieldsUsed + salvoRes.flickerFailed + equation.strip), o.face);
    const ionBlock = ion.length
      ? `<div class="roll-damage-section">
          <div class="roll-damage-label">⚡ Ионный взрыв: обесточено узлов — <b>${ionUnpoweredCount}</b> (0 HI)</div>
          ${ionUnpoweredCount > 0 ? `<button class="wh-ship-ion-btn" type="button" data-ion-count="${ionUnpoweredCount}"${tgtAttr}>⚡ Обесточить ${ionUnpoweredCount} узл. → ${esc(tgtLabel)}</button>` : ""}
        </div>`
      : "";
    const dmgBlock = ionBlock + (isIonSalvo ? "" : `<div class="roll-damage-section">
          <div class="roll-damage-label">${ICO.dmg} Урон Прочности: <b>${totalHI}</b>${extraCpLoss ? ` · <b>−${extraCpLoss} CP</b>` : ""}</div>
          ${(totalHI > 0 || doCrit || extraCpLoss > 0) ? `<button class="wh-ship-dmg-btn" type="button" data-hi="${totalHI}"${cpExtraAttr}${tgtAttr}>${ICO.dmg} Применить ${totalHI} HI${extraCpLoss ? ` + −${extraCpLoss} CP` : ""} → ${esc(tgtLabel)}</button>` : ""}
        </div>`);
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${ICO.crit} Залп макробатарей — ${esc(this.actor.name)}${effectiveTarget ? ` → ${esc(effectiveTarget.name)}` : ""}</div>
        <div class="roll-threshold">BS ${o.bs}${o.aim ? ` ${o.aim > 0 ? "+" : ""}${o.aim} приц.` : ""}${o.range ? ` ${o.range > 0 ? "+" : ""}${o.range} дальн.` : ""}${o.mod ? ` ${o.mod > 0 ? "+" : ""}${o.mod}` : ""}${penBS ? ` ${penBS > 0 ? "+" : ""}${penBS} штраф` : ""}</div>
        ${warpNoteHtml}
        ${warpFire?.selfHit ? `<div class="dmg-critical-block">🪞 <b>ЗЕРКАЛО ВАРПА!</b> Залп отразился обратно в «${esc(this.actor.name)}»!</div>` : ""}
        ${vulnDmg ? `<div class="roll-threshold" style="font-size:0.82em;">🎯 <b>Поиск уязвимости:</b> +${vulnDmg} HI урона и +1 к криту (потреблено).</div>` : ""}
        ${lines.join("")}
        <div class="roll-threshold">Всего попаданий: <b>${hits.length}</b>${shieldsUsed ? ` ${ICO.shield} −щиты ${shieldsUsed}` : ""}${salvoRes.flickerFailed ? ` (мерцание: ${salvoRes.flickerFailed} пробило)` : ""}${volkiteExtra ? ` · Волкитное +${volkiteExtra}` : ""} = <b>${passed.length}</b>${isIonSalvo ? " · Ионный взрыв" : (hits.length && allIgnoreArmour ? " · игнор брони" : ` · броня −${effArmour}`)}</div>
        ${dmgBlock}
        ${critSection}${vsNote}
      </div>`,
      rolls: allRolls, sound: CONFIG.sounds.dice
    }, rollMode));
  }
};

/** Слушатели стрельбы, торпед и залпов макробатарей. */
export function bindWeaponsFireListeners(sheet, html) {
  // Создать новую торпеду (боеголовка + наведение).
  html.find(".ship-create-torpedo").click(async () => {
    const [it] = await sheet.actor.createEmbeddedDocuments("Item", [
      { name: "Новая торпеда", type: "torpedo", system: { warhead: "plasma", navSystem: "standard", quantity: 1 } }
    ]);
    it?.sheet.render(true);
  });

  // Стрельба из орудия — прицеливание и окно атаки.
  html.find(".ship-fire-weapon").click(ev => {
    const it = sheet.actor.items.get(ev.currentTarget.dataset.itemId);
    if (it) sheet._aimAndFire(it);
  });

  // Сбросить статус медленной перезарядки (Slow Reload) вручную.
  html.find(".ship-clear-reload").click(async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const id = ev.currentTarget.dataset.itemId;
    if (!id || !sheet.isEditable) return;
    await clearShipWeaponSlowReload(sheet.actor, id);
    ui.notifications.info("Перезарядка орудия сброшена.");
  });

  html.find(".ship-salvo-roll").click(() => sheet._showSalvoDialog());
}
