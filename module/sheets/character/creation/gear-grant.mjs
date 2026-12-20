// module/sheets/character/creation/gear-grant.mjs
// Фасад плана, выдачи и пикеров стартового снаряжения, встроенных модов силовой брони и Очков Снаряжения.
// Подмодули:
//   • gear-grant/aliases.mjs  — константы, Примарис-переопределения, алиасы и нормализация имён
//   • gear-grant/plan.mjs     — парсинг строк снаряжения, композиция плана и извлечение запросов
//   • gear-grant/starting.mjs — выдача стартового снаряжения из компендиумов и карта в чат
//   • gear-grant/extras.mjs   — встроенные моды силовой брони, улучшения и покупки за Очки Снаряжения
//   • gear-grant/pickers.mjs  — списки разрешённых опций и диалоги выбора

export {
  PRIMARIS_RACE_GEAR,
  primarisOverrideArchGear
} from "./gear-grant/aliases.mjs";

import { buildCreationGearPlan } from "./gear-grant/plan.mjs";
import { grantCreationGear } from "./gear-grant/starting.mjs";
import {
  grantPowerArmourBuiltIns,
  grantCreationUpgrades,
  grantGearPoints
} from "./gear-grant/extras.mjs";
import {
  creationGearOptions,
  promptGearLibraryChoices,
  promptGearChoices
} from "./gear-grant/pickers.mjs";

/** Сопоставление ID компендиума типу запроса при валидации покупок за Очки Снаряжения. */
function gearPointReqKind(packId) {
  return packId === "implants" ? "implant"
    : packId === "armor" ? "armor"
    : packId === "shields" ? "forcefield"
    : packId === "weapons" ? "weapons"
    : packId === "weapon-mods" ? "weaponMod"
    : packId === "armor-mods" ? "armorMod"
    : packId === "armour-systems" ? "system"
    : packId === "chemistry" ? "chemistry"
    : packId === "ammunition" ? "ammo"
    : "gear";
}

export class GearGrantCreationMixin {
  /** Модель этапа снаряжения: те же исходные строки и правила, что при выдаче. */
  _buildCreationGearPlan(params) {
    return buildCreationGearPlan(this, params);
  }

  /** Выдача стартового снаряжения архетипа/расы с батч-загрузкой и картой в чат. */
  async _grantCreationGear(params) {
    return grantCreationGear(this, params);
  }

  /** Встроенные модификации силовой брони (корбук, стр. 233). */
  async _powerArmourBuiltIns(items = []) {
    return grantPowerArmourBuiltIns(this, items);
  }

  /** Бесплатные модификации стартового снаряжения. */
  async _grantCreationUpgrades(upgrades = []) {
    return grantCreationUpgrades(this, upgrades);
  }

  /** Покупки на Очки Снаряжения (корбук, стр. 23) и целевые пулы ОС. */
  async _grantGearPoints(picks, gearCtx = null) {
    return grantGearPoints(this, picks, gearCtx, gearPointReqKind);
  }

  /** Разрешённые варианты свободной выдачи для встроенного этапа мастера. */
  async _creationGearOptions(req, context = {}) {
    return creationGearOptions(req, context);
  }

  /** Компактный выбор только разрешённых стартовых предметов: фракция, тип, редкость. */
  async _promptGearLibraryChoices(requests, context = {}) {
    return promptGearLibraryChoices(requests, context);
  }

  /** Диалог выбора «на выбор» снаряжения. choiceDefs — массивы строк; возвращает выбранные[]. */
  _promptGearChoices(choiceDefs) {
    return promptGearChoices(choiceDefs);
  }
}
