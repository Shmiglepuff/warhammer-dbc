import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  NUMEROLOGY_SYNERGY_SPECS,
  computeNumerologySummary,
  buildRitualData,
  resolveRitualFailure,
  buildRitualSuccessPostEffectsHtml,
  castRitual
} from "../module/apps/veil/rituals.mjs";

import {
  RITUAL_NS,
  CURSE_EFFECT_SPECS,
  CIRCLE_EFFECT_SPECS,
  EXORCISM_EFFECT_SPECS,
  lookupCurseSpec,
  lookupCircleSpec,
  lookupExorcismSpec,
  getDaemonManifestation,
  startDaemonManifestation,
  tickDaemonManifestationEndOfTurn,
  rollDaemonManifestationRounds,
  applyRitualManifestationFromDataset,
  applyRitualAversion,
  applyRitualAversionFromDataset,
  buildCurseActiveEffectData,
  recordWhatYouSow,
  getWhatYouSow,
  triggerWhatYouSowBacklash,
  applyRitualCurse,
  applyRitualCurseFromDataset,
  buildCircleActiveEffectData,
  applyRitualCircle,
  applyRitualCircleFromDataset,
  resolveRitualExorcismOpposed
} from "../module/combat/ritual-manifestation.mjs";

import {
  NAVIGATOR_POWER_GRADES,
  NAVIGATOR_POWER_LIBRARY
} from "../module/constants/navigator-powers.mjs";

import {
  normalizeNavigatorGrade,
  findNavigatorPowerSpec,
  resolveNavigatorOpposedSpec,
  evaluateNavigatorPowerEffect,
  buildNavigatorOpposedButtonHtml,
  buildNavigatorApplyEffectButtonHtml,
  buildNavigatorActionButtonsHtml
} from "../module/helpers/navigator.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeMockActor(id, name, {
  type = "character",
  wp = 45,
  per = 40,
  ag = 35,
  inf = 30,
  t = 40,
  wounds = 16,
  corruption = 10,
  possessed = false,
  form = "trueForm"
} = {}) {
  const flags = { [RITUAL_NS]: {} };
  const effects = [];
  const actor = {
    id,
    uuid: `Actor.${id}`,
    name,
    type,
    isOwner: true,
    flags,
    effects,
    items: [],
    system: {
      form,
      possessed,
      wounds: { value: wounds, max: wounds, critical: 0 },
      corruption: { value: corruption },
      fatigue: { value: 0, max: 8 },
      conditions: {},
      absorption: { toughnessBonus: Math.floor(t / 10), body: Math.floor(t / 10) },
      characteristics: {
        wp:  { total: wp,  base: wp,  bonus: Math.floor(wp / 10) },
        per: { total: per, base: per, bonus: Math.floor(per / 10) },
        ag:  { total: ag,  base: ag,  bonus: Math.floor(ag / 10) },
        int: { total: 40,  base: 40,  bonus: 4 },
        inf: { total: inf, base: inf, bonus: Math.floor(inf / 10) },
        t:   { total: t,   base: t,   bonus: Math.floor(t / 10) },
        fel: { total: 35,  base: 35,  bonus: 3 }
      },
      skills: {},
      groupSkills: {
        forbiddenLore: [{ specialty: "Daemons", rank: "trained", total: 50, char: "int" }],
        scholasticLore: [{ specialty: "Occult", rank: "trained", total: 50, char: "int" }]
      }
    },
    getFlag(scope, key) {
      return flags[scope]?.[key];
    },
    async setFlag(scope, key, val) {
      flags[scope] ||= {};
      flags[scope][key] = val === null ? null : structuredClone(val);
    },
    async unsetFlag(scope, key) {
      if (flags[scope]) delete flags[scope][key];
    },
    async update(patch) {
      for (const [k, v] of Object.entries(patch || {})) {
        const parts = k.split(".");
        let cur = actor;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ||= {};
          cur = cur[parts[i]];
        }
        const leaf = parts[parts.length - 1];
        if (leaf.startsWith("-=")) delete cur[leaf.slice(2)];
        else cur[leaf] = v;
      }
    },
    async createEmbeddedDocuments(docType, docs) {
      assert.equal(docType, "ActiveEffect");
      const created = docs.map((d, idx) => ({ ...structuredClone(d), id: `ae-${effects.length + idx + 1}` }));
      effects.push(...created);
      return created;
    },
    async deleteEmbeddedDocuments(docType, ids) {
      assert.equal(docType, "ActiveEffect");
      for (const remId of ids) {
        const i = effects.findIndex(e => e.id === remId);
        if (i >= 0) effects.splice(i, 1);
      }
    }
  };
  return actor;
}

