// module/apps/sector/webway/controller/controller-hud.mjs
// Подсказки сцены, баннеры активного режима, каркас DOM, переходы в Материум и PNG-экспорт.

import { esc } from "../../../../helpers/html.mjs";
import { D, CB, atlas, activeAtlasId, isActorVisibleInCurrentView } from "../../state-storage.mjs";
import { centerOn, enterSystem } from "../../map-camera.mjs";
import {
  WEBWAY_NODE_KINDS, CORRIDOR_WIDTHS, WEBWAY_STABILITY, WEBWAY_ZONE_KINDS
} from "../webway-catalog.mjs";
import {
  COMMORRAGH_STRATA_MAP, COMMORRAGH_LINK_TYPES, DIORAMA_ARCHETYPE_LABELS
} from "../webway-diorama-data.mjs";
import { DIORAMA_DISTRICT_STAMPS } from "../webway-diorama-generator.mjs";
import { WebwayHololithWebGL } from "../webway-webgl.mjs";
import { ST, CTRL_HOOKS, isAnimOff, is3DActive } from "./controller-state.mjs";

export function stageHintText(isGM) {
  if (ST.level === 2) {
    if (isGM && !ST.asPlayer && ST.dioramaEditMode) {
      switch (ST.dioramaTool) {
        case "place": return "Поставить 3D-объект: клик ЛКМ · ПКМ — вращение · Esc — к выбору";
        case "stamp": {
          const stp = DIORAMA_DISTRICT_STAMPS.find(s => s.key === ST.dioramaStampKey) || DIORAMA_DISTRICT_STAMPS[0];
          return `Квартал «${stp?.label || "Комплекс"}»: клик ЛКМ ставит ${stp?.pieces?.length || 3} связанных здания · ПКМ — орбита · Esc — к выбору`;
        }
        case "link": return ST.dioramaLinkFrom
          ? "Кликните по 2-му объекту связи (ПКМ / Esc — сброс)"
          : "Кликните 1-й объект или протяните линию А → Б · ПКМ — вращение · Esc — к выбору";
        case "erase": return "Ластик (X): клик по 3D-объекту удаляет его · Ctrl+Z — вернуть · Esc — к выбору";
        default: return "ЛКМ по объекту — выбрать/перетащить · Alt+ЛКМ — высота Y · ЛКМ по пустому — вращение · ПКМ — панорама";
      }
    }
    return "ЛКМ — вращение/выбор · ПКМ — панорама · Колесо назад до упора или ESC — в Паутину";
  }
  if (ST.pathMode) {
    const wLbl = CORRIDOR_WIDTHS[ST.pathWidth]?.label || "";
    if (!ST.pathFrom) return `Маршрут (${wLbl}): выберите начальный узел`;
    if (!ST.pathTo) return `Маршрут (${wLbl}): выберите конечный узел`;
    return `Маршрут (${wLbl}): кликните по узлу для нового расчёта`;
  }
  const nav = is3DActive()
    ? "ЛКМ — выбор/перетащить · Alt+ЛКМ — высота узла · ПКМ — 3D-орбита · Колесо — зум · 2×ЛКМ — 3D-диорама"
    : "ЛКМ — выбор/перетащить · Колесо — зум · ПКМ — сдвиг · 2×ЛКМ по узлу — 3D-диорама";
  if (!isGM || ST.asPlayer) return nav;
  switch (ST.tool) {
    case "node": return `Поставить «${WEBWAY_NODE_KINDS[ST.nodeKind]?.label || "Узел"}»: клик ЛКМ по карте · ПКМ — орбита · Esc — к выбору`;
    case "corridor": return ST.corridorFrom
      ? "Кликните по второму узлу коридора (ПКМ или Esc — сбросить)"
      : "Кликните по 1-му узлу или протяните линию А → Б · ПКМ — орбита · Esc — к выбору";
    case "zone": return `Зона «${WEBWAY_ZONE_KINDS[ST.zoneKind]?.label || "Зона"}»: кликните или зажмите и растяните ЛКМ · Esc — к выбору`;
    case "stability": return `Стабильность → «${WEBWAY_STABILITY[ST.stability]?.label || ""}»: кликайте по узлам и коридорам · Esc — к выбору`;
    case "fog": return "Туман войны: кликните по узлу, коридору или зоне (показать/скрыть) · Esc — к выбору";
    case "erase": return "Ластик (X): клик по объекту удаляет его · Ctrl+Z — вернуть · Esc — к выбору";
    default: return nav;
  }
}

