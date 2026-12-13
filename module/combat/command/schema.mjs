// module/combat/command/schema.mjs
// Схема отрядов Командования, санитайзер пейлоадов, разрешение акторов/участников и очередь GM-записей.

import {
  detectLeadershipTalents,
  clampCohesion,
  clampStartCohesion
} from "../../constants/command.mjs";
import { resolveActor } from "../../helpers/actor-resolve.mjs";
import { isPlainObject } from "../../helpers/socket-auth.mjs";

export const NS = "warhammer-dbc";
export const COMMAND_SETTING = "commandSquads";
export const VALID_ROLES = new Set(["commander", "coordinator", "tamer"]);
export const VALID_PRESENCE_MODES = new Set(["extreme", "concentrate", "willpower"]);
export const MEMBER_PATCH_KEYS = new Set(["refusesAuthority", "moraleBroken", "singing", "adjutant", "backToBack"]);

export function clampCommandInt(v, lo, hi, fallback = 0) {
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

/** Проверить, является ли актор Командиром или Лидером данного отряда (строгий UUID-матчинг, если оба UUID заданы). */
export function isSquadLeaderActor(sq, actor) {
  if (!sq || !actor) return false;
  const aUuid = actor.uuid || "";
  const isCmd = (sq.commanderUuid && aUuid)
    ? (sq.commanderUuid === aUuid)
    : Boolean(sq.commanderId && sq.commanderId === actor.id);
  if (isCmd) return true;
  return (sq.leaderUuid && aUuid)
    ? (sq.leaderUuid === aUuid)
    : Boolean(sq.leaderId && sq.leaderId === actor.id);
}

export function sanitizeSquadPayload(raw, prev = null, { memberFilter = null } = {}) {
  if (!isPlainObject(raw)) return null;
  const id = typeof raw.id === "string" && /^[A-Za-z0-9_-]{1,48}$/.test(raw.id)
    ? raw.id
    : (prev?.id || foundry.utils.randomID(10));
  const commanderId = typeof raw.commanderId === "string" ? raw.commanderId.slice(0, 48) : (prev?.commanderId || "");
  const cmdIdChanged = typeof raw.commanderId === "string" && prev && raw.commanderId !== prev.commanderId;
  const rawCmdUuid = typeof raw.commanderUuid === "string" ? raw.commanderUuid.slice(0, 160) : "";
  const commanderUuid = (cmdIdChanged && (!rawCmdUuid || rawCmdUuid === (prev?.commanderUuid || "")))
    ? (commanderId ? (globalThis.game?.actors?.get?.(commanderId)?.uuid || "") : "")
    : (typeof raw.commanderUuid === "string" ? rawCmdUuid : (prev?.commanderUuid || ""));
  const leaderId = typeof raw.leaderId === "string" ? raw.leaderId.slice(0, 48) : (prev?.leaderId || "");
  const ldrIdChanged = typeof raw.leaderId === "string" && prev && raw.leaderId !== prev.leaderId;
  const rawLdrUuid = typeof raw.leaderUuid === "string" ? raw.leaderUuid.slice(0, 160) : "";
  const leaderUuid = (ldrIdChanged && (!rawLdrUuid || rawLdrUuid === (prev?.leaderUuid || "")))
    ? (leaderId ? (globalThis.game?.actors?.get?.(leaderId)?.uuid || "") : "")
    : (typeof raw.leaderUuid === "string" ? rawLdrUuid : (prev?.leaderUuid || ""));
  const cmdActor = resolveCmdActor({ uuid: commanderUuid, id: commanderId });
  const hasCam = cmdActor ? detectLeadershipTalents(cmdActor).flags.camaraderie : false;
  const rawBase = Number(raw.baseCohesion ?? prev?.baseCohesion ?? 10);
  const baseCohesion = clampStartCohesion(Number.isFinite(rawBase) ? rawBase : 10, hasCam);
  const cohesion = clampCohesion(Number(raw.cohesion ?? prev?.cohesion ?? baseCohesion) || 0);
  const role = VALID_ROLES.has(raw.role) ? raw.role : (prev?.role || "commander");
  const presenceMode = VALID_PRESENCE_MODES.has(raw.presenceMode) ? raw.presenceMode : (prev?.presenceMode || "extreme");

  let pendingDetailed = null;
  if (isPlainObject(raw.pendingDetailed)) {
    pendingDetailed = {
      dos: clampCommandInt(raw.pendingDetailed.dos, 0, 30, 0),
      rawDos: clampCommandInt(raw.pendingDetailed.rawDos, 0, 30, 0),
      ts: clampCommandInt(raw.pendingDetailed.ts, 0, Number.MAX_SAFE_INTEGER, Date.now())
    };
  }

  let activeCommand = null;
  if (isPlainObject(raw.activeCommand)) {
    const ac = raw.activeCommand;
    activeCommand = {
      kind: ac.kind === "detailed" ? "detailed" : "short",
      subKind: typeof ac.subKind === "string" ? ac.subKind.slice(0, 32) : "",
      dos: clampCommandInt(ac.dos, 0, 30, 0),
      rawDos: clampCommandInt(ac.rawDos, 0, 30, 0),
      generalCategory: typeof ac.generalCategory === "string" ? ac.generalCategory.slice(0, 32) : "",
      generalCustom: typeof ac.generalCustom === "string" ? ac.generalCustom.slice(0, 80) : "",
      targetActorId: typeof ac.targetActorId === "string" ? ac.targetActorId.slice(0, 48) : "",
      targetActorUuid: typeof ac.targetActorUuid === "string" ? ac.targetActorUuid.slice(0, 160) : "",
      targetName: typeof ac.targetName === "string" ? ac.targetName.slice(0, 120) : "",
      voiceOfGod: Boolean(ac.voiceOfGod),
      fromBriefing: Boolean(ac.fromBriefing),
      issuedAt: clampCommandInt(ac.issuedAt, 0, Number.MAX_SAFE_INTEGER, Date.now()),
      ...(isPlainObject(ac.picks) ? {
        picks: {
          courage: Boolean(ac.picks.courage),
          rally: Boolean(ac.picks.rally),
          volley: Boolean(ac.picks.volley),
          cover: clampCommandInt(ac.picks.cover, 0, 15, 0),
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
    const entry = {
      actorId,
      actorUuid,
      refusesAuthority: Boolean(m.refusesAuthority),
      moraleBroken: Boolean(m.moraleBroken),
      singing: Boolean(m.singing),
      adjutant: Boolean(m.adjutant),
      backToBack: Boolean(m.backToBack)
    };
    if (typeof memberFilter === "function" && !memberFilter(entry, prev)) continue;
    members.push(entry);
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
    risk: clampCommandInt(raw.risk, 1, 5, prev?.risk ?? 3),
    presenceActive: Boolean(raw.presenceActive),
    presenceMode,
    warChantActive: Boolean(raw.warChantActive),
    commandLost: Boolean(raw.commandLost),
    heroicEndRounds: clampCommandInt(raw.heroicEndRounds, 0, 20, 0),
    protegePenalty: Boolean(raw.protegePenalty),
    protegeActorId: typeof raw.protegeActorId === "string" ? raw.protegeActorId.slice(0, 48) : "",
    protegeActorUuid: typeof raw.protegeActorUuid === "string" ? raw.protegeActorUuid.slice(0, 160) : "",
    briefingCharges: clampCommandInt(raw.briefingCharges, 0, 20, 0),
    briefingDos: clampCommandInt(raw.briefingDos, 1, 20, 1),
    adjutantUsed: clampCommandInt(raw.adjutantUsed, 0, 10, 0),
    voiceOfGodUsed: clampCommandInt(raw.voiceOfGodUsed, 0, 10, 0),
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
export function enqueueGmWrite(fn) {
  const next = _gmWriteChain.then(fn, fn);
  _gmWriteChain = next.catch(() => {});
  return next;
}
