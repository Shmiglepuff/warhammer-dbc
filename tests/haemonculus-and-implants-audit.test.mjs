import test from "node:test";
import assert from "node:assert/strict";

import { IMPLANT_LIBRARY } from "../module/constants/implants.mjs";
import { AELDARI_WEAPONS } from "../module/constants/aeldari-weapons.mjs";
import { MECHANICUM_WEAPONS } from "../module/constants/mechanicum-arsenal.mjs";
import { STATIC_TWIN_BY_NAME } from "../module/boot/weapon-twins.mjs";
import {
  implantMech,
  resolveImplantEffects,
  resolveImplantShieldStats,
  formatImplantAutoChips
} from "../module/constants/implant-mechanics.mjs";
import { resolveQualityChoiceSpec } from "../module/constants/quality.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { calculateDamageAbsorption } from "../module/combat/damage/absorption.mjs";
import { buildAttackProfile } from "../module/combat/attack/profile.mjs";
import { talentTestMods, talentAttackContext, talentRollFx, talentPsyFx } from "../module/constants/talent-mechanics.mjs";
import { getRegenerationRating, resolveRegenerationTick } from "../module/automation/combat/turn/regeneration.mjs";
import { buildEnhancedPsyOpposedData, rollDenyTheWitch } from "../module/automation/combat/chat-actions/psy-defense.mjs";
import { buildShieldData } from "../module/sheets/helpers/combat-gear.mjs";
import { unnaturalRating } from "../module/helpers/test.mjs";
import { registerImplantMechanics } from "../module/implants/boot.mjs";

registerImplantMechanics();

function libImplant(nameRe, category = null, overrides = {}) {
  const found = IMPLANT_LIBRARY.find(i =>
    nameRe.test(String(i.name || "")) && (!category || i.system?.category === category)
  );
  assert.ok(found, `Implant not found in IMPLANT_LIBRARY: ${nameRe} (${category || "any"})`);
  const copy = structuredClone(found);
  const { _installed = true, _bodySide = "", _techActive, quality, qualityVariant, ...rest } = overrides;
  if (quality) copy.system.quality = quality;
  if (qualityVariant !== undefined) copy.system.qualityVariant = qualityVariant;
  Object.assign(copy.system, rest);
  const flags = { "warhammer-dbc": {} };
  if (_installed) flags["warhammer-dbc"].installed = true;
  if (_bodySide) flags["warhammer-dbc"].bodySide = _bodySide;
  if (_techActive !== undefined) flags["warhammer-dbc"].techActive = _techActive;
  copy.flags = flags;
  copy.getFlag = (ns, k) => copy.flags?.[ns]?.[k];
  return copy;
}

