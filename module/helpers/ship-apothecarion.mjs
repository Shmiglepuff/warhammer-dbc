// module/helpers/ship-apothecarion.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Корабельный Апотекарион Астартес — чистая логика (Node-тестируемая):
//   • диагностика узлов корабля (Апотекарион астартес, Лаб. Биологис, Кельи),
//   • резолв Главного Апотекария и его навыков/инструментов/черт,
//   • Генный Свод (склад прогеноидов, культивация, клонирование, очистка, трюм),
//   • Конвейер Вознесения (именные аспиранты, 13 операций, Раптор, Псевдо, Химера),
//   • Когорты рекрутов и Фермы Геносемени,
//   • Операционный стол (Рубикон Примарис, пересадка органов, сбор прогеноидов).
// ═══════════════════════════════════════════════════════════════════════════
import {
  APOTHECARION_FACILITY_TIERS,
  APOTHECARION_QUALITY_MODS,
  PROGENOID_KINDS,
  PROGENOID_GENERATIONS,
  PROGENOID_SOURCES,
  PROGENOID_MATURITY,
  PROGENOID_PURITY,
  PURITY_ORDER,
  IMPLANT_OPERATIONS,
  IMPLANT_OP_BY_ID,
  HYPNO_TARGETS,
  ASCENSION_PROTOCOLS,
  GENE_SEED_ORGANS,
  PRIMARIS_GENE_ORGANS,
  GENE_ORGAN_BY_ID,
  getLineageMeta,
  calcPseudoAstartesSummary,
  getOperationsForProtocol,
  getProgenoidTradeStats
} from "../constants/ship-apothecarion.mjs";
import { isShipNodeDown } from "../constants/ship.mjs";
import { SKILL_RANKS } from "../constants/characteristics.mjs";
import { RACES, SUBRACE_DATA } from "../constants/races.mjs";
import { evalTest, unnaturalRating } from "./test.mjs";
import { betcherSpitData } from "./physiology.mjs";

const NS = "warhammer-dbc";

export const APOTHECARION_SETTING_DEFAULTS = Object.freeze({
  shipApothecarionEnabled:      true,
  shipApothecarionCohorts:      true,
  shipApothecarionPrimaris:     true,
  shipApothecarionRaptorPseudo: true,
  shipApothecarionHeresy:       true,
  shipApothecarionStasisRisk:   true,
  shipApothecarionBioLabUnlock: false
});

/** Безопасно читает все 7 тумблеров Корабельного Апотекариона из настроек мира DBC. */
export function getApothecarionConfig(overrides = null) {
  const out = { ...APOTHECARION_SETTING_DEFAULTS };
  for (const key of Object.keys(out)) {
    try {
      const val = globalThis.game?.settings?.get?.(NS, key);
      if (typeof val === "boolean") out[key] = val;
    } catch (_e) {}
    if (overrides && typeof overrides[key] === "boolean") out[key] = overrides[key];
  }
  return out;
}

const RE_ASTARTES_APO = /апотекарион\s+астартес|апотекарион\s+легиона|astartes\s+apothecarion|legion\s+apothecarion/i;
const RE_STD_APO      = /(?:^|\s)апотекарион(?:\s|$)|apothecarion/i;
const RE_BIOLOGIS     = /лаборатори[яи]\s+биологис|biologis\s+lab/i;
const RE_CELLS        = /кель[ия]\s+астартес|astartes\s+barracks|astartes\s+cells/i;

const QUALITY_RANK = { poor: 0, common: 1, good: 2, best: 3 };
const normQuality = (q) => (APOTHECARION_QUALITY_MODS[q] ? q : "common");

function bestNodeOf(list) {
  if (!list.length) return null;
  return [...list].sort((a, b) => {
    const da = isShipNodeDown(a.system) ? 1 : 0;
    const db = isShipNodeDown(b.system) ? 1 : 0;
    if (da !== db) return da - db;
    return (QUALITY_RANK[normQuality(b.system?.quality)] || 1) - (QUALITY_RANK[normQuality(a.system?.quality)] || 1);
  })[0];
}

/**
 * Диагностика корабельных узлов Апотекариона:
 *  • наличие Апотекариона Астартес (и Лаборатории Биологис / Келий Астартес),
 *  • активный уровень условий (+50/+20 или +70/+30) и качество узла,
 *  • вместимость коек и Генного Свода, тревога стазиса и риск DP корабля.
 */
export function inspectShipApothecarion(actor, config = getApothecarionConfig()) {
  const items = [...(actor?.items || [])];
  const comps = items.filter(i => i.type === "component");
  const astartesApos = comps.filter(i => RE_ASTARTES_APO.test(String(i.name || "")));
  const biologisLabs = comps.filter(i => RE_BIOLOGIS.test(String(i.name || "")));
  const stdApos      = comps.filter(i => !RE_ASTARTES_APO.test(String(i.name || "")) && RE_STD_APO.test(String(i.name || "")));
  const cellsNodes   = comps.filter(i => RE_CELLS.test(String(i.name || "")));

  const hasAstartesApo = astartesApos.length > 0;
  const hasBiologis    = biologisLabs.length > 0;
  const hasStdApo      = stdApos.length > 0;
  const hasCells       = cellsNodes.length > 0;

  const unlockedByNodes = hasAstartesApo || (!!config.shipApothecarionBioLabUnlock && hasBiologis);
  const hasTab = !!config.shipApothecarionEnabled && unlockedByNodes;

  const activeAstartes = astartesApos.filter(n => !isShipNodeDown(n.system));
  const activeBiologis = biologisLabs.filter(n => !isShipNodeDown(n.system));
  const activeStdApo   = stdApos.filter(n => !isShipNodeDown(n.system));
  const activeCells    = cellsNodes.filter(n => !isShipNodeDown(n.system));

  // Выбираем лучший работающий узел (Лаб. Биологис > Апотекарион Астартес > Апотекарион).
  let primaryNode = null;
  let facility = APOTHECARION_FACILITY_TIERS.none;
  if (activeBiologis.length) {
    primaryNode = bestNodeOf(activeBiologis);
    facility = APOTHECARION_FACILITY_TIERS.biologis;
  } else if (activeAstartes.length) {
    primaryNode = bestNodeOf(activeAstartes);
    facility = APOTHECARION_FACILITY_TIERS.astartes;
  } else if (activeStdApo.length) {
    primaryNode = bestNodeOf(activeStdApo);
    facility = APOTHECARION_FACILITY_TIERS.apothecarion;
  } else {
    primaryNode = bestNodeOf(astartesApos) || bestNodeOf(biologisLabs) || bestNodeOf(stdApos);
  }

  const operational = facility.key !== "none";
  const qualityKey = normQuality(primaryNode?.system?.quality);
  const quality = APOTHECARION_QUALITY_MODS[qualityKey] || APOTHECARION_QUALITY_MODS.common;
  const extraUnits = Math.max(0, (activeAstartes.length + activeBiologis.length) - 1);
  const cellsBedsBonus = activeCells.length * 4;
  const bedsMax = operational
    ? Math.max(1, facility.beds + quality.bedsBonus + extraUnits * 2 + cellsBedsBonus)
    : 0;
  const vaultBase = operational
    ? facility.vaultCap
    : (hasBiologis ? APOTHECARION_FACILITY_TIERS.biologis.vaultCap : APOTHECARION_FACILITY_TIERS.astartes.vaultCap);
  const vaultCap = Math.max(10, Math.round(vaultBase * quality.vaultMult) + extraUnits * 25);

  const dp = Number(actor?.system?.defilement) || 0;
  const stasisAlarm = hasTab && !operational && !!config.shipApothecarionStasisRisk;
  const warpRiskLevel = !config.shipApothecarionStasisRisk ? 0
    : dp >= 75 ? 3 : dp >= 50 ? 2 : dp >= 25 ? 1 : 0;

  return {
    hasTab,
    enabled: !!config.shipApothecarionEnabled,
    unlockedByNodes,
    operational,
    stasisAlarm,
    hasAstartesApo,
    hasBiologis,
    hasActiveBiologis: activeBiologis.length > 0,
    hasStdApo,
    hasCells,
    hasActiveCells: activeCells.length > 0,
    cellsCount: activeCells.length,
    primaryNode: primaryNode ? {
      id: primaryNode.id,
      name: primaryNode.name,
      quality: qualityKey,
      qualityLabel: quality.label,
      damaged: isShipNodeDown(primaryNode.system)
    } : null,
    facility,
    quality,
    qualityMod: operational ? quality.mod : 0,
    medCondMod: operational ? (facility.medMod + quality.mod) : 0,
    flCondMod:  operational ? (facility.flMod + quality.mod) : 0,
    bedsMax,
    vaultCap,
    hypnoCapsules: operational && (facility.hypnoCapsules || activeCells.length > 0),
    canCleanse: operational && (activeBiologis.length > 0 || (activeAstartes.length > 0 && qualityKey === "best")),
    dp,
    warpRiskLevel,
    warpRiskLabel: warpRiskLevel === 3 ? "Критическое осквернение (75+ DP)"
      : warpRiskLevel === 2 ? "Сильная скверна отсека (50+ DP)"
      : warpRiskLevel === 1 ? "Фон Варпа в отсеке (25+ DP)" : ""
  };
}

