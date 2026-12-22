// module/apps/downtime/execute.mjs
// Выполнение цикла Межсессионки / Варп-перелёта на живых актёрах Foundry и проектах Мастерской.

import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { fastLearnerPctFromActor } from "../../constants/fast-learner.mjs";
import { loadCraftProjects, patchCraftProject } from "../craft/store.mjs";
import {
  computeTransitSummary,
  resolveDowntimeAssignment,
  rollWarpTransitEvents,
  summarizeWarpEvents,
  buildDowntimeChatHtml
} from "./engine.mjs";
import { saveDowntimeState } from "./store.mjs";

function _skillVal(actor, key) {
  const sk = actor?.system?.skills?.[key];
  if (!sk) return null;
  const total = Number(sk.total ?? sk.value);
  return Number.isFinite(total) ? total : null;
}

export function listRetinueMembers() {
  try {
    const prot = globalThis.game?.settings?.get?.("warhammer-dbc", "protectorateState");
    const members = prot?.campaign?.retinue?.members;
    return Array.isArray(members) ? members.filter(m => m && m.name) : [];
  } catch {
    return [];
  }
}

export function buildActorSnapshot(asg, retinueMembers) {
  const actor = asg.actorId ? (globalThis.game?.actors?.get?.(asg.actorId) || null) : null;
  if (actor) {
    const sys = actor.system || {};
    return {
      actor,
      name: actor.name,
      woundsValue: Number(sys.wounds?.value) || 0,
      woundsMax: Number(sys.wounds?.max) || 0,
      critical: Number(sys.wounds?.critical) || 0,
      fatigue: Number(sys.fatigue?.value) || 0,
      toughnessBonus: Number(sys.characteristics?.t?.bonus) || 3,
      medicaeSkill: _skillVal(actor, "medicae") ?? 40,
      techUseSkill: _skillVal(actor, "techUse") ?? 40,
      craftSkill: _skillVal(actor, "techUse") ?? 45,
      inquirySkill: _skillVal(actor, "inquiry") ?? _skillVal(actor, "awareness") ?? 45,
      fastLearnerPct: Number(sys.experience?.fastLearnerPct ?? fastLearnerPctFromActor(actor)) || 0,
      hullValue: Number(sys.hullIntegrity?.value) || 0,
      hullMax: Number(sys.derived?.hullIntegrityMax) || Number(sys.hullIntegrity?.max) || 60,
      crewPop: Number(sys.crew?.population) || 0,
      morale: Number(sys.crew?.morale) || 0,
      moraleMax: Number(sys.crew?.moraleMax) || 100,
      structureValue: Number(sys.structure?.value) || 0,
      structureMax: Number(sys.structure?.max) || 0
    };
  }
  const ret = retinueMembers.find(m => m.id === asg.actorId || m.name === asg.actorName);
  if (ret) {
    return {
      actor: null,
      name: ret.name,
      loyalty: Number(ret.loyalty ?? 75),
      strength: Number(ret.strength ?? 5)
    };
  }
  return { actor: null, name: asg.actorName || "Исполнитель" };
}

// Foundry возвращает undefined также для обновлений без изменений.
async function updateIfChanged(actor, patch) {
  const differs = () => Object.entries(patch).some(([path, value]) =>
    path.split(".").reduce((o, key) => o?.[key], actor._source ?? actor) !== value);
  if (differs() && !await actor.update(patch) && differs()) throw Error("Изменения исполнителя отменены.");
}

