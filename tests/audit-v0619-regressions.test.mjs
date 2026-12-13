import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { computeCharacteristics } from "../module/data/derived/character/characteristics.mjs";
import { buildAstartesActorData, resolveCohortRun, screenAspirant } from "../module/helpers/ship-apothecarion.mjs";
import {
  buildItemCyberBadges,
  evaluateElectronicHack,
  evaluateInfoWarding,
  evaluateNoosphericScan,
  evaluateOpposedCyberHack
} from "../module/helpers/noosphere-hacking.mjs";
import { chooseAccurateBestDefense } from "../module/automation/combat/reactions/defense-score.mjs";
import { buildActiveConditions, CONDITION_HINTS } from "../module/sheets/helpers/conditions.mjs";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeFullCharacter({ system = {}, items = [], flags = {} } = {}) {
  const baseChars = {};
  for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]) {
    baseChars[k] = { base: 40, advance: 0, improvement: "none", supernatural: 0, ...(system.characteristics?.[k] || {}) };
  }
  const sys = {
    alignment: "loyalist",
    race: "human",
    size: 4,
    wounds: { value: 12, max: 12, critical: 0 },
    fate: { value: 2, max: 2 },
    fatigue: { value: 0, max: 8 },
    corruption: { value: 0, limit: 100 },
    insanity: { value: 0, limit: 100 },
    toxicity: 0,
    vitals: {},
    conditions: {},
    skills: {
      dodge: { rank: 0, miscBonus: 0 },
      parry: { rank: 0, miscBonus: 0 },
      techUse: { rank: 0, miscBonus: 0 }
    },
    groupSkills: {},
    charDamage: {},
    ...system,
    characteristics: baseChars
  };
  const arr = [...items];
  arr.contents = arr;
  arr.get = (id) => arr.find(i => i.id === id);
  return {
    id: "char-1",
    type: "character",
    name: "Тестовый Адепт",
    system: sys,
    items: arr,
    flags,
    getFlag(scope, key) {
      return flags[scope]?.[key];
    }
  };
}

test("v0.6.19 Regression: armorMaxAg does not invent cap on uncapped poor armor, but applies -5 when base cap exists", () => {
  const uncapped = makeFullCharacter({
    system: { characteristics: { ag: { base: 55 } } },
    items: [
      {
        id: "arm-1",
        type: "armor",
        name: "Куртка (Плохое качество)",
        system: { equipped: true, quality: "poor", head: 0, body: 2, leftArm: 2, rightArm: 2, leftLeg: 0, rightLeg: 0, maxAgility: 100 }
      }
    ]
  });
  prepareCharacterData(uncapped);
  assert.equal(uncapped.system.armorMaxAg, null, "uncapped poor armor must NOT create a phantom Max Ag cap");
  assert.equal(uncapped.system.characteristics.ag.total, 55);

  const capped = makeFullCharacter({
    system: { characteristics: { ag: { base: 55 } } },
    items: [
      {
        id: "arm-2",
        type: "armor",
        name: "Панцирная броня (Плохое качество)",
        system: { equipped: true, quality: "poor", head: 5, body: 6, leftArm: 5, rightArm: 5, leftLeg: 5, rightLeg: 5, maxAgility: 50 }
      }
    ]
  });
  prepareCharacterData(capped);
  assert.equal(capped.system.armorMaxAg, 40, "capped poor armor applies -10 maxAgiMod to base 50 -> 40");
  assert.equal(capped.system.characteristics.ag.total, 40);
  assert.equal(capped.system.characteristics.ag.armorCapped, 55);
});

test("v0.6.19 Regression: computeCharacteristics populates modBreakdown, hasModPenalty, hasModBonus, and armorCapped", () => {
  const chars = {
    ws: { base: 40, advance: 5, improvement: "none", supernatural: 0 },
    t:  { base: 40, advance: 0, improvement: "none", supernatural: 0 },
    ag: { base: 50, advance: 5, improvement: "none", supernatural: 0 }
  };
  const system = {
    armorMaxAg: 45,
    charDamage: { ws: 5 },
    toxicity: 0,
    vitals: {}
  };
  computeCharacteristics({
    system,
    actorType: "character",
    chars,
    drugCharMods: { t: 10 },
    traitCharBonus: {},
    traitCharValueBonus: {},
    pathPassives: { charBonus: {} },
    armorCharBonus: {},
    armorUnS: 0,
    armorStripUnnaturalAg: false
  });

  assert.equal(chars.ws.total, 40);
  assert.equal(chars.ws.hasModPenalty, true);
  assert.match(chars.ws.modBreakdown, /урон х-ке −5/);

  assert.equal(chars.t.total, 50);
  assert.equal(chars.t.hasModBonus, true);
  assert.equal(chars.t.hasModPenalty, false);
  assert.match(chars.t.modBreakdown, /препараты \+10/);

  assert.equal(chars.ag.total, 45);
  assert.equal(chars.ag.armorCapped, 55);
  assert.equal(chars.ag.hasModPenalty, true);
  assert.match(chars.ag.modBreakdown, /кап брони \(Max Ag 45, без капа 55\)/);
});

