// module/sheets/character/psy-execute.mjs
// Выполнение психотеста, урона, поддержания, Феноменов/Прорывов, Псинауки и тестов W+PR×5.

import { buildPropertyChatBlock, buildTargetEffectButtons, resolveWeaponPropsList, aggregateAuto, applyDamageDiceMods } from "../../combat/weapon-properties.mjs";
import { psyExpr, psyValue, resolvePsyProps } from "../../combat/psy-formula.mjs";
import { evaluatePsyEffects, buildPsySummaryChips, resolvePsyDurationRounds, buildPsyActionButtonsHtml } from "../../combat/psy-effects.mjs";
import { readVeil, writeVeil } from "../../apps/veil.mjs";
import { getCriticalEffect } from "../../constants/critical-tables.mjs";
import { HIT_LOCATIONS } from "../../constants/combat.mjs";
import { reverseRoll } from "../../constants/vehicle.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { getPeril, getPhenomenon } from "../../constants/psyker-tables.mjs";
import { toadBprOn, toadFailK, toadPhenOn } from "../../helpers/toad-rules.mjs";
import { PSY_NATURES, PSY_PATHS } from "../../constants/psyker.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { SKILLS_DEF } from "../../constants/skills.mjs";
import { evalTest, testOpts, unnaturalRating } from "../../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { _computeWoundDamage, _parsePsyPropsText } from "./shared.mjs";
import {
  computePsyManifestPlan,
  eldarNormalPhenomena,
  psyActorItems,
  validateRunePowerWay
} from "./psy-rules.mjs";

