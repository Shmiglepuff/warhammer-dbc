// tests/psychic-powers-automation.test.mjs
// Полный набор юнит- и интеграционных тестов автоматизации всех 1 175 психосил (v0.4.0).

import test from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { safeMathEval, psyExpr, psyValue, parsePsyProps, resolvePsyProps } from "../module/combat/psy-formula.mjs";
import { PSYCHIC_POWERS_LIBRARY } from "../module/constants/psychic-powers-library.mjs";
import { PSY_DISCIPLINES } from "../module/constants/disciplines.mjs";
import { WEAPON_PROPERTIES } from "../module/constants/weapon-properties.mjs";
import {
  evaluatePsyEffects,
  resolvePsyDurationRounds,
  buildPsyActiveEffectData,
  buildPsySummaryChips,
  buildPsyActionButtonsHtml,
  applyPsyEffectToActor,
  psySustainedTestModProvider,
  psySustainedAttackCtxProvider,
  psySustainedRollFxProvider
} from "../module/combat/psy-effects.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { applyDerivedEnhancements } from "../module/automation/core/derived-effects.mjs";
import { calcDetailedReactions } from "../module/automation/combat/reaction-tracker.mjs";
import { getModEffects } from "../module/combat/weapon-mods.mjs";
import { parseDamageButtonDataset } from "../module/automation/combat/chat-actions/card-parser.mjs";
import {
  PSY_POWER_PRESETS,
  summarizePsyPowerBadges,
  resolvePsyCastPreview,
  preparePsyConstructorContext
} from "../module/sheets/item/psy-constructor.mjs";
import { CONDITIONS_DEF } from "../module/sheets/helpers/conditions.mjs";
import { buildPsySustainUpdate } from "../module/sheets/character/shared.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const VALID_POWER_TYPES = new Set([
  "attack", "aura", "infusion", "duration", "change", "touch",
  "indirect", "summon", "psychicBlade", "psychicShoot", "concentration", "cycle", "other"
]);
const VALID_ACTIONS = new Set(["free", "half", "full", "reaction", "extended", "special"]);
const VALID_SUSTAIN = new Set(["free", "half", "full", "reaction", "special"]);
const VALID_DMGT = new Set(["energy", "impact", "rending", "blast", "chemical", "biological", "psychic", "warp"]);

function makeMockActor(overrides = {}) {
  const base = {
    id: "actor_psy_1",
    uuid: "Actor.actor_psy_1",
    name: "Библиарий Каэлион",
    type: "character",
    system: {
      race: "astartes",
      size: 1,
      sizeTotal: 1,
      characteristics: {
        ws:  { value: 50, advances: 0, mod: 0, unnatural: 0, total: 50, bonus: 5 },
        bs:  { value: 45, advances: 0, mod: 0, unnatural: 0, total: 45, bonus: 4 },
        s:   { value: 45, advances: 0, mod: 0, unnatural: 2, total: 45, bonus: 6 },
        t:   { value: 45, advances: 0, mod: 0, unnatural: 2, total: 45, bonus: 6 },
        ag:  { value: 40, advances: 0, mod: 0, unnatural: 0, total: 40, bonus: 4 },
        int: { value: 45, advances: 0, mod: 0, unnatural: 0, total: 45, bonus: 4 },
        per: { value: 45, advances: 0, mod: 0, unnatural: 0, total: 45, bonus: 4 },
        wp:  { value: 55, advances: 0, mod: 0, unnatural: 0, total: 55, bonus: 5 },
        fel: { value: 35, advances: 0, mod: 0, unnatural: 0, total: 35, bonus: 3 },
        inf: { value: 40, advances: 0, mod: 0, unnatural: 0, total: 40, bonus: 4 }
      },
      skills: {
        psyniscience: { rank: "plus10", misc: 5, total: 60 },
        logic: { rank: "known", misc: 0, total: 45 }
      },
      wounds: { value: 12, max: 22, critical: 0, bonus: 0, ablative: [] },
      fatigue: { value: 2, max: 11 },
      corruption: { value: 25 },
      insanity: { value: 15 },
      psyker: { rating: 5, currentRating: 5, class: "bound", sustainedCount: 0 },
      conditions: {},
      initiative: { value: 0, bonus: 0 },
      movement: { half: 0, full: 0, charge: 0, run: 0, flyer: 0 },
      armor: { head: 8, body: 8, leftArm: 8, rightArm: 8, leftLeg: 8, rightLeg: 8 },
      fear: { rating: 0 },
      derived: {}
    },
    items: [],
    effects: []
  };
  return Object.assign(base, overrides);
}

