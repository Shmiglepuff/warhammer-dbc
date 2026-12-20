import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { PRE_CORE_BUNDLES } from "../module/helpers/lazy-css.mjs";
import { LAZY_CSS_BUNDLES } from "../tools/build-release.mjs";
import { forgeCatalog, inferThreat } from "../module/constants/bestiary-forge.mjs";
import { GP_KINDS } from "../module/apps/chargen/constants.mjs";
import { SHIELD_COMPENDIUM, ELDAR_SHIELDS } from "../module/constants/shields.mjs";
import { creationGearDocAllowed, effectiveGearRarity } from "../module/sheets/character/creation/gear-rules.mjs";
import {
  itemSizeStr, itemFitsSlot, resolveRigProfile, expandSlots,
  BELT_MOUNT_MODES, normalizeBeltMounts, classifyWeaponForRig
} from "../module/constants/rig.mjs";
import {
  normalizePsyFocuses, psyFocusDisciplineGroups, addPsyFocus, removePsyFocus
} from "../module/constants/psyker.mjs";
import { applyPsykerContext } from "../module/sheets/helpers/powers.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("Item 1: Vehicle & StarSystem sheets load pre-core shx layout CSS and keep 3-col header grid", () => {
  assert.ok(Array.isArray(LAZY_CSS_BUNDLES.shx), "LAZY_CSS_BUNDLES.shx must exist");
  assert.ok(LAZY_CSS_BUNDLES.shx.includes("cog/cog-ship.css"), "shx bundle must contain cog/cog-ship.css");
  assert.ok(!LAZY_CSS_BUNDLES.ship.includes("cog/cog-ship.css"), "ship post-core bundle must not duplicate cog/cog-ship.css");
  assert.ok(PRE_CORE_BUNDLES.has("shx"), "shx must be in PRE_CORE_BUNDLES so cascade order matches dev");

  assert.match(read("module/sheets/vehicle-sheet.mjs"), /ensureStyles\(\s*\[\s*"shx"\s*,\s*"vehicle"\s*\]\s*\)/);
  assert.match(read("module/sheets/ship-sheet.mjs"), /ensureStyles\(\s*\[\s*"shx"\s*,\s*"ship"\s*\]\s*\)/);
  assert.match(read("module/sheets/star-system-sheet.mjs"), /ensureStyles\(\s*\[\s*"shx"\s*,\s*"sector"\s*\]\s*\)/);

  const shipReliq = read("styles/cog/cog-ship-reliquary.css");
  assert.match(shipReliq, /\.wh-cog\.wh-cog\.wh-holo\.ship\s+\.shx-head\s*\{/, "cog-ship-reliquary.css .shx-head override must be scoped to .ship");

  const actorsReliq = read("styles/cog/cog-actors-reliquary.css");
  assert.match(actorsReliq, /html\s+\.application\.wh-cog:is\(\.vehicle,\s*\.star-system\)\s+\.shx-head\s*\{[^}]*display:\s*grid;/);
});

test("Item 2: Bestiary inferThreat ranks Irradial Cogitator at VI without inflating ordinary NPCs", () => {
  const classics = forgeCatalog().filter(e => e.classic);
  const irradial = classics.find(e => /Irradial Cogitator/i.test(e.name));
  assert.ok(irradial, "Irradial Cogitator must exist in classic catalog");
  assert.equal(irradial.threat, 6, "Irradial Cogitator must be rank VI (6)");

  const servo = classics.find(e => /Servo-Skull/i.test(e.name));
  assert.equal(servo?.threat, 1, "Servo-Skull must stay rank I");

  const magos = classics.find(e => /^Магос Механикус$/i.test(e.name));
  assert.equal(magos?.threat, 4, "Magos Mechanicus must stay rank IV");

  const bloodletter = classics.find(e => /^Кровопускатель$/i.test(e.name));
  assert.equal(bloodletter?.threat, 4, "Bloodletter must stay rank IV");

  // Explicit threat override always wins
  assert.equal(inferThreat({ threat: 5, system: { characteristics: {}, wounds: { max: 1 } }, kit: [] }), 5);
});

