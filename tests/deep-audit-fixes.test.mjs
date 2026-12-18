import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function makeItemsCollection(arr) {
  const col = [...arr];
  col.contents = col;
  col.get = (id) => col.find(i => i.id === id) || null;
  return col;
}

test("Wave 1: elite-become TDZ fixed, chargen gear-ex selectors wired, traits seeder resolves folders", () => {
  const eliteSrc = read("module/sheets/character/elite-become.mjs");
  const idxNames = eliteSrc.indexOf("const ASSASSIN_NAMES");
  const idxAddDef = eliteSrc.indexOf("const useAddByDefault");
  const idxFreeze = eliteSrc.indexOf("const initialFreezeDisabled");
  assert.ok(idxNames > 0 && idxAddDef > idxNames && idxFreeze > idxAddDef,
    "ASSASSIN_NAMES and useAddByDefault must be initialized before initialFreezeDisabled");

  const comboSrc = read("module/apps/chargen/events-combo.mjs");
  for (const sel of ["[data-gear-ex-toggle]", "[data-gear-ex-inc]", "[data-gear-ex-dec]"]) {
    assert.ok(comboSrc.includes(sel), `events-combo.mjs CLICK_SELECTOR must include ${sel}`);
  }

  const itemsCoreSrc = read("module/seed/libraries/items-core.mjs");
  assert.ok(itemsCoreSrc.includes("folderParent: _fp"),
    "traits seeder must strip folderParent before Item.create");
  assert.ok(itemsCoreSrc.includes("_ensureWeaponFolder(pack, wantPath, folderCache)"),
    "traits seeder must resolve string folder paths via _ensureWeaponFolder");
});

test("Wave 1: Mechanicum derived mechanics (Cognition, Cybernetica Ag, Sicarian Nimble, Veneration Haywire)", async () => {
  const { SYSTEM_DEFAULTS } = await import("../module/data/defaults.mjs");
  const { prepareCharacterData } = await import("../module/data/derived/character/index.mjs");
  const { registerMechanicumMechanics } = await import("../module/mechanicum/boot.mjs");
  registerMechanicumMechanics();

  const sys = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  sys.race = "human";
  sys.alignment = "loyalist";
  sys.characteristics.int.base = 50;
  sys.characteristics.wp.base = 50;
  sys.characteristics.ag.base = 40;
  sys.characteristics.t.base = 40;
  sys.characteristics.inf.base = 30;
  sys.cognition.value = 8;
  sys.energy.value = 18;
  sys.mechanicum = { ...(sys.mechanicum || {}), active: true };

  const installedFlag = { "warhammer-dbc": { installed: true } };
  const items = makeItemsCollection([
    { id: "i1", type: "implant", name: "Binary Cortex / Бинарная Кора", flags: { "warhammer-dbc": { installed: true, secondBrainIntB: 4 } }, system: { quality: "common", effects: {} } },
    { id: "i2", type: "implant", name: "Cybernetica Cortex / Кибернетическая Кора", flags: installedFlag, system: { quality: "common", effects: {} } },
    { id: "i3", type: "implant", name: "Bionics of Veneration / Бионика Почтения", flags: installedFlag, system: { quality: "good", effects: {} } },
    { id: "a1", type: "armor", name: "Sicarian Battle Armour / Боевые Латы Сикарийца", system: { equipped: true, armorType: "carapace", head: 6, body: 6, leftArm: 6, rightArm: 6, leftLeg: 6, rightLeg: 6, maxAgility: 60 } },
    { id: "t1", type: "trait", name: "Nimble (10) / Проворный (10)", system: { hasRating: true, rating: 10, effects: {} } },
    { id: "t2", type: "trait", name: "Mechanicum Implants / Импланты Механикум", system: { effects: {} } }
  ]);
  const actor = { id: "mech1", name: "Magos Audit", type: "character", system: sys, items, effects: [] };
  prepareCharacterData(actor);

  const { effectiveNimble } = await import("../module/helpers/physiology.mjs");
  assert.equal(actor.system.characteristics.ag.total, 30, "Cybernetica Cortex -10 Ag must apply in Stage 4");
  assert.equal(actor.system.characteristics.ag.bonus, 3, "Cybernetica Cortex Ag.bonus must reflect -10 Ag penalty");
  assert.equal(effectiveNimble(actor).value, 10, "Sicarian Battle Armour must preserve Nimble (10) despite AP 6 carapace");
  assert.equal(actor.system.cognition.max, 9, `Binary Cortex raises Cognition max from 5 to 9 (got ${actor.system.cognition.max})`);
  assert.equal(actor.system.cognition.value, 8, "Cognition value 8 must NOT be pre-clamped to 5 before DERIVED_ACTOR_PROVIDERS");
  assert.ok((actor.system.absorption?.haywireReduce || 0) >= 2, "Bionics of Veneration (Good) must wire haywireReduce into absorption");
});

