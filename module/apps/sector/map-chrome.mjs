// module/apps/sector/map-chrome.mjs
// Шапка картографа, панель инструментов, подсказки, картуш, тактические слои, дальномер и легенда.

import { STAR_CLASSES, STAR_CONFIGS } from "../../constants/star-system.mjs";
import { planCourse } from "../sector-fleet.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  NS, STAR_COLOR, ZONE_KINDS, ROUTE_KINDS, TOOLS, D, plural,
  isProtectorateEnabled, getActiveCampaignTabMeta, activeAtlasId, PROT_ZOOM_MIN, PROT_ZOOM_MAX, clampProtZoom,
  isRealGM, isGmView
} from "./state-storage.mjs";
import { dist, inPoly } from "./geometry.mjs";
import { activeCommandShip } from "./systems-ctx.mjs";
import { MAP_ART, ROLE_ART } from "./map-backdrop.mjs";
import { sectorEras, resolveActiveEra } from "./holo-visual.mjs";
import { undoCount, redoCount } from "./editor-shapes.mjs";
import { sysToolHint } from "./system-editor.mjs";
import { collectLocalObjectEntries } from "./archive-index.mjs";
import { isHoloAudioEnabled } from "./holo-audio.mjs";
import { isWebwayTabVisible } from "./webway-tab.mjs";

const LAYER_OPTS = [
  ["routes",     "Варп-маршруты",    "fa-route"],
  ["labels",     "Подписи и титры",  "fa-font"],
  ["subsectors", "Субсекторы",       "fa-vector-square"],
  ["zones",      "Зоны и территории", "fa-hurricane"],
  ["grid",       "Сетка астролябии", "fa-border-all"],
  ["ships",      "Корабли флота",    "fa-shuttle-space"]
];

export function renderEraBar(ctx) {
  if (!ctx?.A || D.layer !== "sector" || D.tab !== "map") return "";
  const eras = sectorEras(ctx.A);
  if (eras.length < 2) return "";
  const active = resolveActiveEra(ctx.A, D.eraId);
  return `<div class="sx-era-tabs" role="tablist" aria-label="Эпоха карты">
    ${eras.map(e => `<a class="sx-era-tab ${active?.id === e.id ? "on" : ""} ${e.nihilus ? "is-nihilus" : ""}" data-act="era-pick" data-era="${esc(e.id)}" data-tooltip="${esc(e.desc || e.label)}">
      <b>${esc(e.code || "")}</b><span>${esc(e.label || e.id)}</span>
    </a>`).join("")}
  </div>`;
}

