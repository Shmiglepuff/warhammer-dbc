// tests/block3-psy-origins-chapters.test.mjs
// Комплексные юнит-тесты Block 3A (Wave 8):
//  1. Строгий L1 и гигиена: ноль импортов вне module/constants/, ноль \b и \w.
//  2. PSY_CURATED_WAVE8_OVERRIDES (>= 140, итог >= 280): 100% канонические ключи,
//     компиляция через compilePsychicPowerMechanics и оценка через evaluatePsyEffects (PR=4) без NaN/исключений.
//  3. ORIGIN_WAVE8_EXTRA_SPECS (>= 55, итог >= 91): 100% соответствие каноническим
//     ID из aeldari-origins/drukhari-factions/harlequin-masques, все 11/11 Масок Арлекинов,
//     корректное разрешение через getOriginWave6Spec и resolveWave6CursesSubracesOrigins.
//  4. CHAPTER_CURSE_WAVE8_OVERRIDES (>= 20, итог >= 39): 17/17 CHAPTER_GENE_MUTS
//     покрыты, все ключи совпадают с legions.mjs и корректно разрешаются через getLegionCurseSpec.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PSY_CURATED_WAVE8_OVERRIDES } from "../module/constants/psy-curated-wave8.mjs";
import { PSY_CURATED_OVERRIDES } from "../module/constants/psy-curated-overrides.mjs";
import { PSYCHIC_POWERS_LIBRARY } from "../module/constants/psychic-powers-library.mjs";
import { compilePsychicPowerMechanics } from "../module/constants/psy-effects-compiler.mjs";
import { SPECIAL_TAG_KEYS, PSY_CONDITIONS_MAP } from "../module/constants/psy-constructor.mjs";
import { WEAPON_PROPERTIES } from "../module/constants/weapon-properties.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { evaluatePsyEffects, buildPsyActiveEffectData } from "../module/combat/psy-effects.mjs";

import { AELDARI_WORLDS, AELDARI_CORSAIR_BANDS } from "../module/constants/aeldari-origins.mjs";
import { DRUKHARI_KABALS, DRUKHARI_WYCH_CULTS, DRUKHARI_COVENS } from "../module/constants/drukhari-factions.mjs";
import { HARLEQUIN_MASQUES } from "../module/constants/harlequin-masques.mjs";
import { CHAPTER_GENE_MUTS } from "../module/constants/gene-seed.mjs";
import { LEGIONS } from "../module/constants/legions.mjs";
import { ORIGIN_WAVE8_EXTRA_SPECS, CHAPTER_CURSE_WAVE8_OVERRIDES } from "../module/constants/origins-wave8-extra.mjs";
import {
  ORIGIN_WAVE6_SPECS,
  CHAPTER_CURSE_OVERRIDES,
  getOriginWave6Spec,
  getLegionCurseSpec,
  resolveWave6CursesSubracesOrigins,
  wave6TestMods,
  wave6AttackMods,
  wave6DamageIn
} from "../module/constants/legion-curses-subraces.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeActor({
  race = "human",
  subrace = "",
  legion = "",
  chapter = "",
  world = "",
  band = "",
  drukhariFaction = "",
  harlequinMasque = "",
  harlequinRoleMask = "",
  chars = {},
  flags = {},
  conditions = {}
} = {}) {
  const baseChars = {
    ws:  { total: 45, base: 45, bonus: 4 },
    bs:  { total: 45, base: 45, bonus: 4 },
    s:   { total: 40, base: 40, bonus: 4 },
    t:   { total: 40, base: 40, bonus: 4 },
    ag:  { total: 50, base: 50, bonus: 5 },
    int: { total: 45, base: 45, bonus: 4 },
    per: { total: 45, base: 45, bonus: 4 },
    wp:  { total: 50, base: 50, bonus: 5 },
    fel: { total: 40, base: 40, bonus: 4 },
    inf: { total: 35, base: 35, bonus: 3 }
  };
  const merged = {};
  for (const [k, v] of Object.entries(baseChars)) merged[k] = { ...v, ...(chars[k] || {}) };
  return {
    id: "block3-actor",
    name: "Тестовый Актор Block 3A",
    type: "character",
    items: [],
    flags: { "warhammer-dbc": { ...flags } },
    system: {
      race,
      subrace,
      world,
      band,
      drukhariFaction,
      harlequinMasque,
      harlequinRoleMask,
      geneSeed: { legion, chapter, lost: [] },
      corruption: { value: 15 },
      wounds: { value: 20, max: 20, critical: 0 },
      characteristics: merged,
      conditions: { ...conditions }
    },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; }
  };
}

