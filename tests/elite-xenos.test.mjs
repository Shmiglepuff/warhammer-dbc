import test from "node:test";
import assert from "node:assert/strict";
import { TALENT_LIBRARY } from "../module/constants/talents-library.mjs";
import { ELITE_ARCHETYPES } from "../module/constants/elite-archetypes.mjs";
import { eliteTalentRank } from "../module/constants/elite-mechanics.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { calcDetailedReactions } from "../module/automation/combat/reactions/capacity.mjs";
import { runXenosAction, xenosTools } from "../module/elite/xenos.mjs";
import { xenoOwned, xenosKey, xenosMinHits, huntState, huntProfile, oathCount, battleCount, xenosAttack } from "../module/elite/xenos-passives.mjs";
import { coldProfile, hydraPrice } from "../module/elite/xenos-actions.mjs";
import { artisanTable, adjustment, artisanCost, rowChoices } from "../module/elite/xenos-artisan.mjs";
import { powerWeapons, remainingRecharge, doomShield } from "../module/elite/xenos-powers.mjs";
import { progress } from "../module/elite/xenos-stage.mjs";
import { canBless, poisonBatch } from "../module/elite/xenos-poisons.mjs";
import { activeMasks, maskNames, xenosRangedStat, shaimeshBlessing, shaimeshWeapon } from "../module/elite/xenos-passives.mjs";

const NS = "warhammer-dbc";
const ab = (name, type = "talent", flags = {}) => ({ id: name, name, type, flags: { [NS]: flags }, system: {} });
const trait = name => ab(name, "trait");
const grant = (source, stat, value) => ({ ...ab("Unnatural " + stat, "trait", { eliteGrant: source }),
  system: { effects: { charBonusStat: stat, charBonusValue: value } } });
function actor(...items) {
  const system = {
    race: "human", alignment: "loyalist", size: 0, skills: {}, groupSkills: {}, fatigue: { value: 0 },
    wounds: { max: 20, value: 20 }, fate: { max: 3, value: 3 }, psyker: { rating: 0 },
    corruption: { value: 0 }, insanity: { value: 0 },
    characteristics: Object.fromEntries("ws bs s t ag int per wp fel inf".split(" ")
      .map(k => [k, { base: 50, improvement: 0, supernatural: 0 }]))
  };
  return { type: "character", system, items, isOwner: true, _source: { system: structuredClone(system) }, flags: {} };
}
const weapon = (name, id = "glove") => ({ name, id, type: "weapon", system: { equipped: true } });
function attack(a, item, isMelee, entries = []) {
  const fx = { notes: [], dmg: 0, pen: 0 };
  xenosAttack(a, item, { isMelee, entries, fx });
  return { fx, entries };
}

test("Ремесленные таблицы компендиума покрывают все 117 результатов, неполные записи отклоняются", () => {
  const docs = TALENT_LIBRARY.filter(i => ["armour", "catapult", "blade"].includes(xenosKey(i)));
  assert.equal(docs.length, 3);
  for (const doc of docs) {
    const rows = artisanTable(doc);
    assert.equal(rows.length, 13);
    for (let i = -6; i <= 110; i++) {
      const match = rowChoices(rows, i, 0);
      assert.equal(match.length, 1);
      assert.equal(match[0].value, i);
      assert.ok(match[0].effect.length);
    }
    assert.equal(rowChoices(rows, 1, 6)[0].from, -5);
    assert.equal(rowChoices(rows, 1, 7)[0].from, -6);
    assert.equal(rowChoices(rows, 100, 9).at(-1).to, 109);
    assert.equal(rowChoices(rows, 100, 10).at(-1).to, 110);
    assert.deepEqual(artisanTable({ ...doc, system: { benefit: doc.system.benefit.slice(0, 1300) } }), []);
  }
});

