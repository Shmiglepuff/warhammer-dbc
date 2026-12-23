// module/apps/sector/webway/webway-insets2d.mjs
// Парящие голографические 3D-врезки святилища Искусственного Мира (в стиле голограммы Паутины Аэльдари):
//   • Слева: «Сечение Психокости» — 3D каркасное сечение выбранного тоннеля из психокости и векторы психического потока.
//   • Справа: «Резонанс Врат · Слой» — 3D голограмма состояния врат (открыты / запечатаны / прорыв) и шкала эшелона.
// Строго соблюдает анти-спойлер тумана войны: замаскированный тупик никогда не раскрывает тип, владельца или слой.

import { webwaySphereRadius, nodeWorldY } from "./webway-meshes-gl.mjs";

const INSET_RADIUS = 50;
const INSET_MARGIN_X = 30;
const INSET_MARGIN_BOTTOM = 121;

/** Защитные зоны для левой и правой голографических врезок (чтобы подписи узлов никогда их не перекрывали). */
export function getWebwayInsetSafeZones(cssW, cssH) {
  if (cssW < 750 || cssH < 490) return [];
  const r = INSET_RADIUS;
  const cxL = INSET_MARGIN_X + r + 10;
  const cxR = cssW - INSET_MARGIN_X - r - 10;
  const cy = cssH - INSET_MARGIN_BOTTOM - r - 6;
  const padX = r + 34, padY = r + 22;
  return [
    { x1: cxL - padX, y1: cy - padY, x2: cxL + padX, y2: cy + padY + 8 },
    { x1: cxR - padX, y1: cy - padY, x2: cxR + padX, y2: cy + padY + 8 }
  ];
}

function resolveFocusEdge(view, state) {
  const edges = view.edges || [];
  if (!edges.length) return null;
  if (state.hover?.kind === "edge") {
    const e = edges.find(x => x.id === state.hover.id);
    if (e) return e;
  }
  if (state.sel?.kind === "edge") {
    const e = edges.find(x => x.id === state.sel.id);
    if (e) return e;
  }
  const focusNodeId = state.hover?.kind === "node" ? state.hover.id : (state.sel?.kind === "node" ? state.sel.id : "");
  if (focusNodeId) {
    const adj = edges.filter(x => !x.isNexusLink && (x.a === focusNodeId || x.b === focusNodeId));
    if (adj.length) {
      const rank = e => (e.stability === "stable" ? 10 : (e.stability === "breached" ? 4 : 0))
        + (e.widthClass === "giant" ? 3 : e.widthClass === "medium" ? 2 : 1);
      adj.sort((a, b) => rank(b) - rank(a));
      return adj[0];
    }
  }
  return edges.find(x => !x.isNexusLink && x.stability === "stable" && x.widthClass === "giant")
    || edges.find(x => !x.isNexusLink && x.stability === "stable")
    || edges.find(x => !x.isNexusLink && x.widthClass === "giant")
    || edges.find(x => !x.isNexusLink)
    || edges[0];
}

function resolveFocusNode(view, state) {
  const nodes = view.nodes || [];
  if (!nodes.length) return null;
  if (state.hover?.kind === "node") {
    const n = nodes.find(x => x.id === state.hover.id);
    if (n) return n;
  }
  if (state.sel?.kind === "node") {
    const n = nodes.find(x => x.id === state.sel.id);
    if (n) return n;
  }
  return nodes.find(n => !n._maskedDeadEnd && n.kind === "nexus")
    || nodes.find(n => !n._maskedDeadEnd && n.kind === "webwayGate")
    || nodes.find(n => !n._maskedDeadEnd)
    || nodes[0];
}

