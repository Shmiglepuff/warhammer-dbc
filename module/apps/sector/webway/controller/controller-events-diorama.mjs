// module/apps/sector/webway/controller/controller-events-diorama.mjs
// Интерактивная обработка указателя и колеса мыши на 3D-сцене Уровня 2 (диорама узла / Комморрага).

import {
  COMMORRAGH_STRATA_MAP, COMMORRAGH_ARCHETYPE_META, COMMORRAGH_FACTIONS,
  COMMORRAGH_LINK_TYPES, DIORAMA_ARCHETYPE_LABELS, DIORAMA_GLB_PRESETS,
  makeDioramaId
} from "../webway-diorama-data.mjs";
import { DIORAMA_DISTRICT_STAMPS, stampDioramaCluster } from "../webway-diorama-generator.mjs";
import { hitTestDiorama } from "../webway-diorama-webgl.mjs";
import { ST, CTRL_HOOKS, getStageRectCached } from "./controller-state.mjs";
import {
  editableDiorama, persistDiorama, findNearestDioramaNode,
  exitDiorama, selectDioramaNode, commitDioramaLink
} from "./controller-diorama.mjs";
import { edgeGesture,zoomPoint } from "../workshop/navigation.mjs";
import { workshopBounds } from "../workshop/viewport.mjs";
import { cityBounds } from "../diorama/commorragh-assets.mjs";
import { hasDistrict } from "../commorragh/district.mjs";
import { down, move, up } from "../workshop/session.mjs";
import { drawFrame, startLoop, renderChromeAndCanvas } from "./controller-render.mjs";

function navigateWheel(ev,host,dy,now){
  const u=ST.city,c=ST.dioramaCam,data=ST.dioramaData;
  if(!u||ST.dioramaKey!=="commorragh"||!data)return;
  if(u.entering||now<(u.wheelLock||0))return true;
  if(ST.drag?.mode==="wk-land")return true;
  if(ST.drag||ST.transitioning||ST.dioramaTool!=="select"&&!u.district)return;
  const w=u.workshop;
  const rect=getStageRectCached(host.querySelector(".ww-stage"),true);
  const x=ev.clientX-rect.left,y=ev.clientY-rect.top;
  function go(action,id=""){
    u.entering=true;u.wheelLock=now+800;
    Promise.resolve(CTRL_HOOKS.handleWebwayAction?.(action,{dataset:{id}},host))
      .finally(()=>{u.entering=false;});
    return true;
  }
  if(dy>=0){
    u.preZoom=null;u.zoomId="";
    if(w){
      const size=Math.max(w.map.width,w.map.depth);
      const edge=Math.min(c.maxDist*.92,size*Math.max(2.1,1.8*c.vh/c.vw));
      if(c.targetDist>=edge){
        if(edgeGesture(u,"out",dy,now))go("cc-w-back");
        return true;
      }
    }
    u.edgeWheel=null;
    return;
  }
  if(w){
    const p=zoomPoint(c,data,x,y);
    const door=p?.object?.targetMapId?p.object:null;
    if(door&&!w.preview&&(!w.edit||w.tool==="select")&&
       c.targetDist<=Math.max(4,workshopBounds(door).radius*2.7)){
      if(edgeGesture(u,"door/"+door.id,dy,now))go("cc-w-follow",door.id);
      return true;
    }
    u.edgeWheel=null;
    return p;
  }
  if(u.district){
    if(c.targetDist<=c.minDist*1.08){
      if(edgeGesture(u,u.district,dy,now))go("cc-w-enter");
      return true;
    }
    return;
  }
  const id=hitTestDiorama(x,y,c,data,ST.dioramaLabelBoxes,ST.dioramaStrata);
  let n=id&&data.nodes.find(v=>v.id===id);
  if(!n){
    let best=108;
    for(const v of data.nodes){
      if(!ST.dioramaStrata.has(v.stratum)||!hasDistrict(v))continue;
      const p=c.projectWorld(v.x,cityBounds(v)?.center??v.y,v.z);
      const d=Math.hypot(p.x-x,p.y-y);
      if(p.visible&&d<best){best=d;n=v;}
    }
  }
  if(!hasDistrict(n)){u.edgeWheel=null;return;}
  if(n.id!==u.zoomId){u.zoomId=n.id;u.preZoom=c.pose();}
  const b=cityBounds(n);
  const edge=Math.max(c.minDist*1.06,Math.min(28,(b?.radius||3)*2.1));
  if(c.targetDist<=edge){
    if(edgeGesture(u,n.id,dy,now))go("cc-descend",n.id);
    return true;
  }
  u.edgeWheel=null;
  return {x:n.x,y:b?.center??n.y,z:n.z};
}

