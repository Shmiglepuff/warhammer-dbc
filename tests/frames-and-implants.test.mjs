import test from "node:test";
import assert from "node:assert/strict";

import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { IMPLANT_LIBRARY } from "../module/constants/implants.mjs";
import { classifyImplant } from "../module/constants/body-map.mjs";
import {
  MECHANICUS_FRAME_DEFS,
  bumpImplantQuality,
  identifyMechanicusFrame,
  implantMech,
  resolveActorFrameState,
  resolveImplantEffects
} from "../module/constants/implant-mechanics.mjs";
import { talentAffinityCat } from "../module/constants/advancement.mjs";
import { effectiveNimble } from "../module/helpers/physiology.mjs";
import { evaluateTechIron } from "../module/helpers/tech-iron.mjs";
import {
  computeActorCyberDefense,
  computeNoosphereUpkeep,
  computePotentiaCoilBaseCharges,
  evaluateInfoWarding,
  evaluateOpposedCyberHack
} from "../module/helpers/noosphere-hacking.mjs";
import { computeTechUpkeepSummary, resolveTechCastPreview } from "../module/helpers/tech-preview.mjs";
import { collectItemSkillBonuses } from "../module/combat/armor-mods.mjs";
import {
  buildSurgeonCatalogView,
  mergeImplantCatalog,
  planFrameInstallTransition,
  prepareImplantCreationData
} from "../module/apps/surgeon-catalog.mjs";
import { buildBioscan } from "../module/sheets/bioscan.mjs";
import { applyActiveBuffsContext } from "../module/sheets/helpers/active-buffs.mjs";

function makeActor(items = [], overrides = {}) {
  const sys = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  for (const ck of Object.keys(sys.characteristics)) {
    sys.characteristics[ck].base = 40;
    sys.characteristics[ck].advance = 0;
    sys.characteristics[ck].improvement = 0;
    sys.characteristics[ck].supernatural = 0;
  }
  sys.wounds.max = 12;
  sys.wounds.value = 12;
  sys.isTechpriest = true;
  if (overrides.system) Object.assign(sys, overrides.system);
  const itemObjs = items.map((it, idx) => {
    const flags = structuredClone(it.flags || {});
    if (it._installed !== undefined) {
      flags["warhammer-dbc"] = { ...(flags["warhammer-dbc"] || {}), installed: Boolean(it._installed) };
    }
    if (it._techActive !== undefined) {
      flags["warhammer-dbc"] = { ...(flags["warhammer-dbc"] || {}), techActive: Boolean(it._techActive) };
    }
    if (it._bodySide) {
      flags["warhammer-dbc"] = { ...(flags["warhammer-dbc"] || {}), bodySide: it._bodySide };
    }
    return {
      id: it.id || `it${idx}`,
      _id: it.id || `it${idx}`,
      type: it.type || "implant",
      name: it.name,
      img: it.img || "icons/svg/item-bag.svg",
      system: structuredClone(it.system || {}),
      flags,
      getFlag(ns, key) { return this.flags?.[ns]?.[key]; }
    };
  });
  const col = Object.assign([...itemObjs], {
    contents: itemObjs,
    get(id) { return itemObjs.find(x => x.id === id) || null; },
    filter(fn) { return itemObjs.filter(fn); },
    find(fn) { return itemObjs.find(fn); },
    some(fn) { return itemObjs.some(fn); }
  });
  return {
    id: overrides.id || "act1",
    name: overrides.name || "Magos Test",
    type: "character",
    isOwner: true,
    system: sys,
    _source: { system: structuredClone(sys) },
    items: col,
    effects: [],
    flags: structuredClone(overrides.flags || {}),
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; }
  };
}

function libClone(namePart, extra = {}) {
  const found = IMPLANT_LIBRARY.find(i => i.name.toLowerCase().includes(namePart.toLowerCase()));
  assert.ok(found, `Имплант «${namePart}» должен существовать в IMPLANT_LIBRARY`);
  const copy = structuredClone(found);
  if (extra.quality) copy.system.quality = extra.quality;
  return { ...copy, _installed: true, ...extra };
}