function withFoundryStubs(rollsQueue, actorsList, fn) {
  const saved = {
    game: globalThis.game,
    canvas: globalThis.canvas,
    Roll: globalThis.Roll,
    ChatMessage: globalThis.ChatMessage,
    CONFIG: globalThis.CONFIG,
    ui: globalThis.ui
  };
  const chatMessages = [];
  const rolledFormulas = [];
  const actors = [...actorsList];
  actors.get = (id) => actors.find(a => a.id === id) || null;
  actors.filter = (cb) => Array.prototype.filter.call(actors, cb);

  globalThis.game = {
    user: { isGM: true, targets: [] },
    actors,
    combat: { started: true, id: "cmb-1", round: 3, turn: 0 },
    scenes: { current: { id: "sc-1", name: "Сцена", flags: {} } },
    settings: { get: () => "publicroll" }
  };
  globalThis.canvas = {
    scene: globalThis.game.scenes.current,
    tokens: { placeables: actors.map(a => ({ actor: a })), controlled: [] }
  };
  globalThis.CONFIG = { sounds: { dice: "dice.wav" } };
  globalThis.ui = { notifications: { warn() {}, info() {}, error() {} } };
  globalThis.ChatMessage = {
    getSpeaker: ({ actor } = {}) => ({ actor: actor?.id || "", alias: actor?.name || "Система" }),
    create: async (data) => { chatMessages.push(data); return data; }
  };
  globalThis.Roll = class FakeRoll {
    constructor(formula) {
      this.formula = formula;
      rolledFormulas.push(formula);
      this.total = rollsQueue.length ? rollsQueue.shift() : 10;
    }
    async evaluate() { return this; }
    async render() { return `<div class="dice">${this.formula}=${this.total}</div>`; }
  };

  return Promise.resolve()
    .then(() => fn({ chatMessages, rolledFormulas }))
    .finally(() => {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete globalThis[k];
        else globalThis[k] = v;
      }
    });
}

// ═════════════════════════════════════════════════════════════════════════════
// PART 1: Ritual Post-Effects, Numerology, Warp Aversion, Daemon Manifestation
// ═════════════════════════════════════════════════════════════════════════════

