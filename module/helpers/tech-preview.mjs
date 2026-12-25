import { bloodPenalty } from "./elite-blood.mjs";
// module/helpers/tech-preview.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Чистые функции превью Техночудес: суммарное поддержание Процессов/Славословий,
//  превью порога активации (навык + Железо + Компенсатор + переменная X) и
//  компактные бейджи автоматизации (паритет с module/helpers/psy-preview.mjs).
//  Чистый листовой модуль L1 (импортирует только constants/* и ./tech-iron.mjs).
// ═════════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS, SKILL_RANKS } from "../constants/characteristics.mjs";
import { DAMAGE_TYPES } from "../constants/items.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../constants/skills.mjs";
import { TECH_MIRACLE_TYPES } from "../constants/tech.mjs";
import { techMeta } from "../constants/tech-header.mjs";
import {
  PSY_CONDITIONS_MAP,
  PSY_TEST_MOD_SCOPES,
  PSY_REROLL_RULES
} from "../constants/tech-constructor.mjs";
import { WEAPON_PROPERTIES } from "../constants/weapon-properties.mjs";
import { evaluateTechIron } from "./tech-iron.mjs";
import { actorHasDigitalHatred, computeNoosphereUpkeep } from "./noosphere-hacking.mjs";
import { resolveActorFrameState } from "../constants/implant-mechanics.mjs";
import { getBionicsOfVeneration, hasCorposantStave, corposantLuminenShockRange } from "./mechanicum.mjs";
import { evaluateFatiguePenalty } from "./fatigue.mjs";
import { actorItemsArray } from "./utils.mjs";

const DMG_SHORT = Object.freeze({
  energy: "E", impact: "I", rending: "R", blast: "X", chemical: "Ch"
});

const SKILL_ABBR = Object.freeze({
  techUse: "Тех",
  logic: "Лог",
  medicae: "Мед",
  awareness: "Бдит",
  security: "Без",
  trade: "Рем",
  scrutiny: "Прон",
  athletics: "Атл",
  command: "Ком",
  operate: "Упр",
  psyniscience: "Псин",
  dodge: "Укл",
  parry: "Пар",
  deceive: "Обм",
  intimidate: "Зап",
  stealth: "Скр",
  survival: "Выж",
  acrobatics: "Акр",
  charm: "Обн",
  commerce: "Торг",
  inquiry: "Доз",
  interrogate: "Допр",
  sleightOfHand: "ЛР"
});

const NOOSPHERIC_PIETY_RE = /Noospheric Piety|Ноосферн[а-яё]*\s+(?:Набожност|Благочести)/i;
const DIGITAL_REVELATION_RE = /Digital Revelation|Цифров[а-яё]*\s+Откровен/i;
const CYBERTHEURGY_DISC_RE = /cybertheurg|кибертеург/i;
const NOO_ANIMA_DISC_RE = /nootheurg|ноотеург|animatheurg|аниматеург/i;
const FATIGUE_EXEMPT = new Set(["t", "inf", "cor", "cog", "pf"]);

function _techDiscHay(sys) {
  return `${sys?.discipline || ""} ${sys?.school || ""} ${sys?.path || ""}`;
}
function isCybertheurgyTech(sys) { return CYBERTHEURGY_DISC_RE.test(_techDiscHay(sys)); }
function isNooOrAnimaTech(sys) { return NOO_ANIMA_DISC_RE.test(_techDiscHay(sys)); }

function getActorItems(actor) {
  return actorItemsArray(actor);
}

function charAbbr(key) {
  if (!key) return "";
  if (SKILLS_DEF[key]) return SKILL_ABBR[key] || SKILLS_DEF[key].label.slice(0, 4);
  if (GROUP_SKILLS_DEF[key]) return SKILL_ABBR[key] || GROUP_SKILLS_DEF[key].label.slice(0, 4);
  if (key === "cor") return "Cor";
  return CHARACTERISTICS[key]?.abbr ?? String(key).toUpperCase();
}

