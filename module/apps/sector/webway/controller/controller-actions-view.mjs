// module/apps/sector/webway/controller/controller-actions-view.mjs
// Операции Уровня 1 Паутины: редактирование полей Досье, создание коридоров, камера, инструменты и Undo/Redo.

import { D, CB, setPlayerViewMode } from "../../state-storage.mjs";
import { MAX_PITCH } from "../../map-cam3d.mjs";
import {
  WEBWAY_NODE_KINDS, CORRIDOR_WIDTHS, WEBWAY_STABILITY, WEBWAY_OWNERS, WEBWAY_ZONE_KINDS,
  generateSpecialTerritoryProfile
} from "../webway-catalog.mjs";
import {
  makeWebwayId, canConnectNexusLink, findWebwayPath, duplicateWebwayNode,
  relaxWebwayLayout, distributeWebwayInSphere, isVaultOfThousandPaths, VAULT_OF_THOUSAND_PATHS_NAME,
  projectWebwayView
} from "../webway-model.mjs";
import { nodeWorldY, zoneWorldY } from "../webway-meshes-gl.mjs";
import { fitWebwayCamera } from "../webway-canvas.mjs";
import {
  DEG, ST, CTRL_HOOKS, getProjectedView, isAnimOff, editableWebway, is3DActive, persistWebway, computeWebwayFit3D
} from "./controller-state.mjs";
import { setMapMode, pickWaypoint } from "./wayfinding.mjs";
import { syncStageCtlButtons, exportWebwayPng } from "./controller-hud.mjs";

/** Создать коридор между двумя узлами (используется и для клик-клик, и для перетаскивания А → Б). */
export async function commitCorridorBetween(fromId, toId, host) {
  if (!fromId || !toId || fromId === toId) {
    ST.corridorFrom = null;
    CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
    return false;
  }
  const editW = editableWebway();
  const nA = editW.nodes.find(n => n.id === fromId);
  const nB = editW.nodes.find(n => n.id === toId);
  if (!nA || !nB) { ST.corridorFrom = null; return false; }
  const isNex = Boolean(ST.corridorNexus);
  if (isNex && !canConnectNexusLink(nA, nB)) {
    ui.notifications?.warn("Скрытая линия Нексуса может связывать ТОЛЬКО Нексус-зону с Вратами в Паутину (варп-разломы и дольмены запрещены).");
    ST.corridorFrom = null;
    CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
    return false;
  }
  const existingEdge = editW.edges.find(e =>
    ((e.a === nA.id && e.b === nB.id) || (e.a === nB.id && e.b === nA.id))
    && Boolean(e.isNexusLink) === isNex
  );
  if (existingEdge) {
    ST.sel = { kind: "edge", id: existingEdge.id };
    ST.corridorFrom = (!isNex && ST.corridorChain !== false) ? nB.id : null;
    ui.notifications?.info(`Коридор «${nA.name} ↔ ${nB.name}» уже существует (выбран для настройки).`);
    CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
    return false;
  }
  const bendVal = isNex ? (Math.round(Number(ST.corridorBend) || 0) || 24) : Math.round(Number(ST.corridorBend) || 0);
  const edge = {
    id: makeWebwayId("we"), a: nA.id, b: nB.id,
    widthClass: isNex ? "giant" : ST.corridorWidth,
    stability: ST.stability, isNexusLink: isNex,
    isDeadEnd: Boolean(nA.deadEnd || nB.deadEnd),
    revealed: isNex ? false : Boolean(ST.newRevealed !== false),
    bend: bendVal
  };
  editW.edges.push(edge);
  ST.corridorFrom = (!isNex && ST.corridorChain !== false) ? nB.id : null;
  ST.sel = { kind: "edge", id: edge.id };
  await persistWebway(editW);
  return true;
}