async function _applyAssignmentToWorld(asg, res, actor) {
  if (actor && asg.kind === "training") {
    const total = Number(actor._source?.system?.experience?.total ?? actor.system?.experience?.total) || 0;
    await updateIfChanged(actor, { "system.experience.total": total + res.actorDeltas.xpDelta });
  }
  if (actor && asg.kind === "medicae") {
    const patch = {};
    const wMax = Number(actor.system?.wounds?.max) || 0;
    const wCur = Number(actor.system?.wounds?.value) || 0;
    if (wMax > 0 && res.actorDeltas.woundsDelta > 0) {
      patch["system.wounds.value"] = Math.min(wMax, wCur + res.actorDeltas.woundsDelta);
    }
    const fCur = Number(actor.system?.fatigue?.value) || 0;
    if (fCur > 0 && res.actorDeltas.fatigueDelta < 0) {
      patch["system.fatigue.value"] = Math.max(0, fCur + res.actorDeltas.fatigueDelta);
    }
    const cCur = Number(actor.system?.wounds?.critical) || 0;
    if (cCur > 0 && res.actorDeltas.criticalDelta < 0) {
      patch["system.wounds.critical"] = Math.max(0, cCur + res.actorDeltas.criticalDelta);
    }
    if (actor.system?.wounds && "firstAidUsed" in actor.system.wounds) {
      patch["system.wounds.firstAidUsed"] = false;
    }
    await updateIfChanged(actor, patch);
    return;
  }

  if (actor && asg.kind === "repair") {
    const patch = {};
    if (actor.type === "ship") {
      const hiMax = Number(actor.system?.derived?.hullIntegrityMax) || Number(actor.system?.hullIntegrity?.max) || 60;
      const hiCur = Number(actor.system?.hullIntegrity?.value) || 0;
      patch["system.hullIntegrity.value"] = Math.min(hiMax, hiCur + (res.actorDeltas.hullDelta || 0));
      const cpMax = Number(actor.system?.derived?.cpMax) || 100;
      const cpCur = Number(actor.system?.crew?.population) || 0;
      patch["system.crew.population"] = Math.min(cpMax, cpCur + (res.actorDeltas.crewDelta || 0));
      const mMax = Number(actor.system?.crew?.moraleMax) || 100;
      const mCur = Number(actor.system?.crew?.morale) || 0;
      patch["system.crew.morale"] = Math.min(mMax, mCur + (res.actorDeltas.moraleDelta || 0));
    } else if (actor.type === "vehicle") {
      const sMax = Number(actor.system?.structure?.max) || 0;
      const sCur = Number(actor.system?.structure?.value) || 0;
      if (sMax > 0) patch["system.structure.value"] = Math.min(sMax, sCur + (res.actorDeltas.structureDelta || 0));
    }
    await updateIfChanged(actor, patch);
    return;
  }

  if ((asg.kind === "craft" || asg.kind === "biolab") && asg.projectId) {
    const proj = loadCraftProjects().find(p => p.id === asg.projectId);
    if (!proj || (proj.mode === "bio") !== (asg.kind === "biolab")) throw Error("Проверьте тип проекта Мастерской.");
    if (asg.kind === "craft") {
      const curP = proj.project || { accumulated: 0, shifts: 0, fatigue: 0, log: [] };
      const gain = Number(res.metrics?.estimatedSuccesses) || 0;
      const nextLog = (curP.log || []).concat([{
        n: (curP.shifts || 0) + res.shifts,
        rv: res.roll,
        limit: Number(res.metrics?.skillTarget) || 45,
        dos: Number(res.metrics?.dos) || 0,
        gain
      }]).slice(-30);
      if (!await patchCraftProject(proj.id, {
        project: {
          accumulated: (curP.accumulated || 0) + gain,
          shifts: (curP.shifts || 0) + res.shifts,
          fatigue: (curP.fatigue || 0) + (Number(res.metrics?.fatigueGain) || 0),
          log: nextLog
        }
      })) throw Error("Не удалось записать смену.");
    } else {
      const addCycles = Number(res.metrics?.growthCyclesCompleted) || 1;
      const nextCycle = (proj.bioCycle || 0) + addCycles;
      const nextBioLog = (proj.bioLog || []).concat([{
        cycle: nextCycle,
        roll: res.roll,
        limit: Number(res.metrics?.skillTarget) || 45,
        dos: 0,
        outcome: String(res.metrics?.stabilityLabel || "цикл межсессионки"),
        quality: String(proj.bioTarget || "common")
      }]).slice(-50);
      if (!await patchCraftProject(proj.id, { bioCycle: nextCycle, bioLog: nextBioLog })) throw Error("Не удалось записать цикл.");
    }
  }
}