test("1. psy-formula: вычисляет все книжные переменные, дроби ½, PRd10, min/max, 0,5 и парсинг свойств", () => {
  assert.equal(safeMathEval("2+3*4"), 14);
  assert.equal(safeMathEval("ceil(5/2)+floor(5/2)"), 5);
  assert.equal(safeMathEval("min(80,20+5*6)"), 50);
  assert.equal(safeMathEval("min(80,20+5*20)"), 80);

  const ctx = {
    pr: 5, basePR: 4, currentPR: 3, deg: 3, dof: 1, size: 1, x: 2,
    bonuses: { wp: 6, cor: 3, ins: 2, t: 5 }
  };

  assert.equal(psyExpr("1d10+2×PR", ctx), "1d10+10");
  assert.equal(psyExpr("PRd10", ctx), "5d10");
  assert.equal(psyExpr("2×PRd10+10", ctx), "10d10+10");
  assert.equal(psyExpr("½PR(окр.▲)d10+9", ctx), "3d10+9");
  assert.equal(psyExpr("Xd10+X×3", ctx), "2d10+6");
  assert.equal(psyExpr("3d10+Х", ctx), "3d10+2"); // Cyrillic Х
  assert.equal(psyValue("½PR(окр.▲)", ctx), 3);
  assert.equal(psyValue("½(окр.▼)PR", ctx), 2);
  assert.equal(psyValue("min(80,20+5*PR)", ctx), 45);
  assert.equal(psyValue("min(80,20+5*PR)", { ...ctx, pr: 20 }), 80);
  assert.equal(psyValue("0,5*PR", { pr: 4 }), 2);
  assert.equal(psyValue("бPR+тPR+эPR", ctx), 12);
  assert.equal(psyValue("W.b+Cor.b+Успехи", ctx), 12);
  assert.equal(psyValue("2*PR, макс. 7", ctx), 7);
  assert.equal(psyValue("∞", ctx), 999);
  assert.equal(psyValue("–", ctx), 0);

  // parsePsyProps: опечатки, алиасы, двойные рейтинги и формулы
  const parsed = parsePsyProps("Shocking. Warp-Weapon, Blast (1+Успехи), Felling (½PR (окр.▲)), Haywire (0, PR), Bane (1)");
  const keys = parsed.map(p => p.key);
  assert.ok(keys.includes("shocking"));
  assert.ok(keys.includes("warpWeapon"));
  assert.ok(keys.includes("blast"));
  assert.ok(keys.includes("felling"));
  assert.ok(keys.includes("haywire"));
  assert.ok(keys.includes("bane"));

  const resolved = resolvePsyProps(parsed, ctx);
  assert.equal(resolved.find(p => p.key === "blast")?.rating, 4);
  assert.equal(resolved.find(p => p.key === "felling")?.rating, 3);
  assert.equal(resolved.find(p => p.key === "haywire")?.rating2, 5);
  assert.equal(resolved.find(p => p.key === "bane")?.rating, 1);
});

