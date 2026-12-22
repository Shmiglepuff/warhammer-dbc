// module/apps/protectorate/actions.mjs
// Мутирующие действия Протектората (единый async-mutex, проверка сохранения, откат при сбоях).

import { RESOURCE_TYPES, colonizeUpdate } from "../../constants/star-system.mjs";
import {
  COLONY_TIERS, nextColonyTier, buildSpecForCategory, EXTRACTIUM_BUILD,
  COLONIZE_COST, PACIFY_COST, SHIP_MAX_SUPPLIES
} from "../../constants/protectorate.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { esc } from "../../helpers/html.mjs";
import { mergeRoutesAndShips } from "../sector/atlas-store.mjs";
import { worldKey, worldMeta, NS, MAX_CYCLE_SNAPSHOTS, clamp, rid, hasExtractium, extractiumList, normalizeProtectorateState, collectEdictModifiers } from "./state.mjs";
import {
  computeAcquisitionTarget, resolveCycleTransition,
  computeShipResupplyCost, computeShipRepairCost,
  canAffordStockpile, deductStockpile
} from "./cycle-math.mjs";
import {
  invalidateProtectorateCache, getProtectorateState,
  saveProtectorateState, getLiveProtectorate
} from "./store.mjs";

let _lockTail = Promise.resolve();
let _cycleBusy = false;

/** Сериализует мутирующие операции Протектората (исключает гонки чтение → изменение → запись). */
export function withProtectorateLock(fn) {
  const run = _lockTail.then(() => fn());
  _lockTail = run.then(() => undefined, () => undefined);
  return run;
}

const cloneData = (v) => (globalThis.foundry?.utils?.deepClone ? foundry.utils.deepClone(v) : structuredClone(v));
const fmtNeed = (cost) => Object.entries(cost || {}).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} ${v}`).join(", ");

function gmLocked(warnMsg, fn) {
  if (!game.user?.isGM) {
    if (warnMsg) ui.notifications?.warn(warnMsg);
    return Promise.resolve(false);
  }
  return withProtectorateLock(fn);
}

async function rollbackStockpile(st, prevStockpile, restore, label, err, userMsg) {
  console.error(`warhammer-dbc | ${label} failed:`, err);
  if (restore) {
    st.stockpile = prevStockpile;
    try { await saveProtectorateState(st); } catch (rbErr) {
      console.error(`warhammer-dbc | ${label} rollback failed:`, rbErr);
    }
  }
  ui.notifications?.error?.(userMsg);
  return false;
}

async function deductAndApplyShipUpdate(st, cost, useSandbox, updateFn, label, errMsg) {
  const prevStockpile = cloneData(st.stockpile);
  if (!useSandbox) {
    st.stockpile = deductStockpile(st.stockpile, cost);
    if (!(await saveProtectorateState(st))) return false;
  }
  try {
    await updateFn();
    return true;
  } catch (err) {
    return rollbackStockpile(st, prevStockpile, !useSandbox, label, err, errMsg);
  }
}

function resolveCurrentWorldOrder(bodyId, st, atlasData = null, sysId = "") {
  const meta = worldMeta(st, sysId, bodyId);
  if (meta.order != null) return clamp(Math.round(Number(meta.order)), 0, 100);
  const snap = getLiveProtectorate(atlasData);
  const bodyView = snap.systems.flatMap(s => s.bodies).find(b => b.id === bodyId && (!sysId || b.sysId === sysId));
  if (bodyView) return bodyView.order;
  const mods = collectEdictModifiers(st);
  const tier = COLONY_TIERS[meta.tier || "colony"] || COLONY_TIERS.colony;
  return clamp(tier.orderBase + mods.orderBaseMod, 10, 95);
}

export function addDaysToCycle(days, { fromTravel = false, hours = 0 } = {}) {
  const whole = Math.max(0, Math.round(Number(days) || 0));
  const extra = fromTravel ? Math.max(0, Math.round(Number(hours) || 0)) : 0;
  if (!whole && !extra) return Promise.resolve(false);
  return gmLocked("", async () => {
    const st = getProtectorateState();
    if (fromTravel && st.trackTravelDays === false) return false;
    const total = (st.travelHours || 0) + extra;
    const n = whole + Math.floor(total / 24);
    st.travelHours = total % 24;
    st.daysInCycle += n;
    if (!(await saveProtectorateState(st))) return false;
    if (n && st.daysInCycle >= st.cycleDays) {
      ui.notifications?.info(`Протекторат: прошло ${st.daysInCycle} сут. — Стратегический цикл #${st.cycle} готов к завершению!`);
    }
    return extra ? n : true;
  });
}

