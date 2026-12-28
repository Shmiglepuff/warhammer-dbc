import { modifier as fleetModifier } from "../constants/necrons/runtime.mjs";
// module/combat/void-warp-combat.mjs
// ════════════════════════════════════════════════════════════════════════
//  Варп-бой (WARP_COMBAT_TABLES: Поворот / Ход / Огонь), авто-распространение
//  пожаров на палубах (CP −1d5, CM −1d10, повреждение + перекидывание огня)
//  и альтернативный абордаж через CP/CM (Книга Пустоты v.2).
//  Строго L3 (combat): импортирует только constants/, helpers/,
//  void-bridge-orders.mjs и void-psychic-runtime.mjs (без цикла с void-combat).
// ════════════════════════════════════════════════════════════════════════

import { WARP_COMBAT_TABLES } from "../constants/ship-combat.mjs";
import { crewRatingSkill } from "../constants/ship.mjs";
import { signedDeg } from "../helpers/test.mjs";
import { esc } from "../helpers/html.mjs";
import { chatMode, applyChatMode, replaceFlag } from "../helpers/utils.mjs";
import {
  appendShipDamageLog,
  isIntegralComponent,
  normalizeCompartmentStatus
} from "../helpers/ship-damage.mjs";
import {
  getBridgeEffect,
  consumeBridgeEffect,
  summarizeBridgeEffectModifiers
} from "./void-bridge-orders.mjs";
import { getActiveVoidPsychicEffects } from "./void-psychic-runtime.mjs";

const FLAG_NS = "warhammer-dbc";
const WARP_FLAG = "warpCombat";
const FIRE_TURNS_FLAG = "fireTurns";
const PROTECTED_SPREAD_KINDS = new Set(["hull", "bridge", "drive", "warp"]);

/** Структурированные исходы таблиц боя в Варпе (соответствуют WARP_COMBAT_TABLES). */
export const WARP_COMBAT_OUTCOMES = Object.freeze({
  turn: Object.freeze([
    Object.freeze({ min: 1, max: 2, code: "reverse_turn", name: "Течение сносит поворот", reverse: true,  text: WARP_COMBAT_TABLES.turn[0] }),
    Object.freeze({ min: 3, max: 5, code: "delay",        name: "Задержка поворота",      delayVU: 2,     text: WARP_COMBAT_TABLES.turn[1] }),
    Object.freeze({ min: 6, max: 8, code: "normal",       name: "Чистый манёвр",                          text: WARP_COMBAT_TABLES.turn[2] }),
    Object.freeze({ min: 9, max: 10, code: "free_45",     name: "Варп-вихрь (+45°)",      extraTurnDeg: 45, text: WARP_COMBAT_TABLES.turn[3] })
  ]),
  move: Object.freeze([
    Object.freeze({ min: 1, max: 2, code: "drift_1d5", name: "Обратное течение",    driftFormula: "1d5", text: WARP_COMBAT_TABLES.move[0] }),
    Object.freeze({ min: 3, max: 5, code: "half_spd",  name: "Вязкий эфир (½ SPD)", speedMult: 0.5,      text: WARP_COMBAT_TABLES.move[1] }),
    Object.freeze({ min: 6, max: 8, code: "normal",    name: "Нормальное движение",                      text: WARP_COMBAT_TABLES.move[2] }),
    Object.freeze({ min: 9, max: 10, code: "boost_1d5", name: "Попутный поток",     boostFormula: "1d5", text: WARP_COMBAT_TABLES.move[3] })
  ]),
  fire: Object.freeze([
    Object.freeze({ min: 1, max: 1, code: "mirror",       name: "Зеркало",        selfHit: true,                      text: WARP_COMBAT_TABLES.fire[0] }),
    Object.freeze({ min: 2, max: 3, code: "deflect",      name: "Отклонение",     autoMiss: true,                     text: WARP_COMBAT_TABLES.fire[1] }),
    Object.freeze({ min: 4, max: 5, code: "flicker",      name: "Мерцание (VS×2)", doubleShields: true,               text: WARP_COMBAT_TABLES.fire[2] }),
    Object.freeze({ min: 6, max: 7, code: "normal",       name: "Проплавление",                                       text: WARP_COMBAT_TABLES.fire[3] }),
    Object.freeze({ min: 8, max: 9, code: "echo",         name: "Духовное эхо",   bonusHits: 1, enemyCmFormula: "1d5", text: WARP_COMBAT_TABLES.fire[4] }),
    Object.freeze({ min: 10, max: 10, code: "breakthrough", name: "Варп-прорыв",  ignoreShields: true, autoCrit: true, text: WARP_COMBAT_TABLES.fire[5] })
  ])
});

