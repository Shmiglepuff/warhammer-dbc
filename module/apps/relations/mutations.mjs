// module/apps/relations/mutations.mjs
// Очередь записи, GM-обработчики операций над реестром связей, синхронизация и подписки на обновление.

import {
  PERSONAL_RELATION_KIND_MAP,
  isFactionNodeId,
  isAliasNodeId,
  clampAffinity
} from "../../constants/relations.mjs";
import {
  isPlainObject,
  hasOwnerPerm,
  registerGmRequestHandler,
  installGmRelay,
  sendGmRequest
} from "../../helpers/socket-auth.mjs";
import { sanitizeDrawing, MAX_DRAWINGS } from "./drawings.mjs";
import {
  NS,
  RELATIONS_SETTING,
  MAX_RELATIONS_LINKS,
  MAX_KNOWN_NPCS,
  MAX_FACTIONS,
  MAX_ALIASES,
  VALID_SCOPES,
  PROTO_KEYS,
  emptyRelationsRegistry,
  _safeStr,
  _safeText,
  _safeId,
  _clampCoord,
  _isPartyActor,
  resolveActorPortrait,
  baseActorIdOf,
  sanitizeKnownNpc,
  sanitizeFaction,
  sanitizeAlias,
  sanitizeRelationLink,
  _cloneRegistry
} from "./sanitize.mjs";
import {
  loadRelationsRegistry,
  invalidateRelationsCache,
  isFactionVisibleToUser,
  canUserSeeLink,
  canUserWriteLink
} from "./queries.mjs";

const _refreshers = new Set();
let _refreshEpoch = 0;
let _writeQueue = Promise.resolve();
let _systemRegistered = false;

export function registerRelationsRefresher(fn) {
  if (typeof fn === "function") _refreshers.add(fn);
}

export function unregisterRelationsRefresher(fn) {
  _refreshers.delete(fn);
}

export function notifyRelationsRefresh() {
  _refreshEpoch++;
  for (const fn of [..._refreshers]) {
    try { fn(); } catch (e) { console.warn("warhammer-dbc | relations refresh:", e); }
  }
}

export function enqueueRelationsWrite(fn) {
  const next = _writeQueue.then(fn, fn);
  _writeQueue = next.catch(() => {});
  return next;
}

async function _persistRegistry(g, reg) {
  const beforeEpoch = _refreshEpoch;
  invalidateRelationsCache();
  await g.settings.set(NS, RELATIONS_SETTING, reg);
  // В Foundry setting.onChange уже вызывает notifyRelationsRefresh() внутри settings.set().
  // Не дублируем рендер повторным notifyRelationsRefresh(); резервный вызов нужен только в моках без зарегистрированной настройки.
  const hasRegisteredSetting = Boolean(g.settings?.settings?.has?.(`${NS}.${RELATIONS_SETTING}`));
  if (!hasRegisteredSetting && _refreshEpoch === beforeEpoch) {
    notifyRelationsRefresh();
  }
}

