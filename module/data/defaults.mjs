// module/data/defaults.mjs
// Значения по умолчанию для данных system всех типов документов.
// Сгенерировано из бывшего template.json (устаревшего в Foundry v14) и
// дополнено полями, которые реально пишут листы/код и встречаются в мирах.
// Схемы моделей данных строятся из этих значений (см. module/data/models.mjs).
//
// Подмодули:
//   • defaults/shared.mjs             — общие фабрики характеристик, навыков и кибер-блока
//   • defaults/actors-character.mjs   — character, daemon, demonPrince
//   • defaults/actors-other.mjs       — vehicle, horde, starSystem, ship
//   • defaults/items-void-vehicle.mjs — smallCraft, vehicleGear, vehicleTrait, celestialBody, disease, cargo, torpedo, component
//   • defaults/items-combat.mjs       — weapon, weaponMod, ammo, armor, armorMod, forcefield
//   • defaults/items-equipment.mjs    — gear, drug, tool, cybernetic, implant
//   • defaults/items-abilities.mjs    — talent, ability, mutation, mentalDisorder, navigatorPower, trait, psychicPower, techPower

import { OTHER_ACTOR_DEFAULTS } from "./defaults/actors-other.mjs";
import { CHARACTER_ACTOR_DEFAULTS } from "./defaults/actors-character.mjs";
import { VOID_VEHICLE_ITEM_DEFAULTS } from "./defaults/items-void-vehicle.mjs";
import { COMBAT_ITEM_DEFAULTS } from "./defaults/items-combat.mjs";
import { EQUIPMENT_ITEM_DEFAULTS } from "./defaults/items-equipment.mjs";
import { ABILITY_ITEM_DEFAULTS } from "./defaults/items-abilities.mjs";

export const SYSTEM_DEFAULTS = {
  "Actor": {
    ...OTHER_ACTOR_DEFAULTS,
    ...CHARACTER_ACTOR_DEFAULTS
  },
  "Item": {
    ...VOID_VEHICLE_ITEM_DEFAULTS,
    ...COMBAT_ITEM_DEFAULTS,
    "gear": EQUIPMENT_ITEM_DEFAULTS.gear,
    "drug": EQUIPMENT_ITEM_DEFAULTS.drug,
    "tool": EQUIPMENT_ITEM_DEFAULTS.tool,
    "cybernetic": EQUIPMENT_ITEM_DEFAULTS.cybernetic,
    "talent": ABILITY_ITEM_DEFAULTS.talent,
    "ability": ABILITY_ITEM_DEFAULTS.ability,
    "mutation": ABILITY_ITEM_DEFAULTS.mutation,
    "mentalDisorder": ABILITY_ITEM_DEFAULTS.mentalDisorder,
    "navigatorPower": ABILITY_ITEM_DEFAULTS.navigatorPower,
    "trait": ABILITY_ITEM_DEFAULTS.trait,
    "implant": EQUIPMENT_ITEM_DEFAULTS.implant,
    "psychicPower": ABILITY_ITEM_DEFAULTS.psychicPower,
    "techPower": ABILITY_ITEM_DEFAULTS.techPower
  }
};