export function handleDioramaWheel(ev, host) {
  let dy = Number(ev.deltaY) || 0;
  if (ev.deltaMode === 1) dy *= 28;
  else if (ev.deltaMode === 2) dy *= 160;
  const now = performance.now();
  const anchor=navigateWheel(ev,host,dy,now);
  if(anchor===true)return;
  if (dy > 0 && ST.dioramaCam.dist >= ST.dioramaCam.maxDist * 0.92) {
    if (now - ST.dioZoomOutAt > 900) ST.dioZoomOutAcc = 0;
    ST.dioZoomOutAt = now;
    ST.dioZoomOutAcc += Math.min(180, dy);
    if (ST.dioZoomOutAcc >= 240 && !ST.transitioning) {
      ST.dioZoomOutAcc = 0;
      if (ST.city?.district) CTRL_HOOKS.handleWebwayAction?.("cc-city", {dataset:{}}, host);
      else exitDiorama(host);
      return;
    }
  } else if (dy < 0) {
    ST.dioZoomOutAcc = 0;
  }
  ST.dioramaCam.impulseZoom(ev.deltaY, ev.deltaMode, anchor);
  ST.dirtyFrame = true;
  startLoop();
}

export function handleDioramaContextMenu(host) {
  if(ST.city?.workshop){
    if(!ST.lastRightDragged)CTRL_HOOKS.handleWebwayAction?.("cc-w-tool",{dataset:{id:"select"}},host);
    return;
  }
  if (ST.dioramaLinkFrom) {
    ST.dioramaLinkFrom = "";
    renderChromeAndCanvas(host, ST.ctx);
  } else if (ST.dioramaTool !== "select" && game.user?.isGM && !ST.asPlayer) {
    ST.dioramaTool = "select";
    ST.dioramaGhost = null;
    renderChromeAndCanvas(host, ST.ctx);
  }
}