test("Numerology checkboxes wire exact DoomBC numeric modifiers, rows breakdown, reroll & ×1.5▲ DoS", async () => {
  assert.equal(Object.keys(NUMEROLOGY_SYNERGY_SPECS).length, 4);

  const summary = computeNumerologySummary({
    numerology: { numeric: true, geometric: true, temporal: true, geomantic: true },
    numMod: 15
  });
  assert.equal(summary.synergyMod, 20, "Temporal (+10) + Geomantic (+10) = +20");
  assert.equal(summary.manualMod, 15);
  assert.equal(summary.totalMod, 35);
  assert.equal(summary.reroll, true);
  assert.equal(summary.dosMultiplier, 1.5);
  assert.equal(summary.rows.length, 5);

  const ritualist = makeMockActor("rit1", "Колдун");
  await withFoundryStubs([90, 20, 4], [ritualist], async ({ chatMessages }) => {
    const app = {
      ritual: {
        ritualistId: "rit1",
        name: "Призыв Низшего Демона",
        type: "summon",
        skillValue: "group:forbiddenLore:0",
        testChar: "int",
        gmMod: -20,
        assistants: 0,
        assistBonus: 10,
        summon: {},
        curseFam: "close",
        curseSymp: {},
        numerology: { numeric: true, geometric: true, temporal: true, geomantic: true },
        numMod: 10,
        psyker: false,
        psykerBonus: 0,
        aversionPerFail: 5
      },
      _ritualData() { return buildRitualData(this); }
    };

    const data = buildRitualData(app);
    // Base skill 50 - 20 (gmMod) + 10 (temporal) + 10 (geomantic) + 10 (numMod) = 60
    assert.equal(data.threshold, 60);
    assert.ok(data.rows.some(r => r.label.includes("Числовая Синергия") && r.signed === "переброс"));
    assert.ok(data.rows.some(r => r.label.includes("Геометрическая Синергия") && r.signed === "×1.5 У▲"));
    assert.ok(data.rows.some(r => r.label.includes("Темпоральная Синергия") && r.val === 10));
    assert.ok(data.rows.some(r => r.label.includes("Геомантическая Синергия") && r.val === 10));

    // Cast: first roll 90 fails vs 60 → Numerical Synergy rerolls 20 → 5 DoS → Geometric ×1.5▲ = 8 DoS!
    await castRitual(app);
    assert.equal(chatMessages.length, 1);
    const html = chatMessages[0].content;
    assert.ok(html.includes("Числовая Синергия (переброс)"), "Should log Numerical Synergy reroll");
    assert.ok(html.includes("Геометрическая Синергия (×1.5▲): 5 → <b>8</b>"), "Should apply Geometric ×1.5▲ DoS");
    assert.ok(html.includes("wh-ritual-manifest-btn"), "Successful summon should emit manifestation timer button");
  });
});

test("resolveRitualFailure rolls actual Corruption (1d5/1d10) + Damage (2d10) on Warp Aversion and emits .wh-ritual-aversion-btn", async () => {
  const ritualist = makeMockActor("rit2", "Призыватель", { corruption: 12, wounds: 18 });

  // Case A: Mockery (roll 60 → 1d5 Corruption = 4)
  await withFoundryStubs([60, 4], [ritualist], async ({ rolledFormulas }) => {
    const allRolls = [];
    const html = await resolveRitualFailure(
      { type: "summon", name: "Призыв Низшего Демона", aversionPerFail: 5 },
      1, 0, allRolls, { actor: ritualist }
    );
    assert.deepEqual(rolledFormulas, ["1d100", "1d5"]);
    assert.equal(allRolls.length, 2);
    assert.ok(html.includes("Насмешка"));
    assert.ok(html.includes("+4"));
    assert.ok(html.includes("wh-ritual-aversion-btn"));
    assert.ok(html.includes('data-corruption="4"'));
    assert.ok(html.includes('data-damage="0"'));
  });

  // Case B: Smitten (roll 85 → 1d10 Corruption = 7 + 2d10 Damage = 14) + applyRitualAversion
  await withFoundryStubs([85, 7, 14], [ritualist], async ({ rolledFormulas }) => {
    const allRolls = [];
    const html = await resolveRitualFailure(
      { type: "summon", name: "Призыв Великого Зверя", aversionPerFail: 5 },
      1, 0, allRolls, { actor: ritualist }
    );
    assert.deepEqual(rolledFormulas, ["1d100", "1d10", "2d10"]);
    assert.equal(allRolls.length, 3);
    assert.ok(html.includes("Сражён"));
    assert.ok(html.includes('data-corruption="7"'));
    assert.ok(html.includes('data-damage="14"'));
    assert.ok(html.includes('data-penetration="2"'));

    let capturedDmgCall = null;
    const applied = await applyRitualAversionFromDataset(
      { actorUuid: ritualist.uuid, aversionKey: "smitten", aversionName: "Сражён", corruption: "7", damage: "14", penetration: "2" },
      {
        actor: ritualist,
        applyDamageFn: async (a, opts) => { capturedDmgCall = { actor: a, opts }; }
      }
    );
    assert.equal(applied.ok, true);
    assert.equal(ritualist.system.corruption.value, 19);
    assert.equal(capturedDmgCall.opts.rawDamage, 14);
    assert.equal(capturedDmgCall.opts.penetration, 2);
    assert.equal(capturedDmgCall.opts.ignoreShield, true);
    assert.equal(capturedDmgCall.opts.weaponProps[0].key, "warpWeapon");
  });

  // Case C: Consumed (roll 100 + 25 extra = 125 → rolls 5d10 daemon swarm)
  await withFoundryStubs([100, 27], [ritualist], async ({ rolledFormulas }) => {
    const allRolls = [];
    const html = await resolveRitualFailure(
      { type: "gate", name: "Ритуал Разлома", aversionPerFail: 20 },
      3, 0, allRolls, { actor: ritualist }
    );
    assert.deepEqual(rolledFormulas, ["1d100", "5d10"]);
    assert.ok(html.includes("Поглощён"));
    assert.ok(html.includes("27"));
  });
});