function assertNoNaNDeep(obj, label) {
  if (typeof obj === "number") {
    assert.ok(!Number.isNaN(obj), `${label}: encountered NaN`);
    return;
  }
  if (typeof obj === "string") {
    assert.equal(/NaN|undefined/.test(obj), false, `${label}: bad string "${obj}"`);
    return;
  }
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => assertNoNaNDeep(v, `${label}[${i}]`));
    return;
  }
  if (obj && typeof obj === "object") {
    for (const [k, v] of Object.entries(obj)) {
      if (v !== null && v !== undefined) assertNoNaNDeep(v, `${label}.${k}`);
    }
  }
}

test("1. Strict L1 boundaries & zero \\b / \\w regexes across all Block 3A files", () => {
  const files = [
    "module/constants/psy-curated-wave8.mjs",
    "module/constants/psy-curated-overrides.mjs",
    "module/constants/origins-wave8-extra.mjs",
    "module/constants/legion-curses-subraces.mjs"
  ];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const imports = [...src.matchAll(/(?:import|export)\s+[\s\S]*?\s+from\s+["']([^"']+)["']/g)].map(m => m[1]);
    for (const spec of imports) {
      assert.ok(spec.startsWith("./"), `Non-L1 import in ${rel}: ${spec}`);
    }
    assert.equal(src.includes("\\b"), false, `Forbidden \\b in ${rel}`);
    assert.equal(src.includes("\\w"), false, `Forbidden \\w in ${rel}`);
  }
});

