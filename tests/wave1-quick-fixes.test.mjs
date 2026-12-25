import test from "node:test";
import assert from "node:assert/strict";

import { matchesAspectPath, missingAspectArmors } from "../module/constants/aspect-path.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { isActorPariah, buildEnhancedPsyOpposedData } from "../module/automation/combat/chat-actions/psy-defense.mjs";
import { showManifestDialog } from "../module/sheets/character/psy-dialog.mjs";
import { executePsychotest } from "../module/sheets/character/psy-execute.mjs";
import { LEGION_MIN, getLegionMin, getChapterGeneSeedMin } from "../module/constants/legion-geneseed-index.mjs";
import { resolveGeneMuts } from "../module/constants/gene-seed.mjs";
import { physiology, physioTestMods, betcherSpitData } from "../module/helpers/physiology.mjs";
import { TRAIT_LIBRARY } from "../module/constants/traits-library.mjs";
import { actorHasDigitalHatred, evaluateOpposedCyberHack } from "../module/helpers/noosphere-hacking.mjs";
import { isHostileTechMiracle, resolveTechCastPreview, computeTechUpkeepSummary } from "../module/helpers/tech-preview.mjs";
import { TECH_CURATED_OVERRIDES } from "../module/constants/tech-curated-overrides.mjs";
import { TECH_POWERS_LIBRARY } from "../module/constants/tech-powers-library.mjs";
import { evaluateTechEffects } from "../module/combat/tech-effects.mjs";
import { psySustainedTestModProvider } from "../module/combat/psy/providers.mjs";
import { AMMO_LIBRARY } from "../module/constants/ammo-library.mjs";
import { buildAttackProfile } from "../module/combat/attack/profile.mjs";
import { resolveAttackHit } from "../module/combat/attack/hit-roll.mjs";
import { _reloadWeapon } from "../module/combat/reload.mjs";
import { ownedTalents, talentAttackContext, talentRollFx, talentTestMods } from "../module/constants/talent-mechanics.mjs";
import { xenosKey, xenoOwned, xenosTestMods } from "../module/elite/xenos-passives.mjs";
import { computeExorcismBonus } from "../module/loyalists/corruption.mjs";
import { isEbonChaliceActor, computePrayerEffectBonus, PowerMixin } from "../module/sheets/character/powers.mjs";
import { hasHomeworld, applyCivilizedCorReduction, CIVILIZED_COR_NOTE } from "../module/constants/homeworlds.mjs";
import { maxAssistantsForActor, assistantOptionsForActor } from "../module/sheets/character/rolls.mjs";
import { homeworldMentalCorNote } from "../module/sheets/character/sanity.mjs";

function makeChar(sysOverrides = {}, items = []) {
  return {
    id: "actor-1",
    name: "Тестовый Персонаж",
    type: "character",
    system: {
      race: "human",
      subrace: "",
      alignment: "",
      archetype: "",
      paths: [],
      characteristics: {
        ws: { base: 40 }, bs: { base: 40 }, s: { base: 40 }, t: { base: 40 },
        ag: { base: 40 }, int: { base: 40 }, per: { base: 40 }, wp: { base: 40 },
        fel: { base: 40 }, inf: { base: 30 }
      },
      wounds: { value: 12, max: 12 },
      fatigue: { value: 0, max: 8 },
      corruption: { value: 0 },
      insanity: { value: 0 },
      fate: { value: 2, max: 2, base: 2 },
      psyker: { rating: 3, currentRating: 3, class: "bound", sustain: 0 },
      cognition: { value: 6, max: 6 },
      energy: { value: 4, max: 4 },
      bio: { homeworldId: "", homeworld: "" },
      conditions: {},
      ...sysOverrides
    },
    items,
    getFlag(_ns, _key) { return null; }
  };
}

