// module/apps/sector/webway/webway-inspector.mjs
// Оформление верхней ленты, левой студии «Редактор Паутины» и правого Досье Паутины
// в эстетике Призрачной Кости Аэльдари (тёплая сепия-бронза, золото, камни душ).
// Вся пользовательская строка экранируется через `esc()` (нулевой риск XSS).

import { esc } from "../../../helpers/html.mjs";
import {
  WEBWAY_NODE_KINDS, CORRIDOR_WIDTHS, WEBWAY_STABILITY, WEBWAY_OWNERS, WEBWAY_ZONE_KINDS
} from "./webway-catalog.mjs";
import { canConnectNexusLink, computeNodeConditions } from "./webway-model.mjs";
import { nodeWorldY, zoneWorldY, webwaySphereRadius } from "./webway-meshes-gl.mjs";
import {
  COMMORRAGH_FACTIONS, COMMORRAGH_STRATA, COMMORRAGH_STRATA_MAP, COMMORRAGH_LINK_TYPES,
  DIORAMA_SKY_MOODS, DIORAMA_ARCHETYPE_LABELS, DIORAMA_GLB_PRESETS, DIORAMA_QUICK_PRESETS
} from "./webway-diorama-data.mjs";
import { DIORAMA_DISTRICT_STAMPS } from "./webway-diorama-generator.mjs";

export const DIORAMA_EDITOR_TOOLS = Object.freeze([
  { key: "select", keycap: "V", icon: "fa-arrow-pointer", label: "Выбор",   tip: "Выбор и 3D-перетаскивание объектов (Alt+ЛКМ — высота Y) (V)" },
  { key: "place",  keycap: "N", icon: "fa-circle-plus",   label: "Объект",  tip: "Поставить новый 3D-объект в измерении кликом ЛКМ (N)" },
  { key: "stamp",  keycap: "B", icon: "fa-cubes",         label: "Квартал", tip: "Строитель: поставить модульный 3D-квартал из 3 связанных зданий (B)" },
  { key: "link",   keycap: "C", icon: "fa-route",         label: "Связь",   tip: "Проложить 3D-мост, цепь или туннель между объектами (C)" },
  { key: "erase",  keycap: "X", icon: "fa-eraser",        label: "Ластик",  tip: "Удалить объект кликом ЛКМ (Ctrl+Z вернёт) (X)", danger: true }
]);

export const WEBWAY_EDITOR_TOOLS = Object.freeze([
  { key: "select",    keycap: "V", icon: "fa-arrow-pointer",  label: "Выбор",      tip: "Выбор, перетаскивание узлов/зон и быстрые действия (V)" },
  { key: "node",      keycap: "N", icon: "fa-circle-plus",    label: "Узел",       tip: "Поставить новый монумент Паутины кликом ЛКМ (N)" },
  { key: "corridor",  keycap: "C", icon: "fa-route",          label: "Коридор",    tip: "Проложить коридор или цепочку переходов между узлами (C)" },
  { key: "zone",      keycap: "Z", icon: "fa-cloud",          label: "Зона",       tip: "Растянуть область стабильности, разлома или туманности (Z)" },
  { key: "stability", keycap: "S", icon: "fa-bolt",           label: "Стабильн.",  tip: "Кисть стабильности: 1 клик перекрашивает узел или коридор (S)" },
  { key: "fog",       keycap: "F", icon: "fa-eye",            label: "Туман",      tip: "Открыть/скрыть объекты от игроков и раскрыть тупики (F)" },
  { key: "erase",     keycap: "X", icon: "fa-eraser",         label: "Ластик",     tip: "Удалить узел, коридор или зону по клику (X)", danger: true }
]);

const QUICK_PALETTE_KINDS = ["webwayGate", "nexus", "city", "hub", "terminal", "pocket", "special", "deadEnd"];

const OVERVIEW_FILTERS = Object.freeze([
  { key: "all",     label: "Все" },
  { key: "gates",   label: "Врата" },
  { key: "hubs",    label: "Города/Хабы" },
  { key: "special", label: "Особые" },
  { key: "dead",    label: "Тупики" }
]);

const CANVAS_SIZE_PRESETS = Object.freeze([
  { label: "Стандарт", w: 2200, h: 2200 },
  { label: "Крупная",  w: 2800, h: 2800 },
  { label: "Лабиринт", w: 3600, h: 3600 }
]);

const fmtSigned = n => (n > 0 ? `+${n}` : `${n}`);

function matchesOverviewFilter(n, filterKey) {
  if (filterKey === "gates") return ["webwayGate", "warpRift", "dolmenGate", "nexus"].includes(n.kind);
  if (filterKey === "hubs") return ["city", "hub", "terminal"].includes(n.kind);
  if (filterKey === "special") return ["special", "pocket"].includes(n.kind);
  if (filterKey === "dead") return Boolean(n.deadEnd || n.kind === "deadEnd");
  return !n._maskedDeadEnd && n.kind !== "junction";
}

/** Верхняя реликвариевая лента управления Паутины (компактная, без горизонтального переполнения). */
export function renderWebwayTopbar({ W, view, isGM, uiState, undoLen, redoLen }) {
  const showAll = Boolean(isGM && !uiState.asPlayer);
  const stableCnt = view.nodes.filter(n => n.stability === "stable").length;
  const breachCnt = view.nodes.filter(n => n.stability === "breached").length;
  const deadCnt = showAll ? W.nodes.filter(n => n.deadEnd).length : 0;
  const editOn = Boolean(showAll && uiState.editMode !== false);
  const metricsTip = `Узлы: ${view.nodes.length} · Коридоры: ${view.edges.length} · Стабильные: ${stableCnt}${breachCnt ? ` · Нарушенные: ${breachCnt}` : ""}${deadCnt ? ` · Тупики: ${deadCnt}` : ""}`;

  const gmBtns = isGM ? `
    <span class="ww-top-sep" aria-hidden="true"></span>
    <button type="button" class="ww-btn is-primary" data-wwact="open-generator" data-tooltip="Процедурно сгенерировать сеть Паутины (врата, коридоры, лабиринт, зоны, особые территории)">
      <i class="fa-solid fa-wand-magic-sparkles"></i><span>Генератор</span>
    </button>
    ${!uiState.asPlayer ? `<button type="button" class="ww-btn ww-edit-toggle ${editOn ? "is-edit-on" : ""}" data-wwact="toggle-edit-mode" data-tooltip="${editOn ? "Свернуть левую панель Редактора Паутины" : "Открыть левую панель Редактора Паутины (узлы, коридоры, зоны, туман)"}">
      <i class="fa-solid ${editOn ? "fa-check" : "fa-pen-ruler"}"></i><span>${editOn ? "Готово" : "Редактор"}</span>
    </button>` : ""}
    <button type="button" class="ww-btn ${uiState.asPlayer ? "is-on" : ""}" data-wwact="toggle-as-player" data-tooltip="Посмотреть карту глазами игрока (скрывает нексус-линии, туман и нераскрытые тупики)">
      <i class="fa-solid ${uiState.asPlayer ? "fa-user-check" : "fa-user-secret"}"></i><span>Игрок</span>
    </button>
    <button type="button" class="ww-btn is-sm ${W.enabled !== false ? "" : "is-danger"}" data-wwact="toggle-enabled" data-tooltip="${W.enabled !== false ? "Вкладка «Паутина» открыта для игроков (нажмите, чтобы скрыть)" : "Вкладка «Паутина» скрыта от игроков (нажмите, чтобы открыть)"}">
      <i class="fa-solid ${W.enabled !== false ? "fa-eye" : "fa-eye-slash"}"></i>
    </button>
    <span class="ww-top-sep" aria-hidden="true"></span>
    <button type="button" class="ww-btn is-sm" data-wwact="undo" ${undoLen ? "" : "disabled"} data-tooltip="Отменить последнее действие (${undoLen}) · Ctrl+Z">
      <i class="fa-solid fa-rotate-left"></i>
    </button>
    <button type="button" class="ww-btn is-sm" data-wwact="redo" ${redoLen ? "" : "disabled"} data-tooltip="Повторить (${redoLen}) · Ctrl+Y">
      <i class="fa-solid fa-rotate-right"></i>
    </button>
    <span class="ww-top-sep" aria-hidden="true"></span>
    <button type="button" class="ww-btn is-sm" data-wwact="export-json" data-tooltip="Экспортировать Паутину (и привязанные системы) в JSON для переноса в другой мир">
      <i class="fa-solid fa-file-export"></i>
    </button>
    <button type="button" class="ww-btn is-sm" data-wwact="import-json" data-tooltip="Импортировать Паутину (JSON) из другого мира Foundry">
      <i class="fa-solid fa-file-import"></i>
    </button>` : "";

  const pathOn = Boolean(uiState.pathMode);
  const wDef = CORRIDOR_WIDTHS[uiState.pathWidth] || CORRIDOR_WIDTHS.narrow;

  return `<header class="ww-topbar">
    <div class="ww-brand">
      <span class="ww-brand-gem"><i class="fa-solid fa-dharmachakra"></i></span>
      <div class="ww-brand-tx">
        <b>Паутина Древних</b>
        <small>${uiState.asPlayer ? "Режим предпросмотра игрока" : (editOn ? "Редактор карты ГМа" : (isGM ? "Просмотр карты ГМа" : "Карта разведанных троп"))}</small>
      </div>
    </div>
    <div class="ww-metrics" data-tooltip="${esc(metricsTip)}">
      <span class="ww-metric-pill"><i class="ww-dot is-gold"></i>Узлы <b>${view.nodes.length}</b></span>
      <span class="ww-metric-pill"><i class="ww-dot is-ivory"></i>Коридоры <b>${view.edges.length}</b></span>
      ${breachCnt ? `<span class="ww-metric-pill is-bad"><i class="ww-dot is-bad"></i>Наруш. <b>${breachCnt}</b></span>` : `<span class="ww-metric-pill"><i class="ww-dot is-teal"></i>Стаб. <b>${stableCnt}</b></span>`}
    </div>
    <div class="ww-top-actions">
      <button type="button" class="ww-btn is-commorragh" data-wwact="enter-commorragh" data-tooltip="Открыть 3D-диораму Комморрага (6 ярусов, 34 локации, Великая Дисъюнкция)">
        <i class="fa-solid fa-crown"></i><span>Комморраг</span>
      </button>
      <button type="button" class="ww-btn ${pathOn ? "is-on" : ""}" data-wwact="toggle-path-mode" data-tooltip="Проложить кратчайший маршрут между двумя узлами с учётом габарита отряда">
        <i class="fa-solid fa-compass"></i><span>Маршрут${pathOn ? ` · ${esc(wDef.short)}` : ""}</span>
      </button>
      ${gmBtns}
    </div>
  </header>`;
}

/** Понятная 1-строчная инструкция под сеткой инструментов в левом редакторе. */
function activeToolLead(uiState, W) {
  switch (uiState.tool) {
    case "node":
      return `Кликните <b>ЛКМ</b> в любое место карты — узел встанет точно под курсором.`;
    case "corridor":
      if (uiState.corridorFrom) {
        const fromN = W?.nodes?.find(n => n.id === uiState.corridorFrom);
        return `От <b>«${esc(fromN?.name || "узла")}»</b> кликните по второму узлу (<b>ПКМ / Esc</b> — завершить).`;
      }
      return `Кликните по 1-му узлу, затем по 2-му — <b>или протяните</b> линию от узла к узлу.`;
    case "zone":
      return `<b>Кликните</b> для стандартной зоны или <b>зажмите и растяните ЛКМ</b> нужный размер.`;
    case "stability":
      return `Кликайте <b>ЛКМ</b> по любым узлам и коридорам, чтобы перекрасить их стабильность.`;
    case "fog":
      return `Кликайте <b>ЛКМ</b> по объектам: показать/скрыть от игроков. Скрытые помечены значком глаза.`;
    case "erase":
      return `Клик <b>ЛКМ</b> удаляет объект под курсором. <b>Ctrl+Z</b> всегда вернёт назад.`;
    default:
      return `<b>ЛКМ</b> — выбрать/перетащить узел · <b>Alt+ЛКМ</b> — высота 3D · <b>ПКМ</b> — вращение.`;
  }
}

