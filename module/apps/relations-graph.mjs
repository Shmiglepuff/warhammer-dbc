// module/apps/relations-graph.mjs
// Интерактивное окно «Паутина Связей» (AppV2):
// 60 FPS pan/zoom/drag, цветные кривые связей, фильтры, инспектор досье и живая синхронизация ГМ ↔ игроки.

import { ensureStyle } from "../helpers/lazy-css.mjs";
import {
  RELATION_KINDS,
  PERSONAL_RELATION_KINDS,
  TRUST_SCALE,
  GRAPH_DRAW_COLORS,
  relationKindMeta,
  personalKindMeta,
  linkKindMeta,
  npcStatusMeta,
  trustLabel,
  formatTrustSigned,
  clampAffinity,
  affinityLabel,
  affinityColor,
  formatAffinitySigned,
  trustToAffinity,
  affinityToTrust,
  isFactionNodeId,
  isAliasNodeId,
  normalizeLinkVisibility
} from "../constants/relations.mjs";
import { decorateCogFrame } from "../sheets/v2/legacy-sheet.mjs";
import { hasOwnerPerm } from "../helpers/socket-auth.mjs";
import { esc } from "../helpers/html.mjs";
import { WhDialog } from "../helpers/dialog.mjs";
import {
  computeGraphLayout,
  selectNodesInRect,
  arrangeNodesGroup,
  computeEdgeCurve,
  MAX_EDGE_BENDS,
  sanitizeEdgeBends,
  worldPointToEdgeBend,
  edgeBendToWorldPoint,
  reverseEdgeBends,
  flipEdgeBends
} from "./relations/layout.mjs";
import { pointsToSvgPath, prepareDrawingView } from "./relations/drawings.mjs";
import {
  loadRelationsRegistry,
  getVisibleRegistry,
  resolveNodeProfile,
  baseActorIdOf,
  canUserSeeNode,
  canUserWriteLink,
  ownedActorIdsForUser,
  upsertRelationLink,
  deleteRelationLink,
  setKnownNpc,
  upsertFaction,
  saveRelationsLayout,
  createNodeAliases,
  updateNodeAlias,
  removeNodesFromBoard,
  setNodesHidden,
  addGraphDrawing,
  deleteGraphDrawing,
  clearGraphDrawings,
  registerRelationsRefresher,
  unregisterRelationsRefresher
} from "./relations/store.mjs";
import {
  openRelationLinkDialog,
  openKnownNpcsManager,
  openNpcDossierDialog,
  openFactionDialog,
  openFactionAttitudeDialog,
  openPlaceTokenDialog
} from "./relations/dialogs.mjs";

const _api = globalThis.foundry?.applications?.api || {};
const BaseApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2)
  : class {};

const LEGEND_GROUP_DEFS = Object.freeze([
  { id: "bonds",     title: "Союзы и кровь",      icon: "fa-shield-halved", keys: ["ally", "brotherhood", "romance", "family"] },
  { id: "hierarchy", title: "Иерархия и служба",  icon: "fa-crown",         keys: ["mentor", "patron", "vassal", "subordinate"] },
  { id: "intrigue",  title: "Интриги и расчёт",   icon: "fa-scale-balanced",keys: ["bond", "debt", "contact", "neutral"] },
  { id: "hostility", title: "Конфликт и вражда",  icon: "fa-skull",         keys: ["suspicion", "rival", "betrayer", "enemy"] }
]);

function _edgeCurve(ax, ay, bx, by, curveOffset = 18, directed = false, targetLarge = false, zoom = 1, bends = null) {
  return computeEdgeCurve(ax, ay, bx, by, { curveOffset, bends, directed, targetLarge, zoom });
}

function _invEdgeScale(zoom) {
  const z = Math.max(0.35, Number(zoom) || 1);
  const target = Math.max(0.84, Math.min(1.42, z));
  return Number((target / z).toFixed(4));
}

