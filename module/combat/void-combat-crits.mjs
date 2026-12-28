import {modifier as aet} from "../constants/necrons/runtime.mjs";
// module/combat/void-combat-crits.mjs
// Применение урона корпусу, ионного обесточивания и критических попаданий к узлам корабля.

import { summarizeBridgeEffectModifiers } from "./void-bridge-orders.mjs";
import { isShipNodeDown } from "../constants/ship.mjs";
import { inStoreQueue } from "../helpers/void-stores.mjs";
import { getShipCrit } from "../constants/ship-combat.mjs";
import { esc } from "../helpers/html.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import {
  COMPARTMENT_HAZARDS,
  pickCritCompartment,
  appendShipDamageLog,
  isStatusDamagedFlag,
  isIntegralComponent,
  resolveIntegralParentKind,
  normalizeCompartmentStatus
} from "../helpers/ship-damage.mjs";

// Предварительные хуки Foundry могут отменить запись без исключения.
async function updateConfirmed(doc, patch) {
  if (typeof doc.update !== "function") return false;
  const result = await doc.update(patch);
  return result !== null && (result !== undefined || !doc._source);
}

function _itemsArray(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  return [...(actor.items.values?.() ?? actor.items ?? [])];
}

function _hasShipProp(item, key) {
  return (Array.isArray(item?.system?.shipProps) ? item.system.shipProps : []).some(p => p?.key === key);
}

function _isShipDreadnought(actor) {
  if (actor?.system?.derived?.combat?.isDreadnought) return true;
  return _itemsArray(actor).some(i => i?.type === "component" && !i.system?.stored && i.system?.kind === "hull" && _hasShipProp(i, "dreadnought"));
}

/**
 * Применить урон Прочности корпуса к кораблю с учётом `Dreadnought` (нет потерь CM/CP, пока HI ≥ 100),
 * `crewMods` (Enduring/Weak Spirit, Tempered/Weak Flesh, мин. 1 при потере) и `extraCpLoss` (`Lifetaker`).
 */
export async function applyShipHullDamageToActor(actor, dmg, options = {}) {
  if (!actor || actor.type !== "ship") return { ok: false, reason: "not-ship" };
  // Две карточки могут отработать до первого ответа сервера. Читать HI, CP и
  // CM нужно внутри очереди того же корабля, что и при списании щитов.
  return inStoreQueue(actor, () => applyHullHit(actor, dmg, options));
}

async function applyHullHit(actor, dmg, {
  extraCpLoss = 0,
  vulnerabilityBonus = 0,
  ignoreDreadnought = false
} = {}) {
  const d = Math.max(0, (Number(dmg) || 0) + Math.max(0, Number(vulnerabilityBonus) || 0));
  const extraCp = Math.max(0, Number(extraCpLoss) || 0);
  if (d <= 0 && extraCp <= 0) return { ok: false, reason: "no-damage" };

  const cur = Math.max(0, Number(actor.system?.hullIntegrity?.value) || 0);
  const next = Math.max(0, cur - d);
  const lost = cur - next;
  const isDreadnought = !ignoreDreadnought && _isShipDreadnought(actor);
  // Дредноут: нет потерь CM/CP от пробоин, пока HI ≥ 100 (если пробой пересёк 100 — считаются только очки ниже 100).
  const effectiveCrewHit = isDreadnought
    ? (next >= 100 ? 0 : Math.max(0, Math.min(cur, 100) - next))
    : lost;

  const cp = Math.max(0, Number(actor.system?.crew?.population) || 0);
  const cm = Math.max(0, Number(actor.system?.crew?.morale) || 0);
  const cMods = actor.system?.derived?.crewMods || {};
  const bMods = summarizeBridgeEffectModifiers(actor);
  const cpFromHull = effectiveCrewHit > 0 ? Math.max(1, effectiveCrewHit + (Number(cMods.cpLoss) || 0) - (Number(bMods.cpLossReduce) || 0)) : 0;
  const cmFromHull = effectiveCrewHit > 0 ? Math.max(1, effectiveCrewHit + (Number(cMods.cmLoss) || 0) - (Number(bMods.cmLossReduce) || 0)) : 0;
  const cpDelta = Math.min(cp, cpFromHull + extraCp);
  const cmDelta = Math.min(cm, cmFromHull);

  const written = await updateConfirmed(actor, {
    "system.hullIntegrity.value": next,
    "system.crew.population": cp - cpDelta,
    "system.crew.morale": cm - cmDelta
  });
  if (!written) return { ok: false, reason: "cancelled", cur, next: cur, lost: 0, cpDelta: 0, cmDelta: 0 };

  return {
    ok: true,
    cur,
    next,
    lost,
    effectiveCrewHit,
    dreadnoughtProtected: isDreadnought && lost > effectiveCrewHit,
    cpDelta,
    cmDelta,
    extraCpLoss: extraCp,
    crippledNow: next === 0
  };
}

