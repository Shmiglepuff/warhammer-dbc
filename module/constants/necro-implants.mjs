// module/constants/necro-implants.mjs
// ════════════════════════════════════════════════════════════════════════
//  Кибернетика Гробничных Миров — импланты Некрокузнеца (Liber Noctis, гл. VI).
//  Данные — из книги (tools/build_nightlords_data.py → nightlords-data.mjs).
//  Категория necrodermal → папка «Гробничная кибернетика (Некрокузнец)».
//  installed — место установки из «Справочника по слотам», подобранное так,
//  чтобы Хирургикон и фигура ТЕЛО сами нашли слот (classifyImplant).
//
//  Чистый L1-модуль (импорт только ./nightlords-data.mjs):
//   • NECRO_IMPLANTS — все 16 имплантов со структурированными эффектами;
//   • NECRO_IMPLANT_SPECS — структурированный реестр всех 16 имплантов;
//   • NECRO_REACTIVE_ACTIONS — реактивные 1⚙ действия (Реактивная Сетка,
//     Узел Гауссовой Диссипации, Привод Инверсии Вектора, Ноосферный Файрвол);
//   • listActorNecroReactions(actor), resolveNecroReactionSpec(key),
//     evaluateNecroReaction(key, ctx), matchNecroImplantSpec(itemOrName).
// ════════════════════════════════════════════════════════════════════════
import { NECRON_ALL_AUGMENTS } from "./necrons/augments.mjs";

const NS = "warhammer-dbc";
const IMG = "systems/warhammer-dbc/assets/necron-icons/ic-adjuster.webp";

const FX0 = {
  charBonusStat: "", charBonusValue: 0, charBonuses: [], charValueBonuses: [],
  armourAll: 0, naturalArmour: 0, machine: 0,
  naturalArmourBody: 0, naturalArmourArms: 0,
  apAll: 0, apHead: 0, apBody: 0, apArms: 0, apLegs: 0,
  tbAbsorption: 0, tbAbsorptionBody: 0,
  fearRating: 0, sizeMod: 0, sizeMin: 0, initMod: 0, speedMod: 0, woundsBonus: 0,
  flyer: 0, reactionsMod: 0
};

const SLOT = {
  "Лобная кора": "лобная кора, черепной узел",
  "Окулярная система": "окулярная система (глаз)",
  "Кровеносная система": "энергоканалы у сердца-реактора",
  "Скелет": "скелет (позвоночник, таз)",
  "Кожа": "подкожно, под слоем некродермиса",
  "Руки": "рука (предплечье, кисть)",
  "Механодендриты": "основание механодендрита",
  "Всё тело": "всё тело",
  "Прочее": "внутренняя полость грудной клетки"
};

const VALID_ARMOR_LOCS = new Set(["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"]);

const LOC_LABELS = Object.freeze({
  all: "все зоны",
  head: "Голова",
  body: "Торс",
  leftArm: "Л. рука",
  rightArm: "П. рука",
  leftLeg: "Л. нога",
  rightLeg: "П. нога"
});

// «Poor.Q: …; Good.Q: …; Best.Q: …» — отдельными строками для листа (plain text для textarea/esc).
const fmt = (t) => String(t).replace(/\s(Poor\.Q|Good\.Q|Best\.Q):/g, "\n$1:").trim();

function _normQuality(raw) {
  const q = String(raw || "common").trim().toLowerCase();
  if (q === "artisan") return "best";
  if (q === "poor" || q === "common" || q === "good" || q === "best") return q;
  return "common";
}

function _byQuality(table, quality, fallback = 0) {
  if (!table || typeof table !== "object") return fallback;
  const q = _normQuality(quality);
  return table[q] ?? table.common ?? table.good ?? fallback;
}

function _charBonus(actor, statKey) {
  const c = actor?.system?.characteristics?.[statKey];
  if (!c) return 0;
  if (Number.isFinite(Number(c.bonus))) return Number(c.bonus);
  const total = Number(c.total ?? c.value ?? c.base) || 0;
  const sup = Number(c.supernatural) || 0;
  return Math.floor(total / 10) + sup;
}

function _readFlag(doc, key) {
  if (!doc) return undefined;
  if (typeof doc.getFlag === "function") return doc.getFlag(NS, key);
  return doc.flags?.[NS]?.[key];
}

function _itemsArray(actor) {
  const raw = actor?.items;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.contents)) return raw.contents;
  if (typeof raw.values === "function") return [...raw.values()];
  if (typeof raw[Symbol.iterator] === "function") return [...raw];
  return [];
}

