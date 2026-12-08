// ════════════════════════════════════════════════════════════════════════
//  КАРТОГРАФ СЕКТОРА — выдвижная шторка сверху экрана (v2, «имперская
//  картография»). Фасад модулей module/apps/sector/*.
//  • По умолчанию — карта для просмотра (у всех, включая Мастера): досье
//    систем, субсекторов, маршрутов. Редактор — отдельный режим Мастера
//    (кнопка «Редактор карты»): рисование секторов/субсекторов/зон,
//    маршруты, подписи, расстановка систем.
//  • Подписи постоянного экранного размера, расставляются без наложений;
//    не поместившиеся — по наведению.
//  • Импорт журнала со списком миров создаёт ЗВЁЗДНЫЕ СИСТЕМЫ (акторы):
//    субсекторы делят сектор на ячейки (Вороной), секреты журнала уходят
//    в заметки Мастера, скверна/карантин скрыты от игроков.
//  Данные карты — world-настройка `sectorAtlas`.
// ════════════════════════════════════════════════════════════════════════

import { captureScroll } from "../helpers/scroll-keeper.mjs";
import { esc } from "../helpers/html.mjs";
import {
  NS, W, H, EL_ID, ZONE_KINDS, ROUTE_KINDS,
  D, RT, editing, setOpenFlag, registerSectorSettings, registerSectorCallbacks,
  atlas, atlasRaw, saveAtlas, inspObjKey
} from "./sector/state-storage.mjs";
import { buildCtx, handleSectorFleetSocket } from "./sector/systems-ctx.mjs";
import {
  renderHead, renderTools, toolHint, renderCartouche, renderLegend,
  renderOverlays, renderRulerBanner, renderMap, renderSystemLayer,
  scheduleMap, setView, enterSystem, applyCam
} from "./sector/map-render.mjs";
import { renderInspector } from "./sector/inspector.mjs";
import { ensureProtLoaded, renderProtectorateTab, openProtectorate } from "./sector/protectorate-tab.mjs";
import { wireSectorDrawer } from "./sector/editor-wire.mjs";
import { worldProfile } from "./sector/journal-import.mjs";

export {
  ZONE_KINDS,
  ROUTE_KINDS,
  registerSectorSettings,
  openProtectorate,
  handleSectorFleetSocket,
  worldProfile
};

