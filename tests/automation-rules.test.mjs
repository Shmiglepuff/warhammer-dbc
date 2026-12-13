// tests/automation-rules.test.mjs
// Полный набор unit-тестов для module/automation/rules/talent-pack.mjs и module/automation/rules/elite-gear.mjs.
// Выполняется в Node (`node --test`) без браузерных и Foundry глобалов.

import test from "node:test";
import assert from "node:assert/strict";

import { NS, MODULE_ID, SYSTEM_ID, LEGACY_MODULE_ID } from "../module/automation/core/utils.mjs";
import { TALENT_MECH } from "../module/constants/talent-mechanics.mjs";
import {
  ELITE_ARCHETYPES,
  ELITE_TRAITS_LIBRARY,
  ELITE_TALENTS_LIBRARY
} from "../module/constants/elite-archetypes.mjs";

import {
  EXTRA_TALENT_MECH,
  hasDarkSightUniversal,
  extractBrutalChargeBonus,
  rollBonusDiceFormula,
  upgradeToggleDiceFormulas,
  wdaTestModProvider,
  wdaAttackCtxProvider,
  wdaRollFxProvider,
  wdaPsyFxProvider,
  registerTalentPack
} from "../module/automation/rules/talent-pack.mjs";

import {
  ZAGONSHCHIK_ELITE,
  CUSTOM_ELITES,
  buildEliteTraitItems,
  buildEliteTalentItems,
  registerCustomElites,
  seedCustomElitesToCompendiums,
  parseGearTokens,
  normalizeGearName,
  resolveGearFromPacks,
  grantResolvedEliteGear
} from "../module/automation/rules/elite-gear.mjs";

const VALID_SKILLS = new Set([
  "acrobatics", "athletics", "awareness", "charm", "command", "commerce",
  "deceive", "dodge", "inquiry", "interrogate", "intimidate", "logic",
  "medicae", "parry", "psyniscience", "scrutiny", "security",
  "sleightOfHand", "stealth", "survival", "techUse",
  "commonLore", "forbiddenLore", "scholasticLore", "linguistics",
  "navigation", "operate", "trade"
]);

const VALID_CHARS = new Set([
  "ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"
]);

function makeActor({
  name = "Тестовый Актор",
  type = "character",
  race = "human",
  items = [],
  characteristics = {},
  conditions = {},
  eliteArchetype = "",
  eliteArchetypes = [],
  geneSeed = {},
  physio = null,
  traits = "",
  corruption = 0,
  flags = {}
} = {}) {
  return {
    name,
    type,
    isOwner: true,
    items,
    flags,
    system: {
      race,
      corruption: { value: corruption },
      characteristics: {
        ws: { total: 40, bonus: 4 },
        bs: { total: 45, bonus: 4 },
        s: { total: 40, bonus: 4 },
        t: { total: 40, bonus: 4 },
        ag: { total: 40, bonus: 4 },
        int: { total: 35, bonus: 3 },
        per: { total: 45, bonus: 4 },
        wp: { total: 40, bonus: 4 },
        fel: { total: 35, bonus: 3 },
        inf: { total: 30, bonus: 3 },
        ...characteristics
      },
      conditions: { ...conditions },
      eliteArchetype,
      eliteArchetypes,
      geneSeed,
      ...(physio ? { physio } : {}),
      traits
    }
  };
}

function makeMockTalentMechMod(initialMech = {}) {
  return {
    TALENT_MECH: { ...initialMech },
    TEST_MOD_PROVIDERS: [],
    ATTACK_CTX_PROVIDERS: [],
    ROLL_FX_PROVIDERS: [],
    PSY_FX_PROVIDERS: []
  };
}

function makeMockCompendiumPack(collection, { locked = true, initialFolders = [], initialDocs = [] } = {}) {
  const folders = [...initialFolders];
  const docs = [...initialDocs];
  const lockHistory = [];
  return {
    collection,
    documentName: "Item",
    locked,
    lockHistory,
    folders: { contents: folders },
    docs,
    async configure(cfg) {
      if (typeof cfg?.locked === "boolean") {
        this.locked = cfg.locked;
        lockHistory.push(cfg.locked);
      }
    },
    async getDocuments() {
      return [...docs];
    }
  };
}

function makeMockCompendiumEnv(packsMap, { failOnItemCreate = false } = {}) {
  let seq = 1;
  const FolderClass = {
    async create(data, { pack: collection }) {
      const p = packsMap.get(collection);
      assert.ok(p && !p.locked, `Пак ${collection} должен быть разблокирован перед Folder.create`);
      const parent = data.folder ? p.folders.contents.find(f => f.id === data.folder) || null : null;
      const fld = {
        id: `fld-${seq++}`,
        name: data.name,
        type: data.type,
        folder: parent
      };
      p.folders.contents.push(fld);
      return fld;
    }
  };

  const ItemClass = {
    async createDocuments(list, { pack: collection }) {
      const p = packsMap.get(collection);
      assert.ok(p && !p.locked, `Пак ${collection} должен быть разблокирован перед Item.createDocuments`);
      if (failOnItemCreate) throw new Error("Simulated DB write error");
      const created = list.map(d => {
        const fld = d.folder ? p.folders.contents.find(f => f.id === d.folder) || null : null;
        const doc = { id: `doc-${seq++}`, ...d, folder: fld };
        p.docs.push(doc);
        return doc;
      });
      return created;
    }
  };

  return { FolderClass, ItemClass };
}

// ═══════════════════════════════════════════════════════════════════════════
//  1. EXTRA_TALENT_MECH: полнота, отсутствие конфликтов, схема и идемпотентность
// ═══════════════════════════════════════════════════════════════════════════

test("EXTRA_TALENT_MECH содержит 35+ талантов, НЕ дублирует Swift/Lightning Attack и содержит 7 талантов Загонщика", () => {
  const keys = Object.keys(EXTRA_TALENT_MECH);
  assert.ok(keys.length >= 35, `Ожидалось >= 35 талантов, получено ${keys.length}`);

  assert.equal("Swift Attack" in EXTRA_TALENT_MECH, false, "Swift Attack не должен дублироваться в EXTRA_TALENT_MECH");
  assert.equal("Lightning Attack" in EXTRA_TALENT_MECH, false, "Lightning Attack не должен дублироваться в EXTRA_TALENT_MECH");

  const requiredTalents = [
    "Counter Attack", "Combat Master", "Assassin Strike", "Whirlwind of Death",
    "Thunder Charge", "Furious Assault", "Takedown", "Disarm",
    "Street Fighting", "Blind Fighting", "Devastating Assault",
    "Preternatural Speed", "Frenzy", "Battle Rage",
    "Hip Shooting", "Independent Targeting", "Target Selection", "Hard Target",
    "Sprint", "Leap Up", "Quick Draw", "Rapid Reload",
    "Two-Weapon Wielder", "Two-Weapon Master",
    "Fearless", "Jaded", "Iron Discipline", "Air of Authority",
    "Inspire Wrath", "Master Orator", "Paranoia", "Step Aside",
    "Split-Second Relay", "Vicious Tether", "Acoustic Blindspot",
    "Cannibalize Chassis", "Cortical Override", "Hound of the Precinct", "Law of the Stray"
  ];

  for (const name of requiredTalents) {
    assert.ok(name in EXTRA_TALENT_MECH, `Отсутствует обязательный талант: ${name}`);
  }
});

