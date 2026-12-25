// tests/wave4-weapon-armor-fx.test.mjs
// Комплексные тесты Wave 4A: Corrosive (X), Crippling (X), Piercing,
// Wraithbone Regeneration, Hard armor overlap, aggregateAuto, card-builder и dataset.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ARMOR_LOCATIONS,
  resolveArmorLocationKey,
  getCorrosiveDegradation,
  getCorrosiveDegradationMap,
  getEffectiveCorrodedAP,
  repairCorrosiveDegradation,
  applyCorrosiveArmorDegradation,
  getCripplingRating,
  applyCripplingStatus,
  tickCripplingOnAction,
  clearCripplingStatus,
  resolvePiercingEffect,
  applyPiercingStatus,
  getPiercingPenalties,
  extractPiercingProjectile,
  armorHasWraithboneRegen,
  wraithboneRetainsSeal,
  isBonesingerNextPlus,
  tickWraithboneRegeneration,
  checkHardArmorOverlap
} from "../module/combat/weapon-fx-wave4.mjs";

import { resolveWeaponPropsList, aggregateAuto } from "../module/combat/weapon-properties.mjs";
import { publishAttackCard } from "../module/combat/attack/card-builder.mjs";
import { dmgFromDataset } from "../module/hooks/dataset.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeDocUpdater(doc) {
  doc.getFlag = function (ns, key) {
    return this.flags?.[ns]?.[key];
  };
  doc.setFlag = async function (ns, key, val) {
    this.flags ??= {};
    this.flags[ns] ??= {};
    this.flags[ns][key] = val;
    return this;
  };
  doc.unsetFlag = async function (ns, key) {
    if (this.flags?.[ns]) delete this.flags[ns][key];
    return this;
  };
  doc.update = async function (patch = {}) {
    for (const [p, v] of Object.entries(patch)) {
      const parts = p.split(".");
      let cur = this;
      for (let i = 0; i < parts.length - 1; i++) {
        const k = parts[i];
        if (cur[k] == null || typeof cur[k] !== "object") cur[k] = {};
        cur = cur[k];
      }
      const last = parts[parts.length - 1];
      if (last.startsWith("-=")) delete cur[last.slice(2)];
      else cur[last] = v;
    }
    return this;
  };
  return doc;
}

function makeArmor({
  id = "arm1",
  name = "Панцирь",
  equipped = true,
  stacks = false,
  helmetOff = false,
  head = 4,
  body = 5,
  leftArm = 4,
  rightArm = 4,
  leftLeg = 4,
  rightLeg = 4,
  properties = [],
  ablative = { value: 0, max: 0 },
  special = "",
  flags = {}
} = {}) {
  return makeDocUpdater({
    id,
    name,
    type: "armor",
    flags: { "warhammer-dbc": { ...flags } },
    system: {
      equipped,
      stacks,
      helmetOff,
      head,
      body,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      properties: [...properties],
      ablative: { ...ablative },
      special
    }
  });
}

function makeActor({
  id = "act1",
  name = "Боец",
  items = [],
  conditions = {},
  wounds = { value: 15, max: 15, critical: 0 },
  armor = { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 },
  isPsyker = false,
  psyker = { rating: 0, currentRating: 0 },
  paths = [],
  flags = {}
} = {}) {
  return makeDocUpdater({
    id,
    uuid: `Actor.${id}`,
    name,
    type: "character",
    isOwner: true,
    items,
    flags: { "warhammer-dbc": { ...flags } },
    system: {
      isPsyker,
      psyker: { ...psyker },
      paths: [...paths],
      wounds: { ...wounds },
      armor: { ...armor },
      conditions: { crippling: false, piercing: false, ...conditions },
      characteristics: {
        ws: { total: 40, bonus: 4 },
        bs: { total: 40, bonus: 4 },
        s:  { total: 40, bonus: 4 },
        t:  { total: 40, bonus: 4 },
        ag: { total: 40, bonus: 4 },
        int:{ total: 40, bonus: 4 },
        per:{ total: 40, bonus: 4 },
        wp: { total: 40, bonus: 4 },
        fel:{ total: 40, bonus: 4 }
      },
      absorption: {}
    }
  });
}

