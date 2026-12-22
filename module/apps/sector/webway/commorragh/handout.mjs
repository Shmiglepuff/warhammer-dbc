// A handout is an independent flat chart. Never capture the GM interface or its labels.
import { projectCampaign } from "./fields.mjs";

const TAU = Math.PI * 2;
const brass = "#d4b377", ash = "#e5d7bd", iron = "#101316", wine = "#c16663";
const paints = {
  webway:    ["#81b5ad", "Паутина", []],
  skybridge: ["#c2c8ce", "Виадук", []],
  chainbridge: [brass, "Цепной мост", [4, 6]],
  raid_route: ["#d68678", "Налёт", [24, 7, 3, 7]]
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function line(c, points, ink, width = 1) {
  c.beginPath();
  points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.strokeStyle = ink;
  c.lineWidth = width;
  c.stroke();
}

function ring(c, r, color, width = 1, fill = "") {
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function words(c, text, x, y, color, size, max, align = "center", family = "Georgia") {
  c.fillStyle = color;
  c.font = size + "px " + family;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillText(text, x, y, max);
}

// Solar seal, divided inspection scales, engraved ruling and a small plate mark.
function plate(c, w, h, subtitle, count) {
  let n = 83;
  const rand = () => ((n = Math.imul(n, 1664525) + 1013904223 >>> 0) / 4294967296);
  const gradient = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * .67);
  gradient.addColorStop(0, "#1c2528");
  gradient.addColorStop(.71, "#10171b");
  gradient.addColorStop(1, "#080a0b");
  c.fillStyle = gradient;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h / 24; i++) {
    c.fillStyle = rand() > .5 ? "#afa78912" : "#0401032e";
    c.fillRect(rand() * w, rand() * h, rand() * 3, 1);
  }
  for (let x = w / 2 % 95 + 95; x < w - 80; x += 95) {
    line(c, [[x, 178], [x, h - 144]], "#c1b99412");
    for (let y = 273; y < h - 153; y += 95) {
      line(c, [[x - 3, y], [x + 3, y]], "#d2c19c44");
    }
  }
  for (let y = 273; y < h - 150; y += 95) line(c, [[52, y], [w - 52, y]], "#c1b99410");
  c.save();
  c.translate(w * .5, h * .5);
  for (let j = 0; j < 5; j++) ring(c, h * [.196, .305, .31, .362, .365][j], "#d4b37722");
  for (let j = 0; j < 180; j++) {
    c.rotate(TAU / 180);
    line(c, [[h * .31, 0], [h * .31 + (j % 5 ? 7 : 20), 0]], "#caa4783b");
  }
  c.restore();

  for (const [inset, stroke] of [[22, "#91794d"], [29, "#66543d"], [47, "#947349"], [51, "#403732"]]) {
    c.strokeStyle = stroke;
    c.lineWidth = inset === 47 ? 2 : 1;
    c.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  }
  for (let x = 70; x < w - 69; x += 14) {
    for (const [y, d] of [[31, 1], [h - 31, -1]]) line(c, [[x, y], [x, y + (x % 70 ? 6 : 14) * d]], "#947c54");
  }
  for (let y = 70; y < h - 69; y += 14) {
    for (const [x, d] of [[31, 1], [w - 31, -1]]) line(c, [[x, y], [x + (y % 70 ? 6 : 14) * d, y]], "#947c54");
  }
  for (const x of [47, w - 47]) for (const y of [47, h - 47]) {
    c.save(); c.translate(x, y); c.rotate(Math.PI / 4);
    c.fillStyle = "#392427"; c.fillRect(-13, -13, 26, 26);
    c.strokeStyle = brass; c.strokeRect(-13, -13, 26, 26);
    ring(c, 5, brass, 1, iron);
    c.restore();
  }
  for (const y of [177, h - 144]) {
    line(c, [[50, y], [w - 50, y]], "#967249", 2);
    line(c, [[50, y + 6], [w - 50, y + 6]], "#685338");
  }
  c.save();
  c.translate(138, 113);
  for (let i = 0; i < 80; i++) {
    c.rotate(TAU / 80);
    line(c, [[29, 0], [34 + rand() * 12 + (i % 5 === 0 ? 11 : 0), 0]], i % 2 ? brass : wine, 1.5);
  }
  ring(c, 30, "#bf855d", 3, "#201415");
  ring(c, 23, "#864036");
  line(c, [[-12,-10],[0,17],[12,-10],[0,2],[-12,-10]], brass, 2);
  line(c, [[0,-24],[0,24]], brass);
  c.restore();
  words(c, "К О М М О Р Р А", 219, 108, ash, 53, 530, "left");
  words(c, subtitle, w / 2 + 23, 114, brass, 33, w - 1410);
  words(c, "А Т Л А С   П А У Т И Н Ы", w - 89, 92, ash, 21, 380, "right");
  words(c, count, w - 89, 133, brass, 20, 380, "right", "Segoe UI");
}