export function adjustDaysInCycle(delta) {
  const d = Math.round(Number(delta) || 0);
  if (!d) return Promise.resolve(false);
  return gmLocked("", async () => {
    const st = getProtectorateState();
    const prev = Math.max(0, Math.round(Number(st.daysInCycle) || 0));
    const next = Math.max(0, prev + d);
    if (next === prev) return false;
    st.daysInCycle = next;
    if (!(await saveProtectorateState(st))) return false;
    if (d > 0 && st.daysInCycle >= st.cycleDays) {
      ui.notifications?.info(`Протекторат: прошло ${st.daysInCycle} сут. — Стратегический цикл #${st.cycle} готов к завершению!`);
    }
    return true;
  });
}

export function setDaysInCycle(days) {
  const raw = Number(days);
  if (!Number.isFinite(raw)) return Promise.resolve(false);
  const next = Math.max(0, Math.round(raw));
  return gmLocked("", async () => {
    const st = getProtectorateState();
    const prev = Math.max(0, Math.round(Number(st.daysInCycle) || 0));
    if (next === prev) return false;
    st.daysInCycle = next;
    if (!(await saveProtectorateState(st))) return false;
    if (next > prev && st.daysInCycle >= st.cycleDays) {
      ui.notifications?.info(`Протекторат: прошло ${st.daysInCycle} сут. — Стратегический цикл #${st.cycle} готов к завершению!`);
    }
    return true;
  });
}

export function setTrackTravelDays(enabled) {
  const next = Boolean(enabled);
  return gmLocked("", async () => {
    const st = getProtectorateState();
    st.trackTravelDays = next;
    return Boolean(await saveProtectorateState(st));
  });
}

export async function syncProfitFactorToActors(effectivePF) {
  if (!game.user?.isGM) return 0;
  const pf = Math.max(1, Math.round(Number(effectivePF) || 1));
  const rts = game.actors.filter(a => a.type === "character" && a.system?.isRogueTrader && Number(a.system.profitFactor) !== pf);
  if (!rts.length) return 0;
  if (typeof globalThis.Actor?.updateDocuments === "function") {
    await globalThis.Actor.updateDocuments(rts.map(a => ({ _id: a.id, "system.profitFactor": pf })));
  } else {
    for (const a of rts) await a.update({ "system.profitFactor": pf });
  }
  return rts.length;
}

function pushQueueEntry(st, cost, entry) {
  st.stockpile = deductStockpile(st.stockpile, cost);
  st.queues.push({ id: rid(), cost: { ...(cost || {}) }, ...entry });
}

async function applyCompletedBuilds(builds) {
  const applied = [];
  for (const b of builds) {
    const body = game.actors.get(b.sysId)?.items.get(b.bodyId);
    if (!body) continue;
    try {
      if (b.kind === "improvement" && b.payload?.imp) {
        const list = cloneData(body.system.improvements || []);
        const imp = cloneData(b.payload.imp);
        if (!imp.id) imp.id = rid();
        if (!list.some(x => x.id === imp.id)) {
          list.push(imp);
          await body.update({ "system.improvements": list });
          if (!body.system.improvements?.some(x => x.id === imp.id)) continue;
          applied.push({ queueId: b.id, sysId: b.sysId, bodyId: b.bodyId, kind: "improvement", impId: imp.id, impName: imp.name || "", label: b.label || imp.name || "" });
        }
      } else if (b.kind === "extractium" && (b.payload?.resKey || b.payload?.resourceKey)) {
        const rk = b.payload.resKey || b.payload.resourceKey;
        const cur = extractiumList(body.system.extractiums);
        if (!cur.includes(rk)) {
          cur.push(rk);
          await body.update({ "system.extractiums": cur });
          if (!extractiumList(body.system.extractiums).includes(rk)) continue;
          applied.push({ queueId: b.id, sysId: b.sysId, bodyId: b.bodyId, kind: "extractium", resKey: rk, label: b.label || rk });
        }
      }
    } catch (err) {
      console.error(`warhammer-dbc | Protectorate cycle build apply (${b.label}):`, err);
    }
  }
  return applied;
}

