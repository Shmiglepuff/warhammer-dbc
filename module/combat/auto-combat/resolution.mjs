import { hitsForDefender } from "../../elite/wych.mjs";
import { sightParryModifier } from "../../elite/night-support.mjs";
import { inevitableDefense } from "../../elite/xenos-passives.mjs";
// module/combat/auto-combat/resolution.mjs
// Связка Карточки Атаки ↔ Защита ↔ Авто-применение урона и атомарное слияние byTarget.

import { getCommandModifiers } from "../command.mjs";
import { _performDodge, _performParry } from "../defense.mjs";
import { applyDamageToToken, damageCandidates } from "../damage.mjs";
import { _performSwerve } from "../vehicle.mjs";
import { sendGmRequest } from "../../helpers/socket-auth.mjs";
import { safeUuidSync } from "../../helpers/actor-resolve.mjs";
import {
  calcDetailedReactions,
  chooseAccurateBestDefense
} from "../../automation/combat/reaction-tracker.mjs";
import { getSetting } from "../../automation/core/utils.mjs";
import {
  calcMaxReactions,
  getCombatantForActor,
  getTurnBudget,
  spendReaction
} from "./budget.mjs";

const NS = "warhammer-dbc";

/** Оставшиеся попадания после отмены первых `evaded` попаданий защитой. */
export function computeRemainingHits(allHits = [], evaded = 0, appliedHits = []) {
  const total = Array.isArray(allHits) ? allHits.length : 0;
  const ev = Math.max(0, Math.min(total, Number(evaded) || 0));
  return {
    total,
    evaded: ev,
    remaining: Array.isArray(allHits) ? allHits.filter((_, i) => i >= ev && !appliedHits.includes(i)) : []
  };
}

/** Автоматически выбирает лучший способ защиты для цели ("parry" | "dodge" | "swerve" | null). */
export function chooseBestDefense(actor, opts = {}) {
  return chooseAccurateBestDefense(actor, opts).pick;
}

export function isAutoCombatResolveOn() {
  try { return !!game.settings.get(NS, "autoCombatResolve"); } catch { return true; }
}

// Foundry разворачивает точки в ключах флагов в путь. Храним UUID в значениях,
// а при чтении поддерживаем также старые плоские и раскрытые записи.
export function readAttackResolution(message) {
  const raw = message?.getFlag?.(NS, "resolution");
  if (!raw?.byTarget) return raw;
  if (Array.isArray(raw.byTarget)) return { ...raw, byTarget: Object.fromEntries(raw.byTarget) };
  const entries = [];
  function visit(path, obj) {
    if (!obj || typeof obj !== "object") return;
    if ("applied" in obj || "evaded" in obj || "defenderId" in obj) entries.push([path, obj]);
    else for (const [k,v] of Object.entries(obj)) visit(path ? path + "." + k : k, v);
  }
  visit("", raw.byTarget);
  return { ...raw, byTarget: Object.fromEntries(entries) };
}

export function storeAttackResolution(message, resolution) {
  const data = resolution.byTarget
    ? { ...resolution, byTarget: Object.entries(resolution.byTarget) }
    : resolution;
  return message.setFlag(NS, "resolution", data);
}

/** Атомарно сливает новую запись резолюции с уже сохранённой картой `byTarget` (не затирает чужие AoE уклонения). */
export function mergeAttackResolution(prevRes, incomingRes, storedUuids = []) {
  const prevByTarget = (prevRes?.byTarget && typeof prevRes.byTarget === "object")
    ? { ...prevRes.byTarget }
    : {};
  // Если в prevRes была одиночная запись без byTarget — сохраняем её по ключу цели.
  if (prevRes && !prevRes.byTarget && (prevRes.defenderTokenUuid || prevRes.defenderUuid || prevRes.defenderId)) {
    const pk = prevRes.defenderTokenUuid || prevRes.defenderUuid || prevRes.defenderId;
    if (pk && !prevByTarget[pk]) {
      const { byTarget: _drop, ...entry } = prevRes;
      prevByTarget[pk] = entry;
    }
  }

  const incByTarget = (incomingRes?.byTarget && typeof incomingRes.byTarget === "object")
    ? incomingRes.byTarget
    : null;
  if (incByTarget) {
    for (const [k, v] of Object.entries(incByTarget)) {
      if (k && v && typeof v === "object") prevByTarget[k] = { ...v };
    }
  } else if (incomingRes) {
    const ik = incomingRes.defenderTokenUuid || incomingRes.defenderUuid || incomingRes.defenderId;
    if (ik) {
      const { byTarget: _drop, ...entry } = incomingRes;
      prevByTarget[ik] = entry;
    }
  }

  const keys = Object.keys(prevByTarget);
  const allTargetsApplied = storedUuids.length > 1
    ? storedUuids.every(u => prevByTarget[u]?.applied)
    : Boolean(incomingRes?.applied);

  return {
    ...incomingRes,
    applied: allTargetsApplied,
    ...(keys.length > 1 || storedUuids.length > 1 ? { byTarget: prevByTarget } : {})
  };
}