test("Банк, тип заготовки, редкость и ранги оптимизации применяются совместно", () => {
  const opt = ab("Оптимизация Процессов");
  const a = actor(trait("Мастер Ремесленник"), trait("Ремесленный Предмет"), opt, opt, opt);
  prepareCharacterData(a);
  const cost = (job, rarity = 1, quality = "common") => artisanCost(a, { bank: 10, job, rarity, quality });
  assert.equal(cost("ordinary").count, 5);
  assert.equal(cost("ordinary", 2, "good").count, 2);
  assert.equal(cost("ordinary", 3, "good").count, 1);
  assert.equal(cost("ordinary", 2, "poor"), null);
  assert.equal(cost("full").total, 350);
  assert.equal(cost("found").total, 190);
  assert.equal(cost("gear").total, 170);
  assert.equal(cost("other"), null);
  assert.deepEqual(eliteTalentRank(a, opt), { owned: 3, limit: 5, full: false, tier: 1, extraXp: 0 });
  assert.equal(adjustment(a), 2);
  a.items.push(ab("Яркая Вера"));
  assert.equal(adjustment(a), 5);
});

test("Посвящения при граничных значениях Unnatural W и при выравнивании I/W", () => {
  const doc = ab("Dedication / Посвящение");
  const a = actor(doc);
  for (const [wp, limit] of [[0, 1], [1, 2], [7, 2], [8, 3], [11, 3], [12, 4], [16, 5]]) {
    a.system.characteristics.wp.supernatural = wp;
    prepareCharacterData(a);
    assert.equal(eliteTalentRank(a, doc).limit, limit);
  }
  a.items.push(ab("Разум и Душа Горюющего"));
  a.system.characteristics.wp.supernatural = 2;
  a.system.characteristics.int.supernatural = 12;
  for (let i = 0; i < 2; i++) {
    prepareCharacterData(a);
    assert.equal(a.system.characteristics.wp.bonus, 17);
    assert.equal(eliteTalentRank(a, doc).limit, 4);
  }
});

test("Шипы привязаны к одной перчатке, снимаются без восстановления Ран", () => {
  const glove = weapon("Перчатка Гидры");
  const a = actor(ab("Hydrae"), glove);
  a.system.wounds.value = 17;
  a.flags[NS] = { xenosHydra: { itemId: "Hydrae", weaponId: glove.id, count: 3 } };
  prepareCharacterData(a);
  assert.deepEqual(a.system.wounds, { max: 17, value: 17 });
  assert.equal(calcDetailedReactions(a).parryOnly, 1);
  assert.equal(attack(a, glove, true).fx.pen, 3);
  assert.equal(attack(a, weapon("Перчатка Гидры", "alt"), true).fx.dmg, 0);
  assert.equal(hydraPrice(3, 5, true), 2);
  assert.equal(hydraPrice(3, 5, false), 5);
  assert.equal(hydraPrice(3, 1, true), 0);
  glove.system.equipped = false;
  assert.equal(calcDetailedReactions(a).parryOnly, 0);
  assert.equal(attack(a, glove, true).fx.pen, 0);
  a.items.shift();
  prepareCharacterData(a);
  assert.deepEqual(a.system.wounds, { max: 20, value: 17 });
});

test("Солитер и Суккуб используют итоговый бонус Ловкости", () => {
  const a = actor(trait("Последний Актёр"), trait("Невеста Смерти"));
  a.system.characteristics.ag.supernatural = 5;
  prepareCharacterData(a);
  assert.equal(calcDetailedReactions(a).base, 10);
  assert.equal(xenosMinHits(a, { isSwift: true }), 4);
  assert.equal(xenosMinHits(a, { isLightning: true }), 4);
  assert.equal(xenosMinHits(a, {}), 0);
});

