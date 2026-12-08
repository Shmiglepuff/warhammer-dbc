// module/apps/protectorate/actions.mjs
// Мутирующие действия Протектората (цикл с re-entrancy lock, очереди без дублей, порядок, кризисы, флот).

import { RESOURCE_TYPES, colonizeUpdate } from "../../constants/star-system.mjs";
import {
  COLONY_TIERS, nextColonyTier, buildSpecForCategory, EXTRACTIUM_BUILD,
  COLONIZE_COST, PACIFY_COST, SHIP_MAX_SUPPLIES
} from "../../constants/protectorate.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { esc } from "../../helpers/html.mjs";
import { mergeRoutesAndShips } from "../sector/atlas-store.mjs";
import { NS, clamp, rid, hasExtractium, extractiumList, collectEdictModifiers } from "./state.mjs";
import {
  computeAcquisitionTarget, resolveCycleTransition,
  computeShipResupplyCost, computeShipRepairCost,
  canAffordStockpile, deductStockpile
} from "./cycle-math.mjs";
import {
  invalidateProtectorateCache, getProtectorateState,
  saveProtectorateState, getLiveProtectorate
} from "./store.mjs";

function resolveCurrentWorldOrder(bodyId, st, atlasData = null) {
  if (st.worlds?.[bodyId]?.order != null) {
    return clamp(Math.round(Number(st.worlds[bodyId].order)), 0, 100);
  }
  const snap = getLiveProtectorate(atlasData);
  const bodyView = snap.systems.flatMap(s => s.bodies).find(b => b.id === bodyId);
  if (bodyView) return bodyView.order;
  const mods = collectEdictModifiers(st);
  const tierKey = st.worlds?.[bodyId]?.tier || "colony";
  const tier = COLONY_TIERS[tierKey] || COLONY_TIERS.colony;
  return clamp(tier.orderBase + mods.orderBaseMod, 10, 95);
}

export async function addDaysToCycle(days) {
  const n = Math.max(0, Math.round(Number(days) || 0));
  if (!n || !game.user?.isGM) return;
  const st = getProtectorateState();
  st.daysInCycle += n;
  await saveProtectorateState(st);
  if (st.daysInCycle >= st.cycleDays) {
    ui.notifications?.info(`Протекторат: прошло ${st.daysInCycle} сут. — Стратегический цикл #${st.cycle} готов к завершению!`);
  }
}

export async function syncProfitFactorToActors(effectivePF) {
  if (!game.user?.isGM) return 0;
  const pf = Math.max(1, Math.round(Number(effectivePF) || 1));
  const rts = game.actors.filter(a => a.type === "character" && a.system?.isRogueTrader);
  let count = 0;
  for (const a of rts) {
    if (Number(a.system.profitFactor) !== pf) {
      await a.update({ "system.profitFactor": pf });
      count++;
    }
  }
  return count;
}

let _cycleBusy = false;

