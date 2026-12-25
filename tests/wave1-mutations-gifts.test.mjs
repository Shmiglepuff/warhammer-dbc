import test from "node:test";
import assert from "node:assert/strict";

import {
  MUTATIONS,
  MUTATION_TABLE,
  MUTATION_LIBRARY,
  GOD_GIFTS,
  GOD_GIFT_LIBRARY,
  mutationItemData
} from "../module/constants/mutations.mjs";
import {
  MUTATION_EFFECTS,
  GOD_GIFT_EFFECTS,
  DP_GIFT_TEST_MODS,
  resolveMutationEffects,
  mutationTestMods,
  hasAutomatedEffects,
  toMutationSlug
} from "../module/constants/mutation-effects.mjs";
import {
  DP_GIFTS_COMMON,
  DP_GIFTS_GODS,
  dpGiftsFor
} from "../module/constants/demon-prince.mjs";
import {
  DP_AUTO_GIFTS,
  buildGiftItems
} from "../module/sheets/demon-prince/gifts.mjs";

function makeActor({ cor = 0, wounds = { value: 20, max: 20 }, size = 0, frenzy = false, favor = 0, items = [], dpGifts = [] } = {}) {
  return {
    type: "character",
    system: {
      size,
      corruption: { value: cor, limit: 100 },
      wounds,
      conditions: { frenzy },
      dp: { favor, gifts: dpGifts }
    },
    items
  };
}

// ── 1. Целостность каталогов MUTATION_LIBRARY и GOD_GIFT_LIBRARY ─────────

test("MUTATION_LIBRARY (75) и GOD_GIFT_LIBRARY (108): все ключи валидны, нет сирот, эффекты заполнены", () => {
  assert.equal(MUTATIONS.length, 75);
  assert.equal(MUTATION_LIBRARY.length, 75);
  assert.equal(GOD_GIFT_LIBRARY.length, 108);

  const mutNames = new Set(MUTATIONS.map(m => m.name));
  const mutByName = new Map(MUTATIONS.map(m => [m.name, m]));
  for (const [name, def] of Object.entries(MUTATION_EFFECTS)) {
    assert.ok(mutNames.has(name), `Лишний ключ в MUTATION_EFFECTS: ${name}`);
    if (def.subEffects) {
      const subNames = new Set((mutByName.get(name)?.sub || []).map(s => s.name));
      for (const subName of Object.keys(def.subEffects)) {
        assert.ok(subNames.has(subName), `Лишняя субмутация в ${name}: ${subName}`);
      }
    }
  }

  for (const [god, map] of Object.entries(GOD_GIFT_EFFECTS)) {
    const giftNames = new Set((GOD_GIFTS[god]?.gifts || []).map(g => g.name));
    for (const name of Object.keys(map)) {
      assert.ok(giftNames.has(name), `Лишний ключ в GOD_GIFT_EFFECTS.${god}: ${name}`);
    }
  }

  // Все базовые поля каталога и FX0 сохранены
  for (const entry of [...MUTATION_LIBRARY, ...GOD_GIFT_LIBRARY]) {
    assert.equal(entry.type, "mutation");
    assert.ok(entry.name && entry.img && entry.folder);
    assert.ok(entry.system.slug, `Отсутствует slug у ${entry.name}`);
    assert.ok(entry.system.benefit.length > 0, `Пустое описание у ${entry.name}`);
    for (const k of ["charBonusStat", "charBonusValue", "charBonuses", "charValueBonuses", "armourAll", "fearRating", "sizeMod", "initMod", "speedMod"]) {
      assert.ok(k in entry.system.effects, `Отсутствует базовое поле effects.${k} у ${entry.name}`);
    }
  }

  const mutAutoCount = MUTATION_LIBRARY.filter(i => hasAutomatedEffects(i.system.effects)).length;
  const giftAutoCount = GOD_GIFT_LIBRARY.filter(i => hasAutomatedEffects(i.system.effects)).length;
  assert.equal(mutAutoCount, 48);
  assert.equal(giftAutoCount, 42);
});

// ── 2. resolveMutationEffects: каталог, legacy-предметы, динамика и правки ГМа ─