test("1. Все 10 фреймов Механикум (включая Reductor) присутствуют, чисты и классифицируются как fullbody", () => {
  const expectedFrames = Object.keys(MECHANICUS_FRAME_DEFS);
  assert.equal(expectedFrames.length, 10);

  for (const fid of expectedFrames) {
    const def = MECHANICUS_FRAME_DEFS[fid];
    const doc = IMPLANT_LIBRARY.find(i => identifyMechanicusFrame(i) === fid);
    assert.ok(doc, `Фрейм ${def.en} / ${def.ru} должен быть в IMPLANT_LIBRARY`);
    assert.equal(classifyImplant(doc.name, doc.system?.installed, doc.system?.category)?.kind, "fullbody", `${doc.name} -> fullbody`);
    assert.ok(implantMech(doc.name, doc.system?.category)?.frame === fid, `${doc.name} должен иметь запись в IMPLANT_MECH`);
    assert.doesNotMatch(doc.system.description, /на 1 \.|генерацию на 1 в Ход|\+5 к максимуму и \+5 к максимуму| Фреймы$| Прочие$/, `${doc.name}: без обрезанных иконок и хвостов`);
  }
});

test("2. Фрейм Максимус: +5⚙ макс., +5⚡ макс., Nimble(10), Unnatural T(+2), +10 Ран, Размер 1 и +1 Качество аугметики", () => {
  const coil = libClone("Potentia Coil", { quality: "common" });
  const cranial = libClone("Cranial Armour", { quality: "good" });
  const uplink = libClone("Noospheric Uplink", { quality: "common" });
  const emitter = libClone("Noospheric Emitters", { quality: "common" });
  const maximus = libClone("Maximus / Максимус");

  const actor = makeActor([coil, cranial, uplink, emitter, maximus]);
  prepareCharacterData(actor);

  // Базовая I = 40 (I.b = 4): с Максимусом max Когниции = 4 + 5 = 9
  assert.equal(actor.system.cognition.max, 9);
  // Potentia Coil Comm.Q → Good.Q (+5⚡ базовых от катушки) + 5⚡ от Максимуса = 10⚡
  assert.equal(computePotentiaCoilBaseCharges(actor), 5);
  assert.equal(actor.system.energy.maxTotal, 10);
  // Nimble (10), Unnatural T (+2), +10 Ран, Размер >= 1
  assert.equal(effectiveNimble(actor).value, 10);
  assert.equal(actor.system.nimble.value, 10);
  assert.equal(actor.system.characteristics.t.bonus, 6);
  assert.equal(actor.system.wounds.max, 22);
  assert.ok(actor.system.sizeTotal >= 1);
  // Cranial Armour Good.Q → Best.Q (+2 AP в голову)
  assert.equal(actor.system.absorption.armorOnly.head, 2);
  // Noospheric Uplink Comm.Q → Good.Q (+5) и Железо Comm.Q → Good.Q (+5)
  assert.equal(actor.system.noosphere.uplink.quality, "good");
  assert.equal(actor.system.noosphere.uplink.testMod, 5);
  assert.equal(evaluateTechIron(actor, "Noospheric Emitters").ironMod, 5);
  assert.equal(bumpImplantQuality("poor", 1), "common");
  assert.equal(bumpImplantQuality("best", 1), "best");
});

test("3. Лексмеханик: +1⚙/Ход, −2⚡ макс., −3 Раны, −2 T.b; под Максимусом штрафы сняты, +1⚙/Ход сохранён", () => {
  const coil = libClone("Potentia Coil", { quality: "common" }); // 3⚡
  const lex = libClone("Lexmechanic / Лексмеханик");

  const solo = makeActor([coil, lex]);
  prepareCharacterData(solo);
  assert.equal(solo.system.cognition.regen, 3); // ceil(4/2)=2 + 1
  assert.equal(solo.system.energy.maxTotal, 1); // 3 - 2
  assert.equal(solo.system.wounds.max, 9);      // 12 - 3
  assert.equal(solo.system.absorption.body, 2); // T.b 4 - 2

  const withMax = makeActor([coil, lex, libClone("Maximus / Максимус")]);
  prepareCharacterData(withMax);
  assert.equal(withMax.system.cognition.regen, 3); // +1⚙ сохранён
  assert.equal(withMax.system.energy.maxTotal, 10); // Coil Good(5) + Maximus(5), −2 снято
  assert.equal(withMax.system.wounds.max, 22);      // 12 + 10, −3 снято
  assert.equal(withMax.system.absorption.body, 6);  // T.b 6 (Unnatural T +2), −2 снято
});