const _resWriteQueues = new Map();

export function enqueueMsgResolution(messageId, fn) {
  const prev = _resWriteQueues.get(messageId) || Promise.resolve();
  const next = prev.then(fn, fn);
  const cleanup = next.catch(() => {}).finally(() => {
    if (_resWriteQueues.get(messageId) === cleanup) _resWriteQueues.delete(messageId);
  });
  _resWriteQueues.set(messageId, cleanup);
  return next;
}

/** Обновить флаг резолюции на сообщении атаки (локально со слиянием или через GM-релей). */
export async function saveAttackResolution(message, resolution) {
  if (!message) return;
  if (message.isAuthor || game.user.isGM) {
    return enqueueMsgResolution(message.id, async () => {
      const fresh = game.messages?.get?.(message.id) || message;
      const prevRes = readAttackResolution(fresh);
      const storedUuids = fresh.getFlag?.(NS, "targets") || [];
      const merged = mergeAttackResolution(prevRes, resolution, storedUuids);
      await storeAttackResolution(fresh, merged);
    });
  }
  if (game.users.activeGM) {
    await sendGmRequest("whAttackResolution", { messageId: message.id, resolution });
  }
}

/** Парсинг массива попаданий из HTML карточки атаки (исключая кнопки Выгорания). */
export function extractAttackHits(message, dmgFromDataset) {
  if (!message?.content) return [];
  const doc = new DOMParser().parseFromString(message.content, "text/html");
  return [...doc.querySelectorAll(".roll-apply-dmg-section .wh-apply-dmg-btn:not(.wh-deflagrate-btn)")].map(b => dmgFromDataset(b.dataset));
}

/**
 * Вызывается после броска Уклонения / Парирования / Виража с карточки атаки:
 * списывает Реакцию, обновляет статус карточки атаки и (если включён авто-резолв)
 * сразу применяет оставшиеся неотбитые попадания к защищающемуся.
 */
export async function handleDefenseFromCard(message, defender, defResult, dmgFromDataset, kind = "other") {
  if (!defender || !defResult) return;
  const inferredKind = (kind && kind !== "other")
    ? kind
    : (/Уклонен/i.test(defResult.verb || "") ? "dodge" : (/Парирован/i.test(defResult.verb || "") ? "parry" : (/Вираж/i.test(defResult.verb || "") ? "swerve" : "other")));
  const hits = hitsForDefender(message, defender, extractAttackHits(message, dmgFromDataset));
  const prior = readAttackResolution(message);
  const known = prior?.byTarget
    ? Object.values(prior.byTarget).find(e => e.defenderUuid === defender.uuid)
    : prior;
  if (known?.applied || prior?.applied) return;
  await spendReaction(defender, 1, inferredKind);
  const { total, evaded, remaining } = computeRemainingHits(hits, defResult.evaded || 0, known?.appliedHits);
  const autoApply = isAutoCombatResolveOn() && remaining.length > 0;

  const storedUuids = message?.getFlag?.(NS, "targets") || [];
  const storedDocs = storedUuids.map(safeUuidSync).filter(Boolean);
  const matchedDoc = storedDocs.find(d => d?.actor === defender)
    || (defender.token?.uuid ? storedDocs.find(d => d?.uuid === defender.token.uuid) : null)
    || (!defender.token ? storedDocs.find(d => d?.actor?.id === defender.id) : null)
    || null;
  const targetTok = matchedDoc?.object
    || defender.token?.object
    || (!defender.isToken && !defender.token ? defender.getActiveTokens?.()[0] : null)
    || null;
  const targetKey = matchedDoc?.uuid || targetTok?.document?.uuid || defender.token?.uuid || defender.uuid || defender.id;

  let dmgApplied = remaining.length === 0;
  if (autoApply && targetTok) {
    dmgApplied = Boolean(await applyDamageToToken(targetTok, remaining, { attackMessageId: message.id }));
  }

  const targetEntry = {
    defenderName: defender.name,
    defenderId: defender.id,
    defenderUuid: defender.uuid || "",
    defenderTokenUuid: matchedDoc?.uuid || defender.token?.uuid || "",
    verb: defResult.verb || "Защита",
    evaded,
    totalHits: total,
    left: remaining.length,
    applied: dmgApplied,
    ...(known?.appliedHits ? { appliedHits: known.appliedHits } : {}),
    ts: Date.now()
  };

  // Отправляем только собственную запись цели в byTarget — GM/сохранение сольёт её атомарно с остальными целями.
  const resolution = {
    ...targetEntry,
    ...(targetKey ? { byTarget: { [targetKey]: targetEntry } } : {})
  };
  await saveAttackResolution(message, resolution);
}