test("resolveMutationEffects возвращает точные книжные числа для каталожных и legacy-мутаций без двойного учёта", () => {
  const cases = [
    ["Бескостный",           fx => assert.deepEqual(fx.charValueBonuses, [{ stat: "ag", value: 10 }])],
    ["Глаза-Стебельки",      fx => assert.deepEqual(fx.charValueBonuses, [{ stat: "per", value: 10 }])],
    ["Освежеванный",         fx => assert.equal(fx.woundsBonus, -5)],
    ["Безголовый",           fx => assert.equal(fx.initMod, -2)],
    ["Странная Походка",     fx => assert.equal(fx.speedMod, -2)],
    ["Тёмная Душа",          fx => { assert.equal(fx.fearRating, 1); assert.equal(fx.fearDelta, 1); }],
    ["Механоид",             fx => assert.equal(fx.machine, 1)],
    ["Аура Жизни",           fx => assert.equal(fx.regen, 1)],
    ["Крылья",               fx => assert.equal(fx.flyerAgMult, 2)],
    ["Зверолюд",             fx => {
      assert.equal(fx.speedMod, 1);
      assert.deepEqual(fx.charBonuses, [{ stat: "s", value: 2 }, { stat: "t", value: 2 }]);
    }],
    ["Псевдо-Демоничество",  fx => {
      assert.equal(fx.daemonic, 3);
      assert.equal(fx.woundsBonus, 7);
      assert.deepEqual(fx.charBonuses, [{ stat: "t", value: 3 }]);
    }],
    ["Толстокожий",          fx => {
      assert.equal(fx.woundsBonus, 5);
      assert.deepEqual(fx.charValueBonuses, [{ stat: "ag", value: -10 }]);
      assert.equal(fx.speedMod, -1);
    }],
    ["Рука Смерти",          fx => assert.equal(fx.apRightArm, 10)]
  ];

  for (const [name, check] of cases) {
    // Каталожный предмет (с уже заполненным system.effects) — не должно быть удвоения!
    const fromCatalog = mutationItemData(name);
    const fxCat = resolveMutationEffects(fromCatalog);
    assert.equal(fxCat.matched, true, `Не найден в каталоге: ${name}`);
    check(fxCat);

    // Старый мировой предмет без system.effects
    const legacy = { name, type: "mutation", system: {} };
    const fxLegacy = resolveMutationEffects(legacy);
    assert.equal(fxLegacy.matched, true, `Не найден legacy: ${name}`);
    check(fxLegacy);

    // Поиск по slug даже после переименования предмета
    const renamed = { name: "Переименованная мутация", type: "mutation", system: { slug: toMutationSlug(name) } };
    const fxSlug = resolveMutationEffects(renamed);
    assert.equal(fxSlug.matched, true, `Не найден по slug: ${name}`);
    check(fxSlug);
  }

  // Дары Богов (числовые)
  const fat = resolveMutationEffects(mutationItemData("Абсурдно Толстый", "nurgle"));
  assert.equal(fat.ablativeWounds, 10);
  assert.equal(fat.ablativeRegen, 1);
  assert.equal(fat.sizeMod, 1);
  assert.equal(fat.speedMod, -1);

  const weaver = resolveMutationEffects(mutationItemData("Варпоплёт", "tzeentch"));
  assert.equal(weaver.daemonic, 2);
  assert.deepEqual(weaver.charBonuses, [{ stat: "t", value: 2 }]);

  const hand = resolveMutationEffects(mutationItemData("Длань Кхорна", "khorne"));
  assert.equal(hand.apRightArm, 8);
  assert.equal(hand.apLeftArm, 0);

  const handLeft = resolveMutationEffects({ name: "Длань Кхорна", type: "mutation", system: { god: "khorne", specialization: "левая рука" } });
  assert.equal(handLeft.apLeftArm, 8);
  assert.equal(handLeft.apRightArm, 0);
});