test("1. aspect-path: matchesAspectPath reads real actor system.paths (as well as legacy aeldariPaths)", () => {
  const bansheeArmor = {
    type: "armor",
    name: "Броня Воющей Баньши",
    system: { equipped: true, properties: ["aspect"], propRatings: { aspect: "Воющие Баньши" } }
  };

  const realActor = makeChar({ race: "azuriane", paths: [{ key: "banshee", grade: "novice" }] }, [bansheeArmor]);
  assert.equal(matchesAspectPath(realActor, "Воющие Баньши"), true);
  assert.equal(missingAspectArmors(realActor).length, 0);

  const wrongPathActor = makeChar({ race: "azuriane", paths: [{ key: "scorpion", grade: "novice" }] }, [bansheeArmor]);
  assert.equal(matchesAspectPath(wrongPathActor, "Воющие Баньши"), false);
  assert.equal(missingAspectArmors(wrongPathActor).length, 1);

  const legacyActor = makeChar({ race: "azuriane", aeldariPaths: [{ key: "banshee", label: "Воющие Баньши" }] }, [bansheeArmor]);
  assert.equal(matchesAspectPath(legacyActor, "Воющие Баньши"), true);
});

test("2. armor-stats: prepareCharacterData passes alignment to computePathPassives for Path of Damnation whilePure", () => {
  const pureDamnation = makeChar({
    race: "azuriane",
    alignment: "",
    paths: [{ key: "damnation", grade: "master" }]
  });
  prepareCharacterData(pureDamnation);
  assert.equal(pureDamnation.system.corruption.limit, 125, "Pure actor on Path of Damnation (master) gets +25 corLimit");

  const chaosDamnation = makeChar({
    race: "azuriane",
    alignment: "slaanesh",
    paths: [{ key: "damnation", grade: "master" }]
  });
  prepareCharacterData(chaosDamnation);
  assert.equal(chaosDamnation.system.corruption.limit, 100, "Chaos-aligned actor loses whilePure +25 corLimit on Path of Damnation");

  const chaosLost = makeChar({
    race: "azuriane",
    alignment: "slaanesh",
    paths: [{ key: "damnation", grade: "lost" }]
  });
  prepareCharacterData(chaosLost);
  assert.equal(chaosLost.system.corruption.limit, 150, "Lost grade on Path of Damnation grants +50 corLimit even when corrupted");
});

test("3. Pariah: isActorPariah triggers autoNullify in psy-defense and blocks psy-dialog/psy-execute for subrace & trait", async () => {
  const naturalPariah = makeChar({ subrace: "pariah" });
  const traitPariah = makeChar({}, [{ type: "trait", name: "Pariah / Пария" }]);
  const untouchableBlank = makeChar({}, [{ type: "trait", name: "Untouchable / Неприкасаемый" }]);
  const harlequinShadowseer = makeChar(
    { race: "harlequin" },
    [{ type: "trait", name: "Untouchable / Неприкосновенные" }]
  );
  const normalHuman = makeChar();

  assert.equal(isActorPariah(naturalPariah), true);
  assert.equal(isActorPariah(traitPariah), true);
  assert.equal(isActorPariah(untouchableBlank), true);
  assert.equal(isActorPariah(harlequinShadowseer), false, "Harlequin soul-protection Untouchable trait is NOT Pariah blank");
  assert.equal(isActorPariah(normalHuman), false);

  assert.equal(buildEnhancedPsyOpposedData(naturalPariah, { isPsyPower: true }).autoNullify, true);
  assert.equal(buildEnhancedPsyOpposedData(traitPariah, { isPsyPower: true }).autoNullify, true);
  assert.equal(buildEnhancedPsyOpposedData(harlequinShadowseer, { isPsyPower: true }).autoNullify, false);

  // Verify psy-dialog and psy-execute block natural Pariah cleanly
  const prevUi = globalThis.ui;
  const errors = [];
  globalThis.ui = { notifications: { error: (m) => errors.push(m), warn: () => {} } };
  try {
    const fakePower = { id: "p1", name: "Молния", system: { discipline: "telekinesis" } };
    showManifestDialog({ actor: naturalPariah }, fakePower);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /Пария/i);

    await executePsychotest({ actor: traitPariah }, fakePower, { mode: "normal", path: "" });
    assert.equal(errors.length, 2);
    assert.match(errors[1], /Пария/i);
  } finally {
    globalThis.ui = prevUi;
  }
});

