// module/combat/vehicle/swerve.mjs
// Вираж — реакция уклонения техникой (Operate мехвода + swerveMod + таланты экипажа / Jink + extraMod).

import { rollIcon } from "../../constants/roll-icons.mjs";
import { evalTest, testNotes } from "../../helpers/test.mjs";
import { evasionOutcome } from "../defense.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";

const sgn = (n) => `${n >= 0 ? "+" : ""}${n}`;

export async function _performSwerve(actor, extraMod = 0, hits = 1, cost = 1) {
  if (actor.type !== "vehicle") {
    return globalThis.ui?.notifications?.warn("⚠️ Вираж может совершать только Техника — выберите токен машины.");
  }
  const der       = actor.system.derived || {};
  const ct        = der.crewTalents || {};
  if (der.swerveDisabled) {
    return globalThis.ui?.notifications?.warn("⚠️ Эта машина не может совершать Вираж (Неподвижная / нет ходовой).");
  }
  const operate   = Number(der.effectiveOperate ?? actor.system.operate) || 0;
  const swerveMod = Number(der.swerveMod) || 0;
  const sizeVal   = Number(der.sizeTotal ?? actor.system.size) || 0;
  const threshold = operate + swerveMod + extraMod;

  const rolls = [];
  const roll  = await new Roll("1d100").evaluate();
  rolls.push(roll);
  let rv   = roll.total;
  let test = evalTest(rv, threshold);
  let out  = evasionOutcome(test, hits, cost, "Вираж");

  const canReroll = Boolean(der.swerveReroll || ct.swerveReroll);
  const hasJink   = Number(ct.jinkBonus) > 0;
  let rerollHtml = "";
  let rerolled = false;
  if (canReroll && !test.success) {
    // Jink: переброс Виража без штрафов за Размер и отрицательную Манёвренность.
    const jinkRelief = hasJink
      ? Math.max(0, sizeVal * 10) + Math.max(0, -(Number(actor.system?.manoeuvrability) || 0))
      : 0;
    const rerollThreshold = threshold + jinkRelief;
    const r2 = await new Roll("1d100").evaluate();
    rolls.push(r2);
    const rv2   = r2.total;
    const test2 = evalTest(rv2, rerollThreshold);
    const out2  = evasionOutcome(test2, hits, cost, "Вираж");
    const reason = hasJink
      ? `Jink / Манёвр Уклонения${jinkRelief ? ` (порог ${rerollThreshold}, снят штраф ${sgn(jinkRelief)})` : ""}`
      : (ct.swerveReroll && !der.traitFlags?.swerveReroll ? "талант пилота" : "Техника/Война Небес");
    rerollHtml = `<div class="roll-threshold" style="font-size:0.85em;">Переброс (${esc(reason)}): первый бросок <b>${rv}</b> → переброс <b>${rv2}</b></div>`;
    rv = rv2; test = test2; out = out2; rerolled = true;
  } else if (canReroll) {
    const reason = hasJink ? "Jink / Манёвр Уклонения" : "Техника/Война Небес";
    rerollHtml = `<div class="roll-threshold" style="font-size:0.82em;opacity:.85;">${esc(reason)}: доступно право переброса Виража.</div>`;
  }

  const modParts = [];
  modParts.push(`Размер ${sgn(-sizeVal * 10)}`);
  if (der.chassisType === "tracked") modParts.push("гусеничная −10");
  if (der.traitFlags?.swerveMod)     modParts.push(`черты/оснащ. ${sgn(der.traitFlags.swerveMod)}`);
  if (ct.swerveBonus)                modParts.push(`таланты экипажа ${sgn(ct.swerveBonus)}`);
  if (der.damagePenalty)             modParts.push(`поврежд. ${sgn(der.damagePenalty)}`);
  if (extraMod !== 0)                modParts.push(`мод ${sgn(extraMod)}`);

  const outcomeHtml = out.html + testNotes(test);
  const rollMode = chatMode();
  if (globalThis.ChatMessage?.create) {
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker?.({ actor }) || { alias: actor.name || "Техника" },
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${rollIcon("warp", "#8fd0ff")}Вираж — ${esc(actor.name)}</div>
          <div class="roll-threshold">
            Operate: <b>${operate}</b> (${esc(modParts.join(", "))}) → Порог: <b>${threshold}</b>
          </div>
          ${rerollHtml}
          <div class="roll-dice">Бросок: <b>${rv}</b></div>
          <div class="roll-outcome">${outcomeHtml}</div>
        </div>`,
      rolls, sound: globalThis.CONFIG?.sounds?.dice
    }, rollMode));
  }
  return { ok: true, evaded: out.evaded, left: Math.max(0, (Number(hits) || 1) - out.evaded), test, actor, verb: "Вираж", rerolled, threshold };
}
