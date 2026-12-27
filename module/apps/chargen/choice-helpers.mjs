// module/apps/chargen/choice-helpers.mjs
// Чистые помощники выбора характеристик, расчёт пакета Аэльдари, проверки блокировок и сводок этапов.

import { RACES, SUBRACES } from "../../constants/races.mjs";
import { AZURIANE_PATHS } from "../../constants/aeldari-paths.mjs";
import { imperialFaithByKey, loyalVirtueByKey } from "../../constants/imperial-faith.mjs";
import { originByKey } from "../../loyalists/throne.mjs";
import { SPLICE_ADAPTATION_BY_KEY, SPLICE_UNNATURAL_STATS, computeSpliceSummary } from "../../constants/splice-adaptations.mjs";
import {
  isAeldariBranch, effectiveAeldariBranch, computeAeldariOriginBundle, resolveChoicePicks
} from "../../constants/aeldari-chargen.mjs";
import { isNecronRace } from "../../constants/necrons/chargen.mjs";
import { DRUKHARI_KABALS, DRUKHARI_WYCH_CULTS, DRUKHARI_COVENS } from "../../constants/drukhari-factions.mjs";
import { HARLEQUIN_ROLE_MASKS } from "../../constants/harlequin-masques.mjs";
import { CH, APT_MAX, STEPS, ALIGNS, isAeldari, walksPaths, pathStepsUsed } from "./constants.mjs";

export const FLAT_SKILL_EN = {
  acrobatics: "Acrobatics", athletics: "Athletics", awareness: "Awareness", charm: "Charm",
  command: "Command", commerce: "Commerce", deceive: "Deceive", dodge: "Dodge",
  inquiry: "Inquiry", interrogate: "Interrogate", intimidate: "Intimidate", logic: "Logic",
  medicae: "Medicae", parry: "Parry", psyniscience: "Psyniscience", scrutiny: "Scrutiny",
  security: "Security", sleightOfHand: "Sleight of Hand", stealth: "Stealth",
  survival: "Survival", techUse: "Tech-Use"
};

export const GROUP_SKILL_EN = {
  commonLore: "Common Lore", forbiddenLore: "Forbidden Lore", scholasticLore: "Scholastic Lore",
  linguistics: "Linguistics", navigation: "Navigation", operate: "Operate", trade: "Trade"
};

export function parseBonusSkillSlot(raw) {
  const s = String(raw || "").trim();
  if (!s) return { base: "", isGroup: false, spec: "" };
  const m = s.match(/^([^(]+?)\s*\((.*)\)\s*$/);
  if (m) {
    const base = m[1].trim();
    return { base, isGroup: Object.values(GROUP_SKILL_EN).includes(base), spec: m[2].trim() };
  }
  return { base: s, isGroup: Object.values(GROUP_SKILL_EN).includes(s), spec: "" };
}

const AELDARI_WT_PRIORITY = [
  /сюрикен|shuriken/i, /осколоч|splinter/i, /т[её]мносвет|т[её]мн.*свет|darklight/i,
  /моносет|monofilament/i, /фузион|fusion/i, /иголь|needle/i,
  /призмен|prism/i, /психокост|wraithbone/i, /вибро|vibro/i, /примитив|primary|primitive/i
];

export function sortWeaponTrainingOpts(opts, raceKey) {
  if (!Array.isArray(opts) || (!isAeldari(raceKey) && raceKey !== "sslyth")) return opts;
  const rank = s => {
    const idx = AELDARI_WT_PRIORITY.findIndex(re => re.test(String(s || "")));
    return idx >= 0 ? idx : AELDARI_WT_PRIORITY.length;
  };
  return opts
    .map((val, idx) => ({ val, idx, prio: rank(val) }))
    .sort((a, b) => a.prio - b.prio || a.idx - b.idx)
    .map(x => x.val);
}

export const ALL_DRUKHARI_FACTIONS = [...DRUKHARI_KABALS, ...DRUKHARI_WYCH_CULTS, ...DRUKHARI_COVENS];

export const EMPTY_HW_FX = Object.freeze({
  entry: null,
  chars: {},
  wounds: 0,
  infBonus: 0,
  cor: 0,
  corRoll: "",
  skills: [],
  talents: [],
  traits: [],
  friendlyLores: [],
  psyniscienceLock: false,
  unresolved: [],
  summaryText: ""
});

export const EMPTY_HOMEWORLD_STATE = () => ({
  key: "",
  autoApply: true,
  search: "",
  statPick: "",
  optionId: "",
  skillPick: "",
  talentPick: "",
  customSpec: "",
  friendlyLores: [],
  corRollVal: 0
});

export function cleanPickMap(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (Array.isArray(v)) out[k] = v.map(x => String(x || ""));
    else if (typeof v === "string") out[k] = v;
  }
  return out;
}