test("4. Legions & Gene-Seed: BR/RS in index, missing legion/chapter muts, and Red Scorpions betcherSpitData", () => {
  assert.equal(LEGION_MIN.BR.name, "Кровавые Вороны");
  assert.equal(LEGION_MIN.RS.name, "Красные Скорпионы");
  assert.equal(getLegionMin("BR").num, "BR");
  assert.equal(getLegionMin("RS").num, "RS");

  // IV Iron Warriors: +20 bionics/surgery
  const iv = resolveGeneMuts({ num: "IV" });
  assert.ok(iv.tests.some(t => t.skill === "medicae" && t.mod === 20));

  // IX Blood Angels: blood omophagea
  const ix = resolveGeneMuts({ num: "IX" });
  assert.ok(ix.tests.some(t => t.char === "int" && /крови/i.test(t.label)));

  // XII World Eaters: +30 vs mental disorders without Nails
  const xii = resolveGeneMuts({ num: "XII" });
  assert.ok(xii.tests.some(t => t.char === "wp" && t.mod === 30));

  // XV Thousand Sons: Wyrd psyker trait
  const xv = resolveGeneMuts({ num: "XV" });
  assert.ok(xv.traits.some(t => /Psyker|Вирд/i.test(t.name)));

  // XX Alpha Legion: taller Size 1 note
  const xx = resolveGeneMuts({ num: "XX" });
  assert.ok(xx.notes.some(n => /Оссмодула/i.test(n)));

  // BR Blood Ravens: Mucranoid and Betcher off
  const brActor = makeChar({ race: "astartes", geneSeed: { legion: "BR", chapter: "", lost: [] } });
  const brPhys = physiology(brActor);
  assert.equal(brPhys.has("mucranoid"), false);
  assert.equal(brPhys.has("betcher"), false);

  // RS Red Scorpions: hyperactive Betcher's Gland 1d10, Corrosive (4) + reroll
  const rsActor = makeChar({ race: "astartes", geneSeed: { legion: "RS", chapter: "", lost: [] } });
  const stdSpit = betcherSpitData();
  assert.equal(stdSpit.system.damage, "1d5");
  assert.equal(stdSpit.system.weaponProps.find(p => p.key === "corrosive").rating, 3);

  const rsSpit = betcherSpitData(rsActor);
  assert.equal(rsSpit.system.damage, "1d10");
  assert.equal(rsSpit.system.weaponProps.find(p => p.key === "corrosive").rating, 4);
  assert.match(rsSpit.system.special, /переброс/i);

  // Chapters: consortium, stardragons, blackdragons, deathspectres, destroyers, silverskulls
  assert.equal(resolveGeneMuts(getLegionMin("III"), getChapterGeneSeedMin("III", "consortium")).unnatural.int, 2);
  assert.ok(resolveGeneMuts(getLegionMin("X"), getChapterGeneSeedMin("X", "stardragons")).off.includes("betcher"));
  const bd = resolveGeneMuts(getLegionMin("XVIII"), getChapterGeneSeedMin("XVIII", "blackdragons"));
  assert.equal(bd.fireSoak, 8);
  assert.ok(bd.traits.some(t => /Natural Weapons/i.test(t.name)));
  const ds = resolveGeneMuts(getLegionMin("XIX"), getChapterGeneSeedMin("XIX", "deathspectres"));
  assert.ok(ds.off.includes("mucranoid") && ds.off.includes("betcher"));
  assert.ok(ds.tests.some(t => t.char === "wp" && /2×СУ/i.test(t.label)));
  const dest = resolveGeneMuts(getLegionMin("V"), getChapterGeneSeedMin("V", "destroyers"));
  assert.ok(dest.tests.some(t => t.char === "wp" && t.mod === -20));
  const destPure = resolveGeneMuts(getLegionMin("V"), getChapterGeneSeedMin("V", "destroyers"), { pureSeeded: true });
  assert.equal(destPure.tests.some(t => t.mod < 0), false, "Pure-seeded strips negative gene-seed test penalties");
  const ss = resolveGeneMuts(getLegionMin("XIII"), getChapterGeneSeedMin("XIII", "silverskulls"));
  assert.ok(ss.tests.some(t => t.skill === "medicae" && t.mod === 20));
  const ivActor = makeChar({ race: "astartes", geneSeed: { legion: "IV", chapter: "", lost: [] } });
  assert.ok(physioTestMods(ivActor, { skillKey: "medicae" }).some(m => m.mod === 20));
});

