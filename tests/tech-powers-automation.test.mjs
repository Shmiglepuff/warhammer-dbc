// tests/tech-powers-automation.test.mjs
// Полный набор регрессионных и архитектурных тестов обновлённой подсистемы Техночудес (v0.6.1):
//  • 169 скомпилированных техночудес (160 TECH_POWERS_LIBRARY + 9 NL_CRYPTEK_RITES);
//  • Единый матчер Железа (Omnissiah Axe, MCD, 2+/4+ мехадендрита, OR-условия, artisan);
//  • Формульный движок (Xd10+I.b, 2×I.b, сырой I в 1-(½I окр.▲+10), ironIbDelta);
//  • Derived Pass 1 + Pass 2, технологические силовые поля (не обходятся skipWarp), AE-дедуп, Power Cache;
//  • Конструктор на листе предмета (6 пресетов, 5 модульных .hbs, Славословие в extraTypes);
//  • Планировщик активации (real testSkill, autoCast, Компенсатор 0, variable X, 1 Доктрина, upkeep ½⚙/⚡);
//  • Серверная валидация techResource / techCast и неразрушающий world-sync.

import test from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { TECH_POWERS_LIBRARY } from "../module/constants/tech-powers-library.mjs";
import { NL_CRYPTEK_RITES } from "../module/nightlords/library.mjs";
import { WEAPON_PROPERTIES } from "../module/constants/weapon-properties.mjs";
import { IMPLANT_LIBRARY } from "../module/constants/implants.mjs";
import { TECH_MIRACLE_TYPES } from "../module/constants/tech.mjs";
import { techMeta } from "../module/constants/tech-header.mjs";
import { TECH_POWER_PRESETS, createBlankTechEffects } from "../module/constants/tech-constructor.mjs";
import { itemHasMech } from "../module/constants/mech-slugs.mjs";
import { evaluateTechIron } from "../module/helpers/tech-iron.mjs";
import {
  computeTechUpkeepSummary,
  resolveTechCastPreview,
  summarizeTechPowerBadges
} from "../module/helpers/tech-preview.mjs";
import { ITEM_PART_SUBTEMPLATES } from "../module/helpers/template-loader.mjs";
import { validatePsyApply } from "../module/helpers/socket-auth.mjs";
import { psyExpr, psyValue } from "../module/combat/psy-formula.mjs";
import {
  evaluateTechEffects,
  buildTechActiveEffectData,
  buildTechSummaryChips,
  buildTechActionButtonsHtml
} from "../module/combat/tech-effects.mjs";
import { isDuplicateSustainedPsyEffect } from "../module/automation/core/utils.mjs";
import { prepareTechConstructorContext } from "../module/sheets/item/tech-constructor.mjs";
import { computeTechActivationPlan, toggleTechSustain } from "../module/sheets/character/tech.mjs";
import { buildCanonicalCatalog, planActorSync } from "../module/seed/world-sync.mjs";
import { ACTOR_SYNC_KEYS } from "../module/seed/world-sync/config.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeTechActor(items = [], overrides = {}) {
  const sys = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  sys.isTechpriest = true;
  for (const ck of Object.keys(sys.characteristics)) {
    sys.characteristics[ck].base = ck === "int" ? 55 : 40;
  }
  sys.skills.techUse = { ...(sys.skills.techUse || {}), rank: 20, miscBonus: 0 };
  sys.skills.medicae = { ...(sys.skills.medicae || {}), rank: 10, miscBonus: 0 };
  sys.skills.logic = { ...(sys.skills.logic || {}), rank: 10, miscBonus: 0 };
  sys.cognition = { value: 6, max: 6, regen: 3 };
  sys.energy = { value: 5, max: 5 };
  const actor = {
    id: "tech-1",
    uuid: "Actor.tech-1",
    name: "Магос-Испытатель",
    type: "character",
    system: sys,
    items,
    effects: [],
    flags: {},
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
    ...overrides
  };
  if (overrides.system) Object.assign(actor.system, overrides.system);
  prepareCharacterData(actor);
  return actor;
}

