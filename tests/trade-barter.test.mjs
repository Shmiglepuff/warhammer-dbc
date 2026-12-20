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
import {
  createTradeDealTemplate,
  sanitizeTradeDeal,
  applyTradeDealPatch,
  createTradeContractTemplate,
  sanitizeTradeContract,
  applyTradeContractPatch,
  canViewTradeEntity,
  canEditTradeDeal,
  canDeleteTradeDeal,
  canEditTradeContract,
  canToggleContractMilestones,
  canDeleteTradeContract,
  applyTradeOpAsGM
} from "../module/apps/trade/store.mjs";
import {
  computeContractTotals,
  buildContractListVM
} from "../module/apps/trade/contracts-ui.mjs";
import {
  CURRENCY_ICON_PRESETS,
  BUILTIN_CURRENCIES,
  OPTIONAL_CURRENCY_PRESETS,
  RETAIL_POCKET_PRESETS,
  resolveCurrencyIcon,
  resolveArchivedCurrencyMeta,
  formatOcDecimal,
  formatCurrencyChatHtml,
  normalizeCustomCurrency,
  mergeTradeCurrencies,
  currencyRateForMarket,
  currencyUnitsToOc,
  ocToCurrencyUnits,
  preferredMarketCurrency,
  computeExchangeConversion,
  suggestWalletTopUp,
  evaluateCashCeiling
} from "../module/constants/trade-currencies.mjs";
import {
  buildActorWalletVM,
  canAdjustActorWallet
} from "../module/apps/trade/wallet-ui.mjs";
import {
  assessDealCommitAccess,
  precheckDealResources,
  executeDealCommit,
  executeContractFulfill
} from "../module/apps/trade/deal-commit.mjs";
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

test("Кастомные поправки ±ОЦ и контракты обмена (kind='contract') точно учитываются в computeBarterDeal", () => {
  const deal = computeBarterDeal({
    marketKey: "frontier_port",
    relation: 0,
    offerLots: [
      { id: "c1", kind: "contract", name: "Контракт: Рейд на орбитальную базу", unitValue: 1200, qty: 1 }
    ],
    wantLots: [
      { id: "w1", name: "Спецлот", qty: 1, customUnitValue: 1000 }
    ],
    offerBonusOc: 300,
    wantBonusOc: -200
  });
  // frontier_port имеет базовую маржу +16%: Контракт = 1200 + offerBonusOc 300 = 1500 ОЦ; want = round(1000 * 1.16) - 200 = 960 ОЦ
  assert.equal(deal.offerEffective, 1500);
  assert.equal(deal.wantEffective, 960);
  assert.equal(deal.offerBonusOc, 300);
  assert.equal(deal.wantBonusOc, -200);
  assert.ok(deal.coveragePct >= 140, `Ожидали покрытие >= 140%, получили ${deal.coveragePct}%`);
  assert.equal(deal.autoAccept, true);
});

