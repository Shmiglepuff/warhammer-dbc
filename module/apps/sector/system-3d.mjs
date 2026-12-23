// module/apps/sector/system-3d.mjs
// Оркестратор 60 FPS 3D WebGL2-оррерия звёздной системы (фасад модулей ./system3d/*).

import { flyCamera } from "./keyboard-flight.mjs";
import { D, isGmView } from "./state-storage.mjs";
import { fleetList } from "../sector-fleet.mjs";
import { layoutSystem } from "./system-layout.mjs";
import { HololithCamera, MAX_PITCH } from "./map-cam3d.mjs";
import { resolveVisualPalette, hexToRgb01 } from "./holo-visual.mjs";
import { GlbMeshRenderer } from "./glb-mesh-gl.mjs";
import { resolveShipModelId, sectorModelUrl } from "./sector-models.mjs";
import { WRECK_FACTION_ORDER, resolveWreckGlbUrl } from "../../constants/star-system-extended.mjs";
import {
  GLB_MODEL_FILES, resolveGlbModelUrl, resolveSystemMood,
  resolveDiverseBodySpec, rebuildSystemSpecs, collectBodies3D
} from "./system3d/specs.mjs";
import {
  initSystem3DGL, disposeSystem3DGL, syncBeltBuffer, renderSystemSceneGL
} from "./system3d/scene-gl.mjs";
import { renderSystemOverlay2D } from "./system3d/overlay-2d.mjs";
import { wireSystem3DInput } from "./system3d/input.mjs";
import { setSystemPingListener, getActiveSystemPings } from "./holo-pings.mjs";
import { playAuspexPing } from "./holo-audio.mjs";
import {
  setVoidFxListener, hasActiveVoidFx, getVoidFxStateSig,
  isVoidFxOverlayActive, syncVoidFxUiContext, disposeVoidFxPopover
} from "./system3d/void-fx.mjs";
import { registerSystem3DCaptureProvider } from "./system3d/export-handout.mjs";

export { GLB_MODEL_FILES, resolveGlbModelUrl, resolveDiverseBodySpec };

const DEG = Math.PI / 180;
const SHIP_ORBIT_BASE_RATE = 0.072; // рад/с (~87с на оборот: плавно и быстрее планеты, никогда не пятится задом)
const SHIP_ORBIT_ROLL = -0.11;      // мягкий крен ~6.3° внутрь орбиты (правый борт -Z к планете)