test("5. traits-library: mechanical effects aligned with races.mjs on Quick & Dead, Digitigrade, Sure Tread, Brute Physiology, Runt", () => {
  const byEn = (prefix) => TRAIT_LIBRARY.find(t => t.name.startsWith(prefix));

  const qd = byEn("The Quick and The Dead");
  assert.equal(qd.system.effects.initMod, 2);

  const dig = byEn("Digitigrade");
  assert.equal(dig.system.effects.speedMod, 1);

  const st = byEn("Sure Tread");
  assert.equal(st.system.effects.speedMod, -1);
  assert.match(st.system.description, /−1 SPD/);

  const bp = byEn("Brute Physiology");
  assert.equal(bp.system.effects.woundsBonus, 15);

  const runt = byEn("Runt");
  assert.equal(runt.system.effects.woundsBonus, -4);
});

test("6. Digital Hatred: -1 Cognition (min 0) on hostile Tech-Miracles & opposed hacks vs Hated targets, not on friendly or Process upkeep", () => {
  const techpriest = makeChar(
    { isTechpriest: true, skills: { techUse: { rank: "trained", total: 50 } } },
    [
      { type: "talent", name: "Digital Hatred / Цифровая Ненависть" },
      { type: "trait", name: "Mechanicum Implants / Импланты Механикум" }
    ]
  );
  assert.equal(actorHasDigitalHatred(techpriest), true);

  const hostileMiracle = {
    name: "Luminen Surge / Люминен Всплеск",
    miracleType: "standard",
    cognitionCost: 2,
    energyCost: 1,
    damage: "1d10+I.b",
    targetMode: "enemy",
    effects: { targetScope: "enemies" }
  };
  const lowCostHostile = { ...hostileMiracle, cognitionCost: 0 };
  const friendlyMiracle = {
    name: "Sanctus Renewal / Санктус Обновление",
    miracleType: "standard",
    cognitionCost: 2,
    targetMode: "self",
    effects: { targetScope: "self", healFormula: "½Успехи(окр.▲)" }
  };

  assert.equal(isHostileTechMiracle(hostileMiracle), true);
  assert.equal(isHostileTechMiracle(friendlyMiracle), false);

  const pvNoHate = resolveTechCastPreview(techpriest, hostileMiracle, { hatedTarget: false });
  assert.equal(pvNoHate.digitalHatredEligible, true);
  assert.equal(pvNoHate.digitalHatredDiscount, 0);
  assert.equal(pvNoHate.cogCost, 2);

  const pvHate = resolveTechCastPreview(techpriest, hostileMiracle, { hatedTarget: true });
  assert.equal(pvHate.digitalHatredActive, true);
  assert.equal(pvHate.digitalHatredDiscount, 1);
  assert.equal(pvHate.cogCost, 1);

  const pvMin0 = resolveTechCastPreview(techpriest, lowCostHostile, { hatedTarget: true });
  assert.equal(pvMin0.cogCost, 0, "Digital Hatred clamps Cognition cost at minimum 0");

  const pvFriendly = resolveTechCastPreview(techpriest, friendlyMiracle, { hatedTarget: true });
  assert.equal(pvFriendly.digitalHatredEligible, false);
  assert.equal(pvFriendly.cogCost, 2);

  // Process upkeep is NOT reduced by Digital Hatred
  const sustActor = makeChar({ isTechpriest: true }, [
    { type: "talent", name: "Digital Hatred / Цифровая Ненависть" },
    { type: "techPower", id: "tp1", name: "Hostile Process", system: { sustained: true, sustainable: true, sustainCost: 2, targetMode: "enemy", effects: { targetScope: "enemies" } } }
  ]);
  assert.equal(computeTechUpkeepSummary(sustActor).cogTotal, 2);

  // Opposed noospheric hack: Numerica Curse (3 cog -> 2 cog vs Hated target)
  const hackNormal = evaluateOpposedCyberHack({ attacker: techpriest, methodKey: "numericaCurse", attackerRoll: 20 });
  const hackHated = evaluateOpposedCyberHack({ attacker: techpriest, methodKey: "numericaCurse", attackerRoll: 20, isHatedTarget: true });
  assert.equal(hackNormal.cogCost, 3);
  assert.equal(hackHated.cogCost, 2);
  assert.equal(hackHated.digitalHatredDiscount, 1);
});

