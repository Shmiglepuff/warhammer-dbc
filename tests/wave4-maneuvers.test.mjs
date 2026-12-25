import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CONDITIONS_DEF } from "../module/constants/conditions.mjs";
import { MELEE_TECHNIQUES } from "../module/constants/combat.mjs";
import { ACTOR_MODELS } from "../module/data/models.mjs";
import { buildActiveConditions } from "../module/sheets/helpers/conditions.mjs";
import {
  MANEUVER_OPPOSE_META,
  normalizeManeuverKey,
  buildManeuverOpposeButton,
  resolveManeuverOpposed,
  consumeFeintBlock,
  hasFeintBlock,
  activateOverwatch,
  clearOverwatch,
  isOverwatchActive,
  getOverwatchState
} from "../module/combat/maneuver-opposed.mjs";
import {
  EXTRA_COMBAT_TECHNIQUES,
  detectManeuverKey,
  findEquippedHandShield,
  buildManeuverCardHtml,
  executeContestManeuver,
  executeOverwatch,
  executeShieldBash
} from "../module/combat/techniques.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function applyDot(target, patch) {
  for (const [k, v] of Object.entries(patch || {})) {
    const parts = k.split(".");
    let cur = target;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    const last = parts[parts.length - 1];
    if (last.startsWith("-=")) delete cur[last.slice(2)];
    else cur[last] = v;
  }
}

function makeWeapon(id, name, sys = {}, flags = {}) {
  const w = {
    id,
    _id: id,
    name,
    type: "weapon",
    system: {
      equipped: true,
      weaponClass: "melee",
      weaponType: "primitive",
      damage: "1d10+2",
      damageType: "rending",
      penetration: 0,
      quality: "common",
      special: "",
      grips: "1р",
      ...sys
    },
    flags: { "warhammer-dbc": { ...flags } },
    _updates: [],
    getFlag(ns, key) {
      return this.flags?.[ns]?.[key];
    },
    async setFlag(ns, key, val) {
      this.flags[ns] ||= {};
      this.flags[ns][key] = val;
    },
    async update(patch) {
      this._updates.push(patch);
      applyDot(this, patch);
      return this;
    }
  };
  return w;
}

function makeTrait(name, rating = 0) {
  return {
    id: `tr-${name}`,
    type: "trait",
    name,
    system: { rating, hasRating: rating !== 0, effects: {} }
  };
}

function makeActor({
  id = "act-1",
  name = "Боец",
  chars = {},
  skills = {},
  conditions = {},
  items = [],
  flags = {},
  system = {}
} = {}) {
  const baseChars = {};
  for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]) {
    const tot = chars[k] ?? 40;
    baseChars[k] = { base: tot, total: tot, bonus: Math.floor(tot / 10), supernatural: 0 };
  }
  const actor = {
    id,
    uuid: `Actor.${id}`,
    name,
    type: "character",
    isOwner: true,
    items,
    flags: { "warhammer-dbc": { ...flags } },
    _updates: [],
    system: {
      meleeStance: "standard",
      characteristics: baseChars,
      skills: {
        athletics: { rank: "untrained", total: baseChars.s.total - 20 },
        acrobatics: { rank: "untrained", total: baseChars.ag.total - 20 },
        dodge: { rank: "knows", total: baseChars.ag.total },
        parry: { rank: "knows", total: baseChars.ws.total },
        ...skills
      },
      fatigue: { value: 0, max: 8 },
      wounds: { value: 15, max: 15, critical: 0 },
      conditions: {
        prone: false,
        stunned: false,
        stunnedRounds: 0,
        grappled: false,
        crippling: false,
        cripplingRating: 0,
        ...conditions
      },
      ...system
    },
    getFlag(ns, key) {
      return this.flags?.[ns]?.[key];
    },
    async setFlag(ns, key, val) {
      this.flags[ns] ||= {};
      this.flags[ns][key] = structuredClone(val);
    },
    async unsetFlag(ns, key) {
      if (this.flags?.[ns]) delete this.flags[ns][key];
    },
    async update(patch) {
      this._updates.push(patch);
      applyDot(this, patch);
      return this;
    }
  };
  return actor;
}

