// tests/wave1-psy-compiler.test.mjs
// Регрессионные и целевые тесты Wave 1A:
// • исправления багов и слепых зон компилятора psy-effects-compiler.mjs;
// • прирост покрытия структурированными эффектами над базой 525/1175;
// • точность кураторских переопределений по 13 ключевым дисциплинам и строгие инварианты схемы.

import test from "node:test";
import assert from "node:assert/strict";

import { compilePsychicPowerMechanics } from "../module/constants/psy-effects-compiler.mjs";
import { PSY_CURATED_OVERRIDES } from "../module/constants/psy-curated-overrides.mjs";
import { PSYCHIC_POWERS_LIBRARY } from "../module/constants/psychic-powers-library.mjs";
import { SPECIAL_TAG_KEYS, PSY_CONDITIONS_MAP } from "../module/constants/psy-constructor.mjs";
import { WEAPON_PROPERTIES } from "../module/constants/weapon-properties.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { psyExpr } from "../module/combat/psy-formula.mjs";
import { evaluatePsyEffects, hasPsyBuffEffect, buildPsyActiveEffectData } from "../module/combat/psy-effects.mjs";

const BY_NAME = new Map(PSYCHIC_POWERS_LIBRARY.map(p => [p.name, p]));
const EVAL_CTX = Object.freeze({
  pr: 5, basePR: 5, currentPR: 5, deg: 3, dof: 2, size: 1, x: 2,
  bonuses: { ws: 4, bs: 4, s: 4, t: 4, ag: 4, int: 4, per: 4, wp: 5, fel: 4, inf: 4, cor: 3, ins: 1 }
});

function hasStructuredMech(s) {
  const ef = s?.effects || {};
  return Boolean(
    ef.charBonuses?.length || ef.charValueBonuses?.length ||
    ef.armourAll || ef.armourFormula || ef.initMod || ef.initFormula ||
    ef.speedMod || ef.speedFormula || ef.flyerFormula ||
    ef.woundsBonus || ef.woundsFormula || ef.fearRating || ef.fearFormula || ef.fearAura ||
    ef.sizeMod || ef.extraReactions || ef.ablativeFormula || ef.forceFieldFormula ||
    ef.healFormula || ef.clearFatigue || ef.clearConditions?.length ||
    ef.inflictConditions?.length || ef.testMods?.length || ef.veilDelta ||
    ef.phenomenaMod || ef.corGain || ef.corTarget || ef.insanityTarget ||
    ef.fatigueSelf || ef.fatigueTarget || ef.rerollRule || ef.grantedTraits ||
    ef.weaponBuff?.enabled || s.charDamageStat
  );
}

test("1. Баг lookahead с точкой в конце фразы и мульти-списки характеристик", () => {
  // The Emperor's Guidance: «получают +10 к W.» — раньше точка блокировала матч
  const guid = BY_NAME.get("The Emperor’s Guidance / Наставление Императора");
  assert.ok(guid);
  const evGuid = evaluatePsyEffects(guid, EVAL_CTX);
  assert.deepEqual(evGuid.charValueBonuses, [{ stat: "wp", value: 10 }]);

  // Inviolable Flesh: «Unnatural T (+PR), но −10 к A.»
  const flesh = BY_NAME.get("Inviolable Flesh / Нерушимая Плоть");
  const evFlesh = evaluatePsyEffects(flesh, EVAL_CTX);
  assert.equal(evFlesh.charBonuses.find(b => b.stat === "t")?.value, 5);
  assert.equal(evFlesh.charValueBonuses.find(b => b.stat === "ag")?.value, -10);

  // W.b НЕ должно ошибочно матчиться как характеристика W
  const synthWb = compilePsychicPowerMechanics({
    name: "Synthetic Wb Guard",
    system: { range: "Сам", powerType: "infusion", effect: "Псайкер получает +2 к W.b при расчёте урона." }
  });
  assert.equal(synthWb.system.effects.charValueBonuses.length, 0);

  // Мульти-списки характеристик и «ко всем характеристикам»
  const chorus = evaluatePsyEffects(BY_NAME.get("Chorus of the Righteous / Хор праведных"), EVAL_CTX);
  assert.deepEqual(chorus.charValueBonuses, [{ stat: "ws", value: 5 }, { stat: "bs", value: 5 }]);

  const removeChain = evaluatePsyEffects(BY_NAME.get("Remove the Chain / Сорвать Цепь"), EVAL_CTX);
  assert.deepEqual(
    removeChain.charValueBonuses.map(x => `${x.stat}:${x.value}`).sort(),
    ["ag:25", "s:25", "t:25"]
  );

  const asuryan = evaluatePsyEffects(BY_NAME.get("Force Of Asuryan / Сила Азуриана (Аэльдари)"), EVAL_CTX);
  assert.equal(asuryan.charValueBonuses.length, 10, "+2×PR ко всем 10 характеристикам");
  assert.ok(asuryan.charValueBonuses.every(x => x.value === 10));
});

