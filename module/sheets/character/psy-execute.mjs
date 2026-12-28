import { modifier as aet } from "../../constants/necrons/runtime.mjs";
// module/sheets/character/psy-execute.mjs
// Выполнение психотеста, поддержание, Псинаука и тесты W+PR×5.
// Феномены/Прорывы вынесены в psy-execute-phenomena.mjs, сборка урона/карточки — в psy-execute-card.mjs.

import { evaluatePsyEffects } from "../../combat/psy-effects.mjs";
import { recordPsyMemoryCast } from "../../combat/psy-matrices.mjs";
import { evaluateActorWarpZones } from "../../regions/tactical-regions.mjs";
import { isActorPariah } from "../../automation/combat/chat-actions/psy-defense.mjs";
import { toadBprOn } from "../../helpers/toad-rules.mjs";
import { PSY_NATURES, PSY_PATHS } from "../../constants/psyker.mjs";
import { isImperialLoyalist } from "../../constants/races.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { SKILLS_DEF } from "../../constants/skills.mjs";
import { evalTest, testOpts, unnaturalRating } from "../../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { _computeWoundDamage } from "./shared.mjs";
import { computePsyManifestPlan, computeSigilliteRuneCastCost, validateRunePowerWay, checkEldarNonSeerOverload } from "./psy-rules.mjs";
import { resolveLoyalAndAstralEffects, resolvePsyPhenomenaAndWarpShock } from "./psy-execute-phenomena.mjs";
import { buildPsyDamageAndEffectsSections, renderPsyCastCardHtml } from "./psy-execute-card.mjs";

