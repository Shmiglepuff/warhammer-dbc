// tests/combat-nimble-size-wheel.test.mjs
// Регрессионные тесты v0.5.12:
//  • Nimble (Проворный) + дедупликация Size (Размер) на Астартес, демонах и бестиарии;
//  • Каноничный расчёт модификаторов атаки по цели (computeTargetAttackModifiers);
//  • Переработка элитного архетипа «Повелитель Когтя» и синхронизация world-sync;
//  • Радиальное позиционирование панели Колеса действий и safe-triangle защита от ложных переключений.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { effectiveNimble } from "../module/helpers/physiology.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { computeTargetAttackModifiers, computeAimBonus } from "../module/combat/target-modifiers.mjs";
import { NL_ELITES_RAW } from "../module/constants/nightlords-elites.mjs";
import { NL_CLAWLORD_OBSOLETE } from "../module/nightlords/library.mjs";
import { TRAIT_LIBRARY } from "../module/constants/traits-library.mjs";
import { eliteCharParts } from "../module/sheets/character/elite-become.mjs";
import { buildCanonicalCatalog, planActorSync } from "../module/seed/world-sync.mjs";
import { computeWheelPanelPlacement, isPointInSafeTriangle } from "../module/apps/action-wheel-layout.mjs";

function makeChars(overrides = {}) {
  const keys = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"];
  const out = {};
  for (const k of keys) {
    out[k] = { base: 40, advance: 0, improvement: 0, supernatural: 0, cost: 0, ...(overrides[k] || {}) };
  }
  return out;
}

function makeActor({
  type = "character",
  race = "astartes",
  size = 0,
  items = [],
  conditions = {},
  meleeStance = "standard",
  eliteArchetype = "",
  eliteArchetypes = [],
  flags = {}
} = {}) {
  const actor = {
    id: "act-" + Math.random().toString(36).slice(2, 8),
    type,
    name: "Тестовый Актёр",
    flags,
    system: {
      race,
      alignment: "chaos",
      size,
      eliteArchetype,
      eliteArchetypes,
      meleeStance,
      conditions,
      characteristics: makeChars(),
      fatigue: { value: 0, max: 0 },
      cognition: { value: 0, max: 0, regen: 0 },
      energy: { value: 0, max: 0 },
      fate: { value: 2, max: 2 },
      corruption: { value: 0, limit: 100 },
      insanity: { value: 0 },
      skills: {},
      groupSkills: {}
    },
    items
  };
  prepareCharacterData(actor);
  return actor;
}

const ASTARTES_PA = {
  id: "arm-pa", type: "armor", name: "Силовой доспех Легиона",
  system: { equipped: true, armorType: "power", head: 8, body: 10, leftArm: 8, rightArm: 8, leftLeg: 8, rightLeg: 8 }
};
const TERMINATOR_PA = {
  id: "arm-term", type: "armor", name: "Терминаторский доспех Катафракт",
  system: { equipped: true, armorType: "terminator", head: 14, body: 14, leftArm: 14, rightArm: 14, leftLeg: 14, rightLeg: 14 }
};
const BLACK_CARAPACE = {
  id: "imp-bc", type: "implant", name: "Чёрный Панцирь / Black Carapace",
  flags: { "warhammer-dbc": { installed: true } },
  system: { installed: true, slug: "black-carapace" }
};
const NIMBLE_ZERO = {
  id: "tr-nim0", type: "trait", name: "Nimble / Проворный",
  system: { rating: 0, hasRating: false }
};
const SIZE_ONE = {
  id: "tr-sz1", type: "trait", name: "Size (1) / Размер (1)",
  system: { rating: 1, hasRating: true, effects: { sizeMod: 1 } }
};