export async function handleDioramaPointerDown(ev, surf, stage, host, flushFocusedField) {
  if (ev.button === 0) await flushFocusedField();
  const rect = getStageRectCached(stage, true);
  const sx = ev.clientX - rect.left, sy = ev.clientY - rect.top;
  ST.cursorSx = sx;
  ST.cursorSy = sy;
  const isGM2 = Boolean(game.user?.isGM);
  const canEdit2 = Boolean(isGM2 && !ST.asPlayer && ST.dioramaEditMode);

  if(ST.city?.workshop&&down(ST,ev,surf,sx,sy))return;

  // В режиме рисования (Объект/Связь/Ластик) ПКМ вращает камеру (Shift+ПКМ — панорама), а в Выбор ПКМ панорамирует
  if (ev.button === 1 || (ev.button === 0 && ev.shiftKey)) {
    ST.lastRightDragged = false;
    ST.drag = { mode: "dio-pan", sx, sy, lastX: sx, lastY: sy, moved: false };
    surf.setPointerCapture?.(ev.pointerId);
    surf.classList.add("is-drag");
    return;
  }
  if (ev.button === 2) {
    ST.lastRightDragged = false;
    const mode = ((ST.city?.workshop&&!ST.city.plan||canEdit2&&ST.dioramaTool!=="select")&&!ev.shiftKey) ? "dio-orbit-right" : "dio-pan";
    ST.drag = { mode, sx, sy, lastX: sx, lastY: sy, moved: false, isRight: true };
    surf.setPointerCapture?.(ev.pointerId);
    surf.classList.add("is-drag");
    return;
  }
  if (ev.button !== 0) return;

  const hId = hitTestDiorama(sx, sy, ST.dioramaCam, ST.dioramaData, ST.dioramaLabelBoxes, ST.dioramaStrata);

  // Инструмент Уровня 2: Поставить новый 3D-объект
  if (canEdit2 && ST.dioramaTool === "place") {
    const { data } = editableDiorama();
    const stInfo = COMMORRAGH_STRATA_MAP[ST.dioramaPlaceStratum] || COMMORRAGH_STRATA_MAP.mid;
    const pos = ST.dioramaCam.screenToStratumPoint(sx, sy, stInfo.elevationY);
    const arch = COMMORRAGH_ARCHETYPE_META[ST.dioramaPlaceArchetype] ? ST.dioramaPlaceArchetype : "webway_gate";
    const fac = COMMORRAGH_FACTIONS[ST.dioramaPlaceFaction] ? ST.dioramaPlaceFaction : "aeldari_craft";
    const glbPreset = DIORAMA_GLB_PRESETS.find(p => p.file === (ST.dioramaPlaceGlb || ""));
    const baseName = (glbPreset && glbPreset.file ? glbPreset.label : DIORAMA_ARCHETYPE_LABELS[arch]) || "Локация";
    const usedNames = new Set(data.nodes.map(n => n.name));
    let nm = baseName, idx = 2;
    while (usedNames.has(nm)) nm = `${baseName} ${idx++}`;
    const newNode = {
      id: makeDioramaId("dn"),
      archetype: arch,
      name: nm,
      subtitle: stInfo.name,
      factionId: fac,
      stratum: stInfo.id,
      x: pos.x, y: pos.y, z: pos.z,
      rotationY: 0,
      scale: 1.15,
      inverted: arch === "inverted_spire",
      threatLevel: 3,
      ruler: COMMORRAGH_FACTIONS[fac]?.name || "",
      lore: "",
      gmOnly: Boolean(ST.dioramaPlaceGmOnly)
    };
    if (glbPreset?.file) {
      newNode.glbFile = glbPreset.file;
      newNode.glbScale = glbPreset.scale;
      newNode.glbYOff = glbPreset.yOff;
    }
    const near = ST.dioramaAutoLink ? findNearestDioramaNode(data, pos.x, pos.y, pos.z) : null;
    if (data.id === "commorragh") newNode.realm = ST.city.realm || "Сердце города";
    data.nodes.push(newNode);
    if (near) {
      const lType = COMMORRAGH_LINK_TYPES[ST.dioramaLinkType] ? ST.dioramaLinkType : "webway";
      data.links.push({
        id: makeDioramaId("dl"),
        fromId: near.id,
        toId: newNode.id,
        type: lType,
        label: COMMORRAGH_LINK_TYPES[lType].name
      });
    }
    ST.dioramaSelId = newNode.id;
    ST.dioramaStrata.add(stInfo.id);
    await persistDiorama(data);
    return;
  }

  // Инструмент Уровня 2: Поставить модульный 3D-квартал (3–4 связанных здания 1 кликом!)
  if (canEdit2 && ST.dioramaTool === "stamp") {
    const { data } = editableDiorama();
    const stInfo = COMMORRAGH_STRATA_MAP[ST.dioramaPlaceStratum] || COMMORRAGH_STRATA_MAP.mid;
    const pos = ST.dioramaCam.screenToStratumPoint(sx, sy, stInfo.elevationY);
    const stamped = stampDioramaCluster(data, {
      stampKey: ST.dioramaStampKey,
      realm: data.id === "commorragh" ? ST.city.realm || "Сердце города" : "",
      x: pos.x,
      y: pos.y,
      z: pos.z,
      stratum: stInfo.id,
      autoLink: Boolean(ST.dioramaAutoLink),
      gmOnly: Boolean(ST.dioramaPlaceGmOnly)
    });
    if (stamped.nodes.length) {
      ST.dioramaSelId = stamped.nodes[0].id;
      ST.dioramaStrata.add(stInfo.id);
      await persistDiorama(data);
      ui.notifications?.info(`Построен квартал: +${stamped.nodes.length} зд., +${stamped.links.length} связей.`);
    }
    return;
  }

  // Инструмент Уровня 2: Проложить 3D-связь (клик А→Б ИЛИ протянуть А→Б)
  if (canEdit2 && ST.dioramaTool === "link") {
    if (!hId) {
      if (ST.dioramaLinkFrom) {
        ST.dioramaLinkFrom = "";
        renderChromeAndCanvas(host, ST.ctx);
      } else {
        ST.drag = { mode: "dio-orbit-or-click", sx, sy, lastX: sx, lastY: sy, moved: false };
        surf.setPointerCapture?.(ev.pointerId);
      }
      return;
    }
    if (!ST.dioramaLinkFrom) {
      ST.dioramaLinkFrom = hId;
      ST.drag = { mode: "dio-link-drag", fromId: hId, sx, sy, moved: false };
      surf.setPointerCapture?.(ev.pointerId);
      renderChromeAndCanvas(host, ST.ctx);
      return;
    }
    if (ST.dioramaLinkFrom === hId) {
      ST.dioramaLinkFrom = "";
      renderChromeAndCanvas(host, ST.ctx);
      return;
    }
    await commitDioramaLink(ST.dioramaLinkFrom, hId, host);
    return;
  }

  // Инструмент Уровня 2: Ластик
  if (canEdit2 && ST.dioramaTool === "erase") {
    if (!hId) {
      ST.drag = { mode: "dio-orbit-or-click", sx, sy, lastX: sx, lastY: sy, moved: false };
      surf.setPointerCapture?.(ev.pointerId);
      return;
    }
    await CTRL_HOOKS.handleWebwayAction?.("diorama-del-node", { dataset: { id: hId } }, host);
    return;
  }

  // Режим Выбора Уровня 2: ЛКМ по объекту в Редакторе позволяет перетащить его в 3D (или кликом выбрать)
  if (canEdit2 && hId && ST.dioramaData) {
    const hitNode = ST.dioramaData.nodes.find(x => x.id === hId);
    if (hitNode) {
      const [px, py, pz] = ST.dioramaCam.intersectCameraPlane(sx, sy, hitNode.x, hitNode.y, hitNode.z);
      ST.drag = {
        mode: "dio-drag-node",
        id: hId,
        sx, sy,
        origX: hitNode.x, origY: hitNode.y, origZ: hitNode.z,
        ox: px - hitNode.x, oy: py - hitNode.y, oz: pz - hitNode.z,
        altY: Boolean(ev.altKey),
        moved: false
      };
      surf.setPointerCapture?.(ev.pointerId);
      return;
    }
  }

  ST.drag = { mode: "dio-orbit-or-click", sx, sy, lastX: sx, lastY: sy, moved: false };
  surf.setPointerCapture?.(ev.pointerId);
}

