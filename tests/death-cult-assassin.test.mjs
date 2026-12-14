import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { BOOKS, BOOK_ORDER, normalizeBookKey } from "../module/constants/books.mjs";
import { ARCHETYPES } from "../module/constants/archetypes.mjs";
import { RACES } from "../module/constants/races.mjs";
import { ELITE_ARCHETYPES, ELITE_TRAITS_LIBRARY, ELITE_TALENTS_LIBRARY } from "../module/constants/elite-archetypes.mjs";
import { TRAIT_LIBRARY } from "../module/constants/traits-library.mjs";
import { WEAPON_MODS_LIBRARY } from "../module/constants/weapon-mods-library.mjs";
import { GEAR_LIBRARY } from "../module/constants/gear-library.mjs";
import { CHEMISTRY_LIBRARY } from "../module/constants/chemistry-library.mjs";
import { BESTIARY_LIBRARY } from "../module/constants/bestiary-library.mjs";
import { WEAPON_PROPERTIES } from "../module/constants/weapon-properties.mjs";
import {
  DEATH_CULT_BOOK_KEY,
  DEATH_CULT_WEAPONS,
  DEATH_CULT_CAMPAIGN_TABLES,
  rollDeathCultCell
} from "../module/constants/death-cult.mjs";
import { eliteEmblemKey } from "../module/constants/elite-icons.mjs";
import { archetypeArtKey } from "../module/constants/archetype-art.mjs";
import { archetypeIconKey } from "../module/constants/chargen-iconography.mjs";
import { CharGenStateDraftMixin } from "../module/apps/chargen/state-draft.mjs";
import { bestiaryArtKey, resolveBestiaryArt, BESTIARY_ART_KEYS } from "../module/constants/bestiary-portraits.mjs";
import { checkToken, eliteReqRows, eliteCharParts, orOptions } from "../module/sheets/character/elite-requirements.mjs";
import {
  hasLightShroud,
  hasDanceOfDeath,
  creedDoctrineOf,
  isCloseContactAttack
} from "../module/helpers/death-cult.mjs";
import { registerDeathCultMechanics } from "../module/deathcult/boot.mjs";
import { talentTestMods, talentAttackContext, talentRollFx } from "../module/constants/talent-mechanics.mjs";
import { calcDetailedReactions } from "../module/automation/combat/reactions/pool.mjs";
import { buildAttackProfile } from "../module/combat/attack/profile.mjs";
import { prepareHordeData } from "../module/data/derived/horde.mjs";
import { BUILTIN_TABLES_40K, rollBuiltin40kTable } from "../module/apps/gm-console/adapter.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

registerDeathCultMechanics();

test("Death Cult book key registered in BOOKS, BOOK_ORDER and aliases", () => {
  assert.equal(BOOKS[DEATH_CULT_BOOK_KEY], "Ассасин и Культ Смерти");
  assert.ok(BOOK_ORDER.includes("deathcult"));
  assert.equal(normalizeBookKey("deathcult"), "deathcult");
  assert.equal(normalizeBookKey("death-cult"), "deathcult");
  assert.equal(normalizeBookKey("Культ Смерти"), "deathcult");
});

test("Base archetype Ассасин registered with exact stats and race allowlist", () => {
  const a = ARCHETYPES.assassin;
  assert.ok(a, "ARCHETYPES.assassin exists");
  assert.equal(a.name, "Ассасин");
  assert.equal(a.race, "human");
  assert.equal(a.book, "deathcult");
  assert.equal(a.wounds, "10+1d5");
  assert.deepEqual(a.charBonus, { ag: 5, per: 2 });
  assert.match(a.trait.name, /Anatomy of Death/i);
  assert.equal(archetypeArtKey({ name: "Ассасин", race: "Человек" }), "arch-deathcult");

  // Allowed races: Человек (via Все Архетипы Людей), Ратлинг, Гарпия, Нага, Сплайс, Йигори
  for (const rKey of ["ratling", "harpy", "naga", "splice", "yigori"]) {
    assert.ok(RACES[rKey].archetypes.includes("Ассасин"), `Race ${rKey} allows Ассасин`);
  }
  // Excluded races: Ogryn, Squat, Beastman, Replicant
  for (const rKey of ["ogryn", "squat", "beastman", "replicant"]) {
    assert.ok(!RACES[rKey].archetypes.includes("Ассасин"), `Race ${rKey} must not include Ассасин`);
  }

  // Base trait seeded in TRAIT_LIBRARY
  assert.ok(TRAIT_LIBRARY.some(t => /Anatomy of Death/i.test(t.name) && t.system?.book === "deathcult"));
});