test("resolveMutationEffects считает динамические формулы от Cor, Ярости, Ран, Размера и item.parent", () => {
  const actor50 = makeActor({ cor: 50, wounds: { value: 20, max: 20 }, size: 1, frenzy: false });

  // Панцирь: Natural Armour (ceil(Cor.b/2)) → ceil(5/2) = 3
  const shell = resolveMutationEffects(mutationItemData("Панцирь"), actor50);
  assert.equal(shell.naturalArmour, 3);

  // item.parent фоллбэк без явного 2-го аргумента
  const shellWithParent = { ...mutationItemData("Панцирь"), parent: actor50 };
  assert.equal(resolveMutationEffects(shellWithParent).naturalArmour, 3);

  // Панцирь (Тяжёлый Панцирь): Natural Armour (Cor.b = 5) и -10 Ag
  const heavyShell = resolveMutationEffects({ name: "Панцирь (Тяжёлый Панцирь)", type: "mutation", system: {} }, actor50);
  assert.equal(heavyShell.naturalArmour, 5);
  assert.deepEqual(heavyShell.charValueBonuses, [{ stat: "ag", value: -10 }]);

  // Панцирь (Некротическая Кожа): Natural Armour 3 и +3 Ран
  const necroShell = resolveMutationEffects({ name: "Панцирь", type: "mutation", system: { specialization: "Некротическая Кожа" } }, actor50);
  assert.equal(necroShell.naturalArmour, 3);
  assert.equal(necroShell.woundsBonus, 3);

  // Массивный Интеллект (Тзинч): Unnatural Int (+Cor.b = +5)
  const intellect = resolveMutationEffects(mutationItemData("Массивный Интеллект", "tzeentch"), actor50);
  assert.deepEqual(intellect.charBonuses, [{ stat: "int", value: 5 }]);

  // Дуллахан на Астартес (size=1): sizeMod = -3 (до -2), speedMod = +2 (SPD как Размер 0)
  const dullahan = resolveMutationEffects(mutationItemData("Дуллахан"), actor50);
  assert.equal(dullahan.sizeMod, -3);
  assert.equal(dullahan.speedMod, 2);

  // Толстокожий: здоров → speedMod -1; тяжело ранен (wounds < max/2) → speedMod 0
  assert.equal(resolveMutationEffects(mutationItemData("Толстокожий"), actor50).speedMod, -1);
  const wounded = makeActor({ cor: 50, wounds: { value: 6, max: 20 } });
  assert.equal(resolveMutationEffects(mutationItemData("Толстокожий"), wounded).speedMod, 0);

  // Бессмертная Красота: здоров → regen 0; тяжело ранен → regen 1
  assert.equal(resolveMutationEffects(mutationItemData("Бессмертная Красота", "slaanesh"), actor50).regen, 0);
  assert.equal(resolveMutationEffects(mutationItemData("Бессмертная Красота", "slaanesh"), wounded).regen, 1);

  // Горящая Голова и Бронзовый Мирмидон: зависят от Ярости
  assert.equal(resolveMutationEffects(mutationItemData("Горящая Голова"), actor50).fearRating, 0);
  assert.equal(resolveMutationEffects(mutationItemData("Бронзовый Мирмидон", "khorne"), actor50).machine, 0);
  const frenzied = makeActor({ cor: 50, frenzy: true });
  assert.equal(resolveMutationEffects(mutationItemData("Горящая Голова"), frenzied).fearRating, 2);
  assert.equal(resolveMutationEffects(mutationItemData("Бронзовый Мирмидон", "khorne"), frenzied).machine, 3);

  // Орган Хаоса: Unnatural (+1) к указанной характеристике
  const organ = resolveMutationEffects({ name: "Орган Хаоса", type: "mutation", system: { specialization: "fel" } }, actor50);
  assert.deepEqual(organ.charBonuses, [{ stat: "fel", value: 1 }]);
});

test("resolveMutationEffects поддерживает субмутации и ручные правки ГМа", () => {
  // Субмутации через скобки, тире и specialization
  assert.equal(resolveMutationEffects({ name: "Замена Крови (Ртуть)", type: "mutation", system: {} }).initMod, 2);
  assert.equal(resolveMutationEffects({ name: "Крылья — Крылья Мухи", type: "mutation", system: {} }).flyerAgMult, 1);

  const plague = resolveMutationEffects({ name: "Псевдо-Демоничество", type: "mutation", system: { specialization: "Чумонос" } });
  assert.equal(plague.daemonic, 4);
  assert.equal(plague.woundsBonus, 10);
  assert.deepEqual(plague.charBonuses, [{ stat: "t", value: 4 }]);

  const jugg = resolveMutationEffects({ name: "Центавр (Джаггернаут)", type: "mutation", system: {} });
  assert.equal(jugg.apAll, 3);
  assert.equal(jugg.sizeMin, 1);

  const bull = resolveMutationEffects({ name: "Животный Гибрид (Бык)", type: "mutation", system: {} });
  assert.deepEqual(bull.charBonuses, [{ stat: "s", value: 1 }]);

  // Ручная правка ГМа поверх каталожной мутации
  const customBoneless = {
    name: "Бескостный", type: "mutation",
    system: { effects: { charValueBonuses: [{ stat: "ag", value: 15 }], initMod: 3 } }
  };
  const fxCustom = resolveMutationEffects(customBoneless);
  assert.deepEqual(fxCustom.charValueBonuses, [{ stat: "ag", value: 15 }]);
  assert.equal(fxCustom.initMod, 3);

  // Неизвестная хоумбрю-мутация с ручными эффектами
  const homebrew = {
    name: "Дар Безвестной Звезды", type: "mutation",
    system: { effects: { woundsBonus: 6, fearRating: 2, naturalArmour: 4 } }
  };
  const fxHome = resolveMutationEffects(homebrew);
  assert.equal(fxHome.matched, false);
  assert.equal(fxHome.woundsBonus, 6);
  assert.equal(fxHome.fearRating, 2);
  assert.equal(fxHome.naturalArmour, 4);
});