test("7. Rite of Open Mind: curated override defines +3*X social and +5*X Scrutiny testMods evaluated dynamically", () => {
  const ov = TECH_CURATED_OVERRIDES["Rite of Open Mind / Обряд Открытого Разума"];
  assert.ok(Array.isArray(ov.effects.testMods));
  const scopes = Object.fromEntries(ov.effects.testMods.map(m => [m.scope, m.formula]));
  for (const sk of ["charm", "commerce", "deceive", "inquiry", "interrogate", "intimidate"]) {
    assert.equal(scopes[sk], "3*X", `Missing +3*X testMod on ${sk}`);
  }
  assert.equal(scopes.scrutiny, "5*X");

  // Verify compiled power in TECH_POWERS_LIBRARY evaluates with X = 3 -> +9 social, +15 Scrutiny
  const libPower = TECH_POWERS_LIBRARY.find(p => p.name === "Rite of Open Mind / Обряд Открытого Разума");
  assert.ok(libPower);
  const ev = evaluateTechEffects(libPower, { x: 3 });
  assert.equal(ev.testMods.find(m => m.scope === "charm")?.mod, 9);
  assert.equal(ev.testMods.find(m => m.scope === "scrutiny")?.mod, 15);

  const actor = makeChar({}, [{ ...libPower, id: "rom1", system: { ...libPower.system, sustained: true, activatedX: 2 } }]);
  const charmMods = psySustainedTestModProvider(actor, { skillKey: "charm" });
  const scrutinyMods = psySustainedTestModProvider(actor, { skillKey: "scrutiny" });
  assert.equal(charmMods[0]?.mod, 6);
  assert.equal(scrutinyMods[0]?.mod, 10);
});

test("8. Поющая Ячейка: clipInfinite true in AMMO_LIBRARY, hit-roll skips deducting magazineCur, reload respects infinite clip", async () => {
  const singer = AMMO_LIBRARY.find(a => a.name === "Поющая Ячейка");
  assert.ok(singer, "Поющая Ячейка must exist in AMMO_LIBRARY");
  assert.equal(singer.system.clipInfinite, true);

  const stdBat = AMMO_LIBRARY.find(a => a.name === "Батареи");
  assert.equal(stdBat.system.clipInfinite, false);

  const prevRoll = globalThis.Roll;
  const prevUi = globalThis.ui;
  const prevChat = globalThis.ChatMessage;
  const prevGame = globalThis.game;
  const infoMsgs = [];
  globalThis.Roll = class FakeRoll {
    constructor(formula) { this.formula = formula; this.total = 20; }
    async evaluate() { this.total = 20; return this; }
  };
  globalThis.ui = { notifications: { info: (m) => infoMsgs.push(m), warn: () => {} } };
  globalThis.ChatMessage = { getSpeaker: () => ({}), create: async () => ({}) };
  globalThis.game = { settings: { get: () => "publicroll" } };
  try {
    const ammoItem = { id: "ammo-sing", type: "ammo", name: "Поющая Ячейка", system: { ...singer.system, quantity: 1 } };
    let updatedCalls = 0;
    const weapon = {
      id: "wpn-las",
      name: "Эльдарский Лазган",
      type: "weapon",
      system: {
        weaponClass: "basic", weaponType: "laser", range: 100, damage: "1d10+4", damageType: "energy",
        penetration: 2, rof_single: 1, rof_semi: 3, rof_full: 0,
        magazineCur: 30, magazineMax: 30, loadedAmmoId: "ammo-sing", weaponProps: []
      },
      async update(patch) { updatedCalls++; Object.assign(this.system, { magazineCur: patch["system.magazineCur"] ?? this.system.magazineCur }); }
    };
    const items = [weapon, ammoItem];
    items.get = (id) => items.find(i => i.id === id) || null;
    const actor = makeChar({}, items);

    const profile = buildAttackProfile(actor, weapon, "semi");
    const hitRes = await resolveAttackHit(actor, weapon, profile, {
      charKey: "bs", threshold: 50, rofMode: "semi", aimTarget: null, opts: {}, attackTargets: []
    });
    assert.equal(hitRes.ammoSpent, 0, "Infinite clip ammo must spend 0 rounds");
    assert.equal(weapon.system.magazineCur, 30, "magazineCur must stay unchanged");
    assert.equal(updatedCalls, 0, "item.update must not be called for ammo deduction");

    // Reloading when already loaded with infinite ammo and no alternative ammo notifies and returns false
    const reloaded = await _reloadWeapon(actor, weapon);
    assert.equal(reloaded, false);
    assert.match(infoMsgs[0], /бесконечный боезапас/i);
  } finally {
    globalThis.Roll = prevRoll;
    globalThis.ui = prevUi;
    globalThis.ChatMessage = prevChat;
    globalThis.game = prevGame;
  }
});

