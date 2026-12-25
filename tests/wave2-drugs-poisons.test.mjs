// tests/wave2-drugs-poisons.test.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Wave 2B: Автоматизация Химии, всех 40+ Ядов, Алхимии и Интоксикации Друкхари.
// ════════════════════════════════════════════════════════════════════════════

import test from "node:test";
import assert from "node:assert/strict";

import { CHEMISTRY_LIBRARY } from "../module/constants/chemistry-library.mjs";
import { DRUKHARI_CHEMISTRY } from "../module/constants/drukhari-bio.mjs";
import { DEATH_CULT_POISONS } from "../module/constants/death-cult.mjs";
import { intoxEffects, metabolismLevel } from "../module/constants/intoxication.mjs";
import {
  POISON_SPECS,
  checkPoisonVectorBlocked,
  downgradeDiceForCountertox,
  extractDurationFormula,
  resolveDrugToxicity,
  resolvePoisonProfile
} from "../module/constants/poison-alchemy-rules.mjs";
import {
  applyDrukhariIntoxicationOnUse,
  applyPoisonToActor,
  buildDeactivateDrugPatch,
  burnPainForToxicity,
  decayActorToxicityDay,
  getActorToxicity,
  tickActorDrugsEndOfTurn,
  triggerDrugAfterEffect
} from "../module/helpers/drug-runtime.mjs";
import { endOfTurn } from "../module/combat/turn-effects.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { applyDrugsContext, applyBodyEffectsContext } from "../module/sheets/helpers/drugs-body.mjs";
import { DrugMixin } from "../module/sheets/character/drugs.mjs";

// ── Фабрика мок-актора с поддержкой dot-path update() ───────────────────────

function setByPath(obj, path, value) {
  const parts = String(path).split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    if (!cur[k] || typeof cur[k] !== "object") cur[k] = {};
    cur = cur[k];
  }
  cur[parts[parts.length - 1]] = value;
}

function makeMockItem(raw, id = "item-1") {
  const item = {
    id,
    _id: id,
    name: raw.name,
    type: raw.type || "drug",
    img: raw.img || "icons/svg/item-bag.svg",
    flags: structuredClone(raw.flags || {}),
    system: structuredClone(raw.system || {}),
    getFlag(scope, key) { return this.flags?.[scope]?.[key]; },
    toObject() { return structuredClone({ _id: this.id, name: this.name, type: this.type, img: this.img, system: this.system, flags: this.flags }); },
    async update(patch) {
      for (const [k, v] of Object.entries(patch || {})) setByPath(this, k, v);
      return this;
    }
  };
  return item;
}

function makeMockActor({
  id = "actor-1",
  name = "Кабалит",
  race = "drukhari",
  tBase = 40,
  wpBase = 40,
  wounds = { value: 12, max: 12, critical: 0 },
  fate = { value: 20, max: 30 },
  fatigue = { value: 0, max: 8 },
  toxicity = 0,
  conditions = {},
  absorption = {},
  charDamage = {},
  items = [],
  physio = null
} = {}) {
  const chars = {};
  for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]) {
    const base = k === "t" ? tBase : (k === "wp" ? wpBase : 40);
    chars[k] = { base, advance: 0, improvement: "none", supernatural: 0, total: base, bonus: Math.floor(base / 10) };
  }
  const itemArr = items.map((it, idx) => (typeof it.update === "function" ? it : makeMockItem(it, it.id || `it-${idx + 1}`)));
  itemArr.contents = itemArr;
  itemArr.get = (iid) => itemArr.find(x => x.id === iid || x._id === iid);

  const actor = {
    id,
    type: "character",
    name,
    isOwner: true,
    items: itemArr,
    flags: {},
    getFlag(scope, key) { return this.flags?.[scope]?.[key]; },
    system: {
      race,
      alignment: "renegade",
      painActive: race === "drukhari",
      characteristics: chars,
      wounds: { ...wounds },
      fate: { ...fate },
      fatigue: { ...fatigue },
      corruption: { value: 0, limit: 100 },
      insanity: { value: 0, limit: 100 },
      toxicity,
      conditions: { ...conditions },
      absorption: { toughnessBonus: Math.floor(tBase / 10), ...absorption },
      charDamage: { ...charDamage },
      skills: {},
      groupSkills: {},
      vitals: {},
      physio
    },
    async update(patch) {
      for (const [k, v] of Object.entries(patch || {})) setByPath(this, k, v);
      return this;
    },
    async updateEmbeddedDocuments(_type, updates) {
      for (const u of updates || []) {
        const it = this.items.get(u._id);
        if (!it) continue;
        const copy = { ...u };
        delete copy._id;
        await it.update(copy);
      }
    }
  };
  return actor;
}

