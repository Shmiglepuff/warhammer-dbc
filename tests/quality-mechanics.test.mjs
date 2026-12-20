// tests/quality-mechanics.test.mjs
// Полная регрессионная проверка механики Качества (Craftsmanship) по всем книгам DoomBC:
//   • DoomBC_Core (стр. 165, 192, 227) — Империум / общая таблица + луки Draw + броня Max.A / Void;
//   • Книга Аэльдари (стр. 133–134) — 5 уровней (вкл. Arts.Q), стрелковое +1 Pen на Arts.Q, Руны Защиты, 2+ прицела;
//   • Книга Аэльдари: Ответвления (стр. 110–111) — Друкхари (5 уровней, стрелковое Arts.Q без +1 Pen, +1/+2/+3 AP);
//   • Книга Пустоты v.2 (стр. 64–65) — узлы кораблей (SP, фиксированные и выбираемые моды);
//   • Сквозное применение в mergeWeaponPropEntries, computeQualityPreview и buildDossierHtml (Арсенал).

import test from "node:test";
import assert from "node:assert/strict";

import {
  isDrukhariItem,
  isEldarItem,
  stampQualityOriginFlags,
  qualityEffects,
  qualityAcqMod,
  qualityListFor,
  applyDamageFormulaMod,
  computeQualityPreview,
  resolveQualityChoiceSpec,
  parseItemQualityVariantOptions,
  toggleQualityChoiceKey,
  applyQualityChoiceSelection,
  buildQualityChoicePayload,
  buildQualityChoiceUpdateData,
  buildQualityChatBlock
} from "../module/constants/quality.mjs";
import { sanitizeTradeLot } from "../module/apps/trade/store.mjs";
import { mergeWeaponPropEntries } from "../module/combat/weapon-mods.mjs";
import { buildDossierHtml } from "../module/sheets/character/picker-gear.mjs";

test("applyDamageFormulaMod аккуратно складывает бонусы качества с формулой урона", () => {
  assert.equal(applyDamageFormulaMod("5d5", 2), "5d5+2");
  assert.equal(applyDamageFormulaMod("1d10+3", 2), "1d10+5");
  assert.equal(applyDamageFormulaMod("1d10-1", 1), "1d10");
  assert.equal(applyDamageFormulaMod("1d10-3", 1), "1d10-2");
  assert.equal(applyDamageFormulaMod("2d10+2", -1), "2d10+1");
  assert.equal(applyDamageFormulaMod("1d10+S.b", 1), "1d10+S.b+1");
  assert.equal(applyDamageFormulaMod("", 2), "");
});

test("Вложенные папки Аэльдари (Азуриане → Рукопашное → Меч Гнева) распознаются и сохраняются при копировании", () => {
  const swordOfWrath = {
    type: "weapon",
    name: "Меч Гнева",
    folder: { name: "Силовое", folder: { name: "Рукопашное", folder: { name: "Азуриане", folder: null } } },
    system: {
      weaponClass: "melee",
      weaponType: "power",
      damage: "5d5",
      damageType: "energy",
      penetration: 8,
      range: 4,
      weight: 2,
      availability: 4,
      quality: "common",
      weaponProps: [
        { key: "arc", rating: 4, rating2: "3d10" },
        { key: "powerField" },
        { key: "reinforced" }
      ]
    }
  };

  assert.equal(isDrukhariItem(swordOfWrath), false);
  assert.equal(isEldarItem(swordOfWrath), true);
  assert.deepEqual(qualityListFor(swordOfWrath), ["poor", "common", "good", "best", "artisan"]);

  // Копируем на актёра без folder — stampQualityOriginFlags обязан сохранить eldar: true.
  const cloned = { type: "weapon", name: swordOfWrath.name, system: { ...swordOfWrath.system } };
  stampQualityOriginFlags(swordOfWrath, cloned);
  assert.equal(cloned.system.eldar, true);
  assert.equal(cloned.system.drukhari, false);
  assert.equal(isEldarItem(cloned), true);

  // Best.Q по Книге Аэльдари (стр. 134): +10 тесты, +2 Dmg (5d5+2), +1 Pen (9), Step By Step ИЛИ Dueling Weapon.
  const prevBest = computeQualityPreview(cloned, "best");
  assert.equal(prevBest.weapon.effDamage, "5d5+2");
  assert.equal(prevBest.weapon.effPen, 9);
  assert.equal(prevBest.weapon.testMod, 10);
  assert.deepEqual(prevBest.weapon.grantsPropChoice, ["stepByStep", "duelingWeapon"]);
  assert.equal(qualityAcqMod("best", cloned), -30);

  // Arts.Q по Книге Аэльдари (стр. 134): +15 тесты, +2 Dmg (5d5+2), +2 Pen (10), Step By Step И Dueling Weapon.
  const prevArts = computeQualityPreview(cloned, "artisan");
  assert.equal(prevArts.weapon.effDamage, "5d5+2");
  assert.equal(prevArts.weapon.effPen, 10);
  assert.equal(prevArts.weapon.testMod, 15);
  assert.deepEqual(prevArts.weapon.grantsProps, ["stepByStep", "duelingWeapon"]);
  assert.equal(qualityAcqMod("artisan", cloned), -70);
});

