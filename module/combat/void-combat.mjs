// module/combat/void-combat.mjs
// Автоматизация пустотного боя (Книга Пустоты v.2):
// геометрия дуг и дистанций в ПЕ, расчёт пустотных щитов и урона корпусу,
// авто-применение критических попаданий к узлам и начало стратегического хода корабля.

import { watchReset, startOfTurnCosts } from "./void-watch.mjs";
import { tickBridgeEffectsAtTurnStart } from "./void-bridge-orders.mjs";
import { tickVoidPsychicAtTurnStart } from "./void-psychic-runtime.mjs";
import { tickShipFires } from "./void-warp-combat.mjs";
import { isShipNodeDown } from "../constants/ship.mjs";
import { effectiveWeapon } from "../constants/ship-quality.mjs";
import { esc } from "../helpers/html.mjs";
import { chatMode, applyChatMode, replaceFlag } from "../helpers/utils.mjs";
import {
  applyShipHullDamageToActor,
  applyIonDestabilizerUnpower,
  selectShipCritTargetComponent,
  applyShipCriticalToActor,
  applyShipCriticalHit
} from "./void-combat-crits.mjs";

export {
  applyShipHullDamageToActor,
  applyIonDestabilizerUnpower,
  selectShipCritTargetComponent,
  applyShipCriticalToActor,
  applyShipCriticalHit
};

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

function _hasShipProp(item, key) {
  return (Array.isArray(item?.system?.shipProps) ? item.system.shipProps : []).some(p => p?.key === key);
}

function _sumShipProp(item, key, defaultRating = 1) {
  return (Array.isArray(item?.system?.shipProps) ? item.system.shipProps : [])
    .filter(p => p?.key === key)
    .reduce((acc, p) => acc + (Number(p.rating) || defaultRating), 0);
}

function _readFlagMap(actor, key) {
  let raw;
  try {
    raw = typeof actor?.getFlag === "function"
      ? actor.getFlag("warhammer-dbc", key)
      : actor?.flags?.["warhammer-dbc"]?.[key];
  } catch {
    raw = actor?.flags?.["warhammer-dbc"]?.[key];
  }
  return (raw && typeof raw === "object" && !Array.isArray(raw)) ? { ...raw } : {};
}

async function _writeFlagMap(actor, key, value) {
  return replaceFlag(actor, "warhammer-dbc", key, value);
}

/**
 * Разбор боевых свойств конкретного корабельного орудия с учётом узлов-улучшений корабля
 * (`Devastating`, `Effective Distance`, `Турбобатареи`, `Volkite`, `Havoc`, `Penetrating`,
 * `Chain Reaction`, `Vapourisation`, `Lifetaker`, `Terminal Penetration`, `Slow Reload`,
 * `Death From the Sky`, `Дестабилизирующие макробатареи`).
 */