test("9. drAssassin (Silent/Quiet Elimination) & drCourtier (Sophisticated Speech) work as both trait and talent", () => {
  const knife = { type: "weapon", name: "Hekatrii Knife / Нож Гекатрии", system: { weaponClass: "melee", weaponType: "blade", special: "Нож" } };

  // Silent Elimination as talent AND as trait (and RU-only trait)
  for (const item of [
    { type: "talent", name: "Silent Elimination / Тихое Устранение" },
    { type: "trait", name: "Silent Elimination / Тихое Устранение" },
    { type: "trait", name: "Тихое Устранение" }
  ]) {
    const a = makeChar({}, [item]);
    assert.ok(ownedTalents(a).has("Silent Elimination"), `Should match Silent Elimination for ${item.type}:${item.name}`);
    const ctx = talentAttackContext(a, knife, { isMelee: true });
    assert.ok(ctx.hit.some(h => h.mod === 20), `Should provide +20 melee surprise hit mod for ${item.type}:${item.name}`);
    assert.ok(ctx.toggles.some(t => t.key === "Silent Elimination"));
    const fx = talentRollFx({ actor: a, weapon: knife, isMelee: true, toggles: ["Silent Elimination"], deg: 3 });
    assert.equal(fx.bonusDice, 1);
    assert.equal(fx.dmg, 3);
  }

  // drAssassin archetype starting trait: Quiet Elimination / Тихое Устранение
  const assassin = makeChar({}, [{ type: "trait", name: "Quiet Elimination / Тихое Устранение" }]);
  assert.ok(ownedTalents(assassin).has("Silent Elimination"));
  const aCtx = talentAttackContext(assassin, knife, { isMelee: true });
  assert.ok(aCtx.hit.some(h => h.mod === 10));
  const aFx = talentRollFx({ actor: assassin, weapon: knife, isMelee: true, aimTarget: { value: "eye" }, toggles: ["Silent Elimination"] });
  assert.equal(aFx.bonusDice, 1);
  assert.ok(aFx.props.some(p => p.key === "tearing"));

  // drCourtier Sophisticated Speech as trait AND as talent
  assert.equal(xenosKey({ type: "talent", name: "Sophisticated Speech / Утончённая Речь" }), "speech");
  assert.equal(xenosKey({ type: "trait", name: "Sophisticated Speech / Утончённая Речь" }), "speech");
  assert.equal(xenosKey({ type: "trait", name: "Утончённая Речь" }), "speech");

  const prevGame = globalThis.game;
  const targetActor = makeChar({ characteristics: { fel: { total: 30 } } });
  globalThis.game = { user: { targets: new Set([{ actor: targetActor }]) } };
  try {
    const courtier = makeChar(
      { characteristics: { fel: { total: 55 } } },
      [{ type: "trait", name: "Sophisticated Speech / Утончённая Речь" }]
    );
    assert.equal(xenoOwned(courtier, "speech").length, 1);
    const felMods = xenosTestMods(courtier, { charKey: "fel" });
    assert.ok(felMods.some(m => m.key === "xenos-speech" && m.mod === 25), "drCourtier trait gives Fel delta bonus");
    assert.ok(felMods.some(m => m.key === "xenos-speech-lore" && m.mod === 15), "drCourtier trait gives +15 faction lore bonus");
    assert.ok(talentTestMods(courtier, { skillKey: "charm", charKey: "fel" }).some(m => m.key === "xenos-speech-lore" && m.mod === 15));
  } finally {
    globalThis.game = prevGame;
  }
});

