import test from "node:test";
import assert from "node:assert/strict";

import { inDocumentTurn, inOwnerTurn } from "../module/helpers/document-turn.mjs";
import { xpCost } from "../module/helpers/xp-cost.mjs";
import { calcEliteXpCost, countEscalatingElites } from "../module/helpers/elites.mjs";
import { generateBestiary, generateSquad, scaleBestiaryRecord } from "../module/apps/bestiary-engine.mjs";

test("Очередь переживает отмену операции и не блокирует другие документы", async () => {
  const a = {}, b = {}, events = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const first = inDocumentTurn(a, async () => {
    events.push("старт");
    await gate;
    throw Error("отмена");
  });
  const next = inOwnerTurn(a, "test", async () => { events.push("повтор"); });
  await inDocumentTurn(b, async () => { events.push("другой"); });
  assert.deepEqual(events, ["старт", "другой"]);
  release();
  await assert.rejects(first, /отмена/);
  await next;
  assert.deepEqual(events, ["старт", "другой", "повтор"]);
});

test("Отрицательная, дробная и бесконечная стоимость не создают свободный XP", () => {
  for (const raw of [-50, "-200", 4.5, "12 XP", Infinity, NaN, 1e30]) assert.equal(xpCost(raw), 0);
  assert.equal(xpCost(0), 0);
  assert.equal(xpCost("500"), 500);
});

test("Повторная цена учитывает предыдущие элиты и пропускает Сибарита", () => {
  const actor = { system: { eliteArchetypes: ["Первая", "Сибарит", "Вторая", "Третья"] } };
  const entry = { name: "Вторая", xpCost: 2000 };
  const slotIndex = countEscalatingElites(actor, { beforeName: entry.name });
  assert.equal(slotIndex, 1);
  assert.equal(countEscalatingElites(actor, { beforeName: "Первая" }), 0);
  assert.equal(countEscalatingElites(actor), 3);
  assert.equal(calcEliteXpCost(entry, actor, { slotIndex }), 4000);
  assert.equal(calcEliteXpCost(entry, actor, { slotIndex, burnFate: true }), 4000);
});

test("Кузница не повышает нулевую характеристику и не ослабляет заданные ограничения", t => {
  const saved = globalThis.foundry;
  globalThis.foundry = { utils: { deepClone: structuredClone } };
  t.after(() => { if (saved === undefined) delete globalThis.foundry; else globalThis.foundry = saved; });
  const source = {
    id: "demo", name: "Персонаж", forge: true, faction: "Империум", role: "Снайпер", subfaction: "Кадия", threat: 4,
    system: { characteristics: { wp: { base: 0 }, bs: { base: 40 } }, wounds: { max: 12 } }
  };
  const scaled = scaleBestiaryRecord(source, { threat: 6, variance: false, seed: "test" });
  assert.equal(scaled.system.characteristics.wp.base, 0);
  assert.equal(scaled.system.characteristics.bs.base, 46);
  assert.equal(source.system.characteristics.bs.base, 40);
  assert.deepEqual(generateBestiary([source], { role: "Санитар", seed: "test" }), []);
  assert.deepEqual(generateSquad([source], { origin: "Катачан", seed: "test" }), []);
  assert.deepEqual(generateSquad([source], { threat: 3, seed: "test" }), []);
  assert.equal(generateSquad([source], { threat: 4, count: 2, seed: "test" }).length, 2);
});
