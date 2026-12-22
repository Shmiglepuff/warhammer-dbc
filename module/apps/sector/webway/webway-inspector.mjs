// module/apps/sector/webway/webway-inspector.mjs
// Фасад оформления верхней ленты, левой студии «Редактор Паутины» и правого Досье Паутины
// в эстетике Призрачной Кости Аэльдари (тёплая сепия-бронза, золото, камни душ).
// Вся пользовательская строка экранируется через `esc()` (нулевой риск XSS).

import { esc } from "../../../helpers/html.mjs";
import { CORRIDOR_WIDTHS } from "./webway-catalog.mjs";
import { WEBWAY_EDITOR_TOOLS, renderWebwayRail } from "./inspector/webway-rail.mjs";
import {
  renderOverviewListsHtml, renderOverview,
  renderNodeInspector, renderEdgeInspector, renderZoneInspector
} from "./inspector/webway-entities.mjs";
import {
  DIORAMA_EDITOR_TOOLS, renderDioramaTopbar, renderDioramaRail,
  renderDioramaStrataRail, renderDioramaInspector
} from "./inspector/diorama-ui.mjs";

export {
  WEBWAY_EDITOR_TOOLS, renderWebwayRail,
  renderOverviewListsHtml,
  DIORAMA_EDITOR_TOOLS, renderDioramaTopbar, renderDioramaRail,
  renderDioramaStrataRail, renderDioramaInspector
};

/** Маршрут строится по видимой проекции. Скрытые тупики сохраняют
 * нейтральное имя и не раскрывают свойства исходного узла. */
export function renderRouteSteps(view, uiState) {
  const path = uiState.pathResult;
  if (uiState.inspCollapsed || !uiState.pathMode || !path?.nodeIds?.length) return "";
  const nodes = view._nodeMap || new Map(view.nodes.map(n => [n.id, n]));
  const edges = new Map(view.edges.map(e => [e.id, e]));
  if (!path.nodeIds.every(id => nodes.has(id)) || !path.edgeIds.every(id => edges.has(id))) return "";
  const steps = path.nodeIds.map((id, i) => {
    const node = nodes.get(id);
    const edge = edges.get(path.edgeIds[i - 1]);
    const danger = edge?.stability === "breached";
    const note = !edge ? "Начало" : danger ? "Прорыв" : edge.isNexusLink ? "Нексус" : CORRIDOR_WIDTHS[edge.widthClass]?.short;
    const active = uiState.sel?.kind === "node" && uiState.sel.id === id;
    return `<li><button type="button" class="ww-route-step${danger ? " is-breached" : ""}"
      data-wwact="select-item" data-kind="node" data-id="${esc(id)}" aria-current="${active ? "step" : "false"}"
      data-tooltip="${esc(node.name)}">
      <b>${i + 1}</b><span>${esc(node.name)}</span><small>${esc(note || "")}</small>
    </button></li>`;
  }).join("");
  return `<section class="ww-route">
    <header><span>Маршрут</span><button type="button" data-wwact="clear-path">Сбросить</button></header>
    <ol aria-label="Узлы маршрута">${steps}</ol>
  </section>`;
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
    ${!uiState.asPlayer ? `<button type="button" class="ww-btn is-primary" data-wwact="open-generator" data-tooltip="Процедурно сгенерировать сеть Паутины (врата, коридоры, лабиринт, зоны, особые территории)">
      <i class="fa-solid fa-wand-magic-sparkles"></i><span>Генератор</span>
    </button>
    <button type="button" class="ww-btn ww-edit-toggle ${editOn ? "is-edit-on" : ""}" data-wwact="toggle-edit-mode" data-tooltip="${editOn ? "Свернуть левую панель Редактора Паутины" : "Открыть левую панель Редактора Паутины (узлы, коридоры, зоны, туман)"}">
      <i class="fa-solid ${editOn ? "fa-check" : "fa-pen-ruler"}"></i><span>${editOn ? "Готово" : "Редактор"}</span>
    </button>` : ""}
    <button type="button" class="ww-btn ww-pview-btn ${uiState.asPlayer ? "is-on is-pview-on" : ""}" data-wwact="toggle-as-player" data-tooltip="${uiState.asPlayer ? "Режим «Вид игрока» включён — нажмите, чтобы вернуться в вид Мастера" : "Посмотреть карту Паутины и сектора глазами игрока (скрывает нексус-линии, туман, gmOnly и нераскрытые тупики)"}">
      <i class="fa-solid ${uiState.asPlayer ? "fa-user-check" : "fa-eye"}"></i><span>${uiState.asPlayer ? "Вид игрока" : "Как игрок"}</span>
    </button>
    ${!uiState.asPlayer ? `<button type="button" class="ww-btn is-sm ${W.enabled !== false ? "" : "is-danger"}" data-wwact="toggle-enabled" data-tooltip="${W.enabled !== false ? "Вкладка «Паутина» открыта для игроков (нажмите, чтобы скрыть)" : "Вкладка «Паутина» скрыта от игроков (нажмите, чтобы открыть)"}">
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
    </button>` : ""}` : "";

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
      <button type="button" class="ww-btn ww-commorragh-entry" data-wwact="enter-commorragh" data-tooltip="Редактор Тёмного города • карта владений, переходы, влияние и дисъюнкция">
        <i class="fa-solid fa-crown"></i><span>Комморра</span>
      </button>
      <button type="button" class="ww-btn ${pathOn ? "is-on" : ""}" data-wwact="toggle-path-mode" data-tooltip="Проложить кратчайший маршрут между двумя узлами с учётом габарита отряда">
        <i class="fa-solid fa-compass"></i><span>Маршрут${pathOn ? ` · ${esc(wDef.short)}` : ""}</span>
      </button>
      ${gmBtns}
    </div>
  </header>`;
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
