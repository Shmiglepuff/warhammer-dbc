// module/apps/sector/webway/inspector/webway-rail.mjs
// Левая студия «Редактор Паутины» (инструменты, контекстные параметры, операции сети).

import { esc } from "../../../../helpers/html.mjs";
import {
  WEBWAY_NODE_KINDS, CORRIDOR_WIDTHS, WEBWAY_STABILITY, WEBWAY_OWNERS, WEBWAY_ZONE_KINDS
} from "../webway-catalog.mjs";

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

const CANVAS_SIZE_PRESETS = Object.freeze([
  { label: "Стандарт", w: 2200, h: 2200 },
  { label: "Крупная",  w: 2800, h: 2800 },
  { label: "Лабиринт", w: 3600, h: 3600 }
]);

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
