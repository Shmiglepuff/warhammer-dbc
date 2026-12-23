// Общее экранное оформление схемы и трёхмерной карты Паутины.
// Все размеры заданы в CSS-пикселях независимо от масштаба карты и DPR.
import { defaultMapTheme } from "./map-theme.mjs";
import { WEBWAY_STABILITY } from "../webway-catalog.mjs";
import { drawHiddenEyeBadge, measureCached, rectsOverlap } from "./overlay-widgets.mjs";

const BREACH = "#ff7590";
const anchors = new WeakMap();

export function projectNode(n, pr, screenR, state) {
  const isSel = state.sel?.kind === "node" && state.sel.id === n.id;
  const isHov = state.hover?.kind === "node" && state.hover.id === n.id;
  const isFrom = state.corridorFrom === n.id;
  const step = state.pathResult?.nodeIds?.indexOf(n.id) ?? -1;
  const inPath = step >= 0 || state.pathNodeSet?.has(n.id);
  const inIntel = Boolean(state.intelHighlight?.nodeIds?.has(n.id));
  const hidden = state.showHidden && (n.gmOnly || (!n.revealed && !n.scoutedByTerminal));
  const weight = n.kind === "nexus" ? 9 : ["city", "special"].includes(n.kind) ? 7
    : ["pocket", "webwayGate"].includes(n.kind) ? 4 : n.kind === "junction" ? 0 : 1;
  const priority = (isHov ? 100 : isSel ? 80 : inPath ? 60 : isFrom || inIntel ? 40 : 0) + weight;
  return { n, pr, screenR, isSel, isHov, isFrom, inPath, inIntel, step, hidden, weight, priority };
}

export function drawNodeTarget(ctx, it, { tool, stability, theme = defaultMapTheme }) {
  const { pr: { x, y }, screenR, isSel, isHov, isFrom, inPath, inIntel, hidden } = it;
  const active = isSel || isHov || isFrom || inPath || inIntel;
  const r = screenR + (isSel ? 6 : 4);
  if (!active && !hidden) return;
  ctx.save();
  if (hidden) {
    // Издалека туман обозначен пунктиром. При наведении и в режиме
    // редактирования тумана также показываем перечёркнутый глаз.
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = tool === "fog" ? "#b5baff" : "rgba(165,183,255,0.65)";
    ctx.lineWidth = tool === "fog" ? 1.65 : 1;
    ctx.beginPath();
    ctx.arc(x, y, r + (active ? 3 : 0), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (tool === "fog" || isSel || isHov || screenR > 23) {
      drawHiddenEyeBadge(ctx, x - r * 0.81, y - r * 0.81, 6.5);
    }
  }
  if (active) {
    let color = isSel ? theme.edge : isFrom || inPath ? theme.accent : inIntel ? "#8cdbff" : theme.edge;
    if (isHov && tool === "erase") color = BREACH;
    if (isHov && tool === "fog") color = "#a8bcff";
    if (isHov && tool === "stability") color = WEBWAY_STABILITY[stability]?.color || color;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const start = k * Math.PI / 2 + (isSel || isHov ? 0.26 : 0.11);
      ctx.moveTo(x + Math.cos(start) * r, y + Math.sin(start) * r);
      ctx.arc(x, y, r, start, (k + 1) * Math.PI / 2 - (isSel || isHov ? 0.26 : 0.11));
    }
    ctx.lineWidth = isSel ? 4.5 : 3.25;
    ctx.strokeStyle = "rgba(3,10,20,0.86)";
    ctx.stroke();
    ctx.lineWidth -= 2;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  ctx.restore();
}

function ellipsize(ctx, font, text, limit) {
  if (measureCached(ctx, font, text) <= limit) return text;
  const chars = Array.from(text);
  let lo = 0, hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measureCached(ctx, font, chars.slice(0, mid).join("") + "…") <= limit) lo = mid;
    else hi = mid - 1;
  }
  return chars.slice(0, lo).join("") + "…";
}

function findAnchor(it, w, h, cw, ch, preferred, occupied, pinned) {
  const { pr: { x, y }, screenR } = it;
  const radius = screenR + 11;
  const dx = radius + w / 2, dy = radius + h / 2;
  const side = x < cw / 2 ? -1 : 1;
  const tries = [[0, dy], [0, -dy], [side * dx, 0], [-side * dx, 0]];
  for (const dir of [1, -1]) {
    tries.push([side * dx, dy * dir], [-side * dx, dy * dir]);
  }
  if (pinned) {
    for (let row = 1; row <= 4; row++) {
      for (const dir of [1, -1]) {
        const shift = (dy + (h + 8) * row) * dir;
        tries.push([0, shift], [side * dx, shift], [-side * dx, shift]);
      }
    }
    for (const dir of [1, -1]) {
      tries.push([side * (dx + 54), dy * dir], [-side * (dx + 54), dy * dir]);
    }
  }
  for (let i = preferred == null ? 0 : -1; i < tries.length; i++) {
    const index = i === -1 ? preferred : i;
    if (!tries[index]) continue;
    const [ox, oy] = tries[index];
    const x1 = Math.max(6, Math.min(cw - w - 6, Math.round(x + ox - w / 2)));
    const y1 = Math.round(y + oy - h / 2);
    if (y1 < 6 || y1 + h > ch - 6) continue;
    const safe = { x1: x1 - 3, y1: y1 - 3, x2: x1 + w + 3, y2: y1 + h + 3 };
    if (occupied.some(b => rectsOverlap(safe, b))) continue;
    occupied.push(safe);
    return { id: it.n.id, x1, y1, x2: x1 + w, y2: y1 + h, index };
  }
  return null;
}

