// module/sheets/ship/apothecarion-ops-shared.mjs
// Общие утилиты, per-actor блокировка записей и диалоги для операций Апотекариона.

import { allGeneseedLineages } from "../../constants/ship-apothecarion.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";

export const SGN = (n) => `${n >= 0 ? "+" : ""}${n}`;

const _apoLocks = new WeakMap();

/** Сериализует мутации system.apothecarion на одном корабле, предотвращая stale-snapshot RMW гонки. */
export function withApoLock(actor, fn) {
  if (!actor || typeof actor !== "object") return Promise.resolve().then(fn);
  const prev = _apoLocks.get(actor) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  const tail = next.catch(() => {});
  _apoLocks.set(actor, tail);
  tail.finally(() => {
    if (_apoLocks.get(actor) === tail) _apoLocks.delete(actor);
  });
  return next;
}

export async function persistApoState(sheet, nextState) {
  const saved = await sheet.actor.update({ "system.apothecarion": nextState });
  if (!saved) throw new Error("Сохранение Апотекариона отменено.");
}

export async function postApoChat(shipActor, { title, subtitle = "", lines = [], outcome = "", tone = "ok", rolls = [] } = {}) {
  const cls = tone === "bad" ? "roll-failure" : "roll-success";
  const bodyLines = lines.map(l => `<div class="roll-threshold">${l}</div>`).join("");
  const html = `<div class="wh-roll-result">
    <div class="roll-header">${esc(title)}</div>
    ${subtitle ? `<div class="roll-threshold"><b>${esc(subtitle)}</b></div>` : ""}
    ${bodyLines}
    ${outcome ? `<div class="roll-outcome"><span class="${cls}">${esc(outcome)}</span></div>` : ""}
  </div>`;
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: shipActor }),
    content: html,
    rolls,
    sound: rolls.length ? CONFIG.sounds.dice : undefined
  }, chatMode()));
}

export function lineageSelectOptions(selected = "XIII") {
  return allGeneseedLineages().map(l =>
    `<option value="${esc(l.key)}"${l.key === selected ? " selected" : ""}>${esc(l.label)}</option>`
  ).join("");
}

/** Диалог выбора Актора из мира (для поста Главного Апотекария или Операционного стола). */
export function openActorPickerDialog(sheet, { title, filterFn, emptyMsg, onPick }) {
  const list = [...(game.actors || [])].filter(a => a.id !== sheet.actor.id && (!filterFn || filterFn(a)))
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  if (!list.length) return ui.notifications.warn(emptyMsg || "В мире нет подходящих актёров.");
  const opts = list.map(a => `<option value="${esc(a.uuid)}">${esc(a.name)}${a.system?.race === "astartes" ? " (Астартес)" : ""}</option>`).join("");
  new Dialog({
    title,
    content: `<div class="shx-apo-dlg"><label><span>Актор</span><select id="apo-pick-actor">${opts}</select></label></div>`,
    buttons: {
      ok: {
        icon: '<i class="fas fa-check"></i>', label: "Назначить",
        callback: async (html) => {
          const uuid = String(html.find("#apo-pick-actor").val() || "");
          if (uuid) await onPick(uuid);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }).render(true);
}