const OP_HANDLERS = {
  setKnownNpc(reg, req, requester, g) {
    if (!requester.isGM || !isPlainObject(req.npc)) return false;
    const aid = _safeId(req.npc.actorId);
    if (!aid) return false;
    const actor = g.actors?.get?.(aid) || null;
    const existing = reg.knownNpcs[aid] || null;
    const clean = sanitizeKnownNpc(req.npc, { actor, existing });
    if (!clean) return false;
    if (clean.scope === "none" && !clean.role && !clean.faction && !clean.publicNote && clean.status === "alive") {
      delete reg.knownNpcs[aid];
    } else {
      if (!existing && Object.keys(reg.knownNpcs).length >= MAX_KNOWN_NPCS) return false;
      reg.knownNpcs[aid] = clean;
    }
    return true;
  },

  upsertLink(reg, req, requester, g) {
    if (!isPlainObject(req.link)) return false;
    const reqId = _safeId(req.link.id);
    const idx = reqId ? reg.links.findIndex(l => l.id === reqId) : -1;
    const existing = idx >= 0 ? reg.links[idx] : null;
    const fromId = _safeId(req.link.fromId || existing?.fromId);
    const toId = _safeId(req.link.toId || existing?.toId);
    if (!fromId || !toId || fromId === toId) return false;

    // Опция ГМа: одновременно открыть целевого НПС игроку как знакомого
    if (requester.isGM && req.revealNpcTo && isPlainObject(req.revealNpcTo)) {
      const targetId = baseActorIdOf(_safeId(req.revealNpcTo.actorId || toId), reg);
      const forId = baseActorIdOf(_safeId(req.revealNpcTo.forActorId || fromId), reg);
      const targetActor = targetId ? (g.actors?.get?.(targetId) || null) : null;
      if (targetId && targetActor && !_isPartyActor(targetActor)) {
        const prevKn = reg.knownNpcs[targetId] || null;
        const mode = req.revealNpcTo.mode === "all" ? "all" : "selected";
        const allowed = mode === "all"
          ? (prevKn?.allowedActorIds || [])
          : [...new Set([...(prevKn?.allowedActorIds || []), forId].filter(Boolean))];
        const nextScope = prevKn?.scope === "all" ? "all" : mode;
        reg.knownNpcs[targetId] = sanitizeKnownNpc({
          actorId: targetId,
          scope: nextScope,
          allowedActorIds: allowed
        }, { actor: targetActor, existing: prevKn });
      }
    }

    if (!canUserWriteLink(fromId, toId, reg, requester, existing)) return false;
    if (!existing && reg.links.length >= MAX_RELATIONS_LINKS) return false;

    const clean = sanitizeRelationLink(req.link, { existing, requester });
    if (!clean) return false;

    if (requester.isGM && reg.removedNodes.length) {
      reg.removedNodes = reg.removedNodes.filter(id => id !== clean.fromId && id !== clean.toId);
    }

    if (idx >= 0) {
      reg.links[idx] = clean;
      reg.links = reg.links.filter((l, i) => {
        if (i === idx) return true;
        if (l.bondScope !== clean.bondScope) return true;
        if (!requester.isGM && !canUserSeeLink(l, reg, requester)) return true;
        const sameDir = l.fromId === clean.fromId && l.toId === clean.toId;
        const revDir = clean.mutual && l.mutual && l.fromId === clean.toId && l.toId === clean.fromId;
        return !(sameDir || revDir);
      });
    } else {
      const dupIdx = reg.links.findIndex(l =>
        (requester.isGM || canUserSeeLink(l, reg, requester))
        && l.bondScope === clean.bondScope
        && (
          (l.fromId === clean.fromId && l.toId === clean.toId)
          || (clean.mutual && l.mutual && l.fromId === clean.toId && l.toId === clean.fromId)
        )
      );
      if (dupIdx >= 0) {
        const dup = reg.links[dupIdx];
        if (!canUserWriteLink(fromId, toId, reg, requester, dup)) return false;
        const merged = sanitizeRelationLink(req.link, { existing: dup, requester });
        if (!merged) return false;
        reg.links[dupIdx] = { ...merged, id: dup.id };
      } else {
        reg.links.push(clean);
      }
    }
    return true;
  },

  upsertFaction(reg, req, requester) {
    if (!requester.isGM || !isPlainObject(req.faction)) return false;
    const reqId = _safeId(req.faction.id);
    const existing = reqId ? (reg.factions[reqId] || null) : null;
    if (!existing && Object.keys(reg.factions).length >= MAX_FACTIONS) return false;
    const clean = sanitizeFaction(req.faction, { existing, requester });
    if (!clean) return false;
    reg.factions[clean.id] = clean;
    return true;
  },

  deleteFaction(reg, req, requester) {
    if (!requester.isGM) return false;
    const fid = _safeId(req.factionId);
    if (!fid || !reg.factions[fid]) return false;
    delete reg.factions[fid];
    reg.links = reg.links.filter(l => l.fromId !== fid && l.toId !== fid);
    delete reg.layout[fid];
    return true;
  },

  setFactionPlayerAttitude(reg, req, requester, g) {
    const fid = _safeId(req.factionId);
    const aid = _safeId(req.actorId);
    if (!fid || !aid) return false;
    const fac = reg.factions[fid];
    if (!fac) return false;
    const actor = g.actors?.get?.(aid) || null;
    if (!actor) return false;
    if (!requester.isGM) {
      if (!hasOwnerPerm(actor, requester)) return false;
      if (!isFactionVisibleToUser(fac, aid, requester)) return false;
    }
    if (req.clear) {
      delete fac.playerAttitudes[aid];
    } else {
      const pkRaw = req.personalKind ?? "colleague";
      const personalKind = PERSONAL_RELATION_KIND_MAP[pkRaw] ? pkRaw : "colleague";
      fac.playerAttitudes[aid] = {
        affinity: clampAffinity(req.affinity ?? 0),
        personalKind,
        note: _safeText(req.note || "", 600, ""),
        updatedBy: _safeStr(requester.id || "", 64, ""),
        updatedAt: Date.now()
      };
    }
    fac.updatedAt = Date.now();
    return true;
  },

  deleteLink(reg, req, requester) {
    const lid = _safeId(req.linkId);
    if (!lid) return false;
    const existing = reg.links.find(l => l.id === lid);
    if (!existing) return false;
    if (!canUserWriteLink(existing.fromId, existing.toId, reg, requester, existing)) return false;
    reg.links = reg.links.filter(l => l.id !== lid);
    return true;
  },

  batchSetKnownScope(reg, req, requester, g) {
    if (!requester.isGM || !Array.isArray(req.actorIds)) return false;
    const scope = VALID_SCOPES.has(req.scope) ? req.scope : "none";
    const ids = [...new Set(req.actorIds.map(_safeId).filter(Boolean))].slice(0, 120);
    if (!ids.length) return false;
    let changed = 0;
    for (const aid of ids) {
      if (isFactionNodeId(aid)) continue;
      const actor = g.actors?.get?.(aid) || null;
      if (actor && _isPartyActor(actor)) continue;
      const existing = reg.knownNpcs[aid] || null;
      const clean = sanitizeKnownNpc({ ...(existing || {}), actorId: aid, scope }, { actor, existing });
      if (!clean) continue;
      if (clean.scope === "none" && !clean.role && !clean.faction && !clean.publicNote && clean.status === "alive") {
        delete reg.knownNpcs[aid];
      } else {
        if (!existing && Object.keys(reg.knownNpcs).length >= MAX_KNOWN_NPCS) continue;
        reg.knownNpcs[aid] = clean;
      }
      changed++;
    }
    return changed > 0;
  },

  saveLayout(reg, req, requester) {
    if (!requester.isGM) return false;
    if (req.reset) {
      reg.layout = {};
      return true;
    }
    if (Array.isArray(req.removeNodeIds) && req.removeNodeIds.length) {
      let removed = 0;
      for (const rawId of req.removeNodeIds) {
        const rid = _safeId(rawId);
        if (rid && Object.prototype.hasOwnProperty.call(reg.layout, rid)) {
          delete reg.layout[rid];
          removed++;
        }
      }
      return removed > 0;
    }
    if (req.removeNodeId) {
      const rid = _safeId(req.removeNodeId);
      if (!rid) return false;
      delete reg.layout[rid];
      return true;
    }
    if (!isPlainObject(req.positions)) return false;
    const pinnedIds = new Set();
    for (const [k, v] of Object.entries(req.positions)) {
      if (PROTO_KEYS.has(k) || !isPlainObject(v)) continue;
      const nid = _safeId(k);
      if (!nid) continue;
      reg.layout[nid] = { x: _clampCoord(v.x), y: _clampCoord(v.y), pinned: Boolean(v.pinned) };
      pinnedIds.add(nid);
    }
    if (pinnedIds.size && reg.removedNodes.length) {
      reg.removedNodes = reg.removedNodes.filter(id => !pinnedIds.has(id));
    }
    return true;
  },

  createAliases(reg, req, requester) {
    if (!requester.isGM || !Array.isArray(req.items) || !req.items.length) return false;
    const existingCount = Object.keys(reg.aliases).length;
    let created = 0;
    for (const rawItem of req.items.slice(0, 60)) {
      if (!isPlainObject(rawItem)) continue;
      if (existingCount + created >= MAX_ALIASES) break;
      const srcId = _safeId(rawItem.actorId);
      const baseId = baseActorIdOf(srcId, reg);
      if (!baseId) continue;
      const clean = sanitizeAlias({
        id: rawItem.id,
        actorId: baseId,
        tag: rawItem.tag ?? "",
        hidden: Boolean(rawItem.hidden)
      }, { requester });
      if (!clean || reg.aliases[clean.id]) continue;
      reg.aliases[clean.id] = clean;
      if (Number.isFinite(Number(rawItem.x)) && Number.isFinite(Number(rawItem.y))) {
        reg.layout[clean.id] = { x: _clampCoord(rawItem.x), y: _clampCoord(rawItem.y), pinned: true };
      }
      created++;
    }
    return created > 0;
  },

  updateAlias(reg, req, requester) {
    if (!requester.isGM) return false;
    const aliasId = _safeId(req.aliasId);
    const existing = aliasId ? reg.aliases[aliasId] : null;
    if (!existing) return false;
    const clean = sanitizeAlias({
      ...existing,
      ...("tag" in req ? { tag: req.tag } : {}),
      ...("hidden" in req ? { hidden: Boolean(req.hidden) } : {})
    }, { existing, requester });
    if (!clean) return false;
    reg.aliases[aliasId] = clean;
    return true;
  },

  removeNodesFromBoard(reg, req, requester) {
    if (!requester.isGM || !Array.isArray(req.nodeIds) || !req.nodeIds.length) return false;
    const ids = [...new Set(req.nodeIds.map(_safeId).filter(Boolean))].slice(0, 120);
    if (!ids.length) return false;
    const deleteLinks = req.deleteLinks !== false;
    const idSet = new Set(ids);
    let changed = false;
    for (const nid of ids) {
      if (isAliasNodeId(nid)) {
        if (reg.aliases[nid]) { delete reg.aliases[nid]; changed = true; }
        if (reg.layout[nid]) { delete reg.layout[nid]; changed = true; }
      } else if (isFactionNodeId(nid)) {
        if (reg.factions[nid]) { delete reg.factions[nid]; changed = true; }
        if (reg.layout[nid]) { delete reg.layout[nid]; changed = true; }
      } else {
        if (reg.layout[nid]) { delete reg.layout[nid]; changed = true; }
        if (!reg.removedNodes.includes(nid)) { reg.removedNodes.push(nid); changed = true; }
      }
      const hIdx = reg.hiddenNodes.indexOf(nid);
      if (hIdx >= 0) { reg.hiddenNodes.splice(hIdx, 1); changed = true; }
    }
    if (deleteLinks) {
      const before = reg.links.length;
      reg.links = reg.links.filter(l => !idSet.has(l.fromId) && !idSet.has(l.toId));
      if (reg.links.length !== before) changed = true;
    }
    return changed;
  },

  restoreNodesToBoard(reg, req, requester) {
    if (!requester.isGM || !Array.isArray(req.actorIds) || !req.actorIds.length) return false;
    const ids = [...new Set(req.actorIds.map(_safeId).filter(Boolean))].slice(0, 120);
    if (!ids.length) return false;
    const idSet = new Set(ids);
    const before = reg.removedNodes.length;
    reg.removedNodes = reg.removedNodes.filter(id => !idSet.has(id));
    let changed = reg.removedNodes.length !== before;
    if (isPlainObject(req.positions)) {
      for (const nid of ids) {
        const pos = req.positions[nid];
        if (isPlainObject(pos)) {
          reg.layout[nid] = { x: _clampCoord(pos.x), y: _clampCoord(pos.y), pinned: true };
          changed = true;
        }
      }
    }
    return changed;
  },

  setNodesHidden(reg, req, requester, g) {
    if (!requester.isGM || !Array.isArray(req.nodeIds) || !req.nodeIds.length) return false;
    const hidden = Boolean(req.hidden);
    const ids = [...new Set(req.nodeIds.map(_safeId).filter(Boolean))].slice(0, 120);
    if (!ids.length) return false;
    let changed = false;
    for (const nid of ids) {
      if (isAliasNodeId(nid)) {
        const al = reg.aliases[nid];
        if (al && Boolean(al.hidden) !== hidden) {
          al.hidden = hidden;
          al.updatedAt = Date.now();
          changed = true;
        }
        continue;
      }
      if (isFactionNodeId(nid)) {
        const fac = reg.factions[nid];
        const nextScope = hidden ? "none" : "all";
        if (fac && fac.scope !== nextScope) {
          fac.scope = nextScope;
          fac.updatedAt = Date.now();
          changed = true;
        }
        continue;
      }
      const actor = g.actors?.get?.(nid) || null;
      if (actor && _isPartyActor(actor)) {
        const idxH = reg.hiddenNodes.indexOf(nid);
        if (hidden && idxH < 0) { reg.hiddenNodes.push(nid); changed = true; }
        else if (!hidden && idxH >= 0) { reg.hiddenNodes.splice(idxH, 1); changed = true; }
      } else {
        const idxH = reg.hiddenNodes.indexOf(nid);
        if (!hidden && idxH >= 0) { reg.hiddenNodes.splice(idxH, 1); changed = true; }
        const existing = reg.knownNpcs[nid] || null;
        const nextScope = hidden ? "none" : "all";
        const clean = sanitizeKnownNpc({ ...(existing || {}), actorId: nid, scope: nextScope }, { actor, existing });
        if (clean) {
          if (clean.scope === "none" && !clean.role && !clean.faction && !clean.publicNote && clean.status === "alive") {
            if (existing) { delete reg.knownNpcs[nid]; changed = true; }
          } else if (existing || Object.keys(reg.knownNpcs).length < MAX_KNOWN_NPCS) {
            reg.knownNpcs[nid] = clean;
            changed = true;
          }
        }
      }
    }
    return changed;
  },

  addDrawing(reg, req, requester) {
    if (!isPlainObject(req.drawing)) return false;
    if (reg.drawings.length >= MAX_DRAWINGS) return false;
    const clean = sanitizeDrawing(req.drawing, { requester });
    if (!clean) return false;
    reg.drawings.push(clean);
    return true;
  },

  deleteDrawing(reg, req, requester) {
    const did = _safeId(req.drawingId);
    if (!did) return false;
    const target = reg.drawings.find(d => d.id === did);
    if (!target) return false;
    if (!requester.isGM && (!target.createdBy || target.createdBy !== requester.id)) return false;
    reg.drawings = reg.drawings.filter(d => d.id !== did);
    return true;
  },

  clearDrawings(reg, _req, requester) {
    const before = reg.drawings.length;
    if (!before) return false;
    if (requester.isGM) {
      reg.drawings = [];
    } else {
      reg.drawings = reg.drawings.filter(d => !d.createdBy || d.createdBy !== requester.id);
    }
    return reg.drawings.length !== before;
  }
};

