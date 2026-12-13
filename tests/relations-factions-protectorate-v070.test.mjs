// tests/relations-factions-protectorate-v070.test.mjs
// Юнит-тесты расширенной Паутины Связей (Личные связи −100…+100, Фракции с отношением игроков),
// Дипломатии и рукописных Контрактов Протектората, профилей планет и ребаланса улучшений колоний.

import test from "node:test";
import assert from "node:assert/strict";

import {
  PERSONAL_RELATION_KINDS,
  FACTION_TYPES,
  FACTION_CREST_PRESETS,
  clampAffinity,
  affinityLabel,
  formatAffinitySigned,
  linkKindMeta,
  isFactionNodeId
} from "../module/constants/relations.mjs";
import {
  NS,
  RELATIONS_SETTING,
  loadRelationsRegistry,
  getVisibleRegistry,
  getVisibleFactions,
  getLinkableTargetsFor,
  resolveNodeProfile,
  applyRelationsOpAsGM
} from "../module/apps/relations/store.mjs";
import {
  WORLD_CLASSES,
  improvementPool,
  makeImprovement,
  improvementFlow,
  improvementEffects
} from "../module/constants/star-system.mjs";
import {
  CONTRACT_STYLES,
  CONTRACT_STATUSES,
  DIPLOMACY_BANDS,
  diplomacyBandFor,
  computeWorldProfile
} from "../module/constants/protectorate.mjs";
import { computeProtectorateSnapshot } from "../module/apps/protectorate/snapshot.mjs";

test("personal relations cover all 5 kinds and -100..+100 affinity scale", () => {
  assert.equal(PERSONAL_RELATION_KINDS.length, 5);
  const keys = new Set(PERSONAL_RELATION_KINDS.map(k => k.key));
  for (const k of ["friend", "comrade", "colleague", "rival", "enemy"]) {
    assert.ok(keys.has(k), `missing personal relation kind ${k}`);
  }
  assert.equal(clampAffinity(250), 100);
  assert.equal(clampAffinity(-999), -100);
  assert.equal(formatAffinitySigned(65), "+65");
  assert.equal(formatAffinitySigned(-80), "−80");
  assert.equal(formatAffinitySigned(0), "0");
  assert.equal(affinityLabel(90), "Беззаветная преданность");
  assert.equal(affinityLabel(-90), "Смертельная вражда");
  assert.equal(linkKindMeta({ bondScope: "personal", personalKind: "comrade" }).label, "Товарищи");
  assert.equal(linkKindMeta({ bondScope: "official", kind: "patron" }).label, "Покровитель / Лорд");
  assert.ok(FACTION_TYPES.length >= 7);
  assert.ok(FACTION_CREST_PRESETS.length >= 8);
});

