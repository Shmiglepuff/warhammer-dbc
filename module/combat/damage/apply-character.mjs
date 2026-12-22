import { interceptChaosShield } from "../../elite/chaos-shield.mjs";
import { arenaAttacker, pendingArena, settleArena, arenaNote } from "../../elite/wych-arena.mjs";
// module/combat/damage/apply-character.mjs
// Применение урона к персонажу / демону (или маршрутизация к технике / Орде).

import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { applyCriticalEffects, isLethalCritEffect } from "../crit-fx.mjs";
import { talentDamageIn } from "../../constants/talent-mechanics.mjs";
import { applyDamageToVehicle } from "../vehicle.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { chatMode, applyChatMode, actorItemsArray, getSystemSetting } from "../../helpers/utils.mjs";
import { safeUuidSync } from "../../helpers/actor-resolve.mjs";
import { esc } from "../../helpers/html.mjs";
import { isHelmetOffEffective, resolveActorPowerArmour } from "../../constants/power-armour-history.mjs";
import { isHandShield, shieldCoversLocation } from "../hand-shield.mjs";
import { rollActiveShield } from "./shield-roll.mjs";
import { LOCATION_TO_ARMOR, SIDE_RU, vehicleSideFrom, calculateDamageAbsorption } from "./absorption.mjs";
import { applyDamageToHorde, resolveDamageAttacker } from "./apply-horde.mjs";

const getDialogV2 = () => globalThis.foundry?.applications?.api?.DialogV2;

let _ablativeConsumer = null;

/**
 * Зарегистрировать потребитель входящего урона для аблативных пулов / атомарного Undo-снимка.
 * Позволяет слою automation подключаться к combat/damage без обратной статической зависимости.
 * @param {Function|null} fn
 */
export function registerAblativeDamageConsumer(fn) {
  _ablativeConsumer = typeof fn === "function" ? fn : null;
}

function _actorHasRegeneration(actor) {
  if ((Number(actor?.system?.haemActive?.regen) || 0) > 0) return true;
  if ((Number(actor?.system?.implantRegen) || 0) > 0) return true;
  const types = new Set(["trait", "ability", "mutation"]);
  for (const it of actorItemsArray(actor)) {
    if (!types.has(it.type)) continue;
    const nm = String(it.name || "");
    if (/Wraithbone/i.test(nm)) continue;
    const slug = String(it.system?.mechSlug || it.system?.slug || it.flags?.["warhammer-dbc"]?.mechSlug || "").toLowerCase();
    if (slug === "regeneration" || /^(?:Regeneration|Регенерация)\b/i.test(nm)) return true;
  }
  return false;
}

/**
 * Структурированная проверка подавления Регенерации без парсинга HTML имён акторов/оружия.
 * @returns {"fire"|"acid"|"warp"|null}
 */
export function resolveRegenSuppressionReason({
  damageType = "",
  subtype = "",
  weaponProps = null,
  netDamage = 0,
  warpSoak = false,
  melta = false
} = {}) {
  if (!(Number(netDamage) > 0)) return null;
  const sub = String(subtype || "").trim().toLowerCase();
  const dt  = String(damageType || "").trim().toLowerCase();
  const propsHas = (key) => {
    if (!weaponProps) return false;
    if (Array.isArray(weaponProps)) return weaponProps.some(p => (typeof p === "string" ? p : p?.key) === key);
    if (weaponProps instanceof Set) return weaponProps.has(key);
    return Boolean(weaponProps[key]);
  };
  if (sub === "fl" || dt === "fire" || dt === "flame" || melta || propsHas("flame") || propsHas("melta")) {
    return "fire";
  }
  if (sub === "ac" || dt === "acid" || dt === "corrosive" || propsHas("acid") || propsHas("corrosive")) {
    return "acid";
  }
  if (warpSoak || dt === "warp" || sub === "warp" || propsHas("warpSoak") || propsHas("warpWeapon")) {
    return "warp";
  }
  return null;
}

