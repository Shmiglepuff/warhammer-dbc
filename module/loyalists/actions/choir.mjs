// module/loyalists/actions/choir.mjs
// Автоматизация кнопок элитного архетипа «Мастер Хора».
import { esc } from "../../helpers/html.mjs";
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../../helpers/fatigue.mjs";
import {
  DialogV2, actorSkillThreshold, addFatigue, allTargetActors, bprOf, canEditActor,
  charBonus, commandStepsAbove0, firstTargetActor, getCombatUse, hasTalent,
  incCombatUse, postEngineCard, rollD100, setChargeSlot
} from "./shared.mjs";

export async function actChoirConductor(actor, engine, spend, opts = {}) {
  const bpr = bprOf(actor);
  const wpB = charBonus(actor, "wp");
  const felB = Math.max(1, charBonus(actor, "fel"));
  const cmdSteps = commandStepsAbove0(actor);
  const hasChorister = hasTalent(actor, /Chorister|Хорист/i);
  const choirCap = Math.min(bpr * 2, Math.max(1, wpB + cmdSteps)) + (hasChorister ? 1 : 0);

  let mode = opts.mode || "";
  let count = Number(opts.count) || 2;
  if (!mode && DialogV2()) {
    const res = await DialogV2().wait({
      window: { title: "Дирижёр Хорового Слияния", icon: "fa-solid fa-music" },
      classes: ["warhammer-dbc"], rejectClose: false,
      content: `<div class="loy-dlg">
        <p>Потолок бPR Хора: <b>${choirCap}</b> (W.b ${wpB} + ступени Command ${cmdSteps}${hasChorister ? " + 1 Chorister" : ""}, предел 2×бPR). Лимит Унисона Воли: до <b>${felB}</b> союзников (F.b).</p>
        <div class="loy-row"><label>Число участников (союзников / хористов):</label><input type="number" name="cnt" value="2" min="1" max="12" style="width:70px"/></div>
      </div>`,
      buttons: [
        { action: "unison", label: "Унисон Воли (+тест)", icon: "fa-solid fa-users", default: true, callback: (_e, _b, d) => ({ mode: "unison", count: Math.max(1, Number(d.element.querySelector('[name="cnt"]')?.value) || 2) }) },
        { action: "choir", label: "Хоровое Слияние (+эPR)", icon: "fa-solid fa-tower-broadcast", callback: (_e, _b, d) => ({ mode: "choir", count: Math.max(1, Number(d.element.querySelector('[name="cnt"]')?.value) || 2) }) },
        { action: "cancel", label: "Отмена" }
      ]
    });
    if (!res || res === "cancel" || !res.mode) return { cancelled: true };
    mode = res.mode;
    count = res.count;
  }
  if (mode === "unison") {
    const effAllies = Math.min(felB, Math.max(1, count));
    const bonus = Math.min(15, Math.floor(effAllies / 2) * 5);
    if (bonus > 0) {
      await setChargeSlot(actor, "psy", { psyTest: bonus }, `Унисон Воли (+${bonus})`, engine.id);
    }
    await postEngineCard(actor, engine, "Унисон Воли", [
      `Союзников в унисоне: <b>${effAllies}</b> (лимит F.b = ${felB}).`,
      bonus > 0
        ? `Заряд на следующий психотест Телепатии/Астропатии: <b>+${bonus}</b> и <b>+2 цели</b> к психосилам Изменения.`
        : `Для бонуса +5 требуется минимум 2 союзника (сейчас ${effAllies}).`
    ], { footer: esc(engine.trait) });
    return { mode, effAllies, bonus };
  }
  const headroom = Math.max(0, choirCap - bpr);
  const addEpr = Math.min(headroom, Math.max(1, count));
  if (addEpr > 0) {
    await setChargeSlot(actor, "psy", { psyEpr: addEpr }, `Хоровое Слияние (+${addEpr} эPR)`, engine.id);
  }
  await postEngineCard(actor, engine, "Хоровое Слияние", [
    `Хористов в слиянии: <b>${count}</b>. Потолок бPR Хора: <b>${choirCap}</b> (текущий бPR: ${bpr}).`,
    addEpr > 0
      ? `Заряд на следующую манифестацию: <b>+${addEpr} эPR</b>.${count >= 5 ? " Хор из 5+ даёт <b>−2 к Искажениям</b> послания." : ""}`
      : `Потолок бPR Хора (${choirCap}) уже достигнут — дополнительный +эPR не начисляется.${count >= 5 ? " Хор из 5+ даёт <b>−2 к Искажениям</b> послания." : ""}`
  ], { footer: esc(engine.trait) });
  return { mode: "choir", count, choirCap, addEpr };
}

