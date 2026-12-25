// tests/aeldari-and-toad-books-sync.test.mjs
// Регрессионные тесты синхронизации:
// • 3 книги Аэльдари («Книга Аэльдари», «Ответвления», «Техника»)
// • «Жабья Книга Псайкеров» (психосилы, снаряжение, пси-арканное оружие, элитки, геносемя)

import test from "node:test";
import assert from "node:assert/strict";

import { ARCHETYPES } from "../module/constants/archetypes.mjs";
import { AELDARI_CORSAIR_BANDS } from "../module/constants/aeldari-origins.mjs";
import { computeAeldariOriginBundle } from "../module/constants/aeldari-chargen.mjs";
import { AELDARI_BEASTS_RAW } from "../module/constants/aeldari-beasts-ext.mjs";
import { DRUKHARI_GEAR } from "../module/constants/drukhari-gear.mjs";
import { DRUKHARI_CHEMISTRY } from "../module/constants/drukhari-bio.mjs";
import { CRAFT_TOOLS } from "../module/constants/craft.mjs";
import { HAEM_STAGES } from "../module/constants/haemonculus.mjs";
import { AELDARI_WEAPONS } from "../module/constants/aeldari-weapons.mjs";
import { ELITE_ARCHETYPES } from "../module/constants/elite-archetypes.mjs";
import { DRUKHARI_BESTIARY } from "../module/constants/drukhari-bestiary.mjs";
import { TOAD_PSY_RAW } from "../module/constants/toad-psy-library.mjs";
import { TOAD_ELITES, TOAD_GEAR } from "../module/constants/toad-extra.mjs";
import { LEGIONS, resolveCultureFx, cultureCat } from "../module/constants/legions.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { hydraState, hasCrowSpirits, xenosTestMods, xenosKey, ignoresTelepathy, xenosAttack } from "../module/elite/xenos-passives.mjs";
import { powerWeapons } from "../module/elite/xenos-powers.mjs";
import { coldProfile, coldSummary } from "../module/elite/xenos-actions.mjs";
import { canDip } from "../module/elite/xenos-workshop.mjs";
import { contestPresets } from "../module/elite/contest-rules.mjs";

const NS = "warhammer-dbc";

function mockActor(...items) {
  const system = {
    race: "drukhari", alignment: "heretic", size: 0, skills: {}, groupSkills: {},
    fatigue: { value: 0 }, wounds: { max: 20, value: 20 }, fate: { max: 5, value: 5 },
    psyker: { rating: 4 }, corruption: { value: 0 }, insanity: { value: 0 },
    characteristics: Object.fromEntries("ws bs s t ag int per wp fel inf".split(" ")
      .map(k => [k, { base: 50, improvement: 0, supernatural: 0 }]))
  };
  return { type: "character", system, items, isOwner: true, _source: { system: structuredClone(system) }, flags: {} };
}

test("1. Книги Аэльдари: ракеты, Фузионный Диск, цепное оружие, Агонатор, ЭМИ Заряд и 3 профиля Медузы", () => {
  const byName = (n) => AELDARI_WEAPONS.find(w => w.name === n);
  const propOf = (w, k) => w?.system?.weaponProps?.find(p => p.key === k);

  // Ракеты: Devastating (1)/(2) и ограничение только аэльдарским оружием
  for (const rName of [
    "Ракета: Солнечная Вспышка", "Ракета: Звёздный Выстрел", "Ракета: Звёздный Рой",
    "Ракета: Моновыстрел", "Ракета: ЭМИ", "Ракета: Вибро"
  ]) {
    const r = byName(rName);
    assert.ok(r, rName);
    assert.match(r.system.description, /кроме аэльдарского/i, rName);
  }
  assert.equal(propOf(byName("Ракета: Звёздный Рой"), "devastating")?.rating, 1);
  assert.equal(propOf(byName("Ракета: Вибро"), "devastating")?.rating, 2);

  // Фузионный Диск: «бомбой»
  assert.match(byName("Граната: Фузионный Диск").system.description, /этой бомбой/i);

  // ЭМИ Заряд
  const hc = byName("Haywire Charge / ЭМИ Заряд");
  assert.ok(hc, "Haywire Charge / ЭМИ Заряд присутствует");
  assert.equal(hc.system.availability, 3);
  assert.equal(hc.system.weight, 5);
  assert.equal(propOf(hc, "haywire")?.rating, 15);

  // Обычное цепное оружие: реквизиция Друкхари
  for (const cn of ["Эльдарский Пилонож", "Эльдарский Пиломеч", "Эльдарская Пилокоса"]) {
    assert.match(byName(cn).system.description, /Друкхари могут реквизировать/i, cn);
  }

  // Агонатор (бывш. Агонайзер)
  assert.ok(byName("Агонатор"), "Агонатор присутствует в каталоге");
  assert.match(byName("Электрокоррозивный Хлыст").system.description, /напоминает Агонатор/);

  // Ровно 3 профиля Медузы (устаревшие Flash / Wave of Empathy / Emotional Explosion удалены)
  const meduWeapons = AELDARI_WEAPONS.filter(w => w.folder?.[2] === "Медуза");
  assert.equal(meduWeapons.length, 3);
  assert.deepEqual(meduWeapons.map(w => w.name), [
    "Глазная Вспышка / Eyeburst",
    "Эмпатия / Empathy",
    "Кома / Coma"
  ]);
  assert.equal(byName("Глазная Вспышка / Eyeburst").system.damage, "1d10");
  assert.equal(propOf(byName("Кома / Coma"), "concussive")?.rating, 0);
});

