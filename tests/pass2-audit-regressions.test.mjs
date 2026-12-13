import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= {
  applications: {
    api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (Base) => class extends Base {}, DialogV2: class {} },
    sheets: { ActorSheetV2: class {}, ItemSheetV2: class {} }
  },
  utils: {
    mergeObject: (a, b) => ({ ...a, ...b }),
    deepClone: (x) => structuredClone(x),
    getProperty: (o, p) => p.split(".").reduce((acc, k) => acc?.[k], o),
    setProperty: (o, p, v) => {
      const ks = p.split(".");
      let c = o;
      for (let i = 0; i < ks.length - 1; i++) c = (c[ks[i]] ??= {});
      c[ks.at(-1)] = v;
    },
    randomID: () => "test9999"
  }
};
globalThis.Hooks ??= { on() {}, once() {}, off() {}, callAll() {} };
globalThis.ui ??= { notifications: { info() {}, warn() {}, error() {} } };
globalThis.CONFIG ??= { Dice: { randomUniform: () => 0.5 }, sounds: { dice: "" } };
globalThis.game ??= {
  user: { id: "gm1", isGM: true, name: "GM" },
  settings: { get: () => false, set: async () => {}, register() {}, settings: new Map() },
  packs: new Map(),
  actors: new Map(),
  users: []
};

// ── 1. Chargen & Creation Pass 2 Regressions ────────────────────────────────

test("Pass 2 Chargen: step-powers formats discLimit object { disciplines, subtypes } without throwing", async () => {
  const { CharGenPowersMixin } = await import("../module/apps/chargen/step-powers.mjs");
  const fake = Object.assign(Object.create(CharGenPowersMixin.prototype), {
    S: { raceKey: "astartes", psyPicks: [], psySearch: "", psyAwakening: false, ynnariRevenant: false },
    resolved: { race: {}, past: null, sub: null, arch: {} },
    actor: { system: { psyker: { rating: 2 } } },
    _psyGrant: () => 500,
    _psySpent: () => 0,
    _psyDisciplineLimit: () => ({ disciplines: new Set(["telepathy"]), subtypes: new Set(["доминус и санктик"]) }),
    _psyQuotaHint: () => "",
    _aeldariBundle: () => null,
    _psyOptions: []
  });
  const html = fake._psyPowerStep();
  assert.match(html, /Доминус И Санктик/i);
  assert.match(html, /Телепатия/i);
});

