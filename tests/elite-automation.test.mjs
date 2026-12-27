import { eliteItemTools } from "../module/elite/registry.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { ELITE_ARCHETYPES as entries } from "../module/constants/elite-archetypes.mjs";
import { calcEliteXpCost } from "../module/helpers/elites.mjs";
import { talentAttackContext, talentTestMods } from "../module/constants/talent-mechanics.mjs";
import { eliteRule, eliteTestMods } from "../module/constants/elite-mechanics.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { calcDetailedReactions } from "../module/automation/combat/reactions/capacity.mjs";
import { eliteTraitGrants } from "../module/sheets/character/elite-become.mjs";
import { eliteActions, elitePeriod, eliteSegments, eliteValues, executeEliteAction } from "../module/sheets/character/elite-rule-tools.mjs";
import { usageStamp } from "../module/sheets/character/elite-panel-controls.mjs";
import { elitePanelContext, restoreEliteTrait } from "../module/sheets/character/elite-panel.mjs";
import { RollMixin } from "../module/sheets/character/rolls.mjs";

const NS = "warhammer-dbc";
const find = name => entries.find(e => e.name === name);
const item = (name, type = "trait") => ({ name, type, system: {}, flags: {} });
function actor(...items) {
  const keys = "ws bs s t ag int per wp fel inf".split(" ");
  const system = {
    race: "human", size: 0, alignment: "loyalist", skills: {}, groupSkills: {},
    fatigue: { value: 0 }, wounds: { max: 12, value: 12 }, fate: { max: 3, value: 3 },
    psyker: { rating: 6 }, corruption: { value: 0 }, insanity: { value: 0 },
    characteristics: Object.fromEntries(keys.map(k => [k, { base: 30, improvement: 0, supernatural: 0 }]))
  };
  return { type: "character", isOwner: true, system, _source: { system: structuredClone(system) }, items };
}

test("Цена элитки зависит от происхождения и Путей до умножения за слот", () => {
  const cost = (name, opts, extra = {}) => calcEliteXpCost(find(name), { system: opts, items: [] }, { slotIndex: 0, ...extra });
  assert.equal(cost("Облитератор", { race: "human" }), 5500);
  assert.equal(cost("Облитератор", { race: "astartes" }), 4500);
  assert.equal(cost("Барон Корсаров", { archetype: "Аэтх-Лира (Принц)" }), 2500);
  assert.equal(cost("Кузнец Ваула", { archetype: "aelEshairr" }), 2500);
  const ranger = { archetype: "aelEshairr", paths: { a: { key: "outcast", grade: "next" } } };
  assert.equal(cost("Следопыт", ranger, { centuries: 2, slotIndex: 1 }), 7000);
  assert.equal(cost("Следопыт", ranger, { centuries: 40 }), 1000);
  const paths = [{ key: "warlock", grade: "master" }, { key: "banshee", grade: "lost" },
    { key: "banshee", grade: "novice" }, { key: "eagle", grade: "master" }, { key: "unknown", grade: "lost" }];
  assert.equal(cost("Высший Варлок", { paths, archetypeKey: "aelEsdainn" }), 500);
  assert.equal(cost("Путь Лидера (Аутарх)", { paths }), 4500);
  for (const [name, key, archetype] of [["Высший Провидец", "farseer", "aelIdainn"],
    ["Высший Духовидец", "spiritseer", "aelTainn"], ["Провидец Кости", "bonesinger", "Веаваратх (Певец Кости)"]]) {
    assert.equal(cost(name, { paths: [{ key, grade: "master" }], archetype }), 3000);
  }
});

test("Актуальная выдача ровно по списку при старых и неполных папках, без мутации исходника", () => {
  for (const e of entries) {
    const folder = { name: e.name, folder: { name: "Элитные архетипы" } };
    const first = e.traits[0][0];
    const packed = { name: first, type: "trait", folder, toObject: () => ({ _id: "pack", img: "x", system: { benefit: "Архив" } }) };
    const data = eliteTraitGrants(e, [packed, { ...packed, name: "Посторонняя запись" }]);
    assert.deepEqual(data.map(x => [x.name, x.system.benefit]), e.traits, e.name);
    assert.ok(data.every(x => x.type === "trait" && x.flags[NS].eliteGrant === e.name && !x._id));
    assert.equal(data[0].img, "x");
  }
});

