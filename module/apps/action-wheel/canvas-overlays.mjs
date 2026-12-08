// module/apps/action-wheel/canvas-overlays.mjs
// PIXI-оверлеи Колеса действий: кольцо дальности движения и дуги обстрела корабля.

import { effectiveWeapon } from "../../constants/ship-quality.mjs";

let RING = null;
let ARCS = null;
let AIM_ARCS = null;
let _rangeTimer = null;
let _rangeBindTimer = null;
let _rangeOff = null;

export function showRange(token, meters, label, color = 0x74e8ff) {
  clearRange();
  if (!canvas?.ready || !token) return;
  const d = canvas.dimensions, px = meters / (d.distance || 1) * d.size;
  const g = new PIXI.Graphics();
  g.lineStyle(3, color, 0.9).beginFill(color, 0.07).drawCircle(0, 0, px + token.w / 2).endFill();
  g.position.set(token.center.x, token.center.y);
  const t = new PIXI.Text(`${label}: ${meters} м`, {
    fontFamily: "Bahnschrift, Arial", fontSize: Math.max(18, d.size * 0.28),
    fill: color, stroke: 0x000000, strokeThickness: 4
  });
  t.anchor.set(0.5, 1); t.position.set(0, -(px + token.w / 2) - 6); g.addChild(t);
  (canvas.controls || canvas.stage).addChild(g);
  RING = g;
  const off = () => { clearRange(); };
  _rangeOff = off;
  _rangeBindTimer = setTimeout(() => {
    _rangeBindTimer = null;
    if (RING === g) canvas?.stage?.once?.("pointerdown", off);
  }, 50);
  _rangeTimer = setTimeout(() => {
    _rangeTimer = null;
    clearRange();
  }, 12000);
}

export function clearRange() {
  if (_rangeBindTimer) { clearTimeout(_rangeBindTimer); _rangeBindTimer = null; }
  if (_rangeTimer) { clearTimeout(_rangeTimer); _rangeTimer = null; }
  if (_rangeOff) { canvas?.stage?.off?.("pointerdown", _rangeOff); _rangeOff = null; }
  if (RING) { RING.destroy({ children: true }); RING = null; }
}

const ARC_STYLE = {
  prow:   { color: 0xffbf52, label: "Нос" },
  dorsal: { color: 0xb07cff, label: "Надпалубное" },
  port:   { color: 0xff5a5a, label: "Левый борт" },
  star:   { color: 0x56d8ff, label: "Правый борт" },
  keel:   { color: 0x6dffb0, label: "Киль" }
};

export function shipArcAngles(actor, arcKey, wType = "") {
  const st = String(actor?.system?.shipType || "");
  const isEscort = st === "transport" || st === "raider" || st === "frigate";
  const prowWide = !isEscort && wType !== "nova" && (wType !== "torpedo" || st === "battleship");
  switch (arcKey) {
    case "prow":   return prowWide ? [-135, 135] : [-45, 45];
    case "port":   return [-135, -45];
    case "star":   return [45, 135];
    case "dorsal": return [-135, 135];
    case "keel":   return [-180, 180];
    default:       return null;
  }
}

function drawDashedArc(g, radius, a0, a1, color, width = 2, alpha = 0.7, dashPx = 14, gapPx = 10) {
  if (radius <= 0) return;
  const dashA = dashPx / radius, gapA = gapPx / radius, stepA = dashA + gapA;
  g.lineStyle(width, color, alpha);
  for (let a = a0; a < a1; a += stepA) {
    const end = Math.min(a1, a + dashA);
    g.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
    g.arc(0, 0, radius, a, end);
  }
}

function drawAnnularSector(g, rIn, rOut, a0, a1, fullCircle) {
  if (fullCircle) {
    g.drawCircle(0, 0, rOut);
    if (rIn > 0) g.beginHole().drawCircle(0, 0, rIn).endHole();
    return;
  }
  const ix0 = Math.cos(a0) * rIn, iy0 = Math.sin(a0) * rIn;
  const ox0 = Math.cos(a0) * rOut, oy0 = Math.sin(a0) * rOut;
  const ix1 = Math.cos(a1) * rIn, iy1 = Math.sin(a1) * rIn;
  g.moveTo(ix0, iy0);
  g.lineTo(ox0, oy0);
  g.arc(0, 0, rOut, a0, a1, false);
  g.lineTo(ix1, iy1);
  g.arc(0, 0, rIn, a1, a0, true);
  g.closePath();
}

function makeLabel(text, color, fontSize) {
  const t = new PIXI.Text(text, {
    fontFamily: "Bahnschrift, Arial", fontWeight: "700", fontSize,
    fill: color, stroke: 0x05070c, strokeThickness: 4, align: "center"
  });
  t.anchor.set(0.5);
  return t;
}

