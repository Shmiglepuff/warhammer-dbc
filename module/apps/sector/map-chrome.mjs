// module/apps/sector/map-chrome.mjs
// Шапка картографа, панель инструментов, подсказки, картуш, тактические слои, дальномер и легенда.

import { STAR_CLASSES } from "../../constants/star-system.mjs";
import { planCourse } from "../sector-fleet.mjs";
import { esc } from "../../helpers/html.mjs";
import { NS, STAR_COLOR, ZONE_KINDS, ROUTE_KINDS, TOOLS, D, plural } from "./state-storage.mjs";
import { dist, inPoly } from "./geometry.mjs";
import { MAP_ART } from "./map-backdrop.mjs";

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
  const a = D.rulerFrom ? ctx.nodes?.[D.rulerFrom] : null;
  const b = D.rulerTo ? ctx.nodes?.[D.rulerTo] : null;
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
      ${crest ? `<img class="sx-crest" src="${esc(crest)}" alt=""/>` : `<span class="sx-crest-ph"><img src="${esc(MAP_ART.crestSector)}" alt=""/></span>`}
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
  const stars = [
    ["yellowDwarf", "Жёлтый карлик"],
    ["orangeDwarf", "Оранжевый"],
    ["redDwarf",    "Красный карлик"],
    ["whiteStar",   "Белая звезда"],
    ["blueGiant",   "Голубой гигант"],
    ["redGiant",    "Красный гигант"],
    ["pulsar",      "Пульсар / Нейтр."],
    ["protostar",   "Протозвезда"],
    ["blackHole",   "Чёрная дыра"]
  ].map(([k, l]) => `<span><i class="lg-dot${k === "blackHole" ? " lg-bh" : ""}" style="--c:${STAR_COLOR[k]}"></i>${l}</span>`).join("");
  const roles = [
    ["#efd082", "fa-city",           "Улей"],
    ["#df6848", "fa-gear",           "Кузница"],
    ["#9ec2e6", "fa-shield-halved",  "Крепость"],
    ["#f6df98", "fa-sun",            "Святыня"],
    ["#88cf88", "fa-wheat-awn",      "Агримир"],
    ["#8ad4ff", "fa-eye",            "Маяк"],
    ["#dbb872", "fa-anchor",         "Верфь / Порт"],
    ["#e08448", "fa-skull-crossbones","Пираты"],
    ["#7ad47a", "fa-biohazard",      "Ксеносы"]
  ].map(([c, ico, l]) => `<span><i class="fa-solid ${ico} lg-role-ico" style="color:${c}"></i>${l}</span>`).join("");
  const zones = Object.values(ZONE_KINDS).map(z => `<span><i class="lg-zone" style="--c:${z.color}"></i>${z.label}</span>`).join("");
  return `<a class="sx-leg-btn ${D.legend ? "on" : ""}" data-act="legend"><i class="fa-solid fa-scroll"></i>Условные обозначения<i class="fa-solid ${D.legend ? "fa-chevron-down" : "fa-chevron-up"}"></i></a>
    ${D.legend ? `<div class="sx-leg-body">
      <div class="sx-leg-sec"><b>Светила</b>${stars}</div>
      <div class="sx-leg-sec"><b>Специализация систем</b>${roles}</div>
      <div class="sx-leg-sec"><b>Статус и флот</b>
        <span><i class="lg-ring2"></i>✦ Ключевой мир</span>
        <span><i class="lg-ring"></i>Протекторат</span>
        <span><i class="lg-x">✕</i>Потерянный мир</span>
        <span><i class="lg-ship"></i>Корабль</span>
        ${game.user.isGM ? `<span><i class="lg-chaos"></i>Скверна (Мастер)</span><span><i class="lg-hidden"></i>Скрыта от игроков</span>` : ""}
      </div>
      <div class="sx-leg-sec"><b>Варп-маршруты</b>${routes}</div>
      <div class="sx-leg-sec"><b>Космические зоны</b>${zones}</div>
    </div>` : ""}`;
}