test("Wave 1: aeUnnaturalBonus idempotent reset, 1- range prefix, and verifyCheckMessage anti-cheat", async () => {
  const { ROOT_SHALLOW_KEYS } = await import("../module/automation/core/derived/snapshot-schema.mjs");
  assert.ok(ROOT_SHALLOW_KEYS.includes("aeUnnaturalBonus"), "snapshot-schema must track aeUnnaturalBonus");

  const { evaluatePsyEffects } = await import("../module/combat/psy/evaluate.mjs");
  const ev = evaluatePsyEffects({
    name: "Range Prefix Test",
    type: "psychicPower",
    system: {
      effects: {
        forceFieldFormula: "1-PR*5",
        overloadThreshold: 10,
        shieldType: "dome"
      }
    }
  }, { pr: 4 });
  assert.equal(ev.forceFieldRating, 20, "1-PR*5 must strip range prefix 1- before multiplying");

  const { verifyCheckMessage } = await import("../module/apps/gm-console/adapter.mjs");
  const actor = {
    id: "a1", uuid: "Actor.a1", name: "Acolyte",
    system: {
      characteristics: { wp: { total: 40, bonus: 4 } },
      skills: { awareness: { total: 45, rank: "trained" } },
      groupSkills: {}
    },
    items: makeItemsCollection([])
  };
  const prompt = { id: "p-123", skillKey: "awareness", modifier: 0, allowAdv: false };
  const caller = { id: "u1", isGM: false };
  const makeMsg = (overrides = {}) => ({
    id: overrides.id || "m1",
    author: { id: "u1" },
    rolls: overrides.rolls || [{ formula: "1d100", total: overrides.rollVal ?? 30, dice: [{ faces: 100, number: 1 }] }],
    flags: {
      "warhammer-dbc": {
        gmcCheck: {
          promptId: "p-123",
          actorUuid: "Actor.a1",
          skillKey: "awareness",
          threshold: 45,
          rollVal: 30,
          success: true,
          deg: 2,
          adv: 0,
          ...overrides
        }
      }
    }
  });
  const ok = verifyCheckMessage(makeMsg(), caller, prompt, { expectedActor: actor });
  assert.ok(ok && ok.success === true, "valid check message must verify");

  assert.equal(verifyCheckMessage(makeMsg({ promptId: "wrong" }), caller, prompt, { expectedActor: actor }), null,
    "must reject mismatched promptId");
  assert.equal(verifyCheckMessage(makeMsg({ actorUuid: "Actor.other" }), caller, prompt, { expectedActor: actor }), null,
    "must reject mismatched actorUuid");
  assert.equal(verifyCheckMessage(makeMsg({ skillKey: "dodge" }), caller, prompt, { expectedActor: actor }), null,
    "must reject mismatched skillKey");
  const forgedThr = verifyCheckMessage(makeMsg({ threshold: 75, rollVal: 60, rolls: [{ formula: "1d100", total: 60, dice: [{ faces: 100, number: 1 }] }] }), caller, prompt, { expectedActor: actor });
  assert.ok(forgedThr && forgedThr.threshold === 45 && forgedThr.success === false,
    "must ignore forged client threshold 75 and recompute strict server threshold 45");
  const forgedAdv = verifyCheckMessage(makeMsg({
    adv: 1,
    rolls: [
      { formula: "1d100", total: 80, dice: [{ faces: 100, number: 1 }] },
      { formula: "1d100", total: 10, dice: [{ faces: 100, number: 1 }] }
    ]
  }), caller, prompt, { expectedActor: actor });
  assert.ok(forgedAdv && forgedAdv.rollVal === 80 && forgedAdv.success === false,
    "must ignore forged client adv when prompt.allowAdv is false and use first die (80)");
});

