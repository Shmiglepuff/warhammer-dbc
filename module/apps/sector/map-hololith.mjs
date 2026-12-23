// module/apps/sector/map-hololith.mjs
// Оркестратор 3D-гололита сектора (WebGL2 + Canvas 2D + перспективная 3D-камера).
// Обеспечивает плавные 60 FPS, мгновенный откат к классической SVG-карте и живую кастомизацию сектора.

import { fleetList } from "../sector-fleet.mjs";
import { STAR_COLOR, D, RT, editing, atlasRaw, isGmView } from "./state-storage.mjs";
import { normalizeVisual, resolveActiveEra } from "./holo-visual.mjs";
import { HololithCamera, MAX_PITCH, computeCompassState } from "./map-cam3d.mjs";
import { HololithWebGL } from "./map-webgl.mjs";
import { HololithOverlay2D } from "./map-overlay2d.mjs";
import { installSectorPingSocket, getActiveSectorPings } from "./holo-pings.mjs";
import { playRelayClick, playAuspexPing } from "./holo-audio.mjs";
import { canDragAtlasLabel } from "./overlay2d/primitives.mjs";
import { setGlobesNavPaused } from "./planet-3d.mjs";

const DEG = Math.PI / 180;

const H = {
  stage: null,
  wrap: null,
  ro: null,
  stageW: 0,
  stageH: 0,
  stageHasRealSize: false,
  stageRect: null,
  stageRectAt: 0,
  gl: null,
  ov: null,
  cam: new HololithCamera(),
  ctx: null,
  raf: 0,
  bootRaf: 0,
  lastNow: 0,
  lastRenderAt: 0,
  animTime: 0,
  dirty: true,
  wasIdleAmbient: false,
  fittedAtlasKey: "",
  hover: null,
  drag: null,
  coursePreview: null,
  visualPreview: null,
  lastScaleBarAt: 0,
  lastCoordText: "",
  lastCompassYaw: NaN,
  lastCompassPitch: NaN,
  wasEditing: false,
  savedNavPose: null,
  eraRift: 1.0,
  beaconGain: 1.0,
  bodiesCache: [],
  bodiesCtxRef: null,
  fleetCache: [],
  fleetCtxRef: null,
  _ovCtx: null,
  _navPaused: false,
  auspex: null,        // { ax, ay, t0, dur, color }
  lastSelPulseKey: ""
};

export function isHololithMode() {
  return D.engine !== "classic";
}

function activeVisualAtlas(A) {
  if (!A || !H.visualPreview) return A;
  return { ...A, visual: { ...(A.visual || {}), ...H.visualPreview } };
}

function applyCompassDom(wrap, yawRad, pitchRad, force = false) {
  const cmp = wrap?.querySelector?.(".sx-compass");
  if (!cmp) return;
  if (!force && Number.isFinite(H.lastCompassYaw) && Math.abs(yawRad - H.lastCompassYaw) < 0.0004
    && Math.abs(pitchRad - H.lastCompassPitch) < 0.002) {
    return;
  }
  H.lastCompassYaw = yawRad;
  H.lastCompassPitch = pitchRad;
  const st = computeCompassState(yawRad, pitchRad);
  const rotor = cmp.querySelector(".sx-cmp-rotor");
  if (rotor) rotor.setAttribute("transform", `rotate(${st.roseDeg})`);
  for (const dir of ["N", "E", "S", "W"]) {
    const t = cmp.querySelector(`.cmp-lbl[data-dir="${dir}"]`);
    if (t) {
      t.setAttribute("x", String(st.labels[dir].x));
      t.setAttribute("y", String(st.labels[dir].y));
    }
  }
  const rd = cmp.querySelector(".cmp-readout");
  if (rd && rd.textContent !== st.headingText) rd.textContent = st.headingText;
  cmp.classList.toggle("is-aligned", st.isNorth);
}

/** Сбрасывает визуальную розу ветров на истинный Север (например, при откате к 2D SVG). */
export function resetHoloCompass(wrap) {
  H.lastCompassYaw = NaN;
  H.lastCompassPitch = NaN;
  applyCompassDom(wrap, 0, MAX_PITCH, true);
}

function updateHoloScaleBar(wrap) {
  const bar = wrap?.querySelector?.(".sx-scalebar");
  if (!bar) return;
  const visW = H.cam.visibleAtlasWidth();
  const pxPerUnit = H.cam.vw / Math.max(120, visW);
  const lyPerUnit = 200 / Math.max(200, H.cam.cw);
  const nice = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000];
  let best = 20, bestPx = 90, bestDiff = Infinity;
  for (const ly of nice) {
    const px = (ly / lyPerUnit) * pxPerUnit;
    const diff = Math.abs(px - 92);
    if (diff < bestDiff) { bestDiff = diff; best = ly; bestPx = Math.max(36, Math.min(160, Math.round(px))); }
  }
  const html = `<span class="sb-bar" style="width:${bestPx}px"><i></i><i></i></span><span class="sb-tx">${best} СВ. ЛЕТ</span>`;
  if (bar.dataset.lastHtml !== html) {
    bar.dataset.lastHtml = html;
    bar.innerHTML = html;
  }
}

