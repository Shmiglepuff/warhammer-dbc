// module/automation/combat/chat-actions/fear.mjs
import { isLobotomizedKataphron, servitorWillBonus } from "../../../mechanicum/servitor-passives.mjs";
import { supernaturalSource } from "../../../elite/beast-context.mjs";
// Аура Страха: извлечение рейтинга Страха, карточка запроса и чистый расчёт теста Страха и Шока.

import {
  MODULE_ID,
  clamp,
  esc,
  formatSigned,
  findItemsBySlugOrPattern,
  hasItemBySlugOrPattern,
  extractTraitRating,
  evaluateDice,
  postChatCard
} from "../../core/utils.mjs";
import { resolveFrenzyState } from "../../core/actor-access.mjs";
import {
  evalD100Test,
  degWord,
  failWord,
  unnaturalForChar,
  critFailThreshold
} from "../../core/rules-math.mjs";
import { getCommandModifiers } from "../../../combat/command.mjs";
import { evaluateFatiguePenalty } from "../reaction-tracker.mjs";

const FEAR_RATINGS = Object.freeze({
  1: { label: "Страх 1", normal: 0, important: 10, infamy: 20 },
  2: { label: "Страх 2", normal: -10, important: 0, infamy: 40 },
  3: { label: "Страх 3", normal: -20, important: -10, infamy: 60 },
  4: { label: "Страх 4", normal: -30, important: -20, infamy: 80 }
});

const SHOCK_TABLE = Object.freeze([
  { min: 1, max: 20, text: "Ошеломлён: в следующий Ход только одно Полудействие." },
  { min: 21, max: 40, text: "Дрожь ужаса: −10 на все тесты (кроме T), пока не оправится от Шока." },
  { min: 41, max: 60, text: "Ошарашен, пятится: −10 на все тесты (кроме T), не может приближаться к источнику Страха." },
  { min: 61, max: 80, text: "Замер от ужаса: не может действовать, пока не оправится; −10 на все тесты до конца сцены." },
  { min: 81, max: 100, text: "Паника: убегает от источника Страха как можно быстрее (иначе −20 на все тесты)." },
  { min: 101, max: 120, text: "Теряет сознание на 1d5 Раундов; очнувшись, −10 на все тесты (кроме T)." },
  { min: 121, max: 140, text: "Маниакальная ярость: атакует ближайшую цель (друг или враг), пока не оправится." },
  { min: 141, max: 160, text: "Падает и беспомощно воет 1d5+1 Раундов; далее −20 на все тесты до конца сцены." },
  { min: 161, max: 170, text: "Кататония на 1d5 часов." },
  { min: 171, max: 9999, text: "Острый сердечный приступ: тест T+0 или смерть (успех — кататония на 1d5 часов)." }
]);

/** Извлечь рейтинг Страха актора (1..4, либо 0 при `fallback = 0`) из system.fearRating или черты Fear (X). */
export function extractActorFearRating(actor, fallback = 1) {
  const sysVal = Number(actor?.system?.fearRating) || 0;
  let itemVal = 0;
  for (const it of findItemsBySlugOrPattern(actor, { slug: "fear", pattern: /^(?:Fear|Страх)(?![\p{L}\p{N}_])/iu, types: ["trait", "ability"] })) {
    const r = Number(it.system?.effects?.fearRating) || extractTraitRating(it, 0);
    itemVal = Math.max(itemVal, r);
  }
  const best = Math.max(sysVal, itemVal);
  if (best > 0) return clamp(best, 1, 4);
  const fb = Number(fallback);
  if (!Number.isFinite(fb) || fb <= 0) return 0;
  return clamp(fb, 1, 4);
}