export function renderOverlays() {
  const realGM = isRealGM();
  const gmView = isGmView();
  const audioOn = isHoloAudioEnabled();
  const audioBtn = `<a class="sx-ov-btn sx-audio-btn ${audioOn ? "on" : ""}" data-act="holo-audio-toggle" data-tooltip="${audioOn ? "Выключить фоновый звук мостика" : "Включить атмосферный звук Когитатора мостика"}"><i class="fa-solid ${audioOn ? "fa-volume-high" : "fa-volume-xmark"}"></i></a>`;
  const pviewBtn = realGM
    ? `<a class="sx-ov-btn sx-pview-ov ${D.asPlayer ? "on" : ""}" data-act="toggle-player-view" data-tooltip="${D.asPlayer ? "Режим «Вид игрока» включён — нажмите, чтобы вернуться в вид Мастера" : "Посмотреть карту сектора, систем и Паутины глазами игрока (скрывает туман, gmOnly-зоны, маршруты и тайны ГМа)"}"><i class="fa-solid ${D.asPlayer ? "fa-user-check" : "fa-eye"}"></i><span>${D.asPlayer ? "Вид игрока" : "Как игрок"}</span></a>`
    : "";
  if (D.layer === "system") {
    const wwBack = D.returnTab === "webway"
      ? `<a class="sx-ov-btn sx-tab-webway active" data-act="sys-exit" data-tooltip="Вернуться из Карманного измерения в Атлас Паутины (Esc)"><i class="fa-solid fa-dharmachakra"></i><span>← В Паутину</span></a>`
      : "";
    const baseBtns = gmView
      ? `<a class="sx-ov-btn" data-act="sys-open-generator" data-tooltip="Открыть Астрокартографический конструктор (плотность, точное число планет, газовые гиганты, миры)"><i class="fa-solid fa-wand-magic-sparkles"></i><span>Конструктор</span></a>`
        + `<a class="sx-ov-btn sx-ov-edit ${D.edit ? "on" : ""}" data-act="edit-mode" data-tooltip="${D.edit ? "Закончить редактирование системы" : "Открыть панель редактора системы справа (планеты, звёзды, спутники по ЛКМ)"}"><i class="fa-solid ${D.edit ? "fa-check" : "fa-pen-ruler"}"></i><span>${D.edit ? "Готово" : "Редактор системы"}</span></a>`
      : "";
    return wwBack + baseBtns + pviewBtn + audioBtn;
  }
  const protOn = isProtectorateEnabled();
  const OVS = [
    { k: "normal",       icon: "fa-map",                  label: "Карта" },
    protOn ? { k: "protectorate", icon: "fa-crown",       label: "Снабжение" } : null,
    { k: "factions",     icon: "fa-flag",                 label: "Фракции" },
    { k: "resources",    icon: "fa-gem",                  label: "Ресурсы" },
    { k: "threats",      icon: "fa-triangle-exclamation", label: "Угрозы" }
  ].filter(Boolean);
  const isHolo = D.engine !== "classic";
  const tacOn = !!D.holoTacMode && isHolo;
  const lay = D.layers || {};
  const layPop = D.layersOpen ? `<div class="sx-layers-pop">
    <div class="sx-lp-h"><span>СЛОИ КАРТЫ</span><a data-act="layers-reset" data-tooltip="Показать все слои">Сброс</a></div>
    ${LAYER_OPTS.map(([k, lbl, ic]) => `<label class="sx-lp-row"><input type="checkbox" data-act="layer-opt" data-layer="${k}" ${lay[k] !== false ? "checked" : ""}/><i class="fa-solid ${ic}"></i><span>${lbl}</span></label>`).join("")}
  </div>` : "";
  const editPill = gmView && D.layer === "sector"
    ? `<a class="sx-ov-btn sx-ov-edit ${D.edit ? "on" : ""}" data-act="edit-mode" data-tooltip="${D.edit ? "Закончить редактирование карты" : "Открыть студию редактирования карты (кисть, зоны, маршруты, звёзды)"}"><i class="fa-solid ${D.edit ? "fa-check" : "fa-pen-ruler"}"></i><span>${D.edit ? "Готово" : "Редактор"}</span></a>`
    : "";
  const gmBar = realGM ? `<span class="sx-ov-sep" aria-hidden="true"></span>${pviewBtn}${editPill}` : "";
  return OVS.map(o => `<a class="sx-ov-btn ${D.overlay === o.k ? "on" : ""}" data-ov="${o.k}" data-tooltip="Тактический слой: ${o.label}"><i class="fa-solid ${o.icon}"></i><span>${o.label}</span></a>`).join("")
    + `<a class="sx-ov-btn ${D.ruler ? "on" : ""}" data-act="ruler-toggle" data-tooltip="Дальномер: выберите две системы для расчёта дистанции и перелёта"><i class="fa-solid fa-ruler"></i></a>`
    + `<span class="sx-layers-wrap"><a class="sx-ov-btn ${D.layersOpen ? "on" : ""}" data-act="layers-toggle" data-tooltip="Видимость слоёв карты (маршруты, подписи, зоны, сетка)"><i class="fa-solid fa-layer-group"></i><span>Слои</span></a>${layPop}</span>`
    + (isHolo ? `<a class="sx-ov-btn sx-tac-btn ${tacOn ? "on" : ""}" data-act="holo-tac-toggle" data-tooltip="Тактический режим проектора мостика (золотой/изумрудный гололит со сканлайнами)"><i class="fa-solid fa-tower-broadcast"></i><span>Мостик</span></a>` : "")
    + audioBtn
    + `<a class="sx-ov-btn sx-engine-btn ${isHolo ? "on" : ""}" data-act="engine-toggle" data-tooltip="Переключить движок карты: 3D Гололит (WebGL2 + 2D) / Классическая карта (SVG). Все данные сектора сохраняются."><i class="fa-solid ${isHolo ? "fa-cube" : "fa-scroll"}"></i><span>${isHolo ? "3D Гололит" : "SVG Классика"}</span></a>`
    + gmBar;
}