async function revertCompletedBuilds(appliedBuilds) {
  let reverted = 0;
  for (let i = (appliedBuilds?.length || 0) - 1; i >= 0; i--) {
    const b = appliedBuilds[i];
    const body = game.actors.get(b?.sysId)?.items.get(b?.bodyId);
    if (!body) continue;
    try {
      if (b.kind === "improvement") {
        const list = cloneData(body.system.improvements || []);
        let idx = b.impId ? list.findIndex(x => x.id === b.impId) : -1;
        if (!b.impId && b.impName) {
          const matches = list.filter(x => x?.name === b.impName);
          if (matches.length === 1) idx = list.indexOf(matches[0]);
        }
        if (idx >= 0) {
          list.splice(idx, 1);
          await body.update({ "system.improvements": list });
          reverted++;
        }
      } else if (b.kind === "extractium" && b.resKey) {
        const cur = extractiumList(body.system.extractiums);
        if (cur.includes(b.resKey)) {
          await body.update({ "system.extractiums": cur.filter(x => x !== b.resKey) });
          reverted++;
        }
      }
    } catch (err) {
      console.error(`warhammer-dbc | Protectorate cycle build revert (${b.label}):`, err);
    }
  }
  return reverted;
}

export async function executeProtectorateCycle({ advanceWorldTime = false, syncPF = true } = {}) {
  if (!game.user?.isGM) return null;
  if (_cycleBusy) { ui.notifications?.warn("Стратегический цикл уже выполняется — дождитесь завершения."); return null; }
  _cycleBusy = true;
  try {
    return await withProtectorateLock(async () => {
      const snap = getLiveProtectorate();
      const prevStateClean = cloneData({ ...snap.state, cycleSnapshots: [] });
      const prevSnapshots = cloneData(snap.state.cycleSnapshots || []);
      const res = resolveCycleTransition(snap, snap.state);
      const snapEntry = {
        id: rid(),
        cycle: res.summary.cycle,
        at: res.summary.at || Date.now(),
        prevState: prevStateClean,
        postStockpile: cloneData(res.nextState.stockpile),
        appliedBuilds: []
      };
      res.nextState.cycleSnapshots = [snapEntry, ...prevSnapshots].slice(0, MAX_CYCLE_SNAPSHOTS);
      if (!(await saveProtectorateState(res.nextState))) return null;
      const appliedBuilds = await applyCompletedBuilds(res.completedBuilds);
      const finished = new Set(appliedBuilds.map(b => b.queueId));
      const failed = res.completedBuilds.filter(b => b.kind === "tier"
        ? !game.actors.get(b.sysId)?.items.get(b.bodyId)
        : !finished.has(b.id));
      for (const task of failed) {
        // Keep paid work cancellable, with its original cost and task id.
        res.nextState.queues.push({ ...task, cyclesLeft: 1 });
        if (task.kind === "tier") {
          const key = worldKey(task.sysId, task.bodyId);
          if (prevStateClean.worlds[key]) res.nextState.worlds[key] = prevStateClean.worlds[key];
          else delete res.nextState.worlds[key];
        }
      }
      if (failed.length) {
        res.completedBuilds = res.completedBuilds.filter(b => !failed.includes(b));
        res.summary.completedCount = res.completedBuilds.length;
        res.summary.completedNames = res.completedBuilds.map(b => b.label);
        res.nextState.history[0] = res.summary;
        ui.notifications?.warn(`Осталось в очереди: ${failed.length}. Проверьте миры или отмените стройку для возврата ресурсов.`);
      }
      if (appliedBuilds.length || failed.length) {
        res.nextState.cycleSnapshots[0].appliedBuilds = appliedBuilds;
        await saveProtectorateState(res.nextState);
      }
      invalidateProtectorateCache();
      const newSnap = getLiveProtectorate();
      if (syncPF) await syncProfitFactorToActors(newSnap.pf.effective);
      if (advanceWorldTime && game.time?.advance) await game.time.advance(res.nextState.cycleDays * 86400);

      const dyn = game.settings.get(NS, "playerDynasty") || "Династия Вольного Торговца";
      const completedHtml = res.completedBuilds.length ? `<div><b>Завершено строительство:</b> ${res.completedBuilds.map(b => esc(b.label)).join(", ")}</div>` : "";
      const deficitHtml = res.deficits.length
        ? `<div class="bad"><b>Непокрытый дефицит:</b> ${res.deficits.map(d => `${esc(d.label)} (−${d.shortfall})`).join(", ")}</div>`
        : `<div style="color:var(--cs-muted)"><b>Снабжение:</b> все расходы покрыты без дефицита.</div>`;
      const crisisHtml = res.crisisCreated
        ? `<div class="bad"><b>Новый кризис (${esc(res.crisisCreated.sysName)}):</b> ${esc(res.crisisCreated.title)} — <em>${esc(res.crisisCreated.desc)}</em></div>`
        : `<div><b>Событие цикла (d100 = ${res.summary.eventRoll}):</b> ${esc(res.event.title)} — <em>${esc(res.event.desc)}</em></div>`;
      await ChatMessage.create({
        speaker: { alias: `Протекторат · ${dyn}` },
        content: `<div class="wh-chat-card sx-jump-card"><div class="wh-cc-head"><i class="fa-solid fa-crown"></i> Летопись цикла #${res.summary.cycle} · ${esc(dyn)}</div><div class="sx-jleg"><div><b>Фактор Прибыли:</b> ${newSnap.pf.effective} · <b>Средний Порядок:</b> ${newSnap.stats.avgOrder}% · <b>Оборона:</b> ${newSnap.stats.defenseTotal}</div>${deficitHtml}${completedHtml}${crisisHtml}</div></div>`
      });
      return { ...res, appliedBuilds, newSnap };
    });
  } finally {
    _cycleBusy = false;
  }
}