// ─── 1. Corrosive (X) ────────────────────────────────────────────────────────

test("Corrosive (X): degrades equipped armor AP via corrosiveDegraded flag and spills excess as unsoakable C damage", async () => {
  const carapace = makeArmor({ id: "a1", name: "Панцирь", body: 5, head: 4 });
  const actor = makeActor({ items: [carapace], wounds: { value: 12, max: 12, critical: 0 } });

  // First hit: Corrosive (3) to Torso → 5 → 2 AP, 0 excess
  const r1 = await applyCorrosiveArmorDegradation(actor, { hitLocation: "Торс", corrosiveRating: 3 });
  assert.equal(r1.applied, true);
  assert.equal(r1.armorKey, "body");
  assert.equal(r1.degraded, 3);
  assert.equal(r1.excessDamage, 0);
  assert.equal(r1.damageType, "chemical");
  assert.equal(r1.unsoakable, true);
  assert.equal(getCorrosiveDegradation(carapace, "body"), 3);
  assert.equal(getEffectiveCorrodedAP(carapace, "body"), 2);
  assert.equal(getCorrosiveDegradation(carapace, "head"), 0);

  // Second hit: Corrosive (4) to Torso → degrades remaining 2 AP to 0, excess 2 unsoakable C damage
  const r2 = await applyCorrosiveArmorDegradation(actor, {
    hitLocation: "Торс",
    corrosiveRating: 4,
    applyExcessWounds: true
  });
  assert.equal(r2.applied, true);
  assert.equal(r2.degraded, 2);
  assert.equal(r2.excessDamage, 2);
  assert.equal(getCorrosiveDegradation(carapace, "body"), 5);
  assert.equal(getEffectiveCorrodedAP(carapace, "body"), 0);
  assert.equal(actor.system.wounds.value, 10, "Excess 2 C damage applied to wounds when applyExcessWounds=true");

  // Third hit: Armor AP already 0 → 0 degraded, full rating becomes excess C damage
  const r3 = await applyCorrosiveArmorDegradation(actor, { armorKey: "body", corrosiveRating: 2 });
  assert.equal(r3.applied, true);
  assert.equal(r3.degraded, 0);
  assert.equal(r3.excessDamage, 2);

  // Hit on another location preserves body degradation independently
  const rHead = await applyCorrosiveArmorDegradation(actor, { hitLocation: "Голова", corrosiveRating: 2 });
  assert.equal(rHead.degraded, 2);
  assert.equal(getCorrosiveDegradation(carapace, "head"), 2);
  assert.equal(getCorrosiveDegradation(carapace, "body"), 5);
  assert.equal(getCorrosiveDegradation(carapace), 7);

  // Partial location repair and full repair
  const repBody = await repairCorrosiveDegradation(carapace, { armorKey: "body", amount: 3 });
  assert.equal(repBody.repaired, true);
  assert.equal(repBody.amount, 3);
  assert.equal(getCorrosiveDegradation(carapace, "body"), 2);
  assert.equal(getCorrosiveDegradation(carapace, "head"), 2);

  const repAll = await repairCorrosiveDegradation(carapace);
  assert.equal(repAll.repaired, true);
  assert.equal(repAll.amount, 4);
  assert.equal(repAll.remaining, 0);
  assert.equal(getCorrosiveDegradation(carapace), 0);
  assert.equal(carapace.getFlag("warhammer-dbc", "corrosiveDegraded"), undefined);
});