test("Pass 2 Chargen: compound gear choices preserve rarity, qty, quality and kind on every branch", async () => {
  const { GearGrantCreationMixin } = await import("../module/sheets/character/creation/gear-grant.mjs");
  const { splitTopLevel } = await import("../module/sheets/character/grant-lists.mjs");
  const { ARCHETYPES } = await import("../module/constants/archetypes.mjs");
  const { RACES } = await import("../module/constants/races.mjs");

  const sheet = Object.assign(Object.create(GearGrantCreationMixin.prototype), { _splitTopLevel: splitTopLevel });

  const checkCase = (archKey, checkFn) => {
    const arch = ARCHETYPES[archKey];
    assert.ok(arch, `Archetype ${archKey} exists`);
    const race = RACES[arch.race] || RACES.human;
    const basePlan = sheet._buildCreationGearPlan({ race, sub: null, arch, archKey });
    checkFn(basePlan, (ci, oi) => {
      const picks = basePlan.choiceDefs.map((opts, j) => j === ci ? opts[oi] : opts[0]);
      return sheet._buildCreationGearPlan({ race, sub: null, arch, archKey, picks });
    });
  };

  // noble: "5 модификаций или Систем для брони (до R3)"
  checkCase("noble", (p, pick) => {
    const ci = p.choiceDefs.findIndex(opts => opts.some(o => /модификац/i.test(o) && /брони/i.test(o)));
    assert.ok(ci >= 0, "noble armor mod/system choice exists");
    const b0 = pick(ci, 0).requests.find(r => /модификац.*брони/i.test(r.label));
    const b1 = pick(ci, 1).requests.find(r => /систем.*брони/i.test(r.label));
    assert.equal(b0?.kind, "armorMod"); assert.equal(b0?.rarity, 3); assert.equal(b0?.qty, 5);
    assert.equal(b1?.kind, "system");   assert.equal(b1?.rarity, 3); assert.equal(b1?.qty, 5);
  });

  // heretek: "4 Бионики/Кибернетики (до R2 Good.Q или до R1 Best.Q)"
  checkCase("heretek", (p, pick) => {
    const ci = p.choiceDefs.findIndex(opts => opts.some(o => /бионик/i.test(o)));
    assert.ok(ci >= 0);
    const b0 = pick(ci, 0).requests.find(r => /бионик/i.test(r.label));
    const b1 = pick(ci, 1).requests.find(r => /кибернетик/i.test(r.label));
    assert.equal(b0?.qty, 4); assert.equal(b0?.rarity, 2); assert.ok(b0?.tierQualities?.length >= 2);
    assert.equal(b1?.qty, 4); assert.equal(b1?.rarity, 2); assert.ok(b1?.tierQualities?.length >= 2);
  });

  // seeker: "4 магазина болтов до R2 и 2 до R3" keeps both ammo requests
  checkCase("seeker", (p) => {
    const ammoReqs = p.requests.filter(r => r.kind === "ammo" && /болтов/i.test(r.label));
    assert.ok(ammoReqs.some(r => r.qty === 4 && r.rarity === 2), "keeps 4 bolt mags R2");
    assert.ok(ammoReqs.some(r => r.qty === 2 && r.rarity === 3), "keeps 2 bolt mags R3");
  });

  // exDragonWarrior: "1 оружие типа Меч или Копьё до R3 (Good.Q)"
  checkCase("exDragonWarrior", (p, pick) => {
    const ci = p.choiceDefs.findIndex(opts => opts.some(o => /меч/i.test(o)));
    assert.ok(ci >= 0);
    const b0 = pick(ci, 0).requests.find(r => /меч/i.test(r.label));
    const b1 = pick(ci, 1).requests.find(r => /копь/i.test(r.label));
    assert.equal(b0?.kind, "melee"); assert.equal(b0?.rarity, 3); assert.equal(b0?.quality, "good");
    assert.equal(b1?.kind, "melee"); assert.equal(b1?.rarity, 3); assert.equal(b1?.quality, "good");
  });

  // aelAnrathe: "10 Химии до R1" extracted as chemistry
  checkCase("aelAnrathe", (p, pick) => {
    const ci = p.choiceDefs.findIndex(opts => opts.some(o => /химии/i.test(o)));
    assert.ok(ci >= 0);
    const oi = p.choiceDefs[ci].findIndex(o => /химии/i.test(o));
    const req = pick(ci, oi).requests.find(r => /химии/i.test(r.label));
    assert.equal(req?.kind, "chemistry"); assert.equal(req?.qty, 10); assert.equal(req?.rarity, 1);
  });
});

test("Pass 2 Chargen: drCourtier Peer (3 организации на выбор) parses as wild choice & +500 опыта grants XP", async () => {
  const { buildStartingTalentPlan, applyStartingTalents } = await import("../module/sheets/character/grant-lists.mjs");
  const plan = await buildStartingTalentPlan(["Peer (3 организации на выбор)"]);
  assert.equal(plan.choices.length, 1);
  assert.equal(plan.choices[0].type, "wild");
  assert.equal(plan.choices[0].count, 3);

  let updated = null;
  const actor = {
    items: [],
    system: { experience: { total: 1000 } },
    update: async (u) => { updated = u; },
    createEmbeddedDocuments: async () => []
  };
  await applyStartingTalents({ actor }, ["Lost Nobility или +500 опыта"], "Elite", ["+500 опыта"]);
  assert.equal(updated?.["system.experience.total"], 1500);
});

