// module/loyalists/actions/transcendent.mjs
// Автоматизация кнопок элитного архетипа «Астропат-Трансцендент».
import { esc } from "../../helpers/html.mjs";
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../../helpers/fatigue.mjs";
import { addSlowCharDamage, SLOW_CHAR_DAMAGE_FLAG } from "../../helpers/char-damage-recovery.mjs";
import { SYS } from "../shared.mjs";
import {
  DialogV2, actorSkillThreshold, addFatigue, allTargetActors, applyUnsoakableDamage,
  bprOf, buildChargeSlotMerge, canEditActor, charTotal, corOf, firstTargetActor,
  getCombatUse, incCombatUse, itemsOf, postEngineCard, rollD100
} from "./shared.mjs";
import { replaceFlag } from "../../helpers/utils.mjs";

function inspectSoulTarget(targetActor) {
  const items = itemsOf(targetActor);
  const isBlank = Boolean(targetActor.system?.conditions?.nullField)
    || items.some(i => /\bUntouchable\b|\bPariah\b|\bBlank\b|Пария|Пустотн|Сестра Тишины|Бездушн/i.test(String(i.name || "")));
  if (isBlank) {
    return ["<b>Слепое Пятно:</b> цель лишена души (Пария / Бездушный) — Взор Сквозь Пелену не различает её ауру."];
  }
  const cor = corOf(targetActor);
  const pr = Number(targetActor.system?.psyker?.rating) || 0;
  const isPsy = Boolean(targetActor.system?.isPsyker || targetActor.system?.psyker?.isPsyker || pr > 0 || items.some(i => i.type === "psychicPower"));
  const possessed = Boolean(targetActor.system?.possessed || targetActor.system?.conditions?.possessed)
    || items.some(i => /Одержим|Possessed|Daemonhost/i.test(String(i.name || "")));
  const markItems = items.filter(i => /Метка\s+(Кхорна|Нургла|Тзинча|Слаанеш|Хаоса)|Mark\s+of\s+(Khorne|Nurgle|Tzeentch|Slaanesh|Chaos)/i.test(String(i.name || "")));
  const god = String(targetActor.system?.patronGod || targetActor.system?.allegiance || "").trim();
  const markText = markItems.length
    ? markItems.map(i => esc(i.name)).join(", ")
    : (/^(khorne|nurgle|tzeentch|slaanesh)$/i.test(god) && cor >= 20 ? `Преданность: ${esc(god)}` : "не обнаружена");
  return [
    `Порча (Cor 20+): <b>${cor >= 20 ? `Да (${cor})` : `Нет (${cor})`}</b>`,
    `Псайкер: <b>${isPsy ? `Да (бPR ${pr || "?"})` : "Нет"}</b>`,
    `Одержимость: <b>${possessed ? "Обнаружена!" : "Нет"}</b>`,
    `Метка Бога Хаоса: <b>${markText}</b>`
  ];
}

