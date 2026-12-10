// tests/cold-trader.test.mjs
// Полная проверка элитного архетипа «Холодный Торговец» (Cold Trader · 2000 XP):
// регистрация в реестре, иконки/арт, парсер требований, снаряжение, движок Хаба Элиток и механики бросков.

import test from "node:test";
import assert from "node:assert/strict";

import { COLD_TRADER_ELITE } from "../module/constants/elites/cold-trader.mjs";
import { ELITE_ARCHETYPES, ELITE_TRAITS_LIBRARY, ELITE_TALENTS_LIBRARY } from "../module/constants/elite-archetypes.mjs";
import { eliteEmblemPath } from "../module/constants/elite-icons.mjs";
import { archetypeArtKey } from "../module/constants/archetype-art.mjs";
import { eliteRaceMatch, parseEliteBaseXp } from "../module/helpers/elites.mjs";
import { eliteReqRows, eliteCharParts } from "../module/sheets/character/elite-requirements.mjs";
import { parseGearTokens, buildEliteTraitItems, buildEliteTalentItems } from "../module/automation/rules/elite-gear.mjs";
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
  assert.equal(entry.talents.length, 7);

  assert.equal(eliteEmblemPath(entry), "systems/warhammer-dbc/assets/elite-icons/elite-roguetrader.webp");
  assert.equal(archetypeArtKey(entry), "arch-rogue");

  const libTraits = ELITE_TRAITS_LIBRARY.filter(t => t.folder === "Холодный Торговец");
  const libTalents = ELITE_TALENTS_LIBRARY.filter(t => t.folder === "Холодный Торговец");
  assert.equal(libTraits.length, 3);
  assert.equal(libTalents.length, 7);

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

test("parseGearTokens разбирает сбалансированное стартовое снаряжение Холодного Торговца", () => {
  const tokens = parseGearTokens(COLD_TRADER_ELITE.gear);
  assert.equal(tokens.length, 6);
  assert.equal(tokens[0].name, "Needler Pistol или Digital Laser");
  assert.equal(tokens[1].name, "Concealed Holster");
  assert.equal(tokens[2].name, "Mesh Armour");
  assert.equal(tokens[3].name, "Chem Injector");
  assert.equal(tokens[4].name, "Forgery Kit");
  assert.equal(tokens[5].name, "Dataslate");
  assert.equal(tokens[5].quality, "good");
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
    "Patron of the Spire Pits"
  ];
  for (const k of keys) {
    assert.ok(EXTRA_TALENT_MECH[k], `Отсутствует запись EXTRA_TALENT_MECH['${k}']`);
  }
});