test("10. Loyalists Эбеновый Кубок (+5 Prayer effect, NOT cast roll; +10 Exorcism) & Катехизис Изгнания (+10 Exorcism)", async () => {
  const ebonSister = makeChar({ alignment: "loyalist", loyalAffil: "Орден Эбенового Кубка" });
  assert.equal(isEbonChaliceActor(ebonSister), true);

  // Prayer effect bonus: +5 on success -> 15 (capped at 20), 0 on failure
  assert.deepEqual(computePrayerEffectBonus(ebonSister, { baseBonus: 10, success: true }), { base: 10, ebonBonus: 5, total: 15 });
  assert.deepEqual(computePrayerEffectBonus(ebonSister, { baseBonus: 18, success: true }), { base: 18, ebonBonus: 5, total: 20 });
  assert.deepEqual(computePrayerEffectBonus(ebonSister, { baseBonus: 10, success: false }), { base: 10, ebonBonus: 0, total: 10 });

  // Verify _activateFaithPrayer does NOT add +5 to cast roll threshold, and DOES store effectBonus=15 & ebonBonus=5
  const prevFoundry = globalThis.foundry;
  const prevRoll = globalThis.Roll;
  const prevChat = globalThis.ChatMessage;
  const prevCanvas = globalThis.canvas;
  const prevConfig = globalThis.CONFIG;
  const prevGame = globalThis.game;
  let capturedUpdate = null;
  let capturedMsg = null;
  globalThis.foundry = { applications: { api: { DialogV2: { wait: async () => "fel", confirm: async () => true } } } };
  globalThis.Roll = class FakeRoll {
    constructor() { this.total = 15; }
    async evaluate() { this.total = 15; return this; }
    async render() { return "<div>15</div>"; }
  };
  globalThis.ChatMessage = { getSpeaker: () => ({}), create: async (d) => { capturedMsg = d; return d; } };
  globalThis.canvas = { scene: { id: "s1" } };
  globalThis.CONFIG = { sounds: { dice: "sounds/dice.wav" } };
  globalThis.game = { settings: { get: () => "publicroll" } };
  try {
    const prayer = { id: "pr-cat", type: "talent", name: "Катехизис Изгнания", system: { specialization: "Молитва Воодушевления", benefit: "+10 к Экзорцизму" } };
    const sister = makeChar({
      alignment: "loyalist",
      loyalAffil: "Орден Эбенового Кубка",
      characteristics: { fel: { total: 40, bonus: 4 }, wp: { total: 40, bonus: 4 } },
      groupSkills: { commonLore: [{ specialty: "Imperial Creed", rank: "knows" }] }
    }, [prayer]);
    sister.update = async (u) => { capturedUpdate = u; };
    const sheet = Object.assign(Object.create(PowerMixin.prototype), { actor: sister, _getFatiguePenalty: () => 0 });
    await sheet._activateFaithPrayer(prayer);

    // Threshold must be 40 (NOT 45!)
    assert.equal(capturedMsg.flags["warhammer-dbc"].testMeta.threshold, 40, "Эбеновый Кубок must NOT inflate prayer cast threshold");
    assert.equal(capturedUpdate["flags.warhammer-dbc.activePrayer"].effectBonus, 15);
    assert.equal(capturedUpdate["flags.warhammer-dbc.activePrayer"].ebonBonus, 5);
    assert.match(capturedMsg.content, /Эбенового Кубка.*?\+5/i);
  } finally {
    globalThis.foundry = prevFoundry;
    globalThis.Roll = prevRoll;
    globalThis.ChatMessage = prevChat;
    globalThis.canvas = prevCanvas;
    globalThis.CONFIG = prevConfig;
    globalThis.game = prevGame;
  }

  // Exorcism bonus computation in corruption.mjs
  const catItem = { id: "cat1", type: "talent", name: "Катехизис Изгнания", system: { specialization: "Молитва Воодушевления" } };
  const exTalent = { id: "ex1", type: "talent", name: "Exorcist / Экзорцист", system: {} };

  const onlyEbon = makeChar({ alignment: "loyalist", loyalAffil: "Эбенового Кубка" }, []);
  assert.equal(computeExorcismBonus(onlyEbon).total, 10);
  assert.equal(computeExorcismBonus(onlyEbon).ebonExorcismBonus, 10);

  const onlyCat = makeChar({ alignment: "loyalist" }, [catItem]);
  onlyCat.getFlag = (_ns, k) => (k === "activePrayer" ? { id: "cat1", rounds: 2 } : null);
  assert.equal(computeExorcismBonus(onlyCat).total, 10);
  assert.equal(computeExorcismBonus(onlyCat).catechismBonus, 10);

  const ebonPlusCat = makeChar({ alignment: "loyalist", loyalAffil: "Эбенового Кубка" }, [catItem]);
  ebonPlusCat.getFlag = (_ns, k) => (k === "activePrayer" ? { id: "cat1", rounds: 3, ebonBonus: 5 } : null);
  assert.equal(computeExorcismBonus(ebonPlusCat).total, 25);

  // Cap at +30 when Exorcist (+10) + Ebon Chalice (+10) + Ebon Catechism (+15) = 35 -> 30
  const allThree = makeChar({ alignment: "loyalist", loyalAffil: "Эбенового Кубка" }, [catItem, exTalent]);
  allThree.getFlag = (_ns, k) => (k === "activePrayer" ? { id: "cat1", rounds: 3, ebonBonus: 5 } : null);
  const capped = computeExorcismBonus(allThree);
  assert.equal(capped.rawTotal, 35);
  assert.equal(capped.total, 30);
  assert.equal(capped.capped, true);
});