const KIND_LABELS = Object.freeze({ turn: "Поворот", move: "Движение", fire: "Стрельба" });

function _itemsArray(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  return [...(actor.items.values?.() ?? actor.items ?? [])];
}

function _readFlag(actor, key, fallback = null) {
  let raw;
  try {
    raw = typeof actor?.getFlag === "function"
      ? actor.getFlag(FLAG_NS, key)
      : actor?.flags?.[FLAG_NS]?.[key];
  } catch {
    raw = actor?.flags?.[FLAG_NS]?.[key];
  }
  return raw !== undefined ? raw : fallback;
}

async function _writeFlag(actor, key, value) {
  return replaceFlag(actor, FLAG_NS, key, value);
}

async function _rollDie(sides, forced = null, rng = Math.random) {
  if (forced != null && Number.isFinite(Number(forced))) {
    return Math.max(1, Math.floor(Number(forced)));
  }
  if (typeof globalThis.Roll === "function") {
    try {
      const r = await (new globalThis.Roll(`1d${sides}`)).evaluate();
      return Math.max(1, Number(r.total) || 1);
    } catch { /* fallback */ }
  }
  return Math.floor((typeof rng === "function" ? rng() : Math.random()) * sides) + 1;
}

/** Находится ли корабль в режиме боя в Варпе (−10 DT, нет МЛА и абордажа). */
export function isShipInWarpCombat(ship) {
  return Boolean(_readFlag(ship, WARP_FLAG, false));
}

/** Переключить режим боя в Варпе на корабле. */
export async function setShipWarpCombat(ship, enabled) {
  const next = Boolean(enabled);
  await _writeFlag(ship, WARP_FLAG, next);
  return next;
}

/**
 * Бросок по таблице боя в Варпе (`kind = "turn" | "move" | "fire"`).
 * Учитывает активный приказ «Варп-наведение» (`warpGuidance`) — если он покрывает
 * выбранное действие, бросок влияния варпа обходится (и эффект потребляется).
 */
