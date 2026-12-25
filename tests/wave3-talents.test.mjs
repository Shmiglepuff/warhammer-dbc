// tests/wave3-talents.test.mjs
// Комплексная проверка Wave 3B: 61 талант в TALENT_MECH_WAVE3 + runtime-движки
// healing.mjs, saint.mjs (Act of Faith), psy-rules.mjs и combat/defense.mjs.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { TALENT_MECH_WAVE3, resolveWave3TalentDerived } from "../module/constants/talent-mech-wave3.mjs";
import { TALENT_MECH } from "../module/constants/talent-mechanics.mjs";
import { detectMedicTalents, computeHealingTalentPlan, HealingMixin } from "../module/sheets/character/healing.mjs";
import { miracleHook, hasActOfFaithTalent, resetActOfFaith } from "../module/loyalists/saint.mjs";
import {
  detectPsyWave3Talents,
  computeEffectiveSustainPenalty,
  computePsychicPrecision,
  computeWarpWhisper,
  checkSignaturePower,
  checkPsySustainAllowance,
  computePsyManifestPlan
} from "../module/sheets/character/psy-rules.mjs";
import {
  detectParryTalents,
  computeDualParryBonuses,
  _performParry
} from "../module/combat/defense.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeItems(list = []) {
  const arr = [...list];
  arr.get = (id) => arr.find(i => i.id === id) || null;
  arr.contents = arr;
  return arr;
}

function makeActor({
  id = "a1",
  name = "Тестовый Герой",
  type = "character",
  isOwner = true,
  system = {},
  flags = {},
  items = []
} = {}) {
  const flagStore = structuredClone(flags);
  const actor = {
    id,
    uuid: `Actor.${id}`,
    name,
    type,
    isOwner,
    system: structuredClone({
      race: "human",
      alignment: "loyalist",
      sainthood: 0,
      hasTrueFaith: true,
      corruption: { value: 0 },
      fate: { value: 3, max: 3 },
      faithPoints: { value: 3, max: 3 },
      wounds: { value: 10, max: 14, critical: 0, firstAidUsed: false },
      conditions: {},
      meleeStance: "standard",
      size: 0,
      characteristics: {
        ws:  { base: 45, total: 45, bonus: 4 },
        bs:  { base: 45, total: 45, bonus: 4 },
        s:   { base: 40, total: 40, bonus: 4 },
        t:   { base: 40, total: 40, bonus: 4 },
        ag:  { base: 40, total: 40, bonus: 4 },
        int: { base: 50, total: 50, bonus: 5 },
        per: { base: 45, total: 45, bonus: 4 },
        wp:  { base: 50, total: 50, bonus: 5 },
        fel: { base: 40, total: 40, bonus: 4 },
        inf: { base: 40, total: 40, bonus: 4 }
      },
      skills: {
        parry:      { rank: "trained", total: 55, miscBonus: 0 },
        dodge:      { rank: "knows",   total: 40, miscBonus: 0 },
        acrobatics: { rank: "untrained", total: 20, miscBonus: 0 },
        medicae:    { rank: "veteran", total: 70, miscBonus: 0 },
        deceive:    { rank: "trained", total: 50, miscBonus: 0 }
      },
      psyker: { rating: 6, sustain: 0, currentRating: 6, class: "bound" },
      ...system
    }),
    flags: flagStore,
    items: makeItems(items),
    getFlag(ns, key) {
      return flagStore?.[ns]?.[key];
    },
    async setFlag(ns, key, val) {
      flagStore[ns] ??= {};
      flagStore[ns][key] = val;
    },
    async update(patch) {
      for (const [dotPath, val] of Object.entries(patch || {})) {
        const parts = dotPath.split(".");
        let cur = actor;
        for (let i = 0; i < parts.length - 1; i++) {
          const p = parts[i];
          if (!cur[p] || typeof cur[p] !== "object") cur[p] = {};
          cur = cur[p];
        }
        cur[parts[parts.length - 1]] = val;
      }
      return actor;
    }
  };
  return actor;
}

const talent = (name, extra = {}) => ({
  id: `tal-${Math.random().toString(36).slice(2, 8)}`,
  type: "talent",
  name,
  system: { specialization: "", ...extra }
});

const weapon = (id, name, sys = {}) => ({
  id,
  type: "weapon",
  name,
  system: {
    equipped: true,
    weaponClass: "melee",
    weaponType: "lowtech",
    balance: 0,
    quality: "common",
    weaponProps: [],
    special: "",
    ...sys
  }
});

// ── 1. TALENT_MECH_WAVE3: структура, ноль коллизий, чистый L1, расчёты ────────