function skillRankBonus(rank) {
  return SKILL_RANKS[rank]?.bonus ?? -20;
}

function findGroupSkill(actor, groupKey, specRe) {
  const arr = actor?.system?.groupSkills?.[groupKey];
  if (!Array.isArray(arr)) return null;
  const matches = arr.filter(e => specRe.test(String(e?.specialty || e?.spec || e?.name || "")));
  if (!matches.length) return null;
  return matches.sort((a, b) => skillRankBonus(b?.rank) - skillRankBonus(a?.rank))[0];
}

export const CHIEF_APOTHECARY_POST_TITLE = "Старший Апотекарий";
export const RE_SENIOR_APOTHECARY_POST   = /старш[а-яё]*\s+апотекар|главн[а-яё]*\s+апотекар/i;
export const RE_APOTHECARY_POST          = /старш[а-яё]*\s+апотекар|главн[а-яё]*\s+апотекар|апотекар|биологис|свежевател/i;

/**
 * Резолвит Старшего Апотекария (назначенного на пост Апотекариона или
 * в должности «Старший Апотекарий» / Апотекарий / Биологис на вкладке «Экипаж»)
 * и собирает его хирургический профиль. Обычный «Старший Медикарий» не подменяет пост.
 */
export function resolveChiefApothecary(shipActor, resolver = null) {
  const resolveDoc = resolver || ((u) => {
    try { return globalThis.fromUuidSync?.(u) ?? null; } catch (_e) { return null; }
  });
  const officers = Array.isArray(shipActor?.system?.officers) ? shipActor.system.officers : [];
  let uuid = String(shipActor?.system?.apothecarion?.chiefUuid || "").trim();
  let source = uuid ? "post" : "";
  let officerId = "";
  if (uuid) {
    const linked = officers.find(o => o?.uuid === uuid && RE_APOTHECARY_POST.test(String(o.title || "")));
    if (linked) officerId = linked.id || "";
  } else {
    const hit = officers.find(o => o?.uuid && RE_SENIOR_APOTHECARY_POST.test(String(o.title || "")))
      || officers.find(o => o?.uuid && RE_APOTHECARY_POST.test(String(o.title || "")));
    if (hit) { uuid = hit.uuid; source = "officer"; officerId = hit.id || ""; }
  }
  const doc = uuid ? resolveDoc(uuid) : null;
  const off = doc?.actor ?? doc;
  if (!off || !off.system?.characteristics) {
    return {
      assigned: false, uuid: "", source: "", officerId: "", name: "", img: "icons/svg/mystery-man.svg",
      medInt: 35, medAg: 35, medRank: "untrained", medBonus: -20,
      flAi: 25, flRank: "untrained", flBonus: -20,
      chymist: 25, toolBonus: 0, reductorBonus: 0,
      unnaturalInt: 0, unnaturalAg: 0,
      hasNarthecium: false, hasChirurgeon: false, hasReductor: false,
      hasMedMastery: false, hasFlMastery: false,
      hasLegionSurgery: false, isConsortium: false, isBiologis: false, isFlayer: false,
      meetsSurgeonReq: false, badges: []
    };
  }

  const ch = off.system.characteristics;
  const intVal = Number(ch.int?.total) || 30;
  const agVal  = Number(ch.ag?.total)  || 30;
  const medSk  = off.system.skills?.medicae || { rank: "untrained" };
  const medB   = skillRankBonus(medSk.rank);
  const medInt = intVal + medB;
  const medAg  = agVal + medB;

  const flEntry = findGroupSkill(off, "forbiddenLore", /astartes\s*implant|имплант[а-яё]*\s*астартес|астартес\s*имплант|геносем/i)
    || findGroupSkill(off, "forbiddenLore", /astartes|астартес/i);
  const flB  = flEntry ? skillRankBonus(flEntry.rank) : -20;
  const flAi = intVal + flB;

  const chymEntry = findGroupSkill(off, "trade", /chym|хими|алхим/i);
  const chymist = intVal + (chymEntry ? skillRankBonus(chymEntry.rank) : -20);

  const items = [...(off.items || [])];
  const hasChirurgeon = items.some(i => /chirurgeon|хирургеон/i.test(String(i.name || "")));
  const hasNarthecium = hasChirurgeon || items.some(i => /narthecium|нартеций/i.test(String(i.name || "")));
  const hasReductor   = hasChirurgeon || items.some(i => /reductor|редуктор/i.test(String(i.name || "")));
  const toolBonus     = hasChirurgeon ? 20 : (hasNarthecium ? 20 : 0);
  const reductorBonus = hasReductor ? 20 : 0;

  const talentNames = items.filter(i => ["talent", "trait", "ability"].includes(i.type)).map(i => String(i.name || ""));
  const hasMedMastery = talentNames.some(n => /mastery.*medicae|мастерство.*медик/i.test(n));
  const hasFlMastery  = talentNames.some(n => /mastery.*(astartes|implant|forbidden\s*lore)|мастерство.*(имплант|астартес)/i.test(n));
  const hasLegionSurgery = talentNames.some(n => /legion\s*surgery|хирургия\s*легиона|keeper\s*of\s*the\s*seed|хранитель\s*семени/i.test(n));
  const isConsortium = String(off.system?.geneSeed?.chapter || "") === "consortium"
    || talentNames.some(n => /прародители|консорциум/i.test(n));
  const isBiologis = talentNames.some(n => /preservation\s*of\s*the\s*gene|сохранение\s*геносемени/i.test(n));
  const isFlayer = talentNames.some(n => /stitched\s*brother|сшитый\s*брат|flesh\s*tailor|перекройщик\s*плоти/i.test(n));

  const meetsSurgeonReq = medB >= 20 && flB >= 10;
  const badges = [];
  if (hasChirurgeon) badges.push("Хирургеон (+20)");
  else if (hasNarthecium) badges.push("Нартеций (+20)");
  if (hasReductor) badges.push("Редуктор (+20 извл.)");
  if (hasLegionSurgery) badges.push("Хирургия Легиона");
  if (isConsortium) badges.push("Консорциум (Преим. / мут. семя)");
  if (isBiologis) badges.push("Магос Биологис");
  if (isFlayer) badges.push("Свежеватель");
  if (hasMedMastery && hasFlMastery) badges.push("Mastery (Псевдо-Астартес)");

  return {
    assigned: true, uuid, source, officerId,
    name: off.name || CHIEF_APOTHECARY_POST_TITLE,
    img: off.img || "icons/svg/mystery-man.svg",
    actor: off,
    medInt, medAg, medRank: medSk.rank || "untrained", medBonus: medB,
    flAi, flRank: flEntry?.rank || "untrained", flBonus: flB,
    chymist, toolBonus, reductorBonus,
    unnaturalInt: unnaturalRating(off, "int"),
    unnaturalAg: unnaturalRating(off, "ag"),
    hasNarthecium, hasChirurgeon, hasReductor,
    hasMedMastery, hasFlMastery,
    hasLegionSurgery, isConsortium, isBiologis, isFlayer,
    meetsSurgeonReq, badges
  };
}

