// module/sheets/sheet-helpers.mjs
// Фасад подготовки данных для листов персонажей, демонов, орд и техники.
// Вся доменная логика разнесена по модулям в module/sheets/helpers/.

import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { calcDetailedReactions } from "../automation/combat/reaction-tracker.mjs";
import { CONDITIONS_DEF, buildActiveConditions } from "./helpers/conditions.mjs";
import { buildSkillDisplay, applyStatsSkillsContext, applyAdvanceContext } from "./helpers/skills.mjs";
import { buildShieldData, applyCombatWeaponsContext, applyGearContext, applyShieldsContext } from "./helpers/combat-gear.mjs";
import { applyDrugsContext, applyBodyEffectsContext } from "./helpers/drugs-body.mjs";
import { applyAbilitiesTalentsContext, applyFaithContext, applyAspirationsContext,
         applyTraitsContext, applyGeneSeedContext } from "./helpers/abilities.mjs";
import { applyPsyPowersContext, applyNavigatorPowersContext,
         applyPsykerContext, applyTechContext } from "./helpers/powers.mjs";

export { CONDITIONS_DEF, buildSkillDisplay, buildShieldData };

/**
 * Собрать контекст шаблона листа актора с ленивым гейтингом по вкладкам (`tabNeed`).
 * Когда `tabNeed === null` (Демон-принц / Орда / Техника), вычисляются все блоки.
 */
export function buildGetData(actor, tabNeed = null) {
  const system   = actor.system;
  const allItems = actor.items.contents;
  const need     = (tab) => !tabNeed || !!tabNeed[tab];

  const context = {
    system,
    characteristics: CHARACTERISTICS,
    // В форму отдаём сохранённую базу, а не производный максимум с бонусами Веры / черт / хоумрулов.
    // Иначе любое автосохранение листа записывает бонус обратно и повторно его суммирует.
    fateBaseMax:   actor._source?.system?.fate?.max ?? system.fate?.max ?? 0,
    woundsBaseMax: actor._source?.system?.wounds?.max ?? system.wounds?.max ?? 0,
    maxReactions:  calcDetailedReactions(actor).total
  };

  if (need("stats"))   applyStatsSkillsContext(context, system);
  if (need("advance")) applyAdvanceContext(context, system, allItems);
  if (need("combat"))  applyCombatWeaponsContext(context, actor, system, allItems);
  if (need("gear"))    applyGearContext(context, allItems);

  if (need("gear") || need("combat"))  applyShieldsContext(context, actor);
  if (need("gear") || need("effects")) applyDrugsContext(context, allItems);

  // Состояния (используются и в шапке, и на вкладке Тело).
  context.activeConditions = buildActiveConditions(system);
  context.conditionsDef    = CONDITIONS_DEF;

  if (need("effects"))   applyBodyEffectsContext(context, actor, system, allItems);
  if (need("abilities")) applyAbilitiesTalentsContext(context, allItems);

  // «Книга Трона»: Вера — флаг showFaith нужен для панели вкладок всегда, а карточки только на вкладке Вера.
  applyFaithContext(context, actor, system, allItems, need("faith"));

  if (need("notes")) applyAspirationsContext(context, system);
  if (need("abilities") || need("haemonculus")) applyTraitsContext(context, allItems);

  if (need("psy") || need("combat") || need("advance")) applyPsyPowersContext(context, actor, allItems);
  if (need("nav")) applyNavigatorPowersContext(context, system, allItems);

  applyGeneSeedContext(context, actor, system, allItems, need);

  if (need("psy") && system.isPsyker) applyPsykerContext(context, system);
  if (need("tech")) applyTechContext(context, system, allItems);

  return context;
}