// ── 3. mutationTestMods: мутации, Дары Богов и Дары Демон-Принца ─────────

test("mutationTestMods корректно выдаёт ситуативные и безусловные модификаторы мутаций и Даров Богов", () => {
  const actor = makeActor({
    cor: 35, // Cor.b = 3, ceil(Cor/2) = 18
    items: [
      mutationItemData("Лик Слаанеш", "slaanesh"),
      mutationItemData("Чарующий Голос", "slaanesh"),
      mutationItemData("Чёрные Глаза", "slaanesh"),
      mutationItemData("Поцелуй Смерти", "slaanesh"),
      mutationItemData("Зависимость"),
      mutationItemData("Массивный Интеллект", "tzeentch"),
      mutationItemData("Правдовидец", "khorne"),
      { name: "Глаза Хаоса (Взор Гнева)", type: "mutation", system: {} },
      { name: "Хвост (Балансир)", type: "mutation", system: {} },
      { name: "Синэстезия", type: "mutation", system: { disabled: true } }
    ]
  });

  // Лик Слаанеш (+10 auto / +30 mutually exclusive) + Чарующий Голос (+18) + Зависимость (-10)
  const charmMods = mutationTestMods(actor, { skillKey: "charm", charKey: "fel" });
  const lik10 = charmMods.find(m => m.talent === "Лик Слаанеш" && m.mod === 10);
  const lik30 = charmMods.find(m => m.talent === "Лик Слаанеш" && m.mod === 30);
  assert.ok(lik10 && lik10.auto === true);
  assert.ok(lik30 && lik30.auto === false);
  assert.equal(lik10.group, lik30.group);
  assert.ok(lik10.group.length > 0);
  assert.ok(charmMods.some(m => m.talent === "Чарующий Голос" && m.mod === 18));
  assert.ok(charmMods.some(m => m.talent === "Зависимость" && m.mod === -10));
  // Отключённая Синэстезия не должна применяться
  assert.equal(charmMods.some(m => m.talent === "Синэстезия"), false);

  // Зависимость НЕ применяется к чистому тесту характеристики
  const agCharMods = mutationTestMods(actor, { skillKey: "", charKey: "ag" });
  assert.equal(agCharMods.some(m => m.talent === "Зависимость"), false);

  // Чёрные Глаза (+18 зрение)
  const awareMods = mutationTestMods(actor, { skillKey: "awareness", charKey: "per" });
  assert.ok(awareMods.some(m => m.talent === "Чёрные Глаза" && m.mod === 18));

  // Поцелуй Смерти (+Cor.b×5 = +15 на WP)
  const wpMods = mutationTestMods(actor, { skillKey: "", charKey: "wp" });
  assert.ok(wpMods.some(m => m.talent === "Поцелуй Смерти" && m.mod === 15));

  // Массивный Интеллект (Успехи ×2 на Logic и Lore)
  const logicMods = mutationTestMods(actor, { skillKey: "logic", charKey: "int" });
  assert.ok(logicMods.some(m => m.talent === "Массивный Интеллект" && m.degX2 === true && m.auto === true));

  // Правдовидец (Cor.b Успехов на Scrutiny; Преимущество на Parry / WS против Финта)
  const scrutMods = mutationTestMods(actor, { skillKey: "scrutiny", charKey: "per" });
  assert.ok(scrutMods.some(m => m.talent === "Правдовидец" && m.deg === 3));
  const parryMods = mutationTestMods(actor, { skillKey: "parry", charKey: "ws" });
  assert.ok(parryMods.some(m => m.talent === "Правдовидец" && m.adv === true));

  // Субмутации: Глаза Хаоса (Взор Гнева → +10 auto Intimidate) и Хвост (Балансир → +20 Acrobatics)
  const intimMods = mutationTestMods(actor, { skillKey: "intimidate", charKey: "wp" });
  assert.ok(intimMods.some(m => m.mod === 10 && m.auto === true && /Взор Гнева/.test(m.label)));
  const acroMods = mutationTestMods(actor, { skillKey: "acrobatics", charKey: "ag" });
  assert.ok(acroMods.some(m => m.mod === 20 && /Акробатика/.test(m.label)));
});

