// module/apps/sector/webway/webway-controller.mjs
// Интерактивный контроллер подвкладки «Паутина» с 3D WebGL2-гололитом (по аналогии с 3D-картой сектора)
// и мгновенным переключением на классическую 2D-схему.

import { esc } from "../../../helpers/html.mjs";
import { WhDialog } from "../../../helpers/dialog.mjs";
import { captureScroll } from "../../../helpers/scroll-keeper.mjs";
import {
  D, CB, atlas, atlasRaw, saveAtlas, activeAtlasId
} from "../state-storage.mjs";
import { HololithCamera, MAX_PITCH } from "../map-cam3d.mjs";
import { centerOn, enterSystem } from "../map-camera.mjs";
import {
  WEBWAY_NODE_KINDS, CORRIDOR_WIDTHS, WEBWAY_STABILITY, WEBWAY_OWNERS, WEBWAY_ZONE_KINDS,
  generateNodeName, generateZoneName, generateSpecialTerritoryProfile
} from "./webway-catalog.mjs";
import {
  blankWebway, makeWebwayId, normalizeWebway, canConnectNexusLink,
  pointInWebwayZone, projectWebwayView, revealTerminalIntel,
  autoCollectTerminalIntel, findWebwayPath, duplicateWebwayNode, relaxWebwayLayout,
  distributeWebwayInSphere, isVaultOfThousandPaths, VAULT_OF_THOUSAND_PATHS_NAME
} from "./webway-model.mjs";
import { webwaySphereRadius, nodeWorldY, zoneWorldY } from "./webway-meshes-gl.mjs";
import { scanSectorGateCandidates } from "./webway-generator.mjs";
import {
  renderWebwayCanvas, fitWebwayCamera, screenToWebway, hitTestWebway
} from "./webway-canvas.mjs";
import { WebwayHololithWebGL } from "./webway-webgl.mjs";
import { renderWebwayOverlay2D, hitTestWebway3D } from "./webway-overlay2d.mjs";
import {
  COMMORRAGH_STRATA, COMMORRAGH_STRATA_MAP, COMMORRAGH_ARCHETYPE_META, COMMORRAGH_FACTIONS,
  COMMORRAGH_LINK_TYPES, DIORAMA_ARCHETYPE_LABELS, DIORAMA_GLB_PRESETS, DIORAMA_QUICK_PRESETS,
  dioramaKeyForNode, makeDioramaId, normalizeDioramaData,
  projectDioramaView, duplicateDioramaNode
} from "./webway-diorama-data.mjs";
import {
  DIORAMA_DISTRICT_STAMPS, inferDioramaPresetForNode, generateDioramaLayout,
  stampDioramaCluster, mergeDioramaData, autoConnectDioramaLinks,
  relaxDioramaLayout, resolveOrGenerateDioramaForNode
} from "./webway-diorama-generator.mjs";
import {
  DioramaCamera, WebwayDioramaWebGL, renderDioramaOverlay2D, hitTestDiorama
} from "./webway-diorama-webgl.mjs";
import {
  renderWebwayTopbar, renderWebwayRail, renderWebwayInspector, renderOverviewListsHtml,
  renderWebwayEmptyOverlay,
  renderDioramaTopbar, renderDioramaRail, renderDioramaStrataRail, renderDioramaInspector
} from "./webway-inspector.mjs";
import {
  openWebwayGeneratorDialog, openSpecialTerritoryDialog, openDioramaGeneratorDialog,
  openCreateSectorGateDialog, generatePocketStarSystem, postWebwayChatCard
} from "./webway-dialogs.mjs";

const MAX_UNDO = 25;
const DEG = Math.PI / 180;