test("Frenzy, Hard Target, Two-Weapon Wielder строго note-only (mod: 0); Step Aside — Уклонение и Парирование", () => {
  for (const name of ["Frenzy", "Hard Target", "Two-Weapon Wielder", "Two Weapon Wielder"]) {
    const def = EXTRA_TALENT_MECH[name];
    assert.ok(def, `Талант ${name} должен существовать`);
    assert.equal(def.hit, undefined, `${name} не должен давать числовой hit-чекбокс`);
    assert.ok(Array.isArray(def.test) && def.test.length >= 1, `${name} должен иметь note-only test[]`);
    for (const e of def.test) {
      assert.equal(e.mod, 0, `${name}: mod обязан быть 0 (note-only, без двойного начисления)`);
      assert.ok(typeof e.note === "string" && e.note.length > 10, `${name}: должна быть понятная памятка note`);
    }
  }

  assert.match(EXTRA_TALENT_MECH["Hard Target"].test[0].note, /−10|[-−]10/);

  const stepAside = EXTRA_TALENT_MECH["Step Aside"];
  assert.deepEqual(stepAside.test[0].skill, ["dodge", "parry"]);
  assert.equal(stepAside.test[0].mod, 0);
  assert.match(stepAside.test[0].note, /Уклонение|Dodge/i);
  assert.match(stepAside.test[0].note, /Парирован|Parry/i);
});

test("Каждая запись EXTRA_TALENT_MECH соответствует схеме TALENT_MECH без невалидных ключей", () => {
  const sampleActor = makeActor();
  const knife = { name: "Боевой Нож", system: { weaponType: "lowTech", special: "Нож" } };
  const chainsword = { name: "Цепной Меч", system: { weaponType: "chain", special: "" } };

  for (const [key, def] of Object.entries(EXTRA_TALENT_MECH)) {
    assert.equal(typeof def, "object", `${key}: определение должно быть объектом`);
    const hasMechanic = Boolean(def.test || def.hit || def.roll || def.toggle || def.reroll || def.aim || def.range);
    assert.ok(hasMechanic, `${key}: должен описывать хотя бы одну механику`);

    if (def.test) {
      assert.ok(Array.isArray(def.test), `${key}.test должен быть массивом`);
      for (const e of def.test) {
        if (e.skill) {
          for (const sk of e.skill) {
            assert.ok(VALID_SKILLS.has(sk), `${key}: неизвестный ключ навыка '${sk}'`);
          }
        }
        if (e.char) {
          for (const ck of e.char) {
            assert.ok(VALID_CHARS.has(ck), `${key}: неизвестный ключ характеристики '${ck}'`);
          }
        }
        if (e.mod !== undefined && typeof e.mod !== "function") {
          assert.equal(typeof e.mod, "number", `${key}.test.mod должен быть числом или функцией`);
        }
      }
    }

    if (def.hit) {
      assert.ok(Array.isArray(def.hit), `${key}.hit должен быть массивом`);
      for (const h of def.hit) {
        assert.equal(typeof h.mod, "number", `${key}.hit.mod обязан быть числом для рендера окна атаки`);
        assert.ok(Number.isFinite(h.mod), `${key}.hit.mod должен быть конечным числом`);
      }
    }

    if (def.roll) {
      assert.equal(typeof def.roll, "function", `${key}.roll должен быть функцией`);
      const r1 = def.roll({ actor: sampleActor, weapon: knife, isMelee: true, rofMode: "melee", props: [], hit: true });
      const r2 = def.roll({ actor: sampleActor, weapon: chainsword, isMelee: false, rofMode: "single", props: [], hit: true });
      assert.ok(r1 === null || typeof r1 === "object");
      assert.ok(r2 === null || typeof r2 === "object");
    }

    if (def.toggle) {
      assert.equal(typeof def.toggle.label, "string", `${key}.toggle.label должен быть строкой`);
      assert.equal(typeof def.toggle.fx, "function", `${key}.toggle.fx должен быть функцией`);
      const fx = def.toggle.fx(sampleActor);
      assert.equal(typeof fx, "object", `${key}.toggle.fx() должен возвращать объект`);
    }
  }
});

test("Street Fighting даёт +2 critBonus только в рукопашной безоружным или ножом", () => {
  const sf = EXTRA_TALENT_MECH["Street Fighting"].roll;
  const actor = makeActor();

  const knifeFx = sf({ actor, isMelee: true, weapon: { name: "Кинжал", system: { special: "" } } });
  assert.equal(knifeFx?.critBonus, 2);

  const unarmedFx = sf({ actor, isMelee: true, weapon: null });
  assert.equal(unarmedFx?.critBonus, 2);

  const swordFx = sf({ actor, isMelee: true, weapon: { name: "Цепной Меч", system: { weaponType: "chain", special: "" } } });
  assert.equal(swordFx, null);

  const rangedKnifeFx = sf({ actor, isMelee: false, weapon: { name: "Метательный Нож", system: { special: "Нож" } } });
  assert.equal(rangedKnifeFx, null);
});

test("registerTalentPack идемпотентен, не перезаписывает существующие записи и не дублирует поставщиков", () => {
  const existingCustom = { hit: [{ melee: true, mod: 99, when: "custom existing" }] };
  const mod = makeMockTalentMechMod({
    "Counter Attack": existingCustom,
    "Mighty Shot": { roll: () => ({ dmg: 2 }) }
  });

  const first = registerTalentPack(mod);
  assert.ok(first.addedTalents.length >= 35);
  assert.ok(first.skippedTalents.includes("Counter Attack"));
  assert.strictEqual(mod.TALENT_MECH["Counter Attack"], existingCustom, "Существующий ключ не должен перезаписываться");
  assert.equal(mod.TEST_MOD_PROVIDERS.length, 1);
  assert.equal(mod.ATTACK_CTX_PROVIDERS.length, 1);
  assert.equal(mod.ROLL_FX_PROVIDERS.length, 1);
  assert.equal(mod.PSY_FX_PROVIDERS.length, 1);

  const countBefore = Object.keys(mod.TALENT_MECH).length;
  const second = registerTalentPack(mod);
  assert.equal(second.addedTalents.length, 0);
  assert.equal(second.providersRegistered.length, 0);
  assert.equal(Object.keys(mod.TALENT_MECH).length, countBefore);
  assert.equal(mod.TEST_MOD_PROVIDERS.length, 1);
  assert.equal(mod.ATTACK_CTX_PROVIDERS.length, 1);
  assert.equal(mod.ROLL_FX_PROVIDERS.length, 1);
  assert.equal(mod.PSY_FX_PROVIDERS.length, 1);

  const emptyRes = registerTalentPack(null);
  assert.deepEqual(emptyRes.addedTalents, []);
});