export async function executeProtectorateCycle({ advanceWorldTime = false, syncPF = true } = {}) {
  if (!game.user?.isGM) return null;
  if (_cycleBusy) {
    ui.notifications?.warn("Стратегический цикл уже выполняется — дождитесь завершения.");
    return null;
  }
  _cycleBusy = true;
  try {
    const snap = getLiveProtectorate();
    const res = resolveCycleTransition(snap, snap.state);

    // Сохраняем новое состояние (в т.ч. очищенные очереди и новый номер цикла) ДО мутаций предметов,
    // чтобы при ошибке записи или повторном вызове завершённые стройки не применились дважды.
    const saved = await saveProtectorateState(res.nextState);
    if (!saved) return null;

    for (const b of res.completedBuilds) {
      const sysA = game.actors.get(b.sysId);
      const body = sysA?.items.get(b.bodyId);
      if (!body) continue;
      try {
        if (b.kind === "improvement" && b.payload?.imp) {
          const list = foundry.utils.deepClone(body.system.improvements || []);
          const impId = b.payload.imp.id;
          if (!impId || !list.some(x => x.id === impId)) {
            list.push(foundry.utils.deepClone(b.payload.imp));
            await body.update({ "system.improvements": list });
          }
        } else if (b.kind === "extractium" && b.payload?.resKey) {
          const cur = extractiumList(body.system.extractiums);
          if (!cur.includes(b.payload.resKey)) {
            cur.push(b.payload.resKey);
            await body.update({ "system.extractiums": cur });
          }
        }
      } catch (err) {
        console.error(`warhammer-dbc | Protectorate cycle build apply (${b.label}):`, err);
      }
    }

    invalidateProtectorateCache();
    const newSnap = getLiveProtectorate();
    if (syncPF) await syncProfitFactorToActors(newSnap.pf.effective);
    if (advanceWorldTime && game.time?.advance) {
      await game.time.advance(res.nextState.cycleDays * 86400);
    }

    const dyn = game.settings.get(NS, "playerDynasty") || "Династия Вольного Торговца";
    const completedHtml = res.completedBuilds.length
      ? `<div><b>Завершено строительство:</b> ${res.completedBuilds.map(b => esc(b.label)).join(", ")}</div>` : "";
    const deficitHtml = res.deficits.length
      ? `<div class="bad"><b>Непокрытый дефицит:</b> ${res.deficits.map(d => `${esc(d.label)} (−${d.shortfall})`).join(", ")}</div>`
      : `<div style="color:#9ab38a"><b>Снабжение:</b> все расходы покрыты без дефицита.</div>`;
    const crisisHtml = res.crisisCreated
      ? `<div class="bad"><b>Новый кризис (${esc(res.crisisCreated.sysName)}):</b> ${esc(res.crisisCreated.title)} — <em>${esc(res.crisisCreated.desc)}</em></div>`
      : `<div><b>Событие цикла (d100 = ${res.summary.eventRoll}):</b> ${esc(res.event.title)} — <em>${esc(res.event.desc)}</em></div>`;

    await ChatMessage.create({
      speaker: { alias: `Протекторат · ${dyn}` },
      content: `<div class="wh-chat-card sx-jump-card">
        <div class="wh-cc-head"><i class="fa-solid fa-crown"></i> Летопись цикла #${res.summary.cycle} · ${esc(dyn)}</div>
        <div class="sx-jleg">
          <div><b>Фактор Прибыли:</b> ${newSnap.pf.effective} · <b>Средний Порядок:</b> ${newSnap.stats.avgOrder}% · <b>Оборона:</b> ${newSnap.stats.defenseTotal}</div>
          ${deficitHtml}${completedHtml}${crisisHtml}
        </div>
      </div>`
    });

    return { ...res, newSnap };
  } finally {
    _cycleBusy = false;
  }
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
    const st = getProtectorateState();
    if (calc.burnPf > 0) st.pf.tempBurn += calc.burnPf;
    if (calc.stockpileCost > 0) st.stockpile[stockKey] = Math.max(0, (st.stockpile[stockKey] || 0) - calc.stockpileCost);
    await saveProtectorateState(st);
  }

  const dyn = game.settings.get(NS, "playerDynasty") || "Династия";
  const itemLabel = opts.itemName ? esc(opts.itemName) : "Приобретение";
  const verdict = res.success
    ? `<b style="color:#9ab38a">УСПЕХ (${res.deg} ст.${res.critSuccess ? " · КРИТ!" : ""})</b>`
    : `<b class="bad">ПРОВАЛ (${res.deg} ст.${res.critFail ? " · КРИТ!" : ""})</b>`;
  const modsHtml = calc.mods.map(m => `<li>${esc(m.label)}: <b>${m.val >= 0 ? "+" : ""}${m.val}</b></li>`).join("");

  await ChatMessage.create({
    speaker: { alias: `Тест ФП · ${dyn}` },
    rolls: [roll],
    content: `<div class="wh-chat-card sx-jump-card">
      <div class="wh-cc-head"><i class="fa-solid fa-coins"></i> Приобретение: ${itemLabel}</div>
      <div class="sx-jleg">
        <div>Бросок <b>${roll.total}</b> против порога <b>${calc.target}</b> → ${verdict}</div>
        <ul>${modsHtml}</ul>
        ${calc.burnPf > 0 ? `<div><em>Временно сожжено −${calc.burnPf} ФП (восстанавливается по циклам).</em></div>` : ""}
      </div>
    </div>`
  });

  return { roll, res, calc };
}

