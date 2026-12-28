// module/apps/relations/graph-actions.mjs
// Делегированные обработчики панели инструментов, фильтров, легенды и инспектора «Паутины Связей».

import {
  GRAPH_DRAW_COLORS,
  personalKindMeta,
  clampAffinity,
  trustToAffinity,
  affinityToTrust,
  isFactionNodeId,
  isAliasNodeId,
  normalizeLinkVisibility
} from "../../constants/relations.mjs";
import { hasOwnerPerm } from "../../helpers/socket-auth.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import {
  arrangeNodesGroup,
  MAX_EDGE_BENDS,
  sanitizeEdgeBends,
  reverseEdgeBends,
  flipEdgeBends
} from "./layout.mjs";
import {
  loadRelationsRegistry,
  getVisibleRegistry,
  resolveNodeProfile,
  baseActorIdOf,
  upsertRelationLink,
  deleteRelationLink,
  deleteFaction,
  setKnownNpc,
  upsertFaction,
  saveRelationsLayout,
  createNodeAliases,
  updateNodeAlias,
  removeNodesFromBoard,
  setNodesHidden,
  deleteGraphDrawing,
  clearGraphDrawings
} from "./store.mjs";
import {
  openRelationLinkDialog,
  openKnownNpcsManager,
  openNpcDossierDialog,
  openFactionDialog,
  openFactionAttitudeDialog,
  openPlaceTokenDialog
} from "./dialogs.mjs";
import { fitToViewport, fitRectToViewport, zoomAtCenter } from "./graph-stage.mjs";

export async function createOrSelectLink(app, fromId, toId, { bondScope = "" } = {}) {
  if (!fromId || !toId || fromId === toId) return false;
  const targetScope = (bondScope === "personal" || bondScope === "official")
    ? bondScope
    : app._resolveConnectScope();
  const visReg = getVisibleRegistry(game.user, loadRelationsRegistry());
  const existing = visReg.links.find(l =>
    l.bondScope === targetScope
    && (
      (l.fromId === fromId && l.toId === toId)
      || (l.mutual && l.fromId === toId && l.toId === fromId)
    )
  );
  if (existing) {
    app._setSelection([]);
    app.selectedEdgeId = existing.id;
    app.render();
    return true;
  }
  app._pendingSelectPair = { fromId, toId, bondScope: targetScope };
  let payload;
  if (targetScope === "personal") {
    const pk = String(app.kindFilter || "").startsWith("p:") ? app.kindFilter.slice(2) : "colleague";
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
    app._pendingSelectPair = null;
    return false;
  }
  const nextVis = getVisibleRegistry(game.user, loadRelationsRegistry());
  const created = nextVis.links.find(l =>
    l.bondScope === targetScope
    && ((l.fromId === fromId && l.toId === toId) || (l.mutual && l.fromId === toId && l.toId === fromId))
  );
  if (created) {
    app._pendingSelectPair = null;
    app._setSelection([]);
    app.selectedEdgeId = created.id;
    app.render();
  }
  return true;
}

export async function saveEdgeBends(app, eid, nextBends) {
  const link = loadRelationsRegistry().links.find(l => l.id === eid);
  if (!link) return false;
  const clean = sanitizeEdgeBends(nextBends);
  app._localBends[eid] = clean;
  app._edgeBendsMap[eid] = clean;
  const ok = await upsertRelationLink({ ...link, bends: clean });
  if (!ok) {
    delete app._localBends[eid];
    app.render();
  }
  return ok;
}

function _toggleLegendKind(app, el) {
  const next = el.dataset.kind || "all";
  if (next === "all") {
    app.scopeFilter = "all";
    app.kindFilter = "all";
  } else {
    app.kindFilter = (app.kindFilter === next) ? "all" : next;
    if (app.kindFilter.startsWith("p:") && app.scopeFilter === "official") app.scopeFilter = "all";
    else if (app.kindFilter !== "all" && !app.kindFilter.startsWith("p:") && app.scopeFilter === "personal") app.scopeFilter = "all";
  }
  if (app.connectMode) {
    app.connectScope = app._isPersonalContext() ? "personal" : (app.scopeFilter === "official" ? "official" : "");
  }
  app.render();
}