test("Бонусы не растут при повторном расчёте и снимаются вместе с чертой", () => {
  const a = actor(item("Порванные Цепи"), item("Порванные Цепи"), item("The Blade of Asuryan"),
    item("Ритм Души"), item("Неизбежное Событие"), item("Сеть Контрактов", "talent"), item("Громыхающий Гигант"));
  for (let i = 0; i < 2; i++) {
    prepareCharacterData(a);
    assert.equal(a.system.psyker.rating, 13);
    assert.equal(a.system.psyker.currentRating, 13);
    assert.equal(a.system.characteristics.wp.bonus, 5);
    assert.equal(a.system.characteristics.inf.total, 30);
    assert.equal(a.system.wounds.max, 22);
    assert.equal(a.system.movement.run, 0);
    assert.equal(a._source.system.psyker.rating, 6);
  }
  a.items = [];
  prepareCharacterData(a);
  assert.equal(a.system.psyker.rating, 6);
  assert.equal(a.system.wounds.max, 12);
  assert.equal(a.system.characteristics.inf.total, 30);
});

test("Движение Ведьмы, ограничения Облитератора и дополнительная реакция Клинка", () => {
  const a = actor(item("Разящее Представление"));
  prepareCharacterData(a);
  assert.deepEqual([a.system.movement.move, a.system.movement.charge, a.system.movement.run], [9, 18, 36]);
  a.items.push(item("Тело Из Плотеметалла"));
  prepareCharacterData(a);
  assert.deepEqual([a.system.movement.charge, a.system.movement.run, a.system.wounds.max], [9, 0, 22]);
  const guard = actor(item("The Guard Blade"));
  assert.equal(calcDetailedReactions(guard).parryOnly, 1);
  assert.equal(calcDetailedReactions(guard).dodgeOnly, 0);
  assert.ok(talentTestMods(guard, { skillKey: "parry", charKey: "ws" }).some(t => t.mod === 10 && t.auto));
});

test("Правила проверяются по типу предмета, ветке навыка, выбранной характеристике и оружию", () => {
  const a = actor(item("Маска Тени"), item("Сокрушающий Таран"), item("Blood Dancer", "talent"));
  assert.equal(eliteRule("trait", "Blood Dancer"), null);
  assert.equal(eliteRule("trait", "Маска Тени / Другое"), null);
  assert.deepEqual(eliteTestMods(a, { skillKey: "navigation", spec: "Stellar" }), []);
  assert.equal(eliteTestMods(a, { skillKey: "navigation", spec: "Surface" })[0].auto, false);
  assert.equal(eliteTestMods(a, { skillKey: "athletics", charKey: "s" })[0].mod, 10);
  assert.deepEqual(eliteTestMods(a, { skillKey: "athletics", charKey: "ag" }), []);
  const attack = isMelee => talentAttackContext(a, {}, { isMelee }).hit.filter(r => r.key.startsWith("elite-"));
  assert.deepEqual(attack(true), [], "Кровавый Танцор даёт Power Field без прежних +20");
  assert.equal(attack(false).length, 0);
  const sheet = Object.assign(new RollMixin(), { actor: actor(item("Пастырь Пограничья")) });
  assert.equal(sheet._autoTalentSummary({ skillKey: "survival", charKey: "per" }).mod, 10);
  assert.equal(sheet._autoTalentSummary({ charKey: "t" }).mod, 0);
});

import { buildAttackProfile } from "../module/combat/attack/profile.mjs";
import { jamThreshold } from "../module/combat/weapon-properties.mjs";
import { bloodGain, bloodTurn, bloodPenalty } from "../module/helpers/elite-blood.mjs";