test("4. Эксплоратор: активен по умолчанию (+2 SPD, +30 Awareness, −1⚙/Ход, −20 Комп.), отключается тумблером и чистится Максимусом", () => {
  const expOn = makeActor([libClone("Explorator / Эксплоратор")]);
  prepareCharacterData(expOn);
  assert.equal(expOn.system.traitSpeedMod, 2);
  assert.equal(expOn.system.skills.awareness.miscBonus, 30);
  assert.equal(expOn.system.cognition.regen, 1); // 2 - 1
  assert.equal(expOn.system.techCompBonus, -20);
  const condMove = collectItemSkillBonuses(expOn, { skillKey: "athletics" });
  assert.ok(condMove.condMods.some(m => m.value === 20 && /Эксплоратор/.test(m.source)));

  const expOff = makeActor([libClone("Explorator / Эксплоратор", { _techActive: false })]);
  prepareCharacterData(expOff);
  assert.equal(expOff.system.traitSpeedMod, 0);
  assert.equal(expOff.system.skills.awareness.miscBonus, 0);
  assert.equal(expOff.system.cognition.regen, 2);
  assert.equal(expOff.system.techCompBonus, 0);

  const expMax = makeActor([libClone("Explorator / Эксплоратор"), libClone("Maximus / Максимус")]);
  prepareCharacterData(expMax);
  assert.equal(expMax.system.traitSpeedMod, 2);
  assert.equal(expMax.system.skills.awareness.miscBonus, 30);
  assert.equal(expMax.system.cognition.regen, 2);
  assert.equal(expMax.system.techCompBonus, 0);
});

test("5. Технопровидец: +2 AP тело/руки/ноги, +1 рейтинг Славословий (не Кибертеургии) и +1⚙ Ноотеургия/Аниматеургия", () => {
  const slavoNoo = {
    id: "tp1", type: "techPower", name: "Славословие Ноо",
    system: { discipline: "nootheurgy", miracleType: "slavoslovie", compiled: true, rating: 2 }
  };
  const slavoCyb = {
    id: "tp2", type: "techPower", name: "Славословие Кибер",
    system: { discipline: "cybertheurgy", miracleType: "slavoslovie", compiled: true, rating: 2 }
  };
  const nooCast = {
    discipline: "nootheurgy", miracleType: "miracle", cognitionCost: 2, energyCost: 0, testSkill: "techUse"
  };

  const eng = makeActor([libClone("Engineseer / Технопровидец"), slavoNoo, slavoCyb]);
  prepareCharacterData(eng);
  assert.equal(eng.system.absorption.armorOnly.head, 0);
  assert.equal(eng.system.absorption.armorOnly.body, 2);
  assert.equal(eng.system.absorption.armorOnly.rightArm, 2);
  assert.equal(eng.system.absorption.armorOnly.leftLeg, 2);

  // Славословие Ноотеургии: рейтинг 2 → 3 → ceil(3/2)=2; Кибертеургии: рейтинг 2 → ceil(2/2)=1 → итого 3
  const up = computeTechUpkeepSummary(eng);
  assert.equal(up.cogSlavo, 3);
  const castPrev = resolveTechCastPreview(eng, nooCast);
  assert.equal(castPrev.cogCost, 3); // 2 + 1⚙

  // Под Максимусом штрафы Технопровидца снимаются
  const engMax = makeActor([libClone("Engineseer / Технопровидец"), libClone("Maximus / Максимус"), slavoNoo, slavoCyb]);
  assert.equal(computeTechUpkeepSummary(engMax).cogSlavo, 2);
  assert.equal(resolveTechCastPreview(engMax, nooCast).cogCost, 2);
});