test("1. Все 169 скомпилированных Техночудес (160 core + 9 Cryptek) валидны, без сломанных типов/формул/свойств", () => {
  const all = [...TECH_POWERS_LIBRARY, ...NL_CRYPTEK_RITES];
  assert.equal(TECH_POWERS_LIBRARY.length, 160);
  assert.equal(NL_CRYPTEK_RITES.length, 9);

  const actor = makeTechActor();
  let sustainableCount = 0;
  let compZeroCount = 0;
  let withEffectsCount = 0;
  let realImperatives = 0;

  for (const p of all) {
    assert.equal(p.type, "techPower");
    assert.ok(TECH_MIRACLE_TYPES[p.system.miracleType], `Invalid miracleType '${p.system.miracleType}' on ${p.name}`);
    if (p.system.miracleType === "imperative") realImperatives++;
    const meta = techMeta(p.system);
    if (p.system.sustainable || meta.canProcess) sustainableCount++;
    if (meta.hasCompensator && meta.compX === 0) compZeroCount++;

    // Все weaponProps валидны в WEAPON_PROPERTIES
    const propLists = [
      p.system.weaponProps || [],
      ...(p.system.profiles || []).map(pr => pr.weaponProps || []),
      p.system.effects?.weaponBuff?.addProps || []
    ];
    for (const list of propLists) {
      for (const wp of list) {
        const key = typeof wp === "string" ? wp : wp?.key;
        assert.ok(WEAPON_PROPERTIES[key], `Unknown weaponProp '${key}' on ${p.name}`);
      }
    }

    // Все формулы урона парсятся без Unicode × или неразрешённого X
    if (p.system.damage) {
      const resolved = psyExpr(p.system.damage, { x: 2, deg: 2, ironIbDelta: 1, allowRawChars: true, actor });
      assert.ok(!/×/.test(resolved), `Unconverted × in damage '${resolved}' on ${p.name}`);
      assert.ok(!/\bX\b|Xd/i.test(resolved), `Unresolved X in damage '${resolved}' on ${p.name}`);
    }

    const ev = evaluateTechEffects(p.system, { x: 2, deg: 2, actor });
    if (
      ev.armourAll || ev.forceFieldRating || ev.ablative || ev.healFormula || ev.clearFatigue ||
      ev.clearConditions.length || ev.inflictConditions.length || ev.charBonuses.length ||
      ev.charValueBonuses.length || ev.testMods.length || ev.weaponBuff || ev.fearRating ||
      ev.flyerRating || ev.speedMod || ev.initMod || ev.extraReactions || ev.veilDelta ||
      ev.cognitionGain || ev.energyGain
    ) {
      withEffectsCount++;
    }
  }

  assert.ok(realImperatives <= 20, `59 false fallback imperatives must be fixed (got ${realImperatives})`);
  assert.ok(sustainableCount >= 95, `All ~99 sustainable miracles must be recognized (got ${sustainableCount})`);
  assert.ok(compZeroCount >= 10, `All 10+ Компенсатор (0) miracles must have compX === 0 (got ${compZeroCount})`);
  assert.ok(withEffectsCount >= 90, `Expected >= 90 miracles with compiled effects, got ${withEffectsCount}`);

  // Конкретные фиксы Cryptek Rites и Fabricator typo
  const zicatus = NL_CRYPTEK_RITES.find(r => /Zicatus Prism/i.test(r.name));
  assert.ok(zicatus, "Zicatus Prism must exist");
  assert.equal(zicatus.system.miracleType, "standard");
  assert.equal(techMeta(zicatus.system).hasCompensator, false);
  for (const r of NL_CRYPTEK_RITES) {
    assert.equal(r.system.sustainCost, 0, `Cryptek Rite '${r.name}' must NOT drain Cognition via sustainCost`);
  }
  const albus = TECH_POWERS_LIBRARY.find(p => /Albus/i.test(p.name));
  assert.ok(albus && !/Fabricator Module/i.test(albus.system.iron || ""), "Fabricator Module typo must be fixed");
});