function signedNum(n) {
  const v = Number(n) || 0;
  return v >= 0 ? `+${v}` : `−${Math.abs(v)}`;
}

function signedValOrFormula(num, formula) {
  const f = String(formula || "").trim();
  if (f) return /^[+−-]/.test(f) ? f : `+${f}`;
  const v = Number(num) || 0;
  return v ? signedNum(v) : "";
}

/** Вычисляет простую формулу стоимости с переменной X («X», «X+2», «2*X», «X-1»). */
function evalSimpleXCost(formula, xVal, fallback = 0) {
  const s = String(formula ?? "").trim().replace(/\s+/g, "").replace(/[×]/g, "*").replace(/[–−—]/g, "-");
  if (!s) return Math.max(0, Number(fallback) || 0);
  const x = Math.max(0, Number(xVal) || 0);
  if (/^[XХ]$/i.test(s)) return x;
  let m;
  if ((m = s.match(/^[XХ]\+(\d+)$/i))) return x + Number(m[1]);
  if ((m = s.match(/^[XХ]-(\d+)$/i))) return Math.max(0, x - Number(m[1]));
  if ((m = s.match(/^(\d+)\*[XХ]$/i)) || (m = s.match(/^[XХ]\*(\d+)$/i))) return x * Number(m[1]);
  if ((m = s.match(/^(\d+)\*[XХ]\+(\d+)$/i))) return x * Number(m[1]) + Number(m[2]);
  if (/^\d+$/.test(s)) return Number(s);
  return Math.max(0, Number(fallback) || 0);
}

/** Подсчитать число взятий стекуемого таланта (до cap = 3). */
function countTalentStacks(items, re, cap = 3) {
  let count = 0;
  for (const it of items) {
    if (it?.type !== "talent") continue;
    if (!re.test(String(it.name || ""))) continue;
    count += Math.max(1, Number(it.system?.rating) || 1);
  }
  return Math.min(cap, count);
}

/**
 * Рассчитать суммарную нагрузку активных Процессов и скомпилированных Славословий
 * актора (включая ½ ⚙ с округлением вверх, переменную X, поддержание в ⚡ и таланты
 * Noospheric Piety / Digital Revelation).
 */
export function computeTechUpkeepSummary(actor, precomputed = null) {
  const actorItems = precomputed ? null : getActorItems(actor);
  const techList = precomputed?.techPowers ?? actorItems;
  const talentList = precomputed?.talents ?? actorItems;
  const frameState = precomputed?.frameState ?? resolveActorFrameState(actor);
  let cogInt = 0;
  let cogHalves = 0;
  let rawSlavo = 0;
  let energyTotal = 0;
  const items = [];

  for (const it of techList) {
    if (it?.type !== "techPower") continue;
    const s = it.system || {};
    const meta = techMeta(s);

    if (s.sustained) {
      let cog = meta.sustainCog;
      if (meta.sustainFormula) {
        const xVal = Number(s.activatedX) || Number(s.rating) || 1;
        cog += evalSimpleXCost(meta.sustainFormula, xVal, 0);
      }
      const half = Boolean(meta.sustainHalf);
      const energy = meta.sustainEnergy;
      const conditional = Boolean(meta.sustainConditional);

      cogInt += cog;
      if (half) cogHalves += 1;
      energyTotal += energy;

      items.push({
        id: it.id ?? it._id ?? "",
        name: String(it.name || ""),
        kind: "process",
        cog,
        half,
        energy,
        conditional
      });
    } else if (s.compiled) {
      // Фрейм Технопровидца (стр. 273): +1 к рейтингу всех Славословий, кроме Кибертеургии (снимается Максимусом).
      const slavoPen = (frameState.slavoslovieRatingMod > 0 && !isCybertheurgyTech(s))
        ? frameState.slavoslovieRatingMod
        : 0;
      const effSlavoX = (meta.slavoX || 1) + slavoPen;
      const slCost = Math.ceil(effSlavoX / 2);
      rawSlavo += slCost;
      items.push({
        id: it.id ?? it._id ?? "",
        name: String(it.name || ""),
        kind: "slavoslovie",
        cog: slCost,
        half: false,
        energy: 0,
        conditional: false
      });
    }
  }

  const cogHalfTotal = Math.ceil(cogHalves / 2);
  const pietyStacks = countTalentStacks(talentList, NOOSPHERIC_PIETY_RE, 3);
  const revelationStacks = countTalentStacks(talentList, DIGITAL_REVELATION_RE, 3);

  const cogSlavo = Math.max(0, rawSlavo - pietyStacks);
  const processCog = Math.max(0, cogInt + cogHalfTotal + cogSlavo - revelationStacks);

  // Генерация Ноосферы в Когнитивных Пустошах / Ксеноосфере (стр. 368; не снижается Digital Revelation).
  const noosUpkeep = precomputed?.noosUpkeep ?? computeNoosphereUpkeep(actor);
  const noosphereCog = noosUpkeep.total;
  if (noosphereCog > 0) {
    items.push({
      id: "noosphere-env",
      name: noosUpkeep.label,
      kind: "noosphere",
      cog: noosphereCog,
      half: false,
      energy: 0,
      conditional: false
    });
  }
  const cogTotal = processCog + noosphereCog;

  return {
    cogInt,
    cogHalves,
    cogHalfTotal,
    cogSlavo,
    noosphereCog,
    cogTotal,
    energyTotal,
    items
  };
}

