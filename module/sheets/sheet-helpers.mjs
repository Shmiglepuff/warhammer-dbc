// module/sheets/sheet-helpers.mjs
// Фасад подготовки данных для листов персонажей, демонов, орд и техники.
// Вся доменная логика разнесена по модулям в module/sheets/helpers/.

import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { buildEcg } from "../constants/body-map.mjs";
import { calcDetailedReactions } from "../automation/combat/reaction-tracker.mjs";
import { needContextBlock } from "./actor/lazy-tabs.mjs";
import { CONDITIONS_DEF, buildActiveConditions } from "./helpers/conditions.mjs";
import { buildSkillDisplay, applyStatsSkillsContext, applyAdvanceContext } from "./helpers/skills.mjs";
import { buildShieldData, applyCombatWeaponsContext, applyGearContext, applyShieldsContext } from "./helpers/combat-gear.mjs";
import { applyDrugsContext, applyBodyEffectsContext } from "./helpers/drugs-body.mjs";
import { applyActiveBuffsContext } from "./helpers/active-buffs.mjs";
import { applyAbilitiesTalentsContext, applyFaithContext, applyAspirationsContext,
         applyTraitsContext, applyGeneSeedContext } from "./helpers/abilities.mjs";
import { applyPsyPowersContext, applyNavigatorPowersContext,
         applyPsykerContext, applyTechContext } from "./helpers/powers.mjs";

export { CONDITIONS_DEF, buildSkillDisplay, buildShieldData };

/**
 * Собрать контекст шаблона листа актора с ленивым гейтингом по манифесту вкладок (`tabNeed`).
 * Когда `tabNeed === null` (Демон-принц / Орда / Техника), вычисляются все блоки.
 */
export function buildGetData(actor, tabNeed = null) {
  const system   = actor.system;
  const allItems = actor.items?.contents ?? Array.from(actor.items || []);
  const need     = (tab) => !tabNeed || !!tabNeed[tab];
  const needBlk  = (blk) => needContextBlock(tabNeed, blk);

  const context = {
    system,
    characteristics: CHARACTERISTICS,
    // В форму отдаём сохранённую базу, а не производный максимум с бонусами Веры / черт / хоумрулов.
    fateBaseMax:   actor._source?.system?.fate?.max ?? system.fate?.max ?? 0,
    fateBaseVal:   actor._source?.system?.fate?.base ?? system.fate?.base ?? 1,
    woundsBaseMax: actor._source?.system?.wounds?.max ?? system.wounds?.max ?? 0,
    maxReactions:  calcDetailedReactions(actor).total
  };

  if (needBlk("statsSkills"))   applyStatsSkillsContext(context, system);
  if (needBlk("advance"))       applyAdvanceContext(context, system, allItems, actor);
  if (needBlk("combatWeapons")) applyCombatWeaponsContext(context, actor, system, allItems);
  if (needBlk("gear"))          applyGearContext(context, allItems);

  if (needBlk("shields")) applyShieldsContext(context, actor);
  if (needBlk("drugs"))   applyDrugsContext(context, allItems);
  if (needBlk("activeBuffs")) applyActiveBuffsContext(context, actor, system, allItems);

  // Состояния (используются и в шапке, и на вкладке Тело).
  context.activeConditions = buildActiveConditions(system);
  context.conditionsDef    = CONDITIONS_DEF;

  if (needBlk("bodyEffects")) {
    applyBodyEffectsContext(context, actor, system, allItems);
  } else if (needBlk("bodyEcg")) {
    context.body = { ecg: buildEcg(system, !!actor.getFlag?.("warhammer-dbc", "deceased")) };
  }

  if (needBlk("abilitiesTalents")) applyAbilitiesTalentsContext(context, allItems);

  // «Книга Трона»: Вера — флаг showFaith нужен для панели вкладок всегда, карточки — по манифесту.
  applyFaithContext(context, actor, system, allItems, needBlk("faith"));

  if (needBlk("aspirations")) applyAspirationsContext(context, system);
  if (needBlk("traits"))      applyTraitsContext(context, allItems);

  if (needBlk("psyPowers")) applyPsyPowersContext(context, actor, allItems);
  if (needBlk("navPowers")) applyNavigatorPowersContext(context, system, allItems);

  applyGeneSeedContext(context, actor, system, allItems, need);

  if (needBlk("psyker") && (system.isPsyker || context.psyPowers?.length)) applyPsykerContext(context, system);
  if (needBlk("tech")) applyTechContext(context, system, allItems);

  return context;
}