function webwayPlayerViewBannerHtml(W, isGM) {
  if (!isGM || !ST.asPlayer) return "";
  const hiddenTabWarn = W?.enabled === false
    ? `<span class="ww-pv-warn" data-tooltip="Вкладка «Паутина» сейчас скрыта от игроков (кнопка-глаз выключена)"><i class="fa-solid fa-eye-slash"></i>Вкладка скрыта</span>`
    : "";
  return `<div class="ww-stage-banner is-pview" role="status" aria-live="polite">
    <i class="fa-solid fa-user-check"></i>
    <span><b>Вид игрока</b> · видны только открытые объекты</span>
    ${hiddenTabWarn}
    <button type="button" class="ww-banner-exit" data-wwact="toggle-as-player" data-tooltip="Вернуться в обычный режим Мастера"><i class="fa-solid fa-rotate-left"></i> Вид ГМа</button>
  </div>`;
}

export function activeDioramaBannerHtml(data, isGM, W = null) {
  if (isGM && ST.asPlayer) return webwayPlayerViewBannerHtml(W, isGM);
  if (!isGM || ST.asPlayer || !ST.dioramaEditMode || ST.dioramaTool === "select") return "";
  const exitBtn = `<button type="button" class="ww-banner-exit" data-diotool="select" data-tooltip="Вернуться к инструменту «Выбор» (Esc)"><i class="fa-solid fa-xmark"></i> Выбор (Esc)</button>`;
  if (ST.dioramaTool === "place") {
    const st = COMMORRAGH_STRATA_MAP[ST.dioramaPlaceStratum] || { short: "Порты", elevationY: 0 };
    const lbl = DIORAMA_ARCHETYPE_LABELS[ST.dioramaPlaceArchetype] || "Объект";
    return `<div class="ww-stage-banner is-tool">
      <i class="fa-solid fa-circle-plus" style="color:var(--sx-acc, #5bf0a8)"></i>
      <span>Поставить: <b>${esc(lbl)}</b> (ярус ${esc(st.short)}, Y=${st.elevationY}) — кликните в 3D</span>
      ${exitBtn}
    </div>`;
  }
  if (ST.dioramaTool === "stamp") {
    const st = COMMORRAGH_STRATA_MAP[ST.dioramaPlaceStratum] || { short: "Порты", elevationY: 0 };
    const stp = DIORAMA_DISTRICT_STAMPS.find(s => s.key === ST.dioramaStampKey) || DIORAMA_DISTRICT_STAMPS[0];
    return `<div class="ww-stage-banner is-tool">
      <i class="fa-solid ${esc(stp?.icon || "fa-cubes")}" style="color:${esc(stp?.color || "var(--sx-acc, #5bf0a8)")}"></i>
      <span>Квартал: <b>${esc(stp?.label || "Комплекс")}</b> (${stp?.pieces?.length || 3} зд., ярус ${esc(st.short)}) — кликните в 3D</span>
      ${exitBtn}
    </div>`;
  }
  if (ST.dioramaTool === "link") {
    const fromN = ST.dioramaLinkFrom ? data?.nodes?.find(n => n.id === ST.dioramaLinkFrom) : null;
    const lt = COMMORRAGH_LINK_TYPES[ST.dioramaLinkType] || COMMORRAGH_LINK_TYPES.webway;
    const msg = fromN
      ? `${esc(lt.name)} от <b>«${esc(fromN.name)}»</b> → кликните 2-й объект`
      : `${esc(lt.name)}: кликните 1-й объект или протяните А → Б`;
    return `<div class="ww-stage-banner is-tool">
      <i class="fa-solid fa-route" style="color:${esc(lt.color)}"></i>
      <span>${msg}</span>
      ${fromN ? `<button type="button" class="ww-banner-exit" data-wwact="diorama-cancel-link"><i class="fa-solid fa-ban"></i> Сброс</button>` : ""}
      ${exitBtn}
    </div>`;
  }
  if (ST.dioramaTool === "erase") {
    return `<div class="ww-stage-banner is-tool is-danger">
      <i class="fa-solid fa-eraser"></i>
      <span>Ластик: кликните по 3D-объекту для удаления (Ctrl+Z вернёт)</span>
      ${exitBtn}
    </div>`;
  }
  return "";
}

