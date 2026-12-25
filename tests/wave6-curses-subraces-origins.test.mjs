// tests/wave6-curses-subraces-origins.test.mjs
// Юнит-тесты Волны 6A: Проклятья Легионов, Геносемя, Субрасы/Расы, Велизариево Горнило,
// Топ-25+ боевых Происхождений (Аэльдари/Друкхари/Арлекины/Лоялисты) и Знамения Добродетелей.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  GENE_SEED_ORGANS,
  PRIMARIS_GENE_ORGANS,
  LEGION_GENE_MUTS,
  CHAPTER_GENE_MUTS,
  resolveGeneMuts
} from "../module/constants/gene-seed.mjs";
import { LEGION_MIN, getLegionMin, getChapterGeneSeedMin } from "../module/constants/legion-geneseed-index.mjs";
import { AELDARI_WORLDS } from "../module/constants/aeldari-origins.mjs";
import { DRUKHARI_KABALS, DRUKHARI_COVENS, DRUKHARI_WYCH_CULTS } from "../module/constants/drukhari-factions.mjs";
import { HARLEQUIN_MASQUES } from "../module/constants/harlequin-masques.mjs";
import { LOYALIST_ORIGINS } from "../module/constants/loyalist-throne-data.mjs";
import {
  LEGION_CURSE_SPECS,
  CHAPTER_CURSE_OVERRIDES,
  SUBRACE_WAVE6_SPECS,
  ORIGIN_WAVE6_SPECS,
  ORIGIN_WAVE6_ALIASES,
  LOYAL_OMEN_SPECS,
  getLegionCurseSpec,
  getOriginWave6Spec,
  belisarianFurnaceCheck,
  activateBelisarianFurnace,
  tickBelisarianFurnace,
  resetBelisarianFurnace,
  resolveWave6CursesSubracesOrigins,
  wave6TestMods,
  wave6AttackMods,
  wave6DamageIn,
  isWave6FriendlyChar,
  isWave6FriendlySkill
} from "../module/constants/legion-curses-subraces.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeActor({
  race = "human",
  subrace = "",
  legion = "",
  chapter = "",
  lost = [],
  world = "",
  drukhariFaction = "",
  harlequinMasque = "",
  harlequinRoleMask = "",
  loyalOrigin = "",
  corruption = 0,
  wounds = { value: 20, max: 20, critical: 0 },
  chars = {},
  items = [],
  flags = {},
  conditions = {},
  eldanarFriendlyChars = [],
  eldanarFriendlySkills = []
} = {}) {
  const baseChars = {
    ws: { total: 40, base: 40, bonus: 4 },
    bs: { total: 40, base: 40, bonus: 4 },
    s:  { total: 40, base: 40, bonus: 4 },
    t:  { total: 40, base: 40, bonus: 4 },
    ag: { total: 40, base: 40, bonus: 4 },
    int:{ total: 40, base: 40, bonus: 4 },
    per:{ total: 40, base: 40, bonus: 4 },
    wp: { total: 40, base: 40, bonus: 4 },
    fel:{ total: 40, base: 40, bonus: 4 },
    inf:{ total: 30, base: 30, bonus: 3 }
  };
  const merged = {};
  for (const [k, v] of Object.entries(baseChars)) merged[k] = { ...v, ...(chars[k] || {}) };
  return {
    id: "w6-actor",
    name: "Тестовый Актор 6A",
    type: "character",
    items,
    flags: { "warhammer-dbc": { ...flags } },
    system: {
      race,
      subrace,
      world,
      drukhariFaction,
      harlequinMasque,
      harlequinRoleMask,
      loyalOrigin,
      eldanarFriendlyChars,
      eldanarFriendlySkills,
      geneSeed: { legion, chapter, lost },
      corruption: { value: corruption },
      wounds: { ...wounds },
      characteristics: merged,
      conditions: { ...conditions }
    },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    async update(patch) {
      for (const [p, val] of Object.entries(patch || {})) {
        const parts = p.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ??= {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = val;
      }
    }
  };
}

test("1. Architecture & hygiene: strict L1 imports only and zero Cyrillic \\b or \\w regexes", () => {
  const src = fs.readFileSync(path.join(root, "module/constants/legion-curses-subraces.mjs"), "utf8");
  const imports = [...src.matchAll(/(?:import|export)\s+[\s\S]*?\s+from\s+["']([^"']+)["']/g)].map(m => m[1]);
  assert.ok(imports.length >= 1);
  for (const spec of imports) {
    assert.ok(spec.startsWith("./"), `Non-L1 import in legion-curses-subraces.mjs: ${spec}`);
  }
  assert.equal(/\\b|\\w/.test(src), false, "Must not use \\b or \\w in legion-curses-subraces.mjs");
  assert.ok(!src.includes("\\b"), "No \\b in legion-curses-subraces.mjs");
  assert.ok(!src.includes("\\w"), "No \\w in legion-curses-subraces.mjs");
});

test("2. gene-seed.mjs: covers all 21 legions (incl. IV, IX, XII, XV, XX, BR, RS) and notable chapters without breaking pureSeeded", () => {
  assert.equal(GENE_SEED_ORGANS.length, 19);
  assert.equal(PRIMARIS_GENE_ORGANS.length, 3);
  for (const id of Object.keys(LEGION_MIN)) {
    assert.ok(LEGION_GENE_MUTS[id], `Missing legion ${id} in LEGION_GENE_MUTS`);
  }
  for (const ch of ["consortium", "stardragons", "blackdragons", "deathspectres", "destroyers", "silverskulls", "stormgiants", "souldrinkers"]) {
    assert.ok(CHAPTER_GENE_MUTS[ch], `Missing chapter ${ch} in CHAPTER_GENE_MUTS`);
  }

  // String & object inputs both work
  const iv = resolveGeneMuts("IV");
  assert.equal(iv.bionicRecoveryMult, 4);
  assert.ok(iv.tests.some(t => t.skill === "medicae" && t.mod === 20));

  const ix = resolveGeneMuts({ num: "IX" });
  assert.ok(ix.tests.some(t => t.char === "int"));

  const xii = resolveGeneMuts("XII");
  assert.ok(xii.tests.some(t => t.char === "wp" && t.mod === 30));

  const xv = resolveGeneMuts("XV");
  assert.ok(xv.traits.some(t => /Вирд|Psyker/i.test(t.name)));

  const xx = resolveGeneMuts("XX");
  assert.ok(xx.notes.some(n => /Оссмодула/i.test(n)));

  const br = resolveGeneMuts("BR");
  assert.deepEqual(br.off, ["mucranoid", "betcher"]);

  const rs = resolveGeneMuts("RS");
  assert.equal(rs.betcherUpgrade.damage, "1d10");
  assert.equal(rs.betcherUpgrade.corrosive, 4);
  assert.equal(rs.betcherUpgrade.rerollBest, true);

  // Chapters
  assert.equal(resolveGeneMuts(getLegionMin("III"), getChapterGeneSeedMin("III", "consortium")).unnatural.int, 2);
  assert.ok(resolveGeneMuts(getLegionMin("X"), getChapterGeneSeedMin("X", "stardragons")).off.includes("betcher"));
  const bd = resolveGeneMuts(getLegionMin("XVIII"), getChapterGeneSeedMin("XVIII", "blackdragons"));
  assert.equal(bd.fireSoak, 8);
  assert.equal(bd.radSoak, 2);
  assert.ok(bd.traits.some(t => /Natural Weapons/i.test(t.name)));
  const sg = resolveGeneMuts(getLegionMin("XVIII"), getChapterGeneSeedMin("XVIII", "stormgiants"));
  assert.equal(sg.noCarapaceNimble, true);
  assert.equal(sg.unnatural.s, 2);
  assert.equal(sg.meleeReachMod, 1);
  const ds = resolveGeneMuts(getLegionMin("XIX"), getChapterGeneSeedMin("XIX", "deathspectres"));
  assert.ok(ds.tests.some(t => t.char === "wp" && /2×СУ/.test(t.label)));
  const dest = resolveGeneMuts(getLegionMin("V"), getChapterGeneSeedMin("V", "destroyers"));
  assert.ok(dest.tests.some(t => t.char === "wp" && t.mod === -20));
  assert.equal(resolveGeneMuts(getLegionMin("V"), getChapterGeneSeedMin("V", "destroyers"), { pureSeeded: true }).tests.some(t => t.mod < 0), false);
  const ss = resolveGeneMuts(getLegionMin("XIII"), getChapterGeneSeedMin("XIII", "silverskulls"));
  assert.equal(ss.bionicRecoveryMult, 4);
  assert.ok(ss.tests.some(t => t.skill === "medicae" && t.mod === 20));
});

test("3. LEGION_CURSE_SPECS: all 18 First Founding Legions + RS/BR/GK covered with canonical active/passive mechanics", () => {
  const firstFounding = ["I", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX"];
  for (const id of [...firstFounding, "RS", "BR", "GK"]) {
    assert.ok(LEGION_CURSE_SPECS[id], `Missing curse spec for legion ${id}`);
    const aPassive = makeActor({ race: "astartes", legion: id });
    const aActive = makeActor({ race: "astartes", legion: id, flags: { legionCurseActive: true } });
    const rP = resolveWave6CursesSubracesOrigins(aPassive);
    const rA = resolveWave6CursesSubracesOrigins(aActive);
    assert.equal(rP.curse.id, id);
    assert.equal(rA.curse.active, true);
    assert.ok(rP.summaryChips.length > 0, `Legion ${id} must produce summaryChip`);
  }

  // IX Blood Angels: Red Thirst (stage 1) vs Black Rage (stage 2 / "blackRage") vs Flesh Tearers
  const baThirst = makeActor({ race: "astartes", legion: "IX", flags: { legionCurseActive: true } });
  const rBa1 = resolveWave6CursesSubracesOrigins(baThirst);
  assert.equal(rBa1.charValueBonus.ws, 10);
  assert.equal(rBa1.charBonus.s, 1);
  assert.equal(rBa1.fearImmune, false);

  const baRage = makeActor({ race: "astartes", legion: "IX", flags: { legionCurseActive: "blackRage" } });
  const rBa2 = resolveWave6CursesSubracesOrigins(baRage);
  assert.equal(rBa2.fearImmune, true);
  assert.equal(rBa2.charValueBonus.ws, 20);
  assert.equal(rBa2.charValueBonus.s, 20);
  assert.equal(rBa2.charValueBonus.t, 20);
  assert.equal(rBa2.woundsBonus, 10);
  const baAtk = wave6AttackMods(baRage, { isMelee: true });
  assert.equal(baAtk.dmg, 2);
  assert.equal(baAtk.critBonus, 1);

  const ftThirst = makeActor({ race: "astartes", legion: "IX", chapter: "fleshtearers", flags: { legionCurseActive: true } });
  const rFt = resolveWave6CursesSubracesOrigins(ftThirst);
  assert.equal(rFt.charBonus.s, 2);
  assert.equal(rFt.charBonus.t, 2);

  // VI Space Wolves: heightened senses +10 Awareness, active Wulfen +10 WS/S/Ag + claw upgrade
  const swPassive = makeActor({ race: "astartes", legion: "VI" });
  assert.ok(wave6TestMods(swPassive, { skillKey: "awareness" }).some(m => m.mod === 10 && m.auto));
  const swActive = makeActor({ race: "astartes", legion: "VI", flags: { legionCurseActive: true, legionCurseStage: 1 } });
  const rSw = resolveWave6CursesSubracesOrigins(swActive);
  assert.equal(rSw.charValueBonus.ws, 10);
  assert.equal(rSw.charValueBonus.s, 10);
  assert.equal(rSw.charValueBonus.ag, 10);
  assert.equal(rSw.speedMod, 2);
  const swClaw = wave6AttackMods(swActive, { isMelee: true, unarmedAttack: true });
  assert.equal(swClaw.dmg, 3);
  assert.equal(swClaw.pen, 2);
  assert.ok(wave6TestMods(swActive, { skillKey: "charm" }).some(m => m.mod === -20 && m.auto));

  // XV Thousand Sons: +1 PR & +10 psy when pushed, Perils/mutation escalation tracking
  const tsPush = makeActor({ race: "astartes", legion: "XV", flags: { legionCurseActive: true, legionCurseStage: 3 } });
  const rTs = resolveWave6CursesSubracesOrigins(tsPush);
  assert.equal(rTs.psyRatingBonus, 1);
  assert.equal(rTs.curse.stage, 3);
  const tsMods = wave6TestMods(tsPush, { charKey: "wp" });
  assert.ok(tsMods.some(m => m.key === "w6#curse#XV#push" && m.mod === 10 && m.auto));
  assert.ok(tsMods.some(m => m.key === "w6#curse#XV#resist" && m.mod === -10));

  // III Emperor's Children: active excess +10 WS/Ag, -10 WP restraint
  const ecActive = makeActor({ race: "astartes", legion: "III", flags: { legionCurseActive: true } });
  const rEc = resolveWave6CursesSubracesOrigins(ecActive);
  assert.equal(rEc.charValueBonus.ws, 10);
  assert.equal(rEc.charValueBonus.ag, 10);
  assert.ok(wave6TestMods(ecActive, { charKey: "wp" }).some(m => m.mod === -10 && m.auto));

  // XIX Raven Guard: active Sable Brand +10 WS/BS, Fearless, reckless charge
  const rgActive = makeActor({ race: "astartes", legion: "XIX", flags: { legionCurseActive: true } });
  const rRg = resolveWave6CursesSubracesOrigins(rgActive);
  assert.equal(rRg.charValueBonus.ws, 10);
  assert.equal(rRg.charValueBonus.bs, 10);
  assert.equal(rRg.fearImmune, true);
  const rgCharge = wave6AttackMods(rgActive, { isMelee: true, rofMode: "charge" });
  assert.equal(rgCharge.hitMod, 10);
  assert.equal(rgCharge.dmg, 2);
  assert.ok(wave6TestMods(rgActive, { skillKey: "charm" }).some(m => m.mod === -30 && m.auto));

  // VIII Night Lords: +2 Init, +10 Awareness, -10 WP sanity
  const nlActive = makeActor({ race: "astartes", legion: "VIII", flags: { legionCurseActive: true } });
  assert.equal(resolveWave6CursesSubracesOrigins(nlActive).initMod, 2);
  assert.ok(wave6TestMods(nlActive, { skillKey: "awareness" }).some(m => m.mod === 10 && m.auto));
  assert.ok(wave6TestMods(nlActive, { charKey: "wp" }).some(m => m.key === "w6#curse#VIII#sanity" && m.mod === -10 && m.auto));

  // I Dark Angels: +10 WP vs interrogation/Fear, -10 Charm outsiders; Absolution cured
  const da = makeActor({ race: "astartes", legion: "I" });
  assert.ok(wave6TestMods(da, { charKey: "wp" }).some(m => m.key === "w6#curse#I#wp" && m.mod === 10));
  assert.ok(wave6TestMods(da, { skillKey: "charm" }).some(m => m.key === "w6#curse#I#charm" && m.mod === -10));
  const daAbs = makeActor({ race: "astartes", legion: "I", chapter: "absolution" });
  assert.equal(resolveWave6CursesSubracesOrigins(daAbs).curse.cured, true);
  assert.equal(wave6TestMods(daAbs, { skillKey: "charm" }).length, 0);

  // XIII Ultramarines & RS Red Scorpions: +10 vs Corruption/Mutation
  for (const id of ["XIII", "RS"]) {
    const a = makeActor({ race: "astartes", legion: id });
    assert.equal(resolveWave6CursesSubracesOrigins(a).corruptionResistBonus, 10);
    assert.ok(wave6TestMods(a, { charKey: "t" }).some(m => m.mod === 10));
  }

  // XII World Eaters Butcher's Nails
  const we = makeActor({ race: "astartes", legion: "XII", flags: { legionCurseActive: true } });
  assert.equal(resolveWave6CursesSubracesOrigins(we).fearImmune, true);
  assert.equal(resolveWave6CursesSubracesOrigins(we).charValueBonus.ws, 10);
  assert.equal(wave6AttackMods(we, { isMelee: true }).dmg, 2);
  assert.ok(wave6TestMods(we, { charKey: "int" }).some(m => m.mod === -20 && m.auto));

  // Chapter overrides helper
  assert.equal(getLegionCurseSpec("IX", "fleshtearers").chapterOverride.thirstModDelta, -10);
  assert.ok(Object.keys(CHAPTER_CURSE_OVERRIDES).length >= 14);
});

test("4. Primaris Belisarian Furnace: trigger check, activation, 1/encounter lock, round decay, reset & qualities", async () => {
  const primaris = makeActor({
    race: "astartes",
    subrace: "primaris",
    chars: { t: { total: 40, base: 40, bonus: 10 } },
    wounds: { value: 22, max: 22, critical: 0 }
  });

  // Light wound: does not trigger
  const light = belisarianFurnaceCheck(primaris, { woundsAfter: 16, woundsMax: 22, critical: 0 });
  assert.equal(light.eligible, true);
  assert.equal(light.triggered, false);

  // Heavy wound (<= 11): triggers with Regen (+10) and +50 test bonus
  const heavy = belisarianFurnaceCheck(primaris, { woundsAfter: 10, woundsMax: 22, critical: 0 });
  assert.equal(heavy.triggered, true);
  assert.equal(heavy.regen, 10);
  assert.equal(heavy.regenTestMod, 50);

  // Activate: sets belisarianUsed=true and belisarianState
  const actRes = await activateBelisarianFurnace(primaris, { woundsAfter: 10, woundsMax: 22, critical: 0 });
  assert.equal(actRes.activated, true);
  assert.equal(primaris.flags["warhammer-dbc"].belisarianUsed, true);
  assert.equal(resolveWave6CursesSubracesOrigins(primaris).regen, 10);
  assert.ok(wave6TestMods(primaris, { charKey: "t" }).some(m => m.key === "w6#sub#primaris#furnace" && m.mod === 50 && m.auto));

  // 1/encounter lock: second activation attempt rejected while active/used
  const secondTry = await activateBelisarianFurnace(primaris, { woundsAfter: 0, woundsMax: 22, critical: 3 });
  assert.equal(secondTry.activated, false);

  // Round decay: -2 regen, -10 test bonus each round until hibernation (5 ticks: 10->8->6->4->2->0)
  let tick = await tickBelisarianFurnace(primaris);
  assert.equal(tick.regen, 8);
  assert.equal(tick.regenTestMod, 40);
  assert.equal(tick.active, true);
  for (let i = 0; i < 4; i++) tick = await tickBelisarianFurnace(primaris);
  assert.equal(tick.regen, 0);
  assert.equal(tick.regenTestMod, 0);
  assert.equal(tick.hibernated, true);
  assert.equal(primaris.flags["warhammer-dbc"].belisarianUsed, true);
  assert.equal(belisarianFurnaceCheck(primaris, { woundsAfter: 0, woundsMax: 22, critical: 2 }).triggered, false);

  // Reset allows triggering again
  await resetBelisarianFurnace(primaris);
  assert.equal(belisarianFurnaceCheck(primaris, { woundsAfter: 0, woundsMax: 22, critical: 2 }).triggered, true);

  // Poor / Good / Best quality + lost organ
  const poorCheck = belisarianFurnaceCheck(primaris, { woundsAfter: 5, woundsMax: 22, quality: "poor" });
  assert.equal(poorCheck.regen, 5);
  assert.equal(poorCheck.regenTestMod, 20);

  const bestActor = makeActor({ race: "astartes", subrace: "primaris", flags: { belisarianQuality: "best" } });
  const bestCheck = belisarianFurnaceCheck(bestActor);
  assert.equal(bestCheck.passive, true);
  assert.equal(bestCheck.regen, 5);
  assert.equal(bestCheck.regenTestMod, 30);
  assert.equal(resolveWave6CursesSubracesOrigins(bestActor).regen, 5);

  const lostOrgan = makeActor({ race: "astartes", subrace: "primaris", lost: ["belisarianFurnace"] });
  assert.equal(belisarianFurnaceCheck(lostOrgan, { woundsAfter: 0, woundsMax: 20, critical: 4 }).eligible, false);
});

test("5. SUBRACE_WAVE6_SPECS: Mandrake, Discordant, Eldanar, Grayman, God-gors, Afriel & all 9 non-standard races", () => {
  for (const key of [
    "primaris", "mandrake", "discordant", "afriel", "slaangor", "pestigor", "khorngor", "tzaangor",
    "eldanar", "grayman", "ogryn", "ratling", "beastman", "yigori", "naga", "sslyth", "halfEldar", "squat", "replicant"
  ]) {
    assert.ok(SUBRACE_WAVE6_SPECS[key], `Missing SUBRACE_WAVE6_SPECS.${key}`);
  }

  // Mandrake (Drasii)
  const mandrake = makeActor({ race: "drukhari", subrace: "mandrake" });
  const rMan = resolveWave6CursesSubracesOrigins(mandrake);
  assert.equal(rMan.fearImmune, true);
  assert.equal(rMan.coldAuraRange, 16);
  assert.equal(rMan.painColdBonus, 2);
  const manAtk = wave6AttackMods(mandrake, { isMelee: true });
  assert.equal(manAtk.ignoreDaemonic, true);
  assert.equal(manAtk.ignoreFromBeyond, true);
  assert.equal(manAtk.ignoreStuffOfNightmares, true);
  assert.ok(wave6TestMods(mandrake, { skillKey: "dodge" }).some(m => m.mod === 20 && m.adv));
  assert.equal(wave6DamageIn(mandrake, { subtype: "Fr" }).dmgReduce, 99);

  // Discordant: Haywire aura W.b * 3 m & anti-machine attack
  const disc = makeActor({ race: "human", subrace: "discordant", chars: { wp: { total: 50, base: 50, bonus: 5 } } });
  const rDisc = resolveWave6CursesSubracesOrigins(disc);
  assert.equal(rDisc.haywireAuraRange, 15);
  assert.equal(rDisc.haywireIntensity, 5);
  const discAtk = wave6AttackMods(disc, { isMelee: true, targetIsMachine: true });
  assert.equal(discAtk.hitMod, 10);
  assert.equal(discAtk.pen, 3);
  assert.equal(wave6DamageIn(disc, { fromHaywire: true }).dmgReduce, 2);

  // Eldanar: 3 friendly chars + 6 friendly skills
  const eldanar = makeActor({
    race: "azuriane",
    subrace: "eldanar",
    eldanarFriendlyChars: ["ws", "ag", "wp", "s"],
    eldanarFriendlySkills: ["awareness", "dodge", "stealth", "acrobatics", "parry", "psyniscience", "charm"]
  });
  const rEld = resolveWave6CursesSubracesOrigins(eldanar);
  assert.equal(rEld.friendlyChars.length, 3);
  assert.equal(rEld.friendlySkills.length, 6);
  assert.equal(isWave6FriendlyChar(eldanar, "ag"), true);
  assert.equal(isWave6FriendlyChar(eldanar, "s"), false);
  assert.equal(isWave6FriendlySkill(eldanar, "psyniscience"), true);
  assert.equal(isWave6FriendlySkill(eldanar, "charm"), false);

  // Grayman (Oteshii) suppresses Half-Eldar Cresldarten/Ishnivelehar
  const gray = makeActor({ race: "halfEldar", subrace: "grayman" });
  const rGray = resolveWave6CursesSubracesOrigins(gray);
  assert.equal(rGray.fearImmune, true);
  assert.equal(rGray.raceSpec, null, "Grayman must replace Half-Eldar base racial traits");
  assert.ok(wave6TestMods(gray, { skillKey: "stealth" }).some(m => m.mod === 10 && m.auto));
  assert.ok(wave6TestMods(gray, { charKey: "wp" }).some(m => m.mod === -20));

  // Half-Eldar (without Grayman) keeps Cresldarten + Ishnivelehar
  const he = makeActor({ race: "halfEldar" });
  assert.ok(wave6TestMods(he, { charKey: "ag" }).some(m => m.mod === 20));
  assert.ok(wave6TestMods(he, { charKey: "wp" }).some(m => m.mod === -20));

  // Beastman + Khorngor stacks Cloven One + Gift of Wrath
  const khorngor = makeActor({ race: "beastman", subrace: "khorngor", flags: { subraceGiftActive: true } });
  const rKg = resolveWave6CursesSubracesOrigins(khorngor);
  assert.equal(rKg.subrace.id, "khorngor");
  assert.equal(rKg.raceSpec.id, "beastman");
  assert.ok(wave6TestMods(khorngor, { skillKey: "athletics" }).some(m => m.mod === 20));
  assert.equal(wave6AttackMods(khorngor, { isMelee: true, rofMode: "charge" }).dmg, 2);

  // Slaangor & Pestigor active gifts
  const slaan = makeActor({ race: "beastman", subrace: "slaangor", flags: { subraceGiftActive: true } });
  assert.equal(wave6AttackMods(slaan, { isMelee: true, unarmedAttack: true }).dmg, 2);
  const pest = makeActor({ race: "beastman", subrace: "pestigor", flags: { subraceGiftActive: true } });
  assert.ok(wave6DamageIn(pest).notes.some(n => /Stuff of Nightmares/.test(n)));

  // Yigori (Angel Hunters + Pack Consciousness), Naga (Constrictor + Adaptive Venom), Sslyth, Squat, Ogryn, Ratling, Replicant
  const yigori = makeActor({ race: "yigori" });
  assert.equal(wave6AttackMods(yigori, { isMelee: true, targetIsAstartes: true }).hitMod, 10);
  assert.ok(wave6TestMods(yigori, { skillKey: "command" }).some(m => /×2/.test(m.note)));

  const naga = makeActor({ race: "naga" });
  assert.ok(wave6TestMods(naga, { skillKey: "athletics" }).some(m => m.mod === 20));
  assert.equal(wave6AttackMods(naga, { isMelee: true, weapon: { name: "Укус / Bite", system: {} } }).dmg, 2);

  const sslyth = makeActor({ race: "sslyth" });
  assert.ok(wave6TestMods(sslyth, { skillKey: "athletics" }).some(m => m.mod === 30));
  assert.equal(wave6DamageIn(sslyth, { fromPsy: true }).psyResistBonus, 20);

  const squat = makeActor({ race: "squat" });
  assert.ok(wave6TestMods(squat, { skillKey: "techUse" }).some(m => m.mod === 15));
  assert.ok(wave6TestMods(squat, { skillKey: "techUse" }).some(m => m.mod === 30));
  assert.ok(wave6TestMods(squat, { charKey: "int" }).some(m => m.adv === true));
  assert.equal(wave6DamageIn(squat, { subtype: "rad" }).dmgReduce, 3);

  const ogryn = makeActor({ race: "ogryn" });
  assert.ok(wave6TestMods(ogryn, { skillKey: "techUse" }).some(m => m.mod === -20));
  const ratling = makeActor({ race: "ratling" });
  assert.ok(wave6TestMods(ratling, { skillKey: "stealth" }).some(m => m.mod === 20));
  const rep = makeActor({ race: "replicant", chars: { t: { total: 40, base: 40, bonus: 8, supernatural: 4 } } });
  assert.equal(resolveWave6CursesSubracesOrigins(rep).fatigueIgnoreThreshold, 4);
  assert.ok(wave6TestMods(rep, { charKey: "int" }).some(m => /86\+/.test(m.note)));
});

test("6. ORIGIN_WAVE6_SPECS: 100% key sync with aeldari-origins/drukhari-factions/harlequin-masques/loyalist-throne-data + aliases + Omens", () => {
  assert.ok(Object.keys(ORIGIN_WAVE6_SPECS).length >= 34, "Expected >= 34 combat/loyalist origins");

  // Verify every canonical key matches the real data file IDs!
  const worldIds = new Set(AELDARI_WORLDS.map(w => w.id));
  const kabalIds = new Set(DRUKHARI_KABALS.map(k => k.id));
  const covenIds = new Set(DRUKHARI_COVENS.map(c => c.id));
  const wychIds  = new Set(DRUKHARI_WYCH_CULTS.map(w => w.id));
  const masqueIds = new Set(HARLEQUIN_MASQUES.map(m => m.id));

  for (const spec of Object.values(ORIGIN_WAVE6_SPECS)) {
    if (spec.group === "craftworld") assert.ok(worldIds.has(spec.id), `Craftworld ${spec.id} missing in AELDARI_WORLDS`);
    if (spec.group === "kabal") assert.ok(kabalIds.has(spec.id), `Kabal ${spec.id} missing in DRUKHARI_KABALS`);
    if (spec.group === "coven") assert.ok(covenIds.has(spec.id), `Coven ${spec.id} missing in DRUKHARI_COVENS`);
    if (spec.group === "wychCult") assert.ok(wychIds.has(spec.id), `Wych Cult ${spec.id} missing in DRUKHARI_WYCH_CULTS`);
    if (spec.group === "masque") assert.ok(masqueIds.has(spec.id), `Masque ${spec.id} missing in HARLEQUIN_MASQUES`);
  }

  // Verify prompt aliases resolve cleanly
  assert.equal(getOriginWave6Spec("ulthwe").id, "ultwe");
  assert.equal(getOriginWave6Spec("ymeloc").id, "imeLok");
  assert.equal(getOriginWave6Spec("kab_otravlennogo_yazyka").id, "kab_yadovitogo_yazyka");
  assert.equal(getOriginWave6Spec("cult_razdora").id, "wych_raspri");
  assert.equal(getOriginWave6Spec("cult_krasnoy_skorbi").id, "wych_krasnoy_skorbi");
  assert.equal(getOriginWave6Spec("veiledPath").id, "twistedPath");
  assert.equal(getOriginWave6Spec("dreamingShadow").id, "sleepingShadow");
  assert.ok(Object.keys(ORIGIN_WAVE6_ALIASES).length >= 16);

  // Craftworld combat checks
  const telennar = makeActor({ race: "azuriane", world: "telennar", corruption: 35 });
  assert.equal(wave6AttackMods(telennar, { isMelee: false }).hitMod, 9);
  assert.ok(wave6TestMods(telennar, { charKey: "bs" }).some(m => m.mod === 9 && m.auto));

  const kherIs = makeActor({ race: "azuriane", world: "kherIs" });
  assert.equal(wave6DamageIn(kherIs, { fromPsy: true, isSlaanesh: true }).psyResistBonus, 30);

  const bielTan = makeActor({ race: "azuriane", world: "bielTan" });
  assert.equal(resolveWave6CursesSubracesOrigins(bielTan).fearImmune, true);

  const iyanden = makeActor({ race: "azuriane", world: "iyanden" });
  assert.ok(wave6TestMods(iyanden, { skillKey: "techUse" }).some(m => m.mod === 30));

  // Drukhari Kabal / Coven / Wych Cult checks
  const blackHeart = makeActor({ race: "drukhari", drukhariFaction: "kab_chernogo_serdca" });
  const bhAtk = wave6AttackMods(blackHeart, { isMelee: false, rofMode: "full", alliedWychCult: true, weapon: { system: { quality: "best" } } });
  assert.equal(bhAtk.hitMod, 20);
  assert.deepEqual(bhAtk.props[0], { key: "proven", rating: 5 });

  const dyingSun = makeActor({ race: "drukhari", drukhariFaction: "kab_umirayushchego_solnca", chars: { ws: { total: 50, bonus: 7 } } });
  assert.equal(wave6AttackMods(dyingSun, { isMelee: true, lowerStatusTarget: true }).dmg, 4);

  const altered = makeActor({ race: "drukhari", drukhariFaction: "cov_izmenennyh" });
  assert.ok(wave6TestMods(altered, { skillKey: "techUse" }).some(m => m.mod === 40));

  const strifeClean = makeActor({ race: "drukhari", drukhariFaction: "wych_raspri" });
  assert.equal(resolveWave6CursesSubracesOrigins(strifeClean).charBonus.ws, 2);
  const strifeStims = makeActor({ race: "drukhari", drukhariFaction: "wych_raspri", flags: { combatStimsActive: true } });
  assert.equal(resolveWave6CursesSubracesOrigins(strifeStims).charBonus.ws ?? 0, 0);

  // Harlequin Masques
  const hiddenPath = makeActor({ race: "harlequin", harlequinMasque: "hiddenPath" });
  assert.ok(wave6TestMods(hiddenPath, { skillKey: "deceive" }).some(m => m.mod === 30 && m.auto));
  const hpAtk = wave6AttackMods(hiddenPath, { isMelee: true, betrayalTarget: true });
  assert.equal(hpAtk.bonusDice, 1);
  assert.ok(hpAtk.props.some(p => p.key === "hallucinogenic"));

  const frozen = makeActor({ race: "harlequin", harlequinMasque: "frozenStars", harlequinRoleMask: "dark" });
  const frAtk = wave6AttackMods(frozen, { isMelee: true, targetIsNonEldar: true, spendFateBonusDice: 2 });
  assert.equal(frAtk.hitMod, 10);
  assert.equal(frAtk.bonusDice, 2);

  // All 10 LOYALIST_ORIGINS resolve directly from Russian actor.system.loyalOrigin name
  for (const lo of LOYALIST_ORIGINS) {
    const a = makeActor({ race: "human", loyalOrigin: lo.name });
    const r = resolveWave6CursesSubracesOrigins(a);
    assert.ok(r.origin, `Loyalist origin "${lo.name}" must resolve`);
    assert.equal(r.origin.group, "loyalistOrigin");
  }
  const shrine = makeActor({ race: "human", loyalOrigin: "Мир-Храм" });
  assert.ok(wave6TestMods(shrine, { charKey: "wp" }).some(m => m.mod === 10));
  const fortress = makeActor({ race: "human", loyalOrigin: "Мир-Крепость" });
  assert.equal(wave6AttackMods(fortress, { isMelee: true, targetIsChaos: true }).hitMod, 10);

  // Loyalist Omens (valour, insight, perfection, fortitude) & Cor > 20 / omenFrozen suppression
  assert.equal(Object.keys(LOYAL_OMEN_SPECS).length, 4);
  const omenValour = makeActor({
    items: [{ type: "trait", name: "Знамение Доблести", flags: { "warhammer-dbc": { loyalOmen: "valour" } }, system: {} }]
  });
  assert.equal(resolveWave6CursesSubracesOrigins(omenValour).omen.id, "valour");
  assert.ok(wave6TestMods(omenValour, { charKey: "wp" }).some(m => m.mod === 10));

  const omenInsight = makeActor({
    items: [{ type: "trait", name: "Знамение Прозрения", flags: { "warhammer-dbc": { loyalOmen: "insight" } }, system: {} }]
  });
  assert.ok(wave6TestMods(omenInsight, { skillKey: "scrutiny" }).some(m => m.adv === true));
  assert.ok(wave6TestMods(omenInsight, { skillKey: "psyniscience" }).some(m => m.adv === true));

  const omenPerf = makeActor({
    items: [{ type: "trait", name: "Знамение Чистоты", flags: { "warhammer-dbc": { loyalOmen: "perfection" } }, system: {} }]
  });
  assert.ok(wave6TestMods(omenPerf, { charKey: "wp" }).some(m => m.mod === 20));
  assert.equal(wave6DamageIn(omenPerf, { isMindControl: true }).psyResistBonus, 20);

  // Suppressed at Cor > 20 or omenFrozen
  const omenCor21 = makeActor({
    corruption: 21,
    items: [{ type: "trait", name: "Знамение Чистоты", flags: { "warhammer-dbc": { loyalOmen: "perfection" } }, system: {} }]
  });
  assert.equal(resolveWave6CursesSubracesOrigins(omenCor21).omen, null);
  assert.equal(wave6TestMods(omenCor21, { charKey: "wp" }).length, 0);

  const omenFrozen = makeActor({
    flags: { omenFrozen: true },
    items: [{ type: "trait", name: "Знамение Доблести", flags: { "warhammer-dbc": { loyalOmen: "valour" } }, system: {} }]
  });
  assert.equal(resolveWave6CursesSubracesOrigins(omenFrozen).omen, null);
});
