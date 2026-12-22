import { nightSupport } from "../../../elite/night-support.mjs";
// module/automation/core/derived/movement-ablative.mjs
// Производные поля передвижения (noMove/noRun, Flyer(X), Sprint) и суммарные аблативные Раны.

import { getFlag } from "../utils.mjs";
import { buildActorAbilityIndex } from "./ability-index.mjs";
import { hasAcrobaticMastery } from "./propagation.mjs";
import { computeStandaloneAeAblative } from "./ae-processor.mjs";

function normalizeAblativeLayers(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const value = Math.max(0, Number(entry.value) || 0);
    const max = Math.max(0, Number(entry.max ?? entry.value) || 0);
    out.push({
      id: String(entry.id ?? ""),
      label: String(entry.label ?? ""),
      value,
      max,
      source: String(entry.source ?? "")
    });
  }
  return out;
}

/**
 * Рассчитать производные поля движения (Flyer(X), Sprint, ограничения брони noMove/noRun)
 * и суммарные временные аблативные раны.
 */
export function applyMovementAndAblativeDerived(actor, system = actor?.system, index = null) {
  if (!actor || !system || typeof system !== "object") return null;

  const idx = index || actor._wdaIndex || buildActorAbilityIndex(actor);
  system.movement ??= { halfMove: 0, move: 0, charge: 0, run: 0 };
  system.wda ??= {};

  // Ограничения передвижения от модификаций брони (noMove / noRun) — обнуляем также movement.spd!
  if (idx.armorNoMove || system.armorNoMove) {
    system.movement.spd = 0;
    system.movement.halfMove = 0;
    system.movement.move = 0;
    system.movement.charge = 0;
    system.movement.run = 0;
    if ("sprint" in system.movement) delete system.movement.sprint;
  } else if (idx.armorNoRun || system.armorNoRun) {
    system.movement.run = 0;
    if ("sprint" in system.movement) delete system.movement.sprint;
  }

  // Flyer (X): если присутствовал явный AE wda.flyer (вкл. OVERRIDE 0 / отрицательный ADD),
  // используем рассчитанное им значение; иначе берём максимум источников.
  const effFlyer = system.wda.hasAeFlyer
    ? Math.max(0, Number(system.wda.aeFlyer) || 0)
    : Math.max(
        idx.flyer || 0,
        Number(system.psyFlyerRating) || 0,
        Number(system.itemFlyerRating) || 0
      );
  if (effFlyer > 0) {
    const f = effFlyer + (nightSupport(actor, "pack") ? 2 : 0);
    system.movement.flyer = {
      spd: f,
      halfMove: f,
      move: f * 2,
      charge: f * 3,
      run: f * 6
    };
  } else {
    system.movement.flyer = null;
  }

  // Sprint (×2 к Бегу полным действием; у Арлекина run уже включает ×28 при наличии Sprint)
  if (idx.hasSprint) {
    const curRun = Number(system.movement.run) || 0;
    const isHarlequin = hasAcrobaticMastery(actor, system);
    system.movement.sprintRun = isHarlequin ? curRun : curRun * 2;
    system.wda.sprintNote = "Спринт: Полное движение +A.b м, Бег ×2 (Усталость при 2 раундах подряд)";
  } else {
    system.movement.sprintRun = null;
    system.wda.sprintNote = "";
  }

  // Аблативные раны: флаг warhammer-dbc.ablativeLayers (с фоллбэком на legacy) + ActiveEffect wda.ablative
  const rawLayers = getFlag(actor, "ablativeLayers");
  const layers = normalizeAblativeLayers(rawLayers);
  const layersSum = layers.reduce((sum, l) => sum + l.value, 0);

  const aeAblative = system.wda.aeAblative !== undefined
    ? Math.max(0, Number(system.wda.aeAblative) || 0)
    : computeStandaloneAeAblative(actor);
  const aeUsed = Math.max(0, Math.floor(Number(getFlag(actor, "aeAblativeUsed")) || 0));
  const aeRemaining = Math.max(0, aeAblative - aeUsed);

  const ablativeTotal = layersSum + aeRemaining;
  system.wda.aeAblativeRemaining = aeRemaining;
  system.wda.ablativeLayers = layers;
  system.wda.ablativeTotal = ablativeTotal;

  if (system.wounds && typeof system.wounds === "object") {
    system.wounds.ablative = ablativeTotal;
  }

  return {
    flyer: system.movement.flyer,
    sprintRun: system.movement.sprintRun,
    ablativeTotal,
    ablativeLayers: layers
  };
}