export function firstMissingChoice(specs = [], picksMap = {}, solarBrother = "") {
  if (!Array.isArray(specs) || !specs.length) return null;
  for (const spec of specs) {
    if (spec.kind === "preset") {
      const raw = picksMap?.[spec.id] ?? solarBrother ?? "";
      const val = Array.isArray(raw) ? (raw[0] || "") : String(raw || "");
      const ok = (spec.options || []).some(o => o.id === val);
      if (!ok) return spec;
    }
  }
  const resolved = resolveChoicePicks(specs, picksMap);
  for (const spec of specs) {
    if (spec.kind === "preset") continue;
    const count = spec.count || 1;
    const got = resolved.picks[spec.id]?.length || 0;
    if (got < count) return spec;
  }
  return null;
}

export function autoFillChoiceSpecs(specs = [], targetMap = {}, rnd) {
  const chosenById = new Map();
  for (const spec of specs) {
    if (!spec || spec.kind === "preset") continue;
    const forbidden = spec.distinctFrom ? (chosenById.get(spec.distinctFrom) || new Set()) : new Set();
    const pool = (spec.pool || []).filter(st => !forbidden.has(st));
    const picks = [];
    const avail = [...pool];
    const count = spec.count || 1;
    for (let i = 0; i < count && avail.length; i++) {
      const pick = rnd(avail);
      picks.push(pick);
      const at = avail.indexOf(pick);
      if (at >= 0) avail.splice(at, 1);
    }
    targetMap[spec.id] = picks;
    chosenById.set(spec.id, new Set(picks));
  }
}

export function mergeSignedMods(a = {}, b = {}) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b || {})) {
    if (!v) continue;
    out[k] = (out[k] || 0) + v;
    if (!out[k]) delete out[k];
  }
  return out;
}

/** Единый расчёт происхождений, выборов характеристик и бонусов Аэльдари для мастера. */
export function computeAeldariBundleForState(S, { arch, sub } = {}) {
  const bundle = computeAeldariOriginBundle(S, { arch, sub });
  if (isAeldariBranch(S.raceKey) && S.aelBand && !bundle.bandObj) {
    const bandOnly = computeAeldariOriginBundle({
      ...S,
      raceKey: "azuriane",
      ynnariPast: "",
      aelWorld: "",
      aelBand: S.aelBand
    }, {});
    if (bandOnly.bandObj) {
      return {
        ...bundle,
        bandObj: bandOnly.bandObj,
        fixedMods: mergeSignedMods(bundle.fixedMods, bandOnly.fixedMods),
        choiceSpecs: [...bundle.choiceSpecs, ...bandOnly.choiceSpecs],
        resolvedMods: mergeSignedMods(bundle.resolvedMods, bandOnly.resolvedMods),
        corExprs: [...bundle.corExprs, ...bandOnly.corExprs],
        fateMod: (bundle.fateMod || 0) + (bandOnly.fateMod || 0),
        gpBonus: (bundle.gpBonus || 0) + (bandOnly.gpBonus || 0),
        scopedGpPools: [...(bundle.scopedGpPools || []), ...(bandOnly.scopedGpPools || [])],
        infBonus: (bundle.infBonus || 0) + (bandOnly.infBonus || 0),
        woundsMod: (bundle.woundsMod || 0) + (bandOnly.woundsMod || 0),
        prBonus: (bundle.prBonus || 0) + (bandOnly.prBonus || 0),
        bonusXp: (bundle.bonusXp || 0) + (bandOnly.bonusXp || 0),
        waiveTruebornXp: Boolean(bundle.waiveTruebornXp || bandOnly.waiveTruebornXp),
        grantSkills: [...(bundle.grantSkills || []), ...(bandOnly.grantSkills || [])],
        grantTalents: [...(bundle.grantTalents || []), ...(bandOnly.grantTalents || [])],
        extraOriginGear: [...(bundle.extraOriginGear || []), ...(bandOnly.extraOriginGear || [])],
        removesTraits: [...(bundle.removesTraits || []), ...(bandOnly.removesTraits || [])],
        upgradeStartGearQuality: bundle.upgradeStartGearQuality || bandOnly.upgradeStartGearQuality || null,
        upgradeStartWeaponsQuality: bundle.upgradeStartWeaponsQuality || bandOnly.upgradeStartWeaponsQuality || null,
        originTraits: [...bundle.originTraits, ...bandOnly.originTraits],
        summaryLines: [...bundle.summaryLines, ...bandOnly.summaryLines]
      };
    }
  }
  return bundle;
}

