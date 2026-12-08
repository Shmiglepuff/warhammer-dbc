// ════════════════════════════════════════════════════════════════════════
//  КАРТОГРАФ СЕКТОРА — рендер SVG-карты, слоя системы, хрома и камеры.
// ════════════════════════════════════════════════════════════════════════

import { STAR_CLASSES } from "../../constants/star-system.mjs";
import { systemLayerHTML, systemBackdrop } from "../sector-system.mjs";
import { fleetList, planCourse } from "../sector-fleet.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  NS, W, H, EL_ID, STAR_COLOR, ZONE_KINDS, ROUTE_KINDS, TOOLS,
  D, RT, CB, editing, atlasRaw, plural, findShape,
  atlasSize, fitViewRect, maxZoomW, mergedProtectorateAtlas
} from "./state-storage.mjs";
import { ptsAttr, dist, smoothPath, placeArea, inPoly, rng } from "./geometry.mjs";
import { getProtEng } from "./protectorate-tab.mjs";

// Фон карты — туманность (tools/gen-sector-art.py); абсолютный путь — от корня Foundry.
const SECTOR_BG = globalThis.foundry?.utils?.getRoute?.("systems/warhammer-dbc/assets/sector/bg-sector.webp")
  ?? "/systems/warhammer-dbc/assets/sector/bg-sector.webp";

// Детерминированное звёздное поле дальнего космоса + гравированная астролябия (кэш до 8 размеров).
const _starCache = new Map();
const _astroCache = new Map();

function putCache(map, key, val) {
  if (map.size >= 8) map.delete(map.keys().next().value);
  map.set(key, val);
  return val;
}

function starfieldSvg(w, h) {
  const key = `${w}x${h}`;
  const hit = _starCache.get(key);
  if (hit !== undefined) return hit;
  const r = rng(40042), out = [];
  const tints = ["#fff7e2", "#e8eefc", "#f3d5a5", "#c8d9f2", "#e6c3b0"];
  const count = Math.max(120, Math.min(520, Math.round(165 * (w * h) / (W * H))));
  const mx = Math.round(w * 0.11), my = Math.round(h * 0.13);
  for (let i = 0; i < count; i++) {
    const x = Math.round(-mx + r() * (w + mx * 2));
    const y = Math.round(-my + r() * (h + my * 2));
    const rad = (0.55 + Math.pow(r(), 2.4) * 1.45).toFixed(2);
    const op = (0.14 + r() * 0.44).toFixed(2);
    const fill = tints[Math.floor(r() * tints.length)];
    out.push(`<circle cx="${x}" cy="${y}" r="${rad}" fill="${fill}" opacity="${op}"/>`);
  }
  return putCache(_starCache, key, out.join(""));
}

function astrolabeSvg(w, h) {
  const key = `${w}x${h}`;
  const hit = _astroCache.get(key);
  if (hit !== undefined) return hit;
  const cx = Math.round(w * 0.495), cy = Math.round(h * 0.492), parts = [];
  const rMax = 0.48 * Math.max(w, h);
  const rMin = rMax * 0.25;
  // Концентрические дальномерные дуги имперской астролябии
  for (const [rad, cls] of [
    [rMin, "ring"], [rMax * 0.49, "ring dash"], [rMax * 0.74, "ring"], [rMax, "ring dash"]
  ]) {
    parts.push(`<circle class="${cls}" cx="${cx}" cy="${cy}" r="${rad.toFixed(1)}"/>`);
  }
  // Тонкие лучи пеленгации (каждые 30° от центра проекции)
  const rOuter = rMax * 1.02;
  for (let a = 0; a < 360; a += 30) {
    const rad = a * Math.PI / 180;
    const x1 = (cx + Math.cos(rad) * rMin).toFixed(1), y1 = (cy + Math.sin(rad) * rMin).toFixed(1);
    const x2 = (cx + Math.cos(rad) * rOuter).toFixed(1), y2 = (cy + Math.sin(rad) * rOuter).toFixed(1);
    parts.push(`<line class="ray" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
  }
  // Гравированные перекрестия на узлах координатной сетки
  for (let x = 200; x < w; x += 200) {
    for (let y = 200; y < h; y += 200) {
      parts.push(`<path class="tick" d="M${x - 7} ${y}H${x + 7}M${x} ${y - 7}V${y + 7}"/>`);
    }
  }
  // Угловые визирные скобы картографической рамки
  const br = Math.round(Math.max(26, Math.min(48, Math.min(w, h) * 0.022)));
  parts.push(`<path class="corner" d="M0 ${br}V0H${br}M${w - br} 0H${w}V${br}M${w} ${h - br}V${h}H${w - br}M${br} ${h}H0V${h - br}"/>`);
  return putCache(_astroCache, key, parts.join(""));
}

function colLabel(i) {
  let n = i, s = "";
  do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return s;
}

// Класс звезды → множитель размера и «яркая ли» (лучи-дифракция).
const STAR_SCALE = {
  blueGiant: 1.35, redGiant: 1.35, supergiant: 1.45, whiteStar: 1.1, yellowDwarf: 1, orangeDwarf: 0.95, redDwarf: 0.82,
  whiteDwarf: 0.7, neutronStar: 0.65, pulsar: 0.7, blackHole: 1, flareStar: 0.9, protostar: 1.15, variable: 1
};
const STAR_BRIGHT = new Set(["blueGiant", "supergiant", "whiteStar", "pulsar", "neutronStar", "redGiant"]);

// ════════════════════════════════════════════════════════════════════════
//  Камера карты и слоя системы
// ════════════════════════════════════════════════════════════════════════
/** Реальный масштаб карты (единиц viewBox на пиксель экрана) с учётом xMidYMid meet. */
export function svgScale(svg, v = D.view) {
  const cw = svg?.clientWidth || 1000, ch = svg?.clientHeight || 600;
  return Math.max(v.w / cw, v.h / ch);
}

export function svgPoint(svg, ev) {
  const ctm = svg?.getScreenCTM?.();
  if (!ctm) { const { w, h } = atlasSize(atlasRaw()); return [w / 2, h / 2]; }
  const pt = svg.createSVGPoint();
  pt.x = ev.clientX; pt.y = ev.clientY;
  const p = pt.matrixTransform(ctm.inverse());
  return [p.x, p.y];
}

export function setView(v, rerender = true) {
  const rawA = atlasRaw();
  const { w: cw, h: ch } = atlasSize(rawA);
  const w = Math.max(220, Math.min(maxZoomW(rawA), v.w)), h = w * (ch / cw);
  const padX = Math.max(240, w * 0.3), padY = Math.max(180, h * 0.3);
  const x = Math.max(-padX, Math.min(cw + padX - w, v.x));
  const y = Math.max(-padY, Math.min(ch + padY - h, v.y));
  D.view = { x, y, w, h };
  const svg = document.querySelector(`#${EL_ID} .sx-map`);
  svg?.setAttribute("viewBox", `${D.view.x} ${D.view.y} ${D.view.w} ${D.view.h}`);
  if (rerender) scheduleMap();
}

export function centerOn(p, w) {
  const { w: cw, h: ch } = atlasSize(atlasRaw());
  const ww = w ?? Math.min(D.view.w, Math.max(800, cw * 0.4));
  setView({ x: p[0] - ww / 2, y: p[1] - ww * (ch / cw) / 2, w: ww });
}

export function animateView(to, ms = 320) {
  return new Promise(res => {
    cancelAnimationFrame(RT.anim);
    const from = { ...D.view }, t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 3);
      setView({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w + (to.w - from.w) * e }, false);
      if (t < 1) RT.anim = requestAnimationFrame(step); else { RT.anim = null; res(); }
    };
    RT.anim = requestAnimationFrame(step);
  });
}