test("Corrosive (X): respects ignoreArmor, unsoakable, unarmored locations, stacking layers, and deterministic rollValue", async () => {
  const outer = makeArmor({ id: "out", name: "Панцирь", body: 3, head: 0, stacks: false });
  const under = makeArmor({ id: "und", name: "Поддоспешник", body: 2, head: 0, stacks: true });
  const actor = makeActor({ items: [outer, under] });

  // Skipped on ignoreArmor / unsoakable
  const skip1 = await applyCorrosiveArmorDegradation(actor, { hitLocation: "Торс", corrosiveRating: 3, ignoreArmor: true });
  assert.equal(skip1.applied, false);
  assert.equal(skip1.degraded, 0);
  assert.equal(skip1.excessDamage, 0);

  const skip2 = await applyCorrosiveArmorDegradation(actor, { hitLocation: "Торс", corrosiveRating: 3, unsoakable: true });
  assert.equal(skip2.applied, false);

  // Unarmored head (0 AP) → all corrosive becomes excess C damage
  const unarmored = await applyCorrosiveArmorDegradation(actor, { hitLocation: "Голова", corrosiveRating: 3 });
  assert.equal(unarmored.applied, true);
  assert.equal(unarmored.degraded, 0);
  assert.equal(unarmored.excessDamage, 3);

  // Corrosive with deterministic rollValue (e.g., for Corrosive (1d5)) degrades outer then stacking undersuit, then spills
  const stackHit = await applyCorrosiveArmorDegradation(actor, {
    hitLocation: "Торс",
    corrosiveFormula: "1d5",
    rollValue: 6
  });
  assert.equal(stackHit.applied, true);
  assert.equal(stackHit.degraded, 5, "3 from outer + 2 from stacking undersuit");
  assert.equal(stackHit.excessDamage, 1, "6 - 5 = 1 excess C damage");
  assert.equal(getCorrosiveDegradation(outer, "body"), 3);
  assert.equal(getCorrosiveDegradation(under, "body"), 2);
});

// ─── 2. Crippling (X) ────────────────────────────────────────────────────────

test("Crippling (X): applies status on netDamage > 0, preserves max rating, ticks on >=2 AP / Full Action, and clears cleanly", async () => {
  const actor = makeActor();

  // Soaked hit (netDamage = 0) does NOT apply Crippling
  const noHit = await applyCripplingStatus(actor, { cripplingRating: 3, netDamage: 0 });
  assert.equal(noHit.applied, false);
  assert.equal(actor.system.conditions.crippling, false);

  // Unsoaked hit applies Crippling (2)
  const hit1 = await applyCripplingStatus(actor, { cripplingRating: 2, netDamage: 4, damageType: "rending" });
  assert.equal(hit1.applied, true);
  assert.equal(hit1.rating, 2);
  assert.equal(actor.system.conditions.crippling, true);
  assert.equal(actor.getFlag("warhammer-dbc", "cripplingRating"), 2);
  assert.equal(getCripplingRating(actor), 2);

  // Lower rating does not downgrade stored max rating
  const hitLower = await applyCripplingStatus(actor, { cripplingRating: 1, netDamage: 3 });
  assert.equal(hitLower.applied, true);
  assert.equal(hitLower.rating, 2);
  assert.equal(hitLower.increased, false);

  // Higher rating upgrades stored max rating
  const hitHigher = await applyCripplingStatus(actor, { cripplingRating: 4, netDamage: 2, damageType: "impact" });
  assert.equal(hitHigher.applied, true);
  assert.equal(hitHigher.rating, 4);
  assert.equal(hitHigher.increased, true);
  assert.equal(actor.getFlag("warhammer-dbc", "cripplingRating"), 4);

  // Tick on Half Action (1 AP) → does NOT trigger
  const t1 = tickCripplingOnAction(actor, { apSpent: 1 });
  assert.equal(t1.triggered, false);
  assert.equal(t1.damage, 0);

  // Tick on non-physical 2 AP action → does NOT trigger
  const tNonPhys = tickCripplingOnAction(actor, { apSpent: 2, physical: false });
  assert.equal(tNonPhys.triggered, false);

  // Tick on 2 AP spent → triggers 4 unsoakable damage
  const t2 = tickCripplingOnAction(actor, { apSpent: 2 });
  assert.equal(t2.triggered, true);
  assert.equal(t2.damage, 4);
  assert.equal(t2.damageType, "impact");
  assert.equal(t2.unsoakable, true);
  assert.ok(t2.note.includes("4"));

  // Tick on Full Action flag → triggers 4 unsoakable damage
  const tFull = tickCripplingOnAction(actor, { fullAction: true });
  assert.equal(tFull.triggered, true);
  assert.equal(tFull.damage, 4);

  // Clear status (First Aid / healing)
  const clr = await clearCripplingStatus(actor);
  assert.equal(clr.cleared, true);
  assert.equal(clr.prevRating, 4);
  assert.equal(actor.system.conditions.crippling, false);
  assert.equal(getCripplingRating(actor), 0);
  assert.equal(tickCripplingOnAction(actor, { apSpent: 2 }).triggered, false);
});