// ════════════════════════════════════════════════════════════════════════════
//  1. АВТО-ТИК РАУНДОВ ПРЕПАРАТОВ И ПОСТ-ЭФФЕКТЫ В КОНЦЕ ХОДА
// ════════════════════════════════════════════════════════════════════════════

test("1. Drug round-end tick (2→1→0) triggers after-effect automatically & ends non-after-effect drugs", async () => {
  const stimmLib = CHEMISTRY_LIBRARY.find(c => /Stimm \/ Стимм/i.test(c.name));
  const gladeLib = CHEMISTRY_LIBRARY.find(c => /Glade \/ Роща/i.test(c.name));
  assert.ok(stimmLib && gladeLib);

  const stimm = makeMockItem({
    ...stimmLib,
    system: {
      ...structuredClone(stimmLib.system),
      activeEffect: { isActive: true, isAfterEffect: false, roundsRemaining: 2 }
    }
  }, "stimm-1");
  const glade = makeMockItem({
    ...gladeLib,
    system: {
      ...structuredClone(gladeLib.system),
      activeEffect: { isActive: true, isAfterEffect: false, roundsRemaining: 1 }
    }
  }, "glade-1");

  const actor = makeMockActor({ race: "human", items: [stimm, glade] });

  // Тик 1: Stimm 2→1, Glade 1→0 (без пост-эффекта → деактивирован)
  const r1 = await tickActorDrugsEndOfTurn(actor, { silentAfterEffectChat: true });
  assert.equal(stimm.system.activeEffect.isActive, true);
  assert.equal(stimm.system.activeEffect.isAfterEffect, false);
  assert.equal(stimm.system.activeEffect.roundsRemaining, 1);
  assert.equal(glade.system.activeEffect.isActive, false);
  assert.equal(glade.system.activeEffect.roundsRemaining, 0);
  assert.ok(r1.lines.some(l => l.includes("Стимм") && l.includes("1")));
  assert.ok(r1.lines.some(l => l.includes("Роща") && l.includes("завершилось")));

  // Тик 2: Stimm 1→0 → автоматически включает пост-эффект!
  const r2 = await tickActorDrugsEndOfTurn(actor, { silentAfterEffectChat: true });
  assert.equal(stimm.system.activeEffect.isActive, true);
  assert.equal(stimm.system.activeEffect.isAfterEffect, true);
  assert.equal(stimm.system.activeEffect.roundsRemaining, 0);
  assert.ok(r2.lines.some(l => l.includes("пост-эффект")));
});

