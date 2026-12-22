import test from "node:test";
import assert from "node:assert/strict";
import { loyalRule, loyalRules } from "../module/elite/loyal-rules.mjs";
import { addPainForDamage, loyalTools, recordTactic, runLoyalAction } from "../module/elite/loyal.mjs";
import {
  applyLoyalCharacteristics, applyLoyalDerived, expiredTactic,
  loyalAttack, loyalAttackContext, loyalTestMods, loyalReactions
} from "../module/elite/loyal-passives.mjs";

const ns = "warhammer-dbc";
const actor = (...ids) => {
  const items = ids.map(id => {
    const { type, name } = loyalRules.get(id);
    return { type, name, id };
  });
  items.get = id => items.find(i => i.id === id);
  return {
    items, uid: "A", uuid: "Actor.A", isOwner: true,
    flags: { [ns]: { loyalTactics: {} } },
    system: {
      characteristics: { int: { bonus: 5 }, ag: { bonus: 4 }, wp: { bonus: 2 } },
      wounds: { max: 20, value: 10 }, fatigue: { value: 2 }
    }
  };
};
const flag = (a,id,choice) => { a.flags[ns].loyalTactics[id] = {choice}; };
const ctx = a => ({
  actor: a, system: a.system, buckets: { equippedArmor: [] },
  traitCharBonus: {}, traitCharValueBonus: {}, traitSpeedMod: 0, traitInitMod: 0
});
const hit = (a, toggles, name = "Топор Кастеляна", entries = [], rofMode = "charge") => {
  const fx = { notes: [], dmg: 0, pen: 0, deg: 0 };
  const attack = { isMelee: true, entries, fx, opts: { talentToggles: toggles.map(id => "loyal-" + id) }, rofMode };
  loyalAttack(a, { name, system: {} }, attack);
  return { entries, fx };
};