function _getComponentRobustRating(comp, shipActor) {
  if (!comp) return 0;
  let best = 0;
  for (const p of (Array.isArray(comp.system?.shipProps) ? comp.system.shipProps : [])) {
    if (p?.key === "robustDesign") {
      const r = Number(p.rating) || 0;
      if (r > 0) best = best > 0 ? Math.min(best, r) : r;
    }
  }
  if (comp.system?.kind === "drive") {
    let ext = Number(shipActor?.system?.derived?.combat?.driveRobustRating) || 0;
    if (!ext) {
      for (const c of _itemsArray(shipActor)) {
        if (c?.type !== "component" || c.system?.kind === "drive" || isShipNodeDown(c.system)) continue;
        if (!/плазменн|plasma\s*drive/i.test(String(c.system?.aspects || ""))) continue;
        for (const p of (Array.isArray(c.system?.shipProps) ? c.system.shipProps : [])) {
          if (p?.key === "robustDesign") {
            const r = Number(p.rating) || 0;
            if (r > 0) ext = ext > 0 ? Math.min(ext, r) : r;
          }
        }
      }
    }
    if (ext > 0) best = best > 0 ? Math.min(best, ext) : ext;
  }
  if (best && comp.system?.kind==="voidShield" && aet(shipActor,"rd")) best=Math.max(4,best+aet(shipActor,"rd"));
  return best;
}

/**
 * Обесточить `count` случайных запитанных узлов (для Дестабилизирующих макробатарей / Ионного взрыва).
 */
export async function applyIonDestabilizerUnpower(shipActor, count, {
  rng = Math.random,
  robustRoll = null,
  postChat = true
} = {}) {
  if (!shipActor || shipActor.type !== "ship") return { ok: false, reason: "not-ship", unpowered: [], resisted: [] };
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n <= 0) return { ok: true, unpowered: [], resisted: [] };

  const exclude = new Set();
  const unpowered = [];
  const resisted = [];
  for (let i = 0; i < n; i++) {
    const pool = _itemsArray(shipActor).filter(c =>
      c?.type === "component"
      && !c.system?.stored
      && c.system?.kind !== "hull"
      && !isIntegralComponent(c)
      && !isShipNodeDown(c.system)
      && !exclude.has(c.id)
    );
    if (!pool.length) break;
    const rIdx = Math.min(pool.length - 1, Math.floor((typeof rng === "function" ? rng() : Math.random()) * pool.length));
    const comp = pool[rIdx];
    exclude.add(comp.id);

    const robustThr = _getComponentRobustRating(comp, shipActor);
    if (robustThr > 0) {
      const rRoll = typeof robustRoll === "function"
        ? Number(robustRoll(comp, i))
        : (robustRoll != null ? Number(robustRoll) : (Math.floor((typeof rng === "function" ? rng() : Math.random()) * 10) + 1));
      if (rRoll >= robustThr) {
        resisted.push({ id: comp.id, name: comp.name, roll: rRoll, threshold: robustThr });
        continue;
      }
    }
    if (!await updateConfirmed(comp, { "system.status": "unpowered", "system.damaged": true })) {
      return { ok: false, reason: "cancelled", unpowered, resisted, partial: unpowered.length > 0 };
    }
    unpowered.push({ id: comp.id, name: comp.name });
    await appendShipDamageLog(shipActor, {
      ts: Date.now(),
      compId: comp.id,
      compName: comp.name,
      status: "unpowered",
      critRoll: null,
      note: "Ионный взрыв: узел обесточен"
    });
  }

  if (postChat && (unpowered.length || resisted.length) && globalThis.ChatMessage?.create) {
    const lines = [];
    if (unpowered.length) lines.push(`<div class="roll-damage-meta">⚡ Обесточены узлы: <b>${esc(unpowered.map(u => u.name).join(", "))}</b></div>`);
    if (resisted.length) lines.push(`<div class="roll-damage-meta">🛡 Выдержали (Надёжная конструкция): ${esc(resisted.map(r => `${r.name} (${r.roll}≥${r.threshold})`).join(", "))}</div>`);
    const payload = {
      speaker: globalThis.ChatMessage.getSpeaker?.({ actor: shipActor }) || { alias: shipActor.name },
      content: `<div class="wh-roll-result"><div class="roll-header">⚡ Ионный взрыв — ${esc(shipActor.name)}</div>${lines.join("")}</div>`
    };
    await globalThis.ChatMessage.create(globalThis.game ? applyChatMode(payload, chatMode()) : payload);
  }
  return { ok: true, unpowered, resisted };
}