test("relations store supports official + personal links on same pair and Factions with player-owned attitudes", async () => {
  const prevGame = globalThis.game;
  const prevUi = globalThis.ui;

  const settingsStore = new Map([[`${NS}.${RELATIONS_SETTING}`, { knownNpcs: {}, factions: {}, links: [], layout: {} }]]);
  const gm = { id: "gm1", isGM: true };
  const p1 = { id: "u1", isGM: false };
  const p2 = { id: "u2", isGM: false };

  const pc1 = {
    id: "pc1", name: "Кесарион", type: "character", img: "pc1.webp",
    hasPlayerOwner: true, ownership: { u1: 3 }, system: {},
    testUserPermission: (u, lvl) => u.id === "u1" || lvl === "LIMITED"
  };
  const pc2 = {
    id: "pc2", name: "Валерия", type: "character", img: "pc2.webp",
    hasPlayerOwner: true, ownership: { u2: 3 }, system: {},
    testUserPermission: (u, lvl) => u.id === "u2" || lvl === "LIMITED"
  };
  const actors = [pc1, pc2];
  const actorMap = new Map(actors.map(a => [a.id, a]));

  try {
    globalThis.ui = { notifications: { warn: () => {}, info: () => {} } };
    globalThis.game = {
      user: gm,
      users: { activeGM: gm, contents: [gm, p1, p2] },
      actors: { contents: actors, get: (id) => actorMap.get(id) || null },
      settings: {
        get: (ns, key) => settingsStore.get(`${ns}.${key}`),
        set: async (ns, key, val) => { settingsStore.set(`${ns}.${key}`, structuredClone(val)); }
      }
    };

    // 1. Official link AND Personal link can coexist between pc1 and pc2
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { fromId: "pc1", toId: "pc2", bondScope: "official", kind: "patron", trust: 1, label: "Капитан" }
    }, gm), true);
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { fromId: "pc1", toId: "pc2", bondScope: "personal", personalKind: "rival", affinity: -45, label: "Старая обида" }
    }, p1), true);

    const reg1 = loadRelationsRegistry();
    assert.equal(reg1.links.length, 2, "official and personal links coexist cleanly");
    const pers = reg1.links.find(l => l.bondScope === "personal");
    assert.equal(pers.personalKind, "rival");
    assert.equal(pers.affinity, -45);

    // 2. Player cannot create a Faction; GM creates visible & hidden factions
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertFaction",
      faction: { name: "Подлог", scope: "all" }
    }, p1), false, "player must not create factions");

    assert.equal(await applyRelationsOpAsGM({
      op: "upsertFaction",
      faction: {
        id: "fac_guild",
        name: "Гильдия Сумеречного Крюка",
        type: "cartel",
        partyStanding: -35,
        scope: "all",
        summary: "Торговцы теневого рынка",
        gmNote: "Тайно работают на Друкхари"
      }
    }, gm), true);
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertFaction",
      faction: {
        id: "fac_secret",
        name: "Ордо Маллеус",
        type: "ecclesiarchy",
        partyStanding: -80,
        scope: "none",
        gmNote: "Скрытая слежка"
      }
    }, gm), true);

    assert.ok(isFactionNodeId("fac_guild"));
    assert.equal(getVisibleFactions(gm).length, 2);
    assert.equal(getVisibleFactions(p1).length, 1);
    assert.equal(getVisibleFactions(p1)[0].gmNote, "", "gmNote stripped for player");
    assert.equal(getLinkableTargetsFor("pc1", loadRelationsRegistry(), p1).some(t => t.id === "fac_guild" && t.isFaction), true);
    assert.equal(getLinkableTargetsFor("pc1", loadRelationsRegistry(), p1).some(t => t.id === "fac_secret"), false);

    // 3. Player 1 sets their own PC's attitude toward visible faction -> allowed!
    assert.equal(await applyRelationsOpAsGM({
      op: "setFactionPlayerAttitude",
      factionId: "fac_guild",
      actorId: "pc1",
      affinity: -70,
      personalKind: "enemy",
      note: "Не прощу им прошлую сделку"
    }, p1), true);

    // Player 1 CANNOT set attitude for pc2 (owned by p2) or for hidden faction
    assert.equal(await applyRelationsOpAsGM({
      op: "setFactionPlayerAttitude",
      factionId: "fac_guild",
      actorId: "pc2",
      affinity: 90,
      personalKind: "friend"
    }, p1), false, "player cannot spoof another player's attitude");
    assert.equal(await applyRelationsOpAsGM({
      op: "setFactionPlayerAttitude",
      factionId: "fac_secret",
      actorId: "pc1",
      affinity: -100,
      personalKind: "enemy"
    }, p1), false, "player cannot interact with hidden faction");

    const profP1 = resolveNodeProfile("fac_guild", getVisibleRegistry(p1), p1);
    assert.equal(profP1.isFaction, true);
    assert.equal(profP1.partyStanding, -35);
    assert.equal(profP1.playerAttitudes.pc1.affinity, -70);
    assert.equal(profP1.playerAttitudes.pc1.personalKind, "enemy");

    // 4. GM deletes faction cleanly (removes faction + links)
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { fromId: "pc1", toId: "fac_guild", bondScope: "personal", personalKind: "enemy", affinity: -70 }
    }, p1), true);
    assert.equal(await applyRelationsOpAsGM({ op: "deleteFaction", factionId: "fac_guild" }, gm), true);
    assert.equal(loadRelationsRegistry().factions.fac_guild, undefined);
    assert.equal(loadRelationsRegistry().links.some(l => l.toId === "fac_guild"), false);
  } finally {
    globalThis.game = prevGame;
    globalThis.ui = prevUi;
  }
});