test("Повышение Unnatural сохраняет независимые источники и не возвращает удалённые трейты", () => {
  const a = actor(ab("Юный Принц"), grant("Принц Кхейна", "s", 2), grant("Другой", "s", 3),
    grant("Принц Кхейна", "ws", 2), grant("Другой", "bs", 2), ab("Священный Молот"), grant("Кузнец Ваула", "int", 6));
  for (let n = 0; n < 2; n++) {
    prepareCharacterData(a);
    assert.equal(a.system.characteristics.ws.bonus, 9);
    assert.equal(a.system.characteristics.bs.bonus, 7);
    assert.equal(a.system.characteristics.s.bonus, 12);
    assert.equal(a.system.characteristics.int.bonus, 15);
    assert.equal(a.system.wounds.max, 37);
  }
  a.items.shift();
  prepareCharacterData(a);
  assert.equal(a.system.wounds.max, 20);
  assert.equal(a.system.characteristics.s.bonus, 10);
});

test("Священная Охота изменяет боевую копию, не дублирует свойства и взаимодействует с Огненными Ранами", () => {
  const a = actor(trait("Священная Охота"), ab("Огненные Раны"));
  prepareCharacterData(a);
  const { entries } = attack(a, weapon("Лук"), false, [{ key: "primitive" }, { key: "draw", rating: 3 }, { key: "veryReliable" }]);
  assert.deepEqual(entries.map(e => e.key), ["draw", "veryReliable", "razorSharp"]);
  assert.equal(entries[0].rating, 5);
  assert.equal(entries[0].rating2Text, "∞");
  const melee = attack(a, weapon("Топор"), true, [{ key: "primitive" }]);
  assert.deepEqual(melee.entries.map(e => e.key), ["flame", "reinforced", "eldarRazorSharp", "mighty"]);
  assert.equal(melee.entries[0].rating, "1d10+5");
  assert.deepEqual(attack(a, weapon("Меч"), true, [{ key: "flame", rating: "2d10" }]).entries, [{ key: "flame", rating: "2d10" }]);
});

test("Срок обликов, признание волка и усиление обликов", () => {
  const item = ab("Зверь Сотен Охот", "trait", { xenosForm: { form: "bear", until: 3600 } });
  assert.equal(huntState(item, 3599).form, "bear");
  assert.equal(huntState(item, 3600), null);
  assert.equal(huntProfile("wolf", false, false).fel, 2);
  assert.equal(huntProfile("wolf", false, true).fel, 6);
  assert.equal(huntProfile("wolf", true, true).fel, 8);
  assert.deepEqual(huntProfile("bear", true), { s: 6, t: 6, ap: 7 });
  assert.deepEqual(huntProfile("boar", true), { t: 7, ap: 9, regen: 4 });
  assert.equal(huntProfile("falcon", true).per, 6);
  assert.equal(huntProfile("snake", false).ap, 2);
  assert.equal(huntProfile("dragon", false).s, 3);
});

test("Ранги холода, одинаковые русские названия и условные бонусы Тьмы", () => {
  const a = actor(ab("Cold of Darkness / Холод Тьмы"), ab("The Cold of Darkness / Холод Тьмы"),
    ab("Тьма Дом Родной", "talent", { xenosDark: true }), ab("Любые Руки… Любые!", "talent", { xenosHands: { combat: "", count: 3 } }));
  assert.equal(xenoOwned(a, "cold").length, 1);
  assert.deepEqual(coldProfile(1), { rank: 0, radius: 6, mod: 10, fatigue: 2, damage: "1d5", noLastFatigue: true });
  assert.equal(coldProfile(2).damage, "1d5");
  assert.equal(coldProfile(3).damage, "2d5+3");
  assert.deepEqual(coldProfile(4), { rank: 3, radius: 15, mod: -20, fatigue: 2, damage: "2d5+3", noLastFatigue: true });
  assert.equal(battleCount(a.items.at(-1), { id: "another" }), 0);
  prepareCharacterData(a);
  assert.equal(a.system.characteristics.t.bonus, 12);
  assert.equal(a.system.characteristics.s.bonus, 12);
  assert.equal(a.system.daemonicTb, 3);
});