// ═══════════════════════════════════════════════════════════════════════════
//  2. Нативный Sacred Flame (bonusFormula: "1d5") и upgradeToggleDiceFormulas
// ═══════════════════════════════════════════════════════════════════════════

test("rollBonusDiceFormula вычисляет 1d5, 2d5+1, 1d10-2 и константы детерминированно", () => {
  const fixed5 = rollBonusDiceFormula("1d5", () => 5);
  assert.equal(fixed5.total, 5);
  assert.equal(fixed5.formula, "1d5");
  assert.deepEqual(fixed5.rolls[0].values, [5]);

  const seq = [2, 4];
  let idx = 0;
  const multi = rollBonusDiceFormula("2d5 + 1", () => seq[idx++]);
  assert.equal(multi.total, 7);
  assert.deepEqual(multi.rolls[0].values, [2, 4]);

  const minus = rollBonusDiceFormula("d10 - 2", () => 6);
  assert.equal(minus.total, 4);

  const flat = rollBonusDiceFormula("3");
  assert.equal(flat.total, 3);

  const empty = rollBonusDiceFormula("");
  assert.equal(empty.total, 0);
});

test("Нативные Revised Sacred Flame и Omnissiah's Vengeance в TALENT_MECH совместимы с upgradeToggleDiceFormulas", () => {
  const nativeSf = TALENT_MECH["Sacred Flame"];
  assert.ok(nativeSf?.toggle?.fx, "Sacred Flame должен присутствовать в нативном TALENT_MECH");
  // Книга Трона Revised (гл. IV, стр. 123): при Cor <= 20 даёт Sanctified без +1d5; при Cor > 20 отключается.
  const nativeFxClean = nativeSf.toggle.fx(makeActor({ corruption: 10 }));
  assert.equal(nativeFxClean.bonusFormula, undefined);
  assert.deepEqual(nativeFxClean.props, [{ key: "sanctified" }]);
  const nativeFxCorrupt = nativeSf.toggle.fx(makeActor({ corruption: 25 }));
  assert.equal(nativeFxCorrupt.props, undefined);

  const nativeOv = TALENT_MECH["Omnissiah's Vengeance"];
  assert.ok(nativeOv?.toggle?.fx, "Omnissiah's Vengeance должен присутствовать в нативном TALENT_MECH");
  const ovFx = nativeOv.toggle.fx(makeActor({ characteristics: { int: { bonus: 8 } } }));
  assert.equal(ovFx.bonusFormula, "1d5");
  assert.equal(ovFx.pen, 6); // кап +6
  assert.match(ovFx.label, /1d5/);

  // Совместимость: при передаче без rollFn нативный bonusFormula сохраняется без двойного броска;
  // при legacy-записи (или с явным rollFn) upgradeToggleDiceFormulas вычисляет 1d5 и идемпотентен.
  const rolls = [5, 1, 4];
  let i = 0;
  const rollFn = () => rolls[i++];

  const mod = makeMockTalentMechMod({
    "Custom Flame": {
      toggle: {
        ranged: true,
        wType: ["flame", "melta"],
        label: "Custom Flame: +1d5 урона (освящённое пламя)",
        bonusDiceFormula: "1d5",
        fx: () => ({ dmg: 0, props: [{ key: "sanctified" }], label: "Custom Flame: +1d5" })
      }
    },
    "Custom Blast": {
      toggle: {
        label: "Custom Blast: +1d5 урона",
        bonusDiceFormula: "1d5",
        fx: () => ({ dmg: 3, pen: 2 })
      }
    }
  });

  // Без rollFn нативный bonusFormula: "1d5" не перезаписывается
  const cloneNoRoll = makeMockTalentMechMod({
    "Omnissiah's Vengeance": { toggle: { ...nativeOv.toggle } }
  });
  upgradeToggleDiceFormulas(cloneNoRoll.TALENT_MECH);
  const kept = cloneNoRoll.TALENT_MECH["Omnissiah's Vengeance"].toggle.fx(makeActor({ characteristics: { int: { bonus: 4 } } }));
  assert.equal(kept.bonusFormula, "1d5");
  assert.equal(kept.pen, 4);

  // С тестовым rollFn вычисляет реальный 1d5 детерминированно
  const reg = registerTalentPack(mod, { rollFn });
  assert.deepEqual(reg.upgradedDiceTalents.sort(), ["Custom Blast", "Custom Flame"]);

  const actor = makeActor();
  const sf1 = mod.TALENT_MECH["Custom Flame"].toggle.fx(actor);
  assert.equal(sf1.dmg, 5);
  assert.deepEqual(sf1.props, [{ key: "sanctified" }]);
  assert.match(sf1.label, /1d5/);

  const sf2 = mod.TALENT_MECH["Custom Flame"].toggle.fx(actor);
  assert.equal(sf2.dmg, 1, "Каждый вызов бросает реальный 1d5");

  const cb = mod.TALENT_MECH["Custom Blast"].toggle.fx(actor);
  assert.equal(cb.dmg, 4);
  assert.equal(cb.pen, 2);

  const again = upgradeToggleDiceFormulas(mod.TALENT_MECH, { rollFn });
  assert.deepEqual(again, []);
});

// ═══════════════════════════════════════════════════════════════════════════
//  3. Brutal Charge (X): только рукопашный Натиск
// ═══════════════════════════════════════════════════════════════════════════

