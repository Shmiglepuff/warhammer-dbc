// module/combat/command/actions.mjs
// Основные боевые действия Командования: Присутствие, Короткая/Детальная Команды и Предбоевой Брифинг.

import {
  COMMAND_PRESENCES, SHORT_COMMANDS, GENERAL_COMMAND_TYPES,
  detectLeadershipTalents, commandBaseThreshold, skillRankMod,
  clampCohesion, shortCommandBonus, validateDetailedPicks,
  briefingResult, voiceOfGodLimit, charTotal
} from "../../constants/command.mjs";
import { rollTest, testOpts, testNotes } from "../../helpers/test.mjs";
import { _degWord } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { sendGmRequest } from "../../helpers/socket-auth.mjs";
import { batchUpdateActors } from "../../helpers/batch-update.mjs";
import { evaluateFatiguePenalty } from "../../helpers/fatigue.mjs";
import { loadCommandSquads, canManageSquad, mutateSquad, resolveCmdActor } from "./store.mjs";
import { postCommandChat, performCommandRoll } from "./rolls.mjs";
import { hasChaosRule } from "../../elite/chaos-rules.mjs";

function ordersBlocked(squad, spending = false) {
  const commander = resolveCmdActor({ uuid: squad.commanderUuid, id: squad.commanderId });
  const leader = spending && resolveCmdActor({ uuid: squad.leaderUuid, id: squad.leaderId });
  if (!hasChaosRule(commander, "moritat") && !hasChaosRule(leader, "moritat")) return false;
  globalThis.ui?.notifications?.warn?.("Ни Владыка, Ни Слуга. Моритату доступно только Командное Присутствие.");
  return true;
}

/** 1. Активация Командного Присутствия (Свободное действие, Command(F)+0, стр. 52). */
export async function rollCommandPresence(squadId, presenceMode = "extreme", opts = {}) {
  const squads = loadCommandSquads();
  const sq = squads.find(s => s.id === squadId);
  if (!sq) return null;
  if (sq.role === "coordinator") {
    ui.notifications?.warn("Координатор не раздаёт Командное Присутствие (стр. 51).");
    return null;
  }
  const r = await performCommandRoll(sq, { title: "Командное Присутствие", ...opts });
  if (!r) return null;
  const pDef = COMMAND_PRESENCES[presenceMode] || COMMAND_PRESENCES.extreme;

  if (r.test.success) {
    await mutateSquad(squadId, s => ({ ...s, presenceActive: true, presenceMode: pDef.key, commandLost: false }));
  }
  const lines = [
    `${r.breakdown} → Порог: <b>${r.eff}</b>`,
    `Бросок: <b>${r.test.roll.total}</b> → ${r.test.success ? `<span class="roll-success">Успех (${r.rawDos} ${_degWord(r.rawDos)})</span>` : `<span class="roll-failure">Провал (${r.test.deg} ${_degWord(r.test.deg)})</span>`}${testNotes(r.test)}`,
    r.test.success
      ? `<b>Активно до конца боя:</b> ${esc(pDef.label)} — ${esc(pDef.short)}.`
      : `Присутствие не активировано.`
  ];
  await postCommandChat(r.actor, `Командное Присутствие (${sq.name})`, lines, r.test.rolls);
  return r;
}