test("Друкхари и Аэльдари стрелковое Arts.Q: +4 Над., +2 Dmg, +1 Pen и 5 прицелов (актуальные книги)", () => {
  const splinterRifle = {
    type: "weapon",
    name: "Осколочная Винтовка",
    system: { weaponClass: "basic", weaponType: "splinter", damage: "1d10+2", penetration: 2, drukhari: true, quality: "artisan" }
  };
  const shurikenCatapult = {
    type: "weapon",
    name: "Сюрикеновая Катапульта",
    system: { weaponClass: "basic", weaponType: "shuriken", damage: "1d10+4", penetration: 4, eldar: true, quality: "artisan" }
  };

  const dru = qualityEffects(splinterRifle).auto;
  const eld = qualityEffects(shurikenCatapult).auto;

  assert.equal(dru.reliabilityMod, 4);
  assert.equal(dru.damageMod, 2);
  assert.equal(dru.penMod, 1, "У Друкхари стрелковое Arts.Q даёт +1 Pen по актуальной книге Ответвлений");
  assert.equal(dru.opticSlots, 5);

  assert.equal(eld.reliabilityMod, 4);
  assert.equal(eld.damageMod, 2);
  assert.equal(eld.penMod, 1, "У Аэльдари стрелковое Arts.Q даёт +1 Pen");
  assert.equal(eld.opticSlots, 5);
});

test("DoomBC_Core (стр. 165, 192, 227): Имперское оружие, луки Draw, броня и щиты", () => {
  const impSword = {
    type: "weapon", name: "Меч",
    system: { weaponClass: "melee", weaponType: "primitive", damage: "1d10", penetration: 0, quality: "best", weaponProps: [{ key: "primitive" }] }
  };
  const swPrev = computeQualityPreview(impSword, "best");
  assert.equal(swPrev.weapon.effDamage, "1d10+1");
  assert.equal(swPrev.weapon.effPen, 0);
  assert.equal(swPrev.weapon.testMod, 10);
  assert.equal(swPrev.weapon.losesPrimitive, true);
  assert.equal(swPrev.weapon.strippedPrimitive, true);

  // mergeWeaponPropEntries удаляет Primitive при Best.Q.
  const merged = mergeWeaponPropEntries(impSword, null);
  assert.equal(merged.some(p => p.key === "primitive"), false);

  // Лук (Draw): maxDraw Poor -1, Good +1, Best +2.
  const bow = {
    type: "weapon", name: "Длинный Лук",
    system: { weaponClass: "basic", weaponType: "lowtech", damage: "1d10-1+S.b", penetration: 1, quality: "common", weaponProps: [{ key: "draw" }, { key: "primitive" }] }
  };
  assert.equal(computeQualityPreview(bow, "poor").weapon.maxDrawMod, -1);
  assert.equal(computeQualityPreview(bow, "good").weapon.maxDrawMod, 1);
  assert.equal(computeQualityPreview(bow, "best").weapon.maxDrawMod, 2);

  // Броня Империума: jointAimMod только у имперской Good/Best; Max.A -10/+5/+10; Void air 3ч/12ч/∞.
  const carapace = {
    type: "armor", name: "Панцирь Темпестус",
    system: { head: 6, body: 7, leftArm: 6, rightArm: 6, leftLeg: 6, rightLeg: 6, maxAgility: 50, properties: ["hard", "sealed", "void"], quality: "common" }
  };
  const armPoor = computeQualityPreview(carapace, "poor").armor;
  assert.equal(armPoor.effMaxAg, 40);
  assert.equal(armPoor.agiTestMod, -10);
  assert.equal(armPoor.voidAirLabel, "3 ч");

  const armGood = computeQualityPreview(carapace, "good").armor;
  assert.equal(armGood.effMaxAg, 55);
  assert.equal(armGood.jointAimMod, -10);
  assert.equal(armGood.voidAirLabel, "12 ч");

  const armBest = computeQualityPreview(carapace, "best").armor;
  assert.equal(armBest.zones.body, 8);
  assert.equal(armBest.effMaxAg, 60);
  assert.equal(armBest.jointAimMod, -10);
  assert.equal(armBest.apJoints, 2);
  assert.equal(armBest.voidAirLabel, "∞ (неогр.)");

  // Эльдарская броня НЕ получает имперский jointAimMod, но получает Руны Защиты и +AP / Сочленения.
  const aspectArmor = {
    type: "armor", name: "Аспектная броня",
    system: { armorType: "aspect", eldar: true, head: 6, body: 6, leftArm: 6, rightArm: 6, leftLeg: 6, rightLeg: 6, quality: "common" }
  };
  assert.equal(computeQualityPreview(aspectArmor, "poor").armor.addsJoints, true);
  assert.equal(computeQualityPreview(aspectArmor, "good").armor.jointAimMod, 0);
  assert.equal(computeQualityPreview(aspectArmor, "best").armor.runesOfProtection, 1);
  assert.equal(computeQualityPreview(aspectArmor, "artisan").armor.runesOfProtection, 2);

  // Силовой щит: Перегрузка и рейтинг Arts.Q.
  const shield = {
    type: "forcefield", name: "Голо-поле Аэльдари",
    system: { eldar: true, ratingMin: 1, ratingMax: 45, overloadThreshold: 10, quality: "common" }
  };
  assert.equal(computeQualityPreview(shield, "poor").forcefield.effOverload, 15);
  assert.equal(computeQualityPreview(shield, "best").forcefield.effOverload, 1);
  assert.equal(computeQualityPreview(shield, "artisan").forcefield.effRatingMax, 50);
  assert.equal(computeQualityPreview(shield, "artisan").forcefield.fateReroll, true);
});