test("2. evaluateTechIron: все 160 базовых чудес проходят проверку Железа (вкл. Топор Омниссии, MCD, 2+/4+ мехадендрита, OR, artisan)", () => {
  const installedImplants = IMPLANT_LIBRARY.map((imp, idx) => ({
    id: `imp-${idx}`,
    type: "implant",
    name: imp.name,
    flags: { "warhammer-dbc": { installed: true } },
    system: { ...(imp.system || {}), installed: true, quality: "artisan" }
  }));
  const omnissiahAxe = {
    id: "wep-axe",
    type: "weapon",
    name: "Топор Омниссии / Omnissiah Axe",
    system: { equipped: true, quality: "artisan" }
  };
  const fullyEquipped = makeTechActor([...installedImplants, omnissiahAxe]);

  const failures = [];
  for (const p of TECH_POWERS_LIBRARY) {
    const iron = techMeta(p.system).iron;
    if (!iron) continue;
    const ev = evaluateTechIron(fullyEquipped, iron);
    if (!ev.ok) failures.push(`${p.name}: missing [${ev.missing.join(", ")}]`);
  }
  assert.deepEqual(failures, [], `All 160 core miracles must match iron: ${failures.join("; ")}`);

  // Проверка artisan качества (+10 тест, +1 I.b) на Топоре Омниссии
  const axeEval = evaluateTechIron(fullyEquipped, "Omnissiah Axe");
  assert.equal(axeEval.ok, true);
  assert.equal(axeEval.ironMod, 10);
  assert.equal(axeEval.ironIbDelta, 1);

  // Проверка 4+ мехадендрита (кроме Оптических): 4 оптических не хватает, 4 не-оптических хватает
  const onlyOptActor = makeTechActor([
    { id: "m1", type: "implant", name: "Optical Mechadendrite", flags: { "warhammer-dbc": { installed: true } }, system: { quality: "common" } },
    { id: "m2", type: "implant", name: "Optical Mechadendrite", flags: { "warhammer-dbc": { installed: true } }, system: { quality: "common" } },
    { id: "m3", type: "implant", name: "Optical Mechadendrite", flags: { "warhammer-dbc": { installed: true } }, system: { quality: "common" } },
    { id: "m4", type: "implant", name: "Optical Mechadendrite", flags: { "warhammer-dbc": { installed: true } }, system: { quality: "common" } }
  ]);
  assert.equal(evaluateTechIron(onlyOptActor, "4+ мехадендрита (кроме Оптических)").ok, false);

  const nonOptActor = makeTechActor([
    { id: "m1", type: "implant", name: "Ballistic Mechadendrite", flags: { "warhammer-dbc": { installed: true } }, system: { quality: "good" } },
    { id: "m2", type: "implant", name: "Manipulator Mechadendrite", flags: { "warhammer-dbc": { installed: true } }, system: { quality: "good" } },
    { id: "m3", type: "implant", name: "Medicae Mechadendrite", flags: { "warhammer-dbc": { installed: true } }, system: { quality: "best" } },
    { id: "m4", type: "cybernetic", name: "Utility Mechadendrite", flags: { "warhammer-dbc": { installed: true } }, system: { quality: "good" } }
  ]);
  const fourEval = evaluateTechIron(nonOptActor, "4+ мехадендрита (кроме Оптических)");
  assert.equal(fourEval.ok, true);

  // OR-условие выбирает лучшее качество из удовлетворённых вариантов
  const orEval = evaluateTechIron(nonOptActor, "Medicae MCD или Technical MCD");
  assert.equal(orEval.ok, true);
  assert.equal(orEval.ironMod, 10, "Medicae MCD (best) gives +10");
});

