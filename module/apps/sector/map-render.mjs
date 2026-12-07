// ════════════════════════════════════════════════════════════════════════
//  КАРТОГРАФ СЕКТОРА — рендер SVG-карты, слоя системы, хрома и камеры.
// ════════════════════════════════════════════════════════════════════════

import { STAR_CLASSES } from "../../constants/star-system.mjs";
import { systemLayerHTML, systemBackdrop } from "../sector-system.mjs";
import { fleetList, planCourse } from "../sector-fleet.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  NS, W, H, EL_ID, STAR_COLOR, ZONE_KINDS, ROUTE_KINDS, TOOLS,
  D, RT, CB, editing, atlasRaw, plural, findShape
} from "./state-storage.mjs";
import { ptsAttr, dist, smoothPath, placeArea, inPoly } from "./geometry.mjs";
import { getProtEng } from "./protectorate-tab.mjs";

// Фон карты — туманность (tools/gen-sector-art.py); абсолютный путь — от корня Foundry.
const SECTOR_BG = globalThis.foundry?.utils?.getRoute?.("systems/warhammer-dbc/assets/sector/bg-sector.webp")
  ?? "/systems/warhammer-dbc/assets/sector/bg-sector.webp";

// Класс звезды → множитель размера и «яркая ли» (лучи-дифракция).
const STAR_SCALE = {
  blueGiant: 1.35, redGiant: 1.35, supergiant: 1.45, whiteStar: 1.1, yellowDwarf: 1, orangeDwarf: 0.95, redDwarf: 0.82,
  whiteDwarf: 0.7, neutronStar: 0.65, pulsar: 0.7, blackHole: 1, flareStar: 0.9, protostar: 1.15, variable: 1
};
const STAR_BRIGHT = new Set(["blueGiant", "supergiant", "whiteStar", "pulsar", "neutronStar", "redGiant"]);

// ════════════════════════════════════════════════════════════════════════
//  Камера карты и слоя системы
// ════════════════════════════════════════════════════════════════════════
export function svgPoint(svg, ev) {
  const ctm = svg?.getScreenCTM?.();
  if (!ctm) return [0, 0];
  const pt = svg.createSVGPoint();
  pt.x = ev.clientX; pt.y = ev.clientY;
  const p = pt.matrixTransform(ctm.inverse());
  return [p.x, p.y];
}

export function setView(v, rerender = true) {
  const w = Math.max(220, Math.min(4200, v.w)), h = w * (H / W);
  D.view = { x: v.x, y: v.y, w, h };
  const svg = document.querySelector(`#${EL_ID} .sx-map`);
  svg?.setAttribute("viewBox", `${D.view.x} ${D.view.y} ${D.view.w} ${D.view.h}`);
  if (rerender) scheduleMap();
}

export function centerOn(p, w) {
  const ww = w ?? Math.min(D.view.w, 800);
  setView({ x: p[0] - ww / 2, y: p[1] - ww * (H / W) / 2, w: ww });
}

export function animateView(to, ms = 320) {
  return new Promise(res => {
    cancelAnimationFrame(RT.anim);
    const from = { ...D.view }, t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 3);
      setView({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w + (to.w - from.w) * e }, false);
      if (t < 1) RT.anim = requestAnimationFrame(step); else res();
    };
    RT.anim = requestAnimationFrame(step);
  });
}

/** Только карта (масштаб/сдвиг) — подписи пересчитываются под новый масштаб. */
export function scheduleMap() {
  clearTimeout(RT.mapT);
  RT.mapT = setTimeout(() => {
    const el = document.getElementById(EL_ID);
    if (el && RT.ctx && D.open && D.tab === "map") renderMap(el, RT.ctx);
  }, 90);
}

export async function enterSystem(id, { animate = true } = {}) {
  const a = game.actors.get(id), p = atlasRaw()?.pos?.[id];
  if (!a || (!game.user.isGM && !a.testUserPermission(game.user, "OBSERVER"))) return;
  if (D.layer !== "system") D.prevView = { ...D.view };
  if (animate && p && D.layer !== "system") {
    const w = 240;
    await animateView({ x: p[0] - w / 2, y: p[1] - w * (H / W) / 2, w });
  }
  if (D.sysId !== id) { D.itab.system = "main"; D.itab.body = "main"; }
  D.layer = "system"; D.sysId = id; D.body = null; D.sel = { kind: "system", id };
  RT.svCam = null; RT.svSig = "";
  CB.refresh();
}

