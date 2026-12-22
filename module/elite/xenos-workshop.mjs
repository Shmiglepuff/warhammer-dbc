import { NS } from "../helpers/html.mjs";
import { xenoFlag, xenoOwned, xenosItems, xenosTarget, xenosBattle, boneImplant } from "./xenos-passives.mjs";
import { choose, check, valid, select, option, number, whole, post, warn } from "./xenos-dialog.mjs";
import { setBattle } from "./xenos-field.mjs";

const beasts = { razorwing: [1, "Низший"], hellspider: [2, "Средний"], barghesi: [4, "Высший"], fiend: [3, "Средний"], khymera: [3, "Высший"] };
export function animal(key, trained) {
  const [base, tier] = beasts[key];
  return { tier, rarity: base + Number(trained) };
}
async function beast(ctx) {
  const pick = await choose("Укротитель", "Добавить в инвентарь", check("trained", "Обученный зверь"));
  if (!pick || !valid(ctx)) return;
  const { tier, rarity } = animal(ctx.key, !!pick.trained);
  await ctx.actor.createEmbeddedDocuments("Item", [{ type: "gear", name: ctx.item.name, system: { availability: rarity, quantity: 1,
    description: tier + " миньон · " + (pick.trained ? "обучен" : "не обучен") }, flags: { [NS]: { xenosBeast: { tier, trained: !!pick.trained } } } }]);
}
const attributes = ["ws","bs","s","t","ag","int","per","wp","fel","inf"];
async function body(ctx) {
  const { actor, item } = ctx;
  const list = xenosItems(actor).filter(boneImplant);
  if (!list.length) return warn("Нужен установленный имплант из психокости.");
  const old = xenoFlag(item, "xenosBody") || {};
  const pick = await choose(item.name, "Распределить", list.map((i, index) => select("stat" + index, i.name, option("", "Не назначено")
    + attributes.map(k => option(k, k.toUpperCase(), old[i.id] === k)).join(""))).join(""));
  if (!pick || !valid(ctx)) return;
  const data = {};
  for (const [j, i] of list.entries()) {
    const k = pick["stat" + j];
    if (actor.items.get(i.id) !== i || !boneImplant(i) || k && !attributes.includes(k)) return;
    data[i.id] = k;
  }
  if (attributes.some(k => Object.values(data).filter(x => x === k).length > 5)) return warn("Не больше пяти на характеристику.");
  await item.setFlag(NS, "xenosBody", data);
}
export function boneYield(actor, successes) {
  return Number(successes) * (xenoOwned(actor, "bone").length ? 300 : 150) * (xenoOwned(actor, "song").length ? 2 : 1);
}
async function bone(ctx) {
  const { actor } = ctx;
  const pick = await choose("Призыв психокости", "Добавить материал", number("successes", "Успехи", 1, 1, 999));
  if (!pick || !valid(ctx) || !whole(pick.successes, 1, 999)) return;
  const grams = boneYield(actor, +pick.successes);
  const old = actor.items.find(i => i.type === "gear" && xenoFlag(i, "xenosBone"));
  if (old) await old.update({ "system.weight": Math.round(old.system.weight * 1000 + grams) / 1000 });
  else await actor.createEmbeddedDocuments("Item", [{ type: "gear", name: "Психокость", system: { quantity: 1, weight: grams / 1000 }, flags: { [NS]: { xenosBone: true } } }]);
  await post(ctx, ["Получено " + grams + " г психокости."]);
}
async function focus(ctx) {
  const { addPsyFocus } = await import("../constants/psyker.mjs");
  const keys = ctx.key === "cryo" ? ["cryomancy"] : ["divination", "telekinesis", "phantasmagoria"];
  let list = ctx.actor.system.psyker.focuses || [];
  for (const key of keys) list = addPsyFocus(list, { key }).list;
  await ctx.actor.update({ "system.psyker.focuses": list });
}
async function grant(ctx) {
  const { actor, key } = ctx;
  const list = [], patch = {};
  if (key === "wrath" || key === "science") {
    const wrath = key === "wrath";
    const name = wrath ? "Ненависть" : "Перфекционизм";
    const severity = wrath ? 3 : -2;
    const old = actor.items.find(i => i.type === "mentalDisorder" && i.name.includes(name));
    if (old) {
      if (old.system.severity < severity) await old.update({ "system.severity": severity });
    } else list.push({ name, type: "mentalDisorder", system: { severity, notes: "Неизлечимое" } });
    if (wrath) patch["system.conditions.frenzied"] = true;
  }
  if (key === "exalted") list.push({ type: "trait", name: "Multiple Arms (+2) / Дополнительные руки Тьмы", system: { rating: 2 } });
  if (key === "metal") list.push({ type: "trait", name: "Mechanicum Implants / Импланты Механикум" });
  if (key === "agent") {
    for (const name of ["Weapon Training", "Melee Training"]) list.push({ type: "talent", name, system: { specialization: "All" } });
    const lore = actor.system.groupSkills.scholasticLore || [];
    const known = lore.some(s => /тактик|tactic/i.test(s.name));
    if (!known) patch["system.groupSkills.scholasticLore"] = [...lore, { name: "Тактика", rank: "knows", char: "int", cost: 0 }];
  }
  const fresh = list.filter(d => !actor.items.some(i => i.type === d.type && i.name.split(" / ")[0] === d.name.split(" / ")[0]
    && (!d.system?.specialization || i.system.specialization === d.system.specialization)));
  if (fresh.length) await actor.createEmbeddedDocuments("Item", fresh);
  if (Object.keys(patch).length) await actor.update(patch);
}
const isSplinter = i => i.type === "weapon" && (i.system?.weaponType === "splinter" || /осколочн|splinter/i.test(i.name));
export const canDip = i => i.type === "drug" && i.system?.drugCategory === "poison" && i.system.quantity >= 150
  && [...(i.system.poisonVector || []), i.system.deliveryMethod].some(k => ["wound","contact","injection"].includes(k));