// ── 1. CONDITIONS_DEF (grappled & crippling) + Schema Compatibility ──────────

test("CONDITIONS_DEF defines grappled and crippling with proper metadata, SVG icons, and DataModel schema compatibility", () => {
  assert.ok(CONDITIONS_DEF.grappled, "CONDITIONS_DEF must define grappled");
  assert.equal(CONDITIONS_DEF.grappled.label, "В Захвате");
  assert.equal(CONDITIONS_DEF.grappled.color, "#d99b43");
  assert.equal(CONDITIONS_DEF.grappled.hasLevel, false);
  assert.equal(CONDITIONS_DEF.grappled.levelField, null);
  assert.equal(CONDITIONS_DEF.grappled.css, "cond-grappled");
  assert.match(CONDITIONS_DEF.grappled.hint, /Борьб|захват/i);
  assert.ok(CONDITIONS_DEF.grappled.svg.includes("<svg") && CONDITIONS_DEF.grappled.svg.includes("#d99b43"));

  assert.ok(CONDITIONS_DEF.crippling, "CONDITIONS_DEF must define crippling");
  assert.equal(CONDITIONS_DEF.crippling.label, "Увечье");
  assert.equal(CONDITIONS_DEF.crippling.color, "#d9534f");
  assert.equal(CONDITIONS_DEF.crippling.hasLevel, true);
  assert.equal(CONDITIONS_DEF.crippling.levelField, "cripplingRating");
  assert.equal(CONDITIONS_DEF.crippling.css, "cond-crippling");
  assert.match(CONDITIONS_DEF.crippling.hint, /Crippling X|2 ОД/);
  assert.ok(CONDITIONS_DEF.crippling.svg.includes("<svg") && CONDITIONS_DEF.crippling.svg.includes("#d9534f"));

  // Character DataModel preserves grappled and cripplingRating cleanly (full & partial updates)
  const cleanedFull = ACTOR_MODELS.character.cleanData({
    conditions: { grappled: true, crippling: true, cripplingRating: 4 }
  });
  assert.equal(cleanedFull.conditions.grappled, true);
  assert.equal(cleanedFull.conditions.crippling, true);
  assert.equal(cleanedFull.conditions.cripplingRating, 4);

  const cleanedPartial = ACTOR_MODELS.character.cleanData(
    { conditions: { grappled: true, cripplingRating: 3 } },
    { partial: true }
  );
  assert.equal(cleanedPartial.conditions.grappled, true);
  assert.equal(cleanedPartial.conditions.cripplingRating, 3);

  // buildActiveConditions surfaces both conditions with level for crippling
  const active = buildActiveConditions({
    conditions: { grappled: true, crippling: true, cripplingRating: 5 }
  });
  const gr = active.find(c => c.key === "grappled");
  const cr = active.find(c => c.key === "crippling");
  assert.ok(gr && gr.label === "В Захвате");
  assert.ok(cr && cr.label === "Увечье" && cr.level === 5);
});

// ── 2. techniques.mjs cards & interactive .wh-maneuver-oppose-btn ────────────