test("3. Формулы, Техно-щит, Derived Pass 1+2, AE-дедуп, Power Cache и Upkeep (½ ⚙ + ⚡ + Славословия)", () => {
  const baseActor = makeTechActor(); // Int = 55 -> I.b = 5

  // Формулы: Xd10+I.b с ironIbDelta=+1, 2×I.b, и 1-(½I окр.▲ + 10)
  assert.equal(psyExpr("Xd10+I.b", { x: 3, ironIbDelta: 1, allowRawChars: true, actor: baseActor }), "3d10+6");
  assert.equal(psyExpr("2d10+2×I.b", { allowRawChars: true, actor: baseActor }), "2d10+10");
  assert.equal(psyValue("½I окр.▲ + 10", { allowRawChars: true, actor: baseActor }), 38);

  const shieldPower = {
    id: "tp-shield",
    type: "techPower",
    name: "Voltagheist Shield / Щит Вольтагейста",
    system: {
      ...structuredClone(SYSTEM_DEFAULTS.Item.techPower),
      miracleType: "compensator",
      rating: 0,
      sustainable: true,
      sustainHalf: true,
      sustained: true,
      effects: {
        ...createBlankTechEffects(),
        targetScope: "self",
        forceFieldFormula: "1-(½I окр.▲ + 10)",
        shieldNature: "technological",
        armourFormula: "½I.b окр.▲",
        extraReactions: 1,
        flyerFormula: "I.b",
        cognitionGain: "1",
        energyGain: "2"
      }
    }
  };
  const halfProc2 = {
    id: "tp-half2",
    type: "techPower",
    name: "Второй пол-процесс",
    system: {
      ...structuredClone(SYSTEM_DEFAULTS.Item.techPower),
      sustainable: true,
      sustainHalf: true,
      sustainEnergyCost: 1,
      sustained: true
    }
  };
  const slavoCompiled = {
    id: "tp-slavo",
    type: "techPower",
    name: "Скомпилированное Славословие",
    system: {
      ...structuredClone(SYSTEM_DEFAULTS.Item.techPower),
      miracleType: "standard",
      extraTypes: [{ type: "slavoslovie", x: 2 }],
      compiled: true
    }
  };
  const powerCache = {
    id: "tal-pc",
    type: "talent",
    name: "Power Cache / Силовой Заряд",
    system: {}
  };

  assert.equal(itemHasMech(powerCache, "power-cache"), true, "Power Cache / Силовой Заряд matches mech slug");

  const actor = makeTechActor([shieldPower, halfProc2, slavoCompiled, powerCache]);
  assert.equal(actor.system.techForceField?.rating, 38, "Voltagheist Shield rating = ceil(55/2)+10 = 38");
  assert.equal(actor.system.techForceField?.nature, "technological");
  assert.equal(actor.system.techExtraReactions, 1);
  assert.equal(actor.system.movement?.flyer?.spd, 5);
  assert.equal(actor.system.energy?.bonusMax, 3, "Power Cache grants ceil(I.b/2) = 3 energy max");

  // Upkeep: 2 × ½⚙ (=1⚙) + Славословие(2) (ceil(2/2)=1⚙) = 2⚙ и 1⚡
  const upkeep = computeTechUpkeepSummary(actor);
  assert.equal(upkeep.cogHalves, 2);
  assert.equal(upkeep.cogSlavo, 1);
  assert.equal(upkeep.cogTotal, 2);
  assert.equal(upkeep.energyTotal, 1);
  assert.equal(actor.system.cognition.upkeep, 2);
  assert.equal(actor.system.energy.upkeep, 1);

  // AE-дедуп для поддерживаемого техночуда
  const ev = evaluateTechEffects(shieldPower, { actor });
  const aeData = buildTechActiveEffectData(shieldPower, ev, { durationRounds: 5, casterActorUuid: actor.uuid });
  assert.equal(aeData.flags["warhammer-dbc"].psyEffect.sourceKind, "tech");
  assert.equal(aeData.flags["warhammer-dbc"].psyEffect.forceFieldNature, "technological");
  assert.equal(isDuplicateSustainedPsyEffect(actor, aeData), true, "Active techPower dedupes matching tech AE");

  // Чипы и кнопки чата (включая techResource)
  const chips = buildTechSummaryChips(ev, shieldPower.system);
  assert.ok(chips.some(c => /Техно-щит/.test(c.text)));
  const btnHtml = buildTechActionButtonsHtml(shieldPower, ev, { rounds: 5, label: "5 Раундов" }, { casterActorUuid: actor.uuid });
  assert.match(btnHtml, /data-psy-action="techResource"/);
  assert.match(btnHtml, /data-psy-action="buff"/);
});