/** Что не готово на этапе (пустая строка — этап пройден). */
export function computeStepBlocker(app, step) {
  const S = app.S, key = STEPS[step]?.key;
  const bundle = app._aeldariBundle();
  if (key === "origin") {
    if (S.raceKey === "ynnari" && !S.ynnariPast) return "Выберите прошлое Иннари";
    if (S.raceKey === "harlequin" && !S.harlequinPast) return "Выберите прошлое Арлекина";
    if (S.subKey === "navigator" && !app.navigatorHouse) return "Выберите Дом Навигатора";
    if (app.navigatorHouse?.mutationChoices && !app.navigatorHouse.mutationChoices.includes(S.navigatorMutation)) {
      return "Выберите стартовую мутацию Дома";
    }
    if (S.raceKey === "splice") {
      const missing = [];
      if (!S.spliceUnnatural || !SPLICE_UNNATURAL_STATS.includes(S.spliceUnnatural)) missing.push("Сверхъест. Сила/Стойкость/Ловкость/Восприятие (2)");
      if (!S.spliceBase?.sensory || SPLICE_ADAPTATION_BY_KEY[S.spliceBase.sensory]?.group !== "sensory") missing.push("Сенсорную адаптацию");
      if (!S.spliceBase?.defensive || SPLICE_ADAPTATION_BY_KEY[S.spliceBase.defensive]?.group !== "defensive") missing.push("Защитную адаптацию");
      if (!S.spliceBase?.offensive || SPLICE_ADAPTATION_BY_KEY[S.spliceBase.offensive]?.group !== "offensive") missing.push("Атакующую адаптацию");
      if (missing.length) return `Сплайс: выберите ${missing.join(", ")}`;
    }
    if (S.subKey === "eldanar" || bundle.subChoiceSpecs.length) {
      const missSub = firstMissingChoice(bundle.subChoiceSpecs, S.subCharPicks);
      if (missSub) return `${missSub.source || "Субраса"}: выберите ${missSub.label}`;
    }
  }
  if (key === "align") {
    if (isNecronRace(S.raceKey)) {
      const nb = app._necronBundle?.();
      return nb ? [nb.dynasty.name, nb.subrace.id !== "standard" ? nb.subrace.name : "", nb.echo.id !== "none" ? nb.echo.name : ""].filter(Boolean).join(" · ") : "Династия";
    }
    if (!app._noAlign() && !["loyalist", "renegade", "heretic"].includes(S.align)) {
      return "Выберите мировоззрение";
    }
    const pathBudget = app._pathStepBudget();
    if (walksPaths(S) && pathStepsUsed(S.paths) > pathBudget) {
      return `Превышен стартовый бюджет Путей (${pathStepsUsed(S.paths)}/${pathBudget} шагов)`;
    }
    if (isAeldariBranch(S.raceKey)) {
      const eff = effectiveAeldariBranch(S.raceKey, S.ynnariPast);
      if (eff === "harlequin" && !HARLEQUIN_ROLE_MASKS.some(m => m.id === S.harlequinRoleMask)) {
        return "Выберите Маску роли в Труппе (Свет, Сумерки или Ночь)";
      }
      const missOrig = firstMissingChoice(bundle.choiceSpecs, S.aelOriginPicks, S.solarFlareBrother);
      if (missOrig) return `${missOrig.source || "Происхождение"}: выберите ${missOrig.label}`;
    }
    if (app._loyalOriginAllowed() && S.raceKey !== "astartes" && originByKey(S.loyOrigin)?.pickTwo
      && ((S.loyPick || []).filter(Boolean).length < 2 || S.loyPick[0] === S.loyPick[1])) {
      return "Происхождение «Имперский Мир»: выберите две разные характеристики";
    }
    if (app._homeworldAllowed() && S.homeworld?.key === "research") {
      const { maxPicks } = app._homeworldResearchInfo();
      const count = S.homeworld.friendlyLores?.length ?? 0;
      if (count > maxPicks) return `Исследовательская станция: оставьте не более ${maxPicks} дружественных знаний (выбрано ${count}).`;
    }
    const hwHardUn = (app._homeworldFx().unresolved || []).filter(u => u.field !== "customSpec");
    if (hwHardUn.length) {
      return `Родной мир «${app._homeworldFx().entry?.name || ""}»: ${hwHardUn[0].reason}`;
    }
  }
  if (key === "arch") {
    if (app._archList().length && !S.archKey) return "Выберите архетип";
    if (bundle.archChoiceSpecs.length) {
      const missArch = firstMissingChoice(bundle.archChoiceSpecs, S.archCharPicks);
      if (missArch) return `${app.arch?.name || "Архетип"}: выберите ${missArch.label}`;
    }
  }
  if (key === "training" && app._trainingPlan) {
    const wild = [...app._trainingPlan.skillPlan.choices, ...app._trainingPlan.talentPlan.choices].filter(c => c.type === "wild");
    let required = wild.reduce((sum, c) => sum + c.count, 0);
    let chosen = wild.reduce((sum, c) => {
      const source = app._trainingPlan.skillPlan.choices.includes(c) ? S.skillChoices : S.talentChoices;
      const index = source === S.skillChoices ? app._trainingPlan.skillPlan.choices.indexOf(c) : app._trainingPlan.talentPlan.choices.indexOf(c);
      return sum + (source[index] || []).filter(v => String(v).trim()).length;
    }, 0);
    app._trainingPlan.talentPlan.choices.forEach((c, i) => {
      if (c.type !== "or" || !c.wildOptions) return;
      const wMeta = c.wildOptions[S.talentChoices?.[i]];
      if (!wMeta) return;
      required += wMeta.count;
      chosen += (S.talentOrSpecs?.[i] || []).slice(0, wMeta.count).filter(v => String(v).trim()).length;
    });
    if (chosen < required) return `Заполните свободные специализации (${chosen}/${required})`;
    if (app._isAzurianeSkills?.()) {
      for (const raw of (S.racialBonusSkills || []).slice(0, 2)) {
        const parsed = parseBonusSkillSlot(raw);
        if (parsed.base && parsed.isGroup && !parsed.spec) {
          return "Укажите специализацию для дополнительного навыка Азуриан";
        }
      }
    }
    if ((app._psyGrant?.() || 0) > 0 && (app._psySpent?.() || 0) > app._psyGrant()) {
      return `Превышен резерв психосил (${app._psySpent()}/${app._psyGrant()} XP)`;
    }
    if ((app._techGrant?.() || 0) > 0 && (app._techSpent?.() || 0) > app._techGrant()) {
      return `Превышен резерв техночудес (${app._techSpent()}/${app._techGrant()} XP)`;
    }
  }
  if (key === "faith" && app._faithEligible()) {
    const hasTrad = typeof app._hasFaithTradition === "function" ? app._hasFaithTradition() : true;
    if (hasTrad) {
      if (!S.faith) return "Выберите традицию Имперской Веры";
      if (imperialFaithByKey(S.faith)?.patron && !S.patronSaint.trim()) return "Укажите святого покровителя";
      const count = app._prayerCount();
      if (S.prayers.length !== count) return `Выберите известные Молитвы (${S.prayers.length}/${count})`;
    }
    if (app._startingMiracle() && !S.miracle) return "Выберите стартовое Чудо Веры";
  }
  if (key === "aspirations") {
    if ((!isAeldariBranch(S.raceKey) && !isNecronRace(S.raceKey)) || S.aelAspirationsEnabled) {
      const aspUn = app._aspirationFx?.().unresolved || [];
      if (aspUn.length) return `Стремление «${aspUn[0].name}»: ${aspUn[0].reason}`;
    }
    const divUn = app._divinationFx?.().unresolved || [];
    if (divUn.length) return `Предсказание: ${divUn[0].reason}`;
  }
  if (key === "chars") {
    if (S.charMode === "pointbuy") {
      const left = app._pointBuyLeft?.() ?? 0;
      if (left < 0) return `Превышен бюджет Сборки (${app._pointBuySpent?.()}/${app._pointBuyBudget?.()})`;
      if (left > 0) return `Распределите очки Сборки (осталось ${left})`;
    } else if (app._assignedCount() < CH.length) {
      return `Разложите все значения (${app._assignedCount()}/9)`;
    }
    if (S.raceKey === "halfEldar" && S.subKey !== "grayman") {
      const mode = S.halfEldarUnnaturalMode === "one4" ? "one4" : "two2";
      const st0 = S.halfEldarUnnaturalStats?.[0] || "";
      const st1 = S.halfEldarUnnaturalStats?.[1] || "";
      if (mode === "one4" && !CH.includes(st0)) return "Полуэльдар: выберите характеристику для Сверхъест. (+4)";
      if (mode === "two2" && (!CH.includes(st0) || !CH.includes(st1) || st0 === st1)) {
        return "Полуэльдар: выберите 2 разные характеристики для Сверхъест. (+2)";
      }
    }
  }
  if (key === "aptitudes") {
    if ((S.aptitudes?.length || 0) < APT_MAX) return `Выберите склонности (${S.aptitudes?.length || 0}/${APT_MAX})`;
    if (S.subKey === "eldanar") {
      const fc = Array.isArray(S.eldanarFriendlyChars) ? S.eldanarFriendlyChars.filter(Boolean).length : 0;
      const fs = Array.isArray(S.eldanarFriendlySkills) ? S.eldanarFriendlySkills.filter(Boolean).length : 0;
      if (fc < 3) return `Эльданар: выберите 3 дружественные характеристики (${fc}/3)`;
      if (fs < 6) return `Эльданар: выберите 6 дружественных навыков (${fs}/6)`;
    }
  }
  if (key === "gear") {
    if (app._gpSpent() > app._gpBudget()) return `Очки Снаряжения превышены (${app._gpSpent()}/${app._gpBudget()})`;
    const scopedOverspend = app._scopedGpOverspent?.();
    if (scopedOverspend) return scopedOverspend;
    const upgradeOverspend = app._upgradesOverspent?.();
    if (upgradeOverspend) return upgradeOverspend;
  }
  return "";
}

