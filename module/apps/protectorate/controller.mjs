// module/apps/protectorate/controller.mjs
// Обработчики кликов, изменений полей и сабмита форм вкладки «Протекторат».

import { RESOURCE_TYPES } from "../../constants/star-system.mjs";
import { WARRANT_AGES, pickProtectorateEvent } from "../../constants/protectorate.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { esc } from "../../helpers/html.mjs";
import { NS, RES_KEYS, extractiumList, canManageProtectorate } from "./state.mjs";
import {
  getLiveProtectorate, getProtectorateState, saveProtectorateState, invalidateProtectorateCache
} from "./store.mjs";
import {
  executeProtectorateCycle, rollbackProtectorateCycle,
  clearProtectorateHistory, deleteProtectorateHistoryEntry,
  enqueueBuild, upgradeColonyTier, pacifyWorld,
  resolveProtectorateCrisis, resupplyShipAtProtectorate, repairShipAtProtectorate,
  syncProfitFactorToActors
} from "./actions.mjs";
import {
  openAcquisitionDialog, openBuildImprovementDialog, openWorldMetaDialog,
  openStockpileDialog, openColonizeDialog, openContractDialog,
  openEditImprovementDialog, openTitheDialog
} from "./dialogs.mjs";

export async function handleProtectorateAction(act, btn, D, hooks) {
  const { render, openMapSystem, atlasData } = hooks;
  const isGM = !!game.user?.isGM;
  const set = (k, v) => {
    if (!isGM) {
      ui.notifications?.warn("Изменять настройки мира Протектората может только Мастер.");
      return Promise.resolve(null);
    }
    return game.settings.set(NS, k, v);
  };
  const sysActor = btn.dataset.sys ? game.actors.get(btn.dataset.sys) : null;
  const bodyItem = sysActor && btn.dataset.body ? sysActor.items.get(btn.dataset.body) : null;
  const canEditBody = isGM || (canManageProtectorate() && !!sysActor?.isOwner);

  switch (act) {
    case "ptab": D.protTab = btn.dataset.tab; render(); return;
    case "psys": D.protSys = btn.dataset.id || ""; render(); return;
    case "goto-crises": D.protTab = "crises"; render(); return;
    case "dyn-toggle": if (!isGM) return; D.protDynEdit = !D.protDynEdit; render(); return;
    case "goto": openMapSystem(btn.dataset.id); return;
    case "sys-sheet": game.actors.get(btn.dataset.id)?.sheet?.render(true); return;
    case "acq-roll": openAcquisitionDialog(atlasData); return;

    case "sync-pf": {
      if (!game.user.isGM) return;
      const snap = getLiveProtectorate(atlasData);
      const n = await syncProfitFactorToActors(snap.pf.effective);
      ui.notifications.info(n ? `ФП (${snap.pf.effective}) синхронизирован на ${n} лист(а) Вольных Торговцев.` : `ФП уже актуален (${snap.pf.effective}).`);
      return;
    }

    case "toggle-sandbox": {
      if (!game.user.isGM) return;
      const st = getProtectorateState();
      st.sandboxMode = !st.sandboxMode;
      await saveProtectorateState(st);
      ui.notifications.info(st.sandboxMode ? "Песочница Протектората включена (мгновенная постройка)." : "Стратегический режим Протектората (трата складов и очереди).");
      render(); return;
    }

    case "run-cycle": {
      if (!game.user.isGM) return;
      const snap = getLiveProtectorate(atlasData);
      const ok = await WhDialog.confirm({
        title: `Завершить Стратегический цикл #${snap.state.cycle}?`,
        content: `<p>Будет выполнен расчёт цикла #${snap.state.cycle}:</p>
          <ul>
            <li>Обновление Складов по нетто-балансу</li>
            <li>Продвижение очередей строительства (${snap.stats.activeQueues})</li>
            <li>Пересчёт Порядка миров и бросок <b>1d100 События</b></li>
            <li>Публикация Летописи в чат и синхронизация ФП</li>
          </ul>`
      });
      if (ok) { await executeProtectorateCycle({ advanceWorldTime: false, syncPF: true }); render(); }
      return;
    }

    case "rollback-cycle": {
      if (!game.user.isGM) return;
      const st = getProtectorateState();
      const latest = st.cycleSnapshots?.[0] || null;
      if (!latest && st.cycle <= 1) {
        ui.notifications?.warn("Откатывать нечего — Протекторат на Цикле #1.");
        return;
      }
      const title = latest
        ? `Откатить Стратегический цикл #${latest.cycle}?`
        : `Откатить счётчик до Цикла #${st.cycle - 1}?`;
      const buildsCount = latest?.appliedBuilds?.length || 0;
      const content = latest
        ? `<p>Протекторат вернётся к состоянию <b>до завершения цикла #${latest.cycle}</b>:</p>
          <ul>
            <li>Склады, Фактор Прибыли, Патент и Указы вернутся к снимку</li>
            <li>Миры, очереди строительства, кризисы и Летопись будут восстановлены</li>
            ${buildsCount ? `<li>Будут отменены завершённые в том цикле постройки (${buildsCount})</li>` : ""}
            <li>ФП будет синхронизирован с листами Вольных Торговцев</li>
          </ul>`
        : `<p>Цикл #${st.cycle - 1} был завершён до появления снимков состояния. Будет откачен только счётчик циклов (<b>#${st.cycle} → #${st.cycle - 1}</b>), сброшены сутки цикла и убрана верхняя запись Летописи за этот цикл (если совпадает).</p>`;
      const ok = await WhDialog.confirm({ title, content });
      if (ok) { await rollbackProtectorateCycle({ syncPF: true }); render(); }
      return;
    }

    case "hist-clear": {
      if (!game.user.isGM) return;
      const st = getProtectorateState();
      if (!st.history.length) return;
      const ok = await WhDialog.confirm({
        title: "Очистить Летопись циклов?",
        content: `<p>Будут удалены все записи Летописи (<b>${st.history.length}</b>). Текущий номер цикла, склады и миры Протектората не изменятся.</p>`
      });
      if (ok) { await clearProtectorateHistory(); render(); }
      return;
    }

    case "hist-del": {
      if (!game.user.isGM) return;
      const idx = Number(btn.dataset.idx);
      const st = getProtectorateState();
      const entry = st.history[idx];
      if (!entry) return;
      const ok = await WhDialog.confirm({
        title: `Удалить запись «Цикл #${entry.cycle}»?`,
        content: `<p>Запись <b>«Цикл #${entry.cycle}${entry.eventTitle ? ` — ${esc(entry.eventTitle)}` : ""}»</b> будет удалена из Летописи циклов.</p>`
      });
      if (ok) { await deleteProtectorateHistoryEntry(idx); render(); }
      return;
    }

    case "roll-event": {
      if (!game.user.isGM) return;
      const roll = Math.floor(Math.random() * 100) + 1;
      const ev = pickProtectorateEvent(roll);
      const snap = getLiveProtectorate(atlasData);
      if (ev.crisis && snap.systems.length) {
        const st = getProtectorateState();
        const tgt = snap.systems[Math.floor(Math.random() * snap.systems.length)];
        const b = tgt.bodies.find(x => x.isColony) || tgt.bodies[0];
        st.crises.unshift({
          id: foundry.utils.randomID(), eventId: ev.id, title: ev.title, desc: ev.desc,
          sysId: tgt.id, sysName: tgt.name, bodyId: b?.id || "", bodyName: b?.name || "",
          severity: ev.crisis.severity, effect: foundry.utils.deepClone(ev.crisis.effect || {}),
          options: foundry.utils.deepClone(ev.crisis.options || []), startedCycle: st.cycle
        });
        await saveProtectorateState(st);
        ui.notifications.warn(`1d100 = ${roll}: новый кризис «${ev.title}» в системе ${tgt.name}!`);
      } else if (ev.immediate) {
        const st = getProtectorateState();
        if (ev.immediate.stockpile) {
          for (const [k, v] of Object.entries(ev.immediate.stockpile)) {
            if (k in st.stockpile) st.stockpile[k] = Math.max(0, (Number(st.stockpile[k]) || 0) + Number(v || 0));
          }
        }
        if (ev.immediate.pfEarned) st.pf.earned += Number(ev.immediate.pfEarned) || 0;
        if (ev.immediate.pfTempBonus) st.pf.tempBonus += Number(ev.immediate.pfTempBonus) || 0;
        if (ev.immediate.orderDelta) {
          const allWorlds = snap.systems.flatMap(s => s.bodies.filter(b => b.isColony));
          for (const w of allWorlds) {
            const cur = st.worlds[w.id]?.order ?? w.order;
            const nextOrder = Math.max(0, Math.min(100, cur + Number(ev.immediate.orderDelta || 0)));
            st.worlds[w.id] = { ...(st.worlds[w.id] || {}), tier: st.worlds[w.id]?.tier || w.tierKey, order: nextOrder };
          }
        }
        st.history = [{
          cycle: st.cycle, at: Date.now(),
          eventTitle: ev.title, eventKind: ev.kind || "neutral", eventRoll: roll,
          note: ev.desc
        }, ...st.history].slice(0, 24);
        await saveProtectorateState(st);
        ui.notifications.info(`1d100 = ${roll}: ${ev.title} — ${ev.desc} (эффект применён)`);
      } else {
        ui.notifications.info(`1d100 = ${roll}: ${ev.title} — ${ev.desc}`);
      }
      render(); return;
    }

    case "crisis-resolve": {
      if (!isGM) { ui.notifications?.warn("Разрешать кризисы Протектората может только Мастер."); return; }
      await resolveProtectorateCrisis(btn.dataset.cid, btn.dataset.opt, atlasData);
      render(); return;
    }

    case "crest": {
      if (!isGM) return;
      const FP = foundry.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;
      new FP({ type: "image", current: game.settings.get(NS, "dynastyCrest") || "", callback: async p => { await set("dynastyCrest", p); render(); } }).browse();
      return;
    }

    case "w-priv": {
      if (!isGM) { ui.notifications?.warn("Изменять Патент может только Мастер."); return; }
      const st = getProtectorateState();
      const age = WARRANT_AGES[st.warrant.age] || WARRANT_AGES.millennial;
      const key = btn.dataset.key;
      const i = st.warrant.privileges.indexOf(key);
      if (i >= 0) st.warrant.privileges.splice(i, 1);
      else {
        if (st.warrant.privileges.length >= age.edictSlots) {
          ui.notifications.warn(`Возраст Патента допускает не более ${age.edictSlots} привилегий.`);
          return;
        }
        st.warrant.privileges.push(key);
      }
      await saveProtectorateState(st); render(); return;
    }

    case "w-obl": {
      if (!isGM) { ui.notifications?.warn("Изменять Патент может только Мастер."); return; }
      const st = getProtectorateState();
      const key = btn.dataset.key;
      const i = st.warrant.obligations.indexOf(key);
      if (i >= 0) st.warrant.obligations.splice(i, 1);
      else st.warrant.obligations.push(key);
      await saveProtectorateState(st); render(); return;
    }

    case "pf-delta": {
      if (!isGM) return;
      const st = getProtectorateState();
      st.pf.earned += Number(btn.dataset.d) || 0;
      await saveProtectorateState(st); render(); return;
    }

    case "extr": {
      if (!isGM || !bodyItem) return;
      const k = btn.dataset.res;
      const cur = extractiumList(bodyItem.system.extractiums);
      if (cur.includes(k)) {
        await bodyItem.update({ "system.extractiums": cur.filter(x => x !== k) });
        invalidateProtectorateCache();
      } else {
        await enqueueBuild(sysActor, bodyItem, {
          kind: "extractium", label: `Экстракциум: ${RESOURCE_TYPES[k]?.label || k} (${bodyItem.name})`,
          cat: "raw", payload: { resKey: k }
        });
      }
      render(); return;
    }

    case "imp-add": if (isGM && sysActor && bodyItem) openBuildImprovementDialog(sysActor, bodyItem, render); return;
    case "imp-edit": if (canEditBody && sysActor && bodyItem) { const imp = (bodyItem.system.improvements || []).find(i => i.id === btn.dataset.id); if (imp) openEditImprovementDialog(sysActor, bodyItem, imp, () => { invalidateProtectorateCache(); render(); }); } return;
    case "imp-del": if (canEditBody && bodyItem) {
      const list = (bodyItem.system.improvements || []).filter(i => i.id !== btn.dataset.id);
      await bodyItem.update({ "system.improvements": list });
      invalidateProtectorateCache(); render();
    } return;
    case "q-cancel": {
      if (!isGM) return;
      const st = getProtectorateState();
      const target = st.queues.find(q => q.id === btn.dataset.id);
      if (!target) return;
      st.queues = st.queues.filter(q => q.id !== target.id);
      if (target.cost && typeof target.cost === "object") {
        for (const [k, v] of Object.entries(target.cost)) {
          const amt = Math.max(0, Math.round(Number(v) || 0));
          if (amt > 0 && k in st.stockpile) st.stockpile[k] = (Number(st.stockpile[k]) || 0) + amt;
        }
      }
      await saveProtectorateState(st);
      ui.notifications?.info(`Строительство «${target.label}» отменено${target.cost ? ", ресурсы возвращены на склады" : ""}.`);
      render(); return;
    }
    case "tier-up": if (isGM && sysActor && bodyItem) { await upgradeColonyTier(sysActor, bodyItem); render(); } return;
    case "pacify": if (isGM) { await pacifyWorld(btn.dataset.body); render(); } return;
    case "world-meta": if (isGM && bodyItem) openWorldMetaDialog(bodyItem, render); return;
    case "colonize": if (isGM && sysActor && bodyItem) openColonizeDialog(sysActor, bodyItem, render); return;
    case "tithe": if (canEditBody && sysActor && bodyItem) openTitheDialog(sysActor, bodyItem, () => { invalidateProtectorateCache(); render(); }); return;
    case "capital": if (isGM && sysActor && bodyItem) { await set("protectorateCapital", `${sysActor.id}.${bodyItem.id}`); invalidateProtectorateCache(); render(); } return;
    case "stockpile-edit": if (isGM) openStockpileDialog(render); return;

    case "ship-resupply": {
      if (!isGM) { ui.notifications?.warn("Снабжение корабля со складов Протектората выполняет Мастер."); return; }
      const sh = game.actors.get(btn.dataset.ship);
      const sy = game.actors.get(btn.dataset.sys);
      await resupplyShipAtProtectorate(sh, sy);
      render(); return;
    }
    case "ship-repair": {
      if (!isGM) { ui.notifications?.warn("Ремонт корабля со складов Протектората выполняет Мастер."); return; }
      const sh = game.actors.get(btn.dataset.ship);
      const sy = game.actors.get(btn.dataset.sys);
      await repairShipAtProtectorate(sh, sy);
      render(); return;
    }

    case "add-sys": {
      if (!game.user.isGM) return;
      const sys = game.actors.get(btn.dataset.id);
      if (!sys) return;
      const own = { ...(sys.ownership || {}) };
      for (const u of game.users) if (!u.isGM && game.actors.some(c => c.type === "character" && c.testUserPermission(u, "OWNER") && c.system?.isRogueTrader)) own[u.id] = Math.max(own[u.id] || 0, 3);
      await sys.update({ "system.inProtectorate": true, ownership: own });
      invalidateProtectorateCache();
      ui.notifications.info(`${sys.name} принята в протекторат.`);
      render(); return;
    }
    case "rem-sys": {
      if (!game.user.isGM) return;
      const sys = game.actors.get(btn.dataset.id);
      if (!sys) return;
      await sys.update({ "system.inProtectorate": false });
      if ((game.settings.get(NS, "protectorateCapital") || "").startsWith(sys.id + ".")) await set("protectorateCapital", "");
      if (D.protSys === sys.id) D.protSys = "";
      invalidateProtectorateCache();
      render(); return;
    }

    case "contract-add": if (isGM) openContractDialog(null, () => { invalidateProtectorateCache(); render(); }); return;
    case "contract-edit": {
      if (!isGM) return;
      const c = (game.settings.get(NS, "protectorateContracts") || []).find(x => x.id === btn.dataset.id);
      if (c) openContractDialog(c, () => { invalidateProtectorateCache(); render(); });
      return;
    }
    case "contract-del": {
      if (!isGM) return;
      const ok = await WhDialog.confirm({ title: "Разорвать контракт?", content: "<p>Убрать контракт из списка протектората?</p>" });
      if (ok) { await set("protectorateContracts", (game.settings.get(NS, "protectorateContracts") || []).filter(c => c.id !== btn.dataset.id)); invalidateProtectorateCache(); render(); }
      return;
    }
    case "reg-del": if (isGM) { await set("regions", (game.settings.get(NS, "regions") || []).filter(x => x !== btn.dataset.v)); render(); } return;
    case "dyn-del": if (isGM) { await set("dynasties", (game.settings.get(NS, "dynasties") || []).filter(x => x !== btn.dataset.v)); render(); } return;
  }
}