test("Общее хранилище Биржи 3.0 (store.mjs): сделки, контракты, права и защита ГМ-полей в applyTradeOpAsGM", async () => {
  const mem = new Map([
    ["tradeDeals", []],
    ["tradeContracts", []],
    ["tradeHistory", []],
    ["tradeBroadcast", {}]
  ]);
  const prevGame = globalThis.game;
  const gmUser = { id: "u-gm", isGM: true };
  const playerA = { id: "u-p1", isGM: false };
  const playerB = { id: "u-p2", isGM: false };
  globalThis.game = {
    user: gmUser,
    users: { get: (id) => ({ "u-gm": gmUser, "u-p1": playerA, "u-p2": playerB })[id] || null },
    settings: {
      get: (_ns, k) => mem.get(k),
      set: async (_ns, k, v) => { mem.set(k, v); return v; }
    }
  };
  try {
    // 1. Шаблоны и санитайзеры
    const d0 = createTradeDealTemplate({ title: "Сделка у Верфи", marketKey: "frontier_port", createdBy: "u-p1" });
    const dClean = sanitizeTradeDeal({ ...d0, offerBonusOc: 99999999, relation: 9 });
    assert.equal(dClean.offerBonusOc, 5000000);
    assert.equal(dClean.relation, 2);
    const dPatched = applyTradeDealPatch(dClean, { wantBonusOc: -150 });
    assert.equal(dPatched.wantBonusOc, -150);
    // Пейлоады с __proto__ или подменённым прототипом отклоняются целиком
    assert.equal(applyTradeDealPatch(dClean, JSON.parse('{"wantBonusOc":-150,"__proto__":{"polluted":true}}')), null);
    assert.equal(applyTradeDealPatch(dClean, { wantBonusOc: -150, __proto__: { polluted: true } }), null);
    assert.equal(({}).polluted, undefined);

    // 2. Игрок создаёт сделку, пытаясь выставить gmHidden=true — релей обязан обнулить GM-поля
    const r1 = await applyTradeOpAsGM({ op: "upsertDeal", deal: { ...d0, gmHidden: true, allowPlayerEdit: false } }, playerA);
    assert.equal(r1, true);
    assert.equal(mem.get("tradeDeals").length, 1);
    assert.equal(mem.get("tradeDeals")[0].gmHidden, false, "Игрок не может скрыть сделку от других");
    assert.equal(mem.get("tradeDeals")[0].allowPlayerEdit, true, "Игрок не может заблокировать правку");
    assert.equal(canViewTradeEntity(mem.get("tradeDeals")[0], playerB), true);
    assert.equal(canEditTradeDeal(mem.get("tradeDeals")[0], playerB), true);

    // 3. ГМ блокирует сделку и скрывает её — игрок больше не может ни видеть, ни патчить
    const rLock = await applyTradeOpAsGM({ op: "patchDeal", dealId: d0.id, patch: { gmHidden: true, allowPlayerEdit: false } }, gmUser);
    assert.equal(rLock, true);
    assert.equal(canViewTradeEntity(mem.get("tradeDeals")[0], playerB), false);
    assert.equal(canEditTradeDeal(mem.get("tradeDeals")[0], playerA), false);
    const rBlocked = await applyTradeOpAsGM({ op: "patchDeal", dealId: d0.id, patch: { title: "Взлом" } }, playerA);
    assert.equal(rBlocked, false);

    // 4. Контракты обмена: создавать/править/удалять может только ГМ; этапы — игрок только при allowPlayerMilestones
    const c0 = createTradeContractTemplate({
      title: "Доставить археотех-контейнер",
      counterparty: "Кузница Архимагоса",
      workValueOc: 1800,
      createdBy: "u-gm",
      rewardItems: [{ id: "r1", name: "Плазменная пушка", qty: 1, customUnitValue: 2000 }]
    });
    // Игрок не может создавать контракты напрямую
    assert.equal(await applyTradeOpAsGM({ op: "upsertContract", contract: c0 }, playerA), false);
    // ГМ создаёт контракт с этапами и закрытым замком этапов
    const rC1 = await applyTradeOpAsGM({
      op: "upsertContract",
      contract: {
        ...c0,
        gmNote: "Секрет",
        allowPlayerMilestones: false,
        milestones: [{ id: "m1", text: "Выкрасть контейнер", done: false }, { id: "m2", text: "Сдать заказчику", done: false }]
      }
    }, gmUser);
    assert.equal(rC1, true);
    assert.equal(mem.get("tradeContracts")[0].gmNote, "Секрет");
    assert.equal(canEditTradeContract(mem.get("tradeContracts")[0], playerA), false);
    assert.equal(canToggleContractMilestones(mem.get("tradeContracts")[0], playerA), false);
    assert.equal(await applyTradeOpAsGM({ op: "patchContract", contractId: c0.id, patch: { milestones: [{ id: "m1", done: true }] } }, playerA), false);

    // ГМ разрешает игрокам отмечать этапы — игрок может ставить галочку, но НЕ менять награды или текст
    assert.equal(await applyTradeOpAsGM({ op: "patchContract", contractId: c0.id, patch: { allowPlayerMilestones: true } }, gmUser), true);
    assert.equal(canToggleContractMilestones(mem.get("tradeContracts")[0], playerB), true);
    assert.equal(await applyTradeOpAsGM({
      op: "patchContract",
      contractId: c0.id,
      patch: { title: "Подмена", rewardItems: [], milestones: [{ id: "m1", text: "Подмена текста", done: true }] }
    }, playerB), true);
    assert.equal(mem.get("tradeContracts")[0].title, "Доставить археотех-контейнер", "Игрок не может подменить название");
    assert.equal(mem.get("tradeContracts")[0].rewardItems.length, 1, "Игрок не может подменить награду");
    assert.equal(mem.get("tradeContracts")[0].milestones[0].text, "Выкрасть контейнер", "Игрок не может подменить текст этапа");
    assert.equal(mem.get("tradeContracts")[0].milestones[0].done, true, "Галочка этапа обновилась");

    const cPatched = applyTradeContractPatch(mem.get("tradeContracts")[0], { advanceOc: 200 });
    const totals = computeContractTotals(cPatched);
    assert.equal(totals.workTotal, 2000);
    assert.equal(totals.rewardTotal, 2000);
    assert.equal(totals.msDone, 1);
    assert.equal(totals.msTotal, 2);

    const vm = buildContractListVM([cPatched], cPatched.id, "all", playerA);
    assert.equal(vm.activeCount, 1);
    assert.equal(vm.list[0].msDone, 1);
    assert.equal(vm.list[0].rewardPreview, "Плазменная пушка");
    assert.equal(canDeleteTradeContract(cPatched, playerA), false);
    assert.equal(canDeleteTradeContract(cPatched, gmUser), true);
    assert.equal(canDeleteTradeDeal(mem.get("tradeDeals")[0], playerB), false);

    // 5. История и запрет broadcast для игрока
    const rHist = await applyTradeOpAsGM({ op: "appendHistory", entry: { time: "12:00", market: "Порт", summary: "Обмен", offer: 500, want: 500 } }, playerA);
    assert.equal(rHist, true);
    assert.equal(mem.get("tradeHistory").length, 1);
    const rCastPlayer = await applyTradeOpAsGM({ op: "broadcast", tab: "contracts" }, playerA);
    assert.equal(rCastPlayer, false, "Транслировать окно всем может только ГМ");
    const rCastGM = await applyTradeOpAsGM({ op: "broadcast", tab: "contracts", contractId: c0.id }, gmUser);
    assert.equal(rCastGM, true);
    assert.equal(mem.get("tradeBroadcast").tab, "contracts");

    // 6. Удаление контракта — только ГМ
    assert.equal(await applyTradeOpAsGM({ op: "deleteContract", contractId: c0.id }, playerA), false);
    const rDel = await applyTradeOpAsGM({ op: "deleteContract", contractId: c0.id }, gmUser);
    assert.equal(rDel, true);
    assert.equal(mem.get("tradeContracts").length, 0);
  } finally {
    globalThis.game = prevGame;
  }
});

