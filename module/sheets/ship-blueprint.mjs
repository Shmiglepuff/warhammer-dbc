// module/sheets/ship-blueprint.mjs
// ════════════════════════════════════════════════════════════════════════
//  «Верфь» листа корабля: модель сверху с маркерами узлов, гнёзда узлов
//  (корпус, обязательные, орудия по дугам с вместимостью корпуса, улучшения)
//  и инспектор выбранного узла / пустого гнезда (подбор из библиотеки —
//  заполняется после отрисовки, см. ship-sheet.mjs → _bpFillCandidates).
//  Координаты маркеров — доли картинки: y 0 = нос, 1 = корма.
// ════════════════════════════════════════════════════════════════════════
import { SHIP_MODELS } from "../constants/ship-models.mjs";
import { shipModelFor } from "../constants/ship-tokens.mjs";
import { effectiveWeapon, shipQualityMods, clampQuality, QUALITY_LABELS } from "../constants/ship-quality.mjs";
import { isShipNodeDown } from "../constants/ship.mjs";
import { SHIP_PROPERTIES } from "../constants/ship-properties.mjs";
import {
  COMPARTMENT_HAZARDS,
  normalizeCompartmentStatus,
  summarizeShipHazards,
  getCompartmentFixActions,
  readShipDamageLog
} from "./ship/damage-control.mjs";

// Координаты на тактическом чертеже (320×530): корпус по оси x=0.50,
// бортовые батареи и улучшения — по фланговым рельсам с выносными линиями.
const STAGE_W = 320;
const STAGE_H = 530;
const SPOT = {
  augur:         [0.50, 0.06],
  occulum:       [0.34, 0.21],
  astropath:     [0.66, 0.21],
  bridge:        [0.50, 0.26],
  voidShield:    [0.50, 0.42],
  gellar:        [0.50, 0.51],
  lifeSustainer: [0.50, 0.60],
  quarters:      [0.50, 0.69],
  hold:          [0.50, 0.78],
  warp:          [0.50, 0.87],
  drive:         [0.50, 0.94],
  supplemental:  [0.12, 0.20],
  other:         [0.12, 0.20]
};
const ARC_SPOT = { prow: [0.50, 0.14], dorsal: [0.50, 0.34], port: [0.13, 0.48], star: [0.87, 0.48], keel: [0.50, 0.74], "": [0.26, 0.34] };
export const ESSENTIAL = ["bridge", "augur", "voidShield", "gellar", "lifeSustainer", "quarters", "warp", "drive", "occulum", "astropath"];
const GI = { occulum: "third-eye", astropath: "radar-dish", drive: "rocket-thruster", warp: "vortex", gellar: "magic-shield", voidShield: "energy-shield", bridge: "watchtower",
  lifeSustainer: "lungs", quarters: "night-sleep", augur: "radar-dish", weapon: "crosshair", hold: "cargo-crate",
  history: "cog", supplemental: "spanner", other: "cog", hull: "space-shuttle" };
const WT_GI = { macrobattery: "bright-explosion", lance: "lightning-helix", nova: "sun", torpedo: "rocket", bay: "jet-fighter", other: "crosshair" };
const ARC_ABBR = { prow: "Н", dorsal: "НП", port: "ЛБ", star: "ПБ", keel: "К" };
const ARC_LABEL = { prow: "Нос", dorsal: "Надпалубная", port: "Левый борт", star: "Правый борт", keel: "Киль" };
export const BLUEPRINT_ICONS = GI;

const down = (s) => isShipNodeDown(s);
const propText = (p) => {
  const d = SHIP_PROPERTIES[p.key];
  if (!d) return "";
  const r1 = p.additive && Number(p.rating) > 0 ? `+${p.rating}` : (p.rating ?? 0);
  return d.label + (d.rating ? ` (${r1}${d.rating2 ? `/${p.rating2 ?? 0}` : ""})` : "");
};

/** Модель для схем: {key, src, w, h, label} или null. */
export function blueprintModel(actor) { return shipModelFor(actor); }

