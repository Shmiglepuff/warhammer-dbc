import { interceptChaosShield } from "../../elite/chaos-shield.mjs";
import { arenaAttacker, pendingArena, settleArena, arenaNote } from "../../elite/wych-arena.mjs";
// module/combat/damage/apply-character.mjs
// Применение урона к персонажу / демону (или маршрутизация к технике / Орде).

import { splinterCascadeTest } from "../../constants/drukhari-splinter.mjs";
import { isLethalCritEffect } from "../crit-fx.mjs";
import { talentDamageIn } from "../../constants/talent-mechanics.mjs";
import { resolveWave3TalentDerived } from "../../constants/talent-mech-wave3.mjs";
import { belisarianFurnaceCheck, activateBelisarianFurnace } from "../../constants/legion-curses-subraces.mjs";
import { applyCorrosiveArmorDegradation, applyCripplingStatus, applyPiercingStatus } from "../weapon-fx-wave4.mjs";
import { applyDamageToVehicle } from "../vehicle.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { chatMode, applyChatMode, actorItemsArray } from "../../helpers/utils.mjs";
import { safeUuidSync } from "../../helpers/actor-resolve.mjs";
import { esc } from "../../helpers/html.mjs";
import { isHelmetOffEffective, resolveActorPowerArmour } from "../../constants/power-armour-history.mjs";
import { rollActiveShield } from "./shield-roll.mjs";
import { LOCATION_TO_ARMOR, SIDE_RU, vehicleSideFrom, calculateDamageAbsorption } from "./absorption.mjs";
import { applyDamageToHorde, resolveDamageAttacker } from "./apply-horde.mjs";
import {
  resolveRegenSuppressionReason,
  applyShadowFieldInterception,
  degradeAblativeArmorMod,
  applyDrukhariPainOnHit,
  postCharacterDamageCardAndFinalize
} from "./apply-character-post.mjs";

export { resolveRegenSuppressionReason };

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

// Каждое последующее попадание должно увидеть уже списанные раны и
// израсходованные защиты. Попадания по разным целям остаются независимыми.
const pendingDamage = new WeakMap();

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

  const apply = () => applyCharacterHit(actor, damageData);
  const next = (pendingDamage.get(actor) ?? Promise.resolve()).then(apply, apply);
  pendingDamage.set(actor, next);
  try { return await next; }
  finally { if (pendingDamage.get(actor) === next) pendingDamage.delete(actor); }
}

