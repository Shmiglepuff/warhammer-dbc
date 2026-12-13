// tests/cold-trader.test.mjs
// Полная проверка элитного архетипа «Холодный Торговец» (Cold Trader · 2000 XP):
// регистрация в реестре, иконки/арт, парсер требований, снаряжение, движок Хаба Элиток и механики бросков.

import test from "node:test";
import assert from "node:assert/strict";

import { COLD_TRADER_ELITE } from "../module/constants/elites/cold-trader.mjs";
import {
  COLD_TRADE_PROFILES,
  COLD_TRADE_CATEGORIES,
  COLD_TRADE_NETWORK_TIERS,
  COLD_TRADE_CATALOG,
  COLD_TRADE_LOT_BY_ID,
  COLD_TRADE_WEAPON_MODS,
  COLD_TRADE_ISSUED_GEAR,
  findColdTradeArsenalItemByName,
  evaluateColdTradeLot,
  buildColdTradeItemData,
  rollColdTradeLead
} from "../module/constants/elites/cold-trade-catalog.mjs";
import { WEAPON_PROPERTIES } from "../module/constants/weapon-properties.mjs";
import { renderColdTradeCatalogSection, executeSecretContractForLot, grantColdTradeLotToActor } from "../module/automation/apps/elite-hub/cold-trade-ui.mjs";
import {
  isKleppaActor,
  hasKleppaItem,
  findKleppaPresencesOnScene,
  detectWarpChatEvent,
  evaluateKleppaVeilSignal,
  checkSceneKleppaVeilReaction,
  resetKleppaVeilState
} from "../module/automation/rules/kleppa-veil-sense.mjs";
import { ELITE_ARCHETYPES, ELITE_TRAITS_LIBRARY, ELITE_TALENTS_LIBRARY } from "../module/constants/elite-archetypes.mjs";
import { eliteEmblemPath } from "../module/constants/elite-icons.mjs";
import { archetypeArtKey } from "../module/constants/archetype-art.mjs";
import { eliteRaceMatch, parseEliteBaseXp } from "../module/helpers/elites.mjs";
import { eliteReqRows, eliteCharParts } from "../module/sheets/character/elite-requirements.mjs";
import { parseGearTokens, grantResolvedEliteGear, buildEliteTraitItems, buildEliteTalentItems } from "../module/automation/rules/elite-gear.mjs";
import { EXTRA_TALENT_MECH } from "../module/automation/rules/talent-pack.mjs";
import {
  CORE_ELITE_ENGINES,
  computeEngineCaps,
  getEngineDefsForActor,
  getEngineState,
  updateEngineCounter,
  resetEngineState,
  addEngineListEntry,
  spendEngineAction
} from "../module/automation/apps/elite-engine-hub.mjs";

function makeColdTraderActor(overrides = {}) {
  const flagStore = {};
  const actor = {
    id: "ct-1",
    uuid: "Actor.ct-1",
    name: "Лорд-Брокер Вейн",
    type: "character",
    isOwner: true,
    system: {
      race: overrides.race ?? "human",
      eliteArchetypes: overrides.eliteArchetypes ?? [{ name: "Холодный Торговец", xp: 2000, order: 0 }],
      eliteArchetype: overrides.eliteArchetype ?? "Холодный Торговец",
      characteristics: {
        fel: { total: 45, bonus: 4 },
        int: { total: 40, bonus: 4 },
        per: { total: 35, bonus: 3 },
        inf: { total: 40, bonus: 4 },
        ...(overrides.characteristics || {})
      },
      skills: {
        commerce: { rank: "trained" },
        deceive:  { rank: "trained" },
        charm:    { rank: "trained" },
        inquiry:  { rank: "untrained" },
        ...(overrides.skills || {})
      },
      groupSkills: {
        commonLore: overrides.commonLore ?? [{ specialty: "Преступный мир", rank: "knows" }],
        forbiddenLore: overrides.forbiddenLore ?? []
      },
      experience: { current: 2500, spent: 4000, spentElite: 0 },
      ...(overrides.systemExtra || {})
    },
    items: overrides.items ?? [],
    flags: flagStore,
    getFlag(ns, key) {
      return key.split(".").reduce((acc, part) => (acc && typeof acc === "object" ? acc[part] : undefined), flagStore[ns]);
    },
    async setFlag(ns, key, val) {
      flagStore[ns] ??= {};
      const parts = key.split(".");
      let cur = flagStore[ns];
      for (let i = 0; i < parts.length - 1; i++) {
        cur[parts[i]] ??= {};
        cur = cur[parts[i]];
      }
      cur[parts.at(-1)] = val;
    }
  };
  return actor;
}

