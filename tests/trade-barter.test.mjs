// tests/trade-barter.test.mjs
// Проверка движка системы Обмена и Торговли (Warhammer DBC: Кодекс Мены и Торговли).

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import {
  TRADE_RARITY_TABLE,
  TRADE_QUALITY,
  TRADE_SCALES,
  TRADE_SERVICES,
  TRADE_MARKETS,
  TRADE_TACTICS,
  TRADE_COMPLICATIONS,
  DEMAND_CATEGORY_LABELS,
  rarityRow,
  parseItemAvailability,
  effectiveLotRarity,
  itemDocToTradeLot,
  detectCargoSubtag,
  normalizeCustomMarket,
  mergeTradeMarkets,
  computeLotBaseValue,
  computeShipComponentBaseValue,
  describeLotPricing,
  marketDemandForLot,
  evaluateRequisitionAccess,
  computeBarterDeal,
  resolveHaggleOutcome,
  computeRequisitionCheck,
  suggestAutoBalanceOffer
} from "../module/constants/trade-barter.mjs";
import { gearNameRu } from "../module/constants/gear-localization.mjs";

const CUSTOM_WORLD_MARKETS = [
  {
    key: "custom_raider_pit",
    group: "Локальная станция кампании",
    name: "Яма Разорителей (Тест)",
    short: "Яма Разорителей",
    reqPolicy: "forbidden",
    jurisdiction: "Пиратская станция · Бартер",
    spread: 0.20,
    brokerSkill: 42,
    maxRarity: 3,
    acceptsHeretic: true,
    acceptsXenos: true,
    acceptsContraband: true,
    desc: "Тестовая локальная площадка кампании.",
    demand: { weaponry: 1.35, slave_combat: 1.45, holyGifts: 0.40 }
  },
  {
    key: "custom_chaos_covenant",
    group: "Локальная станция кампании",
    name: "Пепельный Культ (Тест)",
    short: "Пепельный Культ",
    reqPolicy: "chaos_only",
    jurisdiction: "Станция отступников",
    spread: 0.25,
    brokerSkill: 52,
    maxRarity: 4,
    acceptsHeretic: true,
    acceptsXenos: true,
    acceptsContraband: true,
    desc: "Культ-контрагент.",
    demand: { slave_psyker: 1.55, geneseed: 1.55, hereticTrophies: 1.45 }
  }
];

test("Шкала редкости R −5..+5 монотонна по ОЦ и базовые рынки универсальны (6 галактических, без хардкода кампаний)", () => {
  assert.equal(TRADE_RARITY_TABLE.length, 11);
  for (let i = 1; i < TRADE_RARITY_TABLE.length; i++) {
    assert.ok(TRADE_RARITY_TABLE[i].unit > TRADE_RARITY_TABLE[i - 1].unit, "unit ОЦ обязаны расти с редкостью");
    assert.ok(TRADE_RARITY_TABLE[i].lc > TRADE_RARITY_TABLE[i - 1].lc, "LC ОЦ обязаны расти с редкостью");
    assert.ok(TRADE_RARITY_TABLE[i].reqMod < TRADE_RARITY_TABLE[i - 1].reqMod, "reqMod обязан убывать с ростом R");
  }
  assert.equal(rarityRow(-5).reqMod, 70);
  assert.equal(rarityRow(0).reqMod, 0);
  assert.equal(rarityRow(5).reqMod, -70);
  assert.equal(Object.keys(TRADE_QUALITY).length, 5);
  assert.equal(Object.keys(TRADE_SCALES).length, 6);
  assert.ok(TRADE_SERVICES.length >= 10);
  assert.equal(TRADE_MARKETS.length, 6, "В системе по умолчанию только 6 универсальных галактических рынков");
  assert.ok(TRADE_MARKETS.every(m => !/сумереч|крюк|hook_/i.test(`${m.key} ${m.group} ${m.name}`)), "Никаких кампанейских станций в базовых рынках");
  assert.equal(TRADE_COMPLICATIONS.length, 10);
  assert.ok(Object.keys(DEMAND_CATEGORY_LABELS).length >= 25);
});