/**
 * Готовит синхронное назначение Старшего Апотекария в `system.apothecarion`
 * и в ростер должностей `system.officers` (вкладка «Экипаж»).
 */
export function planAssignChiefApothecary(shipActor, { uuid = "", name = "", img = "" } = {}) {
  const apothecarion = normalizeApothecarionState(shipActor?.system?.apothecarion);
  const officers = Array.isArray(shipActor?.system?.officers)
    ? shipActor.system.officers.map(o => ({ ...o }))
    : [];
  apothecarion.chiefUuid = String(uuid || "");
  if (uuid) {
    let slot = officers.find(o => RE_SENIOR_APOTHECARY_POST.test(String(o.title || "")))
      || officers.find(o => RE_APOTHECARY_POST.test(String(o.title || "")));
    if (!slot) {
      slot = { id: makeId("off"), title: CHIEF_APOTHECARY_POST_TITLE, uuid: "", name: "", img: "" };
      officers.push(slot);
    }
    slot.uuid = uuid;
    slot.name = name || slot.name || "";
    slot.img  = img  || slot.img  || "icons/svg/mystery-man.svg";
  }
  return { apothecarion, officers };
}

/**
 * Готовит полное снятие Старшего Апотекария с поста: очищает `chiefUuid`
 * и освобождает соответствующую должность Апотекария в `system.officers`,
 * чтобы пост не восстанавливался автоматически после перерендера.
 */
export function planClearChiefApothecary(shipActor) {
  const apothecarion = normalizeApothecarionState(shipActor?.system?.apothecarion);
  apothecarion.chiefUuid = "";
  const officers = Array.isArray(shipActor?.system?.officers)
    ? shipActor.system.officers.map(o => {
        const copy = { ...o };
        if (RE_APOTHECARY_POST.test(String(copy.title || ""))) {
          copy.uuid = "";
          copy.name = "";
          copy.img  = "";
        }
        return copy;
      })
    : [];
  return { apothecarion, officers };
}

/** Безопасная нормализация данных system.apothecarion на корабле. */
export function normalizeApothecarionState(raw = {}) {
  const s = (raw && typeof raw === "object") ? raw : {};
  return {
    chiefUuid:   String(s.chiefUuid || ""),
    patientUuid: String(s.patientUuid || ""),
    vault:       Array.isArray(s.vault) ? s.vault.map(v => ({ ...v })) : [],
    aspirants:   Array.isArray(s.aspirants) ? s.aspirants.map(a => ({ ...a })) : [],
    cohorts:     Array.isArray(s.cohorts) ? s.cohorts.map(c => ({ ...c })) : [],
    farms:       Array.isArray(s.farms) ? s.farms.map(f => ({ ...f })) : [],
    log:         Array.isArray(s.log) ? s.log.map(l => ({ ...l })) : []
  };
}

