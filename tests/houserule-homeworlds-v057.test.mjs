import test from "node:test";
import assert from "node:assert/strict";

import {
  HOMEWORLDS, HOMEWORLD_BY_KEY, homeworldByKey, actorHomeworldKey,
  hasHomeworld, parseFriendlyLoreSpecs, resolveHomeworldEffects
} from "../module/constants/homeworlds.mjs";
import { HOUSERULE_KEYS, isHomeworldsEnabled } from "../module/helpers/houserules.mjs";
import { SETTING_MAP, SETTINGS_PRESETS } from "../module/apps/settings/schema.mjs";
import {
  prepareCharacterData, feudalCarryBonusForActor, miningFatigueThreshold, fatiguePenaltyForActor
} from "../module/data/derived/character.mjs";
import {
  applyFeralOldWays, fortressRangedHatredMods, deathWorldNoSurprise
} from "../module/combat/attack/profile.mjs";
import { warzoneHitLocShiftNote, deathWorldSurpriseCardNote } from "../module/combat/attack/card-builder.mjs";
import { applyScholaWillpowerHalving, homeworldTestMods } from "../module/sheets/character/rolls.mjs";
import {
  homeworldSuppressionBonus, homeworldShockTraumaNote, homeworldFearFailureNotes
} from "../module/sheets/character/sanity.mjs";
import { shrineWorldSavedPoint, CEMETERY_FEAR_ABILITY } from "../module/apps/infamy-points.mjs";
import {
  isResearchFriendlyLore, isDaemonPsyniscienceLocked, isPsyniscienceRankBlocked, skillAffinityCat
} from "../module/constants/advancement.mjs";
import { homeworldMinionLoyaltyBonus, effectiveMinionLoyalty } from "../module/automation/apps/minion-manager.mjs";

test("v0.5.7 Homeworlds Catalog & Settings: all 26 Derbius homeworlds, toggle, presets & effect resolver", () => {
  assert.equal(HOMEWORLDS.length, 26);
  assert.equal(Object.keys(HOMEWORLD_BY_KEY).length, 26);
  assert.equal(HOUSERULE_KEYS.homeworlds, "hrHomeworlds");
  assert.equal(isHomeworldsEnabled(), false);
  assert.equal(isHomeworldsEnabled(true), true);
  assert.ok(SETTING_MAP.hrHomeworlds);
  assert.equal(SETTINGS_PRESETS.houserules.find(p => p.id === "hr-core").values.hrHomeworlds, false);
  assert.equal(SETTINGS_PRESETS.houserules.find(p => p.id === "hr-all").values.hrHomeworlds, true);

  assert.equal(homeworldByKey("Дикий").key, "feral");
  assert.equal(homeworldByKey("Схола Прогениум").key, "schola");

  // Every homeworld resolves cleanly with exact ±3 stats (or +3/+3/-3 after choice on schola)
  for (const hw of HOMEWORLDS) {
    const res = resolveHomeworldEffects(hw.key === "schola" ? { key: "schola", statPick: "bs" } : hw.key);
    assert.equal(res.entry.key, hw.key);
    const vals = Object.values(res.chars);
    assert.equal(vals.filter(v => v === 3).length, 2, `${hw.key} should have two +3 stats`);
    assert.equal(vals.filter(v => v === -3).length, 1, `${hw.key} should have one -3 stat`);
    assert.ok(res.traits.length >= 1, `${hw.key} should emit at least its homeworld feature trait`);
  }

  // Specific multi-choice / special worlds
  const forgeRes = resolveHomeworldEffects({ key: "forge", optionId: "loreTech" });
  assert.deepEqual(forgeRes.skills, ["Common Lore (Tech)+10"]);
  assert.equal(forgeRes.unresolved.length, 0);

  const penalRes = resolveHomeworldEffects({ key: "penal", skillPick: "Forbidden Lore (Underworld)", talentPick: "Peer (Pirates)" });
  assert.ok(penalRes.skills.includes("Common Lore (Crime)") && penalRes.skills.includes("Scrutiny") && penalRes.skills.includes("Forbidden Lore (Underworld)"));
  assert.deepEqual(penalRes.talents, ["Peer (Pirates)"]);

  const agriRes = resolveHomeworldEffects("agri");
  assert.equal(agriRes.wounds, 2);
  assert.ok(agriRes.traits.some(t => /Brutal Charge/i.test(t.name) && t.rating === 2));

  const cardChaos = resolveHomeworldEffects({ key: "cardinal", optionId: "chaos" });
  assert.equal(cardChaos.infBonus, 3);
  assert.ok(cardChaos.skills.includes("Common Lore (Chaos)") && cardChaos.skills.includes("Linguistics (Chaos Glyphs)"));

  const fortRes = resolveHomeworldEffects({ key: "fortress", customSpec: "Орки" });
  assert.deepEqual(fortRes.talents, ["Hatred (Орки)"]);

  const daemonRes = resolveHomeworldEffects({ key: "daemon", corRollVal: 7 });
  assert.equal(daemonRes.cor, 7);
  assert.equal(daemonRes.psyniscienceLock, true);
  assert.ok(daemonRes.skills.includes("Psyniscience"));
});