test("mergeTradeMarkets объединяет локальные площадки мира, переопределения и скрытые базовые рынки", () => {
  const merged = mergeTradeMarkets(CUSTOM_WORLD_MARKETS, ["xeno_bazaar"]);
  assert.equal(merged.length, 2 + 5);
  assert.equal(merged[0].key, "custom_raider_pit");
  assert.equal(merged[0].isCustom, true);
  assert.equal(merged.some(m => m.key === "xeno_bazaar"), false);

  const overridden = mergeTradeMarkets([{ key: "frontier_port", name: "Вольный Порт Сектора", spread: 30 }]);
  const fp = overridden.find(m => m.key === "frontier_port");
  assert.equal(fp.isCustom, true);
  assert.equal(fp.overridesBuiltin, true);
  assert.equal(fp.spread, 0.30);
  assert.equal(overridden.filter(m => m.key === "frontier_port").length, 1);

  const normPct = normalizeCustomMarket({ name: "Тест", spread: 25, brokerSkill: 120, maxRarity: 9 });
  assert.equal(normPct.spread, 0.25);
  assert.equal(normPct.brokerSkill, 95);
  assert.equal(normPct.maxRarity, 5);
});

test("Закон Юрисдикции работает для базовых и пользовательских мировых площадок", () => {
  const worldMarkets = mergeTradeMarkets(CUSTOM_WORLD_MARKETS);

  const frontierRenegade = evaluateRequisitionAccess("frontier_port", "renegade", { markets: worldMarkets });
  assert.equal(frontierRenegade.allowed, false);
  assert.equal(frontierRenegade.status, "blocked");

  const customLoyalist = evaluateRequisitionAccess("custom_raider_pit", "loyalist", { markets: worldMarkets });
  assert.equal(customLoyalist.allowed, false);

  const impLoyalist = evaluateRequisitionAccess("imperial_factorum", "loyalist", { markets: worldMarkets });
  assert.equal(impLoyalist.allowed, true);
  assert.equal(impLoyalist.mod, 0);

  const impRenegade = evaluateRequisitionAccess("imperial_factorum", "renegade", { markets: worldMarkets });
  assert.equal(impRenegade.allowed, false);

  const impForged = evaluateRequisitionAccess("imperial_factorum", "renegade", { forgedDocs: true, markets: worldMarkets });
  assert.equal(impForged.allowed, true);
  assert.equal(impForged.mod, -30);

  const chaosCustom = evaluateRequisitionAccess("custom_chaos_covenant", "chaos", { markets: worldMarkets });
  assert.equal(chaosCustom.allowed, true);
  assert.equal(chaosCustom.mod, -10);
});

test("Определение подтипов рабов, прогеноидов и спроса на базовых и локальных площадках", () => {
  const worldMarkets = mergeTradeMarkets(CUSTOM_WORLD_MARKETS);
  assert.equal(detectCargoSubtag({ name: "Пленные псайкеры в пси-кандалах", cargoType: "livingCargo" }), "slave_psyker");
  assert.equal(detectCargoSubtag({ name: "Боевые рабы, пит-файтеры и живые мишени", cargoType: "livingCargo" }), "slave_combat");
  assert.equal(detectCargoSubtag({ name: "Технорабы, сервитор-заготовки", cargoType: "livingCargo" }), "slave_tech");
  assert.equal(detectCargoSubtag({ name: "Стазис-капсулы с трофейным геносеменем (прогеноиды)" }), "geneseed");

  const psyDemandCult = marketDemandForLot("custom_chaos_covenant", { name: "Пленные псайкеры в пси-кандалах", cargoType: "livingCargo", heretical: true }, "offer", worldMarkets);
  assert.equal(psyDemandCult.mult, 1.55);
  assert.equal(psyDemandCult.blocked, false);

  const psyDemandImp = marketDemandForLot("imperial_factorum", { name: "Пленные псайкеры в пси-кандалах", cargoType: "livingCargo", heretical: true }, "offer", worldMarkets);
  assert.equal(psyDemandImp.blocked, true);
  assert.equal(psyDemandImp.mult, 0);

  const techSlavesForge = marketDemandForLot("mechanicus_forge", { name: "Технорабы, сервитор-заготовки", cargoType: "livingCargo" }, "offer", worldMarkets);
  assert.equal(techSlavesForge.mult, 1.25);
});

