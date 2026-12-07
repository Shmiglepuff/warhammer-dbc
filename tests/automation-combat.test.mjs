// tests/automation-combat.test.mjs
// Полный набор unit- и регрессионных тестов подсистемы боевой автоматизации и чат-действий
// (Node node:test, без браузерных глобалов).

import test from "node:test";
import assert from "node:assert/strict";

import {
  MAX_UNDO_SNAPSHOTS,
  getAblativeLayers,
  getAeAblativeRemaining,
  totalAblativeWounds,
  addAblativeLayer,
  removeAblativeLayer,
  expireAblativeLayers,
  consumeAblativeLayers,
  consumeAllAblativePools,
  captureActorDamageState,
  getDamageSnapshots,
  recordDamageSnapshot,
  popDamageSnapshot,
  undoDamageFromSnapshot,
  interceptWoundLossWithAblative,
  applyAblativeInterceptionToChanges,
  registerRecentSnapshot,
  clearRecentSnapshots,
  registerAblativeHooks
} from "../module/automation/combat/ablative-undo.mjs";

import {
  calcDetailedReactions,
  spendTypedReaction,
  getTypedReactions,
  resetTypedReactions,
  guardAndConsumeReactionOnClick,
  evaluateFatiguePenalty,
  computeAccurateDefenseScores,
  chooseAccurateBestDefense,
  registerReactionHooks
} from "../module/automation/combat/reaction-tracker.mjs";

import {
  getRegenerationRating,
  resolveRegenerationTick,
  resolveStuffOfNightmares,
  sanitizeStuffOfNightmaresChanges,
  resolveUndyingStatus,
  suppressRegeneration,
  detectRegenSuppressingDamage,
  resolveActorByName,
  handleTurnStartAutomation,
  handleTurnEndAutomation,
  registerTurnAutomation
} from "../module/automation/combat/turn-automation.mjs";

import {
  calcTwoWeaponPenalty,
  reloadActionCost,
  canQuickDraw,
  collectTwoWeaponPairs,
  computeTwoWeaponAttackThreshold,
  validateRangedAttackReady
} from "../module/automation/combat/two-weapon.mjs";

import {
  detectRerollCandidates,
  isRerollAvailable,
  markRerollUsed,
  resetRerollUsage,
  executeTalentReroll,
  buildEnhancedPsyOpposedData,
  rollEnhancedPsyOpposed,
  rollDenyTheWitch,
  resolveFearTest,
  requestFearTestCard,
  computeCounterAttackThreshold,
  performCounterAttack,
  hasCounterAttack,
  detectCardKind,
  parseThresholdFromCardText,
  isFailedRollCard,
  correlateDamageMessageToSnapshot,
  registerChatActions
} from "../module/automation/combat/chat-actions.mjs";

import { NS, MODULE_ID, LEGACY_MODULE_ID } from "../module/automation/core/utils.mjs";
import * as defenseMod from "../module/combat/defense.mjs";

// ── Фабрики моков для тестов ─────────────────────────────────────────────────

function makeActor(overrides = {}) {
  const base = {
    id: overrides.id || "actor-1",
    uuid: overrides.uuid || `Actor.${overrides.id || "actor-1"}`,
    name: overrides.name || "Инквизитор Торн",
    type: overrides.type || "character",
    isOwner: overrides.isOwner ?? true,
    hasPlayerOwner: overrides.hasPlayerOwner ?? true,
    statuses: overrides.statuses || new Set(),
    flags: structuredClone(overrides.flags || {}),
    items: structuredClone(overrides.items || []),
    system: {
      wounds: { value: 14, max: 14, critical: 0 },
      fatigue: { value: 0, max: 8 },
      size: 0,
      sizeTotal: 0,
      fearRating: 0,
      meleeStance: "standard",
      psyker: { rating: 0, currentRating: 0 },
      corruption: { value: 0 },
      characteristics: {
        ws:  { total: 45, bonus: 4 },
        bs:  { total: 40, bonus: 4 },
        s:   { total: 40, bonus: 4 },
        t:   { total: 45, bonus: 4 },
        ag:  { total: 45, bonus: 4 },
        int: { total: 40, bonus: 4 },
        per: { total: 40, bonus: 4 },
        wp:  { total: 50, bonus: 5 },
        fel: { total: 35, bonus: 3 },
        inf: { total: 30, bonus: 3 }
      },
      skills: {
        dodge: { rank: "trained" },
        parry: { rank: "trained" }
      },
      conditions: {
        stunned: false,
        stunnedRounds: 0,
        blinded: false,
        blindedRounds: 0,
        bleeding: false,
        haemorrhaging: false,
        haemorrhagingLevel: 0,
        burning: false,
        prone: false,
        unconscious: false,
        poisoned: false,
        helpless: false,
        stupor: false,
        nullField: false,
        frenzied: false
      }
    }
  };
  if (overrides.system) {
    base.system = deepMerge(base.system, overrides.system);
  }
  return base;
}

function deepMerge(target, source) {
  const out = { ...target };
  for (const [k, v] of Object.entries(source || {})) {
    if (v && typeof v === "object" && !Array.isArray(v) && out[k] && typeof out[k] === "object" && !Array.isArray(out[k])) {
      out[k] = deepMerge(out[k], v);
    } else {
      out[k] = structuredClone(v);
    }
  }
  return out;
}

let _mockSeq = 0;

const talent = (name, extra = {}) => ({
  id: extra.id || `tal-${++_mockSeq}`,
  type: "talent",
  name,
  system: { ...(extra.system || {}) }
});

const trait = (name, rating = 0, extra = {}) => ({
  id: extra.id || `tr-${++_mockSeq}`,
  type: "trait",
  name,
  system: { rating, ...(extra.system || {}) }
});

const weapon = (name, sys = {}, id = "") => ({
  id: id || `wpn-${++_mockSeq}`,
  type: "weapon",
  name,
  system: {
    equipped: true,
    weaponClass: "melee",
    balance: 0,
    quality: "common",
    grips: "1р",
    reload: "–",
    weaponProps: [],
    ...sys
  }
});

function seqRoll(values) {
  let idx = 0;
  return () => {
    const v = values[Math.min(idx, values.length - 1)];
    idx += 1;
    return v;
  };
}

/** Минимальный DOM-эмулятор карточки чата для проверки renderChatMessageHTML в Node. */
function makeMockEl(tag = "div", { className = "", text = "", dataset = {} } = {}) {
  const el = {
    tagName: tag.toUpperCase(),
    type: "",
    className,
    textContent: text,
    dataset: { ...dataset },
    disabled: false,
    children: [],
    listeners: {},
    classList: {
      contains(c) {
        return String(el.className || "").split(/\s+/).includes(c);
      },
      add(...cls) {
        const set = new Set(String(el.className || "").split(/\s+/).filter(Boolean));
        for (const c of cls) set.add(c);
        el.className = [...set].join(" ");
      }
    },
    append(...nodes) {
      el.children.push(...nodes);
    },
    addEventListener(evt, fn) {
      el.listeners[evt] ??= [];
      el.listeners[evt].push(fn);
    },
    async click() {
      for (const fn of el.listeners.click || []) {
        await fn({ preventDefault: () => {}, stopPropagation: () => {} });
      }
    },
    querySelectorAll(sel) {
      const cls = sel.startsWith(".") ? sel.slice(1) : "";
      const out = [];
      const visit = (node) => {
        if (cls && node.classList?.contains(cls)) out.push(node);
        for (const ch of node.children || []) visit(ch);
      };
      for (const ch of el.children) visit(ch);
      return out;
    },
    querySelector(sel) {
      if (sel.includes(" ")) {
        const parts = sel.trim().split(/\s+/);
        let cur = [el];
        for (const p of parts) {
          const next = [];
          for (const node of cur) next.push(...node.querySelectorAll(p));
          cur = next;
        }
        return cur[0] || null;
      }
      return el.querySelectorAll(sel)[0] || null;
    }
  };
  return el;
}

// ═════════════════════════════════════════════════════════════════════════════
//  0. НАТИВНЫЕ МОДУЛИ И ОТСУТСТВИЕ ДУБЛИРОВАНИЯ ХУКОВ
// ═════════════════════════════════════════════════════════════════════════════