test("Item 3: CharGen Gear Points include Force Fields (shields) with strict faction & rarity gating", () => {
  assert.ok(GP_KINDS.some(([k]) => k === "shields"), "GP_KINDS must expose shields tab");

  const stepCode = read("module/apps/chargen/step-gear-dossier.mjs");
  assert.match(stepCode, /kind\s*===\s*"shields"\s*\?\s*"forcefield"/, "_queryPackOptions must map shields -> forcefield");

  const grantCode = read("module/sheets/character/creation/gear-grant.mjs");
  assert.match(grantCode, /packId\s*===\s*"shields"\s*\?\s*"forcefield"/, "_grantGearPoints must map shields -> forcefield");

  const coreDocs = SHIELD_COMPENDIUM.map(s => ({
    name: s.name,
    type: "forcefield",
    system: { ...s },
    folder: [s.book === "throne" ? "Книга Трона" : "Корбук DoomBC"]
  }));
  const eldarDocs = ELDAR_SHIELDS.map(s => ({
    name: s.name,
    type: "forcefield",
    system: { ...s, book: "aeldari" },
    folder: ["Книга Аэльдари"]
  }));
  const allDocs = [...coreDocs, ...eldarDocs];

  const req = { kind: "forcefield", rarity: 4 };
  const humanCtx = { raceKey: "human", align: "loyalist" };
  const humanAllowed = allDocs.filter(d => creationGearDocAllowed(d, req, humanCtx));
  assert.ok(humanAllowed.some(d => /Refractor/i.test(d.name)), "Human must be able to pick Refractor (R2)");
  assert.ok(humanAllowed.some(d => /Rosarius\s*\//i.test(d.name)), "Human must be able to pick Rosarius (R3)");
  assert.ok(!humanAllowed.some(d => /Archeotech Refractor/i.test(d.name)), "R5 shields must stay blocked");
  assert.ok(!humanAllowed.some(d => /Celestial Shield/i.test(d.name)), "Aeldari shields must be blocked for humans");
  assert.ok(!humanAllowed.some(d => /Icon of the Just/i.test(d.name)), "Icon of the Just requires True Faith / Grey Knights");

  const faithCtx = { raceKey: "human", align: "loyalist", hasFaith: true };
  assert.ok(
    allDocs.some(d => /Icon of the Just/i.test(d.name) && creationGearDocAllowed(d, req, faithCtx)),
    "True Faith character must be able to pick Icon of the Just (R4)"
  );

  const eldarCtx = { raceKey: "azuriane" };
  const eldarAllowed = allDocs.filter(d => creationGearDocAllowed(d, req, eldarCtx));
  assert.ok(eldarAllowed.some(d => /Celestial Shield/i.test(d.name)), "Azuriane must be able to pick Celestial Shield (R1)");
  assert.ok(!eldarAllowed.some(d => /Force Barrier/i.test(d.name)), "R5 Force Barrier must stay blocked");
  assert.equal(effectiveGearRarity(eldarDocs[0], eldarCtx).rarity, 1);

  const drukhariCtx = { raceKey: "drukhari" };
  assert.ok(!allDocs.some(d => /Celestial Shield/i.test(d.name) && creationGearDocAllowed(d, req, drukhariCtx)),
    "Drukhari must not receive Craftworld Eldar shields");
});

test("Item 4: itemSizeStr follows DoomBC canonical size table (knives 2x1, grenades 1x1, carbines/axes 3x1, 2H/longsword 5x1)", () => {
  const mkW = (name, weaponClass = "melee", extra = {}) => ({ name, type: "weapon", system: { weaponClass, ...extra } });

  // 2x1: knives, pistols, compact rifles, bombs, heavy mags
  assert.equal(itemSizeStr(mkW("Боевой Нож", "melee")), "2x1");
  assert.equal(itemSizeStr(mkW("Combat Knife / Боевой Нож", "melee")), "2x1");
  assert.equal(itemSizeStr(mkW("Эльдарский Пилонож", "melee")), "2x1");
  assert.equal(itemSizeStr(mkW("Мизерикордия / Misericorde", "melee")), "2x1");
  assert.equal(itemSizeStr(mkW("Стилет / Stiletto", "melee")), "2x1");
  assert.equal(itemSizeStr(mkW("Болт-пистолет", "pistol")), "2x1");
  assert.equal(itemSizeStr(mkW("Компактный Лазган", "basic", { weaponProps: [{ key: "compact" }] })), "2x1");
  assert.equal(itemSizeStr(mkW("Мельта-бомба", "thrown")), "2x1");
  assert.equal(itemSizeStr({ name: "Тяжёлый магазин болтера", type: "ammo", system: {} }), "2x1");

  // 1x1: grenades, standard ammo
  assert.equal(itemSizeStr(mkW("Осколочная Граната", "thrown", { weaponType: "grenade" })), "1x1");
  assert.equal(itemSizeStr({ name: "Тяжёлая дробь", type: "ammo", system: { ammoCategory: "shotgun_shells" } }), "1x1");

  // 3x1: carbines, gladius, hand axe, mace, whip, rockets
  assert.equal(itemSizeStr(mkW("Лазкарабин", "basic", { weaponProps: [{ key: "carbine" }] })), "3x1");
  assert.equal(itemSizeStr(mkW("Гладиус / Gladius", "melee")), "3x1");
  assert.equal(itemSizeStr(mkW("Пилотопор", "melee")), "3x1");
  assert.equal(itemSizeStr(mkW("Силовая Булава", "melee")), "3x1");
  assert.equal(itemSizeStr(mkW("Нейро-кнут", "melee")), "3x1");
  assert.equal(itemSizeStr({ name: "Крак-ракета", type: "ammo", system: { ammoCategory: "missiles" } }), "3x1");

  // 4x1: rifles, 1H swords
  assert.equal(itemSizeStr(mkW("Лазган", "basic")), "4x1");
  assert.equal(itemSizeStr(mkW("Силовой Меч", "melee")), "4x1");

  // 5x1: longswords, 2H melee, long rifles
  assert.equal(itemSizeStr(mkW("Длинный Меч", "melee")), "5x1");
  assert.equal(itemSizeStr(mkW("Эльдарский Длинный Силовой Меч", "melee")), "5x1");
  assert.equal(itemSizeStr(mkW("Двуручный Меч", "melee")), "5x1");
  assert.equal(itemSizeStr(mkW("Длиннолаз / Long-Las", "basic")), "5x1");

  // 5x2 & 3x3 & explicit override
  assert.equal(itemSizeStr(mkW("Тяжёлый Болтер", "heavy")), "5x2");
  assert.equal(itemSizeStr(mkW("Баклер", "melee", { shieldAP: 2 })), "3x3");
  assert.equal(itemSizeStr(mkW("Боевой Нож", "melee", { itemSize: "1x1" })), "1x1");
});

test("Item 5: Sword Belt supports per-mount holster/sheath/loop modes and Good/Best mag-locks accept swords & longswords", () => {
  assert.deepEqual(normalizeBeltMounts(undefined), ["holster", "holster"]);
  assert.deepEqual(normalizeBeltMounts(["sheath", "loop"]), ["sheath", "loop"]);
  assert.ok(BELT_MOUNT_MODES.sheath && BELT_MOUNT_MODES.loop && BELT_MOUNT_MODES.holster);

  const mkBelt = (quality, extraRig = {}) => ({
    id: "belt-1",
    name: "Belt / Ремень",
    type: "gear",
    system: { isRig: true, gearCategory: "rig", quality, rig: { comfort: "normal", ...extraRig } }
  });
  const mkW = (name, weaponClass = "melee", extra = {}) => ({ id: name, name, type: "weapon", system: { weaponClass, ...extra } });

  const knife     = mkW("Боевой Нож");
  const gladius   = mkW("Гладиус");
  const sword     = mkW("Силовой Меч");
  const longsword = mkW("Длинный Меч");
  const greatsword = mkW("Двуручный Меч");
  const axe       = mkW("Пилотопор");
  const mace      = mkW("Силовая Булава");
  const whip      = mkW("Нейро-кнут");
  const buckler   = mkW("Баклер", "melee", { shieldAP: 2 });
  const towerShield = mkW("Боевой Щит", "melee", { shieldAP: 4 });
  const pistol    = mkW("Болт-пистолет", "pistol");
  const rifle     = mkW("Лазган", "basic");

  // Common Belt with [sheath, loop]
  const commonCustom = expandSlots(mkBelt("common", { beltMounts: ["sheath", "loop"] }));
  assert.equal(commonCustom.length, 6);
  const sheathSlot = commonCustom.find(s => s.id === "belt-1:s:1:0");
  const loopSlot = commonCustom.find(s => s.id === "belt-1:s:1:1");
  assert.ok(sheathSlot && loopSlot, "Mount slot IDs must stay stable (:s:1:0 and :s:1:1)");
  assert.equal(sheathSlot.comfort, "normal");
  assert.equal(sheathSlot.canQuickDraw, true);
  assert.equal(loopSlot.comfort, "awkward");
  assert.equal(loopSlot.canQuickDraw, false);

  // Scabbard accepts knife, gladius, sword, longsword; rejects pistol, axe, greatsword, rifle
  for (const ok of [knife, gladius, sword, longsword]) {
    assert.equal(itemFitsSlot(ok, sheathSlot), true, `Scabbard must accept ${ok.name}`);
  }
  for (const no of [pistol, axe, mace, greatsword, rifle, towerShield]) {
    assert.equal(itemFitsSlot(no, sheathSlot), false, `Scabbard must reject ${no.name}`);
  }

  // Loop accepts 1H axe, mace, whip, buckler; rejects sword, pistol, greatsword, tower shield
  for (const ok of [axe, mace, whip, buckler]) {
    assert.equal(itemFitsSlot(ok, loopSlot), true, `Loop must accept ${ok.name}`);
  }
  for (const no of [sword, longsword, greatsword, pistol, rifle, towerShield]) {
    assert.equal(itemFitsSlot(no, loopSlot), false, `Loop must reject ${no.name}`);
  }

  // Poor.Q Belt degrades scabbard to awkward and loop to veryAwkward
  const poorCustom = expandSlots(mkBelt("poor", { beltMounts: ["sheath", "loop"] }));
  assert.equal(poorCustom.find(s => s.id === "belt-1:s:1:0")?.comfort, "awkward");
  assert.equal(poorCustom.find(s => s.id === "belt-1:s:1:1")?.comfort, "veryAwkward");

  // Good.Q Belt mag-locks accept 2x1 items PLUS 1H melee weapons and longswords
  const goodMagSlots = expandSlots(mkBelt("good"));
  const magSlot = goodMagSlots.find(s => s.isMag);
  assert.ok(magSlot, "Good.Q belt must have mag-lock slots");
  for (const ok of [pistol, knife, sword, axe, buckler, longsword]) {
    assert.equal(itemFitsSlot(ok, magSlot), true, `Good.Q Belt mag-lock must accept ${ok.name}`);
  }
  for (const no of [rifle, greatsword, towerShield]) {
    assert.equal(itemFitsSlot(no, magSlot), false, `Good.Q Belt mag-lock must reject ${no.name}`);
  }

  // Good.Q Belt switched to holsters variant exposes customizable mounts
  const goodHolsterProf = resolveRigProfile(mkBelt("good", { variant: "holsters", beltMounts: ["sheath", "holster"] }));
  assert.equal(goodHolsterProf.magLocks.length, 0);
  assert.equal(goodHolsterProf.slots.some(s => s.beltMountMode === "sheath"), true);
  assert.equal(classifyWeaponForRig(longsword).isLongsword, true);
});

test("Item 6: Psyker Discipline Focuses normalize, add canonical/custom, deduplicate, remove, and populate Psy tab", () => {
  assert.ok(Array.isArray(SYSTEM_DEFAULTS.Actor.character.psyker.focuses), "defaults.mjs must define system.psyker.focuses array");

  // Add canonical discipline by key
  const r1 = addPsyFocus([], { key: "biomancy" });
  assert.equal(r1.added, true);
  assert.equal(r1.list[0].label, "Биомантия");

  // Duplicate prevention (both by key and typed Russian label)
  assert.equal(addPsyFocus(r1.list, { key: "biomancy" }).reason, "duplicate");
  assert.equal(addPsyFocus(r1.list, { customLabel: "биомантия" }).reason, "duplicate");

  // Add custom homebrew focus
  const r2 = addPsyFocus(r1.list, { customLabel: "  Астромантия  " });
  assert.equal(r2.added, true);
  assert.equal(r2.list.length, 2);
  assert.equal(r2.list[1].label, "Астромантия");
  assert.equal(r2.list[1].key, "");

  // Duplicate custom focus blocked case-insensitively
  assert.equal(addPsyFocus(r2.list, { customLabel: "астромантия" }).reason, "duplicate");

  // Normalize with Aeldari innate Thaumaturgy
  const normEldar = normalizePsyFocuses(r2.list, { isEldar: true });
  assert.equal(normEldar[0].innate, true);
  assert.equal(normEldar[0].key, "thaumaturgy");
  assert.equal(normEldar.length, 3);

  // Dropdown groups mark taken disciplines (including innate Thaumaturgy)
  const groups = psyFocusDisciplineGroups(normEldar);
  const allOpts = groups.flatMap(g => g.options);
  assert.equal(allOpts.find(o => o.key === "biomancy")?.taken, true);
  assert.equal(allOpts.find(o => o.key === "thaumaturgy")?.taken, true);
  assert.equal(allOpts.find(o => o.key === "pyromancy")?.taken, false);

  // Remove custom focus, innate focus stays untouched
  const afterDel = removePsyFocus(r2.list, r2.list[1].id);
  assert.equal(afterDel.length, 1);
  assert.equal(afterDel[0].key, "biomancy");
  assert.equal(removePsyFocus(afterDel, "innate:thaumaturgy").length, 1);

  // applyPsykerContext populates context.psyker.focuses & focusGroups
  const ctx = { psyPowers: [] };
  applyPsykerContext(ctx, { race: "human", psyker: { class: "bound", rating: 3, currentRating: 3, focuses: r2.list } });
  assert.equal(ctx.psyker.focusCount, 2);
  assert.equal(ctx.psyker.focuses[1].custom, true);
  assert.ok(ctx.psyker.focusGroups.length >= 4);

  // Template renders safely without raw {{{ triples
  const psyHbs = read("templates/actor/parts/tab-psy.hbs");
  assert.ok(psyHbs.includes("pcx-focuses"), "tab-psy.hbs must include pcx-focuses section");
  assert.ok(psyHbs.includes("psy-focus-custom"), "tab-psy.hbs must allow entering custom focuses");
  assert.doesNotMatch(psyHbs, /\{\{\{/, "tab-psy.hbs must not introduce raw {{{ XSS sinks");
});