test("2. endOfTurn() ticks Haemogenesis (−1 Haemorrhaging/turn), Earthblood (+5 wounds/turn), and Medusae Fruit (+1 Pain/turn)", async (t) => {
  const haemLib = CHEMISTRY_LIBRARY.find(c => /Haemogenesis/i.test(c.name));
  const earthLib = CHEMISTRY_LIBRARY.find(c => /Earthblood/i.test(c.name));
  const medusaeLib = DRUKHARI_CHEMISTRY.find(c => /Плод Медузы/i.test(c.name));
  assert.ok(haemLib && earthLib && medusaeLib);

  const haem = makeMockItem({
    ...haemLib,
    system: { ...structuredClone(haemLib.system), activeEffect: { isActive: true, isAfterEffect: false, roundsRemaining: 2 } }
  }, "haem-1");
  const earth = makeMockItem({
    ...earthLib,
    system: { ...structuredClone(earthLib.system), activeEffect: { isActive: true, isAfterEffect: false, roundsRemaining: 2 } }
  }, "earth-1");
  const medusae = makeMockItem({
    ...medusaeLib,
    system: { ...structuredClone(medusaeLib.system), activeEffect: { isActive: true, isAfterEffect: false, roundsRemaining: 2 } }
  }, "med-1");

  const actor = makeMockActor({
    race: "drukhari",
    wounds: { value: 4, max: 12, critical: 2 },
    fate: { value: 5, max: 12 },
    conditions: { bleeding: false, haemorrhaging: true, haemorrhagingLevel: 2 },
    items: [haem, earth, medusae]
  });

  const posted = [];
  const oldChat = globalThis.ChatMessage;
  const oldGame = globalThis.game;
  globalThis.game = { settings: { get: () => undefined } };
  globalThis.ChatMessage = { getSpeaker: () => ({}), create: async (msg) => { posted.push(msg); } };
  t.after(() => {
    if (oldChat === undefined) delete globalThis.ChatMessage; else globalThis.ChatMessage = oldChat;
    if (oldGame === undefined) delete globalThis.game; else globalThis.game = oldGame;
  });

  await endOfTurn(actor);

  // Earthblood: лечит 5 (сначала 2 крит → 0, затем +3 к ранам: 4 → 7)
  assert.equal(actor.system.wounds.critical, 0);
  assert.equal(actor.system.wounds.value, 7);
  // Haemogenesis: Обескровливание 2 → 1
  assert.equal(actor.system.conditions.haemorrhagingLevel, 1);
  assert.equal(actor.system.conditions.haemorrhaging, true);
  // Плод Медузы: +1 Очко Боли (5 → 6)
  assert.equal(actor.system.fate.value, 6);
  // Все счётчики уменьшились 2 → 1
  assert.equal(haem.system.activeEffect.roundsRemaining, 1);
  assert.equal(earth.system.activeEffect.roundsRemaining, 1);
  assert.equal(medusae.system.activeEffect.roundsRemaining, 1);
  assert.ok(posted.length >= 1, "endOfTurn must post turn-end card");
  assert.match(posted[0].content, /Обескровливания/);
  assert.match(posted[0].content, /регенерация/);
});

// ════════════════════════════════════════════════════════════════════════════
//  2. ВСЕ 40+ ЯДОВ, ВЕКТОРЫ, БРОНЯ/РЕСПИРАТОР И КОНТРТОКС
// ════════════════════════════════════════════════════════════════════════════

test("3. Every poison across CHEMISTRY_LIBRARY (39) + Death Cult + Drukhari + Cold Trade resolves cleanly via resolvePoisonProfile", () => {
  const poisons = CHEMISTRY_LIBRARY.filter(c => c.system?.drugCategory === "poison");
  assert.ok(poisons.length >= 39, `Expected >= 39 poisons in CHEMISTRY_LIBRARY, got ${poisons.length}`);

  for (const p of poisons) {
    const prof = resolvePoisonProfile(p);
    assert.ok(Array.isArray(prof.vectors) && prof.vectors.length > 0, `${p.name}: missing vectors`);
    assert.ok(["t", "wp", "s", "ag"].includes(prof.testChar), `${p.name}: invalid testChar ${prof.testChar}`);
    assert.ok(Number.isFinite(prof.testMod), `${p.name}: invalid testMod`);
    assert.equal(prof.damageType, "chemical", `${p.name}: damageType must be chemical`);
    assert.ok(prof.note.length > 0, `${p.name}: missing note`);
  }

  // Также проверяем яд Холодной Торговли и Death Cult
  const truthProf = resolvePoisonProfile({ name: "Дистиллят «Стеклянный Язык» / Truth Distillate", system: { drugCategory: "poison" } });
  assert.deepEqual(truthProf.vectors, ["food"]);
  assert.equal(truthProf.testMod, -10);

  for (const dcP of DEATH_CULT_POISONS) {
    const prof = resolvePoisonProfile(dcP);
    assert.deepEqual(prof.vectors, ["wound", "injection"]);
    assert.equal(prof.testMod, -10);
  }

  assert.ok(Object.keys(POISON_SPECS).length >= 80, "POISON_SPECS should index bilingual keys for all 40+ poisons");
});