export async function enqueueBuild(sysActor, bodyItem, { kind, label, cat = "", payload = {} }, { instant = false } = {}) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Строительство и списание ресурсов складов Протектората выполняет Мастер.");
    return false;
  }
  const st = getProtectorateState();
  const useInstant = instant || st.sandboxMode;
  const spec = kind === "extractium" ? EXTRACTIUM_BUILD : buildSpecForCategory(cat);

  if (kind === "extractium" && payload?.resKey) {
    if (hasExtractium(bodyItem.system?.extractiums, payload.resKey)) {
      ui.notifications?.info(`${bodyItem.name}: экстракциум «${RESOURCE_TYPES[payload.resKey]?.label || payload.resKey}» уже установлен.`);
      return false;
    }
    const dupQueued = st.queues.some(q => q.bodyId === bodyItem.id && q.kind === "extractium" && q.payload?.resKey === payload.resKey);
    if (dupQueued) {
      ui.notifications?.warn(`${bodyItem.name}: экстракциум «${RESOURCE_TYPES[payload.resKey]?.label || payload.resKey}» уже в очереди строительства.`);
      return false;
    }
  }

  if (!useInstant) {
    if (kind === "improvement") {
      const snap = getLiveProtectorate();
      const w = snap.systems.find(s => s.id === sysActor.id)?.bodies.find(b => b.id === bodyItem.id);
      const maxImps = w?.tier?.maxImps;
      if (Number.isFinite(maxImps)) {
        const existingImps = (bodyItem.system?.improvements || []).length;
        const queuedImps = st.queues.filter(q => q.bodyId === bodyItem.id && q.kind === "improvement").length;
        if (existingImps + queuedImps >= maxImps) {
          ui.notifications?.warn(`${bodyItem.name}: достигнут лимит улучшений уровня «${w.tier.label}» (${existingImps + queuedImps}/${maxImps}). Повысьте статус мира или включите «Песочницу».`);
          return false;
        }
      }
    }
    if (!canAffordStockpile(st.stockpile, spec.cost)) {
      const need = Object.entries(spec.cost).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} ${v}`).join(", ");
      ui.notifications?.warn(`Недостаточно ресурсов на складе (${need}). Включите «Песочницу» или накопите склады.`);
      return false;
    }
    st.stockpile = deductStockpile(st.stockpile, spec.cost);
    st.queues.push({
      id: rid(), sysId: sysActor.id, bodyId: bodyItem.id, kind, label, cat, payload,
      cost: { ...(spec.cost || {}) },
      cyclesLeft: spec.cycles, cyclesTotal: spec.cycles
    });
    await saveProtectorateState(st);
    ui.notifications?.info(`В очередь строительства: «${label}» (${spec.cycles} ц.).`);
    return true;
  }

  if (kind === "improvement" && payload.imp) {
    const list = foundry.utils.deepClone(bodyItem.system.improvements || []);
    list.push(payload.imp);
    await bodyItem.update({ "system.improvements": list });
  } else if (kind === "extractium" && payload.resKey) {
    const cur = extractiumList(bodyItem.system.extractiums);
    if (!cur.includes(payload.resKey)) cur.push(payload.resKey);
    await bodyItem.update({ "system.extractiums": cur });
  }
  invalidateProtectorateCache();
  return true;
}

export async function upgradeColonyTier(sysActor, bodyItem, { instant = false } = {}) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Повышение уровня колонии выполняет Мастер.");
    return false;
  }
  const snap = getLiveProtectorate();
  const w = snap.systems.find(s => s.id === sysActor.id)?.bodies.find(b => b.id === bodyItem.id);
  if (!w) return false;
  const nextKey = nextColonyTier(w.tierKey);
  if (!nextKey) { ui.notifications?.info("Мир уже достиг максимального уровня развития."); return false; }
  const nextTier = COLONY_TIERS[nextKey];
  const st = getProtectorateState();
  const useInstant = instant || st.sandboxMode;

  if (!useInstant) {
    if (st.queues.some(q => q.bodyId === bodyItem.id && q.kind === "tier")) {
      ui.notifications?.warn(`${bodyItem.name}: повышение уровня колонии уже находится в очереди строительства.`);
      return false;
    }
    if (!canAffordStockpile(st.stockpile, nextTier.upgradeCost)) {
      const need = Object.entries(nextTier.upgradeCost || {}).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} ${v}`).join(", ");
      ui.notifications?.warn(`Для статуса «${nextTier.label}» нужно на складах: ${need}.`);
      return false;
    }
    st.stockpile = deductStockpile(st.stockpile, nextTier.upgradeCost);
    st.queues.push({
      id: rid(), sysId: sysActor.id, bodyId: bodyItem.id, kind: "tier",
      label: `Повышение: ${bodyItem.name} → ${nextTier.label}`, cat: "infra",
      payload: { tier: nextKey }, cost: { ...(nextTier.upgradeCost || {}) }, cyclesLeft: 2, cyclesTotal: 2
    });
    await saveProtectorateState(st);
    ui.notifications?.info(`${bodyItem.name}: запущено повышение до «${nextTier.label}» (2 ц.).`);
    return true;
  }

  st.worlds[bodyItem.id] = { ...(st.worlds[bodyItem.id] || {}), tier: nextKey };
  await saveProtectorateState(st);
  ui.notifications?.info(`${bodyItem.name} повышен до «${nextTier.label}».`);
  return true;
}

