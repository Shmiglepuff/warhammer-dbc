import { isBeastMask } from "../../elite/beast-rules.mjs";
import { isActiveGearOrTool } from "../armor-mods.mjs";
// module/combat/command/rolls.mjs
// Базовый бросок теста Командования и отправка карточек Командования в чат.

import {
  commandBaseThreshold, effectiveCohesionMod, resolveRiskCap, applyRiskCap
} from "../../constants/command.mjs";
import { rollTest, testOpts } from "../../helpers/test.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { esc } from "../../helpers/html.mjs";
import { evaluateFatiguePenalty } from "../../helpers/fatigue.mjs";
import { resolveCmdActor } from "./store.mjs";

export async function postCommandChat(actor, title, lines, rolls = [], extraHtml = "") {
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result wh-cmd-card">
      <div class="roll-header">${rollIcon("crown", "#f0c869")}${esc(title)}${actor ? ` — ${esc(actor.name)}` : ""}</div>
      ${lines.map(l => `<div class="roll-threshold">${l}</div>`).join("")}
      ${extraHtml}
    </div>`,
    rolls,
    sound: rolls.length ? CONFIG.sounds.dice : undefined
  }, chatMode()));
}

/**
 * Базовый бросок теста Командования (учитывает Слаженность, Риск, таланты Лидерства, Протеже, Дрессировку).
 */
export async function performCommandRoll(squad, {
  title = "Командование",
  charOverride = "",
  featMode = false,
  extraMod = 0,
  rancor = false,
  useEloquence = true,
  useLivingLegend = true,
  ignoreProtegePenalty = false,
  mode = "normal"
} = {}) {
  const actor = resolveCmdActor({ uuid: squad.commanderUuid, id: squad.commanderId });
  if (!actor) { ui.notifications?.warn("Выберите Командира отряда."); return null; }

  const role = squad.role || "commander";
  const baseInfo = commandBaseThreshold(actor, { role, charOverride, featMode, useLivingLegend });
  const cohMod = effectiveCohesionMod(squad.cohesion, role);
  const riskInfo = resolveRiskCap(actor, { role, risk: squad.risk, rancor, useEloquence });
  const protPen = (squad.protegePenalty && !ignoreProtegePenalty) ? -30 : 0;

  const fatiguePen = evaluateFatiguePenalty(actor, baseInfo.charKey).penalty;
  const mask = baseInfo.skillKey === "survival" && Array.from(actor.items || []).find(i => isBeastMask(i) && isActiveGearOrTool(i));
  const maskMod = mask && globalThis.game?.combat?.started ? 20 : 0;
  const eff = baseInfo.base + cohMod + riskInfo.testBonus + protPen + fatiguePen + maskMod + (Number(extraMod) || 0);

  const roll = () => rollTest(eff, { ...testOpts(actor, baseInfo.charKey), mode });
  let test = await roll();
  let previous = null;
  if (!test.success && mask && await globalThis.foundry?.applications?.api?.DialogV2?.confirm?.({
    window: { title: "Маска Повелителя Зверей" },
    content: "<p>Перебросить проваленный тест Survival на командование зверями?</p>",
    rejectClose: false
  }) && actor.items.get(mask.id) === mask && isActiveGearOrTool(mask)) {
    previous = test;
    test = await roll();
    test.rolls = [...previous.rolls, ...test.rolls];
  }
  const rawDos = test.success ? test.deg : 0;
  const cappedDos = test.success ? applyRiskCap(rawDos, riskInfo.maxDos) : 0;

  const breakdown = [
    `${baseInfo.charAbbr} ${baseInfo.charVal}${baseInfo.rankMod ? ` ${baseInfo.rankMod >= 0 ? "+" : "−"}${Math.abs(baseInfo.rankMod)} (${baseInfo.skillKey === "survival" ? "Survival" : "Command"})` : " (+0)"}`,
    cohMod ? `Слаженность ${cohMod >= 0 ? "+" : "−"}${Math.abs(cohMod)}${role === "coordinator" ? " (Коорд.)" : ""}` : "",
    riskInfo.testBonus ? `Таланты +${riskInfo.testBonus}` : "",
    maskMod ? "Маска Повелителя Зверей +20" : "",
    previous ? "Переброс маски после провала (" + previous.roll.total + ")" : "",
    protPen ? `Протеже −30` : "",
    fatiguePen ? `Усталость ${fatiguePen >= 0 ? "+" : "−"}${Math.abs(fatiguePen)}` : "",
    extraMod ? `Мод. ${extraMod >= 0 ? "+" : "−"}${Math.abs(extraMod)}` : ""
  ].filter(Boolean).join(" · ");

  return {
    actor, test, eff, rawDos, cappedDos,
    riskInfo, baseInfo, cohMod, breakdown, title
  };
}