/** Серверно-аутентифицированное выполнение операции над реестром связей (только на активном ГМе). */
export async function applyRelationsOpAsGM(req, requester) {
  const g = globalThis.game;
  const isAuthGM = Boolean(g?.user?.isGM && (!g.users?.activeGM || g.user === g.users.activeGM));
  if (!isPlainObject(req) || !requester || !isAuthGM) return false;
  const op = String(req.op || "");
  const handler = Object.prototype.hasOwnProperty.call(OP_HANDLERS, op) ? OP_HANDLERS[op] : null;
  if (!handler) return false;

  return enqueueRelationsWrite(async () => {
    const reg = _cloneRegistry(loadRelationsRegistry());
    const changed = handler(reg, req, requester, g);
    if (!changed) return false;
    await _persistRegistry(g, reg);
    return true;
  });
}

async function _dispatchRelationsOp(payload) {
  const g = globalThis.game;
  if (!g?.user) return false;
  if (g.user.isGM && (!g.users?.activeGM || g.user === g.users.activeGM)) {
    return applyRelationsOpAsGM(payload, g.user);
  }
  if (!g.users?.activeGM) {
    globalThis.ui?.notifications?.warn("Для сохранения связей нужен активный ГМ в сети.");
    return false;
  }
  return Boolean(await sendGmRequest("whRelationsOp", { ...payload, ts: Date.now() }));
}