export async function handleProtectorateFieldChange(target, render) {
  const path = target.dataset.pfield;
  if (path && game.user.isGM) {
    const st = getProtectorateState();
    const [sec, key] = path.split(".");
    if (sec === "warrant" && key) {
      st.warrant[key] = target.value;
      const maxSlots = (WARRANT_AGES[st.warrant.age] || WARRANT_AGES.millennial).edictSlots;
      if (st.warrant.privileges.length > maxSlots) st.warrant.privileges = st.warrant.privileges.slice(0, maxSlots);
    } else if (sec === "edicts" && key) {
      st.edicts[key] = target.value;
    }
    await saveProtectorateState(st);
    render();
    return true;
  }
  const bKey = target.dataset.pbool;
  if (bKey && game.user.isGM) {
    const st = getProtectorateState();
    st[bKey] = !!target.checked;
    await saveProtectorateState(st);
    render();
    return true;
  }
  return false;
}

export async function handleProtectorateSubmit(form, D, render) {
  const kind = form.dataset.pform;
  if (!kind || !game.user.isGM) return false;
  const set = (k, v) => game.settings.set(NS, k, v);
  if (kind === "dyn") {
    await set("playerDynasty", (form.elements.name?.value || "").trim());
    await set("dynastyMotto", (form.elements.motto?.value || "").trim());
    D.protDynEdit = false;
    render();
    return true;
  }
  if (kind === "costs") {
    const obj = {};
    for (const k of RES_KEYS) {
      const v = Math.max(0, Math.round(Number(form.elements[`c_${k}`]?.value) || 0));
      if (v > 0) obj[k] = v;
    }
    await set("protectorateOtherCosts", obj);
    invalidateProtectorateCache();
    ui.notifications.info("Прочие траты сохранены.");
    render();
    return true;
  }
  if (kind === "reg") {
    const v = (form.elements.v?.value || "").trim();
    const cur = game.settings.get(NS, "regions") || [];
    if (v && !cur.includes(v)) await set("regions", [...cur, v].sort((a, b) => a.localeCompare(b, "ru")));
    render();
    return true;
  }
  if (kind === "dyns") {
    const v = (form.elements.v?.value || "").trim();
    const cur = game.settings.get(NS, "dynasties") || [];
    if (v && !cur.includes(v)) await set("dynasties", [...cur, v].sort((a, b) => a.localeCompare(b, "ru")));
    render();
    return true;
  }
  return false;
}
