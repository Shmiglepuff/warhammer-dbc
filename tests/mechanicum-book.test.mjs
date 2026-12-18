import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { BOOKS, BOOK_ORDER, normalizeBookKey } from "../module/constants/books.mjs";
import { bookOf } from "../module/seed/organize.mjs";
import { WEAPON_PROPERTIES } from "../module/constants/weapon-properties.mjs";
import {
  MECHANICUM_BOOK_KEY,
  MECHANICUM_WEAPONS,
  MECHANICUM_AMMO,
  MECHANICUM_ARMOR,
  MECHANICUM_IMPLANTS,
  MECHANICUM_GEAR,
  MECHANICUM_TOOLS,
  MECHANICUM_ARMOR_MODS,
  MECHANICUM_TRAITS,
  MECHANICUM_VEHICLE_WEAPONS,
  MECHANICUM_VEHICLES
} from "../module/constants/mechanicum-arsenal.mjs";
import {
  SERVITORIZATION_RULES,
  SERVITOR_REFLASH_CATALOG,
  computeServitorReflashPlan
} from "../module/constants/mechanicum-servitors.mjs";
import { MECHANICUM_BESTIARY } from "../module/constants/mechanicum-bestiary.mjs";
import { BESTIARY_LIBRARY } from "../module/constants/bestiary-library.mjs";
import { VEHICLE_LIBRARY } from "../module/constants/vehicle-library.mjs";
import { IMPLANT_LIBRARY } from "../module/constants/implants.mjs";
import { GEAR_LIBRARY } from "../module/constants/gear-library.mjs";
import { TOOLS_LIBRARY } from "../module/constants/tools-library.mjs";
import { ARMOR_MODS_LIBRARY } from "../module/constants/armor-mods-library.mjs";
import { AMMO_LIBRARY } from "../module/constants/ammo-library.mjs";
import { TRAIT_LIBRARY } from "../module/constants/traits-library.mjs";
import { resolveImplantEffects, implantMech } from "../module/constants/implant-mechanics.mjs";
import { subordinateCap, resolveRiskCap } from "../module/constants/command.mjs";
import { resolveTechCastPreview } from "../module/helpers/tech-preview.mjs";
import {
  isMechanicumActor,
  effectiveMechanicumRarity,
  corposantLuminenShockRange,
  resolveMechanicumDerivedState
} from "../module/helpers/mechanicum.mjs";
import { registerMechanicumMechanics } from "../module/mechanicum/boot.mjs";
import {
  TEST_MOD_PROVIDERS,
  ATTACK_CTX_PROVIDERS,
  ROLL_FX_PROVIDERS
} from "../module/constants/talent-mechanics.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

function makeActor({
  name = "Тестовый Техножрец",
  archetype = "Техножрец",
  eliteArchetypes = [],
  legion = "",
  isTechpriest = true,
  size = 0,
  chars = {},
  items = [],
  flags = {}
} = {}) {
  const baseChars = {
    ws: 40, bs: 40, s: 40, t: 40, ag: 40, int: 50, per: 40, wp: 40, fel: 30, inf: 30,
    ...chars
  };
  const chObj = {};
  for (const [k, v] of Object.entries(baseChars)) {
    chObj[k] = { base: v, advance: 0, supernatural: 0, improvement: "none", total: v, bonus: Math.floor(v / 10), cost: 0 };
  }
  const actor = {
    id: "test-mech-actor",
    name,
    type: "character",
    flags: { "warhammer-dbc": flags },
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
    system: {
      race: "human",
      alignment: "loyalist",
      archetype,
      eliteArchetypes,
      legion,
      isTechpriest,
      size,
      characteristics: chObj,
      wounds: { value: 15, max: 15, critical: 0 },
      fate: { value: 1, max: 1 },
      fatigue: { value: 0, max: 8 },
      cognition: { value: 5, max: 5, autoMax: 5, bonusMax: 0, regen: 3 },
      energy: { value: 4, max: 4, bonusMax: 0, maxTotal: 4 },
      noosphere: { connected: false },
      skills: {
        command: { rank: "trained", total: 40 },
        techUse: { rank: "expert", total: 70 },
        stealth: { rank: "knows", total: 40 },
        awareness: { rank: "trained", total: 50 },
        scrutiny: { rank: "trained", total: 50 }
      },
      groupSkills: {},
      conditions: {}
    },
    items: items.map((it, idx) => ({
      id: it.id || `it-${idx}`,
      ...it,
      getFlag(ns, k) { return this.flags?.[ns]?.[k]; }
    }))
  };
  return actor;
}