test("Триада валют (Троны/Скрип/Ауритий), курсы по площадкам, меняла, автодобивка и мягкий порог наличности", () => {
  assert.equal(BUILTIN_CURRENCIES.length, 3, "По умолчанию только 3 каноничные валюты: Трон Гельт, Скрип, Ауритий");
  assert.ok(OPTIONAL_CURRENCY_PRESETS.length >= 6);
  assert.ok(RETAIL_POCKET_PRESETS.length >= 10);

  // Курсы и юрисдикция валют
  const impMarket = TRADE_MARKETS.find(m => m.key === "imperial_factorum");
  const frontMarket = TRADE_MARKETS.find(m => m.key === "frontier_port");
  const chaosMarket = TRADE_MARKETS.find(m => m.key === "chaos_blackmarket");

  assert.equal(currencyRateForMarket("thrones", impMarket).mult, 1.0);
  assert.equal(currencyRateForMarket("thrones", frontMarket).mult, 0.6);
  assert.equal(currencyRateForMarket("thrones", chaosMarket).blocked, true, "Имперские Троны не ходят у Хаоса");
  assert.equal(currencyRateForMarket("scrip", frontMarket).mult, 1.0);
  assert.equal(currencyRateForMarket("aurite", chaosMarket).mult, 0.8);
  assert.equal(currencyRateForMarket("aurite", chaosMarket).blocked, false, "Слитки Аурития принимают почти везде");

  // 10 Тронов = 1 ОЦ в Империуме (пачка Лхо = 10 Θ)
  assert.equal(ocToCurrencyUnits("thrones", 1, impMarket), 10);
  assert.equal(currencyUnitsToOc("thrones", 100, impMarket).effectiveOc, 10);
  assert.equal(currencyUnitsToOc("thrones", 100, frontMarket).effectiveOc, 6);
  assert.equal(currencyUnitsToOc("aurite", 10, frontMarket).effectiveOc, 100);

  // Пользовательская валюта мира + привязка к площадке + ересь
  const warpShard = normalizeCustomCurrency({ ...OPTIONAL_CURRENCY_PRESETS.find(p => p.presetKey === "warp_shards") });
  const mergedCur = mergeTradeCurrencies([warpShard]);
  assert.equal(mergedCur.length, 4);
  assert.equal(currencyRateForMarket(warpShard, impMarket, mergedCur).blocked, true, "Варп-осколки запрещены в Империуме");
  assert.equal(currencyRateForMarket(warpShard, chaosMarket, mergedCur).mult, 1.25);

  const boundToken = normalizeCustomCurrency({ name: "Жетон доков", short: "Жетон", symbol: "¤", ocPerUnit: 0.1, boundMarketKey: "frontier_port" });
  assert.equal(currencyRateForMarket(boundToken, frontMarket).mult, 1.0);
  assert.equal(currencyRateForMarket(boundToken, impMarket).mult, 0.2);

  // Меняла площадки (комиссия 5%..20%)
  const ex = computeExchangeConversion({ fromCurrency: "thrones", toCurrency: "aurite", amount: 1000, market: impMarket });
  assert.equal(ex.allowed, true);
  assert.ok(ex.outUnits >= 8 && ex.outUnits <= 9, `1000 Θ (100 ОЦ) с комиссией ~7% → 9 Au, получили ${ex.outUnits}`);
  assert.equal(preferredMarketCurrency(impMarket, BUILTIN_CURRENCIES, { preferTier: "retail" }).key, "thrones");
  assert.equal(preferredMarketCurrency(frontMarket, BUILTIN_CURRENCIES, { preferTier: "retail" }).key, "scrip");

  // Автодобивка хвоста из кошелька и казны
  const topUp = suggestWalletTopUp({
    actorWallet: { scrip: 250, thrones: 100 },
    shipWallet: { aurite: 10 },
    shortfallOc: 45,
    market: frontMarket
  });
  assert.ok(topUp.totalAddedOc >= 45 && topUp.remainingOc === 0, `Ожидали закрыть 45 ОЦ, осталось ${topUp.remainingOc}`);

  // Мягкий порог наличности: покупка корабельного узла за Троны даёт штраф, за Ауритий — без штрафа
  const macroBattery = itemDocToTradeLot({
    name: "Макроорудия",
    type: "component",
    system: { kind: "weapon", sp: 1, power: 4, space: 2, rarity: 0, weapon: { wType: "macrobattery" } }
  });
  const dealRetailCash = computeBarterDeal({
    marketKey: "imperial_factorum",
    offerLots: [{ id: "m1", kind: "currency", currencyKey: "thrones", ocPerUnit: 0.1, currencyTier: "retail", name: "Троны", qty: 50000 }],
    wantLots: [macroBattery]
  });
  assert.ok(dealRetailCash.warnings.some(w => /мелкой розничной валютой/i.test(w.text)), "Должно быть мягкое предупреждение о мелкой рознице");
  assert.ok(dealRetailCash.breakdown.some(b => b.val <= -15), "Должен применяться штраф к торгу −15..−25");
  assert.equal(dealRetailCash.autoAccept, false);

  const dealBullion = computeBarterDeal({
    marketKey: "imperial_factorum",
    offerLots: [{ id: "m2", kind: "currency", currencyKey: "aurite", ocPerUnit: 10, currencyTier: "bullion", name: "Ауритий", qty: 700 }],
    wantLots: [macroBattery]
  });
  assert.equal(dealBullion.warnings.some(w => /мелкой розничной валютой/i.test(w.text)), false, "Слитки Аурития идут без штрафа порога наличности");
  assert.equal(evaluateCashCeiling({ offerItems: dealBullion.offerItems, wantItems: dealBullion.wantItems }).triggered, false);
});