export async function rollWarpCombatTable(ship, kind, {
  forcedRoll = null,
  forcedSubRoll = null,
  shift = 0,
  postChat = true,
  rng = Math.random
} = {}) {
  const table = WARP_COMBAT_OUTCOMES[kind];
  if (!table) throw new RangeError(`Неизвестная таблица варп-боя: ${kind}`);

  const guidance = ship ? getBridgeEffect(ship, "warpGuidance") : null;
  const ignoreScope = String(guidance?.data?.ignoreWarpRoll || "");
  const coversKind = ignoreScope === "both"
    || (ignoreScope === "fire" && kind === "fire")
    || (ignoreScope === "maneuver" && (kind === "turn" || kind === "move"));

  if (guidance && coversKind && !shift) {
    if (ignoreScope !== "both") {
      await consumeBridgeEffect(ship, "warpGuidance");
    }
    const bypassed = {
      kind,
      kindLabel: KIND_LABELS[kind] || kind,
      bypassed: true,
      roll: null,
      code: "normal",
      name: "Варп-наведение (игнор)",
      text: "Навигатор удержал корабль в стабильном потоке — бросок влияния варпа проигнорирован.",
      subRoll: null
    };
    if (postChat && globalThis.ChatMessage?.create && ship) {
      const payload = {
        speaker: globalThis.ChatMessage.getSpeaker?.({ actor: ship }) || { alias: ship.name },
        content: `<div class="wh-roll-result"><div class="roll-header">🌀 Варп-бой (${esc(bypassed.kindLabel)}) — ${esc(ship.name)}</div><div class="roll-outcome"><span class="roll-success">${esc(bypassed.name)}</span></div><div class="roll-distort-desc">${esc(bypassed.text)}</div></div>`
      };
      await globalThis.ChatMessage.create(globalThis.game ? applyChatMode(payload, chatMode()) : payload);
    }
    return bypassed;
  }

  const rawRoll = await _rollDie(10, forcedRoll, rng);
  const maxShift = guidance?.data?.rideTheWavesPb ? Number(guidance.data.rideTheWavesPb) : Math.abs(Number(shift) || 0);
  const clampedShift = shift
    ? Math.max(-maxShift, Math.min(maxShift, Math.trunc(Number(shift))))
    : 0;
  const finalRoll = Math.max(1, Math.min(10, rawRoll + clampedShift));
  const outcome = table.find(row => finalRoll >= row.min && finalRoll <= row.max) || table[0];

  let subRoll = null;
  if (outcome.driftFormula || outcome.boostFormula || outcome.enemyCmFormula) {
    subRoll = await _rollDie(5, forcedSubRoll, rng);
  }

  const res = {
    kind,
    kindLabel: KIND_LABELS[kind] || kind,
    bypassed: false,
    rawRoll,
    shift: clampedShift,
    roll: finalRoll,
    ...outcome,
    subRoll
  };

  if (postChat && globalThis.ChatMessage?.create && ship) {
    const subNote = outcome.driftFormula ? `Смещение: <b>${subRoll} ПЕ</b>`
      : outcome.boostFormula ? `Ускорение: <b>+${subRoll} ПЕ</b>`
      : outcome.enemyCmFormula ? `Потеря морали цели: <b>−${subRoll} CM</b>`
      : "";
    const payload = {
      speaker: globalThis.ChatMessage.getSpeaker?.({ actor: ship }) || { alias: ship.name },
      content: `<div class="wh-roll-result">
        <div class="roll-header">🌀 Варп-бой (${esc(res.kindLabel)}) — ${esc(ship.name)}</div>
        <div class="roll-dice">1d10: <b>${rawRoll}</b>${clampedShift ? ` ${clampedShift > 0 ? `+${clampedShift}` : `−${-clampedShift}`} = <b>${finalRoll}</b>` : ""}</div>
        <div class="roll-outcome"><span class="${res.code === "mirror" || res.code === "deflect" || res.code === "reverse_turn" || res.code === "drift_1d5" ? "roll-failure" : "roll-success"}">${esc(res.name)}</span></div>
        ${subNote ? `<div class="roll-damage-meta">${subNote}</div>` : ""}
        <div class="roll-distort-desc">${esc(res.text)}</div>
      </div>`
    };
    await globalThis.ChatMessage.create(globalThis.game ? applyChatMode(payload, chatMode()) : payload);
  }

  return res;
}

/**
 * Авто-тик и распространение пожаров на борту корабля (Книга Пустоты v.2):
 *  - Каждый горящий узел наносит CP −1d5 и CM −1d10 (с учётом талантов и приказов Триаж/Держитесь!).
 *  - Если очаг не был потушен с прошлого СХ (`fireTurns >= 1`), узел переходит в «Повреждён»
 *    и огонь перекидывается на случайный целый некритический отсек (кроме мостика/двигателей, пока есть другие).
 */