export function buildArcsContainer(token, items, focusItem = null) {
  if (!canvas?.ready || !token?.center) return null;
  const d = canvas.dimensions;
  const units = String(canvas.scene?.grid?.units || "").trim();
  const isVU = /пе|vu|void/i.test(units);
  const vuPx = isVU ? (d.size / (d.distance || 1)) : d.size;
  const hullR = Math.max(token.w, token.h) * 0.45;
  const rot = Number(token.document?.rotation) || 0;
  const rotRad = (rot - 90) * Math.PI / 180;
  const actor = token.actor;
  const fontSize = Math.max(14, Math.min(26, Math.round(d.size * 0.2)));

  const root = new PIXI.Container();
  root.position.set(token.center.x, token.center.y);
  root.eventMode = "none";

  const nose = new PIXI.Graphics();
  const nr = hullR + 10;
  nose.lineStyle(2, 0xe6c983, 0.85).beginFill(0xe6c983, 0.85);
  nose.moveTo(Math.cos(rotRad) * (nr + 12), Math.sin(rotRad) * (nr + 12));
  nose.lineTo(Math.cos(rotRad - 0.16) * nr, Math.sin(rotRad - 0.16) * nr);
  nose.lineTo(Math.cos(rotRad + 0.16) * nr, Math.sin(rotRad + 0.16) * nr);
  nose.closePath().endFill();
  root.addChild(nose);

  if (focusItem?.arc && ARC_STYLE[focusItem.arc]) {
    const style = ARC_STYLE[focusItem.arc];
    const bounds = shipArcAngles(actor, focusItem.arc, focusItem.wType || "");
    if (!bounds) { root.destroy({ children: true }); return null; }
    const [deg0, deg1] = bounds;
    const fullCircle = (deg1 - deg0) >= 360;
    const a0 = (rot + deg0 - 90) * Math.PI / 180;
    const a1 = (rot + deg1 - 90) * Math.PI / 180;
    const midA = fullCircle ? rotRad : (a0 + a1) / 2;
    const rng = Number(focusItem.range) || 0;
    const rStd = rng > 0 ? hullR + rng * vuPx : hullR + Math.max(token.w, token.h) * 2.2;
    const rShort = rng > 0 ? hullR + (rng / 2) * vuPx : hullR + (rStd - hullR) * 0.5;
    const rLong = rng > 0 ? hullR + (rng * 2) * vuPx : 0;

    const g = new PIXI.Graphics();
    if (rLong > rStd) {
      g.lineStyle(0).beginFill(style.color, 0.045);
      drawAnnularSector(g, rStd, rLong, a0, a1, fullCircle);
      g.endFill();
      drawDashedArc(g, rLong, a0, a1, style.color, 1.8, 0.55, 16, 12);
    }
    g.lineStyle(0).beginFill(style.color, 0.11);
    drawAnnularSector(g, rShort, rStd, a0, a1, fullCircle);
    g.endFill();
    g.lineStyle(0).beginFill(style.color, 0.19);
    drawAnnularSector(g, hullR, rShort, a0, a1, fullCircle);
    g.endFill();

    g.lineStyle(2.5, style.color, 0.95);
    if (fullCircle) {
      g.drawCircle(0, 0, rStd);
    } else {
      const outerR = rLong > rStd ? rLong : rStd;
      g.lineStyle(2.2, style.color, 0.85);
      g.moveTo(Math.cos(a0) * hullR, Math.sin(a0) * hullR);
      g.lineTo(Math.cos(a0) * outerR, Math.sin(a0) * outerR);
      g.moveTo(Math.cos(a1) * hullR, Math.sin(a1) * hullR);
      g.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      g.lineStyle(2.8, style.color, 0.98);
      g.moveTo(Math.cos(a0) * rStd, Math.sin(a0) * rStd);
      g.arc(0, 0, rStd, a0, a1, false);
      g.lineStyle(1.4, style.color, 0.55);
      g.moveTo(Math.cos(a0) * hullR, Math.sin(a0) * hullR);
      g.arc(0, 0, hullR, a0, a1, false);
    }
    drawDashedArc(g, rShort, a0, a1, 0x9dffc9, 1.8, 0.85, 10, 8);
    root.addChild(g);

    const unitNote = isVU ? "ПЕ" : "ПЕ*";
    if (rng > 0) {
      const tShort = makeLabel(`½ · ${rng / 2} ${unitNote} (+10)`, 0x9dffc9, Math.max(12, fontSize - 2));
      tShort.position.set(Math.cos(midA) * rShort, Math.sin(midA) * rShort);
      root.addChild(tShort);
      const tStd = makeLabel(`${style.label} · ${rng} ${unitNote} (0)`, style.color, fontSize);
      tStd.position.set(Math.cos(midA) * (rStd + 16), Math.sin(midA) * (rStd + 16));
      root.addChild(tStd);
      if (rLong > rStd) {
        const tLong = makeLabel(`макс. ${rng * 2} ${unitNote} (−10)`, 0xffb4a2, Math.max(12, fontSize - 2));
        tLong.position.set(Math.cos(midA) * (rLong + 16), Math.sin(midA) * (rLong + 16));
        root.addChild(tLong);
      }
    } else {
      const tStd = makeLabel(style.label, style.color, fontSize);
      tStd.position.set(Math.cos(midA) * (rStd - 20), Math.sin(midA) * (rStd - 20));
      root.addChild(tStd);
    }

    if (rng > 0 && canvas.tokens?.placeables) {
      const a = token.center;
      const tg = new PIXI.Graphics();
      root.addChild(tg);
      for (const other of canvas.tokens.placeables) {
        if (!other.visible || other === token || other.actor?.type !== "ship" || !other.center) continue;
        const b = other.center;
        const dx = b.x - a.x, dy = b.y - a.y;
        const pxDist = Math.hypot(dx, dy);
        const vuDist = Math.max(0, (pxDist - hullR) / vuPx);
        const bearing = Math.atan2(dx, -dy) * 180 / Math.PI;
        const rel = ((bearing - rot + 540) % 360) - 180;
        const inArc = fullCircle || (rel >= deg0 && rel <= deg1);
        if (!inArc || vuDist > rng * 2 + 0.25) continue;
        const mod = vuDist <= rng / 2 ? "+10" : vuDist <= rng ? "0" : "−10";
        const col = vuDist <= rng / 2 ? 0x6dffb0 : vuDist <= rng ? 0xffd25a : 0xff7a6b;
        const tr = Math.max(other.w, other.h) * 0.54;
        tg.lineStyle(2.5, col, 0.95).drawCircle(dx, dy, tr);
        const tag = makeLabel(`${Math.round(vuDist * 10) / 10} ПЕ · ${mod}`, col, Math.max(12, fontSize - 2));
        tag.position.set(dx, dy - tr - 12);
        root.addChild(tag);
      }
    }
    return root;
  }

  const byArc = new Map();
  for (const it of items) {
    if (!it.arc || !ARC_STYLE[it.arc] || it.off) continue;
    const key = it.arc;
    const e = byArc.get(key) || { n: 0, range: 0, wType: it.wType || "" };
    e.n++;
    e.range = Math.max(e.range, Number(it.range) || 0);
    byArc.set(key, e);
  }
  if (!byArc.size) { root.destroy({ children: true }); return null; }

  const order = ["keel", "dorsal", "port", "star", "prow"];
  for (const key of order) {
    const e = byArc.get(key); if (!e) continue;
    const style = ARC_STYLE[key];
    const bounds = shipArcAngles(actor, key, e.wType);
    if (!bounds) continue;
    const [deg0, deg1] = bounds;
    const fullCircle = (deg1 - deg0) >= 360;
    const a0 = (rot + deg0 - 90) * Math.PI / 180;
    const a1 = (rot + deg1 - 90) * Math.PI / 180;
    const midA = fullCircle ? rotRad + Math.PI : (a0 + a1) / 2;
    const R = e.range > 0 ? hullR + e.range * vuPx : hullR + Math.max(token.w, token.h) * (key === "keel" ? 1.3 : key === "dorsal" ? 1.55 : 1.8);

    const g = new PIXI.Graphics();
    g.lineStyle(2, style.color, 0.78).beginFill(style.color, 0.085);
    drawAnnularSector(g, hullR, R, a0, a1, fullCircle);
    g.endFill();
    root.addChild(g);

    const lr = Math.min(R - 18, Math.max(hullR + 36, R * 0.74));
    const lbl = `${style.label}${e.n > 1 ? ` ×${e.n}` : ""}${e.range ? ` · ${e.range} ПЕ` : ""}`;
    const t = makeLabel(lbl, style.color, fontSize);
    t.position.set(Math.cos(midA) * lr, Math.sin(midA) * lr);
    root.addChild(t);
  }
  return root;
}