test("Рукопашная комбинация Свежевателя и Ученика не меняет оружие", () => {
  const a = actor(item("Flayer", "talent"), item("Ученик Яэлиндры", "talent"));
  const blade = { type: "weapon", name: "Клинок", system: { weaponClass: "melee", weaponProps: [
    { key: "felling", rating: 1 }, { key: "extreme", rating: 8 }, { key: "toxic", rating: 2 }
  ] } };
  const src = structuredClone(blade);
  for (let i = 0; i < 2; i++) {
    const { wp, wProps } = buildAttackProfile(a, blade, "standard");
    assert.equal(wp.extremeThreshold, 7);
    assert.equal(wp.fellingRating, 4);
    assert.equal(wProps.find(x => x.key === "toxic").rating, 3);
    assert.deepEqual(src, blade);
  }
  blade.system.weaponClass = "basic";
  assert.equal(buildAttackProfile(a, blade, "single").wp.fellingRating, 2);
});

test("Принц Кхейна, рукопашная атака, уровни крови и отсутствие штрафа", () => {
  const a = actor(item("Кровавые Руки"), item("Лавовая Оболочка", "talent"));
  a.system.conditions = { haemorrhagingLevel: 7 };
  prepareCharacterData(a);
  const blade = { name: "Кулак", type: "weapon", system: { weaponClass: "melee", unarmed: true } };
  const { tfx, wp, wProps } = buildAttackProfile(a, blade, "standard");
  assert.equal(tfx.dmg, 2);
  assert.equal(tfx.pen, 2);
  assert.ok(wp.powerField && wp.eldarRazorSharp && wp.reinforced);
  assert.ok(wProps.some(p => p.key === "flame"));
  assert.equal(bloodTurn(a.system, 8), 8);
  assert.equal(bloodTurn(a.system, 9), 6);
  assert.equal(bloodGain(a.system, 14, 3), 15);
  assert.equal(bloodPenalty(a.system), 0);
  a.system.conditions.haemorrhagingLevel = 0;
  assert.equal(bloodTurn(a.system, 10), 1);
  a.items = [];
  prepareCharacterData(a);
  assert.equal(bloodGain(a.system, 2, 1), 3);
  assert.equal(bloodPenalty({ conditions: { haemorrhagingLevel: 2 } }), -10);
});

test("Живой Арсенал, Ручной Фокус и Наёмник Дела работают в профиле атаки", () => {
  const a = actor(item("Живой Арсенал"), item("Hand Trick", "talent"), item("Наёмник Дела"));
  const gun = { type: "weapon", name: "Creidann", system: { weaponClass: "basic", weaponProps: [{key: "overheats"}] } };
  const { wp } = buildAttackProfile(a, gun, "single");
  assert.equal(wp.independent, true);
  assert.equal(jamThreshold(wp), null);
  assert.equal(talentAttackContext(a, gun).jointAimMod, 20);
  gun.name = "Лазган";
  assert.equal(buildAttackProfile(a, gun, "single").wp.independent, false);
});

test("Панель различает действия персонажа, проверку жертвы, кубики и сложную формулу", () => {
  const actions = eliteActions("Он проходит тест Command(Inf)−30 и тест I+10. Цель проходит тест T−10. 2d10+3 и 2d10+3, 1d10+W.b, 70d10.");
  assert.deepEqual(actions.map(x => x.key), ["2d10+3", "command-inf--30", "-int-10"]);
  assert.deepEqual(eliteActions("тест W−10−5×бPR и тест T−10×урон"), []);
  assert.equal(elitePeriod("3 раза за Раунд"), null);
  assert.equal(elitePeriod("Раз за бой. Раз в Ход"), null);
  assert.equal(elitePeriod("До I.b раз в Раунд"), null);
  assert.equal(elitePeriod("1 раз за бой"), "Бой");
  assert.equal(eliteValues("S.b + S.b", { characteristics: { s: { bonus: 7 } } })[0].value, "S.b = 7");
  assert.equal(eliteSegments("**Сила**")[0].bold, true);
});

