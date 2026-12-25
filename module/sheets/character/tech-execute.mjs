import { bloodPenalty } from "../../helpers/elite-blood.mjs";
// module/sheets/character/tech-execute.mjs
// Полный конвейер выполнения Техночуда: проверки (Славословие / Железо / Когниция),
// Компенсатор (вкл. X=0), оплата Энергии Усталостью, тест или Авто-активация,
// урон / мультипопадания / локации / криты, структурированные эффекты, свойства оружия и встречный тест.

import {
  buildPropertyChatBlock,
  buildTargetEffectButtons,
  resolveWeaponPropsList,
  aggregateAuto,
  applyDamageDiceMods
} from "../../combat/weapon-properties.mjs";
import { psyExpr, psyValue, resolvePsyProps } from "../../combat/psy-formula.mjs";
import {
  evaluateTechEffects,
  resolveTechDurationRounds,
  buildTechSummaryChips,
  buildTechActionButtonsHtml
} from "../../combat/tech-effects.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { HIT_LOCATIONS } from "../../constants/combat.mjs";
import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
import { techIcon } from "../../constants/tech-icons.mjs";
import { reverseRoll } from "../../constants/vehicle.mjs";
import { esc } from "../../helpers/html.mjs";
import { evalTest, testNotes, testOpts } from "../../helpers/test.mjs";
import { computeActorCyberDefense } from "../../helpers/noosphere-hacking.mjs";
import { _degWord, applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { computeLogisDataChange } from "../../constants/tech-curated-overrides.mjs";
import { computeTechActivationPlan, toggleTechSustain } from "./tech-rules.mjs";

/**
 * Выполнить активацию Техночуда по заданным опциям из диалога (или дефолтам при Shift+Клик).
 */
export async function executeTechActivation(sheet, item, planOpts = {}) {
  const actor = sheet.actor;
  const sys = item.system || {};

  const plan = computeTechActivationPlan(actor, item, planOpts, {
    getFatiguePenalty: (k) => sheet._getFatiguePenalty(k)
  });

  // ── 1. Славословие: требует предварительной компиляции (X×5 мин) ─────────
  if (plan.isSlavo && !sys.compiled) {
    const x = plan.slavoX || 1;
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${rollIcon("chart", "#8fd0ff")}Компиляция Славословия: ${esc(item.name)}</div>
          <div class="roll-threshold">Требуется компиляция <b>${x}×5 = ${x * 5}</b> минут. Держится как Процесс с Ценой ½X = <b>${Math.ceil(x / 2)}</b> Когниции.</div>
          <div class="roll-outcome"><span class="roll-success">Отметьте «Скомпилировано» на листе техночуда, затем активируйте.</span></div>
        </div>`
    }, chatMode()));
    return null;
  }

  // ── 2. Проверка Железа (если не опциональное) ────────────────────────────
  if (plan.ironBlocked) {
    ui.notifications.warn(`Нет нужного Железа (Технофокуса): ${plan.ironEval.missing.join(", ")}. Техночудо нельзя использовать без него.`);
    return null;
  }

  // ── 2б. Проверка подключения к Ноосфере (стр. 368: Анима работает без Ноосферы) ──
  const isAnima = sys.miracleType === "anima"
    || (Array.isArray(plan.meta?.extraTypes) && plan.meta.extraTypes.some(e => e?.type === "anima"));
  const cyberDef = computeActorCyberDefense(actor);
  if (!isAnima && !plan.isCryptekRite && actor.system?.noosphere?.connected === false) {
    const proceedOffline = await foundry.applications.api.DialogV2.confirm({
      window: { title: `Нет подключения к Ноосфере — ${item.name}` },
      classes: ["warhammer-dbc", "wh-holo"],
      rejectClose: false,
      content: `<p>По правилам DoomBC Core (стр. 368) для не-Анима Техночудес необходимо подключение к Ноосфере (свободное действие).</p>
        <p>Подключиться к Ноосфере сейчас и выполнить активацию?</p>`,
      yes: { label: "Подключиться и активировать" },
      no:  { label: "Отмена" }
    });
    if (!proceedOffline) return null;
    await actor.update({ "system.noosphere.connected": true });
  }

  // ── 3. Проверка Когниции и Логис-Данных (ДО списания Когниции/Энергии) ──
  const ldPreCheck = computeLogisDataChange(actor, item, { dos: 1, x: plan.xVal });
  if (ldPreCheck?.isLogis && !ldPreCheck.canExecute) {
    ui.notifications.warn(ldPreCheck.bonusNote || `Недостаточно Логис-Данных (ЛД: ${ldPreCheck.cur}/${ldPreCheck.max}).`);
    return null;
  }
  if (plan.cogInsufficient) {
    ui.notifications.warn(`Недостаточно Когниции: нужно ${plan.cogCost}, есть ${plan.curCog}.`);
    return null;
  }

  const allRolls = [];
  let enCost = plan.enCost;
  let compLine = "";

  // ── 4. Компенсатор (X): тест T−(10×X) снижает цену в ⚡ на 1 за Успех ───
  // Работает и при compX === 0 (T+0); Electrovigour даёт Преимущество (стр. 106)!
  if (plan.useCompensator && plan.hasCompensator && enCost > 0) {
    const cx = plan.compX ?? 0;
    const compBonus = Number(actor.system?.techCompBonus) || 0;
    const tTot = Number(actor.system?.characteristics?.t?.total) || 0;
    const haemPen = actor.system?.conditions?.haemorrhaging
      ? (bloodPenalty(actor.system))
      : 0;
    const compTh = tTot - 10 * cx + compBonus + haemPen;
    const hasElectrovigour = cyberDef.hasElectrovigour;
    const cRoll = await new Roll("1d100").evaluate();
    allRolls.push(cRoll);
    let cVal = cRoll.total;
    let advNote = "";
    if (hasElectrovigour) {
      const cRoll2 = await new Roll("1d100").evaluate();
      allRolls.push(cRoll2);
      cVal = Math.min(cRoll.total, cRoll2.total);
      advNote = ` [Electrovigour: ${cRoll.total}/${cRoll2.total} → ${cVal}]`;
    }
    const { success: cSucc, deg: cDeg } = evalTest(cVal, compTh, testOpts(actor, "t"));
    const reduce = cSucc ? Math.min(enCost, cDeg) : 0;
    const enBefore = enCost;
    enCost = Math.max(0, enCost - reduce);
    const modTxt = cx > 0 ? `T−${10 * cx}` : "T+0";
    const compBonusStr = compBonus > 0 ? ` +${compBonus}` : (compBonus < 0 ? ` −${Math.abs(compBonus)}` : "");
    compLine = `Компенсатор (${cx}): ${modTxt}${compBonusStr}${haemPen ? ` ${haemPen} (об.)` : ""} → Порог ${compTh}, бросок ${cVal}${advNote} → `
      + (cSucc ? `−${reduce} ⚡ (${enBefore}→${enCost})` : `Провал, цена ${enCost} ⚡`);
  }

  // ── 5. Проверка Энергии / оплата нехватки Усталостью (1 Усталость = 1 ⚡) ─
  const curEn = plan.curEn;
  let fatigueForEn = 0;
  if (enCost > 0 && plan.forceFatigue) {
    fatigueForEn = enCost;
  } else if (enCost > curEn) {
    const shortfall = enCost - curEn;
    const payFat = await foundry.applications.api.DialogV2.confirm({
      window: { title: `Недостаточно Энергии — ${item.name}` },
      classes: ["warhammer-dbc", "wh-holo"],
      rejectClose: false,
      content: `<p>Требуется <b>${enCost} ⚡</b>, в Катушке Потенции только <b>${curEn} ⚡</b> (не хватает ${shortfall}).</p>
        <p>Покрыть нехватку <b>+${shortfall} Усталостью</b> (1 Усталость = 1 ⚡ при срабатывании)?</p>`,
      yes: { label: `Оплатить +${shortfall} Усталостью` },
      no:  { label: "Отмена" }
    });
    if (!payFat) return null;
    fatigueForEn = shortfall;
  }

  // ── 6. Основной тест активации или Авто-активация ────────────────────────
  let rv = null;
  let success = true;
  let deg = 1;
  let dof = 0;
  let testRes = null;

  if (plan.requiresTest) {
    const roll = await new Roll("1d100").evaluate();
    allRolls.push(roll);
    rv = roll.total;
    testRes = evalTest(rv, plan.threshold, testOpts(actor, plan.skillChar));
    success = testRes.success;
    deg = testRes.success ? testRes.deg : 0;
    dof = testRes.success ? 0 : testRes.deg;
  }

  // ── 7. Списание ресурсов (Когниция всегда; Энергия при успехе или Таинствах Криптеков) ─
  const enSpent = enCost > 0 && (success || plan.isCryptekRite);
  const enPoolSpend = Math.max(0, enCost - fatigueForEn);
  const resUpd = {};
  if (plan.cogCost > 0) {
    resUpd["system.cognition.value"] = Math.max(0, plan.curCog - plan.cogCost);
  }
  if (enSpent && enPoolSpend > 0) {
    resUpd["system.energy.value"] = Math.max(0, curEn - enPoolSpend);
  }

  let cryptekFailNote = "";
  if (plan.isCryptekRite && !success) {
    const curIns = Number(actor.system?.insanity?.value) || 0;
    resUpd["system.insanity.value"] = curIns + 1;
    cryptekFailNote = `<div class="roll-threshold" style="color:#ff8a80">Таинство Криптеков (Украденные обряды): энергия потрачена, провал даёт <b>+1 Безумие</b> (${curIns} → ${curIns + 1}).</div>`;
  }
  if (Object.keys(resUpd).length) await actor.update(resUpd);

  let fatPayNote = "";
  if (enSpent && fatigueForEn > 0) {
    const { addFatigue } = await import("../../combat/fatigue.mjs");
    const fRes = await addFatigue(actor, fatigueForEn);
    fatPayNote = `<div class="roll-threshold" style="color:#ffb84d;">Оплата энергии Усталостью: <b>+${fatigueForEn} Усталости</b> (${fRes.val}/${fRes.thr}${fRes.ko ? " — потеря сознания!" : ""}).</div>`;
  }

  // ── 8. При успехе: расход Славословия, авто-поддержание Процесса и runtime-снимок ─
  let sustainNote = "";
  if (success) {
    const snapshot = {
      xVal: plan.xVal,
      deg: Math.max(1, deg),
      ironMod: plan.ironMod,
      ironIbDelta: plan.ironIbDelta
    };
    if (plan.isSlavo && sys.compiled) {
      await item.update({ "system.compiled": false });
    }
    if (plan.autoSustain && plan.canProcess) {
      const susRes = await toggleTechSustain(actor, item, true, snapshot);
      const rep = susRes?.deactivated?.length
        ? ` (прекращена Доктрина: ${susRes.deactivated.map(esc).join(", ")})`
        : "";
      sustainNote = `<div class="roll-threshold" style="font-size:0.85em;">${rollIcon("gear", "#ff9a3c")}Процесс активирован (${esc(plan.sustainText)})${rep}.</div>`;
    } else if (plan.alreadySustained) {
      await item.update({
        "system.activatedX": snapshot.xVal,
        "system.activatedDoS": snapshot.deg,
        "system.activatedIronMod": snapshot.ironMod,
        "system.activatedIbDelta": snapshot.ironIbDelta
      });
    }
  }

  // ── 9. Контекст формул и цели ────────────────────────────────────────────
  const targetDocs = [...(game.user?.targets ?? [])].map(t => t.document).filter(Boolean);
  const targetUuids = targetDocs.map(t => t.uuid).filter(Boolean);
  const attackerTokenUuid = (actor.token ?? actor.getActiveTokens?.()[0]?.document)?.uuid || "";

  const fCtx = {
    x: plan.xVal,
    deg: success ? deg : 0,
    dof: success ? 0 : dof,
    size: Number(actor.system?.sizeTotal ?? actor.system?.size) || 0,
    ironIbDelta: plan.ironIbDelta,
    allowRawChars: true,
    actor
  };

  // ── 10. Урон, пробитие, свойства оружия, локации попаданий и мультипопадания ─
  const atk = { ...plan.atk };
  if (atk.penFormula) {
    const pv = psyValue(atk.penFormula, fCtx);
    if (pv != null) atk.penetration = pv;
  }
  const atkProps = resolveWeaponPropsList(resolvePsyProps(atk.weaponProps, fCtx));
  const wpAuto = aggregateAuto(atkProps);
  const shootType = String(sys.shootSubtype || "");
  const isDamaging = Boolean(atk.damage);

  let damageSection = "";
  if (success && isDamaging) {
    const dmgBase = psyExpr(atk.damage, fCtx);
    const dmgFormula = dmgBase ? applyDamageDiceMods(dmgBase, wpAuto) : null;
    let hits = 1;
    let hitsNote = "";
    if (shootType === "barrage") {
      hits = Math.max(1, Math.ceil(deg / 2));
      hitsNote = `Обстрел: <b>${hits}</b> попад. (по 1 за нечётный из ${deg} Успехов).`;
    } else if (shootType === "storm") {
      hits = Math.max(1, deg);
      hitsNote = `Шторм: <b>${hits}</b> попад. (по 1 за каждый из ${deg} Успехов).`;
    } else if (shootType === "breath") {
      hitsNote = "Дыхание / шаблон: попадание по всем целям в области, провалившим тест A+0.";
    }

    const isBlast = shootType === "blast" || atkProps.some(p => p.key === "blast");
    const areaHit = isBlast || shootType === "breath" || atkProps.some(p => p.key === "spray");

    let locRollVal = 50;
    let locSourceNote = "";
    if (!areaHit) {
      if (rv != null) {
        locRollVal = reverseRoll(rv);
        locSourceNote = `реверс ${locRollVal}`;
      } else {
        const lr = await new Roll("1d100").evaluate();
        allRolls.push(lr);
        locRollVal = lr.total;
        locSourceNote = `1d100 = ${locRollVal}`;
      }
    }
    const baseLoc = areaHit
      ? "Торс"
      : (HIT_LOCATIONS.find(l => locRollVal >= l.min && locRollVal <= l.max)?.label ?? "Торс");
    const locFor = (h) => (hits > 1 && h >= 2) ? "Торс" : baseLoc;
    const blastRaw = atkProps.find(p => p.key === "blast")?.rating;
    const blastNum = Number.isFinite(Number(blastRaw)) ? Math.max(0, Number(blastRaw)) : 0;
    const hordeHits = blastNum
      + (atkProps.some(p => p.key === "flame") ? 1 : 0);
    const stunOnly = Boolean(wpAuto.stunOnly) || atkProps.some(p => p.key === "stun" || p.key === "nonLethal");
    const propsCsv = atkProps.map(p => p.key).join(",");

    try {
      if (!dmgFormula) throw new Error(`формула «${atk.damage}» не вычислилась`);
      const dtLabel = DAMAGE_TYPES[atk.damageType] || atk.damageType;
      const pen = Math.max(0, Number(atk.penetration) || 0);
      const hitLines = [];

      for (let h = 0; h < hits; h++) {
        const dmgRoll = await new Roll(dmgFormula).evaluate();
        allRolls.push(dmgRoll);
        let extreme = false;
        for (const term of dmgRoll.terms) {
          if (!term.faces || !term.results) continue;
          const thr = wpAuto.extremeThreshold < 10 ? wpAuto.extremeThreshold : term.faces;
          if (term.results.some(r => r.active && r.result >= thr)) extreme = true;
        }
        if (actor.system?.minorNpc && !(wpAuto.extremeThreshold < 10)) extreme = false;

        const loc = locFor(h);
        let exLine = "";
        let exTotal = 0;
        if (extreme) {
          const ex = await new Roll("1d5").evaluate();
          allRolls.push(ex);
          exTotal = ex.total;
          const { getCriticalEffect } = await import("../../constants/critical-tables.mjs");
          const crit = getCriticalEffect(atk.damageType, loc, ex.total);
          exLine = `<div class="roll-crit-effect">Экстремальный урон ${ex.total}${crit ? `: ${esc(crit)}` : ""}</div>`;
        }

        hitLines.push(`
          <div class="roll-damage-hit">
            <span>${hits > 1 ? `Попадание #${h + 1}` : "Урон"} (${esc(dtLabel)}${atk.damageSubtype ? `(${esc(atk.damageSubtype)})` : ""}, Проб. ${pen}): <b>${dmgRoll.total}</b></span>
            <button class="wh-apply-dmg-btn" type="button"
              data-damage="${dmgRoll.total}" data-penetration="${pen}"
              data-damage-type="${esc(atk.damageType)}"
              data-subtype="${esc(atk.damageSubtype || "")}"
              data-damage-subtype="${esc(atk.damageSubtype || "")}"
              data-weapon-props="${esc(propsCsv)}"
              data-hit-location="${esc(loc)}"
              data-weapon-name="${esc(item.name)}" data-attacker="${esc(actor.name)}"
              data-attacker-token="${esc(attackerTokenUuid)}"
              data-felling="${wpAuto.fellingRating}" data-primitive="${wpAuto.primitive ? 1 : 0}"
              data-ignore-shield="${wpAuto.ignoreShield ? 1 : 0}" data-ignore-hand-shield="${wpAuto.ignoreHandShield ? 1 : 0}"
              data-warp-soak="${wpAuto.warpSoak ? 1 : 0}" data-warp="${wpAuto.warpSoak ? 1 : 0}"
              data-lance="${wpAuto.lance ? 1 : 0}"
              data-power-field="${wpAuto.powerField ? 1 : 0}" data-melta="${wpAuto.melta || wpAuto.meltaShort ? 1 : 0}"
              data-sanctified="${wpAuto.sanctified ? 1 : 0}" data-force="${wpAuto.forcePR ? 1 : 0}"
              data-extreme="${extreme ? 1 : 0}" data-extreme-level="${exTotal}"
              data-ignore-deflector="${(wpAuto.sanctified || wpAuto.forcePR || wpAuto.warpSoak) ? 1 : 0}"
              data-stun-only="${stunOnly ? 1 : 0}"
              data-devastating="${wpAuto.devastatingRating || 0}" data-horde-hits="${hordeHits}"
              data-change-rating="${wpAuto.changeRating || 0}" data-bane-rating="${wpAuto.baneRating || 0}"
              data-corrosive-rating="${esc(String(wpAuto.corrosiveRating || wpAuto.corrosiveFormula || 0))}"
              data-crippling-rating="${wpAuto.cripplingRating || 0}"
              data-piercing-rating="${wpAuto.piercingRating || 0}"
              data-distortion="${wpAuto.distortionRating || 0}"
              data-distortion-rating="${wpAuto.distortionRating || 0}"
              data-blast="${isBlast ? 1 : 0}"
              data-template="${areaHit ? 1 : 0}">
              ${dmgRoll.total} → ${esc(loc)}
            </button>
            ${exLine}
          </div>`);
      }

      const applyAllBtn = hits > 1
        ? `<button class="wh-apply-all-btn" type="button" data-tooltip="Применить все попадания к цели">Применить всё (${hits})</button>`
        : "";
      const profileNote = plan.profile ? ` Профиль «${esc(atk.label)}».` : "";
      damageSection = `
        <div class="roll-damage-section roll-apply-dmg-section">
          ${hitsNote || profileNote ? `<div class="roll-threshold" style="font-size:0.82em;">${hitsNote}${profileNote}</div>` : ""}
          ${!areaHit ? `<div class="roll-threshold" style="font-size:0.82em;">Место попадания: <b>${esc(baseLoc)}</b> (${esc(locSourceNote)}).</div>` : ""}
          ${hitLines.join("")}
          ${applyAllBtn}
        </div>`;
    } catch (e) {
      ui.notifications.warn(`Не удалось бросить урон техночуда: ${atk.damage}`);
      console.error(e);
    }
  }

  // ── 11. Урон в характеристику ────────────────────────────────────────────
  let charDamageSection = "";
  let charDamageRollTotal = null;
  if (success && atk.charDamageStat && atk.charDamageFormula) {
    try {
      const cdExpr = psyExpr(atk.charDamageFormula, fCtx) ?? "0";
      const cdRoll = await new Roll(cdExpr).evaluate();
      allRolls.push(cdRoll);
      charDamageRollTotal = cdRoll.total;
      const cdAbbr = CHARACTERISTICS[atk.charDamageStat]?.abbr || atk.charDamageStat.toUpperCase();
      charDamageSection = `
        <div class="roll-damage-section">
          <div class="roll-damage-label">Урон в характеристику <b>${esc(cdAbbr)}</b>: <b>${cdRoll.total}</b></div>
          <div class="roll-threshold" style="font-size:0.82em;">Примените к соответствующей характеристике цели (минуя Раны).</div>
        </div>`;
    } catch (e) {
      ui.notifications.warn(`Не удалось бросить урон в характеристику: ${atk.charDamageFormula}`);
    }
  }

  // ── 12. Структурированные эффекты, чипы и 1-клик кнопки (tech-effects.mjs) ─
  const evaluated = evaluateTechEffects(item, fCtx);
  let logisNoteHtml = "";
  if (success && evaluated?.logisData) {
    const ldChange = computeLogisDataChange(actor, item, { dos: Math.max(1, deg), x: plan.xVal });
    if (ldChange && (ldChange.gained > 0 || ldChange.spent > 0)) {
      const prevLd = actor.getFlag?.("warhammer-dbc", "logisData") ?? actor.flags?.["warhammer-dbc"]?.logisData;
      const nextLd = { ...(prevLd && typeof prevLd === "object" ? prevLd : {}), cur: ldChange.nextCur, max: ldChange.max };
      if (typeof actor.setFlag === "function") {
        await actor.setFlag("warhammer-dbc", "logisData", nextLd);
      } else {
        actor.flags ??= {};
        actor.flags["warhammer-dbc"] ??= {};
        actor.flags["warhammer-dbc"].logisData = nextLd;
      }
      if (ldChange.bonusNote) {
        logisNoteHtml = `<div class="roll-threshold" style="color:#8fd0ff;">${rollIcon("chart", "#8fd0ff")}${esc(ldChange.bonusNote)} (ЛД: <b>${ldChange.nextCur}/${ldChange.max}</b>)</div>`;
      }
    }
  }
  const durInfo = resolveTechDurationRounds(sys.duration, fCtx);
  const summaryChips = buildTechSummaryChips(evaluated, sys) || [];
  const techChipsSection = summaryChips.length
    ? `<div class="wh-psy-chips">${summaryChips.map(ch => {
        const t = String(ch.tone || "tech");
        return `<span class="wh-psy-chip is-${esc(t)} wh-psy-chip-${esc(t)}">${esc(ch.text)}</span>`;
      }).join("")}</div>`
    : "";

  const techActionsSection = success
    ? (buildTechActionButtonsHtml(item, evaluated, durInfo, {
        casterActorUuid: actor.uuid || "",
        targetActorUuids: targetUuids,
        durationLabel: durInfo?.label || sys.duration || "",
        charDamageStat: atk.charDamageStat || evaluated?.charDamageStat || "",
        charDamageFormula: atk.charDamageFormula
          ? (psyExpr(atk.charDamageFormula, fCtx) || atk.charDamageFormula)
          : (evaluated?.charDamageFormula || ""),
        charDamageRolled: charDamageRollTotal
      }) || "")
    : "";

  // ── 13. Свойства оружия и эффекты на цель ────────────────────────────────
  let attackPropsSection = "";
  if (success && isDamaging && atkProps.length) {
    const propBlock = buildPropertyChatBlock(atkProps);
    const effectBtns = buildTargetEffectButtons(atkProps, { hit: true, netDamageKnown: false });
    attackPropsSection = (propBlock || "") + (effectBtns || "");
  }

  // ── 14. Встречный тест цели (.wh-psy-oppose-btn с data-is-psy="0") ───────
  let opposedSection = "";
  const opp = sys.opposed || {};
  if (opp.skill || opp.char) {
    const oppSkillKey = String(opp.skill || "");
    const oppCharKey = String(
      opp.char || SKILLS_DEF[oppSkillKey]?.char || GROUP_SKILLS_DEF[oppSkillKey]?.char || "wp"
    );
    const oppName = oppSkillKey
      ? (SKILLS_DEF[oppSkillKey]?.label || GROUP_SKILLS_DEF[oppSkillKey]?.label || oppSkillKey)
      : (CHARACTERISTICS[oppCharKey]?.abbr ?? oppCharKey.toUpperCase());
    const oppMod = Number(opp.mod) || 0;
    const oppLabel = `${oppName}${oppMod >= 0 ? "+" : ""}${oppMod}`;

    opposedSection = success
      ? `<div class="roll-damage-section psy-opposed">
           <div class="roll-section-head">Встречный тест${opp.safe ? " (безопасный, vss)" : ""}: цель — <b>${esc(oppLabel)}</b></div>
           <button class="wh-psy-oppose-btn" type="button"
             data-is-psy="${isAnima ? 1 : 0}"
             data-is-anima="${isAnima ? 1 : 0}"
             data-caster="${esc(actor.uuid || "")}" data-power="${esc(item.name)}"
             data-deg="${deg}" data-dos="${deg}" data-threshold="${plan.requiresTest ? plan.threshold : 0}"
             data-char="${esc(oppCharKey)}" data-skill="${esc(oppSkillKey)}"
             data-mod="${oppMod}" data-safe="${opp.safe ? 1 : 0}">
             ${rollIcon("gear", "#ff9a3c")}Сопротивление цели: ${esc(oppLabel)}
           </button>
           <div class="roll-threshold" style="font-size:0.8em;">Отметьте цель (или выделите её токен) и нажмите — бросок за цель.</div>
         </div>`
      : `<div class="roll-threshold" style="font-size:0.82em;">Встречный тест не нужен: сбой активации техночуда проваливает встречный (стр. 25).</div>`;
  }

  // ── 15. Сборка чат-карточки в стиле Механикум ────────────────────────────
  const cogIco = techIcon("cognition");
  const enIco = techIcon("energy");
  const costLine = [
    plan.cogCost ? `${cogIco} Когниция −<b>${plan.cogCost}</b>` : "",
    enSpent
      ? `${enIco} Энергия −<b>${enPoolSpend}</b>${fatigueForEn ? ` (+${fatigueForEn} Уст.)` : ""}`
      : (enCost ? `${enIco} Энергия не потрачена (сбой)` : ""),
    plan.hasVariableX ? `${esc(plan.xLabel)} = <b>${plan.xVal}</b>` : ""
  ].filter(Boolean).join(" | ");

  const modsBits = [
    `${esc(plan.skillLabel)}: <b>${plan.skillTotal}</b>`,
    plan.testMod ? `${plan.testMod > 0 ? "+" : ""}${plan.testMod}` : "",
    plan.variantMod ? `${plan.variantMod > 0 ? "+" : ""}${plan.variantMod} (${esc(plan.variant?.label || "вариация")})` : "",
    plan.ironMod ? `${plan.ironMod > 0 ? "+" : ""}${plan.ironMod} (Железо)` : "",
    plan.fatiguePen ? `😓 ${plan.fatiguePen}` : "",
    plan.extraMod ? `${plan.extraMod > 0 ? "+" : ""}${plan.extraMod} (ситуат.)` : ""
  ].filter(Boolean).join(" ");

  const thresholdBlock = plan.requiresTest
    ? `<div class="roll-threshold">${modsBits} → Порог: <b>${plan.threshold}</b></div>
       <div class="roll-dice">Бросок: <b>${rv}</b></div>
       <div class="roll-outcome">
         ${success
           ? `<span class="roll-success">Активировано — ${deg} ${_degWord(deg)}</span>`
           : `<span class="roll-failure">Сбой — ${dof} ${_degWord(dof)}</span>`}
         ${testRes ? testNotes(testRes) : ""}
       </div>`
    : `<div class="roll-dice">Активация: <b>АВТО</b></div>
       <div class="roll-outcome"><span class="roll-success">Автоматическая активация (без теста)</span></div>`;

  const techDice = allRolls.length
    ? (await Promise.all(allRolls.map(r => r.render()))).join("")
    : "";

  const rollMode = chatMode();
  return ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    flags: {
      "warhammer-dbc": {
        techCast: {
          powerId: item.id,
          powerName: item.name,
          casterActorUuid: actor.uuid || "",
          xVal: plan.xVal,
          deg: success ? deg : 0
        },
        targets: targetUuids
      }
    },
    content: `
      <div class="wh-roll-result wh-tech-cast-card">
        <div class="roll-header">${rollIcon("gear", "#ff9a3c")}Техночудо: ${esc(item.name)}</div>
        ${plan.variant?.label ? `<div class="roll-threshold" style="font-size:0.84em;">Вариация: <b>${esc(plan.variant.label)}</b></div>` : ""}
        ${plan.ironEval.summary ? `<div class="roll-threshold" style="font-size:0.84em;">${esc(plan.ironEval.summary)}</div>` : ""}
        ${compLine ? `<div class="roll-threshold" style="font-size:0.84em;">${esc(compLine)}</div>` : ""}
        ${costLine ? `<div class="roll-threshold">${costLine}</div>` : ""}
        ${fatPayNote}
        ${sys.range ? `<div class="roll-threshold" style="font-size:0.84em;">Дальность: <b>${esc(sys.range)}</b>${sys.duration ? ` · Длит.: <b>${esc(sys.duration)}</b>` : ""}</div>` : (sys.duration ? `<div class="roll-threshold" style="font-size:0.84em;">Длит.: <b>${esc(sys.duration)}</b></div>` : "")}
        ${thresholdBlock}
        ${sustainNote}
        ${logisNoteHtml}
        ${cryptekFailNote}
        ${techChipsSection}
        ${damageSection}
        ${charDamageSection}
        ${attackPropsSection}
        ${techActionsSection}
        ${opposedSection}
        ${plan.meta.body ? `<div class="roll-threshold" style="font-size:0.88em;white-space:pre-line;">${esc(plan.meta.body)}</div>` : ""}
        ${techDice ? `<details class="roll-dice-details"><summary>${rollIcon("chart", "#8fd0ff")}Показать кубы</summary>${techDice}</details>` : ""}
      </div>`,
    rolls: allRolls,
    ...(allRolls.length ? { sound: CONFIG.sounds.dice } : {})
  }, rollMode));
}