test("GM-релей transferWallet переводит валюту между актёрами с проверкой прав и баланса", async () => {
  const prevGame = globalThis.game;
  const gmUser = { id: "u-gm", isGM: true };
  const playerA = { id: "u-p1", isGM: false };
  const playerB = { id: "u-p2", isGM: false };
  const makeMockActor = (id, type, ownerId, wallet) => {
    const a = {
      id, type,
      ownership: { [ownerId]: 3 },
      testUserPermission: (u, lvl) => u.isGM || (u.id === ownerId && lvl === "OWNER"),
      system: { wallet: { ...wallet } },
      update: async (patch) => {
        for (const [k, v] of Object.entries(patch)) {
          const curKey = k.replace(/^system\.wallet\./, "");
          a.system.wallet[curKey] = v;
        }
      }
    };
    return a;
  };
  const a1 = makeMockActor("act1", "character", "u-p1", { thrones: 200, aurite: 5 });
  const a2 = makeMockActor("act2", "ship", "u-gm", { aurite: 10 });
  globalThis.game = {
    user: gmUser,
    actors: { get: (id) => ({ act1: a1, act2: a2 })[id] || null },
    users: { get: (id) => ({ "u-gm": gmUser, "u-p1": playerA, "u-p2": playerB })[id] || null },
    settings: { get: () => [], set: async () => [] }
  };
  try {
    // Чужой игрок не может списать деньги с a1
    assert.equal(await applyTradeOpAsGM({ op: "transferWallet", fromActorId: "act1", toActorId: "act2", currencyKey: "aurite", amount: 2 }, playerB), false);
    // Владелец a1 не может перевести больше баланса
    assert.equal(await applyTradeOpAsGM({ op: "transferWallet", fromActorId: "act1", toActorId: "act2", currencyKey: "aurite", amount: 99 }, playerA), false);
    // Владелец a1 переводит 3 Au в Казну корабля a2
    assert.equal(await applyTradeOpAsGM({ op: "transferWallet", fromActorId: "act1", toActorId: "act2", currencyKey: "aurite", amount: 3 }, playerA), true);
    assert.equal(a1.system.wallet.aurite, 2);
    assert.equal(a2.system.wallet.aurite, 13);
  } finally {
    globalThis.game = prevGame;
  }
});