function drawHoloRingFrame(ctx, cx, cy, r, accent, glowRgb, title, subtitle, timeSec) {
  ctx.save();

  // Воздушная голографическая подложка (полупрозрачная бирюзово-тёмная аура святилища, БЕЗ глухих тяжёлых плашек)
  const halo = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r + 14);
  halo.addColorStop(0, `rgba(${glowRgb}, 0.14)`);
  halo.addColorStop(0.65, "rgba(7, 14, 18, 0.56)");
  halo.addColorStop(0.92, "rgba(6, 12, 16, 0.28)");
  halo.addColorStop(1, "rgba(6, 12, 16, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 14, 0, Math.PI * 2);
  ctx.fill();

  // Внешнее тонкое голографическое кольцо с вращающимися рунными рисками
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.52;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(232, 198, 112, 0.34)";
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 0.75;
  ctx.setLineDash([8, 6, 2, 6]);
  ctx.beginPath();
  ctx.arc(cx, cy, r + 5.5, timeSec * 0.08, timeSec * 0.08 + Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 12 делительных рисок-астролябий
  const rot = -timeSec * 0.06;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + rot;
    const major = i % 3 === 0;
    ctx.strokeStyle = major ? accent : "rgba(220, 194, 122, 0.36)";
    ctx.globalAlpha = major ? 0.80 : 0.45;
    ctx.lineWidth = major ? 1.3 : 0.75;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r + 1), cy + Math.sin(a) * (r + 1));
    ctx.lineTo(cx + Math.cos(a) * (r + (major ? 7.5 : 4)), cy + Math.sin(a) * (r + (major ? 7.5 : 4)));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Верхняя воздушная голографическая подпись
  ctx.font = '600 11px "Segoe UI", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = "rgba(6, 12, 16, 0.88)";
  ctx.strokeText(title, cx, cy - r - 13);
  ctx.fillStyle = "rgba(242, 228, 186, 0.92)";
  ctx.fillText(title, cx, cy - r - 13);

  // Нижняя телеметрическая строка с тонкой рунной чертой
  ctx.font = '600 10.5px "Segoe UI", sans-serif';
  ctx.strokeText(subtitle, cx, cy + r + 12);
  ctx.fillStyle = accent;
  ctx.fillText(subtitle, cx, cy + r + 12);

  ctx.restore();
}

/**
 * Левая парящая 3D-голограмма: каркасное перспективное сечение тоннеля из Призрачной Кости
 * с концентрическими эллиптическими рёбрами, продольными направляющими и векторами потока душ.
 */
