import { NS, esc } from "../helpers/html.mjs";
import { xenoBonus, xenoOwned, xenoFlag, activeMasks, maskNames } from "./xenos-passives.mjs";
import { choose, check, valid, select, option, number, whole, post, warn, field } from "./xenos-dialog.mjs";

const roles = {
  jack: "Валет", king: "Король", joker: "Джокер", diamond: "Бубен · Акробатика +20",
  ace: "Туз", queen: "Ферзь · Пси-чутьё +10", rook: "Ладья · в ближнем бою +3 Dmg",
  movingRook: "Ладья после движения · в ближнем бою +6 Dmg", knight: "Конь · +2 SPD",
  pawn: "Пешка", fool: "Шут"
};
const preparations = [
  "Необходимое Действие", "Сдвинуть Позиции", "Оправданное Бесстрашие", "Малая Сцена",
  "Изменённый Ход", "Перестановка", "Эхо", "Великая Сцена", "Финал", "Словно Те Дни"
];
export function stageLabel(key) {
  return maskNames[key]?.split(" / ")[1] || "";
}
function options(actor) {
  return Object.keys(maskNames).filter(key => xenoOwned(actor, key).length);
}

export async function activateMasks(ctx) {
  const { actor } = ctx;
  const [master] = xenoOwned(actor, "actor");
  const keys = options(actor);
  if (!master || !keys.length) return warn("Нужны Великолепный Актёр и хотя бы одна изученная Маска.");
  const state = xenoFlag(master, "xenosMasks");
  const current = [...activeMasks(actor)];
  const double = !!xenoOwned(actor, "double").length;
  const list = selected => option("", "Нет") + keys.map(k => option(k, stageLabel(k), selected === k)).join("");
  const first = keys.includes(ctx.key) ? ctx.key : current[0] || keys[0];
  const html = '<p>После объявления Саэдата выберите маски до конца битвы. Для сброса оставьте выбор пустым.</p>'
    + select("mask", "Первая маска", list(first))
    + (double ? select("extra", "Ардатхаир", list(current.find(k => k !== first))) : "")
    + '<div data-khaine>' + select("stat", "Кхейн", option("ws", "Unnatural WS +4") + option("bs", "Unnatural BS +4", state?.stat === "bs")) + "</div>"
    + '<div data-aspect></div>';
  const pick = await choose("Саэдат · маски труппы", "Объявить", html, (root, data) => {
    const chosen = [data.mask, data.extra].filter(Boolean);
    root.querySelector("[data-khaine]").hidden = !chosen.includes("khaine");
    root.querySelector("[data-aspect]").innerHTML = chosen.map(k => {
      const t = xenoOwned(actor, k)[0];
      return "<p><strong>" + esc(t?.name) + "</strong> · " + esc(t?.system?.benefit || "") + "</p>";
    }).join("");
  });
  if (!pick || !valid(ctx) || actor.items.get(master.id) !== master) return;
  const selected = [pick.mask, pick.extra].filter(Boolean);
  if (new Set(selected).size !== selected.length || selected.some(k => !options(actor).includes(k))
    || selected.length > (xenoOwned(actor, "double").length ? 2 : 1)) return warn("Выберите разные доступные Маски.");
  if (!selected.length) return master.unsetFlag(NS, "xenosMasks");
  const stat = pick.stat === "bs" ? "bs" : "ws";
  await master.setFlag(NS, "xenosMasks", { keys: selected, stat, combat: game.combat?.id || "" });
  await post(ctx, [selected.map(k => "Маска " + stageLabel(k) + (k === "khaine" ? " · " + stat.toUpperCase() + " +4" : "")).join(" и ")]);
}

function details(ctx) {
  const { actor, item } = ctx;
  const saved = xenoFlag(item, "xenosStage") || {};
  const play = saved.title || "Саэдат";
  const role = xenoFlag(item, "xenosRole")?.role;
  const fb = xenoBonus(actor, "fel");
  return { play, role, fb, saved };
}

export async function stageRole(ctx) {
  const { play, role } = details(ctx);
  const html = "<p>Роль Мастера Труппы с первого акта. Доступны роли всех масок. Завершение боя снимает роль.</p>"
    + select("role", "Роль", option("", "Завершить") + Object.entries(roles).map(([k, v]) => option(k, v, k === role)).join(""));
  const pick = await choose(play + " · роль", "Назначить", html);
  if (!pick || !valid(ctx)) return;
  if (!pick.role) return ctx.item.unsetFlag(NS, "xenosRole");
  if (!Object.hasOwn(roles, pick.role)) return;
  await ctx.item.setFlag(NS, "xenosRole", { role: pick.role, combat: game.combat?.id || "" });
  await post(ctx, [play + " · " + roles[pick.role]]);
}

export function progress(data) {
  return {
    shifts: Number(data.shifts), hours: 8 * (+data.shifts + (data.explained ? 1 : 0)),
    progress: +data.success, bank: +data.bank, cohesion: data.explained ? +data.first + +data.second : 0,
    ready: +data.success >= +data.bank && !!data.explained,
    prepared: Math.floor(Number(data.deep) / 2)
  };
}

