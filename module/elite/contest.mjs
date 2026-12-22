import { talentTestMods } from "../constants/talent-mechanics.mjs";
import { SKILLS_DEF } from "../constants/skills.mjs";
import { contestChoices, contestPresets, contestedResult } from "./contest-rules.mjs";
import { choose, number, option, select } from "./xenos-dialog.mjs";
import { rollTest, testOpts } from "../helpers/test.mjs";
import { applyChatMode } from "../helpers/utils.mjs";
import { NS, esc } from "../helpers/html.mjs";
import { xenoOwned } from "./xenos-passives.mjs";
import { protectedBySlaanesh } from "./beast-rules.mjs";

const modes = { normal: "Обычный", adv: "Преимущество", dis: "Помеха" };
const role = rule => rule === "safe" ? "Безопасный встречный тест" : rule === "psy" ? "Встречный психотест" : "Встречный тест";
export function contestTools(actor, item, { edit }) {
  const tests = contestPresets(item);
  if (!tests.length) return;
  return { actions: edit ? tests.map(({ left, right, rule }, i) => ({
    key: "contest:" + i, label: role(rule) + (tests.length > 1 ? " · " + contestChoices(actor, left)[0].label : ""),
    hint: "Отметьте одну цель на сцене. За чужого персонажа ответит владелец или ведущий."
  })) : [] };
}
const choices = (actor, preset, side) => contestChoices(actor, preset[side], preset.rule, side === "right");

// Используем те же условные модификаторы, что и в обычных проверках листа.
// Отображаем только относящиеся к выбранному варианту навыка.
function modifiers(actor, chosen) {
  const skillKey = SKILLS_DEF[chosen.key] ? chosen.key
    : ({ chymist: "trade", dancer: "trade", legends: "scholasticLore" })[chosen.key] || "";
  const opts = { skillKey, charKey: chosen.char, spec: chosen.spec || "" };
  return talentTestMods(actor, opts).filter(m => !m.key?.startsWith?.("chaos#dogma#")
    && !m.key?.startsWith?.("chaos#eight#") && (m.mod || m.deg || m.adv || m.degX2));
}
const sign = n => (n > 0 ? "+" : "") + n;
function modifierFields(actor, options, side) {
  return options.map((o, i) => {
    const rows = modifiers(actor, o);
    if (!rows.length) return "";
    const boxes = rows.map((r, k) => {
      const parts = [r.mod && sign(r.mod), r.adv && "преимущество",
        r.deg && sign(r.deg) + " к успехам", r.degX2 && "успехи ×2"].filter(Boolean);
      return '<label style="display:block;margin:.25rem 0"><input type="checkbox" name="' +
        side + i + "m" + k + '"' + (r.auto ? " checked" : "") + "> " +
        esc(r.label || r.talent) + " · " + esc(parts.join(", ")) + "</label>";
    });
    return '<div data-side="' + side + '" data-choice="' + i + '">' + boxes.join("") + "</div>";
  }).join("");
}
function refresh(root, data) {
  for (const el of root.querySelectorAll("[data-choice][data-side]")) {
    el.hidden = el.dataset.choice !== data[el.dataset.side];
  }
}

function fields(actor, preset, side) {
  const options = choices(actor, preset, side);
  const title = side === "left" ? "Инициатор" : "Защита";
  return "<fieldset><legend>" + title + " · " + esc(actor.name) + "</legend>" +
    select(side, "Проверка", options.map((o, i) => option(i, o.label + " → " + o.threshold + (o.twice ? " · успехи ×2" : ""))).join("")) +
    select(side + "Mode", "Бросок", Object.entries(modes).map(([v, label]) => option(v, label)).join("")) +
    modifierFields(actor, options, side) +
    number(side + "Mod", "Модификатор", 0, -60, 60) +
    number(side + "Deg", "Доп. успехи", 0, 0, 99) + "</fieldset>";
}

