import { NS } from "../helpers/html.mjs";
import { rollTest, testOpts } from "../helpers/test.mjs";
import { choose, check, valid, select, option, number, whole, post, warn } from "./xenos-dialog.mjs";
import { xenoFlag, xenoBonus, xenosBattle, xenosItems, xenosTarget } from "./xenos-passives.mjs";
import { round, setBattle, reset, targets } from "./xenos-field.mjs";

export function eligibleWeapon(i, spider) {
  if (i.type !== "weapon") return false;
  const s = i.system || {};
  if (spider) return s.weaponProps?.some(p => p.key === "monofilament");
  return s.weaponClass === "pistol" || ((s.range || 0) <= 2 && /нож|когт|knife|claw/i.test(i.name));
}
async function spend(actor, cost) {
  if (!game.combat?.started) return true;
  const { getCombatantForActor, getTurnBudget, spendAP } = await import("../combat/auto-combat/budget.mjs");
  const c = getCombatantForActor(actor);
  if (!c || getTurnBudget(c).ap < cost) { warn("Недостаточно ОД."); return false; }
  await spendAP(actor, cost);
  return true;
}
async function modify(ctx) {
  const { actor, key } = ctx;
  const spider = key === "spider";
  const list = xenosItems(actor).filter(i => eligibleWeapon(i, spider));
  if (!list.length) return warn("Нет подходящего оружия.");
  const flag = spider ? "xenosFilament" : "xenosCheap";
  const active = i => spider ? xenoFlag(i, flag) : xenoFlag(i, flag)?.actor === actor.uuid;
  const pick = await choose(spider ? "Работа над мононитью" : "Хитрый Приём Корсара", "Применить",
    select("modify", "Оружие", list.map(i => option(i.id, i.name + (active(i) ? " · обработано" : ""))).join(""))
    + check("remove", spider ? "Отменить обработку" : "Снять Cheap Shot за 1 ОД"));
  if (!pick || !valid(ctx)) return;
  const w = actor.items.get(pick.modify);
  if (!list.includes(w) || !eligibleWeapon(w, spider) || !!active(w) !== !!pick.remove) return;
  if (!spider && pick.remove && round() && xenoFlag(w, flag).round === round()) return warn("Снять можно со следующего раунда.");
  if (!spider && !await spend(actor, 1)) return;
  if (pick.remove) await w.unsetFlag(NS, flag);
  else await w.setFlag(NS, flag, spider ? true : { actor: actor.uuid, round: round() });
}
async function agony(ctx) {
  const target = xenosTarget();
  if (target?.type !== "character" || target === ctx.actor) return warn("Отметьте одну жертву.");
  const pick = await choose("Агонайзер · после непоглощённого урона", "Проверить",
    number("snare", "Провалы Snare (2) · 0 для обычной атаки", 0, 0, 99) + check("apply", "Нанести урон характеристикам · " + target.name));
  if (!pick || !valid(ctx) || !whole(pick.snare, 0, 99) || xenosTarget() !== target) return;
  const t = +pick.snare ? null : await rollTest(target.system.characteristics.t.total + 10, testOpts(target, "t"));
  const damage = t ? Number(!t.success) : 3 * pick.snare;
  const lines = [target.name + " · урон в S, T, A и P · " + damage];
  if (damage && pick.apply && target.isOwner) {
    const patch = {};
    for (const k of ["s", "t", "ag", "per"]) patch["system.charDamage." + k] = (target.system.charDamage[k] || 0) + damage;
    await target.update(patch);
    lines.push("Урон применён.");
  }
  await post(ctx, lines, t?.rolls);
}
export const shockResult = n => n <= 2 ? "81–100" : n <= 4 ? "101–120" : "141–160";
async function shock(ctx) {
  const die = await new Roll("1d5").evaluate();
  await post(ctx, ["Страх (3) · заменяющий бросок Шока " + shockResult(die.total)], [die]);
}
async function needle(ctx) {
  const list = xenosItems(ctx.actor);
  const old = list.find(i => i.type === "ammo" && xenoFlag(i, "xenosNeedle"));
  if (old) return old.update({ "system.quantity": (old.system.quantity || 0) + 1 });
  await ctx.actor.createEmbeddedDocuments("Item", [{ name: "Особая игла · Быстротечность", type: "ammo", flags: { [NS]: { xenosNeedle: true } },
    system: { quantity: 1, rarity: 4, availability: 4, eldar: true, properties: [{ key: "toxic", rating: 3 }], special: "Отравление на 2 раунда." } }]);
}
async function toxic(ctx) {
  const a = xenosTarget();
  const data = await choose("Быстротечность · попадание", "Рассчитать",
    number("dice", "Отдано кубиков Eldar Accurate", 0, 0, 2) + check("eye", "Шея или глаз")
    + number("tb", "T.b цели", xenoBonus(a, "t"), 0, 99));
  if (!data || !valid(ctx) || !whole(data.dice, 0, 2) || !whole(data.tb, 0, 99)) return;
  await post(ctx, ["Урон −" + data.dice + "d10 · Toxic (" + (3 + +data.dice + (data.eye ? Math.ceil(data.tb / 2) : 0)) + ") · 2 раунда"]);
}
async function blitz(ctx) {
  if (xenosBattle(ctx.item)?.used) return;
  const { initiativePlan } = await import("../combat/initiative.mjs");
  const { dice, bonus } = initiativePlan(ctx.actor);
  const rolls = [];
  for (let i = 0; i < 2; i++) rolls.push(await new Roll(dice).evaluate());
  const turns = rolls.map(r => r.total + bonus).sort((a, b) => b - a);
  await setBattle(ctx.item, { used: true, turns });
  await post(ctx, ["Два дополнительных хода · инициатива " + turns.join(" и ")], rolls);
}
async function solo(ctx) {
  const { actor, item, key } = ctx;
  const list = targets(actor);
  const bow = key === "bow";
  if (!list.length || list.length > (bow ? xenoBonus(actor, "per") : 1)) return warn("Проверьте число отмеченных целей.");
  const saved = xenosBattle(item);
  const used = round() && saved?.round === round() ? saved.used || [] : [];
  if (!bow && used.includes(list[0].uuid)) return warn("Бойня уже применена против этой цели.");
  const skill = bow ? actor.system.skills.awareness?.total : actor.system.groupSkills.trade?.find(i => /danc|танц/i.test(i.name))?.total;
  const data = await choose(ctx.item.name, bow ? "Потратить 3 ОД" : "Проверить",
    number("testAt", bow ? "Бдительность до −20" : "Trade (Dance)(A) до −50", skill ?? 0, 0, 250));
  if (!data || !valid(ctx) || !whole(data.testAt, 0, 250) || list.some(a => !targets(actor).includes(a))) return;
  if (bow && !await spend(actor, 3)) return;
  const t = await rollTest(data.testAt - (bow ? 20 : 50), testOpts(actor, bow ? "per" : "ag"));
  if (bow) await setBattle(item, { targets: list.map(a => a.uuid), bonus: t.success ? 3 * t.deg : 0, turn: round() && round() + "/" + game.combat.turn });
  else if (round()) await setBattle(item, { used: [...used, list[0].uuid], round: round() });
  await post(ctx, [t.success ? bow ? "На ход +" + 3 * t.deg + " к физическим действиям" : "Дополнительная одиночная атака" : "Провал"], t.rolls);
}