export async function actTranscendentVessel(actor, engine, spend, opts = {}) {
  if (corOf(actor) >= 21) {
    globalThis.ui?.notifications?.warn?.("При Порче 21+ черты Астропата-Трансцендента гаснут.");
    return { blocked: "corruption" };
  }
  const used = getCombatUse(actor, "transcendent_vessel");
  const confirmed = opts.confirm === true;
  if (!confirmed && DialogV2()) {
    const res = await DialogV2().wait({
      window: { title: "Полый Сосуд Астрономикона", icon: "fa-solid fa-sun" },
      classes: ["warhammer-dbc"], rejectClose: false,
      content: `<div class="loy-dlg">
        <p><b>Сжигание Сосуда</b> (использовано за бой: <b>${used} / 2</b>, лимит 1/Раунд).</p>
        <p>Персонаж добровольно принимает <b>1d5</b> временного урона в <b>T</b> (восстанавливается по <b>1 за 24 ч</b> отдыха/сна) и получает заряд на следующую манифестацию: <b>+2 эPR</b> и <b>−15 к Феноменам</b> (без Варп-Шока ниже 75).</p>
        <p style="opacity:.8"><i>Пассивно: в Безопасном режиме эPR = тPR − 2 (мин. 1) применяется автоматически в окне психотеста.</i></p>
        ${used >= 2 ? `<p style="color:#f0a060"><b>Внимание:</b> лимит 2/бой уже исчерпан — подтвердите только по решению ГМа.</p>` : ""}
      </div>`,
      buttons: [
        { action: "burn", label: "Сжечь Сосуд (1d5 T)", icon: "fa-solid fa-fire", default: true },
        { action: "cancel", label: "Отмена" }
      ]
    });
    if (res !== "burn") return { cancelled: true };
  }
  const dmgRoll = await new Roll("1d5").evaluate();
  const dmg = Math.max(1, Number(dmgRoll.total) || 1);
  const curTDmg = Number(actor.system?.charDamage?.t) || 0;
  const nextTDmg = curTDmg + dmg;
  const tAfter = charTotal(actor, "t") - dmg;
  const slowNext = addSlowCharDamage(actor.getFlag?.(SYS, SLOW_CHAR_DAMAGE_FLAG), "t", dmg, {
    intervalHours: 24, source: "Полый Сосуд Астрономикона"
  });
  const prevCharge = actor.getFlag?.(SYS, "lengCharge") || null;
  const nextCharge = buildChargeSlotMerge(
    prevCharge, "psy",
    { psyEpr: 2, psyPhen: -15, noWarpShockBelow75: true },
    "Полый Сосуд (+2 эPR, −15 Фен.)", engine.id
  );
  const curUses = actor.getFlag?.(SYS, "lengUses") || {};
  const nextUsed = (Number(curUses.transcendent_vessel) || 0) + 1;
  const nextUses = { ...curUses, transcendent_vessel: nextUsed };

  const upd = { "system.charDamage.t": nextTDmg };
  const rolls = [dmgRoll];
  const lines = [
    `Временный урон в Выносливость (T): <b>+${dmg}</b> (всего урона в T: ${nextTDmg}, восст. 1/24 ч).`,
    `Заряд на следующую манифестацию: <b>+2 эPR</b>, <b>−15 к броску Феноменов</b> (без Варп-Шока при результате ниже 75).`
  ];
  if (tAfter <= 10) {
    const koRoll = await new Roll("1d5").evaluate();
    rolls.push(koRoll);
    upd["system.conditions.unconscious"] = true;
    lines.push(`<span class="roll-failure"><b>T опустилась до ${tAfter} (≤ 10):</b> персонаж теряет сознание на <b>${koRoll.total} ч</b>!</span>`);
  }

  // Батчим все 4 записи в 1 update на реальном документе Foundry (без 4× перерисовок)
  const DocCls = globalThis.foundry?.abstract?.Document;
  if (DocCls && actor instanceof DocCls) {
    const chargeDiff = { ...nextCharge };
    if (prevCharge && typeof prevCharge === "object") {
      for (const k of Object.keys(prevCharge)) {
        if (!Object.prototype.hasOwnProperty.call(nextCharge, k)) chargeDiff[`-=${k}`] = null;
      }
    }
    upd[`flags.${SYS}.${SLOW_CHAR_DAMAGE_FLAG}`] = slowNext;
    upd[`flags.${SYS}.lengCharge`] = chargeDiff;
    upd[`flags.${SYS}.lengUses`] = nextUses;
    await actor.update(upd);
  } else {
    await actor.update(upd);
    await actor.setFlag(SYS, SLOW_CHAR_DAMAGE_FLAG, slowNext);
    await replaceFlag(actor, SYS, "lengCharge", nextCharge);
    await actor.setFlag(SYS, "lengUses", nextUses);
  }

  await postEngineCard(actor, engine, spend.name, lines, {
    rolls,
    footer: `${esc(engine.trait)} · Сжиганий за бой: ${nextUsed}/2.`
  });
  return { dmg, used: nextUsed, collapsed: tAfter <= 10 };
}