/** Баннер активного режима «Вид игрока» поверх карты сектора / системы. */
export function renderPlayerViewBanner(ctx = null) {
  if (!isRealGM() || !D.asPlayer) return "";
  const gmOnlySector = Boolean(ctx?.activeMeta?.gmOnly);
  const warn = gmOnlySector
    ? `<span class="sx-pv-warn" data-tooltip="У самого этого сектора включён флаг «Только ГМ» — игроки не увидят его в списке секторов"><i class="fa-solid fa-eye-slash"></i>Сектор скрыт от игроков</span>`
    : "";
  return `<div class="sx-pview-banner" role="status" aria-live="polite">
    <i class="fa-solid fa-user-check"></i>
    <span><b>Вид игрока</b> · показаны только открытые системы, маршруты, зоны и разведанные объекты</span>
    ${warn}
    <a class="sx-pv-exit" data-act="toggle-player-view" data-tooltip="Вернуться в обычный режим Мастера"><i class="fa-solid fa-rotate-left"></i>Вид ГМа</a>
  </div>`;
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
  const realGM = isRealGM();
  const isGM = isGmView();
  const protOn = isProtectorateEnabled();
  const prot = protOn ? systems.filter(s => s.prot).length : 0;
  const hab = systems.reduce((n, s) => n + (s.habitable || 0), 0);
  const hidden = isGM ? systems.filter(s => !s.discovered).length : 0;
  const crest = game.settings.get(NS, "dynastyCrest") || "";
  const pickerEntries = (!isGM && ctx.activeMeta?.gmOnly && !atlases.some(e => e.id === activeAtlasId))
    ? [ctx.activeMeta, ...atlases]
    : atlases;
  const showPicker = pickerEntries.length > 1 || (isGM && pickerEntries.length >= 1);
  const titleSlot = showPicker
    ? `<div class="sx-sec-bar">
        <select class="sx-sec-pick" data-act="atlas-switch" data-tooltip="Переключить сектор">
          ${pickerEntries.map(e => `<option value="${esc(e.id)}" ${e.id === activeAtlasId ? "selected" : ""}>${esc(e.name)}${e.gmOnly ? " [ГМ]" : ""}</option>`).join("")}
        </select>
        ${isGM ? `<a class="sx-sec-add" data-act="atlas-new" data-tooltip="Создать новый сектор"><i class="fa-solid fa-plus"></i></a>` : ""}
      </div>`
    : `<b>${esc(sectorName)}</b>`;
  return `
    <div class="sx-title">
      ${crest ? `<img class="sx-crest" src="${esc(crest)}" alt=""/>` : `<span class="sx-crest-ph"><img src="${esc(MAP_ART.crestSector)}" alt=""/></span>`}
      <div class="sx-title-t"><small>Картограф сектора</small>${titleSlot}</div>
    </div>
    <div class="sx-stats">
      <span data-tooltip="Звёздных систем"><b>${systems.length}</b><small>${plural(systems.length, "система", "системы", "систем")}</small></span>
      <span data-tooltip="Субсекторов"><b>${A.subsectors.filter(s => isGM || !s.gmOnly).length}</b><small>субсект.</small></span>
      <span data-tooltip="Обитаемых миров"><b>${hab}</b><small>${plural(hab, "мир", "мира", "миров")}</small></span>
      ${prot ? `<span class="gold" data-tooltip="Систем в протекторате"><b>${prot}</b><small>протект.</small></span>` : ""}
      ${hidden ? `<span class="dim" data-tooltip="Скрыто от игроков"><b>${hidden}</b><small>скрыто</small></span>` : ""}
    </div>
    <div class="sx-search"><i class="fa-solid fa-magnifying-glass"></i><input type="text" data-f="search" placeholder="Поиск системы, объекта…" value="${esc(D.search)}" list="sx-sys-list"/>
      <datalist id="sx-sys-list">${systems.map(s => `<option value="${esc(s.name)}">`).join("")}${collectLocalObjectEntries(systems, { isGM }).map(b => `<option value="${esc(b.name)}" label="${esc(b.roleLabel)}">`).join("")}</datalist></div>
    <nav class="sx-tabs">
      ${D.tab === "webway"
        ? '<a data-tab="map" data-tooltip="Вернуться на карту сектора"><i class="fa-solid fa-arrow-left"></i>К сектору</a>'
        : `<a class="${D.tab === "map" ? "active" : ""}" data-tab="map"><i class="fa-solid fa-map"></i>Карта</a>`}
      ${isWebwayTabVisible(A) ? `<a class="sx-tab-webway ${D.tab === "webway" ? "active" : ""}" data-tab="webway" data-tooltip="Атлас и Генератор Паутины Древних"><i class="fa-solid fa-dharmachakra"></i>Паутина</a>` : ""}
      ${protOn ? (() => { const cm = getActiveCampaignTabMeta(); return `<a class="${D.tab === "prot" ? "active" : ""}" data-tab="prot" data-tooltip="${esc(cm.label)}"><i class="fa-solid ${cm.icon}"></i>${esc(cm.tabLabel)}</a>`; })() : ""}
      <a data-act="open-downtime" data-tooltip="Хаб Межсессионки и Варп-перелёта отряда"><i class="fa-solid fa-hourglass-half"></i>Перелёт</a>
    </nav>
    ${D.tab === "prot" ? (() => {
      const pz = clampProtZoom(D.protZoom);
      return `<div class="sx-prot-zoom" role="group" aria-label="Масштаб Протектората">
        <a class="sx-pz-btn ${pz <= PROT_ZOOM_MIN + 0.001 ? "is-limit" : ""}" data-act="prot-zoom" data-d="-0.1" data-tooltip="Отдалить (−10%, Ctrl + колесо вниз)"><i class="fa-solid fa-magnifying-glass-minus"></i></a>
        <a class="sx-pz-val" data-act="prot-zoom-reset" data-tooltip="Сбросить масштаб до 100% (Ctrl + 0)">${Math.round(pz * 100)}%</a>
        <a class="sx-pz-btn ${pz >= PROT_ZOOM_MAX - 0.001 ? "is-limit" : ""}" data-act="prot-zoom" data-d="0.1" data-tooltip="Приблизить (+10%, Ctrl + колесо вверх)"><i class="fa-solid fa-magnifying-glass-plus"></i></a>
      </div>`;
    })() : ""}
    ${realGM && (D.tab === "map" || D.tab === "webway") ? `<a class="sx-pview-btn ${D.asPlayer ? "on" : ""}" data-act="toggle-player-view" data-tooltip="${D.asPlayer ? "Режим «Вид игрока» включён — нажмите, чтобы вернуться в вид Мастера" : "Посмотреть карту сектора, систем и Паутины глазами игрока (скрывает туман, gmOnly-зоны, маршруты и тайны ГМа)"}"><i class="fa-solid ${D.asPlayer ? "fa-user-check" : "fa-eye"}"></i><span>${D.asPlayer ? "Вид игрока" : "Как игрок"}</span></a>` : ""}
    ${isGM && D.tab === "map" ? `<a class="sx-editbtn ${D.edit ? "on" : ""}" data-act="edit-mode" data-tooltip="${D.layer === "system" ? (D.edit ? "Закончить правку системы" : "Открыть редактор системы справа: добавление планет, звёзд, спутников по ЛКМ") : (D.edit ? "Закончить правку карты" : "Рисовать сектора, субсекторы, зоны, маршруты; расставлять системы")}"><i class="fa-solid ${D.edit ? "fa-check" : "fa-pen-ruler"}"></i>${D.edit ? "Готово" : (D.layer === "system" ? "Редактор системы" : "Редактор карты")}</a>` : ""}
    <a class="sx-close-btn" data-act="toggle" data-tooltip="Свернуть полноэкранную панель (Esc)"><i class="fa-solid fa-chevron-up"></i><span>Свернуть</span></a>
`;
}