/** Только карта (масштаб/сдвиг) — подписи пересчитываются под новый масштаб. */
export function scheduleMap() {
  clearTimeout(RT.mapT);
  RT.mapT = setTimeout(() => {
    const el = document.getElementById(EL_ID);
    if (el && RT.ctx && D.open && D.tab === "map" && D.layer === "sector") renderMap(el, RT.ctx);
  }, 90);
}

let _enterSeq = 0;
export async function enterSystem(id, { animate = true } = {}) {
  const rawA = atlasRaw();
  const a = game.actors.get(id), p = rawA?.pos?.[id];
  if (!a || (!game.user.isGM && !a.testUserPermission(game.user, "OBSERVER"))) return;
  const { w: cw, h: ch } = atlasSize(rawA);
  const seq = ++_enterSeq;
  if (D.layer !== "system") D.prevView = { ...D.view };
  if (animate && p && D.layer !== "system") {
    const w = 240;
    await animateView({ x: p[0] - w / 2, y: p[1] - w * (ch / cw) / 2, w });
    if (seq !== _enterSeq || !D.open || D.tab !== "map" || D.edit) return;
  }
  if (D.sysId !== id) { D.itab.system = "main"; D.itab.body = "main"; }
  D.layer = "system"; D.sysId = id; D.body = null; D.sel = { kind: "system", id };
  RT.svCam = null; RT.svSig = "";
  CB.refresh();
}

export function exitSystem() {
  if (D.layer !== "system") return;
  ++_enterSeq;
  const rawA = atlasRaw();
  const { w: cw, h: ch } = atlasSize(rawA);
  const p = rawA?.pos?.[D.sysId];
  D.layer = "sector"; D.body = null; RT.svSig = "";
  if (p) { const w = 240; D.view = { x: p[0] - w / 2, y: p[1] - w * (ch / cw) / 2, w, h: w * (ch / cw) }; }
  CB.refresh();
  let back = D.prevView || fitViewRect(rawA);
  if (back.w < 760) {
    const cx = back.x + back.w / 2, cy = back.y + back.w * (ch / cw) / 2;
    back = { x: cx - 380, y: cy - 380 * (ch / cw), w: 760 };
  }
  animateView(back, 360).then(() => scheduleMap());
}

// ════════════════════════════════════════════════════════════════════════
//  Шапка, инструменты, картуш, оверлеи, легенда
// ════════════════════════════════════════════════════════════════════════
export function renderOverlays() {
  const OVS = [
    { k: "normal",       icon: "fa-map",                  label: "Карта" },
    { k: "protectorate", icon: "fa-crown",                label: "Снабжение" },
    { k: "resources",    icon: "fa-gem",                  label: "Ресурсы" },
    { k: "threats",      icon: "fa-triangle-exclamation", label: "Угрозы" }
  ];
  return OVS.map(o => `<a class="sx-ov-btn ${D.overlay === o.k ? "on" : ""}" data-ov="${o.k}" data-tooltip="Тактический слой: ${o.label}"><i class="fa-solid ${o.icon}"></i><span>${o.label}</span></a>`).join("")
    + `<a class="sx-ov-btn ${D.ruler ? "on" : ""}" data-act="ruler-toggle" data-tooltip="Дальномер: выберите две системы для расчёта дистанции и перелёта"><i class="fa-solid fa-ruler"></i></a>`;
}

export function renderRulerBanner(ctx) {
  if (!D.ruler) return "";
  const a = D.rulerFrom ? ctx.nodes[D.rulerFrom] : null;
  const b = D.rulerTo ? ctx.nodes[D.rulerTo] : null;
  if (!a) return `<div class="sx-ruler-box"><i class="fa-solid fa-ruler"></i><span>Дальномер: выберите первую систему</span><a data-act="ruler-clear"><i class="fa-solid fa-xmark"></i></a></div>`;
  if (!b) return `<div class="sx-ruler-box"><i class="fa-solid fa-ruler"></i><span>От <b>${esc(a.name)}</b> → выберите вторую систему</span><a data-act="ruler-clear"><i class="fa-solid fa-xmark"></i></a></div>`;
  const pl = planCourse({ A: ctx.A, nodes: ctx.nodes, inPoly }, a.id, b.id, { direct: false });
  const pxDist = Math.round(dist(a.pos, b.pos));
  const est = pl ? `${pl.legs.reduce((n, l) => n + l.est[0], 0)}–${pl.legs.reduce((n, l) => n + l.est[1], 0)} сут. (${pl.viaRoutes ? `${pl.legs.length} отр.` : "напрямую"})` : "—";
  return `<div class="sx-ruler-box"><i class="fa-solid fa-ruler"></i><span><b>${esc(a.name)}</b> ↔ <b>${esc(b.name)}</b> · ${pxDist} ед. · ~<b>${est}</b></span><a data-act="ruler-clear" data-tooltip="Сбросить"><i class="fa-solid fa-xmark"></i></a></div>`;
}

export function renderHead(ctx) {
  const { systems, A, sectorName, atlases = [], activeAtlasId = "" } = ctx;
  const prot = systems.filter(s => s.prot).length;
  const hab = systems.reduce((n, s) => n + (s.habitable || 0), 0);
  const hidden = game.user.isGM ? systems.filter(s => !s.discovered).length : 0;
  const crest = game.settings.get(NS, "dynastyCrest") || "";
  const showPicker = atlases.length > 1 || (game.user.isGM && atlases.length >= 1);
  const titleSlot = showPicker
    ? `<div class="sx-sec-bar">
        <select class="sx-sec-pick" data-act="atlas-switch" data-tooltip="Переключить сектор">
          ${atlases.map(e => `<option value="${esc(e.id)}" ${e.id === activeAtlasId ? "selected" : ""}>${esc(e.name)}${e.gmOnly ? " [ГМ]" : ""}</option>`).join("")}
        </select>
        ${game.user.isGM ? `<a class="sx-sec-add" data-act="atlas-new" data-tooltip="Создать новый сектор"><i class="fa-solid fa-plus"></i></a>` : ""}
      </div>`
    : `<b>${esc(sectorName)}</b>`;
  return `
    <div class="sx-title">
      ${crest ? `<img class="sx-crest" src="${esc(crest)}" alt=""/>` : `<span class="sx-crest-ph"><i class="fa-solid fa-book-atlas"></i></span>`}
      <div class="sx-title-t"><small>Картограф сектора</small>${titleSlot}</div>
    </div>
    <div class="sx-stats">
      <span data-tooltip="Звёздных систем"><b>${systems.length}</b><small>${plural(systems.length, "система", "системы", "систем")}</small></span>
      <span data-tooltip="Субсекторов"><b>${A.subsectors.filter(s => game.user.isGM || !s.gmOnly).length}</b><small>субсект.</small></span>
      <span data-tooltip="Обитаемых миров"><b>${hab}</b><small>${plural(hab, "мир", "мира", "миров")}</small></span>
      ${prot ? `<span class="gold" data-tooltip="Систем в протекторате"><b>${prot}</b><small>протект.</small></span>` : ""}
      ${hidden ? `<span class="dim" data-tooltip="Скрыто от игроков"><b>${hidden}</b><small>скрыто</small></span>` : ""}
    </div>
    <div class="sx-search"><i class="fa-solid fa-magnifying-glass"></i><input type="text" data-f="search" placeholder="Найти систему…" value="${esc(D.search)}" list="sx-sys-list"/>
      <datalist id="sx-sys-list">${systems.map(s => `<option value="${esc(s.name)}">`).join("")}</datalist></div>
    <nav class="sx-tabs">
      <a class="${D.tab === "map" ? "active" : ""}" data-tab="map"><i class="fa-solid fa-map"></i>Карта</a>
      <a class="${D.tab === "prot" ? "active" : ""}" data-tab="prot"><i class="fa-solid fa-crown"></i>Протекторат</a>
    </nav>
    ${game.user.isGM && D.tab === "map" ? `<a class="sx-editbtn ${D.edit ? "on" : ""}" data-act="edit-mode" data-tooltip="${D.edit ? "Закончить правку карты" : "Рисовать сектора, субсекторы, зоны, маршруты; расставлять системы"}"><i class="fa-solid ${D.edit ? "fa-check" : "fa-pen-ruler"}"></i>${D.edit ? "Готово" : "Редактор карты"}</a>` : ""}
`;
}