const ST = {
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
  editMode: true,        // Открыта ли левая студия «Редактор Паутины» (для ГМа)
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
  layers: { arterial: true, secondary: true, breached: true, rings: true, strata: true, labels: true },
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
  diorama: null,
  dioramaCam: new DioramaCamera(),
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

function isAnimOff() {
  if (typeof document === "undefined") return false;
  return Boolean(
    document.documentElement?.classList?.contains("wh-anim-off")
    || document.body?.classList?.contains("wh-anim-off")
  );
}

function currentWebway(A = null) {
  const rawRef = A ? (A.webway ?? null) : (atlasRaw()?.webway ?? null);
  if (ST.cacheW && rawRef === ST.cacheRawRef) return ST.cacheW;
  const clean = normalizeWebway(rawRef || blankWebway());
  ST.cacheRawRef = rawRef;
  ST.cacheW = clean;
  ST.cacheViewKey = "";
  ST.dataRev += 1;
  return clean;
}

/** Вернуть независимую копию Паутины для безопасной мутации и сохранения. */
function editableWebway() {
  return normalizeWebway(atlas()?.webway || blankWebway());
}

function getProjectedView(W, isGM, asPlayer, isOverride = false) {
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

function getCachedPathSets() {
  if (ST.pathResult === ST.cachePathRef) {
    return { pathNodeSet: ST.cachePathNodeSet, pathEdgeSet: ST.cachePathEdgeSet };
  }
  ST.cachePathRef = ST.pathResult;
  ST.cachePathNodeSet = ST.pathResult?.nodeIds?.length ? new Set(ST.pathResult.nodeIds) : null;
  ST.cachePathEdgeSet = ST.pathResult?.edgeIds?.length ? new Set(ST.pathResult.edgeIds) : null;
  return { pathNodeSet: ST.cachePathNodeSet, pathEdgeSet: ST.cachePathEdgeSet };
}

function invalidateWebwayCache() {
  ST.cacheRawRef = Symbol("dirty");
  ST.cacheW = null;
  ST.cacheViewKey = "";
  ST.cacheView = null;
  ST.dataRev += 1;
  ST.dirtyFrame = true;
}

function is3DActive() {
  return Boolean(ST.mode3d && ST.gl?.ok);
}

function pushUndoSnapshot(W) {
  ST.undo.push(JSON.stringify(W));
  if (ST.undo.length > MAX_UNDO) ST.undo.shift();
  ST.redo = [];
}

async function persistWebway(W, { recordUndo = true, mutateAtlas = null } = {}) {
  const A = atlas();
  if (recordUndo) pushUndoSnapshot(normalizeWebway(A.webway || blankWebway()));
  const clean = normalizeWebway(W);
  A.webway = clean;
  if (typeof mutateAtlas === "function") mutateAtlas(A, clean);
  ST.livePreviewW = null;
  invalidateWebwayCache();
  const epochBefore = ST.renderEpoch;
  await saveAtlas(A);
  // saveAtlas() в Foundry вызывает onChange -> CB.refresh() -> renderChromeAndCanvas();
  // если он уже перерисовал вкладку (epoch вырос), не делаем дублирующий перерендер DOM!
  if (ST.host && ST.renderEpoch === epochBefore) renderChromeAndCanvas(ST.host, ST.ctx);
  return clean;
}

// ── Безопасная 3D-математика размещения и перетаскивания (0 взрывов у горизонта!) ──

function cameraRayDir(cam, sx, sy) {
  const ndcX = (sx / Math.max(1, cam.vw)) * 2 - 1;
  const ndcY = 1 - (sy / Math.max(1, cam.vh)) * 2;
  const aspect = Math.max(0.1, cam.vw / Math.max(1, cam.vh));
  const tx = ndcX * cam.tanHalfY * aspect;
  const ty = ndcY * cam.tanHalfY;
  let dx = cam.forward[0] + cam.right[0] * tx + cam.up[0] * ty;
  let dy = cam.forward[1] + cam.right[1] * tx + cam.up[1] * ty;
  let dz = cam.forward[2] + cam.right[2] * tx + cam.up[2] * ty;
  const len = Math.hypot(dx, dy, dz) || 1;
  return [dx / len, dy / len, dz / len];
}

/** Пересечение луча с плоскостью, параллельной экрану и проходящей через точку (px, py, pz). Всегда стабильно при любом наклоне! */
function intersectCameraPlane(cam, sx, sy, px, py, pz) {
  const [dx, dy, dz] = cameraRayDir(cam, sx, sy);
  const fx = cam.forward[0], fy = cam.forward[1], fz = cam.forward[2];
  const denom = dx * fx + dy * fy + dz * fz;
  const num = (px - cam.eye[0]) * fx + (py - cam.eye[1]) * fy + (pz - cam.eye[2]) * fz;
  const t = Math.max(80, denom > 1e-4 ? num / denom : cam.dist);
  return [cam.eye[0] + dx * t, cam.eye[1] + dy * t, cam.eye[2] + dz * t];
}

/** Мягко удерживает 3D-точку внутри голографической сферы Паутины. */
function clampWorldPointInSphere(wx, wy, wz, W) {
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
function screenToSafePlacement3D(sx, sy, W, layer = "auto") {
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
function findAutoLinkTarget(W, nx, ny, nz, maxDist = 760) {
  if (!W?.nodes?.length) return null;
  let nearest = null, bestD = maxDist;
  for (const prev of W.nodes) {
    const d = Math.hypot(prev.x - nx, prev.y - ny, nodeWorldY(prev, W) - nz);
    if (d < bestD) { bestD = d; nearest = prev; }
  }
  return nearest;
}

function computeIntelHighlight(W, isGM) {
  if (!isGM || ST.asPlayer || ST.sel?.kind !== "node") return null;
  const node = W.nodes.find(n => n.id === ST.sel.id);
  if (!node || node.kind !== "terminal") return null;
  return {
    nodeIds: new Set(node.intelNodeIds || []),
    edgeIds: new Set(node.intelEdgeIds || [])
  };
}

function computeWebwayFit3D(W, { pitch = 20 * DEG, yaw = -18 * DEG } = {}) {
  const sphR = webwaySphereRadius(W);
  // Вписываем ВСЮ голографическую сферу + 3 внешних рунических кольца (радиус ~1.22*sphR) с воздухом по краям!
  const outerR = sphR * 1.24;
  const aspect = ST.cam3d.vw / Math.max(120, ST.cam3d.vh);
  const needH = (outerR * 1.12) / ST.cam3d.tanHalfY;
  const needW = (outerR * 1.12) / (ST.cam3d.tanHalfY * aspect);
  const dist = Math.max(ST.cam3d.minDist, Math.min(ST.cam3d.maxDist, Math.max(needH, needW)));
  return { tx: 0, ty: 0, tz: 0, dist, yaw, pitch };
}

function measureStage(stage) {
  if (ST.stageW >= 20 && ST.stageH >= 20) return { vw: ST.stageW, vh: ST.stageH };
  const rect = stage?.getBoundingClientRect();
  const vw = Math.round(rect?.width || 0);
  const vh = Math.round(rect?.height || 0);
  if (vw >= 20 && vh >= 20) {
    ST.stageW = vw;
    ST.stageH = vh;
    ST.stageRect = rect;
    ST.stageRectAt = performance.now();
  }
  return { vw, vh };
}

function getStageRectCached(stage, fresh = false) {
  const now = performance.now();
  if (!fresh && ST.stageRect && (now - ST.stageRectAt) < 160) return ST.stageRect;
  const r = stage.getBoundingClientRect();
  ST.stageRect = r;
  ST.stageRectAt = now;
  return r;
}

function configureCam3D(W, stage) {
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
    const pose = computeWebwayFit3D(W, { pitch: 20 * DEG, yaw: -18 * DEG });
    ST.cam3d.jumpTo(pose);
    ST.cam3dFitted = true;
    ST.camPreset = "overview";
  }
}

function stageHintText(isGM) {
  if (ST.level === 2) {
    if (isGM && !ST.asPlayer && ST.dioramaEditMode) {
      switch (ST.dioramaTool) {
        case "place": return "Поставить 3D-объект: клик ЛКМ · ПКМ — вращение · Esc — к выбору";
        case "stamp": {
          const stp = DIORAMA_DISTRICT_STAMPS.find(s => s.key === ST.dioramaStampKey) || DIORAMA_DISTRICT_STAMPS[0];
          return `Квартал «${stp?.label || "Комплекс"}»: клик ЛКМ ставит ${stp?.pieces?.length || 3} связанных здания · ПКМ — орбита · Esc — к выбору`;
        }
        case "link": return ST.dioramaLinkFrom
          ? "Кликните по 2-му объекту связи (ПКМ / Esc — сброс)"
          : "Кликните 1-й объект или протяните линию А → Б · ПКМ — вращение · Esc — к выбору";
        case "erase": return "Ластик (X): клик по 3D-объекту удаляет его · Ctrl+Z — вернуть · Esc — к выбору";
        default: return "ЛКМ по объекту — выбрать/перетащить · Alt+ЛКМ — высота Y · ЛКМ по пустому — вращение · ПКМ — панорама";
      }
    }
    return "ЛКМ — вращение/выбор · ПКМ — панорама · Колесо назад до упора или ESC — в Паутину";
  }
  if (ST.pathMode) {
    const wLbl = CORRIDOR_WIDTHS[ST.pathWidth]?.label || "";
    if (!ST.pathFrom) return `Маршрут (${wLbl}): выберите начальный узел`;
    if (!ST.pathTo) return `Маршрут (${wLbl}): выберите конечный узел`;
    return `Маршрут (${wLbl}): кликните по узлу для нового расчёта`;
  }
  const nav = is3DActive()
    ? "ЛКМ — выбор/перетащить · Alt+ЛКМ — высота узла · ПКМ — 3D-орбита · Колесо — зум · 2×ЛКМ — 3D-диорама"
    : "ЛКМ — выбор/перетащить · Колесо — зум · ПКМ — сдвиг · 2×ЛКМ по узлу — 3D-диорама";
  if (!isGM || ST.asPlayer) return nav;
  switch (ST.tool) {
    case "node": return `Поставить «${WEBWAY_NODE_KINDS[ST.nodeKind]?.label || "Узел"}»: клик ЛКМ по карте · ПКМ — орбита · Esc — к выбору`;
    case "corridor": return ST.corridorFrom
      ? "Кликните по второму узлу коридора (ПКМ или Esc — сбросить)"
      : "Кликните по 1-му узлу или протяните линию А → Б · ПКМ — орбита · Esc — к выбору";
    case "zone": return `Зона «${WEBWAY_ZONE_KINDS[ST.zoneKind]?.label || "Зона"}»: кликните или зажмите и растяните ЛКМ · Esc — к выбору`;
    case "stability": return `Стабильность → «${WEBWAY_STABILITY[ST.stability]?.label || ""}»: кликайте по узлам и коридорам · Esc — к выбору`;
    case "fog": return "Туман войны: кликните по узлу, коридору или зоне (показать/скрыть) · Esc — к выбору";
    case "erase": return "Ластик (X): клик по объекту удаляет его · Ctrl+Z — вернуть · Esc — к выбору";
    default: return nav;
  }
}

function activeDioramaBannerHtml(data, isGM) {
  if (!isGM || ST.asPlayer || !ST.dioramaEditMode || ST.dioramaTool === "select") return "";
  const exitBtn = `<button type="button" class="ww-banner-exit" data-diotool="select" data-tooltip="Вернуться к инструменту «Выбор» (Esc)"><i class="fa-solid fa-xmark"></i> Выбор (Esc)</button>`;
  if (ST.dioramaTool === "place") {
    const st = COMMORRAGH_STRATA_MAP[ST.dioramaPlaceStratum] || { short: "Порты", elevationY: 0 };
    const lbl = DIORAMA_ARCHETYPE_LABELS[ST.dioramaPlaceArchetype] || "Объект";
    return `<div class="ww-stage-banner is-tool">
      <i class="fa-solid fa-circle-plus" style="color:var(--sx-acc, #5bf0a8)"></i>
      <span>Поставить: <b>${esc(lbl)}</b> (ярус ${esc(st.short)}, Y=${st.elevationY}) — кликните в 3D</span>
      ${exitBtn}
    </div>`;
  }
  if (ST.dioramaTool === "stamp") {
    const st = COMMORRAGH_STRATA_MAP[ST.dioramaPlaceStratum] || { short: "Порты", elevationY: 0 };
    const stp = DIORAMA_DISTRICT_STAMPS.find(s => s.key === ST.dioramaStampKey) || DIORAMA_DISTRICT_STAMPS[0];
    return `<div class="ww-stage-banner is-tool">
      <i class="fa-solid ${esc(stp?.icon || "fa-cubes")}" style="color:${esc(stp?.color || "var(--sx-acc, #5bf0a8)")}"></i>
      <span>Квартал: <b>${esc(stp?.label || "Комплекс")}</b> (${stp?.pieces?.length || 3} зд., ярус ${esc(st.short)}) — кликните в 3D</span>
      ${exitBtn}
    </div>`;
  }
  if (ST.dioramaTool === "link") {
    const fromN = ST.dioramaLinkFrom ? data?.nodes?.find(n => n.id === ST.dioramaLinkFrom) : null;
    const lt = COMMORRAGH_LINK_TYPES[ST.dioramaLinkType] || COMMORRAGH_LINK_TYPES.webway;
    const msg = fromN
      ? `${esc(lt.name)} от <b>«${esc(fromN.name)}»</b> → кликните 2-й объект`
      : `${esc(lt.name)}: кликните 1-й объект или протяните А → Б`;
    return `<div class="ww-stage-banner is-tool">
      <i class="fa-solid fa-route" style="color:${esc(lt.color)}"></i>
      <span>${msg}</span>
      ${fromN ? `<button type="button" class="ww-banner-exit" data-wwact="diorama-cancel-link"><i class="fa-solid fa-ban"></i> Сброс</button>` : ""}
      ${exitBtn}
    </div>`;
  }
  if (ST.dioramaTool === "erase") {
    return `<div class="ww-stage-banner is-tool is-danger">
      <i class="fa-solid fa-eraser"></i>
      <span>Ластик: кликните по 3D-объекту для удаления (Ctrl+Z вернёт)</span>
      ${exitBtn}
    </div>`;
  }
  return "";
}

function activeModeBannerHtml(W, isGM) {
  if (ST.pathMode) return pathBannerHtml(W);
  if (!isGM || ST.asPlayer || ST.tool === "select") return "";
  const exitBtn = `<button type="button" class="ww-banner-exit" data-wwtool="select" data-tooltip="Вернуться к инструменту «Выбор» (Esc)"><i class="fa-solid fa-xmark"></i> Выбор (Esc)</button>`;
  if (ST.tool === "node") {
    const kd = WEBWAY_NODE_KINDS[ST.nodeKind] || WEBWAY_NODE_KINDS.webwayGate;
    return `<div class="ww-stage-banner is-tool">
      <i class="fa-solid ${esc(kd.icon)}" style="color:${esc(kd.color)}"></i>
      <span>Поставить узел: <b>${esc(kd.label)}</b> — кликните в нужное место карты</span>
      ${exitBtn}
    </div>`;
  }
  if (ST.tool === "corridor") {
    const fromN = ST.corridorFrom ? W.nodes.find(n => n.id === ST.corridorFrom) : null;
    const wDef = CORRIDOR_WIDTHS[ST.corridorWidth] || CORRIDOR_WIDTHS.medium;
    const msg = fromN
      ? `Коридор от <b>«${esc(fromN.name)}»</b> → кликните второй узел`
      : `Коридор (${esc(wDef.short)}): кликните первый узел или протяните А → Б`;
    return `<div class="ww-stage-banner is-tool">
      <i class="fa-solid fa-route"></i>
      <span>${msg}</span>
      ${fromN ? `<button type="button" class="ww-banner-exit" data-wwact="cancel-corridor"><i class="fa-solid fa-ban"></i> Сброс</button>` : ""}
      ${exitBtn}
    </div>`;
  }
  if (ST.tool === "zone") {
    const zd = WEBWAY_ZONE_KINDS[ST.zoneKind] || WEBWAY_ZONE_KINDS.breached;
    return `<div class="ww-stage-banner is-tool">
      <i class="fa-solid ${esc(zd.icon)}" style="color:${esc(zd.stroke)}"></i>
      <span>Зона: <b>${esc(zd.label)}</b> — кликните или растяните область ЛКМ</span>
      ${exitBtn}
    </div>`;
  }
  if (ST.tool === "stability") {
    const sd = WEBWAY_STABILITY[ST.stability] || WEBWAY_STABILITY.stable;
    return `<div class="ww-stage-banner is-tool">
      <i class="fa-solid fa-bolt" style="color:${esc(sd.color)}"></i>
      <span>Кисть стабильности → <b>${esc(sd.label)}</b>: кликайте по узлам и коридорам</span>
      ${exitBtn}
    </div>`;
  }
  if (ST.tool === "fog") {
    return `<div class="ww-stage-banner is-tool">
      <i class="fa-solid fa-eye"></i>
      <span>Кисть тумана: кликайте по узлам, коридорам или зонам (скрыть / открыть)</span>
      ${exitBtn}
    </div>`;
  }
  if (ST.tool === "erase") {
    return `<div class="ww-stage-banner is-tool is-danger">
      <i class="fa-solid fa-eraser"></i>
      <span>Ластик: кликните по узлу, коридору или зоне для удаления</span>
      ${exitBtn}
    </div>`;
  }
  return "";
}

function pathBannerHtml(W) {
  if (!ST.pathMode) return "";
  const widthChips = `<span class="ww-chips" role="group" aria-label="Габарит отряда" style="margin-left:4px">${Object.values(CORRIDOR_WIDTHS).map(cw => `<a class="ww-chip ${ST.pathWidth === cw.key ? "is-on" : ""}" data-wwact="set-path-width" data-val="${esc(cw.key)}" data-tooltip="${esc(cw.capacity)}"><i class="fa-solid ${esc(cw.icon)}"></i>${esc(cw.short)}</a>`).join("")}</span>`;
  if (!ST.pathFrom || !ST.pathTo) {
    const prompt = !ST.pathFrom ? "Выберите начальный узел" : "Выберите конечный узел";
    return `<div class="ww-stage-banner">
      <i class="fa-solid fa-compass"></i>
      <span>${prompt}</span>
      ${widthChips}
      <a data-wwact="toggle-path-mode" style="cursor:pointer;margin-left:4px" data-tooltip="Закрыть режим маршрута"><i class="fa-solid fa-xmark"></i></a>
    </div>`;
  }
  const byId = new Map(W.nodes.map(n => [n.id, n]));
  const a = byId.get(ST.pathFrom), b = byId.get(ST.pathTo);
  const wDef = CORRIDOR_WIDTHS[ST.pathWidth] || CORRIDOR_WIDTHS.narrow;
  if (!ST.pathResult) {
    return `<div class="ww-stage-banner is-danger">
      <i class="fa-solid fa-triangle-exclamation"></i>
      <span>Нет пути для «${esc(wDef.short)}» (${esc(a?.name || "?")} → ${esc(b?.name || "?")})</span>
      ${widthChips}
      <a data-wwact="clear-path" style="cursor:pointer;margin-left:4px"><i class="fa-solid fa-xmark"></i></a>
    </div>`;
  }
  const r = ST.pathResult;
  return `<div class="ww-stage-banner">
    <i class="fa-solid fa-route"></i>
    <span>${esc(a?.name || "?")} → ${esc(b?.name || "?")}: <b>${r.hops} перех.</b>${r.breachedCount ? ` · ⚠ наруш.: ${r.breachedCount}` : ""}${r.nexusHops ? ` · Нексус: ${r.nexusHops}` : ""}</span>
    ${widthChips}
    <a data-wwact="clear-path" style="cursor:pointer;margin-left:4px"><i class="fa-solid fa-xmark"></i></a>
  </div>`;
}

function ensureScaffold(host) {
  if (host.dataset.wwHydrated === "1") return;
  // Освобождаем прежние WebGL2-контексты и ResizeObserver при пересборке DOM (исключает утечку GPU-памяти!)
  if (ST.gl) { ST.gl.dispose(); ST.gl = null; }
  if (ST.diorama) { ST.diorama.dispose(); ST.diorama = null; }
  if (ST.resizeObs) { ST.resizeObs.disconnect(); ST.resizeObs = null; }
  ST.stageW = 0;
  ST.stageH = 0;
  ST.stageRect = null;
  ST.camCfgKey = "";
  host.dataset.wwHydrated = "1";
  host.innerHTML = `
    <div class="ww-top-slot" style="display:contents"></div>
    <div class="ww-rail-slot" style="display:contents"></div>
    <div class="ww-stage is-3d">
      <canvas class="ww-gl"></canvas>
      <canvas class="ww-dio-gl"></canvas>
      <canvas class="ww-ov2d"></canvas>
      <canvas class="ww-canvas"></canvas>
      <div class="ww-legend" role="group" aria-label="Фильтры слоёв Паутины">
        <button type="button" class="ww-leg-item" data-wwlayer="arterial" data-tooltip="Переключить главные золотые артерии"><i class="ww-leg-swatch is-giant" style="--c:#f6c453"></i>Артерии</button>
        <button type="button" class="ww-leg-item" data-wwlayer="secondary" data-tooltip="Переключить бирюзовые ветви и капилляры"><i class="ww-leg-swatch is-med" style="--c:#38e8ff"></i>Ветви</button>
        <button type="button" class="ww-leg-item" data-wwlayer="breached" data-tooltip="Переключить прорывы Варпа и нарушенные пути"><i class="ww-leg-swatch is-med" style="--c:#c448ff"></i>Прорывы</button>
        <button type="button" class="ww-leg-item ww-3d-only" data-wwlayer="rings" data-tooltip="Переключить орбитальные рунные кольца"><i class="ww-leg-swatch is-narrow" style="--c:#f2cf78"></i>Кольца</button>
        <button type="button" class="ww-leg-item ww-3d-only" data-wwlayer="strata" data-tooltip="Переключить сферы и сетку эшелонов"><i class="ww-leg-swatch is-narrow" style="--c:#5ce6f2"></i>Слои</button>
        <button type="button" class="ww-leg-item" data-wwlayer="labels" data-tooltip="Показать / скрыть подписи узлов и зон (L)"><i class="fa-solid fa-tags" style="font-size:10px;opacity:0.86"></i>Подписи</button>
      </div>
      <div class="ww-banner-slot"></div>
      <div class="ww-empty-slot"></div>
      <div class="ww-strata-slot"></div>
      <div class="ww-stage-hint"></div>
      <div class="ww-stage-ctl">
        <button type="button" class="ww-btn is-sm ww-3d-only" data-wwact="cam-preset" data-val="cinematic" data-tooltip="Низкий 3D-облёт (Battlefleet)"><i class="fa-solid fa-jet-fighter-up"></i></button>
        <button type="button" class="ww-btn is-sm ww-3d-only is-on" data-wwact="cam-preset" data-val="overview" data-tooltip="3D Паутина — объёмный обзор"><i class="fa-solid fa-cube"></i></button>
        <button type="button" class="ww-btn is-sm ww-3d-only" data-wwact="cam-preset" data-val="top" data-tooltip="Вид строго сверху"><i class="fa-solid fa-border-all"></i></button>
        <button type="button" class="ww-btn is-sm ww-3d-only" data-wwact="cam-tilt" data-tooltip="Переключить 3D-наклон / плоский вид сверху"><i class="fa-solid fa-layer-group"></i></button>
        <button type="button" class="ww-btn is-sm ww-3d-only" data-wwact="cam-pause" data-tooltip="Пауза / пуск 3D-анимации"><i class="fa-solid fa-pause"></i></button>
        <button type="button" class="ww-btn is-sm" data-wwact="export-png" data-tooltip="Сохранить снимок Паутины (PNG)"><i class="fa-solid fa-camera"></i></button>
        <button type="button" class="ww-btn is-sm" data-wwact="zoom" data-val="1.25" data-tooltip="Приблизить"><i class="fa-solid fa-plus"></i></button>
        <button type="button" class="ww-btn is-sm" data-wwact="zoom" data-val="0.8" data-tooltip="Отдалить"><i class="fa-solid fa-minus"></i></button>
        <button type="button" class="ww-btn is-sm" data-wwact="fit" data-tooltip="Вписать всю Паутину"><i class="fa-solid fa-expand"></i></button>
        <button type="button" class="ww-btn is-sm ww-mode-switch" data-wwact="toggle-engine" data-tooltip="Переключить вид: объёмная 3D-сфера ↔ плоская 2D-схема (удобно для точного черчения)"><i class="fa-solid fa-cube"></i><span>3D</span></button>
      </div>
      <div class="ww-warp-flash" aria-hidden="true"></div>
    </div>
    <aside class="ww-insp"></aside>`;

  const glCanvas = host.querySelector(".ww-gl");
  if (glCanvas) {
    ST.gl = new WebwayHololithWebGL(glCanvas, {
      onRestored: () => { ST.dirtyFrame = true; drawFrame(); },
      onAssetReady: () => { ST.dirtyFrame = true; if (ST.paused || isAnimOff()) drawFrame(); }
    });
    if (!ST.gl.ok) ST.mode3d = false;
  }
  const stageEl = host.querySelector(".ww-stage");
  if (stageEl && typeof ResizeObserver === "function") {
    ST.resizeObs = new ResizeObserver(entries => {
      const cr = entries[0]?.contentRect;
      if (!cr) return;
      const w = Math.round(cr.width), h = Math.round(cr.height);
      if (w >= 20 && h >= 20 && (w !== ST.stageW || h !== ST.stageH)) {
        ST.stageW = w;
        ST.stageH = h;
        ST.stageRect = null;
        ST.camCfgKey = "";
        ST.dirtyFrame = true;
        if (D.open && D.tab === "webway" && (ST.paused || isAnimOff())) drawFrame();
      }
    });
    ST.resizeObs.observe(stageEl);
  }
  wireWebwayEvents(host);
  wireWebwayKeyboard();
}

const WW_TOOL_HOTKEYS = Object.freeze({
  v: "select",    м: "select",
  n: "node",      т: "node",
  c: "corridor",  с: "corridor",
  z: "zone",      я: "zone",
  s: "stability", ы: "stability",
  f: "fog",       а: "fog",
  x: "erase",     ч: "erase"
});

const DIO_TOOL_HOTKEYS = Object.freeze({
  v: "select", м: "select",
  n: "place",  т: "place",
  b: "stamp",  и: "stamp",
  c: "link",   с: "link",
  x: "erase",  ч: "erase"
});

function wireWebwayKeyboard() {
  if (ST.keyWired || typeof window === "undefined") return;
  ST.keyWired = true;
  window.addEventListener("keydown", async ev => {
    if (!D.open || D.tab !== "webway" || !ST.host) return;
    const tag = ev.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || ev.target?.isContentEditable) return;
    const isGM = Boolean(game.user?.isGM);
    const canEdit = isGM && !ST.asPlayer;

    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      if (ST.level === 2) {
        if (ST.dioramaLinkFrom || ST.drag || (canEdit && ST.dioramaTool !== "select")) {
          ST.dioramaLinkFrom = "";
          ST.dioramaGhost = null;
          ST.drag = null;
          if (canEdit && ST.dioramaTool !== "select") ST.dioramaTool = "select";
          renderChromeAndCanvas(ST.host, ST.ctx);
          return;
        }
        if (ST.dioramaSelId) {
          ST.dioramaSelId = "";
          renderChromeAndCanvas(ST.host, ST.ctx);
          return;
        }
        await exitDiorama(ST.host);
        return;
      }
      if (ST.corridorFrom || ST.draftZone || ST.drag || ST.pathMode || (canEdit && ST.tool !== "select")) {
        ST.corridorFrom = null;
        ST.draftZone = null;
        ST.drag = null;
        ST.ghost3d = null;
        if (ST.pathMode) {
          ST.pathMode = false;
          ST.pathFrom = null;
          ST.pathTo = null;
          ST.pathResult = null;
        } else if (canEdit && ST.tool !== "select") {
          ST.tool = "select";
        }
        renderChromeAndCanvas(ST.host, ST.ctx);
        return;
      }
      if (ST.sel) {
        ST.sel = null;
        renderChromeAndCanvas(ST.host, ST.ctx);
        return;
      }
      CB.toggle(false);
      return;
    }

    // Горячая клавиша L / Д — быстро скрыть или показать подписи на Уровне 1 и Уровне 2 (для всех!)
    if (!ev.altKey && !ev.ctrlKey && !ev.metaKey) {
      const lk = ev.key.toLowerCase();
      if (lk === "l" || lk === "д") {
        ev.preventDefault();
        if (ST.level === 2) {
          ST.dioramaShowLabels = !ST.dioramaShowLabels;
          renderChromeAndCanvas(ST.host, ST.ctx);
        } else {
          ST.layers.labels = !ST.layers.labels;
          syncStageCtlButtons(ST.host);
          ST.dirtyFrame = true;
          drawFrame();
        }
        return;
      }
    }

    if ((ev.ctrlKey || ev.metaKey) && canEdit) {
      const k = ev.key.toLowerCase();
      if ((k === "z" || k === "я") && !ev.shiftKey && ST.undo.length) {
        ev.preventDefault();
        await handleWebwayAction("undo", null, ST.host);
      } else if (((k === "y" || k === "н") || ((k === "z" || k === "я") && ev.shiftKey)) && ST.redo.length) {
        ev.preventDefault();
        await handleWebwayAction("redo", null, ST.host);
      }
      return;
    }

    if (ST.level === 2) {
      if (!canEdit || ev.altKey || ev.ctrlKey || ev.metaKey) return;
      if ((ev.key === "Delete" || ev.key === "Backspace") && ST.dioramaSelId) {
        ev.preventDefault();
        await handleWebwayAction("diorama-del-node", { dataset: { id: ST.dioramaSelId } }, ST.host);
        return;
      }
      const dm = DIO_TOOL_HOTKEYS[ev.key.toLowerCase()];
      if (dm) {
        ev.preventDefault();
        ST.dioramaTool = dm;
        ST.dioramaLinkFrom = "";
        ST.dioramaGhost = null;
        if (dm !== "select") ST.dioramaEditMode = true;
        renderChromeAndCanvas(ST.host, ST.ctx);
      }
      return;
    }

    if (!canEdit || ev.altKey || ev.ctrlKey || ev.metaKey) return;

    if ((ev.key === "Delete" || ev.key === "Backspace") && ST.sel) {
      ev.preventDefault();
      await handleWebwayAction("delete-selected", null, ST.host);
      return;
    }

    const mapped = WW_TOOL_HOTKEYS[ev.key.toLowerCase()];
    if (mapped) {
      ev.preventDefault();
      ST.tool = mapped;
      ST.corridorFrom = null;
      ST.pathMode = false;
      if (mapped !== "select") ST.editMode = true;
      renderChromeAndCanvas(ST.host, ST.ctx);
    }
  });
}

function drawFrame(overrideW = null) {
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
    ST.diorama.render(ST.dioramaCam, {
      stageW: vw,
      stageH: vh,
      timeSec: ST.timeSec,
      dysjunction: ST.dioramaDysjCur,
      visibleStrata: ST.dioramaStrata,
      selectedId: ST.dioramaSelId,
      showTerritories: ST.dioramaShowTerritories
    });
    const ov = host.querySelector(".ww-ov2d");
    ST.dioramaLabelBoxes = renderDioramaOverlay2D(ov, ST.dioramaCam, ST.dioramaData, {
      stageW: vw,
      stageH: vh,
      showLabels: ST.dioramaShowLabels,
      showHidden: Boolean(isGM2 && !ST.asPlayer),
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
    dragMode: ST.drag?.mode || "",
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
  renderWebwayCanvas(canvas2d, W, view, { ...renderState, cam: ST.cam2d });
  ST.dirtyFrame = false;
}

function startLoop() {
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
  if (isAnimOff()) { drawFrame(); return; }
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
        ST.dioramaCam.fly || ST.dioramaCam.autoRotate || ST.drag || ST.dirtyFrame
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
  if (ST.raf) {
    cancelAnimationFrame(ST.raf);
    ST.raf = 0;
  }
}

function syncStageCtlButtons(host) {
  const use3d = is3DActive();
  const engBtn = host.querySelector('[data-wwact="toggle-engine"]');
  if (engBtn) {
    const ic = engBtn.querySelector("i");
    const sp = engBtn.querySelector("span");
    if (ic) ic.className = `fa-solid ${use3d ? "fa-cube" : "fa-map"}`;
    if (sp) sp.textContent = use3d ? "3D Сфера" : "2D Схема";
    engBtn.classList.toggle("is-on", use3d);
  }
  const pBtn = host.querySelector('[data-wwact="cam-pause"]');
  if (pBtn) {
    const ic = pBtn.querySelector("i");
    if (ic) ic.className = `fa-solid ${ST.paused ? "fa-play" : "fa-pause"}`;
    pBtn.classList.toggle("is-on", ST.paused);
  }
  host.querySelectorAll('[data-wwact="cam-preset"]').forEach(b => {
    b.classList.toggle("is-on", b.dataset.val === ST.camPreset);
  });
  host.querySelectorAll('[data-wwlayer]').forEach(b => {
    const k = b.dataset.wwlayer;
    if (k && Object.prototype.hasOwnProperty.call(ST.layers, k)) {
      b.classList.toggle("is-off", !ST.layers[k]);
    }
  });
}

function renderChromeAndCanvas(host, ctx) {
  ST.renderEpoch += 1;
  const isGM = Boolean(game.user?.isGM);
  const aid = activeAtlasId();
  if (ST.atlasId !== aid) {
    ST.atlasId = aid;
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
    ST.level = 1;
    ST.dioramaSelId = "";
    ST.dioramaHovId = "";
    ST.dioramaLabelBoxes = [];
    invalidateWebwayCache();
  }

  ensureScaffold(host);
  const W = currentWebway(ctx?.A);
  const view = getProjectedView(W, isGM, ST.asPlayer);

  const isPlayerView = !isGM || ST.asPlayer;
  const isDio = ST.level === 2;
  if (isDio) {
    syncActiveDioramaFromWebway(W, isGM);
  }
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
    topSlot.innerHTML = isDio
      ? renderDioramaTopbar({ data: ST.dioramaData, isGM, uiState: ST, undoLen: ST.undo.length, redoLen: ST.redo.length })
      : renderWebwayTopbar({ W, view, isGM, uiState: ST, undoLen: ST.undo.length, redoLen: ST.redo.length });
  }

  const railSlot = host.querySelector(".ww-rail-slot");
  if (railSlot) {
    const prevRail = host.querySelector(".ww-rail");
    const rScroll = prevRail ? prevRail.scrollTop : 0;
    railSlot.innerHTML = isDio
      ? renderDioramaRail({ data: ST.dioramaData, isGM, uiState: ST, undoLen: ST.undo.length, redoLen: ST.redo.length, isCustom: dioIsCustom })
      : renderWebwayRail({ W, isGM, uiState: ST, undoLen: ST.undo.length, redoLen: ST.redo.length });
    const nextRail = host.querySelector(".ww-rail");
    if (nextRail) nextRail.scrollTop = rScroll;
  }

  const strataSlot = host.querySelector(".ww-strata-slot");
  if (strataSlot) {
    strataSlot.innerHTML = isDio ? renderDioramaStrataRail({ visibleStrata: ST.dioramaStrata }) : "";
  }

  const insp = host.querySelector(".ww-insp");
  if (insp) {
    if (isDio) {
      const restore = captureScroll(insp);
      insp.classList.toggle("is-collapsed", Boolean(ST.inspCollapsed));
      insp.innerHTML = renderDioramaInspector({
        data: ST.dioramaData, selectedId: ST.dioramaSelId,
        isGM, asPlayer: ST.asPlayer, uiState: ST, isCustom: dioIsCustom
      });
      restore?.();
    } else {
      const activeSearch = document.activeElement?.matches?.("#wh-sector [data-wwsearch]");
      if (!activeSearch) {
        const restore = captureScroll(insp);
        insp.classList.toggle("is-collapsed", Boolean(ST.inspCollapsed));
        insp.innerHTML = renderWebwayInspector({ W, view, sel: ST.sel, isGM, asPlayer: ST.asPlayer, ctx, uiState: ST });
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
  if (bannerSlot) bannerSlot.innerHTML = isDio ? activeDioramaBannerHtml(ST.dioramaData, isGM) : activeModeBannerHtml(W, isGM);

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
  drawFrame();
  startLoop();
}

/** Главная точка рендера подвкладки Паутины. */
export function renderWebwayTab(el, ctx) {
  const host = el?.querySelector?.(".sx-webway");
  if (!host) return;
  ST.host = host;
  ST.ctx = ctx;
  renderChromeAndCanvas(host, ctx);
}

/** Сфокусироваться на конкретном узле Паутины (обратный переход с карты сектора). */
export function focusWebwayNode(nodeId) {
  if (!nodeId) return;
  const W = currentWebway();
  const node = W.nodes.find(n => n.id === nodeId);
  if (!node) return;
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

// ── Переходы Уровень 1 ↔ Уровень 2 (3D-Диорама Комморрага и узлов) ────────

const waitMs = ms => new Promise(res => setTimeout(res, ms));

/** Подтянуть актуальную 3D-диораму из `W.dioramas` (автоматически синхронизирует Undo, Redo, «Игрок» и правки ГМа). */
function syncActiveDioramaFromWebway(W, isGM, { forceReload = false } = {}) {
  if (!ST.dioramaKey) return null;
  const srcNode = ST.dioramaKey === "commorragh"
    ? null
    : (W?.nodes?.find(n => n.id === ST.dioramaKey) || ST.dioramaSourceNode || null);
  const fullData = resolveOrGenerateDioramaForNode(W, srcNode);
  const viewData = projectDioramaView(fullData, { isGM, asPlayer: ST.asPlayer });
  const sig = `${ST.dataRev}|${ST.dioramaKey}|${isGM ? 1 : 0}|${ST.asPlayer ? 1 : 0}|${JSON.stringify(viewData)}`;
  if (forceReload || sig !== ST.dioramaLoadedSig) {
    ST.dioramaData = viewData;
    ST.dioramaLoadedSig = sig;
    if (ST.diorama?.ok) ST.diorama.loadDiorama(viewData);
    if (ST.dioramaSelId && !viewData.nodes.some(n => n.id === ST.dioramaSelId)) {
      ST.dioramaSelId = "";
    }
    if (ST.dioramaLinkFrom && !viewData.nodes.some(n => n.id === ST.dioramaLinkFrom)) {
      ST.dioramaLinkFrom = "";
    }
  }
  return ST.dioramaData;
}

/** Получить свежую изменяемую копию текущей 3D-диорамы для безопасного редактирования ГМом. */
function editableDiorama() {
  const W = editableWebway();
  const srcNode = ST.dioramaKey === "commorragh"
    ? null
    : (W.nodes.find(n => n.id === ST.dioramaKey) || ST.dioramaSourceNode || null);
  return { W, data: resolveOrGenerateDioramaForNode(W, srcNode) };
}

/** Сохранить отредактированную 3D-диораму в `atlas.webway.dioramas[key]` с поддержкой Undo и синхронизацией игрокам. */
async function persistDiorama(nextDioData, { recordUndo = true } = {}) {
  if (!ST.dioramaKey) return;
  const W = editableWebway();
  if (!W.dioramas || typeof W.dioramas !== "object") W.dioramas = {};
  W.dioramas[ST.dioramaKey] = normalizeDioramaData(nextDioData, ST.dioramaKey);
  ST.dioramaLoadedSig = "";
  await persistWebway(W, { recordUndo });
}

/** Найти ближайший объект диорамы для авто-связи при постановке нового объекта. */
function findNearestDioramaNode(data, x, y, z, maxDist = 42) {
  if (!data?.nodes?.length) return null;
  let best = null, bestD = maxDist;
  for (const n of data.nodes) {
    const d = Math.hypot(n.x - x, (n.y - y) * 0.8, n.z - z);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

async function enterDiorama(nodeOrNull, host) {
  if (ST.transitioning || !host) return;
  ST.transitioning = true;
  const flash = host.querySelector(".ww-warp-flash");
  const animOff = isAnimOff();
  try {
    const W = currentWebway();
    const isGM = Boolean(game.user?.isGM);
    const key = dioramaKeyForNode(nodeOrNull);
    const fullData = resolveOrGenerateDioramaForNode(W, nodeOrNull);
    const data = projectDioramaView(fullData, { isGM, asPlayer: ST.asPlayer });
    if (ST.level === 1 && is3DActive() && !animOff) {
      if (nodeOrNull) {
        const [tx, tz] = ST.cam3d.atlasToWorld(nodeOrNull.x, nodeOrNull.y);
        const ty = nodeWorldY(nodeOrNull, W);
        ST.cam3d.animateTo({ tx, ty, tz, dist: 240 }, 260);
      } else {
        ST.cam3d.animateTo({ tx: 0, ty: 0, tz: 0, dist: 340 }, 260);
      }
      startLoop();
    }
    if (flash && !animOff) {
      flash.classList.add("is-on");
      await waitMs(250);
    }

    const dioCanvas = host.querySelector(".ww-dio-gl");
    if (!ST.diorama && dioCanvas) {
      ST.diorama = new WebwayDioramaWebGL(dioCanvas, {
        onAssetReady: () => { ST.dirtyFrame = true; if (ST.paused || isAnimOff()) drawFrame(); }
      });
    }
    if (!ST.diorama?.ok) {
      ui.notifications?.warn("WebGL2 недоступен — 3D-диорама не может быть открыта.");
      return;
    }

    ST.dioramaKey = key;
    ST.dioramaSourceNode = nodeOrNull ? { ...nodeOrNull } : null;
    ST.diorama.loadDiorama(data);
    ST.dioramaData = data;
    ST.dioramaLoadedSig = `${ST.dataRev}|${key}|${isGM ? 1 : 0}|${ST.asPlayer ? 1 : 0}|${JSON.stringify(data)}`;
    ST.dioramaSelId = "";
    ST.dioramaHovId = "";
    ST.dioramaTool = "select";
    ST.dioramaLinkFrom = "";
    ST.dioramaGhost = null;
    ST.dioramaStrata = new Set(COMMORRAGH_STRATA.map(s => s.id));
    ST.dioramaDysjunction = data.skyMood === "breach";
    ST.dioramaDysjCur = ST.dioramaDysjunction ? 1 : 0;
    ST.dioramaLabelBoxes = [];
    ST.dioZoomOutAcc = 0;
    ST.dioZoomOutAt = 0;
    ST.level = 2;
    ST.drag = null;
    ST.corridorFrom = null;
    ST.draftZone = null;

    const isComm = key === "commorragh";
    if (animOff) {
      ST.dioramaCam.jumpTo({ tx: 0, ty: isComm ? 5 : 3, tz: isComm ? 2 : 0, yaw: 0.68, pitch: isComm ? 0.36 : 0.40, dist: isComm ? 96 : 68 });
      ST.dioramaCam.autoRotate = false;
    } else {
      ST.dioramaCam.jumpTo({ tx: 0, ty: isComm ? 22 : 14, tz: 0, yaw: 0.45, pitch: 0.54, dist: isComm ? 148 : 108 });
      ST.dioramaCam.flyTo({ tx: 0, ty: isComm ? 5 : 3, tz: isComm ? 2 : 0, yaw: 0.68, pitch: isComm ? 0.36 : 0.40, dist: isComm ? 96 : 68 }, 0.85);
    }

    renderChromeAndCanvas(host, ST.ctx);
    if (flash && !animOff) await waitMs(60);
  } finally {
    if (flash) flash.classList.remove("is-on");
    ST.transitioning = false;
  }
}

async function exitDiorama(host) {
  if (ST.transitioning || ST.level !== 2 || !host) return;
  ST.transitioning = true;
  const flash = host.querySelector(".ww-warp-flash");
  const animOff = isAnimOff();
  try {
    if (flash && !animOff) {
      flash.classList.add("is-on");
      await waitMs(220);
    }
    ST.level = 1;
    ST.drag = null;
    ST.dioramaHovId = "";
    ST.dioramaLabelBoxes = [];
    ST.dioZoomOutAcc = 0;
    ST.dioZoomOutAt = 0;
    if (ST.diorama) {
      try { ST.diorama.dispose(); } catch {}
      ST.diorama = null;
      ST.dioramaLoadedSig = "";
    }
    renderChromeAndCanvas(host, ST.ctx);
    if (flash && !animOff) await waitMs(50);
  } finally {
    if (flash) flash.classList.remove("is-on");
    ST.transitioning = false;
  }
}

function selectDioramaNode(nodeId, host, { fly = true } = {}) {
  const n = ST.dioramaData?.nodes?.find(x => x.id === nodeId);
  if (!n) return;
  ST.dioramaSelId = n.id;
  ST.dioramaStrata.add(n.stratum);
  if (fly) {
    const meta = COMMORRAGH_ARCHETYPE_META[n.archetype] || { footprint: 4, height: 12 };
    const sc = n.scale || 1;
    const aimY = n.y + (n.inverted ? -meta.height * 0.25 : meta.height * 0.30) * sc;
    const flyDist = Math.max(20, Math.min(48, Math.max(meta.footprint * 4.2, meta.height * 1.9) * sc));
    ST.dioramaCam.flyTo({ tx: n.x, ty: aimY, tz: n.z, pitch: 0.34, dist: flyDist }, isAnimOff() ? 0.05 : 0.72);
  }
  renderChromeAndCanvas(host, ST.ctx);
}

// ── Переходы в Материум и Карманную Звёздную Систему ─────────────────────

function jumpToMaterium(node) {
  if (!node) return;
  const isGM = Boolean(game.user?.isGM);
  const allowHidden = isGM && !ST.asPlayer;
  const A = atlas();
  if (node.linkedSystemId) {
    const sysActor = game.actors?.get?.(node.linkedSystemId);
    if (sysActor && (allowHidden || sysActor.testUserPermission?.(game.user, 2))) {
      stopWebwayLoop();
      D.returnTab = "";
      D.tab = "map";
      D.layer = "sector";
      D.sel = { kind: "system", id: node.linkedSystemId };
      CB.refresh();
      const pos = A?.pos?.[node.linkedSystemId];
      if (pos) setTimeout(() => centerOn(pos, 950), 40);
      return;
    }
  }
  if (node.linkedWorldId) {
    const w = (A?.worlds || []).find(x => x.id === node.linkedWorldId);
    if (w && (allowHidden || !w.gmOnly)) {
      stopWebwayLoop();
      D.returnTab = "";
      D.tab = "map";
      D.layer = "sector";
      D.sel = { kind: "world", id: w.id };
      CB.refresh();
      setTimeout(() => centerOn([w.x, w.y], 950), 40);
      return;
    }
  }
  ui.notifications?.info("Эти врата пока не привязаны к доступной точке в Материуме.");
}

async function openPocket3D(node) {
  if (!node?.pocketSystemId) return;
  const isGM = Boolean(game.user?.isGM);
  const allowHidden = isGM && !ST.asPlayer;
  const actor = game.actors?.get?.(node.pocketSystemId);
  if (!actor || (!allowHidden && !actor.testUserPermission?.(game.user, 2))) {
    ui.notifications?.warn("Связанная карманная система не найдена или недоступна.");
    return;
  }
  stopWebwayLoop();
  D.returnTab = "webway";
  D.tab = "map";
  D.sel = { kind: "system", id: actor.id };
  await enterSystem(actor.id, { animate: false });
}

function exportWebwayPng(host) {
  try {
    const stage = host.querySelector(".ww-stage");
    const rect = stage?.getBoundingClientRect();
    const w = Math.max(200, Math.round((rect?.width || 1200) * Math.min(2, devicePixelRatio || 1)));
    const h = Math.max(200, Math.round((rect?.height || 720) * Math.min(2, devicePixelRatio || 1)));
    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const ctx = out.getContext("2d");
    if (ST.level === 2) {
      drawFrame();
      const glC = host.querySelector(".ww-dio-gl");
      const ovC = host.querySelector(".ww-ov2d");
      if (glC) ctx.drawImage(glC, 0, 0, w, h);
      if (ovC) ctx.drawImage(ovC, 0, 0, w, h);
    } else if (is3DActive()) {
      drawFrame();
      const glC = host.querySelector(".ww-gl");
      const ovC = host.querySelector(".ww-ov2d");
      if (glC) ctx.drawImage(glC, 0, 0, w, h);
      if (ovC) ctx.drawImage(ovC, 0, 0, w, h);
    } else {
      const c2 = host.querySelector(".ww-canvas");
      if (c2) ctx.drawImage(c2, 0, 0, w, h);
    }
    const a = document.createElement("a");
    a.download = ST.level === 2
      ? `diorama-${ST.dioramaData?.id || "commorragh"}.png`
      : `webway-${activeAtlasId() || "sector"}.png`;
    a.href = out.toDataURL("image/png");
    a.click();
  } catch (err) {
    console.warn("warhammer-dbc | Webway PNG export failed:", err);
  }
}

// ── Интерактивная обвязка 3D и 2D событий ────────────────────────────────

function wireWebwayEvents(host) {
  const stage = host.querySelector(".ww-stage");
  const surfaces = [host.querySelector(".ww-ov2d"), host.querySelector(".ww-canvas")].filter(Boolean);

  const eventCoords = (ev, fresh = false) => {
    const rect = getStageRectCached(stage, fresh);
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    const W = currentWebway();
    if (is3DActive()) {
      configureCam3D(W, stage);
      const [ax, ay] = ST.cam3d.screenToAtlas(sx, sy);
      return { sx, sy, rect, W, world: { x: ax, y: ay } };
    }
    if (!ST.cam2d) ST.cam2d = fitWebwayCamera(W, rect.width, rect.height);
    return { sx, sy, rect, W, world: screenToWebway(sx, sy, ST.cam2d, rect.width, rect.height) };
  };

  const hitTestAt = (sx, sy, world, W, view) => {
    if (is3DActive()) return hitTestWebway3D(sx, sy, ST.cam3d, W, view, ST.webwayLabelBoxes, ST.layers);
    return hitTestWebway(world.x, world.y, view, ST.cam2d?.zoom || 1, ST.layers);
  };

  /** Сбросить фокус с активного поля инспектора перед сменой выделения, чтобы введённый текст не пропал! */
  const flushFocusedInspectorField = async () => {
    const ae = document.activeElement;
    if (!ae || !host.contains(ae) || !game.user?.isGM) return;
    if (ae.type === "range" || ae.type === "checkbox") return;
    if (ST.level === 2) {
      if (ae.dataset?.diofield && ST.dioramaSelId) {
        ae.dataset.wwFlushed = "1";
        ae.blur?.();
        await handleDioramaFieldChange(ae.dataset.diofield, ae);
      } else if (ae.dataset?.dioenv) {
        ae.dataset.wwFlushed = "1";
        ae.blur?.();
        await handleDioramaEnvChange(ae.dataset.dioenv, ae);
      } else if (ae.dataset?.diolinkId && ae.dataset?.diolinkField) {
        ae.dataset.wwFlushed = "1";
        ae.blur?.();
        await handleDioramaLinkFieldChange(ae.dataset.diolinkId, ae.dataset.diolinkField, ae);
      }
      return;
    }
    if (!ae.dataset?.wwfield || !ST.sel) return;
    ae.dataset.wwFlushed = "1";
    ae.blur?.();
    await handleInspectorFieldChange(ae.dataset.wwfield, ae);
  };

  /** Проложить 3D-связь между двумя объектами измерения (Уровень 2). */
  const commitDioramaLink = async (fromId, toId) => {
    if (!fromId || !toId || fromId === toId) {
      ST.dioramaLinkFrom = "";
      renderChromeAndCanvas(host, ST.ctx);
      return false;
    }
    const { data } = editableDiorama();
    const nA = data.nodes.find(n => n.id === fromId);
    const nB = data.nodes.find(n => n.id === toId);
    if (!nA || !nB) { ST.dioramaLinkFrom = ""; return false; }
    const exists = data.links.find(l => (l.fromId === nA.id && l.toId === nB.id) || (l.fromId === nB.id && l.toId === nA.id));
    if (exists) {
      ST.dioramaSelId = nB.id;
      ST.dioramaLinkFrom = ST.dioramaLinkChain !== false ? nB.id : "";
      ui.notifications?.info(`Связь «${nA.name} ↔ ${nB.name}» уже существует.`);
      renderChromeAndCanvas(host, ST.ctx);
      return false;
    }
    const lType = COMMORRAGH_LINK_TYPES[ST.dioramaLinkType] ? ST.dioramaLinkType : "webway";
    data.links.push({
      id: makeDioramaId("dl"),
      fromId: nA.id,
      toId: nB.id,
      type: lType,
      label: COMMORRAGH_LINK_TYPES[lType].name
    });
    ST.dioramaSelId = nB.id;
    ST.dioramaLinkFrom = ST.dioramaLinkChain !== false ? nB.id : "";
    await persistDiorama(data);
    return true;
  };

  /** Создать коридор между двумя узлами (используется и для клик-клик, и для перетаскивания А → Б). */
  const commitCorridorBetween = async (fromId, toId) => {
    if (!fromId || !toId || fromId === toId) {
      ST.corridorFrom = null;
      renderChromeAndCanvas(host, ST.ctx);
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
      renderChromeAndCanvas(host, ST.ctx);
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
      renderChromeAndCanvas(host, ST.ctx);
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
  };

  for (const surf of surfaces) {
    surf.addEventListener("wheel", ev => {
      ev.preventDefault();
      if (ST.level === 2) {
        let dy = Number(ev.deltaY) || 0;
        if (ev.deltaMode === 1) dy *= 28;
        else if (ev.deltaMode === 2) dy *= 160;
        const now = performance.now();
        if (dy > 0 && ST.dioramaCam.dist >= ST.dioramaCam.maxDist * 0.92) {
          if (now - ST.dioZoomOutAt > 900) ST.dioZoomOutAcc = 0;
          ST.dioZoomOutAt = now;
          ST.dioZoomOutAcc += Math.min(180, dy);
          if (ST.dioZoomOutAcc >= 240 && !ST.transitioning) {
            ST.dioZoomOutAcc = 0;
            exitDiorama(host);
            return;
          }
        } else if (dy < 0) {
          ST.dioZoomOutAcc = 0;
        }
        ST.dioramaCam.impulseZoom(ev.deltaY, ev.deltaMode);
        ST.dirtyFrame = true;
        startLoop();
        return;
      }
      const { sx, sy, rect, world } = eventCoords(ev, true);
      if (is3DActive()) {
        // Для 3D-сферы Паутины зум идёт строго вдоль луча взгляда без рывков к плоскости y=0!
        ST.cam3d.impulseZoom(ev.deltaY * 1.25, Number.NaN, Number.NaN, ev.deltaMode);
        ST.dirtyFrame = true;
        startLoop();
        return;
      }
      const factor = ev.deltaY < 0 ? 1.14 : 0.87;
      const nextZoom = Math.max(0.22, Math.min(2.6, ST.cam2d.zoom * factor));
      ST.cam2d = {
        zoom: nextZoom,
        x: world.x - (sx - rect.width * 0.5) / nextZoom,
        y: world.y - (sy - rect.height * 0.5) / nextZoom
      };
      drawFrame();
    }, { passive: false });

    surf.addEventListener("contextmenu", ev => {
      ev.preventDefault();
      if (ST.lastRightDragged) {
        ST.lastRightDragged = false;
        return;
      }
      if (ST.level === 2) {
        if (ST.dioramaLinkFrom) {
          ST.dioramaLinkFrom = "";
          renderChromeAndCanvas(host, ST.ctx);
        } else if (ST.dioramaTool !== "select" && game.user?.isGM && !ST.asPlayer) {
          ST.dioramaTool = "select";
          ST.dioramaGhost = null;
          renderChromeAndCanvas(host, ST.ctx);
        }
        return;
      }
      if (ST.corridorFrom) {
        ST.corridorFrom = null;
        renderChromeAndCanvas(host, ST.ctx);
      } else if (ST.tool !== "select" && game.user?.isGM && !ST.asPlayer) {
        ST.tool = "select";
        ST.ghost3d = null;
        renderChromeAndCanvas(host, ST.ctx);
      }
    });

    surf.addEventListener("pointerdown", async ev => {
      if (ST.level === 2) {
        if (ev.button === 0) await flushFocusedInspectorField();
        const rect = getStageRectCached(stage, true);
        const sx = ev.clientX - rect.left, sy = ev.clientY - rect.top;
        ST.cursorSx = sx;
        ST.cursorSy = sy;
        const isGM2 = Boolean(game.user?.isGM);
        const canEdit2 = Boolean(isGM2 && !ST.asPlayer && ST.dioramaEditMode);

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
          const mode = (canEdit2 && ST.dioramaTool !== "select" && !ev.shiftKey) ? "dio-orbit-right" : "dio-pan";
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
          await commitDioramaLink(ST.dioramaLinkFrom, hId);
          return;
        }

        // Инструмент Уровня 2: Ластик
        if (canEdit2 && ST.dioramaTool === "erase") {
          if (!hId) {
            ST.drag = { mode: "dio-orbit-or-click", sx, sy, lastX: sx, lastY: sy, moved: false };
            surf.setPointerCapture?.(ev.pointerId);
            return;
          }
          await handleWebwayAction("diorama-del-node", { dataset: { id: hId } }, host);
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
        return;
      }
      if (ev.button === 0) await flushFocusedInspectorField();
      const isGM = Boolean(game.user?.isGM);
      const showAll = isGM && !ST.asPlayer;
      const { sx, sy, W, world } = eventCoords(ev, true);
      ST.cursorSx = sx;
      ST.cursorSy = sy;
      ST.cursor = world;
      const view = getProjectedView(W, isGM, ST.asPlayer);

      // ПКМ или Shift+ЛКМ в 3D → орбитальное вращение 360° и наклон камеры!
      if (is3DActive() && (ev.button === 2 || (ev.button === 0 && ev.shiftKey))) {
        ST.lastRightDragged = false;
        ST.drag = { mode: "orbit", sx, sy, lastX: sx, lastY: sy, moved: false, isRight: ev.button === 2 };
        surf.setPointerCapture?.(ev.pointerId);
        surf.classList.add("is-drag");
        return;
      }
      // СКМ (или ПКМ в 2D) → панорамирование
      if (ev.button === 1 || (!is3DActive() && ev.button === 2)) {
        ST.lastRightDragged = false;
        ST.drag = { mode: "pan", sx, sy, lastX: sx, lastY: sy, lastT: performance.now(), camX: ST.cam2d?.x || 0, camY: ST.cam2d?.y || 0, moved: false, isRight: ev.button === 2 };
        surf.setPointerCapture?.(ev.pointerId);
        surf.classList.add("is-drag");
        return;
      }
      if (ev.button !== 0) return;

      const hit = hitTestAt(sx, sy, world, W, view);

      // Режим прокладки маршрута по габариту
      if (ST.pathMode) {
        if (hit?.kind === "node") {
          if (!ST.pathFrom || (ST.pathFrom && ST.pathTo)) {
            ST.pathFrom = hit.id;
            ST.pathTo = null;
            ST.pathResult = null;
          } else if (hit.id !== ST.pathFrom) {
            ST.pathTo = hit.id;
            ST.pathResult = findWebwayPath(W, ST.pathFrom, ST.pathTo, {
              minWidth: ST.pathWidth, isGM, asPlayer: ST.asPlayer
            });
          }
          renderChromeAndCanvas(host, ST.ctx);
        } else {
          ST.drag = { mode: "pan", sx, sy, lastX: sx, lastY: sy, lastT: performance.now(), camX: ST.cam2d?.x || 0, camY: ST.cam2d?.y || 0, moved: false };
          surf.setPointerCapture?.(ev.pointerId);
        }
        return;
      }

      // Инструмент: Узел — ставится ТОЧНО под курсором (без случайных скачков Y и вылетов за горизонт!)
      if (showAll && ST.tool === "node") {
        const editW = editableWebway();
        const kind = ST.nodeKind || "webwayGate";
        const used = new Set(editW.nodes.map(n => n.name));
        if (editW.nodes.some(n => isVaultOfThousandPaths(n))) used.add(VAULT_OF_THOUSAND_PATHS_NAME);
        let sp = null, owner = ST.nodeOwner || "";
        let name = generateNodeName(kind, Math.random, used);
        if (kind === "special") {
          const prof = generateSpecialTerritoryProfile("", Math.random);
          name = prof.name;
          owner = owner || prof.owner;
          sp = {
            archetypeKey: prof.archetypeKey, category: prof.category, icon: prof.icon,
            color: prof.color, halls: prof.halls, mechanics: prof.mechanics, hook: prof.hook
          };
        }
        let nx, ny, nz;
        if (is3DActive()) {
          const pos3 = screenToSafePlacement3D(sx, sy, editW, ST.nodeLayer || "auto");
          nx = pos3.x; ny = pos3.y; nz = pos3.z;
        } else {
          const cw = editW.width || 2200, ch = editW.height || 2200;
          const sphR = webwaySphereRadius(editW);
          nx = Math.max(80, Math.min(cw - 80, Math.round(world.x)));
          ny = Math.max(80, Math.min(ch - 80, Math.round(world.y)));
          nz = ST.nodeLayer === "upper" ? Math.round(sphR * 0.38) : (ST.nodeLayer === "lower" ? Math.round(-sphR * 0.38) : 0);
        }
        const rev = Boolean(ST.newRevealed !== false);
        const newNode = {
          id: makeWebwayId("wn"), kind,
          x: nx, y: ny, z: nz,
          name, stability: kind === "warpRift" ? "breached" : ST.stability,
          owner, deadEnd: kind === "deadEnd", deadEndRevealed: false,
          revealed: rev, gmOnly: false, special: sp
        };
        const nearest = (ST.nodeAutoLink && editW.nodes.length) ? findAutoLinkTarget(editW, nx, ny, nz, 760) : null;
        editW.nodes.push(newNode);
        if (nearest) {
          editW.edges.push({
            id: makeWebwayId("we"), a: nearest.id, b: newNode.id,
            widthClass: ST.corridorWidth || "medium",
            stability: newNode.stability === "breached" ? "breached" : ST.stability,
            isNexusLink: false,
            isDeadEnd: Boolean(nearest.deadEnd || newNode.deadEnd),
            revealed: rev, bend: Math.round(Number(ST.corridorBend) || 0)
          });
        }
        ST.sel = { kind: "node", id: newNode.id };
        await persistWebway(editW);
        return;
      }

      // Инструмент: Коридор — работает И кликом А → Б, И перетаскиванием от А к Б!
      if (showAll && ST.tool === "corridor") {
        if (hit?.kind !== "node") {
          if (ST.corridorFrom) {
            ST.corridorFrom = null;
            renderChromeAndCanvas(host, ST.ctx);
          } else {
            ST.drag = { mode: "pan", sx, sy, lastX: sx, lastY: sy, lastT: performance.now(), camX: ST.cam2d?.x || 0, camY: ST.cam2d?.y || 0, moved: false };
            surf.setPointerCapture?.(ev.pointerId);
            surf.classList.add("is-drag");
          }
          return;
        }
        if (!ST.corridorFrom) {
          ST.corridorFrom = hit.id;
          ST.drag = { mode: "corridorDrag", fromId: hit.id, sx, sy, moved: false };
          surf.setPointerCapture?.(ev.pointerId);
          renderChromeAndCanvas(host, ST.ctx);
          return;
        }
        if (ST.corridorFrom === hit.id) {
          ST.corridorFrom = null;
          renderChromeAndCanvas(host, ST.ctx);
          return;
        }
        await commitCorridorBetween(ST.corridorFrom, hit.id);
        return;
      }

      // Инструмент: Зона — клик ставит стандартную зону, а зажатие и растягивание задаёт точный размер!
      if (showAll && ST.tool === "zone") {
        let zx, zy, zElev;
        if (is3DActive()) {
          const p3 = screenToSafePlacement3D(sx, sy, W, ST.nodeLayer || "auto");
          zx = p3.x; zy = p3.y; zElev = p3.z;
        } else {
          const sphR = webwaySphereRadius(W);
          zx = Math.round(world.x);
          zy = Math.round(world.y);
          zElev = ST.nodeLayer === "upper" ? Math.round(sphR * 0.38) : (ST.nodeLayer === "lower" ? Math.round(-sphR * 0.38) : 0);
        }
        ST.draftZone = { kind: ST.zoneKind, x: zx, y: zy, z: zElev, rx: 180, ry: 140, rot: Number(ST.zoneRot) || 0 };
        ST.drag = { mode: "zoneDraw", sx, sy, startX: zx, startY: zy, planeY: zElev, moved: false };
        surf.setPointerCapture?.(ev.pointerId);
        drawFrame();
        return;
      }

      // Инструмент: Кисть стабильности (1 клик перекрашивает стабильность узла или коридора!)
      if (showAll && ST.tool === "stability") {
        if (!hit || (hit.kind !== "node" && hit.kind !== "edge")) {
          ST.drag = { mode: "pan", sx, sy, lastX: sx, lastY: sy, lastT: performance.now(), camX: ST.cam2d?.x || 0, camY: ST.cam2d?.y || 0, moved: false };
          surf.setPointerCapture?.(ev.pointerId);
          return;
        }
        const editW = editableWebway();
        const target = hit.kind === "node"
          ? editW.nodes.find(x => x.id === hit.id)
          : editW.edges.find(x => x.id === hit.id);
        if (target && target.stability !== ST.stability) {
          target.stability = ST.stability;
          ST.sel = { kind: hit.kind, id: hit.id };
          await persistWebway(editW);
        } else if (target) {
          ST.sel = { kind: hit.kind, id: hit.id };
          renderChromeAndCanvas(host, ST.ctx);
        }
        return;
      }

      // Инструмент: Кисть тумана (чёткое переключение видимости с очисткой gmOnly и уведомлением)
      if (showAll && ST.tool === "fog") {
        if (!hit) {
          ST.drag = { mode: "pan", sx, sy, lastX: sx, lastY: sy, lastT: performance.now(), camX: ST.cam2d?.x || 0, camY: ST.cam2d?.y || 0, moved: false };
          surf.setPointerCapture?.(ev.pointerId);
          return;
        }
        const editW = editableWebway();
        let statusMsg = "";
        if (hit.kind === "node") {
          const rn = editW.nodes.find(x => x.id === hit.id);
          if (rn) {
            if (rn.deadEnd && rn.revealed && !rn.deadEndRevealed) {
              rn.deadEndRevealed = true;
              rn.gmOnly = false;
              statusMsg = `Тупик «${rn.name}»: обрыв раскрыт игрокам.`;
            } else {
              const nextVis = rn.gmOnly ? true : !rn.revealed;
              rn.revealed = nextVis;
              if (nextVis) rn.gmOnly = false;
              else if (rn.deadEnd) rn.deadEndRevealed = false;
              statusMsg = nextVis ? `Узел «${rn.name}» открыт игрокам.` : `Узел «${rn.name}» скрыт под туманом.`;
            }
            ST.sel = { kind: "node", id: rn.id };
            await persistWebway(editW);
          }
        } else if (hit.kind === "edge") {
          const re = editW.edges.find(x => x.id === hit.id);
          if (re) {
            const nextVis = re.gmOnly ? true : !re.revealed;
            re.revealed = nextVis;
            if (nextVis) re.gmOnly = false;
            ST.sel = { kind: "edge", id: re.id };
            statusMsg = nextVis ? "Коридор открыт игрокам." : "Коридор скрыт под туманом.";
            await persistWebway(editW);
          }
        } else if (hit.kind === "zone") {
          const rz = editW.zones.find(x => x.id === hit.id);
          if (rz) {
            const nextVis = rz.gmOnly ? true : !rz.revealed;
            rz.revealed = nextVis;
            if (nextVis) rz.gmOnly = false;
            ST.sel = { kind: "zone", id: rz.id };
            statusMsg = nextVis ? `Зона «${rz.name}» открыта игрокам.` : `Зона «${rz.name}» скрыта под туманом.`;
            await persistWebway(editW);
          }
        }
        if (statusMsg) ui.notifications?.info(statusMsg);
        return;
      }

      // Инструмент: Ластик
      if (showAll && ST.tool === "erase") {
        if (!hit) {
          ST.drag = { mode: "pan", sx, sy, lastX: sx, lastY: sy, lastT: performance.now(), camX: ST.cam2d?.x || 0, camY: ST.cam2d?.y || 0, moved: false };
          surf.setPointerCapture?.(ev.pointerId);
          return;
        }
        const editW = editableWebway();
        deleteItemFromWebway(editW, hit.kind, hit.id);
        if (ST.sel?.id === hit.id) ST.sel = null;
        await persistWebway(editW);
        return;
      }

      // Режим Выбора: выделение, стабильное 3D/2D-перетаскивание узла/зоны (Alt+ЛКМ — высота 3D) или панорамирование
      if (hit) {
        ST.sel = { kind: hit.kind, id: hit.id };
        if (showAll && (hit.kind === "node" || hit.kind === "zone")) {
          const snapW = editableWebway();
          const raw = hit.kind === "node"
            ? snapW.nodes.find(x => x.id === hit.id)
            : snapW.zones.find(x => x.id === hit.id);
          if (raw) {
            const cw = snapW.width || 2200, ch = snapW.height || 2200;
            const planeY = hit.kind === "node"
              ? nodeWorldY(raw, snapW)
              : zoneWorldY(raw, view.nodes, snapW);
            const wx0 = raw.x - cw * 0.5;
            const wz0 = raw.y - ch * 0.5;
            // При пологом наклоне (<52°) тащим в плоскости экрана (объект приклеен к курсору и никогда не улетает за горизонт!)
            const useHoriz3D = is3DActive() && !ev.altKey && Math.abs(ST.cam3d.pitch) >= 52 * DEG;
            let ox = 0, oy = 0, oz = 0;
            if (is3DActive()) {
              if (useHoriz3D) {
                const [ax, ay] = ST.cam3d.screenToAtlas(sx, sy, planeY);
                ox = ax - raw.x; oy = ay - raw.y;
              } else {
                const [px, py, pz] = intersectCameraPlane(ST.cam3d, sx, sy, wx0, planeY, wz0);
                ox = px - wx0; oy = py - planeY; oz = pz - wz0;
              }
            } else {
              ox = world.x - raw.x; oy = world.y - raw.y;
            }
            ST.drag = {
              mode: hit.kind, id: hit.id,
              planeY, wx0, wz0,
              altY: Boolean(ev.altKey && is3DActive()),
              useHoriz3D,
              sx, sy,
              ox, oy, oz,
              moved: false, snapshot: snapW
            };
            surf.setPointerCapture?.(ev.pointerId);
          }
        }
        renderChromeAndCanvas(host, ST.ctx);
      } else {
        ST.sel = null;
        ST.drag = { mode: "pan", sx, sy, lastX: sx, lastY: sy, lastT: performance.now(), camX: ST.cam2d?.x || 0, camY: ST.cam2d?.y || 0, moved: false };
        surf.setPointerCapture?.(ev.pointerId);
        surf.classList.add("is-drag");
        renderChromeAndCanvas(host, ST.ctx);
      }
    });

    surf.addEventListener("pointermove", ev => {
      if (ST.level === 2) {
        const rect = getStageRectCached(stage);
        const sx = ev.clientX - rect.left, sy = ev.clientY - rect.top;
        ST.cursorSx = sx;
        ST.cursorSy = sy;
        const isGM2 = Boolean(game.user?.isGM);
        const canEdit2 = Boolean(isGM2 && !ST.asPlayer && ST.dioramaEditMode);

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
                liveNode.y = Math.max(-48, Math.min(48, Math.round((ST.drag.origY - (sy - ST.drag.sy) / pxPerUnit) * 10) / 10));
              } else {
                const [px, py, pz] = ST.dioramaCam.intersectCameraPlane(sx, sy, ST.drag.origX, ST.drag.origY, ST.drag.origZ);
                liveNode.x = Math.max(-84, Math.min(84, Math.round((px - ST.drag.ox) * 10) / 10));
                liveNode.y = Math.max(-48, Math.min(48, Math.round((py - ST.drag.oy) * 10) / 10));
                liveNode.z = Math.max(-84, Math.min(84, Math.round((pz - ST.drag.oz) * 10) / 10));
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
        return;
      }
      const { sx, sy, W, world } = eventCoords(ev);
      ST.cursor = world;
      ST.cursorSx = sx;
      ST.cursorSy = sy;
      const isGM = Boolean(game.user?.isGM);
      const showAll = isGM && !ST.asPlayer;

      if (ST.drag) {
        if (ST.drag.mode === "orbit" && is3DActive()) {
          const dx = sx - ST.drag.lastX, dy = sy - ST.drag.lastY;
          ST.drag.lastX = sx; ST.drag.lastY = sy;
          ST.cam3d.orbitByPixels(dx, dy);
          ST.camPreset = "";
          if (!ST.drag.moved && Math.hypot(sx - ST.drag.sx, sy - ST.drag.sy) > 4) {
            ST.drag.moved = true;
            if (ST.drag.isRight) ST.lastRightDragged = true;
          }
          ST.dirtyFrame = true;
          if (!ST.raf || ST.paused) drawFrame();
          return;
        }
        if (ST.drag.mode === "pan") {
          if (is3DActive()) {
            const now = performance.now();
            const dt = (now - (ST.drag.lastT || now)) / 1000;
            ST.cam3d.panByScreenDelta(ST.drag.lastX, ST.drag.lastY, sx, sy, dt);
            ST.drag.lastX = sx; ST.drag.lastY = sy; ST.drag.lastT = now;
          } else {
            ST.cam2d.x = ST.drag.camX - (sx - ST.drag.sx) / ST.cam2d.zoom;
            ST.cam2d.y = ST.drag.camY - (sy - ST.drag.sy) / ST.cam2d.zoom;
          }
          if (!ST.drag.moved && Math.hypot(sx - ST.drag.sx, sy - ST.drag.sy) > 4) {
            ST.drag.moved = true;
            if (ST.drag.isRight) ST.lastRightDragged = true;
          }
          ST.dirtyFrame = true;
          if (!ST.raf || ST.paused) drawFrame();
          return;
        }
        if (ST.drag.mode === "corridorDrag") {
          if (!ST.drag.moved && Math.hypot(sx - ST.drag.sx, sy - ST.drag.sy) > 7) {
            ST.drag.moved = true;
          }
          const view = getProjectedView(W, isGM, ST.asPlayer);
          const h = hitTestAt(sx, sy, world, W, view);
          ST.hover = h ? { kind: h.kind, id: h.id } : null;
          ST.dirtyFrame = true;
          if (!ST.raf || ST.paused) drawFrame();
          return;
        }
        if (ST.drag.mode === "zoneDraw" && ST.draftZone) {
          if (Math.hypot(sx - ST.drag.sx, sy - ST.drag.sy) > 8) ST.drag.moved = true;
          if (ST.drag.moved) {
            if (is3DActive()) {
              const cw = W.width || 2200, ch = W.height || 2200;
              const [px, , pz] = intersectCameraPlane(ST.cam3d, sx, sy, ST.drag.startX - cw * 0.5, ST.drag.planeY || 0, ST.drag.startY - ch * 0.5);
              const ax = cw * 0.5 + px, ay = ch * 0.5 + pz;
              ST.draftZone.rx = Math.max(70, Math.min(620, Math.round(Math.abs(ax - ST.drag.startX))));
              ST.draftZone.ry = Math.max(60, Math.min(520, Math.round(Math.abs(ay - ST.drag.startY))));
            } else {
              ST.draftZone.rx = Math.max(70, Math.min(620, Math.round(Math.abs(world.x - ST.drag.startX))));
              ST.draftZone.ry = Math.max(60, Math.min(520, Math.round(Math.abs(world.y - ST.drag.startY))));
            }
          }
          ST.dirtyFrame = true;
          if (!ST.raf || ST.paused) drawFrame();
          return;
        }
        if (ST.drag.mode === "node" || ST.drag.mode === "zone") {
          if (!ST.drag.moved && Math.hypot(sx - (ST.drag.sx ?? sx), sy - (ST.drag.sy ?? sy)) < 5) {
            return;
          }
          const snapW = ST.drag.snapshot;
          const list = ST.drag.mode === "node" ? snapW.nodes : snapW.zones;
          const target = list.find(x => x.id === ST.drag.id);
          if (target) {
            if (is3DActive()) {
              if (ST.drag.altY) {
                // Alt+ЛКМ — чистая регулировка высоты 3D-яруса (Y) по вертикальному движению мыши
                const pxPerUnit = Math.max(0.12, ST.cam3d.vh / (2 * ST.cam3d.tanHalfY * Math.max(250, ST.cam3d.dist)));
                const maxY = Math.round(webwaySphereRadius(snapW) * 0.80);
                target.z = Math.max(-maxY, Math.min(maxY, Math.round(ST.drag.planeY - (sy - ST.drag.sy) / pxPerUnit)));
              } else if (ST.drag.useHoriz3D) {
                const cw = snapW.width || 2200, ch = snapW.height || 2200;
                const [ax, ay] = ST.cam3d.screenToAtlas(sx, sy, ST.drag.planeY || 0);
                const clamped = clampWorldPointInSphere((ax - ST.drag.ox) - cw * 0.5, ST.drag.planeY, (ay - ST.drag.oy) - ch * 0.5, snapW);
                target.x = clamped.x;
                target.y = clamped.y;
                target.z = Math.round(ST.drag.planeY);
              } else {
                // Свободное 3D-перемещение строго в плоскости экрана — объект приклеен к курсору и никогда не улетает!
                const [px, py, pz] = intersectCameraPlane(ST.cam3d, sx, sy, ST.drag.wx0, ST.drag.planeY, ST.drag.wz0);
                const clamped = clampWorldPointInSphere(px - ST.drag.ox, py - ST.drag.oy, pz - ST.drag.oz, snapW);
                target.x = clamped.x;
                target.y = clamped.y;
                target.z = clamped.z;
              }
            } else {
              const cw = snapW.width || 2200, ch = snapW.height || 2200;
              target.x = Math.max(70, Math.min(cw - 70, Math.round(world.x - ST.drag.ox)));
              target.y = Math.max(70, Math.min(ch - 70, Math.round(world.y - ST.drag.oy)));
            }
            ST.drag.moved = true;
            ST.dirtyFrame = true;
            if (!ST.raf || ST.paused) drawFrame(snapW);
          }
          return;
        }
      }

      // Живой призрачный предпросмотр постановки узла (и линии авто-связи) прямо под курсором!
      if (showAll && ST.tool === "node") {
        let gx, gy, gz;
        if (is3DActive()) {
          const p3 = screenToSafePlacement3D(sx, sy, W, ST.nodeLayer || "auto");
          gx = p3.x; gy = p3.y; gz = p3.z;
        } else {
          const sphR = webwaySphereRadius(W);
          gx = Math.round(world.x);
          gy = Math.round(world.y);
          gz = ST.nodeLayer === "upper" ? Math.round(sphR * 0.38) : (ST.nodeLayer === "lower" ? Math.round(-sphR * 0.38) : 0);
        }
        const near = ST.nodeAutoLink ? findAutoLinkTarget(W, gx, gy, gz, 760) : null;
        ST.ghost3d = { x: gx, y: gy, z: gz, autoLinkId: near?.id || "" };
        ST.dirtyFrame = true;
        if (!ST.raf || ST.paused) drawFrame();
        return;
      } else if (ST.ghost3d) {
        ST.ghost3d = null;
      }

      // Троттлинг 3D hover-пикинга (~30 Гц) спасает главный поток на игровых мышках 500–1000 Гц
      const now = performance.now();
      if (!ST.corridorFrom && now - ST.lastHoverAt < 32) return;
      ST.lastHoverAt = now;

      const view = getProjectedView(W, isGM, ST.asPlayer);
      const h = hitTestAt(sx, sy, world, W, view);
      const nextKey = h ? `${h.kind}:${h.id}` : "";
      const prevKey = ST.hover ? `${ST.hover.kind}:${ST.hover.id}` : "";
      if (nextKey !== prevKey || ST.corridorFrom) {
        ST.hover = h ? { kind: h.kind, id: h.id } : null;
        ST.dirtyFrame = true;
        if (!ST.raf || ST.paused) drawFrame();
      }
    });

    surf.addEventListener("pointerleave", () => {
      if (ST.ghost3d || ST.dioramaGhost) {
        ST.ghost3d = null;
        ST.dioramaGhost = null;
        ST.dirtyFrame = true;
        if (!ST.raf || ST.paused) drawFrame();
      }
    });

    const cancelDrag = () => {
      surf.classList.remove("is-drag");
      if (ST.drag || ST.draftZone) {
        ST.drag = null;
        ST.draftZone = null;
        ST.dirtyFrame = true;
        if (!ST.raf || ST.paused) drawFrame();
      }
    };
    surf.addEventListener("pointercancel", cancelDrag);

    surf.addEventListener("pointerup", async ev => {
      surf.classList.remove("is-drag");
      const drag = ST.drag;
      ST.drag = null;
      if (!drag) return;
      if (ST.level === 2) {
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
              await commitDioramaLink(drag.fromId, hId);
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
        return;
      }

      if (drag.mode === "corridorDrag") {
        if (drag.moved) {
          const { sx, sy, W, world } = eventCoords(ev, true);
          const isGM = Boolean(game.user?.isGM);
          const view = getProjectedView(W, isGM, ST.asPlayer);
          const hit = hitTestAt(sx, sy, world, W, view);
          if (hit?.kind === "node" && hit.id !== drag.fromId) {
            await commitCorridorBetween(drag.fromId, hit.id);
          }
        }
        return;
      }

      if (drag.mode === "zoneDraw" && ST.draftZone) {
        const dz = ST.draftZone;
        ST.draftZone = null;
        const editW = editableWebway();
        const def = WEBWAY_ZONE_KINDS[dz.kind] || WEBWAY_ZONE_KINDS.breached;
        const rx = drag.moved ? Math.max(85, Math.round(dz.rx)) : 190;
        const ry = drag.moved ? Math.max(70, Math.round(dz.ry)) : 150;
        const zone = {
          id: makeWebwayId("wz"), kind: dz.kind,
          name: generateZoneName(dz.kind, Math.random),
          x: Math.round(dz.x), y: Math.round(dz.y), z: Math.round(Number(dz.z) || 0),
          rx, ry,
          rot: Number(ST.zoneRot) || 0, veilShift: def.veilShift, enemyMult: def.enemyMult, navMod: def.navMod,
          revealed: Boolean(ST.zoneReveal), gmOnly: false, desc: def.desc
        };
        editW.zones.push(zone);
        ST.sel = { kind: "zone", id: zone.id };
        await persistWebway(editW);
        return;
      }

      if ((drag.mode === "node" || drag.mode === "zone") && drag.moved && drag.snapshot) {
        await persistWebway(drag.snapshot);
      }
    });

    surf.addEventListener("dblclick", async ev => {
      if (ST.level === 2 || ST.transitioning || ST.pathMode) return;
      const isGM = Boolean(game.user?.isGM);
      if (isGM && !ST.asPlayer && ST.tool !== "select") return;
      ev.preventDefault();
      ST.drag = null;
      const { sx, sy, W, world } = eventCoords(ev, true);
      const view = getProjectedView(W, isGM, ST.asPlayer);
      let hit = hitTestAt(sx, sy, world, W, view);
      // Если первый клик уже выбрал узел прямо под курсором, страхуем двойной клик по нему
      if ((!hit || hit.kind !== "node") && ST.sel?.kind === "node") {
        const selNode = view.nodes.find(n => n.id === ST.sel.id);
        if (selNode && is3DActive()) {
          const pr = ST.cam3d.projectAtlas(selNode.x, selNode.y, nodeWorldY(selNode, W) + 12);
          if (pr.visible && Math.hypot(sx - pr.x, sy - pr.y) <= 64) {
            hit = { kind: "node", id: selNode.id, item: selNode };
          }
        }
      }
      if (hit?.kind !== "node" || hit.item._maskedDeadEnd) return;
      if (hit.item.kind === "pocket" && hit.item.pocketSystemId) {
        await openPocket3D(hit.item);
      } else {
        await enterDiorama(hit.item, host);
      }
    });
  }

  // Двойной клик по узлу в списке Досье тоже сразу переносит в его подробную 3D-диораму
  host.addEventListener("dblclick", async ev => {
    if (ST.level === 2 || ST.transitioning) return;
    const itemEl = ev.target.closest('[data-wwact="select-item"][data-kind="node"]');
    if (!itemEl?.dataset?.id) return;
    ev.preventDefault();
    const isGM = Boolean(game.user?.isGM);
    const W = currentWebway();
    const view = getProjectedView(W, isGM, ST.asPlayer);
    const node = view.nodes.find(n => n.id === itemEl.dataset.id);
    if (!node || node._maskedDeadEnd) return;
    if (node.kind === "pocket" && node.pocketSystemId) {
      await openPocket3D(node);
    } else {
      await enterDiorama(node, host);
    }
  });

  // Клики по кнопкам и инструментам внутри `.sx-webway`
  host.addEventListener("click", async ev => {
    const layerEl = ev.target.closest("[data-wwlayer]");
    if (layerEl) {
      ev.preventDefault();
      const k = layerEl.dataset.wwlayer;
      if (k && Object.prototype.hasOwnProperty.call(ST.layers, k)) {
        ST.layers[k] = !ST.layers[k];
        layerEl.classList.toggle("is-off", !ST.layers[k]);
        ST.dirtyFrame = true;
        drawFrame();
      }
      return;
    }

    const dioToolEl = ev.target.closest("[data-diotool]");
    if (dioToolEl) {
      ev.preventDefault();
      ST.dioramaTool = dioToolEl.dataset.diotool || "select";
      ST.dioramaLinkFrom = "";
      ST.dioramaGhost = null;
      if (ST.dioramaTool !== "select") ST.dioramaEditMode = true;
      renderChromeAndCanvas(host, ST.ctx);
      return;
    }

    const toolEl = ev.target.closest("[data-wwtool]");
    if (toolEl) {
      ev.preventDefault();
      ST.tool = toolEl.dataset.wwtool || "select";
      ST.corridorFrom = null;
      ST.pathMode = false;
      renderChromeAndCanvas(host, ST.ctx);
      return;
    }

    const actEl = ev.target.closest("[data-wwact]");
    if (!actEl) return;
    const act = actEl.dataset.wwact;
    if (actEl.tagName === "INPUT" || actEl.tagName === "SELECT") return;
    ev.preventDefault();
    await handleWebwayAction(act, actEl, host);
  });

  // Живой поиск в Досье без потери фокуса инпута + live range label
  host.addEventListener("input", ev => {
    const target = ev.target;
    if (target.dataset?.wwsearch === "1") {
      ST.searchQuery = String(target.value || "");
      const W = currentWebway();
      const isGM = Boolean(game.user?.isGM);
      const view = getProjectedView(W, isGM, ST.asPlayer);
      const resBox = host.querySelector(".ww-overview-results");
      if (resBox) {
        resBox.innerHTML = renderOverviewListsHtml({
          view,
          showAll: Boolean(isGM && !ST.asPlayer),
          filterKey: ST.overviewFilter,
          query: ST.searchQuery
        });
      }
      return;
    }
    if (target.dataset?.wwact === "set-corridor-bend") {
      ST.corridorBend = Math.round(Number(target.value) || 0);
      const bEl = target.closest(".ww-field")?.querySelector("b");
      if (bEl) bEl.textContent = `${ST.corridorBend} px`;
    }
    if (target.dataset?.wwfield === "z" && ST.sel && game.user?.isGM) {
      const zv = Math.round(Number(target.value) || 0);
      const bEl = target.closest(".ww-field")?.querySelector("b");
      if (bEl) bEl.textContent = `${zv > 0 ? `+${zv}` : zv} ед.`;
      const prevW = ST.livePreviewW || editableWebway();
      const list = ST.sel.kind === "node" ? prevW.nodes : (ST.sel.kind === "zone" ? prevW.zones : null);
      const item = list?.find(x => x.id === ST.sel.id);
      if (item) {
        item.z = zv;
        ST.livePreviewW = prevW;
        ST.dirtyFrame = true;
        drawFrame(prevW);
      }
    }
    if (target.dataset?.wwfield === "bend" && ST.sel?.kind === "edge" && game.user?.isGM) {
      const bv = Math.round(Number(target.value) || 0);
      const bEl = target.closest(".ww-field")?.querySelector("b");
      if (bEl) bEl.textContent = `${bv} px`;
      const prevW = ST.livePreviewW || editableWebway();
      const edge = prevW.edges.find(x => x.id === ST.sel.id);
      if (edge) {
        edge.bend = bv;
        ST.livePreviewW = prevW;
        ST.dirtyFrame = true;
        drawFrame(prevW);
      }
    }
    // Живые 60 FPS ползунки 3D-объекта измерения (X / Y / Z / Масштаб / Поворот)
    if (ST.level === 2 && target.dataset?.diofield && ST.dioramaSelId && game.user?.isGM) {
      const df = target.dataset.diofield;
      if (["x", "y", "z", "scale", "rotationDeg"].includes(df)) {
        const liveNode = ST.dioramaData?.nodes?.find(x => x.id === ST.dioramaSelId);
        if (liveNode) {
          const num = Number(target.value);
          if (Number.isFinite(num)) {
            if (df === "rotationDeg") liveNode.rotationY = Math.round((num * DEG) * 100) / 100;
            else liveNode[df] = num;
            const outEl = host.querySelector(`[data-dioval="${df}"]`);
            if (outEl) {
              outEl.textContent = df === "scale" ? `${num.toFixed(2)}×` : (df === "rotationDeg" ? `${Math.round(num)}°` : `${Math.round(num)}`);
            }
            ST.diorama?.syncNodeTransform(liveNode.id);
            ST.dirtyFrame = true;
            if (!ST.raf || ST.paused) drawFrame();
          }
        }
      }
    }
  });

  host.addEventListener("change", async ev => {
    const target = ev.target;
    if (target.dataset?.wwFlushed === "1") {
      delete target.dataset.wwFlushed;
      return;
    }
    if (target.dataset?.wwact) {
      await handleWebwayAction(target.dataset.wwact, target, host);
      return;
    }
    if (ST.level === 2 && game.user?.isGM) {
      if (target.dataset?.diofield && ST.dioramaSelId) {
        await handleDioramaFieldChange(target.dataset.diofield, target);
        return;
      }
      if (target.dataset?.dioenv) {
        await handleDioramaEnvChange(target.dataset.dioenv, target);
        return;
      }
      if (target.dataset?.diolinkId && target.dataset?.diolinkField) {
        await handleDioramaLinkFieldChange(target.dataset.diolinkId, target.dataset.diolinkField, target);
        return;
      }
    }
    const field = target.dataset?.wwfield;
    if (!field || !ST.sel || !game.user?.isGM) return;
    await handleInspectorFieldChange(field, target);
  });
}

async function handleDioramaFieldChange(field, input) {
  if (!ST.dioramaSelId || !ST.dioramaKey) return;
  const { data } = editableDiorama();
  const n = data.nodes.find(x => x.id === ST.dioramaSelId);
  if (!n) return;
  const val = input.type === "checkbox"
    ? Boolean(input.checked)
    : input.type === "number" || input.type === "range"
      ? Number(input.value)
      : String(input.value ?? "");

  if (field === "rotationDeg") {
    const rad = Math.round(((Number(val) || 0) * DEG) * 100) / 100;
    if (Math.abs((n.rotationY || 0) - rad) < 0.005) return;
    n.rotationY = rad;
  } else if (field === "glbFile") {
    const cleanFile = String(val || "").trim();
    if ((n.glbFile || "") === cleanFile) return;
    if (!cleanFile) {
      delete n.glbFile;
      delete n.glbScale;
      delete n.glbYOff;
    } else {
      const preset = DIORAMA_GLB_PRESETS.find(p => p.file === cleanFile);
      n.glbFile = cleanFile;
      n.glbScale = preset?.scale || 9.0;
      n.glbYOff = preset?.yOff ?? -0.5;
    }
  } else if (field === "stratum") {
    const st = COMMORRAGH_STRATA_MAP[val];
    if (!st || n.stratum === st.id) return;
    n.stratum = st.id;
    n.y = st.elevationY;
    ST.dioramaStrata.add(st.id);
  } else if (field === "threatLevel") {
    const tl = Math.max(1, Math.min(5, Math.round(Number(val) || 3)));
    if (n.threatLevel === tl) return;
    n.threatLevel = tl;
  } else {
    if (n[field] === val) return;
    n[field] = val;
  }
  await persistDiorama(data);
}

async function handleDioramaEnvChange(field, input) {
  if (!ST.dioramaKey) return;
  const { data } = editableDiorama();
  const val = input.type === "checkbox" ? Boolean(input.checked) : String(input.value ?? "");
  if (data[field] === val) return;
  data[field] = val;
  if (field === "skyMood") {
    ST.dioramaDysjunction = val === "breach";
  }
  await persistDiorama(data);
}

async function handleDioramaLinkFieldChange(linkId, field, input) {
  if (!ST.dioramaKey || !linkId) return;
  const { data } = editableDiorama();
  const link = data.links.find(l => l.id === linkId);
  if (!link) return;
  const val = String(input.value ?? "").trim();
  if (field === "type" && !COMMORRAGH_LINK_TYPES[val]) return;
  if (link[field] === val) return;
  link[field] = val;
  await persistDiorama(data);
}

function deleteItemFromWebway(W, kind, id) {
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

async function handleInspectorFieldChange(field, input) {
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

const READ_ONLY_ACTIONS = new Set([
  "cam-preset", "cam-tilt", "cam-pause", "export-png", "toggle-engine",
  "fit", "zoom", "select-item", "toggle-path-mode", "set-path-width",
  "clear-path", "set-node-kind", "set-stability", "set-corridor-width",
  "set-zone-kind", "toggle-nexus-brush", "toggle-as-player",
  "toggle-edit-mode", "toggle-insp-collapse", "back-to-overview", "focus-selected",
  "quick-place-node", "route-from-node", "start-corridor-from", "cancel-corridor", "set-overview-filter", "clear-search",
  "set-node-owner", "set-node-layer", "toggle-node-autolink", "toggle-new-revealed", "set-corridor-bend", "toggle-corridor-chain",
  "set-zone-rot", "toggle-zone-reveal",
  "open-generator", "open-special", "term-chat", "jump-materium",
  "export-json", "import-json",
  "create-sector-gate", "open-pocket-3d", "pocket-constructor",
  "open-pocket-sheet", "special-chat",
  "enter-commorragh", "enter-diorama", "enter-diorama-builder", "exit-diorama",
  "diorama-dysjunction", "diorama-labels", "diorama-territories",
  "diorama-reset", "diorama-toggle-stratum", "diorama-select", "diorama-clear-sel",
  "diorama-toggle-edit", "diorama-open-place", "diorama-quick-preset", "diorama-open-generator", "diorama-set-stamp",
  "diorama-set-place-stratum", "diorama-set-place-glb", "diorama-set-place-arch", "diorama-set-place-fac",
  "diorama-toggle-autolink", "diorama-toggle-place-gmonly",
  "diorama-start-link", "diorama-cancel-link", "diorama-set-link-type", "diorama-toggle-link-chain"
]);

async function handleWebwayAction(act, el, host) {
  const isGM = Boolean(game.user?.isGM);
  const W = READ_ONLY_ACTIONS.has(act) ? currentWebway() : editableWebway();

  switch (act) {
    case "enter-commorragh": {
      await enterDiorama(null, host);
      break;
    }
    case "enter-diorama": {
      const nid = el?.dataset?.id || (ST.sel?.kind === "node" ? ST.sel.id : "");
      const node = W.nodes.find(x => x.id === nid) || null;
      await enterDiorama(node, host);
      break;
    }
    case "enter-diorama-builder": {
      if (!isGM || ST.asPlayer) break;
      const nid = el?.dataset?.id || (ST.sel?.kind === "node" ? ST.sel.id : "");
      const node = W.nodes.find(x => x.id === nid) || null;
      await enterDiorama(node, host);
      ST.dioramaEditMode = true;
      renderChromeAndCanvas(host, ST.ctx);
      await handleWebwayAction("diorama-open-generator", null, host);
      break;
    }
    case "exit-diorama": {
      await exitDiorama(host);
      break;
    }
    case "diorama-dysjunction": {
      ST.dioramaDysjunction = !ST.dioramaDysjunction;
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "diorama-labels": {
      ST.dioramaShowLabels = !ST.dioramaShowLabels;
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "diorama-territories": {
      ST.dioramaShowTerritories = !ST.dioramaShowTerritories;
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "diorama-reset": {
      ST.dioramaCam.reset(ST.dioramaData?.id === "commorragh");
      ST.dioramaCam.autoRotate = false;
      ST.dirtyFrame = true;
      startLoop();
      break;
    }
    case "diorama-toggle-stratum": {
      const sid = el?.dataset?.val;
      if (sid) {
        if (ST.dioramaStrata.has(sid)) ST.dioramaStrata.delete(sid);
        else ST.dioramaStrata.add(sid);
        renderChromeAndCanvas(host, ST.ctx);
      }
      break;
    }
    case "diorama-select": {
      const did = el?.dataset?.id;
      if (did) selectDioramaNode(did, host, { fly: true });
      break;
    }
    case "diorama-clear-sel": {
      ST.dioramaSelId = "";
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "diorama-toggle-edit": {
      if (!isGM || ST.asPlayer) break;
      ST.dioramaEditMode = !ST.dioramaEditMode;
      if (!ST.dioramaEditMode) {
        ST.dioramaTool = "select";
        ST.dioramaLinkFrom = "";
        ST.dioramaGhost = null;
      }
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "diorama-open-place": {
      if (!isGM || ST.asPlayer) break;
      ST.dioramaEditMode = true;
      ST.dioramaTool = "place";
      ST.dioramaLinkFrom = "";
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "diorama-open-generator": {
      if (!isGM || ST.asPlayer || !ST.dioramaKey) break;
      const srcNode = ST.dioramaKey === "commorragh"
        ? null
        : (W.nodes.find(n => n.id === ST.dioramaKey) || ST.dioramaSourceNode || null);
      openDioramaGeneratorDialog({
        node: srcNode,
        currentData: ST.dioramaData,
        onGenerated: async (generated, mode) => {
          const { data: cur } = editableDiorama();
          const finalDio = mode === "append" ? mergeDioramaData(cur, generated) : generated;
          ST.dioramaSelId = "";
          ST.dioramaLinkFrom = "";
          ST.dioramaEditMode = true;
          ST.dioramaStrata = new Set(COMMORRAGH_STRATA.map(s => s.id));
          ST.dioramaDysjunction = finalDio.skyMood === "breach";
          await persistDiorama(finalDio);
          ST.dioramaCam.reset(finalDio.nodes.length >= 24);
          ui.notifications?.info(
            mode === "append"
              ? `Район достроен: теперь ${finalDio.nodes.length} зд. и ${finalDio.links.length} связей.`
              : `Узел сгенерирован: ${finalDio.nodes.length} зд. и ${finalDio.links.length} связей.`
          );
        }
      });
      break;
    }
    case "diorama-quick-reroll": {
      if (!isGM || ST.asPlayer || !ST.dioramaKey) break;
      const srcNode = ST.dioramaKey === "commorragh"
        ? null
        : (W.nodes.find(n => n.id === ST.dioramaKey) || ST.dioramaSourceNode || null);
      const preset = inferDioramaPresetForNode(srcNode);
      const seed = `dio-${Math.floor(10000 + Math.random() * 89999)}`;
      const generated = generateDioramaLayout({
        id: ST.dioramaKey,
        title: ST.dioramaData?.title || preset.title,
        subtitle: ST.dioramaData?.subtitle || preset.subtitle,
        biome: preset.biome,
        layout: preset.layout,
        scale: preset.scale,
        seed,
        ensureGate: true,
        ensureSun: true,
        ensurePort: true,
        ensureLandmark: true,
        ensureUnderbelly: preset.biome === "drukhari_subrealm" || preset.scale === "citadel",
        ensureBreach: preset.biome === "warp_breach" || preset.biome === "drukhari_subrealm",
        sourceNode: srcNode
      });
      ST.dioramaSelId = "";
      ST.dioramaLinkFrom = "";
      ST.dioramaStrata = new Set(COMMORRAGH_STRATA.map(s => s.id));
      ST.dioramaDysjunction = generated.skyMood === "breach";
      await persistDiorama(generated);
      ui.notifications?.info(`Узел пересобран (${seed}): ${generated.nodes.length} зд., ${generated.links.length} связей.`);
      break;
    }
    case "diorama-set-stamp": {
      if (!isGM || ST.asPlayer) break;
      const stp = DIORAMA_DISTRICT_STAMPS.find(s => s.key === el?.dataset?.val);
      if (stp) {
        ST.dioramaStampKey = stp.key;
        if (COMMORRAGH_STRATA_MAP[stp.defaultStratum]) ST.dioramaPlaceStratum = stp.defaultStratum;
      }
      ST.dioramaEditMode = true;
      ST.dioramaTool = "stamp";
      ST.dioramaLinkFrom = "";
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "diorama-autoconnect": {
      if (!isGM || ST.asPlayer || !ST.dioramaKey) break;
      const { data } = editableDiorama();
      const added = autoConnectDioramaLinks(data, { density: "balanced", defaultType: ST.dioramaLinkType || "webway" });
      if (added > 0) {
        await persistDiorama(data);
        ui.notifications?.info(`Авто-мосты: проложено связей — ${added}.`);
      } else {
        ui.notifications?.info("Все объекты уже соединены.");
      }
      break;
    }
    case "diorama-relax": {
      if (!isGM || ST.asPlayer || !ST.dioramaKey) break;
      const { data } = editableDiorama();
      const moved = relaxDioramaLayout(data, { iterations: 20, minGap: 15 });
      if (moved > 0) {
        await persistDiorama(data);
        ui.notifications?.info(`Компоновка разведена: смещено объектов — ${moved}.`);
      } else {
        ui.notifications?.info("Перекрывающихся зданий не найдено.");
      }
      break;
    }
    case "diorama-clear-all": {
      if (!isGM || ST.asPlayer || !ST.dioramaKey) break;
      const ok = await WhDialog.confirm({
        title: "Очистить 3D-сцену узла",
        content: "<p>Удалить все объекты и связи из текущего измерения, чтобы застроить его с чистого листа? (<b>Ctrl+Z</b> вернёт всё назад.)</p>",
        yesLabel: "Очистить",
        noLabel: "Отмена"
      });
      if (!ok) break;
      const { data } = editableDiorama();
      data.nodes = [];
      data.links = [];
      ST.dioramaSelId = "";
      ST.dioramaLinkFrom = "";
      await persistDiorama(data);
      ui.notifications?.info("Сцена очищена — можно строить с чистого листа или запустить Генератор.");
      break;
    }
    case "diorama-quick-preset": {
      if (!isGM || ST.asPlayer) break;
      const preset = DIORAMA_QUICK_PRESETS.find(p => p.key === el?.dataset?.val);
      if (preset) {
        ST.dioramaPlaceArchetype = preset.archetype;
        ST.dioramaPlaceGlb = preset.glbFile;
        ST.dioramaPlaceStratum = preset.stratum;
        ST.dioramaPlaceFaction = preset.factionId;
      }
      ST.dioramaEditMode = true;
      ST.dioramaTool = "place";
      ST.dioramaLinkFrom = "";
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "diorama-set-place-stratum": {
      if (COMMORRAGH_STRATA_MAP[el?.dataset?.val]) {
        ST.dioramaPlaceStratum = el.dataset.val;
        renderChromeAndCanvas(host, ST.ctx);
      }
      break;
    }
    case "diorama-set-place-glb": {
      ST.dioramaPlaceGlb = String(el?.value ?? "");
      break;
    }
    case "diorama-set-place-arch": {
      if (COMMORRAGH_ARCHETYPE_META[el?.value]) ST.dioramaPlaceArchetype = el.value;
      break;
    }
    case "diorama-set-place-fac": {
      if (COMMORRAGH_FACTIONS[el?.value]) ST.dioramaPlaceFaction = el.value;
      break;
    }
    case "diorama-toggle-autolink": {
      ST.dioramaAutoLink = Boolean(el?.checked);
      break;
    }
    case "diorama-toggle-place-gmonly": {
      ST.dioramaPlaceGmOnly = Boolean(el?.checked);
      break;
    }
    case "diorama-start-link": {
      if (!isGM || ST.asPlayer) break;
      const did = el?.dataset?.id || ST.dioramaSelId;
      if (!did) break;
      ST.dioramaEditMode = true;
      ST.dioramaTool = "link";
      ST.dioramaLinkFrom = did;
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "diorama-cancel-link": {
      ST.dioramaLinkFrom = "";
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "diorama-set-link-type": {
      if (COMMORRAGH_LINK_TYPES[el?.dataset?.val]) {
        ST.dioramaLinkType = el.dataset.val;
        renderChromeAndCanvas(host, ST.ctx);
      }
      break;
    }
    case "diorama-toggle-link-chain": {
      ST.dioramaLinkChain = Boolean(el?.checked);
      break;
    }
    case "diorama-dup-node": {
      if (!isGM || ST.asPlayer) break;
      const did = el?.dataset?.id || ST.dioramaSelId;
      if (!did) break;
      const { data } = editableDiorama();
      const copy = duplicateDioramaNode(data, did);
      if (copy) {
        ST.dioramaSelId = copy.id;
        await persistDiorama(data);
        ui.notifications?.info(`Создана копия объекта «${copy.name}».`);
      }
      break;
    }
    case "diorama-toggle-gmonly": {
      if (!isGM || ST.asPlayer) break;
      const did = el?.dataset?.id || ST.dioramaSelId;
      if (!did) break;
      const { data } = editableDiorama();
      const n = data.nodes.find(x => x.id === did);
      if (n) {
        n.gmOnly = !n.gmOnly;
        await persistDiorama(data);
        ui.notifications?.info(n.gmOnly ? `«${n.name}» скрыт от игроков.` : `«${n.name}» открыт игрокам.`);
      }
      break;
    }
    case "diorama-del-node": {
      if (!isGM || ST.asPlayer) break;
      const did = el?.dataset?.id || ST.dioramaSelId;
      if (!did) break;
      const { data } = editableDiorama();
      data.nodes = data.nodes.filter(x => x.id !== did);
      data.links = data.links.filter(l => l.fromId !== did && l.toId !== did);
      if (ST.dioramaSelId === did) ST.dioramaSelId = "";
      if (ST.dioramaLinkFrom === did) ST.dioramaLinkFrom = "";
      await persistDiorama(data);
      break;
    }
    case "diorama-del-link": {
      if (!isGM || ST.asPlayer) break;
      const lid = el?.dataset?.id;
      if (!lid) break;
      const { data } = editableDiorama();
      data.links = data.links.filter(l => l.id !== lid);
      await persistDiorama(data);
      break;
    }
    case "diorama-reset-default": {
      if (!isGM || ST.asPlayer || !ST.dioramaKey) break;
      const ok = await WhDialog.confirm({
        title: "Сбросить измерение к исходному",
        content: "<p>Удалить все ручные правки в этой 3D-диораме и восстановить исходную версию?</p>",
        yesLabel: "Сбросить",
        noLabel: "Отмена"
      });
      if (!ok) break;
      if (W.dioramas && W.dioramas[ST.dioramaKey]) {
        delete W.dioramas[ST.dioramaKey];
        ST.dioramaSelId = "";
        ST.dioramaLinkFrom = "";
        ST.dioramaLoadedSig = "";
        await persistWebway(W);
        ui.notifications?.info("Измерение возвращено к исходной конфигурации.");
      }
      break;
    }
    case "toggle-edit-mode": {
      if (!isGM || ST.asPlayer) break;
      ST.editMode = ST.editMode === false;
      if (!ST.editMode) {
        ST.tool = "select";
        ST.corridorFrom = null;
        ST.draftZone = null;
      }
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "toggle-insp-collapse": {
      ST.inspCollapsed = !ST.inspCollapsed;
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "back-to-overview": {
      ST.sel = null;
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "focus-selected": {
      if (!ST.sel) break;
      let pt = null;
      if (ST.sel.kind === "node") pt = W.nodes.find(x => x.id === ST.sel.id);
      else if (ST.sel.kind === "zone") pt = W.zones.find(x => x.id === ST.sel.id);
      else if (ST.sel.kind === "edge") {
        const ed = W.edges.find(x => x.id === ST.sel.id);
        const a = ed && W.nodes.find(x => x.id === ed.a);
        const b = ed && W.nodes.find(x => x.id === ed.b);
        if (a && b) pt = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
      }
      if (pt) {
        if (is3DActive()) {
          const [tx, tz] = ST.cam3d.atlasToWorld(pt.x, pt.y);
          const ty = ST.sel.kind === "node"
            ? nodeWorldY(pt, W)
            : ST.sel.kind === "zone"
              ? zoneWorldY(pt, W.nodes, W)
              : (Number.isFinite(pt.z) ? pt.z : 0);
          ST.cam3d.animateTo({ tx, ty, tz, dist: Math.min(ST.cam3d.dist, 920) }, 380);
          startLoop();
        } else if (ST.cam2d) {
          ST.cam2d.x = pt.x; ST.cam2d.y = pt.y;
          drawFrame();
        }
      }
      break;
    }
    case "quick-place-node": {
      if (!isGM || ST.asPlayer) break;
      ST.editMode = true;
      ST.tool = "node";
      ST.pathMode = false;
      ST.corridorFrom = null;
      ST.nodeKind = WEBWAY_NODE_KINDS[el.dataset.val] ? el.dataset.val : "webwayGate";
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "set-node-owner": {
      ST.nodeOwner = el.value && WEBWAY_OWNERS[el.value] ? el.value : "";
      break;
    }
    case "toggle-node-autolink": {
      ST.nodeAutoLink = Boolean(el.checked);
      break;
    }
    case "toggle-new-revealed": {
      ST.newRevealed = Boolean(el.checked);
      break;
    }
    case "start-corridor-from": {
      if (!isGM || ST.asPlayer) break;
      const nid = el?.dataset?.id || (ST.sel?.kind === "node" ? ST.sel.id : "");
      if (!nid) break;
      ST.editMode = true;
      ST.tool = "corridor";
      ST.pathMode = false;
      ST.corridorFrom = nid;
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "cancel-corridor": {
      ST.corridorFrom = null;
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "set-corridor-bend": {
      ST.corridorBend = Math.max(-140, Math.min(140, Math.round(Number(el.value) || 0)));
      break;
    }
    case "toggle-corridor-chain": {
      ST.corridorChain = Boolean(el.checked);
      break;
    }
    case "set-zone-rot": {
      ST.zoneRot = Number(el.dataset.val) || 0;
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "toggle-zone-reveal": {
      ST.zoneReveal = Boolean(el.checked);
      break;
    }
    case "set-overview-filter": {
      ST.overviewFilter = el.dataset.val || "all";
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "clear-search": {
      ST.searchQuery = "";
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "duplicate-node": {
      if (!isGM) break;
      const nid = el?.dataset?.id || (ST.sel?.kind === "node" ? ST.sel.id : "");
      const cloned = duplicateWebwayNode(W, nid);
      if (cloned) {
        ST.sel = { kind: "node", id: cloned.id };
        await persistWebway(W);
        ui.notifications?.info(`Создана копия узла «${cloned.name}».`);
      }
      break;
    }
    case "quick-toggle-fog": {
      if (!isGM || !ST.sel) break;
      const list = ST.sel.kind === "node" ? W.nodes : (ST.sel.kind === "edge" ? W.edges : W.zones);
      const item = list.find(x => x.id === ST.sel.id);
      if (item) {
        const nextVis = item.gmOnly ? true : !item.revealed;
        item.revealed = nextVis;
        if (nextVis) item.gmOnly = false;
        else if (ST.sel.kind === "node" && item.deadEnd) item.deadEndRevealed = false;
        await persistWebway(W);
      }
      break;
    }
    case "quick-set-stability": {
      if (!isGM || !ST.sel || !WEBWAY_STABILITY[el.dataset.val]) break;
      const list = ST.sel.kind === "node" ? W.nodes : (ST.sel.kind === "edge" ? W.edges : null);
      const item = list?.find(x => x.id === ST.sel.id);
      if (item && item.stability !== el.dataset.val) {
        item.stability = el.dataset.val;
        await persistWebway(W);
      }
      break;
    }
    case "route-from-node": {
      const nid = el?.dataset?.id || (ST.sel?.kind === "node" ? ST.sel.id : "");
      if (!nid) break;
      ST.pathMode = true;
      ST.pathFrom = nid;
      ST.pathTo = null;
      ST.pathResult = null;
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "reveal-dead-ends": {
      if (!isGM) break;
      let cnt = 0;
      for (const n of W.nodes) {
        if (n.deadEnd && !n.deadEndRevealed) { n.deadEndRevealed = true; cnt++; }
      }
      await persistWebway(W);
      ui.notifications?.info(cnt ? `Раскрыто тупиков для игроков: ${cnt}.` : "Все тупики уже раскрыты.");
      break;
    }
    case "relax-layout": {
      if (!isGM) break;
      const moved = relaxWebwayLayout(W);
      await persistWebway(W);
      ui.notifications?.info(moved ? `Узлы Паутины бережно раздвинуты (${moved}).` : "Узлы уже расположены свободно.");
      break;
    }
    case "distribute-sphere": {
      if (!isGM) break;
      const cnt = distributeWebwayInSphere(W);
      ST.cam3dFitted = false;
      ST.cam2d = null;
      await persistWebway(W);
      ui.notifications?.info(cnt ? `Узлы распределены по всему 3D-шару (${cnt}).` : "Нет узлов для распределения.");
      break;
    }
    case "set-canvas-size": {
      if (!isGM) break;
      const nextW = Math.max(1600, Math.min(6000, Number(el.dataset.w) || 2400));
      const nextH = Math.max(1000, Math.min(4000, Number(el.dataset.h) || 1500));
      if (nextW === W.width && nextH === W.height) break;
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
      break;
    }
    case "cam-preset": {
      if (!is3DActive()) break;
      const preset = el.dataset.val || "overview";
      ST.camPreset = preset;
      if (preset === "cinematic") {
        const fit = computeWebwayFit3D(W, { pitch: 12 * DEG, yaw: -26 * DEG });
        ST.cam3d.animateTo({ ...fit, dist: Math.max(ST.cam3d.minDist, fit.dist * 0.62) }, 520);
      } else if (preset === "top") {
        const fit = computeWebwayFit3D(W, { pitch: 84 * DEG, yaw: 0 });
        ST.cam3d.animateTo(fit, 460);
      } else {
        const fit = computeWebwayFit3D(W, { pitch: 20 * DEG, yaw: -18 * DEG });
        ST.cam3d.animateTo(fit, 480);
      }
      syncStageCtlButtons(host);
      startLoop();
      break;
    }
    case "cam-tilt": {
      if (!is3DActive()) break;
      const isFlat = ST.cam3d.pitch > 82 * DEG;
      if (isFlat) {
        ST.camPreset = "overview";
        ST.cam3d.animateTo({ pitch: ST.savedPitch || 52 * DEG, yaw: -16 * DEG }, 420);
      } else {
        ST.savedPitch = ST.cam3d.pitch;
        ST.camPreset = "top";
        ST.cam3d.animateTo({ pitch: MAX_PITCH, yaw: 0 }, 420);
      }
      syncStageCtlButtons(host);
      startLoop();
      break;
    }
    case "cam-pause": {
      ST.paused = !ST.paused;
      syncStageCtlButtons(host);
      break;
    }
    case "export-png": {
      exportWebwayPng(host);
      break;
    }
    case "toggle-engine": {
      if (!ST.mode3d && !ST.gl?.ok) {
        ui.notifications?.warn("WebGL2 недоступен в этом браузере — используется 2D-режим.");
        break;
      }
      ST.mode3d = !ST.mode3d;
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "fit": {
      if (is3DActive()) {
        const fit = computeWebwayFit3D(W, { pitch: ST.cam3d.pitch, yaw: ST.cam3d.yaw });
        ST.cam3d.animateTo(fit, 420);
        startLoop();
      } else {
        const stage = host.querySelector(".ww-stage");
        const rect = stage?.getBoundingClientRect();
        ST.cam2d = fitWebwayCamera(W, rect?.width || 900, rect?.height || 600);
        drawFrame();
      }
      break;
    }
    case "zoom": {
      const f = Number(el.dataset.val) || 1;
      if (is3DActive()) {
        const nextDist = Math.max(ST.cam3d.minDist, Math.min(ST.cam3d.maxDist, ST.cam3d.dist / f));
        ST.cam3d.animateTo({ dist: nextDist }, 220);
        startLoop();
      } else if (ST.cam2d) {
        ST.cam2d.zoom = Math.max(0.22, Math.min(2.6, ST.cam2d.zoom * f));
        drawFrame();
      }
      break;
    }
    case "select-item": {
      const kind = el.dataset.kind;
      const id = el.dataset.id;
      if (!kind || !id) break;
      ST.sel = { kind, id };
      const pt = kind === "node"
        ? W.nodes.find(x => x.id === id)
        : kind === "zone"
          ? W.zones.find(x => x.id === id)
          : null;
      if (pt) {
        if (is3DActive()) {
          const [tx, tz] = ST.cam3d.atlasToWorld(pt.x, pt.y);
          const ty = kind === "node" ? nodeWorldY(pt, W) : zoneWorldY(pt, W.nodes, W);
          ST.cam3d.animateTo({ tx, ty, tz, dist: Math.min(ST.cam3d.dist, 1080) }, 380);
        } else if (ST.cam2d) {
          ST.cam2d.x = pt.x; ST.cam2d.y = pt.y;
        }
      }
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "toggle-path-mode": {
      ST.pathMode = !ST.pathMode;
      ST.pathFrom = null;
      ST.pathTo = null;
      ST.pathResult = null;
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "set-path-width": {
      ST.pathWidth = CORRIDOR_WIDTHS[el.dataset.val] ? el.dataset.val : "narrow";
      if (ST.pathFrom && ST.pathTo) {
        ST.pathResult = findWebwayPath(W, ST.pathFrom, ST.pathTo, {
          minWidth: ST.pathWidth, isGM, asPlayer: ST.asPlayer
        });
      }
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "clear-path": {
      ST.pathFrom = null;
      ST.pathTo = null;
      ST.pathResult = null;
      renderChromeAndCanvas(host, ST.ctx);
      break;
    }
    case "set-node-kind":
      ST.nodeKind = WEBWAY_NODE_KINDS[el.dataset.val] ? el.dataset.val : "webwayGate";
      renderChromeAndCanvas(host, ST.ctx);
      break;
    case "set-node-layer":
      ST.nodeLayer = ["auto", "upper", "mid", "lower"].includes(el.dataset.val) ? el.dataset.val : "auto";
      renderChromeAndCanvas(host, ST.ctx);
      break;
    case "set-stability":
      ST.stability = WEBWAY_STABILITY[el.dataset.val] ? el.dataset.val : "stable";
      renderChromeAndCanvas(host, ST.ctx);
      break;
    case "set-corridor-width":
      ST.corridorWidth = CORRIDOR_WIDTHS[el.dataset.val] ? el.dataset.val : "medium";
      renderChromeAndCanvas(host, ST.ctx);
      break;
    case "set-zone-kind":
      ST.zoneKind = WEBWAY_ZONE_KINDS[el.dataset.val] ? el.dataset.val : "breached";
      renderChromeAndCanvas(host, ST.ctx);
      break;
    case "toggle-nexus-brush":
      ST.corridorNexus = Boolean(el.checked);
      renderChromeAndCanvas(host, ST.ctx);
      break;
    case "toggle-as-player":
      if (!isGM) break;
      ST.asPlayer = !ST.asPlayer;
      ST.corridorFrom = null;
      if (ST.pathFrom && ST.pathTo) {
        ST.pathResult = findWebwayPath(W, ST.pathFrom, ST.pathTo, {
          minWidth: ST.pathWidth, isGM, asPlayer: ST.asPlayer
        });
      }
      renderChromeAndCanvas(host, ST.ctx);
      break;
    case "toggle-enabled":
      if (!isGM) break;
      W.enabled = W.enabled === false;
      await persistWebway(W);
      ui.notifications?.info(W.enabled ? "Подвкладка «Паутина» открыта для игроков." : "Подвкладка «Паутина» скрыта от игроков.");
      break;
    case "undo": {
      if (!isGM || !ST.undo.length) break;
      const prev = JSON.parse(ST.undo.pop());
      ST.redo.push(JSON.stringify(W));
      await persistWebway(prev, { recordUndo: false });
      break;
    }
    case "redo": {
      if (!isGM || !ST.redo.length) break;
      const next = JSON.parse(ST.redo.pop());
      ST.undo.push(JSON.stringify(W));
      await persistWebway(next, { recordUndo: false });
      break;
    }
    case "open-generator": {
      if (!isGM) break;
      openWebwayGeneratorDialog({
        ctx: ST.ctx,
        currentWebway: W,
        onGenerated: async nextW => {
          ST.sel = null;
          ST.cam2d = null;
          ST.cam3dFitted = false;
          await persistWebway(nextW);
          ui.notifications?.info(`Паутина сгенерирована: ${nextW.nodes.length} узлов, ${nextW.edges.length} коридоров, ${nextW.zones.length} зон.`);
        }
      });
      break;
    }
    case "export-json": {
      if (!isGM) break;
      const { openSectorExportDialog } = await import("../sector-transfer-ui.mjs");
      await openSectorExportDialog({ defaultScope: "webway" });
      break;
    }
    case "import-json": {
      if (!isGM) break;
      const { openSectorImportDialog } = await import("../sector-transfer-ui.mjs");
      await openSectorImportDialog({
        defaultTarget: "webway",
        onAfterImport: async () => {
          ST.sel = null;
          ST.cam2d = null;
          ST.cam3dFitted = false;
          ST.pathFrom = null;
          ST.pathTo = null;
          ST.pathResult = null;
          invalidateWebwayCache();
          if (ST.host) renderChromeAndCanvas(ST.host, ST.ctx);
        }
      });
      break;
    }
    case "open-special": {
      if (!isGM) break;
      openSpecialTerritoryDialog({
        onCreate: async prof => {
          const freshW = editableWebway();
          const [cx, cy] = is3DActive()
            ? ST.cam3d.worldToAtlas(ST.cam3d.tx, ST.cam3d.tz)
            : [ST.cam2d?.x ?? freshW.width * 0.5, ST.cam2d?.y ?? freshW.height * 0.5];
          const node = {
            id: makeWebwayId("wn"), kind: "special",
            x: Math.round(cx + (Math.random() - 0.5) * 140),
            y: Math.round(cy + (Math.random() - 0.5) * 120),
            z: Math.round(is3DActive() ? (ST.cam3d.ty || 0) : 0),
            name: prof.name, stability: prof.stability || "stable",
            owner: prof.owner || "abandoned", revealed: Boolean(ST.newRevealed !== false),
            special: {
              archetypeKey: prof.archetypeKey, category: prof.category, icon: prof.icon,
              color: prof.color, halls: prof.halls, mechanics: prof.mechanics, hook: prof.hook
            }
          };
          freshW.nodes.push(node);
          ST.sel = { kind: "node", id: node.id };
          await persistWebway(freshW);
          ui.notifications?.info(`Добавлена особая территория: ${prof.category} «${prof.name}».`);
        }
      });
      break;
    }
    case "import-sector-gates": {
      if (!isGM) break;
      const cands = scanSectorGateCandidates(ST.ctx?.systems || []);
      const existing = new Set(W.nodes.map(n => n.linkedSystemId).filter(Boolean));
      const toAdd = cands.filter(c => !existing.has(c.systemId)).slice(0, 8);
      if (!toAdd.length) {
        ui.notifications?.info("Все найденные врата и системы сектора уже связаны с Паутиной.");
        break;
      }
      const wasEmpty = !W.nodes.length;
      const cx = W.width * 0.5, cy = W.height * 0.5;
      const rx = W.width * 0.36, ry = W.height * 0.34;
      toAdd.forEach((c, idx) => {
        const a = (idx / toAdd.length) * Math.PI * 2 - Math.PI * 0.5;
        W.nodes.push({
          id: makeWebwayId("wn"), kind: c.suggestedKind,
          x: Math.round(cx + Math.cos(a) * rx), y: Math.round(cy + Math.sin(a) * ry),
          z: 0,
          name: c.bodyName ? `${c.bodyName} (${c.systemName})` : `Врата ${c.systemName}`,
          stability: c.suggestedKind === "warpRift" ? "breached" : "stable",
          linkedSystemId: c.systemId, linkedBodyId: c.bodyId || "", revealed: Boolean(ST.newRevealed !== false)
        });
      });
      if (wasEmpty) { ST.cam3dFitted = false; ST.cam2d = null; }
      await persistWebway(W);
      ui.notifications?.info(`Импортировано точек входа из сектора: ${toAdd.length}.`);
      break;
    }
    case "auto-link-nexuses": {
      if (!isGM) break;
      const nexuses = W.nodes.filter(n => n.kind === "nexus");
      const gates = W.nodes.filter(n => n.kind === "webwayGate");
      if (!nexuses.length || !gates.length) {
        ui.notifications?.warn("Нужна хотя бы одна Нексус-зона и хотя бы одни Врата в Паутину (варп-разломы и дольмены не подключаются).");
        break;
      }
      const pairSet = new Set(W.edges.map(e => e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`));
      let added = 0;
      for (const nex of nexuses) {
        for (const g of gates) {
          if (!canConnectNexusLink(nex, g)) continue;
          const pk = nex.id < g.id ? `${nex.id}|${g.id}` : `${g.id}|${nex.id}`;
          if (pairSet.has(pk)) continue;
          pairSet.add(pk);
          W.edges.push({
            id: makeWebwayId("we"), a: nex.id, b: g.id, widthClass: "giant",
            stability: "stable", isNexusLink: true, revealed: false, bend: 26
          });
          added++;
        }
      }
      await persistWebway(W);
      ui.notifications?.info(`Создано скрытых Нексус-связей с Вратами в Паутину: ${added}.`);
      break;
    }
    case "nexus-link-all": {
      if (!isGM) break;
      const nex = W.nodes.find(n => n.id === el.dataset.id && n.kind === "nexus");
      if (!nex) break;
      const gates = W.nodes.filter(n => canConnectNexusLink(nex, n));
      const pairSet = new Set(W.edges.map(e => e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`));
      let added = 0;
      for (const g of gates) {
        const pk = nex.id < g.id ? `${nex.id}|${g.id}` : `${g.id}|${nex.id}`;
        if (pairSet.has(pk)) continue;
        pairSet.add(pk);
        W.edges.push({
          id: makeWebwayId("we"), a: nex.id, b: g.id, widthClass: "giant",
          stability: "stable", isNexusLink: true, revealed: false, bend: 24
        });
        added++;
      }
      await persistWebway(W);
      ui.notifications?.info(`К Нексусу подключено врат: ${added} (варп-разломы и дольмены исключены).`);
      break;
    }
    case "sync-zone-stability": {
      if (!isGM) break;
      const badZones = W.zones.filter(z => z.kind === "breached" || z.kind === "warpTear");
      const goodZones = W.zones.filter(z => z.kind === "stable");
      let changedNodes = 0, changedEdges = 0;
      const byId = new Map(W.nodes.map(n => [n.id, n]));
      for (const n of W.nodes) {
        if (n.kind === "warpRift") continue;
        const inBad = badZones.some(z => pointInWebwayZone(n.x, n.y, z));
        const inGood = goodZones.some(z => pointInWebwayZone(n.x, n.y, z));
        const nextSt = inBad ? "breached" : (inGood ? "stable" : n.stability);
        if (nextSt !== n.stability) { n.stability = nextSt; changedNodes++; }
      }
      for (const e of W.edges) {
        if (e.isNexusLink || e.stability === "sealed") continue;
        const nA = byId.get(e.a), nB = byId.get(e.b);
        if (!nA || !nB) continue;
        const mx = (nA.x + nB.x) * 0.5, my = (nA.y + nB.y) * 0.5;
        const inBad = badZones.some(z => pointInWebwayZone(mx, my, z))
          || nA.stability === "breached" || nB.stability === "breached";
        const inGood = !inBad && (goodZones.some(z => pointInWebwayZone(mx, my, z))
          || (nA.stability === "stable" && nB.stability === "stable"));
        const nextSt = inBad ? "breached" : (inGood ? "stable" : e.stability);
        if (nextSt !== e.stability) { e.stability = nextSt; changedEdges++; }
      }
      await persistWebway(W);
      ui.notifications?.info(`Стабильность синхронизирована с зонами (узлов: ${changedNodes}, коридоров: ${changedEdges}).`);
      break;
    }
    case "reveal-all":
      if (!isGM) break;
      for (const n of W.nodes) { n.revealed = true; n.gmOnly = false; }
      for (const e of W.edges) { if (!e.isNexusLink) { e.revealed = true; e.gmOnly = false; } }
      for (const z of W.zones) { z.revealed = true; z.gmOnly = false; }
      await persistWebway(W);
      ui.notifications?.info("Все обычные узлы, коридоры и зоны открыты игрокам (нексус-линии и обрывы тупиков сохранены в тайне).");
      break;
    case "hide-all":
      if (!isGM) break;
      for (const n of W.nodes) { n.revealed = false; n.scoutedByTerminal = false; n.deadEndRevealed = false; }
      for (const e of W.edges) { e.revealed = false; e.scoutedByTerminal = false; }
      for (const z of W.zones) { z.revealed = false; }
      await persistWebway(W);
      ui.notifications?.info("Вся Паутина скрыта под туманом войны.");
      break;
    case "clear-webway": {
      if (!isGM) break;
      if (W.nodes.length || W.edges.length || W.zones.length) {
        const ok = await WhDialog.confirm({
          title: "Очистить Паутину сектора?",
          content: `<p>Удалить все узлы (${W.nodes.length}), коридоры (${W.edges.length}) и зоны (${W.zones.length}) Паутины текущего сектора? Действие можно отменить через Undo.</p>`
        });
        if (!ok) break;
      }
      ST.sel = null;
      ST.pathFrom = null;
      ST.pathTo = null;
      ST.pathResult = null;
      ST.cam2d = null;
      ST.cam3dFitted = false;
      await persistWebway(blankWebway());
      ui.notifications?.info("Карта Паутины текущего сектора очищена.");
      break;
    }
    case "delete-selected":
      if (!isGM || !ST.sel) break;
      deleteItemFromWebway(W, ST.sel.kind, ST.sel.id);
      if (ST.pathFrom === ST.sel.id || ST.pathTo === ST.sel.id) {
        ST.pathFrom = null; ST.pathTo = null; ST.pathResult = null;
      }
      ST.sel = null;
      await persistWebway(W);
      break;
    case "term-collect": {
      if (!isGM) break;
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "terminal");
      if (!n) break;
      const hops = Math.max(1, Math.min(4, Number(el.dataset.hops) || 2));
      const { nodeIds, edgeIds } = autoCollectTerminalIntel(W, n.id, hops);
      n.intelNodeIds = nodeIds;
      n.intelEdgeIds = edgeIds;
      await persistWebway(W);
      ui.notifications?.info(`Терминал собрал разведданные (${hops} перех.): ${edgeIds.length} кор., ${nodeIds.length} узл.`);
      break;
    }
    case "term-toggle-edge": {
      if (!isGM) break;
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "terminal");
      const eid = el.dataset.edge;
      if (!n || !eid) break;
      const eSet = new Set(n.intelEdgeIds || []);
      if (el.checked) eSet.add(eid);
      else eSet.delete(eid);
      // Пересчитываем привязанные узлы строго из актуальных отмеченных коридоров (без сирот, тупиков и gmOnly)
      const byId = new Map(W.nodes.map(x => [x.id, x]));
      const nSet = new Set();
      for (const e of W.edges) {
        if (!eSet.has(e.id) || e.isNexusLink) continue;
        const a = byId.get(e.a), b = byId.get(e.b);
        if (a && a.id !== n.id && !a.deadEnd && !a.gmOnly) nSet.add(a.id);
        if (b && b.id !== n.id && !b.deadEnd && !b.gmOnly) nSet.add(b.id);
      }
      n.intelEdgeIds = [...eSet];
      n.intelNodeIds = [...nSet];
      await persistWebway(W);
      break;
    }
    case "term-grant": {
      if (!isGM) break;
      const res = revealTerminalIntel(W, el.dataset.id);
      await persistWebway(W);
      ui.notifications?.info(`Игрокам переданы разведданные терминала: открыто коридоров — ${res.edgesRevealed}, узлов — ${res.nodesRevealed}.`);
      break;
    }
    case "term-chat": {
      if (!isGM) break;
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "terminal");
      if (!n) break;
      const byId = new Map(W.nodes.map(x => [x.id, x]));
      const names = (n.intelNodeIds || []).map(id => byId.get(id)?.name).filter(Boolean);
      await postWebwayChatCard({
        title: `Разведданные: ${n.name}`,
        subtitle: "Терминал Паутины · Дешифровка маршрутов",
        badges: [`Коридоров: ${(n.intelEdgeIds || []).length}`, `Узлов: ${names.length}`],
        lines: [
          names.length
            ? `<b>Считанные ориентиры:</b> ${names.map(x => esc(x)).join(", ")}.`
            : "Навигационный кристалл передал схему ближайших переходов.",
          "Оставшиеся ответвления и возможные тупики придётся исследовать лично."
        ]
      });
      break;
    }
    case "jump-materium": {
      const n = W.nodes.find(x => x.id === el.dataset.id);
      jumpToMaterium(n);
      break;
    }
    case "create-sector-gate": {
      if (!isGM) break;
      const n = W.nodes.find(x => x.id === el.dataset.id);
      if (!n) break;
      const targetNodeId = n.id;
      openCreateSectorGateDialog({
        node: n, ctx: ST.ctx,
        onCreated: async worldEntry => {
          const freshW = editableWebway();
          const fn = freshW.nodes.find(x => x.id === targetNodeId);
          if (fn) fn.linkedWorldId = worldEntry.id;
          await persistWebway(freshW, {
            mutateAtlas: A => {
              A.worlds = Array.isArray(A.worlds) ? [...A.worlds, worldEntry] : [worldEntry];
            }
          });
          ui.notifications?.info(`На карте сектора созданы уникальные врата «${worldEntry.name}» (${worldEntry.x}, ${worldEntry.y}).`);
        }
      });
      break;
    }
    case "gen-pocket-sys": {
      if (!isGM) break;
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "pocket");
      if (!n) break;
      const actor = await generatePocketStarSystem({ node: n, sectorName: ST.ctx?.sectorName || "Паутина" });
      if (actor) {
        n.pocketSystemId = actor.id;
        await persistWebway(W);
      }
      break;
    }
    case "open-pocket-3d": {
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "pocket");
      await openPocket3D(n);
      break;
    }
    case "pocket-constructor": {
      if (!isGM) break;
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "pocket");
      const actor = n?.pocketSystemId ? game.actors?.get?.(n.pocketSystemId) : null;
      if (!actor) break;
      const { openGenerateSystemDialog } = await import("../../../sheets/star-system/generator-dialog.mjs");
      openGenerateSystemDialog(actor);
      break;
    }
    case "open-pocket-sheet": {
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "pocket");
      const actor = n?.pocketSystemId ? game.actors?.get?.(n.pocketSystemId) : null;
      if (actor && ((isGM && !ST.asPlayer) || actor.testUserPermission?.(game.user, 2))) {
        actor.sheet?.render?.(true);
      }
      break;
    }
    case "reroll-special": {
      if (!isGM) break;
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "special");
      if (!n) break;
      const prof = generateSpecialTerritoryProfile(n.special?.archetypeKey || "", Math.random);
      n.name = prof.name;
      n.owner = prof.owner;
      n.special = {
        archetypeKey: prof.archetypeKey, category: prof.category, icon: prof.icon,
        color: prof.color, halls: prof.halls, mechanics: prof.mechanics, hook: prof.hook
      };
      await persistWebway(W);
      break;
    }
    case "special-chat": {
      if (!isGM) break;
      const n = W.nodes.find(x => x.id === el.dataset.id && x.kind === "special");
      if (!n?.special) break;
      await postWebwayChatCard({
        title: n.name,
        subtitle: `Особая территория Паутины · ${n.special.category}`,
        badges: [WEBWAY_STABILITY[n.stability]?.label || "Стабильная"],
        lines: [
          n.special.halls?.length ? `<b>Ключевые залы:</b> ${n.special.halls.map(h => esc(h)).join(" · ")}` : "",
          n.special.mechanics ? `<b>Эффект:</b> ${esc(n.special.mechanics)}` : ""
        ].filter(Boolean)
      });
      break;
    }
  }
}
