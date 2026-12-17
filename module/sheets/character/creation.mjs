// module/sheets/character/creation.mjs — фасад мастера создания персонажа и чистых правил снаряжения.
// Подмодули:
//   • creation/gear-rules.mjs   — чистые правила редкости, качества и фракционных замков
//   • creation/race-legion.mjs  — расы, Прошлое, Легионы, геносемя, базовые броски
//   • creation/powers.mjs       — психосилы, техночудеса, силы и мутации Навигатора
//   • creation/gear-grant.mjs   — план, выдача и пикеры стартового снаряжения и Очков Снаряжения
//   • creation/skills-grant.mjs — план, выдача и диалоги выбора стартовых навыков
//   • creation/apply.mjs        — оркестрация итогового _applyCreation

export {
  POWER_ARMOUR_BUILT_INS,
  GEAR_MOD_EXCHANGE_COUNT,
  GEAR_MOD_EXCHANGE_MAX_RARITY,
  GEAR_MOD_EXCHANGE_PACKS,
  isExchangeableStartingGear,
  sanitizeGearExchanges,
  totalGearExchangedCount,
  isExchangeableActorItem,
  stripBookFolderPrefix,
  creationGearFolderPath,
  creationGearRarity,
  resolveRequestQuality,
  creationGearRequest,
  isLegionPrimarisWeapon,
  isPrimarisContext,
  hasAncientWarriorTalent,
  effectiveGearRarity,
  creationGearDocAllowed
} from "./creation/gear-rules.mjs";
export {
  PRIMARIS_RACE_GEAR,
  primarisOverrideArchGear
} from "./creation/gear-grant.mjs";

import { RaceLegionCreationMixin } from "./creation/race-legion.mjs";
import { PowersCreationMixin } from "./creation/powers.mjs";
import { GearGrantCreationMixin } from "./creation/gear-grant.mjs";
import { SkillsGrantCreationMixin } from "./creation/skills-grant.mjs";
import { ApplyCreationMixin } from "./creation/apply.mjs";

export class CreationMixin {}

for (const Part of [
  RaceLegionCreationMixin,
  PowersCreationMixin,
  GearGrantCreationMixin,
  SkillsGrantCreationMixin,
  ApplyCreationMixin
]) {
  const descriptors = Object.getOwnPropertyDescriptors(Part.prototype);
  delete descriptors.constructor;
  Object.defineProperties(CreationMixin.prototype, descriptors);
}