test("TradeExchangeApp, хранилище и шаблоны свободны от ApplicationV2.state, кампанейского хардкода и битых путей иконок", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const appSrc = readFileSync(path.join(root, "module/apps/trade-exchange.mjs"), "utf8");
  const engSrc = readFileSync(path.join(root, "module/constants/trade-barter.mjs"), "utf8");
  const curSrc = readFileSync(path.join(root, "module/constants/trade-currencies.mjs"), "utf8");
  const curEdSrc = readFileSync(path.join(root, "module/apps/trade-currency-editor.mjs"), "utf8");
  const walSrc = readFileSync(path.join(root, "module/apps/trade/wallet-ui.mjs"), "utf8");
  const storeSrc = readFileSync(path.join(root, "module/apps/trade/store.mjs"), "utf8");
  const ctUiSrc = readFileSync(path.join(root, "module/apps/trade/contracts-ui.mjs"), "utf8");
  const hbsSrc = readFileSync(path.join(root, "templates/apps/trade-exchange.hbs"), "utf8");
  const ctHbsSrc = readFileSync(path.join(root, "templates/apps/trade/tab-contracts.hbs"), "utf8");

  assert.equal(/\bthis\.state\b/.test(appSrc), false, "ApplicationV2.state — read-only геттер, используйте tradeState");
  assert.match(appSrc, /decorateCogFrame\(el\)/, "decorateCogFrame принимает первым аргументом HTMLElement (el)");
  assert.equal(/полумрак|кесарион|драйзен|мирена|сумеречн|hook_hunters/i.test(appSrc), false, "В trade-exchange.mjs не должно быть хардкода конкретной кампании");
  assert.equal(/полумрак|сумеречн|чрево левиафана|клейма|hook_hunters/i.test(engSrc), false, "В trade-barter.mjs не должно быть хардкода конкретной кампании");
  assert.equal(/полумрак|кесарион|сумеречн|hook_hunters/i.test(curSrc + curEdSrc + walSrc + storeSrc + ctUiSrc + ctHbsSrc), false, "В валютах, кошельке, store, contracts-ui и tab-contracts не должно быть хардкода кампании");
  assert.equal(/\.\.\/st\./.test(hbsSrc), false, "Избегайте ../st. внутри вложенных #each — предвычисляйте selected");
  assert.ok(hbsSrc.split(/\r?\n/).length <= 300, "Шаблон trade-exchange.hbs должен быть <= 300 строк");
  assert.equal(/gear-purity\.webp/.test(hbsSrc), false, "Все иконки вкладок должны ссылаться на существующие ассеты");
});