test("2. PSY_CURATED_WAVE8_OVERRIDES: >= 140 curated powers (total >= 280), 100% canonical keys, clean compile & PR=4 evaluation", () => {
  const w8Keys = Object.keys(PSY_CURATED_WAVE8_OVERRIDES);
  const allKeys = Object.keys(PSY_CURATED_OVERRIDES);

  assert.ok(w8Keys.length >= 140, `Expected >= 140 Wave 8 psy overrides, got ${w8Keys.length}`);
  assert.ok(allKeys.length >= 140 + w8Keys.length, `Expected >= ${140 + w8Keys.length} total psy overrides, got ${allKeys.length}`);
  for (const k of w8Keys) assert.ok(k in PSY_CURATED_OVERRIDES, `Wave 8 key missing from merged PSY_CURATED_OVERRIDES: ${k}`);

  const byName = new Map(PSYCHIC_POWERS_LIBRARY.map(p => [p.name, p]));
  const allowedEffectKeys = new Set(Object.keys(SYSTEM_DEFAULTS.Item.psychicPower.effects));
  const allowedTags = new Set(SPECIAL_TAG_KEYS);
  const allowedConds = new Set(Object.keys(PSY_CONDITIONS_MAP));
  const allowedShieldTypes = new Set(["dome", "deflector", "penetrating"]);

  const byDisc = {};
  const evalCtx4 = {
    pr: 4, basePR: 4, currentPR: 4, deg: 3, dof: 2, size: 1, x: 2,
    bonuses: { ws: 4, bs: 4, s: 4, t: 4, ag: 5, int: 4, per: 4, wp: 5, fel: 4, inf: 4, cor: 3, ins: 1 }
  };

  for (const name of w8Keys) {
    const libPower = byName.get(name);
    assert.ok(libPower, `Missing canonical power in PSYCHIC_POWERS_LIBRARY: ${name}`);

    const disc = libPower.system.discipline;
    byDisc[disc] = (byDisc[disc] || 0) + 1;

    // Fresh compilation via compilePsychicPowerMechanics
    const compiled = compilePsychicPowerMechanics({
      name: libPower.name,
      system: structuredClone(libPower.system)
    });
    const ef = compiled.system.effects;
    for (const k of Object.keys(ef)) {
      assert.ok(allowedEffectKeys.has(k), `${name}: unknown effects.${k}`);
    }
    assert.ok(allowedShieldTypes.has(ef.shieldType), `${name}: invalid shieldType=${ef.shieldType}`);
    for (const t of (ef.specialTags || [])) assert.ok(allowedTags.has(t), `${name}: invalid tag ${t}`);
    for (const c of (ef.clearConditions || [])) assert.ok(allowedConds.has(c), `${name}: invalid clearCond ${c}`);
    for (const c of (ef.inflictConditions || [])) assert.ok(allowedConds.has(c.key), `${name}: invalid inflictCond ${c.key}`);
    for (const wp of (ef.weaponBuff?.addProps || [])) assert.ok(WEAPON_PROPERTIES[wp.key], `${name}: invalid weaponBuff prop ${wp.key}`);

    // Clean evaluation at PR=4 + ActiveEffect payload
    const ev = evaluatePsyEffects(compiled, evalCtx4);
    assertNoNaNDeep(ev, `${name}@PR4`);
    const ae = buildPsyActiveEffectData(compiled, ev, { durationRounds: 3 });
    for (const ch of ae.changes) {
      assert.ok(Number.isFinite(Number(ch.value)), `${name}: non-finite AE change ${ch.key}=${ch.value}`);
    }
  }

  // Per-discipline quota verification
  assert.ok((byDisc.toadAstartes || 0) >= 55, `Expected >= 55 toadAstartes, got ${byDisc.toadAstartes}`);
  assert.ok((byDisc.sorcery || 0) >= 22, `Expected >= 22 sorcery, got ${byDisc.sorcery}`);
  assert.ok((byDisc.thaumaturgy || 0) >= 20, `Expected >= 20 thaumaturgy, got ${byDisc.thaumaturgy}`);
  assert.ok((byDisc.runesFateBattle || 0) >= 20, `Expected >= 20 runesFateBattle, got ${byDisc.runesFateBattle}`);
  assert.ok((byDisc.spiritSeer || 0) >= 16, `Expected >= 16 spiritSeer, got ${byDisc.spiritSeer}`);
  assert.ok((byDisc.divination || 0) >= 16, `Expected >= 16 divination, got ${byDisc.divination}`);

  // Spot checks of canonical evaluated mechanics at PR=4
  const might = evaluatePsyEffects(byName.get("Might of the Ancients / Мощь Древних"), evalCtx4);
  assert.equal(might.extraReactions, 1);
  assert.equal(might.charBonuses.find(b => b.stat === "ag")?.value, 2);

  const warptime = evaluatePsyEffects(byName.get("Warptime / Искажение Времени"), evalCtx4);
  assert.deepEqual(
    warptime.charBonuses.map(b => `${b.stat}:${b.value}`).sort(),
    ["ag:4", "bs:4", "ws:4"]
  );

  const wingsPhx = evaluatePsyEffects(byName.get("Wings of the Phoenix / Крылья Феникса"), evalCtx4);
  assert.equal(wingsPhx.flyerRating, 18); // 2*(A.b(5)+PR(4))
  assert.equal(wingsPhx.forceFieldRating, 12); // min(66, 3*4)
  assert.equal(wingsPhx.armourAll, 4);

  const sharpness = evaluatePsyEffects(byName.get("Sharpness / Острота"), evalCtx4);
  assert.equal(sharpness.weaponBuff.enabled, true);
  assert.equal(sharpness.weaponBuff.damageMod, 4);
  assert.ok(sharpness.weaponBuff.addProps.some(p => p.key === "eldarRazorSharp"));

  const preternat = evaluatePsyEffects(byName.get("Preternatural Awareness / Сверхъестественное Чутьё"), evalCtx4);
  assert.equal(preternat.charBonuses.find(b => b.stat === "per")?.value, 4);
  assert.equal(preternat.initMod, 3); // deg = 3

  const mist = evaluatePsyEffects(byName.get("Mist Shroud / Саван Тумана"), evalCtx4);
  assert.ok(mist.testMods.some(m => m.scope === "stealth" && m.mod === 20));
});