test("4. Poison vector blocking: Glade immunity, respirator vs gas, full sealed armor vs contact, corrosive bypass (TP-III / Metallotoxin)", () => {
  // 4a. Активный эликсир Роща (Glade) — полный иммунитет
  const gladeActor = makeMockActor({
    items: [
      { id: "g1", type: "drug", name: "Glade / Роща", system: { activeEffect: { isActive: true, isAfterEffect: false }, specialEffects: { immuneToPoisons: true } } }
    ]
  });
  const gladeRes = checkPoisonVectorBlocked(gladeActor, ["wound"]);
  assert.equal(gladeRes.blocked, true);
  assert.match(gladeRes.reason, /Иммунитет к ядам/);

  // 4b. Респиратор блокирует чисто газовый яд, но НЕ блокирует контактный и НЕ блокирует Металлотоксин
  const respActor = makeMockActor({
    items: [
      { id: "r1", type: "implant", name: "Respirator Unit / Респиратор", flags: { "warhammer-dbc": { installed: true } }, system: {} }
    ]
  });
  assert.equal(checkPoisonVectorBlocked(respActor, ["gas"]).blocked, true);
  assert.equal(checkPoisonVectorBlocked(respActor, ["gas_eye"]).blocked, true);
  assert.equal(checkPoisonVectorBlocked(respActor, ["contact"]).blocked, false);
  assert.equal(checkPoisonVectorBlocked(respActor, ["gas"], { ignoresArmorSealed: true }).blocked, false);

  // 4c. Полная герметичная броня блокирует contact, gas и gas_contact, но НЕ wound/injection и НЕ TP-III
  const sealedActor = makeMockActor({
    items: [
      {
        id: "a1", type: "armor", name: "Силовая Броня",
        system: { equipped: true, head: 8, body: 10, leftArm: 8, rightArm: 8, leftLeg: 8, rightLeg: 8, properties: ["sealed"] }
      }
    ]
  });
  assert.equal(checkPoisonVectorBlocked(sealedActor, ["contact"]).blocked, true);
  assert.equal(checkPoisonVectorBlocked(sealedActor, ["gas_contact"]).blocked, true);
  assert.equal(checkPoisonVectorBlocked(sealedActor, ["wound"]).blocked, false);
  assert.equal(checkPoisonVectorBlocked(sealedActor, ["contact"], { ignoresArmorSealed: true }).blocked, false);
});

test("5. Countertox adds +20 to poison test, downgrades d10→d5, and halves poison duration; applyPoisonToActor applies damage/conditions/stat-damage", async () => {
  assert.equal(downgradeDiceForCountertox("1d10"), "1d5");
  assert.equal(downgradeDiceForCountertox("2d10+1"), "2d5+1");
  assert.equal(downgradeDiceForCountertox("1d100"), "1d100");

  const countertoxLib = CHEMISTRY_LIBRARY.find(c => /Countertox/i.test(c.name));
  const deadlyPoisonLib = CHEMISTRY_LIBRARY.find(c => /Deadly Poison/i.test(c.name));
  const suinsaimLib = CHEMISTRY_LIBRARY.find(c => /Suinsaim/i.test(c.name));
  const sanguineLib = DEATH_CULT_POISONS.find(c => /Sanguine Bloom/i.test(c.name));
  const thornLib = CHEMISTRY_LIBRARY.find(c => /Thorn \/ Шип/i.test(c.name));

  // Цель с активным Контртоксом получает +20 к тесту, d10→d5 и ½ длительности
  const ctoxItem = makeMockItem({
    ...countertoxLib,
    system: { ...structuredClone(countertoxLib.system), activeEffect: { isActive: true, isAfterEffect: false, roundsRemaining: 4 } }
  }, "ctox-1");
  const target = makeMockActor({
    race: "human",
    tBase: 40,
    wounds: { value: 10, max: 10, critical: 0 },
    items: [ctoxItem]
  });

  const rolledFormulas = [];
  const res = await applyPoisonToActor(target, makeMockItem(deadlyPoisonLib, "dp-1"), {
    silent: true,
    rollFn: (formula) => {
      rolledFormulas.push(formula);
      if (formula === "1d100") return 80; // провал против порога 40 - 10 + 20 = 50
      return 4; // урон 1d5 = 4
    }
  });
  assert.equal(res.blocked, false);
  assert.equal(res.resisted, false);
  assert.equal(res.threshold, 50, "T 40 - 10 (Deadly Poison) + 20 (Countertox) = 50");
  assert.equal(res.damageFormulaUsed, "1d5", "Countertox must downgrade 1d10 to 1d5");
  assert.ok(rolledFormulas.includes("1d5"));
  assert.equal(target.system.wounds.value, 6, "10 - 4 = 6 wounds");
  assert.equal(target.system.conditions.poisoned, true);

  // Проверка половинной длительности от Контртокса (Suinsaim 5 раундов → 2)
  const suinRes = await applyPoisonToActor(target, makeMockItem(suinsaimLib, "suin-1"), {
    silent: true,
    rollFn: (f) => (f === "1d100" ? 90 : Number(f) || 3)
  });
  assert.equal(suinRes.resolvedRounds, 2, "5 rounds halved by Countertox -> 2");

  // Sanguine Bloom на уже кровоточащей цели даёт +2 Обескровливания
  const bleedTarget = makeMockActor({ race: "human", tBase: 30, conditions: { bleeding: true, haemorrhagingLevel: 1 } });
  await applyPoisonToActor(bleedTarget, makeMockItem(sanguineLib, "sb-1"), {
    silent: true,
    rollFn: () => 85
  });
  assert.equal(bleedTarget.system.conditions.haemorrhaging, true);
  assert.equal(bleedTarget.system.conditions.haemorrhagingLevel, 3);

  // Thorn наносит урон в WS, BS и S
  const thornTarget = makeMockActor({ race: "human", tBase: 30 });
  await applyPoisonToActor(thornTarget, makeMockItem(thornLib, "th-1"), {
    silent: true,
    rollFn: (f) => (f === "1d100" ? 75 : 3)
  });
  assert.equal(thornTarget.system.charDamage.ws, 3);
  assert.equal(thornTarget.system.charDamage.bs, 3);
  assert.equal(thornTarget.system.charDamage.s, 3);
});