test("Daemon Manifestation timer: startDaemonManifestation & tickDaemonManifestationEndOfTurn decrement and expire cleanly", async () => {
  const daemon = makeMockActor("dm1", "Кровопускатель", { type: "daemon", wp: 45, inf: 20 });

  await withFoundryStubs([6], [daemon], async () => {
    // Roll true form duration: d10(6) + 2*4 - 2 = 12
    const rolled = await rollDaemonManifestationRounds(daemon);
    assert.equal(rolled.rounds, 12);

    const started = await startDaemonManifestation(daemon, {
      rounds: 2,
      summonerUuid: "Actor.rit1",
      ritualName: "Призыв Низшего Демона",
      round: 5
    });
    assert.equal(started.ok, true);
    assert.deepEqual(getDaemonManifestation(daemon), {
      active: true,
      roundsLeft: 2,
      maxRounds: 2,
      summonerUuid: "Actor.rit1",
      ritualName: "Призыв Низшего Демона",
      startedRound: 5
    });

    const tick1 = await tickDaemonManifestationEndOfTurn(daemon);
    assert.equal(tick1.ticked, true);
    assert.equal(tick1.expired, false);
    assert.equal(tick1.roundsLeft, 1);
    assert.equal(tick1.lines.length, 1);
    assert.equal(getDaemonManifestation(daemon).roundsLeft, 1);

    const tick2 = await tickDaemonManifestationEndOfTurn(daemon);
    assert.equal(tick2.ticked, true);
    assert.equal(tick2.expired, true);
    assert.equal(tick2.roundsLeft, 0);
    assert.ok(tick2.lines[0].includes("изгнание обратно в Варп"));
    assert.equal(getDaemonManifestation(daemon), null, "Flag must be cleared when roundsLeft hits 0");

    // Subsequent tick is a clean no-op
    const tick3 = await tickDaemonManifestationEndOfTurn(daemon);
    assert.equal(tick3.ticked, false);
    assert.deepEqual(tick3.lines, []);

    // Dataset handler starts timer on targeted daemon
    const dsRes = await applyRitualManifestationFromDataset(
      { casterUuid: "Actor.rit1", ritualName: "Призыв Глашатая", rounds: "4" },
      { targetActors: [daemon] }
    );
    assert.equal(dsRes.ok, true);
    assert.equal(getDaemonManifestation(daemon).roundsLeft, 4);
  });
});

