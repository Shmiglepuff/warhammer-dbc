// module/sheets/character/pickers.mjs — тонкий фасад пикеров и списков выдачи.

import {
  applyStartingTalents, buildStartingTalentPlan, createTalentsFromList,
  createTraitsFromList, grantMechanicusImplants, grantSkitariiWarPlate,
  promptTalentChoices, splitTopLevel
} from "./grant-lists.mjs";
import {
  dynamicTalentCostRange, dynamicTalentOptions, openItemPicker, promptDynamicAptTalent
} from "./picker-abilities.mjs";
import { openGearPicker } from "./picker-gear.mjs";

export class PickerMixin {
  _createTraitsFromList(list, source = "") { return createTraitsFromList(this.actor, list, source); }
  _splitTopLevel(str) { return splitTopLevel(str); }
  _createTalentsFromList(list, source = "") { return createTalentsFromList(this.actor, list, source); }
  _buildStartingTalentPlan(rawList) { return buildStartingTalentPlan(rawList); }
  _applyStartingTalents(rawList, source = "", talentPicks = null) { return applyStartingTalents(this, rawList, source, talentPicks); }
  _openItemPicker(kind) { return openItemPicker(this, kind); }
  _dynamicTalentOptions(doc, kind, charApts) { return dynamicTalentOptions(this.actor, doc, kind, charApts); }
  _dynamicTalentCostRange(doc, charApts, kind) { return dynamicTalentCostRange(this.actor, doc, charApts, kind); }
  _promptDynamicAptTalent(doc, kind, charApts) { return promptDynamicAptTalent(this.actor, doc, kind, charApts); }
  _promptTalentChoices(choices, nameOf) { return promptTalentChoices(choices, nameOf); }
  _openGearPicker() { return openGearPicker(this); }
  _grantMechanicusImplants() { return grantMechanicusImplants(this.actor); }
  _grantSkitariiWarPlate() { return grantSkitariiWarPlate(this.actor); }
}
