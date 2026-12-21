// module/hooks/chat-vehicle-ship.mjs
// Обработчики кнопок урона технике и пустотным кораблям в карточках чата.

import { resolveActor } from "../helpers/actor-resolve.mjs";
import { applyShipCriticalToActor } from "../combat/void-combat.mjs";

/** Выбирает корабль по явному UUID кнопки чата, иначе отмеченный (target), иначе выделенный токен. */
function _resolveTargetShip(targetUuid = "") {
  if (targetUuid) {
    try {
      const doc = globalThis.fromUuidSync?.(targetUuid);
      const a = doc?.actor ?? doc;
      if (a?.type === "ship") return a;
    } catch { /* fallback ниже */ }
  }
  const targeted = [...(game.user?.targets ?? [])]
    .map(t => t.actor ?? t.document?.actor).find(a => a?.type === "ship");
  const selected = (canvas.tokens?.controlled ?? [])
    .map(t => t.actor).find(a => a?.type === "ship");
  return targeted || selected || null;
}

/** Применение урона Прочности к кораблю-цели. */
async function _applyShipHullDamage(dmg, targetUuid = "") {
  const actor = _resolveTargetShip(targetUuid);
  if (!actor) return ui.notifications.warn("⚠️ Отметьте (target) или выберите токен корабля-цели!");
  if (!actor.isOwner) return ui.notifications.warn("⚠️ Нет прав на изменение корабля (требуется владелец или ГМ).");

  const d = Math.max(0, Number(dmg) || 0);
  if (d <= 0) return;
  const cur  = actor.system.hullIntegrity?.value ?? 0;
  const next = Math.max(0, cur - d);
  const lost = cur - next;                       // фактически снятая Прочность
  const cp   = Number(actor.system.crew?.population) || 0;
  const cm   = Number(actor.system.crew?.morale) || 0;
  // За каждое потерянное очко Прочности экипаж теряет 1 CP и 1 CM с учётом crewMods (Weak/Enduring Spirit, Tempered/Weak Flesh).
  const cMods = actor.system.derived?.crewMods || {};
  const cpDelta = lost > 0 ? Math.max(0, lost + (Number(cMods.cpLoss) || 0)) : 0;
  const cmDelta = lost > 0 ? Math.max(0, lost + (Number(cMods.cmLoss) || 0)) : 0;
  await actor.update({
    "system.hullIntegrity.value": next,
    "system.crew.population":     Math.max(0, cp - cpDelta),
    "system.crew.morale":         Math.max(0, cm - cmDelta)
  });
  const half = next === 0 ? " — ПОЛУРАЗРУШЕН!" : "";
  ui.notifications.info(`${actor.name}: Прочность ${cur} → ${next} (−${d})${lost ? `, экипаж −${cpDelta} CP / −${cmDelta} CM` : ""}${half}`);
}

/** Привязывает обработчики урона Ходовой техники, Прочности и пустотных щитов кораблей. */
export function bindVehicleShipHandlers(html) {
  // Непоглощаемый урон в Ходовую техники (Трудный Ландшафт) → Структура
  html.querySelectorAll(".wh-vehicle-track-dmg-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled) return;
      const ds = el.dataset;
      const actor = resolveActor({ uuid: ds.actorUuid, id: ds.actorId });
      if (!actor) return ui.notifications.warn("⚠️ Машина не найдена.");
      if (!actor.isOwner) return ui.notifications.warn("⚠️ Нет прав на изменение машины (требуется владелец или ГМ).");

      const dmg = Math.max(0, parseInt(ds.dmg || "0", 10) || 0);
      if (dmg <= 0) return;

      el.disabled = true;
      try {
        const cur = Number(actor.system.structure?.value) || 0;
        const curCrit = Number(actor.system.structure?.critical) || 0;
        const next = Math.max(0, cur - dmg);
        const overflow = Math.max(0, dmg - cur);
        const chType = actor.system.chassis?.type || "tracked";
        const ignoreWheelSpdDmg = Boolean(
          actor.system.derived?.ignoreWheelSpdDmg || actor.system.derived?.traitFlags?.ignoreWheelSpdDmg
        );
        const spdAdd = (chType === "wheeled" && !ignoreWheelSpdDmg)
          ? (await new Roll("1d5").evaluate()).total
          : (chType === "tracked" && overflow > 0 ? overflow : 0);
        const curSpdDmg = Number(actor.system.chassis?.spdDamage) || 0;
        const curManDmg = Number(actor.system.chassis?.manoeuvreDamage) || 0;
        await actor.update({
          "system.structure.value": next,
          "system.structure.critical": curCrit + overflow,
          "system.chassis.spdDamage": curSpdDmg + spdAdd,
          ...(chType === "wheeled" && !ignoreWheelSpdDmg && dmg > 0 ? { "system.chassis.manoeuvreDamage": curManDmg + 10 } : {})
        });
        ui.notifications.info(`${actor.name}: Ходовая повреждена — Структура ${cur} → ${next} (−${dmg})${spdAdd ? `, −${spdAdd} SPD` : ""}.`);
      } finally {
        el.disabled = false;
      }
    });
  });

  // Применение урона Прочности к выбранному кораблю-цели
  html.querySelectorAll(".wh-ship-dmg-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled) return;
      el.disabled = true;
      try {
        await _applyShipHullDamage(parseInt(el.dataset.hi || "0", 10), el.dataset.targetUuid || "");
      } finally {
        el.disabled = false;
      }
    });
  });

  // Отметить пустотные щиты корабля-цели схлопнутыми (VS = 0)
  html.querySelectorAll(".wh-ship-vs-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled) return;
      const actor = _resolveTargetShip(el.dataset.targetUuid || "");
      if (!actor) return ui.notifications.warn("⚠️ Отметьте или выберите токен корабля-цели!");
      if (!actor.isOwner) return ui.notifications.warn("⚠️ Нет прав на изменение корабля (требуется владелец или ГМ).");
      el.disabled = true;
      try {
        await actor.update({ "system.voidShieldsDown": true });
        ui.notifications.info(`${actor.name}: пустотные щиты схлопнуты (VS = 0). Восстановите на листе, когда накопятся.`);
      } finally {
        el.disabled = false;
      }
    });
  });

  // Авто-применение критического эффекта к узлу корабля-цели
  html.querySelectorAll(".wh-ship-crit-apply-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled) return;
      const actor = _resolveTargetShip(el.dataset.targetUuid || "");
      if (!actor) return ui.notifications.warn("⚠️ Отметьте или выберите токен корабля-цели!");
      if (!actor.isOwner) return ui.notifications.warn("⚠️ Нет прав на изменение корабля (требуется владелец или ГМ).");
      const critRoll = parseInt(el.dataset.critRoll || "1", 10) || 1;
      el.disabled = true;
      try {
        const res = await applyShipCriticalToActor(actor, critRoll);
        if (res?.ok) {
          el.textContent = res.componentName
            ? `✓ Крит применён → ${res.componentName}`
            : `✓ Крит #${res.rollVal} применён`;
        } else {
          el.disabled = false;
        }
      } catch (err) {
        console.error("Warhammer DBC | ship crit apply:", err);
        el.disabled = false;
      }
    });
  });
}