export function renderTools(ctx = null) {
  const aid = ctx?.activeAtlasId || activeAtlasId();
  const uCnt = undoCount(aid);
  const rCnt = redoCount(aid);
  const mkTile = t => `<a class="sx-tool-tile ${D.tool === t.key ? "active" : ""} ${t.key === "erase" ? "is-danger" : ""}" data-tool="${t.key}" data-tooltip="${esc(t.label)}" data-tooltip-direction="RIGHT">
    <i class="fa-solid ${t.icon}"></i><span>${esc(t.short)}</span>${t.keycap ? `<kbd>${esc(t.keycap)}</kbd>` : ""}
  </a>`;

  const isAreaTool = ["zone", "subsector", "sector"].includes(D.tool);
  const drawMode = D.drawMode || "brush";
  const drawModeBar = isAreaTool ? `
    <div class="sx-ed-sub">
      <small>Способ рисования</small>
      <div class="sx-ed-seg">
        <a class="${drawMode === "brush" ? "on" : ""}" data-act="set-draw-mode" data-mode="brush" data-tooltip="Зажмите ЛКМ и проведите штрих по карте — идеально для узких штормов и разломов"><i class="fa-solid fa-paintbrush"></i>Кисть</a>
        <a class="${drawMode === "poly" ? "on" : ""}" data-act="set-draw-mode" data-mode="poly" data-tooltip="Кликайте вершины контура одну за другой"><i class="fa-solid fa-draw-polygon"></i>Точки</a>
        <a class="${drawMode === "oval" ? "on" : ""}" data-act="set-draw-mode" data-mode="oval" data-tooltip="Зажмите и растяните ровную овальную область"><i class="fa-regular fa-circle"></i>Овал</a>
      </div>
      ${drawMode === "brush" ? `
        <div class="sx-ed-width">
          <div class="sx-ed-wrow"><span>Ширина ленты</span><b>${Math.round(D.brushWidth || 56)} px</b></div>
          <input type="range" data-act="brush-width" min="28" max="160" step="4" value="${Math.round(D.brushWidth || 56)}"/>
          <div class="sx-ed-wpresets">
            <a class="${D.brushWidth <= 44 ? "on" : ""}" data-act="set-brush-width" data-w="38">Узкий</a>
            <a class="${D.brushWidth > 44 && D.brushWidth <= 92 ? "on" : ""}" data-act="set-brush-width" data-w="72">Средний</a>
            <a class="${D.brushWidth > 92 ? "on" : ""}" data-act="set-brush-width" data-w="128">Широкий</a>
          </div>
        </div>` : ""}
    </div>` : "";

  const zDens = Number.isFinite(Number(D.zoneDensity)) ? Math.max(0.15, Math.min(2.2, Number(D.zoneDensity))) : 1.0;
  const isTerrBrush = D.zoneKind === "territory";
  const zoneSub = D.tool === "zone"
    ? `<div class="sx-ed-sub">
        <small>Тип зоны</small>
        <div class="sx-tool-chips is-grid">${Object.entries(ZONE_KINDS).map(([k, z]) => `<a class="sx-tchip ${D.zoneKind === k ? "on" : ""}" data-act="set-zone-kind" data-kind="${esc(k)}" style="--c:${z.color}" data-tooltip="${esc(k === "territory" ? "Территория (протектораты, дома, ордены, организации)" : z.label)}"><i class="fa-solid ${z.icon}"></i><span>${esc(z.short || z.label)}</span></a>`).join("")}</div>
        <div class="sx-ed-width sx-ed-dens">
          <div class="sx-ed-wrow"><span>${isTerrBrush ? "Насыщенность границ" : "Плотность шторма"}</span><b>${Math.round(zDens * 100)}%</b></div>
          <input type="range" data-act="zone-density" min="0.15" max="2.2" step="0.05" value="${zDens.toFixed(2)}"/>
          <div class="sx-ed-wpresets">
            <a class="${zDens <= 0.5 ? "on" : ""}" data-act="set-zone-density" data-scope="brush" data-d="0.35">${isTerrBrush ? "Тонкая" : "Дымка"}</a>
            <a class="${zDens > 0.5 && zDens <= 1.3 ? "on" : ""}" data-act="set-zone-density" data-scope="brush" data-d="1.00">Норма</a>
            <a class="${zDens > 1.3 ? "on" : ""}" data-act="set-zone-density" data-scope="brush" data-d="1.75">${isTerrBrush ? "Яркая" : "Буря"}</a>
          </div>
        </div>
      </div>`
    : "";

  const routeSub = D.tool === "route"
    ? `<div class="sx-ed-sub"><small>Тип маршрута</small><div class="sx-tool-chips">${Object.entries(ROUTE_KINDS).map(([k, r]) => `<a class="sx-tchip ${D.routeKind === k ? "on" : ""}" data-act="set-route-kind" data-kind="${esc(k)}" style="--c:${r.color}" data-tooltip="${esc(r.label)}${r.note ? ` · ${esc(r.note)}` : ""}"><i class="fa-solid fa-route"></i><span>${esc(r.label)}</span><em>×${r.mult || 1}</em></a>`).join("")}</div></div>`
    : "";

  const unplaced = D.tool === "system" && ctx?.systems
    ? ctx.systems.filter(s => !s.pos).slice(0, 12)
    : [];
  const sysSub = D.tool === "system"
    ? `<div class="sx-ed-sub"><small>${unplaced.length ? `Поставить из списка (${unplaced.length})` : "Новая система"}</small>
        ${unplaced.length
          ? `<div class="sx-ed-unplaced">${unplaced.map(s => `<a class="sx-tchip ${D.placing === s.id ? "on" : ""}" data-place="${esc(s.id)}" style="--c:${s.starColor || STAR_COLOR[s.starClass] || "#e9c46a"}" data-tooltip="Нажмите и кликните по карте"><i class="fa-solid fa-sun"></i><span>${esc(s.name)}</span></a>`).join("")}</div>`
          : `<div class="sx-ed-tip">Кликните в любую точку карты, чтобы создать новую звёздную систему.</div>`}
      </div>`
    : "";

  const selShape = D.sel && ["zone", "subsector", "sector"].includes(D.sel.kind);
  const selSub = selShape
    ? `<div class="sx-ed-sub"><small>Выбранный контур</small><div class="sx-ed-qacts">
        <a class="sx-tchip" data-act="shape-dup" data-tooltip="Создать копию этой области рядом"><i class="fa-solid fa-copy"></i><span>Дубль</span></a>
        <a class="sx-tchip" data-act="shape-simplify" data-tooltip="Убрать лишние близкие точки контура"><i class="fa-solid fa-wand-sparkles"></i><span>Сгладить</span></a>
        <a class="sx-tchip is-bad" data-act="del-shape" data-tooltip="Удалить выбранную область (Delete)"><i class="fa-solid fa-trash"></i><span>Удалить</span></a>
      </div></div>`
    : "";

  return `<div class="sx-tools-hd">
      <span class="sx-tools-title"><i class="fa-solid fa-compass-drafting"></i>Редактор</span>
      <span class="sx-ed-hist">
        <a class="sx-hist-btn ${uCnt ? "" : "is-dis"}" data-act="ed-undo" data-tooltip="${uCnt ? `Отменить (${uCnt}) · Ctrl+Z` : "Нечего отменять (Ctrl+Z)"}"><i class="fa-solid fa-rotate-left"></i></a>
        <a class="sx-hist-btn ${rCnt ? "" : "is-dis"}" data-act="ed-redo" data-tooltip="${rCnt ? `Повторить (${rCnt}) · Ctrl+Y` : "Нечего повторять (Ctrl+Y)"}"><i class="fa-solid fa-rotate-right"></i></a>
      </span>
    </div>
    <div class="sx-tool-grid">${TOOLS.map(mkTile).join("")}</div>
    ${drawModeBar}${zoneSub}${routeSub}${sysSub}${selSub}
    <div class="sx-tools-grp sx-tools-util"><small>Карта</small>
      <a class="sx-tool" data-act="auto-place" data-tooltip="Расставить системы без места по их субсекторам" data-tooltip-direction="RIGHT"><i class="fa-solid fa-wand-magic-sparkles"></i><span>Авто-расстановка</span></a>
      <a class="sx-tool" data-act="relax" data-tooltip="Раздвинуть слишком тесные звёзды" data-tooltip-direction="RIGHT"><i class="fa-solid fa-up-right-and-down-left-from-center"></i><span>Разредить звёзды</span></a>
      <a class="sx-tool" data-act="edit-sector-home" data-tooltip="Название, 3D-палитра, размер карты и пресеты" data-tooltip-direction="RIGHT"><i class="fa-solid fa-sliders"></i><span>Свойства сектора</span></a>
    </div>`;
}