test("Холодный Торговец зарегистрирован в ELITE_ARCHETYPES, ELITE_TRAITS_LIBRARY и ELITE_TALENTS_LIBRARY с иконкой и артом", () => {
  const entry = ELITE_ARCHETYPES.find(e => e.name === "Холодный Торговец");
  assert.ok(entry, "Холодный Торговец должен быть в ELITE_ARCHETYPES");
  assert.equal(entry, COLD_TRADER_ELITE);
  assert.equal(parseEliteBaseXp(entry), 2000);
  assert.equal(entry.traits.length, 3);
  assert.equal(entry.talents.length, 8);

  assert.equal(eliteEmblemPath(entry), "systems/warhammer-dbc/assets/elite-icons/elite-roguetrader.webp");
  assert.equal(archetypeArtKey(entry), "arch-rogue");

  const libTraits = ELITE_TRAITS_LIBRARY.filter(t => t.folder === "Холодный Торговец");
  const libTalents = ELITE_TALENTS_LIBRARY.filter(t => t.folder === "Холодный Торговец");
  assert.equal(libTraits.length, 3);
  assert.equal(libTalents.length, 8);
  assert.ok(libTalents.some(t => /Secret Contract.*Тайный Контракт/i.test(t.name)), "Талант T3 «Тайный Контракт» должен быть в библиотеке талантов");

  for (const t of buildEliteTraitItems(COLD_TRADER_ELITE)) {
    assert.equal(t.img, "systems/warhammer-dbc/assets/elite-icons/elite-roguetrader.webp");
  }
  for (const t of buildEliteTalentItems(COLD_TRADER_ELITE)) {
    assert.equal(t.img, "systems/warhammer-dbc/assets/elite-icons/elite-roguetrader.webp");
    assert.equal(t.system.aptitudes.length, 2);
  }

  for (const race of ["human", "squat", "ratling", "azuriane", "drukhari"]) {
    assert.equal(eliteRaceMatch(entry, { system: { race } }), true, `race '${race}' должна подходить под «Любая»`);
  }

  const charParts = eliteCharParts(entry.charBonus);
  assert.deepEqual(
    charParts.map(p => [p.stats[0], p.sign * p.amount]),
    [["fel", 4], ["int", 3], ["per", 2]]
  );
});

test("eliteReqRows корректно проверяет все требования Холодного Торговца (включая «или» со скобками)", () => {
  const actorOkUnderworld = makeColdTraderActor();
  const rows1 = eliteReqRows(COLD_TRADER_ELITE, actorOkUnderworld);
  const loreRow1 = rows1.find(r => /Common Lore \(Underworld\)/i.test(r.text));
  assert.ok(loreRow1, "Строка Common Lore (Underworld)+0 или Forbidden Lore (Xenos)+0 должна присутствовать");
  assert.equal(loreRow1.ok, true, "Подходит по Common Lore (Преступный мир)+0");
  assert.equal(rows1.filter(r => r.ok === false).length, 0, "Все проверяемые требования выполнены");

  const actorOkXenos = makeColdTraderActor({
    commonLore: [],
    forbiddenLore: [{ specialty: "Ксеносы", rank: "knows" }]
  });
  const rows2 = eliteReqRows(COLD_TRADER_ELITE, actorOkXenos);
  const loreRow2 = rows2.find(r => /Forbidden Lore \(Xenos\)/i.test(r.text));
  assert.equal(loreRow2.ok, true, "Подходит по Forbidden Lore (Ксеносы)+0");

  const actorOkMedicae = makeColdTraderActor({
    commonLore: [],
    forbiddenLore: [],
    skills: { commerce: { rank: "trained" }, deceive: { rank: "trained" }, charm: { rank: "trained" }, medicae: { rank: "knows" } }
  });
  const rowsMed = eliteReqRows(COLD_TRADER_ELITE, actorOkMedicae);
  const loreRowMed = rowsMed.find(r => /Common Lore \(Underworld\)/i.test(r.text));
  assert.equal(loreRowMed.ok, true, "Подходит по Medicae+0");

  const actorMissingLore = makeColdTraderActor({ commonLore: [], forbiddenLore: [] });
  const rows3 = eliteReqRows(COLD_TRADER_ELITE, actorMissingLore);
  const loreRow3 = rows3.find(r => /Common Lore \(Underworld\)/i.test(r.text));
  assert.equal(loreRow3.ok, false, "Без Lore/Medicae/Survival требование должно быть не выполнено");
});