const CLICK_ACTIONS = {
  "add-faction": () => openFactionDialog(),

  "edit-faction": (_app, el) => {
    const fid = el.dataset.fid || "";
    const fac = loadRelationsRegistry().factions?.[fid];
    if (fac) openFactionDialog({ faction: fac });
  },

  "fac-attitude": (_app, el) => {
    const fid = el.dataset.fid || "";
    const aid = el.dataset.aid || "";
    if (fid) openFactionAttitudeDialog({ factionId: fid, actorId: aid });
  },

  "fac-standing-step": async (_app, el) => {
    if (!globalThis.game?.user?.isGM) return;
    const fid = el.dataset.fid || "";
    const delta = Number(el.dataset.d) || 0;
    const fac = loadRelationsRegistry().factions?.[fid];
    if (!fac) return;
    await upsertFaction({ ...fac, partyStanding: clampAffinity((fac.partyStanding || 0) + delta) });
  },

  "set-edge-scope": async (app, el) => {
    const eid = el.dataset.edgeId || "";
    const nextScope = el.dataset.bscope === "personal" ? "personal" : "official";
    const link = loadRelationsRegistry().links.find(l => l.id === eid);
    if (!link || link.bondScope === nextScope) return;
    const nextAff = nextScope === "personal" ? (link.affinity || trustToAffinity(link.trust)) : link.affinity;
    if (app.scopeFilter === "official" && nextScope === "personal") app.scopeFilter = "personal";
    else if (app.scopeFilter === "personal" && nextScope === "official") app.scopeFilter = "official";
    await upsertRelationLink({ ...link, bondScope: nextScope, affinity: clampAffinity(nextAff) });
  },

  "set-affinity-step": async (_app, el) => {
    const eid = el.dataset.edgeId || "";
    const delta = Number(el.dataset.d) || 0;
    const link = loadRelationsRegistry().links.find(l => l.id === eid);
    if (!link) return;
    const aff = clampAffinity((link.affinity || 0) + delta);
    await upsertRelationLink({ ...link, bondScope: "personal", affinity: aff, trust: affinityToTrust(aff) });
  },

  "toggle-circle": (app) => {
    app.onlyFocusCircle = !app.onlyFocusCircle;
    app._needsFit = true;
    app.render();
  },

  "toggle-hidden": (app) => {
    app.showHidden = !app.showHidden;
    app.render();
  },

  "toggle-labels": (app) => {
    app.labelMode = app.labelMode === "all" ? "smart" : "all";
    app.render();
  },

  "toggle-inspector": (app) => {
    if (app.inspectorOpen && !app.selectedNodeId && !app.selectedEdgeId && app.selectedNodeIds.size === 0) {
      app.inspectorOpen = false;
    } else if (app.inspectorOpen) {
      app._setSelection([]);
      app.selectedEdgeId = "";
      app.inspectorOpen = false;
    } else {
      app.inspectorOpen = true;
    }
    app.render();
  },

  "close-inspector": (app) => {
    app._setSelection([]);
    app.selectedEdgeId = "";
    app.inspectorOpen = false;
    app.render();
  },

  "toggle-filters": (app) => {
    app.filtersExpanded = !app.filtersExpanded;
    app.render();
  },

  "jump-theater": (app, el, _ev, root) => {
    const tid = el.dataset.theaterId || "";
    const rect = app._theaterMap?.[tid];
    if (!rect) return;
    if (app.onlyFocusCircle) {
      app.onlyFocusCircle = false;
      app._needsFit = false;
      app.render();
      requestAnimationFrame(() => {
        const part = app.element?.querySelector?.('[data-application-part="main"]') ?? app.element;
        if (part) fitRectToViewport(app, part, rect);
      });
      return;
    }
    fitRectToViewport(app, root, rect);
  },

  "toggle-drag-tool": (app) => {
    app.drawTool = "";
    app.dragTool = app.dragTool === "select" ? "pan" : "select";
    app.render();
  },

  "place-token": (app, _el, _ev, root) => {
    if (!globalThis.game?.user?.isGM) return;
    const vpEl = root.querySelector(".rg-viewport");
    const cx = (vpEl?.clientWidth || 760) / 2;
    const cy = (vpEl?.clientHeight || 540) / 2;
    const centerWorld = {
      x: Math.round((cx - app.panX) / app.zoom),
      y: Math.round((cy - app.panY) / app.zoom)
    };
    const onBoardIds = new Set(
      Object.keys(app._lastPositions || {}).filter(id => !isFactionNodeId(id) && !isAliasNodeId(id))
    );
    openPlaceTokenDialog({ centerWorld, onBoardIds });
  },

  "toggle-draw": (app) => {
    app.drawTool = app.drawTool ? "" : "pen";
    if (app.drawTool) {
      app.connectMode = false;
      app.connectFromId = "";
      app.connectScope = "";
    }
    app.render();
  },

  "draw-tool": (app, el) => {
    app.drawTool = el.dataset.tool || "pen";
    app.connectMode = false;
    app.connectFromId = "";
    app.connectScope = "";
    app.render();
  },

  "draw-color": (app, el) => {
    app.drawColor = el.dataset.color || GRAPH_DRAW_COLORS[0].hex;
    app.render();
  },

  "draw-width": (app, el) => {
    app.drawWidth = Math.max(1, Math.min(8, Number(el.dataset.w) || 3));
    app.render();
  },

  "draw-close": (app) => {
    app.drawTool = "";
    app.render();
  },

  "draw-undo": async () => {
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
  },

  "draw-clear": async () => {
    const isGM = Boolean(globalThis.game?.user?.isGM);
    const ok = await WhDialog.confirm({
      title: "Очистить рисунки на схеме",
      content: `<p>${isGM ? "Удалить все рисунки, рамки-группы и подписи с полотна связей?" : "Удалить все ваши рисунки и пометки с полотна связей?"}</p>`,
      defaultYes: false
    });
    if (ok) await clearGraphDrawings();
  },

  "multi-clear": (app) => {
    app._setSelection([]);
    app.render();
  },

  "multi-drop-one": (app, el, ev) => {
    ev.stopPropagation();
    const nid = el.dataset.nid || "";
    if (!nid) return;
    app._setSelection([...app.selectedNodeIds].filter(id => id !== nid));
    app.render();
  },

  "multi-arrange": async (app, el) => {
    const mode = el.dataset.mode || "row";
    const ids = [...app.selectedNodeIds];
    if (ids.length < 2) return;
    const arranged = arrangeNodesGroup(app._lastPositions, ids, mode);
    if (!Object.keys(arranged).length) return;
    const pinnedBatch = {};
    for (const [id, pt] of Object.entries(app._lastPositions || {})) {
      if (!Number.isFinite(pt?.x) || !Number.isFinite(pt?.y)) continue;
      const nextPt = arranged[id] || { x: Math.round(pt.x), y: Math.round(pt.y) };
      app._lastPositions[id] = nextPt;
      app._localPos[id] = { x: nextPt.x, y: nextPt.y };
      pinnedBatch[id] = { x: nextPt.x, y: nextPt.y, pinned: true };
    }
    if (globalThis.game?.user?.isGM) {
      await saveRelationsLayout(pinnedBatch);
    } else {
      app.render();
    }
  },

  "multi-clone": async (app) => {
    if (!globalThis.game?.user?.isGM) return;
    const reg = loadRelationsRegistry();
    const ids = [...app.selectedNodeIds].filter(id => !isFactionNodeId(id) && Boolean(baseActorIdOf(id, reg)));
    if (!ids.length) return;
    let minX = Infinity, maxX = -Infinity;
    for (const id of ids) {
      const pt = app._lastPositions[id] || { x: 0, y: 0 };
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
    }
    const shiftX = Math.max(200, Math.round((maxX - minX) + 210));
    const newIds = [];
    const items = ids.map(id => {
      const baseAid = baseActorIdOf(id, reg);
      const pt = app._lastPositions[id] || { x: 0, y: 0 };
      const rnd = globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10);
      const nid = `dup_${rnd}`;
      newIds.push(nid);
      return { id: nid, actorId: baseAid, tag: "", x: Math.round(pt.x + shiftX), y: Math.round(pt.y) };
    });
    const ok = await createNodeAliases(items);
    if (ok) {
      app._setSelection(newIds);
      ui.notifications?.info(`Создана копия группы (${items.length} токенов) справа — можно выстраивать отдельные связи.`);
    }
  },

  "multi-scope": async (app, el) => {
    if (!globalThis.game?.user?.isGM) return;
    const hide = el.dataset.scope !== "all";
    const ids = [...app.selectedNodeIds];
    if (!ids.length) return;
    const ok = await setNodesHidden(ids, hide);
    if (ok) ui.notifications?.info(hide ? `Скрыто от игроков: ${ids.length}.` : `Показано игрокам: ${ids.length}.`);
  },

  "multi-remove": async (app) => {
    if (!globalThis.game?.user?.isGM) return;
    const ids = [...app.selectedNodeIds];
    if (!ids.length) return;
    const reg = loadRelationsRegistry();
    const idSet = new Set(ids);
    const affectedLinks = (reg.links || []).filter(l => idSet.has(l.fromId) || idSet.has(l.toId)).length;
    const msg = affectedLinks
      ? `<p>Убрать со схемы <b>${ids.length}</b> узлов и удалить <b>${affectedLinks}</b> связанных линий? Персонажи в списке Актёров останутся нетронутыми.</p>`
      : `<p>Убрать со схемы <b>${ids.length}</b> узлов? Персонажей всегда можно вернуть кнопкой «+ Токен» или перетащив из Актёров.</p>`;
    const hint = ids.some(isFactionNodeId) ? "<p>Досье фракций сохранятся. Вернуть их можно через «+ Токен».</p>" : "";
    const confirmed = await WhDialog.confirm({ title: "Убрать узлы со схемы", content: msg + hint, defaultYes: false });
    if (!confirmed) return;
    for (const id of ids) delete app._localPos[id];
    app._setSelection([]);
    const ok = await removeNodesFromBoard(ids, { deleteLinks: true });
    if (ok) ui.notifications?.info(`Убрано со схемы: ${ids.length}.`);
  },

  "connect-mode": (app, el) => {
    const reqScope = el.dataset.bscope || (app._isPersonalContext() ? "personal" : "official");
    if (app.connectMode && app._resolveConnectScope() === reqScope) {
      app.connectMode = false;
      app.connectFromId = "";
      app.connectScope = "";
    } else {
      app.drawTool = "";
      app.connectMode = true;
      app.connectScope = reqScope;
      const reg = loadRelationsRegistry();
      const curAid = app.selectedNodeId ? baseActorIdOf(app.selectedNodeId, reg) : "";
      const curActor = curAid ? globalThis.game?.actors?.get?.(curAid) : null;
      const canStart = Boolean(
        app.selectedNodeId
        && (globalThis.game?.user?.isGM || (curActor && hasOwnerPerm(curActor, globalThis.game?.user)))
      );
      if (!app.connectFromId) app.connectFromId = canStart ? app.selectedNodeId : "";
    }
    app.render();
  },

  "connect-cancel": (app) => {
    app.connectMode = false;
    app.connectFromId = "";
    app.connectScope = "";
    app.render();
  },

  "known-mgr": (app) => openKnownNpcsManager({ focusPcId: app.focusActorId }),
  "known-one": (_app, el) => openKnownNpcsManager({ focusNpcId: el.dataset.nid || "" }),
  "fit": (app, _el, _ev, root) => fitToViewport(app, root),

  "autolayout": async (app) => {
    app._localPos = {};
    app._lastPositions = {};
    if (globalThis.game?.user?.isGM) {
      await saveRelationsLayout({}, { reset: true });
    }
    app._needsFit = true;
    app.render();
  },

  "zoom-in": (app, _el, _ev, root) => zoomAtCenter(app, root, 1.18),
  "zoom-out": (app, _el, _ev, root) => zoomAtCenter(app, root, 1 / 1.18),

  "node-scope": async (_app, el) => {
    if (!globalThis.game?.user?.isGM) return;
    const nid = el.dataset.nid || "";
    const scope = el.dataset.scope || "none";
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
  },

  "node-hide-toggle": async (_app, el) => {
    if (!globalThis.game?.user?.isGM) return;
    const nid = el.dataset.nid || "";
    const hidden = el.dataset.hidden === "1";
    if (!nid) return;
    const ok = await setNodesHidden([nid], hidden);
    if (ok) ui.notifications?.info(hidden ? "Узел скрыт от игроков." : "Узел снова виден игрокам.");
  },

  "clone-node": async (app, el) => {
    if (!globalThis.game?.user?.isGM) return;
    const nid = el.dataset.nid || "";
    const reg = loadRelationsRegistry();
    const baseAid = baseActorIdOf(nid, reg);
    if (!baseAid) return;
    const pt = app._lastPositions[nid] || { x: 200, y: 200 };
    const rnd = globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10);
    const newId = `dup_${rnd}`;
    const ok = await createNodeAliases([{ id: newId, actorId: baseAid, tag: "", x: Math.round(pt.x + 150), y: Math.round(pt.y + 30) }]);
    if (ok) {
      app._setSelection([newId]);
      const prof = resolveNodeProfile(baseAid, reg, globalThis.game?.user);
      ui.notifications?.info(`Создана копия «${prof.name}» — перетащите в нужную группу.`);
    }
  },

  "add-from-node": (app, el) => {
    const nid = el.dataset.nid || "";
    if (!nid) return;
    const reqScope = el.dataset.bscope || (app._isPersonalContext() ? "personal" : "official");
    if (app.connectMode && app.connectFromId === nid && app._resolveConnectScope() === reqScope) {
      app.connectMode = false;
      app.connectFromId = "";
      app.connectScope = "";
    } else {
      app.drawTool = "";
      app.connectMode = true;
      app.connectFromId = nid;
      app.connectScope = reqScope;
    }
    app.render();
  },

  "open-sheet": (_app, el) => {
    const reg = loadRelationsRegistry();
    const baseAid = baseActorIdOf(el.dataset.nid || "", reg);
    const a = baseAid ? globalThis.game?.actors?.get?.(baseAid) : null;
    a?.sheet?.render?.(true);
  },

  "open-dossier": (_app, el) => openNpcDossierDialog(el.dataset.nid || ""),

  "remove-node": async (app, el) => {
    const nid = el.dataset.nid || "";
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
    delete app._localPos[nid];
    app._setSelection([...app.selectedNodeIds].filter(id => id !== nid));
    const ok = prof.isFaction ? await deleteFaction(nid) : await removeNodesFromBoard([nid], { deleteLinks: true });
    if (ok && !prof.isAlias && !prof.isFaction) {
      ui.notifications?.info(`«${prof.name}» убран со схемы. Вернуть: «+ Токен» или перетащить из Актёров.`);
    }
  },

  "sel-node": (app, el) => {
    app._setSelection([el.dataset.nid || ""]);
    app.render();
  },

  "edit-edge": (_app, el) => {
    const eid = el.dataset.edgeId || "";
    const link = loadRelationsRegistry().links.find(l => l.id === eid);
    if (link) openRelationLinkDialog({ fromActorId: link.fromId, link });
  },

  "del-edge": async (app, el) => {
    const eid = el.dataset.edgeId || "";
    if (!eid) return;
    await deleteRelationLink(eid);
    if (app.selectedEdgeId === eid) app.selectedEdgeId = "";
  },

  "set-trust": async (_app, el) => {
    const eid = el.dataset.edgeId || "";
    const val = Number(el.dataset.trust) || 0;
    const link = loadRelationsRegistry().links.find(l => l.id === eid);
    if (!link) return;
    await upsertRelationLink({ ...link, trust: val });
  },

  "toggle-mutual": async (_app, el) => {
    const eid = el.dataset.edgeId || "";
    const link = loadRelationsRegistry().links.find(l => l.id === eid);
    if (!link) return;
    await upsertRelationLink({ ...link, mutual: !link.mutual });
  },

  "set-edge-dir": async (_app, el) => {
    const eid = el.dataset.edgeId || "";
    const dir = el.dataset.dir || "mutual";
    const link = loadRelationsRegistry().links.find(l => l.id === eid);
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
      if (!ok) ui.notifications?.warn("Не удалось изменить направление связи.");
    }
  },

  "flip-edge-dir": async (_app, el) => {
    const eid = el.dataset.edgeId || "";
    const link = loadRelationsRegistry().links.find(l => l.id === eid);
    if (!link) return;
    const next = link.mutual
      ? { ...link, mutual: false }
      : { ...link, fromId: link.toId, toId: link.fromId, mutual: false, bends: reverseEdgeBends(link.bends) };
    const ok = await upsertRelationLink(next);
    if (!ok) ui.notifications?.warn("Не удалось изменить направление связи.");
  },

  "edge-add-bend": async (app, el) => {
    const eid = el.dataset.edgeId || "";
    const link = loadRelationsRegistry().links.find(l => l.id === eid);
    if (!link) return;
    const cur = sanitizeEdgeBends(app._edgeBendsMap[eid] ?? link.bends);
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
      const last = cur[cur.length - 1];
      const tNew = Math.min(0.88, Math.max(0.12, (last.t + 1) / 2));
      const nNew = -Math.sign(last.n || 1) * Math.max(64, Math.round(Math.abs(last.n) * 0.85));
      next = [...cur, { t: tNew, n: nNew }];
    }
    await app._saveEdgeBends(eid, next);
  },

  "edge-flip-bend": async (app, el) => {
    const eid = el.dataset.edgeId || "";
    const link = loadRelationsRegistry().links.find(l => l.id === eid);
    if (!link) return;
    const cur = sanitizeEdgeBends(app._edgeBendsMap[eid] ?? link.bends);
    if (!cur.length) return;
    await app._saveEdgeBends(eid, flipEdgeBends(cur));
  },

  "edge-reset-bend": async (app, el) => {
    const eid = el.dataset.edgeId || "";
    if (!eid) return;
    await app._saveEdgeBends(eid, []);
  },

  "set-edge-vis": async (_app, el) => {
    const eid = el.dataset.edgeId || "";
    const nextVis = normalizeLinkVisibility(el.dataset.vis, false);
    const isGM = Boolean(globalThis.game?.user?.isGM);
    if (nextVis === "gm" && !isGM) return;
    const link = loadRelationsRegistry().links.find(l => l.id === eid);
    if (!link) return;
    const curVis = normalizeLinkVisibility(link.visibility, Boolean(link.gmHidden));
    if (curVis === nextVis) return;
    await upsertRelationLink({ ...link, visibility: nextVis, ...(isGM ? { gmHidden: nextVis === "gm" } : {}) });
  },

  "toggle-secret": async (_app, el) => {
    if (!globalThis.game?.user?.isGM) return;
    const eid = el.dataset.edgeId || "";
    const link = loadRelationsRegistry().links.find(l => l.id === eid);
    if (!link) return;
    const nextVis = link.gmHidden ? "public" : "gm";
    await upsertRelationLink({ ...link, visibility: nextVis, gmHidden: nextVis === "gm" });
  }
};