export function toolHint() {
  if (D.layer === "system") return sysToolHint(D.sysTool);
  if (["sector", "subsector", "zone"].includes(D.tool) && D.pts?.length) {
    const n = D.pts.length;
    const canClose = n >= 3;
    return `<span class="sx-hint-tx"><i class="fa-solid fa-draw-polygon"></i><b>Контур:</b> точек ${n}${canClose ? " · кликните по зелёной 1-й точке или Enter, чтобы замкнуть" : " · поставьте минимум 3 точки"}</span>
      <span class="sx-hint-acts">
        ${canClose ? `<button type="button" data-act="hint-finish-poly" class="go"><i class="fa-solid fa-check"></i>Замкнуть</button>` : ""}
        <button type="button" data-act="hint-undo-pt" data-tooltip="Убрать последнюю точку (Backspace)"><i class="fa-solid fa-rotate-left"></i>Назад</button>
        <button type="button" data-act="hint-cancel" class="bad" data-tooltip="Отменить (Esc)"><i class="fa-solid fa-xmark"></i>Отмена</button>
      </span>`;
  }
  if (D.tool === "route" && D.routeFrom) {
    const fromName = game.actors?.get?.(D.routeFrom)?.name || "звезды";
    return `<span class="sx-hint-tx"><i class="fa-solid fa-route"></i>Маршрут от <b>${esc(fromName)}</b> → кликните по второй звезде</span>
      <span class="sx-hint-acts"><button type="button" data-act="hint-cancel" class="bad"><i class="fa-solid fa-xmark"></i>Отмена</button></span>`;
  }
  if (D.tool === "system" && D.placing) {
    const pName = game.actors?.get?.(D.placing)?.name || "систему";
    return `<span class="sx-hint-tx"><i class="fa-solid fa-sun"></i>Кликните по карте, чтобы поставить <b>${esc(pName)}</b></span>
      <span class="sx-hint-acts"><button type="button" data-act="hint-cancel" class="bad"><i class="fa-solid fa-xmark"></i>Отмена</button></span>`;
  }
  if (D.editShape && D.tool === "select") {
    return `<span class="sx-hint-tx"><i class="fa-solid fa-bezier-curve"></i><b>Контур:</b> вершины — форма · «+» — точка · «✥» — перенос · ПКМ — удалить</span>
      <span class="sx-hint-acts">
        <button type="button" data-act="shape-dup" data-tooltip="Создать копию"><i class="fa-solid fa-copy"></i>Дубль</button>
        <button type="button" data-act="hint-done-shape" class="go"><i class="fa-solid fa-check"></i>Готово</button>
      </span>`;
  }
  const mode = D.drawMode || "brush";
  const areaHint = (what) => mode === "brush"
    ? `<b>Кисть (${what}, ${Math.round(D.brushWidth || 56)}px):</b> зажмите ЛКМ и проведите штрих · [ / ] ширина · Esc — к выбору`
    : mode === "oval"
      ? `<b>Овал (${what}):</b> зажмите ЛКМ и растяните область · Esc — к выбору`
      : `<b>По точкам (${what}):</b> кликайте вершины (мин. 3 · Enter — замкнуть) · Esc — к выбору`;
  const hints = {
    select: "<b>Выбор (V):</b> клик по области — правка контура · тяните звезду — сдвиг · Ctrl+Z — отмена",
    sector: areaHint("Сектор"),
    subsector: areaHint("Субсектор"),
    zone: areaHint(esc(ZONE_KINDS[D.zoneKind]?.label || "Зона")),
    route: `<b>Маршрут (${esc(ROUTE_KINDS[D.routeKind]?.label || "Стабильный")}):</b> кликните первую, затем вторую звезду`,
    label: "<b>Подпись (T):</b> кликните в нужную точку карты",
    system: "<b>Система (N):</b> клик по карте — новая звезда · или выберите слева",
    erase: "<b>Ластик (X):</b> клик по объекту — удалить (Ctrl+Z вернёт)"
  };
  return `<span class="sx-hint-tx"><i class="fa-solid fa-pen-ruler"></i>${hints[D.tool] || ""}</span>`;
}