export function pathBannerHtml(view) {
  if (!ST.pathMode) return "";
  const byId = view._nodeMap || new Map(view.nodes.map(n => [n.id, n]));
  const from = byId.get(ST.pathFrom), to = byId.get(ST.pathTo);
  const route = ST.pathResult;
  const complete = Boolean(from && to);
  const failed = complete && !route;
  const width = CORRIDOR_WIDTHS[ST.pathWidth] || CORRIDOR_WIDTHS.narrow;
  const chips = Object.values(CORRIDOR_WIDTHS).map(cw =>
    `<button type="button" class="ww-chip ${width === cw ? "is-on" : ""}" data-wwact="set-path-width"
       data-val="${esc(cw.key)}" aria-pressed="${width === cw}" data-tooltip="${esc(cw.capacity)}">
       <i class="fa-solid ${esc(cw.icon)}"></i>${esc(cw.short)}
     </button>`).join("");
  const message = !from ? "Выберите начало маршрута" : !to ? "Выберите конечный узел"
    : failed ? "Нет пути для выбранного габарита"
    : `Переходов ${route.hops}${route.breachedCount ? ` · Прорывов ${route.breachedCount}` : ""}${route.nexusHops ? ` · Нексус ${route.nexusHops}` : ""}`;
  const endpoints = complete ? from.name + " → " + to.name : from?.name || "";
  const action = complete ? "clear-path" : "toggle-path-mode";
  const tip = complete ? "Сбросить маршрут" : "Закрыть режим маршрута";
  return `<div class="ww-stage-banner is-route ${failed ? "is-danger" : ""}">
    <span class="ww-route-summary" role="status" data-tooltip="${esc(endpoints)}">
      <i class="fa-solid ${failed ? "fa-triangle-exclamation" : "fa-route"}"></i> ${esc(message)}
    </span>
    <span class="ww-chips" role="group" aria-label="Габарит отряда">${chips}</span>
    <button type="button" class="ww-ico-btn" data-wwact="${action}" data-tooltip="${tip}" aria-label="${tip}">
      <i class="fa-solid fa-xmark"></i>
    </button>
  </div>`;
}

export function activeModeBannerHtml(W, isGM, view) {
  if (ST.pathMode) return pathBannerHtml(view);
  if (isGM && ST.asPlayer) return webwayPlayerViewBannerHtml(W, isGM);
  if (!isGM || ST.asPlayer || ST.tool === "select") return "";
  const exitBtn = `<button type="button" class="ww-banner-exit" data-wwtool="select" data-tooltip="Вернуться к инструменту «Выбор» (Esc)"><i class="fa-solid fa-xmark"></i> Выбор (Esc)</button>`;
  if (ST.tool === "node") {
    const kd = WEBWAY_NODE_KINDS[ST.nodeKind] || WEBWAY_NODE_KINDS.webwayGate;
    return `<div class="ww-stage-banner is-tool">
      <i class="fa-solid ${esc(kd.icon)}" style="color:${esc(kd.color)}"></i>
      <span>Поставить узел: <b>${esc(kd.label)}</b> — кликните в нужное место карты</span>
      ${exitBtn}
    </div>`;
  }
  if (ST.tool === "corridor") {
    const fromN = ST.corridorFrom ? W.nodes.find(n => n.id === ST.corridorFrom) : null;
    const wDef = CORRIDOR_WIDTHS[ST.corridorWidth] || CORRIDOR_WIDTHS.medium;
    const msg = fromN
      ? `Коридор от <b>«${esc(fromN.name)}»</b> → кликните второй узел`
      : `Коридор (${esc(wDef.short)}): кликните первый узел или протяните А → Б`;
    return `<div class="ww-stage-banner is-tool">
      <i class="fa-solid fa-route"></i>
      <span>${msg}</span>
      ${fromN ? `<button type="button" class="ww-banner-exit" data-wwact="cancel-corridor"><i class="fa-solid fa-ban"></i> Сброс</button>` : ""}
      ${exitBtn}
    </div>`;
  }
  if (ST.tool === "zone") {
    const zd = WEBWAY_ZONE_KINDS[ST.zoneKind] || WEBWAY_ZONE_KINDS.breached;
    return `<div class="ww-stage-banner is-tool">
      <i class="fa-solid ${esc(zd.icon)}" style="color:${esc(zd.stroke)}"></i>
      <span>Зона: <b>${esc(zd.label)}</b> — кликните или растяните область ЛКМ</span>
      ${exitBtn}
    </div>`;
  }
  if (ST.tool === "stability") {
    const sd = WEBWAY_STABILITY[ST.stability] || WEBWAY_STABILITY.stable;
    return `<div class="ww-stage-banner is-tool">
      <i class="fa-solid fa-bolt" style="color:${esc(sd.color)}"></i>
      <span>Кисть стабильности → <b>${esc(sd.label)}</b>: кликайте по узлам и коридорам</span>
      ${exitBtn}
    </div>`;
  }
  if (ST.tool === "fog") {
    return `<div class="ww-stage-banner is-tool">
      <i class="fa-solid fa-eye"></i>
      <span>Кисть тумана: кликайте по узлам, коридорам или зонам (скрыть / открыть)</span>
      ${exitBtn}
    </div>`;
  }
  if (ST.tool === "erase") {
    return `<div class="ww-stage-banner is-tool is-danger">
      <i class="fa-solid fa-eraser"></i>
      <span>Ластик: кликните по узлу, коридору или зоне для удаления</span>
      ${exitBtn}
    </div>`;
  }
  return "";
}