// ════════════════════════════════════════════════════════════════════════════
//  3. ВСЕ 13+ АЛХИМИЧЕСКИХ ПРЕПАРАТОВ ДРУКХАРИ (СТРУКТУРИРОВАННЫЕ ПОЛЯ)
// ════════════════════════════════════════════════════════════════════════════

test("6. All Drukhari Alchemy drugs in drukhari-bio.mjs have structured toxicity, duration, statMods/specialEffects & afterEffect", () => {
  const alchDrugs = DRUKHARI_CHEMISTRY.filter(d => d.system?.drugCategory === "narcotic");
  assert.ok(alchDrugs.length >= 19, `Expected 18 DALCH + Medusae Fruit (>= 19), got ${alchDrugs.length}`);

  for (const d of alchDrugs) {
    const s = d.system;
    assert.equal(s.drukhari, true, `${d.name}: drukhari must be true`);
    assert.equal(s.toxicity, 2, `${d.name}: toxicity must be 2`);
    assert.ok(extractDurationFormula(s.duration).length > 0, `${d.name}: duration '${s.duration}' must yield rollable formula`);
    assert.ok(s.statMods && typeof s.statMods === "object", `${d.name}: missing statMods object`);
    assert.ok(s.specialEffects && typeof s.specialEffects === "object", `${d.name}: missing specialEffects`);
    assert.equal(s.hasAfterEffect, true, `${d.name}: hasAfterEffect must be true`);
    assert.ok(s.afterEffectSpecial && typeof s.afterEffectSpecial === "object", `${d.name}: missing afterEffectSpecial`);
    assert.ok(typeof s.effect === "string" && s.effect.length > 20, `${d.name}: Russian flavor text must stay intact`);

    if (!/Плод Медузы/i.test(d.name)) {
      // Все 18 алхимических стимуляторов имеют alchemyTiers и структурированные спецэффекты или statMods
      assert.ok(s.alchemyTiers && s.alchemyTiers.base, `${d.name}: missing alchemyTiers.base`);
      assert.ok(s.afterEffectSpecial.grantsFatigue >= 1, `${d.name}: afterEffectSpecial.grantsFatigue >= 1`);
      assert.equal(s.afterEffectSpecial.painCost, s.availability * 5, `${d.name}: painCost = R×5`);
      const hasMechStat = Object.values(s.statMods).some(v => Number(v) !== 0);
      const hasMechSpecial = Object.keys(s.specialEffects).some(k => k !== "customEffect");
      assert.ok(hasMechStat || hasMechSpecial, `${d.name}: must have structured statMods or specialEffects beyond customEffect`);
    }
  }
});

// ════════════════════════════════════════════════════════════════════════════
//  4. ПОЛНЫЙ ЖИЗНЕННЫЙ ЦИКЛ ИНТОКСИКАЦИИ ДРУКХАРИ
// ════════════════════════════════════════════════════════════════════════════