/**
 * Вычислить значение навыка актора (обычного или группового) для теста Техночуда.
 */
function resolveSkillInfo(actor, skillKey) {
  const key = String(skillKey || "techUse").trim() || "techUse";
  const aSys = actor?.system || {};
  const singleDef = SKILLS_DEF[key];
  const groupDef = GROUP_SKILLS_DEF[key];
  const def = singleDef || groupDef;
  const skillChar = def?.char || "int";
  const skillLabel = def?.label || key;
  const skillAbbr = SKILL_ABBR[key] || CHARACTERISTICS[skillChar]?.abbr || skillLabel.slice(0, 4);

  if (singleDef) {
    const sk = aSys.skills?.[key];
    if (sk && sk.total !== undefined && sk.total !== null && Number.isFinite(Number(sk.total))) {
      return { skillKey: key, skillChar, skillLabel, skillAbbr, skillTotal: Number(sk.total) };
    }
    const rankBon = SKILL_RANKS[sk?.rank ?? "untrained"]?.bonus ?? -20;
    const baseVal = Number(aSys.characteristics?.[skillChar]?.total) || 0;
    return { skillKey: key, skillChar, skillLabel, skillAbbr, skillTotal: baseVal + rankBon + (Number(sk?.misc) || 0) };
  }

  if (groupDef) {
    const arr = aSys.groupSkills?.[key];
    const baseVal = Number(aSys.characteristics?.[skillChar]?.total) || 0;
    if (Array.isArray(arr) && arr.length) {
      let best = -999;
      for (const entry of arr) {
        if (entry?.total !== undefined && entry.total !== null && Number.isFinite(Number(entry.total))) {
          best = Math.max(best, Number(entry.total));
        } else {
          const rankBon = SKILL_RANKS[entry?.rank ?? "untrained"]?.bonus ?? -20;
          best = Math.max(best, baseVal + rankBon + (Number(entry?.misc) || 0));
        }
      }
      if (best > -999) {
        return { skillKey: key, skillChar, skillLabel, skillAbbr, skillTotal: best };
      }
    }
    return { skillKey: key, skillChar, skillLabel, skillAbbr, skillTotal: baseVal - 20 };
  }

  // Фоллбэк: если передан ключ характеристики напрямую
  if (CHARACTERISTICS[key]) {
    const val = Number(aSys.characteristics?.[key]?.total) || 0;
    return {
      skillKey: key,
      skillChar: key,
      skillLabel: CHARACTERISTICS[key].label,
      skillAbbr: CHARACTERISTICS[key].abbr,
      skillTotal: val
    };
  }

  return { skillKey: key, skillChar: "int", skillLabel, skillAbbr, skillTotal: 0 };
}

