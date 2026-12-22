import test from "node:test";
import assert from "node:assert/strict";
import {
  parseEliteBaseXp,
  actorEliteEntries,
  actorEliteList,
  hasElite,
  eliteMultiplier,
  calcEliteXpCost,
  formatEliteSummary
} from "../module/helpers/elites.mjs";
import { isHaemonculus } from "../module/constants/haemonculus.mjs";

test("parseEliteBaseXp корректно парсит цену XP с пробелами", () => {
  assert.equal(parseEliteBaseXp({ req: "WS 45+, 2 500 XP" }), 2500);
  assert.equal(parseEliteBaseXp({ req: "1500xp" }), 1500);
  assert.equal(parseEliteBaseXp({ req: "по решению ГМ" }), 0);
});

test("actorEliteEntries поддерживает как system.eliteArchetypes[], так и legacy eliteArchetype", () => {
  const legacyActor = { system: { eliteArchetype: "Благословлённый", experience: { spentElite: 2000 } } };
  assert.deepEqual(actorEliteEntries(legacyActor), [{ name: "Благословлённый", xp: 2000, order: 0 }]);
  assert.deepEqual(actorEliteList(legacyActor), ["Благословлённый"]);

  const multiActor = {
    system: {
      eliteArchetype: "Атраментар",
      eliteArchetypes: [
        { name: "Атраментар", xp: 2000, order: 0 },
        { name: "Контекар", xp: 4000, order: 1 }
      ]
    }
  };
  assert.deepEqual(actorEliteList(multiActor), ["Атраментар", "Контекар"]);
  assert.equal(hasElite(multiActor, "Контекар"), true);
  assert.equal(hasElite(multiActor, /атрам/i), true);
  assert.equal(hasElite(multiActor, "Гемункул"), false);
});

test("calcEliteXpCost масштабирует цену как ×2^n, применяет Нумена и Обряд Возведения (без скидки Кустодиев)", () => {
  assert.equal(eliteMultiplier(0), 1);
  assert.equal(eliteMultiplier(1), 2);
  assert.equal(eliteMultiplier(2), 4);

  const actor = { system: { race: "human", archetype: "Отступник", eliteArchetypes: [] } };
  const entry = { name: "Тест", req: "2 000 XP", group: "Общие" };

  assert.equal(calcEliteXpCost(entry, actor, { slotIndex: 0 }), 2000);
  assert.equal(calcEliteXpCost(entry, actor, { slotIndex: 1 }), 4000);
  assert.equal(calcEliteXpCost(entry, actor, { slotIndex: 2 }), 8000);

  const numen = { system: { race: "human", archetype: "Нумен", eliteArchetypes: [] } };
  assert.equal(calcEliteXpCost(entry, numen, { slotIndex: 0 }), 1000);

  // Книга Трона Revised (стр. 17): Кустодии платят полную цену (без скидки −500 XP)
  const custodes = { system: { race: "custodes", archetype: "", eliteArchetypes: [] } };
  const custEntry = { name: "Щит-Капитан", req: "1 500 XP", group: "Кустодии" };
  assert.equal(calcEliteXpCost(custEntry, custodes, { slotIndex: 0 }), 1500);

  // Пол не ниже 0 для Нумена
  const cheapEntry = { name: "Дешёвый", req: "300 XP", group: "Общие" };
  assert.equal(calcEliteXpCost(cheapEntry, numen, { slotIndex: 0 }), 0);

  // Льгота Дознавателя действует при наличии таланта и пропускает только один слот.
  const interrogator = { system: { race: "human", archetype: "Аколит Инквизиции", eliteArchetypes: [{ name: "Дознаватель" }] } };
  const inqEntry = { name: "Инквизитор", req: "3 000 XP", group: "Инквизиция" };
  assert.equal(calcEliteXpCost(inqEntry, interrogator, { slotIndex: 1 }), 6000);
  interrogator.items = [{type:"talent", name:"Rite of Ascension / Обряд Восхождения"}];
  assert.equal(calcEliteXpCost(inqEntry, interrogator, { slotIndex: 1 }), 2500);
  interrogator.system.eliteArchetypes.unshift({ name: "Комиссар" });
  assert.equal(calcEliteXpCost(inqEntry, interrogator), 5000);
  interrogator.system.eliteArchetypes.push({ name: "Инквизитор" });
  assert.equal(calcEliteXpCost({name:"Акколит", req:"3000 XP"}, interrogator), 24000);
});

test("formatEliteSummary и isHaemonculus работают с несколькими элитными архетипами", () => {
  const actor = {
    system: {
      eliteArchetype: "",
      eliteArchetypes: [
        { name: "Архонт", xp: 2000, order: 0 },
        { name: "Гемункул", xp: 4000, order: 1 }
      ]
    }
  };
  assert.equal(formatEliteSummary(actor.system.eliteArchetypes), "Архонт, Гемункул");
  assert.equal(isHaemonculus(actor), true);
});