test("7. Drukhari Intoxication lifecycle: accrual, +1 escalation, instant=0, afterEffectMult ×2, detoxBlocked ≥ 5, Drukhari Detox non-stunning", async () => {
  assert.equal(metabolismLevel(4), 2);
  assert.equal(metabolismLevel(5), 3);

  const serpentin = makeMockItem(DRUKHARI_CHEMISTRY.find(c => /Серпентин/i.test(c.name)), "serp-1");
  const stimm = makeMockItem(CHEMISTRY_LIBRARY.find(c => /Stimm \/ Стимм/i.test(c.name)), "stimm-1");
  const detox = makeMockItem(CHEMISTRY_LIBRARY.find(c => /^Detox \/ Детокс/i.test(c.name)), "detox-1");
  const drukhariDetox = makeMockItem(CHEMISTRY_LIBRARY.find(c => /Drukhari Detox/i.test(c.name)), "ddetox-1");
  const bloodbag = makeMockItem(CHEMISTRY_LIBRARY.find(c => /Bloodbag/i.test(c.name)), "bb-1");

  const actor = makeMockActor({
    race: "drukhari",
    tBase: 40, // T.b = 4 → Метаболизм = 2
    toxicity: 0,
    items: [serpentin, stimm, detox, drukhariDetox, bloodbag]
  });

  // Моментальный препарат (Bloodbag / Detox) → 0 токсичности
  assert.equal(resolveDrugToxicity(bloodbag, actor).totalAdded, 0);
  assert.equal(resolveDrugToxicity(detox, actor).totalAdded, 0);

  // 1-й препарат: Алхимия Друкхари (Серпентин) → +2 токсичности (без эскалации)
  const t1 = applyDrukhariIntoxicationOnUse(actor, serpentin);
  assert.equal(t1.added, 2);
  assert.equal(t1.toxCalc.escalation, 0);
  assert.equal(t1.nextToxicity, 2);
  assert.equal(t1.intox.excess, 0);
  await actor.update(t1.actorUpdates);
  await serpentin.update({ "system.activeEffect.isActive": true, "system.activeEffect.roundsRemaining": 10 });

  // 2-й препарат при активном Серпентине: Стимм (баз. 1 + эскалация 1 = +2 → итого 4, лишняя 2 → +1 Усталость)
  const t2 = applyDrukhariIntoxicationOnUse(actor, stimm);
  assert.equal(t2.toxCalc.baseToxicity, 1);
  assert.equal(t2.toxCalc.escalation, 1);
  assert.equal(t2.added, 2);
  assert.equal(t2.nextToxicity, 4);
  assert.equal(t2.intox.excess, 2);
  assert.equal(t2.actorUpdates["system.fatigue.value"], 1);
  await actor.update(t2.actorUpdates);
  await stimm.update({ "system.activeEffect.isActive": true, "system.activeEffect.roundsRemaining": 5 });

  // Друкхарийский Детокс при лишней 2 (< 5): работает, снимает 1 токс. за каждый активный препарат (2), НЕ оглушает!
  const dOk = applyDrukhariIntoxicationOnUse(actor, drukhariDetox);
  assert.equal(dOk.detoxBlocked, false);
  assert.equal(dOk.removedTox, 2);
  assert.equal(dOk.nextToxicity, 2);
  assert.equal(dOk.skipStunAfterEffect, true);

  // Доводим токсичность до 7 (лишняя 5 → Сбой организма: detoxBlocked + afterEffectMult: 2)
  await actor.update({ "system.toxicity": 7 });
  const dBlocked = applyDrukhariIntoxicationOnUse(actor, detox);
  assert.equal(dBlocked.detoxBlocked, true);
  assert.equal(dBlocked.nextToxicity, 7, "Detox must NOT reduce toxicity when excess >= 5");

  // Запуск пост-эффекта Стимма при excess=5 (afterEffectMult === 2) → −20 S/T/Ag масштабируются динамически до −40 S/T/Ag без порчи исходных полей!
  const afterRes = await triggerDrugAfterEffect(actor, stimm, { silent: true, notify: false });
  assert.equal(afterRes.afterEffectMult, 2);
  assert.equal(stimm.system.afterEffectStatMods.s, -20, "Исходные afterEffectStatMods не портятся in-place");
  assert.equal(afterRes.effectiveAfterStatMods?.s, -40);
  assert.equal(afterRes.effectiveAfterStatMods?.t, -40);
  assert.equal(afterRes.effectiveAfterStatMods?.ag, -40);
  assert.equal(stimm.system.activeEffect.afterEffectMult, 2);

  // Деактивация сохраняет оригинальные afterEffectStatMods (−20) и сбрасывает afterEffectMult
  await stimm.update(buildDeactivateDrugPatch(stimm));
  assert.equal(stimm.system.afterEffectStatMods.s, -20);
  assert.equal(stimm.system.afterEffectStatMods.t, -20);
  assert.equal(stimm.system.afterEffectStatMods.ag, -20);

  // При токсичности 9 (лишняя 7 → Отказ плоти: −20 ко всем характеристикам через prepareCharacterData)
  // Серпентин (+10 WS/Ag) всё ещё активен, поэтому WS = 40 + 10 − 20 = 30, BS = 40 − 20 = 20
  await actor.update({ "system.toxicity": 9 });
  prepareCharacterData(actor);
  assert.equal(actor.system.intoxication.fx.charMod, -20);
  assert.equal(actor.system.characteristics.ws.total, 30, "40 + 10 (Серпентин) − 20 (Отказ плоти) = 30");
  assert.equal(actor.system.characteristics.bs.total, 20, "40 − 20 (Отказ плоти) = 20");

  // Доводим до лишней 9 (Кома) через приём второго препарата поверх активного Серпентина
  await actor.update({ "system.toxicity": 9 });
  const comaRes = applyDrukhariIntoxicationOnUse(actor, stimm);
  assert.equal(comaRes.nextToxicity, 11); // 9 + 1 (base) + 1 (escalation over active serpentin) = 11 → excess 9 (Кома!)
  assert.equal(comaRes.intox.fx.coma, true);
  assert.equal(comaRes.actorUpdates["system.conditions.unconscious"], true);
  assert.equal(comaRes.actorUpdates["system.conditions.helpless"], true);
});