test("mutationTestMods: Лик Кхорна (Intimidate vs Charm), Лик Тзинча, Лик Нургла и Дары Демон-Принца без дублирования", () => {
  const khorneActor = makeActor({ items: [mutationItemData("Лик Кхорна", "khorne")] });
  const kIntim = mutationTestMods(khorneActor, { skillKey: "intimidate", charKey: "wp" });
  assert.deepEqual(kIntim.map(m => m.mod), [10, 20, 30]);
  assert.equal(kIntim[0].auto, true);
  const kCharm = mutationTestMods(khorneActor, { skillKey: "charm", charKey: "fel" });
  assert.deepEqual(kCharm.map(m => m.mod), [20, 30]);

  const tzActor = makeActor({ items: [mutationItemData("Лик Тзинча", "tzeentch")] });
  assert.deepEqual(mutationTestMods(tzActor, { skillKey: "deceive", charKey: "fel" }).map(m => m.mod), [10, 30]);
  assert.equal(mutationTestMods(tzActor, { skillKey: "charm", charKey: "fel" }).length, 0);

  const nurgActor = makeActor({ items: [mutationItemData("Лик Нургла", "nurgle")] });
  assert.deepEqual(mutationTestMods(nurgActor, { skillKey: "charm", charKey: "fel" }).map(m => m.mod), [20, 30, -10]);

  // Дары Демон-Принца: присутствуют и в items (dpGiftKey), и в dp.gifts — не дублируются!
  const dpActor = makeActor({
    favor: 4,
    dpGifts: [
      { id: "g1", key: "daemonWill" },
      { id: "g2", key: "sirenCall" },
      { id: "g3", key: "lordOfLies" },
      { id: "g4", key: "infernalGeneral" },
      { id: "g5", key: "obsidianStar" }
    ],
    items: [
      ...buildGiftItems({ key: "daemonWill", god: "common" }, "g1", 4).items,
      ...buildGiftItems({ key: "sirenCall", god: "slaanesh" }, "g2", 4).items
    ]
  });

  const dpWp = mutationTestMods(dpActor, { skillKey: "", charKey: "wp" });
  assert.equal(dpWp.filter(m => m.talent === "Демоническая Воля").length, 1);
  assert.equal(dpWp.find(m => m.talent === "Демоническая Воля").mod, 40); // 4 × 10
  assert.equal(dpWp.find(m => m.talent === "Обсидиановая Звезда").mod, 40);

  const dpCharm = mutationTestMods(dpActor, { skillKey: "charm", charKey: "fel" });
  assert.equal(dpCharm.filter(m => m.talent === "Зов Сирены").length, 1);
  assert.equal(dpCharm[0].mod, 40);
  assert.equal(dpCharm[0].auto, true);

  const dpDeceive = mutationTestMods(dpActor, { skillKey: "deceive", charKey: "fel" });
  assert.equal(dpDeceive[0].mod, 40);
  assert.equal(dpDeceive[0].auto, true);

  const dpCmd = mutationTestMods(dpActor, { skillKey: "command", charKey: "fel" });
  assert.ok(dpCmd.some(m => m.degX2 === true));
  assert.ok(dpCmd.some(m => m.mod === 30));

  // Проверка полноты ключей DP_GIFT_TEST_MODS
  for (const k of Object.keys(DP_GIFT_TEST_MODS)) {
    assert.ok(DP_AUTO_GIFTS.has(k), `DP_GIFT_TEST_MODS.${k} должен быть в DP_AUTO_GIFTS`);
  }
});

// ── 4. Расширенный DP_AUTO_GIFTS и buildGiftItems (37 из 42 Даров Демон-Принца) ─

