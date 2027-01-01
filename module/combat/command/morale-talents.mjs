// module/combat/command/morale-talents.mjs
// Приказы подчинения, Героический Конец, Сломленный Отряд, Сокрытие трусости, Орда и таланты Лидерства.

import {
  commandBaseThreshold, skillRankMod, resolveRiskCap, charTotal
} from "../../constants/command.mjs";
import { rollTest, testOpts } from "../../helpers/test.mjs";
import { esc } from "../../helpers/html.mjs";
import { sendGmRequest } from "../../helpers/socket-auth.mjs";
import { batchUpdateActors } from "../../helpers/batch-update.mjs";
import { evaluateFatiguePenalty } from "../../helpers/fatigue.mjs";
import {
  loadCommandSquads, canManageSquad, mutateSquad, patchMember,
  getCommandModifiers, resolveCmdActor, memberMatchesActor
} from "./store.mjs";
import { postCommandChat, performCommandRoll } from "./rolls.mjs";

/** 5. Приказ подчинения (Свободное действие, Command(F)+0 vs W+0, стр. 51). */
export async function rollObedienceOrder(squadId, targetActorRef) {
  const sq = loadCommandSquads().find(s => s.id === squadId);
  if (!sq) return null;
  if (sq.role === "coordinator") {
    ui.notifications?.warn("Координатор не может заставить подчинённого приказом (стр. 51).");
    return null;
  }
  const cmd = resolveCmdActor({ uuid: sq.commanderUuid, id: sq.commanderId });
  const sub = resolveCmdActor(targetActorRef);
  if (!cmd || !sub) { ui.notifications?.warn("Выберите Командира и подчинённого."); return null; }

  const base = commandBaseThreshold(cmd, { role: sq.role });
  const cmdFat = evaluateFatiguePenalty(cmd, base.charKey).penalty;
  const cmdThr = base.base + cmdFat;
  const tCmd = await rollTest(cmdThr, testOpts(cmd, base.charKey));
  const subFat = evaluateFatiguePenalty(sub, "wp").penalty;
  const wThr = charTotal(sub, "wp") + subFat;
  const tSub = await rollTest(wThr, testOpts(sub, "wp"));
  const cmdWins = (tCmd.success && !tSub.success)
    || (tCmd.success && tSub.success && (tCmd.deg > tSub.deg || (tCmd.deg === tSub.deg && cmdThr > wThr)));

  const lines = [
    `Командир ${esc(cmd.name)} (${base.charAbbr} ${cmdThr}): бросок <b>${tCmd.roll.total}</b> — ${tCmd.success ? `${tCmd.deg} Усп.` : `провал (${tCmd.deg})`}`,
    `Подчинённый ${esc(sub.name)} (W ${wThr}): бросок <b>${tSub.roll.total}</b> — ${tSub.success ? `${tSub.deg} Усп.` : `провал (${tSub.deg})`}`,
    cmdWins
      ? `<span class="roll-success"><b>${esc(sub.name)} вынужден выполнить приказ!</b></span>`
      : `<span class="roll-failure"><b>${esc(sub.name)} сопротивляется приказу.</b></span>`
  ];
  await postCommandChat(cmd, `Приказ подчинения (${sq.name})`, lines, [...tCmd.rolls, ...tSub.rolls]);
  return { cmdWins, tCmd, tSub };
}