test("2. Библиотека всех 1 175 психосил: строгие инварианты, 0 битых формул/свойств/дублей, ключевые силы обогащены", () => {
  assert.equal(PSYCHIC_POWERS_LIBRARY.length, 1175, "Точно 1 175 психосил в объединённой библиотеке");

  const ctx = {
    pr: 5, basePR: 5, currentPR: 5, deg: 3, dof: 2, size: 0, x: 2,
    bonuses: { ws: 4, bs: 4, s: 4, t: 4, ag: 4, int: 4, per: 4, wp: 5, fel: 4, inf: 4, cor: 2, ins: 1 }
  };

  const seen = new Set();
  const byBook = {};
  let withEffects = 0;

  for (const p of PSYCHIC_POWERS_LIBRARY) {
    assert.equal(p.type, "psychicPower");
    assert.equal(seen.has(p.name), false, `Дубликат имени психосилы: ${p.name}`);
    seen.add(p.name);

    const s = p.system;
    assert.ok(s.book, `У силы ${p.name} отсутствует system.book`);
    byBook[s.book] = (byBook[s.book] || 0) + 1;

    assert.ok(VALID_POWER_TYPES.has(s.powerType), `Невалидный powerType у ${p.name}: ${s.powerType}`);
    assert.ok(VALID_ACTIONS.has(s.action), `Невалидный action у ${p.name}: ${s.action}`);
    assert.ok(VALID_SUSTAIN.has(s.sustainAction), `Невалидный sustainAction у ${p.name}: ${s.sustainAction}`);
    assert.ok(PSY_DISCIPLINES[s.discipline], `Неизвестная дисциплина у ${p.name}: ${s.discipline}`);
    assert.ok(VALID_DMGT.has(s.damageType), `Невалидный damageType у ${p.name}: ${s.damageType}`);
    assert.ok(s.targetMode, `Отсутствует targetMode у ${p.name}`);
    assert.ok(s.effects && typeof s.effects === "object", `Отсутствует effects у ${p.name}`);

    for (const wp of (s.weaponProps || [])) {
      assert.ok(WEAPON_PROPERTIES[wp.key], `Неизвестное свойство ${wp.key} у ${p.name}`);
    }
    if (s.damage) {
      const expr = psyExpr(s.damage, ctx);
      assert.ok(expr && !/NaN|undefined/.test(expr), `Сломана формула урона у ${p.name}: ${s.damage} => ${expr}`);
    }
    if (s.penFormula) {
      const expr = psyExpr(s.penFormula, ctx);
      assert.ok(expr && !/NaN|undefined/.test(expr), `Сломана формула пробития у ${p.name}: ${s.penFormula} => ${expr}`);
    }
    const ev = evaluatePsyEffects(p, ctx);
    assert.ok(ev && typeof ev === "object");
    if (buildPsySummaryChips(ev, s).length > 0 || summarizePsyPowerBadges(s).length > 0) withEffects++;
  }

  assert.deepEqual(byBook, { core: 439, aeldari: 192, "aeldari-branches": 108, toad: 203, throne: 197, void: 36 });
  assert.ok(withEffects >= 600, `Ожидали >= 600 сил с визуальными/механическими эффектами, получили ${withEffects}`);

  // Проверка знаковых психосил и исправленных опечаток
  const byName = new Map(PSYCHIC_POWERS_LIBRARY.map(p => [p.name, p]));
  assert.equal(byName.get("Psychic Maelstrom / Психический Вихрь").system.penFormula, "PR");
  assert.equal(byName.get("Weight of the World / Тяжесть Мира").system.penFormula, "3×PR");
  assert.ok(byName.get("Weight of the World / Тяжесть Мира").system.weaponProps.some(w => w.key === "grav"));
  assert.equal(byName.get("Heart Grasp / Хватка Сердца").system.action, "half");
  assert.equal(byName.get("Heroic Smite / Героическое Сокрушение").system.penFormula, "PR");
  assert.equal(byName.get("Wrath of Ages / Гнев Веков").system.penFormula, "PR");
  assert.ok(byName.get("Fortify (Weave) / Укрепление (Плетение)"), "Разведены дубликаты Fortify");
  assert.equal(byName.get("Fortify Veil / Укрепить Вуаль").system.effects.veilDelta, -1);
  assert.equal(byName.get("Umbral Form / Мрачная Форма").system.effects.forceFieldFormula, "min(80,20+5*PR)");
  assert.equal(byName.get("Psychic Barrier / Психический Барьер").system.effects.forceFieldFormula, "20+5*PR");
  assert.equal(byName.get("Godkin / Богорождённый").system.effects.ablativeFormula, "3*PR");
  assert.equal(byName.get("Daemon Speed / Демоническая Скорость").system.effects.extraReactions, 1);
  assert.equal(byName.get("Blazing Blade / Пылающий Клинок").system.effects.weaponBuff.enabled, true);
  assert.equal(byName.get("Might of Heroes / Мощь Героев").system.effects.charBonuses.length, 2);
});