/** 2. Короткая Команда (Полудействие, Command(F)+0, стр. 52). */
export async function rollShortCommand(squadId, {
  subKind = "inspire",
  generalCategory = "attack",
  generalCustom = "",
  targetActorId = "",
  targetActorUuid = "",
  featMode = false,
  charOverride = "",
  protegeFree = false,
  useVoiceOfGod = false,
  ...rollOpts
} = {}) {
  const squads = loadCommandSquads();
  const sq = squads.find(s => s.id === squadId);
  if (!sq) return null;
  if (ordersBlocked(sq)) return null;
  const def = SHORT_COMMANDS[subKind] || SHORT_COMMANDS.inspire;
  if (subKind === "personal" && !targetActorId && !targetActorUuid) {
    targetActorId = sq.members?.[0]?.actorId || "";
    targetActorUuid = sq.members?.[0]?.actorUuid || "";
  }
  const tgtActor = resolveCmdActor({ uuid: targetActorUuid, id: targetActorId });
  const resolvedTgtId = targetActorId || tgtActor?.id || "";
  const resolvedTgtUuid = targetActorUuid || tgtActor?.uuid || "";

  const matchesProtege = Boolean(
    (sq.protegeActorUuid && resolvedTgtUuid && sq.protegeActorUuid === resolvedTgtUuid)
    || (sq.protegeActorId && resolvedTgtId && sq.protegeActorId === resolvedTgtId)
  );
  const r = await performCommandRoll(sq, {
    title: `Короткая Команда: ${def.label}`,
    featMode, charOverride,
    ignoreProtegePenalty: protegeFree && matchesProtege,
    ...rollOpts
  });
  if (!r) return null;

  const cmdActor = r.actor;
  const tal = detectLeadershipTalents(cmdActor).flags;
  const effRisk = r.riskInfo.effectiveRisk ?? sq.risk;
  const canVoG = useVoiceOfGod && subKind === "personal" && tal.voiceOfGod && effRisk >= 4
    && (Number(sq.voiceOfGodUsed) || 0) < voiceOfGodLimit(cmdActor);

  if (r.test.success) {
    const bonus = shortCommandBonus(subKind, r.cappedDos);
    const targetName = tgtActor?.name || "";
    await mutateSquad(squadId, s => ({
      ...s,
      presenceActive: s.role === "coordinator" ? false : true,
      commandLost: false,
      protegePenalty: protegeFree ? true : s.protegePenalty,
      voiceOfGodUsed: canVoG ? (Number(s.voiceOfGodUsed) || 0) + 1 : (Number(s.voiceOfGodUsed) || 0),
      activeCommand: {
        kind: "short", subKind,
        dos: r.cappedDos, rawDos: r.rawDos,
        generalCategory, generalCustom,
        targetActorId: resolvedTgtId,
        targetActorUuid: resolvedTgtUuid,
        targetName,
        voiceOfGod: canVoG,
        issuedAt: Date.now()
      }
    }));

    const catLabel = GENERAL_COMMAND_TYPES.find(c => c.key === generalCategory)?.label || generalCustom || "";
    const lines = [
      `${r.breakdown} → Порог: <b>${r.eff}</b>`,
      `Бросок: <b>${r.test.roll.total}</b> → <span class="roll-success">Успех: ${r.rawDos}${r.cappedDos < r.rawDos ? ` → <b>${r.cappedDos}</b> (лимит Риска ${effRisk})` : ` ${_degWord(r.cappedDos)}`}</span>${testNotes(r.test)}`,
      `<b>${esc(def.label)}:</b> +<b>${bonus}</b>${subKind === "general" ? ` (${esc(generalCustom || catLabel)})` : ""}${subKind === "personal" && targetName ? ` для <b>${esc(targetName)}</b>` : ""} до начала следующего Хода Командира.`,
      ...(r.riskInfo.notes.length ? [`<i>${r.riskInfo.notes.map(esc).join(" · ")}</i>`] : []),
      ...(canVoG ? [`<b>Глас Божий:</b> цель получает временное Очко Бесчестия на выполнение Команды!`] : []),
      ...(protegeFree ? [`<i>Протеже (Свободное действие): −30 на команды остальным подчинённым до конца боя.</i>`] : []),
      ...(featMode ? [`<i>Подвиг (Свободное действие): Командное Присутствие активировано автоматически!</i>`] : [])
    ];
    await postCommandChat(cmdActor, `${featMode ? "Подвиг · " : ""}Короткая Команда (${sq.name})`, lines, r.test.rolls);
  } else {
    const lines = [
      `${r.breakdown} → Порог: <b>${r.eff}</b>`,
      `Бросок: <b>${r.test.roll.total}</b> → <span class="roll-failure">Провал (${r.test.deg} ${_degWord(r.test.deg)})</span>${testNotes(r.test)}`
    ];
    await postCommandChat(cmdActor, `Короткая Команда — провал (${sq.name})`, lines, r.test.rolls);
  }
  return r;
}

/** 3. Детальная Команда — Шаг A: бросок Command(F)+0 (Полное действие, стр. 52). */
export async function rollDetailedCommand(squadId, rollOpts = {}) {
  const squads = loadCommandSquads();
  const sq = squads.find(s => s.id === squadId);
  if (!sq || ordersBlocked(sq)) return null;
  if (sq.role === "tamer") {
    ui.notifications?.warn("Животные не могут получать Детальные Команды (стр. 52).");
    return null;
  }
  const r = await performCommandRoll(sq, { title: "Детальная Команда", ...rollOpts });
  if (!r) return null;

  if (r.test.success) {
    await mutateSquad(squadId, s => ({
      ...s,
      presenceActive: s.role === "coordinator" ? false : true,
      commandLost: false,
      pendingDetailed: { dos: r.cappedDos, rawDos: r.rawDos, ts: Date.now() }
    }));
  }
  const lines = [
    `${r.breakdown} → Порог: <b>${r.eff}</b>`,
    `Бросок: <b>${r.test.roll.total}</b> → ${r.test.success
      ? `<span class="roll-success">Успех: доступно <b>${r.cappedDos}</b> ${_degWord(r.cappedDos)}</span>${r.cappedDos < r.rawDos ? ` (исходно ${r.rawDos}, лимит Риска)` : ""}`
      : `<span class="roll-failure">Провал (${r.test.deg} ${_degWord(r.test.deg)})</span>`}${testNotes(r.test)}`,
    ...(r.test.success ? [`Выберите эффекты в Командном Пульте и нажмите «Применить к отряду».`] : [])
  ];
  await postCommandChat(r.actor, `Детальная Команда (${sq.name})`, lines, r.test.rolls);
  return r;
}

