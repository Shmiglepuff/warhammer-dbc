// module/apps/sector/system3d/overlay-2d-layers.mjs
// Вспомогательные 2D-слои 3D-оррерия системы: орбитальные конструкции (фоллбек),
// внутренние зоны, пояса, предпросмотр редактора, периметр Мандевилля и тактические пинги.

import { BODY_TYPES } from "../../../constants/star-system.mjs";
import { drawRiftCursorPreview, drawRiftDraftOverlay } from "./rift-ribbon.mjs";
import {
  SYSTEM_ZONE_KINDS, resolveZoneColors, systemZoneAnchor
} from "../../../constants/system-zones.mjs";
import { D, editing } from "../state-storage.mjs";
import { CX, CY, masked, hashStr } from "../system-look.mjs";
import { hexToRgba } from "../holo-visual.mjs";
import {
  clipPathBegin, clipPathWorld, clipPathEnd, traceClippedPolygon
} from "../overlay2d/clip-2d.mjs";
import { canHostSatellite, computeOrbitPlacement } from "../system-editor.mjs";

const _sysZonePrevPts = Array.from({ length: 40 }, () => [0, 0, 0]);
const FONT_MONO = '"IBM Plex Mono", ui-monospace, monospace';

// Переиспользуемые scratch-объекты проекции (0 аллокаций в горячих слоях)
const _lA = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const _lB = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };

/** Детализированные 40k готические орбитальные конструкции (2D-фоллбек при недоступном WebGL2). */
export function drawOrbitalStructure(ctx, bt, x, y, r, timeSec, col, sel) {
  ctx.save();
  ctx.translate(x, y);
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.4);
  if (bt === "warpGate") {
    ctx.strokeStyle = sel ? "#fff4d2" : "#d892ff";
    ctx.lineWidth = 1.45;
    ctx.save();
    ctx.rotate(timeSec * 0.45);
    ctx.setLineDash([5, 3]);
    ctx.beginPath(); ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.rotate(-timeSec * 0.75);
    ctx.strokeStyle = "#8ae4ff";
    ctx.lineWidth = 1.1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = `rgba(210, 128, 255, ${(0.35 + pulse * 0.42).toFixed(2)})`;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2); ctx.fill();
  } else if (bt === "derelict") {
    ctx.rotate(0.35 + Math.sin(timeSec * 0.25) * 0.08);
    ctx.fillStyle = "rgba(18, 24, 34, 0.92)";
    ctx.strokeStyle = sel ? "#fff4d2" : "#a8b8ca";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-r * 1.1, -r * 0.25);
    ctx.lineTo(-r * 0.2, -r * 0.62);
    ctx.lineTo(r * 0.45, -r * 0.18);
    ctx.lineTo(r * 1.05, -r * 0.48);
    ctx.lineTo(r * 0.82, r * 0.36);
    ctx.lineTo(r * 0.10, r * 0.58);
    ctx.lineTo(-r * 0.65, r * 0.32);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    const sos = (Math.sin(timeSec * 5.2) > 0.35) ? 1 : 0.18;
    ctx.fillStyle = `rgba(255, 168, 72, ${sos.toFixed(2)})`;
    ctx.beginPath(); ctx.arc(r * 0.22, -r * 0.05, 2.2, 0, Math.PI * 2); ctx.fill();
  } else if (bt === "warpRift") {
    ctx.rotate(-0.45);
    ctx.strokeStyle = sel ? "#fff4d2" : "#f258a8";
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(-r * 1.25, 0); ctx.lineTo(-r * 0.35, -r * 0.38); ctx.lineTo(r * 0.25, r * 0.26); ctx.lineTo(r * 1.25, 0);
    ctx.stroke();
    ctx.fillStyle = `rgba(182, 34, 128, ${(0.45 + pulse * 0.4).toFixed(2)})`;
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.95, r * 0.28, 0, 0, Math.PI * 2); ctx.fill();
  } else if (bt === "shipGraveyard") {
    ctx.strokeStyle = sel ? "#fff4d2" : "rgba(218, 178, 108, 0.72)";
    ctx.lineWidth = 1.1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.26 + 0.3;
      const d = r * (0.28 + (k % 3) * 0.24);
      ctx.fillStyle = k % 2 === 0 ? "#d4ae60" : "#e85a70";
      ctx.fillRect(Math.cos(a) * d - 2.2, Math.sin(a) * d - 1.2, 4.4, 2.4);
    }
  } else if (bt === "anomaly") {
    ctx.strokeStyle = sel ? "#fff4d2" : "#ff6a78";
    ctx.lineWidth = 1.3;
    for (let k = 0; k < 2; k++) {
      ctx.save();
      ctx.rotate(timeSec * (k === 0 ? 0.9 : -1.25) + k * 0.8);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (1.18 - k * 0.28), r * (0.52 + k * 0.14), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = `rgba(255, 96, 118, ${(0.55 + pulse * 0.4).toFixed(2)})`;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2); ctx.fill();
  } else if (bt === "dustCloud" || bt === "asteroidField" || bt === "asteroidCluster" || bt === "radiationField" || bt === "gravityRiptide") {
    const fCol = bt === "radiationField" ? "#84f26e" : bt === "gravityRiptide" ? "#6ec8ff" : bt === "dustCloud" ? "#d6a472" : "#b8a68e";
    const grad = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r * 1.45);
    grad.addColorStop(0, hexToRgba(fCol, 0.38));
    grad.addColorStop(0.6, hexToRgba(fCol, 0.14));
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.rotate(timeSec * (bt === "gravityRiptide" ? 0.65 : 0.18));
    ctx.strokeStyle = sel ? "#fff4d2" : hexToRgba(fCol, 0.78);
    ctx.lineWidth = 1.15;
    ctx.setLineDash(bt === "gravityRiptide" ? [6, 3] : [3, 4]);
    ctx.beginPath(); ctx.arc(0, 0, r * 1.02, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const d = r * (0.35 + (k % 3) * 0.24);
      ctx.fillStyle = hexToRgba(fCol, 0.85);
      ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 1.5 + (k % 2) * 0.7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  } else {
    ctx.save();
    ctx.rotate(timeSec * 0.28);
    ctx.strokeStyle = hexToRgba(col, 0.72);
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2); ctx.stroke();
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const cx = Math.cos(a) * r * 0.92, cy = Math.sin(a) * r * 0.92;
      ctx.strokeStyle = hexToRgba(col, 0.65);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      const blink = Math.sin(timeSec * 3.8 + k * 1.57) > 0.1;
      ctx.fillStyle = k % 2 === 0 ? (blink ? "#ff5e66" : "rgba(255,94,102,0.28)") : (blink ? "#ffe28c" : "rgba(255,226,140,0.32)");
      ctx.beginPath(); ctx.arc(cx, cy, 1.75, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = "rgba(8, 13, 24, 0.94)";
    ctx.strokeStyle = sel ? "#fff4d2" : col;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.78);
    ctx.lineTo(r * 0.34, -r * 0.14);
    ctx.lineTo(r * 0.46, r * 0.38);
    ctx.lineTo(0, r * 0.64);
    ctx.lineTo(-r * 0.46, r * 0.38);
    ctx.lineTo(-r * 0.34, -r * 0.14);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