function wrapAngle(a) {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Вычисляет 3D-положение, курс (`yaw`), тангаж (`pitch`), крен (`roll`) и кильватерную дугу (`wakePts`)
 * корабля на 3D-карте звёздной системы. Чистая/тестируемая функция; плавно сглаживает углы и вливает
 * перелёт по кубической кривой Эрмита в касательную целевой орбиты без рывков.
 */
export function computeSystemShipState(f, idx, {
  timeSec = 0,
  now = 0,
  dt = 0.016,
  targetInfo = null,
  mandWorldPos = [460, 0, -320],
  shipTrack = null,
  accentHex = "#e8c47a"
} = {}) {
  const atMandeville = !targetInfo?.pos;
  const targetWorld = atMandeville ? mandWorldPos : targetInfo.pos;
  const orbRadW = atMandeville
    ? (32 + idx * 16)
    : Math.max(30, (targetInfo.r || 20) * (targetInfo.hasRing ? 1.85 : 1.35) + 18 + idx * 16);
  const yOff = atMandeville ? 5 : 6;
  const orbRate = SHIP_ORBIT_BASE_RATE / (1 + idx * 0.18);
  const orbAng = timeSec * orbRate + idx * 1.45;
  const destWorld = [
    targetWorld[0] + Math.cos(orbAng) * orbRadW,
    targetWorld[1] + yOff,
    targetWorld[2] + Math.sin(orbAng) * orbRadW
  ];
  // Истинная касательная орбиты по росту orbAng: (-sin(a), 0, +cos(a)); нос корабля вдоль -X -> yaw = atan2(dz, -dx)
  const orbTx = -Math.sin(orbAng);
  const orbTz = Math.cos(orbAng);
  const orbYaw = Math.atan2(orbTz, -orbTx);

  const targetKey = (f.body && targetInfo?.pos) ? f.body : "__mand__";
  let tr = shipTrack?.get(f.id) || null;
  if (!tr) {
    // При открытии системы корабль сразу на своей текущей орбите без ложного спринта с Мандевилля
    tr = {
      bodyKey: targetKey,
      fromPos: [...destWorld],
      fromDir: [orbTx, 0, orbTz],
      t0: now - 10000,
      dur: 1,
      lastPos: [...destWorld],
      curYaw: orbYaw,
      curPitch: 0,
      curRoll: SHIP_ORBIT_ROLL
    };
    shipTrack?.set(f.id, tr);
  } else if (tr.bodyKey !== targetKey) {
    const startPos = Array.isArray(tr.lastPos) ? [...tr.lastPos] : [...mandWorldPos];
    const startYaw = Number.isFinite(tr.curYaw) ? tr.curYaw : orbYaw;
    const span = Math.hypot(destWorld[0] - startPos[0], destWorld[2] - startPos[2]);
    const dur = Math.max(2400, Math.min(4800, Math.round(1800 + span * 4.5)));
    tr = {
      bodyKey: targetKey,
      fromPos: startPos,
      fromDir: [-Math.cos(startYaw), 0, Math.sin(startYaw)],
      t0: now,
      dur,
      lastPos: startPos,
      curYaw: startYaw,
      curPitch: Number.isFinite(tr.curPitch) ? tr.curPitch : 0,
      curRoll: Number.isFinite(tr.curRoll) ? tr.curRoll : SHIP_ORBIT_ROLL
    };
    shipTrack?.set(f.id, tr);
  }

  const flyU = Math.max(0, Math.min(1, (now - tr.t0) / Math.max(1, tr.dur)));
  let shipWorld = destWorld;
  let prevWorld = [
    targetWorld[0] + Math.cos(orbAng - 0.06) * orbRadW,
    targetWorld[1] + yOff,
    targetWorld[2] + Math.sin(orbAng - 0.06) * orbRadW
  ];
  let targetYaw = orbYaw;
  let targetPitch = 0;
  let targetRoll = SHIP_ORBIT_ROLL;
  let arcPts = null;
  const wakePts = [];

  if (flyU < 1) {
    const s = easeInOutCubic(flyU);
    const p0 = tr.fromPos;
    const p1 = destWorld;
    const chordX = p1[0] - p0[0];
    const chordZ = p1[2] - p0[2];
    const span = Math.max(20, Math.hypot(chordX, chordZ));
    const tangScale = Math.min(span * 0.65, Math.max(45, span * 0.45));
    const m0x = tr.fromDir[0] * tangScale;
    const m0z = tr.fromDir[2] * tangScale;
    const m1x = orbTx * tangScale;
    const m1z = orbTz * tangScale;
    const archH = Math.min(26, span * 0.055);

    const evalHermite = u => {
      const u2 = u * u, u3 = u2 * u;
      const h00 = 2 * u3 - 3 * u2 + 1;
      const h10 = u3 - 2 * u2 + u;
      const h01 = -2 * u3 + 3 * u2;
      const h11 = u3 - u2;
      return [
        h00 * p0[0] + h10 * m0x + h01 * p1[0] + h11 * m1x,
        p0[1] + (p1[1] - p0[1]) * u + Math.sin(Math.PI * u) * archH,
        h00 * p0[2] + h10 * m0z + h01 * p1[2] + h11 * m1z
      ];
    };
    const evalDeriv = u => {
      const u2 = u * u;
      const dh00 = 6 * u2 - 6 * u;
      const dh10 = 3 * u2 - 4 * u + 1;
      const dh01 = -6 * u2 + 6 * u;
      const dh11 = 3 * u2 - 2 * u;
      return [
        dh00 * p0[0] + dh10 * m0x + dh01 * p1[0] + dh11 * m1x,
        (p1[1] - p0[1]) + Math.cos(Math.PI * u) * Math.PI * archH,
        dh00 * p0[2] + dh10 * m0z + dh01 * p1[2] + dh11 * m1z
      ];
    };

    shipWorld = evalHermite(s);
    prevWorld = evalHermite(Math.max(0, s - 0.025));
    const vel = evalDeriv(s);
    const hLen = Math.hypot(vel[0], vel[2]);
    if (hLen > 1e-3) {
      targetYaw = Math.atan2(vel[2], -vel[0]);
      targetPitch = Math.max(-0.22, Math.min(0.22, -Math.atan2(vel[1], hLen)));
      // Крен в сторону поворота дуги (вычисляем знак кривизны через соседнюю касательную)
      const velAhead = evalDeriv(Math.min(1, s + 0.04));
      const hAhead = Math.hypot(velAhead[0], velAhead[2]);
      if (hAhead > 1e-3) {
        const dYawCurv = wrapAngle(Math.atan2(velAhead[2], -velAhead[0]) - targetYaw);
        targetRoll = Math.max(-0.18, Math.min(0.18, dYawCurv * 1.6));
      } else {
        targetRoll = SHIP_ORBIT_ROLL * s;
      }
    }
    arcPts = [];
    for (let k = 0; k <= 20; k++) arcPts.push(evalHermite(k / 20));
    const wakeSegs = 8;
    const wakeSpan = Math.min(s, 0.22);
    for (let k = 0; k <= wakeSegs; k++) {
      wakePts.push(evalHermite(Math.max(0, s - wakeSpan * (1 - k / wakeSegs))));
    }
  } else {
    const wakeSegs = 8;
    const wakeSpan = 0.44;
    for (let k = 0; k <= wakeSegs; k++) {
      const a = orbAng - wakeSpan * (1 - k / wakeSegs);
      wakePts.push([
        targetWorld[0] + Math.cos(a) * orbRadW,
        targetWorld[1] + yOff,
        targetWorld[2] + Math.sin(a) * orbRadW
      ]);
    }
  }

  const smoothK = Math.min(1, 1 - Math.exp(-7.5 * Math.max(0.001, dt)));
  const curYaw = Number.isFinite(tr.curYaw)
    ? tr.curYaw + wrapAngle(targetYaw - tr.curYaw) * smoothK
    : targetYaw;
  const curPitch = Number.isFinite(tr.curPitch)
    ? tr.curPitch + (targetPitch - tr.curPitch) * smoothK
    : targetPitch;
  const curRoll = Number.isFinite(tr.curRoll)
    ? tr.curRoll + (targetRoll - tr.curRoll) * smoothK
    : targetRoll;

  tr.lastPos = shipWorld;
  tr.curYaw = curYaw;
  tr.curPitch = curPitch;
  tr.curRoll = curRoll;

  const sCol = f.color || accentHex;
  return {
    f, idx, shipWorld, prevWorld, wakePts,
    yaw: curYaw,
    pitch: curPitch,
    roll: curRoll,
    bank: curRoll,
    flyU, arcPts, sCol
  };
}

const S3D = {
  host: null,
  _stageEl: null,
  _glCanvas: null,
  _ovCanvas: null,
  _cleanupInput: null,
  _onContextLost: null,
  _onContextRestored: null,
  _contextLost: false,
  gl: null,
  glb: null,
  ovCtx: null,
  skyProg: null,
  beltProg: null,
  zoneProg: null,
  binaryStreamProg: null,
  riftRibbonProg: null,
  bodyProg: null,
  _riftMeshes: null,
  riftDraft: null,
  _modelMat: new Float32Array(16),
  emptyVao: null,
  quadVao: null,
  quadVbo: null,
  beltVao: null,
  beltVbo: null,
  beltCount: 0,
  beltSig: "",
  glDprCap: 1.5,
  _slowFrames: 0,
  _fastFrames: 0,
  _lastDprAt: 0,
  cam: new HololithCamera(),
  actorId: "",
  layout: null,
  ctx: null,
  visCache: null,
  visKey: "",
  moodCache: null,
  shipsCache: [],
  shipsCtxRef: null,
  raf: 0,
  lastNow: 0,
  _lastDrawAt: 0,
  time: 0,
  hoverId: "",
  hoverWorld: null,
  focusBodyId: "",
  lastSyncedBodyId: "",
  bodyPosMap: new Map(),
  shipPosMap: new Map(),
  shipTrack: new Map(),
  hits: [],
  drag: null,
  _specCache: new Map(),
  _systemSpecs: new Map(),
  _twCache: new Map(),
  _dirty: true,
  _hasFlyingShip: false,
  _lastIdleSig: ""
};

function applySphereClipMask(ctx, vw, vh, sphereMask) {
  ctx.beginPath();
  ctx.rect(0, 0, vw, vh);
  for (let k = 0; k < sphereMask.length; k++) {
    const m = sphereMask[k];
    ctx.moveTo(m.x + m.r, m.y);
    ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2, true);
  }
  ctx.clip("evenodd");
}

