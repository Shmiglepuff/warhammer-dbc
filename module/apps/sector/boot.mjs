// module/apps/sector/boot.mjs
// Лёгкая обёртка-загрузчик Картографа Сектора: регистрирует настройку sectorAtlas,
// монтирует верхнюю крылатую ручку #wh-sector .sx-handle и лениво подгружает
// полный модуль ../sector-drawer.mjs (~422 КБ, 27 файлов) только по первому клику / вызову.

import { resolveActiveSectorName } from "../scene-dock.mjs";
import { ensureRequiredStyle } from "../../helpers/lazy-css.mjs";

const NS = "warhammer-dbc";
const KEY = "sectorAtlas";
const SR_SYNC_KEY = "silenceReachSyncVersion";
const EL_ID = "wh-sector";

let _mod = null;
let _loading = null;
let _deleteHooked = false;
let _prefetchScheduled = false;

// До наведения на ручку обычной сцене не нужны ни редактор, ни стили 3D-карты.
// Прогреваем только модули. Замена ручки в DOM до клика обрывает жест открытия.
function _scheduleIdlePrefetch() {
  if (_prefetchScheduled || _mod || _loading || typeof window === "undefined") return;
  _prefetchScheduled = true;
  const run = () => {
    if (_mod || _loading || document.hidden) { _prefetchScheduled = false; return; }
    Promise.all([ensureRequiredStyle("sector"), import("../sector-drawer.mjs")])
      .catch(() => { _prefetchScheduled = false; });
  };
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 500 });
  else setTimeout(run, 0);
}

function _atlasContainsActor(actorId) {
  if (!actorId || !globalThis.game?.settings) return false;
  try {
    const raw = game.settings.get(NS, KEY);
    if (!raw || typeof raw !== "object") return false;
    const scanAtlas = (a) => Boolean(a && (a.pos?.[actorId] || a.ships?.[actorId] || a.plan?.ship === actorId || a.routes?.some?.(r => r?.a === actorId || r?.b === actorId)));
    if (scanAtlas(raw)) return true;
    const extra = raw._extra || raw.atlases;
    if (extra && typeof extra === "object") {
      for (const a of Object.values(extra)) if (scanAtlas(a)) return true;
    }
  } catch { /* ignore */ }
  return false;
}

function _updateHandleLabel() {
  const lbl = globalThis.document?.querySelector?.(`#${EL_ID} .sx-handle-name`);
  if (lbl) lbl.textContent = resolveActiveSectorName();
}

async function _ensureDrawer() {
  if (_mod) {
    await ensureRequiredStyle("sector");
    return _mod;
  }
  if (!_loading) {
    _loading = Promise.all([ensureRequiredStyle("sector"), import("../sector-drawer.mjs")])
      .then(([, m]) => {
        m.initSectorDrawer();
        _mod = m;
        return m;
      })
      .catch(err => {
        _loading = null;
        throw err;
      });
  }
  return _loading;
}

export function registerSectorSettings() {
  if (!globalThis.game?.settings) return;
  if (!game.settings.settings?.has?.(`${NS}.${KEY}`)) {
    game.settings.register(NS, KEY, {
      scope: "world",
      config: false,
      type: Object,
      default: {},
      onChange: () => {
        if (_mod) _mod.refreshSectorDrawer();
        else _updateHandleLabel();
      }
    });
  }
  if (!game.settings.settings?.has?.(`${NS}.${SR_SYNC_KEY}`)) {
    game.settings.register(NS, SR_SYNC_KEY, {
      scope: "world",
      config: false,
      type: Number,
      default: 0
    });
  }
}

