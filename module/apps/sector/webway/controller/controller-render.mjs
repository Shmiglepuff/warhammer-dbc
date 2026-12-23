// module/apps/sector/webway/controller/controller-render.mjs
// Цикл отрисовки 3D/2D Паутины и Уровня 2 (3D-диорамы), синхронизация DOM-хрома и публичные хуки камеры.

import { captureScroll } from "../../../../helpers/scroll-keeper.mjs";
import { stopSound, updateSound } from "../commorragh/soundscape.mjs";
import { stopTactics } from "../workshop/tactics.mjs";
import { library, elevationChart } from "../workshop/panel.mjs";
import { cityRail, cityInspector, cityTop } from "../commorragh/panel.mjs";
import { D, activeAtlasId } from "../../state-storage.mjs";
import { findWebwayPath } from "../webway-model.mjs";
import { renderWebwayCanvas, fitWebwayCamera } from "../webway-canvas.mjs";
import { renderWebwayOverlay2D } from "../webway-overlay2d.mjs";
import { renderDioramaOverlay2D } from "../webway-diorama-webgl.mjs";
import {
  renderWebwayTopbar, renderWebwayRail, renderWebwayInspector, renderOverviewListsHtml, renderRouteSteps,
  renderWebwayEmptyOverlay,
  renderDioramaTopbar, renderDioramaRail, renderDioramaStrataRail, renderDioramaInspector
} from "../webway-inspector.mjs";
import {
  ST, isAnimOff, currentWebway, getProjectedView, getCachedPathSets,
  invalidateWebwayCache, is3DActive, computeIntelHighlight, measureStage, configureCam3D
} from "./controller-state.mjs";
import {
  stageHintText, activeDioramaBannerHtml, activeModeBannerHtml,
  syncStageCtlButtons, ensureScaffold
} from "./controller-hud.mjs";
import { closeDioramaView, mountDiorama, syncActiveDioramaFromWebway } from "./controller-diorama.mjs";

import { travel } from "../workshop/navigation.mjs";
import { followSection } from "../workshop/walking.mjs";