function _cloneSpecEffects(extra = {}) {
  return {
    ...FX0,
    charBonuses: Array.isArray(extra.charBonuses) ? extra.charBonuses.map(x => ({ ...x })) : [],
    charValueBonuses: Array.isArray(extra.charValueBonuses) ? extra.charValueBonuses.map(x => ({ ...x })) : [],
    ...(extra.vsType ? { vsType: { ...extra.vsType } } : {}),
    ...(extra.vsSub ? { vsSub: { ...extra.vsSub } } : {}),
    ...(Number.isFinite(Number(extra.regen)) ? { regen: Number(extra.regen) } : {}),
    ...(Array.isArray(extra.testMods) ? { testMods: extra.testMods.map(m => ({ ...m, ...(m.byQuality ? { byQuality: { ...m.byQuality } } : {}), ...(m.charKeys ? { charKeys: [...m.charKeys] } : {}), ...(m.altSkills ? { altSkills: [...m.altSkills] } : {}) })) } : {}),
    ...(extra.reactiveActionKey ? { reactiveActionKey: extra.reactiveActionKey } : {}),
    ...(extra.passiveSpec ? { passiveSpec: structuredClone(extra.passiveSpec) } : {}),
    ...(extra.actionSpec ? { actionSpec: structuredClone(extra.actionSpec) } : {}),
    ...(extra.storageSpec ? { storageSpec: structuredClone(extra.storageSpec) } : {}),
    ...(extra.reactiveSpec ? { reactiveSpec: structuredClone(extra.reactiveSpec) } : {})
  };
}

// ════════════════════════════════════════════════════════════════════════
//  РЕАКТИВНЫЕ 1⚙ ДЕЙСТВИЯ НЕКРОДЕРМИСНЫХ ИМПЛАНТОВ (чистый L1)
// ════════════════════════════════════════════════════════════════════════
export const NECRO_REACTIVE_ACTIONS = Object.freeze({
  reactive_necrodermis_mesh: Object.freeze({
    key: "reactive_necrodermis_mesh",
    implantKey: "reactive_necrodermis_mesh",
    ru: "Реактивная Сетка Некродермиса",
    en: "Reactive Necrodermis Mesh",
    shortLabel: "Реактивная Сетка",
    cogCost: 1,
    actionType: "reaction",
    usesPerRound: 1,
    trigger: "on_hit_before_damage",
    img: "icons/svg/shield.svg",
    apBonusByQuality: Object.freeze({ poor: 1, common: 2, good: 2, best: 3 }),
    tempApCap: 3,
    matchRe: /(?<![а-яёa-z])reactive\s+necrodermis\s+mesh(?![а-яёa-z])|реактивн[а-яё]*\s+сетк[а-яё]*(?:\s+некродермис[а-яё]*)?/i,
    effectSpec: Object.freeze({
      kind: "temp_ap_boost",
      cogCost: 1,
      usesPerRound: 1,
      tempApCap: 3,
      apBonusByQuality: Object.freeze({ poor: 1, common: 2, good: 2, best: 3 }),
      appliesToHitZone: true
    })
  }),

  gauss_dissipation_node: Object.freeze({
    key: "gauss_dissipation_node",
    implantKey: "gauss_dissipation_node",
    ru: "Узел Гауссовой Диссипации",
    en: "Gauss Dissipation Node",
    shortLabel: "Гауссова Диссипация",
    cogCost: 1,
    actionType: "reaction",
    usesPerRound: 1,
    trigger: "on_energy_damage_after_armor",
    img: "icons/svg/lightning.svg",
    damageTypeFilter: "energy",
    excludesWarpAndPsy: true,
    reductionFormulaByQuality: Object.freeze({ poor: "1d5", common: "1d5+2", good: "1d5+2", best: "1d5+4" }),
    reductionFlatByQuality: Object.freeze({ poor: 0, common: 2, good: 2, best: 4 }),
    matchRe: /(?<![а-яёa-z])gauss\s+dissipation\s+node(?![а-яёa-z])|узел\s+гауссов[а-яё]*\s+диссипац[а-яё]*/i,
    effectSpec: Object.freeze({
      kind: "energy_damage_reduction",
      cogCost: 1,
      usesPerRound: 1,
      damageType: "energy",
      excludesWarpAndPsy: true,
      reductionDice: "1d5",
      reductionFormulaByQuality: Object.freeze({ poor: "1d5", common: "1d5+2", good: "1d5+2", best: "1d5+4" }),
      reductionFlatByQuality: Object.freeze({ poor: 0, common: 2, good: 2, best: 4 })
    })
  }),

  vector_inversion_drive: Object.freeze({
    key: "vector_inversion_drive",
    implantKey: "vector_inversion_drive",
    ru: "Привод Инверсии Вектора",
    en: "Vector Inversion Drive",
    shortLabel: "Инверсия Вектора",
    cogCost: 1,
    actionType: "reaction",
    usesPerRound: 1,
    trigger: "on_fall_or_impulse",
    img: "icons/svg/wing.svg",
    fallHeightMultByQuality: Object.freeze({ poor: 1, common: 2, good: 2, best: 3 }),
    landOnFeetAtZero: true,
    dodgeShiftBonusByQuality: Object.freeze({ poor: 0, common: 10, good: 10, best: 20 }),
    matchRe: /(?<![а-яёa-z])vector\s+inversion\s+drive(?![а-яёa-z])|привод\s+инверси[ия]\s+вектор[а-яё]*/i,
    effectSpec: Object.freeze({
      kind: "vector_inversion",
      cogCost: 1,
      usesPerRound: 1,
      fallHeightMultByQuality: Object.freeze({ poor: 1, common: 2, good: 2, best: 3 }),
      landOnFeetAtZero: true,
      noFlightOrHorizontalShift: true,
      dodgeShiftBonusByQuality: Object.freeze({ poor: 0, common: 10, good: 10, best: 20 })
    })
  }),

  noospheric_firewall_sever: Object.freeze({
    key: "noospheric_firewall_sever",
    implantKey: "noospheric_firewall",
    ru: "Ноосферный Файрвол: Обрыв Подключения",
    en: "Noospheric Firewall: Sever Link",
    shortLabel: "Обрыв Ноосферы",
    cogCost: 1,
    actionType: "reaction",
    usesPerRound: 1,
    trigger: "on_resist_hack",
    img: "icons/svg/padlock.svg",
    resistBonusByQuality: Object.freeze({ poor: 0, common: 10, good: 10, best: 20 }),
    matchRe: /(?<![а-яёa-z])noospheric\s+firewall(?![а-яёa-z])|ноосферн[а-яё]*\s+файрвол(?![а-яёa-z])/i,
    effectSpec: Object.freeze({
      kind: "sever_noosphere_link",
      cogCost: 1,
      usesPerRound: 1,
      seversHackLink: true,
      requiresReconnect: true,
      resistBonusByQuality: Object.freeze({ poor: 0, common: 10, good: 10, best: 20 })
    })
  })
});