test("Нативные combat/turn-effects.mjs и combat/defense.mjs импортируются чисто; registerTurnAutomation и registerReactionHooks не дублируют combatTurnChange", async () => {
  assert.equal(typeof defenseMod.evasionOutcome, "function");

  const origFoundry = globalThis.foundry;
  try {
    globalThis.foundry = { applications: { api: { DialogV2: class {} } } };
    const turnEffectsMod = await import("../module/combat/turn-effects.mjs");
    assert.equal(typeof turnEffectsMod.endOfTurn, "function");
  } finally {
    if (origFoundry === undefined) delete globalThis.foundry;
    else globalThis.foundry = origFoundry;
  }

  const origHooks = globalThis.Hooks;
  const registered = [];
  try {
    globalThis.Hooks = { on: (name, fn) => { registered.push({ name, fn }); } };
    registerTurnAutomation();
    registerReactionHooks();

    const hookNames = registered.map(h => h.name);
    assert.equal(hookNames.includes("combatTurnChange"), false, "Не должно дублировать combatTurnChange из turn-effects.mjs/auto-combat.mjs");
    assert.ok(hookNames.includes("preUpdateActor"));
    assert.ok(hookNames.includes("createChatMessage"));
  } finally {
    globalThis.Hooks = origHooks;
  }
});

// ═════════════════════════════════════════════════════════════════════════════
//  1. ABLATIVE WOUNDS & UNDO DAMAGE (ablative-undo.mjs)
// ═════════════════════════════════════════════════════════════════════════════

test("consumeAblativeLayers: FIFO поглощение, удаление истощённых слоёв и остаток урона", () => {
  const layers = [
    { id: "a", label: "Щит Веры", value: 4, max: 4, source: "prayer", expiresRound: null },
    { id: "b", label: "Покров Варпа", value: 6, max: 6, source: "psy", expiresRound: 5 },
    { id: "c", label: "Стимулятор", value: 3, max: 3, source: "drug", expiresRound: null }
  ];

  const r1 = consumeAblativeLayers(layers, 7);
  assert.equal(r1.absorbed, 7);
  assert.equal(r1.remainingDamage, 0);
  assert.equal(r1.nextLayers.length, 2);
  assert.equal(r1.nextLayers[0].id, "b");
  assert.equal(r1.nextLayers[0].value, 3);
  assert.equal(r1.nextLayers[1].id, "c");
  assert.equal(r1.nextLayers[1].value, 3);
  assert.equal(r1.log.length, 2);
  assert.equal(layers[0].value, 4);

  const r2 = consumeAblativeLayers(layers, 20);
  assert.equal(r2.absorbed, 13);
  assert.equal(r2.remainingDamage, 7);
  assert.deepEqual(r2.nextLayers, []);
  assert.equal(r2.log.length, 3);

  const r0 = consumeAblativeLayers(layers, 0);
  assert.equal(r0.absorbed, 0);
  assert.equal(r0.remainingDamage, 0);
  assert.equal(r0.nextLayers.length, 3);
});

test("consumeAllAblativePools (CRITICAL #2 + нативный damage.mjs): поглощение слоёв + ActiveEffect-пула и legacy-чтение", async () => {
  const actor = makeActor({
    system: {
      wounds: { value: 10, max: 14, critical: 0, ablative: 9 },
      wda: { aeAblative: 5 }
    }
  });
  await addAblativeLayer(actor, { id: "l1", label: "Слой Веры", value: 4 });
  assert.equal(getAeAblativeRemaining(actor).aeRemaining, 5);
  assert.equal(totalAblativeWounds(actor), 9);

  const res = consumeAllAblativePools(actor, 7);
  assert.equal(res.absorbed, 7);
  assert.equal(res.absorbedFromLayers, 4);
  assert.equal(res.absorbedFromAE, 3);
  assert.equal(res.remainingDamage, 0);
  assert.deepEqual(res.nextLayers, []);
  assert.equal(res.nextAeUsed, 3);
  assert.equal(res.nextAeRemaining, 2);

  // Прямое system.wounds.ablative без system.wda.aeAblative
  const aeOnly = makeActor({ system: { wounds: { value: 10, max: 10, critical: 0, ablative: 6 } } });
  const rAe = consumeAllAblativePools(aeOnly, 10);
  assert.equal(rAe.absorbedFromAE, 6);
  assert.equal(rAe.remainingDamage, 4);
  assert.equal(rAe.nextAeUsed, 6);

  // Legacy dual-read для ablativeLayers из warhammer-dbc-automation
  const legacyActor = makeActor({
    flags: {
      [LEGACY_MODULE_ID]: {
        ablativeLayers: [{ id: "leg-1", label: "Старый Барьер", value: 5, max: 5 }]
      }
    }
  });
  assert.equal(totalAblativeWounds(legacyActor), 5);
  const rLeg = consumeAllAblativePools(legacyActor, 3);
  assert.equal(rLeg.absorbedFromLayers, 3);
  assert.equal(rLeg.remainingDamage, 0);
});

test("addAblativeLayer / removeAblativeLayer / expireAblativeLayers и totalAblativeWounds", async () => {
  const actor = makeActor();
  await addAblativeLayer(actor, { id: "l1", label: "Барьер", value: 5, source: "psy", expiresRound: 3 });
  await addAblativeLayer(actor, { id: "l2", label: "Пластина", value: 4, source: "gear" });
  assert.equal(getAblativeLayers(actor).length, 2);
  assert.equal(totalAblativeWounds(actor), 9);

  await addAblativeLayer(actor, { id: "l1", label: "Барьер+", value: 8, source: "psy", expiresRound: 3 });
  assert.equal(getAblativeLayers(actor).length, 2);
  assert.equal(totalAblativeWounds(actor), 12);

  const exp = await expireAblativeLayers(actor, 3);
  assert.equal(exp.expired.length, 1);
  assert.equal(exp.expired[0].id, "l1");
  assert.equal(totalAblativeWounds(actor), 4);

  await removeAblativeLayer(actor, "l2");
  assert.equal(totalAblativeWounds(actor), 0);
});

test("interceptWoundLossWithAblative: перехват снижения Ран и предотвращение критического урона", async () => {
  const actor = makeActor({ system: { wounds: { value: 4, max: 14, critical: 0 } } });
  await addAblativeLayer(actor, { id: "s1", label: "Силовой кокон", value: 5 });

  const res = interceptWoundLossWithAblative(actor, {
    system: { wounds: { value: 0, critical: 3 } }
  });
  assert.equal(res.intercepted, true);
  assert.equal(res.incomingLoss, 7);
  assert.equal(res.absorbed, 5);
  assert.equal(res.remainingDamage, 2);
  assert.equal(res.nextWounds, 2);
  assert.equal(res.nextCritical, 0);
  assert.deepEqual(res.nextLayers, []);

  const heal = interceptWoundLossWithAblative(actor, { "system.wounds.value": 10 });
  assert.equal(heal.isDamage, false);
  assert.equal(heal.intercepted, false);

  const critActor = makeActor({ system: { wounds: { value: 0, max: 14, critical: 2 } } });
  await addAblativeLayer(critActor, { id: "s2", label: "Заслон", value: 3 });
  const cRes = interceptWoundLossWithAblative(critActor, { "system.wounds.critical": 6 });
  assert.equal(cRes.intercepted, true);
  assert.equal(cRes.incomingLoss, 4);
  assert.equal(cRes.absorbed, 3);
  assert.equal(cRes.remainingDamage, 1);
  assert.equal(cRes.nextWounds, 0);
  assert.equal(cRes.nextCritical, 3);

  const flatChanges = { "system.wounds.critical": 6 };
  applyAblativeInterceptionToChanges(flatChanges, cRes);
  assert.equal(flatChanges["system.wounds.critical"], 3);
  assert.equal(flatChanges["system.wounds.value"], 0);
});