// ════════════════════════════════════════════════════════════════════════
//  Монтаж и обновление
// ════════════════════════════════════════════════════════════════════════
export function initSectorDrawer() {
  if (document.getElementById(EL_ID)) return;
  const el = document.createElement("div");
  el.id = EL_ID;
  el.className = "wh-sector";
  document.body.appendChild(el);
  el.innerHTML = `
    <a class="sx-handle" data-act="toggle" data-tooltip="Картограф сектора"><i class="fa-solid fa-book-atlas"></i><span class="sx-handle-name"></span><i class="fa-solid fa-chevron-down sx-handle-car"></i></a>
    <div class="sx-panel">
      <header class="sx-head"></header>
      <a class="sx-handle-close" data-act="toggle" data-tooltip="Свернуть шторку"><i class="fa-solid fa-chevron-up"></i><span>Свернуть</span><i class="fa-solid fa-chevron-up"></i></a>
      <div class="sx-body">
        <div class="sx-tools"></div>
        <div class="sx-mapwrap">
          <svg class="sx-map" xmlns="http://www.w3.org/2000/svg"></svg>
          <div class="sx-sysview"></div>
          <div class="sv-hover sx-hovercard"></div>
          <svg class="sx-compass" viewBox="-50 -50 100 100" aria-hidden="true">
            <circle class="rim" r="38"/><circle class="rim dash" r="44"/><circle class="rim" r="12"/>
            <path class="ray" d="M0-46 6-6 0 0Z"/><path class="ray dk" d="M0-46-6-6 0 0Z"/><path class="ray" d="M0 46-6 6 0 0Z"/><path class="ray dk" d="M0 46 6 6 0 0Z"/>
            <path class="ray" d="M46 0 6 6 0 0Z"/><path class="ray dk" d="M46 0 6-6 0 0Z"/><path class="ray" d="M-46 0-6-6 0 0Z"/><path class="ray dk" d="M-46 0-6 6 0 0Z"/>
            <path class="ray" d="M0-24 3-3 24 0 3 3 0 24-3 3-24 0-3-3Z" transform="rotate(45)" opacity=".5"/>
            <text y="-30">С</text><text y="36">Ю</text><text x="33" y="3">В</text><text x="-33" y="3">З</text>
          </svg>
          <div class="sx-cartouche"></div><div class="sx-overlays"></div><div class="sx-ruler-slot"></div><div class="sx-mapctl"><a data-act="map-zoom" data-z="0.78" data-tooltip="Приблизить"><i class="fa-solid fa-plus"></i></a><a data-act="map-zoom" data-z="1.28" data-tooltip="Отдалить"><i class="fa-solid fa-minus"></i></a><a data-act="map-fit" data-tooltip="Показать весь сектор"><i class="fa-solid fa-expand"></i></a></div><div class="sx-legend"></div><div class="sx-hint"></div>
        </div>
        <aside class="sx-insp"></aside>
        <div class="sx-prot"></div>
      </div>
    </div>`;
  wireSectorDrawer(el);
  refreshSectorDrawer();
  for (const h of ["createActor", "updateActor", "deleteActor"]) {
    Hooks.on(h, async a => {
      const isActiveGM = game.users?.activeGM ? game.user === game.users.activeGM : game.user.isGM;
      if (h === "deleteActor" && isActiveGM && (a?.type === "starSystem" || a?.type === "ship")) {
        const A = atlas();
        let dirty = false;
        if (a.type === "starSystem") {
          if (A.pos[a.id]) { delete A.pos[a.id]; dirty = true; }
          if (A.flags[a.id]) { delete A.flags[a.id]; dirty = true; }
          const rLen = A.routes.length;
          A.routes = A.routes.filter(r => r.a !== a.id && r.b !== a.id);
          if (A.routes.length !== rLen) dirty = true;
          for (const sh of Object.values(A.ships)) if (sh.sys === a.id) { sh.sys = ""; sh.body = ""; dirty = true; }
          if (A.plan && (A.plan.from === a.id || A.plan.to === a.id)) { A.plan = null; dirty = true; }
        } else if (a.type === "ship" && A.ships[a.id]) {
          delete A.ships[a.id];
          if (A.plan?.ship === a.id) A.plan = null;
          dirty = true;
        }
        if (dirty) await saveAtlas(A);
      }
      if (!D.open) return;
      if (a?.type === "starSystem" || (a?.type === "ship" && atlasRaw()?.ships?.[a.id])) refreshSectorDrawer();
    });
  }
  for (const h of ["createItem", "updateItem", "deleteItem"]) {
    Hooks.on(h, i => {
      if (!D.open) return;
      if (i?.parent?.type === "starSystem" || (i?.parent?.type === "ship" && atlasRaw()?.ships?.[i.parent.id])) refreshSectorDrawer();
    });
  }
  window.addEventListener("resize", () => {
    if (!D.open || D.tab !== "map") return;
    if (D.layer === "system") { const host = document.querySelector(`#${EL_ID} .sx-sysview`); if (host) applyCam(host); }
    else scheduleMap();
  });
}

export function toggleSectorDrawer(force) {
  setOpenFlag(typeof force === "boolean" ? force : !D.open);
  refreshSectorDrawer();
}