/** 2a-syszones + пояса: тактические границы, маркеры крупных внутренних зон и ромбы астероидных поясов. */
export function drawSystemZonesAndBeltsLayer(S3D, ctx, cam, lay, vis, isGM, measureText) {
  const sysZones = lay?.systemZones || [];
  if (sysZones.length) {
    const DEG = Math.PI / 180;
    for (let zi = 0; zi < sysZones.length; zi++) {
      const z = sysZones[zi];
      const cols = resolveZoneColors(z);
      const kindCfg = SYSTEM_ZONE_KINDS[z.kind] || SYSTEM_ZONE_KINDS.nebula;
      const selZ = D.sysZoneId === z.id;
      const hovZ = S3D.hoverId === z.id;
      const showContour = selZ || hovZ || editing();
      if (showContour) {
        ctx.save();
        ctx.strokeStyle = selZ ? "#fff4d2" : hexToRgba(cols.primaryHex, hovZ ? 0.72 : 0.42);
        ctx.lineWidth = selZ ? 1.55 : 1.05;
        ctx.setLineDash(z.hidden ? [3, 5] : [6, 5]);
        const drawWorldRing = (r, a0Deg, a1Deg, closed) => {
          const steps = closed ? 56 : 36;
          ctx.beginPath();
          clipPathBegin(ctx, cam);
          for (let i = 0; i <= steps; i++) {
            const a = (a0Deg + (a1Deg - a0Deg) * (i / steps)) * DEG;
            clipPathWorld(Math.cos(a) * r, z.yOff || -3, Math.sin(a) * r);
          }
          if (clipPathEnd()) ctx.stroke();
        };
        if (z.shape === "cloud") {
          const rot = (z.rot || 0) * DEG;
          const cr = Math.cos(rot), sr = Math.sin(rot);
          ctx.beginPath();
          clipPathBegin(ctx, cam);
          for (let i = 0; i <= 48; i++) {
            const a = (i / 48) * Math.PI * 2;
            const lx = Math.cos(a) * z.rx, lz = Math.sin(a) * z.rz;
            clipPathWorld(z.x + lx * cr - lz * sr, z.yOff || -3, z.z + lx * sr + lz * cr);
          }
          if (clipPathEnd()) ctx.stroke();
        } else if (z.shape === "belt") {
          drawWorldRing(z.rIn, 0, 360, true);
          drawWorldRing(z.rOut, 0, 360, true);
        } else {
          const span = ((z.aEnd - z.aStart) % 360 + 360) % 360 || 90;
          drawWorldRing(z.rIn, z.aStart, z.aStart + span, false);
          drawWorldRing(z.rOut, z.aStart, z.aStart + span, false);
        }
        ctx.restore();
      }

      const anc = systemZoneAnchor(z);
      const ap = cam.projectWorld(anc.x, (z.yOff || -3) + 2, anc.z, _lA);
      if (ap.visible && ap.depth > 10) {
        const badgeTxt = `${kindCfg.icon} ${z.name}${z.hidden ? " [СКР]" : ""}`.toUpperCase();
        ctx.save();
        ctx.font = `600 ${selZ ? 9.5 : 8.5}px ${FONT_MONO}`;
        const tw = measureText(S3D, ctx, badgeTxt);
        const bw = tw + 14, bh = 16;
        const bx = ap.x - bw * 0.5, by = ap.y - bh * 0.5;
        ctx.fillStyle = selZ ? "rgba(10, 14, 24, 0.94)" : "rgba(6, 10, 18, 0.78)";
        ctx.strokeStyle = selZ ? "#fff4d2" : hexToRgba(cols.primaryHex, hovZ ? 0.92 : 0.58);
        ctx.lineWidth = selZ ? 1.35 : 0.95;
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
        ctx.fillStyle = selZ ? "#fff8e6" : cols.rimHex;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(badgeTxt, ap.x, ap.y + 0.5);
        ctx.restore();
        S3D.hits.push({
          kind: "syszone",
          id: z.id,
          name: z.name,
          sub: `${kindCfg.label} · Уровень ${z.intensity}`,
          x: ap.x, y: ap.y,
          r: Math.max(18, bw * 0.52)
        });
      }
    }
  }

  for (const bl of (lay.belts || [])) {
    const b = bl.b;
    const gcx = bl.gr.c[0] - CX, gcz = bl.gr.c[1] - CY;
    const beltRate = 0.0105 * (300 / Math.max(140, bl.r || 200));
    const aRad = ((hashStr(b.id) % 360) * Math.PI) / 180 + S3D.time * beltRate;
    const bp = cam.projectWorld(gcx + Math.cos(aRad) * bl.r, 0, gcz + Math.sin(aRad) * bl.r, _lA);
    if (!bp.visible) continue;
    const selBl = D.body === b.id;
    const hovBl = S3D.hoverId === b.id;
    ctx.save();
    ctx.fillStyle = "rgba(8, 12, 20, 0.88)";
    ctx.strokeStyle = selBl ? vis.accentHex : hovBl ? "#fff4d2" : "rgba(216, 194, 152, 0.62)";
    ctx.lineWidth = selBl ? 1.5 : 1.05;
    ctx.beginPath();
    ctx.moveTo(bp.x, bp.y - 6.5); ctx.lineTo(bp.x + 6.5, bp.y);
    ctx.lineTo(bp.x, bp.y + 6.5); ctx.lineTo(bp.x - 6.5, bp.y);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (selBl || hovBl || editing()) {
      const txt = (masked(b, isGM) ? "Пояс" : b.name).toUpperCase();
      ctx.font = `600 9px ${FONT_MONO}`;
      ctx.textAlign = "left";
      ctx.strokeStyle = "rgba(3, 6, 12, 0.94)";
      ctx.lineWidth = 3;
      ctx.strokeText(txt, bp.x + 10, bp.y + 3);
      ctx.fillStyle = selBl ? "#fff6de" : "#e2d4b8";
      ctx.fillText(txt, bp.x + 10, bp.y + 3);
    }
    ctx.restore();
    S3D.hits.push({
      kind: "body",
      id: b.id,
      name: masked(b, isGM) ? "Неизвестный пояс" : b.name,
      sub: BODY_TYPES.asteroidBelt?.label || "Астероидный пояс",
      x: bp.x, y: bp.y, r: 15
    });
  }
}