export async function setKnownNpc(npcData) {
  return _dispatchRelationsOp({ op: "setKnownNpc", npc: npcData });
}

export async function batchSetKnownNpcScope(actorIds, scope = "none") {
  return _dispatchRelationsOp({ op: "batchSetKnownScope", actorIds: Array.isArray(actorIds) ? actorIds : [], scope });
}

export async function upsertRelationLink(linkData, { revealNpcTo = null } = {}) {
  return _dispatchRelationsOp({ op: "upsertLink", link: linkData, ...(revealNpcTo ? { revealNpcTo } : {}) });
}

export async function deleteRelationLink(linkId) {
  return _dispatchRelationsOp({ op: "deleteLink", linkId });
}

export async function upsertFaction(factionData) {
  return _dispatchRelationsOp({ op: "upsertFaction", faction: factionData });
}

export async function deleteFaction(factionId) {
  return _dispatchRelationsOp({ op: "deleteFaction", factionId });
}

export async function setFactionPlayerAttitude({ factionId, actorId, affinity = 0, personalKind = "colleague", note = "", clear = false } = {}) {
  return _dispatchRelationsOp({ op: "setFactionPlayerAttitude", factionId, actorId, affinity, personalKind, note, clear });
}

export async function saveRelationsLayout(positions, { reset = false, removeNodeId = "", removeNodeIds = null } = {}) {
  return _dispatchRelationsOp({
    op: "saveLayout",
    positions: positions || {},
    reset,
    ...(removeNodeId ? { removeNodeId } : {}),
    ...(Array.isArray(removeNodeIds) && removeNodeIds.length ? { removeNodeIds } : {})
  });
}