test("mergeWeaponPropEntries применяет выбранный бонус Best.Q (Step By Step / Dueling Weapon)", () => {
  const blade = {
    type: "weapon",
    name: "Меч Гнева",
    system: {
      weaponClass: "melee",
      eldar: true,
      quality: "best",
      qualityPropChoice: "duelingWeapon",
      weaponProps: [{ key: "powerField" }]
    }
  };
  const props = mergeWeaponPropEntries(blade, null);
  assert.ok(props.some(p => p.key === "duelingWeapon"), "Должно добавиться выбранное свойство Dueling Weapon");
  assert.ok(!props.some(p => p.key === "stepByStep"), "Невыбранное свойство не добавляется на Best.Q");

  blade.system.quality = "artisan";
  const artsProps = mergeWeaponPropEntries(blade, null);
  assert.ok(artsProps.some(p => p.key === "duelingWeapon") && artsProps.some(p => p.key === "stepByStep"), "На Arts.Q даются оба свойства");
});

test("buildDossierHtml (Арсенал) мгновенно обновляет статы Меча Гнева при смене качества на Best.Q / Arts.Q", () => {
  const entry = {
    id: "weapons|wrath",
    packMeta: { key: "weapons", label: "Оружие" },
    folderLabel: "Азуриане · Рукопашное",
    displayName: "Меч Гнева",
    iconSrc: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/wpn-sword.webp",
    rarity: 4,
    doc: {
      type: "weapon",
      name: "Меч Гнева",
      folder: { name: "Рукопашное", folder: { name: "Азуриане", folder: null } },
      system: {
        weaponClass: "melee",
        weaponType: "power",
        damage: "5d5",
        damageType: "energy",
        penetration: 8,
        range: 4,
        weight: 2,
        availability: 4,
        quality: "common",
        weaponProps: [
          { key: "arc", rating: 4 },
          { key: "powerField" },
          { key: "reinforced" }
        ]
      }
    }
  };

  const htmlComm = buildDossierHtml(entry, { isTradeMode: true, tradeSide: "want", pickLabel: "+ В награду", selQuality: "common", selScale: "single", selQty: 1 });
  const htmlBest = buildDossierHtml(entry, { isTradeMode: true, tradeSide: "want", pickLabel: "+ В награду", selQuality: "best", selScale: "single", selQty: 1 });

  assert.ok(htmlComm.includes("Рукопашное"), "Класс оружия должен быть локализован, а не raw 'melee'");
  assert.ok(!htmlComm.includes("5d5+2"), "На Comm.Q урон остаётся базовым 5d5");
  assert.ok(htmlBest.includes("5d5+2"), "На Best.Q урон Меча Гнева должен стать 5d5+2");
  assert.ok(htmlBest.includes("9 (+1)"), "На Best.Q пробитие Меча Гнева должно стать 9 (+1)");
  assert.ok(htmlBest.includes("+10"), "На Best.Q должен отображаться бонус +10 к тестам с оружием");
  assert.ok(htmlBest.includes("ИЛИ"), "На Best.Q должен отображаться бонус Step By Step ИЛИ Dueling Weapon");
  assert.ok(htmlBest.includes('value="artisan"'), "Для эльдарского оружия в выпадашке должно быть Ремесленное (Arts.Q)");
  assert.ok(htmlBest.includes('data-qpick-key="stepByStep"') && htmlBest.includes('data-qpick-key="duelingWeapon"'),
    "В досье Меча Гнева на Best.Q должны рендериться интерактивные карточки выбора (.wh-qpick)");
  assert.ok(htmlBest.includes("? Выберите: Шаг За Шагом / Дуэлянтское"),
    "Пока вариант не выбран, чип должен явно подсказывать выбрать свойство");

  const htmlChosen = buildDossierHtml(entry, {
    isTradeMode: true, tradeSide: "want", pickLabel: "+ В награду",
    selQuality: "best", selScale: "single", selQty: 1, selChoices: ["duelingWeapon"]
  });
  assert.ok(htmlChosen.includes("✓ Дуэлянтское (Best.Q)"), "После выбора чип должен показывать выбранное свойство");
  assert.ok(htmlChosen.includes('data-qpick-key="duelingWeapon" data-qpick-kind="weaponProp" aria-pressed="true"'),
    "Выбранная карточка должна быть активной (aria-pressed=true)");
});