export function syncStageCtlButtons(host) {
  const use3d = is3DActive();
  const engBtn = host.querySelector('[data-wwact="toggle-engine"]');
  if (engBtn) {
    const ic = engBtn.querySelector("i");
    const sp = engBtn.querySelector("span");
    if (ic) ic.className = `fa-solid ${use3d ? "fa-cube" : "fa-map"}`;
    if (sp) sp.textContent = use3d ? "3D Сфера" : "2D Схема";
    engBtn.classList.toggle("is-on", use3d);
  }
  const pBtn = host.querySelector('[data-wwact="cam-pause"]');
  if (pBtn) {
    const ic = pBtn.querySelector("i");
    if (ic) ic.className = `fa-solid ${ST.paused ? "fa-play" : "fa-pause"}`;
    pBtn.classList.toggle("is-on", ST.paused);
  }
  host.querySelectorAll('[data-wwact="cam-preset"]').forEach(b => {
    b.classList.toggle("is-on", b.dataset.val === ST.camPreset);
  });
  host.querySelectorAll("[data-wwlayer]").forEach(b => {
    const k = b.dataset.wwlayer;
    if (k && Object.prototype.hasOwnProperty.call(ST.layers, k)) {
      b.classList.toggle("is-off", !ST.layers[k]);
      b.setAttribute("aria-pressed", String(Boolean(ST.layers[k])));
    }
  });
}