/** Левая студия «Редактор Паутины» (сворачивается в тонкую вертикальную кромку). */
export function renderWebwayRail({ W = null, isGM, uiState, undoLen = 0, redoLen = 0 }) {
  if (!isGM || uiState.asPlayer) return `<aside class="ww-rail is-hidden"></aside>`;
  if (uiState.editMode === false) {
    return `<aside class="ww-rail is-collapsed">
      <a class="ww-edge-tab" data-wwact="toggle-edit-mode" data-tooltip="Открыть студию Редактора Паутины">
        <i class="fa-solid fa-pen-ruler"></i>
        <span>РЕДАКТОР</span>
        <i class="fa-solid fa-chevron-right"></i>
      </a>
    </aside>`;
  }

  const toolButtons = WEBWAY_EDITOR_TOOLS.map(t => `
    <a class="ww-tile ${uiState.tool === t.key ? "is-on" : ""} ${t.danger ? "is-bad" : ""}" data-wwtool="${esc(t.key)}" data-tooltip="${esc(t.tip)}">
      <i class="fa-solid ${esc(t.icon)}"></i><span>${esc(t.label)}</span><kbd>${esc(t.keycap)}</kbd>
    </a>`).join("");

  const newRev = uiState.newRevealed !== false;
  let subPanel = "";
  if (uiState.tool === "select") {
    const sel = uiState.sel;
    const selNode = sel?.kind === "node" ? W?.nodes?.find(n => n.id === sel.id) : null;
    const selEdge = sel?.kind === "edge" ? W?.edges?.find(e => e.id === sel.id) : null;
    const selZone = sel?.kind === "zone" ? W?.zones?.find(z => z.id === sel.id) : null;
    if (selNode || selEdge || selZone) {
      const targetName = selNode?.name || selZone?.name || "Выбранный коридор";
      const isRev = selNode ? selNode.revealed : (selEdge ? selEdge.revealed : selZone?.revealed);
      subPanel = `<section class="ww-sec is-accent">
        <div class="ww-sec-hd"><span>Выбранный объект</span><small>${selNode ? "Узел" : (selEdge ? "Коридор" : "Зона")}</small></div>
        <div class="ww-sel-name">${esc(targetName)}</div>
        <div class="ww-qacts">
          ${selNode ? `<button type="button" class="ww-btn is-sm" data-wwact="start-corridor-from" data-id="${esc(selNode.id)}" data-tooltip="Провести коридор от этого узла к другому"><i class="fa-solid fa-route"></i><span>Коридор отсюда</span></button>` : ""}
          ${selNode ? `<button type="button" class="ww-btn is-sm" data-wwact="duplicate-node" data-id="${esc(selNode.id)}" data-tooltip="Создать копию узла рядом"><i class="fa-solid fa-copy"></i><span>Дубль</span></button>` : ""}
          ${selNode ? `<button type="button" class="ww-btn is-sm" data-wwact="route-from-node" data-id="${esc(selNode.id)}" data-tooltip="Проложить маршрут от этого узла"><i class="fa-solid fa-compass"></i><span>Маршрут</span></button>` : ""}
          <button type="button" class="ww-btn is-sm" data-wwact="quick-toggle-fog" data-tooltip="Переключить видимость игрокам"><i class="fa-solid ${isRev ? "fa-eye-slash" : "fa-eye"}"></i><span>${isRev ? "Скрыть" : "Открыть"}</span></button>
          <button type="button" class="ww-btn is-sm is-danger" data-wwact="delete-selected" data-tooltip="Удалить выбранный объект (Delete)"><i class="fa-solid fa-trash"></i><span>Удалить</span></button>
        </div>
        ${(selNode || selEdge) ? `
          <div class="ww-mini-lbl">Быстрая стабильность</div>
          <div class="ww-chips">
            ${Object.values(WEBWAY_STABILITY).map(st => {
              const cur = selNode ? selNode.stability : selEdge.stability;
              return `<a class="ww-chip ${cur === st.key ? "is-on" : ""}" data-wwact="quick-set-stability" data-val="${esc(st.key)}" style="--c:${esc(st.color)}">${esc(st.short)}</a>`;
            }).join("")}
          </div>` : ""}
      </section>`;
    } else {
      subPanel = `<section class="ww-sec">
        <div class="ww-sec-hd"><span>Быстро поставить узел</span><small>клик → на карту</small></div>
        <div class="ww-tool-grid is-compact">
          ${QUICK_PALETTE_KINDS.map(key => {
            const k = WEBWAY_NODE_KINDS[key];
            if (!k) return "";
            return `<a class="ww-tile" data-wwact="quick-place-node" data-val="${esc(k.key)}" style="--c:${esc(k.color)}" data-tooltip="Выбрать кисть «${esc(k.label)}» и поставить кликом по карте">
              <i class="fa-solid ${esc(k.icon)}"></i><span>${esc(k.short)}</span>
            </a>`;
          }).join("")}
        </div>
      </section>`;
    }
  } else if (uiState.tool === "node") {
    subPanel = `<section class="ww-sec is-accent">
      <div class="ww-sec-hd"><span>Новый узел</span><small>ЛКМ на карту</small></div>
      <div class="ww-tool-grid is-compact">
        ${Object.values(WEBWAY_NODE_KINDS).map(k => `
          <a class="ww-tile ${uiState.nodeKind === k.key ? "is-on" : ""}" data-wwact="set-node-kind" data-val="${esc(k.key)}" style="--c:${esc(k.color)}" data-tooltip="${esc(k.desc)}">
            <i class="fa-solid ${esc(k.icon)}"></i><span>${esc(k.short)}</span>
          </a>`).join("")}
      </div>
      <div class="ww-mini-lbl">Стабильность</div>
      <div class="ww-chips">
        ${Object.values(WEBWAY_STABILITY).map(st => `
          <a class="ww-chip ${uiState.stability === st.key ? "is-on" : ""}" data-wwact="set-stability" data-val="${esc(st.key)}" style="--c:${esc(st.color)}">${esc(st.short)}</a>`).join("")}
      </div>
      <div class="ww-mini-lbl">Высота в 3D</div>
      <div class="ww-chips">
        ${[["auto", "Под курсор"], ["upper", "Верх"], ["mid", "Экватор"], ["lower", "Низ"]].map(([k, lbl]) => `
          <a class="ww-chip ${(uiState.nodeLayer || "auto") === k ? "is-on" : ""}" data-wwact="set-node-layer" data-val="${k}" data-tooltip="${k === "auto" ? "Ставить точно под курсор в плоскости экрана" : `Фиксировать на уровне «${lbl}»`}">${lbl}</a>`).join("")}
      </div>
      <label class="ww-field">Контроль по умолчанию
        <select data-wwact="set-node-owner">
          <option value="">— не указано —</option>
          ${Object.values(WEBWAY_OWNERS).map(o => `<option value="${esc(o.key)}" ${o.key === (uiState.nodeOwner || "") ? "selected" : ""}>${esc(o.label)}</option>`).join("")}
        </select>
      </label>
      <label class="ww-check" data-tooltip="Автоматически соединять новый узел коридором с ближайшим узлом (линия показана заранее)">
        <input type="checkbox" data-wwact="toggle-node-autolink" ${uiState.nodeAutoLink ? "checked" : ""}/>
        <span>Авто-связь с ближайшим</span>
      </label>
      <label class="ww-check" data-tooltip="Если включено, новые узлы и коридоры сразу видны игрокам без кисти Тумана">
        <input type="checkbox" data-wwact="toggle-new-revealed" ${newRev ? "checked" : ""}/>
        <span>Сразу виден игрокам</span>
      </label>
    </section>`;
  } else if (uiState.tool === "corridor") {
    const bend = Math.round(Number(uiState.corridorBend) || 0);
    const fromNode = uiState.corridorFrom ? W?.nodes?.find(n => n.id === uiState.corridorFrom) : null;
    subPanel = `<section class="ww-sec is-accent">
      <div class="ww-sec-hd"><span>Новый коридор</span><small>${fromNode ? "Шаг 2/2" : "Шаг 1/2"}</small></div>
      ${fromNode
        ? `<div class="ww-step-pill is-active"><i class="fa-solid fa-location-dot"></i><span>От: <b>${esc(fromNode.name)}</b> → кликните 2-й узел</span><a data-wwact="cancel-corridor" data-tooltip="Сбросить начальный узел"><i class="fa-solid fa-xmark"></i></a></div>`
        : `<div class="ww-step-pill"><i class="fa-solid fa-hand-pointer"></i><span>Кликните 1-й узел (или потяните А → Б)</span></div>`}
      <div class="ww-mini-lbl">Габарит коридора</div>
      <div class="ww-chips">
        ${Object.values(CORRIDOR_WIDTHS).map(cw => `
          <a class="ww-chip ${uiState.corridorWidth === cw.key ? "is-on" : ""}" data-wwact="set-corridor-width" data-val="${esc(cw.key)}" data-tooltip="${esc(cw.capacity)}">
            <i class="fa-solid ${esc(cw.icon)}"></i>${esc(cw.short)}
          </a>`).join("")}
      </div>
      <div class="ww-mini-lbl">Состояние стен</div>
      <div class="ww-chips">
        ${Object.values(WEBWAY_STABILITY).map(st => `
          <a class="ww-chip ${uiState.stability === st.key ? "is-on" : ""}" data-wwact="set-stability" data-val="${esc(st.key)}" style="--c:${esc(st.color)}">${esc(st.short)}</a>`).join("")}
      </div>
      <label class="ww-field"><span>Изгиб дуги: <b>${bend} px</b></span>
        <input type="range" data-wwact="set-corridor-bend" min="-120" max="120" step="8" value="${bend}"/>
      </label>
      <label class="ww-check" data-tooltip="После соединения А→Б следующий клик сразу продолжит тракт от Б (Esc / ПКМ — закончить)">
        <input type="checkbox" data-wwact="toggle-corridor-chain" ${uiState.corridorChain !== false ? "checked" : ""}/>
        <span>Цепочка коридоров (А→Б→В)</span>
      </label>
      <label class="ww-check" data-tooltip="Скрытая от игроков линия Нексуса — связывает ТОЛЬКО Нексус с Вратами в Паутину (без разломов и дольменов)">
        <input type="checkbox" data-wwact="toggle-nexus-brush" ${uiState.corridorNexus ? "checked" : ""}/>
        <span>Скрытая линия Нексуса</span>
      </label>
      ${!uiState.corridorNexus ? `<label class="ww-check" data-tooltip="Сразу показывать новые коридоры игрокам">
        <input type="checkbox" data-wwact="toggle-new-revealed" ${newRev ? "checked" : ""}/>
        <span>Сразу виден игрокам</span>
      </label>` : ""}
    </section>`;
  } else if (uiState.tool === "zone") {
    const rot = Number(uiState.zoneRot) || 0;
    subPanel = `<section class="ww-sec is-accent">
      <div class="ww-sec-hd"><span>Новая зона</span><small>Клик или тянуть</small></div>
      <div class="ww-tool-grid is-compact">
        ${Object.values(WEBWAY_ZONE_KINDS).map(z => `
          <a class="ww-tile ${uiState.zoneKind === z.key ? "is-on" : ""}" data-wwact="set-zone-kind" data-val="${esc(z.key)}" style="--c:${esc(z.stroke)}" data-tooltip="${esc(z.desc)}">
            <i class="fa-solid ${esc(z.icon)}"></i><span>${esc(z.short)}</span>
          </a>`).join("")}
      </div>
      <div class="ww-mini-lbl">Наклон эллипса</div>
      <div class="ww-chips">
        <a class="ww-chip ${rot < -0.1 ? "is-on" : ""}" data-wwact="set-zone-rot" data-val="-0.42">−24°</a>
        <a class="ww-chip ${Math.abs(rot) <= 0.1 ? "is-on" : ""}" data-wwact="set-zone-rot" data-val="0">0°</a>
        <a class="ww-chip ${rot > 0.1 ? "is-on" : ""}" data-wwact="set-zone-rot" data-val="0.42">+24°</a>
      </div>
      <div class="ww-mini-lbl">Уровень зоны в 3D</div>
      <div class="ww-chips">
        ${[["auto", "Под курсор"], ["upper", "Верх"], ["mid", "Экватор"], ["lower", "Низ"]].map(([k, lbl]) => `
          <a class="ww-chip ${(uiState.nodeLayer || "auto") === k ? "is-on" : ""}" data-wwact="set-node-layer" data-val="${k}">${lbl}</a>`).join("")}
      </div>
      <label class="ww-check">
        <input type="checkbox" data-wwact="toggle-zone-reveal" ${uiState.zoneReveal ? "checked" : ""}/>
        <span>Сразу видна игрокам</span>
      </label>
    </section>`;
  } else if (uiState.tool === "stability") {
    subPanel = `<section class="ww-sec is-accent">
      <div class="ww-sec-hd"><span>Кисть стабильности</span><small>1 клик</small></div>
      <div class="ww-stab-stack">
        ${Object.values(WEBWAY_STABILITY).map(st => `
          <a class="ww-stab-btn ${uiState.stability === st.key ? "is-on" : ""}" data-wwact="set-stability" data-val="${esc(st.key)}" style="--c:${esc(st.color)}">
            <i class="ww-dot" style="background:${esc(st.color)}"></i>
            <div><b>${esc(st.label)}</b><small>${esc(st.desc)}</small></div>
          </a>`).join("")}
      </div>
    </section>`;
  } else if (uiState.tool === "fog") {
    subPanel = `<section class="ww-sec is-accent">
      <div class="ww-sec-hd"><span>Кисть Тумана</span><small>Видимость</small></div>
      <div class="ww-tip-box">Скрытые от игроков узлы отмечены пунктирным кольцом и значком <b>скрыто</b>. Повторный клик по тупику раскрывает обрыв.</div>
      <div class="ww-row">
        <button type="button" class="ww-btn is-sm" data-wwact="reveal-all"><i class="fa-solid fa-eye"></i>Открыть всё</button>
        <button type="button" class="ww-btn is-sm" data-wwact="hide-all"><i class="fa-solid fa-eye-slash"></i>Скрыть всё</button>
      </div>
      <button type="button" class="ww-btn is-sm" data-wwact="reveal-dead-ends" data-tooltip="Раскрыть игрокам все уже разведанные тупики"><i class="fa-solid fa-ban"></i>Раскрыть все тупики</button>
    </section>`;
  } else if (uiState.tool === "erase") {
    subPanel = `<section class="ww-sec is-danger-sec">
      <div class="ww-sec-hd"><span>Ластик</span><small>Клик удаляет</small></div>
      <div class="ww-tip-box">Наведите на узел, коридор или зону — он подсветится красным. Клик <b>ЛКМ</b> удалит его (<b>Ctrl+Z</b> вернёт назад).</div>
    </section>`;
  }

  const cw = W?.width || 2400;
  return `<aside class="ww-rail">
    <div class="ww-rail-hd">
      <span class="ww-rail-title"><i class="fa-solid fa-compass-drafting"></i><span>Редактор</span></span>
      <span class="ww-rail-acts">
        <a class="ww-ico-btn ${undoLen ? "" : "is-dis"}" data-wwact="undo" data-tooltip="Отменить (${undoLen}) · Ctrl+Z"><i class="fa-solid fa-rotate-left"></i></a>
        <a class="ww-ico-btn ${redoLen ? "" : "is-dis"}" data-wwact="redo" data-tooltip="Повторить (${redoLen}) · Ctrl+Y"><i class="fa-solid fa-rotate-right"></i></a>
        <a class="ww-ico-btn" data-wwact="toggle-edit-mode" data-tooltip="Свернуть студию Редактора"><i class="fa-solid fa-chevron-left"></i></a>
      </span>
    </div>
    <section class="ww-sec">
      <div class="ww-sec-hd"><span>Инструменты</span><small>Клавиши</small></div>
      <div class="ww-tool-grid">${toolButtons}</div>
      <div class="ww-tool-lead">${activeToolLead(uiState, W)}</div>
    </section>
    ${subPanel}
    <details class="ww-sec ww-sec-collapse" ${!W?.nodes?.length ? "open" : ""}>
      <summary class="ww-sec-hd"><span>Генерация и операции сети</span><i class="fa-solid fa-chevron-down ww-chev"></i></summary>
      <div class="ww-ops-grid">
        <button type="button" class="ww-btn is-sm" data-wwact="open-special" data-tooltip="Сгенерировать и добавить Особую территорию (Великая Библиотека, Верфь, Порт и др.)">
          <i class="fa-solid fa-book-journal-whills"></i><span>Особая зона</span>
        </button>
        <button type="button" class="ww-btn is-sm" data-wwact="import-sector-gates" data-tooltip="Найти на карте сектора системы с вратами и перенести входы в Паутину">
          <i class="fa-solid fa-torii-gate"></i><span>Импорт врат</span>
        </button>
        <button type="button" class="ww-btn is-sm" data-wwact="auto-link-nexuses" data-tooltip="Подключить все Нексус-зоны скрытыми линиями ко всем Вратам в Паутину (строго без разломов и дольменов)">
          <i class="fa-solid fa-diagram-project"></i><span>Связать Нексусы</span>
        </button>
        <button type="button" class="ww-btn is-sm" data-wwact="sync-zone-stability" data-tooltip="Привести стабильность узлов и коридоров в соответствие с зонами на карте">
          <i class="fa-solid fa-arrows-rotate"></i><span>Синхрониз. зоны</span>
        </button>
        <button type="button" class="ww-btn is-sm" data-wwact="relax-layout" data-tooltip="Мягко раздвинуть тесно стоящие узлы в 3D-сфере">
          <i class="fa-solid fa-up-right-and-down-left-from-center"></i><span>Разредить узлы</span>
        </button>
        <button type="button" class="ww-btn is-sm" data-wwact="distribute-sphere" data-tooltip="Равномерно распределить все узлы и зоны по всему объёму 3D-шара">
          <i class="fa-solid fa-globe"></i><span>По всему шару</span>
        </button>
      </div>
      <div class="ww-mini-lbl">Масштаб поля Паутины</div>
      <div class="ww-chips">
        ${CANVAS_SIZE_PRESETS.map(p => `
          <a class="ww-chip ${Math.abs(cw - p.w) < 250 ? "is-on" : ""}" data-wwact="set-canvas-size" data-w="${p.w}" data-h="${p.h}" data-tooltip="Размер поля ${p.w}×${p.h}">${esc(p.label)}</a>`).join("")}
      </div>
      <button type="button" class="ww-btn is-sm is-danger" data-wwact="clear-webway" data-tooltip="Полностью очистить карту Паутины текущего сектора">
        <i class="fa-solid fa-trash"></i><span>Очистить карту Паутины</span>
      </button>
    </details>
  </aside>`;
}