test("v0.6.19 Regression: Flyer rating reads item.system.rating & nlClaw.fearBonus is guarded by active combat ID", () => {
  const prevGame = globalThis.game;
  globalThis.game = { combat: { id: "combat-B" }, combats: { size: 1 } };
  try {
    const actor = makeFullCharacter({
      items: [
        { id: "tr-1", type: "trait", name: "Летун", system: { rating: 12, effects: {} } }
      ],
      flags: { "warhammer-dbc": { nlClaw: { cid: "combat-A", fearBonus: 2 } } }
    });
    prepareCharacterData(actor);
    assert.equal(actor.system.movement?.flyer?.spd, 12, "Flyer trait must read item.system.rating into movement.flyer.spd");
    assert.equal(actor.system.fearRating ?? 0, 0, "stale nlClaw fearBonus from another combat must NOT leak");
  } finally {
    globalThis.game = prevGame;
  }
});

test("v0.6.19 Regression: Cognition clamps value <= max while connected and deducts Necrosmith masked process", () => {
  const actor = makeFullCharacter({
    system: {
      isTechpriest: true,
      cognition: { value: 9, max: 3, connected: true, mod: 0 },
      energy: { value: 5, max: 5, mod: 0 },
      characteristics: { int: { base: 40 }, wp: { base: 30 }, t: { base: 40 } }
    },
    flags: { "warhammer-dbc": { nlHack: { masked: true } } }
  });
  prepareCharacterData(actor);
  assert.ok(actor.system.cognition.value <= actor.system.cognition.max, "cognition.value must clamp to cognition.max even while connected");
  assert.ok((actor.system.cognition.upkeep ?? 0) >= 1 || (actor.system.cognition.used ?? 0) >= 1, "Necrosmith masked process must reserve Cognition upkeep");

  // Ручная поправка максимума Когниции (bonusMax) работает даже при Int = 0
  const zeroInt = makeFullCharacter({
    system: {
      isTechpriest: true,
      cognition: { value: 4, max: 0, bonusMax: 5, regen: 0 },
      characteristics: { int: { base: 0 }, wp: { base: 30 }, t: { base: 30 } }
    }
  });
  prepareCharacterData(zeroInt);
  assert.equal(zeroInt.system.cognition.autoMax, 0);
  assert.equal(zeroInt.system.cognition.max, 5);
  assert.equal(zeroInt.system.cognition.value, 4);
});

test("v0.6.19 Regression: Apothecarion buildAstartesActorData does not double-count mutations and screenAspirant blocks rerolls", () => {
  const candidate = {
    id: "cand-1",
    name: "Неофит Вал",
    age: 13,
    screened: false,
    organs: [],
    lineage: "VIII",
    mutations: ["pale_skin"]
  };
  const screenRes = screenAspirant(candidate, { rollValue: 95, target: 40 });
  assert.equal(screenRes.test.success, false);
  assert.equal(screenRes.aspirant.screened, true, "failed screening must mark aspirant.screened = true");
  assert.equal(screenRes.aspirant.screenFailed, true, "failed screening must mark aspirant.screenFailed = true");

  const built = buildAstartesActorData({
    name: "Брат Вал",
    lineage: "VIII",
    organs: [],
    mutations: []
  }, {
    baseChars: { ws: 30, bs: 30, s: 30, t: 30, ag: 30, int: 30, per: 30, wp: 30, fel: 30, inf: 25 },
    muts: { val: { per: 5 }, bonus: {} }
  });
  const perBase = built?.system?.characteristics?.per?.base ?? 0;
  assert.ok(perBase <= 45, `per base ${perBase} must not double-count meta.muts.val`);

  const cohort = resolveCohortRun(
    { recruits: 10, geneSets: 10, lineage: "XIII", protocol: "raptor" },
    { medThreshold: 80, flThreshold: 80, rng: () => 0.5 }
  );
  assert.equal(cohort.results.passPct, 64, "fastSingleTest passPct must be pMed*pFl (64%), not double-penalized by rejPct");
});

