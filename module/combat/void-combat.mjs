// module/combat/void-combat.mjs
// Автоматизация пустотного боя (Книга Пустоты v.2):
// геометрия дуг и дистанций в ПЕ, расчёт пустотных щитов и урона корпусу,
// авто-применение критических попаданий к узлам и начало стратегического хода корабля.

import { isShipNodeDown } from "../constants/ship.mjs";
import { getShipCrit } from "../constants/ship-combat.mjs";
import { effectiveWeapon } from "../constants/ship-quality.mjs";
import { esc } from "../helpers/html.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import {
  COMPARTMENT_HAZARDS,
  pickCritCompartment,
  appendShipDamageLog,
  isStatusDamagedFlag
} from "../helpers/ship-damage.mjs";

export const SHIP_SECTOR_RU = Object.freeze({
  prow: "Нос",
  star: "Правый борт",
  port: "Левый борт",
  aft:  "Корма"
});

export const SHIP_ARC_ABBR = Object.freeze({
  prow:   "Н",
  dorsal: "НП",
  port:   "ЛБ",
  star:   "ПБ",
  keel:   "К"
});

function _tokenObj(tok) {
  return tok?.object ?? tok ?? null;
}

function _tokenCenter(tok) {
  const t = _tokenObj(tok);
  if (t?.center && Number.isFinite(t.center.x) && Number.isFinite(t.center.y)) return t.center;
  const d = t?.document ?? tok;
  if (d && Number.isFinite(d.x) && Number.isFinite(d.y)) return { x: d.x, y: d.y };
  return null;
}

function _tokenRotation(tok) {
  const t = _tokenObj(tok);
  return Number(t?.document?.rotation ?? t?.rotation) || 0;
}

function _itemsArray(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  return [...(actor.items.values?.() ?? actor.items ?? [])];
}

/** Определить относительный пеленг цели (−180; 180] и 90°-сектор относительно носа корабля. */
export function computeRelativeBearing(attackerCenter, attackerRotation, targetCenter) {
  if (!attackerCenter || !targetCenter) return { relBearing: null, sector: "", sectorRu: "" };
  const dx = targetCenter.x - attackerCenter.x;
  const dy = targetCenter.y - attackerCenter.y;
  if (dx === 0 && dy === 0) return { relBearing: 0, sector: "prow", sectorRu: SHIP_SECTOR_RU.prow };
  const bearing = Math.atan2(dx, -dy) * 180 / Math.PI;
  let rel = ((bearing - (Number(attackerRotation) || 0) + 540) % 360) - 180;
  if (rel === -180) rel = 180;
  const abs = Math.abs(rel);
  const sector = abs <= 45 ? "prow" : abs >= 135 ? "aft" : (rel > 0 ? "star" : "port");
  return { relBearing: Math.round(rel * 10) / 10, sector, sectorRu: SHIP_SECTOR_RU[sector] || "" };
}

/**
 * Проверить, попадает ли относительный пеленг в дугу огня орудия (Книга Пустоты v.2, стр. 137–138).
 * @param {object} weaponLike — Item-компонент или объект `{ arc, wType }`
 * @param {string} shipType — класс корпуса (`frigate`, `cruiser`, `battleship`, ...)
 * @param {number|null} relBearing — пеленг в градусах (−180..180]
 */
export function evaluateShipWeaponArc(weaponLike, shipType, relBearing) {
  const w = weaponLike?.system?.weapon ?? weaponLike?.weapon ?? weaponLike ?? {};
  const arc = String(w.arc || "").trim();
  if (!arc || relBearing == null || !Number.isFinite(relBearing)) return null;
  const wt = String(w.wType || "");
  const st = String(shipType || "");
  const isEscort = st === "transport" || st === "raider" || st === "frigate";
  const prowWide = !isEscort && wt !== "nova" && (wt !== "torpedo" || st === "battleship");
  if (arc === "keel") return true;
  if (arc === "dorsal") return Math.abs(relBearing) <= 135;
  if (arc === "prow") return prowWide ? Math.abs(relBearing) <= 135 : Math.abs(relBearing) <= 45;
  if (arc === "star") return relBearing >= 45 && relBearing <= 135;
  if (arc === "port") return relBearing <= -45 && relBearing >= -135;
  return Math.abs(relBearing) <= 135;
}

/**
 * Тактическая геометрия корабля относительно цели: пеленг, сектор, дистанция в ПЕ,
 * щиты/броня цели и оценщик каждого орудия (`evaluateWeapon`).
 */
