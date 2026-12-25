// КАРТОГРАФ СЕКТОРА — выдвижная шторка сверху экрана. Фасад модулей module/apps/sector/*.
// Данные карты — world-настройка `sectorAtlas`.

import { captureScroll } from "../helpers/scroll-keeper.mjs";
import { esc } from "../helpers/html.mjs";
import { setHoloAmbienceActive } from "./sector/holo-audio.mjs";
import {
  EL_ID, ZONE_KINDS, ROUTE_KINDS, D, RT, editing, setOpenFlag, registerSectorSettings, registerSectorCallbacks,
  atlas, atlasRaw, rawEnvelope, inspObjKey, fitViewRect, activeAtlasName, setActiveAtlas, purgeDeletedActor,
  findAtlasIdForSystem, isProtectorateEnabled, isRealGM, isActorVisibleInCurrentView
} from "./sector/state-storage.mjs";
import { buildCtx, handleSectorFleetSocket } from "./sector/systems-ctx.mjs";
import {
  renderHead, renderTools, toolHint, renderCartouche, renderFleetHelm, renderLegend, renderOverlays,
  renderPlayerViewBanner, renderEraBar, renderRulerBanner, renderMap, renderSystemLayer, renderArchiveIndex,
  scheduleMap, setView, enterSystem, applyCam, pauseHololith, stopSystem3D, hydrateDossierPlanets3D, disposeDossierPlanets3D,
  COMPASS_TICKS_PATH
} from "./sector/map-render.mjs";
import { renderInspector } from "./sector/inspector.mjs";
import { ensureProtLoaded, renderProtectorateTab, openProtectorate } from "./sector/protectorate-tab.mjs";
import { isWebwayTabVisible, renderWebwayTab, stopWebwayTab, resizeWebwayTab, openWebwayTab } from "./sector/webway-tab.mjs";
import { wireSectorDrawer } from "./sector/editor-wire.mjs";
import { worldProfile } from "./sector/journal-import.mjs";

