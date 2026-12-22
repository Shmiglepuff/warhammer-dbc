// module/apps/sector/webway/canvas/canvas-layers.mjs
// Слои 2D Canvas рендерера Паутины: вихревой фон, зоны, коридоры, глифы узлов и HUD-бейджи.

import {
  WEBWAY_NODE_KINDS, CORRIDOR_WIDTHS, WEBWAY_STABILITY, WEBWAY_OWNERS, WEBWAY_ZONE_KINDS
} from "../webway-catalog.mjs";
import { projectNode, drawHazard } from "../overlay/node-labels.mjs";
import { edgeControlPoint, quadPoint, webwayToScreen } from "./canvas-geometry.mjs";

export function drawEditorPill2D(ctx, x, y, text, cw, ch, {
  bg = "rgba(18, 13, 8, 0.94)",
  border = "rgba(232, 192, 98, 0.85)",
  fg = "#fff3d0"
} = {}) {
  if (!text) return;
  ctx.save();
  ctx.font = '700 11px "WH Philosopher", "Segoe UI", sans-serif';
  const tw = ctx.measureText(text).width;
  const w = tw + 16;
  const h = 22;
  const px = Math.max(w * 0.5 + 8, Math.min(cw - w * 0.5 - 8, x));
  const py = Math.max(h * 0.5 + 8, Math.min(ch - h * 0.5 - 8, y));
  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(px - w * 0.5, py - h * 0.5, w, h, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, px, py + 0.5);
  ctx.restore();
}