export function disposeSystem3DResources() {
  if (S3D.raf) {
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(S3D.raf);
    S3D.raf = 0;
  }
  if (S3D._cleanupInput) {
    try { S3D._cleanupInput(); } catch { /* ignore */ }
    S3D._cleanupInput = null;
  }
  setSystemPingListener("system3d", null);
  setVoidFxListener("system3d", null);
  disposeVoidFxPopover(S3D._stageEl);
  registerSystem3DCaptureProvider(null);
  disposeSystem3DGL(S3D);
  S3D.host = null;
  S3D._stageEl = null;
  S3D._glCanvas = null;
  S3D._ovCanvas = null;
  S3D.ovCtx = null;
  S3D.layout = null;
  S3D.ctx = null;
  S3D.visCache = null;
  S3D.visKey = "";
  S3D.moodCache = null;
  S3D.shipsCache = [];
  S3D.shipsCtxRef = null;
  S3D.hits = [];
  S3D.drag = null;
  S3D.riftDraft = null;
  S3D.hoverId = "";
  S3D.hoverWorld = null;
  S3D.bodyPosMap.clear();
  S3D.shipPosMap.clear();
  S3D._systemSpecs.clear();
  S3D._specCache.clear();
  S3D._twCache.clear();
  S3D._dirty = true;
  S3D._hasFlyingShip = false;
  S3D._lastIdleSig = "";
}

