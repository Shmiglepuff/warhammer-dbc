import { nightMorale } from "../../elite/night-support.mjs";
import { showOffSuppresses } from "../../elite/succubus-rules.mjs";
import { beastMorale } from "../../elite/beast-context.mjs";
import { hasChaosRule } from "../../elite/chaos-rules.mjs";
// module/combat/command/store.mjs
// Высокоуровневые операции чтения/записи отрядов Командования, запросы модификаторов и реэкспорт схемы/релея.

import { evaluateSubordinateCommand } from "../../constants/command.mjs";
import { sendGmRequest, isPlainObject } from "../../helpers/socket-auth.mjs";
import {
  NS,
  COMMAND_SETTING,
  MEMBER_PATCH_KEYS,
  resolveCmdActor,
  memberMatchesActor,
  isSquadLeaderActor,
  sanitizeSquadPayload,
  createSquadTemplate,
  canManageSquad,
  loadCommandSquads,
  registerCommandRefresher,
  unregisterCommandRefresher,
  notifyCommandRefresh,
  enqueueGmWrite
} from "./schema.mjs";
import {
  isAuthorizedSquadMemberActor,
  registerCommandSystem
} from "./relay.mjs";

export {
  COMMAND_SETTING,
  resolveCmdActor,
  memberMatchesActor,
  isSquadLeaderActor,
  createSquadTemplate,
  canManageSquad,
  loadCommandSquads,
  registerCommandRefresher,
  unregisterCommandRefresher,
  notifyCommandRefresh,
  isAuthorizedSquadMemberActor,
  registerCommandSystem
};

/** Атомарно создать или обновить один отряд (GM пишет напрямую; игрок — через атомарный патч `upsertSquad`). */
export async function upsertSquad(squad) {
  if (!squad?.id) return false;
  if (!canManageSquad(squad)) {
    ui.notifications?.warn("Управлять этим отрядом может только Командир, Лидер или ГМ.");
    return false;
  }
  if (game.user.isGM) {
    return enqueueGmWrite(async () => {
      const list = loadCommandSquads();
      const idx = list.findIndex(s => s.id === squad.id);
      const clean = sanitizeSquadPayload(squad, idx >= 0 ? list[idx] : null);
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
    return enqueueGmWrite(async () => {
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
  if (!sq) return false;
  const cleanPatch = {};
  for (const [k, v] of Object.entries(patch)) {
    if (MEMBER_PATCH_KEYS.has(k)) cleanPatch[k] = Boolean(v);
  }
  const patchKeys = Object.keys(cleanPatch);
  if (!patchKeys.length) return true;
  const selfMoraleOnly = patchKeys.length === 1 && patchKeys[0] === "moraleBroken";
  const targetActor = selfMoraleOnly ? resolveCmdActor(memberRef) : null;
  const ownsSelfMember = Boolean(
    selfMoraleOnly && targetActor && targetActor.isOwner
    && (sq.members || []).some(m => memberMatchesActor(m, memberRef))
  );
  if (!canManageSquad(sq) && !ownsSelfMember) {
    ui.notifications?.warn("Управлять этим отрядом может только Командир, Лидер или ГМ.");
    return false;
  }

  if (game.user.isGM) {
    return enqueueGmWrite(async () => {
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

/** Сохранить массив отрядов (GM пишет напрямую; игрок отправляет только изменённые/управляемые отряды). */
export async function saveCommandSquads(squads, { deleteId = "", deleteIds = null } = {}) {
  if (game.user.isGM) {
    return enqueueGmWrite(async () => {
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
  if (game.user.isGM) {
    return enqueueGmWrite(async () => {
      const squads = loadCommandSquads();
      const idx = squads.findIndex(s => s.id === squadId);
      if (idx < 0) return null;
      const updated = mutator(squads[idx], squads) ?? squads[idx];
      if (updated === false) return null;
      const clean = sanitizeSquadPayload(updated, squads[idx]);
      if (!clean) return null;
      squads[idx] = clean;
      await game.settings.set(NS, COMMAND_SETTING, squads);
      notifyCommandRefresh();
      return clean;
    });
  }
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
  if (!actor || !squads.length || hasChaosRule(actor, "moritat") || showOffSuppresses(actor)) {
    return beastMorale(actor, nightMorale(actor, evaluateSubordinateCommand([], actor, ctx, resolveCmdActor), ctx), ctx);
  }
  const projected = squads.map(sq => {
    const matched = (sq.members || []).find(m => memberMatchesActor(m, actor));
    if (!matched) return { ...sq, members: [] };
    const ac = sq.activeCommand;
    const commander = ac && resolveCmdActor({ uuid: sq.commanderUuid, id: sq.commanderId });
    let effAc = hasChaosRule(commander, "moritat") ? null : ac;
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
  return beastMorale(actor, nightMorale(actor, evaluateSubordinateCommand(projected, actor, ctx, resolveCmdActor), ctx), ctx);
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