test("2. Снятие только теговой шапки (сохранение первой механической фразы и For.Lore в Треб.)", () => {
  // Без теговой шапки единственная механическая фраза обязана сохраниться
  const noHeader = compilePsychicPowerMechanics({
    name: "Без шапки",
    system: { range: "Сам", powerType: "infusion", effect: "Псайкер получает +10 к W и +PR AP." }
  });
  assert.equal(noHeader.system.effects.charValueBonuses[0]?.stat, "wp");
  assert.equal(noHeader.system.effects.charValueBonuses[0]?.value, 10);
  assert.equal(noHeader.system.effects.armourFormula, "PR");

  // Треб.: For.Lore(Psykers)+20. не должен обрезаться на точке в For.Lore
  const soulShield = BY_NAME.get("Soul Shield / Щит Души");
  const evSoul = evaluatePsyEffects(soulShield, EVAL_CTX);
  assert.ok(evSoul.testMods.some(t => t.scope === "wp" && t.mod === 25), "Soul Shield: +5×PR на встречные тесты");
});

test("3. Расширенные TEST_SCOPE_PATTERNS: все/социальные/встречные/характеристики/навыки/кэпы", () => {
  // Все / любые тесты
  const prob = evaluatePsyEffects(BY_NAME.get("Probability Cloud / Облако Вероятностей"), EVAL_CTX);
  assert.ok(prob.testMods.some(t => t.scope === "all" && t.mod === 15));

  const wisdom = evaluatePsyEffects(BY_NAME.get("Wisdom of Asuryan / Мудрость Азуриана"), EVAL_CTX);
  assert.ok(wisdom.testMods.some(t => t.scope === "all" && t.mod === 5));

  const imps = evaluatePsyEffects(BY_NAME.get("Harrier Imps / Свора Чертей"), EVAL_CTX);
  assert.ok(imps.testMods.some(t => t.scope === "all" && t.mod === -10));

  // Социальные тесты → scope fel
  const delude = evaluatePsyEffects(BY_NAME.get("Delude / Заблуждение"), EVAL_CTX);
  assert.ok(delude.testMods.some(t => t.scope === "fel" && t.mod === 25));

  const siren = evaluatePsyEffects(BY_NAME.get("Siren / Сирена"), EVAL_CTX);
  assert.ok(siren.testMods.some(t => t.scope === "fel" && t.mod === 50));

  // Встречные тесты
  const lostSting = evaluatePsyEffects(BY_NAME.get("Lost Sting / Потерянное Жало"), EVAL_CTX);
  assert.ok(lostSting.testMods.some(t => t.scope === "ws" && t.mod === 30));

  // Тесты конкретных характеристик (вкл. списки I, P, W и F) и кэпы
  const serenity = evaluatePsyEffects(BY_NAME.get("Serenity / Безмятежность"), EVAL_CTX);
  assert.ok(serenity.testMods.some(t => t.scope === "int" && t.mod === 15));
  assert.ok(serenity.testMods.some(t => t.scope === "per" && t.mod === 15));
  assert.ok(serenity.testMods.some(t => t.scope === "wp" && t.mod === 15));
  assert.ok(serenity.testMods.some(t => t.scope === "fel" && t.mod === -15));

  const hammerTitan = evaluatePsyEffects(BY_NAME.get("Hammerhand of Titan / Длань Титана"), { ...EVAL_CTX, pr: 12 });
  assert.ok(hammerTitan.testMods.some(t => t.scope === "s" && t.mod === 20), "Кэп +20 при PR=12");

  const neuralVoid = evaluatePsyEffects(BY_NAME.get("Neural Void / Нейронная Пустота"), { ...EVAL_CTX, pr: 10 });
  assert.ok(neuralVoid.testMods.some(t => t.scope === "fel" && t.mod === -20), "Негативный кэп −20 при PR=10");

  // Парирование, уклонение, допрос, медика, технопользование, стрельба
  const praetorian = evaluatePsyEffects(BY_NAME.get("Noble Praetorian / Благородный Преторианец"), { ...EVAL_CTX, pr: 10 });
  assert.ok(praetorian.testMods.some(t => t.scope === "parry" && t.mod === 15), "Кэп +15 на Парирование");
  assert.equal(praetorian.extraReactions, 2, "+2 дополнительные Реакции");

  const eureka = evaluatePsyEffects(BY_NAME.get("Eureka / Эврика"), EVAL_CTX);
  assert.ok(eureka.testMods.some(t => t.scope === "techUse" && t.mod === 25));

  const empyricGuid = evaluatePsyEffects(BY_NAME.get("Empyric Guidance / Эмпирическое Направление"), EVAL_CTX);
  assert.ok(empyricGuid.testMods.some(t => t.scope === "bs" && t.mod === 20));
});