export function renderTools() {
  return TOOLS.map(t => `<a class="sx-tool ${D.tool === t.key ? "active" : ""}" data-tool="${t.key}" data-tooltip="${t.label}" data-tooltip-direction="RIGHT"><i class="fa-solid ${t.icon}"></i></a>`).join("")
    + `<span class="sx-tools-sep"></span>
       <a class="sx-tool" data-act="auto-place" data-tooltip="Расставить системы без места по их субсекторам" data-tooltip-direction="RIGHT"><i class="fa-solid fa-wand-magic-sparkles"></i></a>`;
}

export function toolHint() {
  const hints = {
    select: "Клик — выбрать · перетащить систему или подпись — переставить (субсектор определится сам) · фон — сдвиг · колесо — масштаб",
    sector: "Клики — вершины контура сектора · замкнуть: клик по первой точке, двойной клик или Enter · Backspace — убрать точку · Esc — отмена",
    subsector: "Клики — вершины субсектора · замкнуть: клик по первой точке, двойной клик или Enter · Esc — отмена",
    zone: "Клики — вершины зоны · замкнуть: клик по первой точке или Enter",
    route: D.routeFrom ? "Выберите вторую систему маршрута · Esc — отмена" : "Клик по первой системе маршрута",
    label: "Клик в точку подписи",
    system: D.placing ? "Клик — поставить выбранную систему сюда" : "Клик — создать новую систему в этой точке",
    erase: "Клик по элементу — удалить"
  };
  return `<i class="fa-solid fa-pen-ruler"></i> ${hints[D.tool] || ""}`;
}

export function renderCartouche(ctx) {
  const sec = ctx.A.sectors.find(x => game.user.isGM || !x.gmOnly);
  if (D.layer === "system") {
    const s = ctx.byId[D.sysId];
    return `<div class="sx-cart-in sys">
        <small>✠ ${esc(sec?.name || ctx.sectorName)}${s?.region ? ` › ${esc(s.region)}` : ""} ✠</small>
        <b>${esc(s?.name || "")}</b>
        <em>${esc(STAR_CLASSES[s?.starClass] || "")}${s?.starConfig ? ` · ${esc(s.starConfig)}` : ""}</em>
      </div>
      <a class="sx-back" data-act="sys-exit" data-tooltip="Esc · колесо назад"><i class="fa-solid fa-arrow-left-long"></i>К карте сектора</a>`;
  }
  return `<div class="sx-cart-in">
      <small>✠ Ordo Cartographica ✠</small>
      <b>${esc(sec?.name || ctx.sectorName)}</b>
      <em>${esc(sec?.subtitle || "Имперская картографическая проекция")}</em>
    </div>`;
}

export function renderLegend() {
  const routes = Object.values(ROUTE_KINDS).map(k => `<span><svg width="26" height="6"><line x1="0" y1="3" x2="26" y2="3" stroke="${k.color}" stroke-width="2" stroke-dasharray="${k.dash}"/></svg>${k.label}</span>`).join("");
  const stars = [["yellowDwarf", "Жёлтый карлик"], ["orangeDwarf", "Оранжевый"], ["redDwarf", "Красный карлик"], ["whiteStar", "Белая"], ["blueGiant", "Голубой гигант"], ["redGiant", "Красный гигант"]]
    .map(([k, l]) => `<span><i class="lg-dot" style="--c:${STAR_COLOR[k]}"></i>${l}</span>`).join("");
  const zones = Object.values(ZONE_KINDS).map(z => `<span><i class="lg-zone" style="--c:${z.color}"></i>${z.label}</span>`).join("");
  return `<a class="sx-leg-btn ${D.legend ? "on" : ""}" data-act="legend"><i class="fa-solid fa-scroll"></i>Условные обозначения<i class="fa-solid ${D.legend ? "fa-chevron-down" : "fa-chevron-up"}"></i></a>
    ${D.legend ? `<div class="sx-leg-body">
      <div class="sx-leg-sec"><b>Звёзды</b>${stars}</div>
      <div class="sx-leg-sec"><b>Знаки</b>
        <span><i class="lg-ring2"></i>✠ Ключевой мир</span>
        <span><i class="lg-ring"></i>Протекторат</span>
        <span><i class="lg-x">✕</i>Потерянный мир</span>
        <span><i class="lg-ship"></i>Корабль</span>
        ${game.user.isGM ? `<span><i class="lg-chaos"></i>Скверна (Мастер)</span><span><i class="lg-hidden"></i>Скрыта от игроков</span>` : ""}
      </div>
      <div class="sx-leg-sec"><b>Варп-маршруты</b>${routes}</div>
      <div class="sx-leg-sec"><b>Зоны</b>${zones}</div>
    </div>` : ""}`;
}

/** Построение плавной дуги варп-маршрута (мягкий изгиб, огибающий посторонние звёзды). */
function routeCurve(a, b, id, allPos = []) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  // Детерминированный знак изгиба по id маршрута, но если на хорде лежит чужая звезда — огибаем её.
  let h = 0;
  for (const ch of String(id || "")) h = (h * 31 + ch.charCodeAt(0)) | 0;
  let bend = ((h & 1) ? 1 : -1) * Math.min(36, len * 0.085);
  for (const p of allPos) {
    if ((p[0] === a[0] && p[1] === a[1]) || (p[0] === b[0] && p[1] === b[1])) continue;
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (len * len);
    if (t <= 0.14 || t >= 0.86) continue;
    const px = a[0] + dx * t, py = a[1] + dy * t;
    const dLine = Math.hypot(p[0] - px, p[1] - py);
    if (dLine < 42) {
      const side = (p[0] - px) * nx + (p[1] - py) * ny;
      bend = (side >= 0 ? -1 : 1) * Math.max(Math.abs(bend), Math.min(72, (48 - dLine) * 1.65 + 22));
      break;
    }
  }
  const cx = mx + nx * bend, cy = my + ny * bend;
  return { d: `M${a[0].toFixed(1)} ${a[1].toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`, cx, cy };
}