test("3. ORIGIN_WAVE8_EXTRA_SPECS: >= 55 extra origins (total >= 91), 100% canonical IDs, all 11 Masques & clean runtime resolution", () => {
  const extraKeys = Object.keys(ORIGIN_WAVE8_EXTRA_SPECS);
  const totalKeys = Object.keys(ORIGIN_WAVE6_SPECS);

  assert.ok(extraKeys.length >= 55, `Expected >= 55 extra origins, got ${extraKeys.length}`);
  assert.ok(totalKeys.length >= 91, `Expected >= 91 total origins, got ${totalKeys.length}`);
  assert.equal(totalKeys.length, 36 + extraKeys.length, "Zero collisions with existing 36 Wave 6 origins");

  const worldIds = new Set(AELDARI_WORLDS.map(w => w.id));
  const corsairIds = new Set(AELDARI_CORSAIR_BANDS.map(b => b.id));
  const kabalIds = new Set(DRUKHARI_KABALS.map(k => k.id));
  const wychIds = new Set(DRUKHARI_WYCH_CULTS.map(w => w.id));
  const covenIds = new Set(DRUKHARI_COVENS.map(c => c.id));
  const masqueIds = new Set(HARLEQUIN_MASQUES.map(m => m.id));

  const counts = {};
  for (const [k, spec] of Object.entries(ORIGIN_WAVE8_EXTRA_SPECS)) {
    assert.equal(spec.id, k, `Mismatched origin spec.id for key ${k}`);
    counts[spec.group] = (counts[spec.group] || 0) + 1;

    if (spec.group === "craftworld") assert.ok(worldIds.has(k), `Craftworld ${k} missing in AELDARI_WORLDS`);
    else if (spec.group === "corsairBand") assert.ok(corsairIds.has(k), `Corsair band ${k} missing in AELDARI_CORSAIR_BANDS`);
    else if (spec.group === "kabal") assert.ok(kabalIds.has(k), `Kabal ${k} missing in DRUKHARI_KABALS`);
    else if (spec.group === "wychCult") assert.ok(wychIds.has(k), `Wych cult ${k} missing in DRUKHARI_WYCH_CULTS`);
    else if (spec.group === "coven") assert.ok(covenIds.has(k), `Coven ${k} missing in DRUKHARI_COVENS`);
    else if (spec.group === "masque") assert.ok(masqueIds.has(k), `Masque ${k} missing in HARLEQUIN_MASQUES`);
    else assert.fail(`Unexpected origin group ${spec.group} for ${k}`);

    assert.equal(getOriginWave6Spec(k)?.id, k, `getOriginWave6Spec(${k}) failed`);

    // Resolve via full runtime pipeline
    const actorOpts =
      spec.group === "craftworld" ? { race: "azuriane", world: k } :
      spec.group === "corsairBand" ? { race: "azuriane", band: k } :
      spec.group === "masque" ? { race: "harlequin", harlequinMasque: k, harlequinRoleMask: "light" } :
      { race: "drukhari", drukhariFaction: k };

    const actor = makeActor(actorOpts);
    const derived = resolveWave6CursesSubracesOrigins(actor);
    assert.equal(derived.origin?.id, k, `Runtime origin resolution failed for ${k}`);
    assert.ok(derived.summaryChips.length > 0, `${k} must emit summaryChip`);

    // Exercise testMods, attackMods, damageIn without throwing
    wave6TestMods(actor, { skillKey: "stealth" });
    wave6TestMods(actor, { charKey: "wp" });
    wave6AttackMods(actor, { isMelee: true, targetIsDaemon: true, targetIsAstartes: true });
    wave6DamageIn(actor, { fromPsy: true, isFear: true, subtype: "Ls" });
  }

  // Category quotas
  assert.ok((counts.craftworld || 0) >= 18, `Expected >= 18 craftworlds, got ${counts.craftworld}`);
  assert.ok((counts.corsairBand || 0) >= 10, `Expected >= 10 corsair bands, got ${counts.corsairBand}`);
  assert.ok((counts.kabal || 0) >= 12, `Expected >= 12 kabals, got ${counts.kabal}`);
  assert.ok(((counts.wychCult || 0) + (counts.coven || 0)) >= 12, `Expected >= 12 wychCult+coven, got ${(counts.wychCult || 0) + (counts.coven || 0)}`);
  assert.equal(counts.masque, 3, "All 3 remaining Harlequin Masques covered");

  // Verify 100% of all 11 Harlequin Masques are covered
  for (const m of HARLEQUIN_MASQUES) {
    assert.ok(ORIGIN_WAVE6_SPECS[m.id], `Missing Harlequin Masque ${m.id} in ORIGIN_WAVE6_SPECS`);
  }

  // Canonical spot checks
  const dolthe = makeActor({ race: "azuriane", world: "dolthe" });
  assert.ok(wave6TestMods(dolthe, { skillKey: "stealth" }).some(r => r.deg === 2 && r.auto));

  const ilSaraidh = makeActor({ race: "azuriane", world: "ilSaraidh" });
  assert.equal(resolveWave6CursesSubracesOrigins(ilSaraidh).fearImmune, true);
  assert.equal(wave6DamageIn(ilSaraidh, { fromPsy: true, isMindControl: true }).psyResistBonus, 30);

  const estheria = makeActor({ race: "azuriane", world: "estheriaAnaris" });
  assert.equal(wave6AttackMods(estheria, { isMelee: true, weapon: { name: "Эльдарский Меч", system: { quality: "best" } } }).dmg, 4);

  const crow = makeActor({ race: "azuriane", band: "crowSpirits" });
  assert.equal(resolveWave6CursesSubracesOrigins(crow).fearDelta, 2);
  assert.equal(wave6DamageIn(crow, { isMindControl: true }).psyResistBonus, 60);

  const severedSun = makeActor({ race: "drukhari", drukhariFaction: "kab_rezhushchego_solnca" });
  assert.equal(wave6AttackMods(severedSun, { isMelee: false, rofMode: "full" }).hitMod, 20);

  const twistedSpiral = makeActor({ race: "drukhari", drukhariFaction: "cov_zakruchennoy_spirali" });
  const rTs = resolveWave6CursesSubracesOrigins(twistedSpiral);
  assert.deepEqual(rTs.charBonus, { s: 2, t: 2, ag: 2 });

  const reaperLight = makeActor({ race: "harlequin", harlequinMasque: "reaperMirth", harlequinRoleMask: "light" });
  assert.equal(resolveWave6CursesSubracesOrigins(reaperLight).charValueBonus.fel, 8);
});

