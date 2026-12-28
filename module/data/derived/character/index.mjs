import { statusOverlay } from "../../../constants/necrons/runtime.mjs";
import { chaosBeforeStats, applyChaosDerived } from "../../../elite/chaos-passives.mjs";
import { applyXenosTraits, applyXenosDerived, applyXenosSkills } from "../../../elite/xenos-passives.mjs";
import { applyLoyalCharacteristics, applyLoyalDerived } from "../../../elite/loyal-passives.mjs";
// module/data/derived/character/index.mjs
// Оркестратор 9 стадий расчёта производных данных персонажа + реестр внешних провайдеров.

import { buildCharacterContext } from "./context.mjs";
import { collectCharacterModifiers } from "./modifiers.mjs";
import { prepareArmorStats } from "./armor-stats.mjs";
import { computeCharacteristics } from "./characteristics.mjs";
import { evaluatePsykerPass2 } from "./psyker-pass2.mjs";
import { prepareResources } from "./resources.mjs";
import { prepareArmorAbsorption } from "./armor-absorption.mjs";
import { prepareSkillsAndXp } from "./skills-and-xp.mjs";
import { prepareEncumbranceAndMovement } from "./encumbrance-movement.mjs";

/** Реестр расширений расчёта производных данных персонажа (плагины/модули). */
export const DERIVED_ACTOR_PROVIDERS = [];

/**
 * Зарегистрировать провайдер производных данных персонажа.
 * Повторная регистрация с тем же id заменяет предыдущую. Возвращает функцию снятия.
 */
export function registerDerivedActorProvider(id, fn) {
  if (!id || typeof fn !== "function") return () => {};
  const idx = DERIVED_ACTOR_PROVIDERS.findIndex(p => p.id === id);
  const entry = { id, fn };
  if (idx >= 0) DERIVED_ACTOR_PROVIDERS[idx] = entry;
  else DERIVED_ACTOR_PROVIDERS.push(entry);
  return () => {
    const i = DERIVED_ACTOR_PROVIDERS.findIndex(p => p.id === id && p.fn === fn);
    if (i >= 0) DERIVED_ACTOR_PROVIDERS.splice(i, 1);
  };
}

/** Расчёт всех производных полей персонажа, демона, демон-принца и NPC. */
export function prepareCharacterData(actor, system = actor.system) {
  statusOverlay(actor,system);
  const ctx = buildCharacterContext(actor, system);     // Stage 1
  collectCharacterModifiers(ctx);                       // Stage 2
  prepareArmorStats(ctx);                               // Stage 3
  chaosBeforeStats(ctx);
  applyXenosTraits(ctx);
  applyLoyalCharacteristics(ctx);
  computeCharacteristics(ctx);                          // Stage 4
  evaluatePsykerPass2(ctx);                             // Stage 5
  applyXenosDerived(ctx);
  prepareResources(ctx);                                // Stage 6
  prepareArmorAbsorption(ctx);                          // Stage 7
  prepareSkillsAndXp(ctx);                              // Stage 8
  applyXenosSkills(ctx);
  prepareEncumbranceAndMovement(ctx);                   // Stage 9
  applyChaosDerived(ctx);
  applyLoyalDerived(ctx);

  // Внешние провайдеры производных данных (API)
  for (const p of DERIVED_ACTOR_PROVIDERS) {
    try {
      p.fn(actor, system);
    } catch (err) {
      console.error(`Warhammer DBC | Ошибка derived-провайдера '${p.id}':`, err);
    }
  }

  // Перепроверяем кламп Когниции и Энергии ПОСЛЕ внешних провайдеров (Бинарная Кора, Сикариец, Пластина Всплеска),
  // чтобы текущее значение не обрезалось преждевременно по до-провайдерному максимуму.
  if (system.cognition && ctx.cognitionPreClamp != null && system.cognition.value === ctx.cognitionPostClamp) {
    system.cognition.value = Math.min(Number(ctx.cognitionPreClamp) || 0, Math.max(0, Number(system.cognition.max) || 0));
  }
  if (system.energy && ctx.energyPreClamp != null && system.energy.value === ctx.energyPostClamp) {
    system.energy.value = Math.min(Number(ctx.energyPreClamp) || 0, Math.max(0, Number(system.energy.maxTotal) || 0));
  }
}