test("4. Конструктор предмета (6 пресетов, 5 модульных .hbs), планировщик активации, 1-Доктрина, socket-auth и world-sync", async () => {
  // 5 модульных .hbs паршиалов существуют, <= 220 строк и зарегистрированы в ITEM_PART_SUBTEMPLATES.techPower
  const subTemplates = ITEM_PART_SUBTEMPLATES.techPower || [];
  assert.equal(subTemplates.length, 5, "techPower must register 5 modular subtemplates");
  for (const rel of subTemplates) {
    const abs = path.join(root, rel.replace(/^systems\/warhammer-dbc\//, ""));
    assert.ok(fs.existsSync(abs), `Missing tech template partial: ${rel}`);
    const lines = fs.readFileSync(abs, "utf8").split(/\r?\n/).length;
    assert.ok(lines <= 220, `Tech partial ${rel} too large: ${lines} lines (max 220)`);
  }

  // Все 6 пресетов валидны и содержат effects
  const presetList = Array.isArray(TECH_POWER_PRESETS) ? TECH_POWER_PRESETS : Object.values(TECH_POWER_PRESETS);
  assert.equal(presetList.length, 6);
  for (const preset of presetList) {
    const built = preset.build();
    assert.ok(built && typeof built === "object" && built.effects, `Preset ${preset.key} must return system data with effects`);
  }

  // Славословие в extraTypes -> isSlavo = true в контексте конструктора
  const slavoItem = {
    id: "sl1",
    type: "techPower",
    name: "Псалом-Славословие",
    system: {
      ...structuredClone(SYSTEM_DEFAULTS.Item.techPower),
      miracleType: "standard",
      extraTypes: [{ type: "slavoslovie", x: 1 }],
      sustainable: true,
      sustained: false,
      sustainHalf: true
    }
  };
  const ctx = { system: structuredClone(slavoItem.system) };
  prepareTechConstructorContext(slavoItem, ctx);
  assert.equal(ctx.isSlavo, true, "Slavosloviye in extraTypes must expose isSlavo=true for compiled checkbox");
  assert.equal(ctx.canProcess, true, "sustainable=true must expose canProcess even when runtime sustained=false");
  assert.ok(Array.isArray(ctx.techAutomationBadges) && ctx.techAutomationBadges.length > 0);

  // Превью и планировщик: реальный навык (medicae), autoCast, Компенсатор (0), variable X
  const medItem = {
    id: "med1",
    type: "techPower",
    name: "Био-реконструкция",
    system: {
      ...structuredClone(SYSTEM_DEFAULTS.Item.techPower),
      miracleType: "compensator",
      rating: 0,
      requiresTest: true,
      testSkill: "medicae",
      testMod: 10,
      variableX: true,
      cognitionCost: 1,
      cognitionCostFormula: "X",
      energyCost: 2,
      iron: ""
    }
  };
  const actor = makeTechActor([medItem]);
  const prev = resolveTechCastPreview(actor, medItem.system, { xVal: 3 });
  assert.equal(prev.skillKey, "medicae");
  assert.equal(prev.hasCompensator, true);
  assert.equal(prev.compX, 0);
  const plan = computeTechActivationPlan(actor, medItem, { xVal: 3 });
  assert.equal(plan.cogCost, 3, "Variable X formula cost X=3 -> cogCost=3");
  assert.equal(plan.hasCompensator, true);
  assert.equal(plan.compX, 0);
  assert.ok(summarizeTechPowerBadges(medItem.system).length > 0);

  // 1-Доктрина exclusivity в toggleTechSustain
  const d1 = { id: "d1", type: "techPower", name: "Доктрина А", system: { miracleType: "doctrine", sustained: true } };
  const d2 = { id: "d2", type: "techPower", name: "Доктрина Б", system: { miracleType: "doctrine", sustained: false } };
  const updatedBatch = [];
  const docActor = makeTechActor([d1, d2], {
    async updateEmbeddedDocuments(_type, arr) { updatedBatch.push(...arr); }
  });
  await toggleTechSustain(docActor, d2, true);
  assert.ok(updatedBatch.some(u => u._id === "d1" && u["system.sustained"] === false), "Previous Doctrine must be deactivated");
  assert.ok(updatedBatch.some(u => u._id === "d2" && u["system.sustained"] === true), "New Doctrine must be activated");

  // Серверная валидация socket-auth для techResource с маркером techCast
  const usersMap = new Map([["u1", { id: "u1", isGM: false }]]);
  const ownedTarget = { id: "tech-1", uuid: "Actor.tech-1", isOwner: true, ownership: { u1: 3 }, testUserPermission: () => true };
  const techMsg = { id: "m-tech", author: { id: "u1" }, flags: { "warhammer-dbc": { techCast: { powerName: "Тест" } } } };
  const okRes = validatePsyApply(
    { userId: "u1", targetActorUuids: ["Actor.tech-1"], messageId: "m-tech", payload: { kind: "techResource", cognitionGain: "2", energyGain: "1" } },
    { users: usersMap, targets: [{ uuid: "Actor.tech-1", actor: ownedTarget }], message: techMsg, scene: { tokens: [] } }
  );
  assert.equal(okRes.ok, true, `Owned actor techResource with techCast card must pass validation (${okRes.reason || ""})`);
  const clampRes = validatePsyApply(
    { userId: "u1", targetActorUuids: ["Actor.tech-1"], messageId: "m-tech", payload: { kind: "techResource", cognitionGain: "999" } },
    { users: usersMap, targets: [{ uuid: "Actor.tech-1", actor: ownedTarget }], message: techMsg, scene: { tokens: [] } }
  );
  assert.equal(clampRes.ok, true);
  assert.equal(clampRes.payload.cognitionGain, "20", "Numeric cognitionGain is clamped to upper bound 20");
  const badRes = validatePsyApply(
    { userId: "u1", targetActorUuids: ["Actor.tech-1"], messageId: "m-tech", payload: { kind: "techResource", cognitionGain: "10d100" } },
    { users: usersMap, targets: [{ uuid: "Actor.tech-1", actor: ownedTarget }], message: techMsg, scene: { tokens: [] } }
  );
  assert.equal(badRes.ok, false, "Out-of-bounds dice formula techResource cognitionGain=10d100 must be rejected");

  // world-sync: обновляет статические поля и effects, но сохраняет cost, notes, sustained, compiled, activatedX
  for (const runtimeKey of ["cost", "notes", "sustained", "compiled", "activatedX", "activatedDoS", "activatedIronMod", "activatedIbDelta"]) {
    assert.equal(ACTOR_SYNC_KEYS.techPower.includes(runtimeKey), false, `ACTOR_SYNC_KEYS.techPower must exclude '${runtimeKey}'`);
  }
  const libVolta = TECH_POWERS_LIBRARY.find(p => /Voltagheist Shield/i.test(p.name));
  const actorVolta = {
    id: "v1",
    type: "techPower",
    name: libVolta.name,
    system: {
      ...structuredClone(SYSTEM_DEFAULTS.Item.techPower),
      miracleType: "imperative",
      cost: 350,
      notes: "Личная заметка техножреца",
      sustained: true,
      compiled: true,
      activatedX: 4,
      effects: createBlankTechEffects()
    }
  };
  const catalog = buildCanonicalCatalog({ techPowers: [libVolta] });
  const syncPlan = planActorSync(makeTechActor([actorVolta]), catalog);
  const vUpd = syncPlan.itemUpdates.find(u => u._id === "v1");
  assert.ok(vUpd, "Outdated Voltagheist Shield should receive sync update");
  assert.equal(vUpd["system.cost"], undefined);
  assert.equal(vUpd["system.notes"], undefined);
  assert.equal(vUpd["system.sustained"], undefined);
  assert.equal(vUpd["system.compiled"], undefined);
  assert.equal(vUpd["system.activatedX"], undefined);
});