test("Elite archetype Ассасин Культа Смерти: requirements, charBonus, orOptions, 3 traits, 9 talents", () => {
  const elite = ELITE_ARCHETYPES.find(e => e.name === "Ассасин Культа Смерти");
  assert.ok(elite, "Ассасин Культа Смерти exists in ELITE_ARCHETYPES");
  assert.equal(elite.race, "Человек");
  assert.equal(elite.group, "Культы Смерти");
  assert.equal(elite.book, "deathcult");
  assert.equal(elite.traits.length, 3);
  assert.equal(elite.talents.length, 9);
  assert.equal(eliteEmblemKey(elite), "assassin");
  assert.equal(archetypeArtKey({ name: elite.name, group: elite.group, race: elite.race }), "arch-deathcult");

  // charBonus parses cleanly into WS/BS choice +5, A +5, P +2
  const parts = eliteCharParts(elite.charBonus);
  assert.equal(parts.length, 3);
  assert.deepEqual(parts[0].stats, ["ws", "bs"]);
  assert.equal(parts[0].amount, 5);
  assert.deepEqual(parts[1].stats, ["ag"]);
  assert.equal(parts[1].amount, 5);
  assert.deepEqual(parts[2].stats, ["per"]);
  assert.equal(parts[2].amount, 2);

  // freeTraits orOptions parses Unnatural WS (+2) или Unnatural BS (+2)
  assert.deepEqual(orOptions("Unnatural WS (+2) или Unnatural BS (+2)"), [
    "Unnatural WS (+2)",
    "Unnatural BS (+2)"
  ]);

  // Negative trait requirement check: Нет Трейта Mechanicum Implants
  const cleanActor = { system: {}, items: [] };
  const mechActor = { system: {}, items: [{ type: "trait", name: "Mechanicum Implants / Импланты Механикус" }] };
  assert.equal(checkToken("Нет Трейта Mechanicum Implants", cleanActor).ok, true);
  assert.equal(checkToken("Нет Трейта Mechanicum Implants", mechActor).ok, false);

  // Full req rows on a qualifying character
  const qualified = {
    system: {
      race: "human",
      experience: { current: 4000, spentElite: 0 },
      characteristics: { ws: { total: 45 }, bs: { total: 30 }, ag: { total: 50 } },
      skills: {
        acrobatics: { rank: "trained" },
        dodge: { rank: "trained" },
        stealth: { rank: "trained" },
        medicae: { rank: "knows" }
      },
      groupSkills: { scholasticLore: [{ specialty: "Имперское Кредо", rank: "knows" }] }
    },
    items: [
      { type: "talent", name: "Jaded / Закалённый" },
      { type: "talent", name: "Flip / Кувырок" },
      { type: "talent", name: "Hard Target / Трудная Цель" },
      { type: "talent", name: "Step Aside / Шаг в Сторону" },
      { type: "talent", name: "Sure Strike / Верный Удар" }
    ]
  };
  const rows = eliteReqRows(elite, qualified);
  assert.ok(rows.length >= 10);
  for (const r of rows) {
    if (/^Раса:/i.test(r.text)) continue;
    assert.equal(r.ok, true, `Expected req satisfied: ${r.text} (got ${r.ok}, have=${r.have})`);
  }

  // Compendium libraries carry book: "deathcult"
  const seededTraits = ELITE_TRAITS_LIBRARY.filter(t => t.folder === "Ассасин Культа Смерти");
  const seededTalents = ELITE_TALENTS_LIBRARY.filter(t => t.folder === "Ассасин Культа Смерти");
  assert.equal(seededTraits.length, 3);
  assert.equal(seededTalents.length, 9);
  assert.ok(seededTraits.every(t => t.system.book === "deathcult"));
  assert.ok(seededTalents.every(t => t.system.book === "deathcult"));
});

