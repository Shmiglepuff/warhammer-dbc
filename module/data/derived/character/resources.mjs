// module/data/derived/character/resources.mjs
// Stage 6: раны, extraReactions (чистый расчёт от _source без бага
// _itemReactionsApplied), лимиты Порчи/Безумия, Усталость, Сила Мёртвых,
// Очки Веры, Очки Судьбы / Бесчестья / Боли, Когниция и Энергия.

import { isAeldariBranch } from "../../../constants/aeldari-branches.mjs";
import { computeMaxEternityPoints } from "../../../constants/necrons/core.mjs";
import { itemHasMech } from "../../../constants/mech-slugs.mjs";
import { hasElite } from "../../../helpers/elites.mjs";
import { computeTechUpkeepSummary } from "../../../helpers/tech-preview.mjs";
import {
  computeNoosphereUpkeep,
  computeNoosphereUplinkProfile,
  computePotentiaCoilBaseCharges,
  normalizeNoosphereState
} from "../../../helpers/noosphere-hacking.mjs";
import { _getFlag, miningFatigueThreshold } from "./predicates.mjs";

// Кэш исходной базы extraReactions для мок-объектов без _source (в Foundry всегда используется _source).
const _extraReactionsFallback = new WeakMap();

function resolveExtraReactions(actor, system, itemReactionsMod) {
  const srcExtra = actor?._source?.system?.extraReactions;
  let baseExtra;
  if (srcExtra !== undefined) {
    baseExtra = srcExtra;
  } else {
    const prev = _extraReactionsFallback.get(system);
    const cur = system.extraReactions;
    const matchesPrevWrite = prev && (
      prev.isObj
        ? (typeof cur === "object" && cur !== null && cur.base === prev.writtenBase)
        : (cur === prev.written)
    );
    baseExtra = matchesPrevWrite ? prev.base : cur;
  }

  if (typeof baseExtra === "object" && baseExtra !== null) {
    const baseNum = Math.max(0, Number(baseExtra.base) || 0);
    const nextBase = Math.max(0, baseNum + itemReactionsMod);
    system.extraReactions = { ...baseExtra, base: nextBase };
    if (srcExtra === undefined) {
      _extraReactionsFallback.set(system, { isObj: true, base: { ...baseExtra }, writtenBase: nextBase });
    }
  } else {
    const baseNum = Math.max(0, Number(baseExtra) || 0);
    const nextVal = Math.max(0, baseNum + itemReactionsMod);
    if (nextVal > 0 || system.extraReactions !== undefined) {
      system.extraReactions = nextVal;
    }
    if (srcExtra === undefined) {
      _extraReactionsFallback.set(system, { isObj: false, base: baseNum, written: system.extraReactions });
    }
  }
  system.itemReactionsMod = itemReactionsMod;
}

function _evalArmorWoundsFormula(formula, chars) {
  const raw = String(formula || "").trim().replace(/^\+/, "");
  if (!raw) return 0;
  if (/^-?\d+$/.test(raw)) return Number(raw) || 0;
  const statMap = {
    ws: chars?.ws?.bonus ?? 0,
    bs: chars?.bs?.bonus ?? 0,
    s: chars?.s?.bonus ?? 0,
    t: chars?.t?.bonus ?? 0,
    ag: chars?.ag?.bonus ?? 0,
    a: chars?.ag?.bonus ?? 0,
    int: chars?.int?.bonus ?? 0,
    i: chars?.int?.bonus ?? 0,
    per: chars?.per?.bonus ?? 0,
    p: chars?.per?.bonus ?? 0,
    wp: chars?.wp?.bonus ?? 0,
    w: chars?.wp?.bonus ?? 0,
    fel: chars?.fel?.bonus ?? 0,
    f: chars?.fel?.bonus ?? 0,
    inf: chars?.inf?.bonus ?? 0
  };
  const m = raw.match(/^(?:(\d+)\s*[×x*]\s*)?([a-z]+)\.?b(?:\s*([+-])\s*(\d+))?$/i);
  if (!m) return 0;
  const mult = m[1] ? Number(m[1]) : 1;
  const base = statMap[m[2].toLowerCase()];
  if (base === undefined) return 0;
  const delta = m[4] ? (m[3] === "-" ? -Number(m[4]) : Number(m[4])) : 0;
  return mult * base + delta;
}