test("Кнопки передают исходное значение навыка и сложность, перепроверяют доступ и период", async t => {
  const game = globalThis.game;
  t.after(() => { globalThis.game = game; });
  globalThis.game = { combat: { id: "c", round: 1, turn: 1 } };
  const a = actor();
  const doc = { ...item("Проверка"), id: "i", system: { benefit: "Раз в Раунд пройти тест Command(Inf)−30." },
    async setFlag(ns,k,v) { this.flags[ns] = { [k]: v }; }, async unsetFlag(ns,k) { delete this.flags[ns][k]; } };
  a.items.get = () => doc;
  a.system.skills.command = { total: 45 };
  a.system.characteristics.fel.total = 35;
  a.system.characteristics.inf.total = 60;
  const row = { itemId: "i" };
  const calls = [];
  const sheet = { actor: a, isEditable: true, _rollSkill(...args) { calls.push(args); } };
  await executeEliteAction(sheet, row, "command-inf--30");
  assert.deepEqual(calls, [["Командование", 70, "inf", { preset: -30 }]]);
  const stamp = usageStamp("Раунд");
  await executeEliteAction(sheet, row, "mark", stamp);
  assert.equal(doc.flags[NS].eliteUsage, stamp);
  globalThis.game.combat.turn++;
  assert.equal(usageStamp("Раунд"), stamp);
  globalThis.game.combat.round++;
  assert.notEqual(usageStamp("Раунд"), stamp);
  await executeEliteAction(sheet, row, "mark", stamp);
  assert.equal(doc.flags[NS].eliteUsage, stamp);
  a.isOwner = false;
  await executeEliteAction(sheet, row, "command-inf--30");
  assert.equal(calls.length, 1);
});

test("Восстановление черты разрешено ГМу только для своей элитки без дублирования", async t => {
  const game = globalThis.game;
  t.after(() => { globalThis.game = game; });
  globalThis.game = { user: { isGM: false } };
  const a = actor();
  a.system.eliteArchetypes = ["Ведьма"];
  a.createEmbeddedDocuments = async (_, docs) => a.items.push(...docs);
  const sheet = { actor: a, isEditable: true };
  const key = (await elitePanelContext(sheet)).cards[0].traits[0].key;
  const grant = () => restoreEliteTrait(sheet, "Ведьма", key);
  await grant();
  assert.equal(a.items.length, 0);
  globalThis.game.user.isGM = true;
  await Promise.all([grant(), grant()]);
  await grant();
  assert.equal(a.items.length, 1);
  assert.equal(a.items[0].flags[NS].eliteGrant, "Ведьма");
});

test("Комплект Варп-Кузнеца сохраняет существующие импланты и повторно их не выдаёт", async t => {
  const { grantMechanicusImplants } = await import("../module/sheets/character/grant-lists.mjs");
  const { MECHANICUS_IMPLANTS } = await import("../module/constants/implants.mjs");
  const old = globalThis.foundry;
  t.after(() => { globalThis.foundry = old; });
  globalThis.foundry = { utils: { deepClone: structuredClone } };
  const existing = structuredClone(MECHANICUS_IMPLANTS[0]);
  const a = actor(existing);
  a.createEmbeddedDocuments = async (_, data) => a.items.push(...data);
  assert.equal(await grantMechanicusImplants(a, "Варп-Кузнец"), 6);
  assert.equal(await grantMechanicusImplants(a, "Варп-Кузнец"), 0);
  assert.deepEqual(existing, MECHANICUS_IMPLANTS[0]);
  assert.ok(a.items.slice(1).every(i => i.flags[NS].eliteGrant === "Варп-Кузнец" && i.flags[NS].installed));
});