/** Стартовая карточка на пустой карте Паутины (чтобы ГМ сразу понимал, с чего начать). */
export function renderWebwayEmptyOverlay({ isGM, asPlayer, tool }) {
  if (!isGM || asPlayer || tool !== "select") return "";
  return `<div class="ww-empty-card">
    <span class="ww-empty-gem"><i class="fa-solid fa-dharmachakra"></i></span>
    <h3>Карта Паутины сектора пуста</h3>
    <p>Сгенерируйте готовую сеть за 1 клик, перенесите врата с карты сектора или начните расставлять узлы и коридоры вручную.</p>
    <div class="ww-empty-btns">
      <button type="button" class="ww-btn is-primary" data-wwact="open-generator">
        <i class="fa-solid fa-wand-magic-sparkles"></i><span>Сгенерировать Паутину</span>
      </button>
      <button type="button" class="ww-btn" data-wwact="import-sector-gates">
        <i class="fa-solid fa-torii-gate"></i><span>Импорт врат сектора</span>
      </button>
      <button type="button" class="ww-btn" data-wwact="quick-place-node" data-val="webwayGate">
        <i class="fa-solid fa-circle-plus"></i><span>Поставить узел вручную</span>
      </button>
    </div>
  </div>`;
}

/** Отрисовка списка узлов/зон в Сводке (используется и при живом поиске без потери фокуса). */
export function renderOverviewListsHtml({ view, showAll, filterKey = "all", query = "" }) {
  const q = String(query || "").trim().toLowerCase();
  const keyNodes = view.nodes
    .filter(n => {
      if (n._maskedDeadEnd) return false;
      if (!showAll && filterKey === "dead" && !n.deadEnd) return false;
      if (!matchesOverviewFilter(n, filterKey)) return false;
      if (!q) return true;
      const kd = WEBWAY_NODE_KINDS[n.kind];
      const hay = `${n.name} ${kd?.label || ""} ${n.special?.category || ""}`.toLowerCase();
      return hay.includes(q);
    })
    .slice(0, 36);

  const zones = (view.zones || []).filter(z => {
    if (!q) return true;
    const def = WEBWAY_ZONE_KINDS[z.kind];
    return `${z.name} ${def?.label || ""}`.toLowerCase().includes(q);
  });

  const keyListHtml = keyNodes.length
    ? `<div class="ww-list">${keyNodes.map(n => {
      const kd = WEBWAY_NODE_KINDS[n.kind] || WEBWAY_NODE_KINDS.hub;
      const badge = n.special?.category || kd.short;
      const isBad = n.stability === "breached";
      return `<a class="ww-list-item ${isBad ? "is-bad-row" : ""}" data-wwact="select-item" data-kind="node" data-id="${esc(n.id)}">
        <i class="fa-solid ${esc(n.special?.icon || kd.icon)}" style="color:${esc(n.special?.color || kd.color)};width:15px;text-align:center"></i>
        <span class="ww-li-name">${esc(n.name)}</span>
        <small>${esc(badge)}</small>
      </a>`;
    }).join("")}</div>`
    : `<div class="ww-muted-note">Нет подходящих узлов.</div>`;

  const zonesHtml = zones.length
    ? `<div class="ww-list">${zones.map(z => {
      const def = WEBWAY_ZONE_KINDS[z.kind] || WEBWAY_ZONE_KINDS.breached;
      return `<a class="ww-list-item" data-wwact="select-item" data-kind="zone" data-id="${esc(z.id)}">
        <i class="fa-solid ${esc(def.icon)}" style="color:${esc(def.stroke)};width:15px;text-align:center"></i>
        <span class="ww-li-name">${esc(z.name)}</span>
        <small>Завеса ${fmtSigned(z.veilShift)} · ×${z.enemyMult}</small>
      </a>`;
    }).join("")}</div>`
    : `<div class="ww-muted-note">Особые зоны не отмечены.</div>`;

  return `<div class="ww-card">
      <div class="ww-sec-hd"><span>Узлы Паутины</span><small>${keyNodes.length}</small></div>
      ${keyListHtml}
    </div>
    <div class="ww-card">
      <div class="ww-sec-hd"><span>Зоны и разломы</span><small>${zones.length}</small></div>
      ${zonesHtml}
    </div>`;
}

/** Отрисовка сводки Паутины (когда ничего не выбрано). */
function renderOverview({ W, view, isGM, showAll, ctx, uiState = {} }) {
  const byKind = {};
  let stableN = 0, breachN = 0;
  for (const n of view.nodes) {
    byKind[n.kind] = (byKind[n.kind] || 0) + 1;
    if (n.stability === "breached") breachN++;
    else if (n.stability === "stable") stableN++;
  }
  const totStab = Math.max(1, stableN + breachN);
  const stablePct = Math.round((stableN / totStab) * 100);
  const wCounts = { narrow: 0, medium: 0, giant: 0 };
  for (const e of view.edges) if (!e.isNexusLink && wCounts[e.widthClass] !== undefined) wCounts[e.widthClass]++;

  const sectorName = ctx?.sectorName || "Сектор";
  const filterKey = uiState.overviewFilter || "all";
  const query = uiState.searchQuery || "";

  return `<div class="ww-card is-hero">
      <div class="ww-card-head">
        <span class="ww-card-ico"><i class="fa-solid fa-dharmachakra"></i></span>
        <div class="ww-card-title">
          <small>Атлас Паутины · ${esc(sectorName)}</small>
          <b>Золотая Сеть Древних</b>
        </div>
        <a class="ww-ico-btn" data-wwact="toggle-insp-collapse" data-tooltip="Свернуть панель досье"><i class="fa-solid fa-chevron-right"></i></a>
      </div>
      <div class="ww-stab-meter" data-tooltip="Соотношение стабильных и нарушенных узлов (${stablePct}% стабильно)">
        <div class="ww-stab-bar"><i style="width:${stablePct}%"></i></div>
        <div class="ww-stab-meta"><span>Стабильность сети</span><b>${stablePct}%</b></div>
      </div>
      <div class="ww-conds">
        <div class="ww-cond"><small>Узкие</small><b>${wCounts.narrow}</b></div>
        <div class="ww-cond"><small>Средние</small><b>${wCounts.medium}</b></div>
        <div class="ww-cond"><small>Гигантские</small><b>${wCounts.giant}</b></div>
      </div>
      <div class="ww-pills">
        <span class="ww-pill">Врата: ${(byKind.webwayGate || 0) + (byKind.warpRift || 0) + (byKind.dolmenGate || 0)}</span>
        <span class="ww-pill">Нексусы: ${byKind.nexus || 0}</span>
        <span class="ww-pill">Города/Хабы: ${(byKind.city || 0) + (byKind.hub || 0)}</span>
        <span class="ww-pill is-aqua">Терминалы: ${byKind.terminal || 0}</span>
        <span class="ww-pill">Карманы: ${byKind.pocket || 0}</span>
        <span class="ww-pill">Особые: ${byKind.special || 0}</span>
        ${showAll ? `<span class="ww-pill is-bad">Тупики: ${W.nodes.filter(n => n.deadEnd).length}</span>` : ""}
      </div>
      ${isGM && !W.nodes.length ? `<button type="button" class="ww-btn is-primary" data-wwact="open-generator"><i class="fa-solid fa-wand-magic-sparkles"></i>Сгенерировать Паутину сектора</button>` : ""}
      ${isGM ? `<div class="ww-row">
        <button type="button" class="ww-btn is-sm" data-wwact="export-json" data-tooltip="Выгрузить Паутину (с 3D-диорамами и вратами) в JSON-файл"><i class="fa-solid fa-file-export"></i>Экспорт</button>
        <button type="button" class="ww-btn is-sm" data-wwact="import-json" data-tooltip="Загрузить Паутину из JSON-файла другого мира"><i class="fa-solid fa-file-import"></i>Импорт</button>
      </div>` : ""}
    </div>
    <div class="ww-card is-search">
      <div class="ww-search-box">
        <i class="fa-solid fa-magnifying-glass"></i>
        <input type="text" data-wwsearch="1" placeholder="Поиск узлов и зон Паутины…" value="${esc(query)}"/>
        ${query ? `<a class="ww-search-clr" data-wwact="clear-search" data-tooltip="Очистить поиск"><i class="fa-solid fa-xmark"></i></a>` : ""}
      </div>
      <div class="ww-chips">
        ${OVERVIEW_FILTERS.filter(f => showAll || f.key !== "dead").map(f => `
          <a class="ww-chip ${filterKey === f.key ? "is-on" : ""}" data-wwact="set-overview-filter" data-val="${esc(f.key)}">${esc(f.label)}</a>`).join("")}
      </div>
    </div>
    <div class="ww-overview-results">${renderOverviewListsHtml({ view, showAll, filterKey, query })}</div>`;
}

function renderInspNavBar() {
  return `<div class="ww-insp-nav">
    <a class="ww-nav-link" data-wwact="back-to-overview"><i class="fa-solid fa-arrow-left"></i><span>К сводке</span></a>
    <span class="ww-insp-nav-r">
      <a class="ww-ico-btn" data-wwact="focus-selected" data-tooltip="Навести камеру на выбранный объект"><i class="fa-solid fa-crosshairs"></i></a>
      <a class="ww-ico-btn" data-wwact="toggle-insp-collapse" data-tooltip="Свернуть панель досье"><i class="fa-solid fa-chevron-right"></i></a>
    </span>
  </div>`;
}