function initHost(host) {
  disposeSystem3DResources();
  host.innerHTML = `<div class="sv3d-stage"><canvas class="sv3d-gl"></canvas><canvas class="sv3d-ov"></canvas>
    <div class="sv-ctl sv3d-ctl">
      <a data-act="sv-spin" class="${D.spin ? "on" : ""}" data-tooltip="Орбитальное движение"><i class="fa-solid ${D.spin ? "fa-pause" : "fa-play"}"></i></a>
      <a data-act="sv3d-tilt" data-tooltip="Переключить 3D-наклон / вид сверху"><i class="fa-solid fa-layer-group"></i></a>
      <a data-act="sv-fit" data-tooltip="Показать всю систему · WASD — полёт · Shift — быстрее · PgUp / PgDn — высота"><i class="fa-solid fa-expand"></i></a>
      <a data-act="sv-zoom" data-z="1.25" data-tooltip="Приблизить"><i class="fa-solid fa-plus"></i></a>
      <a data-act="sv-zoom" data-z="0.8" data-tooltip="Отдалить"><i class="fa-solid fa-minus"></i></a>
      <a data-act="sv3d-void-fx" class="${isVoidFxOverlayActive(S3D.actorId) ? "on" : ""}" data-tooltip="Пустотная тактика (секторы огня и боевые VFX)"><i class="fa-solid fa-crosshairs"></i></a>
      <a data-act="sv3d-export" data-tooltip="Экспорт карты системы (PNG / Хендаут, E)"><i class="fa-solid fa-camera"></i></a>
    </div>
    <div class="sv-hover"></div>
    <div class="sv3d-quickbar" aria-label="Действия с небесным телом"></div>
  </div>`;
  const stageEl = host.querySelector(".sv3d-stage");
  const glC = host.querySelector(".sv3d-gl");
  const ovC = host.querySelector(".sv3d-ov");
  S3D.host = host;
  S3D._stageEl = stageEl;
  S3D._glCanvas = glC;
  S3D._ovCanvas = ovC;
  S3D._quickbarEl = host.querySelector(".sv3d-quickbar");
  S3D._qbBodyId = "";
  S3D._qbHasShip = false;
  S3D.ovCtx = ovC.getContext("2d");

  initSystem3DGL(S3D, glC, {
    glOptions: { antialias: true, alpha: false, depth: true, stencil: false, powerPreference: "high-performance" },
    createGlbRenderer: gl => {
      const r = new GlbMeshRenderer(gl);
      r.onAssetReady = () => { S3D._dirty = true; };
      return r;
    }
  });

  S3D._cleanupInput = wireSystem3DInput(S3D, host, stageEl, {
    onFit: system3DFit,
    onFocusBody: system3DFocusBody
  });
}

function tuneDprBudget(now, fMs) {
  const DPR_TIERS = [0.75, 1.0, 1.25, 1.5];
  if (fMs > 24) {
    S3D._slowFrames = (S3D._slowFrames || 0) + 1;
    S3D._fastFrames = 0;
    if (S3D._slowFrames >= 3) {
      S3D._slowFrames = 0;
      const idx = DPR_TIERS.findIndex(t => S3D.glDprCap <= t + 0.01);
      const cur = idx < 0 ? DPR_TIERS.length - 1 : idx;
      if (cur > 0) { S3D.glDprCap = DPR_TIERS[cur - 1]; S3D._lastDprAt = now; }
    }
  } else if (fMs < 13) {
    S3D._slowFrames = 0;
    S3D._fastFrames = (S3D._fastFrames || 0) + 1;
    if (S3D._fastFrames >= 90 && (!S3D._lastDprAt || now - S3D._lastDprAt >= 2500)) {
      S3D._fastFrames = 0;
      const idx = DPR_TIERS.findIndex(t => S3D.glDprCap <= t + 0.01);
      const cur = idx < 0 ? DPR_TIERS.length - 1 : idx;
      if (cur < DPR_TIERS.length - 1) { S3D.glDprCap = DPR_TIERS[cur + 1]; S3D._lastDprAt = now; }
    }
  } else {
    S3D._slowFrames = 0;
    S3D._fastFrames = 0;
  }
}

