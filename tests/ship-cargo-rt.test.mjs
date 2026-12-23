// tests/ship-cargo-rt.test.mjs
// Проверка расширенной системы корабельных грузов (референс FFG Rogue Trader + CRPG Rogue Trader).

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CARGO_TYPES, CARGO_RARITY_MODS, getCargoType, buildCargoTypeOptions, cargoRarity } from "../module/constants/ship.mjs";
import {
  CARGO_FACTIONS, CARGO_FACTION_BY_KEY, CARGO_TRAITS,
  CARGO_CONTRACT_SOURCES, SHIP_CARGO_PRESETS, rollRandomCargoLots
} from "../module/constants/ship-cargo-catalog.mjs";
import { CARGO_ICONS, resolveCargoIcon } from "../module/constants/ship-cargo-icons.mjs";
import { SHIP_EQUIPMENT } from "../module/constants/ship-components.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { CARGO_SYNC_KEYS } from "../module/seed/libraries/sync-keys.mjs";

test("CARGO_TYPES preserves all 23 base categories plus two ammunition types and 9 Rogue Trader / CRPG categories", () => {
  assert.equal(CARGO_TYPES.length, 34);
  const keys = new Set(CARGO_TYPES.map(c => c.key));
  assert.equal(keys.size, CARGO_TYPES.length, "All cargo type keys must be unique");

  for (const required of [
    "minerals", "rareMinerals", "materials", "rareMaterials",
    "provisions", "chemicals", "medicaments", "luxury", "plasma", "fuel", "shells", "mines",
    "tools", "weaponry", "ammo", "explosives", "parts", "armor",
    "machinery", "techComplex", "equipment", "cybernetics", "civVehicles", "milVehicles", "aviation",
    // Новые категории Rogue Trader / CRPG:
    "voidTrophies", "archeotech", "holyGifts", "dataCharts",
    "xenoArtefacts", "hereticTrophies", "contraband", "livingCargo", "xenoFauna"
  ]) {
    assert.ok(getCargoType(required), `Missing cargo type: ${required}`);
  }

  const optsHtml = buildCargoTypeOptions("xenoArtefacts");
  assert.match(optsHtml, /<optgroup label="Реликвии и данные">/);
  assert.match(optsHtml, /<optgroup label="Ксено и Запретное">/);
  assert.match(optsHtml, /<optgroup label="Живой груз">/);
  assert.match(optsHtml, /value="xenoArtefacts" selected/);
});

test("cargoRarity supports archeotech (+2 R) while preserving xenos/astartes and manual overrides", () => {
  assert.ok(CARGO_RARITY_MODS.some(m => m.key === "archeotech" && m.mod === 2));

  // minerals mid=-1 + archeotech (+2) = 1
  const rArch = cargoRarity({ cargoType: "minerals", quality: "common", archeotech: true, rarityManual: false });
  assert.equal(rArch.value, 1);

  // archeotech cargoType (rMin=3, rMax=5 → mid=4) + good (+1) + archeotech (+2) = 7
  const rArchFull = cargoRarity({ cargoType: "archeotech", quality: "good", archeotech: true, rarityManual: false });
  assert.equal(rArchFull.value, 7);

  // manual always overrides
  const rManual = cargoRarity({ cargoType: "archeotech", archeotech: true, xenos: true, rarity: 4, rarityManual: true });
  assert.equal(rManual.value, 4);
  assert.equal(rManual.manual, true);
});

test("SHIP_CARGO_PRESETS catalog integrity: unique names, valid cargoTypes, buyers, rarityManual, and merged into SHIP_EQUIPMENT", () => {
  assert.ok(SHIP_CARGO_PRESETS.length >= 65, `Expected 65+ presets, got ${SHIP_CARGO_PRESETS.length}`);
  const seen = new Set();
  const folderCounts = new Map();

  for (const p of SHIP_CARGO_PRESETS) {
    assert.ok(p.name && !seen.has(p.name), `Duplicate or empty preset name: ${p.name}`);
    seen.add(p.name);
    assert.equal(p.type, "cargo");
    assert.ok(getCargoType(p.system.cargoType), `${p.name}: unknown cargoType ${p.system.cargoType}`);
    assert.equal(p.system.rarityManual, true, `${p.name}: rarityManual must be true`);
    assert.ok(p.system.lc >= 1, `${p.name}: lc must be >= 1`);
    assert.ok(typeof p.system.description === "string" && p.system.description.trim().length > 20, `${p.name}: missing description`);
    assert.ok(Array.isArray(p.buyerKeys) && p.buyerKeys.length >= 1, `${p.name}: missing buyerKeys`);
    for (const bk of p.buyerKeys) {
      assert.ok(CARGO_FACTION_BY_KEY[bk], `${p.name}: unknown buyer faction ${bk}`);
    }
    const subFolder = Array.isArray(p.folder) ? p.folder[1] : p.folder;
    folderCounts.set(subFolder, (folderCounts.get(subFolder) || 0) + 1);
  }

  assert.equal(folderCounts.size, 8, "Presets should span all 8 thematic Rogue Trader folders");
  assert.equal(CARGO_FACTIONS.length, 6);
  assert.equal(CARGO_TRAITS.length, 7);

  // Every preset is included in SHIP_EQUIPMENT for the ship-components compendium
  const eqNames = new Set(SHIP_EQUIPMENT.map(e => e.name));
  for (const p of SHIP_CARGO_PRESETS) {
    assert.ok(eqNames.has(p.name), `Preset missing from SHIP_EQUIPMENT: ${p.name}`);
  }
  const slavePresets = SHIP_CARGO_PRESETS.filter(p => /раб|невольн|псайкер/i.test(p.name));
  assert.ok(slavePresets.length >= 7, `Expected 7+ slave cargo presets, got ${slavePresets.length}`);
  assert.ok(SHIP_CARGO_PRESETS.every(p => !/коронус|футфол|каликсис|сцинтилл/i.test(`${p.name} ${p.system.origin || ""}`)), "Базовый каталог грузов не должен быть привязан к сектору Коронус/Каликсис");
});