function drawCorridorCutawayInset(ctx, cx, cy, r, edge, timeSec) {
  const isBreached = edge?.stability === "breached";
  const isSealed = edge?.stability === "sealed";
  const isGiant = edge?.widthClass === "giant";
  const isNarrow = edge?.widthClass === "narrow";
  const isNexus = Boolean(edge?.isNexusLink);

  let accent = "#4ce4f4";
  let glowRgb = "48, 218, 238";
  let subtitle = "ВЕТВЬ · ТЕХНИКА";
  if (isBreached) {
    accent = "#d864ff";
    glowRgb = "192, 64, 240";
    subtitle = "ПРОРЫВ ВАРПА";
  } else if (isSealed) {
    accent = "#ffaa44";
    glowRgb = "244, 152, 52";
    subtitle = "ЗАПЕЧАТАН";
  } else if (isNexus) {
    accent = "#a2f4fc";
    glowRgb = "140, 232, 246";
    subtitle = "НИТЬ НЕКСУСА";
  } else if (isGiant) {
    accent = "#f8cc64";
    glowRgb = "246, 194, 72";
    subtitle = "АРТЕРИЯ · ТИТАНЫ";
  } else if (isNarrow) {
    accent = "#74eeff";
    glowRgb = "102, 232, 250";
    subtitle = "КАПИЛЛЯР · ПЕХОТА";
  }

  drawHoloRingFrame(ctx, cx, cy, r, accent, glowRgb, "Сечение психокости", subtitle, timeSec);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
  ctx.clip();

  // 3D перспективная каркасная труба (уходит по диагонали вглубь — как голографические врезки по бокам сферы!)
  const tiltA = -0.30;
  const cosA = Math.cos(tiltA), sinA = Math.sin(tiltA);
  const len = r * 1.18;
  const x0 = cx - cosA * len * 0.52, y0 = cy - sinA * len * 0.52;
  const x1 = cx + cosA * len * 0.52, y1 = cy + sinA * len * 0.52;
  const radBase = isGiant ? 24 : (isNarrow ? 15 : 20);
  const slices = 7;

  // Внутренний светящийся объём трубы
  const tGrad = ctx.createLinearGradient(x0, y0, x1, y1);
  tGrad.addColorStop(0, `rgba(${glowRgb}, 0.28)`);
  tGrad.addColorStop(0.5, `rgba(${glowRgb}, 0.10)`);
  tGrad.addColorStop(1, `rgba(${glowRgb}, 0.24)`);
  ctx.fillStyle = tGrad;
  ctx.beginPath();
  ctx.moveTo(x0, y0 - radBase * 1.08);
  ctx.quadraticCurveTo(cx, cy - radBase * 0.68, x1, y1 - radBase * 0.92);
  ctx.lineTo(x1, y1 + radBase * 0.92);
  ctx.quadraticCurveTo(cx, cy + radBase * 0.68, x0, y0 + radBase * 1.08);
  ctx.closePath();
  ctx.fill();

  // Продольные каркасные жилы психокости (8 изогнутых линий вдоль боковой поверхности цилиндра)
  ctx.strokeStyle = accent;
  for (let v = 0; v < 8; v++) {
    const phi = (v / 8) * Math.PI * 2 + timeSec * 0.15;
    const ny = Math.sin(phi);
    const nx = Math.cos(phi) * 0.36;
    ctx.globalAlpha = 0.22 + (Math.cos(phi) > 0 ? 0.34 : 0.08);
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let s = 0; s <= 16; s++) {
      const t = s / 16;
      const flare = 0.72 + 0.34 * Math.pow(Math.abs(t - 0.5) * 2, 1.8);
      const rx = radBase * flare;
      const px = x0 + (x1 - x0) * t + (-sinA * ny + cosA * nx) * rx;
      const py = y0 + (y1 - y0) * t + (cosA * ny + sinA * nx) * rx;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Поперечные эллиптические голографические рёбра-кольца
  for (let s = 0; s <= slices; s++) {
    const t = s / slices;
    const flare = 0.72 + 0.34 * Math.pow(Math.abs(t - 0.5) * 2, 1.8);
    const ry = radBase * flare;
    const rx = ry * 0.38;
    const px = x0 + (x1 - x0) * t;
    const py = y0 + (y1 - y0) * t;
    const isEnd = s === 0 || s === slices;
    ctx.strokeStyle = isEnd ? "#fff6dc" : accent;
    ctx.globalAlpha = isEnd ? 0.88 : 0.48;
    ctx.lineWidth = isEnd ? 1.5 : 0.95;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, tiltA, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Анимированные векторы течения психической энергии внутри сечения
  ctx.globalAlpha = 0.92;
  ctx.strokeStyle = "#fff8e4";
  ctx.fillStyle = "#fff8e4";
  for (let k = 0; k < 3; k++) {
    const offY = (k - 1) * (radBase * 0.36);
    const tStart = ((timeSec * 0.45 + k * 0.31) % 0.65) + 0.12;
    const tEnd = Math.min(0.92, tStart + 0.24);
    const ax0 = x0 + (x1 - x0) * tStart - sinA * offY;
    const ay0 = y0 + (y1 - y0) * tStart + cosA * offY;
    const ax1 = x0 + (x1 - x0) * tEnd - sinA * offY;
    const ay1 = y0 + (y1 - y0) * tEnd + cosA * offY;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ax0, ay0);
    ctx.lineTo(ax1, ay1);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ax1, ay1);
    ctx.lineTo(ax1 - Math.cos(tiltA - 0.5) * 4.2, ay1 - Math.sin(tiltA - 0.5) * 4.2);
    ctx.lineTo(ax1 - Math.cos(tiltA + 0.5) * 4.2, ay1 - Math.sin(tiltA + 0.5) * 4.2);
    ctx.closePath();
    ctx.fill();
  }

  // Прорыв Варпа (фиолетовая молния) или огненный замок Провидцев
  if (isBreached) {
    ctx.strokeStyle = "#ff4e98";
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy - 28);
    ctx.lineTo(cx - 4, cy - 6);
    ctx.lineTo(cx + 8, cy - 11);
    ctx.lineTo(cx + 22, cy + 26);
    ctx.stroke();
  } else if (isSealed) {
    ctx.strokeStyle = "#ffaa3c";
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(cx, cy, radBase * 0.48, radBase * 1.12, tiltA, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

/** Правая парящая 3D-голограмма: Состояние врат и 3-ярусная эшелонная сфера глубины (Материум / Ядро / Варп). */
function drawGateStatusInset(ctx, cx, cy, r, node, timeSec, W = null) {
  const masked = Boolean(node?._maskedDeadEnd);
  const wy = node ? nodeWorldY(node, W) : 0;
  const maxSpan = webwaySphereRadius(W) * 0.85;
  const isBreached = !masked && (node?.stability === "breached" || node?.kind === "warpRift");
  const isSealed = !masked && node?.stability === "sealed";
  const isNecron = !masked && (node?.kind === "dolmenGate" || node?.owner === "necrons");
  const isDrukhari = !masked && node?.owner === "drukhari";

  let accent = "#f6cc68";
  let glowRgb = "244, 198, 86";
  let statusText = "ОТКРЫТЫ";
  if (masked) {
    accent = "#c8b88a";
    glowRgb = "186, 170, 126";
    statusText = "НЕИЗВЕДАНО";
  } else if (isBreached) {
    accent = "#e468ff";
    glowRgb = "206, 68, 240";
    statusText = "НЕСТАБИЛЬНЫ";
  } else if (isSealed) {
    accent = "#ffaa44";
    glowRgb = "244, 152, 52";
    statusText = "ЗАПЕЧАТАНЫ";
  } else if (isNecron) {
    accent = "#4ceea6";
    glowRgb = "58, 224, 152";
    statusText = "ДОЛЬМЕН";
  } else if (isDrukhari) {
    accent = "#c878ff";
    glowRgb = "184, 96, 246";
    statusText = "СУБ-РЕАЛЬНОСТЬ";
  } else if (node?.kind === "webwayGate") {
    accent = "#5ee6f6";
    glowRgb = "72, 224, 244";
    statusText = "ВРАТА · ОТКРЫТЫ";
  }

  const stratumTag = masked ? "СЛОЙ ?" : (wy >= maxSpan * 0.24 ? "ВЕРХ" : (wy <= -maxSpan * 0.24 ? "ГЛУБЬ" : "ЯДРО"));
  drawHoloRingFrame(ctx, cx, cy, r, accent, glowRgb, "Резонанс врат", `${statusText} · ${stratumTag}`, timeSec);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
  ctx.clip();

  // Вложенные голографические сферы и 3 эшелонных кольца глубины
  const gx = cx - 7;
  const strataY = [cy - r * 0.42, cy, cy + r * 0.42];
  const strataCols = ["rgba(98, 232, 248, 0.42)", "rgba(246, 204, 102, 0.48)", "rgba(196, 92, 240, 0.42)"];
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = strataCols[i];
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(gx, strataY[i], r * 0.54, r * 0.14, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (masked) {
    ctx.strokeStyle = "rgba(218, 198, 144, 0.55)";
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(gx, cy, r * 0.34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#e8d6a6";
    ctx.font = '700 20px "WH Philosopher", serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("?", gx, cy + 1);
  } else {
    // Голографическое свечение портального окна
    const pg = ctx.createRadialGradient(gx, cy, 2, gx, cy, r * 0.42);
    pg.addColorStop(0, isDrukhari ? "rgba(12, 4, 22, 0.94)" : "rgba(255, 252, 238, 0.84)");
    pg.addColorStop(0.55, `rgba(${glowRgb}, 0.44)`);
    pg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.ellipse(gx, cy, r * 0.30, r * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();

    // Изящная каркасная арка Врат Аэльдари (или 6-угольный дольмен)
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    if (isNecron) {
      ctx.moveTo(gx - 16, cy + 22);
      ctx.lineTo(gx - 20, cy - 6);
      ctx.lineTo(gx, cy - 26);
      ctx.lineTo(gx + 20, cy - 6);
      ctx.lineTo(gx + 16, cy + 22);
    } else {
      ctx.moveTo(gx - 17, cy + 23);
      ctx.bezierCurveTo(gx - 22, cy - 4, gx - 12, cy - 20, gx, cy - 28);
      ctx.bezierCurveTo(gx + 12, cy - 20, gx + 22, cy - 4, gx + 17, cy + 23);
    }
    ctx.stroke();

    if (isSealed) {
      ctx.strokeStyle = "#ffaa3c";
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(gx - 16, cy - 12); ctx.lineTo(gx + 16, cy + 12);
      ctx.moveTo(gx + 16, cy - 12); ctx.lineTo(gx - 16, cy + 12);
      ctx.stroke();
    } else if (isBreached) {
      ctx.strokeStyle = "#ff4e98";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(gx - 19, cy - 16); ctx.lineTo(gx - 3, cy - 2); ctx.lineTo(gx + 6, cy - 8); ctx.lineTo(gx + 19, cy + 13);
      ctx.stroke();
    }
  }

  // Вертикальная голографическая шкала эшелона глубины (+180 Материум .. -180 Варп)
  const sx = cx + r * 0.60;
  const syTop = cy - r * 0.54;
  const syBot = cy + r * 0.54;
  const grad = ctx.createLinearGradient(sx, syTop, sx, syBot);
  grad.addColorStop(0, "#68ecfc");
  grad.addColorStop(0.5, "#f8cc64");
  grad.addColorStop(1, "#c856f2");
  ctx.strokeStyle = grad;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(sx, syTop);
  ctx.lineTo(sx, syBot);
  ctx.stroke();

  for (const frac of [0, 0.5, 1]) {
    const yy = syTop + (syBot - syTop) * frac;
    ctx.strokeStyle = "rgba(244, 228, 184, 0.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx - 4, yy); ctx.lineTo(sx + 4, yy);
    ctx.stroke();
  }

  if (!masked) {
    const norm = Math.max(0, Math.min(1, (maxSpan - wy) / Math.max(1, maxSpan * 2)));
    const my = syTop + (syBot - syTop) * norm;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(sx, my, 4.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fff8e4";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  ctx.restore();
}

/** Отрисовка левой и правой парящих голографических врезок поверх 3D-проекции Паутины. */
export function renderWebwayCutawayInsets(ctx, cssW, cssH, view, state, W = null) {
  if (cssW < 750 || cssH < 490) return;
  const r = INSET_RADIUS;
  const cxL = INSET_MARGIN_X + r + 10;
  const cxR = cssW - INSET_MARGIN_X - r - 10;
  const cy = cssH - INSET_MARGIN_BOTTOM - r - 6;
  const timeSec = Number(state.timeSec) || 0;

  const focusEdge = resolveFocusEdge(view, state);
  const focusNode = resolveFocusNode(view, state);
  if (focusEdge) drawCorridorCutawayInset(ctx, cxL, cy, r, focusEdge, timeSec);
  if (focusNode) drawGateStatusInset(ctx, cxR, cy, r, focusNode, timeSec, W);
}