test("Brutal Charge (X) срабатывает ТОЛЬКО при рукопашном Натиске (isMelee && rofMode === 'charge')", () => {
  const beast = makeActor({
    items: [
      { type: "trait", name: "Brutal Charge (4) / Брутальный Натиск (4)", system: { rating: 0 } }
    ]
  });

  assert.equal(extractBrutalChargeBonus(beast), 4);

  const onCharge = wdaRollFxProvider({ actor: beast, isMelee: true, rofMode: "charge", toggles: [] });
  assert.equal(onCharge?.length, 1);
  assert.equal(onCharge[0].dmg, 4);

  const onMelee = wdaRollFxProvider({ actor: beast, isMelee: true, rofMode: "melee", toggles: [] });
  assert.equal(onMelee, null);

  const onAllOut = wdaRollFxProvider({ actor: beast, isMelee: true, rofMode: "allout", toggles: [] });
  assert.equal(onAllOut, null);

  const onRanged = wdaRollFxProvider({ actor: beast, isMelee: false, rofMode: "charge", toggles: [] });
  assert.equal(onRanged, null);

  const succubus = makeActor({
    characteristics: { ws: { total: 65, bonus: 6 } },
    items: [{ type: "trait", name: "Brutal Charge (WS.b) / Жестокий Натиск", system: {} }]
  });
  assert.equal(extractBrutalChargeBonus(succubus), 6);
  const onSuccubusCharge = wdaRollFxProvider({ actor: succubus, isMelee: true, rofMode: "charge", toggles: [] });
  assert.equal(onSuccubusCharge[0].dmg, 6);
});

// ═══════════════════════════════════════════════════════════════════════════
//  4. Dark Sight (equipped-only, Astartes Occulobe, strictly dim/dark, no NL dup)
// ═══════════════════════════════════════════════════════════════════════════

test("hasDarkSightUniversal требует equipped/installed/active для снаряжения и распознаёт Оккулоб Астартес", () => {
  const plainHuman = makeActor();
  assert.equal(hasDarkSightUniversal(plainHuman), false);

  const withTrait = makeActor({ items: [{ type: "trait", name: "Dark Sight / Тёмное Зрение", system: {} }] });
  assert.equal(hasDarkSightUniversal(withTrait), true);

  const backpackVisor = makeActor({ items: [{ type: "gear", name: "Фотовизор (Good.Q)", system: {} }] });
  assert.equal(hasDarkSightUniversal(backpackVisor), false, "Ненадетый Фотовизор в рюкзаке не даёт Dark Sight");

  const unequippedVisor = makeActor({ items: [{ type: "gear", name: "Фотовизор", system: { equipped: false } }] });
  assert.equal(hasDarkSightUniversal(unequippedVisor), false);

  const equippedVisor = makeActor({ items: [{ type: "gear", name: "Фотовизор", system: { equipped: true } }] });
  assert.equal(hasDarkSightUniversal(equippedVisor), true);

  const offPreysense = makeActor({ items: [{ type: "gear", name: "Preysense", system: { equipped: true, activatable: true, active: false } }] });
  assert.equal(hasDarkSightUniversal(offPreysense), false);
  const onPreysense = makeActor({ items: [{ type: "gear", name: "Preysense", system: { equipped: true, activatable: true, active: true } }] });
  assert.equal(hasDarkSightUniversal(onPreysense), true);

  const looseImplant = makeActor({ items: [{ type: "implant", name: "Preysense Implant", system: {} }] });
  assert.equal(hasDarkSightUniversal(looseImplant), false);
  const installedImplant = makeActor({ items: [{ type: "implant", name: "Preysense Implant", system: { installed: true } }] });
  assert.equal(hasDarkSightUniversal(installedImplant), true);
  const flagImplant = makeActor({
    items: [{ type: "implant", name: "Photo-Visor", system: {}, flags: { [SYSTEM_ID]: { installed: true } } }]
  });
  assert.equal(hasDarkSightUniversal(flagImplant), true);

  const modOnUnequippedArmor = makeActor({
    items: [
      { id: "arm1", type: "armor", name: "Карапаксная Броня", system: { equipped: false } },
      { type: "armorMod", name: "Фотовизор", system: { installedOn: "arm1" } }
    ]
  });
  assert.equal(hasDarkSightUniversal(modOnUnequippedArmor), false);

  const modOnEquippedArmor = makeActor({
    items: [
      { id: "arm1", type: "armor", name: "Карапаксная Броня", system: { equipped: true } },
      { type: "armorMod", name: "Фотовизор", system: { installedOn: "arm1" } }
    ]
  });
  assert.equal(hasDarkSightUniversal(modOnEquippedArmor), true);

  const genericAstartes = makeActor({ race: "astartes" });
  assert.equal(hasDarkSightUniversal(genericAstartes), true);

  const physioAstartes = makeActor({ physio: { astartes: true, lost: [], off: [] } });
  assert.equal(hasDarkSightUniversal(physioAstartes), true);

  const physioLost = makeActor({ race: "astartes", physio: { astartes: true, lost: ["occulobe"], off: [] } });
  assert.equal(hasDarkSightUniversal(physioLost), false);

  const physioOff = makeActor({ race: "astartes", physio: { astartes: true, lost: [], off: ["occulobe"] } });
  assert.equal(hasDarkSightUniversal(physioOff), false);

  const nightLordLost = makeActor({ geneSeed: { legion: "VIII", lost: ["occulobe"] } });
  assert.equal(hasDarkSightUniversal(nightLordLost), false);
});

test("wdaTestModProvider Dark Sight: срабатывает ТОЛЬКО в dim/dark, никогда при обычном свете и НЕ для Night Lords", () => {
  const withTrait = makeActor({ items: [{ type: "trait", name: "Dark Sight / Тёмное Зрение", system: {} }] });

  assert.deepEqual(wdaTestModProvider(withTrait, { skillKey: "awareness" }), []);
  assert.deepEqual(wdaTestModProvider(withTrait, { skillKey: "awareness", lightKey: "normal" }), []);
  assert.deepEqual(wdaTestModProvider(withTrait, { skillKey: "awareness", lightKey: "bright" }), []);

  const dimMods = wdaTestModProvider(withTrait, { skillKey: "awareness", lightKey: "dim" });
  assert.equal(dimMods.length, 1);
  assert.equal(dimMods[0].key, "wda#dark-sight");
  assert.equal(dimMods[0].mod, 10);

  const darkMods = wdaTestModProvider(withTrait, { charKey: "per", lightKey: "dark" });
  assert.equal(darkMods.length, 1);
  assert.equal(darkMods[0].mod, 20);

  assert.deepEqual(wdaTestModProvider(withTrait, { skillKey: "command", lightKey: "dark" }), []);

  const prevCanvas = globalThis.canvas;
  try {
    globalThis.canvas = {
      scene: { getFlag: (ns, key) => (ns === NS && key === "night" ? { light: "dark" } : undefined) }
    };
    const sceneDark = wdaTestModProvider(withTrait, { skillKey: "awareness" });
    assert.equal(sceneDark.length, 1);
    assert.equal(sceneDark[0].mod, 20);
  } finally {
    globalThis.canvas = prevCanvas;
  }

  const nightLord = makeActor({ race: "astartes", geneSeed: { legion: "VIII", lost: [] } });
  assert.equal(hasDarkSightUniversal(nightLord), true);
  assert.deepEqual(wdaTestModProvider(nightLord, { skillKey: "awareness", lightKey: "dark" }), []);
  assert.deepEqual(wdaTestModProvider(nightLord, { skillKey: "awareness", lightKey: "dim" }), []);

  const ultramarine = makeActor({ race: "astartes", geneSeed: { legion: "XIII", lost: [] } });
  const umDark = wdaTestModProvider(ultramarine, { skillKey: "awareness", lightKey: "dark" });
  assert.equal(umDark.length, 1);
  assert.equal(umDark[0].mod, 20);
});

