// module/apps/sector/overlay2d/layers-entities.mjs
// Слои сущностей 2D-оверлея: звёздные системы/миры, корабли флота, приоритетные подписи с анти-коллизией и Zoom-LOD.

import { STAR_COLOR, ZONE_KINDS, FACTION, D, RT } from "../state-storage.mjs";
import { sectorBodyScreenRadius, systemWorldY } from "../sector-bodies-gl.mjs";
import { computeShipWorldPose } from "../sector-ships-gl.mjs";
import { hexToRgba, resolveEraNodeState } from "../holo-visual.mjs";
import { TERRITORY_VARIANTS } from "../map-backdrop.mjs";
import {
  FONT_DISPLAY, FONT_UI, FONT_MONO, ROLE_MICRO_LABEL, clamp, smoothstep, cachedPolyBbox,
  liftReadableHex, drawTrackedText, drawArcedTitle, drawRoleGlyph,
  resolveShipFactionKind, drawShipGlyph, drawWarpTearFx, drawPill, drawShipTag
} from "./primitives.mjs";

const _pA = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const _pB = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };

export function renderEntityLayers(ov, ctx, frame, routeByPair) {
  const {
    cam, A, nodes, vis, timeSec, state, cw, ch, lod, isCoolTheme, ed, isGM, layers, safe,
    activeEra, gpuRoutes, gpuBodies, isSel, isHov, dragPrev,
    placed, allPos, visSubs, visZones, visLabels, connectedSys, ovMode, supBySys, crisisSys, fleet
  } = frame;

  // ── 5. Звёздные системы и миры ──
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
    const sCol = STAR_COLOR[cls];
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

    const baseR = gpuBodies
      ? sectorBodyScreenRadius(s, cam, { isLost, isGalactic })
      : (s.capital ? 11.8 : isKey ? 10.2 : (isLost ? 8.0 : 6.4));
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
      } else if (cls === "blackHole") {
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(-0.28);
        const lg = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.8);
        lg.addColorStop(0, "rgba(245, 170, 74, 0.55)");
        lg.addColorStop(0.55, "rgba(220, 118, 42, 0.16)");
        lg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(0, 0, r * 2.8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(246, 186, 98, 0.88)";
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(0, 0, r * 1.95, r * 0.58, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "#030408";
        ctx.beginPath(); ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(255, 224, 152, 0.85)";
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();
      } else {
        const glowSpr = ov._getStarGlowSprite(sCol);
        const gSz = r * (isKey ? 5.6 : 4.2);
        ctx.drawImage(glowSpr, pr.x - gSz * 0.5, pr.y - gSz * 0.5, gSz, gSz);
        if (s.nStars > 1) {
          const c2 = STAR_COLOR[s.starClasses?.[1]] || sCol;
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
      const badgeRole = isLost ? "lost" : (s.role || "");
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
      const showRole = isKey || selNow || hovNow || isConn || lod.badgeAlpha > 0.25 || isLost;
      const glyphKind = isLost ? "lost" : (showRole ? (s.role || (isKey ? "capital" : "star")) : "star");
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
      const fKey = (s.inhabitants || [])[0] || (s.chaos ? "heretics" : s.xenos ? "xenos" : "");
      const fac = FACTION[fKey];
      if (fac) {
        drawPill(ov, ctx, fac.label.toUpperCase(), pr.x, pr.y - r * 2.15, fac.color || "#c9a85c", "rgba(7, 10, 18, 0.90)", 8.6);
      }
    }
    ctx.restore();

    ov.hits.systems.push({ k: nKind, id: s.id, x: pr.x, y: pr.y, r: Math.max(16, r * 1.85), box: null });
  }

  // ── 6. Корабли флота ──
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

  const shipBoxes = [];
  if (layers.ships !== false) {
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
        if (spPrev.visible && Math.hypot(sx - spPrev.x, sy - spPrev.y) > 0.5) {
          heading = Math.atan2(sy - spPrev.y, sx - spPrev.x);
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
          if (spPrev.visible) {
            ctx.save();
            const tailGrad = ctx.createLinearGradient(sx, sy, spPrev.x, spPrev.y);
            tailGrad.addColorStop(0, "rgba(255, 232, 255, 0.94)");
            tailGrad.addColorStop(0.45, hexToRgba(f.color || "#c878ff", 0.65));
            tailGrad.addColorStop(1, "rgba(180, 64, 240, 0)");
            ctx.strokeStyle = tailGrad;
            ctx.lineWidth = 3.2;
            ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(spPrev.x, spPrev.y); ctx.stroke();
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

      if (!isDraggingShip && !hasGpuShip && pose && !isJumpingNow) {
        ctx.save();
        ctx.strokeStyle = hexToRgba(sCol, 0.54);
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        let startedOrb = false;
        for (let k = 0; k <= 8; k++) {
          const a = pose.orbAng - 0.68 + (0.68 * k) / 8;
          const op = cam.projectWorld(
            pose.hostPos[0] + Math.cos(a) * pose.orbR,
            pose.hostPos[1] + 6.0,
            pose.hostPos[2] + Math.sin(a) * pose.orbR,
            _pB
          );
          if (!op.visible) continue;
          if (!startedOrb) { ctx.moveTo(op.x, op.y); startedOrb = true; }
          else ctx.lineTo(op.x, op.y);
        }
        ctx.stroke();
        ctx.restore();
      }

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
        const a = (tk * Math.PI) * 0.5 + Math.PI * 0.25 + (isPlayer ? timeSec * 0.28 : 0);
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
        shipBoxes.push(tagBox);
      }
      ctx.restore();

      shipBoxes.push([sx - discR - 5, sy - discR - 5, sx + discR + 5, sy + discR + 5]);
      ov.hits.ships.push({ k: "ship", id: f.id, x: sx, y: sy, r: Math.max(19, discR + 7), box: tagBox });
    }
  }

  // ── 7. Приоритетные подписи систем + анти-коллизия + Zoom-LOD ──
  const occ = [...shipBoxes];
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

  const overlaps = b => occ.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  const areaOverlapScore = box => {
    let score = 0;
    for (const o of occ) {
      const ox = Math.min(box[2], o[2]) - Math.max(box[0], o[0]);
      const oy = Math.min(box[3], o[3]) - Math.max(box[1], o[1]);
      if (ox > 0 && oy > 0) score += ox * oy;
    }
    if (box[0] < leftGuard + 12 || box[2] > cam.vw - 12 || box[1] < 14 || box[3] > cam.vh - 14) score += 1e6;
    return score;
  };
  const placeAreaTitle = (cx, cy, tw, th, stepY = 26, stepX = 34) => {
    const offsets = [
      [0, 0], [0, -stepY], [0, stepY], [-stepX, 0], [stepX, 0],
      [0, -stepY * 1.9], [0, stepY * 1.9], [-stepX, -stepY], [stepX, -stepY],
      [-stepX, stepY], [stepX, stepY], [0, -stepY * 2.8], [0, stepY * 2.8]
    ];
    let best = [cx, cy], bestS = Infinity;
    for (const [dx, dy] of offsets) {
      const x = cx + dx, y = cy + dy;
      const box = [x - tw * 0.5, y - th * 0.5, x + tw * 0.5, y + th * 0.5];
      const sc = areaOverlapScore(box);
      if (sc < bestS) { bestS = sc; best = [x, y, box]; if (sc === 0) break; }
    }
    if (best[2]) occ.push(best[2]);
    return best;
  };

  const drawSubsectorTitles = () => {
    if (layers.subsectors === false || layers.labels === false) return;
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
      const fs = clamp(13.5 * Math.pow(cp.scale * 1.4, 0.26) * lod.subsectorScale, 11.5, 19.5);
      const fontStr = `600 ${fs.toFixed(1)}px ${FONT_DISPLAY}`;
      ctx.font = fontStr;
      const txt = sb.name.toUpperCase();
      const track = fs * 0.28;
      const tw = ov._measureText(ctx, txt, fontStr) + Math.max(0, txt.length - 1) * track + 16;
      const [lx, ly] = (dragPos || hasCustomPos) ? [cp.x, cp.y] : placeAreaTitle(cp.x, cp.y, tw, fs + 12, 30, 46);
      const defaultLift = ((b.y + b.y2) * 0.5 < ch * 0.5) ? 9 : -9;
      const rawCurve = (dragPrev?.mode === "label-curve" && dragPrev.kind === "subsector" && dragPrev.id === sb.id)
        ? dragPrev.curve
        : (Number.isFinite(Number(sb.labelCurve)) ? Number(sb.labelCurve) : defaultLift);
      const rawAngle = (dragPrev?.mode === "label-rot" && dragPrev.kind === "subsector" && dragPrev.id === sb.id)
        ? dragPrev.angle
        : (Number.isFinite(Number(sb.labelAngle)) ? Number(sb.labelAngle) : 0);
      ctx.textBaseline = "middle";
      ctx.fillStyle = hi ? "#ffffff" : liftReadableHex(col, isCoolTheme ? 0.78 : 0.72, isCoolTheme);
      ctx.globalAlpha = hi ? 1.0 : Math.min(1.0, lod.subsectorAlpha * 1.08);
      drawArcedTitle(ctx, txt, lx, ly, track, rawCurve, "rgba(2, 4, 10, 0.96)", 5.2, rawAngle);
      ctx.restore();
      const placedAtlas = (dragPos || hasCustomPos) ? [ax, ay] : cam.screenToAtlas(lx, ly);
      const meta = {
        k: "subsector", id: sb.id, cx: lx, cy: ly, w: tw, h: fs + 12,
        curve: rawCurve, angle: rawAngle, atlasPos: placedAtlas, color: col
      };
      ov.hits.subLabels.push(meta);
      if (ed && D.tool === "select" && isSel("subsector", sb.id)) {
        ov.hits.activeLabelMeta = meta;
      }
    }
  };

  const subsectorsFirst = lod.keyWorldAlpha < 0.22;
  if (subsectorsFirst) drawSubsectorTitles();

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
      const gap = Math.round(bodyR + (isKey ? 16 : 12));

      const cands = [
        { x: pr.x - bw * 0.5, y: pr.y + gap, tx: pr.x, align: "center", far: false },
        { x: pr.x + gap, y: pr.y - bh * 0.5, tx: pr.x + gap + padX, align: "left", far: false },
        { x: pr.x - bw * 0.5, y: pr.y - gap - bh, tx: pr.x, align: "center", far: false },
        { x: pr.x - gap - bw, y: pr.y - bh * 0.5, tx: pr.x - gap - bw + padX, align: "left", far: false },
        { x: pr.x + gap + 14, y: pr.y - gap - bh, tx: pr.x + gap + 14 + padX, align: "left", far: true },
        { x: pr.x - gap - 14 - bw, y: pr.y + gap, tx: pr.x - gap - 14 - bw + padX, align: "left", far: true }
      ];

      let chosen = null;
      for (const c of cands) {
        const box = [c.x, c.y, c.x + bw, c.y + bh];
        if (box[0] < leftGuard + 8 || box[2] > cam.vw - 10 || box[1] < 10 || box[3] > cam.vh - 10) continue;
        if (!overlaps(box)) { chosen = { ...c, box }; break; }
      }
      if (!chosen) {
        if (framed || isKey || lod.closeDetailAlpha > 0.45) {
          const c = cands[0];
          chosen = { ...c, box: [c.x, c.y, c.x + bw, c.y + bh], crowded: true };
        } else {
          continue;
        }
      }
      occ.push([chosen.box[0] - 3, chosen.box[1] - 3, chosen.box[2] + 3, chosen.box[3] + 3]);

      const dim = dimById[s.id];
      const baseLblAlpha = dim ? 0.25 : chosen.crowded && !framed && !isKey ? 0.62 : 1.0;
      const lblAlpha = baseLblAlpha * lodAlpha;
      const boxCx = (chosen.box[0] + chosen.box[2]) * 0.5;
      const boxCy = (chosen.box[1] + chosen.box[3]) * 0.5;

      ctx.save();
      ctx.globalAlpha = lblAlpha;
      if (chosen.far) {
        ctx.beginPath(); ctx.moveTo(pr.x, pr.y); ctx.lineTo(boxCx, boxCy);
        ctx.strokeStyle = hexToRgba(framed ? vis.accentHex : vis.frostHex, 0.45);
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }
      if (framed) {
        ctx.fillStyle = selNow || hovNow ? "rgba(6, 9, 16, 0.94)" : "rgba(7, 11, 19, 0.84)";
        ctx.strokeStyle = selNow || hovNow ? hexToRgba(vis.accentHex, 0.92) : hexToRgba(vis.frostHex, 0.50);
        ctx.lineWidth = selNow || hovNow ? 1.15 : 0.9;
        ctx.fillRect(chosen.box[0], chosen.box[1], bw, bh);
        ctx.strokeRect(chosen.box[0] + 0.5, chosen.box[1] + 0.5, bw - 1, bh - 1);
        if (selNow) {
          ctx.fillStyle = vis.accentHex;
          ctx.fillRect(chosen.box[0], chosen.box[1], 3, bh);
        }
      }
      ctx.textBaseline = "middle";
      ctx.fillStyle = eraSt.lost ? "#ff9ca4"
        : (eraSt.besieged ? "#ffe094"
          : (selNow || hovNow ? "#ffffff"
            : isKey ? (isCoolTheme ? "#fff2cc" : "#faeac2")
              : isConn ? "#f4f8ff" : "#eef4ff"));
      drawTrackedText(ctx, labelTxt, chosen.tx, boxCy + 0.5, track, chosen.align, framed ? null : "rgba(2, 5, 11, 0.96)", 4.2);

      if (lod.closeDetailAlpha > 0.30 && !dim) {
        const roleKey = eraSt.lost ? "lost" : (s.role || (s.capital ? "capital" : ""));
        const micro = ROLE_MICRO_LABEL[roleKey] || (s.habitable > 0 ? `${s.habitable} ОБИТ.` : "");
        if (micro) {
          ctx.font = `500 8.5px ${FONT_MONO}`;
          ctx.globalAlpha = lblAlpha * lod.closeDetailAlpha * 0.78;
          ctx.fillStyle = eraSt.lost ? "#ff9ca4" : (isKey ? "#e9d4a2" : "#9db8d6");
          drawTrackedText(ctx, micro, chosen.tx, chosen.box[3] + 6, 1.0, chosen.align, "rgba(2, 4, 10, 0.92)", 3.0);
        }
      }
      ctx.restore();

      const hitRec = hitById.get(s.id);
      if (hitRec) hitRec.box = chosen.box;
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

  if (!subsectorsFirst) drawSubsectorTitles();

  if (layers.zones !== false && layers.labels !== false) {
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
      const fs = clamp((isTerr ? 11.2 : 10.2) * Math.pow(cp.scale * 1.4, 0.22), isTerr ? 9.8 : 9.2, isTerr ? 14.2 : 12.6);
      const fontStr = `700 ${fs.toFixed(1)}px ${isTerr ? FONT_DISPLAY : FONT_MONO}`;
      ctx.font = fontStr;
      const txt = zTitle.toUpperCase();
      const track = fs * (isTerr ? 0.14 : 0.16);
      const tw = ov._measureText(ctx, txt, fontStr) + Math.max(0, txt.length - 1) * track + 12;
      const baseY = (!dragPos && !hasCustomPos && (z.kind === "xenos" || hasTerrEmblem))
        ? cp.y - clamp((b.y2 - b.y) * cp.scale * (hasTerrEmblem ? 0.24 : 0.30), 20, 46)
        : cp.y;
      const boxH = ownerTxt ? fs * 2.0 + 10 : fs + 8;
      const [lx, ly] = (dragPos || hasCustomPos) ? [cp.x, cp.y] : placeAreaTitle(cp.x, baseY, tw, boxH, 24, 34);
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
      if (ed && D.tool === "select" && isSel("zone", z.id)) {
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
      if (ed && D.tool === "select" && isSel("label", l.id)) {
        ov.hits.activeLabelMeta = meta;
      }
    }
  }
}