/** 6. Героический Конец (стр. 52): Command(W)+0 vs Intimidate(W)+0 врага. */
export async function rollHeroicEnd(squadId, enemyIntimidateThreshold = 40) {
  const sq = loadCommandSquads().find(s => s.id === squadId);
  if (!sq) return null;
  if (sq.role === "coordinator" || sq.role === "tamer") {
    ui.notifications?.warn("Героический Конец доступен только Командиру/Лидеру (стр. 52).");
    return null;
  }
  const cmd = resolveCmdActor({ uuid: sq.commanderUuid, id: sq.commanderId });
  if (!cmd) return null;
  const base = commandBaseThreshold(cmd, { role: "commander", charOverride: "wp", useLivingLegend: false });
  const cmdFat = evaluateFatiguePenalty(cmd, "wp").penalty;
  const cmdThr = base.base + cmdFat;
  const tCmd = await rollTest(cmdThr, testOpts(cmd, "wp"));
  const eThr = Number(enemyIntimidateThreshold) || 40;
  const tEn = await rollTest(eThr, {});

  let netDos = -1;
  if (tCmd.success) {
    if (!tEn.success) netDos = tCmd.deg;
    else if (tCmd.deg > tEn.deg) netDos = tCmd.deg - tEn.deg;
    else if (tCmd.deg === tEn.deg && cmdThr > eThr) netDos = 1;
    else netDos = 0;
  }
  const won = tCmd.success && netDos > 0;
  if (won) {
    await mutateSquad(squadId, s => ({ ...s, commandLost: false, presenceActive: true, heroicEndRounds: netDos }));
  } else {
    await mutateSquad(squadId, s => ({ ...s, commandLost: true, presenceActive: false, activeCommand: null, heroicEndRounds: 0 }));
  }
  const lines = [
    `Командир Command(W) (${cmdThr}): бросок <b>${tCmd.roll.total}</b> — ${tCmd.success ? `${tCmd.deg} Усп.` : `провал`}`,
    `Противник Intimidate(W) (${eThr}): бросок <b>${tEn.roll.total}</b> — ${tEn.success ? `${tEn.deg} Усп.` : `провал`}`,
    won
      ? `<span class="roll-success"><b>Героический Конец!</b> Командование сохраняется на <b>${netDos}</b> раунд(ов).${netDos >= 5 ? " 5+ Успехов — также можно отдать Короткую Команду как Подвигом (через W)!" : ""}</span>`
      : `<span class="roll-failure">Командование немедленно потеряно.</span>`
  ];
  await postCommandChat(cmd, `Героический Конец (${sq.name})`, lines, [...tCmd.rolls, ...tEn.rolls]);
  return { won, netDos };
}

/** 7. Сломленный Отряд (стр. 52, при Слаженности < 0): тест W+0 (Мораль). */
export async function rollBrokenSquadTest(squadId, memberActorRef, commanderIntimidateDos = 0) {
  const sq = loadCommandSquads().find(s => s.id === squadId);
  if (!sq) return null;
  const sub = resolveCmdActor(memberActorRef);
  if (!sub) return null;

  const mods = getCommandModifiers(sub, { kind: "morale" });
  const baseW = (mods.presence.willpower && mods.presence.commanderW > charTotal(sub, "wp"))
    ? mods.presence.commanderW : charTotal(sub, "wp");
  const fatPen = evaluateFatiguePenalty(sub, "wp").penalty;
  const thr = baseW + mods.moraleBonus + fatPen;
  const t = await rollTest(thr, testOpts(sub, "wp"));
  const intimDos = Math.max(0, Number(commanderIntimidateDos) || 0);
  const savedByFear = !t.success && intimDos > 0 && t.deg <= intimDos;
  const passed = mods.moraleAutoPass || t.success || savedByFear;

  const verdict = mods.moraleAutoPass
    ? `<span class="roll-success">Авто-успех (${mods.beastMaster ? "Мастер Зверей" : "В Самое Пекло"})!</span>`
    : savedByFear
      ? `<span class="roll-success">Страх перед командиром (Intimidate ${intimDos} ≥ провалов ${t.deg}) удерживает в строю!</span>`
      : t.success
        ? (t.critSuccess || t.deg >= 5)
          ? `<span class="roll-success">Стойкость (${t.deg} Усп.) — авто-успех тестов Сломленного Отряда до конца боя!</span>`
          : `<span class="roll-success">Успех (${t.deg} Усп.) — продолжает сражаться.</span>`
        : t.critFail
          ? `<span class="roll-failure">Крит. провал — действует из самосохранения до конца боя/сцены!</span>`
          : `<span class="roll-failure">Провал (${t.deg}) — в этот Ход прячется, отступает или сдаётся.${mods.moraleReroll ? " (Доступен переброс Морали!)" : ""}</span>`;

  if (!passed) {
    await patchMember(squadId, sub, { moraleBroken: true });
  }
  await postCommandChat(sub, `Сломленный Отряд (${sq.name})`, [
    `Тест Морали W (${baseW}${mods.moraleBonus ? ` +${mods.moraleBonus}` : ""}) → Порог: <b>${thr}</b>`,
    `Бросок: <b>${t.roll.total}</b> → ${verdict}`
  ], t.rolls);
  return { passed, t };
}

