// module/apps/sector/system3d/overlay-2d.mjs
// Чёткий 2D-оверлей 3D-оррерия системы: зона обитаемости, орбиты, Мандевилль, корабли, подписи.
// Zero-allocation scratch projection (без 2000+ аллокаций на кадр) и одиночный measureText на тело.

import { BODY_TYPES } from "../../../constants/star-system.mjs";
import { drawRiftCursorPreview, drawRiftDraftOverlay, drawDrawnRiftOverlay } from "./rift-ribbon.mjs";
import {
  SYSTEM_ZONE_KINDS, resolveZoneColors, systemZoneAnchor
} from "../../../constants/system-zones.mjs";
import { ownerInfo } from "../../../constants/star-view.mjs";
import { fleetList } from "../../sector-fleet.mjs";
import { D, editing } from "../state-storage.mjs";
import { CX, CY, masked, hashStr } from "../system-look.mjs";
import { hexToRgba } from "../holo-visual.mjs";
import { drawShipGlyph, resolveShipFactionKind } from "../map-overlay2d.mjs";
import { canHostSatellite, computeOrbitPlacement } from "../system-editor.mjs";
import { renderVoidFxOverlay2D } from "./void-fx.mjs";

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
      let allFront = true;
      ctx.save();
      ctx.beginPath();
      let penOut = false;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const p = cam.projectWorld(gcx + Math.cos(a) * gr.bioOut, 0, gcz + Math.sin(a) * gr.bioOut, _pA);
        if (p.depth <= 10) { allFront = false; penOut = false; continue; }
        if (!penOut) { ctx.moveTo(p.x, p.y); penOut = true; } else ctx.lineTo(p.x, p.y);
      }
      let penIn = false;
      for (let i = segs; i >= 0; i--) {
        const a = (i / segs) * Math.PI * 2;
        const p = cam.projectWorld(gcx + Math.cos(a) * gr.bioIn, 0, gcz + Math.sin(a) * gr.bioIn, _pA);
        if (p.depth <= 10) { allFront = false; penIn = false; continue; }
        if (!penIn) { ctx.moveTo(p.x, p.y); penIn = true; } else ctx.lineTo(p.x, p.y);
      }
      if (allFront) {
        ctx.closePath();
        ctx.fillStyle = "rgba(74, 214, 154, 0.012)";
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(92, 224, 168, 0.22)";
      ctx.lineWidth = 0.85;
      ctx.setLineDash([3, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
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
      let penDown = false;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const wx = gcx + Math.sin(a) * o.r;
        const wz = gcz - Math.cos(a) * o.r;
        const wy = Math.sin(a + oi) * o.r * incl;
        const p = cam.projectWorld(wx, wy, wz, _pA);
        if (p.depth <= 10) { penDown = false; continue; }
        if (!penDown) { ctx.moveTo(p.x, p.y); penDown = true; }
        else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = selO
        ? hexToRgba(vis.accentHex, focusedHere ? 0.56 : 0.85)
        : hovO ? "rgba(255,244,214,0.56)" : o.main ? hexToRgba(vis.accentHex, 0.34) : "rgba(182, 206, 232, 0.17)";
      ctx.lineWidth = selO ? (focusedHere ? 1.25 : 1.55) : o.main ? 1.1 : 0.85;
      if (!selO && !o.main) ctx.setLineDash([4, 6]);
      ctx.stroke();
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
    let pen = false;
    for (let i = 0; i <= mSeg; i++) {
      const a = (i / mSeg) * Math.PI * 2;
      const mp = cam.projectWorld(
        it.parentPos[0] + Math.sin(a) * it.moonOrbR,
        it.parentPos[1] + Math.sin(a + mTiltPhase) * mTiltY,
        it.parentPos[2] - Math.cos(a) * it.moonOrbR,
        _pA
      );
      if (mp.depth <= 10) { pen = false; continue; }
      if (!pen) { ctx.moveTo(mp.x, mp.y); pen = true; } else ctx.lineTo(mp.x, mp.y);
    }
    ctx.strokeStyle = D.body === it.id ? hexToRgba(vis.accentHex, 0.72) : "rgba(182, 212, 240, 0.24)";
    ctx.lineWidth = D.body === it.id ? 1.15 : 0.75;
    ctx.setLineDash([2, 4]);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 2a-syszones. Тактические границы и маркеры крупных внутренних зон системы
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
          let pen = false;
          for (let i = 0; i <= steps; i++) {
            const a = (a0Deg + (a1Deg - a0Deg) * (i / steps)) * DEG;
            const p = cam.projectWorld(Math.cos(a) * r, z.yOff || -3, Math.sin(a) * r, _pA);
            if (p.depth <= 10) { pen = false; continue; }
            if (!pen) { ctx.moveTo(p.x, p.y); pen = true; } else ctx.lineTo(p.x, p.y);
          }
          ctx.stroke();
        };
        if (z.shape === "cloud") {
          const rot = (z.rot || 0) * DEG;
          const cr = Math.cos(rot), sr = Math.sin(rot);
          ctx.beginPath();
          let pen = false;
          for (let i = 0; i <= 48; i++) {
            const a = (i / 48) * Math.PI * 2;
            const lx = Math.cos(a) * z.rx, lz = Math.sin(a) * z.rz;
            const p = cam.projectWorld(z.x + lx * cr - lz * sr, z.yOff || -3, z.z + lx * sr + lz * cr, _pA);
            if (p.depth <= 10) { pen = false; continue; }
            if (!pen) { ctx.moveTo(p.x, p.y); pen = true; } else ctx.lineTo(p.x, p.y);
          }
          ctx.stroke();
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
      const ap = cam.projectWorld(anc.x, (z.yOff || -3) + 2, anc.z, _pA);
      if (ap.visible && ap.depth > 10) {
        const badgeTxt = `${kindCfg.icon} ${z.name}${z.hidden ? " [СКР]" : ""}`.toUpperCase();
        ctx.save();
        ctx.font = `600 ${selZ ? 9.5 : 8.5}px ${FONT_MONO}`;
        const tw = measureTextCached(S3D, ctx, badgeTxt);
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
    const bp = cam.projectWorld(gcx + Math.cos(aRad) * bl.r, 0, gcz + Math.sin(aRad) * bl.r, _pA);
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

  // 2a-ter. Предпросмотр орбиты / спутника в Редакторе системы
  if (editing() && D.sysTool && D.sysTool !== "select" && S3D.hoverWorld && !S3D.drag) {
    const hitBody = S3D.hoverId ? (lay.byId?.get(S3D.hoverId) || null) : null;
    if (D.sysTool === "erase" && hitBody) {
      const bInfo = S3D.bodyPosMap.get(hitBody.id);
      if (bInfo) {
        const hp = cam.projectWorld(bInfo.pos[0], bInfo.pos[1], bInfo.pos[2], _pA);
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
      ctx.save();
      ctx.beginPath();
      let pen = false;
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const p = cam.projectWorld(wx + Math.cos(a) * rx, -3, wz + Math.sin(a) * rz, _pA);
        if (p.depth <= 10) { pen = false; continue; }
        if (!pen) { ctx.moveTo(p.x, p.y); pen = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.fillStyle = "rgba(74, 217, 232, 0.10)";
      ctx.fill();
      ctx.strokeStyle = "rgba(110, 238, 250, 0.85)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.restore();
    } else if (D.sysTool === "warpRift") {
      drawRiftCursorPreview(ctx, cam, S3D.hoverWorld, D.riftBrushWidth, _pA);
    } else if (hitBody && canHostSatellite(hitBody) && D.sysTool !== "star" && D.sysTool !== "asteroidBelt") {
      const bInfo = S3D.bodyPosMap.get(hitBody.id);
      if (bInfo) {
        const hp = cam.projectWorld(bInfo.pos[0], bInfo.pos[1], bInfo.pos[2], _pA);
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
        let started = false;
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const p = cam.projectWorld(pl.gcx + Math.cos(a) * pl.rClick, 0, pl.gcz + Math.sin(a) * pl.rClick, _pA);
          if (p.depth <= 10) { started = false; continue; }
          if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
        }
        ctx.strokeStyle = hexToRgba(vis.accentHex, 0.62);
        ctx.lineWidth = D.sysTool === "asteroidBelt" ? 5 : 1.4;
        ctx.setLineDash(D.sysTool === "asteroidBelt" ? [3, 6] : [6, 5]);
        ctx.stroke();
        ctx.restore();
      }
      const cp = cam.projectWorld(S3D.hoverWorld[0], 0, S3D.hoverWorld[1], _pA);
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
      measureText: t => measureTextCached(S3D, ctx, t),
      tmpPt: _pA
    });
  }

  // 2b. Светящийся периметр Точки Мандевилля
  const mandR = Math.max(460, (lay.ext || 580) * 1.02);
  ctx.save();
  ctx.beginPath();
  const mSegs = 80;
  let mStarted = false;
  for (let i = 0; i <= mSegs; i++) {
    const a = (i / mSegs) * Math.PI * 2;
    const pm = cam.projectWorld(Math.cos(a) * mandR, 0, Math.sin(a) * mandR, _pA);
    if (pm.depth <= 10) continue;
    if (!mStarted) { ctx.moveTo(pm.x, pm.y); mStarted = true; } else ctx.lineTo(pm.x, pm.y);
  }
  if (mStarted) {
    ctx.closePath();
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
    const pIn = cam.projectWorld(Math.cos(ca) * (mandR - 10), 0, Math.sin(ca) * (mandR - 10), _pA);
    const pOut = cam.projectWorld(Math.cos(ca) * (mandR + 10), 0, Math.sin(ca) * (mandR + 10), _pB);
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
  let mandArcStarted = false;
  for (let i = 0; i <= 10; i++) {
    const a = mandAng - 0.18 + (i / 10) * 0.36;
    const pArc = cam.projectWorld(Math.cos(a) * mandR, 0, Math.sin(a) * mandR, _pA);
    if (!pArc.visible) { mandArcStarted = false; continue; }
    if (!mandArcStarted) { ctx.moveTo(pArc.x, pArc.y); mandArcStarted = true; }
    else ctx.lineTo(pArc.x, pArc.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  const pMand = cam.projectWorld(mandWorldPos[0], 0, mandWorldPos[2], _pA);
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

  // 2c. Выделения и чёткие подписи всех тел (строго 1 measureText на тело!)
  const byBodyScreen = new Map();
  for (let bi = 0; bi < bodies3D.length; bi++) {
    const it = bodies3D[bi];
    const p = cam.projectWorld(it.pos[0], it.pos[1], it.pos[2], _pA);
    if (!p.visible) continue;
    const px = p.x, py = p.y;
    const sr = it.isWarpRift && it.hasRiftPath
      ? Math.max(14, Math.min(34, (it.riftWidth || 56) * p.scale * 0.36))
      : Math.max(it.isMoon ? 7 : 12, it.r * p.scale);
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
      let penArc = false;
      for (let s = 0; s < arcPts.length; s++) {
        const pt = arcPts[s];
        const pp = cam.projectWorld(pt[0], pt[1], pt[2], _pA);
        if (pp.depth <= 10) { penArc = false; continue; }
        if (!penArc) { ctx.moveTo(pp.x, pp.y); penArc = true; } else ctx.lineTo(pp.x, pp.y);
      }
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
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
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
  const activePings = Array.isArray(pings) ? pings : [];
  if (activePings.length) {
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
      const pCen = cam.projectWorld(pxW, pyW, pzW, _pA);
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
        let pen = false;
        let allFront = true;
        for (let k = 0; k <= 36; k++) {
          const a = (k / 36) * Math.PI * 2;
          const pr = cam.projectWorld(pxW + Math.cos(a) * radW, pyW, pzW + Math.sin(a) * radW, _pB);
          if (pr.depth <= 10) { pen = false; allFront = false; continue; }
          if (!pen) { ctx.moveTo(pr.x, pr.y); pen = true; } else ctx.lineTo(pr.x, pr.y);
        }
        if (allFront && pen) ctx.closePath();
        ctx.strokeStyle = hexToRgba(pCol, (wi === 0 ? 0.88 : 0.52) * fade * (1 - wave * 0.72));
        ctx.lineWidth = wi === 0 ? 2.1 : 1.3;
        ctx.stroke();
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
      const tw = measureTextCached(S3D, ctx, tag);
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
