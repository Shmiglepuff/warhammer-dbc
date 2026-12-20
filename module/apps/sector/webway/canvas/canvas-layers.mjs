// module/apps/sector/webway/canvas/canvas-layers.mjs
// Слои 2D Canvas рендерера Паутины: вихревой фон, зоны, коридоры, глифы узлов и HUD-бейджи.

import {
  WEBWAY_NODE_KINDS, CORRIDOR_WIDTHS, WEBWAY_STABILITY, WEBWAY_OWNERS, WEBWAY_ZONE_KINDS
} from "../webway-catalog.mjs";
import { edgeControlPoint, quadPoint } from "./canvas-geometry.mjs";

export function drawHiddenEyeBadge2D(ctx, cx, cy, r = 7.5) {
  ctx.save();
  ctx.fillStyle = "rgba(26, 20, 44, 0.94)";
  ctx.strokeStyle = "#a8bcff";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "#dce6ff";
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.55, cy);
  ctx.quadraticCurveTo(cx, cy - r * 0.52, cx + r * 0.55, cy);
  ctx.quadraticCurveTo(cx, cy + r * 0.52, cx - r * 0.55, cy);
  ctx.stroke();
  ctx.strokeStyle = "#ff7c9c";
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.52, cy + r * 0.52);
  ctx.lineTo(cx + r * 0.52, cy - r * 0.52);
  ctx.stroke();
  ctx.restore();
}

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

