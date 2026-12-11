// module/sheets/ship/apothecarion-context.mjs
// Подготовка view-модели вкладки «АПОТЕКАРИОН» на листе корабля.
import {
  PROGENOID_KINDS,
  PROGENOID_GENERATIONS,
  PROGENOID_SOURCES,
  PROGENOID_MATURITY,
  PROGENOID_PURITY,
  ASCENSION_PROTOCOLS,
  HYPNO_TARGETS,
  GENE_ORGAN_BY_ID,
  getLineageMeta,
  getOperationsForProtocol,
  getProgenoidTradeStats,
  calcPseudoAstartesSummary,
  calcOperationModifiers
} from "../../constants/ship-apothecarion.mjs";
import {
  getApothecarionConfig,
  inspectShipApothecarion,
  resolveChiefApothecary,
  normalizeApothecarionState,
  buildBatchFromCargoItem
} from "../../helpers/ship-apothecarion.mjs";
import { physiology } from "../../helpers/physiology.mjs";

const FMT_SIGN = (n) => `${n >= 0 ? "+" : ""}${n}`;

/** Формирует контекст `context.hasApothecarion` и `context.apothecarion` для шаблона корабля. */
export function buildApothecarionContext(sheet, context) {
  const actor = sheet.actor;
  const config = getApothecarionConfig();
  const diag = inspectShipApothecarion(actor, config);

  context.hasApothecarion = diag.hasTab;
  if (!diag.hasTab) return context;

  const state = normalizeApothecarionState(actor.system?.apothecarion);
  const chief = resolveChiefApothecary(actor);

  // Предупреждения в общую ленту тревог шапки корабля (shx.alerts).
  if (context.shx?.alerts) {
    if (diag.stasisAlarm) {
      context.shx.alerts.push({
        cls: "crit", icon: "fa-snowflake",
        text: "Тревога стазиса",
        tip: "Апотекарион повреждён/обесточен: операции заблокированы, прогеноиды вне стазиса испортятся за 24 ч (стр. 485)."
      });
    }
    if (diag.warpRiskLevel >= 2) {
      context.shx.alerts.push({
        cls: "warn", icon: "fa-biohazard",
        text: "Варп-фон Апотекариона",
        tip: diag.warpRiskLabel
      });
    }
  }

  // Фильтры Генного Свода и активная подвкладка хранятся в памяти листа (не мутируют БД).
  const subtab = sheet._apoSubtab || "vault";
  const filters = sheet._apoFilters || { lineage: "", kind: "", purity: "" };

  let vaultTotalUnits = 0;
  let vaultProgenoids = 0;
  let vaultSets = 0;
  let vaultSingle = 0;
  const lineageCounts = new Map();

  const allVaultRows = state.vault.map(b => {
    const qty = Math.max(1, Number(b.qty) || 1);
    vaultTotalUnits += qty;
    if (b.kind === "progenoid") vaultProgenoids += qty;
    else if (b.kind === "organSet") vaultSets += qty;
    else vaultSingle += qty;

    const meta = getLineageMeta(b.lineage);
    const secMeta = b.secondaryLineage ? getLineageMeta(b.secondaryLineage) : null;
    const kindMeta = PROGENOID_KINDS[b.kind] || PROGENOID_KINDS.progenoid;
    const genMeta = PROGENOID_GENERATIONS[b.generation] || PROGENOID_GENERATIONS.firstborn;
    const purMeta = PROGENOID_PURITY[b.purity] || PROGENOID_PURITY.stable;
    const trade = getProgenoidTradeStats(b.source, b.maturity, b.generation);
    const organName = b.organId ? (GENE_ORGAN_BY_ID[b.organId]?.name || b.organId) : "";
    const missingNames = (b.missingOrgans || []).map(id => GENE_ORGAN_BY_ID[id]?.name || id);

    const legFilterKey = meta.legionId || "unknown";
    lineageCounts.set(legFilterKey, (lineageCounts.get(legFilterKey) || 0) + qty);

    const taintedBlocked = purMeta.tainted && !config.shipApothecarionHeresy && !chief.isConsortium && !diag.hasActiveBiologis;
    return {
      ...b,
      qty,
      lineageLabel: secMeta ? `${meta.label} × ${secMeta.label}` : meta.label,
      legionKey: legFilterKey,
      isChimeric: !!secMeta,
      isPrimaris: b.generation === "primaris",
      kindLabel: kindMeta.short,
      kindFull: kindMeta.label,
      kindIcon: kindMeta.icon,
      genLabel: genMeta.short,
      sourceLabel: trade.sourceLabel,
      rarity: trade.rarity,
      maturityLabel: PROGENOID_MATURITY[b.maturity]?.label || b.maturity,
      qualityLabel: trade.qualityLabel,
      purityLabel: purMeta.label,
      purityTone: purMeta.tone,
      purityModStr: FMT_SIGN(purMeta.mod),
      tainted: purMeta.tainted,
      taintedBlocked,
      organName,
      missingCount: missingNames.length,
      missingTip: missingNames.join(", "),
      canCultivate: diag.operational && b.kind === "progenoid" && !taintedBlocked,
      canClone: diag.operational && b.kind === "progenoid" && !taintedBlocked,
      canCleanse: diag.canCleanse && b.purity !== "exemplar",
      canAssess: diag.operational && !b.assessed
    };
  });

  const vaultRows = allVaultRows.filter(r => {
    if (filters.lineage && r.legionKey !== filters.lineage) return false;
    if (filters.kind && r.kind !== filters.kind) return false;
    if (filters.purity && r.purity !== filters.purity) return false;
    return true;
  });

  // Контейнеры геносемени, лежащие в Трюме корабля (можно загрузить обратно в Свод).
  const cargoContainers = actor.items
    .filter(i => i.type === "cargo" && !!buildBatchFromCargoItem(i))
    .map(i => ({ id: i.id, name: i.name, qty: Number(i.system?.quantity) || 1 }));

  // Конвейер именных аспирантов.
  const activeBeds = state.aspirants.filter(a => ["screening", "active", "ready"].includes(a.status)).length;
  const aspirants = state.aspirants.map(a => {
    const meta = getLineageMeta(a.lineage);
    const secMeta = a.secondaryLineage ? getLineageMeta(a.secondaryLineage) : null;
    const proto = ASCENSION_PROTOCOLS[a.protocol] || ASCENSION_PROTOCOLS.classic;
    const opsList = getOperationsForProtocol(a.protocol);
    const completed = new Set(a.completedOps || []);
    const lost = new Set(a.lostOrgans || []);
    const opsView = opsList.map(op => {
      const done = completed.has(op.id);
      const calc = calcOperationModifiers({
        op,
        protocolKey: a.protocol,
        age: a.age,
        facility: diag.facility,
        qualityMod: diag.qualityMod,
        purityKey: a.purity,
        maturityKey: a.maturity,
        lineageRules: meta.rules,
        chiefBonus: chief.toolBonus,
        taintedAllowedNoPenalty: chief.isConsortium
      });
      const baseMed = op.medStat === "ag" ? chief.medAg : chief.medInt;
      const medThr = baseMed + calc.medTotalMod;
      const flThr = chief.flAi + calc.flTotalMod;
      const lockedByProgenoid = !!op.requiresProgenoids && !completed.has("op12_progenoids");
      return {
        id: op.id, order: op.order, name: op.name, group: op.group,
        duration: op.duration, ageWindow: `${op.ageMin}–${op.ageMax}`,
        medStatLabel: op.medStat === "ag" ? "Medicae(A)" : "Medicae(I)",
        medThr, flThr,
        done, lockedByProgenoid,
        noAnesthesia: !!op.noAnesthesia,
        primarisOnly: !!op.primarisOnly,
        failText: op.failText
      };
    });
    const nextOp = opsView.find(o => !o.done && !o.lockedByProgenoid) || null;
    const doneCount = opsList.length ? opsView.filter(o => o.done).length : (a.status === "ready" || a.status === "graduated" ? 1 : 0);
    const totalCount = opsList.length || 1;
    const pct = Math.min(100, Math.round((doneCount / totalCount) * 100));
    const hypnoUnlocked = completed.has("op3_catalepsean") || proto.fastSingleTest;
    const hypnoView = HYPNO_TARGETS.map(h => ({
      ...h, done: (a.hypnoDone || []).includes(h.id)
    }));
    const pseudoInfo = proto.isPseudo ? calcPseudoAstartesSummary(a.age) : null;
    const statusMap = {
      screening: { label: "Отбор / Скрининг", cls: "st-screen" },
      active:    { label: "Имплантация",      cls: "st-active" },
      ready:     { label: "Готов к выпуску",  cls: "st-ready" },
      graduated: { label: "Боевой Брат",      cls: "st-done" },
      rejected:  { label: "Несовместим",      cls: "st-dead" },
      dead:      { label: "Погиб",            cls: "st-dead" }
    };
    const st = statusMap[a.status] || statusMap.active;
    const isAlive = !["dead", "rejected", "graduated"].includes(a.status);
    return {
      ...a,
      lineageLabel: secMeta ? `${meta.label} × ${secMeta.label}` : meta.label,
      lineageNotes: meta.rules.notes,
      protocolLabel: proto.label,
      protocolDesc: proto.desc,
      isFast: !!proto.fastSingleTest,
      isPrimaris: !!proto.primaris,
      isPseudo: !!proto.isPseudo,
      pseudoInfo,
      purityLabel: PROGENOID_PURITY[a.purity]?.label || a.purity,
      statusLabel: st.label,
      statusCls: st.cls,
      isAlive,
      isDead: a.status === "dead" || a.status === "rejected",
      isReady: a.status === "ready",
      isGraduated: a.status === "graduated",
      canScreen: diag.operational && isAlive && !a.screened && !a.screenFailed && !proto.fastSingleTest && !(a.completedOps?.length),
      needsCanisHelix: meta.rules.requiresCanisHelix && !a.canisHelixDone && isAlive,
      needsSarcophagus: meta.rules.sarcophagusYears > 0 && !a.sarcophagusDone && completed.has("op1_core") && isAlive,
      canSalvage: diag.operational && a.status === "dead" && !a.salvaged,
      ops: opsView,
      nextOp,
      doneCount,
      totalCount,
      pct,
      hypnoUnlocked,
      hypnoView,
      hypnoDoneCount: (a.hypnoDone || []).length,
      lostCount: lost.size,
      lostNames: [...lost].map(id => GENE_ORGAN_BY_ID[id]?.name || id).join(", ")
    };
  });

  // Когорты рекрутов и Фермы Геносемени.
  const cohorts = state.cohorts.map(c => {
    const meta = getLineageMeta(c.lineage);
    const proto = ASCENSION_PROTOCOLS[c.protocol] || ASCENSION_PROTOCOLS.classic;
    return {
      ...c,
      lineageLabel: meta.label,
      protocolLabel: proto.label,
      done: c.status === "completed"
    };
  });
  const farms = state.farms.map(f => {
    const meta = getLineageMeta(f.lineage);
    return {
      ...f,
      lineageLabel: meta.label,
      genLabel: PROGENOID_GENERATIONS[f.generation]?.short || "Перворожд.",
      purityLabel: PROGENOID_PURITY[f.purity]?.label || f.purity
    };
  });

  // Операционный Стол (пациент-Астартес).
  let patient = null;
  if (state.patientUuid) {
    let doc = null;
    try { doc = fromUuidSync(state.patientUuid); } catch (_e) {}
    const pActor = doc?.actor ?? doc;
    if (pActor) {
      const phys = physiology(pActor);
      const legKey = pActor.system?.geneSeed?.legion || "";
      const chKey  = pActor.system?.geneSeed?.chapter || "";
      const lineageStr = legKey ? (chKey ? `${legKey}:${chKey}` : legKey) : "unknown";
      const meta = getLineageMeta(lineageStr);
      const lostList = [...(phys.lost || [])].map(id => ({
        id, name: GENE_ORGAN_BY_ID[id]?.name || id
      }));
      patient = {
        uuid: state.patientUuid,
        id: pActor.id,
        name: pActor.name,
        img: pActor.img || "icons/svg/mystery-man.svg",
        isAstartes: phys.astartes,
        isPrimaris: phys.primaris,
        lineageKey: lineageStr,
        lineageLabel: meta.label,
        wounds: `${pActor.system?.wounds?.value ?? 0}/${pActor.system?.wounds?.max ?? 0}`,
        corruption: Number(pActor.system?.corruption?.value) || 0,
        lostOrgans: lostList,
        hasLostOrgans: lostList.length > 0,
        canRubicon: diag.operational && config.shipApothecarionPrimaris && phys.astartes && !phys.primaris,
        canChimericGraft: diag.operational && config.shipApothecarionHeresy && phys.astartes
      };
    }
  }

  // Журнал операций.
  const logRows = state.log.map(l => ({
    ...l,
    when: l.ts ? new Date(l.ts).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" }) : ""
  }));

  // Сводка доступных фильтров по легионам (только те, что есть в Своде).
  const vaultLineageFilterOpts = [...lineageCounts.entries()].map(([k, count]) => ({
    key: k, label: `${getLineageMeta(k).label} (${count})`, selected: filters.lineage === k
  }));

  context.apothecarion = {
    config,
    diag,
    chief,
    subtab,
    isVault: subtab === "vault",
    isAscension: subtab === "ascension",
    isSurgery: subtab === "surgery",
    isLog: subtab === "log",
    medCondStr: FMT_SIGN(diag.medCondMod),
    flCondStr:  FMT_SIGN(diag.flCondMod),
    bedsUsed: activeBeds,
    bedsOver: diag.bedsMax > 0 && activeBeds > diag.bedsMax,
    vault: {
      rows: vaultRows,
      totalAll: allVaultRows.length,
      totalUnits: vaultTotalUnits,
      progenoids: vaultProgenoids,
      sets: vaultSets,
      single: vaultSingle,
      cap: diag.vaultCap,
      over: vaultTotalUnits > diag.vaultCap,
      filters,
      lineageFilterOpts: vaultLineageFilterOpts,
      cargoContainers,
      hasCargoContainers: cargoContainers.length > 0
    },
    aspirants,
    cohorts,
    farms,
    patient,
    logRows,
    activeProtocolsSummary: Object.values(ASCENSION_PROTOCOLS)
      .filter(p => !p.settingKey || config[p.settingKey])
      .map(p => p.label)
      .join(" · ")
  };

  return context;
}
