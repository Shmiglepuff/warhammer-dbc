// tests/primaris-gdoc.test.mjs
// Проверка замены правил Примарис по документу (строго только Примарис, без прочих субрас).

import test from "node:test";
import assert from "node:assert/strict";

import { RACES, SUBRACES, SUBRACE_DATA } from "../module/constants/races.mjs";
import { ARCHETYPES } from "../module/constants/archetypes.mjs";
import { LOYALIST_ARCHETYPES, LOYALIST_TALENTS_LIBRARY } from "../module/constants/loyalists.mjs";
import { AELDARI_WEAPONS } from "../module/constants/aeldari-weapons.mjs";
import { AELDARI_ARMOR } from "../module/constants/aeldari-armor.mjs";
import { PRIMARIS_RACE_TRAITS } from "../module/constants/traits-library.mjs";
import { GENE_SEED_ORGANS, PRIMARIS_GENE_ORGANS } from "../module/constants/gene-seed.mjs";
import { physiology, organRows } from "../module/helpers/physiology.mjs";
import { prepareCharacterData } from "../module/data/derived/character/index.mjs";
import {
  CreationMixin,
  PRIMARIS_RACE_GEAR,
  primarisOverrideArchGear,
  isLegionPrimarisWeapon,
  effectiveGearRarity,
  creationGearDocAllowed
} from "../module/sheets/character/creation.mjs";