export async function actChoirRelay(actor, engine, spend, opts = {}) {
  const wpB = charBonus(actor, "wp");
  const restHours = Math.max(1, 12 - Math.floor(wpB / 2));
  let skill = opts.skill || "";
  let mod = Number(opts.mod) || 0;
  let distRoll = Number(opts.distRoll) || 0;
  if (!skill && DialogV2()) {
    const cryptThr = actorSkillThreshold(actor, "scholasticLore", "int", /crypt|крипто/i);
    const psyThr = actorSkillThreshold(actor, "psyniscience", "per");
    const res = await DialogV2().wait({
      window: { title: "Ретранслятор Астрального Эха", icon: "fa-solid fa-wave-square" },
      classes: ["warhammer-dbc"], rejectClose: false,
      content: `<div class="loy-dlg">
        <p>1/сцену: сдвигает результат таблицы Искажений вверх на <b>1 шаг за каждые 2 Успеха</b>.<br/>
        Истощение после Astral Listener сокращено до <b>${restHours} ч</b> (<b>0 ч</b> в хоре 4+).</p>
        <div class="loy-row"><label>Модификатор:</label><input type="number" name="mod" value="0" style="width:70px"/></div>
        <div class="loy-row"><label>Текущее Искажение (1–8, 0 = пропустить):</label><input type="number" name="dist" value="0" min="0" max="10" style="width:70px"/></div>
      </div>`,
      buttons: [
        { action: "crypt", label: `Cryptology (${cryptThr})`, icon: "fa-solid fa-key", default: true, callback: (_e, _b, d) => ({ skill: "cryptology", mod: Number(d.element.querySelector('[name="mod"]')?.value) || 0, dist: Number(d.element.querySelector('[name="dist"]')?.value) || 0 }) },
        { action: "psy", label: `Psyniscience (${psyThr})`, icon: "fa-solid fa-eye", callback: (_e, _b, d) => ({ skill: "psyniscience", mod: Number(d.element.querySelector('[name="mod"]')?.value) || 0, dist: Number(d.element.querySelector('[name="dist"]')?.value) || 0 }) },
        { action: "cancel", label: "Отмена" }
      ]
    });
    if (!res || res === "cancel" || !res.skill) return { cancelled: true };
    skill = res.skill; mod = res.mod; distRoll = res.dist;
  }
  const isCrypt = skill === "cryptology";
  const charKey = isCrypt ? "int" : "per";
  const baseThr = isCrypt
    ? actorSkillThreshold(actor, "scholasticLore", "int", /crypt|крипто/i)
    : actorSkillThreshold(actor, "psyniscience", "per");
  const thr = baseThr + mod + evaluateFatiguePenalty(actor, charKey).penalty;
  const r = await rollD100();
  const ev = evalTest(r.total, thr, testOpts(actor, charKey));
  const shifts = ev.success ? Math.floor(ev.deg / 2) : 0;
  const lines = [
    `Тест <b>${isCrypt ? "Scholastic Lore (Cryptology)" : "Psyniscience"}</b> (${thr}): <b>${r.total}</b> — ${ev.success ? `<span class="roll-success">Успех (+${ev.deg})</span>` : `<span class="roll-failure">Провал (−${ev.deg})</span>`}.`,
    shifts > 0
      ? `Сдвиг по таблице Искажений вверх: <b>−${shifts} шаг(ов)</b>${distRoll > 0 ? ` (${distRoll} → ${distRoll - shifts <= 0 ? "<b>чистое послание!</b>" : `<b>${distRoll - shifts}</b>`})` : ""}.`
      : `Сдвиг Искажений: <b>0</b> (нужно минимум 2 Успеха).`,
    `Истощение Astral Listener: <b>${restHours} ч</b> (или <b>0 ч</b> в хоре из 4+).`
  ];
  await postEngineCard(actor, engine, spend.name, lines, { rolls: [r], footer: `${esc(engine.trait)} · 1/сцену.` });
  return { ev, shifts, restHours };
}