/**
 * Подобрать целевой узел корабля и новый статус для критического попадания 1–12
 * (через канонический маппинг отсеков `pickCritCompartment`).
 */
export function selectShipCritTargetComponent(shipActor, critRoll, rng = Math.random) {
  const picked = pickCritCompartment(shipActor, critRoll, rng);
  const critEntry = getShipCrit(Math.min(11, picked.rollVal));
  return {
    rollVal: picked.rollVal,
    critEntry,
    nextStatus: picked.nextStatus,
    hazardLabel: picked.hazardLabel,
    preferredKind: picked.preferredKind,
    component: picked.component,
    note: picked.note
  };
}

/**
 * Применить критический эффект корабля: обновить статус реального отсека,
 * учесть `Robust Design`, `Fragile Engine`, `Explosive`, `Integral` (каскадное обесточивание
 * при разрушении родителя) и многоцелевые криты 1–2 (`Vapourisation` / `Chain Reaction`),
 * записать компактную запись (≤ 12) в `flags.warhammer-dbc.damageLog`,
 * оповестить визуальные слушатели через `Hooks.callAll("warhammer-dbc.voidCombatFx", ...)`
 * и при необходимости отправить карточку подтверждения в чат.
 */
export async function applyShipCriticalToActor(shipActor, critRoll, {
  componentId = "",
  attackerId = "",
  count = 1,
  rng = Math.random,
  robustRoll = null,
  explosiveRoll = null,
  explosiveDmgRoll = null,
  postChat = true
} = {}) {
  if (!shipActor || shipActor.type !== "ship") return { ok: false, reason: "not-ship" };
  const rollVal = Math.max(1, Math.min(12, Math.floor(Number(critRoll) || 1)));
  const critEntry = getShipCrit(Math.min(11, rollVal));
  const effectiveCount = (rollVal === 1 || rollVal === 2 || rollVal === 5) ? Math.max(1, Math.floor(Number(count) || 1)) : 1;

  const excludeIds = new Set();
  const appliedTargets = [];
  const cascadedUnpowered = [];
  const explosions = [];
  const effects = [];
  let firstPlan = null;
  const cancelled = (partial = false) => ({
    ok: false, reason: "cancelled", rollVal, targets: appliedTargets, explosions, cascadedUnpowered,
    partial: partial || appliedTargets.some(t => !t.resisted)
  });

  const drawInt = (max) => Math.floor((typeof rng === "function" ? rng() : Math.random()) * max) + 1;

  for (let idx = 0; idx < effectiveCount; idx++) {
    const picked = pickCritCompartment(shipActor, rollVal, rng, { excludeIds });
    if (!firstPlan) firstPlan = picked;
    let targetComp = picked.component;
    if (idx === 0 && componentId) {
      const explicit = _itemsArray(shipActor).find(i => i.id === componentId && i.type === "component");
      if (explicit) targetComp = explicit;
    }
    if (!targetComp) {
      if (idx === 0) {
        await appendShipDamageLog(shipActor, {
          ts: Date.now(),
          compId: "",
          compName: critEntry?.name || `Крит #${rollVal}`,
          status: picked.nextStatus,
          critRoll: rollVal,
          note: picked.note || critEntry?.name || picked.hazardLabel
        });
      }
      break;
    }
    excludeIds.add(targetComp.id);

    let nextStatus = picked.nextStatus;
    const robustThr = _getComponentRobustRating(targetComp, shipActor);
    if (robustThr > 0) {
      const rVal = typeof robustRoll === "function"
        ? Number(robustRoll(targetComp, idx))
        : (robustRoll != null ? Number(robustRoll) : drawInt(10));
      if (rVal >= robustThr) {
        effects.push(`🛡 Надёжная конструкция (${robustThr}+): 1d10=${rVal} — «${targetComp.name}» выдержал крит`);
        appliedTargets.push({
          componentId: targetComp.id,
          componentName: targetComp.name,
          status: normalizeCompartmentStatus(targetComp.system),
          hazardLabel: COMPARTMENT_HAZARDS[normalizeCompartmentStatus(targetComp.system)]?.label || "Исправен",
          resisted: true,
          robustRoll: rVal,
          robustThreshold: robustThr
        });
        continue;
      }
    }

    // Fragile Engine: криты по двигателям (4, 6, 11, 12) всегда разрушают двигатель.
    if (targetComp.system?.kind === "drive" && _hasShipProp(targetComp, "fragileEngine") && [4, 6, 11, 12].includes(rollVal)) {
      nextStatus = "destroyed";
      effects.push(`💥 Хрупкий двигатель: «${targetComp.name}» полностью разрушен`);
    }

    const previous = normalizeCompartmentStatus(targetComp.system);
    const underlying = ["damaged", "unpowered"].includes(previous) ? previous
      : ["fire", "depressurized"].includes(previous) ? targetComp.getFlag?.("warhammer-dbc", "underlyingFault") : null;
    const fault = ["fire", "depressurized"].includes(nextStatus) ? underlying || null : null;
    const shouldMarkDamaged = isStatusDamagedFlag(nextStatus) || Boolean(fault);
    const written = await updateConfirmed(targetComp, {
      "system.status": nextStatus,
      "flags.warhammer-dbc.underlyingFault": fault,
      "system.damaged": shouldMarkDamaged
    });
    if (!written) return cancelled();

    // Explosive: при повреждении/уничтожении — 10% взрыв (узел уничтожен + 2d5 HI кораблю).
    if ((nextStatus === "damaged" || nextStatus === "destroyed") && _hasShipProp(targetComp, "explosive")) {
      const eRoll = typeof explosiveRoll === "function"
        ? Number(explosiveRoll(targetComp, idx))
        : (explosiveRoll != null ? Number(explosiveRoll) : drawInt(100));
      if (eRoll <= 10) {
        if (nextStatus !== "destroyed") {
          nextStatus = "destroyed";
          if (!await updateConfirmed(targetComp, { "system.status": "destroyed", "system.damaged": true })) return cancelled(true);
        }
        let expDmg;
        if (typeof explosiveDmgRoll === "function") {
          expDmg = Math.max(0, Number(explosiveDmgRoll(targetComp, idx)) || 0);
        } else if (explosiveDmgRoll != null) {
          expDmg = Math.max(0, Number(explosiveDmgRoll) || 0);
        } else if (typeof globalThis.Roll === "function") {
          const er = await (new globalThis.Roll("2d5")).evaluate();
          expDmg = Number(er.total) || 0;
        } else {
          expDmg = drawInt(5) + drawInt(5);
        }
        const hit = await applyShipHullDamageToActor(shipActor, expDmg);
        if (hit.reason === "cancelled") return cancelled(true);
        explosions.push({ componentId: targetComp.id, componentName: targetComp.name, roll: eRoll, damage: expDmg });
        effects.push(`💥 Взрывоопасный узел (1d100=${eRoll}≤10): «${targetComp.name}» сдетонировал — уничтожен, кораблю −${expDmg} HI`);
      }
    }

    // Integral cascade: при уничтожении родительского узла (если живых аналогов не осталось) все Integral-улучшения обесточиваются.
    if (nextStatus === "destroyed") {
      const destroyedKind = String(targetComp.system?.kind || "");
      const hasOtherParentAlive = _itemsArray(shipActor).some(c =>
        c?.type === "component"
        && c.id !== targetComp.id
        && c.system?.kind === destroyedKind
        && normalizeCompartmentStatus(c.system) !== "destroyed"
      );
      if (destroyedKind && !hasOtherParentAlive) {
        for (const c of _itemsArray(shipActor)) {
          if (c?.type !== "component" || c.id === targetComp.id) continue;
          if (!isIntegralComponent(c)) continue;
          if (resolveIntegralParentKind(c) !== destroyedKind) continue;
          const st = normalizeCompartmentStatus(c.system);
          if (st === "destroyed" || st === "unpowered") continue;
          if (!await updateConfirmed(c, { "system.status": "unpowered", "system.damaged": true })) return cancelled(true);
          cascadedUnpowered.push({ id: c.id, name: c.name, parentKind: destroyedKind });
          effects.push(`⚡ Встроенный узел «${c.name}» обесточен (родитель уничтожен)`);
        }
      }
    }

    const hazardMeta = COMPARTMENT_HAZARDS[nextStatus];
    const hazardLabel = hazardMeta?.label || picked.hazardLabel || nextStatus;
    appliedTargets.push({
      componentId: targetComp.id,
      componentName: targetComp.name,
      status: nextStatus,
      hazardLabel,
      resisted: false
    });

    await appendShipDamageLog(shipActor, {
      ts: Date.now(),
      compId: targetComp.id,
      compName: targetComp.name,
      status: nextStatus,
      critRoll: rollVal,
      note: picked.note || critEntry?.name || hazardLabel
    });

    try {
      globalThis.Hooks?.callAll?.("warhammer-dbc.voidCombatFx", {
        kind: "criticalHit",
        attackerId: String(attackerId || ""),
        targetId: String(shipActor.id || ""),
        critStatus: nextStatus,
        critRoll: rollVal,
        componentId: targetComp.id,
        componentName: targetComp.name
      });
    } catch { /* non-blocking visual hook */ }
  }

  const allResisted = appliedTargets.length > 0 && appliedTargets.every(t => t.resisted);
  if ((rollVal === 9 || rollVal === 10) && !allResisted) {
    const cp = Number(shipActor.system?.crew?.population) || 0;
    const cm = Number(shipActor.system?.crew?.morale) || 0;
    const extraUpdates = {
      "system.crew.population": Math.floor(cp / 2),
      "system.crew.morale": Math.floor(cm / 2)
    };
    effects.push(`CP ${cp} → ${extraUpdates["system.crew.population"]}, CM ${cm} → ${extraUpdates["system.crew.morale"]}`);
    if (!await updateConfirmed(shipActor, extraUpdates)) return cancelled();
  }

  const primary = appliedTargets[0] || null;
  const finalStatus = primary ? primary.status : (firstPlan?.nextStatus || "damaged");
  const finalHazardLabel = primary
    ? primary.hazardLabel
    : (COMPARTMENT_HAZARDS[finalStatus]?.label || firstPlan?.hazardLabel || finalStatus);

  if (postChat && globalThis.ChatMessage?.create) {
    const compLines = appliedTargets.map(t =>
      `<div class="roll-damage-meta">Отсек: <b>${esc(t.componentName)}</b> → ${t.resisted ? `<b>выдержал</b> (Надёжная конструкция)` : `статус <b>${esc(t.hazardLabel)}</b>`}</div>`
    ).join("");
    const payload = {
      speaker: globalThis.ChatMessage.getSpeaker?.({ actor: shipActor }) || { alias: shipActor.name },
      content: `<div class="wh-roll-result">
        <div class="roll-header">⚡ Крит корабля (${rollVal})${effectiveCount > 1 ? ` ×${effectiveCount}` : ""} — ${esc(shipActor.name)}</div>
        <div class="roll-threshold"><b>${esc(critEntry?.name || `Крит #${rollVal}`)}</b></div>
        ${compLines}
        ${effects.length ? `<div class="roll-damage-meta">${esc(effects.join(" · "))}</div>` : ""}
        <div class="roll-distort-desc">${esc(critEntry?.text || firstPlan?.note || "")}</div>
      </div>`
    };
    await globalThis.ChatMessage.create(globalThis.game ? applyChatMode(payload, chatMode()) : payload);
  }

  return {
    ok: true,
    rollVal,
    critName: critEntry?.name || "",
    componentId: primary?.componentId || "",
    componentName: primary?.componentName || "",
    status: finalStatus,
    hazardLabel: finalHazardLabel,
    resisted: allResisted,
    targets: appliedTargets,
    cascadedUnpowered,
    explosions,
    effects
  };
}

export const applyShipCriticalHit = applyShipCriticalToActor;