test("11. Last 2 Homeworlds: industrial extraAssistant ([0,1,2,3]) & civilized reduceMentalCor (min 1)", () => {
  const stdActor = makeChar({ bio: { homeworldId: "hive" } });
  const indActor = makeChar({ bio: { homeworldId: "industrial" } });
  assert.equal(hasHomeworld(indActor, "industrial"), true);
  assert.equal(maxAssistantsForActor(stdActor), 2);
  assert.deepEqual(assistantOptionsForActor(stdActor), [0, 1, 2]);
  assert.equal(maxAssistantsForActor(indActor), 3);
  assert.deepEqual(assistantOptionsForActor(indActor), [0, 1, 2, 3]);

  const civActor = makeChar({ bio: { homeworldId: "civilized" } });
  assert.equal(hasHomeworld(civActor, "civilized"), true);
  assert.equal(homeworldMentalCorNote(civActor), CIVILIZED_COR_NOTE);
  assert.equal(homeworldMentalCorNote(stdActor), "");

  // Mental/moral corruption reduction: -1 down to min 1
  assert.deepEqual(applyCivilizedCorReduction(civActor, 4, true), {
    amount: 3, raw: 4, reduced: 1, applied: true, note: CIVILIZED_COR_NOTE
  });
  assert.deepEqual(applyCivilizedCorReduction(civActor, 2, true), {
    amount: 1, raw: 2, reduced: 1, applied: true, note: CIVILIZED_COR_NOTE
  });
  assert.deepEqual(applyCivilizedCorReduction(civActor, 1, true), {
    amount: 1, raw: 1, reduced: 0, applied: false, note: ""
  });
  assert.deepEqual(applyCivilizedCorReduction(civActor, 0, true), {
    amount: 0, raw: 0, reduced: 0, applied: false, note: ""
  });
  // Non-mental corruption is NOT reduced
  assert.deepEqual(applyCivilizedCorReduction(civActor, 4, false), {
    amount: 4, raw: 4, reduced: 0, applied: false, note: ""
  });
  // Non-civilized actor is NOT reduced
  assert.deepEqual(applyCivilizedCorReduction(stdActor, 4, true), {
    amount: 4, raw: 4, reduced: 0, applied: false, note: ""
  });
});