async function applyCharacterHit(actor, damageData) {
  let { damageType = "impact", unsoakable = false } = damageData;
  const {
    penetration = 0,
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
    extremeLevel: initialExtremeLevel = 0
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
  const isJointPre = effectiveHitLocation === "Сочленение / Шея";
  const isEyePre   = effectiveHitLocation === "Глаз (Голова)";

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

  // ── Теневое Поле Друкхари (SHADOW_FIELD: 30 AP + 40 аблатива, 100% перехват, −E, ½X, Best ≤40) ──
  const sfRes = await applyShadowFieldInterception(actor, effDamageData, {
    damageType, weaponName, unsoakable, preRedirectNotes
  });
  if (sfRes.blockedResult) return sfRes.blockedResult;
  const effDamageForCalc = sfRes.effDamageForCalc;

  // ── Чистый расчёт поглощения (стр. 42, 240: Силовой щит катится ПОСЛЕ Поглощения) ──
  const chains = await interceptChaosShield(actor, effDamageForCalc);
  const wych = damageData.arenaHit && arenaAttacker(damageData.arenaHit);
  const boost = wych && pendingArena(wych, damageData, actor);
  if (chains) {
    if (boost) await settleArena(wych, damageData, actor, boost, true);
    return chains;
  }
  // Владелец атакующего выбрал один кубик. Проверяем щит по возможному урону,
  // но не меняем Раны, штрафы и экстремальный урон до разрешения защиты.
  const estimateBase = boost ? { ...effDamageForCalc, rawDamage: effDamageForCalc.rawDamage + boost.spent,
    extreme: effDamageForCalc.extreme || boost.extreme } : effDamageForCalc;
  let estimate = estimateBase;
  // Гаусс (X) + Экстремальный урон при полном поглощении: 1d5+X E урона вместо 1 (Liber Aeternum).
  if ((Number(estimate.gaussRating) || 0) > 0 && estimate.extreme && estimate.gaussExtremeRoll === undefined) {
    let gRoll;
    if (typeof globalThis.Roll === "function") {
      const r = await new Roll("1d5").evaluate();
      gRoll = r.total;
    } else {
      gRoll = Math.floor(Math.random() * 5) + 1;
    }
    estimate = { ...estimate, gaussExtremeRoll: gRoll };
  }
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
        shieldOverloadBonus: Math.max(0, Number(damageData.shieldOverloadBonus) || 0),
        armorKey,
        rearAttack: isRearAttack
      })
    : null;
  const paid = boost && await settleArena(wych, damageData, actor, boost, !!shieldResult?.blocked);
  if (shieldResult?.blocked) {
    try { globalThis.Hooks?.callAll?.("warhammer-dbc.combatVfx", { kind: "shield", actorId: actor.id, actorUuid: actor.uuid || "", shieldKind: shieldResult.nature === "warp" ? "warp" : "deflector", blocked: true }); } catch { /* ignore */ }
    return { netDamage: 0, blocked: true };
  }
  if (boost && !paid) calc = calculateDamageAbsorption(actor, effDamageForCalc, calcOpts);
  if (paid) {
    if (paid.extreme && calc.extreme) extremeLevel = (await new Roll("1d5").evaluate()).total + paid.extraExtreme;
    calc.armorNotes.unshift(arenaNote(paid));
  }
  if (calc.kataphronSink) {
    effectiveHitLocation = "Торс";
    damageType = "energy";
    unsoakable = true;
    extremeLevel = 0;
    damageData = { ...damageData, hitLocation: effectiveHitLocation, damageType, unsoakable, extreme: false };
  }
  if (preRedirectNotes.length) calc.armorNotes.unshift(...preRedirectNotes);
  const {
    sub, phys, rawDamage, tb, armorAP, effArmorAP, effectivePenetration, totalAbsorption,
    armorNotes, extreme: calcExtreme
  } = calc;
  let netDamage = calc.netDamage;

  // Аблативная модификация брони/щита (+5 AP, −1 за каждое попадание по прикрытой зоне; приоритет щиту).
  const priorCoating = await degradeAblativeArmorMod(actor, {
    armorKey,
    rawDamage,
    ignoreArmor: Boolean(damageData.ignoreArmor),
    ignoreHandShield: Boolean(damageData.ignoreHandShield),
    warpSoak,
    unsoakable,
    isJointPre,
    isEyePre,
    armorNotes
  });

  // Латы Ржавчины (Нургл): попадание рукопашного оружия — разрушение 1–75 как Power Field или Corrosive (3) по атакующему.
  if (absorption.chaosRust && damageData.isMelee && rawDamage > 0) {
    armorNotes.push("Латы Ржавчины (Нургл): проверка разрушения рукопашного оружия атакующего (1–75 как Power Field); если уцелело — атакующий получает Corrosive (3) (Уклонение как от Blast (1))");
  }

  if (baneRating > 0 && netDamage > 0) {
    armorNotes.push(`Погибель (${baneRating}): тест T−${baneRating * 10} или Провалы непоглощаемого C-урона`);
  }

  // Разъедающее / Corrosive (X): снижает AP брони на зоне попадания; избыток поверх AP 0 → непоглощаемый C-урон.
  const corrosiveRating = Math.max(0, Number(damageData.corrosiveRating) || 0);
  const corrosiveFormula = String(damageData.corrosiveFormula || "").trim();
  if (!unsoakable && rawDamage > 0 && (corrosiveRating > 0 || corrosiveFormula)) {
    const corRes = await applyCorrosiveArmorDegradation(actor, {
      hitLocation: effectiveHitLocation,
      armorKey,
      corrosiveRating,
      corrosiveFormula,
      ignoreArmor: Boolean(damageData.ignoreArmor),
      unsoakable
    });
    if (corRes?.applied) {
      if (corRes.note) armorNotes.push(corRes.note);
      if (corRes.excessDamage > 0) {
        netDamage += corRes.excessDamage;
      }
    }
  }

  // Приём «Оглушить» (стр. 38): непоглощённый урон игнорируется → Оглушение на 1 Ход за каждый нечётный урон.
  if (damageData.stunOnly && netDamage > 0) {
    const stunR = Math.ceil(netDamage / 2);
    const curS = Number(system.conditions?.stunnedRounds) || 0;
    const saved = await actor.update({ "system.conditions.stunned": true, "system.conditions.stunnedRounds": Math.max(curS, stunR) });
    if (saved === null || (!saved && actor._source)) return { netDamage: 0, cancelled: true };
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

  // Мутационный аблативный запас (напр. Дар Нургла «Абсурдно Толстый»: 10 аблат. Ран) тратится раньше настоящих Ран.
  let mutationAblativeAbsorbed = 0;
  const mutAbl = system.mutationAblative;
  if (netDamage > 0 && !unsoakable && mutAbl && mutAbl.cur > 0) {
    const mutUsed = Math.min(mutAbl.cur, netDamage);
    mutationAblativeAbsorbed = mutUsed;
    netDamage -= mutUsed;
    const nextMutUsed = mutAbl.used + mutUsed;
    actorUpdate["flags.warhammer-dbc.mutationAblativeUsed"] = nextMutUsed;
    const mutLine = `Мутационный аблатив: <b>${mutAbl.cur}</b> → <b>${mutAbl.cur - mutUsed}/${mutAbl.max}</b>`;
    ablativeLine = ablativeLine ? `${ablativeLine}<br>${mutLine}` : mutLine;
  }

  // Временные аблативные пулы и единый атомарный Undo-снимок (через зарегистрированный consumer).
  // Вызываем consumer также если броневая/мутационная аблативная защита поглотила весь удар, чтобы Undo-снимок восстановил её.
  let tempAblativeAbsorbed = 0;
  let ablUndoSnapshotId = null;
  if ((netDamage > 0 || armorAblativeSnapshot.length > 0 || mutationAblativeAbsorbed > 0 || priorCoating) && typeof _ablativeConsumer === "function") {
    const consumerDamageData = (armorAblativeSnapshot.length || mutationAblativeAbsorbed > 0)
      ? { ...damageData, ...(armorAblativeSnapshot.length ? { armorAblativeSnapshot } : {}), ...(mutationAblativeAbsorbed > 0 ? { mutationAblativeAbsorbed } : {}) }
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
  const w3t = resolveWave3TalentDerived(actor);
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
  if (w3t.eyeOfTheGods && netDamage > 0 && !unsoakable) {
    const curRound = Number(globalThis.game?.combat?.round ?? 0);
    const prevRec = (typeof actor.getFlag === "function"
      ? actor.getFlag("warhammer-dbc", "eyeOfTheGodsRound")
      : actor.flags?.["warhammer-dbc"]?.eyeOfTheGodsRound) || {};
    const lostSoFar = Number(prevRec.round) === curRound ? Math.max(0, Number(prevRec.lost) || 0) : 0;
    const room = Math.max(0, 10 - lostSoFar);
    if (netDamage > room) {
      armorNotes.push(`Взор Богов: потеря Ран в Раунд ограничена 10 (${lostSoFar} уже потеряно; удар ${netDamage} → ${room})`);
      netDamage = room;
    }
    actorUpdate["flags.warhammer-dbc.eyeOfTheGodsRound"] = { round: curRound, lost: lostSoFar + netDamage };
  }

  // Активные Чудеса Веры на цели: «Дух Мученика» (порог Ран 0 без критов, кроме Tainted) и «Милость Императора» (1-раз. спасение от смерт. удара).
  const _faithMiracleEffects = [...(actor.effects || [])].filter(ef =>
    ef && !ef.disabled && (ef.getFlag?.("warhammer-dbc", "faithMiracle") || ef.flags?.["warhammer-dbc"]?.faithMiracle)
  );
  const _readFm = (ef) => ef.getFlag?.("warhammer-dbc", "faithMiracle") ?? ef.flags?.["warhammer-dbc"]?.faithMiracle;
  const martyrEffect = _faithMiracleEffects.find(ef => _readFm(ef)?.spiritOfMartyr);
  const graceEffect = _faithMiracleEffects.find(ef => {
    const fm = _readFm(ef);
    return fm?.graceFatalSave && !fm?.graceFatalSaveUsed;
  });

  // Итоговый непоглощённый урон (после effCritBonus и True Grit, включая снятое с аблативных слоёв).
  const pierced = netDamage + armorAblativeAbsorbed + mutationAblativeAbsorbed + tempAblativeAbsorbed;
  if (pierced > 0) {
    actorUpdate["flags.warhammer-dbc.tookUnsoakedCombatDamage"] = true;
    const cripplingRating = Math.max(0, Number(damageData.cripplingRating) || 0);
    if (cripplingRating > 0) {
      const cripRes = await applyCripplingStatus(actor, {
        cripplingRating,
        netDamage: pierced,
        damageType,
        hitLocation: effectiveHitLocation
      });
      if (cripRes?.note) armorNotes.push(cripRes.note);
    }
    if (Boolean(damageData.piercing) || Number(damageData.piercingRating) > 0) {
      const prcRes = await applyPiercingStatus(actor, {
        hitLocation: effectiveHitLocation,
        armorKey,
        netDamage: pierced,
        weaponName
      });
      if (prcRes?.note) armorNotes.push(prcRes.note);
    }
  }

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
    } else if (martyrEffect && !damageData.tainted) {
      newWounds   = 0;
      newCritical = currentCritical;
      gotCritical = false;
      critEffect  = null;
      armorNotes.push("Дух Мученика: Раны не опускаются ниже 0 и критические эффекты не накладываются (обходит только Tainted)");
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

    // Антиреген Живого Металла (Liber Aeternum): Melta / Corrosive / Distortion / Крит 5+ блокируют Живой Металл на следующий ход.
    if (actor.system?.race === "necron" && netDamage > 0) {
      const wpList = String(damageData.weaponProps || "").toLowerCase();
      const blocksLivingMetal = Boolean(
        damageData.melta || damageData.corrosive || hasDistortion
        || /\b(melta|corrosive|entropic|distortion)\b/.test(wpList)
        || (gotCritical && newCritical >= 5)
      );
      if (blocksLivingMetal) {
        actorUpdate["flags.warhammer-dbc.necron.antiRegenLocked"] = true;
        armorNotes.push("Живой Металл заблокирован на следующий ход (Melta/Corrosive/Distortion/Крит 5+)");
      }
    }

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
    if (calc.swarmImmuneCrit && (gotCritical || extremeCritLevel > 0) && critEffect) {
      critEffect = null;
      armorNotes.push("Рой (Swarm): иммунитет к обычным критическим эффектам");
    }
    if ((gotCritical || extremeCritLevel > 0) && critEffect && defTalentIn.painIsAnIllusion) {
      armorNotes.push("Боль — Лишь Иллюзия: тест W+0 уменьшает уровень Критического Эффекта на Успехи (мин. 1)");
    }
    if ((gotCritical || extremeCritLevel > 0) && critEffect && w3t.neverDie) {
      armorNotes.push("Не Умирать: можно потратить 1 ОБ, чтобы полностью проигнорировать Критический Эффект");
    }
    if ((gotCritical || extremeCritLevel > 0) && critEffect && w3t.finalPush) {
      armorNotes.push("Последний Рывок: тест T+0 откладывает применение Критического Эффекта до конца своего Хода");
    }
  }
  if (w3t.hellishResilience && pierced > 0 && !unsoakable) {
    armorNotes.push(`Адская Живучесть: можно потратить 1 ОБ → +${w3t.hellishResilienceSoak} (Cor.b) к поглощению от этого удара и до конца след. Хода`);
  }

  await applyDrukhariPainOnHit(actor, attackerActor, { pierced, damageData, armorNotes });

  // Каскад яда осколочного оружия Друкхари (drukhari-splinter.mjs): повторное попадание по отравленной цели.
  let splinterCascadeInfo = null;
  const isSplinterHit = Boolean(
    damageData.isSplinter
    || String(damageData.weaponType || "").toLowerCase() === "splinter"
    || /осколочн|splinter/i.test(String(weaponName || ""))
  );
  if (isSplinterHit && (netDamage > 0 || mutationAblativeAbsorbed > 0)) {
    const prevSplinterToxic = Number(
      typeof actor.getFlag === "function"
        ? actor.getFlag("warhammer-dbc", "splinterToxicRating")
        : actor.flags?.["warhammer-dbc"]?.splinterToxicRating
    ) || 0;
    const curToxic = Math.max(1, Number(damageData.toxicRating) || 2);
    if (prevSplinterToxic > 0 || actor.system?.conditions?.poisoned) {
      const cas = splinterCascadeTest(prevSplinterToxic || curToxic);
      splinterCascadeInfo = cas;
      armorNotes.push(`Каскад яда (осколочное): цель уже отравлена — тест T${cas.rating > 0 ? `−${cas.rating * 10}` : "+0"} (Toxic ${cas.rating}), провал → ${cas.damage} C-урона`);
    }
    actorUpdate["flags.warhammer-dbc.splinterToxicRating"] = Math.max(prevSplinterToxic, curToxic);
  }

  // Милость Императора (III Круг): проверяем ДО записи ран, Горнила Велизария и applyCriticalEffects,
  // чтобы смертельный удар, обращённый в промах, не тратил Горнило и не накладывал крит-травмы.
  const preTextLethal = Boolean(critEffect && isLethalCritEffect(critEffect));
  const preMinorLethal = Boolean(netDamage > 0 && newWounds <= 0 && actor.system?.minorNpc);
  let graceSavedFatal = false;
  if (graceEffect && (preTextLethal || preMinorLethal)) {
    graceSavedFatal = true;
    newWounds = currentWounds;
    newCritical = currentCritical;
    gotCritical = false;
    extremeCritLevel = 0;
    critEffect = null;
    netDamage = 0;
    const prevFm = _readFm(graceEffect) || {};
    const nextFm = { ...prevFm, graceFatalSaveUsed: true };
    if (typeof graceEffect.setFlag === "function") await graceEffect.setFlag("warhammer-dbc", "faithMiracle", nextFm);
    else if (typeof graceEffect.update === "function") await graceEffect.update({ "flags.warhammer-dbc.faithMiracle": nextFm });
    else { graceEffect.flags ??= {}; graceEffect.flags["warhammer-dbc"] ??= {}; graceEffect.flags["warhammer-dbc"].faithMiracle = nextFm; }
  }

  const mockery = Boolean(!graceSavedFatal && gotCritical && !sanctified && (
    ((actor.type === "daemon" || actor.type === "demonPrince") && actor.system.allegiance === "nurgle")
    || actor.items?.some(i => i.type === "trait" && /Mockery of Life|Насмешка Над Жизнью/i.test(i.name))
  ));
  const mockeryId = mockery ? foundry.utils.randomID() : "";
  if (!graceSavedFatal && (mockeryId || (gotCritical && actor.getFlag?.("warhammer-dbc", "mockeryId")))) {
    actorUpdate["flags.warhammer-dbc.mockeryId"] = mockeryId;
  }
  // Предпросмотр, поглощённое попадание и отменённая запись не тратят защиту.
  if (calc.kataphronSink && calc.heatCombat && netDamage > 0) {
    actorUpdate["flags.warhammer-dbc.kataphronHeatCombat"] = calc.heatCombat;
  }
  if (!graceSavedFatal && Object.keys(actorUpdate).length > 0) {
    const updateOpts = { whAblativeHandled: true };
    if (ablUndoSnapshotId) updateOpts.whUndoSnapshotId = ablUndoSnapshotId;
    const saved = await actor.update(actorUpdate, updateOpts);
    if (saved === null || (!saved && actor._source)) {
      return { netDamage: 0, cancelled: true, woundsAfter: currentWounds, criticalAfter: currentCritical };
    }
  }
  if (!graceSavedFatal && netDamage > 0) {
    const belOpts = {
      woundsAfter: newWounds,
      woundsMax: Number(system.wounds?.max) || 0,
      critical: newCritical
    };
    const belChk = belisarianFurnaceCheck(actor, belOpts);
    if (belChk?.triggered) {
      const belRes = await activateBelisarianFurnace(actor, belOpts);
      if (belRes?.note) armorNotes.push(belRes.note);
    }
  }

  return postCharacterDamageCardAndFinalize({
    actor, system, damageData, attackerActor, attackerName, weaponName,
    damageType, hitLocation, effectiveHitLocation, penetration, primitive,
    felling, ignoreShield, warpSoak, melta, hasDistortion, sub, phys,
    rawDamage, tb, armorAP, effArmorAP, effectivePenetration, totalAbsorption,
    armorNotes, ablativeLine, currentWounds, newWounds, currentCritical, newCritical,
    netDamage, pierced, gotCritical, extremeCritLevel, critEffect, graceSavedFatal,
    mockery, mockeryId, shieldResult, ablUndoSnapshotId, splinterCascadeInfo, w3t
  });
}