export function clearArcs() {
  if (ARCS) { ARCS.destroy({ children: true }); ARCS = null; }
}

export function clearAimArcs() {
  if (AIM_ARCS) { AIM_ARCS.destroy({ children: true }); AIM_ARCS = null; }
}

export function syncArcsForState(wheelState, focusItem = null) {
  if (!wheelState) return clearArcs();
  const s = wheelState.sectors[wheelState.active];
  if (wheelState.actor.type !== "ship" || s?.key !== "fire") return clearArcs();
  clearArcs();
  const c = buildArcsContainer(wheelState.token, s.items, focusItem);
  if (c) { (canvas.controls || canvas.stage).addChild(c); ARCS = c; }
}

export function showShipWeaponArc(token, weaponItem) {
  clearAimArcs();
  if (!token || !weaponItem || !canvas?.ready) return () => {};
  const wp = effectiveWeapon(weaponItem.system);
  const itemDesc = {
    arc: weaponItem.system?.weapon?.arc || "",
    wType: wp.wType || "",
    range: Number(wp.range) || 0,
    label: weaponItem.name
  };
  const c = buildArcsContainer(token, [itemDesc], itemDesc);
  if (c) { (canvas.controls || canvas.stage).addChild(c); AIM_ARCS = c; }
  return () => { clearAimArcs(); };
}