test("parseGearTokens и grantResolvedEliteGear выдают полный фирменный набор оружия и снаряжения Холодного Торговца", async () => {
  const tokens = parseGearTokens(COLD_TRADER_ELITE.gear);
  assert.equal(tokens.length, 10);
  assert.ok(tokens[0].name.includes("Пистолет «Шёпот Шпиля»"));
  assert.ok(tokens[1].name.includes("Трость / Веер из Моно-Кости"));
  assert.equal(tokens[2].alias, "Mesh Armour");
  assert.equal(tokens[8].quality, "good");
  assert.equal(tokens[9].qty, 2);

  const created = [];
  const actor = makeColdTraderActor();
  actor.createEmbeddedDocuments = async (_kind, docs) => { created.push(...docs); return docs; };

  const res = await grantResolvedEliteGear(actor, COLD_TRADER_ELITE.gear, {
    eliteName: "Холодный Торговец",
    packDocsMap: {},
    postChat: false
  });
  assert.equal(res.unmatched.length, 0, `Не должно быть ненайденного стартового снаряжения: ${res.unmatched.map(u => u.raw).join(", ")}`);
  assert.equal(created.length, 10);
  assert.ok(created.some(i => i.type === "weapon" && /Шёпот Шпиля/.test(i.name)));
  assert.ok(created.some(i => i.type === "weapon" && /Моно-Кости/.test(i.name)));
  assert.ok(created.some(i => i.type === "armor" && /Mesh Armour/i.test(i.name)));
  assert.ok(created.some(i => i.type === "drug" && i.system.quantity === 2));
  assert.equal(COLD_TRADE_WEAPON_MODS.length, 2);
  assert.ok(findColdTradeArsenalItemByName("Ювелирная Маскировка"));
  assert.ok(findColdTradeArsenalItemByName("Стазис-Капсула Токсина"));
});

test("Холодный Торговец работает без Следа Инквизиции: вместо него Сеть Поставщиков и Enemy 1 (Конкурирующий картель)", () => {
  assert.match(COLD_TRADER_ELITE.freeTalents, /Enemy 1 \(Конкурирующий картель\)/);
  assert.doesNotMatch(COLD_TRADER_ELITE.freeTalents, /Ордо Ксенос/i);
  const fullText = JSON.stringify(COLD_TRADER_ELITE) + JSON.stringify(CORE_ELITE_ENGINES["Холодный Торговец"]);
  assert.doesNotMatch(fullText, /\bHeat\b|След Инквизиции|Тень Ордо Ксенос|Молчание Таможни|Чистая Спина|Перевести След/i);
  assert.match(COLD_TRADER_ELITE.costOfPath, /Сети Поставщиков|Долги Паутины/i);
});