test("4. Русские «Сверхъестественная/Неестественная ...» характеристики и защита от ложных срабатываний", () => {
  const synth = compilePsychicPowerMechanics({
    name: "Сверхъестественный Тест",
    system: {
      range: "Сам",
      powerType: "infusion",
      effect: "Вливание. Цель получает Сверхъестественная Сила (+PR), Сверхъестественная Стойкость (+½PR окр.▲), Сверхъестественная Сила Воли (+2) и Неестественная Ловкость (+3)."
    }
  });
  const ev = evaluatePsyEffects(synth, EVAL_CTX);
  assert.equal(ev.charBonuses.find(b => b.stat === "s")?.value, 5);
  assert.equal(ev.charBonuses.find(b => b.stat === "t")?.value, 3);
  assert.equal(ev.charBonuses.find(b => b.stat === "wp")?.value, 2);
  assert.equal(ev.charBonuses.find(b => b.stat === "ag")?.value, 3);

  // Художественное «сверхъестественными чувствами» не должно давать charBonuses
  const blur = BY_NAME.get("Blur / Размытие");
  assert.equal(blur.system.effects.charBonuses.length, 0);
});

test("5. Щиты, снижение урона и AP/укрытия (Force Dome, Warp Field, Bastion, Fortress of Mists и др.)", () => {
  const dome = BY_NAME.get("Force Dome / Силовой Купол");
  assert.equal(dome.system.effects.shieldType, "dome");
  assert.equal(evaluatePsyEffects(dome, EVAL_CTX).forceFieldRating, 25);
  assert.equal(evaluatePsyEffects(dome, { ...EVAL_CTX, pr: 12 }).forceFieldRating, 50, "Кэп 1–50 при PR=12");

  const warpField = BY_NAME.get("Warp Field / Варп Поле");
  assert.equal(warpField.system.effects.shieldType, "deflector");
  assert.equal(evaluatePsyEffects(warpField, EVAL_CTX).forceFieldRating, 25);

  const spiritshield = BY_NAME.get("Spiritshield / Духовный Щит");
  assert.equal(evaluatePsyEffects(spiritshield, EVAL_CTX).forceFieldRating, 35, "7×PR (исправлен старый баг с 7)");

  const empyric = BY_NAME.get("Empyric Shield / Эмпирический Щит");
  assert.equal(evaluatePsyEffects(empyric, EVAL_CTX).forceFieldRating, 30, "10×Cor.b = 30 при Cor.b=3");

  const aegis = BY_NAME.get("Aegis Eternal / Вечная Эгида");
  assert.equal(evaluatePsyEffects(aegis, EVAL_CTX).forceFieldRating, 25, "10+3×PR при PR=5");
  assert.equal(evaluatePsyEffects(aegis, { ...EVAL_CTX, pr: 12 }).forceFieldRating, 35, "Кэп 35 при PR=12");

  const ghost = BY_NAME.get("Ghost Storm / Призрачный Шторм");
  assert.equal(ghost.system.effects.shieldType, "penetrating");
  assert.equal(evaluatePsyEffects(ghost, EVAL_CTX).forceFieldRating, 65);

  const bastion = BY_NAME.get("Bastion of the Imperium / Оплот Империума");
  assert.equal(evaluatePsyEffects(bastion, EVAL_CTX).armourAll, 5, "Уменьшение урона на PR");

  const mists = BY_NAME.get("Fortress of Mists / Крепость Туманов");
  assert.equal(evaluatePsyEffects(mists, EVAL_CTX).armourAll, 15, "Укрытие AP 3×PR");

  const tkShield = BY_NAME.get("Telekinetic Shield / Телекинетический Щит");
  assert.equal(evaluatePsyEffects(tkShield, EVAL_CTX).armourAll, 5, "+PR к AP на все части тела");

  const armRes = BY_NAME.get("Armoured Resilience / Бронированная Стойкость");
  assert.equal(evaluatePsyEffects(armRes, { ...EVAL_CTX, pr: 4 }).armourAll, 4, "+PR к AP (при PR=4 → 4)");
  assert.equal(evaluatePsyEffects(armRes, { ...EVAL_CTX, pr: 10 }).armourAll, 6, "Кэп +6 AP при PR=10");

  const bridge = BY_NAME.get("Shimmering Bridge / Мерцающий Мост");
  assert.equal(evaluatePsyEffects(bridge, EVAL_CTX).armourAll, 10, "Укрытие AP 10 (устранён баг +1 AP из 1d5+1)");
});