export function resolveShipWeaponProperties(weaponItem, shipActor = null) {
  const sys = weaponItem?.system || {};
  const w = sys.weapon || {};
  const wType = String(w.wType || "macrobattery");
  const name = String(weaponItem?.name || "");
  const aspects = String(sys.aspects || "");
  const desc = String(sys.description || "");
  const props = effectiveWeapon(sys).shipProps || sys.shipProps || [];
  weaponItem = { system: { ...sys, shipProps: props } , id: weaponItem?.id };
  const combat = shipActor?.system?.derived?.combat || {};

  const isLance = wType === "lance";
  const isMacro = wType === "macrobattery";
  const isPlasma = wType !== "torpedo" && wType !== "bay"
    && /плазм|plasma|гекатер|звёздных пушек|звездных пушек/i.test(name);

  const penMatch = aspects.match(/Penetrating\s*(?:\(\d+\))?\s*[:;]\s*([^.]+)/i);
  const penText = [penMatch?.[1], ...Array.from(aspects.matchAll(/Penetrating\s*\(([^)]+)\)/gi), m => m[1]),
    ...props.filter(p => p.key === "penetrating").map(p => p.value)].filter(Boolean).join(" ");
  const penetratingArmour = Boolean(penText && /armour|armor|брон/i.test(penText));
  const penetratingShields = Boolean(penText && /void\s*shield|щит/i.test(penText));
  const penetratingHolofields = Boolean(penText && /holofield|голопол/i.test(penText));

  const ownDevastating = _sumShipProp(weaponItem, "devastating", 1);
  const shipDev = combat.devastating || {};
  const devastatingBonus = ownDevastating
    + (Number(shipDev.all) || 0)
    + (isLance ? (Number(shipDev.lance) || 0) : 0)
    + (isPlasma ? (Number(shipDev.plasma) || 0) : 0)
    + (isMacro ? (Number(shipDev.macrobattery) || 0) : 0);

  const ownRange = props.filter(p => p?.key === "effectiveDistance" || p?.key === "longRange").reduce((a, p) => a + (Number(p.rating) || 0), 0);
  const shipRng = combat.effectiveDistance || {};
  const ops = shipActor?.system?.voidStores || {};
  const rangeBonus = ownRange + (ops.rangeGun === weaponItem?.id ? Number(ops.rangeBoost) || 0 : 0)
    + (Number(shipRng.all) || 0)
    + ((isLance || isMacro) && ["port","star"].includes(w.arc) ? Number(shipRng.broadside) || 0 : 0)
    + (isLance ? (Number(shipRng.lance) || 0) : 0)
    + (isPlasma ? (Number(shipRng.plasma) || 0) : 0)
    + (isMacro ? (Number(shipRng.macrobattery) || 0) : 0);

  const volkite = _hasShipProp(weaponItem, "volkite");
  const havoc = _sumShipProp(weaponItem, "havoc", 1);
  const hasVapourisation = _hasShipProp(weaponItem, "vapourisation");
  const chain = props.filter(p => p.key === "chainReaction").map(p => Number(p.rating) || 2);
  if (hasVapourisation) chain.push(2);
  const chainReactionTargets = chain.length ? Math.max(...chain) + chain.length - 1 : 1;
  const lifetakerPerHit = _sumShipProp(weaponItem, "lifetaker", 1);
  const terminalPenetration = props
    .filter(p => p?.key === "terminalPenetration")
    .reduce((m, p) => Math.max(m, Number(p.rating) || 0), 0);
  const slowReload = _hasShipProp(weaponItem, "slowReload");
  const deathFromSky = _hasShipProp(weaponItem, "deathFromSky");
  const isIonDestabilizer = /дестабилизирующ/i.test(name) || /ионный\s+взрыв/i.test(desc);
  const ignoreLongRange = Boolean((isMacro && combat.turboBatteries) || _hasShipProp(weaponItem, "overreach"));
  const barrage = props.find(p => p.key === "barrage");
  const effective = props.find(p => p.key === "effectiveRange");

  return {
    wType,
    isLance,
    isMacro,
    isPlasma,
    volkite,
    havoc,
    penetratingArmour,
    penetratingShields,
    penetratingHolofields,
    devastatingBonus,
    rangeBonus,
    chainReactionTargets,
    lifetakerPerHit,
    terminalPenetration,
    slowReload,
    deathFromSky,
    isIonDestabilizer,
    ignoreLongRange,
    nonLethal: _hasShipProp(weaponItem, "nonLethal"),
    barrage: /½|1\/2/.test(barrage?.value) ? 0.5 : Number(barrage?.rating) || 0,
    effective,
    aimerBonus: (ops.power === "weapon" && ops.powerGun === weaponItem?.id ? 5 : 0)
      + (isMacro ? Number(combat.macroAimer)||0 : wType === "torpedo" ? Number(combat.torpedoAimer)||0 : 0)
  };
}

/** Записать орудие с Slow Reload на перезарядку (по умолчанию 2: пропуск текущего и следующего СХ). */
export async function markShipWeaponSlowReload(shipActor, weaponId, turns = 2) {
  if (!shipActor || !weaponId) return {};
  const map = _readFlagMap(shipActor, "slowReload");
  map[String(weaponId)] = Math.max(1, Math.floor(Number(turns) || 2));
  await _writeFlagMap(shipActor, "slowReload", map);
  return map;
}

