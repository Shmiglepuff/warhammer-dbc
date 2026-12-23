// Обзор, прокладка пути и редактирование не делят незавершённые жесты.
export function setMapMode(st, mode, start = null) {
  Object.assign(st, {
    editMode: mode === "edit", pathMode: mode === "route", tool: "select",
    pathFrom: mode === "route" ? start : null, pathTo: null, pathPicking: "", pathResult: null,
    corridorFrom: null, draftZone: null, drag: null, ghost3d: null, hover: null,
    localOnly: false, frameNext: mode === "edit" ? "" : "all",
    inspCollapsed: false, dossier: false, searchQuery: "", overviewFilter: "all"
  });
  if (mode !== "edit") st.sel = start ? {kind:"node",id:start} : null;
}

export function pickWaypoint(st, id) {
  if (!st.pathMode || !id) return;
  const from = st.pathPicking ? st.pathPicking === "from" : !st.pathFrom;
  if (id === (from ? st.pathTo : st.pathFrom)) return;
  if (from) st.pathFrom = id;
  else st.pathTo = id;
  st.pathPicking = "";
  st.pathResult = null;
  if (st.pathFrom && st.pathTo) st.frameNext = "route";
  st.sel = { kind:"node", id };
  st.searchQuery = "";
  st.overviewFilter = "all";
  st.inspCollapsed = false;
}

// Только прямые переходы видимого графа, без данных из тумана.
export function adjacentPlaces(view, id) {
  if (!id) return null;
  const edgeIds = new Set(), nodeIds = new Set();
  for (const e of view.edges) {
    if (e.a !== id && e.b !== id) continue;
    edgeIds.add(e.id);
    nodeIds.add(e.a === id ? e.b : e.a);
  }
  return {nodeIds, edgeIds};
}

// Карта и хит-тест используют одну и ту же выборку. Список мест остаётся полным.
export function neighborhood(view, id, adjacent) {
  if (!id || !adjacent?.nodeIds.size) return null;
  const nodes = view.nodes.filter(n => n.id === id || adjacent.nodeIds.has(n.id));
  return {
    ...view, nodes, _nodeMap:new Map(nodes.map(n => [n.id,n])),
    edges:view.edges.filter(e => adjacent.edgeIds.has(e.id)), zones:[]
  };
}

// Сфера охвата оставляет запас под подписи и изгибы коридоров при любом азимуте.
export function groupPose(cam, points) {
  if (!points.length) return null;
  const mid = key => {
    const values = points.map(p=>p[key]);
    return (Math.min(...values) + Math.max(...values)) * .5;
  };
  const tx = mid(0), ty = mid(1), tz = mid(2);
  const radius = Math.max(130,...points.map(([x,y,z])=>Math.hypot(x-tx,y-ty,z-tz)));
  const half = Math.atan(cam.tanHalfY * Math.min(1,cam.vw/cam.vh));
  const dist = Math.max(cam.minDist, Math.min(cam.maxDist, (radius*1.14+45)/Math.sin(half)));
  return {tx,ty,tz,dist};
}
