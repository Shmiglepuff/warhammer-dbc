// module/constants/mutation-effects.mjs
// ════════════════════════════════════════════════════════════════════════
//  Структурированные числовые и механические эффекты для всех Общих Мутаций
//  (корбук стр. 440–452, 75 шт.), Даров Богов (стр. 453–460, 108 шт.)
//  и Даров Демон-Принца (стр. 462–464).
//
//  • resolveMutationEffects(item, actor) — единый резолвер для каталога,
//    свежеперетащенных предметов и старых мировых мутаций без заполненных
//    system.effects; уважает ручные правки ГМа и живые значения Cor / Cor.b.
//  • mutationTestMods(actor, { skillKey, charKey, spec }) — ситуативные и
//    безусловные модификаторы тестов в точном формате talentTestMods.
// ════════════════════════════════════════════════════════════════════════

const SOCIAL_INTERACTION = Object.freeze([
  "charm", "command", "commerce", "deceive", "inquiry", "interrogate", "intimidate"
]);
const SOCIAL_NON_INTIMIDATE = Object.freeze([
  "charm", "command", "commerce", "deceive", "inquiry", "interrogate"
]);
const LORE_AND_LOGIC = Object.freeze([
  "logic", "commonLore", "forbiddenLore", "scholasticLore"
]);
const RESEARCH_SKILLS = Object.freeze([
  "logic", "commonLore", "forbiddenLore", "scholasticLore", "inquiry"
]);
const ALL_RESIST_CHARS = Object.freeze([
  "wp", "t", "ag", "s", "int", "per", "fel"
]);

const CHAR_ALIAS_MAP = Object.freeze({
  ws: "ws", бб: "ws",
  bs: "bs", нс: "bs", стр: "bs",
  s: "s", str: "s", сила: "s", с: "s",
  t: "t", tou: "t", стойкость: "t", ст: "t",
  ag: "ag", a: "ag", ловкость: "ag", л: "ag",
  int: "int", i: "int", интеллект: "int", инт: "int",
  per: "per", p: "per", восприятие: "per", в: "per",
  wp: "wp", w: "wp", воля: "wp", св: "wp", "сила воли": "wp",
  fel: "fel", f: "fel", общение: "fel", общ: "fel",
  inf: "inf", бесчестие: "inf", влияние: "inf"
});

const RU_TRANSLIT = Object.freeze({
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z",
  и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r",
  с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch",
  ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya"
});

/** Нормализация названия мутации/дара (нижний регистр, ё→е, единый дефис). */
export function normalizeMutationName(name) {
  return String(name ?? "")
    .trim()
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\s+/g, " ");
}