export async function rollbackProtectorateCycle({ syncPF = true, trimHistory = true } = {}) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Откатывать циклы Протектората может только Мастер.");
    return null;
  }
  if (_cycleBusy) { ui.notifications?.warn("Стратегический цикл сейчас выполняется — дождитесь завершения."); return null; }
  _cycleBusy = true;
  try {
    return await withProtectorateLock(async () => {
      const st = getProtectorateState();
      if (st.cycleSnapshots.length > 0) {
        const [latest, ...rest] = st.cycleSnapshots;
        if (latest.postStockpile && Object.entries(latest.postStockpile).some(([k, v]) => st.stockpile[k] !== v)) {
          ui.notifications?.warn("После расчёта цикла изменились склады. Откат отменён, чтобы сохранить последующие покупки.");
          return null;
        }
        const revertedBuilds = await revertCompletedBuilds(latest.appliedBuilds || []);
        const restored = normalizeProtectorateState({ ...latest.prevState, campaign: st.campaign, cycleSnapshots: rest });
        if (!(await saveProtectorateState(restored))) return null;
        invalidateProtectorateCache();
        const newSnap = getLiveProtectorate();
        if (syncPF) await syncProfitFactorToActors(newSnap.pf.effective);
        ui.notifications?.info(
          `Цикл #${latest.cycle} откачен — возвращено состояние на начало цикла #${restored.cycle}${revertedBuilds ? ` (отменено построек: ${revertedBuilds})` : ""}.`
        );
        return { mode: "snapshot", rolledBackCycle: latest.cycle, restoredCycle: restored.cycle, revertedBuilds, newSnap };
      }
      if (st.cycle > 1) {
        const targetCycle = st.cycle - 1;
        st.cycle = targetCycle;
        st.daysInCycle = 0;
        if (trimHistory && st.history.length && Number(st.history[0]?.cycle) === targetCycle) {
          st.history.shift();
        }
        if (!(await saveProtectorateState(st))) return null;
        invalidateProtectorateCache();
        const newSnap = getLiveProtectorate();
        if (syncPF) await syncProfitFactorToActors(newSnap.pf.effective);
        ui.notifications?.info(`Счётчик откачен до Цикла #${targetCycle} (цикл был завершён без снимка складов).`);
        return { mode: "counter", rolledBackCycle: targetCycle, restoredCycle: targetCycle, revertedBuilds: 0, newSnap };
      }
      ui.notifications?.warn("Откатывать нечего — Протекторат находится на Цикле #1.");
      return null;
    });
  } finally {
    _cycleBusy = false;
  }
}

export function clearProtectorateHistory() {
  return gmLocked("Очищать летопись Протектората может только Мастер.", async () => {
    const st = getProtectorateState();
    if (!st.history.length) return false;
    st.history = [];
    const saved = await saveProtectorateState(st);
    if (saved) ui.notifications?.info("Летопись циклов очищена.");
    return !!saved;
  });
}

export function deleteProtectorateHistoryEntry(index) {
  return gmLocked("Удалять записи летописи может только Мастер.", async () => {
    const st = getProtectorateState();
    const i = Math.round(Number(index));
    if (!Number.isInteger(i) || i < 0 || i >= st.history.length) return false;
    const [removed] = st.history.splice(i, 1);
    const saved = await saveProtectorateState(st);
    if (saved) ui.notifications?.info(`Запись «Цикл #${removed.cycle}» удалена из летописи.`);
    return !!saved;
  });
}