function installedImplant(name, quality = "common", extraFlags = {}, systemExtra = {}) {
  return {
    name,
    type: "implant",
    flags: { "warhammer-dbc": { installed: true, ...extraFlags } },
    system: { category: "mechOther", quality, effects: {}, ...systemExtra }
  };
}

test("Книга «Механикум и Сервиторы» зарегистрирована в BOOKS, BOOK_ORDER и bookOf", () => {
  assert.equal(BOOKS[MECHANICUM_BOOK_KEY], "Механикум и Сервиторы");
  assert.ok(BOOK_ORDER.includes("mechanicum"));
  assert.equal(normalizeBookKey("mechanicum"), "mechanicum");
  assert.equal(normalizeBookKey("механикум"), "mechanicum");
  assert.equal(normalizeBookKey("сервиторы"), "mechanicum");
  assert.equal(
    bookOf({ name: "Voltlock Handgun", type: "weapon", system: { book: "mechanicum" } }, "weapons", "Механикум", null),
    "mechanicum"
  );
});

test("Все предметные и акторные массивы книги подключены в глобальные библиотеки и валидны", () => {
  assert.equal(MECHANICUM_WEAPONS.length, 29);
  assert.equal(MECHANICUM_AMMO.length, 4);
  assert.equal(MECHANICUM_ARMOR.length, 3);
  assert.equal(MECHANICUM_IMPLANTS.length, 14);
  assert.equal(MECHANICUM_GEAR.length, 9);
  assert.equal(MECHANICUM_TOOLS.length, 1);
  assert.equal(MECHANICUM_ARMOR_MODS.length, 1);
  assert.equal(MECHANICUM_TRAITS.length, 4);
  assert.equal(MECHANICUM_VEHICLE_WEAPONS.length, 9);
  assert.equal(MECHANICUM_VEHICLES.length, 1);
  assert.equal(MECHANICUM_BESTIARY.length, 29);
  assert.equal(SERVITOR_REFLASH_CATALOG.length, 58);

  // Проверка подключения в общие агрегаторы
  assert.ok(IMPLANT_LIBRARY.some(x => x.name.includes("Cybernetica Cortex")));
  assert.ok(GEAR_LIBRARY.some(x => x.name.includes("Uncreator Gauntlet")));
  assert.ok(TOOLS_LIBRARY.some(x => x.name.includes("Beta-Wave Generator")));
  assert.ok(ARMOR_MODS_LIBRARY.some(x => x.name.includes("Aspergillum of Tarentum")));
  assert.ok(AMMO_LIBRARY.some(x => x.name.includes("Phosphex Capsule")));
  assert.ok(TRAIT_LIBRARY.some(x => x.name.includes("Base of Servitor")));
  assert.ok(TRAIT_LIBRARY.some(x => x.name.includes("Cherub / Херувим")));
  assert.ok(VEHICLE_LIBRARY.some(x => x.name.includes("Sanctionner Pattern Automata")));
  assert.ok(BESTIARY_LIBRARY.some(x => x.name.includes("Chrono-Gladiator")));
  assert.ok(BESTIARY_LIBRARY.some(x => x.name.includes("Spire Slayer")));

  // Все ключи weaponProps из нового оружия существуют в WEAPON_PROPERTIES
  const allWeps = [...MECHANICUM_WEAPONS, ...MECHANICUM_VEHICLE_WEAPONS];
  for (const w of allWeps) {
    for (const p of w.system.weaponProps || []) {
      const k = typeof p === "string" ? p : p.key;
      assert.ok(k in WEAPON_PROPERTIES, `Unknown weaponProp '${k}' on ${w.name}`);
    }
  }

  // Все локальные WebP-ассеты существуют на диске
  const artRefs = [
    ...MECHANICUM_WEAPONS, ...MECHANICUM_ARMOR, ...MECHANICUM_IMPLANTS,
    ...MECHANICUM_GEAR, ...MECHANICUM_VEHICLES, ...MECHANICUM_BESTIARY
  ].map(x => x.img).filter(img => String(img || "").startsWith("systems/warhammer-dbc/assets/mechanicum/"));
  assert.ok(artRefs.length >= 38, `Expected >= 38 book artwork refs, got ${artRefs.length}`);
  for (const url of artRefs) {
    const disk = path.join(ROOT, ...url.replace(/^systems\/warhammer-dbc\//, "").split("/"));
    assert.ok(fs.existsSync(disk), `Missing artwork file: ${url}`);
  }
});

test("Автомата Паттерна Санкционат имеет Дредноут-режим, 7 черт и 4 оружейных слота", () => {
  const aut = MECHANICUM_VEHICLES[0];
  assert.equal(aut.system.dreadnought.enabled, true);
  assert.deepEqual(aut.system.armour, { front: 35, side: 35, rear: 22 });
  assert.equal(aut.system.structure.max, 35);
  assert.equal(aut.system.chassis.strength, 75);
  assert.equal(aut.system.chassis.unnaturalS, 8);
  assert.equal(aut.system.size, 2);
  assert.equal(aut._traits.length, 7);
  assert.equal(aut._weapons.length, 4);
});

test("Правило Редкости Механикум: +1 для не-Механикум, исключения Фосфекса и Poor.Q Посоха Власти", () => {
  const techpriest = makeActor({ archetype: "Техножрец", isTechpriest: true });
  const guard = makeActor({ archetype: "Гвардеец", isTechpriest: false });
  const archmagos = makeActor({ archetype: "Техножрец", eliteArchetypes: ["Архимагос"], isTechpriest: true });
  const daTerm = makeActor({ archetype: "Космодесантник", legion: "Тёмные Ангелы", eliteArchetypes: ["Чемпион Терминатор"], isTechpriest: false });

  assert.equal(isMechanicumActor(techpriest), true);
  assert.equal(isMechanicumActor(guard), false);

  const volt = MECHANICUM_WEAPONS.find(w => w.name.includes("Voltlock Handgun"));
  assert.equal(effectiveMechanicumRarity(techpriest, volt).effective, 3);
  assert.equal(effectiveMechanicumRarity(guard, volt).effective, 4);

  const phosPistol = MECHANICUM_WEAPONS.find(w => w.name.includes("Phosphex Pistol"));
  assert.equal(effectiveMechanicumRarity(techpriest, phosPistol).effective, 5);
  assert.equal(effectiveMechanicumRarity(techpriest, phosPistol).locked, true);
  assert.equal(effectiveMechanicumRarity(archmagos, phosPistol).effective, 4);
  assert.equal(effectiveMechanicumRarity(guard, phosPistol).effective, 6);

  const phosCannon = MECHANICUM_WEAPONS.find(w => w.name.includes("Phosphex Incinerator Cannon"));
  assert.equal(effectiveMechanicumRarity(daTerm, phosCannon).effective, 4);
  assert.equal(effectiveMechanicumRarity(guard, phosCannon).effective, 6);

  const rodPoor = { name: "Rod of Office / Посох Власти", system: { book: "mechanicum", availability: 2, quality: "poor" } };
  assert.equal(effectiveMechanicumRarity(guard, rodPoor).effective, 0);
});

test("Перепрошивка Сервиторов (computeServitorReflashPlan) и правила Сервиторизации", () => {
  assert.equal(SERVITORIZATION_RULES.durationHours, 8);
  assert.equal(SERVITORIZATION_RULES.baseTraits.baseOfServitor.demonPossessionResistBonus, 40);

  const baseServ = makeActor({
    name: "Вооружённый Сервитор #1",
    chars: { ws: 25, bs: 25, s: 50, t: 48, ag: 30, int: 20, per: 30, wp: 10, fel: 10 }
  });

  const katPlan = computeServitorReflashPlan(baseServ, "armed-kataphron-breacher");
  assert.equal(katPlan.ok, true);
  assert.equal(katPlan.update["system.characteristics.ws.base"], 45);
  assert.equal(katPlan.update["system.characteristics.bs.base"], 45);
  assert.equal(katPlan.update["system.characteristics.t.base"], 50);
  assert.equal(katPlan.update["system.wounds.max"], 25);
  assert.equal(katPlan.update["system.size"], 1);
  assert.equal(katPlan.rarityNote, "Редкость +5");

  const nephPlan = computeServitorReflashPlan(baseServ, "cherub-true-nephilim");
  assert.equal(nephPlan.ok, true);
  assert.equal(nephPlan.update["system.characteristics.int.base"], 40);
  assert.equal(nephPlan.rarityNote, "R = 4");
});

test("Импланты Механикум: IMPLANT_MECH, масштабирование Качества и производные данные персонажа", () => {
  registerMechanicumMechanics();

  // Binary Cortex: Init −2 / −1 / 0 и +1 Реакция на Best.Q
  assert.equal(resolveImplantEffects(installedImplant("Binary Cortex / Бинарная Кора", "common")).initMod, -2);
  assert.equal(resolveImplantEffects(installedImplant("Binary Cortex / Бинарная Кора", "good")).initMod, -1);
  const binBest = resolveImplantEffects(installedImplant("Binary Cortex / Бинарная Кора", "best"));
  assert.equal(binBest.initMod, 0);
  assert.equal(binBest.reactionsMod, 1);

  // Sicarian Battle Armour (имплант): 6/6/5/5 + energyMax 1
  const sicMech = implantMech("Sicarian Battle Armour / Боевые Латы Сикарийца", "skitarii");
  assert.equal(sicMech?.energyMax, 1);
  const sicFx = resolveImplantEffects(installedImplant("Sicarian Battle Armour / Боевые Латы Сикарийца", "common"));
  assert.equal(sicFx.apHead, 6);
  assert.equal(sicFx.apLegs, 5);

  // Derived actor: Cybernetica Cortex даёт −10 A при Размере 0 без Доминуса, и 0 с Фреймом Доминуса
  const smallMagos = makeActor({
    size: 0,
    chars: { ag: 40, int: 60 },
    items: [
      installedImplant("Cybernetica Cortex / Кибернетическая Кора", "common"),
      installedImplant("Binary Cortex / Бинарная Кора", "best", { secondBrainIntB: 5 }),
      { name: "Imperative Surge-Wafer / Пластина Всплеска Императивов", type: "gear", flags: { "warhammer-dbc": { techActive: true } }, system: { quality: "common" } }
    ]
  });
  prepareCharacterData(smallMagos);
  assert.equal(smallMagos.system.characteristics.ag.total, 30, "Cybernetica Cortex gives -10 Ag at Size 0 without Dominus/Archmagos");
  // Base autoMax = I.b (6) + Binary Cortex (5) = 11; Surge-Wafer ×2 = 22
  assert.equal(smallMagos.system.cognition.max, 22);
  // Base regen = ceil(6/2)=3 + Binary ceil(5/2)=3 + Surge I.b(6) = 12
  assert.equal(smallMagos.system.cognition.regen, 12);
  // Base energy maxTotal = 4; Surge-Wafer ×3 = 12
  assert.equal(smallMagos.system.energy.maxTotal, 12);

  const dominusMagos = makeActor({
    size: 0,
    chars: { ag: 40, int: 60 },
    items: [
      installedImplant("Frame Dominus / Фрейм Доминус", "common"),
      installedImplant("Cybernetica Cortex / Кибернетическая Кора", "common")
    ]
  });
  const dState = resolveMechanicumDerivedState(dominusMagos);
  assert.equal(dState.cyberneticaAgPenalty, 0, "Dominus frame avoids Cybernetica Cortex -10 Ag penalty");
});

test("Командование (Хоральная Траллсеть, Кибернетическая Кора) и Техночудеса (Бионика Почтения, Посох Корпосант)", () => {
  const marshal = makeActor({
    chars: { int: 60, fel: 40 },
    items: [
      installedImplant("Marshal's Crown / Корона Маршала"),
      installedImplant("Cantic Thrallnet / Хоральная Траллсеть"),
      installedImplant("Cybernetica Cortex / Кибернетическая Кора"),
      installedImplant("Bionics of Veneration / Бионика Почтения", "good"),
      { name: "Corposant Stave / Посох Корпосант", type: "weapon", system: { equipped: true, range: 4 } }
    ]
  });

  // Кибернетическая Кора: для машин ×I.b (4 * 2 * 6 = 48 vs 8 для обычных)
  assert.equal(subordinateCap(marshal, { machinesOnly: false }), 8);
  assert.equal(subordinateCap(marshal, { machinesOnly: true }), 48);

  // Хоральная Траллсеть + Корона Маршала: Риск ≥ 4 даже при базовом Риске 1
  const riskInfo = resolveRiskCap(marshal, { risk: 1 });
  assert.equal(riskInfo.effectiveRisk, 4);
  assert.ok(riskInfo.notes.some(n => n.includes("Хоральная Траллсеть")));

  // Посох Корпосант: (I.b 6 + Rng 4) * 5 = 50 м
  assert.equal(corposantLuminenShockRange(marshal), 50);

  // resolveTechCastPreview: +10 от Бионики Почтения + corposantBoost для Доктрины Люминен
  const pv = resolveTechCastPreview(marshal, {
    name: "Люминен Шок",
    discipline: "Доктрина Люминен",
    testSkill: "techUse",
    testMod: 0,
    requiresTest: true
  });
  assert.equal(pv.venerationBonus, 10);
  assert.equal(pv.threshold, 80); // 70 (techUse) + 10 (Bionics of Veneration)
  assert.equal(pv.corposantBoost.active, true);
  assert.equal(pv.corposantBoost.luminenShockMeters, 50);
  assert.equal(pv.corposantBoost.halfIbUpgraded, true);
});

test("Боевые и тестовые провайдеры книги: Искореняющий Пистолет, Инцендиновый Зажигатель, Прорыватель, Хранилище Эмоций", () => {
  registerMechanicumMechanics();

  const actor = makeActor({
    chars: { s: 50, int: 50 },
    items: [
      installedImplant("Emotional Vault / Хранилище Эмоций", "best"),
      installedImplant("Cerebral Techno-Mitre / Церебральная Техно-Митра", "good"),
      installedImplant("Adamantine Hand / Адамантиновая Рука", "best"),
      { name: "Omnispex / Омниспекс", type: "gear", system: {} },
      { name: "Base of Servitor / База Сервитора", type: "trait", system: {} }
    ]
  });

  // TEST_MOD_PROVIDERS: Scrutiny +30 (Emotional Vault Best.Q)
  const scrutMods = TEST_MOD_PROVIDERS.flatMap(fn => fn(actor, { skillKey: "scrutiny", charKey: "per" }) || []);
  assert.ok(scrutMods.some(m => m.key === "mech-vault-scrutiny" && m.mod === 30 && m.auto));

  // TEST_MOD_PROVIDERS: Command ×2 от Техно-Митры (5⚙ = +50)
  const cmdMods = TEST_MOD_PROVIDERS.flatMap(fn => fn(actor, { skillKey: "command", charKey: "fel" }) || []);
  assert.ok(cmdMods.some(m => m.key === "mech-mitre-5cog" && m.mod === 50));

  // TEST_MOD_PROVIDERS: WP +40 сопротивление Демонической одержимости (Base of Servitor)
  const wpMods = TEST_MOD_PROVIDERS.flatMap(fn => fn(actor, { skillKey: "", charKey: "wp" }) || []);
  assert.ok(wpMods.some(m => m.key === "mech-servitor-possess" && m.mod === 40));

  // ATTACK_CTX_PROVIDERS + ROLL_FX_PROVIDERS: Eradication Pistol ≤ 3 м → +2d10 Dmg, +6 Pen
  const erad = MECHANICUM_WEAPONS.find(w => w.name.includes("Eradication Pistol"));
  const ctxRes = { hit: [], toggles: [] };
  for (const fn of ATTACK_CTX_PROVIDERS) fn(actor, erad, { isMelee: false }, ctxRes);
  assert.ok(ctxRes.toggles.some(t => t.key === "mech-erad-close"));
  const eradFx = ROLL_FX_PROVIDERS.flatMap(fn => fn({ actor, weapon: erad, isMelee: false, toggles: ["mech-erad-close"] }) || []);
  assert.ok(eradFx.some(f => f.bonusDice === 2 && f.pen === 6));

  // Incendine Igniter focus 0° → +6 Dmg, +3 Pen
  const inc = MECHANICUM_WEAPONS.find(w => w.name.includes("Incendine Igniter"));
  const incFx = ROLL_FX_PROVIDERS.flatMap(fn => fn({ actor, weapon: inc, isMelee: false, toggles: ["mech-incendine-6"] }) || []);
  assert.ok(incFx.some(f => f.dmg === 6 && f.pen === 3));

  // Breacher max ramp → +35 Pen (total 40 Pen)
  const br = MECHANICUM_WEAPONS.find(w => w.name.startsWith("Breacher"));
  const brFx = ROLL_FX_PROVIDERS.flatMap(fn => fn({ actor, weapon: br, isMelee: true, toggles: ["mech-breacher-7"] }) || []);
  assert.ok(brFx.some(f => f.pen === 35));

  // Control Stave 2H → Concussive (0)
  const cs = MECHANICUM_WEAPONS.find(w => w.name.includes("Control Stave"));
  const csFx = ROLL_FX_PROVIDERS.flatMap(fn => fn({ actor, weapon: cs, isMelee: true, toggles: ["mech-control-2h"] }) || []);
  assert.ok(csFx.some(f => Array.isArray(f.props) && f.props.some(p => p.key === "concussive")));
});