export function renderCartouche(ctx) {
  const sec = ctx.A.sectors.find(x => game.user.isGM || !x.gmOnly);
  if (D.layer === "system") {
    const s = ctx.byId[D.sysId];
    const cfgLbl = STAR_CONFIGS[s?.starConfig] || s?.starConfig || "";
    const sysSub = s?.starless
      ? (s?.hasWarpRift ? "Варп-разлом в пустоте" : "Бесзвёздная система")
      : `${STAR_CLASSES[s?.starClass] || ""}${cfgLbl ? ` · ${cfgLbl}` : ""}`;
    return `<div class="sx-cart-in sys">
        <small>✠ ${esc(sec?.name || ctx.sectorName)}${s?.region ? ` › ${esc(s.region)}` : ""} ✠</small>
        <b>${esc(s?.name || "")}</b>
        <em>${esc(sysSub)}</em>
      </div>
      <a class="sx-back" data-act="sys-exit" data-tooltip="Esc · колесо назад"><i class="fa-solid fa-arrow-left-long"></i>К карте сектора</a>`;
  }
  return `<div class="sx-cart-in">
      <small>✠ Ordo Cartographica ✠</small>
      <b>${esc(sec?.name || ctx.sectorName)}</b>
      <em>${esc(sec?.subtitle || "Имперская картографическая проекция")}</em>
    </div>`;
}