test("Не-владелец, устаревший предмет и чужое действие не изменяют персонажа", async () => {
  const doc = ab("Тьма Дом Родной");
  doc.setFlag = () => assert.fail("forbidden");
  const a = actor(doc);
  a.items.get = id => a.items.find(i => i.id === id);
  const sheet = { actor: a, isEditable: true };
  assert.equal(xenosTools(a, doc, { edit: false }).actions.length, 0);
  await runXenosAction(sheet, doc, "xenos:arm");
  await runXenosAction(sheet, { ...doc }, "xenos:dark");
  a.isOwner = false;
  await runXenosAction(sheet, doc, "xenos:dark");
  const names = ELITE_ARCHETYPES.flatMap(e => e.traits).map(([name]) => xenosKey(trait(name)));
  for (const key of ["bride", "last", "hunt", "beast", "master", "artisan"]) assert.ok(names.includes(key), key);
  assert.equal(oathCount([ab("Kurnathi"), ab("Курнати"), trait("The Fateful Oath")]), 1);
});

test("Двойные маски действуют на характеристики и итоговые навыки, пропадают при удалении таланта", () => {
  const mask = ab("Great Actor", "trait", { xenosMasks: { keys: ["asuryan", "morai"] } });
  const a = actor(mask, ab("Ardathair"), ab("Mask of Asuryan"), ab("Mask of Morai-Heg"), ab("Mask of Kurnous"));
  a.system.skills = { stealth: { rank: "trained" }, survival: { rank: "trained" } };
  prepareCharacterData(a);
  assert.equal(a.system.characteristics.wp.total, 57);
  assert.equal(a.system.characteristics.int.bonus, 7);
  const base = a.system.skills.stealth.total;
  mask.flags[NS].xenosMasks.keys = ["asuryan", "kurnous"];
  prepareCharacterData(a);
  assert.equal(a.system.characteristics.wp.total, 50);
  assert.equal(a.system.skills.stealth.total, base + 10);
  a.items.splice(1, 1);
  prepareCharacterData(a);
  assert.equal(a.system.skills.stealth.total, base);
  assert.deepEqual([...activeMasks(a)], ["asuryan"]);
  for (const key of Object.keys(maskNames)) assert.ok(TALENT_LIBRARY.some(i => xenosKey(i) === key), key);
});

test("Саэдат считает смены и чётные успехи, Ладья усиливает только рукопашные атаки", () => {
  const p = progress({ shifts: 3, explained: true, success: 12, bank: 12, first: 5, second: 6, deep: 15 });
  assert.deepEqual(p, { shifts: 3, hours: 32, progress: 12, bank: 12, cohesion: 11, ready: true, prepared: 7 });
  const a = actor(ab("Jack Of All Trades", "trait", { xenosRole: { role: "movingRook" } }));
  assert.equal(attack(a, weapon("Нож"), true).fx.dmg, 6);
  assert.equal(attack(a, weapon("Нож"), false).fx.dmg, 0);
});

test("Ламия ограничивает число получателей и тип урона, считает улучшение качества после конверсии", () => {
  const a = actor();
  a.uuid = "Actor.1";
  prepareCharacterData(a);
  assert.deepEqual(poisonBatch(a, 2, 2, 2, true), { rarity: 3, quality: "Best.Q", doses: 5, bypass: true });
  const w = weapon("Дротик");
  w.flags = { [NS]: { xenosBlessing: { until: 60 } } };
  assert.ok(shaimeshBlessing(w, 59));
  assert.equal(shaimeshBlessing(w, 60), null);
  for (const [type, sub, ok] of [["impact", "Cr", true], ["rending", "", true], ["blast", "", false], ["blast", "Fr", true], ["energy", "Ls", false]]) {
    w.system = { damageType: type, damageSubtype: sub };
    assert.equal(shaimeshWeapon(w), ok);
  }
  const used = [{ uuid: "Actor.2" }];
  assert.equal(canBless(used, a, a, 1), true);
  assert.equal(canBless(used, a, { uuid: "Actor.2" }, 1), true);
  assert.equal(canBless(used, a, { uuid: "Actor.3" }, 1), false);
});