test("DP_AUTO_GIFTS покрывает 37 из 42 Даров Демон-Принца без лишних ключей и строит валидные предметы", () => {
  const allGifts = [
    ...DP_GIFTS_COMMON.map(g => ({ ...g, god: "common" })),
    ...Object.entries(DP_GIFTS_GODS).flatMap(([god, list]) => list.map(g => ({ ...g, god })))
  ];
  assert.equal(allGifts.length, 42);
  assert.equal(DP_AUTO_GIFTS.size, 37);

  const allKeys = new Set(allGifts.map(g => g.key));
  for (const k of DP_AUTO_GIFTS) {
    assert.ok(allKeys.has(k), `Неизвестный ключ в DP_AUTO_GIFTS: ${k}`);
  }

  const actorUpdateOnly = new Set(["vitality", "daemonName", "realityAnchor"]);
  for (const def of allGifts) {
    if (!DP_AUTO_GIFTS.has(def.key)) continue;
    if (actorUpdateOnly.has(def.key)) continue;

    const built = buildGiftItems(def, `gid-${def.key}`, 3, 2, {
      stat: "ws",
      armourMod: "ceramite",
      weaponKind: "blade",
      wpBonus: 5,
      mutationName: "Бескостный",
      giftName: "Лик Слаанеш",
      giftGod: "slaanesh"
    });
    assert.ok(Array.isArray(built.items) && built.items.length >= 1, `buildGiftItems не создал предметы для ${def.key}`);
    for (const item of built.items) {
      assert.equal(item.flags?.["warhammer-dbc"]?.dpGift, `gid-${def.key}`, `Нет флага dpGift у ${def.key}`);
      assert.equal(item.flags?.["warhammer-dbc"]?.dpGiftKey, def.key, `Нет флага dpGiftKey у ${def.key}`);
    }
  }

  // Точечная проверка ключевых новых Даров
  const snatcher = buildGiftItems(dpGiftsFor("undivided").find(g => g.key === "bodySnatcher"), "g-bs", 2);
  assert.equal(snatcher.items.length, 2);
  assert.match(snatcher.items[0].name, /Phase/i);
  assert.match(snatcher.items[1].name, /Possession/i);

  const cWeapon = buildGiftItems(dpGiftsFor("undivided").find(g => g.key === "chaosWeapon"), "g-cw", 2, 0, { weaponKind: "maul", wpBonus: 6 });
  assert.equal(cWeapon.items[0].type, "weapon");
  assert.equal(cWeapon.items[0].system.damage, "2d10+6");
  assert.equal(cWeapon.items[0].system.penetration, 6);
  assert.ok(cWeapon.items[0].system.weaponProps.some(p => p.key === "reinforced"));

  const formGift = buildGiftItems(dpGiftsFor("undivided").find(g => g.key === "giftOfForm"), "g-gf", 2, 0, { mutationName: "Бескостный" });
  assert.equal(formGift.items[0].type, "mutation");
  assert.deepEqual(formGift.items[0].system.effects.charValueBonuses, [{ stat: "ag", value: 10 }]);

  const spiritGift = buildGiftItems(dpGiftsFor("nurgle").find(g => g.key === "giftOfSpirit"), "g-gs", 2, 0, { giftName: "Абсурдно Толстый", giftGod: "nurgle" });
  assert.equal(spiritGift.items[0].type, "mutation");
  assert.equal(spiritGift.items[0].system.effects.ablativeWounds, 10);

  const decay = buildGiftItems(dpGiftsFor("nurgle").find(g => g.key === "toolsOfDecay"), "g-td", 2);
  assert.deepEqual(decay.items[0].system.weaponProps, [
    { key: "felling", rating: 2 },
    { key: "toxic", rating: 2 },
    { key: "rad", rating: "2d10" }
  ]);

  const blade = buildGiftItems(dpGiftsFor("tzeentch").find(g => g.key === "sorcerousBlade"), "g-sb", 2);
  assert.deepEqual(blade.items[0].system.weaponProps, [{ key: "force" }]);

  // Проверка, что 1..100 фильтр MUTATION_TABLE не пуст и не включает <1 или >100
  const valid1to100 = MUTATION_TABLE.filter(([lo, hi]) => lo >= 1 && hi <= 100);
  assert.ok(valid1to100.length >= 70);
  assert.equal(valid1to100.some(([lo, hi]) => lo < 1 || hi > 100), false);
});
