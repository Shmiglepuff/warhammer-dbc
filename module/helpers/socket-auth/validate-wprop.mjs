// module/helpers/socket-auth/validate-wprop.mjs
// Валидация и санитизация GM-релея эффектов свойств оружия (`whWeaponPropEffect`).

import { isPlainObject, clampInt } from "./sanitize.mjs";
import {
  hasOwnerPerm,
  actorHasOtherPlayerOwner,
  userOwnsAnySceneOrCombatActor,
  actorIsVisibleOnSceneOrCombat,
  hasCombatCardMarker
} from "./permissions.mjs";

const ALLOWED_WPROP_CONDS = new Set([
  "stunned", "blinded", "burning", "radiation", "bleeding", "fatigued",
  "haemorrhaging", "poisoned", "pinned", "hallucinogenic", "prone", "helpless", "stupor"
]);

const ALLOWED_LEVEL_FIELDS = new Set([
  "stunnedRounds", "blindedRounds", "burningLevel", "radiationLevel",
  "bleedingLevel", "fatiguedLevel", "haemorrhagingLevel"
]);

export const SAFE_BURN_FORMULA_RE = /^\d{1,2}d\d{1,2}(?:\s*[+-]\s*\d{1,3})?$/i;

const MAX_FATIGUE_DELTA = 10;

/**
 * Валидация GM-релея применения эффекта свойства оружия (`whWeaponPropEffect`):
 *  • запрещает не-владельцам снимать состояния (`false`);
 *  • требует боевую карточку (validMsg) для чужих ПК (`actorHasOtherPlayerOwner`);
 *  • ограничивает прирост усталости `fatigueDelta` диапазоном `1..10`;
 *  • требует авторизованной сцены и видимости цели для не-владельцев.
 */
export function validateWeaponPropEffect(msg, {
  users,
  actor,
  token = null,
  message = null,
  combat = null,
  scene = null
} = {}) {
  const requester = users?.get?.(msg?.userId);
  if (!requester) return { ok: false, reason: "Unknown userId" };
  if (!actor) return { ok: false, reason: "Target actor not found" };

  const ownsActor = hasOwnerPerm(actor, requester);
  const canStrip = Boolean(requester.isGM || ownsActor);

  if (!requester.isGM) {
    const authorId = message?.author?.id ?? message?.user?.id ?? null;
    const validMsg = Boolean(message && authorId === requester.id && hasCombatCardMarker(message));
    const otherPlayerOwned = actorHasOtherPlayerOwner(actor, requester, users);

    if (!ownsActor) {
      if (token?.parent?.tokens && !scene) {
        return { ok: false, reason: "Target token is on an unauthorized scene" };
      }
      if (otherPlayerOwned && !validMsg) {
        return { ok: false, reason: "Combat card authored by requester is required for another player's actor" };
      }
      const hasParticipant = validMsg || userOwnsAnySceneOrCombatActor(requester, { combat, scene });
      if (!hasParticipant) {
        return { ok: false, reason: "Requester owns no participating actor" };
      }
      if (!actorIsVisibleOnSceneOrCombat(actor, token, { combat, scene })) {
        return { ok: false, reason: "Cannot apply weapon property effect to hidden or off-scene actor" };
      }
    }
  }

  const rawPatch = msg?.update;
  if (!isPlainObject(rawPatch)) {
    return { ok: false, reason: "Invalid weapon-prop update object" };
  }

  const patch = {};
  const curFat = Math.max(0, Number(actor?.system?.fatigue?.value) || 0);

  if (msg?.fatigueDelta !== undefined && msg.fatigueDelta !== null) {
    const rawDelta = Number(msg.fatigueDelta);
    if (!Number.isFinite(rawDelta) || rawDelta <= 0) {
      return { ok: false, reason: "Invalid fatigueDelta" };
    }
    const clampedDelta = clampInt(rawDelta, 1, MAX_FATIGUE_DELTA, 1);
    const nextFat = Math.min(100, curFat + clampedDelta);
    patch["system.fatigue.value"] = nextFat;
    patch["system.conditions.fatigued"] = true;
    const thr = Number(actor?.system?.fatigue?.max)
      || ((Number(actor?.system?.characteristics?.t?.bonus) || 0) + (Number(actor?.system?.characteristics?.wp?.bonus) || 0));
    if (thr > 0 && nextFat >= thr) patch["system.conditions.unconscious"] = true;
  }

  for (const [k, v] of Object.entries(rawPatch)) {
    if (k === "system.fatigue.value") {
      const n = Number(v);
      if (!Number.isFinite(n)) continue;
      const targetVal = Math.round(n);
      if (!canStrip && targetVal <= curFat) {
        return { ok: false, reason: "Non-owner cannot reduce or zero fatigue" };
      }
      const clamped = canStrip
        ? Math.max(0, Math.min(100, targetVal))
        : Math.min(100, curFat + clampInt(targetVal - curFat, 1, MAX_FATIGUE_DELTA, 1));
      patch[k] = clamped;
      if (clamped > 0) patch["system.conditions.fatigued"] = true;
      const thr = Number(actor?.system?.fatigue?.max)
        || ((Number(actor?.system?.characteristics?.t?.bonus) || 0) + (Number(actor?.system?.characteristics?.wp?.bonus) || 0));
      if (thr > 0 && clamped >= thr) patch["system.conditions.unconscious"] = true;
      continue;
    }

    if (k.startsWith("system.conditions.")) {
      const field = k.slice("system.conditions.".length);
      if (ALLOWED_WPROP_CONDS.has(field)) {
        const b = Boolean(v);
        if (!canStrip && !b) {
          return { ok: false, reason: `Non-owner cannot clear condition: ${field}` };
        }
        patch[k] = b;
        continue;
      }
      if (ALLOWED_LEVEL_FIELDS.has(field)) {
        const n = Number(v);
        if (!Number.isFinite(n)) continue;
        const cur = Number(actor?.system?.conditions?.[field]) || 0;
        const cap = field === "radiationLevel" ? 100 : 50;
        const clamped = Math.max(0, Math.min(cap, Math.round(n)));
        patch[k] = canStrip ? clamped : Math.max(cur, clamped);
      }
    } else if (k === "system.charDamage.t") {
      const n = Number(v);
      if (!Number.isFinite(n)) continue;
      const cur = Math.max(0, Number(actor?.system?.charDamage?.t) || 0);
      const targetVal = Math.round(n);
      if (!canStrip && targetVal <= cur) {
        return { ok: false, reason: "Non-owner cannot reduce Toughness damage" };
      }
      patch[k] = canStrip
        ? Math.max(0, Math.min(100, targetVal))
        : Math.min(100, cur + clampInt(targetVal - cur, 1, 30, 1));
    } else if (k === "flags.warhammer-dbc.burningFormula" && typeof v === "string" && SAFE_BURN_FORMULA_RE.test(v.trim())) {
      patch[k] = v.trim();
    }
  }

  if (!Object.keys(patch).length) {
    return { ok: false, reason: "Empty sanitized weapon-prop patch" };
  }

  return { ok: true, requester, patch };
}