/** Применить урон к актору (маршрутизирует технику и Орду в профильные обработчики). */
export async function applyDamageToActor(actor, damageData = {}) {
  if (actor.type === "vehicle") {
    const VEH_PARTS = ["Ходовая", "Корпус", "Орудие", "Башня"];
    let side = damageData.side, autoSide = "";
    if (!side && damageData.attackerTokenUuid) {
      const vt = (damageData.targetTokenUuid && safeUuidSync(damageData.targetTokenUuid))
        || actor.token || actor.getActiveTokens?.()[0]?.document;
      const at = safeUuidSync(damageData.attackerTokenUuid);
      side = vehicleSideFrom(vt, at);
      if (side) autoSide = SIDE_RU[side];
    }
    return applyDamageToVehicle(actor, {
      ...damageData,
      autoSide,
      side: side || "side",
      vehicleLocation: VEH_PARTS.includes(damageData.hitLocation) ? damageData.hitLocation : "Корпус"
    });
  }

  if (actor.type === "horde") return applyDamageToHorde(actor, damageData);

  const {
    penetration = 0,
    damageType = "impact",
    hitLocation = "Торс",
    attackerName = "",
    weaponName = "",
    felling = 0,
    primitive = false,
    ignoreShield = false,
    warpSoak = false,
    melta = false,
    sanctified = false,
    ignoreDome = false,
    critBonus = 0,
    shieldRatingPenalty = 0,
    baneRating = 0,
    extremeLevel: initialExtremeLevel = 0,
    unsoakable = false
  } = damageData;

  const system     = actor.system || {};
  const absorption = system.absorption || {};
  let effectiveHitLocation = hitLocation;
  const preRedirectNotes = [];
  const armorKeyInit = LOCATION_TO_ARMOR[effectiveHitLocation] || "body";
  const isJointInit  = effectiveHitLocation === "Сочленение / Шея";
  const isEyeInit    = effectiveHitLocation === "Глаз (Голова)";

  // Перенаправление попадания в Голову в Торс: закрытый горжет Мк X Гравис / поле смещения Парагон / Горжет (X) на случайном попадании.
  if (armorKeyInit === "head" && !isJointInit && !isEyeInit && !damageData.calledShot && !damageData.faceShot && !unsoakable) {
    if (absorption.headRedirectToBody) {
      effectiveHitLocation = "Торс";
      preRedirectNotes.push(`${absorption.headRedirectSource || "Защита головы"}: попадание в Голову перенаправлено в Торс`);
    } else if ((Number(absorption.gorgetRating) || 0) > 0) {
      const gThr = Number(absorption.gorgetRating);
      let gRoll = Number(damageData.gorgetRoll);
      if (!Number.isFinite(gRoll) || gRoll < 1 || gRoll > 10) {
        if (typeof globalThis.Roll === "function") {
          const r = await new Roll("1d10").evaluate();
          gRoll = r.total;
        } else {
          gRoll = Math.floor(Math.random() * 10) + 1;
        }
      }
      if (gRoll >= gThr) {
        effectiveHitLocation = "Торс";
        preRedirectNotes.push(`Горжет (${gThr}): 1d10 = ${gRoll} ≥ ${gThr} — удар в Голову перенаправлен в Торс`);
      } else {
        preRedirectNotes.push(`Горжет (${gThr}): 1d10 = ${gRoll} < ${gThr} — попадание прошло в Голову`);
      }
    }
  }

  const effDamageData = effectiveHitLocation === hitLocation
    ? damageData
    : { ...damageData, hitLocation: effectiveHitLocation };
  const armorKeyPre = LOCATION_TO_ARMOR[effectiveHitLocation] || "body";
  const isJointPre  = effectiveHitLocation === "Сочленение / Шея";
  const isEyePre    = effectiveHitLocation === "Глаз (Голова)";

  let rearAttack = effDamageData.rearAttack;
  if (!unsoakable && !warpSoak && !effDamageData.ignoreArmor && absorption.rear && !isJointPre && !isEyePre && rearAttack === undefined) {
    const DialogV2 = getDialogV2();
    if (DialogV2?.confirm) {
      rearAttack = await DialogV2.confirm({
        window: { title: `Атака по ${actor.name}` },
        classes: ["warhammer-dbc"],
        content: `<p>На цели броня с ослабленным тылом. Атака пришла с <b>задней арки 180°</b>?</p>`,
        rejectClose: false
      });
    } else {
      rearAttack = false;
    }
  }

  // ── Чистый расчёт поглощения (стр. 42, 240: Силовой щит катится ПОСЛЕ Поглощения) ──
  const chains = await interceptChaosShield(actor, effDamageData);
  const wych = damageData.arenaHit && arenaAttacker(damageData.arenaHit);
  const boost = wych && pendingArena(wych, damageData, actor);
  if (chains) {
    if (boost) await settleArena(wych, damageData, actor, boost, true);
    return chains;
  }
  // Владелец атакующего выбрал один кубик. Проверяем щит по возможному урону,
  // но не меняем Раны, штрафы и экстремальный урон до разрешения защиты.
  const estimate = boost ? { ...effDamageData, rawDamage:effDamageData.rawDamage + boost.spent,
    extreme:effDamageData.extreme || boost.extreme } : effDamageData;
  const calcOpts = { rearAttack: Boolean(rearAttack) };
  let calc = calculateDamageAbsorption(actor, estimate, calcOpts);
  const { distRating, hasDistortion, armorKey, isRearAttack } = calc;
  let extremeLevel = initialExtremeLevel;

  // ── Бросок силового щита ПОСЛЕ Поглощения (стр. 240: только если прошёл непоглощённый урон) ──
  const skipAllShields = ignoreShield && !hasDistortion;
  const shieldResult = (!skipAllShields && calc.netDamage > 0)
    ? await rollActiveShield(actor, {
        skipWarp: sanctified,
        warpWeapon: warpSoak,
        ignoreDome,
        ignoreHandShield: Boolean(damageData.ignoreHandShield),
        distortionRating: distRating,
        shieldRatingPenalty,
        armorKey,
        rearAttack: isRearAttack
      })
    : null;
  const paid = boost && await settleArena(wych, damageData, actor, boost, !!shieldResult?.blocked);
  if (shieldResult?.blocked) return { netDamage: 0, blocked: true };
  if (boost && !paid) calc = calculateDamageAbsorption(actor, effDamageData, calcOpts);
  if (paid) {
    if (paid.extreme && calc.extreme) extremeLevel = (await new Roll("1d5").evaluate()).total + paid.extraExtreme;
    calc.armorNotes.unshift(arenaNote(paid));
  }
  if (preRedirectNotes.length) calc.armorNotes.unshift(...preRedirectNotes);
  const {
    sub, phys, rawDamage, tb, armorAP, effArmorAP, effectivePenetration, totalAbsorption,
    armorNotes, extreme: calcExtreme
  } = calc;
  let netDamage = calc.netDamage;

  let priorCoating = null;
  // Аблативная модификация брони/щита (+5 AP, −1 за каждое попадание по прикрытой зоне; приоритет щиту).
  if (!unsoakable && !damageData.ignoreArmor && !warpSoak && !isJointPre && !isEyePre && rawDamage > 0) {
    const itemsList = actorItemsArray(actor);
    const isAblMod = (m) => m?.type === "armorMod"
      && !(m.system?.activatable && !m.system?.active)
      && Boolean(m.system?.effects?.ablativeAp || /^Аблативная(?![а-яё])|^Ablative\b/i.test(String(m.name || "")));
    const remForAbl = (m) => {
      const deg = Math.max(0, Number(
        typeof m.getFlag === "function" ? m.getFlag("warhammer-dbc", "ablativeDegraded") : m.flags?.["warhammer-dbc"]?.ablativeDegraded
      ) || 0);
      const base = Number(m.system?.effects?.apAll) > 0 ? Number(m.system.effects.apAll) : 5;
      return { deg, base, rem: Math.max(0, base - deg) };
    };
    let ablTargetMod = null;
    let ablHostName = "";
    // 1) Приоритет — экипированный ручной щит, прикрывающий локацию (если щит не проигнорирован).
    if (!damageData.ignoreHandShield) {
      for (const w of itemsList) {
        if (!isHandShield(w) || !w.system?.equipped || !shieldCoversLocation(actor, w, armorKey)) continue;
        const wId = w.id ?? w._id;
        const m = itemsList.find(it => isAblMod(it) && it.system?.installedOn === wId && remForAbl(it).rem > 0);
        if (m) { ablTargetMod = m; ablHostName = w.name || "щит"; break; }
      }
    }
    // 2) Иначе — надетая броня, прикрывающая эту локацию.
    if (!ablTargetMod) {
      for (const a of itemsList) {
        if (a.type !== "armor" || !a.system?.equipped) continue;
        if (armorKey === "head" && isHelmetOffEffective(a)) continue;
        if (!((Number(a.system?.[armorKey]) || 0) > 0)) continue;
        const aId = a.id ?? a._id;
        const m = itemsList.find(it => isAblMod(it) && it.system?.installedOn === aId && remForAbl(it).rem > 0);
        if (m) { ablTargetMod = m; ablHostName = a.name || "броня"; break; }
      }
    }
    if (ablTargetMod) {
      const { deg, rem } = remForAbl(ablTargetMod);
      priorCoating = { id: ablTargetMod.id, degraded: deg };
      const nextDeg = deg + 1;
      const nextRem = Math.max(0, rem - 1);
      if (typeof ablTargetMod.setFlag === "function") {
        await ablTargetMod.setFlag("warhammer-dbc", "ablativeDegraded", nextDeg);
      } else if (typeof ablTargetMod.update === "function") {
        await ablTargetMod.update({ "flags.warhammer-dbc.ablativeDegraded": nextDeg });
      } else {
        ablTargetMod.flags ??= {};
        ablTargetMod.flags["warhammer-dbc"] ??= {};
        ablTargetMod.flags["warhammer-dbc"].ablativeDegraded = nextDeg;
      }
      armorNotes.push(`Аблативная (${esc(ablHostName)}): слой повреждён (+${rem} → +${nextRem} AP${nextRem === 0 ? ", модификация утрачена" : ""})`);
    }
  }

  // Латы Ржавчины (Нургл): попадание рукопашного оружия — разрушение 1–75 как Power Field или Corrosive (3) по атакующему.
  if (absorption.chaosRust && damageData.isMelee && rawDamage > 0) {
    armorNotes.push("Латы Ржавчины (Нургл): проверка разрушения рукопашного оружия атакующего (1–75 как Power Field); если уцелело — атакующий получает Corrosive (3) (Уклонение как от Blast (1))");
  }

  if (baneRating > 0 && netDamage > 0) {
    armorNotes.push(`Погибель (${baneRating}): тест T−${baneRating * 10} или Провалы непоглощаемого C-урона`);
  }

  // Приём «Оглушить» (стр. 38): непоглощённый урон игнорируется → Оглушение на 1 Ход за каждый нечётный урон.
  if (damageData.stunOnly && netDamage > 0) {
    const stunR = Math.ceil(netDamage / 2);
    const curS = Number(system.conditions?.stunnedRounds) || 0;
    await actor.update({ "system.conditions.stunned": true, "system.conditions.stunnedRounds": Math.max(curS, stunR) });
    await ChatMessage.create(applyChatMode({
      speaker: { alias: "Система" },
      content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("bolt", "#ffbf52")}Оглушить → ${esc(actor.name)}</div>
        <div class="roll-damage-meta">Урон ${rawDamage} − Поглощение ${totalAbsorption} = ${netDamage} (урон заменён на Оглушение)</div>
        <div class="roll-outcome"><span class="roll-failure">Цель Оглушена на <b>${stunR}</b> Ход(ов)</span></div></div>`
    }, chatMode()));
    return { netDamage, stunned: true };
  }

  const currentWounds   = system.wounds?.value    ?? 0;
  const currentCritical = system.wounds?.critical ?? 0;

  let newWounds   = currentWounds;
  let newCritical = currentCritical;
  let critEffect  = null;
  let gotCritical = false;

  const actorUpdate = {};

  // Аблативные Раны брони (сверхброня, стр. 235) тратятся РАНЬШЕ настоящих и проверки ухода в минус.
  let ablativeLine = "";
  let armorAblativeAbsorbed = 0;
  const armorAblativeSnapshot = [];
  if (netDamage > 0 && !damageData.ignoreArmor && !unsoakable && !warpSoak) {
    const abl = actorItemsArray(actor).find(i => i.type === "armor" && i.system.equipped
      && !(armorKey === "head" && isHelmetOffEffective(i))
      && (Number(i.system.ablative?.value) || 0) > 0 && (Number(i.system[armorKey]) || 0) > 0);
    if (abl) {
      const cur = Number(abl.system.ablative.value) || 0;
      const used = Math.min(cur, netDamage);
      armorAblativeAbsorbed = used;
      if (abl.id) armorAblativeSnapshot.push({ id: abl.id, value: cur });
      netDamage -= used;
      await abl.update({ "system.ablative.value": cur - used });
      ablativeLine = `Аблативные Раны (${esc(abl.name)}): <b>${cur}</b> → <b>${cur - used}</b>`;
    }
  }

  // Временные аблативные пулы и единый атомарный Undo-снимок (через зарегистрированный consumer).
  // Вызываем consumer также если броневая аблативная защита поглотила весь удар, чтобы Undo-снимок восстановил её.
  let tempAblativeAbsorbed = 0;
  let ablUndoSnapshotId = null;
  if ((netDamage > 0 || armorAblativeSnapshot.length > 0 || priorCoating) && typeof _ablativeConsumer === "function") {
    const consumerDamageData = armorAblativeSnapshot.length
      ? { ...damageData, armorAblativeSnapshot }
      : damageData;
    const ablRes = await _ablativeConsumer({ actor, netDamage, priorCoating, hitLocation: effectiveHitLocation, damageData: consumerDamageData });
    if (ablRes && typeof ablRes === "object") {
      if (ablRes.undoSnapshotId) ablUndoSnapshotId = String(ablRes.undoSnapshotId);
      const absorbed = Math.max(0, Number(ablRes.absorbed) || 0);
      if (absorbed > 0) {
        tempAblativeAbsorbed = absorbed;
        netDamage = Number.isFinite(Number(ablRes.remaining))
          ? Math.max(0, Number(ablRes.remaining))
          : Math.max(0, netDamage - absorbed);
        if (Array.isArray(ablRes.log) && ablRes.log.length) {
          const tempSummary = ablRes.log.map(l => esc(l)).join("<br>");
          ablativeLine = ablativeLine ? `${ablativeLine}<br>${tempSummary}` : tempSummary;
        }
      }
    }
  }

  // Таланты и силовая броня атакующего/цели при уходе Ран в минус — после Аблативных Ран.
  const attackerActor = resolveDamageAttacker(damageData);
  const defTalentIn = talentDamageIn(actor);
  if (defTalentIn.oneAgainstAHundred && attackerActor?.type === "horde" && netDamage > 10) {
    armorNotes.push(`Один Против Сотни: урон от Орды ограничен 10 (было ${netDamage})`);
    netDamage = 10;
  }
  const paAttackerCrit = attackerActor ? (resolveActorPowerArmour(attackerActor).critDamageBonus || 0) : 0;
  const hasExplicitCritBonus = damageData.critBonus !== undefined && damageData.critBonus !== null && damageData.critBonus !== "";
  const effCritBonus = hasExplicitCritBonus ? (Number(critBonus) || 0) : paAttackerCrit;
  if (netDamage > 0 && netDamage > currentWounds) {
    if (effCritBonus) {
      netDamage = Math.max(0, netDamage + effCritBonus);
      const critSrc = (!hasExplicitCritBonus && paAttackerCrit > 0) ? "Наслаждение смертью" : "талант / броня атакующего";
      armorNotes.push(`Раны в минус: ${effCritBonus > 0 ? "+" : ""}${effCritBonus} урона (${critSrc})`);
    }
    if (!damageData.nightMaskApplied && attackerActor?.system?.harlequinMaskPassive?.nightMaskActive) {
      const aChars = attackerActor.system?.characteristics || {};
      const nightAdd = damageData.isMelee ? (aChars.ws?.bonus ?? 0) : (aChars.bs?.bonus ?? 0);
      if (nightAdd > 0) {
        netDamage += nightAdd;
        armorNotes.push(`Маска Ночи: +${nightAdd} урона при Критическом эффекте`);
      }
    }
    if (defTalentIn.trueGrit) {
      const tbv = system.characteristics?.t?.bonus ?? 0;
      const reduced = Math.max(1, netDamage - tbv, currentWounds + 1);
      if (reduced < netDamage) {
        armorNotes.push(`True Grit: −${netDamage - reduced} урона (T.b, Раны не выше −1)`);
        netDamage = reduced;
      }
    }
  }

  // Итоговый непоглощённый урон (после effCritBonus и True Grit, включая снятое с аблативных слоёв).
  const pierced = netDamage + armorAblativeAbsorbed + tempAblativeAbsorbed;

  let extremeCritLevel = 0;
  if (netDamage > 0) {
    const isLegHit  = armorKey === "leftLeg" || armorKey === "rightLeg";
    const isArmHit  = armorKey === "leftArm" || armorKey === "rightArm";
    const isHeadHit = armorKey === "head";
    const isBodyHit = armorKey === "body";
    const legCritMod = (isLegHit && !damageData.calledShot) ? (Number(absorption.critLegMod) || 0) : 0;
    const frenzyCritReduce = Math.max(0, Number(absorption.frenzyCritReduce) || 0);
    const hollowCritMod = (sub === "cr") ? (Number(absorption.hollowBonesCritMod) || 0) : 0;
    const implantZoneCritMod = (isHeadHit ? (Number(absorption.critHeadMod) || 0) : 0)
      + (isBodyHit ? (Number(absorption.critBodyMod) || 0) : 0)
      + ((isArmHit || isLegHit) ? (Number(absorption.critLimbsMod) || 0) : 0);
    const normDT = damageType === "explosive" ? "blast" : damageType;
    const implantTypeCritMod = ((normDT === "impact" || normDT === "blast") ? (Number(absorption.critIxMod) || 0) : 0)
      + (normDT === "rending" ? (Number(absorption.critRMod) || 0) : 0);
    const totalImplantCritDelta = hollowCritMod + implantZoneCritMod + implantTypeCritMod;

    const headCritIgnored = (lvl) => isHeadHit && (
      absorption.ignoreHeadCrit
      || ((Number(absorption.ignoreHeadCritMax) || 0) > 0 && lvl <= Number(absorption.ignoreHeadCritMax))
    );

    if (currentWounds >= netDamage) {
      newWounds = currentWounds - netDamage;
      const rawExtremeLvl = Math.max(0, Number(extremeLevel) || 0);
      if (calcExtreme && rawExtremeLvl > 0) {
        extremeCritLevel = Math.max(0, rawExtremeLvl + legCritMod + hollowCritMod - frenzyCritReduce);
        if (frenzyCritReduce > 0) {
          armorNotes.push(`Сбруя Ярости (Кхорн / Ярость): Экстр. Крит. Эффект −${frenzyCritReduce} (ур. ${extremeCritLevel})`);
        }
        if (legCritMod !== 0) {
          armorNotes.push(`Защита ног (Экстр. Крит. Эффект): ${legCritMod > 0 ? "+" : ""}${legCritMod} (ур. ${rawExtremeLvl} → ${extremeCritLevel})`);
        }
        if (hollowCritMod !== 0) {
          armorNotes.push(`Полые Кости (I(Cr) Экстр.): +${hollowCritMod} (ур. ${extremeCritLevel})`);
        }
        if (headCritIgnored(extremeCritLevel)) {
          critEffect = null;
          armorNotes.push("Распределённый Мозг: крит-эффект в голову проигнорирован");
        } else if (extremeCritLevel > 0) {
          const { getCriticalEffect } = await import("../../constants/critical-tables.mjs");
          critEffect = getCriticalEffect(damageType, effectiveHitLocation, extremeCritLevel);
        } else {
          critEffect = null;
        }
      }
    } else {
      const overflow = netDamage - currentWounds;
      newWounds      = 0;
      newCritical    = currentCritical + overflow;
      gotCritical    = true;

      let critEffectLevel = Math.max(0, newCritical + legCritMod + totalImplantCritDelta - frenzyCritReduce);
      if (frenzyCritReduce > 0) {
        armorNotes.push(`Сбруя Ярости (Кхорн / Ярость): Крит. Эффект −${frenzyCritReduce} (ур. ${critEffectLevel})`);
      }
      if (legCritMod !== 0) {
        armorNotes.push(`Защита ног (Крит. Эффект): ${legCritMod > 0 ? "+" : ""}${legCritMod} (ур. ${newCritical} → ${critEffectLevel})`);
      }
      if (hollowCritMod !== 0) {
        armorNotes.push(`Полые Кости (I(Cr) Крит.): +${hollowCritMod}`);
      }
      if (implantZoneCritMod !== 0) {
        armorNotes.push(`Имплантная защита (Крит. Эффект): ${implantZoneCritMod > 0 ? "+" : ""}${implantZoneCritMod}`);
      }
      if (implantTypeCritMod !== 0) {
        armorNotes.push(`Дефект скелета (Крит. Эффект): +${implantTypeCritMod}`);
      }
      if (headCritIgnored(critEffectLevel)) {
        critEffect = null;
        armorNotes.push("Распределённый Мозг: крит-эффект в голову проигнорирован");
      } else if (critEffectLevel > 0) {
        const { getCriticalEffect } = await import("../../constants/critical-tables.mjs");
        critEffect = getCriticalEffect(damageType, effectiveHitLocation, critEffectLevel);
      } else {
        critEffect = null;
      }
    }

    actorUpdate["system.wounds.value"] = newWounds;
    actorUpdate["system.wounds.critical"] = newCritical;
    actorUpdate["system.wounds.firstAidUsed"] = false;

    // Робы Мучения (Слаанеш): каждый полученный удар с уроном даёт +5 к WS/BS/S/A до конца боя (макс. 6 стеков = +30).
    if (absorption.chaosTorment) {
      const curStacks = Math.max(0, Math.min(6, Number(
        typeof actor.getFlag === "function" ? actor.getFlag("warhammer-dbc", "tormentStacks") : actor.flags?.["warhammer-dbc"]?.tormentStacks
      ) || 0));
      const nextStacks = Math.min(6, curStacks + 1);
      if (nextStacks > curStacks) {
        actorUpdate["flags.warhammer-dbc.tormentStacks"] = nextStacks;
      }
      armorNotes.push(`Робы Мучения: +${nextStacks * 5} к WS/BS/S/A до конца боя (${nextStacks}/6)`);
    }

    if (resolveActorPowerArmour(actor).pristineActive) {
      armorNotes.push("Первозданная броня повреждена — отметьте «Запятнана»");
    }
    if ((gotCritical || extremeCritLevel > 0) && critEffect && defTalentIn.painIsAnIllusion) {
      armorNotes.push("Боль — Лишь Иллюзия: тест W+0 уменьшает уровень Критического Эффекта на Успехи (мин. 1)");
    }
  }

  // Болевые модификации оружия Друкхари (Болевые Каналы / Похититель Боли / Болевой Проводник) при нанесении непоглощённого урона.
  if (pierced > 0 && attackerActor) {
    const painOnHit = Math.max(0, Number(damageData.painOnHit) || 0);
    const painOnLiving = Math.max(0, Number(damageData.painOnLiving) || 0);
    const painBonus = Math.max(0, Number(damageData.painBonus) || 0);
    const isNonLivingTarget = actor.type === "vehicle" || actor.type === "horde"
      || actor.type === "daemon" || actor.type === "demonPrince"
      || actorItemsArray(actor).some(i => i.type === "trait" && /^(?:Machine|Daemonic|Машина|Демоническ)/i.test(String(i.name || "")));
    let painGain = painOnHit + (isNonLivingTarget ? 0 : painOnLiving);
    let conductorTriggered = false;
    const targetTrackKey = String(actor.id || actor.uuid || actor.name || "");
    let nextConductorTargets = null;
    if (painGain > 0 && painBonus > 0 && targetTrackKey) {
      const prevTargets = Array.isArray(
        typeof attackerActor.getFlag === "function"
          ? attackerActor.getFlag("warhammer-dbc", "painConductorTargets")
          : attackerActor.flags?.["warhammer-dbc"]?.painConductorTargets
      ) ? [...(typeof attackerActor.getFlag === "function"
          ? attackerActor.getFlag("warhammer-dbc", "painConductorTargets")
          : attackerActor.flags?.["warhammer-dbc"]?.painConductorTargets)] : [];
      if (!prevTargets.includes(targetTrackKey)) {
        painGain += painBonus;
        conductorTriggered = true;
        prevTargets.push(targetTrackKey);
        nextConductorTargets = prevTargets;
      }
    }
    const attackerUsesPain = attackerActor.system?.race === "drukhari" || Boolean(attackerActor.system?.painActive);
    if (painGain > 0 && attackerUsesPain) {
      const curPain = Math.max(0, Number(attackerActor.system?.fate?.value) || 0);
      const maxPain = Math.max(curPain + painGain, Number(attackerActor.system?.fate?.max) || 99);
      const nextPain = Math.min(maxPain, curPain + painGain);
      const atkPatch = { "system.fate.value": nextPain };
      if (nextConductorTargets) atkPatch["flags.warhammer-dbc.painConductorTargets"] = nextConductorTargets;
      if (attackerActor.isOwner !== false && typeof attackerActor.update === "function") {
        await attackerActor.update(atkPatch);
      } else {
        attackerActor.system.fate ??= { value: 0, max: 99 };
        attackerActor.system.fate.value = nextPain;
        if (nextConductorTargets) {
          attackerActor.flags ??= {};
          attackerActor.flags["warhammer-dbc"] ??= {};
          attackerActor.flags["warhammer-dbc"].painConductorTargets = nextConductorTargets;
        }
      }
      armorNotes.push(`Болевые моды: ${esc(attackerActor.name)} получает +${painGain} Очк. Боли (${curPain} → ${nextPain})${conductorTriggered ? " [Болевой Проводник]" : ""}`);
    }
  }

  const mockery = Boolean(gotCritical && !sanctified && (
    ((actor.type === "daemon" || actor.type === "demonPrince") && actor.system.allegiance === "nurgle")
    || actor.items?.some(i => i.type === "trait" && /Mockery of Life|Насмешка Над Жизнью/i.test(i.name))
  ));
  const mockeryId = mockery ? foundry.utils.randomID() : "";
  if (mockeryId || (gotCritical && actor.getFlag?.("warhammer-dbc", "mockeryId"))) {
    actorUpdate["flags.warhammer-dbc.mockeryId"] = mockeryId;
  }
  if (Object.keys(actorUpdate).length > 0) {
    const updateOpts = { whAblativeHandled: true };
    if (ablUndoSnapshotId) updateOpts.whUndoSnapshotId = ablUndoSnapshotId;
    await actor.update(actorUpdate, updateOpts);
  }

  // ── Сообщение в чат ──────────────────────────────────────────────────────
  const rollMode = chatMode();
  const dtLabel  = DAMAGE_TYPES[damageType] || damageType;

  const propNotes = [];
  if (primitive)   propNotes.push("Примитивное: высокотех. AP ×2 (не более +6)");
  if (felling > 0) propNotes.push(`Разящее ${felling}: −Сверхъест. T`);
  if (ignoreShield && !warpSoak && !hasDistortion) propNotes.push("Силовое поле проигнорировано");
  propNotes.push(...armorNotes);

  const penNum = Math.max(0, Number(penetration) || 0);
  const armorBreakdown = warpSoak
    ? `<div class="dmg-absorption-detail">
        ${rollIcon("warp", "#c98bff")}Варп-Оружие: ${effArmorAP > 0 ? `W.b + AP <b>${effArmorAP}</b> → поглощение <b>${totalAbsorption}</b>` : `игнор брони/T.b — поглощение = W.b <b>${totalAbsorption}</b>`}
        ${propNotes.length ? `<div class="dmg-tb-note">${propNotes.join(" · ")}</div>` : ""}
      </div>`
    : `<div class="dmg-absorption-detail">
        AP брони: <b>${armorAP}</b>
        ${penNum > 0
          ? `− Pen <b>${effectivePenetration}</b>${effectivePenetration !== penNum ? ` (исходный ${penNum})` : ""} = <b>${effArmorAP}</b>`
          : ""}
        + T.b: <b>${tb}</b>
        = Поглощение: <b>${totalAbsorption}</b>
        ${penNum > 0
          ? `<span class="dmg-tb-note">(T.b не игнорируется пробитием)</span>`
          : ""}
        ${propNotes.length ? `<div class="dmg-tb-note">${propNotes.join(" · ")}</div>` : ""}
      </div>`;

  const woundsLine = (ablativeLine ? `${ablativeLine}<br>` : "") + (netDamage > 0
    ? `Раны: <b>${currentWounds}</b> → <b>${newWounds}</b>`
    : ablativeLine ? `Настоящие Раны не тронуты` : `Урон поглощён полностью`);

  // Насмешка Над Жизнью (Нургл) и Сус-ан Мембрана (Астартес, Раны не ниже −15).
  // Для Сус-ан сначала даём откатиться условному спасброску крита (напр. T+0) через applyCriticalEffects:
  // кнопка Сус-ан W+30 появляется ТОЛЬКО если спасбросок провален или крит безусловно смертелен.
  const canSusan = Boolean(((gotCritical && newCritical <= 15) || extremeCritLevel > 0) && actor.type === "character" && phys.susan);
  const critFx = critEffect
    ? await applyCriticalEffects(actor, critEffect, { noDeath: canSusan || mockery })
    : { html: "", rolls: [], died: false, savedFromDeath: false, pendingDeath: false, sawDeadOp: false, autoApplied: false };

  const textLethal = Boolean(critEffect && isLethalCritEffect(critEffect));
  const deadly = (critFx.autoApplied && critFx.sawDeadOp)
    ? Boolean(critFx.died || critFx.pendingDeath)
    : Boolean(textLethal && !critFx.savedFromDeath);
  const susan = Boolean(deadly && canSusan);

  const critLine = gotCritical ? `
    <div class="dmg-critical-block">
      <b>Критический урон</b> · отрицательные раны: <b>${newCritical}</b>
      ${critEffect ? `<div class="roll-crit-effect">${critEffect}</div>` : ""}
      ${critFx.html}
      ${susan ? `<button type="button" class="wh-susan-btn" data-actor-id="${esc(actor.id)}" data-actor-uuid="${esc(actor.uuid || "")}" data-token-id="${esc(actor.token?.id || "")}">${rollIcon("heart", "#8fd0ff")}Сус-ан Мембрана: тест W+30</button>` : ""}
      ${mockery ? `<button type="button" class="wh-mockery-btn" data-mockery-id="${esc(mockeryId)}" data-actor-id="${esc(actor.id)}" data-actor-uuid="${esc(actor.uuid || "")}" data-token-id="${esc(actor.token?.id || "")}" data-lethal="${deadly ? 1 : 0}">${rollIcon("skull", "#8ec957")}Насмешка Над Жизнью: тест T+10 (остаться на 0 Ран)</button>` : ""}
    </div>` : (extremeCritLevel > 0 && critEffect ? `
    <div class="dmg-critical-block">
      <b>Экстремальный критический эффект</b> · уровень: <b>${extremeCritLevel}</b>
      <div class="roll-crit-effect">${critEffect}</div>
      ${critFx.html}
      ${susan ? `<button type="button" class="wh-susan-btn" data-actor-id="${esc(actor.id)}" data-actor-uuid="${esc(actor.uuid || "")}" data-token-id="${esc(actor.token?.id || "")}">${rollIcon("heart", "#8fd0ff")}Сус-ан Мембрана: тест W+30</button>` : ""}
    </div>` : "");

  const shieldFailNote = (shieldResult && !shieldResult.blocked) ? `
    <div class="roll-threshold" style="color:var(--wh-warn, #f2b84b);">
      Щит не сработал — урон применён
    </div>` : "";

  const whFlags = { damageHandled: true };
  if (ablUndoSnapshotId) {
    whFlags.undoRef = { actorUuid: actor.uuid, snapshotId: ablUndoSnapshotId };
  }

  const messageData = applyChatMode({
    speaker: { alias: "Система" },
    ...(critFx.rolls.length ? { rolls: critFx.rolls } : {}),
    flags: { "warhammer-dbc": whFlags },
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">Урон → ${esc(actor.name)}</div>
        <div class="roll-damage-meta">
          Источник: <b>${esc(attackerName || "?")}</b>${weaponName ? ` (${esc(weaponName)})` : ""}
          · Место: <b>${esc(effectiveHitLocation)}${effectiveHitLocation !== hitLocation ? ` (из: ${esc(hitLocation)})` : ""}</b> · Тип: <b>${esc(dtLabel)}</b> · Урон: <b>${rawDamage}</b>
        </div>
        ${armorBreakdown}
        ${shieldFailNote}
        <div class="roll-damage-section">
          <div class="roll-section-head">Итог</div>
          ${pierced > 0
            ? `<div class="roll-hit-line">
                 <span class="roll-hit-idx">Непоглощённый урон</span>
                 <span class="roll-hit-dmg roll-hit-dmg-bad">${pierced}</span>
               </div>`
            : `<div class="roll-outcome"><span class="roll-success">Урон поглощён (${rawDamage} ≤ ${totalAbsorption})</span></div>`
          }
          <div class="roll-damage-meta">${woundsLine}</div>
        </div>
        ${critLine}
      </div>`
  }, rollMode);

  await ChatMessage.create(messageData);

  // Структурированное подавление Регенерации (огонь/кислота/варп) — без парсинга HTML имён.
  if (netDamage > 0 && getSystemSetting("enableTurnAutomation", true)) {
    const regenReason = resolveRegenSuppressionReason({
      damageType,
      subtype: sub,
      weaponProps: damageData.weaponProps,
      netDamage,
      warpSoak,
      melta
    });
    if (regenReason && _actorHasRegeneration(actor)) {
      const suppPayload = {
        active: true,
        reason: String(regenReason),
        round: globalThis.game?.combat?.round ?? null,
        ts: Date.now()
      };
      if (typeof actor.setFlag === "function") {
        await actor.setFlag("warhammer-dbc", "regenSuppressed", suppPayload);
      } else {
        actor.flags ??= {};
        actor.flags["warhammer-dbc"] ??= {};
        actor.flags["warhammer-dbc"].regenSuppressed = suppPayload;
      }
    }
  }

  // Авто-отметка павших (рядовые NPC на 0 Ран или реальная смерть от крита;
  // откладывается, если актор ещё должен бросить Sus-an Membrane или Mockery of Life).
  try {
    const deferDeath = Boolean(susan || mockery);
    const died = Boolean(gotCritical && deadly && !deferDeath);
    if (died || (!deferDeath && netDamage > 0 && newWounds <= 0 && actor.system?.minorNpc)) {
      const { maybeMarkDefeated } = await import("../auto-combat.mjs");
      await maybeMarkDefeated(actor, { diedFromCrit: died });
    }
  } catch (e) { console.warn("warhammer-dbc | maybeMarkDefeated:", e); }

  return { netDamage: pierced, woundsAfter: newWounds, criticalAfter: newCritical, blocked: false };
}