function updateStageSize(w, h) {
  const nw = Math.round(Number(w) || 0);
  const nh = Math.round(Number(h) || 0);
  if (nw > 120 && nh > 120) {
    H.stageW = nw;
    H.stageH = nh;
    H.stageHasRealSize = true;
    return true;
  }
  return false;
}

function readStageSizeFallback(stage, wrap) {
  if (!stage) return;
  const cw = stage.clientWidth || wrap?.clientWidth || 0;
  const ch = stage.clientHeight || wrap?.clientHeight || 0;
  if (!updateStageSize(cw, ch)) {
    const r = stage.getBoundingClientRect();
    updateStageSize(r.width, r.height);
  }
}

function ensureMounted(el) {
  const stage = el?.querySelector?.(".sx-holo-stage");
  if (!stage) return false;
  if (H.stage === stage && H.gl && H.ov) return true;
  disposeHololith();
  const glCanvas = stage.querySelector(".sx-gl");
  const ovCanvas = stage.querySelector(".sx-ov2d");
  if (!glCanvas || !ovCanvas) return false;
  H.stage = stage;
  H.wrap = stage.closest(".sx-mapwrap");
  H.stageRect = null;
  H.stageRectAt = 0;
  H.gl = new HololithWebGL(glCanvas, { parallel: true, onAssetReady: () => holoWake() });
  H.ov = new HololithOverlay2D(ovCanvas, { onImageReady: () => holoWake() });
  H.fittedAtlasKey = "";
  H.dirty = true;
  installSectorPingSocket(() => {
    playAuspexPing();
    holoWake();
  });
  readStageSizeFallback(stage, H.wrap);
  if (typeof ResizeObserver === "function") {
    H.ro = new ResizeObserver(entries => {
      H.stageRect = null;
      H.stageRectAt = 0;
      const ent = entries?.[entries.length - 1];
      const cr = ent?.contentRect;
      if (cr && updateStageSize(cr.width, cr.height)) {
        H.dirty = true;
        holoWake();
      }
    });
    H.ro.observe(stage);
  }
  return true;
}

function _syncHololithNow(el, mapCtx) {
  const wrap = el?.querySelector?.(".sx-mapwrap");
  const stage = el?.querySelector?.(".sx-holo-stage");
  if (!wrap || !stage) return false;
  if (!ensureMounted(el)) return false;

  H.ctx = mapCtx;
  H.wrap = wrap;
  const A = activeVisualAtlas(mapCtx?.A || atlasRaw());
  if (!H.stageHasRealSize) readStageSizeFallback(stage, wrap);
  const hasRealSize = H.stageHasRealSize;
  const vw = Math.max(240, H.stageW || wrap.clientWidth || 1200);
  const vh = Math.max(180, H.stageH || wrap.clientHeight || 720);
  H.cam.configure(A, vw, vh);

  const sectorTitle = mapCtx?.sectorName || A?.sectors?.[0]?.name || "sector";
  const visNorm = normalizeVisual(A?.visual, sectorTitle);
  const atlasKey = `${mapCtx?.activeAtlasId || "primary"}:${H.cam.cw}x${H.cam.ch}`;
  if (H.fittedAtlasKey !== atlasKey) {
    if (hasRealSize) H.fittedAtlasKey = atlasKey;
    const targetPitch = editing() ? MAX_PITCH : visNorm.tilt * DEG;
    const targetYaw = editing() ? 0 : visNorm.yaw * DEG;
    const pose = H.cam.computeFit(A, { pitch: targetPitch, yaw: targetYaw });
    H.cam.jumpTo(pose);
    D.view = H.cam.toViewRect2D();
  }

  // Плавный переход в плоский вид сверху при входе в «Редактор карты» (и возврат при выходе)
  const isEd = editing();
  if (isEd && !H.wasEditing) {
    H.savedNavPose = { pitch: H.cam.pitch, yaw: H.cam.yaw };
    H.cam.animateTo({ pitch: MAX_PITCH, yaw: 0 }, 280);
  } else if (!isEd && H.wasEditing) {
    const restorePitch = H.savedNavPose?.pitch ?? (visNorm.tilt * DEG);
    const restoreYaw = H.savedNavPose?.yaw ?? (visNorm.yaw * DEG);
    H.savedNavPose = null;
    H.cam.animateTo({ pitch: restorePitch, yaw: restoreYaw }, 320);
  }
  H.wasEditing = isEd;

  H.gl.syncSceneData(A, mapCtx?.systems || [], STAR_COLOR, isGmView());
  el?.classList?.toggle("is-holo-paused", !!D.holoPaused);
  stage.classList.toggle("tool-draw", isEd && ["sector", "subsector", "zone", "label", "system", "route"].includes(D.tool));
  stage.classList.toggle("tool-erase", isEd && D.tool === "erase");
  stage.classList.toggle("is-edit", isEd);

  H.dirty = true;
  renderOneFrame(performance.now(), 0.016);
  startLoop();
  return true;
}

