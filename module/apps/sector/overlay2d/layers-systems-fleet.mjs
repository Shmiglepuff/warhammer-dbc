// module/apps/sector/overlay2d/layers-systems-fleet.mjs
// Отрисовка узлов звёздных систем (гололитические столпы, 2D-фоллбек звёзд, кольца, значки) и кораблей флота на 2D-оверлее.

import { STAR_COLOR, FACTION, D, RT } from "../state-storage.mjs";
import { sectorBodyScreenRadius, systemWorldY } from "../sector-bodies-gl.mjs";
import { computeShipWorldPose } from "../sector-ships-gl.mjs";
import { hexToRgba, resolveEraNodeState } from "../holo-visual.mjs";
import {
  clamp, smoothstep, liftReadableHex, drawRoleGlyph,
  resolveShipFactionKind, drawShipGlyph, drawWarpTearFx, drawPill, drawShipTag
} from "./primitives.mjs";

const _pA = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const _pB = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };

/** Отрисовывает звёздные системы/миры (слой 5) и заполняет projectedSys, bodyRadiusById, dimById, ov.hits.systems. */
export function renderSystemsLayer(ov, ctx, frame) {
  const {
    cam, A, vis, timeSec, cw, ch, lod, isGM,
    activeEra, gpuBodies, isSel, isHov, dragPrev,
    placed, connectedSys, ovMode, supBySys, crisisSys
  } = frame;

  const projectedSys = ov._projectedSys || (ov._projectedSys = new Map());
  projectedSys.clear();
  const bodyRadiusById = ov._bodyRadiusById || (ov._bodyRadiusById = new Map());
  bodyRadiusById.clear();
  const dimById = ov._dimById || (ov._dimById = {});
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.1);
  const isGalactic = !!A.visual?.galacticOverlay;
  const searchQ = D.search ? D.search.toLowerCase() : "";

  for (const s of placed) {
    const nKind = s.nodeKind || "system";
    const dragPos = dragPrev?.mode === "sys" && dragPrev.id === s.id ? dragPrev.atlasPos : null;
    const [ax, ay] = dragPos || s.pos;
    const wy = gpuBodies ? systemWorldY(s, A) : 0;
    const pr = cam.projectAtlas(ax, ay, wy);
    projectedSys.set(s.id, pr);
    if (!pr.visible) continue;

    const eraSt = resolveEraNodeState(activeEra, s);
    const isLost = eraSt.lost;
    const cls = STAR_COLOR[s.starClass] ? s.starClass : "yellowDwarf";
    const sCol = s.starColor || STAR_COLOR[cls];
    const isKey = !!(s.key || s.capital);
    const selNow = isSel(nKind, s.id);
    const hovNow = isHov(nKind, s.id);
    const isConn = connectedSys.has(s.id);
    const isHit = !!(searchQ && s.name.toLowerCase().includes(searchQ));
    const hasCrisis = crisisSys.has(s.id);
    const sup = supBySys?.[s.id];
    const feats = s.features || [];
    const isThreat = hasCrisis || eraSt.besieged || (isGM && s.chaos) || feats.includes("pirateDen") || feats.includes("warpTurbulence") || feats.includes("illOmened");
    const resTot = Object.values(s.res || {}).reduce((acc, val) => acc + (Number(val) || 0), 0);
    const dimOv = (ovMode === "protectorate" && !s.prot) || (ovMode === "threats" && !isThreat) || (ovMode === "resources" && resTot <= 0);
    dimById[s.id] = dimOv;

    const szScale2d = Number(s.starSectorScale) > 0 ? Number(s.starSectorScale) : 1.0;
    const baseR = gpuBodies
      ? sectorBodyScreenRadius(s, cam, { isLost, isGalactic })
      : (s.capital ? 11.8 : isKey ? 10.2 : (isLost ? 8.0 : 6.4)) * szScale2d;
    const r = baseR * (selNow ? 1.14 : hovNow ? 1.09 : 1.0);
    bodyRadiusById.set(s.id, r);
    const alpha = dimOv ? 0.28 : (!s.discovered && isGM ? 0.68 : 1.0);

    ctx.save();
    ctx.globalAlpha = alpha;

    // 5.0 3D-проекция на галактическую плоскость и гололитический световой столп
    if (gpuBodies && Math.abs(wy) > 5) {
      const gp = cam.projectAtlas(ax, ay, 0, _pA);
      if (gp.visible) {
        const padScale = Math.max(1.0, Math.min(3.5, Math.sqrt(Math.max(cw, ch) / 2000)));
        const groundR = (s.capital ? 18 : isKey ? 14 : 11) * padScale;
        const padCol = sCol || vis.accentHex;
        const drawPadRing = (ringR, al, lw) => {
          ctx.strokeStyle = hexToRgba(padCol, al);
          ctx.lineWidth = lw;
          ctx.beginPath();
          let started = false;
          for (let k = 0; k <= 28; k++) {
            const ang = (k / 28) * Math.PI * 2;
            const ep = cam.projectAtlas(ax + Math.cos(ang) * ringR, ay + Math.sin(ang) * ringR, 0, _pB);
            if (!ep.visible) continue;
            if (!started) { ctx.moveTo(ep.x, ep.y); started = true; }
            else ctx.lineTo(ep.x, ep.y);
          }
          ctx.stroke();
        };
        ctx.save();
        drawPadRing(groundR, isKey || selNow ? 0.58 : 0.40, selNow ? 1.5 : 1.1);
        if (cam.dist < Math.max(1400, cw * 0.7) || isKey || selNow) {
          drawPadRing(groundR * 0.54, isKey || selNow ? 0.40 : 0.25, 0.9);
        }

        ctx.fillStyle = hexToRgba(padCol, 0.94);
        ctx.beginPath(); ctx.arc(gp.x, gp.y, selNow ? 3.2 : 2.4, 0, Math.PI * 2); ctx.fill();

        const midX = (gp.x + pr.x) * 0.5, midY = (gp.y + pr.y) * 0.5;
        ctx.lineWidth = selNow || isKey ? 1.6 : 1.15;
        ctx.setLineDash([]);
        ctx.strokeStyle = hexToRgba(vis.accentHex, isKey || selNow ? 0.72 : 0.52);
        ctx.beginPath(); ctx.moveTo(gp.x, gp.y); ctx.lineTo(midX, midY); ctx.stroke();
        ctx.strokeStyle = hexToRgba(sCol || vis.frostHex, isKey || selNow ? 0.34 : 0.22);
        ctx.beginPath(); ctx.moveTo(midX, midY); ctx.lineTo(pr.x, pr.y); ctx.stroke();
        ctx.restore();
      }
    }

    // 5a. 2D-фоллбек звезды
    if (!gpuBodies) {
      if (isLost) {
        const g = ctx.createRadialGradient(pr.x, pr.y, 1, pr.x, pr.y, r * 2.8);
        g.addColorStop(0, "rgba(218, 66, 76, 0.44)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 2.8, 0, Math.PI * 2); ctx.fill();
      } else if (cls === "blackHole" || cls === "redHole") {
        const isRed = cls === "redHole";
        const holeHex = s.starColor || (isRed ? "#ff384e" : "#f5aa4a");
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(-0.28);
        const lg = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 3.0);
        lg.addColorStop(0, hexToRgba(holeHex, isRed ? 0.65 : 0.55));
        lg.addColorStop(0.55, hexToRgba(holeHex, isRed ? 0.24 : 0.18));
        lg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(0, 0, r * 3.0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = hexToRgba(holeHex, 0.90);
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(0, 0, r * 2.05, r * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = isRed ? "#140206" : "#030408";
        ctx.beginPath(); ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = hexToRgba(holeHex, 0.92);
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      } else if (cls === "whiteHole") {
        const whHex = s.starColor || "#b0ecff";
        ctx.save();
        ctx.translate(pr.x, pr.y);
        const lg = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 3.4);
        lg.addColorStop(0, "rgba(255, 255, 255, 0.95)");
        lg.addColorStop(0.45, hexToRgba(whHex, 0.55));
        lg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(0, 0, r * 3.4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = hexToRgba(whHex, 0.82);
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (cls === "darkStar") {
        const dsHex = s.starColor || "#c4d4ff";
        ctx.save();
        ctx.translate(pr.x, pr.y);
        const lg = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 2.4);
        lg.addColorStop(0, hexToRgba(dsHex, 0.65));
        lg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(0, 0, r * 2.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#080a14";
        ctx.strokeStyle = hexToRgba(dsHex, 0.92);
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      } else {
        const glowSpr = ov._getStarGlowSprite(sCol);
        const gSz = r * (isKey ? 5.6 : 4.2);
        ctx.drawImage(glowSpr, pr.x - gSz * 0.5, pr.y - gSz * 0.5, gSz, gSz);
        if (s.nStars > 1) {
          const c2 = s.starsMeta?.[1]?.starColor || STAR_COLOR[s.starClasses?.[1]] || sCol;
          const g2 = ov._getStarGlowSprite(c2);
          ctx.drawImage(g2, pr.x + r * 0.9 - r * 1.3, pr.y - r * 0.7 - r * 1.3, r * 2.6, r * 2.6);
        }
      }
    }

    // 5b. Концентрические кольца астролябии (в 3D WebGL2 орбиты систем рисуются нативно; 2D-кольцо только при фокусе/поиске)
    const showHudRing = (gpuBodies && !isGalactic)
      ? (selNow || hovNow || isHit)
      : true;
    const ringLod = !showHudRing ? 0
      : (selNow || hovNow || isHit) ? 1.0 : (isKey ? Math.max(0.32, lod.keyWorldAlpha) : 0);
    if (ringLod > 0.02) {
      const ringR = gpuBodies ? (r * (selNow ? 1.52 : 1.44)) : (r * (isKey ? 1.85 : 1.72));
      ctx.save();
      ctx.globalAlpha = alpha * ringLod;
      ctx.strokeStyle = hexToRgba(selNow || isKey ? vis.accentHex : vis.frostHex, selNow ? 0.94 : isKey ? 0.56 : 0.74);
      ctx.lineWidth = selNow ? 1.45 : 1.0;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, ringR, 0, Math.PI * 2); ctx.stroke();

      ctx.strokeStyle = hexToRgba(vis.accentHex, selNow ? 0.70 : 0.34);
      ctx.lineWidth = 0.85;
      ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.arc(pr.x, pr.y, ringR + 5.0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);

      if (isKey || selNow) {
        ctx.fillStyle = hexToRgba(vis.accentHex, selNow ? 0.95 : 0.72);
        const prPip = ringR + 5.0;
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          const px = pr.x + Math.cos(a) * prPip, py = pr.y + Math.sin(a) * prPip;
          ctx.beginPath();
          ctx.moveTo(px, py - 2.3); ctx.lineTo(px + 2.3, py); ctx.lineTo(px, py + 2.3); ctx.lineTo(px - 2.3, py);
          ctx.closePath(); ctx.fill();
        }
        if (!gpuBodies || isGalactic) {
          const satA1 = timeSec * 0.45 + (s.pos[0] * 0.01);
          const satA2 = satA1 + Math.PI * 0.85;
          ctx.fillStyle = "#fff4d2";
          ctx.beginPath(); ctx.arc(pr.x + Math.cos(satA1) * ringR, pr.y + Math.sin(satA1) * ringR, 1.8, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = hexToRgba(vis.frostHex, 0.85);
          ctx.beginPath(); ctx.arc(pr.x + Math.cos(satA2) * ringR, pr.y + Math.sin(satA2) * ringR, 1.35, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }

    // 5c. Векторный глиф специализации
    const badgeLod = (selNow || hovNow || isConn || isHit) ? 1.0 : (isKey ? lod.keyWorldAlpha : lod.badgeAlpha);
    if (gpuBodies) {
      const safeRole = (!isGM && s.role === "chaos") ? "" : (s.role || "");
      const badgeRole = isLost ? "lost" : safeRole;
      if (badgeLod > 0.05 && badgeRole && badgeRole !== "star" && badgeRole !== "blackHole") {
        const bx = pr.x + r * 0.86, by = pr.y + r * 0.74, br = 8.4;
        const badgeCol = isLost ? "#f06870" : (selNow || isKey ? "#f7e3ae" : "#dde6f4");
        ctx.save();
        ctx.globalAlpha = alpha * badgeLod;
        ctx.fillStyle = "rgba(5, 8, 15, 0.92)";
        ctx.strokeStyle = hexToRgba(badgeCol, 0.75);
        ctx.lineWidth = 1.05;
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        drawRoleGlyph(ctx, badgeRole, bx, by, br * 0.72, badgeCol);
        ctx.restore();
      }
    } else if (cls !== "blackHole" || isLost) {
      const safeRole = (!isGM && s.role === "chaos") ? "" : (s.role || "");
      const showRole = isKey || selNow || hovNow || isConn || lod.badgeAlpha > 0.25 || isLost;
      const glyphKind = isLost ? "lost" : (showRole ? (safeRole || (isKey ? "capital" : "star")) : "star");
      const glyphColor = isLost ? "#e85d64" : (selNow || isKey ? "#f7e3ae" : hovNow ? "#ffffff" : "#dde6f4");
      if (glyphKind !== "star") {
        ctx.fillStyle = "rgba(5, 8, 15, 0.78)";
        ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 0.95, 0, Math.PI * 2); ctx.fill();
      }
      drawRoleGlyph(ctx, glyphKind, pr.x, pr.y, r * (glyphKind === "star" ? 0.72 : 0.92), glyphColor);
    }

    // 5d. Статусы эпохи, Протекторат, Кризис, Скверна, Поиск, Обитаемые миры
    if (eraSt.besieged && !isLost) {
      ctx.strokeStyle = `rgba(246, 178, 72, ${(0.58 + pulse * 0.38).toFixed(2)})`;
      ctx.lineWidth = 1.7;
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.arc(pr.x, pr.y, r * (1.85 + pulse * 0.25), 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (eraSt.warpCut && !isLost) {
      ctx.strokeStyle = "rgba(202, 118, 236, 0.76)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([2, 4]);
      ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 1.95, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (s.prot) {
      ctx.strokeStyle = hexToRgba("#e6c46a", 0.74);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 1.42, -Math.PI * 0.75, Math.PI * 0.25); ctx.stroke();
    }
    if (ovMode === "protectorate" && s.prot && sup) {
      ctx.strokeStyle = sup.color || "#6ad69c";
      ctx.lineWidth = 1.8;
      ctx.setLineDash(sup.connected ? [] : [4, 4]);
      ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 2.1, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (hasCrisis) {
      ctx.strokeStyle = `rgba(240, 68, 76, ${(0.55 + pulse * 0.4).toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, r * (2.15 + pulse * 0.35), 0, Math.PI * 2); ctx.stroke();
    }
    if (isGM && s.chaos) {
      ctx.strokeStyle = "rgba(224, 64, 82, 0.78)";
      ctx.lineWidth = 1.25;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 1.55, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (!s.discovered && isGM) {
      ctx.strokeStyle = "rgba(154, 180, 210, 0.56)";
      ctx.lineWidth = 1.1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 1.82, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (isHit) {
      ctx.strokeStyle = "#88f0ff";
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, r * (2.35 + pulse * 0.4), 0, Math.PI * 2); ctx.stroke();
    }
    if (dragPrev?.snapSysId === s.id) {
      ctx.strokeStyle = "#7cf2b4";
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 2.6, 0, Math.PI * 2); ctx.stroke();
    }
    if (lod.closeDetailAlpha > 0.25 && !isLost && (s.habitable || 0) > 0 && nKind === "system") {
      const dots = Math.min(4, s.habitable);
      const dy = pr.y + r * (isKey ? 2.15 : 1.72);
      const startX = pr.x - ((dots - 1) * 4.6) * 0.5;
      ctx.fillStyle = hexToRgba("#8ae6b4", 0.85 * lod.closeDetailAlpha);
      for (let di = 0; di < dots; di++) {
        ctx.beginPath(); ctx.arc(startX + di * 4.6, dy, 1.45, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (ovMode === "resources" && resTot > 0) {
      drawPill(ov, ctx, `◆ ${resTot}`, pr.x, pr.y - r * 2.2, "#f0d284", "rgba(7, 10, 18, 0.88)");
    } else if (ovMode === "factions") {
      const visInh = isGM ? (s.inhabitants || []) : (s.inhabitants || []).filter(k => k !== "heretics");
      const fKey = visInh[0] || (isGM && s.chaos ? "heretics" : s.xenos ? "xenos" : "");
      const fac = FACTION[fKey];
      if (fac) {
        drawPill(ov, ctx, fac.label.toUpperCase(), pr.x, pr.y - r * 2.15, fac.color || "#c9a85c", "rgba(7, 10, 18, 0.90)", 8.6);
      }
    }
    ctx.restore();

    ov.hits.systems.push({ k: nKind, id: s.id, x: pr.x, y: pr.y, r: Math.max(16, r * 1.85), box: null });
  }

  return { projectedSys, bodyRadiusById, dimById, isGalactic, searchQ };
}

/** Отрисовывает корабли флота (слой 6), варп-прыжки, индикаторы и плашки названий. */
export function renderFleetLayer(ov, ctx, frame, projectedSys) {
  const {
    cam, A, nodes, vis, timeSec, state, lod, layers,
    isSel, isHov, dragPrev, allPos, fleet
  } = frame;

  const perSys = {};
  let jump = A.jump && Math.abs(Date.now() - (A.jump.at || 0)) < 45000 ? A.jump : null;
  if (jump && RT.jumpSeen?.id !== jump.id) RT.jumpSeen = { id: jump.id, t0: performance.now() };
  const jPathIds = jump ? (jump.path || []).filter(id => nodes[id]?.pos) : [];
  const jPts = jPathIds.map(id => nodes[id].pos);
  const jDur = 1.15 * Math.max(0, jPts.length - 1) + 0.85;
  const jEl = jump ? (performance.now() - RT.jumpSeen.t0) / 1000 : 0;
  if (!jump || jPts.length < 2 || jEl >= jDur) jump = null;

  const jumpU = jump ? clamp(jEl / jDur, 0, 1) : 0;
  const jumpState = jump ? { ship: jump.ship, jPts, jPathIds, jumpU } : null;
  const gpuShipIds = state?.gpuShipIds || null;

  if (layers.ships === false) return;

  for (const f of fleet) {
    const i = (perSys[f.sys] = (perSys[f.sys] ?? -1) + 1);
    const hostPr = projectedSys.get(f.sys);
    if (!hostPr?.visible) continue;

    const hostNode = nodes[f.sys];
    const pose = computeShipWorldPose(f, i, hostNode, A, nodes, allPos, timeSec, jumpState);

    let sx, sy;
    let heading = -0.48;
    let isJumpingNow = false;
    let fJumpU = 0;
    const isDraggingShip = dragPrev?.mode === "ship" && dragPrev.id === f.id;
    if (isDraggingShip && dragPrev.screenPos) {
      sx = dragPrev.screenPos[0];
      sy = dragPrev.screenPos[1];
      heading = Math.atan2(sy - hostPr.y, sx - hostPr.x);
    } else if (pose) {
      const spProj = cam.projectWorld(pose.pos[0], pose.pos[1], pose.pos[2], _pA);
      if (!spProj.visible) continue;
      sx = spProj.x;
      sy = spProj.y;
      const spPrev = cam.projectWorld(pose.prevPos[0], pose.prevPos[1], pose.prevPos[2], _pB);
      const prevVis = spPrev.visible;
      const prevX = spPrev.x;
      const prevY = spPrev.y;
      if (prevVis && Math.hypot(sx - prevX, sy - prevY) > 0.5) {
        heading = Math.atan2(sy - prevY, sx - prevX);
      }
      isJumpingNow = pose.isJumping;
      fJumpU = pose.jumpU;

      if (isJumpingNow) {
        const y0 = systemWorldY(nodes[jPathIds[0]], A);
        const y1 = systemWorldY(nodes[jPathIds[jPathIds.length - 1]], A);
        const pStart = cam.projectAtlas(jPts[0][0], jPts[0][1], y0 + 4, _pA);
        const pEnd = cam.projectAtlas(jPts[jPts.length - 1][0], jPts[jPts.length - 1][1], y1 + 4, _pB);
        if (fJumpU < 0.38 && pStart.visible) {
          const envIn = smoothstep(0.0, 0.08, fJumpU) * (1 - smoothstep(0.18, 0.38, fJumpU));
          drawWarpTearFx(ctx, pStart.x, pStart.y, 18 + fJumpU * 34, timeSec, envIn, false);
        }
        if (fJumpU > 0.68 && pEnd.visible) {
          const outU = (fJumpU - 0.68) / 0.32;
          const envOut = smoothstep(0.0, 0.14, outU) * (1 - smoothstep(0.45, 1.0, outU));
          drawWarpTearFx(ctx, pEnd.x, pEnd.y, 16 + outU * 48, timeSec, envOut, true);
        }
        if (prevVis) {
          ctx.save();
          const tailGrad = ctx.createLinearGradient(sx, sy, prevX, prevY);
          tailGrad.addColorStop(0, "rgba(255, 232, 255, 0.94)");
          tailGrad.addColorStop(0.45, hexToRgba(f.color || "#c878ff", 0.65));
          tailGrad.addColorStop(1, "rgba(180, 64, 240, 0)");
          ctx.strokeStyle = tailGrad;
          ctx.lineWidth = 3.2;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(prevX, prevY); ctx.stroke();
          ctx.restore();
        }
      }
    } else {
      continue;
    }
    const isPlayer = f.rel === "player";
    const isAlly = f.rel === "ally";
    const selS = isSel("ship", f.id);
    const hovS = isHov("ship", f.id);
    const sCol = f.color || vis.accentHex;
    const brightShipCol = liftReadableHex(sCol, 0.24, false);
    const factionKind = resolveShipFactionKind(f);
    const hasGpuShip = !isDraggingShip && !!gpuShipIds?.has(f.id);
    const discR = isPlayer ? 12.5 : 10.2;

    ctx.save();
    if (!isJumpingNow && !hasGpuShip) {
      ctx.beginPath(); ctx.moveTo(hostPr.x, hostPr.y); ctx.lineTo(sx, sy);
      ctx.strokeStyle = hexToRgba(sCol, isDraggingShip ? 0.92 : 0.44);
      ctx.lineWidth = isDraggingShip ? 1.8 : 1.05;
      ctx.setLineDash(isDraggingShip ? [5, 4] : [3, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (!hasGpuShip) {
      const glowSpr = ov._getStarGlowSprite(sCol);
      const glowSz = discR * (isPlayer || selS || hovS ? 5.0 : 3.8);
      ctx.save();
      ctx.globalAlpha = isPlayer || selS || hovS || isJumpingNow ? 0.58 : 0.38;
      ctx.drawImage(glowSpr, sx - glowSz * 0.5, sy - glowSz * 0.5, glowSz, glowSz);
      ctx.restore();
    }

    if (isPlayer || isAlly || selS || hovS || isJumpingNow) {
      for (let ri = 0; ri < 2; ri++) {
        const pWave = (timeSec * 0.52 + i * 0.27 + ri * 0.5) % 1;
        const rWave = discR + 2 + pWave * (isPlayer || selS ? 26 : 19);
        const aWave = (1 - pWave) * (1 - pWave) * (selS || hovS ? 0.72 : 0.38);
        ctx.strokeStyle = hexToRgba(selS || hovS ? "#fff4d2" : sCol, aWave);
        ctx.lineWidth = 1.45 - pWave * 0.7;
        ctx.beginPath(); ctx.arc(sx, sy, rWave, 0, Math.PI * 2); ctx.stroke();
      }
    }

    if (!hasGpuShip) {
      ctx.fillStyle = "rgba(4, 8, 16, 0.94)";
      ctx.beginPath(); ctx.arc(sx, sy, discR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = selS || hovS ? "#ffffff" : (isJumpingNow ? "#f6b8ff" : brightShipCol);
      ctx.lineWidth = selS || hovS || isJumpingNow ? 2.4 : (isPlayer ? 2.0 : 1.55);
      ctx.stroke();
    } else {
      ctx.strokeStyle = hexToRgba(selS || hovS ? "#ffffff" : (isJumpingNow ? "#f6b8ff" : brightShipCol), selS || hovS || isPlayer ? 0.82 : 0.52);
      ctx.lineWidth = selS || hovS || isJumpingNow ? 2.0 : 1.25;
      ctx.beginPath(); ctx.arc(sx, sy, discR + 2.5, 0, Math.PI * 2); ctx.stroke();
    }

    const tickR0 = discR + (hasGpuShip ? 4.0 : 2.5);
    const tickR1 = discR + (isPlayer || selS ? (hasGpuShip ? 8.5 : 6.8) : (hasGpuShip ? 6.5 : 4.8));
    ctx.strokeStyle = hexToRgba(selS || hovS ? "#ffffff" : brightShipCol, 0.88);
    ctx.lineWidth = 1.4;
    for (let tk = 0; tk < 4; tk++) {
      const a = (tk * Math.PI) * 0.5 + Math.PI * 0.25;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(a) * tickR0, sy + Math.sin(a) * tickR0);
      ctx.lineTo(sx + Math.cos(a) * tickR1, sy + Math.sin(a) * tickR1);
      ctx.stroke();
    }

    if (!hasGpuShip) {
      drawShipGlyph(ctx, sx, sy, discR * 0.76, factionKind, brightShipCol, heading);
    }

    let tagBox = null;
    if (isPlayer || isAlly || selS || hovS || isJumpingNow || lod.keyWorldAlpha > 0.35) {
      const pillX = sx + discR + 7;
      const pillY = sy;
      const pw = drawShipTag(ov, ctx, f.name, pillX, pillY, sCol, selS || hovS || isJumpingNow || isPlayer);
      tagBox = [pillX - 2, pillY - 11, pillX + pw + 2, pillY + 11];
    }
    ctx.restore();

    ov.hits.ships.push({ k: "ship", id: f.id, x: sx, y: sy, r: Math.max(19, discR + 7), box: tagBox });
  }
}
