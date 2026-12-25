import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  SQUAD_FACTIONS,
  SQUAD_MODE_ABILITIES,
  COHESION_TRIGGERS,
  getSquadAbility,
  getAbilitiesForFaction,
  formatAeChangeChip,
  computeMaxCohesion,
  createDefaultSquadState,
  normalizeSquadState,
  buildSquadAbilityActiveEffect,
  buildSoloPassiveActiveEffect,
  getActorSquadModeSummary
} from "../module/constants/squad-mode.mjs";
import {
  SQUAD_MODE_SETTING,
  SQUAD_GM_ACTION,
  registerSquadCohesion,
  loadSquadModeState,
  saveSquadModeState,
  recalcSquadCohesion,
  adjustCohesion,
  setMemberSquadMode,
  activateSquadAbility,
  endSquadAbility,
  addSquadMember,
  removeSquadMember,
  setSquadLeader,
  setSquadFaction,
  populatePartyMembers,
  syncActorSquadEffects
} from "../module/apps/squad-cohesion.mjs";
import { classifyChangeKey } from "../module/automation/core/derived/ae/key-classifier.mjs";
import { applyActiveEffectsToDerived } from "../module/automation/core/derived/ae-processor.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NS = "warhammer-dbc";

function makeMockActor({
  id,
  name = `Actor ${id}`,
  type = "character",
  fel = 40,
  felBonus = undefined,
  commandRank = "untrained",
  commandBonus = undefined,
  hasPlayerOwner = true,
  pinned = false,
  stunned = false
} = {}) {
  let aeSeq = 1;
  const actor = {
    id,
    uuid: `Actor.${id}`,
    name,
    type,
    img: "icons/svg/mystery-man.svg",
    hasPlayerOwner,
    isOwner: true,
    effects: [],
    system: {
      characteristics: {
        ws:  { base: 40, total: 40, bonus: 4 },
        bs:  { base: 40, total: 40, bonus: 4 },
        s:   { base: 40, total: 40, bonus: 4 },
        t:   { base: 40, total: 40, bonus: 4 },
        ag:  { base: 40, total: 40, bonus: 4 },
        int: { base: 35, total: 35, bonus: 3 },
        per: { base: 35, total: 35, bonus: 3 },
        wp:  { base: 40, total: 40, bonus: 4 },
        fel: felBonus !== undefined ? { base: fel, total: fel, bonus: felBonus } : { base: fel, total: fel },
        inf: { base: 30, total: 30, bonus: 3 }
      },
      skills: {
        command: commandBonus !== undefined ? { bonus: commandBonus } : { rank: commandRank },
        awareness: { rank: "knows", total: 35 },
        dodge: { rank: "knows", total: 40 }
      },
      absorption: {
        toughnessBonus: 4,
        head: 8, body: 8, leftArm: 8, rightArm: 8, leftLeg: 8, rightLeg: 8,
        armorOnly: { head: 4, body: 4, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4 }
      },
      initiative: 4,
      movement: { halfMove: 4, move: 8, charge: 12, run: 24, spd: 4 },
      wounds: { value: 14, max: 16, ablative: 0 },
      conditions: { pinned, stunned }
    },
    async createEmbeddedDocuments(docType, docs) {
      assert.equal(docType, "ActiveEffect");
      const created = docs.map(d => ({ ...structuredClone(d), id: `ae_${id}_${aeSeq++}` }));
      actor.effects.push(...created);
      return created;
    },
    async deleteEmbeddedDocuments(docType, ids) {
      assert.equal(docType, "ActiveEffect");
      const idSet = new Set(ids);
      actor.effects = actor.effects.filter(ef => !idSet.has(ef.id));
      return ids;
    },
    async update(patch) {
      for (const [k, v] of Object.entries(patch || {})) {
        const parts = k.split(".");
        let cur = actor;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ??= {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = v;
      }
      return actor;
    }
  };
  return actor;
}

function setupMockFoundry(actorsList = []) {
  const prevGame = globalThis.game;
  const prevChat = globalThis.ChatMessage;
  const prevUi = globalThis.ui;
  const prevHooks = globalThis.Hooks;

  const settingsStore = new Map();
  const registeredSettings = new Map();
  const actorsMap = new Map(actorsList.map(a => [a.id, a]));
  const chatMessages = [];
  const notifications = { warn: [], info: [], error: [] };

  const gmUser = { id: "gm1", name: "Game Master", isGM: true };
  globalThis.game = {
    user: gmUser,
    users: {
      activeGM: gmUser,
      contents: [gmUser],
      [Symbol.iterator]() { return [gmUser][Symbol.iterator](); }
    },
    actors: {
      get: (id) => actorsMap.get(id) ?? null,
      contents: [...actorsMap.values()],
      values: () => actorsMap.values(),
      [Symbol.iterator]() { return actorsMap.values(); }
    },
    settings: {
      settings: registeredSettings,
      register(ns, key, data) {
        const full = `${ns}.${key}`;
        registeredSettings.set(full, data);
        if (!settingsStore.has(full)) {
          settingsStore.set(full, structuredClone(data.default));
        }
      },
      get(ns, key) {
        const full = `${ns}.${key}`;
        return settingsStore.has(full) ? structuredClone(settingsStore.get(full)) : undefined;
      },
      async set(ns, key, val) {
        const full = `${ns}.${key}`;
        settingsStore.set(full, structuredClone(val));
        registeredSettings.get(full)?.onChange?.(val);
        return val;
      }
    }
  };

  globalThis.ChatMessage = {
    getSpeaker: ({ actor } = {}) => ({ alias: actor?.name || "System" }),
    applyMode: (data) => data,
    async create(data) {
      chatMessages.push(data);
      return data;
    }
  };

  globalThis.ui = {
    notifications: {
      warn: (m) => notifications.warn.push(m),
      info: (m) => notifications.info.push(m),
      error: (m) => notifications.error.push(m)
    }
  };

  globalThis.Hooks = { on: () => 1 };

  return {
    settingsStore,
    registeredSettings,
    chatMessages,
    notifications,
    restore() {
      globalThis.game = prevGame;
      globalThis.ChatMessage = prevChat;
      globalThis.ui = prevUi;
      globalThis.Hooks = prevHooks;
    }
  };
}

// ── 1. computeMaxCohesion across Fel, Command ranks, and all 5 factions ──────

test("computeMaxCohesion scales across Fel scores, Command ranks (string & numeric), and all 5 factions", () => {
  const aLow = makeMockActor({ id: "low", fel: 28, commandRank: "untrained" });
  const cLow = computeMaxCohesion(aLow, { factionKey: "imperialGuard" });
  assert.equal(cLow.felBonus, 2);
  assert.equal(cLow.commandBonus, 0);
  assert.equal(cLow.factionBonus, 0);
  assert.equal(cLow.max, 2);
  assert.ok(cLow.breakdown.includes("Fel.b 2"));

  // String Command ranks: untrained (0) < knows (1) < trained (2) < veteran (3) < expert (4) < master (5)
  const expectedByRank = [
    ["untrained", 0],
    ["knows", 1],
    ["trained", 2],
    ["veteran", 3],
    ["expert", 4],
    ["master", 5]
  ];
  for (const [rank, expectedCmd] of expectedByRank) {
    const actor = makeMockActor({ id: `r_${rank}`, fel: 45, commandRank: rank });
    const res = computeMaxCohesion(actor, { factionKey: "deathwatch" });
    assert.equal(res.felBonus, 4);
    assert.equal(res.commandBonus, expectedCmd, `rank=${rank}`);
    assert.equal(res.factionBonus, 1);
    assert.equal(res.max, 4 + expectedCmd + 1);
  }

  // Numeric Command bonuses (0..30)
  for (const [bonus, expectedCmd] of [[0, 1], [10, 2], [20, 3], [30, 4]]) {
    const actor = makeMockActor({ id: `n_${bonus}`, fel: 52, commandBonus: bonus });
    const res = computeMaxCohesion(actor, { factionKey: "chaosWarband" });
    assert.equal(res.felBonus, 5);
    assert.equal(res.commandBonus, expectedCmd, `numeric bonus=${bonus}`);
    assert.equal(res.max, 5 + expectedCmd);
  }

  // All 5 factions leaderBonus verification
  const expectedFactionBonuses = {
    deathwatch: 1,
    imperialGuard: 0,
    inquisition: 1,
    chaosWarband: 0,
    aeldariHost: 1
  };
  const leader = makeMockActor({ id: "ldr", fel: 40, commandRank: "trained" });
  for (const [fKey, fBonus] of Object.entries(expectedFactionBonuses)) {
    const res = computeMaxCohesion(leader, { factionKey: fKey, bonusMod: 2 });
    assert.equal(res.factionBonus, fBonus, `faction=${fKey}`);
    assert.equal(res.bonusMod, 2);
    assert.equal(res.max, 4 + 2 + fBonus + 2);
  }

  // Minimum floor of 1 even with null actor and negative bonusMod
  const floorRes = computeMaxCohesion(null, { factionKey: "imperialGuard", bonusMod: -5 });
  assert.equal(floorRes.max, 1);
});

// ── 2. All 24 SQUAD_MODE_ABILITIES & 5 SQUAD_FACTIONS & COHESION_TRIGGERS ────

test("all 24 SQUAD_MODE_ABILITIES have unique IDs, Russian copy, canonical schema, and real AE keys", () => {
  assert.equal(SQUAD_MODE_ABILITIES.length, 24);

  const requiredIds = [
    "bolter_assault", "tactical_advance", "fire_for_effect", "strongpoint",
    "regroup", "furious_charge", "suppressing_fire", "lead_by_example",
    "oath_of_moment", "brotherhood_in_arms", "squad_advance", "stalwart_defence",
    "first_rank_fire", "fix_bayonets", "bring_it_down",
    "inquisitorial_mandate", "witch_hunt", "coordinated_verdict",
    "dark_pact_assault", "blood_frenzy", "unholy_shield",
    "webway_strike", "battle_focus", "aspect_harmony"
  ];
  const ids = SQUAD_MODE_ABILITIES.map(a => a.id);
  assert.equal(new Set(ids).size, 24, "All ability IDs must be unique");
  for (const reqId of requiredIds) {
    assert.ok(getSquadAbility(reqId), `Missing canonical ability: ${reqId}`);
  }

  const counts = {};
  const validKinds = new Set(["attack", "defense", "maneuver"]);
  for (const ab of SQUAD_MODE_ABILITIES) {
    counts[ab.faction] = (counts[ab.faction] || 0) + 1;
    assert.ok(ab.name && ab.name.trim().length >= 4, `Empty name on ${ab.id}`);
    assert.ok(/[А-Яа-яЁё]/.test(ab.name), `Ability ${ab.id} name must be Russian`);
    assert.ok(ab.summary && ab.summary.trim().length >= 10, `Empty summary on ${ab.id}`);
    assert.ok(ab.ruleText && ab.ruleText.trim().length >= 20, `Empty ruleText on ${ab.id}`);
    assert.ok(validKinds.has(ab.kind), `Invalid kind on ${ab.id}: ${ab.kind}`);
    assert.ok(Number.isInteger(ab.cost) && ab.cost >= 1, `Invalid cost on ${ab.id}`);
    assert.equal(typeof ab.sustained, "boolean", `sustained boolean on ${ab.id}`);
    assert.ok(typeof ab.sustainCost === "number" && ab.sustainCost >= 0);
    assert.ok(ab.action && ab.action.trim().length > 0);
    assert.ok(/^fa-[a-z0-9-]+$/.test(ab.icon), `Invalid icon on ${ab.id}: ${ab.icon}`);
    assert.ok(Array.isArray(ab.aeChanges) && ab.aeChanges.length >= 1, `Missing aeChanges on ${ab.id}`);
    for (const ch of ab.aeChanges) {
      assert.ok(classifyChangeKey(ch.key), `AE key ${ch.key} on ${ab.id} must be natively recognized by ae-processor`);
      assert.ok(formatAeChangeChip(ch).length > 0);
    }
    assert.equal(typeof ab.flags, "object");
  }

  assert.deepEqual(counts, {
    universal: 8,
    deathwatch: 4,
    imperialGuard: 3,
    inquisition: 3,
    chaosWarband: 3,
    aeldariHost: 3
  });

  // getAbilitiesForFaction returns 8 universal + faction-specific
  assert.equal(getAbilitiesForFaction("deathwatch").length, 12);
  assert.equal(getAbilitiesForFaction("imperialGuard").length, 11);
  assert.equal(getAbilitiesForFaction("aeldariHost").length, 11);
});

test("all 5 SQUAD_FACTIONS and COHESION_TRIGGERS match canonical spec", () => {
  const fKeys = Object.keys(SQUAD_FACTIONS);
  assert.deepEqual(fKeys, ["deathwatch", "imperialGuard", "inquisition", "chaosWarband", "aeldariHost"]);
  for (const fac of Object.values(SQUAD_FACTIONS)) {
    assert.ok(/^#[0-9a-fA-F]{6}$/.test(fac.color));
    assert.ok(/^fa-[a-z0-9-]+$/.test(fac.icon));
    assert.ok(fac.soloPassive.name.length > 3);
    assert.ok(fac.soloPassive.summary.length > 10);
    assert.ok(fac.soloPassive.changes.length >= 1);
    for (const ch of fac.soloPassive.changes) {
      assert.ok(classifyChangeKey(ch.key), `Solo passive AE key ${ch.key} must be recognized by ae-processor`);
    }
  }

  assert.deepEqual(
    COHESION_TRIGGERS.damage.map(t => [t.id, t.delta]),
    [["heavy_damage", -1], ["member_down", -2], ["fear_failed", -1], ["friendly_fire", -1], ["leader_down", -3]]
  );
  assert.deepEqual(
    COHESION_TRIGGERS.regain.map(t => [t.id, t.delta]),
    [["rally_command", 1], ["kill_elite", 1], ["objective_taken", 2], ["oath_fulfilled", 1]]
  );
});

// ── 3. ActiveEffect builders + REAL integration with ae-processor.mjs ────────

test("buildSquadAbilityActiveEffect & buildSoloPassiveActiveEffect produce valid AEs that apply via ae-processor", () => {
  const abAe = buildSquadAbilityActiveEffect("strongpoint", { squadName: "Киллтим Талос", factionKey: "deathwatch" });
  assert.ok(abAe);
  assert.equal(abAe.disabled, false);
  assert.equal(abAe.flags[NS].squadModeManaged, true);
  assert.equal(abAe.flags[NS].squadModeKind, "ability");
  assert.equal(abAe.flags[NS].squadModeAbilityId, "strongpoint");
  assert.equal(abAe.flags[NS].squadName, "Киллтим Талос");
  assert.ok(abAe.changes.some(c => c.key === "wda.armour.all" && c.value === "2"));

  // Apply to a mock actor via real Warhammer DBC derived AE processor!
  const marine = makeMockActor({ id: "m1", name: "Брат Артемий" });
  marine.effects.push({ ...abAe, id: "ef1" });
  const res = applyActiveEffectsToDerived(marine);
  assert.ok(res.appliedCount >= 2, "Strongpoint AE changes must be processed by ae-processor");
  assert.equal(marine.system.absorption.body, 10, "+2 AP applied to body absorption (8 -> 10)");
  assert.equal(marine.system.characteristics.wp.total, 50, "+10 WP applied (40 -> 50)");

  // Solo Passive AE test (Deathwatch: +1 Init, +10 Awareness)
  const soloAe = buildSoloPassiveActiveEffect("deathwatch");
  assert.equal(soloAe.flags[NS].squadModeManaged, true);
  assert.equal(soloAe.flags[NS].squadModeKind, "solo");
  assert.equal(soloAe.flags[NS].squadModeFaction, "deathwatch");

  const scout = makeMockActor({ id: "m2", name: "Брат Сион" });
  scout.effects.push({ ...soloAe, id: "ef2" });
  const soloRes = applyActiveEffectsToDerived(scout);
  assert.equal(soloRes.appliedCount, 2);
  assert.equal(scout.system.initiative, 5, "+1 Initiative from Deathwatch Solo Passive");
  assert.equal(scout.system.characteristics.per.total, 35, "Awareness must not boost every Perception skill");
  assert.equal(scout.system.skills.awareness.total, 45);
  assert.equal(scout.system.skills.awareness.miscBonus, 10);
  applyActiveEffectsToDerived(scout);
  assert.equal(scout.system.skills.awareness.total, 45, "No stacking on repeated preparation");
  scout.effects = [];
  applyActiveEffectsToDerived(scout);
  assert.equal(scout.system.skills.awareness.total, 35);
  assert.equal(scout.system.skills.awareness.miscBonus, undefined);

  const regroup = buildSquadAbilityActiveEffect("regroup");
  // Saved effects from 0.9.17 used the whole Agility characteristic.
  regroup.changes = [{ key: "wda.char.ag.mod", mode: 2, value: "10" }];
  scout.effects.push(regroup);
  const ag = scout.system.characteristics.ag.total;
  applyActiveEffectsToDerived(scout);
  assert.equal(scout.system.characteristics.ag.total, ag);
  assert.equal(scout.system.skills.dodge.total, 50);
  assert.equal(scout.system.skills.dodge.miscBonus, 10);

  assert.equal(buildSquadAbilityActiveEffect("nonexistent_id"), null);
});

// ── 4. normalizeSquadState & getActorSquadModeSummary ────────────────────────

test("normalizeSquadState clamps values, deduplicates members, caps log, and getActorSquadModeSummary resolves modes", () => {
  const def = createDefaultSquadState();
  assert.equal(def.faction, "deathwatch");
  assert.equal(def.cohesion, 5);
  assert.equal(def.maxCohesion, 5);

  const norm = normalizeSquadState({
    name: "   ",
    faction: "invalidFaction",
    leaderId: "a1",
    cohesion: 99,
    maxCohesion: 6,
    bonusMod: 50,
    activeAbilityId: "bolter_assault",
    sustainedAbilityId: "first_rank_fire", // incompatible with deathwatch + not sustained
    members: [
      { actorId: "a1", mode: "squad" },
      { actorId: "a1", mode: "solo" },
      { actorId: "a2", mode: "solo" },
      { actorId: "", mode: "squad" }
    ],
    log: Array.from({ length: 20 }, (_, i) => ({ ts: i, delta: -1, after: 4, reason: `e${i}` }))
  });

  assert.equal(norm.name, "Ударный Отряд");
  assert.equal(norm.faction, "deathwatch");
  assert.equal(norm.cohesion, 6, "Cohesion clamped to maxCohesion");
  assert.equal(norm.bonusMod, 20, "bonusMod clamped to 20");
  assert.equal(norm.activeAbilityId, "bolter_assault");
  assert.equal(norm.sustainedAbilityId, "", "Incompatible/non-sustained cleared");
  assert.equal(norm.members.length, 2, "Duplicate & empty members removed");
  assert.equal(norm.log.length, 12, "Log capped at 12 entries");

  const sLeader = getActorSquadModeSummary({ id: "a1" }, norm);
  assert.equal(sLeader.inSquad, true);
  assert.equal(sLeader.mode, "squad");
  assert.equal(sLeader.isLeader, true);
  assert.equal(sLeader.activeAbility?.id, "bolter_assault");
  assert.equal(sLeader.soloPassive, null);

  const sSolo = getActorSquadModeSummary({ id: "a2" }, norm);
  assert.equal(sSolo.inSquad, true);
  assert.equal(sSolo.mode, "solo");
  assert.equal(sSolo.isLeader, false);
  assert.equal(sSolo.activeAbility, null);
  assert.equal(sSolo.soloPassive?.name, SQUAD_FACTIONS.deathwatch.soloPassive.name);

  const sOut = getActorSquadModeSummary({ id: "stranger" }, norm);
  assert.equal(sOut.inSquad, false);
  assert.equal(sOut.mode, "none");
  assert.equal(sOut.activeAbility, null);
  assert.equal(sOut.soloPassive, null);
});

// ── 5. Full runtime workflow: settings, Cohesion, Solo↔Squad AE sync, abilities

test("end-to-end Squad Cohesion lifecycle: populate, Solo/Squad AE sync, ability activation, deduction, end & XSS safety", async () => {
  const a1 = makeMockActor({ id: "a1", name: "Сержант <Титус>", fel: 45, commandRank: "veteran", hasPlayerOwner: true, pinned: true });
  const a2 = makeMockActor({ id: "a2", name: "Брат Варел", fel: 30, commandRank: "untrained", hasPlayerOwner: true });
  const npc = makeMockActor({ id: "npc1", name: "Культист", hasPlayerOwner: false });
  // Non-managed effect on a1 must never be deleted by Squad Mode sync!
  a1.effects.push({ id: "manual_ef", name: "Благословение", flags: {} });

  const env = setupMockFoundry([a1, a2, npc]);
  try {
    registerSquadCohesion();
    assert.ok(env.registeredSettings.has(`${NS}.${SQUAD_MODE_SETTING}`), "World setting squadModeState registered");
    assert.equal(SQUAD_GM_ACTION, "squadModeAction");

    // 1. Populate party members -> adds only PCs (a1, a2), auto-picks a1 as leader
    const pop = await populatePartyMembers();
    assert.equal(pop.ok, true);
    assert.equal(pop.added, 2);
    assert.equal(pop.state.leaderId, "a1");
    // a1: Fel.b 4 + veteran (3) + deathwatch (1) = 8
    assert.equal(pop.state.maxCohesion, 8);
    assert.equal(pop.state.cohesion, 8);

    // 2. Switch a2 to Solo Mode -> a2 gets Deathwatch Solo Passive AE, a1 stays in Squad Mode
    const modeRes = await setMemberSquadMode("a2", "solo");
    assert.equal(modeRes.ok, true);
    assert.equal(a2.effects.length, 1);
    assert.equal(a2.effects[0].flags[NS].squadModeKind, "solo");
    assert.equal(a2.effects[0].flags[NS].squadModeFaction, "deathwatch");

    // 3. Activate sustained ability (oath_of_moment, cost 2) -> deducts 2 Cohesion (8 -> 6), applies AE ONLY to a1
    const actRes = await activateSquadAbility("oath_of_moment", { actor: a1 });
    assert.equal(actRes.ok, true);
    assert.equal(actRes.state.cohesion, 6);
    assert.equal(actRes.state.activeAbilityId, "oath_of_moment");
    assert.equal(actRes.state.sustainedAbilityId, "oath_of_moment");
    assert.equal(actRes.affectedCount, 1, "Only squad-mode members receive squad ability AE");
    assert.ok(a1.effects.some(e => e.id === "manual_ef"), "Non-managed AE must stay untouched");
    assert.ok(a1.effects.some(e => e.flags?.[NS]?.squadModeAbilityId === "oath_of_moment"));
    // a2 still in solo mode keeps its solo passive
    assert.equal(a2.effects.length, 1);
    assert.equal(a2.effects[0].flags[NS].squadModeKind, "solo");

    // XSS verification in posted chat card
    const lastChat = env.chatMessages.at(-1);
    assert.ok(lastChat?.content);
    assert.ok(!lastChat.content.includes("<Титус>"), "Chat HTML must escape angle brackets");

    // 4. Activate regroup (cost 1) -> clears pinned on a1, deducts 1 Cohesion (6 -> 5)
    a1.system.conditions.stunned = true;
    a1.system.conditions.stunnedRounds = 3;
    const regRes = await activateSquadAbility("regroup", { actor: a1 });
    assert.equal(regRes.ok, true);
    assert.equal(regRes.state.cohesion, 5);
    assert.equal(a1.system.conditions.stunnedRounds, 0);
    assert.equal(a1.system.conditions.stunned, false);
    assert.equal(a1.system.conditions.pinned, false, "Regroup clears pinned on squad members");

    // 5. Adjust Cohesion down to 0, verify clamping & refusal of unaffordable ability
    const drop = await adjustCohesion(-10, { reason: "Засада" });
    assert.equal(drop.next, 0);
    const failAct = await activateSquadAbility("bolter_assault");
    assert.equal(failAct.ok, false, "Cannot activate ability when Cohesion < cost");

    // 6. Recalc with resetToMax -> restores Cohesion to 8
    const rec = await recalcSquadCohesion({ resetToMax: true });
    assert.equal(rec.state.cohesion, 8);

    // 7. End ability -> strips managed ability AEs from a1, keeps manual_ef and a2's solo passive
    await endSquadAbility({ clearSustained: true });
    assert.equal(loadSquadModeState().activeAbilityId, "");
    assert.equal(loadSquadModeState().sustainedAbilityId, "");
    assert.equal(a1.effects.length, 1);
    assert.equal(a1.effects[0].id, "manual_ef");
    assert.equal(a2.effects.length, 1);
    assert.equal(a2.effects[0].flags[NS].squadModeKind, "solo");

    // 8. Change faction -> imperialGuard (leaderBonus 0 -> maxCohesion 7), updates a2's solo passive!
    const facRes = await setSquadFaction("imperialGuard");
    assert.equal(facRes.ok, true);
    assert.equal(facRes.state.maxCohesion, 7);
    assert.equal(facRes.state.cohesion, 7);
    assert.equal(a2.effects[0].flags[NS].squadModeFaction, "imperialGuard");

    // 9. Remove a2 -> strips a2's managed solo passive AE cleanly
    await removeSquadMember("a2");
    assert.equal(a2.effects.length, 0);

    // 10. Re-add a2 and set as leader
    await addSquadMember("a2");
    await setSquadLeader("a2");
    assert.equal(loadSquadModeState().leaderId, "a2");
    assert.equal(loadSquadModeState().maxCohesion, 3); // Fel.b 3 + untrained 0 + guard 0 = 3

    // Verify direct saveSquadModeState + syncActorSquadEffects exports
    const saved = await saveSquadModeState({ ...loadSquadModeState(), cohesion: 2 });
    assert.equal(saved.cohesion, 2);
    const synced = await syncActorSquadEffects(a1, saved);
    assert.equal(typeof synced.removed, "number");
  } finally {
    env.restore();
  }
});

test("non-GM player can relay own Solo/Squad mode toggle and squad ability via squadModeAction GM relay", async () => {
  const a1 = makeMockActor({ id: "p1", name: "Игрок 1", fel: 40, commandRank: "knows" });
  const a2 = makeMockActor({ id: "p2", name: "Игрок 2", fel: 35, commandRank: "untrained" });
  a1.ownership = { player1: 3 };
  a2.ownership = { player2: 3 };
  a1.isOwner = true;
  a2.isOwner = false;

  const env = setupMockFoundry([a1, a2]);
  try {
    registerSquadCohesion();
    await saveSquadModeState({
      name: "Отряд Релея",
      faction: "deathwatch",
      leaderId: "p1",
      cohesion: 5,
      maxCohesion: 5,
      members: [{ actorId: "p1", mode: "squad" }, { actorId: "p2", mode: "squad" }]
    });

    const sentFlags = [];
    const playerUser = {
      id: "player1",
      name: "Player 1",
      isGM: false,
      async setFlag(ns, key, val) {
        sentFlags.push({ ns, key, val });
      }
    };
    const gmUser = globalThis.game.users.activeGM;
    globalThis.game.user = playerUser;
    globalThis.game.users.contents = [gmUser, playerUser];

    // Own character mode toggle -> relays squadModeAction
    const rOwn = await setMemberSquadMode("p1", "solo");
    assert.equal(rOwn.ok, true);
    assert.equal(rOwn.relayed, true);
    assert.equal(sentFlags.length, 1);
    assert.equal(sentFlags[0].val.action, SQUAD_GM_ACTION);
    assert.equal(sentFlags[0].val.payload.op, "setMode");
    assert.equal(sentFlags[0].val.payload.actorId, "p1");
    assert.equal(sentFlags[0].val.payload.mode, "solo");

    // Another player's character -> refused without relaying
    const rOther = await setMemberSquadMode("p2", "solo");
    assert.equal(rOther.ok, false);
    assert.equal(sentFlags.length, 1);

    // Squad ability request by squad member -> relays squadModeAction
    const rAb = await activateSquadAbility("bolter_assault", { actor: a1 });
    assert.equal(rAb.ok, true);
    assert.equal(rAb.relayed, true);
    assert.equal(sentFlags.length, 2);
    assert.equal(sentFlags[1].val.payload.op, "activateAbility");
    assert.equal(sentFlags[1].val.payload.abilityId, "bolter_assault");
  } finally {
    env.restore();
  }
});

// ── 6. Architectural & static hygiene checks for Block 3B files ──────────────

test("Block 3B files satisfy line budget, L1 boundary, zero Cyrillic \\b/\\w, zero triple-stache, zero white bg", () => {
  const constPath = path.join(root, "module/constants/squad-mode.mjs");
  const appPath = path.join(root, "module/apps/squad-cohesion.mjs");
  const hbsPath = path.join(root, "templates/apps/squad-cohesion.hbs");
  const cssPath = path.join(root, "styles/ui/squad-cohesion.css");

  const constSrc = fs.readFileSync(constPath, "utf8");
  const appSrc = fs.readFileSync(appPath, "utf8");
  const hbsSrc = fs.readFileSync(hbsPath, "utf8");
  const cssSrc = fs.readFileSync(cssPath, "utf8");

  const appLines = appSrc.split(/\r?\n/).length;
  assert.ok(appLines <= 750, `squad-cohesion.mjs must be <= 750 lines (got ${appLines})`);

  // Strict L1: squad-mode.mjs imports ONLY from ./ inside module/constants/
  const impMatches = [...constSrc.matchAll(/from\s+["']([^"']+)["']/g)].map(m => m[1]);
  for (const spec of impMatches) {
    assert.ok(spec.startsWith("./") && !spec.startsWith("../"), `L1 violation in squad-mode.mjs: ${spec}`);
  }

  // Zero Cyrillic \b or \w regexes
  for (const [label, src] of [["squad-mode.mjs", constSrc], ["squad-cohesion.mjs", appSrc]]) {
    assert.ok(!/\\b[А-Яа-яЁё]|[А-Яа-яЁё]\\b|\\w[А-Яа-яЁё]|[А-Яа-яЁё]\\w/.test(src), `Cyrillic \\b/\\w in ${label}`);
  }

  // Zero raw triple-stache in Handlebars
  assert.ok(!hbsSrc.includes("{{{"), "Template must not use raw {{{...}}}");

  // Zero white backgrounds in CSS
  assert.ok(!/background(?:-color)?\s*:\s*(?:#fff(?:fff)?\b|white\b|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))/i.test(cssSrc));
});

test("failed squad operations preserve orders, conditions, manual effects and cohesion on all members", async t => {
  const members = ["a", "b"].map(id => makeMockActor({ id, stunned: true, pinned: true }));
  for (const actor of members) {
    actor.system.conditions.stunnedRounds = 3;
    actor.effects.push({ id: "manual", flags: {} });
  }
  const [a, b] = members;
  const env = setupMockFoundry(members);
  t.after(() => env.restore());
  t.mock.method(console, "warn", () => {});
  const order = id => activateSquadAbility(id, { actor: a, postChat: false });
  await saveSquadModeState({ leaderId: a.id, members: members.map(actor => actor.id), cohesion: 9, maxCohesion: 9 });
  assert.equal((await order("bolter_assault")).ok, true);
  const original = loadSquadModeState();
  assert.equal(original.cohesion, 6);
  for (const [target, method, refused] of [
    [b, "createEmbeddedDocuments", []],
    [b, "deleteEmbeddedDocuments", []],
    [b, "update", null],
    [game.settings, "set", original]
  ]) {
    const reject = t.mock.method(target, method, async () => refused, { times: 1 });
    const result = await order("regroup");
    reject.mock.restore();
    assert.equal(result.ok, false, method);
    assert.deepEqual(loadSquadModeState(), original);
    for (const actor of members) {
      assert.deepEqual(actor.system.conditions, { pinned: true, stunned: true, stunnedRounds: 3 });
      assert.deepEqual(actor.effects.map(e => e.flags[NS]?.squadModeAbilityId ?? e.id), ["manual", "bolter_assault"]);
    }
  }
  const [regroup, oath] = await Promise.all([order("regroup"), order("oath_of_moment")]);
  assert.ok(regroup.ok && oath.ok);
  assert.equal(loadSquadModeState().cohesion, 3);
  assert.deepEqual(await syncActorSquadEffects(a), { removed: 0, created: 0 });
  for (const actor of members) {
    assert.equal(actor.effects.length, 2);
    assert.equal(actor.system.conditions.stunnedRounds, 0);
    assert.equal(actor.system.conditions.pinned, false);
  }
});