test("executeContestManeuver renders .wh-maneuver-oppose-btn for Grapple, Knockdown, Disarm, Feint, and Press on hit", async () => {
  const sword = makeWeapon("wpn-1", "Цепной меч", { weaponClass: "melee", grips: "1р" });
  const attacker = makeActor({
    id: "atk1",
    name: "Астартес",
    chars: { ws: 55, s: 50 },
    skills: { athletics: { rank: "trained", total: 60 } },
    items: [sword]
  });

  const checks = [
    ["grapple", MELEE_TECHNIQUES.grapple],
    ["knockdown", MELEE_TECHNIQUES.knockdown],
    ["disarm", MELEE_TECHNIQUES.disarm],
    ["feint", MELEE_TECHNIQUES.feint],
    ["press", MELEE_TECHNIQUES.press]
  ];

  for (const [expectedKey, techDef] of checks) {
    assert.equal(detectManeuverKey(techDef), expectedKey);
    const res = await executeContestManeuver(attacker, techDef, {
      weapon: sword,
      forcedRoll: 15,
      targetUuid: "Actor.def1",
      silent: true
    });
    assert.equal(res.ok, true);
    assert.equal(res.hit, true);
    assert.equal(res.maneuverKey, expectedKey);
    assert.ok(res.chatHtml.includes('class="wh-maneuver-oppose-btn"'), `${expectedKey} card must include .wh-maneuver-oppose-btn`);
    assert.ok(res.chatHtml.includes(`data-maneuver="${expectedKey}"`));
    assert.ok(res.chatHtml.includes('data-attacker-uuid="Actor.atk1"'));
    assert.ok(res.chatHtml.includes(`data-attacker-deg="${res.deg}"`));
    assert.ok(res.chatHtml.includes('data-attacker-roll="15"'));
    assert.ok(res.chatHtml.includes('data-target-uuid="Actor.def1"'));
    assert.ok(res.chatHtml.includes('data-weapon-id="wpn-1"'));

    // Miss must NOT emit oppose button
    const miss = await executeContestManeuver(attacker, techDef, {
      weapon: sword,
      forcedRoll: 96,
      targetUuid: "Actor.def1",
      silent: true
    });
    assert.equal(miss.hit, false);
    assert.ok(!miss.chatHtml.includes("wh-maneuver-oppose-btn"), `${expectedKey} miss must not emit oppose button`);
  }
});

// ── 3. Shield Bash & Overwatch techniques ────────────────────────────────────

test("executeShieldBash enforces equipped hand shield, calculates damage, and emits .wh-maneuver-oppose-btn", async () => {
  const noShieldActor = makeActor({ id: "ns1", name: "Боец без щита", items: [makeWeapon("sw1", "Меч")] });
  const failRes = await executeShieldBash(noShieldActor, { forcedRoll: 10, silent: true });
  assert.equal(failRes.ok, false);
  assert.equal(failRes.reason, "no-hand-shield");

  const unequippedShield = makeWeapon("sh0", "Штурмовой щит", { equipped: false, shieldAP: 6, shieldZones: "Т+Р1" });
  const unequippedActor = makeActor({ id: "ns2", items: [unequippedShield] });
  assert.equal(findEquippedHandShield(unequippedActor), null);
  assert.equal((await executeShieldBash(unequippedActor, { silent: true })).reason, "no-hand-shield");

  const stormShield = makeWeapon("sh1", "Штурмовой щит", { equipped: true, shieldAP: 6, shieldZones: "Т+Р1", damage: "1d5" });
  const knight = makeActor({ id: "kn1", name: "Брат-Рыцарь", chars: { ws: 55, s: 50 }, items: [stormShield] });
  assert.equal(findEquippedHandShield(knight)?.id, "sh1");

  const bash = await executeShieldBash(knight, {
    charKey: "ws",
    forcedRoll: 15,
    forcedDamageRoll: 4,
    targetUuid: "Actor.orc1",
    silent: true
  });
  assert.equal(bash.ok, true);
  assert.equal(bash.hit, true);
  assert.equal(bash.maneuverKey, "shieldBash");
  assert.equal(bash.damage.roll, 4);
  assert.equal(bash.damage.sb, 5);
  assert.equal(bash.damage.total, 9);
  assert.ok(bash.chatHtml.includes('class="wh-maneuver-oppose-btn"'));
  assert.ok(bash.chatHtml.includes('data-maneuver="shieldBash"'));
  assert.ok(bash.chatHtml.includes('data-weapon-id="sh1"'));
  assert.ok(bash.chatHtml.includes('data-target-uuid="Actor.orc1"'));
  assert.equal(EXTRA_COMBAT_TECHNIQUES.shieldBash.requiresShield, true);
});