function renderFrame(now, dt) {
  if (!S3D.host || !S3D.layout || !S3D.ctx) return;
  const tFrame0 = performance.now();
  const stage = S3D._stageEl || S3D.host.querySelector(".sv3d-stage");
  if (!stage) return;
  const vw = Math.max(240, stage.clientWidth || 1100);
  const vh = Math.max(180, stage.clientHeight || 660);
  if (Math.abs(vw - S3D.cam.vw) > 1 || Math.abs(vh - S3D.cam.vh) > 1) {
    const ext = Math.max(420, S3D.layout.ext || 640);
    S3D.cam.configure({ width: 1400, height: 1400 }, vw, vh);
    S3D.cam.minDist = 105;
    S3D.cam.maxDist = Math.max(1950, Math.round(ext * 3.1));
    S3D.cam.clampBounds();
  }
  if (D.spin) {
    S3D.time += dt;
  }

  // A static inspection frame can afford supersampling. Cap backing-store area
  // on large displays and resume adaptive resolution when animation resumes.
  const inspecting = !D.spin && !S3D.drag && !S3D.cam.fly && !S3D._moving && !S3D._hasFlyingShip;
  const targetDpr = inspecting
    ? Math.max(1.25, Math.min(window.devicePixelRatio || 1, 1.75))
    : Math.min(window.devicePixelRatio || 1, S3D.glDprCap);
  const glDpr = Math.min(targetDpr, Math.sqrt(4200000 / (vw * vh)));
  const ovDpr = Math.min(window.devicePixelRatio || 1, 2.0);
  const pw = Math.round(vw * glDpr), ph = Math.round(vh * glDpr);
  const ow = Math.round(vw * ovDpr), oh = Math.round(vh * ovDpr);
  const glC = S3D._glCanvas || stage.querySelector(".sv3d-gl");
  const ovC = S3D._ovCanvas || stage.querySelector(".sv3d-ov");
  if (glC.width !== pw || glC.height !== ph) { glC.width = pw; glC.height = ph; }
  if (ovC.width !== ow || ovC.height !== oh) { ovC.width = ow; ovC.height = oh; }

  const lay = S3D.layout;
  const isGM = isGmView();
  const st0 = lay?.groups?.[0]?.stars?.[0]?.system || {};
  const starCls0 = st0.starClass || "";
  const nStars0 = lay?.groups?.[0]?.stars?.length || 0;
  const binMode = String(lay?.actor?.system?.binaryInteraction || "none");
  const hasRift = (lay?.statics || []).some(st => st?.b?.system?.bodyType === "warpRift");
  const vKey = `${lay.actorId}:${nStars0}:${binMode}:${hasRift ? 1 : 0}:${starCls0}:${st0.starColorPreset || ""}:${st0.starCustomColor || ""}:${st0.starSize || 0}:${S3D.ctx.sectorName || ""}:${S3D.ctx.A?.visual?.preset || ""}:${S3D.ctx.A?.visual?.seed || 0}`;
  if (!S3D.visCache || S3D.visKey !== vKey) {
    S3D.visKey = vKey;
    S3D.visCache = resolveVisualPalette(S3D.ctx.A?.visual, S3D.ctx.sectorName || "system");
    S3D.moodCache = resolveSystemMood(lay, S3D.visCache);
  }
  const vis = S3D.visCache;
  const mood = S3D.moodCache;
  const { bodies3D, mainStarPos, mainStarCol, mainStarRad, hasStar, binaryPair } = collectBodies3D(S3D, lay, isGM);

  S3D.bodyPosMap.clear();
  for (const it of bodies3D) S3D.bodyPosMap.set(it.id, { pos: it.pos, r: it.r, isStar: it.isStar, hasRing: !!it.hasRing });
  if (D.body !== S3D.lastSyncedBodyId) {
    S3D.lastSyncedBodyId = D.body || "";
    if (!D.body && S3D.focusBodyId) { S3D.focusBodyId = ""; system3DFit(); }
    else if (D.body && S3D.focusBodyId && S3D.focusBodyId !== D.body) { S3D.focusBodyId = ""; }
  }
  if (S3D.focusBodyId) {
    const fInfo = S3D.bodyPosMap.get(S3D.focusBodyId);
    if (fInfo) {
      if (S3D.cam.fly) {
        S3D.cam.fly.to.tx = fInfo.pos[0];
        S3D.cam.fly.to.tz = fInfo.pos[2];
      } else {
        const kTrack = 1 - Math.exp(-9 * dt);
        S3D.cam.tx += (fInfo.pos[0] - S3D.cam.tx) * kTrack;
        S3D.cam.tz += (fInfo.pos[2] - S3D.cam.tz) * kTrack;
        S3D.cam.dirty = true;
      }
    }
  }
  S3D.cam.step(now, dt);

  if (S3D.shipsCtxRef !== S3D.ctx) {
    S3D.shipsCtxRef = S3D.ctx;
    S3D.shipsCache = fleetList(S3D.ctx.A).filter(f => f.sys === S3D.actorId && !f.inWarp);
  }
  const mandR = Math.max(460, (lay.ext || 580) * 1.02);
  const mandAng = -0.62;
  const mandWorldPos = [Math.cos(mandAng) * mandR, 0, Math.sin(mandAng) * mandR];
  const shipsRaw = S3D.shipsCache || [];
  const ships3D = [];
  let anyShipFlying = false;
  for (let idx = 0; idx < shipsRaw.length; idx++) {
    const f = shipsRaw[idx];
    const targetInfo = (f.body && S3D.bodyPosMap.get(f.body)) || null;
    const state = computeSystemShipState(f, idx, {
      timeSec: S3D.time,
      now,
      dt,
      targetInfo,
      mandWorldPos,
      shipTrack: S3D.shipTrack,
      accentHex: vis.accentHex
    });
    if (state.flyU < 1) anyShipFlying = true;
    const modelId = resolveShipModelId(f);
    const glbUrl = modelId ? sectorModelUrl(modelId) : null;
    if (glbUrl && S3D.glb) S3D.glb.ensureLoaded(glbUrl);
    ships3D.push({
      ...state,
      glbUrl,
      colRgb: hexToRgb01(state.sCol, [0.85, 0.72, 0.45])
    });
  }

  S3D.shipPosMap.clear();
  for (const sh of ships3D) S3D.shipPosMap.set(sh.f.id, { pos: sh.shipWorld, r: 16 });
  const pings = getActiveSystemPings(now, S3D.actorId);

  const gpuShipIds = renderSystemSceneGL(S3D, {
    pw, ph, vw, vh, dpr: glDpr, lay, vis, mood, bodies3D, mainStarPos, mainStarCol, mainStarRad,
    hasStar, binaryPair, activeBodyId: D.body, ships3D
  });
  renderSystemOverlay2D(S3D, {
    now, vw, vh, ovDpr, lay, vis, bodies3D, mainStarPos, isGM, applySphereClipMask, ships3D, gpuShipIds, pings
  });
  S3D._hasFlyingShip = anyShipFlying;
  S3D._dirty = false;
  tuneDprBudget(now, performance.now() - tFrame0);
}