test("Все карточки достижимы, элементы управления привязаны к документу", async t => {
  const old = globalThis.game;
  t.after(() => { globalThis.game = old; });
  globalThis.game = { user: { isGM: true } };
  let traits = 0, talents = 0, typed = 0;
  for (const e of entries) {
    const a = actor(...eliteTraitGrants(e));
    a.system.eliteArchetypes = [e.name];
    const sheet = { actor: a, isEditable: true };
    const catalog = (await elitePanelContext(sheet)).cards[0];
    const dev = catalog.talents.filter(t => !t.start);
    for (const talent of dev) {
      assert.equal(talent.actions.length, 0);
      a.items.push({ type: "talent", name: talent.name, system: { benefit: talent.text } });
    }
    a.items.forEach((v,i) => { v.id = "i" + i; });
    const card = (await elitePanelContext(sheet)).cards[0];
    traits += card.traits.length;
    talents += dev.length;
    const all = [...card.traits, ...card.talents.filter(t => !t.start)];
    for (const row of all) {
      assert.ok(row.itemId, row.name);
      const doc = a.items.find(i => i.id === row.itemId);
      assert.ok(row.segments.length);
      const expected = [...eliteItemTools(a, doc, true).actions, ...eliteActions(doc.system.benefit, a.system)];
      assert.deepEqual(row.actions.map(b => b.key), expected.map(b => b.key), doc.name);
      assert.equal(new Set(row.actions.map(b => b.key)).size, row.actions.length, doc.name);
      assert.deepEqual( eliteItemTools(a, doc, false).actions, [], doc.name);
      if (eliteRule(doc.type, row.name)) {
        typed++;
        assert.ok(row.summary.length, row.name);
      }
    }
  }
  assert.deepEqual([traits, talents, typed], [491, 1105, 80]);
});

test("Ранги считают повторную цену, сохраняют три покупки и блокируют четвёртую", async t => {
  const { addEliteTalent } = await import("../module/sheets/character/elite-panel.mjs");
  const { sigilliteRuneCalculatorRanks } = await import("../module/loyalists/engine.mjs");
  const old = { game: globalThis.game, ui: globalThis.ui };
  t.after(() => Object.assign(globalThis, old));
  globalThis.game = { user: { isGM: true } };
  globalThis.ui = { notifications: { info() {}, warn() {} } };
  for (const [name, key, limit] of [["Последователь Ордена Сигиллитов", "rune calculator", 3],
    ["Ночной Демон", "the cold of darkness", 4], ["Тенеткач", "eternal darkness", 2],
    ["Высший Провидец", "the skill of the weaver", 3]]) {
    const a = actor();
    a.system.eliteArchetypes = [name];
    a.createEmbeddedDocuments = async (_, docs) => {
      for (const d of docs) a.items.push({ ...d, id: "i" + a.items.length });
      return docs;
    };
    const sheet = { actor: a, isEditable: true };
    const row = async () => (await elitePanelContext(sheet)).cards[0].talents.find(r => r.key === key);
    const first = await row();
    for (let i = 0; i < limit; i++) {
      const current = await row();
      assert.equal(current.rank.owned, i);
      assert.equal(current.buy, true);
      if (name === "Высший Провидец") assert.equal(current.price, first.price + 200 * i);
      await addEliteTalent(sheet, name, key, "grant");
    }
    await addEliteTalent(sheet, name, key, "grant");
    assert.equal(a.items.length, limit);
    assert.equal((await row()).buy, false);
    if (name === "Ночной Демон") assert.deepEqual(a.items.map(i => i.system.tier), [1, 2, 2, 2]);
    if (name === "Последователь Ордена Сигиллитов") assert.equal(sigilliteRuneCalculatorRanks(a), 3);
  }
});

test("Укротитель увеличивает лимит зверей и подавляет только Bestial", async () => {
  const { evaluateExoditeBeastMinions, getEffectiveMinionTraits } = await import("../module/automation/apps/minions/rules.mjs");
  const a = actor(item("Мастер Зверей"));
  a.system.characteristics.per.bonus = 5;
  const info = evaluateExoditeBeastMinions(a, []);
  assert.equal(info.maxTrainableBeasts, 15);
  assert.equal(info.maxBeastSlots, 5);
  const animal = actor(item("Bestial"), item("Stampede"));
  animal.system.isBeast = true;
  assert.deepEqual(getEffectiveMinionTraits(a,animal).suppressed.map(t => t.name), ["Bestial"]);
});