// ════════════════════════════════════════════════════════════════════════
//  СТРУКТУРИРОВАННЫЕ СПЕЦИФИКАЦИИ ВСЕХ 16 ИМПЛАНТОВ НЕКРОДЕРМИСА
// ════════════════════════════════════════════════════════════════════════
export const NECRO_IMPLANT_SPECS = Object.freeze([
  {
    key: "noospheric_resonator",
    name: "Noospheric Resonator / Резонатор Ноосферы",
    matchRe: /(?<![а-яёa-z])noospheric\s+resonator(?![а-яёa-z])|резонатор\s+ноосфер[а-яё]*/i,
    effects: {
      testMods: [{
        skillKey: "forbiddenLore",
        condition: "noosphere_signal_analysis",
        label: "Резонатор Ноосферы: анализ ноосферного сигнала",
        byQuality: { poor: 0, common: 0, good: 0, best: 10 }
      }],
      passiveSpec: {
        kind: "noosphere_sense",
        rangeByQuality: { poor: 5, common: 10, good: 20, best: 50 },
        identifiesTypeFromQuality: "good"
      },
      actionSpec: {
        action: "full",
        cogCost: 0,
        skillKey: "forbiddenLore",
        specialization: "Xenos: Necrontyr",
        testMod: 0
      }
    }
  },
  {
    key: "thermal_signature_regulator",
    name: "Thermal Signature Regulator / Регулятор Тепловой Сигнатуры",
    matchRe: /(?<![а-яёa-z])thermal\s+signature\s+regulator(?![а-яёa-z])|регулятор\s+тепловой\s+сигнатур[а-яё]*/i,
    effects: {
      testMods: [{
        skillKey: "stealth",
        condition: "vs_thermal_sensors",
        label: "Регулятор Тепловой Сигнатуры: Stealth против тепловизоров",
        byQuality: { poor: 10, common: 20, good: 20, best: 30 },
        penaltyAfterExertion: -10
      }],
      passiveSpec: {
        kind: "thermal_masking",
        stealthBonusByQuality: { poor: 10, common: 20, good: 20, best: 30 },
        exertionPenalty: -10
      }
    }
  },
  {
    key: "dynastic_cipher_matrix",
    name: "Dynastic Cipher Matrix / Матрица Династического Шифра",
    matchRe: /(?<![а-яёa-z])dynastic\s+cipher\s+matrix(?![а-яёa-z])|матриц[а-яё]*\s+династическ[а-яё]*\s+шифр[а-яё]*/i,
    effects: {
      testMods: [{
        skillKey: "forbiddenLore",
        condition: "dynastic_protocol",
        label: "Матрица Династического Шифра: анализ династических протоколов",
        byQuality: { poor: 0, common: 10, good: 10, best: 20 }
      }],
      actionSpec: {
        kind: "cipher_analysis",
        durationMinutes: 1,
        cogCost: 0,
        skillKey: "forbiddenLore",
        specialization: "Xenos: Necrontyr",
        testMod: 0,
        bestSequenceDoS: 3
      }
    }
  },
  {
    key: "noospheric_firewall",
    name: "Noospheric Firewall / Ноосферный Файрвол",
    matchRe: NECRO_REACTIVE_ACTIONS.noospheric_firewall_sever.matchRe,
    effects: {
      reactiveActionKey: "noospheric_firewall_sever",
      testMods: [{
        skillKey: "techUse",
        charKeys: ["wp", "int"],
        condition: "anti_cyber_hack",
        label: "Ноосферный Файрвол: против взлома кибернетики и Ноосферы",
        byQuality: { poor: 0, common: 10, good: 10, best: 20 }
      }],
      reactiveSpec: {
        actionKey: "noospheric_firewall_sever",
        cogCost: 1,
        actionType: "reaction",
        seversHackLink: true
      }
    }
  },
  {
    key: "phase_residue_spectrometer",
    name: "Phase Residue Spectrometer / Спектрометр Фазового Остатка",
    matchRe: /(?<![а-яёa-z])phase\s+residue\s+spectrometer(?![а-яёa-z])|спектрометр\s+фазов[а-яё]*\s+остатк[а-яё]*/i,
    effects: {
      testMods: [{
        skillKey: "techUse",
        charKeys: ["int"],
        condition: "phase_residue_scan",
        label: "Спектрометр Фазового Остатка: сканирование следов фазирования (1⚙)",
        byQuality: { poor: 0, common: 0, good: 0, best: 0 }
      }],
      actionSpec: {
        kind: "phase_trace_scan",
        action: "full",
        cogCost: 1,
        skillKey: "techUse",
        charKey: "int",
        testMod: 0,
        rangeByQuality: { poor: 5, common: 10, good: 10, best: 20 },
        traceWindowMinByQuality: { poor: 10, common: 60, good: 60, best: 360 },
        dosDirectionAndTime: 3,
        dosTrajectory: 5
      }
    }
  },
  {
    key: "inertial_balance_matrix",
    name: "Inertial Balance Matrix / Матрица Инерционного Равновесия",
    matchRe: /(?<![а-яёa-z])inertial\s+balance\s+matrix(?![а-яёa-z])|матриц[а-яё]*\s+инерционн[а-яё]*\s+равновес[а-яё]*/i,
    effects: {
      testMods: [{
        skillKey: "acrobatics",
        altSkills: ["athletics"],
        charKeys: ["ag", "s"],
        condition: "anti_knockdown_push",
        label: "Матрица Инерционного Равновесия: против Сбивания, Потери Равновесия и Сдвига",
        byQuality: { poor: 0, common: 10, good: 10, best: 20 }
      }],
      passiveSpec: {
        kind: "stability",
        antiKnockdownByQuality: { poor: 0, common: 10, good: 10, best: 20 }
      }
    }
  },
  {
    key: "reactive_necrodermis_mesh",
    name: "Reactive Necrodermis Mesh / Реактивная Сетка Некродермиса",
    matchRe: NECRO_REACTIVE_ACTIONS.reactive_necrodermis_mesh.matchRe,
    effects: {
      reactiveActionKey: "reactive_necrodermis_mesh",
      reactiveSpec: {
        actionKey: "reactive_necrodermis_mesh",
        cogCost: 1,
        actionType: "reaction",
        usesPerRound: 1,
        apBonusByQuality: { poor: 1, common: 2, good: 2, best: 3 },
        tempApCap: 3
      }
    }
  },
  {
    key: "vector_inversion_drive",
    name: "Vector Inversion Drive / Привод Инверсии Вектора",
    matchRe: NECRO_REACTIVE_ACTIONS.vector_inversion_drive.matchRe,
    effects: {
      reactiveActionKey: "vector_inversion_drive",
      testMods: [{
        skillKey: "acrobatics",
        charKeys: ["ag"],
        condition: "vector_inversion_landing",
        label: "Привод Инверсии Вектора: гашение импульса падения (1⚙)",
        byQuality: { poor: 0, common: 10, good: 10, best: 20 }
      }],
      reactiveSpec: {
        actionKey: "vector_inversion_drive",
        cogCost: 1,
        actionType: "reaction",
        usesPerRound: 1,
        fallHeightMultByQuality: { poor: 1, common: 2, good: 2, best: 3 },
        landOnFeetAtZero: true
      }
    }
  },
  {
    key: "optical_refraction_veil",
    name: "Optical Refraction Veil / Оптическая Рефракционная Завеса",
    matchRe: /(?<![а-яёa-z])optical\s+refraction\s+veil(?![а-яёa-z])|оптическ[а-яё]*\s+рефракционн[а-яё]*\s+завес[а-яё]*/i,
    effects: {
      testMods: [{
        skillKey: "stealth",
        condition: "visual_veil_active",
        label: "Оптическая Рефракционная Завеса: Stealth против взгляда (≤½ SPD)",
        byQuality: { poor: 0, common: 10, good: 10, best: 20 }
      }],
      actionSpec: {
        kind: "stealth_veil",
        action: "half",
        cogCost: 1,
        toggle: true,
        maxSpeedFraction: 0.5,
        breaksOn: ["run", "charge", "attack"]
      }
    }
  },
  {
    key: "gauss_dissipation_node",
    name: "Gauss Dissipation Node / Узел Гауссовой Диссипации",
    matchRe: NECRO_REACTIVE_ACTIONS.gauss_dissipation_node.matchRe,
    effects: {
      reactiveActionKey: "gauss_dissipation_node",
      vsType: { energy: 0 },
      reactiveSpec: {
        actionKey: "gauss_dissipation_node",
        cogCost: 1,
        actionType: "reaction",
        usesPerRound: 1,
        damageType: "energy",
        excludesWarpAndPsy: true,
        reductionFormulaByQuality: { poor: "1d5", common: "1d5+2", good: "1d5+2", best: "1d5+4" },
        reductionFlatByQuality: { poor: 0, common: 2, good: 2, best: 4 }
      }
    }
  },
  {
    key: "tesseract_cache",
    name: "Tesseract Cache / Тессерактовое Хранилище",
    matchRe: /(?<![а-яёa-z])tesseract\s+cache(?![а-яёa-z])|тессерактов[а-яё]*\s+хранилищ[а-яё]*/i,
    effects: {
      storageSpec: {
        kind: "extradimensional_pocket",
        maxItems: 1,
        storeAction: "full",
        retrieveAction: "half",
        maxWeightKgByQuality: { poor: 5, common: 10, good: 10, best: 20 },
        maxDimsCmByQuality: { poor: [20, 20, 40], common: [30, 30, 60], good: [30, 30, 60], best: [40, 40, 80] },
        forbids: ["living", "activeConstruct", "warpArtifact", "extradimensional"],
        haywireLocksAccess: true
      }
    }
  },
  {
    key: "canoptek_scout_cradle",
    name: "Canoptek Scout Cradle / Гнездо Скарабея-Разведчика",
    matchRe: /(?<![а-яёa-z])canoptek\s+scout\s+cradle(?![а-яёa-z])|гнезд[а-яё]*\s+скарабе[яй]\s*[-–]\s*разведчик[а-яё]*/i,
    effects: {
      actionSpec: {
        kind: "canoptek_scout",
        action: "half",
        cogCost: 1,
        sensorSwitchAction: "half",
        speedPerRound: 10,
        structure: 1,
        ap: 0,
        maxActive: 1,
        usesEnslavedLimit: false,
        linkRangeByQuality: { poor: 30, common: 100, good: 100, best: 300 }
      }
    }
  },
  {
    key: "canoptek_microforge",
    name: "Canoptek Microforge / Каноптекская Микрокузница",
    matchRe: /(?<![а-яёa-z])canoptek\s+microforge(?![а-яёa-z])|каноптекск[а-яё]*\s+микрокузниц[а-яё]*/i,
    effects: {
      testMods: [{
        skillKey: "techUse",
        charKeys: ["int"],
        condition: "microforge_simple_r2",
        label: "Каноптекская Микрокузница: ремонт/изготовление простой механики до R2",
        byQuality: { poor: 0, common: 0, good: 0, best: 0 }
      }],
      actionSpec: {
        kind: "microforge",
        cogCost: 0,
        skillKey: "techUse",
        testMod: 0,
        materialKg: 0.5,
        maxRarity: 2,
        durationMinByQuality: { poor: 120, common: 60, good: 60, best: 10 },
        forbids: ["weapon", "armor", "cybernetic", "construct", "wounds", "structure"]
      }
    }
  },
  {
    key: "tesseract_anchor",
    name: "Tesseract Anchor / Тессерактовый Якорь",
    matchRe: /(?<![а-яёa-z])tesseract\s+anchor(?![а-яёa-z])|тессерактов[а-яё]*\s+якор[а-яё]*/i,
    effects: {
      actionSpec: {
        kind: "anti_phase_field",
        action: "full",
        cogCost: 2,
        skillKey: "techUse",
        charKey: "int",
        testMod: -20,
        cooldown: "1/scene or 1d5 rounds",
        durationFormula: "1d5",
        targetTeleportPhaseMod: -20,
        radiusByQuality: { poor: 1, common: 3, good: 3, best: 5 },
        cryptekOverlordResistBonus: 20,
        ctanImmune: true
      }
    }
  },
  {
    key: "gravitic_singularity_matrix",
    name: "Gravitic Singularity Matrix / Матрица Гравитационной Сингулярности",
    matchRe: /(?<![а-яёa-z])gravitic\s+singularity\s+matrix(?![а-яёa-z])|матриц[а-яё]*\s+гравитационн[а-яё]*\s+сингулярност[а-яё]*/i,
    effects: {
      actionSpec: {
        kind: "gravitic_terrain_field",
        action: "full",
        cogCost: 2,
        skillKey: "techUse",
        charKey: "int",
        testMod: -20,
        castRangeMeters: 20,
        cooldown: "1/scene or 1d5 rounds",
        terrainPenalty: -30,
        runChargeTestChar: "s",
        runChargeTestMod: -10,
        radiusByQuality: { poor: 2, common: 3, good: 3, best: 5 },
        durationByQuality: { poor: "1", common: "1d5", good: "1d5", best: "1d5" },
        bestExcludesSelfAndIbAllies: true,
        dealsDamage: false
      }
    }
  },
  {
    key: "tomb_network_interdictor",
    name: "Tomb Network Interdictor / Глушитель Гробничной Сети",
    matchRe: /(?<![а-яёa-z])tomb\s+network\s+interdictor(?![а-яёa-z])|глушител[а-яё]*\s+гробничн[а-яё]*\s+сет[а-яё]*/i,
    effects: {
      actionSpec: {
        kind: "noosphere_interdictor",
        action: "full",
        cogCost: 2,
        skillKey: "techUse",
        charKey: "int",
        testMod: -20,
        cooldown: "1/scene or 1d5 rounds",
        radiusByQuality: { poor: 5, common: 10, good: 10, best: 15 },
        durationByQuality: { poor: "1", common: "1d5", good: "1d5", best: "1d5" },
        blocksRemoteConstructCommands: true,
        bestExcludesPbEnslaved: true,
        cryptekBreakChar: "wp",
        cryptekBreakMod: 20
      }
    }
  }
]);