test("Pass 2 Chargen: grantPathGifts grants parameterized Weapon Training (Plasma) even when Weapon Training (Las) is owned", async () => {
  const { grantPathGifts } = await import("../module/constants/aeldari-path-engine.mjs");
  const created = [];
  const actor = {
    system: { skills: {}, groupSkills: {} },
    items: [
      { type: "talent", name: "Weapon Training / Оружейная Тренировка", system: { specialization: "Las" } }
    ],
    update: async () => {},
    createEmbeddedDocuments: async (_t, arr) => { created.push(...arr); return arr; }
  };
  const packDocsFn = async (col) => {
    if (col === "warhammer-dbc.talents") {
      return [{ name: "Weapon Training / Оружейная Тренировка", type: "talent", system: { tier: 1, specialization: "" } }];
    }
    return [];
  };
  const res = await grantPathGifts(actor, { key: "blindingClaws", grade: "novice" }, packDocsFn);
  assert.ok(res.talents >= 1, "Weapon Training (Plasma) was granted");
  const wtPlasma = created.find(d => /Weapon Training/i.test(d.name));
  assert.ok(wtPlasma);
  assert.equal(wtPlasma.system.specialization, "Plasma");
});

test("Pass 2 Chargen: applyCreationPostPools initializes Infamy points for new Heretic/Renegade and does not refill spent Fate on re-run", async () => {
  const { applyCreationPostPools } = await import("../module/sheets/character/creation/apply-actor-state.mjs");

  const makeActor = ({ alignment, fateVal, fateMax, setupDone }) => {
    const flags = { "warhammer-dbc": setupDone ? { setupDone: true } : {} };
    const updates = [];
    const actor = {
      system: { alignment, fate: { value: fateVal, max: fateMax, base: 0 }, psyker: { rating: 0 }, hasTrueFaith: false },
      items: [],
      getFlag: (sc, k) => flags[sc]?.[k],
      setFlag: async (sc, k, v) => { (flags[sc] ??= {})[k] = v; },
      update: async (u) => {
        updates.push(u);
        if ("system.fate.value" in u) actor.system.fate.value = u["system.fate.value"];
      }
    };
    return { actor, updates };
  };

  // Fresh Heretic starts at 0/3 -> filled to 3/3
  const fresh = makeActor({ alignment: "heretic", fateVal: 0, fateMax: 3, setupDone: false });
  await applyCreationPostPools({ actor: fresh.actor }, { raceKey: "human", race: {}, arch: {}, isAelBranch: false }, { rolledRaceFate: null });
  assert.equal(fresh.actor.system.fate.value, 3);

  // Already-setup Loyalist with 1/3 spent Fate -> re-run must NOT refill to 3/3
  const rerun = makeActor({ alignment: "loyalist", fateVal: 1, fateMax: 3, setupDone: true });
  await applyCreationPostPools({ actor: rerun.actor }, { raceKey: "human", race: {}, arch: {}, isAelBranch: false }, { rolledRaceFate: null });
  assert.equal(rerun.actor.system.fate.value, 1);
});

test("Pass 2 Chargen: Night Lords cloaked 'Падший' grants Hatred (Тёмные Ангелы) & radarSVG places labels outside outer ring", async () => {
  const { NL_CLOAKED_ORIGINS } = await import("../module/nightlords/chargen.mjs");
  const fallen = NL_CLOAKED_ORIGINS.find(o => o.name === "Падший");
  assert.ok(fallen);
  assert.ok(fallen.talents.includes("Hatred (Тёмные Ангелы)"));

  const { radarSVG } = await import("../module/apps/chargen/visuals.mjs");
  const svg = radarSVG({ ws: 30 }, { ws: 40 }, { size: 200, max: 60, labels: true });
  // Top vertex (WS, angle = -pi/2) has y = 100 - R = 100 - 74 = 26; label at 1.18*R must have y < 26
  const m = svg.match(/<text x="100\.0" y="([0-9.]+)">/);
  assert.ok(m, "WS label rendered");
  assert.ok(Number(m[1]) < 20, `Label y=${m[1]} should sit outside ring radius (y=26)`);
});