test("Nimble: дефолт 10 при rating=0 (из старого компендиума), сохранение в PA с Чёрным Панцирем и потеря в Терминаторе", () => {
  // 1. В библиотеке TRAIT_LIBRARY теперь рейтинг 10 и hasRating=true.
  const libNimble = TRAIT_LIBRARY.find(t => /^Nimble\b/i.test(t.name));
  assert.ok(libNimble, "Nimble должен быть в TRAIT_LIBRARY");
  assert.equal(libNimble.system.rating, 10);
  assert.equal(libNimble.system.hasRating, true);

  // 2. Актёр со старым трейтом Nimble / Проворный (rating: 0) в силовом доспехе + Чёрный Панцирь -> effectiveNimble.value = 10.
  const sm = makeActor({ race: "astartes", size: 0, items: [ASTARTES_PA, BLACK_CARAPACE, NIMBLE_ZERO, SIZE_ONE] });
  assert.equal(sm.system.nimble.value, 10);
  assert.equal(sm.system.nimble.base, 10);
  assert.equal(sm.system.sizeTotal, 1);

  // 3. Астартес в Терминаторском доспехе теряет Nimble.
  const term = makeActor({ race: "astartes", size: 0, items: [TERMINATOR_PA, BLACK_CARAPACE, NIMBLE_ZERO, SIZE_ONE] });
  assert.equal(term.system.nimble.value, 0);
  assert.match(term.system.nimble.note, /Терминатор/i);

  // 4. Обычный человек в силовом доспехе без Чёрного Панциря теряет Nimble.
  const humanPa = makeActor({ race: "human", size: 0, items: [ASTARTES_PA, NIMBLE_ZERO] });
  assert.equal(humanPa.system.nimble.value, 0);
  assert.match(humanPa.system.nimble.note, /Чёрного Панциря/i);

  // 5. Демон (type="daemon") с Nimble (20) получает system.nimble.value = 20.
  const daemon = makeActor({
    type: "daemon", race: "daemon", size: 0,
    items: [{ id: "dn", type: "trait", name: "Nimble (20)", system: { rating: 0 } }]
  });
  assert.equal(daemon.system.nimble?.value, 20);
  assert.equal(effectiveNimble(daemon, null).value, 20);
});

test("Size: дедупликация категориального Size (N) и system.size (без двойного счёта +20 у бестиария)", () => {
  // Бестиарий: system.size = 1 И черта Size (1) -> должно быть sizeTotal = 1 (не 2!).
  const forgeSM = makeActor({ race: "astartes", size: 1, items: [SIZE_ONE, NIMBLE_ZERO, ASTARTES_PA, BLACK_CARAPACE] });
  assert.equal(forgeSM.system.sizeTotal, 1);
  assert.equal(forgeSM.system.sizeMod, 0);

  // Облитератор: system.size = 1 + Size (1) + Size (2) -> берём максимальную категорию 2 (не 4!).
  const oblit = makeActor({
    race: "astartes", size: 1,
    items: [SIZE_ONE, { id: "tr-sz2", type: "trait", name: "Size (2)", system: { rating: 2 } }]
  });
  assert.equal(oblit.system.sizeTotal, 2);

  // Гаргантюа: system.size = 6 + Size (6) -> 6 (не 12!).
  const garg = makeActor({
    race: "tyranid", size: 6,
    items: [{ id: "tr-sz6", type: "trait", name: "Size (6)", system: { rating: 6 } }]
  });
  assert.equal(garg.system.sizeTotal, 6);

  // Ратлинг / Грот: system.size = -1 + Size (-1) -> -1 (не -2!).
  const grot = makeActor({
    race: "ork", size: -1,
    items: [{ id: "tr-szm1", type: "trait", name: "Size (-1)", system: { rating: -1 } }]
  });
  assert.equal(grot.system.sizeTotal, -1);

  // Игрок Астартес: system.size = 0 + Size (1) -> 1.
  const pcSM = makeActor({ race: "astartes", size: 0, items: [SIZE_ONE] });
  assert.equal(pcSM.system.sizeTotal, 1);

  // Аддитивные дельты (Одержимый «Гигант» effects.sizeMod = +1 и черта «Size (+1) / Неуничтожимый») складываются с категорией.
  const possessed = makeActor({
    race: "astartes", size: 0,
    items: [
      SIZE_ONE,
      { id: "tr-gig", type: "trait", name: "Гигант", system: { effects: { sizeMod: 1 } } }
    ]
  });
  assert.equal(possessed.system.sizeTotal, 2);

  const indom = makeActor({
    race: "astartes", size: 1,
    items: [SIZE_ONE, { id: "tr-plus", type: "trait", name: "Size (+1) / Неуничтожимый", system: {} }]
  });
  assert.equal(indom.system.sizeTotal, 2);

  // Броня с sizeMin: 1 (Максимус) поднимает Size человека 0 до 1.
  const maximus = makeActor({
    race: "human", size: 0,
    items: [{ id: "arm-max", type: "armor", name: "Максимус", system: { equipped: true, sizeMin: 1 } }]
  });
  assert.equal(maximus.system.sizeTotal, 1);
});