test("Хаб Элиток «Холодный Торговец»: Сеть Поставщиков (0–5), Поиск Связей (2/сессия), Активация Резерва, Перехват и Закрытый Аукцион (треб. Сеть ≥ 2)", async () => {
  const prevGame = globalThis.game;
  const prevChat = globalThis.ChatMessage;
  const chatPosts = [];
  try {
    globalThis.game = {
      user: { id: "u1", isGM: true },
      settings: { get: () => true }
    };
    globalThis.ChatMessage = {
      getSpeaker: () => ({}),
      create: async (doc) => { chatPosts.push(doc); return doc; }
    };

    assert.ok(CORE_ELITE_ENGINES["Холодный Торговец"], "Движок Холодного Торговца должен быть в CORE_ELITE_ENGINES");

    const actor = makeColdTraderActor({ characteristics: { fel: { total: 60, bonus: 6 }, int: { total: 50, bonus: 5 } } });
    const defs = getEngineDefsForActor(actor);
    assert.equal(defs.length, 1);
    assert.equal(defs[0].slug, "cold-trader");

    const baseCaps = computeEngineCaps("Холодный Торговец", actor);
    assert.equal(baseCaps.maxNetwork, 5, "Максимум Сети Поставщиков = 5 каналов");
    assert.equal(baseCaps.maxFavors, 4, "Базовый лимит Услуг зажат максимумом 4 даже при F.b = 6");
    assert.equal(baseCaps.maxSearch, 2, "Лимит поисков связей = 2/сессия");
    assert.equal(baseCaps.maxRejuvenat, 3, "Лимит доз Сыворотки = ceil(5/2) = 3");
    assert.equal(baseCaps.maxReserve, 1, "Активация Резерва ограничена 1/сессия");

    // Добавляем талант «Некоронованный Брокер» → лимит Услуг должен вырасти на +1 (до 5)
    actor.items.push({ type: "talent", name: "Crown of the Syndicate / Некоронованный Брокер" });
    const boostedCaps = computeEngineCaps("Холодный Торговец", actor);
    assert.equal(boostedCaps.maxFavors, 5, "С «Некоронованным Брокером» лимит Услуг = 4 + 1 (5)");

    const spends = CORE_ELITE_ENGINES["Холодный Торговец"].spends;
    const searchIdx  = spends.findIndex(s => s.id === "search-contact");
    const recruitIdx = spends.findIndex(s => s.id === "recruit-channel");
    const stealIdx   = spends.findIndex(s => s.id === "steal-supplier");
    const auctionIdx = spends.findIndex(s => s.id === "closed-auction");
    const doseIdx    = spends.findIndex(s => s.id === "pale-spire-dose");

    // Стартовое состояние: Сеть = 1 (ячейка Cover Up), Поисков = 2, Услуг = 1
    const initState = getEngineState(actor, "Холодный Торговец");
    assert.equal(initState.counters.network, 1);
    assert.equal(initState.counters.searchUses, 2);

    // При Сети = 1 Закрытый Аукцион должен быть заблокирован (требуется Сеть ≥ 2)
    const blockedAuction = await spendEngineAction(actor, "Холодный Торговец", auctionIdx);
    assert.equal(blockedAuction.ok, false);
    assert.equal(blockedAuction.reason, "counter-too-low");

    // 1) Выйти на Поставщика: тратит 1 поиск (2 → 1) и повышает Сеть (1 → 2)
    const resSearch = await spendEngineAction(actor, "Холодный Торговец", searchIdx);
    assert.equal(resSearch.ok, true);
    assert.equal(resSearch.state.counters.searchUses, 1);
    assert.equal(resSearch.state.counters.network, 2);

    // 2) Закрытый Аукцион при Сети = 2: тратит 1 Канал (2 → 1) и даёт +2 Услуги (1 → 3)
    const resAuction = await spendEngineAction(actor, "Холодный Торговец", auctionIdx);
    assert.equal(resAuction.ok, true);
    assert.equal(resAuction.state.counters.network, 1);
    assert.equal(resAuction.state.counters.favors, 3);

    // 3) Активация Резерва: тратит 2 Услуги (3 → 1) + 1/сессия лимит → +1 Канал (1 → 2)
    const resRecruit = await spendEngineAction(actor, "Холодный Торговец", recruitIdx);
    assert.equal(resRecruit.ok, true);
    assert.equal(resRecruit.state.counters.favors, 1);
    assert.equal(resRecruit.state.counters.reserveCall, 0);
    assert.equal(resRecruit.state.counters.network, 2);

    // Повторная Активация Резерва в ту же сессию блокируется
    await updateEngineCounter(actor, "Холодный Торговец", "favors", 3, { exact: true });
    const resDup = await spendEngineAction(actor, "Холодный Торговец", recruitIdx);
    assert.equal(resDup.ok, false, "Активация Резерва не должна срабатывать повторно в ту же сессию");

    // 4) Перехват Поставщика (T3): тратит 1 Услугу (3 → 2) → +2 Канала (2 → 4)
    const resSteal = await spendEngineAction(actor, "Холодный Торговец", stealIdx);
    assert.equal(resSteal.ok, true);
    assert.equal(resSteal.state.counters.favors, 2);
    assert.equal(resSteal.state.counters.network, 4);

    // 5) Сыворотка Бледного Шпиля (3 → 2)
    const resDose = await spendEngineAction(actor, "Холодный Торговец", doseIdx);
    assert.equal(resDose.ok, true);
    assert.equal(resDose.state.counters.rejuvenatDoses, 2);

    // 6) Запись контакта в список поставщиков
    const listRes = await addEngineListEntry(actor, "Холодный Торговец", "suppliers", "Магистр Ворн — Теневой Хирургеон, Сцинтилла");
    assert.equal(listRes.ok, true);
    assert.equal(listRes.state.lists.suppliers.length, 1);

    // 7) Сброс ресурсов сессии сохраняет накопленную Сеть Поставщиков (resetTo: "keep"), но обновляет Поиски, Сыворотку и Резерв
    const afterReset = await resetEngineState(actor, "Холодный Торговец");
    assert.equal(afterReset.counters.network, 4, "Сеть Поставщиков сохраняется между сессиями в той же системе");
    assert.equal(afterReset.counters.searchUses, 2, "Поиски Связей восстанавливаются до 2");
    assert.equal(afterReset.counters.reserveCall, 1, "Активация Резерва восстанавливается до 1");
    assert.equal(afterReset.counters.rejuvenatDoses, 3, "Дозы Сыворотки восстанавливаются до максимума");
    assert.equal(chatPosts.length, 5);
  } finally {
    globalThis.game = prevGame;
    globalThis.ChatMessage = prevChat;
  }
});

