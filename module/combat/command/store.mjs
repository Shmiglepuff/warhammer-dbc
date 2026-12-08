// module/combat/command/store.mjs
// Хранение отрядов Командования в настройке мира, права доступа, разрешение акторов/токенов и атомарный GM-релей.

import {
  detectLeadershipTalents, clampCohesion, clampStartCohesion,
  evaluateSubordinateCommand
} from "../../constants/command.mjs";
import { resolveActor } from "../../helpers/actor-resolve.mjs";
import { sendGmRequest, registerGmRequestHandler, installGmRelay, isPlainObject } from "../../helpers/socket-auth.mjs";

const NS = "warhammer-dbc";
export const COMMAND_SETTING = "commandSquads";
const VALID_ROLES = new Set(["commander", "coordinator", "tamer"]);
const VALID_PRESENCE_MODES = new Set(["extreme", "concentrate", "willpower"]);
const MEMBER_PATCH_KEYS = new Set(["refusesAuthority", "moraleBroken", "singing", "adjutant", "backToBack"]);

function _clampInt(v, lo, hi, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

/** Разрешить актора по UUID (включая непривязанный токен) или ID. */
export function resolveCmdActor(ref) {
  if (!ref) return null;
  if (typeof ref === "object") {
    return resolveActor({
      uuid: ref.actorUuid || ref.uuid || "",
      id: ref.actorId || ref.id || ""
    });
  }
  const s = String(ref).trim();
  if (!s) return null;
  return s.includes(".") ? resolveActor({ uuid: s }) : resolveActor({ id: s });
}

/** Соответствует ли запись участника отряда конкретному актору (с учётом непривязанных токенов по uuid). */
export function memberMatchesActor(m, actorOrRef) {
  if (!m || !actorOrRef) return false;
  if (typeof actorOrRef === "object") {
    const aUuid = actorOrRef.uuid || actorOrRef.actorUuid || "";
    const aId   = actorOrRef.id   || actorOrRef.actorId   || "";
    if (m.actorUuid && aUuid) return m.actorUuid === aUuid;
    return Boolean(m.actorId && aId && m.actorId === aId);
  }
  const s = String(actorOrRef).trim();
  if (!s) return false;
  if (m.actorUuid && m.actorUuid === s) return true;
  return Boolean(m.actorId && m.actorId === s);
}

/** Проверить, является ли актор Командиром или Лидером данного отряда. */
export function isSquadLeaderActor(sq, actor) {
  if (!sq || !actor) return false;
  if (sq.commanderUuid && actor.uuid && sq.commanderUuid === actor.uuid) return true;
  if (sq.leaderUuid && actor.uuid && sq.leaderUuid === actor.uuid) return true;
  return sq.commanderId === actor.id || sq.leaderId === actor.id;
}

function _sanitizeSquadPayload(raw, prev = null) {
  if (!isPlainObject(raw)) return null;
  const id = typeof raw.id === "string" && /^[A-Za-z0-9_-]{1,48}$/.test(raw.id)
    ? raw.id
    : (prev?.id || foundry.utils.randomID(10));
  const commanderId = typeof raw.commanderId === "string" ? raw.commanderId.slice(0, 48) : (prev?.commanderId || "");
  const commanderUuid = typeof raw.commanderUuid === "string" ? raw.commanderUuid.slice(0, 160) : (prev?.commanderUuid || "");
  const leaderId = typeof raw.leaderId === "string" ? raw.leaderId.slice(0, 48) : (prev?.leaderId || "");
  const leaderUuid = typeof raw.leaderUuid === "string" ? raw.leaderUuid.slice(0, 160) : (prev?.leaderUuid || "");
  const cmdActor = resolveCmdActor({ uuid: commanderUuid, id: commanderId });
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
      targetActorUuid: typeof ac.targetActorUuid === "string" ? ac.targetActorUuid.slice(0, 160) : "",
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
    if (!isPlainObject(m)) continue;
    const rawId   = typeof m.actorId === "string" ? m.actorId.slice(0, 48) : "";
    const rawUuid = typeof m.actorUuid === "string" ? m.actorUuid.slice(0, 160) : "";
    const dedupKey = rawUuid || rawId;
    if (!dedupKey || seenMembers.has(dedupKey)) continue;
    seenMembers.add(dedupKey);
    const resolved = !rawUuid && rawId ? resolveCmdActor({ id: rawId }) : null;
    const actorUuid = rawUuid || (resolved?.uuid || "");
    const actorId = rawId || (resolveCmdActor({ uuid: rawUuid })?.id || "");
    members.push({
      actorId,
      actorUuid,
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
    commanderUuid,
    leaderId,
    leaderUuid,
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
    protegeActorUuid: typeof raw.protegeActorUuid === "string" ? raw.protegeActorUuid.slice(0, 160) : "",
    briefingCharges: _clampInt(raw.briefingCharges, 0, 20, 0),
    briefingDos: _clampInt(raw.briefingDos, 1, 20, 1),
    adjutantUsed: _clampInt(raw.adjutantUsed, 0, 10, 0),
    voiceOfGodUsed: _clampInt(raw.voiceOfGodUsed, 0, 10, 0),
    pendingDetailed,
    activeCommand,
    members
  };
}

const _refreshers = new Set();

/** Подписать обработчик обновления Командования; возвращает функцию отписки `unsubscribe()`. */
export function registerCommandRefresher(fn) {
  if (typeof fn !== "function") return () => {};
  _refreshers.add(fn);
  return () => { _refreshers.delete(fn); };
}

/** Явно отписать обработчик обновления Командования. */
export function unregisterCommandRefresher(fn) {
  _refreshers.delete(fn);
}

export function notifyCommandRefresh() {
  for (const fn of _refreshers) { try { fn(); } catch { /* ignore */ } }
}

/** Прочитать все отряды из настройки мира. */
export function loadCommandSquads() {
  try {
    const raw = game.settings.get(NS, COMMAND_SETTING);
    return Array.isArray(raw) ? foundry.utils.deepClone(raw) : [];
  } catch { return []; }
}

/** Создать структуру нового отряда по умолчанию. */
export function createSquadTemplate({
  name = "Новый отряд",
  commanderId = "",
  commanderUuid = "",
  leaderId = "",
  leaderUuid = "",
  role = "commander",
  baseCohesion = 10,
  risk = 3
} = {}) {
  const cmdActor = resolveCmdActor({ uuid: commanderUuid, id: commanderId });
  const ldrActor = resolveCmdActor({ uuid: leaderUuid, id: leaderId });
  const hasCam = cmdActor ? detectLeadershipTalents(cmdActor).flags.camaraderie : false;
  const startC = clampStartCohesion(baseCohesion, hasCam);
  return {
    id: foundry.utils.randomID(10),
    name: String(name || "Новый отряд").trim(),
    role,
    commanderId: commanderId || cmdActor?.id || "",
    commanderUuid: commanderUuid || cmdActor?.uuid || "",
    leaderId: leaderId || ldrActor?.id || "",
    leaderUuid: leaderUuid || ldrActor?.uuid || "",
    baseCohesion: startC,
    cohesion: startC,
    risk: Math.max(1, Math.min(5, Number(risk) || 3)),
    presenceActive: false,
    presenceMode: "extreme",
    warChantActive: false,
    commandLost: false,
    heroicEndRounds: 0,
    protegePenalty: false,
    protegeActorId: "",
    protegeActorUuid: "",
    briefingCharges: 0,
    briefingDos: 1,
    adjutantUsed: 0,
    voiceOfGodUsed: 0,
    pendingDetailed: null,
    activeCommand: null,
    members: []
  };
}

/** Может ли указанный пользователь управлять данным отрядом (ГМ или владелец Командира/Лидера). */
export function canManageSquad(squad, user = game.user) {
  if (!user) return false;
  if (user.isGM) return true;
  if (!squad) return false;
  const cmd = resolveCmdActor({ uuid: squad.commanderUuid, id: squad.commanderId });
  const ldr = resolveCmdActor({ uuid: squad.leaderUuid, id: squad.leaderId });
  return !!(cmd?.testUserPermission?.(user, "OWNER") || ldr?.testUserPermission?.(user, "OWNER"));
}

// Последовательная очередь GM-записей для предотвращения гонок
let _gmWriteChain = Promise.resolve();
function _enqueueGmWrite(fn) {
  const next = _gmWriteChain.then(fn, fn);
  _gmWriteChain = next.catch(() => {});
  return next;
}

/** Атомарно создать или обновить один отряд (GM пишет напрямую; игрок — через атомарный патч `upsertSquad`). */
export async function upsertSquad(squad) {
  if (!squad?.id) return false;
  if (!canManageSquad(squad)) {
    ui.notifications?.warn("Управлять этим отрядом может только Командир, Лидер или ГМ.");
    return false;
  }
  if (game.user.isGM) {
    return _enqueueGmWrite(async () => {
      const list = loadCommandSquads();
      const idx = list.findIndex(s => s.id === squad.id);
      const clean = _sanitizeSquadPayload(squad, idx >= 0 ? list[idx] : null);
      if (!clean) return false;
      if (idx >= 0) list[idx] = clean;
      else list.push(clean);
      await game.settings.set(NS, COMMAND_SETTING, list);
      notifyCommandRefresh();
      return true;
    });
  }
  if (!game.users.activeGM) {
    ui.notifications?.warn("Для сохранения состояния отряда нужен активный ГМ в сети.");
    return false;
  }
  return Boolean(await sendGmRequest("whCommandReq", { op: "upsertSquad", squad, ts: Date.now() }));
}

/** Атомарно удалить один отряд по id. */
export async function deleteSquad(squadId) {
  if (!squadId) return false;
  const sq = loadCommandSquads().find(s => s.id === squadId);
  if (sq && !canManageSquad(sq)) {
    ui.notifications?.warn("Управлять этим отрядом может только Командир, Лидер или ГМ.");
    return false;
  }
  if (game.user.isGM) {
    return _enqueueGmWrite(async () => {
      const list = loadCommandSquads().filter(s => s.id !== squadId);
      await game.settings.set(NS, COMMAND_SETTING, list);
      notifyCommandRefresh();
      return true;
    });
  }
  if (!game.users.activeGM) {
    ui.notifications?.warn("Для сохранения состояния отряда нужен активный ГМ в сети.");
    return false;
  }
  return Boolean(await sendGmRequest("whCommandReq", { op: "deleteSquad", squadId, ts: Date.now() }));
}

/** Атомарно обновить поля одного участника отряда (без перезаписи всего массива отрядов). */
export async function patchMember(squadId, memberRef, patch = {}) {
  if (!squadId || !memberRef || !isPlainObject(patch)) return false;
  const sq = loadCommandSquads().find(s => s.id === squadId);
  if (!sq || !canManageSquad(sq)) {
    ui.notifications?.warn("Управлять этим отрядом может только Командир, Лидер или ГМ.");
    return false;
  }
  const cleanPatch = {};
  for (const [k, v] of Object.entries(patch)) {
    if (MEMBER_PATCH_KEYS.has(k)) cleanPatch[k] = Boolean(v);
  }
  if (!Object.keys(cleanPatch).length) return true;

  if (game.user.isGM) {
    return _enqueueGmWrite(async () => {
      const list = loadCommandSquads();
      const idx = list.findIndex(s => s.id === squadId);
      if (idx < 0) return false;
      list[idx] = {
        ...list[idx],
        members: (list[idx].members || []).map(m => (memberMatchesActor(m, memberRef) ? { ...m, ...cleanPatch } : m))
      };
      await game.settings.set(NS, COMMAND_SETTING, list);
      notifyCommandRefresh();
      return true;
    });
  }
  if (!game.users.activeGM) {
    ui.notifications?.warn("Для сохранения состояния отряда нужен активный ГМ в сети.");
    return false;
  }
  const refStr = typeof memberRef === "object"
    ? (memberRef.actorUuid || memberRef.uuid || memberRef.actorId || memberRef.id || "")
    : String(memberRef);
  return Boolean(await sendGmRequest("whCommandReq", {
    op: "patchMember",
    squadId,
    memberRef: refStr,
    patch: cleanPatch,
    ts: Date.now()
  }));
}

/**
 * Сохранить массив отрядов: ГМ пишет напрямую; игрок отправляет только изменённые/управляемые отряды
 * атомарно (без перезаписи чужих отрядов).
 */
export async function saveCommandSquads(squads, { deleteId = "", deleteIds = null } = {}) {
  if (game.user.isGM) {
    return _enqueueGmWrite(async () => {
      await game.settings.set(NS, COMMAND_SETTING, squads);
      notifyCommandRefresh();
      return true;
    });
  }
  if (!game.users.activeGM) {
    ui.notifications?.warn("Для сохранения состояния отряда нужен активный ГМ в сети.");
    return false;
  }
  const prev = loadCommandSquads();
  const prevById = new Map(prev.map(s => [s.id, s]));
  const nextList = Array.isArray(squads) ? squads : [];
  const nextIds = new Set(nextList.map(s => s?.id).filter(Boolean));
  const autoDeleted = prev
    .filter(s => s?.id && canManageSquad(s) && !nextIds.has(s.id))
    .map(s => s.id);
  const delList = [...new Set([
    ...autoDeleted,
    ...(Array.isArray(deleteIds) ? deleteIds : []),
    ...(deleteId ? [deleteId] : [])
  ].filter(id => typeof id === "string" && id))];

  // Отправляем только те отряды, которыми игрок имеет право управлять и которые реально изменились/добавлены.
  const managedChanged = nextList.filter(s => {
    if (!s?.id) return false;
    const oldSq = prevById.get(s.id);
    if (!canManageSquad(oldSq || s)) return false;
    if (!oldSq) return true;
    try { return JSON.stringify(oldSq) !== JSON.stringify(s); } catch { return true; }
  });

  if (managedChanged.length === 1 && delList.length === 0) {
    return Boolean(await sendGmRequest("whCommandReq", { op: "upsertSquad", squad: managedChanged[0], ts: Date.now() }));
  }
  if (managedChanged.length === 0 && delList.length === 1) {
    return Boolean(await sendGmRequest("whCommandReq", { op: "deleteSquad", squadId: delList[0], ts: Date.now() }));
  }
  return Boolean(await sendGmRequest("whCommandReq", {
    ts: Date.now(),
    squads: managedChanged,
    ...(delList.length ? { deleteId: delList[0], deleteIds: delList } : {})
  }));
}

/** Точечное атомарное обновление одного отряда по id. */
export async function mutateSquad(squadId, mutator) {
  const squads = loadCommandSquads();
  const idx = squads.findIndex(s => s.id === squadId);
  if (idx < 0) return null;
  if (!canManageSquad(squads[idx])) {
    ui.notifications?.warn("Управлять этим отрядом может только Командир, Лидер или ГМ.");
    return null;
  }
  const updated = mutator(squads[idx], squads) ?? squads[idx];
  const ok = await upsertSquad(updated);
  return ok ? updated : null;
}

/** Сводные бонусы Командования для любого актёра (с точным матчингом по actorUuid для непривязанных токенов). */
export function getCommandModifiers(actor, ctx = {}) {
  const squads = loadCommandSquads();
  if (!actor || !squads.length) {
    return evaluateSubordinateCommand([], actor, ctx, resolveCmdActor);
  }
  // Проецируем members на конкретный экземпляр актора (uuid-aware), чтобы два непривязанных токена одного прототипа не путались.
  const projected = squads.map(sq => {
    const matched = (sq.members || []).find(m => memberMatchesActor(m, actor));
    if (!matched) return { ...sq, members: [] };
    const ac = sq.activeCommand;
    // Проверка personal targetActorUuid для непривязанных токенов
    let effAc = ac;
    if (ac?.kind === "short" && ac.subKind === "personal" && ac.targetActorUuid && actor.uuid && ac.targetActorUuid !== actor.uuid) {
      effAc = null;
    }
    return {
      ...sq,
      commanderId: sq.commanderUuid || sq.commanderId,
      leaderId: sq.leaderUuid || sq.leaderId,
      activeCommand: effAc,
      members: [{ ...matched, actorId: actor.id }]
    };
  });
  return evaluateSubordinateCommand(projected, actor, ctx, resolveCmdActor);
}

/** Все отряды, где актёр — Командир или Лидер. */
export function squadsLedBy(actor) {
  if (!actor) return [];
  return loadCommandSquads().filter(s => isSquadLeaderActor(s, actor));
}

/** Все отряды, где актёр — подчинённый. */
export function squadsForMember(actor) {
  if (!actor) return [];
  return loadCommandSquads().filter(s => (s.members || []).some(m => memberMatchesActor(m, actor)));
}

async function _applyCommandReq(req, user) {
  if (!isPlainObject(req) || !user || game.user !== game.users.activeGM) return;
  await _enqueueGmWrite(async () => {
    const current = loadCommandSquads();
    const byId = new Map(current.map(s => [s.id, s]));
    let changed = false;

    if (req.op === "upsertSquad" && isPlainObject(req.squad)) {
      const rawSq = req.squad;
      const prev = typeof rawSq.id === "string" ? byId.get(rawSq.id) : null;
      if (canManageSquad(prev ?? rawSq, user)) {
        const clean = _sanitizeSquadPayload(rawSq, prev);
        if (clean) { byId.set(clean.id, clean); changed = true; }
      }
    } else if (req.op === "deleteSquad" && typeof req.squadId === "string" && req.squadId) {
      const prev = byId.get(req.squadId);
      if (prev && canManageSquad(prev, user)) {
        byId.delete(req.squadId);
        changed = true;
      }
    } else if (req.op === "patchMember" && typeof req.squadId === "string" && typeof req.memberRef === "string" && isPlainObject(req.patch)) {
      const prev = byId.get(req.squadId);
      if (prev && canManageSquad(prev, user)) {
        const cleanPatch = {};
        for (const [k, v] of Object.entries(req.patch)) {
          if (MEMBER_PATCH_KEYS.has(k)) cleanPatch[k] = Boolean(v);
        }
        if (Object.keys(cleanPatch).length) {
          const nextMembers = (prev.members || []).map(m => (memberMatchesActor(m, req.memberRef) ? { ...m, ...cleanPatch } : m));
          byId.set(prev.id, { ...prev, members: nextMembers });
          changed = true;
        }
      }
    } else {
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
    }

    if (changed) {
      await game.settings.set(NS, COMMAND_SETTING, [...byId.values()]);
    }
  });
}

async function _applyCommandActorOp(req, user) {
  if (!isPlainObject(req) || !user || game.user !== game.users.activeGM) return;
  const sq = loadCommandSquads().find(s => s.id === req.squadId);
  if (!sq || !canManageSquad(sq, user)) return;
  const members = sq.members || [];
  const isMemberRef = (ref) => members.some(m => memberMatchesActor(m, ref));

  if (req.op === "clearPinned" && Array.isArray(req.actorRefs || req.actorIds)) {
    const refs = req.actorRefs || req.actorIds;
    for (const ref of refs.slice(0, 50)) {
      if (typeof ref !== "string" || !isMemberRef(ref)) continue;
      const a = resolveCmdActor(ref);
      if (a?.system?.conditions?.pinned) {
        await a.update({ "system.conditions.pinned": false });
      }
    }
  } else if (req.op === "healHordePsych") {
    const hRef = typeof req.hordeUuid === "string" && req.hordeUuid ? req.hordeUuid : req.hordeId;
    if (typeof hRef !== "string" || !isMemberRef(hRef)) return;
    const horde = resolveCmdActor(hRef);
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

let _commandSystemRegistered = false;

/** Идемпотентная регистрация настройки мира и GM-релея Командования (на init). */
export function registerCommandSystem() {
  if (_commandSystemRegistered) return;
  _commandSystemRegistered = true;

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
