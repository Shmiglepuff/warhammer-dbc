import { NS } from "../helpers/html.mjs";
import { rollTest, testOpts } from "../helpers/test.mjs";
import { choose, check, valid, select, option, number, whole, post, warn } from "./xenos-dialog.mjs";
import { xenoFlag, xenoBonus, xenoOwned, xenosBattle, xenosMount, xenosTarget } from "./xenos-passives.mjs";
import { round, setBattle, reset, targets } from "./xenos-field.mjs";

const un = (a, k) => Math.max(0, xenoBonus(a, k) - Math.floor((a.system.characteristics?.[k]?.total || 0) / 10));
export function bondLimit(actor) {
  return 1 + (xenoOwned(actor, "variety").length ? un(actor, "per") : 0);
}
export function breakThrough(actor) {
  const skill = actor.system.skills?.survival;
  const rank = ({ knows: 1, trained: 2, veteran: 3, expert: 4, master: 5 })[skill?.rank] || Number(skill?.rank) || 0;
  return Math.min(4, Math.max(0, rank)) * 5 + (skill?.mastery || rank > 4 ? 10 : 0);
}
async function bind(ctx) {
  const { actor, item } = ctx;
  const bond = xenoFlag(item, "xenosBond") || { ids: [], active: "" };
  const list = [...game.actors].filter(a => a.type === "character" && a !== actor && (bond.ids.includes(a.id) || a.isOwner && bond.ids.length < bondLimit(actor)));
  if (!list.length) return warn("Нет доступных скакунов.");
  const data = await choose("Нерушимая Связь", "Подтвердить",
    select("mount", "Скакун", option("", "Спешиться") + list.map(a => option(a.id, a.name + (bond.ids.includes(a.id) ? " · связь" : ""), bond.active === a.id)).join(""))
    + check("link", "Создать новую связь до гибели скакуна"));
  if (!data || !valid(ctx)) return;
  const id = data.mount;
  const ids = [...bond.ids];
  if (id) {
    const target = game.actors.get(id);
    if (!target || !list.includes(target)) return;
    if (!ids.includes(id)) {
      if (!data.link || !target.isOwner || ids.length >= bondLimit(actor)) return warn("Подтвердите создание связи.");
      ids.push(id);
    }
  }
  await item.setFlag(NS, "xenosBond", { ids, active: id });
}
async function defend(ctx) {
  const { actor, item } = ctx, mount = xenosMount(actor);
  if (!mount) return;
  const data = await choose("Первый урон за ход", "Проверить Выживание",
    number("damage", "Входящий урон", 1, 1, 9999) + check("steed", "Урон получает скакун"));
  if (!data || !valid(ctx) || mount !== xenosMount(actor) || !whole(data.damage, 1, 9999)) return;
  const key = data.steed ? "steed" : "rider";
  const stamp = round() && round() + "/" + game.combat.turn;
  if (stamp && xenosBattle(item)?.[key] === stamp) return warn("В этом ходу защита уже использована.");
  const a = data.steed ? mount : actor;
  const checkAt = a.system.skills?.survival?.total ?? a.system.characteristics.per.total - 20;
  const test = await rollTest(checkAt, testOpts(a, "per"));
  const iron = actor.items.some(i => i.type === "talent" && /Iron Mount|Железный Скакун/i.test(i.name));
  const reduction = (test.success ? test.deg : 0) + (iron ? xenoBonus(actor, "per") : 0);
  if (stamp) await setBattle(item, { [key]: stamp });
  await post(ctx, [a.name + " · Выживание " + test.roll.total + "/" + checkAt + " · снято " + Math.min(data.damage, reduction) + " · осталось " + Math.max(0, data.damage - reduction)], test.rolls);
}