test("EXTRA_TALENT_MECH содержит живые модификаторы для трейтов и талантов Холодного Торговца", () => {
  const keys = [
    "Gilded Underworld",
    "Cold Trade Connoisseur",
    "Silk & Alibi",
    "Velvet Dagger",
    "Gilded Tongue",
    "Menagerie Broker",
    "Forbidden Rejuvenat",
    "Xeno-Bionics & Contraband",
    "Crown of the Syndicate",
    "Patron of the Spire Pits",
    "Secret Contract"
  ];
  for (const k of keys) {
    assert.ok(EXTRA_TALENT_MECH[k], `Отсутствует запись EXTRA_TALENT_MECH['${k}']`);
  }
});

test("Каталог Холодного Торговца: все 71 лот, 5 разделов, 6 ступеней Сети, не-комморрские звери, статблок Клёппы и расчёт Редкости", () => {
  assert.equal(COLD_TRADE_CATEGORIES.length, 5);
  assert.equal(COLD_TRADE_NETWORK_TIERS.length, 6);
  assert.equal(COLD_TRADE_CATALOG.length, 71);

  const ids = new Set();
  const catCounts = {};
  let r4Count = 0;
  for (const lot of COLD_TRADE_CATALOG) {
    assert.ok(lot.id && !ids.has(lot.id), `Duplicate lot id: ${lot.id}`);
    ids.add(lot.id);
    catCounts[lot.cat] = (catCounts[lot.cat] || 0) + 1;
    if (lot.requiresSecretContract) r4Count++;
    assert.ok(lot.profiles.length >= 1);
    for (const p of lot.profiles) assert.ok(COLD_TRADE_PROFILES[p], `Unknown profile ${p}`);

    const item = buildColdTradeItemData(lot);
    assert.ok(["implant", "drug", "weapon", "gear"].includes(item.type));
    assert.ok(item.name.includes(lot.name));
    if (item.type === "weapon") {
      for (const wp of item.system.weaponProps) {
        assert.ok(WEAPON_PROPERTIES[wp.key], `Unknown WEAPON_PROPERTIES key '${wp.key}' in ${lot.id}`);
      }
    }
  }
  assert.deepEqual(catCounts, { fauna: 22, biotech: 12, rejuvenat: 12, curios: 13, services: 12 });
  assert.equal(r4Count, 11, "Ожидается 11 легендарных лотов R 4 (Тайный Контракт)");
  assert.ok(COLD_TRADE_LOT_BY_ID["ct-splinter-needle-fan"], "Веер-Игломёт Кабала должен быть в арсенале");

  // Не-комморрские ксено-звери (Сампкрок, Сквиг, Лицехват, Круутокс, Драколит, Кнарлок, Психнейн, Баргеси R4)
  for (const id of [
    "ct-sumpkroc", "ct-hunter-squig", "ct-catachan-face-eater", "ct-milliasaur",
    "ct-juvenile-krootox", "ct-exodite-drakolith", "ct-knarloc-hatchling",
    "ct-psychneuein-chrysalis", "ct-juvenile-barghesi"
  ]) {
    assert.ok(COLD_TRADE_LOT_BY_ID[id], `Ожидается не-комморрский ксено-зверь '${id}'`);
  }
  const barghesi = COLD_TRADE_LOT_BY_ID["ct-juvenile-barghesi"];
  assert.equal(evaluateColdTradeLot(barghesi, { network: 4, hasSecretContract: false }).available, false);
  assert.equal(evaluateColdTradeLot(barghesi, { network: 3, hasSecretContract: true }).available, false);
  assert.equal(evaluateColdTradeLot(barghesi, { network: 4, hasSecretContract: true }).available, true);

  // Вислоухая Клёппа: полный статблок, связь с Бестиарием и свой портрет
  const kleppa = COLD_TRADE_LOT_BY_ID["ct-lop-eared-kleppa"];
  assert.ok(kleppa, "Вислоухая Клёппа должна быть в каталоге");
  assert.equal(kleppa.bestiaryId, "wild:kleppa");
  assert.ok(kleppa.img.endsWith("beast_kleppa.webp"));
  assert.equal(kleppa.statblock.wounds, 8);
  assert.equal(kleppa.statblock.per, 52);
  assert.equal(kleppa.statblock.fel, 44);
  const kleppaItem = buildColdTradeItemData(kleppa, { effectiveRarity: 1 });
  assert.ok(kleppaItem.system.description.includes("WS 28"));
  assert.ok(kleppaItem.system.description.includes("Раны: 8"));

  // Гринкс-Альбинос (R 3, Сеть 2+) и Вислоухая Клёппа (R 2, Сеть 1+)
  const gyrinx = COLD_TRADE_LOT_BY_ID["ct-spire-gyrinx"];
  assert.equal(gyrinx.rarity, 3);
  assert.equal(gyrinx.minNetwork, 2);
  const evGyrinxNet2 = evaluateColdTradeLot(gyrinx, { network: 2, hasSecretContract: false });
  assert.equal(evGyrinxNet2.effRarity, 2);
  assert.equal(evGyrinxNet2.available, true);

  // R 2 при Сети 1 снижается до R 1 по «Запретному Каталогу» и может одалживаться на сцену на Сети 5
  const evNet0 = evaluateColdTradeLot(kleppa, { network: 0, hasSecretContract: false, hasMenagerieBroker: false });
  assert.equal(evNet0.effRarity, 2);
  assert.equal(evNet0.available, false);
  const evNet0Menagerie = evaluateColdTradeLot(kleppa, { network: 0, hasSecretContract: false, hasMenagerieBroker: true });
  assert.equal(evNet0Menagerie.effRarity, 1, "Хозяин Зверинца снижает R фауны даже при Сети 0");
  const evNet5 = evaluateColdTradeLot(kleppa, { network: 5, hasSecretContract: false });
  assert.equal(evNet5.effRarity, 1);
  assert.equal(evNet5.available, true);
  assert.equal(evNet5.canTempLoan, true, "На Сети 5 возвратная фауна/диковинки ≤ R 2 помечаются «На сцену»");

  // Инварианты баланса и логики по всем 70 лотам
  for (const lot of COLD_TRADE_CATALOG) {
    if (lot.rarity >= 4) {
      assert.equal(Boolean(lot.requiresSecretContract), true, `R 4 лот '${lot.id}' обязан требовать Тайный Контракт`);
      assert.ok(lot.minNetwork >= 3, `R 4 лот '${lot.id}' обязан требовать Сеть 3+`);
    } else {
      assert.ok(lot.rarity >= 1 && lot.rarity <= 3, `Лот '${lot.id}' имеет невалидную Редкость ${lot.rarity}`);
      assert.ok(!lot.requiresSecretContract, `Не-R4 лот '${lot.id}' не должен требовать Тайный Контракт`);
    }
    const ev5 = evaluateColdTradeLot(lot, { network: 5, hasSecretContract: true });
    if (lot.itemType === "implant" || lot.itemType === "drug" || lot.cat === "services") {
      assert.equal(ev5.canTempLoan, false, `Импланты, химия и разовые услуги ('${lot.id}') нельзя одалживать «на 1 сцену»`);
    }
    if (lot.weaponData) {
      const hasRazor = (lot.weaponData.weaponProps || []).some(p => p.key === "razorSharp");
      assert.ok(!(hasRazor && lot.weaponData.penetration >= 6), `Оружие '${lot.id}' не должно сочетать Pen ≥ 6 с Razor Sharp`);
      if (lot.rarity <= 2) {
        assert.ok(lot.weaponData.penetration <= 4, `R ≤ 2 оружие '${lot.id}' не должно иметь Pen > 4`);
      }
    }
  }

  // Лоты R 4 открываются строго талантом T3 «Тайный Контракт» и НЕ снижаются «Запретным Каталогом»
  const urGhul = COLD_TRADE_LOT_BY_ID["ct-shaa-dom-ur-ghul"];
  const evR4NoTalent = evaluateColdTradeLot(urGhul, { network: 5, hasSecretContract: false });
  assert.equal(evR4NoTalent.available, false);
  assert.equal(evR4NoTalent.talentLocked, true);
  assert.equal(evR4NoTalent.effRarity, 4);
  const evR4Ok = evaluateColdTradeLot(urGhul, { network: 3, hasSecretContract: true });
  assert.equal(evR4Ok.available, true);
  assert.equal(evR4Ok.effRarity, 4);

  // Устройство Гало требует Сеть 4+
  const halo = COLD_TRADE_LOT_BY_ID["ct-halo-device"];
  assert.equal(evaluateColdTradeLot(halo, { network: 3, hasSecretContract: true }).available, false);
  assert.equal(evaluateColdTradeLot(halo, { network: 4, hasSecretContract: true }).available, true);

  // Наводка без таланта никогда не выдаёт R 4
  for (let i = 0; i < 20; i++) {
    const lead = rollColdTradeLead({ network: 5, includeR4: true, hasSecretContract: false, rng: () => i / 20 });
    assert.ok(lead && !lead.requiresSecretContract);
  }
});