// ─── 3. Piercing / Проникающее ──────────────────────────────────────────────

test("Piercing (Проникающее): matches exact DoomBC stuck-projectile rule (no Pen/AP change; −10 action, −1 SPD on torso/leg, Half Action +1 R extract)", async () => {
  const props = resolveWeaponPropsList([{ key: "piercing" }]);

  // Miss does not trigger
  const miss = resolvePiercingEffect(props, { hit: false, hitLocation: "Торс" });
  assert.equal(miss.active, true);
  assert.equal(miss.triggered, false);
  assert.equal(miss.actionPenalty, 0);
  assert.equal(miss.spdPenalty, 0);

  // Fully soaked hit does not trigger
  const soaked = resolvePiercingEffect(props, { hit: true, netDamage: 0, hitLocation: "Торс" });
  assert.equal(soaked.active, true);
  assert.equal(soaked.triggered, false);

  // Unsoaked Torso hit: −10 torso actions, −1 SPD, Pen/AP delta = 0, Half Action +1 R extract
  const torso = resolvePiercingEffect(props, {
    hit: true,
    deg: 3,
    penetration: 2,
    armorAP: 4,
    cover: 0,
    tb: 3,
    rawDamage: 10,
    hitLocation: "Торс"
  });
  assert.equal(torso.active, true);
  assert.equal(torso.triggered, true);
  assert.equal(torso.armorKey, "body");
  assert.equal(torso.actionPenalty, -10);
  assert.equal(torso.affectsAllActions, false);
  assert.equal(torso.spdPenalty, -1);
  assert.equal(torso.penetrationDelta, 0);
  assert.equal(torso.armorAPDelta, 0);
  assert.deepEqual(torso.extraction, {
    action: "half",
    apCost: 1,
    damage: 1,
    damageType: "rending",
    armorKey: "body",
    hitLocation: "Торс"
  });

  // Head hit: −10 ALL actions, 0 SPD penalty
  const head = resolvePiercingEffect(props, { hit: true, netDamage: 2, hitLocation: "Голова" });
  assert.equal(head.triggered, true);
  assert.equal(head.affectsAllActions, true);
  assert.equal(head.actionPenalty, -10);
  assert.equal(head.spdPenalty, 0);

  // Arm hit: −10 arm actions, 0 SPD penalty
  const arm = resolvePiercingEffect(props, { hit: true, netDamage: 1, hitLocation: "П. Рука" });
  assert.equal(arm.triggered, true);
  assert.equal(arm.affectsAllActions, false);
  assert.equal(arm.spdPenalty, 0);

  // Leg hit: −10 leg actions, −1 SPD
  const leg = resolvePiercingEffect(props, { hit: true, netDamage: 1, hitLocation: "Л. Нога" });
  assert.equal(leg.triggered, true);
  assert.equal(leg.spdPenalty, -1);

  // Weapon without Piercing returns inactive
  const noProp = resolvePiercingEffect([], { hit: true, netDamage: 5, hitLocation: "Торс" });
  assert.equal(noProp.active, false);
  assert.equal(noProp.triggered, false);

  // Stateful impalement & extraction flow
  const actor = makeActor();
  await applyPiercingStatus(actor, { hitLocation: "Голова", netDamage: 3, weaponName: "Психокостяной лук" });
  await applyPiercingStatus(actor, { hitLocation: "П. Нога", netDamage: 2, weaponName: "Психокостяной лук" });
  const pens = getPiercingPenalties(actor);
  assert.equal(pens.active, true);
  assert.equal(pens.allActionsPenalty, -10);
  assert.equal(pens.spdPenalty, -1);
  assert.equal(pens.count, 2);

  const ext1 = await extractPiercingProjectile(actor, { armorKey: "head" });
  assert.equal(ext1.extracted, true);
  assert.equal(ext1.extractionDamage, 1);
  assert.equal(ext1.damageType, "rending");
  assert.equal(actor.system.conditions.piercing, true);
  assert.equal(getPiercingPenalties(actor).allActionsPenalty, 0);
  assert.equal(getPiercingPenalties(actor).spdPenalty, -1);

  const ext2 = await extractPiercingProjectile(actor, { armorKey: "rightLeg" });
  assert.equal(ext2.extracted, true);
  assert.equal(actor.system.conditions.piercing, false);
  assert.equal(getPiercingPenalties(actor).active, false);
});