async function test(actor, preset, side, input) {
  const chosen = choices(actor, preset, side)[Number(input[side])];
  let mode = input[side + "Mode"], mod = Number(input[side + "Mod"]), extra = Number(input[side + "Deg"]);
  if (!chosen || !Object.hasOwn(modes, mode) || !Number.isInteger(mod) || Math.abs(mod) > 60 || !Number.isInteger(extra) || extra < 0 || extra > 99) return;
  const selected = modifiers(actor, chosen).filter((m, k) => input[side + input[side] + "m" + k] === "on");
  for (const m of selected) {
    mod += Number(m.mod) || 0;
    extra += Number(m.deg) || 0;
  }
  if (selected.some(m => m.adv)) mode = mode === "dis" ? "normal" : "adv";
  const twice = chosen.twice || selected.some(m => m.degX2);
  const threshold = chosen.threshold + mod;
  if (!Number.isFinite(threshold)) return;
  const opts = testOpts(actor, chosen.char);
  const result = await rollTest(threshold, { ...opts, mode });
  const score = result.success ? Math.max(1, result.deg + extra) * (twice ? 2 : 1) : -result.deg;
  return { rolls: result.rolls, value: {
    name: actor.name, threshold, score, label: chosen.label, roll: result.roll.total,
    char: chosen.char, supernatural: opts.unnatural > 0, honoured: !!xenoOwned(actor, "honoured").length,
    other: result.other, mode, extra, twice, unnatural: result.unnaturalDeg, sources: selected.map(m => m.label || m.talent).join(", ")
  } };
}

function line(t) {
  const notes = [t.other != null && modes[t.mode] + " · второй d100 " + t.other,
    t.unnatural > 0 && "Unnatural +" + t.unnatural, t.score > 0 && t.extra > 0 && "доп. +" + t.extra, t.twice && "успехи ×2", t.sources].filter(Boolean);
  return "<p><b>" + esc(t.name) + "</b> · " + esc(t.label) + "<br>d100 " + esc(t.roll) + " / " + esc(t.threshold)
    + " → " + (t.score > 0 ? "успехов " : "провалов ") + Math.abs(t.score)
    + (notes.length ? "<br><small>" + esc(notes.join(" · ")) + "</small>" : "") + "</p>";
}

async function publish(actor, preset, left, right, rolls, { request, origin } = {}) {
  const title = "<strong>" + esc(preset.name) + "</strong> · " + role(preset.rule);
  let body = title + line(left);
  const data = { speaker: ChatMessage.getSpeaker({ actor }), rolls };
  if (request) {
    body += '<button type="button" data-elite-reply>Ответить · ' + esc(request.targetName) + '</button>';
    data.flags = { [NS]: { eliteContest: request } };
  } else {
    const { winner, degrees, forced, master } = contestedResult(left, right, preset.rule);
    if (right) body += line(right);
    if (forced) body += "<p>Unnatural · равные успехи, сравнение пределов.</p>";
    if (master) body += "<p>Почтенный Мастер · принудительное равенство успехов отменено.</p>";
    body += winner === "tie" ? "<p>Результаты и пределы равны. Решение за ведущим.</p>"
      : winner === "failed" ? "<p>Провал психотеста. Бросок защиты не требуется.</p>"
        : "<p>Победа · <strong>" + esc((winner === "left" ? left : right).name) + "</strong> · успехов " + degrees + "</p>";
    if (winner === "left" && preset.rule === "pull") body += "<p>Притянуть цель на " + degrees + " м.</p>";
    if (winner === "left" && preset.rule === "lift") body += "<p>Можно поднять цель на 6 м.</p>";
    if (winner === "left" && preset.rule === "web") body += "<p>Из Паутины можно вырвать до " + (degrees + 1) + " участников.</p>";
    if (preset.rule === "toxic" && (winner === "left" || right.score === 1)) body += "<p>Можно увеличить Toxic на 1.</p>";
    data.flags = { [NS]: { eliteResult: { winner, degrees, origin: origin?.id } } };
  }
  data.content = body;
  const msg = applyChatMode(data);
  // Ответ на закрытый бросок не должен раскрывать данные исходной проверки.
  if (origin?.whisper?.length) {
    msg.whisper = msg.whisper?.length ? msg.whisper.filter(id => origin.whisper.includes(id)) : [...origin.whisper];
    if (!msg.whisper.length) return ui.notifications.warn("У сообщения нет общих получателей с исходным броском.");
    if (origin.blind) msg.blind = true;
  }
  return ChatMessage.create(msg);
}