const CHANGE_ACTIONS = {
  "set-edge-pkind": async (_app, el) => {
    const eid = el.dataset.edgeId || "";
    const personalKind = el.value || "colleague";
    const link = loadRelationsRegistry().links.find(l => l.id === eid);
    if (!link || link.personalKind === personalKind) return;
    await upsertRelationLink({ ...link, bondScope: "personal", personalKind });
  },

  "set-affinity-range": async (_app, el) => {
    const eid = el.dataset.edgeId || "";
    const aff = clampAffinity(el.value);
    const link = loadRelationsRegistry().links.find(l => l.id === eid);
    if (!link) return;
    await upsertRelationLink({ ...link, bondScope: "personal", affinity: aff, trust: affinityToTrust(aff) });
  },

  "set-alias-tag": async (_app, el) => {
    if (!globalThis.game?.user?.isGM) return;
    const nid = el.dataset.nid || "";
    const tag = String(el.value || "").trim().slice(0, 60);
    if (!nid) return;
    await updateNodeAlias(nid, { tag });
  },

  "set-edge-kind": async (_app, el) => {
    const eid = el.dataset.edgeId || "";
    const kind = el.value || "contact";
    const link = loadRelationsRegistry().links.find(l => l.id === eid);
    if (!link || link.kind === kind) return;
    await upsertRelationLink({ ...link, kind });
  },

  "set-edge-label": async (_app, el) => {
    const eid = el.dataset.edgeId || "";
    const label = String(el.value || "").trim().slice(0, 140);
    const link = loadRelationsRegistry().links.find(l => l.id === eid);
    if (!link || link.label === label) return;
    await upsertRelationLink({ ...link, label });
  }
};