export async function executePsychotest(sheet, item, opts) {
  const actor = sheet.actor;
  const sys = item.system;
  const psy = actor.system.psyker || {};
  const nature = opts.eldar ? "ancientMastery" : (psy.class || "bound");
  const NAT0 = PSY_NATURES[nature] || PSY_NATURES.bound;
  const PATH0 = PSY_PATHS[opts.path] || PSY_PATHS[""];

  const runeCheck = validateRunePowerWay(opts.path, sys, Number(psy.rating) || 0);
  if (!runeCheck.ok) {
    ui.notifications.warn(runeCheck.reason);
    return;
  }

  // Если режим push и Природа требует бросок усиления (pushBonusType === "roll"), бросаем до расчёта плана.
  const willPush = opts.mode === "push" && !PATH0.runeMode;
  let rolledPushBonus = null;
  if (willPush && NAT0.pushBonusType === "roll") {
    const r = await new Roll(NAT0.pushFormula).evaluate();
    rolledPushBonus = r.total;
  }

  // Проверка Телесной Конверсии: недоступна Астартес, демонам и одержимым (стр. 291).
  let corpusAllowed = !!PATH0.corpusConversion;
  let corpusBlockNote = "";
  if (corpusAllowed) {
    const raceK = actor.system.race || "";
    const isDaemonOrAstartes = raceK === "astartes" || actor.type === "daemon" || actor.type === "demonPrince"
      || actor.items.some(i => i.type === "trait" && /Daemonic|Демон|Possessed|Одержим|Black Carapace/i.test(i.name || ""));
    if (isDaemonOrAstartes) {
      corpusAllowed = false;
      corpusBlockNote = "Телесная Конверсия недоступна Астартес, демонам и одержимым — эффект Пути не применён.";
      ui.notifications.warn(corpusBlockNote);
    }
  }

  // Психофокус: отдельный тест W+0 (свободное действие, 1/ход).
  let focusMod = 0, focusNote = "", focusRoll = null;
  if (PATH0.focusTest) {
    const wpv = actor.system.characteristics.wp?.total ?? 0;
    const wpFat = sheet._getFatiguePenalty("wp");
    const fThr = wpv + wpFat;
    focusRoll = await new Roll("1d100").evaluate();
    const fv = focusRoll.total;
    const ft = evalTest(fv, fThr, testOpts(actor, "wp"));
    if (ft.critSuccess) focusMod = 15;
    else if (ft.success) focusMod = 10;
    else if (ft.critFail) focusMod = -10;
    const fWord = ft.critSuccess ? "крит. успех" : ft.success ? "успех" : ft.critFail ? "крит. провал" : "провал";
    const fCls = focusMod >= 0 ? "roll-success" : "roll-failure";
    focusNote = `<div class="roll-defense-note">${rollIcon("spark","#c98bff")}Психофокус (W ${fThr}): бросок <b>${fv}</b> → <span class="${fCls}">${fWord}${focusMod ? `, ${focusMod > 0 ? "+" : ""}${focusMod}` : ", без бонуса"}</span> к психотесту. <i>(свободное действие, 1/ход, в свой Ход)</i></div>`;
  }

  // Liber Noctis: заряд Теней Колдуна Нострамо (+5 к манифестации / −10 к Феноменам).
  const shadowCh = await import("../../nightlords/elite-consoles.mjs")
    .then(m => m.takeShadowCharge(actor))
    .catch(() => ({ test: 0, phen: 0, note: "" }));

  // Книга Трона: снимаем накопленный пси-заряд Элитного Двигателя.
  await import("../../loyalists/engine.mjs").then(m => m.takeLoyalEngineCharge(actor, "psy")).catch(() => null);

  // Единый расчёт плана манифестации (синхронно с предпросмотром в psy-dialog.mjs).
  const plan = computePsyManifestPlan(actor, item, opts, {
    getFatiguePenalty: (k) => sheet._getFatiguePenalty(k),
    rolledPushBonus,
    extraTestMod: focusMod + shadowCh.test
  });

  const { NAT, PATH, MODE, tpfx, cast, fatKey, prMod, mPR, pushBonus, pushPart, splitOn, split,
    variant, variantMod, nativeSoilBonus, nativeSoilNote, astroDistObj, astroIntObj,
    astroTestMod, astroDistMod, powerMod, fatigueMod, eldarCorPen, drukhariPain, aeldariDisc } = plan;

  const effMode = plan.effMode;
  let runeNote = runeCheck.note || "";
  if (plan.runeDowngraded) {
    runeNote = `${runeNote ? `${runeNote} · ` : ""}Руна: Усиленный режим недоступен — использован Обычный.`;
  }

  const charVal = cast.val;
  const charAbbr = cast.abbr;
  let ePR = plan.fullEPR;
  let phenMod = plan.phenMod;

  // Книга Трона Revised (стр. 171): Продавливание Нуль-поля (Push + эPR > Порог).
  const inNullField = !!actor.system.conditions?.nullField;
  const nullStrength = Number(actor.getFlag?.("warhammer-dbc", "nullFieldStrength")) || 6;
  let nullPushedNote = "";
  let nullEprDelta = 0;
  if (inNullField) {
    if (effMode !== "push" || ePR <= nullStrength) {
      ui.notifications.warn(`Нуль-поле (Порог ${nullStrength}): продавливание возможно ТОЛЬКО в Усиленном режиме (Push) при эPR > ${nullStrength} (получено: ${MODE.label}, эPR ${ePR}).`);
      return;
    }
    const origEPR = ePR;
    ePR = Math.max(1, ePR - nullStrength);
    nullEprDelta = origEPR - ePR;
    phenMod += 20;
    nullPushedNote = `Нуль-поле (Порог ${nullStrength}) продавлено в Усиленном режиме: расчётный эPR <b>${origEPR} → ${ePR}</b>, <b>+20</b> к Феноменам (не забудьте штраф ауры на психотест).`;
  }

  const basePR = Number(psy.rating) || 0;
  const curPR = Number(psy.currentRating) || 0;
  const sustainedPowers = actor.items.filter(i => i.type === "psychicPower" && i.system.isSustained);
  const sustainPhen = sustainedPowers.length ? 10 : 0;
  phenMod += sustainPhen;
  let sustainedPsyPhenMod = 0;
  for (const sp of sustainedPowers) {
    const spEv = evaluatePsyEffects(sp, {
      pr: Number(sp.system.manifestedEPR) || curPR || basePR,
      basePR,
      currentPR: curPR,
      deg: Number(sp.system.manifestedDoS) || 1,
      actor
    });
    if (spEv.phenomenaMod) sustainedPsyPhenMod += spEv.phenomenaMod;
  }
  for (const ef of (actor.effects || [])) {
    if (!ef || ef.disabled || ef.isSuppressed) continue;
    const pe = ef.flags?.["warhammer-dbc"]?.psyEffect;
    if (pe?.phenomenaMod) sustainedPsyPhenMod += Number(pe.phenomenaMod) || 0;
  }
  if (sustainedPsyPhenMod) {
    phenMod += sustainedPsyPhenMod;
    tpfx.notes.push(`Психосилы: ${sustainedPsyPhenMod >= 0 ? "+" : ""}${sustainedPsyPhenMod} к Феноменам`);
  }
  phenMod += shadowCh.phen;
  if (drukhariPain.active) phenMod += drukhariPain.phenBonus;

  const pathLabel = PATH.label || "";
  const pathTestMod = plan.pathBaseTestMod + focusMod;
  const actorUpdates = {};

  const toadNotes = [];
  if (toadBprOn() && (psy.rating || 0) > 0) {
    phenMod += 2 * psy.rating;
    toadNotes.push(`+${2 * psy.rating} к Феноменам (2×бPR)`);
  }

  // После возможного Нуль-поля пересчитываем split / eprTest от актуального ePR.
  const fullEPR = ePR;
  const effSplit = splitOn ? Math.max(0, Math.min(opts.split || 0, ePR - pushPart, ePR - 1)) : 0;
  const eprTest = splitOn ? (10 * effSplit + 5 * pushPart) : (5 * ePR);
  ePR -= effSplit;
  if (splitOn && (effSplit || pushPart)) {
    toadNotes.push(`эPR ${fullEPR}: ${effSplit} в тест (+${10 * effSplit})${pushPart ? `, Усиление ${pushPart} (+${5 * pushPart})` : ""}, ${ePR} в эффект`);
  }
  // Если Нуль-поле уменьшило эPR, корректируем порог относительно plan.threshold.
  const threshold = nullEprDelta ? (plan.threshold - plan.eprTest + eprTest) : plan.threshold;

  const clampPR = (v) => (v > 0 ? Math.max(1, Math.min(ePR, v)) : ePR);
  const damagePR = clampPR(opts.damagePR || 0);
  const rangePR = clampPR(opts.rangePR || 0);
  const aspectsDiffer = damagePR !== ePR || rangePR !== ePR;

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

  const roll = await new Roll("1d100").evaluate();
  const rv = roll.total;
  const unKey = (cast.key === "psyniscience" || cast.key === "cor") ? null : fatKey;

  const loyalNotes = [];
  if (eldarCorPen) loyalNotes.push(`Порча Аэльдари: штраф <b>${eldarCorPen}</b> к Древнему Мастерству (−Cor.b×10)`);
  if (drukhariPain.active) loyalNotes.push(`Псайкер-Друкхари (${drukhariPain.painPoints} Боли): <b>+${drukhariPain.manifestBonus}</b> к манифестации, <b>+${drukhariPain.phenBonus}</b> к Феноменам`);
  for (const dn of aeldariDisc.notes) loyalNotes.push(esc(dn));
  if (opts.eldar && curPR < 0) loyalNotes.push(`<b>тPR &lt; 0 (${curPR}):</b> 1 непоглощаемый E/ход до 0 Ран (Древнее Мастерство)`);
  if (nullPushedNote) loyalNotes.push(nullPushedNote);
  if (nativeSoilNote) loyalNotes.push(nativeSoilNote);
  const isLoyal = actor.system.alignment === "loyalist";
  if (shadowCh.note) loyalNotes.push(shadowCh.note);
  if (isLoyal && PATH.loyalSin) loyalNotes.push(`<b>Путь «${esc(PATH.label)}» — Прегрешение</b> независимо от Добродетели; пуритане считают его ересью`);
  if (PATH.litanyLimit) {
    const isRare = ["cryomancy", "fulmination", "malediction", "pyromancy", "bloodMagic"].includes(sys.discipline);
    if (sys.action === "full" || sys.action === "reaction" || isRare) {
      loyalNotes.push("⚠️ Литании Санкционирования (стр. 131): силы Полного действия, Реакции и Редких дисциплин этим Путём усиливать нельзя.");
    }
  }

  const curCorVal = Number(actor.system.corruption?.value) || 0;
  if (opts.path === "sigilliteRunes") {
    if (opts.sigilliteLedger !== false) {
      const { engineValue, setEngineValue } = await import("../../loyalists/engine.mjs");
      const runeCost = Math.max(2, (Number(sys.prRequired) || 1) * 2);
      const curPool = engineValue(actor);
      const nextPool = Math.max(0, curPool - runeCost);
      await setEngineValue(actor, nextPool);
      loyalNotes.push(`Рунный Реестр: списано <b>${runeCost}</b> Рун (треб. бPR ${sys.prRequired || 1}×2; остаток: <b>${nextPool}</b>${curPool < runeCost ? " — нехватка Рун!" : ""})`);
    } else {
      loyalNotes.push("Руны Сигиллитов: обычная выученная психосила — Руны Реестра не тратятся.");
    }
    if (curCorVal >= 31) {
      loyalNotes.push(`Нестабильность Шифра (Cor ${curCorVal} ≥ 31): модификатор Прорывов от Рун отключён${rv >= 96 && rv <= 99 ? "; бросок 96–99 → <b>+1 Порча от Провала</b>" : ""}.`);
      if (rv >= 96 && rv <= 99) {
        actorUpdates["system.corruption.value"] = (actorUpdates["system.corruption.value"] ?? curCorVal) + 1;
      }
    }
  }

  const astralFatigue = /Астральн(ая Телепатия|ый Слушатель)|Astral (Telepathy|Listener)/i.test(item.name);
  const astralDistort = /Астральн(ая Телепатия|ый Слушатель)|Astral (Telepathy|Listener)|Толкование Снов|Dream Deciphering/i.test(item.name);
  let { success, deg } = evalTest(rv, threshold, { ...testOpts(actor, fatKey), unnatural: unKey ? unnaturalRating(actor, unKey) : 0 });
  if (opts.eldar && effMode === "safe") {
    success = true;
    deg = Math.max(1, Math.ceil(mPR / 2));
  }
  const allRolls = focusRoll ? [roll, focusRoll] : [roll];

  if (isLoyal) {
    const disc = sys.discipline || "";
    const sub = sys.subtype || "";
    const isDivine = ["slaanesh", "nurgle", "tzeentch", "toadSlaanesh", "toadNurgle", "toadTzeentch"].includes(disc);
    if (isDivine) {
      const cr = await new Roll("1d5").evaluate(); allRolls.push(cr);
      actorUpdates["system.corruption.value"] = (actorUpdates["system.corruption.value"] ?? curCorVal) + cr.total;
      loyalNotes.push(`<b>Запретная Божественная дисциплина:</b> тяжкое Прегрешение и <b>+${cr.total} Порчи от Провала</b> (1d5).`);
    } else if (disc === "sorcery" || disc === "toadSorcery") {
      if (success) {
        actorUpdates["system.corruption.value"] = (actorUpdates["system.corruption.value"] ?? curCorVal) + 1;
        loyalNotes.push("<b>Колдовство (только Радикалы):</b> +1 Порча от Провала за успешную манифестацию (пуритане карают как ересь).");
      } else {
        loyalNotes.push("<b>Колдовство:</b> доступно только Радикалам (пуритане карают как ересь).");
      }
    } else if (disc === "daemonology") {
      if (/Пагубн|Malefic/i.test(sub)) {
        let addC = 0;
        if (curCorVal <= 29) { const cr = await new Roll("1d5").evaluate(); allRolls.push(cr); addC = cr.total; }
        else if (curCorVal <= 59) addC = 1;
        if (addC) actorUpdates["system.corruption.value"] = (actorUpdates["system.corruption.value"] ?? curCorVal) + addC;
        loyalNotes.push(`<b>Пагубная Демонология (только Радикалы):</b>${addC ? ` <b>+${addC} Порчи от Провала</b>` : ""} (+1 за час поддержания).`);
      } else if (curCorVal >= 30) {
        loyalNotes.push(`<b>Чистая Демонология (Cor ${curCorVal} ≥ 30):</b> обжигает псайкера по правилам корбука (стр. 309).`);
      }
    } else if (disc === "bloodMagic") {
      const gs = actor.system.geneSeed || {};
      const isIX = /Кровав\w*\s+Ангел|Blood\s+Angel|Сангвин|\bIX\b/i.test(
        `${gs.chapter || ""} ${gs.legion || ""} ${gs.cultureChapter || ""} ${gs.cultureLegion || ""} ${actor.system.chapter || ""} ${actor.system.legion || ""} ${actor.system.archetype || ""}`
      );
      if (isIX) {
        loyalNotes.push("Сангвинария (IX Легион): без Порчи при использовании крови врагов в бою (−10 соц. тесты с пуританами при раскрытии).");
      } else if (success) {
        actorUpdates["system.corruption.value"] = (actorUpdates["system.corruption.value"] ?? curCorVal) + 1;
        loyalNotes.push("<b>Магия Крови (приравнена к Колдовству):</b> только Радикалам; <b>+1 Порча от Провала</b>.");
      }
    }
  }

  if (astralFatigue) {
    const { addFatigue } = await import("../../combat/fatigue.mjs");
    await addFatigue(actor, 1);
    loyalNotes.push("Астропатия: <b>+1 Усталость</b>; важное послание (решает ГМ) — тест T+0, провал → <b>1d5 временного урона к W</b> (1/сутки покоя; при 96–00 или 5+ Провалах −1 W навсегда).");
  }
  if (astralDistort) {
    if (astroDistObj) loyalNotes.push(`Дальность: ${esc(astroDistObj.label)} (доставка: ${esc(astroDistObj.time)}).`);
    if (success && deg >= 3) {
      loyalNotes.push("Искажение послания: <b>3+ Успеха — послание доходит чисто!</b>");
    } else if (!success && deg >= 3) {
      const { ASTRO_DISTORTION } = await import("../../constants/psyker.mjs");
      const d = ASTRO_DISTORTION.at(-1);
      loyalNotes.push(`Искажение послания (<b>3+ Провала — авто-Крик 10+</b>): <b>${esc(d.name)}.</b> ${d.text}`);
    } else {
      const { ASTRO_DISTORTION } = await import("../../constants/psyker.mjs");
      let formula = "1d8";
      if (!success) {
        const extra = Math.max(0, deg - 1) + astroDistMod;
        formula = extra > 0 ? `1d10 + ${extra}` : (extra < 0 ? `1d10 - ${Math.abs(extra)}` : "1d10");
      } else {
        formula = astroDistMod > 0 ? `1d8 + ${astroDistMod}` : (astroDistMod < 0 ? `1d8 - ${Math.abs(astroDistMod)}` : "1d8");
      }
      const dr = await new Roll(formula).evaluate();
      allRolls.push(dr);
      let resVal = Math.max(1, dr.total);
      if (success && !astroIntObj?.breaksCap) resVal = Math.min(8, resVal);
      const d = ASTRO_DISTORTION.find(x => resVal >= x.min && resVal <= x.max) || ASTRO_DISTORTION.at(-1);
      loyalNotes.push(`Искажение послания (${formula} = ${resVal}): <b>${esc(d.name)}.</b> ${d.text}`);
    }
  }

  let corpusTDmg = 0, corpusAddDeg = 0;
  if (corpusAllowed && success) {
    const tbVal = actor.system.characteristics?.t?.bonus ?? 0;
    corpusAddDeg = tbVal;
    deg += corpusAddDeg;
    const cRoll = await new Roll("1d10").evaluate();
    allRolls.push(cRoll);
    corpusTDmg = cRoll.total;
    const curTDmg = Number(actor.system.charDamage?.t) || 0;
    actorUpdates["system.charDamage.t"] = curTDmg + corpusTDmg;
  } else if (PATH.woundCost) {
    Object.assign(actorUpdates, _computeWoundDamage(actor.system, PATH.woundCost));
  }

  const shootType = sys.shootSubtype || "";
  const isDamaging = Boolean(atk.damage) || ["attack", "psychicShoot", "psychicBlade"].includes(sys.powerType) || !!shootType;
  const fCtx = { pr: damagePR, basePR, currentPR: curPR, deg: success ? deg : 0, dof: success ? 0 : deg, actor };
  if (atk.penF) atk.pen = psyValue(atk.penF, fCtx) ?? atk.pen;
  const atkProps = resolveWeaponPropsList(resolvePsyProps(atk.props, fCtx));
  const wpAuto = aggregateAuto(atkProps);
  const attackerTokenUuid = (actor.token ?? actor.getActiveTokens?.()[0]?.document)?.uuid || "";
  const targetDocs = [...(game.user?.targets ?? [])].map(t => t.document).filter(Boolean);
  let damageSection = "";
  if (success && isDamaging && atk.damage) {
    const dmgBase = psyExpr(atk.damage, fCtx);
    const dmgFormula = dmgBase ? applyDamageDiceMods(dmgBase, wpAuto) : null;
    let hits = 1, hitsNote = "";
    if (shootType === "barrage") { hits = Math.max(1, Math.ceil(deg / 2)); hitsNote = `Психический Обстрел: <b>${hits}</b> попад. (по 1 за нечётный из ${deg} Успехов).`; }
    else if (shootType === "storm") { hits = Math.max(1, deg); hitsNote = `Психический Шторм: <b>${hits}</b> попад. (по 1 за каждый из ${deg} Успехов).`; }
    else if (shootType === "breath") hitsNote = "Психическое Дыхание: попадание по всем целям под шаблоном, кто не прошёл тест A+0.";
    const areaHit = ["blast", "breath"].includes(shootType) || atkProps.some(p => p.key === "blast" || p.key === "spray");
    const locRoll = reverseRoll(rv);
    const baseLoc = areaHit ? "Торс" : (HIT_LOCATIONS.find(l => locRoll >= l.min && locRoll <= l.max)?.label ?? "Торс");
    const locFor = (h) => (hits > 1 && h >= 2) ? "Торс" : baseLoc;
    const hordeHits = (atkProps.find(p => p.key === "blast")?.rating || 0) + (atkProps.some(p => p.key === "flame") ? 1 : 0);
    try {
      if (!dmgFormula) throw new Error(`формула «${atk.damage}» требует выбора (X/?)`);
      const dtLabel = DAMAGE_TYPES[atk.damageType] || atk.damageType;
      const pen = atk.pen;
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
        if (extreme) {
          const ex = await new Roll("1d5").evaluate();
          allRolls.push(ex);
          const crit = getCriticalEffect(atk.damageType, loc, ex.total);
          exLine = `<div class="roll-crit-effect">Экстремальный урон ${ex.total}${crit ? `: ${crit}` : ""}</div>`;
        }
        hitLines.push(`
          <div class="roll-damage-hit">
            <span>${hits > 1 ? `Попадание #${h + 1}` : "Урон"} (${esc(dtLabel)}${atk.sub ? `(${esc(atk.sub)})` : ""}, Проб. ${pen}): <b>${dmgRoll.total}</b></span>
            <button class="wh-apply-dmg-btn" type="button"
              data-damage="${dmgRoll.total}" data-penetration="${pen}"
              data-damage-type="${esc(atk.damageType)}" data-subtype="${esc(atk.sub || "")}" data-hit-location="${esc(loc)}"
              data-weapon-name="${esc(item.name)}" data-attacker="${esc(actor.name)}"
              data-attacker-token="${esc(attackerTokenUuid)}"
              data-felling="${wpAuto.fellingRating}" data-primitive="${wpAuto.primitive ? 1 : 0}"
              data-ignore-shield="${wpAuto.ignoreShield ? 1 : 0}" data-ignore-hand-shield="${wpAuto.ignoreHandShield ? 1 : 0}"
              data-warp-soak="${wpAuto.warpSoak ? 1 : 0}" data-lance="${wpAuto.lance ? 1 : 0}"
              data-power-field="${wpAuto.powerField ? 1 : 0}" data-melta="${wpAuto.melta || wpAuto.meltaShort ? 1 : 0}"
              data-sanctified="${wpAuto.sanctified ? 1 : 0}" data-force="${wpAuto.forcePR ? 1 : 0}"
              data-extreme="${extreme ? 1 : 0}"
              data-devastating="${wpAuto.devastatingRating || 0}" data-horde-hits="${hordeHits}"
              data-change-rating="${wpAuto.changeRating || 0}" data-bane-rating="${wpAuto.baneRating || 0}"
              data-distortion="${wpAuto.distortionRating > 0 ? 1 : 0}"
              data-distortion-rating="${wpAuto.distortionRating || 0}"
              data-blast="${areaHit ? 1 : 0}">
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
      allRolls.push(cdRoll);
      charDamageRollTotal = cdRoll.total;
      const cdAbbr = CHARACTERISTICS[atk.charStat]?.abbr || atk.charStat.toUpperCase();
      charDamageSection = `
        <div class="roll-damage-section">
          <div class="roll-damage-label">Урон в характеристику <b>${esc(cdAbbr)}</b>: <b>${cdRoll.total}</b></div>
          <div class="roll-threshold" style="font-size:0.82em;">Примените к соответствующей характеристике цели (минуя Раны).</div>
        </div>`;
    } catch (e) {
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
             data-char="${esc(opp.char)}" data-mod="${opp.mod || 0}" data-safe="${opp.safe ? 1 : 0}">
             ${rollIcon("spark","#c98bff")}Сопротивление цели: ${esc(oppLabel)}
           </button>
           <div class="roll-threshold" style="font-size:0.8em;">Отметьте цель (или выделите её токен) и нажмите — бросок за цель.</div>
         </div>`
      : `<div class="roll-threshold" style="font-size:0.82em;">Встречный тест не нужен: провал психотеста проваливает встречный (стр. 25).</div>`;
  }

  const eldarPushCycle = (opts.eldar && effMode === "push") ? Math.max(1, basePR) : 0;
  let sustainLine = "";
  if (success && sys.sustainable) {
    if (!sys.isSustained) {
      const minor = /Малые/i.test(sys.subtype || "");
      const baseCyc = Number(sys.cycle) || 0;
      const cyc = eldarPushCycle > 0
        ? (baseCyc > 0 ? Math.min(baseCyc, eldarPushCycle) : eldarPushCycle)
        : baseCyc;
      const freeUsed = actor.items.filter(i => i.type === "psychicPower" && i.system.isSustained
        && i.system.cycleFree && !/Малые/i.test(i.system.subtype || "")).length;
      const freeMax = Math.ceil((actor.system.characteristics?.int?.bonus ?? 0) / 2);
      const runeFateFree = opts.path === "runeFate" && opts.runeFateFree !== false;
      const cycleFree = runeFateFree || (cyc > 0 && ePR >= cyc && (minor || freeUsed < freeMax));
      await item.update({
        "system.isSustained": true,
        "system.cycleFree": cycleFree,
        "system.manifestedEPR": ePR,
        "system.manifestedBPR": basePR,
        "system.manifestedDoS": deg
      });
      const sustainCostNow = cycleFree ? 0 : (sys.sustainCost ?? 1);
      const nextCurPR = curPR - sustainCostNow;
      const negWarn = (opts.eldar && nextCurPR < 0)
        ? ` · <span style="color:#ff8a7a;"><b>тPR ${nextCurPR} &lt; 0: 1 непоглощаемый E/ход до 0 Ран!</b></span>`
        : "";
      sustainLine = `<div class="roll-threshold" style="font-size:0.85em;">${rollIcon("spark","#c98bff")}Поддерживается${runeFateFree
        ? " <b>бесплатно (0 PR)</b> — Руна Судьбы (на 1 манифестацию)"
        : cycleFree
          ? ` <b>бесплатно</b> — Цикл (${cyc}${eldarPushCycle && !baseCyc ? ", Древнее Мастерство" : ""})${minor ? ", Малая" : `, ${freeUsed + 1}/${freeMax} по ½I.b`}`
          : ` — тPR −${sys.sustainCost ?? 1}${cyc > 0 ? ` (Цикл ${cyc}: ${ePR < cyc ? `нужен эPR ${cyc}+` : `лимит ½I.b = ${freeMax} занят`})` : ""}`}${negWarn}. Снять — в листе или HUD.</div>`;
    } else {
      await item.update({
        "system.manifestedEPR": ePR,
        "system.manifestedBPR": basePR,
        "system.manifestedDoS": deg
      });
    }
  }

  let phenomena = false;
  const isDouble = (rv % 11 === 0) || rv === 100;
  if (PATH.phenOnly66) {
    phenomena = (effMode === "normal") && success && rv === 66;
  } else if (PATH.phenOnly66_99) {
    phenomena = (effMode === "normal") && (rv === 66 || rv === 99);
  } else if (PATH.phenOnly88_99) {
    phenomena = (effMode === "normal") && (rv === 88 || rv === 99);
  } else if (PATH.phenOnly99) {
    phenomena = rv === 99;
  } else if (opts.eldar) {
    if (effMode === "safe") {
      phenomena = false;
    } else if (effMode === "normal") {
      phenomena = eldarNormalPhenomena(rv, success);
    } else {
      phenomena = true;
      loyalNotes.push(`Усиленное Древнее Мастерство: гарантированный Феномен; сила получает <b>Цикл (${actor.system.psyker?.rating || 1})</b>`);
    }
  } else if (MODE.phenomena === "always") {
    phenomena = true;
  } else if (MODE.phenomena === "double") {
    phenomena = (success && isDouble) || rv === 99;
  }

  const failK = toadFailK();
  if (!phenomena && failK && !success && effMode !== "safe" && !opts.eldar && !PATH.phenOnly66) {
    const fr = await new Roll("1d100").evaluate();
    allRolls.push(fr);
    const need = Math.max(1, 100 - failK * fullEPR);
    phenomena = fr.total >= need;
    toadNotes.push(`Феномен при провале (k=${failK}): 1d100 = ${fr.total}, нужно ${need}+ → ${phenomena ? "<b>Феномен</b>" : "нет"}`);
  }

  let phenSection = "";
  let perilTriggered = false;
  if (phenomena) {
    let phenRoll = await new Roll(`1d100 + ${phenMod}`).evaluate();
    allRolls.push(phenRoll);
    let favNote = "";
    if (tpfx.twoPhen) {
      const alt = await new Roll(`1d100 + ${phenMod}`).evaluate();
      allRolls.push(alt);
      favNote = `Favoured by the Warp: броски ${phenRoll.total} и ${alt.total} — выбран меньший.`;
      if (alt.total < phenRoll.total) phenRoll = alt;
    }
    const phenVal = phenRoll.total;
    const phen = getPhenomenon(phenVal, fullEPR);
    const TIER = ["", "эPR 1–7", "эPR 8–14", "эPR 15+"];
    const prevLine = (e) => (e.toad && e.prev?.length)
      ? `<div class="psy-phen-text" style="font-size:.85em;opacity:.8">Нижние ступени: ${e.prev.map((t, i) => `<b>${TIER[i + 1]}:</b> ${t}`).join(" ")}</div>` : "";
    const anomalyLine = (e) => (e.toad && e.anomaly)
      ? `<div class="psy-phen-text" style="font-style:italic;opacity:.85">Аномалия${e.anomalyForced ? " (эPR 15+ — остаётся всегда)" : " (если Феномен повторится на том же месте)"}: ${e.anomaly}</div>` : "";
    if (phen.toad && phen.anomaly && game.scenes?.current && game.user?.isGM) {
      try {
        const sc = game.scenes.current;
        const v = readVeil(sc);
        const list = Array.isArray(v.anomalies) ? v.anomalies : [];
        const hit = list.find(a => a.label === phen.label);
        if (hit) hit.count = (hit.count || 1) + 1;
        else list.unshift({ label: phen.label, text: phen.anomaly, forced: !!phen.anomalyForced, count: 1, time: Date.now() });
        v.anomalies = list.slice(0, 25);
        writeVeil(sc, v).catch(err => console.warn("warhammer-dbc | psy veil anomaly write:", err));
      } catch (err) {
        console.warn("warhammer-dbc | psy veil anomaly:", err);
      }
    }
    phenSection = `
      <div class="psy-phenomenon">
        <div class="psy-phen-header">⚠️ Психический Феномен (бросок ${phenVal}${phenMod !== 0 ? `, мод ${phenMod >= 0 ? "+" : ""}${phenMod}` : ""})</div>
        <div class="psy-phen-name">${phen.label}${phen.toad ? ` <span style="font-size:.8em;opacity:.75">· ${TIER[phen.tier]}</span>` : ""}</div>
        <div class="psy-phen-text">${phen.text}</div>
        ${prevLine(phen)}
        ${anomalyLine(phen)}
        ${favNote ? `<div class="psy-phen-text" style="font-style:italic;opacity:.85">${favNote}</div>` : ""}
        ${(NAT.ignoresOwnPhenomena && !phen.peril) ? `<div class="psy-phen-text" style="font-style:italic;opacity:.85">Демонический дар: негативные эффекты собственного Феномена на псайкера не действуют (стр. 289).</div>` : ""}
      </div>`;

    if (phen.peril) {
      perilTriggered = true;
      let pathPerils = PATH.perilsMod || 0;
      if (opts.path === "sigilliteRunes" && curCorVal >= 31) pathPerils = 0;
      let combinedReduce = (tpfx.perilsMod || 0) + pathPerils;
      if (PATH.perilsCap && combinedReduce < PATH.perilsCap) combinedReduce = PATH.perilsCap;
      const perilMod = (toadPhenOn() ? phenMod : 0) + combinedReduce;
      const perilRoll = await new Roll(perilMod ? `1d100 + ${perilMod}` : "1d100").evaluate();
      allRolls.push(perilRoll);
      const peril = getPeril(perilRoll.total, fullEPR);
      phenSection += `
        <div class="psy-peril">
          <div class="psy-peril-header">💀 ВАРП-ПРОРЫВ! (бросок ${perilRoll.total}${perilMod ? `, мод ${perilMod >= 0 ? "+" : ""}${perilMod}` : ""})</div>
          <div class="psy-peril-name">${peril.label}${peril.toad ? ` <span style="font-size:.8em;opacity:.75">· ${TIER[peril.tier]}</span>` : ""}</div>
          <div class="psy-peril-text">${peril.text}</div>
          ${prevLine(peril)}
          ${actor.system.alignment === "loyalist" ? `<div class="psy-peril-text" style="opacity:.8"><i>Книга Трона:</i> надзиратель в поле зрения может Реакцией атаковать псайкера как Беспомощную цель.</div>` : ""}
        </div>`;
    }
  } else if (effMode === "safe") {
    phenSection = `<div class="roll-threshold" style="font-size:0.85em;">Безопасный режим — Феномены не вызываются.</div>`;
  } else {
    phenSection = `<div class="roll-threshold" style="font-size:0.85em;color:var(--cog-phos, #6ee7b7);">Феномен не вызван.</div>`;
  }

  // Варп-Шок / Псайкер-Друкхари / Воля Цегораха (взаимоисключающие ветви — без двойного штрафа Друкхари!).
  const isChaosCaster = NAT.isChaos || actor.system.alignment === "heretic";
  const isHarlequinCorImmune = actor.system.race === "harlequin"
    || psyActorItems(actor).some(i => i?.type === "trait" && /Will of Cegorach|Воля Цегораха/i.test(String(i.name || "")));
  let warpShockSection = "";
  if (phenomena && isHarlequinCorImmune) {
    warpShockSection = `<div class="roll-threshold" style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);">Воля Цегораха (Арлекин): иммунитет к Порче от Варп-Шока (Cor остаётся 0).</div>`;
  } else if (phenomena && actor.system.race === "drukhari") {
    const painCost = perilTriggered ? drukhariPain.perilPainCost : drukhariPain.phenPainCost;
    warpShockSection = `<div class="psy-warpshock">💜 Псайкер-Друкхари (${perilTriggered ? "Варп-Прорыв" : "Феномен"}): потратьте <b>${painCost} Очк. Боли</b> или получите <b>+${painCost} Порчи</b> (Ответвления #71).</div>`;
    if (NAT.isChaos) {
      warpShockSection += `<div class="roll-threshold" style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);">Демонический дар игнорирует негативные эффекты собственных Феноменов (но не Прорывов).</div>`;
    }
  } else if (phenomena && !isChaosCaster) {
    let corrAmt = 1;
    if (perilTriggered) {
      const corrRoll = await new Roll("1d5").evaluate();
      allRolls.push(corrRoll);
      corrAmt = corrRoll.total;
    }
    const curCorr = actorUpdates["system.corruption.value"] ?? (actor.system.corruption?.value || 0);
    actorUpdates["system.corruption.value"] = curCorr + corrAmt;
    warpShockSection = `<div class="psy-warpshock">🌀 Варп-Шок: <b>+${corrAmt} Порчи</b>${perilTriggered ? " (1d5 — за Прорыв)" : ""}. Не-Хаоситы в радиусе PR×5 м от Прорыва: тест W+0 или +1 Порчи.</div>`;
  } else if (phenomena && NAT.isChaos) {
    warpShockSection = `<div class="roll-threshold" style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);">Демонический дар игнорирует негативные эффекты собственных Феноменов (но не Прорывов).</div>`;
  }

  let conversionLine = "";
  if (corpusBlockNote) {
    conversionLine = `<div class="roll-threshold" style="font-size:0.85em;color:#ffb84d;">⚠️ ${corpusBlockNote}</div>`;
  } else if (corpusTDmg > 0) {
    conversionLine = `<div class="roll-threshold" style="font-size:0.85em;color:#ff7a6b;">${rollIcon("blood","#ff6b6b")}Телесная Конверсия: <b>+${corpusAddDeg} Успехов</b> ценой <b>${corpusTDmg}</b> урона в T (1d10).</div>`;
  } else if (PATH.woundCost) {
    conversionLine = `<div class="roll-threshold" style="font-size:0.85em;color:#ff7a6b;">${rollIcon("blood","#ff6b6b")}Телесная Конверсия: −${PATH.woundCost} Раны.</div>`;
  }

  if (Object.keys(actorUpdates).length) await actor.update(actorUpdates);

  const rollMode = chatMode();
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    flags: {
      "warhammer-dbc": {
        targets: targetDocs.map(t => t.uuid),
        psyCast: {
          itemId: item.id,
          actorUuid: actor.uuid || "",
          pr: ePR,
          damagePR,
          basePR,
          deg: success ? deg : 0
        }
      }
    },
    content: `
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
      </div>`,
    rolls: allRolls,
    sound: CONFIG.sounds.dice
  }, rollMode));
}