export async function executePsychotest(sheet, item, opts) {
  const actor = sheet.actor;
  if(aet(actor,"mute") || aet(actor,"noPush") && opts.mode==="push" || aet(actor,"noFettered") && opts.mode==="safe")return ui.notifications.warn("Ноктилит блокирует выбранный режим психосилы.");
  const sys = item.system;
  const psy = actor.system.psyker || {};
  const nature = opts.eldar ? "ancientMastery" : (psy.class || "bound");
  const NAT0 = PSY_NATURES[nature] || PSY_NATURES.bound;
  const PATH0 = PSY_PATHS[opts.path] || PSY_PATHS[""];

  if (actor.system?.implantBlocksPsy || isActorPariah(actor)) {
    const pariahOnly = isActorPariah(actor) && !actor.system?.implantBlocksPsy && !actor.system?.implantPariah;
    ui.notifications.error(pariahOnly
      ? "Манифестация невозможна: Пария (Неприкасаемый) полностью лишён психического дара."
      : "Манифестация невозможна: установленный имплант (Ментальная Цитадель / Нуль-Паразит) или природа Парии полностью блокирует психосилы.");
    return;
  }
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

  // Единый предварительный план для проверки Нуль-поля ДО траты зарядов/Психофокуса.
  const plan = computePsyManifestPlan(actor, item, opts, {
    getFatiguePenalty: (k) => sheet._getFatiguePenalty(k),
    rolledPushBonus,
    extraTestMod: 0
  });

  const { NAT, PATH, MODE, tpfx, psyMatrices, cast, fatKey, prMod, mPR, pushBonus, pushPart, splitOn,
    variant, variantMod, nativeSoilBonus, nativeSoilNote, astroDistObj, astroIntObj,
    astroTestMod, astroDistMod, powerMod, fatigueMod, eldarCorPen, drukhariPain, aeldariDisc } = plan;

  const effMode = plan.effMode;
  if (psyMatrices?.safeOnly && effMode !== "safe") {
    ui.notifications.warn("Матрица Безопасного Пути позволяет манифестацию ТОЛЬКО в Безопасном режиме.");
    return;
  }
  if (psyMatrices?.blockFrenzyCast && Boolean(actor.system?.conditions?.frenzied || actor.system?.conditions?.frenzy)) {
    ui.notifications.warn("Матрица Безопасного Пути запрещает манифестацию в состоянии Ярости.");
    return;
  }
  let ePR = plan.fullEPR;
  let phenMod = plan.phenMod;
  const eldarOverload = opts.eldar ? checkEldarNonSeerOverload(actor, sys.prRequired || 1) : { active: false, phenomenaMod: 0, perilMax: 100, note: "" };
  if (eldarOverload.active) {
    phenMod += eldarOverload.phenomenaMod;
  }

  // Книга Трона Revised (стр. 171): Продавливание Нуль-поля (Push + эPR > Порог) — ДО расхода зарядов и бросков!
  const warpZone = evaluateActorWarpZones(actor);
  const inNullField = !!actor.system.conditions?.nullField || warpZone.nullField;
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

  // Проверка Телесной Конверсии: недоступна Астартес, демонам и одержимым (стр. 291).
  // Матрица Тантал открывает Телесную Конверсию Астартес/Одержимым/Демонхостам (1d10 и ½▲ СУ), а обычным кастерам снижает урон до 1d5.
  let corpusAllowed = !!PATH0.corpusConversion;
  let corpusBlockNote = "";
  let tantalusHalfDeg = false;
  if (corpusAllowed) {
    const raceK = actor.system.race || "";
    const isPossessedOrHost = actor.items.some(i => i.type === "trait" && /Possessed|Одержим|Daemonhost|Демонхост/i.test(i.name || ""));
    const isPureDaemon = (actor.type === "daemon" || actor.type === "demonPrince") && !isPossessedOrHost;
    const isDaemonOrAstartes = raceK === "astartes" || actor.type === "daemon" || actor.type === "demonPrince"
      || actor.items.some(i => i.type === "trait" && /Daemonic|Демон|Possessed|Одержим|Daemonhost|Демонхост|Black Carapace/i.test(i.name || ""));
    if (isDaemonOrAstartes) {
      if (psyMatrices?.tantalusActive && !isPureDaemon) {
        tantalusHalfDeg = true;
      } else {
        corpusAllowed = false;
        corpusBlockNote = "Телесная Конверсия недоступна Астартес, демонам и одержимым — эффект Пути не применён.";
        ui.notifications.warn(corpusBlockNote);
      }
    }
  }

  // Психофокус (обычный или Best.Q от Рун Сигиллитов): отдельный тест W+0 (свободное действие, 1/ход).
  let focusMod = 0, focusNote = "", focusRoll = null;
  if (PATH.focusTest) {
    const wpv = actor.system.characteristics.wp?.total ?? 0;
    const wpFat = sheet._getFatiguePenalty("wp");
    const fThr = wpv + wpFat;
    focusRoll = await new Roll("1d100").evaluate();
    const fv = focusRoll.total;
    const ft = evalTest(fv, fThr, testOpts(actor, "wp"));
    const isBestFocus = Boolean(PATH.bestFocus);
    if (isBestFocus) {
      if (ft.critSuccess) focusMod = 20;
      else if (ft.success) focusMod = 15;
      else focusMod = 0;
    } else {
      if (ft.critSuccess) focusMod = 15;
      else if (ft.success) focusMod = 10;
      else if (ft.critFail) focusMod = -10;
    }
    const fWord = ft.critSuccess ? "крит. успех" : ft.success ? "успех" : ft.critFail ? (isBestFocus ? "крит. провал (Best.Q: штраф −10 игнорирован)" : "крит. провал") : "провал";
    const fCls = focusMod > 0 ? "roll-success" : (focusMod < 0 ? "roll-failure" : "");
    const fTitle = isBestFocus ? "Best.Q Психофокус" : "Психофокус";
    focusNote = `<div class="roll-defense-note">${rollIcon("spark","#c98bff")}${fTitle} (W ${fThr}): бросок <b>${fv}</b> → <span class="${fCls}">${fWord}${focusMod ? `, ${focusMod > 0 ? "+" : ""}${focusMod}` : ", без бонуса"}</span> к психотесту. <i>(свободное действие, 1/ход, в свой Ход)</i></div>`;
  }

  // Liber Noctis: заряд Теней Колдуна Нострамо (+5 к манифестации / −10 к Феноменам).
  const shadowCh = await import("../../nightlords/elite-consoles.mjs")
    .then(m => m.takeShadowCharge(actor))
    .catch(() => ({ test: 0, phen: 0, note: "" }));

  // Книга Трона: снимаем накопленный пси-заряд Элитного Двигателя (и сохраняем для автовозврата Рунного Удара при провале).
  const loyalEngMod = await import("../../loyalists/engine.mjs").catch(() => null);
  const takenLoyalCharge = loyalEngMod
    ? await loyalEngMod.takeLoyalEngineCharge(actor, "psy").catch(() => null)
    : null;

  let runeNote = runeCheck.note || "";
  if (plan.runeDowngraded) {
    runeNote = `${runeNote ? `${runeNote} · ` : ""}Руна: Усиленный режим недоступен — использован Обычный.`;
  }

  const charVal = cast.val;
  const charAbbr = cast.abbr;
  const basePR = Number(psy.rating) || 0;
  const curPR = Number(psy.currentRating) || 0;
  const sustainedPowers = actor.items.filter(i => i.type === "psychicPower" && i.system.isSustained);
  phenMod += sustainedPowers.length ? 10 : 0;

  let sustainedPsyPhenMod = 0;
  const sustainedPowerIds = new Set();
  const sustainedPowerNames = new Set();
  for (const sp of sustainedPowers) {
    if ((sp.system?.effects?.targetScope || "self") === "enemies") continue;
    if (sp.id) sustainedPowerIds.add(sp.id);
    if (sp.name) sustainedPowerNames.add(String(sp.name).trim().toLowerCase());
    const spEv = evaluatePsyEffects(sp, {
      pr: Number(sp.system.manifestedEPR) || curPR || basePR,
      basePR, currentPR: curPR,
      deg: Number(sp.system.manifestedDoS) || 1,
      actor
    });
    if (spEv.phenomenaMod) sustainedPsyPhenMod += spEv.phenomenaMod;
  }
  for (const ef of (actor.effects || [])) {
    if (!ef || ef.disabled || ef.isSuppressed) continue;
    const pe = ef.flags?.["warhammer-dbc"]?.psyEffect;
    if (!pe?.phenomenaMod) continue;
    const dupById = pe.powerId && sustainedPowerIds.has(pe.powerId);
    const dupByName = pe.powerName && sustainedPowerNames.has(String(pe.powerName).trim().toLowerCase());
    if (dupById || dupByName) continue;
    sustainedPsyPhenMod += Number(pe.phenomenaMod) || 0;
  }
  if (sustainedPsyPhenMod) {
    phenMod += sustainedPsyPhenMod;
    tpfx.notes.push(`Психосилы: ${sustainedPsyPhenMod >= 0 ? "+" : ""}${sustainedPsyPhenMod} к Феноменам`);
  }
  phenMod += shadowCh.phen;
  if (drukhariPain.active) phenMod += drukhariPain.phenBonus;
  const warpZonePhenDelta = warpZone.active ? (warpZone.perilsBonus + warpZone.veilShift * 5) : 0;
  if (warpZonePhenDelta) phenMod += warpZonePhenDelta;

  const pathLabel = PATH.label || "";
  const pathTestMod = plan.pathBaseTestMod + focusMod;
  const actorUpdates = {};

  const toadNotes = [];
  if (toadBprOn() && (psy.rating || 0) > 0) {
    phenMod += 2 * psy.rating;
    toadNotes.push(`+${2 * psy.rating} к Феноменам (2×бPR)`);
  }

  // Пересчёт split / eprTest от актуального ePR (после возможного Нуль-поля) + добавка focusMod/shadowCh.test.
  const fullEPR = ePR;
  const effPushPart = Math.max(0, Math.min(pushPart, ePR));
  const effSplit = splitOn ? Math.max(0, Math.min(opts.split || 0, ePR - effPushPart, ePR - 1)) : 0;
  const eprTest = splitOn ? (10 * effSplit + 5 * effPushPart) : (5 * ePR);
  ePR -= effSplit;
  if (splitOn && (effSplit || effPushPart)) {
    toadNotes.push(`эPR ${fullEPR}: ${effSplit} в тест (+${10 * effSplit})${effPushPart ? `, Усиление ${effPushPart} (+${5 * effPushPart})` : ""}, ${ePR} в эффект`);
  }
  const threshold = (nullEprDelta ? (plan.threshold - plan.eprTest + eprTest) : plan.threshold) + focusMod + shadowCh.test + aet(actor,"psy");

  const clampPR = (v) => (v > 0 ? Math.max(1, Math.min(ePR, v)) : ePR);
  const damagePR = clampPR(opts.damagePR || 0);
  const rangePR = clampPR(opts.rangePR || 0);
  const aspectsDiffer = damagePR !== ePR || rangePR !== ePR;

  let roll = await new Roll("1d100").evaluate();
  let orpheusRoll = null;
  if (psyMatrices?.orpheusAdv) {
    orpheusRoll = await new Roll("1d100").evaluate();
    if (orpheusRoll.total < roll.total) [roll, orpheusRoll] = [orpheusRoll, roll];
  }
  const rv = roll.total;
  const unKey = cast.key === "cor" ? null : (cast.key === "psyniscience" ? "per" : fatKey);

  const loyalNotes = [];
  if (orpheusRoll) loyalNotes.push(`Матрица Орфей (Преимущество): броски <b>${roll.total}</b> и ${orpheusRoll.total} (выбран лучший).`);
  for (const mn of (psyMatrices?.notes || [])) loyalNotes.push(esc(mn));
  for (const pn of (plan.ctPsyDef?.notes || [])) loyalNotes.push(esc(pn));
  if (eldarCorPen) loyalNotes.push(`Порча Аэльдари: штраф <b>${eldarCorPen}</b> к Древнему Мастерству (−Cor.b×10)`);
  if (drukhariPain.active) loyalNotes.push(`Псайкер-Друкхари (${drukhariPain.painPoints} Боли): <b>+${drukhariPain.manifestBonus}</b> к манифестации, <b>+${drukhariPain.phenBonus}</b> к Феноменам`);
  for (const dn of aeldariDisc.notes) loyalNotes.push(esc(dn));
  if (opts.eldar && curPR < 0) loyalNotes.push(`<b>тPR &lt; 0 (${curPR}):</b> 1 непоглощаемый E/ход до 0 Ран (Древнее Мастерство)`);
  if (nullPushedNote) loyalNotes.push(nullPushedNote);
  if (warpZone.active) {
    const zNames = warpZone.zones.map(z => z.name).join(", ");
    const zParts = [];
    if (warpZone.veilShift) zParts.push(`Завеса ${warpZone.veilShift > 0 ? `+${warpZone.veilShift}` : warpZone.veilShift}`);
    if (warpZone.perilsBonus) zParts.push(`+${warpZone.perilsBonus} к Прорывам`);
    if (warpZonePhenDelta) zParts.push(`итого ${warpZonePhenDelta > 0 ? `+${warpZonePhenDelta}` : warpZonePhenDelta} к Феноменам`);
    if (warpZone.nullField) zParts.push("Нуль-поле");
    loyalNotes.push(`Варп-зона (${esc(zNames)}): ${zParts.join(" · ") || "локальная аномалия"}.`);
  }
  if (nativeSoilNote) loyalNotes.push(nativeSoilNote);
  const isLoyal = isImperialLoyalist(actor);
  if (shadowCh.note) loyalNotes.push(shadowCh.note);
  if (isLoyal && PATH.loyalSin) loyalNotes.push(`<b>Путь «${esc(PATH.label)}» — Прегрешение</b> независимо от Добродетели; пуритане считают его ересью`);
  if (PATH.litanyLimit) {
    const isRare = ["cryomancy", "fulmination", "malediction", "pyromancy", "bloodMagic"].includes(sys.discipline);
    if (sys.action === "full" || sys.action === "reaction" || isRare) {
      loyalNotes.push("⚠️ Литании Санкционирования (стр. 131): силы Полного действия, Реакции и Редких дисциплин этим Путём усиливать нельзя.");
    }
  }

  if (opts.path === "sigilliteRunes" && !sys.sigilliteRune) {
    ui.notifications?.warn?.("Путь Силы «Руны Сигиллитов» доступен исключительно для психосил, купленных как Руна.");
    opts = { ...opts, path: "" };
  }
  const curCorVal = Number(actor.system.corruption?.value) || 0;
  const corAcc = { failure: 0 };
  if (opts.path === "sigilliteRunes") {
    for (const sn of (plan.sigSub?.notes || [])) loyalNotes.push(esc(sn));
    const { SIGILLITE_ENGINE_ID, engineValue, setEngineValue } = loyalEngMod || await import("../../loyalists/engine.mjs");
    const costInfo = computeSigilliteRuneCastCost(actor, sys, { preparedRune: Boolean(opts.sigillitePrepared) });
    const runeCost = costInfo.finalCost;
    const curPool = engineValue(actor, SIGILLITE_ENGINE_ID);
    const nextPool = Math.max(0, curPool - runeCost);
    await setEngineValue(actor, nextPool, SIGILLITE_ENGINE_ID);
    const prepDetail = costInfo.appliedPrepared
      ? `; Заготовленная Руна: ${costInfo.baseCost} − I.b ${costInfo.ib} = ${runeCost}`
      : "";
    loyalNotes.push(
      `Руны Сигиллитов: списано <b>${runeCost}</b> Рун `
      + `(треб. бPR ${costInfo.reqPR}×2${prepDetail}; остаток: <b>${nextPool}</b>`
      + `${curPool < runeCost ? " — нехватка Рун!" : ""})`
    );
  }

  let { success, deg } = evalTest(rv, threshold, { ...testOpts(actor, fatKey), unnatural: unKey ? unnaturalRating(actor, unKey) : 0 });
  if (psyMatrices?.infiniteCycleSafe && effMode === "safe") {
    success = true;
    deg = Math.max(1, mPR);
  } else if (opts.eldar && effMode === "safe") {
    success = true;
    deg = Math.max(1, Math.ceil(mPR / 2));
  }
  if(!success && actor.flags?.["warhammer-dbc"]?.aeternumEffects?.some(e=>e.zoneNoctilith))await (await import("../../necrons/passives.mjs")).failedPsy(actor);
  if (!success && takenLoyalCharge?.sigilliteRuneStrike && loyalEngMod?.refundSigilliteRuneStrike) {
    const ref = await loyalEngMod.refundSigilliteRuneStrike(actor, takenLoyalCharge);
    if (ref) {
      loyalNotes.push(
        `Рунный Удар (провал манифестации): автовозврат <b>+${ref.refunded}</b> Рун `
        + `(I.b ${ref.ib}; запас: <b>${ref.before} → ${ref.after}/${ref.max}</b>).`
      );
    }
  }
  const allRolls = [roll, ...(orpheusRoll ? [orpheusRoll] : []), ...(focusRoll ? [focusRoll] : [])];

  allRolls.push(...await resolveLoyalAndAstralEffects({
    actor, item, sys, isLoyal, curCorVal, success, deg,
    astroDistObj, astroIntObj, astroDistMod, actorUpdates, corAcc, loyalNotes
  }));

  let corpusTDmg = 0, corpusAddDeg = 0, corpusDiceLabel = "1d10";
  if (corpusAllowed && success) {
    const tbVal = actor.system.characteristics?.t?.bonus ?? 0;
    corpusAddDeg = tantalusHalfDeg ? Math.ceil(tbVal / 2) : tbVal;
    deg += corpusAddDeg;
    corpusDiceLabel = (psyMatrices?.tantalusActive && !tantalusHalfDeg) ? "1d5" : "1d10";
    const cRoll = await new Roll(corpusDiceLabel).evaluate();
    allRolls.push(cRoll);
    corpusTDmg = cRoll.total;
    actorUpdates["system.charDamage.t"] = (Number(actor.system.charDamage?.t) || 0) + corpusTDmg;
  } else if (PATH.woundCost) {
    Object.assign(actorUpdates, _computeWoundDamage(actor.system, PATH.woundCost));
  }

  const targetDocs = [...(game.user?.targets ?? [])].map(t => t.document).filter(Boolean);
  const sections = await buildPsyDamageAndEffectsSections({
    actor, item, sys, opts, success, deg, rv, threshold,
    ePR, damagePR, basePR, curPR
  });
  allRolls.push(...sections.extraRolls);

  // Поддержание силы
  const eldarPushCycle = (opts.eldar && effMode === "push") ? Math.max(1, basePR) : 0;
  let sustainLine = "";
  if (success && sys.sustainable && !aet(actor,"breakSustain")) {
    if (!sys.isSustained) {
      const minor = /Малые/i.test(sys.subtype || "");
      const baseCyc = Number(sys.cycle) || 0;
      const cyc = eldarPushCycle > 0
        ? (baseCyc > 0 ? Math.min(baseCyc, eldarPushCycle) : eldarPushCycle)
        : baseCyc;
      const freeUsed = actor.items.filter(i => i.type === "psychicPower" && i.system.isSustained
        && i.system.cycleFree && !/Малые/i.test(i.system.subtype || "")).length;
      const freeMax = opts.eldar
        ? (actor.system.characteristics?.wp?.bonus ?? 0)
        : Math.ceil((actor.system.characteristics?.int?.bonus ?? 0) / 2);
      const freeCapLabel = opts.eldar ? "W.b" : "½I.b";
      const runeFateFree = opts.path === "runeFate" && opts.runeFateFree !== false;
      const runeBattleSustainReduce = (opts.path === "runeBattle") ? Math.abs(Number(psyMatrices?.runeBattleSustainDelta) || 0) : 0;
      const effSustainCost = Math.max(0, (Number(sys.sustainCost ?? 1)) - runeBattleSustainReduce);
      const cycleFree = runeFateFree || (cyc > 0 && ePR >= cyc && (minor || freeUsed < freeMax)) || (runeBattleSustainReduce > 0 && effSustainCost === 0);
      await item.update({
        "system.isSustained": true, "system.cycleFree": cycleFree,
        "flags.warhammer-dbc.sustainDiscount": runeBattleSustainReduce,
        "system.manifestedEPR": ePR, "system.manifestedBPR": basePR, "system.manifestedDoS": deg
      });
      const sustainCostNow = cycleFree ? 0 : effSustainCost;
      const nextCurPR = curPR - sustainCostNow;
      const negWarn = (opts.eldar && nextCurPR < 0)
        ? ` · <span style="color:#ff8a7a;"><b>тPR ${nextCurPR} &lt; 0: 1 непоглощаемый E/ход до 0 Ран!</b></span>`
        : "";
      sustainLine = `<div class="roll-threshold" style="font-size:0.85em;">${rollIcon("spark","#c98bff")}Поддерживается${runeFateFree
        ? " <b>бесплатно (0 PR)</b> — Руна Судьбы (на 1 манифестацию)"
        : (runeBattleSustainReduce > 0 && effSustainCost === 0)
          ? " <b>бесплатно (0 PR)</b> — Матрица Руны Битвы"
          : cycleFree
            ? ` <b>бесплатно</b> — Цикл (${cyc}${eldarPushCycle && !baseCyc ? ", Древнее Мастерство" : ""})${minor ? ", Малая" : `, ${freeUsed + 1}/${freeMax} по ${freeCapLabel}`}`
            : ` — тPR −${effSustainCost}${runeBattleSustainReduce > 0 ? " (Матрица Руны Битвы)" : ""}${cyc > 0 ? ` (Цикл ${cyc}: ${ePR < cyc ? `нужен эPR ${cyc}+` : `лимит ${freeCapLabel} = ${freeMax} занят`})` : ""}`}${negWarn}. Снять — в листе или HUD.</div>`;
    } else {
      await item.update({
        "system.manifestedEPR": ePR, "system.manifestedBPR": basePR, "system.manifestedDoS": deg
      });
    }
  }

  const phenRes = await resolvePsyPhenomenaAndWarpShock({
    actor, opts, NAT, PATH, MODE, tpfx, effMode, rv, success,
    fullEPR, phenMod, curCorVal, drukhariPain, actorUpdates, loyalNotes, toadNotes,
    takenLoyalCharge, eldarOverload
  });
  allRolls.push(...phenRes.extraRolls);

  let conversionLine = "";
  if (corpusBlockNote) {
    conversionLine = `<div class="roll-threshold" style="font-size:0.85em;color:#ffb84d;">⚠️ ${esc(corpusBlockNote)}</div>`;
  } else if (corpusTDmg > 0) {
    conversionLine = `<div class="roll-threshold" style="font-size:0.85em;color:#ff7a6b;">${rollIcon("blood","#ff6b6b")}Телесная Конверсия: <b>+${corpusAddDeg} Успехов</b> ценой <b>${corpusTDmg}</b> урона в T (${corpusDiceLabel}${psyMatrices?.tantalusActive ? ", Матрица Тантал" : ""}).</div>`;
  } else if (PATH.woundCost) {
    conversionLine = `<div class="roll-threshold" style="font-size:0.85em;color:#ff7a6b;">${rollIcon("blood","#ff6b6b")}Телесная Конверсия: −${PATH.woundCost} Раны.</div>`;
  }

  if (tpfx?.loyalForcePhen) actorUpdates["flags.warhammer-dbc.loyalTactics.horns.choice"] = "spent";
  if (tpfx?.loyalPsyNext) actorUpdates["flags.warhammer-dbc.loyalTactics.sacrifice.cast"] = true;
  if (Object.keys(actorUpdates).length) await actor.update(actorUpdates);
  if (psyMatrices?.hasPathMemory) {
    await recordPsyMemoryCast(actor, item.id);
  }
  if (corAcc.failure > 0) {
    const baseCorNow = Number(actor.system.corruption?.value) || 0;
    await actor.update({ "system.corruption.value": baseCorNow + corAcc.failure }, { whFailureCor: true });
  }

  const casterTokenUuid = (actor.token ?? actor.getActiveTokens?.()[0]?.document)?.uuid || "";
  const psyPropsRaw = String(sys.attack?.propsText || sys.profiles?.[0]?.propsText || sys.special || "");
  const blastMatch = psyPropsRaw.match(/blast\s*\(\s*([^)]+)\s*\)/i);
  const sprayMatch = /spray|конус|огнем[её]т|flame/iu.test(psyPropsRaw);
  let psyTemplateSpec = null;
  if (success && (blastMatch || sprayMatch || sys.effects?.targetScope === "aoe")) {
    let blastMeters = 0;
    if (blastMatch) {
      const expr = blastMatch[1].trim();
      const num = Number(expr);
      if (Number.isFinite(num) && num > 0) blastMeters = num;
      else if (/pr/i.test(expr)) {
        const mult = Number(expr.match(/(\d+(?:\.\d+)?)\s*\*\s*pr|pr\s*\*\s*(\d+(?:\.\d+)?)/i)?.[1] || expr.match(/pr\s*\*\s*(\d+(?:\.\d+)?)/i)?.[1] || 1);
        blastMeters = Math.max(1, Math.round(ePR * (Number.isFinite(mult) ? mult : 1)));
      }
    }
    if (sprayMatch && !blastMeters) {
      const len = Math.max(10, Math.min(60, Number(sys.range) || (ePR * 5) || 20));
      psyTemplateSpec = {
        kind: "psychic_cone", shapeType: "cone", lengthMeters: len, radiusMeters: len, angleDeg: 30,
        label: `${item.name} (Конус ${len} м)`, color: "#b57aff", allowDodge: true, dodgeMod: 0, flame: /flame/i.test(psyPropsRaw), blastRating: 0
      };
    } else if (blastMeters > 0 || sys.effects?.targetScope === "aoe") {
      const r = blastMeters > 0 ? blastMeters : Math.max(2, ePR);
      psyTemplateSpec = {
        kind: "psychic_blast", shapeType: "circle", radiusMeters: r, lengthMeters: 0, angleDeg: 0,
        label: `${item.name} (Пси-Взрыв ${r} м)`, color: "#a270ff", allowDodge: true, dodgeMod: 0, flame: /flame/i.test(psyPropsRaw), blastRating: r
      };
    }
  }

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    flags: {
      "warhammer-dbc": {
        targets: targetDocs.map(t => t.uuid),
        psyCast: { itemId: item.id, discipline: sys.discipline || "", actorUuid: actor.uuid || "", tokenUuid: casterTokenUuid, pr: ePR, damagePR, basePR, deg: success ? deg : 0 },
        ...(psyTemplateSpec ? { templateSpec: psyTemplateSpec } : {})
      }
    },
    content: renderPsyCastCardHtml({
      item, sys, opts, NAT, MODE, PATH, pathLabel, tpfx,
      prMod, mPR, ePR, pushBonus, aspectsDiffer, isDamaging: sections.isDamaging, damagePR, rangePR,
      charAbbr, charVal, splitOn, eprTest, pathTestMod, nativeSoilBonus, astroTestMod,
      powerMod, variant, variantMod, fatigueMod, shadowCh, eldarCorPen, aeldariDisc,
      drukhariPain, threshold, toadNotes, runeNote, loyalNotes, focusNote,
      psyChipsSection: sections.psyChipsSection, effMode, rv, success, deg,
      psyActionsSection: sections.psyActionsSection, conversionLine,
      damageSection: sections.damageSection, charDamageSection: sections.charDamageSection,
      attackPropsSection: sections.attackPropsSection, opposedSection: sections.opposedSection,
      sustainLine, phenSection: phenRes.phenSection, warpShockSection: phenRes.warpShockSection
    }),
    rolls: allRolls,
    sound: CONFIG.sounds.dice
  }, chatMode()));

  try {
    globalThis.Hooks?.callAll?.("warhammer-dbc.combatVfx", {
      kind: "warp",
      casterTokenUuid,
      casterId: actor.id,
      casterUuid: actor.uuid || "",
      targetTokenUuid: targetDocs[0]?.uuid || "",
      phenomena: Boolean(phenRes.phenomena || phenRes.perilTriggered),
      withTracer: Boolean(success && sections.isDamaging && targetDocs.length)
    });
  } catch { /* non-blocking VFX hook */ }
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
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: sheet.actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${esc(label)}</div>
        <div class="roll-threshold">WP: <b>${wp}</b> + 5×PR(${pr})${fat ? ` 😓 ${fat}` : ""} → Порог: <b>${eff}</b></div>
        <div class="roll-dice">Бросок: <b>${rv}</b></div>
        <div class="roll-outcome">
          ${success
            ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}</span>`
            : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span>`}
        </div>
        <div class="roll-threshold" style="font-size:0.85em;color:var(--cog-phos-dim, #9fc2b0);">${esc(note)}</div>
      </div>`,
    rolls: [roll],
    sound: CONFIG.sounds.dice
  }, chatMode()));
}
