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

export { waybar as renderWebwayTopbar } from "./inspector/wayfinder.mjs";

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
  const showAll = Boolean(isGM && !asPlayer && uiState.editMode !== false);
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