// ════════════════════════════════════════════════════════════════════════
//  Карта (SVG)
// ════════════════════════════════════════════════════════════════════════
export function renderMap(el, ctx) {
  const { A, systems, nodes } = ctx;
  const svg = el.querySelector(".sx-map");
  const v = D.view;
  svg.setAttribute("viewBox", `${v.x} ${v.y} ${v.w} ${v.h}`);
  const k = svgScale(svg, v);                        // единиц карты на пиксель экрана (с учётом xMidYMid meet)
  svg.style.setProperty("--k", k);
  const isGM = game.user.isGM, ed = editing();
  const sel = D.sel || {};
  const isSel = (kd, id) => sel.kind === kd && sel.id === id;
  const vis = s => isGM || !s.gmOnly;
  const fs = 11.8 * k;                               // кегль подписей систем (~11.8 px на экране)

  const { w: cw, h: ch } = atlasSize(A);
  const bgPad = Math.max(3000, Math.round(Math.max(cw, ch) * 1.5));
  const imgPadX = Math.round(cw * 0.21), imgPadY = Math.round(ch * 0.216);

  // Градиенты звёзд по классам: мягкий ореол и раскалённое ядро.
  const starDefs = Object.entries(STAR_COLOR).map(([cls, c]) => `
    <radialGradient id="sxH-${cls}"><stop offset="0" stop-color="#fff8e8" stop-opacity=".72"/><stop offset=".24" stop-color="${c}" stop-opacity=".46"/><stop offset=".58" stop-color="${c}" stop-opacity=".14"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>
    <radialGradient id="sxC-${cls}"><stop offset="0" stop-color="#fffef6"/><stop offset=".42" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity=".92"/></radialGradient>`).join("");
  const defs = `<defs>
    <clipPath id="sxFrameClip"><rect x="0" y="0" width="${cw}" height="${ch}"/></clipPath>
    <filter id="sxWarp" x="-35%" y="-35%" width="170%" height="170%"><feTurbulence type="fractalNoise" baseFrequency=".0085" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="52"/><feGaussianBlur stdDeviation="20"/></filter>
    <filter id="sxWarpCore" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency=".014" numOctaves="2" seed="19"/><feDisplacementMap in="SourceGraphic" scale="28"/><feGaussianBlur stdDeviation="12"/></filter>
    <filter id="sxCloud" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency=".007" numOctaves="3" seed="11"/><feDisplacementMap in="SourceGraphic" scale="42"/><feGaussianBlur stdDeviation="20"/></filter>
    <filter id="sxVoid" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="22"/></filter>
    <filter id="sxSoft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>
    <radialGradient id="sxVig" cx="50%" cy="50%" r="72%"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".8"/></radialGradient>
    <pattern id="sxHatchH" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="14" stroke="rgba(224,162,68,.24)" stroke-width="1.15"/></pattern>
    ${starDefs}
  </defs>`;
  let grid = "";
  for (let x = 0; x <= cw; x += 200) grid += `<line x1="${x}" y1="0" x2="${x}" y2="${ch}"/>`;
  for (let y = 0; y <= ch; y += 200) grid += `<line x1="0" y1="${y}" x2="${cw}" y2="${y}"/>`;
  const nCols = Math.ceil(cw / 200), nRows = Math.ceil(ch / 200), gl = [];
  const topY = (-8 * k).toFixed(1), botY = (ch + 15 * k).toFixed(1);
  const leftX = (-13 * k).toFixed(1), rightX = (cw + 13 * k).toFixed(1);
  for (let i = 0; i < nCols; i++) {
    const cx = (i * 200 + Math.min(100, (cw - i * 200) / 2)).toFixed(1);
    const lbl = colLabel(i);
    gl.push(`<text x="${cx}" y="${topY}">${lbl}</text><text x="${cx}" y="${botY}">${lbl}</text>`);
  }
  for (let j = 0; j < nRows; j++) {
    const cy = (j * 200 + Math.min(100, (ch - j * 200) / 2) + 3.5 * k).toFixed(1);
    gl.push(`<text x="${leftX}" y="${cy}">${j + 1}</text><text x="${rightX}" y="${cy}">${j + 1}</text>`);
  }
  const visSectors = A.sectors.filter(vis);
  const outsideHoles = visSectors.map(sc => smoothPath(sc.poly)).join(" ");
  const bg = `<rect class="sx-bg" x="${-bgPad}" y="${-bgPad}" width="${cw + bgPad * 2}" height="${ch + bgPad * 2}"/>
    <image class="sx-bgimg" href="${SECTOR_BG}" x="${-imgPadX}" y="${-imgPadY}" width="${cw + imgPadX * 2}" height="${ch + imgPadY * 2}" preserveAspectRatio="xMidYMid slice"/>
    <g class="sx-starfield">${starfieldSvg(cw, ch)}</g>
    <g class="sx-grid">${grid}</g>
    <g class="sx-astrolabe" clip-path="url(#sxFrameClip)">${astrolabeSvg(cw, ch)}</g>
    <rect class="sx-frame" x="0" y="0" width="${cw}" height="${ch}"/>
    <g class="sx-gridlbl" style="font-size:${10.5 * k}px">${gl.join("")}</g>
    ${visSectors.length ? `<path class="sx-outside" fill-rule="evenodd" d="M${-bgPad} ${-bgPad}H${cw + bgPad}V${ch + bgPad}H${-bgPad}Z ${outsideHoles}"/>` : ""}`;

  // Космические феномены: мягкие дымчатые облака/разломы без «наклеечной» рамки;
  // чёткий тактический кордон оставлен только для искусственной запретной зоны (hazard).
  const ZONE_RENDER = {
    warpstorm: { mist: "sxWarp",  core: "sxWarpCore", pat: "none" },
    nebula:    { mist: "sxCloud", core: "sxCloud",    pat: "none" },
    void:      { mist: "sxVoid",  core: "sxSoft",     pat: "none" },
    xenos:     { mist: "sxCloud", core: "sxCloud",    pat: "none" },
    chaos:     { mist: "sxWarp",  core: "sxWarpCore", pat: "none" },
    hazard:    { mist: "sxSoft",  core: "",           pat: "url(#sxHatchH)" }
  };
  const zones = A.zones.filter(vis).map(z => {
    const kd = ZONE_KINDS[z.kind] || ZONE_KINDS.hazard;
    const zr = ZONE_RENDER[z.kind] || ZONE_RENDER.hazard;
    const d = smoothPath(z.poly);
    return `<g class="sx-zone z-${z.kind} ${isSel("zone", z.id) ? "sel" : ""} ${z.gmOnly ? "gmonly" : ""}" data-k="zone" data-id="${z.id}" style="--c:${kd.color}">
      <path class="mist" d="${d}" filter="url(#${zr.mist})"/>
      ${zr.core ? `<path class="zcore" d="${d}" filter="url(#${zr.core})"/>` : `<path class="tint" d="${d}"/>`}
      ${zr.pat !== "none" ? `<path class="pat" d="${d}" fill="${zr.pat}"/>` : ""}
      <path class="body" d="${d}"/></g>`;
  }).join("");
  const subs = A.subsectors.filter(vis).map(s => {
    const d = smoothPath(s.poly);
    return `<g class="sx-sub ${isSel("subsector", s.id) ? "sel" : ""} ${s.gmOnly ? "gmonly" : ""}" data-k="subsector" data-id="${s.id}" style="--c:${s.color || "#9c8a5a"}">
      <path class="fill" d="${d}"/><path class="edge" d="${d}"/></g>`;
  }).join("");
  const sectors = visSectors.map(s => {
    const d = smoothPath(s.poly);
    return `<g class="sx-sector ${isSel("sector", s.id) ? "sel" : ""}" data-k="sector" data-id="${s.id}">
      <path class="outer" d="${d}"/><path class="ticks" d="${d}"/><path class="inner" d="${d}"/><path class="hairline" d="${d}"/></g>`;
  }).join("");
  const protEng = getProtEng();
  const protSnap = protEng && (D.overlay === "protectorate" || D.overlay === "threats") ? protEng.getLiveProtectorate(mergedProtectorateAtlas()) : null;
  const corridors = protSnap?.supply?.corridorRouteIds || null;
  const supBySys  = protSnap?.supply?.bySystem || null;
  const crisisSys = new Set((protSnap?.state?.crises || []).map(c => c.sysId).filter(Boolean));
  const ov = D.overlay || "normal";

  const placed = systems.filter(s => s.pos);
  const allPos = placed.map(s => s.pos);
  const routes = A.routes.filter(r => nodes[r.a] && nodes[r.b] && vis(r)).map(r => {
    const a = nodes[r.a].pos, b = nodes[r.b].pos, kd = ROUTE_KINDS[r.kind] || ROUTE_KINDS.stable;
    const isCorr = ov === "protectorate" && corridors?.has(r.id);
    const dimR = ov === "protectorate" && !isCorr;
    const { d } = routeCurve(a, b, r.id, allPos);
    return `<g class="sx-route r-${r.kind || "stable"} ${isSel("route", r.id) ? "sel" : ""} ${isCorr ? "corridor" : ""} ${dimR ? "dim" : ""} ${r.gmOnly ? "gmonly" : ""}" data-k="route" data-id="${r.id}" style="--c:${kd.color}">
      <path class="hit" d="${d}" fill="none"/>
      <path class="under" d="${d}" fill="none"/>
      <path class="ln" d="${d}" fill="none" stroke-dasharray="${isCorr ? "" : kd.dash}"/></g>`;
  }).join("");

  // ── Системы: ореол, ядро, лучи, чёрная дыра, астролябия ключевых миров ──
  const R = 5.2 * k;
  const resOverlaySvg = [];
  const dimById = {};
  const sysSvg = placed.map(s => {
    const [x, y] = s.pos;
    const cls = STAR_COLOR[s.starClass] ? s.starClass : "yellowDwarf";
    const r = R * (STAR_SCALE[cls] || 1) * (s.key || s.capital ? 1.15 : 1);
    const hit = D.search && s.name.toLowerCase().includes(D.search.toLowerCase());
    const selNow = isSel("system", s.id);
    const hasCrisis = crisisSys.has(s.id);
    const sup = supBySys?.[s.id];
    const isThreat = hasCrisis || (isGM && s.chaos) || s.features.includes("pirateDen") || s.features.includes("warpTurbulence") || s.features.includes("illOmened");
    const resTot = Object.values(s.res || {}).reduce((acc, val) => acc + (Number(val) || 0), 0);
    const dimOv = (ov === "protectorate" && !s.prot) || (ov === "threats" && !isThreat) || (ov === "resources" && resTot <= 0);
    dimById[s.id] = dimOv;
    const parts = [`<circle class="hitc" cx="${x}" cy="${y}" r="${R * 3.4}"/>`];
    if (!s.lost) {
      if (cls === "blackHole") {
        parts.push(`<circle class="halo" cx="${x}" cy="${y}" r="${r * 5.0}" fill="url(#sxH-blackHole)"/>`);
        parts.push(`<ellipse class="bh-disk" cx="${x}" cy="${y}" rx="${r * 2.55}" ry="${r * 0.72}" transform="rotate(-22 ${x} ${y})"/>`);
        parts.push(`<circle class="bh-ring" cx="${x}" cy="${y}" r="${r * 1.48}"/>`);
        parts.push(`<circle class="bh-core" cx="${x}" cy="${y}" r="${r * 0.92}"/>`);
      } else {
        parts.push(`<circle class="halo" cx="${x}" cy="${y}" r="${r * (STAR_BRIGHT.has(cls) ? 5.6 : 4.2)}" fill="url(#sxH-${cls})"/>`);
        if (STAR_BRIGHT.has(cls)) {
          parts.push(`<path class="spk" d="M${x - r * 4.6} ${y}H${x + r * 4.6}M${x} ${y - r * 4.6}V${y + r * 4.6}"/>`);
          const d2 = r * 2.1;
          parts.push(`<path class="spk2" d="M${x - d2} ${y - d2}L${x + d2} ${y + d2}M${x + d2} ${y - d2}L${x - d2} ${y + d2}"/>`);
        }
        parts.push(`<circle class="core" cx="${x}" cy="${y}" r="${r * 0.84}" fill="url(#sxC-${cls})"/>`);
        if (s.nStars > 1) {
          const c2 = STAR_COLOR[s.starClasses[1]] ? s.starClasses[1] : cls;
          parts.push(`<circle class="core2" cx="${x + r * 1.55}" cy="${y - r * 1.2}" r="${r * 0.44}" fill="url(#sxC-${c2})"/>`);
        }
      }
    } else {
      parts.push(`<circle class="core dead" cx="${x}" cy="${y}" r="${r * 0.65}"/><path class="lostx" d="M${x - r * 1.35} ${y - r * 1.35}L${x + r * 1.35} ${y + r * 1.35}M${x + r * 1.35} ${y - r * 1.35}L${x - r * 1.35} ${y + r * 1.35}"/>`);
    }
    if (s.key || s.capital) {
      const k1 = r * 2.05, k2 = r * 2.68, kt = r * 3.18;
      parts.push(`<circle class="kring" cx="${x}" cy="${y}" r="${k1}"/><circle class="kring2" cx="${x}" cy="${y}" r="${k2}"/>`);
      parts.push(`<path class="ktick" d="M${x} ${y - k2}V${y - kt}M${x} ${y + k2}V${y + kt}M${x - k2} ${y}H${x - kt}M${x + k2} ${y}H${x + kt}"/>`);
    }
    if (s.prot) parts.push(`<circle class="pring" cx="${x}" cy="${y}" r="${r * (s.key || s.capital ? 3.25 : 2.15)}"/>`);
    if (ov === "protectorate" && s.prot && sup) {
      parts.push(`<circle class="sup-ring ${sup.connected ? "" : "iso"}" cx="${x}" cy="${y}" r="${r * 3.8}" style="--sc:${sup.color}"/>`);
    }
    if (hasCrisis) parts.push(`<circle class="cr-ring" cx="${x}" cy="${y}" r="${r * 4.1}"/>`);
    if (ov === "resources" && resTot > 0) {
      resOverlaySvg.push(`<text class="sx-res-tag" x="${x}" y="${y - r * 2.8}" style="font-size:${10 * k}px">◆${resTot}</text>`);
    }
    if (isGM && s.chaos) parts.push(`<circle class="cring" cx="${x}" cy="${y}" r="${r * 2.35}"/>`);
    if (!s.discovered && isGM) parts.push(`<circle class="hring" cx="${x}" cy="${y}" r="${r * 2.75}"/>`);
    if (selNow) {
      const q = R * 3.6, L = R * 1.3;
      parts.push(`<path class="reticle" d="M${x - q} ${y - q + L}V${y - q}H${x - q + L}M${x + q - L} ${y - q}H${x + q}V${y - q + L}M${x + q} ${y + q - L}V${y + q}H${x + q - L}M${x - q + L} ${y + q}H${x - q}V${y + q - L}"/>`);
    }
    return `<g class="sx-sys ${selNow ? "sel" : ""} ${s.discovered ? "" : "undisc"} ${s.prot ? "prot" : ""} ${hit ? "hit" : ""} ${s.lost ? "lost" : ""} ${s.key || s.capital ? "key" : ""} ${dimOv ? "dim-ov" : ""}" data-k="system" data-id="${s.id}" style="--c:${STAR_COLOR[cls]}">${parts.join("")}</g>`;
  }).join("");

  // ── Подписи систем, корабли и области: единая бесконфликтная раскладка ──
  const boxes = [];
  const boxAreaHit = b => {
    let area = 0;
    for (const o of boxes) {
      const ox = Math.min(b[2], o[2]) - Math.max(b[0], o[0]);
      const oy = Math.min(b[3], o[3]) - Math.max(b[1], o[1]);
      if (ox > 0 && oy > 0) area += ox * oy;
    }
    return area;
  };
  const overl = b => boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);

  // 1. Звёзды и внешние пометки картографа в таблице занятых зон
  for (const s of placed) {
    const p = s.pos, padR = (s.key || s.capital) ? R * 2.55 : R * 1.9;
    boxes.push([p[0] - padR, p[1] - padR, p[0] + padR, p[1] + padR]);
  }
  for (const l of A.labels.filter(vis)) {
    const F = (l.size || 20) * Math.max(1, k * 0.78), w = l.text.length * F * 0.74;
    boxes.push([l.x - w / 2, l.y - F, l.x + w / 2, l.y + F * 0.35]);
  }

  // 2. Подписи систем (8 направлений вокруг звезды; зазор строго больше собственного круга звезды!)
  const prio = s => (isSel("system", s.id) ? 1000 : 0) + (s.key || s.capital ? 100 : 0) + (s.prot ? 50 : 0) + (s.habitable || 0);
  const order = [...placed].sort((a, b) => prio(b) - prio(a));
  const labelSvg = [];
  for (const s of order) {
    const big = s.key || s.capital;
    const f = big ? fs * 1.08 : fs;
    const text = `${big ? "✠ " : ""}${s.name}`;
    const [x, y] = s.pos, w = text.length * f * 0.6 + f * 0.35, h = f * 1.18;
    const gap = big ? R * 2.95 : R * 2.2;
    const pad = 2.5 * k;
    const cands = [
      [x - w / 2, y + gap, "middle", x, y + gap + f * 0.86],
      [x - w / 2, y - gap - h, "middle", x, y - gap - f * 0.26],
      [x + gap, y - h / 2, "start", x + gap, y + f * 0.35],
      [x - gap - w, y - h / 2, "end", x - gap, y + f * 0.35],
      [x + gap * 0.75, y + gap * 0.85, "start", x + gap * 0.75, y + gap * 0.85 + f * 0.82],
      [x - gap * 0.75 - w, y + gap * 0.85, "end", x - gap * 0.75, y + gap * 0.85 + f * 0.82],
      [x + gap * 0.75, y - gap * 0.85 - h, "start", x + gap * 0.75, y - gap * 0.85 - f * 0.26],
      [x - gap * 0.75 - w, y - gap * 0.85 - h, "end", x - gap * 0.75, y - gap * 0.85 - f * 0.26]
    ];
    let placedL = null, bestC = cands[0], bestPen = Infinity;
    for (const c of cands) {
      const b = [c[0], c[1], c[0] + w, c[1] + h];
      if (!overl(b)) { placedL = c; boxes.push([b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad]); break; }
      const pen = boxAreaHit(b);
      if (pen < bestPen) { bestPen = pen; bestC = c; }
    }
    const c = placedL || bestC;
    if (!placedL) boxes.push([c[0] - pad, c[1] - pad, c[0] + w + pad, c[1] + h + pad]);
    labelSvg.push(`<text class="sx-sys-name ${placedL ? "" : "crowd"} ${isSel("system", s.id) ? "sel" : ""} ${s.discovered ? "" : "undisc"} ${s.lost ? "lost" : ""} ${big ? "key" : ""} ${dimById[s.id] ? "dim-ov" : ""}" data-for="${s.id}" data-k="system" data-id="${s.id}" x="${c[3]}" y="${c[4]}" text-anchor="${c[2]}" style="font-size:${f}px">${esc(text)}</text>`);
  }

  // 3. Корабли: размещаем ДО подписей зон/субсекторов и подбираем свободный угол без наложений!
  const fleet = fleetList(A).filter(f => f.sys && nodes[f.sys]);
  const perSys = {};
  let jump = A.jump && Math.abs(Date.now() - (A.jump.at || 0)) < 45000 ? A.jump : null;
  if (jump && RT.jumpSeen?.id !== jump.id) RT.jumpSeen = { id: jump.id, t0: performance.now() };
  const jPts = jump ? (jump.path || []).map(id => nodes[id]?.pos).filter(Boolean) : [];
  const jDur = 0.9 * Math.max(0, jPts.length - 1) + 0.6;
  const jEl = jump ? (performance.now() - RT.jumpSeen.t0) / 1000 : 0;
  if (!jump || jPts.length < 2 || jEl >= jDur) jump = null;

  const SHIP_CANDS = [
    [-95, "above"], [-135, "left"], [-45, "right"], [-155, "left"], [-25, "right"],
    [135, "left"], [45, "right"], [160, "left"], [20, "right"], [90, "right"], [-90, "right"], [-90, "left"]
  ];
  const shipsSvg = fleet.map(f => {
    const i = (perSys[f.sys] = (perSys[f.sys] ?? -1) + 1);
    const p = nodes[f.sys].pos;
    const rr = R * (4.4 + i * 1.45);
    const selS = sel.kind === "ship" && sel.id === f.id;
    const showNm = f.rel === "player" || selS;
    const sFs = 9.4 * k;
    const nmW = Math.max(48 * k, f.name.length * sFs * 0.65 + 14 * k);
    const nmH = sFs * 1.62;
    const discR = R * 1.6;
    const pad = 4 * k;

    let best = null, bestScore = Infinity;
    for (let idx = 0; idx < SHIP_CANDS.length; idx++) {
      const [deg, dir] = SHIP_CANDS[idx];
      const rad = (deg + i * 24) * Math.PI / 180;
      const sx = p[0] + Math.cos(rad) * rr, sy = p[1] + Math.sin(rad) * rr;
      const discBox = [sx - discR - pad, sy - discR - pad, sx + discR + pad, sy + discR + pad];
      let pillRect;
      if (dir === "left") pillRect = [sx - discR - 5 * k - nmW, sy - nmH / 2, sx - discR - 5 * k, sy + nmH / 2];
      else if (dir === "above") pillRect = [sx - nmW / 2, sy - discR - 5 * k - nmH, sx + nmW / 2, sy - discR - 5 * k];
      else pillRect = [sx + discR + 5 * k, sy - nmH / 2, sx + discR + 5 * k + nmW, sy + nmH / 2];

      let score = boxAreaHit(discBox) * 2 + idx * 0.5;
      if (showNm) {
        const pBox = [pillRect[0] - pad, pillRect[1] - pad, pillRect[2] + pad, pillRect[3] + pad];
        score += boxAreaHit(pBox);
        if (pillRect[0] < 24 || pillRect[2] > cw - 24 || pillRect[1] < 24 || pillRect[3] > ch - 24) score += 1e6;
      }
      if (sx < 28 || sx > cw - 28 || sy < 28 || sy > ch - 28) score += 1e6;
      if (score < bestScore) { bestScore = score; best = { sx, sy, dir, discBox, pillRect }; if (score < 12) break; }
    }

    const { sx, sy, dir, discBox, pillRect } = best;
    boxes.push(discBox);
    if (showNm) boxes.push([pillRect[0] - pad, pillRect[1] - pad, pillRect[2] + pad, pillRect[3] + pad]);

    const pillX = pillRect[0] - sx, pillY = pillRect[1] - sy;
    const txtX = dir === "left" ? (pillX + nmW - 7 * k) : dir === "above" ? 0 : (pillX + 7 * k);
    const txtY = pillY + nmH * 0.68;
    const anchor = dir === "left" ? "end" : dir === "above" ? "middle" : "start";

    const badge = rot => `<circle class="ping" r="${(R * 1.75).toFixed(2)}"/><circle class="disc" r="${(R * 1.5).toFixed(2)}"/>
      <path class="hull" transform="rotate(${rot}) scale(${(k * 0.92).toFixed(3)})" d="M8 0 L-4.5 -5 L-7.5 -2.2 L-5.6 0 L-7.5 2.2 L-4.5 5 Z"/>
      <g class="nm-tag"><rect class="nm-bg" x="${pillX.toFixed(1)}" y="${pillY.toFixed(1)}" width="${nmW.toFixed(1)}" height="${nmH.toFixed(1)}" rx="${(3 * k).toFixed(1)}"/>
      <text class="nm" x="${txtX.toFixed(1)}" y="${txtY.toFixed(1)}" text-anchor="${anchor}" style="font-size:${sFs.toFixed(2)}px">${esc(f.name)}</text></g>`;
    const cls = `sx-ship ${selS ? "sel" : ""} ${f.hidden ? "gmonly" : ""} r-${f.rel}`;
    if (jump && jump.ship === f.id) {
      return `<g class="${cls}" data-k="ship" data-id="${f.id}" style="--c:${f.color}"><circle class="hit" r="${(R * 2.4).toFixed(2)}"/><g>${badge(0)}</g><animateMotion begin="indefinite" dur="${jDur.toFixed(2)}s" fill="freeze" rotate="auto" calcMode="spline" keyPoints="0;1" keyTimes="0;1" keySplines=".45 0 .25 1" path="M ${jPts.map(q => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" L ")}"/></g>`;
    }
    return `<line class="sx-tether" x1="${p[0]}" y1="${p[1]}" x2="${sx.toFixed(1)}" y2="${sy.toFixed(1)}" style="--c:${f.color}"/>
      <g class="${cls}" data-k="ship" data-id="${f.id}" style="--c:${f.color}" transform="translate(${sx.toFixed(1)} ${sy.toFixed(1)})">
      <circle class="hit" r="${(R * 2.4).toFixed(2)}"/>${badge(-90)}</g>`;
  }).join("");

  // 4. Подписи областей: зоны и субсекторы с полным учётом звёзд, подписей и кораблей
  const areaSvg = [];
  const putArea = (cls, name, poly, color, maxFs, minFs, em, data) => {
    const lab = placeArea(name, poly, boxes, k, maxFs, minFs, em);
    if (!lab) return;
    boxes.push(lab.rect);
    areaSvg.push(`<text class="${cls}" x="${lab.x}" y="${lab.y}" style="font-size:${lab.fs}px;${color ? `--c:${color}` : ""}" data-k="${data.k}" data-id="${data.id}">${lab.lines.map((ln, i) => `<tspan x="${lab.x}" dy="${i ? lab.fs * 1.16 : 0}">${esc(ln)}</tspan>`).join("")}</text>`);
  };
  for (const sb of A.subsectors.filter(vis)) {
    putArea(`sx-sub-name ${isSel("subsector", sb.id) ? "sel" : ""}`, sb.name, sb.poly, sb.color || "#c49e56", 20, 10.5, 0.96, { k: "subsector", id: sb.id });
  }
  for (const z of A.zones.filter(vis)) {
    const kd = ZONE_KINDS[z.kind] || ZONE_KINDS.hazard;
    putArea(`sx-zone-name ${isSel("zone", z.id) ? "sel" : ""}`, z.name || kd.label, z.poly, kd.color, 13, 8.5, 0.72, { k: "zone", id: z.id });
  }
  const labels = A.labels.filter(vis).map(l =>
    `<text class="sx-label ${isSel("label", l.id) ? "sel" : ""}" data-k="label" data-id="${l.id}" x="${l.x}" y="${l.y}" style="font-size:${(l.size || 20) * Math.max(1, k * 0.78)}px; ${l.color ? `fill:${l.color}` : ""}">${esc(l.text)}</text>`
  ).join("");

  // ── Курс перелёта ──
  const plan = D.plan || A.plan;
  let courseSvg = "";
  if (plan?.legs?.length && !ed) {
    const ids = [plan.legs[0].a, ...plan.legs.map(l => l.b)];
    const pts = ids.map(id => nodes[id]?.pos).filter(Boolean);
    if (pts.length >= 2) {
      courseSvg = `<polyline class="sx-course-under" points="${ptsAttr(pts)}"/><polyline class="sx-course ${plan.direct ? "direct" : ""}" points="${ptsAttr(pts)}"/>`
        + plan.legs.map(l => {
          const a = nodes[l.a]?.pos, b = nodes[l.b]?.pos;
          if (!a || !b) return "";
          return `<text class="sx-course-lbl" x="${(a[0] + b[0]) / 2}" y="${(a[1] + b[1]) / 2 - 6 * k}" style="font-size:${10.5 * k}px">${esc(l.formula)} сут.${l.hazards.length ? " ⚠" : ""}</text>`;
        }).join("")
        + `<circle class="sx-course-end" cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="${R * 3.4}"/>`;
    }
  }

  let edit = "";
  if (ed && D.pts.length) {
    const pv = D.cursor ? [...D.pts, D.cursor] : D.pts;
    edit += `<polyline class="sx-draft" points="${ptsAttr(pv)}"/>` + D.pts.map((p, i) => `<circle class="sx-draft-pt ${i === 0 ? "first" : ""}" cx="${p[0]}" cy="${p[1]}" r="${5 * k}"/>`).join("");
  }
  if (ed && D.routeFrom && D.cursor && nodes[D.routeFrom]) {
    const a = nodes[D.routeFrom].pos;
    edit += `<line class="sx-draft" x1="${a[0]}" y1="${a[1]}" x2="${D.cursor[0]}" y2="${D.cursor[1]}"/>`;
  }
  if (ed && D.editShape) {
    const shp = findShape(A, D.editShape.kind, D.editShape.id);
    if (shp) edit += shp.poly.map((p, i) => `<circle class="sx-vtx" data-k="vtx" data-i="${i}" cx="${p[0]}" cy="${p[1]}" r="${6 * k}"/>`).join("");
  }

  // Дальномер на карте (если выбраны две точки)
  let rulerSvg = "";
  if (D.ruler && D.rulerFrom && D.rulerTo && nodes[D.rulerFrom]?.pos && nodes[D.rulerTo]?.pos) {
    const ra = nodes[D.rulerFrom].pos, rb = nodes[D.rulerTo].pos;
    const dPx = Math.round(dist(ra, rb));
    rulerSvg = `<line class="sx-ruler-ln" x1="${ra[0]}" y1="${ra[1]}" x2="${rb[0]}" y2="${rb[1]}"/>
      <text class="sx-ruler-lbl" x="${(ra[0] + rb[0]) / 2}" y="${(ra[1] + rb[1]) / 2 - 8 * k}" style="font-size:${11 * k}px">${dPx} ед.</text>`;
  }

  svg.innerHTML = defs + bg
    + `<g class="sx-l-zones">${zones}</g><g class="sx-l-subs">${subs}</g><g class="sx-l-sectors">${sectors}</g>`
    + `<g class="sx-l-routes">${routes}</g><g class="sx-l-course">${courseSvg}${rulerSvg}</g><g class="sx-l-sys">${sysSvg}</g>`
    + `<g class="sx-l-areas">${areaSvg.join("")}</g><g class="sx-l-names">${labelSvg.join("")}${resOverlaySvg.join("")}</g>`
    + `<g class="sx-l-ships">${shipsSvg}</g><g class="sx-l-labels">${labels}</g>`
    + `<g class="sx-l-edit">${edit}</g>`;
  if (jump) {
    svg.querySelectorAll("animateMotion").forEach(a => { try { a.beginElementAt(-jEl); } catch (e) { /* SMIL недоступен */ } });
    clearTimeout(RT.jumpT);
    RT.jumpT = setTimeout(() => scheduleMap(), (jDur - jEl) * 1000 + 60);
  }
  svg.classList.toggle("tool-draw", ed && ["sector", "subsector", "zone", "label", "system", "route"].includes(D.tool));
  svg.classList.toggle("tool-erase", ed && D.tool === "erase");
  svg.classList.toggle("is-edit", ed);
}