/** 8. Сокрытие трусости Командира/Лидера при провале Морали (Charm/Deceive +0, стр. 51). */
export async function rollHideCowardice(squadId, skill = "deceive", mod = 0) {
  const sq = loadCommandSquads().find(s => s.id === squadId);
  if (!sq) return null;
  const cmd = resolveCmdActor({ uuid: sq.commanderUuid, id: sq.commanderId });
  if (!cmd) return null;
  const fVal = charTotal(cmd, "fel");
  const rBonus = skillRankMod(cmd, skill);
  const fatPen = evaluateFatiguePenalty(cmd, "fel").penalty;
  const thr = fVal + rBonus + fatPen + (Number(mod) || 0);
  const t = await rollTest(thr, testOpts(cmd, "fel"));
  if (!t.success) {
    await mutateSquad(squadId, s => ({ ...s, commandLost: true, presenceActive: false, activeCommand: null }));
  } else {
    await mutateSquad(squadId, s => ({ ...s, commandLost: false }));
  }
  const sName = skill === "charm" ? "Charm / Очарование" : "Deceive / Обман";
  await postCommandChat(cmd, `Сокрытие трусости — ${sName}`, [
    `Порог: <b>${thr}</b> · Бросок: <b>${t.roll.total}</b>`,
    t.success
      ? `<span class="roll-success">Подчинённые приняли отход за тактический манёвр — Командование сохранено!</span>`
      : `<span class="roll-failure">Трусость замечена — все подчинённые теряют преимущества Командования!</span>`
  ], t.rolls);
  return t;
}

/** 9. Восстановление Психологического урона Орды тестом Командования (стр. 54). */
export async function rollHordePsychRecovery(squadId, hordeActorRef) {
  const sq = loadCommandSquads().find(s => s.id === squadId);
  const horde = resolveCmdActor(hordeActorRef);
  if (!sq || !horde || horde.type !== "horde") {
    ui.notifications?.warn("Выберите Орду в составе отряда.");
    return null;
  }
  const r = await performCommandRoll(sq, { title: `Воодушевление Орды (${horde.name})` });
  if (!r) return null;
  const psych = Number(horde.system?.psychDamage) || 0;
  const magVal = Number(horde.system?.magnitude?.value) || 0;
  const magStart = Number(horde.system?.magnitude?.start) || magVal;
  let healed = 0;
  let relayedHeal = false;
  let needsGmNote = false;
  if (r.test.success && psych > 0) {
    healed = Math.min(psych, Math.max(1, r.cappedDos * 2));
    if (game.user.isGM || horde.isOwner) {
      await horde.update({
        "system.psychDamage": Math.max(0, psych - healed),
        "system.magnitude.value": Math.min(magStart, magVal + healed)
      });
    } else if (game.users?.activeGM) {
      relayedHeal = Boolean(await sendGmRequest("whCommandActorOp", {
        op: "healHordePsych",
        squadId,
        hordeId: horde.id,
        hordeUuid: horde.uuid || "",
        healed
      }));
    } else {
      needsGmNote = true;
    }
  }
  await postCommandChat(r.actor, `Контроль Орды: ${horde.name}`, [
    `${r.breakdown} → Порог: <b>${r.eff}</b> · Бросок: <b>${r.test.roll.total}</b>`,
    r.test.success
      ? (psych > 0
        ? `<span class="roll-success">Успех (${r.cappedDos} Усп.): восстановлено <b>${healed}</b> Магнитуды из ${psych} психоурона${relayedHeal ? " (отправлено ГМу)" : needsGmNote ? " (требуется ГМ для применения)" : ""}.</span>`
        : `<span class="roll-success">Успех (${r.cappedDos} Усп.), у Орды нет Психологического урона.</span>`)
      : `<span class="roll-failure">Провал (${r.test.deg}) — боевой дух Орды не восстановлен.</span>`
  ], r.test.rolls);
  return r;
}