test("Бартер боевыми рабами на локальной площадке мира и расчёт встречного торга", () => {
  const worldMarkets = mergeTradeMarkets(CUSTOM_WORLD_MARKETS);
  const offerLots = [
    { name: "Боевые рабы, пит-файтеры и живые мишени", cargoType: "livingCargo", isCargo: true, lc: 2, qty: 1, rarity: 0, quality: "common", rarityManual: true }
  ];
  const wantLots = [
    { name: "Плазмаган Good.Q", isCargo: false, rarity: 2, quality: "good", scale: "single", qty: 1, rarityManual: true },
    { name: "Модификации силовой брони", isCargo: false, rarity: 1, quality: "common", scale: "pair", qty: 1, rarityManual: true }
  ];

  // 2 LC боевых рабов R0 = 680 ОЦ × 1.45 = 986 ОЦ
  assert.equal(computeLotBaseValue(offerLots[0]), 680);
  const deal = computeBarterDeal({
    marketKey: "custom_raider_pit",
    markets: worldMarkets,
    relation: 0,
    tactic: "commerce",
    negotiatorInf: 40,
    actorAlignment: "renegade",
    offerLots,
    wantLots
  });
  assert.equal(deal.reqAccess.allowed, false);
  assert.equal(deal.offerEffective, 986);
  assert.ok(deal.wantEffective > 360 && deal.wantEffective < 520, `Ожидали wantEffective ~432, получено ${deal.wantEffective}`);
  assert.equal(deal.autoAccept, true, "При перепокрытии >= 140% без вражды сделка должна приниматься автоматически");

  const winCharm = resolveHaggleOutcome({ tactic: "charm", playerRoll: 15, playerTarget: 60, brokerRoll: 70, brokerTarget: 42, deal });
  assert.equal(winCharm.verdict, "accepted");
  assert.equal(winCharm.repDelta, 1);

  const winIntim = resolveHaggleOutcome({ tactic: "intimidate", playerRoll: 20, playerTarget: 76, brokerRoll: 65, brokerTarget: 42, deal });
  assert.equal(winIntim.verdict, "accepted");
  assert.equal(winIntim.repDelta, -1);

  const failDeceive = resolveHaggleOutcome({ tactic: "deceive", playerRoll: 92, playerTarget: 50, brokerRoll: 20, brokerTarget: 50, deal: { ...deal, coverageRatio: 0.85, offerEffective: 150, wantEffective: 180 } });
  assert.ok(["rejected", "hostile"].includes(failDeceive.verdict));
  assert.ok(failDeceive.repDelta <= -1);
});

test("Калькулятор классической реквизиции учитывает юрисдикцию и параметры DoomBC", () => {
  const req = computeRequisitionCheck({
    inf: 40, rarity: 2, quality: "good", scale: "single",
    marketKey: "imperial_factorum", alignment: "loyalist"
  });
  assert.equal(req.access.allowed, true);
  assert.equal(req.target, 10);

  const reqFrontier = computeRequisitionCheck({
    inf: 40, rarity: 0, quality: "common", scale: "single",
    marketKey: "frontier_port", alignment: "renegade"
  });
  assert.equal(reqFrontier.access.allowed, false);
  assert.equal(Object.keys(TRADE_TACTICS).length, 4);
});

test("parseItemAvailability и itemDocToTradeLot точно переводят предметы компендиумов в лоты Биржи", () => {
  assert.equal(parseItemAvailability(2), 2);
  assert.equal(parseItemAvailability("+3 Чрезвычайно редко"), 3);
  assert.equal(parseItemAvailability("−4 Распространено"), -4);
  assert.equal(parseItemAvailability("Very Rare"), 2);

  const plasmaLot = itemDocToTradeLot({
    name: "Плазмаган Астартес",
    type: "weapon",
    uuid: "Compendium.warhammer-dbc.weapons.Item.abc123",
    system: { availability: 2, quality: "good", weaponType: "plasma", description: "Оружие Космодесанта" }
  }, { qty: 2 });
  assert.equal(plasmaLot.rarity, 2);
  assert.equal(plasmaLot.quality, "good");
  assert.equal(plasmaLot.category, "weaponry");
  assert.equal(plasmaLot.astartes, true);
  assert.equal(plasmaLot.itemUuid, "Compendium.warhammer-dbc.weapons.Item.abc123");
  assert.equal(computeLotBaseValue(plasmaLot), Math.round(105 * 1.45 * 1.30 * 2 * 2));

  const xenoLot = itemDocToTradeLot({
    name: "Сюрикенная катапульта",
    type: "weapon",
    folder: { name: "Аэльдари" },
    system: { availability: 3, quality: "common" }
  });
  assert.equal(xenoLot.xenos, true);
  assert.equal(xenoLot.rarity, 3);
});

