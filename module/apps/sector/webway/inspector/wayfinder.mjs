// Навигация получает только доступную текущему пользователю проекцию сети.
import { esc } from "../../../../helpers/html.mjs";
import { WEBWAY_NODE_KINDS, WEBWAY_ZONE_KINDS, CORRIDOR_WIDTHS, WEBWAY_STABILITY } from "../webway-catalog.mjs";

const icon = name => `<i class="fa-solid fa-${esc(name)}" aria-hidden="true"></i>`;
const glyph = `<svg class="ww-sigil" viewBox="0 0 44 48" fill="none" stroke="currentColor" aria-hidden="true">
  <path d="M22 1 36 25 22 47 8 25Z M22 7v34M2 25h40M6 14l16 25 16-25M6 34l16-25 16 25"/>
  <circle cx="22" cy="25" r="13"/><path d="M22 15l6 10-6 10-6-10Z" class="ww-sigil-core"/>
  <path d="m22 19 3 6-3 6-3-6Z" class="ww-sigil-stone" stroke="none"/></svg>`;
const filterGroups = {
  all: ["Все"], gates: ["Врата","webwayGate","dolmenGate","warpRift","nexus"],
  hubs: ["Города","city","hub","terminal"], special: ["Особые","special","pocket"], zones: ["Зоны"]
};
const norm = s => String(s || "").trim().toLowerCase().replaceAll("ё","е");
const nodeType = n => WEBWAY_NODE_KINDS[n.kind] || WEBWAY_NODE_KINDS.hub;
const mark = (item, kind) => {
  const def = kind === "zone" ? WEBWAY_ZONE_KINDS[item.kind] : nodeType(item);
  return `<b class="ww-way-symbol" aria-hidden="true"><i class="fa-solid ${esc(def?.icon || "fa-circle-dot")}"></i></b>`;
};
const cmd = (act, text, ic, attr="") => `<button type="button" data-wwact="${act}" ${attr}>${icon(ic)}<span>${text}</span></button>`;

export function waybar({W, view, isGM, uiState: st}) {
  const gm = isGM && !st.asPlayer, edit = gm && st.editMode && !st.pathMode;
  const mode = (act, text, ic, on) => cmd(act,text,ic,`aria-pressed="${!!on}"`);
  return `<header class="ww-waybar ww-mapbar">
    <div class="ww-way-title">${glyph}<div><strong>Паутина Древних</strong>
      <small>Узлы ${view.nodes.length}　 Коридоры ${view.edges.length}</small></div></div>
    <nav class="ww-mode-tabs" aria-label="Режим Паутины">
      ${mode("browse-webway","Обзор","compass",!edit && !st.pathMode)}
      ${mode("toggle-path-mode","Маршрут","route",st.pathMode)}
      ${gm ? mode("toggle-edit-mode","Редактор","pen-ruler",edit) : ""}
    </nav>
    <div class="ww-way-right">
      ${isGM ? cmd("toggle-as-player", st.asPlayer ? "К виду ГМ" : "Как игрок", "eye",
        `class="ww-pview-btn${st.asPlayer ? " is-on is-pview-on" : ""}"`) : ""}
      ${edit ? `<details class="ww-menu"><summary>${icon("sliders")} Карта ${icon("chevron-down")}</summary><div>
        ${cmd("open-generator","Генератор сети","wand-magic-sparkles")}
        ${cmd("export-json","Экспорт JSON","file-export")}
        ${cmd("import-json","Импорт JSON","file-import")}
        ${cmd("toggle-enabled",W.enabled === false ? "Открыть игрокам" : "Скрыть от игроков",W.enabled === false ? "eye" : "eye-slash")}
      </div></details>` : ""}
      ${cmd("enter-commorragh","Комморра","crown",'class="ww-city-gate"')}
    </div>
  </header>`;
}