test("v0.5.7 Homeworlds Derived & Combat Mechanics: Feudal, Mining, Feral, Fortress, Death & Warzone", () => {
  const mkActor = (hwId, extra = {}, items = []) => ({
    type: "character",
    system: {
      race: "human",
      bio: { homeworldId: hwId, homeworld: "", ...extra.bio },
      characteristics: { ws: { base: 30 }, bs: { base: 35 }, s: { base: 40 }, t: { base: 40 }, ag: { base: 40 }, int: { base: 40 }, per: { base: 35 }, wp: { base: 40 }, fel: { base: 30 } },
      wounds: { value: 12, max: 12 }, fatigue: { value: extra.fatigue ?? 0, max: 8 },
      corruption: { value: 0 }, insanity: { value: 0 }, fate: { value: 2, max: 2, base: 2 },
      ...extra.sys
    },
    items
  });

  // Feudal carry capacity (+1 S.b)
  const baseActor = mkActor("");
  const feudalActor = mkActor("feudal");
  prepareCharacterData(baseActor);
  prepareCharacterData(feudalActor);
  assert.equal(feudalCarryBonusForActor(feudalActor), 1);
  assert.ok(feudalActor.system.encumbrance.max > baseActor.system.encumbrance.max);
  assert.equal(actorHomeworldKey(feudalActor), "feudal");
  assert.equal(feudalActor.system.homeworldName, "Феодальный");
  assert.equal(feudalActor.system.bio.homeworld, "", "prepareCharacterData must not mutate persisted bio.homeworld");

  // Mining fatigue threshold = T.b (4)
  const miningLow = mkActor("mining", { fatigue: 3 });
  const miningAt = mkActor("mining", { fatigue: 4 });
  prepareCharacterData(miningLow);
  prepareCharacterData(miningAt);
  assert.equal(miningFatigueThreshold(miningLow, 4), 4);
  assert.equal(miningLow.system.fatigue.penaltyThreshold, 4);
  assert.equal(fatiguePenaltyForActor(miningLow, "ws"), 0, "Mining ignores fatigue penalties below T.b");
  assert.equal(fatiguePenaltyForActor(miningAt, "ws"), -10, "Mining takes -10 once fatigue reaches T.b");

  // Feral World: Primitive -> Proven (3)
  const feralActor = mkActor("feral");
  const props = [{ key: "primitive", rating: 0, rating2: 0 }, { key: "unbalanced", rating: 0, rating2: 0 }];
  const feralRes = applyFeralOldWays(props, feralActor);
  assert.equal(feralRes.applied, true);
  assert.equal(props.some(p => p.key === "primitive"), false);
  assert.equal(props.find(p => p.key === "proven")?.rating, 3);

  // Fortress World: Hatred applies to Ranged BS
  const fortressActor = mkActor("fortress", {}, [{ type: "talent", name: "Hatred (Орки)", system: { specialization: "Орки" } }]);
  const fortMods = fortressRangedHatredMods(fortressActor, false);
  assert.equal(fortMods.length, 1);
  assert.equal(fortMods[0].value, 10);
  assert.equal(fortressRangedHatredMods(fortressActor, true).length, 0);

  // Death World: no +30 Surprise bonus
  const deathTarget = mkActor("death");
  assert.equal(deathWorldNoSurprise(deathTarget), true);
  assert.match(deathWorldSurpriseCardNote([deathTarget], true), /Паранойя Выжившего/);

  // Warzone: ±A.b hit location shift note on single attack
  const warzoneActor = mkActor("warzone");
  prepareCharacterData(warzoneActor);
  assert.match(warzoneHitLocShiftNote(warzoneActor, { hit: true, rofMode: "single", hitsCount: 1 }), /±4/);
  assert.equal(warzoneHitLocShiftNote(warzoneActor, { hit: true, rofMode: "full", hitsCount: 3 }), "");
});