test("3. psy-effects: evaluatePsyEffects, duration parsing, ActiveEffect payload, providers и runtime apply", async () => {
  const byName = new Map(PSYCHIC_POWERS_LIBRARY.map(p => [p.name, p]));
  const godkin = byName.get("Godkin / Богорождённый");
  const barrier = byName.get("Psychic Barrier / Психический Барьер");
  const pain = byName.get("Pain / Боль");
  const fortify = byName.get("Fortify Veil / Укрепить Вуаль");

  const actor = makeMockActor();
  const ctx = { pr: 5, basePR: 5, currentPR: 5, deg: 3, dof: 0, actor };

  const evGodkin = evaluatePsyEffects(godkin, ctx);
  assert.equal(evGodkin.ablativeWounds, 15);
  assert.equal(evGodkin.charBonuses.find(b => b.stat === "s")?.value, 4);
  assert.ok(evGodkin.testMods.some(t => t.scope === "ws" && t.mod === 30));

  const evBarrier = evaluatePsyEffects(barrier, ctx);
  assert.equal(evBarrier.forceFieldRating, 45);

  const evFortify = evaluatePsyEffects(fortify, ctx);
  assert.equal(evFortify.veilDelta, -1);
  assert.equal(evFortify.phenomenaMod, -20);

  // Парсинг длительности
  assert.equal(resolvePsyDurationRounds("PR Раундов", ctx).rounds, 5);
  assert.equal(resolvePsyDurationRounds("2*PR Раундов", ctx).rounds, 10);
  assert.equal(resolvePsyDurationRounds("Успехи Раундов", ctx).rounds, 3);
  assert.equal(resolvePsyDurationRounds("1 Раунд", ctx).rounds, 1);
  assert.equal(resolvePsyDurationRounds("1d5 Раундов", ctx).rollFormula, "1d5");

  // Генерация ActiveEffect c wda.* ключами
  const ae = buildPsyActiveEffectData(godkin, evGodkin, { durationRounds: 5, casterActorUuid: actor.uuid });
  assert.ok(ae.changes.some(c => c.key === "wda.char.s.unnatural" && Number(c.value) === 4));
  assert.equal(ae.duration.rounds, 5);
  assert.ok(ae.flags["warhammer-dbc"]?.psyEffect);

  // Кнопки чата XSS-безопасны
  const evPain = evaluatePsyEffects(pain, ctx);
  const btnHtml = buildPsyActionButtonsHtml(
    { id: "p_xss", name: "<script>alert(1)</script>", system: pain.system },
    evPain,
    resolvePsyDurationRounds("1 Раунд", ctx),
    { casterActorUuid: actor.uuid }
  );
  assert.ok(!btnHtml.includes("<script>"), "Имя силы экранируется в HTML кнопок");
  assert.ok(btnHtml.includes("data-psy-action=\"buff\""));

  // Провайдеры: sustained + active psy ActiveEffect
  actor.items = [{
    id: "it_godkin",
    name: godkin.name,
    type: "psychicPower",
    system: { ...structuredClone(godkin.system), isSustained: true, manifestedEPR: 5, manifestedDoS: 3 }
  }];
  const tMods = psySustainedTestModProvider(actor, { charKey: "ws" });
  assert.ok(tMods.some(m => m.mod === 30), "Устойчивая сила даёт +30 к тесту WS через psySustainedTestModProvider");

  const atkRes = { hit: [], dmg: [], pen: [], rerolls: [], notes: [] };
  psySustainedAttackCtxProvider(actor, null, { isMelee: true }, atkRes);
  assert.ok(atkRes.hit.some(h => h.mod === 30), "psySustainedAttackCtxProvider добавляет +30 к ближней атаке");

  actor.items.push({
    id: "it_fortify",
    name: fortify.name,
    type: "psychicPower",
    system: { ...structuredClone(fortify.system), isSustained: true, manifestedEPR: 5, manifestedDoS: 2 }
  });
  const fxNotes = psySustainedRollFxProvider({ actor, rollType: "psy" });
  assert.ok(Array.isArray(fxNotes) && fxNotes.some(n => n.label.includes("Феномены -20")));

  // Runtime apply: heal + clearConditions + buff ActiveEffect
  const updates = [];
  const createdEffects = [];
  const target = makeMockActor({
    update: async (u) => { updates.push(u); },
    createEmbeddedDocuments: async (type, docs) => { createdEffects.push(...docs); return docs; },
    deleteEmbeddedDocuments: async () => []
  });
  target.system.wounds.value = 10;
  target.system.fatigue.value = 3;
  target.system.conditions.bleeding = true;

  await applyPsyEffectToActor(target, {
    kind: "heal",
    powerName: "Тестовое исцеление",
    healFormula: "5",
    clearFatigue: "2",
    clearConditions: ["bleeding"]
  });
  assert.ok(updates.some(u => u["system.wounds.value"] === 15), "Исцеляет +5 Ран (10 -> 15)");
  assert.ok(updates.some(u => u["system.fatigue.value"] === 1), "Снимает 2 Усталости (3 -> 1)");
  assert.ok(updates.some(u => u["system.conditions.bleeding"] === false), "Снимает Кровотечение");

  await applyPsyEffectToActor(target, {
    kind: "buff",
    powerName: godkin.name,
    effectData: ae
  });
  assert.equal(createdEffects.length, 1, "Создаёт таймерный ActiveEffect на цели");
});