test("rollRandomCargoLots generates valid non-duplicate themed cargo for all 8 contract sources", () => {
  assert.equal(CARGO_CONTRACT_SOURCES.length, 8);
  let step = 0.13;
  const detRng = () => { step = (step * 7 + 0.17) % 1; return step; };

  for (const src of CARGO_CONTRACT_SOURCES) {
    const lots = rollRandomCargoLots(src.key, 3, detRng);
    assert.equal(lots.length, 3, `Expected 3 lots for ${src.key}`);
    const names = new Set(lots.map(l => l.preset.name));
    assert.equal(names.size, 3, `Duplicate lot rolled for ${src.key}`);
    const allowed = new Set(src.types);
    for (const lot of lots) {
      assert.ok(allowed.has(lot.preset.system.cargoType), `${src.key} rolled disallowed type ${lot.preset.system.cargoType}`);
      assert.ok(lot.qty >= 1 && lot.qty <= 3);
      assert.ok(["poor", "common", "good", "best"].includes(lot.quality));
      assert.ok(lot.origin.length > 0);
    }
  }
});

test("Cargo schema defaults and sync keys include all new Rogue Trader flags and buyers", () => {
  const def = SYSTEM_DEFAULTS.Item.cargo;
  for (const field of ["archeotech", "contraband", "heretical", "perishable", "volatile", "buyers"]) {
    assert.ok(field in def, `Missing default field on Item.cargo: ${field}`);
    assert.ok(CARGO_SYNC_KEYS.includes(field), `Missing CARGO_SYNC_KEYS entry: ${field}`);
  }
});

test("Painted cargo icons exist on disk and resolveCargoIcon repairs broken/stock Foundry SVGs while keeping custom art", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  for (const [k, p] of Object.entries(CARGO_ICONS)) {
    assert.ok(p.startsWith("systems/warhammer-dbc/assets/rogue-trader/cargo/"), `Unexpected path for ${k}: ${p}`);
    const abs = path.join(root, p.replace(/^systems\/warhammer-dbc\//, ""));
    assert.ok(fs.existsSync(abs), `Missing cargo icon asset on disk: ${abs}`);
  }
  for (const preset of SHIP_CARGO_PRESETS) {
    assert.ok(!preset.img.startsWith("icons/svg/"), `Preset ${preset.name} must not use broken/stock SVG: ${preset.img}`);
    const abs = path.join(root, preset.img.replace(/^systems\/warhammer-dbc\//, ""));
    assert.ok(fs.existsSync(abs), `Preset ${preset.name} points to missing asset: ${preset.img}`);
  }
  assert.equal(resolveCargoIcon({ img: "icons/svg/stone-pile.svg", system: { cargoType: "materials" } }), CARGO_ICONS.ore);
  assert.equal(resolveCargoIcon({ img: "icons/svg/paw.svg", system: { cargoType: "xenoFauna" } }), CARGO_ICONS.living);
  assert.equal(resolveCargoIcon({ img: "icons/svg/scroll.svg", system: { cargoType: "dataCharts" } }), CARGO_ICONS.scroll);
  assert.equal(resolveCargoIcon({ img: "icons/svg/chest.svg", system: { cargoType: "armor" } }), CARGO_ICONS.weapon);
  assert.equal(resolveCargoIcon({ img: "icons/svg/chest.svg", system: { cargoType: "contraband", heretical: true } }), CARGO_ICONS.heretic);
  assert.equal(resolveCargoIcon({ img: "worlds/my-game/custom-crate.webp", system: { cargoType: "materials" } }), "worlds/my-game/custom-crate.webp");
});