test("Undo Damage (CRITICAL #2): ring buffer (max 10), единый атомарный actor.update (whSkipUndo + warhammer-dbc), снятие dead и combatant.defeated", async () => {
  const actor = makeActor({
    system: {
      wounds: { value: 12, max: 14, critical: 0 },
      fatigue: { value: 1, max: 8 },
      conditions: { stunned: false, bleeding: false, prone: false }
    }
  });
  await addAblativeLayer(actor, { id: "k1", label: "Щит", value: 6 });

  for (let i = 1; i <= 12; i++) {
    const snap = captureActorDamageState(actor);
    snap.wounds = i;
    await recordDamageSnapshot(actor, snap, { id: `snap-${i}`, reason: `Удар #${i}` });
  }
  const all = getDamageSnapshots(actor);
  assert.equal(all.length, MAX_UNDO_SNAPSHOTS);
  assert.equal(all[0].id, "snap-3");
  assert.equal(all[all.length - 1].id, "snap-12");

  actor.system.wounds.value = 0;
  actor.system.wounds.critical = 10;
  actor.statuses = new Set(["dead"]);
  const updateCalls = [];
  const statusCalls = [];
  const cbCalls = [];
  actor.update = async (data, opts) => { updateCalls.push({ data, opts }); };
  actor.toggleStatusEffect = async (id, opts) => { statusCalls.push({ id, opts }); };
  const combatant = {
    defeated: true,
    isOwner: true,
    update: async (patch) => { cbCalls.push(patch); }
  };

  const popped = await popDamageSnapshot(actor, "snap-12");
  const undoRes = await undoDamageFromSnapshot(actor, popped, { combatant, silent: true });

  assert.equal(undoRes.ok, true);
  assert.equal(updateCalls.length, 1, "Откат должен выполняться ОДНИМ атомарным actor.update");
  assert.equal(updateCalls[0].opts.whSkipUndo, true);
  assert.equal(updateCalls[0].opts.wdaSkipUndo, true);
  assert.equal(updateCalls[0].opts.whAblativeHandled, true);
  assert.equal(updateCalls[0].data["system.wounds.value"], 12);
  assert.equal(updateCalls[0].data[`flags.${NS}.ablativeLayers`].length, 1);
  assert.equal(updateCalls[0].data[`flags.${NS}.aeAblativeUsed`], 0);
  assert.deepEqual(statusCalls, [{ id: "dead", opts: { active: false } }]);
  assert.deepEqual(cbCalls, [{ defeated: false }]);
  assert.equal(undoRes.clearedDead, true);
  assert.equal(undoRes.clearedDefeated, true);
});

test("registerAblativeHooks: уважает whAblativeHandled / whSkipUndo, enableUndoDamage, перехватывает урон, updateActor постит чат только у activeGM", async () => {
  const registered = {};
  const chatCreated = [];
  const settingsMap = { enableUndoDamage: true, autoAbsorbAblative: true };
  const origHooks = globalThis.Hooks;
  const origGame = globalThis.game;
  const origChat = globalThis.ChatMessage;

  try {
    globalThis.Hooks = { on: (name, fn) => { registered[name] = fn; } };
    globalThis.ChatMessage = {
      getSpeaker: ({ actor }) => ({ alias: actor.name }),
      create: async (data) => { chatCreated.push(data); return data; }
    };
    globalThis.game = {
      user: { id: "gm-1", isGM: true },
      users: { activeGM: { id: "gm-1" } },
      settings: { get: (_mod, key) => settingsMap[key] }
    };

    registerAblativeHooks();
    const actor = makeActor({ system: { wounds: { value: 10, max: 14, critical: 0 } } });
    await addAblativeLayer(actor, { id: "ab1", label: "Аура <script>", value: 4 });

    // 1. Опция whSkipUndo: true полностью пропускает и undo, и ablative interception
    const chSkipAll = { system: { wounds: { value: 4 } } };
    registered.preUpdateActor(actor, chSkipAll, { whSkipUndo: true }, "gm-1");
    assert.equal(chSkipAll.system.wounds.value, 4);
    assert.equal(chSkipAll.flags, undefined);

    // 2. Опция whAblativeHandled: true (как в нативном damage.mjs) НЕ перехватывает аблатив повторно, но пишет undo если whSkipUndo не задан
    const chAblHandled = { system: { wounds: { value: 4 } } };
    registered.preUpdateActor(actor, chAblHandled, { whAblativeHandled: true }, "gm-1");
    assert.equal(chAblHandled.system.wounds.value, 4, "whAblativeHandled: true не должен списывать аблативные слои повторно");
    assert.equal(chAblHandled.flags?.[NS]?.damageUndo?.length, 1);
    assert.equal(chAblHandled.flags?.[NS]?.lastAblativeEvent, undefined);
    // И updateActor не должен постить чат при whAblativeHandled: true
    await registered.updateActor(actor, chAblHandled, { whAblativeHandled: true });
    assert.equal(chatCreated.length, 0);

    // 3. При enableUndoDamage = false снимок НЕ пишется, но аблативное поглощение работает!
    settingsMap.enableUndoDamage = false;
    const chNoUndo = { system: { wounds: { value: 4 } } };
    registered.preUpdateActor(actor, chNoUndo, {}, "gm-1");
    assert.equal(chNoUndo.system.wounds.value, 8);
    assert.equal(chNoUndo.flags[NS].damageUndo, undefined);

    // 4. При enableUndoDamage = true снимок пишется в flags["warhammer-dbc"].damageUndo
    settingsMap.enableUndoDamage = true;
    const changes = { system: { wounds: { value: 4 } } };
    registered.preUpdateActor(actor, changes, {}, "gm-1");
    assert.equal(changes.system.wounds.value, 8);
    assert.equal(changes.flags[NS].damageUndo.length, 1);

    // 5. Не-ГМ клиент НЕ дублирует чат-карточку в updateActor
    globalThis.game.user = { id: "player-2", isGM: false };
    await registered.updateActor(actor, changes, {});
    assert.equal(chatCreated.length, 0);

    // 6. Активный ГМ публикует ровно одну экранированную карточку
    globalThis.game.user = { id: "gm-1", isGM: true };
    await registered.updateActor(actor, changes, {});
    assert.equal(chatCreated.length, 1);
    assert.ok(!chatCreated[0].content.includes("<script>"));
    assert.ok(chatCreated[0].content.includes("&lt;script&gt;"));
  } finally {
    globalThis.Hooks = origHooks;
    globalThis.game = origGame;
    globalThis.ChatMessage = origChat;
  }
});

// ═════════════════════════════════════════════════════════════════════════════
//  2. TYPED REACTIONS & ACCURATE BEST-DEFENSE (reaction-tracker.mjs)
// ═════════════════════════════════════════════════════════════════════════════

test("calcDetailedReactions, spendTypedReaction & guardAndConsumeReactionOnClick (DoomBC Step Aside = evadeOnly)", async () => {
  // Step Aside по правилам DoomBC даёт +1 Реакцию Уклонения ИЛИ Парирования (evadeOnly)
  const dodger = makeActor({ items: [talent("Step Aside / Шаг в Сторону")] });
  const pDodge = calcDetailedReactions(dodger);
  assert.equal(pDodge.base, 1);
  assert.equal(pDodge.evadeOnly, 1);
  assert.equal(pDodge.total, 2);

  const g1 = await guardAndConsumeReactionOnClick(dodger, "parry", { silent: true });
  assert.equal(g1.allowed, true);
  assert.equal(g1.spentSlot, "evadeOnly");

  const g2 = await guardAndConsumeReactionOnClick(dodger, "dodge", { silent: true });
  assert.equal(g2.allowed, true);
  assert.equal(g2.spentSlot, "base");

  const g3 = await guardAndConsumeReactionOnClick(dodger, "parry", { silent: true });
  assert.equal(g3.allowed, false);
  assert.equal(g3.blocked, true);
  assert.equal(getTypedReactions(dodger).total, 0);

  // Wall of Steel не даёт фальшивых доп. реакций; Оборон. стойка даёт +1 evadeOnly
  const defStance = makeActor({ system: { meleeStance: "defensive" } });
  const pDef = calcDetailedReactions(defStance);
  assert.equal(pDef.evadeOnly, 1);
  assert.equal(pDef.total, 2);

  assert.equal(spendTypedReaction({ base: 0, evadeOnly: 1, dodgeOnly: 0, parryOnly: 0 }, "other").ok, false);

  const stunned = makeActor({
    items: [talent("Step Aside")],
    system: { conditions: { stunned: true } }
  });
  assert.equal(calcDetailedReactions(stunned).total, 0);

  // Элитные доп. реакции через legacy-флаг warhammer-dbc-automation + warhammer-dbc
  const eliteLegacy = makeActor({
    items: [talent("Step Aside")],
    flags: { [LEGACY_MODULE_ID]: { eliteReactions: { base: 1 } } }
  });
  const resetPool = await resetTypedReactions(eliteLegacy);
  assert.equal(resetPool.base, 2);
  assert.equal(resetPool.evadeOnly, 1);
  assert.equal(resetPool.total, 3);
});

