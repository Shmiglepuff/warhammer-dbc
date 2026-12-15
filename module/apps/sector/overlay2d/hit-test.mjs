// module/apps/sector/overlay2d/hit-test.mjs
// Точный хит-тест экранной точки по всем слоям 2D-оверлея и полигонам атласа.

import { D } from "../state-storage.mjs";
import { inPoly } from "../geometry.mjs";
import { pointSegDist, hitArcLabel } from "./primitives.mjs";

export function hitTestOverlay(hits, sx, sy, cam, A, isGM = false) {
  if (!hits) return null;
  // 0. Манипуляторы активной подписи (изгиб ◆, поворот ↻, перенос ✥) — высший приоритет
  if (hits.labelCurveGrip && Math.hypot(sx - hits.labelCurveGrip.x, sy - hits.labelCurveGrip.y) <= hits.labelCurveGrip.r) {
    return {
      k: "label-curve", targetKind: hits.labelCurveGrip.targetKind, id: hits.labelCurveGrip.id,
      meta: hits.labelCurveGrip.meta, upNormal: hits.labelCurveGrip.upNormal
    };
  }
  if (hits.labelRotGrip && Math.hypot(sx - hits.labelRotGrip.x, sy - hits.labelRotGrip.y) <= hits.labelRotGrip.r) {
    return {
      k: "label-rot", targetKind: hits.labelRotGrip.targetKind, id: hits.labelRotGrip.id,
      meta: hits.labelRotGrip.meta
    };
  }
  if (hits.labelMoveGrip && Math.hypot(sx - hits.labelMoveGrip.x, sy - hits.labelMoveGrip.y) <= hits.labelMoveGrip.r) {
    return {
      k: "label-move", targetKind: hits.labelMoveGrip.targetKind, id: hits.labelMoveGrip.id,
      meta: hits.labelMoveGrip.meta
    };
  }
  // 1. Вершины, промежуточные «+» и центральная ручка переноса
  for (const v of hits.vtx) {
    if (Math.hypot(sx - v.x, sy - v.y) <= v.r) return { k: "vtx", id: D.editShape?.id || "", i: v.i };
  }
  for (const m of hits.mids || []) {
    if (Math.hypot(sx - m.x, sy - m.y) <= m.r) return { k: "mid", id: D.editShape?.id || "", i: m.i };
  }
  if (hits.moveGrip && Math.hypot(sx - hits.moveGrip.x, sy - hits.moveGrip.y) <= hits.moveGrip.r) {
    return { k: "move-shape", id: hits.moveGrip.id };
  }
  // 2. Корабли
  for (let i = hits.ships.length - 1; i >= 0; i--) {
    const sh = hits.ships[i];
    if (Math.hypot(sx - sh.x, sy - sh.y) <= sh.r) return { k: "ship", id: sh.id };
    if (sh.box && sx >= sh.box[0] && sx <= sh.box[2] && sy >= sh.box[1] && sy <= sh.box[3]) {
      return { k: "ship", id: sh.id };
    }
  }
  // 3. Звёздные системы и миры
  let bestSys = null, bestD = Infinity;
  for (const syRec of hits.systems) {
    const d = Math.hypot(sx - syRec.x, sy - syRec.y);
    if (d <= syRec.r && d < bestD) { bestD = d; bestSys = syRec; }
    else if (syRec.box && sx >= syRec.box[0] && sx <= syRec.box[2] && sy >= syRec.box[1] && sy <= syRec.box[3] && !bestSys) {
      bestSys = syRec;
    }
  }
  if (bestSys) return { k: bestSys.k || "system", id: bestSys.id };

  // 4. Картографические подписи
  for (let i = hits.labels.length - 1; i >= 0; i--) {
    const lb = hits.labels[i];
    if (hitArcLabel(sx, sy, lb)) return { k: "label", id: lb.id, onLabel: true, meta: lb };
  }
  // 5. Подписи зон и территорий
  for (let i = hits.zoneLabels.length - 1; i >= 0; i--) {
    const zl = hits.zoneLabels[i];
    if (hitArcLabel(sx, sy, zl)) return { k: "zone", id: zl.id, onLabel: true, meta: zl };
  }
  // 5b. Подписи субсекторов (в режиме правки/выбора можно хватать напрямую)
  for (let i = (hits.subLabels?.length || 0) - 1; i >= 0; i--) {
    const sl = hits.subLabels[i];
    if (hitArcLabel(sx, sy, sl)) return { k: "subsector", id: sl.id, onLabel: true, meta: sl };
  }
  // 6. Варп-маршруты
  let bestRt = null, bestRtD = 9.5;
  for (const rt of hits.routes) {
    const pts = rt.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = pointSegDist(sx, sy, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      if (d < bestRtD) { bestRtD = d; bestRt = rt; }
    }
  }
  if (bestRt) return { k: "route", id: bestRt.id };

  // 7. Полигоны (зоны -> субсекторы -> секторы)
  if (cam && A) {
    const ap = cam.screenToAtlas(sx, sy);
    const zones = A.zones;
    if (zones?.length) {
      for (let i = zones.length - 1; i >= 0; i--) {
        const z = zones[i];
        if ((isGM || !z?.gmOnly) && z.poly?.length >= 3 && inPoly(ap, z.poly)) return { k: "zone", id: z.id };
      }
    }
    const subs = A.subsectors;
    if (subs?.length) {
      for (let i = 0; i < subs.length; i++) {
        const sb = subs[i];
        if ((isGM || !sb?.gmOnly) && sb.poly?.length >= 3 && inPoly(ap, sb.poly)) return { k: "subsector", id: sb.id };
      }
    }
    const secs = A.sectors;
    if (secs?.length) {
      for (let i = 0; i < secs.length; i++) {
        const sc = secs[i];
        if ((isGM || !sc?.gmOnly) && sc.poly?.length >= 3 && inPoly(ap, sc.poly)) return { k: "sector", id: sc.id };
      }
    }
  }
  return null;
}
