// module/apps/sector/webway/controller/controller-state.mjs
// Разделяемое состояние контроллера Паутины, кэши, история Undo/Redo, сохранение и 3D-математика.

import { loadCity, publishCity, primeCity } from "../commorragh/archive.mjs";
import { atlas, atlasRaw, saveAtlas, activeAtlasId } from "../../state-storage.mjs";
import { HololithCamera } from "../../map-cam3d.mjs";
import {
  blankWebway, normalizeWebway, projectWebwayView
} from "../webway-model.mjs";
import { webwaySphereRadius, nodeWorldY } from "../webway-meshes-gl.mjs";
import { COMMORRAGH_STRATA } from "../webway-diorama-data.mjs";
import { DioramaCamera } from "../webway-diorama-webgl.mjs";

export const MAX_UNDO = 25;
export const DEG = Math.PI / 180;

/**
 * Реестр колбэков верхнего уровня контроллера (заполняется фасадом webway-controller.mjs),
 * чтобы исключить циклические статические импорты между подмодулями.
 */
export const CTRL_HOOKS = {
  drawFrame: null,
  startLoop: null,
  stopWebwayLoop: null,
  renderChromeAndCanvas: null,
  handleWebwayAction: null,
  wireWebwayEvents: null,
  wireWebwayKeyboard: null
};

export const ST = {
  atlasId: "",
  mode3d: true,          // По умолчанию 3D WebGL2 Паутина (с откатом на 2D)
  paused: false,
  cam3d: new HololithCamera(),
  cam3dFitted: false,
  camPreset: "overview", // cinematic | overview | top
  savedPitch: 52 * DEG,
  gl: null,
  cam2d: null,
  sel: null,             // { kind: "node"|"edge"|"zone", id }
  hover: null,
  editMode: false,        // Открыта ли левая студия «Редактор Паутины» (для ГМа)
  inspCollapsed: false,  // Свёрнуто ли правое «Досье Паутины»
  tool: "select",        // select | node | corridor | zone | stability | fog | erase
  nodeKind: "webwayGate",
  nodeOwner: "",
  nodeAutoLink: true,
  nodeLayer: "auto",     // auto | upper | mid | lower
  stability: "stable",
  corridorWidth: "medium",
  corridorNexus: false,
  corridorBend: 0,
  corridorChain: true,
  corridorFrom: null,
  zoneKind: "breached",
  zoneRot: 0,
  zoneReveal: true,
  newRevealed: true,
  searchQuery: "",
  overviewFilter: "all",
  asPlayer: false,
  layers: { arterial: true, secondary: true, breached: true, rings: false, strata: false, insets: false, labels: true },
  dossier: false,
  localOnly: false, localView: null, neighbors: null, frameNext: "",
  pathPicking: "",
  pathMode: false,
  pathWidth: "narrow",
  pathFrom: null,
  pathTo: null,
  pathResult: null,
  cursor: null,
  cursorSx: -1,
  cursorSy: -1,
  ghost3d: null,         // { x, y, z, autoLinkId }
  livePreviewW: null,    // предпросмотр ползунков Z / изгиба без лишних сохранений
  lastRightDragged: false,
  draftZone: null,
  drag: null,
  undo: [],
  redo: [],
  raf: 0,
  lastTick: 0,
  timeSec: 0,
  host: null,
  ctx: null,
  dirtyFrame: true,
  stageW: 0,
  stageH: 0,
  hudHeight: 0,
  stageRect: null,
  stageRectAt: 0,
  lastDrawAt: 0,
  visWired: false,
  resizeObs: null,
  camCfgKey: "",
  dataRev: 1,
  cacheRawRef: null,
  cacheW: null,
  cacheViewKey: "",
  cacheView: null,
  cachePathRef: null,
  cachePathNodeSet: null,
  cachePathEdgeSet: null,
  lastHoverAt: 0,
  keyWired: false,
  renderEpoch: 0,
  // ── Уровень 2: 3D-Диорама Комморрага и внутренних узлов Паутины ──
  level: 1,
  transitioning: false,
  city: {},
  diorama: null,
  dioramaCam: new DioramaCamera(),
  dioramaReturnView: null,
  dioramaKey: "",
  dioramaSourceNode: null,
  dioramaData: null,
  dioramaLoadedSig: "",
  dioramaSelId: "",
  dioramaHovId: "",
  dioramaEditMode: false,
  dioramaTool: "select",         // select | place | stamp | link | erase
  dioramaStampKey: "aeldari_port",
  dioramaPlaceStratum: "mid",
  dioramaPlaceGlb: "webway-gate.glb",
  dioramaPlaceArchetype: "webway_gate",
  dioramaPlaceFaction: "aeldari_craft",
  dioramaAutoLink: true,
  dioramaPlaceGmOnly: false,
  dioramaLinkType: "webway",
  dioramaLinkChain: true,
  dioramaLinkFrom: "",
  dioramaGhost: null,            // { x, y, z, stratum, label, color, autoLinkId }
  dioramaStrata: new Set(COMMORRAGH_STRATA.map(s => s.id)),
  dioramaShowLabels: true,
  dioramaShowTerritories: false,
  dioramaDysjunction: false,
  dioramaDysjCur: 0,
  dioramaLabelBoxes: [],
  webwayLabelBoxes: [],
  dioZoomOutAcc: 0,
  dioZoomOutAt: 0
};

