// module/apps/relations-graph.mjs
// Интерактивное окно «Паутина Связей» (AppV2):
// 60 FPS pan/zoom/drag, цветные кривые связей, фильтры, инспектор досье и живая синхронизация ГМ ↔ игроки.

import {
  RELATION_KINDS,
  TRUST_SCALE,
  relationKindMeta,
  npcStatusMeta,
  trustLabel,
  formatTrustSigned
} from "../constants/relations.mjs";
import { decorateCogFrame } from "../sheets/v2/legacy-sheet.mjs";
import { hasOwnerPerm } from "../helpers/socket-auth.mjs";
import { computeGraphLayout } from "./relations/layout.mjs";
import {
  loadRelationsRegistry,
  getVisibleRegistry,
  resolveNodeProfile,
  canUserSeeNode,
  canUserWriteLink,
  upsertRelationLink,
  deleteRelationLink,
  setKnownNpc,
  saveRelationsLayout,
  registerRelationsRefresher,
  unregisterRelationsRefresher
} from "./relations/store.mjs";
import { openRelationLinkDialog, openKnownNpcsManager, openNpcDossierDialog } from "./relations/dialogs.mjs";

const _api = globalThis.foundry?.applications?.api || {};
const BaseApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2)
  : class {};

function _edgeCurve(ax, ay, bx, by, curveOffset = 18) {
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const off = Math.min(curveOffset, len * 0.16);
  const nx = -dy / len;
  const ny = dx / len;
  const cx = mx + nx * off;
  const cy = my + ny * off;
  // Середина квадратичной кривой Безье при t=0.5
  const lx = Math.round(0.25 * ax + 0.5 * cx + 0.25 * bx);
  const ly = Math.round(0.25 * ay + 0.5 * cy + 0.25 * by);
  return {
    path: `M ${Math.round(ax)} ${Math.round(ay)} Q ${Math.round(cx)} ${Math.round(cy)} ${Math.round(bx)} ${Math.round(by)}`,
    mx: lx,
    my: ly
  };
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
    this.selectedNodeId = options.focusActorId || "";
    this.selectedEdgeId = options.selectedEdgeId || "";
    this.kindFilter = "all";
    this.searchQuery = "";
    this.showHidden = true;
    this.connectMode = false;
    this.connectFromId = "";
    this.panX = 0;
    this.panY = 0;
    this.zoom = 1;
    this._needsFit = true;
    this._localPos = {};
    this._lastPositions = {};
    this._onSync = () => { if (this.rendered) this.render(); };
    registerRelationsRefresher(this._onSync);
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
    if (_graphInstance === this) _graphInstance = null;
    return super.close(options);
  }

  async _createOrSelectLink(fromId, toId) {
    if (!fromId || !toId || fromId === toId) return false;
    const visReg = getVisibleRegistry(game.user, loadRelationsRegistry());
    const existing = visReg.links.find(l =>
      (l.fromId === fromId && l.toId === toId)
      || (l.mutual && l.fromId === toId && l.toId === fromId)
    );
    if (existing) {
      this.selectedEdgeId = existing.id;
      this.selectedNodeId = "";
      this.render();
      return true;
    }
    this._pendingSelectPair = { fromId, toId };
    const ok = await upsertRelationLink({ fromId, toId, kind: "contact", trust: 0, mutual: true });
    if (!ok) {
      this._pendingSelectPair = null;
      return false;
    }
    const nextVis = getVisibleRegistry(game.user, loadRelationsRegistry());
    const created = nextVis.links.find(l =>
      (l.fromId === fromId && l.toId === toId) || (l.fromId === toId && l.toId === fromId)
    );
    if (created) {
      this._pendingSelectPair = null;
      this.selectedEdgeId = created.id;
      this.selectedNodeId = "";
      this.render();
    }
    return true;
  }

  setFocus(actorId, { edgeId = "", onlyCircle = false } = {}) {
    if (actorId) {
      this.focusActorId = actorId;
      this.selectedNodeId = edgeId ? "" : actorId;
      this.onlyFocusCircle = Boolean(onlyCircle);
    }
    if (edgeId) {
      this.selectedEdgeId = edgeId;
      this.selectedNodeId = "";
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
    const kindCountMap = {};
    for (const l of baseLinks) kindCountMap[l.kind] = (kindCountMap[l.kind] || 0) + 1;
    let links = this.kindFilter !== "all" ? baseLinks.filter(l => l.kind === this.kindFilter) : baseLinks;

    // Собираем видимые узлы: участники связей + партийные ПК + знакомые НПС + вынесенные ГМом на карту узлы + фокусный актёр
    const nodeIds = new Set();
    for (const l of links) { nodeIds.add(l.fromId); nodeIds.add(l.toId); }
    for (const a of (globalThis.game?.actors?.contents ?? globalThis.game?.actors ?? [])) {
      if (a && a.type === "character" && a.hasPlayerOwner) nodeIds.add(a.id);
    }
    for (const id of Object.keys(vis.knownNpcs || {})) nodeIds.add(id);
    for (const id of Object.keys(vis.layout || {})) {
      if (!canUserSeeNode(id, rawReg, user)) continue;
      if (globalThis.game?.actors?.get?.(id) || vis.knownNpcs?.[id]) nodeIds.add(id);
    }
    if (this.focusActorId) nodeIds.add(this.focusActorId);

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
        (l.fromId === pp.fromId && l.toId === pp.toId) || (l.fromId === pp.toId && l.toId === pp.fromId)
      );
      if (found) {
        this.selectedEdgeId = found.id;
        this.selectedNodeId = "";
        this._pendingSelectPair = null;
      }
    }
    const q = this.searchQuery.trim().toLowerCase();
    const selNode = this.selectedNodeId && nodeIds.has(this.selectedNodeId) ? this.selectedNodeId : "";
    const selEdge = this.selectedEdgeId && links.some(l => l.id === this.selectedEdgeId) ? this.selectedEdgeId : "";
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
      const sub = [p.role, p.faction].filter(Boolean).join(" · ").slice(0, 36);
      const matchSearch = !q || `${p.name} ${p.role} ${p.faction}`.toLowerCase().includes(q);
      let dimmed = !matchSearch;
      if (!dimmed && !this.connectMode && selNode && !selNeighbors.has(p.id)) dimmed = true;
      if (!dimmed && !this.connectMode && selEdgeObj && p.id !== selEdgeObj.fromId && p.id !== selEdgeObj.toId) dimmed = true;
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
        statusBadge: p.status !== "alive",
        showGmLock: isGM && !p.isParty && p.knownScope === "none",
        linkCount: degreeMap.get(p.id) || 0,
        selected: p.id === selNode,
        isFocus: p.id === this.focusActorId,
        connectSource: this.connectMode && p.id === this.connectFromId,
        dimmed
      };
    });

    const nodeById = new Map(nodes.map(n => [n.id, n]));
    const edges = links.map(l => {
      const a = nodeById.get(l.fromId);
      const b = nodeById.get(l.toId);
      const km = relationKindMeta(l.kind);
      const curve = _edgeCurve(a?.x || 0, a?.y || 0, b?.x || 0, b?.y || 0, l.mutual ? 16 : 26);
      const matchSearch = !q
        || `${l.label} ${km.label} ${a?.name || ""} ${b?.name || ""}`.toLowerCase().includes(q);
      let dimmed = !matchSearch;
      if (!dimmed && selNode && l.fromId !== selNode && l.toId !== selNode) dimmed = true;
      if (!dimmed && selEdge && l.id !== selEdge) dimmed = true;
      const pillText = (l.label || km.short).slice(0, 32);
      const trustBadge = l.trust !== 0 ? formatTrustSigned(l.trust) : "";
      const svgLabel = `${l.gmHidden ? "⚑ " : ""}${pillText}`;
      const fullLen = svgLabel.length + (trustBadge ? trustBadge.length + 1 : 0);
      const pillW = Math.max(54, Math.round(fullLen * 7.4 + 20));
      return {
        ...l,
        color: km.color,
        icon: km.icon,
        kindLabel: km.label,
        strokeW: (2.2 + Math.abs(l.trust) * 0.65).toFixed(1),
        path: curve.path,
        mx: curve.mx,
        my: curve.my,
        pillText,
        svgLabel,
        pillW,
        pillX: -Math.round(pillW / 2),
        trustBadge,
        tip: `${a?.name || "?"} ${l.mutual ? "⇄" : "→"} ${b?.name || "?"} · ${km.label} (${formatTrustSigned(l.trust)})${l.label ? ` · ${l.label}` : ""}`,
        selected: l.id === selEdge,
        dimmed
      };
    });

    // Инспектор выбранного узла
    let selectedNode = null;
    if (selNode && nodeById.has(selNode)) {
      const sn = nodeById.get(selNode);
      const snActor = globalThis.game?.actors?.get?.(selNode) || null;
      const canAddLink = isGM || Boolean(snActor && hasOwnerPerm(snActor, user));
      const gmScopeLabel = isGM && !sn.isParty
        ? (sn.knownScope === "all" ? "Знаком всем" : (sn.knownScope === "selected" ? `Знаком ${sn.allowedActorIds.length} ПК` : "Скрыт от игроков"))
        : "";
      const nodeLinks = edges
        .filter(e => e.fromId === selNode || e.toId === selNode)
        .map(e => {
          const otherId = e.fromId === selNode ? e.toId : e.fromId;
          const other = nodeById.get(otherId) || resolveNodeProfile(otherId, rawReg, user);
          return {
            id: e.id,
            otherName: other.name,
            otherImg: other.img,
            color: e.color,
            kindLabel: e.kindLabel,
            label: e.label,
            trustText: formatTrustSigned(e.trust),
            trustCls: e.trust > 0 ? "is-pos" : (e.trust < 0 ? "is-neg" : "is-zero")
          };
        });
      selectedNode = {
        ...sn,
        canAddLink,
        canManageKnown: isGM && !sn.isParty,
        allowedCount: sn.allowedActorIds?.length || 0,
        canRemoveFromBoard: isGM && !sn.isParty && sn.knownScope === "none" && nodeLinks.length === 0 && Boolean(vis.layout?.[selNode]),
        gmScopeLabel,
        links: nodeLinks
      };
    }

    // Инспектор выбранной связи
    let selectedEdge = null;
    if (selEdgeObj) {
      const fromP = nodeById.get(selEdgeObj.fromId) || resolveNodeProfile(selEdgeObj.fromId, rawReg, user);
      const toP = nodeById.get(selEdgeObj.toId) || resolveNodeProfile(selEdgeObj.toId, rawReg, user);
      const km = relationKindMeta(selEdgeObj.kind);
      const rawLink = rawReg.links.find(x => x.id === selEdgeObj.id) || selEdgeObj;
      selectedEdge = {
        ...selEdgeObj,
        fromName: fromP.name,
        fromImg: fromP.img,
        toName: toP.name,
        toImg: toP.img,
        color: km.color,
        icon: km.icon,
        kindLabel: km.label,
        kindShort: km.short,
        kindOptions: RELATION_KINDS.map(k => ({ key: k.key, label: k.label, selected: k.key === selEdgeObj.kind })),
        trustLabel: trustLabel(selEdgeObj.trust),
        trustText: formatTrustSigned(selEdgeObj.trust),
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

    return {
      isGM,
      nodes,
      edges,
      hasNodes: nodes.length > 0,
      nodeCount: nodes.length,
      edgeCount: edges.length,
      selectedNode,
      selectedEdge,
      focusName,
      onlyFocusCircle: this.onlyFocusCircle,
      kindFilter: this.kindFilter,
      kindFilters: RELATION_KINDS.map(k => ({ ...k, count: kindCountMap[k.key] || 0, active: k.key === this.kindFilter })),
      activeKindFilters: RELATION_KINDS
        .map(k => ({ ...k, count: kindCountMap[k.key] || 0, active: k.key === this.kindFilter }))
        .filter(k => !baseLinks.length || k.count > 0 || k.active),
      searchQuery: this.searchQuery,
      showHidden: this.showHidden,
      connectMode: this.connectMode,
      connectFromName,
      panX: Math.round(this.panX),
      panY: Math.round(this.panY),
      zoom: this.zoom,
      invEdgeScale: _invEdgeScale(this.zoom),
      zoomPct: Math.round(this.zoom * 100)
    };
  }

  async _prepareContext(options) {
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
      root?.querySelectorAll?.(".rg-elbl-scale").forEach(sc => {
        const tx = sc.querySelector(".rg-elbl-tx");
        const bg = sc.querySelector(".rg-elbl-bg");
        if (!tx || !bg || typeof tx.getBBox !== "function") return;
        try {
          const bb = tx.getBBox();
          if (bb.width > 0) {
            const w = Math.max(52, Math.ceil(bb.width + 20));
            bg.setAttribute("width", String(w));
            bg.setAttribute("x", String(-Math.round(w / 2)));
          }
        } catch { /* SVG not yet laid out */ }
      });
    };
    measure();
    globalThis.document?.fonts?.ready?.then?.(() => {
      if (root?.isConnected) measure();
    });
  }

  _getStageCache(root) {
    if (this._stageCache?.root === root && this._stageCache.vp?.isConnected) return this._stageCache;
    const vp = root?.querySelector?.(".rg-viewport") || null;
    const svgWorld = root?.querySelector?.(".rg-svg-world") || null;
    const zLbl = root?.querySelector?.(".rg-zoom-pct") || null;
    const elblScales = root ? [...root.querySelectorAll(".rg-elbl-scale")] : [];
    const nodes = root ? [...root.querySelectorAll(".rg-node[data-wx]")] : [];
    this._stageCache = { root, vp, svgWorld, zLbl, elblScales, nodes, lastZoom: null };
    return this._stageCache;
  }

  _applyStageTransform(root, { zoomChanged = true } = {}) {
    const cache = this._getStageCache(root);
    const px = Math.round(this.panX);
    const py = Math.round(this.panY);
    const z = this.zoom;
    const needZoom = zoomChanged || cache.lastZoom !== z;
    if (needZoom) {
      const inv = _invEdgeScale(z);
      if (cache.vp) cache.vp.style.setProperty("--rg-z", String(z));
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
    on(".rg-pill[data-kind]", "click", e => {
      this.kindFilter = e.currentTarget.dataset.kind || "all";
      this.render();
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
    on("[data-act=connect-mode]", "click", () => {
      if (this.connectMode) {
        this.connectMode = false;
        this.connectFromId = "";
      } else {
        this.connectMode = true;
        const curActor = this.selectedNodeId ? globalThis.game?.actors?.get?.(this.selectedNodeId) : null;
        const canStart = Boolean(
          this.selectedNodeId
          && (globalThis.game?.user?.isGM || (curActor && hasOwnerPerm(curActor, globalThis.game?.user)))
        );
        this.connectFromId = canStart ? this.selectedNodeId : "";
      }
      this.render();
    });
    on("[data-act=connect-cancel]", "click", () => {
      this.connectMode = false;
      this.connectFromId = "";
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

    // Действия инспектора
    on("[data-act=add-from-node]", "click", e => {
      const nid = e.currentTarget.dataset.nid || "";
      if (!nid) return;
      if (this.connectMode && this.connectFromId === nid) {
        this.connectMode = false;
        this.connectFromId = "";
      } else {
        this.connectMode = true;
        this.connectFromId = nid;
      }
      this.render();
    });
    on("[data-act=open-sheet]", "click", e => {
      const a = globalThis.game?.actors?.get?.(e.currentTarget.dataset.nid || "");
      a?.sheet?.render?.(true);
    });
    on("[data-act=open-dossier]", "click", e => {
      openNpcDossierDialog(e.currentTarget.dataset.nid || "");
    });
    on("[data-act=remove-node]", "click", async e => {
      const nid = e.currentTarget.dataset.nid || "";
      if (!nid || !globalThis.game?.user?.isGM) return;
      delete this._localPos[nid];
      await saveRelationsLayout({}, { removeNodeId: nid });
      if (this.selectedNodeId === nid) this.selectedNodeId = "";
    });
    on("[data-act=sel-node]", "click", e => {
      this.selectedNodeId = e.currentTarget.dataset.nid || "";
      this.selectedEdgeId = "";
      this.render();
    });
    on(".rg-insp-row[data-edge-id]", "click", e => {
      this.selectedEdgeId = e.currentTarget.dataset.edgeId || "";
      this.selectedNodeId = "";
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
    on("[data-act=toggle-secret]", "click", async e => {
      if (!globalThis.game?.user?.isGM) return;
      const eid = e.currentTarget.dataset.edgeId || "";
      const reg = loadRelationsRegistry();
      const link = reg.links.find(l => l.id === eid);
      if (!link) return;
      await upsertRelationLink({ ...link, gmHidden: !link.gmHidden });
    });

    // Клик по рёбрам (линия + закреплённая на ней подпись внутри одного <g class="rg-edge">)
    const selectEdge = (eid) => {
      this.selectedEdgeId = eid;
      this.selectedNodeId = "";
      this.render();
    };
    on(".rg-edge[data-edge-id]", "click", e => { e.stopPropagation(); selectEdge(e.currentTarget.dataset.edgeId || ""); });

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
          await this._createOrSelectLink(hitNodeId, dropped.id);
          return;
        }

        // Сбросили на пустое место карты — размещаем ровно в точке курсора
        if (this.onlyFocusCircle) this.onlyFocusCircle = false;
        this._localPos[dropped.id] = { x: wx, y: wy };
        this.selectedNodeId = dropped.id;
        this.selectedEdgeId = "";
        this._needsFit = false;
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
    this._onKeyDown = (ev) => {
      if (ev.key === "Escape" && this.connectMode) {
        this.connectMode = false;
        this.connectFromId = "";
        clearWirePreview();
        this.render();
      }
    };
    globalThis.window?.addEventListener?.("keydown", this._onKeyDown);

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
      vp.addEventListener("contextmenu", (ev) => {
        if (!this.connectMode) return;
        ev.preventDefault();
        this.connectMode = false;
        this.connectFromId = "";
        resetWire();
        this.render();
      });
    }

    let panDrag = null;
    let panRaf = 0;
    vp.addEventListener("pointerdown", (ev) => {
      clearDropHighlight();
      if (ev.button !== 0 && ev.button !== 1) return;
      if (ev.target.closest(".rg-node, .rg-elbl-g, .rg-zoom-hud, .rg-conn-hint")) return;
      panDrag = { sx: ev.clientX, sy: ev.clientY, px: this.panX, py: this.panY, moved: false };
      vp.classList.add("is-panning");
      vp.setPointerCapture?.(ev.pointerId);
    });
    vp.addEventListener("pointermove", (ev) => {
      if (!panDrag) return;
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
    }, { passive: true });
    const endPan = (ev) => {
      if (!panDrag) return;
      if (panRaf) {
        cancelAnimationFrame(panRaf);
        panRaf = 0;
        this._applyStageTransform(root, { zoomChanged: false });
      }
      const wasMoved = panDrag.moved;
      panDrag = null;
      vp.classList.remove("is-panning");
      try { vp.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }
      if (!wasMoved) {
        if (this.connectMode) {
          this.connectMode = false;
          this.connectFromId = "";
          clearWirePreview();
          this.render();
        } else if (this.selectedNodeId || this.selectedEdgeId) {
          this.selectedNodeId = "";
          this.selectedEdgeId = "";
          this.render();
        }
      }
    };
    vp.addEventListener("pointerup", endPan);
    vp.addEventListener("pointercancel", endPan);

    // Предварительная индексация рёбер (линия + закреплённый текст внутри <g class="rg-edge">) для 60 FPS перетаскивания
    const edgesByNode = new Map();
    root.querySelectorAll(".rg-edge[data-edge-id]").forEach(g => {
      const fid = g.dataset.from;
      const tid = g.dataset.to;
      if (!fid || !tid) return;
      const entry = {
        fid,
        tid,
        mutual: !g.querySelector(".rg-edge-line")?.getAttribute("marker-end"),
        paths: [...g.querySelectorAll("path")],
        tag: g.querySelector(".rg-elbl-g")
      };
      if (!edgesByNode.has(fid)) edgesByNode.set(fid, []);
      if (!edgesByNode.has(tid)) edgesByNode.set(tid, []);
      edgesByNode.get(fid).push(entry);
      if (tid !== fid) edgesByNode.get(tid).push(entry);
    });

    const updateConnectedEdgesDom = (nid, nx, ny) => {
      const curPos = this._lastPositions;
      curPos[nid] = { x: nx, y: ny };
      const list = edgesByNode.get(nid);
      if (!list) return;
      for (const e of list) {
        const pa = curPos[e.fid];
        const pb = curPos[e.tid];
        if (!pa || !pb) continue;
        const c = _edgeCurve(pa.x, pa.y, pb.x, pb.y, e.mutual ? 16 : 26);
        for (const p of e.paths) p.setAttribute("d", c.path);
        if (e.tag) e.tag.setAttribute("transform", `translate(${c.mx} ${c.my})`);
      }
    };

    root.querySelectorAll(".rg-node[data-node-id]").forEach(nodeEl => {
      let drag = null;
      nodeEl.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0) return;
        ev.stopPropagation();
        clearDropHighlight();
        const nid = nodeEl.dataset.nodeId;
        const p = this._lastPositions[nid] || { x: Number(nodeEl.dataset.wx) || 0, y: Number(nodeEl.dataset.wy) || 0 };
        drag = { nid, sx: ev.clientX, sy: ev.clientY, ox: p.x, oy: p.y, nx: p.x, ny: p.y, moved: false, raf: 0 };
        nodeEl.classList.add("is-dragging");
        vp.classList.add("is-dragging-node");
        nodeEl.setPointerCapture?.(ev.pointerId);
      });
      nodeEl.addEventListener("pointermove", (ev) => {
        if (!drag) return;
        const dx = (ev.clientX - drag.sx) / this.zoom;
        const dy = (ev.clientY - drag.sy) / this.zoom;
        if (Math.hypot(dx, dy) > 4) drag.moved = true;
        if (!drag.moved) return;
        drag.nx = Math.round(drag.ox + dx);
        drag.ny = Math.round(drag.oy + dy);
        if (!drag.raf) {
          drag.raf = requestAnimationFrame(() => {
            if (!drag) return;
            drag.raf = 0;
            nodeEl.dataset.wx = String(drag.nx);
            nodeEl.dataset.wy = String(drag.ny);
            nodeEl.style.transform = `translate3d(${Math.round(this.panX + drag.nx * this.zoom)}px,${Math.round(this.panY + drag.ny * this.zoom)}px,0) translate(-50%,-50%)`;
            updateConnectedEdgesDom(drag.nid, drag.nx, drag.ny);
          });
        }
      });
      const finishNode = async (ev) => {
        if (!drag) return;
        const d = drag;
        drag = null;
        if (d.raf) { cancelAnimationFrame(d.raf); d.raf = 0; }
        nodeEl.classList.remove("is-dragging");
        vp.classList.remove("is-dragging-node");
        try { nodeEl.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }

        if (d.moved) {
          nodeEl.dataset.wx = String(d.nx);
          nodeEl.dataset.wy = String(d.ny);
          nodeEl.style.transform = `translate3d(${Math.round(this.panX + d.nx * this.zoom)}px,${Math.round(this.panY + d.ny * this.zoom)}px,0) translate(-50%,-50%)`;
          updateConnectedEdgesDom(d.nid, d.nx, d.ny);
          // Фиксируем текущие координаты ВСЕХ узлов на карте, чтобы остальные не пересчитывались и не разбегались
          const pinnedBatch = {};
          for (const [id, pt] of Object.entries(this._lastPositions || {})) {
            if (!Number.isFinite(pt?.x) || !Number.isFinite(pt?.y)) continue;
            const px = id === d.nid ? d.nx : Math.round(pt.x);
            const py = id === d.nid ? d.ny : Math.round(pt.y);
            this._localPos[id] = { x: px, y: py };
            pinnedBatch[id] = { x: px, y: py, pinned: true };
          }
          this._localPos[d.nid] = { x: d.nx, y: d.ny };
          pinnedBatch[d.nid] = { x: d.nx, y: d.ny, pinned: true };
          if (globalThis.game?.user?.isGM) {
            await saveRelationsLayout(pinnedBatch);
          }
          return;
        }

        // Обычный клик по узлу
        if (this.connectMode) {
          if (!this.connectFromId) {
            const actor = globalThis.game?.actors?.get?.(d.nid);
            if (!globalThis.game?.user?.isGM && !(actor && hasOwnerPerm(actor, globalThis.game.user))) {
              ui.notifications?.warn("Сначала выберите своего персонажа, от которого создаётся связь.");
              return;
            }
            this.connectFromId = d.nid;
            this.render();
          } else if (this.connectFromId === d.nid) {
            this.connectMode = false;
            this.connectFromId = "";
            clearWirePreview();
            this.render();
          } else {
            const fromId = this.connectFromId;
            this.connectMode = false;
            this.connectFromId = "";
            clearWirePreview();
            await this._createOrSelectLink(fromId, d.nid);
          }
          return;
        }

        this.selectedNodeId = d.nid;
        this.selectedEdgeId = "";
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
