// module/hooks/soul-burn.mjs
// GM-релей и чат-обработчик Выжигания Души (логика броска и урона — в module/combat/soul-burn.mjs).

import { esc } from "../helpers/html.mjs";
import {
  registerGmRequestHandler,
  installGmRelay,
  resolveAuthorizedScene,
  validateSoulBurn
} from "../helpers/socket-auth.mjs";
import {
  computeDrukhariPainSoak,
  _applySoulBurnDamageToTarget,
  _resolveSoulBurn
} from "../combat/soul-burn.mjs";

export { computeDrukhariPainSoak, _applySoulBurnDamageToTarget, _resolveSoulBurn };

let _soulBurnRelayReady = false;

export function registerSoulBurnRelay() {
  if (_soulBurnRelayReady) return;
  _soulBurnRelayReady = true;
  installGmRelay();
  registerGmRequestHandler("whSoulBurn", async (msg, requester) => {
    if (!requester || typeof msg?.targetUuid !== "string" || !msg.targetUuid) return;
    const doc = typeof globalThis.fromUuid === "function"
      ? await fromUuid(msg.targetUuid).catch(() => null)
      : null;
    const target = doc?.actor ?? (doc?.system ? doc : null);
    const token = doc?.actor ? doc : null;
    if (!target) return;

    const atkDoc = (typeof msg.attackerUuid === "string" && msg.attackerUuid && typeof globalThis.fromUuid === "function")
      ? await fromUuid(msg.attackerUuid).catch(() => null)
      : null;
    const attacker = atkDoc?.actor ?? (atkDoc?.system ? atkDoc : null);
    const message = (typeof msg.attackMessageId === "string" && msg.attackMessageId)
      ? globalThis.game?.messages?.get?.(msg.attackMessageId)
      : null;
    const scene = resolveAuthorizedScene(token, requester);

    const check = validateSoulBurn({ ...msg, userId: requester.id }, {
      users: globalThis.game?.users,
      target,
      token,
      attacker,
      message,
      combat: globalThis.game?.combat ?? null,
      scene
    });
    if (!check.ok) {
      console.warn(`Warhammer DBC | whSoulBurn отклонён: ${check.reason}`, msg);
      return;
    }

    await _applySoulBurnDamageToTarget(target, check.dmg);

    // ГМ-аудит ретранслированного урона Выжигания Души
    if (!requester.isGM && typeof globalThis.ChatMessage?.create === "function") {
      const gmIds = (globalThis.game?.users?.contents || [...(globalThis.game?.users || [])])
        .filter(u => u?.isGM)
        .map(u => u.id);
      if (gmIds.length) {
        await ChatMessage.create({
          whisper: gmIds,
          speaker: { alias: "Аудит ГМа" },
          content: `<div class="wh-roll-result"><div class="roll-threshold">🛡️ <b>whSoulBurn</b>: ${esc(requester.name || requester.id)} (${esc(attacker?.name || "?")}) → <b>${esc(target.name)}</b>: <b>${check.dmg}</b> непоглощаемого E урона.</div></div>`
        });
      }
    }
  });
}

if (typeof globalThis.Hooks?.once === "function") {
  globalThis.Hooks.once("ready", () => registerSoulBurnRelay());
}

/** Привязывает обработчик кнопки «Выжигание Души» в карточках чата. */
export function bindSoulBurnHandlers(html) {
  registerSoulBurnRelay();
  html.querySelectorAll(".wh-soulburn-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.dataset.busy === "1") return;
      el.dataset.busy = "1";
      try {
        const ds = el.dataset;
        const attackMessageId = el.closest?.("[data-message-id]")?.dataset?.messageId
          || html?.dataset?.messageId
          || "";
        await _resolveSoulBurn(ds.attackerId, ds.attackerUuid || "", { attackMessageId });
      } finally {
        delete el.dataset.busy;
      }
    });
  });
}