test("Ritual Curses apply real Foundry ActiveEffect and track + trigger «Что Посеешь…» / What You Sow backlash", async () => {
  assert.equal(CURSE_EFFECT_SPECS.length, 17);
  const caster = makeMockActor("c1", "Еретик");
  const victim = makeMockActor("v1", "Жертва");

  await withFoundryStubs([], [caster, victim], async () => {
    const res = await applyRitualCurseFromDataset(
      { mode: "apply", casterUuid: caster.uuid, casterName: caster.name, ritualName: "Проклятье Кривой Руки", dos: "3" },
      { casterActor: caster, targetActors: [victim] }
    );
    assert.equal(res.ok, true);
    assert.equal(victim.effects.length, 1);
    const ae = victim.effects[0];
    assert.ok(ae.name.includes("Проклятье Кривой Руки"));
    assert.ok(ae.changes.some(c => c.key === "wda.char.ws.mod" && c.value === "-10"));
    assert.equal(ae.flags[RITUAL_NS].psyEffect.testMods[0].mod, -20);

    // Caster has What You Sow flag recorded
    const wys = getWhatYouSow(caster);
    assert.equal(wys.active, true);
    assert.equal(wys.triggered, false);
    assert.equal(wys.ritualName, "Проклятье Кривой Руки");
    assert.equal(wys.targetUuid, victim.uuid);

    // Trigger What You Sow backlash onto caster
    const back = await triggerWhatYouSowBacklash(caster, { reason: "targetResisted" });
    assert.equal(back.ok, true);
    assert.equal(caster.effects.length, 1);
    assert.ok(caster.effects[0].name.includes("Что Посеешь"));
    assert.equal(caster.effects[0].flags[RITUAL_NS].ritualCurse.isBacklash, true);
    assert.equal(getWhatYouSow(caster).triggered, true);
    assert.equal(getWhatYouSow(caster).active, false);

    // Failed curse ritual also records What You Sow & emits backlash button
    const caster2 = makeMockActor("c2", "Неумелый Колдун");
    const failHtml = await resolveRitualFailure(
      { type: "curse", name: "Проклятье Вечного Ужаса" },
      2, 0, [], { actor: caster2 }
    );
    assert.ok(failHtml.includes("wh-ritual-curse-btn"));
    assert.ok(failHtml.includes('data-mode="backlash"'));
    assert.equal(getWhatYouSow(caster2).reason, "ritualFailure");
  });
});

test("Ritual Circles apply real protective ActiveEffect with warding WP, armor/forceField & duration", async () => {
  assert.equal(CIRCLE_EFFECT_SPECS.length, 15);
  const caster = makeMockActor("c3", "Демонолог");
  const ally = makeMockActor("a3", "Союзник");

  await withFoundryStubs([], [caster, ally], async () => {
    const html = buildRitualSuccessPostEffectsHtml({
      actor: caster,
      ritualType: "circle",
      ritualName: "Круг Духовного Щита",
      deg: 3,
      threshold: 65
    });
    assert.ok(html.includes("wh-ritual-circle-btn"));
    assert.ok(html.includes('data-rounds="30"'));

    const res = await applyRitualCircleFromDataset(
      { casterUuid: caster.uuid, ritualName: "Круг Духовного Щита", dos: "3", rounds: "30" },
      { casterActor: caster, targetActors: [ally] }
    );
    assert.equal(res.ok, true);
    assert.equal(ally.effects.length, 1);
    const ae = ally.effects[0];
    assert.equal(ae.duration.rounds, 30);
    assert.ok(ae.changes.some(c => c.key === "wda.char.wp.mod" && Number(c.value) === 25));
    assert.ok(ae.changes.some(c => c.key === "wda.forceField" && c.value === "25"));
    assert.equal(ae.flags[RITUAL_NS].psyEffect.phenomenaMod, -10);
  });
});