test("evaluateFatiguePenalty (HIGH #11): каноничные правила Tireless (физика) и Mental Fortitude (≤ W.b на всё)", () => {
  const tirelessActor = makeActor({
    items: [talent("Tireless / Неутомимый")],
    system: { fatigue: { value: 2 }, characteristics: { ag: { total: 50 }, wp: { total: 50, bonus: 5 } } }
  });
  assert.equal(evaluateFatiguePenalty(tirelessActor, "ag").penalty, 0);
  assert.equal(evaluateFatiguePenalty(tirelessActor, "ws").penalty, 0);
  assert.equal(evaluateFatiguePenalty(tirelessActor, "bs").penalty, 0);
  assert.equal(evaluateFatiguePenalty(tirelessActor, "wp").penalty, -10);
  assert.equal(evaluateFatiguePenalty(tirelessActor, "int").penalty, -10);

  const mfActor = makeActor({
    items: [talent("Mental Fortitude / Ментальная Стойкость")],
    system: { fatigue: { value: 5 }, characteristics: { ag: { total: 50 }, wp: { total: 50, bonus: 5 } } }
  });
  assert.equal(evaluateFatiguePenalty(mfActor, "ag").penalty, 0);
  assert.equal(evaluateFatiguePenalty(mfActor, "ws").penalty, 0);
  assert.equal(evaluateFatiguePenalty(mfActor, "wp").penalty, 0);

  mfActor.system.fatigue.value = 6;
  assert.equal(evaluateFatiguePenalty(mfActor, "ag").penalty, -10);
  assert.equal(evaluateFatiguePenalty(mfActor, "wp").penalty, -10);

  const feastActor = makeActor({
    items: [talent("Feast of Fear / Пир Страха")],
    system: { fatigue: { value: 3 } }
  });
  assert.equal(evaluateFatiguePenalty(feastActor, "ag", { nightTerror: 6 }).penalty, 0);
  assert.equal(evaluateFatiguePenalty(feastActor, "ag", { nightTerror: 3 }).penalty, -10);
});

test("computeAccurateDefenseScores & chooseAccurateBestDefense (MEDIUM #21): паритет mainId/offId/defensive и все модификаторы", () => {
  const eldar = makeActor({
    items: [
      talent("Chaotic Pattern / Хаотичный паттерн"),
      weapon("Силовой Меч", { weaponClass: "melee", balance: 0 })
    ],
    system: {
      characteristics: { ag: { total: 40 }, ws: { total: 60 } },
      skills: { dodge: { rank: "knows" }, parry: { rank: "trained" } },
      cloneField: { bonus: 15 },
      holoField: { dodgeBonus: 20 },
      fieldNimble: 10,
      armorQualityMods: { agiMod: -5 }
    }
  });
  const pick1 = chooseAccurateBestDefense(eldar, { canDodge: true, canParry: true });
  assert.equal(pick1.dodgeScore, 90);
  assert.equal(pick1.parryScore, 70);
  assert.equal(pick1.pick, "dodge");

  const sword = weapon("Обычный Меч", { weaponClass: "melee", balance: 0, weaponProps: [] }, "w-sword");
  const shield = weapon("Штормовой Щит", { weaponClass: "melee", balance: 0, shieldAP: 6, weaponProps: [{ key: "defensive" }] }, "w-shield");
  const dualHolder = makeActor({
    items: [sword, shield],
    flags: { [NS]: { hudMainHand: "w-sword", hudOffHand: "w-shield" } },
    system: { characteristics: { ws: { total: 50 }, ag: { total: 40 } }, skills: { parry: { rank: "knows" }, dodge: { rank: "knows" } } }
  });
  assert.equal(computeAccurateDefenseScores(dualHolder, { canParry: true }).parryScore, 50);

  const shieldNoDef = weapon("Импровизированный щит", { weaponClass: "melee", balance: 0, shieldAP: 4, weaponProps: [] }, "w-nodef");
  const noDefActor = makeActor({
    items: [shieldNoDef],
    system: { characteristics: { ws: { total: 50 } }, skills: { parry: { rank: "knows" } } }
  });
  assert.equal(computeAccurateDefenseScores(noDefActor, { canParry: true }).parryScore, 50);

  const crusader = makeActor({
    items: [
      talent("Shield Stance / Стойка Щита"),
      talent("Virtuoso of Protection / Виртуоз Защиты"),
      shield
    ],
    system: {
      meleeStance: "defensive",
      characteristics: { ag: { total: 40 }, ws: { total: 45 } },
      skills: { dodge: { rank: "trained" }, parry: { rank: "trained" } },
      fatigue: { value: 2 }
    }
  });
  const pick2 = chooseAccurateBestDefense(crusader, { canDodge: true, canParry: true, commandBonus: 10 });
  assert.equal(pick2.dodgeScore, 50);
  assert.equal(pick2.parryScore, 100);
  assert.equal(pick2.pick, "parry");

  const human = makeActor({
    items: [weapon("Меч", { weaponClass: "melee", balance: 1 })],
    system: { sizeTotal: 0, skills: { dodge: { rank: "knows" }, parry: { rank: "trained" } } }
  });
  assert.equal(chooseAccurateBestDefense(human, { canDodge: true, canParry: true, attackerSize: 2 }).parryScore, null);
  human.system.skills.parry.rank = "expert";
  assert.equal(chooseAccurateBestDefense(human, { canDodge: true, canParry: true, attackerSize: 4 }).parryScore, null);

  assert.equal(chooseAccurateBestDefense(makeActor({ type: "vehicle", system: { derived: { walker: false, swerveDisabled: false } } })).pick, "swerve");
  assert.equal(chooseAccurateBestDefense(makeActor({ type: "vehicle", system: { derived: { walker: true } } })).pick, "dodge");
  assert.equal(chooseAccurateBestDefense(makeActor({ type: "horde" })).pick, null);
});

// ═════════════════════════════════════════════════════════════════════════════
//  3. TURN AUTOMATION (turn-automation.mjs)
// ═════════════════════════════════════════════════════════════════════════════