test("Overwatch lifecycle: executeOverwatch, activateOverwatch, isOverwatchActive, getOverwatchState, clearOverwatch", async () => {
  const meleeOnly = makeActor({ id: "m1", items: [makeWeapon("w1", "Топор", { weaponClass: "melee" })] });
  const noRanged = await executeOverwatch(meleeOnly, { silent: true });
  assert.equal(noRanged.ok, false);
  assert.equal(noRanged.reason, "no-ranged-weapon");

  const bolter = makeWeapon("b1", "Болтер Годвин", { weaponClass: "basic", rof: { single: true, semi: 3, full: 0 } });
  const marine = makeActor({ id: "m2", name: "Тактический десантник", items: [bolter] });
  assert.equal(isOverwatchActive(marine), false);
  assert.equal(getOverwatchState(marine), null);

  const armed = await executeOverwatch(marine, { mode: "semi", coneAngle: 60, round: 3, silent: true });
  assert.equal(armed.ok, true);
  assert.equal(isOverwatchActive(marine), true);
  assert.deepEqual(marine.getFlag("warhammer-dbc", "overwatch"), {
    active: true,
    weaponId: "b1",
    weaponName: "Болтер Годвин",
    mode: "semi",
    coneAngle: 60,
    round: 3
  });
  assert.equal(getOverwatchState(marine)?.weaponId, "b1");
  assert.ok(armed.chatHtml.includes("Дозор (Overwatch)"));
  assert.ok(armed.chatHtml.includes("Болтер Годвин"));

  // Direct activateOverwatch with explicit weaponId
  const direct = await activateOverwatch(meleeOnly, { weaponId: "heavy-stubber", mode: "full", round: 4, silent: true });
  assert.equal(direct.ok, true);
  assert.equal(isOverwatchActive(meleeOnly), true);
  assert.equal(meleeOnly.getFlag("warhammer-dbc", "overwatch").weaponId, "heavy-stubber");

  // Clear Overwatch
  const cleared = await clearOverwatch(marine);
  assert.equal(cleared.ok, true);
  assert.equal(cleared.cleared, true);
  assert.equal(isOverwatchActive(marine), false);
  assert.equal(getOverwatchState(marine), null);
});

// ── 4. Opposed Resolution: Grapple ───────────────────────────────────────────

test("resolveManeuverOpposed(grapple): picks best stat, respects Sturdy +20, sets grappled/flags on attacker win, escapes on defender win", async () => {
  const attacker = makeActor({ id: "g-atk", name: "Борцуха", chars: { ws: 50, s: 50 } });
  const defender = makeActor({
    id: "g-def",
    name: "Огрин",
    chars: { ws: 35, s: 45, ag: 30 },
    skills: { athletics: { rank: "trained", total: 55 }, acrobatics: { rank: "untrained", total: 10 } },
    items: [makeTrait("Sturdy / Устойчивый")]
  });

  // Defender best stat is Athletics (55) + Sturdy (+20) = 75
  // Roll 65 -> success with 2 DoS (floor((75-65)/10)+1 = 2); attacker has 3 DoS -> attacker wins!
  const win = await resolveManeuverOpposed(
    { maneuver: "grapple", attackerUuid: attacker.uuid, attackerDeg: "3", attackerRoll: "18" },
    { attackerActor: attacker, defenderActor: defender, forcedRoll: 65, silent: true }
  );
  assert.equal(win.ok, true);
  assert.equal(win.statKey, "athletics");
  assert.equal(win.sturdyBonus, 20);
  assert.equal(win.threshold, 75);
  assert.equal(win.attackerWins, true);
  assert.equal(defender.system.conditions.grappled, true);
  assert.equal(defender.getFlag("warhammer-dbc", "grappledBy"), attacker.uuid);
  assert.equal(attacker.getFlag("warhammer-dbc", "grappledTarget"), defender.uuid);

  // Explicit opposeMode = acrobatics; defender rolls low -> beats attacker (1 DoS) and escapes cleanly!
  const defender2 = makeActor({
    id: "g-def2",
    name: "Ассасин",
    chars: { ws: 40, s: 35, ag: 60 },
    skills: { athletics: { rank: "untrained", total: 15 }, acrobatics: { rank: "veteran", total: 80 } }
  });
  const escRes = await resolveManeuverOpposed(
    { maneuver: "grapple", attackerUuid: attacker.uuid, attackerDeg: "2", attackerRoll: "32" },
    { attackerActor: attacker, defenderActor: defender2, forcedRoll: 20, silent: true }
  );
  assert.equal(escRes.statKey, "acrobatics");
  assert.equal(escRes.attackerWins, false);
  assert.equal(escRes.effects.escaped, true);
  assert.equal(defender2.system.conditions.grappled, false);
  assert.equal(defender2.getFlag("warhammer-dbc", "grappledBy"), undefined);

  // Tie (attackerDeg === defenderDeg) favors attacker
  const tieRes = await resolveManeuverOpposed(
    { maneuver: "grapple", attackerUuid: attacker.uuid, attackerDeg: "2", attackerRoll: "30" },
    { attackerActor: attacker, defenderActor: defender2, opposeMode: "ws", forcedRoll: 30, silent: true }
  );
  assert.equal(tieRes.defenderDeg, 2);
  assert.equal(tieRes.attackerWins, true);
  assert.equal(defender2.system.conditions.grappled, true);
});