test("TALENT_MECH_WAVE3: >= 60 талантов, валидная схема, 0 коллизий с TALENT_MECH и строго L1", () => {
  const keys = Object.keys(TALENT_MECH_WAVE3);
  assert.ok(keys.length >= 60, `Expected >= 60 Wave 3 talents, got ${keys.length}`);

  const ALLOWED_KEYS = new Set(["test", "hit", "roll", "toggle", "aim", "range", "reroll", "combatReroll", "psy", "fatigue", "onAdd", "dmgIn"]);
  const existingKeys = new Set(Object.keys(TALENT_MECH).map(k => k.toLowerCase()));

  const richActor = makeActor({ system: { corruption: { value: 50 } } });
  const emptyActor = {};
  const sampleWeapons = [
    weapon("w1", "Лазган", { weaponClass: "basic", weaponType: "laser" }),
    weapon("w2", "Огнемёт", { weaponClass: "basic", weaponType: "flame" }),
    weapon("w3", "Мельтаган", { weaponClass: "basic", weaponType: "melta" }),
    weapon("w4", "Гальваническая винтовка", { weaponClass: "basic", weaponType: "galvanic" }),
    weapon("w5", "Дробовик", { weaponClass: "basic", weaponType: "solid", weaponProps: [{ key: "scatter" }] }),
    weapon("w6", "Штык", { weaponClass: "melee", weaponType: "lowtech", special: "Штык" }),
    weapon("w7", "Лом", { weaponClass: "melee", improvised: true })
  ];

  for (const k of keys) {
    assert.strictEqual(TALENT_MECH[k], TALENT_MECH_WAVE3[k], `Wave 3 talent "${k}" should be merged intact into TALENT_MECH`);
    const entry = TALENT_MECH_WAVE3[k];
    assert.ok(entry && typeof entry === "object", `Invalid entry for ${k}`);
    const eKeys = Object.keys(entry);
    assert.ok(eKeys.length > 0, `Empty entry for ${k}`);
    for (const ek of eKeys) {
      assert.ok(ALLOWED_KEYS.has(ek), `Unsupported schema key "${ek}" in talent "${k}"`);
    }
    for (const t of (entry.test || [])) {
      if (typeof t.mod === "function") {
        assert.equal(typeof t.mod(richActor, {}), "number");
        assert.equal(typeof t.mod(emptyActor, {}), "number");
      }
      if (typeof t.when === "function") {
        assert.equal(typeof t.when(richActor, {}), "string");
        assert.equal(typeof t.when(emptyActor, {}), "string");
      }
    }
    for (const h of (entry.hit || [])) {
      if (typeof h.mod === "function") assert.equal(typeof h.mod(richActor, {}), "number");
      if (typeof h.when === "function") assert.equal(typeof h.when(richActor, {}), "string");
    }
    if (typeof entry.roll === "function") {
      for (const w of sampleWeapons) {
        entry.roll({ actor: richActor, weapon: w, isMelee: w.system.weaponClass === "melee", rofMode: "full", aimTarget: "head", shortRange: true, pointBlank: false, props: w.system.weaponProps });
      }
      entry.roll({ actor: emptyActor, weapon: null, isMelee: false, props: [] });
    }
    if (entry.toggle) {
      assert.equal(typeof entry.toggle.label, "string");
      assert.equal(typeof entry.toggle.fx, "function");
      const out = entry.toggle.fx(richActor, { weapon: sampleWeapons[0], rofMode: "semi", deg: 3, aimTarget: "head" });
      assert.ok(out && typeof out === "object");
      entry.toggle.fx(emptyActor, {});
    }
  }

  // Архитектурный L1-контроль: talent-mech-wave3.mjs не должен импортировать верхние слои.
  const src = fs.readFileSync(path.join(root, "module/constants/talent-mech-wave3.mjs"), "utf8");
  assert.ok(!/from\s+["'][^"']*(combat|automation|sheets|apps|helpers|loyalists|nightlords|hooks|seed)/i.test(src),
    "talent-mech-wave3.mjs must remain pure L1 constants");
  assert.ok(!/\\b[а-яё]|[а-яё]\\b|\\w[а-яё]/i.test(src), "No Cyrillic \\b or \\w regexes");
});

test("TALENT_MECH_WAVE3: точные формулы Tank Hunter, Sure Shot, Lasgun Volley, Wallop, Taste the Soul, Purge the Witch", () => {
  const actor = makeActor({
    system: {
      corruption: { value: 40 },
      characteristics: {
        int: { total: 55, bonus: 5 },
        per: { total: 45, bonus: 4 },
        bs:  { total: 40, bonus: 4 },
        t:   { total: 40, bonus: 4 }
      }
    }
  });

  const th = TALENT_MECH_WAVE3["Tank Hunter"].toggle.fx(actor, {});
  assert.equal(th.pen, 10, "Tank Hunter gives +2×I.b Pen");

  const ss = TALENT_MECH_WAVE3["Sure Shot"].toggle.fx(actor, { deg: 3 });
  assert.equal(ss.targetEvadeMod, -30, "Sure Shot gives -10×DoS to target Evade");

  const las = weapon("w-las", "Лазган", { weaponClass: "basic", weaponType: "laser" });
  const lvBurst = TALENT_MECH_WAVE3["Lasgun Volley"].toggle.fx(actor, { weapon: las, rofMode: "semi" });
  assert.equal(lvBurst.extraHits, 1);
  const lvSingle = TALENT_MECH_WAVE3["Lasgun Volley"].toggle.fx(actor, { weapon: las, rofMode: "single" });
  assert.equal(lvSingle.dmg, 1);

  const wallopHead = TALENT_MECH_WAVE3["Wallop"].roll({ actor, isMelee: false, props: [{ key: "scatter" }], aimTarget: "head", shortRange: true });
  const wallopArm  = TALENT_MECH_WAVE3["Wallop"].roll({ actor, isMelee: false, props: [{ key: "scatter" }], aimTarget: "leftArm", pointBlank: true });
  assert.equal(wallopHead.props[0].rating, 0);
  assert.equal(wallopArm.props[0].rating, -2);

  const tasteMod = TALENT_MECH_WAVE3["Taste the Soul"].test[0].mod(actor);
  assert.equal(tasteMod, 23, "Taste the Soul gives ceil(45 / 2) = +23");

  const flamer = weapon("w-fl", "Огнемёт", { weaponClass: "basic", weaponType: "flame" });
  const ptw = TALENT_MECH_WAVE3["Purge the Witch"].roll({ actor, isMelee: false, weapon: flamer });
  assert.equal(ptw.purgeTheWitch, true);

  assert.equal(TALENT_MECH_WAVE3["Eye of the Gods"].dmgIn.eyeOfTheGods, true);
  assert.equal(TALENT_MECH_WAVE3["Eye of the Gods"].dmgIn.maxWoundsLostPerRound, 10);
  assert.equal(TALENT_MECH_WAVE3["Hellish Resilience"].dmgIn.hellishResilienceSoak(actor), 4);
});

// ── 2. resolveWave3TalentDerived ──────────────────────────────────────────────

test("resolveWave3TalentDerived: Cybernetic Rebirth (Machine 2), Cyber-Mantle Calibration (+1 до I.b), Eye of the Gods, ATSKNF, Hero's Sleep", () => {
  const actor = makeActor({
    system: {
      corruption: { value: 60 },
      characteristics: {
        int: { total: 30, bonus: 3 },
        t:   { total: 50, bonus: 5 }
      }
    },
    items: [
      talent("Cybernetic Rebirth / Кибернетическое Перерождение"),
      talent("Cyber-Mantle Calibration / Калибровка Кибер-Мантии"),
      talent("Cyber-Mantle Calibration / Калибровка Кибер-Мантии"),
      talent("Cyber-Mantle Calibration / Калибровка Кибер-Мантии"),
      talent("Cyber-Mantle Calibration / Калибровка Кибер-Мантии"), // 4-е взятие обрезается капом I.b = 3
      talent("Eye of the Gods / Взор Богов"),
      talent("And They Shall Know No Fear / И Не Ведают Они Страха"),
      talent("Hero's Sleep / Сон Героя"),
      talent("Let It Flow / Пусть Льётся"),
      talent("Hellish Resilience / Адская Живучесть")
    ]
  });

  const d = resolveWave3TalentDerived(actor);
  assert.equal(d.machine, 2);
  assert.equal(d.mechadendriteLimitBonus, 3, "Capped at I.b = 3");
  assert.equal(d.maxWoundsLostPerRound, 10);
  assert.equal(d.eyeOfTheGods, true);
  assert.equal(d.atsknf, true);
  assert.equal(d.herosSleep, true);
  assert.equal(d.susanThreshold, -15, "-(10 + T.b 5) = -15");
  assert.equal(d.letItFlow, true);
  assert.equal(d.hellishResilience, true);
  assert.equal(d.hellishResilienceSoak, 6);
});

// ── 3. healing.mjs: таланты Медика и Геносемени ──────────────────────────────

test("healing.mjs: Radical Treatment (-10/-20/-30 -> +1/+2/+3), Councilium (до 4 асс., +2/асс.), Fast Stitches, But a Scratch, Restitching", () => {
  const medic = makeActor({
    name: "Апотекарий",
    items: [
      talent("Radical Treatment / Радикальное Лечение"),
      talent("Councilium / Консилиум"),
      talent("Fast Stitches / Быстрые Стежки"),
      talent("Restitching / Перешивание"),
      talent("But a Scratch / Просто Царапина"),
      { id: "g1", type: "gear", name: "Нартеций / Narthecium", system: {} }
    ]
  });
  const patient = makeActor({
    id: "p1",
    name: "Десантник",
    system: {
      race: "astartes",
      wounds: { value: 11, max: 14, critical: 0, firstAidUsed: true }
    },
    items: [talent("Let It Flow / Пусть Льётся")]
  });

  const mt = detectMedicTalents(medic);
  assert.equal(mt.radicalTreatment, true);
  assert.equal(mt.councilium, true);
  assert.equal(mt.fastStitches, true);
  assert.equal(mt.restitching, true);
  assert.equal(mt.butAScratch, true);

  // Radical Treatment tier 3 + 4 assistants via Councilium + Fast Stitches + Restitching
  const plan = computeHealingTalentPlan(medic, patient, {
    mode: "firstAid",
    radicalTier: 3,
    assistants: 5, // должно ограничиться до 4
    fastStitches: true,
    restitching: true
  });
  assert.equal(plan.radicalTier, 3);
  assert.equal(plan.radicalMod, -30);
  assert.equal(plan.radicalHealBonus, 3);
  assert.equal(plan.maxAssistants, 4);
  assert.equal(plan.assistants, 4);
  assert.equal(plan.assistantTestMod, 40);
  assert.equal(plan.assistantHealBonus, 8, "Councilium: +2 wounds × 4 assistants = +8");
  assert.equal(plan.totalHealBonus, 11, "3 (Radical) + 8 (Councilium)");
  assert.equal(plan.totalTestMod, 10, "-30 (Radical) + 40 (4 assistants)");
  assert.equal(plan.effectiveIb, 3, "Fast Stitches: ceil(5 / 2) = 3");
  assert.match(plan.fastStitchesAction, /Полудействие/, "Narthecium on Astartes reduces Fast Stitches to Half Action");
  assert.equal(plan.allowRestitching, true);
  assert.equal(plan.autoSuccess, false, "When Radical Treatment penalty is chosen, roll is still required");
  assert.equal(plan.patientTalents.letItFlow, true);

  // But a Scratch: при обычной Первой Помощи легко раненному — автоуспех!
  const planScratch = computeHealingTalentPlan(medic, patient, { mode: "firstAid", radicalTier: 0 });
  assert.equal(planScratch.autoSuccess, true);

  // Councilium также даёт +2/ассистент на не-FirstAid лечение (Постельный режим)
  const planBed = computeHealingTalentPlan(medic, patient, { mode: "bedRest", assistants: 3 });
  assert.equal(planBed.assistantHealBonus, 6);
  assert.equal(planBed.assistantTestMod, 0);
});

test("healing.mjs _applyHealing: But a Scratch лечит без броска, Reanimate тратит 1 ОБ (1/сцену) и поднимает до 0 Ран", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevConfig = globalThis.CONFIG;
  const prevUi = globalThis.ui;
  const prevCanvas = globalThis.canvas;
  const prevGame = globalThis.game;
  const createdMsgs = [];
  globalThis.ChatMessage = {
    getSpeaker: ({ actor }) => ({ alias: actor.name }),
    create: async (data) => { createdMsgs.push(data); return data; }
  };
  globalThis.CONFIG = { sounds: { dice: "dice.wav" } };
  globalThis.ui = { notifications: { warn: () => {}, info: () => {} } };
  globalThis.canvas = { scene: { id: "scene-med-1" } };
  globalThis.game = { settings: { get: () => "publicroll" } };

  try {
    const medic = makeActor({
      name: "Медик",
      system: { corruption: { value: 30 }, fate: { value: 2, max: 3 } },
      items: [
        talent("But a Scratch / Просто Царапина"),
        talent("Reanimate / Реанимировать")
      ]
    });
    const lightPatient = makeActor({
      id: "p-light",
      name: "Боец",
      system: { wounds: { value: 10, max: 14, critical: 0, firstAidUsed: false } }
    });

    const sheet = Object.assign(Object.create(HealingMixin.prototype), { actor: medic });
    await sheet._applyHealing(lightPatient, { mode: "firstAid" });
    assert.equal(lightPatient.system.wounds.value, 14, "But a Scratch heals light wounds automatically without rolling");
    assert.equal(lightPatient.system.wounds.firstAidUsed, true);
    assert.equal(createdMsgs[0].rolls.length, 0, "No dice roll needed for But a Scratch auto-success");

    // Reanimate: поднимает труп с -6 Ран до 0 Ран за 1 ОБ (1/сцену)
    const deadPatient = makeActor({
      id: "p-dead",
      name: "Павший",
      system: { wounds: { value: -6, max: 14, critical: 6 } }
    });
    const r1 = await sheet._applyHealing(deadPatient, { mode: "reanimate" });
    assert.equal(r1.ok, true);
    assert.equal(deadPatient.system.wounds.value, 0);
    assert.equal(deadPatient.system.wounds.critical, 0);
    assert.equal(medic.system.fate.value, 1);

    // Повторная попытка в той же сцене блокируется
    const r2 = await sheet._applyHealing(deadPatient, { mode: "reanimate" });
    assert.equal(r2.ok, false);
    assert.equal(r2.reason, "alreadyUsed");
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.CONFIG = prevConfig;
    globalThis.ui = prevUi;
    globalThis.canvas = prevCanvas;
    globalThis.game = prevGame;
  }
});

