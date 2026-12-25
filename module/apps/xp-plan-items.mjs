import { NS } from "../helpers/html.mjs";

export const XP_PLAN_FLAG = "xpPlan";
const VALID_PLAN_KINDS = new Set(["char", "skill", "talent", "elite"]);
export const _canMutateActor = (actor) => !actor ? false : (globalThis.game?.user ? Boolean(globalThis.game.user.isGM || actor.isOwner === true) : actor.isOwner !== false);

export function _normalizePlanItem(raw, idx) {
  if (!raw || typeof raw !== "object") return null;
  const kind = VALID_PLAN_KINDS.has(raw.kind) ? raw.kind : "";
  const key = String(raw.key || "").trim();
  if (!kind || !key) return null;
  return {
    id: String(raw.id || `${kind}:${key}:${idx}`), kind, key,
    label: String(raw.label || key).trim().slice(0, 140),
    xpCost: raw.xpCost !== undefined && raw.xpCost !== null ? Math.max(0, Math.trunc(Number(raw.xpCost) || 0)) : null,
    targetStep: raw.targetStep ? String(raw.targetStep).trim() : ""
  };
}

/** Прочитать корзину плана из `actor.flags["warhammer-dbc"].xpPlan`. */
export function readXpPlan(actor) {
  const raw = actor?.getFlag?.(NS, XP_PLAN_FLAG) ?? actor?.flags?.[NS]?.[XP_PLAN_FLAG];
  return Array.isArray(raw) ? raw.map((item, idx) => _normalizePlanItem(item, idx)).filter(Boolean) : [];
}

/** Сохранить корзину плана в `actor.flags["warhammer-dbc"].xpPlan` (не мутируя `actor.system`). */
export async function saveXpPlan(actor, planItems = []) {
  if (!actor || !_canMutateActor(actor)) return false;
  const clean = (Array.isArray(planItems) ? planItems : [])
    .map(_normalizePlanItem).filter(Boolean);
  if (typeof actor.setFlag !== "function" && typeof actor.update !== "function") return false;
  const updated = typeof actor.setFlag === "function"
    ? await actor.setFlag(NS, XP_PLAN_FLAG, clean)
    : await actor.update({ [`flags.${NS}.${XP_PLAN_FLAG}`]: clean });
  return updated !== null && (Boolean(updated) || !actor._source);
}

// Пустая цель означает следующую ступень. Неизвестный или недоступный
// ранг из сохранённого плана (например, master) нельзя покупать за XP.
export function planTarget(order, current, target) {
  if (!target) return Math.min(current + 1, order.length - 1);
  return order.indexOf(target);
}