// ── 5. Opposed Resolution: Knockdown ─────────────────────────────────────────

test("resolveManeuverOpposed(knockdown): uses S/Ag + Sturdy (+30), sets prone, notes +1 Fatigue on 2+ DoS delta", async () => {
  const attacker = makeActor({ id: "k-atk", name: "Штурмовик" });
  const sturdyDef = makeActor({
    id: "k-def",
    name: "Терминатор",
    chars: { s: 45, ag: 30 },
    items: [makeTrait("Sturdy")]
  });

  // Threshold: S(45) + Sturdy(+30) = 75. Roll 15 -> 7 DoS vs attacker 2 DoS -> defender wins!
  const resist = await resolveManeuverOpposed(
    { maneuver: "knockdown", attackerUuid: attacker.uuid, attackerDeg: "2", attackerRoll: "25" },
    { attackerActor: attacker, defenderActor: sturdyDef, forcedRoll: 15, silent: true }
  );
  assert.equal(resist.sturdyBonus, 30);
  assert.equal(resist.threshold, 75);
  assert.equal(resist.attackerWins, false);
  assert.equal(sturdyDef.system.conditions.prone, false);

  // Normal defender fails (Ag 40, roll 55 -> 2 DoF). Attacker 2 DoS -> delta = 4 (>=2) -> prone + extraFatigue note!
  const normalDef = makeActor({ id: "k-def2", name: "Культист", chars: { s: 30, ag: 40 } });
  const hitBig = await resolveManeuverOpposed(
    { maneuver: "knockdown", attackerUuid: attacker.uuid, attackerDeg: "2", attackerRoll: "20" },
    { attackerActor: attacker, defenderActor: normalDef, forcedRoll: 55, silent: true }
  );
  assert.equal(hitBig.statKey, "ag");
  assert.equal(hitBig.attackerWins, true);
  assert.equal(normalDef.system.conditions.prone, true);
  assert.equal(hitBig.effects.extraFatigue, true);
  assert.ok(hitBig.notes.some(n => /\+1 Усталости/.test(n)));
});

// ── 6. Opposed Resolution: Disarm ────────────────────────────────────────────