let _s3dVisWired = false;
function _ensureS3dVisibilityHook() {
  if (_s3dVisWired || typeof document === "undefined") return;
  _s3dVisWired = true;
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && D.open && D.tab === "map" && D.layer === "system" && D.engine !== "classic" && S3D.host && !S3D.raf) {
      S3D.lastNow = performance.now();
      S3D.raf = requestAnimationFrame(tick);
    }
  });
}

function tick(now) {
  S3D.raf = 0;
  if (!D.open || D.tab !== "map" || D.layer !== "system" || D.engine === "classic" || !S3D.host) return;
  if (typeof document !== "undefined" && document.hidden) return;
  const camMoving = Boolean(S3D.cam.fly || Math.hypot(S3D.cam.vx, S3D.cam.vz) > 0.5
    || Math.abs(S3D.cam.zoomVel) > 1e-4 || Math.abs(S3D.cam.targetDist - S3D.cam.dist) > 0.35
    || Math.abs(S3D.cam.yawVel) > 1e-4 || Math.abs(S3D.cam.pitchVel) > 1e-4);
  if (S3D._moving && !camMoving) S3D._dirty = true;
  S3D._moving = camMoving;
  const hasPings = getActiveSystemPings(now, S3D.actorId).length > 0;
  const hasVoidFx = hasActiveVoidFx(now, S3D.actorId);
  if (!D.spin && !camMoving && !S3D._hasFlyingShip && !hasPings && !hasVoidFx && !S3D._dirty) {
    const idleSig = `${D.asPlayer ? 1 : 0}|${D.body || ""}|${D.sysZoneId || ""}|${D.sel?.kind || ""}:${D.sel?.id || ""}|${S3D.hoverId}|${S3D.hoverWorld?.[0] ?? ""},${S3D.hoverWorld?.[1] ?? ""}|${S3D.riftDraft?.length || 0}|${D.riftBrushWidth || 56}|${D.riftRedrawId || ""}|${S3D._stageEl?.clientWidth || 0}x${S3D._stageEl?.clientHeight || 0}|${D.sysTool || ""}|${getVoidFxStateSig(S3D.actorId)}`;
    if (idleSig === S3D._lastIdleSig) {
      S3D.raf = requestAnimationFrame(tick);
      return;
    }
    S3D._lastIdleSig = idleSig;
  } else {
    S3D._lastIdleSig = "";
  }
  const dt = S3D.lastNow ? Math.min(0.05, Math.max(0.001, (now - S3D.lastNow) / 1000)) : 0.016;
  S3D.lastNow = now;
  S3D._lastDrawAt = now;
  try {
    renderFrame(now, dt);
  } catch (err) {
    console.error("warhammer-dbc | System3D frame:", err);
  }
  S3D.raf = requestAnimationFrame(tick);
}