export async function createNodeAliases(items) {
  return _dispatchRelationsOp({ op: "createAliases", items: Array.isArray(items) ? items : [] });
}

export async function updateNodeAlias(aliasId, patch = {}) {
  return _dispatchRelationsOp({ op: "updateAlias", aliasId, ...patch });
}

export async function removeNodesFromBoard(nodeIds, { deleteLinks = true } = {}) {
  return _dispatchRelationsOp({ op: "removeNodesFromBoard", nodeIds: Array.isArray(nodeIds) ? nodeIds : [], deleteLinks });
}

export async function restoreNodesToBoard(actorIds, positions = null) {
  return _dispatchRelationsOp({
    op: "restoreNodesToBoard",
    actorIds: Array.isArray(actorIds) ? actorIds : [],
    ...(positions ? { positions } : {})
  });
}

export async function setNodesHidden(nodeIds, hidden = true) {
  return _dispatchRelationsOp({ op: "setNodesHidden", nodeIds: Array.isArray(nodeIds) ? nodeIds : [], hidden: Boolean(hidden) });
}

export async function addGraphDrawing(drawing) {
  return _dispatchRelationsOp({ op: "addDrawing", drawing });
}

export async function deleteGraphDrawing(drawingId) {
  return _dispatchRelationsOp({ op: "deleteDrawing", drawingId });
}

