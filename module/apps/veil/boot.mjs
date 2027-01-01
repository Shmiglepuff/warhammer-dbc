// module/apps/veil/boot.mjs
// Лёгкая обёртка-загрузчик «Завесы и Мистики» (экономит ~184 КБ и 10 файлов на старте,
// включая колоду Таро 74 КБ): держит живыми оверлей Завесы на канвасе и клик по картам
// Таро в чате, а само окно VeilMystic подгружает лениво при первом открытии.

import { ensureStyles } from "../../helpers/lazy-css.mjs";
import { veilTotal } from "../../constants/veil.mjs";
import { readVeilForScene } from "../../constants/scene-nexus.mjs";

let _mod = null;
let _loading = null;
let _overlayMod = null;
let _overlayLoading = null;
let _bootWired = false;

function currentScene() {
  return globalThis.canvas?.scene ?? globalThis.game?.scenes?.current ?? null;
}

function _loadVeilOverlay() {
  if (_overlayMod) return Promise.resolve(_overlayMod);
  if (!_overlayLoading) {
    _overlayLoading = import("../veil-overlay.mjs")
      .then(m => (_overlayMod = m))
      .catch(err => { _overlayLoading = null; throw err; });
  }
  return _overlayLoading;
}

/** Лениво обновляет хоррор-оверлей Завесы: не грузит чанк, пока Завеса сцены = 0 и оверлей ещё не запускался. */
export function refreshVeilOverlay(sceneArg = null) {
  if (_overlayMod) return _overlayMod.refreshVeilOverlay(sceneArg);
  const sc = sceneArg || currentScene();
  if (!sc) return;
  const total = veilTotal(readVeilForScene(sc));
  if (total <= 0) return;
  _loadVeilOverlay().then(m => m.refreshVeilOverlay(sceneArg)).catch(() => {});
}

function stopVeilOverlay() {
  _overlayMod?.stopVeilOverlay?.();
}

function triggerVeilBurst(opts) {
  _loadVeilOverlay().then(m => m.triggerVeilBurst(opts)).catch(() => {});
}

async function _loadVeil() {
  if (_mod) return _mod;
  if (!_loading) {
    _loading = Promise.all([ensureStyles(["veil", "veil-rt"]), import("../veil.mjs")])
      .then(([, m]) => (_mod = m))
      .catch(err => {
        _loading = null;
        throw err;
      });
  }
  return _loading;
}

export async function openVeilMystic(tab = null, scope = null) {
  const m = await _loadVeil();
  return m.openVeilMystic(tab, scope);
}

export async function openTarotReader() {
  const m = await _loadVeil();
  return m.openTarotReader();
}

export function refreshVeilWindow() {
  _mod?.refreshVeilWindow?.();
}

export function isVeilBootWired() {
  return _bootWired;
}

export function initVeilBoot() {
  if (_bootWired) return;
  _bootWired = true;
  if (globalThis.Hooks?.once) {
    Hooks.once("ready", () => {
      if (typeof document !== "undefined") {
        document.addEventListener("click", (ev) => {
          const img = ev.target?.closest?.("img.tr-pv-art, img.tr-gc-art, img.tc-art");
          if (!img) return;
          const src = img.getAttribute("src");
          const title = img.dataset.title || "Карта";
          _loadVeil()
            .then(m => m.openCardImage(src, title))
            .catch(err => console.warn("warhammer-dbc | openCardImage:", err));
        });
      }
      refreshVeilOverlay();
    });
  }
  if (globalThis.Hooks?.on) {
    Hooks.on("updateScene", (scene) => {
      if (scene?.id === currentScene()?.id) {
        _mod?.refreshVeilWindow?.();
        refreshVeilOverlay();
      }
    });
    Hooks.on("canvasReady", () => {
      _mod?.refreshVeilWindow?.();
      refreshVeilOverlay();
    });
    Hooks.on("canvasTearDown", () => {
      stopVeilOverlay();
    });
    Hooks.on("createChatMessage", (msg) => {
      const html = String(msg?.content || "");
      if (!html) return;
      if (html.includes("psy-peril")) {
        triggerVeilBurst({ intensity: 1.35, label: "КРИТИЧЕСКИЙ ВАРП-ПРОРЫВ // ЗАВЕСА РАССЛОЕНА" });
      } else if (html.includes("psy-phenomena")) {
        triggerVeilBurst({ intensity: 0.95, label: "АНОМАЛИЯ // ПСИХИЧЕСКИЙ ФЕНОМЕН" });
      }
    });
  }
}