test("2. Книги Аэльдари: арсенал Друкхари, Плод Медузы, Гемункул, Вайверна и Алхимик", () => {
  const alch = ARCHETYPES.drAlchemist;
  assert.match(JSON.stringify(alch), /бросается один бросок на все характеристики/i);

  const wyv = AELDARI_BEASTS_RAW.find(b => /Вайверна/i.test(b.ru || ""));
  assert.ok(wyv, "Вайверна найдена");
  assert.match(JSON.stringify(wyv), /\+2 бPR/);

  const lab = DRUKHARI_GEAR.find(g => /Haemonculus Laboratory/i.test(g.name));
  assert.equal(lab.system.availability, 4);
  assert.match(CRAFT_TOOLS.find(t => t.key === "haemLab").note, /R4/);

  const trap = DRUKHARI_GEAR.find(g => /Soul-Trap/i.test(g.name));
  assert.equal(trap.system.availability, 2);

  const resDev = DRUKHARI_GEAR.find(g => /Resonance Device/i.test(g.name));
  assert.ok(resDev, "Resonance Device / Резонанс Устройство добавлено");
  assert.equal(resDev.system.availability, 2);
  assert.equal(resDev.system.weight, 20);

  const fruit = DRUKHARI_CHEMISTRY.find(i => /Плод Медузы|Medusae Fruit/i.test(i.name));
  assert.ok(fruit, "Плод Медузы найден в DRUKHARI_CHEMISTRY");
  assert.match(JSON.stringify(fruit), /1d5 Раундов/);
  assert.match(JSON.stringify(fruit), /мин\. 1/);
  assert.match(JSON.stringify(fruit), /−40 на все действия|-40 на все действия|–40 на все действия/);

  assert.ok(HAEM_STAGES.length >= 6);
  assert.match(JSON.stringify(HAEM_STAGES), /30 рабов/);
  assert.match(JSON.stringify(HAEM_STAGES), /Певцом Кости/i);

  const meduActor = DRUKHARI_BESTIARY.find(b => b.name === "Медуза");
  assert.ok(meduActor, "Медуза найдена в бестиарии Друкхари");
  assert.equal(meduActor.system.psyker.class, "unbound");
  assert.equal(meduActor.system.psyker.rating, 4);
});

