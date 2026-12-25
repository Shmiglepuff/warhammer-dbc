// module/helpers/apothecarion/pipeline.mjs
// Конвейер Вознесения Апотекариона: именные аспиранты, операции, ускоренные протоколы, гипно, когорты, фермы, сборка Астартес.

import {
  PROGENOID_SOURCES,
  PROGENOID_MATURITY,
  PROGENOID_PURITY,
  IMPLANT_OPERATIONS,
  IMPLANT_OP_BY_ID,
  HYPNO_TARGETS,
  ASCENSION_PROTOCOLS,
  getLineageMeta,
  calcPseudoAstartesSummary,
  getOperationsForProtocol
} from "../../constants/ship-apothecarion.mjs";
import { RACES, SUBRACE_DATA } from "../../constants/races.mjs";
import { evalTest } from "../test.mjs";
import { betcherSpitData } from "../physiology.mjs";
import { makeId } from "./state-nodes.mjs";

export function createAspirant(opts = {}) {
  const lineage = String(opts.lineage || "XIII");
  const secondaryLineage = String(opts.secondaryLineage || "");
  const protocol = ASCENSION_PROTOCOLS[opts.protocol] ? opts.protocol : "classic";
  const proto = ASCENSION_PROTOCOLS[protocol];
  const meta = getLineageMeta(lineage);
  const secMeta = secondaryLineage ? getLineageMeta(secondaryLineage) : null;
  const defaultAge = proto.isPseudo ? 24 : 11;
  const age = Math.max(8, Math.min(60, Number(opts.age) || defaultAge));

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
    status: "screening",
    screened: false,
    compatible: null,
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

/** Генетический скрининг аспиранта (стр. 485). */
export function screenAspirant(aspirant, { rollVal, threshold, incompatD10, unnatural = 0 } = {}) {
  const a = { ...aspirant };
  const meta = getLineageMeta(a.lineage);
  const rejPct = meta.rules.rejectionChance;
  const incompatMax = Math.round(rejPct / 10);
  const test = evalTest(rollVal, threshold, { unnatural });
  const isIncompatible = incompatMax > 0 && Number(incompatD10) <= incompatMax;

  if (test.success) {
    a.screened = true;
    a.screenFailed = false;
    a.compatible = !isIncompatible;
    a.status = isIncompatible ? "rejected" : "active";
  } else {
    a.screened = true;
    a.screenFailed = true;
    a.compatible = !isIncompatible;
    a.status = "active";
  }
  return { aspirant: a, test, detected: test.success, incompatible: isIncompatible, rejPct };
}

/** Проведение одной хирургической операции (из 13 операций корбука + Примарис 1П). */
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
    if (a.completedOps.includes("op13_carapace")) {
      a.status = "ready";
    } else if (a.status === "screening") {
      a.status = "active";
    }
  } else {
    a.failedOps.push({ opId: op.id, failures, ts: Date.now() });
    if (op.id === "op7_susan") {
      if (!a.lostOrgans.includes("susan")) a.lostOrgans.push("susan");
    }
    const lethalOps = new Set(["op1_core", "op2_blood", "op3_catalepsean", "op7_susan", "op9_filter"]);
    if ((medTest.critFail || flTest.critFail) && lethalOps.has(op.id)) {
      fatal = true;
      a.status = "dead";
      note = `Критический провал на операции «${op.name}» — аспирант погиб на операционном столе.`;
      if (op.id === "op7_susan") note += " Сус-ан Мембрана уничтожена без шанса спасти (стр. 487).";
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

/** Ускоренный единый протокол: Раптор-Формула (стр. 488) или Еретические био-чаны. */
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

/** Когорта рекрутов: массовый отбор и вознесение партии кандидатов. */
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

  let screenedPool = 0;
  let rejected = 0;
  for (let i = 0; i < total; i++) {
    if (rejPct > 0 && (rng() * 100) < rejPct) rejected++;
    else screenedPool++;
  }
  const implanted = Math.min(screenedPool, sets);

  const pMed = Math.max(0.05, Math.min(0.95, medThreshold / 100));
  const pFl  = Math.max(0.05, Math.min(0.95, flThreshold / 100));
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

/** Ферма Геносемени (стр. 488): 10-летний цикл удвоения прогеноидов. */
export function harvestGeneFarm(farm, { rollVal, threshold, unnatural = 0 } = {}) {
  const f = { ...farm };
  const rawSeeds = Math.floor(Number(f.seedsIn) || 0);
  if (f.status === "destroyed" || rawSeeds <= 0) {
    return { farm: f, test: null, produced: 0, batchSpec: null, blocked: true };
  }
  const seeds = rawSeeds;
  const test = evalTest(rollVal, threshold, { unnatural });
  let produced;
  if (test.critSuccess) produced = seeds * 2;
  else if (test.success) produced = Math.max(seeds, Math.round(seeds * (1.5 + Math.min(0.5, test.deg * 0.1))));
  else if (test.critFail) produced = 0;
  else produced = Math.max(0, Math.floor(seeds * 0.75));

  f.cyclesDone = (Number(f.cyclesDone) || 0) + 1;
  f.lastYield = produced;
  if (test.critFail) {
    f.seedsIn = 0;
    f.status = "destroyed";
  } else {
    f.status = "harvested";
  }
  return {
    farm: f,
    test,
    produced,
    destroyed: !!test.critFail,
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

/** Сборка данных для создания полноценного Актора-Астартес из завершившего вознесение аспиранта. */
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