// ── 4. saint.mjs: Act of Faith (1/сессию I–II Круг + лимит 1 бесплатное/сцену) ─

test("saint.mjs miracleHook: Act of Faith даёт 1 бесплатное Чудо I–II Круга за сессию с соблюдением лимита 1/сцену", async () => {
  const prevCanvas = globalThis.canvas;
  try {
    globalThis.canvas = { scene: { id: "scene-A" } };
    const sister = makeActor({
      id: "sis-1",
      name: "Сестра Вероника",
      system: { sainthood: 0, corruption: { value: 5 } },
      items: [talent("Act of Faith / Акт Веры")]
    });
    assert.equal(hasActOfFaithTalent(sister), true);

    const miracleC1 = { id: "m1", name: "Light Of The Emperor / Свет Императора", system: { tier: 1 } };
    const miracleC2 = { id: "m2", name: "Divine Guidance / Божественное Направление", system: { tier: 2 } };
    const miracleC3 = { id: "m3", name: "Shield Of Faith / Щит Веры", system: { tier: 3 } };

    // Чудо III Круга (даже если tier=2) определяется по FAITH_MIRACLE_SPECS как III Круг и не покрывается Актом Веры
    const resC3 = miracleHook(sister, miracleC3);
    assert.equal(resC3.free, false);

    // Чудо I Круга — срабатывает Act of Faith (возвращает flagUpdates, с commit:true также записывает на актора)!
    const resC1 = miracleHook(sister, miracleC1, { commit: true });
    assert.equal(resC1.free, true);
    assert.equal(resC1.freeSource, "actOfFaith");
    assert.ok(resC1.notes.some(n => /Акт Веры/.test(n)));
    assert.equal(resC1.flagUpdates?.["flags.warhammer-dbc.actOfFaithUsed"], true);
    // Ждём завершения очереди actor.update
    await new Promise(r => setTimeout(r, 10));
    assert.equal(sister.getFlag("warhammer-dbc", "actOfFaithUsed"), true);
    assert.equal(sister.getFlag("warhammer-dbc", "freeMiracleScene"), "scene-A");

    // В другой сцене в той же сессии повторно НЕ срабатывает (1/сессию)
    globalThis.canvas = { scene: { id: "scene-B" } };
    const resSecond = miracleHook(sister, miracleC2, { commit: true });
    assert.equal(resSecond.free, false);

    // После сброса сессии — но если в сцене уже было бесплатное Чудо — лимит 1/сцену блокирует Акт Веры!
    await resetActOfFaith(sister);
    assert.equal(sister.getFlag("warhammer-dbc", "actOfFaithUsed"), false);
    await sister.setFlag("warhammer-dbc", "freeMiracleScene", "scene-B");
    const resSceneCap = miracleHook(sister, miracleC2, { commit: true });
    assert.equal(resSceneCap.free, false, "Respects max 1 free Miracle per scene cap");
    assert.equal(sister.getFlag("warhammer-dbc", "actOfFaithUsed"), false, "Does not consume Act of Faith when blocked by scene cap");

    // В новой сцене C после сброса — снова срабатывает на Чудо II Круга!
    globalThis.canvas = { scene: { id: "scene-C" } };
    const resC = miracleHook(sister, miracleC2, { commit: true });
    assert.equal(resC.free, true);
    assert.equal(resC.freeSource, "actOfFaith");
    await new Promise(r => setTimeout(r, 10));

    // Живой Святой с обоими источниками: сначала тратит Чудотворца, не расходуя Акт Веры, и в той же сцене второе бесплатное заблокировано!
    globalThis.canvas = { scene: { id: "scene-D" } };
    const saintActor = makeActor({
      id: "saint-1",
      name: "Живой Святой",
      system: { sainthood: 3, corruption: { value: 0 } },
      items: [talent("Act of Faith / Акт Веры")]
    });
    const rSaint1 = miracleHook(saintActor, miracleC1, { commit: true });
    assert.equal(rSaint1.free, true);
    assert.equal(rSaint1.freeSource, "miracleWorker");
    await new Promise(r => setTimeout(r, 10));
    assert.ok(!saintActor.getFlag("warhammer-dbc", "actOfFaithUsed"), "Living Saint did not consume Act of Faith when Чудотворец fired");
    const rSaint2 = miracleHook(saintActor, miracleC2, { commit: true });
    assert.equal(rSaint2.free, false, "Same scene: 1 free Miracle/scene cap blocks Act of Faith after Чудотворец");
  } finally {
    globalThis.canvas = prevCanvas;
  }
});