/** Инспектор выбранного Узла. */
function renderNodeInspector({ W, view, node, rawNode, showAll, ctx }) {
  // Анти-спойлер для игрока: замаскированный тупик или неразведанный конец
  if (node._maskedDeadEnd && !showAll) {
    return `${renderInspNavBar()}<div class="ww-card is-hero">
      <div class="ww-card-head">
        <span class="ww-card-ico"><i class="fa-solid fa-question"></i></span>
        <div class="ww-card-title">
          <small>Неизведанный путь</small>
          <b>Неизведанный проход</b>
        </div>
      </div>
      <p class="ww-prose">
        Дальнейшее направление скрыто сияющим маревом Паутины. Чтобы узнать, ведёт ли этот коридор к хабу, вратам или обрывается тупиком, отряду придётся исследовать его лично либо найти Терминал Паутины.
      </p>
    </div>`;
  }

  const n = showAll && rawNode ? rawNode : node;
  const kd = WEBWAY_NODE_KINDS[n.kind] || WEBWAY_NODE_KINDS.hub;
  const st = WEBWAY_STABILITY[n.stability] || WEBWAY_STABILITY.stable;
  const own = n.owner ? WEBWAY_OWNERS[n.owner] : null;
  // Игроку считаем и показываем условия только по видимым ему зонам (без спойлера gmOnly/скрытых зон!)
  const cond = computeNodeConditions(showAll ? W : view, n);
  const byId = new Map(W.nodes.map(x => [x.id, x]));
  const visById = new Map(view.nodes.map(x => [x.id, x]));

  const connEdges = view.edges.filter(e => e.a === n.id || e.b === n.id);
  const allSystems = [
    ...(ctx?.systems || []),
    ...(ctx?.otherSectorUnplaced || [])
  ];
  const allStarActors = game.actors?.filter?.(a => a.type === "starSystem") || [];

  const linkedSys = n.linkedSystemId ? game.actors?.get?.(n.linkedSystemId) : null;
  const linkedWorld = n.linkedWorldId ? (ctx?.A?.worlds || []).find(w => w.id === n.linkedWorldId) : null;
  const pocketSys = n.pocketSystemId ? game.actors?.get?.(n.pocketSystemId) : null;

  // Условия в точке
  const condHtml = `<div class="ww-conds">
    <div class="ww-cond ${cond.veilShift > 0 ? "is-warn" : (cond.veilShift < 0 ? "is-ok" : "")}">
      <small>Завеса</small><b>${fmtSigned(cond.veilShift)}</b>
    </div>
    <div class="ww-cond ${cond.enemyMult > 1.1 ? "is-warn" : ""}">
      <small>Враги</small><b>×${cond.enemyMult}</b>
    </div>
    <div class="ww-cond ${cond.navMod < 0 ? "is-warn" : (cond.navMod > 0 ? "is-ok" : "")}">
      <small>Навигация</small><b>${fmtSigned(cond.navMod)}</b>
    </div>
  </div>
  ${cond.zones.length ? `<div class="ww-pills">${cond.zones.map(z => `<span class="ww-pill ${z.veilShift > 0 ? "is-bad" : ""}">${esc(z.name)}</span>`).join("")}</div>` : ""}`;

  // Блок Врат ↔ Материум
  let gateBlock = "";
  if (kd.isGate) {
    const canSeeLinkedSys = Boolean(linkedSys && (showAll || linkedSys.testUserPermission?.(game.user, 2)));
    const canSeeLinkedWorld = Boolean(linkedWorld && (showAll || !linkedWorld.gmOnly));
    const canJumpMat = canSeeLinkedSys || canSeeLinkedWorld;
    gateBlock = `<div class="ww-card">
      <div class="ww-sec-hd"><span>Выход в Материум</span></div>
      ${linkedSys ? (canSeeLinkedSys ? `<div class="ww-kv"><b>Система:</b> ${esc(linkedSys.name)}</div>` : `<div class="ww-muted-note">Ведут в неизведанную систему Материума.</div>`) : ""}
      ${linkedWorld ? (canSeeLinkedWorld ? `<div class="ww-kv"><b>Уникальные врата:</b> ${esc(linkedWorld.name)} (${linkedWorld.x}, ${linkedWorld.y})</div>` : `<div class="ww-muted-note">Ведут к скрытой точке Материума.</div>`) : ""}
      ${!linkedSys && !linkedWorld ? `<div class="ww-muted-note">Врата пока не привязаны к точке Материума.</div>` : ""}
      ${showAll ? `
        <label class="ww-field">Привязать звёздную систему сектора
          <select data-wwfield="linkedSystemId">
            <option value="">— не привязано —</option>
            ${allSystems.map(s => `<option value="${esc(s.id)}" ${s.id === n.linkedSystemId ? "selected" : ""}>${esc(s.name)}${s.pos ? "" : " (вне карты)"}</option>`).join("")}
          </select>
        </label>` : ""}
      <div class="ww-row">
        ${canJumpMat ? `<button type="button" class="ww-btn is-primary is-sm" data-wwact="jump-materium" data-id="${esc(n.id)}"><i class="fa-solid fa-arrow-up-right-from-square"></i>В Материум</button>` : ""}
        ${showAll ? `<button type="button" class="ww-btn is-sm" data-wwact="create-sector-gate" data-id="${esc(n.id)}" data-tooltip="Создать уникальные врата посреди пустоты на карте сектора"><i class="fa-solid fa-map-pin"></i>Врата на секторе</button>` : ""}
      </div>
    </div>`;
  }

  // Блок Нексус-зоны
  let nexusBlock = "";
  if (n.kind === "nexus" && showAll) {
    const nexLinks = W.edges.filter(e => e.isNexusLink && (e.a === n.id || e.b === n.id));
    nexusBlock = `<div class="ww-card">
      <div class="ww-sec-hd"><span>Нексус-связи</span><small>${nexLinks.length}</small></div>
      <div class="ww-tip-box">
        Нексус связывается скрытыми линиями <b>только с Вратами в Паутину</b> (варп-разломы и дольмены строго исключены).
      </div>
      <div class="ww-list">
        ${nexLinks.map(e => {
          const other = byId.get(e.a === n.id ? e.b : e.a);
          return other ? `<a class="ww-list-item" data-wwact="select-item" data-kind="edge" data-id="${esc(e.id)}">
            <i class="fa-solid fa-torii-gate" style="color:#e6bc58"></i>
            <span class="ww-li-name">${esc(other.name)}</span>
            <small>${e.revealed ? "видна" : "скрыта"}</small>
          </a>` : "";
        }).join("") || `<div class="ww-muted-note">Нет подключённых врат.</div>`}
      </div>
      <button type="button" class="ww-btn is-sm" data-wwact="nexus-link-all" data-id="${esc(n.id)}">
        <i class="fa-solid fa-link"></i>Подключить Врата в Паутину
      </button>
    </div>`;
  }

  // Блок Терминала Паутины
  let terminalBlock = "";
  if (n.kind === "terminal") {
    const intelE = new Set(n.intelEdgeIds || []);
    const intelN = new Set(n.intelNodeIds || []);
    const nonNexusEdges = W.edges.filter(e => !e.isNexusLink);
    terminalBlock = `<div class="ww-card">
      <div class="ww-sec-hd"><span>Терминал разведки</span><span class="ww-pill is-aqua">${intelE.size} кор. / ${intelN.size} узл.</span></div>
      ${n.intelGranted ? `<div class="ww-pill is-aqua"><i class="fa-solid fa-check"></i>Разведданные переданы игрокам</div>` : `<div class="ww-muted-note">Хранит схемы части ближайших коридоров Паутины.</div>`}
      ${showAll ? `
        <div class="ww-row three">
          <button type="button" class="ww-btn is-sm" data-wwact="term-collect" data-id="${esc(n.id)}" data-hops="1">1 шаг</button>
          <button type="button" class="ww-btn is-sm" data-wwact="term-collect" data-id="${esc(n.id)}" data-hops="2">2 шага</button>
          <button type="button" class="ww-btn is-sm" data-wwact="term-collect" data-id="${esc(n.id)}" data-hops="3">3 шага</button>
        </div>
        <div class="ww-row">
          <button type="button" class="ww-btn is-primary is-sm" data-wwact="term-grant" data-id="${esc(n.id)}">
            <i class="fa-solid fa-satellite-dish"></i>Выдать игрокам
          </button>
          <button type="button" class="ww-btn is-sm" data-wwact="term-chat" data-id="${esc(n.id)}">
            <i class="fa-solid fa-comment-dots"></i>В чат
          </button>
        </div>
        <details class="ww-details">
          <summary>Выбрать коридоры вручную (${intelE.size})</summary>
          <div class="ww-list" style="margin-top:6px">
            ${nonNexusEdges.slice(0, 40).map(e => {
              const a = byId.get(e.a), b = byId.get(e.b);
              if (!a || !b) return "";
              const checked = intelE.has(e.id);
              return `<label class="ww-list-item">
                <input type="checkbox" data-wwact="term-toggle-edge" data-id="${esc(n.id)}" data-edge="${esc(e.id)}" ${checked ? "checked" : ""}/>
                <span class="ww-li-name">${esc(a.name)} ↔ ${esc(b.name)}</span>
              </label>`;
            }).join("")}
          </div>
        </details>` : ""}
    </div>`;
  }

  // Блок Карманного измерения (интеграция с Генератором Звёздных Систем!)
  let pocketBlock = "";
  if (n.kind === "pocket") {
    const canEnterPocket = Boolean(pocketSys && (showAll || pocketSys.testUserPermission?.(game.user, 2)));
    const pBodies = canEnterPocket ? (pocketSys?.items?.filter?.(i => i.type === "celestialBody")?.length || 0) : 0;
    pocketBlock = `<div class="ww-card">
      <div class="ww-sec-hd"><span>Карманная звёздная система</span></div>
      ${pocketSys
        ? (canEnterPocket
          ? `<div class="ww-kv"><b>${esc(pocketSys.name)}</b> · небесных тел: <b>${pBodies}</b></div>`
          : `<div class="ww-muted-note">Скрытое карманное измерение (требуется допуск).</div>`)
        : `<div class="ww-muted-note">Внутренняя звёздная система ещё не создана.</div>`}
      ${showAll ? `
        <label class="ww-field">Связать существующую систему
          <select data-wwfield="pocketSystemId">
            <option value="">— нет —</option>
            ${allStarActors.map(a => `<option value="${esc(a.id)}" ${a.id === n.pocketSystemId ? "selected" : ""}>${esc(a.name)}${a.getFlag?.("warhammer-dbc", "webwayPocket") ? " [Карман]" : ""}</option>`).join("")}
          </select>
        </label>` : ""}
      <div class="ww-row">
        ${canEnterPocket ? `<button type="button" class="ww-btn is-primary is-sm" data-wwact="open-pocket-3d" data-id="${esc(n.id)}"><i class="fa-solid fa-cube"></i>3D Орбиты</button>` : ""}
        ${showAll && !pocketSys ? `<button type="button" class="ww-btn is-primary is-sm" data-wwact="gen-pocket-sys" data-id="${esc(n.id)}"><i class="fa-solid fa-wand-magic-sparkles"></i>Сгенерировать</button>` : ""}
        ${showAll && pocketSys ? `<button type="button" class="ww-btn is-sm" data-wwact="pocket-constructor" data-id="${esc(n.id)}"><i class="fa-solid fa-sliders"></i>Конструктор</button>` : ""}
        ${canEnterPocket ? `<button type="button" class="ww-btn is-sm" data-wwact="open-pocket-sheet" data-id="${esc(n.id)}"><i class="fa-solid fa-book-open"></i>Лист</button>` : ""}
      </div>
    </div>`;
  }

  // Блок Особой территории (Великая Библиотека, Верфь, Порт и др.)
  let specialBlock = "";
  if (n.kind === "special") {
    const sp = n.special;
    specialBlock = `<div class="ww-card">
      <div class="ww-sec-hd"><span>Опись Особой территории</span></div>
      ${sp ? `<div class="ww-special-box">
        <h5><i class="fa-solid ${esc(sp.icon)}" style="color:${esc(sp.color)}"></i> ${esc(sp.category)}</h5>
        ${sp.halls?.length ? `<ul class="ww-special-halls">${sp.halls.map(h => `<li>${esc(h)}</li>`).join("")}</ul>` : ""}
        ${sp.mechanics ? `<div class="ww-sp-mech"><b>Эффект:</b> ${esc(sp.mechanics)}</div>` : ""}
        ${showAll && sp.hook ? `<div class="ww-sp-hook"><b>Зацепка ГМа:</b> ${esc(sp.hook)}</div>` : ""}
      </div>` : `<div class="ww-muted-note">Опись ещё не сгенерирована.</div>`}
      ${showAll ? `<div class="ww-row">
        <button type="button" class="ww-btn is-sm" data-wwact="reroll-special" data-id="${esc(n.id)}"><i class="fa-solid fa-dice"></i>Перебросить</button>
        <button type="button" class="ww-btn is-sm" data-wwact="special-chat" data-id="${esc(n.id)}"><i class="fa-solid fa-comment-dots"></i>В чат</button>
      </div>` : ""}
    </div>`;
  }

  // Редактируемые поля ГМа
  const gmEditBlock = showAll ? `<div class="ww-card">
    <div class="ww-sec-hd"><span>Настройка узла (ГМ)</span></div>
    <label class="ww-field">Название<input type="text" data-wwfield="name" value="${esc(n.name)}"/></label>
    <div class="ww-row">
      <label class="ww-field">Тип узла
        <select data-wwfield="kind">
          ${Object.values(WEBWAY_NODE_KINDS).map(k => `<option value="${esc(k.key)}" ${k.key === n.kind ? "selected" : ""}>${esc(k.label)}</option>`).join("")}
        </select>
      </label>
      <label class="ww-field">Стабильность
        <select data-wwfield="stability">
          ${Object.values(WEBWAY_STABILITY).map(s => `<option value="${esc(s.key)}" ${s.key === n.stability ? "selected" : ""}>${esc(s.label)}</option>`).join("")}
        </select>
      </label>
    </div>
    <label class="ww-field">Контроль / Состояние
      <select data-wwfield="owner">
        <option value="">— не указано —</option>
        ${Object.values(WEBWAY_OWNERS).map(o => `<option value="${esc(o.key)}" ${o.key === n.owner ? "selected" : ""}>${esc(o.label)}</option>`).join("")}
      </select>
    </label>
    <div class="ww-row">
      <label class="ww-field">Мод. Завесы<input type="number" data-wwfield="veilMod" min="-10" max="15" step="1" value="${n.veilMod || 0}"/></label>
      <label class="ww-field">Доп. множ. врагов<input type="number" data-wwfield="enemyMod" min="-1" max="5" step="0.25" value="${n.enemyMod || 0}"/></label>
    </div>
    ${(() => {
      const zCur = Math.round(nodeWorldY(n, W));
      const zLim = Math.round(webwaySphereRadius(W) * 0.85);
      return `<label class="ww-field"><span>Высота в 3D-шаре (Y): <b>${fmtSigned(zCur)} ед.</b></span>
        <input type="range" data-wwfield="z" min="${-zLim}" max="${zLim}" step="20" value="${zCur}"/>
      </label>`;
    })()}
    <label class="ww-check"><input type="checkbox" data-wwfield="revealed" ${n.revealed ? "checked" : ""}/><span>Разведан (виден игрокам)</span></label>
    <label class="ww-check"><input type="checkbox" data-wwfield="gmOnly" ${n.gmOnly ? "checked" : ""}/><span>Скрыть полностью (только ГМ)</span></label>
    ${n.deadEnd || n.kind === "deadEnd" ? `
      <label class="ww-check is-danger-chk">
        <input type="checkbox" data-wwfield="deadEndRevealed" ${n.deadEndRevealed ? "checked" : ""}/>
        <span>Раскрыть обрыв тупика игрокам (иначе видят «?»)</span>
      </label>` : ""}
    <label class="ww-field">Описание (видят игроки)<textarea data-wwfield="notes">${esc(n.notes || "")}</textarea></label>
    <label class="ww-field">Секреты ГМа<textarea data-wwfield="gmNotes">${esc(n.gmNotes || "")}</textarea></label>
    <div class="ww-row">
      <button type="button" class="ww-btn is-sm" data-wwact="duplicate-node" data-id="${esc(n.id)}"><i class="fa-solid fa-copy"></i>Дублировать</button>
      <button type="button" class="ww-btn is-danger is-sm" data-wwact="delete-selected"><i class="fa-solid fa-trash"></i>Удалить</button>
    </div>
  </div>` : "";

  const playerNotesBlock = !showAll && n.notes
    ? `<div class="ww-card"><div class="ww-sec-hd"><span>Записи картографов</span></div><div class="ww-prose">${esc(n.notes)}</div></div>`
    : "";

  const connHtml = `<div class="ww-card">
    <div class="ww-sec-hd"><span>Примыкающие коридоры</span><small>${connEdges.length}</small></div>
    <div class="ww-list">
      ${connEdges.map(e => {
        const oid = e.a === n.id ? e.b : e.a;
        const other = showAll ? (byId.get(oid) || visById.get(oid)) : visById.get(oid);
        const wDef = CORRIDOR_WIDTHS[e.widthClass] || CORRIDOR_WIDTHS.medium;
        const eSt = WEBWAY_STABILITY[e.stability] || WEBWAY_STABILITY.stable;
        const lbl = !other || other._maskedDeadEnd ? "Неизведанный проход (?)" : (other.name || "Узел");
        return `<a class="ww-list-item" data-wwact="select-item" data-kind="edge" data-id="${esc(e.id)}">
          <i class="fa-solid ${e.isNexusLink ? "fa-link" : esc(wDef.icon)}" style="color:${esc(eSt.color)}"></i>
          <span class="ww-li-name">${esc(lbl)}</span>
          <small>${e.isNexusLink ? "Нексус" : esc(wDef.short)}</small>
        </a>`;
      }).join("") || `<div class="ww-muted-note">Нет примыкающих коридоров.</div>`}
    </div>
  </div>`;

  return `${renderInspNavBar()}<div class="ww-card is-hero">
      <div class="ww-card-head">
        <span class="ww-card-ico" style="--c:${esc(n.special?.color || kd.color)}">
          <i class="fa-solid ${esc(n.special?.icon || kd.icon)}"></i>
        </span>
        <div class="ww-card-title">
          <small>${esc(n.special?.category || kd.label)}</small>
          <b>${esc(n.name)}</b>
        </div>
      </div>
      <div class="ww-pills">
        <span class="ww-pill ${n.stability === "breached" ? "is-bad" : ""}">${esc(st.label)}</span>
        ${own ? `<span class="ww-pill">${esc(own.label)}</span>` : ""}
        ${n.deadEnd ? `<span class="ww-pill is-bad">${n.deadEndRevealed ? "Обрыв раскрыт" : "Тупик (скрыт)"}</span>` : ""}
        ${n.scoutedByTerminal ? `<span class="ww-pill is-aqua">Разведан терминалом</span>` : ""}
      </div>
      ${condHtml}
      ${(() => {
        const savedDio = W?.dioramas?.[n.id];
        const dioCount = savedDio?.nodes?.length || 0;
        const badge = dioCount ? ` (${dioCount})` : "";
        return showAll
          ? `<div class="ww-row">
              <button type="button" class="ww-btn is-enter-diorama" data-wwact="enter-diorama" data-id="${esc(n.id)}" data-tooltip="Погрузиться внутрь узла и открыть его объёмную 3D-диораму">
                <i class="fa-solid fa-dungeon"></i><span>3D-Диорама${badge}</span>
              </button>
              <button type="button" class="ww-btn is-primary" data-wwact="enter-diorama-builder" data-id="${esc(n.id)}" data-tooltip="Открыть Генератор-Строитель внутри этого узла или хаба">
                <i class="fa-solid fa-wand-magic-sparkles"></i><span>Строитель</span>
              </button>
            </div>`
          : `<button type="button" class="ww-btn is-enter-diorama" data-wwact="enter-diorama" data-id="${esc(n.id)}" data-tooltip="Погрузиться внутрь узла и открыть его объёмную 3D-диораму">
              <i class="fa-solid fa-dungeon"></i><span>Войти в узел (3D-Диорама)</span>
            </button>`;
      })()}
    </div>
    ${gateBlock}${nexusBlock}${terminalBlock}${pocketBlock}${specialBlock}${playerNotesBlock}${gmEditBlock}${connHtml}`;
}

