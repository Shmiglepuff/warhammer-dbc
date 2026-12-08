// module/combat/auto-combat/defeated.mjs
// Авто-отметка павших врагов (рядовые NPC на 0 Ран, сломленные Орды, смерть от крита).

import { getCombatantForActor } from "./budget.mjs";

const NS = "warhammer-dbc";

export async function maybeMarkDefeated(actor, { diedFromCrit = false } = {}) {
  try {
    if (!game.settings.get(NS, "autoMarkDefeated")) return false;
  } catch { return false; }
  if (!actor || (!game.user.isGM && !actor.isOwner)) return false;

  const isMinorDead = !!actor.system?.minorNpc && (Number(actor.system?.wounds?.value) || 0) <= 0;
  const isHordeBroken = actor.type === "horde" && (() => {
    const start = Number(actor.system?.magnitude?.start) || 0;
    const cur = Number(actor.system?.magnitude?.value) || 0;
    return !actor.system?.immuneFear && start > 0 && cur <= Math.floor(start * 0.25);
  })();
  if (!diedFromCrit && !isMinorDead && !isHordeBroken) return false;

  const cb = getCombatantForActor(actor);
  if (cb && !cb.defeated && game.user.isGM) {
    await cb.update({ defeated: true });
  }
  if (!actor.statuses?.has?.("dead")) {
    try {
      await actor.toggleStatusEffect?.("dead", { active: true, overlay: true });
    } catch (e) { console.warn("warhammer-dbc | markDefeated status:", e); }
  }
  return true;
}
