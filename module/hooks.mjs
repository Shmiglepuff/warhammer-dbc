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

    // ПКМ по сообщению с броском — переброс / +10 за Очки Судьбы
    attachFateContextMenu(message, html);
  });
}