export function computeShipArcAndRange(shipActor, attackerToken, targetToken, gridOverride = null) {
  const targetActor = targetToken?.actor ?? targetToken?.document?.actor ?? null;
  const out = {
    hasTarget: Boolean(targetToken || targetActor),
    targetActor,
    targetName: targetToken?.name || targetToken?.document?.name || targetActor?.name || "",
    dist: null,
    unit: "",
    isVU: false,
    relBearing: null,
    sector: "",
    sectorRu: "",
    targetShields: targetActor ? (Number(targetActor.system?.derived?.chars?.voidShields) || 0) : 0,
    targetShieldsDown: Boolean(targetActor?.system?.voidShieldsDown),
    targetArmour: targetActor ? (Number(targetActor.system?.derived?.chars?.armour) || 0) : 0,
    evaluateWeapon: (item) => _evalWeaponGeo(item, shipActor, null, null, false)
  };

  const a = _tokenCenter(attackerToken);
  const b = _tokenCenter(targetToken);
  if (!a || !b) return out;

  const rot = _tokenRotation(attackerToken);
  const { relBearing, sector, sectorRu } = computeRelativeBearing(a, rot, b);
  out.relBearing = relBearing;
  out.sector = sector;
  out.sectorRu = sectorRu;

  let dist = null;
  const grid = gridOverride || (globalThis.canvas?.ready ? {
    size: globalThis.canvas.dimensions?.size || 100,
    distance: globalThis.canvas.dimensions?.distance || 1,
    units: String(globalThis.canvas.scene?.grid?.units || "").trim(),
    measure: (p1, p2) => globalThis.canvas.grid?.measurePath?.([p1, p2])?.distance
  } : null);

  if (grid?.measure) {
    try { dist = grid.measure(a, b); } catch { dist = null; }
  }
  if (dist == null && grid?.size) {
    dist = Math.hypot(b.x - a.x, b.y - a.y) / grid.size * (Number(grid.distance) || 1);
  }
  const units = String(grid?.units || "").trim();
  if (dist != null && Number.isFinite(dist)) {
    out.dist = Math.round(dist * 10) / 10;
    out.unit = units;
    out.isVU = /пе|vu|void/i.test(units);
  }

  out.evaluateWeapon = (item) => _evalWeaponGeo(item, shipActor, out.relBearing, out.dist, out.isVU);
  return out;
}

function _evalWeaponGeo(item, shipActor, relBearing, dist, isVU) {
  const w = item?.system ? effectiveWeapon(item.system) : (item || {});
  const arc = String(item?.system?.weapon?.arc || w.arc || "");
  const range = Number(w.range) || 0;
  const arcOk = evaluateShipWeaponArc(item, shipActor?.system?.shipType, relBearing);
  let band = null;
  let outOfRange = false;
  if (isVU && dist != null && range > 0) {
    if (dist > range * 2) {
      outOfRange = true;
      band = -10;
    } else if (dist <= range / 2) {
      band = 10;
    } else if (dist <= range) {
      band = 0;
    } else {
      band = -10;
    }
  }
  return {
    arc,
    arcAbbr: SHIP_ARC_ABBR[arc] || "",
    arcOk,
    range,
    band,
    outOfRange
  };
}

/**
 * Чистый расчёт прохождения залпа через Пустотные щиты и Броню корпуса.
 * Макробатареи (sumDamage=true): щиты гасят слабейшие попадания, броня вычитается из суммы.
 * Лэнсы/Торпеды/Нова (sumDamage=false): броня (если не игнорируется) вычитается из каждого попадания.
 */