/** Снять статус перезарядки Slow Reload с орудия вручную. */
export async function clearShipWeaponSlowReload(shipActor, weaponId) {
  if (!shipActor || !weaponId) return {};
  const map = _readFlagMap(shipActor, "slowReload");
  delete map[String(weaponId)];
  await _writeFlagMap(shipActor, "slowReload", map);
  return map;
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
  const sector = abs < 45 ? "prow" : abs > 135 ? "aft" : (rel > 0 ? "star" : "port");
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
  if (wt === "nova" || (wt === "torpedo" && st !== "battleship")) return Math.abs(relBearing) < 45;
  if (arc === "keel") return true;
  if (arc === "dorsal") return Math.abs(relBearing) <= 135;
  if (arc === "prow") return prowWide ? Math.abs(relBearing) <= 135 : Math.abs(relBearing) < 45;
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
    size: globalThis.canvas.dimensions?.size,
    distance: globalThis.canvas.dimensions?.distance,
    units: String(globalThis.canvas.scene?.grid?.units || "").trim(),
    measure: (p1, p2) => globalThis.canvas.grid?.measurePath?.([p1, p2])?.distance
  } : null);

  if (grid?.measure) {
    try { dist = grid.measure(a, b); } catch { dist = null; }
  }
  if (!Number.isFinite(dist) || dist < 0) {
    const { size, distance = 1 } = grid ?? {};
    dist = size > 0 && distance > 0 ? Math.hypot(b.x - a.x, b.y - a.y) / size * distance : null;
  }
  const units = String(grid?.units || "").trim();
  if (dist != null && Number.isFinite(dist)) {
    out.dist = Math.round(dist * 10) / 10;
    out.unit = units;
    out.isVU = /пе|vu|void/i.test(units);
  }

  // Сравниваем с границами до округления. Для диалога дальность уже включает профиль боеприпаса.
  out.evaluateWeapon = (item, overrides) => _evalWeaponGeo(item, shipActor, out.relBearing, dist, out.isVU, overrides);
  return out;
}

function _evalWeaponGeo(item, shipActor, relBearing, dist, isVU, overrides = {}) {
  const w = item?.system ? effectiveWeapon(item.system) : (item || {});
  const props = overrides.props ?? resolveShipWeaponProperties(item, shipActor);
  const arc = String(item?.system?.weapon?.arc || w.arc || "");
  const range = Math.max(0, overrides.range ?? ((Number(w.range) || 0) + props.rangeBonus));
  const hasVoidBallistics = Boolean(shipActor?.system?.derived?.crewTalents?.flags?.voidBallistics);
  const maxRange = range * (hasVoidBallistics ? 3 : 2);
  const arcOk = evaluateShipWeaponArc(item, shipActor?.system?.derived?.shipType || shipActor?.system?.shipType, relBearing);
  let band = null;
  let outOfRange = false;
  if (isVU && dist != null && range > 0) {
    if (dist > maxRange) {
      outOfRange = true;
      band = props.ignoreLongRange ? 0 : -10;
    } else if (dist > range * 2) {
      band = -30;
    } else if (dist < range / 2) {
      band = 10;
    } else if (dist <= range) {
      band = 0;
    } else {
      band = props.ignoreLongRange ? 0 : -10;
    }
  }
  return {
    arc,
    arcAbbr: SHIP_ARC_ABBR[arc] || "",
    arcOk,
    range,
    maxRange,
    rangeBonus: props.rangeBonus,
    ignoreLongRange: props.ignoreLongRange,
    band,
    outOfRange
  };
}

/**
 * Чистый расчёт прохождения залпа через Пустотные щиты и Броню корпуса.
 * Макробатареи (sumDamage=true): щиты гасят слабейшие попадания, броня вычитается из суммы.
 * Лэнсы/Торпеды/Нова (sumDamage=false): броня (если не игнорируется) вычитается из каждого попадания.
 * Поддерживает `volkite` (удвоение прошедших щиты попаданий), `flickeringShield` (1d10 ≤ 3: щит
 * локально перегружается и не отменяет попадание) и `isIonDestabilizer` (0 HI, обесточивает 1 узел / 5 урона).
 */