export function ensureScaffold(host) {
  if (host.dataset.wwHydrated === "1") return;
  // Освобождаем прежние WebGL2-контексты и ResizeObserver при пересборке DOM (исключает утечку GPU-памяти!)
  if (ST.gl) { ST.gl.dispose(); ST.gl = null; }
  if (ST.diorama) { ST.diorama.dispose({ releaseContext: true }); ST.diorama = null; }
  if (ST.resizeObs) { ST.resizeObs.disconnect(); ST.resizeObs = null; }
  ST.stageW = 0;
  ST.stageH = 0;
  ST.stageRect = null;
  ST.camCfgKey = "";
  host.dataset.wwHydrated = "1";
  host.innerHTML = `
    <div class="ww-top-slot" style="display:contents"></div>
    <div class="ww-rail-slot" style="display:contents"></div>
    <div class="ww-stage is-3d">
      <canvas class="ww-gl"></canvas>
      <canvas class="ww-dio-gl"></canvas>
      <canvas class="ww-ov2d"></canvas>
      <canvas class="ww-canvas"></canvas>
      <div class="ww-stage-top">
        <div class="ww-legend" role="group" aria-label="Фильтры слоёв Паутины">
          <button type="button" class="ww-leg-item" data-wwlayer="arterial" data-tooltip="Переключить главные артерии"><i class="ww-leg-swatch is-giant" style="--c:#78c1d9"></i>Артерии</button>
          <button type="button" class="ww-leg-item" data-wwlayer="secondary" data-tooltip="Переключить ветви и капилляры"><i class="ww-leg-swatch is-med" style="--c:#6b91b9"></i>Ветви</button>
          <button type="button" class="ww-leg-item" data-wwlayer="breached" data-tooltip="Переключить прорывы Варпа и нарушенные пути"><i class="ww-leg-swatch is-med" style="--c:#ff638a"></i>Прорывы</button>
          <button type="button" class="ww-leg-item" data-wwlayer="rings" data-tooltip="Переключить орбитальные рунные кольца"><i class="ww-leg-swatch is-narrow" style="--c:#82b5e0"></i>Кольца</button>
          <button type="button" class="ww-leg-item" data-wwlayer="strata" data-tooltip="Переключить сферы и сетку эшелонов"><i class="ww-leg-swatch is-narrow" style="--c:#5ce6f2"></i>Слои</button>
          <button type="button" class="ww-leg-item" data-wwlayer="labels" data-tooltip="Показать / скрыть подписи узлов и зон (L)"><i class="fa-solid fa-tags" style="font-size:10px;opacity:0.86"></i>Подписи</button>
        </div>
        <div class="ww-banner-slot"></div>
      </div>
      <div class="ww-empty-slot"></div>
      <div class="ww-strata-slot"></div>
      <div class="ww-stage-hint"></div>
      <div class="ww-stage-ctl">
        <button type="button" class="ww-btn is-sm ww-3d-only" data-wwact="cam-preset" data-val="cinematic" data-tooltip="Низкий 3D-облёт (Battlefleet)"><i class="fa-solid fa-jet-fighter-up"></i></button>
        <button type="button" class="ww-btn is-sm ww-3d-only is-on" data-wwact="cam-preset" data-val="overview" data-tooltip="3D Паутина — объёмный обзор"><i class="fa-solid fa-cube"></i></button>
        <button type="button" class="ww-btn is-sm ww-3d-only" data-wwact="cam-preset" data-val="top" data-tooltip="Вид строго сверху"><i class="fa-solid fa-border-all"></i></button>
        <button type="button" class="ww-btn is-sm ww-3d-only" data-wwact="cam-tilt" data-tooltip="Переключить 3D-наклон / плоский вид сверху"><i class="fa-solid fa-layer-group"></i></button>
        <button type="button" class="ww-btn is-sm ww-3d-only" data-wwact="cam-pause" data-tooltip="Пауза / пуск 3D-анимации"><i class="fa-solid fa-pause"></i></button>
        <button type="button" class="ww-btn is-sm" data-wwact="export-png" data-tooltip="Сохранить снимок Паутины (PNG)"><i class="fa-solid fa-camera"></i></button>
        <button type="button" class="ww-btn is-sm" data-wwact="zoom" data-val="1.25" data-tooltip="Приблизить"><i class="fa-solid fa-plus"></i></button>
        <button type="button" class="ww-btn is-sm" data-wwact="zoom" data-val="0.8" data-tooltip="Отдалить"><i class="fa-solid fa-minus"></i></button>
        <button type="button" class="ww-btn is-sm" data-wwact="fit" data-tooltip="Вписать всю Паутину"><i class="fa-solid fa-expand"></i></button>
        <button type="button" class="ww-btn is-sm ww-mode-switch" data-wwact="toggle-engine" data-tooltip="Переключить вид: объёмная 3D-сфера ↔ плоская 2D-схема (удобно для точного черчения)"><i class="fa-solid fa-cube"></i><span>3D</span></button>
      </div>
      <div class="ww-warp-flash" aria-hidden="true"></div>
    </div>
    <aside class="ww-insp"></aside>`;

  const glCanvas = host.querySelector(".ww-gl");
  if (glCanvas) {
    ST.gl = new WebwayHololithWebGL(glCanvas, {
      onRestored: () => { ST.dirtyFrame = true; CTRL_HOOKS.drawFrame?.(); },
      onAssetReady: () => { ST.dirtyFrame = true; if (ST.paused || isAnimOff()) CTRL_HOOKS.drawFrame?.(); }
    });
    if (!ST.gl.ok) ST.mode3d = false;
  }
  const stageEl = host.querySelector(".ww-stage");
  if (stageEl && typeof ResizeObserver === "function") {
    ST.resizeObs = new ResizeObserver(entries => {
      const cr = entries[0]?.contentRect;
      if (!cr) return;
      const w = Math.round(cr.width), h = Math.round(cr.height);
      if (w >= 20 && h >= 20 && (w !== ST.stageW || h !== ST.stageH)) {
        ST.stageW = w;
        ST.stageH = h;
        ST.hudHeight = (stageEl.querySelector(".ww-stage-top")?.offsetHeight || 30) + 18;
        ST.stageRect = null;
        ST.camCfgKey = "";
        ST.dirtyFrame = true;
        if (D.open && D.tab === "webway" && (ST.paused || isAnimOff())) CTRL_HOOKS.drawFrame?.();
      }
    });
    ST.resizeObs.observe(stageEl);
  }
  CTRL_HOOKS.wireWebwayEvents?.(host);
  CTRL_HOOKS.wireWebwayKeyboard?.();
}