test("Exorcism opposed test (.wh-ritual-exorcism-btn -> resolveRitualExorcismOpposed) reduces Possession & banishes Daemon", async () => {
  assert.ok(EXORCISM_EFFECT_SPECS.length >= 11);
  const exorcist = makeMockActor("ex1", "Инквизитор", { wp: 60 });
  const daemon = makeMockActor("dm2", "Чумной Демон", { type: "daemon", wp: 40 });
  const host = makeMockActor("h1", "Одержимый Аколит", { wp: 35, possessed: true });

  await withFoundryStubs([], [exorcist, daemon, host], async () => {
    const html = buildRitualSuccessPostEffectsHtml({
      actor: exorcist,
      ritualType: "exorcism",
      ritualName: "Великое Изгнание",
      deg: 4,
      threshold: 70
    });
    assert.ok(html.includes("wh-ritual-exorcism-btn"));
    assert.ok(html.includes(`data-caster-uuid="${exorcist.uuid}"`));
    assert.ok(html.includes('data-caster-deg="4"'));
    assert.ok(html.includes('data-ritual-name="Великое Изгнание"'));
    assert.ok(html.includes('data-mod="-30"'));

    // Set active manifestation + possession duel on daemon
    await startDaemonManifestation(daemon, { rounds: 5, ritualName: "Призыв" });
    await daemon.setFlag(RITUAL_NS, "possessionDuel", { status: "host", daemonWins: 5, targetUuid: host.uuid });

    // Daemon rolls 80 vs WP 40-30=10 → fails heavily → Exorcist wins by wide margin → banishes daemon & breaks possession!
    const res = await resolveRitualExorcismOpposed(
      { casterUuid: exorcist.uuid, casterDeg: "4", casterThreshold: "70", ritualName: "Великое Изгнание", mod: "-30" },
      { targetActors: [daemon, host], rollFn: async () => 80 }
    );
    assert.equal(res.ok, true);
    assert.equal(res.results.length, 2);

    const dRes = res.results[0];
    assert.equal(dRes.casterWins, true);
    assert.equal(dRes.banished, true);
    assert.equal(dRes.possessionCleared, true);
    assert.equal(getDaemonManifestation(daemon), null);

    const hRes = res.results[1];
    assert.equal(hRes.casterWins, true);
    assert.equal(hRes.possessionCleared, true);
    assert.equal(host.system.possessed, false);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// PART 2: 25 Navigator Powers Resistance Buttons & 3-Grade Structured Effects
// ═════════════════════════════════════════════════════════════════════════════

test("ALL 25 Navigator Powers have structured 3-grade effects and ALL 9 opposed powers have structured opposed specs", () => {
  assert.equal(NAVIGATOR_POWER_LIBRARY.length, 25);
  assert.deepEqual(Object.keys(NAVIGATOR_POWER_GRADES), ["novice", "adept", "master"]);

  const opposedPowers = NAVIGATOR_POWER_LIBRARY.filter(p => p.system.opposed && typeof p.system.opposed === "object");
  assert.equal(opposedPowers.length, 9, `Expected 9 structured opposed/resistance powers, got ${opposedPowers.length}`);

  for (const oppPower of opposedPowers) {
    const opp = oppPower.system.opposed;
    assert.ok(["wp", "per", "t", "ag", "int", "s"].includes(opp.char), `${oppPower.name}: valid opposed.char`);
    assert.equal(typeof opp.skill, "string");
    assert.equal(typeof opp.mod, "number");
    assert.ok(typeof opp.label === "string" && opp.label.length > 0, `${oppPower.name}: non-empty opposed.label`);
    assert.equal(typeof opp.safe, "boolean");
    assert.deepEqual(oppPower.system.opposedSpec, opp, `${oppPower.name}: opposedSpec mirrors opposed`);
  }

  for (const p of NAVIGATOR_POWER_LIBRARY) {
    assert.ok(p.system.effects && typeof p.system.effects === "object", `${p.name}: missing system.effects`);
    assert.ok(p.system.effects.grades, `${p.name}: missing grades`);
    for (const g of ["novice", "adept", "master"]) {
      const ev = evaluateNavigatorPowerEffect(p, { grade: g, dos: 3, wpBonus: 5, perBonus: 6, agBonus: 4 });
      assert.equal(ev.grade, g);
      assert.ok(ev.targetScope === "self" || ev.targetScope === "allies" || ev.targetScope === "enemies");
      assert.ok(ev.summaryChips.length > 0, `${p.name} (${g}): should produce at least 1 summary chip`);
      assert.ok(
        ev.changes.length > 0 || ev.effects.testMods.length > 0 || ev.conditions.length > 0 || ev.damage,
        `${p.name} (${g}): must have mechanical effects`
      );
    }
  }
});

test("evaluateNavigatorPowerEffect resolves W.b / P.b / A.b / DoS formulas & scales Novice → Adept → Master", () => {
  const navActor = makeMockActor("nav1", "Кассия Орселлио", { wp: 55, per: 60, ag: 40 });

  // The Lidless Stare: Novice 1d10+5, Adept 1d10+8 (dos 3), Master 2d10+5 + Fear 2
  const stare = findNavigatorPowerSpec("The Lidless Stare");
  assert.ok(stare);
  const sNov = evaluateNavigatorPowerEffect(stare, { grade: "novice", dos: 3, actor: navActor });
  const sAdp = evaluateNavigatorPowerEffect(stare, { grade: "adept",  dos: 3, actor: navActor });
  const sMst = evaluateNavigatorPowerEffect(stare, { grade: "master", dos: 3, actor: navActor });
  assert.equal(sNov.damage, "1d10+5");
  assert.equal(sAdp.damage, "1d10+8");
  assert.equal(sMst.damage, "2d10+5");
  assert.equal(sNov.fearRating, 0);
  assert.equal(sAdp.fearRating, 1);
  assert.equal(sMst.fearRating, 2);
  assert.equal(sNov.opposed.char, "wp");

  // Tides of Time and Space: A.b = 4 → Novice init +4, Adept +6, Master +8 & +2 reactions
  const tides = findNavigatorPowerSpec("Волны времени и пространства");
  assert.ok(tides);
  assert.equal(evaluateNavigatorPowerEffect(tides, { grade: "novice", actor: navActor }).effects.initMod, 4);
  assert.equal(evaluateNavigatorPowerEffect(tides, { grade: "adept",  actor: navActor }).effects.initMod, 6);
  const tMst = evaluateNavigatorPowerEffect(tides, { grade: "Мастер", actor: navActor });
  assert.equal(tMst.effects.initMod, 8);
  assert.equal(tMst.effects.extraReactions, 2);
  assert.ok(tMst.changes.some(c => c.key === "wda.init" && c.value === "8"));
  assert.ok(tMst.changes.some(c => c.key === "wda.reactions" && c.value === "2"));

  // Eye of Oblivion: P.b = 6, duration = 1 + DoS
  const obl = findNavigatorPowerSpec("Eye of Oblivion");
  const oMst = evaluateNavigatorPowerEffect(obl, { grade: 3, dos: 4, actor: navActor });
  assert.equal(oMst.damage, "+12");
  assert.equal(oMst.penetration, 4);
  assert.equal(oMst.durationRounds, 5);

  // Backwards-compat: old world item where system.opposed was coerced to boolean true still resolves full spec!
  const legacyItem = { name: "Evil Eye / Дурной глаз", system: { opposed: true } };
  const opp = resolveNavigatorOpposedSpec(legacyItem);
  assert.equal(opp.char, "wp");
  assert.ok(opp.label.includes("W−20"));
  assert.equal(normalizeNavigatorGrade("Адепт"), "adept");
});

test("Navigator chat button builders escape XSS payloads and produce valid .wh-psy-oppose-btn / .wh-nav-apply-btn markup", () => {
  const xssPower = {
    name: 'The Lidless Stare / <img src=x onerror="alert(1)">',
    system: {
      opposed: { char: "wp", skill: "", mod: 0, label: 'W+0 "quote" <script>', safe: false }
    }
  };
  const oppHtml = buildNavigatorOpposedButtonHtml(xssPower, {
    casterUuid: 'Actor.1" onclick="evil()',
    casterDeg: 3,
    casterThreshold: 55,
    grade: "adept",
    targetUuid: "Actor.2"
  });
  assert.ok(oppHtml.includes("wh-psy-oppose-btn"));
  assert.ok(oppHtml.includes("wh-nav-oppose-btn"));
  assert.ok(oppHtml.includes('data-is-psy="0"'));
  assert.ok(!oppHtml.includes("<script>"), "Must escape script tags");
  assert.ok(!oppHtml.includes('onclick="evil'), "Must escape attribute breakout");

  const stare = findNavigatorPowerSpec("The Lidless Stare");
  const fullHtml = buildNavigatorActionButtonsHtml(stare, {
    grade: "master",
    dos: 3,
    wpBonus: 5,
    casterUuid: "Actor.nav1",
    casterDeg: 3,
    casterThreshold: 60,
    targetUuids: ["Actor.enemy1"]
  });
  assert.ok(fullHtml.includes("wh-nav-actions"));
  assert.ok(fullHtml.includes("wh-psy-oppose-btn"));
  assert.ok(fullHtml.includes("wh-nav-apply-btn"));
  assert.ok(fullHtml.includes("data-nav-payload="));

  // Non-opposed power omits oppose button but keeps apply button
  const foresight = findNavigatorPowerSpec("Foreshadowing");
  assert.equal(buildNavigatorOpposedButtonHtml(foresight, { casterUuid: "Actor.nav1" }), "");
  const fBtn = buildNavigatorApplyEffectButtonHtml(foresight, null, { grade: "adept", casterUuid: "Actor.nav1" });
  assert.ok(fBtn.includes("wh-nav-apply-btn"));
  assert.ok(fBtn.includes('data-nav-scope="self"'));
});

test("Wave 5C strict file line caps & layer boundaries hold", () => {
  const ritualsLines = fs.readFileSync(path.join(ROOT, "module/apps/veil/rituals.mjs"), "utf8").split(/\r?\n/).length;
  const manifestLines = fs.readFileSync(path.join(ROOT, "module/combat/ritual-manifestation.mjs"), "utf8").split(/\r?\n/).length;
  const navHelperSrc = fs.readFileSync(path.join(ROOT, "module/helpers/navigator.mjs"), "utf8");
  const manifestSrc = fs.readFileSync(path.join(ROOT, "module/combat/ritual-manifestation.mjs"), "utf8");

  assert.ok(ritualsLines <= 950, `rituals.mjs too large: ${ritualsLines} L (max 950)`);
  assert.ok(manifestLines <= 600, `ritual-manifestation.mjs too large: ${manifestLines} L (max 600)`);
  assert.ok(!/from\s+["'][^"']*(?:combat|sheets|apps)\//.test(navHelperSrc), "helpers/navigator.mjs must not import combat/sheets/apps");
  assert.ok(!/from\s+["'][^"']*(?:sheets|apps)\//.test(manifestSrc), "combat/ritual-manifestation.mjs must not import sheets/apps");

  // No Cyrillic \b or \w in any touched file
  for (const rel of [
    "module/apps/veil/rituals.mjs",
    "module/combat/ritual-manifestation.mjs",
    "module/constants/navigator-powers.mjs",
    "module/helpers/navigator.mjs"
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.ok(!/[а-яёА-ЯЁ]\\[bw]|\\[bw][а-яёА-ЯЁ]/.test(src), `Cyrillic \\b/\\w regex found in ${rel}`);
  }
});