// ── 5. psy-rules.mjs: Unburdened, Wound In Reality, Psychic Resurgence, Precision, Warp Whisper, Signature Powers ─

test("psy-rules.mjs: Unburdened и Psychic Resurgence обнуляют штраф поддержания; Unburdened не работает если сама сила уже поддерживается", () => {
  const smite = { id: "p-smite", type: "psychicPower", name: "Smite / Кара", system: { isSustained: false, discipline: "telekinesis" } };
  const smiteSustained = { id: "p-smite", type: "psychicPower", name: "Smite / Кара", system: { isSustained: true, discipline: "telekinesis" } };
  const other = { id: "p-other", type: "psychicPower", name: "Telekinetic Dome / Купол", system: { isSustained: false, discipline: "telekinesis" } };

  const psyker = makeActor({
    system: { psyker: { rating: 5, sustain: 5, currentRating: 0, class: "bound" } },
    items: [
      talent("Unburdened / Необременённый (Smite)", { specialization: "Smite" }),
      talent("Psychic Resurgence / Психическое Возрождение")
    ]
  });

  // Без Unburdened для другой силы: тPR = 0 → заблокировано
  const chkOther = checkPsySustainAllowance(psyker, other);
  assert.equal(chkOther.allowed, false);
  assert.equal(chkOther.currentRating, 0);

  // Для выбранной силы Smite: Unburdened снимает штраф поддержания → тPR = 5!
  const chkSmite = checkPsySustainAllowance(psyker, smite);
  assert.equal(chkSmite.allowed, true);
  assert.equal(chkSmite.effectiveSustain, 0);
  assert.equal(chkSmite.currentRating, 5);
  assert.equal(chkSmite.sustainInfo.unburdenedApplied, true);

  // Если Smite уже сама поддерживается — Unburdened не действует
  const chkSmiteSust = checkPsySustainAllowance(psyker, smiteSustained);
  assert.equal(chkSmiteSust.allowed, false);
  assert.equal(chkSmiteSust.sustainInfo.unburdenedApplied, false);

  // Psychic Resurgence (активированный опцией/флагом) снимает штраф для любой силы
  const chkResurg = checkPsySustainAllowance(psyker, other, { psychicResurgence: true });
  assert.equal(chkResurg.allowed, true);
  assert.equal(chkResurg.currentRating, 5);
  assert.equal(chkResurg.sustainInfo.resurgenceApplied, true);
});

