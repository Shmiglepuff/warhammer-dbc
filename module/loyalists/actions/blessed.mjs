// module/loyalists/actions/blessed.mjs
// Автоматизация кнопок элитного архетипа «Благословлённый».
import { esc } from "../../helpers/html.mjs";
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../../helpers/fatigue.mjs";
import { SYS } from "../shared.mjs";
import {
  DialogV2, applyUnsoakableDamage, canEditActor, charBonus, charTotal, corOf,
  firstTargetActor, hasTalent, healWoundsAndBleed, postEngineCard, rollD100
} from "./shared.mjs";

export async function actBlessedHalo(actor, engine, spend) {
  if (corOf(actor) >= 11) {
    globalThis.ui?.notifications?.warn?.("При Порче 11+ черты Благословлённого заморожены до Очищения.");
    return { blocked: "corruption" };
  }
  const next = !Boolean(actor.getFlag?.(SYS, "blessedHaloActive"));
  await actor.setFlag(SYS, "blessedHaloActive", next);
  const radius = Math.max(1, charBonus(actor, "wp")) * 3;
  const hasPurity = hasTalent(actor, /Aura\s+of\s+Purity|Аура\s+Чистоты/i);
  await postEngineCard(actor, engine, spend.name, next ? [
    `<b>Ореол Святости сияет</b> (радиус <b>${radius} м</b> и в КП):`,
    `• Союзники получают <b>+10</b> против Страха, Одержимости и Порчи${hasPurity ? " (плюс <b>Аура Чистоты</b>: получаемая Порча вдвое меньше)" : ""}.`,
    `• Демоны, одержимые и псайкеры с Cor 20+ в зоне получают <b>−10 ко всем тестам</b>.`
  ] : [
    `Ореол Святости приглушён.`
  ], { footer: esc(engine.trait) });
  return { active: next, radius };
}

export async function actBlessedBeatification(actor, engine, spend, opts = {}) {
  const stage = Number(actor.system?.sainthood) || 0;
  const stageNames = ["Нет", "Почитаемый", "Беатифицированный", "Живой Святой"];
  const miracles = Number(actor.system?.saintMiracles) || 0;
  const curInf = charTotal(actor, "inf");
  const curInfBase = Number(actor.system?.characteristics?.inf?.base) || 0;
  const usedSession = Boolean(actor.getFlag?.(SYS, "blessedSessionInf"));

  let mode = opts.mode || "";
  if (!mode && DialogV2()) {
    const res = await DialogV2().wait({
      window: { title: "Путь к Беатификации", icon: "fa-solid fa-sun" },
      classes: ["warhammer-dbc"], rejectClose: false,
      content: `<div class="loy-dlg">
        <p>Ступень святости: <b>${stageNames[stage] || "Нет"}</b> · Чудес при свидетелях: <b>${miracles}</b> (+5 от Благословлённого).<br/>
        Текущее Влияние (Inf): <b>${curInf}</b> (лимит роста от Чудес: 75). Бонус сессии (+1 Inf): <b>${usedSession ? "уже получен" : "доступен"}</b>.</p>
      </div>`,
      buttons: [
        { action: "miracle", label: "Засчитать Чудо (+1 Inf / +1 Чудо)", icon: "fa-solid fa-sparkles", default: true },
        { action: "sin", label: "Прегрешение (−2 Inf)", icon: "fa-solid fa-scale-unbalanced" },
        ...(usedSession ? [{ action: "resetSession", label: "Новая сессия", icon: "fa-solid fa-rotate" }] : []),
        { action: "cancel", label: "Отмена" }
      ]
    });
    if (!res || res === "cancel") return { cancelled: true };
    mode = res;
  }
  if (mode === "resetSession") {
    await actor.unsetFlag(SYS, "blessedSessionInf");
    await postEngineCard(actor, engine, spend.name, ["Счётчик сессионного Чуда (+1 Inf) сброшен."], { footer: esc(engine.trait) });
    return { mode: "resetSession" };
  }
  if (mode === "sin") {
    const nextBase = Math.max(0, curInfBase - 2);
    await actor.update({ "system.characteristics.inf.base": nextBase });
    await postEngineCard(actor, engine, "Бремя Святости — Прегрешение", [
      `Базовое Влияние снижено за Прегрешение: <b>${curInfBase} → ${nextBase}</b> (−2 Inf).`
    ], { footer: esc(engine.trait) });
    return { mode: "sin", infBase: nextBase };
  }
  if (corOf(actor) >= 11) {
    globalThis.ui?.notifications?.warn?.("При Порче 11+ путь к Беатификации заморожен до Очищения.");
    return { blocked: "corruption" };
  }
  const nextMiracles = miracles + 1;
  const upd = { "system.saintMiracles": nextMiracles };
  const lines = [`Засчитано Чудо при свидетелях: <b>${miracles} → ${nextMiracles}</b> (+5 бонус Благословлённого).`];
  let gainedInf = false;
  if (!usedSession && curInf < 75) {
    upd["system.characteristics.inf.base"] = curInfBase + 1;
    const DocCls = globalThis.foundry?.abstract?.Document;
    if (DocCls && actor instanceof DocCls) upd[`flags.${SYS}.blessedSessionInf`] = true;
    else await actor.setFlag(SYS, "blessedSessionInf", true);
    gainedInf = true;
    lines.push(`Влияние (Inf) возросло за Чудо в смертельной угрозе: <b>${curInf} → ${curInf + 1}</b> (1/сессию, до Inf 75).`);
  } else if (usedSession) {
    lines.push(`Сессионный бонус +1 Inf уже был получен в этой сессии.`);
  } else {
    lines.push(`Влияние уже ≥ 75 — дальнейший рост через Путь Беатификации завершён.`);
  }
  await actor.update(upd);
  await postEngineCard(actor, engine, spend.name, lines, { footer: esc(engine.trait) });
  return { mode: "miracle", miracles: nextMiracles, gainedInf };
}