export async function performAcquisitionRoll(opts = {}) {
  const snap = getLiveProtectorate();
  const isGM = !!game.user?.isGM;
  const safeOpts = isGM ? opts : { ...opts, burnPf: 0, stockpileSteps: 0 };
  const calc = computeAcquisitionTarget(snap.pf.effective, safeOpts);
  const stockKey = safeOpts.stockpileKey || "plasteel";

  if (calc.stockpileCost > 0 && (snap.state.stockpile[stockKey] || 0) < calc.stockpileCost) {
    ui.notifications?.warn(`На складе недостаточно ресурса «${RESOURCE_TYPES[stockKey]?.label || stockKey}» (нужно ${calc.stockpileCost}).`);
    return null;
  }

  const roll = await new Roll("1d100").evaluate();
  const res = evalTest(roll.total, calc.target);

  if ((calc.burnPf > 0 || calc.stockpileCost > 0) && isGM) {
    const saved = await withProtectorateLock(async () => {
      const st = getProtectorateState();
      if (calc.burnPf > 0) st.pf.tempBurn += calc.burnPf;
      if (calc.stockpileCost > 0) st.stockpile[stockKey] = Math.max(0, (st.stockpile[stockKey] || 0) - calc.stockpileCost);
      return saveProtectorateState(st);
    });
    if (!saved) ui.notifications?.warn("Не удалось сохранить списание ФП/склада после теста Приобретения.");
  }

  const dyn = game.settings.get(NS, "playerDynasty") || "Династия";
  const itemLabel = opts.itemName ? esc(opts.itemName) : "Приобретение";
  const verdict = res.success
    ? `<b style="color:var(--wh-ok)">УСПЕХ (${res.deg} ст.${res.critSuccess ? " · КРИТ!" : ""})</b>`
    : `<b class="bad">ПРОВАЛ (${res.deg} ст.${res.critFail ? " · КРИТ!" : ""})</b>`;
  const modsHtml = calc.mods.map(m => `<li>${esc(m.label)}: <b>${m.val >= 0 ? "+" : ""}${m.val}</b></li>`).join("");

  await ChatMessage.create({
    speaker: { alias: `Тест ФП · ${dyn}` },
    rolls: [roll],
    content: `<div class="wh-chat-card sx-jump-card"><div class="wh-cc-head"><i class="fa-solid fa-coins"></i> Приобретение: ${itemLabel}</div><div class="sx-jleg"><div>Бросок <b>${roll.total}</b> против порога <b>${calc.target}</b> → ${verdict}</div><ul>${modsHtml}</ul>${calc.burnPf > 0 ? `<div><em>Временно сожжено −${calc.burnPf} ФП (восстанавливается по циклам).</em></div>` : ""}</div></div>`
  });
  return { roll, res, calc };
}

export function enqueueBuild(sysActor, bodyItem, { kind, label, cat = "", payload = {} }, { instant = false } = {}) {
  return gmLocked("Строительство и списание ресурсов складов Протектората выполняет Мастер.", async () => {
    const st = getProtectorateState();
    const useInstant = instant || st.sandboxMode;
    const spec = kind === "extractium" ? EXTRACTIUM_BUILD : buildSpecForCategory(cat);

    const normPayload = (kind === "extractium" && payload && !payload.resKey && payload.resourceKey)
      ? { ...payload, resKey: payload.resourceKey }
      : payload;
    const extResKey = normPayload?.resKey || "";

    if (kind === "extractium" && extResKey) {
      if (hasExtractium(bodyItem.system?.extractiums, extResKey)) {
        ui.notifications?.info(`${bodyItem.name}: экстракциум «${RESOURCE_TYPES[extResKey]?.label || extResKey}» уже установлен.`);
        return false;
      }
      if (st.queues.some(q => (!q.sysId || q.sysId === sysActor.id) && q.bodyId === bodyItem.id && q.kind === "extractium" && (q.payload?.resKey || q.payload?.resourceKey) === extResKey)) {
        ui.notifications?.warn(`${bodyItem.name}: экстракциум «${RESOURCE_TYPES[extResKey]?.label || extResKey}» уже в очереди строительства.`);
        return false;
      }
    }

    if (!useInstant) {
      if (kind === "improvement") {
        const w = getLiveProtectorate().systems.find(s => s.id === sysActor.id)?.bodies.find(b => b.id === bodyItem.id);
        const maxImps = w?.tier?.maxImps;
        if (Number.isFinite(maxImps)) {
          const total = (bodyItem.system?.improvements || []).length + st.queues.filter(q => (!q.sysId || q.sysId === sysActor.id) && q.bodyId === bodyItem.id && q.kind === "improvement").length;
          if (total >= maxImps) {
            ui.notifications?.warn(`${bodyItem.name}: достигнут лимит улучшений уровня «${w.tier.label}» (${total}/${maxImps}). Повысьте статус мира или включите «Песочницу».`);
            return false;
          }
        }
      }
      if (!canAffordStockpile(st.stockpile, spec.cost)) {
        ui.notifications?.warn(`Недостаточно ресурсов на складе (${fmtNeed(spec.cost)}). Включите «Песочницу» или накопите склады.`);
        return false;
      }
      pushQueueEntry(st, spec.cost, {
        sysId: sysActor.id, bodyId: bodyItem.id, kind, label, cat, payload: normPayload,
        cyclesLeft: spec.cycles, cyclesTotal: spec.cycles
      });
      if (!(await saveProtectorateState(st))) return false;
      ui.notifications?.info(`В очередь строительства: «${label}» (${spec.cycles} ц.).`);
      return true;
    }

    if (kind === "improvement" && normPayload.imp) {
      const list = cloneData(bodyItem.system.improvements || []);
      list.push(normPayload.imp);
      await bodyItem.update({ "system.improvements": list });
    } else if (kind === "extractium" && extResKey) {
      const cur = extractiumList(bodyItem.system.extractiums);
      if (!cur.includes(extResKey)) cur.push(extResKey);
      await bodyItem.update({ "system.extractiums": cur });
    }
    invalidateProtectorateCache();
    return true;
  });
}