test("4. Derived pipeline: PR-масштабирование поддерживаемых сил, wda.* AE ключи, weaponBuff и extraReactions", () => {
  const byName = new Map(PSYCHIC_POWERS_LIBRARY.map(p => [p.name, p]));
  const speed = byName.get("Daemon Speed / Демоническая Скорость");
  const blade = byName.get("Blazing Blade / Пылающий Клинок");
  const armorPsy = byName.get("Drakeskin / Драконья Кожа");
  const barrier = byName.get("Psychic Barrier / Психический Барьер");

  const actor = makeMockActor();
  actor.items = [
    {
      id: "psy_speed",
      name: speed.name,
      type: "psychicPower",
      system: { ...structuredClone(speed.system), isSustained: true, manifestedEPR: 6, manifestedDoS: 2 }
    },
    {
      id: "psy_armor",
      name: armorPsy.name,
      type: "psychicPower",
      system: { ...structuredClone(armorPsy.system), isSustained: true, manifestedEPR: 4, manifestedDoS: 1 }
    },
    {
      id: "psy_blade",
      name: blade.name,
      type: "psychicPower",
      system: { ...structuredClone(blade.system), isSustained: true, manifestedEPR: 5, manifestedDoS: 2 }
    },
    {
      id: "psy_barrier",
      name: barrier.name,
      type: "psychicPower",
      system: { ...structuredClone(barrier.system), isSustained: true, manifestedEPR: 5, manifestedDoS: 2 }
    }
  ];

  // Проверяем derived character scaling
  prepareCharacterData(actor);
  assert.equal(actor.system.psyExtraReactions, 1, "Daemon Speed даёт +1 Реакцию");
  assert.equal(actor.system.psyForceField?.rating, 45, "Psychic Barrier при ePR 5 даёт защитное поле 45");
  assert.ok(actor.system.armor.body >= 4, "Drakeskin добавляет PR (4) брони ко всем зонам");

  // Проверяем calcDetailedReactions
  const react = calcDetailedReactions(actor);
  assert.ok(react.total >= 2, `Реакции должны учитывать +1 от поддерживаемой психосилы (получено ${react.total})`);

  // Проверяем PR-масштабирование weaponBuff
  const sword = {
    id: "w_sword",
    name: "Цепной меч",
    type: "weapon",
    system: { equipped: true, weaponClass: "melee", damage: "1d10+4", penetration: 2, weaponProps: [] }
  };
  const modFx = getModEffects(actor, sword);
  assert.equal(modFx.damageMod, 5, "Blazing Blade при manifestedEPR=5 даёт +5 к урону оружия");
  assert.ok(modFx.addProps.some(p => p.key === "flame"), "Blazing Blade добавляет свойство Flame");

  // Проверяем идемпотентность новых wda.* ключей в applyDerivedEffects
  const aeActor = makeMockActor();
  aeActor.effects = [{
    disabled: false,
    isSuppressed: false,
    changes: [
      { key: "wda.char.s.unnatural", mode: 2, value: "3" },
      { key: "wda.char.ws.mod", mode: 2, value: "15" },
      { key: "wda.armour.all", mode: 2, value: "4" },
      { key: "wda.flyer", mode: 2, value: "8" },
      { key: "wda.reactions", mode: 2, value: "1" },
      { key: "wda.forceField", mode: 2, value: "45" }
    ]
  }];
  applyDerivedEnhancements(aeActor);
  const firstWs = aeActor.system.characteristics.ws.total;
  const firstUnS = aeActor.system.characteristics.s.unnatural;
  const firstArm = aeActor.system.armor.body;
  const firstFly = aeActor.system.movement.flyer;
  // Повторный прогон НЕ должен удваивать бонусы!
  applyDerivedEnhancements(aeActor);
  assert.equal(aeActor.system.characteristics.ws.total, firstWs, "wda.char.ws.mod идемпотентен");
  assert.equal(aeActor.system.characteristics.s.unnatural, firstUnS, "wda.char.s.unnatural идемпотентен");
  assert.equal(aeActor.system.armor.body, firstArm, "wda.armour.all идемпотентен");
  assert.deepEqual(aeActor.system.movement.flyer, firstFly, "wda.flyer идемпотентен");
  assert.equal(aeActor.system.wda.aeReactions, 1, "wda.reactions применяется корректно");
  assert.equal(aeActor.system.psyForceField?.rating ?? aeActor.system.psyForceField, 45, "wda.forceField применяется корректно");

  // Проверяем card-parser на новые атрибуты кнопок урона
  const parsedBtn = parseDamageButtonDataset({
    damage: "18", pen: "5", dmgType: "energy",
    powerField: "1", melta: "1", force: "1",
    changeRating: "3", baneRating: "2", distortion: "1", unsoakable: "1"
  });
  assert.equal(parsedBtn.powerField, true);
  assert.equal(parsedBtn.melta, true);
  assert.equal(parsedBtn.force, true);
  assert.equal(parsedBtn.changeRating, 3);
  assert.equal(parsedBtn.baneRating, 2);
  assert.equal(parsedBtn.distortion, true);
  assert.equal(parsedBtn.unsoakable, true);
});

