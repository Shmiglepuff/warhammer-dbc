// module/constants/faith-mechanics.mjs
// Чистый L1-модуль автоматизации Имперской Веры («Книга Трона» Revised, гл. VI):
//  • 14 Чудес Веры (FAITH_MIRACLE_SPECS, FAITH_MIRACLE_LIST, getFaithMiracleSpec, buildMiracleActiveEffectData)
//  • 12 Молитв Воодушевления (FAITH_PRAYER_SPECS, FAITH_PRAYER_LIST, getFaithPrayerSpec, buildPrayerActiveEffectData)
//  • 3 активных траты Истинной Веры (TRUE_FAITH_SPENDS, canSpendShieldOfSpirit, canSpendAbhorCorruption, canSpendPriceOfFlesh)
// Строго L1: без импортов из combat/, automation/, sheets/, apps/, helpers/.

export const FAITH_NS = "warhammer-dbc";

const AE_ADD = 2;

/** Нормализует название Чуда или Молитвы для надёжного поиска (EN/RU, апострофы, ё/е, пробелы). */
export function normalizeFaithName(raw) {
  return String(raw ?? "")
    .replace(/[\u2018\u2019\u201A\u201B\u0060\u00B4]/g, "'")
    .replace(/ё/gi, "е")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function _readFlag(actor, key) {
  if (!actor) return undefined;
  if (typeof actor.getFlag === "function") return actor.getFlag(FAITH_NS, key);
  return actor.flags?.[FAITH_NS]?.[key];
}

function _buildCombatDuration(rounds, combat = null) {
  const r = Number.isFinite(Number(rounds)) && Number(rounds) > 0 ? Math.floor(Number(rounds)) : null;
  if (!r) return {};
  return {
    rounds: r,
    ...(combat?.started
      ? {
          combat: combat.id,
          startRound: combat.round ?? 0,
          startTurn: combat.turn ?? 0
        }
      : {})
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. 14 ЧУДЕС ВЕРЫ (TOAD_MIRACLES — Книга Трона Revised, гл. VI)
// ═════════════════════════════════════════════════════════════════════════════

const RAW_MIRACLE_SPECS = [
  {
    key: "lightOfTheEmperor",
    name: "Light Of The Emperor / Свет Императора",
    en: "Light Of The Emperor",
    ru: "Свет Императора",
    circle: 1,
    xp: 300,
    type: "buff",
    sustained: true,
    alliesOnly: false,
    cooldown13h: false,
    targetType: "changeWb",
    img: "systems/warhammer-dbc/assets/icons/gi/sunbeams.svg",
    changes: [],
    grantedTraits: "Fearless",
    testMods: [
      { scope: "fear", label: "Свет Императора (Страх и Подавление)", mod: 30 }
    ],
    note: "Цели получают Талант Fearless (тактическое отступление допустимо) и +30 к обязательным тестам против Страха и Подавления."
  },
  {
    key: "divineDeliverance",
    name: "Divine Deliverance / Божественное Избавление",
    en: "Divine Deliverance",
    ru: "Божественное Избавление",
    circle: 1,
    xp: 300,
    type: "aura",
    sustained: false,
    alliesOnly: false,
    cooldown13h: false,
    targetType: "aura",
    img: "systems/warhammer-dbc/assets/icons/gi/spiked-halo.svg",
    changes: [],
    testMods: [],
    auraTests: [
      {
        key: "faithDeliveranceCmd",
        label: "Божественное Избавление — Командир врага",
        shortLabel: "Командир врага (тест F−10)",
        char: "fel",
        mod: -10,
        note: "Проваливший командир не может командовать и лишается бонусов Командования на число Раундов = Провалы."
      },
      {
        key: "faithDeliveranceSolo",
        label: "Божественное Избавление — Одиночный враг",
        shortLabel: "Одиночный враг (тест W−10)",
        char: "wp",
        mod: -10,
        note: "Проваливший одиночный враг не получает никаких бонусов от Командования на число Раундов = Провалы."
      }
    ],
    note: "Аура W.b×5 м: вражеские командиры проходят тест F−10, одиночные враги — W−10; при провале бонусы Командования подавляются на число Раундов, равное Провалам."
  },
  {
    key: "endlessCrusade",
    name: "Endless Crusade / Бесконечный Крестовый Поход",
    en: "Endless Crusade",
    ru: "Бесконечный Крестовый Поход",
    circle: 1,
    xp: 300,
    type: "buff",
    sustained: true,
    alliesOnly: false,
    cooldown13h: false,
    targetType: "changeWb",
    img: "systems/warhammer-dbc/assets/icons/gi/holy-symbol.svg",
    changes: [],
    instantCleanse: {
      clearConditions: ["stunned", "stupor"],
      resetFields: { stunnedRounds: 0 }
    },
    ignoreFatigueLevels: 2,
    ignoreLimbCrit: true,
    rerollRule: "Переброс (1×) против Оглушения и Ступора",
    testMods: [
      { scope: "t", label: "Бесконечный Крестовый Поход (против Оглушения и Ступора)", mod: 20 },
      { scope: "wp", label: "Бесконечный Крестовый Поход (против Ступора)", mod: 20 }
    ],
    note: "Мгновенно снимает Оглушение и Ступор. Пока поддерживается: игнор штрафов от первых 2 ур. Усталости, игнор Крит. эффектов вывода конечностей из строя (кроме смерти/утраты), +20 и 1 переброс против Оглушения и Ступора."
  },
  {
    key: "holyFusillade",
    name: "Holy Fusillade / Священная Стрельба",
    en: "Holy Fusillade",
    ru: "Священная Стрельба",
    circle: 1,
    xp: 300,
    type: "buff",
    sustained: true,
    alliesOnly: false,
    cooldown13h: false,
    targetType: "changeWb",
    img: "systems/warhammer-dbc/assets/icons/gi/sunbeams.svg",
    changes: [],
    weaponFilter: ["bolter", "flame", "melta"],
    flameSprayDodgePenalty: -10,
    testMods: [
      { scope: "bs", label: "Священная Стрельба (Болтер · Короткая очередь)", mod: 10, weaponFilter: ["bolter"], rof: "semi" },
      { scope: "bs", label: "Священная Стрельба (Болтер · Длинная очередь)", mod: 15, weaponFilter: ["bolter"], rof: "full" },
      { scope: "bs", label: "Священная Стрельба (Мельта · Одиночный выстрел)", mod: 10, weaponFilter: ["melta"], rof: "single" }
    ],
    note: "Болтер/Огнемёт/Мельта: болтер +10 BS (Короткая) / +15 BS (Длинная); мельта +10 BS (Одиночный); цели огнемётов со свойством Spray получают −10 к A на уклонение."
  },
  {
    key: "blindingRadiance",
    name: "Blinding Radiance / Ослепительное Сияние",
    en: "Blinding Radiance",
    ru: "Ослепительное Сияние",
    circle: 1,
    xp: 300,
    type: "attack",
    sustained: false,
    alliesOnly: false,
    cooldown13h: false,
    targetType: "attack",
    img: "systems/warhammer-dbc/assets/icons/gi/sun.svg",
    changes: [],
    testMods: [],
    attack: {
      range: "30 м",
      blast: 5,
      sanctified: true,
      weaponProps: "blast,blinding,sanctified",
      props: [
        { key: "blast", rating: 5 },
        { key: "blinding", rating: 1 },
        { key: "sanctified", rating: 0 }
      ],
      blindingTest: {
        key: "blinding",
        label: "Ослепляющее (1)",
        condition: "blinded",
        testChar: "per",
        testMod: -10,
        levelPerDoP: true,
        oddDoP: true,
        rounds: true,
        rating: 1
      },
      corruptionThreshold: 20,
      corruptionDamageType: "energy",
      corruptionUnsoakable: true
    },
    note: "Психический Взрыв (5), Blinding (1), Sanctified (дальность 30 м; задевает всех, вкл. союзников). Обычные фотовизоры не спасают (только Best.Q и пси-защита). Существа с Cor > 20 получают Cor.b непоглощаемого E урона."
  },
  {
    key: "divineGuidance",
    name: "Divine Guidance / Божественное Направление",
    en: "Divine Guidance",
    ru: "Божественное Направление",
    circle: 2,
    xp: 500,
    type: "buff",
    sustained: true,
    alliesOnly: false,
    cooldown13h: false,
    targetType: "changeWb",
    img: "systems/warhammer-dbc/assets/icons/gi/sunbeams.svg",
    changes: [
      { key: "wda.char.bs.mod", mode: AE_ADD, value: "10" }
    ],
    testMods: [],
    aimCostReduceAP: 1,
    weaponBuff: {
      enabled: true,
      scope: "ranged",
      damageMod: 0,
      dmgBonus: 0,
      penMod: 2,
      penBonus: 2,
      rangeMod: 0,
      addProps: []
    },
    note: "+10 к BS, +2 к Pen стрелковых атак, стоимость прицеливания снижена на 1 ОД (полуприцеливание — свободное, полное — полудействие; удвоение Accurate только для Одиночного)."
  },
  {
    key: "emperorsDeliverance",
    name: "The Emperor’s Deliverance / Избавление Императора",
    en: "The Emperor’s Deliverance",
    ru: "Избавление Императора",
    circle: 2,
    xp: 500,
    type: "buff",
    sustained: true,
    alliesOnly: false,
    cooldown13h: false,
    targetType: "changeWb",
    img: "systems/warhammer-dbc/assets/icons/gi/sunbeams.svg",
    changes: [],
    testMods: [],
    weaponFilter: ["bolter", "flame", "melta"],
    sprayConeAngle: 60,
    weaponBuff: {
      enabled: true,
      scope: "ranged",
      weaponFilter: ["bolter", "flame", "melta"],
      damageMod: 2,
      dmgBonus: 2,
      singleShotDmgBonus: 3,
      penMod: 0,
      penBonus: 0,
      rangeMod: 0,
      addProps: [{ key: "wrecker", rating: 1 }]
    },
    note: "Болтер/Огнемёт/Мельта: +2 к урону (+3 при Одиночном выстреле), угол конуса Spray у огнемётов расширен до 60°, болтер и мельта получают Wrecker (1)."
  },
  {
    key: "pureFaith",
    name: "Pure Faith / Чистая Вера",
    en: "Pure Faith",
    ru: "Чистая Вера",
    circle: 2,
    xp: 500,
    type: "buff",
    sustained: true,
    alliesOnly: false,
    cooldown13h: false,
    targetType: "changeWb",
    img: "systems/warhammer-dbc/assets/icons/gi/shield.svg",
    changes: [],
    testMods: [],
    grantedTraits: "Божественный дефлектор 1–50/— (W+0, 1/р. против Еретика/Демона)",
    faithShield: {
      key: "pureFaith",
      label: "Чистая Вера",
      rating: 50,
      overloadThreshold: 0,
      shieldType: "deflector",
      nature: "divine",
      requiresTest: true,
      testChar: "wp",
      testMod: 0,
      vsHereticDaemonOnly: true,
      oncePerRound: true,
      ignoresNullField: false
    },
    note: "1/раунд (без Реакции) при атаке Еретика или Демона: тест W+0 → неперегружаемый божественный дефлектор 1–50/— против этой атаки (не игнорируется Sanctified)."
  },
  {
    key: "purgeTheUnclean",
    name: "Purge The Unclean / Убей Нечистого",
    en: "Purge The Unclean",
    ru: "Убей Нечистого",
    circle: 2,
    xp: 500,
    type: "attack",
    sustained: false,
    alliesOnly: false,
    cooldown13h: false,
    targetType: "attack",
    img: "systems/warhammer-dbc/assets/icons/gi/sun.svg",
    changes: [],
    testMods: [],
    attack: {
      range: "20 м",
      damageFormula: "2d10+6",
      damageType: "energy",
      subtype: "Fl",
      penetration: 5,
      sanctified: true,
      spray: true,
      noPhenomena: true,
      noSprayJam: true,
      weaponProps: "flame,sanctified,spray",
      props: [
        { key: "flame", rating: "1d10" },
        { key: "sanctified", rating: 0 },
        { key: "spray", rating: 0 }
      ],
      flameTest: {
        key: "flame",
        label: "Огонь (1d10)",
        condition: "burning",
        testChar: "ag",
        testMod: 0,
        rating: "1d10",
        damage: "1d10"
      }
    },
    note: "Психическое Дыхание (20 м): 2d10+6 E(Fl), Pen 5, Flame (1d10), Sanctified, Spray. Без Феноменов и без заклинивания при броске «9»."
  },
  {
    key: "handOfTheEmperor",
    name: "Hand Of The Emperor / Длань Императора",
    en: "Hand Of The Emperor",
    ru: "Длань Императора",
    circle: 3,
    xp: 750,
    type: "buff",
    sustained: true,
    alliesOnly: false,
    cooldown13h: true,
    targetType: "changeWb",
    img: "systems/warhammer-dbc/assets/icons/gi/sunbeams.svg",
    changes: [
      { key: "wda.char.s.mod", mode: AE_ADD, value: "10" },
      { key: "wda.char.t.mod", mode: AE_ADD, value: "10" },
      { key: "wda.char.s.unnatural", mode: AE_ADD, value: "2" },
      { key: "wda.char.t.unnatural", mode: AE_ADD, value: "2" }
    ],
    grantedTraits: "Fearless",
    noMaxWoundsFromT: true,
    testMods: [
      { scope: "stealth", label: "Длань Императора (золотое сияние)", mod: -30 }
    ],
    note: "+10 S и T, Unnatural S (+2), Unnatural T (+2), Fearless; золотое сияние даёт −30 к Stealth. Бонусы T повышают поглощение (T.b), но не максимум Ран."
  },
  {
    key: "emperorsGrace",
    name: "The Emperor’s Grace / Милость Императора",
    en: "The Emperor’s Grace",
    ru: "Милость Императора",
    circle: 3,
    xp: 750,
    type: "buff",
    sustained: true,
    alliesOnly: false,
    cooldown13h: true,
    targetType: "changeWb",
    img: "systems/warhammer-dbc/assets/icons/gi/heart-plus.svg",
    changes: [],
    testMods: [],
    instantHeal: {
      healFormula: "2d10",
      resetCritical: true,
      clearConditions: ["bleeding", "crippling", "piercing", "stunned", "stupor"],
      resetFields: { bleedingLevel: 0, stunnedRounds: 0 }
    },
    graceFatalSave: true,
    grantedTraits: "Милость Императора (1× смертельный удар считается промахом)",
    note: "Мгновенно: сброс Крит. Ран до 0, исцеление 2d10 Ран, снятие Кровотечения, Crippling, Piercing, Оглушения и Ступора. Пока поддерживается (до конца боя): следующий смертельный удар по каждой цели считается промахом (1 раз на цель)."
  },
  {
    key: "shieldOfFaith",
    name: "Shield Of Faith / Щит Веры",
    en: "Shield Of Faith",
    ru: "Щит Веры",
    circle: 3,
    xp: 750,
    type: "buff",
    sustained: true,
    alliesOnly: false,
    cooldown13h: true,
    targetType: "changeWb",
    img: "systems/warhammer-dbc/assets/icons/gi/shield.svg",
    changes: [],
    testMods: [],
    grantedTraits: "Божественный дефлектор 1–45/— (не гасится Sanctified и нуль-полем)",
    faithShield: {
      key: "shieldOfFaith",
      label: "Щит Веры",
      rating: 45,
      overloadThreshold: 0,
      shieldType: "deflector",
      nature: "divine",
      requiresTest: false,
      oncePerRound: false,
      ignoresNullField: true
    },
    dispelTest: {
      char: "wp",
      mod: 10,
      label: "Щит Веры — Развеивание не-атакующей психосилы (W+10)"
    },
    note: "Божественный дефлектор 1–45/— (без перегрузки, не игнорируется Sanctified, не гасится нуль-полями). 1 раз на не-атакующую психосилу (без Реакции): встречный тест W+10 для развеивания."
  },
  {
    key: "spiritOfTheMartyr",
    name: "Spirit Of The Martyr / Дух Мученика",
    en: "Spirit Of The Martyr",
    ru: "Дух Мученика",
    circle: 3,
    xp: 750,
    type: "buff",
    sustained: false,
    alliesOnly: true,
    cooldown13h: true,
    targetType: "changeWb",
    img: "systems/warhammer-dbc/assets/icons/gi/holy-symbol.svg",
    changes: [],
    testMods: [],
    durationFormula: "1d3+1",
    spiritOfMartyr: true,
    fatigueOnEnd: 3,
    bypassedByProps: ["tainted"],
    grantedTraits: "Дух Мученика (Раны не ниже 0 против не-Tainted атак; +3 Усталости по окончании)",
    note: "Только союзники (не сам верующий). 1d3+1 Раундов Раны не падают ниже 0 и нет Крит. эффектов от обычного урона (Tainted и мгновенное уничтожение игнорируют защиту). По окончании: +3 Усталости (не снимается Чудесами до конца сцены)."
  },
  {
    key: "emperorsWrath",
    name: "The Emperor’s Wrath / Гнев Императора",
    en: "The Emperor’s Wrath",
    ru: "Гнев Императора",
    circle: 3,
    xp: 750,
    type: "buff",
    sustained: true,
    alliesOnly: true,
    cooldown13h: true,
    targetType: "changeWb",
    img: "systems/warhammer-dbc/assets/icons/gi/sunbeams.svg",
    changes: [],
    testMods: [],
    weaponFilter: ["bolter", "flame", "melta"],
    extraAP: 1,
    maxAttacksPerRound: 2,
    noJam: true,
    weaponBuff: {
      enabled: true,
      scope: "ranged",
      weaponFilter: ["bolter", "flame", "melta"],
      damageMod: 0,
      dmgBonus: 0,
      penMod: 0,
      penBonus: 0,
      rangeMod: 0,
      addProps: [{ key: "reliable", rating: 0 }]
    },
    grantedTraits: "Гнев Императора (+1 ОД/Ход, предел атак 2/Раунд, Reliable без клина для Болтер/Огнемёт/Мельта)",
    note: "Только союзники; Болтер/Огнемёт/Мельта получают Reliable и не могут заклинить; +1 ОД в свой Ход и предел атак в Раунд повышен до 2 (если ≥1 атака из такого оружия)."
  }
];

function _deepFreeze(obj) {
  if (!obj || typeof obj !== "object") return obj;
  Object.freeze(obj);
  for (const val of Object.values(obj)) {
    if (val && typeof val === "object" && !Object.isFrozen(val)) _deepFreeze(val);
  }
  return obj;
}

/** Неизменяемый список всех 14 Чудес Веры. */
export const FAITH_MIRACLE_LIST = _deepFreeze(RAW_MIRACLE_SPECS);

const _miracleLookup = {};
for (const spec of FAITH_MIRACLE_LIST) {
  _miracleLookup[normalizeFaithName(spec.name)] = spec;
  _miracleLookup[normalizeFaithName(spec.en)] = spec;
  _miracleLookup[normalizeFaithName(spec.ru)] = spec;
  _miracleLookup[normalizeFaithName(spec.key)] = spec;
}

/** Словарь всех 14 Чудес Веры, индексированный по нормализованным EN/RU/полным именам и ключам. */
export const FAITH_MIRACLE_SPECS = Object.freeze(_miracleLookup);

/** Найти спецификацию Чуда Веры по EN/RU/полному имени или ключу (терпимо к апострофам и ё/е). */
export function getFaithMiracleSpec(name) {
  const norm = normalizeFaithName(name);
  if (!norm) return null;
  if (FAITH_MIRACLE_SPECS[norm]) return FAITH_MIRACLE_SPECS[norm];
  const parts = norm.split("/").map(s => s.trim()).filter(Boolean);
  for (const part of parts) {
    if (FAITH_MIRACLE_SPECS[part]) return FAITH_MIRACLE_SPECS[part];
  }
  return null;
}

/** Вычисляет непоглощаемый E-урон Ослепительного Сияния по цели с Порчей > 20 (Cor.b). */
export function computeBlindingRadianceCorruptionDamage(actor) {
  const cor = Math.max(0, Number(actor?.system?.corruption?.value) || 0);
  if (cor <= 20) return { affected: false, corruption: cor, damage: 0 };
  const corB = Number.isFinite(Number(actor?.system?.corruptionBonus))
    ? Math.max(0, Math.floor(Number(actor.system.corruptionBonus)))
    : Math.floor(cor / 10);
  return { affected: true, corruption: cor, damage: Math.max(1, corB) };
}

/**
 * Строит данные Foundry ActiveEffect для Чуда Веры.
 * Совместим с `ae-processor.mjs` (`wda.char.*`), `active-buffs.mjs` / `providers.mjs` (`flags.warhammer-dbc.psyEffect`),
 * `shield-roll.mjs` и `apply-character.mjs` (`flags.warhammer-dbc.faithMiracle`).
 */
export function buildMiracleActiveEffectData(item, specOrName, {
  casterId = "",
  casterName = "",
  casterUuid = "",
  durationRounds = null,
  combat = null
} = {}) {
  const spec = (specOrName && typeof specOrName === "object" && specOrName.key)
    ? specOrName
    : getFaithMiracleSpec(specOrName || item?.name);
  const name = String(item?.name || spec?.name || "Чудо Веры");
  const img = String(item?.img || spec?.img || "systems/warhammer-dbc/assets/icons/gi/sunbeams.svg");

  const changes = (spec?.changes || []).map(ch => ({
    key: String(ch.key),
    mode: Number(ch.mode) || AE_ADD,
    value: String(ch.value)
  }));

  const testMods = (spec?.testMods || []).map(tm => ({
    scope: String(tm.scope),
    label: String(tm.label || name),
    mod: Number(tm.mod) || 0,
    formula: "",
    adv: Boolean(tm.adv),
    dis: Boolean(tm.dis),
    ...(Array.isArray(tm.weaponFilter) ? { weaponFilter: [...tm.weaponFilter] } : {}),
    ...(tm.rof ? { rof: String(tm.rof) } : {})
  }));

  const weaponBuff = spec?.weaponBuff?.enabled
    ? {
        ...spec.weaponBuff,
        ...(Array.isArray(spec.weaponBuff.weaponFilter) ? { weaponFilter: [...spec.weaponBuff.weaponFilter] } : {}),
        addProps: (spec.weaponBuff.addProps || []).map(p => ({ ...p }))
      }
    : null;

  const faithShield = spec?.faithShield ? { ...spec.faithShield } : null;
  const duration = _buildCombatDuration(durationRounds, combat);

  const faithMiracleFlag = {
    key: String(spec?.key || ""),
    name,
    circle: Number(spec?.circle) || Number(item?.system?.tier) || 1,
    casterId: String(casterId || ""),
    casterName: String(casterName || ""),
    casterUuid: String(casterUuid || ""),
    sustained: Boolean(spec?.sustained),
    alliesOnly: Boolean(spec?.alliesOnly),
    ...(faithShield ? { faithShield } : {}),
    ...(spec?.graceFatalSave ? { graceFatalSave: true, graceFatalSaveUsed: false } : {}),
    ...(spec?.spiritOfMartyr ? { spiritOfMartyr: true, fatigueOnEnd: Number(spec.fatigueOnEnd) || 3, bypassedByProps: [...(spec.bypassedByProps || ["tainted"])] } : {}),
    ...(Number(spec?.ignoreFatigueLevels) > 0 ? { ignoreFatigueLevels: Number(spec.ignoreFatigueLevels) } : {}),
    ...(spec?.ignoreLimbCrit ? { ignoreLimbCrit: true } : {}),
    ...(spec?.noMaxWoundsFromT ? { noMaxWoundsFromT: true } : {}),
    ...(Array.isArray(spec?.weaponFilter) ? { weaponFilter: [...spec.weaponFilter] } : {}),
    ...(Number(spec?.aimCostReduceAP) > 0 ? { aimCostReduceAP: Number(spec.aimCostReduceAP) } : {}),
    ...(Number(spec?.flameSprayDodgePenalty) ? { flameSprayDodgePenalty: Number(spec.flameSprayDodgePenalty) } : {}),
    ...(Number(spec?.sprayConeAngle) > 0 ? { sprayConeAngle: Number(spec.sprayConeAngle) } : {}),
    ...(Number(spec?.extraAP) > 0 ? { extraAP: Number(spec.extraAP) } : {}),
    ...(Number(spec?.maxAttacksPerRound) > 0 ? { maxAttacksPerRound: Number(spec.maxAttacksPerRound) } : {}),
    ...(spec?.noJam ? { noJam: true } : {})
  };

  return {
    name,
    img,
    origin: String(casterUuid || item?.uuid || ""),
    disabled: false,
    description: String(spec?.note || item?.system?.benefit || ""),
    duration,
    changes,
    flags: {
      [FAITH_NS]: {
        psyEffect: {
          sourceKind: "faith",
          powerName: name,
          powerId: String(item?.id || item?._id || spec?.key || ""),
          casterActorUuid: String(casterUuid || ""),
          targetScope: spec?.alliesOnly ? "allies" : "self",
          testMods,
          rerollRule: String(spec?.rerollRule || ""),
          phenomenaMod: 0,
          forceFieldRating: 0,
          forceFieldNature: faithShield ? "divine" : "",
          fearRating: 0,
          fearAura: false,
          extraReactions: 0,
          grantedTraits: String(spec?.grantedTraits || ""),
          specialTags: [],
          weaponBuff,
          pr: 0,
          deg: 0
        },
        faithMiracle: faithMiracleFlag
      }
    }
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// 2. 12 МОЛИТВ ВООДУШЕВЛЕНИЯ (Книга Трона Revised, гл. VI, стр. 189–191)
// ═════════════════════════════════════════════════════════════════════════════

const RAW_PRAYER_SPECS = [
  {
    key: "emperorProtects",
    name: "Император Защищает",
    en: "The Emperor Protects",
    moraleOrFear: true,
    baseBonus: 10,
    testModDefs: [
      { scope: "fear", label: "Император Защищает (Страх и Шок)", usesMoraleBonus: true }
    ],
    note: "+10 (+бонусы Ордена/Традиции, макс. +20) к тестам Страха и Шока."
  },
  {
    key: "onlyInDeath",
    name: "Только Смерть Освобождает от Долга",
    en: "Only In Death Does Duty End",
    moraleOrFear: true,
    baseBonus: 10,
    testModDefs: [
      { scope: "fear", label: "Только Смерть Освобождает от Долга (Мораль и Подавление)", usesMoraleBonus: true }
    ],
    freeStandUp: true,
    note: "+10 к Морали и Подавлению. 1× за действие Молитвы союзник может встать из положения лёжа свободным действием."
  },
  {
    key: "hymnOfCrusade",
    name: "Гимн Крестового Похода",
    en: "Hymn Of Crusade",
    moraleOrFear: true,
    baseBonus: 10,
    testModDefs: [
      { scope: "ws", label: "Гимн Крестового Похода (Натиск)", usesMoraleBonus: false, conditional: true },
      { scope: "fear", label: "Гимн Крестового Похода (Страх во время Натиска)", usesMoraleBonus: true, conditional: true }
    ],
    note: "+10 к WS и +10 к тестам против Страха во время Натиска."
  },
  {
    key: "psalmOfSteadfast",
    name: "Псалом Непоколебимых",
    en: "Psalm Of The Steadfast",
    moraleOrFear: true,
    baseBonus: 10,
    pinningRecoveryBonus: 20,
    testModDefs: [
      { scope: "fear", label: "Псалом Непоколебимых (Мораль и Подавление; +20 к выходу из Подавления)", usesMoraleBonus: true }
    ],
    note: "+10 к Морали и Подавлению; +20 к выходу из Подавления в конце Хода; при ≥2 р. читающий может сократить срок на 1 р., чтобы союзник проигнорировал провал Подавления."
  },
  {
    key: "prayerOfMartyr",
    name: "Молитва Мученика",
    en: "Prayer Of The Martyr",
    moraleOrFear: false,
    baseBonus: 10,
    testModDefs: [
      { scope: "t", label: "Молитва Мученика (Усталость/Оглушение/Яды/Болезни/Кровотечение)", usesMoraleBonus: false, conditional: true }
    ],
    note: "+10 к тестам T против Усталости, Оглушения, Ядов, Болезней и Кровотечения. Сами Раны не уменьшает."
  },
  {
    key: "warriorsInstruction",
    name: "Наставление Воина",
    en: "Warrior's Instruction",
    moraleOrFear: false,
    baseBonus: 10,
    testModDefs: [
      { scope: "bs", label: "Наставление Воина (если не двигался в этот Ход)", usesMoraleBonus: false, conditional: true }
    ],
    note: "+10 к BS, если персонаж не двигался в этот Ход."
  },
  {
    key: "litanyOfHate",
    name: "Литания Ненависти",
    en: "Litany Of Hate",
    moraleOrFear: false,
    baseBonus: 10,
    requiresNamedEnemy: true,
    testModDefs: [
      { scope: "ws", label: "Литания Ненависти (названный враг)", usesMoraleBonus: false, conditional: true },
      { scope: "bs", label: "Литания Ненависти (названный враг)", usesMoraleBonus: false, conditional: true }
    ],
    note: "+10 к WS и BS против названного вида врагов или организации."
  },
  {
    key: "lamentOfPenitence",
    name: "Плач Покаяния",
    en: "Lament Of Penitence",
    moraleOrFear: true,
    baseBonus: 10,
    cleansesBrokenShockBurnPanic: true,
    testModDefs: [
      { scope: "fear", label: "Плач Покаяния (Страх и Шок)", usesMoraleBonus: true }
    ],
    note: "Снимает Сломленный Отряд, панику от Горения или 1 эффект Шока (1/сцену на цель); +10 к Страху и Шоку до конца действия."
  },
  {
    key: "wordOfShepherd",
    name: "Слово Пастыря",
    en: "Word Of The Shepherd",
    moraleOrFear: false,
    baseBonus: 10,
    extraAllies: 2,
    extraVoiceMeters: 5,
    testModDefs: [
      { scope: "command", label: "Слово Пастыря", usesMoraleBonus: false }
    ],
    note: "+10 к Command; +2 союзников для Командования и следующей Молитвы (сверх F.b×2), радиус слышимости Молитв +5 м."
  },
  {
    key: "wayfarersPrayer",
    name: "Молитва Странника",
    en: "Wayfarer's Prayer",
    moraleOrFear: false,
    baseBonus: 10,
    testModDefs: [
      { scope: "survival", label: "Молитва Странника", usesMoraleBonus: false },
      { scope: "t", label: "Молитва Странника (Усталость от марша/жары/холода/лишений)", usesMoraleBonus: false }
    ],
    note: "+10 к Survival и тестам против Усталости от марша, жары, холода и лишений."
  },
  {
    key: "handOfMercy",
    name: "Рука Милосердия",
    en: "Hand Of Mercy",
    moraleOrFear: true,
    baseBonus: 10,
    testModDefs: [
      { scope: "medicae", label: "Рука Милосердия", usesMoraleBonus: false },
      { scope: "fear", label: "Рука Милосердия (Страх при виде раненых союзников)", usesMoraleBonus: true }
    ],
    note: "+10 к Medicae и +10 к тестам против Страха при виде раненых союзников."
  },
  {
    key: "catechismOfBanishment",
    name: "Катехизис Изгнания",
    en: "Catechism Of Banishment",
    moraleOrFear: false,
    baseBonus: 10,
    exorcismBonus: true,
    testModDefs: [
      { scope: "wp", label: "Катехизис Изгнания (Ритуал Экзорцизма, потолок +30)", usesMoraleBonus: false, conditional: true }
    ],
    note: "+10 к следующему тесту Ритуала Экзорцизма, начатому до конца действия Молитвы (в пределах потолка +30)."
  }
];

/** Неизменяемый список всех 12 Молитв Воодушевления. */
export const FAITH_PRAYER_LIST = _deepFreeze(RAW_PRAYER_SPECS);

const _prayerLookup = {};
for (const spec of FAITH_PRAYER_LIST) {
  _prayerLookup[normalizeFaithName(spec.name)] = spec;
  _prayerLookup[normalizeFaithName(spec.en)] = spec;
  _prayerLookup[normalizeFaithName(spec.key)] = spec;
}

/** Словарь всех 12 Молитв Воодушевления по нормализованным RU/EN именам и ключам. */
export const FAITH_PRAYER_SPECS = Object.freeze(_prayerLookup);

/** Найти спецификацию Молитвы Воодушевления по имени или ключу. */
export function getFaithPrayerSpec(name) {
  const norm = normalizeFaithName(name);
  if (!norm) return null;
  if (FAITH_PRAYER_SPECS[norm]) return FAITH_PRAYER_SPECS[norm];
  const parts = norm.split("/").map(s => s.trim()).filter(Boolean);
  for (const part of parts) {
    if (FAITH_PRAYER_SPECS[part]) return FAITH_PRAYER_SPECS[part];
  }
  return null;
}

/**
 * Строит данные Foundry ActiveEffect для Молитвы Воодушевления (с учётом Эбенового Кубка +5 и Культа Мученичества +5,
 * строго в пределах общего потолка Молитв +20).
 */
export function buildPrayerActiveEffectData(item, {
  rounds = 1,
  effectBonus = null,
  ebonBonus = 0,
  martyrBonus = 0,
  casterId = "",
  casterName = "",
  casterUuid = "",
  targetEnemy = "",
  combat = null
} = {}) {
  const spec = getFaithPrayerSpec(item?.name);
  const name = String(item?.name || spec?.name || "Молитва Воодушевления");
  const img = String(item?.img || "systems/warhammer-dbc/assets/icons/gi/prayer.svg");

  const base = Number(spec?.baseBonus) || 10;
  const ebon = Math.max(0, Number(ebonBonus) || 0);
  const martyr = Math.max(0, Number(martyrBonus) || 0);
  const stdBonus = effectBonus !== null && effectBonus !== undefined && Number.isFinite(Number(effectBonus))
    ? Math.min(20, Math.max(0, Math.round(Number(effectBonus))))
    : Math.min(20, base + ebon);
  const moraleBonus = Math.min(20, stdBonus + martyr);

  const enemySuffix = (spec?.requiresNamedEnemy && String(targetEnemy || "").trim())
    ? ` [${String(targetEnemy).trim()}]`
    : "";

  const testMods = (spec?.testModDefs || [{ scope: "fear", label: name, usesMoraleBonus: true }]).map(def => ({
    scope: String(def.scope),
    label: `${String(def.label || name)}${enemySuffix}`,
    mod: def.usesMoraleBonus ? moraleBonus : stdBonus,
    formula: "",
    adv: false,
    dis: false,
    ...(def.conditional ? { conditional: true } : {})
  }));

  const safeRounds = Math.max(1, Math.min(10, Math.round(Number(rounds) || 1)));
  const duration = _buildCombatDuration(safeRounds, combat);

  return {
    name: `Молитва: ${name}`,
    img,
    origin: String(casterUuid || item?.uuid || ""),
    disabled: false,
    description: String(spec?.note || item?.system?.benefit || ""),
    duration,
    changes: [],
    flags: {
      [FAITH_NS]: {
        psyEffect: {
          sourceKind: "faith",
          powerName: name,
          powerId: String(item?.id || item?._id || spec?.key || ""),
          casterActorUuid: String(casterUuid || ""),
          targetScope: "allies",
          testMods,
          rerollRule: "",
          phenomenaMod: 0,
          forceFieldRating: 0,
          forceFieldNature: "",
          fearRating: 0,
          fearAura: false,
          extraReactions: 0,
          grantedTraits: "",
          specialTags: [],
          weaponBuff: null,
          pr: 0,
          deg: 0
        },
        faithPrayer: {
          key: String(spec?.key || ""),
          name,
          casterId: String(casterId || ""),
          casterName: String(casterName || ""),
          casterUuid: String(casterUuid || ""),
          rounds: safeRounds,
          effectBonus: stdBonus,
          moraleBonus,
          ebonBonus: ebon,
          martyrBonus: martyr,
          ...(spec?.pinningRecoveryBonus ? { pinningRecoveryBonus: spec.pinningRecoveryBonus } : {}),
          ...(spec?.extraAllies ? { extraAllies: spec.extraAllies } : {}),
          ...(spec?.extraVoiceMeters ? { extraVoiceMeters: spec.extraVoiceMeters } : {}),
          ...(spec?.freeStandUp ? { freeStandUp: true } : {}),
          ...(enemySuffix ? { targetEnemy: String(targetEnemy).trim() } : {})
        }
      }
    }
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// 3. ТРИ АКТИВНЫХ ТРАТЫ ИСТИННОЙ ВЕРЫ (Книга Трона Revised, гл. VI, стр. 186)
// ═════════════════════════════════════════════════════════════════════════════

export const TRUE_FAITH_SPENDS = _deepFreeze({
  shieldOfSpirit: {
    key: "shieldOfSpirit",
    name: "Щит Духа",
    en: "Shield of Spirit",
    costLabel: "1 Очко Веры",
    actionType: "Свободное / при проверке",
    summary: "Автоматический успех (1 Успех) на тест против Страха, Порчи или Безумия.",
    maxCor: 20,
    blockedByNullField: true
  },
  abhorCorruption: {
    key: "abhorCorruption",
    name: "Отвращение Скверны",
    en: "Abhor Corruption",
    costLabel: "2 Очка Веры или 1 Вера + 1 Судьба",
    actionType: "Реакция · 1/сессию",
    summary: "Игнорировать эффект психосилы или демонической способности до конца Раунда.",
    maxCor: 20,
    blockedByNullField: true,
    oncePerSession: true,
    flagKey: "abhorCorruptionUsed"
  },
  priceOfFlesh: {
    key: "priceOfFlesh",
    name: "Цена Плоти",
    en: "Price of Flesh",
    costLabel: "Жертва частью тела/органом · 1/жизнь",
    actionType: "При достижении Cor 100",
    summary: "Пожертвовать частью тела или органом ради снижения Порчи со 100 до 90 (предотвращает Падение).",
    minCor: 100,
    nextCor: 90,
    oncePerLife: true,
    flagKey: "priceOfFleshUsed"
  }
});

function _commonTrueFaithBlockReason(actor, { checkCor20 = true, checkNullField = true } = {}) {
  if (!actor) return "Персонаж не найден.";
  const sys = actor.system || {};
  if (!sys.hasTrueFaith) return "Требуется трейт True Faith / Истинная Вера.";
  if (sys.possessed) return "Одержимый персонаж не может использовать Истинную Веру.";
  if (_readFlag(actor, "faithLocked")) return "Доступ к Истинной Вере заблокирован Тяжким Прегрешением до искупления.";
  const cor = Number(sys.corruption?.value) || 0;
  if (checkCor20 && cor > 20) return "Молчание Трона: при Порче выше 20 Очки Веры и защиты True Faith заморожены.";
  if (checkNullField && sys.conditions?.nullField) return "Нуль-поле / аура Парии блокирует Очки Веры и защиты True Faith.";
  return "";
}

/** Проверка доступности траты «Щит Духа» (1 Очко Веры — автоуспех против Страха/Порчи/Безумия). */
export function canSpendShieldOfSpirit(actor) {
  const block = _commonTrueFaithBlockReason(actor, { checkCor20: true, checkNullField: true });
  if (block) return { ok: false, reason: block, cost: { faith: 1, fate: 0 } };
  const faith = Math.max(0, Number(actor.system?.faithPoints?.value) || 0);
  if (faith < 1) {
    return { ok: false, reason: "Недостаточно Очков Веры (нужно 1 Очко Веры).", cost: { faith: 1, fate: 0 } };
  }
  return { ok: true, reason: "", cost: { faith: 1, fate: 0 } };
}

/** Проверка доступности траты «Отвращение Скверны» (1/сессию Реакцией за 2 Веры или 1 Вера + 1 Судьба). */
export function canSpendAbhorCorruption(actor) {
  const used = Boolean(_readFlag(actor, "abhorCorruptionUsed"));
  const block = _commonTrueFaithBlockReason(actor, { checkCor20: true, checkNullField: true });
  const emptyOpts = [
    { mode: "2faith", faith: 2, fate: 0, ok: false },
    { mode: "1faith1fate", faith: 1, fate: 1, ok: false }
  ];
  if (block) return { ok: false, reason: block, used, options: emptyOpts, defaultCost: null };
  if (used) {
    return { ok: false, reason: "«Отвращение Скверны» уже использовано в этой сессии (лимит 1/сессию).", used: true, options: emptyOpts, defaultCost: null };
  }
  const faith = Math.max(0, Number(actor.system?.faithPoints?.value) || 0);
  const fate = Math.max(0, Number(actor.system?.fate?.value) || 0);
  const can2Faith = faith >= 2;
  const can1Plus1 = faith >= 1 && fate >= 1;
  const options = [
    { mode: "2faith", faith: 2, fate: 0, ok: can2Faith },
    { mode: "1faith1fate", faith: 1, fate: 1, ok: can1Plus1 }
  ];
  if (!can2Faith && !can1Plus1) {
    return {
      ok: false,
      reason: "Недостаточно ресурсов: нужно 2 Очка Веры или 1 Очко Веры + 1 Очко Судьбы.",
      used: false,
      options,
      defaultCost: null
    };
  }
  const defaultCost = can2Faith ? { mode: "2faith", faith: 2, fate: 0 } : { mode: "1faith1fate", faith: 1, fate: 1 };
  return { ok: true, reason: "", used: false, options, defaultCost };
}

/** Проверка доступности «Цены Плоти» (1 раз за жизнь при Cor >= 100 — жертва ради Cor 100 → 90). */
export function canSpendPriceOfFlesh(actor) {
  const used = Boolean(_readFlag(actor, "priceOfFleshUsed"));
  const cor = Math.max(0, Number(actor?.system?.corruption?.value) || 0);
  const block = _commonTrueFaithBlockReason(actor, { checkCor20: false, checkNullField: false });
  if (block) return { ok: false, reason: block, used, corruption: cor, nextCorruption: 90 };
  if (used) {
    return { ok: false, reason: "«Цена Плоти» уже использована (доступно 1 раз за жизнь).", used: true, corruption: cor, nextCorruption: 90 };
  }
  if (cor < 100) {
    return { ok: false, reason: `Доступно только при Порче 100 для предотвращения Падения (сейчас Cor ${cor}).`, used: false, corruption: cor, nextCorruption: 90 };
  }
  const nextCorruption = Math.min(90, Math.max(0, cor - 10));
  return { ok: true, reason: "", used: false, corruption: cor, nextCorruption };
}
