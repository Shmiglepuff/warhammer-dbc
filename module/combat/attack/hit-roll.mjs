import { modifier as fieldMod } from "../../constants/necrons/runtime.mjs";
import { nextModifier } from "../../necrons/reactions.mjs";
import { remove as clearTimed } from "../../necrons/effects.mjs";
import { effectsOf } from "../../constants/necrons/runtime.mjs";
import { activeWychTalent, superagilityHits } from "../../elite/wych.mjs";
import { xenosMinHits, mantleActive, xenosTarget, xenosAfterAttack } from "../../elite/xenos-passives.mjs";
// module/combat/attack/hit-roll.mjs
// Этап 2 конвейера атаки: бросок d100 (вкл. Спаренное/Судьба), заклинивание, место попадания, число попаданий и расход патронов.

import { HIT_LOCATIONS }                          from "../../constants/combat.mjs";
import { vehicleHitLocation }                     from "../../constants/vehicle.mjs";
import { _getAmmoSpent, chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { evalTest, testOpts, rollTest }                     from "../../helpers/test.mjs";
import { esc }                                    from "../../helpers/html.mjs";
import { jamThreshold, buildPropertyChatBlock }   from "../weapon-properties.mjs";
import { isSplinter }                             from "../../constants/drukhari-splinter.mjs";

/**
 * Множитель свойства Storm (X) для числа попаданий и расхода боеприпасов:
 *  • обычное оружие: только на очередях (semi/full/wideSemi/wideFull);
 *  • осколочное оружие Друкхари (Ответвления #1265): также на одиночном выстреле (single).
 */
export function calcStormMultiplier(wp, sys, rofMode) {
  if (!wp?.storm) return 1;
  const isBurst = rofMode === "semi" || rofMode === "full" || rofMode === "wideSemi" || rofMode === "wideFull";
  const splinterSingle = rofMode === "single" && isSplinter(sys);
  return (isBurst || splinterSingle) ? (wp.stormRating || 2) : 1;
}

/**
 * Выполняет бросок попадания, обрабатывает клин/перегрев, вычисляет локацию,
 * число попаданий и списывает боеприпасы из магазина.
 */
export async function resolveAttackHit(actor, item, profile, { charKey, threshold, rofMode, aimTarget, opts = {}, attackTargets = null }) {
  const {
    sys, chars, isThrown, isMelee, tfx, wProps, wp,
    effMagMax, effRofSemi, effRofFull, hasMag, pointBlank, maximalOn, ammoSys, loadedAmmo
  } = profile;
  const isInfiniteClip = Boolean(ammoSys?.clipInfinite ?? loadedAmmo?.system?.clipInfinite)||!!(fieldMod(actor,"infiniteEnergy")&&sys.damageType==="energy");

  // Тест по правилам стр. 25: 1–5 / 96+ — крит, Предел ≤0 — авто-провал,
  // Unnatural WS/BS — +½X Успеха к успешной атаке.
  // critFailMod (Открытый Механизм −5, Дополнительная Голова −2 и др.) сдвигает порог крит. провала.
  const echo=opts.forcedRoll==null && actor?.flags?.["warhammer-dbc"]?.aeternumEffects?.some(e=>e.key==="echo") &&
    await (await import("../../necrons/passives.mjs")).consumeEcho(actor,attackTargets??[...(game.user?.targets||[])]);
  if(echo)threshold+=15;
  if(opts.forcedRoll==null){
    threshold+=await nextModifier(actor);
    if(actor?.flags?.["warhammer-dbc"]?.aeternumEffects?.some(e=>e.breakAttack&&!e.mods?.blindSpot))await clearTimed(actor,e=>e.breakAttack&&!e.mods?.blindSpot);
    for(const t of attackTargets||globalThis.game?.user?.targets||[]) {
      const victim=t.actor||t.document?.actor;
      if(victim?.isOwner && victim.flags?.["warhammer-dbc"]?.aeternumEffects?.some(e=>e.mods?.blindSpot&&e.origin===actor.uuid))await clearTimed(victim,e=>e.mods?.blindSpot&&e.origin===actor.uuid);
    }
  }
  const tOpts = testOpts(actor, charKey);
  if(item?.flags?.["warhammer-dbc"]?.unstable)tOpts.critFailAt=Math.min(tOpts.critFailAt||96,91);
  if (Number(profile?.critFailMod)) {
    const baseCf = Number(tOpts.critFailAt) || 96;
    tOpts.critFailAt = Math.max(50, Math.min(100, baseCf + Number(profile.critFailMod)));
  }
  const advantage = opts.forcedRoll == null && isMelee && (opts.isSwift || opts.isLightning)
    && activeWychTalent(actor, "Performance of Blades")
    ? await rollTest(threshold, { ...tOpts, mode: "adv" }) : null;
  const advantageRoll = advantage?.rolls.find(r => r !== advantage.roll);

  // forcedRoll задаётся при перебросе/+10 за Очко Судьбы — повторяем ту же
  // атаку с заданным значением d100 (а не бросаем заново).
  let roll = (opts.forcedRoll != null)
    ? await new Roll(String(Math.max(1, Math.min(100, opts.forcedRoll)))).evaluate()
    : advantage?.roll ?? await new Roll("1d100").evaluate();

  // Спаренное/Квад (стр. 170): два броска атаки, стрелок выбирает лучший;
  // если оба успешны — выбранный наносит +1 попадание.
  let twinRoll = null;
  if (!isMelee && wp.twinLinked && opts.forcedRoll == null && rofMode !== "suppression") {
    twinRoll = await new Roll("1d100").evaluate();
    if (twinRoll.total < roll.total) [roll, twinRoll] = [twinRoll, roll];
  }

  const rv       = roll.total;
  const rollMode = chatMode();

  const test  = evalTest(rv, threshold, tOpts);

  // Беспомощная цель (стр. 43): рукопашные атаки и выстрелы в упор/в рукопашной
  // успешны автоматически и наносят удвоенный урон (×2 — при применении урона).
  const helplessAuto = !!opts.helpless && (isMelee || pointBlank);
  if (helplessAuto && !test.success) {
    test.success = true;
    test.deg = 1;
    test.critFail = false;
    test.autoFail = false;
  }
  if(test.success&&echo)test.deg++;
  if (test.success && tfx.deg) test.deg += tfx.deg;   // Bolter Drill, Savage …

  const hit      = test.success;
  const twinBoth = !!twinRoll && hit && evalTest(twinRoll.total, threshold, tOpts).success;

  const effBaseAmmo = (() => {
    switch (rofMode) {
      case "single":      return 1;
      case "semi":
      case "wideSemi":    return effRofSemi || 1;
      case "full":
      case "wideFull":    return effRofFull || 1;
      case "suppression": return Math.max(effRofSemi || 0, effRofFull || 0) || 1;
      default:            return _getAmmoSpent(item, rofMode);
    }
  })();

  // ── Заклинивание (стр. 35): Критический Провал стрелкового оружия ──────────
  // Надёжность 0 → 96+, Ненадёжное 91+, Очень ненадёжное 81+, Надёжное — 100,
  // Очень надёжное — никогда. Спрей клинит по кубу урона, а не по d100.
  // Перегрев: вместо Клина бьёт по стрелку (патроны клином не портятся).
  const jamAt  = wp.spray ? null : jamThreshold(wp);
  if (item && ((!isMelee && item.flags?.["warhammer-dbc"]?.seized) || effectsOf(actor).some(e=>e.seized===item.id))) {
    ui.notifications.warn("Контур заблокирован. Расклиньте оружие в Кодексе Некронов.");
    return {jammed:true};
  }
  const jammed = !isMelee && !isThrown && jamAt !== null && rv >= jamAt;
  if (jammed) {
    const overheat = wProps.some(p => p.key === "overheats");
    // Клин портит 2×RoF боеприпасов в магазине (стр. 35); при Перегреве клина нет.
    const rofN    = rofMode === "single" ? 1 : (effBaseAmmo || 1);
    const spoiled = (overheat || isInfiniteClip) ? 0 : Math.min(sys.magazineCur || 0, 2 * rofN);
    if (spoiled > 0 && !opts.skipAmmo) {
      await item.update({ "system.magazineCur": (sys.magazineCur || 0) - spoiled });
    }
    const jamText = overheat
      ? `Перегрев! Вместо Клина оружие бьёт по стрелку — попадание собственным профилем в руку, что его держит (случайную, если держал двумя).`
      : `Оружие заклинило! Нужен Расклин (полное действие, Tech-Use+0 или Trade(Weaponsmith)+0).`;
    const targetDocs = (attackTargets ?? [...(game.user?.targets ?? [])]).map(t => t.document).filter(Boolean);
    const attackerTokenUuid = (actor.token ?? actor.getActiveTokens?.()[0]?.document)?.uuid || "";
    const { forcedRoll, ...storedOpts } = opts;
    const jamData = applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `
        <div class="wh-roll-result">
          ${buildPropertyChatBlock(wProps)}
          <div class="roll-header">${esc(item.name)}</div>
          <div class="roll-statline">
            <span class="roll-stat"><label>Порог</label><b>${threshold}</b></span>
            <span class="roll-stat"><label>${overheat ? "Перегрев" : "Клин"}</label><b>${jamAt}+</b></span>
            <span class="roll-stat"><label>Бросок</label><b>${rv}</b></span>
          </div>
          <div class="roll-outcome">
            <span class="roll-failure">${jamText}</span>
          </div>
          ${spoiled > 0 ? `<div class="roll-ammo-low">Клин испортил ${spoiled} боеприпасов (2×RoF); их можно восстановить тестом Trade(Weaponsmith)+10.</div>` : ""}
        </div>`,
      rolls: twinRoll ? [roll, twinRoll] : [roll],
      sound: CONFIG.sounds.dice
    }, rollMode);
    jamData.flags = foundry.utils.mergeObject(jamData.flags || {}, {
      "warhammer-dbc": {
        attack: {
          actorId: actor.id, actorUuid: actor.uuid || "", tokenUuid: attackerTokenUuid,
          itemId: item.id, charKey, threshold, rofMode, aimTarget: aimTarget ?? null, opts: storedOpts
        },
        targets: targetDocs.map(t => t.uuid)
      }
    });
    await ChatMessage.create(jamData);
    if (!opts.forcedRoll && !opts.skipAP) {
      try {
        const { spendAP, actionCostForRof } = await import("../auto-combat.mjs");
        const cost = actionCostForRof(rofMode, { isSwift: !!opts.isSwift, isLightning: !!opts.isLightning });
        if (cost > 0) await spendAP(actor, cost);
      } catch (e) {
        console.warn("warhammer-dbc | jam spendAP:", e);
      }
    }
    return { jammed: true };
  }

  // Место попадания (стр. 34: 100 остаётся 100 — Левая Нога, а не 001 Голова)
  const rvStr    = String(rv).padStart(2, "0");
  const reversed = rv === 100 ? 100 : parseInt(rvStr.split("").reverse().join(""), 10);
  const locRoll  = Math.min(Math.max(reversed, 1), 100);
  let hitLocLabel = "Торс";
  if (aimTarget?.value) {
    const aimMap = {
      torso: "Торс", leg: "Нога", arm: "Рука",
      head: "Голова", joint: "Сочленение / Шея", eye: "Глаз (Голова)"
    };
    hitLocLabel = aimMap[aimTarget.value] ?? "Торс";
  } else if (hit && (rofMode === "suppression" || wProps.some(p => p.key === "blast" || p.key === "spray"))) {
    // Атаки по площади и Подавление всегда попадают в торс (стр. 34-35).
    hitLocLabel = "Торс";
  } else if (hit) {
    const loc = HIT_LOCATIONS.find(l => locRoll >= l.min && locRoll <= l.max);
    hitLocLabel = loc?.label ?? "Торс";
  }

  // Цель — техника: место попадания по таблице машины (реверс броска),
  // либо по указанной части при Избирательной атаке (aimTarget.vehiclePart).
  const targetIsVehicle = (attackTargets ?? [...(game.user?.targets ?? [])])
    .some(t => (t.actor ?? t.document?.actor)?.type === "vehicle");
  let vehPart = null;
  if (targetIsVehicle) {
    vehPart = aimTarget?.vehiclePart || vehicleHitLocation(locRoll).label;
    hitLocLabel = vehPart;
  }

  const deg = test.deg;

  // Попадания и режим стрельбы
  let hitsCount = 0;
  let rofLabel  = "Рукопашная";
  let ammoSpent = 0;

  if (hit) {
    if (isMelee) {
      hitsCount = 1;
      const wsB = Math.max(1, chars.ws?.bonus ?? 1);
      const maskExtraHit = Number(actor.system?.harlequinMaskPassive?.swiftLightningExtraHit) || 0;
      const modSwiftHit  = Number(profile?.extraSwiftHit) || 0;
      // Быстрая Атака (стр. 72): попадание за каждый нечётный Успех, макс. WS.b (+1 Маска Света / Открытый Механизм / Двухниточная).
      if (opts.isSwift)     hitsCount = Math.min(Math.ceil(deg / 2), wsB) + maskExtraHit + modSwiftHit;
      // Молниеносная Атака (стр. 73): попадание за каждый Успех, макс. WS.b (+1 Маска Света / Открытый Механизм / Двухниточная).
      if (opts.isLightning) hitsCount = Math.min(deg, wsB) + maskExtraHit + modSwiftHit;
      hitsCount = Math.max(hitsCount, xenosMinHits(actor, opts));
      // Мульти-удар (X) (стр. 169): доп. попадание за каждый нечётный Успех
      // после первого (3, 5, 7…), всего не более X попаданий.
      if (wp.multiStrikeRating > 0 && !opts.isSwift && !opts.isLightning) {
        hitsCount = Math.max(1, Math.min(wp.multiStrikeRating, Math.ceil(deg / 2)));
      }
    } else {
      switch (rofMode) {
        case "throw":
          rofLabel = "Бросок"; hitsCount = 1; break;
        case "horde":
          rofLabel = "Орда"; hitsCount = 1; break;
        case "single":
          rofLabel = "Одиночный"; hitsCount = 1; break;
        case "semi":
          // Короткая Очередь (стр. 35): одно попадание за каждый НЕЧЁТНЫЙ Успех
          // (1, 3, 5…) до максимума во ВТОРУЮ позицию RoF.
          rofLabel = "Полуавтомат";
          hitsCount = Math.min(Math.ceil(deg / 2), effRofSemi); break;
        case "wideSemi":
          rofLabel = "Широкая короткая";
          hitsCount = Math.min(Math.ceil(deg / 2), Math.max(0, effRofSemi - 2)); break;
        case "wideFull": {
          rofLabel = "Широкая длинная";
          const cageDrop = tfx?.cageFiring ? 3 : 0;
          hitsCount = Math.min(deg, Math.max(0, effRofFull - 2 - cageDrop));
          break;
        }
        case "full":
          // Длинная Очередь (стр. 35): одно попадание за КАЖДЫЙ Успех
          // до максимума в третью позицию RoF.
          rofLabel = "Автоматический";
          hitsCount = Math.min(deg, effRofFull); break;
        case "suppression": {
          // Стр. 35: при Успехе — 1 попадание в торс за нечётный Успех до выбранного RoF (ГМ распределяет случайно).
          rofLabel = "Подавление";
          const supCap = effRofFull || effRofSemi || 1;
          hitsCount = Math.min(Math.ceil(deg / 2), supCap);
          break;
        }
      }
      // Wave 3 extraHits (напр. Lasgun Volley: +1 попадание очередью в пределах макс. RoF).
      const extraHits = Math.max(0, Number(tfx?.extraHits) || 0);
      if (extraHits > 0 && hitsCount > 0) {
        if (rofMode === "semi") hitsCount = Math.min(effRofSemi || (hitsCount + extraHits), hitsCount + extraHits);
        else if (rofMode === "full") hitsCount = Math.min(effRofFull || (hitsCount + extraHits), hitsCount + extraHits);
        else if (rofMode === "wideSemi") hitsCount = Math.min(Math.max(1, (effRofSemi || 0) - 2), hitsCount + extraHits);
        else if (rofMode === "wideFull") hitsCount = Math.min(Math.max(1, (effRofFull || 0) - 2 - (tfx?.cageFiring ? 3 : 0)), hitsCount + extraHits);
        else hitsCount += extraHits;
      }
      // Шторм (X) и Спаренное/Квад работают независимо (стр. 170; осколочное Друкхари — также на одиночном, Ответвления #1265).
      const stormMult = calcStormMultiplier(wp, sys, rofMode);
      if (stormMult > 1 && rofMode !== "suppression") hitsCount *= stormMult;
      if (wp.twinLinked && hitsCount > 0 && twinBoth) {
        const vehTwinExtra = actor?.type === "vehicle" ? Math.max(0, Number(actor.system?.derived?.crewTalents?.twinLinkedBonus) || 0) : 0;
        hitsCount += 1 + vehTwinExtra;
      }
    }
    if (isMelee && hitsCount > 0 && (Number(tfx?.extraHits) || 0) > 0) {
      hitsCount += Math.max(0, Number(tfx.extraHits) || 0);
    }
  } else if (!isMelee) {
    switch (rofMode) {
      case "horde":       rofLabel = "Орда";             break;
      case "single":      rofLabel = "Одиночный";        break;
      case "semi":        rofLabel = "Полуавтомат";      break;
      case "full":        rofLabel = "Автоматический";   break;
      case "wideSemi":    rofLabel = "Широкая короткая"; break;
      case "wideFull":    rofLabel = "Широкая длинная";  break;
      case "suppression": rofLabel = "Подавление";       break;
    }
  }

  const target = attackTargets == null ? xenosTarget(opts) : attackTargets.length === 1
    ? (attackTargets[0].actor || attackTargets[0].document?.actor) : null;
  if (hitsCount > 1 && mantleActive(target)) hitsCount--;
  const initialHits = hitsCount;
  hitsCount = superagilityHits(target, hitsCount, rofMode, opts);
  if (tfx.xenosKnight && hit) profile.xenosDodgeMod = -Math.min(40, deg * 5);
  if (opts.forcedRoll == null && !opts.skipAmmo) await xenosAfterAttack(actor, target, hitsCount, rofMode);

  // Место конкретного попадания: у техники 1-е и 2-е — в часть, остальные в Корпус;
  // у существ — множественные (3+) идут в Торс.
  // Double Tap (не-Избирательная очередь): 1-е попадание → Торс, 2-е → Голова, остальные промах.
  // Импульсное (Impulse, Эльдар): каждый 4-й выстрел в очереди попадает в Сочленение.
  const isBurstRof = rofMode === "semi" || rofMode === "full" || rofMode === "wideSemi" || rofMode === "wideFull";
  const doubleTapActive = Boolean(!isMelee && isBurstRof && !aimTarget?.value && !targetIsVehicle && tfx?.doubleTap && hit && hitsCount > 0);
  if (doubleTapActive && hitsCount > 2) hitsCount = 2;
  const locForHit = (i) => {
    if (doubleTapActive) return i === 0 ? "Торс" : "Голова";
    if (!targetIsVehicle && wp.impulse && isBurstRof && ((i + 1) % 4 === 0)) return "Сочленение / Шея";
    return targetIsVehicle
      ? (i < 2 ? vehPart : "Корпус")
      : ((hitsCount > 1 && i >= 2) ? "Торс" : hitLocLabel);
  };

  // Тратим патроны (оружие без магазина 0/0 и боеприпасы с clipInfinite патроны не тратят).
  // Шторм (X) умножает расход на очередях, а для осколочного оружия Друкхари — и на одиночных выстрелах.
  let ammoWarning = "";
  if (!isMelee && !isThrown && rofMode !== "melee" && hasMag && !isInfiniteClip) {
    const stormAmmoMult = calcStormMultiplier(wp, sys, rofMode);
    ammoSpent = effBaseAmmo * (wp.ammoMult || 1) * stormAmmoMult * (maximalOn ? 2 : 1);
    // При перебросе/+10 за Очко Судьбы это тот же выстрел — патроны не тратятся повторно.
    if (ammoSpent > 0 && !opts.skipAmmo) {
      const curMag = sys.magazineCur || 0;
      const newMag = Math.max(0, curMag - ammoSpent);
      await item.update({ "system.magazineCur": newMag });
      if (newMag === 0) {
        ammoWarning = `<div class="roll-allout-note">Магазин пуст! Требуется перезарядка.</div>`;
      } else if (newMag <= Math.ceil((effMagMax || 1) * 0.25)) {
        ammoWarning = `<div class="roll-ammo-low">Патроны на исходе: ${newMag}/${effMagMax}</div>`;
      }
    }
  }

  return {
    jammed: false,
    roll, advantageRoll, deferSuperagility: !target, avoidedByAgility: initialHits - hitsCount,
    twinRoll,
    rv,
    rollMode,
    test,
    critFailModApplied: true,
    helplessAuto,
    hit,
    twinBoth,
    deg,
    locRoll,
    hitLocLabel,
    targetIsVehicle,
    vehPart,
    locForHit,
    hitsCount,
    rofLabel,
    ammoSpent,
    ammoWarning
  };
}