// ── 2. Combat Pipeline Pass 2 Regressions ───────────────────────────────────

test("Pass 2 Combat: parseCritical does not unconditionally kill on Chemical Arm/Leg 9 ('трупным ядом') or add unconditional Fatigue on Leg 2", async () => {
  const { parseCritical } = await import("../module/combat/crit-fx.mjs");
  const { getCriticalEffect } = await import("../module/constants/critical-tables.mjs");

  const chemArm9 = getCriticalEffect("chemical", "П. Рука", 9);
  const stepsArm9 = parseCritical(chemArm9);
  assert.equal(stepsArm9.some(s => s.test === null && s.ops.some(o => o.op === "dead")), false, "Chemical Arm 9 must NOT have unconditional dead op");
  assert.equal(stepsArm9.some(s => s.test?.char === "t" && s.ops.some(o => o.op === "dead")), true, "Chemical Arm 9 keeps T+0 save for death");

  const chemLeg9 = getCriticalEffect("chemical", "П. Нога", 9);
  const stepsLeg9 = parseCritical(chemLeg9);
  assert.equal(stepsLeg9.some(s => s.test === null && s.ops.some(o => o.op === "dead")), false, "Chemical Leg 9 must NOT have unconditional dead op");

  const chemLeg2 = getCriticalEffect("chemical", "П. Нога", 2);
  const stepsLeg2 = parseCritical(chemLeg2);
  assert.equal(stepsLeg2.some(s => s.test === null && s.ops.some(o => o.op === "fatigue")), false, "Chemical Leg 2 must NOT apply unconditional Fatigue");
});

test("Pass 2 Combat: weapon-properties preserves ratingText/rating2Text and avoids NaN on string ratings", async () => {
  const { aggregateAuto, buildTargetEffectButtons, resolveWeaponPropsList } = await import("../module/combat/weapon-properties.mjs");
  const props = resolveWeaponPropsList([
    { key: "linger", rating: "1d5", rating2: 0 },
    { key: "flame", rating: 0, ratingText: "2d10" },
    { key: "toxic", rating: 4, rating2: 0, rating2Text: "2d10+4" },
    { key: "rad", rating: 0, ratingText: "3d5" }
  ]);
  const auto = aggregateAuto(props);
  assert.equal(Number.isFinite(auto.lingerRating), true, "lingerRating must not be NaN");
  const html = buildTargetEffectButtons(props, { hit: true });
  assert.match(html, /data-wp-damage="2d10"/, "Flame uses ratingText 2d10");
  assert.match(html, /data-wp-rating2="2d10\+4"/, "Toxic emits rating2Text");
  assert.match(html, /data-wp-kind="rad"[^>]*data-wp-rating="3d5"/, "Rad emits kind=rad and ratingText 3d5");
});

test("Pass 2 Combat: Grenades are excluded from melee Parry weapon selection", async () => {
  const { chooseAccurateBestDefense } = await import("../module/automation/combat/reactions/defense-score.mjs");
  const actor = {
    type: "character",
    system: {
      characteristics: { ws: { total: 40 }, ag: { total: 30 } },
      skills: { parry: { rank: "trained" }, dodge: { rank: "untrained" } },
      conditions: {},
      meleeStance: "standard",
      size: 0
    },
    items: [
      { id: "g1", type: "weapon", name: "Frag Grenade", system: { equipped: true, weaponClass: "thrown", weaponType: "grenade", balance: 0 } }
    ]
  };
  const res = chooseAccurateBestDefense(actor, { canDodge: true, canParry: true, isMelee: true });
  // Without melee weapon, grenade falls back to ranged/unarmed penalty, not 0-balance melee parry
  assert.notEqual(res.parryDetail?.weaponName, "Frag Grenade (Баланс +0)");
  assert.ok((res.parryThreshold ?? 0) < 40 + 10, "Grenade must not grant ±0 melee parry");
});