test("resolveManeuverOpposed(disarm): unequips primary weapon, honors magnetic lock, and notes Two-Handed & snatch", async () => {
  const attacker = makeActor({ id: "d-atk", name: "Дуэлянт" });

  // Normal weapon disarmed with 3+ DoS delta -> unequipped + canSnatch
  const saber = makeWeapon("w-saber", "Сабля", { equipped: true, grips: "1р" });
  const def1 = makeActor({ id: "d-def1", name: "Корсар", chars: { ws: 40 }, items: [saber] });
  const res1 = await resolveManeuverOpposed(
    { maneuver: "disarm", attackerUuid: attacker.uuid, attackerDeg: "4", attackerRoll: "10" },
    { attackerActor: attacker, defenderActor: def1, forcedRoll: 35, silent: true }
  );
  assert.equal(res1.attackerWins, true);
  assert.equal(res1.dosDelta, 3);
  assert.equal(res1.effects.disarmed, true);
  assert.equal(res1.effects.canSnatch, true);
  assert.equal(saber.system.equipped, false);
  assert.deepEqual(saber._updates[0], { "system.equipped": false });

  // Magnetic lock prevents disarm even when attacker wins
  const lockedBlade = makeWeapon("w-mag", "Силовой меч", { equipped: true, special: "Магнитный замок; Хват 1р" });
  const def2 = makeActor({ id: "d-def2", name: "Десантник", chars: { ws: 35 }, items: [lockedBlade] });
  const res2 = await resolveManeuverOpposed(
    { maneuver: "disarm", attackerUuid: attacker.uuid, attackerDeg: "3", attackerRoll: "12" },
    { attackerActor: attacker, defenderActor: def2, forcedRoll: 70, silent: true }
  );
  assert.equal(res2.attackerWins, true);
  assert.equal(res2.effects.magneticLocked, true);
  assert.equal(res2.effects.disarmed, false);
  assert.equal(lockedBlade.system.equipped, true);

  // Two-Handed weapon emits note and unequips when attacker wins
  const eviscerator = makeWeapon("w-2h", "Эвисцератор", { equipped: true, grips: "2р" });
  const def3 = makeActor({ id: "d-def3", name: "Фанатик", chars: { ws: 35 }, items: [eviscerator] });
  const res3 = await resolveManeuverOpposed(
    { maneuver: "disarm", attackerUuid: attacker.uuid, attackerDeg: "2", attackerRoll: "20" },
    { attackerActor: attacker, defenderActor: def3, forcedRoll: 50, silent: true }
  );
  assert.equal(res3.effects.isTwoHanded, true);
  assert.equal(res3.effects.disarmed, true);
  assert.equal(eviscerator.system.equipped, false);
  assert.ok(res3.notes.some(n => /Двуручное/.test(n)));
});

// ── 7. Opposed Resolution: Feint + consumeFeintBlock ─────────────────────────

test("resolveManeuverOpposed(feint) & consumeFeintBlock: blocks exact attacker once, ignores other attackers, and expires", async () => {
  const attackerA = makeActor({ id: "f-atk-a", name: "Клинок Альфа" });
  const attackerB = makeActor({ id: "f-atk-b", name: "Клинок Бета" });
  const defender = makeActor({ id: "f-def", name: "Страж", chars: { ws: 40 } });

  const feintWin = await resolveManeuverOpposed(
    { maneuver: "feint", attackerUuid: attackerA.uuid, attackerDeg: "3", attackerRoll: "15" },
    { attackerActor: attackerA, defenderActor: defender, forcedRoll: 35, round: 2, silent: true }
  );
  assert.equal(feintWin.attackerWins, true);
  const flag = defender.getFlag("warhammer-dbc", "feintedAgainst");
  assert.equal(flag.attackerUuid, attackerA.uuid);
  assert.equal(flag.round, 2);
  assert.equal(flag.expiresRound, 3);

  assert.equal(hasFeintBlock(defender, attackerA, { round: 2 }), true);
  assert.equal(hasFeintBlock(defender, attackerB, { round: 2 }), false);

  // Other attacker does NOT trigger or consume the feint
  const otherCheck = await consumeFeintBlock(defender, attackerB, { round: 2 });
  assert.equal(otherCheck.blocked, false);
  assert.equal(otherCheck.otherAttacker, true);
  assert.ok(defender.getFlag("warhammer-dbc", "feintedAgainst"), "Flag must remain intact for attackerA");

  // Exact attacker triggers and consumes the feint
  const consumed = await consumeFeintBlock(defender, attackerA, { round: 3 });
  assert.equal(consumed.blocked, true);
  assert.equal(consumed.consumed, true);
  assert.equal(defender.getFlag("warhammer-dbc", "feintedAgainst"), undefined);

  // Second consumption returns false
  const second = await consumeFeintBlock(defender, attackerA, { round: 3 });
  assert.equal(second.blocked, false);

  // Expired feint cleans itself up and does not block
  await defender.setFlag("warhammer-dbc", "feintedAgainst", {
    attackerUuid: attackerA.uuid,
    round: 1,
    expiresRound: 2
  });
  const expired = await consumeFeintBlock(defender, attackerA, { round: 4 });
  assert.equal(expired.blocked, false);
  assert.equal(expired.expired, true);
  assert.equal(defender.getFlag("warhammer-dbc", "feintedAgainst"), undefined);
});