/** Синхронизирует сцену гололита с текущим контекстом сектора и запускает цикл рендера. */
export function syncHololith(el, mapCtx) {
  const wrap = el?.querySelector?.(".sx-mapwrap");
  const svg = el?.querySelector?.(".sx-map");
  const stage = el?.querySelector?.(".sx-holo-stage");
  if (!wrap || !stage) return false;

  const useHolo = isHololithMode() && D.open && D.tab === "map" && D.layer === "sector";
  wrap.classList.toggle("is-hololith", isHololithMode());
  if (svg) svg.style.display = isHololithMode() ? "none" : "";
  stage.style.display = isHololithMode() ? "block" : "none";

  if (!useHolo) {
    pauseHololith();
    return false;
  }

  // Первый холодный запуск WebGL2 переносим на следующий animation frame, чтобы шторка
  // мгновенно раскрылась на экране без подвисания на компиляции шейдеров.
  const needsColdMount = !(H.stage === stage && H.gl && H.ov);
  if (needsColdMount && typeof requestAnimationFrame === "function") {
    H.ctx = mapCtx;
    H.wrap = wrap;
    wrap.classList.add("is-holo-booting");
    if (H.bootRaf) cancelAnimationFrame(H.bootRaf);
    H.bootRaf = requestAnimationFrame(() => {
      H.bootRaf = 0;
      if (!D.open || D.tab !== "map" || D.layer !== "sector" || !isHololithMode()) {
        wrap.classList.remove("is-holo-booting");
        return;
      }
      try { _syncHololithNow(el, H.ctx || mapCtx); }
      finally { if (!H.gl?.pendingPrograms) wrap.classList.remove("is-holo-booting"); }
    });
    return true;
  }

  return _syncHololithNow(el, mapCtx);
}