export async function tickShipFires(ship, {
  postChat = true,
  onTurnStart = false,
  rng = Math.random,
  cpRolls = null,
  cmRolls = null
} = {}) {
  if (!ship || ship.type !== "ship") {
    return { burningCount: 0, totalCpLoss: 0, totalCmLoss: 0, damagedFromFire: [], spreadTo: [], summary: "" };
  }
  const comps = _itemsArray(ship).filter(i => i?.type === "component" && i.system?.kind !== "hull");
  const burning = comps.filter(c => normalizeCompartmentStatus(c.system) === "fire");
  const prevTurns = { ...(_readFlag(ship, FIRE_TURNS_FLAG, {}) || {}) };
  const nextTurns = {};

  if (!burning.length) {
    if (Object.keys(prevTurns).length) await _writeFlag(ship, FIRE_TURNS_FLAG, {});
    return { burningCount: 0, totalCpLoss: 0, totalCmLoss: 0, damagedFromFire: [], spreadTo: [], summary: "" };
  }

  const crewTalents = ship.system?.derived?.crewTalents || {};
  const bridgeMods = summarizeBridgeEffectModifiers(ship);
  const cpMitigate = (Number(crewTalents.cpLossReduce) || 0) + (Number(bridgeMods.cpLossReduce) || 0);
  const cmMitigate = (Number(crewTalents.moraleLossReduce) || 0) + (Number(bridgeMods.cmLossReduce) || 0);

  let totalCpLoss = 0;
  let totalCmLoss = 0;
  const damagedFromFire = [];
  const spreadTo = [];
  const newlyIgnitedIds = new Set();

  for (let idx = 0; idx < burning.length; idx++) {
    const comp = burning[idx];
    const prevCount = Math.max(0, Number(prevTurns[comp.id]) || 0);
    // При автоматическом начале хода свежий очаг (prevCount === 0) даёт экипажу
    // один СХ на «Тушение Пожара» без двойного списания CP/CM.
    if (onTurnStart && prevCount < 1) {
      nextTurns[comp.id] = 1;
      continue;
    }
    const forcedCp = Array.isArray(cpRolls) ? cpRolls[idx] : null;
    const forcedCm = Array.isArray(cmRolls) ? cmRolls[idx] : null;
    const rawCp = await _rollDie(5, forcedCp, rng);
    const rawCm = await _rollDie(10, forcedCm, rng);
    totalCpLoss += Math.max(1, rawCp - cpMitigate);
    totalCmLoss += Math.max(1, rawCm - cmMitigate);

    if (prevCount >= 1) {
      // Очаг горел целый СХ и не был потушен → узел повреждается, огонь идёт дальше.
      if (typeof comp.update === "function") {
        await comp.update({
          "system.status": "damaged",
          "system.damaged": true,
          "flags.warhammer-dbc.underlyingFault": null
        });
      }
      damagedFromFire.push({ id: comp.id, name: comp.name });
      await appendShipDamageLog(ship, {
        ts: Date.now(), compId: comp.id, compName: comp.name,
        status: "damaged", critRoll: null, note: "Пожар выжег отсек → Повреждён"
      });

      const intactNonCore = comps.filter(c =>
        c.id !== comp.id
        && !newlyIgnitedIds.has(c.id)
        && !isIntegralComponent(c)
        && !PROTECTED_SPREAD_KINDS.has(String(c.system?.kind || ""))
        && normalizeCompartmentStatus(c.system) === "intact"
      );
      const intactFallback = intactNonCore.length ? intactNonCore : comps.filter(c =>
        c.id !== comp.id
        && !newlyIgnitedIds.has(c.id)
        && !isIntegralComponent(c)
        && c.system?.kind !== "hull"
        && normalizeCompartmentStatus(c.system) === "intact"
      );
      if (intactFallback.length) {
        const pickIdx = Math.min(
          intactFallback.length - 1,
          Math.floor((typeof rng === "function" ? rng() : Math.random()) * intactFallback.length)
        );
        const nextComp = intactFallback[pickIdx];
        newlyIgnitedIds.add(nextComp.id);
        if (typeof nextComp.update === "function") {
          await nextComp.update({ "system.status": "fire", "system.damaged": false });
        }
        nextTurns[nextComp.id] = 1;
        spreadTo.push({ id: nextComp.id, name: nextComp.name, fromName: comp.name });
        await appendShipDamageLog(ship, {
          ts: Date.now(), compId: nextComp.id, compName: nextComp.name,
          status: "fire", critRoll: null, note: `Огонь перекинулся из отсека «${comp.name}»`
        });
      }
    } else {
      nextTurns[comp.id] = 1;
    }
  }

  await _writeFlag(ship, FIRE_TURNS_FLAG, nextTurns);

  const curCp = Number(ship.system?.crew?.population) || 0;
  const curCm = Number(ship.system?.crew?.morale) || 0;
  const nextCp = Math.max(0, curCp - totalCpLoss);
  const nextCm = Math.max(0, curCm - totalCmLoss);
  if ((totalCpLoss > 0 || totalCmLoss > 0) && typeof ship.update === "function") {
    await ship.update({
      "system.crew.population": nextCp,
      "system.crew.morale": nextCm
    });
  }

  const parts = [];
  if (totalCpLoss > 0 || totalCmLoss > 0) {
    parts.push(`🔥 Пожар (${burning.length}): −${totalCpLoss} CP, −${totalCmLoss} CM`);
  } else {
    parts.push(`🔥 Пожар на борту (${burning.length}): ${burning.map(c => c.name).join(", ")} — потушите за этот СХ, иначе узел выгорит и огонь перекинется (CP −1d5, CM −1d10)`);
  }
  if (damagedFromFire.length) parts.push(`выгорели → Повреждён: ${damagedFromFire.map(x => x.name).join(", ")}`);
  if (spreadTo.length) parts.push(`огонь перекинулся на: ${spreadTo.map(x => x.name).join(", ")}`);
  const summary = parts.join(" · ");

  if (postChat && globalThis.ChatMessage?.create) {
    const payload = {
      speaker: globalThis.ChatMessage.getSpeaker?.({ actor: ship }) || { alias: ship.name },
      content: `<div class="wh-roll-result">
        <div class="roll-header">🔥 Распространение пожаров — ${esc(ship.name)}</div>
        <div class="roll-damage-meta">${esc(summary)}</div>
        <div class="roll-threshold">Экипаж: CP ${curCp} → <b>${nextCp}</b> · CM ${curCm} → <b>${nextCm}</b></div>
      </div>`
    };
    await globalThis.ChatMessage.create(globalThis.game ? applyChatMode(payload, chatMode()) : payload);
  }

  return {
    burningCount: burning.length,
    totalCpLoss,
    totalCmLoss,
    prevCp: curCp,
    nextCp,
    prevCm: curCm,
    nextCm,
    damagedFromFire,
    spreadTo,
    summary
  };
}