test("Ребаланс экономики: корабельные узлы >> личное оружие, ксенотех не стоит 2 ОЦ, классы и корпуса адекватны", () => {
  const powerSwordGood = itemDocToTradeLot({
    name: "Силовой Меч",
    type: "weapon",
    system: { availability: 2, weaponClass: "melee", weaponType: "power" }
  }, { qualityOverride: "good" });
  const macroBattery = itemDocToTradeLot({
    name: "Макроорудия «Марс»",
    type: "component",
    system: { kind: "weapon", sp: 1, power: 4, space: 2, rarity: 0, weapon: { wType: "macrobattery" } }
  });
  const shipHullFrigate = itemDocToTradeLot({
    name: "Меч",
    type: "component",
    system: { kind: "hull", sp: 40, rarity: 0 }
  });

  const swordVal = computeLotBaseValue(powerSwordGood);
  const macroVal = computeLotBaseValue(macroBattery);
  const hullVal = computeLotBaseValue(shipHullFrigate);
  assert.ok(macroVal >= swordVal * 10, `Корабельное орудие (${macroVal}) обязано стоить минимум в 10× дороже Силового меча Good.Q (${swordVal})`);
  assert.ok(hullVal >= macroVal * 10, `Корпус фрегата (${hullVal}) обязан стоить минимум в 10× дороже базовой макробатареи (${macroVal})`);
  assert.ok(computeShipComponentBaseValue(macroBattery) >= 3500);
  assert.ok(describeLotPricing(macroBattery).includes("1 SP"));

  // Ксенотех из вложенной 3-уровневой папки с фракционной доступностью R -4 не может стоить 2 ОЦ
  const eldarLasgun = itemDocToTradeLot({
    name: "Эльдарский Лазган",
    type: "weapon",
    folder: { name: "Лазерное", folder: { name: "Стрелковое", folder: { name: "Азуриане" } } },
    system: { availability: -4, weaponClass: "basic", weaponType: "laser" }
  });
  const sling = itemDocToTradeLot({
    name: "Праща",
    type: "weapon",
    system: { availability: -4, weaponClass: "basic", weaponType: "lowtech" }
  });
  assert.equal(eldarLasgun.xenos, true);
  assert.ok(effectiveLotRarity(eldarLasgun) >= 1, "Галактическая редкость боевого ксенотеха должна быть не ниже R +1");
  assert.ok(computeLotBaseValue(eldarLasgun) >= 50, `Эльдарский лазган не может стоить копейки (${computeLotBaseValue(eldarLasgun)})`);
  assert.ok(computeLotBaseValue(eldarLasgun) >= computeLotBaseValue(sling) * 15);

  // Расходники (патроны/гранаты) существенно дешевле оружия той же редкости; силовая броня и щиты — дороже флака
  const ammoR2 = computeLotBaseValue(itemDocToTradeLot({ name: "Болт-снаряды", type: "ammo", system: { availability: 2 } }));
  const rifleR2 = computeLotBaseValue(itemDocToTradeLot({ name: "Плазмаган", type: "weapon", system: { availability: 2, weaponType: "plasma" } }));
  assert.ok(rifleR2 >= ammoR2 * 4, `Оружие (${rifleR2}) должно быть минимум в 4× дороже патронов (${ammoR2})`);

  const flakR1 = computeLotBaseValue(itemDocToTradeLot({ name: "Укреплённый Флак", type: "armor", system: { availability: 1, armorType: "flak", body: 6 } }));
  const powerArmR3 = computeLotBaseValue(itemDocToTradeLot({ name: "Силовая броня", type: "armor", system: { availability: 3, armorType: "power", body: 8 } }));
  const shieldR3 = computeLotBaseValue(itemDocToTradeLot({ name: "Розарий", type: "forcefield", system: { availability: 3, ratingMax: 50 } }));
  assert.ok(powerArmR3 > flakR1 * 5 && shieldR3 > flakR1 * 4);

  // Запрет открытой покупки ереси/ксенотеха на имперских рынках
  const impWantXeno = marketDemandForLot("imperial_factorum", eldarLasgun, "want");
  assert.equal(impWantXeno.blocked, true);
  const bazaarWantXeno = marketDemandForLot("xeno_bazaar", eldarLasgun, "want");
  assert.equal(bazaarWantXeno.blocked, false);
  assert.ok(bazaarWantXeno.mult <= 1.0);
});