/** 3b. Применить распределённые Успехи Детальной Команды к отряду (стр. 52). */
export async function applyDetailedCommand(squadId, picks = {}) {
  const squads = loadCommandSquads();
  const sq = squads.find(s => s.id === squadId);
  if (!sq || !sq.pendingDetailed || ordersBlocked(sq)) return null;
  if (!canManageSquad(sq)) {
    ui.notifications?.warn("Управлять этим отрядом может только Командир, Лидер или ГМ.");
    return null;
  }
  const check = validateDetailedPicks(picks, sq.pendingDetailed.dos);
  if (!check.ok) {
    ui.notifications?.warn(`Недостаточно Успехов (${check.spent} из ${sq.pendingDetailed.dos}) или не выбран ни один эффект.`);
    return null;
  }
  const actor = resolveCmdActor({ uuid: sq.commanderUuid, id: sq.commanderId });
  const effectsLog = [];

  if (picks.courage) {
    const relayRefs = [];
    const localBatch = [];
    for (const m of sq.members || []) {
      const a = resolveCmdActor(m);
      if (!a?.system?.conditions?.pinned || hasChaosRule(a, "moritat")) continue;
      if (game.user.isGM || a.isOwner) localBatch.push({ actor: a, patch: { "system.conditions.pinned": false } });
      else relayRefs.push(m.actorUuid || m.actorId);
    }
    if (localBatch.length) await batchUpdateActors(localBatch);
    if (relayRefs.length && game.users?.activeGM) {
      await sendGmRequest("whCommandActorOp", { op: "clearPinned", squadId, actorRefs: relayRefs, actorIds: relayRefs });
    }
    effectsLog.push(
      relayRefs.length && !game.users?.activeGM
        ? "Храбрость: авто-выход из Подавления/Шока/Горения, переброс Морали (для неподконтрольных бойцов требуется ГМ)."
        : "Храбрость: Подавление снято со всех подчинённых, выход из Шока и паники Горения, переброс Морали."
    );
  }

  let nextCohesion = sq.cohesion;
  if (picks.rally) {
    if (sq.cohesion < sq.baseCohesion) {
      nextCohesion = clampCohesion(Math.min(sq.baseCohesion, sq.cohesion + 5));
      effectsLog.push(`Сплочение: Слаженность ${sq.cohesion >= 0 ? "+" : ""}${sq.cohesion} → <b>${nextCohesion >= 0 ? "+" : ""}${nextCohesion}</b>.`);
    } else {
      effectsLog.push("Сплочение: Слаженность уже не ниже стартовой.");
    }
  }
  if (picks.volley) effectsLog.push("Залповый Огонь: +½ действия Прицеливания (стрелковое), цель проходит Подавление (+20 при 3+, −5 за каждые +3).");
  if (Number(picks.cover) >= 3) effectsLog.push(`Прикрытие (${picks.cover} Усп.): +${Number(picks.cover) * 3} к Избеганиям, Парирование +1 Размер, обмен Реакциями в 3 м.`);
  if (picks.onslaught) effectsLog.push("Синхронный Натиск: после рукопашной Давление свободным действием (+10 за каждого соратника в контакте).");
  if (picks.tactics) effectsLog.push(`Особая Тактика: отряд получает талант <b>${esc(picks.tactics)}</b> до след. хода командира.`);

  await mutateSquad(squadId, s => ({
    ...s,
    cohesion: nextCohesion,
    pendingDetailed: null,
    activeCommand: {
      kind: "detailed",
      dos: check.spent,
      picks: { ...picks },
      issuedAt: Date.now()
    }
  }));

  await postCommandChat(actor, `Детальная Команда применена (${sq.name})`, [
    `Потрачено Успехов: <b>${check.spent}</b> из ${sq.pendingDetailed.dos}`,
    ...effectsLog
  ]);
  return check;
}