export async function research(ctx) {
  const { saved, play } = details(ctx);
  const body = field("title", "Название", '<input id="xenos-title" name="title" type="text" maxlength="70" value="' + esc(play) + '">')
    + "<p>Внесите результаты проверок Знаний по выбору МИ. Смена длится восемь часов.</p>"
    + number("shifts", "Смен исследования", saved.shifts || 1, 1, 9999)
    + number("bank", "Банк", saved.bank || 10, 1, 99999)
    + number("success", "Набрано успехов", saved.success || 0, 0, 99999)
    + "<p>" + check("explained", "Сценарий объяснён · ещё 8 ч", saved.explained) + "</p>"
    + '<div data-cohesion><p>Trade (Instructor) (I) +20 · успехи двух проверок.</p>'
    + number("first", "Первая проверка", saved.first || 0, 0, 999)
    + number("second", "Вторая проверка", saved.second || 0, 0, 999)
    + number("deep", "Успехи Знаний −30", saved.deep || 0, 0, 999) + "</div><p data-totals></p>";
  const pick = await choose("Саэдат · исследование и подготовка", "Сохранить", body, (root, data) => {
    const p = progress(data);
    root.querySelector("[data-cohesion]").hidden = !data.explained;
    root.querySelector("[data-totals]").textContent = p.hours + " ч · " + p.progress + "/" + p.bank
      + " · Слаженность +" + p.cohesion + " · Заготовки " + (p.ready ? p.prepared : 0);
  });
  if (!pick || !valid(ctx)) return;
  if (!whole(pick.shifts, 1, 9999) || !whole(pick.bank, 1, 99999) || !whole(pick.success, 0, 99999)
    || ["first", "second", "deep"].some(k => !whole(pick[k], 0, 999))) return;
  const p = progress(pick);
  if (pick.explained && p.progress < p.bank) return warn("До объяснения нужно завершить исследование.");
  const title = pick.title.trim().slice(0, 70) || "Саэдат";
  const spent = title === saved.title ? saved.spent || 0 : 0;
  await ctx.item.setFlag(NS, "xenosStage", { title, shifts: +pick.shifts, bank: p.bank, success: p.progress,
    first: +pick.first, second: +pick.second, deep: +pick.deep, explained: !!pick.explained,
    cohesion: p.cohesion, prepared: p.ready ? p.prepared : 0, spent });
}

export async function spend(ctx) {
  const { actor, item } = ctx;
  const { play, saved } = details(ctx);
  const left = saved.prepared - saved.spent;
  const c = game.combat;
  const stamp = c?.started ? [c.id, c.round, c.turn].join("/") : "";
  if (stamp && stamp === saved.stamp) return warn("Заготовка в этом ходу уже потрачена.");
  if (!(left > 0)) return warn("Нет заготовок сценария.");
  const html = "<p>Осталось " + left + ". Свободное действие, до одной заготовки за ход. Номер в списке равен стоимости.</p>"
    + select("cost", "Заготовка", preparations.slice(0, left).map((label, i) => option(i + 1, (i + 1) + " · " + label)).join(""))
    + "<p>Для первого и пятого вариантов будет брошен 1d5. Расход Усталости и Судьбы подтверждается отдельно.</p>";
  const pick = await choose(play, "Использовать", html);
  if (!pick || !valid(ctx) || !whole(pick.cost, 1, Math.min(10, left))) return;
  const current = details(ctx).saved;
  if (current.spent !== saved.spent || current.title !== saved.title || current.prepared !== saved.prepared) return warn("Сценарий изменился.");
  const cost = Number(pick.cost);
  const lines = [play + " · " + preparations[cost - 1] + " · осталось " + (left - cost)];
  const rolls = [];
  if (cost === 1 || cost === 5) {
    const die = await new Roll("1d5").evaluate();
    rolls.push(die);
    lines.push(cost === 1 ? "Цена 1 Усталость · следующему арлекину +" + die.total + " успехов."
      : "Цена " + die.total + " Усталости · противнику +1 провал.");
  }
  if (cost === 3) lines.push("Раунд · +40 к Морали арлекинов.");
  if (cost === 9) lines.push("Переброс немистической атаки ценой 1 Усталости.");
  if (cost === 10) lines.push("Цена 5 очков Судьбы.");
  await item.setFlag(NS, "xenosStage", { ...saved, spent: saved.spent + cost, stamp });
  await post(ctx, lines, rolls);
}

export function stageTools(actor, item, key, button) {
  if (key === "play") {
    const { saved, play, role } = details({ actor, item });
    button("research", "Сценарий", research);
    if (saved.prepared > saved.spent) button("spend", "Заготовки", spend);
    button("role", "Роль", stageRole);
    return play + " · Слаженность +" + (saved.cohesion || 0) + " · Заготовки " + Math.max(0, (saved.prepared || 0) - (saved.spent || 0))
      + (role ? " · " + roles[role] : "");
  }
  if (!["actor", "double"].includes(key) && !Object.hasOwn(maskNames, key)) return null;
  if (xenoOwned(actor, "actor").length && options(actor).length) button("mask", "Маски", activateMasks);
  const masks = [...activeMasks(actor)];
  const status = "Маски " + masks.length + "/" + (xenoOwned(actor, "double").length ? 2 : 1)
    + (masks.length ? " · " + masks.map(stageLabel).join(", ") : "");
  if (key === "actor") return status + " · На острие атаки +" + (xenoBonus(actor, "fel") * 3) + " к Командованию.";
  if (!masks.includes(key)) return status;
  const pb = xenoBonus(actor, "per");
  const note = { asuryan: "Unnatural I и F +2", vaul: "Unnatural I +2", khaine: "Unnatural " + (xenoFlag(xenoOwned(actor, "actor")[0], "xenosMasks")?.stat || "ws").toUpperCase() + " +4",
    isha: "Unnatural I +2. Для лечения союзников Медика +" + (pb * 3), kurnous: "Скрытность и Выживание +" + (pb * 2),
    lileath: "Для Прорицания +" + pb + " и один ход", morai: "I и W +" + xenoBonus(actor, "fel"), hoec: "PR " + xenoBonus(actor, "wp") };
  return "Маска активна" + (note[key] ? " · " + note[key] : "");
}
