// module/combat/vehicle/swerve.mjs
// Вираж — реакция уклонения техникой (Operate мехвода + swerveMod + extraMod).

import { rollIcon } from "../../constants/roll-icons.mjs";
import { evalTest, testNotes } from "../../helpers/test.mjs";
import { evasionOutcome } from "../defense.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";

const sgn = (n) => `${n >= 0 ? "+" : ""}${n}`;

export async function _performSwerve(actor, extraMod = 0, hits = 1, cost = 1) {
  if (actor.type !== "vehicle") {
    return ui.notifications.warn("⚠️ Вираж может совершать только Техника — выберите токен машины.");
  }
  const der       = actor.system.derived || {};
  if (der.swerveDisabled) {
    return ui.notifications.warn("⚠️ Эта машина не может совершать Вираж (Неподвижная / нет ходовой).");
  }
  const operate   = Number(der.effectiveOperate ?? actor.system.operate) || 0;
  const swerveMod = Number(der.swerveMod) || 0;
  const threshold = operate + swerveMod + extraMod;

  const rolls = [];
  const roll  = await new Roll("1d100").evaluate();
  rolls.push(roll);
  let rv   = roll.total;
  let test = evalTest(rv, threshold);
  let out  = evasionOutcome(test, hits, cost, "Вираж");

  let rerollHtml = "";
  let rerolled = false;
  if (der.swerveReroll && !test.success) {
    const r2 = await new Roll("1d100").evaluate();
    rolls.push(r2);
    const rv2   = r2.total;
    const test2 = evalTest(rv2, threshold);
    const out2  = evasionOutcome(test2, hits, cost, "Вираж");
    rerollHtml = `<div class="roll-threshold" style="font-size:0.85em;">Переброс (Техника/Война Небес): первый бросок <b>${rv}</b> → переброс <b>${rv2}</b></div>`;
    rv = rv2; test = test2; out = out2; rerolled = true;
  } else if (der.swerveReroll) {
    rerollHtml = `<div class="roll-threshold" style="font-size:0.82em;opacity:.85;">Техника/Война Небес: доступно право переброса Виража.</div>`;
  }

  const modParts = [];
  modParts.push(`Размер ${sgn(-(Number(der.sizeTotal ?? actor.system.size) || 0) * 10)}`);
  if (der.chassisType === "tracked") modParts.push("гусеничная −10");
  if (der.traitFlags?.swerveMod)     modParts.push(`черты/оснащ. ${sgn(der.traitFlags.swerveMod)}`);
  if (der.damagePenalty)             modParts.push(`поврежд. ${sgn(der.damagePenalty)}`);
  if (extraMod !== 0)                modParts.push(`мод ${sgn(extraMod)}`);

  const outcomeHtml = out.html + testNotes(test);
  const rollMode = chatMode();
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("warp", "#8fd0ff")}Вираж — ${esc(actor.name)}</div>
        <div class="roll-threshold">
          Operate: <b>${operate}</b> (${modParts.join(", ")}) → Порог: <b>${threshold}</b>
        </div>
        ${rerollHtml}
        <div class="roll-dice">Бросок: <b>${rv}</b></div>
        <div class="roll-outcome">${outcomeHtml}</div>
      </div>`,
    rolls, sound: CONFIG.sounds.dice
  }, rollMode));
  return { ok: true, evaded: out.evaded, left: Math.max(0, (Number(hits) || 1) - out.evaded), test, actor, verb: "Вираж", rerolled };
}