/** Подобрать структурированную спецификацию одного из 16 имплантов Некродермиса по предмету или имени. */
export function matchNecroImplantSpec(itemOrName) {
  if (!itemOrName) return null;
  let nm = "";
  if (typeof itemOrName === "string") {
    nm = itemOrName.trim();
  } else if (typeof itemOrName === "object") {
    if (itemOrName.type && itemOrName.type !== "implant" && itemOrName.type !== "cybernetic") return null;
    nm = String(itemOrName.name || "").trim();
  }
  if (!nm) return null;
  for (const spec of NECRO_IMPLANT_SPECS) {
    if (spec.key === nm || spec.matchRe.test(nm)) return spec;
  }
  return null;
}

/** Найти спецификацию реактивного 1⚙ действия по ключу или RU/EN названию импланта. */
export function resolveNecroReactionSpec(keyOrName) {
  if (!keyOrName) return null;
  const raw = typeof keyOrName === "object" ? String(keyOrName.key || keyOrName.name || "").trim() : String(keyOrName).trim();
  if (!raw) return null;
  if (NECRO_REACTIVE_ACTIONS[raw]) return NECRO_REACTIVE_ACTIONS[raw];
  const low = raw.toLowerCase();
  for (const spec of Object.values(NECRO_REACTIVE_ACTIONS)) {
    if (spec.key === low || spec.implantKey === low || spec.matchRe.test(raw)) return spec;
  }
  return null;
}