test("psy-rules.mjs: Wound In Reality (≥3 PR → до Cor.b беспл. сил + аура), Psychic Precision (−2/−4 эPR), Warp Whisper, Signature Powers", () => {
  const sustained = Array.from({ length: 6 }, (_, idx) => ({
    id: `sp-${idx}`,
    type: "psychicPower",
    name: `Power ${idx + 1}`,
    system: { isSustained: true, sustainCost: 1 }
  }));
  const bolt = { id: "p-bolt", type: "psychicPower", name: "Psychic Bolt / Психический Болт", system: { discipline: "telekinesis", testChar: "wp" } };

  const sorcerer = makeActor({
    system: {
      corruption: { value: 50 }, // Cor.b = 5
      characteristics: { int: { total: 40, bonus: 4 }, wp: { total: 60, bonus: 6 } },
      psyker: { rating: 8, sustain: 6, currentRating: 2, class: "unbound" }
    },
    items: [
      ...sustained,
      talent("Wound In Reality / Рана в Реальности"),
      talent("Psychic Precision / Психическая Точность"),
      talent("Warp Whisper / Варповый Шёпот"),
      talent("Signature Powers / Ключевые Силы (Psychic Bolt)", { specialization: "Psychic Bolt" })
    ]
  });

  const det = detectPsyWave3Talents(sorcerer);
  assert.equal(det.woundInReality, true);
  assert.equal(det.psychicPrecision, true);
  assert.equal(det.warpWhisper, true);
  assert.equal(det.signaturePowers, true);

  // Wound In Reality: 6 поддерживаемых по 1 PR → 3 оплачены + 3 бесплатны (лимит Cor.b = 5)
  const sust = computeEffectiveSustainPenalty(sorcerer, bolt);
  assert.equal(sust.effectiveSustain, 3);
  assert.equal(sust.currentRating, 5);
  assert.equal(sust.woundInReality.active, true);
  assert.equal(sust.woundInReality.freePowersCount, 3);
  assert.equal(sust.woundInReality.auraRadius, 10);
  assert.equal(sust.woundInReality.psyniscienceMod, -15);
  assert.equal(sust.woundInReality.phenomenaMod, 30);
  assert.equal(sust.woundInReality.warpInstabilityMod, 30);
  assert.equal(sust.woundInReality.veilBonus, 1);

  // Psychic Precision: -2 эPR для головы, -4 эPR для глаза; при нехватке эPR неактивно
  const precHead = computePsychicPrecision(sorcerer, 6, "head");
  assert.equal(precHead.active, true);
  assert.equal(precHead.cost, 2);
  assert.equal(precHead.adjustedEPR, 4);
  const precEye = computePsychicPrecision(sorcerer, 6, "eye");
  assert.equal(precEye.active, true);
  assert.equal(precEye.cost, 4);
  assert.equal(precEye.adjustedEPR, 2);
  const precLow = computePsychicPrecision(sorcerer, 4, "eye");
  assert.equal(precLow.active, false);
  assert.equal(precLow.adjustedEPR, 4);

  // Warp Whisper: -2 эPR → -20 к засеканию; в Safe режиме — переброс засекания
  const ww = computeWarpWhisper(sorcerer, 6, 2, "safe");
  assert.equal(ww.spentPR, 2);
  assert.equal(ww.adjustedEPR, 4);
  assert.equal(ww.detectMod, -20);
  assert.equal(ww.forceRerollDetect, true);

  // Signature Powers
  const sig = checkSignaturePower(sorcerer, bolt);
  assert.equal(sig.isSignature, true);
  assert.equal(sig.maxSlots, 4);

  // Интеграция в computePsyManifestPlan
  const plan = computePsyManifestPlan(sorcerer, bolt, {
    mPR: 6,
    mode: "normal",
    precisionTarget: "head",
    warpWhisperX: 1
  });
  assert.equal(plan.ePR, 3, "6 mPR − 2 (Psychic Precision head) − 1 (Warp Whisper) = 3 ePR");
  assert.ok(plan.phenMod >= 30, "Wound In Reality adds +30 to phenMod");
  assert.equal(plan.signaturePower.isSignature, true);
});