export class RelationsGraphApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-relations-graph",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-rel-graph"],
    position: {
      width: Math.min(1200, (globalThis.innerWidth || 1280) - 60),
      height: Math.min(780, (globalThis.innerHeight || 900) - 60)
    },
    window: { title: "Паутина Связей — Досье кампании", resizable: true, icon: "fa-solid fa-diagram-project" }
  };

  static PARTS = {
    main: { template: "systems/warhammer-dbc/templates/apps/relations-graph.hbs", scrollable: [".rg-insp"] }
  };

  constructor(options = {}) {
    const pos = {
      width: Math.min(1200, (globalThis.innerWidth || 1280) - 60),
      height: Math.min(780, (globalThis.innerHeight || 900) - 60)
    };
    super(foundry.utils.mergeObject({ position: pos }, options, { inplace: false }));
    this.focusActorId = options.focusActorId || "";
    this.onlyFocusCircle = Boolean(options.onlyFocusCircle);
    this.selectedNodeIds = new Set(options.focusActorId ? [options.focusActorId] : []);
    this.selectedNodeId = options.focusActorId || "";
    this.selectedEdgeId = options.selectedEdgeId || "";
    this.scopeFilter = "all";
    this.kindFilter = "all";
    this.searchQuery = "";
    this.showHidden = true;
    this.connectMode = false;
    this.connectFromId = "";
    this.connectScope = "";
    this.dragTool = "select";
    this.drawTool = "";
    this.drawColor = GRAPH_DRAW_COLORS[0].hex;
    this.drawWidth = 3;
    this._spaceHeld = false;
    this.panX = 0;
    this.panY = 0;
    this.zoom = 1;
    this._needsFit = true;
    this._localPos = {};
    this._localBends = {};
    this._edgeBendsMap = {};
    this._lastPositions = {};
    this._onSync = () => { if (this.rendered) this.render(); };
    registerRelationsRefresher(this._onSync);
  }

  _setSelection(ids = []) {
    const uniq = [...new Set((ids || []).filter(Boolean))];
    this.selectedNodeIds = new Set(uniq);
    this.selectedNodeId = uniq.length === 1 ? uniq[0] : "";
    if (uniq.length > 0) this.selectedEdgeId = "";
  }

  async close(options) {
    unregisterRelationsRefresher(this._onSync);
    if (this._onWinDragEnd) {
      globalThis.window?.removeEventListener?.("dragend", this._onWinDragEnd, true);
      this._onWinDragEnd = null;
    }
    if (this._onKeyDown) {
      globalThis.window?.removeEventListener?.("keydown", this._onKeyDown);
      this._onKeyDown = null;
    }
    if (this._onKeyUp) {
      globalThis.window?.removeEventListener?.("keyup", this._onKeyUp);
      this._onKeyUp = null;
    }
    if (this._abortEdgeDrag) {
      this._abortEdgeDrag();
      this._abortEdgeDrag = null;
    }
    this._spaceHeld = false;
    if (_graphInstance === this) _graphInstance = null;
    return super.close(options);
  }

  _isPersonalContext() {
    return this.scopeFilter === "personal" || String(this.kindFilter || "").startsWith("p:");
  }

  _resolveConnectScope() {
    if (this.connectScope === "personal" || this.connectScope === "official") return this.connectScope;
    if (this._isPersonalContext()) return "personal";
    return "official";
  }

  async _createOrSelectLink(fromId, toId, { bondScope = "" } = {}) {
    if (!fromId || !toId || fromId === toId) return false;
    const targetScope = (bondScope === "personal" || bondScope === "official")
      ? bondScope
      : this._resolveConnectScope();
    const visReg = getVisibleRegistry(game.user, loadRelationsRegistry());
    const existing = visReg.links.find(l =>
      l.bondScope === targetScope
      && (
        (l.fromId === fromId && l.toId === toId)
        || (l.mutual && l.fromId === toId && l.toId === fromId)
      )
    );
    if (existing) {
      this._setSelection([]);
      this.selectedEdgeId = existing.id;
      this.render();
      return true;
    }
    this._pendingSelectPair = { fromId, toId, bondScope: targetScope };
    let payload;
    if (targetScope === "personal") {
      const pk = String(this.kindFilter || "").startsWith("p:") ? this.kindFilter.slice(2) : "colleague";
      const pkMeta = personalKindMeta(pk);
      payload = {
        fromId,
        toId,
        bondScope: "personal",
        personalKind: pkMeta?.key || "colleague",
        affinity: pkMeta?.defaultAffinity ?? 0,
        mutual: true
      };
    } else {
      payload = { fromId, toId, bondScope: "official", kind: "contact", trust: 0, mutual: true };
    }
    const ok = await upsertRelationLink(payload);
    if (!ok) {
      this._pendingSelectPair = null;
      return false;
    }
    const nextVis = getVisibleRegistry(game.user, loadRelationsRegistry());
    const created = nextVis.links.find(l =>
      l.bondScope === targetScope
      && ((l.fromId === fromId && l.toId === toId) || (l.fromId === toId && l.toId === fromId))
    );
    if (created) {
      this._pendingSelectPair = null;
      this._setSelection([]);
      this.selectedEdgeId = created.id;
      this.render();
    }
    return true;
  }

  setFocus(actorId, { edgeId = "", onlyCircle = false } = {}) {
    if (actorId) {
      this.focusActorId = actorId;
      this._setSelection(edgeId ? [] : [actorId]);
      this.onlyFocusCircle = Boolean(onlyCircle);
    }
    if (edgeId) {
      this._setSelection([]);
      this.selectedEdgeId = edgeId;
    }
    this._needsFit = true;
    if (this.rendered) this.render();
  }

  _collectGraphModel() {
    const user = globalThis.game?.user;
    const isGM = Boolean(user?.isGM);
    const rawReg = loadRelationsRegistry();
    const vis = getVisibleRegistry(user, rawReg);

    let baseLinks = vis.links;
    if (isGM && !this.showHidden) baseLinks = baseLinks.filter(l => !l.gmHidden);
    const officialCount = baseLinks.filter(l => l.bondScope !== "personal").length;
    const personalCount = baseLinks.filter(l => l.bondScope === "personal").length;
    const factionCount = Object.keys(vis.factions || {}).length;

    let scopedLinks = baseLinks;
    if (this.scopeFilter === "official") scopedLinks = baseLinks.filter(l => l.bondScope !== "personal");
    else if (this.scopeFilter === "personal") scopedLinks = baseLinks.filter(l => l.bondScope === "personal");
    else if (this.scopeFilter === "factions") scopedLinks = baseLinks.filter(l => isFactionNodeId(l.fromId) || isFactionNodeId(l.toId));

    const kindCountMap = {};
    const pKindCountMap = {};
    for (const l of scopedLinks) {
      if (l.bondScope === "personal") pKindCountMap[l.personalKind || "colleague"] = (pKindCountMap[l.personalKind || "colleague"] || 0) + 1;
      else kindCountMap[l.kind] = (kindCountMap[l.kind] || 0) + 1;
    }

    let links = scopedLinks;
    if (this.kindFilter !== "all") {
      if (this.kindFilter.startsWith("p:")) {
        const pk = this.kindFilter.slice(2);
        links = scopedLinks.filter(l => l.bondScope === "personal" && (l.personalKind || "colleague") === pk);
      } else {
        links = scopedLinks.filter(l => l.bondScope !== "personal" && l.kind === this.kindFilter);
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
    for (const id of Object.keys(vis.factions || {})) nodeIds.add(id);
    if (this.scopeFilter !== "factions") {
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
    if (this.focusActorId && !removedSet.has(this.focusActorId) && canUserSeeNode(this.focusActorId, rawReg, user)) {
      nodeIds.add(this.focusActorId);
    }

    // Режим «Окружение фокусного персонажа»
    if (this.onlyFocusCircle && this.focusActorId) {
      const keep = new Set([this.focusActorId]);
      for (const l of links) {
        if (l.fromId === this.focusActorId) keep.add(l.toId);
        else if (l.toId === this.focusActorId) keep.add(l.fromId);
      }
      for (const id of [...nodeIds]) if (!keep.has(id)) nodeIds.delete(id);
      links = links.filter(l => keep.has(l.fromId) && keep.has(l.toId));
    }

    const rawNodes = [...nodeIds].map(id => resolveNodeProfile(id, rawReg, user));
    const mergedSaved = { ...(vis.layout || {}) };
    // Сохраняем текущие координаты уже размещённых узлов, чтобы при перетаскивании одного токена или добавлении связи остальные не сдвигались
    for (const [id, p] of Object.entries(this._lastPositions || {})) {
      if (!mergedSaved[id] && Number.isFinite(p?.x) && Number.isFinite(p?.y)) {
        mergedSaved[id] = { x: p.x, y: p.y, pinned: true };
      }
    }
    for (const [id, p] of Object.entries(this._localPos)) {
      mergedSaved[id] = { x: p.x, y: p.y, pinned: true };
    }
    const positions = computeGraphLayout(rawNodes, links, mergedSaved, {
      focusId: this.onlyFocusCircle ? this.focusActorId : "",
      width: 820,
      height: 580
    });
    this._lastPositions = positions;

    // Поиск и подсветка выделенного узла/ребра
    if (this._pendingSelectPair) {
      const pp = this._pendingSelectPair;
      const found = links.find(l =>
        (!pp.bondScope || l.bondScope === pp.bondScope)
        && ((l.fromId === pp.fromId && l.toId === pp.toId) || (l.fromId === pp.toId && l.toId === pp.fromId))
      );
      if (found) {
        this._setSelection([]);
        this.selectedEdgeId = found.id;
        this._pendingSelectPair = null;
      }
    }
    const q = this.searchQuery.trim().toLowerCase();
    const activeMultiIds = [...this.selectedNodeIds].filter(id => nodeIds.has(id));
    if (activeMultiIds.length !== this.selectedNodeIds.size) {
      this.selectedNodeIds = new Set(activeMultiIds);
    }
    const isMultiSel = activeMultiIds.length >= 2;
    const selNode = !isMultiSel
      ? (activeMultiIds[0] || (this.selectedNodeId && nodeIds.has(this.selectedNodeId) ? this.selectedNodeId : ""))
      : "";
    if (selNode && this.selectedNodeIds.size === 0) this.selectedNodeIds.add(selNode);
    const selEdge = !isMultiSel && this.selectedEdgeId && links.some(l => l.id === this.selectedEdgeId) ? this.selectedEdgeId : "";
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
      const inMulti = isMultiSel && this.selectedNodeIds.has(p.id);
      let dimmed = !matchSearch;
      if (!dimmed && !this.connectMode && selNode && !selNeighbors.has(p.id)) dimmed = true;
      if (!dimmed && !this.connectMode && selEdgeObj && p.id !== selEdgeObj.fromId && p.id !== selEdgeObj.toId) dimmed = true;
      const multiDim = !dimmed && !this.connectMode && isMultiSel && !inMulti;
      const standing = p.isFaction ? clampAffinity(p.partyStanding) : 0;
      return {
        ...p,
        x: pt.x,
        y: pt.y,
        sx: Math.round(this.panX + pt.x * this.zoom),
        sy: Math.round(this.panY + pt.y * this.zoom),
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
        isFocus: p.id === this.focusActorId,
        connectSource: this.connectMode && p.id === this.connectFromId,
        dimmed
      };
    });

    const nodeById = new Map(nodes.map(n => [n.id, n]));
    const pairCount = new Map();
    for (const l of links) {
      const pk = l.fromId < l.toId ? `${l.fromId}|${l.toId}` : `${l.toId}|${l.fromId}`;
      pairCount.set(pk, (pairCount.get(pk) || 0) + 1);
    }
    const edges = links.map(l => {
      const a = nodeById.get(l.fromId);
      const b = nodeById.get(l.toId);
      const isPersonal = l.bondScope === "personal";
      const km = linkKindMeta(l);
      const pk = l.fromId < l.toId ? `${l.fromId}|${l.toId}` : `${l.toId}|${l.fromId}`;
      const hasParallel = (pairCount.get(pk) || 0) > 1;
      const offset = hasParallel ? (isPersonal ? -28 : 28) : (l.mutual ? 16 : 26);
      const targetLarge = Boolean(b?.isParty || b?.isFaction);
      const rawLink = rawReg.links.find(x => x.id === l.id) || l;
      const canEdit = canUserWriteLink(l.fromId, l.toId, rawReg, user, rawLink);
      const savedBends = sanitizeEdgeBends(l.bends);
      const localBends = Object.prototype.hasOwnProperty.call(this._localBends, l.id)
        ? sanitizeEdgeBends(this._localBends[l.id])
        : null;
      const bends = localBends ?? savedBends;
      if (localBends && JSON.stringify(localBends) === JSON.stringify(savedBends)) {
        delete this._localBends[l.id];
      }
      const curve = _edgeCurve(a?.x || 0, a?.y || 0, b?.x || 0, b?.y || 0, offset, !l.mutual, targetLarge, this.zoom, bends);
      const matchSearch = !q
        || `${l.label} ${km.label} ${a?.name || ""} ${b?.name || ""}`.toLowerCase().includes(q);
      let dimmed = !matchSearch;
      if (!dimmed && selNode && l.fromId !== selNode && l.toId !== selNode) dimmed = true;
      if (!dimmed && selEdge && l.id !== selEdge) dimmed = true;
      const multiDim = !dimmed && isMultiSel && !(this.selectedNodeIds.has(l.fromId) && this.selectedNodeIds.has(l.toId));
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
    this._edgeBendsMap = Object.fromEntries(edges.map(e => [e.id, e.bends]));

    // Инспектор группового выделения (рамкой или Shift+кликом)
    let multiSelection = null;
    if (isMultiSel) {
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
      multiSelection = {
        count: selItems.length,
        items: selItems,
        cloneableCount: selItems.filter(n => !n.isFaction && Boolean(n.actorId)).length,
        removableCount: isGM ? selItems.length : 0
      };
    }

    // Инспектор выбранного узла (персонаж, НПС, токен-копия или фракция)
    let selectedNode = null;
    if (selNode && nodeById.has(selNode)) {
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

      selectedNode = {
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

    // Инспектор выбранной связи
    let selectedEdge = null;
    if (selEdgeObj) {
      const fromP = nodeById.get(selEdgeObj.fromId) || resolveNodeProfile(selEdgeObj.fromId, rawReg, user);
      const toP = nodeById.get(selEdgeObj.toId) || resolveNodeProfile(selEdgeObj.toId, rawReg, user);
      const isPersonal = selEdgeObj.bondScope === "personal";
      const km = linkKindMeta(selEdgeObj);
      const rawLink = rawReg.links.find(x => x.id === selEdgeObj.id) || selEdgeObj;
      const aff = clampAffinity(selEdgeObj.affinity ?? 0);
      const curBends = this._edgeBendsMap[selEdgeObj.id] ?? sanitizeEdgeBends(selEdgeObj.bends);
      const visMode = normalizeLinkVisibility(selEdgeObj.visibility, Boolean(selEdgeObj.gmHidden));
      selectedEdge = {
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

    const focusName = this.focusActorId ? resolveNodeProfile(this.focusActorId, rawReg, user).name : "";
    const connectFromName = this.connectFromId ? resolveNodeProfile(this.connectFromId, rawReg, user).name : "";

    const kindFilters = RELATION_KINDS.map(k => ({
      ...k,
      count: kindCountMap[k.key] || 0,
      hasLinks: (kindCountMap[k.key] || 0) > 0,
      active: k.key === this.kindFilter
    }));
    const personalKindFilters = PERSONAL_RELATION_KINDS.map(k => ({
      ...k,
      filterKey: `p:${k.key}`,
      count: pKindCountMap[k.key] || 0,
      hasLinks: (pKindCountMap[k.key] || 0) > 0,
      active: this.kindFilter === `p:${k.key}`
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

    const activeKindFilters = this.scopeFilter === "personal"
      ? personalKindFilters.map(k => ({ ...k, key: k.filterKey }))
      : this.scopeFilter === "official"
        ? kindFilters.filter(k => !scopedLinks.length || k.count > 0 || k.active)
        : [
            ...kindFilters.filter(k => k.count > 0 || k.active),
            ...personalKindFilters.filter(k => k.count > 0 || k.active).map(k => ({ ...k, key: k.filterKey, label: `♦ ${k.label}` }))
          ];

    const isPersonalCtx = this._isPersonalContext();
    const resolvedScope = this._resolveConnectScope();
    const drawings = (vis.drawings || []).map(d => prepareDrawingView(d, user));
    const hasMyDrawings = isGM ? drawings.length > 0 : drawings.some(d => d.canDelete);
    const removedCount = isGM ? (rawReg.removedNodes || []).length : 0;

    return {
      isGM,
      nodes,
      edges,
      drawings,
      drawCount: drawings.length,
      hasNodes: nodes.length > 0 || drawings.length > 0,
      nodeCount: nodes.length,
      edgeCount: edges.length,
      officialCount,
      personalCount,
      factionCount,
      removedCount,
      scopeFilter: this.scopeFilter,
      multiSelection,
      selectedNode,
      selectedEdge,
      dragTool: this.dragTool,
      isSelectTool: this.dragTool === "select",
      drawTool: this.drawTool,
      isDrawMode: Boolean(this.drawTool),
      drawToolPen: this.drawTool === "pen",
      drawToolRect: this.drawTool === "rect",
      drawToolText: this.drawTool === "text",
      drawToolErase: this.drawTool === "erase",
      drawColor: this.drawColor,
      drawWidth: this.drawWidth,
      drawColors: GRAPH_DRAW_COLORS.map(c => ({ ...c, active: c.hex === this.drawColor })),
      hasMyDrawings,
      focusName,
      onlyFocusCircle: this.onlyFocusCircle,
      kindFilter: this.kindFilter,
      hasKindFilter: this.kindFilter !== "all" || this.scopeFilter !== "all",
      kindFilters,
      markerDefs,
      legendGroups,
      activeKindFilters,
      searchQuery: this.searchQuery,
      showHidden: this.showHidden,
      connectMode: this.connectMode,
      connectIsPersonal: resolvedScope === "personal",
      connectIsOfficialOn: this.connectMode && resolvedScope === "official",
      connectIsPersonalOn: this.connectMode && resolvedScope === "personal",
      isPersonalTab: isPersonalCtx,
      isOfficialTab: this.scopeFilter === "official",
      connectFromName,
      panX: Math.round(this.panX),
      panY: Math.round(this.panY),
      zoom: this.zoom,
      invEdgeScale: _invEdgeScale(this.zoom),
      markerSize: Math.round(15 * _invEdgeScale(this.zoom)),
      zoomPct: Math.round(this.zoom * 100)
    };
  }

  async _prepareContext(options) {
    await ensureStyle("relations");
    registerRelationsRefresher(this._onSync);
    return { ...(await super._prepareContext(options)), ...this._collectGraphModel() };
  }

  _fitToViewport(root) {
    const vp = root?.querySelector?.(".rg-viewport");
    const coords = Object.values(this._lastPositions || {});
    if (!vp || !coords.length) return;
    const w = vp.clientWidth || 820;
    const h = vp.clientHeight || 580;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const c of coords) {
      if (c.x < minX) minX = c.x;
      if (c.x > maxX) maxX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.y > maxY) maxY = c.y;
    }
    const padX = 110, padY = 100;
    const spanX = Math.max(220, (maxX - minX) + padX * 2);
    const spanY = Math.max(180, (maxY - minY) + padY * 2);
    this.zoom = Math.max(0.45, Math.min(1.25, Math.min(w / spanX, h / spanY)));
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    this.panX = Math.round(w / 2 - midX * this.zoom);
    this.panY = Math.round(h / 2 - midY * this.zoom);
    this._applyStageTransform(root);
  }

  _fitEdgeLabelBoxes(root) {
    const measure = () => {
      const nodes = root?.querySelectorAll?.(".rg-elbl-scale");
      if (!nodes?.length) return;
      // 2-проходный read/write без чередующихся SVG layout reflow (N reflow → 1 reflow)
      const updates = [];
      for (const sc of nodes) {
        const tx = sc.querySelector(".rg-elbl-tx");
        const bg = sc.querySelector(".rg-elbl-bg");
        if (!tx || !bg || typeof tx.getBBox !== "function") continue;
        try {
          const bb = tx.getBBox();
          if (bb.width > 0) updates.push([bg, Math.max(52, Math.ceil(bb.width + 20))]);
        } catch { /* SVG not yet laid out */ }
      }
      for (const [bg, w] of updates) {
        bg.setAttribute("width", String(w));
        bg.setAttribute("x", String(-Math.round(w / 2)));
      }
    };
    measure();
    if (globalThis.document?.fonts && globalThis.document.fonts.status !== "loaded") {
      globalThis.document.fonts.ready?.then?.(() => {
        if (root?.isConnected) measure();
      });
    }
  }

  _getStageCache(root) {
    if (this._stageCache?.root === root && this._stageCache.vp?.isConnected) return this._stageCache;
    const vp = root?.querySelector?.(".rg-viewport") || null;
    const svgWorld = root?.querySelector?.(".rg-svg-world") || null;
    const zLbl = root?.querySelector?.(".rg-zoom-pct") || null;
    const elblScales = root ? [...root.querySelectorAll(".rg-elbl-scale")] : [];
    const markers = root ? [...root.querySelectorAll(".rg-edges defs marker")] : [];
    const directedEdges = root
      ? [...root.querySelectorAll(".rg-edge[data-directed='1']")].map(g => ({
        g,
        id: g.dataset.edgeId || "",
        from: g.dataset.from,
        to: g.dataset.to,
        offset: Number(g.dataset.offset) || 26,
        targetLarge: g.dataset.tlarge === "1",
        paths: [...g.querySelectorAll(".rg-edge-hit, .rg-edge-line")],
        tag: g.querySelector(".rg-elbl-g"),
        handles: [...g.querySelectorAll(".rg-bend-handle")],
        addPts: [...g.querySelectorAll(".rg-bend-add")]
      }))
      : [];
    const nodes = root ? [...root.querySelectorAll(".rg-node[data-wx]")] : [];
    this._stageCache = { root, vp, svgWorld, zLbl, elblScales, markers, directedEdges, nodes, lastZoom: null };
    return this._stageCache;
  }

  _updateEdgeEntryDom(de, c) {
    for (const p of de.paths) p.setAttribute("d", c.path);
    if (de.tag) de.tag.setAttribute("transform", `translate(${c.mx} ${c.my})`);
    if (de.g) de.g.classList.toggle("is-lbl-lift", Boolean(c.handleNearLabel));
    if (de.handles?.length && c.handles?.length) {
      for (const hEl of de.handles) {
        const idx = Number(hEl.dataset.bendIdx);
        const pt = c.handles[idx];
        if (pt) hEl.setAttribute("transform", `translate(${pt.x} ${pt.y})`);
      }
    }
    if (de.addPts?.length && c.addPoints?.length) {
      for (let i = 0; i < de.addPts.length; i++) {
        const pt = c.addPoints[i];
        if (pt) de.addPts[i].setAttribute("transform", `translate(${pt.x} ${pt.y})`);
      }
    }
  }

  _applyStageTransform(root, { zoomChanged = true } = {}) {
    const cache = this._getStageCache(root);
    const px = Math.round(this.panX);
    const py = Math.round(this.panY);
    const z = this.zoom;
    const needZoom = zoomChanged || cache.lastZoom !== z;
    if (needZoom) {
      const inv = _invEdgeScale(z);
      const markerSz = String(Math.round(15 * inv));
      if (cache.vp) cache.vp.style.setProperty("--rg-z", String(z));
      for (const m of cache.markers) {
        m.setAttribute("markerWidth", markerSz);
        m.setAttribute("markerHeight", markerSz);
      }
      for (const de of cache.directedEdges) {
        const pa = this._lastPositions?.[de.from];
        const pb = this._lastPositions?.[de.to];
        if (!pa || !pb) continue;
        const bends = this._edgeBendsMap?.[de.id] || null;
        const c = _edgeCurve(pa.x, pa.y, pb.x, pb.y, de.offset, true, de.targetLarge, z, bends);
        this._updateEdgeEntryDom(de, c);
      }
      for (const el of cache.elblScales) el.setAttribute("transform", `scale(${inv})`);
      if (cache.zLbl) cache.zLbl.textContent = `${Math.round(z * 100)}%`;
      cache.lastZoom = z;
    }
    if (cache.svgWorld) cache.svgWorld.setAttribute("transform", `translate(${px} ${py}) scale(${z})`);
    for (const el of cache.nodes) {
      const wx = Number(el.dataset.wx) || 0;
      const wy = Number(el.dataset.wy) || 0;
      el.style.transform = `translate3d(${Math.round(px + wx * z)}px,${Math.round(py + wy * z)}px,0) translate(-50%,-50%)`;
    }
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    decorateCogFrame(this.element);
    const part = this.element.querySelector('[data-application-part="main"]') ?? this.element;
    this._fitEdgeLabelBoxes(part);
    if (this._needsFit) {
      this._needsFit = false;
      this._fitToViewport(part);
    }
    this._wireInteractions(part);
  }

  _wireInteractions(root) {
    const on = (sel, evt, fn) => root.querySelectorAll(sel).forEach(el => el.addEventListener(evt, fn));

    // Поиск и фильтры
    const search = root.querySelector(".rg-search");
    if (search) {
      let t = null;
      search.addEventListener("input", () => {
        clearTimeout(t);
        t = setTimeout(() => { this.searchQuery = search.value; this.render(); }, 180);
      });
    }
    on(".rg-pill[data-scope]", "click", e => {
      this.scopeFilter = e.currentTarget.dataset.scope || "all";
      this.kindFilter = "all";
      if (this.connectMode) {
        this.connectScope = this.scopeFilter === "personal" ? "personal" : (this.scopeFilter === "official" ? "official" : "");
      }
      this.render();
    });
    on(".rg-pill[data-kind]", "click", e => {
      this.kindFilter = e.currentTarget.dataset.kind || "all";
      if (this.connectMode) {
        this.connectScope = this._isPersonalContext() ? "personal" : (this.scopeFilter === "official" ? "official" : "");
      }
      this.render();
    });
    const toggleLegKind = e => {
      const next = e.currentTarget.dataset.kind || "all";
      if (next === "all") {
        this.scopeFilter = "all";
        this.kindFilter = "all";
      } else {
        this.kindFilter = (this.kindFilter === next) ? "all" : next;
        if (this.kindFilter.startsWith("p:") && this.scopeFilter === "official") this.scopeFilter = "all";
        else if (this.kindFilter !== "all" && !this.kindFilter.startsWith("p:") && this.scopeFilter === "personal") this.scopeFilter = "all";
      }
      if (this.connectMode) {
        this.connectScope = this._isPersonalContext() ? "personal" : (this.scopeFilter === "official" ? "official" : "");
      }
      this.render();
    };
    on("[data-act=add-faction]", "click", () => openFactionDialog());
    on("[data-act=edit-faction]", "click", e => {
      const fid = e.currentTarget.dataset.fid || "";
      const fac = loadRelationsRegistry().factions?.[fid];
      if (fac) openFactionDialog({ faction: fac });
    });
    on("[data-act=fac-attitude]", "click", e => {
      const fid = e.currentTarget.dataset.fid || "";
      const aid = e.currentTarget.dataset.aid || "";
      if (fid) openFactionAttitudeDialog({ factionId: fid, actorId: aid });
    });
    on("[data-act=fac-standing-step]", "click", async e => {
      if (!globalThis.game?.user?.isGM) return;
      const fid = e.currentTarget.dataset.fid || "";
      const delta = Number(e.currentTarget.dataset.d) || 0;
      const fac = loadRelationsRegistry().factions?.[fid];
      if (!fac) return;
      await upsertFaction({ ...fac, partyStanding: clampAffinity((fac.partyStanding || 0) + delta) });
    });
    on("[data-act=set-edge-scope]", "click", async e => {
      const eid = e.currentTarget.dataset.edgeId || "";
      const nextScope = e.currentTarget.dataset.bscope === "personal" ? "personal" : "official";
      const link = loadRelationsRegistry().links.find(l => l.id === eid);
      if (!link || link.bondScope === nextScope) return;
      const nextAff = nextScope === "personal" ? (link.affinity || trustToAffinity(link.trust)) : link.affinity;
      if (this.scopeFilter === "official" && nextScope === "personal") this.scopeFilter = "personal";
      else if (this.scopeFilter === "personal" && nextScope === "official") this.scopeFilter = "official";
      await upsertRelationLink({ ...link, bondScope: nextScope, affinity: clampAffinity(nextAff) });
    });
    on("[data-act=set-edge-pkind]", "change", async e => {
      const eid = e.currentTarget.dataset.edgeId || "";
      const personalKind = e.currentTarget.value || "colleague";
      const link = loadRelationsRegistry().links.find(l => l.id === eid);
      if (!link || link.personalKind === personalKind) return;
      await upsertRelationLink({ ...link, bondScope: "personal", personalKind });
    });
    on("[data-act=set-affinity-range]", "change", async e => {
      const eid = e.currentTarget.dataset.edgeId || "";
      const aff = clampAffinity(e.currentTarget.value);
      const link = loadRelationsRegistry().links.find(l => l.id === eid);
      if (!link) return;
      await upsertRelationLink({ ...link, bondScope: "personal", affinity: aff, trust: affinityToTrust(aff) });
    });
    on("[data-act=set-affinity-step]", "click", async e => {
      const eid = e.currentTarget.dataset.edgeId || "";
      const delta = Number(e.currentTarget.dataset.d) || 0;
      const link = loadRelationsRegistry().links.find(l => l.id === eid);
      if (!link) return;
      const aff = clampAffinity((link.affinity || 0) + delta);
      await upsertRelationLink({ ...link, bondScope: "personal", affinity: aff, trust: affinityToTrust(aff) });
    });
    on(".rg-leg-card[data-kind], .rg-leg-reset[data-kind]", "click", toggleLegKind);
    on(".rg-leg-card[data-kind]", "keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleLegKind(e); }
    });
    on("[data-act=toggle-circle]", "click", () => {
      this.onlyFocusCircle = !this.onlyFocusCircle;
      this._needsFit = true;
      this.render();
    });
    on("[data-act=toggle-hidden]", "click", () => {
      this.showHidden = !this.showHidden;
      this.render();
    });
    on("[data-act=toggle-drag-tool]", "click", () => {
      this.drawTool = "";
      this.dragTool = this.dragTool === "select" ? "pan" : "select";
      this.render();
    });
    on("[data-act=place-token]", "click", () => {
      if (!globalThis.game?.user?.isGM) return;
      const vpEl = root.querySelector(".rg-viewport");
      const cx = (vpEl?.clientWidth || 760) / 2;
      const cy = (vpEl?.clientHeight || 540) / 2;
      const centerWorld = {
        x: Math.round((cx - this.panX) / this.zoom),
        y: Math.round((cy - this.panY) / this.zoom)
      };
      const onBoardIds = new Set(
        Object.keys(this._lastPositions || {}).filter(id => !isFactionNodeId(id) && !isAliasNodeId(id))
      );
      openPlaceTokenDialog({ centerWorld, onBoardIds });
    });
    on("[data-act=toggle-draw]", "click", () => {
      this.drawTool = this.drawTool ? "" : "pen";
      if (this.drawTool) {
        this.connectMode = false;
        this.connectFromId = "";
        this.connectScope = "";
      }
      this.render();
    });
    on("[data-act=draw-tool]", "click", e => {
      this.drawTool = e.currentTarget.dataset.tool || "pen";
      this.connectMode = false;
      this.connectFromId = "";
      this.connectScope = "";
      this.render();
    });
    on("[data-act=draw-color]", "click", e => {
      this.drawColor = e.currentTarget.dataset.color || GRAPH_DRAW_COLORS[0].hex;
      this.render();
    });
    on("[data-act=draw-width]", "click", e => {
      this.drawWidth = Math.max(1, Math.min(8, Number(e.currentTarget.dataset.w) || 3));
      this.render();
    });
    on("[data-act=draw-close]", "click", () => {
      this.drawTool = "";
      this.render();
    });
    on("[data-act=draw-undo]", "click", async () => {
      const user = globalThis.game?.user;
      const reg = loadRelationsRegistry();
      const list = reg.drawings || [];
      for (let i = list.length - 1; i >= 0; i--) {
        const d = list[i];
        if (user?.isGM || (d.createdBy && d.createdBy === user?.id)) {
          await deleteGraphDrawing(d.id);
          return;
        }
      }
    });
    on("[data-act=draw-clear]", "click", async () => {
      const isGM = Boolean(globalThis.game?.user?.isGM);
      const ok = await WhDialog.confirm({
        title: "Очистить рисунки на схеме",
        content: `<p>${isGM ? "Удалить все рисунки, рамки-группы и подписи с полотна связей?" : "Удалить все ваши рисунки и пометки с полотна связей?"}</p>`,
        defaultYes: false
      });
      if (ok) await clearGraphDrawings();
    });
    on("[data-act=multi-clear]", "click", () => {
      this._setSelection([]);
      this.render();
    });
    on("[data-act=multi-drop-one]", "click", e => {
      e.stopPropagation();
      const nid = e.currentTarget.dataset.nid || "";
      if (!nid) return;
      const next = [...this.selectedNodeIds].filter(id => id !== nid);
      this._setSelection(next);
      this.render();
    });
    on("[data-act=multi-arrange]", "click", async e => {
      const mode = e.currentTarget.dataset.mode || "row";
      const ids = [...this.selectedNodeIds];
      if (ids.length < 2) return;
      const arranged = arrangeNodesGroup(this._lastPositions, ids, mode);
      const movedKeys = Object.keys(arranged);
      if (!movedKeys.length) return;
      const pinnedBatch = {};
      for (const [id, pt] of Object.entries(this._lastPositions || {})) {
        if (!Number.isFinite(pt?.x) || !Number.isFinite(pt?.y)) continue;
        const nextPt = arranged[id] || { x: Math.round(pt.x), y: Math.round(pt.y) };
        this._lastPositions[id] = nextPt;
        this._localPos[id] = { x: nextPt.x, y: nextPt.y };
        pinnedBatch[id] = { x: nextPt.x, y: nextPt.y, pinned: true };
      }
      if (globalThis.game?.user?.isGM) {
        await saveRelationsLayout(pinnedBatch);
      } else {
        this.render();
      }
    });
    on("[data-act=multi-clone]", "click", async () => {
      if (!globalThis.game?.user?.isGM) return;
      const reg = loadRelationsRegistry();
      const ids = [...this.selectedNodeIds].filter(id => !isFactionNodeId(id) && Boolean(baseActorIdOf(id, reg)));
      if (!ids.length) return;
      let minX = Infinity, maxX = -Infinity;
      for (const id of ids) {
        const pt = this._lastPositions[id] || { x: 0, y: 0 };
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
      }
      const shiftX = Math.max(200, Math.round((maxX - minX) + 210));
      const newIds = [];
      const items = ids.map(id => {
        const baseAid = baseActorIdOf(id, reg);
        const pt = this._lastPositions[id] || { x: 0, y: 0 };
        const rnd = globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10);
        const nid = `dup_${rnd}`;
        newIds.push(nid);
        return { id: nid, actorId: baseAid, tag: "", x: Math.round(pt.x + shiftX), y: Math.round(pt.y) };
      });
      const ok = await createNodeAliases(items);
      if (ok) {
        this._setSelection(newIds);
        ui.notifications?.info(`Создана копия группы (${items.length} токенов) справа — можно выстраивать отдельные связи.`);
      }
    });
    on("[data-act=multi-scope]", "click", async e => {
      if (!globalThis.game?.user?.isGM) return;
      const hide = e.currentTarget.dataset.scope !== "all";
      const ids = [...this.selectedNodeIds];
      if (!ids.length) return;
      const ok = await setNodesHidden(ids, hide);
      if (ok) {
        ui.notifications?.info(hide ? `Скрыто от игроков: ${ids.length}.` : `Показано игрокам: ${ids.length}.`);
      }
    });
    on("[data-act=multi-remove]", "click", async () => {
      if (!globalThis.game?.user?.isGM) return;
      const ids = [...this.selectedNodeIds];
      if (!ids.length) return;
      const reg = loadRelationsRegistry();
      const idSet = new Set(ids);
      const affectedLinks = (reg.links || []).filter(l => idSet.has(l.fromId) || idSet.has(l.toId)).length;
      const msg = affectedLinks
        ? `<p>Убрать со схемы <b>${ids.length}</b> узлов и удалить <b>${affectedLinks}</b> связанных линий? Персонажи в списке Актёров останутся нетронутыми.</p>`
        : `<p>Убрать со схемы <b>${ids.length}</b> узлов? Персонажей всегда можно вернуть кнопкой «+ Токен» или перетащив из Актёров.</p>`;
      const confirmed = await WhDialog.confirm({ title: "Убрать узлы со схемы", content: msg, defaultYes: false });
      if (!confirmed) return;
      for (const id of ids) delete this._localPos[id];
      this._setSelection([]);
      const ok = await removeNodesFromBoard(ids, { deleteLinks: true });
      if (ok) ui.notifications?.info(`Убрано со схемы: ${ids.length}.`);
    });
    on("[data-act=connect-mode]", "click", e => {
      const reqScope = e.currentTarget.dataset.bscope || (this._isPersonalContext() ? "personal" : "official");
      if (this.connectMode && this._resolveConnectScope() === reqScope) {
        this.connectMode = false;
        this.connectFromId = "";
        this.connectScope = "";
      } else {
        this.drawTool = "";
        this.connectMode = true;
        this.connectScope = reqScope;
        const reg = loadRelationsRegistry();
        const curAid = this.selectedNodeId ? baseActorIdOf(this.selectedNodeId, reg) : "";
        const curActor = curAid ? globalThis.game?.actors?.get?.(curAid) : null;
        const canStart = Boolean(
          this.selectedNodeId
          && (globalThis.game?.user?.isGM || (curActor && hasOwnerPerm(curActor, globalThis.game?.user)))
        );
        if (!this.connectFromId) this.connectFromId = canStart ? this.selectedNodeId : "";
      }
      this.render();
    });
    on("[data-act=connect-cancel]", "click", () => {
      this.connectMode = false;
      this.connectFromId = "";
      this.connectScope = "";
      this.render();
    });
    on("[data-act=known-mgr]", "click", () => openKnownNpcsManager({ focusPcId: this.focusActorId }));
    on("[data-act=known-one]", "click", e => openKnownNpcsManager({ focusNpcId: e.currentTarget.dataset.nid || "" }));
    on("[data-act=fit]", "click", () => this._fitToViewport(root));
    on("[data-act=autolayout]", "click", async () => {
      this._localPos = {};
      this._lastPositions = {};
      if (globalThis.game?.user?.isGM) {
        await saveRelationsLayout({}, { reset: true });
      }
      this._needsFit = true;
      this.render();
    });
    const zoomAtCenter = (factor) => {
      const vpEl = root.querySelector(".rg-viewport");
      const cx = (vpEl?.clientWidth || 760) / 2;
      const cy = (vpEl?.clientHeight || 540) / 2;
      const nextZoom = Math.max(0.35, Math.min(2.5, Number((this.zoom * factor).toFixed(3))));
      const worldX = (cx - this.panX) / this.zoom;
      const worldY = (cy - this.panY) / this.zoom;
      this.zoom = nextZoom;
      this.panX = cx - worldX * this.zoom;
      this.panY = cy - worldY * this.zoom;
      this._applyStageTransform(root);
    };
    on("[data-act=zoom-in]", "click", () => zoomAtCenter(1.18));
    on("[data-act=zoom-out]", "click", () => zoomAtCenter(1 / 1.18));
    on("[data-act=node-scope]", "click", async e => {
      if (!globalThis.game?.user?.isGM) return;
      const nid = e.currentTarget.dataset.nid || "";
      const scope = e.currentTarget.dataset.scope || "none";
      if (!nid) return;
      const reg = loadRelationsRegistry();
      const prev = reg.knownNpcs[nid] || null;
      const actor = globalThis.game?.actors?.get?.(nid) || null;
      const ok = await setKnownNpc({
        ...(prev || {}),
        actorId: nid,
        name: actor?.name || prev?.name || "",
        scope
      });
      if (ok) {
        ui.notifications?.info(scope === "all" ? `«${actor?.name || "НПС"}» открыт всем игрокам.` : `«${actor?.name || "НПС"}» скрыт от игроков.`);
      }
    });

    on("[data-act=node-hide-toggle]", "click", async e => {
      if (!globalThis.game?.user?.isGM) return;
      const nid = e.currentTarget.dataset.nid || "";
      const hidden = e.currentTarget.dataset.hidden === "1";
      if (!nid) return;
      const ok = await setNodesHidden([nid], hidden);
      if (ok) ui.notifications?.info(hidden ? "Узел скрыт от игроков." : "Узел снова виден игрокам.");
    });
    on("[data-act=set-alias-tag]", "change", async e => {
      if (!globalThis.game?.user?.isGM) return;
      const nid = e.currentTarget.dataset.nid || "";
      const tag = String(e.currentTarget.value || "").trim().slice(0, 60);
      if (!nid) return;
      await updateNodeAlias(nid, { tag });
    });
    on("[data-act=set-alias-tag]", "keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
    });
    on("[data-act=clone-node]", "click", async e => {
      if (!globalThis.game?.user?.isGM) return;
      const nid = e.currentTarget.dataset.nid || "";
      const reg = loadRelationsRegistry();
      const baseAid = baseActorIdOf(nid, reg);
      if (!baseAid) return;
      const pt = this._lastPositions[nid] || { x: 200, y: 200 };
      const rnd = globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10);
      const newId = `dup_${rnd}`;
      const ok = await createNodeAliases([{ id: newId, actorId: baseAid, tag: "", x: Math.round(pt.x + 150), y: Math.round(pt.y + 30) }]);
      if (ok) {
        this._setSelection([newId]);
        const prof = resolveNodeProfile(baseAid, reg, globalThis.game?.user);
        ui.notifications?.info(`Создана копия «${prof.name}» — перетащите в нужную группу.`);
      }
    });

    // Действия инспектора
    on("[data-act=add-from-node]", "click", e => {
      const nid = e.currentTarget.dataset.nid || "";
      if (!nid) return;
      const reqScope = e.currentTarget.dataset.bscope || (this._isPersonalContext() ? "personal" : "official");
      if (this.connectMode && this.connectFromId === nid && this._resolveConnectScope() === reqScope) {
        this.connectMode = false;
        this.connectFromId = "";
        this.connectScope = "";
      } else {
        this.drawTool = "";
        this.connectMode = true;
        this.connectFromId = nid;
        this.connectScope = reqScope;
      }
      this.render();
    });
    on("[data-act=open-sheet]", "click", e => {
      const reg = loadRelationsRegistry();
      const baseAid = baseActorIdOf(e.currentTarget.dataset.nid || "", reg);
      const a = baseAid ? globalThis.game?.actors?.get?.(baseAid) : null;
      a?.sheet?.render?.(true);
    });
    on("[data-act=open-dossier]", "click", e => {
      openNpcDossierDialog(e.currentTarget.dataset.nid || "");
    });
    on("[data-act=remove-node]", "click", async e => {
      const nid = e.currentTarget.dataset.nid || "";
      if (!nid || !globalThis.game?.user?.isGM) return;
      const reg = loadRelationsRegistry();
      const prof = resolveNodeProfile(nid, reg, globalThis.game?.user);
      const linkCount = (reg.links || []).filter(l => l.fromId === nid || l.toId === nid).length;
      if (linkCount > 0 || prof.isFaction) {
        const what = prof.isAlias
          ? `Удалить копию «${esc(prof.name)}»`
          : (prof.isFaction ? `Удалить фракцию «${esc(prof.name)}»` : `Убрать «${esc(prof.name)}» со схемы`);
        const suffix = linkCount > 0 ? ` и удалить <b>${linkCount}</b> её связей` : "";
        const hint = (!prof.isAlias && !prof.isFaction) ? " Сам персонаж в списке Актёров останется нетронутым." : "";
        const confirmed = await WhDialog.confirm({
          title: "Убрать со схемы",
          content: `<p>${what}${suffix}?${hint}</p>`,
          defaultYes: false
        });
        if (!confirmed) return;
      }
      delete this._localPos[nid];
      this._setSelection([...this.selectedNodeIds].filter(id => id !== nid));
      const ok = await removeNodesFromBoard([nid], { deleteLinks: true });
      if (ok && !prof.isAlias && !prof.isFaction) {
        ui.notifications?.info(`«${prof.name}» убран со схемы. Вернуть: «+ Токен» или перетащить из Актёров.`);
      }
    });
    on("[data-act=sel-node]", "click", e => {
      this._setSelection([e.currentTarget.dataset.nid || ""]);
      this.render();
    });
    on(".rg-insp-row[data-edge-id]", "click", e => {
      this._setSelection([]);
      this.selectedEdgeId = e.currentTarget.dataset.edgeId || "";
      this.render();
    });
    on("[data-act=edit-edge]", "click", e => {
      const eid = e.currentTarget.dataset.edgeId || "";
      const reg = loadRelationsRegistry();
      const link = reg.links.find(l => l.id === eid);
      if (link) openRelationLinkDialog({ fromActorId: link.fromId, link });
    });
    on("[data-act=del-edge]", "click", async e => {
      const eid = e.currentTarget.dataset.edgeId || "";
      if (!eid) return;
      await deleteRelationLink(eid);
      if (this.selectedEdgeId === eid) this.selectedEdgeId = "";
    });
    on("[data-act=set-trust]", "click", async e => {
      const eid = e.currentTarget.dataset.edgeId || "";
      const val = Number(e.currentTarget.dataset.trust) || 0;
      const reg = loadRelationsRegistry();
      const link = reg.links.find(l => l.id === eid);
      if (!link) return;
      await upsertRelationLink({ ...link, trust: val });
    });
    on("[data-act=set-edge-kind]", "change", async e => {
      const eid = e.currentTarget.dataset.edgeId || "";
      const kind = e.currentTarget.value || "contact";
      const reg = loadRelationsRegistry();
      const link = reg.links.find(l => l.id === eid);
      if (!link || link.kind === kind) return;
      await upsertRelationLink({ ...link, kind });
    });
    on("[data-act=set-edge-label]", "change", async e => {
      const eid = e.currentTarget.dataset.edgeId || "";
      const label = String(e.currentTarget.value || "").trim().slice(0, 140);
      const reg = loadRelationsRegistry();
      const link = reg.links.find(l => l.id === eid);
      if (!link || link.label === label) return;
      await upsertRelationLink({ ...link, label });
    });
    on("[data-act=set-edge-label]", "keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
    });
    on("[data-act=toggle-mutual]", "click", async e => {
      const eid = e.currentTarget.dataset.edgeId || "";
      const reg = loadRelationsRegistry();
      const link = reg.links.find(l => l.id === eid);
      if (!link) return;
      await upsertRelationLink({ ...link, mutual: !link.mutual });
    });
    on("[data-act=set-edge-dir]", "click", async e => {
      const eid = e.currentTarget.dataset.edgeId || "";
      const dir = e.currentTarget.dataset.dir || "mutual";
      const reg = loadRelationsRegistry();
      const link = reg.links.find(l => l.id === eid);
      if (!link) return;
      if (dir === "mutual") {
        if (link.mutual) return;
        await upsertRelationLink({ ...link, mutual: true });
      } else if (dir === "forward") {
        if (!link.mutual) return;
        await upsertRelationLink({ ...link, mutual: false });
      } else if (dir === "reverse") {
        const revBends = reverseEdgeBends(link.bends);
        const ok = await upsertRelationLink({ ...link, fromId: link.toId, toId: link.fromId, mutual: false, bends: revBends });
        if (!ok) ui.notifications?.warn("Недостаточно прав, чтобы развернуть направление от этого узла.");
      }
    });
    on("[data-act=flip-edge-dir]", "click", async e => {
      const eid = e.currentTarget.dataset.edgeId || "";
      const reg = loadRelationsRegistry();
      const link = reg.links.find(l => l.id === eid);
      if (!link) return;
      const next = link.mutual
        ? { ...link, mutual: false }
        : { ...link, fromId: link.toId, toId: link.fromId, mutual: false, bends: reverseEdgeBends(link.bends) };
      const ok = await upsertRelationLink(next);
      if (!ok) ui.notifications?.warn("Недостаточно прав, чтобы развернуть направление от этого узла.");
    });
    const saveEdgeBends = async (eid, nextBends) => {
      const reg = loadRelationsRegistry();
      const link = reg.links.find(l => l.id === eid);
      if (!link) return false;
      const clean = sanitizeEdgeBends(nextBends);
      this._localBends[eid] = clean;
      this._edgeBendsMap[eid] = clean;
      const ok = await upsertRelationLink({ ...link, bends: clean });
      if (!ok) {
        delete this._localBends[eid];
        this.render();
      }
      return ok;
    };
    on("[data-act=edge-add-bend]", "click", async e => {
      const eid = e.currentTarget.dataset.edgeId || "";
      const reg = loadRelationsRegistry();
      const link = reg.links.find(l => l.id === eid);
      if (!link) return;
      const cur = sanitizeEdgeBends(this._edgeBendsMap[eid] ?? link.bends);
      if (cur.length >= MAX_EDGE_BENDS) return;
      let next;
      if (cur.length === 0) {
        next = [{ t: 0.5, n: 84 }];
      } else if (cur.length === 1) {
        const n0 = cur[0].n || 84;
        next = [
          { t: 0.32, n: n0 },
          { t: 0.68, n: -Math.sign(n0 || 1) * Math.max(76, Math.abs(n0)) }
        ];
      } else {
        // Вставляем точку посередине между последним узлом изгиба и целью B (или перед первым)
        const last = cur[cur.length - 1];
        const tNew = Math.min(0.88, Math.max(0.12, (last.t + 1) / 2));
        const nNew = -Math.sign(last.n || 1) * Math.max(64, Math.round(Math.abs(last.n) * 0.85));
        next = [...cur, { t: tNew, n: nNew }];
      }
      await saveEdgeBends(eid, next);
    });
    on("[data-act=edge-flip-bend]", "click", async e => {
      const eid = e.currentTarget.dataset.edgeId || "";
      const reg = loadRelationsRegistry();
      const link = reg.links.find(l => l.id === eid);
      if (!link) return;
      const cur = sanitizeEdgeBends(this._edgeBendsMap[eid] ?? link.bends);
      if (!cur.length) return;
      await saveEdgeBends(eid, flipEdgeBends(cur));
    });
    on("[data-act=edge-reset-bend]", "click", async e => {
      const eid = e.currentTarget.dataset.edgeId || "";
      if (!eid) return;
      await saveEdgeBends(eid, []);
    });
    on("[data-act=set-edge-vis]", "click", async e => {
      const eid = e.currentTarget.dataset.edgeId || "";
      const nextVis = normalizeLinkVisibility(e.currentTarget.dataset.vis, false);
      const isGM = Boolean(globalThis.game?.user?.isGM);
      if (nextVis === "gm" && !isGM) return;
      const reg = loadRelationsRegistry();
      const link = reg.links.find(l => l.id === eid);
      if (!link) return;
      const curVis = normalizeLinkVisibility(link.visibility, Boolean(link.gmHidden));
      if (curVis === nextVis) return;
      await upsertRelationLink({ ...link, visibility: nextVis, ...(isGM ? { gmHidden: nextVis === "gm" } : {}) });
    });
    on("[data-act=toggle-secret]", "click", async e => {
      if (!globalThis.game?.user?.isGM) return;
      const eid = e.currentTarget.dataset.edgeId || "";
      const reg = loadRelationsRegistry();
      const link = reg.links.find(l => l.id === eid);
      if (!link) return;
      const nextVis = link.gmHidden ? "public" : "gm";
      await upsertRelationLink({ ...link, visibility: nextVis, gmHidden: nextVis === "gm" });
    });

    // Клик по рёбрам (линия + закреплённая на ней подпись) — если ребро не перетаскивали для изгиба
    let suppressEdgeClickUntil = 0;
    const selectEdge = (eid) => {
      this._setSelection([]);
      this.selectedEdgeId = eid;
      this.render();
    };
    on(".rg-edge[data-edge-id]", "click", e => {
      if (e.target.closest(".rg-bend-handle, .rg-bend-add")) return;
      e.stopPropagation();
      if (Date.now() < suppressEdgeClickUntil) return;
      selectEdge(e.currentTarget.dataset.edgeId || "");
    });

    // 60 FPS pan/zoom + перетаскивание узлов мышью + Drag-and-Drop актёров ГМом из сайдбара
    const vp = root.querySelector(".rg-viewport");
    if (!vp) return;

    let clearDropHighlight = () => {};
    if (globalThis.game?.user?.isGM) {
      const dropHint = vp.querySelector(".rg-drop-hint");
      let activeDropNode = null;
      clearDropHighlight = () => {
        vp.classList.remove("is-drop-over");
        if (activeDropNode) {
          activeDropNode.classList.remove("is-drop-target");
          activeDropNode = null;
        }
        if (dropHint) dropHint.textContent = "Отпустите персонажа, чтобы разместить на карте связей";
      };

      if (this._onWinDragEnd) {
        globalThis.window?.removeEventListener?.("dragend", this._onWinDragEnd, true);
      }
      this._onWinDragEnd = () => clearDropHighlight();
      globalThis.window?.addEventListener?.("dragend", this._onWinDragEnd, true);

      vp.addEventListener("dragover", (ev) => {
        const types = ev.dataTransfer?.types ? [...ev.dataTransfer.types] : [];
        if (types.length && !types.includes("text/plain")) return;
        ev.preventDefault();
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = "copy";
        vp.classList.add("is-drop-over");
        const hitNode = ev.target?.closest?.(".rg-node[data-node-id]") || null;
        if (hitNode !== activeDropNode) {
          if (activeDropNode) activeDropNode.classList.remove("is-drop-target");
          activeDropNode = hitNode;
          if (activeDropNode) {
            activeDropNode.classList.add("is-drop-target");
            const nm = activeDropNode.querySelector(".rg-node-plate b")?.textContent?.trim() || "";
            if (dropHint) dropHint.textContent = nm ? `Отпустите на «${nm}», чтобы сразу создать связь` : "Отпустите на узел, чтобы создать связь";
          } else if (dropHint) {
            dropHint.textContent = "Отпустите персонажа, чтобы разместить на карте связей";
          }
        }
      });

      vp.addEventListener("dragleave", (ev) => {
        if (!ev.relatedTarget || !vp.contains(ev.relatedTarget)) clearDropHighlight();
      });

      vp.addEventListener("drop", async (ev) => {
        ev.preventDefault();
        const hitNode = ev.target?.closest?.(".rg-node[data-node-id]");
        const hitNodeId = hitNode?.dataset?.nodeId || "";
        clearDropHighlight();

        let data = null;
        try {
          const te = globalThis.foundry?.applications?.ux?.TextEditor?.implementation || globalThis.TextEditor;
          if (te?.getDragEventData) data = te.getDragEventData(ev);
          else data = JSON.parse(ev.dataTransfer?.getData("text/plain") || "null");
        } catch { data = null; }
        if (!data || typeof data !== "object") return;

        let dropped = null;
        if (data.type === "Actor" && typeof globalThis.Actor?.fromDropData === "function") {
          try { dropped = await globalThis.Actor.fromDropData(data); } catch { /* fallback */ }
        }
        if (!dropped && data.uuid && typeof globalThis.fromUuid === "function") {
          try {
            const doc = await globalThis.fromUuid(data.uuid);
            dropped = doc?.actor ?? doc ?? null;
          } catch { /* ignore */ }
        }
        if (!dropped?.id) return;
        if (!globalThis.game?.actors?.get?.(dropped.id)) {
          ui.notifications?.warn("Сначала импортируйте персонажа из компендиума в список Актёров мира.");
          return;
        }
        if (!["character", "daemon", "demonPrince"].includes(dropped.type)) {
          ui.notifications?.warn("На карту связей можно добавлять персонажей, НПС и демонов.");
          return;
        }

        const rect = vp.getBoundingClientRect();
        const wx = Math.round((ev.clientX - rect.left - this.panX) / this.zoom);
        const wy = Math.round((ev.clientY - rect.top - this.panY) / this.zoom);

        if (hitNodeId && hitNodeId !== dropped.id) {
          // Сбросили прямо на другой узел — ставим рядом (если ещё нет позиции) и сразу создаём связь!
          if (!this._lastPositions[dropped.id]) {
            const tp = this._lastPositions[hitNodeId] || { x: wx, y: wy };
            const nx = Math.round(tp.x + 190);
            const ny = Math.round(tp.y + 20);
            this._localPos[dropped.id] = { x: nx, y: ny };
            await saveRelationsLayout({ [dropped.id]: { x: nx, y: ny, pinned: true } });
          }
          if (this.onlyFocusCircle) this.onlyFocusCircle = false;
          await this._createOrSelectLink(hitNodeId, dropped.id, { bondScope: this._resolveConnectScope() });
          return;
        }

        // Сбросили на пустое место карты — Shift+дроп создаёт копию токена, обычный дроп размещает/перемещает
        if (this.onlyFocusCircle) this.onlyFocusCircle = false;
        this._needsFit = false;
        if (ev.shiftKey) {
          const rnd = globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10);
          const newId = `dup_${rnd}`;
          const ok = await createNodeAliases([{ id: newId, actorId: dropped.id, tag: "", x: wx, y: wy }]);
          if (ok) {
            this._setSelection([newId]);
            ui.notifications?.info(`Создана копия токена «${dropped.name}».`);
          }
          return;
        }
        this._localPos[dropped.id] = { x: wx, y: wy };
        this._setSelection([dropped.id]);
        const ok = await saveRelationsLayout({ [dropped.id]: { x: wx, y: wy, pinned: true } });
        if (ok) {
          ui.notifications?.info(`«${dropped.name}» добавлен на карту связей.`);
        }
      });
    }

    vp.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      const rect = vp.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      const factor = ev.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nextZoom = Math.max(0.35, Math.min(2.5, this.zoom * factor));
      const worldX = (mx - this.panX) / this.zoom;
      const worldY = (my - this.panY) / this.zoom;
      this.zoom = nextZoom;
      this.panX = mx - worldX * this.zoom;
      this.panY = my - worldY * this.zoom;
      this._applyStageTransform(root);
    }, { passive: false });

    // Живая пунктирная линия предпросмотра при протягивании связи к целевому узлу + отмена по Esc/ПКМ
    const wirePreview = root.querySelector(".rg-wire-preview");
    let hoverTargetEl = null;
    const clearWirePreview = () => {
      if (wirePreview) wirePreview.setAttribute("d", "");
      if (hoverTargetEl) {
        hoverTargetEl.classList.remove("is-conn-target");
        hoverTargetEl = null;
      }
    };
    if (this._onKeyDown) {
      globalThis.window?.removeEventListener?.("keydown", this._onKeyDown);
    }
    if (this._onKeyUp) {
      globalThis.window?.removeEventListener?.("keyup", this._onKeyUp);
    }
    const isTypingTarget = (t) => Boolean(t?.closest?.("input, textarea, select, [contenteditable]"));
    this._onKeyDown = (ev) => {
      if (isTypingTarget(ev.target)) return;
      if (ev.key === "Escape") {
        if (this.drawTool) {
          this.drawTool = "";
          this.render();
        } else if (this.connectMode) {
          this.connectMode = false;
          this.connectFromId = "";
          this.connectScope = "";
          clearWirePreview();
          this.render();
        } else if (this.selectedNodeIds.size || this.selectedNodeId || this.selectedEdgeId) {
          this._setSelection([]);
          this.selectedEdgeId = "";
          this.render();
        }
        return;
      }
      const inWindow = Boolean(this.element?.contains?.(globalThis.document?.activeElement) || this.element?.matches?.(":hover"));
      if (!inWindow) return;
      if ((ev.ctrlKey || ev.metaKey) && String(ev.key || "").toLowerCase() === "a") {
        const allIds = [...root.querySelectorAll(".rg-node[data-node-id]")].map(el => el.dataset.nodeId).filter(Boolean);
        if (allIds.length) {
          ev.preventDefault();
          this._setSelection(allIds);
          this.render();
        }
        return;
      }
      if (ev.code === "Space" && !ev.repeat) {
        this._spaceHeld = true;
        vp.classList.add("is-space-pan");
        ev.preventDefault();
      }
    };
    this._onKeyUp = (ev) => {
      if (ev.code === "Space" && this._spaceHeld) {
        this._spaceHeld = false;
        vp.classList.remove("is-space-pan");
      }
    };
    globalThis.window?.addEventListener?.("keydown", this._onKeyDown);
    globalThis.window?.addEventListener?.("keyup", this._onKeyUp);

    if (this.connectMode && this.connectFromId && wirePreview) {
      let wireRaf = 0;
      let wirePt = null;
      let wireVpRect = null;
      const flushWire = () => {
        wireRaf = 0;
        const pt = wirePt;
        if (!pt || !this.connectMode || !this.connectFromId) return;
        const src = this._lastPositions[this.connectFromId];
        if (!src) return;
        const hitNode = pt.hitNode;
        const targetId = hitNode?.dataset?.nodeId || "";
        const validTarget = Boolean(targetId && targetId !== this.connectFromId);
        if (hoverTargetEl && hoverTargetEl !== (validTarget ? hitNode : null)) {
          hoverTargetEl.classList.remove("is-conn-target");
          hoverTargetEl = null;
        }
        let tx, ty;
        if (validTarget && this._lastPositions[targetId]) {
          hoverTargetEl = hitNode;
          hoverTargetEl.classList.add("is-conn-target");
          tx = this._lastPositions[targetId].x;
          ty = this._lastPositions[targetId].y;
        } else {
          if (!wireVpRect) wireVpRect = vp.getBoundingClientRect();
          tx = (pt.x - wireVpRect.left - this.panX) / this.zoom;
          ty = (pt.y - wireVpRect.top - this.panY) / this.zoom;
        }
        const c = _edgeCurve(src.x, src.y, tx, ty, 16);
        wirePreview.setAttribute("d", c.path);
      };
      const resetWire = () => {
        if (wireRaf) { cancelAnimationFrame(wireRaf); wireRaf = 0; }
        wirePt = null;
        wireVpRect = null;
        clearWirePreview();
      };
      vp.addEventListener("pointermove", (ev) => {
        if (!this.connectMode || !this.connectFromId) return;
        wirePt = { x: ev.clientX, y: ev.clientY, hitNode: ev.target?.closest?.(".rg-node[data-node-id]") || null };
        if (!wireRaf) wireRaf = requestAnimationFrame(flushWire);
      }, { passive: true });
      vp.addEventListener("pointerleave", resetWire);
    }

    // Индексация узлов для мгновенной подсветки рамкой и группового перетаскивания
    const nodeElMap = new Map();
    root.querySelectorAll(".rg-node[data-node-id]").forEach(el => {
      if (el.dataset.nodeId) nodeElMap.set(el.dataset.nodeId, el);
    });

    const marqueeEl = vp.querySelector(".rg-marquee");
    const drawPenPreview = root.querySelector(".rg-draw-preview");
    const drawRectPreview = root.querySelector(".rg-draw-rect-preview");
    let panDrag = null;
    let panRaf = 0;
    let marquee = null;
    let drawDrag = null;
    let drawRaf = 0;
    let suppressCtxUntil = 0;

    const promptDrawLabel = (title, placeholder, { allowEmpty = false } = {}) => new Promise((resolve) => {
      let settled = false;
      const done = (val) => { if (!settled) { settled = true; resolve(val); } };
      new WhDialog({
        title,
        content: `<div class="wh-reld"><label class="reld-fld"><span class="reld-lbl">Текст подписи</span><input type="text" name="drawLbl" maxlength="140" placeholder="${esc(placeholder)}" autofocus/></label></div>`,
        buttons: {
          ok: {
            icon: `<i class="fa-solid fa-check"></i>`,
            label: "Сохранить",
            callback: (html) => {
              const r = html?.[0] || html;
              const txt = String(r?.querySelector?.("input[name=drawLbl]")?.value || "").trim();
              done(allowEmpty ? txt : (txt || null));
            }
          },
          cancel: { icon: `<i class="fa-solid fa-xmark"></i>`, label: "Отмена", callback: () => done(null) }
        },
        default: "ok",
        close: () => done(null)
      }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-rel-dialog"], width: 380 }).render(true);
    });

    const marqueeWorldRect = (m) => ({
      x1: (Math.min(m.x0, m.x1) - this.panX) / this.zoom,
      y1: (Math.min(m.y0, m.y1) - this.panY) / this.zoom,
      x2: (Math.max(m.x0, m.x1) - this.panX) / this.zoom,
      y2: (Math.max(m.y0, m.y1) - this.panY) / this.zoom
    });

    const clearMarqueeVisual = () => {
      vp.classList.remove("is-marqueeing");
      if (marqueeEl) marqueeEl.style.display = "none";
      nodeElMap.forEach(el => el.classList.remove("is-marquee-hit"));
    };

    const clearDrawPreview = () => {
      if (drawPenPreview) drawPenPreview.setAttribute("d", "");
      if (drawRectPreview) {
        drawRectPreview.setAttribute("width", "0");
        drawRectPreview.setAttribute("height", "0");
      }
    };

    vp.addEventListener("contextmenu", (ev) => {
      if (this.connectMode) {
        ev.preventDefault();
        this.connectMode = false;
        this.connectFromId = "";
        this.connectScope = "";
        clearWirePreview();
        this.render();
        return;
      }
      if (Date.now() < suppressCtxUntil || !ev.target.closest(".rg-node")) {
        ev.preventDefault();
      }
    });

    vp.addEventListener("pointerdown", async (ev) => {
      clearDropHighlight();
      if (ev.button !== 0 && ev.button !== 1 && ev.button !== 2) return;
      if (ev.target.closest(".rg-zoom-hud, .rg-conn-hint, .rg-draw-bar")) return;
      const inDraw = Boolean(this.drawTool);
      if (!inDraw && ev.target.closest(".rg-node, .rg-elbl-g, .rg-edge, .rg-bend-handle, .rg-bend-add")) return;
      vp.focus?.({ preventScroll: true });

      const wantPan = ev.button === 1 || ev.button === 2
        || (ev.button === 0 && (this._spaceHeld || (!inDraw && (this.connectMode || (this.dragTool === "pan" && !ev.shiftKey)))));
      if (wantPan) {
        panDrag = { sx: ev.clientX, sy: ev.clientY, px: this.panX, py: this.panY, button: ev.button, moved: false };
        vp.classList.add("is-panning");
        vp.setPointerCapture?.(ev.pointerId);
        return;
      }

      if (ev.button === 0 && inDraw) {
        if (this.drawTool === "erase") {
          const hitDrw = ev.target.closest(".rg-drw[data-draw-id]");
          if (hitDrw?.dataset?.drawId) {
            await deleteGraphDrawing(hitDrw.dataset.drawId);
          }
          return;
        }
        const rect = vp.getBoundingClientRect();
        const wx = Math.round(((ev.clientX - rect.left - this.panX) / this.zoom) * 10) / 10;
        const wy = Math.round(((ev.clientY - rect.top - this.panY) / this.zoom) * 10) / 10;
        if (this.drawTool === "text") {
          const txt = await promptDrawLabel("Подпись на схеме связей", "Напр.: Свита Вольника · официальные отношения");
          if (txt) {
            await addGraphDrawing({ type: "text", color: this.drawColor, x: wx, y: wy, size: 12 + this.drawWidth * 2, label: txt });
          }
          return;
        }
        if (this.drawTool === "pen") {
          drawDrag = { type: "pen", rect, points: [[wx, wy]] };
          if (drawPenPreview) {
            drawPenPreview.setAttribute("stroke", this.drawColor);
            drawPenPreview.setAttribute("stroke-width", String(this.drawWidth));
          }
          vp.setPointerCapture?.(ev.pointerId);
          return;
        }
        if (this.drawTool === "rect") {
          drawDrag = { type: "rect", rect, x0: wx, y0: wy, x1: wx, y1: wy };
          if (drawRectPreview) {
            drawRectPreview.setAttribute("stroke", this.drawColor);
            drawRectPreview.setAttribute("fill", this.drawColor);
            drawRectPreview.setAttribute("stroke-width", String(Math.min(4, this.drawWidth)));
            drawRectPreview.setAttribute("x", String(wx));
            drawRectPreview.setAttribute("y", String(wy));
            drawRectPreview.setAttribute("width", "0");
            drawRectPreview.setAttribute("height", "0");
          }
          vp.setPointerCapture?.(ev.pointerId);
          return;
        }
      }

      if (ev.button === 0 && !this.connectMode && !inDraw) {
        const rect = vp.getBoundingClientRect();
        const x0 = ev.clientX - rect.left;
        const y0 = ev.clientY - rect.top;
        marquee = { x0, y0, x1: x0, y1: y0, rect, additive: Boolean(ev.shiftKey), moved: false };
        vp.setPointerCapture?.(ev.pointerId);
      }
    });

    vp.addEventListener("pointermove", (ev) => {
      if (panDrag) {
        const dx = ev.clientX - panDrag.sx;
        const dy = ev.clientY - panDrag.sy;
        if (Math.hypot(dx, dy) > 4) panDrag.moved = true;
        this.panX = panDrag.px + dx;
        this.panY = panDrag.py + dy;
        if (!panRaf) {
          panRaf = requestAnimationFrame(() => {
            panRaf = 0;
            this._applyStageTransform(root, { zoomChanged: false });
          });
        }
        return;
      }
      if (drawDrag) {
        const wx = Math.round(((ev.clientX - drawDrag.rect.left - this.panX) / this.zoom) * 10) / 10;
        const wy = Math.round(((ev.clientY - drawDrag.rect.top - this.panY) / this.zoom) * 10) / 10;
        if (drawDrag.type === "pen") {
          const prev = drawDrag.points[drawDrag.points.length - 1];
          if (!prev || Math.hypot(wx - prev[0], wy - prev[1]) >= 2.5) {
            drawDrag.points.push([wx, wy]);
          }
        } else {
          drawDrag.x1 = wx;
          drawDrag.y1 = wy;
        }
        if (!drawRaf) {
          drawRaf = requestAnimationFrame(() => {
            drawRaf = 0;
            if (!drawDrag) return;
            if (drawDrag.type === "pen" && drawPenPreview) {
              drawPenPreview.setAttribute("d", pointsToSvgPath(drawDrag.points));
            } else if (drawDrag.type === "rect" && drawRectPreview) {
              const rx = Math.min(drawDrag.x0, drawDrag.x1);
              const ry = Math.min(drawDrag.y0, drawDrag.y1);
              drawRectPreview.setAttribute("x", String(rx));
              drawRectPreview.setAttribute("y", String(ry));
              drawRectPreview.setAttribute("width", String(Math.abs(drawDrag.x1 - drawDrag.x0)));
              drawRectPreview.setAttribute("height", String(Math.abs(drawDrag.y1 - drawDrag.y0)));
            }
          });
        }
        return;
      }
      if (!marquee) return;
      const x1 = Math.max(0, Math.min(marquee.rect.width, ev.clientX - marquee.rect.left));
      const y1 = Math.max(0, Math.min(marquee.rect.height, ev.clientY - marquee.rect.top));
      marquee.x1 = x1;
      marquee.y1 = y1;
      if (!marquee.moved && Math.hypot(x1 - marquee.x0, y1 - marquee.y0) > 5) {
        marquee.moved = true;
        vp.classList.add("is-marqueeing");
      }
      if (!marquee.moved) return;
      const left = Math.min(marquee.x0, x1);
      const top = Math.min(marquee.y0, y1);
      const w = Math.abs(x1 - marquee.x0);
      const h = Math.abs(y1 - marquee.y0);
      if (marqueeEl) {
        marqueeEl.style.display = "block";
        marqueeEl.style.left = `${Math.round(left)}px`;
        marqueeEl.style.top = `${Math.round(top)}px`;
        marqueeEl.style.width = `${Math.round(w)}px`;
        marqueeEl.style.height = `${Math.round(h)}px`;
      }
      const hits = new Set(selectNodesInRect(this._lastPositions, marqueeWorldRect(marquee), { pad: 28 }));
      nodeElMap.forEach((el, id) => {
        el.classList.toggle("is-marquee-hit", hits.has(id));
      });
    }, { passive: true });

    const endVpGesture = async (ev) => {
      if (panDrag) {
        if (panRaf) {
          cancelAnimationFrame(panRaf);
          panRaf = 0;
          this._applyStageTransform(root, { zoomChanged: false });
        }
        const wasMoved = panDrag.moved;
        const btn = panDrag.button;
        panDrag = null;
        vp.classList.remove("is-panning");
        try { vp.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }
        if (btn === 2 && wasMoved) suppressCtxUntil = Date.now() + 260;
        if (!wasMoved && btn === 0) {
          if (this.connectMode) {
            this.connectMode = false;
            this.connectFromId = "";
            this.connectScope = "";
            clearWirePreview();
            this.render();
          } else if (this.selectedNodeIds.size || this.selectedNodeId || this.selectedEdgeId) {
            this._setSelection([]);
            this.selectedEdgeId = "";
            this.render();
          }
        }
        return;
      }
      if (drawDrag) {
        if (drawRaf) { cancelAnimationFrame(drawRaf); drawRaf = 0; }
        const dg = drawDrag;
        drawDrag = null;
        clearDrawPreview();
        try { vp.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }
        if (dg.type === "pen" && dg.points.length >= 2) {
          await addGraphDrawing({ type: "pen", color: this.drawColor, width: this.drawWidth, points: dg.points });
        } else if (dg.type === "rect") {
          const x = Math.min(dg.x0, dg.x1);
          const y = Math.min(dg.y0, dg.y1);
          const w = Math.abs(dg.x1 - dg.x0);
          const h = Math.abs(dg.y1 - dg.y0);
          if (w >= 24 && h >= 24) {
            const lbl = await promptDrawLabel("Название рамки-группы (можно оставить пустым)", "Напр.: Свита Вольника · между собой", { allowEmpty: true });
            if (lbl !== null) {
              await addGraphDrawing({ type: "rect", color: this.drawColor, width: Math.min(4, this.drawWidth), x, y, w, h, label: lbl, dashed: true });
            }
          }
        }
        return;
      }
      if (!marquee) return;
      const m = marquee;
      marquee = null;
      clearMarqueeVisual();
      try { vp.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }
      if (m.moved) {
        const hits = selectNodesInRect(this._lastPositions, marqueeWorldRect(m), { pad: 28 });
        const nextIds = m.additive ? [...this.selectedNodeIds, ...hits] : hits;
        this._setSelection(nextIds);
        if (!nextIds.length) this.selectedEdgeId = "";
        this.render();
        return;
      }
      if (!m.additive && (this.selectedNodeIds.size || this.selectedNodeId || this.selectedEdgeId)) {
        this._setSelection([]);
        this.selectedEdgeId = "";
        this.render();
      }
    };
    vp.addEventListener("pointerup", endVpGesture);
    vp.addEventListener("pointercancel", endVpGesture);

    // Предварительная индексация рёбер (линия + закреплённый текст + точки изгиба) для 60 FPS перетаскивания
    const edgesByNode = new Map();
    const edgeEntryById = new Map();
    root.querySelectorAll(".rg-edge[data-edge-id]").forEach(g => {
      const eid = g.dataset.edgeId || "";
      const fid = g.dataset.from;
      const tid = g.dataset.to;
      if (!eid || !fid || !tid) return;
      const mutual = !g.dataset.directed;
      const entry = {
        g,
        id: eid,
        fid,
        tid,
        mutual,
        canEdit: g.dataset.canEdit === "1",
        targetLarge: g.dataset.tlarge === "1",
        offset: Number(g.dataset.offset) || (mutual ? 16 : 26),
        paths: [...g.querySelectorAll(".rg-edge-hit, .rg-edge-line")],
        tag: g.querySelector(".rg-elbl-g"),
        handles: [...g.querySelectorAll(".rg-bend-handle")],
        addPts: [...g.querySelectorAll(".rg-bend-add")]
      };
      edgeEntryById.set(eid, entry);
      if (!edgesByNode.has(fid)) edgesByNode.set(fid, []);
      if (!edgesByNode.has(tid)) edgesByNode.set(tid, []);
      edgesByNode.get(fid).push(entry);
      if (tid !== fid) edgesByNode.get(tid).push(entry);
    });

    const updateConnectedEdgesBatch = (movedIds) => {
      const curPos = this._lastPositions;
      const seenEdges = new Set();
      for (const nid of movedIds) {
        const list = edgesByNode.get(nid);
        if (!list) continue;
        for (const e of list) {
          if (seenEdges.has(e)) continue;
          seenEdges.add(e);
          const pa = curPos[e.fid];
          const pb = curPos[e.tid];
          if (!pa || !pb) continue;
          const bends = this._edgeBendsMap?.[e.id] || null;
          const c = _edgeCurve(pa.x, pa.y, pb.x, pb.y, e.offset, !e.mutual, e.targetLarge, this.zoom, bends);
          this._updateEdgeEntryDom(e, c);
        }
      }
    };

    // 60 FPS изгибание и перетаскивание линий связи (сама линия/подпись + ромбы точек изгиба + «+» точки вставки)
    if (this._abortEdgeDrag) {
      this._abortEdgeDrag();
      this._abortEdgeDrag = null;
    }
    const startEdgeBendDrag = (ev, entry, { mode, bendIdx = 0, insertIdx = 0 }) => {
      if (ev.button !== 0 || this.connectMode || !entry?.canEdit) return;
      const pa = this._lastPositions?.[entry.fid];
      const pb = this._lastPositions?.[entry.tid];
      if (!pa || !pb) return;
      ev.stopPropagation();
      ev.preventDefault();
      clearDropHighlight();

      const rect = vp.getBoundingClientRect();
      const toWorld = (cx, cy) => ({
        x: (cx - rect.left - this.panX) / this.zoom,
        y: (cy - rect.top - this.panY) / this.zoom
      });
      const startW = toWorld(ev.clientX, ev.clientY);
      const baseBends = sanitizeEdgeBends(this._edgeBendsMap?.[entry.id]);
      let activeBends = baseBends.map(b => ({ ...b }));
      let activeIdx = bendIdx;
      let startedDrag = mode === "handle";

      if (mode === "add") {
        if (activeBends.length >= MAX_EDGE_BENDS) return;
        const posIdx = Math.max(0, Math.min(activeBends.length, Number(insertIdx) || 0));
        activeBends.splice(posIdx, 0, worldPointToEdgeBend(pa.x, pa.y, pb.x, pb.y, startW.x, startW.y));
        activeIdx = posIdx;
      } else if (mode === "line") {
        if (activeBends.length === 0) {
          activeIdx = 0;
        } else {
          let bestI = 0;
          let bestD = Infinity;
          for (let i = 0; i < activeBends.length; i++) {
            const wp = edgeBendToWorldPoint(pa.x, pa.y, pb.x, pb.y, activeBends[i]);
            const d = Math.hypot(wp.x - startW.x, wp.y - startW.y);
            if (d < bestD) { bestD = d; bestI = i; }
          }
          activeIdx = bestI;
        }
      }

      let moved = false;
      let raf = 0;
      let lastClientX = ev.clientX;
      let lastClientY = ev.clientY;

      const applyBendAt = (cx, cy) => {
        const wpt = toWorld(cx, cy);
        const nb = worldPointToEdgeBend(pa.x, pa.y, pb.x, pb.y, wpt.x, wpt.y);
        if (activeBends.length === 0) {
          activeBends = [nb];
          activeIdx = 0;
        } else {
          activeBends[activeIdx] = nb;
        }
        this._edgeBendsMap[entry.id] = activeBends;
        const c = _edgeCurve(pa.x, pa.y, pb.x, pb.y, entry.offset, !entry.mutual, entry.targetLarge, this.zoom, activeBends);
        this._updateEdgeEntryDom(entry, c);
      };

      const onMove = (mev) => {
        lastClientX = mev.clientX;
        lastClientY = mev.clientY;
        if (!moved && Math.hypot(mev.clientX - ev.clientX, mev.clientY - ev.clientY) > 4) {
          moved = true;
          startedDrag = true;
          entry.g.classList.add("is-bending");
          vp.classList.add("is-bending-edge");
        }
        if (!startedDrag) return;
        if (!raf) {
          raf = requestAnimationFrame(() => {
            raf = 0;
            applyBendAt(lastClientX, lastClientY);
          });
        }
      };

      const cleanup = () => {
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        entry.g.classList.remove("is-bending");
        vp.classList.remove("is-bending-edge");
        globalThis.window?.removeEventListener?.("pointermove", onMove);
        globalThis.window?.removeEventListener?.("pointerup", onEnd);
        globalThis.window?.removeEventListener?.("pointercancel", onEnd);
        if (this._abortEdgeDrag === cleanup) this._abortEdgeDrag = null;
      };

      const onEnd = async (uev) => {
        cleanup();
        if (mode === "add" && !moved) {
          // Короткий клик по «+»: добавляем заметный мягкий изгиб в этой точке, чтобы его сразу было удобно тянуть
          const wpt = toWorld(ev.clientX, ev.clientY);
          const b0 = worldPointToEdgeBend(pa.x, pa.y, pb.x, pb.y, wpt.x, wpt.y);
          const sign = b0.n === 0 ? (activeIdx % 2 === 0 ? 1 : -1) : Math.sign(b0.n);
          activeBends[activeIdx] = { t: b0.t, n: Math.round((b0.n + sign * 48) * 10) / 10 };
          suppressEdgeClickUntil = Date.now() + 260;
          await saveEdgeBends(entry.id, activeBends);
          return;
        }
        if (!moved) return;
        applyBendAt(uev.clientX, uev.clientY);
        suppressEdgeClickUntil = Date.now() + 260;
        this._setSelection([]);
        this.selectedEdgeId = entry.id;
        await saveEdgeBends(entry.id, activeBends);
      };

      this._abortEdgeDrag = cleanup;
      globalThis.window?.addEventListener?.("pointermove", onMove);
      globalThis.window?.addEventListener?.("pointerup", onEnd);
      globalThis.window?.addEventListener?.("pointercancel", onEnd);
    };

    root.querySelectorAll(".rg-bend-handle[data-edge-id]").forEach(hEl => {
      const eid = hEl.dataset.edgeId || "";
      const idx = Number(hEl.dataset.bendIdx) || 0;
      const entry = edgeEntryById.get(eid);
      if (!entry) return;
      hEl.addEventListener("pointerdown", ev => startEdgeBendDrag(ev, entry, { mode: "handle", bendIdx: idx }));
      const removeBend = async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const cur = sanitizeEdgeBends(this._edgeBendsMap?.[eid]);
        if (idx < 0 || idx >= cur.length) return;
        cur.splice(idx, 1);
        suppressEdgeClickUntil = Date.now() + 260;
        await saveEdgeBends(eid, cur);
      };
      hEl.addEventListener("dblclick", removeBend);
      hEl.addEventListener("contextmenu", removeBend);
    });

    root.querySelectorAll(".rg-bend-add[data-edge-id]").forEach(aEl => {
      const eid = aEl.dataset.edgeId || "";
      const insertIdx = Number(aEl.dataset.insertIdx) || 0;
      const entry = edgeEntryById.get(eid);
      if (!entry) return;
      aEl.addEventListener("pointerdown", ev => startEdgeBendDrag(ev, entry, { mode: "add", insertIdx }));
    });

    root.querySelectorAll(".rg-edge[data-edge-id]").forEach(g => {
      const entry = edgeEntryById.get(g.dataset.edgeId || "");
      if (!entry || !entry.canEdit) return;
      g.addEventListener("pointerdown", ev => {
        if (ev.target.closest(".rg-bend-handle, .rg-bend-add")) return;
        startEdgeBendDrag(ev, entry, { mode: "line" });
      });
    });

    root.querySelectorAll(".rg-node[data-node-id]").forEach(nodeEl => {
      let drag = null;
      nodeEl.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0) return;
        ev.stopPropagation();
        clearDropHighlight();
        const nid = nodeEl.dataset.nodeId;
        const isGroup = !this.connectMode && !ev.shiftKey && this.selectedNodeIds.has(nid) && this.selectedNodeIds.size > 1;
        const dragIds = isGroup ? [...this.selectedNodeIds].filter(id => nodeElMap.has(id)) : [nid];
        const items = dragIds.map(id => {
          const el = nodeElMap.get(id) || nodeEl;
          const p = this._lastPositions[id] || { x: Number(el.dataset.wx) || 0, y: Number(el.dataset.wy) || 0 };
          return { id, el, ox: p.x, oy: p.y, nx: p.x, ny: p.y };
        });
        drag = { nid, ids: dragIds, items, sx: ev.clientX, sy: ev.clientY, moved: false, shiftKey: Boolean(ev.shiftKey), raf: 0 };
        for (const it of items) it.el.classList.add("is-dragging");
        vp.classList.add("is-dragging-node");
        nodeEl.setPointerCapture?.(ev.pointerId);
      });
      nodeEl.addEventListener("pointermove", (ev) => {
        if (!drag) return;
        const dx = (ev.clientX - drag.sx) / this.zoom;
        const dy = (ev.clientY - drag.sy) / this.zoom;
        if (Math.hypot(dx, dy) > 4) drag.moved = true;
        if (!drag.moved) return;
        for (const it of drag.items) {
          it.nx = Math.round(it.ox + dx);
          it.ny = Math.round(it.oy + dy);
        }
        if (!drag.raf) {
          drag.raf = requestAnimationFrame(() => {
            if (!drag) return;
            drag.raf = 0;
            for (const it of drag.items) {
              it.el.dataset.wx = String(it.nx);
              it.el.dataset.wy = String(it.ny);
              it.el.style.transform = `translate3d(${Math.round(this.panX + it.nx * this.zoom)}px,${Math.round(this.panY + it.ny * this.zoom)}px,0) translate(-50%,-50%)`;
              this._lastPositions[it.id] = { x: it.nx, y: it.ny };
            }
            updateConnectedEdgesBatch(drag.ids);
          });
        }
      });
      const finishNode = async (ev) => {
        if (!drag) return;
        const d = drag;
        drag = null;
        if (d.raf) { cancelAnimationFrame(d.raf); d.raf = 0; }
        for (const it of d.items) it.el.classList.remove("is-dragging");
        vp.classList.remove("is-dragging-node");
        try { nodeEl.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }

        if (d.moved) {
          const movedMap = new Map();
          for (const it of d.items) {
            it.el.dataset.wx = String(it.nx);
            it.el.dataset.wy = String(it.ny);
            it.el.style.transform = `translate3d(${Math.round(this.panX + it.nx * this.zoom)}px,${Math.round(this.panY + it.ny * this.zoom)}px,0) translate(-50%,-50%)`;
            this._lastPositions[it.id] = { x: it.nx, y: it.ny };
            movedMap.set(it.id, { x: it.nx, y: it.ny });
          }
          updateConnectedEdgesBatch(d.ids);
          // Фиксируем текущие координаты ВСЕХ узлов на карте, чтобы остальные не пересчитывались и не разбегались
          const pinnedBatch = {};
          for (const [id, pt] of Object.entries(this._lastPositions || {})) {
            if (!Number.isFinite(pt?.x) || !Number.isFinite(pt?.y)) continue;
            const mv = movedMap.get(id);
            const px = mv ? mv.x : Math.round(pt.x);
            const py = mv ? mv.y : Math.round(pt.y);
            this._localPos[id] = { x: px, y: py };
            pinnedBatch[id] = { x: px, y: py, pinned: true };
          }
          for (const [id, mv] of movedMap.entries()) {
            this._localPos[id] = { x: mv.x, y: mv.y };
            pinnedBatch[id] = { x: mv.x, y: mv.y, pinned: true };
          }
          if (globalThis.game?.user?.isGM) {
            await saveRelationsLayout(pinnedBatch);
          }
          return;
        }

        // Обычный клик по узлу
        if (this.connectMode) {
          if (!this.connectFromId) {
            const reg = loadRelationsRegistry();
            const baseAid = baseActorIdOf(d.nid, reg);
            const actor = baseAid ? globalThis.game?.actors?.get?.(baseAid) : null;
            if (!globalThis.game?.user?.isGM && !(actor && hasOwnerPerm(actor, globalThis.game.user))) {
              ui.notifications?.warn("Сначала выберите своего персонажа, от которого создаётся связь.");
              return;
            }
            this.connectFromId = d.nid;
            this.render();
          } else if (this.connectFromId === d.nid) {
            this.connectMode = false;
            this.connectFromId = "";
            this.connectScope = "";
            clearWirePreview();
            this.render();
          } else {
            const fromId = this.connectFromId;
            const bondScope = this._resolveConnectScope();
            this.connectMode = false;
            this.connectFromId = "";
            this.connectScope = "";
            clearWirePreview();
            await this._createOrSelectLink(fromId, d.nid, { bondScope });
          }
          return;
        }

        if (d.shiftKey) {
          const next = new Set(this.selectedNodeIds);
          if (next.has(d.nid)) next.delete(d.nid);
          else next.add(d.nid);
          this._setSelection([...next]);
          this.render();
          return;
        }

        this._setSelection([d.nid]);
        this.render();
      };
      nodeEl.addEventListener("pointerup", finishNode);
      nodeEl.addEventListener("pointercancel", finishNode);
    });
  }
}

let _graphInstance = null;
export function openRelationsGraph({ focusActorId = "", selectedEdgeId = "", onlyFocusCircle = false } = {}) {
  if (!_graphInstance) {
    _graphInstance = new RelationsGraphApp({ focusActorId, selectedEdgeId, onlyFocusCircle });
  } else if (focusActorId || selectedEdgeId) {
    _graphInstance.setFocus(focusActorId, { edgeId: selectedEdgeId, onlyCircle: onlyFocusCircle });
  }
  _graphInstance.render({ force: true });
  return _graphInstance;
}

export function refreshRelationsGraph() {
  if (_graphInstance?.rendered) _graphInstance.render();
}