export function isAnimOff() {
  if (typeof document === "undefined") return false;
  return Boolean(
    document.documentElement?.classList?.contains("wh-anim-off")
    || document.body?.classList?.contains("wh-anim-off")
  );
}

export function currentWebway(A = null) {
  const rawRef = A ? (A.webway ?? null) : (atlasRaw()?.webway ?? null);
  if (ST.cacheW && rawRef === ST.cacheRawRef) return ST.cacheW;
  const clean = loadCity(normalizeWebway(rawRef || blankWebway()));
  primeCity(clean, () => {
    invalidateWebwayCache();
    if (ST.host?.isConnected) CTRL_HOOKS.renderChromeAndCanvas?.(ST.host, ST.ctx);
  });
  ST.cacheRawRef = rawRef;
  ST.cacheW = clean;
  ST.cacheViewKey = "";
  ST.dataRev += 1;
  return clean;
}

/** Вернуть независимую копию Паутины для безопасной мутации и сохранения. */
export function editableWebway() {
  return loadCity(normalizeWebway(atlas()?.webway || blankWebway()));
}

export function getProjectedView(W, isGM, asPlayer, isOverride = false) {
  if (!isOverride && W === ST.cacheW) {
    const key = `${ST.dataRev}|${isGM ? 1 : 0}|${asPlayer ? 1 : 0}`;
    if (ST.cacheView && ST.cacheViewKey === key) return ST.cacheView;
    const view = projectWebwayView(W, { isGM, asPlayer });
    view._nodeMap = new Map(view.nodes.map(n => [n.id, n]));
    ST.cacheViewKey = key;
    ST.cacheView = view;
    return view;
  }
  const view = projectWebwayView(W, { isGM, asPlayer });
  view._nodeMap = new Map(view.nodes.map(n => [n.id, n]));
  return view;
}

export function getCachedPathSets() {
  if (ST.pathResult === ST.cachePathRef) {
    return { pathNodeSet: ST.cachePathNodeSet, pathEdgeSet: ST.cachePathEdgeSet };
  }
  ST.cachePathRef = ST.pathResult;
  ST.cachePathNodeSet = ST.pathResult?.nodeIds?.length ? new Set(ST.pathResult.nodeIds) : null;
  ST.cachePathEdgeSet = ST.pathResult?.edgeIds?.length ? new Set(ST.pathResult.edgeIds) : null;
  return { pathNodeSet: ST.cachePathNodeSet, pathEdgeSet: ST.cachePathEdgeSet };
}

