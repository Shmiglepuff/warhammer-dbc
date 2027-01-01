// module/combat/command/relay.mjs
import { hasChaosRule } from "../../elite/chaos-rules.mjs";
import { batchUpdateActors } from "../../helpers/batch-update.mjs";
// GM-релей Командования с авторизацией участников отряда и защитой чужих/враждебных акторов.

import {
  NS,
  COMMAND_SETTING,
  MEMBER_PATCH_KEYS,
  clampCommandInt,
  resolveCmdActor,
  memberMatchesActor,
  sanitizeSquadPayload,
  canManageSquad,
  loadCommandSquads,
  notifyCommandRefresh,
  enqueueGmWrite
} from "./schema.mjs";
import {
  registerGmRequestHandler,
  installGmRelay,
  isPlainObject,
  hasOwnerPerm,
  actorIsVisibleOnSceneOrCombat,
  resolveAuthorizedScene
} from "../../helpers/socket-auth.mjs";

const FRIENDLY_DISP = () => globalThis.CONST?.TOKEN_DISPOSITIONS?.FRIENDLY ?? 1;

/**
 * Проверить, разрешено ли не-ГМ добавлять данного актора в отряд или изменять его состояние через Командование.
 * Разрешены: ГМ, владелец актора, акторы игроков (`hasPlayerOwner`) либо видимый дружественный токен на разрешённой сцене.
 */
export function isAuthorizedSquadMemberActor(actor, user) {
  if (!actor || !user) return false;
  if (user.isGM) return true;
  if (hasOwnerPerm(actor, user)) return true;
  if (actor.hasPlayerOwner) return true;

  const friendlyMin = FRIENDLY_DISP();
  const isFriendlyVisible = (tokDoc) => {
    if (!tokDoc || tokDoc.hidden === true) return false;
    const authScene = resolveAuthorizedScene(tokDoc, user);
    if (!authScene) return false;
    if (tokDoc.parent && tokDoc.parent !== authScene) return false;
    if (!actorIsVisibleOnSceneOrCombat(actor, tokDoc, { scene: authScene, combat: globalThis.game?.combat })) return false;
    return Number(tokDoc.disposition) >= friendlyMin;
  };

  if (actor.token) return isFriendlyVisible(actor.token);

  const authScene = resolveAuthorizedScene(null, user);
  const tokens = authScene?.tokens ? [...(authScene.tokens.values?.() ?? authScene.tokens)] : [];
  return tokens.some(t => {
    const sameActor = (t.actor?.uuid && actor.uuid && t.actor.uuid === actor.uuid)
      || (t.actorId && actor.id && t.actorId === actor.id);
    return sameActor && isFriendlyVisible(t);
  });
}

function _buildMemberFilter(user) {
  if (user?.isGM) return null;
  return (entry, prev) => {
    if (Array.isArray(prev?.members) && prev.members.some(m => memberMatchesActor(m, entry))) {
      return true;
    }
    const actor = resolveCmdActor(entry);
    return Boolean(actor && isAuthorizedSquadMemberActor(actor, user));
  };
}

export async function _applyCommandReq(req, user) {
  if (!isPlainObject(req) || !user || game.user !== game.users.activeGM) return;
  if (req.op === "spendBriefing") {
    const squad = loadCommandSquads().find(s => s.id === req.squadId);
    if (!squad || !canManageSquad(squad, user)) return;
    const { spendBriefingCharge } = await import("./actions.mjs");
    return spendBriefingCharge(squad.id, req);
  }
  await enqueueGmWrite(async () => {
    const current = loadCommandSquads();
    const byId = new Map(current.map(s => [s.id, s]));
    let changed = false;
    const memberFilter = _buildMemberFilter(user);

    if (req.op === "upsertSquad" && isPlainObject(req.squad)) {
      const rawSq = req.squad;
      const prev = typeof rawSq.id === "string" ? byId.get(rawSq.id) : null;
      if (canManageSquad(prev ?? rawSq, user)) {
        const clean = sanitizeSquadPayload(rawSq, prev, { memberFilter });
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
      if (prev) {
        const cleanPatch = {};
        for (const [k, v] of Object.entries(req.patch)) {
          if (MEMBER_PATCH_KEYS.has(k)) cleanPatch[k] = Boolean(v);
        }
        const patchKeys = Object.keys(cleanPatch);
        const selfMoraleOnly = patchKeys.length === 1 && patchKeys[0] === "moraleBroken";
        const memberActor = selfMoraleOnly ? resolveCmdActor(req.memberRef) : null;
        const ownsSelfMember = Boolean(
          selfMoraleOnly && memberActor && hasOwnerPerm(memberActor, user)
          && (prev.members || []).some(m => memberMatchesActor(m, req.memberRef))
        );
        if (patchKeys.length && (canManageSquad(prev, user) || ownsSelfMember)) {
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
            const clean = sanitizeSquadPayload(rawSq, prev, { memberFilter });
            if (clean) { byId.set(clean.id, clean); changed = true; }
          } else if (!prev && canManageSquad(rawSq, user)) {
            const clean = sanitizeSquadPayload(rawSq, null, { memberFilter });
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

export async function _applyCommandActorOp(req, user) {
  if (!isPlainObject(req) || !user || game.user !== game.users.activeGM) return;
  const sq = loadCommandSquads().find(s => s.id === req.squadId);
  if (!sq || !canManageSquad(sq, user)) return;
  const members = sq.members || [];
  const isMemberRef = (ref) => members.some(m => memberMatchesActor(m, ref));

  if (req.op === "clearPinned" && Array.isArray(req.actorRefs || req.actorIds)) {
    if (hasChaosRule(resolveCmdActor(sq.commanderUuid || sq.commanderId), "moritat")) return;
    const refs = req.actorRefs || req.actorIds;
    const updates = [];
    for (const ref of refs.slice(0, 50)) {
      if (typeof ref !== "string" || !isMemberRef(ref)) continue;
      const a = resolveCmdActor(ref);
      if (!a || !isAuthorizedSquadMemberActor(a, user)) continue;
      if (a.system?.conditions?.pinned && !hasChaosRule(a, "moritat")) {
        updates.push({ actor: a, patch: { "system.conditions.pinned": false } });
      }
    }
    if (updates.length) await batchUpdateActors(updates);
  } else if (req.op === "healHordePsych") {
    const hRef = typeof req.hordeUuid === "string" && req.hordeUuid ? req.hordeUuid : req.hordeId;
    if (typeof hRef !== "string" || !isMemberRef(hRef)) return;
    const horde = resolveCmdActor(hRef);
    if (!horde || horde.type !== "horde") return;
    if (!isAuthorizedSquadMemberActor(horde, user)) return;
    const psych = Math.max(0, Number(horde.system?.psychDamage) || 0);
    const magVal = Number(horde.system?.magnitude?.value) || 0;
    const magStart = Number(horde.system?.magnitude?.start) || magVal;
    const reqHeal = clampCommandInt(req.healed, 0, Math.min(psych, 30), 0);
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

  Hooks.on("updateUser", async (user, changes) => {
    try {
      const req = foundry.utils.getProperty(changes, `flags.${NS}.commandReq`);
      if (!req || game.user !== game.users.activeGM) return;
      await user.unsetFlag(NS, "commandReq");
      await _applyCommandReq(req, user);
    } catch (e) { console.error("Warhammer DBC | Командование updateUser:", e); }
  });
}
