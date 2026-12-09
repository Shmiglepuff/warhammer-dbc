// module/apps/action-wheel-layout.mjs
// Чистая геометрия позиционирования панели Колеса действий (напротив наведённого сектора
// с обходом краёв экрана) и safe-triangle (aim-cone) защита от случайного переключения
// вкладок при переводе курсора из сектора в открытую панель.

export const WHEEL_R_OUT = 144;
export const WHEEL_PANEL_GAP = 14;

function clampVal(v, lo, hi) {
  if (hi < lo) return lo;
  return Math.max(lo, Math.min(hi, v));
}

function distSqToRect(px, py, rect) {
  const cx = Math.max(rect.left, Math.min(px, rect.right));
  const cy = Math.max(rect.top, Math.min(py, rect.bottom));
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

function pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNeg = (d1 < 0) || (d2 < 0) || (d3 < 0);
  const hasPos = (d1 > 0) || (d2 > 0) || (d3 > 0);
  return !(hasNeg && hasPos);
}

/**
 * Вычислить позицию тактической панели (.aw-panel) относительно центра колеса (wheelX, wheelY),
 * чтобы панель открывалась прямо напротив активного сектора (сверху / снизу / слева / справа),
 * выравнивалась по угловому положению сектора и мягко подстраивалась под края экрана / сайдбар
 * без телепортации самого колеса под курсором.
 *
 * @returns {{ side: "top"|"bottom"|"left"|"right", left: number, top: number }}
 */
export function computeWheelPanelPlacement({
  segIndex = 0,
  totalSectors = 8,
  wheelX = 640,
  wheelY = 480,
  panelW = 420,
  panelH = 260,
  viewportW = 1280,
  viewportH = 900,
  maxRight = viewportW - 10,
  minLeft = 56,
  margin = 12,
  rOut = WHEEL_R_OUT,
  gap = WHEEL_PANEL_GAP
} = {}) {
  const n = Math.max(1, Number(totalSectors) || 1);
  const idx = ((Number(segIndex) || 0) % n + n) % n;
  const mid = ((idx * 360 / n) % 360 + 360) % 360;
  const radA = mid * Math.PI / 180;
  const ux = Math.sin(radA);   // +1 справа, -1 слева
  const uy = -Math.cos(radA);  // -1 сверху, +1 снизу

  let primary;
  if (mid <= 28 || mid >= 332) primary = "top";
  else if (mid >= 152 && mid <= 208) primary = "bottom";
  else if (mid < 180) primary = "right";
  else primary = "left";

  const alignShift = 96;
  const alignX = ux * alignShift;
  const alignY = uy * alignShift;
  const moreRoomRight = (maxRight - wheelX) >= (wheelX - minLeft);

  let order;
  if (primary === "top") {
    const hOrder = ux > 0.05 ? ["right", "left"]
      : ux < -0.05 ? ["left", "right"]
      : (moreRoomRight ? ["right", "left"] : ["left", "right"]);
    order = ["top", ...hOrder, "bottom"];
  } else if (primary === "bottom") {
    const hOrder = ux > 0.05 ? ["right", "left"]
      : ux < -0.05 ? ["left", "right"]
      : (moreRoomRight ? ["right", "left"] : ["left", "right"]);
    order = ["bottom", ...hOrder, "top"];
  } else if (primary === "right") {
    if (uy < -0.15) order = ["right", "top", "left", "bottom"];
    else if (uy > 0.15) order = ["right", "bottom", "left", "top"];
    else order = ["right", "left", "top", "bottom"];
  } else {
    if (uy < -0.15) order = ["left", "top", "right", "bottom"];
    else if (uy > 0.15) order = ["left", "bottom", "right", "top"];
    else order = ["left", "right", "top", "bottom"];
  }

  const minY = margin;
  const maxY = viewportH - margin;
  const evalSide = (side) => {
    let x, y, overflow;
    if (side === "right") {
      const rawX = wheelX + rOut + gap;
      const cy = primary === "top" ? -alignShift : primary === "bottom" ? alignShift : alignY;
      const rawY = wheelY + cy - panelH / 2;
      x = rawX;
      y = clampVal(rawY, minY, maxY - panelH);
      overflow = Math.max(0, (rawX + panelW) - maxRight)
        + Math.max(0, minLeft - rawX)
        + Math.max(0, panelH - (maxY - minY));
    } else if (side === "left") {
      const rawX = wheelX - rOut - gap - panelW;
      const cy = primary === "top" ? -alignShift : primary === "bottom" ? alignShift : alignY;
      const rawY = wheelY + cy - panelH / 2;
      x = rawX;
      y = clampVal(rawY, minY, maxY - panelH);
      overflow = Math.max(0, minLeft - rawX)
        + Math.max(0, (rawX + panelW) - maxRight)
        + Math.max(0, panelH - (maxY - minY));
    } else if (side === "top") {
      const rawY = wheelY - rOut - gap - panelH;
      const cx = primary === "right" ? alignShift : primary === "left" ? -alignShift : alignX;
      const rawX = wheelX + cx - panelW / 2;
      x = clampVal(rawX, minLeft, maxRight - panelW);
      y = rawY;
      overflow = Math.max(0, minY - rawY)
        + Math.max(0, (rawY + panelH) - maxY)
        + Math.max(0, panelW - (maxRight - minLeft));
    } else {
      const rawY = wheelY + rOut + gap;
      const cx = primary === "right" ? alignShift : primary === "left" ? -alignShift : alignX;
      const rawX = wheelX + cx - panelW / 2;
      x = clampVal(rawX, minLeft, maxRight - panelW);
      y = rawY;
      overflow = Math.max(0, (rawY + panelH) - maxY)
        + Math.max(0, minY - rawY)
        + Math.max(0, panelW - (maxRight - minLeft));
    }
    return { side, x, y, overflow };
  };

  let best = null;
  for (const side of order) {
    const cand = evalSide(side);
    if (cand.overflow <= 0.5) {
      best = cand;
      break;
    }
    if (!best || cand.overflow < best.overflow) best = cand;
  }

  const finalX = clampVal(best.x, minLeft, maxRight - panelW);
  const finalY = clampVal(best.y, minY, maxY - panelH);
  return {
    side: best.side,
    left: Math.round(finalX - wheelX),
    top: Math.round(finalY - wheelY)
  };
}