test("Wave 1 & 6: Bestiary libraries & Forge entries have zero invalid weapon enums or unknown skill keys", async () => {
  const { BESTIARY_LIBRARY } = await import("../module/constants/bestiary-library.mjs");
  const { forgeCatalog } = await import("../module/constants/bestiary-forge.mjs");
  const { WEAPON_CLASSES, WEAPON_TYPES, DAMAGE_TYPES } = await import("../module/constants/items.mjs");
  const { SKILLS_DEF } = await import("../module/constants/skills.mjs");

  const validCls = new Set(Object.keys(WEAPON_CLASSES));
  const validWType = new Set(Object.keys(WEAPON_TYPES));
  const validDmgT = new Set(Object.keys(DAMAGE_TYPES));
  const validSkills = new Set(Object.keys(SKILLS_DEF));

  const badEnums = [];
  const badSkills = [];
  const allEntries = [...BESTIARY_LIBRARY, ...forgeCatalog()];
  for (const entry of allEntries) {
    for (const sk of Object.keys(entry?.system?.skills || {})) {
      if (!validSkills.has(sk)) badSkills.push(`${entry.name}: ${sk}`);
    }
    for (const op of (entry?.system?.groupSkills?.operate || [])) {
      if (op.char && op.char !== "ag") badSkills.push(`${entry.name}: operate.char=${op.char}`);
    }
    for (const k of (entry?.kit || [])) {
      const it = k?.inline;
      if (!it || it.type !== "weapon") continue;
      const s = it.system || {};
      if (s.weaponClass && !validCls.has(s.weaponClass)) badEnums.push(`${entry.name}/${it.name}: cls=${s.weaponClass}`);
      if (s.weaponType && !validWType.has(s.weaponType)) badEnums.push(`${entry.name}/${it.name}: wtype=${s.weaponType}`);
      if (s.damageType && !validDmgT.has(s.damageType)) badEnums.push(`${entry.name}/${it.name}: dmgT=${s.damageType}`);
      if (s.rof_single !== undefined && typeof s.rof_single !== "number") {
        badEnums.push(`${entry.name}/${it.name}: rof_single=${typeof s.rof_single}`);
      }
    }
  }
  assert.deepEqual(badEnums, [], `Invalid weapon enums in bestiary: ${badEnums.join("; ")}`);
  assert.deepEqual(badSkills, [], `Invalid skills in bestiary: ${badSkills.join("; ")}`);
});