// ── 8. Opposed Resolution: Press & Shield Bash ───────────────────────────────

test("resolveManeuverOpposed(press): computes 1 + extraDoS push distance and grants pressedBonus +10", async () => {
  const attacker = makeActor({ id: "p-atk", name: "Берсерк" });
  const defender = makeActor({ id: "p-def", name: "Гвардеец", chars: { ws: 35, s: 45 } });

  // Defender best stat is S(45), roll 40 -> 1 DoS; attacker has 3 DoS -> dosDelta = 2 -> pushDistance = 3 m
  const res = await resolveManeuverOpposed(
    { maneuver: "press", attackerUuid: attacker.uuid, attackerDeg: "3", attackerRoll: "18" },
    { attackerActor: attacker, defenderActor: defender, forcedRoll: 40, round: 5, silent: true }
  );
  assert.equal(res.statKey, "s");
  assert.equal(res.attackerWins, true);
  assert.equal(res.dosDelta, 2);
  assert.equal(res.effects.pushDistance, 3);
  const bonus = attacker.getFlag("warhammer-dbc", "pressedBonus");
  assert.equal(bonus.active, true);
  assert.equal(bonus.bonus, 10);
  assert.equal(bonus.pushDistance, 3);
  assert.ok(res.chatHtml.includes("3 м"));
});

test("resolveManeuverOpposed(shieldBash): sets prone on win, adds stunned(1) on 3+ DoS delta, respects Sturdy", async () => {
  const attacker = makeActor({ id: "sb-atk", name: "Крестоносец" });
  const defender1 = makeActor({ id: "sb-def1", name: "Еретик", chars: { s: 40, ag: 35 } });

  // Win by 1 DoS (attacker 2 vs defender 1): prone ONLY, NOT stunned
  const resProne = await resolveManeuverOpposed(
    { maneuver: "shieldBash", attackerUuid: attacker.uuid, attackerDeg: "2", attackerRoll: "22" },
    { attackerActor: attacker, defenderActor: defender1, forcedRoll: 35, silent: true }
  );
  assert.equal(resProne.attackerWins, true);
  assert.equal(resProne.dosDelta, 1);
  assert.equal(defender1.system.conditions.prone, true);
  assert.equal(defender1.system.conditions.stunned, false);

  // Win by 3+ DoS delta (attacker 4 vs defender 1 -> delta 3): prone AND stunned(1)!
  const defender2 = makeActor({ id: "sb-def2", name: "Еретик 2", chars: { s: 40, ag: 35 } });
  const resStun = await resolveManeuverOpposed(
    { maneuver: "shieldBash", attackerUuid: attacker.uuid, attackerDeg: "4", attackerRoll: "10" },
    { attackerActor: attacker, defenderActor: defender2, forcedRoll: 35, silent: true }
  );
  assert.equal(resStun.attackerWins, true);
  assert.equal(resStun.dosDelta, 3);
  assert.equal(defender2.system.conditions.prone, true);
  assert.equal(defender2.system.conditions.stunned, true);
  assert.equal(defender2.system.conditions.stunnedRounds, 1);

  // Sturdy defender resists with +30
  const sturdyDef = makeActor({ id: "sb-def3", name: "Огрин-щитоносец", chars: { s: 45, ag: 25 }, items: [makeTrait("Sturdy")] });
  const resSturdy = await resolveManeuverOpposed(
    { maneuver: "shieldBash", attackerUuid: attacker.uuid, attackerDeg: "2", attackerRoll: "25" },
    { attackerActor: attacker, defenderActor: sturdyDef, forcedRoll: 20, silent: true }
  );
  assert.equal(resSturdy.sturdyBonus, 30);
  assert.equal(resSturdy.threshold, 75);
  assert.equal(resSturdy.attackerWins, false);
  assert.equal(sturdyDef.system.conditions.prone, false);
});