export function wireGraphActions(app, root, { signal } = {}) {
  // Дебаунс поиска хранится на экземпляре app._searchTimer и сбрасывается в close() / _onRender(),
  // чтобы закрытие окна в пределах 180 мс не переоткрывало его повторно.
  root.addEventListener("input", (ev) => {
    const search = ev.target?.closest?.(".rg-search");
    if (!search) return;
    if (app._searchTimer) clearTimeout(app._searchTimer);
    const nextQuery = search.value;
    app._searchTimer = setTimeout(() => {
      app._searchTimer = null;
      if (!app.rendered) return;
      app.searchQuery = nextQuery;
      app._refocusSearch = true;
      app.render();
    }, 180);
  }, { signal });

  root.addEventListener("click", (ev) => {
    const target = ev.target;
    if (!target) return;

    const actEl = target.closest?.("[data-act]");
    if (actEl) {
      const fn = CLICK_ACTIONS[actEl.dataset.act];
      if (fn) {
        fn(app, actEl, ev, root);
        return;
      }
    }

    const scopePill = target.closest?.(".rg-pill[data-scope]");
    if (scopePill) {
      app.scopeFilter = scopePill.dataset.scope || "all";
      app.kindFilter = "all";
      if (app.connectMode) {
        app.connectScope = app.scopeFilter === "personal" ? "personal" : (app.scopeFilter === "official" ? "official" : "");
      }
      app.render();
      return;
    }

    const kindPill = target.closest?.(".rg-pill[data-kind]");
    if (kindPill) {
      app.kindFilter = kindPill.dataset.kind || "all";
      if (app.connectMode) {
        app.connectScope = app._isPersonalContext() ? "personal" : (app.scopeFilter === "official" ? "official" : "");
      }
      app.render();
      return;
    }

    const legKind = target.closest?.(".rg-leg-card[data-kind], .rg-leg-reset[data-kind]");
    if (legKind) {
      _toggleLegendKind(app, legKind);
      return;
    }

    const inspRow = target.closest?.(".rg-insp-row[data-edge-id]");
    if (inspRow) {
      app._setSelection([]);
      app.selectedEdgeId = inspRow.dataset.edgeId || "";
      app.inspectorOpen = true;
      app.render();
      return;
    }

    const edgeEl = target.closest?.(".rg-edge[data-edge-id]");
    if (edgeEl) {
      if (target.closest?.(".rg-bend-handle, .rg-bend-add")) return;
      ev.stopPropagation();
      if (Date.now() < (app._suppressEdgeClickUntil || 0)) return;
      app._setSelection([]);
      app.selectedEdgeId = edgeEl.dataset.edgeId || "";
      app.inspectorOpen = true;
      app.render();
    }
  }, { signal });

  root.addEventListener("change", (ev) => {
    const actEl = ev.target?.closest?.("[data-act]");
    if (!actEl) return;
    const fn = CHANGE_ACTIONS[actEl.dataset.act];
    if (fn) fn(app, actEl, ev, root);
  }, { signal });

  root.addEventListener("keydown", (ev) => {
    const legCard = ev.target?.closest?.(".rg-leg-card[data-kind]");
    if (legCard && (ev.key === "Enter" || ev.key === " ")) {
      ev.preventDefault();
      _toggleLegendKind(app, legCard);
      return;
    }
    const textInput = ev.target?.closest?.("[data-act=set-alias-tag], [data-act=set-edge-label]");
    if (textInput && ev.key === "Enter") {
      ev.preventDefault();
      textInput.blur();
    }
  }, { signal });
}