test("Wave 2: Fatigue unification, partial -= deletion, weapon-grips parser, AVAILABILITY 6-9 & drug enums", async () => {
  const { evaluateFatiguePenalty } = await import("../module/helpers/fatigue.mjs");
  const sanctusActor = {
    system: { fatigue: { value: 2 }, characteristics: { t: { bonus: 4 }, wp: { bonus: 4 } } },
    items: makeItemsCollection([{ id: "t1", type: "talent", name: "Sanctus Vigour / Священная Бодрость", system: {} }])
  };
  assert.equal(evaluateFatiguePenalty(sanctusActor, "ws").penalty, -10, "Sanctus Vigour halves fatigue penalty to -5/lvl");

  const { parseWeaponSpecial } = await import("../module/migrations/weapon-grips.mjs");
  const parsed = parseWeaponSpecial("Удар (1–2 м): 1d10+4 R(2), Blast (3), Felling (-2), Razor-Sharp, Concussive (−1)");
  const props = parsed.profiles?.[0]?.weaponProps || [];
  assert.ok(props.some(p => p.key === "blast" && p.rating === 3), `Blast (3) missing: ${JSON.stringify(props)}`);
  assert.ok(props.some(p => p.key === "felling" && p.rating === -2), `Felling (-2) missing: ${JSON.stringify(props)}`);
  assert.ok(props.some(p => p.key === "concussive" && p.rating === -1), `Concussive (−1) missing: ${JSON.stringify(props)}`);
  assert.ok(props.some(p => p.key === "razorSharp"), `Razor-Sharp missing: ${JSON.stringify(props)}`);

  const { AVAILABILITY, ITEM_TYPES, DRUG_CATEGORIES, DRUG_DELIVERY } = await import("../module/constants/items.mjs");
  for (const r of [6, 7, 8, 9]) assert.ok(AVAILABILITY[r], `AVAILABILITY[${r}] must exist`);
  for (const t of ["component", "cargo", "torpedo", "disease", "celestialBody"]) {
    assert.ok(ITEM_TYPES[t], `ITEM_TYPES.${t} must exist`);
  }

  const { DRUKHARI_CHEMISTRY } = await import("../module/constants/drukhari-bio.mjs");
  const { COLD_TRADE_CATALOG } = await import("../module/constants/elites/cold-trade-catalog.mjs");
  const validCat = new Set(Object.keys(DRUG_CATEGORIES));
  const validDel = new Set(Object.keys(DRUG_DELIVERY));
  const allDrugs = [
    ...DRUKHARI_CHEMISTRY,
    ...COLD_TRADE_CATALOG.filter(x => x.itemType === "drug" || x.system?.drugCategory || x.system?.deliveryMethod)
  ];
  assert.ok(allDrugs.length > 0);
  for (const d of allDrugs) {
    if (d.system?.drugCategory) assert.ok(validCat.has(d.system.drugCategory), `Invalid drugCategory on ${d.name}: ${d.system.drugCategory}`);
    if (d.system?.deliveryMethod) assert.ok(validDel.has(d.system.deliveryMethod), `Invalid deliveryMethod on ${d.name}: ${d.system.deliveryMethod}`);
  }
});

test("Wave 3: isLethalCritEffect sentence split, vsSub.warpTorso isolation, and demonPrince support", async () => {
  const { isLethalCritEffect } = await import("../module/combat/crit-fx.mjs");
  const { getCriticalEffect } = await import("../module/constants/critical-tables.mjs");
  const leg10 = getCriticalEffect("impact", "Нога", 10);
  assert.equal(isLethalCritEffect(leg10), true, `impact.leg[10] must be detected as lethal: ${leg10}`);
  assert.equal(isLethalCritEffect("Цель теряет сознание на 1d5 раундов, но не погибает."), false);

  const { prepareCharacterData } = await import("../module/data/derived/character/index.mjs");
  const { calculateDamageAbsorption } = await import("../module/combat/damage/absorption.mjs");
  const { SYSTEM_DEFAULTS } = await import("../module/data/defaults.mjs");
  const charSys = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  charSys.characteristics.t.base = 40;
  charSys.characteristics.wp.base = 40;
  const hexActor = {
    id: "hex1", type: "character", system: charSys,
    items: makeItemsCollection([
      {
        id: "am1", type: "armor", name: "Flak Vest",
        system: {
          equipped: true, armorType: "flak", head: 4, body: 4, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4,
          mods: []
        }
      }
    ]),
    effects: []
  };
  prepareCharacterData(hexActor);
  assert.ok("warpTorso" in (charSys.absorption?.vsSub || {}), "absorption.vsSub must expose warpTorso separately from warp");
  charSys.absorption.vsSub.warpTorso = 5;
  charSys.absorption.vsSub.warp = 2;
  const torsoAbs = calculateDamageAbsorption(hexActor, { damage: 15, penetration: 0, damageType: "energy", warpSoak: true, hitLocation: "Торс" });
  const headAbs = calculateDamageAbsorption(hexActor, { damage: 15, penetration: 0, damageType: "energy", warpSoak: true, hitLocation: "Голова" });
  assert.equal(torsoAbs.armorAP, 7, "Torso must get both vsSub.warp (2) and vsSub.warpTorso (5)");
  assert.equal(headAbs.armorAP, 2, "Head must get only vsSub.warp (2), NOT warpTorso");

  for (const rel of [
    "module/combat/attack/damage-roll.mjs",
    "module/combat/attack/card-builder.mjs",
    "module/combat/damage/apply-character.mjs",
    "module/combat/damage/shield-roll.mjs"
  ]) {
    assert.ok(read(rel).includes('"demonPrince"'), `${rel} must include demonPrince actor type`);
  }
});