const commands = {
  weak: "Сочленения", learn: "Незнакомое оружие", prepare: "Подготовка", distract: "Отвлечение",
  priority: "Приоритет", begin: "Начало охоты", end: "Конец охоты", domino: "Падение командира"
};
export function commandEffect(key, deg, spirit) {
  if (key === "weak") return { weak: deg };
  if (key === "learn") return { training: true, learn: deg >= 4 && deg % 2 === 0 };
  if (key === "prepare") return deg >= 4 ? { reserve: true } : null;
  if (key === "begin") return { spirit };
  if (key === "end") return { hunted: true };
  if (key === "domino") return { morale: -10 };
  return null;
}
async function command(ctx) {
  const { actor, key, item } = ctx;
  if (key === "end" && game.combat?.started && ![5, 6].includes(game.combat.round) && !xenoOwned(actor, "choose").length) {
    return warn("Конец Охоты действует в пятом и шестом раунде.");
  }
  const list = targets(actor);
  if (!list.length) return warn("Отметьте цели на сцене.");
  const priority = key === "priority", distract = key === "distract";
  const test = ["weak", "learn", "prepare", "distract"].includes(key);
  const title = commands[key];
  const html = (test ? number("successes", "Успехи теста Командования", 1, 1, 99) : "")
    + (key === "begin" ? select("spirit", "Дух", option("spear", "Курноус · копьё") + option("bow", "Фаолчу · лук")) : "")
    + (distract ? select("victim", "Цель", list.map(a => option(a.uuid, a.name)).join("")) : "")
    + (priority ? "<p>Отметьте противников. Бонус также получат выбранные Ценным Активом подчинённые с доступом на запись.</p>" : "")
    + list.map((a, i) => "<p>" + check("target" + i, a.name, true) + "</p>").join("");
  const pick = await choose(title, "Применить", html);
  if (!pick || !valid(ctx) || test && !whole(pick.successes, 1, 99)) return;
  const marked = list.filter((a, i) => pick["target" + i] && targets(actor).includes(a));
  if (!marked.length) return;
  if (distract && (!list.some(a => a.uuid === pick.victim) || pick.successes < 4)) return warn("Нужны цель и 4 успеха.");
  const effect = priority ? { targets: marked.map(a => a.uuid), pen: xenoBonus(actor, "fel") }
    : distract ? { distract: pick.victim } : commandEffect(key, +pick.successes, pick.spirit);
  if (!effect) return warn("Недостаточно успехов.");
  if (priority) await setBattle(item, effect);
  const group = priority ? assets(actor) : marked.filter(a => a.uuid !== pick.victim);
  const lines = priority ? ["Цели · " + marked.map(a => a.name).join(", ")] : [];
  for (const a of group) {
    if (!a.isOwner) { lines.push(a.name + " · требуется владелец"); continue; }
    await setBattle(a, { ...effect, [key + "Source"]: item.uuid });
    lines.push(a.name + " · " + title);
  }
  if (key === "prepare") lines.push("На текущий и следующий раунд · разовая Реакция или ОД на указанные приёмы.");
  if (key === "learn") lines.push("Без штрафа за незнакомое оружие" + (effect.learn ? " · Recoil −1" : ""));
  if (key === "weak") lines.push("По сочленениям +" + effect.weak * 2 + " к атаке, +" + Math.ceil(effect.weak / 2) + " к урону.");
  if (key === "distract") lines.push("Одиночная атака или короткая очередь · Surge +2.");
  if (lines.length) await post(ctx, lines);
}
async function revoke(ctx) {
  const { actor, item, key } = ctx;
  const fields = { weak: ["weak"], learn: ["learn", "training"], prepare: ["reserve"], distract: ["distract"],
    begin: ["spirit"], end: ["hunted"], domino: ["morale"], priority: ["targets", "pen"] };
  const list = key === "priority" ? [...new Set([...assets(actor), ...targets(actor)])] : targets(actor);
  if (key === "priority") await reset(ctx);
  const matching = list.filter(a => a.isOwner && xenosBattle(a)?.[key + "Source"] === item.uuid);
  for (const a of matching) await setBattle(a, Object.fromEntries([...fields[key], key + "Source"].map(k => [k, null])));
  if (!matching.length && key !== "priority") return warn("Выберите подчинённых, к которым был применён приказ.");
}
function assets(actor) {
  const item = xenoOwned(actor, "asset")[0];
  return (xenoFlag(item, "xenosAssets") || []).slice(0, xenoBonus(actor, "fel"))
    .map(uuid => globalThis.fromUuidSync?.(uuid)).filter(a => a?.type === "character" && a !== actor);
}
async function assign(ctx) {
  const list = targets(ctx.actor);
  if (!list.length || list.length > xenoBonus(ctx.actor, "fel")) return warn("Отметьте от 1 до F.b подчинённых.");
  await ctx.item.setFlag(NS, "xenosAssets", list.map(a => a.uuid));
  await post(ctx, [list.map(a => a.name).join(", ")]);
}
export function shares(total, count) {
  return Array.from({ length: count }, (_, n) => Math.floor(total / count) + Number(n < total % count));
}
async function split(ctx) {
  const group = [ctx.actor, ...assets(ctx.actor)];
  const data = await choose("Разделить последствия за Реакцию", "Распределить", number("burden", "Сумма эффекта", 1, 1, 9999));
  if (!data || !valid(ctx) || !whole(data.burden, 1, 9999)) return;
  await post(ctx, shares(+data.burden, group.length).map((value, i) => group[i].name + " · " + value));
}
async function teach(ctx) {
  const a = ctx.actor, f = xenoBonus(a, "fel");
  const list = targets(a).filter(t => t.system.characteristics.inf.total <= a.system.characteristics.inf.total
    && Number(t.system.experience.total || 0) < Number(a.system.experience.total || 0));
  if (!list.length || list.length > f * 5) return warn("Проверьте опыт, Inf и число отмеченных учеников.");
  const data = await choose("Полная сессия обучения", "Завершить", list.map((t, i) => number("kills" + i, t.name + " · убийства", 0, 0, 999)).join("") + check("month", "Начать новый месяц"));
  if (!data || !valid(ctx) || list.some((_, i) => !whole(data["kills" + i], 0, 999))) return;
  const n = (data.month ? 0 : xenoFlag(ctx.item, "xenosSessions") || 0) + 1;
  await ctx.item.setFlag(NS, "xenosSessions", n);
  await post(ctx, ["Сессия " + n + "/" + f + (n > f ? " · монотонность" : ""), ...list.map((t, i) => t.name + " · +" + data["kills" + i] + " успехов Обучения")]);
}
async function initiative(ctx) {
  const c = game.combat, a = ctx.actor;
  if (!c?.started || (![3, 4].includes(c.round) && !xenoOwned(a, "choose").length)) return warn("Требуется третий или четвёртый раунд боя.");
  const stamp = round();
  if (xenosBattle(ctx.item)?.stamp === stamp) return warn("Уже применено в этом раунде.");
  const list = targets(a);
  if (list.length > xenoBonus(a, "fel")) return warn("Выберите до F.b союзников.");
  const updates = [];
  for (const t of c.combatants) {
    if (t.actor !== a && !list.includes(t.actor)) continue;
    if (!t.isOwner) return warn("Применить инициативу может владелец участников или МИ.");
    const old = Number(t.initiative) || 0;
    updates.push({ _id: t.id, initiative: t.actor === a ? Math.max(10, old) : old + 2 });
  }
  if (!updates.length) return;
  await c.updateEmbeddedDocuments("Combatant", updates);
  await setBattle(ctx.item, { stamp });
}
async function victim(ctx) {
  const { actor, item } = ctx;
  if (!xenosBattle(item)?.victim) {
    const target = xenosTarget();
    if (!target?.uuid || target === actor) return warn("Отметьте жертву.");
    const data = await choose("Выбранная Жертва", "Объявить охоту", check("confirm", "Оставить до 1 очка Судьбы · " + target.name));
    if (!data?.confirm || !valid(ctx) || xenosTarget() !== target) return;
    await setBattle(item, { victim: target.uuid, name: target.name });
    if (actor.system.fate.value > 1) await actor.update({ "system.fate.value": 1 });
    return;
  }
  const allies = [actor, ...targets(actor)].filter(a => a.isOwner && a.uuid !== xenosBattle(item).victim);
  const pick = await choose("Завершение охоты", "Восстановить Судьбу", allies.map((a, i) => "<p>" + check("participant" + i, a.name, true) + "</p>").join("") + check("champion", "Особая жертва · +1 Inf"));
  if (!pick || !valid(ctx)) return;
  for (const [i, a] of allies.entries()) if (pick["participant" + i] && a.isOwner) {
    const patch = { "system.fate.value": a.system.fate.max };
    if (pick.champion) patch["system.characteristics.inf.base"] = a.system.characteristics.inf.base + 1;
    await a.update(patch);
  }
  await reset(ctx);
}

