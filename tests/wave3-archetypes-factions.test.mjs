import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  BASE_ARCHETYPE_SPECS,
  GUARD_REGIMENT_SPECS,
  SORORITAS_ORDER_SPECS,
  MINOR_ORDO_SPECS,
  matchArchetypeSpecs,
  matchAffiliationSpec,
  resolveArchetypeAndAffiliationPassives,
  archetypeTestMods,
  archetypeAttackMods,
  archetypeDamageIn,
  isArchetypeFriendlyChar,
  isAffiliationFriendlySkill,
  isAffiliationFriendlyTalent
} from "../module/constants/archetype-passives.mjs";
import {
  GUARD_REGIMENTS,
  SORORITAS_ORDERS,
  MINOR_ORDOS
} from "../module/constants/loyalist-throne-data.mjs";
import {
  CHAR_COST,
  SKILL_COST,
  TALENT_COST,
  charAffinityCat,
  charCostXP,
  skillAffinityCat,
  skillCostXP,
  talentAffinityCat,
  talentCostXP
} from "../module/constants/advancement.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeActor({
  archetype = "",
  archetypeKey = "",
  race = "human",
  alignment = "loyalist",
  loyalAffil = "",
  wounds = { value: 14, max: 14 },
  psyRating = 0,
  conditions = {},
  chars = {},
  items = [],
  flags = {}
} = {}) {
  const characteristics = {};
  for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]) {
    const base = chars[k] ?? 40;
    characteristics[k] = { base, total: base, bonus: Math.floor(base / 10) };
  }
  return {
    id: "actor-w3a",
    name: "Test Character",
    type: "character",
    items,
    flags: { "warhammer-dbc": { ...flags } },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    system: {
      archetype,
      archetypeKey,
      race,
      alignment,
      loyalAffil,
      wounds,
      conditions,
      psyker: { rating: psyRating, class: "bound" },
      characteristics
    }
  };
}

const traitItem = (name) => ({ id: `tr-${name}`, type: "trait", name, system: {} });

// ═════════════════════════════════════════════════════════════════════════════
// 1. 100% COVERAGE OF ALL 9 GUARD REGIMENTS, 6 SORORITAS ORDERS, 5 MINOR ORDOS
// ═════════════════════════════════════════════════════════════════════════════