test("4. CHAPTER_CURSE_WAVE8_OVERRIDES: >= 20 extra chapters (total >= 39), 17/17 CHAPTER_GENE_MUTS covered & clean curse resolution", () => {
  const extraChKeys = Object.keys(CHAPTER_CURSE_WAVE8_OVERRIDES);
  const totalChKeys = Object.keys(CHAPTER_CURSE_OVERRIDES);

  assert.ok(extraChKeys.length >= 20, `Expected >= 20 extra chapter overrides, got ${extraChKeys.length}`);
  assert.ok(totalChKeys.length >= 39, `Expected >= 39 total chapter overrides, got ${totalChKeys.length}`);
  assert.equal(totalChKeys.length, 19 + extraChKeys.length, "Zero collisions with existing 19 chapter overrides");

  // All 17 CHAPTER_GENE_MUTS chapters are covered in CHAPTER_CURSE_OVERRIDES!
  const geneMutChapters = Object.keys(CHAPTER_GENE_MUTS);
  assert.equal(geneMutChapters.length, 17);
  for (const chId of geneMutChapters) {
    assert.ok(CHAPTER_CURSE_OVERRIDES[chId], `CHAPTER_GENE_MUTS chapter ${chId} must be covered in CHAPTER_CURSE_OVERRIDES`);
  }

  // Build map of canonical chapters in LEGIONS
  const legChapterMap = new Map();
  for (const leg of (Array.isArray(LEGIONS) ? LEGIONS : Object.values(LEGIONS))) {
    const legId = String(leg.id || leg.num).toUpperCase();
    for (const ch of (leg.chapters || [])) {
      legChapterMap.set(ch.id, legId);
    }
  }

  for (const [chId, ov] of Object.entries(CHAPTER_CURSE_WAVE8_OVERRIDES)) {
    assert.ok(legChapterMap.has(chId), `Chapter ${chId} missing in LEGIONS`);
    assert.equal(legChapterMap.get(chId), ov.legion, `Legion mismatch for chapter ${chId}`);

    const specRes = getLegionCurseSpec(ov.legion, chId);
    assert.ok(specRes, `getLegionCurseSpec(${ov.legion}, ${chId}) returned null`);
    assert.equal(specRes.chapterOverride?.name, ov.name);

    const actor = makeActor({ race: "astartes", legion: ov.legion, chapter: chId });
    const derived = resolveWave6CursesSubracesOrigins(actor);
    assert.equal(derived.curse?.id, ov.legion);
    assert.equal(derived.curse?.name, ov.name);
    assert.ok(derived.summaryChips.length > 0);

    wave6TestMods(actor, { charKey: "wp" });
    wave6AttackMods(actor, { isMelee: true, targetIsDaemon: true, targetIsAstartes: true });
    wave6DamageIn(actor, { fromPsy: true, isDaemon: true, subtype: "Fl" });
  }

  // Canonical spot checks
  const exorcist = makeActor({ race: "astartes", legion: "VII", chapter: "exorcists" });
  assert.equal(wave6AttackMods(exorcist, { isMelee: true, targetIsDaemon: true }).hitMod, 10);
  assert.equal(wave6DamageIn(exorcist, { isDaemon: true, isFear: true }).psyResistBonus, 20);

  const blackDragon = makeActor({ race: "astartes", legion: "XVIII", chapter: "blackdragons" });
  assert.equal(wave6DamageIn(blackDragon, { subtype: "Fl" }).dmgReduce, 4);

  const atlantian = makeActor({ race: "astartes", legion: "IX", chapter: "atlantian" });
  assert.ok(wave6TestMods(atlantian, { charKey: "wp" }).some(r => r.key === "w8#chap#atlantian#medit" && r.mod === 20 && r.adv));

  const vermillion = makeActor({ race: "astartes", legion: "IX", chapter: "vermillion" });
  assert.ok(wave6TestMods(vermillion, { charKey: "wp" }).some(r => r.key === "w6#curse#IX#thirst" && r.mod === 60));

  const gkToad = makeActor({ race: "astartes", legion: "GK", chapter: "gk-toad" });
  assert.equal(resolveWave6CursesSubracesOrigins(gkToad).charBonus.wp, 2);
  assert.equal(wave6DamageIn(gkToad, { fromPsy: true }).psyResistBonus, 30);
});
