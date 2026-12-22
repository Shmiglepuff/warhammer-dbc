import { beastTools, runBeastAction } from "./beast-master.mjs";
import { succubusTools, runSuccubusAction } from "./succubus-active.mjs";
import { wychBlocked } from "./wych.mjs";
import { passiveTools, usePassiveTool } from "./passive-rules.mjs";
import { nightTools, runNightAction } from "./night-support.mjs";
import { reversalTools, activateReversal } from "./reversal.mjs";
import { bladeTools, runBladeAction } from "./blades.mjs";
import { contestTools, runContest } from "./contest.mjs";
import { xenosTools, runXenosAction } from "./xenos.mjs";
import { loyalTools, runLoyalAction } from "./loyal.mjs";
import { chaosTools, runChaosAction } from "./chaos.mjs";

const providers = new Map([
  ["beast", [beastTools, runBeastAction]],
  ["succubus", [succubusTools, runSuccubusAction]],
  ["passive", [passiveTools, usePassiveTool]],
  ["night", [nightTools, runNightAction]],
  ["reverse", [reversalTools, activateReversal]],
  ["blades", [bladeTools, runBladeAction]],
  ["contest", [contestTools, runContest]],
  ["xenos", [xenosTools, runXenosAction]],
  ["loyal", [loyalTools, runLoyalAction]],
  ["chaos", [chaosTools, runChaosAction]]
]);

// Только реальные документы персонажа. Для читателя сохраняем пояснения.
export function eliteItemTools(actor, item, edit) {
  const summary = [], actions = [];
  if (wychBlocked(actor, item)) {
    summary.push({ tag: "Броня", text: "Талант недоступен. Снимите броню или оставьте только Ведьмин Костюм. Machine и Natural Armour тоже считаются бронёй." });
    return { summary, actions, blocked: true };
  }
  if (actor && item?.id) for (const [describe] of providers.values()) {
    const tools = describe(actor, item, { edit });
    if (tools?.summary) summary.push(...tools.summary);
    if (edit && tools?.actions) actions.push(...tools.actions);
  }
  return { summary, actions };
}

// Кнопка могла остаться от предыдущего состояния листа.
export async function runEliteTool(sheet, item, key) {
  const provider = providers.get(key.split(":", 1)[0]);
  if (wychBlocked(sheet.actor, item) || !provider || !sheet.isEditable || sheet.actor?.isOwner === false) return;
  const [describe, run] = provider;
  const live = describe(sheet.actor, item, { edit: true });
  if (!live?.actions?.some(a => a.key === key)) return;
  return await run(sheet, item, key);
}