/**
 * 1-клик «⚡ Авто-резолв» на карточке атаки:
 * находит цель → при наличии Реакций выбирает и бросает лучшую защиту →
 * автоматически применяет все прошедшие попадания к цели.
 * Для чужих NPC без прав владельца не-ГМ получает предупреждение вместо локального броска без списания Реакции.
 */
export async function autoResolveAttackMessage(message, dmgFromDataset) {
  if (!message) return;
  const prevRes = readAttackResolution(message);
  const storedUuids = message.getFlag?.(NS, "targets") || [];
  const tokens = damageCandidates(storedUuids);
  if (!tokens.length) {
    return ui.notifications?.warn("⚠️ Отметьте или выберите токен цели для авто-резолва!");
  }
  const prevByTarget = (prevRes?.byTarget && typeof prevRes.byTarget === "object")
    ? { ...prevRes.byTarget }
    : {};
  if (tokens.length <= 1 && prevRes?.applied) {
    ui.notifications?.info("Эта атака уже полностью разрешена.");
    return;
  }
  if (tokens.length > 1 && tokens.every(tok => {
    const k = tok?.document?.uuid || tok?.uuid || tok?.actor?.uuid || tok?.actor?.id;
    return k && prevByTarget[k]?.applied;
  })) {
    ui.notifications?.info("Эта атака уже полностью разрешена.");
    return;
  }

  const doc = new DOMParser().parseFromString(message.content, "text/html");
  const sharedHits = [...doc.querySelectorAll(".roll-apply-dmg-section .wh-apply-dmg-btn:not(.wh-deflagrate-btn)")].map(b => dmgFromDataset(b.dataset));
  if (!sharedHits.length) return;

  const dodgeBtn = doc.querySelector(".wh-dodge-btn:not([disabled])");
  const parryBtn = doc.querySelector(".wh-parry-btn:not([disabled])");
  const swerveBtn = doc.querySelector(".wh-swerve-btn:not([disabled])");
  const baseDodgeMod = dodgeBtn ? (parseInt(dodgeBtn.dataset.extraMod || "0", 10) || 0) : -999;
  const weaponProps = doc.querySelector(".roll-apply-dmg-section .wh-apply-dmg-btn")?.dataset.weaponProps;
  const baseParryMod = parryBtn ? (parseInt(parryBtn.dataset.extraMod || "0", 10) || 0) : -999;
  const evCost = parseInt(dodgeBtn?.dataset.cost || parryBtn?.dataset.cost || "1", 10) || 1;
  const atkSizeRaw = parryBtn?.dataset.attackerSize;
  const attackerSize = (atkSizeRaw !== undefined && atkSizeRaw !== "") ? parseInt(atkSizeRaw, 10) : null;
  const attackerPowerField = parryBtn?.dataset.powerField === "1";
  const attackerFlexible = parryBtn?.dataset.flexible === "1";
  const attackerUnarmedWarrior = parryBtn?.dataset.unarmedWarrior === "1";
  const atkMeta = message?.flags?.[NS]?.attack || null;
  const feintAttacker = atkMeta?.tokenUuid || atkMeta?.actorUuid || atkMeta?.actorId || null;
  const attackMsgId = message?.id || "";

  let lastRes = null;
  const updatedTargets = {};
  let unownedSkipped = 0;

  for (const tok of tokens) {
    const actor = tok?.actor ?? tok?.document?.actor;
    if (!actor) continue;
    const tokUuid = tok?.document?.uuid || tok?.uuid || "";
    const tokKey = tokUuid || actor.uuid || actor.id;
    if (prevByTarget[tokKey]?.applied) continue;
    const hits = hitsForDefender(message, actor, sharedHits);

    let evaded = 0;
    const parryMod = baseParryMod + sightParryModifier(actor, message);
    const { psy, grouped } = inevitableDefense(actor, message, weaponProps);
    const dodgeMod = psy ? 0 : baseDodgeMod;
    let verb = "Без защиты";

    const matchedPrev = prevByTarget[tokKey]
      || (prevRes && (
        (prevRes.defenderTokenUuid && tokUuid && prevRes.defenderTokenUuid === tokUuid)
        || (prevRes.defenderUuid && prevRes.defenderUuid === actor.uuid)
        || (!prevRes.defenderTokenUuid && !prevRes.defenderUuid && prevRes.defenderId === actor.id)
      ) ? prevRes : null);

    // Защита: не-ГМ не может локально бросать защиту и тратить Реакцию чужого NPC.
    if (!game.user?.isGM && !actor.isOwner && !matchedPrev) {
      unownedSkipped += 1;
      continue;
    }

    if (matchedPrev?.applied) continue;
    if (matchedPrev) {
      evaded = matchedPrev.evaded || 0;
      verb = matchedPrev.verb || "Защита";
    } else {
      const cb = getCombatantForActor(actor);
      const budget = cb ? getTurnBudget(cb) : { react: calcMaxReactions(actor), typed: calcDetailedReactions(actor) };
      const canReact = budget.react > 0;
      const unarmedAttack = parryBtn?.dataset.unarmedAttack === "1";
      let cmdDodge = 0, cmdParry = 0, cmdParrySize = 0;
      try {
        cmdDodge = getCommandModifiers(actor, { kind: "evade", skillKey: "dodge" })?.evadeBonus || 0;
        const pCmd = getCommandModifiers(actor, { kind: "evade", skillKey: "parry" });
        cmdParry = pCmd?.evadeBonus || 0;
        cmdParrySize = pCmd?.parrySizeBonus || 0;
      } catch (e) { console.warn("warhammer-dbc | autoResolve command modifiers:", e); }
      const defChoice = canReact ? chooseAccurateBestDefense(actor, {
        canDodge: !!dodgeBtn || !!psy,
        canParry: !!parryBtn,
        dodgeMod, parryMod, attackerSize, unarmedAttack, attackerFlexible,
        commandDodgeBonus: cmdDodge,
        commandParryBonus: cmdParry,
        parrySizeBonus: cmdParrySize,
        reactionPool: Boolean(getSetting("enableTypedReactions", true)) ? budget.typed : null
      }) : { pick: null };
      const pick = defChoice.pick;

      if (pick === "parry") {
        const r = await _performParry(actor, parryMod, hits.length, evCost, {
          grouped,
          unarmedAttack, attackerSize, attackerPowerField, attackerFlexible,
          attackerPowerFieldChance: parseInt(parryBtn?.dataset.powerFieldChance || "75", 10) || 75,
          unarmedWarrior: attackerUnarmedWarrior,
          attacker: feintAttacker,
          messageId: attackMsgId
        });
        if (r?.ok) {
          await spendReaction(actor, 1, "parry");
          evaded = r.evaded || 0;
          verb = "Парирование";
        }
      } else if (pick === "dodge") {
        const r = await _performDodge(actor, dodgeMod, hits.length, evCost, grouped, {
          attacker: feintAttacker,
          messageId: attackMsgId
        });
        if (r?.ok) {
          await spendReaction(actor, 1, "dodge");
          evaded = r.evaded || 0;
          verb = "Уклонение";
        }
      } else if (pick === "swerve" && (swerveBtn || dodgeBtn)) {
        const swEl = swerveBtn || dodgeBtn;
        const r = await _performSwerve(actor, parseInt(swEl.dataset.extraMod || "0", 10) || 0, hits.length, evCost);
        if (r?.ok) {
          await spendReaction(actor, 1, "swerve");
          evaded = r.evaded || 0;
          verb = "Вираж";
        }
      } else if (!canReact && actor.type !== "horde") {
        verb = "Нет Реакций";
      }
    }

    const { remaining } = computeRemainingHits(hits, evaded, matchedPrev?.appliedHits);
    let dmgApplied = remaining.length === 0;
    if (remaining.length > 0) {
      dmgApplied = Boolean(await applyDamageToToken(tok, remaining, { attackMessageId: message.id }));
    }
    lastRes = {
      defenderName: actor.name,
      defenderId: actor.id,
      defenderUuid: actor.uuid || "",
      defenderTokenUuid: tokUuid,
      verb,
      evaded,
      totalHits: hits.length,
      left: remaining.length,
      applied: dmgApplied,
      ts: Date.now()
    };
    if (tokKey) updatedTargets[tokKey] = lastRes;
  }

  if (unownedSkipped > 0) {
    ui.notifications?.warn("⚡ Авто-резолв защиты чужих NPC доступен только ГМу или владельцу токена. Для нанесения урона используйте кнопку «Применить урон».");
  }

  if (lastRes) {
    const payload = {
      ...lastRes,
      ...(Object.keys(updatedTargets).length ? { byTarget: updatedTargets } : {})
    };
    await saveAttackResolution(message, payload);
  }
}
