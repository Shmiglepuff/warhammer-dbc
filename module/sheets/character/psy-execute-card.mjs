// module/sheets/character/psy-execute-card.mjs
// Урон, свойства атаки, авто-эффекты, встречный тест, финальная чат-карточка манифестации
// и справочная чат-карточка психосилы (для кнопки .psy-chat-btn).

import {
  buildPropertyChatBlock,
  buildTargetEffectButtons,
  resolveWeaponPropsList,
  aggregateAuto,
  applyDamageDiceMods
} from "../../combat/weapon-properties.mjs";
import { psyExpr, psyValue, resolvePsyProps } from "../../combat/psy-formula.mjs";
import {
  evaluatePsyEffects,
  buildPsySummaryChips,
  resolvePsyDurationRounds,
  buildPsyActionButtonsHtml
} from "../../combat/psy-effects.mjs";
import { HIT_LOCATIONS } from "../../constants/combat.mjs";
import { reverseRoll } from "../../constants/vehicle.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { summarizePsyPowerBadges } from "../../helpers/psy-preview.mjs";
import { _degWord } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { buildItemChatHtml } from "./qol-helpers.mjs";
import { _parsePsyPropsText } from "./shared.mjs";

/** Собрать справочную чат-карточку психосилы (для .psy-chat-btn на листе). */
export function buildPsyPowerChatHtml(item) {
  const badges = summarizePsyPowerBadges(item?.system);
  const badgeHtml = badges.length
    ? `<div class="pgx-chat-badges">${badges.map(b => `<span class="pgx-badge is-${esc(b.kind)}">${esc(b.text)}</span>`).join(" ")}</div>`
    : "";
  const baseHtml = buildItemChatHtml(item);
  return badgeHtml ? `${baseHtml.replace(/<\/div>\s*$/, "")}${badgeHtml}</div>` : baseHtml;
}