export function guideResults(view, st) {
  const q = norm(st.searchQuery), route = st.pathMode;
  const group = Object.hasOwn(filterGroups, st.overviewFilter) ? st.overviewFilter : "all";
  const places = view.nodes.filter(n => !n._maskedDeadEnd && (group === "all" || filterGroups[group].slice(1).includes(n.kind))
    && norm([n.name,nodeType(n).label,n.special?.category].join(" ")).includes(q));
  const zones = route || !["all","zones"].includes(group) ? [] : (view.zones || []).filter(z =>
    norm([z.name, WEBWAY_ZONE_KINDS[z.kind]?.label].join(" ")).includes(q));
  function rows(list, kind, title) {
    if (!list.length) return "";
    const items = [...list].sort((a,b) => a.name.localeCompare(b.name,"ru")).map(n => {
      const bad = n.stability === "breached";
      const text = kind === "zone" ? WEBWAY_ZONE_KINDS[n.kind]?.label : n.special?.category || nodeType(n).short;
      const other = st.pathPicking === "from" || (!st.pathPicking && !st.pathFrom) ? st.pathTo : st.pathFrom;
      const same = route && n.id === other;
      return `<button type="button" class="ww-way-row" data-wwact="${route ? "pick-waypoint" : "select-item"}" data-kind="${kind}" data-id="${esc(n.id)}" ${same ? "disabled" : ""}>
        ${mark(n,kind)}<span>${esc(n.name)}<small>${esc(text || "Узел")}${bad ? ' <em>Прорыв</em>' : ""}${same ? " · уже выбран" : ""}</small></span>${icon("chevron-right")}
      </button>`;
    }).join("");
    return `<h4>${title}<span>${list.length}</span></h4>${items}`;
  }
  return rows(places,"node","Места") + rows(zones,"zone","Зоны") ||
    `<p>${q || group !== "all" ? "Ничего не найдено. Измените запрос или сбросьте фильтр." : "На этой карте пока нет открытых мест."}</p>${q || group !== "all" ? cmd("reset-guide","Сбросить фильтр","rotate-left") : ""}`;
}

function directory(view, st) {
  const chips = Object.entries(filterGroups).filter(([id])=>!st.pathMode || id!=="zones").map(([id,[label]]) =>
    `<button type="button" data-wwact="set-overview-filter" data-val="${id}" aria-pressed="${(st.overviewFilter || "all") === id}">${label}</button>`).join("");
  return `<div class="ww-way-search"><label>${icon("magnifying-glass")}<input type="search" data-wwsearch="1" value="${esc(st.searchQuery)}"
    placeholder="${st.pathMode ? "Найти узел" : "Название или тип места"}" aria-label="Поиск по Паутине"><kbd aria-hidden="true">/</kbd></label>
    <div class="ww-way-filters">${chips}</div></div>
    <div class="ww-way-scroll ww-overview-results">${guideResults(view,st)}</div>`;
}

function stopRow(n, edges) {
  const notes = edges?.map(e => {
    const note = e.stability === "sealed" ? "Запечатано" : e.stability === "breached" ? "Прорыв" : e.isNexusLink ? "Нексус" : "";
    const width = CORRIDOR_WIDTHS[e.widthClass]?.short || "Проход";
    return `<small>${esc(width)}${note ? ` <em class="${note === "Нексус" ? "ww-nexus" : ""}">${note}</em>` : ""}</small>`;
  }).join("") || `<small>${esc(nodeType(n).short)}</small>`;
  return `<button type="button" class="ww-way-row" data-wwact="select-item" data-kind="node" data-id="${esc(n.id)}">
    ${mark(n,"node")}<span>${esc(n.name)}${notes}</span>${icon("arrow-right")}
  </button>`;
}