function renderOneFrame(now, dtSec, isIdleAmbient = false) {
  if (!H.stage || !H.gl || !H.ov || !H.ctx) return false;
  const wrap = H.wrap;
  if (H.gl.pendingPrograms) {
    if (!H.gl.programsReady()) {
      wrap?.classList.add("is-holo-booting");
      H.dirty = true;
      return false;
    }
    wrap?.classList.remove("is-holo-booting");
    H.dirty = true;
  }
  if (!H.stageHasRealSize && !H.ro) readStageSizeFallback(H.stage, wrap);
  const hasRealSize = H.stageHasRealSize;
  const vw = Math.max(240, H.stageW || H.cam.vw);
  const vh = Math.max(180, H.stageH || H.cam.vh);
  const A = activeVisualAtlas(H.ctx.A || atlasRaw());
  if (Math.abs(vw - H.cam.vw) > 1 || Math.abs(vh - H.cam.vh) > 1) {
    H.cam.configure(A, vw, vh);
    H.dirty = true;
  }
  const atlasKey = `${H.ctx.activeAtlasId || "primary"}:${H.cam.cw}x${H.cam.ch}`;
  if (hasRealSize && H.fittedAtlasKey !== atlasKey) {
    H.fittedAtlasKey = atlasKey;
    const visNorm = normalizeVisual(A?.visual, H.ctx.sectorName || A?.sectors?.[0]?.name || "sector");
    const pose = H.cam.computeFit(A, {
      pitch: editing() ? MAX_PITCH : visNorm.tilt * DEG,
      yaw: editing() ? 0 : visNorm.yaw * DEG
    });
    H.cam.jumpTo(pose);
    D.view = H.cam.toViewRect2D();
    H.dirty = true;
  }

  const moved = H.cam.step(now, dtSec);
  if (moved) {
    D.view = H.cam.toViewRect2D();
    H.dirty = true;
  }

  const paused = !!D.holoPaused;
  if (!paused) H.animTime = (H.animTime + dtSec) % 3600;

  // Плавная интерполяция эпохи (M41 ↔ M42: разломы и свет Астрономикона меняются в реальном времени)
  const activeEra = resolveActiveEra(A, D.eraId);
  const targetRift = Number.isFinite(activeEra?.riftIntensity) ? activeEra.riftIntensity : 1.0;
  const targetBeacon = Number.isFinite(activeEra?.beaconGain) ? activeEra.beaconGain : 1.0;
  const eraDelta = Math.abs(H.eraRift - targetRift) + Math.abs(H.beaconGain - targetBeacon);
  if (eraDelta > 0.004) {
    const kLerp = Math.min(1, dtSec * 3.8);
    H.eraRift += (targetRift - H.eraRift) * kLerp;
    H.beaconGain += (targetBeacon - H.beaconGain) * kLerp;
    H.dirty = true;
  } else {
    H.eraRift = targetRift;
    H.beaconGain = targetBeacon;
  }

  const shouldDraw = H.dirty || !paused || moved || Boolean(H.ov?._labelAnimating);
  if (!shouldDraw) return false;

  const t0 = performance.now();
  const dpr = typeof window !== "undefined" ? (window.devicePixelRatio || 1) : 1;
  const sectorTitle = H.ctx.sectorName || A?.sectors?.[0]?.name || "sector";
  const layers = D.layers || { routes: true, labels: true, subsectors: true, zones: true, grid: true, ships: true };
  const sel = D.sel || {};
  const focusSysId = ((H.hover?.k === "system" || H.hover?.k === "world") ? H.hover.id : "")
    || ((sel.kind === "system" || sel.kind === "world") ? sel.id : "");
  const isGM = isGmView();
  if (H.bodiesCtxRef !== H.ctx || H.bodiesGmRef !== isGM) {
    H.bodiesCtxRef = H.ctx;
    H.bodiesGmRef = isGM;
    const sumRes = res => {
      if (!res || typeof res !== "object") return 0;
      let tot = 0;
      for (const k in res) tot += Number(res[k]) || 0;
      return tot;
    };
    H.bodiesCache = [
      ...(H.ctx.systems || []).filter(s => s.pos).map(s => ({ ...s, nodeKind: "system", _resTot: sumRes(s.res) })),
      ...(A.worlds || []).filter(w => (isGM || !w.gmOnly) && Number.isFinite(w.x) && Number.isFinite(w.y)).map(w => ({
        ...w,
        id: w.id,
        nodeKind: "world",
        name: w.name || "Мир",
        pos: [w.x, w.y],
        starClass: w.starClass || "yellowDwarf",
        starClasses: [w.starClass || "yellowDwarf"],
        nStars: 1,
        role: w.role || (w.capital ? "capital" : ""),
        key: !!w.key,
        capital: !!w.capital,
        lost: !!w.lost,
        discovered: !w.gmOnly,
        prot: false,
        habitable: Number(w.habitable) || 1,
        total: Number(w.total) || 1,
        features: Array.isArray(w.features) ? w.features : [],
        inhabitants: Array.isArray(w.inhabitants) ? w.inhabitants : [],
        chaos: !!w.chaos,
        res: {},
        _resTot: 0,
        region: w.sub || "",
        eraStates: w.eraStates || null,
        eraStatus: w.eraStatus || null
      }))
    ];
  }
  if (H.fleetCtxRef !== H.ctx) {
    H.fleetCtxRef = H.ctx;
    const nodes = H.ctx.nodes || {};
    H.fleetCache = fleetList(A).filter(f => f.sys && nodes[f.sys]);
  }
  const bodies = H.bodiesCache;
  const fleet = layers.ships !== false ? H.fleetCache : [];
  let jumpState = null;
  let jump = A.jump && Math.abs(Date.now() - (A.jump.at || 0)) < 45000 ? A.jump : null;
  if (jump && RT.jumpSeen?.id !== jump.id) RT.jumpSeen = { id: jump.id, t0: performance.now() };
  if (jump && H.ctx.nodes) {
    const jPathIds = (jump.path || []).filter(id => H.ctx.nodes[id]?.pos);
    const jPts = jPathIds.map(id => H.ctx.nodes[id].pos);
    const jDur = 1.15 * Math.max(0, jPts.length - 1) + 0.85;
    const jEl = (performance.now() - (RT.jumpSeen?.t0 ?? performance.now())) / 1000;
    if (jPts.length >= 2 && jEl < jDur) {
      jumpState = { ship: jump.ship, jPathIds, jPts, jumpU: Math.max(0, Math.min(1, jEl / jDur)) };
    }
  }
  const pings = getActiveSectorPings(now, H.ctx?.activeAtlasId || "");
  if (H.stage) H.stage.classList.toggle("is-holo-tac", Boolean(D.holoTacMode));
  if (H.wrap) H.wrap.classList.toggle("is-holo-tac", Boolean(D.holoTacMode));
  const camActiveNow = moved || Boolean(H.cam.fly) || Boolean(H.drag?.holo)
    || Math.abs(H.cam.targetDist - H.cam.dist) > 0.5 || Math.hypot(H.cam.vx, H.cam.vz) > 1.0;
  if (H._navPaused !== camActiveNow) {
    H._navPaused = camActiveNow;
    setGlobesNavPaused(camActiveNow);
  }
  const vis = H.gl.render(H.cam, A, H.animTime, dpr, sectorTitle, {
    eraRift: H.eraRift,
    beaconGain: H.beaconGain,
    moving: camActiveNow,
    tacMode: Boolean(D.holoTacMode),
    zonesOn: layers.zones !== false,
    subsectorsOn: layers.subsectors !== false,
    selSubId: sel.kind === "subsector" ? sel.id : "",
    hovSubId: H.hover?.k === "subsector" ? H.hover.id : "",
    gridOn: layers.grid !== false,
    routesOn: layers.routes !== false,
    shipsOn: layers.ships !== false && !A?.visual?.galacticOverlay,
    nodes: H.ctx.nodes,
    bodies,
    fleet,
    jumpState,
    activeEra,
    isGM,
    focusSysId,
    selBodyId: (sel.kind === "system" || sel.kind === "world") ? sel.id : "",
    hovBodyId: (H.hover?.k === "system" || H.hover?.k === "world") ? H.hover.id : "",
    selShipId: sel.kind === "ship" ? sel.id : "",
    hovShipId: H.hover?.k === "ship" ? H.hover.id : "",
    selRouteId: sel.kind === "route" ? sel.id : "",
    hovRouteId: H.hover?.k === "route" ? H.hover.id : "",
    routesOpacity: D.overlay === "protectorate" ? 0.42 : 0.88
  });
  // Автоматическая тактическая волна Ауспекса при выборе новой системы или корабля
  const selKey = sel.kind && sel.id ? `${sel.kind}:${sel.id}` : "";
  if (selKey && selKey !== H.lastSelPulseKey) {
    H.lastSelPulseKey = selKey;
    playRelayClick();
    let pPos = null;
    if (sel.kind === "system" || sel.kind === "world") {
      pPos = H.ctx.nodes?.[sel.id]?.pos || null;
    } else if (sel.kind === "ship") {
      const sh = H.ctx.fleetById?.[sel.id];
      if (sh?.sys) pPos = H.ctx.nodes?.[sh.sys]?.pos || null;
    }
    if (Array.isArray(pPos)) {
      H.auspex = { ax: pPos[0], ay: pPos[1], t0: now, dur: 1650 };
    }
  } else if (!selKey) {
    H.lastSelPulseKey = "";
  }
  if (H.auspex && now - H.auspex.t0 >= H.auspex.dur) H.auspex = null;

  const ovMapCtx = (A === H.ctx.A) ? H.ctx : (H._ovCtx ? Object.assign(H._ovCtx, H.ctx, { A }) : (H._ovCtx = { ...H.ctx, A }));
  H.ov.render(H.cam, ovMapCtx, vis, H.animTime, dpr, {
    hover: H.hover,
    drag: H.drag,
    coursePreview: H.coursePreview,
    layers,
    activeEra,
    gpuRoutes: !H.gl.fallback2d,
    gpuBodies: !H.gl.fallback2d,
    gpuShipIds: !H.gl.fallback2d ? vis?.gpuShipIds : null,
    auspex: H.auspex,
    pings,
    nowMs: now,
    placed: bodies,
    fleet: H.fleetCache,
    safeInsets: { left: 0, top: 86, bottom: 64 }
  });
  const cpuMs = performance.now() - t0;
  const frameMs = (isIdleAmbient || H.wasIdleAmbient) ? cpuMs : Math.max(cpuMs, Math.min(80, dtSec * 1000));
  H.gl.reportFrameMs(frameMs, isIdleAmbient);
  H.wasIdleAmbient = isIdleAmbient;
  H.dirty = false;
  H.lastRenderAt = now;

  applyCompassDom(wrap, H.cam.yaw, H.cam.pitch);
  if ((moved && now - H.lastScaleBarAt > 120) || now - H.lastScaleBarAt > 400) {
    H.lastScaleBarAt = now;
    updateHoloScaleBar(wrap);
  }
  return true;
}