export async function pacifyWorld(bodyId, { instant = false } = {}) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Усмирение миров Протектората выполняет Мастер.");
    return false;
  }
  const st = getProtectorateState();
  const useInstant = instant || st.sandboxMode;
  if (!useInstant) {
    if (!canAffordStockpile(st.stockpile, PACIFY_COST)) {
      const need = Object.entries(PACIFY_COST).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} ${v}`).join(", ");
      ui.notifications?.warn(`Для усмирения нужно на складах: ${need}.`);
      return false;
    }
    st.stockpile = deductStockpile(st.stockpile, PACIFY_COST);
  }
  const cur = resolveCurrentWorldOrder(bodyId, st);
  st.worlds[bodyId] = { ...(st.worlds[bodyId] || {}), order: clamp(cur + 15, 0, 100) };
  await saveProtectorateState(st);
  ui.notifications?.info(`Порядок на мире повышен до ${st.worlds[bodyId].order}%.`);
  return true;
}

export async function colonizeBodyFromProtectorate(sysActor, bodyItem, { worldClass = "frontier", instant = false } = {}) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Колонизацию миров из Протектората выполняет Мастер.");
    return false;
  }
  const st = getProtectorateState();
  const useInstant = instant || st.sandboxMode;
  if (!useInstant) {
    if (!canAffordStockpile(st.stockpile, COLONIZE_COST)) {
      const need = Object.entries(COLONIZE_COST).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} ${v}`).join(", ");
      ui.notifications?.warn(`Для колонизации нужно на складах: ${need}.`);
      return false;
    }
    st.stockpile = deductStockpile(st.stockpile, COLONIZE_COST);
  }
  const dyn = game.settings.get(NS, "playerDynasty") || "";
  const patch = colonizeUpdate(bodyItem.system, { faction: "rogueTrader", worldClass, dynasty: dyn });
  await bodyItem.update(patch);
  st.worlds[bodyItem.id] = { ...(st.worlds[bodyItem.id] || {}), tier: "outpost", order: 65 };
  await saveProtectorateState(st);
  ui.notifications?.info(`Основан аванпост на ${bodyItem.name}!`);
  return true;
}