export function renderFleetHelm(ctx) {
  const controllable = (ctx?.fleet || []).filter(f => f.canMove);
  if (!controllable.length) return "";
  const ship = activeCommandShip(ctx);
  if (!ship) return "";
  const isGM = !!game.user?.isGM;
  const plan = (D.plan?.ship === ship.id ? D.plan : null) || (ctx.A?.plan?.ship === ship.id ? ctx.A.plan : null);
  const shared = !!plan && plan === ctx.A?.plan;
  const where = ship.inWarp ? "В Имматериуме" : (ctx.byId?.[ship.sys]?.name || "—");
  const sysData = ship.actor?.system || {};
  const sup = Number(sysData.supplies?.value) || 0;
  const supMax = Number(sysData.derived?.supplies?.max) || Number(sysData.supplies?.max) || 6;
  const shipPicker = controllable.length > 1
    ? `<select class="sx-helm-pick" data-helm-ship data-tooltip="Переключить активный корабль">${controllable.map(f => `<option value="${esc(f.id)}" ${f.id === ship.id ? "selected" : ""}>${esc(f.name)}</option>`).join("")}</select>`
    : `<b class="sx-helm-nm">${esc(ship.name)}</b>`;

  let bodyHtml;
  if (plan) {
    const mn = plan.legs.reduce((n, l) => n + (l.est?.[0] ?? 0), 0);
    const mx = plan.legs.reduce((n, l) => n + (l.est?.[1] ?? 0), 0);
    const toName = ctx.nodes?.[plan.to]?.name || "?";
    const legsLbl = plan.legs.length > 1 ? `${plan.legs.length} отр.` : "1 отр.";
    bodyHtml = `
      <span class="sx-helm-sep" aria-hidden="true"></span>
      <span class="sx-helm-route" data-tooltip="Проложенный курс корабля">
        <i class="fa-solid fa-route"></i><b>${esc(toName)}</b><em>${legsLbl} · ${mn}–${mx} сут.</em>
      </span>
      <div class="sx-helm-acts">
        <button type="button" data-act="ship-direct" data-tooltip="${plan.direct ? "Проложить по известным маршрутам" : "Проложить напрямую без маршрутов"}"><i class="fa-solid ${plan.direct ? "fa-route" : "fa-bolt"}"></i>${plan.direct ? "По маршрутам" : "Напрямую"}</button>
        ${isGM
          ? `<button type="button" data-act="ship-exec" class="go" data-tooltip="Полный варп-переход со всеми проверками Навигатора и столкновениями"><i class="fa-solid fa-hurricane"></i>Варп-переход</button>
             ${plan.legs.length > 1 ? `<button type="button" data-act="ship-exec-one" data-tooltip="Пройти только 1-й отрезок до ближайшей промежуточной системы и остановиться"><i class="fa-solid fa-forward-step"></i>1 шаг</button>` : ""}
             <button type="button" data-act="ship-exec-free" data-tooltip="Переместить в систему назначения без бросков"><i class="fa-solid fa-location-arrow"></i>Без проверки</button>`
          : `${shared ? "" : `<button type="button" data-act="ship-send" class="go" data-tooltip="Отправить проложенный курс Мастеру"><i class="fa-solid fa-paper-plane"></i>Мастеру</button>`}
             <button type="button" data-act="ship-exec-free" data-tooltip="Перейти без проверки (при активном Мастере)"><i class="fa-solid fa-location-arrow"></i>Без проверки</button>`}
        <button type="button" data-act="ship-uncourse" class="bad icon-only" data-tooltip="Сбросить курс"><i class="fa-solid fa-xmark"></i></button>
      </div>`;
  } else {
    const coursing = D.course === ship.id;
    bodyHtml = `
      <span class="sx-helm-sep" aria-hidden="true"></span>
      <div class="sx-helm-acts">
        ${!ship.inWarp && ship.sys ? `<button type="button" data-act="helm-course" class="${coursing ? "on" : "go"}" data-tooltip="Включить режим прокладки курса (или просто кликните ПКМ по любой звезде)"><i class="fa-solid fa-route"></i>${coursing ? "Выберите звезду…" : "Проложить курс"}</button>` : ""}
        <span class="sx-helm-tip" data-tooltip="Правый клик по любой звезде мгновенно прокладывает или меняет курс корабля; перетаскивание иконки корабля перемещает его без проверки"><i class="fa-solid fa-computer-mouse"></i>ПКМ по звезде — курс</span>
      </div>`;
  }

  return `<div class="sx-helm ${plan ? "has-plan" : ""}" data-helm-id="${esc(ship.id)}">
    <div class="sx-helm-id" role="button" tabindex="0" data-act="helm-focus" data-tooltip="Выбрать корабль «${esc(ship.name)}» и центрировать камеру">
      <img class="sx-helm-ico" src="${esc(ship.img || "icons/svg/mystery-man.svg")}" alt="" decoding="async"/>
      <span class="sx-helm-tx">
        ${shipPicker}
        <small>${esc(where)} · <span class="${sup <= 1 ? "bad" : ""}">${sup}/${supMax} мес.</span></small>
      </span>
    </div>
    ${bodyHtml}
  </div>`;
}