/** Краткая текстовая сводка этапа для шапки и досье. */
export function computeStepSummary(app, step) {
  const S = app.S, r = app.race, key = STEPS[step]?.key;
  if (key === "origin") {
    const spliceSum = S.raceKey === "splice" ? computeSpliceSummary(S.spliceBase, S.spliceExtras) : null;
    const spliceNote = spliceSum ? `Адаптаций: ${spliceSum.baseKeys.length + spliceSum.extraCount} · ЛнЛ ${spliceSum.fastLearnerRating}%` : "";
    return [r?.label, S.subKey && (SUBRACES[S.subKey] || S.subKey), app.navigatorHouse?.name, spliceNote, (S.ynnariPast || S.harlequinPast) && RACES[S.ynnariPast || S.harlequinPast]?.label].filter(Boolean).join(" · ");
  }
  if (key === "align") {
    if (isNecronRace(S.raceKey)) {
      const nb = app._necronBundle?.();
      return nb ? [nb.dynasty.name, nb.subrace.id !== "standard" ? nb.subrace.name : "", nb.echo.id !== "none" ? nb.echo.name : ""].filter(Boolean).join(" · ") : "Династия";
    }
    if (isAeldariBranch(S.raceKey)) {
      const b = app._aeldariBundle();
      const eff = effectiveAeldariBranch(S.raceKey, S.ynnariPast);
      if (eff === "azuriane") {
        return [
          b.worldObj?.label?.replace(/^Мир-Корабль\s+/, ""),
          b.bandObj?.label,
          walksPaths(S) && S.paths.length ? `Пути: ${S.paths.length}` : ""
        ].filter(Boolean).join(" · ") || "Мир и Пути";
      }
      if (eff === "drukhari") {
        return [b.districtObj?.label, b.factionObj?.label, b.bandObj?.label].filter(Boolean).join(" · ") || "Район не выбран";
      }
      if (eff === "harlequin") {
        return [b.roleMaskObj?.name, b.masqueObj?.label, b.bandObj?.label].filter(Boolean).join(" · ") || "Маска не выбрана";
      }
      if (eff === "exodite") {
        return [S.exoditeWorldName?.trim() || b.exoditeWorldObj?.label, b.bandObj?.label].filter(Boolean).join(" · ") || "Девичий Мир";
      }
    }
    const hwName = app._homeworldSelected().entry?.name || "";
    return walksPaths(S) ? (S.paths.map(p => AZURIANE_PATHS[p.key]?.label.replace(/^Путь\s+/, "")).join(", ") || "Пути не выбраны")
      : app._noAlign() ? (hwName ? `Мир: ${hwName}` : "Вне Империума")
      : [ALIGNS.find(a => a.key === S.align)?.name, app._needsVirtue() && loyalVirtueByKey(S.virtue)?.label, hwName && `Мир: ${hwName}`].filter(Boolean).join(" · ");
  }
  if (key === "arch") return app.arch?.name || (app._archList().length ? "" : "Без архетипа");
  if (key === "training" && app._trainingPlan) {
    const { skillPlan, talentPlan } = app._trainingPlan;
    const freeN = app._freeTalentPicksFlat?.().length || 0;
    const bonusSkN = app._isAzurianeSkills?.() ? (S.racialBonusSkills || []).filter(v => String(v || "").trim()).length : 0;
    return `Навыки: ${skillPlan.fixed.length + skillPlan.choices.length + bonusSkN} · таланты: ${talentPlan.fixed.length + talentPlan.choices.length + freeN}`;
  }
  if (key === "faith") {
    if (!app._faithEligible()) return "Без традиции Культа";
    const hasTrad = typeof app._hasFaithTradition === "function" ? app._hasFaithTradition() : true;
    return hasTrad ? (imperialFaithByKey(S.faith)?.name || "Традиция не выбрана") : (S.miracle ? "Чудо Веры выбрано" : "Выберите Чудо Веры");
  }
  if (key === "aspirations") {
    const div = app._divinationSelected?.().entry;
    if (isNecronRace(S.raceKey) && !S.aelAspirationsEnabled) return div ? `Предск.: ${div.name}` : "Пропущено (опционально)";
    if (isAeldariBranch(S.raceKey) && !S.aelAspirationsEnabled) return div ? `Предск.: ${div.name}` : "Пропущено (опционально)";
    if (!app._aspirationsAllowed()) return div ? div.name : "Не выбираются";
    const list = app._aspirationSelectedList?.() || [];
    const parts = [
      list.length ? list.map(x => x.entry.name).join(" · ") : "",
      div ? `Предск.: ${div.name}` : ""
    ].filter(Boolean);
    return parts.join(" | ") || "Необязательно";
  }
  if (key === "chars") {
    if (S.charMode === "pointbuy") {
      const left = app._pointBuyLeft?.() ?? 0;
      return left === 0 ? `Сборка · Σ ${CH.reduce((s, k) => s + app._totals()[k], 0)}` : `Сборка · осталось ${left}`;
    }
    return app._assignedCount() === 9 ? `Σ ${CH.reduce((s, k) => s + app._totals()[k], 0)}` : `${app._assignedCount()}/9`;
  }
  if (key === "aptitudes") return `${S.aptitudes?.length || 0}/${APT_MAX} (+ Общее)`;
  if (key === "gear") {
    const reqIdx = new Set((app._gearPlan?.requests || []).map(r => r.index));
    const exMap = S.gearExchanges || {};
    const keptFixed = (app._gearPlan?.resolved || []).filter((_, i) => !reqIdx.has(i) && !(Number(exMap[i]) > 0)).length;
    const free = (app._gearPlan?.requests || []).reduce((sum, req) => {
      const exN = Number(exMap[req.index]) || 0;
      const effQty = Math.max(0, req.qty - exN);
      return sum + Math.min(effQty, (S.gearRefs[req.index] || []).length);
    }, 0);
    const scopedN = Object.values(S.scopedGp || {}).reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0);
    const upgN = Array.isArray(S.gearUpgrades) ? S.gearUpgrades.length : 0;
    return `${keptFixed + free + S.gp.length + scopedN + upgN} позиций · Очки Снаряжения ${app._gpSpent()}/${app._gpBudget()}`;
  }
  return "";
}