test("6. Преимущество/Помеха по всем областям, снятие Усталости и экономика Реакций", () => {
  // Преимущество / Помеха
  const ride = evaluatePsyEffects(BY_NAME.get("Ride the Winds / Оседлать Ветра"), EVAL_CTX);
  assert.ok(ride.testMods.some(t => t.scope === "dodge" && t.adv === true));

  const unkind = evaluatePsyEffects(BY_NAME.get("Unkindness of Deliverance / Кара Избавления"), EVAL_CTX);
  assert.ok(unkind.testMods.some(t => t.scope === "bs" && t.dis === true));

  const weaves = evaluatePsyEffects(BY_NAME.get("Weaves Of Fate / Плетения Судьбы"), EVAL_CTX);
  assert.ok(weaves.testMods.some(t => t.scope === "command" && t.mod === 25 && t.adv === true));

  const feelPain = evaluatePsyEffects(BY_NAME.get("Feel Pain / Почувствуй Боль"), EVAL_CTX);
  assert.ok(feelPain.testMods.some(t => t.scope === "ws" && t.adv === true));

  // Защита от художественного «тактическое преимущество» и отрицаний
  const reaperGaze = BY_NAME.get("Reaper's Gaze / Взгляд Жнеца");
  assert.equal(reaperGaze.system.effects.testMods.some(t => t.adv === true), false, "Художественное «тактическое преимущество» не компилируется в Преимущество");

  // Альтернативные формулировки снятия Усталости
  const enduring = evaluatePsyEffects(BY_NAME.get("Enduring Faith / Неутомимая вера"), EVAL_CTX);
  assert.equal(enduring.clearFatigue, 3, "по 1 уровню Усталости за каждый Успех (deg=3)");

  const codex = evaluatePsyEffects(BY_NAME.get("Word Of The Codex Astartes / Слово Кодекса Астартес"), EVAL_CTX);
  assert.equal(codex.clearFatigue, 1);
  assert.ok(codex.clearConditions.includes("stupor"));

  const mother = evaluatePsyEffects(BY_NAME.get("Mother Nature's Care / Забота Матери Природы"), EVAL_CTX);
  assert.equal(mother.clearFatigue, "all");

  const greatness = evaluatePsyEffects(BY_NAME.get("Word of Greatness / Слово Величия"), EVAL_CTX);
  assert.equal(greatness.clearFatigue, "all");
  assert.ok(greatness.clearConditions.includes("stunned") && greatness.clearConditions.includes("stupor"));

  // «не снимает» не должно компилироваться как clearFatigue
  const toBoard = BY_NAME.get("To Board!!! / На Абордаж!!!");
  assert.equal(toBoard.system.effects.clearFatigue, "");

  // Реакции («одну дополнительную реакцию» и «+2 дополнительные Реакции»)
  assert.equal(BY_NAME.get("Enhance / Озарение").system.effects.extraReactions, 1);
  assert.equal(BY_NAME.get("Temporal Surge / Темпоральный Скачок").system.effects.extraReactions, 1);
  assert.equal(BY_NAME.get("Noble Praetorian / Благородный Преторианец").system.effects.extraReactions, 2);
});

