// module/sheets/ship/runtime.mjs
// Единый ленивый бандл подсистем листа корабля (~430 КБ, 15 файлов: модели кораблей,
// верфь, ангар, Апотекарион Астартес, трюм, боевые действия). Подгружается ровно один раз
// при первом открытии любого листа корабля.

import { injectVoidHunt } from "../../nightlords/void-hunt.mjs";
import { buildShipContext } from "./context.mjs";
import { ShipOfficersMixin, bindOfficerPublicListeners, bindOfficerEditListeners } from "./officers-drop.mjs";
import { ShipyardMixin, bindShipyardPublicListeners, bindShipyardListeners } from "./shipyard.mjs";
import { ShipWeaponsFireMixin, bindWeaponsFireListeners } from "./weapons-fire.mjs";
import { ShipHangarCraftMixin, bindHangarPublicListeners, bindHangarListeners } from "./hangar-craft.mjs";
import { ShipActionsCombatMixin, bindCombatPublicListeners, bindCombatActionsListeners } from "./actions-combat.mjs";
import { ShipCrewCargoDefileMixin, bindCargoPublicListeners, bindCrewCargoDefileListeners } from "./crew-cargo-defile.mjs";
import { ShipApothecarionMixin, bindApothecarionPublicListeners, bindApothecarionListeners } from "./apothecarion.mjs";

const _mixed = new WeakSet();

export function attachShipMixins(SheetClass) {
  if (!SheetClass?.prototype || _mixed.has(SheetClass.prototype)) return;
  _mixed.add(SheetClass.prototype);
  Object.assign(
    SheetClass.prototype,
    ShipOfficersMixin,
    ShipyardMixin,
    ShipWeaponsFireMixin,
    ShipHangarCraftMixin,
    ShipActionsCombatMixin,
    ShipCrewCargoDefileMixin,
    ShipApothecarionMixin
  );
}

export { buildShipContext };

export function bindShipListeners(sheet, html) {
  // Liber Noctis: панель «Охота в пустоте» на вкладке «Бой» (только кораблям с Узлами VIII).
  injectVoidHunt(sheet, html[0] ?? html);

  // Доступно всем (включая Наблюдателей): просмотр офицеров, верфи, дуг, трюма и эскадрилий.
  bindOfficerPublicListeners(sheet, html);
  bindShipyardPublicListeners(sheet, html);
  bindCargoPublicListeners(sheet, html);
  bindCombatPublicListeners(sheet, html);
  bindHangarPublicListeners(sheet, html);
  bindApothecarionPublicListeners(sheet, html);

  if (!sheet.isEditable) return;

  bindOfficerEditListeners(sheet, html);
  bindShipyardListeners(sheet, html);
  bindCrewCargoDefileListeners(sheet, html);
  bindCombatActionsListeners(sheet, html);
  bindWeaponsFireListeners(sheet, html);
  bindHangarListeners(sheet, html);
  bindApothecarionListeners(sheet, html);
}
