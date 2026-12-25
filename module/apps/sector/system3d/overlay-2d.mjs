// module/apps/sector/system3d/overlay-2d.mjs
// Чёткий 2D-оверлей 3D-оррерия системы: зона обитаемости, орбиты, Мандевилль, корабли, подписи.
// Zero-allocation scratch projection (без 2000+ аллокаций на кадр) и одиночный measureText на тело.

import { drawDrawnRiftOverlay } from "./rift-ribbon.mjs";
import { ownerInfo } from "../../../constants/star-view.mjs";
import { fleetList } from "../../sector-fleet.mjs";
import { D, editing } from "../state-storage.mjs";
import { CX, CY, hashStr } from "../system-look.mjs";
import { hexToRgba } from "../holo-visual.mjs";
import { drawShipGlyph, resolveShipFactionKind } from "../map-overlay2d.mjs";
import {
  clipPathBegin, clipPathBreak, clipPathWorld, clipPathEnd, clipPathAllFront,
  traceClippedPolygon, traceClippedScreenSegment
} from "../overlay2d/clip-2d.mjs";
import { renderVoidFxOverlay2D } from "./void-fx.mjs";
import {
  drawOrbitalStructure,
  drawSystemZonesAndBeltsLayer,
  drawSystemEditorPreviewLayer,
  drawMandevillePerimeterLayer,
  drawTacticalPingsLayer
} from "./overlay-2d-layers.mjs";

export { drawOrbitalStructure } from "./overlay-2d-layers.mjs";

const _bioOuterPts = Array.from({ length: 64 }, () => [0, 0, 0]);
const _bioInnerPts = Array.from({ length: 64 }, () => [0, 0, 0]);

const FONT_MONO = '"IBM Plex Mono", ui-monospace, monospace';
const FONT_UI = '"WH Oswald", "IBM Plex Sans", system-ui, sans-serif';

// Переиспользуемые scratch-объекты проекции (0 аллокаций в горячих орбитальных циклах)
const _pA = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const _pB = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };

function measureTextCached(S3D, ctx, text) {
  const cache = S3D._twCache;
  if (!cache) return ctx.measureText(text).width;
  const key = `${ctx.font}\0${text}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const w = ctx.measureText(text).width;
  if (cache.size >= 400) cache.clear();
  cache.set(key, w);
  return w;
}

export function renderSystemOverlay2D(S3D, {
  now, vw, vh, ovDpr, lay, vis, bodies3D, mainStarPos, isGM, applySphereClipMask, ships3D = null, gpuShipIds = null, pings = null
}) {
  const ctx = S3D.ovCtx;
  if (!ctx) return;
  const cam = S3D.cam;
  ctx.setTransform(ovDpr, 0, 0, ovDpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);
  if (Array.isArray(S3D.hits)) S3D.hits.length = 0;
  else S3D.hits = [];

  // 2a. Маска выреза 3D-сфер и 3D-станций (орбиты не рвутся и не залезают на планеты)
  const sphereMask = [];
  for (let i = 0; i < bodies3D.length; i++) {
    const it = bodies3D[i];
    const isCustomGlb = Boolean(!it.isMasked && it.spec?.customGlbUrl);
    const isSolidGlb = isCustomGlb || (it.spec && (it.spec.kind === 12 || it.spec.kind === 13 || it.spec.kind === 14));
    if (!it.isStar && !it.isSphere && !isSolidGlb) continue;
    const sp = cam.projectWorld(it.pos[0], it.pos[1], it.pos[2], _pA);
    if (sp.visible && sp.depth > 10) {
      const k = (isCustomGlb && it.isSphere) ? 1.05 : isCustomGlb ? 0.78 : isSolidGlb ? 0.68 : 0.98;
      sphereMask.push({ x: sp.x, y: sp.y, r: Math.max(5, it.r * sp.scale * k) });
    }
  }

  ctx.save();
  if (sphereMask.length) applySphereClipMask(ctx, vw, vh, sphereMask);

  for (let gi = 0; gi < lay.groups.length; gi++) {
    const gr = lay.groups[gi];
    const gcx = gr.c[0] - CX, gcz = gr.c[1] - CY;
    if (gr.bioIn > 0 && gr.bioOut > gr.bioIn + 15) {
      const segs = 64;
      ctx.save();
      ctx.beginPath();
      clipPathBegin(ctx, cam);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const wx = gcx + Math.cos(a) * gr.bioOut, wz = gcz + Math.sin(a) * gr.bioOut;
        clipPathWorld(wx, 0, wz);
        if (i < segs) { _bioOuterPts[i][0] = wx; _bioOuterPts[i][1] = 0; _bioOuterPts[i][2] = wz; }
      }
      clipPathBreak();
      for (let i = segs; i >= 0; i--) {
        const a = (i / segs) * Math.PI * 2;
        const wx = gcx + Math.cos(a) * gr.bioIn, wz = gcz + Math.sin(a) * gr.bioIn;
        clipPathWorld(wx, 0, wz);
        if (i < segs) { _bioInnerPts[i][0] = wx; _bioInnerPts[i][1] = 0; _bioInnerPts[i][2] = wz; }
      }
      const drewBio = clipPathEnd();
      const allFront = clipPathAllFront();
      if (drewBio) {
        ctx.strokeStyle = "rgba(92, 224, 168, 0.22)";
        ctx.lineWidth = 0.85;
        ctx.setLineDash([3, 8]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (allFront) {
        ctx.beginPath();
        const hasOut = traceClippedPolygon(ctx, cam, _bioOuterPts, { isWorld: true });
        if (hasOut) {
          traceClippedPolygon(ctx, cam, _bioInnerPts, { isWorld: true });
          ctx.fillStyle = "rgba(74, 214, 154, 0.012)";
          ctx.fill("evenodd");
        }
      }
      ctx.restore();
    }

    for (let oi = 0; oi < gr.orbits.length; oi++) {
      const o = gr.orbits[oi];
      const incl = o._incl ?? (((hashStr(o.b.id) % 11) - 5) * 0.018);
      const selO = D.body === o.b.id;
      const hovO = S3D.hoverId === o.b.id;
      const focusedHere = S3D.focusBodyId === o.b.id;
      ctx.save();
      ctx.beginPath();
      const segs = 72;
      clipPathBegin(ctx, cam);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        clipPathWorld(gcx + Math.sin(a) * o.r, Math.sin(a + oi) * o.r * incl, gcz - Math.cos(a) * o.r);
      }
      if (clipPathEnd()) {
        ctx.strokeStyle = selO
          ? hexToRgba(vis.accentHex, focusedHere ? 0.56 : 0.85)
          : hovO ? "rgba(255,244,214,0.56)" : o.main ? hexToRgba(vis.accentHex, 0.34) : "rgba(182, 206, 232, 0.17)";
        ctx.lineWidth = selO ? (focusedHere ? 1.25 : 1.55) : o.main ? 1.1 : 0.85;
        if (!selO && !o.main) ctx.setLineDash([4, 6]);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 2a-bis. Кольца спутников вокруг планет (ровная наклонная орбита, синхронная с specs.mjs)
  for (let bi = 0; bi < bodies3D.length; bi++) {
    const it = bodies3D[bi];
    if (!it.isMoon || !it.parentPos || !it.moonOrbR) continue;
    const mTiltPhase = Number.isFinite(it.moonTiltPhase) ? it.moonTiltPhase : 0;
    const mTiltY = Number.isFinite(it.moonTiltY) ? it.moonTiltY : 3.2;
    ctx.save();
    ctx.beginPath();
    const mSeg = 40;
    clipPathBegin(ctx, cam);
    for (let i = 0; i <= mSeg; i++) {
      const a = (i / mSeg) * Math.PI * 2;
      clipPathWorld(
        it.parentPos[0] + Math.sin(a) * it.moonOrbR,
        it.parentPos[1] + Math.sin(a + mTiltPhase) * mTiltY,
        it.parentPos[2] - Math.cos(a) * it.moonOrbR
      );
    }
    if (clipPathEnd()) {
      ctx.strokeStyle = D.body === it.id ? hexToRgba(vis.accentHex, 0.72) : "rgba(182, 212, 240, 0.24)";
      ctx.lineWidth = D.body === it.id ? 1.15 : 0.75;
      ctx.setLineDash([2, 4]);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();

  // 2a-syszones, пояса, предпросмотр редактора и периметр Точки Мандевилля
  drawSystemZonesAndBeltsLayer(S3D, ctx, cam, lay, vis, isGM, measureTextCached);
  drawSystemEditorPreviewLayer(S3D, ctx, cam, lay, vis, measureTextCached);
  const mandWorldPos = drawMandevillePerimeterLayer(S3D, ctx, cam, lay, vis);

  // 2c. Выделения и чёткие подписи всех тел (строго 1 measureText на тело!)
  const byBodyScreen = new Map();
  for (let bi = 0; bi < bodies3D.length; bi++) {
    const it = bodies3D[bi];
    const p = cam.projectWorld(it.pos[0], it.pos[1], it.pos[2], _pA);
    if (!p.visible) continue;
    const px = p.x, py = p.y;
    // Custom GLBs are rendered ~1.5 times the orbital radius, plus focus scale.
    const hull = S3D.gl && !it.isMasked && it.spec?.customGlbUrl;
    const frameScale = hull ? (D.body === it.id || S3D.hoverId === it.id ? 1.67 : 1.54) : 1;
    const sr = it.isWarpRift && it.hasRiftPath
      ? Math.max(14, Math.min(34, (it.riftWidth || 56) * p.scale * 0.36))
      : Math.max(it.isMoon ? 7 : 12, it.r * p.scale * frameScale);
    byBodyScreen.set(it.id, { x: px, y: py, sr, worldPos: it.pos, worldR: it.r });
    const selB = D.body === it.id;
    const hovB = S3D.hoverId === it.id;

    if (it.isWarpRift && it.hasRiftPath && !it.isMasked) {
      drawDrawnRiftOverlay(ctx, cam, it, {
        selB, hovB, hasGl: Boolean(S3D.gl), scaleAtMid: p.scale, hits: S3D.hits, hexToRgba, tmpPt: _pB
      });
    }

    if (!S3D.gl && !it.isStar && !it.isSphere && !(it.isWarpRift && it.hasRiftPath)) {
      const bt = it.isMasked ? "signal" : it.body.system.bodyType;
      const col = it.isMasked ? "#82d8ff" : (bt === "warpGate" ? "#d48cff" : bt === "warpRift" ? "#f258a8" : bt === "shipGraveyard" ? "#d4ae60" : bt === "anomaly" ? "#f06870" : bt === "derelict" ? "#a6b4c4" : "#82d8ff");
      drawOrbitalStructure(ctx, bt, px, py, Math.max(10.5, Math.min(18, sr * 0.95)), S3D.time, col, selB);
    }

    if ((selB || hovB) && !(it.isWarpRift && it.hasRiftPath)) {
      const retR = sr + 6.5;
      ctx.save();
      ctx.strokeStyle = selB ? vis.accentHex : "rgba(255,244,214,0.74)";
      ctx.lineWidth = selB ? 1.65 : 1.15;
      for (let q = 0; q < 4; q++) {
        const a0 = q * Math.PI * 0.5 + 0.24;
        ctx.beginPath();
        ctx.arc(px, py, retR, a0, a0 + Math.PI * 0.5 - 0.48);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (!it.isMoon || selB || hovB || cam.dist < 560) {
      const own = it.isMasked ? null : ownerInfo(it.body.system, isGM);
      ctx.save();
      ctx.font = `${selB || it.main ? "600" : "500"} ${selB ? 11.5 : 10.5}px ${FONT_MONO}`;
      const txt = it.name.toUpperCase();
      const lx = Math.round(px);
      const ty = Math.round(py + sr + 14);
      const rawTw = (selB || hovB || own) ? measureTextCached(S3D, ctx, txt) : 0;
      if (selB || hovB) {
        const tw = Math.round(rawTw + 14);
        ctx.fillStyle = "rgba(6, 9, 16, 0.94)";
        ctx.strokeStyle = hexToRgba(vis.accentHex, selB ? 0.90 : 0.45);
        ctx.lineWidth = 1;
        ctx.fillRect(Math.round(lx - tw * 0.5), ty - 9, tw, 17);
        ctx.strokeRect(Math.round(lx - tw * 0.5) + 0.5, ty - 8.5, tw - 1, 16);
      } else {
        ctx.strokeStyle = "rgba(2, 5, 11, 0.96)";
        ctx.lineWidth = 2.2;
        ctx.lineJoin = "round";
        ctx.textAlign = "center";
        ctx.strokeText(txt, lx, ty + 3);
      }
      ctx.fillStyle = selB ? "#fff6de" : it.main ? "#f6e4b4" : "#dce6f4";
      ctx.textAlign = "center";
      ctx.fillText(txt, lx, ty + 3);
      if (own) {
        ctx.fillStyle = own.color || vis.accentHex;
        ctx.beginPath(); ctx.arc(lx - rawTw * 0.5 - 7, ty, 2.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    S3D.hits.push({ kind: "body", id: it.id, name: it.name, sub: it.sub, x: px, y: py, r: Math.max(15, sr + 4) });
  }

  // 2d. Корабли в системе
  let shipEntries = ships3D;
  if (!Array.isArray(shipEntries)) {
    if (S3D.shipsCtxRef !== S3D.ctx) {
      S3D.shipsCtxRef = S3D.ctx;
      S3D.shipsCache = fleetList(S3D.ctx.A).filter(f => f.sys === S3D.actorId && !f.inWarp);
    }
    const ships = S3D.shipsCache || [];
    shipEntries = ships.map((f, idx) => {
      const targetInfo = (f.body && byBodyScreen.get(f.body)) || null;
      const atMandeville = !targetInfo?.worldPos;
      const targetWorld = atMandeville ? mandWorldPos : targetInfo.worldPos;
      const orbRadW = atMandeville ? (32 + idx * 16) : Math.max(30, (targetInfo?.worldR || 20) * 1.35 + 18 + idx * 16);
      const yOff = atMandeville ? 5 : 6;
      const orbAng = S3D.time * (0.072 / (1 + idx * 0.18)) + idx * 1.45;
      const destWorld = [
        targetWorld[0] + Math.cos(orbAng) * orbRadW,
        targetWorld[1] + yOff,
        targetWorld[2] + Math.sin(orbAng) * orbRadW
      ];
      let tr = S3D.shipTrack.get(f.id);
      const targetKey = (f.body && targetInfo?.worldPos) ? f.body : "__mand__";
      if (!tr) {
        tr = { bodyKey: targetKey, fromPos: [...destWorld], t0: now - 10000, dur: 1 };
        S3D.shipTrack.set(f.id, tr);
      } else if (tr.bodyKey !== targetKey) {
        tr = { bodyKey: targetKey, fromPos: tr.lastPos || [...mandWorldPos], t0: now, dur: 3000 };
        S3D.shipTrack.set(f.id, tr);
      }
      const flyU = Math.max(0, Math.min(1, (now - tr.t0) / Math.max(1, tr.dur)));
      let shipWorld = destWorld;
      let prevWorld = [
        targetWorld[0] + Math.cos(orbAng - 0.06) * orbRadW,
        targetWorld[1] + yOff,
        targetWorld[2] + Math.sin(orbAng - 0.06) * orbRadW
      ];
      let arcPts = null;
      const wakePts = [];
      if (flyU < 1) {
        const e = flyU < 0.5 ? 4 * flyU * flyU * flyU : 1 - Math.pow(-2 * flyU + 2, 3) / 2;
        const midX = (tr.fromPos[0] + destWorld[0]) * 0.5 - (destWorld[2] - tr.fromPos[2]) * 0.22;
        const midZ = (tr.fromPos[2] + destWorld[2]) * 0.5 + (destWorld[0] - tr.fromPos[0]) * 0.22;
        const evalArc = t => {
          const mt = 1 - t;
          return [
            mt * mt * tr.fromPos[0] + 2 * mt * t * midX + t * t * destWorld[0],
            mt * mt * tr.fromPos[1] + 2 * mt * t * 18 + t * t * destWorld[1],
            mt * mt * tr.fromPos[2] + 2 * mt * t * midZ + t * t * destWorld[2]
          ];
        };
        shipWorld = evalArc(e);
        prevWorld = evalArc(Math.max(0, e - 0.025));
        arcPts = [];
        for (let s = 0; s <= 16; s++) arcPts.push(evalArc(s / 16));
        for (let s = 0; s <= 8; s++) wakePts.push(evalArc(Math.max(0, e - 0.20 * (1 - s / 8))));
      } else {
        for (let s = 0; s <= 8; s++) {
          const a = orbAng - 0.44 * (1 - s / 8);
          wakePts.push([
            targetWorld[0] + Math.cos(a) * orbRadW,
            targetWorld[1] + yOff,
            targetWorld[2] + Math.sin(a) * orbRadW
          ]);
        }
      }
      tr.lastPos = shipWorld;
      return { f, idx, shipWorld, prevWorld, wakePts, flyU, arcPts, sCol: f.color || vis.accentHex };
    });
  }

  for (let idx = 0; idx < shipEntries.length; idx++) {
    const sh = shipEntries[idx];
    const { f, shipWorld, prevWorld, wakePts, flyU, arcPts } = sh;
    const sCol = sh.sCol || f.color || vis.accentHex;
    if (flyU < 1 && arcPts?.length) {
      ctx.save();
      ctx.beginPath();
      clipPathBegin(ctx, cam);
      for (let s = 0; s < arcPts.length; s++) {
        const pt = arcPts[s];
        clipPathWorld(pt[0], pt[1], pt[2]);
      }
      const penArc = clipPathEnd();
      if (penArc) {
        ctx.strokeStyle = hexToRgba(sCol, 0.48 * (1 - flyU * 0.4));
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 5]);
        ctx.stroke();
      }
      ctx.restore();
    }

    const pShip = cam.projectWorld(shipWorld[0], shipWorld[1], shipWorld[2], _pA);
    if (!pShip.visible) continue;
    const pPrev = cam.projectWorld(prevWorld[0], prevWorld[1], prevWorld[2], _pB);
    const hasPrev = pPrev.depth > 10;
    const sx = pShip.x, sy = pShip.y;
    const heading = (hasPrev && Math.hypot(sx - pPrev.x, sy - pPrev.y) > 0.5) ? Math.atan2(sy - pPrev.y, sx - pPrev.x) : -0.48;
    const factionKind = resolveShipFactionKind(f);
    const selS = D.sel?.kind === "ship" && D.sel.id === f.id;
    const hasGpuShip = Boolean(gpuShipIds?.has(f.id));
    const pulseWave = (S3D.time * 0.36 + idx * 0.37) % 1;

    ctx.save();
    ctx.strokeStyle = hexToRgba(sCol, (1 - pulseWave) * 0.58);
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(sx, sy, (hasGpuShip ? 16 : 14) + pulseWave * 16, 0, Math.PI * 2); ctx.stroke();

    if (Array.isArray(wakePts) && wakePts.length >= 2) {
      const segCount = wakePts.length - 1;
      for (let s = 0; s < segCount; s++) {
        const w0 = wakePts[s], w1 = wakePts[s + 1];
        const p0 = cam.projectWorld(w0[0], w0[1], w0[2], _pA);
        const p1 = cam.projectWorld(w1[0], w1[1], w1[2], _pB);
        if (p0.depth <= 10 || p1.depth <= 10) continue;
        const frac = (s + 1) / segCount;
        ctx.strokeStyle = hexToRgba(sCol, frac * frac * (flyU < 1 ? 0.80 : 0.66));
        ctx.lineWidth = (flyU < 1 ? 1.1 : 0.8) + frac * (flyU < 1 ? 2.1 : 1.6);
        ctx.beginPath();
        if (traceClippedScreenSegment(ctx, p0.x, p0.y, p1.x, p1.y, vw, vh)) {
          ctx.stroke();
        }
      }
    } else if (hasPrev) {
      const gTail = ctx.createLinearGradient(sx, sy, pPrev.x, pPrev.y);
      gTail.addColorStop(0, hexToRgba(sCol, 0.88));
      gTail.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.strokeStyle = gTail;
      ctx.lineWidth = flyU < 1 ? 3.2 : 2.4;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(pPrev.x, pPrev.y); ctx.stroke();
    }

    if (!hasGpuShip) {
      ctx.fillStyle = "rgba(5, 9, 18, 0.94)";
      ctx.strokeStyle = selS ? "#ffffff" : sCol;
      ctx.lineWidth = selS ? 2.4 : 1.9;
      ctx.beginPath(); ctx.arc(sx, sy, 14.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      drawShipGlyph(ctx, sx, sy, 10.2, factionKind, sCol, heading);
    } else {
      ctx.strokeStyle = hexToRgba(selS ? "#ffffff" : sCol, selS ? 0.90 : 0.55);
      ctx.lineWidth = selS ? 2.1 : 1.3;
      ctx.beginPath(); ctx.arc(sx, sy, 17, 0, Math.PI * 2); ctx.stroke();
    }

    const lbl = f.name.toUpperCase();
    ctx.font = `700 10.5px ${FONT_UI}`;
    const tw = measureTextCached(S3D, ctx, lbl);
    const bx = sx + 19, by = sy - 9.5, bw = tw + 18, bh = 19;
    ctx.fillStyle = "rgba(6, 10, 18, 0.94)";
    ctx.strokeStyle = selS ? "#ffffff" : hexToRgba(sCol, 0.88);
    ctx.lineWidth = 1.1;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    ctx.fillStyle = sCol;
    ctx.fillRect(bx + 1, by + 1, 3.5, bh - 2);
    ctx.fillStyle = "#fff8e8";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(lbl, bx + 9, sy + 0.5);
    ctx.restore();
    S3D.hits.push({ kind: "ship", id: f.id, name: f.name, sub: "Корабль в системе", x: sx, y: sy, r: 20 });
  }

  // 2d-fx. Пустотная тактика: секторы огня, векторы манёвров и боевые VFX
  renderVoidFxOverlay2D(S3D, ctx, { now, lay, bodies3D, ships3D: shipEntries, vis });

  // 2e. Сетевые тактические пинги (Shift + ЛКМ)
  drawTacticalPingsLayer(S3D, ctx, cam, lay, now, isGM, pings, measureTextCached);

  const qb = S3D._quickbarEl;
  if (qb) {
    const selScr = D.body && !editing() ? byBodyScreen.get(D.body) : null;
    const onScreen = Boolean(selScr && selScr.x > 40 && selScr.x < vw - 40 && selScr.y > 40 && selScr.y < vh - 30);
    if (!onScreen) {
      if (qb.classList.contains("on")) qb.classList.remove("on");
    } else {
      const hasSysShip = Array.isArray(shipEntries) ? shipEntries.some(se => se.f?.canMove) : false;
      if (S3D._qbBodyId !== D.body || S3D._qbHasShip !== hasSysShip) {
        S3D._qbBodyId = D.body;
        S3D._qbHasShip = hasSysShip;
        qb.innerHTML = `<button type="button" data-act="body-focus" title="Фокус камеры"><i class="fa-solid fa-crosshairs"></i><span>Фокус</span></button>`
          + (hasSysShip ? `<button type="button" data-act="sv3d-send-ship" title="Направить корабль на орбиту"><i class="fa-solid fa-location-arrow"></i><span>Корабль</span></button><button type="button" data-act="body-auspex" title="Ауспекс-сканирование"><i class="fa-solid fa-satellite-dish"></i><span>Ауспекс</span></button>` : "")
          + `<button type="button" data-act="body-sheet" title="Открыть досье тела"><i class="fa-solid fa-book-open"></i><span>Досье</span></button>`;
        if (!qb.classList.contains("on")) qb.classList.add("on");
        S3D._qbW = qb.offsetWidth || (hasSysShip ? 310 : 165);
      } else if (!qb.classList.contains("on")) {
        qb.classList.add("on");
      }
      const halfW = (S3D._qbW || 220) * 0.5;
      const qx = Math.max(halfW + 12, Math.min(vw - halfW - 12, selScr.x));
      const qy = Math.max(12, Math.min(vh - 46, selScr.y - selScr.sr - 46));
      qb.style.left = `${Math.round(qx)}px`;
      qb.style.top = `${Math.round(qy)}px`;
    }
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