function tick(now) {
  H.raf = 0;
  if (!D.open || D.tab !== "map" || D.layer !== "sector" || !isHololithMode() || !H.stage) return;
  if (typeof document !== "undefined" && document.hidden) return;
  const active = !D.holoPaused;
  const activeEra = resolveActiveEra(activeVisualAtlas(H.ctx?.A || atlasRaw()), D.eraId);
  const targetRift = Number.isFinite(activeEra?.riftIntensity) ? activeEra.riftIntensity : 1.0;
  const eraTransition = Math.abs(H.eraRift - targetRift) > 0.005;
  const hasPings = getActiveSectorPings(now, H.ctx?.activeAtlasId || "").length > 0;
  const labelGlide = Boolean(H.ov?._labelAnimating);
  const moving = !!H.cam.fly || eraTransition || !!H.auspex || hasPings || !!H.drag || labelGlide || Math.hypot(H.cam.vx, H.cam.vz) > 0.8
    || Math.abs(H.cam.zoomVel) > 1e-4 || Math.abs(H.cam.targetDist - H.cam.dist) > 0.35
    || Math.abs(H.cam.yawVel) > 1e-4 || Math.abs(H.cam.pitchVel) > 1e-4;
  // В покое снижаем фоновый рендер до ~30 FPS для плавного орбитального движения с умеренной нагрузкой GPU/CPU
  const isIdleAmbient = active && !moving && !H.dirty;
  if (isIdleAmbient && now - H.lastRenderAt < 33) {
    H.raf = requestAnimationFrame(tick);
    return;
  }
  const dt = H.lastNow ? Math.min(0.06, Math.max(0.001, (now - H.lastNow) / 1000)) : 0.016;
  H.lastNow = now;
  renderOneFrame(now, dt, isIdleAmbient);
  const stillPings = getActiveSectorPings(now, H.ctx?.activeAtlasId || "").length > 0;
  const stillMoving = !!H.cam.fly || eraTransition || !!H.auspex || stillPings || !!H.drag || Boolean(H.ov?._labelAnimating) || Math.hypot(H.cam.vx, H.cam.vz) > 0.8
    || Math.abs(H.cam.zoomVel) > 1e-4 || Math.abs(H.cam.targetDist - H.cam.dist) > 0.35
    || Math.abs(H.cam.yawVel) > 1e-4 || Math.abs(H.cam.pitchVel) > 1e-4;
  if (active || stillMoving || H.dirty) {
    H.raf = requestAnimationFrame(tick);
  }
}

