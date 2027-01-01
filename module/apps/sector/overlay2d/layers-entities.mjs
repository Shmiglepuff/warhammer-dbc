// module/apps/sector/overlay2d/layers-entities.mjs
// Слои сущностей 2D-оверлея: оркестратор систем/флота + приоритетные подписи с анти-коллизией и Zoom-LOD.

import { ZONE_KINDS, D } from "../state-storage.mjs";
import { hexToRgba, resolveEraNodeState } from "../holo-visual.mjs";
import { TERRITORY_VARIANTS } from "../map-backdrop.mjs";
import {
  FONT_DISPLAY, FONT_UI, FONT_MONO, ROLE_MICRO_LABEL, clamp, cachedPolyBbox,
  liftReadableHex, drawTrackedText, drawArcedTitle
} from "./primitives.mjs";
import { renderSystemsLayer, renderFleetLayer } from "./layers-systems-fleet.mjs";

const _pA = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };

const SYS_SLOT_PENALTIES = [0, 18, 26, 30];
const SYS_HYSTERESIS_PX2 = 180;
const SYS_MIN_COLLISION_PX2 = 48;
const AREA_HYSTERESIS_PX2 = 320;
const CAM_SETTLE_MS = 220;

function calcBoxOverlapArea(box, occ) {
  let score = 0;
  for (let i = 0; i < occ.length; i++) {
    const o = occ[i];
    const ox = Math.min(box[2], o[2]) - Math.max(box[0], o[0]);
    const oy = Math.min(box[3], o[3]) - Math.max(box[1], o[1]);
    if (ox > 0 && oy > 0) score += ox * oy;
  }
  return score;
}

/**
 * Выбирает стабильный слот подписи системы с блокировкой на время вращения камеры
 * и гистерезисом в покое, чтобы подписи не «прыгали» вокруг звёзд при повороте.
 */
export function resolveStableSystemSlot(prevSlot, cands, occ, bounds, { camFrozen = false } = {}) {
  const n = cands.length;
  const hasPrev = Number.isInteger(prevSlot) && prevSlot >= 0 && prevSlot < n;
  const isOut = box => box[0] < bounds.left || box[2] > bounds.right || box[1] < bounds.top || box[3] > bounds.bottom;

  if (camFrozen) {
    const idx = hasPrev ? prevSlot : 0;
    const c = cands[idx];
    const box = c.box;
    const ovArea = calcBoxOverlapArea(box, occ);
    return { slotIdx: idx, overlap: ovArea, outOfBounds: isOut(box) };
  }

  let bestIdx = 0;
  let bestScore = Infinity;
  let bestOverlap = 0;
  let bestOut = false;
  let prevScore = Infinity;
  let prevOverlap = 0;
  let prevOut = false;

  for (let i = 0; i < n; i++) {
    const box = cands[i].box;
    const out = isOut(box);
    const ovArea = calcBoxOverlapArea(box, occ);
    const sc = ovArea + (SYS_SLOT_PENALTIES[i] ?? 32) + (out ? 1e7 : 0);
    if (i === prevSlot) {
      prevScore = sc;
      prevOverlap = ovArea;
      prevOut = out;
    }
    if (sc < bestScore) {
      bestScore = sc;
      bestIdx = i;
      bestOverlap = ovArea;
      bestOut = out;
    }
  }

  if (hasPrev) {
    const keepPrev = (!prevOut || bestOut)
      && (prevOverlap <= SYS_MIN_COLLISION_PX2 || (bestScore + SYS_HYSTERESIS_PX2) >= prevScore);
    if (keepPrev) {
      return { slotIdx: prevSlot, overlap: prevOverlap, outOfBounds: prevOut };
    }
  }
  return { slotIdx: bestIdx, overlap: bestOverlap, outOfBounds: bestOut };
}

/**
 * Выбирает стабильное смещение заголовка субсектора/зоны с блокировкой при вращении камеры
 * и гистерезисом в покое (исключает телепортацию названий областей на 30–85 px).
 */