test("Фирменные живописные WebP-иконки валют существуют, валидны и автомигрируют старые .svg", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const prefix = "systems/warhammer-dbc/";
  const expectedPattern = /^systems\/warhammer-dbc\/assets\/rogue-trader\/currency\/[a-z0-9-]+\.webp$/;

  assert.equal(CURRENCY_ICON_PRESETS.length, 9, "Должно быть 9 фирменных иконок валют (3 базовых + 6 лорных)");

  const iconPaths = new Set();
  for (const preset of CURRENCY_ICON_PRESETS) {
    assert.match(preset.icon, expectedPattern, `Некорректный путь иконки пресета ${preset.key}`);
    iconPaths.add(preset.icon);
  }
  for (const cur of [...BUILTIN_CURRENCIES, ...OPTIONAL_CURRENCY_PRESETS]) {
    const resolved = resolveCurrencyIcon(cur);
    assert.match(resolved, expectedPattern, `Валюта ${cur.key || cur.presetKey} должна разрешаться в WebP-иконку`);
    iconPaths.add(resolved);
  }

  for (const relUrl of iconPaths) {
    const diskPath = path.join(root, relUrl.slice(prefix.length));
    const buf = readFileSync(diskPath);
    assert.ok(buf.length > 2000, `WebP ${relUrl} не должен быть пустым`);
    assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `WebP ${relUrl} должен начинаться с RIFF`);
    assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `WebP ${relUrl} должен иметь заголовок WEBP`);
  }

  // Старые сохранённые .svg пути валют автоматически мигрируют на .webp
  assert.equal(
    resolveCurrencyIcon({ icon: "systems/warhammer-dbc/assets/rogue-trader/currency/thrones.svg" }),
    "systems/warhammer-dbc/assets/rogue-trader/currency/thrones.webp"
  );

  // normalizeCustomCurrency сохраняет валидную кастомную иконку и отбрасывает опасные URI
  const customOk = normalizeCustomCurrency({
    name: "Кредит Сектора",
    symbol: "Cr",
    icon: "systems/warhammer-dbc/assets/rogue-trader/currency/station-token.webp",
    ocPerUnit: 0.2
  });
  assert.equal(customOk.icon, "systems/warhammer-dbc/assets/rogue-trader/currency/station-token.webp");

  const customUnsafe = normalizeCustomCurrency({
    name: "Вредоносный жетон",
    symbol: "X",
    tone: "chaos",
    icon: "javascript:alert(1)",
    ocPerUnit: 0.5
  });
  assert.equal(customUnsafe.icon, "systems/warhammer-dbc/assets/rogue-trader/currency/warp-shards.webp");
  assert.equal(resolveCurrencyIcon({ tone: "gold", icon: "data:text/html,<svg>" }), "systems/warhammer-dbc/assets/rogue-trader/currency/thrones.webp");

  // Десятые ОЦ и чат-бейдж валюты
  assert.equal(formatOcDecimal(0), "0");
  assert.equal(formatOcDecimal(0.1), "0.1");
  assert.equal(formatOcDecimal(1.5), "1.5");
  assert.equal(formatOcDecimal(10), "10");
  const badgeHtml = formatCurrencyChatHtml(BUILTIN_CURRENCIES[0], 50);
  assert.match(badgeHtml, /class="wh-chat-cur-ico"/);
  assert.match(badgeHtml, /thrones\.webp/);
  assert.equal(/<script/i.test(badgeHtml), false);
});