export async function actBlessedGrace(actor, engine, spend, opts = {}, helpers = {}) {
  if (corOf(actor) >= 11) {
    globalThis.ui?.notifications?.warn?.("При Порче 11+ черты Благословлённого заморожены до Очищения.");
    return { blocked: "corruption" };
  }
  if (actor.system?.conditions?.nullField) {
    globalThis.ui?.notifications?.warn?.("В нуль-поле или ауре Парии Очки Веры заблокированы.");
    return { blocked: "nullField" };
  }
  const curFaith = helpers.getValue ? helpers.getValue() : (Number(actor.system?.faithPoints?.value) || 0);
  if (curFaith < 1) {
    globalThis.ui?.notifications?.warn?.("Недостаточно Очков Веры (нужно 1).");
    return { blocked: "noFaith" };
  }
  const wpB = Math.max(1, charBonus(actor, "wp"));
  const tgt = opts.targetActor ? { actor: opts.targetActor } : firstTargetActor();
  const hasHands = hasTalent(actor, /Hands\s+of\s+Healing|Целящие\s+Руки/i);

  let mode = opts.mode || "";
  let mod = Number(opts.mod) || 0;
  let targetWp = tgt ? charTotal(tgt.actor, "wp") : (Number(opts.targetWp) || 35);
  if (!mode && DialogV2()) {
    const res = await DialogV2().wait({
      window: { title: "Прикосновение Благодати (−1 Очко Веры)", icon: "fa-solid fa-hand-sparkles" },
      classes: ["warhammer-dbc"], rejectClose: false,
      content: `<div class="loy-dlg">
        <p>Очки Веры: <b>${curFaith} / ${helpers.getMax ? helpers.getMax() : 3}</b>. Цель: <b>${tgt ? esc(tgt.actor.name) : `${esc(actor.name)} (себя / ручная W)`}</b>.</p>
        <p>• <b>Возложение Рук (Полное):</b> исцеляет <b>1d10 + ${wpB}</b> Ран и снимает Кровотечение${hasHands ? " (+ 1 Усталость / яд и болезнь от Целящих Рук)" : ""}.<br/>
        • <b>Слово Изгнания (Полудействие, ${wpB * 5} м):</b> W vs W → <b>1d10 + ${wpB} E (Sanctified)</b> непогл. и отступление / Warp Instability.</p>
        <div class="loy-row"><label>Модификатор W (для Слова Изгнания):</label><input type="number" name="mod" value="0" style="width:70px"/></div>
        <div class="loy-row"><label>W цели (для Слова Изгнания):</label><input type="number" name="twp" value="${targetWp}" style="width:70px"/></div>
      </div>`,
      buttons: [
        { action: "heal", label: "Возложение Рук (−1 Вера)", icon: "fa-solid fa-heart", default: true, callback: () => ({ mode: "heal" }) },
        {
          action: "banish", label: "Слово Изгнания (−1 Вера)", icon: "fa-solid fa-bolt",
          callback: (_e, btn, dlg) => {
            const root = dlg?.element || btn?.form;
            return {
              mode: "banish",
              mod: Number(root?.querySelector?.('[name="mod"]')?.value) || 0,
              twp: Number(root?.querySelector?.('[name="twp"]')?.value) || 35
            };
          }
        },
        { action: "cancel", label: "Отмена" }
      ]
    });
    if (!res || res === "cancel" || !res.mode) return { cancelled: true };
    mode = res.mode;
    if (res.mod !== undefined) mod = res.mod;
    if (res.twp !== undefined) targetWp = res.twp;
  }

  if (helpers.setValue) await helpers.setValue(curFaith - 1);
  else await actor.update({ "system.faithPoints.value": Math.max(0, curFaith - 1) });
  const leftFaith = Math.max(0, curFaith - 1);

  if (mode === "heal") {
    const patient = tgt?.actor || actor;
    const editablePatient = canEditActor(patient);
    const healRoll = await new Roll(`1d10 + ${wpB}`).evaluate();
    const healAmt = Number(healRoll.total) || wpB;
    let lines;
    if (editablePatient) {
      const h = await healWoundsAndBleed(patient, healAmt, { clearFatigue: hasHands ? 1 : 0 });
      lines = [
        `<b>Возложение Рук</b> на <b>${esc(patient.name)}</b>: исцелено <b>+${healAmt}</b> (1d10 + W.b ${wpB}).`,
        `Раны: <b>${h.w} → ${h.nw}</b>${h.crit !== h.nextCrit ? ` · Крит: <b>${h.crit} → ${h.nextCrit}</b>` : ""}${h.hadBleed ? " · <b>Кровотечение остановлено!</b>" : " (останавливает Кровотечение)"}.`
      ];
      if (hasHands) {
        lines.push(`<b>Целящие Руки:</b> ${h.fatInfo ? `Усталость ${h.fatInfo.before} → ${h.fatInfo.after}` : "доп. снимает 1 Усталость"} и исцеляет немагический яд/болезнь.`);
      }
    } else {
      globalThis.ui?.notifications?.warn?.(`Нет прав на изменение листа «${patient.name}» — примените исцеление +${healAmt} вручную (или через ГМа).`);
      lines = [
        `<b>Возложение Рук</b> на <b>${esc(patient.name)}</b>: исцеление <b>+${healAmt}</b> (1d10 + W.b ${wpB}) и остановка Кровотечения — <i>примените на листе цели (нет прав редактирования)</i>.`
      ];
      if (hasHands) {
        lines.push(`<b>Целящие Руки:</b> дополнительно снимает 1 Усталость и исцеляет немагический яд/болезнь.`);
      }
    }
    await postEngineCard(actor, engine, "Прикосновение Благодати — Возложение Рук", lines, {
      rolls: [healRoll],
      footer: `Очки Веры: −1 (осталось ${leftFaith}).`
    });
    return { mode: "heal", healAmt, leftFaith, patient: patient.name, applied: editablePatient };
  }

  const wpThr = charTotal(actor, "wp") + mod + evaluateFatiguePenalty(actor, "wp").penalty;
  const rA = await rollD100();
  const rT = await rollD100();
  const eA = evalTest(rA.total, wpThr, testOpts(actor, "wp"));
  const eT = evalTest(rT.total, targetWp, tgt ? testOpts(tgt.actor, "wp") : {});
  const won = eA.success && (eA.deg >= (eT.success ? eT.deg : -eT.deg));
  const rolls = [rA, rT];
  const lines = [
    `Благословлённый (W ${wpThr}): <b>${rA.total}</b> — ${eA.success ? `<span class="roll-success">Успех (+${eA.deg})</span>` : `<span class="roll-failure">Провал (−${eA.deg})</span>`}.`,
    `Цель${tgt ? ` (${esc(tgt.actor.name)})` : ""} (W ${targetWp}): <b>${rT.total}</b> — ${eT.success ? `Успех (+${eT.deg})` : `Провал (−${eT.deg})`}.`
  ];
  let dmg = 0;
  if (won) {
    const dRoll = await new Roll(`1d10 + ${wpB}`).evaluate();
    rolls.push(dRoll);
    dmg = Number(dRoll.total) || wpB;
    lines.push(`<span class="roll-success"><b>Слово Изгнания сокрушает нечисть!</b></span> Урон: <b>${dmg} E (Sanctified, непогл.)</b>.`);
    if (tgt?.actor && canEditActor(tgt.actor)) {
      const resD = await applyUnsoakableDamage(tgt.actor, dmg);
      if (resD) lines.push(`→ <b>${esc(tgt.actor.name)}</b>: Раны ${resD.prevV}→${resD.value}${resD.critical !== resD.prevC ? `, Крит ${resD.prevC}→${resD.critical}` : ""}.`);
    }
    lines.push(`Цель обязана отступить на полный <b>SPD</b> либо (для демонов) немедленно пройти тест <b>Warp Instability</b>.`);
  } else {
    lines.push(`<span class="roll-failure">Нечисть выдержала Слово Изгнания.</span>`);
  }
  await postEngineCard(actor, engine, "Прикосновение Благодати — Слово Изгнания", lines, {
    rolls,
    footer: `Дальность: ${wpB * 5} м · Очки Веры: −1 (осталось ${leftFaith}).`
  });
  return { mode: "banish", won, dmg, leftFaith };
}
