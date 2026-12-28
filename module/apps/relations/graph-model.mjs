// module/apps/relations/graph-model.mjs
// Чистый построитель view-model контекста для шаблона «Паутина Связей».

import {
  RELATION_KINDS,
  PERSONAL_RELATION_KINDS,
  TRUST_SCALE,
  GRAPH_DRAW_COLORS,
  personalKindMeta,
  linkKindMeta,
  npcStatusMeta,
  trustLabel,
  formatTrustSigned,
  clampAffinity,
  affinityLabel,
  affinityColor,
  formatAffinitySigned,
  isFactionNodeId,
  normalizeLinkVisibility
} from "../../constants/relations.mjs";
import { hasOwnerPerm } from "../../helpers/socket-auth.mjs";
import { computeGraphLayout, MAX_EDGE_BENDS, sanitizeEdgeBends } from "./layout.mjs";
import { prepareDrawingView } from "./drawings.mjs";
import {
  loadRelationsRegistry,
  getVisibleRegistry,
  resolveNodeProfile,
  baseActorIdOf,
  canUserSeeNode,
  canUserWriteLink,
  ownedActorIdsForUser
} from "./store.mjs";
import { edgeCurve, invEdgeScale } from "./graph-stage.mjs";

export const LEGEND_GROUP_DEFS = Object.freeze([
  { id: "bonds",     title: "Союзы и кровь",      icon: "fa-shield-halved",  keys: ["ally", "brotherhood", "romance", "family"] },
  { id: "hierarchy", title: "Иерархия и служба",  icon: "fa-crown",          keys: ["mentor", "patron", "vassal", "subordinate"] },
  { id: "intrigue",  title: "Интриги и расчёт",   icon: "fa-scale-balanced", keys: ["bond", "debt", "contact", "neutral"] },
  { id: "hostility", title: "Конфликт и вражда",  icon: "fa-skull",          keys: ["suspicion", "rival", "betrayer", "enemy"] }
]);

function _buildMultiSelection(activeMultiIds, nodeById, isGM) {
  const selItems = activeMultiIds
    .map(id => nodeById.get(id))
    .filter(Boolean)
    .map(n => ({
      id: n.id,
      actorId: n.actorId || "",
      name: n.name,
      img: n.img,
      sub: n.sub,
      isParty: n.isParty,
      isFaction: n.isFaction,
      isAlias: n.isAlias,
      isHiddenNode: n.isHiddenNode,
      knownScope: n.knownScope
    }));
  return {
    count: selItems.length,
    items: selItems,
    cloneableCount: selItems.filter(n => !n.isFaction && Boolean(n.actorId)).length,
    removableCount: isGM ? selItems.length : 0
  };
}