/** Общий модификатор Command для обоих вариантов абордажа, без TR и сравнения CP/HI. */
export function boardingCommandModifier(ship, isDefender, bridge = null) {
  if (!ship) return 0;
  const der = ship.system?.derived || {};
  const talents = der.crewTalents || {};
  const psy = getActiveVoidPsychicEffects(ship).active;
  // Подготовка данных уже исключила штраф морали у дисциплинарного офицера.
  // Штраф за малочисленный экипаж при этом остаётся.
  const common = (Number(der.penalties?.command) || 0) + (Number(talents.boardingBonus) || 0)
    + (Number(talents.commandBonus) || 0);
  if (!isDefender) return common + Math.min(30,fleetModifier(ship,"boarding")) + (Number(psy?.unseenStandard?.data?.boardingBonus) || 0);

  // boardingDef на листе — сумма. При расчёте берём отдельно корпус и текущие эффекты.
  const hull = Number(der.crewMods?.hullBoardingDef ?? der.crewMods?.boardingDef) || 0;
  const repel = Number((bridge ?? summarizeBridgeEffectModifiers(ship)).repelBoardersBonus) || 0;
  const labyrinth = (psy?.darkLabyrinth || psy?.dimensionalLabyrinth) ? 20 : 0;
  return common + hull + repel + labyrinth;
}

function _boardingProfile(ship, isDefender, extraMod = 0, skillOverride = null) {
  const der = ship?.system?.derived || {};
  const talents = der.crewTalents || {};
  const bridge = summarizeBridgeEffectModifiers(ship);
  const commandMod = boardingCommandModifier(ship, isDefender, bridge);
  const baseCR = (Number(der.crewRatingOverride) || crewRatingSkill(ship?.system?.crew?.rating, 30))
    + (Number(der.combat?.crBonus) || 0);
  const baseSkill = skillOverride != null && Number.isFinite(Number(skillOverride))
    ? Number(skillOverride)
    : baseCR;

  const tr = Number(der.chars?.turretRating) || 0;
  const cp = Number(ship?.system?.crew?.population) || 0;
  const cm = Number(ship?.system?.crew?.morale) || 0;
  const hi = Number(ship?.system?.hullIntegrity?.value) || 0;
  const cpReduce = (Number(talents.cpLossReduce) || 0) + (Number(bridge.cpLossReduce) || 0);
  const cmReduce = (Number(talents.moraleLossReduce) || 0) + (Number(bridge.cmLossReduce) || 0);

  return {
    baseSkill, commandMod,
    tr, cp, cm, hi, cpReduce, cmReduce, extraMod: Number(extraMod) || 0
  };
}