// ── 6. combat/defense.mjs: Crossblock, Maine-Gauche, Riposte, Deflect Shot, Blade Shield ─

test("defense.mjs: Crossblock суммирует бонусы обоих оружий + 1 Размер; Maine-Gauche +10/+20; Riposte выводит callout в чат", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevRoll = globalThis.Roll;
  const prevConfig = globalThis.CONFIG;
  const prevUi = globalThis.ui;
  const prevGame = globalThis.game;
  const msgs = [];

  globalThis.ChatMessage = {
    getSpeaker: ({ actor }) => ({ alias: actor.name }),
    create: async (data) => { msgs.push(data); return data; }
  };
  globalThis.CONFIG = { sounds: { dice: "dice.wav" } };
  globalThis.ui = { notifications: { warn: () => {}, info: () => {} } };
  globalThis.game = { settings: { get: () => "publicroll" } };

  // Детерминированный Roll с задаваемым значением
  let nextRollVal = 20;
  globalThis.Roll = class MockRoll {
    constructor(formula) { this.formula = formula; this.total = nextRollVal; }
    async evaluate() { this.total = nextRollVal; return this; }
  };

  try {
    const swordMain = weapon("w-main", "Силовой Меч", { balance: 1, quality: "best", weaponProps: [{ key: "duelingWeapon" }] });
    const swordOff  = weapon("w-off",  "Дуэльный Клинок", { balance: 1, quality: "good", weaponProps: [{ key: "defensive" }] });
    const knifeOff  = weapon("w-kn",   "Нож Мэн-Гош", { balance: 0, quality: "common", special: "Нож" });
    const knifeBest = weapon("w-knb",  "Лучший Кинжал", { balance: 1, quality: "best", special: "Нож" });

    // Crossblock: суммирует бонусы второго оружия (баланс +10, качество Good +5, Защитное +15 = +30) и даёт +1 Размер
    const cbActor = makeActor({
      name: "Дуэлянт",
      items: [swordMain, swordOff, talent("Crossblock / Крестовой Блок"), talent("Riposte / Рипост")]
    });
    const dual = computeDualParryBonuses(cbActor, swordMain, swordOff);
    assert.equal(dual.crossblockActive, true);
    assert.equal(dual.crossblockSizeBonus, 1);
    assert.equal(dual.crossblockBonus, 30, "Second sword: +10 (Bl+1) + 5 (Good) + 15 (Defensive) = +30");

    // С Crossblock: можно парировать врага на +3 Размера имея только Parry +10? Нет, +2 Размера при Parry +10!
    // Проверяем: attackerSize = 2 при defSize = 0 и Parry +10: без Crossblock нужен Parry +20, с Crossblock sizeDiff = 1 → проходит!
    nextRollVal = 25;
    const cbRes = await _performParry(cbActor, 0, 1, 1, { attackerSize: 2 });
    assert.equal(cbRes.ok, true);
    assert.equal(cbRes.crossblockActive, true);
    assert.equal(cbRes.crossblockBonus, 30);
    assert.equal(cbRes.riposteAvailable, false, "Crossblock blocks Riposte when parrying with both weapons");
    assert.ok(msgs.at(-1).content.includes("Крестовой Блок"));

    // Riposte БЕЗ Crossblock (или при useCrossblock: false): при успешном Парировании — точный callout!
    const ripRes = await _performParry(cbActor, 0, 1, 1, { useCrossblock: false });
    assert.equal(ripRes.ok, true);
    assert.equal(ripRes.riposteAvailable, true);
    assert.equal(ripRes.riposteWeapon, "Дуэльный Клинок");
    assert.ok(msgs.at(-1).content.includes("⚔️ Рипост: доступна немедленная контратака вторым оружием!"));

    // При провале Парирования Riposte НЕ появляется
    nextRollVal = 99;
    const failRes = await _performParry(cbActor, 0, 1, 1, { useCrossblock: false });
    assert.equal(failRes.riposteAvailable, false);
    assert.ok(!msgs.at(-1).content.includes("⚔️ Рипост"));

    // Maine-Gauche: +10 с обычным ножом, +20 с лучшим/сбалансированным ножом
    const mgActor1 = makeActor({ items: [swordMain, knifeOff, talent("Maine-Gauche / Мэн-Гош")] });
    const mg1 = computeDualParryBonuses(mgActor1, swordMain, knifeOff);
    assert.equal(mg1.maineGaucheActive, true);
    assert.equal(mg1.maineGaucheBonus, 10);

    const mgActor2 = makeActor({ items: [swordMain, knifeBest, talent("Maine-Gauche / Мэн-Гош")] });
    const mg2 = computeDualParryBonuses(mgActor2, swordMain, knifeBest);
    assert.equal(mg2.maineGaucheActive, true);
    assert.equal(mg2.maineGaucheBonus, 20);

    // Deflect Shot & Blade Shield
    const bsActor = makeActor({
      items: [swordMain, talent("Deflect Shot / Отбить Выстрел"), talent("Blade Shield / Щит Клинков")]
    });
    const pt = detectParryTalents(bsActor);
    assert.equal(pt.deflectShot, true);
    assert.equal(pt.bladeShield, true);

    // Blade Shield: против стрелковой атаки с 3 попаданиями блокирует макс. 1 попадание и при Pen 6+ считает Power Field
    nextRollVal = 10;
    const bsRes = await _performParry(bsActor, 0, 3, 1, { rangedAttack: true, attackerPen: 8 });
    assert.equal(bsRes.ok, true);
    assert.equal(bsRes.bladeShieldUsed, true);
    assert.equal(bsRes.evaded, 1, "Blade Shield caps blocked hits at 1 regardless of DoS");
    assert.ok(msgs.at(-1).content.includes("Щит Клинков"));
    assert.ok(msgs.at(-1).content.includes("Pen 8 ≥ 6 как Power Field"));

    // Deflect Shot: против гранаты с 5+ СУ выводит подсказку отбить обратно
    nextRollVal = 5;
    const dsRes = await _performParry(bsActor, 0, 1, 1, { subsonicAttack: true, thrownGrenade: true });
    assert.equal(dsRes.ok, true);
    assert.equal(dsRes.deflectShotUsed, true);
    assert.ok(msgs.at(-1).content.includes("гранату можно отбить обратно"));
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.Roll = prevRoll;
    globalThis.CONFIG = prevConfig;
    globalThis.ui = prevUi;
    globalThis.game = prevGame;
  }
});