function icon(c, x, y, type) {
  c.save();
  c.translate(x, y);
  ring(c, 32, "#101415", 3, "#0b1115");
  ring(c, 29, "#92734f", 1.5);
  ring(c, 25, "#5d4c37");
  const glyph = points => line(c, points, brass, 2.4);
  if (type === "ilmaea_sun") {
    ring(c, 9, wine, 2, "#321918");
    for (let i = 0; i < 16; i++) {
      c.rotate(TAU / 16);
      glyph([[11,0], [i % 2 ? 15 : 19, 0]]);
    }
  } else if (/gate|chasm|rift/.test(type)) {
    ring(c, 12, ash, 1.8);
    ring(c, 8, "#af5449");
    glyph([[-16, 11], [-19, -4], [-11, -16]]);
    glyph([[16, 11], [19, -4], [11, -16]]);
  } else if (/starport|hangar|island/.test(type)) {
    glyph([[0, -17],[0, 15],[-16, 3],[-11, 12],[0, 15],[11, 12],[16, 3],[0, 15]]);
    glyph([[-12,-7],[12,-7]]);
    ring(c, 4, brass);
  } else if (/arena|crucibael|opera|coliseum/.test(type)) {
    glyph([[-17,-15],[0,13],[15,17],[13,10],[4,12]]);
    glyph([[17,-15],[0,13],[-15,17],[-13,10],[-4,12]]);
    glyph([[-14,-3],[-5,-10]]);
    glyph([[14,-3],[5,-10]]);
  } else {
    glyph([[-16,13],[-12,-8],[-7,8],[0,-19],[7,8],[12,-8],[16,13],[-16,13]]);
    glyph([[0,-5],[0,11]]);
  }
  c.restore();
}

function marker(c, x, y, angle, closed, oneway, tint) {
  c.save();
  c.translate(x, y);
  if (closed) {
    ring(c, 12, wine, 2, iron);
    line(c, [[-6,-6],[6,6]], wine, 3);
    line(c, [[-6,6],[6,-6]], wine, 3);
  } else if (oneway) {
    c.rotate(angle);
    c.beginPath();
    c.moveTo(16, 0); c.lineTo(-11, -10); c.lineTo(-7, 0); c.lineTo(-11, 10);
    c.closePath();
    c.strokeStyle = iron; c.lineWidth = 5; c.stroke();
    c.fillStyle = tint; c.fill();
  }
  c.restore();
}

function strokeRoad(c, points, type, closed) {
  const [ink, , dash] = paints[type] ?? paints.skybridge;
  c.save();
  line(c, points, "#090f13", 8);
  c.setLineDash(closed ? [9, 8] : dash);
  line(c, points, closed ? "#97605c" : ink, type === "webway" ? 6 : 3.4);
  if (type === "webway" && !closed) line(c, points, iron, 2.25);
  c.restore();
  return ink;
}

function legend(c, w, h) {
  const y = h - 95;
  const keys = [...Object.keys(paints), "arrow", "barrier"];
  keys.forEach((type, i) => {
    const x = 103 + (w - 167) / keys.length * i;
    const hint = paints[type]?.[1] || (i === 4 ? "Односторонний" : "Закрыт");
    strokeRoad(c, [[x, y],[x + 64, y]], type, i === 5);
    marker(c, x + 32, y, 0, i === 5, i === 4, ash);
    words(c, hint, x + 85, y, ash, 24, 234, "left", "Segoe UI");
  });
}

function position(nodes, w, h) {
  const spots = nodes.map(n => ({ n, x: n.x, y: n.z - n.y * .28 }));
  for (const [k, lo, hi] of [["x", 231, w - 231], ["y", 267, h - 266]]) {
    const min = Math.min(...spots.map(p => p[k])), max = Math.max(...spots.map(p => p[k]));
    const spread = spots.length < 4 ? .58 : 1;
    for (const p of spots) {
      const offset = min === max ? 0 : (p[k] - min) / (max - min) - .5;
      p[k] = (lo + hi) / 2 + offset * (hi - lo) * spread;
    }
  }
  // Tiny displacement in the printed layout only, useful for vertical stacks.
  for (let t = 0; t < 40; t++) {
    let moved = false;
    for (let i = 0; i < spots.length; i++) for (let j = 0; j < i; j++) {
      const a = spots[i], b = spots[j];
      const dx = (a.x - b.x) / 265, dy = (a.y - b.y) / 159;
      const r = Math.hypot(dx, dy);
      if (r >= 1) continue;
      const angle = r < .001 ? i * 2.4 : Math.atan2(dy, dx);
      for (const [p, dir] of [[a,1],[b,-1]]) {
        p.x = clamp(p.x + Math.cos(angle) * (1 - r) * dir * 130, 176, w - 176);
        p.y = clamp(p.y + Math.sin(angle) * (1 - r) * dir * 78, 250, h - 236);
      }
      moved = true;
    }
    if (!moved) break;
  }
  return new Map(spots.map(p => [p.n.id, p]));
}