test("getRegenerationRating & detectRegenSuppressingDamage & resolveActorByName (CRITICAL #6 + HIGH #12)", () => {
  const bothRegen = makeActor({
    items: [trait("Regeneration (3)", 3)],
    system: { haemActive: { stage: 2, regen: 2 } }
  });
  assert.equal(getRegenerationRating(bothRegen), 3);

  const falsePositiveHtml = `
    <div class="wh-roll-result">
      <div class="roll-header">Урон → Тролль</div>
      <div class="roll-damage-meta">Источник: <b>Инквизитор Огненная Длань</b> (Болтер) · Урон: 12</div>
      <div class="dmg-absorption-detail">AP брони: 4 + T.b: 5 · Мукраноид Саламандр: +4 против E(Fl)</div>
      <div class="roll-hit-line"><span class="roll-hit-idx">Непоглощённый урон</span><span>5</span></div>
    </div>`;
  assert.equal(detectRegenSuppressingDamage(falsePositiveHtml), null);

  assert.equal(detectRegenSuppressingDamage(`<div>Источник: <b>Боец</b> (Огнемёт) · Непоглощённый урон 4</div>`), "fire");
  assert.equal(detectRegenSuppressingDamage(`<div>Источник: <b>Боец</b> (Мельтаган) · Непоглощённый урон 8</div>`), "fire");
  assert.equal(detectRegenSuppressingDamage(`<div>Источник: <b>Боец</b> (Инферно-пистолет) · Непоглощённый урон 6</div>`), "fire");
  assert.equal(detectRegenSuppressingDamage(`<div>Источник: <b>Тиранид</b> (Коррозийный плевок) · Непоглощённый урон 4</div>`), "acid");
  assert.equal(detectRegenSuppressingDamage(`<div class="dmg-absorption-detail">Варп-Оружие: W.b 4</div><div>Непоглощённый урон 5</div>`), "warp");
  assert.equal(detectRegenSuppressingDamage(`<div>Непоглощённый урон 3</div>`, { flags: { [NS]: { attack: { opts: { subtype: "Fl" } } } } }), "fire");

  const origGame = globalThis.game;
  const origCanvas = globalThis.canvas;
  try {
    const worldClone = makeActor({ id: "world-1", name: "Культист" });
    const tokenClone = makeActor({ id: "tok-1", name: "Культист" });
    const combatClone = makeActor({ id: "cb-1", name: "Культист" });

    globalThis.game = {
      actors: [worldClone],
      combat: { combatants: [{ actor: combatClone, name: "Культист" }] }
    };
    globalThis.canvas = { tokens: { placeables: [{ actor: tokenClone, name: "Культист" }] } };

    assert.equal(resolveActorByName("Культист").id, "cb-1");

    globalThis.game.combat = null;
    assert.equal(resolveActorByName("Культист").id, "tok-1");

    globalThis.canvas.tokens.placeables = [];
    assert.equal(resolveActorByName("Культист").id, "world-1");
  } finally {
    globalThis.game = origGame;
    globalThis.canvas = origCanvas;
  }
});

test("resolveRegenerationTick: успех, провал, подавление, Wraithbone исключён и крит при Undying", async () => {
  const troll = makeActor({
    items: [trait("Regeneration / Регенерация (3)", 3)],
    system: {
      wounds: { value: 8, max: 12, critical: 0 },
      characteristics: { t: { total: 50, bonus: 5 } }
    }
  });

  const rOk = await resolveRegenerationTick(troll, { rollFn: () => 35 });
  assert.equal(rOk.success, true);
  assert.equal(rOk.healed, 3);
  assert.equal(troll.system.wounds.value, 11);

  const rCap = await resolveRegenerationTick(troll, { rollFn: () => 20 });
  assert.equal(rCap.healed, 1);
  assert.equal(rCap.nextWounds, 12);

  troll.system.wounds.value = 6;
  await suppressRegeneration(troll, "fire", 2);
  const rSupp = await resolveRegenerationTick(troll, { rollFn: () => 5 });
  assert.equal(rSupp.suppressed, true);
  assert.equal(rSupp.healed, 0);

  const rAfter = await resolveRegenerationTick(troll, { rollFn: () => 15 });
  assert.equal(rAfter.suppressed, false);
  assert.equal(rAfter.healed, 3);

  const wraithArmor = makeActor({
    items: [trait("Wraithbone Regeneration", 3)],
    system: { wounds: { value: 4, max: 12, critical: 0 } }
  });
  assert.equal((await resolveRegenerationTick(wraithArmor, { rollFn: () => 1 })).triggered, false);

  const undyingRegen = makeActor({
    items: [trait("Regeneration (3)", 3), trait("Undying / Неумирающий")],
    system: {
      wounds: { value: 0, max: 14, critical: 4 },
      characteristics: { t: { total: 55, bonus: 5 } }
    }
  });
  const rCrit = await resolveRegenerationTick(undyingRegen, { rollFn: () => 22 });
  assert.equal(rCrit.critHealed, 3);
  assert.equal(undyingRegen.system.wounds.critical, 1);
});

test("Stuff of Nightmares (HIGH #12): превентивный preUpdateActor блок + resolveStuffOfNightmares", async () => {
  const daemon = makeActor({
    items: [trait("Stuff of Nightmares / Существо из Кошмаров")],
    system: {
      conditions: { bleeding: true, stunned: true, stunnedRounds: 3, poisoned: true, prone: true }
    }
  });

  const flatCh = { "system.conditions.bleeding": true, "system.conditions.stunnedRounds": 2, "system.conditions.prone": true };
  const s1 = sanitizeStuffOfNightmaresChanges(daemon, flatCh);
  assert.equal(s1.modified, true);
  assert.equal(flatCh["system.conditions.bleeding"], false);
  assert.equal(flatCh["system.conditions.stunnedRounds"], 0);
  assert.equal(flatCh["system.conditions.prone"], true);

  const nestedCh = { system: { conditions: { poisoned: true, stunned: true } } };
  const s2 = sanitizeStuffOfNightmaresChanges(daemon, nestedCh);
  assert.equal(s2.modified, true);
  assert.equal(nestedCh.system.conditions.poisoned, false);
  assert.equal(nestedCh.system.conditions.stunned, false);

  const res = await resolveStuffOfNightmares(daemon);
  assert.equal(res.triggered, true);
  assert.deepEqual(res.cleared.sort(), ["bleeding", "poisoned", "stunned"]);
  assert.equal(daemon.system.conditions.prone, true);
});

test("resolveUndyingStatus (HIGH #12): НЕ стартует на critical === 1..9 без смертельного маркера; стартует на dead/defeated/critical>=10", async () => {
  const lich = makeActor({
    items: [trait("Undying / Неумирающий")],
    system: { wounds: { value: 0, max: 14, critical: 1 } }
  });

  const nonLethal1 = await resolveUndyingStatus(lich, { rollFn: () => 2 });
  assert.equal(nonLethal1.triggered, false);
  assert.equal(nonLethal1.active, false);

  lich.system.wounds.critical = 6;
  const nonLethal6 = await resolveUndyingStatus(lich, { rollFn: () => 2 });
  assert.equal(nonLethal6.triggered, false);

  lich.system.wounds.critical = 10;
  const end1 = await handleTurnEndAutomation(lich, { rollFn: () => 2, silent: true });
  assert.equal(end1.undying.triggered, true);
  assert.equal(end1.undying.started, true);
  assert.equal(end1.undying.remainingRounds, 2);

  const end2 = await resolveUndyingStatus(lich);
  assert.equal(end2.remainingRounds, 1);
  assert.equal(end2.expired, false);

  const end3 = await resolveUndyingStatus(lich);
  assert.equal(end3.remainingRounds, 0);
  assert.equal(end3.expired, true);
  assert.equal(end3.warnGM, true);

  lich.system.wounds.critical = 0;
  lich.system.wounds.value = 3;
  const stabilized = await resolveUndyingStatus(lich);
  assert.equal(stabilized.active, false);
  assert.equal(stabilized.remainingRounds, null);

  const deadLich = makeActor({
    items: [trait("Undying")],
    statuses: new Set(["dead"]),
    system: { wounds: { value: 0, max: 14, critical: 4 } }
  });
  const byDead = await resolveUndyingStatus(deadLich, { rollFn: () => 5 });
  assert.equal(byDead.started, true);
  assert.equal(byDead.remainingRounds, 5);

  const horror = makeActor({
    items: [trait("Stuff of Nightmares"), trait("Regeneration (2)", 2)],
    system: {
      wounds: { value: 5, max: 10, critical: 0 },
      characteristics: { t: { total: 60 } },
      conditions: { bleeding: true, poisoned: true }
    }
  });
  const start = await handleTurnStartAutomation(horror, { rollFn: () => 10, silent: true });
  assert.equal(start.stuffOfNightmares.triggered, true);
  assert.equal(start.regeneration.healed, 2);
});

// ═════════════════════════════════════════════════════════════════════════════
//  4. TWO-WEAPON FIGHTING, RAPID RELOAD & QUICK DRAW (two-weapon.mjs)
// ═════════════════════════════════════════════════════════════════════════════