test("Blind Fighting компенсирует половину штрафа Ослепления (+15, auto: true) в рукопашной без дублей", () => {
  const blindedFighter = makeActor({
    conditions: { blinded: true },
    items: [{ type: "talent", name: "Blind Fighting / Бой Вслепую", system: { slug: "blind-fighting" } }]
  });

  const resWithExisting = {
    hit: [{ key: "Blind Fighting#0", label: "Бой Вслепую: вслепую", mod: 15, auto: false, rof: null }],
    toggles: [],
    aimReduce: 0,
    range: new Set(),
    rerolls: []
  };
  wdaAttackCtxProvider(blindedFighter, null, { isMelee: true }, resWithExisting);
  assert.equal(resWithExisting.hit.length, 1, "Не должно быть дубликата Blind Fighting");
  assert.equal(resWithExisting.hit[0].mod, 15);
  assert.equal(resWithExisting.hit[0].auto, true);

  const resStandalone = { hit: [], toggles: [], aimReduce: 0, range: new Set(), rerolls: [] };
  wdaAttackCtxProvider(blindedFighter, null, { isMelee: true }, resStandalone);
  assert.equal(resStandalone.hit.length, 1);
  assert.equal(resStandalone.hit[0].mod, 15);
  assert.equal(resStandalone.hit[0].auto, true);

  const resRanged = { hit: [], toggles: [], aimReduce: 0, range: new Set(), rerolls: [] };
  wdaAttackCtxProvider(blindedFighter, null, { isMelee: false }, resRanged);
  assert.equal(resRanged.hit.length, 0);

  const sightedFighter = makeActor({
    conditions: { blinded: false },
    items: [{ type: "talent", name: "Blind Fighting / Бой Вслепую", system: {} }]
  });
  const resSighted = { hit: [], toggles: [], aimReduce: 0, range: new Set(), rerolls: [] };
  wdaAttackCtxProvider(sightedFighter, null, { isMelee: true }, resSighted);
  assert.equal(resSighted.hit.length, 0);
});

test("Target Selection даёт стрелковый модификатор +20 (отмена −20 в рукопашную) и не срабатывает в ближнем бою", () => {
  const marksman = makeActor({
    items: [{ type: "talent", name: "Target Selection / Выбор Целей", system: {} }]
  });

  const resRanged = { hit: [], toggles: [], aimReduce: 0, range: new Set(), rerolls: [] };
  wdaAttackCtxProvider(marksman, null, { isMelee: false }, resRanged);
  assert.equal(resRanged.hit.length, 1);
  assert.equal(resRanged.hit[0].mod, 20);
  assert.equal(resRanged.hit[0].auto, false);

  const resMelee = { hit: [], toggles: [], aimReduce: 0, range: new Set(), rerolls: [] };
  wdaAttackCtxProvider(marksman, null, { isMelee: true }, resMelee);
  assert.equal(resMelee.hit.length, 0);
});

test("Пассивки элитного архетипа «Загонщик» работают в тестах, окне атаки и броске урона", () => {
  const zagon = makeActor({
    eliteArchetypes: [{ name: "Загонщик", xp: 3000, order: 0 }]
  });

  const survMods = wdaTestModProvider(zagon, { skillKey: "survival" });
  assert.ok(survMods.some(m => m.key === "wda#zagon-track" && m.mod === 10));

  const cmdMods = wdaTestModProvider(zagon, { skillKey: "command" });
  assert.ok(cmdMods.some(m => m.key === "wda#zagon-vox" && m.mod === 10));

  const atkRes = { hit: [], toggles: [], aimReduce: 0, range: new Set(), rerolls: [] };
  wdaAttackCtxProvider(zagon, null, { isMelee: false }, atkRes);
  assert.ok(atkRes.hit.some(h => h.key === "wda#zagon-flank" && h.mod === 10));
  assert.ok(atkRes.toggles.some(t => t.key === "wda#zagon-focus"));

  const fx = wdaRollFxProvider({ actor: zagon, isMelee: false, rofMode: "single", toggles: ["wda#zagon-focus"] });
  assert.equal(fx?.length, 1);
  assert.equal(fx[0].dmg, 2);

  const legacyZagon = makeActor({ eliteArchetype: "Загонщик" });
  assert.ok(wdaTestModProvider(legacyZagon, { skillKey: "awareness" }).some(m => m.key === "wda#zagon-track"));
});

test("wdaPsyFxProvider предупреждает о Ярости ТОЛЬКО при активном состоянии frenzied (вкл. legacy warhammer-dbc-automation)", () => {
  const calmPsyker = makeActor({
    items: [
      { type: "talent", name: "Warp Lock / Варп-Замок", system: {} },
      { type: "talent", name: "Frenzy / Ярость", system: {} }
    ]
  });
  const fxCalm = { testMod: 0, phenMod: 0, perilsMod: 0, notes: [] };
  wdaPsyFxProvider(calmPsyker, { name: "Болт Перемен" }, fxCalm);
  assert.equal(fxCalm.notes.length, 1, "Должна быть только памятка Warp Lock, без ложного предупреждения о Ярости");
  assert.match(fxCalm.notes[0], /Варп-Замок/);

  const frenziedCondPsyker = makeActor({
    conditions: { frenzied: true },
    items: [{ type: "talent", name: "Frenzy / Ярость", system: {} }]
  });
  const fxCond = { testMod: 0, phenMod: 0, perilsMod: 0, notes: [] };
  wdaPsyFxProvider(frenziedCondPsyker, { name: "Болт Перемен" }, fxCond);
  assert.equal(fxCond.notes.length, 1);
  assert.match(fxCond.notes[0], /Ярость/);

  const frenziedFlagPsyker = makeActor({
    flags: { [MODULE_ID]: { frenzied: true } }
  });
  const fxFlag = { testMod: 0, phenMod: 0, perilsMod: 0, notes: [] };
  wdaPsyFxProvider(frenziedFlagPsyker, { name: "Болт Перемен" }, fxFlag);
  assert.equal(fxFlag.notes.length, 1);
  assert.match(fxFlag.notes[0], /Ярость/);

  const frenziedLegacyPsyker = makeActor({
    flags: { [LEGACY_MODULE_ID]: { frenzied: true } }
  });
  const fxLegacy = { testMod: 0, phenMod: 0, perilsMod: 0, notes: [] };
  wdaPsyFxProvider(frenziedLegacyPsyker, { name: "Болт Перемен" }, fxLegacy);
  assert.equal(fxLegacy.notes.length, 1);
  assert.match(fxLegacy.notes[0], /Ярость/);

  const ragePsyker = makeActor({
    conditions: { frenzied: true },
    items: [
      { type: "talent", name: "Frenzy / Ярость", system: {} },
      { type: "talent", name: "Mental Rage / Ментальный Гнев", system: {} }
    ]
  });
  const fxRage = { testMod: 0, phenMod: 0, perilsMod: 0, notes: [] };
  wdaPsyFxProvider(ragePsyker, { name: "Болт Перемен" }, fxRage);
  assert.equal(fxRage.notes.length, 0);
});