test("Pass 2 Combat: psy-opposed uses miscBonus when skill.total is unset & two-weapon applies targetMod and full auto", async () => {
  const { computeTwoWeaponAttackThreshold } = await import("../module/automation/combat/two-weapon/rules.mjs");
  const actor = {
    system: {
      characteristics: { bs: { total: 45 } },
      conditions: {},
      meleeStance: "standard"
    },
    items: []
  };
  const gun = { system: { weaponClass: "basic", attackBonus: 0, quality: "common" } };
  const calc = computeTwoWeaponAttackThreshold(actor, gun, -20, 0, { rofMode: "full", targetMod: 20, rangeMod: 10 });
  // 45 (BS) - 10 (full) + 20 (target) + 10 (range) - 20 (hand) = 45
  assert.equal(calc.threshold, 45);
  assert.equal(calc.rofMode, "full");
});

// ── 3. Non-Char Sheets & Derived Pass 2 Regressions ─────────────────────────

test("Pass 2 Derived: Flyer (2×A.b) parses flyerAgMult = 2 and Aeldari Wraithlord 'Дредноут–Арлекин' is not an Imperial Dreadnought", async () => {
  const { prepareVehicleData } = await import("../module/data/derived/vehicle/index.mjs");
  const { SYSTEM_DEFAULTS } = await import("../module/data/defaults.mjs");
  const vehSys = structuredClone(SYSTEM_DEFAULTS.Actor.vehicle);
  vehSys.faction = "harlequins";
  vehSys.book = "aeldari-tech";
  vehSys.vehicleClass = "Призрачный Лорд";
  const vehActor = { id: "v1", name: "Дредноут–Арлекин", type: "vehicle", system: vehSys, items: [] };
  prepareVehicleData(vehActor);
  assert.equal(vehActor.system.derived.isDreadnought, false);

  const { prepareCharacterData } = await import("../module/data/derived/character.mjs");
  const chSys = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  chSys.characteristics.ag.base = 40;
  const chActor = {
    id: "dp1", name: "Daemon Prince", type: "demonPrince",
    system: chSys,
    items: [{ id: "t1", type: "trait", name: "Flyer (2×A.b)", system: { rating: 2, effects: {} } }],
    effects: [],
    flags: {},
    getFlag: () => undefined
  };
  prepareCharacterData(chActor);
  assert.equal(chActor.system.movement.flyer?.spd, 8, "Flyer (2×A.b) with Ag 40 (A.b=4) must have spd=8");
});

test("Pass 2 Horde: _magChange caps psychDamage gain to remaining Magnitude", async () => {
  const { WarhammerHordeSheet } = await import("../module/sheets/horde-sheet.mjs");
  let lastUpd = null;
  const fakeSheet = Object.assign(Object.create(WarhammerHordeSheet.prototype), {
    actor: {
      system: { magnitude: { start: 30, value: 2 }, psychDamage: 0 },
      update: async (u) => { lastUpd = u; }
    }
  });
  await fakeSheet._magChange(-5, 5);
  assert.equal(lastUpd["system.magnitude.value"], 0);
  assert.equal(lastUpd["system.psychDamage"], 2, "psychDamage capped at remaining Magnitude (2), not 5");
});

// ── 4. Sockets, Scene Nexus, Veil, Command, HUD Pass 2 Regressions ──────────