/**
 * Альтернативное разрешение Абордажа через потери CP и CM (вместо ручной стычки):
 * учитывает таланты экипажа (`Boarder`, `By the Captain's Will`, `Disciplinary Officer`),
 * приказы мостика (`repelBoarders`, `triage`, `holdFast`), психотехники (`Dark Labyrinth`,
 * `Dimensional Labyrinth`, `Unseen Standard`), превосходство в CP/HI и турелях.
 */
export async function resolveBoardingCpCm(attackerShip, defenderShip, {
  attackerDos = null,
  defenderDos = null,
  attackerMod = 0,
  defenderMod = 0,
  attackerSkill = null,
  defenderSkill = null,
  applyDamage = true,
  postChat = true,
  rng = Math.random
} = {}) {
  if (!attackerShip || !defenderShip) return { ok: false, reason: "missing-ships" };

  const atk = _boardingProfile(attackerShip, false, attackerMod, attackerSkill);
  const def = _boardingProfile(defenderShip, true, defenderMod, defenderSkill);

  const cpDiff = Math.floor(Math.abs(atk.cp - def.cp) / 10) * 10;
  const hiDiff = Math.floor(Math.abs(atk.hi - def.hi) / 10) * 10;

  const atkThr = atk.baseSkill + atk.commandMod + atk.tr * 10
    + (atk.cp >= def.cp ? cpDiff : 0) + (atk.hi >= def.hi ? hiDiff : 0) + atk.extraMod;
  const defThr = def.baseSkill + def.commandMod + def.tr * 10
    + (def.cp > atk.cp ? cpDiff : 0) + (def.hi > atk.hi ? hiDiff : 0) + def.extraMod;

  let atkRoll = null, defRoll = null;
  let atkDeg, defDeg;
  if (attackerDos != null && Number.isFinite(Number(attackerDos))) {
    atkDeg = Math.trunc(Number(attackerDos));
  } else {
    atkRoll = await _rollDie(100, null, rng);
    atkDeg = signedDeg(atkRoll, atkThr);
  }
  if (defenderDos != null && Number.isFinite(Number(defenderDos))) {
    defDeg = Math.trunc(Number(defenderDos));
  } else {
    defRoll = await _rollDie(100, null, rng);
    defDeg = signedDeg(defRoll, defThr);
  }

  const net = atkDeg - defDeg;
  const netAbs = Math.abs(net);

  const rollLoss = async (count, reduce) => {
    if (count <= 0) return 0;
    let sum = 0;
    for (let i = 0; i < count; i++) sum += await _rollDie(5, null, rng);
    return Math.max(1, sum - reduce);
  };

  let attackerCpLoss, attackerCmLoss = 0;
  let defenderCpLoss, defenderCmLoss = 0;
  let verdict = "stalemate";
  let verdictLabel = "Ничья — бой на палубах продолжается";

  if (net > 0) {
    defenderCpLoss = await rollLoss(netAbs, def.cpReduce);
    defenderCmLoss = await rollLoss(netAbs, def.cmReduce);
    attackerCpLoss = netAbs >= 2 ? await rollLoss(1, atk.cpReduce) : 0;
    const defNextCp = Math.max(0, def.cp - defenderCpLoss);
    const defNextCm = Math.max(0, def.cm - defenderCmLoss);
    if (defNextCp <= 0 || defNextCm <= 0 || (netAbs >= 5 && defNextCm <= 20)) {
      verdict = "captured";
      verdictLabel = `Захват! «${defenderShip.name}» взят на абордаж`;
    } else {
      verdict = "attacker_advantage";
      verdictLabel = `Атакующие теснят защитников (+${netAbs} чист. СУ)`;
    }
  } else if (net < 0) {
    attackerCpLoss = await rollLoss(netAbs, atk.cpReduce);
    attackerCmLoss = await rollLoss(netAbs, atk.cmReduce);
    defenderCpLoss = netAbs >= 2 ? await rollLoss(1, def.cpReduce) : 0;
    const atkNextCp = Math.max(0, atk.cp - attackerCpLoss);
    const atkNextCm = Math.max(0, atk.cm - attackerCmLoss);
    if (netAbs >= 3 || atkNextCp <= 10 || atkNextCm <= 20) {
      verdict = "repelled";
      verdictLabel = `Абордаж отбит! Защитники «${defenderShip.name}» удержали палубы`;
    } else {
      verdict = "defender_advantage";
      verdictLabel = `Защитники перехватили инициативу (+${netAbs} чист. СУ)`;
    }
  } else {
    attackerCpLoss = await rollLoss(1, atk.cpReduce);
    attackerCmLoss = await rollLoss(1, atk.cmReduce);
    defenderCpLoss = await rollLoss(1, def.cpReduce);
    defenderCmLoss = await rollLoss(1, def.cmReduce);
  }

  const atkNextCp = Math.max(0, atk.cp - attackerCpLoss);
  const atkNextCm = Math.max(0, atk.cm - attackerCmLoss);
  const defNextCp = Math.max(0, def.cp - defenderCpLoss);
  const defNextCm = Math.max(0, def.cm - defenderCmLoss);

  let attackerApplied = false;
  let defenderApplied = false;
  if (applyDamage) {
    if (attackerShip.isOwner !== false && typeof attackerShip.update === "function" && (attackerCpLoss || attackerCmLoss)) {
      await attackerShip.update({
        "system.crew.population": atkNextCp,
        "system.crew.morale": atkNextCm
      });
      attackerApplied = true;
    }
    if (defenderShip.isOwner && typeof defenderShip.update === "function" && (defenderCpLoss || defenderCmLoss)) {
      await defenderShip.update({
        "system.crew.population": defNextCp,
        "system.crew.morale": defNextCm
      });
      defenderApplied = true;
    }
  }

  const defNeedsManual = Boolean(applyDamage && !defenderShip.isOwner && (defenderCpLoss || defenderCmLoss));
  if (postChat && globalThis.ChatMessage?.create) {
    const defLine = defNeedsManual
      ? `<div class="roll-damage-meta"><b>${esc(defenderShip.name)}:</b> −${defenderCpLoss} CP / −${defenderCmLoss} CM <em>(нет прав на цель — владелец/ГМ должен применить потери −${defenderCpLoss} CP / −${defenderCmLoss} CM вручную)</em></div>`
      : `<div class="roll-damage-meta"><b>${esc(defenderShip.name)}:</b> −${defenderCpLoss} CP (${defNextCp}), −${defenderCmLoss} CM (${defNextCm})</div>`;
    const payload = {
      speaker: globalThis.ChatMessage.getSpeaker?.({ actor: attackerShip }) || { alias: attackerShip.name },
      content: `<div class="wh-roll-result">
        <div class="roll-header">⚔️ Абордаж (CP/CM): ${esc(attackerShip.name)} → ${esc(defenderShip.name)}</div>
        <div class="roll-threshold">Атакующий: порог <b>${atkThr}</b>${atkRoll != null ? ` · 1d100=${atkRoll}` : ""} (${atkDeg} ст.) · Защитник: порог <b>${defThr}</b>${defRoll != null ? ` · 1d100=${defRoll}` : ""} (${defDeg} ст.)</div>
        <div class="roll-outcome"><span class="${net > 0 ? "roll-success" : net < 0 ? "roll-failure" : "roll-warning"}">${esc(verdictLabel)}</span></div>
        <div class="roll-damage-meta"><b>${esc(attackerShip.name)}:</b> −${attackerCpLoss} CP (${atkNextCp}), −${attackerCmLoss} CM (${atkNextCm})</div>
        ${defLine}
      </div>`
    };
    await globalThis.ChatMessage.create(globalThis.game ? applyChatMode(payload, chatMode()) : payload);
  }

  return {
    ok: true,
    attackerThreshold: atkThr,
    defenderThreshold: defThr,
    attackerRoll: atkRoll,
    defenderRoll: defRoll,
    attackerDeg: atkDeg,
    defenderDeg: defDeg,
    net,
    verdict,
    verdictLabel,
    attackerApplied,
    defenderApplied,
    attackerLoss: { cp: attackerCpLoss, cm: attackerCmLoss },
    defenderLoss: { cp: defenderCpLoss, cm: defenderCmLoss },
    attackerAfter: { cp: atkNextCp, cm: atkNextCm },
    defenderAfter: { cp: defNextCp, cm: defNextCm }
  };
}