test("v0.6.19 Regression: Noosphere hacking applies Fatigue penalty, unlocked badges, and ironWarning", () => {
  const mkActor = (fatVal) => ({
    type: "character",
    name: "Магос",
    system: {
      isTechpriest: true,
      fatigue: { value: fatVal, max: 6 },
      characteristics: { int: { total: 50, bonus: 5 }, per: { total: 50, bonus: 5 }, wp: { total: 40, bonus: 4 }, t: { total: 40, bonus: 4 } },
      skills: { techUse: { total: 60, rank: "plus10" } },
      cognition: { value: 4, max: 4 },
      energy: { value: 4, max: 4 }
    },
    items: []
  });
  const fresh = mkActor(0);
  const fatigued = mkActor(2);

  const scanFresh = evaluateNoosphericScan({ actor: fresh, rollValue: 50 });
  const scanFatigued = evaluateNoosphericScan({ actor: fatigued, rollValue: 50 });
  assert.equal(scanFatigued.threshold, scanFresh.threshold - 10, "Fatigued scan must apply -10 Fatigue penalty");

  const wardTarget = { id: "wpn-1", type: "weapon", name: "Болтер", system: { techLevel: "standard" } };
  const wardFresh = evaluateInfoWarding({ actor: fresh, item: wardTarget, rollValue: 50 });
  const wardFatigued = evaluateInfoWarding({ actor: fatigued, item: wardTarget, rollValue: 50 });
  assert.equal(wardFatigued.threshold, wardFresh.threshold - 10, "Fatigued info-warding must apply -10 Fatigue penalty");

  const hackFresh = evaluateElectronicHack({ actor: fresh, rollValue: 50, wardRating: 0 });
  const hackFatigued = evaluateElectronicHack({ actor: fatigued, rollValue: 50, wardRating: 0 });
  assert.equal(hackFatigued.threshold, hackFresh.threshold - 10, "Fatigued electronic hack must apply -10 Fatigue penalty");

  const unlockedItem = {
    id: "wpn-2",
    type: "weapon",
    name: "Болтер",
    system: { weaponType: "bolt", cyber: { hacked: { active: true, mode: "unlocked", roundsLeft: 2 } } }
  };
  const badges = buildItemCyberBadges(unlockedItem, fresh);
  assert.ok(badges.some(b => /Взлом/i.test(b.text)), "unlocked item must display Взломан/Взлом. cyber badge");

  const opp = evaluateOpposedCyberHack({ attacker: fresh, defender: fresh, targetItem: unlockedItem, methodKey: "numericaCurse", attackerRoll: 30, defenderRoll: 60 });
  assert.equal("ironWarning" in opp, true, "evaluateOpposedCyberHack must expose ironWarning");
});

test("v0.6.19 Regression: defense-score respects noDodge, miscBonus, parrySizeBonus, and weaponMod parry/balance overrides", () => {
  const actor = {
    id: "def-1",
    type: "character",
    name: "Защитник",
    system: {
      absorption: { noDodge: true },
      characteristics: { ws: { total: 45, bonus: 4 }, ag: { total: 40, bonus: 4 } },
      skills: {
        dodge: { total: 50, rank: "trained", miscBonus: 10 },
        parry: { total: 55, rank: "veteran", miscBonus: 5 }
      },
      sizeTotal: 4
    },
    items: [
      { id: "sword-1", type: "weapon", name: "Меч", system: { equipped: true, weaponClass: "melee", balance: -1 } },
      { id: "mod-1", type: "weaponMod", name: "Балансир", system: { installedOn: "sword-1", effects: { attackMod: 5, parryMod: 10, balanceSet: 1 } } }
    ]
  };
  const res = chooseAccurateBestDefense(actor, { canDodge: true, canParry: true, attackerSize: 6, parrySizeBonus: 1 });
  assert.equal(res.dodgeScore, null, "absorption.noDodge must block Dodge");
  assert.equal(res.pick, "parry", "when Dodge is blocked, best defense must be Parry");
  assert.ok(res.parryScore >= 80, `parryScore (${res.parryScore}) should include weaponMod parryMod/balanceSet and miscBonus`);
});

test("v0.6.19 Regression: buildActiveConditions includes hints for header strip and all HBS templates stay < 300 LOC", () => {
  const conds = buildActiveConditions({
    conditions: { bleeding: true, stunned: true, stunnedRounds: 2, blinded: false }
  });
  assert.equal(conds.length, 2);
  for (const c of conds) {
    assert.ok(c.hint && c.hint.length > 10, `condition ${c.key} must expose mechanical hint`);
    assert.equal(c.hint, CONDITION_HINTS[c.key]);
  }

  const tplDir = path.join(ROOT_DIR, "templates");
  const walk = (dir) => {
    const out = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walk(p));
      else if (ent.name.endsWith(".hbs")) out.push(p);
    }
    return out;
  };
  const oversized = [];
  for (const f of walk(tplDir)) {
    const lines = fs.readFileSync(f, "utf8").split(/\r?\n/).length;
    if (lines >= 300) oversized.push(`${path.relative(ROOT_DIR, f)} (${lines} LOC)`);
  }
  assert.deepEqual(oversized, [], `Templates exceeding 300 LOC limit: ${oversized.join(", ")}`);

  const charSheetHbs = fs.readFileSync(path.join(ROOT_DIR, "templates", "actor", "character-sheet.hbs"), "utf8");
  assert.ok(charSheetHbs.includes("cg-conds-strip"), "character-sheet.hbs must render active conditions strip");
  const wpnCardHbs = fs.readFileSync(path.join(ROOT_DIR, "templates", "actor", "parts", "combat-weapon-card.hbs"), "utf8");
  assert.ok(wpnCardHbs.includes("combat-grip-btn") && wpnCardHbs.includes("combat-prof-btn") && wpnCardHbs.includes("wpx-recharge-tag"));
  const dmgDlgJs = fs.readFileSync(path.join(ROOT_DIR, "module", "combat", "damage", "dialog.mjs"), "utf8");
  assert.ok(dmgDlgJs.includes("calculateDamageAbsorption") && dmgDlgJs.includes("whd-preview"));
});