export function upgradeColonyTier(sysActor, bodyItem, { instant = false } = {}) {
  return gmLocked("Повышение уровня колонии выполняет Мастер.", async () => {
    const w = getLiveProtectorate().systems.find(s => s.id === sysActor.id)?.bodies.find(b => b.id === bodyItem.id);
    if (!w) return false;
    const nextKey = nextColonyTier(w.tierKey);
    if (!nextKey) { ui.notifications?.info("Мир уже достиг максимального уровня развития."); return false; }
    const nextTier = COLONY_TIERS[nextKey];
    const st = getProtectorateState();
    const useInstant = instant || st.sandboxMode;

    if (!useInstant) {
      if (st.queues.some(q => (!q.sysId || q.sysId === sysActor.id) && q.bodyId === bodyItem.id && q.kind === "tier")) {
        ui.notifications?.warn(`${bodyItem.name}: повышение уровня колонии уже находится в очереди строительства.`);
        return false;
      }
      if (!canAffordStockpile(st.stockpile, nextTier.upgradeCost)) {
        ui.notifications?.warn(`Для статуса «${nextTier.label}» нужно на складах: ${fmtNeed(nextTier.upgradeCost)}.`);
        return false;
      }
      pushQueueEntry(st, nextTier.upgradeCost, {
        sysId: sysActor.id, bodyId: bodyItem.id, kind: "tier",
        label: `Повышение: ${bodyItem.name} → ${nextTier.label}`, cat: "infra",
        payload: { tier: nextKey }, cyclesLeft: 2, cyclesTotal: 2
      });
      if (!(await saveProtectorateState(st))) return false;
      ui.notifications?.info(`${bodyItem.name}: запущено повышение до «${nextTier.label}» (2 ц.).`);
      return true;
    }

    st.worlds[worldKey(sysActor.id, bodyItem.id)] = { ...worldMeta(st, sysActor.id, bodyItem.id), tier: nextKey };
    if (!(await saveProtectorateState(st))) return false;
    ui.notifications?.info(`${bodyItem.name} повышен до «${nextTier.label}».`);
    return true;
  });
}

export function pacifyWorld(bodyId, { instant = false, sysId = "" } = {}) {
  return gmLocked("Усмирение миров Протектората выполняет Мастер.", async () => {
    const st = getProtectorateState();
    if (!(instant || st.sandboxMode)) {
      if (!canAffordStockpile(st.stockpile, PACIFY_COST)) {
        ui.notifications?.warn(`Для усмирения нужно на складах: ${fmtNeed(PACIFY_COST)}.`);
        return false;
      }
      st.stockpile = deductStockpile(st.stockpile, PACIFY_COST);
    }
    const matches = getLiveProtectorate().systems.filter(s => s.bodies.some(b => b.id === bodyId));
    const owner = sysId || (matches.length === 1 ? matches[0].id : "");
    if (!owner && matches.length > 1) return false;
    const cur = resolveCurrentWorldOrder(bodyId, st, null, owner);
    const key = worldKey(owner, bodyId);
    st.worlds[key] = { ...worldMeta(st, owner, bodyId), order: clamp(cur + 15, 0, 100) };
    if (!(await saveProtectorateState(st))) return false;
    ui.notifications?.info(`Порядок на мире повышен до ${st.worlds[key].order}%.`);
    return true;
  });
}

