// module/hooks/chat-vehicle-ship.mjs
// Обработчики кнопок урона технике и пустотным кораблям в карточках чата.

import { spendShields } from "../combat/void-watch.mjs";
import { resolveActor } from "../helpers/actor-resolve.mjs";
import {
  applyShipCriticalToActor,
  applyShipHullDamageToActor,
  applyIonDestabilizerUnpower
} from "../combat/void-combat.mjs";

/** Выбирает корабль по явному UUID кнопки чата, иначе отмеченный (target), иначе выделенный токен. */
function _resolveTargetShip(targetUuid = "") {
  if (targetUuid) {
    try {
      const doc = globalThis.fromUuidSync?.(targetUuid);
      const a = doc?.actor ?? doc;
      if (a?.type === "ship") return a;
    } catch { /* Явная цель исчезла. */ }
    return null;
  }
  const targeted = [...(game.user?.targets ?? [])]
    .map(t => t.actor ?? t.document?.actor).find(a => a?.type === "ship");
  const selected = (canvas.tokens?.controlled ?? [])
    .map(t => t.actor).find(a => a?.type === "ship");
  return targeted || selected || null;
}

function reportInterruptedHit(el, res) {
  el.disabled = Boolean(res?.partial);
  if (res?.reason !== "cancelled") return;
  if (res.partial) {
    el.textContent = "Применено частично";
    ui.notifications.warn("Часть узлов уже изменена. Проверьте отсеки корабля.");
  } else ui.notifications.warn("Изменения корабля отменены.");
}

/** Применение урона Прочности к кораблю-цели (с учётом Dreadnought и Lifetaker). */
async function _applyShipHullDamage(dmg, targetUuid = "", extraCpLoss = 0) {
  const actor = _resolveTargetShip(targetUuid);
  if (!actor) return ui.notifications.warn("⚠️ Отметьте (target) или выберите токен корабля-цели!");
  if (!actor.isOwner) return ui.notifications.warn("⚠️ Нет прав на изменение корабля (требуется владелец или ГМ).");

  const d = Math.max(0, Number(dmg) || 0);
  const extraCp = Math.max(0, Number(extraCpLoss) || 0);
  if (d <= 0 && extraCp <= 0) return;

  const res = await applyShipHullDamageToActor(actor, d, { extraCpLoss: extraCp });
  if (!res?.ok) {
    if (res?.reason === "cancelled") ui.notifications.warn("Урон кораблю не применён.");
    return;
  }
  const half = res.crippledNow ? " — ПОЛУРАЗРУШЕН!" : "";
  const dreadNote = res.dreadnoughtProtected ? " (Дредноут: без потерь экипажа выше HI 100)" : "";
  const crewPart = (res.cpDelta || res.cmDelta)
    ? `, экипаж −${res.cpDelta} CP / −${res.cmDelta} CM`
    : "";
  ui.notifications.info(`${actor.name}: Прочность ${res.cur} → ${res.next} (−${res.lost})${crewPart}${dreadNote}${half}`);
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
        const saved = await actor.update({
          "system.structure.value": next,
          "system.structure.critical": curCrit + overflow,
          "system.chassis.spdDamage": curSpdDmg + spdAdd,
          ...(chType === "wheeled" && !ignoreWheelSpdDmg && dmg > 0 ? { "system.chassis.manoeuvreDamage": curManDmg + 10 } : {})
        });
        if (saved === null || (!saved && actor._source)) return ui.notifications.warn("Урон ходовой не применён.");
        ui.notifications.info(`${actor.name}: Ходовая повреждена — Структура ${cur} → ${next} (−${cur - next})${overflow ? `, критический урон +${overflow}` : ""}${spdAdd ? `, −${spdAdd} SPD` : ""}.`);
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
        await _applyShipHullDamage(
          parseInt(el.dataset.hi || "0", 10),
          el.dataset.targetUuid || "",
          parseInt(el.dataset.cpExtra || "0", 10) || 0
        );
      } finally {
        el.disabled = false;
      }
    });
  });

  // Ионный взрыв (Дестабилизирующие макробатареи): обесточивание N случайных узлов
  html.querySelectorAll(".wh-ship-ion-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const el = ev.currentTarget;
      if (el.disabled) return;
      const actor = _resolveTargetShip(el.dataset.targetUuid || "");
      if (!actor) return ui.notifications.warn("⚠️ Отметьте или выберите токен корабля-цели!");
      if (!actor.isOwner) return ui.notifications.warn("⚠️ Нет прав на изменение корабля (требуется владелец или ГМ).");
      const count = Math.max(1, parseInt(el.dataset.ionCount || "1", 10) || 1);
      el.disabled = true;
      try {
        const res = await applyIonDestabilizerUnpower(actor, count);
        if (res?.ok) {
          el.textContent = res.unpowered.length
            ? `✓ Обесточено: ${res.unpowered.map(u => u.name).join(", ")}`
            : `✓ Узлы выдержали ионный импульс`;
        } else reportInterruptedHit(el, res);
      } catch (err) {
        console.error("Warhammer DBC | ship ion unpower:", err);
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
        const count = Number(el.dataset.vsCount);
        const result = count
          ? await spendShields(actor, count, el.dataset.vsReceipt, el.dataset.vsFace)
          : { cancelled: !(await actor.update({ "system.voidShieldsDown": true })) && Boolean(actor._source) };
        if (result.cancelled) {
          el.disabled = false;
          return ui.notifications.warn("Щиты не списаны. Повторите действие.");
        }
        if (count) el.textContent = result.repeat ? "Уже учтено" : `Погашено: ${result.used} VS`;
      } catch (error) {
        el.disabled = false;
        console.error("Warhammer DBC | spend shields", error);
        ui.notifications.warn("Не удалось обновить щиты. Проверьте состояние корабля.");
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
      const critCount = Math.max(1, parseInt(el.dataset.critCount || "1", 10) || 1);
      el.disabled = true;
      try {
        const res = await applyShipCriticalToActor(actor, critRoll, { count: critCount });
        if (res?.ok) {
          const names = (res.targets || []).map(t => t.resisted ? `${t.componentName} (выдержал)` : t.componentName).filter(Boolean);
          el.textContent = names.length
            ? `✓ Крит применён → ${names.join(", ")}`
            : `✓ Крит #${res.rollVal} применён`;
        } else reportInterruptedHit(el, res);
      } catch (err) {
        console.error("Warhammer DBC | ship crit apply:", err);
        el.disabled = false;
      }
    });
  });
}
