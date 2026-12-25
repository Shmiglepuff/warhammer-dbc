// module/apps/gm-console/chat-actions.mjs
// Единый реестр и делегированный диспетчер кнопок карточек чата (`data-gmc-act`) + удаление `.gmc-gm-only` у игроков.

const STATE = (globalThis.__whGmcChatActions ??= {
  actions: new Map(),
  wired: false,
  activeClicks: new Set(),
  lastClickAt: new Map()
});

const ACTIONS = STATE.actions;
const CLICK_GUARD_MS = 80;

/** Зарегистрировать обработчик кнопки в карточке чата. */
export function registerChatAction(name, fn) {
  ACTIONS.set(name, fn);
}

/** Ленивая регистрация обработчика кнопки чата. */
export function registerLazyChatAction(name, loader) {
  if (ACTIONS.has(name)) return;
  const wrapper = async (message, button, event) => {
    await loader();
    const next = ACTIONS.get(name);
    if (!next || next === wrapper) return null;
    return next(message, button, event);
  };
  ACTIONS.set(name, wrapper);
}

/** Получить обработчик действия по имени. */
export const registeredChatAction = (name) => ACTIONS.get(name);

function chatClickKey(messageId, button) {
  const row = button.closest("[data-target-token], [data-target-actor], .gmc-row");
  const sub = row?.dataset.targetToken || row?.dataset.targetActor
    || button.dataset.itemIdx || button.dataset.actorUuid || button.dataset.skill || button.dataset.row || "";
  return `${messageId}:${button.dataset.gmcAct}:${sub}`;
}

async function handleChatActionClick(event) {
  const button = event.target instanceof Element
    ? event.target.closest(".chat-message [data-gmc-act]")
    : null;
  if (!button) return;
  event.preventDefault();
  if (button.dataset.done || button.dataset.gmcBusy || button.disabled) return;

  const li = button.closest(".chat-message[data-message-id]");
  const message = li ? globalThis.game?.messages?.get?.(li.dataset.messageId) : null;
  if (!message) return;

  const action = registeredChatAction(button.dataset.gmcAct);
  if (!action) return;

  const clickKey = chatClickKey(message.id, button);
  const now = Date.now();
  if (STATE.activeClicks.has(clickKey) || now - (STATE.lastClickAt.get(clickKey) ?? 0) < CLICK_GUARD_MS) return;
  STATE.lastClickAt.set(clickKey, now);
  STATE.activeClicks.add(clickKey);
  button.dataset.gmcBusy = "1";
  button.disabled = true;
  try {
    await action(message, button, event);
  } catch (err) {
    console.error("warhammer-dbc | gm-console chat action error:", err);
    globalThis.ui?.notifications?.error?.(err?.message || "Ошибка действия чата");
  } finally {
    STATE.activeClicks.delete(clickKey);
    delete button.dataset.gmcBusy;
    if (STATE.lastClickAt.size > 64) STATE.lastClickAt.clear();
    if (!button.dataset.done) button.disabled = false;
  }
}

export function registerGmConsoleChatListeners() {
  if (STATE.wired) return;
  STATE.wired = true;

  if (typeof globalThis.document?.addEventListener === "function") {
    globalThis.document.addEventListener("click", handleChatActionClick);
  }

  if (typeof globalThis.Hooks?.on === "function") {
    STATE.renderHookId = globalThis.Hooks.on("renderChatMessageHTML", (message, html) => {
      const root = html instanceof globalThis.HTMLElement ? html : html?.[0];
      if (!root) return;
      if (!root.dataset.messageId && message?.id) root.dataset.messageId = message.id;
      if (!globalThis.game?.user?.isGM) {
        for (const el of root.querySelectorAll(".gmc-gm-only")) el.remove();
      }
    });
  }
}

export function unregisterGmConsoleChatListeners() {
  if (!STATE.wired) return;
  STATE.wired = false;
  if (typeof globalThis.document?.removeEventListener === "function") {
    globalThis.document.removeEventListener("click", handleChatActionClick);
  }
  if (STATE.renderHookId != null && typeof globalThis.Hooks?.off === "function") {
    globalThis.Hooks.off("renderChatMessageHTML", STATE.renderHookId);
  }
  STATE.renderHookId = null;
  STATE.activeClicks.clear();
  STATE.lastClickAt.clear();
}