test("Protectorate diplomacy, handcrafted contracts, and world class/env profiles affect snapshot logically", () => {
  assert.ok(Object.keys(CONTRACT_STYLES).length >= 6);
  assert.ok(Object.keys(CONTRACT_STATUSES).length >= 5);
  assert.equal(DIPLOMACY_BANDS.length, 7);
  assert.equal(diplomacyBandFor(-90).key, "bloodFeud");
  assert.equal(diplomacyBandFor(85).key, "unbreakable");

  // Planet profiles produce meaningfully distinct bonuses
  const forgeProf = computeWorldProfile({ worldClass: "forge", worldEnv: "dead", gravity: "high", bodySize: "vast" }, ["ruinedEmpire"]);
  const agriProf = computeWorldProfile({ worldClass: "agri", worldEnv: "ocean", habitability: "verdant", atmosphereType: "pure" }, ["haven"]);
  const deathProf = computeWorldProfile({ worldClass: "fortress", worldEnv: "death", atmosphereType: "toxic" }, []);

  assert.ok(forgeProf.mul.tech > 1.25 && forgeProf.maxImpsDelta >= 1, "forge+vast boosts tech and slots");
  assert.ok(forgeProf.mul.archeotech > 1.3, "forge+ruinedEmpire boosts archeotech");
  assert.ok(agriProf.mul.provisions > 1.8 && agriProf.orderBase > 10, "agri+ocean+verdant+pure excels at food and order");
  assert.ok(deathProf.defBonus >= 50, "fortress+death world has massive defense");

  const baseSnap = computeProtectorateSnapshot({
    capitalRef: "s1.b1",
    systems: [{
      id: "s1", name: "Оплот", features: ["haven"],
      bodies: [
        {
          id: "b1", name: "Кузня-Прайм", bodyType: "planet", worldClass: "forge", worldEnv: "dead",
          hasPop: true, resources: { ore: 40, manpower: 20 }, extractiums: ["ore"],
          improvements: [makeImprovement({ n: "Имперский собор", c: "faith", r: { manpower: 10 }, fx: { order: 10, orderDrift: 2 } })]
        },
        {
          id: "b2", name: "Зелёный Край", bodyType: "planet", worldClass: "agri", worldEnv: "ocean",
          hasPop: true, resources: { organics: 30, manpower: 15 }, extractiums: ["organics"],
          improvements: [makeImprovement({ n: "Ирригационные каналы", c: "raw", r: { provisions: 36, organics: 20 }, fx: { order: 4 } })]
        }
      ]
    }],
    contracts: [
      { id: "c1", name: "Хартия Союза", status: "active", pfDelta: 2, orderDelta: 1, income: { plasteel: 10 }, cost: { provisions: 5 } },
      { id: "c2", name: "Исполненный вексель", status: "fulfilled", pfDelta: 5, income: { plasteel: 99 } }
    ],
    state: {
      diplomacy: [
        { id: "d1", name: "Дом Корда", standing: -85, linkedContractId: "c1", originClause: "Вражда ко всему Протекторату", pfMod: -1, raidRisk: 1 }
      ]
    }
  });

  // Fulfilled contract c2 must NOT add 99 plasteel or +5 PF; active c1 adds 10 * 1.1 (frontierMonopoly +10%) = 11 plasteel & +2 PF
  assert.equal(baseSnap.breakdown.contractsIn.plasteel, 11);
  assert.equal(baseSnap.pf.contractMod, 2);
  // Diplomacy bloodFeud (-1 auto PF + -1 custom PF = -2 PF, +3 raidRisk) applies cleanly
  assert.equal(baseSnap.pf.diplomacyMod, -2);
  assert.ok(baseSnap.mods.raidRisk >= 3);
  // Faith building boosts worldOrderDrift & Forge vs Agri profiles are populated
  const forgeBody = baseSnap.systems[0].bodies[0];
  const agriBody = baseSnap.systems[0].bodies[1];
  assert.ok(forgeBody.worldOrderDrift >= 2, "Imperial Cathedral adds positive order drift");
  assert.ok(agriBody.worldProd.provisions > 45, "Agri+Ocean world multiplies provisions strongly");
  assert.ok(forgeBody.profile.traits.length >= 2);
});