export function colonizeBodyFromProtectorate(sysActor, bodyItem, { worldClass = "frontier", instant = false } = {}) {
  return gmLocked("Колонизацию миров из Протектората выполняет Мастер.", async () => {
    const st = getProtectorateState();
    const useInstant = instant || st.sandboxMode;
    if (!useInstant && !canAffordStockpile(st.stockpile, COLONIZE_COST)) {
      ui.notifications?.warn(`Для колонизации нужно на складах: ${fmtNeed(COLONIZE_COST)}.`);
      return false;
    }
    const prevStockpile = cloneData(st.stockpile);
    const key = worldKey(sysActor.id, bodyItem.id);
    const hadWorld = Object.prototype.hasOwnProperty.call(st.worlds, key);
    const prevWorld = hadWorld ? cloneData(st.worlds[key]) : null;
    const dyn = game.settings.get(NS, "playerDynasty") || "";
    const patch = colonizeUpdate(bodyItem.system, { faction: "rogueTrader", worldClass, dynasty: dyn });

    if (!useInstant) st.stockpile = deductStockpile(st.stockpile, COLONIZE_COST);
    st.worlds[worldKey(sysActor.id, bodyItem.id)] = { ...worldMeta(st, sysActor.id, bodyItem.id), tier: "outpost", order: 65 };
    if (!(await saveProtectorateState(st))) {
      ui.notifications?.error?.(`Не удалось сохранить склад Протектората при колонизации «${bodyItem.name}».`);
      return false;
    }
    try {
      await bodyItem.update(patch);
      invalidateProtectorateCache();
    } catch (err) {
      if (hadWorld) st.worlds[key] = prevWorld;
      else delete st.worlds[key];
      return rollbackStockpile(st, prevStockpile, true, "colonizeBodyFromProtectorate", err,
        `Ошибка колонизации «${bodyItem.name}» — состояние склада восстановлено.`);
    }
    ui.notifications?.info(`Основан аванпост на ${bodyItem.name}!`);
    return true;
  });
}

export function resolveProtectorateCrisis(crisisId, optionKey, atlasData = null) {
  return gmLocked("Разрешение кризисов Протектората выполняет Мастер.", async () => {
    const st = getProtectorateState();
    const idx = st.crises.findIndex(c => c.id === crisisId);
    if (idx < 0) return false;
    const cr = st.crises[idx];
    const opt = (cr.options || []).find(o => o.key === optionKey);
    if (!opt) return false;

    if (opt.requiresShip && !st.sandboxMode) {
      const shipsMap = mergeRoutesAndShips(atlasData || game.settings.get(NS, "sectorAtlas") || {}).ships || {};
      const excl = new Set(Array.isArray(st.excludedShips) ? st.excludedShips : []);
      const hasShip = game.actors.some(a => {
        if (a.type !== "ship" || a.system?.shipRelation !== "player" || excl.has(a.id)) return false;
        const entry = shipsMap[a.id];
        if (!entry || entry.inWarp) return false;
        return cr.sysId ? (entry.sys === cr.sysId) : Boolean(entry.sys);
      });
      if (!hasShip) {
        ui.notifications?.warn(cr.sysId
          ? `Для этого действия в системе «${cr.sysName}» должен находиться корабль Династии (вне варпа).`
          : "Для этого действия нужен хотя бы один активный корабль Династии на карте (вне варпа).");
        return false;
      }
    }
    if (!st.sandboxMode && !canAffordStockpile(st.stockpile, opt.cost)) {
      ui.notifications?.warn(`Недостаточно ресурсов на складах (${fmtNeed(opt.cost)}).`);
      return false;
    }

    if (!st.sandboxMode) st.stockpile = deductStockpile(st.stockpile, opt.cost);
    if (opt.reward?.stockpile) {
      for (const [k, v] of Object.entries(opt.reward.stockpile)) {
        if (k in st.stockpile) st.stockpile[k] = Math.max(0, st.stockpile[k] + v);
      }
    }
    if (opt.reward?.pfEarned) st.pf.earned += opt.reward.pfEarned;
    if (opt.reward?.pfTempBonus) st.pf.tempBonus += opt.reward.pfTempBonus;
    if (opt.reward?.orderDelta && cr.bodyId) {
      const cur = resolveCurrentWorldOrder(cr.bodyId, st, atlasData, cr.sysId);
      st.worlds[worldKey(cr.sysId, cr.bodyId)] = { ...worldMeta(st, cr.sysId, cr.bodyId), order: clamp(cur + opt.reward.orderDelta, 0, 100) };
    }

    st.crises.splice(idx, 1);
    st.history = [{
      cycle: st.cycle, at: Date.now(),
      eventTitle: `Кризис решён: ${cr.title}`, eventKind: "resolved",
      crisisTarget: cr.sysName, note: opt.note || opt.label
    }, ...st.history].slice(0, 24);
    if (!(await saveProtectorateState(st))) return false;
    ui.notifications?.info(`Кризис «${cr.title}» улажен: ${opt.note || opt.label}`);
    return true;
  });
}