export function resolveStableAreaOffset(prevIdx, cx, cy, tw, th, offsets, occ, bounds, { camFrozen = false } = {}) {
  const n = offsets.length;
  const hasPrev = Number.isInteger(prevIdx) && prevIdx >= 0 && prevIdx < n;
  const evalAt = idx => {
    const [dx, dy] = offsets[idx];
    const x = cx + dx, y = cy + dy;
    const box = [x - tw * 0.5, y - th * 0.5, x + tw * 0.5, y + th * 0.5];
    const out = box[0] < bounds.left || box[2] > bounds.right || box[1] < bounds.top || box[3] > bounds.bottom;
    const ovArea = calcBoxOverlapArea(box, occ);
    const distPen = Math.hypot(dx, dy) * 0.6;
    return { idx, dx, dy, box, ovArea, out, score: ovArea + distPen + (out ? 1e7 : 0) };
  };

  if (camFrozen) {
    return evalAt(hasPrev ? prevIdx : 0);
  }

  let best = null;
  let prev = null;
  for (let i = 0; i < n; i++) {
    const r = evalAt(i);
    if (i === prevIdx) prev = r;
    if (!best || r.score < best.score) best = r;
  }

  if (prev && (!prev.out || best.out) && (prev.ovArea <= 40 || (best.score + AREA_HYSTERESIS_PX2) >= prev.score)) {
    return prev;
  }
  return best;
}

