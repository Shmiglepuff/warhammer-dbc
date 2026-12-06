// module/automation/combat/chat-actions/fear.mjs
// Аура Страха: извлечение рейтинга Страха, карточка запроса и чистый расчёт теста Страха и Шока.

import {
  MODULE_ID,
  clamp,
  esc,
  formatSigned,
  getAutoFlag,
  findItemsBySlugOrPattern,
  hasItemBySlugOrPattern,
  extractTraitRating,
  evaluateDice,
  postChatCard
} from "../../core/utils.mjs";
import { evaluateFatiguePenalty } from "../reaction-tracker.mjs";
import { evalD100Test } from "../turn-automation.mjs";
import { degWord, failWord, unnaturalForChar, critFailThreshold } from "./card-parser.mjs";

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

/** Извлечь рейтинг Страха актора (1..4) из system.fearRating или черты Fear (X). */
export function extractActorFearRating(actor, fallback = 1) {
  const sysVal = Number(actor?.system?.fearRating) || 0;
  let itemVal = 0;
  for (const it of findItemsBySlugOrPattern(actor, { slug: "fear", pattern: /^(?:Fear|Страх)\b/i, types: ["trait", "ability"] })) {
    const r = Number(it.system?.effects?.fearRating) || extractTraitRating(it, 0);
    itemVal = Math.max(itemVal, r);
  }
  const best = Math.max(sysVal, itemVal);
  return clamp(best > 0 ? best : fallback, 1, 4);
}

/** Чистый расчёт теста Страха (и Шока при провале) по правилам DoomBC. */
export async function resolveFearTest(actor, {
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
  const important = isImportant !== null ? Boolean(isImportant) : Boolean(actor?.hasPlayerOwner);

  const wp = Number(actor?.system?.characteristics?.wp?.total ?? actor?.system?.characteristics?.wp?.value ?? 0) || 0;
  const infamy = Number(actor?.system?.characteristics?.inf?.total ?? actor?.system?.characteristics?.inf?.value ?? 0) || 0;
  const myFear = Number(actor?.system?.fearRating) || 0;

  const isFrenzied = Boolean(getAutoFlag(actor, "frenzied")) || Boolean(actor?.system?.conditions?.frenzied);
  const fearImmune = hasItemBySlugOrPattern(actor, {
    pattern: /^(?:From Beyond|Stuff of Nightmares|Дары Цегораха|The Reborn|Fearless|Бесстрашн|Существо из Кошмаров|Из-За Грани)/i,
    types: ["trait", "talent", "ability"]
  }) || isFrenzied;

  let autoPass = false;
  let autoPassReason = "";
  if (fearImmune) {
    autoPass = true;
    autoPassReason = isFrenzied ? "Иммунитет к Страху (Ярость / Frenzy)" : "Иммунитет к Страху (черта/талант)";
  } else if (myFear >= ratingNum) {
    autoPass = true;
    autoPassReason = `Собственный рейтинг Страха (${myFear} ≥ ${ratingNum})`;
  } else if (important && infamy >= rDef.infamy) {
    autoPass = true;
    autoPassReason = `Infamy (${infamy} ≥ ${rDef.infamy})`;
  }

  const fat = evaluateFatiguePenalty(actor, "wp");
  const ratingMod = important ? rDef.important : rDef.normal;
  const threshold = wp + ratingMod + (Number(extraMod) || 0) + fat.penalty;

  const dice = await evaluateDice("1d100", { rollFn });
  const test = evalD100Test(dice.total, threshold, {
    unnatural: unnaturalForChar(actor, "wp"),
    critFailAt: critFailThreshold(actor, "wp")
  });
  const success = autoPass || test.success;
  const dof = success ? 0 : test.deg;
  const rolls = [dice.roll].filter(Boolean);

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
    const lines = [
      `Источник: <b>${esc(sourceName)}</b> (${esc(rDef.label)}) · Порог WP: <b>${esc(threshold)}</b>`,
      autoPass
        ? `<span class="roll-success">Автоматический успех — ${esc(autoPassReason)}</span>`
        : `Бросок 1d100: <b>${esc(dice.total)}</b> — ${success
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
      title: `😱 Тест Страха (${ratingNum}) — ${actor.name}`,
      lines,
      rolls,
      cls: "wda-fear-result-card"
    });
  }

  return {
    autoPass,
    autoPassReason,
    success,
    roll: dice.total,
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
    data-fear-rating="${esc(fearRating)}"
    data-source-name="${esc(sourceName)}"
    data-source-id="${esc(sourceId)}">😱 Пройти тест Страха (${esc(fearRating)})</button>`;

  const lines = [
    `Рейтинг: <b>${esc(rDef.label)}</b> · Важный: <b>W${esc(formatSigned(rDef.important))}</b> (авто-успех Infamy ${esc(rDef.infamy)}+) · Обычный: <b>W${esc(formatSigned(rDef.normal))}</b>`,
    `Отметьте или выделите токены целей и нажмите кнопку ниже:`,
    `<div class="wda-btn-row">${btnHtml}</div>`
  ];

  const message = await postChatCard({
    actor: sourceActor || null,
    alias: sourceName,
    title: `😱 Аура Страха (${fearRating}) — ${sourceName}`,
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