export function commandTools(actor, item, key, button) {
  const fb = xenoBonus(actor, "fel"), pb = xenoBonus(actor, "per");
  if (Object.hasOwn(commands, key)) {
    button("order", commands[key], command);
    button("revoke", "Снять с отмеченных", revoke);
    return key === "priority" ? "Целей " + (xenosBattle(item)?.targets?.length || 0) + " · +" + fb + " Pen." : "Выберите участников на сцене.";
  }
  switch (key) {
    case "field": button("teach", "После боя", teach); return "Учеников до " + fb * 5 + " · сессий " + (xenoFlag(item, "xenosSessions") || 0) + "/" + fb;
    case "asset": button("assign", "Назначить отмеченных", assign); return "Подчинённых " + assets(actor).length + "/" + fb;
    case "burden": button("split", "Распределить эффект", split); return "Участников " + (1 + assets(actor).length) + " · обнаружение проявлений в 40 м.";
    case "lord":
      button("lord", "Мораль и Судьба", lord);
      return "Аура " + 2 * fb + " м · Мораль +30 · автоуспех Командования на " + un(actor, "fel") + " успехов.";
    case "victim": {
      const current = xenosBattle(item)?.name;
      button("victim", current ? "Завершить охоту" : "Выбрать жертву", victim);
      return current || "Останется до одного очка Судьбы.";
    }
    case "middle": button("initiative", "Изменить инициативу", initiative); return "Своя инициатива до 10 · до " + fb + " союзников по +2.";
    case "bond":
      button("mount", "Связь и посадка", bind);
      if (xenosMount(actor)) button("share", "Передать эффект Судьбы", shareFate);
      if (xenoFlag(item, "xenosBond")?.ids?.length) button("death", "Гибель скакуна", sever);
      return "Связей " + (xenoFlag(item, "xenosBond")?.ids?.length || 0) + "/" + bondLimit(actor) + " · " + (xenosMount(actor)?.name || "пешком");
    case "variety": return "Дополнительных связей " + un(actor, "per");
    case "rider": if (xenosMount(actor)) button("reduce", "Первый урон", defend); return "Верхом +" + pb + " к урону · защита по Выживанию.";
    case "through": return "Манёвр напролом верхом +" + breakThrough(actor);
    case "knight": return "При верховом Натиске +" + xenoBonus(xenosMount(actor), "s") + " и 1d10 копьём либо 1d5 другим оружием.";
    case "hero": return "Верхом автоматически учитывается Размер выбранной цели.";
  }
}