function makeGearHost() {
  const host = Object.create(CreationMixin.prototype);
  host._splitTopLevel = str => {
    const out = [];
    let d = 0, cur = "";
    for (const ch of String(str || "")) {
      if (ch === "(") d++;
      else if (ch === ")") d = Math.max(0, d - 1);
      if (d === 0 && ch === ",") {
        if (cur.trim()) out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  };
  return host;
}

function makeAstartesActor({ subrace = "", lost = [], woundsMax = 20 } = {}) {
  const raceTraits = RACES.astartes.traits.map((t, i) => ({
    id: `rt${i}`,
    name: t.name,
    type: "trait",
    system: {
      benefit: t.benefit || "",
      rating: t.rating || 0,
      hasRating: Boolean(t.hasRating),
      effects: { ...(t.effects || {}) }
    }
  }));
  const subTraits = subrace === "primaris"
    ? SUBRACE_DATA.primaris.traits.map((t, i) => ({
        id: `st${i}`,
        name: t.name,
        type: "trait",
        system: {
          benefit: t.benefit || "",
          rating: t.rating || 0,
          hasRating: Boolean(t.hasRating),
          effects: { ...(t.effects || {}) }
        }
      }))
    : [];
  const items = [...raceTraits, ...subTraits];
  const system = {
    race: "astartes",
    subrace,
    alignment: "heretic",
    geneSeed: { legion: "", chapter: "", lost },
    characteristics: {
      ws: { base: 40, advance: 0, improvement: "none", supernatural: 0 },
      bs: { base: 40, advance: 0, improvement: "none", supernatural: 0 },
      s:  { base: 40, advance: 0, improvement: "none", supernatural: 0 },
      t:  { base: 40, advance: 0, improvement: "none", supernatural: 0 },
      ag: { base: 40, advance: 0, improvement: "none", supernatural: 0 },
      int:{ base: 40, advance: 0, improvement: "none", supernatural: 0 },
      per:{ base: 40, advance: 0, improvement: "none", supernatural: 0 },
      wp: { base: 40, advance: 0, improvement: "none", supernatural: 0 },
      fel:{ base: 30, advance: 0, improvement: "none", supernatural: 0 },
      inf:{ base: 25, advance: 0, improvement: "none", supernatural: 0 }
    },
    wounds: { value: woundsMax, max: woundsMax, critical: 0 },
    fatigue: { value: 0, max: 0 },
    corruption: { value: 0, limit: 100 },
    insanity: { value: 0, limit: 100 },
    fate: { value: 2, max: 2, burned: 0 },
    skills: {},
    conditions: {},
    experience: { total: 2000, spentOther: 0 }
  };
  return {
    type: "character",
    name: "Test Astartes",
    system,
    _source: { system: { wounds: { max: woundsMax }, fate: { max: 2 } } },
    items,
    flags: {}
  };
}

test("SUBRACE_DATA.primaris matches Google Doc spec (2000 XP, all Astartes, exact 3 organs, plus pureSeeded)", () => {
  assert.deepEqual(RACES.astartes.subraces, ["primaris", "pureSeeded"], "Primaris and Pure-seeded should be the Astartes subraces from Google Doc");
  assert.equal(SUBRACES.pureSeeded, "Чистокровный");
  assert.equal(SUBRACES.inductii, undefined);
  assert.equal(SUBRACES.neophyte, undefined);
  assert.equal(SUBRACES.pseudoAstartes, undefined);

  const p = SUBRACE_DATA.primaris;
  assert.equal(p.label, "Примарис");
  assert.equal(p.cost, 2000);
  assert.equal(Boolean(p.loyalOnly), false, "Primaris must be available to any Astartes, not loyalOnly");
  assert.equal(p.traits.length, 3);

  const [sinew, mag, furnace] = p.traits;
  assert.equal(sinew.name, "Sinew Coils / Витые Жилы");
  assert.deepEqual(sinew.effects.charBonuses, [{ stat: "s", value: 1 }, { stat: "t", value: 1 }]);
  assert.equal(sinew.effects.woundsBonus, 1);
  assert.equal(sinew.effects.naturalArmour ?? 0, 0, "Sinew Coils must not grant Natural Armour");
  assert.match(sinew.benefit, /Poor\.Q.*Не получает \+1 рану/i);
  assert.match(sinew.benefit, /Good\.Q.*\+10.*Athletics/i);
  assert.match(sinew.benefit, /Best\.Q.*\+10.*Acrobatics/i);

  assert.equal(mag.name, "Magnificat / Магнификат");
  assert.deepEqual(mag.effects.charBonuses, [{ stat: "s", value: 1 }, { stat: "t", value: 1 }]);
  assert.equal(mag.effects.woundsBonus, 1);
  assert.match(mag.benefit, /Poor\.Q.*Не получает \+1 рану/i);
  assert.match(mag.benefit, /Good\.Q.*\+2 раны/i);
  assert.match(mag.benefit, /Best\.Q.*\+3 раны/i);

  assert.equal(furnace.name, "Belisarian Furnace / Велизариево Горнило");
  assert.match(furnace.benefit, /Regeneration \(\+T\.b\)/);
  assert.match(furnace.benefit, /\+5×T\.b/);
  assert.match(furnace.benefit, /Poor\.Q.*Regeneration/);
  assert.match(furnace.benefit, /Good\.Q.*\+30/);
  assert.match(furnace.benefit, /Best\.Q.*Regeneration \(\+5\)/);

  assert.equal(PRIMARIS_RACE_TRAITS.length, 3);
  assert.deepEqual(PRIMARIS_RACE_TRAITS.map(t => t.name), p.traits.map(t => t.name));
});

test("Derived stats for Primaris yield UnS (6), UnT (6), +2 Wounds, 0 Natural Armour, and support organ loss", () => {
  const actor = makeAstartesActor({ subrace: "primaris", woundsMax: 20 });
  prepareCharacterData(actor);

  // Base 40 → base bonus 4 + Astartes Un(4) + Sinew Coils (+1) + Magnificat (+1) = 4 + 6 = 10
  assert.equal(actor.system.traitCharBonus.s, 6);
  assert.equal(actor.system.traitCharBonus.t, 6);
  assert.equal(actor.system.characteristics.s.bonus, 10);
  assert.equal(actor.system.characteristics.t.bonus, 10);
  assert.equal(actor.system.traitWoundsBonus, 2);
  assert.equal(actor.system.wounds.max, 22);
  assert.equal(actor.system.armor?.body?.ap ?? 0, 0);

  // Gene-Seed panel inserts the 3 Primaris organs between Biscopea (#3) and Haemastamen (#4)
  const rows = organRows(actor);
  assert.equal(rows.length, GENE_SEED_ORGANS.length + PRIMARIS_GENE_ORGANS.length);
  assert.equal(rows[2].id, "biscopea");
  assert.equal(rows[3].id, "sinewCoils");
  assert.equal(rows[4].id, "magnificat");
  assert.equal(rows[5].id, "belisarianFurnace");
  assert.equal(rows[6].id, "haemastamen");

  // Regular Astartes only sees the 19 base organs
  const baseMarine = makeAstartesActor({ subrace: "" });
  assert.equal(organRows(baseMarine).length, 19);

  // Losing Sinew Coils reduces UnS, UnT, and Wounds by 1 each
  const woundedPrimaris = makeAstartesActor({ subrace: "primaris", lost: ["sinewCoils"], woundsMax: 20 });
  prepareCharacterData(woundedPrimaris);
  assert.equal(physiology(woundedPrimaris).delta.s, -1);
  assert.equal(physiology(woundedPrimaris).delta.t, -1);
  assert.equal(physiology(woundedPrimaris).delta.wounds, -1);
  assert.equal(woundedPrimaris.system.traitCharBonus.s, 5);
  assert.equal(woundedPrimaris.system.traitCharBonus.t, 5);
  assert.equal(woundedPrimaris.system.wounds.max, 21);
});

test("Primaris starting gear overrides race, chosen, seeker, havoc, sorcerer, and replaces any starting armor with Mk X Primaris", () => {
  const host = makeGearHost();

  // Race + Champion (no arch weapon override, gets Mk X Primaris & new race weapon choices)
  const champPlan = host._buildCreationGearPlan({
    race: RACES.astartes, sub: SUBRACE_DATA.primaris, subKey: "primaris",
    arch: ARCHETYPES.champion, archKey: "champion", isAstartes: true
  });
  assert.ok(champPlan.resolved.includes("Mk X Primaris"));
  assert.ok(!champPlan.resolved.some(x => /Mk III-VII/i.test(x)));
  const raceChoice = champPlan.choiceDefs.find(c => c.includes("L. Bolt Rifle"));
  assert.deepEqual(raceChoice, ["L. Bolter", "L. Bolt Pistol", "L. Heavy Bolt Pistol", "L. Bolt Rifle"]);

  // Chosen
  const chosenPlan = host._buildCreationGearPlan({
    race: RACES.astartes, sub: SUBRACE_DATA.primaris, subKey: "primaris",
    arch: ARCHETYPES.chosen, archKey: "chosen", isAstartes: true
  });
  assert.ok(chosenPlan.choiceDefs.some(c => c.includes("Pyreblaster") && c.includes("L. Flamer")));
  assert.ok(chosenPlan.choiceDefs.some(c =>
    c.includes("Plasma Incinerator") && c.includes("Assault Plasma Incinerator") && c.includes("Melta Rifle")
  ));

  // Seeker
  const seekerPlan = host._buildCreationGearPlan({
    race: RACES.astartes, sub: SUBRACE_DATA.primaris, subKey: "primaris",
    arch: ARCHETYPES.seeker, archKey: "seeker", isAstartes: true
  });
  const seekerWeapons = seekerPlan.choiceDefs[0];
  for (const w of ["Auto Bolt Rifle", "Heavy Bolt Rifle", "Shrike Bolt Rifle", "Las-Fusil", "L. Combi-Bolter"]) {
    assert.ok(seekerWeapons.includes(w), `Seeker choice missing ${w}`);
  }
  assert.ok(seekerPlan.choiceDefs.some(c => c.some(o => /Хот-Шот Дампер для Лаз Фузеи/i.test(o))));

  // Havoc
  const havocPlan = host._buildCreationGearPlan({
    race: RACES.astartes, sub: SUBRACE_DATA.primaris, subKey: "primaris",
    arch: ARCHETYPES.havoc, archKey: "havoc", isAstartes: true
  });
  const havocWeapons = havocPlan.choiceDefs[0];
  for (const w of ["Assault Bolter", "Plasma Exterminator", "Heavy Melta Rifle", "Accelerator Autocannon"]) {
    assert.ok(havocWeapons.includes(w), `Havoc choice missing ${w}`);
  }

  // Sorcerer
  const sorcPlan = host._buildCreationGearPlan({
    race: RACES.astartes, sub: SUBRACE_DATA.primaris, subKey: "primaris",
    arch: ARCHETYPES.sorcerer, archKey: "sorcerer", isAstartes: true
  });
  assert.ok(sorcPlan.choiceDefs.some(c => c.includes("L. Bolt Pistol") && c.includes("Heavy Bolt Pistol")));

  // Loyalist Scout & Grey Knight starting armor replaced cleanly with single Mk X Primaris
  assert.ok(!/Scout Carapace/i.test(primarisOverrideArchGear(LOYALIST_ARCHETYPES.loyal18, "loyal18")));
  assert.ok(!/Power Armour/i.test(primarisOverrideArchGear(LOYALIST_ARCHETYPES.loyal24, "loyal24")));
  assert.ok(/Шлем-череп/i.test(primarisOverrideArchGear(LOYALIST_ARCHETYPES.loyal22, "loyal22")), "Chaplain skull helm must stay");
  assert.match(PRIMARIS_RACE_GEAR, /^Mk X Primaris/);
});

test("Primaris reduces rarity of Legion (P) weapons by 1 at creation and does NOT stack with Ancient Warrior", () => {
  const boltRifle = AELDARI_WEAPONS.find(w => w.name === "Болт Винтовка");
  const accelAuto = AELDARI_WEAPONS.find(w => w.name === "Ускорительная Автопушка");
  const stdBolter = AELDARI_WEAPONS.find(w => w.name === "Болтер (Астартес)");
  const mkX = AELDARI_ARMOR.find(a => a.name === "Мк X Примарис");

  assert.ok(boltRifle && accelAuto && stdBolter && mkX, "Expected Primaris compendium entries to exist");
  assert.equal(isLegionPrimarisWeapon(boltRifle), true);
  assert.equal(isLegionPrimarisWeapon(accelAuto), true);
  assert.equal(isLegionPrimarisWeapon(stdBolter), false);
  assert.equal(isLegionPrimarisWeapon(mkX), false);

  const primCtx = { raceKey: "astartes", subKey: "primaris", sub: SUBRACE_DATA.primaris, isAstartes: true, align: "heretic" };
  const baseCtx = { raceKey: "astartes", subKey: "", isAstartes: true, align: "heretic" };
  const awCtx   = { ...primCtx, talents: ["Ancient Warrior / Древний Воин"] };

  // Bolt Rifle base rarity = 2 → Primaris = 1, regular Astartes = 2, Primaris + Ancient Warrior = 2 (no stack!)
  assert.equal(effectiveGearRarity(boltRifle, baseCtx).rarity, 2);
  assert.equal(effectiveGearRarity(boltRifle, primCtx).rarity, 1);
  assert.equal(effectiveGearRarity(boltRifle, primCtx).shift, -1);
  assert.equal(effectiveGearRarity(boltRifle, awCtx).rarity, 2);

  // Accelerator Autocannon (IMP_ACAN folder, Legion (P), base rarity = 3) → Chaos Primaris allowed with R2!
  assert.equal(effectiveGearRarity(accelAuto, primCtx).rarity, 2);
  assert.equal(creationGearDocAllowed(accelAuto, { kind: "gear", rarity: 4 }, primCtx), true);

  // Standard Legion (non-P) bolter is NOT reduced
  assert.equal(effectiveGearRarity(stdBolter, primCtx).rarity, 2);
});

test("Primaris talents in loyalists.mjs reference Велизариево Горнило and new armour fitting rule", () => {
  const vet = LOYALIST_TALENTS_LIBRARY.find(t => /Veteran of Two Eras/i.test(t.name));
  const sb  = LOYALIST_TALENTS_LIBRARY.find(t => /Second Birth/i.test(t.name));
  assert.ok(vet && sb);
  assert.match(vet.system.benefit, /без доводки как от мутации/i);
  assert.match(sb.system.benefit, /Велизариево Горнило/i);
  assert.doesNotMatch(sb.system.benefit, /Велизарианская Печь/i);
});