export function invalidateWebwayCache() {
  ST.cacheRawRef = Symbol("dirty");
  ST.cacheW = null;
  ST.cacheViewKey = "";
  ST.cacheView = null;
  ST.dataRev += 1;
  ST.dirtyFrame = true;
}

export function is3DActive() {
  return Boolean(ST.mode3d && ST.gl?.ok);
}

export function pushUndoSnapshot(W) {
  ST.undo.push(JSON.stringify(W));
  if (ST.undo.length > MAX_UNDO) ST.undo.shift();
  ST.redo = [];
}

let saving = false;
export async function persistWebway(W, options = {}) {
  if (saving) { ui.notifications?.warn("Идёт запись карты. Повторите действие."); return null; }
  saving = true;
  try { return await saveWebwayRevision(W, options); }
  catch (e) {
    invalidateWebwayCache();
    if (ST.host) CTRL_HOOKS.renderChromeAndCanvas?.(ST.host, ST.ctx);
    ui.notifications?.error("Карта не сохранена. " + e.message);
    return null;
  } finally { saving = false; }
}

async function saveWebwayRevision(W, { recordUndo = true, mutateAtlas = null, forceCity = false } = {}) {
  const aid = activeAtlasId(), A = atlas();
  const before = normalizeWebway(A.webway || blankWebway());
  const current = before.dioramas?.commorragh;
  const snapshot = loadCity(before);
  const clean = normalizeWebway(W);
  const check = await publishCity(clean, current, aid, forceCity);
  check?.();
  if (aid !== activeAtlasId() || (atlasRaw()?.webway?.dioramas?.commorragh?.campaign?.rev || "") !== (current?.campaign?.rev || "")) {
    throw new Error("Сектор изменился во время записи.");
  }
  const stacks = recordUndo ? {undo:ST.undo.slice(), redo:ST.redo.slice()} : null;
  if (recordUndo) pushUndoSnapshot(snapshot);
  A.webway = clean;
  if (typeof mutateAtlas === "function") mutateAtlas(A, clean);
  ST.livePreviewW = null;
  invalidateWebwayCache();
  const epochBefore = ST.renderEpoch;
  try { await saveAtlas(A, { atlasId: aid }); }
  catch (e) { if (stacks) Object.assign(ST, stacks); throw e; }
  // saveAtlas() в Foundry вызывает onChange -> CB.refresh() -> renderChromeAndCanvas();
  // если он уже перерисовал вкладку (epoch вырос), не делаем дублирующий перерендер DOM!
  if (ST.host && ST.renderEpoch === epochBefore) CTRL_HOOKS.renderChromeAndCanvas?.(ST.host, ST.ctx);
  return clean;
}

export function deleteItemFromWebway(W, kind, id) {
  if (kind === "node") {
    W.nodes = W.nodes.filter(n => n.id !== id);
    if (W.dioramas && W.dioramas[id]) delete W.dioramas[id];
    const removedEdges = new Set(W.edges.filter(e => e.a === id || e.b === id).map(e => e.id));
    W.edges = W.edges.filter(e => !removedEdges.has(e.id));
    for (const n of W.nodes) {
      if (n.intelNodeIds?.length) n.intelNodeIds = n.intelNodeIds.filter(x => x !== id);
      if (n.intelEdgeIds?.length) n.intelEdgeIds = n.intelEdgeIds.filter(x => !removedEdges.has(x));
    }
  } else if (kind === "edge") {
    W.edges = W.edges.filter(e => e.id !== id);
    for (const n of W.nodes) {
      if (n.intelEdgeIds?.length) n.intelEdgeIds = n.intelEdgeIds.filter(x => x !== id);
    }
  } else if (kind === "zone") {
    W.zones = W.zones.filter(z => z.id !== id);
  }
}

// ── Безопасная 3D-математика размещения и перетаскивания (0 взрывов у горизонта!) ──