/**
 * Чистый L1-оценщик реактивного 1⚙ действия Некродермиса.
 * Возвращает точные числовые расчёты, текстовую сводку и готовый объект `aeData` для ActiveEffect.
 */
export function evaluateNecroReaction(keyOrSpec, ctx = {}) {
  const spec = typeof keyOrSpec === "object" && keyOrSpec?.key
    ? (NECRO_REACTIVE_ACTIONS[keyOrSpec.key] || keyOrSpec)
    : resolveNecroReactionSpec(keyOrSpec);
  if (!spec) return null;

  const quality = _normQuality(ctx.quality ?? ctx.item?.system?.quality ?? "common");
  const itemId = String(ctx.item?.id || ctx.item?._id || ctx.itemId || "");

  if (spec.key === "reactive_necrodermis_mesh") {
    const apBonus = _byQuality(spec.apBonusByQuality, quality, 2);
    const rawLoc = String(ctx.location || "all").trim();
    const loc = VALID_ARMOR_LOCS.has(rawLoc) ? rawLoc : "all";
    const locLabel = LOC_LABELS[loc] || LOC_LABELS.all;
    const changeKey = loc === "all" ? "wda.armor.all" : `wda.armor.${loc}`;
    const label = `${spec.shortLabel} (+${apBonus} AP · ${spec.cogCost}⚙)`;
    const summary = `Реакция (${spec.cogCost}⚙, 1/Раунд): +${apBonus} AP (${locLabel}) до расчёта урона (кап временных бонусов AP: +${spec.tempApCap}).`;
    const aeData = {
      name: `${spec.shortLabel} (+${apBonus} AP)`,
      img: spec.img,
      duration: { rounds: 1 },
      changes: [{ key: changeKey, mode: 2, value: String(apBonus) }],
      flags: {
        [NS]: {
          necroReaction: {
            key: spec.key,
            itemId,
            cogCost: spec.cogCost,
            quality,
            apBonus,
            tempApCap: spec.tempApCap,
            location: loc
          }
        }
      }
    };
    return {
      key: spec.key,
      valid: true,
      cogCost: spec.cogCost,
      quality,
      apBonus,
      tempApCap: spec.tempApCap,
      location: loc,
      label,
      summary,
      aeData,
      effectSpec: { ...spec.effectSpec, quality, apBonus, location: loc }
    };
  }

  if (spec.key === "gauss_dissipation_node") {
    const formula = _byQuality(spec.reductionFormulaByQuality, quality, "1d5+2");
    const flatBonus = _byQuality(spec.reductionFlatByQuality, quality, 2);
    const dmgType = String(ctx.damageType || "energy").trim().toLowerCase();
    const isWarpOrPsy = Boolean(ctx.isWarp || ctx.isPsy || dmgType === "warp");
    const eligible = dmgType === "energy" && !isWarpOrPsy;
    const rollVal = Number(ctx.rollValue);
    const hasRoll = Number.isFinite(rollVal) && rollVal > 0;
    const reducedDamage = eligible && hasRoll ? Math.max(0, Math.trunc(rollVal) + flatBonus) : 0;
    const label = `${spec.shortLabel} (−${formula} E · ${spec.cogCost}⚙)`;
    const summary = eligible
      ? `Реакция (${spec.cogCost}⚙, 1/Раунд): снижает урон типа E после брони на ${formula} (не против Варпа и психосил).`
      : "Узел Гауссовой Диссипации срабатывает только против обычного урона типа E (не Варп и не психосилы).";
    const aeData = {
      name: `${spec.shortLabel} (−${formula} E)`,
      img: spec.img,
      duration: { rounds: 1 },
      changes: [],
      flags: {
        [NS]: {
          necroReaction: {
            key: spec.key,
            itemId,
            cogCost: spec.cogCost,
            quality,
            damageType: "energy",
            reductionFormula: formula,
            flatBonus,
            excludesWarpAndPsy: true
          }
        }
      }
    };
    return {
      key: spec.key,
      valid: eligible,
      eligible,
      cogCost: spec.cogCost,
      quality,
      reductionFormula: formula,
      flatBonus,
      reducedDamage,
      label,
      summary,
      aeData,
      effectSpec: { ...spec.effectSpec, quality, reductionFormula: formula, flatBonus }
    };
  }

  if (spec.key === "vector_inversion_drive") {
    const mult = _byQuality(spec.fallHeightMultByQuality, quality, 2);
    const agBonus = Number.isFinite(Number(ctx.agBonus)) ? Number(ctx.agBonus) : _charBonus(ctx.actor, "ag");
    const reducedMeters = Math.max(0, agBonus * mult);
    const hasFall = Number.isFinite(Number(ctx.fallHeightMeters));
    const effectiveFallHeight = hasFall ? Math.max(0, Number(ctx.fallHeightMeters) - reducedMeters) : 0;
    const landsOnFeet = hasFall ? effectiveFallHeight === 0 : true;
    const dodgeShiftBonus = _byQuality(spec.dodgeShiftBonusByQuality, quality, 10);
    const multTag = mult === 1 ? "A.b" : `A.b×${mult}`;
    const label = `${spec.shortLabel} (−${multTag} м · ${spec.cogCost}⚙)`;
    const summary = `Реакция (${spec.cogCost}⚙): гасит импульс падения на ${multTag} м${agBonus > 0 ? ` (−${reducedMeters} м)` : ""}; при 0 м — приземление на ноги.`;
    const aeData = {
      name: `${spec.shortLabel} (−${multTag} м)`,
      img: spec.img,
      duration: { rounds: 1 },
      changes: [],
      flags: {
        [NS]: {
          necroReaction: {
            key: spec.key,
            itemId,
            cogCost: spec.cogCost,
            quality,
            fallHeightMult: mult,
            reducedMeters,
            landOnFeetAtZero: true,
            dodgeShiftBonus
          }
        }
      }
    };
    return {
      key: spec.key,
      valid: true,
      cogCost: spec.cogCost,
      quality,
      fallHeightMult: mult,
      agBonus,
      reducedMeters,
      effectiveFallHeight,
      landsOnFeet,
      dodgeShiftBonus,
      label,
      summary,
      aeData,
      effectSpec: { ...spec.effectSpec, quality, fallHeightMult: mult, reducedMeters, dodgeShiftBonus }
    };
  }

  if (spec.key === "noospheric_firewall_sever") {
    const resistBonus = _byQuality(spec.resistBonusByQuality, quality, 10);
    const label = `${spec.shortLabel} (${spec.cogCost}⚙)`;
    const summary = `Реакция (${spec.cogCost}⚙): отразив взлом Ноосферы/кибернетики, обрывает подключение противника (нужно подключаться заново).`;
    const aeData = {
      name: spec.ru,
      img: spec.img,
      duration: { rounds: 1 },
      changes: [],
      flags: {
        [NS]: {
          necroReaction: {
            key: spec.key,
            itemId,
            cogCost: spec.cogCost,
            quality,
            seversHackLink: true,
            resistBonus
          }
        }
      }
    };
    return {
      key: spec.key,
      valid: true,
      cogCost: spec.cogCost,
      quality,
      resistBonus,
      seversHackLink: true,
      label,
      summary,
      aeData,
      effectSpec: { ...spec.effectSpec, quality, resistBonus }
    };
  }

  return null;
}