export function initSectorDrawer() {
  if (typeof document === "undefined") return;
  if (_mod) { _mod.initSectorDrawer(); return; }
  let el = document.getElementById(EL_ID);
  if (!el) {
    el = document.createElement("div");
    el.id = EL_ID;
    el.className = "wh-sector";
    document.body.appendChild(el);
    el.innerHTML = `
      <a class="sx-handle sx-winged" role="button" tabindex="0" data-act="toggle" data-tooltip="Картограф сектора">
        <span class="sx-wing is-left" aria-hidden="true"></span>
        <span class="sx-handle-plate">
          <i class="fa-solid fa-book-atlas"></i>
          <span class="sx-handle-tx">
            <small class="sx-handle-eye">КАРТА СЕКТОРА</small>
            <span class="sx-handle-name"></span>
          </span>
          <i class="fa-solid fa-chevron-down sx-handle-car"></i>
        </span>
        <span class="sx-wing is-right" aria-hidden="true"></span>
      </a>`;
    // Foundry открывает все ссылки с href в новой вкладке. Делегирование
    // сохраняет управление с клавиатуры и после замены стартовой кнопки.
    el.addEventListener("keydown", ev => {
      if (!ev.target.matches?.(".sx-handle") || (ev.key !== "Enter" && ev.key !== " ")) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (!ev.repeat) ev.target.click();
    });
    el.querySelector('[data-act="toggle"]')?.addEventListener("click", ev => {
      ev.preventDefault();
      toggleSectorDrawer(true).catch(err => {
        console.error("warhammer-dbc | sector drawer open failed:", err);
        globalThis.ui?.notifications?.error?.("Не удалось открыть Картограф сектора — см. консоль (F12).");
      });
    });
  }
  if (!_deleteHooked && globalThis.Hooks?.on) {
    _deleteHooked = true;
    Hooks.on("deleteActor", (a) => {
      if (_mod || !globalThis.game?.user?.isGM) return;
      if (a?.type !== "starSystem" && a?.type !== "ship") return;
      if (!_atlasContainsActor(a.id)) return;
      import("./state-storage.mjs")
        .then(m => m.purgeDeletedActor(a))
        .catch(err => console.warn("warhammer-dbc | sector boot purgeDeletedActor:", err));
    });
  }
  _updateHandleLabel();
  let wasOpen = false;
  try { wasOpen = localStorage.getItem("wh-sector-open") === "1"; } catch { /* ignore */ }
  if (wasOpen) {
    _ensureDrawer().catch(err => console.error("warhammer-dbc | sector drawer boot:", err));
  } else {
    const handle = el.querySelector(".sx-handle");
    handle?.addEventListener("pointerenter", _scheduleIdlePrefetch, { passive: true });
    handle?.addEventListener("focus", _scheduleIdlePrefetch);
  }
  let syncVer = 0;
  try { syncVer = Number(globalThis.game?.settings?.get?.(NS, SR_SYNC_KEY)) || 0; } catch { syncVer = 0; }
  if (globalThis.game?.user?.isGM && syncVer < 3) {
    import("./preset-silence-reach.mjs")
      .then(m => m.syncSilenceReachInWorld?.())
      .then(res => {
        if (res?.synced || res?.skipped) {
          return globalThis.game?.settings?.set?.(NS, SR_SYNC_KEY, 3);
        }
      })
      .catch(err => console.warn("warhammer-dbc | Silence Reach auto-sync:", err));
  }
}

export function refreshSectorDrawer() {
  if (_mod) _mod.refreshSectorDrawer();
  else _updateHandleLabel();
}

export async function toggleSectorDrawer(force) {
  if (force === false && _mod) return _mod.toggleSectorDrawer(false);
  const handle = globalThis.document?.querySelector?.(`#${EL_ID} .sx-handle`);
  if (!_mod && handle) handle.classList.add("is-loading");
  try {
    const m = await _ensureDrawer();
    return m.toggleSectorDrawer(force);
  } finally {
    handle?.classList?.remove("is-loading");
  }
}

export async function focusSystemOnMap(actorId) {
  const m = await _ensureDrawer();
  return m.focusSystemOnMap(actorId);
}

export async function openProtectorate(...args) {
  const m = await _ensureDrawer();
  return m.openProtectorate(...args);
}

export async function handleSectorFleetSocket(data, requester) {
  const m = await _ensureDrawer();
  return m.handleSectorFleetSocket(data, requester);
}