test("computeTargetAttackModifiers: канон DoomBC для Астартес vs Астартес, Человек vs Астартес, Оглушённый, Лёжа, Орда и Точное", () => {
  const sm = makeActor({ race: "astartes", size: 1, items: [SIZE_ONE, NIMBLE_ZERO, ASTARTES_PA, BLACK_CARAPACE] });
  const term = makeActor({ race: "astartes", size: 1, items: [SIZE_ONE, NIMBLE_ZERO, TERMINATOR_PA, BLACK_CARAPACE] });
  const stunnedSm = makeActor({
    race: "astartes", size: 1, conditions: { stunned: true },
    items: [SIZE_ONE, NIMBLE_ZERO, ASTARTES_PA, BLACK_CARAPACE]
  });
  const proneSm = makeActor({
    race: "astartes", size: 1, conditions: { prone: true },
    items: [SIZE_ONE, NIMBLE_ZERO, ASTARTES_PA, BLACK_CARAPACE]
  });
  const helplessSm = makeActor({
    race: "astartes", size: 1, conditions: { helpless: true },
    items: [SIZE_ONE, NIMBLE_ZERO, ASTARTES_PA, BLACK_CARAPACE]
  });
  const smallTarget = makeActor({ race: "human", size: -1, items: [] });

  // По обычному Астартес: Size +1 (+10) и Nimble 10 (-10) взаимно гасятся -> 0 (независимо от размера атакующего!).
  const mSm = computeTargetAttackModifiers(sm, { isMelee: false });
  assert.equal(mSm.sizeMod, 10);
  assert.equal(mSm.nimbleMod, -10);
  assert.equal(mSm.totalMod, 0);

  // По Терминатору: Nimble снят броней -> Size +10 остаётся.
  const mTerm = computeTargetAttackModifiers(term, { isMelee: false });
  assert.equal(mTerm.sizeMod, 10);
  assert.equal(mTerm.nimbleMod, 0);
  assert.equal(mTerm.totalMod, 10);

  // По Оглушённому Астартес: Nimble временно не работает (0) + Size (+10) + Stunned (+20) = +30.
  const mStun = computeTargetAttackModifiers(stunnedSm, { isMelee: true });
  assert.equal(mStun.sizeMod, 10);
  assert.equal(mStun.nimbleMod, 0);
  assert.equal(mStun.nimble.suppressed, true);
  assert.equal(mStun.stunnedMod, 20);
  assert.equal(mStun.totalMod, 30);

  // По лежащей цели: вдаль -20, в упор (Point Blank) 0, в ближнем бою +20 (DoomBC стр. 43).
  assert.equal(computeTargetAttackModifiers(proneSm, { isMelee: false, pointBlank: false }).proneMod, -20);
  assert.equal(computeTargetAttackModifiers(proneSm, { isMelee: false, pointBlank: true }).proneMod, 0);
  assert.equal(computeTargetAttackModifiers(proneSm, { isMelee: true }).proneMod, 20);

  // По Беспомощной цели: вдаль +30 (и Nimble снят), в ближнем — автопопадание.
  const mHelpR = computeTargetAttackModifiers(helplessSm, { isMelee: false });
  assert.equal(mHelpR.nimbleMod, 0);
  assert.equal(mHelpR.helplessRangedMod, 30);
  assert.equal(mHelpR.totalMod, 40);
  const mHelpM = computeTargetAttackModifiers(helplessSm, { isMelee: true });
  assert.equal(mHelpM.helpless, true);

  // По Орде: размер берётся из system.derived.magSize.
  const horde = { type: "horde", system: { derived: { magSize: 3 }, conditions: {} }, items: [] };
  const mHorde = computeTargetAttackModifiers(horde, { isMelee: false });
  assert.equal(mHorde.tgtSize, 3);
  assert.equal(mHorde.sizeMod, 30);

  // Эльдарское свойство Precise / Точное игнорирует отрицательный модификатор размера.
  const mPrec = computeTargetAttackModifiers(smallTarget, { isMelee: false, wp: { eldarPrecise: true } });
  assert.equal(mPrec.sizeMod, 0);
  const mNorm = computeTargetAttackModifiers(smallTarget, { isMelee: false, wp: { eldarPrecise: false } });
  assert.equal(mNorm.sizeMod, -10);

  // computeAimBonus корректно считает прицеливание и капы (Accurate, Eldar Accurate, extraAimMod).
  assert.equal(computeAimBonus("half", {}, "single"), 10);
  assert.equal(computeAimBonus("full", {}, "single", { extraAimMod: 5 }), 25);
  assert.equal(computeAimBonus("half", { eldarAccurate: true }, "single"), 20);
  assert.equal(computeAimBonus("full", { eldarAccurate: true }, "single"), 40);
});

