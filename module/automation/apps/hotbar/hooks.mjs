// module/automation/apps/hotbar/hooks.mjs
// Хуки Foundry VTT: `getSceneControlButtons` (кнопки Хаба Элиток и Менеджера Миньонов) и `hotbarDrop`.

import { MODULE_ID, getSetting } from "../../core/utils.mjs";
import { openEliteEngineHub } from "../elite-engine-hub.mjs";
import { openMinionManager } from "../minion-manager.mjs";
import { isHandledHotbarDrop, buildHotbarMacroSpec } from "./spec-builder.mjs";

/**
 * Безопасно добавить кнопки Хаба Элиток и Менеджера Миньонов в Scene Controls.
 *  • Foundry v12/legacy Array (`Array.isArray(controls)` или `Array.isArray(tokenCtrl.tools)`): использует `onClick`.
 *  • Foundry v13+/v14 Record-объект (`controls.tokens.tools[name]`): использует ТОЛЬКО `onChange` (без устаревшего `onClick`) и `order = max + 1`.
 */
export function addSceneControlTools(controls) {
  if (!controls) return controls;

  const legacyHubTool = {
    name: "wda-elite-hub",
    title: "Хаб Элитных Двигателей (Core Chaos / Загонщик)",
    icon: "fa-solid fa-crown",
    button: true,
    onClick: () => openEliteEngineHub()
  };

  const legacyMinionTool = {
    name: "wda-minion-manager",
    title: "Менеджер Миньонов и Кибермастифов",
    icon: "fa-solid fa-paw",
    button: true,
    onClick: () => openMinionManager()
  };

  if (Array.isArray(controls)) {
    const tokenCtrl = controls.find(c => c?.name === "token" || c?.name === "tokens");
    if (tokenCtrl && Array.isArray(tokenCtrl.tools)) {
      if (!tokenCtrl.tools.some(t => t?.name === legacyHubTool.name)) tokenCtrl.tools.push(legacyHubTool);
      if (!tokenCtrl.tools.some(t => t?.name === legacyMinionTool.name)) tokenCtrl.tools.push(legacyMinionTool);
    }
    return controls;
  }

  if (typeof controls === "object") {
    const tokenCtrl = controls.tokens || controls.token;
    if (tokenCtrl && tokenCtrl.tools && typeof tokenCtrl.tools === "object") {
      if (Array.isArray(tokenCtrl.tools)) {
        if (!tokenCtrl.tools.some(t => t?.name === legacyHubTool.name)) tokenCtrl.tools.push(legacyHubTool);
        if (!tokenCtrl.tools.some(t => t?.name === legacyMinionTool.name)) tokenCtrl.tools.push(legacyMinionTool);
      } else {
        let nextOrder = Math.max(
          0,
          ...Object.values(tokenCtrl.tools).map(t => Number(t?.order) || 0)
        ) + 1;
        if (!tokenCtrl.tools["wda-elite-hub"]) {
          tokenCtrl.tools["wda-elite-hub"] = {
            name: "wda-elite-hub",
            title: "Хаб Элитных Двигателей (Core Chaos / Загонщик)",
            icon: "fa-solid fa-crown",
            button: true,
            order: nextOrder++,
            onChange: () => openEliteEngineHub()
          };
        }
        if (!tokenCtrl.tools["wda-minion-manager"]) {
          tokenCtrl.tools["wda-minion-manager"] = {
            name: "wda-minion-manager",
            title: "Менеджер Миньонов и Кибермастифов",
            icon: "fa-solid fa-paw",
            button: true,
            order: nextOrder++,
            onChange: () => openMinionManager()
          };
        }
      }
    }
  }
  return controls;
}

/**
 * Асинхронное создание или поиск существующего макроса и назначение на слот хотбара.
 */
async function createAndAssignHotbarMacro(dropData, slot) {
  let enriched = { ...dropData };
  if (dropData.type === "Item" && dropData.uuid && !dropData.item && typeof globalThis.fromUuid === "function") {
    try {
      const doc = await globalThis.fromUuid(dropData.uuid);
      if (doc) {
        enriched = {
          ...enriched,
          item: doc,
          actorUuid: enriched.actorUuid || doc.parent?.uuid || "",
          actorId: enriched.actorId || doc.parent?.id || "",
          itemId: enriched.itemId || doc.id || ""
        };
      }
    } catch (err) {
      console.warn(`${MODULE_ID} | Ошибка чтения Item UUID для макроса:`, err);
    }
  }

  const spec = buildHotbarMacroSpec(enriched);
  if (!spec) return null;

  const existing = globalThis.game?.macros?.find?.(m =>
    m.name === spec.name && m.command === spec.command && (m.isOwner || globalThis.game?.user?.isGM)
  );
  const macro = existing || await globalThis.Macro?.create?.({
    name: spec.name,
    type: spec.type,
    img: spec.img,
    command: spec.command,
    flags: spec.flags
  });
  if (macro && typeof globalThis.game?.user?.assignHotbarMacro === "function") {
    await globalThis.game.user.assignHotbarMacro(macro, slot);
  }
  return macro;
}

let _sceneControlsRegistered = false;
let _hotbarRegistered = false;

/**
 * Зарегистрировать кнопки Scene Controls (идемпотентно; основной вызов встроен в `module/boot/ui.mjs`).
 */
export function registerSceneControlButtons() {
  if (_sceneControlsRegistered || !globalThis.Hooks?.on) return false;
  _sceneControlsRegistered = true;

  globalThis.Hooks.on("getSceneControlButtons", (controls) => {
    if (!getSetting("enableHotbarMacros", true)) return;
    addSceneControlTools(controls);
  });

  if (globalThis.ui?.controls?.rendered) {
    try {
      globalThis.ui.controls.render({ reset: true });
    } catch {
      try { globalThis.ui.controls.render(true); } catch { /* ignore */ }
    }
  }
  return true;
}

/**
 * Зарегистрировать `hotbarDrop` (синхронный возврат `false` при перехвате).
 */
export function registerHotbarMacros() {
  if (!globalThis.Hooks?.on) return false;
  if (_hotbarRegistered) return false;
  _hotbarRegistered = true;

  globalThis.Hooks.on("hotbarDrop", (_bar, data, slot) => {
    if (!getSetting("enableHotbarMacros", true)) return;
    if (!isHandledHotbarDrop(data)) return;
    void createAndAssignHotbarMacro(data, slot).catch(err => {
      console.error(`${MODULE_ID} | Ошибка создания хотбар-макроса:`, err);
    });
    return false;
  });

  return true;
}