/** Рассчитать урон психосилы, свойства, урон в характеристику, авто-кнопки и встречный тест. */
export async function buildPsyDamageAndEffectsSections({
  actor, item, sys, opts, success, deg, rv, threshold,
  ePR, damagePR, basePR, curPR
}) {
  const extraRolls = [];
  const profile = (opts.profileIdx >= 0) ? (sys.profiles || [])[opts.profileIdx] : null;
  const atk = profile ? {
    damage:     profile.damage,
    damageType: profile.damageType || "energy",
    pen:        Number(profile.penetration) || 0,
    penF:       profile.penFormula || "",
    sub:        profile.damageSubtype || "",
    props:      (Array.isArray(profile.weaponProps) && profile.weaponProps.length)
      ? profile.weaponProps
      : _parsePsyPropsText(profile.propsText),
    charStat:   profile.charDamageStat || "",
    charForm:   profile.charDamageFormula || "",
    label:      profile.label || "профиль"
  } : {
    damage:     sys.damage,
    damageType: sys.damageType || "energy",
    pen:        Number(sys.penetration) || 0,
    penF:       sys.penFormula || "",
    sub:        sys.damageSubtype || "",
    props:      sys.weaponProps || [],
    charStat:   sys.charDamageStat || "",
    charForm:   sys.charDamageFormula || "",
    label:      "основной"
  };

  const shootType = sys.shootSubtype || "";
  const isDamaging = Boolean(atk.damage) || ["attack", "psychicShoot", "psychicBlade"].includes(sys.powerType) || !!shootType;
  const xVal = (opts.xVal !== null && opts.xVal !== undefined && opts.xVal !== "" && Number.isFinite(Number(opts.xVal)))
    ? Number(opts.xVal)
    : null;
  const fCtx = { pr: damagePR, basePR, currentPR: curPR, deg: success ? deg : 0, dof: success ? 0 : deg, x: xVal, actor };
  if (atk.penF) {
    const detPen = psyValue(atk.penF, fCtx);
    if (detPen != null) {
      atk.pen = detPen;
    } else if (success) {
      const penExpr = psyExpr(atk.penF, fCtx);
      if (penExpr) {
        try {
          const penRoll = await new Roll(penExpr).evaluate();
          extraRolls.push(penRoll);
          atk.pen = Math.max(0, Math.floor(penRoll.total));
        } catch (_e) { /* keep numeric fallback */ }
      }
    }
  }
  const atkProps = resolveWeaponPropsList(resolvePsyProps(atk.props, fCtx));
  const wpAuto = aggregateAuto(atkProps);
  const attackerTokenUuid = (actor.token ?? actor.getActiveTokens?.()[0]?.document)?.uuid || "";

  let damageSection = "";
  if (success && isDamaging && atk.damage) {
    const dmgBase = psyExpr(atk.damage, fCtx);
    const dmgFormula = dmgBase ? applyDamageDiceMods(dmgBase, wpAuto) : null;
    let hits = 1, hitsNote = "";
    if (shootType === "barrage") { hits = Math.max(1, Math.ceil(deg / 2)); hitsNote = `Психический Обстрел: <b>${hits}</b> попад. (по 1 за нечётный из ${deg} Успехов).`; }
    else if (shootType === "storm") { hits = Math.max(1, deg); hitsNote = `Психический Шторм: <b>${hits}</b> попад. (по 1 за каждый из ${deg} Успехов).`; }
    else if (shootType === "breath") hitsNote = "Психическое Дыхание: попадание по всем целям под шаблоном, кто не прошёл тест A+0.";
    const isBlast = shootType === "blast" || atkProps.some(p => p.key === "blast");
    const areaHit = isBlast || shootType === "breath" || atkProps.some(p => p.key === "spray");
    const locRoll = reverseRoll(rv);
    const baseLoc = areaHit ? "Торс" : (HIT_LOCATIONS.find(l => locRoll >= l.min && locRoll <= l.max)?.label ?? "Торс");
    const locFor = (h) => (hits > 1 && h >= 2) ? "Торс" : baseLoc;
    const blastRaw = atkProps.find(p => p.key === "blast")?.rating;
    const blastNum = Number.isFinite(Number(blastRaw)) ? Math.max(0, Number(blastRaw)) : 0;
    const hordeHits = blastNum + (atkProps.some(p => p.key === "flame") ? 1 : 0);
    try {
      if (!dmgFormula) throw new Error(`формула «${atk.damage}» требует выбора (X/?)`);
      const dtLabel = DAMAGE_TYPES[atk.damageType] || atk.damageType;
      const pen = atk.pen;
      const hitLines = [];
      for (let h = 0; h < hits; h++) {
        const dmgRoll = await new Roll(dmgFormula).evaluate();
        extraRolls.push(dmgRoll);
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
          extraRolls.push(ex);
          exTotal = ex.total;
          const { getCriticalEffect } = await import("../../constants/critical-tables.mjs");
          const crit = getCriticalEffect(atk.damageType, loc, ex.total);
          exLine = `<div class="roll-crit-effect">Экстремальный урон ${ex.total}${crit ? `: ${crit}` : ""}</div>`;
        }
        hitLines.push(`
          <div class="roll-damage-hit">
            <span>${hits > 1 ? `Попадание #${h + 1}` : "Урон"} (${esc(dtLabel)}${atk.sub ? `(${esc(atk.sub)})` : ""}, Проб. ${pen}): <b>${dmgRoll.total}</b></span>
            <button class="wh-apply-dmg-btn" type="button"
              data-damage="${dmgRoll.total}" data-penetration="${pen}"
              data-damage-type="${esc(atk.damageType)}" data-subtype="${esc(atk.sub || "")}" data-damage-subtype="${esc(atk.sub || "")}"
              data-weapon-props="${esc(atkProps.map(p => p.key).join(","))}" data-hit-location="${esc(loc)}"
              data-weapon-name="${esc(item.name)}" data-attacker="${esc(actor.name)}"
              data-attacker-token="${esc(attackerTokenUuid)}"
              data-felling="${wpAuto.fellingRating}" data-primitive="${wpAuto.primitive ? 1 : 0}"
              data-ignore-shield="${wpAuto.ignoreShield ? 1 : 0}" data-ignore-hand-shield="${wpAuto.ignoreHandShield ? 1 : 0}"
              data-warp-soak="${wpAuto.warpSoak ? 1 : 0}" data-lance="${wpAuto.lance ? 1 : 0}"
              data-power-field="${wpAuto.powerField ? 1 : 0}" data-melta="${wpAuto.melta || wpAuto.meltaShort ? 1 : 0}"
              data-sanctified="${wpAuto.sanctified ? 1 : 0}" data-force="${wpAuto.forcePR ? 1 : 0}"
              data-extreme="${extreme ? 1 : 0}" data-extreme-level="${exTotal}"
              data-ignore-deflector="${(wpAuto.sanctified || wpAuto.forcePR || wpAuto.warpSoak) ? 1 : 0}"
              data-devastating="${wpAuto.devastatingRating || 0}" data-horde-hits="${hordeHits}"
              data-change-rating="${wpAuto.changeRating || 0}" data-bane-rating="${wpAuto.baneRating || 0}"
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
      damageSection = `
        <div class="roll-damage-section roll-apply-dmg-section">
          ${hitsNote ? `<div class="roll-threshold" style="font-size:0.82em;">${hitsNote}${profile ? ` Профиль «${esc(atk.label)}».` : ""}${hits > 1 ? " Вторичные цели (в 2м) — попадания в Торс." : ""}</div>` : (profile ? `<div class="roll-threshold" style="font-size:0.82em;">Профиль «${esc(atk.label)}».</div>` : "")}
          ${!areaHit ? `<div class="roll-threshold" style="font-size:0.82em;">Место попадания: <b>${esc(baseLoc)}</b> (реверс ${locRoll}). Психострельба попадает автоматически и не бывает Избирательной (стр. 290).</div>` : ""}
          ${hitLines.join("")}
          ${applyAllBtn}
        </div>`;
    } catch (e) {
      ui.notifications.warn(`Не удалось бросить урон психосилы: ${atk.damage}`);
      console.error(e);
    }
  }

  let charDamageSection = "";
  let charDamageRollTotal = null;
  if (success && atk.charStat && atk.charForm) {
    try {
      const cdRoll = await new Roll(psyExpr(atk.charForm, fCtx) ?? "0").evaluate();
      extraRolls.push(cdRoll);
      charDamageRollTotal = cdRoll.total;
      const cdAbbr = CHARACTERISTICS[atk.charStat]?.abbr || atk.charStat.toUpperCase();
      charDamageSection = `
        <div class="roll-damage-section">
          <div class="roll-damage-label">Урон в характеристику <b>${esc(cdAbbr)}</b>: <b>${cdRoll.total}</b></div>
          <div class="roll-threshold" style="font-size:0.82em;">Примените к соответствующей характеристике цели (минуя Раны).</div>
        </div>`;
    } catch (_e) {
      ui.notifications.warn(`Не удалось бросить урон в характеристику: ${atk.charForm}`);
    }
  }

  const effectCtx = { ...fCtx, pr: ePR };
  const psyEval = evaluatePsyEffects(item, effectCtx);
  const durInfo = resolvePsyDurationRounds(sys.duration, effectCtx);
  const summaryChips = buildPsySummaryChips(psyEval, sys);
  const psyChipsSection = summaryChips.length
    ? `<div class="wh-psy-chips">${summaryChips.map(ch => `<span class="wh-psy-chip wh-psy-chip-${esc(ch.tone)}">${esc(ch.text)}</span>`).join("")}</div>`
    : "";
  const psyActionsSection = success
    ? buildPsyActionButtonsHtml(item, psyEval, durInfo, {
        casterActorUuid: actor.uuid || "",
        charDamageStat: atk.charStat || psyEval.charDamageStat,
        charDamageFormula: atk.charForm ? (psyExpr(atk.charForm, fCtx) || atk.charForm) : psyEval.charDamageFormula,
        charDamageRolled: charDamageRollTotal
      })
    : "";

  let attackPropsSection = "";
  if (success && isDamaging && atkProps.length) {
    const propBlock = buildPropertyChatBlock(atkProps);
    const effectBtns = buildTargetEffectButtons(atkProps, { hit: true, netDamageKnown: false });
    attackPropsSection = (propBlock || "") + (effectBtns || "");
  }

  let opposedSection = "";
  const opp = sys.opposed || {};
  if (opp.char) {
    const oppLabel = `${CHARACTERISTICS[opp.char]?.abbr ?? opp.char.toUpperCase()}${opp.mod >= 0 ? "+" : ""}${opp.mod || 0}`;
    opposedSection = success
      ? `<div class="roll-damage-section psy-opposed">
           <div class="roll-section-head">Встречный тест${opp.safe ? " (безопасный, vss)" : ""}: цель — <b>${esc(oppLabel)}</b></div>
           <button class="wh-psy-oppose-btn" type="button"
             data-caster="${esc(actor.uuid)}" data-power="${esc(item.name)}" data-deg="${deg}" data-threshold="${threshold}"
             data-mind-control="${sys.effects?.specialTags?.includes?.("mindControl") ? 1 : 0}"
             data-char="${esc(opp.char)}" data-mod="${opp.mod || 0}" data-safe="${opp.safe ? 1 : 0}">
             ${rollIcon("spark","#c98bff")}Сопротивление цели: ${esc(oppLabel)}
           </button>
           <div class="roll-threshold" style="font-size:0.8em;">Отметьте цель (или выделите её токен) и нажмите — бросок за цель.</div>
         </div>`
      : `<div class="roll-threshold" style="font-size:0.82em;">Встречный тест не нужен: провал психотеста проваливает встречный (стр. 25).</div>`;
  }

  return {
    isDamaging, damageSection, charDamageSection,
    psyChipsSection, psyActionsSection, attackPropsSection, opposedSection,
    extraRolls
  };
}

/** Собрать итоговый HTML чат-карточки манифестации психосилы. */
export function renderPsyCastCardHtml({
  item, sys, opts, NAT, MODE, PATH, pathLabel, tpfx,
  prMod, mPR, ePR, pushBonus, aspectsDiffer, isDamaging, damagePR, rangePR,
  charAbbr, charVal, splitOn, eprTest, pathTestMod, nativeSoilBonus, astroTestMod,
  powerMod, variant, variantMod, fatigueMod, shadowCh, eldarCorPen, aeldariDisc,
  drukhariPain, threshold, toadNotes, runeNote, loyalNotes, focusNote,
  psyChipsSection, effMode, rv, success, deg, psyActionsSection, conversionLine,
  damageSection, charDamageSection, attackPropsSection, opposedSection,
  sustainLine, phenSection, warpShockSection
}) {
  return `
    <div class="wh-roll-result">
      <div class="roll-header">${rollIcon("spark","#c98bff")}${esc(item.name)}</div>
      <div class="roll-threshold">
        Природа: <b>${esc(NAT.label)}</b> | Режим: <b>${esc(MODE.label)}</b>${pathLabel ? ` | Путь: <b>${esc(pathLabel)}</b>` : ""}
      </div>
      <div class="roll-threshold">
        mPR <b>${opts.mPR}</b>${prMod ? ` ${prMod >= 0 ? "+" : ""}${prMod} = <b>${mPR}</b>` : ""} → эPR <b>${ePR}</b>${pushBonus ? ` (Усиление +${pushBonus})` : ""}${PATH.ePR ? ` (Путь +${PATH.ePR})` : ""}
      </div>
      ${aspectsDiffer ? `<div class="roll-threshold" style="font-size:0.82em;">эPR по аспектам: тест <b>${ePR}</b>${isDamaging ? ` · урон <b>${damagePR}</b>` : ""} · дальность <b>${rangePR}</b></div>` : ""}
      ${sys.range ? `<div class="roll-threshold" style="font-size:0.82em;">Дальность: ${esc(String(sys.range).replace(/\bPR\b/gi, rangePR))}</div>` : ""}
      <div class="roll-threshold">
        ${esc(charAbbr)}: <b>${charVal}</b> ${splitOn ? `+ ${eprTest} (эPR → тест)` : `+ 5×${ePR}`}${opts.modifier ? ` ${opts.modifier >= 0 ? "+" : ""}${opts.modifier}` : ""}${pathTestMod ? ` ${pathTestMod >= 0 ? "+" : ""}${pathTestMod} (Путь)` : ""}${nativeSoilBonus ? ` +${nativeSoilBonus} (Родная Землюшка)` : ""}${astroTestMod ? ` ${astroTestMod >= 0 ? "+" : ""}${astroTestMod} (Астропатия)` : ""}${powerMod ? ` ${powerMod >= 0 ? "+" : ""}${powerMod} (Сила/Таланты)` : ""}${variantMod ? ` ${variantMod >= 0 ? "+" : ""}${variantMod} (Вариация)` : ""}${fatigueMod ? ` ${fatigueMod} (Усталость)` : ""}${shadowCh.test ? ` ${shadowCh.test >= 0 ? "+" : ""}${shadowCh.test} (Тень)` : ""}${eldarCorPen ? ` ${eldarCorPen} (Порча)` : ""}${aeldariDisc.totalMod ? ` ${aeldariDisc.totalMod >= 0 ? "+" : ""}${aeldariDisc.totalMod} (Дисциплина)` : ""}${drukhariPain.manifestBonus ? ` +${drukhariPain.manifestBonus} (Боль)` : ""}
        → Порог: <b>${threshold}</b>
      </div>
      ${variant ? `<div class="roll-threshold" style="font-size:0.82em;">Вариация: <b>${esc(variant.label || "—")}</b>${variant.note ? ` — ${esc(variant.note)}` : ""}</div>` : ""}
      ${PATH.note ? `<div class="roll-threshold" style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);">Путь: ${PATH.note}</div>` : ""}
      ${tpfx.notes.length ? `<div class="roll-threshold" style="font-size:0.82em;">Таланты: ${tpfx.notes.join(" · ")}</div>` : ""}
      ${toadNotes.length ? `<div class="roll-threshold" style="font-size:0.82em;" data-tooltip="Опциональные правила «Жабьей Книги Псайкеров» (автор — Жаба)">Жаба: ${toadNotes.join(" · ")}</div>` : ""}
      ${runeNote ? `<div class="roll-threshold" style="font-size:0.82em;color:#ff8a7a;">${esc(runeNote)}</div>` : ""}
      ${loyalNotes.length ? `<div class="roll-threshold" style="font-size:0.82em;color:var(--cog-brass-3, #e6c983);">Книга Трона: ${loyalNotes.join(" · ")}</div>` : ""}
      ${focusNote}
      ${psyChipsSection}
      <div class="roll-dice">${(opts.eldar && effMode === "safe") ? "Психотест: <b>Авто-успех</b> (Безопасный режим)" : `Психотест: <b>${rv}</b>`}</div>
      <div class="roll-outcome">
        ${success
          ? `<span class="roll-success">Манифестация удалась — ${deg} ${_degWord(deg)}</span>`
          : `<span class="roll-failure">Психотест провален — ${deg} ${_degWord(deg)}</span>`}
      </div>
      ${success ? `<div class="roll-defense-btns" style="margin-top:4px;">
        <button type="button" class="wh-psy-interfere-btn" data-caster-deg="${deg}" data-threshold="${threshold}" data-power-name="${esc(item.name)}" data-tooltip="Жабья Книга: Реакция Вмешательство (выберите токен защитника) — снимает Успехи манифестации 1:1">⚔️ Вмешательство</button>
      </div>` : ""}
      ${psyActionsSection}
      ${conversionLine}
      ${damageSection}
      ${charDamageSection}
      ${attackPropsSection}
      ${opposedSection}
      ${sustainLine}
      ${phenSection}
      ${warpShockSection}
    </div>`;
}