export function mountSystem3D(host, actor, ctx) {
  if (!host || !actor) return false;
  if (S3D.host !== host || !host.querySelector(".sv3d-stage") || (S3D._contextLost && !S3D.gl)) {
    stopSystem3D(true);
    initHost(host);
  }
  const spinBtn = host.querySelector('[data-act="sv-spin"]');
  if (spinBtn) {
    spinBtn.classList.toggle("on", Boolean(D.spin));
    const icon = spinBtn.querySelector("i");
    if (icon) icon.className = `fa-solid ${D.spin ? "fa-pause" : "fa-play"}`;
  }
  S3D.ctx = ctx;
  S3D.detailBodies = new Set();
  const isNewActor = S3D.actorId !== actor.id;
  S3D.actorId = actor.id;
  const lay = layoutSystem(actor, isGmView());
  lay.actor = actor;
  lay.actorId = actor.id;
  S3D.layout = lay;
  S3D.shipsCtxRef = null;
  rebuildSystemSpecs(S3D, lay);
  if (S3D.glb) {
    const gm = isGmView();
    for (const [id, sp] of S3D._systemSpecs) {
      // Unsurveyed signals do not need any GLB, including wreck variants.
      if (!gm && !lay.byId.get(id)?.system?.scouted) continue;
      if (sp?.kind === 18 && sp.graveyardCfg) {
        for (const fk of WRECK_FACTION_ORDER) {
          if ((sp.graveyardCfg.mix?.[fk] || 0) > 0 || (fk === "hulk" && sp.graveyardCfg.includeHulks)) {
            S3D.glb.ensureLoaded(resolveWreckGlbUrl(fk), { priority: true });
          }
        }
        continue;
      }
      if (sp?.shattered && sp.shatteredShardsUrl) {
        S3D.glb.ensureLoaded(sp.shatteredShardsUrl, { priority: true });
      }
      const url = sp?.customGlbLodUrl || sp?.customGlbUrl || resolveGlbModelUrl(sp?.kind, sp?.variantIdx);
      if (url) S3D.glb.ensureLoaded(url);
    }
    const sysShips = fleetList(ctx?.A).filter(f => f.sys === actor.id && !f.inWarp);
    for (const sh of sysShips) {
      const url = sectorModelUrl(resolveShipModelId(sh));
      if (url) S3D.glb.ensureLoaded(url);
    }
  }
  syncBeltBuffer(S3D, lay);

  if (isNewActor) {
    const ext = Math.max(420, lay.ext || 640);
    S3D.focusBodyId = "";
    S3D.lastSyncedBodyId = "";
    S3D.hoverId = "";
    S3D.hoverWorld = null;
    S3D.riftDraft = null;
    S3D.shipTrack.clear();
    S3D.cam.configure({ width: 1400, height: 1400 }, host.clientWidth || 1100, host.clientHeight || 660);
    S3D.cam.minDist = 105;
    S3D.cam.maxDist = Math.max(1950, Math.round(ext * 3.1));
    S3D.cam.jumpTo({ tx: 0, ty: 0, tz: 0, dist: Math.min(S3D.cam.maxDist, ext * 1.72), pitch: 44 * DEG, yaw: -20 * DEG });
  }
  _ensureS3dVisibilityHook();
  setSystemPingListener("system3d", entry => {
    if (!D.open || D.tab !== "map" || D.layer !== "system" || D.engine === "classic" || !S3D.host) return;
    if (entry?.sysId && S3D.actorId && entry.sysId !== S3D.actorId) return;
    playAuspexPing();
    S3D._dirty = true;
    if (!S3D.raf && typeof requestAnimationFrame === "function" && !(typeof document !== "undefined" && document.hidden)) {
      S3D.lastNow = performance.now();
      S3D.raf = requestAnimationFrame(tick);
    }
  });
  setVoidFxListener("system3d", ev => {
    if (!D.open || D.tab !== "map" || D.layer !== "system" || D.engine === "classic" || !S3D.host) return;
    if (ev?.sysId && S3D.actorId && ev.sysId !== S3D.actorId) return;
    S3D._dirty = true;
    const fxBtn = S3D.host?.querySelector?.('[data-act="sv3d-void-fx"]');
    if (fxBtn) fxBtn.classList.toggle("on", isVoidFxOverlayActive(S3D.actorId));
    if (!S3D.raf && typeof requestAnimationFrame === "function" && !(typeof document !== "undefined" && document.hidden)) {
      S3D.lastNow = performance.now();
      S3D.raf = requestAnimationFrame(tick);
    }
  });
  registerSystem3DCaptureProvider(() => (
    S3D.host && S3D._glCanvas && S3D._ovCanvas
      ? {
          actorId: S3D.actorId,
          glCanvas: S3D._glCanvas,
          ovCanvas: S3D._ovCanvas,
          renderImmediate: () => renderFrame(performance.now(), 0.001),
          layout: S3D.layout,
          vis: S3D.visCache
        }
      : null
  ));
  S3D._dirty = true;
  renderFrame(performance.now(), 0.016);
  syncVoidFxUiContext({
    sysId: actor.id,
    stageEl: S3D._stageEl,
    getShips: () => S3D.shipsCache || [],
    getBodies: () => (S3D.layout?.bodies || []).filter(b => b.system?.bodyType !== "star")
  });
  if (!S3D.raf && typeof requestAnimationFrame === "function" && !(typeof document !== "undefined" && document.hidden)) {
    S3D.lastNow = performance.now();
    S3D.raf = requestAnimationFrame(tick);
  }
  return true;
}