test("Талант T3 «Тайный Контракт» блокирует/разблокирует трату R 4, выдачу лота в инвентарь и рендер Каталога", async () => {
  const prevGame = globalThis.game;
  const prevChat = globalThis.ChatMessage;
  const chatPosts = [];
  const createdItems = [];
  try {
    globalThis.game = { user: { id: "u1", isGM: true }, settings: { get: () => true } };
    globalThis.ChatMessage = {
      getSpeaker: () => ({}),
      create: async (doc) => { chatPosts.push(doc); return doc; }
    };

    const actor = makeColdTraderActor();
    actor.createEmbeddedDocuments = async (_kind, docs) => {
      createdItems.push(...docs);
      return docs;
    };
    await updateEngineCounter(actor, "Холодный Торговец", "network", 3, { exact: true });

    const spends = CORE_ELITE_ENGINES["Холодный Торговец"].spends;
    const scIdx = spends.findIndex(s => s.id === "secret-contract");
    assert.ok(scIdx >= 0, "Действие secret-contract должно быть в движке Холодного Торговца");

    // Без таланта «Тайный Контракт» — строго блокируется с reason="missing-talent"
    const blocked = await spendEngineAction(actor, "Холодный Торговец", scIdx);
    assert.equal(blocked.ok, false);
    assert.equal(blocked.reason, "missing-talent");

    // Добавляем талант T3 «Secret Contract / Тайный Контракт»
    actor.items.push({ type: "talent", name: "Secret Contract / Тайный Контракт" });
    const state = getEngineState(actor, "Холодный Торговец");

    // Оформляем Тайный Контракт прямо на Ур-Гула Бездны Шайш
    const signed = await executeSecretContractForLot(actor, "ct-shaa-dom-ur-ghul", state);
    assert.equal(signed.ok, true);
    assert.equal(signed.state.counters.network, 2, "Закрытие Тайного Контракта списывает −1 Канал (3 → 2)");
    assert.equal(signed.state.counters.secretContract, 0, "Счётчик 1/арка списан (1 → 0)");
    assert.ok(chatPosts.at(-1)?.content?.includes("Ур-Гул Бездны Шайш"));

    // Выдача реального импланта в инвентарь
    const granted = await grantColdTradeLotToActor(actor, "ct-chameleoline-dermis", signed.state);
    assert.equal(granted.ok, true);
    assert.equal(createdItems.length, 1);
    assert.equal(createdItems[0].type, "implant");
    assert.equal(createdItems[0].system.availability, 1, "R 2 снижен до R 1 при Сети 2");

    // Рендер HTML каталога (фильтр R 4 + поиск Клёппы со статблоком)
    const html = renderColdTradeCatalogSection(actor, signed.state, { category: "r4", query: "", editable: true });
    assert.ok(html.includes("Ур-Гул Бездны Шайш"));
    assert.ok(html.includes("Тайный Контракт T3: открыт"));
    const htmlKleppa = renderColdTradeCatalogSection(actor, signed.state, { category: "fauna", query: "Клёппа", editable: true });
    assert.ok(htmlKleppa.includes("Вислоухая Клёппа"));
    assert.ok(htmlKleppa.includes("wda-ct-statblock"));
    assert.ok(htmlKleppa.includes("4/8/12/24") || htmlKleppa.includes("4 / 8 / 12 / 24"));
  } finally {
    globalThis.game = prevGame;
    globalThis.ChatMessage = prevChat;
  }
});