function makeActor(items = [], overrides = {}) {
  const baseSys = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  for (const ck of Object.keys(baseSys.characteristics || {})) {
    baseSys.characteristics[ck].base = 40;
    baseSys.characteristics[ck].advance = 0;
  }
  baseSys.wounds = { value: 15, max: 15, critical: 0 };
  const sys = { ...baseSys, ...(overrides.system || {}) };
  if (overrides.characteristics) {
    for (const [k, v] of Object.entries(overrides.characteristics)) {
      sys.characteristics[k] = { ...(sys.characteristics[k] || {}), ...v };
    }
  }
  const normItems = items.map((it, idx) => {
    const { getFlag: _gf, ...plain } = it || {};
    const o = structuredClone(plain);
    o.id ??= `it-${idx + 1}`;
    o._id ??= o.id;
    o.getFlag = (ns, k) => o.flags?.[ns]?.[k];
    return o;
  });
  const col = Object.assign([...normItems], {
    contents: normItems,
    get: (id) => normItems.find(x => x.id === id || x._id === id) || null,
    filter: (fn) => normItems.filter(fn),
    some: (fn) => normItems.some(fn),
    find: (fn) => normItems.find(fn),
    map: (fn) => normItems.map(fn)
  });
  return {
    id: overrides.id || "act-1",
    name: overrides.name || "Тестовый Персонаж",
    type: "character",
    system: sys,
    items: col,
    flags: overrides.flags || {},
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
    async update(patch) {
      for (const [p, v] of Object.entries(patch || {})) {
        const parts = p.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ??= {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = v;
      }
    }
  };
}

test("Audit invariant: 100% of IMPLANT_LIBRARY (290/290) have IMPLANT_MECH entries and valid linked weapons", () => {
  const missingMech = [];
  const allWeaponNames = new Set([
    ...AELDARI_WEAPONS.map(w => w.name),
    ...MECHANICUM_WEAPONS.map(w => w.name)
  ]);

  for (const imp of IMPLANT_LIBRARY) {
    const mech = implantMech(imp.name, imp.system?.category);
    if (!mech) missingMech.push(`[${imp.system?.category}] ${imp.name}`);
    const linked = imp.system?.linkedWeapon;
    if (linked) {
      assert.ok(allWeaponNames.has(linked), `Linked weapon "${linked}" for "${imp.name}" missing from weapon libraries`);
      assert.equal(STATIC_TWIN_BY_NAME[imp.name], linked, `STATIC_TWIN_BY_NAME missing entry for "${imp.name}"`);
    }
  }
  assert.deepEqual(missingMech, [], `Implants missing IMPLANT_MECH:\n${missingMech.join("\n")}`);
});

test("Haemonculus implants (1–8): Biotic Resonator, Cellular Carapace, Electric Arc, Living Blood, Mental Citadel, Metabolic Engine, Myokinetic Fibers, Ossified Engine", async () => {
  // 1. Biotic Resonator
  const brCommon = libImplant(/Biotic Resonator/i, "bioimplant");
  const aBr = makeActor([brCommon]);
  prepareCharacterData(aBr);
  const unarmed = { name: "Безоружный удар", type: "weapon", system: { weaponClass: "melee", weaponType: "unarmed", damage: "1d5", damageType: "impact", penetration: 0, weaponProps: [] } };
  const sword   = { name: "Силовой Меч", type: "weapon", system: { weaponClass: "melee", weaponType: "power", damage: "1d10+5", damageType: "energy", penetration: 5, weaponProps: [] } };
  const brUnarmedFx = talentRollFx({ actor: aBr, weapon: unarmed, isMelee: true, props: [], toggles: [] });
  assert.ok(brUnarmedFx.props.some(p => p.key === "concussive" && p.rating === 1));
  assert.ok(brUnarmedFx.props.some(p => p.key === "resonant"));

  const brBest = libImplant(/Biotic Resonator/i, "bioimplant", { quality: "best", qualityVariant: "v0" });
  const aBrBest = makeActor([brBest]);
  prepareCharacterData(aBrBest);
  const brCtx = talentAttackContext(aBrBest, sword, { isMelee: true });
  assert.ok(brCtx.toggles.some(t => t.key === "imp-biotic-called"));
  const brBestFx = talentRollFx({ actor: aBrBest, weapon: sword, isMelee: true, props: [], toggles: ["imp-biotic-called"] });
  assert.ok(brBestFx.props.some(p => p.key === "concussive" && p.rating === 2), "Best #1 upgrades Concussive to 2");
  assert.equal(brBestFx.bonusDice, 1, "Best called melee shot adds +1d10");

  // 2. Cellular Carapace: ×2 T.b physical soak (NOT Fatigue!), Regeneration (2), Best #1 toggle +8 AP, Best #3 +20 Stealth
  const cc = libImplant(/Cellular Carapace/i, "bioimplant", { quality: "best", qualityVariant: "v0,v2", _techActive: true });
  const aCc = makeActor([cc], { characteristics: { t: { base: 50, advance: 0 }, wp: { base: 40, advance: 0 } } });
  prepareCharacterData(aCc);
  assert.equal(aCc.system.characteristics.t.bonus, 5, "Base T.b stays 5");
  assert.equal(aCc.system.fatigue.max, 9, "Fatigue threshold uses base T.b (5) + W.b (4), NOT doubled");
  assert.equal(aCc.system.absorption.toughnessBonus, 10, "Physical damage soak T.b doubled to 10");
  assert.equal(aCc.system.absorption.armorOnly.body, 8, "Best #1 active toggle adds +8 AP");
  assert.equal(getRegenerationRating(aCc), 2, "Cellular Carapace grants Regeneration (2)");
  const ccDmg = calculateDamageAbsorption(aCc, { rawDamage: 22, penetration: 0, damageType: "impact", hitLocation: "Торс" });
  assert.equal(ccDmg.totalAbsorption, 18, "8 AP + 10 doubled T.b = 18 total soak");
  const ccStealth = talentTestMods(aCc, { skillKey: "stealth", charKey: "ag" });
  assert.ok(ccStealth.some(m => m.key === "imp-cc-mimicry" && m.mod === 20 && m.auto));

  // 3. Electric Arc: unarmed Arc + Shocking; Best #2 adds Pen 4, Arc 8/2d10, Haywire (0)
  const ea = libImplant(/Electric Arc/i, "bioimplant", { quality: "best", qualityVariant: "v1" });
  const aEa = makeActor([ea], { characteristics: { t: { base: 50, advance: 0 } } });
  prepareCharacterData(aEa);
  const eaFx = talentRollFx({ actor: aEa, weapon: unarmed, isMelee: true, props: [], toggles: [] });
  assert.ok(eaFx.props.some(p => p.key === "arc" && p.rating === 8));
  assert.ok(eaFx.props.some(p => p.key === "shocking"));
  assert.ok(eaFx.props.some(p => p.key === "haywire" && p.rating === 0));
  assert.equal(eaFx.pen, 4);

  // 4. Living Blood: bleed immunity, Best #1 +floor(T.b/2) AP, Best #3 halves E(Fl) post-soak
  const lb = libImplant(/Living Blood/i, "bioimplant", { quality: "best", qualityVariant: "v0,v2" });
  const aLb = makeActor([lb], { characteristics: { t: { base: 50, advance: 0 } } });
  prepareCharacterData(aLb);
  assert.equal(aLb.system.implantImmuneBleeding, true);
  assert.equal(aLb.system.absorption.armorOnly.body, 2, "Best #1 adds floor(5/2) = +2 AP");
  const lbFire = calculateDamageAbsorption(aLb, { rawDamage: 16, penetration: 0, damageType: "energy", subtype: "Fl", hitLocation: "Торс" });
  // raw 16 - (2 AP + 5 T.b = 7) = 9 -> halved ceil = 5!
  assert.equal(lbFire.netDamage, 5, "Best #3 halves post-soak E(Fl) damage (9 -> 5)");

  // 5. Mental Citadel: blocks psy, +30 W, Best.Q counts as Psychic Hood with +30 W in Deny the Witch
  const mc = libImplant(/Mental Citadel/i, "bioimplant", { quality: "best" });
  const aMc = makeActor([mc], { characteristics: { wp: { base: 45, advance: 0 } } });
  prepareCharacterData(aMc);
  assert.equal(aMc.system.implantBlocksPsy, true);
  assert.equal(aMc.system.implantGrantsPsychicHood, true);
  const mcOpp = buildEnhancedPsyOpposedData(aMc, { charKey: "wp", isPsyPower: true });
  assert.equal(mcOpp.hasPsychicHood, true);
  assert.equal(mcOpp.threshold, 75, "WP 45 + 30 Mental Citadel = 75");
  const denyRes = await rollDenyTheWitch(aMc, { casterDeg: 2, casterThr: 50, consumeReaction: false, silent: true, rollFn: async () => ({ total: 20, roll: null }) });
  assert.equal(denyRes.ok, true);
  assert.equal(denyRes.denied, true, "Best.Q Mental Citadel enables Deny the Witch with +30 W");

  // 6. Metabolic Engine: Unnatural S(+2) / Best (+4), toggle surge +4 SPD and +30 S
  const me = libImplant(/Metabolic Engine/i, "bioimplant", { quality: "best", _techActive: true });
  const aMe = makeActor([me], { characteristics: { s: { base: 40, advance: 0 } } });
  prepareCharacterData(aMe);
  assert.equal(aMe.system.characteristics.s.total, 70, "Base 40 + 30 surge = 70 S");
  assert.equal(unnaturalRating(aMe, "s"), 4, "Best.Q Unnatural S (+4)");
  assert.equal(aMe.system.traitSpeedMod, 4, "Surge adds +4 SPD");

  // 7. Myokinetic Fibers: Unnatural S(+4/+6), +20/+30 A, +3 SPD, melee Flexible
  const mf = libImplant(/Myokinetic Fibers/i, "bioimplant", { quality: "best" });
  const aMf = makeActor([mf]);
  prepareCharacterData(aMf);
  assert.equal(unnaturalRating(aMf, "s"), 6);
  assert.equal(aMf.system.characteristics.ag.total, 70);
  assert.equal(aMf.system.traitSpeedMod, 3);
  assert.ok(talentRollFx({ actor: aMf, weapon: sword, isMelee: true, props: [], toggles: [] }).props.some(p => p.key === "flexible"));

  // 8. Ossified Engine: +3 T.b soak + Protective (T.b) even unarmored; Best #2 Unnatural T (+2 heavy armor / +4 unarmored)
  const oe = libImplant(/Ossified Engine/i, "bioimplant", { quality: "best", qualityVariant: "v1,v2" });
  const aOeUnarmored = makeActor([oe], { characteristics: { t: { base: 40, advance: 0 } } });
  prepareCharacterData(aOeUnarmored);
  assert.equal(unnaturalRating(aOeUnarmored, "t"), 4, "Unarmored Best #2 grants Unnatural T (+4)");
  assert.equal(aOeUnarmored.system.characteristics.t.bonus, 8, "T 40 -> 4 + 4 Unnatural = 8 T.b");
  assert.equal(aOeUnarmored.system.fieldProtective, 8, "Protective (T.b) = 8");
  assert.equal(aOeUnarmored.system.absorption.armorOnly.body, 2, "Best #3 Calcium Armor +2 AP");
  const oeSoak = calculateDamageAbsorption(aOeUnarmored, { rawDamage: 25, penetration: 0, damageType: "impact", hitLocation: "Торс" });
  // 2 AP + (8 + 3 = 11 T.b) + 8 Protective = 21 soak -> 4 net damage
  assert.equal(oeSoak.totalAbsorption, 21);
  assert.equal(oeSoak.netDamage, 4);

  const heavyArmor = {
    id: "arm-heavy", name: "Силовая Броня", type: "armor",
    system: { equipped: true, armorType: "power", head: 8, body: 10, leftArm: 8, rightArm: 8, leftLeg: 8, rightLeg: 8 }
  };
  const aOeArmored = makeActor([oe, heavyArmor], { characteristics: { t: { base: 40, advance: 0 } } });
  prepareCharacterData(aOeArmored);
  assert.equal(unnaturalRating(aOeArmored, "t"), 2, "With armor > 3 AP, Best #2 grants Unnatural T (+2)");
});

test("Haemonculus implants (9–15): Somatic Arsenal, Auramite Enhancement, Bio-Forge, Bio-Smelter, Flesh Sculptor, Genome Archive, Null Parasite", async () => {
  // 9. Somatic Arsenal: 4-profile linked weapon, +10 WS, Best.Q Reinforced + Power Field
  const sa = libImplant(/Somatic Arsenal/i, "bioimplant", { quality: "best" });
  assert.equal(sa.system.linkedWeapon, "Соматический Арсенал (биооружие)");
  const saWeapon = AELDARI_WEAPONS.find(w => w.name === "Соматический Арсенал (биооружие)");
  assert.ok(saWeapon);
  assert.equal(saWeapon.system.profiles.length, 3, "Main profile (Монокогти) + 3 extra profiles = 4 modes");
  const aSa = makeActor([sa, saWeapon]);
  prepareCharacterData(aSa);
  const saAtk = talentAttackContext(aSa, saWeapon, { isMelee: true });
  assert.ok(saAtk.hit.some(h => h.key === "imp-somatic-ws" && h.mod === 10 && h.auto), "Somatic Arsenal grants +10 WS");
  const saRoll = talentRollFx({ actor: aSa, weapon: saWeapon, isMelee: true, props: [], toggles: [] });
  assert.ok(saRoll.props.some(p => p.key === "reinforced"));
  assert.ok(saRoll.props.some(p => p.key === "powerField"));

  // 10. Auramite Enhancement Best #1: +4 AP all zones + superAP 2/3/2/2
  const ae = libImplant(/Auramite Enhancement/i, "bioimplant", { quality: "best", qualityVariant: "v0" });
  const aAe = makeActor([ae]);
  prepareCharacterData(aAe);
  assert.equal(unnaturalRating(aAe, "s"), 6);
  assert.equal(unnaturalRating(aAe, "t"), 7);
  assert.equal(unnaturalRating(aAe, "ag"), 3);
  assert.equal(aAe.system.absorption.armorOnly.body, 4);
  assert.deepEqual(aAe.system.absorption.superAP, { head: 2, body: 3, leftArm: 2, rightArm: 2, leftLeg: 2, rightLeg: 2 });
  const aeHit = calculateDamageAbsorption(aAe, { rawDamage: 20, penetration: 3, damageType: "rending", hitLocation: "Торс" });
  // Pen 3 <= superAP 3 -> rawDamage halved 20 -> 10!
  assert.equal(aeHit.rawDamage, 10, "SuperAP 3 on body halves rawDamage when Pen <= 3");

  // 11. Bio-Forge: +30 Medicae / Chymistry
  const bf = libImplant(/Bio-Forge/i, "bioimplant");
  const aBf = makeActor([bf]);
  prepareCharacterData(aBf);
  assert.ok(talentTestMods(aBf, { skillKey: "medicae", charKey: "int" }).some(m => m.mod === 30));

  // 12. Bio-Smelter: unarmed +8 Pen, Flame, energy; Best #2 +4 AP & E(Fl) immunity
  const bs = libImplant(/Bio-Smelter/i, "bioimplant", { quality: "best", qualityVariant: "v1" });
  const bsSpec = resolveQualityChoiceSpec(bs);
  assert.ok(bsSpec && bsSpec.options.length === 3, "Bio-Smelter Best.Q parses all 3 numbered variants despite '+' syntax");
  const aBs = makeActor([bs]);
  prepareCharacterData(aBs);
  const unarmed = { id: "u1", name: "Безоружный удар", type: "weapon", system: { weaponClass: "melee", weaponType: "unarmed", damage: "1d5", damageType: "impact", penetration: 0, weaponProps: [] } };
  const prof = buildAttackProfile(aBs, unarmed, "melee", {});
  assert.equal(prof.effDmgType, "energy", "Bio-Smelter converts unarmed damage type to energy");
  assert.equal(prof.effPen0 + prof.tfx.pen, 8, "Bio-Smelter adds +8 Pen to unarmed");
  assert.ok(prof.wProps.some(p => p.key === "flame"), "Bio-Smelter adds Flame to unarmed");
  assert.equal(aBs.system.absorption.armorOnly.body, 4, "Best #2 adds +4 AP");
  const fireHit = calculateDamageAbsorption(aBs, { rawDamage: 30, penetration: 10, damageType: "energy", subtype: "Fl", hitLocation: "Торс" });
  assert.equal(fireHit.netDamage, 0, "Best #2 grants full immunity to E(Fl)");

  // 13–14. Flesh Sculptor & Genome Archive: IMPLANT_MECH & Best.Q picker
  const fs = libImplant(/Flesh Sculptor/i, "bioimplant", { quality: "best" });
  assert.equal(resolveQualityChoiceSpec(fs)?.options.length, 3);
  assert.ok(implantMech("Genome Archive / Геномный Архив", "bioimplant"));

  // 15. Null Parasite: Pariah (isBlank = true, auto-nullifies psy, blocks psy)
  const np = libImplant(/Null Parasite/i, "bioimplant");
  const aNp = makeActor([np]);
  prepareCharacterData(aNp);
  assert.equal(aNp.system.isBlank, true);
  assert.equal(aNp.system.implantPariah, true);
  assert.equal(aNp.system.implantBlocksPsy, true);
  assert.equal(buildEnhancedPsyOpposedData(aNp, { charKey: "wp", isPsyPower: true }).autoNullify, true);
});

test("Drukhari bioimplants, Scourge & quality variant fixes", () => {
  // Shock-Absorbing Muscles Good.Q choice: v0 removes SPD penalty, v1 removes Init penalty
  const samV0 = libImplant(/Shock-Absorbing Muscles/i, "bioimplant", { quality: "good", qualityVariant: "v0" });
  const samV1 = libImplant(/Shock-Absorbing Muscles/i, "bioimplant", { quality: "good", qualityVariant: "v1" });
  assert.equal(resolveImplantEffects(samV0).speedMod, 0);
  assert.equal(resolveImplantEffects(samV0).initMod, -3);
  assert.equal(resolveImplantEffects(samV1).speedMod, -2);
  assert.equal(resolveImplantEffects(samV1).initMod, 0);

  // Agony Pump Best #1 adds +T.b to Drukhari Pain Points max
  const agony = libImplant(/Agony Pump/i, "bioimplant", { quality: "best", qualityVariant: "v0" });
  const aDrukh = makeActor([agony], { system: { race: "drukhari" }, characteristics: { t: { base: 50, advance: 0 }, wp: { base: 40, advance: 0 } } });
  prepareCharacterData(aDrukh);
  assert.equal(aDrukh.system.fate.max, 4 + 5, "Drukhari Pain max = W.b (4) + Agony Pump Best #1 T.b (5) = 9");

  // Speeding Muscles Best #2 replaces +4 with +8 (NOT +12!)
  const sm = libImplant(/Speeding Muscles/i, "bioimplant", { quality: "best", qualityVariant: "v1" });
  assert.equal(resolveImplantEffects(sm).initMod, 8);

  // Hydraulic Muscles Best #3 upgrades Unnatural S to 6
  const hm = libImplant(/Hydraulic Muscles/i, "bioimplant", { quality: "best", qualityVariant: "v2" });
  assert.equal(resolveImplantEffects(hm).charBonuses.s, 6);

  // Toxic Skin & Warp Eye Poor.Q
  assert.equal(resolveImplantEffects(libImplant(/Toxic Skin/i, "bioimplant")).charValueBonuses.ag, -5);
  assert.equal(resolveImplantEffects(libImplant(/Toxic Skin/i, "bioimplant", { quality: "poor" })).charValueBonuses.ag, -10);
  assert.deepEqual(resolveImplantEffects(libImplant(/Warp Eye/i, "bioimplant", { quality: "poor" })).charValueBonuses, { wp: -10, bs: -5 });

  // Heat-Resistant Feathers & Sandhide elemental soak
  const hrf = libImplant(/Heat-Resistant Feathers/i, "bioimplant");
  const sand = libImplant(/Sandhide/i, "bioimplant", { quality: "good" });
  const aEl = makeActor([hrf, sand]);
  prepareCharacterData(aEl);
  assert.equal(aEl.system.absorption.vsType.energy, 2);
  assert.equal(aEl.system.absorption.vsSub.Fl, 4);
  assert.equal(aEl.system.absorption.vsSub.Ls, 6);

  // Sanguine Mantle Best #2 grants 1–25/5 warp dome shield
  const smant = libImplant(/Sanguine Mantle/i, "bioimplant", { quality: "best", qualityVariant: "v1" });
  const smSh = resolveImplantShieldStats(smant);
  assert.equal(smSh?.ratingMax, 25);
  assert.equal(smSh?.overloadThreshold, 5);
  const aSm = makeActor([smant]);
  prepareCharacterData(aSm);
  assert.equal(buildShieldData(aSm).gearForcefields.length, 1);

  // Psi-Amplifier (Drukhari bio) ePR & phenMod
  const paCommon = libImplant(/Psi-Amplifier/i, "bioimplant", { quality: "common" });
  const aPa = makeActor([paCommon]);
  prepareCharacterData(aPa);
  const pfx = talentPsyFx(aPa, { name: "Test" }, { mode: "normal" });
  assert.equal(pfx.ePR, 1);
  assert.equal(pfx.phenMod, 15);
  assert.equal(pfx.perilsMod, 5);

  const paBest = libImplant(/Psi-Amplifier/i, "bioimplant", { quality: "best", qualityVariant: "v0,v2" });
  const aPaBest = makeActor([paBest]);
  prepareCharacterData(aPaBest);
  const pfxB = talentPsyFx(aPaBest, { name: "Test" }, { mode: "normal" });
  assert.equal(pfxB.ePR, 2);
  assert.equal(pfxB.phenMod, -10);

  // Ink Parasite implantation subtype picker & runtime effect
  const ink = libImplant(/Ink Parasite/i, "bioimplant", { quality: "common", qualityVariant: "v0" });
  const inkChoice = resolveQualityChoiceSpec(ink);
  assert.ok(inkChoice && inkChoice.options.length >= 10, "Ink Parasite exposes subtype options");
  assert.equal(resolveImplantEffects(ink).apAll, 1, "Защитная subtype adds +1 AP all zones");

  // Hollow Bones + Modified Muscles I(Cr) crit modifier
  const hb = libImplant(/Hollow Bones/i, "bioimplant");
  const aHb = makeActor([hb]);
  prepareCharacterData(aHb);
  assert.equal(aHb.system.absorption.hollowBonesCritMod, 3);
  const mm = libImplant(/Modified Muscles/i, "bioimplant");
  const aHbMm = makeActor([hb, mm]);
  prepareCharacterData(aHbMm);
  assert.equal(aHbMm.system.absorption.hollowBonesCritMod, 1, "Modified Muscles reduces Hollow Bones I(Cr) crit penalty from +3 to +1");
});

test("Core, Psybernetics, Skitarii, Wraithbone & Necrodermal implant fixes + uninstalled gate", async () => {
  // Neuroconnector Crown: Poor -10 I/F, Power Armor Ag penalty reduced & MaxAg raised
  const crownPoor = libImplant(/Neuroconnector Crown/i, "cybernetic", { quality: "poor" });
  assert.deepEqual(resolveImplantEffects(crownPoor).charValueBonuses, { int: -10, fel: -10 });

  const crownBest = libImplant(/Neuroconnector Crown/i, "cybernetic", { quality: "best" });
  const pArmor = {
    id: "pa1", name: "Силовая Броня", type: "armor",
    system: { equipped: true, armorType: "power", agPenalty: 20, maxAgility: 45, head: 8, body: 10, leftArm: 8, rightArm: 8, leftLeg: 8, rightLeg: 8 }
  };
  const aCrown = makeActor([crownBest, pArmor], { characteristics: { ag: { base: 70, advance: 0 } } });
  prepareCharacterData(aCrown);
  assert.equal(aCrown.system.armorCharBonus.ag, -5, "Power armor agPenalty 20 reduced by 15 (Best.Q Crown) -> -5");
  assert.equal(aCrown.system.armorMaxAg, 60, "Power armor maxAgility 45 raised by +15 -> 60");

  // Aether Veins: 1 sustained power free + -10 push phenomena
  const av = libImplant(/Aether Veins/i, "psybernetic");
  const susPow = { id: "p1", name: "Железная Рука", type: "psychicPower", system: { isSustained: true, sustainCost: 1 } };
  const aAv = makeActor([av, susPow], { system: { isPsyker: true, psyker: { rating: 4, currentRating: 4, sustain: 0, class: "bound" } } });
  prepareCharacterData(aAv);
  assert.equal(aAv.system.psyker.currentRating, 4, "Aether Veins absorbs 1 sustained power cost");
  assert.equal(talentPsyFx(aAv, susPow, { mode: "push" }).phenMod, -10, "Aether Veins grants -10 push phenomena");

  // Embedded Refractor quality scaling
  assert.deepEqual(
    { r: resolveImplantShieldStats(libImplant(/Embedded Refractor/i, "mechOther", { quality: "poor" })).ratingMax, o: resolveImplantShieldStats(libImplant(/Embedded Refractor/i, "mechOther", { quality: "poor" })).overloadThreshold },
    { r: 35, o: 20 }
  );
  assert.deepEqual(
    { r: resolveImplantShieldStats(libImplant(/Embedded Refractor/i, "mechOther", { quality: "best" })).ratingMax, o: resolveImplantShieldStats(libImplant(/Embedded Refractor/i, "mechOther", { quality: "best" })).overloadThreshold },
    { r: 45, o: 1 }
  );

  // Blessed Autosimulacra: Regeneration (1), Good +20 T, Best Regeneration (2)
  const baGood = libImplant(/Blessed Autosimulacra/i, "skitarii", { quality: "good" });
  const aBa = makeActor([baGood], { system: { wounds: { value: 10, max: 15, critical: 0 } } });
  prepareCharacterData(aBa);
  assert.equal(getRegenerationRating(aBa), 1);
  const regTick = await resolveRegenerationTick(aBa, { dryRun: true, rollFn: async () => ({ total: 55, roll: null }) });
  assert.equal(regTick.threshold, 60, "Base T 40 + Good.Q Autosimulacra +20 = 60");
  assert.equal(regTick.success, true);

  // Cage of Elder Taxiarch: passive -2 / Best -3; active toggle doubles to -4 / -6
  const cageBest = libImplant(/Cage of Elder Taxiarch/i, "mechOther", { quality: "best", _techActive: true });
  const aCage = makeActor([cageBest]);
  prepareCharacterData(aCage);
  assert.equal(aCage.system.absorption.haywireReduce, 6);

  // Eldar Wraithbone Bionic Arm: +2 Warp soak on that limb
  const wbArm = libImplant(/Eldar Wraithbone Bionic Arm/i, "bionic", { _bodySide: "right" });
  const aWb = makeActor([wbArm], { characteristics: { wp: { base: 50, advance: 0 } } });
  prepareCharacterData(aWb);
  const warpArmHit = calculateDamageAbsorption(aWb, { rawDamage: 12, penetration: 0, damageType: "energy", warpSoak: true, hitLocation: "П. Рука" });
  assert.equal(warpArmHit.totalAbsorption, 7, "WP.b (5) + Wraithbone Arm (+2) = 7 Warp soak");
  const warpBodyHit = calculateDamageAbsorption(aWb, { rawDamage: 12, penetration: 0, damageType: "energy", warpSoak: true, hitLocation: "Торс" });
  assert.equal(warpBodyHit.totalAbsorption, 5, "Torso does not get Wraithbone Arm bonus");

  // Uninstalled gate: stowed Haemonculus implants give ZERO bonuses
  const stowedCarapace = libImplant(/Cellular Carapace/i, "bioimplant", { _installed: false });
  const stowedNull = libImplant(/Null Parasite/i, "bioimplant", { _installed: false });
  const aStowed = makeActor([stowedCarapace, stowedNull]);
  prepareCharacterData(aStowed);
  assert.equal(getRegenerationRating(aStowed), 0);
  assert.equal(aStowed.system.absorption.tbMult, 1);
  assert.equal(Boolean(aStowed.system.isBlank), false);
  assert.ok(formatImplantAutoChips(libImplant(/Ossified Engine/i, "bioimplant")).some(c => /Protective \(T\.b\)/.test(c)));
});