// ═══════════════════════════════════════════════════════════════════════════
//  5. Каноничный элитный архетип «Загонщик», нативное включение, registerCustomElites и сидинг
// ═══════════════════════════════════════════════════════════════════════════

test("ZAGONSHCHIK_ELITE нативно включён в ELITE_ARCHETYPES (>= 150), ELITE_TRAITS_LIBRARY и ELITE_TALENTS_LIBRARY", () => {
  assert.ok(ELITE_ARCHETYPES.length >= 150, `Ожидалось >= 150 элитных архетипов, получено ${ELITE_ARCHETYPES.length}`);

  const nativeZagon = ELITE_ARCHETYPES.find(e => e?.name === "Загонщик");
  assert.ok(nativeZagon, "Загонщик должен нативно присутствовать в ELITE_ARCHETYPES");

  const nativeTraits = ELITE_TRAITS_LIBRARY.filter(t => t?.folder === "Загонщик");
  const nativeTalents = ELITE_TALENTS_LIBRARY.filter(t => t?.folder === "Загонщик");
  assert.equal(nativeTraits.length, 3);
  assert.equal(nativeTalents.length, 7);

  // Повторный registerCustomElites на живом модуле строго идемпотентен (0 добавлений, 0 дубликатов)
  const liveMod = { ELITE_ARCHETYPES, ELITE_TRAITS_LIBRARY, ELITE_TALENTS_LIBRARY };
  const liveRes = registerCustomElites(liveMod);
  assert.deepEqual(liveRes.addedElites, []);
  assert.equal(liveRes.addedTraits, 0);
  assert.equal(liveRes.addedTalents, 0);
});

test("ZAGONSHCHIK_ELITE соответствует PDF-спецификации (god: '', 3000 XP, +5 P/+3 I/+2 T, Unnatural P +2, 3 трейта, 7 талантов)", () => {
  assert.equal(ZAGONSHCHIK_ELITE.name, "Загонщик");
  assert.equal(ZAGONSHCHIK_ELITE.god, "", "Не-хаоситский элитный архетип должен иметь god: ''");
  assert.equal(ZAGONSHCHIK_ELITE.race, "Человек");
  assert.equal(ZAGONSHCHIK_ELITE.group, "Ренегаты / Падшие Арбитры");
  assert.equal(ZAGONSHCHIK_ELITE.charBonus, "+5 P, +3 I, +2 T");
  assert.equal(ZAGONSHCHIK_ELITE.freeTraits, "Unnatural P (+2)");
  assert.match(ZAGONSHCHIK_ELITE.req, /\b3000\s*xp\b/i);
  assert.match(ZAGONSHCHIK_ELITE.req, /P 45/i);
  assert.match(ZAGONSHCHIK_ELITE.req, /I 35/i);
  assert.match(ZAGONSHCHIK_ELITE.note, /Кибермастиф-Ренегат/i);

  assert.equal(ZAGONSHCHIK_ELITE.traits.length, 3);
  assert.equal(ZAGONSHCHIK_ELITE.talents.length, 7);

  const tiers = new Set(ZAGONSHCHIK_ELITE.talents.map(t => t[1]));
  assert.deepEqual([...tiers].sort(), [1, 2, 3]);

  for (const [fullName, tier, req, text] of ZAGONSHCHIK_ELITE.talents) {
    const en = fullName.split(" / ")[0].trim();
    const ru = fullName.split(" / ")[1]?.trim();
    assert.ok(en in EXTRA_TALENT_MECH, `Талант Загонщика '${en}' должен присутствовать в EXTRA_TALENT_MECH`);
    assert.ok(ru && ru.length > 0, `У таланта '${fullName}' должно быть русское название`);
    assert.ok([1, 2, 3].includes(tier));
    assert.ok(req && text && text.length > 20);
  }

  const traitItems = buildEliteTraitItems(ZAGONSHCHIK_ELITE);
  assert.equal(traitItems.length, 3);
  assert.equal(traitItems[0].folderParent, "Элитные архетипы");
  assert.equal(traitItems[0].folder, "Загонщик");
  assert.equal(traitItems[0].type, "trait");

  const talentItems = buildEliteTalentItems(ZAGONSHCHIK_ELITE);
  assert.equal(talentItems.length, 7);
  for (const ti of talentItems) {
    assert.deepEqual(ti.system.aptitudes, [], "Пустые aptitudes → нейтральная сетка 250/500/750 XP");
    assert.equal(ti.system.god, "Неделимый", "Таланты Загонщика имеют Бога Неделимый по PDF DoomBC Core");
    assert.equal(ti.folderParent, "Элитные архетипы");
    assert.equal(ti.folder, "Загонщик");
  }
});

test("registerCustomElites идемпотентно добавляет кастомные элитки (Загонщик, Холодный Торговец, Ассасин Культа Смерти) во все 3 массива без дубликатов", () => {
  const mockMod = {
    ELITE_ARCHETYPES: [{ name: "Ведьма" }],
    ELITE_TRAITS_LIBRARY: [],
    ELITE_TALENTS_LIBRARY: []
  };

  const expectedTraits = CUSTOM_ELITES.reduce((s, e) => s + (e.traits?.length || 0), 0);
  const expectedTalents = CUSTOM_ELITES.reduce((s, e) => s + (e.talents?.length || 0), 0);

  const first = registerCustomElites(mockMod);
  assert.deepEqual(first.addedElites, ["Загонщик", "Холодный Торговец", "Ассасин Культа Смерти"]);
  assert.equal(first.addedTraits, expectedTraits);
  assert.equal(first.addedTalents, expectedTalents);
  assert.equal(mockMod.ELITE_ARCHETYPES.length, 1 + CUSTOM_ELITES.length);
  assert.equal(mockMod.ELITE_TRAITS_LIBRARY.length, expectedTraits);
  assert.equal(mockMod.ELITE_TALENTS_LIBRARY.length, expectedTalents);

  const second = registerCustomElites(mockMod);
  assert.deepEqual(second.addedElites, []);
  assert.equal(second.addedTraits, 0);
  assert.equal(second.addedTalents, 0);
  assert.equal(mockMod.ELITE_ARCHETYPES.length, 1 + CUSTOM_ELITES.length);
  assert.equal(mockMod.ELITE_TRAITS_LIBRARY.length, expectedTraits);
  assert.equal(mockMod.ELITE_TALENTS_LIBRARY.length, expectedTalents);
});