export { ZONE_KINDS, ROUTE_KINDS, registerSectorSettings, openProtectorate, openWebwayTab, handleSectorFleetSocket, worldProfile };
let _drawerAbort = null;
const _drawerHooks = [];
function _teardownDrawerListeners() {
  _drawerAbort?.abort(); _drawerAbort = null;
  while (_drawerHooks.length) { const [h, id] = _drawerHooks.pop(); globalThis.Hooks?.off?.(h, id); }
}
export function initSectorDrawer() {
  let el = document.getElementById(EL_ID);
  if (el?.dataset?.sxHydrated === "1") return;
  if (!el) { el = document.createElement("div"); el.id = EL_ID; el.className = "wh-sector"; document.body.appendChild(el); }
  el.dataset.sxHydrated = "1";
  const compassImg = globalThis.foundry?.utils?.getRoute?.("systems/warhammer-dbc/assets/rogue-trader/ui/rt-compass-rose.webp")
    ?? "/systems/warhammer-dbc/assets/rogue-trader/ui/rt-compass-rose.webp";
  el.innerHTML = `
    <a class="sx-handle sx-winged" role="button" tabindex="0" data-act="toggle" data-tooltip="Картограф сектора">
      <span class="sx-wing is-left" aria-hidden="true"></span>
      <span class="sx-handle-plate"><i class="fa-solid fa-book-atlas"></i><span class="sx-handle-tx"><small class="sx-handle-eye">КАРТА СЕКТОРА</small><span class="sx-handle-name"></span></span><i class="fa-solid fa-chevron-down sx-handle-car"></i></span>
      <span class="sx-wing is-right" aria-hidden="true"></span>
    </a>
    <div class="sx-panel">
      <header class="sx-head"></header>
      <a class="sx-handle-close" data-act="toggle" data-tooltip="Свернуть шторку"><i class="fa-solid fa-chevron-up"></i><span>Свернуть</span><i class="fa-solid fa-chevron-up"></i></a>
      <div class="sx-body">
        <div class="sx-tools"></div>
        <aside class="sx-archive"></aside>
        <div class="sx-mapwrap">
          <div class="sx-holo-stage"><canvas class="sx-gl"></canvas><canvas class="sx-ov2d"></canvas></div>
          <svg class="sx-map" xmlns="http://www.w3.org/2000/svg"></svg>
          <div class="sx-sysview"></div>
          <div class="sv-hover sx-hovercard"></div>
          <svg class="sx-compass" viewBox="-64 -78 128 142" role="button" aria-label="Роза ветров" data-tooltip="Роза ветров: клик — выровнять на Север · перетащить — повернуть карту · 2× клик / ПКМ — исходный ракурс">
            <rect class="cmp-readout-bg" x="-27" y="-76.5" width="54" height="13" rx="2"/>
            <text class="cmp-readout" x="0" y="-70" dominant-baseline="central">000° С</text>
            <polygon class="cmp-lubber" points="0,-57 -3.8,-63 3.8,-63"/>
            <circle class="rim outer" r="58"/><circle class="rim dash" r="46"/>
            <g class="sx-cmp-rotor"><path class="cmp-ticks" d="${COMPASS_TICKS_PATH}"/><image class="compass-art" href="${esc(compassImg)}" x="-41" y="-41" width="82" height="82" preserveAspectRatio="xMidYMid meet"/><polygon class="cmp-north-tip" points="0,-46.5 -3.1,-39.5 0,-41.5 3.1,-39.5"/></g>
            <text class="cmp-lbl is-north" data-dir="N" x="0" y="-52.5" dominant-baseline="central">С</text><text class="cmp-lbl" data-dir="E" x="52.5" y="0" dominant-baseline="central">В</text><text class="cmp-lbl" data-dir="S" x="0" y="52.5" dominant-baseline="central">Ю</text><text class="cmp-lbl" data-dir="W" x="-52.5" y="0" dominant-baseline="central">З</text>
          </svg>
          <div class="sx-scalebar" aria-hidden="true"></div><div class="sx-coords" aria-hidden="true">COORD ---, ---</div>
          <div class="sx-top-hud"><div class="sx-top-left"><div class="sx-cartouche"></div><div class="sx-erabar"></div></div><div class="sx-overlays"></div></div><div class="sx-pview-slot"></div><div class="sx-ruler-slot"></div><div class="sx-helm-slot"></div><div class="sx-mapctl"><a class="sx-holo-only sx-cam-preset" data-act="holo-view" data-view="cinematic" data-tooltip="Низкий 3D-облёт (Battlefleet)"><i class="fa-solid fa-jet-fighter-up"></i></a><a class="sx-holo-only sx-cam-preset" data-act="holo-view" data-view="overview" data-tooltip="3D Гололит — общий обзор"><i class="fa-solid fa-cube"></i></a><a class="sx-holo-only sx-cam-preset" data-act="holo-view" data-view="top" data-tooltip="Вид строго сверху (2D)"><i class="fa-solid fa-border-all"></i></a><a class="sx-holo-only" data-act="holo-tilt" data-tooltip="Переключить 3D-наклон / плоский вид сверху"><i class="fa-solid fa-layer-group"></i></a><a class="sx-holo-only" data-act="holo-pause" data-tooltip="Пауза / пуск анимации гололита"><i class="fa-solid fa-pause"></i></a><a class="sx-holo-only" data-act="holo-export" data-tooltip="Сохранить снимок карты (PNG)"><i class="fa-solid fa-camera"></i></a><a data-act="map-zoom" data-z="0.78" data-tooltip="Приблизить"><i class="fa-solid fa-plus"></i></a><a data-act="map-zoom" data-z="1.28" data-tooltip="Отдалить"><i class="fa-solid fa-minus"></i></a><a data-act="map-fit" data-tooltip="Показать весь сектор"><i class="fa-solid fa-expand"></i></a></div><div class="sx-legend"></div><div class="sx-hint"></div>
        </div>
        <aside class="sx-insp"></aside>
        <div class="sx-prot"></div>
        <div class="sx-webway"></div>
      </div>
    </div>`;
  D.view = fitViewRect(atlas());
  wireSectorDrawer(el);
  refreshSectorDrawer();
  _teardownDrawerListeners();
  _drawerAbort = typeof AbortController === "function" ? new AbortController() : null;
  const sig = _drawerAbort?.signal;
  let _drawerRefreshRaf = 0, resizeRaf = 0;
  sig?.addEventListener("abort", () => {
    if (_drawerRefreshRaf) cancelAnimationFrame(_drawerRefreshRaf);
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    _drawerRefreshRaf = 0; resizeRaf = 0;
  }, { once: true });
  const scheduleDrawerRefresh = () => {
    if (!D.open || _drawerRefreshRaf) return;
    _drawerRefreshRaf = requestAnimationFrame(() => { _drawerRefreshRaf = 0; if (D.open) refreshSectorDrawer(); });
  };
  for (const h of ["createActor", "updateActor", "deleteActor"]) {
    _drawerHooks.push([h, Hooks.on(h, async a => {
      if (h === "deleteActor" && (a?.type === "starSystem" || a?.type === "ship")) await purgeDeletedActor(a);
      if (D.open && (a?.type === "starSystem" || (a?.type === "ship" && atlasRaw()?.ships?.[a.id]))) scheduleDrawerRefresh();
    })]);
  }
  for (const h of ["createItem", "updateItem", "deleteItem"]) {
    _drawerHooks.push([h, Hooks.on(h, i => {
      if (D.open && (i?.parent?.type === "starSystem" || (i?.parent?.type === "ship" && atlasRaw()?.ships?.[i.parent.id]))) scheduleDrawerRefresh();
    })]);
  }
  window.addEventListener("resize", () => {
    if (!D.open || (D.tab !== "map" && D.tab !== "webway") || resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      if (!D.open) return;
      if (D.tab === "webway") { resizeWebwayTab(); return; }
      if (D.tab !== "map") return;
      if (D.layer === "system") { const host = document.querySelector(`#${EL_ID} .sx-sysview`); if (host) applyCam(host); }
      else scheduleMap();
    });
  }, sig ? { passive: true, signal: sig } : { passive: true });
}