test("3. Автоматизация Друкхари: Гидрае (лимит A.b), Невидимые Нити (+3×F.b), Осколок Яда (10 доз), Медуза и конкурсы", async () => {
  // Гидрае: лимит шипов = A.b
  const glove = { id: "g1", name: "Перчатка Гидры", type: "weapon", system: { equipped: true } };
  const wych = mockActor({ id: "h1", name: "Hydrae / Гидрае", type: "talent", system: {} }, glove);
  wych.flags[NS] = { xenosHydra: { itemId: "h1", weaponId: "g1", count: 12 } };
  prepareCharacterData(wych);
  assert.equal(hydraState(wych)?.count, 5, "Шипы Гидрае ограничены A.b (5)");

  // Невидимые Нити: динамический бонус +3×F.b на соц. тесты
  const hier = mockActor({ id: "t1", name: "Invisible Threads / Невидимые Нити", type: "trait", system: {} });
  prepareCharacterData(hier);
  const mods = xenosTestMods(hier, { skillKey: "commerce", charKey: "fel" });
  const thr = mods.find(m => m.key === "xenos-threads");
  assert.ok(thr, "Модификатор Невидимых Нитей присутствует");
  assert.equal(thr.mod, 15, "+3 × F.b (5) = +15");

  // Осколок Яда: порог 10 доз (вместо 150)
  assert.equal(canDip({ type: "drug", system: { drugCategory: "poison", poisonVector: ["wound"], quantity: 9 } }), false);
  assert.equal(canDip({ type: "drug", system: { drugCategory: "poison", poisonVector: ["wound"], quantity: 10 } }), true);

  // Новые алиасы Ламии и Медузы
  assert.equal(xenosKey({ type: "trait", name: "Sister of Lhilitu / Сестра Лхилиту" }), "poisoner");
  assert.equal(xenosKey({ type: "talent", name: "Experiencing the Past / Переживание Прошлого" }), "past");
  assert.equal(xenosKey({ type: "talent", name: "Alien Consciousness / Чуждое Сознание" }), "alien");

  // Чуждое Сознание: нет иммунитета к Телепатии
  const medu = mockActor(
    { id: "e1", name: "Empath / Эмпат", type: "trait", system: {} },
    { id: "a1", name: "Alien Consciousness / Чуждое Сознание", type: "talent", system: {} }
  );
  assert.equal(ignoresTelepathy(medu, { flags: { [NS]: { psyCast: { discipline: "telepathy" } } } }), false);

  // Медуза: Eyeburst 1d10+2×бPR, Pen бPR + снятие Warp Weapon Материальным Крушением
  const wpns = await powerWeapons(medu, "medusa");
  assert.equal(wpns.length, 3);
  const fx = { notes: [], dmg: 0, pen: 0 };
  const entries = structuredClone(wpns[0].system.weaponProps);
  xenosAttack(medu, wpns[0], { isMelee: false, entries, fx });
  assert.equal(fx.dmg, 8);
  assert.equal(fx.pen, 4);
  assert.equal(entries.some(p => p.key === "warpWeapon"), true);

  // Конкурсы Бритвенного Танца и Ламийского Поцелуя
  const [razor] = contestPresets({ name: "Razor Dance / Бритвенный Танец" });
  assert.equal(razor?.left, "athletics.s+20");
  const [kiss] = contestPresets({ name: "Lhamaean Kiss / Ламийский Поцелуй" });
  assert.ok(kiss, "Пресет Ламийского Поцелуя найден");

  // Элитные архетипы: Медуза (6 талантов), Ламия (Сестра Лхилиту)
  const meduElite = ELITE_ARCHETYPES.find(e => e.name === "Медуза");
  assert.equal(meduElite.talents.length, 6);
  assert.ok(meduElite.talents.some(t => /Experiencing the Past/i.test(t[0])));
  const lhama = ELITE_ARCHETYPES.find(e => e.name === "Ламия");
  assert.ok(lhama.traits.some(t => /Sister of Lhilitu/i.test(t[0])));
});