/** Инспектор выбранного Коридора. */
function renderEdgeInspector({ W, view, edge, rawEdge, showAll }) {
  const e = showAll && rawEdge ? rawEdge : edge;
  const byId = new Map(W.nodes.map(n => [n.id, n]));
  const visById = new Map((view?.nodes || []).map(n => [n.id, n]));
  const nA = showAll ? byId.get(e.a) : visById.get(e.a);
  const nB = showAll ? byId.get(e.b) : visById.get(e.b);
  const rawA = byId.get(e.a), rawB = byId.get(e.b);
  const wDef = CORRIDOR_WIDTHS[e.widthClass] || CORRIDOR_WIDTHS.medium;
  const st = WEBWAY_STABILITY[e.stability] || WEBWAY_STABILITY.stable;
  const canNexus = canConnectNexusLink(rawA, rawB);

  const labelA = !showAll && (!nA || nA._maskedDeadEnd || (nA.deadEnd && !nA.deadEndRevealed)) ? "Неизведанный проход" : (nA?.name || "?");
  const labelB = !showAll && (!nB || nB._maskedDeadEnd || (nB.deadEnd && !nB.deadEndRevealed)) ? "Неизведанный проход" : (nB?.name || "?");

  const isBreached = e.stability === "breached";
  const isSealed = e.stability === "sealed";
  const isGiant = e.widthClass === "giant";
  const cutCol = isBreached ? "#d858ff" : (isSealed ? "#ffaa44" : (isGiant ? "#f6c453" : "#42e4f4"));
  const cutR = isGiant ? 25 : (e.widthClass === "narrow" ? 15 : 20);
  const cutStatus = isBreached ? "Разлом оболочки · Прорыв Варпа" : (isSealed ? "Огненная печать Провидцев" : "Целостная психокость · Ровный поток");
  const cutSvg = `<div class="ww-cutaway-box">
    <svg class="ww-cutaway-svg" viewBox="0 0 68 68" aria-hidden="true">
      <circle cx="34" cy="34" r="31" fill="none" stroke="rgba(226,188,98,0.34)" stroke-width="1" stroke-dasharray="4 3"/>
      ${isBreached
        ? `<polygon points="34,7 55,19 60,41 44,60 19,56 9,36 17,14" fill="rgba(168,38,216,0.16)" stroke="${cutCol}" stroke-width="2"/>
           <path d="M12,18 L30,33 L39,28 L56,50" fill="none" stroke="#ff3878" stroke-width="2"/>`
        : `<circle cx="34" cy="34" r="${cutR}" fill="rgba(56,220,240,0.12)" stroke="${cutCol}" stroke-width="2.2"/>
           <circle cx="34" cy="34" r="${Math.round(cutR * 0.62)}" fill="none" stroke="${cutCol}" stroke-opacity="0.55" stroke-width="1.2"/>
           <circle cx="34" cy="34" r="4" fill="#fff6d6"/>`}
      ${isSealed ? `<line x1="15" y1="15" x2="53" y2="53" stroke="#ffaa3c" stroke-width="2.2"/><line x1="53" y1="15" x2="15" y2="53" stroke="#ffaa3c" stroke-width="2.2"/>` : ""}
    </svg>
    <div class="ww-cutaway-meta">
      <small>Сечение психокости</small>
      <b>${esc(cutStatus)}</b>
      <span>${esc(wDef.capacity)}</span>
    </div>
  </div>`;

  return `${renderInspNavBar()}<div class="ww-card is-hero">
      <div class="ww-card-head">
        <span class="ww-card-ico" style="--c:${esc(st.color)}"><i class="fa-solid ${e.isNexusLink ? "fa-link" : esc(wDef.icon)}"></i></span>
        <div class="ww-card-title">
          <small>${e.isNexusLink ? "Скрытая Нексус-линия" : `Коридор · ${esc(wDef.label)}`}</small>
          <b>${esc(labelA)} ↔ ${esc(labelB)}</b>
        </div>
      </div>
      <div class="ww-pills">
        <span class="ww-pill">${esc(wDef.label)}</span>
        <span class="ww-pill ${e.stability === "breached" ? "is-bad" : ""}">${esc(st.label)}</span>
        ${e.scoutedByTerminal ? `<span class="ww-pill is-aqua">Разведан терминалом</span>` : ""}
      </div>
      ${cutSvg}
      <div class="ww-prose">${esc(st.desc)}</div>
      ${!showAll && e.notes ? `<div class="ww-prose">${esc(e.notes)}</div>` : ""}
    </div>
    ${showAll ? `<div class="ww-card">
      <div class="ww-sec-hd"><span>Настройка коридора (ГМ)</span></div>
      <div class="ww-row">
        <label class="ww-field">Габарит
          <select data-wwfield="widthClass">
            ${Object.values(CORRIDOR_WIDTHS).map(cw => `<option value="${esc(cw.key)}" ${cw.key === e.widthClass ? "selected" : ""}>${esc(cw.label)}</option>`).join("")}
          </select>
        </label>
        <label class="ww-field">Стабильность
          <select data-wwfield="stability">
            ${Object.values(WEBWAY_STABILITY).map(s => `<option value="${esc(s.key)}" ${s.key === e.stability ? "selected" : ""}>${esc(s.label)}</option>`).join("")}
          </select>
        </label>
      </div>
      <label class="ww-field"><span>Изгиб дуги: <b>${Math.round(e.bend || 0)} px</b></span>
        <input type="range" data-wwfield="bend" min="-140" max="140" step="4" value="${Math.round(e.bend || 0)}"/>
      </label>
      <label class="ww-check" ${canNexus ? "" : `style="opacity:0.5" data-tooltip="Нексус-линия возможна только между Нексусом и Вратами в Паутину (без варп-разломов и дольменов)"`}>
        <input type="checkbox" data-wwfield="isNexusLink" ${e.isNexusLink ? "checked" : ""} ${canNexus ? "" : "disabled"}/>
        <span>Скрытая линия Нексуса</span>
      </label>
      <label class="ww-check"><input type="checkbox" data-wwfield="revealed" ${e.revealed ? "checked" : ""}/><span>Разведан (виден игрокам)</span></label>
      <label class="ww-check"><input type="checkbox" data-wwfield="gmOnly" ${e.gmOnly ? "checked" : ""}/><span>Только ГМ</span></label>
      <label class="ww-field">Заметки<textarea data-wwfield="notes">${esc(e.notes || "")}</textarea></label>
      <button type="button" class="ww-btn is-danger is-sm" data-wwact="delete-selected"><i class="fa-solid fa-trash"></i>Удалить коридор</button>
    </div>` : ""}`;
}