test("Повелитель Когтя: переработка по документу, uncapped Fear (2)+1=3 и world-sync миграция", () => {
  const claw = NL_ELITES_RAW.find(e => e.name === "Повелитель Когтя");
  assert.ok(claw, "Повелитель Когтя должен быть в NL_ELITES_RAW");
  assert.equal(claw.charBonus, "+5 F, +3 WS, +3 BS, +5 к любой характеристике");
  assert.equal(claw.freeTraits, "Fear (2)");
  assert.equal(claw.freeTalents, "Combat Master, Frontline Commander, Into the Jaws of Hell");

  // Трейт «Трон на Лезвии (изъян)» удалён и перенесён в obsolete.
  assert.equal(claw.traits.some(t => /Трон на Лезвии/i.test(t[0])), false);
  assert.ok(NL_CLAWLORD_OBSOLETE.traits.includes("Трон на Лезвии (изъян)"));
  assert.ok(NL_CLAWLORD_OBSOLETE.talents.includes("Jaw of the Claw / Хватка Когтя"));

  // Таланты соответствуют документу (кортежи [name, tier, "Бог, Треб.", text]).
  const byName = new Map(claw.talents.map(t => [t[0], { tier: t[1], meta: t[2], text: t[3] }]));
  assert.match(byName.get("Pincer / Клещи")?.meta || "", /^Слаанеш/);
  assert.match(byName.get("Cunning Trick / Хитрый Приём")?.meta || "", /^Тзинч/);
  assert.match(byName.get("Trophy of the Rival / Трофей Соперника")?.meta || "", /^Кхорн/);
  assert.match(byName.get("Ave Dominus Nox / Слава Повелителю Ночи")?.text || "", /30 м/);
  assert.match(byName.get("Ave Dominus Nox / Слава Повелителю Ночи")?.text || "", /\+20 и \+1d10/);

  // eliteCharParts разбирает «+5 к любой характеристике».
  const parts = eliteCharParts(claw.charBonus);
  assert.equal(parts.length, 4);
  assert.equal(parts[3].stats.length, 9);
  assert.equal(parts[3].amount, 5);

  // Uncapped nlClaw.fearBonus: Fear (2) + 1 за убитую Добычу -> Fear (3).
  const lord = makeActor({
    race: "astartes",
    eliteArchetype: "Повелитель Когтя",
    flags: { "warhammer-dbc": { nlClaw: { fearBonus: 1, orders: 4 } } },
    items: [{ id: "f2", type: "trait", name: "Fear (2)", system: { rating: 2, hasRating: true } }]
  });
  assert.equal(lord.system.fearRating, 3);

  // world-sync сохраняет выбранную характеристику («s») на маркере и переименовывает Jaw of the Claw -> Pincer / Клещи.
  const pincerCanon = {
    name: "Pincer / Клещи",
    type: "talent",
    system: { tier: 1, god: "Слаанеш", specialization: "Элитный архетип: Повелитель Когтя", benefit: "Клещи" }
  };
  const catalog = buildCanonicalCatalog({
    elites: [claw],
    talents: [pincerCanon],
    eliteTalents: [pincerCanon],
    eliteTraits: claw.traits.map(([name, benefit]) => ({
      name, type: "trait", system: { source: "Элитный архетип: Повелитель Когтя", benefit }
    })),
    obsoleteElites: [NL_CLAWLORD_OBSOLETE]
  });
  const existingLord = {
    id: "lord1",
    type: "character",
    system: { eliteArchetypes: [{ name: "Повелитель Когтя", xp: 3000, order: 1 }] },
    items: [
      {
        id: "mk1", type: "trait", name: "Элитный архетип: Повелитель Когтя",
        flags: { "warhammer-dbc": { eliteMarker: { wounds: 0 }, eliteGrant: "Повелитель Когтя" } },
        system: {
          effects: {
            charValueBonuses: [
              { stat: "fel", value: 5 },
              { stat: "ws", value: 3 },
              { stat: "bs", value: 3 },
              { stat: "s", value: 5 }
            ]
          }
        }
      },
      {
        id: "old-flaw", type: "trait", name: "Трон на Лезвии (изъян)",
        flags: { "warhammer-dbc": { eliteGrant: "Повелитель Когтя" } },
        system: { source: "Элитный архетип: Повелитель Когтя" }
      },
      {
        id: "old-jaw", type: "talent", name: "Jaw of the Claw / Хватка Когтя",
        system: { specialization: "Элитный архетип: Повелитель Когтя", god: "Неделимый" }
      },
      {
        id: "old-fear1", type: "trait", name: "Fear (1) / Страх (1)",
        flags: { "warhammer-dbc": { eliteGrant: "Повелитель Когтя" } },
        system: { hasRating: true, rating: 1, effects: { fearRating: 1 } }
      }
    ]
  };
  const plan = planActorSync(existingLord, catalog);
  const mkUpd = plan.itemUpdates.find(u => u._id === "mk1");
  // Бонусы на маркере сохраняют выбор игрока «s» (+5) и не затирают его!
  if (mkUpd && mkUpd["system.effects.charValueBonuses"]) {
    assert.deepEqual(mkUpd["system.effects.charValueBonuses"].map(b => b.stat), ["fel", "ws", "bs", "s"]);
  }
  const jawUpd = plan.itemUpdates.find(u => u._id === "old-jaw");
  assert.equal(jawUpd?.name, "Pincer / Клещи");
  assert.equal(jawUpd?.["system.god"], "Слаанеш");
  const fearUpd = plan.itemUpdates.find(u => u._id === "old-fear1");
  assert.equal(fearUpd?.["system.rating"], 2);
  assert.equal(fearUpd?.["system.effects.fearRating"], 2);
  // Старый изъян либо удалён, либо атомарно заменён новым трейтом архетипа (не остался «Трон на Лезвии»).
  const flawDeleted = plan.itemDeletes.includes("old-flaw");
  const flawReplaced = plan.itemUpdates.some(u => u._id === "old-flaw" && u.name && !/Трон на Лезвии/i.test(u.name));
  assert.ok(flawDeleted || flawReplaced, "Устаревший трейт «Трон на Лезвии (изъян)» должен быть убран или заменён");
});