function connections(c, links, positions) {
  const samples = [], marks = [], pairs = new Map();
  for (const l of links) {
    const a = positions.get(l.fromId), b = positions.get(l.toId);
    if (!a || !b) continue;
    const key = [a.n.id, b.n.id].sort().join("/");
    const count = pairs.get(key) || 0;
    pairs.set(key, count + 1);
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const direction = l.fromId < l.toId ? 1 : -1;
    const bend = direction * (count % 2 ? -1 : 1) * (count ? 25 + count * 20 : 13);
    const points = [];
    for (let i = 0; i <= 30; i++) {
      const t = i / 30, k = Math.sin(t * Math.PI) * bend;
      const x = a.x + t * (b.x - a.x) - Math.sin(angle) * k;
      const y = a.y + t * (b.y - a.y) + Math.cos(angle) * k;
      points.push([x, y]);
      if (i % 2 === 0) samples.push([x, y]);
    }
    const ink = strokeRoad(c, points, l.type, l.closed);
    if (l.closed || l.oneway) marks.push([...points[15], angle, l.closed, l.oneway, ink]);
  }
  marks.forEach(m => marker(c, ...m));
  return { samples, marks };
}

function labels(c, positions, paths, width, height) {
  const boxes = [];
  c.font = "26px Georgia";
  const places = [...positions.values()].map(({ n, x, y }) => ({
    x, y, text: n.name, width: Math.min(344, Math.ceil(c.measureText(n.name).width) + 28)
  })).sort((a,b) => b.width - a.width);
  for (const p of places) {
    const r = p.width / 2;
    let best;
    const options = [[0, 61],[0,-61],[r + 43,0],[-r - 43,0],[r + 31,42],[-r - 31,42],[r + 31,-42],[-r - 31,-42]];
    for (let i = 0; i < 30; i++) {
      const [dx, dy] = options[i] || [Math.cos(i * 2.4) * 210, Math.sin(i * 2.4) * 156];
      const x = clamp(p.x + dx, 67 + r, width - 67 - r), y = clamp(p.y + dy, 212, height - 177);
      let cost = i * 2;
      if (boxes.some(b => Math.abs(x - b.x) < r + b.r + 10 && Math.abs(y - b.y) < 52)) cost += 50000;
      if (places.some(q => Math.abs(x - q.x) < r + 29 && Math.abs(y - q.y) < 54)) cost += 20000;
      if (paths.marks.some(([a,b]) => Math.abs(x - a) < r + 16 && Math.abs(y - b) < 38)) cost += 1000;
      if (!best || cost < best.cost) {
        for (const [a,b] of paths.samples) if (Math.abs(x - a) < r && Math.abs(y - b) < 20) cost += 2;
        if (!best || cost < best.cost) best = { x, y, r, cost, p };
      }
      if (!cost) break;
    }
    boxes.push(best);
  }
  for (const {x, y, p} of boxes) line(c, [[x,y],[p.x,p.y]], "#ae8a55", 1.25);
  for (const {x, y, r, p} of boxes) {
    c.fillStyle = "#111719";
    c.fillRect(x - r, y - 20, r * 2, 40);
    c.strokeStyle = "#705c43";
    c.lineWidth = 1;
    c.strokeRect(x - r, y - 20, r * 2, 40);
    words(c, p.text, x, y, ash, 26, 2 * r - 18);
  }
}

/** Current role, inspector, camera and the GM's annotations never enter the export. */
export function renderHandout(data, { realm = "", userId = "" } = {}) {
  const visible = projectCampaign(data, { userId });
  const nodes = visible.nodes.filter(n => !realm || n.realm === realm);
  if (!nodes.length) throw new Error("На выбранном плане нет открытых мест.");
  const factor = clamp(Math.sqrt(nodes.length / 30), 1, 2.25);
  const w = Math.round(2240 * factor), h = Math.round(1480 * factor);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Браузер не смог открыть холст.");
  const positions = position(nodes, w, h);
  const links = visible.links.filter(l => positions.has(l.fromId) && positions.has(l.toId));
  plate(ctx, w, h, realm || "Известные владения", "Мест " + nodes.length + "    /    Переходов " + links.length);
  const paths = connections(ctx, links, positions);
  labels(ctx, positions, paths, w, h);
  for (const {n, x, y} of positions.values()) icon(ctx, x, y, n.archetype);
  legend(ctx, w, h);
  return canvas;
}

export async function exportHandout(data, options = {}) {
  const canvas = renderHandout(data, options);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Браузер не смог сохранить изображение.");
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url;
  a.download = "Commorragh-players.png";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return blob;
}