function _buildSelectedNode(selNode, nodeById, edges, vis, rawReg, user, isGM) {
  const sn = nodeById.get(selNode);
  const baseAid = baseActorIdOf(selNode, rawReg);
  const snActor = baseAid ? (globalThis.game?.actors?.get?.(baseAid) || null) : null;
  const canAddLink = isGM || Boolean(snActor && hasOwnerPerm(snActor, user));
  const gmScopeLabel = isGM
    ? (sn.isHiddenNode
      ? "Скрыт от игроков"
      : (sn.isParty
        ? "Виден игрокам"
        : (sn.knownScope === "all" ? (sn.isFaction ? "Видна всем" : "Знаком всем") : (sn.knownScope === "selected" ? `Открыт ${sn.allowedActorIds.length} ПК` : "Скрыт от игроков"))))
    : "";
  const nodeLinks = edges
    .filter(e => e.fromId === selNode || e.toId === selNode)
    .map(e => {
      const otherId = e.fromId === selNode ? e.toId : e.fromId;
      const other = nodeById.get(otherId) || resolveNodeProfile(otherId, rawReg, user);
      const score = e.isPersonal ? clampAffinity(e.affinity) : e.trust;
      return {
        id: e.id,
        otherName: other.name,
        otherImg: other.img,
        color: e.color,
        kindLabel: e.kindLabel,
        label: e.label,
        isPersonal: e.isPersonal,
        trustText: e.isPersonal ? formatAffinitySigned(score) : formatTrustSigned(score),
        trustCls: score > 0 ? "is-pos" : (score < 0 ? "is-neg" : "is-zero")
      };
    });

  let factionView = null;
  if (sn.isFaction) {
    const fac = vis.factions?.[selNode] || rawReg.factions?.[selNode];
    const partyVal = clampAffinity(fac?.partyStanding ?? 0);
    const ownedIds = ownedActorIdsForUser(user);
    const pcs = (globalThis.game?.actors?.contents ?? globalThis.game?.actors ?? [])
      .filter(a => a && a.type === "character" && a.hasPlayerOwner)
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));
    const standingRows = pcs
      .filter(pc => Object.prototype.hasOwnProperty.call(fac?.standingByActor || {}, pc.id))
      .map(pc => {
        const v = clampAffinity(fac.standingByActor[pc.id]);
        return {
          id: pc.id, name: pc.name, img: resolveNodeProfile(pc.id, rawReg, user).img,
          val: v, text: formatAffinitySigned(v), color: affinityColor(v), label: affinityLabel(v)
        };
      });
    const attitudeRows = pcs
      .filter(pc => Boolean(fac?.playerAttitudes?.[pc.id]))
      .map(pc => {
        const att = fac.playerAttitudes[pc.id];
        const pk = personalKindMeta(att.personalKind);
        const v = clampAffinity(att.affinity);
        return {
          actorId: pc.id, name: pc.name, img: resolveNodeProfile(pc.id, rawReg, user).img,
          kindLabel: pk.label, kindColor: pk.color,
          val: v, text: formatAffinitySigned(v), color: affinityColor(v),
          note: att.note || "", canEdit: isGM || ownedIds.includes(pc.id)
        };
      });
    factionView = {
      id: selNode,
      partyStanding: partyVal,
      partyText: formatAffinitySigned(partyVal),
      partyLabel: affinityLabel(partyVal),
      partyColor: affinityColor(partyVal),
      partyBarPct: Math.round((partyVal + 100) / 2),
      standingRows,
      attitudeRows,
      canSetMyAttitude: isGM || ownedIds.length > 0,
      gmNote: isGM ? (fac?.gmNote || "") : ""
    };
  }

  return {
    ...sn,
    canAddLink,
    canManageKnown: isGM && !sn.isParty && !sn.isFaction && !sn.isAlias,
    canSimpleHide: isGM && (sn.isParty || sn.isAlias || sn.isFaction),
    canCloneNode: isGM && !sn.isFaction && Boolean(sn.actorId),
    allowedCount: sn.allowedActorIds?.length || 0,
    canRemoveFromBoard: isGM,
    gmScopeLabel,
    factionView,
    links: nodeLinks
  };
}

function _buildSelectedEdge(app, selEdgeObj, nodeById, rawReg, user) {
  const fromP = nodeById.get(selEdgeObj.fromId) || resolveNodeProfile(selEdgeObj.fromId, rawReg, user);
  const toP = nodeById.get(selEdgeObj.toId) || resolveNodeProfile(selEdgeObj.toId, rawReg, user);
  const isPersonal = selEdgeObj.bondScope === "personal";
  const km = linkKindMeta(selEdgeObj);
  const rawLink = rawReg.links.find(x => x.id === selEdgeObj.id) || selEdgeObj;
  const aff = clampAffinity(selEdgeObj.affinity ?? 0);
  const curBends = app._edgeBendsMap[selEdgeObj.id] ?? sanitizeEdgeBends(selEdgeObj.bends);
  const visMode = normalizeLinkVisibility(selEdgeObj.visibility, Boolean(selEdgeObj.gmHidden));
  return {
    ...selEdgeObj,
    visibility: visMode,
    isVisPublic: visMode === "public",
    isVisPact: visMode === "participants",
    isVisGm: visMode === "gm",
    isPersonal,
    bends: curBends,
    hasBends: curBends.length > 0,
    bendCount: curBends.length,
    canAddBend: curBends.length < MAX_EDGE_BENDS,
    fromName: fromP.name,
    fromImg: fromP.img,
    toName: toP.name,
    toImg: toP.img,
    color: km.color,
    icon: km.icon,
    kindLabel: km.label,
    kindShort: km.short,
    kindOptions: RELATION_KINDS.map(k => ({ key: k.key, label: k.label, selected: k.key === selEdgeObj.kind })),
    personalKindOptions: PERSONAL_RELATION_KINDS.map(k => ({ key: k.key, label: k.label, selected: k.key === (selEdgeObj.personalKind || "colleague") })),
    trustLabel: trustLabel(selEdgeObj.trust),
    trustText: formatTrustSigned(selEdgeObj.trust),
    affinity: aff,
    affinityText: formatAffinitySigned(aff),
    affinityLabel: affinityLabel(aff),
    affinityColor: affinityColor(aff),
    affinityPct: Math.round((aff + 100) / 2),
    canEdit: canUserWriteLink(selEdgeObj.fromId, selEdgeObj.toId, rawReg, user, rawLink),
    trustPips: TRUST_SCALE.map(t => ({
      val: t.val,
      label: t.label,
      text: formatTrustSigned(t.val),
      on: t.val === selEdgeObj.trust,
      cls: t.val > 0 ? "is-pos" : (t.val < 0 ? "is-neg" : "is-zero")
    }))
  };
}