export function system3DArrive(ms = 640) {
  if (!S3D.layout) return;
  S3D._dirty = true;
  const ext = Math.max(420, S3D.layout.ext || 640);
  S3D.cam.animateTo({ tx: 0, ty: 0, tz: 0, dist: ext * 1.56, pitch: 42 * DEG, yaw: -16 * DEG }, ms);
}

/**
 * Останавливает цикл 3D-оррерия системы.
 * По умолчанию (`release = false`) сохраняет WebGL2-контекст, скомпилированные шейдеры и кэш 3D-моделей `.glb`
 * тёплыми в памяти, чтобы повторный вход в любую систему был мгновенным (< 5 мс).
 * Передайте `release = true` при закрытии шторки сектора или переключении в классический 2D-режим.
 */
export function stopSystem3D(release = false) {
  if (S3D.raf) {
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(S3D.raf);
    S3D.raf = 0;
  }
  S3D.cam.cancelFly();
  S3D.cam.stopMomentum();
  S3D.actorId = "";
  S3D.focusBodyId = "";
  S3D.lastSyncedBodyId = "";
  S3D.hoverId = "";
  S3D.hoverWorld = null;
  S3D.drag = null;
  S3D.riftDraft = null;
  S3D.shipTrack.clear();
  S3D.host?.querySelector?.(".sv-hover")?.classList?.remove("on");
  S3D._quickbarEl?.classList?.remove("on");
  setSystemPingListener("system3d", null);
  setVoidFxListener("system3d", null);
  registerSystem3DCaptureProvider(null);
  if (release) disposeSystem3DResources();
}

export function system3DFocusBody(bodyId, ms = 520) {
  const info = S3D.bodyPosMap.get(bodyId);
  if (!info) return;
  S3D._dirty = true;
  S3D.focusBodyId = bodyId;
  const targetDist = info.isStar
    ? Math.max(125, Math.min(780, (info.r || 75) * 5.2))
    : Math.max(115, Math.min(340, (info.r || 18) * 7.8));
  S3D.cam.animateTo({ tx: info.pos[0], ty: info.pos[1], tz: info.pos[2], dist: targetDist, pitch: 34 * DEG }, ms);
}

export function system3DPullOut(ms = 340) {
  if (!S3D.layout) return;
  S3D._dirty = true;
  S3D.focusBodyId = "";
  const nextDist = Math.min(S3D.cam.maxDist, S3D.cam.dist * 1.28);
  S3D.cam.animateTo({ dist: nextDist, pitch: Math.min(72 * DEG, S3D.cam.pitch + 7 * DEG) }, ms);
}

export function system3DFly(axis, dt) {
  if (!S3D.host || S3D.actorId !== D.sysId || (S3D.drag && S3D.drag.mode !== "orbit")) return;
  S3D.focusBodyId = "";
  flyCamera(S3D.cam, axis, dt);
  S3D._dirty = true;
}

export function system3DFit() {
  S3D._dirty = true;
  S3D.focusBodyId = "";
  const ext = Math.max(420, S3D.layout?.ext || 640);
  S3D.cam.animateTo({ tx: 0, ty: 0, tz: 0, dist: ext * 1.88, pitch: 50 * DEG, yaw: -15 * DEG }, 340);
}

export function system3DZoom(factor) {
  S3D._dirty = true;
  const base = Number.isFinite(S3D.cam.targetDist) ? S3D.cam.targetDist : S3D.cam.dist;
  S3D.cam.animateTo({ dist: base / (Number(factor) || 1) }, 180);
}

export function system3DToggleTilt() {
  S3D._dirty = true;
  const flat = S3D.cam.pitch > 82 * DEG;
  S3D.cam.animateTo({ pitch: flat ? 50 * DEG : MAX_PITCH, yaw: flat ? -15 * DEG : 0 }, 300);
}