test("Медуза создаёт три актуальных профиля Эмпата, подставляет W, бPR и переключение Warp Weapon", async () => {
  const a = actor(trait("Эмпат"));
  a.system.psyker.rating = 7;
  const docs = await powerWeapons(a, "medusa");
  assert.equal(docs.length, 3);
  for (const w of docs) assert.equal(xenosRangedStat(a, w), "wp");
  assert.equal(xenosRangedStat(actor(), docs[0]), "bs");
  const [eye, empathy, coma] = docs;
  const eyeRes = attack(a, eye, false, structuredClone(eye.system.weaponProps));
  assert.equal(eyeRes.fx.dmg, 14);
  assert.equal(eyeRes.fx.pen, 7);
  assert.equal(eyeRes.entries.some(e => e.key === "warpWeapon"), true);
  const empRes = attack(a, empathy, false, structuredClone(empathy.system.weaponProps));
  assert.equal(empRes.fx.dmg, 7);
  assert.equal(empRes.fx.pen, 7);
  assert.equal(coma.system.weaponProps.find(e => e.key === "concussive")?.rating, 0);
  const mat = ab("Материальное Крушение", "talent", { xenosStripWarp: true });
  a.items.push(mat);
  const stripped = attack(a, eye, false, structuredClone(eye.system.weaponProps));
  assert.equal(stripped.entries.some(e => e.key === "warpWeapon"), false);
});

test("Житель Бездны усиливает атаки, щит и лечение независимо от первой выдачи", async () => {
  const a = actor(trait("Проводник Тёмной Энергии"), ab("Голодная Тьма"));
  const base = await powerWeapons(a, "doom");
  assert.equal(base.length, 3);
  assert.equal(base[0].system.penetration, 3);
  const herald = ab("Герольд Тьмы", "talent", { xenosHeal: { round: 4, id: "c" } });
  a.items.push(herald);
  const enhanced = await powerWeapons(a, "doom");
  assert.equal(enhanced.length, 4);
  assert.equal(enhanced[1].system.penetration, 4);
  const wave = enhanced.at(-1);
  const e = attack(a, wave, false, wave.system.weaponProps).entries;
  assert.equal(e.find(p => p.key === "corrosive").rating, 4);
  assert.equal(e.find(p => p.key === "crippling").rating, 4);
  assert.deepEqual(doomShield(0, true), { chance: 50, overload: 0 });
  assert.deepEqual(doomShield(3, false), { chance: 10, overload: 20 });
  assert.equal(remainingRecharge(herald, { id: "c", started: true, round: 5 }), 2);
  assert.equal(remainingRecharge(herald, { id: "c", started: true, round: 7 }), 0);
  assert.equal(remainingRecharge(herald, { id: "other", started: true, round: 5 }), 0);
});

import { DRUKHARI_BIOIMPLANTS } from "../module/constants/drukhari-bio.mjs";
import { installationPlan, copies } from "../module/elite/xenos-field.mjs";
import { bondLimit, breakThrough, shares, commandEffect } from "../module/elite/xenos-command.mjs";
import { xenosAfterAttack, xenosBattle, xenosTestMods, mantleActive, speedDelta, xenosAttackContext } from "../module/elite/xenos-passives.mjs";
import { endXenosBattle } from "../module/elite/xenos.mjs";

test("Бичеватель · обязательные импланты, несовместимость и повторная выдача", () => {
  const cat = DRUKHARI_BIOIMPLANTS.filter(i => i.folderPath?.at(-1)?.startsWith("Бичеватель"));
  const a = actor(trait("Born for Heights"));
  const first = installationPlan(a, cat, {});
  assert.equal(first.cost, 3);
  assert.deepEqual(first.docs.map(i => i.name.split(" / ")[0]), ["Hollow Bones", "Modified Muscles", "Wings"]);
  assert.ok(installationPlan(a, cat, { bio3: true, bio4: true }).incompatible);
  const flags = { [NS]: { installed: true } };
  a.items.push(...first.docs.map(i => ({ ...i, flags })));
  assert.equal(installationPlan(a, cat, {}).cost, 0);
  assert.equal(installationPlan(a, cat, {}).docs.length, 0);
  a.system.groupSkills.operate = [{ name: "Авиа", rank: "knows" }, { name: "Космос", rank: "knows" }];
  a.items[0].flags[NS].xenosFlying = true;
  prepareCharacterData(a);
  assert.deepEqual(a.system.groupSkills.operate.map(i => i.total), [95, 50]);
  assert.equal(a.system.movement.flyer.spd, 13);
});