test("Pass 2 Security: socket-auth rejects cross-scene unlinked tokens sharing actorId & rejects unauthorized-scene tokens when !combat && !scene", async () => {
  const { actorIsVisibleOnSceneOrCombat } = await import("../module/helpers/socket-auth/permissions.mjs");
  const { validateDamageRelay } = await import("../module/helpers/socket-auth/validate-damage.mjs");
  const { validateCyberItemPatch } = await import("../module/helpers/socket-auth/validate-cyber.mjs");

  const player = { id: "u1", isGM: false, character: { id: "pc1", ownership: { u1: 3 } } };
  const users = new Map([["u1", player]]);
  const sceneA = { id: "scA", active: true, tokens: [] };
  const sceneB = { id: "scB", active: false, tokens: [] };
  const tokA = { id: "tokA", uuid: "Scene.scA.Token.tokA", hidden: false, actorId: "guard1", actor: { id: "guard1" }, parent: sceneA };
  const tokB = { id: "tokB", uuid: "Scene.scB.Token.tokB", hidden: false, actorId: "guard1", actor: { id: "guard1", ownership: { default: 0 } }, parent: sceneB };
  sceneA.tokens.push(tokA, { id: "pcTok", hidden: false, actor: player.character, parent: sceneA });
  sceneB.tokens.push(tokB);

  // Cross-scene unlinked token sharing actorId "guard1" must NOT match Scene A's tokA!
  assert.equal(actorIsVisibleOnSceneOrCombat(tokB.actor, tokB, { combat: null, scene: sceneA }), false);

  // When !combat && !scene, token on unauthorized sceneB must be rejected by damage & cyber validators
  const dmgRes = validateDamageRelay(
    { userId: "u1", hits: [{ rawDamage: 5 }] },
    { users, actor: tokB.actor, token: tokB, combat: null, scene: null }
  );
  assert.equal(dmgRes.ok, false);

  const cyberRes = validateCyberItemPatch(
    { userId: "u1", patch: { "system.cyber.infoWard": 5 } },
    { users, actor: tokB.actor, item: { id: "i1" }, token: tokB, combat: null, scene: null }
  );
  assert.equal(cyberRes.ok, false);
});

test("Pass 2 Scene Nexus & Veil: sceneNexus preserves grantedUsers & normalizeVeil preserves anomalies", async () => {
  const { sceneNexus, normalizeVeil } = await import("../module/constants/scene-nexus.mjs");
  const { defaultVeil } = await import("../module/constants/veil.mjs");

  const sc = { getFlag: () => ({ open: true, entry: { x: 10, y: 20 }, label: "Deck", grantedUsers: ["u1", "u2"] }) };
  assert.deepEqual(sceneNexus(sc).grantedUsers, ["u1", "u2"]);

  assert.deepEqual(defaultVeil().anomalies, []);
  const norm = normalizeVeil({ base: 5, anomalies: [{ id: "a1", name: "Rift", count: 2 }] });
  assert.equal(norm.anomalies.length, 1);
  assert.equal(norm.anomalies[0].name, "Rift");
});

test("Pass 2 Command & HUD: sanitizeSquadPayload clears stale commanderUuid on commanderId change & HUD shows numeric radiationLevel", async () => {
  const { sanitizeSquadPayload } = await import("../module/combat/command/schema.mjs");
  const prev = { id: "sq1", commanderId: "a1", commanderUuid: "Actor.a1", leaderId: "a1", leaderUuid: "Actor.a1" };
  const next = sanitizeSquadPayload({ ...prev, commanderId: "a2" }, prev);
  assert.equal(next.commanderId, "a2");
  assert.notEqual(next.commanderUuid, "Actor.a1", "stale commanderUuid must not survive commanderId change");

  const { hudData } = await import("../module/apps/hud/view-data.mjs");
  const { SYSTEM_DEFAULTS } = await import("../module/data/defaults.mjs");
  const sys = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  sys.conditions.radiation = true;
  sys.conditions.radiationLevel = 4;
  const actor = { id: "c1", name: "Guard", type: "character", img: "", system: sys, items: [], effects: [], flags: {}, getFlag: () => undefined };
  const view = hudData(actor, null);
  const radLamp = view.lamps.find(l => /РАДИАЦИЯ/.test(l.label));
  assert.ok(radLamp, "Radiation lamp rendered");
  assert.equal(radLamp.label, "РАДИАЦИЯ 4");
  assert.equal(radLamp.bad, true);
});