async function modify(ctx) {
  const { actor, key } = ctx;
  const shard = key === "shard", runes = key === "runes";
  const list = xenosItems(actor).filter(i => shard ? isSplinter(i) : runes ? ["gear","weapon","armor"].includes(i.type) : i.type === "armor" && !/терминатор|экзоскелет|terminator|exosuit/i.test(i.name));
  if (!list.length) return warn("Нет подходящего снаряжения.");
  const poisons = xenosItems(actor).filter(canDip);
  const pick = await choose(ctx.item.name, "Применить", select("gear", "Снаряжение", list.map(i => option(i.id, i.name)).join(""))
    + (shard ? select("poison", "Яд · 150 доз", option("", "Снять обработанную обойму") + poisons.map(i => option(i.id, i.name)).join("")) : "")
    + (runes ? check("release", "Извлечь из тени · очистка 5 минут") : check("confirm", shard ? "Заменить обойму" : "Убрать предел A у доспеха Астартес")));
  if (!pick || !valid(ctx)) return;
  const i = actor.items.get(pick.gear);
  if (!list.includes(i)) return;
  if (shard) {
    if (!pick.confirm) return;
    if (!pick.poison) return i.unsetFlag(NS, "xenosShard");
    const poison = actor.items.get(pick.poison);
    if (!poisons.includes(poison) || !canDip(poison)) return;
    await actor.updateEmbeddedDocuments("Item", [
      { _id: poison.id, "system.quantity": poison.system.quantity - 150 },
      { _id: i.id, ["flags." + NS + ".xenosShard"]: { poison: poison.name } }
    ]);
  } else if (runes) {
    if (pick.release && !xenoFlag(i, "xenosRunes")) return warn("Сначала нанесите руны.");
    const q = ["poor","common","good","best","artisan"];
    const update = { ["flags." + NS + ".xenosRunes"]: { until: pick.release ? game.time.worldTime + 300 : 0 } };
    if (!xenoFlag(i, "xenosRunes") && i.type === "weapon" && i.system.weaponClass !== "melee" && q.includes(i.system.quality)) {
      update["system.quality"] = q[Math.max(0, q.indexOf(i.system.quality) - 1)];
    }
    await i.update(update);
  } else if (pick.confirm) await i.update({ "system.maxAgility": 100 });
}
async function faces(ctx) {
  const { actor, item, key } = ctx, face = key === "copyFace";
  const target = xenosTarget();
  const old = xenoFlag(xenoOwned(actor, "copyFace")[0], "xenosFaces") || [];
  if (!target || target === actor || target.type !== "character") return warn("Выберите одного персонажа.");
  if (face) {
    if (!target.system.conditions?.helpless) return warn("Цель должна быть беспомощна.");
    const types = ["Отпечатки","Движения","Детали тела","Голос","Объём","Снаряжение"];
    const pick = await choose(item.name, "Скопировать", select("part", "Данные", types.map((s, i) => option(i, s + " · " + (i < 4 ? 5 : i === 4 ? 10 : 15) + " мин")).join("")));
    if (!pick || !valid(ctx) || xenosTarget() !== target || !target.system.conditions.helpless || !whole(pick.part,0,5)) return;
    if (old.some(i => i.uuid === target.uuid && i.part === types[pick.part])) return;
    await item.setFlag(NS, "xenosFaces", [...old, { uuid: target.uuid, name: target.name, part: types[pick.part] }]);
  } else {
    const fields = xenosItems(target).filter(i => /holo|голо/i.test(i.name) && i.system.availability >= 2);
    if (!fields.length || !old.length || !target.isOwner) return warn("Требуются сохранённые данные и доступ к голо-полю R2+ цели.");
    const pick = await choose(item.name, "Загрузить", select("holo", "Поле цели", fields.map(i => option(i.id, i.name)).join(""))
      + old.map((i,j) => "<p>" + check("part"+j, i.name + " · " + i.part) + "</p>").join(""));
    if (!pick || !valid(ctx) || xenosTarget() !== target || !target.isOwner || !fields.includes(target.items.get(pick.holo))) return;
    await target.items.get(pick.holo).setFlag(NS, "xenosFaces", old.filter((_, j) => pick["part"+j]));
  }
}
async function web(ctx) {
  const { actor, item } = ctx;
  const active = xenoFlag(item, "xenosWeb");
  const w = active ? actor.items.get(active.id) : actor.items.find(i => i.type === "weapon" && /поцелуй арлекина|harlequin.s kiss/i.test(i.name));
  if (!w) return warn("Требуется Поцелуй Арлекина.");
  if (active) {
    if (w.system.magazineCur === 0 && active.ammo) await w.update({ "system.magazineCur": active.ammo });
    return item.unsetFlag(NS,"xenosWeb");
  }
  const pick = await choose(item.name, "Расставить", check("fast","10 минут за очко Судьбы вместо часа") + check("safe","Оставлять цели в живых"));
  if (!pick || !valid(ctx) || actor.items.get(w.id) !== w) return;
  if (pick.fast && actor.system.fate.value < 1) return warn("Не хватает Судьбы.");
  const ammo = w.system.magazineCur || 0;
  if (!ammo && w.system.magazineMax) return warn("Оружие пусто.");
  await actor.updateEmbeddedDocuments("Item", [{ _id:w.id, "system.magazineCur":0 },
    { _id:item.id, ["flags." + NS + ".xenosWeb"]:{ id:w.id, ammo, safe:!!pick.safe } }]);
  if (pick.fast) await actor.update({ "system.fate.value":actor.system.fate.value-1 });
}