test("Танцор · базовая и специализированная Реакции суммируются один раз, SPD не равно Полудвижению", () => {
  const dance = trait("Worshippers of Dance");
  const talent = ab("Cognition of Dance", "talent", { xenosBattle: { combat: "", dodge: 20, parry: 5 } });
  const a = actor(dance, talent, ab("Art of Speed"));
  a.system.skills = { dodge: { rank: "knows" }, parry: { rank: "knows" } };
  const b = actor();
  b.system.characteristics.ag.base = 30;
  prepareCharacterData(b);
  for (let i = 0; i < 2; i++) {
    prepareCharacterData(a);
    const r = calcDetailedReactions(a);
    assert.deepEqual([r.base, r.dodgeOnly], [2, 1]);
    assert.deepEqual([a.system.skills.dodge.total, a.system.skills.parry.total], [70, 55]);
    assert.deepEqual([a.system.movement.spd, a.system.movement.halfMove, a.system.movement.run], [5, 10, 60]);
    assert.equal(speedDelta(a, b), 2);
    assert.equal(speedDelta(b, a), 0);
  }
  talent.flags[NS].xenosBattle.combat = "ended";
  prepareCharacterData(a);
  assert.equal(a.system.skills.dodge.total, 50);
});

test("Копии Странника · время, уничтожение, атака и исключения из сброса серии", async () => {
  const image = trait("Omnipresent");
  image.flags[NS].xenosCopies = [{ until: 20, hp: 1 }, { until: 21, hp: 0 }, { until: 22, hp: 1 }];
  assert.deepEqual(copies(image, 20), [{ until: 22, hp: 1 }]);
  const mantle = trait("The Wanderer's Mantle"), series = ab("Incessant Dance");
  const a = actor(mantle, series);
  a.updateEmbeddedDocuments = async (_type, changes) => {
    for (const row of changes) a.items.find(i => i.id === row._id).flags[NS].xenosBattle = row["flags." + NS + ".xenosBattle"];
  };
  assert.ok(mantleActive(a));
  for (const n of [1, 0, 3, 5, 1]) await xenosAfterAttack(a, { uuid: "A" }, n, "melee");
  assert.ok(!mantleActive(a));
  assert.equal(xenosBattle(series).bonus, 30);
  await xenosAfterAttack(a, { uuid: "B" }, 1, "free");
  assert.equal(xenosBattle(series).target, "A");
  await xenosAfterAttack(a, { uuid: "B" }, 0, "melee");
  assert.equal(xenosBattle(series).bonus, 0);
});