// ── 9. XSS Sanitization, Line Limits & Code Quality Guards ───────────────────

test("All HTML builders escape XSS payloads and respect line-count, normalization, and regex quality constraints", async () => {
  const xss = `<img src=x onerror="alert(1)">`;
  const btnHtml = buildManeuverOpposeButton({
    maneuver: "feint",
    attackerUuid: xss,
    attackerDeg: 2,
    attackerRoll: 19,
    targetUuid: xss,
    weaponId: xss
  });
  assert.ok(!btnHtml.includes("<img"), "buildManeuverOpposeButton must escape XSS");
  assert.ok(btnHtml.includes("&lt;img"));

  const evilActor = makeActor({ id: "xss1", name: xss, items: [makeWeapon("w-x", xss, { weaponClass: "basic" })] });
  const cardHtml = buildManeuverCardHtml({
    actor: evilActor,
    techDef: { label: xss, note: xss, chatNote: xss },
    maneuverKey: "press",
    weapon: evilActor.items[0],
    srcLabel: "WS",
    baseVal: 40,
    mod: 0,
    threshold: 40,
    rollTotal: 20,
    testResult: { success: true, deg: 3 },
    targetUuid: xss
  });
  assert.ok(!cardHtml.includes("<img"), "buildManeuverCardHtml must escape all dynamic strings");

  const ow = await activateOverwatch(evilActor, { weaponId: "w-x", silent: true });
  assert.ok(!ow.chatHtml.includes("<img"), "activateOverwatch must escape actor/weapon names");

  const opposed = await resolveManeuverOpposed(
    { maneuver: "disarm", attackerUuid: evilActor.uuid, attackerDeg: "3", attackerRoll: "12" },
    { attackerActor: evilActor, defenderActor: evilActor, forcedRoll: 80, silent: true }
  );
  assert.ok(!opposed.chatHtml.includes("<img"), "resolveManeuverOpposed must escape actor/weapon names");

  // Normalization aliases
  assert.equal(normalizeManeuverKey("Борьба"), "grapple");
  assert.equal(normalizeManeuverKey("shield-bash"), "shieldBash");
  assert.equal(Object.keys(MANEUVER_OPPOSE_META).length, 6);

  // Strict line-limit & layer checks for maneuver-opposed.mjs
  const opposedSrc = fs.readFileSync(path.join(ROOT, "module/combat/maneuver-opposed.mjs"), "utf8");
  const opposedLines = opposedSrc.split(/\r?\n/).length;
  assert.ok(opposedLines <= 700, `maneuver-opposed.mjs must stay <= 700 lines (got ${opposedLines})`);
  assert.ok(!/from\s+["'][^"']*(?:sheets|apps)\//.test(opposedSrc), "maneuver-opposed.mjs must not import sheets/ or apps/");

  // No Cyrillic \b or \w in any edited/new file
  for (const rel of ["module/constants/conditions.mjs", "module/combat/techniques.mjs", "module/combat/maneuver-opposed.mjs"]) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.ok(!/\\[bw][^/\n]*[а-яёА-ЯЁ]|[а-яёА-ЯЁ][^/\n]*\\[bw]/.test(src), `${rel} must not use \\b or \\w with Cyrillic`);
  }
});