// ─── 4. Wraithbone Regeneration ──────────────────────────────────────────────

test("Wraithbone Regeneration: restores corroded AP & ablative for psyker, retains Sealed/Void, and ticks every 3 rounds near Bonesinger (next+)", async () => {
  const wbArmor = makeArmor({
    id: "wb1",
    name: "Рунная Броня",
    body: 7,
    head: 6,
    properties: ["sealed", "void", "wraithboneRegen"],
    ablative: { value: 3, max: 5 },
    flags: { corrosiveDegraded: { body: 2, head: 1 } }
  });
  const psyker = makeActor({
    name: "Варлок",
    isPsyker: true,
    psyker: { rating: 4, currentRating: 4 },
    items: [wbArmor]
  });

  assert.equal(armorHasWraithboneRegen(wbArmor, psyker), true);
  assert.equal(wraithboneRetainsSeal(psyker), true);
  assert.equal(wraithboneRetainsSeal(wbArmor), true);

  // Psyker turn 1: repairs 1 AP per corroded zone + 1 ablative
  const r1 = await tickWraithboneRegeneration(psyker);
  assert.equal(r1.repaired, true);
  assert.equal(r1.repairedAp, 2, "body 2->1 (+1) and head 1->0 (+1)");
  assert.equal(r1.repairedAblative, 1, "ablative 3->4/5");
  assert.equal(getCorrosiveDegradation(wbArmor, "body"), 1);
  assert.equal(getCorrosiveDegradation(wbArmor, "head"), 0);
  assert.equal(wbArmor.system.ablative.value, 4);
  assert.equal(r1.lines.length, 1);

  // Psyker turn 2: finishes remaining 1 AP and ablative to max
  const r2 = await tickWraithboneRegeneration(psyker);
  assert.equal(r2.repaired, true);
  assert.equal(r2.repairedAp, 1);
  assert.equal(r2.repairedAblative, 1);
  assert.equal(getCorrosiveDegradation(wbArmor), 0);
  assert.equal(wbArmor.system.ablative.value, 5);

  // Psyker turn 3 (undamaged): no-op
  const r3 = await tickWraithboneRegeneration(psyker);
  assert.equal(r3.repaired, false);
  assert.equal(r3.lines.length, 0);

  // Non-psyker without Bonesinger nearby does not self-regen in combat
  const nonPsyArmor = makeArmor({
    id: "wb2",
    name: "Броня Стража",
    body: 5,
    properties: ["wraithboneRegen"],
    flags: { corrosiveDegraded: { body: 2 } }
  });
  const guardian = makeActor({ name: "Страж", isPsyker: false, items: [nonPsyArmor] });
  const rNone = await tickWraithboneRegeneration(guardian);
  assert.equal(rNone.repaired, false);
  assert.equal(getCorrosiveDegradation(nonPsyArmor, "body"), 2);

  // Non-psyker near Bonesinger (next+): restores once every 3 rounds
  const b1 = await tickWraithboneRegeneration(guardian, { bonesingerNearby: true, round: 1 });
  assert.equal(b1.repaired, false);
  assert.equal(b1.waitingRounds, 2);

  const b2 = await tickWraithboneRegeneration(guardian, { bonesingerNearby: true, round: 2 });
  assert.equal(b2.repaired, false);
  assert.equal(b2.waitingRounds, 1);

  const b3 = await tickWraithboneRegeneration(guardian, { bonesingerNearby: true, round: 3 });
  assert.equal(b3.repaired, true);
  assert.equal(b3.repairedAp, 1);
  assert.equal(getCorrosiveDegradation(nonPsyArmor, "body"), 1);

  // Bonesinger path helper
  const singer = makeActor({ paths: [{ key: "bonesinger", grade: "next" }] });
  const noviceSinger = makeActor({ paths: [{ key: "bonesinger", grade: "novice" }] });
  assert.equal(isBonesingerNextPlus(singer), true);
  assert.equal(isBonesingerNextPlus(noviceSinger), false);
});