test("Феларх и Лесной Владыка · приказы меняют сочленения, навыки и типы сопротивлений", () => {
  assert.deepEqual(shares(11, 3), [4, 4, 3]);
  assert.equal(commandEffect("learn", 2).learn, false);
  assert.equal(commandEffect("learn", 4).learn, true);
  assert.equal(commandEffect("learn", 5).learn, false);
  assert.equal(commandEffect("prepare", 3), null);
  const a = actor();
  a.system.skills = { dodge: { rank: "knows" } };
  a.flags[NS] = { xenosBattle: { combat: "", ...commandEffect("weak", 5), ...commandEffect("begin", 0, "spear"),
    ...commandEffect("end"), targets: ["X"], pen: 7 } };
  prepareCharacterData(a);
  assert.equal(a.system.characteristics.ws.total, 60);
  assert.equal(a.system.skills.dodge.total, 30);
  assert.equal(xenosTestMods(a, { charKey: "wp" })[0].mod, -20);
  assert.equal(xenosTestMods(a, { charKey: "ag" }).length, 0);
  const targetActor = { uuid: "X" };
  const fx = { notes: [], dmg: 0, pen: 0 };
  xenosAttack(a, weapon("Копьё"), { isMelee: true, entries: [], fx, opts: { targetActor, aimTarget: { value: "joint" } } });
  assert.deepEqual([fx.dmg, fx.pen], [3, 7]);
  const context = { jointAimMod: 0, hit: [], toggles: [] };
  xenosAttackContext(a, weapon("Копьё"), { targetActor }, context);
  assert.equal(context.jointAimMod, 10);
  delete a.flags[NS].xenosBattle;
  prepareCharacterData(a);
  assert.equal(a.system.characteristics.ws.total, 50);
  assert.equal(a.system.skills.dodge.total, 50);
});

test("Верхом · границы размера, копьё и спешивание, ранги Выживания", () => {
  const orig = globalThis.game;
  const bond = trait("Unbreakable Bond");
  const a = actor(bond, trait("Elite of Riders"), ab("Knightly Legacy"), ab("Hero of Myths"), ab("Rich Variety"));
  const mount = actor();
  a.system.characteristics.per.supernatural = 2;
  prepareCharacterData(a);
  prepareCharacterData(mount);
  assert.equal(bondLimit(a), 3);
  for (const [rank, value] of [["knows", 5], ["expert", 20], ["master", 30]]) {
    a.system.skills.survival = { rank };
    assert.equal(breakThrough(a), value);
  }
  try {
    globalThis.game = { actors: new Map([["horse", mount]]) };
    const effect = (name, size, mode = "charge") => {
      const fx = { notes: [], dmg: 0, pen: 0 };
      xenosAttack(a, weapon(name), { rofMode: mode, fx, isMelee: true, entries: [], opts: { targetActor: { system: { size } } } });
      return [fx.dmg, fx.deg || 0, fx.bonusDice || 0, fx.bonusFormulas || []];
    };
    assert.deepEqual(effect("Копьё", 3), [0, 0, 0, []]);
    bond.flags[NS].xenosBond = { ids: ["horse"], active: "horse" };
    assert.deepEqual(effect("Копьё", 3), [12, 3, 3, []]);
    assert.deepEqual(effect("Меч", 2), [12, 2, 0, ["1d5"]]);
    assert.deepEqual(effect("Копьё", -1, "melee"), [7, 0, 0, []]);
    bond.flags[NS].xenosBond.active = "";
    assert.deepEqual(effect("Копьё", 3), [0, 0, 0, []]);
  } finally { globalThis.game = orig; }
});

test("Очистка боя применяет операторы v14 к временным флагам только нужной битвы", async () => {
  const orig = globalThis.game, foundry = globalThis.foundry;
  try {
    const a = actor(ab("Any Hands... Any Kind!", "talent", { xenosHands: { combat: "one", count: 2 } }),
      ab("Cognition of Dance", "talent", { xenosBattle: { combat: "two", parry: 5 } }));
    const gm = { id: "gm", isGM: true };
    globalThis.game = { user: gm, users: { activeGM: gm }, actors: [a] };
    const op = {};
    globalThis.foundry = { data: { operators: { ForcedDeletion: { create: () => op } } } };
    let changes;
    a.updateEmbeddedDocuments = async (_t, data) => { changes = data; };
    await endXenosBattle({ id: "one" });
    assert.equal(changes.length, 1);
    assert.equal(changes[0]["flags." + NS + ".xenosHands"], op);
  } finally { globalThis.game = orig; globalThis.foundry = foundry; }
});

import { animal, canDip, boneYield } from "../module/elite/xenos-workshop.mjs";
import { testPlan, arenaDamage, absorbedEffects } from "../module/elite/xenos-gaps.mjs";