export function extraTools(actor, item, key, button) {
  switch (key) {
    case "agony": button("agony", "Агонайзер", agony); return "После урона · T+10 либо по 3 урона за провал Snare.";
    case "cheap": button("modify", "Cheap Shot", modify); return "Добавить или снять свойство за 1 ОД.";
    case "spider": button("modify", "Изменить мононить", modify); return "Смена работы · Monofilament +1, Surge (2).";
    case "shock": button("shock", "Шок свидетеля", shock); return "После убийства в голову · Страх (3).";
    case "needle": button("needle", "Создать иглу", needle); button("toxic", "Обмен кубиков", toxic); return "R4 · Toxic (3) · два раунда.";
    case "blitz": {
      const state = xenosBattle(item);
      if (!state?.used) button("blitz", "Две инициативы", blitz);
      else if (!globalThis.game?.combat?.started) button("reset", "Закончить бой", reset);
      return state?.turns ? "Ходы при инициативе " + state.turns.join(" и ") : "Раз в бой в начале раунда.";
    }
    case "massacre": button("solo", "После попадания", solo); return "Trade (Dance)(A)−50 · раз за раунд на цель.";
    case "bow":
      button("solo", "Оценить цели", solo);
      if (xenosBattle(item)?.bonus) button("reset", "Завершить", reset);
      return "До " + xenoBonus(actor, "per") + " целей · 3 ОД · Бдительность −20.";
  }
}