/** Открыть шторку и войти в систему (кнопка «На карте» на листе системы). */
export function focusSystemOnMap(actorId) {
  const p = atlasRaw()?.pos?.[actorId];
  setOpenFlag(true);
  D.tab = "map";
  D.edit = false;
  D.sel = { kind: "system", id: actorId };
  if (!p) {
    ui.notifications.info(game.user.isGM
      ? "Система ещё не на карте — включите «Редактор карты» и поставьте её."
      : "Этой системы пока нет на карте сектора.");
  }
  if (p) {
    if (D.layer !== "system") D.view = { x: -40, y: -40, w: W + 80, h: (W + 80) * H / W };
    enterSystem(actorId, { animate: false });
  } else {
    refreshSectorDrawer();
  }
}

export function refreshSectorDrawer() {
  const el = document.getElementById(EL_ID);
  if (!el || RT.busy) return;
  RT.busy = true;
  try {
    el.classList.toggle("open", D.open);
    el.classList.toggle("is-edit", editing());
    el.querySelector(".sx-handle-name").textContent = game.settings.get(NS, "defaultSector") || "Сектор";
    if (!D.open) return;
    RT.ctx = buildCtx();
    const headEl = el.querySelector(".sx-head");
    const activeSearch = document.activeElement?.matches?.(`#${EL_ID} [data-f="search"]`);
    if (!activeSearch) headEl.innerHTML = renderHead(RT.ctx);
    el.querySelector(".sx-body").dataset.tab = D.tab;
    el.querySelector(".sx-tools").innerHTML = editing() && D.tab === "map" ? renderTools() : "";
    if (D.layer === "system" && !game.actors.get(D.sysId)) { D.layer = "sector"; D.body = null; }
    el.querySelector(".sx-mapwrap").classList.toggle("in-sys", D.layer === "system" && D.tab === "map");
    el.querySelector(".sx-mapwrap").classList.toggle("coursing", !!D.course);
    if (D.tab === "map") {
      if ((D.overlay === "protectorate" || D.overlay === "threats") && !ensureProtLoaded()) { /* догрузится асинхронно */ }
      if (D.layer === "system") renderSystemLayer(el, RT.ctx); else renderMap(el, RT.ctx);
      // Панель — только если содержимое изменилось (фазы анимаций не считаются):
      // не сбрасываются вращение глобуса, прокрутка и фокус.
      const ins = el.querySelector(".sx-insp"), html = renderInspector(RT.ctx), key = html.replace(/--g?c?d:[^;"']+/g, "");
      if (key !== RT.inspKey || !ins.firstElementChild) {
        // Тот же объект — прокрутка остаётся; другой объект — панель сначала.
        const same = RT.inspObj === inspObjKey(), restore = same ? captureScroll(ins) : null;
        ins.innerHTML = html; RT.inspKey = key; RT.inspObj = inspObjKey();
        restore?.();
      }
      el.querySelector(".sx-cartouche").innerHTML = renderCartouche(RT.ctx);
      el.querySelector(".sx-overlays").innerHTML = renderOverlays();
      el.querySelector(".sx-ruler-slot").innerHTML = D.layer === "sector" ? renderRulerBanner(RT.ctx) : "";
      el.querySelector(".sx-legend").innerHTML = renderLegend();
      el.querySelector(".sx-hint").innerHTML = editing() ? toolHint()
        : D.ruler ? `<i class="fa-solid fa-ruler"></i> Режим дальномера: кликните по двум системам на карте · Esc — выход`
        : D.course ? `<i class="fa-solid fa-route"></i> Курс «${esc(game.actors.get(D.course)?.name || "")}»: выберите систему назначения на карте · Esc — отмена` : "";
    } else {
      renderProtectorateTab(el, RT.ctx);
    }
  } catch (e) {
    console.error("warhammer-dbc | sector drawer", e);
  } finally {
    RT.busy = false;
  }
}

registerSectorCallbacks({
  refresh: refreshSectorDrawer,
  toggle: toggleSectorDrawer,
  focusSystem: focusSystemOnMap,
  setView,
  scheduleMap
});
