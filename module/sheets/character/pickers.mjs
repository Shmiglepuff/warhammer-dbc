// module/sheets/character/pickers.mjs — тонкий фасад пикеров и списков выдачи.
// Тяжёлый grant-lists.mjs (тянет talent-describe → talents-library 436 КБ)
// подгружается лениво при первом вызове асинхронных методов выдачи.

import {
  dynamicTalentCostRange, dynamicTalentOptions, openItemPicker, promptDynamicAptTalent
} from "./picker-abilities.mjs";
import { openGearPicker } from "./picker-gear.mjs";
import { splitTopLevel } from "./shared.mjs";

const loadGrantLists = () => import("./grant-lists.mjs");

export class PickerMixin {
  _createTraitsFromList(list, source = "") { return loadGrantLists().then(m => m.createTraitsFromList(this.actor, list, source)); }
  _splitTopLevel(str) { return splitTopLevel(str); }
  _createTalentsFromList(list, source = "", opts = {}) { return loadGrantLists().then(m => m.createTalentsFromList(this.actor, list, source, opts)); }
  _buildStartingTalentPlan(rawList) { return loadGrantLists().then(m => m.buildStartingTalentPlan(rawList)); }
  _applyStartingTalents(rawList, source = "", talentPicks = null, opts = {}) { return loadGrantLists().then(m => m.applyStartingTalents(this, rawList, source, talentPicks, opts)); }
  _openItemPicker(kind) { return openItemPicker(this, kind); }
  _dynamicTalentOptions(doc, kind, charApts) { return dynamicTalentOptions(this.actor, doc, kind, charApts); }
  _dynamicTalentCostRange(doc, charApts, kind) { return dynamicTalentCostRange(this.actor, doc, charApts, kind); }
  _promptDynamicAptTalent(doc, kind, charApts) { return promptDynamicAptTalent(this.actor, doc, charApts); }
  _promptTalentChoices(choices, nameOf) { return loadGrantLists().then(m => m.promptTalentChoices(choices, nameOf)); }
  _openGearPicker() { return openGearPicker(this); }
  _grantMechanicusImplants(grant) { return loadGrantLists().then(m => m.grantMechanicusImplants(this.actor, grant)); }
  _grantSkitariiWarPlate() { return loadGrantLists().then(m => m.grantSkitariiWarPlate(this.actor)); }
}