export async function actChoirBuffer(actor, engine, spend, opts = {}) {
  const usedPerils = getCombatUse(actor, "choir_buffer_perils");
  const tgt = opts.targetActor ? { actor: opts.targetActor } : firstTargetActor();
  let mode = opts.mode || "";
  let choristers = Number(opts.choristers) || 2;
  if (!mode && DialogV2()) {
    const res = await DialogV2().wait({
      window: { title: "Живой Буфер Хора", icon: "fa-solid fa-shield-halved" },
      classes: ["warhammer-dbc"], rejectClose: false,
      content: `<div class="loy-dlg">
        <p><b>1) Перенос Усталости:</b> снимает 1 Усталость с Мастера и передаёт согласному хористу${tgt ? ` (цель: <b>${esc(tgt.actor.name)}</b>)` : ""}.</p>
        <p><b>2) Сбить Прорыв Варпа (1/бой${usedPerils ? " — уже использовано" : ""}):</b> −5 к Прорыву за каждого хориста (макс. −25, по 1 Усталости хористам).</p>
        <div class="loy-row"><label>Число согласных хористов (1–5):</label><input type="number" name="n" value="2" min="1" max="5" style="width:70px"/></div>
      </div>`,
      buttons: [
        { action: "fatigue", label: "Перенести 1 Усталость", icon: "fa-solid fa-heart-pulse", default: true, callback: () => ({ mode: "fatigue" }) },
        { action: "perils", label: "Сбить Прорыв (−5×N)", icon: "fa-solid fa-bolt", callback: (_e, _b, d) => ({ mode: "perils", n: Math.max(1, Math.min(5, Number(d.element.querySelector('[name="n"]')?.value) || 2)) }) },
        { action: "cancel", label: "Отмена" }
      ]
    });
    if (!res || res === "cancel" || !res.mode) return { cancelled: true };
    mode = res.mode;
    if (res.n) choristers = res.n;
  }
  if (mode === "fatigue") {
    const curF = Number(actor.system?.fatigue?.value) || 0;
    const lines = [];
    if (curF > 0) {
      const nextF = curF - 1;
      await actor.update({ "system.fatigue.value": nextF, "system.conditions.fatigued": nextF > 0, "system.conditions.fatiguedLevel": nextF });
      lines.push(`Усталость Мастера Хора: <b>${curF} → ${nextF}</b>.`);
    } else {
      lines.push(`У Мастера Хора сейчас 0 Усталости — перенос отмечен для текущей манифестации.`);
    }
    if (tgt?.actor && tgt.actor !== actor && canEditActor(tgt.actor)) {
      const tf = await addFatigue(tgt.actor, 1);
      lines.push(`Хорист <b>${esc(tgt.actor.name)}</b> принял Усталость: <b>${tf.before} → ${tf.after} / ${tf.max}</b>.`);
    } else {
      lines.push(`Согласный хорист (ниже порога) принимает <b>+1 Усталость</b>.`);
    }
    await postEngineCard(actor, engine, "Живой Буфер — Перенос Усталости", lines, { footer: esc(engine.trait) });
    return { mode: "fatigue", before: curF, after: Math.max(0, curF - 1) };
  }
  const n = Math.max(1, Math.min(5, choristers));
  const reduction = -(n * 5);
  await setChargeSlot(actor, "psy", { psyPhen: reduction }, `Живой Буфер (${reduction} Прорыв)`, engine.id);
  await incCombatUse(actor, "choir_buffer_perils");
  const lines = [
    `Хористов задействовано: <b>${n}</b>. Снижение броска Прорыва Варпа: <b>${reduction}</b> (также сохранён заряд на следующий тест).`,
    `Каждый из ${n} согласных хористов получает <b>+1 Усталость</b>.`
  ];
  for (const { actor: ta } of allTargetActors()) {
    if (ta === actor || !canEditActor(ta)) continue;
    const tf = await addFatigue(ta, 1);
    lines.push(`→ <b>${esc(ta.name)}</b>: Усталость ${tf.before} → ${tf.after}/${tf.max}.`);
  }
  await postEngineCard(actor, engine, "Живой Буфер — Гашение Прорыва", lines, { footer: `${esc(engine.trait)} · 1/бой.` });
  return { mode: "perils", n, reduction };
}