/** Перерисовка черновика полигона/маршрута в редакторе без полной перестройки SVG. */
export function drawDraft(svg) {
  const layer = svg?.querySelector(".sx-l-edit");
  if (!layer) return;
  const k = svgScale(svg);
  let edit = "";
  if (D.pts.length) {
    const pv = D.cursor ? [...D.pts, D.cursor] : D.pts;
    edit += `<polyline class="sx-draft" points="${ptsAttr(pv)}"/>` + D.pts.map((p, i) => `<circle class="sx-draft-pt ${i === 0 ? "first" : ""}" cx="${p[0]}" cy="${p[1]}" r="${5 * k}"/>`).join("");
  }
  if (D.routeFrom && D.cursor) {
    const a = RT.ctx?.A?.pos?.[D.routeFrom];
    if (a) edit += `<line class="sx-draft" x1="${a[0]}" y1="${a[1]}" x2="${D.cursor[0]}" y2="${D.cursor[1]}"/>`;
  }
  if (D.editShape && RT.ctx?.A) {
    const shp = findShape(RT.ctx.A, D.editShape.kind, D.editShape.id);
    if (shp) edit += shp.poly.map((p, i) => `<circle class="sx-vtx" data-k="vtx" data-i="${i}" cx="${p[0]}" cy="${p[1]}" r="${6 * k}"/>`).join("");
  }
  layer.innerHTML = edit;
}