function location(view, st, item, nodes) {
  const kind = st.sel.kind;
  const isNode = kind === "node";
  const type = isNode ? nodeType(item).label : kind === "edge" ? "Коридор" : "Зона";
  const status = WEBWAY_STABILITY[item.stability]?.short;
  const destinations = new Map();
  if (isNode) {
    for (const edge of view.edges) {
      if (edge.a !== item.id && edge.b !== item.id) continue;
      const neighbor = nodes.get(edge.a === item.id ? edge.b : edge.a);
      if (!neighbor) continue;
      if (!destinations.has(neighbor.id)) destinations.set(neighbor.id,[neighbor,[]]);
      destinations.get(neighbor.id)[1].push(edge);
    }
  }
  const links = kind === "edge" ? [[nodes.get(item.a)],[nodes.get(item.b)]] : [...destinations.values()];
  const title = kind === "edge" ? links.map(([n])=>n?.name).join(" ↔ ") : item.name;
  const pocket = item.kind === "pocket" && item.pocketSystemId;
  return `<div class="ww-way-scroll">
    <div class="ww-way-place">
      <small>${esc(type)}${status ? " · " + esc(status) : ""}</small>
      <h3>${esc(title)}</h3>
      ${isNode && !item._maskedDeadEnd ? cmd(pocket ? "open-pocket-3d" : "enter-diorama",pocket ? "Открыть систему" : "Войти в локацию","door-open",`class="ww-way-primary" data-id="${esc(item.id)}"`)
        + cmd("route-from-node","Маршрут отсюда","route") : ""}
      ${isNode && links.length ? cmd("toggle-neighborhood",st.localOnly ? "Вернуть всю сеть" : "Только прямые связи", "circle-nodes",`aria-pressed="${!!st.localOnly}"`) : ""}
      <div>${cmd("focus-selected","Показать","crosshairs")}${cmd("guide-dossier","Досье","book-open")}</div>
    </div>
    ${kind === "zone" ? `<p>${esc(item.desc || "Откройте досье, чтобы посмотреть условия в зоне.")}</p>` :
      `<h4>${isNode ? "Соседние узлы" : "Концы коридора"}<span>${links.length}</span></h4>
        ${links.filter(([n])=>n).map(([n,e])=>stopRow(n,e)).join("") || "<p>Нет известных переходов.</p>"}`}
  </div>`;
}

function planner(view, st, nodes, steps) {
  const from = nodes.get(st.pathFrom), to = nodes.get(st.pathTo), path = st.pathResult;
  const picking = st.pathPicking || (!from ? "from" : !to ? "to" : "");
  const endpoint = (id, label, n) => `<button type="button" data-wwact="change-waypoint" data-val="${id}" aria-pressed="${picking===id}">
    <small>${label}</small><span>${esc(n?.name || "Выберите место")}</span></button>`;
  const widths = Object.values(CORRIDOR_WIDTHS).map(d => `<button type="button" data-wwact="set-path-width" data-val="${d.key}"
    aria-pressed="${st.pathWidth === d.key}" data-tooltip="${esc(d.capacity)}">${({narrow:"Пехота",medium:"Техника",giant:"Корабли"})[d.key]}</button>`).join("");
  const message = picking ? "Укажите " + (picking === "from" ? "начало" : "цель") + " на карте или в списке."
    : !path ? "Путь недоступен. Выберите другой габарит или нажмите на название, чтобы заменить точку."
    : `Переходов ${path.hops} · Прорывов ${path.breachedCount}`;
  return `<div class="ww-way-plan">
    <div class="ww-way-ends"><div>${endpoint("from","Откуда",from)}${endpoint("to","Куда",to)}</div>
      <button type="button" data-wwact="swap-waypoints" aria-label="Поменять местами" data-tooltip="Поменять местами" ${!from||!to?"disabled":""}>${icon("arrow-down-up-across-line")}</button>
    </div>
    <div class="ww-way-filters" role="group" aria-label="Минимальная ширина коридора">${widths}</div>
    <p role="status">${message}</p>
    ${!picking && path ? cmd("frame-route","Весь путь на карте","expand") : ""}
  </div>${picking ? directory(view,st) : `<div class="ww-way-scroll">${steps || cmd("clear-path","Начать заново","rotate-left")}</div>`}`;
}

export function renderWayfinder(view, st, steps) {
  const nodes = view._nodeMap || new Map(view.nodes.map(n => [n.id,n]));
  const item = st.sel && (st.sel.kind === "node" ? nodes.get(st.sel.id) :
    (st.sel.kind === "edge" ? view.edges : view.zones)?.find(i=>i.id===st.sel.id));
  const route = st.pathMode;
  return `<section class="ww-guide">
    <div class="ww-way-head">
      ${!route && item ? cmd("back-to-overview","Все места","arrow-left") : `<strong>${icon(route ? "route" : "book-atlas")}${route ? "Маршрут" : "Указатель мест"}</strong>`}
      ${!route && !item ? cmd("guide-dossier","Сводка","chart-pie") : ""}
      ${route ? cmd("toggle-path-mode","Закрыть","xmark") : ""}
      <button type="button" data-wwact="toggle-insp-collapse" aria-label="Свернуть панель" data-tooltip="Свернуть панель">${icon("chevron-right")}</button>
    </div>
    ${route ? planner(view,st,nodes,steps) : item ? location(view,st,item,nodes) : directory(view,st)}
  </section>`;
}