export function drawFrame(overrideW = null) {
  const host = ST.host;
  if (!host) return;
  const stage = host.querySelector(".ww-stage");
  if (!stage) return;
  const { vw, vh } = measureStage(stage);
  if (vw < 20 || vh < 20) return;

  if (ST.level === 2) {
    if (!ST.diorama?.ok || !ST.dioramaData) return;
    const isGM2 = Boolean(game.user?.isGM);
    const canEdit2 = Boolean(isGM2 && !ST.asPlayer && ST.dioramaEditMode);
    ST.dioramaCam.resize(vw, vh);
    if(ST.city?.workshop)followSection(ST);
    if (ST.dioramaKey === "commorragh") updateSound(ST);
    ST.diorama.render(ST.dioramaCam, {
      stageW: vw,
      stageH: vh,
      plan: ST.city?.plan, path: ST.city?.path, workshop: ST.city?.workshop, workshopDragging:Boolean(ST.drag?.moved),
      timeSec: ST.timeSec,
      dysjunction: ST.dioramaDysjCur,
      visibleStrata: ST.dioramaStrata,
      selectedId: ST.dioramaSelId,
      showTerritories: ST.dioramaShowTerritories
    });
    const workshop=ST.city?.workshop;
    if(workshop?.stats){
      const now=performance.now(),batch=ST.diorama._kitBatch;
      const stats=workshop.cost??={time:now,count:0,fps:0};
      stats.count++;
      if(now-stats.time>500){
        stats.fps=Math.round(1000*stats.count/(now-stats.time));stats.count=0;stats.time=now;
      }
      stats.drawn=ST.diorama._nodeEntries?.reduce((s,e)=>s+(!e.culled?1:0),0)||0;
      stats.buffer=Math.round((batch?.detailBytes||0)/104857.6)/10;
    }
    const ov = host.querySelector(".ww-ov2d");
    ST.dioramaLabelBoxes = renderDioramaOverlay2D(ov, ST.dioramaCam, ST.dioramaData, {
      stageW: vw,
      stageH: vh,
      plan: ST.city?.plan, path: ST.city?.path, workshop: ST.city?.workshop, workshopDragging:Boolean(ST.drag?.moved),
      showLabels: ST.dioramaShowLabels,
      gallery: ST.inspCollapsed,
      showHidden: Boolean(isGM2 && !ST.asPlayer),
      showTerritories: ST.dioramaShowTerritories,
      visibleStrata: ST.dioramaStrata,
      selectedId: ST.dioramaSelId,
      hoveredId: ST.dioramaHovId,
      tool: canEdit2 ? ST.dioramaTool : "select",
      ghost: canEdit2 && (ST.dioramaTool === "place" || ST.dioramaTool === "stamp") ? ST.dioramaGhost : null,
      linkFrom: canEdit2 && ST.dioramaTool === "link" ? ST.dioramaLinkFrom : "",
      linkType: ST.dioramaLinkType,
      cursorSx: ST.cursorSx,
      cursorSy: ST.cursorSy,
      draggingId: ST.drag?.mode === "dio-drag-node" && ST.drag.moved ? ST.drag.id : "",
      dataRev: ST.dataRev,
      timeSec: ST.timeSec,
      forceOverlay: ST.dirtyFrame || Boolean(ST.dioramaGhost) || Boolean(ST.drag)
    });
    ST.dirtyFrame = false;
    return;
  }

  const isGM = Boolean(game.user?.isGM);
  const effOverride = overrideW || ST.livePreviewW;
  const isOverride = Boolean(effOverride);
  const W = effOverride || currentWebway();
  const view = getProjectedView(W, isGM, ST.asPlayer, isOverride);
  const use3d = is3DActive();
  stage.classList.toggle("is-3d", use3d);

  const intelHighlight = computeIntelHighlight(W, isGM);
  const { pathNodeSet, pathEdgeSet } = getCachedPathSets();
  const selKey = ST.sel ? `${ST.sel.kind}:${ST.sel.id}` : "";
  const hovKey = ST.hover ? `${ST.hover.kind}:${ST.hover.id}` : "";
  const pathKey = ST.pathResult ? `${ST.pathFrom}|${ST.pathTo}|${ST.pathWidth}|${ST.pathResult.hops}` : "";
  const intelKey = intelHighlight ? `${ST.sel?.id || ""}:${intelHighlight.edgeIds.size}` : "";
  const layerKey = `${ST.layers.arterial ? 1 : 0}${ST.layers.secondary ? 1 : 0}${ST.layers.breached ? 1 : 0}${ST.layers.rings ? 1 : 0}${ST.layers.strata ? 1 : 0}${ST.layers.labels ? 1 : 0}`;
  const toolKey = `${ST.tool}:${ST.nodeKind}:${ST.stability}:${ST.zoneKind}:${ST.corridorNexus ? 1 : 0}:${ST.editMode ? 1 : 0}`;
  const baseKey = isOverride ? "" : `${ST.dataRev}|${isGM ? 1 : 0}|${ST.asPlayer ? 1 : 0}|${layerKey}`;
  const geomKey = baseKey ? `${baseKey}|${pathKey}|${intelKey}` : "";
  const ovKey = baseKey ? `${baseKey}|${toolKey}|${selKey}|${hovKey}|${ST.corridorFrom || ""}|${pathKey}|${intelKey}` : "";

  const renderState = {
    sel: ST.sel,
    hover: ST.hover,
    layers: ST.layers,
    tool: (isGM && !ST.asPlayer) ? ST.tool : "select",
    nodeKind: ST.nodeKind,
    stability: ST.stability,
    corridorNexus: ST.corridorNexus,
    zoneKind: ST.zoneKind,
    zoneRot: ST.zoneRot,
    corridorFrom: ST.corridorFrom,
    cursor: ST.cursor,
    cursorSx: ST.cursorSx,
    cursorSy: ST.cursorSy,
    ghost3d: (isGM && !ST.asPlayer && ST.tool === "node") ? ST.ghost3d : null,
    dragMode: ST.drag?.moved ? (ST.drag.mode || "") : "",
    dragTargetId: ST.drag?.id || "",
    draftZone: ST.draftZone,
    pathResult: ST.pathResult,
    pathNodeSet,
    pathEdgeSet,
    intelHighlight,
    showHidden: Boolean(isGM && !ST.asPlayer),
    timeSec: ST.timeSec,
    stageW: vw,
    stageH: vh,
    plumbKey: baseKey,
    hudHeight: ST.hudHeight,
    geomKey,
    ovKey,
    forceOverlay: isOverride || ST.dirtyFrame || Boolean(ST.ghost3d) || Boolean(ST.drag)
  };

  if (use3d) {
    configureCam3D(W, stage);
    const ok = ST.gl.render(ST.cam3d, W, view, renderState);
    if (ok) {
      const ov = host.querySelector(".ww-ov2d");
      ST.webwayLabelBoxes = renderWebwayOverlay2D(ov, ST.cam3d, W, view, renderState) || [];
      ST.dirtyFrame = false;
      return;
    }
    ST.mode3d = false;
    stage.classList.remove("is-3d");
  }

  const canvas2d = host.querySelector(".ww-canvas");
  if (!canvas2d) return;
  if (!ST.cam2d) ST.cam2d = fitWebwayCamera(W, vw, vh);
  ST.webwayLabelBoxes = renderWebwayCanvas(canvas2d, W, view, { ...renderState, cam: ST.cam2d }) || [];
  ST.dirtyFrame = false;
}