/** Располагаем выноски за пределами узлов и служебных областей. Сохраняем
 * свободную позицию после наведения, иначе подпись уедет из-под курсора. */
export function layoutLabels(ctx, projected, cw, ch, state, occupied, detail) {
  const theme = state.theme || defaultMapTheme;
  const prev = anchors.get(ctx) || new Map(), next = new Map(), items = [];
  const labelsOn = state.layers?.labels !== false;
  const budget = Math.min(60, cw * ch / (detail ? 38000 : 94000));
  const maxAmbient = state.pathResult ? 0 : Math.round(state.intelHighlight ? budget * .30 : budget);
  let ambient = 0;
  for (const { pr: { x, y }, screenR: r } of projected) {
    occupied.push({ x1: x - r - 2, y1: y - r - 2, x2: x + r + 2, y2: y + r + 2 });
  }
  for (const it of [...projected].sort((a, b) => b.priority - a.priority || ((a.pr.depth || 0) - (b.pr.depth || 0)))) {
    const { n, isHov, isSel, step, pr } = it;
    if (pr.x < 0 || pr.x > cw || pr.y < 0 || pr.y > ch) continue;
    if (n._maskedDeadEnd || !n.name || (!labelsOn && !isHov)) continue;
    const pinned = it.priority >= 40;
    if (!pinned && ((!detail && it.weight < 4) || ambient >= maxAmbient)) continue;
    const sub = (isSel || isHov || detail) && state.showHidden && n.deadEnd && !n.deadEndRevealed
      ? "Скрытый тупик" : (isSel || isHov || detail) ? n.special?.category : "";
    const limit = Math.min(cw - 48, pinned ? 212 : 164);
    let title, subtitle, box;
    // В тесном месте сначала сокращаем название, сохраняя порядковый
    // номер шага. Полное имя остаётся в досье и доступно по клику.
    for (const width of (step >= 0 ? [limit, 115, 68] : [limit])) {
      title = ellipsize(ctx, theme.font, n.name, Math.min(width, limit));
      subtitle = sub ? ellipsize(ctx, theme.sub, sub, Math.min(width, limit)) : "";
      const w = Math.ceil(Math.max(measureCached(ctx, theme.font, title), measureCached(ctx, theme.sub, subtitle)))
        + (step >= 0 ? 36 : 20);
      box = findAnchor(it, w, subtitle ? 36 + theme.size * 2 : 22 + theme.size, cw, ch, prev.get(n.id), occupied, pinned);
      if (box) break;
    }
    if (!box) continue;
    if (!pinned) ambient++;
    next.set(n.id, box.index);
    const color = isSel ? theme.edge : it.inPath ? theme.accent : n.stability === "breached" ? BREACH
      : n.stability === "sealed" ? "#e4ae76" : isHov ? theme.edge : theme.muted;
    items.push({ box, title, subtitle, it, color, theme });
  }
  anchors.set(ctx, next);
  return items;
}

export function paintLabels(ctx, items) {
  ctx.save();
  ctx.lineWidth = 1;
  for (const { box, it, color } of items) {
    const { x, y } = it.pr;
    const ex = Math.max(box.x1, Math.min(box.x2, x)), ey = Math.max(box.y1, Math.min(box.y2, y));
    const k = Math.min(1, (it.screenR + 5) / Math.max(1, Math.hypot(ex - x, ey - y)));
    ctx.strokeStyle = color + "b0";
    ctx.beginPath();
    ctx.moveTo(x + k * (ex - x), y + k * (ey - y));
    ctx.lineTo(ex, ey);
    ctx.stroke();
  }
  ctx.textBaseline = "middle";
  for (const { box: { x1, y1, x2, y2 }, it, title, subtitle, color, theme } of items) {
    const x = x1 + 0.5, y = y1 + 0.5, w = x2 - x1 - 1, h = y2 - y1 - 1;
    const slot = it.step >= 0;
    ctx.beginPath();
    ctx.moveTo(x + 5, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h - 5);
    ctx.lineTo(x + w - 5, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + 5);
    ctx.closePath();
    ctx.fillStyle = (it.isSel || slot ? theme.panel : theme.base) + "f5";
    ctx.fill();
    ctx.strokeStyle = color + (it.priority >= 40 ? "d9" : "82");
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.font = theme.font;
    if (slot) {
      ctx.fillStyle = color;
      ctx.fillText(String(it.step + 1), x1 + 12, y1 + h / 2);
      ctx.fillStyle = color + "75";
      ctx.fillRect(x1 + 22, y1 + 4, 1, y2 - y1 - 8);
    }
    ctx.fillStyle = it.isSel ? theme.edge : slot ? theme.active : it.n.stability === "breached" ? "#ffb8ca" : theme.bright;
    ctx.fillText(title, (x1 + x2) / 2 + (slot ? 10 : 0), y1 + 11 + theme.size / 2);
    if (subtitle) {
      ctx.font = theme.sub;
      ctx.fillStyle = color;
      ctx.fillText(subtitle, (x1 + x2) / 2 + (slot ? 10 : 0), y1 + 25 + theme.size * 1.5);
    }
  }
  ctx.restore();
  return items.map(({ box }) => box);
}

export function drawHazard(ctx, x, y, sealed, unit = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unit, unit);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = "#101224";
  ctx.strokeStyle = sealed ? "#ffc281" : BREACH;
  ctx.lineWidth = 1;
  ctx.fillRect(-5, -5, 10, 10);
  ctx.strokeRect(-5, -5, 10, 10);
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = ctx.strokeStyle;
  ctx.font = 'bold 10px "Segoe UI", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(sealed ? "×" : "!", 0, -0.5);
  ctx.restore();
}