test("calcTwoWeaponPenalty: полная матрица комбинаций талантов парного боя", () => {
  const sword1 = weapon("Цепной Меч", { weaponClass: "melee" }, "sw1");
  const sword2 = weapon("Силовой Меч", { weaponClass: "melee" }, "sw2");
  const knife = weapon("Боевой Нож", { weaponClass: "melee" }, "kn1");
  const pistol1 = weapon("Болт-Пистолет", { weaponClass: "pistol" }, "p1");
  const pistol2 = weapon("Плазменный Пистолет", { weaponClass: "pistol" }, "p2");
  const fist1 = weapon("Силовой Кулак", { weaponClass: "melee", unarmed: true }, "f1");
  const fist2 = weapon("Кулак", { weaponClass: "melee", unarmed: true }, "f2");
  const thrown1 = weapon("Метательный Нож", { weaponClass: "thrown" }, "th1");
  const thrown2 = weapon("Сюрикен", { weaponClass: "thrown" }, "th2");

  const plain = makeActor();
  assert.equal(calcTwoWeaponPenalty(plain, sword1, sword2).mainHandPenalty, -20);
  assert.equal(calcTwoWeaponPenalty(plain, sword1, sword2).offHandPenalty, -40);

  const ambiOnly = makeActor({ items: [talent("Ambidextrous / Амбидекстр")] });
  assert.equal(calcTwoWeaponPenalty(ambiOnly, sword1, sword2).offHandPenalty, -10);

  const twwMelee = makeActor({ items: [talent("Two Weapon Wielder (Melee)")] });
  assert.equal(calcTwoWeaponPenalty(twwMelee, sword1, sword2).offHandPenalty, -20);
  assert.equal(calcTwoWeaponPenalty(twwMelee, pistol1, pistol2).hasTwoWeaponWielder, false);

  const dancer = makeActor({
    items: [talent("Two-Weapon Wielder"), talent("Ambidextrous"), talent("Blade Dancer / Танцор с Клинками")]
  });
  assert.equal(calcTwoWeaponPenalty(dancer, sword1, sword2).mainHandPenalty, 0);

  const gunslinger = makeActor({ items: [talent("Two-Weapon Wielder"), talent("Gunslinger / Македонец")] });
  assert.equal(calcTwoWeaponPenalty(gunslinger, pistol1, pistol2).mainHandPenalty, -10);
  assert.equal(calcTwoWeaponPenalty(gunslinger, sword1, sword2).mainHandPenalty, -20);

  const duelist = makeActor({
    items: [talent("Two-Weapon Wielder"), talent("Sidearm / Запасной Ствол"), talent("Sideblade / Запасной Клинок")]
  });
  assert.equal(calcTwoWeaponPenalty(duelist, pistol1, sword1).mainHandPenalty, -10);
  assert.equal(calcTwoWeaponPenalty(duelist, pistol1, knife).mainHandPenalty, 0);

  const brawler = makeActor({ items: [talent("Two-Weapon Wielder"), talent("Brawler / Боксёр")] });
  assert.equal(calcTwoWeaponPenalty(brawler, fist1, fist2).mainHandPenalty, -10);

  const fan = makeActor({ items: [talent("Two-Weapon Wielder"), talent("Fan of Knives / Веер Ножей")] });
  assert.equal(calcTwoWeaponPenalty(fan, thrown1, thrown2).mainHandPenalty, -10);

  const master = makeActor({ items: [talent("Two-Weapon Master")] });
  assert.equal(calcTwoWeaponPenalty(master, pistol1, sword1).mainHandPenalty, 0);
  assert.equal(calcTwoWeaponPenalty(master, pistol1, sword1).offHandPenalty, 0);
});

test("computeTwoWeaponAttackThreshold & validateRangedAttackReady (HIGH #14) + reloadActionCost (MEDIUM #16)", () => {
  const pistol = weapon("Болт-Пистолет", {
    weaponClass: "pistol",
    attackBonus: 5,
    loadedAmmoId: "ammo-1",
    magazineCur: 8,
    magazineMax: 8,
    needsRecharge: false
  }, "wpn-bp");
  const mod = { id: "m1", type: "weaponMod", name: "Коллиматор", system: { installedOn: "wpn-bp", effects: { attackMod: 10 } } };
  const ammo = { id: "ammo-1", type: "ammo", name: "Боеприпасы", system: { attackMod: 5 } };
  const shooter = makeActor({
    items: [pistol, mod, ammo],
    system: { characteristics: { bs: { total: 40 }, ws: { total: 50 } } }
  });
  const rSingle = computeTwoWeaponAttackThreshold(shooter, pistol, -10, 0, { wpAttackMod: 5 });
  assert.equal(rSingle.rofBonus, 10);
  assert.equal(rSingle.threshold, 65);

  const knifeThrow = weapon("Метательный Нож", { weaponClass: "thrown" });
  assert.equal(computeTwoWeaponAttackThreshold(shooter, knifeThrow, -10).rofBonus, 0);

  const bestSword = weapon("Меч Best.Q", { weaponClass: "melee", quality: "best" });
  shooter.system.meleeStance = "aggressive";
  shooter.system.conditions.prone = true;
  shooter.system.conditions.blinded = true;
  assert.equal(computeTwoWeaponAttackThreshold(shooter, bestSword, -10).threshold, 20);
  assert.equal(computeTwoWeaponAttackThreshold(shooter, pistol, -10).autoFailBlinded, true);
  assert.equal(computeTwoWeaponAttackThreshold(shooter, pistol, -10).threshold, 0);

  assert.equal(validateRangedAttackReady(pistol).ok, true);
  const emptyPistol = weapon("Пустой Пистолет", { weaponClass: "pistol", magazineCur: 0, magazineMax: 8 });
  assert.equal(validateRangedAttackReady(emptyPistol).ok, false);
  const rechargePistol = weapon("Плазма на подзарядке", { weaponClass: "pistol", magazineCur: 4, magazineMax: 8, needsRecharge: true });
  assert.equal(validateRangedAttackReady(rechargePistol).ok, false);

  const noTalent = makeActor();
  const fast = makeActor({ items: [talent("Rapid Reload / Быстрая Перезарядка"), talent("Quick Draw / Быстрое Выхватывание")] });

  for (const raw of ["Full", "1", "Полное действие", "Полн.", "1 Полное"]) {
    const w = weapon("Тест", { weaponClass: "basic", reload: raw });
    assert.equal(reloadActionCost(w, noTalent).effectiveHalfActions, 2, `Ожидалось Full (2 ПД) для "${raw}"`);
    assert.equal(reloadActionCost(w, fast).effectiveHalfActions, 1, `Ожидалось Half (1 ПД) с Rapid Reload для "${raw}"`);
  }
  for (const raw of ["2 Full", "2", "2 Полных", "2 Полных действия"]) {
    const w = weapon("Тяжёлое", { weaponClass: "heavy", reload: raw });
    assert.equal(reloadActionCost(w, noTalent).effectiveHalfActions, 4, `Ожидалось 2 Full (4 ПД) для "${raw}"`);
    assert.equal(reloadActionCost(w, fast).effectiveHalfActions, 2, `Ожидалось 1 Full (2 ПД) с Rapid Reload для "${raw}"`);
  }
  for (const raw of ["Half", "½", "Полудействие", "Полуд."]) {
    const w = weapon("Пистолет", { weaponClass: "pistol", reload: raw });
    assert.equal(reloadActionCost(w, noTalent).effectiveHalfActions, 1, `Ожидалось Half для "${raw}"`);
    assert.equal(reloadActionCost(w, fast).effectiveHalfActions, 0, `Ожидалось Free с Rapid Reload для "${raw}"`);
  }

  const w1h = weapon("Гладиус", { weaponClass: "melee", grips: "1р" });
  const w2h = weapon("Громовой Молот", { weaponClass: "melee", grips: "2р" });
  const wHeavy = weapon("Тяжёлый Болтер", { weaponClass: "heavy" });
  assert.equal(canQuickDraw(fast, pistol).allowed, true);
  assert.equal(canQuickDraw(fast, w1h).allowed, true);
  assert.equal(canQuickDraw(fast, w2h).allowed, false);
  assert.equal(canQuickDraw(fast, wHeavy).allowed, false);

  const pairActor = makeActor({ items: [pistol, w1h, w2h, wHeavy] });
  const col = collectTwoWeaponPairs(pairActor);
  assert.equal(col.oneHanded.length, 2);
  assert.equal(col.pairs.length, 2);
});