test("Action Wheel: панель открывается напротив наведённого сектора, не уходит за экран и защищена safe-triangle", () => {
  const base = {
    totalSectors: 8, wheelX: 960, wheelY: 540,
    panelW: 420, panelH: 240, viewportW: 1920, viewportH: 1080, maxRight: 1600, minLeft: 56
  };

  // Все 8 секторов в центре экрана открываются точно напротив своего сектора:
  const pTop   = computeWheelPanelPlacement({ ...base, segIndex: 0 }); // 0°   АТАКА
  const pTR    = computeWheelPanelPlacement({ ...base, segIndex: 1 }); // 45°  ЗАЩИТА
  const pR     = computeWheelPanelPlacement({ ...base, segIndex: 2 }); // 90°  НОЧЬ
  const pBR    = computeWheelPanelPlacement({ ...base, segIndex: 3 }); // 135° ХОД
  const pBot   = computeWheelPanelPlacement({ ...base, segIndex: 4 }); // 180° ТЕСТЫ
  const pBL    = computeWheelPanelPlacement({ ...base, segIndex: 5 }); // 225° ПРИКАЗ
  const pL     = computeWheelPanelPlacement({ ...base, segIndex: 6 }); // 270° СТАТУС
  const pTL    = computeWheelPanelPlacement({ ...base, segIndex: 7 }); // 315° ЕЩЁ

  assert.equal(pTop.side, "top");
  assert.equal(pTop.left, -210);
  assert.ok(pTop.top <= -158 - 240);

  assert.equal(pTR.side, "right");
  assert.equal(pR.side, "right");
  assert.equal(pBR.side, "right");
  assert.ok(pTR.top < pR.top && pR.top < pBR.top, "Угловые правые сектора выравниваются по высоте");

  assert.equal(pBot.side, "bottom");
  assert.equal(pBot.left, -210);
  assert.ok(pBot.top >= 158);

  assert.equal(pBL.side, "left");
  assert.equal(pL.side, "left");
  assert.equal(pTL.side, "left");
  assert.ok(pTL.top < pL.top && pL.top < pBL.top, "Сектор «Ещё» (315°) открывается слева напротив себя, выше «Статуса»");

  // Краевой обход: колесо у левого края, сектор «Ещё» (315°) должен перейти НАВЕРХ (рядом с сектором), а не на другой конец колеса!
  const nearLeft = computeWheelPanelPlacement({ ...base, wheelX: 220, wheelY: 540, segIndex: 7 });
  assert.equal(nearLeft.side, "top");
  assert.ok(220 + nearLeft.left >= 56, "Не выходит за minLeft");

  // Колесо у правого сайдбара, сектор «Защита» (45°) должен перейти НАВЕРХ.
  const nearRight = computeWheelPanelPlacement({ ...base, wheelX: 1400, wheelY: 540, maxRight: 1600, segIndex: 1 });
  assert.equal(nearRight.side, "top");
  assert.ok(1400 + nearRight.left + 420 <= 1600, "Не залезает под сайдбар Foundry");

  // Колесо у верхнего края, сектор «Атака» (0°) не перекрывает колесо — уходит вбок.
  const nearTop = computeWheelPanelPlacement({ ...base, wheelX: 960, wheelY: 220, panelH: 300, segIndex: 0 });
  assert.ok(nearTop.side === "right" || nearTop.side === "left");
  assert.ok(220 + nearTop.top >= 12);

  // Safe-triangle: движение по диагонали к открытой правой панели защищено, а движение прочь от панели — нет.
  const rightRect = { left: 798, right: 1218, top: 220, bottom: 520 };
  assert.equal(
    isPointInSafeTriangle(710, 340, { x: 640, y: 310 }, rightRect, "right", { prev: { x: 675, y: 325 } }),
    true
  );
  // Движение назад/вниз-влево (отдаление от правой панели) сразу разрешает переключение.
  assert.equal(
    isPointInSafeTriangle(610, 420, { x: 640, y: 310 }, rightRect, "right", { prev: { x: 630, y: 360 } }),
    false
  );
  // Для верхней панели движение вниз к боковому сектору — вне конуса (0 мс переключение).
  const topRect = { left: 430, right: 850, top: 100, bottom: 320 };
  assert.equal(
    isPointInSafeTriangle(710, 410, { x: 640, y: 380 }, topRect, "top", { prev: { x: 670, y: 392 } }),
    false
  );
});

