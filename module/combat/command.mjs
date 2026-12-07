// module/combat/command.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Движок Командования (DoomBC Corebook, стр. 51–52, 89–90).
//  Хранение отрядов в мировой настройке `commandSquads` + прозрачная синхронизация
//  для игроков-командиров через user-флаг `commandReq` (как в Нексусе Сцен).
// ═════════════════════════════════════════════════════════════════════════════

import {
  COMMAND_PRESENCES, SHORT_COMMANDS, DETAILED_COMMANDS, RISK_LEVELS,
  SPECIAL_TACTICS_TALENTS, GENERAL_COMMAND_TYPES,
  detectLeadershipTalents, commandBaseThreshold, subordinateCap, skillRankMod,
  effectiveCohesionMod, clampCohesion, clampStartCohesion,
  resolveRiskCap, applyRiskCap, shortCommandBonus, validateDetailedPicks,
  briefingResult, adjutantRerollLimit, voiceOfGodLimit,
  evaluateSubordinateCommand, charTotal, charBonus, volleyPinningMod
} from "../constants/command.mjs";
import { rollTest, testOpts, testNotes } from "../helpers/test.mjs";
import { _degWord, chatMode, applyChatMode } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { esc } from "../helpers/html.mjs";
import { sendGmRequest, registerGmRequestHandler, installGmRelay, isPlainObject } from "../helpers/socket-auth.mjs";
import { evaluateFatiguePenalty } from "../automation/combat/reaction-tracker.mjs";

const NS = "warhammer-dbc";
export const COMMAND_SETTING = "commandSquads";
const VALID_ROLES = new Set(["commander", "coordinator", "tamer"]);
const VALID_PRESENCE_MODES = new Set(["extreme", "concentrate", "willpower"]);

