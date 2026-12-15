// module/apps/sector/map-hololith.mjs
// Оркестратор 3D-гололита сектора (WebGL2 + Canvas 2D + перспективная 3D-камера).
// Обеспечивает плавные 60 FPS, мгновенный откат к классической SVG-карте и живую кастомизацию сектора.

import { fleetList } from "../sector-fleet.mjs";
import { STAR_COLOR, D, RT, editing, atlasRaw } from "./state-storage.mjs";
import { normalizeVisual, resolveActiveEra } from "./holo-visual.mjs";
import { HololithCamera, MAX_PITCH, computeCompassState } from "./map-cam3d.mjs";
import { HololithWebGL } from "./map-webgl.mjs";
import { HololithOverlay2D } from "./map-overlay2d.mjs";

const DEG = Math.PI / 180;

const H = {
  stage: null,
  gl: null,
  ov: null,
  cam: new HololithCamera(),
  ctx: null,
  raf: 0,
  lastNow: 0,
  lastRenderAt: 0,
  animTime: 0,
  dirty: true,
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
  auspex: null,        // { ax, ay, t0, dur, color }
  lastSelPulseKey: ""
};

export function isHololithMode() {
  return D.engine !== "classic";
}

let _reducedMotionMql = null;
let _reducedMotionPref = false;
function reducedMotion() {
  if (typeof document !== "undefined" && (document.documentElement?.classList?.contains("wh-anim-off") || document.body?.classList?.contains("wh-anim-off"))) return true;
  if (!_reducedMotionMql && typeof window !== "undefined" && typeof window.matchMedia === "function") {
    _reducedMotionMql = window.matchMedia("(prefers-reduced-motion: reduce)");
    _reducedMotionPref = Boolean(_reducedMotionMql.matches);
    _reducedMotionMql.addEventListener?.("change", e => { _reducedMotionPref = Boolean(e.matches); });
  }
  return _reducedMotionPref;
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
  const nice = [1, 2, 5, 10, 20, 25, 50, 100, 200];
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

function ensureMounted(el) {
  const stage = el?.querySelector?.(".sx-holo-stage");
  if (!stage) return false;
  if (H.stage === stage && H.gl && H.ov) return true;
  disposeHololith();
  const glCanvas = stage.querySelector(".sx-gl");
  const ovCanvas = stage.querySelector(".sx-ov2d");
  if (!glCanvas || !ovCanvas) return false;
  H.stage = stage;
  H.gl = new HololithWebGL(glCanvas);
  H.ov = new HololithOverlay2D(ovCanvas);
  H.fittedAtlasKey = "";
  H.dirty = true;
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
  if (!ensureMounted(el)) return false;

  H.ctx = mapCtx;
  const A = activeVisualAtlas(mapCtx?.A || atlasRaw());
  const rect = stage.getBoundingClientRect();
  const hasRealSize = (rect.width > 120 && rect.height > 120) || (wrap.clientWidth > 120 && wrap.clientHeight > 120);
  const vw = Math.max(240, rect.width || wrap.clientWidth || 1200);
  const vh = Math.max(180, rect.height || wrap.clientHeight || 720);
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

  H.gl.syncSceneData(A, mapCtx?.systems || [], STAR_COLOR, !!game?.user?.isGM);
  stage.classList.toggle("tool-draw", isEd && ["sector", "subsector", "zone", "label", "system", "route"].includes(D.tool));
  stage.classList.toggle("tool-erase", isEd && D.tool === "erase");
  stage.classList.toggle("is-edit", isEd);

  H.dirty = true;
  renderOneFrame(performance.now(), 0.016);
  startLoop();
  return true;
}

function renderOneFrame(now, dtSec, isIdleAmbient = false) {
  if (!H.stage || !H.gl || !H.ov || !H.ctx) return false;
  const wrap = H.stage.closest(".sx-mapwrap");
  const rect = H.stage.getBoundingClientRect();
  const hasRealSize = (rect.width > 120 && rect.height > 120) || (wrap?.clientWidth > 120 && wrap?.clientHeight > 120);
  const vw = Math.max(240, rect.width || wrap?.clientWidth || H.cam.vw);
  const vh = Math.max(180, rect.height || wrap?.clientHeight || H.cam.vh);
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

  const paused = !!D.holoPaused || reducedMotion();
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

  const shouldDraw = H.dirty || !paused || moved;
  if (!shouldDraw) return false;

  const t0 = performance.now();
  const dpr = typeof window !== "undefined" ? (window.devicePixelRatio || 1) : 1;
  const sectorTitle = H.ctx.sectorName || A?.sectors?.[0]?.name || "sector";
  const layers = D.layers || { routes: true, labels: true, subsectors: true, zones: true, grid: true, ships: true };
  const sel = D.sel || {};
  const focusSysId = ((H.hover?.k === "system" || H.hover?.k === "world") ? H.hover.id : "")
    || ((sel.kind === "system" || sel.kind === "world") ? sel.id : "");
  const isGM = !!game?.user?.isGM;
  if (H.bodiesCtxRef !== H.ctx) {
    H.bodiesCtxRef = H.ctx;
    H.bodiesCache = [
      ...(H.ctx.systems || []).filter(s => s.pos).map(s => ({ ...s, nodeKind: "system" })),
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
  const vis = H.gl.render(H.cam, A, H.animTime, dpr, sectorTitle, {
    eraRift: H.eraRift,
    beaconGain: H.beaconGain,
    zonesOn: layers.zones !== false,
    gridOn: layers.grid !== false,
    routesOn: layers.routes !== false,
    nodes: H.ctx.nodes,
    bodies,
    activeEra,
    isGM,
    focusSysId,
    selBodyId: (sel.kind === "system" || sel.kind === "world") ? sel.id : "",
    hovBodyId: (H.hover?.k === "system" || H.hover?.k === "world") ? H.hover.id : "",
    selRouteId: sel.kind === "route" ? sel.id : "",
    hovRouteId: H.hover?.k === "route" ? H.hover.id : "",
    routesOpacity: D.overlay === "protectorate" ? 0.42 : 0.88
  });
  // Автоматическая тактическая волна Ауспекса при выборе новой системы или корабля
  const selKey = sel.kind && sel.id ? `${sel.kind}:${sel.id}` : "";
  if (selKey && selKey !== H.lastSelPulseKey) {
    H.lastSelPulseKey = selKey;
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

  H.ov.render(H.cam, { ...H.ctx, A }, vis, H.animTime, dpr, {
    hover: H.hover,
    drag: H.drag,
    coursePreview: H.coursePreview,
    layers,
    activeEra,
    gpuRoutes: !H.gl.fallback2d,
    gpuBodies: !H.gl.fallback2d,
    auspex: H.auspex,
    nowMs: now,
    placed: bodies,
    fleet: H.fleetCache,
    safeInsets: { left: 0, top: 86, bottom: 64 }
  });
  const cpuMs = performance.now() - t0;
  const frameMs = isIdleAmbient ? cpuMs : Math.max(cpuMs, Math.min(80, dtSec * 1000));
  H.gl.reportFrameMs(frameMs);
  H.dirty = false;
  H.lastRenderAt = now;

  applyCompassDom(wrap, H.cam.yaw, H.cam.pitch);
  if (moved || now - H.lastScaleBarAt > 400) {
    H.lastScaleBarAt = now;
    updateHoloScaleBar(wrap);
  }
  return true;
}

function tick(now) {
  H.raf = 0;
  if (!D.open || D.tab !== "map" || D.layer !== "sector" || !isHololithMode() || !H.stage) return;
  if (typeof document !== "undefined" && document.hidden) return;
  const active = !D.holoPaused && !reducedMotion();
  const activeEra = resolveActiveEra(activeVisualAtlas(H.ctx?.A || atlasRaw()), D.eraId);
  const targetRift = Number.isFinite(activeEra?.riftIntensity) ? activeEra.riftIntensity : 1.0;
  const eraTransition = Math.abs(H.eraRift - targetRift) > 0.005;
  const moving = !!H.cam.fly || eraTransition || !!H.auspex || !!H.drag || Math.hypot(H.cam.vx, H.cam.vz) > 0.8
    || Math.abs(H.cam.zoomVel) > 1e-4 || Math.abs(H.cam.targetDist - H.cam.dist) > 0.35
    || Math.abs(H.cam.yawVel) > 1e-4 || Math.abs(H.cam.pitchVel) > 1e-4;
  // В покое снижаем фоновый рендер до ~30 FPS (0 нагрузки на GPU/CPU), при движении — мгновенно 60 FPS
  const isIdleAmbient = active && !moving && !H.dirty;
  if (isIdleAmbient && now - H.lastRenderAt < 32) {
    H.raf = requestAnimationFrame(tick);
    return;
  }
  const dt = H.lastNow ? Math.min(0.06, Math.max(0.001, (now - H.lastNow) / 1000)) : 0.016;
  H.lastNow = now;
  renderOneFrame(now, dt, isIdleAmbient);
  const stillMoving = !!H.cam.fly || eraTransition || !!H.auspex || !!H.drag || Math.hypot(H.cam.vx, H.cam.vz) > 0.8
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
  if (H.raf) {
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(H.raf);
    H.raf = 0;
  }
  H.cam.cancelFly();
  H.cam.stopMomentum();
}

export function disposeHololith() {
  pauseHololith();
  if (H.gl) { H.gl.dispose(); H.gl = null; }
  H.ov = null;
  H.stage = null;
  H.ctx = null;
  H.bodiesCache = [];
  H.bodiesCtxRef = null;
  H.fleetCache = [];
  H.fleetCtxRef = null;
  H.lastRenderAt = 0;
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
    H.cam.jumpTo({ tx, tz, dist });
    D.view = H.cam.toViewRect2D();
    return Promise.resolve(true);
  }
  return H.cam.animateTo({ tx, tz, dist }, ms);
}

export function holoAnimateToRect(rect, ms = 320) {
  if (!rect) return Promise.resolve(false);
  const cx = rect.x + rect.w * 0.5;
  const cy = rect.y + (rect.h ?? rect.w * (H.cam.ch / H.cam.cw)) * 0.5;
  const [tx, tz] = H.cam.atlasToWorld(cx, cy);
  const dist = H.cam.widthToDist(rect.w);
  holoWake();
  return H.cam.animateTo({ tx, tz, dist }, ms);
}

export function holoZoomBy(factor, ms = 180) {
  const nextDist = H.cam.dist * (Number(factor) || 1);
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

export function holoIsFlatView() {
  return H.cam.pitch > 82 * DEG;
}

export function holoTogglePause() {
  D.holoPaused = !D.holoPaused;
  holoWake();
  return !D.holoPaused;
}

/** Преобразует экранные координаты указателя `(clientX, clientY)` в координаты атласа `[ax, ay]`. */
export function holoScreenToAtlas(el, clientX, clientY) {
  const stage = H.stage || el?.querySelector?.(".sx-holo-stage");
  if (!stage) return [0, 0];
  const r = stage.getBoundingClientRect();
  return H.cam.screenToAtlas(clientX - r.left, clientY - r.top);
}

/** Выполняет хит-тест экранной точки по текущему кадру 2D-оверлея. */
export function holoHitTest(el, clientX, clientY) {
  const stage = H.stage || el?.querySelector?.(".sx-holo-stage");
  if (!stage || !H.ov) return null;
  const r = stage.getBoundingClientRect();
  const sx = clientX - r.left, sy = clientY - r.top;
  const A = activeVisualAtlas(H.ctx?.A || atlasRaw());
  return H.ov.hitTest(sx, sy, H.cam, A, !!game?.user?.isGM);
}

/** Обновляет строку живой телеметрии `COORD X, Y` в правом нижнем углу карты. */
export function holoUpdateCoords(el, clientX, clientY) {
  const out = el?.querySelector?.(".sx-coords");
  if (!out) return;
  if (clientX == null || clientY == null) {
    if (H.lastCoordText !== "COORD ---, ---") {
      H.lastCoordText = "COORD ---, ---";
      out.textContent = H.lastCoordText;
    }
    return;
  }
  const [ax, ay] = holoScreenToAtlas(el, clientX, clientY);
  const txt = `COORD ${Math.round(ax)}, ${Math.round(ay)}`;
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
  if (prev?.k === hit?.k && prev?.id === hit?.id && prev?.i === hit?.i) return;
  H.hover = hit || null;
  if (H.stage) {
    if (hit?.k === "move-shape") H.stage.style.cursor = "move";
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
    H.gl.syncSceneData(A, H.ctx.systems || [], STAR_COLOR, !!game?.user?.isGM);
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
  renderOneFrame(performance.now(), 0.001);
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
