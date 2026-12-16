// module/apps/sector/webway-tab.mjs
// Тонкий ленивый загрузчик подвкладки «Паутина» (0 нагрузки на старте Foundry).

import { D, CB, setOpenFlag, atlasRaw } from "./state-storage.mjs";

let _wwMod = null;
let _wwLoading = null;
let _pendingFocusNodeId = "";

/** Видна ли подвкладка «Паутина» текущему пользователю. */
export function isWebwayTabVisible(A = null) {
  if (game.user?.isGM) return true;
  const raw = A?.webway ?? atlasRaw()?.webway;
  if (!raw || raw.enabled === false) return false;
  return Array.isArray(raw.nodes) && raw.nodes.length > 0;
}

export function ensureWebwayLoaded() {
  if (_wwMod) return true;
  if (!_wwLoading) {
    _wwLoading = import("./webway/webway-controller.mjs")
      .then(m => {
        _wwMod = m;
        CB.refresh();
        if (_pendingFocusNodeId) {
          const nid = _pendingFocusNodeId;
          _pendingFocusNodeId = "";
          _wwMod.focusWebwayNode?.(nid);
        }
      })
      .catch(err => {
        console.error("warhammer-dbc | lazy webway load", err);
        _wwLoading = null;
      });
  }
  return false;
}

export function renderWebwayTab(el, ctx) {
  const host = el?.querySelector?.(".sx-webway");
  if (!host) return;
  if (ensureWebwayLoaded()) {
    _wwMod.renderWebwayTab(el, ctx);
  } else {
    host.innerHTML = `<div class="ww-empty" style="grid-column:1 / -1;grid-row:1 / -1">
      <i class="fa-solid fa-dharmachakra"></i>
      <b>Пробуждение Атласа Паутины…</b>
      <p>Психокостяная проекция золотых коридоров загружается.</p>
    </div>`;
  }
}

export function stopWebwayTab() {
  _wwMod?.stopWebwayLoop?.();
}

export function resizeWebwayTab() {
  _wwMod?.resizeWebwayCanvas?.();
}

/** Открыть подвкладку «Паутина» (опционально с фокусом на конкретных Вратах). */
export function openWebwayTab(nodeId = "") {
  setOpenFlag(true);
  D.returnTab = "";
  D.tab = "webway";
  if (nodeId) {
    if (_wwMod) {
      CB.refresh();
      _wwMod.focusWebwayNode?.(nodeId);
      return;
    }
    _pendingFocusNodeId = nodeId;
  }
  CB.refresh();
}