export async function handleInspectorFieldChange(field, input) {
  if (ST.livePreviewW) {
    ST.livePreviewW = null;
    ST.dirtyFrame = true;
  }
  const W = editableWebway();
  const val = input.type === "checkbox"
    ? Boolean(input.checked)
    : input.type === "number" || input.type === "range"
      ? Number(input.value)
      : String(input.value ?? "");

  if (ST.sel.kind === "node") {
    const n = W.nodes.find(x => x.id === ST.sel.id);
    if (!n) return;
    if (n[field] === val) return;
    if (field === "name" && isVaultOfThousandPaths(val) && W.nodes.some(x => x.id !== n.id && isVaultOfThousandPaths(x))) {
      input.value = n.name;
      ui.notifications?.warn(`«${VAULT_OF_THOUSAND_PATHS_NAME}» может быть только один на всю Паутину.`);
      return;
    }
    n[field] = val;
    if (field === "kind") {
      n.deadEnd = val === "deadEnd";
      if (val === "special" && !n.special) {
        const prof = generateSpecialTerritoryProfile("", Math.random);
        n.special = {
          archetypeKey: prof.archetypeKey, category: prof.category, icon: prof.icon,
          color: prof.color, halls: prof.halls, mechanics: prof.mechanics, hook: prof.hook
        };
      }
      const nMap = new Map(W.nodes.map(x => [x.id, x]));
      W.edges = W.edges.filter(e => !e.isNexusLink || canConnectNexusLink(nMap.get(e.a), nMap.get(e.b)));
    }
  } else if (ST.sel.kind === "edge") {
    const e = W.edges.find(x => x.id === ST.sel.id);
    if (!e) return;
    if (e[field] === val) return;
    if (field === "isNexusLink" && val) {
      const nA = W.nodes.find(x => x.id === e.a);
      const nB = W.nodes.find(x => x.id === e.b);
      if (!canConnectNexusLink(nA, nB)) {
        input.checked = false;
        ui.notifications?.warn("Нексус-линия запрещена для варп-разломов и дольменных врат.");
        return;
      }
    }
    e[field] = val;
  } else if (ST.sel.kind === "zone") {
    const z = W.zones.find(x => x.id === ST.sel.id);
    if (!z) return;
    if (z[field] === val) return;
    z[field] = val;
    if (field === "kind" && WEBWAY_ZONE_KINDS[val]) {
      const def = WEBWAY_ZONE_KINDS[val];
      z.veilShift = def.veilShift;
      z.enemyMult = def.enemyMult;
      z.navMod = def.navMod;
      z.desc = def.desc;
    }
  }
  await persistWebway(W);
}

function moveCamera(pose, ms) {
  if (isAnimOff() || globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
    ST.cam3d.jumpTo(pose);
    ST.dirtyFrame = true;
    CTRL_HOOKS.drawFrame?.();
  } else ST.cam3d.animateTo(pose, ms);
}