/** Инспектор выбранной Зоны Паутины. */
function renderZoneInspector({ W, view, zone, rawZone, showAll }) {
  const z = showAll && rawZone ? rawZone : zone;
  const def = WEBWAY_ZONE_KINDS[z.kind] || WEBWAY_ZONE_KINDS.breached;
  const zElev = Math.round(zoneWorldY(z, view?.nodes || [], W));
  const zLim = Math.round(webwaySphereRadius(W) * 0.80);

  return `${renderInspNavBar()}<div class="ww-card is-hero">
      <div class="ww-card-head">
        <span class="ww-card-ico" style="--c:${esc(def.stroke)}"><i class="fa-solid ${esc(def.icon)}"></i></span>
        <div class="ww-card-title">
          <small>${esc(def.label)}</small>
          <b>${esc(z.name)}</b>
        </div>
      </div>
      <div class="ww-conds">
        <div class="ww-cond ${z.veilShift > 0 ? "is-warn" : (z.veilShift < 0 ? "is-ok" : "")}"><small>Завеса</small><b>${fmtSigned(z.veilShift)}</b></div>
        <div class="ww-cond ${z.enemyMult > 1.1 ? "is-warn" : ""}"><small>Враги</small><b>×${z.enemyMult}</b></div>
        <div class="ww-cond ${z.navMod < 0 ? "is-warn" : ""}"><small>Навигация</small><b>${fmtSigned(z.navMod)}</b></div>
      </div>
      <div class="ww-prose">${esc(z.desc || def.desc)}</div>
    </div>
    ${showAll ? `<div class="ww-card">
      <div class="ww-sec-hd"><span>Настройка зоны (ГМ)</span></div>
      <label class="ww-field">Название<input type="text" data-wwfield="name" value="${esc(z.name)}"/></label>
      <label class="ww-field">Тип зоны
        <select data-wwfield="kind">
          ${Object.values(WEBWAY_ZONE_KINDS).map(k => `<option value="${esc(k.key)}" ${k.key === z.kind ? "selected" : ""}>${esc(k.label)}</option>`).join("")}
        </select>
      </label>
      <div class="ww-row">
        <label class="ww-field">Ширина (Rx)<input type="number" data-wwfield="rx" min="70" max="900" step="10" value="${Math.round(z.rx)}"/></label>
        <label class="ww-field">Высота (Ry)<input type="number" data-wwfield="ry" min="60" max="700" step="10" value="${Math.round(z.ry)}"/></label>
      </div>
      <label class="ww-field"><span>Ярус зоны в 3D-шаре (Y): <b>${fmtSigned(zElev)} ед.</b></span>
        <input type="range" data-wwfield="z" min="${-zLim}" max="${zLim}" step="20" value="${zElev}"/>
      </label>
      <div class="ww-row three">
        <label class="ww-field">Завеса<input type="number" data-wwfield="veilShift" min="-8" max="12" step="1" value="${z.veilShift}"/></label>
        <label class="ww-field">Враги ×<input type="number" data-wwfield="enemyMult" min="0.25" max="5" step="0.25" value="${z.enemyMult}"/></label>
        <label class="ww-field">Навиг.<input type="number" data-wwfield="navMod" min="-60" max="30" step="5" value="${z.navMod}"/></label>
      </div>
      <label class="ww-check"><input type="checkbox" data-wwfield="revealed" ${z.revealed ? "checked" : ""}/><span>Видна игрокам</span></label>
      <label class="ww-check"><input type="checkbox" data-wwfield="gmOnly" ${z.gmOnly ? "checked" : ""}/><span>Только ГМ</span></label>
      <label class="ww-field">Описание<textarea data-wwfield="desc">${esc(z.desc || "")}</textarea></label>
      <button type="button" class="ww-btn is-danger is-sm" data-wwact="delete-selected"><i class="fa-solid fa-trash"></i>Удалить зону</button>
    </div>` : ""}`;
}

/** Главная точка рендера правого Инспектора («Досье Паутины»). */
export function renderWebwayInspector({ W, view, sel, isGM, asPlayer, ctx, uiState = {} }) {
  if (uiState.inspCollapsed) {
    return `<a class="ww-edge-tab is-right" data-wwact="toggle-insp-collapse" data-tooltip="Развернуть Досье Паутины">
      <i class="fa-solid fa-chevron-left"></i>
      <span>ДОСЬЕ</span>
      <i class="fa-solid fa-book-open"></i>
    </a>`;
  }
  const showAll = Boolean(isGM && !asPlayer);
  if (sel?.kind === "node") {
    const vNode = view.nodes.find(n => n.id === sel.id);
    const rNode = W.nodes.find(n => n.id === sel.id);
    if (vNode) return renderNodeInspector({ W, view, node: vNode, rawNode: rNode, showAll, ctx });
  } else if (sel?.kind === "edge") {
    const vEdge = view.edges.find(e => e.id === sel.id);
    const rEdge = W.edges.find(e => e.id === sel.id);
    if (vEdge) return renderEdgeInspector({ W, view, edge: vEdge, rawEdge: rEdge, showAll });
  } else if (sel?.kind === "zone") {
    const vZone = view.zones.find(z => z.id === sel.id);
    const rZone = W.zones.find(z => z.id === sel.id);
    if (vZone) return renderZoneInspector({ W, view, zone: vZone, rawZone: rZone, showAll });
  }
  return renderOverview({ W, view, isGM, showAll, ctx, uiState });
}

/** Сгруппированные `<option>` всех 33 3D-моделей (GLB) для редактора измерений. */
function renderGlbSelectOptions(selectedFile = "") {
  const groups = new Map();
  for (const p of DIORAMA_GLB_PRESETS) {
    if (!groups.has(p.group)) groups.set(p.group, []);
    groups.get(p.group).push(p);
  }
  let hasSel = false;
  let html = "";
  for (const [grp, items] of groups.entries()) {
    const opts = items.map(p => {
      const sel = p.file === selectedFile;
      if (sel) hasSel = true;
      return `<option value="${esc(p.file)}" ${sel ? "selected" : ""}>${esc(p.label)}</option>`;
    }).join("");
    html += `<optgroup label="${esc(grp)}">${opts}</optgroup>`;
  }
  if (selectedFile && !hasSel) {
    html = `<option value="${esc(selectedFile)}" selected>${esc(selectedFile)}</option>${html}`;
  }
  return html;
}

function activeDioramaToolLead(uiState, data) {
  switch (uiState.dioramaTool) {
    case "place":
      return `Кликните <b>ЛКМ</b> в нужное место — объект встанет на выбранном ярусе точно под курсором.`;
    case "stamp": {
      const st = DIORAMA_DISTRICT_STAMPS.find(s => s.key === uiState.dioramaStampKey) || DIORAMA_DISTRICT_STAMPS[0];
      return `Квартал <b>«${esc(st?.label || "Комплекс")}»</b>: клик <b>ЛКМ</b> в 3D ставит сразу ${st?.pieces?.length || 3} связанных здания.`;
    }
    case "link":
      if (uiState.dioramaLinkFrom) {
        const fromN = data?.nodes?.find(n => n.id === uiState.dioramaLinkFrom);
        return `От <b>«${esc(fromN?.name || "объекта")}»</b> кликните 2-й объект (<b>ПКМ / Esc</b> — отмена).`;
      }
      return `Кликните 1-й объект, затем 2-й — <b>или протяните</b> мост А → Б.`;
    case "erase":
      return `Клик <b>ЛКМ</b> по объекту удаляет его вместе со связями. <b>Ctrl+Z</b> вернёт назад.`;
    default:
      return `<b>ЛКМ</b> — выбрать/перетащить · <b>Alt+ЛКМ</b> — высота Y · <b>ЛКМ по пустому</b> — орбита.`;
  }
}

/** Верхняя панель навигации Уровня 2 (3D-Диорама Комморрага / узла Паутины). */
export function renderDioramaTopbar({ data, isGM = false, uiState = {}, undoLen = 0, redoLen = 0 }) {
  const title = data?.title || "Комморраг — Тёмный Город Паутины";
  const sub = data?.subtitle || "3D-диорама узла Паутины";
  const dysjOn = Boolean(uiState.dioramaDysjunction);
  const lblOn = uiState.dioramaShowLabels !== false;
  const terrOn = Boolean(uiState.dioramaShowTerritories);
  const editOn = Boolean(isGM && !uiState.asPlayer && uiState.dioramaEditMode);
  const nCnt = data?.nodes?.length || 0;
  const lCnt = data?.links?.length || 0;

  const gmBtns = isGM ? `
      <span class="ww-top-sep" aria-hidden="true"></span>
      ${!uiState.asPlayer ? `<button type="button" class="ww-btn is-primary" data-wwact="diorama-open-generator" data-tooltip="Открыть Генератор-Строитель: сгенерировать или достроить этот хаб/узел по биому, планировке и масштабу">
        <i class="fa-solid fa-wand-magic-sparkles"></i><span>Генератор</span>
      </button>
      <button type="button" class="ww-btn ${editOn ? "is-edit-on" : ""}" data-wwact="diorama-toggle-edit" data-tooltip="${editOn ? "Свернуть Строитель измерения" : "Открыть Строитель этого измерения (штампы кварталов, 3D-объекты, мосты)"}">
        <i class="fa-solid ${editOn ? "fa-check" : "fa-pen-ruler"}"></i><span>${editOn ? "Готово" : "Строитель"}</span>
      </button>` : ""}
      <button type="button" class="ww-btn ${uiState.asPlayer ? "is-on" : ""}" data-wwact="toggle-as-player" data-tooltip="Посмотреть измерение глазами игрока (скрывает объекты «Только ГМ»)">
        <i class="fa-solid ${uiState.asPlayer ? "fa-user-check" : "fa-user-secret"}"></i><span>Игрок</span>
      </button>
      <button type="button" class="ww-btn is-sm" data-wwact="undo" ${undoLen ? "" : "disabled"} data-tooltip="Отменить (${undoLen}) · Ctrl+Z">
        <i class="fa-solid fa-rotate-left"></i>
      </button>
      <button type="button" class="ww-btn is-sm" data-wwact="redo" ${redoLen ? "" : "disabled"} data-tooltip="Повторить (${redoLen}) · Ctrl+Y">
        <i class="fa-solid fa-rotate-right"></i>
      </button>` : "";

  return `<header class="ww-topbar is-diorama">
    <div class="ww-brand">
      <span class="ww-brand-gem is-diorama"><i class="fa-solid fa-crown"></i></span>
      <div class="ww-brand-tx">
        <b>${esc(title)}</b>
        <small>${uiState.asPlayer ? "Режим предпросмотра игрока" : (editOn ? "Редактор измерения (ГМ)" : esc(sub))}</small>
      </div>
    </div>
    <div class="ww-metrics">
      <span class="ww-metric-pill"><i class="ww-dot is-teal"></i>Объекты <b>${nCnt}</b></span>
      <span class="ww-metric-pill"><i class="ww-dot is-gold"></i>Связи <b>${lCnt}</b></span>
    </div>
    <div class="ww-top-actions">
      <button type="button" class="ww-btn is-jade-on" data-wwact="exit-diorama" data-tooltip="Вернуться на макро-карту Паутины (ESC)">
        <i class="fa-solid fa-arrow-left"></i><span>В Паутину</span>
      </button>
      <button type="button" class="ww-btn ${dysjOn ? "is-warp-on" : ""}" data-wwact="diorama-dysjunction" data-tooltip="Переключить режим Великой Дисъюнкции (молнии, шторм Варпа, разлом Врат Кхейна)">
        <i class="fa-solid fa-bolt"></i><span>Дисъюнкция</span>
      </button>
      <button type="button" class="ww-btn ${lblOn ? "is-jade-on" : ""}" data-wwact="diorama-labels" data-tooltip="Показать / скрыть 3D-подписи шпилей и локаций">
        <i class="fa-solid fa-tags"></i><span>Подписи</span>
      </button>
      <button type="button" class="ww-btn ${terrOn ? "is-jade-on" : ""}" data-wwact="diorama-territories" data-tooltip="Подсветить кольца владений фракций">
        <i class="fa-solid fa-bullseye"></i><span>Зоны</span>
      </button>
      <button type="button" class="ww-btn is-sm" data-wwact="diorama-reset" data-tooltip="Сбросить камеру на общий план диорамы">
        <i class="fa-solid fa-expand"></i>
      </button>
      ${gmBtns}
    </div>
  </header>`;
}