/** Чистый расчёт теста Страха (и Шока при провале) по правилам DoomBC. */
export async function resolveFearTest(actor, {
  sourceActor = null,
  supernatural = supernaturalSource(sourceActor),
  ignoreFromBeyond = false,
  fearRating = 1,
  sourceName = "Источник Страха",
  isImportant = null,
  extraMod = 0,
  rollFn = null,
  shockRollFn = null,
  silent = false
} = {}) {
  const ratingNum = clamp(Number(fearRating) || 1, 1, 4);
  const rDef = FEAR_RATINGS[ratingNum] || FEAR_RATINGS[1];
  const sys = actor?.system || {};
  const infamy = Number(sys.characteristics?.inf?.total ?? sys.characteristics?.inf?.value ?? 0) || 0;
  const important = isImportant !== null
    ? Boolean(isImportant)
    : Boolean(
      actor?.hasPlayerOwner
      || (!sys.minorNpc && (actor?.type === "demonPrince" || infamy >= 20))
    );

  const rawWp = Number(sys.characteristics?.wp?.total ?? sys.characteristics?.wp?.value ?? 0) || 0;
  const myFear = extractActorFearRating(actor, 0);

  let cmdMods = null;
  try {
    if (actor && globalThis.game?.settings) {
      cmdMods = getCommandModifiers(actor, { kind: "morale", supernatural });
    }
  } catch {
    cmdMods = null;
  }

  const wp = (cmdMods?.presence?.willpower && Number(cmdMods.presence.commanderW) > rawWp)
    ? Number(cmdMods.presence.commanderW)
    : rawWp;
  const cmdBonus = Number(cmdMods?.moraleBonus) || 0;

  const isFrenzied = resolveFrenzyState(actor);
  const paFearless = Boolean(sys.powerArmour?.fearless);
  const diseaseFearless = Boolean(sys.expandedDiseaseMods?.fearless);
  const sysImmuneFear = Boolean(sys.immuneFear);
  const traitImmuneFear = hasItemBySlugOrPattern(actor, {
    pattern: ignoreFromBeyond
      ? /^(?:Stuff of Nightmares|Дары Цегораха|The Reborn|Fearless|Бесстрашн|Существо из Кошмаров)/i
      : /^(?:From Beyond|Stuff of Nightmares|Дары Цегораха|The Reborn|Fearless|Бесстрашн|Существо из Кошмаров|Из-За Грани|Не От Мира Сего)/i,
    types: ["trait", "talent", "ability"]
  });

  let autoPass = false;
  let autoPassReason = "";
  if (isLobotomizedKataphron(actor)) {
    autoPass = true;
    autoPassReason = "Полная лоботомия Катафрона · иммунитет к Страху и Шоку";
  } else if (isFrenzied) {
    autoPass = true;
    autoPassReason = "Иммунитет к Страху (Ярость / Frenzy)";
  } else if (paFearless) {
    autoPass = true;
    autoPassReason = "Иммунитет к Страху (Силовая броня / Бесстрашие)";
  } else if (diseaseFearless || sysImmuneFear || traitImmuneFear) {
    autoPass = true;
    autoPassReason = "Иммунитет к Страху (черта/талант/эффект)";
  } else if (cmdMods?.moraleAutoPass) {
    autoPass = true;
    autoPassReason = cmdMods.beastMaster && !supernatural ? "Мастер Зверей · земной источник" : "Командование: В Самое Пекло (авто-успех Морали)";
  } else if (myFear >= ratingNum) {
    autoPass = true;
    autoPassReason = `Собственный рейтинг Страха (${myFear} ≥ ${ratingNum})`;
  } else if (important && infamy >= rDef.infamy) {
    autoPass = true;
    autoPassReason = `Infamy (${infamy} ≥ ${rDef.infamy})`;
  }

  // Модификаторы Страха от фракций/состояний (Повелители Ночи, Книга Трона, Силовая броня, Ментальный Подпор)
  let factionFearMod = servitorWillBonus(actor);
  const factionFearNotes = factionFearMod ? ["Профильный Боец под командованием техножреца +20"] : [];
  let consumedMentalCharge = false;
  if (actor) {
    try {
      const [{ nightFearMods }, { loyalFearMods }, { insanityFearBonus }, { martyrBonus }, { powerArmourFearMods }, { peekLoyalEngineCharge, takeLoyalEngineCharge }] = await Promise.all([
        import("../../../nightlords/boot.mjs"),
        import("../../../loyalists/boot.mjs"),
        import("../../../loyalists/corruption.mjs"),
        import("../../../loyalists/fate.mjs"),
        import("../../../combat/power-armour.mjs"),
        import("../../../loyalists/engine.mjs")
      ]);
      const autoList = [
        ...(nightFearMods?.(actor) || []),
        ...(loyalFearMods?.(actor) || []),
        ...(powerArmourFearMods?.(actor) || [])
      ].filter(m => m && m.auto && Number(m.mod));
      for (const m of autoList) {
        const mv = Number(m.mod) || 0;
        factionFearMod += mv;
        factionFearNotes.push(`${m.label} ${formatSigned(mv)}`);
      }
      const ch = peekLoyalEngineCharge?.(actor);
      if (ch?.mentalDef) {
        const mv = Number(ch.mentalDef) || 0;
        factionFearMod += mv;
        factionFearNotes.push(`${ch.mentalDefName || "Ментальный Подпор"} ${formatSigned(mv)}${ch.mentalDefReroll ? " (+ переброс)" : ""}`);
        if (!autoPass) {
          consumedMentalCharge = true;
          await takeLoyalEngineCharge(actor, "mentalDef").catch(() => {});
        }
      }
      const insB = Number(insanityFearBonus?.(actor)) || 0;
      if (insB) {
        factionFearMod += insB;
        factionFearNotes.push(`Безумие закаляет ${formatSigned(insB)}`);
      }
      if (martyrBonus?.(actor)) {
        factionFearMod += 10;
        factionFearNotes.push("Пример Мученика +10");
      }
    } catch { /* безопасно вне полного контекста Foundry */ }
  }
  void consumedMentalCharge;

  const fat = evaluateFatiguePenalty(actor, "wp");
  const ratingMod = important ? rDef.important : rDef.normal;
  const threshold = wp + ratingMod + (Number(extraMod) || 0) + cmdBonus + factionFearMod + fat.penalty;

  // При autoPass НЕ бросаем фантомный 1d100 (избегаем ложных 3D-кубов и лишних бросков).
  let dice = null;
  let test = null;
  const rolls = [];
  if (!autoPass) {
    dice = await evaluateDice("1d100", { rollFn });
    test = evalD100Test(dice.total, threshold, {
      unnatural: unnaturalForChar(actor, "wp"),
      critFailAt: critFailThreshold(actor, "wp")
    });
    if (dice.roll) rolls.push(dice.roll);
  }
  const success = autoPass || Boolean(test?.success);
  const dof = success ? 0 : (test?.deg || 0);

  let shockRoll = null;
  let shockTotal = null;
  let shockText = "";
  if (!success) {
    const sDice = await evaluateDice("1d100", { rollFn: shockRollFn || rollFn });
    if (sDice.roll) rolls.push(sDice.roll);
    shockRoll = sDice.total;
    shockTotal = shockRoll + 10 * (dof - 1) - (important ? infamy : 0);
    if (shockTotal <= 0) {
      shockText = "Шок предотвращён благодаря Infamy!";
    } else {
      const entry = SHOCK_TABLE.find(row => shockTotal >= row.min && shockTotal <= row.max);
      shockText = entry?.text || "—";
    }
  }

  const mentalTraumaRisk = !success && dof >= 5;

  if (!silent && actor) {
    const extraSrc = [
      cmdBonus ? `Командование ${formatSigned(cmdBonus)}` : "",
      ...factionFearNotes,
      fat.penalty ? `Усталость ${formatSigned(fat.penalty)}` : ""
    ].filter(Boolean).join(", ");
    const lines = [
      `Источник: <b>${esc(sourceName)}</b> (${esc(rDef.label)}) · Порог WP: <b>${esc(threshold)}</b>${extraSrc ? ` (${esc(extraSrc)})` : ""}`,
      autoPass
        ? `<span class="roll-success">Автоматический успех — ${esc(autoPassReason)}</span>`
        : `Бросок 1d100: <b>${esc(dice?.total)}</b> — ${success
          ? `<span class="roll-success">Выдержал Страх (${esc(test.deg)} ${esc(degWord(test.deg))})</span>`
          : `<span class="roll-failure">Провал Страха (${esc(dof)} ${esc(failWord(dof))})</span>`}`
    ];
    if (!success) {
      lines.push(`Шок (${esc(shockRoll)}${dof > 1 ? ` + ${esc(10 * (dof - 1))}` : ""}${important && infamy ? ` − ${esc(infamy)}` : ""} = <b>${esc(shockTotal)}</b>): ${esc(shockText)}`);
    }
    if (mentalTraumaRisk) {
      lines.push(`<span class="roll-failure">5+ степеней провала — в конце сцены требуется тест Ментальной Травмы!</span>`);
    }
    await postChatCard({
      actor,
      title: `Тест Страха (${ratingNum}) — ${actor.name}`,
      lines,
      rolls,
      cls: "wda-fear-result-card"
    });
  }

  return {
    autoPass,
    autoPassReason,
    success,
    roll: dice ? dice.total : null,
    threshold,
    dof,
    shockRoll,
    shockTotal,
    shockText,
    mentalTraumaRisk
  };
}

