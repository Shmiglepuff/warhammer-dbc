// module/apps/sector/webway/inspector/diorama-ui.mjs
// UI Уровня 2 (3D-диорама Комморрага и узлов Паутины): верхняя лента,
// левый строитель измерения, панель ярусов и правое досье локации.

import { esc } from "../../../../helpers/html.mjs";
import {
  COMMORRAGH_FACTIONS, COMMORRAGH_STRATA, COMMORRAGH_STRATA_MAP, COMMORRAGH_LINK_TYPES,
  DIORAMA_SKY_MOODS, DIORAMA_ARCHETYPE_LABELS, DIORAMA_GLB_PRESETS, DIORAMA_QUICK_PRESETS
} from "../webway-diorama-data.mjs";
import { DIORAMA_DISTRICT_STAMPS } from "../webway-diorama-generator.mjs";

export const DIORAMA_EDITOR_TOOLS = Object.freeze([
  { key: "select", keycap: "V", icon: "fa-arrow-pointer", label: "Выбор",   tip: "Выбор и 3D-перетаскивание объектов (Alt+ЛКМ — высота Y) (V)" },
  { key: "place",  keycap: "N", icon: "fa-circle-plus",   label: "Объект",  tip: "Поставить новый 3D-объект в измерении кликом ЛКМ (N)" },
  { key: "stamp",  keycap: "B", icon: "fa-cubes",         label: "Квартал", tip: "Строитель: поставить модульный 3D-квартал из 3 связанных зданий (B)" },
  { key: "link",   keycap: "C", icon: "fa-route",         label: "Связь",   tip: "Проложить 3D-мост, цепь или туннель между объектами (C)" },
  { key: "erase",  keycap: "X", icon: "fa-eraser",        label: "Ластик",  tip: "Удалить объект кликом ЛКМ (Ctrl+Z вернёт) (X)", danger: true }
]);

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
      <button type="button" class="ww-btn ww-pview-btn ${uiState.asPlayer ? "is-on is-pview-on" : ""}" data-wwact="toggle-as-player" data-tooltip="${uiState.asPlayer ? "Режим «Вид игрока» включён — нажмите, чтобы вернуться в вид Мастера" : "Посмотреть измерение глазами игрока (скрывает объекты «Только ГМ»)"}">
        <i class="fa-solid ${uiState.asPlayer ? "fa-user-check" : "fa-eye"}"></i><span>${uiState.asPlayer ? "Вид игрока" : "Как игрок"}</span>
      </button>
      ${!uiState.asPlayer ? `<button type="button" class="ww-btn is-sm" data-wwact="undo" ${undoLen ? "" : "disabled"} data-tooltip="Отменить (${undoLen}) · Ctrl+Z">
        <i class="fa-solid fa-rotate-left"></i>
      </button>
      <button type="button" class="ww-btn is-sm" data-wwact="redo" ${redoLen ? "" : "disabled"} data-tooltip="Повторить (${redoLen}) · Ctrl+Y">
        <i class="fa-solid fa-rotate-right"></i>
      </button>` : ""}` : "";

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