test("Единый выбор вариантов качества (ИЛИ) покрывает корабельные узлы, разгрузки, снаряжение, импланты и биоимпланты", () => {
  // 1. Корабельное орудие Best.Q (выбор 2 из 6) + живой пересчёт S/Dmg/Rng + FIFO вытеснение
  const macrobattery = {
    type: "component",
    name: "Макробатарея Марс",
    system: {
      kind: "weapon",
      power: 4,
      space: 2,
      sp: 1,
      quality: "common",
      qualityPicks: [],
      weapon: { wType: "macrobattery", strength: 3, damage: "1d10+2", crit: 5, range: 6 }
    }
  };
  const shipSpec = resolveQualityChoiceSpec(macrobattery, "best");
  assert.equal(shipSpec.kind, "shipPicks");
  assert.equal(shipSpec.pickCount, 2);
  assert.equal(shipSpec.options.length, 6);
  assert.equal(shipSpec.complete, false);

  let keys = toggleQualityChoiceKey(shipSpec, [], "dmg+1");
  keys = toggleQualityChoiceKey(shipSpec, keys, "rng+1");
  assert.deepEqual(keys, ["dmg+1", "rng+1"]);
  // 3-й клик вытесняет самый ранний (FIFO)
  keys = toggleQualityChoiceKey(shipSpec, keys, "s+1");
  assert.deepEqual(keys, ["rng+1", "s+1"]);

  const shipPrev = computeQualityPreview(macrobattery, "best", keys);
  assert.equal(shipPrev.choiceSpec.complete, true);
  assert.equal(shipPrev.component.weapon.effStrength, 4);
  assert.equal(shipPrev.component.weapon.effRange, 7);
  assert.equal(shipPrev.component.effSp, 3);

  const compCopy = { type: "component", name: macrobattery.name, system: { ...macrobattery.system } };
  applyQualityChoiceSelection(compCopy, shipPrev.choiceSpec, keys);
  assert.deepEqual(compCopy.system.qualityPicks, ["rng+1", "s+1"]);

  // 2. Разгрузка (Бандольер Good.Q): 3 компоновки + живое обновление слотов
  const bandolier = {
    type: "gear",
    name: "Bandolier / Бандольер",
    system: { isRig: true, gearCategory: "rig", quality: "good", rig: { comfort: "normal", variant: "" } }
  };
  const rigPrevMag = computeQualityPreview(bandolier, "good", ["mag2"]);
  const rigPrevHyb = computeQualityPreview(bandolier, "good", ["hybrid"]);
  assert.equal(rigPrevMag.choiceSpec.kind, "rigVariant");
  assert.equal(rigPrevMag.choiceSpec.options.length, 3);
  assert.equal(rigPrevMag.rig.magLocks[0].count, 2);
  assert.equal(rigPrevHyb.rig.slots[0].count, 2);
  assert.equal(rigPrevHyb.rig.magLocks[0].count, 1);

  // 3. Предмет-специфичные «ИЛИ»: Купол Механикум, Вокс-бусина, Бинарная Кора (Good=1, Best=2), Биоимплант (1)...4))
  const dome = {
    type: "gear",
    name: "Силовой Отталкивающий Купол",
    system: {
      quality: "best",
      qualityEffects: {
        good: "Выбор: сектор 180° ИЛИ −2d10+1 Dmg ИЛИ «дружественная» сторона с −1d5 Dmg / −1d10 Pen.",
        best: "Выбор: 360° ИЛИ −3d10+2 Dmg ИЛИ «дружественная» сторона без штрафов ИЛИ силовой барьер 1–25/– от всего быстрее дозвуковой пули."
      }
    }
  };
  const domeSpec = resolveQualityChoiceSpec(dome, "best");
  assert.equal(domeSpec.kind, "itemVariant");
  assert.equal(domeSpec.options.length, 4);
  assert.deepEqual(buildQualityChoiceUpdateData(domeSpec, ["v2"]), { "system.qualityVariant": "v2" });

  const binaryCortex = {
    type: "implant",
    name: "Binary Cortex / Бинарная Кора",
    system: { category: "mechanicus", quality: "best", qualityVariant: "v0,v2" }
  };
  const bcSpec = resolveQualityChoiceSpec(binaryCortex, "best");
  assert.equal(bcSpec.kind, "itemVariant");
  assert.equal(bcSpec.pickCount, 2);
  assert.equal(bcSpec.options.length, 3);
  assert.equal(bcSpec.complete, true);
  assert.ok(buildQualityChatBlock(binaryCortex).includes("Выбрано:"));

  const bioArm = {
    type: "implant",
    name: "Flexible Skeleton / Гибкий Скелет",
    system: {
      category: "bioimplant",
      quality: "best",
      effect: "База.\nPoor.Q: протискивание требует T−20 или вывих (1d5).\nBest.Q: дефект устранён + 1 эффект (R +1 за каждый доп.): 1) Бескостный (Amorphous); 2) Кнут-позвоночник (+30 Dodge); 3) Резиновая кожа (+2 T.b)."
    }
  };
  assert.equal(resolveQualityChoiceSpec(bioArm, "poor"), null, "Бросок T−20 или вывих НЕ должен ложно считаться выбором");
  const bioBestSpec = resolveQualityChoiceSpec(bioArm, "best");
  assert.equal(bioBestSpec.options.length, 3);
  assert.equal(bioBestSpec.options[0].label, "Бескостный");

  // 4. Анти-ложные срабатывания на броски, условия и боевые действия
  const nonChoiceSamples = [
    "При выхватывании — тест A+30 или выронить оружие.",
    "При непоглощённом уроне — тест W+0 или немедленная Ярость; −30 на выход из Ярости.",
    "1 Боль при извлечении, или 1d3 если у жертвы было W 50+.",
    "−1 SPD; при Беге/Натиске тест A+0 или падение на полпути.",
    "за свободное действие 1⚡ за 3⚙, или за полудействие 1⚡ за 2⚙.",
    "Раз в Ход расклинить оружие или активировать гранату на разгрузке за свободное действие.",
    "Все атаки, что натурально выбросили 40 или меньше, автоматически поглощаются.",
    "Оба эффекта Good.Q (или только первый) и ×16 вместо ×4."
  ];
  for (const sample of nonChoiceSamples) {
    assert.equal(parseItemQualityVariantOptions(sample), null, `Ложное срабатывание на: ${sample}`);
  }

  // 5. Санитайзер лотов Биржи сохраняет валидный qualityChoice и отбрасывает мусор
  const payload = buildQualityChoicePayload(shipPrev.choiceSpec);
  const cleanLot = sanitizeTradeLot({ name: "Макробатарея", quality: "best", qty: 1, qualityChoice: payload });
  assert.deepEqual(cleanLot.qualityChoice.keys, ["rng+1", "s+1"]);
  assert.equal(cleanLot.qualityChoice.kind, "shipPicks");

  const badLot = sanitizeTradeLot({ name: "Тест", quality: "best", qty: 1, qualityChoice: { kind: "evil", keys: ["x"] } });
  assert.equal(badLot.qualityChoice, undefined);
});