/** Обработчик команд панели, инструментов, камеры, фильтров и Undo/Redo Уровня 1. */
export async function handleWebwayViewAction(act, el, host, W, isGM) {
  const refresh = () => CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
  const view = () => getProjectedView(W, isGM, ST.asPlayer);
  switch (act) {
    case "browse-webway":
      setMapMode(ST, "browse");
      refresh();
      return true;
    case "toggle-edit-mode":
      if (!isGM || ST.asPlayer) return true;
      setMapMode(ST, ST.editMode ? "browse" : "edit");
      refresh();
      return true;
    case "toggle-neighborhood":
      ST.localOnly = !ST.localOnly;
      ST.frameNext = ST.localOnly ? "local" : "all";
      refresh();
      return true;
    case "frame-route":
      ST.frameNext = "route";
      refresh();
      return true;
    case "guide-dossier":
      ST.dossier = !ST.dossier;
      refresh();
      return true;
    case "reset-guide":
      ST.searchQuery = "";
      ST.overviewFilter = "all";
      refresh();
      return true;
    case "change-waypoint":
      if (!ST.pathMode) return true;
      ST.pathPicking = el.dataset.val === "from" ? "from" : "to";
      ST.searchQuery = "";
      ST.overviewFilter = "all";
      refresh();
      return true;
    case "pick-waypoint":
      if (ST.pathMode && view().nodes.some(n => n.id === el.dataset.id)) {
        pickWaypoint(ST, el.dataset.id);
        refresh();
      }
      return true;
    case "swap-waypoints":
      if (ST.pathMode && ST.pathFrom && ST.pathTo) {
        [ST.pathFrom,ST.pathTo] = [ST.pathTo,ST.pathFrom];
        ST.pathPicking = "";
        refresh();
      }
      return true;
    case "toggle-insp-collapse": {
      ST.inspCollapsed = !ST.inspCollapsed;
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "back-to-overview": {
      ST.sel = null;
      if (!ST.editMode) ST.frameNext = "all";
      ST.dossier = false;
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "focus-selected": {
      if (!ST.sel) return true;
      const visible = view();
      let pt = null;
      if (ST.sel.kind === "node") pt = visible.nodes.find(x => x.id === ST.sel.id);
      else if (ST.sel.kind === "zone") pt = visible.zones.find(x => x.id === ST.sel.id);
      else if (ST.sel.kind === "edge") {
        const ed = visible.edges.find(x => x.id === ST.sel.id);
        const a = ed && visible.nodes.find(x => x.id === ed.a);
        const b = ed && visible.nodes.find(x => x.id === ed.b);
        if (a && b) pt = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
      }
      if (pt) {
        if (is3DActive()) {
          const [tx, tz] = ST.cam3d.atlasToWorld(pt.x, pt.y);
          const ty = ST.sel.kind === "node"
            ? nodeWorldY(pt, W)
            : ST.sel.kind === "zone"
              ? zoneWorldY(pt, visible.nodes, W)
              : (Number.isFinite(pt.z) ? pt.z : 0);
          moveCamera({ tx, ty, tz, dist: Math.min(ST.cam3d.dist, 920) }, 380);
          CTRL_HOOKS.startLoop?.();
        } else if (ST.cam2d) {
          ST.cam2d.x = pt.x; ST.cam2d.y = pt.y;
          ST.cam2d.zoom = Math.max(.72, ST.cam2d.zoom);
          CTRL_HOOKS.drawFrame?.();
        }
      }
      return true;
    }
    case "quick-place-node": {
      if (!isGM || ST.asPlayer) return true;
      ST.editMode = true;
      ST.tool = "node";
      ST.pathMode = false;
      ST.corridorFrom = null;
      ST.nodeKind = WEBWAY_NODE_KINDS[el.dataset.val] ? el.dataset.val : "webwayGate";
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "set-node-owner": {
      ST.nodeOwner = el.value && WEBWAY_OWNERS[el.value] ? el.value : "";
      return true;
    }
    case "toggle-node-autolink": {
      ST.nodeAutoLink = Boolean(el.checked);
      return true;
    }
    case "toggle-new-revealed": {
      ST.newRevealed = Boolean(el.checked);
      return true;
    }
    case "start-corridor-from": {
      if (!isGM || ST.asPlayer) return true;
      const nid = el?.dataset?.id || (ST.sel?.kind === "node" ? ST.sel.id : "");
      if (!nid) return true;
      ST.editMode = true;
      ST.tool = "corridor";
      ST.pathMode = false;
      ST.corridorFrom = nid;
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "cancel-corridor": {
      ST.corridorFrom = null;
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "set-corridor-bend": {
      ST.corridorBend = Math.max(-140, Math.min(140, Math.round(Number(el.value) || 0)));
      return true;
    }
    case "toggle-corridor-chain": {
      ST.corridorChain = Boolean(el.checked);
      return true;
    }
    case "set-zone-rot": {
      ST.zoneRot = Number(el.dataset.val) || 0;
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "toggle-zone-reveal": {
      ST.zoneReveal = Boolean(el.checked);
      return true;
    }
    case "set-overview-filter": {
      ST.overviewFilter = el.dataset.val || "all";
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "clear-search": {
      ST.searchQuery = "";
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "duplicate-node": {
      if (!isGM) return true;
      const nid = el?.dataset?.id || (ST.sel?.kind === "node" ? ST.sel.id : "");
      const cloned = duplicateWebwayNode(W, nid);
      if (cloned) {
        ST.sel = { kind: "node", id: cloned.id };
        await persistWebway(W);
        ui.notifications?.info(`Создана копия узла «${cloned.name}».`);
      }
      return true;
    }
    case "quick-toggle-fog": {
      if (!isGM || !ST.sel) return true;
      const list = ST.sel.kind === "node" ? W.nodes : (ST.sel.kind === "edge" ? W.edges : W.zones);
      const item = list.find(x => x.id === ST.sel.id);
      if (item) {
        const nextVis = item.gmOnly ? true : !item.revealed;
        item.revealed = nextVis;
        if (nextVis) item.gmOnly = false;
        else if (ST.sel.kind === "node" && item.deadEnd) item.deadEndRevealed = false;
        await persistWebway(W);
      }
      return true;
    }
    case "quick-set-stability": {
      if (!isGM || !ST.sel || !WEBWAY_STABILITY[el.dataset.val]) return true;
      const list = ST.sel.kind === "node" ? W.nodes : (ST.sel.kind === "edge" ? W.edges : null);
      const item = list?.find(x => x.id === ST.sel.id);
      if (item && item.stability !== el.dataset.val) {
        item.stability = el.dataset.val;
        await persistWebway(W);
      }
      return true;
    }
    case "route-from-node": {
      const id = el?.dataset?.id || ST.sel?.id;
      if (view().nodes.some(n => n.id === id && !n._maskedDeadEnd)) {
        setMapMode(ST, "route", id);
        refresh();
      }
      return true;
    }
    case "reveal-dead-ends": {
      if (!isGM) return true;
      let cnt = 0;
      for (const n of W.nodes) {
        if (n.deadEnd && !n.deadEndRevealed) { n.deadEndRevealed = true; cnt++; }
      }
      await persistWebway(W);
      ui.notifications?.info(cnt ? `Раскрыто тупиков для игроков: ${cnt}.` : "Все тупики уже раскрыты.");
      return true;
    }
    case "relax-layout": {
      if (!isGM) return true;
      const moved = relaxWebwayLayout(W);
      await persistWebway(W);
      ui.notifications?.info(moved ? `Узлы Паутины бережно раздвинуты (${moved}).` : "Узлы уже расположены свободно.");
      return true;
    }
    case "distribute-sphere": {
      if (!isGM) return true;
      const cnt = distributeWebwayInSphere(W);
      ST.cam3dFitted = false;
      ST.cam2d = null;
      await persistWebway(W);
      ui.notifications?.info(cnt ? `Узлы распределены по всему 3D-шару (${cnt}).` : "Нет узлов для распределения.");
      return true;
    }
    case "set-canvas-size": {
      if (!isGM) return true;
      const nextW = Math.max(1600, Math.min(6000, Number(el.dataset.w) || 2400));
      const nextH = Math.max(1000, Math.min(4000, Number(el.dataset.h) || 1500));
      if (nextW === W.width && nextH === W.height) return true;
      const dx = Math.round((nextW - (W.width || 2400)) * 0.5);
      const dy = Math.round((nextH - (W.height || 1500)) * 0.5);
      W.width = nextW;
      W.height = nextH;
      for (const n of W.nodes) {
        n.x = Math.max(90, Math.min(nextW - 90, n.x + dx));
        n.y = Math.max(90, Math.min(nextH - 90, n.y + dy));
      }
      for (const z of W.zones) {
        z.x = Math.max(90, Math.min(nextW - 90, z.x + dx));
        z.y = Math.max(90, Math.min(nextH - 90, z.y + dy));
      }
      ST.cam3dFitted = false;
      ST.cam2d = null;
      await persistWebway(W);
      ui.notifications?.info(`Поле Паутины изменено на ${nextW}×${nextH}.`);
      return true;
    }
    case "cam-preset": {
      if (!is3DActive()) return true;
      const preset = el.dataset.val || "overview";
      ST.camPreset = preset;
      if (preset === "cinematic") {
        const fit = computeWebwayFit3D(W, { pitch: 12 * DEG, yaw: -26 * DEG });
        moveCamera({ ...fit, dist: Math.max(ST.cam3d.minDist, fit.dist * 0.62) }, 520);
      } else if (preset === "top") {
        const fit = computeWebwayFit3D(W, { pitch: 84 * DEG, yaw: 0 });
        moveCamera(fit, 460);
      } else {
        const fit = computeWebwayFit3D(W);
        moveCamera(fit, 480);
      }
      syncStageCtlButtons(host);
      CTRL_HOOKS.startLoop?.();
      return true;
    }
    case "cam-tilt": {
      if (!is3DActive()) return true;
      const isFlat = ST.cam3d.pitch > 82 * DEG;
      if (isFlat) {
        ST.camPreset = "overview";
        moveCamera({ pitch: ST.savedPitch || 52 * DEG, yaw: -16 * DEG }, 420);
      } else {
        ST.savedPitch = ST.cam3d.pitch;
        ST.camPreset = "top";
        moveCamera({ pitch: MAX_PITCH, yaw: 0 }, 420);
      }
      syncStageCtlButtons(host);
      CTRL_HOOKS.startLoop?.();
      return true;
    }
    case "cam-pause": {
      ST.paused = !ST.paused;
      syncStageCtlButtons(host);
      return true;
    }
    case "export-png": {
      exportWebwayPng(host);
      return true;
    }
    case "toggle-engine": {
      if (!ST.mode3d && !ST.gl?.ok) {
        ui.notifications?.warn("WebGL2 недоступен в этом браузере — используется 2D-режим.");
        return true;
      }
      ST.mode3d = !ST.mode3d;
      ST.frameNext = ST.pathResult ? "route" : "all";
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "fit": {
      if (ST.localOnly) {
        ST.localOnly = false;
        ST.frameNext = "all";
        refresh();
        return true;
      }
      if (is3DActive()) {
        const fit = computeWebwayFit3D(W, { pitch: ST.cam3d.pitch, yaw: ST.cam3d.yaw });
        moveCamera(fit, 420);
        CTRL_HOOKS.startLoop?.();
      } else {
        const stage = host.querySelector(".ww-stage");
        const rect = stage?.getBoundingClientRect();
        ST.cam2d = fitWebwayCamera({ ...W, nodes: view().nodes }, rect?.width || 900, rect?.height || 600);
        CTRL_HOOKS.drawFrame?.();
      }
      return true;
    }
    case "zoom": {
      const f = Number(el.dataset.val) || 1;
      if (is3DActive()) {
        const nextDist = Math.max(ST.cam3d.minDist, Math.min(ST.cam3d.maxDist, ST.cam3d.dist / f));
        moveCamera({ dist: nextDist }, 220);
        CTRL_HOOKS.startLoop?.();
      } else if (ST.cam2d) {
        ST.cam2d.zoom = Math.max(0.22, Math.min(2.6, ST.cam2d.zoom * f));
        CTRL_HOOKS.drawFrame?.();
      }
      return true;
    }
    case "select-item": {
      const {kind,id} = el.dataset;
      const visible = view();
      const items = kind === "node" ? visible.nodes : kind === "edge" ? visible.edges : visible.zones;
      if (!items.some(n => n.id === id)) return true;
      ST.sel = {kind,id};
      if (ST.localOnly && kind === "node") {
        ST.frameNext = "local";
        refresh();
        return true;
      }
      ST.dossier = false;
      ST.inspCollapsed = false;
      refresh();
      return handleWebwayViewAction("focus-selected",el,host,W,isGM);
    }
    case "toggle-path-mode": {
      const start = ST.sel?.kind === "node" && view().nodes.find(n=>n.id===ST.sel.id && !n._maskedDeadEnd);
      if (ST.pathMode) setMapMode(ST,"browse");
      else setMapMode(ST,"route",start?.id);
      refresh();
      return true;
    }
    case "set-path-width": {
      if (ST.pathFrom && ST.pathTo) ST.frameNext = "route";
      ST.pathWidth = CORRIDOR_WIDTHS[el.dataset.val] ? el.dataset.val : "narrow";
      if (ST.pathFrom && ST.pathTo) {
        ST.pathResult = findWebwayPath(W, ST.pathFrom, ST.pathTo, {
          minWidth: ST.pathWidth, isGM, asPlayer: ST.asPlayer
        });
      }
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "clear-path":
      setMapMode(ST,"route");
      refresh();
      return true;
    case "set-node-kind":
      ST.nodeKind = WEBWAY_NODE_KINDS[el.dataset.val] ? el.dataset.val : "webwayGate";
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    case "set-node-layer":
      ST.nodeLayer = ["auto", "upper", "mid", "lower"].includes(el.dataset.val) ? el.dataset.val : "auto";
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    case "set-stability":
      ST.stability = WEBWAY_STABILITY[el.dataset.val] ? el.dataset.val : "stable";
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    case "set-corridor-width":
      ST.corridorWidth = CORRIDOR_WIDTHS[el.dataset.val] ? el.dataset.val : "medium";
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    case "set-zone-kind":
      ST.zoneKind = WEBWAY_ZONE_KINDS[el.dataset.val] ? el.dataset.val : "breached";
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    case "toggle-nexus-brush":
      ST.corridorNexus = Boolean(el.checked);
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    case "toggle-as-player": {
      if (!isGM) return true;
      const nextOn = setPlayerViewMode(!D.asPlayer);
      ST.asPlayer = nextOn;
      if (ST.level===2 && ST.dioramaKey==="commorragh") {
        ST.dioramaEditMode = !nextOn && !ST.inspCollapsed;
        ST.dioramaTool = "select";
        ST.city.builder = false;
        ST.city.access = "";
        ST.city.user = "";
        ST.city.tab = "atlas";
        ST.city.realm = "";
      }
      ST.corridorFrom = null;
      ST.dioramaLinkFrom = "";
      if (nextOn) {
        const pv = projectWebwayView(W, { isGM, asPlayer: true });
        if (ST.sel?.kind === "node" && !pv.nodes.some(n => n.id === ST.sel.id)) ST.sel = null;
        else if (ST.sel?.kind === "edge" && !pv.edges.some(e => e.id === ST.sel.id)) ST.sel = null;
        else if (ST.sel?.kind === "zone" && !pv.zones.some(z => z.id === ST.sel.id)) ST.sel = null;
        if (ST.dioramaSelId && ST.dioramaData?.nodes?.find(n => n.id === ST.dioramaSelId)?.gmOnly) {
          ST.dioramaSelId = "";
        }
      }
      if (ST.pathFrom && ST.pathTo) {
        ST.pathResult = findWebwayPath(W, ST.pathFrom, ST.pathTo, {
          minWidth: ST.pathWidth, isGM, asPlayer: ST.asPlayer
        });
      }
      CB.refresh();
      return true;
    }
    case "toggle-enabled":
      if (!isGM) return true;
      W.enabled = W.enabled === false;
      await persistWebway(W);
      ui.notifications?.info(W.enabled ? "Подвкладка «Паутина» открыта для игроков." : "Подвкладка «Паутина» скрыта от игроков.");
      return true;
    case "undo": {
      if (!isGM || !ST.undo.length) return true;
      const prev = JSON.parse(ST.undo.pop());
      ST.redo.push(JSON.stringify(W));
      if (!await persistWebway(prev, { recordUndo: false })) {
        ST.redo.pop();
        ST.undo.push(JSON.stringify(prev));
        CTRL_HOOKS.renderChromeAndCanvas?.(ST.host, ST.ctx);
      }
      return true;
    }
    case "redo": {
      if (!isGM || !ST.redo.length) return true;
      const next = JSON.parse(ST.redo.pop());
      ST.undo.push(JSON.stringify(W));
      if (!await persistWebway(next, { recordUndo: false })) {
        ST.undo.pop();
        ST.redo.push(JSON.stringify(next));
        CTRL_HOOKS.renderChromeAndCanvas?.(ST.host, ST.ctx);
      }
      return true;
    }
    default:
      return false;
  }
}
