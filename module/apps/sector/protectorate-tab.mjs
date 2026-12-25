// ════════════════════════════════════════════════════════════════════════
//  КАРТОГРАФ СЕКТОРА — вкладка «Протекторат» и ленивая загрузка v2-консоли.
// ════════════════════════════════════════════════════════════════════════

import { canManageProtectorate } from "../protectorate/state.mjs";
import { captureScroll } from "../../helpers/scroll-keeper.mjs";
import {
  D, CB, setOpenFlag, mergedProtectorateAtlas, isProtectorateEnabled,
  PROT_ZOOM_MIN, PROT_ZOOM_MAX, clampProtZoom
} from "./state-storage.mjs";

// Ленивая подгрузка движка и UI Протектората (нулевая нагрузка на старте Foundry).
let _protUI = null;
let _protEng = null;
let _protLoading = null;

export function getProtUI() { return _protUI; }
export function getProtEng() { return _protEng; }

export function ensureProtLoaded() {
  if (_protUI && _protEng) return true;
  if (!_protLoading) {
    _protLoading = Promise.all([import("../protectorate-ui.mjs"), import("../protectorate-engine.mjs")])
      .then(([u, e]) => { _protUI = u; _protEng = e; CB.refresh(); })
      .catch(err => { console.error("warhammer-dbc | lazy protectorate load", err); _protLoading = null; });
  }
  return false;
}

/** Применяет текущий масштаб консоли Протектората без перерисовки DOM. */
export function applyProtectorateZoom(el, val = D.protZoom) {
  const z = clampProtZoom(val);
  const prot = el?.querySelector?.(".sx-prot");
  if (prot) {
    prot.style.setProperty("--px-zoom", String(z));
    prot.classList.toggle("is-zoomed", z !== 1);
  }
  const lbl = el?.querySelector?.(".sx-pz-val");
  if (lbl) lbl.textContent = `${Math.round(z * 100)}%`;
  const minus = el?.querySelector?.('.sx-pz-btn[data-d^="-"]');
  const plus = el?.querySelector?.('.sx-pz-btn:not([data-d^="-"])');
  if (minus) minus.classList.toggle("is-limit", z <= PROT_ZOOM_MIN + 0.001);
  if (plus) plus.classList.toggle("is-limit", z >= PROT_ZOOM_MAX - 0.001);
  return z;
}

/** Отрисовка вкладки Протектората с сохранением прокрутки. */
export function renderProtectorateTab(el, ctx) {
  const prot = el.querySelector(".sx-prot");
  if (!prot) return;
  const restore = captureScroll(prot);
  if (ensureProtLoaded()) {
    prot.innerHTML = _protUI.renderProtectorateView(D, mergedProtectorateAtlas());
    _protUI.wireCampaignRetinueDrag?.(prot, { render: () => CB.refresh() });
  } else {
    prot.innerHTML = `<div class="px-empty"><i class="fa-solid fa-crown"></i><b>Загрузка консоли Протектората…</b></div>`;
  }
  applyProtectorateZoom(el, D.protZoom);
  restore();
}

/** Делегирование клика `[data-pact]` консоли Протектората. */
export async function handleProtClick(pa, ctx) {
  if (!_protUI) return;
  await _protUI.handleProtectorateAction(pa.dataset.pact, pa, D, {
    render: () => CB.refresh(),
    openMapSystem: id => { D.tab = "map"; CB.focusSystem(id); },
    atlasData: mergedProtectorateAtlas()
  });
}

/** Делегирование `change` для `[data-pfield]` / `[data-pbool]`. */
export async function handleProtChange(target) {
  if (!_protUI) return false;
  const field = target?.closest?.("[data-pfield], [data-pbool]") || target;
  if (!field?.dataset?.pfield && !field?.dataset?.pbool) return false;
  await _protUI.handleProtectorateFieldChange(field, () => CB.refresh());
  return true;
}

/** Делегирование `submit` для `form[data-pform]`. */
export async function handleProtSubmit(form) {
  if (_protUI) await _protUI.handleProtectorateSubmit(form, D, () => CB.refresh());
}

/** Контекстное меню планеты Протектората (`[data-pactor]`) с ленивой загрузкой. */
export function handleProtContextMenu(ev, pl) {
  ev.preventDefault();
  if (!canManageProtectorate()) return;
  const actorId = pl?.dataset?.pactor;
  const itemId = pl?.dataset?.pitem;
  import("../protectorate/planet-menu.mjs")
    .then(m => m.openPlanetContextMenu?.(ev, actorId, itemId, () => CB.refresh()))
    .catch(err => console.warn("warhammer-dbc | lazy planet menu:", err));
}

/** Снабжение или ремонт корабля у системы Протектората с карты. */
export async function handleShipProtDock(act, A) {
  const sh = game.actors.get(D.sel?.id);
  const sid = A.ships?.[D.sel?.id]?.sys;
  const sy = sid ? game.actors.get(sid) : null;
  if (!sh || !sy) return;
  const eng = await import("../protectorate-engine.mjs");
  if (act === "ship-resupply-map") await eng.resupplyShipAtProtectorate(sh, sy);
  else await eng.repairShipAtProtectorate(sh, sy);
  CB.refresh();
}

/** Открыть шторку сразу на «Протекторате» (замена старого окна «Обзор звёздных систем»). */
export function openProtectorate() {
  if (!isProtectorateEnabled()) {
    ui.notifications?.warn(game.user?.isGM
      ? "Протекторат отключён. Включить его можно в «Редакторе карты → Правка»."
      : "Протекторат отключён Мастером в этой кампании.");
    return;
  }
  setOpenFlag(true);
  D.tab = "prot";
  CB.refresh();
}
