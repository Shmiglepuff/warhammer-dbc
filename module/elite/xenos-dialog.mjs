import { esc } from "../helpers/html.mjs";
import { applyChatMode } from "../helpers/utils.mjs";

export const warn = msg => globalThis.ui?.notifications?.warn(msg);
export const option = (n, name, selected = false) => '<option value="' + esc(n) + '"' + (selected ? " selected" : "") + ">" + esc(name) + "</option>";
export const field = (name, label, html) => '<div class="form-group"><label for="xenos-' + esc(name) + '">' + esc(label)
  + '</label><div class="form-fields">' + html + '</div></div>';
export const select = (name, label, list) => field(name, label,
  '<select style="min-width:0;width:100%" name="' + esc(name) + '" id="xenos-' + esc(name) + '">' + list + '</select>');
export const number = (name, label, value, min, max) => field(name, label,
  '<input required type="number" step="1" id="xenos-' + esc(name) + '" name="' + esc(name) + '" min="' + min + '" max="' + max + '" value="' + esc(value) + '">');
export const check = (key, label, checked = false) => '<label class="checkbox"><input type="checkbox" name="' + esc(key) + '"'
  + (checked ? " checked" : "") + "> " + esc(label) + "</label>";
export const whole = (value, min, max) => value !== null && value !== "" && Number.isSafeInteger(+value) && +value >= min && +value <= max;
export const signed = n => (n > 0 ? "+" : "") + n;
export const valid = ({ sheet, actor, item }) => sheet.isEditable && actor.isOwner !== false && actor.items.get(item.id) === item;

export async function choose(title, label, body, preview) {
  const close = data => data ? Object.fromEntries(new FormData(data).entries()) : null;
  return foundry.applications.api.DialogV2.wait({
    window: { title, resizable: true }, position: { width: Math.min(540, globalThis.innerWidth - 24) },
    rejectClose: false,
    content: '<section style="max-height:min(480px,58vh);overflow:auto;overflow-wrap:anywhere;padding:4px 8px 8px">' + body + '</section>',
    render: (_ev, dlg) => {
      if (!preview) return;
      const root = dlg.element;
      const update = () => preview(root, close(root.matches?.("form") ? root : root.querySelector("form")));
      root.addEventListener("input", update);
      root.addEventListener("change", update);
      update();
    },
    buttons: [
      { action: "ok", label, default: true, callback: (_ev, button) => close(button.form) },
      { action: "cancel", label: "Отмена", callback: () => null }
    ]
  });
}

export async function post({ actor, item }, lines, rolls = []) {
  const data = {
    speaker: ChatMessage.getSpeaker({ actor }),
    content: "<strong>" + esc(item.name) + "</strong>" + lines.map(line => "<p>" + esc(line) + "</p>").join("")
  };
  if (rolls.length) data.rolls = rolls;
  return ChatMessage.create(applyChatMode(data));
}
