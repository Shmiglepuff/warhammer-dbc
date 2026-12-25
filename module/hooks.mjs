import { bindContest } from "./elite/contest.mjs";
// module/hooks.mjs
// Фасад регистрации чат-хуков системы (делегирует обработчики профильным модулям module/hooks/*).

import { registerDamageRelay }          from "./combat/damage.mjs";
import { compactChatCards }             from "./helpers/chat-compact.mjs";
import { bindChatResolutionHandlers }   from "./hooks/chat-resolution.mjs";
import { bindChatAbilityHandlers }      from "./hooks/chat-abilities.mjs";
import { bindVehicleShipHandlers }      from "./hooks/chat-vehicle-ship.mjs";
import { bindWeaponPropEffectHandlers } from "./hooks/weapon-prop-effects.mjs";
import { bindSoulBurnHandlers }         from "./hooks/soul-burn.mjs";
import { attachFateContextMenu }        from "./hooks/fate-menu.mjs";
import { registerDocumentLifecycleHooks } from "./hooks/document-lifecycle.mjs";

const SMART_TEMPLATE_SEL = ".wh-place-template-btn, .wh-clear-template-btn, .wh-template-group-save-btn";

export { dmgFromDataset }   from "./hooks/dataset.mjs";
export { _resolveSoulBurn } from "./combat/soul-burn.mjs";

let _hooksRegistered = false;

export function registerHooks() {
  if (_hooksRegistered) return;
  _hooksRegistered = true;
  registerDocumentLifecycleHooks();
  Hooks.once("ready", () => registerDamageRelay());

  // ── Обработчики кнопок в чате ────────────────────────────────────────────
  Hooks.on("renderChatMessageHTML", (message, html, data) => {
    // Сжатие карточки (до привязки обработчиков; узлы перемещаются, не копируются)
    compactChatCards(html, message);

    bindContest(message, html);
    bindChatResolutionHandlers(message, html);
    bindChatAbilityHandlers(message, html);
    bindWeaponPropEffectHandlers(html);
    bindVehicleShipHandlers(html);
    bindSoulBurnHandlers(html);
    const root = typeof html?.querySelector === "function" ? html : html?.[0];
    const hasTemplateFlag = Boolean(message?.flags?.["warhammer-dbc"]?.templateSpec?.shapeType);
    if (hasTemplateFlag || root?.querySelector?.(SMART_TEMPLATE_SEL)) {
      import("./apps/smart-templates.mjs")
        .then(m => m.bindSmartTemplateChatHandlers(html, message))
        .catch(err => console.warn("warhammer-dbc | smart-templates:", err));
    }
    if (root?.querySelector?.(".wh-group-apply-btn")) {
      import("./apps/group-saves.mjs")
        .then(m => m.bindGroupSaveChatHandlers(html, message))
        .catch(err => console.warn("warhammer-dbc | group-saves:", err));
    }

    // ПКМ по сообщению с броском — переброс / +10 за Очки Судьбы
    attachFateContextMenu(message, html);
  });
}