test("7. Кураторские переопределения по 13 целевым дисциплинам точны и без галлюцинаций на нарративных силах", () => {
  // Нарративные силы остаются чистыми
  for (const narrName of [
    "Spark / Искра",
    "Wisp / Светлячок",
    "Stench / Вонь",
    "Personal Augury / Персональное Предсказание"
  ]) {
    const p = BY_NAME.get(narrName);
    assert.ok(p, narrName);
    assert.equal(hasPsyBuffEffect(evaluatePsyEffects(p, EVAL_CTX)), false, `${narrName} не должна иметь выдуманных баффов`);
  }

  // Выборочная проверка точных формул по всем 13 дисциплинам
  const check = (name, fn) => {
    const p = BY_NAME.get(name);
    assert.ok(p, `Сила отсутствует: ${name}`);
    fn(p, evaluatePsyEffects(p, EVAL_CTX));
  };

  check("Soul Sight / Видение Душ", (_p, ev) => assert.ok(ev.testMods.some(t => t.scope === "awareness" && t.mod === 30)));
  check("Aspect of Stone / Аспект Камня", (_p, ev) => assert.equal(ev.charBonuses.find(b => b.stat === "t")?.value, 3));
  check("Dragon Scales / Чешуя Дракона", (_p, ev) => {
    assert.equal(ev.armourAll, 5);
    assert.ok(ev.specialTags.includes("immuneFlame"));
  });
  check("Call to Battle / Воззвание к Битве", (_p, ev) => {
    assert.equal(ev.extraReactions, 1);
    assert.equal(ev.charValueBonuses.find(b => b.stat === "ws")?.value, 15);
    assert.ok(ev.testMods.some(t => t.scope === "wp" && t.mod === -30));
  });
  check("Heresy’s Price / Цена ереси", (_p, ev) => {
    assert.equal(ev.charValueBonuses.find(b => b.stat === "ws")?.value, -15);
    assert.ok(ev.testMods.some(t => t.scope === "dodge" && t.mod === -15));
  });
  check("Null Zone / Нуль Зона (Жаба)", (_p, ev) => {
    assert.ok(ev.testMods.some(t => t.scope === "psy" && t.mod === -35), "-25 - PR(5) - W.b(5) = -35");
  });
  check("Fists Of Gork / Кулаки Горки", (_p, ev) => {
    assert.equal(ev.weaponBuff.enabled, true);
    assert.equal(ev.weaponBuff.penMod, 5);
    assert.ok(ev.weaponBuff.addProps.some(x => x.key === "force"));
    assert.ok(ev.weaponBuff.addProps.some(x => x.key === "mighty"));
  });
  check("Chronostasis / Хроностазис", (_p, ev) => assert.equal(ev.flyerRating, 4));
  check("Umbral Halo / Мрачный Нимб", (_p, ev) => {
    assert.equal(ev.fearRating, 2);
    assert.equal(ev.fearAura, true);
  });
  check("Precognitive Strike / Прекогнитивный Удар", (_p, ev) => assert.ok(ev.testMods.some(t => t.scope === "attack" && t.mod === 25)));
  check("Nightmare Mantle / Мантия Кошмаров", (_p, ev) => assert.equal(ev.fearRating, 3));
  check("Second Sight / Второе Зрение", (_p, ev) => assert.ok(ev.grantedTraits.includes("Dark Sight")));
  check("Hammerhand / Молоторукий", (_p, ev) => {
    assert.equal(ev.weaponBuff.damageMod, 5);
    assert.equal(ev.weaponBuff.penMod, 3);
  });
  check("Force Barrier / Силовой Барьер", (_p, ev) => assert.equal(ev.armourAll, 20));
});