/** Левая студия «Редактор измерения» для Уровня 2 (3D-диорамы). */
export function renderDioramaRail({ data, isGM = false, uiState = {}, undoLen = 0, redoLen = 0, isCustom = false }) {
  if (!isGM || uiState.asPlayer) return `<aside class="ww-rail is-hidden"></aside>`;
  if (!uiState.dioramaEditMode) {
    return `<aside class="ww-rail is-collapsed is-dio-rail">
      <a class="ww-edge-tab" data-wwact="diorama-toggle-edit" data-tooltip="Открыть Редактор измерения">
        <i class="fa-solid fa-pen-ruler"></i>
        <span>РЕДАКТОР</span>
        <i class="fa-solid fa-chevron-right"></i>
      </a>
    </aside>`;
  }

  const tool = uiState.dioramaTool || "select";
  const toolButtons = DIORAMA_EDITOR_TOOLS.map(t => `
    <a class="ww-tile ${tool === t.key ? "is-on" : ""} ${t.danger ? "is-bad" : ""}" data-diotool="${esc(t.key)}" data-tooltip="${esc(t.tip)}">
      <i class="fa-solid ${esc(t.icon)}"></i><span>${esc(t.label)}</span><kbd>${esc(t.keycap)}</kbd>
    </a>`).join("");

  let subPanel = "";
  if (tool === "select") {
    const sel = uiState.dioramaSelId ? data?.nodes?.find(n => n.id === uiState.dioramaSelId) : null;
    if (sel) {
      subPanel = `<section class="ww-sec is-accent">
        <div class="ww-sec-hd"><span>Выбранный объект</span><small>${esc(COMMORRAGH_STRATA_MAP[sel.stratum]?.short || sel.stratum)}</small></div>
        <div class="ww-sel-name">${esc(sel.name)}</div>
        <div class="ww-qacts">
          <button type="button" class="ww-btn is-sm" data-wwact="diorama-start-link" data-id="${esc(sel.id)}" data-tooltip="Провести 3D-связь от этого объекта к другому"><i class="fa-solid fa-route"></i><span>Связь отсюда</span></button>
          <button type="button" class="ww-btn is-sm" data-wwact="diorama-dup-node" data-id="${esc(sel.id)}" data-tooltip="Создать копию объекта рядом"><i class="fa-solid fa-copy"></i><span>Дубль</span></button>
          <button type="button" class="ww-btn is-sm" data-wwact="diorama-toggle-gmonly" data-id="${esc(sel.id)}" data-tooltip="Скрыть или открыть объект игрокам"><i class="fa-solid ${sel.gmOnly ? "fa-eye" : "fa-eye-slash"}"></i><span>${sel.gmOnly ? "Открыть" : "Скрыть"}</span></button>
          <button type="button" class="ww-btn is-sm is-danger" data-wwact="diorama-del-node" data-id="${esc(sel.id)}" data-tooltip="Удалить объект (Delete)"><i class="fa-solid fa-trash"></i><span>Удалить</span></button>
        </div>
      </section>`;
    } else {
      subPanel = `<section class="ww-sec">
        <div class="ww-sec-hd"><span>Быстро поставить</span><small>клик → в 3D</small></div>
        <div class="ww-tool-grid is-compact">
          ${DIORAMA_QUICK_PRESETS.map(p => `
            <a class="ww-tile" data-wwact="diorama-quick-preset" data-val="${esc(p.key)}" style="--c:${esc(p.color)}" data-tooltip="Выбрать кисть «${esc(p.label)}» и поставить кликом в 3D">
              <i class="fa-solid ${esc(p.icon)}"></i><span>${esc(p.label)}</span>
            </a>`).join("")}
        </div>
      </section>`;
    }
  } else if (tool === "place") {
    const curStratum = uiState.dioramaPlaceStratum || "mid";
    const curGlb = uiState.dioramaPlaceGlb ?? "webway-gate.glb";
    const curArch = uiState.dioramaPlaceArchetype || "webway_gate";
    const curFac = uiState.dioramaPlaceFaction || "aeldari_craft";
    subPanel = `<section class="ww-sec is-accent">
      <div class="ww-sec-hd"><span>Новый 3D-объект</span><small>ЛКМ в 3D</small></div>
      <div class="ww-mini-lbl">Ярус размещения</div>
      <div class="ww-chips">
        ${COMMORRAGH_STRATA.map(s => `
          <a class="ww-chip ${curStratum === s.id ? "is-on" : ""}" data-wwact="diorama-set-place-stratum" data-val="${esc(s.id)}" style="--c:${esc(s.color)}" data-tooltip="${esc(s.name)} (Y = ${s.elevationY})">${esc(s.short)}</a>`).join("")}
      </div>
      <label class="ww-field">3D-модель (GLB)
        <select data-wwact="diorama-set-place-glb">${renderGlbSelectOptions(curGlb)}</select>
      </label>
      <label class="ww-field">Архетип / эффекты
        <select data-wwact="diorama-set-place-arch">
          ${Object.entries(DIORAMA_ARCHETYPE_LABELS).map(([k, lbl]) => `<option value="${esc(k)}" ${k === curArch ? "selected" : ""}>${esc(lbl)}</option>`).join("")}
        </select>
      </label>
      <label class="ww-field">Фракция и подсветка
        <select data-wwact="diorama-set-place-fac">
          ${Object.entries(COMMORRAGH_FACTIONS).map(([k, f]) => `<option value="${esc(k)}" ${k === curFac ? "selected" : ""}>${esc(f.name)}</option>`).join("")}
        </select>
      </label>
      <label class="ww-check" data-tooltip="Автоматически соединять новый объект мостом с ближайшим объектом">
        <input type="checkbox" data-wwact="diorama-toggle-autolink" ${uiState.dioramaAutoLink ? "checked" : ""}/>
        <span>Авто-связь с ближайшим</span>
      </label>
      <label class="ww-check" data-tooltip="Создавать новый объект скрытым от игроков">
        <input type="checkbox" data-wwact="diorama-toggle-place-gmonly" ${uiState.dioramaPlaceGmOnly ? "checked" : ""}/>
        <span>Скрыт от игроков (ГМ)</span>
      </label>
    </section>`;
  } else if (tool === "stamp") {
    const curStamp = uiState.dioramaStampKey || DIORAMA_DISTRICT_STAMPS[0].key;
    const curStratum = uiState.dioramaPlaceStratum || "mid";
    const stampObj = DIORAMA_DISTRICT_STAMPS.find(s => s.key === curStamp) || DIORAMA_DISTRICT_STAMPS[0];
    subPanel = `<section class="ww-sec is-accent">
      <div class="ww-sec-hd"><span>Модульный квартал</span><small>ЛКМ в 3D</small></div>
      <div class="ww-tool-grid is-compact">
        ${DIORAMA_DISTRICT_STAMPS.map(s => `
          <a class="ww-tile ${curStamp === s.key ? "is-on" : ""}" data-wwact="diorama-set-stamp" data-val="${esc(s.key)}" style="--c:${esc(s.color)}" data-tooltip="${esc(s.desc)}">
            <i class="fa-solid ${esc(s.icon)}"></i><span>${esc(s.label)}</span>
          </a>`).join("")}
      </div>
      <div class="ww-tip-box"><b>${esc(stampObj.label)}:</b> ${esc(stampObj.desc)}</div>
      <div class="ww-mini-lbl">Ярус застройки</div>
      <div class="ww-chips">
        ${COMMORRAGH_STRATA.map(s => `
          <a class="ww-chip ${curStratum === s.id ? "is-on" : ""}" data-wwact="diorama-set-place-stratum" data-val="${esc(s.id)}" style="--c:${esc(s.color)}" data-tooltip="${esc(s.name)} (Y = ${s.elevationY})">${esc(s.short)}</a>`).join("")}
      </div>
      <label class="ww-check" data-tooltip="Соединять новый квартал мостом с ближайшей постройкой">
        <input type="checkbox" data-wwact="diorama-toggle-autolink" ${uiState.dioramaAutoLink ? "checked" : ""}/>
        <span>Авто-мост к ближайшему</span>
      </label>
      <label class="ww-check" data-tooltip="Создавать все здания квартала скрытыми от игроков (ГМ)">
        <input type="checkbox" data-wwact="diorama-toggle-place-gmonly" ${uiState.dioramaPlaceGmOnly ? "checked" : ""}/>
        <span>Тайный квартал (ГМ)</span>
      </label>
    </section>`;
  } else if (tool === "link") {
    const fromN = uiState.dioramaLinkFrom ? data?.nodes?.find(n => n.id === uiState.dioramaLinkFrom) : null;
    const curLt = uiState.dioramaLinkType || "webway";
    subPanel = `<section class="ww-sec is-accent">
      <div class="ww-sec-hd"><span>Новая связь</span><small>${fromN ? "Шаг 2/2" : "Шаг 1/2"}</small></div>
      ${fromN
        ? `<div class="ww-step-pill is-active"><i class="fa-solid fa-location-dot"></i><span>От: <b>${esc(fromN.name)}</b> → кликните 2-й объект</span><a data-wwact="diorama-cancel-link" data-tooltip="Сбросить начало связи"><i class="fa-solid fa-xmark"></i></a></div>`
        : `<div class="ww-step-pill"><i class="fa-solid fa-hand-pointer"></i><span>Кликните 1-й объект (или потяните А → Б)</span></div>`}
      <div class="ww-mini-lbl">Тип пути</div>
      <div class="ww-chips">
        ${Object.entries(COMMORRAGH_LINK_TYPES).map(([k, lt]) => `
          <a class="ww-chip ${curLt === k ? "is-on" : ""}" data-wwact="diorama-set-link-type" data-val="${esc(k)}" style="--c:${esc(lt.color)}">${esc(lt.name)}</a>`).join("")}
      </div>
      <label class="ww-check">
        <input type="checkbox" data-wwact="diorama-toggle-link-chain" ${uiState.dioramaLinkChain !== false ? "checked" : ""}/>
        <span>Цепочка связей (А→Б→В)</span>
      </label>
    </section>`;
  } else if (tool === "erase") {
    subPanel = `<section class="ww-sec is-danger-sec">
      <div class="ww-sec-hd"><span>Ластик</span><small>Клик удаляет</small></div>
      <div class="ww-tip-box">Наведите на любой 3D-объект — он подсветится красным. Клик <b>ЛКМ</b> удалит его (<b>Ctrl+Z</b> вернёт назад).</div>
    </section>`;
  }

  return `<aside class="ww-rail is-dio-rail">
    <div class="ww-rail-hd">
      <span class="ww-rail-title"><i class="fa-solid fa-cubes"></i><span>Измерение</span></span>
      <span class="ww-rail-acts">
        <a class="ww-ico-btn ${undoLen ? "" : "is-dis"}" data-wwact="undo" data-tooltip="Отменить (${undoLen}) · Ctrl+Z"><i class="fa-solid fa-rotate-left"></i></a>
        <a class="ww-ico-btn ${redoLen ? "" : "is-dis"}" data-wwact="redo" data-tooltip="Повторить (${redoLen}) · Ctrl+Y"><i class="fa-solid fa-rotate-right"></i></a>
        <a class="ww-ico-btn" data-wwact="diorama-toggle-edit" data-tooltip="Свернуть Редактор измерения"><i class="fa-solid fa-chevron-left"></i></a>
      </span>
    </div>
    <section class="ww-sec">
      <div class="ww-sec-hd"><span>Инструменты</span><small>Клавиши</small></div>
      <div class="ww-tool-grid">${toolButtons}</div>
      <div class="ww-tool-lead">${activeDioramaToolLead(uiState, data)}</div>
    </section>
    ${subPanel}
    <section class="ww-sec">
      <div class="ww-sec-hd"><span>Генератор-Строитель</span><small>Авто</small></div>
      <div class="ww-ops-grid">
        <button type="button" class="ww-btn is-sm is-primary" data-wwact="diorama-open-generator" data-tooltip="Открыть полный Генератор-Строитель узла/хаба"><i class="fa-solid fa-wand-magic-sparkles"></i><span>Генератор</span></button>
        <button type="button" class="ww-btn is-sm" data-wwact="diorama-quick-reroll" data-tooltip="Мгновенно пересобрать узел с новым зерном (Ctrl+Z вернёт)"><i class="fa-solid fa-dice"></i><span>Переброс</span></button>
        <button type="button" class="ww-btn is-sm" data-wwact="diorama-autoconnect" data-tooltip="Проложить недостающие мосты и туннели между изолированными объектами"><i class="fa-solid fa-diagram-project"></i><span>Авто-мосты</span></button>
        <button type="button" class="ww-btn is-sm" data-wwact="diorama-relax" data-tooltip="Аккуратно развести пересекающиеся здания по горизонтали"><i class="fa-solid fa-arrows-up-down-left-right"></i><span>Разложить</span></button>
      </div>
    </section>
    <details class="ww-sec ww-sec-collapse">
      <summary class="ww-sec-hd"><span>Атмосфера и сброс</span><i class="fa-solid fa-chevron-down ww-chev"></i></summary>
      <label class="ww-field">Небо и освещение
        <select data-dioenv="skyMood">
          ${Object.values(DIORAMA_SKY_MOODS).map(m => `<option value="${esc(m.key)}" ${m.key === (data?.skyMood || "aeldari") ? "selected" : ""}>${esc(m.label)}</option>`).join("")}
        </select>
      </label>
      <label class="ww-check"><input type="checkbox" data-dioenv="hasRiver" ${data?.hasRiver ? "checked" : ""}/><span>Кислотная река (нижний ярус)</span></label>
      <label class="ww-check"><input type="checkbox" data-dioenv="hasTraffic" ${data?.hasTraffic !== false ? "checked" : ""}/><span>Воздушный трафик</span></label>
      <div class="ww-row">
        <button type="button" class="ww-btn is-sm is-danger" data-wwact="diorama-clear-all" data-tooltip="Очистить сцену и строить с чистого листа (Ctrl+Z вернёт)">
          <i class="fa-solid fa-broom"></i><span>Очистить</span>
        </button>
        <button type="button" class="ww-btn is-sm is-danger" data-wwact="diorama-reset-default" ${isCustom ? "" : "disabled"} data-tooltip="Удалить ручные правки и вернуть исходную 3D-диораму этого узла">
          <i class="fa-solid fa-clock-rotate-left"></i><span>Сбросить</span>
        </button>
      </div>
    </details>
  </aside>`;
}

/** Нижняя панель 6 вертикальных ярусов Уровня 2. */
export function renderDioramaStrataRail({ visibleStrata }) {
  const btns = COMMORRAGH_STRATA.map(s => {
    const on = !visibleStrata || visibleStrata.has(s.id);
    return `<button type="button" class="ww-strata-btn ${on ? "is-on" : "is-off"}" data-wwact="diorama-toggle-stratum" data-val="${esc(s.id)}" style="--sc:${esc(s.color)}" data-tooltip="${esc(s.name)} (Y = ${s.elevationY})">${esc(s.short)}</button>`;
  }).join("");
  return `<div class="ww-strata-rail" role="group" aria-label="Ярусы Комморрага">
    <span class="ww-strata-lbl">ЯРУСЫ</span>
    <div class="ww-strata-list">${btns}</div>
  </div>`;
}