export function startLoop() {
  if (!ST.visWired && typeof document !== "undefined") {
    ST.visWired = true;
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && D.open && D.tab === "webway" && ST.host && !ST.raf) {
        ST.dirtyFrame = true;
        startLoop();
      }
    });
  }
  if (typeof document !== "undefined" && document.hidden) return;
  if (ST.raf) return;
  if (isAnimOff()) {
    if (ST.level===2) {
      ST.dioramaCam.zoomToDistance(ST.dioramaCam.targetDist);
      if(ST.city?.workshop)travel(ST,0);
      ST.dioramaCam.updateMatrices();
      ST.dioramaDysjCur=ST.dioramaDysjunction?1:0;
    }
    drawFrame(); return;
  }
  ST.lastTick = performance.now();
  const tick = now => {
    if (!D.open || D.tab !== "webway" || (typeof document !== "undefined" && document.hidden)) {
      ST.raf = 0;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - ST.lastTick) / 1000));
    if (ST.level === 2) {
      const targetDysj = ST.dioramaDysjunction ? 1 : 0;
      const dysjDiff = Math.abs(targetDysj - ST.dioramaDysjCur);
      const camActive = Boolean(
        ST.dioramaCam.fly || ST.dioramaCam.autoRotate || ST.drag || ST.dirtyFrame || ST.city?.workshop?.held?.size
        || Math.abs(ST.dioramaCam.targetDist - ST.dioramaCam.dist) > 0.05
        || dysjDiff > 0.004 || ST.diorama?.glb?._texUploadQueue?.length
      );
      if (!camActive && (now - ST.lastDrawAt) < 33) {
        ST.raf = requestAnimationFrame(tick);
        return;
      }
      ST.lastTick = now;
      if (dysjDiff > 0.002) {
        ST.dioramaDysjCur += (targetDysj - ST.dioramaDysjCur) * (1 - Math.exp(-3.5 * dt));
      } else {
        ST.dioramaDysjCur = targetDysj;
      }
      ST.dioramaCam.step(dt);
      if(ST.city?.workshop)travel(ST,dt);
      if (!ST.paused) ST.timeSec += dt;
      drawFrame();
      ST.lastDrawAt = now;
    } else {
      const c3 = ST.cam3d;
      const active3d = is3DActive();
      const camActive = Boolean(
        ST.dirtyFrame || ST.drag
        || (active3d && (c3.fly || Math.hypot(c3.vx, c3.vz) > 0.8
          || Math.abs(c3.targetDist - c3.dist) > 0.45 || Math.abs(c3.zoomVel) > 1e-4
          || Math.abs(c3.yawVel) > 1e-4 || Math.abs(c3.pitchVel) > 1e-4
          || ST.gl?.glb?._texUploadQueue?.length))
      );
      if (!camActive && !ST.paused && (now - ST.lastDrawAt) < 33) {
        ST.raf = requestAnimationFrame(tick);
        return;
      }
      ST.lastTick = now;
      const camMoved = active3d ? c3.step(now, dt) : false;
      if (!ST.paused) ST.timeSec += dt;
      if (!ST.paused || camMoved || ST.dirtyFrame || ST.drag) {
        drawFrame(ST.drag?.snapshot || null);
        ST.lastDrawAt = now;
      }
    }
    ST.raf = requestAnimationFrame(tick);
  };
  ST.raf = requestAnimationFrame(tick);
}

