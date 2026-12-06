// module/combat/psy-opposed.mjs
// Встречный тест цели против психосилы (стр. 25): кнопка в карточке манифестации.
// Побеждает тот, у кого больше Успехов (Провалы — со знаком минус); при равенстве —
// у кого выше Предел, с 1 Успехом. «vss» (безопасный): Провалы проигравшего не
// прибавляются к Успехам победителя. Психотест псайкера уже успешен (иначе кнопки нет).
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { testOpts, rollTest } from "../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode } from "../helpers/utils.mjs";
import { esc } from "../helpers/html.mjs";
import { buildEnhancedPsyOpposedData } from "../automation/combat/chat-actions.mjs";
import { formatSigned } from "../automation/core/utils.mjs";

export async function rollPsyOpposed(ds) {
  const targets = [...(game.user.targets ?? [])];
  const tokens = targets.length ? targets : (canvas.tokens?.controlled ?? []);
  if (!tokens.length) return ui.notifications.warn("⚠️ Отметьте цель или выделите её токен.");
  const casterDeg = Number(ds.deg) || 0, casterThr = Number(ds.threshold) || 0;
  const key = ds.char || "wp", mod = Number(ds.mod) || 0, safe = ds.safe === "1";
  const isMindControl = ds.mindControl === "1";
  const isInterrogate = ds.interrogate === "1";
  const isHated = ds.hated === "1";
  const caster = ds.caster ? await fromUuid(ds.caster) : null;
  const abbr = CHARACTERISTICS[key]?.abbr ?? key.toUpperCase();

  for (const tok of tokens) {
    const actor = tok.actor ?? tok.document?.actor;
    if (!actor) continue;
    if (!actor.isOwner && !game.user.isGM) { ui.notifications.warn(`Нет прав бросать за «${actor.name}».`); continue; }

    const data = buildEnhancedPsyOpposedData(actor, {
      charKey: key,
      baseMod: mod,
      isPsyPower: true,
      isMindControl,
      isInterrogate,
      isHated
    });

    if (data.autoNullify) {
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `
          <div class="wh-roll-result">
            <div class="roll-header">${rollIcon("shield", "#8fd0ff")}Нуль-поле — ${esc(ds.power)}</div>
            <div class="roll-threshold">Защитник: <b>${esc(actor.name)}</b></div>
            <div class="roll-outcome"><span class="roll-success">Нуль-поле автоматически аннулирует психосилу «${esc(ds.power)}»!</span></div>
          </div>`
      }, chatMode()));
      continue;
    }

    const t = await rollTest(data.threshold, {
      ...testOpts(actor, key),
      mode: data.advantage ? "adv" : "normal"
    });
    const defSigned = t.success ? t.deg : -t.deg;
    // Безопасный встречный: Провалы проигравшего не добавляются победителю.
    const defForDiff = (safe && !t.success) ? 0 : defSigned;
    let casterWins, margin;
    if (casterDeg !== defSigned) {
      casterWins = casterDeg > defSigned;
      margin = casterWins ? casterDeg - defForDiff : defSigned - casterDeg;
    } else {
      casterWins = casterThr >= data.threshold;
      margin = 1;
    }

    const modDesc = data.mods.map(m => `${esc(m.label)} ${esc(formatSigned(m.value))}`).join(", ");
    const verdict = casterWins
      ? `<span class="roll-failure">${esc(caster?.name ?? "Псайкер")} побеждает — ${margin} ${_degWord(margin)} на встречном</span>`
      : `<span class="roll-success">${esc(actor.name)} сопротивляется — ${margin} ${_degWord(margin)}</span>`;
    const notesHtml = data.notes.map(n => `<div class="roll-threshold" style="font-size:0.82em;opacity:0.9;">${esc(n)}</div>`).join("");

    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${rollIcon("spark", "#c98bff")}Сопротивление: ${esc(ds.power)}</div>
          <div class="roll-threshold">${abbr}: <b>${data.base}</b>${modDesc ? ` (${modDesc})` : ""} → Порог: <b>${data.threshold}</b>${safe ? " · безопасный (vss)" : ""}</div>
          <div class="roll-dice">Бросок: <b>${t.roll.total}</b>${t.other != null ? ` (Преимущество, второй: ${t.other})` : ""} — ${t.success ? `успех, ${t.deg} ${_degWord(t.deg)}` : `провал, ${t.deg} ${_degWord(t.deg)}`}</div>
          <div class="roll-threshold" style="font-size:0.85em;">Псайкер: ${casterDeg} ${_degWord(casterDeg)} (Порог ${casterThr})</div>
          <div class="roll-outcome">${verdict}</div>
          ${notesHtml}
        </div>`,
      rolls: t.rolls,
      sound: CONFIG.sounds.dice
    }, chatMode()));
  }
}