test("Wave 4: Hacking shell stealth/non-stealth & wordle whitespace split", async () => {
  const { generateShellPuzzle } = await import("../module/helpers/hacking/ext/shell.mjs");
  const loud = generateShellPuzzle({ level: 10, seed: 42, custom: { shellStealth: "off" } });
  const verbs = (loud.steps || []).map(s => String(s.cmd || s.expected || "").split(/\s+/)[0]);
  assert.ok(!verbs.includes("spoof") && !verbs.includes("shred"), "Non-stealth shell puzzle must not include spoof/shred");

  const { generateWordlePuzzle } = await import("../module/helpers/hacking/core/math-words-wordle.mjs");
  const w = generateWordlePuzzle({ level: 3, seed: 7, custom: { wordleCustomPassword: "АКВИЛА", wordleCustomPool: "АКВИЛА  БОЛТЕР;ТАРТАР\nСЕКТОР", wordleLen: 6, wordleCandidates: 6 } });
  const pool = new Set(w.candidates || []);
  assert.ok(["АКВИЛА", "БОЛТЕР", "ТАРТАР", "СЕКТОР"].every(x => pool.has(x)),
    `Wordle must split custom dictionary on whitespace/semicolon, got candidates: ${JSON.stringify(w.candidates)}`);
});