/**
 * Возвращает доступные реактивные 1⚙ действия Некродермиса для установленных имплантов актора.
 * Каждый элемент: `{ key, itemId, name, quality, cogCost, actionType, usesPerRound, label, summary, aeData, effectSpec }`.
 */
export function listActorNecroReactions(actor, { includeUninstalled = false } = {}) {
  if (!actor) return [];
  const out = [];
  const seen = new Set();

  for (const item of _itemsArray(actor)) {
    if (!item || (item.type !== "implant" && item.type !== "cybernetic")) continue;
    const isInstalled = Boolean(_readFlag(item, "installed"));
    if (!includeUninstalled && !isInstalled) continue;

    const cat = String(item.system?.category || "").trim().toLowerCase();
    const spec = resolveNecroReactionSpec(item.system?.effects?.reactiveActionKey || item.name);
    if (!spec) continue;
    if (cat && cat !== "necrodermal" && !spec.matchRe.test(String(item.name || ""))) continue;

    const itemId = String(item.id || item._id || "");
    const dedupeKey = `${spec.key}:${itemId || item.name}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const evaluated = evaluateNecroReaction(spec, { actor, item });
    if (!evaluated) continue;

    out.push({
      key: spec.key,
      itemId,
      name: String(item.name || spec.ru),
      quality: evaluated.quality,
      cogCost: spec.cogCost,
      actionType: spec.actionType,
      usesPerRound: spec.usesPerRound,
      label: evaluated.label,
      summary: evaluated.summary,
      aeData: evaluated.aeData,
      effectSpec: evaluated.effectSpec
    });
  }

  return out;
}

const ZONE_SLOT = {
  "Голова": "лобная кора, черепной узел",
  "Лобная доля": "лобная кора, черепной узел",
  "Лобная доля / Ядро": "лобная кора, черепной узел",
  "Горло / Голова": "гортань, респираторный узел",
  "Оптика": "окулярная система (глаз)",
  "Окуляры": "окулярная система (глаз)",
  "Торс": "внутренняя полость грудной клетки (торс)",
  "Грудина": "внутренняя полость грудной клетки (торс)",
  "Корпус": "внутренняя полость грудной клетки (торс)",
  "Ядро": "энергоканалы у сердца-реактора",
  "Сердце / Ядро": "энергоканалы у сердца-реактора",
  "Кровоток": "энергоканалы у сердца-реактора",
  "Кровоток / Кожа": "подкожно, под слоем некродермиса",
  "Кожа": "подкожно, под слоем некродермиса",
  "Кожа / Голова": "подкожно, под слоем некродермиса",
  "Оболочка": "подкожно, под слоем некродермиса",
  "Покрытие корпуса": "подкожно, панцирь торса",
  "Покрытие ног": "ноги (сервоприводы опоры)",
  "Покрытие рук": "рука (предплечье, кисть)",
  "Покрытие конечностей": "рука (предплечье, кисть)",
  "Скелет": "скелет (позвоночник, таз)",
  "Позвоночник": "скелет (позвоночник, таз)",
  "Плечи / Спина": "скелет (позвоночник, таз)",
  "Спина": "скелет (позвоночник, таз)",
  "Скелет / Ноги": "ноги (скелет, сервоприводы)",
  "Ноги / Скелет": "ноги (скелет, сервоприводы)",
  "Руки": "рука (предплечье, кисть)",
  "Манипулятор": "основание механодендрита",
  "Ноги": "ноги (сервоприводы опоры)",
  "Силуэт": "всё тело",
  "Всё тело": "всё тело"
};

function _parseAugRarity(r) {
  const m = String(r || "").match(/R\s*(\d+)/i);
  return m ? Number(m[1]) : 2;
}

// ════════════════════════════════════════════════════════════════════════
//  КАТАЛОГ 68 АУГМЕНТИК НЕКРОДЕРМИСА (Liber Aeternum, Гл. VI, стр. 170–188),
//  обогащённый структурированными пассивными и 1⚙ реактивными эффектами
// ════════════════════════════════════════════════════════════════════════
export const NECRO_IMPLANTS = NECRON_ALL_AUGMENTS.map(a => {
  const spec = matchNecroImplantSpec(a.name);
  const rNum = _parseAugRarity(a.rarity);
  const slot = ZONE_SLOT[a.zone] || SLOT[a.zone] || String(a.zone || "всё тело");
  return {
    name: a.name,
    type: "implant",
    img: IMG,
    folder: a.tier === 1
      ? "Гробничные узлы (Тир I)"
      : a.tier === 2
        ? (a.school === "VI" ? "Покрытия оболочки (Тир II)" : "Узлы Конклавов (Тир II)")
        : a.tier === 3
          ? "Шедевры Некродермиса (Тир III)"
          : "Текучесть Формы (Тир IV)",
    system: {
      category: "necrodermal",
      quality: "common",
      availability: rNum,
      installed: slot,
      book: "necrons",
      source: a.source || "Liber Aeternum · Гл. VI",
      description: `Тир ${a.tier} (${a.rarity}, слотов: ${a.slots ?? 1}, Банк: ${a.bank ?? "—"}, ЖМ: ${a.lm ?? "—"}). ${a.description}`,
      effect: fmt(a.description),
      linkedWeapon: "",
      effects: _cloneSpecEffects(spec?.effects || {})
    }
  };
});