/** 10. Талант «Сплотить» (Rally, стр. 89): Реакция Command(W)+0 при Риск 3+ отменяет потерю Слаженности. */
export async function rollRallyReaction(squadId) {
  const sq = loadCommandSquads().find(s => s.id === squadId);
  if (!sq) return null;
  const cmd = resolveCmdActor({ uuid: sq.commanderUuid, id: sq.commanderId });
  if (!cmd) return null;
  const riskInfo = resolveRiskCap(cmd, { role: sq.role, risk: sq.risk });
  if ((riskInfo.effectiveRisk ?? sq.risk) < 3) {
    ui.notifications?.warn("Талант «Сплотить» требует Риск 3+ (стр. 89).");
    return null;
  }
  const base = commandBaseThreshold(cmd, { role: "commander", charOverride: "wp", useLivingLegend: false });
  const fatPen = evaluateFatiguePenalty(cmd, "wp").penalty;
  const thr = base.base + fatPen;
  const t = await rollTest(thr, testOpts(cmd, "wp"));
  await postCommandChat(cmd, `Сплотить / Rally (${sq.name})`, [
    `Реакция Command(W)+0 (Порог ${thr}) · Бросок: <b>${t.roll.total}</b>`,
    t.success
      ? `<span class="roll-success">Успех (${t.deg} Усп.) — потеря Слаженности отменена!</span>`
      : `<span class="roll-failure">Провал — Слаженность падает как обычно.</span>`
  ], t.rolls);
  return t;
}

/** 11. Талант «Разбежаться!» (Fan Out!, стр. 90): Command(P)+0 после Инициативы → Reposition до Успехи союзникам. */
export async function rollFanOut(squadId) {
  const sq = loadCommandSquads().find(s => s.id === squadId);
  if (!sq) return null;
  const r = await performCommandRoll(sq, { title: "Разбежаться! / Fan Out!", charOverride: "per", useLivingLegend: false });
  if (!r) return null;
  await postCommandChat(r.actor, `Разбежаться! / Fan Out! (${sq.name})`, [
    `${r.breakdown} → Порог: <b>${r.eff}</b> · Бросок: <b>${r.test.roll.total}</b>`,
    r.test.success
      ? `<span class="roll-success">Успех: до <b>${r.cappedDos}</b> бойцов отряда получают талант <b>Reposition</b> на этот бой!</span>`
      : `<span class="roll-failure">Провал — отряд не успел рассредоточиться.</span>`
  ], r.test.rolls);
  return r;
}

/** 12. Талант «Полевая Казнь» (Field Execution, стр. 89): сброс Шока/Подавления/паники с остального отряда. */
export async function triggerFieldExecution(squadId, victimActorRef) {
  const sq = loadCommandSquads().find(s => s.id === squadId);
  if (!sq) return null;
  if (!canManageSquad(sq)) {
    ui.notifications?.warn("Управлять этим отрядом может только Командир, Лидер или ГМ.");
    return null;
  }
  const cmd = resolveCmdActor({ uuid: sq.commanderUuid, id: sq.commanderId });
  const vic = resolveCmdActor(victimActorRef);
  if (!cmd) return null;
  const relayRefs = [];
  const localBatch = [];
  for (const m of sq.members || []) {
    if (memberMatchesActor(m, vic || victimActorRef)) continue;
    const a = resolveCmdActor(m);
    if (!a?.system?.conditions?.pinned) continue;
    if (game.user.isGM || a.isOwner) localBatch.push({ actor: a, patch: { "system.conditions.pinned": false } });
    else relayRefs.push(m.actorUuid || m.actorId);
  }
  if (localBatch.length) await batchUpdateActors(localBatch);
  if (relayRefs.length && game.users?.activeGM) {
    await sendGmRequest("whCommandActorOp", { op: "clearPinned", squadId, actorRefs: relayRefs, actorIds: relayRefs });
  }
  await mutateSquad(squadId, s => ({
    ...s,
    members: s.members.map(m => (memberMatchesActor(m, vic || victimActorRef) ? m : { ...m, moraleBroken: false }))
  }));
  await postCommandChat(cmd, `Полевая Казнь (${sq.name})`, [
    `Командир подаёт жестокий пример${vic ? ` (${esc(vic.name)})` : ""}.`,
    `<span class="roll-success">Все остальные подчинённые немедленно выходят из Шока, Подавления, запугивания и паники, прекращая отступление!</span>`
  ]);
  return true;
}