// ── Переходы в Материум и Карманную Звёздную Систему ─────────────────────

export function jumpToMaterium(node) {
  if (!node) return;
  const isGM = Boolean(game.user?.isGM);
  const allowHidden = isGM && !ST.asPlayer;
  const A = atlas();
  if (node.linkedSystemId) {
    const sysActor = game.actors?.get?.(node.linkedSystemId);
    if (sysActor && (allowHidden || isActorVisibleInCurrentView(sysActor, 2))) {
      CTRL_HOOKS.stopWebwayLoop?.();
      D.returnTab = "";
      D.tab = "map";
      D.layer = "sector";
      D.sel = { kind: "system", id: node.linkedSystemId };
      CB.refresh();
      const pos = A?.pos?.[node.linkedSystemId];
      if (pos) setTimeout(() => centerOn(pos, 950), 40);
      return;
    }
  }
  if (node.linkedWorldId) {
    const w = (A?.worlds || []).find(x => x.id === node.linkedWorldId);
    if (w && (allowHidden || !w.gmOnly)) {
      CTRL_HOOKS.stopWebwayLoop?.();
      D.returnTab = "";
      D.tab = "map";
      D.layer = "sector";
      D.sel = { kind: "world", id: w.id };
      CB.refresh();
      setTimeout(() => centerOn([w.x, w.y], 950), 40);
      return;
    }
  }
  ui.notifications?.info("Эти врата пока не привязаны к доступной точке в Материуме.");
}

export async function openPocket3D(node) {
  if (!node?.pocketSystemId) return;
  const isGM = Boolean(game.user?.isGM);
  const allowHidden = isGM && !ST.asPlayer;
  const actor = game.actors?.get?.(node.pocketSystemId);
  if (!actor || (!allowHidden && !isActorVisibleInCurrentView(actor, 2))) {
    ui.notifications?.warn("Связанная карманная система не найдена или недоступна.");
    return;
  }
  CTRL_HOOKS.stopWebwayLoop?.();
  D.returnTab = "webway";
  D.tab = "map";
  D.sel = { kind: "system", id: actor.id };
  await enterSystem(actor.id, { animate: false });
}

export function exportWebwayPng(host) {
  try {
    const stage = host.querySelector(".ww-stage");
    const rect = stage?.getBoundingClientRect();
    const w = Math.max(200, Math.round((rect?.width || 1200) * Math.min(2, devicePixelRatio || 1)));
    const h = Math.max(200, Math.round((rect?.height || 720) * Math.min(2, devicePixelRatio || 1)));
    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const ctx = out.getContext("2d");
    if (ST.level === 2) {
      // PNG reads the WebGL canvas synchronously (preserveDrawingBuffer=false).
      ST.diorama?.invalidateFrame?.();
      CTRL_HOOKS.drawFrame?.();
      const glC = host.querySelector(".ww-dio-gl");
      const ovC = host.querySelector(".ww-ov2d");
      if (glC) ctx.drawImage(glC, 0, 0, w, h);
      if (ovC) ctx.drawImage(ovC, 0, 0, w, h);
    } else if (is3DActive()) {
      CTRL_HOOKS.drawFrame?.();
      const glC = host.querySelector(".ww-gl");
      const ovC = host.querySelector(".ww-ov2d");
      if (glC) ctx.drawImage(glC, 0, 0, w, h);
      if (ovC) ctx.drawImage(ovC, 0, 0, w, h);
    } else {
      const c2 = host.querySelector(".ww-canvas");
      if (c2) ctx.drawImage(c2, 0, 0, w, h);
    }
    const a = document.createElement("a");
    a.download = ST.level === 2
      ? `diorama-${ST.dioramaData?.id || "commorragh"}.png`
      : `webway-${activeAtlasId() || "sector"}.png`;
    a.href = out.toDataURL("image/png");
    a.click();
  } catch (err) {
    console.warn("warhammer-dbc | Webway PNG export failed:", err);
  }
}