/** Правое Досье Уровня 2 (выбранная локация диорамы или список всех локаций по ярусам + форма редактирования ГМа). */
export function renderDioramaInspector({ data, selectedId = "", isGM = false, asPlayer = false, uiState = {}, isCustom = false }) {
  if (uiState.inspCollapsed) {
    return `<a class="ww-edge-tab is-right" data-wwact="toggle-insp-collapse" data-tooltip="Развернуть Досье диорамы">
      <i class="fa-solid fa-chevron-left"></i>
      <span>ДОСЬЕ</span>
      <i class="fa-solid fa-book-open"></i>
    </a>`;
  }
  const showAll = Boolean(isGM && !asPlayer);
  const nodes = data?.nodes || [];
  const links = data?.links || [];
  const sel = selectedId ? nodes.find(n => n.id === selectedId) : null;

  if (!sel) {
    const grouped = COMMORRAGH_STRATA.map(st => {
      const list = nodes.filter(n => n.stratum === st.id);
      if (!list.length) return "";
      const rows = list.map(n => {
        const fac = COMMORRAGH_FACTIONS[n.factionId] || { color: "#25f4c8" };
        return `<a class="ww-list-item" data-wwact="diorama-select" data-id="${esc(n.id)}">
          <i class="ww-dot" style="background:${esc(fac.color)}"></i>
          <span class="ww-li-name">${esc(n.name)}</span>
          ${showAll && n.gmOnly ? `<i class="fa-solid fa-eye-slash" style="color:#a8bcff;font-size:10px" data-tooltip="Скрыто от игроков"></i>` : ""}
          <small>Y:${Math.round(n.y)}</small>
        </a>`;
      }).join("");
      return `<div class="ww-card">
        <div class="ww-sec-hd"><span style="color:${esc(st.color)}">${esc(st.name)}</span><small>${list.length}</small></div>
        <div class="ww-list">${rows}</div>
      </div>`;
    }).join("");

    const gmEnvCard = showAll ? `<div class="ww-card">
      <div class="ww-sec-hd"><span>Настройка измерения (ГМ)</span><small>${isCustom ? "изменено" : "базовое"}</small></div>
      <label class="ww-field">Название измерения<input type="text" data-dioenv="title" value="${esc(data?.title || "")}"/></label>
      <label class="ww-field">Подзаголовок<input type="text" data-dioenv="subtitle" value="${esc(data?.subtitle || "")}"/></label>
      <label class="ww-field">Атмосфера неба
        <select data-dioenv="skyMood">
          ${Object.values(DIORAMA_SKY_MOODS).map(m => `<option value="${esc(m.key)}" ${m.key === (data?.skyMood || "aeldari") ? "selected" : ""}>${esc(m.label)}</option>`).join("")}
        </select>
      </label>
      <div class="ww-row">
        <label class="ww-check"><input type="checkbox" data-dioenv="hasRiver" ${data?.hasRiver ? "checked" : ""}/><span>Река</span></label>
        <label class="ww-check"><input type="checkbox" data-dioenv="hasTraffic" ${data?.hasTraffic !== false ? "checked" : ""}/><span>Трафик</span></label>
      </div>
      <div class="ww-row three">
        <button type="button" class="ww-btn is-sm is-primary" data-wwact="diorama-open-generator" data-tooltip="Сгенерировать или достроить узел"><i class="fa-solid fa-wand-magic-sparkles"></i><span>Генератор</span></button>
        <button type="button" class="ww-btn is-sm" data-wwact="diorama-open-place"><i class="fa-solid fa-circle-plus"></i><span>+ Объект</span></button>
        <button type="button" class="ww-btn is-sm is-danger" data-wwact="diorama-reset-default" ${isCustom ? "" : "disabled"}><i class="fa-solid fa-clock-rotate-left"></i><span>Сбросить</span></button>
      </div>
    </div>` : "";

    return `<div class="ww-card is-hero">
      <div class="ww-card-head">
        <span class="ww-card-ico"><i class="fa-solid fa-crown"></i></span>
        <div class="ww-card-title">
          <small>3D-Диорама · Уровень 2</small>
          <b>${esc(data?.title || "Комморраг")}</b>
        </div>
        <a class="ww-ico-btn" data-wwact="toggle-insp-collapse" data-tooltip="Свернуть Досье"><i class="fa-solid fa-chevron-right"></i></a>
      </div>
      <div class="ww-prose">${showAll
        ? "Нажмите «Генератор» или «Строитель» сверху, чтобы сгенерировать планировку, ставить модульные кварталы и 3D-объекты, перетаскивать шпили (Alt+ЛКМ — высота) и прокладывать мосты."
        : "Кликните по любому шпилю, арене, порталу или его метке для облёта и изучения досье. Переключайте ярусы внизу и запускайте Великую Дисъюнкцию сверху."}</div>
    </div>${gmEnvCard}${grouped}`;
  }

  const fac = COMMORRAGH_FACTIONS[sel.factionId] || { name: "Неизвестно", color: "#25f4c8" };
  const st = COMMORRAGH_STRATA_MAP[sel.stratum] || { name: sel.stratum, short: sel.stratum, color: "#25f4c8" };
  const thr = Math.max(1, Math.min(5, Number(sel.threatLevel) || 3));
  const stars = "★".repeat(thr) + "☆".repeat(5 - thr);
  const relLinks = links.filter(l => l.fromId === sel.id || l.toId === sel.id);
  const linksHtml = relLinks.map(l => {
    const otherId = l.fromId === sel.id ? l.toId : l.fromId;
    const other = nodes.find(x => x.id === otherId);
    if (!other) return "";
    const lt = COMMORRAGH_LINK_TYPES[l.type] || COMMORRAGH_LINK_TYPES.skybridge;
    if (!showAll) {
      return `<a class="ww-diorama-link" data-wwact="diorama-select" data-id="${esc(other.id)}" style="--lc:${esc(lt.color)}">
        <b>${esc(l.label)}</b>
        <small>→ ${esc(other.name)} · ${esc(lt.name)}</small>
      </a>`;
    }
    return `<div class="ww-diorama-link-row" style="--lc:${esc(lt.color)}">
      <div class="ww-diorama-link-head">
        <a class="ww-diorama-link-jump" data-wwact="diorama-select" data-id="${esc(other.id)}" data-tooltip="Перейти к «${esc(other.name)}»">→ ${esc(other.name)}</a>
        <a class="ww-ico-btn" data-wwact="diorama-del-link" data-id="${esc(l.id)}" data-tooltip="Удалить связь"><i class="fa-solid fa-trash"></i></a>
      </div>
      <div class="ww-row">
        <input type="text" class="ww-dio-mini-in" data-diolink-id="${esc(l.id)}" data-diolink-field="label" value="${esc(l.label || "")}" placeholder="Название моста"/>
        <select class="ww-dio-mini-in" data-diolink-id="${esc(l.id)}" data-diolink-field="type">
          ${Object.entries(COMMORRAGH_LINK_TYPES).map(([k, def]) => `<option value="${esc(k)}" ${k === l.type ? "selected" : ""}>${esc(def.name)}</option>`).join("")}
        </select>
      </div>
    </div>`;
  }).join("") || `<div class="ww-muted-note">Прямых мостов и туннелей нет.</div>`;

  const rotDeg = Math.round(((Number(sel.rotationY) || 0) * 180 / Math.PI) % 360 + 360) % 360;
  const gmEditCard = showAll ? `<div class="ww-card">
    <div class="ww-sec-hd"><span>Редактирование объекта (ГМ)</span></div>
    <label class="ww-field">Название<input type="text" data-diofield="name" value="${esc(sel.name)}"/></label>
    <label class="ww-field">Подзаголовок<input type="text" data-diofield="subtitle" value="${esc(sel.subtitle || "")}"/></label>
    <label class="ww-field">3D-модель (GLB)
      <select data-diofield="glbFile">${renderGlbSelectOptions(sel.glbFile || "")}</select>
    </label>
    <div class="ww-row">
      <label class="ww-field">Архетип
        <select data-diofield="archetype">
          ${Object.entries(DIORAMA_ARCHETYPE_LABELS).map(([k, lbl]) => `<option value="${esc(k)}" ${k === sel.archetype ? "selected" : ""}>${esc(lbl)}</option>`).join("")}
        </select>
      </label>
      <label class="ww-field">Ярус
        <select data-diofield="stratum">
          ${COMMORRAGH_STRATA.map(s => `<option value="${esc(s.id)}" ${s.id === sel.stratum ? "selected" : ""}>${esc(s.short)} (${s.elevationY})</option>`).join("")}
        </select>
      </label>
    </div>
    <div class="ww-row">
      <label class="ww-field">Фракция
        <select data-diofield="factionId">
          ${Object.entries(COMMORRAGH_FACTIONS).map(([k, f]) => `<option value="${esc(k)}" ${k === sel.factionId ? "selected" : ""}>${esc(f.name)}</option>`).join("")}
        </select>
      </label>
      <label class="ww-field">Угроза (1–5)
        <select data-diofield="threatLevel">
          ${[1, 2, 3, 4, 5].map(v => `<option value="${v}" ${v === thr ? "selected" : ""}>${"★".repeat(v)} (${v})</option>`).join("")}
        </select>
      </label>
    </div>
    <label class="ww-field">Правитель / Владелец<input type="text" data-diofield="ruler" value="${esc(sel.ruler || "")}"/></label>
    <div class="ww-row three">
      <label class="ww-field"><span>X: <b data-dioval="x">${Math.round(sel.x)}</b></span>
        <input type="range" data-diofield="x" min="-80" max="80" step="1" value="${Math.round(sel.x)}"/>
      </label>
      <label class="ww-field"><span>Y: <b data-dioval="y">${Math.round(sel.y)}</b></span>
        <input type="range" data-diofield="y" min="-48" max="48" step="1" value="${Math.round(sel.y)}"/>
      </label>
      <label class="ww-field"><span>Z: <b data-dioval="z">${Math.round(sel.z)}</b></span>
        <input type="range" data-diofield="z" min="-80" max="80" step="1" value="${Math.round(sel.z)}"/>
      </label>
    </div>
    <div class="ww-row">
      <label class="ww-field"><span>Масштаб: <b data-dioval="scale">${(Number(sel.scale) || 1).toFixed(2)}×</b></span>
        <input type="range" data-diofield="scale" min="0.4" max="2.4" step="0.05" value="${Number(sel.scale) || 1}"/>
      </label>
      <label class="ww-field"><span>Поворот: <b data-dioval="rotationDeg">${rotDeg}°</b></span>
        <input type="range" data-diofield="rotationDeg" min="0" max="360" step="5" value="${rotDeg}"/>
      </label>
    </div>
    <div class="ww-row">
      <label class="ww-check"><input type="checkbox" data-diofield="inverted" ${sel.inverted ? "checked" : ""}/><span>Перевёрнутый</span></label>
      <label class="ww-check"><input type="checkbox" data-diofield="gmOnly" ${sel.gmOnly ? "checked" : ""}/><span>Только ГМ</span></label>
    </div>
    <label class="ww-field">Описание / Лор<textarea data-diofield="lore">${esc(sel.lore || "")}</textarea></label>
    <div class="ww-qacts">
      <button type="button" class="ww-btn is-sm" data-wwact="diorama-start-link" data-id="${esc(sel.id)}"><i class="fa-solid fa-route"></i><span>Связь отсюда</span></button>
      <button type="button" class="ww-btn is-sm" data-wwact="diorama-dup-node" data-id="${esc(sel.id)}"><i class="fa-solid fa-copy"></i><span>Дубль</span></button>
      <button type="button" class="ww-btn is-sm is-danger" data-wwact="diorama-del-node" data-id="${esc(sel.id)}"><i class="fa-solid fa-trash"></i><span>Удалить</span></button>
    </div>
  </div>` : "";

  return `<div class="ww-insp-nav">
      <a class="ww-nav-link" data-wwact="diorama-clear-sel"><i class="fa-solid fa-arrow-left"></i>К списку локаций</a>
      <span class="ww-insp-nav-r">
        <a class="ww-ico-btn" data-wwact="diorama-select" data-id="${esc(sel.id)}" data-tooltip="Подлететь камерой"><i class="fa-solid fa-crosshairs"></i></a>
        <a class="ww-ico-btn" data-wwact="toggle-insp-collapse" data-tooltip="Свернуть Досье"><i class="fa-solid fa-chevron-right"></i></a>
      </span>
    </div>
    <div class="ww-card is-hero">
      <div class="ww-card-head">
        <span class="ww-card-ico" style="--c:${esc(fac.color)}"><i class="fa-solid fa-chess-rook"></i></span>
        <div class="ww-card-title">
          <small>${esc(sel.subtitle || "Локация")}</small>
          <b>${esc(sel.name)}</b>
        </div>
      </div>
      <div class="ww-pills">
        <span class="ww-pill">Y = ${Math.round(sel.y)}</span>
        <span class="ww-pill" style="border-color:${esc(st.color)};color:${esc(st.color)}">${esc(st.short || st.name)}</span>
        ${showAll && sel.gmOnly ? `<span class="ww-pill is-aqua">Только ГМ</span>` : ""}
      </div>
      <div class="ww-prose">${esc(sel.lore || "")}</div>
    </div>
    ${gmEditCard}
    <div class="ww-card">
      <div class="ww-sec-hd"><span>Досье владения</span></div>
      <div class="ww-diorama-meta">
        <div><small>Правитель</small><b>${esc(sel.ruler || "—")}</b></div>
        <div><small>Фракция</small><b style="color:${esc(fac.color)}">${esc(fac.name)}</b></div>
        <div><small>Ярус</small><b>${esc(st.name)}</b></div>
        <div><small>Угроза</small><b class="is-threat">${stars}</b></div>
      </div>
    </div>
    <div class="ww-card">
      <div class="ww-sec-hd">
        <span>Связанные пути и мосты</span>
        <small>${relLinks.length}</small>
      </div>
      ${showAll ? `<button type="button" class="ww-btn is-sm" data-wwact="diorama-start-link" data-id="${esc(sel.id)}"><i class="fa-solid fa-plus"></i><span>Проложить связь отсюда</span></button>` : ""}
      <div class="ww-list">${linksHtml}</div>
    </div>`;
}