test("4. Жабья Книга Псайкеров: психосилы, Индрари, Шаман Зверолюдей, Пси-Арканное оружие и геносемя", () => {
  // Психосилы
  const shades = TOAD_PSY_RAW.find(p => p[0] === "Betraying Shades / Оттенки Предательства");
  assert.ok(shades, "Betraying Shades найден");
  assert.match(shades[4].fx, /остаться с 1 Успехом/i);

  const pavane = TOAD_PSY_RAW.find(p => p[0] === "Pavane Of Slaanesh / Паване Слаанеш");
  assert.ok(pavane, "Pavane Of Slaanesh найден");
  assert.equal(pavane[4].test, -20);

  // Генератор Нуль-Поля Индрари (Good.Q: −1 Реакция)
  const indrari = TOAD_GEAR.find(g => /Indrari Null-Field Generator/i.test(g.name));
  assert.ok(indrari);
  assert.match(indrari.desc, /Противник теряет 1 реакцию/i);

  // Шаман Зверолюдей: примечание о Метке и Inf 70+
  const shaman = TOAD_ELITES.find(e => e.name === "Шаман Зверолюдей");
  assert.ok(shaman);
  assert.match(shaman.note || "", /Inf 70\+/i);

  // Пси-Арканное оружие (07_optional.md): Warp Weapon на Персофаге/Умофаге/Стеклянной, ракета/гранаты/экзотика
  const byName = (n) => AELDARI_WEAPONS.find(w => w.name === n);
  const propOf = (w, k) => w?.system?.weaponProps?.find(p => p.key === k);

  const pers = byName("Personality Phage / Персофаг");
  assert.equal(pers.system.weaponClass, "launcher");
  assert.equal(pers.system.weaponType, "rocket");
  assert.ok(propOf(pers, "warpWeapon"), "Персофаг имеет Warp Weapon");
  assert.match(pers.system.description, /Пси-арканное оружие:/);

  const mind = byName("Mindphage / Умофаг");
  assert.equal(mind.system.weaponClass, "thrown");
  assert.equal(mind.system.weaponType, "grenade");
  assert.ok(propOf(mind, "warpWeapon"), "Умофаг имеет Warp Weapon");

  const glass = byName("Glass-Walled / Стеклянная");
  assert.equal(glass.system.weaponClass, "thrown");
  assert.equal(glass.system.weaponType, "grenade");
  assert.ok(propOf(glass, "warpWeapon"), "Стеклянная граната имеет Warp Weapon");

  const whip = byName("Neural Whip / Нейронный Хлыст");
  assert.equal(whip.system.weaponType, "exotic");
  assert.match(whip.system.description, /Пси-арканное оружие:/);

  // Новые геносемена в LEGIONS: Кровавые Вороны (BR), Красные Скорпионы (RS) и опциональный Серые Рыцари (gk-toad)
  const br = LEGIONS.find(l => l.id === "BR");
  assert.ok(br && br.name === "Кровавые Вороны");
  assert.equal(br.curseChoices.length, 6);
  const brFx = resolveCultureFx("BR");
  assert.equal(cultureCat("skill", "Stealth", "", brFx), "ally");
  assert.equal(cultureCat("skill", "Charm", "", brFx), "enemy");

  const rs = LEGIONS.find(l => l.id === "RS");
  assert.ok(rs && rs.name === "Красные Скорпионы");
  assert.match(rs.geneseed, /Corrosive \(4\)/);
  const rsFx = resolveCultureFx("RS");
  assert.equal(cultureCat("skill", "Stealth", "", rsFx), "enemy");

  const gk = LEGIONS.find(l => l.id === "GK");
  assert.ok(gk && gk.chapters.some(c => c.id === "gk-toad"));
  const gkToadFx = resolveCultureFx("GK", "gk-toad");
  assert.equal(cultureCat("skill", "Forbidden Lore", "Daemons", gkToadFx), "ally");
  assert.equal(cultureCat("skill", "Stealth", "", gkToadFx), "enemy");
});

test("5. Враньи Духи: убран штраф −2 к Очкам Судьбы, добавлен штраф −20 к Ярости и автоматизация тестов W", () => {
  const crow = AELDARI_CORSAIR_BANDS.find(b => b.id === "crowSpirits");
  assert.ok(crow, "Враньи Духи присутствуют в каталоге корсарских банд");
  assert.doesNotMatch(crow.special, /–2 к Очкам Судьбы|-2 к Очкам Судьбы/);
  assert.match(crow.special, /штраф –20 на сопротивление входу в Ярость/);

  const bundle = computeAeldariOriginBundle({
    raceKey: "azuriane",
    aelWorld: "ultwe",
    aelBand: "crowSpirits"
  });
  assert.equal(bundle.fateMod, 0, "Враньи Духи больше не снижают Очки Судьбы");

  const actor = mockActor();
  actor.system.race = "azuriane";
  actor.system.world = "ultwe";
  actor.system.band = "crowSpirits";
  actor.system.fate = { base: 3, max: 3, value: 3, burned: 0 };
  actor._source.system = structuredClone(actor.system);
  prepareCharacterData(actor);
  assert.equal(actor.system.fate.max, 3, "Производный fate.max не режется на −2");
  assert.equal(hasCrowSpirits(actor), true);

  const wpMods = xenosTestMods(actor, { charKey: "wp" });
  assert.equal(wpMods.find(m => m.key === "xenos-crow-frenzy")?.mod, -20);
  assert.equal(wpMods.find(m => m.key === "xenos-crow-mind")?.mod, 60);
  assert.match(wpMods.find(m => m.key === "xenos-crow-note")?.note || "", /Daemonic Presence/);

  // Работает и по черте «Не Оставляя Свидетелей» без system.band
  const byTrait = mockActor({ id: "t-crow", type: "trait", name: "Не Оставляя Свидетелей", system: {} });
  assert.equal(hasCrowSpirits(byTrait), true);
  assert.equal(xenosTestMods(byTrait, { charKey: "wp" }).find(m => m.key === "xenos-crow-frenzy")?.mod, -20);
});