test("seedCustomElitesToCompendiums: GM-гард, unlock/re-lock, иерархия папок, идемпотентность и re-lock при ошибке", async () => {
  const prevGame = globalThis.game;
  try {
    const traitsPack = makeMockCompendiumPack("warhammer-dbc.traits", { locked: true });
    const talentsPack = makeMockCompendiumPack("warhammer-dbc.talents", { locked: true });
    const packsMap = new Map([
      ["warhammer-dbc.traits", traitsPack],
      ["warhammer-dbc.talents", talentsPack]
    ]);
    const env = makeMockCompendiumEnv(packsMap);
    const invalidated = [];
    const mockCache = { invalidatePack: (id) => invalidated.push(id) };

    globalThis.game = {
      user: { id: "player1", isGM: false },
      users: { activeGM: { id: "gm1" } },
      packs: packsMap
    };
    const nonGmRes = await seedCustomElitesToCompendiums(CUSTOM_ELITES, {
      ...env,
      packCache: mockCache
    });
    assert.equal(nonGmRes.seeded, false);
    assert.equal(nonGmRes.skippedReason, "not-active-gm");
    assert.equal(traitsPack.locked, true);
    assert.equal(traitsPack.lockHistory.length, 0);

    globalThis.game = {
      user: { id: "gm1", isGM: true },
      users: { activeGM: { id: "gm1" } },
      packs: packsMap
    };
    const expectedFolders = 1 + CUSTOM_ELITES.length;
    const expectedTraits = CUSTOM_ELITES.reduce((s, e) => s + (e.traits?.length || 0), 0);
    const expectedTalents = CUSTOM_ELITES.reduce((s, e) => s + (e.talents?.length || 0), 0);

    const first = await seedCustomElitesToCompendiums(CUSTOM_ELITES, {
      ...env,
      packCache: mockCache
    });
    assert.equal(first.seeded, true);
    assert.equal(first.packs["warhammer-dbc.traits"].createdFolders, expectedFolders);
    assert.equal(first.packs["warhammer-dbc.traits"].createdItems, expectedTraits);
    assert.equal(first.packs["warhammer-dbc.talents"].createdFolders, expectedFolders);
    assert.equal(first.packs["warhammer-dbc.talents"].createdItems, expectedTalents);

    assert.equal(traitsPack.locked, true);
    assert.deepEqual(traitsPack.lockHistory, [false, true]);
    assert.equal(talentsPack.locked, true);
    assert.deepEqual(talentsPack.lockHistory, [false, true]);

    assert.deepEqual(invalidated.sort(), ["warhammer-dbc.talents", "warhammer-dbc.traits"]);

    const ownTraits = traitsPack.docs.filter(
      d => d.folder?.name === "Загонщик" && d.folder?.folder?.name === "Элитные архетипы"
    );
    assert.equal(ownTraits.length, 3);
    const ctTraits = traitsPack.docs.filter(
      d => d.folder?.name === "Холодный Торговец" && d.folder?.folder?.name === "Элитные архетипы"
    );
    assert.equal(ctTraits.length, 3);

    assert.equal(talentsPack.docs.length, expectedTalents);
    const zagTalents = talentsPack.docs.filter(d => d.folder?.name === "Загонщик");
    assert.equal(zagTalents.length, 7);
    for (const td of zagTalents) {
      assert.equal(td.folder?.folder?.name, "Элитные архетипы");
      assert.deepEqual(td.system.aptitudes, [], "Таланты Загонщика не имеют склонностей (всегда Нейтральные 250/500/750 XP)");
      assert.ok(td.system.slug && td.system.slug.length > 0);
      assert.equal(td.system.god, "Неделимый");
    }
    const ctTalents = talentsPack.docs.filter(d => d.folder?.name === "Холодный Торговец");
    assert.equal(ctTalents.length, 8);
    for (const td of ctTalents) {
      assert.equal(td.folder?.folder?.name, "Элитные архетипы");
      assert.equal(td.system.aptitudes.length, 2, "Таланты Холодного Торговца имеют стандартные пары Склонностей");
      assert.ok(td.system.slug && td.system.slug.length > 0);
      assert.equal(td.system.god, "Неделимый");
    }

    invalidated.length = 0;
    const second = await seedCustomElitesToCompendiums(CUSTOM_ELITES, {
      ...env,
      packCache: mockCache
    });
    assert.equal(second.seeded, false);
    assert.equal(second.packs["warhammer-dbc.traits"].alreadyUpToDate, true);
    assert.equal(second.packs["warhammer-dbc.talents"].alreadyUpToDate, true);
    assert.deepEqual(traitsPack.lockHistory, [false, true], "При повторном вызове не должно быть лишних unlock/lock");
    assert.equal(traitsPack.docs.length, expectedTraits);
    assert.equal(talentsPack.docs.length, expectedTalents);
    assert.equal(invalidated.length, 0);

    traitsPack.docs.pop();
    const partial = await seedCustomElitesToCompendiums(CUSTOM_ELITES, {
      ...env,
      packCache: mockCache
    });
    assert.equal(partial.seeded, true);
    assert.equal(partial.packs["warhammer-dbc.traits"].createdFolders, 0);
    assert.equal(partial.packs["warhammer-dbc.traits"].createdItems, 1);
    assert.equal(traitsPack.docs.length, expectedTraits);
    assert.equal(traitsPack.locked, true);

    const failPack = makeMockCompendiumPack("warhammer-dbc.traits", { locked: true });
    const failMap = new Map([["warhammer-dbc.traits", failPack]]);
    const failEnv = makeMockCompendiumEnv(failMap, { failOnItemCreate: true });
    globalThis.game.packs = failMap;

    await assert.rejects(
      () => seedCustomElitesToCompendiums(CUSTOM_ELITES, { ...failEnv, packCache: mockCache }),
      /Simulated DB write error/
    );
    assert.equal(failPack.locked, true, "Пак обязан быть заблокирован обратно в finally даже при исключении");
    assert.deepEqual(failPack.lockHistory, [false, true]);
  } finally {
    globalThis.game = prevGame;
  }
});

// ═══════════════════════════════════════════════════════════════════════════
//  6. Парсер снаряжения parseGearTokens и резолвер resolveGearFromPacks
// ═══════════════════════════════════════════════════════════════════════════

