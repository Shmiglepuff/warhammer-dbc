import { NS, esc } from "../helpers/html.mjs";
import { applyChatMode } from "../helpers/utils.mjs";
import { reverseRoll } from "../constants/vehicle.mjs";
import { chaosClock, chaosStamp, readStamp } from "./chaos-passives.mjs";

// Для смысловых условий (например, переговоров с Имперцем) игрок выбирает
// конкретное основание в меню броска. Оплата режима отделена от обращения.
const codes = new Map([
  ["Боевой Мудрец", "lore"], ["Прозелит", "imperial"], ["Строитель Мостов", "chaos"],
  ["Дьяболист", "ritual"], ["Крадущийся в Тенях", "shadow"], ["Лорд Жнец", "troops"],
  ["Разоритель Хабов", "cover"], ["Убийца Чемпионов", "champion"]
]);
const contexts = {
  lore: "Знания для распознавания противника", imperial: "Общение с Имперцами", chaos: "Общение с Хаоситами",
  ritual: "Ритуал, Владычество, психосила или Феномен", shadow: "Скрытность, маскировка или обнаружение",
  troops: "Действие против рядового врага", cover: "Атака или Избегание из укрытия",
  champion: "Физическое действие против отмеченной цели"
};
const combatOnly = new Set(["troops", "champion"]);
const paid = key => !["lore", "imperial", "chaos"].includes(key);
const busy = new WeakSet();
function rule(item) {
  if (item?.type !== "talent" || item.system?.disabled) return;
  return String(item.name).split(" / ").map(name => codes.get(name)).find(Boolean);
}
function active(actor, item, key) {
  if (!paid(key)) return true;
  return readStamp(chaosClock(actor), item.flags?.[NS]?.eliteReversal, null);
}
export function reversalTools(actor, item, { edit }) {
  const key = rule(item);
  if (!key) return;
  const state = active(actor, item, key);
  const summary = [{ tag: state ? "Доступно" : "Условие", text: contexts[key] +
    (state?.name ? " · " + state.name : "") + (state ? ". ПКМ на проверке d100 → Обратить." : ". Активация в свой ход.") }];
  const actions = [];
  if (edit && paid(key) && !state) actions.push({ key: "reverse:enable", label: key === "champion" ?
    "Отметить цель · 1 ОБ" : "Активировать · 1 ОБ", hint: "Оплатить один раз. В бою действует до его окончания." });
  return { summary, actions };
}
export async function activateReversal({actor}, item) {
  const key = rule(item);
  if (busy.has(actor) || !actor.isOwner || !key || !paid(key) || active(actor, item, key)) return;
  const clock = chaosClock(actor);
  if (clock.id ? clock.turn !== clock.own : combatOnly.has(key) || !clock.scene) return ui.notifications.warn("Нужен ваш ход в бою.");
  const value = Number(actor.system.fate?.value) || 0;
  if (value < 1) return ui.notifications.warn("Недостаточно очков Бесчестия.");
  const targets = Array.from(game.user.targets || []);
  const target = key === "champion" && targets[0];
  if (key === "champion" && (targets.length !== 1 || !target.actor || target.actor === actor))
    return ui.notifications.warn("Отметьте одного противника.");
  const stamp = chaosStamp(clock, target ? { uuid: target.document.uuid, name: target.name } : true);
  busy.add(actor);
  try {
    await actor.update({ "system.fate.value": value - 1 });
    try { await item.setFlag(NS, "eliteReversal", stamp); }
    catch (error) {
      await actor.update({ "system.fate.value": Number(actor.system.fate.value) + 1 });
      throw error;
    }
  } finally { busy.delete(actor); }
}

export function reversedTest(rv, evaluate, social) {
  const next = reverseRoll(rv);
  const result = evaluate(next);
  const double = rv === next;
  if (double && social) return { rv: next, double, success: true, deg: result.success ? result.deg * 2 : 1 };
  return { rv: next, double, success: result.success, deg: result.deg };
}

export function reversalOptions(actor, msg) {
  const flags = msg?.flags?.[NS];
  const roll = msg?.rolls?.[0];
  if (!actor?.isOwner || !msg?.isOwner || !msg.isContentVisible || msg.speaker?.actor !== actor.id ||
      !roll || !/^(?:1)?d100$/i.test(roll.formula) || flags?.eliteReversed || flags?.fateRerolled ||
      flags?.attack?.opts?.eliteReversed || flags?.attack?.opts?.fateRerolled) return [];
  const choices = [];
  for (const item of actor.items) {
    const key = rule(item);
    if (!key || choices.some(v => v.key === key)) continue;
    const enabled = active(actor, item, key);
    if (!enabled) continue;
    if (flags?.attack && !["cover", "troops", "champion"].includes(key)) continue;
    if (key === "champion" && !flags?.targets?.includes(enabled.uuid)) continue;
    choices.push({ key, item, label: contexts[key] });
  }
  return choices;
}

export async function reverseMessage(actor, message, key, evaluate, attack) {
  if (busy.has(message)) return;
  const opt = reversalOptions(actor, message).find(o => o.key === key);
  if (!opt) return;
  const orig = message.rolls[0].total;
  const result = reversedTest(orig, evaluate, ["imperial", "chaos"].includes(key));
  busy.add(message);
  try {
    await message.setFlag(NS, "eliteReversed", true);
    try {
      if (message.flags?.[NS]?.attack && !result.double) return await attack(result.rv);
      const note = result.double && key === "troops" ? " · без Избегания, ещё одна рядовая цель в 2 м"
        : result.double && key === "champion" ? " · Помеха на Избегание" : "";
      const data = applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: "<b>" + esc(opt.item.name) + "</b><p>d100 " + orig + " → " + result.rv +
          (result.double ? " · дубль" : "") + " · " + (result.success ? "успехов " : "провалов ") + result.deg + note + "</p>"
      });
      if (message.whisper?.length) {
        data.whisper = [...message.whisper];
        data.blind = message.blind;
      }
      return await ChatMessage.create(data);
    } catch (e) {
      await message.unsetFlag(NS, "eliteReversed");
      throw e;
    }
  } finally { busy.delete(message); }
}