export function workshopTools(actor, item, key, button) {
  if (Object.hasOwn(beasts,key)) {
    button("beast","Получить зверя",beast);
    return beasts[key][1] + " миньон · R" + beasts[key][0] + " / R" + (beasts[key][0]+1);
  }
  if (["science","wrath","agent","metal","exalted"].includes(key)) {
    button("grant",key === "wrath" ? "Начать бой в Ярости" : "Применить черту",grant);
    return "Повторная выдача не создаёт дубликатов.";
  }
  if (["shard","runes","alpha"].includes(key)) {
    button("gear","Обработать снаряжение",modify);
    return key === "shard" ? "Кристалл на одну обойму · списание 150 доз яда." : "Выбор предмета из инвентаря.";
  }
  if (["cryo","shadow"].includes(key)) {
    button("focus","Открыть фокусы",focus);
    return key === "cryo" ? "Криомантия." : "Прорицание, Телекинез, Фантасмагория.";
  }
  if (key === "body") {
    button("body","Распределить бонусы",body);
    return "Установлено из психокости " + xenosItems(actor).filter(boneImplant).length + " · до +5 на характеристику.";
  }
  if (key === "bone" || key === "song") {
    button("bone","Призвать психокость",bone);
    return boneYield(actor, 1) + " г за успех.";
  }
  if (key === "lie" || key === "copyFace") {
    button("face",key === "lie" ? "Загрузить данные" : "Скопировать данные",faces);
    return "Скопировано признаков " + (xenoFlag(xenoOwned(actor,"copyFace")[0],"xenosFaces")?.length || 0);
  }
  if (key === "webRole") {
    const active = xenoFlag(item,"xenosWeb");
    button("webRole",active ? "Вернуть моносеть" : "Расставить паутину",web);
    return active ? "Blast (10) · " + (active.safe ? "несмертельная" : "смертельная") : "1 час или 10 минут за очко Судьбы.";
  }
}