/**
 * Верфь: sel — выбранное {t:"node", id} | {t:"slot", kind, arc}.
 * arcs — context.shx.arcs (used/max по дугам).
 */
export function buildBlueprint(actor, KIND_LABELS, sel = null, arcs = {}) {
  const model = shipModelFor(actor);
  const itemsArr = Array.isArray(actor.items) ? actor.items : [...(actor.items?.values?.() ?? actor.items ?? [])];
  const comps = itemsArr.filter(i => i?.type === "component" && !i.system?.stored);
  const hull = comps.find(i => i.system.kind === "hull") || null;
  const node = (it, extra = {}) => {
    const status = normalizeCompartmentStatus(it.system);
    const hz = COMPARTMENT_HAZARDS[status] || COMPARTMENT_HAZARDS.intact;
    const fixActions = it.system.kind === "hull" ? [] : getCompartmentFixActions(status);
    return {
      id: it.id, name: it.name, kind: it.system.kind, kindLabel: KIND_LABELS[it.system.kind] || it.system.kind,
      gi: it.system.kind === "weapon" ? (WT_GI[it.system.weapon?.wType] || "crosshair") : (GI[it.system.kind] || "cog"),
      down: down(it.system), external: !!it.system.external, quality: it.system.quality || "common",
      status,
      hazardClass: hz.cssClass,
      hazardLabel: hz.label,
      hazardBadge: hz.badge,
      hazardIcon: hz.icon,
      hazardGi: hz.gi,
      hazardHint: hz.hint,
      hazardTestHint: hz.testHint,
      hasHazard: status !== "intact" && it.system.kind !== "hull",
      isDestroyed: status === "destroyed",
      fixActions,
      sel: sel?.t === "node" && sel.id === it.id, ...extra
    };
  };

  // ── маркеры на корпусе: симметричная ось + вертикальные борта + внешние рельсы ──
  const pins = [];
  let num = 0;
  const numOf = new Map();
  const order = [...ESSENTIAL, "weapon", "hold", "supplemental", "other", "history"];
  const sorted = comps.filter(i => i.system.kind !== "hull").sort((a, b) => order.indexOf(a.system.kind) - order.indexOf(b.system.kind));

  // Группируем по зонам заранее, чтобы симметрично расставлять пары/тройки без перекосов.
  const buckets = new Map();
  const extraItems = [];
  for (const it of sorted) {
    numOf.set(it.id, ++num);
    const k = it.system.kind;
    if (k === "weapon") {
      const rawArc = it.system.weapon?.arc || "";
      const arcKey = (it.system.weapon?.wType === "bay" || !ARC_ABBR[rawArc]) ? "" : rawArc;
      const bk = `w:${arcKey}`;
      if (!buckets.has(bk)) buckets.set(bk, []);
      buckets.get(bk).push(it);
    } else if (!SPOT[k] || k === "supplemental" || k === "other" || k === "history") {
      extraItems.push(it);
    } else {
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(it);
    }
  }

  const pushPin = (it, pos, anchor = null) => {
    const p = {
      ...node(it),
      n: numOf.get(it.id),
      x: +(pos[0] * 100).toFixed(1),
      y: +(pos[1] * 100).toFixed(1),
      anchor: anchor ? [+(anchor[0] * 100).toFixed(1), +(anchor[1] * 100).toFixed(1)] : null
    };
    pins.push(p);
  };

  // 1) Осевые узлы, носовые/надпалубные/килевые и бортовые батареи.
  for (const [bk, list] of buckets) {
    const count = list.length;
    if (bk === "w:port" || bk === "w:star") {
      const isPort = bk === "w:port";
      const x = isPort ? 0.13 : 0.87;
      const ax = isPort ? 0.40 : 0.60;
      const stepY = count >= 4 ? 0.088 : 0.105;
      const startY = 0.485 - ((count - 1) * stepY) / 2;
      list.forEach((it, idx) => {
        const y = Math.max(0.24, Math.min(0.76, startY + idx * stepY));
        pushPin(it, [x, y], [ax, y]);
      });
    } else if (bk === "w:") {
      list.forEach((it, idx) => {
        const isLeft = idx % 2 === 0;
        const row = Math.floor(idx / 2);
        const x = isLeft ? 0.25 : 0.75;
        const y = Math.min(0.84, 0.34 + row * 0.11);
        pushPin(it, [x, y], [isLeft ? 0.43 : 0.57, y]);
      });
    } else {
      const isW = bk.startsWith("w:");
      const base = isW ? (ARC_SPOT[bk.slice(2)] || ARC_SPOT[""]) : (SPOT[bk] || [0.50, 0.50]);
      const stepX = count === 2 ? 0.165 : (count === 3 ? 0.145 : 0.125);
      const startX = base[0] - ((count - 1) * stepX) / 2;
      list.forEach((it, idx) => {
        const x = Math.max(0.22, Math.min(0.78, startX + idx * stepX));
        pushPin(it, [x, base[1]], null);
      });
    }
  }

  // 2) Улучшения / доп. отсеки — ровные фланговые рельсы (обходят занятые бортовые батареи).
  if (extraItems.length) {
    const hasPortGuns = (buckets.get("w:port")?.length || 0) > 0;
    const hasStarGuns = (buckets.get("w:star")?.length || 0) > 0;
    const leftYs = hasPortGuns ? [0.14, 0.26, 0.67, 0.78, 0.89] : [0.16, 0.28, 0.42, 0.56, 0.70, 0.84];
    const rightYs = hasStarGuns ? [0.14, 0.26, 0.67, 0.78, 0.89] : [0.16, 0.28, 0.42, 0.56, 0.70, 0.84];
    const railSlots = [];
    const maxSlots = Math.max(leftYs.length, rightYs.length);
    for (let i = 0; i < maxSlots; i++) {
      if (i < leftYs.length) railSlots.push([0.12, leftYs[i], 0.43]);
      if (i < rightYs.length) railSlots.push([0.88, rightYs[i], 0.57]);
    }
    extraItems.forEach((it, idx) => {
      const slot = railSlots[idx];
      if (slot) {
        const [x, y, ax] = slot;
        const ay = Math.max(0.16, Math.min(0.86, y));
        pushPin(it, [x, y], [ax, ay]);
      } else {
        const overflow = idx - railSlots.length;
        const isLeft = overflow % 2 === 0;
        const y = Math.min(0.92, 0.20 + Math.floor(overflow / 2) * 0.11);
        pushPin(it, [isLeft ? 0.26 : 0.74, y], [isLeft ? 0.44 : 0.56, y]);
      }
    });
  }

  const withN = (it, extra) => ({ ...node(it, extra), n: numOf.get(it.id) });

  // ── гнёзда ──
  const essential = ESSENTIAL.map(k => {
    const list = comps.filter(i => i.system.kind === k).map(i => withN(i));
    return { kind: k, label: KIND_LABELS[k] || k, gi: GI[k], items: list,
      empty: !list.length, sel: sel?.t === "slot" && sel.kind === k && !sel.arc };
  });
  const weapons = ["prow", "dorsal", "port", "star", "keel"].map(arc => {
    const a = arcs[arc] || {}, max = Number(a.max) || 0;
    const list = comps.filter(i => i.system.kind === "weapon" && i.system.weapon?.arc === arc && i.system.weapon?.wType !== "bay").map(i => withN(i));
    const free = Math.max(0, max - list.length);
    return { arc, abbr: ARC_ABBR[arc], label: ARC_LABEL[arc], max, items: list, free: Array.from({ length: free }, () => ({})),
      over: list.length > max, show: max > 0 || list.length > 0, sel: sel?.t === "slot" && sel.arc === arc };
  }).filter(g => g.show);
  const looseGuns = comps
    .filter(i => i.system.kind === "weapon" && i.system.weapon?.wType !== "bay" && !ARC_ABBR[i.system.weapon?.arc])
    .map(i => withN(i, { looseLabel: "без позиции", isLooseGun: true }));
  const looseBays = comps
    .filter(i => i.system.kind === "weapon" && i.system.weapon?.wType === "bay")
    .map(i => withN(i, {
      looseLabel: ARC_ABBR[i.system.weapon?.arc] ? `ангар · ${ARC_ABBR[i.system.weapon.arc]}` : "ангар",
      isLooseGun: false
    }));
  const loose = [...looseGuns, ...looseBays];
  const extras = comps.filter(i => ["supplemental", "hold", "other", "history"].includes(i.system.kind)).map(i => withN(i));

  // ── инспектор ──
  let insp = null;
  if (sel?.t === "node") {
    const it = typeof actor.items?.get === "function" ? actor.items.get(sel.id) : itemsArr.find(i => i?.id === sel.id);
    if (it) {
      const s = it.system, qm = shipQualityMods(s), isW = s.kind === "weapon", w = isW ? effectiveWeapon(s) : null;
      const pw = clampQuality(s.power, qm.power);
      const spc = clampQuality(s.space, qm.space);
      const nData = withN(it);
      insp = {
        t: "node", ...nData, img: it.img, isHull: s.kind === "hull", isWeapon: isW,
        qualityLabel: QUALITY_LABELS[s.quality || "common"] || "Common",
        power: pw, powerMode: pw > 0 ? "потребляет" : pw < 0 ? "вырабатывает" : "—",
        space: spc, sp: (Number(s.sp) || 0) + (qm.sp || 0),
        status: nData.status, damaged: isShipNodeDown(s), essentialKind: ESSENTIAL.includes(s.kind),
        props: (s.shipProps || []).map(propText).filter(Boolean), aspects: s.aspects || "",
        weapon: w ? { wType: w.wType, s: w.strength ?? 0, dmg: w.damage || "—", crit: w.crit ?? 0, rng: w.range ?? 0, arc: s.weapon?.arc || "" } : null,
        arcs: Object.entries(ARC_ABBR).map(([k, ab]) => ({ key: k, abbr: ab, label: ARC_LABEL[k], on: s.weapon?.arc === k })),
        hull: s.kind === "hull" ? { space: s.hull?.spaceMax ?? 0, power: s.hull?.powerGen ?? 0, hi: s.hull?.hullIntegrity ?? 0, turn: s.hull?.turnArc || "—", wc: s.hull?.weaponCapacity || "—" } : null,
        replaceKind: s.kind, replaceArc: isW ? (s.weapon?.arc || "") : ""
      };
    }
  } else if (sel?.t === "slot") {
    const kind = sel.kind || "weapon";
    insp = { t: "slot", kind, arc: sel.arc || "", gi: GI[kind] || "cog",
      label: sel.arc ? `Орудие · ${ARC_LABEL[sel.arc]}` : (KIND_LABELS[kind] || kind) };
  }

  const emptyPins = essential.filter(e => e.empty).map(e => ({ kind: e.kind, label: e.label, gi: e.gi, x: +(SPOT[e.kind][0] * 100).toFixed(1), y: +(SPOT[e.kind][1] * 100).toFixed(1), sel: e.sel }));
  spreadPins([...pins, ...emptyPins]);

  // Выносные линии для фланговых узлов (бортовые батареи и улучшения) — в координатах 320×530 с чистым 45° изломом.
  const leaders = [];
  for (const p of pins) {
    if (!p.anchor) continue;
    const x1 = +(p.x / 100 * STAGE_W).toFixed(1);
    const y1 = +(p.y / 100 * STAGE_H).toFixed(1);
    const ax = +(p.anchor[0] / 100 * STAGE_W).toFixed(1);
    const ay = +(p.anchor[1] / 100 * STAGE_H).toFixed(1);
    if (Math.hypot(ax - x1, ay - y1) < 18) continue;
    const isLeft = x1 < STAGE_W / 2;
    const dy = ay - y1;
    const bend = Math.min(Math.abs(ax - x1) * 0.45, Math.abs(dy));
    const elbowX = +(isLeft ? ax - Math.max(10, bend) : ax + Math.max(10, bend)).toFixed(1);
    leaders.push({
      id: p.id,
      kind: p.kind,
      sel: p.sel,
      down: p.down,
      hazardClass: p.hazardClass,
      points: `${x1},${y1} ${elbowX},${y1} ${ax},${ay}`,
      ax,
      ay
    });
  }

  const hazards = summarizeShipHazards(actor);
  const recentDamageLog = readShipDamageLog(actor);

  return {
    model, hasModel: !!model, aspect: model ? `${model.w} / ${model.h}` : "1 / 3",
    hull: hull ? withN(hull, { sel: sel?.t === "node" && sel.id === hull.id }) : null,
    pins, leaders, essential, weapons, loose, looseGuns, looseBays, looseGunsCount: looseGuns.length, extras, insp, emptyPins,
    hazards, recentDamageLog,
    models: Object.entries(SHIP_MODELS).filter(([, m]) => m.cls !== "craft").map(([k, m]) => ({ key: k, label: m.label, faction: m.faction })),
    modelGroups: (() => {
      const FAC = { nightlords: "Повелители Ночи (VIII легион)", imperial: "Имперский флот", mechanicus: "Адептус Механикус", astartes: "Адептус Астартес", chaos: "Хаос",
        khorne: "Хаос — Кхорн", nurgle: "Хаос — Нургл", slaanesh: "Хаос — Слаанеш", tzeentch: "Хаос — Тзинч",
        aeldari: "Аэльдари", drukhari: "Друкхари", necron: "Некроны", ork: "Орки", tau: "Тау", tyranid: "Тираниды" };
      const g = new Map();
      for (const [k, m] of Object.entries(SHIP_MODELS)) {
        if (m.cls === "craft") continue;
        const f = FAC[m.faction] || m.faction;
        if (!g.has(f)) g.set(f, []);
        g.get(f).push({ key: k, label: m.label + (m.src.includes("/bfg/") ? " ·А2" : "") });
      }
      return [...g].map(([label, list]) => ({ label, list: list.sort((a, b) => a.label.localeCompare(b.label, "ru")) }));
    })()
  };
}