let _visWired = false;
function startLoop() {
  if (!_visWired && typeof document !== "undefined") {
    _visWired = true;
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && D.open && D.tab === "map" && D.layer === "sector" && isHololithMode() && H.stage && !H.raf) {
        H.lastNow = performance.now();
        H.raf = requestAnimationFrame(tick);
      }
    });
  }
  if (typeof document !== "undefined" && document.hidden) return;
  if (H.raf || typeof requestAnimationFrame !== "function") return;
  H.wasIdleAmbient = true;
  H.lastNow = performance.now();
  H.raf = requestAnimationFrame(tick);
}

export function holoWake() {
  H.dirty = true;
  if (D.open && D.tab === "map" && D.layer === "sector" && isHololithMode() && H.stage) {
    startLoop();
  }
}

export function pauseHololith() {
  if (H.bootRaf) {
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(H.bootRaf);
    H.bootRaf = 0;
  }
  H.wrap?.classList?.remove("is-holo-booting");
  if (H.raf) {
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(H.raf);
    H.raf = 0;
  }
  H.cam.cancelFly();
  H.cam.stopMomentum();
  if (H._navPaused) { H._navPaused = false; setGlobesNavPaused(false); }
}

export function disposeHololith() {
  pauseHololith();
  if (H.ro) { H.ro.disconnect(); H.ro = null; }
  if (H.gl) { H.gl.dispose(); H.gl = null; }
  if (H.ov) { H.ov.dispose?.(); H.ov = null; }
  H.stage = null;
  H.wrap = null;
  H.stageW = 0;
  H.stageH = 0;
  H.stageHasRealSize = false;
  H.stageRect = null;
  H.stageRectAt = 0;
  H.ctx = null;
  H.bodiesCache = [];
  H.bodiesCtxRef = null;
  H.fleetCache = [];
  H.fleetCtxRef = null;
  H.lastRenderAt = 0;
  H.wasIdleAmbient = false;
  H.lastCompassYaw = NaN;
  H.lastCompassPitch = NaN;
  H.fittedAtlasKey = "";
  H.hover = null;
  H.drag = null;
  H.coursePreview = null;
  H.visualPreview = null;
}

export function holoCamera() {
  return H.cam;
}

export function holoResetAtlasFit() {
  H.fittedAtlasKey = "";
}

export function holoFit(animate = true, ms = 380) {
  const A = activeVisualAtlas(H.ctx?.A || atlasRaw());
  const sectorTitle = H.ctx?.sectorName || A?.sectors?.[0]?.name || "sector";
  const vis = normalizeVisual(A?.visual, sectorTitle);
  const pitch = editing() ? MAX_PITCH : vis.tilt * DEG;
  const yaw = editing() ? 0 : vis.yaw * DEG;
  const pose = H.cam.computeFit(A, { pitch, yaw });
  holoWake();
  if (!animate) {
    H.cam.jumpTo(pose);
    D.view = H.cam.toViewRect2D();
    return Promise.resolve(true);
  }
  return H.cam.animateTo(pose, ms);
}

export function holoCenterOn(atlasPos, viewW, animate = true, ms = 340) {
  if (!Array.isArray(atlasPos)) return Promise.resolve(false);
  const [tx, tz] = H.cam.atlasToWorld(atlasPos[0], atlasPos[1]);
  const dist = Number.isFinite(viewW) ? H.cam.widthToDist(viewW) : Math.min(H.cam.dist, H.cam.widthToDist(Math.max(820, H.cam.cw * 0.44)));
  holoWake();
  if (!animate) {
    H.cam.jumpTo({ tx, ty: 0, tz, dist });
    D.view = H.cam.toViewRect2D();
    return Promise.resolve(true);
  }
  return H.cam.animateTo({ tx, ty: 0, tz, dist }, ms);
}