// ═════════════════════════════════════════════════════════════════════════════
//  5. CHAT ACTIONS (chat-actions.mjs)
// ═════════════════════════════════════════════════════════════════════════════

test("CRITICAL #5 + HIGH #9: undoRef корреляция дубликатов токенов, провальные карточки, Die Hard 1d10/1d20, Knife Fighter урон, вне боя messageId", async () => {
  clearRecentSnapshots();
  const tokA = makeActor({ id: "base-cultist", uuid: "Scene.s1.Token.tokA.Actor.base-cultist", name: "Культист" });
  const tokB = makeActor({ id: "base-cultist", uuid: "Scene.s1.Token.tokB.Actor.base-cultist", name: "Культист" });
  const snapA = await recordDamageSnapshot(tokA, captureActorDamageState(tokA), { id: "snap-A" });
  const snapB = await recordDamageSnapshot(tokB, captureActorDamageState(tokB), { id: "snap-B" });
  assert.equal(snapA.id, "snap-A");
  assert.equal(snapB.id, "snap-B");

  const dmgMsg = { content: `<div class="wh-roll-result"><div class="roll-header">Урон → Культист</div></div>`, timestamp: Date.now() };
  const corr = correlateDamageMessageToSnapshot(dmgMsg, [
    { actorUuid: tokA.uuid, actorName: "Культист", snapshotId: "snap-A", ts: Date.now() - 200, claimed: false },
    { actorUuid: tokB.uuid, actorName: "Культист", snapshotId: "snap-B", ts: Date.now() - 50, claimed: false }
  ]);
  assert.deepEqual(corr, { actorUuid: tokB.uuid, snapshotId: "snap-B" });

  assert.equal(parseThresholdFromCardText("WP: 50 + 5×3 → Порог: 65"), 65);
  assert.equal(parseThresholdFromCardText("Порог72РежимОдиночный"), 72);
  assert.equal(parseThresholdFromCardText("📌 Подавление: тест W (45, Команд. +10) — 78, провал."), 45);
  assert.equal(parseThresholdFromCardText("Бросок 32 / 60"), 60);

  const successCard = { querySelector: (sel) => sel === ".roll-success" ? {} : null };
  const failCard = { querySelector: (sel) => sel === ".roll-failure" ? {} : null };
  const pinFailCard = { querySelector: () => null, textContent: "📌 Подавление: тест W (45) — 80, провал." };
  assert.equal(isFailedRollCard(successCard), false);
  assert.equal(isFailedRollCard(failCard), true);
  assert.equal(isFailedRollCard(pinFailCard, "pinning"), true);

  const hero = makeActor({
    items: [
      talent("Blademaster / Мастер Клинка"),
      talent("Knife Fighter / Боец на Ножах"),
      talent("Die Hard / Крепкий Орешек"),
      talent("Unshakeable Faith / Непоколебимая Вера")
    ],
    system: { conditions: { haemorrhagingLevel: 2 } }
  });
  const knife = weapon("Боевой Нож", { weaponClass: "melee", damage: "1d10+2" });

  const dieHardCand = detectRerollCandidates(hero, "bleeding", { round: 1 })[0];
  const bleedRes = await executeTalentReroll(hero, dieHardCand, {
    cardKind: "bleeding",
    round: 1,
    rollFn: () => 8,
    silent: true
  });
  assert.equal(bleedRes.rollType, "1d10");
  assert.equal(bleedRes.roll, 8);
  assert.equal(bleedRes.modifiedRoll, 6);
  assert.equal(bleedRes.noHaem, true);

  hero.system.physio = { bleedD20: true };
  const bleed20 = await executeTalentReroll(hero, dieHardCand, {
    cardKind: "bleeding",
    round: 2,
    rollFn: () => 15,
    silent: true
  });
  assert.equal(bleed20.rollType, "1d20");
  assert.equal(bleed20.modifiedRoll, 13);

  const kfCand = detectRerollCandidates(hero, "melee", { weapon: knife, round: 1 }).find(c => c.key === "knife-fighter");
  assert.equal(kfCand.rerollType, "damage");
  const kfRes = await executeTalentReroll(hero, kfCand, { weapon: knife, round: 1, rollFn: () => 7, silent: true });
  assert.equal(kfRes.rollType, "damage");
  assert.equal(kfRes.roll, 9);

  await resetRerollUsage(hero, "all");
  await markRerollUsed(hero, "blademaster", { round: null, messageId: "msg-1" });
  assert.equal(isRerollAvailable(hero, "blademaster", "round", { round: null, messageId: "msg-1" }), false);
  assert.equal(isRerollAvailable(hero, "blademaster", "round", { round: null, messageId: "msg-2" }), true);
});

test("buildEnhancedPsyOpposedData + rollEnhancedPsyOpposed + rollDenyTheWitch (с тратой Реакции и каноном Mental Fortitude/Tireless)", async () => {
  const inquisitor = makeActor({
    items: [
      { id: "hood-inq", type: "gear", name: "Psychic Hood / Психический Капюшон", system: {} },
      talent("Orthoproxy / Ортопрокси"),
      talent("Bastion of Iron Will / Бастион Железной Воли"),
      talent("Deny the Witch / Отвергнуть Ведьму"),
      talent("Psychic Hood Training / Капюшон Либрариума"),
      talent("Defiance / Неповиновение"),
      talent("Mental Fortitude / Ментальная Стойкость")
    ],
    system: {
      characteristics: { wp: { total: 50, bonus: 5 } },
      psyker: { rating: 4, currentRating: 4 },
      fatigue: { value: 2 }
    }
  });

  // 50 - 10 (base) + 20 (Orthoproxy) + 20 (Bastion 4*5) = 80
  // Psychic Hood Training (+10) действует ТОЛЬКО на реакцию Пси-Капюшона (Deny the Witch), не на обычные встречные психотесты!
  const data = buildEnhancedPsyOpposedData(inquisitor, {
    charKey: "wp",
    baseMod: -10,
    isPsyPower: true,
    isMindControl: true,
    isHated: true
  });
  assert.equal(data.threshold, 80);
  assert.equal(data.advantage, true);
  assert.ok(data.notes.some(n => /Deny the Witch/i.test(n)));
  assert.ok(data.notes.some(n => /Psychic Hood Training/i.test(n)));

  // Без Психического Капюшона Psychic Hood Training не даёт +10
  const noHoodInq = makeActor({
    items: [
      talent("Deny the Witch / Отвергнуть Ведьму"),
      talent("Psychic Hood Training / Капюшон Либрариума")
    ],
    system: { characteristics: { wp: { total: 50, bonus: 5 } }, psyker: { rating: 4, currentRating: 4 } }
  });
  const noHoodData = buildEnhancedPsyOpposedData(noHoodInq, { charKey: "wp", isPsyPower: true });
  assert.equal(noHoodData.threshold, 50);
  assert.ok(noHoodData.notes.some(n => /требует надетого Психического Капюшона/i.test(n)));

  inquisitor.system.fatigue.value = 6;
  assert.equal(buildEnhancedPsyOpposedData(inquisitor, { charKey: "wp", isPsyPower: true }).threshold, 60);
  inquisitor.system.fatigue.value = 2;

  const tirelessPsy = makeActor({
    items: [talent("Tireless / Неутомимый")],
    system: { characteristics: { wp: { total: 50, bonus: 5 } }, fatigue: { value: 1 } }
  });
  assert.equal(buildEnhancedPsyOpposedData(tirelessPsy, { charKey: "wp", isPsyPower: true }).threshold, 40);

  const oppRes = await rollEnhancedPsyOpposed(inquisitor, {
    charKey: "wp",
    casterDeg: 3,
    casterThr: 70,
    isPsyPower: true,
    isHated: true,
    rollFn: seqRoll([92, 18]),
    silent: true
  });
  assert.equal(oppRes.defenderWins, true);
  assert.equal(oppRes.roll, 18);

  const blank = makeActor({ system: { conditions: { nullField: true } } });
  const nullDeny = await rollDenyTheWitch(blank, { casterDeg: 8, silent: true });
  assert.equal(nullDeny.autoNullify, true);
  assert.equal(nullDeny.denied, true);
  assert.equal(getTypedReactions(blank).base, 1);

  const librarian = makeActor({
    items: [
      { id: "g1", type: "gear", name: "Psychic Hood / Психический Капюшон", system: { equipped: true } },
      talent("Psychic Hood Training"),
      talent("Step Aside")
    ],
    system: {
      characteristics: { wp: { total: 50, bonus: 5 } },
      psyker: { rating: 3, currentRating: 3 }
    }
  });
  const denyWin = await rollDenyTheWitch(librarian, {
    casterDeg: 4,
    casterThr: 80,
    rollFn: () => 25,
    silent: true
  });
  // 50 (WP) + min(20, 3*5 + 10) = 70 (суммарный бонус капюшона и Psychic Hood Training не выше +20)
  assert.equal(denyWin.data.threshold, 70);
  assert.equal(denyWin.denied, true);
  assert.equal(getTypedReactions(librarian).base, 0);
  assert.equal(getTypedReactions(librarian).evadeOnly, 1);

  const denyBlocked = await rollDenyTheWitch(librarian, { casterDeg: 2, rollFn: () => 10, silent: true });
  assert.equal(denyBlocked.ok, false);
  assert.equal(denyBlocked.blocked, true);
});