/** Базовый расчёт штрафа Усталости для L1-превью (переопределяется через opts.fatiguePen / opts.getFatiguePenalty). */
function resolveDefaultFatiguePenalty(actor, charKey) {
  if (!actor?.system) return 0;
  return evaluateFatiguePenalty(actor, charKey).penalty;
}

/** Проверяет, является ли Техночудо негативно воздействующим (для таланта Digital Hatred). */
export function isHostileTechMiracle(itemSys) {
  const s = itemSys || {};
  if (s.miracleType === "passive" || s.miracleType === "doctrine") return false;
  const ef = s.effects || {};
  const tMode = String(s.targetMode || "").toLowerCase();
  const tScope = String(ef.targetScope || "").toLowerCase();
  if (tMode === "enemy" || tScope === "enemies") return true;
  if (String(s.damage || "").trim() || String(s.charDamageFormula || "").trim()) return true;
  if (Array.isArray(ef.inflictConditions) && ef.inflictConditions.length > 0) return true;
  if (ef.fatigueTarget || ef.corTarget || ef.insanityTarget) return true;
  if (Number(ef.fearRating) > 0 || String(ef.fearFormula || "").trim()) return true;
  if ((s.opposed?.char || s.opposed?.skill) && tMode !== "self" && tMode !== "ally" && tScope !== "self" && tScope !== "allies") return true;
  return false;
}

/**
 * Превью активации Техночуда: навык, порог теста, проверка Железа, стоимость
 * Когниции/Энергии с учётом переменной X, Digital Hatred, порог Компенсатора и Славословия.
 */