test("v0.5.7 Homeworlds Rolls, Sanity, Infamy, Advancement & Minions: Schola, Garden, Pleasure, Hellforge, Shrine, Cemetery, Research, Daemon, Highborn", () => {
  // Schola Progenium: halve penalties to W tests
  const schola = { system: { bio: { homeworldId: "schola" } }, items: [] };
  assert.deepEqual(applyScholaWillpowerHalving(schola, "wp", -30, -10), { modifier: -15, fatiguePenalty: -5, applied: true, saved: 20 });
  assert.deepEqual(applyScholaWillpowerHalving(schola, "wp", 20, 0), { modifier: 20, fatiguePenalty: 0, applied: false, saved: 0 });
  assert.deepEqual(applyScholaWillpowerHalving(schola, "ws", -30, -10), { modifier: -30, fatiguePenalty: -10, applied: false, saved: 0 });

  // Frontier, Hive, Highborn, Voidborn, Pleasure situational test mods
  assert.equal(homeworldTestMods({ system: { bio: { homeworldId: "frontier" } }, items: [] }, { skillKey: "techUse" }).length, 2);
  assert.equal(homeworldTestMods({ system: { bio: { homeworldId: "hive" } }, items: [] }, { skillKey: "navigation" })[0].mod, 20);
  assert.equal(homeworldTestMods({ system: { bio: { homeworldId: "highborn" } }, items: [] }, { skillKey: "command" })[0].mod, 5);
  assert.equal(homeworldTestMods({ system: { bio: { homeworldId: "pleasure" } }, items: [] }, { charKey: "t" })[0].mod, 10);

  // Garden, Pleasure, Hellforge, Cemetery sanity/fear helpers
  assert.equal(homeworldSuppressionBonus({ system: { bio: { homeworldId: "garden" } }, items: [] }), 10);
  assert.equal(homeworldSuppressionBonus({ system: { bio: { homeworldId: "pleasure" } }, items: [] }), 10);
  assert.match(homeworldShockTraumaNote({ system: { bio: { homeworldId: "garden" } }, items: [] }), /вдвое/);
  assert.equal(homeworldFearFailureNotes({ system: { bio: { homeworldId: "hellforge" } }, items: [] }).length, 1);
  assert.equal(homeworldFearFailureNotes({ system: { bio: { homeworldId: "cemetery" } }, items: [] }).length, 1);

  // Shrine World & Cemetery World Infamy hooks
  assert.equal(shrineWorldSavedPoint(1), true);
  assert.equal(shrineWorldSavedPoint(2), false);
  assert.equal(CEMETERY_FEAR_ABILITY.key, "cemeteryFearPass");

  // Research Station friendly Scholastic/Forbidden Lore specs
  const researchActor = {
    system: {
      race: "human",
      aptitudes: ["general"],
      bio: { homeworldId: "research", homeworldFriendlyLores: ["scholasticLore:Occult", "forbiddenLore:Warp"] }
    },
    items: []
  };
  assert.equal(parseFriendlyLoreSpecs(researchActor.system.bio.homeworldFriendlyLores).length, 2);
  assert.equal(isResearchFriendlyLore(researchActor, "scholasticLore", "Occult"), true);
  assert.equal(isResearchFriendlyLore(researchActor, "forbiddenLore", "Warp"), true);
  assert.equal(isResearchFriendlyLore(researchActor, "forbiddenLore", "Xenos"), false);
  assert.equal(skillAffinityCat(["intelligence", "knowledge"], new Set(["general"]), null, researchActor, { group: "scholasticLore", spec: "Occult" }), "ally");
  assert.equal(skillAffinityCat(["intelligence", "knowledge"], new Set(["general"]), null, researchActor, { group: "forbiddenLore", spec: "Xenos" }), "enemy");

  // Daemon World Psyniscience lock without Psyker trait
  const daemonNoPsy = { system: { isPsyker: false, bio: { homeworldId: "daemon", homeworldPsyniscienceLock: true } }, items: [] };
  const daemonWithPsy = { system: { isPsyker: true, bio: { homeworldId: "daemon", homeworldPsyniscienceLock: true } }, items: [] };
  assert.equal(isDaemonPsyniscienceLocked(daemonNoPsy), true);
  assert.equal(isPsyniscienceRankBlocked(daemonNoPsy, "psyniscience", "trained"), true);
  assert.equal(isPsyniscienceRankBlocked(daemonNoPsy, "psyniscience", "knows"), false);
  assert.equal(isDaemonPsyniscienceLocked(daemonWithPsy), false);
  assert.equal(isPsyniscienceRankBlocked(daemonWithPsy, "psyniscience", "trained"), false);

  // Highborn +10 Minion Loyalty
  const highborn = { system: { bio: { homeworldId: "highborn" } }, items: [] };
  assert.equal(homeworldMinionLoyaltyBonus(highborn), 10);
  assert.equal(hasHomeworld(highborn, "highborn"), true);
  assert.deepEqual(effectiveMinionLoyalty(highborn, { system: { loyalty: 45 } }), { base: 45, bonus: 10, total: 55 });
});