// ════════════════════════════════════════════════════════════════════════
//  Слой системы (HTML поверх карты, своя камера)
// ════════════════════════════════════════════════════════════════════════
export function svFit(host) {
  // Вписываем фактический охват системы (зоны растягиваются под тела), центр холста — 700,700.
  const w = host.clientWidth || 1000, h = host.clientHeight || 600;
  const ext = Number(host.querySelector(".sv-cam")?.dataset.ext) || 700;
  const s = Math.min(w, h) / (ext * 2) * 1.02;
  return { s, x: w / 2 - 700 * s, y: h / 2 - 700 * s };
}

export function applyCam(host) {
  if (!RT.svCam || RT.svCam.id !== D.sysId) RT.svCam = { id: D.sysId, ...svFit(host) };
  // Ограничиваем сдвиг камеры системы, чтобы её нельзя было утащить в пустоту.
  const fit = svFit(host);
  const maxPan = Math.max(host.clientWidth || 800, host.clientHeight || 600) * Math.max(1, RT.svCam.s / fit.s) * 0.9;
  const cx = (host.clientWidth || 1000) / 2 - 700 * RT.svCam.s;
  const cy = (host.clientHeight || 600) / 2 - 700 * RT.svCam.s;
  RT.svCam.x = Math.max(cx - maxPan, Math.min(cx + maxPan, RT.svCam.x));
  RT.svCam.y = Math.max(cy - maxPan, Math.min(cy + maxPan, RT.svCam.y));
  const cam = host.querySelector(".sv-cam");
  if (cam) cam.style.transform = `translate(${RT.svCam.x}px, ${RT.svCam.y}px) scale(${RT.svCam.s})`;
  host.style.setProperty("--inv", (1 / RT.svCam.s).toFixed(4));
  // Параллакс туманности: фон сдвигается и приближается в разы слабее, чем система.
  const bg = host.querySelector(".sv-bg");
  host.classList.toggle("zoomed", RT.svCam.s > fit.s * 1.8);   // крупный план — подписи у всех планет
  if (bg) {
    bg.style.transform = `translate(${((RT.svCam.x - fit.x) * 0.08).toFixed(1)}px, ${((RT.svCam.y - fit.y) * 0.08).toFixed(1)}px) scale(${(1 + Math.log2(Math.max(0.2, RT.svCam.s / fit.s)) * 0.05).toFixed(3)})`;
  }
}