export function exitSystem() {
  if (D.layer !== "system") return;
  const p = atlasRaw()?.pos?.[D.sysId];
  D.layer = "sector"; D.body = null; RT.svSig = "";
  if (p) { const w = 240; D.view = { x: p[0] - w / 2, y: p[1] - w * (H / W) / 2, w, h: w * (H / W) }; }
  CB.refresh();
  let back = D.prevView || { x: -40, y: -40, w: W + 80 };
  if (back.w < 760) {
    const cx = back.x + back.w / 2, cy = back.y + back.w * (H / W) / 2;
    back = { x: cx - 380, y: cy - 380 * (H / W), w: 760 };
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
  const { systems, A, sectorName } = ctx;
  const prot = systems.filter(s => s.prot).length;
  const hab = systems.reduce((n, s) => n + (s.habitable || 0), 0);
  const hidden = game.user.isGM ? systems.filter(s => !s.discovered).length : 0;
  const crest = game.settings.get(NS, "dynastyCrest") || "";
  return `
    <div class="sx-title">
      ${crest ? `<img class="sx-crest" src="${esc(crest)}" alt=""/>` : `<span class="sx-crest-ph"><i class="fa-solid fa-book-atlas"></i></span>`}
      <div class="sx-title-t"><small>Картограф сектора</small><b>${esc(sectorName)}</b></div>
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
  const sec = ctx.A.sectors[0];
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

// ════════════════════════════════════════════════════════════════════════
//  Карта (SVG)
// ════════════════════════════════════════════════════════════════════════
export function renderMap(el, ctx) {
  const { A, systems, nodes } = ctx;
  const svg = el.querySelector(".sx-map");
  const v = D.view;
  svg.setAttribute("viewBox", `${v.x} ${v.y} ${v.w} ${v.h}`);
  const px = svg.clientWidth || 1000;
  const k = v.w / px;                                // единиц карты на пиксель экрана
  svg.style.setProperty("--k", k);
  const isGM = game.user.isGM, ed = editing();
  const sel = D.sel || {};
  const isSel = (kd, id) => sel.kind === kd && sel.id === id;
  const vis = s => isGM || !s.gmOnly;
  const fs = 12.5 * k;                               // кегль подписей систем (~12.5 px на экране)

  // Градиенты звёзд по классам: ореол и раскалённое ядро.
  const starDefs = Object.entries(STAR_COLOR).map(([cls, c]) => `
    <radialGradient id="sxH-${cls}"><stop offset="0" stop-color="${c}" stop-opacity=".55"/><stop offset=".35" stop-color="${c}" stop-opacity=".16"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>
    <radialGradient id="sxC-${cls}"><stop offset="0" stop-color="#fffaf0"/><stop offset=".45" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity=".85"/></radialGradient>`).join("");
  const defs = `<defs>
    <filter id="sxGrain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 .8  0 0 0 0 .7  0 0 0 0 .5  0 0 0 .05 0"/></filter>
    <filter id="sxWarp" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="turbulence" baseFrequency=".012" numOctaves="3" seed="3"/><feDisplacementMap in="SourceGraphic" scale="40"/><feGaussianBlur stdDeviation="6"/></filter>
    <radialGradient id="sxVig" cx="50%" cy="50%" r="72%"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".8"/></radialGradient>
    <pattern id="sxHatchR" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="10" stroke="rgba(158,42,42,.28)" stroke-width="2"/></pattern>
    ${starDefs}
  </defs>`;
  let grid = "";
  for (let x = 0; x <= W; x += 200) grid += `<line x1="${x}" y1="0" x2="${x}" y2="${H}"/>`;
  for (let y = 0; y <= H; y += 200) grid += `<line x1="0" y1="${y}" x2="${W}" y2="${y}"/>`;
  const cols = "ABCDEFGHIJ", gl = [];
  for (let i = 0; i < 10; i++) gl.push(`<text x="${i * 200 + 100}" y="-12">${cols[i]}</text><text x="${i * 200 + 100}" y="${H + 26}">${cols[i]}</text>`);
  for (let j = 0; j < 6; j++) gl.push(`<text x="-18" y="${j * 200 + 106}">${j + 1}</text><text x="${W + 18}" y="${j * 200 + 106}">${j + 1}</text>`);
  const sec0 = A.sectors.filter(vis)[0];
  const bg = `<rect class="sx-bg" x="-3000" y="-3000" width="${W + 6000}" height="${H + 6000}"/>
    <image class="sx-bgimg" href="${SECTOR_BG}" x="-700" y="-420" width="${W + 1400}" height="${H + 840}" preserveAspectRatio="xMidYMid slice"/>
    <rect x="-200" y="-200" width="${W + 400}" height="${H + 400}" filter="url(#sxGrain)"/>
    <g class="sx-grid">${grid}</g>
    <rect class="sx-frame" x="0" y="0" width="${W}" height="${H}"/>
    <g class="sx-gridlbl" style="font-size:${11 * k}px">${gl.join("")}</g>
    ${sec0 ? `<path class="sx-outside" fill-rule="evenodd" d="M-3000 -3000H${W + 3000}V${H + 3000}H-3000Z ${smoothPath(sec0.poly)}"/>` : ""}`;

  const zones = A.zones.filter(vis).map(z => {
    const kd = ZONE_KINDS[z.kind] || ZONE_KINDS.hazard;
    return `<g class="sx-zone z-${z.kind} ${isSel("zone", z.id) ? "sel" : ""} ${z.gmOnly ? "gmonly" : ""}" data-k="zone" data-id="${z.id}" style="--c:${kd.color}">
      <polygon class="mist" points="${ptsAttr(z.poly)}" filter="url(#sxWarp)"/>
      <polygon class="body" points="${ptsAttr(z.poly)}"/></g>`;
  }).join("");
  const subs = A.subsectors.filter(vis).map(s => `<g class="sx-sub ${isSel("subsector", s.id) ? "sel" : ""} ${s.gmOnly ? "gmonly" : ""}" data-k="subsector" data-id="${s.id}" style="--c:${s.color || "#9c8a5a"}">
      <polygon class="fill" points="${ptsAttr(s.poly)}"/><polygon class="edge" points="${ptsAttr(s.poly)}"/></g>`).join("");
  const sectors = A.sectors.filter(vis).map(s => {
    const d = smoothPath(s.poly);
    return `<g class="sx-sector ${isSel("sector", s.id) ? "sel" : ""}" data-k="sector" data-id="${s.id}">
      <path class="outer" d="${d}"/><path class="ticks" d="${d}"/><path class="inner" d="${d}"/><path class="hairline" d="${d}"/></g>`;
  }).join("");
  const protEng = getProtEng();
  const protSnap = protEng && (D.overlay === "protectorate" || D.overlay === "threats") ? protEng.getLiveProtectorate(A) : null;
  const corridors = protSnap?.supply?.corridorRouteIds || null;
  const supBySys  = protSnap?.supply?.bySystem || null;
  const crisisSys = new Set((protSnap?.state?.crises || []).map(c => c.sysId).filter(Boolean));
  const ov = D.overlay || "normal";

  const routes = A.routes.filter(r => nodes[r.a] && nodes[r.b] && vis(r)).map(r => {
    const a = nodes[r.a].pos, b = nodes[r.b].pos, kd = ROUTE_KINDS[r.kind] || ROUTE_KINDS.stable;
    const isCorr = ov === "protectorate" && corridors?.has(r.id);
    const dimR = ov === "protectorate" && !isCorr;
    return `<g class="sx-route r-${r.kind || "stable"} ${isSel("route", r.id) ? "sel" : ""} ${isCorr ? "corridor" : ""} ${dimR ? "dim" : ""}" data-k="route" data-id="${r.id}" style="--c:${kd.color}">
      <line class="hit" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>
      <line class="under" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>
      <line class="ln" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke-dasharray="${isCorr ? "" : kd.dash}"/></g>`;
  }).join("");

  // ── Системы: ореол, ядро, лучи у ярких; ключевые — двойное кольцо; выбор — прицел ──
  const placed = systems.filter(s => s.pos);
  const R = 5.2 * k;
  const resOverlaySvg = [];
  const sysSvg = placed.map(s => {
    const [x, y] = s.pos;
    const cls = STAR_COLOR[s.starClass] ? s.starClass : "yellowDwarf";
    const r = R * (STAR_SCALE[cls] || 1) * (s.key || s.capital ? 1.15 : 1);
    const hit = D.search && s.name.toLowerCase().includes(D.search.toLowerCase());
    const selNow = isSel("system", s.id);
    const hasCrisis = crisisSys.has(s.id);
    const sup = supBySys?.[s.id];
    const isThreat = hasCrisis || s.chaos || s.features.includes("pirateDen") || s.features.includes("warpTurbulence") || s.features.includes("illOmened");
    const resTot = Object.values(s.res || {}).reduce((acc, val) => acc + (Number(val) || 0), 0);
    const dimOv = (ov === "protectorate" && !s.prot) || (ov === "threats" && !isThreat) || (ov === "resources" && resTot <= 0);
    const parts = [`<circle class="hitc" cx="${x}" cy="${y}" r="${R * 3.4}"/>`];
    if (!s.lost) {
      parts.push(`<circle class="halo" cx="${x}" cy="${y}" r="${r * (STAR_BRIGHT.has(cls) ? 5 : 3.8)}" fill="url(#sxH-${cls})"/>`);
      if (STAR_BRIGHT.has(cls)) parts.push(`<path class="spk" d="M${x - r * 4.2} ${y}H${x + r * 4.2}M${x} ${y - r * 4.2}V${y + r * 4.2}"/>`);
      parts.push(`<circle class="core" cx="${x}" cy="${y}" r="${r * 0.78}" fill="url(#sxC-${cls})"/>`);
      if (s.nStars > 1) {
        const c2 = STAR_COLOR[s.starClasses[1]] ? s.starClasses[1] : cls;
        parts.push(`<circle class="core2" cx="${x + r * 1.5}" cy="${y - r * 1.2}" r="${r * 0.42}" fill="url(#sxC-${c2})"/>`);
      }
    } else {
      parts.push(`<circle class="core dead" cx="${x}" cy="${y}" r="${r * 0.6}"/><path class="lostx" d="M${x - r * 1.3} ${y - r * 1.3}L${x + r * 1.3} ${y + r * 1.3}M${x + r * 1.3} ${y - r * 1.3}L${x - r * 1.3} ${y + r * 1.3}"/>`);
    }
    if (s.key || s.capital) parts.push(`<circle class="kring" cx="${x}" cy="${y}" r="${r * 2.0}"/><circle class="kring2" cx="${x}" cy="${y}" r="${r * 2.55}"/>`);
    if (s.prot) parts.push(`<circle class="pring" cx="${x}" cy="${y}" r="${r * (s.key || s.capital ? 3.1 : 2.1)}"/>`);
    if (ov === "protectorate" && s.prot && sup) {
      parts.push(`<circle class="sup-ring ${sup.connected ? "" : "iso"}" cx="${x}" cy="${y}" r="${r * 3.8}" style="--sc:${sup.color}"/>`);
    }
    if (hasCrisis) parts.push(`<circle class="cr-ring" cx="${x}" cy="${y}" r="${r * 4.1}"/>`);
    if (ov === "resources" && resTot > 0) {
      resOverlaySvg.push(`<text class="sx-res-tag" x="${x}" y="${y - r * 2.6}" style="font-size:${10 * k}px">◆${resTot}</text>`);
    }
    if (isGM && s.chaos) parts.push(`<circle class="cring" cx="${x}" cy="${y}" r="${r * 2.3}"/>`);
    if (!s.discovered && isGM) parts.push(`<circle class="hring" cx="${x}" cy="${y}" r="${r * 2.8}"/>`);
    if (selNow) {
      const q = R * 3.6, L = R * 1.3;
      parts.push(`<path class="reticle" d="M${x - q} ${y - q + L}V${y - q}H${x - q + L}M${x + q - L} ${y - q}H${x + q}V${y - q + L}M${x + q} ${y + q - L}V${y + q}H${x + q - L}M${x - q + L} ${y + q}H${x - q}V${y + q - L}"/>`);
    }
    return `<g class="sx-sys ${selNow ? "sel" : ""} ${s.discovered ? "" : "undisc"} ${s.prot ? "prot" : ""} ${hit ? "hit" : ""} ${s.lost ? "lost" : ""} ${s.key || s.capital ? "key" : ""} ${dimOv ? "dim-ov" : ""}" data-k="system" data-id="${s.id}" style="--c:${STAR_COLOR[cls]}">${parts.join("")}</g>`;
  }).join("");

  // ── Подписи систем: жадная расстановка без наложений ──
  const boxes = [];
  for (const s of placed) { const p = s.pos; boxes.push([p[0] - R * 2.2, p[1] - R * 2.2, p[0] + R * 2.2, p[1] + R * 2.2]); }
  const overl = b => boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  const prio = s => (isSel("system", s.id) ? 1000 : 0) + (s.key || s.capital ? 100 : 0) + (s.prot ? 50 : 0) + (s.habitable || 0);
  const order = [...placed].sort((a, b) => prio(b) - prio(a));
  const labelSvg = [];
  for (const s of order) {
    const big = s.key || s.capital;
    const f = big ? fs * 1.1 : fs;
    const text = `${big ? "✠ " : ""}${s.name}`;
    const [x, y] = s.pos, w = text.length * f * 0.58 + f * 0.4, h = f * 1.15, gap = R * 2.3;
    const cands = [
      [x - w / 2, y + gap, "middle", x, y + gap + f * 0.85],
      [x - w / 2, y - gap - h, "middle", x, y - gap - f * 0.3],
      [x + gap, y - h / 2, "start", x + gap, y + f * 0.35],
      [x - gap - w, y - h / 2, "end", x - gap, y + f * 0.35]
    ];
    let placedL = null;
    for (const c of cands) { const b = [c[0], c[1], c[0] + w, c[1] + h]; if (!overl(b)) { placedL = c; boxes.push(b); break; } }
    const c = placedL || cands[0];
    labelSvg.push(`<text class="sx-sys-name ${placedL ? "" : "crowd"} ${isSel("system", s.id) ? "sel" : ""} ${s.discovered ? "" : "undisc"} ${s.lost ? "lost" : ""} ${big ? "key" : ""}" data-for="${s.id}" data-k="system" data-id="${s.id}" x="${c[3]}" y="${c[4]}" text-anchor="${c[2]}" style="font-size:${f}px">${esc(text)}</text>`);
  }

  // ── Подписи областей: пометки картографа, зоны, субсекторы — без наложений, кликабельны ──
  for (const l of A.labels.filter(vis)) {
    const F = (l.size || 22) * Math.max(1, k * 0.8), w = l.text.length * F * 0.72;
    boxes.push([l.x - w / 2, l.y - F, l.x + w / 2, l.y + F * 0.3]);
  }
  const areaSvg = [];
  const putArea = (cls, name, poly, color, maxFs, minFs, em, data) => {
    const lab = placeArea(name, poly, boxes, k, maxFs, minFs, em);
    if (!lab) return;
    boxes.push(lab.rect);
    areaSvg.push(`<text class="${cls}" x="${lab.x}" y="${lab.y}" style="font-size:${lab.fs}px;${color ? `--c:${color}` : ""}" data-k="${data.k}" data-id="${data.id}">${lab.lines.map((ln, i) => `<tspan x="${lab.x}" dy="${i ? lab.fs * 1.18 : 0}">${esc(ln)}</tspan>`).join("")}</text>`);
  };
  for (const z of A.zones.filter(vis)) {
    const kd = ZONE_KINDS[z.kind] || ZONE_KINDS.hazard;
    putArea(`sx-zone-name ${isSel("zone", z.id) ? "sel" : ""}`, z.name || kd.label, z.poly, kd.color, 15, 10, 0.78, { k: "zone", id: z.id });
  }
  for (const sb of A.subsectors.filter(vis)) {
    putArea(`sx-sub-name ${isSel("subsector", sb.id) ? "sel" : ""}`, sb.name, sb.poly, sb.color || "#9c8a5a", 22, 10, 1.02, { k: "subsector", id: sb.id });
  }
  const labels = A.labels.filter(vis).map(l =>
    `<text class="sx-label ${isSel("label", l.id) ? "sel" : ""}" data-k="label" data-id="${l.id}" x="${l.x}" y="${l.y}" style="font-size:${(l.size || 22) * Math.max(1, k * 0.8)}px; ${l.color ? `fill:${l.color}` : ""}">${esc(l.text)}</text>`
  ).join("");

  // ── Курс и корабли ──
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
  const fleet = fleetList(A).filter(f => f.sys && nodes[f.sys]);
  const perSys = {};
  // Анимация перехода: SMIL с begin="indefinite", запускается после вставки со
  // смещением в прошлое — перерисовка посреди полёта продолжает его, а не начинает заново.
  let jump = A.jump && Date.now() - (A.jump.at || 0) < 30000 ? A.jump : null;
  if (jump && RT.jumpSeen?.id !== jump.id) RT.jumpSeen = { id: jump.id, t0: performance.now() };
  const jPts = jump ? (jump.path || []).map(id => nodes[id]?.pos).filter(Boolean) : [];
  const jDur = 0.9 * Math.max(0, jPts.length - 1) + 0.6;
  const jEl = jump ? (performance.now() - RT.jumpSeen.t0) / 1000 : 0;
  if (!jump || jPts.length < 2 || jEl >= jDur) jump = null;
  const shipsSvg = fleet.map(f => {
    const i = (perSys[f.sys] = (perSys[f.sys] ?? -1) + 1);
    const p = nodes[f.sys].pos, ang = (-38 + i * 34) * Math.PI / 180, rr = R * (4.6 + i * 0.6);
    const x = p[0] + Math.cos(ang) * rr, y = p[1] + Math.sin(ang) * rr;
    const selS = sel.kind === "ship" && sel.id === f.id;
    const badge = rot => `<circle class="ping" r="${(R * 1.7).toFixed(2)}"/><circle class="disc" r="${(R * 1.55).toFixed(2)}"/>
      <path class="hull" transform="rotate(${rot}) scale(${(k * 0.95).toFixed(3)})" d="M8 0 L-4.5 -5 L-7.5 -2.2 L-5.6 0 L-7.5 2.2 L-4.5 5 Z"/>
      <text class="nm" x="${(R * 2.1).toFixed(2)}" y="${(R * 0.42).toFixed(2)}" style="font-size:${(10.5 * k).toFixed(3)}px">${esc(f.name)}</text>`;
    const cls = `sx-ship ${selS ? "sel" : ""} ${f.hidden ? "gmonly" : ""} r-${f.rel}`;
    if (jump && jump.ship === f.id) {
      return `<g class="${cls}" data-k="ship" data-id="${f.id}" style="--c:${f.color}"><g>${badge(0)}</g><animateMotion begin="indefinite" dur="${jDur.toFixed(2)}s" fill="freeze" calcMode="spline" keyPoints="0;1" keyTimes="0;1" keySplines=".45 0 .25 1" path="M ${jPts.map(q => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" L ")}"/></g>`;
    }
    return `<line class="sx-tether" x1="${p[0]}" y1="${p[1]}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" style="--c:${f.color}"/>
      <g class="${cls}" data-k="ship" data-id="${f.id}" style="--c:${f.color}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">
      <circle class="hit" r="${(R * 2.4).toFixed(2)}"/>${badge(-90)}</g>`;
  }).join("");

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
    + `<g class="sx-l-routes">${routes}</g><g class="sx-l-course">${courseSvg}${rulerSvg}</g><g class="sx-l-sys">${sysSvg}</g><g class="sx-l-ships">${shipsSvg}</g>`
    + `<g class="sx-l-areas">${areaSvg.join("")}</g><g class="sx-l-names">${labelSvg.join("")}${resOverlaySvg.join("")}</g><g class="sx-l-labels">${labels}</g>`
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
  const k = D.view.w / (svg.clientWidth || 1000);
  let edit = "";
  if (D.pts.length) {
    const pv = D.cursor ? [...D.pts, D.cursor] : D.pts;
    edit += `<polyline class="sx-draft" points="${ptsAttr(pv)}"/>` + D.pts.map((p, i) => `<circle class="sx-draft-pt ${i === 0 ? "first" : ""}" cx="${p[0]}" cy="${p[1]}" r="${5 * k}"/>`).join("");
  }
  if (D.routeFrom && D.cursor) {
    const a = RT.ctx?.A?.pos?.[D.routeFrom];
    if (a) edit += `<line class="sx-draft" x1="${a[0]}" y1="${a[1]}" x2="${D.cursor[0]}" y2="${D.cursor[1]}"/>`;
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
  const cam = host.querySelector(".sv-cam");
  if (cam) cam.style.transform = `translate(${RT.svCam.x}px, ${RT.svCam.y}px) scale(${RT.svCam.s})`;
  host.style.setProperty("--inv", (1 / RT.svCam.s).toFixed(4));
  // Параллакс туманности: фон сдвигается и приближается в разы слабее, чем система.
  const bg = host.querySelector(".sv-bg"), fit = svFit(host);
  host.classList.toggle("zoomed", RT.svCam.s > fit.s * 1.8);   // крупный план — подписи у всех планет
  if (bg) {
    bg.style.transform = `translate(${((RT.svCam.x - fit.x) * 0.08).toFixed(1)}px, ${((RT.svCam.y - fit.y) * 0.08).toFixed(1)}px) scale(${(1 + Math.log2(RT.svCam.s / fit.s) * 0.05).toFixed(3)})`;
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
