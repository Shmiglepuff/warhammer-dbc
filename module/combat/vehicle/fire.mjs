// module/combat/vehicle/fire.mjs
// Автоматический тик Пожара техники в начале её хода (DoomBC Machines, стр. 7),
// включая таланты экипажа (Бастион Саркофага: переброс против Пожара, Гаси Это!).

import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";

const sgn = (n) => `${n >= 0 ? "+" : ""}${n}`;

export async function tickVehicleFire(actor) {
  if (actor?.type !== "vehicle" || !actor.system?.derived?.onFire) return null;
  const der = actor.system.derived || {};
  const tf = der.traitFlags || {};
  const ct = der.crewTalents || {};
  const round = (Number(actor.system.fireRounds) || 0) + 1;
  const rolls = [];
  let roll = await new Roll("1d10").evaluate();
  rolls.push(roll);
  const detLimit = tf.volatile ? 6 : 10;
  let total = roll.total + round;
  let rerollNote = "";

  // Бастион Саркофага (Sarcophagus Bastion): переброс против Пожара при угрозе детонации.
  if (ct.fireCritReroll && total >= detLimit) {
    const r2 = await new Roll("1d10").evaluate();
    rolls.push(r2);
    const prevTotal = total;
    if (r2.total < roll.total) {
      roll = r2;
      total = roll.total + round;
    }
    rerollNote = `<div class="dmg-tb-note">Бастион Саркофага: переброс против Пожара (${prevTotal} → <b>${total}</b>).</div>`;
  }

  const detonated = total >= detLimit;
  const upd = { "system.fireRounds": round };
  let detHtml = "";
  if (detonated) {
    const cur = Number(actor.system.structure?.value) || 0;
    const curCrit = Number(actor.system.structure?.critical) || 0;
    const next = Math.max(0, cur - 8);
    const over = Math.max(0, 8 - cur);
    upd["system.structure.value"] = next;
    upd["system.structure.critical"] = curCrit + over;
    detHtml = `<div class="dmg-critical-block"><b>ВНУТРЕННЯЯ ДЕТОНАЦИЯ!</b> 8 непоглощаемого урона в Структуру (${cur} → ${next}${over ? `, крит +${over}` : ""}).</div>`;
  }
  await actor.update(upd);
  const crewMod = 30 - round * 10;
  const fireBonus = Number(der.fireResistBonus) || ((tf.fireSuppressors ? 20 : 0) + (Number(ct.fireExtinguishBonus) || 0));
  const extMod = fireBonus > 0 ? `A${sgn(-20 + fireBonus)} (бонус тушения +${fireBonus})` : "A−20";
  const putOutNote = Number(ct.fireExtinguishBonus) > 0
    ? " · Талант «Гаси Это!»: гарантированное тушение за полное действие (1 Уст. и 1d10 E(Fl))."
    : "";

  if (globalThis.ChatMessage?.create) {
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker?.({ actor }) || { alias: actor.name || "Техника" },
      content: `<div class="wh-roll-result">
        <div class="roll-header">🔥 Пожар (ход ${round}) — ${esc(actor.name)}</div>
        <div class="roll-threshold">Бросок детонации: 1d10 (<b>${roll.total}</b>) + ход (<b>${round}</b>) = <b>${total}</b> (порог ${detLimit}+${tf.volatile ? " — Взрывоопасная" : ""})</div>
        ${rerollNote}
        ${detHtml}
        <div class="dmg-tb-note">Экипаж: тест <b>A ${crewMod >= 0 ? "+" : ""}${crewMod}</b> или Загорается · Тушение: <b>${esc(extMod)}</b>${esc(putOutNote)}</div>
      </div>`,
      rolls,
      sound: globalThis.CONFIG?.sounds?.dice
    }, chatMode()));
  }
  return { round, rollTotal: roll.total, total, detonated, rerolled: Boolean(rerollNote) };
}