test("gearNameRu не режет русские названия со слешем внутри скобок (узлы кораблей и моды)", () => {
  assert.equal(gearNameRu("Отсеки насильно набранных (Крейсеры/Гранд)"), "Отсеки насильно набранных (Крейсеры/Гранд)");
  assert.equal(gearNameRu("Мимикрирующий двигатель (Рейдеры/Фрегаты)"), "Мимикрирующий двигатель (Рейдеры/Фрегаты)");
  assert.equal(gearNameRu("Пернатое/Шипованное"), "Пернатое/Шипованное");
  assert.equal(gearNameRu("Refractor / Рефрактор"), "Рефрактор");
  assert.equal(gearNameRu("Aspergillum of Tarentum (Мод. брони) / Аспергилла Тарента"), "Аспергилла Тарента");
  assert.equal(gearNameRu("Медкит Эльдар / Eldar Medkit"), "Медкит Эльдар");
});

test("suggestAutoBalanceOffer и ручная цена customUnitValue работают предсказуемо", () => {
  assert.equal(computeLotBaseValue({ name: "Договорной лот", qty: 3, customUnitValue: 75 }), 225);
  const res = suggestAutoBalanceOffer({
    shortfall: 300,
    holdLots: [
      { id: "sup", name: "Припасы экипажа", avail: 3, effUnit: 120, shipSupply: true, canAdd: true, demand: { mult: 1.5 } },
      { id: "ban", name: "Запрет", avail: 2, effUnit: 0, canAdd: false, demand: { mult: 0 } },
      { id: "hi",  name: "Стимуляторы", avail: 2, effUnit: 160, canAdd: true, demand: { mult: 1.35 } },
      { id: "lo",  name: "Руда", avail: 5, effUnit: 100, canAdd: true, demand: { mult: 0.9 } }
    ]
  });
  assert.equal(res.remaining, 0);
  assert.ok(res.totalAdded >= 300, `Ожидали покрытие >= 300, получили ${res.totalAdded}`);
  assert.equal(res.picks.some(p => p.id === "sup"), false, "Корабельные припасы не трогаются автоподбором");
  assert.equal(res.picks.some(p => p.id === "hi"), true, "Приоритет — выгодный груз с высоким спросом");
});

test("TradeExchangeApp и шаблон свободны от ApplicationV2.state и кампанейского хардкода", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const appSrc = readFileSync(path.join(root, "module/apps/trade-exchange.mjs"), "utf8");
  const engSrc = readFileSync(path.join(root, "module/constants/trade-barter.mjs"), "utf8");
  const hbsSrc = readFileSync(path.join(root, "templates/apps/trade-exchange.hbs"), "utf8");

  assert.equal(/\bthis\.state\b/.test(appSrc), false, "ApplicationV2.state — read-only геттер, используйте tradeState");
  assert.match(appSrc, /decorateCogFrame\(el\)/, "decorateCogFrame принимает первым аргументом HTMLElement (el)");
  assert.equal(/полумрак|кесарион|драйзен|мирена|сумеречн|hook_hunters/i.test(appSrc), false, "В trade-exchange.mjs не должно быть хардкода конкретной кампании");
  assert.equal(/полумрак|сумеречн|чрево левиафана|клейма|hook_hunters/i.test(engSrc), false, "В trade-barter.mjs не должно быть хардкода конкретной кампании");
  assert.equal(/\.\.\/st\./.test(hbsSrc), false, "Избегайте ../st. внутри вложенных #each — предвычисляйте selected");
  assert.ok(hbsSrc.split(/\r?\n/).length <= 300, "Шаблон trade-exchange.hbs должен быть <= 300 строк");
});