export function cameraRayDir(cam, sx, sy) {
  const ndcX = (sx / Math.max(1, cam.vw)) * 2 - 1;
  const ndcY = 1 - (sy / Math.max(1, cam.vh)) * 2;
  const aspect = Math.max(0.1, cam.vw / Math.max(1, cam.vh));
  const tx = ndcX * cam.tanHalfY * aspect;
  const ty = ndcY * cam.tanHalfY;
  const dx = cam.forward[0] + cam.right[0] * tx + cam.up[0] * ty;
  const dy = cam.forward[1] + cam.right[1] * tx + cam.up[1] * ty;
  const dz = cam.forward[2] + cam.right[2] * tx + cam.up[2] * ty;
  const len = Math.hypot(dx, dy, dz) || 1;
  return [dx / len, dy / len, dz / len];
}

/** Пересечение луча с плоскостью, параллельной экрану и проходящей через точку (px, py, pz). Всегда стабильно при любом наклоне! */
export function intersectCameraPlane(cam, sx, sy, px, py, pz) {
  const [dx, dy, dz] = cameraRayDir(cam, sx, sy);
  const fx = cam.forward[0], fy = cam.forward[1], fz = cam.forward[2];
  const denom = dx * fx + dy * fy + dz * fz;
  const num = (px - cam.eye[0]) * fx + (py - cam.eye[1]) * fy + (pz - cam.eye[2]) * fz;
  const t = Math.max(80, denom > 1e-4 ? num / denom : cam.dist);
  return [cam.eye[0] + dx * t, cam.eye[1] + dy * t, cam.eye[2] + dz * t];
}

/** Мягко удерживает 3D-точку внутри голографической сферы Паутины. */
export function clampWorldPointInSphere(wx, wy, wz, W) {
  const maxR = webwaySphereRadius(W) * 0.84;
  const r3 = Math.hypot(wx, wy, wz);
  if (r3 > maxR && r3 > 1) {
    const s = maxR / r3;
    wx *= s; wy *= s; wz *= s;
  }
  const cw = W?.width || 2200, ch = W?.height || 2200;
  return {
    x: Math.round(cw * 0.5 + wx),
    y: Math.round(ch * 0.5 + wz),
    z: Math.round(wy)
  };
}

/** Надёжная конвертация клика (sx, sy) в 3D-позицию для постановки нового узла или зоны (строго под курсором, без случайных скачков!). */
export function screenToSafePlacement3D(sx, sy, W, layer = "auto") {
  const cam = ST.cam3d;
  const sphR = webwaySphereRadius(W);
  const maxR = sphR * 0.84;
  if (layer === "upper" || layer === "mid" || layer === "lower") {
    const targetY = layer === "upper" ? Math.round(sphR * 0.38) : (layer === "lower" ? Math.round(-sphR * 0.38) : 0);
    const [dx, dy, dz] = cameraRayDir(cam, sx, sy);
    if (Math.abs(dy) >= 0.14) {
      const t = (targetY - cam.eye[1]) / dy;
      if (t > 40 && t < cam.dist * 3.2) {
        const wx = cam.eye[0] + dx * t;
        const wz = cam.eye[2] + dz * t;
        if (Math.hypot(wx, targetY, wz) <= maxR * 1.18) {
          return clampWorldPointInSphere(wx, targetY, wz, W);
        }
      }
    }
    const [cx, , cz] = intersectCameraPlane(cam, sx, sy, cam.tx, targetY, cam.tz);
    return clampWorldPointInSphere(cx, targetY, cz, W);
  }
  const [wx, wy, wz] = intersectCameraPlane(cam, sx, sy, cam.tx, cam.ty || 0, cam.tz);
  return clampWorldPointInSphere(wx, wy, wz, W);
}

/** Найти ближайший узел для предпросмотра и создания авто-связи. */
export function findAutoLinkTarget(W, nx, ny, nz, maxDist = 760) {
  if (!W?.nodes?.length) return null;
  let nearest = null, bestD = maxDist;
  for (const prev of W.nodes) {
    const d = Math.hypot(prev.x - nx, prev.y - ny, nodeWorldY(prev, W) - nz);
    if (d < bestD) { bestD = d; nearest = prev; }
  }
  return nearest;
}