export function resolveVoidShieldsAndHull({
  rawDamages = [],
  voidShields = 0,
  armour = 0,
  ignoreArmour = false,
  shieldsApply = true,
  sumDamage = true,
  orderedVolley = false,
  critTriggered = false,
  volkite = false,
  flickeringShield = false,
  flickerRolls = null,
  rng = Math.random,
  isIonDestabilizer = false
} = {}) {
  const hits = (Array.isArray(rawDamages) ? rawDamages : [])
    .map(n => Math.max(0, Number(n) || 0));
  const vs = Math.max(0, Number(voidShields) || 0);
  const arm = Math.max(0, Number(armour) || 0);

  const ordered = sumDamage && !orderedVolley ? [...hits].sort((a, b) => a - b) : [...hits];
  let shieldsUsed = 0;
  let flickerFailed = 0;
  const flickerDetails = [];
  let passed = [];

  if (!shieldsApply || vs <= 0 || ordered.length === 0) {
    passed = ordered.slice();
  } else if (!flickeringShield) {
    shieldsUsed = Math.min(vs, ordered.length);
    passed = ordered.slice(shieldsUsed);
  } else {
    let shieldsLeft = vs;
    let rollIdx = 0;
    for (const dmg of ordered) {
      if (shieldsLeft > 0) {
        shieldsLeft -= 1;
        const rVal = Array.isArray(flickerRolls) && flickerRolls[rollIdx] != null
          ? Number(flickerRolls[rollIdx])
          : (Math.floor((typeof rng === "function" ? rng() : Math.random()) * 10) + 1);
        rollIdx += 1;
        if (rVal <= 3) {
          flickerFailed += 1;
          flickerDetails.push({ roll: rVal, failed: true, dmg });
          passed.push(dmg);
        } else {
          shieldsUsed += 1;
          flickerDetails.push({ roll: rVal, failed: false, dmg });
        }
      } else {
        passed.push(dmg);
      }
    }
  }

  const overloaded = Boolean(shieldsApply && vs > 0 && ordered.length >= vs);
  let volkiteApplied = false;
  if (volkite && passed.length > 0) {
    passed = passed.flatMap(v => [v, v]);
    volkiteApplied = true;
  }

  let hullDamage = 0;
  let ionUnpoweredCount = 0;
  if (passed.length > 0) {
    const total = passed.reduce((acc, v) => acc + v, 0);
    if (isIonDestabilizer) {
      hullDamage = 0;
      ionUnpoweredCount = Math.floor(total / 5);
    } else if (sumDamage) {
      hullDamage = ignoreArmour ? total : Math.max(0, total - arm);
    } else {
      hullDamage = passed.reduce((acc, v) => acc + (ignoreArmour ? v : Math.max(0, v - arm)), 0);
    }
    if (!isIonDestabilizer && critTriggered && hullDamage === 0) hullDamage = 1;
  }

  return {
    hitsTotal: ordered.length,
    shieldsUsed,
    flickerFailed,
    flickerDetails,
    overloaded,
    volkiteApplied,
    hitsAfterShields: passed.length,
    passedDamages: passed,
    hullDamage,
    ionUnpoweredCount
  };
}

/**
 * Автоматика начала Стратегического Хода корабля:
 * 1) Восстанавливает схлопнутые Пустотные Щиты, если генератор щитов исправен;
 * 2) Обновляет счётчики Медленной Перезарядки (`Slow Reload`);
 * 3) Проверяет горящие и разгерметизированные узлы и выводит сводку в чат.
 */