test("registerChatActions: инъекция .wda-undo-dmg-btn по flags['warhammer-dbc'].undoRef и .wda-deny-witch-btn (без .wda-psy-enhanced-btn)", async () => {
  const registered = {};
  const origHooks = globalThis.Hooks;
  const origGame = globalThis.game;
  const origDoc = globalThis.document;
  const origFromUuidSync = globalThis.fromUuidSync;
  const origHTMLElement = globalThis.HTMLElement;

  try {
    globalThis.Hooks = { on: (name, fn) => { registered[name] = fn; } };
    globalThis.document = { createElement: (tag) => makeMockEl(tag) };
    globalThis.HTMLElement = Object;

    const actor = makeActor({ id: "vic-1", uuid: "Actor.vic-1", name: "Жертва" });
    await recordDamageSnapshot(actor, captureActorDamageState(actor), { id: "snap-ref-1", reason: "Тест" });
    actor.system.wounds.value = 3;
    const undoUpdates = [];
    actor.update = async (data, opts) => {
      undoUpdates.push({ data, opts });
      actor.system.wounds.value = data["system.wounds.value"];
    };

    globalThis.game = { user: { id: "gm-1", isGM: true }, users: { activeGM: { id: "gm-1" } } };
    globalThis.fromUuidSync = (u) => (u === actor.uuid ? actor : null);

    registerChatActions();
    assert.equal(typeof registered.renderChatMessageHTML, "function");

    // 1. Карточка урона с flags["warhammer-dbc"].undoRef → появляется .wda-undo-dmg-btn и откатывает урон по клику
    const dmgRoot = makeMockEl("div");
    const dmgCard = makeMockEl("div", { className: "wh-roll-result", text: "Урон → Жертва" });
    dmgCard.append(makeMockEl("div", { className: "roll-header", text: "Урон → Жертва" }));
    dmgRoot.append(dmgCard);

    const dmgMsg = {
      id: "msg-dmg-1",
      flags: { [NS]: { undoRef: { actorUuid: actor.uuid, snapshotId: "snap-ref-1" } } }
    };
    registered.renderChatMessageHTML(dmgMsg, dmgRoot);
    const undoBtn = dmgCard.querySelector(".wda-undo-dmg-btn");
    assert.ok(undoBtn, "Должна инъектиться кнопка .wda-undo-dmg-btn по flags['warhammer-dbc'].undoRef");
    await undoBtn.click();
    assert.equal(undoUpdates.length, 1);
    assert.equal(actor.system.wounds.value, 14);

    // 2. Карточка психосилы с .wh-psy-oppose-btn → инъектится .wda-deny-witch-btn, но НЕ .wda-psy-enhanced-btn
    const psyRoot = makeMockEl("div");
    const psyCard = makeMockEl("div", { className: "wh-roll-result", text: "Психосила · Порог: 65" });
    psyCard.append(makeMockEl("div", { className: "roll-header", text: "Болт Перемен" }));
    psyCard.append(makeMockEl("button", { className: "wh-psy-oppose-btn", dataset: { power: "Болт Перемен", deg: "3", threshold: "65" } }));
    psyRoot.append(psyCard);

    registered.renderChatMessageHTML({ id: "msg-psy-1", flags: {} }, psyRoot);
    assert.ok(psyCard.querySelector(".wda-deny-witch-btn"), "Должна инъектиться .wda-deny-witch-btn");
    assert.equal(psyCard.querySelector(".wda-psy-enhanced-btn"), null, ".wda-psy-enhanced-btn удалена, т.к. psy-opposed.mjs нативно усилен");
  } finally {
    globalThis.Hooks = origHooks;
    globalThis.game = origGame;
    globalThis.document = origDoc;
    globalThis.fromUuidSync = origFromUuidSync;
    globalThis.HTMLElement = origHTMLElement;
  }
});

test("MEDIUM #19 + Frenzy flag (native + legacy): performCounterAttack и Fear Aura", async () => {
  const sword = weapon("Силовой Меч", { weaponClass: "melee", quality: "good", attackBonus: 5 }, "ca-sw");
  const mod = { id: "ca-m1", type: "weaponMod", name: "Сбалансированная рукоять", system: { installedOn: "ca-sw", effects: { attackMod: 10 } } };
  const duelist = makeActor({
    items: [talent("Counter Attack / Контратака"), sword, mod],
    system: {
      meleeStance: "aggressive",
      characteristics: { ws: { total: 50 } },
      conditions: { prone: true, blinded: true }
    }
  });

  // По DoomBC Counter Attack: −10 (не −20), не тратит Реакцию, но ограничен 1/раунд
  const calc = computeCounterAttackThreshold(duelist, sword, { wpAttackMod: 5 });
  assert.equal(calc.threshold, 25);

  const ca1 = await performCounterAttack(duelist, { weapon: sword, wpAttackMod: 5, rollFn: () => 12, silent: true });
  assert.equal(ca1.ok, true);
  assert.equal(ca1.threshold, 25);
  assert.equal(ca1.test.success, true);

  const ca2 = await performCounterAttack(duelist, { weapon: sword, rollFn: () => 5, silent: true });
  assert.equal(ca2.ok, false);
  assert.equal(ca2.blocked, true);

  // Нативное system.conditions.frenzied и legacy-флаг warhammer-dbc-automation.frenzied дают иммунитет к Страху
  const berserkNative = makeActor({ system: { conditions: { frenzied: true } } });
  const rNative = await resolveFearTest(berserkNative, { fearRating: 4, rollFn: () => 99, silent: true });
  assert.equal(rNative.autoPass, true);
  assert.equal(rNative.success, true);

  const berserkLegacy = makeActor({ flags: { [LEGACY_MODULE_ID]: { frenzied: true } } });
  const rFrenzy = await resolveFearTest(berserkLegacy, { fearRating: 4, rollFn: () => 99, silent: true });
  assert.equal(rFrenzy.autoPass, true);
  assert.equal(rFrenzy.success, true);

  const posted = [];
  const origChat = globalThis.ChatMessage;
  try {
    globalThis.ChatMessage = {
      getSpeaker: ({ actor }) => ({ alias: actor.name }),
      create: async (data) => { posted.push(data); return data; }
    };
    const horror = makeActor({ name: `Демон <img src=x onerror=alert(1)>`, system: { fearRating: 3 } });
    const req = await requestFearTestCard(horror);
    assert.equal(req.fearRating, 3);
    assert.ok(!posted[0].content.includes("<img"));
    assert.ok(posted[0].content.includes("wda-fear-roll-btn"));
  } finally {
    globalThis.ChatMessage = origChat;
  }

  assert.equal(hasCounterAttack(duelist), true);
  assert.equal(detectCardKind({ flags: { [NS]: { attack: { charKey: "ws" } } } }), "melee");
});
