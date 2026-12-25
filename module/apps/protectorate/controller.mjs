// module/apps/protectorate/controller.mjs
// Обработчики кликов, изменений полей и сабмита форм вкладки «Протекторат».

import { worldKey, worldMeta } from "./state.mjs";
import { RESOURCE_TYPES } from "../../constants/star-system.mjs";
import {
  WARRANT_AGES, pickProtectorateEvent, CONTRACT_STYLES, CONTRACT_STATUSES, clampStanding,
  defaultProtectorateState, DYNASTY_RENOWN, DYNASTY_CREEDS, DYNASTY_LEGACY_KINDS,
  LINEAGE_STATUSES, HEIRLOOM_CATEGORIES, HEIRLOOM_STATUSES
} from "../../constants/protectorate.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { esc } from "../../helpers/html.mjs";
import { getVisibleFactions } from "../relations/store.mjs";
import { purgeActorFromEnvelope } from "../sector/atlas-store.mjs";
import { NS, RES_KEYS, extractiumList, canManageProtectorate } from "./state.mjs";
import {
  getLiveProtectorate, getProtectorateState, saveProtectorateState, invalidateProtectorateCache
} from "./store.mjs";
import {
  adjustDaysInCycle, setDaysInCycle, setTrackTravelDays,
  executeProtectorateCycle, rollbackProtectorateCycle,
  clearProtectorateHistory, deleteProtectorateHistoryEntry,
  enqueueBuild, upgradeColonyTier, pacifyWorld,
  resolveProtectorateCrisis, resupplyShipAtProtectorate, repairShipAtProtectorate,
  syncProfitFactorToActors
} from "./actions.mjs";
import {
  openAcquisitionDialog, openBuildImprovementDialog, openWorldMetaDialog,
  openStockpileDialog, openColonizeDialog,
  openEditImprovementDialog, openTitheDialog
} from "./dialogs.mjs";
import {
  openHandcraftedContractDialog,
  openContractReaderDialog,
  openDiplomacyDialog,
  openCrisisEditorDialog,
  openCustomEventDialog,
  postLoreCardToChat
} from "./dialogs-lore.mjs";
import {
  openDynastyProfileDialog,
  openDynastyLegacyDialog,
  openDynastyLineageDialog,
  openDynastyHeirloomDialog
} from "./dialogs-dynasty.mjs";
import { handleCampaignAction, handleCampaignFieldChange, wireCampaignRetinueDrag } from "../campaign/controller.mjs";