export async function resolveShipTurnStart(shipActor, { postChat = true } = {}) {
  if (!shipActor || shipActor.type !== "ship") {
    return { recharged: false, fires: [], depressurized: [], stillReloading: [], reloadedReady: [] };
  }
  const comps = _itemsArray(shipActor).filter(i => i?.type === "component");
  const vsNodes = comps.filter(c => c.system?.kind === "voidShield");
  const vsBase = Number(shipActor.system?.derived?.voidShieldsBase ?? shipActor.system?.derived?.chars?.voidShields) || 0;
  const vsWorking = vsNodes.length
    ? vsNodes.some(c => !isShipNodeDown(c.system))
    : vsBase > 0;

  const combatId = globalThis.game?.combat?.id || "";
  const isNewCombat = Boolean(combatId && shipActor.system?.voidStores?.combatId && shipActor.system.voidStores.combatId !== combatId);
  const reset = watchReset(shipActor, vsWorking, combatId);
  const recharged = vsWorking && !!(shipActor.system?.voidShieldsDown || shipActor.system?.voidStores?.shieldSpent || shipActor.system?.voidStores?.halfShields);
  if (typeof shipActor.update === "function") {
    const plan = combatId ? startOfTurnCosts(shipActor, combatId) : null;
    if (plan?.changes.length) await shipActor.updateEmbeddedDocuments("Item", plan.changes);
    const patch = { ...reset, ...plan?.patch };
    if (Object.keys(patch).length) await shipActor.update(patch);
  }

  // Slow Reload cooldown tick: 2 → 1 (пропускает этот СХ) → 0 (готово к бою).
  const slowMap = _readFlagMap(shipActor, "slowReload");
  const nextSlow = {};
  const stillReloading = [];
  const reloadedReady = [];
  let slowChanged = false;
  for (const [id, rawTurns] of Object.entries(slowMap)) {
    const turns = Math.floor(Number(rawTurns) || 0);
    if (turns <= 0) { slowChanged = true; continue; }
    const comp = comps.find(c => c.id === id);
    const label = comp?.name || id;
    const rem = turns - 1;
    slowChanged = true;
    if (rem > 0) {
      nextSlow[id] = rem;
      stillReloading.push(label);
    } else {
      reloadedReady.push(label);
    }
  }
  if (slowChanged) {
    await _writeFlagMap(shipActor, "slowReload", nextSlow);
  }

  const bridgeTick = await tickBridgeEffectsAtTurnStart(shipActor, { resetCombat: isNewCombat });
  const psychicTick = await tickVoidPsychicAtTurnStart(shipActor, { resetCombat: isNewCombat });
  const fireTick = await tickShipFires(shipActor, { postChat: false, onTurnStart: true });

  const fires = comps.filter(c => c.system?.status === "fire").map(c => c.name);
  const depressurized = comps.filter(c => c.system?.status === "depressurized").map(c => c.name);

  if (postChat && (recharged || fires.length || depressurized.length || stillReloading.length || reloadedReady.length || bridgeTick.repaired.length || fireTick.burningCount > 0) && globalThis.ChatMessage?.create) {
    const lines = [];
    const capacity = Number(shipActor.system?.derived?.voidShieldsBase ?? vsBase);
    const vsRestored = reset["system.voidStores.halfShields"] ? Math.ceil(capacity / 2) : capacity;
    if (recharged) lines.push(`<div class="roll-outcome"><span class="roll-success">🛡 Пустотные щиты восстановлены (${vsRestored} VS).</span></div>`);
    if (bridgeTick.repaired.length) lines.push(`<div class="roll-outcome"><span class="roll-success">🔧 Срочный ремонт завершён: ${esc(bridgeTick.repaired.map(r => r.name).join(", "))}</span></div>`);
    if (reloadedReady.length) lines.push(`<div class="roll-outcome"><span class="roll-success">✅ Перезарядка завершена: ${esc(reloadedReady.join(", "))}</span></div>`);
    if (stillReloading.length) lines.push(`<div class="roll-damage-meta">⏳ Медленная перезарядка (пропускает этот СХ): <b>${esc(stillReloading.join(", "))}</b></div>`);
    if (fireTick.summary) lines.push(`<div class="dmg-critical-block">${esc(fireTick.summary)}</div>`);
    else if (fires.length) lines.push(`<div class="dmg-critical-block"><b>🔥 Пожар на борту (${fires.length}):</b> ${esc(fires.join(", "))}</div>`);
    if (depressurized.length) lines.push(`<div class="roll-damage-meta">💨 Разгерметизация: <b>${esc(depressurized.join(", "))}</b> — работает только в пустотных костюмах.</div>`);
    await globalThis.ChatMessage.create(applyChatMode({
      speaker: globalThis.ChatMessage.getSpeaker?.({ actor: shipActor }) || { alias: shipActor.name },
      content: `<div class="wh-roll-result"><div class="roll-header">🚀 Начало хода — ${esc(shipActor.name)}</div>${lines.join("")}</div>`
    }, chatMode()));
  }

  return { recharged, fires, depressurized, stillReloading, reloadedReady, bridgeTick, psychicTick, fireTick };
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
