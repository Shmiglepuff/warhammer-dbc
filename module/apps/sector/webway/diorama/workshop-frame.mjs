// Keep the composited canvas when only HTML tools or the 2D overlay have
// changed. Do not retain framebuffers, stale snapshots or unprojected maps.
// Object transforms and assets invalidate the key in the owning renderer.
export function workshopFrameKey(cam,map,w,state,width,height,time){
  if(!map||w.exporting||state.workshopDragging||state.forceFrame)return "";
  const land=w.edit&&w.map?w.map:map, grid=w.edit&&w.grid;
  const brush=w.edit&&w.tool==="terrain"&&w.brushPoint;
  return JSON.stringify([
    width,height,cam.vw,cam.vh,cam.plan,...cam.viewProj,time,
    state.dysjunction,state.selectedId,state.path?.edges,state.path?.ids,
    map.quality,w.detailRange,map.cut,map.phase,map.sky,map.style,map.frozen,
    map.sunColor,map.sunAngle,map.sunPower,map.sunPulse,map.ambient,map.fog,
    map.marks,map.zones,map.hasTraffic,
    land.width,land.depth,land.base,land.expansive,land.terrain?.seed,
    land.terrain?.fringe,w.landVersion,grid&&[land.grid,w.plane,w.grounded],
    w.selected,w.hovered||state.hoveredId,brush&&[brush.x,brush.z,w.brush,w.brushShape,w.radius],
    w.edit&&w.ghost&&[w.ghost,w.spacing,w.grounded]
  ]);
}

export function unchangedWorkshopFrame(renderer,key,terrain) {
  return !!key&&key===renderer._districtFrame&&terrain===renderer._districtTerrain&&
    !renderer._kitBatch?.dirty&&!renderer.glb?._texUploadQueue?.length&&
    (!renderer._weather?.quality||!renderer._refreshShadows);
}