export function renderLegend() {
  const swatchSvg = (key) => {
    if (key === "stable") {
      return `<svg width="32" height="12" viewBox="0 0 32 12"><path d="M1 6 Q16 3 31 6" fill="none" stroke="#9ee6ff" stroke-width="5.5" stroke-opacity=".28"/><path d="M1 6 Q16 3 31 6" fill="none" stroke="#ebf6ff" stroke-width="1.8"/><path d="M1 6 Q16 3 31 6" fill="none" stroke="#ffffff" stroke-width=".9"/></svg>`;
    }
    if (key === "unstable") {
      return `<svg width="32" height="12" viewBox="0 0 32 12"><path d="M1 6 Q9 2 16 6 T31 6" fill="none" stroke="#f0d492" stroke-width="5.5" stroke-opacity=".26"/><path d="M1 7 Q9 10 16 6 T31 5" fill="none" stroke="#f8e8c0" stroke-width=".9" stroke-opacity=".58"/><path d="M1 6 Q9 2 16 6 T31 6" fill="none" stroke="#fff8ea" stroke-width="1.55"/></svg>`;
    }
    if (key === "perilous") {
      return `<svg width="32" height="12" viewBox="0 0 32 12"><path d="M1 6 L7 3 L12 8 L18 2 L24 9 L31 6" fill="none" stroke="#e45248" stroke-width="6" stroke-opacity=".28"/><path d="M1 6 L8 9 L15 4 L22 10 L31 6 M12 8 L14 11 M18 2 L20 0" fill="none" stroke="#f6887a" stroke-width=".85" stroke-opacity=".68"/><path d="M1 6 L7 3 L12 8 L18 2 L24 9 L31 6" fill="none" stroke="#fff0ee" stroke-width="1.5"/></svg>`;
    }
    return `<svg width="32" height="12" viewBox="0 0 32 12"><path d="M1 6 L6 2 L11 9 L16 3 L21 10 L26 2 L31 6" fill="none" stroke="#c84c78" stroke-width="6.5" stroke-opacity=".26"/><path d="M1 6 L8 10 L14 2 L20 9 L27 3 L31 6 M9 9 L11 11 M16 3 L19 1 M22 9 L25 11" fill="none" stroke="#e89cb8" stroke-width=".8" stroke-opacity=".66"/><path d="M1 6 L6 2 L11 9 L16 3 L21 10 L26 2 L31 6" fill="none" stroke="#f6e6ee" stroke-width="1.35" stroke-dasharray="5 2.5"/></svg>`;
  };
  const routes = Object.entries(ROUTE_KINDS).map(([key, k]) => `<span>${swatchSvg(key)}${k.label}</span>`).join("");
  const stars = [
    ["yellowDwarf",   "Жёлтый карлик"],
    ["orangeDwarf",   "Оранжевый"],
    ["redDwarf",      "Красный карлик"],
    ["whiteStar",     "Белая звезда"],
    ["blueWhiteStar", "Бело-голубая"],
    ["yellowWhiteStar", "Жёлто-белая"],
    ["blueGiant",     "Голубой гигант"],
    ["greenStar",     "Зелёная звезда"],
    ["violetStar",    "Аметистовая"],
    ["darkStar",      "Тёмная звезда"],
    ["pulsar",        "Пульсар / Магнетар"],
    ["prismaticStar", "Призматическая"],
    ["blackHole",     "Чёрная дыра"],
    ["whiteHole",     "Белая дыра"],
    ["redHole",       "Красная дыра"]
  ].map(([k, l]) => `<span><i class="lg-dot${(k === "blackHole" || k === "redHole" || k === "darkStar") ? " lg-bh" : ""}" style="--c:${STAR_COLOR[k]}"></i>${l}</span>`).join("");
  const roles = [
    ["hive",     "Улей"],
    ["forge",    "Кузница"],
    ["fortress", "Крепость"],
    ["shrine",   "Святыня"],
    ["agri",     "Агримир"],
    ["beacon",   "Маяк"],
    ["shipyard", "Верфь / Порт"],
    ["pirate",   "Пираты"],
    ["xenos",    "Ксеносы"],
    ...(isGmView() ? [["chaos", "Скверна (ГМ)"]] : [])
  ].map(([k, l]) => `<span><img class="lg-role-art" src="${esc(ROLE_ART[k])}" alt=""/>${l}</span>`).join("");
  const zones = Object.entries(ZONE_KINDS).map(([k, z]) => {
    const cls = k === "void" ? " lg-void" : (k === "hazard" ? " lg-hazard" : (k === "territory" ? " lg-territory" : ""));
    return `<span><i class="lg-zone${cls}" style="--c:${z.color}"></i>${z.label}</span>`;
  }).join("");
  return `<a class="sx-leg-btn ${D.legend ? "on" : ""}" data-act="legend"><i class="fa-solid fa-scroll"></i>Условные обозначения<i class="fa-solid ${D.legend ? "fa-chevron-down" : "fa-chevron-up"}"></i></a>
    ${D.legend ? `<div class="sx-leg-body">
      <div class="sx-leg-sec"><b>Светила</b>${stars}</div>
      <div class="sx-leg-sec"><b>Специализация систем</b>${roles}</div>
      <div class="sx-leg-sec"><b>Статус и флот</b>
        <span><i class="lg-ring2"></i>✦ Ключевой мир</span>
        <span><i class="lg-ring"></i>Протекторат</span>
        <span><i class="lg-x">✕</i>Потерянный мир</span>
        <span><i class="lg-ship"></i>Корабль</span>
        ${isGmView() ? `<span><i class="lg-chaos"></i>Скверна (Мастер)</span><span><i class="lg-hidden"></i>Скрыта от игроков</span>` : ""}
      </div>
      <div class="sx-leg-sec"><b>Варп-маршруты</b>${routes}</div>
      <div class="sx-leg-sec"><b>Космические зоны</b>${zones}</div>
    </div>` : ""}`;
}