export function resupplyShipAtProtectorate(shipActor, sysActor, wantMonths = null) {
  if (!shipActor || !sysActor?.system?.inProtectorate) return Promise.resolve(false);
  return gmLocked("Снабжение корабля со складов Протектората выполняет Мастер.", async () => {
    const st = getProtectorateState(), useSandbox = !!st.sandboxMode;
    const maxSupplies = Number(shipActor.system?.derived?.supplies?.max) || Number(shipActor.system?.supplies?.max) || SHIP_MAX_SUPPLIES;
    const curSupplies = shipActor.system?.derived?.supplies?.value ?? (Number(shipActor.system?.supplies?.value) || 0);
    const calc = computeShipResupplyCost(curSupplies, wantMonths, maxSupplies);
    if (calc.months <= 0) { ui.notifications?.info(`${shipActor.name}: припасы уже полны (${maxSupplies} мес.).`); return false; }
    if (!useSandbox && !canAffordStockpile(st.stockpile, calc.cost)) {
      ui.notifications?.warn(`На складах недостаточно Провизии (нужно ${calc.cost.provisions}).`);
      return false;
    }
    const nextVal = curSupplies + calc.months;
    if (!(await deductAndApplyShipUpdate(st, calc.cost, useSandbox, () => shipActor.update({ "system.supplies.value": nextVal }),
      "resupplyShipAtProtectorate", `Не удалось пополнить припасы «${shipActor.name}» — склад восстановлен.`))) return false;
    ui.notifications?.info(`${shipActor.name}: пополнено +${calc.months} мес. припасов (теперь ${nextVal} мес.).`);
    return true;
  });
}

export function repairShipAtProtectorate(shipActor, sysActor, wantPoints = null) {
  if (!shipActor || !sysActor?.system?.inProtectorate) return Promise.resolve(false);
  return gmLocked("Ремонт корабля со складов Протектората выполняет Мастер.", async () => {
    const snap = getLiveProtectorate();
    const hasShipyard = !!snap.systems.find(s => s.id === sysActor.id)?.bodies.some(b => b.hasShipyard);
    const hullMax = Number(shipActor.system?.derived?.hullIntegrityMax) || Number(shipActor.system?.hullIntegrity?.max) || 0;
    const calc = computeShipRepairCost(shipActor.system?.hullIntegrity?.value, hullMax, wantPoints,
      { hasShipyard, repairDiscount: snap.mods.repairDiscount });
    if (calc.points <= 0) { ui.notifications?.info(`${shipActor.name}: корпус не требует ремонта.`); return false; }
    const st = getProtectorateState(), useSandbox = !!st.sandboxMode;
    if (!useSandbox && !canAffordStockpile(st.stockpile, calc.cost)) {
      ui.notifications?.warn(`На складах недостаточно материалов для ремонта (${fmtNeed(calc.cost)}).`);
      return false;
    }
    const nextVal = Math.min(hullMax, (Number(shipActor.system?.hullIntegrity?.value) || 0) + calc.points);
    if (!(await deductAndApplyShipUpdate(st, calc.cost, useSandbox, () => shipActor.update({ "system.hullIntegrity.value": nextVal }),
      "repairShipAtProtectorate", `Не удалось отремонтировать «${shipActor.name}» — склад восстановлен.`))) return false;
    ui.notifications?.info(`${shipActor.name}: восстановлено +${calc.points} прочности корпуса${hasShipyard ? " (скидка верфи)" : ""}.`);
    return true;
  });
}