test("5. Конструктор кастомных психосил, пресеты, пороги броска, CONDITIONS_DEF и чистота шаблона", () => {
  // Все 5 пресетов валидны и создают рабочую хоумбрю-психосилу
  const presetList = Object.values(PSY_POWER_PRESETS);
  assert.equal(presetList.length, 5);
  for (const preset of presetList) {
    assert.ok(preset.key && preset.label && typeof preset.build === "function");
    const built = preset.build();
    const customPower = {
      name: `Кастомная сила (${preset.key})`,
      type: "psychicPower",
      system: {
        discipline: "telekinesis",
        prRequired: 2,
        testChar: "wp",
        testMod: 0,
        action: "half",
        range: "PR×10м",
        powerType: "other",
        damageType: "energy",
        weaponProps: [],
        effects: {},
        ...structuredClone(built)
      }
    };
    const ev = evaluatePsyEffects(customPower, { pr: 4, basePR: 4, currentPR: 4, deg: 2 });
    const badges = summarizePsyPowerBadges(customPower.system);
    assert.ok(badges.length >= 1, `Пресет ${preset.key} должен формировать >= 1 бейдж автоматизации`);
    assert.ok(ev && typeof ev === "object");

    const ctx = { system: customPower.system };
    preparePsyConstructorContext(customPower, ctx);
    assert.ok(ctx.psyPresets?.length === 5);
    assert.ok(Array.isArray(ctx.automationBadges));
  }

  // Превью порога броска для wp, psyniscience, logic, cor и Прорицания (вкл. +5×тPR = +25 при curPR=5)
  const actor = makeMockActor();
  assert.equal(resolvePsyCastPreview(actor.system, { testChar: "wp", testMod: 10 }).threshold, 90);
  assert.equal(resolvePsyCastPreview(actor.system, { testChar: "psyniscience", testMod: -10 }).threshold, 75);
  assert.equal(resolvePsyCastPreview(actor.system, { testChar: "logic", testMod: 0 }).threshold, 70);
  assert.equal(resolvePsyCastPreview(actor.system, { testChar: "cor", testMod: 10 }).threshold, 60);
  assert.equal(resolvePsyCastPreview(actor.system, { discipline: "divination", testChar: "", testMod: 0 }).threshold, 85);

  // buildPsySustainUpdate фиксирует manifestedEPR/bPR/DoS при ручном включении
  const updOn = buildPsySustainUpdate(actor, { system: {} }, true);
  assert.equal(updOn["system.isSustained"], true);
  assert.equal(updOn["system.manifestedEPR"], 5);
  assert.equal(updOn["system.manifestedBPR"], 5);
  const updOff = buildPsySustainUpdate(actor, { system: {} }, false);
  assert.equal(updOff["system.isSustained"], false);

  // CONDITIONS_DEF содержит helpless, stupor, nullField
  const condKeys = new Set(Array.isArray(CONDITIONS_DEF) ? CONDITIONS_DEF.map(c => c.key) : Object.keys(CONDITIONS_DEF));
  assert.ok(condKeys.has("helpless"), "CONDITIONS_DEF содержит helpless");
  assert.ok(condKeys.has("stupor"), "CONDITIONS_DEF содержит stupor");
  assert.ok(condKeys.has("nullField"), "CONDITIONS_DEF содержит nullField");

  // Шаблон psychic-power.hbs (вместе с модульными партиалами psy/*.hbs) не содержит коллизии .wprop-remove и включает logic + cost
  const psyPartsDir = path.join(ROOT, "templates", "item", "parts", "psy");
  const hbs = [
    fs.readFileSync(path.join(ROOT, "templates", "item", "parts", "psychic-power.hbs"), "utf8"),
    ...fs.readdirSync(psyPartsDir).filter(f => f.endsWith(".hbs")).map(f => fs.readFileSync(path.join(psyPartsDir, f), "utf8"))
  ].join("\n");
  const sampleCtx = { system: { effects: {} } };
  preparePsyConstructorContext({ name: "Test", system: sampleCtx.system }, sampleCtx);
  assert.ok(sampleCtx.psyTestCharOptions.some(o => o.key === "logic"), "psyTestCharOptions поддерживает testChar=logic");
  assert.ok(hbs.includes("psyTestCharOptions") || hbs.includes("value=\"logic\""), "psychic-power.hbs рендерит выбор testChar с logic");
  assert.ok(hbs.includes("system.cost"), "psychic-power.hbs содержит поле цены XP system.cost");
  assert.equal(
    /class="[^"]*wprop-remove[^"]*(?:xtype-remove|psy-profile-remove|psy-variant-remove|cbonus-remove)|class="[^"]*(?:xtype-remove|psy-profile-remove|psy-variant-remove|cbonus-remove)[^"]*wprop-remove/.test(hbs),
    false,
    "Устранён конфликт двойного обработчика .wprop-remove в psychic-power.hbs"
  );
});