test("rebalanced colony improvements have ZERO accidental self-negative primary resource traps", () => {
  const checked = new Set();
  const pools = [
    ...Object.keys(WORLD_CLASSES).map(wc => improvementPool({ worldClass: wc, key: "imperium" })),
    improvementPool({ worldClass: "forge", key: "mechanicus" }),
    improvementPool({ worldClass: "fortress", key: "astartes" }),
    improvementPool({ worldClass: "civilised", key: "rogueTrader" }),
    improvementPool({ worldClass: "hive", key: "chaos" }),
    improvementPool({ key: "humans" }),
    improvementPool({ bodyType: "station", key: "imperium" }),
    improvementPool({ bodyType: "station", key: "mechanicus" }),
    improvementPool({ bodyType: "station", key: "pirates" }),
    improvementPool({ key: "xenos", sp: "ork" }),
    improvementPool({ key: "xenos", sp: "tau" }),
    improvementPool({ key: "xenos", sp: "aeldari" })
  ];

  for (const pool of pools) {
    for (const p of pool) {
      if (checked.has(p.n)) continue;
      checked.add(p.n);
      const imp = makeImprovement(p);
      const { gives, spends } = improvementFlow(imp);
      const fx = improvementEffects(imp);

      // Every advertised non-military resource in p.r MUST be net-positive in gives (never silently eaten by its own upkeep!)
      for (const [k, v] of Object.entries(p.r || {})) {
        if (v <= 0) continue;
        if (p.c === "military" && k === "weapons") continue;
        assert.ok(
          (gives[k] || 0) > 0,
          `Improvement "${p.n}" (${p.c}) advertises ${k}:${v} but net gives=${gives[k] || 0}, spends=${spends[k] || 0}`
        );
      }
      // Every faith building must grant positive Order, and every military building must grant Defense
      if (p.c === "faith") {
        assert.ok((fx.order || 0) > 0, `Faith improvement "${p.n}" should boost Order`);
      }
      if (p.c === "military") {
        assert.ok((fx.def || 0) >= 10, `Military improvement "${p.n}" should grant >=10 Defense`);
      }
    }
  }
  assert.ok(checked.size >= 85, `Expected to validate >=85 distinct improvements, validated ${checked.size}`);
});

test("Protectorate supports disabling (enabled:false) and excluding ships from fleet upkeep", () => {
  const ships = [
    { id: "sh1", name: "Первый Полумрак", shipType: "cruiser", rel: "player", sysId: "s1", supplies: 4, hullValue: 70, hullMax: 70 },
    { id: "sh2", name: "Корвет Тени", shipType: "frigate", rel: "player", sysId: "s1", supplies: 6, hullValue: 35, hullMax: 35 }
  ];
  const snapAll = computeProtectorateSnapshot({ ships, state: { enabled: true, excludedShips: [] } });
  assert.equal(snapAll.fleet.length, 2);
  assert.equal(snapAll.excludedFleet.length, 0);
  assert.ok(snapAll.expense.provisions > 14);

  const snapExcl = computeProtectorateSnapshot({ ships, state: { enabled: false, excludedShips: ["sh1"] } });
  assert.equal(snapExcl.state.enabled, false);
  assert.equal(snapExcl.fleet.length, 1);
  assert.equal(snapExcl.fleet[0].id, "sh2");
  assert.equal(snapExcl.excludedFleet.length, 1);
  assert.equal(snapExcl.excludedFleet[0].id, "sh1");
  assert.ok(snapExcl.expense.provisions < snapAll.expense.provisions);
});