export function resolveTechCastPreview(actor, itemSys, opts = {}) {
  const s = itemSys || {};
  const aSys = actor?.system || {};
  const meta = techMeta(s);

  const requiresTest = s.requiresTest !== undefined
    ? Boolean(s.requiresTest)
    : (s.miracleType !== "passive" && s.miracleType !== "doctrine");

  const { skillKey, skillChar, skillLabel, skillAbbr, skillTotal } = resolveSkillInfo(actor, s.testSkill || "techUse");
  const testMod = Number(s.testMod) || 0;
  const fatiguePen = opts.fatiguePen !== undefined
    ? (Number(opts.fatiguePen) || 0)
    : (typeof opts.getFatiguePenalty === "function"
      ? (Number(opts.getFatiguePenalty(skillChar)) || 0)
      : resolveDefaultFatiguePenalty(actor, skillChar));

  const ironEval = evaluateTechIron(actor, meta.iron);
  const ironModForRoll = ironEval.ok ? ironEval.ironMod : 0;
  const venerationBonus = getBionicsOfVeneration(actor) ? 10 : 0;
  const extraMod = Number(opts.extraMod) || 0;
  const threshold = skillTotal + testMod + fatiguePen + ironModForRoll + venerationBonus + extraMod;

  const isLuminen = /luminen|люминен/i.test(`${s.discipline || ""} ${s.school || ""} ${s.subtype || ""} ${s.name || ""}`);
  const corposantActive = isLuminen && hasCorposantStave(actor);
  const corposantBoost = corposantActive
    ? { active: true, luminenShockMeters: corposantLuminenShockRange(actor), halfIbUpgraded: true }
    : { active: false, luminenShockMeters: 0, halfIbUpgraded: false };

  const rawX = opts.x !== undefined
    ? Number(opts.x)
    : (Number(s.activatedX) || Number(s.xMin) || Number(s.rating) || 1);
  const xVal = Number.isFinite(rawX) ? rawX : 1;

  const frameState = resolveActorFrameState(actor);
  const baseCogCost = s.cognitionCostFormula
    ? evalSimpleXCost(s.cognitionCostFormula, xVal, s.cognitionCost)
    : Math.max(0, Number(s.cognitionCost) || 0);
  // Фрейм Технопровидца (стр. 273): +1⚙ к цене активации (не Процессов) Ноотеургии и Аниматеургии;
  // +1 к рейтингу Славословий кроме Кибертеургии (снимается Максимусом).
  const engineseerCogPen = (frameState.nooAnimaCogCostMod > 0
    && !meta.isSlavo
    && s.miracleType !== "passive"
    && s.miracleType !== "doctrine"
    && isNooOrAnimaTech(s))
    ? frameState.nooAnimaCogCostMod
    : 0;
  // Талант Digital Hatred / Цифровая Ненависть: −1⚙ к цене активации (не Процессов) негативных Техночудес по Ненавистным целям (мин. 0).
  const hasDigitalHatred = actorHasDigitalHatred(actor);
  const digitalHatredEligible = hasDigitalHatred && isHostileTechMiracle(s);
  const digitalHatredActive = digitalHatredEligible && Boolean(opts.digitalHatred ?? opts.hatedTarget);
  const rawCogCost = baseCogCost + engineseerCogPen;
  const digitalHatredDiscount = digitalHatredActive ? Math.min(1, rawCogCost) : 0;
  const cogCost = Math.max(0, rawCogCost - digitalHatredDiscount);
  const effSlavoX = meta.isSlavo
    ? ((meta.slavoX || 1) + (frameState.slavoslovieRatingMod > 0 && !isCybertheurgyTech(s) ? frameState.slavoslovieRatingMod : 0))
    : meta.slavoX;
  const enCost = s.energyCostFormula
    ? evalSimpleXCost(s.energyCostFormula, xVal, s.energyCost)
    : Math.max(0, Number(s.energyCost) || 0);

  const hasCompensator = meta.hasCompensator;
  const compX = meta.compX;
  let compThreshold = null;
  if (hasCompensator) {
    const tTot = Number(aSys.characteristics?.t?.total) || 0;
    const compBonus = Number(aSys.techCompBonus) || 0;
    const haemPen = aSys.conditions?.haemorrhaging
      ? (bloodPenalty(aSys))
      : 0;
    compThreshold = tTot - 10 * (compX ?? 0) + compBonus + haemPen;
  }

  return {
    requiresTest,
    skillKey,
    skillLabel,
    skillAbbr,
    skillTotal,
    testMod,
    fatiguePen,
    ironEval,
    venerationBonus,
    corposantBoost,
    extraMod,
    threshold,
    cogCost,
    enCost,
    xVal,
    hasCompensator,
    compX,
    compThreshold,
    isSlavo: meta.isSlavo,
    slavoX: effSlavoX,
    engineseerCogPen,
    digitalHatredEligible,
    digitalHatredActive,
    digitalHatredDiscount,
    meta
  };
}

/**
 * Компактные бейджи всех автоматизируемых механик Техночуда для Листа предмета и Актёра.
 * @param {object} sys system-данные предмета techPower
 * @returns {Array<{kind:"dmg"|"def"|"heal"|"buff"|"ctrl"|"mod"|"tech", text:string, tip:string}>}
 */