function makeId(prefix = "apo") {
  if (globalThis.foundry?.utils?.randomID) return globalThis.foundry.utils.randomID();
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

/** Добавляет запись в журнал Апотекариона (хранит последние 80 записей). */
export function pushApothecarionLog(state, { kind = "info", title = "", text = "", tone = "ok" } = {}) {
  const next = normalizeApothecarionState(state);
  next.log.unshift({
    id: makeId("log"),
    kind, title, text, tone,
    ts: Date.now()
  });
  if (next.log.length > 80) next.log.length = 80;
  return next;
}

/** Удаляет одну запись из Летописи Апотекариона по id (или индексу для старых записей без id). */
export function removeApothecarionLogEntry(state, { id = "", index = -1 } = {}) {
  const next = normalizeApothecarionState(state);
  const cleanId = String(id || "").trim();
  if (cleanId) {
    const idx = next.log.findIndex(l => String(l?.id || "") === cleanId);
    if (idx >= 0) {
      next.log.splice(idx, 1);
      return next;
    }
  }
  const numIdx = Number(index);
  if (Number.isInteger(numIdx) && numIdx >= 0 && numIdx < next.log.length) {
    next.log.splice(numIdx, 1);
  }
  return next;
}

/**
 * Партии Генного Свода, подходящие в качестве ВТОРОЙ линии для Химерной спайки:
 * строго другой легион/орден (b.lineage !== primaryLineage) и не та же самая партия.
 */
export function resolveChimericVaultPartners(vault = [], primaryLineage = "", { kinds = ["organSet", "progenoid"], excludeBatchId = "" } = {}) {
  const prim = String(primaryLineage || "").trim();
  const kindSet = new Set(kinds || []);
  return (Array.isArray(vault) ? vault : []).filter(b => {
    if (!b || (Number(b.qty) || 0) <= 0) return false;
    if (excludeBatchId && b.id === excludeBatchId) return false;
    if (kindSet.size && !kindSet.has(b.kind)) return false;
    const lin = String(b.lineage || "").trim();
    if (!lin || lin === prim) return false;
    return true;
  });
}

/**
 * Проверка и расчёт списания геносемени для Химерной спайки (2 разных легиона).
 * - При выборе партии со склада вторая линия ОБЯЗАНА браться из другой партии другого легиона
 *   в Генном Своде (если только основная партия сама уже не является химерной).
 * - При свободном режиме ГМа (без склада) вторая линия всё равно должна отличаться от первой.
 */
export function validateChimericSpliceSelection({
  vault = [],
  primaryBatchId = "",
  primaryLineage = "",
  secondaryBatchId = "",
  secondaryLineage = "",
  sets = 1
} = {}) {
  const wantSets = Math.max(1, Math.floor(Number(sets) || 1));
  const list = Array.isArray(vault) ? vault : [];

  if (primaryBatchId) {
    const b1 = list.find(x => x.id === primaryBatchId);
    if (!b1 || (Number(b1.qty) || 0) <= 0) {
      return { ok: false, error: "Основная партия геносемени не найдена в Генном Своде." };
    }
    const lin1 = String(b1.lineage || "").trim();
    const qty1 = Math.max(0, Math.floor(Number(b1.qty) || 0));

    // Если сама партия уже химерная (2 разных линии), она самодостаточна.
    if (b1.secondaryLineage && b1.secondaryLineage !== lin1) {
      const use = Math.min(wantSets, qty1);
      return {
        ok: true,
        alreadyChimeric: true,
        primaryLineage: lin1,
        secondaryLineage: String(b1.secondaryLineage),
        consume: [{ id: b1.id, qty: use, lineage: lin1 }],
        totalSets: use,
        maxSets: qty1
      };
    }

    const partners = resolveChimericVaultPartners(list, lin1, { excludeBatchId: b1.id });
    if (!partners.length) {
      return {
        ok: false,
        error: "Для Химерной спайки на складе нужно геносемя второго (другого) легиона! Сейчас в Генном Своде нет образцов другой линии."
      };
    }

    const b2 = partners.find(x => x.id === secondaryBatchId);
    if (!b2) {
      return {
        ok: false,
        error: "Выберите вторую партию геносемени другого легиона со склада для Химерной спайки."
      };
    }
    const lin2 = String(b2.lineage || "").trim();
    const qty2 = Math.max(0, Math.floor(Number(b2.qty) || 0));

    if (wantSets <= 1) {
      return {
        ok: true,
        alreadyChimeric: false,
        primaryLineage: lin1,
        secondaryLineage: lin2,
        consume: [
          { id: b1.id, qty: 1, lineage: lin1 },
          { id: b2.id, qty: 1, lineage: lin2 }
        ],
        totalSets: 1,
        maxSets: Math.min(qty1, qty2) * 2
      };
    }

    const maxSets = Math.min(qty1, qty2) * 2;
    const totalSets = Math.min(wantSets, maxSets);
    const use1 = Math.ceil(totalSets / 2);
    const use2 = Math.max(1, totalSets - use1);
    return {
      ok: true,
      alreadyChimeric: false,
      primaryLineage: lin1,
      secondaryLineage: lin2,
      consume: [
        { id: b1.id, qty: use1, lineage: lin1 },
        { id: b2.id, qty: use2, lineage: lin2 }
      ],
      totalSets,
      maxSets
    };
  }

  const pLin = String(primaryLineage || "").trim();
  const sLin = String(secondaryLineage || "").trim();
  if (!sLin || sLin === pLin) {
    return {
      ok: false,
      error: "Для Химерной спайки выберите вторую линию другого легиона (отличную от первой)."
    };
  }
  return {
    ok: true,
    alreadyChimeric: false,
    primaryLineage: pLin,
    secondaryLineage: sLin,
    consume: [],
    totalSets: wantSets,
    maxSets: 500
  };
}

// ═══════════════════════════════════════════════════════════════════════════
//  1. ГЕННЫЙ СВОД (Склад Геносемени)
// ═══════════════════════════════════════════════════════════════════════════

export function addVaultBatch(state, entry = {}) {
  const next = normalizeApothecarionState(state);
  const lineage = String(entry.lineage || "unknown");
  const secondaryLineage = String(entry.secondaryLineage || "");
  const kind = PROGENOID_KINDS[entry.kind] ? entry.kind : "progenoid";
  const generation = PROGENOID_GENERATIONS[entry.generation] ? entry.generation : "firstborn";
  const source = PROGENOID_SOURCES[entry.source] ? entry.source : "legionary";
  const maturity = PROGENOID_MATURITY[entry.maturity] ? entry.maturity : "16-90";
  const purity = PROGENOID_PURITY[entry.purity] ? entry.purity : "stable";
  const organId = kind === "singleOrgan" && GENE_ORGAN_BY_ID[entry.organId] ? entry.organId : "";
  const qty = Math.max(1, Math.floor(Number(entry.qty) || 1));
  const missingOrgans = Array.isArray(entry.missingOrgans) ? [...new Set(entry.missingOrgans)] : [];
  const note = String(entry.note || "").trim();

  // Сливаем идентичные партии (кроме именных заметок или повреждённых списков органов).
  const mergeable = !note && !missingOrgans.length;
  const existing = mergeable ? next.vault.find(b =>
    b.lineage === lineage
    && (b.secondaryLineage || "") === secondaryLineage
    && b.kind === kind
    && b.generation === generation
    && b.source === source
    && b.maturity === maturity
    && b.purity === purity
    && (b.organId || "") === organId
    && !b.note
    && !(b.missingOrgans?.length)
  ) : null;

  if (existing) {
    existing.qty = Math.max(1, Number(existing.qty) || 1) + qty;
    return { state: next, batch: existing };
  }

  const batch = {
    id: entry.id || makeId("gs"),
    lineage,
    secondaryLineage,
    kind,
    generation,
    source,
    maturity,
    purity,
    organId,
    qty,
    missingOrgans,
    note,
    assessed: !!entry.assessed,
    ts: Date.now()
  };
  next.vault.unshift(batch);
  return { state: next, batch };
}

export function consumeVaultUnits(state, batchId, qty = 1) {
  const next = normalizeApothecarionState(state);
  const idx = next.vault.findIndex(b => b.id === batchId);
  if (idx < 0) return { state: next, consumed: null, ok: false };
  const batch = next.vault[idx];
  const take = Math.max(1, Math.floor(Number(qty) || 1));
  if ((Number(batch.qty) || 0) < take) return { state: next, consumed: null, ok: false };
  batch.qty = (Number(batch.qty) || 0) - take;
  const consumed = { ...batch, qty: take };
  if (batch.qty <= 0) next.vault.splice(idx, 1);
  return { state: next, consumed, ok: true };
}

/**
 * Культивация зрелого прогеноида в комплект из 19 (или 22) органов (стр. 485):
 *  • 8 смен работы, тест For.Lore (Astartes Implants) + 0 + модификатор условий.
 *  • Успех: 1 прогеноид → 1 готовый комплект органов (с наследованием missingOrgans/muts.off).
 *  • Провал: Провалы случайных зигот уничтожаются, прогеноид остаётся с урезанными зиготами (повторная попытка возможна!).
 */
export function cultivateProgenoid(state, batchId, { rollVal, threshold, unnatural = 0, rng = Math.random } = {}) {
  const next = normalizeApothecarionState(state);
  const batch = next.vault.find(b => b.id === batchId);
  if (!batch || batch.kind !== "progenoid") return { ok: false, error: "Нужен зрелый прогеноид.", state: next };
  const test = evalTest(rollVal, threshold, { unnatural });
  const meta = getLineageMeta(batch.lineage);
  const fullPool = batch.generation === "primaris"
    ? [...GENE_SEED_ORGANS, ...PRIMARIS_GENE_ORGANS].map(o => o.id)
    : GENE_SEED_ORGANS.map(o => o.id);
  const baseMissing = new Set([...(batch.missingOrgans || []), ...(meta.muts?.off || [])]);

  if (test.success) {
    const taken = consumeVaultUnits(next, batchId, 1);
    const added = addVaultBatch(taken.state, {
      lineage: batch.lineage,
      secondaryLineage: batch.secondaryLineage,
      kind: "organSet",
      generation: batch.generation,
      source: batch.source,
      maturity: batch.maturity,
      purity: batch.purity,
      qty: 1,
      missingOrgans: [...baseMissing],
      note: batch.note ? `Выращено: ${batch.note}` : "",
      assessed: batch.assessed
    });
    return { ok: true, success: true, test, lostOrgans: [], batch: added.batch, state: added.state };
  }

  // Провал: уничтожается test.deg случайных зигот из доступных.
  const available = fullPool.filter(id => !baseMissing.has(id));
  const lostCount = Math.min(available.length, test.deg);
  const lostOrgans = [];
  const poolCopy = [...available];
  for (let i = 0; i < lostCount; i++) {
    const pick = Math.floor(rng() * poolCopy.length);
    lostOrgans.push(poolCopy.splice(pick, 1)[0]);
  }
  const taken = consumeVaultUnits(next, batchId, 1);
  const remainingMissing = [...new Set([...baseMissing, ...lostOrgans])];
  let finalState = taken.state;
  let survivedBatch = null;
  // Если остались живые зиготы — сохраняем повреждённый прогеноид для повторной попытки.
  if (remainingMissing.length < fullPool.length) {
    const added = addVaultBatch(finalState, {
      lineage: batch.lineage,
      secondaryLineage: batch.secondaryLineage,
      kind: "progenoid",
      generation: batch.generation,
      source: batch.source,
      maturity: batch.maturity,
      purity: batch.purity,
      qty: 1,
      missingOrgans: remainingMissing,
      note: `Частичные зиготы (−${lostCount})${batch.note ? ` · ${batch.note}` : ""}`,
      assessed: batch.assessed
    });
    finalState = added.state;
    survivedBatch = added.batch;
  }
  return { ok: true, success: false, test, lostOrgans, batch: survivedBatch, state: finalState };
}

/**
 * Очистка и стабилизация партии геносемени (поднимает чистоту на 1 ступень:
 * tainted → degraded → stable → exemplar).
 */
export function cleanseVaultBatch(state, batchId, { rollVal, threshold, unnatural = 0 } = {}) {
  const next = normalizeApothecarionState(state);
  const batch = next.vault.find(b => b.id === batchId);
  if (!batch) return { ok: false, error: "Образец не найден.", state: next };
  const idx = PURITY_ORDER.indexOf(batch.purity || "stable");
  if (idx <= 0) return { ok: false, error: "Образец уже эталонной чистоты.", state: next };
  const test = evalTest(rollVal, threshold, { unnatural });
  if (test.success) {
    const newPurity = PURITY_ORDER[Math.max(0, idx - (test.critSuccess ? 2 : 1))];
    const taken = consumeVaultUnits(next, batchId, 1);
    const added = addVaultBatch(taken.state, {
      ...batch, id: undefined, qty: 1, purity: newPurity
    });
    return { ok: true, success: true, test, newPurity, state: added.state };
  }
  // Критический провал портит 1 единицу полностью.
  if (test.critFail) {
    const taken = consumeVaultUnits(next, batchId, 1);
    return { ok: true, success: false, destroyed: true, test, state: taken.state };
  }
  return { ok: true, success: false, destroyed: false, test, state: next };
}

/**
 * Деградация стазиса (при аварии/обесточивании узла >24 ч, стр. 485):
 * каждая партия спускается на 1 ступень чистоты, а уже осквернённые теряют 1 ед.
 */
export function degradeStasisVault(state) {
  const next = normalizeApothecarionState(state);
  let degraded = 0;
  let lost = 0;
  const kept = [];
  for (const b of next.vault) {
    const idx = PURITY_ORDER.indexOf(b.purity || "stable");
    if (idx < PURITY_ORDER.length - 1) {
      b.purity = PURITY_ORDER[idx + 1];
      degraded += Number(b.qty) || 1;
      kept.push(b);
    } else {
      const q = Number(b.qty) || 1;
      if (q > 1) { b.qty = q - 1; lost += 1; kept.push(b); }
      else { lost += 1; }
    }
  }
  next.vault = kept;
  return { state: next, degraded, lost };
}

/** Перевод партии геносемени из Генного Свода в Item типа "cargo" для Трюма корабля. */
export function buildCargoPayloadFromBatch(batch, qty = 1) {
  const take = Math.max(1, Math.min(Number(batch.qty) || 1, Math.floor(Number(qty) || 1)));
  const meta = getLineageMeta(batch.lineage);
  const secMeta = batch.secondaryLineage ? getLineageMeta(batch.secondaryLineage) : null;
  const trade = getProgenoidTradeStats(batch.source, batch.maturity, batch.generation);
  const kindMeta = PROGENOID_KINDS[batch.kind] || PROGENOID_KINDS.progenoid;
  const purMeta = PROGENOID_PURITY[batch.purity] || PROGENOID_PURITY.stable;
  const lineageName = secMeta ? `${meta.label} × ${secMeta.label}` : meta.label;
  const name = `Стазис-контейнер: ${kindMeta.short} — ${lineageName}`;
  const desc = [
    `Тип: ${kindMeta.label} (${PROGENOID_GENERATIONS[batch.generation]?.label || "Перворождённый"})`,
    `Линия: ${lineageName}`,
    `Источник: ${trade.sourceLabel} (R ${trade.rarity}) · Выдержка: ${trade.maturityLabel}`,
    `Чистота: ${purMeta.label}`,
    batch.note ? `Заметка: ${batch.note}` : ""
  ].filter(Boolean).join("\n");

  return {
    name,
    type: "cargo",
    img: "systems/warhammer-dbc/assets/item-icons/drug-elixir.svg",
    flags: {
      [NS]: {
        geneseedCargo: {
          lineage: batch.lineage,
          secondaryLineage: batch.secondaryLineage || "",
          kind: batch.kind,
          generation: batch.generation,
          source: batch.source,
          maturity: batch.maturity,
          purity: batch.purity,
          organId: batch.organId || "",
          missingOrgans: Array.isArray(batch.missingOrgans) ? [...batch.missingOrgans] : [],
          note: batch.note || "",
          assessed: !!batch.assessed
        }
      }
    },
    system: {
      cargoType: "biotech",
      quantity: take,
      lc: 1,
      price: trade.rarity * 1500,
      quality: trade.quality,
      rarity: trade.rarity,
      astartes: true,
      perishable: true,
      heretical: purMeta.tainted || !!batch.secondaryLineage,
      origin: "Генный Свод Апотекариона",
      description: desc
    }
  };
}

/** Обратный разбор груза-контейнера из Трюма в запись Генного Свода. */
export function buildBatchFromCargoItem(item) {
  const payload = item?.flags?.[NS]?.geneseedCargo;
  if (!payload) return null;
  return {
    ...payload,
    qty: Math.max(1, Math.floor(Number(item.system?.quantity) || 1))
  };
}

// ═══════════════════════════════════════════════════════════════════════════
//  2. КОНВЕЙЕР ВОЗНЕСЕНИЯ (Именные аспиранты + Когорты + Фермы)
// ═══════════════════════════════════════════════════════════════════════════

export function createAspirant(opts = {}) {
  const lineage = String(opts.lineage || "XIII");
  const secondaryLineage = String(opts.secondaryLineage || "");
  const protocol = ASCENSION_PROTOCOLS[opts.protocol] ? opts.protocol : "classic";
  const proto = ASCENSION_PROTOCOLS[protocol];
  const meta = getLineageMeta(lineage);
  const secMeta = secondaryLineage ? getLineageMeta(secondaryLineage) : null;
  const defaultAge = proto.isPseudo ? 24 : 11;
  const age = Math.max(8, Math.min(60, Number(opts.age) || defaultAge));

  // Отключённые мутацией легиона/ордена (или возрастом Псевдо-Астартес) органы сразу отмечаем.
  const autoOff = new Set([...(meta.muts?.off || []), ...(secMeta?.muts?.off || [])]);
  if (proto.isPseudo) {
    for (const o of calcPseudoAstartesSummary(age).offOrgans) autoOff.add(o);
  }
  const missingFromBatch = Array.isArray(opts.missingOrgans) ? opts.missingOrgans : [];
  for (const o of missingFromBatch) autoOff.add(o);

  const ops = getOperationsForProtocol(protocol);
  return {
    id: opts.id || makeId("asp"),
    name: String(opts.name || "Безымянный аспирант").trim(),
    sourceActorUuid: String(opts.sourceActorUuid || ""),
    age,
    origin: String(opts.origin || "Имперский мир").trim(),
    lineage,
    secondaryLineage,
    protocol,
    purity: PROGENOID_PURITY[opts.purity] ? opts.purity : "stable",
    maturity: PROGENOID_MATURITY[opts.maturity] ? opts.maturity : "16-90",
    source: PROGENOID_SOURCES[opts.source] ? opts.source : "legionary",
    status: "screening", // screening | active | ready | graduated | dead
    screened: false,
    compatible: null,    // null = неизвестно, true/false после скрининга или Операции 1
    canisHelixDone: !meta.rules.requiresCanisHelix,
    sarcophagusDone: meta.rules.sarcophagusYears <= 0,
    completedOps: [],
    failedOps: [],
    lostOrgans: [...autoOff],
    hypnoDone: [],
    loyaltySessions: 0,
    statPenalties: { int: 0, fel: 0, wp: 0, per: 0, t: 0 },
    corruption: proto.corruptionGain || 0,
    disorders: 0,
    salvaged: false,
    graduatedActorUuid: "",
    totalOps: ops.length,
    notes: String(opts.notes || "").trim(),
    ts: Date.now()
  };
}

/**
 * Генетический скрининг аспиранта (стр. 485):
 * 1 смена + For.Lore (Astartes Implants)+0 + условия.
 * Шанс несовместимости: 30% (1–3 на d10), ЖВ 0%, Уничтожители 50%.
 */
export function screenAspirant(aspirant, { rollVal, threshold, incompatD10, unnatural = 0 } = {}) {
  const a = { ...aspirant };
  const meta = getLineageMeta(a.lineage);
  const rejPct = meta.rules.rejectionChance;
  const incompatMax = Math.round(rejPct / 10); // 30% -> 3, 50% -> 5, 0% -> 0
  const test = evalTest(rollVal, threshold, { unnatural });
  const isIncompatible = incompatMax > 0 && Number(incompatD10) <= incompatMax;

  if (test.success) {
    a.screened = true;
    a.screenFailed = false;
    a.compatible = !isIncompatible;
    a.status = isIncompatible ? "rejected" : "active";
  } else {
    // Скрининг провален — попытка исчерпана, несовместимость остаётся скрытой до Операции 1!
    a.screened = true;
    a.screenFailed = true;
    a.compatible = !isIncompatible;
    a.status = "active";
  }
  return { aspirant: a, test, detected: test.success, incompatible: isIncompatible, rejPct };
}

/**
 * Проведение одной хирургической операции (из 13 операций корбука + Примарис 1П).
 * Принимает два d100-броска комбинированного теста: Medicae + For.Lore (Astartes Implants).
 */
export function applyImplantOperation(aspirant, opId, {
  medRoll, medThreshold, medUnnatural = 0,
  flRoll, flThreshold, flUnnatural = 0,
  incompatD10 = 10,
  anesthesiaPass = true
} = {}) {
  const op = IMPLANT_OP_BY_ID[opId];
  if (!op) return { ok: false, error: "Операция не найдена.", aspirant };

  const a = {
    ...aspirant,
    completedOps: [...(aspirant.completedOps || [])],
    failedOps:    [...(aspirant.failedOps || [])],
    lostOrgans:   [...(aspirant.lostOrgans || [])],
    statPenalties: { ...(aspirant.statPenalties || { int: 0, fel: 0, wp: 0, per: 0, t: 0 }) }
  };
  const meta = getLineageMeta(a.lineage);
  const medTest = evalTest(medRoll, medThreshold, { unnatural: medUnnatural });
  const flTest  = evalTest(flRoll, flThreshold, { unnatural: flUnnatural });
  const combinedSuccess = medTest.success && flTest.success;
  const successes = combinedSuccess ? Math.min(medTest.deg, flTest.deg) : 0;
  const failures  = combinedSuccess ? 0 : Math.max(medTest.success ? 0 : medTest.deg, flTest.success ? 0 : flTest.deg);

  // Проверка несовместимости на Операции 1 (если скрининг не выявил заранее).
  if (op.id === "op1_core") {
    if (meta.rules.requiresCanisHelix && !a.canisHelixDone) {
      a.status = "dead";
      return {
        ok: true, success: false, fatal: true, reason: "Не введён Канис Хеликс (VI Легион) — смертельное отторжение.",
        medTest, flTest, successes: 0, failures: Math.max(1, failures), aspirant: a
      };
    }
    const incompatMax = Math.round((meta.rules.rejectionChance || 0) / 10);
    const hiddenReject = a.compatible === false || (a.compatible === null && incompatMax > 0 && Number(incompatD10) <= incompatMax);
    if (hiddenReject) {
      a.compatible = false;
      a.status = "dead";
      return {
        ok: true, success: false, fatal: true, reason: "Генетическая несовместимость (отторжение первых трёх органов).",
        medTest, flTest, successes: 0, failures: Math.max(1, failures), aspirant: a
      };
    }
    a.compatible = true;
  }

  // Чёрный Панцирь без Прогеноидов вызывает смертельное отторжение (стр. 487).
  if (op.requiresProgenoids && !a.completedOps.includes("op12_progenoids")) {
    return {
      ok: false,
      error: "По правилам DoomBC (стр. 487) Прогеноиды (#18) обязаны быть имплантированы ДО Чёрного Панциря (#19), иначе начнётся отторжение!",
      aspirant: a
    };
  }

  let fatal = false;
  let note = "";
  if (combinedSuccess) {
    if (!a.completedOps.includes(op.id)) a.completedOps.push(op.id);
    if (op.id === "op1_core" && !anesthesiaPass) {
      a.disorders = (a.disorders || 0) + 1;
      note = "Операция успешна, но болевой шок (без наркоза) нанёс психическую травму (+1 расстройство).";
    }
    // Проверяем готовность к выпуску (пройден Чёрный Панцирь и базовый фундамент).
    if (a.completedOps.includes("op13_carapace")) {
      a.status = "ready";
    } else if (a.status === "screening") {
      a.status = "active";
    }
  } else {
    a.failedOps.push({ opId: op.id, failures, ts: Date.now() });
    if (op.id === "op7_susan") {
      if (!a.lostOrgans.includes("susan")) a.lostOrgans.push("susan");
      note = "Сус-ан Мембрана уничтожена без шанса спасти (стр. 487).";
    }
    // Смертельный исход при критическом провале на жизненно важных органах (1–3, 4–5, 6, 12, 14–15).
    const lethalOps = new Set(["op1_core", "op2_blood", "op3_catalepsean", "op7_susan", "op9_filter"]);
    if ((medTest.critFail || flTest.critFail) && lethalOps.has(op.id)) {
      fatal = true;
      a.status = "dead";
      note = `Критический провал на операции «${op.name}» — аспирант погиб на операционном столе.`;
    } else if (op.id === "op3_catalepsean" && failures >= 2) {
      a.statPenalties.int -= 1;
      a.statPenalties.per -= 1;
      a.statPenalties.wp  -= 1;
      note = "Травма мозга при установке Каталептического Узла (−1 I, P, W).";
    } else {
      note = op.failText;
    }
  }

  return { ok: true, success: combinedSuccess, fatal, reason: note, medTest, flTest, successes, failures, aspirant: a };
}

/**
 * Ускоренный единый протокол: Раптор-Формула (стр. 488) или Еретические био-чаны.
 */
export function applyFastProtocol(aspirant, {
  medRoll, medThreshold, medUnnatural = 0,
  flRoll, flThreshold, flUnnatural = 0,
  rejectD10 = 10
} = {}) {
  const a = {
    ...aspirant,
    completedOps: [...(aspirant.completedOps || [])],
    statPenalties: { ...(aspirant.statPenalties || { int: 0, fel: 0, wp: 0, per: 0, t: 0 }) }
  };
  const proto = ASCENSION_PROTOCOLS[a.protocol] || ASCENSION_PROTOCOLS.raptor;
  const meta = getLineageMeta(a.lineage);
  const medTest = evalTest(medRoll, medThreshold, { unnatural: medUnnatural });
  const flTest  = evalTest(flRoll, flThreshold, { unnatural: flUnnatural });
  const opsSuccess = medTest.success && flTest.success;

  if (!opsSuccess) {
    a.status = "dead";
    return {
      ok: true, success: false, fatal: true, rejected: false,
      reason: `Провал ускоренной операции (${proto.label}) — аспирант погиб.`,
      medTest, flTest, aspirant: a
    };
  }

  // Проверка постоперационного отторжения (Раптор: 30%, у Железных Воинов 0%!).
  const effRejectPct = meta.rules.rejectionChance === 0 ? 0 : (proto.rejectionChance ?? 30);
  const rejectThreshold = Math.round(effRejectPct / 10);
  if (rejectThreshold > 0 && Number(rejectD10) <= rejectThreshold) {
    a.status = "dead";
    return {
      ok: true, success: false, fatal: true, rejected: true,
      reason: `Операция прошла чисто, но наступил синдром отторжения (${effRejectPct}%: выпало ${rejectD10} на 1d10). Органы можно спасти тестом Medicae−60.`,
      medTest, flTest, aspirant: a
    };
  }

  // Успех! Применяем перманентные штрафы протокола (Раптор: −5 I, −5 F, −10 W) и открываем выпуск.
  for (const [k, v] of Object.entries(proto.statPenalties || {})) {
    a.statPenalties[k] = (Number(a.statPenalties[k]) || 0) + v;
  }
  a.completedOps = IMPLANT_OPERATIONS.filter(o => !o.primarisOnly).map(o => o.id);
  a.status = "ready";
  return {
    ok: true, success: true, fatal: false, rejected: false,
    reason: `Ускоренное вознесение завершено (${proto.label}).`,
    medTest, flTest, aspirant: a
  };
}

/** Проводит сеанс гипно-индоктринации (освоение органа или промывка верности, стр. 486). */
export function applyHypnoSession(aspirant, targetId = "loyalty") {
  const a = { ...aspirant, hypnoDone: [...(aspirant.hypnoDone || [])] };
  if (targetId === "loyalty") {
    a.loyaltySessions = Math.min(10, (Number(a.loyaltySessions) || 0) + 1);
  } else if (HYPNO_TARGETS.some(t => t.id === targetId) && !a.hypnoDone.includes(targetId)) {
    a.hypnoDone.push(targetId);
  }
  return a;
}

/**
 * Когорта рекрутов: массовый отбор и вознесение партии кандидатов.
 * Возвращает подробную сводку (совместимые, выжившие братья, павшие, отбракованные).
 */
export function resolveCohortRun(cohort, {
  medThreshold = 60, flThreshold = 60, rng = Math.random
} = {}) {
  const c = { ...cohort };
  const meta = getLineageMeta(c.lineage);
  const proto = ASCENSION_PROTOCOLS[c.protocol] || ASCENSION_PROTOCOLS.classic;
  const total = Math.max(1, Math.floor(Number(c.recruits) || 10));
  const sets = Math.max(1, Math.floor(Number(c.geneSets) || total));
  const rejPct = meta.rules.rejectionChance === 0 ? 0
    : (proto.fastSingleTest ? (proto.rejectionChance ?? 30) : meta.rules.rejectionChance);

  // Шаг 1: Отсев по совместимости.
  let screenedPool = 0;
  let rejected = 0;
  for (let i = 0; i < total; i++) {
    if (rejPct > 0 && (rng() * 100) < rejPct) rejected++;
    else screenedPool++;
  }
  const implanted = Math.min(screenedPool, sets);

  // Шаг 2: Прогон имплантации (вероятность прохождения зависит от пределов Medicae и FL(AI)).
  const pMed = Math.max(0.05, Math.min(0.95, medThreshold / 100));
  const pFl  = Math.max(0.05, Math.min(0.95, flThreshold / 100));
  // Для 4 ключевых опасных этапов или единого сложного теста (отсев rejPct уже выполнен на Шаге 1):
  const passChance = proto.fastSingleTest
    ? (pMed * pFl)
    : Math.pow(pMed * pFl, 2.2);

  let survived = 0;
  let died = 0;
  let salvagedOrgans = 0;
  for (let i = 0; i < implanted; i++) {
    if (rng() <= passChance) survived++;
    else {
      died++;
      // Попытка спасти комплект органов (упрощённо: 25% шанс спасти приличный комплект).
      if (rng() < Math.max(0.05, (medThreshold - 60) / 100)) salvagedOrgans++;
    }
  }

  c.status = "completed";
  c.results = {
    total, sets, rejected, implanted, survived, died,
    unusedSets: Math.max(0, sets - implanted),
    salvagedSets: salvagedOrgans,
    passPct: Math.round(passChance * 100),
    ts: Date.now()
  };
  return c;
}

/**
 * Ферма Геносемени (стр. 488):
 * 10-летний цикл удвоения прогеноидов (источник: farm / R 2, выдержка: 10–15 лет / Poor.Q).
 */
export function harvestGeneFarm(farm, { rollVal, threshold, unnatural = 0 } = {}) {
  const f = { ...farm };
  const seeds = Math.max(1, Math.floor(Number(f.seedsIn) || 1));
  const test = evalTest(rollVal, threshold, { unnatural });
  let produced = 0;
  if (test.critSuccess) produced = seeds * 2;
  else if (test.success) produced = Math.max(seeds, Math.round(seeds * (1.5 + Math.min(0.5, test.deg * 0.1))));
  else if (test.critFail) produced = 0;
  else produced = Math.max(0, Math.floor(seeds * 0.75));

  f.cyclesDone = (Number(f.cyclesDone) || 0) + 1;
  f.lastYield = produced;
  f.status = "harvested";
  return {
    farm: f,
    test,
    produced,
    batchSpec: produced > 0 ? {
      lineage: f.lineage,
      secondaryLineage: f.secondaryLineage || "",
      kind: "progenoid",
      generation: f.generation || "firstborn",
      source: "farm",
      maturity: "10-15",
      purity: f.purity || "stable",
      qty: produced,
      note: `Ферма Геносемени (цикл #${f.cyclesDone})`
    } : null
  };
}

/**
 * Сборка данных для создания полноценного Актора-Астартес из завершившего вознесение аспиранта.
 */
export function buildAstartesActorData(aspirant, { shipName = "", alignment = "loyalist" } = {}) {
  const meta = getLineageMeta(aspirant.lineage);
  const secMeta = aspirant.secondaryLineage ? getLineageMeta(aspirant.secondaryLineage) : null;
  const proto = ASCENSION_PROTOCOLS[aspirant.protocol] || ASCENSION_PROTOCOLS.classic;
  const isPrimaris = !!proto.primaris;
  const raceDef = RACES.astartes || {};
  const subDef = isPrimaris ? SUBRACE_DATA.primaris : null;
  const pen = aspirant.statPenalties || {};

  const characteristics = {};
  for (const [k, baseVal] of Object.entries(raceDef.chars || {
    ws: 30, bs: 30, s: 30, t: 30, ag: 30, int: 30, per: 30, wp: 30, fel: 30, inf: 19
  })) {
    // Модификаторы характеристик линии легиона (meta.muts.val) автоматически применяются производными
    // данными персонажа через physiology(actor), поэтому в base кладём только штрафы протокола/операций.
    const valMod = Number(pen[k]) || 0;
    characteristics[k] = { base: Math.max(10, baseVal + valMod) };
  }

  const lostSet = new Set(Array.isArray(aspirant.lostOrgans) ? aspirant.lostOrgans : []);
  if (proto.isPseudo) {
    for (const o of calcPseudoAstartesSummary(aspirant.age).offOrgans) lostSet.add(o);
  }

  const items = [];
  for (const tr of (raceDef.traits || [])) {
    items.push({
      name: tr.name, type: "trait",
      system: {
        benefit: tr.benefit || "",
        rating: tr.rating || 0,
        hasRating: !!tr.hasRating,
        effects: tr.effects || {},
        source: "Астартес (Апотекарион)"
      }
    });
  }
  if (isPrimaris && subDef?.traits) {
    for (const tr of subDef.traits) {
      items.push({
        name: tr.name, type: "trait",
        system: { benefit: tr.benefit || "", hasRating: false, effects: tr.effects || {}, source: "Примарис" }
      });
    }
  }
  if (meta.legion) {
    const gsText = meta.chapter ? meta.chapter.geneseed : meta.legion.geneseed;
    const culText = meta.chapter ? meta.chapter.culture : meta.legion.culture;
    const curText = meta.chapter ? meta.chapter.curse : meta.legion.curse;
    items.push({
      name: `Геносемя: ${meta.label}`, type: "trait",
      system: { benefit: gsText || "", source: "Легион" }
    });
    if (culText) {
      items.push({ name: `Культура: ${meta.label}`, type: "trait", system: { benefit: culText, source: "Легион" } });
    }
    if (curText && !/^нет проклятья/i.test(curText.trim())) {
      items.push({ name: `Проклятье: ${meta.label}`, type: "trait", system: { benefit: curText, source: "Легион" } });
    }
  }
  if (secMeta?.legion) {
    items.push({
      name: `Химерное Геносемя: ${secMeta.label}`, type: "trait",
      system: { benefit: `Примесная линия: ${secMeta.chapter ? secMeta.chapter.geneseed : secMeta.legion.geneseed}`, source: "Апотекарион" }
    });
  }
  if (proto.key === "raptor") {
    items.push({
      name: "Новорождённый (Раптор-Формула)", type: "trait",
      system: { benefit: "Создан ускоренной Раптор-Формулой (стр. 488): перманентно −5 I, −5 F, −10 W; ветераны относятся с пренебрежением.", source: "Апотекарион" }
    });
  }
  if (proto.isPseudo) {
    const ps = calcPseudoAstartesSummary(aspirant.age);
    items.push({
      name: `Псевдо-Астартес (${aspirant.age} лет)`, type: "trait",
      system: {
        benefit: `Взрослая имплантация (стр. 488): ${ps.notes.join("; ")}.`,
        effects: ps.unDrop > 0 ? { charBonuses: [{ stat: "s", value: -ps.unDrop }, { stat: "t", value: -ps.unDrop }] } : {},
        source: "Апотекарион"
      }
    });
  }
  for (const tName of (raceDef.talents || [])) {
    items.push({ name: tName, type: "talent", system: { source: "Астартес (Апотекарион)" } });
  }
  // Кислотный плевок Железы Бетчера, если орган работает.
  if (!lostSet.has("betcher") && !(meta.muts?.off || []).includes("betcher")) {
    items.push(betcherSpitData());
  }

  const baseWounds = 16 + (meta.muts?.wounds || 0) + (isPrimaris ? 2 : 0);
  const bioNote = [
    `Вознесён в Апотекарионе корабля${shipName ? ` «${shipName}»` : ""}.`,
    `Протокол: ${proto.label}. Линия: ${meta.label}${secMeta ? ` × ${secMeta.label}` : ""}.`,
    aspirant.loyaltySessions >= 10 ? "Гипно-индоктринация верности (10 сеансов, −60 сопротивление приказам)." : "",
    aspirant.notes || ""
  ].filter(Boolean).join("\n");

  return {
    name: aspirant.name || "Новый Боевой Брат",
    type: "character",
    img: "icons/svg/mystery-man.svg",
    system: {
      race: "astartes",
      subrace: isPrimaris ? "primaris" : "",
      alignment,
      characteristics,
      wounds: { value: baseWounds, max: baseWounds },
      corruption: { value: Math.max(0, Number(aspirant.corruption) || 0) },
      geneSeed: {
        legion: meta.legionId || "",
        chapter: meta.chapterId || "",
        lost: [...lostSet]
      },
      notes: bioNote
    },
    items
  };
}

// ═══════════════════════════════════════════════════════════════════════════
//  3. ОПЕРАЦИОННЫЙ СТОЛ (Рубикон Примарис, пересадка органов, прогеноиды)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Расчёт операции «Рубикон Примарис» (3 комбинированных теста Medicae−50 + FL(AI)−20):
 *  • Провал хотя бы одного этапа → смерть пациента.
 *  • Успех на всех 3 этапах → становится Примарис, но клиническая смерть (снимается ОС/ОБ — Чудесное Спасение / Божественная Защита).
 *  • Крит. успех на всех 3 этапах → становится Примарис без смерти!
 */
export function evaluateRubiconOperation(steps = []) {
  if (!Array.isArray(steps) || steps.length !== 3) {
    return { ok: false, error: "Нужно ровно 3 этапа Рубикона Примарис." };
  }
  const results = steps.map((s, idx) => {
    const med = evalTest(s.medRoll, s.medThreshold, { unnatural: s.medUnnatural || 0 });
    const fl  = evalTest(s.flRoll,  s.flThreshold,  { unnatural: s.flUnnatural  || 0 });
    const pass = med.success && fl.success;
    const crit = med.critSuccess && fl.critSuccess;
    return { stage: idx + 1, med, fl, pass, crit };
  });
  const allPass = results.every(r => r.pass);
  const allCrit = results.every(r => r.crit);
  const outcome = !allPass ? "dead" : (allCrit ? "primarisClean" : "primarisNeedsMiracle");
  return { ok: true, results, allPass, allCrit, outcome };
}

/**
 * Извлечение прогеноида с пациента на столе (стр. 485):
 *  • mode: "neck" (живой шейный, Medicae−30), "chest" (живой грудной, Medicae−50 + смерт. отторжение),
 *          "postmortem" (посмертный, Medicae+0, −10 за каждые сутки).
 */
export function evaluateProgenoidExtraction({
  mode = "postmortem",
  daysDead = 0,
  rollVal,
  baseMed = 40,
  facilityMed = 0,
  toolBonus = 0,
  reductorBonus = 0,
  extraMod = 0,
  unnatural = 0
} = {}) {
  const modeMod = mode === "neck" ? -30
    : mode === "chest" ? -50
    : -(Math.max(0, Math.floor(Number(daysDead) || 0)) * 10);
  // Для посмертного извлечения не обязателен апотекарион, но на столе он даёт свой бонус.
  const threshold = baseMed + facilityMed + toolBonus + reductorBonus + modeMod + extraMod;
  const test = evalTest(rollVal, threshold, { unnatural });
  const dmgFormula = !test.success && (mode === "neck" || mode === "chest") ? `${test.deg}d10 в T` : "";
  const chestDestabilize = mode === "chest";
  return { mode, modeMod, threshold, test, dmgFormula, chestDestabilize };
}