/**
 * Опубликовать карточку запроса теста Страха (Fear Aura Request) с 1-клик кнопкой для целей/выделенных токенов.
 */
export async function requestFearTestCard(sourceActor, opts = {}) {
  const fearRating = clamp(
    Number(opts.fearRating ?? extractActorFearRating(sourceActor, 1)) || 1,
    1,
    4
  );
  const rDef = FEAR_RATINGS[fearRating] || FEAR_RATINGS[1];
  const sourceName = String(opts.sourceName || sourceActor?.name || "Ужасающее существо");
  const sourceId = String(sourceActor?.id || "");

  const btnHtml = `<button type="button" class="wda-btn wda-fear-roll-btn"
    data-fear-rating="${esc(fearRating)}" data-cast-id="${esc(opts.castId || "")}"
    data-source-name="${esc(sourceName)}" data-supernatural="${(opts.supernatural ?? supernaturalSource(sourceActor)) ? "1" : "0"}"
    data-source-id="${esc(sourceId)}"><i class="fa-solid fa-skull" aria-hidden="true"></i> Пройти тест Страха (${esc(fearRating)})</button>`;

  const lines = [
    `Рейтинг: <b>${esc(rDef.label)}</b> · Важный: <b>W${esc(formatSigned(rDef.important))}</b> (авто-успех Infamy ${esc(rDef.infamy)}+) · Обычный: <b>W${esc(formatSigned(rDef.normal))}</b>`,
    `Отметьте или выделите токены целей и нажмите кнопку ниже:`,
    `<div class="wda-btn-row">${btnHtml}</div>`
  ];

  const message = await postChatCard({
    actor: sourceActor || null,
    alias: sourceName,
    title: `Аура Страха (${fearRating}) — ${sourceName}`,
    lines,
    cls: "wda-fear-request-card",
    flags: {
      [MODULE_ID]: {
        fearRequest: { fearRating, sourceName, sourceId }
      }
    }
  });

  return { fearRating, sourceName, message };
}