test("Death Cult Arsenal: 6 weapons, 2 weapon mods, 2 gear items, 2 poisons with valid properties", () => {
  assert.equal(DEATH_CULT_WEAPONS.length, 6);
  for (const w of DEATH_CULT_WEAPONS) {
    assert.equal(w.system.book, "deathcult");
    for (const p of w.system.weaponProps) {
      assert.ok(WEAPON_PROPERTIES[p.key], `Valid weapon property key '${p.key}' on ${w.name}`);
    }
  }
  const misericorde = DEATH_CULT_WEAPONS.find(w => /Misericorde/i.test(w.name));
  assert.equal(misericorde.system.profileLabel, "Нож");
  assert.equal(misericorde.system.penetration, 3);

  const powGreat = DEATH_CULT_WEAPONS.find(w => /Power Executioner's Greatblade/i.test(w.name));
  assert.equal(powGreat.system.damage, "2d10+5");
  assert.equal(powGreat.system.damageType, "energy");
  assert.equal(powGreat.system.penetration, 7);

  // Mods, gear, poisons wired into main libraries
  assert.ok(WEAPON_MODS_LIBRARY.some(m => /Reverse-Balanced Hilt/i.test(m.name)));
  assert.ok(WEAPON_MODS_LIBRARY.some(m => /Blood Reservoir/i.test(m.name)));
  assert.ok(GEAR_LIBRARY.some(g => /Death Cult Shroud/i.test(g.name)));
  assert.ok(GEAR_LIBRARY.some(g => /Exsanguinator Vial/i.test(g.name)));
  assert.ok(CHEMISTRY_LIBRARY.some(c => /Mute-Venom/i.test(c.name) && c.system.drugCategory === "poison"));
  assert.ok(CHEMISTRY_LIBRARY.some(c => /Sanguine Bloom/i.test(c.name) && c.system.drugCategory === "poison"));
});

test("Death Cult Bestiary: 4 NPCs + 1 Horde with bespoke portraits and tokens on disk", () => {
  const dcActors = BESTIARY_LIBRARY.filter(a => a.system?.book === "deathcult");
  assert.equal(dcActors.length, 5);

  const horde = dcActors.find(a => a.type === "horde");
  assert.ok(horde, "Horde actor exists");
  assert.equal(horde.system.magnitude.value, 20);
  const hCopy = structuredClone(horde);
  prepareHordeData(hCopy);
  assert.equal(hCopy.system.derived.magSize, 2);
  assert.equal(hCopy.system.movement.halfMove, 4);
  assert.equal(hCopy.system.movement.run, 24);
  assert.equal(hCopy.system.derived.meleeTargets, 4);

  // Portraits & tokens map to bespoke dc_* keys (NOT GSC for Выводок Послушников!)
  const expectedKeys = new Set(["dc_novice", "dc_sanguinary", "dc_silent_blade", "dc_executioner_master", "dc_horde"]);
  for (const rec of dcActors) {
    const key = bestiaryArtKey(rec);
    assert.ok(expectedKeys.has(key), `Bestiary art key for ${rec.name} should be dc_*, got ${key}`);
    assert.ok(BESTIARY_ART_KEYS.includes(key));
    const art = resolveBestiaryArt(rec);
    assert.match(art.img, new RegExp(`portraits/${key}\\.webp$`));
    assert.match(art.token, new RegExp(`tokens/${key}\\.webp$`));
    // Verify files exist on disk
    assert.ok(fs.existsSync(path.join(ROOT, "assets/bestiary/portraits", `${key}.webp`)));
    assert.ok(fs.existsSync(path.join(ROOT, "assets/bestiary/tokens", `${key}.webp`)));
    assert.ok(fs.existsSync(path.join(ROOT, "assets/bestiary/thumbs", `${key}.webp`)));
  }
  assert.ok(fs.existsSync(path.join(ROOT, "assets/chargen-art/arch-deathcult.webp")));
});

test("Runtime mechanics: Light Shroud, Dance of Death (+1 evade reaction, Удар с Хода Pen/Dmg/Evade), Darkness, Creed, One Strike", () => {
  const baseActor = {
    type: "character",
    system: {
      characteristics: {
        ws: { total: 64, bonus: 8 },
        bs: { total: 52, bonus: 7 },
        s: { total: 35, bonus: 3 },
        t: { total: 38, bonus: 3 },
        ag: { total: 56, bonus: 7 },
        per: { total: 48, bonus: 4 }
      },
      conditions: {}
    },
    items: [
      { type: "armor", name: "Mesh Armour", system: { equipped: true, head: 4, body: 4, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4, maxAgility: 100, properties: [] } },
      { type: "trait", name: "Dance of Death / Танец Смерти", system: {} },
      { type: "trait", name: "Darkness — My Old Friend / Тень — Мой Давний Друг", system: {} },
      { type: "trait", name: "Creed of the Cult (Палачи) / Кредо Культа", system: {} },
      { type: "trait", name: "Anatomy of Death / Анатомия Смерти", system: {} },
      { type: "talent", name: "Step Aside / Шаг в Сторону", system: {} },
      { type: "talent", name: "One Strike, One Death / Один Удар — Одна Смерть", system: {} }
    ]
  };

  // Light Shroud active with Mesh AP 4
  assert.equal(hasLightShroud(baseActor), true);
  assert.equal(hasDanceOfDeath(baseActor), true);
  assert.equal(creedDoctrineOf(baseActor), "executioner");

  // Reactions: 1 base + 1 Step Aside + 1 Dance of Death = 3
  const reactLight = calcDetailedReactions(baseActor);
  assert.equal(reactLight.total, 3);
  assert.equal(reactLight.evadeOnly, 2);

  // Heavy / AP>4 / Hard / Max.A armor disables Light Shroud and removes Dance of Death reaction
  const carapaceActor = structuredClone(baseActor);
  carapaceActor.items[0].system.body = 5;
  assert.equal(hasLightShroud(carapaceActor), false);
  assert.equal(calcDetailedReactions(carapaceActor).total, 2);

  const hardArmorActor = structuredClone(baseActor);
  hardArmorActor.items[0].system.properties = ["hard"];
  assert.equal(hasLightShroud(hardArmorActor), false);

  const maxAgActor = structuredClone(baseActor);
  maxAgActor.items[0].system.maxAgility = 50;
  assert.equal(hasLightShroud(maxAgActor), false);

  // Darkness — My Old Friend (+20 Stealth in shadows/smoke/darkness)
  const stealthMods = talentTestMods(baseActor, { skillKey: "stealth" });
  assert.ok(stealthMods.some(m => m.key === "dc-darkness-stealth" && m.mod === 20));

  // Attack context & Roll FX: 2H Executioner Greatblade with Удар с Хода (+4 halfAg + 2 Палачи = +6 Pen, -15 targetEvadeMod)
  const greatblade = DEATH_CULT_WEAPONS.find(w => /Power Executioner's Greatblade/i.test(w.name));
  const atkCtx = talentAttackContext(baseActor, greatblade, { isMelee: true });
  assert.ok(atkCtx.toggles.some(t => t.key === "dc-dash-strike"));
  assert.ok(atkCtx.toggles.some(t => t.key === "dc-anatomy"));
  assert.ok(atkCtx.toggles.some(t => t.key === "dc-one-strike"));

  const fxMelee = talentRollFx({ actor: baseActor, weapon: greatblade, isMelee: true, toggles: ["dc-dash-strike", "dc-one-strike"] });
  assert.equal(fxMelee.pen, 6); // ceil(7/2)=4 + 2 Палачи
  assert.equal(fxMelee.dmg, 0); // melee gets Pen only, not extra flat Dmg
  assert.equal(fxMelee.targetEvadeMod, -15);
  assert.ok(fxMelee.props.some(p => p.key === "proven" && p.rating === 7)); // min(7, wsB=8) = 7

  // Profile propagates targetEvadeMod & shieldRatingPenalty from tfx
  const pistol = { name: "Needler Pistol", system: { weaponClass: "pistol", weaponType: "needler", damage: "1d10+1", damageType: "rending", penetration: 2, weaponProps: [] } };
  assert.equal(isCloseContactAttack(pistol, { isMelee: false }), true);
  const prof = buildAttackProfile(baseActor, pistol, "single", { talentToggles: ["dc-dash-strike", "dc-one-strike"] });
  assert.equal(prof.tfx.pen, 4);
  assert.equal(prof.tfx.dmg, 4); // ranged Close Contact non-thrown gets +ceil(AgB/2) Dmg too
  assert.equal(prof.targetEvadeMod, -15);
  assert.equal(prof.shieldRatingPenalty, 14); // 2 * bsB(7)
  assert.ok(prof.wProps.some(p => p.key === "precise")); // Executioner pistol passive
  assert.equal(prof.wp.calledShotMod, 20);
});

test("Death Cult Campaign Generator (4×1d10) and GM Console builtin table", async () => {
  assert.equal(DEATH_CULT_CAMPAIGN_TABLES.hideout.length, 10);
  assert.equal(DEATH_CULT_CAMPAIGN_TABLES.initiation.length, 10);
  assert.equal(DEATH_CULT_CAMPAIGN_TABLES.dogma.length, 10);
  assert.equal(DEATH_CULT_CAMPAIGN_TABLES.patron.length, 10);
  assert.equal(DEATH_CULT_CAMPAIGN_TABLES.hooks.length, 4);

  const cell = rollDeathCultCell(() => 0.0);
  assert.deepEqual(cell.rolls, { hideout: 1, initiation: 1, dogma: 1, patron: 1 });
  assert.match(cell.hideout, /Нижние трюмы/);

  assert.ok(BUILTIN_TABLES_40K.some(t => t.key === "deathCultCell"));
  const rolled = await rollBuiltin40kTable("deathCultCell", { silent: true });
  assert.ok(rolled?.title && /Ячейка Культа Смерти/.test(rolled.title));
  assert.match(rolled.body, /Убежище/);
  assert.match(rolled.body, /Обряд посвящения/);
});

test("Base archetype Ассасин is available to loyalists, renegades and heretics in CharGen _archList", () => {
  assert.equal(ARCHETYPES.assassin.allowLoyalist, true);
  assert.equal(archetypeIconKey("assassin"), "dagger");

  const listFor = (raceKey, align, subKey = "") => {
    const ctx = { S: { raceKey, subKey, align, legion: "", cultLegion: "" }, _noAlign: () => false };
    return CharGenStateDraftMixin.prototype._archList.call(ctx).map(([k]) => k);
  };

  for (const align of ["loyalist", "renegade", "heretic"]) {
    for (const rk of ["human", "ratling", "harpy", "naga", "splice", "yigori"]) {
      assert.ok(listFor(rk, align).includes("assassin"), `Expected assassin for ${rk} (${align})`);
    }
    for (const rk of ["ogryn", "squat", "beastman", "replicant", "astartes"]) {
      assert.ok(!listFor(rk, align).includes("assassin"), `Expected no assassin for ${rk} (${align})`);
    }
  }
});