export function handleDioramaPointerMove(ev, surf, stage) {
  const rect = getStageRectCached(stage);
  const sx = ev.clientX - rect.left, sy = ev.clientY - rect.top;
  ST.cursorSx = sx;
  ST.cursorSy = sy;
  const isGM2 = Boolean(game.user?.isGM);
  const canEdit2 = Boolean(isGM2 && !ST.asPlayer && ST.dioramaEditMode);

  if (ST.city?.workshop&&move(ST,ev,surf,sx,sy)) {
    if(ST.dirtyFrame&&(!ST.raf||ST.paused))drawFrame();
    return;
  }
  if (ST.drag) {
    const dx = sx - (ST.drag.lastX ?? sx), dy = sy - (ST.drag.lastY ?? sy);
    ST.drag.lastX = sx; ST.drag.lastY = sy;
    if (ST.drag.mode === "dio-pan") {
      ST.dioramaCam.panByPixels(dx, dy);
      if (!ST.drag.moved && Math.hypot(sx - ST.drag.sx, sy - ST.drag.sy) > 4) {
        ST.drag.moved = true;
        if (ST.drag.isRight) ST.lastRightDragged = true;
      }
      ST.dirtyFrame = true;
      if (!ST.raf || ST.paused) drawFrame();
      return;
    }
    if (ST.drag.mode === "dio-orbit-right") {
      ST.dioramaCam.orbitByPixels(dx, dy);
      if (!ST.drag.moved && Math.hypot(sx - ST.drag.sx, sy - ST.drag.sy) > 4) {
        ST.drag.moved = true;
        if (ST.drag.isRight) ST.lastRightDragged = true;
      }
      ST.dirtyFrame = true;
      if (!ST.raf || ST.paused) drawFrame();
      return;
    }
    if (ST.drag.mode === "dio-orbit-or-click") {
      if (!ST.drag.moved && Math.hypot(sx - ST.drag.sx, sy - ST.drag.sy) > 4) {
        ST.drag.moved = true;
        surf.classList.add("is-drag");
      }
      if (ST.drag.moved) {
        ST.dioramaCam.orbitByPixels(dx, dy);
        ST.dirtyFrame = true;
        if (!ST.raf || ST.paused) drawFrame();
      }
      return;
    }
    if (ST.drag.mode === "dio-link-drag") {
      if (!ST.drag.moved && Math.hypot(sx - ST.drag.sx, sy - ST.drag.sy) > 7) {
        ST.drag.moved = true;
      }
      ST.dioramaHovId = hitTestDiorama(sx, sy, ST.dioramaCam, ST.dioramaData, ST.dioramaLabelBoxes, ST.dioramaStrata) || "";
      ST.dirtyFrame = true;
      if (!ST.raf || ST.paused) drawFrame();
      return;
    }
    if (ST.drag.mode === "dio-drag-node") {
      if (!ST.drag.moved && Math.hypot(sx - ST.drag.sx, sy - ST.drag.sy) < 6) return;
      ST.drag.moved = true;
      ST.dioramaCam.autoRotate = false;
      const liveNode = ST.dioramaData?.nodes?.find(x => x.id === ST.drag.id);
      if (liveNode) {
        if (ST.drag.altY || ev.altKey) {
          const pxPerUnit = Math.max(1.5, ST.dioramaCam.vh / (2 * ST.dioramaCam.tanHalfY * Math.max(12, ST.dioramaCam.dist)));
          liveNode.y = Math.max(-52, Math.min(52, Math.round((ST.drag.origY - (sy - ST.drag.sy) / pxPerUnit) * 10) / 10));
        } else {
          const [px, py, pz] = ST.dioramaCam.intersectCameraPlane(sx, sy, ST.drag.origX, ST.drag.origY, ST.drag.origZ);
          liveNode.x = Math.max(-92, Math.min(92, Math.round((px - ST.drag.ox) * 10) / 10));
          liveNode.y = Math.max(-52, Math.min(52, Math.round((py - ST.drag.oy) * 10) / 10));
          liveNode.z = Math.max(-92, Math.min(92, Math.round((pz - ST.drag.oz) * 10) / 10));
        }
        ST.diorama?.syncNodeTransform(liveNode.id);
        ST.dirtyFrame = true;
        if (!ST.raf || ST.paused) drawFrame();
      }
      return;
    }
  }

  // Призрачный 3D-прицел постановки объекта или модульного квартала
  if (canEdit2 && (ST.dioramaTool === "place" || ST.dioramaTool === "stamp")) {
    const stInfo = COMMORRAGH_STRATA_MAP[ST.dioramaPlaceStratum] || COMMORRAGH_STRATA_MAP.mid;
    const pos = ST.dioramaCam.screenToStratumPoint(sx, sy, stInfo.elevationY);
    const near = ST.dioramaAutoLink ? findNearestDioramaNode(ST.dioramaData, pos.x, pos.y, pos.z) : null;
    if (ST.dioramaTool === "stamp") {
      const stp = DIORAMA_DISTRICT_STAMPS.find(s => s.key === ST.dioramaStampKey) || DIORAMA_DISTRICT_STAMPS[0];
      ST.dioramaGhost = {
        x: pos.x, y: pos.y, z: pos.z,
        stratum: stInfo.id,
        label: `Квартал: ${stp?.label || "Комплекс"} (${stp?.pieces?.length || 3})`,
        color: stp?.color || "#5bf0a8",
        autoLinkId: near?.id || ""
      };
    } else {
      const facCol = COMMORRAGH_FACTIONS[ST.dioramaPlaceFaction]?.color || "#25f4c8";
      const glbP = DIORAMA_GLB_PRESETS.find(p => p.file === (ST.dioramaPlaceGlb || ""));
      ST.dioramaGhost = {
        x: pos.x, y: pos.y, z: pos.z,
        stratum: stInfo.id,
        label: (glbP?.file ? glbP.label : DIORAMA_ARCHETYPE_LABELS[ST.dioramaPlaceArchetype]) || "Объект",
        color: facCol,
        autoLinkId: near?.id || ""
      };
    }
    ST.dirtyFrame = true;
    if (!ST.raf || ST.paused) drawFrame();
    return;
  } else if (ST.dioramaGhost) {
    ST.dioramaGhost = null;
  }

  const now = performance.now();
  if (!ST.dioramaLinkFrom && now - ST.lastHoverAt < 32) return;
  ST.lastHoverAt = now;
  const hId = hitTestDiorama(sx, sy, ST.dioramaCam, ST.dioramaData, ST.dioramaLabelBoxes, ST.dioramaStrata) || "";
  if (hId !== ST.dioramaHovId || ST.dioramaLinkFrom) {
    ST.dioramaHovId = hId;
    surf.style.cursor = hId ? (canEdit2 && ST.dioramaTool === "erase" ? "not-allowed" : "pointer") : "";
    ST.dirtyFrame = true;
    if (!ST.raf || ST.paused) drawFrame();
  }
}