export function stopWebwayLoop() {
  stopTactics(ST.city?.workshop);
  stopSound();
  if (ST.raf) {
    cancelAnimationFrame(ST.raf);
    ST.raf = 0;
  }
}

export function renderChromeAndCanvas(host, ctx) {
  ST.renderEpoch += 1;
  const isGM = Boolean(game.user?.isGM);
  ST.asPlayer = Boolean(isGM && D.asPlayer);
  if(ST.asPlayer)stopTactics(ST.city?.workshop);
  const aid = activeAtlasId();
  if (ST.atlasId !== aid) {
    ST.atlasId = aid;
    ST.livePreviewW = null;
    ST.cam2d = null;
    ST.cam3dFitted = false;
    ST.camCfgKey = "";
    ST.sel = null;
    ST.hover = null;
    ST.corridorFrom = null;
    ST.pathFrom = null;
    ST.pathTo = null;
    ST.pathResult = null;
    ST.undo = [];
    ST.redo = [];
    closeDioramaView({releaseContext: host.dataset.wwHydrated !== "1"});
    invalidateWebwayCache();
  }

  ensureScaffold(host);
  if (ST.level === 2 && !ST.diorama && !mountDiorama(host)) closeDioramaView();
  const W = currentWebway(ctx?.A);
  const view = getProjectedView(W, isGM, ST.asPlayer);
  // При смене режима видимости, удалении узлов или перемене габарита
  // сверяем путь с текущей картой до отрисовки подписей и досье.
  if (!ST.pathMode || (ST.pathFrom && !view.nodes.some(n => n.id === ST.pathFrom))) {
    ST.pathFrom = null;
    ST.pathTo = null;
    ST.pathResult = null;
  } else if (ST.pathFrom && ST.pathTo) {
    if (!view.nodes.some(n => n.id === ST.pathTo)) ST.pathTo = null;
    ST.pathResult = ST.pathTo ? findWebwayPath(W, ST.pathFrom, ST.pathTo, {
      minWidth: ST.pathWidth, isGM, asPlayer: ST.asPlayer
    }) : null;
  }
  if (ST.asPlayer && ST.sel) {
    if (ST.sel.kind === "node" && !view.nodes.some(n => n.id === ST.sel.id)) ST.sel = null;
    else if (ST.sel.kind === "edge" && !view.edges.some(e => e.id === ST.sel.id)) ST.sel = null;
    else if (ST.sel.kind === "zone" && !view.zones.some(z => z.id === ST.sel.id)) ST.sel = null;
  }

  const isPlayerView = !isGM || ST.asPlayer;
  const isDio = ST.level === 2;
  if (isDio) {
    syncActiveDioramaFromWebway(W, isGM);
    if (ST.asPlayer && ST.dioramaSelId && !ST.dioramaData?.nodes?.some(n => n.id === ST.dioramaSelId)) {
      ST.dioramaSelId = "";
    }
  }
  const city = isDio && ST.dioramaKey === "commorragh";
  host.classList.toggle("is-commorragh",city);
  const workshop=city&&ST.city.workshop, studio=workshop?.edit&&!isPlayerView;
  if(ST.drag?.mode!=="wk-box")host.querySelector(".wk-marquee")?.remove();
  host.classList.toggle("cc-workshop",!!workshop);
  host.classList.toggle("cc-studio",!!studio);
  host.classList.toggle("cc-builder",Boolean(studio || city && !isPlayerView && ST.city.builder));
  host.classList.toggle("cc-plan",Boolean(city && ST.city.plan));
  const dioIsCustom = Boolean(isDio && ST.dioramaKey && W.dioramas && W.dioramas[ST.dioramaKey]);
  const dioEditOpen = Boolean(isDio && !isPlayerView && ST.dioramaEditMode);
  const dioEditCollapsed = Boolean(isDio && !isPlayerView && !ST.dioramaEditMode);

  host.classList.toggle("is-diorama", isDio);
  host.classList.toggle("is-player", isPlayerView);
  host.classList.toggle("is-rail-collapsed", !isDio && !isPlayerView && ST.editMode === false);
  host.classList.toggle("is-dio-rail-open", dioEditOpen);
  host.classList.toggle("is-dio-rail-collapsed", dioEditCollapsed);
  host.classList.toggle("is-insp-collapsed", Boolean(ST.inspCollapsed));

  const topSlot = host.querySelector(".ww-top-slot");
  if (topSlot) {
    topSlot.innerHTML = city ? cityTop(ST,isGM) : isDio
      ? renderDioramaTopbar({ data: ST.dioramaData, isGM, uiState: ST, undoLen: ST.undo.length, redoLen: ST.redo.length })
      : renderWebwayTopbar({ W, view, isGM, uiState: ST, undoLen: ST.undo.length, redoLen: ST.redo.length });
  }

  const railSlot = host.querySelector(".ww-rail-slot");
  if (railSlot) {
    const prevRail = host.querySelector(".ww-rail");
    const rScroll = prevRail ? prevRail.scrollTop : 0;
    const scroll=railSlot.querySelector(".wk-results")?.scrollTop||0;
    const cacheKey=studio?JSON.stringify([workshop.map.id,workshop.category,workshop.favorites,workshop.tool==="terrain"?"land":"objects"]):"";
    if(studio&&workshop.tool!=="terrain"&&railSlot.dataset.wkey===cacheKey&&railSlot.querySelector(".wk-library")){
      railSlot.querySelector(".chosen")?.classList.remove("chosen");
      if(workshop.tool==="place")railSlot.querySelector('[data-wwact="cc-w-asset"][data-id="'+CSS.escape(workshop.asset)+'"]')?.parentElement.classList.add("chosen");
    }else railSlot.innerHTML = studio ? library(workshop) : city && !ST.city.builder ? "" : isDio
      ? renderDioramaRail({ data: ST.dioramaData, isGM, uiState: ST, undoLen: ST.undo.length, redoLen: ST.redo.length, isCustom: dioIsCustom })
      : renderWebwayRail({ W, isGM, uiState: ST, undoLen: ST.undo.length, redoLen: ST.redo.length });
    if(studio&&workshop.tool==="terrain")elevationChart(railSlot,workshop);
    const sameLibrary=railSlot.dataset.wcategory===workshop?.category;
    railSlot.dataset.wkey=cacheKey;railSlot.dataset.wcategory=workshop?.category||"";
    if(studio)railSlot.querySelector(".wk-results").scrollTop=sameLibrary?scroll:0;
    const nextRail = host.querySelector(".ww-rail");
    if (nextRail) nextRail.scrollTop = rScroll;
  }

  const strataSlot = host.querySelector(".ww-strata-slot");
  if (strataSlot) {
    strataSlot.innerHTML = city ? cityRail(ST) : isDio ? renderDioramaStrataRail({ visibleStrata: ST.dioramaStrata }) : "";
  }

  const insp = host.querySelector(".ww-insp");
  if (insp) {
    if (isDio) {
      const restore = captureScroll(insp);
      insp.classList.toggle("is-collapsed", Boolean(ST.inspCollapsed));
      const previousTab = insp.querySelector(".cc-body");
      const sameTab = city && previousTab?.dataset.citytab === (workshop ? "wk-"+workshop.tab : ST.city.maps ? "maps" : ST.city.district ? "building" : ST.city.tab);
      const offset = sameTab ? previousTab.scrollTop : 0;
      const opened = sameTab ? [...previousTab.querySelectorAll("details[open]")].map(d=>d.dataset.ccSection) : [];
      insp.innerHTML = city ? cityInspector(ST,isGM,W) : renderDioramaInspector({
        data: ST.dioramaData, selectedId: ST.dioramaSelId,
        isGM, asPlayer: ST.asPlayer, uiState: ST, isCustom: dioIsCustom
      });
      restore?.();
      if (sameTab) {
        const body = insp.querySelector(".cc-body");
        if (body) {
          for (const item of body.querySelectorAll("details")) item.open = opened.includes(item.dataset.ccSection);
          body.scrollTop = offset;
        }
      }
    } else {
      const activeSearch = document.activeElement?.matches?.("#wh-sector [data-wwsearch]");
      if (!activeSearch) {
        const restore = captureScroll(insp);
        insp.classList.toggle("is-collapsed", Boolean(ST.inspCollapsed));
        insp.innerHTML = renderRouteSteps(view, ST)
          + renderWebwayInspector({ W, view, sel: ST.sel, isGM, asPlayer: ST.asPlayer, ctx, uiState: ST });
        restore?.();
      } else {
        const resBox = insp.querySelector(".ww-overview-results");
        if (resBox) {
          resBox.innerHTML = renderOverviewListsHtml({
            view,
            showAll: Boolean(isGM && !ST.asPlayer),
            filterKey: ST.overviewFilter,
            query: ST.searchQuery
          });
        }
      }
    }
  }

  const hintEl = host.querySelector(".ww-stage-hint");
  if (hintEl) hintEl.textContent = stageHintText(isGM);

  const bannerSlot = host.querySelector(".ww-banner-slot");
  if (bannerSlot) bannerSlot.innerHTML = isDio ? activeDioramaBannerHtml(ST.dioramaData, isGM, W) : activeModeBannerHtml(W, isGM, view);

  const emptySlot = host.querySelector(".ww-empty-slot");
  if (emptySlot) {
    emptySlot.innerHTML = (!isDio && !W.nodes.length)
      ? renderWebwayEmptyOverlay({ isGM, asPlayer: ST.asPlayer, tool: ST.tool })
      : "";
  }

  const isDraw = isDio
    ? (dioEditOpen && ["place", "stamp", "link", "erase"].includes(ST.dioramaTool))
    : (isGM && !ST.asPlayer && ["node", "corridor", "zone", "stability", "fog", "erase"].includes(ST.tool));
  host.querySelectorAll(".ww-ov2d, .ww-canvas").forEach(c => c.classList.toggle("is-draw", isDraw));
  if (!isDio) syncStageCtlButtons(host);

  // Сбрасываем кеш габаритов сцены при сворачивании/разворачивании панелей
  ST.stageW = 0;
  ST.stageH = 0;
  ST.stageRect = null;
  ST.camCfgKey = "";
  ST.dirtyFrame = true;
  if(!ST.city?.workshop||!isAnimOff())drawFrame();
  startLoop();
}

/** Сфокусироваться на конкретном узле Паутины (обратный переход с карты сектора). */
export function focusWebwayNode(nodeId) {
  if (!nodeId) return;
  const W = currentWebway();
  const node = W.nodes.find(n => n.id === nodeId);
  if (!node) return;
  closeDioramaView();
  ST.livePreviewW = null;
  ST.sel = { kind: "node", id: node.id };
  if (is3DActive()) {
    const [tx, tz] = ST.cam3d.atlasToWorld(node.x, node.y);
    ST.cam3d.animateTo({ tx, tz, dist: Math.min(ST.cam3d.dist, 780) }, 420);
  } else {
    ST.cam2d = { x: node.x, y: node.y, zoom: 1.05 };
  }
  ST.dirtyFrame = true;
  if (ST.host) renderChromeAndCanvas(ST.host, ST.ctx);
}

export function resizeWebwayCanvas() {
  ST.stageW = 0;
  ST.stageH = 0;
  ST.stageRect = null;
  ST.camCfgKey = "";
  ST.dirtyFrame = true;
  drawFrame();
}
