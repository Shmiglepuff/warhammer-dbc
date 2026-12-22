import { NS } from "../helpers/html.mjs";
import { xenoBonus, xenoOwned, xenoFlag, xenosItems, shaimeshWeapon, shaimeshBlessing } from "./xenos-passives.mjs";
import { choose, check, valid, select, option, number, whole, post, warn } from "./xenos-dialog.mjs";

const quality = ["Poor.Q", "Comm.Q", "Good.Q", "Best.Q"];
export function poisonBatch(actor, rarity, grade, conversion, improved) {
  if (!whole(rarity, -5, 10) || !whole(grade, 0, 3) || !whole(conversion, 0, 2)) return null;
  const final = Math.min(3, Number(grade) + (improved ? 1 : 0));
  return { rarity: Number(rarity) - 1 + Number(conversion), quality: quality[final],
    doses: final >= 2 ? xenoBonus(actor, "int") : 1, bypass: final === 3 };
}
async function batch(ctx) {
  const html = number("rarity", "Исходная редкость", 1, -5, 10)
    + select("quality", "Качество", quality.map((q, i) => option(i, q, i === 1)).join(""))
    + select("conversion", "Изменение вектора", option(0, "Без изменений") + option(1, "Рана или инъекция +1") + option(2, "Рана или инъекция +2"))
    + check("improved", "Успех Trade (Chymist) (I) +10") + "<p data-batch></p>";
  const result = pick => {
    const batch = poisonBatch(ctx.actor, pick.rarity, pick.quality, pick.conversion, pick.improved);
    return batch ? "R" + batch.rarity + " · " + batch.quality + " · доз " + batch.doses
      + (batch.bypass ? ". Игнорирует иммунитет всех, кроме демонов." : ".") : "";
  };
  const pick = await choose("Ученица Шаимеш · приготовление яда", "В чат", html, (root, data) => {
    root.querySelector("[data-batch]").textContent = result(data);
  });
  if (pick && valid(ctx) && result(pick)) await post(ctx, [result(pick)]);
}

async function immunity(ctx) {
  const pick = await choose("Руки в яде · иммунитет", "Проверить", number("rarity", "Редкость яда", 2, -5, 10)
    + check("lesser", "Яд низших рас"));
  if (!pick || !valid(ctx) || !whole(pick.rarity, -5, 10)) return;
  await post(ctx, ["Яд R" + pick.rarity + (+pick.rarity <= (pick.lesser ? 3 : 2) ? " · иммунитет" : " · иммунитет таланта не действует")]);
}
async function antidote(ctx) {
  const roll = await new Roll("1d10").evaluate();
  await post(ctx, ["Детокс против собственного яда · " + roll.total + (roll.total <= 8 ? " · яд остался." : " · яд выведен.")], [roll]);
}

function targets(actor) {
  const list = [actor, ...[...(game.user.targets || [])].map(t => t.actor)];
  return [...new Set(list.filter(a => a?.isOwner && a.type === "character"))];
}
function active(item, now) {
  const existing = xenoFlag(item, "xenosRecipients");
  return Array.isArray(existing) ? existing.filter(r => r?.until > now && r.uuid) : [];
}
export function canBless(active, source, recipient, limit) {
  return limit > 0 && (source.uuid === recipient.uuid || active.some(r => r.uuid === recipient.uuid) ||
    new Set(active.map(r => r.uuid)).size < limit);
}
async function bless(ctx) {
  const { actor, item } = ctx;
  const ib = xenoBonus(actor, "int");
  const now = game.time.worldTime;
  const used = active(item, now);
  const list = [];
  for (const owner of targets(actor)) {
    if (!canBless(used, actor, owner, ib)) continue;
    for (const equip of xenosItems(owner)) {
      if (shaimeshWeapon(equip) && !shaimeshBlessing(equip, now)) list.push({ owner, equip });
    }
  }
  if (!list.length) return warn("Нет доступного оружия R, I, I(Cr) или X(Fr). Для союзника отметьте его на сцене. Нужны права владельца.");
  const html = "<p>Получатели " + used.length + "/" + ib + " · своё оружие бесплатно. Длительность " + ib
    + " ч. Показаны доступные предметы владельца и выбранных на сцене союзников с правами редактирования.</p>"
    + select("weapon", "Оружие", list.map(({ owner, equip }, i) => option(i, owner.name + " · " + equip.name)).join(""))
    + "<p>Crippling +2 · Felling 4/+2 · Toxic +2. Повторное благословение до истечения исключено.</p>";
  const pick = await choose("Благословение Шаимеша", "Благословить", html);
  if (!pick || !valid(ctx) || !whole(pick.weapon, 0, list.length - 1)) return;
  const { owner, equip } = list[+pick.weapon];
  const live = active(item, game.time.worldTime);
  if (!targets(actor).includes(owner) || owner.items.get(equip.id) !== equip || !shaimeshWeapon(equip)
    || shaimeshBlessing(equip) || !canBless(live, actor, owner, xenoBonus(actor, "int"))) return warn("Предмет или получатели изменились.");
  const until = game.time.worldTime + 3600 * ib;
  await equip.setFlag(NS, "xenosBlessing", { until, actor: actor.uuid, item: item.id });
  if (owner !== actor) {
    await item.setFlag(NS, "xenosRecipients", [...live.filter(r => r.uuid !== owner.uuid), { uuid: owner.uuid, until }]);
  }
  await post(ctx, [owner.name + " · " + equip.name + " · " + ib + " ч. Crippling +2, Felling 4/+2, Toxic +2."]);
}
export function darkness(actor) {
  const rating = Number(actor.system?.daemonicTb || 0);
  const rank = Math.min(2, xenoOwned(actor, "eternal").length);
  return "Аура " + (rating * (rank + 1)) + " м · погасить видимый свет на " + rating + " раундов · предел PR " + rating + ".";
}

export function poisonTools(actor, item, key, button) {
  const ib = xenoBonus(actor, "int");
  if (key === "poisoner") {
    button("poison", "Приготовить яд", batch);
    return "Редкость −1. Good.Q и Best.Q · доз " + ib + ".";
  }
  if (key === "blessing") {
    button("bless", "Усилить оружие", bless);
    return "Получатели " + active(item, globalThis.game?.time?.worldTime).length + "/" + ib + " · длительность " + ib + " ч.";
  }
  if (key === "antidote") {
    button("detox", "Детокс", antidote);
    return "Проверка Детокса · 1–8 яд остаётся. За 10 Очков Боли радиус Toxic (0) " + ib * 3 + " м.";
  }
  if (key === "handsPoison") {
    button("immunity", "Проверить яд", immunity);
    return "Иммунитет до R2, для ядов низших рас до R3.";
  }
  if (key === "shade" || (key === "eternal" && xenoOwned(actor, "shade").length)) {
    button("darkness", "Объявить ауру", ctx => post(ctx, [darkness(actor)]));
    return darkness(actor);
  }
}
