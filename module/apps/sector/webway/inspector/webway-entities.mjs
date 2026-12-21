// module/apps/sector/webway/inspector/webway-entities.mjs
// Правое Досье Уровня 1: сводка Паутины, поиск/фильтры и инспекторы узла, коридора и зоны.

import { esc } from "../../../../helpers/html.mjs";
import { isActorVisibleInCurrentView } from "../../state-storage.mjs";
import {
  WEBWAY_NODE_KINDS, CORRIDOR_WIDTHS, WEBWAY_STABILITY, WEBWAY_OWNERS, WEBWAY_ZONE_KINDS
} from "../webway-catalog.mjs";
import { canConnectNexusLink, computeNodeConditions } from "../webway-model.mjs";
import { nodeWorldY, zoneWorldY, webwaySphereRadius } from "../webway-meshes-gl.mjs";

const OVERVIEW_FILTERS = Object.freeze([
  { key: "all",     label: "Все" },
  { key: "gates",   label: "Врата" },
  { key: "hubs",    label: "Города/Хабы" },
  { key: "special", label: "Особые" },
  { key: "dead",    label: "Тупики" }
]);

const fmtSigned = n => (n > 0 ? `+${n}` : `${n}`);

function matchesOverviewFilter(n, filterKey) {
  if (filterKey === "gates") return ["webwayGate", "warpRift", "dolmenGate", "nexus"].includes(n.kind);
  if (filterKey === "hubs") return ["city", "hub", "terminal"].includes(n.kind);
  if (filterKey === "special") return ["special", "pocket"].includes(n.kind);
  if (filterKey === "dead") return Boolean(n.deadEnd || n.kind === "deadEnd");
  return !n._maskedDeadEnd && n.kind !== "junction";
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
export function renderOverview({ W, view, isGM, showAll, ctx, uiState = {} }) {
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
      ${showAll && !W.nodes.length ? `<button type="button" class="ww-btn is-primary" data-wwact="open-generator"><i class="fa-solid fa-wand-magic-sparkles"></i>Сгенерировать Паутину сектора</button>` : ""}
      ${showAll ? `<div class="ww-row">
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

/** Инспектор выбранного Узла. */
export function renderNodeInspector({ W, view, node, rawNode, showAll, ctx }) {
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
    const canSeeLinkedSys = Boolean(linkedSys && (showAll || isActorVisibleInCurrentView(linkedSys, 2)));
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
    const canEnterPocket = Boolean(pocketSys && (showAll || isActorVisibleInCurrentView(pocketSys, 2)));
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
export function renderEdgeInspector({ W, view, edge, rawEdge, showAll }) {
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
export function renderZoneInspector({ W, view, zone, rawZone, showAll }) {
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