// ─── 5. Hard armor overlap warning ───────────────────────────────────────────

test("Hard armor overlap: detects 2+ equipped Hard armors on same location, ignores unequipped, non-Hard undersuits, and helmetOff", () => {
  // Single Hard armor + non-Hard undersuit → no overlap
  const carapace = makeArmor({ id: "h1", name: "Панцирь", body: 6, head: 5, leftArm: 5, rightArm: 5, leftLeg: 5, rightLeg: 5, properties: ["hard"] });
  const undersuit = makeArmor({ id: "u1", name: "Подкладка", body: 2, head: 0, leftArm: 2, rightArm: 2, leftLeg: 2, rightLeg: 2, properties: ["undersuit", "soft"], stacks: true });
  const unequippedHard = makeArmor({ id: "h2", name: "Силовая в рюкзаке", equipped: false, body: 8, properties: ["hard"] });
  const okActor = makeActor({ items: [carapace, undersuit, unequippedHard] });
  const okRes = checkHardArmorOverlap(okActor);
  assert.equal(okRes.hasOverlap, false);
  assert.deepEqual(okRes.locations, []);
  assert.equal(okRes.warning, "");

  // Non-overlapping Hard pieces (helmet + torso/limbs) → no overlap
  const helm = makeArmor({ id: "hlm", name: "Жёсткий шлем", head: 5, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0, properties: ["hard"] });
  const chestOnly = makeArmor({ id: "chs", name: "Кираса", head: 0, body: 6, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0, properties: ["hard"] });
  assert.equal(checkHardArmorOverlap(makeActor({ items: [helm, chestOnly] })).hasOverlap, false);

  // helmetOff on suit + separate Hard helmet → head does NOT overlap when helmetless houserule is enabled
  const suitHelmOff = makeArmor({ id: "suit", name: "Силовая", head: 8, body: 8, leftArm: 8, rightArm: 8, leftLeg: 8, rightLeg: 8, helmetOff: true, properties: ["hard"] });
  assert.equal(checkHardArmorOverlap(makeActor({ items: [suitHelmOff, helm] }), { helmetlessEnabled: true }).hasOverlap, false);
  assert.equal(checkHardArmorOverlap(makeActor({ items: [suitHelmOff, helm] }), { helmetlessEnabled: false }).hasOverlap, true);

  // Two equipped Hard armors covering body & arms → overlap detected with Russian warning
  const powerArmor = makeArmor({ id: "pa", name: "Силовая броня", head: 0, body: 8, leftArm: 8, rightArm: 0, leftLeg: 0, rightLeg: 0, properties: ["hard"] });
  const overlapActor = makeActor({ items: [carapace, powerArmor] });
  const ov = checkHardArmorOverlap(overlapActor);
  assert.equal(ov.hasOverlap, true);
  assert.deepEqual(ov.locations, ["body", "leftArm"]);
  assert.equal(ov.details.body.length, 2);
  assert.ok(ov.warning.includes("Торс"));
  assert.ok(ov.warning.includes("Л. Рука"));
  assert.ok(ov.warning.includes("Панцирь"));
  assert.ok(ov.warning.includes("Силовая броня"));
});

// ─── 6. aggregateAuto + card-builder + dataset integration ──────────────────

test("aggregateAuto cleanly aggregates corrosive, crippling, and piercing while preserving existing fields", () => {
  const props = resolveWeaponPropsList([
    { key: "corrosive", rating: 3 },
    { key: "crippling", rating: 4 },
    { key: "piercing" },
    { key: "tearing" },
    { key: "felling", rating: 2 }
  ]);
  const a = aggregateAuto(props);
  assert.equal(a.corrosive, true);
  assert.equal(a.corrosiveRating, 3);
  assert.equal(a.corrosiveFormula, "");
  assert.equal(a.crippling, true);
  assert.equal(a.cripplingRating, 4);
  assert.equal(a.piercing, true);
  assert.equal(a.piercingRating, 1);
  // Existing fields preserved
  assert.equal(a.tearing, true);
  assert.equal(a.fellingRating, 2);

  // Formula-rated Corrosive (e.g. Liquifier Gun "1d5")
  const formulaAuto = aggregateAuto(resolveWeaponPropsList([{ key: "corrosive", rating: 0, ratingText: "1d5" }]));
  assert.equal(formulaAuto.corrosive, true);
  assert.equal(formulaAuto.corrosiveRating, 0);
  assert.equal(formulaAuto.corrosiveFormula, "1d5");
});