test("100% coverage & zero orphans for GUARD_REGIMENTS (9), SORORITAS_ORDERS (6), MINOR_ORDOS (5)", () => {
  assert.equal(GUARD_REGIMENTS.length, 9);
  assert.equal(SORORITAS_ORDERS.length, 6);
  assert.equal(MINOR_ORDOS.length, 5);

  const regNames = GUARD_REGIMENTS.map(r => r.name);
  const ordNames = SORORITAS_ORDERS.map(o => o.name);
  const ordoNames = MINOR_ORDOS.map(o => o.name);

  assert.deepEqual(Object.keys(GUARD_REGIMENT_SPECS).sort(), [...regNames].sort(), "GUARD_REGIMENT_SPECS must cover 9/9 with 0 orphans");
  assert.deepEqual(Object.keys(SORORITAS_ORDER_SPECS).sort(), [...ordNames].sort(), "SORORITAS_ORDER_SPECS must cover 6/6 with 0 orphans");
  assert.deepEqual(Object.keys(MINOR_ORDO_SPECS).sort(), [...ordoNames].sort(), "MINOR_ORDO_SPECS must cover 5/5 with 0 orphans");

  // Every single affiliation resolves cleanly via BOTH system.loyalAffil AND trait item
  for (const r of GUARD_REGIMENTS) {
    const byField = matchAffiliationSpec(makeActor({ loyalAffil: `regiment:${r.name}` }));
    assert.equal(byField?.name, r.name, `Regiment by loyalAffil failed: ${r.name}`);
    const byTraitTitle = matchAffiliationSpec(makeActor({ items: [traitItem(`Полк: ${r.name}`)] }));
    assert.equal(byTraitTitle?.name, r.name, `Regiment by trait title failed: ${r.name}`);
    const byFeature = matchAffiliationSpec(makeActor({ items: [traitItem(r.feature)] }));
    assert.equal(byFeature?.name, r.name, `Regiment by feature trait failed: ${r.feature}`);
  }
  for (const o of SORORITAS_ORDERS) {
    const byField = matchAffiliationSpec(makeActor({ loyalAffil: `order:${o.name}` }));
    assert.equal(byField?.name, o.name, `Order by loyalAffil failed: ${o.name}`);
    const byTraitTitle = matchAffiliationSpec(makeActor({ items: [traitItem(`Обет Ордена: ${o.name}`)] }));
    assert.equal(byTraitTitle?.name, o.name, `Order by trait title failed: ${o.name}`);
    const byFeature = matchAffiliationSpec(makeActor({ items: [traitItem(o.feature)] }));
    assert.equal(byFeature?.name, o.name, `Order by feature trait failed: ${o.feature}`);
  }
  for (const m of MINOR_ORDOS) {
    const byField = matchAffiliationSpec(makeActor({ loyalAffil: `ordo:${m.name}` }));
    assert.equal(byField?.name, m.name, `Ordo by loyalAffil failed: ${m.name}`);
    const byTraitTitle = matchAffiliationSpec(makeActor({ items: [traitItem(`Малый Ордос: ${m.name}`)] }));
    assert.equal(byTraitTitle?.name, m.name, `Ordo by trait title failed: ${m.name}`);
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. ALL 9 GUARD REGIMENTS — BOOK-FAITHFUL RUNTIME EFFECTS
// ═════════════════════════════════════════════════════════════════════════════

test("All 9 Guard Regiments return exact book-faithful runtime modifiers", () => {
  // 1. Кадия
  const cadia = makeActor({ loyalAffil: "regiment:Кадия" });
  assert.ok(archetypeTestMods(cadia, { charKey: "wp" }).some(m => m.mod === 10 && /Врат/.test(m.label)));
  assert.ok(archetypeDamageIn(cadia, { isDaemon: true }).notes.some(n => /Ока Ужаса/.test(n)));

  // 2. Катачан
  const catachan = makeActor({ loyalAffil: "regiment:Катачан" });
  assert.ok(archetypeTestMods(catachan, { skillKey: "survival" }).some(m => m.mod === 20));
  assert.ok(archetypeTestMods(catachan, { charKey: "t" }).some(m => m.mod === 10));
  assert.ok(archetypeDamageIn(catachan, { damageType: "chemical" }).notes.some(n => /ядам R0–1/.test(n)));

  // 3. Криг
  const krieg = makeActor({ loyalAffil: "regiment:Криг" });
  assert.ok(archetypeTestMods(krieg, { charKey: "wp" }).some(m => /отступлен/i.test(m.label)));
  for (const sk of ["charm", "commerce", "inquiry"]) {
    assert.ok(archetypeTestMods(krieg, { skillKey: sk }).some(m => m.mod === -10), `Krieg −10 on ${sk}`);
  }

  // 4. Мордиан
  const mordian = makeActor({ loyalAffil: "regiment:Мордиан" });
  assert.ok(archetypeTestMods(mordian, { charKey: "wp" }).some(m => m.mod === 10 && /Подавлен/.test(m.label)));
  assert.ok(archetypeAttackMods(mordian, { isMelee: false }).notes.some(n => /−10/.test(n)));

  // 5. Вальхалла
  const valhalla = makeActor({ loyalAffil: "regiment:Вальхалла" });
  assert.ok(archetypeTestMods(valhalla, { charKey: "wp" }).some(m => m.mod === 10 && /окружен/.test(m.label)));
  assert.ok(archetypeTestMods(valhalla, { charKey: "t" }).some(m => /холод/i.test(m.label)));

  // 6. Талларн
  const tallarn = makeActor({ loyalAffil: "regiment:Талларн" });
  assert.ok(archetypeTestMods(tallarn, { skillKey: "stealth" }).some(m => m.mod === 10));
  assert.ok(archetypeTestMods(tallarn, { skillKey: "survival" }).some(m => m.mod === 10));
  assert.equal(archetypeAttackMods(tallarn, { fromAmbush: true }).hitMod, 10);
  assert.equal(archetypeAttackMods(tallarn, { fromAmbush: false }).hitMod, 0);

  // 7. Армагеддон
  const armageddon = makeActor({ loyalAffil: "regiment:Армагеддон" });
  assert.ok(archetypeTestMods(armageddon, { skillKey: "operate", spec: "Поверхность" }).some(m => m.mod === 10));
  assert.equal(archetypeTestMods(armageddon, { skillKey: "operate", spec: "Космос" }).length, 0);

  // 8. Востроя
  const vostroya = makeActor({ loyalAffil: "regiment:Востроя" });
  assert.ok(archetypeTestMods(vostroya, { skillKey: "charm" }).some(m => m.mod === -5 && m.auto === true));

  // 9. Танит (опционально)
  const tanith = makeActor({ loyalAffil: "regiment:Танит (опционально)" });
  assert.ok(archetypeTestMods(tanith, { skillKey: "stealth" }).some(m => m.mod === 10));
  assert.ok(archetypeTestMods(tanith, { skillKey: "navigation", spec: "Surface" }).some(m => m.mod === 10));
  assert.equal(archetypeTestMods(tanith, { skillKey: "navigation", spec: "Warp" }).length, 0);
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. ALL 6 SORORITAS ORDERS — BOOK-FAITHFUL & ZERO DOUBLE-COUNT ON EBON CHALICE
// ═════════════════════════════════════════════════════════════════════════════

test("All 6 Sororitas Orders return exact effects & Ebon Chalice does NOT double-count", () => {
  // 1. Нашей Мученицы Леди (0 stacks -> situational +10; <half wounds -> 1 stack +10 WS/BS; flag 2 -> +20 WS/BS, cap 2)
  const oml0 = makeActor({ loyalAffil: "order:Нашей Мученицы Леди", wounds: { value: 12, max: 14 } });
  assert.deepEqual(resolveArchetypeAndAffiliationPassives(oml0).charValueBonus, {});
  assert.ok(archetypeTestMods(oml0, { charKey: "ws" }).some(m => m.mod === 10 && m.auto === false));

  const omlHalf = makeActor({ loyalAffil: "order:Нашей Мученицы Леди", wounds: { value: 6, max: 14 } });
  assert.deepEqual(resolveArchetypeAndAffiliationPassives(omlHalf).charValueBonus, { ws: 10, bs: 10 });
  // Must NOT double-count in testMods when charValueBonus already applied!
  assert.equal(archetypeTestMods(omlHalf, { charKey: "ws" }).reduce((s, m) => s + m.mod, 0), 0);

  const omlCap = makeActor({ loyalAffil: "order:Нашей Мученицы Леди", flags: { martyredLadyStacks: 5 } });
  assert.deepEqual(resolveArchetypeAndAffiliationPassives(omlCap).charValueBonus, { ws: 20, bs: 20 });

  // 2. Посеребрённого Покрова
  const argent = makeActor({ loyalAffil: "order:Посеребрённого Покрова" });
  assert.ok(archetypeTestMods(argent, { charKey: "wp" }).some(m => /Шок|Подавлен/.test(m.label)));

  // 3. Кровавой Розы
  const rose = makeActor({ loyalAffil: "order:Кровавой Розы", conditions: { frenzy: true } });
  assert.ok(archetypeTestMods(rose, { skillKey: "parry" }).some(m => /Ярости/.test(m.label)));
  assert.equal(archetypeAttackMods(rose, { isMelee: true, rofMode: "charge" }).dmg, 1);
  const roseCalm = makeActor({ loyalAffil: "order:Кровавой Розы", conditions: { frenzy: false } });
  assert.equal(archetypeAttackMods(roseCalm, { isMelee: true, rofMode: "charge" }).dmg, 0);

  // 4. Священной Розы
  const sacred = makeActor({ loyalAffil: "order:Священной Розы" });
  assert.ok(archetypeTestMods(sacred, { charKey: "wp" }).some(m => m.mod === 10 && /Страх.*Порч/.test(m.label)));

  // 5. Эбенового Кубка (delegated bonuses preserved, ZERO numeric double-counting on WP)
  const ebon = makeActor({ loyalAffil: "order:Эбенового Кубка" });
  const ebonDerived = resolveArchetypeAndAffiliationPassives(ebon);
  assert.deepEqual(ebonDerived.affiliation.delegatedBonuses, { prayerBonus: 5, prayerCap: 20, exorcismBonus: 10, exorcismCap: 30 });
  const ebonWpMods = archetypeTestMods(ebon, { charKey: "wp" });
  assert.equal(ebonWpMods.reduce((s, m) => s + m.mod, 0), 0, "Ebon Chalice must not add numeric WP mod that double-counts computeExorcismBonus");

  // 6. Доблестного Сердца
  const valorous = makeActor({ loyalAffil: "order:Доблестного Сердца" });
  assert.ok(archetypeTestMods(valorous, { charKey: "wp" }).some(m => /непоглощаемую Рану/.test(m.label)));
  assert.ok(archetypeTestMods(valorous, { skillKey: "dodge" }).some(m => /Покаянный Обет/.test(m.label)));
});

// ═════════════════════════════════════════════════════════════════════════════
// 4. ALL 5 MINOR ORDOS — BOOK-FAITHFUL RUNTIME EFFECTS
// ═════════════════════════════════════════════════════════════════════════════

test("All 5 Minor Ordos return exact book-faithful runtime modifiers", () => {
  const chronos = makeActor({ loyalAffil: "ordo:Ордо Хронос" });
  assert.ok(archetypeTestMods(chronos, { skillKey: "commerce" }).some(m => m.mod === 20));
  assert.ok(archetypeTestMods(chronos, { skillKey: "logic" }).some(m => m.mod === 20));
  assert.ok(archetypeTestMods(chronos, { skillKey: "forbiddenLore" }).some(m => /переброс/.test(m.label)));

  const sicarius = makeActor({ loyalAffil: "ordo:Ордо Сикариус" });
  assert.ok(archetypeTestMods(sicarius, { skillKey: "scrutiny" }).some(m => m.mod === 10));
  assert.ok(archetypeTestMods(sicarius, { skillKey: "charm" }).some(m => m.mod === -10 && m.auto === true));

  const machinum = makeActor({ loyalAffil: "ordo:Ордо Машинум" });
  assert.ok(archetypeTestMods(machinum, { charKey: "inf" }).some(m => m.mod === 10 && /Механикус/.test(m.label)));

  const sepulturum = makeActor({ loyalAffil: "ordo:Ордо Сепультурум" });
  assert.ok(archetypeTestMods(sepulturum, { charKey: "t" }).some(m => m.mod === 20 && /Варп-Болезн/.test(m.label)));
  assert.ok(archetypeDamageIn(sepulturum, { damageType: "chemical" }).notes.some(n => /болезням/.test(n)));

  const militum = makeActor({ loyalAffil: "ordo:Ордо Милитум" });
  assert.ok(archetypeTestMods(militum, { skillKey: "command" }).some(m => m.mod === 10));
  assert.ok(archetypeTestMods(militum, { charKey: "inf" }).some(m => m.mod === 10));
});

// ═════════════════════════════════════════════════════════════════════════════
// 5. BASE ARCHETYPES (30+ — 52 TOTAL): LOYALISTS, CORE, AELDARI/DRUKHARI
// ═════════════════════════════════════════════════════════════════════════════

test("BASE_ARCHETYPE_SPECS covers >= 30 archetypes and matches RU, EN, and trait names cleanly", () => {
  const all = Object.values(BASE_ARCHETYPE_SPECS);
  assert.ok(all.length >= 30, `Expected >= 30 base archetypes, got ${all.length}`);

  const pairs = [
    ["tacticalMarine", "Тактический Десантник", "Tactical Marine", "Доктрины Кодекса / Codex Doctrines"],
    ["guardsman", "Гвардеец", "Guardsman", "Удержать Рубеж / Hold the Line"],
    ["stormtrooper", "Штурмовик", "Tempestus Scion", "Удар с Высадки / Drop Assault"],
    ["sisterOfBattle", "Сестра Битвы", "Sister of Battle", "Пылающее Сердце / Burning Heart"],
    ["arbitrator", "Арбитр", "Arbitrator", "Длань Закона / Lex Imperialis"],
    ["scout", "Разведчик", "Scout Marine", "Тень Ордена / Shadow of the Tenth"],
    ["greyKnight", "Брат-Рыцарь", "Grey Knight", "Эгида / The Aegis"],
    ["chaplain", "Капеллан", "Chaplain", "Литании Ненависти / Litanies of Hate"],
    ["companyChampion", "Чемпион Ордена", "Company Champion", "Поединщик / Duellist"],
    ["devastator", "Опустошитель", "Devastator", "Огневой Заслон / Devastator Doctrine"],
    ["assaultMarine", "Штурмовой Десантник", "Assault Marine", "Удар с Небес / Strike from the Skies"],
    ["warden", "Страж", "Custodes Warden", "Клятва Моментус / Oath of the Momentus"],
    ["astropath", "Астропат", "Astropath", "Связанный Душой / Soul-Bound Sight"],
    ["techmarine", "Технодесантник", "Techmarine", "Экстренное Обслуживание / Emergency Maintenance"],
    ["apothecary", "Апотекарий", "Apothecary", "Хранитель Семени / Keeper of the Seed"],
    ["seeker", "Искатель", "Seeker", "Bolter Virtuoso / Болтерный Виртуоз"],
    ["renegade", "Ренегат", "Renegade", "Adroit / Искусный"],
    ["noble", "Дворянин", "Noble", "Noble Eugenics / Благородная Евгеника"],
    ["skitarii", "Скитарий", "Skitarii", "Data Acquisition / Получение Данных"],
    ["psyker", "Санкционированный Псайкер", "Renegade Psyker", "Imperial Sanctioning / Имперское Санкционирование"],
    ["champion", "Чемпион", "Chaos Champion", "Inspiring Presence / Вдохновляющее Присутствие"],
    ["raptor", "Раптор", "Raptor", "Sky Predator / Хищник Небес"],
    ["chosen", "Избранный", "Chosen", "Cold Killer / Хладнокровный Убийца"],
    ["havoc", "Опустошитель Хаоса", "Havoc", "Fire Point / Огневая Точка"],
    ["heretek", "Еретех", "Heretek", "Master of Machines / Повелитель Машин"],
    ["drukhariDuelist", "Дуэлянт", "Drukhari Duelist", "Sophisticated Combat / Утончённый Бой"],
    ["kabalite", "Кабалит", "Kabalite", "Reliable Soldier / Надёжный Вояка"],
    ["pitFighter", "Питевой Боец", "Pit Fighter", "The Old Days / Старые Деньки"],
    ["corsair", "Корсар", "Corsair", "Bragging Wealth / Бахвальное Богатство"],
    ["aeldariGuardian", "Страж Аэльдари", "Aeldari Guardian", "Just Civilian / Просто Гражданский + Взор Судьбы"],
    ["ranger", "Следопыт", "Ranger", "Preferred Strike / Предпочтительный Удар"]
  ];

  for (const [expectedId, ru, en, tr] of pairs) {
    const mRu = matchArchetypeSpecs(makeActor({ archetype: ru }));
    assert.ok(mRu.some(s => s.id === expectedId), `RU name "${ru}" must match ${expectedId}, got ${mRu.map(x => x.id)}`);
    const mEn = matchArchetypeSpecs(makeActor({ archetype: en }));
    assert.ok(mEn.some(s => s.id === expectedId), `EN name "${en}" must match ${expectedId}, got ${mEn.map(x => x.id)}`);
    const mTr = matchArchetypeSpecs(makeActor({ items: [traitItem(tr)] }));
    assert.ok(mTr.some(s => s.id === expectedId), `Trait "${tr}" must match ${expectedId}, got ${mTr.map(x => x.id)}`);
  }

  // Disambiguation checks (no cross-contamination!)
  assert.deepEqual(matchArchetypeSpecs(makeActor({ archetype: "Страж Аэльдари", race: "azuriane" })).map(s => s.id), ["aeldariGuardian"]);
  assert.deepEqual(matchArchetypeSpecs(makeActor({ archetype: "Страж", race: "custodes" })).map(s => s.id), ["warden"]);
  assert.deepEqual(matchArchetypeSpecs(makeActor({ archetype: "Чемпион Ордена" })).map(s => s.id), ["companyChampion"]);
  assert.deepEqual(matchArchetypeSpecs(makeActor({ archetype: "Чемпион" })).map(s => s.id), ["champion"]);
  assert.deepEqual(matchArchetypeSpecs(makeActor({ archetype: "Опустошитель" })).map(s => s.id), ["devastator"]);
  assert.deepEqual(matchArchetypeSpecs(makeActor({ archetype: "Опустошитель Хаоса" })).map(s => s.id), ["havoc"]);
  assert.deepEqual(matchArchetypeSpecs(makeActor({ archetype: "Штурмовик" })).map(s => s.id), ["stormtrooper"]);
  assert.deepEqual(matchArchetypeSpecs(makeActor({ archetype: "Штурмовой Десантник" })).map(s => s.id), ["assaultMarine"]);
  assert.deepEqual(matchArchetypeSpecs(makeActor({ archetype: "Отступник-Псайкер" })).map(s => s.id), ["psyker"]);
});

test("Loyalist base archetypes: Codex Doctrines, Guardsman, Stormtrooper, Sister, Arbitrator, Scout, Grey Knight, Warden, Astropath, Assault, Chaplain", () => {
  // Tactical Marine: Devastator / Tactical / Assault doctrines
  const heavyBolter = { name: "L. Heavy Bolter", system: { weaponClass: "heavy", weaponType: "bolt" } };
  const bolter = { name: "L. Bolter", system: { weaponClass: "basic", weaponType: "bolt" } };
  const tacDev = makeActor({ archetype: "Тактический Десантник", flags: { codexDoctrine: "devastator" } });
  assert.equal(resolveArchetypeAndAffiliationPassives(tacDev).codexDoctrine, "devastator");
  const devAtk = archetypeAttackMods(tacDev, { isMelee: false, weapon: heavyBolter });
  assert.equal(devAtk.hitMod, 10);
  assert.equal(devAtk.pen, 1);

  const tacTac = makeActor({ archetype: "Tactical Marine", flags: { codexDoctrine: "tactical" } });
  const tacAtk = archetypeAttackMods(tacTac, { isMelee: false, weapon: bolter, rofMode: "semi" });
  assert.equal(tacAtk.hitMod, 10);
  assert.equal(tacAtk.pen, 0);

  const tacAss = makeActor({ archetype: "Тактический Десантник", flags: { codexDoctrine: "assault" } });
  const assAtk = archetypeAttackMods(tacAss, { isMelee: true, rofMode: "charge" });
  assert.equal(assAtk.hitMod, 10);
  assert.equal(assAtk.pen, 1);

  // Guardsman
  const guard = makeActor({ archetype: "Гвардеец" });
  assert.ok(archetypeTestMods(guard, { charKey: "wp" }).some(m => m.mod === 10));
  assert.ok(archetypeTestMods(guard, { charKey: "bs" }).some(m => m.mod === 10));
  assert.equal(archetypeAttackMods(guard, { isMelee: false, crossfire: true }).hitMod, 10);

  // Stormtrooper / Scion
  const scion = makeActor({ archetype: "Сцион" });
  assert.equal(resolveArchetypeAndAffiliationPassives(scion).initMod, 2);
  assert.equal(archetypeAttackMods(scion, { isMelee: false, fromAmbush: true }).hitMod, 10);

  // Sister of Battle
  const sob = makeActor({ archetype: "Сестра Битвы" });
  assert.equal(resolveArchetypeAndAffiliationPassives(sob).fearReduceVsDaemonHeretic, 1);
  const sobIn = archetypeDamageIn(sob, { isDaemon: true, fromPsy: true });
  assert.equal(sobIn.fearReduce, 1);
  assert.equal(sobIn.psyResistBonus, 10);

  // Arbitrator
  const arb = makeActor({ archetype: "Арбитр" });
  const arbMods = archetypeTestMods(arb, { skillKey: "intimidate" });
  assert.ok(arbMods.some(m => m.mod === 10) && arbMods.some(m => m.mod === 20));
  const arbWarrant = makeActor({ archetype: "Арбитр", flags: { hasWarrant: true } });
  assert.deepEqual(archetypeTestMods(arbWarrant, { skillKey: "interrogate" }).map(m => [m.mod, m.auto]), [[20, true]]);
  const shockMaul = { name: "Shock Maul", system: { weaponType: "shock", weaponClass: "melee" } };
  assert.ok(archetypeAttackMods(arb, { isMelee: true, weapon: shockMaul }).notes.some(n => /Оглуш/i.test(n)));

  // Scout
  const scout = makeActor({ archetype: "Разведчик" });
  assert.ok(archetypeTestMods(scout, { skillKey: "stealth" }).some(m => m.mod === 10 && m.auto === true));
  const scoutAmbush = archetypeAttackMods(scout, { isMelee: false, fromAmbush: true });
  assert.equal(scoutAmbush.bonusDice, 1);
  assert.equal(scoutAmbush.pen, 2);
  assert.equal(scoutAmbush.ignoreCover, true);

  // Grey Knight (basePR = 3 → Aegis −15, Daemonhammer reduces Daemonic by 3 & ignores Stuff of Nightmares)
  const gk = makeActor({ archetype: "Брат-Рыцарь", psyRating: 3 });
  assert.equal(resolveArchetypeAndAffiliationPassives(gk).aegisPsyPenalty, 15);
  assert.equal(archetypeDamageIn(gk, { fromPsy: true }).psyResistBonus, 15);
  const nemesis = { name: "Nemesis Daemonhammer", system: { weaponType: "psychic", weaponClass: "melee" } };
  const gkAtk = archetypeAttackMods(gk, { isMelee: true, weapon: nemesis, targetIsDaemon: true });
  assert.equal(gkAtk.ignoreStuffOfNightmares, true);
  assert.equal(gkAtk.reduceDaemonic, 3);
  // Non-Nemesis Storm Bolter must NOT trigger Daemonhammer
  const gkBolter = archetypeAttackMods(gk, { isMelee: false, weapon: bolter, targetIsDaemon: true });
  assert.equal(gkBolter.ignoreStuffOfNightmares, false);
  assert.equal(gkBolter.reduceDaemonic, 0);

  // Warden / Custodes
  const warden = makeActor({ archetype: "Страж", race: "custodes" });
  assert.ok(archetypeTestMods(warden, { skillKey: "dodge" }).some(m => m.mod === 10));
  assert.ok(archetypeTestMods(warden, { skillKey: "parry" }).some(m => m.mod === 10));
  assert.equal(archetypeAttackMods(warden, { isMelee: true }).rerollDmgBest, true);

  // Astropath
  const astro = makeActor({ archetype: "Астропат", chars: { per: 40 } });
  assert.equal(resolveArchetypeAndAffiliationPassives(astro).ignoreBlindSight, true);
  assert.ok(archetypeTestMods(astro, { skillKey: "psyniscience" }).some(m => /20 м/.test(m.label)));

  // Assault Marine & Chaplain
  const assault = makeActor({ archetype: "Штурмовой Десантник" });
  const assCharge = archetypeAttackMods(assault, { isMelee: true, rofMode: "charge" });
  assert.equal(assCharge.hitMod, 10);
  assert.equal(assCharge.dmg, 2);

  const chaplain = makeActor({ archetype: "Капеллан" });
  assert.ok(archetypeTestMods(chaplain, { charKey: "ws" }).some(m => m.mod === 10));
  assert.ok(archetypeTestMods(chaplain, { charKey: "wp" }).some(m => m.mod === 10));
});

test("Core & Aeldari/Drukhari base archetypes: Seeker, Renegade, Noble, Skitarii, Psyker, Drukhari Duelist, Kabalite, Pit Fighter, Corsair, Ranger", () => {
  const bolter = { name: "L. Storm Bolter", system: { weaponType: "bolt", weaponClass: "basic" } };
  const lasgun = { name: "Lasgun", system: { weaponType: "laser", weaponClass: "basic" } };

  // Seeker: Bolter Virtuoso (Tearing on bolters only)
  const seeker = makeActor({ archetype: "Искатель" });
  assert.equal(archetypeAttackMods(seeker, { isMelee: false, weapon: bolter }).tearing, true);
  assert.equal(archetypeAttackMods(seeker, { isMelee: false, weapon: lasgun }).tearing, false);

  // Renegade: Adroit (+1 DoS on chosen stat & skills using that stat)
  const renegade = makeActor({ archetype: "Ренегат", flags: { adroitChar: "ag" } });
  assert.equal(resolveArchetypeAndAffiliationPassives(renegade).adroitChar, "ag");
  assert.ok(archetypeTestMods(renegade, { charKey: "ag" }).some(m => m.deg === 1 && m.auto === true));
  assert.ok(archetypeTestMods(renegade, { skillKey: "dodge" }).some(m => m.deg === 1 && m.auto === true));
  assert.equal(archetypeTestMods(renegade, { charKey: "ws" }).length, 0);

  // Skitarii: auto Advantage on Awareness
  const skitarii = makeActor({ archetype: "Скитарий" });
  assert.ok(archetypeTestMods(skitarii, { skillKey: "awareness" }).some(m => m.adv === true && m.auto === true));

  // Psyker / Sanctioned Psyker: free Perils reroll
  const psy = makeActor({ archetype: "Отступник-Псайкер" });
  assert.equal(resolveArchetypeAndAffiliationPassives(psy).freePerilsReroll, true);

  // Drukhari Duelist: Unnatural WS +1, +1 DoS outnumbered, reroll WS/Ag 1v1
  const duelist = makeActor({ archetype: "Дуэлянт", race: "drukhari" });
  assert.equal(resolveArchetypeAndAffiliationPassives(duelist).unnaturalBonus.ws, 1);
  const duelWs = archetypeTestMods(duelist, { charKey: "ws" });
  assert.ok(duelWs.some(m => m.deg === 1));
  assert.ok(duelWs.some(m => /1-на-1/.test(m.label)));
  assert.ok(archetypeTestMods(duelist, { charKey: "ag" }).some(m => m.deg === 1));

  // Kabalite: +2 Dmg, +1 Pen, +1 reliability on chosen weapon type
  const splinterRifle = { name: "Splinter Rifle", system: { weaponType: "splinter", weaponClass: "basic" } };
  const kabalite = makeActor({ archetype: "Кабалит", race: "drukhari", flags: { kabaliteWeaponType: "splinter" } });
  const kabHit = archetypeAttackMods(kabalite, { isMelee: false, weapon: splinterRifle });
  assert.equal(kabHit.dmg, 2);
  assert.equal(kabHit.pen, 1);
  assert.equal(kabHit.reliabilityMod, 1);
  const kabMiss = archetypeAttackMods(kabalite, { isMelee: false, weapon: lasgun });
  assert.equal(kabMiss.dmg, 0);
  assert.equal(kabMiss.pen, 0);
  assert.equal(kabMiss.reliabilityMod, 0);

  // Pit Fighter, Corsair, Ranger
  const pit = makeActor({ archetype: "Питевой Боец", race: "drukhari" });
  assert.ok(archetypeTestMods(pit, { skillKey: "dodge" }).some(m => m.mod === 20 && /Snare/i.test(m.label)));

  const corsair = makeActor({ archetype: "Корсар", race: "azuriane" });
  assert.ok(archetypeTestMods(corsair, { skillKey: "commerce" }).some(m => m.mod === 15));
  assert.ok(archetypeTestMods(corsair, { skillKey: "awareness" }).some(m => m.adv === true));

  const ranger = makeActor({ archetype: "Следопыт", race: "azuriane" });
  assert.equal(archetypeAttackMods(ranger, { isMelee: false, aimed: true }).rerollDmgBest, true);
});

// ═════════════════════════════════════════════════════════════════════════════
// 6. ADVANCEMENT INTEGRATION: NOBLE EUGENICS & AFFILIATION FRIENDLY DISCOUNTS
// ═════════════════════════════════════════════════════════════════════════════

test("advancement.mjs: Noble Eugenics (2 friendly stats) & Affiliation friendly skills/talents yield 'ally' prices", () => {
  // Noble Eugenics
  const noble = makeActor({ archetype: "Дворянин", alignment: "heretic", flags: { nobleEugenicsChars: ["ws", "wp"] } });
  assert.deepEqual(resolveArchetypeAndAffiliationPassives(noble).friendlyCharacteristics, ["ws", "wp"]);
  assert.equal(isArchetypeFriendlyChar(noble, "ws"), true);
  assert.equal(isArchetypeFriendlyChar(noble, "wp"), true);
  assert.equal(isArchetypeFriendlyChar(noble, "t"), false);

  // Even with zero matching aptitudes, ws & wp cost ally (100 XP), while t costs enemy (500 XP)
  assert.equal(charAffinityCat("ws", [], noble), "ally");
  assert.equal(charCostXP(0, "ws", [], noble), CHAR_COST.ally[0]);
  assert.equal(charCostXP(0, "wp", [], noble), CHAR_COST.ally[0]);
  assert.equal(charCostXP(0, "t", [], noble), CHAR_COST.enemy[0]);

  // Guard Regiment friendly skills & talents (Катачан: Survival, Takedown; Танит: Stealth, Survival)
  const catachan = makeActor({ loyalAffil: "regiment:Катачан" });
  assert.equal(isAffiliationFriendlySkill(catachan, "survival"), true);
  assert.equal(skillAffinityCat(["per", "fieldcraft"], [], null, catachan, { skillKey: "survival" }), "ally");
  assert.equal(skillCostXP(0, ["per", "fieldcraft"], [], null, catachan, { skillKey: "survival" }), SKILL_COST.ally[0]);
  assert.equal(isAffiliationFriendlyTalent(catachan, "Takedown / Сбить с Ног"), true);
  assert.equal(talentAffinityCat(["ws", "offence"], [], null, catachan, "", { name: "Takedown" }), "ally");
  assert.equal(talentCostXP(1, ["ws", "offence"], [], null, catachan, "", { name: "Takedown" }), TALENT_COST.ally[0]);

  // Sororitas Order friendly lore skill + talent (Эбенового Кубка: Scholastic Lore (Imperial Creed), Total Recall)
  const ebon = makeActor({ loyalAffil: "order:Эбенового Кубка" });
  assert.equal(skillAffinityCat(["int", "knowledge"], [], null, ebon, { group: "scholasticLore", spec: "Имперский Культ" }), "ally");
  assert.equal(skillAffinityCat(["int", "knowledge"], [], null, ebon, { group: "scholasticLore", spec: "Химия" }), "enemy");
  assert.equal(talentAffinityCat(["int", "knowledge"], [], null, ebon, "", { name: "Total Recall / Идеальная Память" }), "ally");

  // Minor Ordo friendly simple + lore skills (Ордо Машинум: Tech-Use, Forbidden Lore (Archeotech))
  const machinum = makeActor({ loyalAffil: "ordo:Ордо Машинум" });
  assert.equal(skillAffinityCat(["int", "tech"], [], null, machinum, { skillKey: "techUse" }), "ally");
  assert.equal(skillAffinityCat(["int", "knowledge"], [], null, machinum, { skillKey: "forbiddenLore", spec: "Археотех" }), "ally");
  assert.equal(skillAffinityCat(["int", "knowledge"], [], null, machinum, { group: "forbiddenLore", spec: "Демоны" }), "enemy");
});

// ═════════════════════════════════════════════════════════════════════════════
// 7. ZERO DOUBLE-COUNTING, GRACEFUL EDGE CASES & L1 LAYER PURITY
// ═════════════════════════════════════════════════════════════════════════════

test("Zero double-counting when BOTH archetype/loyalAffil AND trait items exist, plus graceful empty/unknown handling", () => {
  const scoutBoth = makeActor({
    archetype: "Разведчик",
    archetypeKey: "loyal18",
    items: [traitItem("Тень Ордена / Shadow of the Tenth")]
  });
  assert.equal(matchArchetypeSpecs(scoutBoth).length, 1, "Archetype must match exactly once");
  assert.equal(archetypeTestMods(scoutBoth, { skillKey: "stealth" }).reduce((s, m) => s + m.mod, 0), 10, "Stealth bonus must not double");

  const tallarnBoth = makeActor({
    loyalAffil: "regiment:Талларн",
    items: [traitItem("Полк: Талларн"), traitItem("Пустынные Рейдеры")]
  });
  assert.equal(archetypeAttackMods(tallarnBoth, { fromAmbush: true }).hitMod, 10, "Regiment bonus must not double");

  // Graceful handling of null / undefined / empty / unknown actors
  for (const bad of [null, undefined, {}, { system: {} }, makeActor({ archetype: "Неизвестный Архетип", loyalAffil: "regiment:Несуществующий" })]) {
    const d = resolveArchetypeAndAffiliationPassives(bad);
    assert.deepEqual(d.archetypes, []);
    assert.equal(d.affiliation, null);
    assert.equal(d.initMod, 0);
    assert.deepEqual(archetypeTestMods(bad, { skillKey: "stealth", charKey: "ag" }), []);
    const a = archetypeAttackMods(bad, { isMelee: true, fromAmbush: true });
    assert.equal(a.hitMod, 0);
    assert.equal(a.dmg, 0);
    assert.equal(a.pen, 0);
    const dmgIn = archetypeDamageIn(bad, { isDaemon: true, fromPsy: true });
    assert.equal(dmgIn.psyResistBonus, 0);
    assert.equal(dmgIn.fearReduce, 0);
  }
});

test("archetype-passives.mjs obeys strict L1 constants-only import boundary and uses zero Cyrillic \\b/\\w regexes", () => {
  const src = fs.readFileSync(path.join(root, "module/constants/archetype-passives.mjs"), "utf8");
  const impRe = /(?:import\s+[\s\S]*?\s+from\s+|export\s+[\s\S]*?\s+from\s+)["']([^"']+)["']/g;
  const specs = [];
  let m;
  while ((m = impRe.exec(src)) !== null) specs.push(m[1]);
  for (const s of specs) {
    assert.ok(s.startsWith("./") && !s.includes("../"), `L1 purity violation: archetype-passives.mjs must import only from ./constants, found "${s}"`);
  }
  assert.ok(!/\\b[а-яёА-ЯЁ]|[а-яёА-ЯЁ]\\b/.test(src), "Must never use \\b with Cyrillic characters");
});