test("6. Ремесленник: −1 SPD, −10 Уклонение, Бег = Натиск, Инфограждение без деления Успехов пополам", () => {
  const art = makeActor([libClone("Artisan / Ремесленник")]);
  art.system.skills.techUse.rank = "trained"; // +10 -> total 50
  prepareCharacterData(art);
  assert.equal(art.system.traitSpeedMod, -1);
  assert.equal(art.system.skills.dodge.miscBonus, -10);
  assert.equal(art.system.movement.run, art.system.movement.charge);

  const targetItem = { name: "Болтер", type: "weapon", system: { cyber: {} } };
  const ward = evaluateInfoWarding({ actor: art, item: targetItem, rollValue: 20 });
  assert.equal(ward.success, true);
  assert.equal(ward.rawDos, 4);
  assert.equal(ward.wardRating, 4, "Ремесленник НЕ делит Успехи Инфограждения пополам");

  // Под Максимусом штрафы движения и Уклонения сняты, бонус Инфограждения сохранён
  const artMax = makeActor([libClone("Artisan / Ремесленник"), libClone("Maximus / Максимус")]);
  artMax.system.skills.techUse.rank = "trained";
  prepareCharacterData(artMax);
  assert.equal(artMax.system.traitSpeedMod, 0);
  assert.equal(artMax.system.skills.dodge.miscBonus, 0);
  assert.ok(artMax.system.movement.run > artMax.system.movement.charge);
  assert.equal(evaluateInfoWarding({ actor: artMax, item: targetItem, rollValue: 20 }).wardRating, 4);
});

test("7. Доминус: +1/3/2/2 AP, −20 A пешком (снимается ногами Гусеницы или Максимусом), Cybernetic Excellence дружественный", () => {
  const dom = makeActor([libClone("Dominus / Доминус")]);
  prepareCharacterData(dom);
  assert.equal(dom.system.absorption.armorOnly.head, 1);
  assert.equal(dom.system.absorption.armorOnly.body, 3);
  assert.equal(dom.system.absorption.armorOnly.leftArm, 2);
  assert.equal(dom.system.absorption.armorOnly.rightLeg, 2);
  assert.equal(dom.system.characteristics.ag.total, 20); // 40 - 20
  assert.equal(talentAffinityCat(["tech", "toughness"], ["ws"], null, dom, "", { name: "Cybernetic Excellence / Кибернетическое Совершенство" }), "ally");

  const domTracked = makeActor([libClone("Dominus / Доминус"), libClone("Bionic Leg (Tracked)")]);
  prepareCharacterData(domTracked);
  assert.equal(domTracked.system.characteristics.ag.total, 40);
});

test("8. Редуктор (+1 Размер без прироста SPD) и Ксенарит (бесплатная Ксеноосфера и дружественное Exotic Weapon ксено)", () => {
  const baseActor = makeActor([]);
  prepareCharacterData(baseActor);

  const red = makeActor([libClone("Reductor / Редуктор")]);
  prepareCharacterData(red);
  assert.equal(red.system.sizeTotal, baseActor.system.sizeTotal + 1);
  assert.equal(red.system.movement.move, baseActor.system.movement.move, "Редуктор НЕ увеличивает SPD от +1 Размера");

  const xen = makeActor([libClone("Xenarite / Ксенарит")], { system: { noosphere: { connected: true, env: "xenoosphere" } } });
  const up = computeNoosphereUpkeep(xen);
  assert.equal(up.total, 0);
  assert.equal(up.xenariteFreeXeno, true);
  assert.equal(talentAffinityCat(["weaponSkill"], [], null, xen, "", { name: "Exotic Weapon Training (Eldar)" }), "ally");
});