test("Вислоухая Клёппа детектирует колебания Завесы и Варп-Прорывы на сцене (токен, миньон, предмет) и шлёт оповещение в чат", async () => {
  const prevGame = globalThis.game;
  const prevChat = globalThis.ChatMessage;
  const chatPosts = [];
  resetKleppaVeilState();
  try {
    globalThis.game = {
      user: { id: "gm1", isGM: true },
      users: [
        { id: "gm1", isGM: true },
        { id: "p1", isGM: false }
      ],
      settings: { get: () => [] }
    };
    globalThis.ChatMessage = {
      create: async (doc) => { chatPosts.push(doc); return doc; }
    };

    const kleppaActor = { id: "act-kleppa", name: "Вислоухая Клёппа", items: [], ownership: { p1: 3 } };
    const traderWithItem = {
      id: "act-trader",
      name: "Капитан Вейл",
      ownership: { p1: 3 },
      items: [{ name: "Вислоухая Клёппа (Lop-Eared Kleppa)", type: "gear" }]
    };
    assert.equal(isKleppaActor(kleppaActor), true);
    assert.equal(hasKleppaItem(traderWithItem), true);

    // 1. Парсер псайкерского чата: Феномен vs Варп-Прорыв
    assert.equal(detectWarpChatEvent('<div class="psy-phenomenon">⚠️ Психический Феномен</div>')?.kind, "phenomenon");
    assert.equal(detectWarpChatEvent('<div class="psy-peril">💀 ВАРП-ПРОРЫВ!</div>')?.kind, "peril");
    assert.equal(detectWarpChatEvent("<div>Обычный выстрел из болтера</div>"), null);

    // 2. Оценка ступеней Завесы
    const sigTremor = evaluateKleppaVeilSignal({ total: 1, prevTotal: 0, delta: 1 });
    assert.equal(sigTremor.triggered, true);
    assert.equal(sigTremor.severity, "tremor");
    assert.ok(sigTremor.mechanicalBonus.includes("+10"));

    const sigBreach = evaluateKleppaVeilSignal({ total: 3, prevTotal: 1, delta: 2, note: "Разрыв Завесы (прорыв)" });
    assert.equal(sigBreach.triggered, true);
    assert.equal(sigBreach.severity, "breach");
    assert.ok(sigBreach.mechanicalBonus.includes("+15"));

    const sigInfernal = evaluateKleppaVeilSignal({ total: 5, prevTotal: 3, delta: 2, god: "tzeentch", note: "Великое Пришествие" });
    assert.equal(sigInfernal.triggered, true);
    assert.equal(sigInfernal.severity, "infernal");
    assert.ok(sigInfernal.godNote.includes("Тзинч"));

    const sigCalm = evaluateKleppaVeilSignal({ total: 0, prevTotal: 2, delta: -2, note: "Освящение места" });
    assert.equal(sigCalm.triggered, true);
    assert.equal(sigCalm.severity, "calm");

    // 3. Живая сцена: обнаружение Клёппы, дедупликация и XSS-экранирование
    const makeScene = (manual, log = [], god = "") => ({
      id: "sc-bridge",
      name: "Мостик <script>x</script>",
      tokens: [{ name: "Капитан Вейл", actor: traderWithItem }],
      getFlag: (_ns, key) => (key === "veil" ? { base: 0, factors: {}, manual, god, rituals: [], log } : undefined)
    });

    assert.equal(findKleppaPresencesOnScene(makeScene(0)).length, 1);

    // Стабильная Завеса (0) — не спамит
    const r0 = await checkSceneKleppaVeilReaction(makeScene(0));
    assert.equal(r0.ok, false);
    assert.equal(chatPosts.length, 0);

    // Истончение 0 → +2 (колебание Завесы) — шлёт шёпот владельцу и ГМу, экранируя XSS
    const r1 = await checkSceneKleppaVeilReaction(makeScene(2, [{ delta: 2, note: "Тёмный ритуал", time: 1001 }]));
    assert.equal(r1.ok, true);
    assert.equal(r1.signal.severity, "tremor");
    assert.deepEqual(r1.whisper.sort(), ["gm1", "p1"]);
    assert.equal(chatPosts.length, 1);
    assert.ok(!chatPosts[0].content.includes("<script>"), "XSS в имени сцены должен экранироваться");
    assert.equal(chatPosts[0].flags["warhammer-dbc"].kleppaVeilAlert, true);

    // Повторный вызов без изменений — не дублирует
    const rDup = await checkSceneKleppaVeilReaction(makeScene(2, [{ delta: 2, note: "Тёмный ритуал", time: 1001 }]));
    assert.equal(rDup.ok, false);
    assert.equal(rDup.reason, "unchanged");
    assert.equal(chatPosts.length, 1);

    // Внезапный псайкерский Варп-Прорыв в чате (даже без сдвига Завесы) — немедленная тревога!
    const rPeril = await checkSceneKleppaVeilReaction(
      makeScene(2, [{ delta: 2, note: "Тёмный ритуал", time: 1001 }], "tzeentch"),
      { warpEventKind: "peril", warpNote: "Варп-Прорыв псайкера (Астропат)" }
    );
    assert.equal(rPeril.ok, true);
    assert.equal(rPeril.signal.severity, "breach");
    assert.ok(chatPosts.at(-1).content.includes("ВАРП-ПРОРЫВ"));
    assert.ok(chatPosts.at(-1).content.includes("Тзинч"));
  } finally {
    resetKleppaVeilState();
    globalThis.game = prevGame;
    globalThis.ChatMessage = prevChat;
  }
});
