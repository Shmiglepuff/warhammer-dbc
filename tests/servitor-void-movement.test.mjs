import { test } from "node:test";
import assert from "node:assert/strict";
import { prepareEncumbranceAndMovement } from "../module/data/derived/character/encumbrance-movement.mjs";
import { voidCharacters } from "../module/seed/libraries/void-beasts.mjs";

function effect(type, key) {
  const item = voidCharacters().flatMap(c => c.items).find(i => i.type === type && i.system.effects?.[key]);
  assert.ok(item, key);
  return item;
}

function prepare(servitor, items, conditions = {}) {
  const system = { conditions, encumbrance: {}, movement: {} };
  const actor = { type: "character", system, items, flags: { "warhammer-dbc": { servitor } } };
  prepareEncumbranceAndMovement({
    actor, system, items,
    buckets: { trait: items.filter(i => i.type === "trait"), talent: items.filter(i => i.type === "talent"), mutation: [], implant: [] },
    chars: { ag: { bonus: 3 }, s: { bonus: 4 } }, tb: 4, armorCarrySBonus: 0,
    armorNoMove: false, armorNoRun: false, armorModFlyer: 0, traitSizeMod: 0, traitSizeCategory: null,
    traitSpeedMod: 0, itemFlyerRating: 0, psyFlyerRating: 0, hrAstartes: {}
  });
  return system;
}

test("Неподвижность отменяет заданную скорость сервитора, сохраняя грузоподъёмность и запрет бега", () => {
  const stationary = effect("trait", "stationary");
  const servo = { setSpeed: 4, noRun: true, addLiftBonus: 1, addPushBonus: 2 };
  const free = prepare(servo, []);
  const locked = prepare(servo, [stationary]);
  const values = s => ["spd", "halfMove", "move", "charge", "run"].map(k => s.movement[k]);
  assert.deepEqual(values(free), [4, 4, 8, 12, 0]);
  assert.deepEqual(values(locked), [0, 0, 0, 0, 0]);
  assert.equal(locked.encumbrance.lift, 134);
  assert.equal(locked.encumbrance.push, free.encumbrance.push);
  assert.equal(locked.armorNoRun, true);
});

test("Натиск Эбенового призрака учитывает скорость шасси и недоступен лёжа", () => {
  const speed = effect("talent", "chargeAtRunSpeed");
  const servo = { setSpeed: 2, addLiftBonus: 1 };
  const base = prepare(servo, []);
  const fast = prepare(servo, [speed]);
  assert.equal(base.movement.charge, 6);
  assert.equal(fast.movement.charge, 12);
  assert.equal(fast.movement.run, 12);
  assert.equal(fast.encumbrance.lift, base.encumbrance.lift);
  assert.equal(prepare(servo, [speed], { prone: true }).movement.charge, 0);
  assert.equal(prepare(servo, [speed, effect("trait", "stationary")]).movement.charge, 0);
});