function _clampInt(v, lo, hi, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

function _sanitizeSquadPayload(raw, prev = null) {
  if (!isPlainObject(raw)) return null;
  const id = typeof raw.id === "string" && /^[A-Za-z0-9_-]{1,48}$/.test(raw.id)
    ? raw.id
    : (prev?.id || foundry.utils.randomID(10));
  const commanderId = typeof raw.commanderId === "string" ? raw.commanderId.slice(0, 48) : (prev?.commanderId || "");
  const leaderId = typeof raw.leaderId === "string" ? raw.leaderId.slice(0, 48) : (prev?.leaderId || "");
  const cmdActor = commanderId ? game.actors?.get(commanderId) : null;
  const hasCam = cmdActor ? detectLeadershipTalents(cmdActor).flags.camaraderie : false;
  const baseCohesion = clampStartCohesion(Number(raw.baseCohesion ?? prev?.baseCohesion ?? 10) || 10, hasCam);
  const cohesion = clampCohesion(Number(raw.cohesion ?? prev?.cohesion ?? baseCohesion) || 0);
  const role = VALID_ROLES.has(raw.role) ? raw.role : (prev?.role || "commander");
  const presenceMode = VALID_PRESENCE_MODES.has(raw.presenceMode) ? raw.presenceMode : (prev?.presenceMode || "extreme");

  let pendingDetailed = null;
  if (isPlainObject(raw.pendingDetailed)) {
    pendingDetailed = {
      dos: _clampInt(raw.pendingDetailed.dos, 0, 30, 0),
      rawDos: _clampInt(raw.pendingDetailed.rawDos, 0, 30, 0),
      ts: _clampInt(raw.pendingDetailed.ts, 0, Number.MAX_SAFE_INTEGER, Date.now())
    };
  }

  let activeCommand = null;
  if (isPlainObject(raw.activeCommand)) {
    const ac = raw.activeCommand;
    const kind = ac.kind === "detailed" ? "detailed" : "short";
    activeCommand = {
      kind,
      subKind: typeof ac.subKind === "string" ? ac.subKind.slice(0, 32) : "",
      dos: _clampInt(ac.dos, 0, 30, 0),
      rawDos: _clampInt(ac.rawDos, 0, 30, 0),
      generalCategory: typeof ac.generalCategory === "string" ? ac.generalCategory.slice(0, 32) : "",
      generalCustom: typeof ac.generalCustom === "string" ? ac.generalCustom.slice(0, 80) : "",
      targetActorId: typeof ac.targetActorId === "string" ? ac.targetActorId.slice(0, 48) : "",
      targetName: typeof ac.targetName === "string" ? ac.targetName.slice(0, 120) : "",
      voiceOfGod: Boolean(ac.voiceOfGod),
      fromBriefing: Boolean(ac.fromBriefing),
      issuedAt: _clampInt(ac.issuedAt, 0, Number.MAX_SAFE_INTEGER, Date.now()),
      ...(isPlainObject(ac.picks) ? {
        picks: {
          courage: Boolean(ac.picks.courage),
          rally: Boolean(ac.picks.rally),
          volley: Boolean(ac.picks.volley),
          cover: _clampInt(ac.picks.cover, 0, 15, 0),
          onslaught: Boolean(ac.picks.onslaught),
          tactics: typeof ac.picks.tactics === "string" ? ac.picks.tactics.slice(0, 80) : ""
        }
      } : {})
    };
  }

  const members = [];
  const seenMembers = new Set();
  for (const m of (Array.isArray(raw.members) ? raw.members.slice(0, 50) : [])) {
    if (!isPlainObject(m) || typeof m.actorId !== "string" || !m.actorId || seenMembers.has(m.actorId)) continue;
    seenMembers.add(m.actorId);
    members.push({
      actorId: m.actorId.slice(0, 48),
      refusesAuthority: Boolean(m.refusesAuthority),
      moraleBroken: Boolean(m.moraleBroken),
      singing: Boolean(m.singing),
      adjutant: Boolean(m.adjutant),
      backToBack: Boolean(m.backToBack)
    });
  }

  return {
    id,
    name: String(raw.name || prev?.name || "Отряд").trim().slice(0, 120),
    role,
    commanderId,
    leaderId,
    baseCohesion,
    cohesion,
    risk: _clampInt(raw.risk, 1, 5, prev?.risk ?? 3),
    presenceActive: Boolean(raw.presenceActive),
    presenceMode,
    warChantActive: Boolean(raw.warChantActive),
    commandLost: Boolean(raw.commandLost),
    heroicEndRounds: _clampInt(raw.heroicEndRounds, 0, 20, 0),
    protegePenalty: Boolean(raw.protegePenalty),
    protegeActorId: typeof raw.protegeActorId === "string" ? raw.protegeActorId.slice(0, 48) : "",
    briefingCharges: _clampInt(raw.briefingCharges, 0, 20, 0),
    briefingDos: _clampInt(raw.briefingDos, 1, 20, 1),
    adjutantUsed: _clampInt(raw.adjutantUsed, 0, 10, 0),
    voiceOfGodUsed: _clampInt(raw.voiceOfGodUsed, 0, 10, 0),
    pendingDetailed,
    activeCommand,
    members
  };
}

let _refreshers = new Set();
export function registerCommandRefresher(fn) { _refreshers.add(fn); }
export function notifyCommandRefresh() {
  for (const fn of _refreshers) { try { fn(); } catch (e) {} }
}

/** Прочитать все отряды из настройки мира. */
export function loadCommandSquads() {
  try {
    const raw = game.settings.get(NS, COMMAND_SETTING);
    return Array.isArray(raw) ? foundry.utils.deepClone(raw) : [];
  } catch (e) { return []; }
}

/** Создать структуру нового отряда по умолчанию. */
export function createSquadTemplate({ name = "Новый отряд", commanderId = "", leaderId = "", role = "commander", baseCohesion = 10, risk = 3 } = {}) {
  const cmdActor = commanderId ? game.actors?.get(commanderId) : null;
  const hasCam = cmdActor ? detectLeadershipTalents(cmdActor).flags.camaraderie : false;
  const startC = clampStartCohesion(baseCohesion, hasCam);
  return {
    id: foundry.utils.randomID(10),
    name: String(name || "Новый отряд").trim(),
    role,               // "commander" | "coordinator" | "tamer"
    commanderId: commanderId || "",
    leaderId: leaderId || "",
    baseCohesion: startC,
    cohesion: startC,
    risk: Math.max(1, Math.min(5, Number(risk) || 3)),
    presenceActive: false,
    presenceMode: "extreme", // "extreme" | "concentrate" | "willpower"
    warChantActive: false,
    commandLost: false,
    heroicEndRounds: 0,
    protegePenalty: false,   // штраф −30 другим до конца боя после Свободной Личной Команды Протеже
    protegeActorId: "",
    briefingCharges: 0,
    briefingDos: 1,
    adjutantUsed: 0,
    voiceOfGodUsed: 0,
    pendingDetailed: null,   // { dos, rawDos, issuedRound } — ждёт распределения Успехов
    activeCommand: null,     // { kind: "short"|"detailed", subKind, dos, generalCategory, generalCustom, targetActorId, voiceOfGod, picks, issuedAt }
    members: []              // [{ actorId, refusesAuthority, moraleBroken, singing, adjutant, backToBack }]
  };
}

/** Может ли текущий пользователь управлять данным отрядом (ГМ или владелец Командира/Лидера). */
export function canManageSquad(squad, user = game.user) {
  if (!user) return false;
  if (user.isGM) return true;
  if (!squad) return false;
  const cmd = squad.commanderId ? game.actors?.get(squad.commanderId) : null;
  const ldr = squad.leaderId ? game.actors?.get(squad.leaderId) : null;
  return !!(cmd?.testUserPermission?.(user, "OWNER") || ldr?.testUserPermission?.(user, "OWNER"));
}

/**
 * Сохранить массив отрядов: ГМ пишет напрямую в настройку мира;
 * игрок-командир отправляет запрос активному ГМу через аутентифицированный GM-релей (`whCommandReq`).
 */
export async function saveCommandSquads(squads, { deleteId = "", deleteIds = null } = {}) {
  if (game.user.isGM) {
    await game.settings.set(NS, COMMAND_SETTING, squads);
    notifyCommandRefresh();
    return true;
  }
  if (!game.users.activeGM) {
    ui.notifications?.warn("Для сохранения состояния отряда нужен активный ГМ в сети.");
    return false;
  }
  const prev = loadCommandSquads();
  const nextIds = new Set((Array.isArray(squads) ? squads : []).map(s => s?.id).filter(Boolean));
  const autoDeleted = prev
    .filter(s => s?.id && canManageSquad(s) && !nextIds.has(s.id))
    .map(s => s.id);
  const delList = [...new Set([
    ...autoDeleted,
    ...(Array.isArray(deleteIds) ? deleteIds : []),
    ...(deleteId ? [deleteId] : [])
  ].filter(id => typeof id === "string" && id))];
  const payload = {
    ts: Date.now(),
    squads: Array.isArray(squads) ? squads : [],
    ...(delList.length ? { deleteId: delList[0], deleteIds: delList } : {})
  };
  return Boolean(await sendGmRequest("whCommandReq", payload));
}

/** Точечное обновление одного отряда по id. */
export async function mutateSquad(squadId, mutator) {
  const squads = loadCommandSquads();
  const idx = squads.findIndex(s => s.id === squadId);
  if (idx < 0) return null;
  if (!canManageSquad(squads[idx])) {
    ui.notifications?.warn("Управлять этим отрядом может только Командир, Лидер или ГМ.");
    return null;
  }
  const updated = mutator(squads[idx], squads) ?? squads[idx];
  squads[idx] = updated;
  await saveCommandSquads(squads);
  return updated;
}

/** Сводные бонусы Командования для любого актёра (вызывается из атаки, защиты, тестов, страха). */
export function getCommandModifiers(actor, ctx = {}) {
  const squads = loadCommandSquads();
  return evaluateSubordinateCommand(squads, actor, ctx, (id) => game.actors?.get(id) || null);
}

/** Все отряды, где актёр — Командир или Лидер. */
export function squadsLedBy(actor) {
  if (!actor) return [];
  return loadCommandSquads().filter(s => s.commanderId === actor.id || s.leaderId === actor.id);
}

/** Все отряды, где актёр — подчинённый. */
export function squadsForMember(actor) {
  if (!actor) return [];
  return loadCommandSquads().filter(s => (s.members || []).some(m => m.actorId === actor.id));
}

async function _applyCommandReq(req, user) {
  if (!req || !user || game.user !== game.users.activeGM) return;
  const current = loadCommandSquads();
  const byId = new Map(current.map(s => [s.id, s]));
  let changed = false;

  const delIds = new Set();
  if (typeof req.deleteId === "string" && req.deleteId) delIds.add(req.deleteId);
  if (Array.isArray(req.deleteIds)) {
    for (const d of req.deleteIds) if (typeof d === "string" && d) delIds.add(d);
  }
  for (const dId of delIds) {
    const prev = byId.get(dId);
    if (prev && canManageSquad(prev, user)) {
      byId.delete(dId);
      changed = true;
    }
  }

  if (Array.isArray(req.squads)) {
    for (const rawSq of req.squads.slice(0, 50)) {
      if (!isPlainObject(rawSq)) continue;
      const prev = typeof rawSq.id === "string" ? byId.get(rawSq.id) : null;
      if (prev && canManageSquad(prev, user)) {
        const clean = _sanitizeSquadPayload(rawSq, prev);
        if (clean) { byId.set(clean.id, clean); changed = true; }
      } else if (!prev && canManageSquad(rawSq, user)) {
        const clean = _sanitizeSquadPayload(rawSq, null);
        if (clean) { byId.set(clean.id, clean); changed = true; }
      }
    }
  }
  if (changed) {
    await game.settings.set(NS, COMMAND_SETTING, [...byId.values()]);
  }
}

async function _applyCommandActorOp(req, user) {
  if (!isPlainObject(req) || !user || game.user !== game.users.activeGM) return;
  const sq = loadCommandSquads().find(s => s.id === req.squadId);
  if (!sq || !canManageSquad(sq, user)) return;
  const memberIds = new Set((sq.members || []).map(m => m.actorId));

  if (req.op === "clearPinned" && Array.isArray(req.actorIds)) {
    for (const aid of req.actorIds.slice(0, 50)) {
      if (typeof aid !== "string" || !memberIds.has(aid)) continue;
      const a = game.actors?.get(aid);
      if (a?.system?.conditions?.pinned) {
        await a.update({ "system.conditions.pinned": false });
      }
    }
  } else if (req.op === "healHordePsych" && typeof req.hordeId === "string" && memberIds.has(req.hordeId)) {
    const horde = game.actors?.get(req.hordeId);
    if (!horde || horde.type !== "horde") return;
    const psych = Math.max(0, Number(horde.system?.psychDamage) || 0);
    const magVal = Number(horde.system?.magnitude?.value) || 0;
    const magStart = Number(horde.system?.magnitude?.start) || magVal;
    const reqHeal = _clampInt(req.healed, 0, Math.min(psych, 30), 0);
    if (reqHeal > 0) {
      await horde.update({
        "system.psychDamage": Math.max(0, psych - reqHeal),
        "system.magnitude.value": Math.min(magStart, magVal + reqHeal)
      });
    }
  }
}

/** Зарегистрировать настройку мира и приём запросов от игроков-командиров (на init). */
export function registerCommandSystem() {
  game.settings.register(NS, COMMAND_SETTING, {
    scope: "world", config: false, type: Array, default: [],
    onChange: () => notifyCommandRefresh()
  });

  installGmRelay();
  registerGmRequestHandler("whCommandReq", async (req, user) => {
    try { await _applyCommandReq(req, user); }
    catch (e) { console.error("Warhammer DBC | Командование whCommandReq:", e); }
  });
  registerGmRequestHandler("whCommandActorOp", async (req, user) => {
    try { await _applyCommandActorOp(req, user); }
    catch (e) { console.error("Warhammer DBC | Командование whCommandActorOp:", e); }
  });

  // Совместимость со старыми запросами через user-флаг commandReq
  Hooks.on("updateUser", async (user, changes) => {
    try {
      const req = foundry.utils.getProperty(changes, `flags.${NS}.commandReq`);
      if (!req || game.user !== game.users.activeGM) return;
      await user.unsetFlag(NS, "commandReq");
      await _applyCommandReq(req, user);
    } catch (e) { console.error("Warhammer DBC | Командование updateUser:", e); }
  });
}

// ── Вспомогательная отправка карточек в чат ─────────────────────────────────

async function postCommandChat(actor, title, lines, rolls = [], extraHtml = "") {
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result wh-cmd-card">
      <div class="roll-header">${rollIcon("crown", "#f0c869")}${esc(title)}${actor ? ` — ${esc(actor.name)}` : ""}</div>
      ${lines.map(l => `<div class="roll-threshold">${l}</div>`).join("")}
      ${extraHtml}
    </div>`,
    rolls,
    sound: rolls.length ? CONFIG.sounds.dice : undefined
  }, chatMode()));
}

/**
 * Базовый бросок теста Командования (учитывает Слаженность, Риск, таланты Лидерства, Протеже, Дрессировку).
 */
export async function performCommandRoll(squad, {
  title = "Командование",
  charOverride = "",
  featMode = false,
  extraMod = 0,
  rancor = false,
  useEloquence = true,
  useLivingLegend = true,
  ignoreProtegePenalty = false,
  mode = "normal"
} = {}) {
  const actor = game.actors?.get(squad.commanderId);
  if (!actor) { ui.notifications?.warn("Выберите Командира отряда."); return null; }

  const role = squad.role || "commander";
  const baseInfo = commandBaseThreshold(actor, { role, charOverride, featMode, useLivingLegend });
  const cohMod = effectiveCohesionMod(squad.cohesion, role);
  const riskInfo = resolveRiskCap(actor, { role, risk: squad.risk, rancor, useEloquence });
  const protPen = (squad.protegePenalty && !ignoreProtegePenalty) ? -30 : 0;

  const fatiguePen = evaluateFatiguePenalty(actor, baseInfo.charKey).penalty;
  const eff = baseInfo.base + cohMod + riskInfo.testBonus + protPen + fatiguePen + (Number(extraMod) || 0);

  const test = await rollTest(eff, { ...testOpts(actor, baseInfo.charKey), mode });
  const rawDos = test.success ? test.deg : 0;
  const cappedDos = test.success ? applyRiskCap(rawDos, riskInfo.maxDos) : 0;

  const breakdown = [
    `${baseInfo.charAbbr} ${baseInfo.charVal}${baseInfo.rankMod ? ` ${baseInfo.rankMod >= 0 ? "+" : "−"}${Math.abs(baseInfo.rankMod)} (${baseInfo.skillKey === "survival" ? "Survival" : "Command"})` : " (+0)"}`,
    cohMod ? `Слаженность ${cohMod >= 0 ? "+" : "−"}${Math.abs(cohMod)}${role === "coordinator" ? " (Коорд.)" : ""}` : "",
    riskInfo.testBonus ? `Таланты +${riskInfo.testBonus}` : "",
    protPen ? `Протеже −30` : "",
    fatiguePen ? `Усталость −10` : "",
    extraMod ? `Мод. ${extraMod >= 0 ? "+" : "−"}${Math.abs(extraMod)}` : ""
  ].filter(Boolean).join(" · ");

  return {
    actor, test, eff, rawDos, cappedDos,
    riskInfo, baseInfo, cohMod, breakdown, title
  };
}

// ── Основные боевые действия Командования ───────────────────────────────────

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
  featMode = false,
  charOverride = "",
  protegeFree = false,
  useVoiceOfGod = false,
  ...rollOpts
} = {}) {
  const squads = loadCommandSquads();
  const sq = squads.find(s => s.id === squadId);
  if (!sq) return null;
  const def = SHORT_COMMANDS[subKind] || SHORT_COMMANDS.inspire;
  if (subKind === "personal" && !targetActorId) {
    targetActorId = sq.members?.[0]?.actorId || "";
  }
  const r = await performCommandRoll(sq, {
    title: `Короткая Команда: ${def.label}`,
    featMode, charOverride,
    ignoreProtegePenalty: protegeFree && targetActorId === sq.protegeActorId,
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
    const targetName = targetActorId ? (game.actors?.get(targetActorId)?.name || "") : "";
    await mutateSquad(squadId, s => ({
      ...s,
      presenceActive: s.role === "coordinator" ? false : true,
      commandLost: false,
      protegePenalty: protegeFree ? true : s.protegePenalty,
      voiceOfGodUsed: canVoG ? (Number(s.voiceOfGodUsed) || 0) + 1 : (Number(s.voiceOfGodUsed) || 0),
      activeCommand: {
        kind: "short", subKind,
        dos: r.cappedDos, rawDos: r.rawDos,
        generalCategory, generalCustom, targetActorId, targetName,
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
  if (!sq) return null;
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
  if (!sq || !sq.pendingDetailed) return null;
  const check = validateDetailedPicks(picks, sq.pendingDetailed.dos);
  if (!check.ok) {
    ui.notifications?.warn(`Недостаточно Успехов (${check.spent} из ${sq.pendingDetailed.dos}) или не выбран ни один эффект.`);
    return null;
  }
  const actor = game.actors?.get(sq.commanderId);
  const effectsLog = [];

  // Храбрость (1 Усп.): автоматически снимает Подавление (pinned) с подчинённых (свои — сразу, чужие — через ГМа)!
  if (picks.courage) {
    const relayIds = [];
    for (const m of sq.members || []) {
      const a = game.actors?.get(m.actorId);
      if (!a?.system?.conditions?.pinned) continue;
      if (game.user.isGM || a.isOwner) await a.update({ "system.conditions.pinned": false });
      else relayIds.push(m.actorId);
    }
    if (relayIds.length && game.users?.activeGM) {
      await sendGmRequest("whCommandActorOp", { op: "clearPinned", squadId, actorIds: relayIds });
    }
    effectsLog.push(
      relayIds.length && !game.users?.activeGM
        ? "Храбрость: авто-выход из Подавления/Шока/Горения, переброс Морали (для неподконтрольных бойцов требуется ГМ)."
        : "Храбрость: Подавление снято со всех подчинённых, выход из Шока и паники Горения, переброс Морали."
    );
  }

  // Сплочение (2 Усп.): +5 к Слаженности, если ниже стартовой на миссию.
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
  if (!sq) return null;
  if (sq.role === "tamer") { ui.notifications?.warn("Брифинг недоступен для Дрессировки (стр. 52)."); return null; }
  const actor = game.actors?.get(sq.commanderId);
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
export async function spendBriefingCharge(squadId, { subKind = "inspire", generalCategory = "attack", generalCustom = "", targetActorId = "" } = {}) {
  const squads = loadCommandSquads();
  const sq = squads.find(s => s.id === squadId);
  if (!sq || (Number(sq.briefingCharges) || 0) <= 0) {
    ui.notifications?.warn("Нет зарядов Брифинга.");
    return false;
  }
  const def = SHORT_COMMANDS[subKind] || SHORT_COMMANDS.inspire;
  const dos = Math.max(1, Number(sq.briefingDos) || 1);
  const bonus = shortCommandBonus(subKind, dos);
  const targetName = targetActorId ? (game.actors?.get(targetActorId)?.name || "") : "";
  await mutateSquad(squadId, s => ({
    ...s,
    briefingCharges: Math.max(0, (Number(s.briefingCharges) || 0) - 1),
    activeCommand: {
      kind: "short", subKind, dos, rawDos: dos,
      generalCategory, generalCustom, targetActorId, targetName,
      fromBriefing: true, issuedAt: Date.now()
    }
  }));
  const actor = game.actors?.get(sq.leaderId || sq.commanderId);
  await postCommandChat(actor, `Брифинг — ${def.label} (${sq.name})`, [
    `Потрачен 1 заряд Брифинга (осталось <b>${sq.briefingCharges - 1}</b>).`,
    `<b>${esc(def.label)}:</b> +<b>${bonus}</b> (${dos} Усп. от Брифинга)${targetName ? ` для <b>${esc(targetName)}</b>` : ""} на 1 Ход.`
  ]);
  return true;
}

/** 5. Приказ подчинения (Свободное действие, Command(F)+0 vs W+0, стр. 51). */
export async function rollObedienceOrder(squadId, targetActorId) {
  const sq = loadCommandSquads().find(s => s.id === squadId);
  if (!sq) return null;
  if (sq.role === "coordinator") {
    ui.notifications?.warn("Координатор не может заставить подчинённого приказом (стр. 51).");
    return null;
  }
  const cmd = game.actors?.get(sq.commanderId);
  const sub = game.actors?.get(targetActorId);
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
  const cmd = game.actors?.get(sq.commanderId);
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
export async function rollBrokenSquadTest(squadId, memberActorId, commanderIntimidateDos = 0) {
  const sq = loadCommandSquads().find(s => s.id === squadId);
  if (!sq) return null;
  const sub = game.actors?.get(memberActorId);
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
    ? `<span class="roll-success">Авто-успех (В Самое Пекло)!</span>`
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
    await mutateSquad(squadId, s => ({
      ...s,
      members: s.members.map(m => m.actorId === memberActorId ? { ...m, moraleBroken: true } : m)
    }));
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
  const cmd = game.actors?.get(sq.commanderId);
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
export async function rollHordePsychRecovery(squadId, hordeActorId) {
  const sq = loadCommandSquads().find(s => s.id === squadId);
  const horde = game.actors?.get(hordeActorId);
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
      relayedHeal = Boolean(await sendGmRequest("whCommandActorOp", { op: "healHordePsych", squadId, hordeId: hordeActorId, healed }));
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
  const cmd = game.actors?.get(sq.commanderId);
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
export async function triggerFieldExecution(squadId, victimActorId) {
  const sq = loadCommandSquads().find(s => s.id === squadId);
  if (!sq) return null;
  const cmd = game.actors?.get(sq.commanderId);
  const vic = game.actors?.get(victimActorId);
  if (!cmd) return null;
  const relayIds = [];
  for (const m of sq.members || []) {
    if (m.actorId === victimActorId) continue;
    const a = game.actors?.get(m.actorId);
    if (!a?.system?.conditions?.pinned) continue;
    if (game.user.isGM || a.isOwner) await a.update({ "system.conditions.pinned": false });
    else relayIds.push(m.actorId);
  }
  if (relayIds.length && game.users?.activeGM) {
    await sendGmRequest("whCommandActorOp", { op: "clearPinned", squadId, actorIds: relayIds });
  }
  await mutateSquad(squadId, s => ({
    ...s,
    members: s.members.map(m => m.actorId === victimActorId ? m : { ...m, moraleBroken: false })
  }));
  await postCommandChat(cmd, `Полевая Казнь (${sq.name})`, [
    `Командир подаёт жестокий пример${vic ? ` (${esc(vic.name)})` : ""}.`,
    `<span class="roll-success">Все остальные подчинённые немедленно выходят из Шока, Подавления, запугивания и паники, прекращая отступление!</span>`
  ]);
  return true;
}

/** 13. Хук начала Хода в бою (вызывается из module/combat/turn-effects.mjs на активном ГМе). */
export async function onCommandTurnStart(actor) {
  if (!actor || game.users.activeGM?.id !== game.user.id) return [];
  const squads = loadCommandSquads();
  if (!squads.length) return [];
  let dirty = false;
  const notes = [];

  for (const sq of squads) {
    // 1) Начало хода Командира — истекают Короткая/Детальная Команды («до начала следующего Хода Командира»).
    if (sq.commanderId === actor.id) {
      if (sq.activeCommand) {
        sq.activeCommand = null;
        dirty = true;
        notes.push(`Командование (${esc(sq.name)}): предыдущая Команда завершилась (можно отдать новую).`);
      }
      if (sq.pendingDetailed) { sq.pendingDetailed = null; dirty = true; }
      if (Number(sq.heroicEndRounds) > 0) {
        sq.heroicEndRounds -= 1;
        dirty = true;
        if (sq.heroicEndRounds <= 0) {
          sq.commandLost = true;
          sq.presenceActive = false;
          notes.push(`Героический Конец (${esc(sq.name)}) завершился — Командование утрачено.`);
        } else {
          notes.push(`Героический Конец (${esc(sq.name)}): осталось раундов — <b>${sq.heroicEndRounds}</b>.`);
        }
      }
    }
    // 2) Начало хода подчинённого — снимаем 1-раундовую блокировку после провала Морали
    //    и напоминаем про Сломленный Отряд при отрицательной Слаженности.
    const mem = (sq.members || []).find(m => m.actorId === actor.id);
    if (mem) {
      if (mem.moraleBroken) {
        mem.moraleBroken = false;
        dirty = true;
        notes.push(`Командование (${esc(sq.name)}): восстановлена способность получать Команды.`);
      }
      if (sq.cohesion < 0 && !sq.commandLost) {
        notes.push(`⚠️ <b>Сломленный Отряд</b> (${esc(sq.name)}, Слаженность ${sq.cohesion}): если отряд проигрывает бой, пройдите тест Морали W+0.`);
      }
      // Укрепление Морали позволяет сбрасывать Подавление в начале Хода (стр. 52).
      if (sq.activeCommand?.kind === "short" && sq.activeCommand?.subKind === "morale" && actor.system?.conditions?.pinned) {
        const bonus = shortCommandBonus("morale", sq.activeCommand.dos);
        notes.push(`Укрепление Морали (+${bonus}): можно попытаться сбросить Подавление/Шок прямо в начале Хода!`);
      }
    }
  }
  if (dirty) await game.settings.set(NS, COMMAND_SETTING, squads);
  return notes;
}

/** Сброс боевого состояния отряда (конец боя): снимает Присутствие, активные Команды, счётчики за бой. */
export async function resetSquadCombat(squadId) {
  return mutateSquad(squadId, s => ({
    ...s,
    presenceActive: false,
    warChantActive: false,
    commandLost: false,
    heroicEndRounds: 0,
    protegePenalty: false,
    adjutantUsed: 0,
    voiceOfGodUsed: 0,
    pendingDetailed: null,
    activeCommand: null,
    members: (s.members || []).map(m => ({ ...m, moraleBroken: false, singing: false, backToBack: false }))
  }));
}

export {
  COMMAND_PRESENCES, SHORT_COMMANDS, DETAILED_COMMANDS, RISK_LEVELS,
  SPECIAL_TACTICS_TALENTS, GENERAL_COMMAND_TYPES,
  subordinateCap, detectLeadershipTalents, effectiveCohesionMod,
  resolveRiskCap, clampCohesion, clampStartCohesion,
  adjutantRerollLimit, voiceOfGodLimit, volleyPinningMod
};