test("8. burnPainForToxicity deducts 10 Pain from system.fate.value per 1 Toxicity, decayActorToxicityDay decays −1/day, and UI context builds intoxicationBar", async () => {
  const stimm = makeMockItem(CHEMISTRY_LIBRARY.find(c => /Stimm \/ Стимм/i.test(c.name)), "stimm-ae");
  const actor = makeMockActor({
    race: "drukhari",
    tBase: 40,
    toxicity: 5,
    fate: { value: 25, max: 30 },
    items: [stimm]
  });

  // Без активного пост-эффекта (и без force) — мягкий отказ
  const blocked = await burnPainForToxicity(actor, 1, { silent: true });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.requiresAfterEffect, true);
  assert.equal(actor.system.fate.value, 25);
  assert.equal(getActorToxicity(actor), 5);

  // Активируем пост-эффект → сжигаем 10 Боли за −1 Токсичность
  await stimm.update({ "system.activeEffect.isActive": true, "system.activeEffect.isAfterEffect": true });
  const ok = await burnPainForToxicity(actor, 1, { silent: true });
  assert.equal(ok.ok, true);
  assert.equal(ok.painSpent, 10);
  assert.equal(actor.system.fate.value, 15);
  assert.equal(getActorToxicity(actor), 4);

  // Суточный распад −1
  const dec = await decayActorToxicityDay(actor, 1, { silent: true });
  assert.equal(dec.ok, true);
  assert.equal(getActorToxicity(actor), 3);

  // Контекст листа Тело → Препараты (drugs-body.mjs)
  const ctx = { activeConditions: [] };
  applyDrugsContext(ctx, actor.items);
  applyBodyEffectsContext(ctx, actor, actor.system, actor.items);
  assert.equal(ctx.intoxicationBar.show, true);
  assert.equal(ctx.intoxicationBar.isDrukhari, true);
  assert.equal(ctx.intoxicationBar.toxicity, 3);
  assert.equal(ctx.intoxicationBar.metabolism, 2);
  assert.equal(ctx.intoxicationBar.excess, 1);
  assert.equal(ctx.intoxicationBar.canBurnPain, true);
  assert.equal(ctx.intoxicationBar.canDecay, true);
  assert.ok(ctx.intoxicationBar.penalties.some(p => p.includes("Усталость")));

  // Проверяем, что методы DrugMixin присутствуют
  assert.equal(typeof DrugMixin.prototype._burnPainForToxicity, "function");
  assert.equal(typeof DrugMixin.prototype._decayIntoxicationDay, "function");
});
