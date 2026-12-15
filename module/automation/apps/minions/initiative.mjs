// module/automation/apps/minions/initiative.mjs
// Расчёт и синхронизация общей инициативы стаи (хозяин → миньоны с шагом −0.01) в Combat Tracker Foundry.

import { esc, isActiveGM, postChatCard } from "../../core/utils.mjs";
import { findCombatantForActor } from "../../core/actor-access.mjs";
import { normalizeMinionEntry, getLinkedMinions, resolveMinionActor } from "./links.mjs";

/**
 * Рассчитать синхронизированный порядок инициативы для привязанных миньонов:
 * каждый миньон с `initiativeSync !== false` получает `ownerInit - 0.01 * (idx + 1)`,
 * чтобы ходить единым блоком сразу вслед за хозяином.
 */
export function computeSharedInitiativeOrder(ownerInit, linkedMinions = []) {
  if (ownerInit == null || ownerInit === "") return [];
  const baseInit = Number(ownerInit);
  if (!Number.isFinite(baseInit) || !Array.isArray(linkedMinions)) return [];
  const synced = linkedMinions
    .map(normalizeMinionEntry)
    .filter(m => m && m.initiativeSync !== false);

  return synced.map((m, idx) => ({
    uuid: m.uuid,
    alias: m.alias,
    role: m.role,
    isMastiff: m.isMastiff,
    order: idx + 1,
    initiative: Number((baseInit - 0.01 * (idx + 1)).toFixed(2))
  }));
}

/**
 * Применить общую инициативу стаи в активном Combat Tracker Foundry.
 * Сопоставляет участников СНАЧАЛА по точному UUID (`actor.uuid` / `token.uuid`), чтобы
 * два несвязанных кибермастифа от одного прототипа оба получили свои раздельные слоты инициативы.
 */
export async function syncPackInitiativeInCombat(ownerActor, combat = globalThis.game?.combat) {
  if (!ownerActor || !combat?.combatants) {
    globalThis.ui?.notifications?.warn?.("Нет активного боя для синхронизации инициативы.");
    return { ok: false, reason: "no-combat", updated: [] };
  }
  const combatants = [...combat.combatants];
  const ownerCombatant = findCombatantForActor(ownerActor, combat);
  if (!ownerCombatant || ownerCombatant.initiative == null || ownerCombatant.initiative === "" || !Number.isFinite(Number(ownerCombatant.initiative))) {
    globalThis.ui?.notifications?.warn?.(`У «${ownerActor.name}» ещё не брошена инициатива в текущем бою.`);
    return { ok: false, reason: "no-owner-initiative", updated: [] };
  }

  const linked = getLinkedMinions(ownerActor);
  const plan = computeSharedInitiativeOrder(ownerCombatant.initiative, linked);
  const updated = [];
  const pendingUpdates = [];
  const usedCombatantIds = new Set([ownerCombatant.id]);

  for (const item of plan) {
    const doc = await resolveMinionActor(item.uuid);
    const isTokenLink = item.uuid.includes(".Token.");

    // 1) Точное совпадение по UUID (actor.uuid или token.uuid)
    let cb = combatants.find(c =>
      !usedCombatantIds.has(c.id) && (c.actor?.uuid === item.uuid || c.token?.uuid === item.uuid)
    );
    // 2) Совпадение по UUID разрешённого документа (если ссылка была Token-UUID, а у комбатанта actor.uuid)
    if (!cb && doc) {
      const dUuid = String(doc.uuid || "").trim();
      const dTokUuid = String(doc.token?.uuid || "").trim();
      if (dUuid || dTokUuid) {
        cb = combatants.find(c =>
          !usedCombatantIds.has(c.id) && (
            (dUuid && (c.actor?.uuid === dUuid || c.token?.uuid === dUuid))
            || (dTokUuid && c.token?.uuid === dTokUuid)
          )
        );
      }
    }
    // 3) Фоллбэк по actorId ТОЛЬКО для привязанных мировых акторов (не .Token. и не несвязанный токен)
    if (!cb && !isTokenLink && !doc?.isToken) {
      cb = combatants.find(c =>
        !usedCombatantIds.has(c.id)
        && c.token?.actorLink !== false
        && (
          (doc?.id && (c.actorId === doc.id || c.actor?.id === doc.id))
          || `Actor.${c.actorId}` === item.uuid
        )
      );
    }

    if (!cb) continue;
    const canModifyCb = isActiveGM() || Boolean(cb.isOwner) || (cb.isOwner === undefined && globalThis.game == null);
    if (!canModifyCb) continue;

    usedCombatantIds.add(cb.id);
    pendingUpdates.push({ cb, initiative: item.initiative });
    updated.push({
      combatantId: cb.id,
      uuid: item.uuid,
      name: cb.name || doc?.name || item.alias,
      initiative: item.initiative
    });
  }

  if (pendingUpdates.length > 1 && typeof combat.updateEmbeddedDocuments === "function") {
    await combat.updateEmbeddedDocuments(
      "Combatant",
      pendingUpdates.map(({ cb, initiative }) => ({ _id: cb.id, initiative }))
    );
  } else {
    for (const { cb, initiative } of pendingUpdates) {
      if (typeof combat.setInitiative === "function") {
        await combat.setInitiative(cb.id, initiative);
      } else if (typeof cb.update === "function") {
        await cb.update({ initiative });
      }
    }
  }

  if (updated.length > 0) {
    await postChatCard({
      actor: ownerActor,
      title: "Синхронизация Инициативы Стаи",
      subtitle: `${esc(ownerActor.name)} (Иниц. ${esc(ownerCombatant.initiative)})`,
      lines: updated.map(u => `${esc(u.name)} → <strong>${esc(u.initiative)}</strong>`),
      cls: "wda-theme-arbites"
    });
  } else {
    globalThis.ui?.notifications?.info?.("Среди привязанных миньонов нет участников в текущем бою.");
  }

  return { ok: true, ownerInitiative: ownerCombatant.initiative, updated };
}