export function renderEntityLayers(ov, ctx, frame, routeByPair) {
  const {
    cam, A, vis, state, ch, lod, isCoolTheme, ed, isGM, layers, safe,
    activeEra, isSel, isHov, dragPrev,
    placed, visSubs, visZones, visLabels, connectedSys
  } = frame;

  // ── 5. Звёздные системы и миры ──
  const { projectedSys, bodyRadiusById, dimById, isGalactic, searchQ } = renderSystemsLayer(ov, ctx, frame);

  // ── 6. Корабли флота ──
  renderFleetLayer(ov, ctx, frame, projectedSys);

  // ── 7. Приоритетные подписи систем + стабильная анти-коллизия без прыжков при вращении камеры ──
  const nowMs = state.nowMs ?? (typeof performance !== "undefined" ? performance.now() : 0);
  if (ov._labelAtlasRef !== A) {
    ov._labelAtlasRef = A;
    ov._sysLabelState?.clear?.();
    ov._areaLabelState?.clear?.();
    ov._camTrack = null;
  }
  const sysLabelState = ov._sysLabelState || (ov._sysLabelState = new Map());
  const areaLabelState = ov._areaLabelState || (ov._areaLabelState = new Map());
  if (sysLabelState.size > 400) sysLabelState.clear();
  if (areaLabelState.size > 400) areaLabelState.clear();

  const camTrack = ov._camTrack || (ov._camTrack = {
    yaw: cam.yaw || 0,
    pitch: cam.pitch || 0,
    dist: cam.dist || 1000,
    tx: cam.tx || 0,
    tz: cam.tz || 0,
    lastMoveAt: -1e9,
    lastFrameAt: nowMs
  });
  const dtSec = clamp((nowMs - (camTrack.lastFrameAt || nowMs)) / 1000, 0.004, 0.08);
  const dYaw = Math.abs((cam.yaw || 0) - camTrack.yaw);
  const dPitch = Math.abs((cam.pitch || 0) - camTrack.pitch);
  const dDist = Math.abs((cam.dist || 0) - camTrack.dist);
  const dPan = Math.hypot((cam.tx || 0) - camTrack.tx, (cam.tz || 0) - camTrack.tz);
  const velMove = Math.abs(cam.yawVel || 0) > 0.0025 || Math.abs(cam.pitchVel || 0) > 0.0025
    || Math.abs(cam.zoomVel || 0) > 0.002 || Math.hypot(cam.vx || 0, cam.vz || 0) > 1.2;
  const activeNavDrag = dragPrev?.mode === "holo-orbit" || dragPrev?.mode === "holo-pan"
    || D.drag?.mode === "holo-orbit" || D.drag?.mode === "holo-pan";
  const isCamMoving = dYaw > 0.0004 || dPitch > 0.0004 || dDist > 0.8 || dPan > 0.8
    || velMove || activeNavDrag || Boolean(cam.fly);
  if (isCamMoving) camTrack.lastMoveAt = nowMs;
  const camFrozen = isCamMoving || (nowMs - camTrack.lastMoveAt < CAM_SETTLE_MS);
  camTrack.yaw = cam.yaw || 0;
  camTrack.pitch = cam.pitch || 0;
  camTrack.dist = cam.dist || 1000;
  camTrack.tx = cam.tx || 0;
  camTrack.tz = cam.tz || 0;
  camTrack.lastFrameAt = nowMs;

  // Единый zoom-масштаб от дистанции камеры (не зависит от yaw/pitch -> заголовки не дрожат при повороте!)
  const zoomScale = (cam.vh && cam.tanHalfY && cam.dist)
    ? (cam.vh / (2 * cam.tanHalfY * Math.max(120, cam.dist)))
    : 0.7;
  const glideK = 1 - Math.exp(-dtSec * 14);
  let labelAnimating = false;

  // В occ входят только стабильные опоры (панели UI, звёзды и подписи), но НЕ кружащиеся по орбитам корабли
  const occ = [];
  const leftGuard = Math.max(0, Number(safe.left) || 0);
  if (leftGuard > 0) occ.push([0, 0, leftGuard + 10, cam.vh]);
  occ.push([leftGuard, 0, leftGuard + 340, Math.max(86, Number(safe.top) || 86)]);
  occ.push([leftGuard, cam.vh - Math.max(64, Number(safe.bottom) || 64), leftGuard + 420, cam.vh]);
  occ.push([cam.vw - 260, cam.vh - 150, cam.vw, cam.vh]);
  for (const s of placed) {
    const pr = projectedSys.get(s.id);
    const br = Math.max(14, (bodyRadiusById.get(s.id) || 12) + 4);
    if (pr?.visible) occ.push([pr.x - br, pr.y - br, pr.x + br, pr.y + br]);
  }
  // Учитываем статичные плашки кораблей на якоре, чтобы подпись системы не наползала на имя флагмана
  for (const sh of (ov.hits.ships || [])) {
    if (Array.isArray(sh?.box) && sh.box.length === 4) {
      occ.push([sh.box[0] - 4, sh.box[1] - 4, sh.box[2] + 4, sh.box[3] + 4]);
    }
  }

  const sysBounds = { left: leftGuard + 8, right: cam.vw - 10, top: 10, bottom: cam.vh - 10 };
  const areaBounds = { left: leftGuard + 12, right: cam.vw - 12, top: 14, bottom: cam.vh - 14 };

  const placeAreaTitle = (key, cx, cy, tw, th, stepY = 24, stepX = 32) => {
    const offsets = [
      [0, 0], [0, -stepY], [0, stepY], [-stepX, 0], [stepX, 0],
      [0, -stepY * 1.6], [0, stepY * 1.6], [-stepX, -stepY], [stepX, -stepY],
      [-stepX, stepY], [stepX, stepY]
    ];
    let st = areaLabelState.get(key);
    const picked = resolveStableAreaOffset(st ? st.offIdx : -1, cx, cy, tw, th, offsets, occ, areaBounds, { camFrozen });
    if (!st) {
      st = { offIdx: picked.idx, offX: picked.dx, offY: picked.dy };
      areaLabelState.set(key, st);
    } else {
      st.offIdx = picked.idx;
      if (!camFrozen) {
        const errX = picked.dx - st.offX;
        const errY = picked.dy - st.offY;
        if (Math.hypot(errX, errY) > 0.35) {
          st.offX += errX * glideK;
          st.offY += errY * glideK;
          labelAnimating = true;
        } else {
          st.offX = picked.dx;
          st.offY = picked.dy;
        }
      }
    }
    const lx = cx + st.offX;
    const ly = cy + st.offY;
    const finalBox = [lx - tw * 0.5, ly - th * 0.5, lx + tw * 0.5, ly + th * 0.5];
    occ.push(finalBox);
    return [lx, ly, finalBox];
  };

  const drawSubsectorTitles = () => {
    if (layers.subsectors === false || layers.labels === false) return;
    const baseSubFs = Math.round(clamp(13.5 * Math.pow(zoomScale * 1.4, 0.26) * lod.subsectorScale, 11.5, 19.5) * 2) * 0.5;
    for (let idx = 0; idx < visSubs.length; idx++) {
      const sb = visSubs[idx];
      if (!sb.poly?.length || !sb.name) continue;
      const b = cachedPolyBbox(sb.poly);
      const hasCustomPos = Array.isArray(sb.labelPos) && Number.isFinite(Number(sb.labelPos[0])) && Number.isFinite(Number(sb.labelPos[1]));
      const dragPos = (dragPrev?.mode === "area-label" && dragPrev.kind === "subsector" && dragPrev.id === sb.id) ? dragPrev.atlasPos : null;
      const ax = dragPos ? dragPos[0] : (hasCustomPos ? Number(sb.labelPos[0]) : (b.x + b.x2) * 0.5);
      const ay = dragPos ? dragPos[1] : (hasCustomPos ? Number(sb.labelPos[1]) : (b.y + b.y2) * 0.5);
      const cp = cam.projectAtlas(ax, ay, 0, _pA);
      if (!cp.visible) continue;
      const col = sb.color || vis.accentHex;
      const hi = isSel("subsector", sb.id) || isHov("subsector", sb.id);
      ctx.save();
      const fs = baseSubFs;
      const fontStr = `600 ${fs.toFixed(1)}px ${FONT_DISPLAY}`;
      ctx.font = fontStr;
      const txt = sb.name.toUpperCase();
      const track = fs * 0.28;
      const tw = ov._measureText(ctx, txt, fontStr) + Math.max(0, txt.length - 1) * track + 16;
      const areaKey = `sub:${sb.id}`;
      let lx, ly;
      if (dragPos || hasCustomPos) {
        areaLabelState.delete(areaKey);
        lx = cp.x; ly = cp.y;
      } else {
        [lx, ly] = placeAreaTitle(areaKey, cp.x, cp.y, tw, fs + 12, 26, 38);
      }
      const defaultLift = ((b.y + b.y2) * 0.5 < ch * 0.5) ? 9 : -9;
      const rawCurve = (dragPrev?.mode === "label-curve" && dragPrev.kind === "subsector" && dragPrev.id === sb.id)
        ? dragPrev.curve
        : (Number.isFinite(Number(sb.labelCurve)) ? Number(sb.labelCurve) : defaultLift);
      const rawAngle = (dragPrev?.mode === "label-rot" && dragPrev.kind === "subsector" && dragPrev.id === sb.id)
        ? dragPrev.angle
        : (Number.isFinite(Number(sb.labelAngle)) ? Number(sb.labelAngle) : 0);
      ctx.textBaseline = "middle";
      ctx.fillStyle = hi ? "#ffffff" : liftReadableHex(col, isCoolTheme ? 0.44 : 0.38, isCoolTheme);
      ctx.globalAlpha = hi ? 1.0 : Math.min(0.96, lod.subsectorAlpha * 1.02);
      drawArcedTitle(ctx, txt, lx, ly, track, rawCurve, "rgba(2, 4, 10, 0.96)", 5.6, rawAngle);
      ctx.restore();
      const placedAtlas = (dragPos || hasCustomPos) ? [ax, ay] : cam.screenToAtlas(lx, ly);
      const meta = {
        k: "subsector", id: sb.id, cx: lx, cy: ly, w: tw, h: fs + 12,
        curve: rawCurve, angle: rawAngle, atlasPos: placedAtlas, color: col
      };
      ov.hits.subLabels.push(meta);
      if (ed && D.tool === "select" && isSel("subsector", sb.id) && !sb.labelLocked) {
        ov.hits.activeLabelMeta = meta;
      }
    }
  };

  const prio = s => (isSel(s.nodeKind || "system", s.id) ? 1000 : 0)
    + (isHov(s.nodeKind || "system", s.id) ? 900 : 0)
    + (connectedSys.has(s.id) ? 500 : 0)
    + (s.capital ? 280 : s.key ? 220 : 0)
    + (s.prot ? 90 : 0)
    + (s.habitable || 0) * 5;
  const labelOrder = ov._labelOrder || (ov._labelOrder = []);
  labelOrder.length = 0;
  for (let i = 0; i < placed.length; i++) labelOrder.push(placed[i]);
  labelOrder.sort((a, b) => prio(b) - prio(a));

  if (layers.labels !== false) {
    const hitById = ov._hitById || (ov._hitById = new Map());
    hitById.clear();
    for (let i = 0; i < ov.hits.systems.length; i++) {
      const h = ov.hits.systems[i];
      hitById.set(h.id, h);
    }
    for (const s of labelOrder) {
      const pr = projectedSys.get(s.id);
      if (!pr?.visible) continue;
      const nKind = s.nodeKind || "system";
      const eraSt = resolveEraNodeState(activeEra, s);
      const selNow = isSel(nKind, s.id);
      const hovNow = isHov(nKind, s.id);
      const isConn = connectedSys.has(s.id);
      const isKey = !!(s.key || s.capital);
      const isHit = !!(searchQ && s.name.toLowerCase().includes(searchQ));
      const framed = selNow || hovNow || isConn || isHit;

      const effKeyAlpha = (!isGalactic && placed.length <= 28) ? Math.max(0.84, lod.keyWorldAlpha) : lod.keyWorldAlpha;
      const effSysAlpha = (!isGalactic && placed.length <= 28) ? Math.max(0.55, lod.systemAlpha) : lod.systemAlpha;
      const lodAlpha = framed ? 1.0 : (isKey ? effKeyAlpha : effSysAlpha);
      if (lodAlpha <= 0.04) continue;

      const labelTxt = s.name.toUpperCase();
      const fs = selNow || hovNow ? 11.5 : isKey ? 11.2 : 10.0;
      const fontStr = `${framed || isKey ? "600" : "500"} ${fs}px ${FONT_MONO}`;
      ctx.font = fontStr;
      const track = framed ? 1.4 : 1.1;
      const tw = ov._measureText(ctx, labelTxt, fontStr) + Math.max(0, labelTxt.length - 1) * track;
      const padX = framed ? 9 : 4;
      const padY = framed ? 4.5 : 2;
      const bw = tw + padX * 2;
      const bh = fs + padY * 2;
      const bodyR = bodyRadiusById.get(s.id) || (isKey ? 18 : 13);
      const gap = bodyR + (isKey ? 16 : 12);

      // 4 кардинальных слота вокруг звезды (все центрированы по boxCx -> плавный переход без скачка выравнивания)
      const cands = [
        { offX: 0, offY: gap + bh * 0.5 },
        { offX: 0, offY: -(gap + bh * 0.5) },
        { offX: gap + bw * 0.5, offY: 0 },
        { offX: -(gap + bw * 0.5), offY: 0 }
      ];
      for (let ci = 0; ci < cands.length; ci++) {
        const cx = pr.x + cands[ci].offX;
        const cy = pr.y + cands[ci].offY;
        cands[ci].box = [cx - bw * 0.5, cy - bh * 0.5, cx + bw * 0.5, cy + bh * 0.5];
      }

      let st = sysLabelState.get(s.id);
      const resolved = resolveStableSystemSlot(st ? st.slotIdx : -1, cands, occ, sysBounds, { camFrozen });
      const targetCand = cands[resolved.slotIdx];
      const crowded = resolved.overlap > SYS_MIN_COLLISION_PX2;
      const targetVisAlpha = (crowded && !framed && !isKey) ? 0.62 : 1.0;

      if (!st) {
        st = { slotIdx: resolved.slotIdx, offX: targetCand.offX, offY: targetCand.offY, visAlpha: targetVisAlpha };
        sysLabelState.set(s.id, st);
      } else {
        st.slotIdx = resolved.slotIdx;
        if (!camFrozen) {
          const ex = targetCand.offX - st.offX;
          const ey = targetCand.offY - st.offY;
          if (Math.hypot(ex, ey) > 0.35) {
            st.offX += ex * glideK;
            st.offY += ey * glideK;
            labelAnimating = true;
          } else {
            st.offX = targetCand.offX;
            st.offY = targetCand.offY;
          }
          const ea = targetVisAlpha - st.visAlpha;
          if (Math.abs(ea) > 0.01) {
            st.visAlpha += ea * glideK;
            labelAnimating = true;
          } else {
            st.visAlpha = targetVisAlpha;
          }
        }
      }

      const boxCx = pr.x + st.offX;
      const boxCy = pr.y + st.offY;
      const box = [boxCx - bw * 0.5, boxCy - bh * 0.5, boxCx + bw * 0.5, boxCy + bh * 0.5];
      occ.push([box[0] - 3, box[1] - 3, box[2] + 3, box[3] + 3]);

      const dim = dimById[s.id];
      const baseLblAlpha = dim ? 0.25 : st.visAlpha;
      const lblAlpha = baseLblAlpha * lodAlpha;

      ctx.save();
      ctx.globalAlpha = lblAlpha;
      if (framed) {
        ctx.fillStyle = selNow || hovNow ? "rgba(6, 9, 16, 0.94)" : "rgba(7, 11, 19, 0.84)";
        ctx.strokeStyle = selNow || hovNow ? hexToRgba(vis.accentHex, 0.92) : hexToRgba(vis.frostHex, 0.50);
        ctx.lineWidth = selNow || hovNow ? 1.15 : 0.9;
        ctx.fillRect(box[0], box[1], bw, bh);
        ctx.strokeRect(box[0] + 0.5, box[1] + 0.5, bw - 1, bh - 1);
        if (selNow) {
          ctx.fillStyle = vis.accentHex;
          ctx.fillRect(box[0], box[1], 3, bh);
        }
      }
      ctx.textBaseline = "middle";
      ctx.fillStyle = eraSt.lost ? "#ff9ca4"
        : (eraSt.besieged ? "#ffe094"
          : (selNow || hovNow ? "#ffffff"
            : isKey ? (isCoolTheme ? "#fff2cc" : "#faeac2")
              : isConn ? "#f4f8ff" : "#eef4ff"));
      drawTrackedText(ctx, labelTxt, boxCx, boxCy + 0.5, track, "center", framed ? null : "rgba(2, 5, 11, 0.96)", 4.2);

      if (lod.closeDetailAlpha > 0.30 && !dim) {
        const safeRole = (!isGM && s.role === "chaos") ? "" : (s.role || "");
        const roleKey = eraSt.lost ? "lost" : (safeRole || (s.capital ? "capital" : ""));
        const micro = ROLE_MICRO_LABEL[roleKey] || (s.habitable > 0 ? `${s.habitable} ОБИТ.` : "");
        if (micro) {
          ctx.font = `500 8.5px ${FONT_MONO}`;
          ctx.globalAlpha = lblAlpha * lod.closeDetailAlpha * 0.78;
          ctx.fillStyle = eraSt.lost ? "#ff9ca4" : (isKey ? "#e9d4a2" : "#9db8d6");
          drawTrackedText(ctx, micro, boxCx, box[3] + 6, 1.0, "center", "rgba(2, 4, 10, 0.92)", 3.0);
        }
      }
      ctx.restore();

      const hitRec = hitById.get(s.id);
      if (hitRec) hitRec.box = box;
    }
  }

  // ── 7b. Субсекторы и зоны ──
  if (layers.labels !== false && lod.mapLabelAlpha > 0.05) {
    for (const l of visLabels) {
      const dragPos = dragPrev?.mode === "label" && dragPrev.id === l.id ? dragPrev.atlasPos : null;
      const pr = cam.projectAtlas(dragPos ? dragPos[0] : l.x, dragPos ? dragPos[1] : l.y, 0, _pA);
      if (!pr.visible) continue;
      const txt = String(l.text || "");
      const fs = clamp((l.size || 20) * 0.56, 9.5, 18);
      const estW = Math.max(60, txt.length * fs * 0.72 + 16);
      occ.push([pr.x - estW * 0.5, pr.y - fs * 0.8, pr.x + estW * 0.5, pr.y + fs * 0.8 + 8]);
    }
  }

  drawSubsectorTitles();

  if (layers.zones !== false && layers.labels !== false) {
    const terrZoneFs = Math.round(clamp(11.2 * Math.pow(zoomScale * 1.4, 0.22), 9.8, 14.2) * 2) * 0.5;
    const stdZoneFs = Math.round(clamp(10.2 * Math.pow(zoomScale * 1.4, 0.22), 9.2, 12.6) * 2) * 0.5;
    for (const z of visZones) {
      if (!z.poly?.length) continue;
      const kd = ZONE_KINDS[z.kind] || ZONE_KINDS.hazard;
      const zTitle = z.name || kd.label;
      if (!zTitle) continue;
      const hi = isSel("zone", z.id) || isHov("zone", z.id);
      const zAlpha = hi ? 1.0 : lod.zoneAlpha * 0.94;
      if (zAlpha <= 0.04) continue;
      const b = cachedPolyBbox(z.poly);
      const hasCustomPos = Array.isArray(z.labelPos) && Number.isFinite(Number(z.labelPos[0])) && Number.isFinite(Number(z.labelPos[1]));
      const dragPos = (dragPrev?.mode === "area-label" && dragPrev.kind === "zone" && dragPrev.id === z.id) ? dragPrev.atlasPos : null;
      const ax = dragPos ? dragPos[0] : (hasCustomPos ? Number(z.labelPos[0]) : (b.x + b.x2) * 0.5);
      const ay = dragPos ? dragPos[1] : (hasCustomPos ? Number(z.labelPos[1]) : (b.y + b.y2) * 0.5);
      const cp = cam.projectAtlas(ax, ay, 0, _pA);
      if (!cp.visible) continue;
      const zCol = z.color || kd.color;
      const isTerr = z.kind === "territory";
      const hasTerrEmblem = isTerr && Boolean(z.variant && z.variant !== "none" && TERRITORY_VARIANTS[z.variant]?.art);
      const ownerTxt = isTerr ? String(z.owner || "").trim() : "";
      ctx.save();
      const fs = isTerr ? terrZoneFs : stdZoneFs;
      const fontStr = `700 ${fs.toFixed(1)}px ${isTerr ? FONT_DISPLAY : FONT_MONO}`;
      ctx.font = fontStr;
      const txt = zTitle.toUpperCase();
      const track = fs * (isTerr ? 0.14 : 0.16);
      const tw = ov._measureText(ctx, txt, fontStr) + Math.max(0, txt.length - 1) * track + 12;
      const baseY = (!dragPos && !hasCustomPos && (z.kind === "xenos" || hasTerrEmblem))
        ? cp.y - clamp((b.y2 - b.y) * zoomScale * (hasTerrEmblem ? 0.24 : 0.30), 20, 46)
        : cp.y;
      const boxH = ownerTxt ? fs * 2.0 + 10 : fs + 8;
      const areaKey = `zone:${z.id}`;
      let lx, ly;
      if (dragPos || hasCustomPos) {
        areaLabelState.delete(areaKey);
        lx = cp.x; ly = cp.y;
      } else {
        [lx, ly] = placeAreaTitle(areaKey, cp.x, baseY, tw, boxH, 22, 30);
      }
      const rawCurve = (dragPrev?.mode === "label-curve" && dragPrev.kind === "zone" && dragPrev.id === z.id)
        ? dragPrev.curve
        : (Number.isFinite(Number(z.labelCurve)) ? Number(z.labelCurve) : 0);
      const rawAngle = (dragPrev?.mode === "label-rot" && dragPrev.kind === "zone" && dragPrev.id === z.id)
        ? dragPrev.angle
        : (Number.isFinite(Number(z.labelAngle)) ? Number(z.labelAngle) : 0);
      ctx.textBaseline = "middle";
      ctx.fillStyle = hi ? "#ffffff" : liftReadableHex(z.kind === "void" ? (isCoolTheme ? "#c2daf4" : "#d6cbb4") : zCol, isCoolTheme ? 0.72 : 0.64, isCoolTheme);
      ctx.globalAlpha = zAlpha;
      drawArcedTitle(ctx, txt, lx, ly, track, rawCurve, "rgba(2, 4, 10, 0.97)", 4.4, rawAngle);
      if (ownerTxt) {
        const ofs = clamp(fs * 0.72, 8.0, 10.2);
        const rad = rawAngle * Math.PI / 180;
        const ox = lx - Math.sin(rad) * fs * 0.95;
        const oy = ly + Math.cos(rad) * fs * 0.95;
        ctx.font = `600 ${ofs.toFixed(1)}px ${FONT_UI}`;
        ctx.globalAlpha = zAlpha * (hi ? 0.95 : 0.80);
        drawArcedTitle(ctx, ownerTxt.toUpperCase(), ox, oy, ofs * 0.12, rawCurve * 0.85, "rgba(2, 4, 10, 0.95)", 3.2, rawAngle);
      }
      const placedAtlas = (dragPos || hasCustomPos) ? [ax, ay] : cam.screenToAtlas(lx, ly);
      const meta = {
        k: "zone", id: z.id, cx: lx, cy: ly, w: tw, h: fs + 8, extraH: ownerTxt ? fs * 0.95 : 0,
        curve: rawCurve, angle: rawAngle, atlasPos: placedAtlas, color: zCol,
        x1: lx - tw * 0.5, y1: ly - fs * 0.6, x2: lx + tw * 0.5, y2: ly + (ownerTxt ? fs * 1.45 : fs * 0.6)
      };
      ov.hits.zoneLabels.push(meta);
      if (ed && D.tool === "select" && isSel("zone", z.id) && !z.labelLocked) {
        ov.hits.activeLabelMeta = meta;
      }
      ctx.restore();
    }
  }

  // ── 8. Картографические подписи и пограничные указатели ──
  if (layers.labels !== false) {
    for (const l of visLabels) {
      const hi = isSel("label", l.id) || isHov("label", l.id);
      const lAlpha = hi ? 1.0 : lod.mapLabelAlpha;
      if (lAlpha <= 0.04) continue;
      const dragPos = (dragPrev?.mode === "label" || (dragPrev?.mode === "area-label" && dragPrev.kind === "label")) && dragPrev.id === l.id
        ? dragPrev.atlasPos : null;
      const lx = dragPos ? dragPos[0] : l.x;
      const ly = dragPos ? dragPos[1] : l.y;
      const pr = cam.projectAtlas(lx, ly, 0, _pA);
      if (!pr.visible) continue;
      const txt = String(l.text || "");
      const isPtr = /[←→↑↓]/.test(txt);
      const fs = clamp((l.size || 20) * 0.56, 9.5, 18);
      const rawCurve = (dragPrev?.mode === "label-curve" && dragPrev.kind === "label" && dragPrev.id === l.id)
        ? dragPrev.curve
        : (Number.isFinite(Number(l.curve)) ? Number(l.curve) : 0);
      const rawAngle = (dragPrev?.mode === "label-rot" && dragPrev.kind === "label" && dragPrev.id === l.id)
        ? dragPrev.angle
        : (Number.isFinite(Number(l.angle)) ? Number(l.angle) : 0);

      ctx.save();
      ctx.globalAlpha = lAlpha;
      const fontStr = `${isPtr ? "600" : "700"} ${fs.toFixed(1)}px ${isPtr ? FONT_MONO : FONT_DISPLAY}`;
      ctx.font = fontStr;
      ctx.textBaseline = "middle";
      ctx.fillStyle = hi ? "#ffffff" : (l.color ? liftReadableHex(l.color, 0.58, isCoolTheme) : hexToRgba(vis.frostHex, isPtr ? 0.94 : 0.96));
      const track = isPtr ? fs * 0.16 : fs * 0.12;
      const upTxt = txt.toUpperCase();
      drawArcedTitle(ctx, upTxt, pr.x, pr.y, track, rawCurve, "rgba(2, 4, 10, 0.95)", 3.8, rawAngle);
      const tw = ov._measureText(ctx, upTxt, fontStr) + txt.length * track;

      if (isPtr && Math.abs(rawCurve) < 2 && Math.abs(rawAngle) < 2) {
        const ry = pr.y + 6;
        const hw = Math.max(36, tw * 0.52);
        ctx.strokeStyle = hexToRgba(l.color || vis.accentHex, hi ? 0.85 : 0.36);
        ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.moveTo(pr.x - hw, ry); ctx.lineTo(pr.x + hw, ry); ctx.stroke();
        ctx.fillStyle = hexToRgba(l.color || vis.accentHex, hi ? 0.95 : 0.55);
        for (const px of [pr.x - hw, pr.x + hw]) {
          ctx.beginPath();
          ctx.moveTo(px, ry - 2.3); ctx.lineTo(px + 2.3, ry); ctx.lineTo(px, ry + 2.3); ctx.lineTo(px - 2.3, ry);
          ctx.closePath(); ctx.fill();
        }
      }
      ctx.restore();

      const meta = {
        k: "label", id: l.id, cx: pr.x, cy: pr.y, w: tw + 12, h: fs + 8,
        curve: rawCurve, angle: rawAngle, atlasPos: [lx, ly], color: l.color || vis.accentHex,
        x1: pr.x - tw * 0.5 - 6, y1: pr.y - fs - 4,
        x2: pr.x + tw * 0.5 + 6, y2: pr.y + 8
      };
      ov.hits.labels.push(meta);
      if (ed && D.tool === "select" && isSel("label", l.id) && !l.labelLocked) {
        ov.hits.activeLabelMeta = meta;
      }
    }
  }

  ov._labelAnimating = labelAnimating || (camFrozen && !isCamMoving);
  void routeByPair;
}