export function summarizeTechPowerBadges(sys) {
  const s = sys || {};
  const ef = s.effects || {};
  const meta = techMeta(s);
  const out = [];
  const push = (kind, text, tip = text) => {
    if (text) out.push({ kind, text, tip });
  };

  // 1. Основной боевой урон + Pen
  if (s.damage) {
    const dt = DMG_SHORT[s.damageType] || "E";
    const sub = s.damageSubtype ? `(${s.damageSubtype})` : "";
    const pen = String(s.penFormula || "").trim() || (Number(s.penetration) > 0 ? String(s.penetration) : "");
    const penPart = pen ? ` · Pen ${pen}` : "";
    push("dmg", `⚔ ${s.damage} ${dt}${sub}${penPart}`, `Урон ${s.damage} ${DAMAGE_TYPES[s.damageType] || ""}${sub}${pen ? `, пробитие ${pen}` : ""}`);
  }

  // 2. Урон в характеристику
  if (s.charDamageStat && s.charDamageFormula) {
    const ca = charAbbr(s.charDamageStat);
    push("dmg", `💀 −${s.charDamageFormula} ${ca}`, `Урон в характеристику ${ca}: ${s.charDamageFormula}`);
  }

  // 3. Встречный тест цели (навык или характеристика)
  if (s.opposed?.skill || s.opposed?.char) {
    const targetLbl = s.opposed.skill
      ? (SKILLS_DEF[s.opposed.skill]?.label || GROUP_SKILLS_DEF[s.opposed.skill]?.label || s.opposed.skill)
      : charAbbr(s.opposed.char);
    const shortLbl = s.opposed.skill ? charAbbr(s.opposed.skill) : charAbbr(s.opposed.char);
    const om = Number(s.opposed.mod) || 0;
    const omStr = om ? signedNum(om) : "+0";
    const safe = s.opposed.safe ? " vss" : "";
    push("ctrl", `⚖ vs ${shortLbl}${omStr}${safe}`, `Встречный тест цели: ${targetLbl}${omStr}${s.opposed.safe ? " (безопасный vss)" : ""}`);
  }

  // 4. Усиление оружия
  const wb = ef.weaponBuff;
  if (wb?.enabled) {
    const parts = [];
    const dmgB = signedValOrFormula(wb.damageMod, wb.damageFormula);
    if (dmgB) parts.push(`${dmgB} Ур`);
    const penB = signedValOrFormula(wb.penMod, wb.penFormula);
    if (penB) parts.push(`${penB} Пб`);
    if (Number(wb.rangeMod)) parts.push(`${signedNum(wb.rangeMod)}м`);
    const props = (wb.addProps || []).map(p => WEAPON_PROPERTIES[p.key]?.en || WEAPON_PROPERTIES[p.key]?.label || p.key);
    if (props.length) parts.push(props.slice(0, 2).join(", ") + (props.length > 2 ? ` +${props.length - 2}` : ""));
    const body = parts.length ? parts.join(" · ") : "активно";
    push("buff", `🗡 Оружие ${body}`, `Усиление оружия: ${body}`);
  }

  // 5. Защита: Броня / Технощит / Аблативные раны
  const armFlat = (Number(ef.armourAll) || 0) + (Number(ef.apAll) || 0) + (Number(ef.naturalArmour) || 0);
  const arm = String(ef.armourFormula || "").trim() || (armFlat ? String(armFlat) : "");
  if (arm) {
    const armStr = /^[+−-]/.test(arm) ? arm : `+${arm}`;
    push("def", `🛡 ${armStr} ОБ`, `Бонус брони на все зоны: ${armStr} AP`);
  }
  if (ef.forceFieldFormula) {
    const isWarp = ef.shieldNature === "warp";
    const label = isWarp ? "Поле" : "Технощит";
    push("def", `✨ ${label} 1-(${ef.forceFieldFormula})`, `${isWarp ? "Варп-поле" : "Технологический щит"} с рейтингом 1–(${ef.forceFieldFormula})`);
  }
  if (ef.ablativeFormula) {
    push("def", `🛡 Аблат. ${ef.ablativeFormula}`, `Аблативные раны / покрытие: ${ef.ablativeFormula}`);
  }

  // 6. Исцеление / Очищение / Регенерация ресурсов Механикум
  if (ef.healFormula) {
    push("heal", `💚 Ремонт ${ef.healFormula}`, `Восстановление Ран / Структуры: ${ef.healFormula}`);
  }
  if (ef.clearFatigue) {
    const cf = ef.clearFatigue === "all" ? "всю" : String(ef.clearFatigue);
    push("heal", `🌿 −Уст. ${cf}`, `Снимает Усталость: ${cf}`);
  }
  if (Array.isArray(ef.clearConditions) && ef.clearConditions.length) {
    const names = ef.clearConditions.map(k => PSY_CONDITIONS_MAP[k] || k);
    const short = names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
    push("heal", `🩹 Снять: ${short}`, `Снимает состояния: ${names.join(", ")}`);
  }
  if (ef.cognitionGain) {
    const cg = ef.cognitionGain === "all" ? "всю" : `+${ef.cognitionGain}`;
    push("tech", `⚙ ${cg} Когн.`, `Восстановление Когниции: ${cg}`);
  }
  if (ef.energyGain) {
    const eg = ef.energyGain === "all" ? "всю" : `+${ef.energyGain}`;
    push("tech", `⚡ ${eg} Энерг.`, `Восстановление Энергии: ${eg}`);
  }

  // 7. Характеристики (Unnatural и +/-)
  const unList = [];
  if (ef.charBonusStat && Number(ef.charBonusValue)) {
    unList.push(`${charAbbr(ef.charBonusStat)} ${signedNum(ef.charBonusValue)}`);
  }
  for (const cb of (ef.charBonuses || [])) {
    const v = signedValOrFormula(cb.value, cb.formula);
    if (cb.stat && v) unList.push(`${charAbbr(cb.stat)} ${v}`);
  }
  if (unList.length) {
    push("buff", `💪 Unnat. ${unList.join(", ")}`, `Сверхъестественные характеристики: ${unList.join(", ")}`);
  }

  const valList = [];
  for (const cv of (ef.charValueBonuses || [])) {
    const v = signedValOrFormula(cv.value, cv.formula);
    if (cv.stat && v) valList.push(`${v} ${charAbbr(cv.stat)}`);
  }
  if (valList.length) {
    push("buff", `▲ ${valList.join(", ")}`, `Модификаторы характеристик: ${valList.join(", ")}`);
  }

  // 8. Полёт / Скорость / Инициатива / Раны / Реакции / Размер
  if (ef.flyerFormula) {
    push("buff", `🪽 Полёт (${ef.flyerFormula})`, `Полёт / Парение: ${ef.flyerFormula}`);
  }
  const spd = signedValOrFormula(ef.speedMod, ef.speedFormula);
  if (spd) push("buff", `🏃 SPD ${spd}`, `Модификатор скорости (SPD): ${spd}`);
  const ini = signedValOrFormula(ef.initMod, ef.initFormula);
  if (ini) push("buff", `⚡ Иниц. ${ini}`, `Модификатор инициативы: ${ini}`);
  const wnd = signedValOrFormula(ef.woundsBonus, ef.woundsFormula);
  if (wnd) push("buff", `❤ Раны ${wnd}`, `Бонус к максимуму Ран: ${wnd}`);
  if (Number(ef.extraReactions)) {
    push("buff", `↺ ${signedNum(ef.extraReactions)} Реакц.`, `Дополнительные реакции за раунд: ${signedNum(ef.extraReactions)}`);
  }
  if (Number(ef.sizeMod)) {
    push("buff", `📏 Размер ${signedNum(ef.sizeMod)}`, `Модификатор Размера: ${signedNum(ef.sizeMod)}`);
  }

  // 9. Состояния, Страх и Усталость цели
  for (const ic of (ef.inflictConditions || [])) {
    if (!ic?.key) continue;
    const lbl = PSY_CONDITIONS_MAP[ic.key] || ic.key;
    const parts = [];
    if (ic.resistChar) {
      const rm = Number(ic.resistMod) || 0;
      parts.push(`${charAbbr(ic.resistChar)}${rm >= 0 ? `+${rm}` : `−${Math.abs(rm)}`}`);
    }
    if (ic.rounds) parts.push(`${ic.rounds}р`);
    else if (ic.level) parts.push(`ур.${ic.level}`);
    const suf = parts.length ? ` (${parts.join(", ")})` : "";
    push("ctrl", `⚡ ${lbl}${suf}`, `Накладывает «${lbl}»${suf}${ic.note ? ` — ${ic.note}` : ""}`);
  }

  const fear = String(ef.fearFormula || "").trim() || (Number(ef.fearRating) > 0 ? String(ef.fearRating) : "");
  if (fear) {
    push("ctrl", `👁 Страх ${fear}${ef.fearAura ? " (аура)" : ""}`, `Рейтинг Страха: ${fear}${ef.fearAura ? " (проверка окружению)" : ""}`);
  }
  if (ef.fatigueTarget) push("ctrl", `😓 +${ef.fatigueTarget} Уст.`, `Усталость цели: +${ef.fatigueTarget}`);

  // 10. Модификаторы тестов и Перебросы
  for (const tm of (ef.testMods || [])) {
    if (!tm?.scope) continue;
    const scopeLbl = tm.label || PSY_TEST_MOD_SCOPES[tm.scope] || tm.scope;
    const modStr = signedValOrFormula(tm.mod, tm.formula);
    const advStr = tm.adv ? "Преим." : (tm.dis ? "Помеха" : "");
    const tail = [modStr, advStr].filter(Boolean).join(" ");
    if (tail) push("mod", `🎯 ${scopeLbl} ${tail}`, `Модификатор тестов (${PSY_TEST_MOD_SCOPES[tm.scope] || tm.scope}): ${tail}`);
  }
  if (ef.rerollRule && PSY_REROLL_RULES[ef.rerollRule]) {
    push("mod", `🎲 ${PSY_REROLL_RULES[ef.rerollRule]}`, `Правило переброса: ${PSY_REROLL_RULES[ef.rerollRule]}`);
  }

  // 11. Завеса / Феномены / Порча / Безумие
  if (Number(ef.veilDelta)) {
    const vd = Number(ef.veilDelta);
    push("tech", `🌀 Завеса ${vd > 0 ? `+${vd}` : `−${Math.abs(vd)}`}`, `Сдвиг Завесы: ${vd > 0 ? `+${vd}` : `−${Math.abs(vd)}`}`);
  }
  if (Number(ef.phenomenaMod)) {
    push("tech", `🌀 Феном. ${signedNum(ef.phenomenaMod)}`, `Модификатор бросков Феноменов: ${signedNum(ef.phenomenaMod)}`);
  }
  if (ef.corTarget) push("ctrl", `☣ +${ef.corTarget} Cor`, `Порча цели: +${ef.corTarget}`);
  if (ef.corGain) push("tech", `☣ +${ef.corGain} Cor (себе)`, `Порча жрецу: +${ef.corGain}`);
  if (ef.insanityTarget) push("ctrl", `🧠 +${ef.insanityTarget} Ins`, `Безумие цели: +${ef.insanityTarget}`);
  if (ef.fatigueSelf) push("tech", `😓 +${ef.fatigueSelf} Уст. (себе)`, `Усталость жрецу: +${ef.fatigueSelf}`);

  // 12. Техно-специфичные бейджи: Процесс, Компенсатор, Славословие, Переменная X, Железо
  if (meta.canProcess) {
    push("tech", `⟳ Процесс: ${meta.sustainText}`, `Поддерживаемый Процесс: ${meta.sustainText}`);
  }
  if (meta.hasCompensator) {
    const cx = meta.compX ?? 0;
    push("tech", `⚡ Компенсатор (${cx})`, `${TECH_MIRACLE_TYPES.compensator?.label || "Компенсатор"}: тест T−${cx * 10} снижает цену ⚡`);
  }
  if (meta.isSlavo) {
    const sx = meta.slavoX || 1;
    push("tech", `📜 Славословие (${sx})`, `Компиляция ${sx * 5} мин; ожидание ${Math.ceil(sx / 2)} ⚙`);
  }
  if (meta.hasVariableX) {
    push("tech", `✕ ${s.xLabel || "X"}`, `Переменный параметр активации: ${s.xLabel || "X"}`);
  }
  if (meta.iron) {
    const shortIron = meta.iron.length > 64 ? `${meta.iron.slice(0, 62)}…` : meta.iron;
    push("tech", `◈ ${shortIron}`, `Требуемое Железо: ${meta.iron}`);
  }

  return out;
}