test("8. Сильный прирост покрытия над базой 525/1175 и 100% целостность схемы всех 1 175 сил", () => {
  assert.equal(PSYCHIC_POWERS_LIBRARY.length, 1175);

  const allowedEffectKeys = new Set(Object.keys(SYSTEM_DEFAULTS.Item.psychicPower.effects));
  const allowedTags = new Set(SPECIAL_TAG_KEYS);
  const allowedConds = new Set(Object.keys(PSY_CONDITIONS_MAP));
  const allowedShieldTypes = new Set(["dome", "deflector", "penetrating"]);

  // Ни одного «сиротского» ключа в кураторских переопределениях
  for (const name of Object.keys(PSY_CURATED_OVERRIDES)) {
    assert.ok(BY_NAME.has(name), `Несуществующая сила в PSY_CURATED_OVERRIDES: ${name}`);
  }
  assert.ok(Object.keys(PSY_CURATED_OVERRIDES).length >= 110, "Расширенный набор кураторских переопределений");

  let mechOrDmg = 0;
  let mechOnly = 0;
  let buffReady = 0;

  for (const p of PSYCHIC_POWERS_LIBRARY) {
    const s = p.system;
    const ef = s.effects || {};
    for (const k of Object.keys(ef)) {
      assert.ok(allowedEffectKeys.has(k), `${p.name}: незадекларированный ключ effects.${k}`);
    }
    assert.ok(allowedShieldTypes.has(ef.shieldType), `${p.name}: невалидный shieldType=${ef.shieldType}`);
    for (const t of (ef.specialTags || [])) {
      assert.ok(allowedTags.has(t), `${p.name}: невалидный specialTag=${t}`);
    }
    for (const c of (ef.clearConditions || [])) {
      assert.ok(allowedConds.has(c), `${p.name}: невалидный clearCondition=${c}`);
    }
    for (const c of (ef.inflictConditions || [])) {
      assert.ok(allowedConds.has(c.key), `${p.name}: невалидный inflictCondition=${c.key}`);
    }
    for (const pr of (s.profiles || [])) {
      for (const wp of (pr.weaponProps || [])) {
        assert.ok(WEAPON_PROPERTIES[wp.key], `${p.name}: неизвестное свойство профиля ${wp.key}`);
      }
      if (pr.damage && pr.damage !== "0") {
        const ex = psyExpr(pr.damage, EVAL_CTX);
        assert.ok(ex && !/NaN|undefined/.test(ex), `${p.name}: битая формула профиля ${pr.damage}`);
      }
    }
    for (const wp of (ef.weaponBuff?.addProps || [])) {
      assert.ok(WEAPON_PROPERTIES[wp.key], `${p.name}: неизвестное свойство weaponBuff ${wp.key}`);
    }

    const ev = evaluatePsyEffects(p, EVAL_CTX);
    const ae = buildPsyActiveEffectData(p, ev, { durationRounds: 3 });
    for (const ch of ae.changes) {
      assert.ok(Number.isFinite(Number(ch.value)), `${p.name}: нечисловой AE change ${ch.key}=${ch.value}`);
    }

    const m = hasStructuredMech(s);
    const d = Boolean(s.damage || s.profiles?.length);
    if (m) mechOnly++;
    if (m || d) mechOrDmg++;
    if (hasPsyBuffEffect(ev)) buffReady++;
  }

  // Сильный прирост над старой базой 525/1175 (mech|dmg), 380 (mech), 244 (buff)
  assert.ok(mechOrDmg >= 690, `Ожидали >= 690 скомпилированных сил (база 525), получено ${mechOrDmg}`);
  assert.ok(mechOnly >= 540, `Ожидали >= 540 сил со структурированными эффектами (база 380), получено ${mechOnly}`);
  assert.ok(buffReady >= 400, `Ожидали >= 400 ActiveEffect-баффов/дебаффов (база 244), получено ${buffReady}`);
});