export function holoAnimateToRect(rect, ms = 320) {
  if (!rect) return Promise.resolve(false);
  const cx = rect.x + rect.w * 0.5;
  const cy = rect.y + (rect.h ?? rect.w * (H.cam.ch / H.cam.cw)) * 0.5;
  const [tx, tz] = H.cam.atlasToWorld(cx, cy);
  const dist = H.cam.widthToDist(rect.w);
  holoWake();
  return H.cam.animateTo({ tx, ty: 0, tz, dist }, ms);
}

export function holoZoomBy(factor, ms = 180) {
  const base = Number.isFinite(H.cam.targetDist) ? H.cam.targetDist : H.cam.dist;
  const nextDist = base * (Number(factor) || 1);
  holoWake();
  return H.cam.animateTo({ dist: nextDist }, ms);
}

/** Плавно выравнивает камеру на истинный Север (`yaw = 0`), сохраняя центр, зум и наклон. */
export function holoAlignNorth(ms = 320) {
  holoWake();
  return H.cam.animateTo({ yaw: 0 }, ms);
}

/** Плавно возвращает угол обзора и наклон к исходному ракурсу сектора (сохраняя текущую позицию и зум). */
export function holoResetPose(ms = 360) {
  const A = activeVisualAtlas(H.ctx?.A || atlasRaw());
  const vis = normalizeVisual(A?.visual, H.ctx?.sectorName || A?.sectors?.[0]?.name || "sector");
  const pitch = editing() ? MAX_PITCH : vis.tilt * DEG;
  const yaw = editing() ? 0 : vis.yaw * DEG;
  holoWake();
  return H.cam.animateTo({ pitch, yaw }, ms);
}

/** Переключает между 3D-наклоном гололита и плоским ортогональным видом сверху (2D). */
export function holoToggleTilt() {
  const A = activeVisualAtlas(H.ctx?.A || atlasRaw());
  const vis = normalizeVisual(A?.visual, H.ctx?.sectorName || "sector");
  const isFlat = H.cam.pitch > 82 * DEG;
  const nextPitch = isFlat ? Math.min(72 * DEG, vis.tilt * DEG) : MAX_PITCH;
  const nextYaw = isFlat ? vis.yaw * DEG : 0;
  holoWake();
  return H.cam.animateTo({ pitch: nextPitch, yaw: nextYaw }, 320);
}

/** Быстрые пресеты 3D-ракурса («cinematic» — низкий облёт, «overview» — штатный 3D-гололит, «top» — плоский 2D). */
export function holoSetCameraPreset(preset = "overview", ms = 440) {
  const A = activeVisualAtlas(H.ctx?.A || atlasRaw());
  const vis = normalizeVisual(A?.visual, H.ctx?.sectorName || A?.sectors?.[0]?.name || "sector");
  holoWake();
  if (preset === "cinematic") {
    const targetDist = Math.max(H.cam.minDist * 1.45, Math.min(H.cam.dist, H.cam.maxDist * 0.68));
    return H.cam.animateTo({ pitch: 25 * DEG, yaw: -26 * DEG, dist: targetDist }, ms);
  }
  if (preset === "top") {
    return H.cam.animateTo({ pitch: MAX_PITCH, yaw: 0 }, ms);
  }
  const pose = H.cam.computeFit(A, { pitch: (vis.tilt || 50) * DEG, yaw: (vis.yaw || -14) * DEG });
  return H.cam.animateTo(pose, ms);
}

export function holoIsFlatView() {
  return H.cam.pitch > 82 * DEG;
}

export function holoTogglePause() {
  D.holoPaused = !D.holoPaused;
  if (typeof document !== "undefined") {
    document.getElementById("wh-sector")?.classList?.toggle("is-holo-paused", !!D.holoPaused);
  }
  holoWake();
  return !D.holoPaused;
}

function getCachedStageRect(stage) {
  const now = performance.now();
  if (!H.stageRect || H.stage !== stage || now - H.stageRectAt > 200) {
    H.stageRect = stage.getBoundingClientRect();
    H.stageRectAt = now;
  }
  return H.stageRect;
}

/** Преобразует экранные координаты указателя `(clientX, clientY)` в координаты атласа `[ax, ay]`. */
export function holoScreenToAtlas(el, clientX, clientY) {
  const stage = H.stage || el?.querySelector?.(".sx-holo-stage");
  if (!stage) return [0, 0];
  const r = getCachedStageRect(stage);
  return H.cam.screenToAtlas(clientX - r.left, clientY - r.top);
}

/** Выполняет хит-тест экранной точки по текущему кадру 2D-оверлея. */
export function holoHitTest(el, clientX, clientY) {
  const stage = H.stage || el?.querySelector?.(".sx-holo-stage");
  if (!stage || !H.ov) return null;
  const r = getCachedStageRect(stage);
  const sx = clientX - r.left, sy = clientY - r.top;
  const A = activeVisualAtlas(H.ctx?.A || atlasRaw());
  return H.ov.hitTest(sx, sy, H.cam, A, isGmView());
}