export async function actTranscendentGlimpse(actor, engine, spend, opts = {}) {
  if (corOf(actor) >= 21) {
    globalThis.ui?.notifications?.warn?.("При Порче 21+ черты Астропата-Трансцендента гаснут.");
    return { blocked: "corruption" };
  }
  const bpr = bprOf(actor);
  const radius = bpr * 3;
  const used = getCombatUse(actor, "transcendent_glimpse");
  const targets = allTargetActors();
  let applyToTargets = Boolean(opts.applyToTargets);
  if (!opts.confirm && DialogV2()) {
    const tNames = targets.map(t => esc(t.actor.name)).join(", ");
    const res = await DialogV2().wait({
      window: { title: "Отблеск Золотого Трона", icon: "fa-solid fa-burst" },
      classes: ["warhammer-dbc"], rejectClose: false,
      content: `<div class="loy-dlg">
        <p><b>Вспышка Астрономикона</b> (1/бой, Полное действие, радиус <b>${radius} м</b>, цена: <b>+2 Усталости</b>).</p>
        <p>Демоны и одержимые в радиусе: тест <b>Warp Instability −15</b> (или <b>W −15</b>), при провале — <b>1d10 + ${bpr} E (Sanctified)</b> непоглощаемого урона. Вражеские психосилы с эPR &lt; ${bpr}: тест <b>W −10</b> или развеиваются.</p>
        ${targets.length ? `<label class="loy-chk"><input type="checkbox" name="applyTargets" checked/> Нанести брошенный урон выбранным целям (${tNames})</label>` : `<p style="opacity:.78"><i>Подсказка: выделите токены проваливших тест демонов (T), чтобы списать им урон автоматически.</i></p>`}
        ${used >= 1 ? `<p style="color:#f0a060"><b>Внимание:</b> Вспышка уже использована в этом бою.</p>` : ""}
      </div>`,
      buttons: [
        { action: "flash", label: "Вспышка (+2 Усталости)", icon: "fa-solid fa-sun", default: true, callback: (_e, _b, d) => ({ ok: true, apply: Boolean(d.element.querySelector('[name="applyTargets"]')?.checked) }) },
        { action: "cancel", label: "Отмена" }
      ]
    });
    if (!res || res === "cancel" || !res.ok) return { cancelled: true };
    applyToTargets = res.apply;
  }
  const fat = await addFatigue(actor, 2);
  const dmgRoll = await new Roll(`1d10 + ${bpr}`).evaluate();
  const dmg = Number(dmgRoll.total) || bpr;
  const lines = [
    `Усталость: <b>${fat.before} → ${fat.after} / ${fat.max}</b>${fat.collapsed ? ` <span class="roll-failure">(Потеря сознания!)</span>` : ""}.`,
    `Радиус вспышки: <b>${radius} м</b>. Урон <b>E (Sanctified, непогл.)</b>: <b>${dmg}</b> (1d10 + бPR ${bpr}).`,
    `Демоны/одержимые: тест <b>Warp Instability −15</b> (или <b>W −15</b>); вражеские силы ниже бPR ${bpr} — тест <b>W −10</b> или развеиваются.`,
    `Пассивно (<b>Негасимый Маяк</b>): союзникам в ${radius} м <b>+10</b> против Порчи и Одержимости.`
  ];
  if (applyToTargets && targets.length) {
    for (const { actor: ta } of targets) {
      if (!canEditActor(ta)) continue;
      const r = await applyUnsoakableDamage(ta, dmg);
      if (r) lines.push(`→ <b>${esc(ta.name)}</b>: получено <b>${dmg}</b> непогл. урона (Раны ${r.prevV}→${r.value}${r.critical !== r.prevC ? `, Крит ${r.prevC}→${r.critical}` : ""}).`);
    }
  }
  await incCombatUse(actor, "transcendent_glimpse");
  await postEngineCard(actor, engine, "Вспышка Астрономикона", lines, { rolls: [dmgRoll], footer: `${esc(engine.trait)} · 1/бой.` });
  return { dmg, fatigue: fat };
}