test("9. Не-фреймовые импланты: Abeyant, Skitarii War Plate 1⚡, Bionic/Flesh-Crafted Leg, Flesh Furnace, Scourge Wings, Firewall, body-map", () => {
  // Abeyant
  const abGood = makeActor([libClone("Abeyant / Абейянт", { quality: "good" })]);
  prepareCharacterData(abGood);
  assert.equal(abGood.system.movement.flyer.spd, 6);
  assert.equal(abGood.system.sizeTotal, 1);
  assert.equal(abGood.system.techCompBonus, 20);
  assert.equal(abGood.system.cognition.regen, 4); // 2 + 2

  const abOff = makeActor([libClone("Abeyant / Абейянт", { quality: "good", _techActive: false })]);
  prepareCharacterData(abOff);
  assert.equal(abOff.system.movement.flyer, undefined);
  assert.equal(abOff.system.techCompBonus, 0);
  assert.equal(abOff.system.cognition.regen, 2);

  // Skitarii War Plate → Potentia Coil 1⚡
  const skit = makeActor([libClone("Skitarii War Plate")]);
  prepareCharacterData(skit);
  assert.equal(computePotentiaCoilBaseCharges(skit), 1);
  assert.equal(skit.system.energy.maxTotal, 1);

  // Bionic Leg Poor.Q (−1 SPD) & Flesh-Crafted Arm/Leg (+1 T.b limb soak & Poor.Q −1 SPD)
  const poorLeg = libClone("Bionic Leg (Standard)", { quality: "poor" });
  assert.equal(resolveImplantEffects(poorLeg).speedMod, -1);

  const fleshArm = libClone("Flesh-Crafted Arm", { _bodySide: "left" });
  const fleshLeg = libClone("Flesh-Crafted Leg", { quality: "poor", _bodySide: "right" });
  const drukh = makeActor([fleshArm, fleshLeg]);
  prepareCharacterData(drukh);
  assert.equal(drukh.system.absorption.leftArm, 5);  // T.b 4 + 1
  assert.equal(drukh.system.absorption.rightLeg, 5); // T.b 4 + 1
  assert.equal(drukh.system.traitSpeedMod, -1);

  // Poor.Q penalties: Ranger Visors, Aggression Module, Scapuli Superior, Mind Companion
  assert.equal(resolveImplantEffects(libClone("Ranger Visors", { quality: "poor" })).charValueBonuses.int, -10);
  assert.equal(resolveImplantEffects(libClone("Aggression Module", { quality: "poor" })).charValueBonuses.int, -10);
  assert.deepEqual(resolveImplantEffects(libClone("Scapuli Superior", { quality: "poor" })).charValueBonuses, { per: -10, fel: -10 });
  assert.deepEqual(resolveImplantEffects(libClone("Mind Companion", { quality: "poor" })).charValueBonuses, { int: -5, wp: -5, per: -5 });

  // Flesh Furnace Compensator gated by toggle
  const ffOff = makeActor([libClone("Flesh Furnace", { _techActive: false })]);
  prepareCharacterData(ffOff);
  assert.equal(ffOff.system.techCompBonus, 0);
  const ffOn = makeActor([libClone("Flesh Furnace", { _techActive: true })]);
  prepareCharacterData(ffOn);
  assert.equal(ffOn.system.techCompBonus, 10);

  // Drukhari Scourge Wings Flyer
  const plainWings = makeActor([libClone("Wings / Крылья")]);
  prepareCharacterData(plainWings);
  assert.equal(plainWings.system.movement.flyer.spd, 8);

  const scourge = makeActor([
    libClone("Hollow Bones / Полые Кости"),
    libClone("Modified Muscles / Модифицированные Мышцы"),
    libClone("Wings of a Hawk / Крылья Ястреба"),
    libClone("Feathers of a Hawk / Перья Ястреба")
  ]);
  prepareCharacterData(scourge);
  // Ag=40 (agBonus=4) + 2 (air Unn A) + 4 (Wings) + 2 (Hawk Wings) + 2 (Hawk Feathers) = 14
  assert.equal(scourge.system.movement.flyer.spd, 14);

  // Noospheric Firewall defense bonus
  const attacker = makeActor([libClone("Noospheric Uplink")]);
  const defender = makeActor([libClone("Noospheric Uplink"), libClone("Noospheric Firewall", { quality: "best" })]);
  prepareCharacterData(attacker);
  prepareCharacterData(defender);
  assert.equal(computeActorCyberDefense(defender).noosphericFirewallMod, 20);
  const hack = evaluateOpposedCyberHack({
    attacker,
    defenderActor: defender,
    methodKey: "numericaDominion",
    attackerRoll: 15,
    defenderRoll: 35
  });
  // Defender Tech-Use = 40 - 20 = 20 + 20 (Best Firewall) = 40 -> roll 35 succeeds!
  assert.equal(hack.defenderThreshold, 40);
  assert.equal(hack.defenderRollDos, 1);

  // Body-map classifications
  assert.equal(classifyImplant("Manipulus Motive Banks / Мотивные Банки Манипулюс", "", "mechEnergy")?.kind, "heart");
  assert.equal(classifyImplant("Gordii Collector / Гордийский Коллектор", "", "mechEnergy")?.kind, "heart");
  assert.equal(classifyImplant("EFM Circuits / ЭФМ Цепи", "", "mechFocus")?.kind, "skeleton");
  assert.equal(classifyImplant("Enzyme Vat / Ферментный Чан", "", "bioimplant")?.kind, "torso");
  assert.equal(classifyImplant("Reductor / Редуктор", "", "mechanicus")?.kind, "fullbody");
});