test("6. Элитные архетипы Мандрагор: Daemonic (6), Multiple Arms (+2), Tribe Leader, новый Холод Тьмы и не-стак абсолютного Daemonic", () => {
  for (const name of ["Ночной Демон", "Житель Бездны", "Избиратель Плоти", "Скорбные Пасти", "Тенеткач"]) {
    const e = ELITE_ARCHETYPES.find(x => x.name === name);
    assert.ok(e, name);
    assert.ok(e.traits.some(t => /^Daemonic \(6\)/i.test(t[0])), `${name}: Daemonic (6)`);
    assert.ok(e.traits.some(t => /^Multiple Arms \(\+2\)/i.test(t[0])), `${name}: Multiple Arms (+2)`);
  }

  const night = ELITE_ARCHETYPES.find(x => x.name === "Ночной Демон");
  assert.ok(night.traits.some(t => /Tribe Leader \/ Лидер Племени/.test(t[0])));
  assert.ok(!night.traits.some(t => /The Exalted Mandrake/.test(t[0])));
  const coldTal = night.talents.find(t => /The Cold of Darkness/.test(t[0]));
  assert.match(coldTal[3], /6 метров.*T\+10/s);
  assert.match(coldTal[3], /не даёт последний уровень усталости/i);
  assert.match(night.talents.find(t => /Skulls to the Throne/.test(t[0]))[3], /не более Inf персонажа черепов/i);
  assert.match(night.talents.find(t => /Darkness is Our Home/.test(t[0]))[3], /уменьшенный вдвое бонус/i);
  assert.match(night.talents.find(t => /Freeze the Blood/.test(t[0]))[3], /E\(Fl\)/);

  const abyss = ELITE_ARCHETYPES.find(x => x.name === "Житель Бездны");
  assert.ok(abyss.traits.some(t => /^Conductor of Dark Energy/.test(t[0])));
  assert.ok(abyss.traits.some(t => /^Kingdom of Darkness/.test(t[0])));
  assert.equal(xenosKey({ type: "trait", name: "Conductor of Dark Energy / Проводник Тёмной Энергии" }), "conductor");
  assert.equal(xenosKey({ type: "trait", name: "Tribe Leader / Лидер Племени" }), "tribeLeader");

  // Новый Холод Тьмы: 6/9/12/15 м, T+10/+0/−10/−20, фиксированно +2 усталости, без завесы
  assert.deepEqual(coldProfile(1), { rank: 0, radius: 6, mod: 10, fatigue: 2, damage: "1d5", noLastFatigue: true });
  assert.deepEqual(coldProfile(4), { rank: 3, radius: 15, mod: -20, fatigue: 2, damage: "2d5+3", noLastFatigue: true });
  const coldActor = mockActor({ id: "c1", type: "talent", name: "The Cold of Darkness / Холод Тьмы", system: {} });
  assert.match(coldSummary(coldActor), /6 м · T\+10 · Усталость \+2 \(не последняя\)/);

  // Абсолютные Daemonic (3) + Daemonic (6) берут максимум (6), не 9; аддитивный Daemonic (+2) складывается → 8
  const mdrk = mockActor(
    { id: "d1", type: "trait", name: "Daemonic (3) / Демонический (3)", system: { rating: 3, effects: { charBonusStat: "t", charBonusValue: 3 } } },
    { id: "d2", type: "trait", name: "Daemonic (6) / Демонический", system: { rating: 6, effects: { charBonusStat: "t", charBonusValue: 6 } } }
  );
  prepareCharacterData(mdrk);
  assert.equal(mdrk.system.daemonicTb, 6, "Daemonic (3) + Daemonic (6) = 6 (максимум абсолютных)");
  assert.equal(mdrk.system.characteristics.t.bonus, 11, "T.b = 5 + 6 = 11");

  mdrk.items.push({ id: "d3", type: "trait", name: "Daemonic (+2) / Демонический", system: { rating: 2, effects: { charBonusStat: "t", charBonusValue: 2 } } });
  prepareCharacterData(mdrk);
  assert.equal(mdrk.system.daemonicTb, 8, "Daemonic (6) + Daemonic (+2) = 8");

  // Долг заказчика по Tribe Leader временно снимает Daemonic
  mdrk.items.push({ id: "tl1", type: "trait", name: "Tribe Leader / Лидер Племени", system: {}, flags: { [NS]: { xenosDebt: true } } });
  prepareCharacterData(mdrk);
  assert.equal(mdrk.system.daemonicTb, 0, "Непогашенный долг Лидера Племени обнуляет Daemonic");
  assert.equal(mdrk.system.characteristics.t.bonus, 5, "T.b возвращается к базовому 5 без Daemonic");
});