export function renderSystemLayer(el, ctx) {
  const host = el.querySelector(".sx-sysview");
  const actor = game.actors.get(D.sysId);
  if (!host || !actor) return;
  const ships = fleetList(ctx.A).filter(f => f.sys === D.sysId)
    .map(f => ({ id: f.id, name: f.name, color: f.color, body: f.body, sel: D.sel?.kind === "ship" && D.sel.id === f.id }));
  const { html, sig } = systemLayerHTML(actor, { isGM: game.user.isGM, sel: D.body || "", ships });
  host.classList.toggle("paused", !D.spin);
  if (sig !== RT.svSig || !host.querySelector(".sv-cam")) {
    host.innerHTML = `<div class="sv-bg" style="background-image:url('${systemBackdrop(actor.id)}')"></div>` + html + `<div class="sv-hover"></div><div class="sv-ctl">
      <a data-act="sv-spin" data-tooltip="${D.spin ? "Остановить орбиты" : "Запустить орбиты"}"><i class="fa-solid ${D.spin ? "fa-pause" : "fa-play"}"></i></a>
      <a data-act="sv-zoom" data-z="1.25" data-tooltip="Приблизить"><i class="fa-solid fa-plus"></i></a>
      <a data-act="sv-zoom" data-z="0.8" data-tooltip="Отдалить"><i class="fa-solid fa-minus"></i></a>
      <a data-act="sv-fit" data-tooltip="Вписать систему"><i class="fa-solid fa-expand"></i></a>
    </div>`;
    RT.svSig = sig;
  }
  // Выделение — классами, без перерисовки: орбиты и вращение не сбрасываются.
  host.querySelectorAll(".sel[data-body], .sv-ring.sel, .sv-ship.sel").forEach(e => e.classList.remove("sel"));
  if (D.body) {
    host.querySelectorAll(`[data-body="${D.body}"]`).forEach(e => e.classList.add("sel"));
    host.querySelector(`[data-ring="${D.body}"]`)?.classList.add("sel");
  }
  if (D.sel?.kind === "ship") host.querySelectorAll(`[data-ship="${D.sel.id}"]`).forEach(e => e.classList.add("sel"));
  applyCam(host);
}

export function svZoom(host, f, cx, cy) {
  if (!RT.svCam) return;
  const r = host.getBoundingClientRect();
  const mx = (cx ?? r.left + r.width / 2) - r.left, my = (cy ?? r.top + r.height / 2) - r.top;
  const fit = svFit(host).s;
  const ns = Math.max(fit * 0.55, Math.min(fit * 7, RT.svCam.s * f));
  if (f < 1 && RT.svCam.s <= fit * 0.62) { exitSystem(); return; }       // отдалились за край — назад к сектору
  const k = ns / RT.svCam.s;
  RT.svCam = { ...RT.svCam, s: ns, x: mx - (mx - RT.svCam.x) * k, y: my - (my - RT.svCam.y) * k };
  applyCam(host);
}