async function shareFate(ctx) {
  const { actor } = ctx;
  const mount = xenosMount(actor);
  if (!mount) return;
  const test = await rollTest(actor.system.characteristics.wp.total + 10, testOpts(actor, "wp"));
  await post(ctx, [mount.name + " · W+10 · " + (test.success ? "получает эффект потраченного очка" : "эффект остаётся у всадника")], test.rolls);
}

async function sever(ctx) {
  const { actor, item } = ctx, bond = xenoFlag(item, "xenosBond");
  const data = await choose("Гибель скакуна", "Разорвать связь", select("lost", "Погибший скакун",
    bond.ids.map(id => option(id, game.actors.get(id)?.name || id, bond.active === id)).join(""))
    + check("death", "Скакун погиб. Нанести 2d10 урона в I, P, W и F всадника."));
  if (!data?.death || !valid(ctx) || !bond.ids.includes(data.lost)) return;
  const roll = await new Roll("2d10").evaluate();
  const patch = {};
  for (const k of ["int", "per", "wp", "fel"]) patch["system.charDamage." + k] = (actor.system.charDamage[k] || 0) + roll.total;
  await actor.update(patch);
  await item.setFlag(NS, "xenosBond", { ids: bond.ids.filter(id => id !== data.lost), active: data.lost === bond.active ? "" : bond.active });
  await post(ctx, ["Урон в I, P, W и F · " + roll.total + " · восстановление раз в 6 часов."], [roll]);
}
async function lord(ctx) {
  const { actor } = ctx, list = targets(actor), fb = xenoBonus(actor, "fel");
  const pick = await choose("Повелитель Экзодитов", "Применить",
    select("aura", "Действие", option("on", "Аура · Мораль +30") + option("off", "Покинули ауру")
      + option("fail", "Провал Морали на 2+ · потерять очко Судьбы, союзникам −20")
      + option("rally", "Полное действие · снять Подавление")
      + option("lead", "На передовой · Командование −10 за Судьбу"))
    + list.map((a, i) => "<p>" + check("ally" + i, a.name, true) + "</p>").join(""));
  if (!pick || !valid(ctx)) return;
  const group = list.filter((a, i) => pick["ally" + i] && targets(actor).includes(a));
  const lines = [], rolls = [];
  if (pick.aura === "rally" && group.length > fb) return warn("Снять Подавление можно только с F.b союзников.");
  if (pick.aura === "lead") {
    const stamp = round() && round() + "/" + game.combat.turn;
    if (stamp && xenosBattle(ctx.item)?.stamp === stamp) return warn("Уже использовано в этот ход.");
    const result = await rollTest(actor.system.skills.command.total - 10, testOpts(actor, "fel"));
    if (stamp) await setBattle(ctx.item, { stamp });
    rolls.push(...result.rolls);
    if (!result.success) return post(ctx, ["Командование −10 · провал"], rolls);
    group.unshift(actor);
  }
  if (pick.aura === "fail") {
    await actor.update({ "system.fate.value": Math.max(0, actor.system.fate.value - 1) });
    lines.push("Провал Морали · потеря Судьбы");
  }
  for (const a of group) {
    if (!a.isOwner) { lines.push(a.name + " · требуется владелец"); continue; }
    if (pick.aura === "lead") {
      const current = a.system.fate;
      if (current.value < current.max) await a.update({ "system.fate.value": current.value + 1 });
      lines.push(a.name + " · Судьба " + a.system.fate.value);
    } else if (pick.aura === "rally") {
      if (a.system.conditions.pinned) await a.update({ "system.conditions.pinned": false });
      lines.push(a.name + " · Подавление снято");
    } else if (["on", "off", "fail"].includes(pick.aura)) {
      const morale = { on: 30, off: 0, fail: -20 }[pick.aura];
      await setBattle(a, { lord: morale });
      lines.push(a.name + " · Мораль " + morale);
    }
  }
  if (lines.length) await post(ctx, lines, rolls);
}
