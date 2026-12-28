// module/sheets/character/attack-execute.mjs
// Выполнение броска атаки из диалога, запуск атаки с приёмом и безоружная атака.

import { _executeAttackRoll } from "../../combat/attack.mjs";
import { wireSuppressiveChatActions } from "../../combat/tactical-geometry.mjs";
import { computeAimBonus, computeTargetAttackModifiers, lockPenalty } from "../../combat/target-modifiers.mjs";

wireSuppressiveChatActions();
import { MELEE_STANCES, MELEE_TECHNIQUES } from "../../constants/combat.mjs";
import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { esc } from "../../helpers/html.mjs";
import { evalTest, testNotes, testOpts } from "../../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { _resolveCharFormula } from "./shared.mjs";

const sgn = (n) => (n > 0 ? `+${n}` : `${n}`);

export async function executeAttackFromDialog(sheet, rootEl, m, state) {
  const { actor, item, sys, techniqueOpts, isThrown, isMelee, effMagMax, rofModes, aimTargets, condModList,
    stanceDef, tgtIsVehicle, tgtDeathWorld, wp, vehDef, extraAimMod, atkProfile,
    attackNote, gripKey, gripDef, cmdAtk } = m;

  const root = rootEl?.[0] ?? rootEl;
  const q = sel => root?.querySelector?.(sel) ?? null;
  const qAll = sel => root?.querySelectorAll?.(sel) ?? [];

  const rofCheckedPre = q("input[name='atk-rof']:checked");
  const rofModePre = rofCheckedPre?.value || rofModes[0]?.value;
  const thrownMeleePre = isThrown && (rofModePre === "melee" || rofModePre === "charge");
  if (!isMelee && !thrownMeleePre) {
    if (!isThrown && effMagMax > 0 && (Number(sys.magazineCur) || 0) <= 0) {
      ui.notifications?.warn(`${item.name}: магазин пуст — сначала перезарядите!`);
      return null;
    }
    if (sys.needsRecharge) {
      ui.notifications?.warn(`${item.name}: оружие на подзарядке в этот Ход.`);
      return null;
    }
  }

  if (state.autoFail) {
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("sword")}${esc(item.name)}</div>
        <div class="roll-outcome">
          <span class="roll-failure">Автоматический провал (Ослеплён)</span>
        </div></div>`
    }, chatMode()));
    return null;
  }

  const selectedChar = q("#atk-char")?.value;
  const threshold = parseInt(q("#atk-threshold")?.value, 10) || 0;
  const modifier = parseInt(q("#atk-modifier")?.value, 10) || 0;
  const rofChecked = q("input[name='atk-rof']:checked");
  const rofMode = rofChecked?.value || rofModes[0]?.value;
  const rofBonus = parseInt(rofChecked?.dataset.bonus, 10) || 0;
  const aimSel = q("#atk-aim");
  const aimVal = aimSel?.value;
  const aimPenalty = parseInt(aimSel?.options?.[aimSel.selectedIndex]?.dataset?.penalty, 10) || 0;
  const aimTarget = aimTargets.find(t => t.value === aimVal);
  const newAiming = q("input[name='atk-aiming']:checked")?.value || "none";
  const myrmidon = !!q("#atk-myrmidon")?.checked;
  const pointBlank = myrmidon || Boolean(q("#atk-pointblank")?.checked)
    || Boolean(q('.atk-mod-cb[data-label="Дистанция в упор"]')?.checked);

  let modSum = 0;
  const thrownMeleeNow = isThrown && (rofMode === "melee" || rofMode === "charge");
  qAll(".atk-mod-cb:not([data-autofail]):checked").forEach(cb => {
    modSum += lockPenalty(wp, vehDef.blockAim && !pointBlank ? "none" : newAiming, cb.dataset);
  });
  if (thrownMeleeNow) {
    qAll(".atk-mod-cb[data-autofail='true']:checked").forEach(() => { modSum -= 30; });
  }

  const ammoCondSel = [];
  qAll(".atk-ammo-cond:checked").forEach(cb => {
    modSum += parseInt(cb.dataset.atk, 10) || 0;
    const c = condModList[parseInt(cb.dataset.idx, 10)];
    if (c) ammoCondSel.push(c);
  });
  const totalPainCost = ammoCondSel.reduce((n, c) => n + Math.max(0, Number(c?.painCost) || 0), 0);
  const curPain = Math.max(0, Number(actor.system?.fate?.value) || 0);
  if (totalPainCost > 0) {
    if (curPain < totalPainCost) {
      ui.notifications?.warn(`${item.name}: недостаточно Очков Боли (нужно ${totalPainCost}, доступно ${curPain}).`);
      return null;
    }
  }
  qAll(".atk-tal-cb:checked:not(:disabled)").forEach(cb => { modSum += parseInt(cb.dataset.value, 10) || 0; });
  const talentToggles = [...qAll(".atk-tal-toggle:checked")].map(cb => cb.dataset.key);

  const techPreSwift = !!techniqueOpts.isSwift;
  const techPreLight = !!techniqueOpts.isLightning;
  const isSwift = techPreSwift || Boolean(q("#atk-swift")?.checked);
  const isLightning = techPreLight || Boolean(q("#atk-lightning")?.checked);
  const isAllOut = rofMode === "allout" || techniqueOpts.baseKey === "fullatk";
  const extraBonus = (!techPreSwift && !techPreLight)
    ? (isLightning ? -20 : (isSwift ? -10 : 0))
    : 0;
  const effectiveTechOpts = (!techniqueOpts.techniqueLabel && (isSwift || isLightning))
    ? (() => {
        const td = MELEE_TECHNIQUES[isLightning ? "lightning" : "swift"];
        return {
          ...techniqueOpts,
          techKey: isLightning ? "lightning" : "swift",
          techniqueLabel: td.label,
          techniqueNote: td.note,
          stanceLabel: stanceDef?.label,
          chatNote: td.chatNote,
          isSwift, isLightning,
          noCleaveWhirlwind: true
        };
      })()
    : techniqueOpts;

  const finalThreshold = threshold + modifier + modSum + rofBonus + aimPenalty + extraBonus;


  const shortRange = Boolean(q("#atk-shortrange")?.checked);
  const bandIdx = Number(q("#atk-band")?.value ?? -1);
  const weaponOff = Boolean(q("#atk-weaponoff")?.checked);
  const maximal = Boolean(q("#atk-maximal")?.checked);
  const vehicleSide = aimTarget?.forceRear ? "rear" : (tgtIsVehicle ? (q("#atk-veh-side")?.value || "") : "");
  const aimed = newAiming !== "none" && !(wp.noAim || (vehDef.blockAim && !pointBlank));

  const actualAimBon = aimed ? computeAimBonus(newAiming, wp, rofMode, { blocked: false, extraAimMod }) : 0;
  const isAccSingle = Boolean(wp.accurate && !wp.eldarAccurate && rofMode === "single");
  const aimingLabel = aimed
    ? (wp.eldarAccurate
        ? (newAiming === "half"
            ? `Полу-прицеливание → Полное (${sgn(actualAimBon)}, Эльдарское Меткое)`
            : `Полное прицеливание ×2 (${sgn(actualAimBon)}, Эльдарское Меткое)`)
        : (newAiming === "half"
            ? `Полу-прицеливание (${sgn(actualAimBon)}${isAccSingle ? ", Меткое" : ""})`
            : `Полное прицеливание (${sgn(actualAimBon)}${isAccSingle ? ", Меткое" : ""})`))
    : "";

  const launched = await _executeAttackRoll(
    actor, item, selectedChar, finalThreshold, rofMode, aimTarget,
    {
      isSwift, isLightning, isAllOut,
      techniqueOpts: effectiveTechOpts,
      shortRange, maximal, bandIdx, pointBlank, vehicleSide, myrmidon,
      rangeZone: q('.atk-mod-cb[data-label="Боевая дистанция"]')?.checked ? "cb" : "",
      cover: parseInt(q("#atk-cover")?.value, 10) || 0,
      helpless: Boolean(q("#atk-helpless")?.checked),
      aimed,
      profile: atkProfile, attackNote,
      weaponOff, gripKey,
      gripProps: gripDef ? gripDef.addProps : [],
      gripDmgFlat: gripDef ? gripDef.dmgFlat : 0,
      gripSbHalf: gripDef ? gripDef.sbHalf : false,
      gripSecDieDrop: !!(gripDef?.secDieDrop),
      condMods: ammoCondSel,
      talentToggles,
      ammoCondLabels: ammoCondSel.map(c => c.label),
      aimingLabel,
      commandPresence: !!cmdAtk.presence.extreme,
      bringItDownDice: q("#atk-bring-it-down")?.checked ? 1 : 0,
      targetDeathWorld: tgtDeathWorld
    }, null, async () => {
      const change = {};
      if (totalPainCost > 0) change["system.fate.value"] = curPain - totalPainCost;
      if ((actor.system.aiming || "none") !== "none") change["system.aiming"] = "none";
      if (Object.keys(change).length) await actor.update(change);
    }
  );
  return launched !== false;
}

export async function showAttackDialogWithTechnique(sheet, item, techDef, stanceDef, techKey = "") {
  await sheet._showAttackDialog(item, {
    techKey,
    techniqueLabel: techDef.label,
    techniqueNote: techDef.note,
    stanceLabel: stanceDef?.label,
    chatNote: techDef.chatNote,
    targetDodgeMod: techDef.targetDodgeMod ?? 0,
    targetParryMod: techDef.targetParryMod ?? 0,
    extraBonus: techDef.wsBonus,
    isBase: !!techDef.isBase,
    baseKey: techDef.isBase ? ({ "Натиск": "charge", "Полная Атака": "fullatk" }[techDef.label] || "careful") : "",
    allowedBases: Array.isArray(techDef.allowedBases) ? techDef.allowedBases : null,
    isSwift: !!techDef.isSwift,
    isLightning: !!techDef.isLightning,
    noCleaveWhirlwind: !!techDef.noCleaveWhirlwind,
    sbHalf: !!techDef.sbHalf,
    ignoreDome: !!techDef.ignoreDome,
    noCalledShot: !!techDef.noCalledShot,
    forceHead: !!techDef.forceHead,
    ignorePrimitive: !!techDef.ignorePrimitive,
    stunOnly: !!techDef.stunOnly
  });
}

export async function showAttackDialogNoWeapon(sheet, techDef) {
  const actor = sheet.actor;
  const ws = actor.system.characteristics.ws?.total ?? 0;
  const stance = actor.system.meleeStance || "standard";
  const stBon = MELEE_STANCES[stance]?.wsBonus ?? 0;
  const fatigue = sheet._getFatiguePenalty("ws");
  const ac = actor.system.conditions || {};
  const atkCond = (ac.blinded ? -30 : 0) + (ac.prone ? -20 : 0);
  // Учитываем модификаторы текущей цели (Размер, Nimble, Клон-поле, Стойка, Оглушён, Лежит, Беспомощен).
  const tgtActor = [...(game.user?.targets ?? [])][0]?.actor ?? null;
  const tgtMods = computeTargetAttackModifiers(tgtActor, { isMelee: true });
  const baseBon = techDef.isBase ? 0 : 10;
  const final = ws + baseBon + techDef.wsBonus + stBon + fatigue + atkCond + tgtMods.totalMod;

  const roll = await new Roll("1d100").evaluate();
  const rv = roll.total;
  const test = evalTest(rv, final, testOpts(actor, "ws"));
  if (tgtMods.helpless && !test.success) {
    test.success = true;
    test.deg = 1;
    test.critFail = false;
    test.autoFail = false;
  }
  const hit = test.success;
  const deg = test.deg;
  const wsB = Math.max(1, actor.system.characteristics.ws?.bonus ?? 1);
  const maskExtraHit = Number(actor.system?.harlequinMaskPassive?.swiftLightningExtraHit) || 0;
  const hitsCount = !hit ? 0
    : techDef.isLightning ? Math.min(deg, wsB) + maskExtraHit
    : techDef.isSwift ? Math.min(Math.ceil(deg / 2), wsB) + maskExtraHit
    : 1;
  const hitsNote = hitsCount > 1 ? ` (${hitsCount} попадани${hitsCount < 5 ? "я" : "й"})` : "";
  const rollMode = chatMode();
  const outcome = (hit
    ? `<span class="roll-success">Попадание — ${deg} ${_degWord(deg)}${hitsNote}</span>`
    : `<span class="roll-failure">Промах — ${deg} ${_degWord(deg)}</span>`) + testNotes(test);

  const locRoll = rv === 100 ? 100 : Math.min(Math.max(parseInt(String(rv).padStart(2, "0").split("").reverse().join(""), 10) || 1, 1), 100);
  const HIT_LOC_RANGES = [
    [1, 10, "Голова"], [11, 20, "П. Рука"], [21, 30, "Л. Рука"],
    [31, 70, "Торс"], [71, 85, "П. Нога"], [86, 100, "Л. Нога"]
  ];
  const hitLocLabel = techDef.forceHead
    ? "Голова"
    : (HIT_LOC_RANGES.find(([a, b]) => locRoll >= a && locRoll <= b)?.[2] || "Торс");

  const evCrit = test.critSuccess ? -30 : 0;
  const stanceEvMod = MELEE_STANCES[stance]?.targetEvadeMod ?? 0;
  const dodgeExtra = evCrit + stanceEvMod + (Number(techDef.targetDodgeMod) || 0);
  const parryExtra = evCrit + stanceEvMod + (Number(techDef.targetParryMod) || 0);
  const evCost = techDef.cheapShot ? 2 : 1;
  const atkSize = Number(actor.system?.sizeTotal ?? actor.system?.size) || 0;
  const unarmedParry = techDef.headerSuffix ? 0 : 20;
  const fmtMod = m => m !== 0 ? ` (${m > 0 ? "+" : ""}${m})` : "";
  const defButtons = hit ? `
    <div class="roll-defense-section">
      <div class="roll-defense-title">${rollIcon("shield","#4dffa6")}Защита цели (выберите токен защищающегося):</div>
      <div class="roll-defense-btns">
        <button class="wh-dodge-btn" type="button" data-extra-mod="${dodgeExtra}" data-hits="${Math.max(1, hitsCount)}" data-cost="${evCost}">Уклонение${fmtMod(dodgeExtra)}</button>
        <button class="wh-parry-btn" type="button" data-extra-mod="${parryExtra}" data-hits="${Math.max(1, hitsCount)}" data-cost="${evCost}"
          data-attacker-size="${atkSize}" data-unarmed-attack="${unarmedParry ? 1 : 0}">Парирование${fmtMod(parryExtra)}</button>
      </div>
    </div>` : "";

  const allRolls = [roll];
  const attackerTokenUuid = (actor.token ?? actor.getActiveTokens?.()[0]?.document)?.uuid || "";
  const targetDocs = [...(game.user?.targets ?? [])].map(t => t.document).filter(Boolean);
  const MULTI_LOC_CHAIN = {
    "Голова": ["Голова", "Голова", "П. Рука", "Торс", "Л. Рука", "Торс"],
    "П. Рука": ["П. Рука", "П. Рука", "Торс", "Голова", "Торс", "Л. Рука"],
    "Л. Рука": ["Л. Рука", "Л. Рука", "Торс", "Голова", "Торс", "П. Рука"],
    "Торс": ["Торс", "Торс", "П. Рука", "Голова", "Л. Рука", "Торс"],
    "П. Нога": ["П. Нога", "П. Нога", "Торс", "П. Рука", "Голова", "Торс"],
    "Л. Нога": ["Л. Нога", "Л. Нога", "Торс", "Л. Рука", "Голова", "Торс"]
  };
  const locSeq = MULTI_LOC_CHAIN[hitLocLabel] || ["Торс"];
  const locForIdx = (idx) => techDef.forceHead ? "Голова" : locSeq[Math.min(idx, locSeq.length - 1)];

  let unarmedDmgSection = "";
  if (hit && techDef.damage && hitsCount > 0) {
    const isAstartes = actor.items.some(i => i.type === "talent" && /Unarmed Warrior|Безоружный Воин/i.test(i.name));
    const dmgSrc = (isAstartes && techDef.damageAstartes) ? techDef.damageAstartes : techDef.damage;
    const dmgFormula = _resolveCharFormula(dmgSrc, actor.system.characteristics, actor.system.corruptionBonus ?? 0);
    const dtLabel = DAMAGE_TYPES[techDef.damageType] || techDef.damageType || "Ударный";
    try {
      const hitRows = [];
      const applyBtns = [];
      for (let h = 0; h < hitsCount; h++) {
        const dmgRoll = await new Roll(dmgFormula).evaluate();
        allRolls.push(dmgRoll);
        let hasExtreme = false;
        for (const term of (dmgRoll.terms || [])) {
          if (term.faces && term.results) {
            for (const r of term.results) if (r.active && r.result >= term.faces) hasExtreme = true;
          }
        }
        if (actor.system?.minorNpc) hasExtreme = false;
        let exLevel = 0;
        let exHtml = "";
        if (hasExtreme) {
          const exRoll = await new Roll("1d5").evaluate();
          allRolls.push(exRoll);
          exLevel = exRoll.total;
          exHtml = `<div class="roll-extreme-block"><div class="roll-crit-effect">Экстремальный урон ${exLevel} (d5: ${exLevel})</div></div>`;
        }
        const loc = locForIdx(h);
        hitRows.push(`
          <div class="roll-hit-line">
            <span class="roll-hit-idx">#${h + 1}</span>
            <span class="roll-hit-dmg">${dmgRoll.total}</span>
            <span class="roll-hit-loc">${esc(loc)}</span>
          </div>${exHtml}`);
        applyBtns.push(`
          <button class="wh-apply-dmg-btn" type="button"
            data-damage="${dmgRoll.total}" data-penetration="${techDef.pen || 0}"
            data-damage-type="${esc(techDef.damageType || "impact")}" data-subtype="Cr"
            data-hit-location="${esc(loc)}" data-melee-size="${atkSize}"
            data-attacker-token="${esc(attackerTokenUuid)}"
            data-primitive="${techDef.ignorePrimitive ? 0 : 1}"
            data-extreme="${hasExtreme ? 1 : 0}" data-extreme-level="${exLevel}"
            data-helpless="${tgtMods.helpless ? 1 : 0}"
            data-stun-only="${techDef.stunOnly ? 1 : 0}"
            data-weapon-name="${esc(techDef.label)}" data-attacker="${esc(actor.name)}">
            Применить урон ${h + 1}: <b>${dmgRoll.total}</b>${tgtMods.helpless ? " (×2 Беспомощна)" : ""} → ${esc(loc)}
          </button>`);
      }
      unarmedDmgSection = `
        <div class="roll-damage-section">
          <div class="roll-damage-meta">${esc(dtLabel)} (Cr) · Пробитие ${techDef.pen || 0}${isAstartes ? " · Unarmed Warrior" : ""}${techDef.props ? ` · ${esc(techDef.props)}` : ""}</div>
          ${hitRows.join("")}
        </div>
        <div class="roll-apply-dmg-section">
          <div class="roll-section-head">Применить к цели <span class="roll-head-hint">— ${targetDocs.length ? "цель запомнена" : "выберите токен"}</span></div>
          ${applyBtns.join("")}
          ${hitsCount > 1 ? `<button class="wh-apply-all-btn" type="button" data-tooltip="Применить все попадания к цели">Применить всё (${hitsCount})</button>` : ""}
          <button class="wh-auto-resolve-btn" type="button" data-tooltip="1 клик: цель автоматически выбирает лучшую защиту и получает оставшийся урон">⚡ Авто-резолв</button>
        </div>`;
    } catch (e) { console.error("Безоружный урон:", e); }
  }

  const msgData = applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-technique-block">${rollIcon("sword")}Приём: <b>${esc(techDef.label)}</b>
          ${techDef.chatNote ? `<div class="roll-technique-note">${esc(techDef.chatNote)}</div>` : ""}
        </div>
        <div class="roll-header">${rollIcon("sword")}${esc(techDef.label)} ${techDef.headerSuffix ? `— ${esc(techDef.headerSuffix)}` : "(без оружия)"}</div>
        <div class="roll-threshold">
          WS: <b>${ws}</b>
          ${baseBon ? ` база +${baseBon}` : ""}
          ${stBon !== 0 ? ` стойка ${stBon >= 0 ? "+" : ""}${stBon}` : ""}
          ${techDef.wsBonus !== 0 ? ` ${techDef.wsBonus >= 0 ? "+" : ""}${techDef.wsBonus}` : ""}
          ${fatigue !== 0 ? ` усталость ${fatigue}` : ""}
          ${atkCond !== 0 ? ` состояния ${atkCond}` : ""}
          ${tgtMods.parts.length ? ` · цель: ${esc(tgtMods.parts.join(", "))}` : ""}
          ${tgtMods.helpless ? ` · Беспомощна (авто-попадание)` : ""}
          → Порог: <b>${final}</b>
        </div>
        <div class="roll-dice">Бросок: <b>${rv}</b></div>
        <div class="roll-outcome">${outcome}</div>
        ${unarmedDmgSection}
        ${defButtons}
      </div>`,
    rolls: allRolls, sound: CONFIG.sounds.dice,
    flags: {
      "warhammer-dbc": {
        targets: targetDocs.map(t => t.uuid),
        attack: {
          actorId: actor.id,
          actorUuid: actor.uuid || "",
          tokenUuid: attackerTokenUuid,
          itemId: "",
          charKey: "ws",
          threshold: final,
          rofMode: "melee"
        }
      }
    }
  }, rollMode);
  await ChatMessage.create(msgData);
}