test("Bestiary & ActorSheet: существа из Кузницы/Бестиария не открывают мастер создания и получают displayName=30", () => {
  const root = process.cwd();
  const sheetSrc = fs.readFileSync(path.join(root, "module/sheets/actor-sheet.mjs"), "utf8");
  const engineSrc = fs.readFileSync(path.join(root, "module/apps/bestiary-engine.mjs"), "utf8");
  const actorsSeedSrc = fs.readFileSync(path.join(root, "module/seed/libraries/actors.mjs"), "utf8");

  // 1. actor-sheet.mjs объявляет isChar и показывает экран «Зарегистрировать нового персонажа» только пустым character без bestiary и без предметов.
  assert.match(sheetSrc, /const\s+isChar\s*=\s*this\.actor\.type\s*===\s*"character";[\s\S]{0,200}isBlankCharacter\s*=\s*isChar[\s\S]*?!this\.actor\.getFlag\("warhammer-dbc",\s*"setupDone"\)[\s\S]*?!this\.actor\.getFlag\("warhammer-dbc",\s*"bestiary"\)[\s\S]*?!hasItems/);

  // 2. Кузница Бестиария (и Орды) проставляет setupDone: true и displayName: 30 («Всем при наведении»).
  assert.match(engineSrc, /displayName:\s*baseToken\.displayName\s*\?\?\s*30/);
  assert.match(engineSrc, /flags:\s*\{\s*\[NS\]:\s*\{\s*setupDone:\s*true,\s*bestiary:/);
  assert.match(engineSrc, /displayName:\s*30,\s*width:\s*2,\s*height:\s*2/);

  // 3. Сидер компендиума «Бестиарий» также проставляет setupDone: true и displayName: 30.
  assert.match(actorsSeedSrc, /displayName:\s*pt\.displayName\s*\?\?\s*30/);
  assert.match(actorsSeedSrc, /flags:\s*\{\s*"warhammer-dbc":\s*\{\s*setupDone:\s*true\s*\}\s*\}/);
});