test("Кошелёк показывает десятые ОЦ, архивные валюты и уважает настройку lockPlayerWallets", () => {
  const prevGame = globalThis.game;
  let locked = false;
  const playerUser = { id: "u-p1", isGM: false };
  const gmUser = { id: "u-gm", isGM: true };
  globalThis.game = {
    user: playerUser,
    settings: { get: (_ns, key) => (key === "lockPlayerWallets" ? locked : []) }
  };
  try {
    const actor = {
      id: "pc1",
      type: "character",
      isOwner: true,
      system: { wallet: { scrip: 1, station_token: 25 } }
    };
    const vm = buildActorWalletVM(actor, BUILTIN_CURRENCIES);
    assert.equal(vm.entries.length, 2, "Активный Скрип и архивный Жетон станции оба видны");
    const scripRow = vm.entries.find(e => e.key === "scrip");
    const archRow = vm.entries.find(e => e.key === "station_token");
    assert.equal(scripRow.ocFmt, "0.1", "1 Скрип должен показываться как 0.1 ОЦ, а не 0 ОЦ");
    assert.equal(archRow.archived, true, "Скрытая/удалённая валюта помечается архивной");
    assert.equal(vm.totalOcFmt, "2.6", "Сумма 0.1 + 2.5 ОЦ = 2.6 ОЦ");
    assert.equal(vm.canEdit, true);
    assert.equal(vm.canTransact, true);
    assert.ok(resolveArchivedCurrencyMeta("custom_old_mark").icon.endsWith(".webp"));

    // Включаем блокировку ручного редактирования кошелька ГМом
    locked = true;
    assert.equal(canAdjustActorWallet(actor, playerUser), false, "Игрок не может править баланс при lockPlayerWallets=true");
    assert.equal(canAdjustActorWallet(actor, gmUser), true, "ГМ всегда может править баланс");
    const vmLocked = buildActorWalletVM(actor, BUILTIN_CURRENCIES);
    assert.equal(vmLocked.canEdit, false);
    assert.equal(vmLocked.canTransact, true, "Переводы и быт остаются доступны владельцу");
  } finally {
    globalThis.game = prevGame;
  }
});