/** Детерминированный ASCII-slug для мутации или Дара Бога. */
export function toMutationSlug(name, god = "") {
  const norm = normalizeMutationName(name);
  let out = "";
  for (const ch of norm) {
    if (ch in RU_TRANSLIT) out += RU_TRANSLIT[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
    else out += "-";
  }
  const clean = out.replace(/-+/g, "-").replace(/^-+|-+$/g, "");
  const g = normalizeMutationName(god);
  return g ? `${g}:${clean}` : clean;
}

/** Выделить базовое имя и возможный суффикс субмутации/специализации. */
function splitMutationName(rawName, explicitSpec = "") {
  const full = String(rawName ?? "").trim();
  const spec = String(explicitSpec ?? "").trim();
  if (!full) return { base: "", sub: spec };

  // Формат «Название (Субмутация)»
  const paren = full.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
  if (paren) {
    return { base: paren[1].trim(), sub: spec || paren[2].trim() };
  }
  // Формат «Название — Субмутация» или «Название: Субмутация»
  const sep = full.match(/^(.+?)\s*(?:[:—–]| - )\s*(.+)$/);
  if (sep) {
    return { base: sep[1].trim(), sub: spec || sep[2].trim() };
  }
  return { base: full, sub: spec };
}

function actorCorruption(actor) {
  return Math.max(0, Number(actor?.system?.corruption?.value) || 0);
}

function actorCorBonus(actor) {
  if (!actor) return 0;
  const explicit = Number(actor?.system?.corruptionBonus);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const cor = actorCorruption(actor);
  const unnat = Number(actor?.system?.corruption?.unnatural) || 0;
  return Math.floor(cor / 10) + unnat;
}

function isActorFrenzied(actor) {
  return Boolean(actor?.system?.conditions?.frenzied || actor?.system?.conditions?.frenzy);
}

function isActorHeavilyWounded(actor) {
  const w = actor?.system?.wounds;
  if (!w) return false;
  const max = Number(w.max) || 0;
  if (max <= 0) return false;
  const val = Number(w.value);
  if (!Number.isFinite(val)) return false;
  return val < Math.ceil(max / 2);
}

function parseStatKey(raw) {
  const k = normalizeMutationName(raw);
  return CHAR_ALIAS_MAP[k] || "";
}

function isLeftArmSpec(raw) {
  return /(?:^|[^а-яёa-z])(?:left|лев[а-яё]*)(?:$|[^а-яёa-z])/i.test(String(raw || ""));
}

/** Базовый пустой объект effects в точном формате modifiers.mjs. */
export function emptyMutationEffects() {
  return {
    charBonusStat: "",
    charBonusValue: 0,
    charBonuses: [],
    charValueBonuses: [],
    armourAll: 0,
    naturalArmour: 0,
    machine: 0,
    apAll: 0,
    apHead: 0,
    apBody: 0,
    apArms: 0,
    apLegs: 0,
    apLeftArm: 0,
    apRightArm: 0,
    fearRating: 0,
    fearDelta: 0,
    sizeMod: 0,
    sizeMin: 0,
    initMod: 0,
    speedMod: 0,
    woundsBonus: 0,
    flyer: 0,
    flyerAgMult: 0,
    regen: 0,
    ablativeWounds: 0,
    ablativeRegen: 0,
    reactionsMod: 0,
    extraReactions: 0,
    daemonic: 0,
    testMods: [],
    formulas: {},
    tags: []
  };
}

// ════════════════════════════════════════════════════════════════════════
//  ОБЩИЕ МУТАЦИИ (стр. 440–452, 75 записей — описаны все механические/числовые)
// ════════════════════════════════════════════════════════════════════════
export const MUTATION_EFFECTS = {
  "Зависимость": {
    testMods: [
      {
        allSkills: true,
        mod: -10,
        auto: false,
        when: "зависимость не удовлетворена (штраф только на Навыки)"
      }
    ]
  },

  "Животный Гибрид": {
    tags: ["bite", "deadlyNaturalWeapons"],
    subEffects: {
      "Насекомое": {
        tags: ["chitinAp5NonStacking", "conductiveArmor"]
      },
      "Ящер": {
        naturalArmour: 1,
        testMods: [
          { skill: ["awareness"], char: ["per"], mod: -20, auto: false, when: "осязание (кроме ладоней и сочленений)" }
        ]
      },
      "Волк": {
        testMods: [
          { skill: ["awareness"], char: ["per"], mod: 40, auto: false, when: "нюх (определение запахов)" }
        ]
      },
      "Змея": {
        tags: ["thermalSight"]
      },
      "Слизняк": {
        tags: ["immuneCorrosive", "immuneCrippling"],
        testMods: [
          { skill: ["athletics", "acrobatics"], mod: 20, auto: false, when: "вырваться или выкрутиться из Захвата" }
        ]
      },
      "Бык": {
        charBonuses: [{ stat: "s", value: 1 }],
        tags: ["brutalCharge2"]
      },
      "Осьминог": {
        tags: ["amphibious"]
      }
    }
  },

  "Зверолюд": {
    // Трейты расы Зверолюда (стр. 9) без Quick & Dead, Fast Learner, Aversion to Order, Stepchildren:
    // Bite (2), Digitigrade (1) → +1 SPD, Natural Weapons (1), Unnatural S (+2), Unnatural T (+2), Cloven One (+20 Трудный Ландшафт).
    speedMod: 1,
    charBonuses: [
      { stat: "s", value: 2 },
      { stat: "t", value: 2 }
    ],
    testMods: [
      { skill: ["acrobatics", "athletics"], char: ["ag"], mod: 20, auto: false, when: "Трудный Ландшафт (Копытный)" }
    ],
    tags: ["digitigrade1", "clovenOne", "naturalWeapons1", "bite2"]
  },

  "Щит Чистоты": {
    tags: ["immuneBurning", "immuneCorrosive"]
  },

  "Замена Крови": {
    tags: ["immuneBleeding"],
    subEffects: {
      "Ртуть": {
        initMod: 2,
        tags: ["immuneInhaledPoison"]
      },
      "Свет": {
        tags: ["immuneBlinding"]
      },
      "Феромоны": {
        testMods: [
          { skill: SOCIAL_INTERACTION, mod: 20, auto: false, group: "mut#blood-pheromones", when: "социальные взаимодействия (цель вдыхает запах)" },
          { skill: ["charm"], mod: 40, auto: false, group: "mut#blood-pheromones", when: "соблазнение (цель вдыхает запах)" }
        ]
      },
      "Магма": {
        tags: ["halfFlPostSoak", "immuneExtremeTemp"]
      },
      "Варп": {
        testMods: [
          { skill: ["psyniscience"], char: ["wp"], mod: 0, deg: 1, auto: false, when: "успешный психотест или ритуал (+1 Успех)" }
        ]
      },
      "Кислота": {
        tags: ["immuneCorrosive"]
      }
    }
  },

  "Выжженные Чувства": {
    testMods: [
      { skill: ["awareness"], char: ["per"], mod: 20, auto: false, when: "усиленное чувство (+20 и переброс провалов)" }
    ]
  },

  "Крылья": {
    flyerAgMult: 2,
    subEffects: {
      "Крылья Летучей Мыши": {
        testMods: [
          { skill: ["athletics"], mod: 20, auto: false, when: "Карабканье (крылья летучей мыши)" }
        ]
      },
      "Крылья Ястреба": {
        testMods: [
          { skill: ["operate"], mod: 20, auto: false, when: "Operate (Aeronautica): манёвры на скорости" }
        ]
      },
      "Крылья Мухи": {
        overrideFlyerAgMult: 1,
        tags: ["hoverer"]
      },
      "Крылья Дракона": {
        tags: ["multipleArms2", "deadlyNaturalWeapons"]
      }
    }
  },

  "Стальное Сердце": {
    tags: ["fearRatingReduce1"],
    testMods: [
      { char: ["wp"], mod: 0, auto: false, note: "Рейтинг Страха считается на 1 меньше (с субмутацией Бога — ещё на 1 ниже против профильных целей)." }
    ]
  },

  "Бескостный": {
    charValueBonuses: [{ stat: "ag", value: 10 }],
    testMods: [
      { char: ["s"], mod: -20, auto: false, when: "аморфная форма без опоры (кроме Карабканья)" },
      { skill: ["athletics"], mod: 30, auto: false, when: "Карабканье в аморфной форме" }
    ],
    tags: ["halfCrushPreSoak", "ignoreFractureCrit"]
  },

  "Живое Зеркало": {
    tags: ["immuneLs"]
  },

  "Циклоп": {
    testMods: [
      { skill: ["awareness"], char: ["per"], mod: -5, auto: false, when: "тесты зрения (один глаз)" }
    ]
  },

  "Пылающее Тело": {
    tags: ["immuneBurning", "immuneExtremeTemp"]
  },

  "Орган Хаоса": {
    dynamic: (actor, { sub }) => {
      const stat = parseStatKey(sub);
      return stat ? { charBonuses: [{ stat, value: 1 }] } : {};
    },
    formulas: { charBonus: "unnatural(specialization, +1)" }
  },

  "Иссушенный": {
    testMods: [
      { skill: SOCIAL_INTERACTION, mod: -10, auto: true, when: "иссушённое тело (социальные взаимодействия)" },
      { char: ["int", "per", "wp"], mod: -5, auto: false, when: "ментальные действия в присутствии еды" }
    ],
    tags: ["fatiguePenalty20"]
  },

  "Полимат": {
    testMods: [
      { skill: ["trade", "techUse"], mod: 10, auto: false, when: "Крафт (Полимат)" },
      { skill: RESEARCH_SKILLS, char: ["int"], mod: 10, auto: false, when: "Исследования (Полимат)" }
    ]
  },

  "Тёмная Душа": {
    fearRating: 1,
    fearDelta: 1
  },

  "Дуллахан": {
    sizeMod: -2,
    speedMod: 2,
    dynamic: (actor) => {
      if (!actor) return {};
      const baseSize = Number(actor.system?.size) || 0;
      return { sizeMod: -2 - baseSize, speedMod: 2 };
    },
    formulas: { sizeMod: "targetSize(-2)", speedMod: "offsetToSize0(+2)" },
    tags: ["allHitsToHead", "multipleArms6"]
  },

  "Глаза Хаоса": {
    subEffects: {
      "Пламенные Глазницы": {
        tags: ["immuneBlinding"]
      },
      "Взор Пыток": {
        testMods: [{ skill: ["interrogate"], mod: 10, auto: true, when: "Взор Пыток" }]
      },
      "Взор Очага": {
        testMods: [{ skill: ["charm"], mod: 10, auto: true, when: "Взор Очага" }]
      },
      "Взор Гнева": {
        testMods: [{ skill: ["intimidate"], mod: 10, auto: true, when: "Взор Гнева" }]
      },
      "Взор Обмана": {
        testMods: [{ skill: ["scrutiny"], mod: 10, auto: true, when: "Взор Обмана" }]
      }
    }
  },

  "Глаза-Стебельки": {
    charValueBonuses: [{ stat: "per", value: 10 }],
    tags: ["rearSight"]
  },

  "Панцирь": {
    dynamic: (actor, { subNorm }) => {
      if (!actor) return {};
      const cb = actorCorBonus(actor);
      if (subNorm === "тяжелый панцирь") {
        return { naturalArmour: cb };
      }
      const out = { naturalArmour: Math.ceil(cb / 2) };
      if (subNorm === "некротическая кожа") {
        out.woundsBonus = Math.ceil(cb / 2);
      }
      return out;
    },
    formulas: { naturalArmour: "ceil(corB/2)" },
    subEffects: {
      "Тяжёлый Панцирь": {
        charValueBonuses: [{ stat: "ag", value: -10 }],
        formulas: { naturalArmour: "corB" }
      },
      "Некротическая Кожа": {
        formulas: { naturalArmour: "ceil(corB/2)", woundsBonus: "ceil(corB/2)" }
      },
      "Драконья Чешуя": {
        tags: ["immuneFl", "immuneBurning", "immuneExtremeHeat"]
      }
    }
  },

  "Центавр": {
    subEffects: {
      "Насекомое": {
        tags: ["sturdy", "multipleArms2", "immuneKnockdown"]
      },
      "Хищник": {
        tags: ["quadruped", "multipleArms2"]
      },
      "Ездовой": {
        woundsBonus: 5,
        sizeMin: 1,
        tags: ["quadruped"]
      },
      "Змея": {
        tags: ["crawler", "sturdy"],
        testMods: [
          { skill: ["athletics"], mod: 10, auto: false, when: "Захват и приёмы Борьбы (змеиный хвост, Unnatural S +4)" }
        ]
      },
      "Личинка": {
        woundsBonus: 10,
        tags: ["autoStabilized", "crawler", "sturdy", "noRun"]
      },
      "Джаггернаут": {
        apAll: 3,
        sizeMin: 1,
        tags: ["quadruped", "deadlyNaturalWeapons"]
      },
      "Вихрь": {
        tags: ["crawler", "sturdy"]
      },
      "Осьминог": {
        tags: ["amphibious", "multipleArms8", "noRun"],
        testMods: [
          { skill: ["athletics"], mod: 10, auto: false, when: "Карабканье / Борьба (+10 за каждое щупальце)" }
        ]
      }
    }
  },

  "Множественные Глаза": {
    subEffects: {
      "Фасетчатые Глаза": {
        testMods: [
          { skill: ["awareness"], mod: 20, auto: false, when: "тесты зрения (фасетчатые глаза)" }
        ]
      },
      "Обычные": {
        testMods: [
          { skill: ["awareness"], char: ["per"], mod: 10, auto: false, group: "mut#multi-eyes", when: "тесты зрения (доп. пара глаз)" },
          { skill: ["awareness"], char: ["per"], mod: 20, auto: false, group: "mut#multi-eyes", when: "определение расстояний и размеров на глаз" }
        ]
      },
      "Зрящее Оружие": {
        testMods: [
          { char: ["ws", "bs"], mod: 5, auto: false, when: "атаки оружием с выращенным глазом" }
        ]
      }
    }
  },

  "Горящая Голова": {
    dynamic: (actor) => (isActorFrenzied(actor) ? { fearRating: 2 } : {}),
    formulas: { fearRating: "frenzy ? 2 : 0" }
  },

  "Инфернальная Воля": {
    tags: ["immuneFear"]
  },

  "Освежеванный": {
    woundsBonus: -5
  },

  "Безголовый": {
    initMod: -2,
    tags: ["headRedirectToBody"]
  },

  "Странные Руки": {
    tags: ["multipleArms2"],
    subEffects: {
      "Костлявые Руки": {
        testMods: [
          { skill: ["trade"], mod: 20, auto: false, when: "тесты Trade, требующие точности (костлявые руки)" }
        ]
      }
    }
  },

  "Синэстезия": {
    testMods: [
      { skill: SOCIAL_INTERACTION, mod: -20, auto: true, when: "синэстезия (социальные взаимодействия и Командование)" }
    ]
  },

  "Псевдо-Демоничество": {
    charBonuses: [{ stat: "t", value: 3 }],
    daemonic: 3,
    woundsBonus: 7,
    testMods: [
      { skill: SOCIAL_INTERACTION, mod: 20, auto: false, when: "социальные взаимодействия с демонами рангом ниже Герольда" }
    ],
    tags: ["stuffOfNightmares", "warpInstability"],
    subEffects: {
      "Фантом": { tags: ["phase"] },
      "Фурия": { flyer: 6 },
      "Катарт": { flyer: 5 },
      "Демонетка": { charBonuses: [{ stat: "ag", value: 2 }] },
      "Чумонос": {
        charBonuses: [{ stat: "t", value: 1 }],
        daemonic: 1,
        woundsBonus: 3
      },
      "Кровопускатель": { tags: ["brutalCharge2"] }
    }
  },

  "Разумная Циста": {
    testMods: [
      { skill: SOCIAL_INTERACTION, mod: 0, auto: false, note: "При провале социального взаимодействия: +3 Провала (циста вмешивается в речь)." }
    ]
  },

  "Аура Жизни": {
    regen: 1,
    subEffects: {
      "Машинная Аура": {
        testMods: [
          { char: ["t"], mod: -20, auto: false, when: "тест T для Регенерации (Машинная Аура)" }
        ]
      },
      "Жажда Жизни": {
        testMods: [
          { skill: ["charm"], mod: 30, auto: false, when: "соблазнение и убеждение заняться приятным (цель в ауре 3м)" }
        ]
      }
    }
  },

  "Величественные Рога": {
    testMods: [
      { skill: SOCIAL_INTERACTION, mod: 20, auto: false, when: "социальные взаимодействия с верующими Хаоситами и Орками" }
    ],
    subEffects: {
      "Рога Демонетки": {
        testMods: [
          { skill: SOCIAL_INTERACTION, mod: 10, auto: true, when: "Рога Демонетки (социальные взаимодействия и Командование)" }
        ]
      }
    }
  },

  "Дар Языков": {
    testMods: [
      { skill: SOCIAL_INTERACTION, mod: 20, auto: false, when: "провокация (вывести из себя / вызвать на дуэль)" }
    ]
  },

  "Механоид": {
    machine: 1
  },

  "Не Чувствует Боли": {
    tags: ["ignoreFatiguePenalty"]
  },

  "Толстокожий": {
    woundsBonus: 5,
    charValueBonuses: [{ stat: "ag", value: -10 }],
    speedMod: -1,
    dynamic: (actor) => {
      if (!actor) return {};
      // Пока здоров или легко ранен — −1 SPD; при тяжёлом/критическом ранении штраф к SPD снимается.
      return isActorHeavilyWounded(actor) ? { overrideSpeedMod: 0 } : {};
    },
    formulas: { speedMod: "heavilyWounded ? 0 : -1" }
  },

  "Рука Смерти": {
    apRightArm: 10,
    dynamic: (_actor, { sub }) => (isLeftArmSpec(sub) ? { overrideApRightArm: 0, apLeftArm: 10 } : {}),
    testMods: [
      { char: ["ws", "bs"], mod: 10, auto: false, when: "атака оружием Руки Смерти (+10 AP этой руке, Баланс ≥ 0)" }
    ]
  },

  "Бриз": {
    tags: ["immuneExtremeTemp", "immuneWind", "vacuumAir"]
  },

  "Дополнительная Рука": {
    tags: ["multipleArms1"],
    subEffects: {
      "Грациозная": {
        testMods: [
          { skill: ["sleightOfHand", "trade", "techUse", "medicae"], mod: 10, auto: false, when: "тесты, требующие точности движений (грациозная доп. рука)" }
        ]
      }
    }
  },

  "Странная Походка": {
    speedMod: -2
  },

  "Хвост": {
    subEffects: {
      "Плавательный Хвост": {
        testMods: [
          { skill: ["athletics"], mod: 20, auto: false, when: "Плавание (в Ход без атаки хвостом; +2 SPD в воде)" }
        ]
      },
      "Цепкий Хвост": {
        testMods: [
          { skill: ["athletics"], mod: 20, auto: false, when: "Карабканье (в Ход без атаки хвостом)" }
        ]
      },
      "Балансир": {
        testMods: [
          { skill: ["acrobatics"], mod: 20, auto: false, when: "Акробатика и резкие повороты (в Ход без атаки хвостом)" }
        ]
      }
    }
  },

  "Щупальце": {
    testMods: [
      { skill: ["athletics"], char: ["s", "ws"], mod: 20, auto: false, when: "Захват и все тесты в Борьбе (щупальце)" }
    ],
    subEffects: {
      "С Присосками": {
        testMods: [
          { skill: ["athletics"], mod: 30, auto: false, when: "Карабканье (щупальце с присосками)" }
        ]
      },
      "Ловкое": {
        testMods: [
          { skill: ["charm", "interrogate"], mod: 20, auto: false, when: "соблазнение и пытки (ловкое щупальце)" }
        ]
      }
    }
  },

  "Странный Язык": {
    subEffects: {
      "Раздвоенный": {
        testMods: [
          { skill: ["awareness", "survival"], char: ["per"], mod: 20, auto: false, when: "активный нюх / выслеживание по запаху" }
        ]
      },
      "Щупальце": {
        tags: ["multipleArms1"],
        testMods: [
          { skill: ["athletics"], char: ["s", "ws"], mod: 10, auto: false, when: "Захват и все тесты в Борьбе (язык-щупальце)" }
        ]
      }
    }
  },

  "Вампирическая Зависимость": {
    subEffects: {
      "Репродуктивные Органы": {
        testMods: [
          { skill: SOCIAL_INTERACTION, mod: 3, auto: false, group: "mut#vamp-repro", when: "утолена вамп. зависимость (+3 соц. на сутки, до ×6)" },
          { skill: ["charm"], mod: 5, auto: false, group: "mut#vamp-repro", when: "соблазнение при утолённой зависимости (+5 на сутки, до ×6)" }
        ]
      },
      "Костный Мозг": {
        testMods: [
          { char: ["ws"], mod: 5, auto: false, when: "WS в Ярости при утолённой зависимости (+5 на сутки, до ×4)" }
        ]
      }
    }
  },

  "Затронутый Варпом": {
    subEffects: {
      "Одиночество": {
        testMods: [
          { char: ["wp"], mod: -10, auto: false, when: "в одиночестве или окружён одними врагами" }
        ]
      },
      "Недоверие к Лечению": {
        testMods: [
          { allNonT: true, mod: -10, auto: false, when: "1 час после лечения от кого-либо, кроме себя (все тесты, кроме T)" }
        ]
      }
    }
  },

  "Укутанный в Хаос": {
    subEffects: {
      "Фантомные Копии": {
        testMods: [
          { skill: ["acrobatics"], char: ["ws"], mod: 20, auto: false, when: "Финты и Вольты (фантомные копии)" }
        ]
      }
    }
  },

  "Слияние": {
    tags: ["possession"]
  },

  "Вирд": {
    tags: ["psyker"]
  }
};

// ════════════════════════════════════════════════════════════════════════
//  ДАРЫ БОГОВ (стр. 453–460, 4 × 27 = 108 записей)
// ════════════════════════════════════════════════════════════════════════
export const GOD_GIFT_EFFECTS = {
  slaanesh: {
    "Лик Слаанеш": {
      testMods: [
        { skill: SOCIAL_INTERACTION, mod: 10, auto: true, group: "mut#lik-slaanesh", when: "социальные взаимодействия" },
        { skill: SOCIAL_INTERACTION, mod: 30, auto: false, group: "mut#lik-slaanesh", when: "со смертными последователями Слаанеш" }
      ]
    },
    "Танец Жизни": {
      testMods: [
        { skill: ["dodge"], mod: 0, auto: false, note: "1 Успех вместо 2 на последующие Уклонения; остаток Успехов сохраняется до след. Хода." }
      ]
    },
    "Чарующий Голос": {
      testMods: [
        {
          skill: SOCIAL_INTERACTION,
          mod: (actor) => Math.ceil(actorCorruption(actor) / 2),
          formula: "ceil(cor/2)",
          auto: false,
          when: "социальные взаимодействия (кроме Кхорнитов и встречных в защиту)"
        }
      ],
      formulas: { socialTestMod: "ceil(cor/2)" }
    },
    "Чёрные Глаза": {
      testMods: [
        {
          skill: ["awareness"],
          char: ["per"],
          mod: (actor) => Math.ceil(actorCorruption(actor) / 2),
          formula: "ceil(cor/2)",
          auto: false,
          when: "тесты зрения (+½Cor ↑)"
        }
      ],
      formulas: { sightTestMod: "ceil(cor/2)" }
    },
    "Владыка Праздности": {
      tags: ["immuneDrugAddiction", "immuneIngestedPoison"]
    },
    "Бессмертная Красота": {
      dynamic: (actor) => (isActorHeavilyWounded(actor) ? { regen: 1 } : {}),
      formulas: { regen: "heavilyWounded ? 1 : 0" }
    },
    "Благородная Поступь": {
      tags: ["ignoreDifficultTerrain"]
    },
    "Вечно Юный": {
      tags: ["immuneAging", "immuneDisease"]
    },
    "Касание Боли": {
      testMods: [
        { skill: ["interrogate"], mod: 30, auto: false, when: "тесты пыток" }
      ]
    },
    "Нарцисс": {
      testMods: [
        { char: ["wp"], mod: 30, auto: false, when: "увидел отражение (Успех → +1 ОБ; Провал → Ступор)" },
        { skill: ["awareness"], mod: 10, auto: false, when: "разглядеть себя в бликах (зрение)" }
      ]
    },
    "Поцелуй Смерти": {
      testMods: [
        {
          char: ["wp"],
          mod: (actor) => actorCorBonus(actor) * 5,
          formula: "corB*5",
          auto: false,
          when: "Поцелуй Смерти (встречный W+Cor.b×5)"
        }
      ],
      formulas: { kissWpMod: "corB*5" }
    },
    "Гермафродит": {
      testMods: [
        { skill: ["charm"], mod: 30, auto: false, when: "соблазнение (кроме обычно иммунных)" }
      ]
    },
    "Прародитель": {
      testMods: [
        { skill: SOCIAL_INTERACTION, mod: 30, auto: false, when: "социальные взаимодействия с прямыми потомками" },
        { char: ["wp"], mod: 30, auto: false, when: "встречные тесты психосил и психических атак против прямых потомков" }
      ]
    },
    "Рыцарь Слаанеш": {
      testMods: [
        { skill: ["operate"], mod: 20, auto: false, when: "управление скакуном или машиной со вселённым Скакуном Слаанеш" }
      ]
    },
    "Танец Обмана": {
      testMods: [
        { skill: ["trade"], mod: 20, auto: false, when: "Финт через Trade (Dancer)(A)+20" }
      ]
    }
  },

  nurgle: {
    "Лик Нургла": {
      testMods: [
        { skill: SOCIAL_INTERACTION, mod: 20, auto: false, group: "mut#lik-nurgle", when: "с больными и отбросами общества" },
        { skill: SOCIAL_INTERACTION, mod: 30, auto: false, group: "mut#lik-nurgle", when: "со смертными последователями Нургла" },
        { skill: SOCIAL_INTERACTION, mod: -10, auto: false, group: "mut#lik-nurgle", when: "с элитой общества" }
      ]
    },
    "Абсурдно Толстый": {
      ablativeWounds: 10,
      ablativeRegen: 1,
      sizeMod: 1,
      speedMod: -1
    },
    "Нерушимый": {
      tags: ["sturdy"]
    },
    "Гнилоточащий": {
      tags: ["immuneBurning", "immuneCrippling", "immuneCorrosive", "immuneWoundPoison"]
    },
    "Изгнанный из Смерти": {
      tags: ["noCritDeath"]
    },
    "Идеальный Хозяин": {
      tags: ["immuneDiseaseSymptoms"]
    },
    "Облучённый": {
      tags: ["immuneRadiation"]
    }
  },

  khorne: {
    "Лик Кхорна": {
      testMods: [
        { skill: ["intimidate"], mod: 10, auto: true, group: "mut#lik-khorne", when: "запугивание против всех остальных" },
        { skill: ["intimidate"], mod: 20, auto: false, group: "mut#lik-khorne", when: "с солдатами и воинами" },
        { skill: ["intimidate"], mod: 30, auto: false, group: "mut#lik-khorne", when: "со смертными последователями Кхорна" },
        { skill: SOCIAL_NON_INTIMIDATE, mod: 20, auto: false, group: "mut#lik-khorne", when: "с солдатами и воинами" },
        { skill: SOCIAL_NON_INTIMIDATE, mod: 30, auto: false, group: "mut#lik-khorne", when: "со смертными последователями Кхорна" }
      ]
    },
    "Чистота Гнева": {
      tags: ["frenzyImmuneHazard"]
    },
    "Ошейник Кхорна": {
      tags: ["collarOfKhorne", "shieldOfContemptFree"]
    },
    "Длань Кхорна": {
      apRightArm: 8,
      dynamic: (_actor, { sub }) => (isLeftArmSpec(sub) ? { overrideApRightArm: 0, apLeftArm: 8 } : {})
    },
    "Оракул Стали": {
      tags: ["allWeaponProficiency"]
    },
    "Правдовидец": {
      testMods: [
        {
          skill: ["scrutiny"],
          mod: 0,
          deg: (actor) => actorCorBonus(actor),
          formula: "deg:corB",
          auto: false,
          when: "против обмана (авто-успех с Cor.b Успехов)"
        },
        { skill: ["parry"], char: ["ws"], mod: 0, adv: true, auto: false, when: "встречный тест против Финта" }
      ],
      tags: ["immuneIllusions", "immuneHallucinogens"]
    },
    "Живое Оружие": {
      testMods: [
        { char: ["ws"], mod: 10, auto: false, when: "атака оружием, усиленным Живым Оружием (1 ОБ)" }
      ]
    },
    "Ведьмоискатель": {
      testMods: [
        { skill: ["awareness"], mod: 30, auto: false, when: "почуять псайкера (поддерживает/манифестировал психосилу в сцене)" },
        { skill: ["survival"], mod: 30, auto: false, when: "выслеживание псайкеров по запаху" }
      ]
    },
    "Багровый Ангел": {
      formulas: { flyerAgMult: "hatedVisible ? 2 : 0" },
      tags: ["conditionalFlyerAgMult2"]
    },
    "Бронзовый Мирмидон": {
      dynamic: (actor) => {
        if (!actor || !isActorFrenzied(actor)) return {};
        return { machine: Math.ceil(actorCorBonus(actor) / 2) };
      },
      formulas: { machine: "frenzy ? ceil(corB/2) : 0" }
    },
    "Колесничий": {
      testMods: [
        { skill: ["operate"], mod: 30, auto: false, when: "слияние с боевой техникой (Колесничий, владеет всеми нужными Operate +30)" }
      ]
    },
    "Кузнец Смерти": {
      testMods: [
        { skill: ["trade", "techUse"], mod: 30, auto: false, when: "крафт, модификация и ремонт рукопашного оружия (вдвое быстрее)" }
      ]
    }
  },

  tzeentch: {
    "Лик Тзинча": {
      testMods: [
        { skill: ["deceive", "scrutiny"], mod: 10, auto: true, group: "mut#lik-tzeentch", when: "Deceive и Scrutiny" },
        { skill: ["deceive", "scrutiny"], mod: 30, auto: false, group: "mut#lik-tzeentch", when: "против союзников" }
      ]
    },
    "Омниглот": {
      tags: ["allLanguagesAndCiphers"]
    },
    "Массивный Интеллект": {
      dynamic: (actor) => {
        if (!actor) return {};
        const cb = actorCorBonus(actor);
        return cb > 0 ? { charBonuses: [{ stat: "int", value: cb }] } : {};
      },
      formulas: { charBonus_int: "corB" },
      testMods: [
        { skill: LORE_AND_LOGIC, mod: 0, degX2: true, auto: true, when: "Массивный Интеллект (Успехи ×2)" }
      ]
    },
    "Варпоплёт": {
      charBonuses: [{ stat: "t", value: 2 }],
      daemonic: 2,
      tags: ["warpGifted"]
    },
    "Колдознавец": {
      testMods: [
        { skill: ["psyniscience"], mod: 0, auto: false, note: "Переброс неудачных тестов Пси-чутья; авто-распознавание психосил и ритуалов." }
      ]
    },
    "Совершенный Чародей": {
      tags: ["allFundamentalSorceryFocus"]
    },
    "Переменчивая Душа": {
      tags: ["psyker"]
    },
    "Персональная Адаптация": {
      testMods: [
        {
          allTests: true,
          mod: 5,
          auto: false,
          when: (actor) => {
            const cap = Math.max(5, Math.ceil(actorCorBonus(actor) / 2) * 5);
            return `встречный тест против того же персонажа (+5 за каждый прошлый, макс. +${cap})`;
          }
        }
      ]
    }
  }
};

// ════════════════════════════════════════════════════════════════════════
//  МОДИФИКАТОРЫ ТЕСТОВ ОТ ДАРОВ ДЕМОН-ПРИНЦА (корбук стр. 462–464)
// ════════════════════════════════════════════════════════════════════════
export const DP_GIFT_TEST_MODS = Object.freeze({
  daemonWill: {
    name: "Демоническая Воля",
    testMods: [
      {
        skill: ["forbiddenLore"],
        char: ["wp"],
        mod: (actor) => Math.max(0, Number(actor?.system?.dp?.favor) || 0) * 10,
        auto: false,
        when: (actor) => `Демоническое Владычество (+10 × ${Math.max(0, Number(actor?.system?.dp?.favor) || 0)} непотрач. Фавора)`
      }
    ]
  },
  sirenCall: {
    name: "Зов Сирены",
    testMods: [
      { skill: ["charm"], mod: 40, auto: true, when: "Зов Сирены" }
    ]
  },
  boundlessGrace: {
    name: "Безграничная Грация",
    testMods: [
      { skill: ["dodge"], mod: 0, auto: false, note: "Критический Успех на Уклонении восстанавливает одну Реакцию." }
    ]
  },
  anchorOfStasis: {
    name: "Якорь Неизменности",
    testMods: [
      { char: ["t", "wp"], mod: 40, auto: false, when: "против психосил, даров и эффектов, влияющих на физическую форму" }
    ]
  },
  infernalGeneral: {
    name: "Инфернальный Генерал",
    testMods: [
      { skill: ["command"], mod: 0, degX2: true, auto: false, when: "приказы атаковать (Успехи ×2)" },
      { skill: ["command"], mod: 30, auto: false, when: "приказы другим персонажам в Ярости" }
    ]
  },
  obsidianStar: {
    name: "Обсидиановая Звезда",
    testMods: [
      { char: ALL_RESIST_CHARS, mod: 40, auto: false, when: "встречный тест против психосил (аура Обсидиановой Звезды)" }
    ]
  },
  oneWithWarp: {
    name: "Един с Варпом",
    testMods: [
      { skill: ["psyniscience"], mod: 0, auto: false, note: "Автоматический Критический Успех (и тесты Знаний для понимания пси-чутья)." }
    ]
  },
  lordOfLies: {
    name: "Повелитель Лжи",
    testMods: [
      { skill: ["deceive"], mod: 40, auto: true, when: "Повелитель Лжи" }
    ]
  }
});

// ── Индексы быстрого поиска по нормализованному имени и slug ──────────────
const _COMMON_BY_NORM = new Map();
const _COMMON_BY_SLUG = new Map();
for (const [name, def] of Object.entries(MUTATION_EFFECTS)) {
  const norm = normalizeMutationName(name);
  const slug = toMutationSlug(name);
  const entry = { name, god: "", slug, def };
  _COMMON_BY_NORM.set(norm, entry);
  _COMMON_BY_SLUG.set(slug, entry);
}

const _GIFT_BY_GOD_NORM = new Map();
const _GIFT_BY_NORM = new Map();
const _GIFT_BY_SLUG = new Map();
for (const [god, map] of Object.entries(GOD_GIFT_EFFECTS)) {
  for (const [name, def] of Object.entries(map)) {
    const norm = normalizeMutationName(name);
    const slug = toMutationSlug(name, god);
    const bareSlug = toMutationSlug(name);
    const entry = { name, god, slug, def };
    _GIFT_BY_GOD_NORM.set(`${god}|${norm}`, entry);
    if (!_GIFT_BY_NORM.has(norm)) _GIFT_BY_NORM.set(norm, entry);
    _GIFT_BY_SLUG.set(slug, entry);
    if (!_GIFT_BY_SLUG.has(bareSlug)) _GIFT_BY_SLUG.set(bareSlug, entry);
  }
}

function _lookupMutationDef(item) {
  const rawSlug = normalizeMutationName(item?.system?.slug || "");
  if (rawSlug) {
    const hit = _GIFT_BY_SLUG.get(rawSlug) || _COMMON_BY_SLUG.get(rawSlug);
    if (hit) {
      const { sub } = splitMutationName(item?.name, item?.system?.specialization);
      return { ...hit, sub };
    }
  }
  const god = normalizeMutationName(item?.system?.god || "");
  const fullNorm = normalizeMutationName(item?.name || "");
  const { base, sub } = splitMutationName(item?.name, item?.system?.specialization);
  const baseNorm = normalizeMutationName(base);

  if (god) {
    const byGodFull = _GIFT_BY_GOD_NORM.get(`${god}|${fullNorm}`);
    if (byGodFull) return { ...byGodFull, sub: String(item?.system?.specialization || "").trim() };
    const byGodBase = _GIFT_BY_GOD_NORM.get(`${god}|${baseNorm}`);
    if (byGodBase) return { ...byGodBase, sub };
  }

  const exactFull = _COMMON_BY_NORM.get(fullNorm) || _GIFT_BY_NORM.get(fullNorm);
  if (exactFull) return { ...exactFull, sub: String(item?.system?.specialization || "").trim() };

  const byBase = _COMMON_BY_NORM.get(baseNorm) || _GIFT_BY_NORM.get(baseNorm);
  if (byBase) return { ...byBase, sub };

  return null;
}

function _findSubDef(def, rawSub) {
  if (!def?.subEffects || !rawSub) return null;
  const subNorm = normalizeMutationName(rawSub);
  for (const [k, v] of Object.entries(def.subEffects)) {
    if (normalizeMutationName(k) === subNorm) {
      return { name: k, norm: subNorm, def: v };
    }
  }
  return null;
}

function _mergeCharList(target, additions) {
  if (!Array.isArray(additions) || !additions.length) return;
  for (const entry of additions) {
    const stat = String(entry?.stat || "").trim().toLowerCase();
    const value = Number(entry?.value) || 0;
    if (!stat || !value) continue;
    const existing = target.find(x => x.stat === stat);
    if (existing) {
      existing.value += value;
    } else {
      target.push({ stat, value });
    }
  }
  for (let i = target.length - 1; i >= 0; i--) {
    if (target[i].value === 0) target.splice(i, 1);
  }
}

function _serializeTestMods(list) {
  if (!Array.isArray(list) || !list.length) return [];
  return list.map(tm => {
    const out = {};
    if (tm.skill) out.skill = [...tm.skill];
    if (tm.char) out.char = [...tm.char];
    if (tm.allSkills) out.allSkills = true;
    if (tm.allTests) out.allTests = true;
    if (tm.allNonT) out.allNonT = true;
    if (typeof tm.mod === "number") out.mod = tm.mod;
    else if (tm.formula) out.formula = tm.formula;
    if (typeof tm.deg === "number" && tm.deg) out.deg = tm.deg;
    if (tm.adv) out.adv = true;
    if (tm.dis) out.dis = true;
    if (tm.degX2) out.degX2 = true;
    if (tm.auto) out.auto = true;
    if (tm.group) out.group = tm.group;
    if (typeof tm.when === "string" && tm.when) out.when = tm.when;
    if (tm.note) out.note = tm.note;
    return out;
  });
}

function _applyPart(out, part) {
  if (!part || typeof part !== "object") return;
  if (part.charBonusStat && Number(part.charBonusValue)) {
    _mergeCharList(out.charBonuses, [{ stat: part.charBonusStat, value: Number(part.charBonusValue) }]);
  }
  _mergeCharList(out.charBonuses, part.charBonuses);
  _mergeCharList(out.charValueBonuses, part.charValueBonuses);
  if (part.armourAll) out.armourAll += Number(part.armourAll) || 0;
  if (part.naturalArmour) out.naturalArmour = Math.max(out.naturalArmour, Number(part.naturalArmour) || 0);
  if (part.machine) out.machine = Math.max(out.machine, Number(part.machine) || 0);
  if (part.apAll) out.apAll += Number(part.apAll) || 0;
  if (part.apHead) out.apHead += Number(part.apHead) || 0;
  if (part.apBody) out.apBody += Number(part.apBody) || 0;
  if (part.apArms) out.apArms += Number(part.apArms) || 0;
  if (part.apLegs) out.apLegs += Number(part.apLegs) || 0;
  if (part.apLeftArm) out.apLeftArm += Number(part.apLeftArm) || 0;
  if (part.apRightArm) out.apRightArm += Number(part.apRightArm) || 0;
  if ("overrideApRightArm" in part) out.apRightArm = Number(part.overrideApRightArm) || 0;
  if (part.fearRating) out.fearRating = Math.max(out.fearRating, Number(part.fearRating) || 0);
  if (part.fearDelta) out.fearDelta += Number(part.fearDelta) || 0;
  if ("sizeMod" in part && part.sizeMod != null) out.sizeMod += Number(part.sizeMod) || 0;
  if (part.sizeMin) out.sizeMin = Math.max(out.sizeMin, Number(part.sizeMin) || 0);
  if (part.initMod) out.initMod += Number(part.initMod) || 0;
  if (part.speedMod) out.speedMod += Number(part.speedMod) || 0;
  if ("overrideSpeedMod" in part) out.speedMod = Number(part.overrideSpeedMod) || 0;
  if (part.woundsBonus) out.woundsBonus += Number(part.woundsBonus) || 0;
  if (part.flyer) out.flyer = Math.max(out.flyer, Number(part.flyer) || 0);
  if (part.flyerAgMult) out.flyerAgMult = Math.max(out.flyerAgMult, Number(part.flyerAgMult) || 0);
  if ("overrideFlyerAgMult" in part) out.flyerAgMult = Number(part.overrideFlyerAgMult) || 0;
  if (part.regen) out.regen = Math.max(out.regen, Number(part.regen) || 0);
  if (part.ablativeWounds) out.ablativeWounds += Number(part.ablativeWounds) || 0;
  if (part.ablativeRegen) out.ablativeRegen += Number(part.ablativeRegen) || 0;
  const rx = Number(part.reactionsMod ?? part.extraReactions) || 0;
  if (rx) {
    out.reactionsMod += rx;
    out.extraReactions = out.reactionsMod;
  }
  if (part.daemonic) out.daemonic += Number(part.daemonic) || 0;
  if (Array.isArray(part.testMods) && part.testMods.length) {
    out.testMods.push(..._serializeTestMods(part.testMods));
  }
  if (part.formulas && typeof part.formulas === "object") {
    Object.assign(out.formulas, part.formulas);
  }
  if (Array.isArray(part.tags)) {
    for (const tag of part.tags) {
      if (tag && !out.tags.includes(tag)) out.tags.push(tag);
    }
  }
}

function _computeFromDef(entry, subInfo, actor) {
  const out = emptyMutationEffects();
  if (!entry?.def) return out;
  _applyPart(out, entry.def);
  if (subInfo?.def) _applyPart(out, subInfo.def);
  if (typeof entry.def.dynamic === "function") {
    const dyn = entry.def.dynamic(actor, {
      sub: entry.sub || "",
      subNorm: subInfo?.norm || normalizeMutationName(entry.sub || "")
    });
    if (dyn && typeof dyn === "object") {
      // Для Дуллахан dynamic возвращает абсолютный sizeMod/speedMod на базе actor.system.size.
      if ("sizeMod" in dyn && entry.name === "Дуллахан") {
        out.sizeMod = Number(dyn.sizeMod) || 0;
        out.speedMod = Number(dyn.speedMod) || 0;
      } else {
        _applyPart(out, dyn);
      }
    }
  }
  return out;
}

function _charArrEquals(a = [], b = []) {
  const norm = (arr) => arr
    .filter(x => x?.stat && (Number(x.value) || 0) !== 0)
    .map(x => `${String(x.stat).toLowerCase()}:${Number(x.value)}`)
    .sort()
    .join("|");
  return norm(a) === norm(b);
}

const _NUM_EFFECT_KEYS = [
  "armourAll", "naturalArmour", "machine",
  "apAll", "apHead", "apBody", "apArms", "apLegs", "apLeftArm", "apRightArm",
  "fearRating", "fearDelta", "sizeMod", "sizeMin", "initMod", "speedMod",
  "woundsBonus", "flyer", "flyerAgMult", "regen", "ablativeWounds", "ablativeRegen",
  "reactionsMod", "extraReactions", "daemonic"
];

/**
 * Разрешить структурированные эффекты предмета мутации/дара.
 * Работает как для каталожных записей (с предзаполненным system.effects),
 * так и для старых мировых предметов мутаций (где system.effects пуст/нулевой),
 * а также уважает ручные правки ГМа без двойного учёта.
 *
 * @param {object} item
 * @param {object|null} [actor] — опционально актор для динамических формул (Cor / Cor.b / Ярость / Раны)
 */
export function resolveMutationEffects(item, actor = null) {
  const resolvedActor = actor || item?.parent || item?.actor || null;
  const raw = item?.system?.effects || {};
  const match = _lookupMutationDef(item);

  if (!match) {
    const out = emptyMutationEffects();
    _applyPart(out, raw);
    out.slug = normalizeMutationName(item?.system?.slug || "");
    out.matched = false;
    out.submutation = "";
    return out;
  }

  const subInfo = _findSubDef(match.def, match.sub);
  const catalogStatic = _computeFromDef(match, subInfo, null);
  const live = resolvedActor ? _computeFromDef(match, subInfo, resolvedActor) : catalogStatic;

  // Уважаем явные ручные правки ГМа в item.system.effects (отличные от дефолта каталога и ненулевые).
  const out = {
    ...live,
    charBonuses: live.charBonuses.map(x => ({ ...x })),
    charValueBonuses: live.charValueBonuses.map(x => ({ ...x })),
    testMods: live.testMods.map(x => ({ ...x })),
    formulas: { ...live.formulas },
    tags: [...live.tags],
    slug: match.slug,
    matched: true,
    submutation: subInfo?.name || ""
  };

  // Слияние ручного charBonusStat / charBonusValue / charBonuses
  const rawCharBonuses = [];
  if (raw.charBonusStat && (Number(raw.charBonusValue) || 0) !== 0) {
    _mergeCharList(rawCharBonuses, [{ stat: raw.charBonusStat, value: Number(raw.charBonusValue) }]);
  }
  if (Array.isArray(raw.charBonuses)) _mergeCharList(rawCharBonuses, raw.charBonuses);
  if (rawCharBonuses.length && !_charArrEquals(rawCharBonuses, catalogStatic.charBonuses)) {
    out.charBonuses = rawCharBonuses;
  }

  const rawCharVal = [];
  if (Array.isArray(raw.charValueBonuses)) _mergeCharList(rawCharVal, raw.charValueBonuses);
  if (rawCharVal.length && !_charArrEquals(rawCharVal, catalogStatic.charValueBonuses)) {
    out.charValueBonuses = rawCharVal;
  }

  for (const k of _NUM_EFFECT_KEYS) {
    if (raw[k] === undefined || raw[k] === null || raw[k] === "") continue;
    const rawNum = Number(raw[k]) || 0;
    const catNum = Number(catalogStatic[k]) || 0;
    if (rawNum !== 0 && rawNum !== catNum) {
      out[k] = rawNum;
    }
  }
  if (out.extraReactions && !out.reactionsMod) out.reactionsMod = out.extraReactions;
  if (out.reactionsMod && !out.extraReactions) out.extraReactions = out.reactionsMod;

  if (Array.isArray(raw.testMods) && raw.testMods.length && !catalogStatic.testMods.length) {
    out.testMods = _serializeTestMods(raw.testMods);
  }

  return out;
}

/** Проверить, есть ли у разрешённого эффекта реальная числовая/механическая автоматизация. */
export function hasAutomatedEffects(fx) {
  if (!fx || typeof fx !== "object") return false;
  if (fx.charBonusStat && Number(fx.charBonusValue)) return true;
  if (Array.isArray(fx.charBonuses) && fx.charBonuses.length > 0) return true;
  if (Array.isArray(fx.charValueBonuses) && fx.charValueBonuses.length > 0) return true;
  for (const k of _NUM_EFFECT_KEYS) {
    if (Number(fx[k]) || 0) return true;
  }
  if (Array.isArray(fx.testMods) && fx.testMods.length > 0) return true;
  if (fx.formulas && Object.keys(fx.formulas).length > 0) return true;
  if (Array.isArray(fx.tags) && fx.tags.length > 0) return true;
  if (Array.isArray(fx.subEffects) && fx.subEffects.length > 0) return true;
  return false;
}

/**
 * Сформировать компактный объект system.effects для записи в MUTATION_LIBRARY / GOD_GIFT_LIBRARY.
 * Сохраняет все стандартные базовые поля FX0 + добавляет только ненулевые/непустые расширенные поля.
 */
export function buildCatalogMutationEffects(name, god = "") {
  const base = {
    charBonusStat: "",
    charBonusValue: 0,
    charBonuses: [],
    charValueBonuses: [],
    armourAll: 0,
    fearRating: 0,
    sizeMod: 0,
    initMod: 0,
    speedMod: 0
  };
  const itemStub = { name, type: "mutation", system: { god } };
  const fx = resolveMutationEffects(itemStub, null);
  const match = _lookupMutationDef(itemStub);
  base.charBonuses = fx.charBonuses;
  base.charValueBonuses = fx.charValueBonuses;
  base.armourAll = fx.armourAll;
  base.fearRating = fx.fearRating;
  base.sizeMod = fx.sizeMod;
  base.initMod = fx.initMod;
  base.speedMod = fx.speedMod;

  const extraNumKeys = [
    "naturalArmour", "machine", "apAll", "apHead", "apBody", "apArms", "apLegs",
    "apLeftArm", "apRightArm", "fearDelta", "sizeMin", "woundsBonus",
    "flyer", "flyerAgMult", "regen", "ablativeWounds", "ablativeRegen",
    "reactionsMod", "extraReactions", "daemonic"
  ];
  for (const k of extraNumKeys) {
    if (fx[k]) base[k] = fx[k];
  }
  if (fx.testMods.length) base.testMods = fx.testMods;
  if (Object.keys(fx.formulas).length) base.formulas = fx.formulas;
  if (fx.tags.length) base.tags = fx.tags;
  if (match?.def?.subEffects) base.subEffects = Object.keys(match.def.subEffects);
  return base;
}

function _evalVal(v, actor) {
  return typeof v === "function" ? v(actor) : v;
}

function _matchesTestMod(tm, skillKey, charKey) {
  const sk = String(skillKey || "");
  const ck = String(charKey || "").toLowerCase();
  if (tm.allSkills) return Boolean(sk);
  if (tm.allTests) return Boolean(sk || ck);
  if (tm.allNonT) return Boolean(sk || ck) && ck !== "t";
  const bySkill = Boolean(sk && Array.isArray(tm.skill) && tm.skill.includes(sk));
  const byChar = Boolean(!sk && ck && Array.isArray(tm.char) && tm.char.includes(ck));
  return bySkill || byChar;
}

function _collectTestModsFromList(out, sourceKey, sourceName, list, actor, skillKey, charKey) {
  if (!Array.isArray(list) || !list.length) return;
  for (const [idx, tm] of list.entries()) {
    if (!_matchesTestMod(tm, skillKey, charKey)) continue;
    const mod = Number(_evalVal(tm.mod, actor)) || 0;
    const deg = Number(_evalVal(tm.deg, actor)) || 0;
    const when = String(_evalVal(tm.when, actor) || "");
    const note = String(_evalVal(tm.note, actor) || "");
    // Если динамическая формула дала 0 и нет adv/dis/deg/degX2/note — не засоряем окно пустой строкой.
    if (!mod && !deg && !tm.adv && !tm.dis && !tm.degX2 && !note) continue;
    out.push({
      key: `mut#${sourceKey}#${idx}`,
      talent: sourceName,
      label: when ? `${sourceName}: ${when}` : sourceName,
      mod,
      adv: Boolean(tm.adv),
      dis: Boolean(tm.dis),
      deg,
      degX2: Boolean(tm.degX2),
      auto: Boolean(tm.auto),
      group: tm.group || "",
      note
    });
  }
}

/**
 * Модификаторы окна теста навыка/характеристики от мутаций, Даров Богов и Даров Демон-Принца.
 * Возвращает массив в точном формате `talentTestMods`:
 *   [{ key, talent, label, mod, adv, dis, deg, degX2, auto, group, note }]
 */
export function mutationTestMods(actor, { skillKey = "", charKey = "", spec = "" } = {}) {
  const out = [];
  if (!actor) return out;
  const items = Array.isArray(actor.items)
    ? actor.items
    : (actor.items?.contents || [...(actor.items || [])]);

  const seenDpKeys = new Set();

  for (const item of items) {
    if (!item || item.system?.disabled) continue;

    if (item.type === "mutation") {
      const match = _lookupMutationDef(item);
      if (match) {
        const subInfo = _findSubDef(match.def, match.sub);
        const list = [
          ...(match.def.testMods || []),
          ...(subInfo?.def?.testMods || [])
        ];
        _collectTestModsFromList(out, match.slug, item.name || match.name, list, actor, skillKey, charKey);
      } else if (Array.isArray(item.system?.effects?.testMods) && item.system.effects.testMods.length) {
        const slug = toMutationSlug(item.name || "custom");
        _collectTestModsFromList(out, slug, item.name || "Мутация", item.system.effects.testMods, actor, skillKey, charKey);
      }
      continue;
    }

    // Трейты, созданные Демоническими Дарами Демон-Принца (с флагом dpGiftKey)
    const dpKey = typeof item.getFlag === "function"
      ? item.getFlag("warhammer-dbc", "dpGiftKey")
      : item.flags?.["warhammer-dbc"]?.dpGiftKey;
    if (dpKey && DP_GIFT_TEST_MODS[dpKey] && !seenDpKeys.has(dpKey)) {
      seenDpKeys.add(dpKey);
      const def = DP_GIFT_TEST_MODS[dpKey];
      _collectTestModsFromList(out, `dp:${dpKey}`, def.name, def.testMods, actor, skillKey, charKey);
    }
  }

  // Также учитываем Дары Демон-Принца в actor.system.dp.gifts (для старых акторов до создания предметов)
  const dpGifts = actor.system?.dp?.gifts;
  if (Array.isArray(dpGifts)) {
    for (const g of dpGifts) {
      const k = g?.key;
      if (!k || !DP_GIFT_TEST_MODS[k] || seenDpKeys.has(k)) continue;
      seenDpKeys.add(k);
      const def = DP_GIFT_TEST_MODS[k];
      _collectTestModsFromList(out, `dp:${k}`, def.name, def.testMods, actor, skillKey, charKey);
    }
  }

  return out;
}

const _MUT_CHAR_ABBR = Object.freeze({
  ws: "WS", bs: "BS", s: "S", t: "T", ag: "A",
  int: "I", per: "P", wp: "W", fel: "F", inf: "Inf"
});
const _MUT_SKILL_RU = Object.freeze({
  acrobatics: "Акробатика", athletics: "Атлетика", awareness: "Бдительность",
  charm: "Обаяние", command: "Командование", commerce: "Коммерция",
  deceive: "Обман", dodge: "Уклонение", inquiry: "Дознание",
  interrogate: "Допрос", intimidate: "Запугивание", logic: "Логика",
  medicae: "Медика", parry: "Парирование", psyniscience: "Пси-чутьё",
  scrutiny: "Проницательность", security: "Безопасность",
  sleightOfHand: "Ловкость рук", stealth: "Скрытность", survival: "Выживание",
  techUse: "Техпользование", commonLore: "Общие знания",
  forbiddenLore: "Запретные знания", scholasticLore: "Учёные знания",
  linguistics: "Лингвистика", navigation: "Навигация", operate: "Управление",
  trade: "Ремесло"
});

function _fmtSignedNum(n) {
  const v = Number(n) || 0;
  return `${v >= 0 ? "+" : "−"}${Math.abs(v)}`;
}

/**
 * Доступные субмутации/варианты для предмета мутации (для выпадающего списка в листе предмета).
 * @param {object} item
 * @returns {{ matched: boolean, slug: string, subOptions: string[], currentSub: string }}
 */
export function getMutationSubOptions(item) {
  const match = _lookupMutationDef(item);
  if (!match) return { matched: false, slug: "", subOptions: [], currentSub: String(item?.system?.specialization || "").trim() };
  const subOptions = match.def?.subEffects ? Object.keys(match.def.subEffects) : [];
  const subInfo = _findSubDef(match.def, match.sub);
  return {
    matched: true,
    slug: match.slug,
    subOptions,
    currentSub: subInfo?.name || String(item?.system?.specialization || "").trim()
  };
}

/**
 * Читаемые русские плашки автоматических эффектов мутации / Дара Бога
 * (для листа предмета, списка «Тело → Мутации» и панели «Тело → Эффекты»).
 */
export function formatMutationAutoChips(item, actor = null) {
  const fx = resolveMutationEffects(item, actor);
  const subMeta = getMutationSubOptions(item);
  const chips = [];
  const testChips = [];

  if (Number(fx.daemonic) > 0) chips.push(`Daemonic +${fx.daemonic} (T.b)`);
  for (const cb of (fx.charBonuses || [])) {
    if (!cb?.stat || !Number(cb.value)) continue;
    // Не дублируем «Неест. T +X», если это ровно вклад Daemonic +X.
    if (cb.stat === "t" && Number(fx.daemonic) > 0) {
      const rem = Number(cb.value) - Number(fx.daemonic);
      if (rem !== 0) chips.push(`Неест. T ${_fmtSignedNum(rem)}`);
      continue;
    }
    chips.push(`Неест. ${_MUT_CHAR_ABBR[cb.stat] || cb.stat.toUpperCase()} ${_fmtSignedNum(cb.value)}`);
  }
  for (const cb of (fx.charValueBonuses || [])) {
    if (!cb?.stat || !Number(cb.value)) continue;
    chips.push(`${_MUT_CHAR_ABBR[cb.stat] || cb.stat.toUpperCase()} ${_fmtSignedNum(cb.value)}`);
  }
  if (Number(fx.naturalArmour) > 0) chips.push(`Ест. броня ${fx.naturalArmour}`);
  if (Number(fx.machine) > 0) chips.push(`Машина ${fx.machine}`);
  if (Number(fx.armourAll) || Number(fx.apAll)) chips.push(`AP все ${_fmtSignedNum((Number(fx.armourAll) || 0) + (Number(fx.apAll) || 0))}`);
  if (Number(fx.apHead)) chips.push(`AP Голова ${_fmtSignedNum(fx.apHead)}`);
  if (Number(fx.apBody)) chips.push(`AP Торс ${_fmtSignedNum(fx.apBody)}`);
  if (Number(fx.apArms)) chips.push(`AP Руки ${_fmtSignedNum(fx.apArms)}`);
  if (Number(fx.apLeftArm)) chips.push(`AP Л.рука ${_fmtSignedNum(fx.apLeftArm)}`);
  if (Number(fx.apRightArm)) chips.push(`AP П.рука ${_fmtSignedNum(fx.apRightArm)}`);
  if (Number(fx.apLegs)) chips.push(`AP Ноги ${_fmtSignedNum(fx.apLegs)}`);
  if (Number(fx.woundsBonus)) chips.push(`Раны ${_fmtSignedNum(fx.woundsBonus)}`);
  if (Number(fx.ablativeWounds) > 0) {
    chips.push(`Аблатив +${fx.ablativeWounds}${Number(fx.ablativeRegen) > 0 ? ` (+${fx.ablativeRegen}/ч)` : ""}`);
  }
  if (Number(fx.regen) > 0) chips.push(`Регенерация (${fx.regen})`);
  if (Number(fx.fearDelta) > 0) chips.push(`Страх +${fx.fearDelta} (мин. 1, до 4)`);
  else if (Number(fx.fearRating) > 0) chips.push(`Страх (${fx.fearRating})`);
  if (Number(fx.initMod)) chips.push(`Иниц. ${_fmtSignedNum(fx.initMod)}`);
  if (Number(fx.speedMod)) chips.push(`Скор. ${_fmtSignedNum(fx.speedMod)}`);
  if (Number(fx.sizeMod)) chips.push(`Размер ${_fmtSignedNum(fx.sizeMod)}`);
  if (Number(fx.sizeMin) > 0) chips.push(`Размер ≥ ${fx.sizeMin}`);
  if (Number(fx.flyerAgMult) > 0) chips.push(`Полёт (A.b×${fx.flyerAgMult})`);
  else if (Number(fx.flyer) > 0) chips.push(`Полёт (${fx.flyer})`);
  if (Number(fx.reactionsMod) > 0) chips.push(`Реакции +${fx.reactionsMod}`);

  for (const tm of (fx.testMods || [])) {
    const scope = tm.allTests ? "Все тесты"
      : tm.allSkills ? "Все навыки"
      : tm.allNonT ? "Тесты (кроме T)"
      : (Array.isArray(tm.skill) && tm.skill.length)
        ? (tm.skill.length > 3 ? `Навыки (${tm.skill.length})` : tm.skill.map(k => _MUT_SKILL_RU[k] || k).join("/"))
        : (Array.isArray(tm.char) && tm.char.length)
          ? tm.char.map(k => _MUT_CHAR_ABBR[k] || k.toUpperCase()).join("/")
          : "Тест";
    const effParts = [];
    if (typeof tm.mod === "number" && tm.mod) effParts.push(_fmtSignedNum(tm.mod));
    else if (tm.formula) effParts.push(tm.formula);
    if (tm.adv) effParts.push("Преим.");
    if (tm.dis) effParts.push("Помеха");
    if (tm.deg) effParts.push(`+${tm.deg} Усп.`);
    if (tm.degX2) effParts.push("Усп.×2");
    if (effParts.length) {
      testChips.push(`${scope} ${effParts.join(", ")}${tm.when ? ` (${tm.when})` : ""}`);
    } else if (tm.note) {
      testChips.push(`${scope}: ${tm.note}`);
    }
  }

  return {
    fx,
    chips,
    testChips,
    any: chips.length > 0 || testChips.length > 0 || subMeta.subOptions.length > 0,
    ...subMeta
  };
}