test("parseGearTokens корректно разбирает скобки, алиасы, количества и запятые внутри скобок", () => {
  const sampleGear = "Дробовик Арбитрес (Боевой Дробовик), Карапаксная Броня, Вокс-свисток наведения, 2 Кибермастифа (компаньоны)";
  const tokens = parseGearTokens(sampleGear);
  assert.equal(tokens.length, 4);
  assert.equal(parseGearTokens(ZAGONSHCHIK_ELITE.gear).length, 4);

  assert.deepEqual(tokens[0], {
    raw: "Дробовик Арбитрес (Боевой Дробовик)",
    name: "Дробовик Арбитрес",
    alias: "Боевой Дробовик",
    qty: 1
  });
  assert.deepEqual(tokens[1], {
    raw: "Карапаксная Броня",
    name: "Карапаксная Броня",
    alias: "",
    qty: 1
  });
  assert.deepEqual(tokens[2], {
    raw: "Вокс-свисток наведения",
    name: "Вокс-свисток наведения",
    alias: "",
    qty: 1
  });
  assert.deepEqual(tokens[3], {
    raw: "2 Кибермастифа (компаньоны)",
    name: "Кибермастифа",
    alias: "компаньоны",
    qty: 2
  });

  const complex = parseGearTokens("Дробовик Арбитрес (Боевой Дробовик, Good.Q), 3x Frag Grenade, Дымовая граната ×2, Medkit (x4)");
  assert.equal(complex.length, 4);
  assert.equal(complex[0].name, "Дробовик Арбитрес");
  assert.equal(complex[0].alias, "Боевой Дробовик, Good.Q");
  assert.equal(complex[0].qty, 1);
  assert.equal(complex[1].name, "Frag Grenade");
  assert.equal(complex[1].qty, 3);
  assert.equal(complex[2].name, "Дымовая граната");
  assert.equal(complex[2].qty, 2);
  assert.equal(complex[3].name, "Medkit");
  assert.equal(complex[3].qty, 4);

  assert.deepEqual(parseGearTokens(""), []);
  assert.deepEqual(parseGearTokens(null), []);
});

test("resolveGearFromPacks матчит exact, normalized, alias, русские окончания/кол-во и отсеивает unmatched", () => {
  const packs = {
    weapons: [
      { id: "w1", name: "Shotgun / Дробовик", type: "weapon", system: {} },
      { id: "w2", name: "Combat Shotgun / Боевой Дробовик", type: "weapon", system: {} },
      { id: "w3", name: "Frag Grenade / Фраг-граната", type: "weapon", system: {} }
    ],
    armor: [
      { id: "a1", name: "Carapace Armour / Карапаксная Броня", type: "armor", system: {} }
    ],
    gear: {
      contents: [
        { id: "g1", name: "Vox-Caster / Вокс-кастер", type: "gear", system: {} },
        { id: "g2", name: "Cyber-Mastiff / Кибермастиф", type: "gear", system: {} }
      ]
    },
    tools: [],
    implants: []
  };

  const sampleGear = "Дробовик Арбитрес (Боевой Дробовик), Карапаксная Броня, Вокс-свисток наведения, 2 Кибермастифа (компаньоны)";
  const res = resolveGearFromPacks(sampleGear, packs);

  assert.equal(res.matched.length, 3);
  assert.equal(res.unmatched.length, 1);
  assert.equal(res.unmatched[0].name, "Вокс-свисток наведения", "Вокс-свисток не должен ложно матчиться на Вокс-кастер");

  const shotgunMatch = res.matched.find(m => m.token.name === "Дробовик Арбитрес");
  assert.equal(shotgunMatch?.doc.id, "w2");
  assert.equal(shotgunMatch?.matchType, "alias");
  assert.equal(shotgunMatch?.packKey, "weapons");

  const armorMatch = res.matched.find(m => m.token.name === "Карапаксная Броня");
  assert.equal(armorMatch?.doc.id, "a1");
  assert.equal(armorMatch?.matchType, "exact");
  assert.equal(armorMatch?.packKey, "armor");

  const mastiffMatch = res.matched.find(m => m.token.name === "Кибермастифа");
  assert.equal(mastiffMatch?.doc.id, "g2");
  assert.equal(mastiffMatch?.qty, 2);
  assert.equal(mastiffMatch?.packKey, "gear");

  const packsWithExactArbites = {
    ...packs,
    weapons: [
      ...packs.weapons,
      { id: "w4", name: "Vox-Legi Shotgun / Дробовик Арбитрес", type: "weapon", system: {} }
    ]
  };
  const resExact = resolveGearFromPacks("Дробовик Арбитрес (Боевой Дробовик)", packsWithExactArbites);
  assert.equal(resExact.matched[0]?.doc.id, "w4");
  assert.equal(resExact.matched[0]?.matchType, "exact");

  const resMixed = resolveGearFromPacks("Дробовик Арбитрес (Боевой Дробовик, Good.Q), 3 Frag Grenades, Неизвестный Реликт", packs);
  assert.equal(resMixed.matched.length, 2);
  assert.equal(resMixed.matched[0].doc.id, "w2");
  assert.equal(resMixed.matched[1].doc.id, "w3");
  assert.equal(resMixed.matched[1].qty, 3);
  assert.equal(resMixed.unmatched.length, 1);
  assert.equal(resMixed.unmatched[0].name, "Неизвестный Реликт");

  assert.equal(normalizeGearName("  Вокс-Свисток (Наведения) — ёжик "), "вокс свисток наведения ежик");
});

test("grantResolvedEliteGear выдаёт найденное снаряжение актору, учитывает количества и ставит flags['warhammer-dbc'].eliteGrant", async () => {
  const createdItems = [];
  const actor = {
    ...makeActor(),
    createEmbeddedDocuments: async (_type, docs) => {
      createdItems.push(...docs);
      return docs;
    }
  };
  const packs = {
    weapons: [{ name: "Combat Shotgun / Боевой Дробовик", type: "weapon", system: {} }],
    gear: [{ name: "Frag Grenade / Фраг-граната", type: "gear", system: { quantity: 1 } }]
  };

  const out = await grantResolvedEliteGear(
    actor,
    "Дробовик Арбитрес (Боевой Дробовик), 3 Frag Grenade, Несуществующий Прибор",
    { eliteName: "Загонщик", grantFlag: "Загонщик", packDocsMap: packs, postChat: false }
  );

  assert.equal(out.matched.length, 2);
  assert.equal(out.unmatched.length, 1);
  assert.equal(createdItems.length, 2);
  assert.equal(createdItems[1].system.quantity, 3);
  assert.equal(createdItems[0].flags["warhammer-dbc"].eliteGrant, "Загонщик");
  assert.equal(createdItems[1].flags["warhammer-dbc"].eliteGrant, "Загонщик");
});