export function resolveVoidShieldsAndHull({
  rawDamages = [],
  voidShields = 0,
  armour = 0,
  ignoreArmour = false,
  shieldsApply = true,
  sumDamage = true,
  critTriggered = false
} = {}) {
  const hits = (Array.isArray(rawDamages) ? rawDamages : [])
    .map(n => Math.max(0, Number(n) || 0));
  const vs = Math.max(0, Number(voidShields) || 0);
  const arm = Math.max(0, Number(armour) || 0);

  const ordered = sumDamage ? [...hits].sort((a, b) => a - b) : [...hits];
  const shieldsUsed = shieldsApply ? Math.min(vs, ordered.length) : 0;
  const overloaded = Boolean(shieldsApply && vs > 0 && ordered.length >= vs);
  const passed = ordered.slice(shieldsUsed);

  let hullDamage = 0;
  if (passed.length > 0) {
    if (sumDamage) {
      const total = passed.reduce((acc, v) => acc + v, 0);
      hullDamage = ignoreArmour ? total : Math.max(0, total - arm);
    } else {
      hullDamage = passed.reduce((acc, v) => acc + (ignoreArmour ? v : Math.max(0, v - arm)), 0);
    }
    if (critTriggered && hullDamage === 0) hullDamage = 1;
  }

  return {
    hitsTotal: ordered.length,
    shieldsUsed,
    overloaded,
    hitsAfterShields: passed.length,
    passedDamages: passed,
    hullDamage
  };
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
 * записать компактную запись (≤ 12) в `flags.warhammer-dbc.damageLog`,
 * оповестить визуальные слушатели через `Hooks.callAll("warhammer-dbc.voidCombatFx", ...)`
 * и при необходимости отправить карточку подтверждения в чат.
 */
export async function applyShipCriticalToActor(shipActor, critRoll, {
  componentId = "",
  attackerId = "",
  rng = Math.random,
  postChat = true
} = {}) {
  if (!shipActor || shipActor.type !== "ship") return { ok: false, reason: "not-ship" };
  const plan = selectShipCritTargetComponent(shipActor, critRoll, rng);
  let targetComp = plan.component;
  if (componentId) {
    const explicit = _itemsArray(shipActor).find(i => i.id === componentId && i.type === "component");
    if (explicit) targetComp = explicit;
  }

  const nextStatus = plan.nextStatus;
  const shouldMarkDamaged = isStatusDamagedFlag(nextStatus);

  if (targetComp && typeof targetComp.update === "function") {
    await targetComp.update({
      "system.status": nextStatus,
      "system.damaged": shouldMarkDamaged
    });
  }

  const extraUpdates = {};
  const effects = [];
  if (plan.rollVal === 9 || plan.rollVal === 10) {
    const cp = Number(shipActor.system?.crew?.population) || 0;
    const cm = Number(shipActor.system?.crew?.morale) || 0;
    extraUpdates["system.crew.population"] = Math.floor(cp / 2);
    extraUpdates["system.crew.morale"] = Math.floor(cm / 2);
    effects.push(`CP ${cp} → ${extraUpdates["system.crew.population"]}, CM ${cm} → ${extraUpdates["system.crew.morale"]}`);
  }
  if (Object.keys(extraUpdates).length && typeof shipActor.update === "function") {
    await shipActor.update(extraUpdates);
  }

  const hazardMeta = COMPARTMENT_HAZARDS[nextStatus];
  const hazardLabel = hazardMeta?.label || plan.hazardLabel || nextStatus;
  const logEntry = {
    ts: Date.now(),
    compId: targetComp?.id || "",
    compName: targetComp?.name || plan.critEntry?.name || `Крит #${plan.rollVal}`,
    status: nextStatus,
    critRoll: plan.rollVal,
    note: plan.note || plan.critEntry?.name || hazardLabel
  };
  await appendShipDamageLog(shipActor, logEntry);

  try {
    globalThis.Hooks?.callAll?.("warhammer-dbc.voidCombatFx", {
      kind: "criticalHit",
      attackerId: String(attackerId || ""),
      targetId: String(shipActor.id || ""),
      critStatus: nextStatus,
      critRoll: plan.rollVal,
      componentId: targetComp?.id || "",
      componentName: targetComp?.name || ""
    });
  } catch { /* non-blocking visual hook */ }

  if (postChat && globalThis.ChatMessage?.create) {
    const payload = {
      speaker: globalThis.ChatMessage.getSpeaker?.({ actor: shipActor }) || { alias: shipActor.name },
      content: `<div class="wh-roll-result">
        <div class="roll-header">⚡ Крит корабля (${plan.rollVal}) — ${esc(shipActor.name)}</div>
        <div class="roll-threshold"><b>${esc(plan.critEntry?.name || `Крит #${plan.rollVal}`)}</b></div>
        ${targetComp ? `<div class="roll-damage-meta">Отсек: <b>${esc(targetComp.name)}</b> → статус <b>${esc(hazardLabel)}</b></div>` : ""}
        ${effects.length ? `<div class="roll-damage-meta">${esc(effects.join(" · "))}</div>` : ""}
        <div class="roll-distort-desc">${esc(plan.critEntry?.text || plan.note)}</div>
      </div>`
    };
    await globalThis.ChatMessage.create(globalThis.game ? applyChatMode(payload, chatMode()) : payload);
  }

  return {
    ok: true,
    rollVal: plan.rollVal,
    critName: plan.critEntry?.name || "",
    componentId: targetComp?.id || "",
    componentName: targetComp?.name || "",
    status: nextStatus,
    hazardLabel,
    effects
  };
}

export const applyShipCriticalHit = applyShipCriticalToActor;

/**
 * Автоматика начала Стратегического Хода корабля:
 * 1) Восстанавливает схлопнутые Пустотные Щиты, если генератор щитов исправен;
 * 2) Проверяет горящие и разгерметизированные узлы и выводит сводку в чат.
 */
export async function resolveShipTurnStart(shipActor, { postChat = true } = {}) {
  if (!shipActor || shipActor.type !== "ship") return { recharged: false, fires: [], depressurized: [] };
  const comps = _itemsArray(shipActor).filter(i => i?.type === "component");
  const vsNodes = comps.filter(c => c.system?.kind === "voidShield");
  const vsWorking = vsNodes.length
    ? vsNodes.some(c => !isShipNodeDown(c.system))
    : (Number(shipActor.system?.derived?.chars?.voidShields) || 0) > 0;

  let recharged = false;
  if (shipActor.system?.voidShieldsDown && vsWorking && typeof shipActor.update === "function") {
    await shipActor.update({ "system.voidShieldsDown": false });
    recharged = true;
  }

  const fires = comps.filter(c => c.system?.status === "fire").map(c => c.name);
  const depressurized = comps.filter(c => c.system?.status === "depressurized").map(c => c.name);

  if (postChat && (recharged || fires.length || depressurized.length) && globalThis.ChatMessage?.create) {
    const lines = [];
    if (recharged) lines.push(`<div class="roll-outcome"><span class="roll-success">🛡 Пустотные щиты восстановлены (${Number(shipActor.system?.derived?.chars?.voidShields) || 0} VS).</span></div>`);
    if (fires.length) lines.push(`<div class="dmg-critical-block"><b>🔥 Пожар на борту (${fires.length}):</b> ${esc(fires.join(", "))} — если не потушить за СХ, узел повредится и огонь распространится (CP −1d5, CM −1d10).</div>`);
    if (depressurized.length) lines.push(`<div class="roll-damage-meta">💨 Разгерметизация: <b>${esc(depressurized.join(", "))}</b> — работает только в пустотных костюмах.</div>`);
    await globalThis.ChatMessage.create(applyChatMode({
      speaker: globalThis.ChatMessage.getSpeaker?.({ actor: shipActor }) || { alias: shipActor.name },
      content: `<div class="wh-roll-result"><div class="roll-header">🚀 Начало хода — ${esc(shipActor.name)}</div>${lines.join("")}</div>`
    }, chatMode()));
  }

  return { recharged, fires, depressurized };
}

/**
 * Компактная тактическая строка корабля для карты хода в Combat Tracker.
 */
export function buildShipTacticalBarHtml(shipActor, shipToken, targetToken) {
  if (!shipActor || shipActor.type !== "ship") return "";
  const der = shipActor.system?.derived || {};
  const vs = Number(der.chars?.voidShields) || 0;
  const vsDown = Boolean(shipActor.system?.voidShieldsDown);
  const arm = Number(der.chars?.armour) || 0;
  const comps = _itemsArray(shipActor).filter(i => i?.type === "component");
  const fireCount = comps.filter(c => c.system?.status === "fire").length;
  const crippled = Boolean(der.crippled);

  const pills = [];
  pills.push(`<span class="whc-tac-pill ${vsDown ? "bad" : "ok"}" data-tooltip="Пустотные щиты корабля">${vsDown ? "🛡 Щиты: 0 (схлопн.)" : `🛡 VS ${vs}`}</span>`);
  pills.push(`<span class="whc-tac-pill" data-tooltip="Броня корпуса">Броня ${arm}</span>`);
  if (fireCount > 0) pills.push(`<span class="whc-tac-pill bad" data-tooltip="Активные пожары в узлах">🔥 Пожар ×${fireCount}</span>`);
  if (crippled) pills.push(`<span class="whc-tac-pill bad" data-tooltip="Прочность = 0: S орудий вдвое, все криты по шкале 1–11">⚠ Полуразрушен</span>`);

  const geo = targetToken ? computeShipArcAndRange(shipActor, shipToken, targetToken) : null;
  let tgtLine = "";
  if (geo?.hasTarget) {
    const bits = [];
    if (geo.sectorRu) bits.push(`${geo.sectorRu}${geo.relBearing != null ? ` (${geo.relBearing > 0 ? "+" : ""}${Math.round(geo.relBearing)}°)` : ""}`);
    if (geo.dist != null) bits.push(`${geo.dist}${geo.unit ? ` ${geo.unit}` : ""}`);
    if (geo.targetActor?.type === "ship") {
      bits.push(geo.targetShieldsDown ? "VS 0" : `VS ${geo.targetShields}`);
      bits.push(`Броня ${geo.targetArmour}`);
    }
    tgtLine = `<div class="whc-tac-tgt"><span>🎯 <b>${esc(geo.targetName)}</b></span><small>${esc(bits.join(" · "))}</small></div>`;
  }

  return `<div class="whc-tac-bar whc-tac-ship"><div class="whc-tac-pills">${pills.join("")}</div>${tgtLine}</div>`;
}