export function computeIntelHighlight(W, isGM) {
  if (!isGM || ST.asPlayer || ST.sel?.kind !== "node") return null;
  const node = W.nodes.find(n => n.id === ST.sel.id);
  if (!node || node.kind !== "terminal") return null;
  return {
    nodeIds: new Set(node.intelNodeIds || []),
    edgeIds: new Set(node.intelEdgeIds || [])
  };
}

export function computeWebwayFit3D(W, { pitch = 32 * DEG, yaw = -18 * DEG } = {}) {
  const sphR = webwaySphereRadius(W);
  // В обзор вписывается рабочий объём (радиус 0.84 R) с запасом на перспективу.
  // Декоративные внешние кольца могут уходить за край.
  const outerR = sphR * 0.85;
  const aspect = ST.cam3d.vw / Math.max(120, ST.cam3d.vh);
  const needH = (outerR * 1.12) / ST.cam3d.tanHalfY;
  const needW = (outerR * 1.12) / (ST.cam3d.tanHalfY * aspect);
  const dist = Math.max(ST.cam3d.minDist, Math.min(ST.cam3d.maxDist, Math.max(needH, needW)));
  return { tx: 0, ty: 0, tz: 0, dist, yaw, pitch };
}

export function measureStage(stage) {
  if (ST.stageW >= 20 && ST.stageH >= 20) return { vw: ST.stageW, vh: ST.stageH };
  const rect = stage?.getBoundingClientRect();
  const vw = Math.round(rect?.width || 0);
  const vh = Math.round(rect?.height || 0);
  if (vw >= 20 && vh >= 20) {
    ST.stageW = vw;
    ST.stageH = vh;
    ST.hudHeight = (stage.querySelector(".ww-stage-top")?.offsetHeight || 30) + 18;
    ST.stageRect = rect;
    ST.stageRectAt = performance.now();
  }
  return { vw, vh };
}

export function getStageRectCached(stage, fresh = false) {
  const now = performance.now();
  if (!fresh && ST.stageRect && (now - ST.stageRectAt) < 160) return ST.stageRect;
  const r = stage.getBoundingClientRect();
  ST.stageRect = r;
  ST.stageRectAt = now;
  return r;
}

export function configureCam3D(W, stage) {
  const { vw: rawW, vh: rawH } = measureStage(stage);
  const vw = Math.max(200, rawW || 960);
  const vh = Math.max(200, rawH || 620);
  const cw = W.width || 2200, ch = W.height || 2200;
  const sphR = webwaySphereRadius(W);
  const cfgKey = `${cw}x${ch}|${vw}x${vh}`;
  if (cfgKey !== ST.camCfgKey) {
    const prevDist = ST.cam3d.dist;
    const prevTarget = ST.cam3d.targetDist;
    ST.cam3d.configure({ width: cw, height: ch }, vw, vh);
    // Свободная 3D-орбита вокруг всего шара (сверху, сбоку и снизу!) + широкий диапазон зума без ограничений
    ST.cam3d.minPitch = -78 * DEG;
    ST.cam3d.maxPitch = 86 * DEG;
    ST.cam3d.minDist = 140;
    ST.cam3d.maxDist = Math.max(ST.cam3d.maxDist, sphR * 10.0, 12000);
    if (ST.cam3dFitted) {
      ST.cam3d.dist = Math.max(ST.cam3d.minDist, Math.min(ST.cam3d.maxDist, prevDist));
      ST.cam3d.targetDist = Math.max(ST.cam3d.minDist, Math.min(ST.cam3d.maxDist, prevTarget));
      ST.cam3d.updateMatrices();
    }
    ST.camCfgKey = cfgKey;
  }
  if (!ST.cam3dFitted) {
    const pose = computeWebwayFit3D(W);
    ST.cam3d.jumpTo(pose);
    ST.cam3dFitted = true;
    ST.camPreset = "overview";
  }
}