/** Выполняет цикл межсессионки / варп-перелёта (GM-only), применяет эффекты и публикует отчёт в чат. */
export async function executeDowntimeCycle(st) {
  const isWarp = st.mode === "warp";
  const activeList = st.assignments.filter(a => !a.done);
  const toRun = activeList;
  if (!toRun.length && st.assignments.length && !st.pendingTransit) {
    globalThis.ui?.notifications?.info?.("Все задания выполнены. Для повтора сбросьте отметки.");
    return { report: null, warpEvents: [], results: [] };
  }
  const retinue = listRetinueMembers();
  const ship = st.shipId ? (globalThis.game?.actors?.get?.(st.shipId) || null) : null;
  const summary = computeTransitSummary({
    days: st.days,
    warpTransit: isWarp,
    gellerActive: st.gellerActive,
    hasNavigator: st.hasNavigator,
    assignments: toRun
  });

  const results = [];
  for (const asg of toRun) {
    const snap = buildActorSnapshot(asg, retinue);
    const res = resolveDowntimeAssignment(asg, { days: st.days, actorSnapshot: snap });
    results.push(res);
    try {
      await _applyAssignmentToWorld(asg, res, snap.actor);
      asg.done = true;
    } catch (error) {
      // Уже применённые назначения не должны повторяться при следующем запуске.
      await saveDowntimeState(st);
      throw error;
    }
  }

  const warpEvents = isWarp
    ? rollWarpTransitEvents({ days: st.days, gellerActive: st.gellerActive, hasNavigator: st.hasNavigator })
    : [];
  const warpTotals = summarizeWarpEvents(warpEvents);

  if (ship && ship.type === "ship") {
    const shipPatch = {};
    const supCur = Number(ship.system?.supplies?.value) || 0;
    const supDelta = -(summary.suppliesUsed || 0) + (isWarp ? (warpTotals.suppliesDelta || 0) : 0);
    if (supDelta !== 0) shipPatch["system.supplies.value"] = Math.max(0, supCur + supDelta);
    if (isWarp) {
      if (warpTotals.hullDelta) {
        const hiMax = Number(ship.system?.derived?.hullIntegrityMax) || Number(ship.system?.hullIntegrity?.max) || 60;
        const hiCur = Number(ship.system?.hullIntegrity?.value) || 0;
        shipPatch["system.hullIntegrity.value"] = Math.max(0, Math.min(hiMax, hiCur + warpTotals.hullDelta));
      }
      if (warpTotals.moraleDelta) {
        const mMax = Number(ship.system?.crew?.moraleMax) || 100;
        const mCur = Number(ship.system?.crew?.morale) || 0;
        shipPatch["system.crew.morale"] = Math.max(0, Math.min(mMax, mCur + warpTotals.moraleDelta));
      }
      if (warpTotals.crewDelta) {
        const cpMax = Number(ship.system?.derived?.cpMax) || 100;
        const cpCur = Number(ship.system?.crew?.population) || 0;
        shipPatch["system.crew.population"] = Math.max(0, Math.min(cpMax, cpCur + warpTotals.crewDelta));
      }
    }
    try {
      await updateIfChanged(ship, shipPatch);
    } catch (error) {
      // Перезапуск должен завершить перелёт без повторного лечения и начисления XP.
      st.pendingTransit = true;
      await saveDowntimeState(st);
      throw error;
    }
  }

  delete st.pendingTransit;
  const report = {
    title: st.title,
    mode: st.mode,
    days: st.days,
    gellerActive: st.gellerActive,
    hasNavigator: st.hasNavigator,
    shipId: ship?.id || "",
    shipName: ship?.name || "",
    totalShifts: summary.totalShifts,
    suppliesUsed: summary.suppliesUsed,
    results,
    warpEvents
  };

  const now = new Date();
  const dateLabel = `${String(now.getDate()).padStart(2, "0")}.${String(now.getMonth() + 1).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const runIds = new Set(toRun.map(a => a.id));
  st.assignments = st.assignments.map(a => (runIds.has(a.id) ? { ...a, done: true } : a));
  st.history = [{
    id: `dh-${globalThis.foundry?.utils?.randomID?.(8) || Date.now().toString(36)}`,
    at: Date.now(),
    dateLabel,
    title: st.title,
    mode: st.mode,
    days: st.days,
    shipId: ship?.id || "",
    shipName: ship?.name || "",
    totalShifts: summary.totalShifts,
    suppliesUsed: summary.suppliesUsed,
    assignmentsCount: results.length,
    warpEventsCount: warpEvents.length,
    worstSeverity: isWarp ? warpTotals.worstSeverity : "calm",
    summary: results.slice(0, 3).map(r => `${r.actorName}: ${r.activityLabel}`).join(" · ") || (isWarp ? `Событий Варпа: ${warpEvents.length}` : "Свободный цикл")
  }, ...st.history].slice(0, 30);

  await saveDowntimeState(st);

  if (globalThis.ChatMessage?.create) {
    await globalThis.ChatMessage.create(applyChatMode({
      speaker: globalThis.ChatMessage.getSpeaker({ actor: ship || undefined, alias: isWarp ? "Варп-Перелёт" : "Межсессионка" }),
      content: buildDowntimeChatHtml(report)
    }, chatMode()));
  }
  return { report, warpEvents, results };
}