export function toggleSectorDrawer(force) {
  setOpenFlag(typeof force === "boolean" ? force : !D.open);
  refreshSectorDrawer();
}

/** Открыть шторку и войти в систему (кнопка «На карте» на листе системы). */
export function focusSystemOnMap(actorId) {
  let p = atlasRaw()?.pos?.[actorId];
  if (!p) {
    const foundId = findAtlasIdForSystem(rawEnvelope(), actorId, { isGM: !!game.user?.isGM });
    if (foundId) { setActiveAtlas(foundId); p = atlasRaw()?.pos?.[actorId]; }
  }
  setOpenFlag(true); D.tab = "map"; D.edit = false; D.sel = { kind: "system", id: actorId };
  if (!p) {
    ui.notifications.info(game.user.isGM
      ? "Система ещё не на карте — включите «Редактор карты» и поставьте её."
      : "Этой системы пока нет на карте сектора.");
    refreshSectorDrawer();
    return;
  }
  if (D.layer !== "system") D.view = fitViewRect(atlas());
  enterSystem(actorId, { animate: false });
}

export function refreshSectorDrawer() {
  const el = document.getElementById(EL_ID);
  if (!el || RT.busy) return;
  RT.busy = true;
  try {
    el.classList.toggle("open", D.open); document.body?.classList?.toggle("wh-sector-open", Boolean(D.open));
    setHoloAmbienceActive(D.open);
    el.classList.toggle("is-edit", editing());
    el.classList.toggle("is-player-view", isRealGM() && Boolean(D.asPlayer));
    el.querySelector(".sx-handle-name").textContent = activeAtlasName();
    if (!D.open) { pauseHololith(); stopSystem3D(true); stopWebwayTab(); disposeDossierPlanets3D(el); return; }
    if (!isProtectorateEnabled()) {
      if (D.tab === "prot") D.tab = "map";
      if (D.overlay === "protectorate") D.overlay = "normal";
    }
    if (D.tab === "webway" && !isWebwayTabVisible()) D.tab = "map";
    RT.ctx = buildCtx();
    const headEl = el.querySelector(".sx-head");
    const activeSearch = document.activeElement?.matches?.(`#${EL_ID} [data-f="search"]`);
    if (!activeSearch) headEl.innerHTML = renderHead(RT.ctx);
    el.querySelector(".sx-body").dataset.tab = D.tab;
    el.querySelector(".sx-tools").innerHTML = editing() && D.tab === "map" && D.layer === "sector" ? renderTools(RT.ctx) : "";
    const archEl = el.querySelector(".sx-archive");
    const activeArSearch = document.activeElement?.matches?.(`#${EL_ID} [data-act="archive-search"]`);
    if (archEl && !activeArSearch) {
      const arHtml = renderArchiveIndex(RT.ctx);
      archEl.innerHTML = arHtml;
      archEl.classList.toggle("is-open", !!arHtml && D.archiveOpen !== false);
      archEl.classList.toggle("is-rail", !!arHtml && D.archiveOpen === false);
    }
    const sysDoc = D.layer === "system" ? game.actors.get(D.sysId) : null;
    if (D.layer === "system" && (!sysDoc || !isActorVisibleInCurrentView(sysDoc))) {
      if (D.sel?.kind === "system" && D.sel.id === D.sysId) D.sel = null;
      D.layer = "sector"; D.sysId = null; D.body = null; D.sysZoneId = null; stopSystem3D();
    }
    el.querySelector(".sx-mapwrap").classList.toggle("in-sys", D.layer === "system" && D.tab === "map");
    el.querySelector(".sx-mapwrap").classList.toggle("coursing", !!D.course);
    if (D.tab === "map") {
      stopWebwayTab();
      if ((D.overlay === "protectorate" || D.overlay === "threats") && !ensureProtLoaded()) { /* догрузится асинхронно */ }
      if (D.layer === "system") renderSystemLayer(el, RT.ctx); else { stopSystem3D(); renderMap(el, RT.ctx); }
      const ins = el.querySelector(".sx-insp");
      ins.classList.toggle("is-wide", !!D.inspWide && !D.inspCollapsed);
      ins.classList.toggle("is-collapsed", !!D.inspCollapsed);
      const html = D.inspCollapsed
        ? `<a class="sx-insp-rail" data-act="insp-collapse" data-tooltip="Развернуть Мировое досье"><i class="fa-solid fa-chevron-left"></i><span>ДОСЬЕ</span></a>`
        : renderInspector(RT.ctx);
      const key = html.replace(/--g?c?d:[^;"']+/g, "");
      const schedulePlanets = () => {
        if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => { if (D.open && ins.isConnected) hydrateDossierPlanets3D(ins); });
        else hydrateDossierPlanets3D(ins);
      };
      if (key !== RT.inspKey || !ins.firstElementChild) {
        const same = RT.inspObj === inspObjKey(), restore = same ? captureScroll(ins) : null;
        disposeDossierPlanets3D(ins);
        ins.innerHTML = html; RT.inspKey = key; RT.inspObj = inspObjKey();
        schedulePlanets();
        restore?.();
      } else schedulePlanets();
      el.querySelector(".sx-cartouche").innerHTML = renderCartouche(RT.ctx);
      el.querySelector(".sx-erabar").innerHTML = renderEraBar(RT.ctx);
      el.querySelector(".sx-overlays").innerHTML = renderOverlays();
      const pvSlot = el.querySelector(".sx-pview-slot"); if (pvSlot) pvSlot.innerHTML = renderPlayerViewBanner(RT.ctx);
      el.querySelector(".sx-ruler-slot").innerHTML = D.layer === "sector" ? renderRulerBanner(RT.ctx) : "";
      el.querySelector(".sx-helm-slot").innerHTML = D.layer === "sector" && !editing() ? renderFleetHelm(RT.ctx) : "";
      el.querySelector(".sx-legend").innerHTML = renderLegend();
      el.querySelector(".sx-hint").innerHTML = editing() ? toolHint()
        : D.ruler ? `<i class="fa-solid fa-ruler"></i> Режим дальномера: кликните по двум системам на карте · Esc — выход`
        : D.course ? `<i class="fa-solid fa-route"></i> Курс «${esc(game.actors.get(D.course)?.name || "")}»: выберите систему назначения на карте · Esc — отмена` : "";
    } else if (D.tab === "webway") {
      pauseHololith(); stopSystem3D(); disposeDossierPlanets3D(el);
      renderWebwayTab(el, RT.ctx);
    } else {
      pauseHololith(); stopSystem3D(); stopWebwayTab(); disposeDossierPlanets3D(el);
      renderProtectorateTab(el, RT.ctx);
    }
  } catch (e) {
    console.error("warhammer-dbc | sector drawer", e);
  } finally {
    RT.busy = false;
  }
}

registerSectorCallbacks({ refresh: refreshSectorDrawer, toggle: toggleSectorDrawer, focusSystem: focusSystemOnMap, setView, scheduleMap });
