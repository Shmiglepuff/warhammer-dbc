import { modifier as aet } from "../../../constants/necrons/runtime.mjs";
// module/data/derived/character/context.mjs
// Stage 1: нормализация коллекций, индексация предметов за один проход,
// расовые замки, бонусы Безумия/Порчи, активные препараты, предварительный
// подсчёт стоимости поддержания психосил и чистый расчёт preCharBonuses.

import { elitePassives } from "../../../constants/elite-mechanics.mjs";
import { IMPROVEMENT_BONUS } from "../../../constants/characteristics.mjs";
import { _getFlag, hasAncientMastery } from "./predicates.mjs";

export function buildCharacterContext(actor, system = actor.system) {
  const actorType = actor?.type || "character";
  const items = [...(actor?.items || [])];
  const chars = system.characteristics || (system.characteristics = {});
  system.encumbrance ??= { current: 0, max: 0 };
  system.experience  ??= { total: 0, spentChar: 0, spentSkills: 0, spentTalents: 0, spentPsy: 0, spentElite: 0, spentOther: 0, spent: 0, current: 0 };
  system.movement    ??= { halfMove: 0, move: 0, charge: 0, run: 0 };

  if (system.aptitudes && !Array.isArray(system.aptitudes)) {
    system.aptitudes = Object.values(system.aptitudes);
  }
  if (system.advanceTalents && !Array.isArray(system.advanceTalents)) {
    system.advanceTalents = Object.values(system.advanceTalents);
  }
  if (system.paths && !Array.isArray(system.paths)) {
    system.paths = Object.values(system.paths);
  }

  // Однопроходная индексация предметов по id, типу, хосту armorMod и установленным имплантам.
  const itemsById = new Map();
  const armorModsByHost = new Map();
  const buckets = {
    armor: [],
    equippedArmor: [],
    armorMod: [],
    trait: [],
    talent: [],
    implant: [],
    installedImplants: [],
    psychicPower: [],
    techPower: [],
    navigatorPower: [],
    drug: [],
    disease: [],
    gearAndTool: [],
    mutation: []
  };
  for (const it of items) {
    if (!it) continue;
    if (it.id)  itemsById.set(it.id, it);
    if (it._id) itemsById.set(it._id, it);
    switch (it.type) {
      case "armor":
        buckets.armor.push(it);
        if (it.system?.equipped) buckets.equippedArmor.push(it);
        break;
      case "armorMod": {
        buckets.armorMod.push(it);
        const hostId = it.system?.installedOn;
        if (hostId) {
          let list = armorModsByHost.get(hostId);
          if (!list) { list = []; armorModsByHost.set(hostId, list); }
          list.push(it);
        }
        break;
      }
      case "trait":
        buckets.trait.push(it);
        break;
      case "talent":
        buckets.talent.push(it);
        break;
      case "implant":
      case "cybernetic":
        buckets.implant.push(it);
        if (_getFlag(it, "warhammer-dbc", "installed")) buckets.installedImplants.push(it);
        break;
      case "psychicPower":
        buckets.psychicPower.push(it);
        break;
      case "techPower":
        buckets.techPower.push(it);
        break;
      case "navigatorPower":
        buckets.navigatorPower.push(it);
        break;
      case "drug":
        buckets.drug.push(it);
        break;
      case "disease":
        buckets.disease.push(it);
        break;
      case "gear":
      case "tool":
        buckets.gearAndTool.push(it);
        break;
      case "mutation":
        buckets.mutation.push(it);
        break;
      default:
        break;
    }
  }

  // Расовые замки (Ответвления): Арлекин Cor = 0 (Will of Cegorach), Друкхари Ins = 0 (Druchiiten).
  if (actorType === "character" && system.race === "harlequin" && system.corruption) {
    if (!_getFlag(actor, "warhammer-dbc", "allowCorOverride")) {
      system.corruption.value = 0;
    }
    system.corruption.locked = true;
  } else if (system.corruption && system.corruption.locked) {
    system.corruption.locked = false;
  }
  if (actorType === "character" && system.race === "drukhari" && system.insanity) {
    if (!_getFlag(actor, "warhammer-dbc", "allowInsOverride")) {
      system.insanity.value = 0;
    }
    system.insanity.locked = true;
  } else if (system.insanity && system.insanity.locked) {
    system.insanity.locked = false;
  }

  // Вычисляем бонусы Безумия и Порчи заранее, чтобы формулы поддерживаемых психосил видели актуальные значения.
  system.insanityBonus   = Math.floor((Number(system.insanity?.value)   || 0) / 10);
  system.corruptionBonus = Math.floor((Number(system.corruption?.value) || 0) / 10);

  // ── Модификаторы от активных препаратов ────────────────────────────────
  const drugCharMods = {};
  for (const item of buckets.drug) {
    const ae = item.system?.activeEffect;
    if (!ae?.isActive) continue;
    const isAfter = Boolean(ae.isAfterEffect);
    const hasLegacyBase = isAfter
      && ae.baseAfterEffectStatMods
      && typeof ae.baseAfterEffectStatMods === "object"
      && Object.keys(ae.baseAfterEffectStatMods).length > 0;
    const mods = isAfter
      ? (hasLegacyBase ? ae.baseAfterEffectStatMods : (item.system.afterEffectStatMods || {}))
      : (item.system.statMods || {});
    const mult = isAfter ? Math.max(1, Number(ae.afterEffectMult) || 1) : 1;
    for (const [k, v] of Object.entries(mods)) {
      if (typeof v === "number" && v !== 0) {
        drugCharMods[k] = (drugCharMods[k] || 0) + (v * mult);
      }
    }
    if (isAfter && ae.charDamageStat && (ae.charDamageAmount || 0) > 0) {
      const stat = ae.charDamageStat;
      drugCharMods[stat] = (drugCharMods[stat] || 0) - ae.charDamageAmount;
    }
  }
  system.drugCharMods = drugCharMods;

  // ── Предварительный расчёт Пси-Рейтинга для масштабирования поддерживаемых сил ─
  const ancientMastery = hasAncientMastery(actor);
  const elite = elitePassives(items);
  system.bloodyHands = elite.has("bloodyHands");
  const elitePR = (elite.has("chains") ? 3 : 0) + (elite.has("warlock") ? 1 : 0)
    + (elite.has("spiritseer") ? 1 : 0) + (elite.has("farseer") ? 2 : 0);
  // Сохранённое значение повысится только от покупок Psy Rating. Не
  // записываем бонус черты в источник и не накапливаем его при пересчёте.
  const psy = system.psyker;
  if (psy && (elitePR || psy.eliteBonus || aet(actor,"pr") || aet(actor,"mute") || psy.beforeElite!=null)) {
    const source = actor?._source?.system?.psyker;
    const raw = source && source !== psy ? source.rating
      : (psy.rating === psy.eliteTotal ? psy.beforeElite : psy.rating);
    psy.beforeElite = Number(raw) || 0;
    psy.eliteBonus = elitePR;
    psy.rating = psy.eliteTotal = psy.beforeElite + elitePR;
  }
  const psyBasePR = aet(actor,"mute") ? 0 : Math.max(0,(Number(psy?.rating)||0) + Math.max(-6,aet(actor,"pr")));
  if (psy && (aet(actor,"mute") || aet(actor,"pr"))) psy.rating=psy.eliteTotal=psyBasePR;
  let psySustainedCost = 0;
  for (const it of buckets.psychicPower) {
    if (it.system?.isSustained && !it.system?.cycleFree) {
      const discount = Math.max(0, Number(it.flags?.["warhammer-dbc"]?.sustainDiscount) || 0);
      psySustainedCost += Math.max(0, (it.system.sustainCost ?? 1) - discount);
    }
  }
  // Эфирные Жилы (Псибернетика): поддержание 1 психосилы без штрафа к тPR.
  const hasAetherVeins = buckets.installedImplants.some(it =>
    String(it.system?.category || "").toLowerCase() !== "bioimplant"
    && /aether veins|эфирн[а-яё]* жил/i.test(String(it.name || ""))
  );
  if (hasAetherVeins && psySustainedCost > 0) {
    psySustainedCost = Math.max(0, psySustainedCost - 1);
  }
  const psyCurPR = ancientMastery
    ? (psyBasePR - psySustainedCost)
    : Math.max(0, psyBasePR - psySustainedCost);
  const psyScaleCurPR = Math.max(0, psyCurPR);

  // Чистый расчёт preCharBonuses строго из (base + advance + improvement + drugMod),
  // без чтения устаревшего cObj.bonus от предыдущего запуска prepareDerivedData.
  const preCharBonuses = {};
  for (const [ck, cObj] of Object.entries(chars)) {
    const base = Number(cObj?.base) || 0;
    const adv  = Number(cObj?.advance) || 0;
    const imp  = IMPROVEMENT_BONUS[cObj?.improvement] || 0;
    const drug = drugCharMods[ck] || 0;
    const rawTotal = Math.max(0, base + adv + imp + drug);
    const cappedTotal = ck === "inf" ? rawTotal : Math.min(100, rawTotal);
    preCharBonuses[ck] = Math.floor(cappedTotal / 10) + (Number(cObj?.supernatural) || 0);
  }

  return {
    actor,
    system,
    actorType,
    items,
    itemsById,
    armorModsByHost,
    buckets, elite,
    chars,
    drugCharMods,
    ancientMastery,
    psyBasePR,
    psySustainedCost,
    psyCurPR,
    psyScaleCurPR,
    preCharBonuses
  };
}