export async function actTranscendentGaze(actor, engine, spend, opts = {}) {
  if (corOf(actor) >= 21) {
    globalThis.ui?.notifications?.warn?.("При Порче 21+ черты Астропата-Трансцендента гаснут.");
    return { blocked: "corruption" };
  }
  const bpr = bprOf(actor);
  const range = bpr * 10;
  const tgt = opts.targetActor ? { actor: opts.targetActor } : firstTargetActor();
  let mod = Number(opts.mod) || 0;
  let targetWp = tgt ? charTotal(tgt.actor, "wp") : (Number(opts.targetWp) || 35);
  if (!opts.confirm && DialogV2()) {
    const res = await DialogV2().wait({
      window: { title: "Взор Сквозь Пелену", icon: "fa-solid fa-eye" },
      classes: ["warhammer-dbc"], rejectClose: false,
      content: `<div class="loy-dlg">
        <p>Психическое зрение: <b>${range} м</b> (1/сцену, Полудействие). Встречный тест <b>Psyniscience+0</b> против <b>W+0</b> цели.</p>
        <p>Цель: <b>${tgt ? esc(tgt.actor.name) : "не выбрана (ручной порог W)"}</b></p>
        <div class="loy-row"><label>Модификатор Psyniscience:</label><input type="number" name="mod" value="0" style="width:70px"/></div>
        <div class="loy-row"><label>W цели:</label><input type="number" name="twp" value="${targetWp}" style="width:70px"/></div>
      </div>`,
      buttons: [
        { action: "roll", label: "Взглянуть сквозь Пелену", icon: "fa-solid fa-eye", default: true, callback: (_e, _b, d) => ({ ok: true, mod: Number(d.element.querySelector('[name="mod"]')?.value) || 0, twp: Number(d.element.querySelector('[name="twp"]')?.value) || 35 }) },
        { action: "cancel", label: "Отмена" }
      ]
    });
    if (!res || res === "cancel" || !res.ok) return { cancelled: true };
    mod = res.mod;
    targetWp = res.twp;
  }
  const fatPen = evaluateFatiguePenalty(actor, "per").penalty;
  const psyThr = actorSkillThreshold(actor, "psyniscience", "per") + mod + fatPen;
  const rPsy = await rollD100();
  const rTgt = await rollD100();
  const ePsy = evalTest(rPsy.total, psyThr, testOpts(actor, "per"));
  const eTgt = evalTest(rTgt.total, targetWp, tgt ? testOpts(tgt.actor, "wp") : {});
  const scorePsy = ePsy.success ? ePsy.deg : -ePsy.deg;
  const scoreTgt = eTgt.success ? eTgt.deg : -eTgt.deg;
  const won = ePsy.success && scorePsy >= scoreTgt;
  const lines = [
    `Астропат (Psyniscience ${psyThr}): <b>${rPsy.total}</b> — ${ePsy.success ? `<span class="roll-success">Успех (+${ePsy.deg})</span>` : `<span class="roll-failure">Провал (−${ePsy.deg})</span>`}.`,
    `Цель${tgt ? ` (${esc(tgt.actor.name)})` : ""} (W ${targetWp}): <b>${rTgt.total}</b> — ${eTgt.success ? `Успех (+${eTgt.deg})` : `Провал (−${eTgt.deg})`}.`
  ];
  if (won) {
    lines.push(`<span class="roll-success"><b>Победа во встречном тесте!</b></span>`);
    if (tgt?.actor) lines.push(...inspectSoulTarget(tgt.actor));
    else lines.push("Раскрываются: Порча 20+, статус Псайкера, Одержимость и Метка Бога Хаоса (выделите цель T для авто-скана).");
  } else {
    lines.push(`<span class="roll-failure">Цель устояла — Пелена скрыла её природу.</span>`);
  }
  await postEngineCard(actor, engine, spend.name, lines, { rolls: [rPsy, rTgt], footer: `Дальность: ${range} м · 1/сцену.` });
  return { won, ePsy, eTgt };
}