export async function resolveProtectorateCrisis(crisisId, optionKey, atlasData = null) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Разрешение кризисов Протектората выполняет Мастер.");
    return false;
  }
  const st = getProtectorateState();
  const idx = st.crises.findIndex(c => c.id === crisisId);
  if (idx < 0) return false;
  const cr = st.crises[idx];
  const opt = (cr.options || []).find(o => o.key === optionKey);
  if (!opt) return false;

  if (opt.requiresShip && !st.sandboxMode) {
    const rawAtlas = atlasData || game.settings.get(NS, "sectorAtlas") || {};
    const shipsMap = mergeRoutesAndShips(rawAtlas).ships || {};
    const hasShip = game.actors.some(a => a.type === "ship" && a.system?.shipRelation === "player" && shipsMap[a.id]?.sys === cr.sysId);
    if (!hasShip) {
      ui.notifications?.warn(`Для этого действия в системе «${cr.sysName}» должен находиться корабль Династии.`);
      return false;
    }
  }
  if (!st.sandboxMode && !canAffordStockpile(st.stockpile, opt.cost)) {
    const need = Object.entries(opt.cost || {}).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} ${v}`).join(", ");
    ui.notifications?.warn(`Недостаточно ресурсов на складах (${need}).`);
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
    const cur = resolveCurrentWorldOrder(cr.bodyId, st, atlasData);
    st.worlds[cr.bodyId] = { ...(st.worlds[cr.bodyId] || {}), order: clamp(cur + opt.reward.orderDelta, 0, 100) };
  }

  st.crises.splice(idx, 1);
  st.history = [{
    cycle: st.cycle, at: Date.now(),
    eventTitle: `Кризис решён: ${cr.title}`, eventKind: "resolved",
    crisisTarget: cr.sysName, note: opt.note || opt.label
  }, ...st.history].slice(0, 24);
  await saveProtectorateState(st);
  ui.notifications?.info(`Кризис «${cr.title}» улажен: ${opt.note || opt.label}`);
  return true;
}

export async function resupplyShipAtProtectorate(shipActor, sysActor, wantMonths = null) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Снабжение корабля со складов Протектората выполняет Мастер.");
    return false;
  }
  if (!shipActor || !sysActor?.system?.inProtectorate) return false;
  const st = getProtectorateState();
  const useSandbox = !!game.user.isGM && !!st.sandboxMode;
  const maxSupplies = Number(shipActor.system?.derived?.supplies?.max) || Number(shipActor.system?.supplies?.max) || SHIP_MAX_SUPPLIES;
  const calc = computeShipResupplyCost(shipActor.system?.supplies?.value, wantMonths, maxSupplies);
  if (calc.months <= 0) { ui.notifications?.info(`${shipActor.name}: припасы уже полны (${maxSupplies} мес.).`); return false; }
  if (!useSandbox && !canAffordStockpile(st.stockpile, calc.cost)) {
    ui.notifications?.warn(`На складах недостаточно Провизии (нужно ${calc.cost.provisions}).`);
    return false;
  }
  if (!useSandbox) {
    st.stockpile = deductStockpile(st.stockpile, calc.cost);
    const saved = await saveProtectorateState(st);
    if (!saved) return false;
  }
  const nextVal = (Number(shipActor.system?.supplies?.value) || 0) + calc.months;
  await shipActor.update({ "system.supplies.value": nextVal });
  ui.notifications?.info(`${shipActor.name}: пополнено +${calc.months} мес. припасов (теперь ${nextVal} мес.).`);
  return true;
}

export async function repairShipAtProtectorate(shipActor, sysActor, wantPoints = null) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Ремонт корабля со складов Протектората выполняет Мастер.");
    return false;
  }
  if (!shipActor || !sysActor?.system?.inProtectorate) return false;
  const snap = getLiveProtectorate();
  const sysView = snap.systems.find(s => s.id === sysActor.id);
  const hasShipyard = !!sysView?.bodies.some(b => b.hasShipyard);
  const hullMax = Number(shipActor.system?.derived?.hullIntegrityMax) || Number(shipActor.system?.hullIntegrity?.max) || 0;
  const calc = computeShipRepairCost(
    shipActor.system?.hullIntegrity?.value,
    hullMax,
    wantPoints,
    { hasShipyard, repairDiscount: snap.mods.repairDiscount }
  );
  if (calc.points <= 0) { ui.notifications?.info(`${shipActor.name}: корпус не требует ремонта.`); return false; }
  const st = getProtectorateState();
  const useSandbox = !!game.user.isGM && !!st.sandboxMode;
  if (!useSandbox && !canAffordStockpile(st.stockpile, calc.cost)) {
    const need = Object.entries(calc.cost).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} ${v}`).join(", ");
    ui.notifications?.warn(`На складах недостаточно материалов для ремонта (${need}).`);
    return false;
  }
  if (!useSandbox) {
    st.stockpile = deductStockpile(st.stockpile, calc.cost);
    const saved = await saveProtectorateState(st);
    if (!saved) return false;
  }
  const nextVal = Math.min(hullMax, (Number(shipActor.system?.hullIntegrity?.value) || 0) + calc.points);
  await shipActor.update({ "system.hullIntegrity.value": nextVal });
  ui.notifications?.info(`${shipActor.name}: восстановлено +${calc.points} прочности корпуса${hasShipyard ? " (скидка верфи)" : ""}.`);
  return true;
}