/** Картинка модели в координатах SVG схемы «Мостика» (viewBox −50 −20 220 290, корпус по оси x=60). */
/**
 * Разводит маркеры, чтобы узлы и их индексы никогда не наслаивались:
 * итеративное отталкивание в координатах тактической камеры (320×530),
 * минимальная дистанция 40 px при размере узла 30 px.
 */
function spreadPins(list) {
  if (list.length < 2) return;
  const W = STAGE_W, H = STAGE_H, D = 40, PAD_X = 22, PAD_Y = 20;
  const P = list.map(p => ({ p, x: (p.x / 100) * W, y: (p.y / 100) * H, ax: (p.x / 100) * W, ay: (p.y / 100) * H }));
  for (let it = 0; it < 120; it++) {
    let moved = false;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const a = P[i], b = P[j];
      let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= D) continue;
      if (d < 0.01) { dx = (j % 2 ? 1 : -1); dy = 0.3; d = Math.hypot(dx, dy); }
      const push = (D - d) / 2 + 0.5, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push; moved = true;
    }
    for (const q of P) {
      q.x += (q.ax - q.x) * 0.06; q.y += (q.ay - q.y) * 0.06;
      q.x = Math.min(W - PAD_X, Math.max(PAD_X, q.x));
      q.y = Math.min(H - PAD_Y, Math.max(PAD_Y, q.y));
    }
    if (!moved && it > 4) break;
  }
  for (const q of P) { q.p.x = +((q.x / W) * 100).toFixed(1); q.p.y = +((q.y / H) * 100).toFixed(1); }
}

export function schemImage(model) {
  if (!model) return null;
  const H = 236, W = Math.min(150, H * model.w / model.h);
  const h = W < H * model.w / model.h ? W * model.h / model.w : H;
  return { src: model.src, x: +(60 - W / 2).toFixed(1), y: +(125 - h / 2).toFixed(1), w: +W.toFixed(1), h: +h.toFixed(1) };
}