test("каждая кнопка привязана к предмету, переводы не дублируют бонусы", () => {
  for (const [id, def] of loyalRules) {
    const a = actor(id);
    const item = a.items[0];
    assert.equal(loyalRule(item), def, id);
    assert.equal(loyalRule({ ...item, type: "weapon" }), undefined);
    const read = loyalTools(a, item);
    const edit = loyalTools(a, item, {edit: true});
    assert.equal(read.actions.length, 0);
    assert.ok(read.summary.length || edit.actions.length, id);
    for (const [key, action] of Object.entries(def.actions || {})) {
      const row = edit.actions.find(r => r.key === "loyal:" + id + ":" + key);
      assert.ok(row?.hint && row?.label === action.label, id);
      flag(a, id, key);
      const c = ctx(a);
      applyLoyalCharacteristics(c);
      applyLoyalDerived(c);
      loyalTestMods(a, {skillKey: "parry"});
      hit(a, []);
    }
  }
  const a = actor("language", "language");
  assert.equal(loyalTestMods(a, { skillKey: "linguistics" }).length, 1);
  assert.equal(loyalTestMods(a, { skillKey: "trade", spec: "Лингвист" })[0].auto, true);
  assert.deepEqual(loyalTestMods(a, { skillKey: "trade", spec: "Armourer" }), []);
});
test("Жажда Искупления считает строгую половину, броню и суммирует внешнее усиление", () => {
  const a = actor("redemption");
  const c = ctx(a);
  applyLoyalCharacteristics(c);
  assert.equal(c.traitSpeedMod, 1);
  assert.deepEqual(c.traitCharBonus, {});
  a.system.wounds.value = 9;
  const injured = ctx(a);
  flag(a, "overdrive", "surge");
  applyLoyalCharacteristics(injured);
  assert.deepEqual(injured.traitCharBonus, {s: 3, t: 1});
  assert.equal(injured.traitSpeedMod, 3);
  assert.equal(loyalReactions(a).base, 1);
  const armored = ctx(a);
  armored.buckets.equippedArmor.push({system: {body: 3}});
  applyLoyalCharacteristics(armored);
  assert.deepEqual(armored.traitCharBonus, {s: 1});
  assert.equal(armored.traitSpeedMod, 2);
});
test("непоглощённый урон даёт один заряд независимо от тяжести. Обратная правка его не добавляет", () => {
  const a = actor("pain", "rev");
  const lost = {system: {wounds: {value: 4}}};
  addPainForDamage(a, lost, {});
  assert.equal(lost.flags, undefined);
  const opts = {whAblativeHandled: true};
  addPainForDamage(a, lost, opts);
  assert.equal(lost.flags[ns].loyalPain, 1);
  const gain = {system: {wounds: {value: 12}}};
  addPainForDamage(a, gain, opts);
  assert.equal(gain.flags, undefined);
  a.flags[ns].loyalPain = 5;
  addPainForDamage(a, lost, opts);
  assert.equal(lost.flags[ns].loyalPain, 5);
  const result = hit(a, [], "Эвисцератор", [{key:"imprecise"}]);
  assert.equal(result.fx.dmg, 5);
  assert.equal(result.entries.length, 0);
  assert.equal(hit(a, [], "Эвисцератор", [{key:"imprecise"}], "single").entries.length, 1);
});
test("Ката, Аллари и Обет меняют профиль только по применимым флажкам", () => {
  const a = actor("kata", "tyrants", "allarus", "stronghold", "price", "verdict");
  flag(a, "kata", "rendax");
  const result = hit(a, ["rendax", "tyrants", "allarus", "field", "oath", "verdict"], undefined, [{key:"felling",rating:1}]);
  const {fx,entries} = result;
  assert.equal(fx.pen, 4);
  assert.equal(fx.deg, 1);
  assert.equal(fx.dmg, 2);
  assert.equal(fx.shieldRatingPenalty, 15);
  assert.deepEqual(entries, [{key:"felling",rating:4},{key:"extreme",rating:9},{key:"sanctified"}]);
  const invalid = hit(actor("kata"), ["rendax","tyrants","allarus","verdict"]);
  assert.deepEqual(invalid.entries, []);
  assert.equal(invalid.fx.pen, 0);
});
test("тактические режимы заменяются без накопления и сохраняют запреты на движение", () => {
  const a = actor();
  flag(a, "cortex", "protector");
  flag(a, "orders", "move");
  const c = ctx(a);
  c.system.movement = { halfMove: 5, move: 10, charge: 0, run: 0 };
  applyLoyalCharacteristics(c);
  applyLoyalDerived(c);
  assert.equal(c.traitSpeedMod, 2);
  assert.deepEqual(c.system.movement, {halfMove:0, move:0, charge:0, run:0});
  flag(a, "cortex", "conqueror");
  const d = ctx(a);
  applyLoyalCharacteristics(d);
  applyLoyalDerived(d);
  assert.equal(d.system.movement.charge, 0);
  assert.equal(d.traitCharValueBonus.ws, 10);
  assert.equal(loyalTestMods(a, {skillKey: "dodge"})[0].mod, -10);
  assert.equal(hit(a, []).fx.dmg, 2);
  const ranged = {hit:[],toggles:[]};
  loyalAttackContext(a, {}, { isMelee: false }, ranged);
  assert.equal(ranged.hit[0].mod, -10);
});
test("эффекты истекают в разные моменты хода источника и цели", () => {
  const a = actor(), b = actor();
  b.uuid = "Actor.B";
  const combat = { id:"qa", started:true, round:2, turn:0, turns:[{id:"A",actor:a},{id:"B",actor:b}] };
  const entry = choice => recordTactic(a,b,choice,loyalRules.get("orders").actions[choice],combat);
  const fire = entry("fire"), move = entry("move");
  assert.equal(expiredTactic(fire,combat), false);
  assert.equal(expiredTactic(move,{ ...combat, turn:1 }), false);
  assert.equal(expiredTactic(fire,{ ...combat, round:3 }), true);
  assert.equal(expiredTactic(move,{ ...combat, round:3 }), true);
  assert.equal(expiredTactic(move,{ ...combat, round:3, id:"other" }), false);
});
test("чужой актор, устаревшая кнопка и удалённый талант не дают менять состояние", async () => {
  const a = actor("kata"), i = a.items[0];
  const edit = { actor: a, isEditable:true };
  a.update = () => assert.fail("неожиданное обновление");
  assert.equal(await runLoyalAction(edit, i, "loyal:orders:fire"), false);
  assert.equal(await runLoyalAction({...edit,isEditable:false},i, "loyal:kata:rendax"), false);
  a.isOwner = false;
  assert.equal(await runLoyalAction(edit, i, "loyal:kata:rendax"), false);
  a.isOwner = true;
  a.items.length = 0;
  assert.equal(await runLoyalAction(edit, i, "loyal:kata:rendax"), false);
});