test("card-builder emits data-corrosive-rating, data-crippling-rating, data-piercing-rating when active and dataset extracts them", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevConfig = globalThis.CONFIG;
  const prevGame = globalThis.game;
  const prevFoundry = globalThis.foundry;

  const created = [];
  globalThis.ChatMessage = {
    getSpeaker: () => ({ alias: "Tester" }),
    create: async (d) => { created.push(d); return d; },
    applyMode: (d) => d
  };
  globalThis.CONFIG = { sounds: { dice: "" } };
  globalThis.game = { user: { targets: [] }, settings: { get: () => "public" } };
  globalThis.foundry = { utils: { mergeObject: (a, b) => ({ ...a, ...b }) } };

  try {
    const actor = makeActor({ name: "Атакующий" });
    const item = {
      id: "w1",
      name: "Кислотный Дротик",
      system: { damage: "1d10+4", damageType: "rending", penetration: 2, weaponClass: "basic", weaponType: "acid" }
    };
    const wProps = resolveWeaponPropsList([
      { key: "corrosive", rating: 3 },
      { key: "crippling", rating: 2 },
      { key: "piercing" }
    ]);
    const wp = aggregateAuto(wProps);
    const fakeRoll = { total: 14, render: async () => "<div/>" };

    await publishAttackCard(
      actor,
      item,
      {
        sys: item.system,
        isThrown: false, isGrenade: false, isMelee: false, isPsyker: false,
        profile: null, effDmgType: "rending", dmgSubtypeTag: "", modFx: {},
        loadedAmmo: null, ammoSys: null, ammoDmgType: "", ammoSpecial: "",
        offNote: "", feralOldWaysNote: "", tfx: { notes: [], cardNotes: [] },
        wProps, wp, effMagMax: 6, effRofSemi: 0, effRofFull: 0, hasMag: false,
        shortRange: false, pointBlank: false, band: null, maximalOn: false
      },
      {
        roll: fakeRoll, twinRoll: null, advantageRoll: null, avoidedByAgility: 0,
        rv: 20, rollMode: "public", test: { success: true, critSuccess: false, critFail: false, deg: 2 },
        helplessAuto: false, hit: true, twinBoth: false, deg: 2,
        locRoll: 42, hitLocLabel: "Торс", targetIsVehicle: false,
        locForHit: () => "Торс", hitsCount: 1, rofLabel: "Одиночный",
        ammoSpent: 1, ammoWarning: ""
      },
      {
        forceBonus: 0, pen: 2, meltaDoubled: false, basePenetration: 2,
        dtLabel: "Режущий", addSb: false, sbEff: 0, taintedAdd: 0, bftbgBonus: 0,
        damageRolls: [{ total: 14, extremeLevel: 0, hasExtreme: false, critEffect: null, bonusNote: 0, deflagrateNote: 0, arcNote: 0, msPenalty: 0, dosSwapGain: 0, talentBonusRolls: [] }],
        allRolls: [fakeRoll], sprayJammed: false, talentBonusRolls: []
      },
      { charKey: "bs", threshold: 40, rofMode: "single", aimTarget: null, opts: {}, attackTargets: [] }
    );

    assert.equal(created.length, 1);
    const html = created[0].content;
    assert.match(html, /data-corrosive-rating="3"/);
    assert.match(html, /data-crippling-rating="2"/);
    assert.match(html, /data-piercing-rating="1"/);

    // Without those properties, attributes are omitted
    const plainWProps = resolveWeaponPropsList([{ key: "tearing" }]);
    const plainWp = aggregateAuto(plainWProps);
    await publishAttackCard(
      actor,
      item,
      {
        sys: item.system,
        isThrown: false, isGrenade: false, isMelee: false, isPsyker: false,
        profile: null, effDmgType: "rending", dmgSubtypeTag: "", modFx: {},
        loadedAmmo: null, ammoSys: null, ammoDmgType: "", ammoSpecial: "",
        offNote: "", feralOldWaysNote: "", tfx: { notes: [], cardNotes: [] },
        wProps: plainWProps, wp: plainWp, effMagMax: 6, effRofSemi: 0, effRofFull: 0, hasMag: false,
        shortRange: false, pointBlank: false, band: null, maximalOn: false
      },
      {
        roll: fakeRoll, twinRoll: null, advantageRoll: null, avoidedByAgility: 0,
        rv: 20, rollMode: "public", test: { success: true, critSuccess: false, critFail: false, deg: 2 },
        helplessAuto: false, hit: true, twinBoth: false, deg: 2,
        locRoll: 42, hitLocLabel: "Торс", targetIsVehicle: false,
        locForHit: () => "Торс", hitsCount: 1, rofLabel: "Одиночный",
        ammoSpent: 1, ammoWarning: ""
      },
      {
        forceBonus: 0, pen: 2, meltaDoubled: false, basePenetration: 2,
        dtLabel: "Режущий", addSb: false, sbEff: 0, taintedAdd: 0, bftbgBonus: 0,
        damageRolls: [{ total: 14, extremeLevel: 0, hasExtreme: false, critEffect: null, bonusNote: 0, deflagrateNote: 0, arcNote: 0, msPenalty: 0, dosSwapGain: 0, talentBonusRolls: [] }],
        allRolls: [fakeRoll], sprayJammed: false, talentBonusRolls: []
      },
      { charKey: "bs", threshold: 40, rofMode: "single", aimTarget: null, opts: {}, attackTargets: [] }
    );
    const plainHtml = created[1].content;
    assert.doesNotMatch(plainHtml, /data-corrosive-rating=/);
    assert.doesNotMatch(plainHtml, /data-crippling-rating=/);
    assert.doesNotMatch(plainHtml, /data-piercing-rating=/);
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.CONFIG = prevConfig;
    globalThis.game = prevGame;
    globalThis.foundry = prevFoundry;
  }

  // dataset.mjs extraction
  const parsed = dmgFromDataset({
    damage: "14",
    penetration: "2",
    corrosiveRating: "3",
    cripplingRating: "2",
    piercingRating: "1"
  });
  assert.equal(parsed.corrosiveRating, 3);
  assert.equal(parsed.cripplingRating, 2);
  assert.equal(parsed.piercingRating, 1);
  assert.equal(parsed.piercing, true);

  const parsedFormula = dmgFromDataset({ damage: "10", corrosiveRating: "1d5" });
  assert.equal(parsedFormula.corrosiveRating, 0);
  assert.equal(parsedFormula.corrosiveFormula, "1d5");

  const parsedEmpty = dmgFromDataset({ damage: "10" });
  assert.equal(parsedEmpty.corrosiveRating, 0);
  assert.equal(parsedEmpty.cripplingRating, 0);
  assert.equal(parsedEmpty.piercingRating, 0);
  assert.equal(parsedEmpty.piercing, false);
});

// ─── 7. Structural guardrails (line count & helper contracts) ───────────────

test("weapon-fx-wave4.mjs stays <= 600 lines and resolves canonical hit locations", () => {
  const src = fs.readFileSync(path.join(ROOT, "module/combat/weapon-fx-wave4.mjs"), "utf8");
  const lines = src.split(/\r?\n/).length;
  assert.ok(lines <= 600, `Expected weapon-fx-wave4.mjs <= 600 lines, got ${lines}`);
  assert.equal(ARMOR_LOCATIONS.length, 6);
  assert.equal(resolveArmorLocationKey("Правая нога"), "rightLeg");
  assert.equal(resolveArmorLocationKey("Сочленение / Шея"), "head");
  assert.equal(resolveArmorLocationKey("Неизвестно"), "body");
  assert.deepEqual(getCorrosiveDegradationMap(null), {
    head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0
  });
});