/** Обновляет строку живой телеметрии `COORD X, Y` в правом нижнем углу карты. */
export function holoUpdateCoords(el, clientX, clientY) {
  const out = el?.querySelector?.(".sx-coords");
  if (!out) return;
  const eraCode = D.eraId === "m41" ? "0.999.M41" : "0.812.M42";
  if (clientX == null || clientY == null) {
    const idleTxt = `COORD ---, --- · ${eraCode}`;
    if (H.lastCoordText !== idleTxt) {
      H.lastCoordText = idleTxt;
      out.textContent = idleTxt;
    }
    return;
  }
  const [ax, ay] = holoScreenToAtlas(el, clientX, clientY);
  const pitchDeg = Math.round(((H.cam.pitch || 0) * 180) / Math.PI);
  const txt = `PARSEC ${Math.round(ax)}, ${Math.round(ay)} · ${pitchDeg}° · ${eraCode}`;
  if (txt !== H.lastCoordText) {
    H.lastCoordText = txt;
    out.textContent = txt;
  }
}

export function holoTriggerAuspex(atlasPos, dur = 1750) {
  if (!Array.isArray(atlasPos)) return;
  H.auspex = { ax: atlasPos[0], ay: atlasPos[1], t0: performance.now(), dur };
  holoWake();
}

export function holoSetHover(hit) {
  const prev = H.hover;
  const A = H.ctx?.A || atlasRaw();
  const canDrag = Boolean(editing() && D.tool === "select" && hit?.onLabel && canDragAtlasLabel(A, D.sel, hit.k, hit.id));
  if (prev?.k === hit?.k && prev?.id === hit?.id && prev?.i === hit?.i && Boolean(prev?.onLabel) === Boolean(hit?.onLabel) && Boolean(prev?.canDrag) === canDrag) return;
  H.hover = hit ? { ...hit, canDrag } : null;
  if (H.stage) {
    if (hit?.k === "move-shape" || hit?.k === "label-move") H.stage.style.cursor = "move";
    else if (hit?.k === "label-curve") H.stage.style.cursor = "ns-resize";
    else if (hit?.k === "label-rot") H.stage.style.cursor = "grab";
    else if (editing() && D.tool === "select" && hit?.onLabel) H.stage.style.cursor = canDrag ? "move" : "pointer";
    else if (hit?.k === "vtx" || hit?.k === "mid") H.stage.style.cursor = "grab";
    else if (editing() && D.tool === "erase" && hit) H.stage.style.cursor = "not-allowed";
    else H.stage.style.cursor = "";
  }
  holoWake();
}

export function holoSetDragPreview(drag) {
  H.drag = drag || null;
  holoWake();
}

export function holoSetCoursePreview(preview) {
  H.coursePreview = preview || null;
  holoWake();
}

/** Мгновенное живое превью кастомизации гололита (при движении слайдеров/пикеров без спама в settings). */
export function holoSetVisualPreview(patch) {
  if (!patch) {
    H.visualPreview = null;
  } else {
    H.visualPreview = { ...(H.visualPreview || {}), ...patch };
    const A = activeVisualAtlas(H.ctx?.A || atlasRaw());
    if (Number.isFinite(patch.tilt) || Number.isFinite(patch.yaw)) {
      const vis = normalizeVisual(A?.visual, H.ctx?.sectorName || "sector");
      if (!editing()) {
        H.cam.jumpTo({ pitch: vis.tilt * DEG, yaw: vis.yaw * DEG });
      }
    }
  }
  holoWake();
}

export function holoInvalidateVisual() {
  H.visualPreview = null;
  if (H.gl && H.ctx) {
    const A = H.ctx.A || atlasRaw();
    H.gl.syncSceneData(A, H.ctx.systems || [], STAR_COLOR, isGmView());
  }
  holoWake();
}

export function holoSetZoneDensityPreview(zoneId, density) {
  if (H.gl?.setZoneDensityPreview?.(zoneId, density)) holoWake();
}

/** Экспортирует текущий вид 3D-гололита (WebGL2 + 2D-оверлей) в PNG-файл. */
export function holoExportPng(fileName = "sector-hololith.png") {
  if (!H.stage || !H.gl || !H.ov) return false;
  // Принудительно рендерим свежий кадр перед чтением буферов
  H.dirty = true;
  if (!renderOneFrame(performance.now(), 0.001)) return false;
  const glC = H.stage.querySelector(".sx-gl");
  const ovC = H.stage.querySelector(".sx-ov2d");
  if (!glC || !ovC) return false;
  const out = document.createElement("canvas");
  out.width = Math.max(glC.width, ovC.width);
  out.height = Math.max(glC.height, ovC.height);
  const ctx = out.getContext("2d");
  ctx.drawImage(glC, 0, 0, out.width, out.height);
  ctx.drawImage(ovC, 0, 0, out.width, out.height);
  const url = out.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return true;
}