export { wireCampaignRetinueDrag };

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

  if (await handleCampaignAction(act, btn, D, hooks)) return;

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

    case "days-delta": {
      if (!game.user.isGM) return;
      await adjustDaysInCycle(Number(btn.dataset.d) || 0);
      render(); return;
    }

    case "toggle-travel-days": {
      if (!game.user.isGM) return;
      const st = getProtectorateState();
      const next = !st.trackTravelDays;
      await setTrackTravelDays(next);
      ui.notifications?.info(next
        ? "Учёт дней перелётов в Протекторате включён (межпланетные и варп-перелёты)."
        : "Учёт дней перелётов в Протекторате отключён (дни цикла меняются вручную).");
      render(); return;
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
      if (ev.crisis) {
        const st = getProtectorateState();
        const tgt = snap.systems.length ? snap.systems[Math.floor(Math.random() * snap.systems.length)] : null;
        const b = tgt ? (tgt.bodies.find(x => x.isColony) || tgt.bodies[0]) : null;
        st.crises.unshift({
          id: foundry.utils.randomID(), eventId: ev.id, title: ev.title, desc: ev.desc,
          sysId: tgt?.id || "", sysName: tgt?.name || "Весь Протекторат", bodyId: b?.id || "", bodyName: b?.name || "",
          severity: ev.crisis.severity, effect: foundry.utils.deepClone(ev.crisis.effect || {}),
          options: foundry.utils.deepClone(ev.crisis.options || []), startedCycle: st.cycle
        });
        await saveProtectorateState(st);
        ui.notifications.warn(`1d100 = ${roll}: новый кризис «${ev.title}» (${tgt ? `система ${tgt.name}` : "весь Протекторат"})!`);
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
            const cur = worldMeta(st, w.sysId, w.id).order ?? w.order;
            const nextOrder = Math.max(0, Math.min(100, cur + Number(ev.immediate.orderDelta || 0)));
            st.worlds[worldKey(w.sysId, w.id)] = { ...worldMeta(st, w.sysId, w.id), tier: w.permanentTier, order: nextOrder };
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
    case "pacify": if (isGM) { await pacifyWorld(btn.dataset.body, { sysId: btn.dataset.sys }); render(); } return;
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
    case "ship-exclude": {
      if (!isGM) return;
      const shipId = btn.dataset.ship;
      const sh = game.actors.get(shipId);
      if (!shipId || !sh) return;
      const purgeMapShip = async () => {
        const raw = game.settings.get(NS, "sectorAtlas") || {};
        const { changed, raw: nextRaw } = purgeActorFromEnvelope(raw, shipId, "ship");
        if (changed) await game.settings.set(NS, "sectorAtlas", nextRaw);
      };
      const addExcluded = async () => {
        const st = getProtectorateState();
        if (!st.excludedShips.includes(shipId)) st.excludedShips.push(shipId);
        await saveProtectorateState(st);
      };
      new WhDialog({
        title: `Убрать корабль — ${sh.name}`,
        content: `<p>Что сделать с кораблём <b>«${esc(sh.name)}»</b>?</p>
          <ul style="margin:6px 0 0 18px;font-size:12px;line-height:1.45">
            <li><b>Убрать из Протектората</b> — перестанет потреблять припасы/ресурсы Протектората (можно вернуть позже).</li>
            <li><b>Убрать и с карты</b> — исключить из Протектората и снять маркер со всех карт секторов.</li>
            <li><b>Удалить актёра</b> — безвозвратно удалить корабль из мира Foundry.</li>
          </ul>`,
        buttons: {
          protOnly: {
            icon: '<i class="fa-solid fa-eye-slash"></i>',
            label: "Из Протектората",
            callback: async () => {
              await addExcluded();
              ui.notifications?.info(`Корабль «${sh.name}» исключён из флота Протектората.`);
              render();
            }
          },
          protAndMap: {
            icon: '<i class="fa-solid fa-anchor-circle-xmark"></i>',
            label: "И с карты",
            callback: async () => {
              await addExcluded();
              await purgeMapShip();
              ui.notifications?.info(`Корабль «${sh.name}» убран из Протектората и снят с карты сектора.`);
              render();
            }
          },
          deleteActor: {
            icon: '<i class="fa-solid fa-trash"></i>',
            label: "Удалить актёра",
            callback: async () => {
              await purgeMapShip();
              const st = getProtectorateState();
              st.excludedShips = st.excludedShips.filter(x => x !== shipId);
              await saveProtectorateState(st);
              await sh.delete();
              invalidateProtectorateCache();
              ui.notifications?.info(`Актёр корабля «${sh.name}» удалён из мира.`);
              render();
            }
          },
          cancel: { label: "Отмена" }
        },
        default: "protOnly"
      }, { width: 520, classes: ["warhammer-dbc", "wh-sx-dlg"] }).render(true);
      return;
    }
    case "ship-restore": {
      if (!isGM) return;
      const shipId = btn.dataset.ship;
      const st = getProtectorateState();
      st.excludedShips = (st.excludedShips || []).filter(x => x !== shipId);
      await saveProtectorateState(st);
      ui.notifications?.info("Корабль возвращён во флот Протектората.");
      render(); return;
    }
    case "prot-disable": {
      if (!isGM) return;
      const st = getProtectorateState();
      st.enabled = false;
      await saveProtectorateState(st);
      D.tab = "map";
      if (D.overlay === "protectorate") D.overlay = "normal";
      ui.notifications?.info("Протекторат скрыт. Вернуть его можно в «Редакторе карты → Правка».");
      render(); return;
    }
    case "prot-delete": {
      if (!isGM) return;
      const ok = await WhDialog.confirm({
        title: "Удалить Протекторат?",
        content: `<p>Все системы будут выведены из-под власти Протектората, а склады, Патент, дипломатия, контракты, кризисы и Летопись — <b>полностью очищены</b>.</p>
          <p>Вкладка «Протекторат» скроется с карты сектора. При желании вы сможете основать новый Протекторат в <b>«Редакторе карты → Правка»</b>.</p>`,
        defaultYes: false
      });
      if (!ok) return;
      const protSystems = game.actors.filter(a => a.type === "starSystem" && a.system?.inProtectorate);
      if (protSystems.length) {
        await Actor.updateDocuments(protSystems.map(a => ({ _id: a.id, "system.inProtectorate": false })));
      }
      await set("protectorateCapital", "");
      await set("protectorateContracts", []);
      await set("protectorateOtherCosts", {});
      await set("playerDynasty", "");
      await set("dynastyMotto", "");
      await saveProtectorateState({ ...defaultProtectorateState(), enabled: false });
      D.tab = "map";
      D.protSys = "";
      if (D.overlay === "protectorate") D.overlay = "normal";
      invalidateProtectorateCache();
      ui.notifications?.info("Протекторат полностью удалён и отключён.");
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

    case "contract-read": {
      const c = (game.settings.get(NS, "protectorateContracts") || []).find(x => x.id === btn.dataset.id);
      if (c) openContractReaderDialog(c, {
        isGM,
        onUpdated: () => { invalidateProtectorateCache(); render(); },
        onEdit: isGM ? (cur) => openHandcraftedContractDialog(cur, {
          factions: getVisibleFactions(game.user),
          onSave: () => { invalidateProtectorateCache(); render(); }
        }) : null
      });
      return;
    }
    case "contract-chat": {
      if (!isGM) return;
      const c = (game.settings.get(NS, "protectorateContracts") || []).find(x => x.id === btn.dataset.id);
      if (!c) return;
      const sty = CONTRACT_STYLES[c.style] || CONTRACT_STYLES.imperial;
      const cst = CONTRACT_STATUSES[c.status || "active"] || CONTRACT_STATUSES.active;
      const obls = (c.obligations || []).map(o => `<li>${o.done ? "☑" : "☐"} ${esc(o.text)}</li>`).join("");
      await postLoreCardToChat({
        icon: sty.icon, heading: sty.label, title: c.name || "Хартия",
        subtitle: [c.counterparty, c.sealDate, c.deadline].filter(Boolean).join(" · "),
        badge: cst.label, badgeColor: cst.color,
        bodyHtml: `${c.preamble ? `<div><em>«${esc(c.preamble)}»</em></div>` : ""}${c.clauses ? `<div style="white-space:pre-wrap;margin-top:4px">${esc(c.clauses)}</div>` : ""}${obls ? `<ul style="margin:5px 0 0 16px">${obls}</ul>` : ""}`,
        footerHtml: [c.gain ? `Выгоды: ${esc(c.gain)}` : "", c.breachPenalty ? `Кара за нарушение: ${esc(c.breachPenalty)}` : ""].filter(Boolean).join(" · ")
      });
      return;
    }
    case "contract-add": if (isGM) openHandcraftedContractDialog(null, { factions: getVisibleFactions(game.user), onSave: () => { invalidateProtectorateCache(); render(); } }); return;
    case "contract-edit": {
      if (!isGM) return;
      const c = (game.settings.get(NS, "protectorateContracts") || []).find(x => x.id === btn.dataset.id);
      if (c) openHandcraftedContractDialog(c, { factions: getVisibleFactions(game.user), onSave: () => { invalidateProtectorateCache(); render(); } });
      return;
    }
    case "contract-del": {
      if (!isGM) return;
      const ok = await WhDialog.confirm({ title: "Разорвать контракт?", content: "<p>Убрать контракт из списка протектората?</p>" });
      if (ok) { await set("protectorateContracts", (game.settings.get(NS, "protectorateContracts") || []).filter(c => c.id !== btn.dataset.id)); invalidateProtectorateCache(); render(); }
      return;
    }
    case "dip-add": {
      if (!isGM) return;
      const contracts = game.settings.get(NS, "protectorateContracts") || [];
      openDiplomacyDialog(null, { contracts, factions: getVisibleFactions(game.user), onSave: render });
      return;
    }
    case "dip-edit": {
      if (!isGM) return;
      const st = getProtectorateState();
      const d = (st.diplomacy || []).find(x => x.id === btn.dataset.id);
      const contracts = game.settings.get(NS, "protectorateContracts") || [];
      if (d) openDiplomacyDialog(d, { contracts, factions: getVisibleFactions(game.user), onSave: render });
      return;
    }
    case "dip-step": {
      if (!isGM) return;
      const st = getProtectorateState();
      const d = (st.diplomacy || []).find(x => x.id === btn.dataset.id);
      if (!d) return;
      d.standing = clampStanding((d.standing || 0) + (Number(btn.dataset.d) || 0));
      await saveProtectorateState(st);
      render(); return;
    }
    case "dip-del": {
      if (!isGM) return;
      const ok = await WhDialog.confirm({ title: "Удалить дипломатическую сторону?", content: "<p>Убрать эту фракцию из дипломатии Протектората?</p>" });
      if (!ok) return;
      const st = getProtectorateState();
      st.diplomacy = (st.diplomacy || []).filter(x => x.id !== btn.dataset.id);
      await saveProtectorateState(st);
      render(); return;
    }
    case "crisis-add": {
      if (!isGM) return;
      const snap = getLiveProtectorate(atlasData);
      const contracts = game.settings.get(NS, "protectorateContracts") || [];
      openCrisisEditorDialog(null, { snap, contracts, onSave: render });
      return;
    }
    case "crisis-edit": {
      if (!isGM) return;
      const st = getProtectorateState();
      const cr = (st.crises || []).find(x => x.id === btn.dataset.cid);
      if (!cr) return;
      const snap = getLiveProtectorate(atlasData);
      const contracts = game.settings.get(NS, "protectorateContracts") || [];
      openCrisisEditorDialog(cr, { snap, contracts, onSave: render });
      return;
    }
    case "crisis-chat": {
      if (!isGM) return;
      const st = getProtectorateState();
      const cr = (st.crises || []).find(x => x.id === btn.dataset.cid);
      if (!cr) return;
      await postLoreCardToChat({
        icon: "fa-triangle-exclamation", heading: "Тревога Протектората",
        title: cr.title,
        subtitle: [cr.sysName, cr.bodyName, cr.subtitle, cr.factionName].filter(Boolean).join(" · "),
        badge: cr.severity === "critical" ? "Критический" : (cr.severity === "high" ? "Высокий" : "Кризис"),
        badgeColor: cr.severity === "critical" ? "#e84848" : "#e09a52",
        bodyHtml: `<div style="white-space:pre-wrap">${esc(cr.desc || "")}</div>`,
        footerHtml: (cr.options || []).length ? `Пути решения: ${cr.options.map(o => esc(o.label)).join(" · ")}` : ""
      });
      return;
    }
    case "event-add": {
      if (!isGM) return;
      const snap = getLiveProtectorate(atlasData);
      openCustomEventDialog(null, { snap, onSave: render });
      return;
    }
    case "hist-edit": {
      if (!isGM) return;
      const idx = Number(btn.dataset.idx);
      const st = getProtectorateState();
      const entry = st.history[idx];
      if (!entry) return;
      openCustomEventDialog(entry, { entryIndex: idx, onSave: render });
      return;
    }
    case "hist-chat": {
      if (!isGM) return;
      const idx = Number(btn.dataset.idx);
      const st = getProtectorateState();
      const h = st.history[idx];
      if (!h) return;
      await postLoreCardToChat({
        icon: "fa-feather-pointed", heading: "Летопись Протектората",
        title: h.eventTitle || `Цикл #${h.cycle}`,
        subtitle: [h.dateLabel, `Цикл #${h.cycle}`, h.crisisTarget].filter(Boolean).join(" · "),
        bodyHtml: h.note ? `<div style="white-space:pre-wrap">${esc(h.note)}</div>` : ""
      });
      return;
    }
    case "dyn-profile-edit": {
      if (!isGM) return;
      openDynastyProfileDialog({ onSave: render });
      return;
    }
    case "dyn-chronicle-chat": {
      if (!isGM) return;
      const st = getProtectorateState();
      const d = st.dynasty || {};
      const dynName = game.settings.get(NS, "playerDynasty") || "Династия Вольного Торговца";
      const motto = game.settings.get(NS, "dynastyMotto") || "";
      const ren = DYNASTY_RENOWN[d.renown] || DYNASTY_RENOWN.respected;
      const crd = DYNASTY_CREEDS[d.creed] || DYNASTY_CREEDS.none;
      const facts = [
        d.founded ? `<b>Основана:</b> ${esc(d.founded)}` : "",
        d.homeworld ? `<b>Родовой мир:</b> ${esc(d.homeworld)}` : "",
        d.founder ? `<b>Основатель:</b> ${esc(d.founder)}` : "",
        d.currentHead ? `<b>Лорд-Капитан:</b> ${esc(d.currentHead)}` : "",
        d.heir ? `<b>Наследник:</b> ${esc(d.heir)}` : "",
        d.flagship ? `<b>Флагман:</b> ${esc(d.flagship)}` : ""
      ].filter(Boolean);
      await postLoreCardToChat({
        icon: "fa-crown",
        heading: "Хроника Династии",
        title: dynName,
        subtitle: [motto ? `«${motto}»` : "", crd.key !== "none" ? crd.label : ""].filter(Boolean).join(" · "),
        badge: ren.label,
        badgeColor: ren.color,
        bodyHtml: `${facts.length ? `<div style="margin-bottom:5px">${facts.join(" · ")}</div>` : ""}${d.history ? `<div style="white-space:pre-wrap">${esc(d.history)}</div>` : ""}`
      });
      return;
    }
    case "dyn-legacy-add": {
      if (!isGM) return;
      openDynastyLegacyDialog(null, { onSave: render });
      return;
    }
    case "dyn-legacy-edit": {
      if (!isGM) return;
      const st = getProtectorateState();
      const leg = (st.dynasty?.legacies || []).find(x => x.id === btn.dataset.id);
      if (leg) openDynastyLegacyDialog(leg, { onSave: render });
      return;
    }
    case "dyn-legacy-toggle": {
      if (!isGM) return;
      const st = getProtectorateState();
      const leg = (st.dynasty?.legacies || []).find(x => x.id === btn.dataset.id);
      if (!leg) return;
      leg.active = leg.active === false;
      await saveProtectorateState(st);
      render(); return;
    }
    case "dyn-legacy-del": {
      if (!isGM) return;
      const st = getProtectorateState();
      const leg = (st.dynasty?.legacies || []).find(x => x.id === btn.dataset.id);
      if (!leg) return;
      const ok = await WhDialog.confirm({ title: `Удалить веху «${leg.title}»?`, content: `<p>Убрать запись Наследия <b>«${esc(leg.title)}»</b> из хроник Династии?</p>` });
      if (!ok) return;
      st.dynasty.legacies = (st.dynasty.legacies || []).filter(x => x.id !== btn.dataset.id);
      await saveProtectorateState(st);
      render(); return;
    }
    case "dyn-legacy-chat": {
      if (!isGM) return;
      const st = getProtectorateState();
      const leg = (st.dynasty?.legacies || []).find(x => x.id === btn.dataset.id);
      if (!leg) return;
      const kd = DYNASTY_LEGACY_KINDS[leg.kind] || DYNASTY_LEGACY_KINDS.origin;
      await postLoreCardToChat({
        icon: kd.icon,
        heading: "Наследие Династии",
        title: leg.title,
        subtitle: [kd.label, leg.era].filter(Boolean).join(" · "),
        badge: leg.active === false ? "Угасло" : kd.label,
        badgeColor: kd.color,
        bodyHtml: leg.desc ? `<div style="white-space:pre-wrap">${esc(leg.desc)}</div>` : ""
      });
      return;
    }
    case "dyn-lineage-add": {
      if (!isGM) return;
      openDynastyLineageDialog(null, { onSave: render });
      return;
    }
    case "dyn-lineage-edit": {
      if (!isGM) return;
      const st = getProtectorateState();
      const m = (st.dynasty?.lineage || []).find(x => x.id === btn.dataset.id);
      if (m) openDynastyLineageDialog(m, { onSave: render });
      return;
    }
    case "dyn-lineage-move": {
      if (!isGM) return;
      const st = getProtectorateState();
      const list = Array.isArray(st.dynasty?.lineage) ? [...st.dynasty.lineage] : [];
      const idx = list.findIndex(x => x.id === btn.dataset.id);
      const step = Number(btn.dataset.d) || 0;
      const nxt = idx + step;
      if (idx < 0 || nxt < 0 || nxt >= list.length) return;
      [list[idx], list[nxt]] = [list[nxt], list[idx]];
      st.dynasty.lineage = list;
      await saveProtectorateState(st);
      render(); return;
    }
    case "dyn-lineage-del": {
      if (!isGM) return;
      const st = getProtectorateState();
      const m = (st.dynasty?.lineage || []).find(x => x.id === btn.dataset.id);
      if (!m) return;
      const ok = await WhDialog.confirm({ title: `Удалить «${m.name}» из родословной?`, content: `<p>Убрать запись <b>${esc(m.name)}</b> из Линии Крови Династии?</p>` });
      if (!ok) return;
      st.dynasty.lineage = (st.dynasty.lineage || []).filter(x => x.id !== btn.dataset.id);
      await saveProtectorateState(st);
      render(); return;
    }
    case "dyn-lineage-chat": {
      if (!isGM) return;
      const st = getProtectorateState();
      const m = (st.dynasty?.lineage || []).find(x => x.id === btn.dataset.id);
      if (!m) return;
      const stDef = LINEAGE_STATUSES[m.status] || LINEAGE_STATUSES.deceased;
      await postLoreCardToChat({
        icon: stDef.icon,
        heading: "Родословная Династии",
        title: `${m.name}${m.epithet ? ` ${m.epithet}` : ""}`,
        subtitle: [m.title, m.years].filter(Boolean).join(" · "),
        badge: stDef.label,
        badgeColor: stDef.color,
        bodyHtml: m.note ? `<div style="white-space:pre-wrap">${esc(m.note)}</div>` : ""
      });
      return;
    }
    case "dyn-heirloom-add": {
      if (!isGM) return;
      openDynastyHeirloomDialog(null, { onSave: render });
      return;
    }
    case "dyn-heirloom-edit": {
      if (!isGM) return;
      const st = getProtectorateState();
      const hr = (st.dynasty?.heirlooms || []).find(x => x.id === btn.dataset.id);
      if (hr) openDynastyHeirloomDialog(hr, { onSave: render });
      return;
    }
    case "dyn-heirloom-del": {
      if (!isGM) return;
      const st = getProtectorateState();
      const hr = (st.dynasty?.heirlooms || []).find(x => x.id === btn.dataset.id);
      if (!hr) return;
      const ok = await WhDialog.confirm({ title: `Удалить реликвию «${hr.name}»?`, content: `<p>Убрать <b>«${esc(hr.name)}»</b> из сокровищницы Династии?</p>` });
      if (!ok) return;
      st.dynasty.heirlooms = (st.dynasty.heirlooms || []).filter(x => x.id !== btn.dataset.id);
      await saveProtectorateState(st);
      render(); return;
    }
    case "dyn-heirloom-chat": {
      if (!isGM) return;
      const st = getProtectorateState();
      const hr = (st.dynasty?.heirlooms || []).find(x => x.id === btn.dataset.id);
      if (!hr) return;
      const cat = HEIRLOOM_CATEGORIES[hr.category] || HEIRLOOM_CATEGORIES.relic;
      const hst = HEIRLOOM_STATUSES[hr.status] || HEIRLOOM_STATUSES.held;
      await postLoreCardToChat({
        icon: cat.icon,
        heading: "Сокровищница Династии",
        title: hr.name,
        subtitle: [cat.label, hr.holder].filter(Boolean).join(" · "),
        badge: hst.label,
        badgeColor: hst.color,
        bodyHtml: hr.desc ? `<div style="white-space:pre-wrap">${esc(hr.desc)}</div>` : "",
        footerHtml: hr.pfMod ? `Влияние на Фактор Прибыли: <b>${hr.pfMod > 0 ? "+" : ""}${hr.pfMod}</b>${hst.active ? "" : " (неактивно)"}` : ""
      });
      return;
    }
    case "reg-del": if (isGM) { await set("regions", (game.settings.get(NS, "regions") || []).filter(x => x !== btn.dataset.v)); render(); } return;
    case "dyn-del": if (isGM) { await set("dynasties", (game.settings.get(NS, "dynasties") || []).filter(x => x !== btn.dataset.v)); render(); } return;
  }
}

export async function handleProtectorateFieldChange(target, render) {
  if (await handleCampaignFieldChange(target, render)) return true;
  const path = target.dataset.pfield;
  if (path && game.user.isGM) {
    if (path === "cycle.daysInCycle") {
      await setDaysInCycle(Number(target.value));
      render();
      return true;
    }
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