test("Wave 5 & 6: Languages /lang common, stasis vault guard, Mechanicum twins, NL webp art, en.json, psy X/dice", async () => {
  const { parseLanguageCommand } = await import("../module/chat/languages-engine.mjs");
  const resetEn = parseLanguageCommand("/lang common");
  const resetRu = parseLanguageCommand("/язык обычный");
  assert.ok(resetEn?.reset || resetEn?.langId === "", "/lang common must reset active language");
  assert.ok(resetRu?.reset || resetRu?.langId === "", "/язык обычный must reset active language");

  const { degradeStasisVault } = await import("../module/helpers/apothecarion/vault.mjs");
  const st = { stasisPower: false, vault: [{ id: "b1", purity: "corrupted_unknown", units: 2 }] };
  assert.doesNotThrow(() => degradeStasisVault(st));
  assert.equal(st.vault[0].purity, "corrupted_unknown", "Unknown purity must not be overwritten with undefined");

  const { STATIC_TWIN_BY_NAME } = await import("../module/boot/weapon-twins.mjs");
  assert.ok(STATIC_TWIN_BY_NAME["Mnemonic Inload Spike / Мнемонический Загрузочный Шип"]);
  assert.ok(STATIC_TWIN_BY_NAME["Metalican Lung / Металиканские Лёгкие"]);

  const { NL_ARCHETYPES } = await import("../module/constants/nightlords-chargen.mjs");
  const { NL_ELITES_RAW } = await import("../module/constants/nightlords-elites.mjs");
  for (const a of [...Object.values(NL_ARCHETYPES), ...NL_ELITES_RAW]) {
    if (!a.img) continue;
    const rel = a.img.startsWith("systems/warhammer-dbc/")
      ? a.img.slice("systems/warhammer-dbc/".length)
      : path.join("assets/nightlords", a.img);
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing NL art asset on disk: ${rel} (from ${a.name})`);
  }

  const enJson = JSON.parse(read("lang/en.json"));
  assert.equal(enJson.GAME.Paused, "No Rest for the Damned");
  assert.equal(enJson.TYPES.Actor.character, "Character");
  assert.equal(enJson.TYPES.Item.weapon, "Weapon");

  const { psyExpr, psyValue } = await import("../module/constants/psy-formula.mjs");
  assert.equal(psyExpr("1d10", { pr: 4 }), "1d10");
  assert.equal(psyValue("1d10", { pr: 4 }), null);
  assert.equal(psyExpr("3d10+X", { x: 3 }), "3d10+3");
  assert.equal(psyValue("2×X", { x: 3 }), 6);
});

test("Live Foundry v14 E2E catches: zero invalid warhammer-dbc-automation getFlag calls & zero AppV2 this.state overwrites", async () => {
  const psyRulesSrc = read("module/sheets/character/psy-rules.mjs");
  assert.ok(!psyRulesSrc.includes('getFlag?.("warhammer-dbc-automation"'),
    "psy-rules.mjs must not call actor.getFlag('warhammer-dbc-automation') which throws in Foundry v14");

  const gexSrc = read("module/apps/gear-mod-exchange.mjs");
  assert.ok(!/\bthis\.state\s*=/.test(gexSrc),
    "GearModExchangeApp extends ApplicationV2 (where .state is a read-only getter) and must not assign this.state");

  // Verify fatigue, vision, and automation/core/utils safely read legacy flags even when doc.getFlag throws on inactive scope
  const throwingActor = {
    system: { fatigue: { value: 2 }, characteristics: { t: { bonus: 4 } }, conditions: {} },
    flags: { "warhammer-dbc-automation": { frenzied: true } },
    items: makeItemsCollection([]),
    getFlag(scope) {
      if (scope === "warhammer-dbc-automation") throw new Error('Flag scope "warhammer-dbc-automation" is not valid');
      return undefined;
    }
  };
  const { evaluateFatiguePenalty } = await import("../module/helpers/fatigue.mjs");
  assert.equal(evaluateFatiguePenalty(throwingActor, "ws").penalty, 0,
    "fatigue.mjs must read legacy frenzied flag without throwing in Foundry v14");

  const { getFlag } = await import("../module/automation/core/utils.mjs");
  assert.equal(getFlag(throwingActor, "frenzied"), true,
    "automation/core/utils.mjs getFlag must read legacy flag when getFlag throws on inactive scope");

  // HTMLFormElement[0] Foundry v14 trap: sheet.element is a <form> whose [0] is the first <input>, NOT the window!
  const { applyItemSkinToWindow } = await import("../module/sheets/item/listeners-meta.mjs");
  const childInput = { nodeType: 1, tagName: "INPUT", dataset: {} };
  const fakeFormEl = { nodeType: 1, tagName: "FORM", dataset: {}, 0: childInput, length: 1 };
  applyItemSkinToWindow({
    element: fakeFormEl,
    item: { type: "weapon", name: "Boltgun", flags: { "warhammer-dbc": { itemSkin: "khorne" } }, system: {} }
  });
  assert.equal(fakeFormEl.dataset.itemSkin, "khorne", "applyItemSkinToWindow must stamp data-item-skin on the <form> window itself");
  assert.equal(childInput.dataset.itemSkin, undefined, "applyItemSkinToWindow must NOT stamp data-item-skin on form[0] (<input>)");

  // Ensure perf.mjs, item-sheet.mjs, scroll-keeper.mjs, and listeners-meta.mjs have zero unsafe `.element?.[0] ??` traps
  for (const rel of [
    "module/helpers/perf.mjs",
    "module/sheets/item-sheet.mjs",
    "module/sheets/item/listeners-meta.mjs",
    "module/helpers/scroll-keeper.mjs"
  ]) {
    assert.ok(!/\.element\?\.\[0\]\s*\?\?/.test(read(rel)), `${rel} must not use .element?.[0] ?? (traps HTMLFormElement[0] in Foundry v14)`);
  }

  // Foundry v14 DataModel strips undeclared keys: psychicPower.effects & techPower.effects must declare shieldType & overloadThreshold
  const { SYSTEM_DEFAULTS } = await import("../module/data/defaults.mjs");
  for (const t of ["psychicPower", "techPower"]) {
    const ef = SYSTEM_DEFAULTS.Item[t]?.effects || {};
    assert.ok("shieldNature" in ef, `${t}.effects must declare shieldNature in defaults.mjs`);
    assert.ok("shieldType" in ef, `${t}.effects must declare shieldType in defaults.mjs`);
    assert.ok("overloadThreshold" in ef, `${t}.effects must declare overloadThreshold in defaults.mjs`);
  }
});