export function drawBackdrop(ctx, cw, ch, cam, W, timeSec, layers) {
  const x = cw * 0.5 + (W.width * 0.5 - cam.x) * cam.zoom;
  const y = ch * 0.5 + (W.height * 0.5 - cam.y) * cam.zoom;
  const radius = Math.max(W.width, W.height) * 0.48 * cam.zoom;
  const grad = ctx.createRadialGradient(x, y, 0, x, y, Math.max(radius, cw * 0.65));
  grad.addColorStop(0, "#102438");
  grad.addColorStop(0.52, "#0b172a");
  grad.addColorStop(1, "#040913");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cw, ch);

  ctx.save();
  ctx.fillStyle = "#b5dfff";
  for (let i = 1; i <= 192; i++) {
    const sx = (i * 0.75487766 % 1) * cw, sy = (i * 0.56984029 % 1) * ch;
    const r = i % 7 ? 1 : 1.65;
    ctx.globalAlpha = 0.25 + 0.18 * Math.sin(i * 12.62 + timeSec * 0.64);
    ctx.fillRect(sx, sy, r, r);
  }
  ctx.globalAlpha = 1;
  ctx.translate(x, y);
  if (layers?.strata !== false) {
    ctx.strokeStyle = "rgba(110, 178, 240, 0.13)";
    ctx.lineWidth = 1;
    for (const factor of [0.36, 0.68, 1]) {
      ctx.beginPath();
      ctx.arc(0, 0, radius * factor, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(110, 178, 240, 0.083)";
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
    }
    ctx.stroke();
  }
  if (layers?.rings !== false) {
    ctx.strokeStyle = "rgba(128, 200, 247, 0.28)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 120; i++) {
      const a = i * Math.PI / 60;
      const len = i % 10 ? 4 : 12;
      ctx.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
      ctx.lineTo(Math.cos(a) * (radius + len), Math.sin(a) * (radius + len));
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function drawZones(ctx, view, sel, cam, showLabels = true, { showHidden = false, layers = null } = {}) {
  const showBrk = layers ? layers.breached !== false : true;
  for (const z of view.zones) {
    if (!showBrk && (z.kind === "warpTear" || z.kind === "breached")) continue;
    const def = WEBWAY_ZONE_KINDS[z.kind] || WEBWAY_ZONE_KINDS.stable;
    const isSel = sel?.kind === "zone" && sel.id === z.id;
    const isHiddenZone = showHidden && (z.gmOnly || !z.revealed);
    ctx.save();
    ctx.translate(z.x, z.y);
    ctx.rotate(z.rot || 0);

    // Мягкая многослойная заливка
    const maxR = Math.max(z.rx, z.ry);
    const rg = ctx.createRadialGradient(0, 0, maxR * 0.12, 0, 0, maxR);
    rg.addColorStop(0, def.fill);
    rg.addColorStop(0.76, def.fill);
    rg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.save();
    ctx.scale(z.rx / maxR, z.ry / maxR);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, maxR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Особый узор внутри зоны
    ctx.beginPath();
    ctx.ellipse(0, 0, z.rx, z.ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = isSel ? "#ffd991" : def.stroke;
    ctx.lineWidth = (isSel ? 2.8 : 1.6) / Math.max(0.4, cam.zoom);
    if (z.kind === "breached" || z.kind === "warpTear") {
      ctx.setLineDash([12 / cam.zoom, 6 / cam.zoom, 3 / cam.zoom, 6 / cam.zoom]);
    } else if (z.kind === "webwayNebula") {
      ctx.setLineDash([6 / cam.zoom, 8 / cam.zoom]);
    } else if (z.kind === "labyrinthField") {
      ctx.setLineDash([16 / cam.zoom, 4 / cam.zoom]);
    } else {
      ctx.setLineDash([]);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Для лабиринта — тонкая внутренняя петля; для варп-разлома — зигзаг трещины
    if (z.kind === "labyrinthField") {
      ctx.beginPath();
      ctx.ellipse(0, 0, z.rx * 0.72, z.ry * 0.72, 0.25, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(158, 98, 18, 0.26)";
      ctx.lineWidth = 1.1 / cam.zoom;
      ctx.stroke();
    } else if (z.kind === "warpTear") {
      ctx.beginPath();
      ctx.moveTo(-z.rx * 0.45, -z.ry * 0.12);
      ctx.lineTo(-z.rx * 0.12, z.ry * 0.18);
      ctx.lineTo(z.rx * 0.18, -z.ry * 0.16);
      ctx.lineTo(z.rx * 0.44, z.ry * 0.10);
      ctx.strokeStyle = "rgba(138, 22, 168, 0.36)";
      ctx.lineWidth = 2.4 / cam.zoom;
      ctx.stroke();
    }

    // Подпись зоны (скрывается при выключенных подписях и сильном отдалении)
    ctx.rotate(-(z.rot || 0));
    if (showLabels && cam.zoom >= 0.44) {
      const fs = 12 / cam.zoom;
      ctx.font = `700 ${fs}px "WH Cormorant SC", Georgia, serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#e3d8e6";
      ctx.globalAlpha = isHiddenZone ? 0.76 : 0.93;
      ctx.fillText(`${z.name.toUpperCase()}${isHiddenZone ? " [СКРЫТО]" : ""}`, 0, -z.ry + fs * 1.45);
      const tags = [];
      if (z.veilShift) tags.push(`Завеса ${z.veilShift > 0 ? "+" : ""}${z.veilShift}`);
      if (z.enemyMult && z.enemyMult !== 1) tags.push(`Враги ×${z.enemyMult}`);
      if (z.navMod) tags.push(`Нав. ${z.navMod > 0 ? "+" : ""}${z.navMod}`);
      if (tags.length && cam.zoom >= 0.48) {
        ctx.font = `600 ${Math.max(9, fs * 0.78)}px "WH Philosopher", sans-serif`;
        ctx.fillText(tags.join(" · "), 0, -z.ry + fs * 2.55);
      }
    }
    ctx.restore();
  }
}

export function drawEdges(ctx, view, { sel, hover, pathResult, intelHighlight, showHidden, timeSec, cam, layers = null, tool = "select", stability = "stable" }) {
  const byId = new Map(view.nodes.map(n => [n.id, n]));
  const pathEdgeSet = new Set(pathResult?.edgeIds || []);
  const intelEdgeSet = new Set(intelHighlight?.edgeIds || []);
  const showArt = layers ? layers.arterial !== false : true;
  const showSec = layers ? layers.secondary !== false : true;
  const showBrk = layers ? layers.breached !== false : true;

  // Сначала скрытые нексус-нити, затем обычные коридоры, затем подсвеченный маршрут
  const rank = e => pathEdgeSet.has(e.id) ? 2 : e.isNexusLink ? 0 : 1;
  const ordered = [...view.edges].sort((a, b) => rank(a) - rank(b));
  const order = new Map((pathResult?.nodeIds || []).map((id, i) => [id, i]));

  for (const e of ordered) {
    const inPath = pathEdgeSet.has(e.id);
    const isSel = sel?.kind === "edge" && sel.id === e.id;
    if (!inPath && !isSel) {
      if (e.stability === "breached" && !showBrk) continue;
      if (!e.isNexusLink && e.stability !== "breached") {
        if (e.widthClass === "giant" && !showArt) continue;
        if (e.widthClass !== "giant" && !showSec) continue;
      }
    }
    const a = byId.get(e.a);
    const b = byId.get(e.b);
    if (!a || !b) continue;
    const ctrl = edgeControlPoint(a, b, e.bend);
    const wDef = CORRIDOR_WIDTHS[e.widthClass] || CORRIDOR_WIDTHS.medium;
    const isHov = hover?.kind === "edge" && hover.id === e.id;
    const inIntel = intelEdgeSet.has(e.id);
    const hiddenToPlayers = e.gmOnly || (!e.revealed && !e.scoutedByTerminal);

    ctx.save();
    const unit = 1 / cam.zoom;
    const sealed = e.stability === "sealed", breach = e.stability === "breached";
    const active = isSel || isHov || inPath || inIntel;
    const width = Math.max(wDef.strokeW * 0.68, (inPath ? 3.25 : e.isNexusLink ? 1.2 : 0.6 + wDef.rank * 0.7) * unit);
    let color = sealed ? "#e1b06d" : breach ? "#ff638a" : e.isNexusLink ? "#9e92ca"
      : wDef.rank === 3 ? "#78c1d9" : "#6b91b9";
    if (inIntel) color = "#7ecaff";
    if (inPath) color = "#64fce5";
    if (isSel || isHov) color = "#ffe1a0";
    if (isHov && tool === "erase") color = "#ff5473";
    if (isHov && tool === "fog") color = "#b9b8ff";
    if (isHov && tool === "stability") color = WEBWAY_STABILITY[stability]?.color || color;
    ctx.globalAlpha = active ? 1 : pathEdgeSet.size ? 0.36 : showHidden && hiddenToPlayers ? 0.65 : 0.93;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(ctrl.cx, ctrl.cy, b.x, b.y);
    ctx.strokeStyle = "#050b16db";
    ctx.lineWidth = width + 2.5 * unit;
    ctx.stroke();
    if (active) {
      ctx.strokeStyle = color + "40";
      ctx.lineWidth = width + 5 * unit;
      ctx.stroke();
    }
    if (sealed || breach || (e.isNexusLink && !inPath)) {
      ctx.setLineDash([(breach ? 6 : 3) * unit, 4 * unit]);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.setLineDash([]);
    if (inPath || (!sealed && !pathEdgeSet.size && wDef.rank === 3)) {
      const t = (timeSec * (inPath ? 0.24 : 0.10) + e.id.charCodeAt(0) * 0.1) % 1;
      const pt = quadPoint(a, ctrl, b, order.get(e.a) > order.get(e.b) ? 1 - t : t);
      ctx.fillStyle = "#ecfffe";
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, (inPath ? 2.8 : 1.8) * unit, 0, Math.PI * 2);
      ctx.fill();
    }
    if ((sealed || breach) && (active || (!pathEdgeSet.size && cam.zoom > 0.48))) {
      const mid = quadPoint(a, ctrl, b, 0.5);
      ctx.globalAlpha = 1;
      drawHazard(ctx, mid.x, mid.y, sealed, unit);
    }

    ctx.restore();
  }
}

export function drawNodeGlyph(ctx, n, r) {
  const k = n.kind;
  ctx.save();
  ctx.translate(n.x, n.y);

  // Замаскированный тупик для игрока — золотистая дымка с вопросительным знаком
  if (n._maskedDeadEnd) {
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.9);
    g.addColorStop(0, "rgba(218, 174, 62, 0.34)");
    g.addColorStop(1, "rgba(218, 174, 62, 0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff9e8";
    ctx.strokeStyle = "#b88a2a";
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#8a6216";
    ctx.font = `700 ${Math.round(r * 1.2)}px "WH Cormorant SC", Georgia, serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("?", 0, 1);
    ctx.restore();
    return;
  }

  const def = WEBWAY_NODE_KINDS[k] || WEBWAY_NODE_KINDS.hub;
  const ownerCol = n.owner && WEBWAY_OWNERS[n.owner] ? WEBWAY_OWNERS[n.owner].color : null;

  // Мягкое золотое или нарушенное сияние под узлом
  const auraCol = n.stability === "breached"
    ? "rgba(168, 36, 74, 0.32)"
    : (k === "nexus" ? "rgba(248, 198, 102, 0.33)" : "rgba(86, 218, 232, 0.27)");
  const ag = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.1);
  ag.addColorStop(0, auraCol);
  ag.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = ag;
  ctx.beginPath(); ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2); ctx.fill();

  // Внешнее кольцо владельца (для хабов, городов, особых территорий)
  if (ownerCol && ["hub", "city", "special", "pocket"].includes(k)) {
    ctx.strokeStyle = ownerCol;
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, 0, r + 4.5, 0, Math.PI * 2); ctx.stroke();
  }

  if (k === "nexus") {
    // Исполинский золотой венец Нексуса (8 лучей + двойное кольцо + сияющее ядро)
    ctx.fillStyle = "#fffdf4";
    ctx.strokeStyle = "#a6750c";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8 - Math.PI / 2;
      const rad = i % 2 === 0 ? r * 1.18 : r * 0.78;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#d49b1a";
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#1e8896";
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.22, r * 0.36, 0, 0, Math.PI * 2); ctx.fill();
  } else if (k === "webwayGate") {
    // Стрельчатая арка Врат в Паутину
    ctx.fillStyle = def.fill;
    ctx.strokeStyle = def.stroke;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Арка внутри
    ctx.strokeStyle = "#c8962e";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.44, r * 0.46);
    ctx.lineTo(-r * 0.44, -r * 0.05);
    ctx.quadraticCurveTo(-r * 0.44, -r * 0.58, 0, -r * 0.66);
    ctx.quadraticCurveTo(r * 0.44, -r * 0.58, r * 0.44, -r * 0.05);
    ctx.lineTo(r * 0.44, r * 0.46);
    ctx.stroke();
    ctx.fillStyle = "#1f8899";
    ctx.beginPath(); ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2); ctx.fill();
  } else if (k === "warpRift") {
    // Рваный багрово-фиолетовый разлом
    ctx.fillStyle = "#fce6ee";
    ctx.strokeStyle = "#8f1840";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const rad = i % 2 === 0 ? r * 1.15 : r * 0.52;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#7c26a8";
    ctx.beginPath(); ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2); ctx.fill();
  } else if (k === "dolmenGate") {
    // Некронский обелиск-Дольмен
    ctx.fillStyle = "#14261e";
    ctx.strokeStyle = "#1b8a5a";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.05);
    ctx.lineTo(r * 0.85, -r * 0.35);
    ctx.lineTo(r * 0.68, r * 0.92);
    ctx.lineTo(-r * 0.68, r * 0.92);
    ctx.lineTo(-r * 0.85, -r * 0.35);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#4ef2a8";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.55); ctx.lineTo(0, r * 0.55);
    ctx.moveTo(-r * 0.32, -r * 0.08); ctx.lineTo(r * 0.32, -r * 0.08);
    ctx.stroke();
  } else if (k === "terminal") {
    // Ромб навигационного терминала
    ctx.fillStyle = def.fill;
    ctx.strokeStyle = def.stroke;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.08); ctx.lineTo(r * 1.08, 0); ctx.lineTo(0, r * 1.08); ctx.lineTo(-r * 1.08, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = n.intelGranted ? "#1f8c66" : "#1e7e8c";
    ctx.beginPath(); ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2); ctx.fill();
  } else if (k === "pocket") {
    // Карманное измерение — сфера с перекрещёнными орбитами карманной звезды
    ctx.fillStyle = def.fill;
    ctx.strokeStyle = def.stroke;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#6b4cb8";
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.82, r * 0.34, 0.55, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.82, r * 0.34, -0.55, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#d49824";
    ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2); ctx.fill();
  } else if (k === "city") {
    // Огромный Город-порт (шестиугольная цитадель + шпили)
    ctx.fillStyle = def.fill;
    ctx.strokeStyle = def.stroke;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 6;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // 3 шпиля города
    ctx.fillStyle = "#8f5814";
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.65); ctx.lineTo(r * 0.16, r * 0.38); ctx.lineTo(-r * 0.16, r * 0.38); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-r * 0.38, -r * 0.32); ctx.lineTo(-r * 0.24, r * 0.38); ctx.lineTo(-r * 0.50, r * 0.38); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.38, -r * 0.32); ctx.lineTo(r * 0.50, r * 0.38); ctx.lineTo(r * 0.24, r * 0.38); ctx.closePath(); ctx.fill();
  } else if (k === "special") {
    // Особая Великая территория (золотой медальон + 4-лучевая звезда-реликвия)
    ctx.fillStyle = def.fill;
    ctx.strokeStyle = n.special?.color || def.stroke;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = n.special?.color || "#a86814";
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      const rad = i % 2 === 0 ? r * 0.68 : r * 0.26;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath(); ctx.fill();
  } else if (k === "deadEnd") {
    // Раскрытый (или видимый ГМу) тупик — оборванный круг с багровым крестом
    ctx.fillStyle = def.fill;
    ctx.strokeStyle = def.stroke;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#a82438";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, -r * 0.45); ctx.lineTo(r * 0.45, r * 0.45);
    ctx.moveTo(r * 0.45, -r * 0.45); ctx.lineTo(-r * 0.45, r * 0.45);
    ctx.stroke();
  } else if (k === "junction") {
    ctx.fillStyle = def.fill;
    ctx.strokeStyle = def.stroke;
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#b88a2a";
    ctx.beginPath(); ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2); ctx.fill();
  } else {
    // Хаб Паутины — двойной круг с золотой аркой
    ctx.fillStyle = def.fill;
    ctx.strokeStyle = def.stroke;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#c49432";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = ownerCol || "#9a7632";
    ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2); ctx.fill();
  }

  // Мини-бейджи интеграции (Материум / Карманная система)
  if (n.linkedSystemId || n.linkedWorldId) {
    ctx.fillStyle = "#2b2113";
    ctx.strokeStyle = "#f2d282";
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(r * 0.78, -r * 0.78, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff2c6";
    ctx.font = "700 9px sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("M", r * 0.78, -r * 0.78 + 0.5);
  }
  if (n.pocketSystemId) {
    ctx.fillStyle = "#482c8a";
    ctx.strokeStyle = "#e2d4ff";
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(r * 0.78, -r * 0.78, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff8dc";
    ctx.font = "700 10px sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("★", r * 0.78, -r * 0.78 + 0.5);
  }

  ctx.restore();
}

export function drawNodes(ctx, view, cam, cw, ch, state) {
  const projected = [];
  for (const n of view.nodes) {
    const r = WEBWAY_NODE_KINDS[n.kind]?.radius || 16;
    const pr = webwayToScreen(n.x, n.y, cam, cw, ch);
    const screenR = Math.max(n.kind === "junction" ? 5 : 8, r * cam.zoom);
    if (pr.x < -2 * screenR || pr.x > cw + 2 * screenR || pr.y < -2 * screenR || pr.y > ch + 2 * screenR) continue;
    const it = projectNode(n, pr, screenR, state);
    projected.push(it);
    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.scale(screenR / (r * cam.zoom), screenR / (r * cam.zoom));
    ctx.translate(-n.x, -n.y);
    drawNodeGlyph(ctx, n, r);
    ctx.restore();
  }
  return projected;
}