test("Дикая Охота дополняет Священную на луке и примитивном клинке", () => {
  const a = actor(trait("The Divine Hunt"), ab("The Wild Hunt"));
  prepareCharacterData(a);
  const ranged = attack(a,weapon("Лук"),false,[{ key:"extreme",rating:6 },{ key:"felling",rating:3 },{ key:"primitive" }]);
  assert.equal(ranged.entries.find(e=>e.key==="extreme").rating,5);
  assert.equal(ranged.entries.find(e=>e.key==="felling").rating,5);
  assert.equal(ranged.entries.find(e=>e.key==="crippling").rating,3);
  assert.ok(!ranged.entries.some(e=>e.key==="primitive"));
  const melee = attack(a,weapon("Топор"),true,[{key:"primitive"}]);
  for (const k of ["reinforced","duelingWeapon","mighty","powerField","stepByStep"]) assert.ok(melee.entries.some(i=>i.key===k));
  assert.deepEqual(attack(a,weapon("Пистолет"),false).entries,[]);
});

test("Коммораг · Inf Архонта повышает Запугивание Тирана, оплата Гладиатора ограничена кубиком", () => {
  const a = actor(trait("Lord of the Spires of Commoragh"),trait("Tyrant's Reputation"));
  a.system.skills.intimidate = { rank:"knows" };
  a.system.characteristics.inf.base = 51;
  prepareCharacterData(a);
  assert.equal(a.system.characteristics.inf.total,81);
  assert.equal(a.system.skills.intimidate.miscBonus,41);
  assert.deepEqual(arenaDamage(9,6,4),{ spent:1,healed:0,penalty:0,result:10 });
  assert.deepEqual(arenaDamage(4,5,4),{ spent:5,healed:2,penalty:-4,result:9 });
  assert.deepEqual(arenaDamage(2,7,5,5),{ spent:3,healed:1,penalty:-2,result:5 });
  assert.deepEqual(arenaDamage(9,5,1,12),{ spent:3,healed:1,penalty:-2,result:12 });
  assert.deepEqual(arenaDamage(6,5,1,5),{ spent:0,healed:0,penalty:0,result:6 });
  assert.equal(testPlan("sword",a,{system:{sizeTotal:3}})[2],-40);
});

test("Кузнец и Провидец · изъятие импланта снимает только его бонус, песня удваивает выход", () => {
  const body = trait("A New Body");
  const implant = { type:"implant",name:"Психокость",id:"a",system:{},flags:{[NS]:{installed:true}} };
  body.flags[NS].xenosBody = { a:"s" };
  const a = actor(body,implant,ab("The Perfect Bone"));
  prepareCharacterData(a);
  assert.equal(a.system.characteristics.s.total,51);
  assert.equal(boneYield(a,3),900);
  a.items.splice(1,1,ab("Song of the Warp"));
  prepareCharacterData(a);
  assert.equal(a.system.characteristics.s.total,50);
  assert.equal(boneYield(a,3),1800);
});

test("Мерцание и яд · изменяется только подходящее оружие", () => {
  const a=actor();
  a.flags[NS]={xenosBattle:{combat:"",glimmer:true}};
  const applied=attack(a,weapon("Сабля из мерцающей стали"),true);
  assert.ok(applied.fx.xenosGlimmer);
  assert.ok(applied.entries.some(e=>e.key==="warpWeapon"));
  assert.ok(!attack(a,weapon("Меч"),true).fx.xenosGlimmer);
  const poison={type:"drug",system:{drugCategory:"poison",poisonVector:["contact"],quantity:9}};
  assert.ok(!canDip(poison));
  poison.system.quantity++;
  assert.ok(canDip(poison));
  assert.deepEqual(animal("fiend",true),{tier:"Средний",rarity:4});
  const item=ab("The Unbroken Body","talent",{xenosBattle:{effects:["stunned","prone"]}});
  assert.deepEqual(absorbedEffects(item),{"system.conditions.stunned":false,"system.conditions.stunnedRounds":0});
});