export function prepareResources(ctx) {
  const {
    actor, system, items, buckets, chars,
    traitWoundsBonus, armorWoundsBonus = 0, armorWoundsFormulas = [],
    hrAstartes, itemReactionsMod,
    pathPassives, hasFortitudeOmen,
    frameState, implantCogRegenBonus = 0,
    implantEnergyMax, implantCompBonus, techFocusInstalled
  } = ctx;

  // ── Раны ─────────────────────────────────────────────────────────────────
  const haemWoundsBonus = system.haemActive?.woundBonus || 0;
  const armorFormulaWounds = armorWoundsFormulas.reduce((sum, f) => sum + _evalArmorWoundsFormula(f, chars), 0);
  const totalArmorWounds = (Number(armorWoundsBonus) || 0) + armorFormulaWounds;
  const woundsBonusTotal = traitWoundsBonus + hrAstartes.wounds + haemWoundsBonus + totalArmorWounds;
  system.traitWoundsBonus = traitWoundsBonus;
  system.armorWoundsBonus = totalArmorWounds;
  system.woundsBonusTotal = woundsBonusTotal;
  if (system.wounds && (woundsBonusTotal !== 0 || actor?._source?.system?.wounds?.max != null)) {
    const baseW = Number(actor?._source?.system?.wounds?.max ?? system.wounds.max) || 0;
    system.wounds.max = Math.max(0, baseW + woundsBonusTotal);
  }

  // ── Дополнительные реакции (чистый derived-расчёт от _source + itemReactionsMod;
  // psyExtraReactions хранится отдельно в system.psyExtraReactions для reaction-tracker) ─
  resolveExtraReactions(actor, system, itemReactionsMod);

  // ── Лимиты Порчи и Безумия ───────────────────────────────────────────────
  if (system.corruption) {
    system.corruption.limit = 100 + (pathPassives.corLimit || 0);
  }
  // Экзодит (Ответвления #3298): порог Безумия 120 (но не Порчи).
  const isExodite = system.race === "exodite"
    || (system.race === "ynnari" && system.ynnariPast === "exodite")
    || buckets.trait.some(i => /^Exodite\s*(\/|$)|^Экзодит\s*$/i.test(String(i.name || "").trim()));
  if (system.insanity) {
    system.insanity.limit = isExodite ? 120 : 100;
  }

  // ── Порог Усталости ──────────────────────────────────────────────────────
  // Порог Усталости = T.b + W.b (с Mental Fortitude: T.b + 2×W.b; со Знамением Стойкости: +T.b).
  // Добывающий мир («Потом и кровью»): штрафы начинаются при накоплении T.b Усталости.
  if (system.fatigue) {
    const hasMentalFort = items.some(i => itemHasMech(i, "mental-fortitude"));
    const tbF = chars.t?.bonus ?? 0;
    const wbF = chars.wp?.bonus ?? 0;
    system.fatigue.max = Math.max(0, tbF + wbF * (hasMentalFort ? 2 : 1) + (hasFortitudeOmen ? tbF : 0));
    system.fatigue.penaltyThreshold = miningFatigueThreshold(actor, tbF);
  }

  // ── Сила Мёртвых (Иннари) ────────────────────────────────────────────────
  if (system.deadMight) {
    system.deadMight.max = Math.max(0, (chars.wp?.bonus ?? 0) * 3);
    if ((system.deadMight.value ?? 0) > system.deadMight.max) {
      system.deadMight.value = system.deadMight.max;
    }
  }

  // ── Очки Судьбы / Очки Веры / Бесчестья / Боли ───────────────────────────
  system.painActive   = false;
  system.fateMaxAuto  = false;
  const isBlessedElite = !isAeldariBranch(system.race) && system.race !== "necron" && system.alignment !== "heretic" && hasElite(actor, /Благословл[её]нный/i);
  system.hasTrueFaith = items.some(i => itemHasMech(i, "true-faith")) || isBlessedElite;
  // Книга Трона Revised (гл. I, VI, Приложение): 3 Очка Веры от True Faith — ОТДЕЛЬНАЯ шкала!
  if (!system.faithPoints || typeof system.faithPoints !== "object") system.faithPoints = { value: 0, max: 0 };
  system.faithPoints.max = system.hasTrueFaith ? 3 : 0;
  system.faithPoints.value = Math.max(0, Math.min(system.faithPoints.max, Number(system.faithPoints.value) || 0));
  system.faithFateBonus = 0;

  if (system.fate && system.race !== "drukhari") {
    let base = actor?._source?.system?.fate?.max ?? system.fate.max ?? 0;
    const corNow = Number(system.corruption?.value) || 0;
    const saintSup = corNow > 0 || !!_getFlag(actor, "warhammer-dbc", "saintSuppressed");
    const burned = Math.max(0, Number(system.fate?.burned) || 0);
    const fateMaxMod = Number(_getFlag(actor, "warhammer-dbc", "fateMaxMod")) || 0;
    let computedMax;
    if (isAeldariBranch(system.race)) {
      const aelBase = Math.max(1, Number(actor?._source?.system?.fate?.base ?? system.fate?.base) || 1);
      const aelTouched = items
        .filter(i => itemHasMech(i, "touched-by-fate")
          || (i.type === "talent" && /Touched by the Fate|Избранный Судьбой/i.test(String(i.name || ""))))
        .reduce((best, i) => Math.max(best, Number(i.system?.rating) || Number(String(i.name).match(/\+?(\d+)/)?.[1]) || 1), 0);
      const echoOfFate = Math.min(6, items
        .filter(i => (i.type === "talent" || i.type === "trait") && /Echo of Fate|Эхо Судьбы/i.test(String(i.name || "")))
        .reduce((sum, i) => sum + Math.max(1, Number(i.system?.rating) || 1), 0));
      const eldanarFate = (system.subrace === "eldanar"
        || buckets.trait.some(i => /Blood of Eldanesh|Кровь Эльданеша/i.test(String(i.name || "")))) ? 1 : 0;
      const altansarFate = system.world === "altansar" ? 1 : 0;
      const gazeOfFate = (/Аэльдарии|Aeldarii/i.test(String(system.archetype || ""))
        || buckets.trait.some(i => /Gaze of Fate|Взор Судьбы|Just Civilian|Просто Гражданский/i.test(String(i.name || "")))) ? 1 : 0;
      const eternalExile = (/^Изгнанник(?=$|[\s(/:—–-])|Eternal Exile/i.test(String(system.archetype || ""))
        || buckets.trait.some(i => /Eternal Exile|Вечное Изгнание/i.test(String(i.name || "")))) ? 1 : 0;
      computedMax = Math.max(0, aelBase + aelTouched + echoOfFate + eldanarFate + altansarFate + gazeOfFate + eternalExile);
    } else if (system.alignment === "loyalist") {
      let touched = items.filter(i => itemHasMech(i, "touched-by-fate") && !(_getFlag(i, "warhammer-dbc", "saintNature") && saintSup))
        .reduce((best, i) => Math.max(best, Number(i.system?.rating) || Number(String(i.name).match(/\+?(\d+)/)?.[1]) || 1), 0);
      if ((Number(system.sainthood) || 0) >= 3 && !saintSup) touched = Math.max(touched, 5);
      const goldBlood = items.some(i => itemHasMech(i, "golden-blood")) ? 1 : 0;
      const saintBlood = (system.subrace === "saintBlood" || items.some(i => itemHasMech(i, "saint-blood"))) ? 1 : 0;
      const blessed = (corNow <= 20 && items.some(i => itemHasMech(i, "blessed"))) ? 1 : 0;
      const indepCap = Math.min(2, goldBlood + saintBlood + blessed);
      computedMax = Math.max(base, (chars.inf?.bonus ?? 0) + touched + indepCap);
      if (corNow >= 40) computedMax = Math.max(1, computedMax - 1);
    } else if (system.race === "necron") {
      // Liber Aeternum (Гл. I, стр. 13): Очки Вечности = Inf.b + плоский бонус (кап +1 на Тире I–II, +2 на Тире III–IV); не сжигаются.
      const infTot = Number(chars.inf?.total ?? chars.inf?.value) || 20;
      computedMax = computeMaxEternityPoints(actor, infTot);
    } else if (system.race === "sslyth") {
      const ssBase = Math.max(0, Number(actor?._source?.system?.fate?.base ?? system.fate?.base) || Number(_getFlag(actor, "warhammer-dbc", "fateRollValue")) || base || 1);
      const blessed = items.some(i => itemHasMech(i, "blessed")) ? 1 : 0;
      computedMax = ssBase + blessed;
    } else {
      const heir = (system.subrace === "inheritor" || system.subrace === "heir") ? 1 : 0;
      const stepchild = (system.race === "beastman" && system.subrace !== "tzaangor") ? 1 : 0;
      const blunted = items.filter(i => itemHasMech(i, "blunted"))
        .reduce((m, i) => Math.max(m, Number(i.system?.rating) || Number(String(i.name).match(/\((\d+)\)/)?.[1]) || 1), 0);
      const calcInfMax = Math.max(1, (chars.inf?.bonus ?? 0) + heir - stepchild - blunted);
      base = Math.max(base, calcInfMax);
      const blessed = items.some(i => itemHasMech(i, "blessed")) ? 1 : 0;
      computedMax = base + blessed;
    }
    let finalMax = computedMax;
    if (fateMaxMod !== 0) {
      const modFloor = (finalMax > 0 && fateMaxMod < 0) ? 1 : 0;
      finalMax = Math.max(modFloor, finalMax + fateMaxMod);
    }
    if (burned > 0 && system.race !== "necron") {
      finalMax = Math.max(0, finalMax - burned);
    }
    system.fate.max = Math.max(0, finalMax);
  }

  if (system.race === "drukhari" && system.fate) {
    const wb = chars.wp?.bonus ?? 0;
    const bottomless = Math.min(3, items
      .filter(i => itemHasMech(i, "bottomless-soul"))
      .reduce((sum, i) => sum + Math.max(1, Number(i.system?.rating) || 1), 0));
    const touchedPain = items
      .filter(i => itemHasMech(i, "touched-by-fate")
        || (i.type === "talent" && /Touched by the Fate|Избранный Судьбой/i.test(String(i.name || ""))))
      .reduce((sum, i) => sum + 2 * (Number(i.system?.rating) || Number(String(i.name).match(/\+?(\d+)/)?.[1]) || 1), 0);
    const psyPain = system.isPsyker ? 2 * (Number(system.psyker?.rating) || 0) : 0;
    const archMult = (/Архонт|Archon|Повелитель Боли|Master of Pain/i.test(String(system.archetype || ""))
      || hasElite(actor, /Архонт|Archon|Повелитель Боли|Master of Pain/i)) ? 2 : 1;
    // Насос Страданий Best #1: +T.b к лимиту Очков Боли.
    const agonyTbAdd = ctx.implantPainLimitTb ? (chars.t?.bonus ?? 0) : 0;
    system.fate.max = Math.max(0, (wb * (1 + bottomless) + touchedPain + psyPain) * archMult + agonyTbAdd);
    if ((system.fate.value ?? 0) > system.fate.max) system.fate.value = system.fate.max;
    system.painActive  = true;
    system.fateMaxAuto = true;
  }

  // ── Ноосфера (подключение, среда, поддержание, профиль аплинка) ────────
  const noosOpts = {
    frameState,
    installedImplants: buckets.installedImplants,
    equippedArmor: buckets.equippedArmor,
    traits: buckets.trait,
    talents: buckets.talent
  };
  const noosState = normalizeNoosphereState(system.noosphere);
  const noosUpkeep = computeNoosphereUpkeep(actor, noosOpts);
  const noosUplink = computeNoosphereUplinkProfile(actor, noosOpts);
  system.noosphere = {
    ...noosState,
    upkeep: noosUpkeep.total,
    upkeepInfo: noosUpkeep,
    uplink: noosUplink
  };

  // ── Когниция (Техножрец) ────────────────────────────────────────────────
  if (system.cognition) {
    const ib = chars.int?.bonus ?? 0;
    const virtMem = Math.min(3, buckets.talent
      .filter(i => itemHasMech(i, "virtual-memory")
        || /Virtual Memory|Виртуальн[а-яё]*\s+Памят/i.test(String(i.name || "")))
      .reduce((sum, i) => sum + Math.max(1, Number(i.system?.rating) || 1), 0));
    // DoomBC Core стр. 105: Virtual Memory (+2⚙/стек) работает ТОЛЬКО при подключении к Ноосфере.
    // Фреймы: Максимус (+5⚙ макс.), Лексмеханик (+1⚙/Ход), Эксплоратор (−1⚙/Ход), Абейянт (+2⚙/Ход, Poor +1⚙).
    const virtBonus = noosState.connected ? virtMem * 2 : 0;
    const autoMax = Math.max(0, ib + virtBonus + (frameState?.cognitionMaxMod || 0));
    const manualMod = Math.trunc(Number(actor?._source?.system?.cognition?.bonusMax ?? system.cognition.bonusMax) || 0);
    system.cognition.autoMax  = autoMax;
    system.cognition.bonusMax = manualMod;
    system.cognition.max      = Math.max(0, autoMax + manualMod);
    system.cognition.regen    = Math.max(0, Math.ceil(ib / 2) + (frameState?.cognitionRegenMod || 0) + implantCogRegenBonus);
    ctx.cognitionPreClamp = system.cognition.value;
    if ((system.cognition.value || 0) > system.cognition.max) {
      system.cognition.value = system.cognition.max;
    }
    ctx.cognitionPostClamp = system.cognition.value;
  }

  // ── Энергия (Катушка Потенции) ─────────────────────────────────────────
  if (system.energy) {
    const hasPowerCache = buckets.talent.some(i => itemHasMech(i, "power-cache")
      || /Power Cache|Силов[а-яё]*\s+Заряд/i.test(String(i.name || "")));
    const powerCacheBonus = hasPowerCache ? Math.ceil((chars.int?.bonus ?? 0) / 2) : 0;
    const coilBase = (Number(system.energy.max) || 0) <= 0 ? computePotentiaCoilBaseCharges(actor, noosOpts) : 0;
    system.energy.bonusMax = coilBase + implantEnergyMax + powerCacheBonus;
    system.energy.maxTotal = Math.max(0, (system.energy.max || 0) + system.energy.bonusMax);
    ctx.energyPreClamp = system.energy.value;
    if ((system.energy.value || 0) > system.energy.maxTotal) {
      system.energy.value = system.energy.maxTotal;
    }
    ctx.energyPostClamp = system.energy.value;
  }
  // ── Сводка поддержания Процессов и Славословий ─────────────────────────
  const necroMasked = Boolean(actor?.flags?.["warhammer-dbc"]?.nlHack?.masked);
  if (system.isTechpriest || buckets.techPower.length > 0 || necroMasked) {
    const upkeep = computeTechUpkeepSummary(actor, {
      frameState,
      techPowers: buckets.techPower,
      talents: buckets.talent,
      noosUpkeep
    });
    if (necroMasked) {
      upkeep.cogTotal = (Number(upkeep.cogTotal) || 0) + 1;
      upkeep.items = Array.isArray(upkeep.items) ? [...upkeep.items] : [];
      upkeep.items.push({
        id: "nl-necro-mask",
        name: "Маскировка сигнала (Некрокузнец)",
        kind: "process",
        cog: 1,
        half: false,
        energy: 0,
        conditional: false
      });
    }
    if (system.cognition) {
      system.cognition.upkeep = upkeep.cogTotal;
      system.cognition.upkeepSummary = upkeep;
    }
    if (system.energy) {
      system.energy.upkeep = upkeep.energyTotal;
    }
  } else {
    if (system.cognition) {
      system.cognition.upkeep = 0;
      system.cognition.upkeepSummary = null;
    }
    if (system.energy) {
      system.energy.upkeep = 0;
    }
  }
  system.techCompBonus = implantCompBonus;
  system.techFocus     = techFocusInstalled;
}