test("Атомарное закрытие сделки и исполнение контракта (deal-commit.mjs): защита от частичного списания, дюпа и крашей", async () => {
  const gmUser = { id: "u-gm", isGM: true };
  const playerUser = { id: "u-p1", isGM: false };

  const makeActor = (id, type, ownerId, wallet = {}, initItems = []) => {
    const itemsMap = new Map(initItems.map(it => [it.id, it]));
    const actor = {
      id,
      name: id,
      type,
      isOwner: ownerId === "u-p1",
      ownership: { [ownerId]: 3 },
      system: {
        wallet: { ...wallet },
        supplies: { value: 2, max: 6 },
        hullIntegrity: { value: 40, max: 60 },
        crew: { population: 80 },
        derived: { supplies: { max: 6 }, hullIntegrityMax: 60, cpMax: 100 },
        shipRelation: type === "ship" ? "player" : undefined
      },
      items: {
        get: (k) => itemsMap.get(k) || null,
        size: () => itemsMap.size
      },
      createdItems: [],
      deletedItems: [],
      testUserPermission: (u, level) => u?.isGM || (level === "OWNER" && u?.id === ownerId),
      async update(patch) {
        for (const [k, v] of Object.entries(patch)) {
          if (k.startsWith("system.wallet.")) {
            actor.system.wallet[k.slice("system.wallet.".length)] = v;
          } else if (k === "system.supplies.value") {
            actor.system.supplies.value = v;
          }
        }
      },
      async createEmbeddedDocuments(_kind, docs) {
        actor.createdItems.push(...docs);
      },
      async updateEmbeddedDocuments(_kind, upds) {
        for (const u of upds) {
          const it = itemsMap.get(u._id);
          if (it && u["system.quantity"] != null) it.system.quantity = u["system.quantity"];
        }
      },
      async deleteEmbeddedDocuments(_kind, ids) {
        for (const did of ids) {
          itemsMap.delete(did);
          actor.deletedItems.push(did);
        }
      }
    };
    return actor;
  };

  const ship = makeActor("ship1", "ship", "u-gm", { aurite: 10 }, [
    { id: "c1", name: "Специи", type: "cargo", system: { quantity: 2 } }
  ]);
  const pc = makeActor("pc1", "character", "u-p1", { scrip: 200 }, []);

  // 1) Игрок без прав на корабль НЕ может закрыть сделку с грузом корабля локально (защита от бесплатных покупок!)
  const dealWithShipCargo = {
    id: "d1",
    offerLots: [{ id: "o1", shipItemId: "c1", qty: 1 }],
    wantLots: [{ id: "w1", itemUuid: "Compendium.test.sword", qty: 1, quality: "common" }]
  };
  const accessPlayer = assessDealCommitAccess({ dealRecord: dealWithShipCargo, ship, pc, recip: pc, user: playerUser });
  assert.equal(accessPlayer.canCommitDirectly, false);
  assert.equal(accessPlayer.needsGmRelay, true);
  const blockedRes = await executeDealCommit({
    dealRecord: dealWithShipCargo,
    computedDeal: { market: { short: "Порт" }, offerItems: [], wantItems: [], offerEffective: 100, wantEffective: 100 },
    ship, pc, recip: pc, activeCurrencies: BUILTIN_CURRENCIES, requester: playerUser, postChat: false
  });
  assert.equal(blockedRes.ok, false);
  assert.equal(pc.createdItems.length, 0, "При отказе прав предметы не должны создаваться");

  // 2) Предварительная проверка остатков отменяет сделку ДО любых списаний при нехватке денег
  const overSpendDeal = {
    id: "d2",
    offerLots: [
      { id: "o1", shipItemId: "c1", qty: 1 },
      { id: "o2", kind: "currency", currencyKey: "scrip", walletSource: "actor", qty: 999 }
    ],
    wantLots: [{ id: "w1", kind: "service", serviceKey: "supplies_month", qty: 1 }]
  };
  assert.equal(precheckDealResources({ dealRecord: overSpendDeal, ship, pc, activeCurrencies: BUILTIN_CURRENCIES }).ok, false);

  // 3) Полный успешный коммит ГМом: списывает груз, списывает валюту, начисляет сдачу и обновляет припасы без ReferenceError!
  const fullDeal = {
    id: "d3",
    offerLots: [
      { id: "o1", shipItemId: "c1", qty: 1 },
      { id: "o2", kind: "currency", currencyKey: "scrip", walletSource: "actor", qty: 50 }
    ],
    wantLots: [
      { id: "w1", kind: "currency", currencyKey: "aurite", currencyTier: "bullion", qty: 2 },
      { id: "w2", kind: "service", serviceKey: "supplies_month", qty: 2 }
    ]
  };
  const okRes = await executeDealCommit({
    dealRecord: fullDeal,
    computedDeal: { market: { short: "Порт" }, offerItems: [], wantItems: [], offerEffective: 120, wantEffective: 100 },
    ship, pc, recip: pc, activeCurrencies: BUILTIN_CURRENCIES,
    takeChange: true, changeCur: BUILTIN_CURRENCIES[1], changeUnits: 20, changeTargetIsShip: false,
    requester: gmUser, postChat: false
  });
  assert.equal(okRes.ok, true);
  assert.equal(ship.items.get("c1").system.quantity, 1, "Количество груза уменьшилось на 1");
  assert.equal(ship.system.supplies.value, 4, "Услуга припасов +2 мес применена");
  assert.equal(pc.system.wallet.scrip, 170, "200 - 50 оплаты + 20 сдачи = 170 (атомарно при pc === recip)");
  assert.equal(pc.system.wallet.aurite, 2, "Полученные 2 Au начислены получателю");

  // 4) Контракт может исполнить ТОЛЬКО ГМ и только один раз
  const ct = {
    id: "ct1", title: "Доставка груза", status: "active",
    milestones: [{ id: "m1", text: "Доставить", done: false }],
    rewardItems: [{ id: "r1", kind: "currency", currencyKey: "aurite", walletSource: "ship", qty: 5 }]
  };
  const ctDeny = await executeContractFulfill({ contract: ct, ship, recip: pc, requester: playerUser });
  assert.equal(ctDeny.ok, false, "Игрок не может исполнять контракт");
  const ctOk = await executeContractFulfill({ contract: ct, ship, recip: pc, requester: gmUser });
  assert.equal(ctOk.ok, true);
  assert.equal(ship.system.wallet.aurite, 15, "5 Au награды зачислено в Казну корабля");
  const ctDup = await executeContractFulfill({ contract: { ...ct, status: "completed" }, ship, recip: pc, requester: gmUser });
  assert.equal(ctDup.ok, false, "Повторное исполнение завершённого контракта заблокировано");
});