export async function handleDioramaPointerUp(ev, stage, host, drag) {
  if(ST.city?.workshop&&up(ST,ev,drag,getStageRectCached(stage,true),()=>renderChromeAndCanvas(host,ST.ctx)))return;
  if (drag.mode === "dio-drag-node") {
    if (drag.moved) {
      const liveNode = ST.dioramaData?.nodes?.find(x => x.id === drag.id);
      if (liveNode) {
        const { data } = editableDiorama();
        const target = data.nodes.find(x => x.id === drag.id);
        if (target) {
          target.x = liveNode.x;
          target.y = liveNode.y;
          target.z = liveNode.z;
          ST.dioramaSelId = target.id;
          await persistDiorama(data);
        }
      }
    } else {
      selectDioramaNode(drag.id, host, { fly: true });
    }
    return;
  }
  if (drag.mode === "dio-link-drag") {
    if (drag.moved) {
      const rect = getStageRectCached(stage, true);
      const sx = ev.clientX - rect.left, sy = ev.clientY - rect.top;
      const hId = hitTestDiorama(sx, sy, ST.dioramaCam, ST.dioramaData, ST.dioramaLabelBoxes, ST.dioramaStrata);
      if (hId && hId !== drag.fromId) {
        await commitDioramaLink(drag.fromId, hId, host);
      }
    }
    return;
  }
  if (drag.mode === "dio-orbit-or-click" && !drag.moved) {
    const rect = getStageRectCached(stage, true);
    const sx = ev.clientX - rect.left, sy = ev.clientY - rect.top;
    const hId = hitTestDiorama(sx, sy, ST.dioramaCam, ST.dioramaData, ST.dioramaLabelBoxes, ST.dioramaStrata);
    if (hId) selectDioramaNode(hId, host, { fly: true });
    else if (ST.dioramaSelId) {
      ST.dioramaSelId = "";
      renderChromeAndCanvas(host, ST.ctx);
    }
  }
}