export async function runContest(sheet, item, key) {
  const index = Number(key.split(":")[1]);
  const preset = contestPresets(item)[index];
  const { actor } = sheet;
  const targets = Array.from(game.user.targets || []);
  const token = targets[0], target = token?.actor;
  if (!preset || targets.length !== 1 || !target || target === actor) return ui.notifications.warn("Отметьте одну другую цель на сцене.");
  const both = target.isOwner;
  if (preset.rule === "beast" && protectedBySlaanesh(target)) {
    return ui.notifications.warn("Метка Слаанеш защищает цель от слома воли.");
  }
  const notice = preset.rule === "judgement" ? "<p>При Порче цели от 20 или положительном Притязании добавьте +10 к проверке Исповедника.</p>" : "";
  const input = await choose(preset.name, both ? "Сравнить броски" : "Бросить и запросить ответ",
    notice + fields(actor, preset, "left") + (both ? fields(target, preset, "right") :
    "<p>За " + esc(token.name) + " ответит владелец или ведущий по кнопке в чате.</p>"), refresh);
  if (!input || !sheet.isEditable || !actor.isOwner || actor.items.get(item.id) !== item
      || token.actor !== target || !game.user.targets.has(token) || (both && !target.isOwner)) return;
  const left = await test(actor, preset, "left", input);
  if (!left) return ui.notifications.warn("Недоступная проверка инициатора.");
  if (preset.rule === "psy" && left.value.score <= 0) return publish(actor, preset, left.value, null, left.rolls);
  if (!both) {
    const request = { name: preset.name, index, left: left.value, scene: token.document.parent.id, token: token.id, targetName: token.name };
    return publish(actor, preset, left.value, null, left.rolls, { request });
  }
  const right = await test(target, preset, "right", input);
  if (!right) return ui.notifications.warn("У цели нет нужной характеристики.");
  return publish(actor, preset, left.value, right.value, [...left.rolls, ...right.rolls]);
}

const pending = new Set();
const answered = id => game.messages.some(m => m.flags?.[NS]?.eliteResult?.origin === id);
export function bindContest(message, html) {
  const r = message.flags?.[NS]?.eliteContest;
  const btn = r && html.querySelector?.("[data-elite-reply]");
  if (!btn) return;
  const preset = contestPresets({ name: r.name })[r.index];
  const doc = game.scenes.get(r.scene)?.tokens.get(r.token);
  const actor = doc?.actor;
  if (!actor?.isOwner || !preset || !Number.isFinite(r.left?.score) || !message.isContentVisible || answered(message.id)) {
    btn.disabled = true;
    return;
  }
  btn.addEventListener("click", async () => {
    if (pending.has(message.id) || answered(message.id)) return;
    pending.add(message.id);
    btn.disabled = true;
    try {
      const input = await choose(preset.name, "Ответить", fields(actor, preset, "right"), refresh);
      if (!input || !actor.isOwner || doc.actor !== actor || answered(message.id) || !game.messages.has(message.id)) return;
      const right = await test(actor, preset, "right", input);
      if (right) await publish(actor, preset, r.left, right.value, right.rolls, { origin: message });
    } finally {
      pending.delete(message.id);
      btn.disabled = answered(message.id);
    }
  });
}