export async function clearGraphDrawings() {
  return _dispatchRelationsOp({ op: "clearDrawings" });
}

/** Обновляет снимок имени/портрета знакомого НПС при редактировании его актёра ГМом. */
export async function syncKnownNpcActorSnapshot(actor, changes = {}) {
  const g = globalThis.game;
  if (!actor || !g?.user?.isGM || (g.users?.activeGM && g.user !== g.users.activeGM)) return;
  if (!("name" in changes || "img" in changes || "prototypeToken" in changes)) return;
  const reg = loadRelationsRegistry();
  const prev = reg.knownNpcs[actor.id];
  if (!prev) return;
  const nextName = _safeStr(actor.name || prev.name, 120, prev.name);
  const nextImg = resolveActorPortrait(actor, prev.img);
  if (nextName === prev.name && nextImg === prev.img) return;
  await setKnownNpc({ ...prev, name: nextName, img: nextImg });
}

/** Идемпотентная регистрация мировой настройки и GM-релея связей (вызывается на init). */
export function registerRelationsSync() {
  if (_systemRegistered) return;
  _systemRegistered = true;
  const g = globalThis.game;
  if (g?.settings?.register && !g.settings.settings?.has?.(`${NS}.${RELATIONS_SETTING}`)) {
    g.settings.register(NS, RELATIONS_SETTING, {
      scope: "world",
      config: false,
      type: Object,
      default: emptyRelationsRegistry(),
      onChange: () => { invalidateRelationsCache(); notifyRelationsRefresh(); }
    });
  }
  installGmRelay();
  registerGmRequestHandler("whRelationsOp", async (req, user) => {
    try { await applyRelationsOpAsGM(req, user); }
    catch (e) { console.error("Warhammer DBC | Связи whRelationsOp:", e); }
  });
}