/**
 * Проверить, движется ли курсор внутри безопасного треугольника («конуса прицеливания»)
 * от точки входа на активном секторе к открытой панели .aw-panel.
 * Помогает не переключать вкладки при диагональном переводе мыши в панель.
 */
export function isPointInSafeTriangle(px, py, anchor, panelRect, side, { prev = null, pad = 16 } = {}) {
  if (!anchor || !panelRect || !side) return false;
  let bx, by, cx, cy;
  if (side === "right") {
    if (anchor.x >= panelRect.left) return false;
    bx = panelRect.left; by = panelRect.top - pad;
    cx = panelRect.left; cy = panelRect.bottom + pad;
  } else if (side === "left") {
    if (anchor.x <= panelRect.right) return false;
    bx = panelRect.right; by = panelRect.top - pad;
    cx = panelRect.right; cy = panelRect.bottom + pad;
  } else if (side === "top") {
    if (anchor.y <= panelRect.bottom) return false;
    bx = panelRect.left - pad;  by = panelRect.bottom;
    cx = panelRect.right + pad; cy = panelRect.bottom;
  } else if (side === "bottom") {
    if (anchor.y >= panelRect.top) return false;
    bx = panelRect.left - pad;  by = panelRect.top;
    cx = panelRect.right + pad; cy = panelRect.top;
  } else {
    return false;
  }
  if (!pointInTriangle(px, py, anchor.x, anchor.y, bx, by, cx, cy)) return false;
  if (prev) {
    const dNow = distSqToRect(px, py, panelRect);
    const dPrev = distSqToRect(prev.x, prev.y, panelRect);
    // Если курсор отдаляется от панели — пользователь явно перешёл на другой сектор.
    if (dNow > dPrev + 4) return false;
  }
  return true;
}
