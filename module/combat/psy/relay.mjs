// module/combat/psy/relay.mjs
// Диспетчер и GM-ретрансляция применения пси-эффектов ("whPsyApply").

import { CONDITIONS_DEF } from "../../constants/conditions.mjs";
import { safeUuidSync } from "../../helpers/actor-resolve.mjs";
import {
  validatePsyApply,
  resolveAuthorizedScene,
  sendGmRequest,
  registerGmRequestHandler,
  installGmRelay
} from "../../helpers/socket-auth.mjs";
import { ALLOWED_PSY_KINDS } from "./evaluate.mjs";
import { applyPsyEffectToActor } from "./apply.mjs";

/**
 * Диспетчер применения пси-эффекта: если текущий клиент — ГМ или владеет целью,
 * применяет сразу; иначе отправляет запрос `"whPsyApply"` активному ГМу через аутентифицированный GM-релей.
 * Сохраняет исходный TokenDocument UUID для корректной валидации на стороне ГМа.
 */
export async function dispatchPsyApply({ targetActorUuids = [], payload = {}, messageId = "" } = {}) {
  const kind = String(payload?.kind || "");
  if (!ALLOWED_PSY_KINDS.has(kind)) return { ok: false, reason: "Invalid psy apply kind" };
  const isGM = Boolean(globalThis.game?.user?.isGM);
  const localScene = globalThis.canvas?.scene ?? globalThis.game?.scenes?.current ?? null;

  if (kind === "veil") {
    if (isGM) return applyPsyEffectToActor(null, payload, { scene: localScene, messageId });
    if (!globalThis.game?.users?.activeGM) {
      globalThis.ui?.notifications?.warn?.("Нужен активный ГМ для изменения Завесы сцены.");
      return { ok: false, reason: "No active GM" };
    }
    const sent = await sendGmRequest("whPsyApply", {
      targetActorUuids: [],
      payload,
      ...(messageId ? { messageId } : {})
    });
    if (!sent) return { ok: false, reason: "No active GM" };
    globalThis.ui?.notifications?.info?.("Запрос на изменение Завесы отправлен ГМу.");
    return { ok: true, relayed: true };
  }

  const uuids = [...new Set((Array.isArray(targetActorUuids) ? targetActorUuids : []).filter(Boolean))];
  if (!uuids.length) {
    if (kind === "fear") return applyPsyEffectToActor(null, payload, { scene: localScene, messageId });
    return { ok: false, reason: "Нет целей для применения эффекта." };
  }

  const localActors = [];
  const seen = new Set();
  const remoteUuids = [];
  for (const uuid of uuids) {
    const doc = typeof globalThis.fromUuid === "function" ? await fromUuid(uuid).catch(() => null) : null;
    const actor = doc?.actor ?? (doc?.system ? doc : null);
    if (!actor || seen.has(actor.uuid || actor)) continue;
    seen.add(actor.uuid || actor);
    if (isGM || actor.isOwner) localActors.push(actor);
    // Сохраняем TokenDocument UUID (uuid), не подменяя его на actor.uuid!
    else remoteUuids.push(uuid);
  }

  const results = [];
  for (const actor of localActors) {
    results.push(await applyPsyEffectToActor(actor, payload, { scene: localScene, messageId }));
  }

  if (remoteUuids.length) {
    if (!globalThis.game?.users?.activeGM) {
      globalThis.ui?.notifications?.warn?.("Нужен активный ГМ, чтобы применить психосилу к чужому персонажу.");
    } else {
      const sent = await sendGmRequest("whPsyApply", {
        targetActorUuids: remoteUuids,
        payload,
        ...(messageId ? { messageId } : {})
      });
      if (sent) {
        globalThis.ui?.notifications?.info?.(`Эффект психосилы отправлен ГМу (${remoteUuids.length}).`);
      }
    }
  }

  return { ok: true, localCount: localActors.length, relayedCount: remoteUuids.length, results };
}

let _psySocketRegistered = false;

/** Идемпотентная регистрация на активном ГМе обработчика `"whPsyApply"` с полной валидацией (`validatePsyApply`). */
export function registerPsySocketHandler() {
  if (_psySocketRegistered) return;
  _psySocketRegistered = true;
  installGmRelay();

  registerGmRequestHandler("whPsyApply", async (msg, requester) => {
    if (!requester) {
      console.warn("Warhammer DBC | whPsyApply отклонён: неизвестный отправитель");
      return;
    }

    const rawUuids = Array.isArray(msg?.targetActorUuids) ? msg.targetActorUuids : [];
    const dedupMsgUuids = [];
    const resolvedTargets = [];
    const resolvedByUuid = new Map();
    const seenRaw = new Set();
    const seenActorKeys = new Set();
    for (const uuid of rawUuids.slice(0, 31)) {
      if (typeof uuid !== "string" || !uuid) {
        dedupMsgUuids.push(uuid);
        continue;
      }
      if (seenRaw.has(uuid)) continue;
      seenRaw.add(uuid);
      const doc = typeof globalThis.fromUuid === "function"
        ? await fromUuid(uuid).catch(() => null)
        : null;
      const actor = doc?.actor ?? (doc?.system ? doc : null);
      const token = doc?.actor ? doc : null;
      if (!actor) {
        dedupMsgUuids.push(uuid);
        continue;
      }
      const actorKey = actor.uuid || actor.id || uuid;
      if (seenActorKeys.has(actorKey)) continue;
      seenActorKeys.add(actorKey);
      const entry = { uuid, actor, token };
      dedupMsgUuids.push(uuid);
      resolvedTargets.push(entry);
      resolvedByUuid.set(uuid, entry);
    }

    const messageId = typeof msg?.messageId === "string" ? msg.messageId : "";
    const message = messageId ? globalThis.game?.messages?.get?.(messageId) : null;
    const firstTokenDoc = resolvedTargets.find(t => t.token?.parent?.tokens)?.token ?? null;
    const scene = resolveAuthorizedScene(firstTokenDoc, requester);

    const check = validatePsyApply({ ...msg, targetActorUuids: dedupMsgUuids, userId: requester.id }, {
      users: globalThis.game?.users,
      targets: resolvedTargets,
      message,
      combat: globalThis.game?.combat ?? null,
      scene,
      validConditions: CONDITIONS_DEF,
      resolveUuid: safeUuidSync
    });
    if (!check.ok) {
      console.warn(`Warhammer DBC | whPsyApply отклонён: ${check.reason}`, msg);
      return;
    }

    const applyOpts = { scene, messageId };
    if (check.kind === "veil") {
      await applyPsyEffectToActor(null, check.payload, applyOpts);
      return;
    }

    if (!check.targetActorUuids.length && check.kind === "fear") {
      await applyPsyEffectToActor(null, check.payload, applyOpts);
      return;
    }

    for (const uuid of check.targetActorUuids) {
      const t = resolvedByUuid.get(uuid);
      if (t?.actor) await applyPsyEffectToActor(t.actor, check.payload, applyOpts);
    }
  });
}