/** 2a-ter + 2a-riftdraft: предпросмотр инструментов редактора системы и кисти Варп-разлома. */
export function drawSystemEditorPreviewLayer(S3D, ctx, cam, lay, vis, measureText) {
  if (editing() && D.sysTool && D.sysTool !== "select" && S3D.hoverWorld && !S3D.drag) {
    const hitBody = S3D.hoverId ? (lay.byId?.get(S3D.hoverId) || null) : null;
    if (D.sysTool === "erase" && hitBody) {
      const bInfo = S3D.bodyPosMap.get(hitBody.id);
      if (bInfo) {
        const hp = cam.projectWorld(bInfo.pos[0], bInfo.pos[1], bInfo.pos[2], _lA);
        if (hp.visible) {
          const sr = Math.max(16, bInfo.r * hp.scale + 10);
          ctx.save();
          ctx.strokeStyle = "rgba(255, 86, 98, 0.92)";
          ctx.lineWidth = 1.8;
          ctx.setLineDash([5, 4]);
          ctx.beginPath(); ctx.arc(hp.x, hp.y, sr, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        }
      }
    } else if (D.sysTool === "sysZone") {
      // Предпросмотр области новой пространственной зоны под курсором
      const wx = S3D.hoverWorld[0], wz = S3D.hoverWorld[1];
      const rx = 155, rz = 115;
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        _sysZonePrevPts[i][0] = wx + Math.cos(a) * rx;
        _sysZonePrevPts[i][1] = -3;
        _sysZonePrevPts[i][2] = wz + Math.sin(a) * rz;
      }
      ctx.save();
      ctx.beginPath();
      if (traceClippedPolygon(ctx, cam, _sysZonePrevPts, { isWorld: true })) {
        ctx.fillStyle = "rgba(74, 217, 232, 0.10)";
        ctx.fill();
        ctx.strokeStyle = "rgba(110, 238, 250, 0.85)";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([6, 5]);
        ctx.stroke();
      }
      ctx.restore();
    } else if (D.sysTool === "warpRift") {
      drawRiftCursorPreview(ctx, cam, S3D.hoverWorld, D.riftBrushWidth, _lA);
    } else if (hitBody && canHostSatellite(hitBody) && D.sysTool !== "star" && D.sysTool !== "asteroidBelt") {
      const bInfo = S3D.bodyPosMap.get(hitBody.id);
      if (bInfo) {
        const hp = cam.projectWorld(bInfo.pos[0], bInfo.pos[1], bInfo.pos[2], _lA);
        if (hp.visible) {
          const satR = Math.max(20, bInfo.r * hp.scale + 16);
          ctx.save();
          ctx.strokeStyle = "rgba(104, 240, 178, 0.92)";
          ctx.lineWidth = 1.65;
          ctx.setLineDash([5, 4]);
          ctx.beginPath(); ctx.arc(hp.x, hp.y, satR, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = "#8cf8c6";
          ctx.beginPath(); ctx.arc(hp.x + satR, hp.y, 3.6, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }
    } else if (D.sysTool !== "erase") {
      const pl = computeOrbitPlacement(lay, S3D.hoverWorld[0], S3D.hoverWorld[1], null, D.sysTool);
      const isOrbTool = ["planet", "planetoid", "gasGiant", "asteroidBelt", "station"].includes(D.sysTool);
      if (isOrbTool && pl.rClick > 24) {
        ctx.save();
        ctx.beginPath();
        const segs = 72;
        clipPathBegin(ctx, cam);
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          clipPathWorld(pl.gcx + Math.cos(a) * pl.rClick, 0, pl.gcz + Math.sin(a) * pl.rClick);
        }
        if (clipPathEnd()) {
          ctx.strokeStyle = hexToRgba(vis.accentHex, 0.62);
          ctx.lineWidth = D.sysTool === "asteroidBelt" ? 5 : 1.4;
          ctx.setLineDash(D.sysTool === "asteroidBelt" ? [3, 6] : [6, 5]);
          ctx.stroke();
        }
        ctx.restore();
      }
      const cp = cam.projectWorld(S3D.hoverWorld[0], 0, S3D.hoverWorld[1], _lA);
      if (cp.visible) {
        ctx.save();
        ctx.strokeStyle = vis.accentHex;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(cp.x, cp.y, 8, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cp.x - 13, cp.y); ctx.lineTo(cp.x - 5, cp.y);
        ctx.moveTo(cp.x + 5, cp.y); ctx.lineTo(cp.x + 13, cp.y);
        ctx.moveTo(cp.x, cp.y - 13); ctx.lineTo(cp.x, cp.y - 5);
        ctx.moveTo(cp.x, cp.y + 5); ctx.lineTo(cp.x, cp.y + 13);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // 2a-riftdraft. Живой предпросмотр рисуемого кистью внутрисистемного Варп-разлома
  if (editing() && Array.isArray(S3D.riftDraft) && S3D.riftDraft.length >= 2) {
    drawRiftDraftOverlay(ctx, cam, S3D.riftDraft, {
      brushWidth: D.riftBrushWidth,
      isRedraw: Boolean(D.riftRedrawId),
      fontMono: FONT_MONO,
      measureText: t => measureText(S3D, ctx, t),
      tmpPt: _lA
    });
  }
}

/** 2b. Светящийся периметр Точки Мандевилля, румбы и маяк варп-рубежа. Возвращает мировую позицию маяка. */
export function drawMandevillePerimeterLayer(S3D, ctx, cam, lay, vis) {
  const mandR = Math.max(460, (lay.ext || 580) * 1.02);
  ctx.save();
  ctx.beginPath();
  const mSegs = 80;
  clipPathBegin(ctx, cam);
  for (let i = 0; i <= mSegs; i++) {
    const a = (i / mSegs) * Math.PI * 2;
    clipPathWorld(Math.cos(a) * mandR, 0, Math.sin(a) * mandR);
  }
  if (clipPathEnd()) {
    ctx.strokeStyle = hexToRgba(vis.accentHex, 0.24);
    ctx.lineWidth = 1.15;
    ctx.setLineDash([8, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.font = `600 8.5px ${FONT_MONO}`;
  const cardBearings = [[0, "090°"], [Math.PI * 0.5, "180°"], [Math.PI, "270°"], [Math.PI * 1.5, "000°"]];
  for (let ci = 0; ci < cardBearings.length; ci++) {
    const [ca, degLbl] = cardBearings[ci];
    const pIn = cam.projectWorld(Math.cos(ca) * (mandR - 10), 0, Math.sin(ca) * (mandR - 10), _lA);
    const pOut = cam.projectWorld(Math.cos(ca) * (mandR + 10), 0, Math.sin(ca) * (mandR + 10), _lB);
    if (pIn.visible && pOut.visible) {
      ctx.strokeStyle = hexToRgba(vis.accentHex, 0.48);
      ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.moveTo(pIn.x, pIn.y); ctx.lineTo(pOut.x, pOut.y); ctx.stroke();
      ctx.fillStyle = hexToRgba(vis.frostHex, 0.62);
      ctx.textAlign = "center";
      ctx.fillText(degLbl, pOut.x, pOut.y - 4);
    }
  }
  const mandAng = -0.62;
  const mandWorldPos = [Math.cos(mandAng) * mandR, 0, Math.sin(mandAng) * mandR];
  ctx.strokeStyle = hexToRgba(vis.accentHex, 0.28);
  ctx.lineWidth = 1.1;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  clipPathBegin(ctx, cam);
  for (let i = 0; i <= 10; i++) {
    const a = mandAng - 0.18 + (i / 10) * 0.36;
    clipPathWorld(Math.cos(a) * mandR, 0, Math.sin(a) * mandR);
  }
  if (clipPathEnd()) ctx.stroke();
  ctx.setLineDash([]);
  const pMand = cam.projectWorld(mandWorldPos[0], 0, mandWorldPos[2], _lA);
  if (pMand.visible) {
    const mPulse = 0.55 + 0.45 * Math.sin(S3D.time * 1.4);
    const mRot = S3D.time * 0.16;
    ctx.strokeStyle = hexToRgba(vis.accentHex, 0.45 * mPulse);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const aa = mRot + (k * Math.PI) / 4;
      const vx = pMand.x + Math.cos(aa) * 11;
      const vy = pMand.y + Math.sin(aa) * 11;
      if (k === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = hexToRgba(vis.accentHex, 0.82);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(pMand.x, pMand.y - 7.5); ctx.lineTo(pMand.x + 7.5, pMand.y);
    ctx.lineTo(pMand.x, pMand.y + 7.5); ctx.lineTo(pMand.x - 7.5, pMand.y);
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = hexToRgba(vis.accentHex, 0.92);
    ctx.beginPath(); ctx.arc(pMand.x, pMand.y, 2.3, 0, Math.PI * 2); ctx.fill();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.strokeStyle = "rgba(3, 6, 12, 0.94)";
    ctx.lineWidth = 3.2;
    ctx.strokeText("ТОЧКА МАНДЕВИЛЛЯ · ВАРП-РУБЕЖ", pMand.x + 14, pMand.y + 3);
    ctx.fillStyle = hexToRgba(vis.accentHex, 0.94);
    ctx.fillText("ТОЧКА МАНДЕВИЛЛЯ · ВАРП-РУБЕЖ", pMand.x + 14, pMand.y + 3);
  }
  ctx.restore();
  return mandWorldPos;
}

/** 2e. Сетевые тактические пинги (Shift + ЛКМ). */
export function drawTacticalPingsLayer(S3D, ctx, cam, lay, now, isGM, pings, measureText) {
  const activePings = Array.isArray(pings) ? pings : [];
  if (!activePings.length) return;
  const smoothstep = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  for (let pi = 0; pi < activePings.length; pi++) {
    const pg = activePings[pi];
    const u = Math.max(0, Math.min(1, (now - pg.t0) / Math.max(500, pg.dur || 4200)));
    if (u >= 1) continue;
    let pxW = pg.wx, pyW = 2, pzW = pg.wz, targetR = 16;
    let dispLabel = pg.label || "";
    if (pg.targetKind === "body" && pg.targetId) {
      const bInfo = S3D.bodyPosMap?.get(pg.targetId);
      if (bInfo) {
        pxW = bInfo.pos[0]; pyW = bInfo.pos[1]; pzW = bInfo.pos[2];
        targetR = Math.max(14, bInfo.r || 16);
      }
      const bDoc = lay?.byId?.get(pg.targetId);
      if (bDoc) {
        if (masked(bDoc, isGM)) dispLabel = "Неопознанный сигнал";
        else if (isGM && (!dispLabel || dispLabel === "Неопознанный сигнал")) dispLabel = bDoc.name || dispLabel;
      }
    } else if (pg.targetKind === "ship" && pg.targetId) {
      const sInfo = S3D.shipPosMap?.get(pg.targetId);
      if (sInfo) {
        pxW = sInfo.pos[0]; pyW = sInfo.pos[1]; pzW = sInfo.pos[2];
        targetR = 18;
      }
    } else if (pg.targetKind === "zone" && pg.targetId) {
      const z = (lay?.systemZones || []).find(item => item.id === pg.targetId);
      if (z) {
        if (z.hidden && !isGM) {
          dispLabel = "";
        } else {
          const anc = systemZoneAnchor(z);
          pxW = anc.x; pyW = (z.yOff || -3) + 2; pzW = anc.z;
          targetR = 24;
        }
      }
    }
    const pCen = cam.projectWorld(pxW, pyW, pzW, _lA);
    if (!pCen.visible || pCen.depth <= 10) continue;
    const pCol = pg.color || "#f0c86e";
    const fade = 1 - smoothstep(0.58, 1.0, u);
    const baseR = Math.max(16, targetR * 1.15);
    const spanR = Math.max(64, Math.min(180, cam.dist * 0.11));

    ctx.save();
    for (let wi = 0; wi < 2; wi++) {
      const wave = (u * 3.0 + wi * 0.5) % 1;
      const radW = baseR + wave * spanR;
      ctx.beginPath();
      clipPathBegin(ctx, cam);
      for (let k = 0; k <= 36; k++) {
        const a = (k / 36) * Math.PI * 2;
        clipPathWorld(pxW + Math.cos(a) * radW, pyW, pzW + Math.sin(a) * radW);
      }
      if (clipPathEnd()) {
        ctx.strokeStyle = hexToRgba(pCol, (wi === 0 ? 0.88 : 0.52) * fade * (1 - wave * 0.72));
        ctx.lineWidth = wi === 0 ? 2.1 : 1.3;
        ctx.stroke();
      }
    }

    const sz = 12;
    ctx.strokeStyle = hexToRgba(pCol, 0.95 * fade);
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(pCen.x - sz, pCen.y); ctx.lineTo(pCen.x - 4.5, pCen.y);
    ctx.moveTo(pCen.x + 4.5, pCen.y); ctx.lineTo(pCen.x + sz, pCen.y);
    ctx.moveTo(pCen.x, pCen.y - sz); ctx.lineTo(pCen.x, pCen.y - 4.5);
    ctx.moveTo(pCen.x, pCen.y + 4.5); ctx.lineTo(pCen.x, pCen.y + sz);
    ctx.stroke();

    ctx.fillStyle = hexToRgba(pCol, 0.96 * fade);
    ctx.beginPath();
    ctx.arc(pCen.x, pCen.y, 2.4, 0, Math.PI * 2);
    ctx.fill();

    const tag = (dispLabel ? `${pg.userName || "ПИНГ"}: ${dispLabel}` : (pg.userName || "ПИНГ")).toUpperCase();
    ctx.globalAlpha = fade;
    ctx.font = `600 9.5px ${FONT_MONO}`;
    const tw = measureText(S3D, ctx, tag);
    const pwPill = Math.round(tw + 14), phPill = 17;
    const pxPill = Math.round(pCen.x - pwPill * 0.5);
    const pyPill = Math.round(pCen.y - 28 - phPill * 0.5);
    ctx.fillStyle = "rgba(8, 10, 18, 0.92)";
    ctx.strokeStyle = hexToRgba(pCol, 0.85);
    ctx.lineWidth = 1.05;
    ctx.fillRect(pxPill, pyPill, pwPill, phPill);
    ctx.strokeRect(pxPill + 0.5, pyPill + 0.5, pwPill - 1, phPill - 1);
    ctx.fillStyle = pCol;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tag, pCen.x, pyPill + phPill * 0.5 + 0.5);
    ctx.restore();
  }
}