test("10. Хирургеон, Био-Скан и Активные Баффы: поиск ё/е, фильтр Фреймы, своп фреймов, stale-pack backfill, RU-имена и пассивные чипы", () => {
  const catalog = mergeImplantCatalog({ libraryDocs: IMPLANT_LIBRARY });

  // Поиск «ё» vs «е»
  const lungsView = buildSurgeonCatalogView({ actorItems: [], catalog, query: "легкие" });
  assert.ok(lungsView.items.some(i => /Bionic Lungs/i.test(i.name)), "Поиск «легкие» находит «Бионические Лёгкие»");

  // Фильтр «Фреймы»
  const framesView = buildSurgeonCatalogView({ actorItems: [], catalog, category: "frames" });
  assert.equal(framesView.items.length, 10, "Фильтр «Фреймы» показывает все 10 фреймов");

  // Своп фреймов и наложение Максимуса
  const lexItem = { ...libClone("Lexmechanic / Лексмеханик"), id: "f1", flags: { "warhammer-dbc": { installed: true } } };
  const swapArt = planFrameInstallTransition([lexItem], "Artisan / Ремесленник");
  assert.deepEqual(swapArt.toExtract.map(i => i.id), ["f1"]);

  const overlayMax = planFrameInstallTransition([lexItem], "Maximus / Максимус");
  assert.equal(overlayMax.toExtract.length, 0, "Максимус сохраняет совместимый базовый фрейм Лексмеханика");

  const facItem = { ...libClone("Factor / Фактор"), id: "f2", flags: { "warhammer-dbc": { installed: true } } };
  const badOverlay = planFrameInstallTransition([facItem], "Maximus / Максимус", { actorRace: "astartes" });
  assert.deepEqual(badOverlay.toExtract.map(i => i.id), ["f2"]);
  assert.ok(badOverlay.warnings.length >= 2);

  // Stale-pack backfill в prepareImplantCreationData
  const staleLex = {
    name: "Lexmechanic / Лексмеханик",
    type: "implant",
    system: {
      category: "mechanicus",
      effect: "Фрейм Лексмеханика создан для обработки больших массивов данных",
      description: "уменьшает максимум на 2",
      effects: {}
    }
  };
  const canonLex = IMPLANT_LIBRARY.find(i => /Lexmechanic/i.test(i.name));
  const prepared = prepareImplantCreationData(staleLex, { canonicalFallback: canonLex });
  assert.equal(prepared.system.effects.woundsBonus, -3);
  assert.match(prepared.system.description, /максимум ⚡ на 2/);

  // Bio-Scan двуязычные имена с русской первой частью (Аэльдари)
  const scan = buildBioscan({
    uid: "t1",
    implants: [{ id: "e1", name: "Эльдарская Психокостяная Бионическая Рука / Eldar Wraithbone Bionic Arm", category: "bionic", installed: "рука" }]
  });
  const armGrp = scan.groups.find(g => g.key.startsWith("arm:"));
  assert.equal(armGrp?.items[0]?.name, "Эльдарская Психокостяная Бионическая Рука");

  // Active Buffs → passiveModItems показывает установленные импланты и фреймы с чипами
  const actor = makeActor([libClone("Maximus / Максимус"), libClone("Lexmechanic / Лексмеханик"), libClone("Synthmuscle", { quality: "common" })]);
  prepareCharacterData(actor);
  const ctx = {};
  applyActiveBuffsContext(ctx, actor, actor.system, actor.items);
  assert.ok(ctx.passiveModItems.some(p => /Maximus/i.test(p.name) && p.tags.includes("+5⚙ макс.")));
  assert.ok(ctx.passiveModItems.some(p => /Synthmuscle/i.test(p.name) && p.tags.some(t => /Unnatural S/.test(t))));
  assert.equal(resolveActorFrameState(actor).penaltiesNegated, true);
});