/** 4. Предбоевой Брифинг (стр. 52): комбинированный Command(I)−10 и Logic(I)−10. */
export async function rollBriefing(squadId) {
  const squads = loadCommandSquads();
  const sq = squads.find(s => s.id === squadId);
  if (!sq || ordersBlocked(sq)) return null;
  if (sq.role === "tamer") { ui.notifications?.warn("Брифинг недоступен для Дрессировки (стр. 52)."); return null; }
  const actor = resolveCmdActor({ uuid: sq.commanderUuid, id: sq.commanderId });
  if (!actor) return null;

  const cmdBase = commandBaseThreshold(actor, { role: "commander", charOverride: "int", useLivingLegend: false });
  const intVal = charTotal(actor, "int");
  const logBonus = skillRankMod(actor, "logic");
  const fatPen = evaluateFatiguePenalty(actor, "int").penalty;
  const thrCmd = cmdBase.base - 10 + fatPen;
  const thrLog = intVal + logBonus - 10 + fatPen;

  const tCmd = await rollTest(thrCmd, testOpts(actor, "int"));
  const tLog = await rollTest(thrLog, testOpts(actor, "int"));
  const ok = tCmd.success && tLog.success;
  const combinedDos = ok ? Math.min(tCmd.deg, tLog.deg) : 0;
  const res = briefingResult(actor, combinedDos);

  if (ok && res.charges > 0) {
    await mutateSquad(squadId, s => ({ ...s, briefingCharges: res.charges, briefingDos: res.dosPerCharge }));
  }
  const lines = [
    `Command(I)−10 (Порог ${thrCmd}): бросок <b>${tCmd.roll.total}</b> — ${tCmd.success ? `<span class="roll-success">${tCmd.deg} Усп.</span>` : `<span class="roll-failure">провал</span>`}`,
    `Logic(I)−10 (Порог ${thrLog}): бросок <b>${tLog.roll.total}</b> — ${tLog.success ? `<span class="roll-success">${tLog.deg} Усп.</span>` : `<span class="roll-failure">провал</span>`}`,
    ok
      ? `<b>Брифинг успешен:</b> сохранено <b>${res.charges}</b> ход(ов) Короткой Команды по <b>${res.dosPerCharge}</b> Усп. (½I.b ▼).`
      : `<span class="roll-failure">Брифинг не удался — обе проверки должны быть успешны.</span>`
  ];
  await postCommandChat(actor, `Предбоевой Брифинг (${sq.name})`, lines, [...tCmd.rolls, ...tLog.rolls]);
  return { ok, ...res };
}

/** 4b. Потратить 1 заряд Брифинга на Короткую Команду (стр. 52). */
export async function spendBriefingCharge(squadId, {
  subKind = "inspire",
  generalCategory = "attack",
  generalCustom = "",
  targetActorId = "",
  targetActorUuid = ""
} = {}) {
  const squads = loadCommandSquads();
  const sq = squads.find(s => s.id === squadId);
  if (!sq || !canManageSquad(sq)) {
    ui.notifications?.warn("Управлять этим отрядом может только Командир, Лидер или ГМ.");
    return false;
  }
  if (ordersBlocked(sq, true)) return false;
  if ((Number(sq.briefingCharges) || 0) <= 0) {
    ui.notifications?.warn("Нет зарядов Брифинга.");
    return false;
  }
  if (!game.user.isGM) {
    return Boolean(await sendGmRequest("whCommandReq", {
      op: "spendBriefing", squadId, subKind, generalCategory, generalCustom, targetActorId, targetActorUuid
    }));
  }
  const def = SHORT_COMMANDS[subKind] || SHORT_COMMANDS.inspire;
  const tgtActor = resolveCmdActor({ uuid: targetActorUuid, id: targetActorId });
  const targetName = tgtActor?.name || "";
  const spent = await mutateSquad(squadId, s => {
    if (!(Number(s.briefingCharges) > 0) || !canManageSquad(s)) return false;
    const dos = Math.max(1, Number(s.briefingDos) || 1);
    return {
      ...s,
      briefingCharges: Number(s.briefingCharges) - 1,
      activeCommand: {
        kind: "short", subKind, dos, rawDos: dos,
        generalCategory, generalCustom,
        targetActorId: targetActorId || tgtActor?.id || "",
        targetActorUuid: targetActorUuid || tgtActor?.uuid || "",
        targetName,
        fromBriefing: true, issuedAt: Date.now()
      }
    };
  });
  if (!spent) {
    ui.notifications?.warn("Заряд Брифинга уже потрачен.");
    return false;
  }
  const dos = spent.activeCommand.dos;
  const bonus = shortCommandBonus(subKind, dos);
  const actor = resolveCmdActor({ uuid: sq.leaderUuid || sq.commanderUuid, id: sq.leaderId || sq.commanderId });
  await postCommandChat(actor, `Брифинг — ${def.label} (${sq.name})`, [
    `Потрачен 1 заряд Брифинга (осталось <b>${spent.briefingCharges}</b>).`,
    `<b>${esc(def.label)}:</b> +<b>${bonus}</b> (${dos} Усп. от Брифинга)${targetName ? ` для <b>${esc(targetName)}</b>` : ""} на 1 Ход.`
  ]);
  return true;
}