export function collectGraphModel(app) {
  const user = globalThis.game?.user;
  const isGM = Boolean(user?.isGM);
  const rawReg = loadRelationsRegistry();
  const vis = getVisibleRegistry(user, rawReg);

  let baseLinks = vis.links;
  if (isGM && !app.showHidden) baseLinks = baseLinks.filter(l => !l.gmHidden);
  const officialCount = baseLinks.filter(l => l.bondScope !== "personal").length;
  const personalCount = baseLinks.filter(l => l.bondScope === "personal").length;
  const factionCount = Object.keys(vis.factions || {}).length;

  let scopedLinks = baseLinks;
  if (app.scopeFilter === "official") scopedLinks = baseLinks.filter(l => l.bondScope !== "personal");
  else if (app.scopeFilter === "personal") scopedLinks = baseLinks.filter(l => l.bondScope === "personal");
  else if (app.scopeFilter === "factions") scopedLinks = baseLinks.filter(l => isFactionNodeId(l.fromId) || isFactionNodeId(l.toId));

  const kindCountMap = {};
  const pKindCountMap = {};
  for (const l of scopedLinks) {
    if (l.bondScope === "personal") pKindCountMap[l.personalKind || "colleague"] = (pKindCountMap[l.personalKind || "colleague"] || 0) + 1;
    else kindCountMap[l.kind] = (kindCountMap[l.kind] || 0) + 1;
  }

  let links = scopedLinks;
  if (app.kindFilter !== "all") {
    if (app.kindFilter.startsWith("p:")) {
      const pk = app.kindFilter.slice(2);
      links = scopedLinks.filter(l => l.bondScope === "personal" && (l.personalKind || "colleague") === pk);
    } else {
      links = scopedLinks.filter(l => l.bondScope !== "personal" && l.kind === app.kindFilter);
    }
  }

  // Собираем видимые узлы: участники связей + партийные ПК + знакомые НПС + фракции + токен-копии + вынесенные ГМом узлы + фокус
  const removedSet = new Set(rawReg.removedNodes || []);
  const nodeIds = new Set();
  for (const l of links) { nodeIds.add(l.fromId); nodeIds.add(l.toId); }
  for (const a of (globalThis.game?.actors?.contents ?? globalThis.game?.actors ?? [])) {
    if (a && a.type === "character" && a.hasPlayerOwner && !removedSet.has(a.id) && canUserSeeNode(a.id, rawReg, user)) {
      nodeIds.add(a.id);
    }
  }
  for (const id of Object.keys(vis.factions || {})) if (!removedSet.has(id)) nodeIds.add(id);
  if (app.scopeFilter !== "factions") {
    for (const id of Object.keys(vis.knownNpcs || {})) {
      if (!removedSet.has(id) && canUserSeeNode(id, rawReg, user)) nodeIds.add(id);
    }
    for (const id of Object.keys(vis.aliases || {})) {
      if (canUserSeeNode(id, rawReg, user)) nodeIds.add(id);
    }
    for (const id of Object.keys(vis.layout || {})) {
      if (removedSet.has(id) || !canUserSeeNode(id, rawReg, user)) continue;
      if (globalThis.game?.actors?.get?.(id) || vis.knownNpcs?.[id] || vis.factions?.[id] || vis.aliases?.[id]) nodeIds.add(id);
    }
  }
  if (app.focusActorId && !removedSet.has(app.focusActorId) && canUserSeeNode(app.focusActorId, rawReg, user)) {
    nodeIds.add(app.focusActorId);
  }

  if (app.onlyFocusCircle && app.focusActorId) {
    const keep = new Set([app.focusActorId]);
    for (const l of links) {
      if (l.fromId === app.focusActorId) keep.add(l.toId);
      else if (l.toId === app.focusActorId) keep.add(l.fromId);
    }
    for (const id of [...nodeIds]) if (!keep.has(id)) nodeIds.delete(id);
    links = links.filter(l => keep.has(l.fromId) && keep.has(l.toId));
  }

  const rawNodes = [...nodeIds].map(id => resolveNodeProfile(id, rawReg, user));
  const mergedSaved = { ...(vis.layout || {}) };
  for (const [id, p] of Object.entries(app._lastPositions || {})) {
    if (!mergedSaved[id] && Number.isFinite(p?.x) && Number.isFinite(p?.y)) {
      mergedSaved[id] = { x: p.x, y: p.y, pinned: true };
    }
  }
  for (const [id, p] of Object.entries(app._localPos)) {
    mergedSaved[id] = { x: p.x, y: p.y, pinned: true };
  }
  const positions = computeGraphLayout(rawNodes, links, mergedSaved, {
    focusId: app.onlyFocusCircle ? app.focusActorId : "",
    width: 820,
    height: 580
  });
  app._lastPositions = positions;

  if (app._pendingSelectPair) {
    const pp = app._pendingSelectPair;
    const found = links.find(l =>
      (!pp.bondScope || l.bondScope === pp.bondScope)
      && ((l.fromId === pp.fromId && l.toId === pp.toId) || (l.mutual && l.fromId === pp.toId && l.toId === pp.fromId))
    );
    if (found) {
      app._setSelection([]);
      app.selectedEdgeId = found.id;
      app._pendingSelectPair = null;
    }
  }

  const q = app.searchQuery.trim().toLowerCase();
  const activeMultiIds = [...app.selectedNodeIds].filter(id => nodeIds.has(id));
  if (activeMultiIds.length !== app.selectedNodeIds.size) {
    app.selectedNodeIds = new Set(activeMultiIds);
  }
  const isMultiSel = activeMultiIds.length >= 2;
  const selNode = !isMultiSel
    ? (activeMultiIds[0] || (app.selectedNodeId && nodeIds.has(app.selectedNodeId) ? app.selectedNodeId : ""))
    : "";
  if (selNode && app.selectedNodeIds.size === 0) app.selectedNodeIds.add(selNode);
  const selEdge = !isMultiSel && app.selectedEdgeId && links.some(l => l.id === app.selectedEdgeId) ? app.selectedEdgeId : "";
  const selNeighbors = new Set(selNode ? [selNode] : []);
  if (selNode) {
    for (const l of links) {
      if (l.fromId === selNode) selNeighbors.add(l.toId);
      else if (l.toId === selNode) selNeighbors.add(l.fromId);
    }
  }
  const selEdgeObj = selEdge ? links.find(l => l.id === selEdge) : null;

  const degreeMap = new Map();
  for (const l of links) {
    degreeMap.set(l.fromId, (degreeMap.get(l.fromId) || 0) + 1);
    degreeMap.set(l.toId, (degreeMap.get(l.toId) || 0) + 1);
  }

  const nodes = rawNodes.map(p => {
    const pt = positions[p.id] || { x: 400, y: 300 };
    const st = npcStatusMeta(p.status);
    const subParts = p.isAlias && p.aliasTag ? [p.aliasTag, p.role] : [p.role, p.faction];
    const sub = subParts.filter(Boolean).join(" · ").slice(0, 36);
    const matchSearch = !q || `${p.name} ${p.aliasTag || ""} ${p.role} ${p.faction}`.toLowerCase().includes(q);
    const inMulti = isMultiSel && app.selectedNodeIds.has(p.id);
    let dimmed = !matchSearch;
    if (!dimmed && !app.connectMode && selNode && !selNeighbors.has(p.id)) dimmed = true;
    if (!dimmed && !app.connectMode && selEdgeObj && p.id !== selEdgeObj.fromId && p.id !== selEdgeObj.toId) dimmed = true;
    const multiDim = !dimmed && !app.connectMode && isMultiSel && !inMulti;
    const standing = p.isFaction ? clampAffinity(p.partyStanding) : 0;
    return {
      ...p,
      x: pt.x,
      y: pt.y,
      sx: Math.round(app.panX + pt.x * app.zoom),
      sy: Math.round(app.panY + pt.y * app.zoom),
      sub,
      statusLabel: st.label,
      statusColor: st.color,
      statusIcon: st.icon,
      statusBadge: !p.isFaction && p.status !== "alive",
      showGmLock: isGM && Boolean(p.isHiddenNode),
      standingText: p.isFaction ? formatAffinitySigned(standing) : "",
      standingColor: p.isFaction ? affinityColor(standing) : "",
      standingLabel: p.isFaction ? affinityLabel(standing) : "",
      linkCount: degreeMap.get(p.id) || 0,
      selected: p.id === selNode,
      multiSelected: inMulti,
      multiDim,
      isFocus: p.id === app.focusActorId,
      connectSource: app.connectMode && p.id === app.connectFromId,
      dimmed
    };
  });

  const nodeById = new Map(nodes.map(n => [n.id, n]));
  const pairCount = new Map();
  for (const l of links) {
    const pk = l.fromId < l.toId ? `${l.fromId}|${l.toId}` : `${l.toId}|${l.fromId}`;
    pairCount.set(pk, (pairCount.get(pk) || 0) + 1);
  }
  const rawLinksById = new Map(rawReg.links.map(x => [x.id, x]));
  const edges = links.map(l => {
    const a = nodeById.get(l.fromId);
    const b = nodeById.get(l.toId);
    const isPersonal = l.bondScope === "personal";
    const km = linkKindMeta(l);
    const pk = l.fromId < l.toId ? `${l.fromId}|${l.toId}` : `${l.toId}|${l.fromId}`;
    const hasParallel = (pairCount.get(pk) || 0) > 1;
    const offset = hasParallel ? (isPersonal ? -28 : 28) : (l.mutual ? 16 : 26);
    const targetLarge = Boolean(b?.isParty || b?.isFaction);
    const rawLink = rawLinksById.get(l.id) || l;
    const canEdit = canUserWriteLink(l.fromId, l.toId, rawReg, user, rawLink);
    const savedBends = sanitizeEdgeBends(l.bends);
    const localBends = Object.prototype.hasOwnProperty.call(app._localBends, l.id)
      ? sanitizeEdgeBends(app._localBends[l.id])
      : null;
    const bends = localBends ?? savedBends;
    if (localBends && JSON.stringify(localBends) === JSON.stringify(savedBends)) {
      delete app._localBends[l.id];
    }
    const curve = edgeCurve(a?.x || 0, a?.y || 0, b?.x || 0, b?.y || 0, offset, !l.mutual, targetLarge, app.zoom, bends);
    const matchSearch = !q
      || `${l.label} ${km.label} ${a?.name || ""} ${b?.name || ""}`.toLowerCase().includes(q);
    let dimmed = !matchSearch;
    if (!dimmed && selNode && l.fromId !== selNode && l.toId !== selNode) dimmed = true;
    if (!dimmed && selEdge && l.id !== selEdge) dimmed = true;
    const multiDim = !dimmed && isMultiSel && !(app.selectedNodeIds.has(l.fromId) && app.selectedNodeIds.has(l.toId));
    const visMode = normalizeLinkVisibility(l.visibility, Boolean(l.gmHidden));
    const isPact = visMode === "participants";
    const isGmOnly = visMode === "gm";
    const pillText = (l.label || km.short).slice(0, 32);
    const aff = clampAffinity(l.affinity ?? 0);
    const trustBadge = isPersonal
      ? formatAffinitySigned(aff)
      : (l.trust !== 0 ? formatTrustSigned(l.trust) : "");
    const svgLabel = `${isGmOnly ? "⚑ " : (isPact ? "🔒 " : "")}${isPersonal ? "♦ " : ""}${pillText}`;
    const fullLen = svgLabel.length + (trustBadge ? trustBadge.length + 1 : 0);
    const pillW = Math.max(54, Math.round(fullLen * 7.4 + 20));
    const strokeW = isPersonal
      ? (2.2 + (Math.abs(aff) / 100) * 2.2).toFixed(1)
      : (2.2 + Math.abs(l.trust) * 0.65).toFixed(1);
    const markerKey = isPersonal ? `p-${l.personalKind || "colleague"}` : l.kind;
    return {
      ...l,
      visibility: visMode,
      isPact,
      isGmOnly,
      isPersonal,
      canEdit,
      bends,
      hasBends: bends.length > 0,
      bendCount: bends.length,
      canAddBend: bends.length < MAX_EDGE_BENDS,
      color: km.color,
      icon: km.icon,
      kindLabel: km.label,
      markerKey,
      curveOffset: offset,
      targetLarge,
      strokeW,
      path: curve.path,
      mx: curve.mx,
      my: curve.my,
      handles: curve.handles || [],
      addPoints: curve.addPoints || [],
      handleNearLabel: Boolean(curve.handleNearLabel),
      pillText,
      svgLabel,
      pillW,
      pillX: -Math.round(pillW / 2),
      trustBadge,
      tip: `${a?.name || "?"} ${l.mutual ? "⇄" : "→"} ${b?.name || "?"} · ${isPersonal ? "Личная" : "Офиц."} · ${km.label} (${isPersonal ? formatAffinitySigned(aff) : formatTrustSigned(l.trust)})${isPact ? " · Тайный пакт (только стороны)" : (isGmOnly ? " · Только ГМ" : "")}${l.label ? ` · ${l.label}` : ""}${canEdit ? " · Тяните, чтобы изогнуть" : ""}`,
      selected: l.id === selEdge,
      dimmed,
      multiDim
    };
  });
  app._edgeBendsMap = Object.fromEntries(edges.map(e => [e.id, e.bends]));

  const multiSelection = isMultiSel ? _buildMultiSelection(activeMultiIds, nodeById, isGM) : null;
  const selectedNode = (selNode && nodeById.has(selNode))
    ? _buildSelectedNode(selNode, nodeById, edges, vis, rawReg, user, isGM)
    : null;
  const selectedEdge = selEdgeObj
    ? _buildSelectedEdge(app, selEdgeObj, nodeById, rawReg, user)
    : null;

  const focusName = app.focusActorId ? resolveNodeProfile(app.focusActorId, rawReg, user).name : "";
  const connectFromName = app.connectFromId ? resolveNodeProfile(app.connectFromId, rawReg, user).name : "";

  const kindFilters = RELATION_KINDS.map(k => ({
    ...k,
    count: kindCountMap[k.key] || 0,
    hasLinks: (kindCountMap[k.key] || 0) > 0,
    active: k.key === app.kindFilter
  }));
  const personalKindFilters = PERSONAL_RELATION_KINDS.map(k => ({
    ...k,
    filterKey: `p:${k.key}`,
    count: pKindCountMap[k.key] || 0,
    hasLinks: (pKindCountMap[k.key] || 0) > 0,
    active: app.kindFilter === `p:${k.key}`
  }));
  const markerDefs = [
    ...RELATION_KINDS.map(k => ({ id: k.key, color: k.color })),
    ...PERSONAL_RELATION_KINDS.map(k => ({ id: `p-${k.key}`, color: k.color }))
  ];
  const kindFilterByKey = new Map(kindFilters.map(k => [k.key, k]));
  const legendGroups = [
    {
      id: "personal",
      title: "Личные связи (−100…+100)",
      icon: "fa-heart-pulse",
      items: personalKindFilters.map(k => ({ ...k, key: k.filterKey })),
      total: personalKindFilters.reduce((n, item) => n + item.count, 0)
    },
    ...LEGEND_GROUP_DEFS.map(g => {
      const items = g.keys.map(k => kindFilterByKey.get(k)).filter(Boolean);
      const total = items.reduce((n, item) => n + item.count, 0);
      return { ...g, items, total };
    })
  ];

  const activeKindFilters = app.scopeFilter === "personal"
    ? personalKindFilters.map(k => ({ ...k, key: k.filterKey }))
    : app.scopeFilter === "official"
      ? kindFilters.filter(k => !scopedLinks.length || k.count > 0 || k.active)
      : [
          ...kindFilters.filter(k => k.count > 0 || k.active),
          ...personalKindFilters.filter(k => k.count > 0 || k.active).map(k => ({ ...k, key: k.filterKey, label: `♦ ${k.label}` }))
        ];

  const isPersonalCtx = app._isPersonalContext();
  const resolvedScope = app._resolveConnectScope();
  const allDrawings = (vis.drawings || []).map(d => prepareDrawingView(d, user));
  const theaterFrames = allDrawings
    .filter(d => d.isRect && d.label)
    .map(d => ({
      id: d.id,
      label: d.label,
      shortLabel: d.label.split("—")[0].replace(/[«»]/g, "").trim().slice(0, 22),
      color: d.color,
      x: d.x, y: d.y, w: d.w, h: d.h
    }));
  // В режиме «Окружение» скрываем пустые рамки других театров и не растягиваем по ним зум
  const drawings = app.onlyFocusCircle
    ? allDrawings.filter(d => !d.isRect || nodes.some(n => n.x >= d.x && n.x <= d.x + d.w && n.y >= d.y && n.y <= d.y + d.h))
    : allDrawings;
  app._lastDrawBounds = app.onlyFocusCircle
    ? []
    : theaterFrames.map(t => ({ x: t.x, y: t.y, w: t.w, h: t.h }));
  app._theaterMap = Object.fromEntries(theaterFrames.map(t => [t.id, t]));
  const hasMyDrawings = isGM ? drawings.length > 0 : drawings.some(d => d.canDelete);
  const removedCount = isGM ? (rawReg.removedNodes || []).length : 0;
  const invScale = invEdgeScale(app.zoom);
  const hasSelection = Boolean(multiSelection || selectedNode || selectedEdge);
  const inspectorOpen = Boolean(app.inspectorOpen || hasSelection);
  const labelMode = app.labelMode === "all" ? "all" : "smart";
  const filtersExpanded = Boolean(app.filtersExpanded || app.kindFilter !== "all");

  return {
    isGM,
    nodes,
    edges,
    drawings,
    theaterFrames,
    hasTheaters: theaterFrames.length > 0,
    drawCount: drawings.length,
    hasNodes: nodes.length > 0 || drawings.length > 0,
    nodeCount: nodes.length,
    edgeCount: edges.length,
    officialCount,
    personalCount,
    factionCount,
    removedCount,
    scopeFilter: app.scopeFilter,
    multiSelection,
    selectedNode,
    selectedEdge,
    hasSelection,
    inspectorOpen,
    labelMode,
    isLabelsAll: labelMode === "all",
    filtersExpanded,
    isZoomFar: app.zoom < 0.54,
    isZoomMid: app.zoom >= 0.54 && app.zoom < 0.84,
    isZoomNear: app.zoom >= 0.84,
    dragTool: app.dragTool,
    isSelectTool: app.dragTool === "select",
    drawTool: app.drawTool,
    isDrawMode: Boolean(app.drawTool),
    drawToolPen: app.drawTool === "pen",
    drawToolRect: app.drawTool === "rect",
    drawToolText: app.drawTool === "text",
    drawToolErase: app.drawTool === "erase",
    drawColor: app.drawColor,
    drawWidth: app.drawWidth,
    drawColors: GRAPH_DRAW_COLORS.map(c => ({ ...c, active: c.hex === app.drawColor })),
    hasMyDrawings,
    focusName,
    onlyFocusCircle: app.onlyFocusCircle,
    kindFilter: app.kindFilter,
    hasKindFilter: app.kindFilter !== "all" || app.scopeFilter !== "all",
    kindFilters,
    markerDefs,
    legendGroups,
    activeKindFilters,
    searchQuery: app.searchQuery,
    showHidden: app.showHidden,
    connectMode: app.connectMode,
    connectIsPersonal: resolvedScope === "personal",
    connectIsOfficialOn: app.connectMode && resolvedScope === "official",
    connectIsPersonalOn: app.connectMode && resolvedScope === "personal",
    isPersonalTab: isPersonalCtx,
    isOfficialTab: app.scopeFilter === "official",
    connectFromName,
    panX: Math.round(app.panX),
    panY: Math.round(app.panY),
    zoom: app.zoom,
    invEdgeScale: invScale,
    markerSize: Math.round(15 * invScale),
    zoomPct: Math.round(app.zoom * 100)
  };
}