export function rollPsyniscience(sheet) {
  const def = SKILLS_DEF.psyniscience;
  const sk = sheet.actor.system.skills?.psyniscience;
  sheet._rollSkill(def?.label ?? "Пси-чутьё", sk?.total ?? -20, def?.char ?? "per");
}

export async function rollPsyWpTest(sheet, label, note) {
  const wp = sheet.actor.system.characteristics.wp?.total ?? 0;
  const pr = sheet.actor.system.psyker?.currentRating ?? 0;
  const fat = sheet._getFatiguePenalty("wp");
  const eff = wp + 5 * pr + fat;
  const roll = await new Roll("1d100").evaluate();
  const rv = roll.total;
  const _t = evalTest(rv, eff, testOpts(sheet.actor, "wp"));
  const success = _t.success;
  const deg = _t.deg;
  const rollMode = chatMode();
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: sheet.actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${label}</div>
        <div class="roll-threshold">WP: <b>${wp}</b> + 5×PR(${pr})${fat ? ` 😓 ${fat}` : ""} → Порог: <b>${eff}</b></div>
        <div class="roll-dice">Бросок: <b>${rv}</b></div>
        <div class="roll-outcome">
          ${success
            ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}</span>`
            : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span>`}
        </div>
        <div class="roll-threshold" style="font-size:0.85em;color:var(--cog-phos-dim, #9fc2b0);">${note}</div>
      </div>`,
    rolls: [roll],
    sound: CONFIG.sounds.dice
  }, rollMode));
}
