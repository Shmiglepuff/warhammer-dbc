// module/helpers/apothecarion/state-nodes.mjs
// Диагностика узлов Корабельного Апотекариона, резолв Главного Апотекария,
// нормализация состояния, летопись и валидация химерной спайки.

import {
  APOTHECARION_FACILITY_TIERS,
  APOTHECARION_QUALITY_MODS
} from "../../constants/ship-apothecarion.mjs";
import { isShipNodeDown } from "../../constants/ship.mjs";
import { SKILL_RANKS } from "../../constants/characteristics.mjs";
import { unnaturalRating } from "../test.mjs";

export const NS = "warhammer-dbc";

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

export function makeId(prefix = "apo") {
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
