// module/combat/vehicle/fire.mjs
// Автоматический тик Пожара техники в начале её хода (DoomBC Machines, стр. 7).

import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";

const sgn = (n) => `${n >= 0 ? "+" : ""}${n}`;

export async function tickVehicleFire(actor) {
  if (actor?.type !== "vehicle" || !actor.system?.derived?.onFire) return;
  const der = actor.system.derived || {};
  const tf = der.traitFlags || {};
  const round = (Number(actor.system.fireRounds) || 0) + 1;
  const roll = await new Roll("1d10").evaluate();
  const total = roll.total + round;
  const detLimit = tf.volatile ? 6 : 10;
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
  const fireBonus = Number(der.fireResistBonus) || (tf.fireSuppressors ? 20 : 0);
  const extMod = fireBonus > 0 ? `A${sgn(-20 + fireBonus)} (Распылители +${fireBonus})` : "A−20";
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">🔥 Пожар (ход ${round}) — ${esc(actor.name)}</div>
      <div class="roll-threshold">Бросок детонации: 1d10 (<b>${roll.total}</b>) + ход (<b>${round}</b>) = <b>${total}</b> (порог ${detLimit}+${tf.volatile ? " — Взрывоопасная" : ""})</div>
      ${detHtml}
      <div class="dmg-tb-note">Экипаж: тест <b>A ${crewMod >= 0 ? "+" : ""}${crewMod}</b> или Загорается · Тушение: <b>${extMod}</b>.</div>
    </div>`,
    rolls: [roll],
    sound: CONFIG.sounds.dice
  }, chatMode()));
}