export function drawBackdrop(ctx, cw, ch, cam, W, timeSec) {
  // Живой закручивающийся золотисто-янтарно-сепийный вихрь Паутины (как в 3D WebGL2)
  const vx = cw * 0.52, vy = ch * 0.42;
  const maxDim = Math.max(cw, ch);
  const grad = ctx.createRadialGradient(vx, vy, maxDim * 0.03, vx, vy, maxDim * 0.76);
  grad.addColorStop(0.0, "#3b2a14");
  grad.addColorStop(0.24, "#6f4a1c");
  grad.addColorStop(0.52, "#ba953d");
  grad.addColorStop(0.78, "#e6d8a2");
  grad.addColorStop(1.0, "#f2e8c8");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cw, ch);

  // Анимированные спиральные рукава и рёбра психокостяных тоннелей
  ctx.save();
  ctx.translate(vx, vy);
  for (let arm = 0; arm < 5; arm++) {
    const baseA = (arm / 5) * Math.PI * 2 + timeSec * 0.08;
    ctx.beginPath();
    for (let s = 0; s <= 44; s++) {
      const t = s / 44;
      const r = 24 + Math.pow(t, 1.35) * maxDim * 0.62;
      const a = baseA + t * 3.1;
      const px = Math.cos(a) * r * 1.15;
      const py = Math.sin(a) * r * 0.85;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = arm % 2 === 0 ? "rgba(248, 236, 178, 0.22)" : "rgba(116, 74, 24, 0.26)";
    ctx.lineWidth = 22 + arm * 4;
    ctx.lineCap = "round";
    ctx.stroke();
  }
  ctx.restore();

  // Туманные силуэты эльдарских башен и куполов вдоль нижнего горизонта
  ctx.save();
  const mistG = ctx.createLinearGradient(0, ch * 0.68, 0, ch);
  mistG.addColorStop(0, "rgba(244, 234, 198, 0)");
  mistG.addColorStop(0.65, "rgba(244, 234, 198, 0.42)");
  mistG.addColorStop(1, "rgba(232, 218, 172, 0.68)");
  ctx.fillStyle = mistG;
  ctx.fillRect(0, ch * 0.68, cw, ch * 0.32);

  ctx.fillStyle = "rgba(92, 76, 44, 0.26)";
  const towers = 16;
  for (let i = 0; i < towers; i++) {
    const tx = ((i + 0.5) / towers) * cw + Math.sin(i * 4.7) * 28;
    const th = 58 + ((i * 37) % 96);
    const tw = 7 + (i % 3) * 3;
    ctx.beginPath();
    ctx.moveTo(tx - tw, ch);
    ctx.lineTo(tx - tw * 0.45, ch - th);
    ctx.lineTo(tx - tw * 1.4, ch - th - 22);
    ctx.lineTo(tx - tw * 0.2, ch - th - 10);
    ctx.lineTo(tx + tw * 1.1, ch - th - 26);
    ctx.lineTo(tx + tw * 0.5, ch - th);
    ctx.lineTo(tx + tw, ch);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Мировая сетка золотой астролябии и органические световые кольца Паутины
  ctx.save();
  ctx.translate(cw * 0.5, ch * 0.5);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  const cx = (W.width || 2400) * 0.5;
  const cy = (W.height || 1500) * 0.5;
  const maxR = Math.hypot(cx, cy) * 1.05;

  ctx.strokeStyle = "rgba(255, 242, 196, 0.22)";
  ctx.lineWidth = 1.2 / cam.zoom;
  for (let r = 220; r <= maxR; r += 220) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(255, 240, 186, 0.14)";
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 160, cy + Math.sin(a) * 160);
    ctx.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(244, 214, 134, 0.34)";
  ctx.lineWidth = 2 / cam.zoom;
  ctx.strokeRect(40, 40, (W.width || 2400) - 80, (W.height || 1500) - 80);

  // Мягкие дрейфующие золотисто-белые искры эфира
  const count = 48;
  for (let i = 0; i < count; i++) {
    const seed = i * 97.31;
    const bx = ((Math.sin(seed) * 0.5 + 0.5) * (W.width || 2400));
    const by = ((Math.cos(seed * 1.37) * 0.5 + 0.5) * (W.height || 1500));
    const drift = timeSec * (0.25 + (i % 5) * 0.08);
    const px = bx + Math.cos(drift + i) * 14;
    const py = by + Math.sin(drift * 0.8 + i) * 10;
    const rad = (2.2 + (i % 3) * 1.4) / Math.sqrt(Math.max(0.4, cam.zoom));
    ctx.fillStyle = i % 3 === 0 ? "rgba(255, 252, 236, 0.82)" : "rgba(242, 206, 108, 0.42)";
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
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
    ctx.strokeStyle = isSel ? "#2a1e0e" : def.stroke;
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
      const fs = Math.max(10, Math.min(15, 12.5 / Math.sqrt(cam.zoom)));
      ctx.font = `700 ${fs}px "WH Cormorant SC", Georgia, serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = def.color;
      ctx.globalAlpha = isHiddenZone ? 0.62 : 0.88;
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
  const ordered = [...view.edges].sort((a, b) => (b.isNexusLink ? 1 : 0) - (a.isNexusLink ? 1 : 0));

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
    if (showHidden && hiddenToPlayers && !e.isNexusLink) ctx.globalAlpha = 0.52;

    if (e.isNexusLink) {
      // Нексус-линия: золотисто-лазурная дуга (для ГМа — изящный пунктир «скрыто от игроков»)
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(ctrl.cx, ctrl.cy, b.x, b.y);
      ctx.strokeStyle = isSel ? "#125c6b" : (e.revealed ? "rgba(30, 148, 168, 0.72)" : "rgba(202, 148, 28, 0.56)");
      ctx.lineWidth = (isSel ? 3.8 : 2.2) / Math.max(0.55, Math.sqrt(cam.zoom));
      ctx.setLineDash(e.revealed ? [12, 5] : [6, 7]);
      ctx.lineDashOffset = -(timeSec * 14);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      continue;
    }

    const baseW = wDef.strokeW;
    // 1. Внешнее сияние / выделение / разведка терминала / подсветка кисти редактора
    if (inPath || inIntel || isSel || isHov) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(ctrl.cx, ctrl.cy, b.x, b.y);
      ctx.strokeStyle = (isHov && tool === "erase")
        ? "rgba(255, 72, 114, 0.78)"
        : (isHov && tool === "fog")
          ? "rgba(154, 178, 255, 0.72)"
          : (isHov && tool === "stability")
            ? (WEBWAY_STABILITY[stability]?.color || "rgba(242, 198, 92, 0.72)")
            : inPath
              ? "rgba(28, 152, 168, 0.58)"
              : inIntel
                ? "rgba(30, 148, 168, 0.45)"
                : "rgba(182, 128, 20, 0.46)";
      ctx.lineWidth = baseW + (inPath || (isHov && tool !== "select") ? 10 : 7);
      ctx.lineCap = "round";
      ctx.stroke();
    }

    // 2. Внешний кант коридора (золотая Призрачная Кость / багровый Нарушенный / серый Запечатанный)
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(ctrl.cx, ctrl.cy, b.x, b.y);
    ctx.lineCap = "round";
    if (e.stability === "breached") {
      ctx.strokeStyle = "#9c2246";
      ctx.lineWidth = baseW + 2.2;
      ctx.stroke();
      // Внутренний прерывистый фиолетово-золотой сердечник
      ctx.strokeStyle = "#f2d6c8";
      ctx.lineWidth = Math.max(1.2, baseW * 0.48);
      ctx.setLineDash([10, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (e.stability === "sealed") {
      ctx.strokeStyle = "#7a6f5d";
      ctx.lineWidth = baseW + 1.4;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // Стабильный коридор: золотая оправа + сияющая жемчужно-белая сердцевина!
      if (e.widthClass === "giant") {
        // Ореол гигантской магистрали
        ctx.strokeStyle = "rgba(218, 174, 62, 0.32)";
        ctx.lineWidth = baseW + 7;
        ctx.stroke();
      }
      ctx.strokeStyle = e.scoutedByTerminal ? "#1f7d8c" : "#b38122";
      ctx.lineWidth = baseW + 2.0;
      ctx.stroke();

      ctx.strokeStyle = e.widthClass === "narrow" ? "#fff7de" : "#fffcf0";
      ctx.lineWidth = Math.max(1.1, baseW * (e.widthClass === "giant" ? 0.56 : 0.48));
      ctx.stroke();

      // Анимированный золотой световой импульс по гигантским магистралям
      if (e.widthClass === "giant" && timeSec > 0) {
        const pt = quadPoint(a, ctrl, b, (timeSec * 0.14 + (e.id.charCodeAt(e.id.length - 1) % 10) * 0.1) % 1);
        ctx.fillStyle = "rgba(255, 252, 232, 0.92)";
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Если запечатан — знак печати по центру коридора
    if (e.stability === "sealed") {
      const mid = quadPoint(a, ctrl, b, 0.5);
      ctx.fillStyle = "#fbf4e2";
      ctx.strokeStyle = "#6e624e";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(mid.x, mid.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(mid.x - 3.5, mid.y - 3.5); ctx.lineTo(mid.x + 3.5, mid.y + 3.5);
      ctx.moveTo(mid.x + 3.5, mid.y - 3.5); ctx.lineTo(mid.x - 3.5, mid.y + 3.5);
      ctx.stroke();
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
    : (k === "nexus" ? "rgba(218, 168, 36, 0.44)" : "rgba(218, 178, 72, 0.26)");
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

export function drawNodes(ctx, view, { sel, hover, corridorFrom, pathResult, intelHighlight, showHidden, showLabels = true, cam, tool = "select", stability = "stable" }) {
  const pathNodeSet = new Set(pathResult?.nodeIds || []);
  const intelNodeSet = new Set(intelHighlight?.nodeIds || []);

  for (const n of view.nodes) {
    const def = WEBWAY_NODE_KINDS[n.kind] || WEBWAY_NODE_KINDS.hub;
    const r = def.radius || 16;
    const isSel = sel?.kind === "node" && sel.id === n.id;
    const isHov = hover?.kind === "node" && hover.id === n.id;
    const isFrom = corridorFrom === n.id;
    const inPath = pathNodeSet.has(n.id);
    const inIntel = intelNodeSet.has(n.id);
    const hiddenToPlayers = n.gmOnly || (!n.revealed && !n.scoutedByTerminal);

    ctx.save();
    if (showHidden && hiddenToPlayers) ctx.globalAlpha = 0.68;

    // Маркер «Скрыто от игроков» в 2D-схеме (пунктирное фиолетово-голубое кольцо)
    if (showHidden && hiddenToPlayers) {
      ctx.save();
      ctx.strokeStyle = "rgba(120, 148, 255, 0.90)";
      ctx.lineWidth = (tool === "fog" ? 2.6 : 1.8) / Math.max(0.55, Math.sqrt(cam.zoom));
      ctx.setLineDash([6 / cam.zoom, 4 / cam.zoom]);
      ctx.beginPath();
      ctx.arc(n.x, n.y, r + 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Кольцо выбора / наведения / разведки / маршрута / активной кисти
    if (isSel || isHov || isFrom || inPath || inIntel) {
      ctx.strokeStyle = (isHov && tool === "erase")
        ? "#e63962"
        : (isHov && tool === "fog")
          ? "#5c7cff"
          : (isHov && tool === "stability")
            ? (WEBWAY_STABILITY[stability]?.color || "#2b2010")
            : isFrom
              ? "#1e7e8c"
              : inPath
                ? "#1c98a8"
                : inIntel
                  ? "#1e8896"
                  : "#2b2010";
      ctx.lineWidth = (isSel || isFrom || (isHov && tool !== "select") ? 3.2 : 2.0) / Math.max(0.55, Math.sqrt(cam.zoom));
      ctx.beginPath();
      ctx.arc(n.x, n.y, r + (isSel ? 8.5 : 6.5), 0, Math.PI * 2);
      ctx.stroke();
    }

    drawNodeGlyph(ctx, n, r);

    if (showHidden && hiddenToPlayers) {
      drawHiddenEyeBadge2D(ctx, n.x - r * 0.82, n.y - r * 0.78, 7.2);
    }

    // Чёткая подпись узла: при отключённых подписях только под курсором, при отдалении — только главные ориентиры
    const isMainNode = n.kind === "nexus" || n.kind === "city" || n.kind === "special";
    const showLabel = isHov || (showLabels && (
      isSel
      || (cam.zoom < 0.48 ? isMainNode : (n.kind !== "junction" || cam.zoom >= 0.78))
    ));
    if (showLabel) {
      const label = n._maskedDeadEnd ? "?" : n.name;
      if (label && label !== "?") {
        const fs = Math.max(11.5, Math.min(15, 13.4 / Math.sqrt(Math.max(0.45, cam.zoom))));
        ctx.font = `700 ${fs}px "WH Philosopher", "Segoe UI", sans-serif`;
        const tw = ctx.measureText(label).width;
        const py = n.y + r + fs * 1.15;
        const padX = 6, padY = 2.5;
        ctx.fillStyle = "rgba(251, 246, 232, 0.88)";
        ctx.strokeStyle = isSel ? "#2b2010" : "rgba(176, 134, 48, 0.45)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(n.x - tw * 0.5 - padX, py - fs * 0.55 - padY, tw + padX * 2, fs + padY * 2, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = n.stability === "breached" ? "#7a1632" : "#241b0f";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, n.x, py);

        // Подзаголовок категории (для особых территорий / городов / нарушенных)
        if (cam.zoom >= 0.62 && (n.special?.category || (n.deadEnd && showHidden && !n.deadEndRevealed))) {
          const sub = n.deadEnd && !n.deadEndRevealed ? "ТУПИК (скрыт)" : n.special.category;
          ctx.font = `600 ${Math.max(8.5, fs * 0.76)}px "WH Philosopher", sans-serif`;
          ctx.fillStyle = n.deadEnd ? "#9c2238" : "#7a5b20";
          ctx.fillText(sub, n.x, py + fs * 1.05);
        }
      }
    }
    ctx.restore();
  }
}
