import { loyalRules, loyalRule, ownedLoyalRules, loyalTargetKey, verdictFor, selectedEnemy } from "./loyal-rules.mjs";
import { expiredTactic, loyalPsyFx, painLevel, tactics } from "./loyal-passives.mjs";
import { specialTools, runSpecial } from "./loyal-special.mjs";
import { applyOrderCost, directAction, directSummary, prepareOrder } from "./loyal-gaps.mjs";
import { PSY_FX_PROVIDERS } from "../constants/talent-mechanics.mjs";
import { adjustReactions, changeTactic, checkTactic, finishTactic, recoverNurgle, removeTacticLayer, ritualDamage } from "./loyal-cycle.mjs";

export const loyalNames = Array.from(loyalRules.values(), rule => rule.name);
const path = "flags.warhammer-dbc.loyalTactics.";
const painPath = "flags.warhammer-dbc.loyalPain";
const scopeNames = {
  self: "Себе", one: "Одной отмеченной цели", allies: "Отмеченным целям", group: "Себе и отмеченным целям"
};
const durations = {
  combat: "до конца боя", round: "до конца раунда", caster: "до начала следующего хода источника",
  targetEnd: "до конца следующего хода цели", manual: "до ручного снятия", instant: "сразу", intRounds: "на I.b раундов",
  willRounds: "на первые W.b раундов боя", nextRound: "до конца следующего раунда"
};
const keyOf = (def, choice) => "loyal:" + def.id + ":" + choice;
const warn = msg => globalThis.ui?.notifications?.warn(msg);
const info = msg => globalThis.ui?.notifications?.info(msg);
const bonus = (actor, key) => Number(actor.system.characteristics?.[key]?.bonus) || 0;
const clearRecord = (prefix,id) => {
  const deletion = globalThis.foundry?.data?.operators?.ForcedDeletion;
  return deletion ? { [prefix + id]: deletion.create() } : { [prefix + "-=" + id]: null };
};
const clearEffect = id => clearRecord(path, id);
const ledgerPath = "flags.warhammer-dbc.loyalLedger.";

export function loyalTools(actor, item, { edit = false } = {}) {
  const actions = [], summary = [];
  const def = loyalRule(item);
  if (!def) return { actions, summary };
  const button = (choice, label, hint) => {
    if (edit) actions.push({ key: keyOf(def, choice), label, hint });
  };
  if (def.summary) summary.push({ tag: "Расчёт", text: def.summary });
  if (def.special) specialTools(actor, def, button, summary);
  if (def.buttons) {
    directSummary(actor,def,summary);
    for (const [choice,label] of Object.entries(def.buttons)) button(choice,label,def.label+" · "+label);
  }
  if (def.tests) for (const t of def.tests) {
    const value = t.adv ? "Преимущество" : t.twice ? "Успехи ×2" : t.deg ? "+" + t.deg + " Усп." : (t.mod > 0 ? "+" : "") + t.mod;
    summary.push({ tag: t.when ? "Выбор" : "Авто", text: value + " · " + (t.when || "Linguistics и Trade (Linguist)") });
  }
  for (const h of def.hits || []) summary.push({ tag: "Атака", text: (h.mod > 0 ? "+" : "") + h.mod + " · " + h.when });
  if (def.id === "pain") {
    const count = painLevel(actor);
    summary.push({ tag: "Урон", text: "+" + count + " из 5" });
    if (count < 5) button("plus", "+1 попадание", "Добавить вручную, если урон прошёл вне боевого модуля.");
    if (count) button("minus", "−1 попадание", "Исключить попадание, например от союзника.");
    if (count) button("reset", "Сброс", "Обнулить накопленные попадания.");
  }
  if (def.actions) {
    const current = tactics(actor)[def.id];
    const currentAction = def.actions[current?.choice];
    if (currentAction?.effect) summary.push({ tag: "Активно", text: currentAction.label });
    for (const [choice, act] of Object.entries(def.actions)) {
      let hint = scopeNames[act.scope] + " · " + durations[act.duration];
      if (act.fatigue) hint += " · " + (act.fatigue > 0 ? "+" : "−") + "1 Усталость";
      if (act.once) hint += act.once === "combat" ? " · раз за бой" : " · раз за раунд";
      if (!["manual", "instant"].includes(act.duration)) hint += ". Вне боя снимите вручную";
      button(choice, act.label, hint);
    }
    if (Object.values(def.actions).some(a => a.duration !== "instant")) {
      button("clear", "Снять", "Снять наложенный этим персонажем эффект с себя и/или отмеченных целей. Потраченные ресурсы не возвращаются.");
    }
  }
  return { actions, summary };
}

function recipients(actor, scope, user) {
  const unique = new Map();
  if (scope === "self" || scope === "group") unique.set(actor.uuid, actor);
  if (scope !== "self") for (const token of user?.targets || []) {
    const target = token?.actor;
    if (target?.uuid && target.system?.characteristics) unique.set(target.uuid, target);
  }
  return [...unique.values()];
}

export function recordTactic(source, target, choice, action, combat) {
  const record = {
    choice, source: source.uuid, int: bonus(source, "int"),
    combat: null, round: null, sourceTurn: null, until: null, endRound: null, inclusive: false
  };
  if (!combat?.started || action.duration === "manual") return record;
  const round = Number(combat.round);
  record.combat = combat.id;
  record.round = round;
  const turns = combat.turns || [];
  const position = actor => turns.findIndex(c => c.actor?.uuid === actor.uuid);
  const index = position(source);
  record.sourceTurn = turns[index]?.id || null;
  switch (action.duration) {
    case "combat": record.endRound = Number.MAX_SAFE_INTEGER; break;
    case "round": record.endRound = round; break;
    case "nextRound": record.endRound = round + 1; break;
    case "intRounds": record.endRound = round + Math.max(1, record.int) - 1; break;
    case "willRounds": record.endRound = Math.max(1, bonus(source,"wp")); break;
    default: {
      const byTarget = action.duration === "targetEnd";
      const i = byTarget ? position(target) : index;
      record.until = turns[i]?.id || null;
      record.endRound = round + Number(i <= Number(combat.turn));
      record.inclusive = byTarget;
      break;
    }
  }
  return record;
}

const pending = new WeakSet();
export async function runLoyalAction(sheet, item, actionKey) {
  const actor = sheet?.actor;
  if (!sheet?.isEditable || !actor?.isOwner || !item?.id || pending.has(actor)) return false;
  const owned = actor.items.get(item.id);
  if (!owned || !loyalTools(actor, owned, { edit: true }).actions.some(a => a.key === actionKey)) return false;
  const rule = loyalRule(owned);
  const choice = actionKey.split(":")[2];
  pending.add(actor);
  try {
    if (rule.id === "pain") {
      const n = painLevel(actor);
      await actor.update({ [painPath]: choice === "reset" ? 0 : n + (choice === "plus" ? 1 : -1) });
      return true;
    }
    const clear = choice === "clear";
    if (rule.buttons?.[choice]) return await directAction(actor,rule,choice);
    const choices = Object.values(rule.actions || {});
    const action = rule.actions?.[choice];
    if (!clear && !action && rule.special) return await runSpecial(actor, rule, choice);
    const scope = !clear ? action.scope : choices.every(a => a.scope === "self")
      ? "self" : choices.some(a => a.scope === "group" || a.scope === "self") ? "group" : "allies";
    const targets = recipients(actor, scope, globalThis.game?.user)
      .filter(t => !clear || tactics(t)[rule.id]?.source === actor.uuid);
    const limit = typeof action?.limit === "string" ? bonus(actor, action.limit) : action?.limit ?? Infinity;
    if (!targets.length || (scope === "one" && targets.length !== 1) || targets.length > limit) {
      warn(clear ? "Нет эффектов этого источника на выбранных целях." : scope === "one" ? "Отметьте одну цель." : "Отметьте цели эффекта" + (Number.isFinite(limit) ? " (до " + limit + ")." : "."));
      return false;
    }
    if (targets.some(t => !t.isOwner)) {
      warn("Для изменения всех отмеченных персонажей нужны права владельца. Мастер может применить эффект к группе.");
      return false;
    }
    const combat = globalThis.game?.combat;
    if (!checkTactic(actor, rule, choice, targets, combat)) return false;
    const order = clear ? null : prepareOrder(actor,rule,choice,action,targets,combat);
    if (order === false) return false;
    const plans = [];
    for (const target of targets) {
      const current = tactics(target)[rule.id];
      if (clear) {
        plans.push([target, clearEffect(rule.id)]);
        continue;
      }
      const update = {};
      if (action.duration !== "instant") {
        if (action.wound && current && !expiredTactic(current, combat) && current.choice !== "spent") {
          warn("Предыдущий ритуал ещё действует.");
          return false;
        }
        if (rule.id === "lash" && combat?.started && current?.combat === combat.id && current.round === combat.round) {
          warn("Ритм Вербератора уже применён к цели в этом раунде.");
          return false;
        }
        if (action.fatigue && current?.choice === choice && !expiredTactic(current, combat)) {
          warn("Сначала снимите предыдущий эффект.");
          return false;
        }
        if (rule.id === "ritual" && current?.choice === "chief" && choice === "blood" && !expiredTactic(current, combat)) continue;
        update[path + rule.id] = recordTactic(actor, target, choice, action, combat);
        Object.assign(update[path + rule.id],order?.record);
        if (rule.id === "lastDuty") update[ledgerPath+"lastDuty"]={combat:combat.id};
      }
      if (action.fatigue && target.system.fatigue) {
        update["system.fatigue.value"] = Math.max(0, (Number(target.system.fatigue.value) || 0) + action.fatigue);
      }
      if (action.heal) {
        const { value, max } = target.system.wounds ?? {};
        if (!Number.isFinite(value) || !Number.isFinite(max)) return false;
        update["system.wounds.value"] = Math.max(value, Math.min(max, value + Math.ceil(bonus(actor, "int") / 2)));
      }
      plans.push([target, update]);
    }
    if (!plans.length) {
      warn("На целях уже действует более сильный эффект.");
      return false;
    }
    if (order && await applyOrderCost(actor,rule,order) === false) return false;
    for (const [target, update] of plans) {
      const current = tactics(target)[rule.id];
      const next = update[path + rule.id];
      if (!clear) await changeTactic(actor, target, rule, action, next, update, targets, combat);
      if (clear && rule.id === "hound") {
        await finishTactic(target, rule.id, current, update);
        continue;
      }
      if (rule.id === "howl" && current?.layer) {
        await removeTacticLayer(target,current);
        if (!clear && !next.layer) next.layer = null;
      }
      const count = effect => effect?.surge ? 1 : Number(effect?.reactions || 0);
      const delta = count(action?.effect) - count(rule.actions?.[current?.choice]?.effect);
      if (Object.keys(update).length) await adjustReactions(target, combat, delta, update);
    }
    if (!clear && combat?.started && ["hound","howl"].includes(rule.id)) {
      await actor.update({["flags.warhammer-dbc.loyalLedger." + rule.id]:combat.id});
    }
    info(rule.label + (clear ? " · снято" : " · " + action.label) + " · целей " + plans.length);
    return true;
  } finally {
    pending.delete(actor);
  }
}

export function addPainForDamage(actor, changes, options) {
  // Число событий попадания, а не количество потерянных Ран.
  // Ручные правки листа, откат, усталость и поглощённые удары не учитываются.
  if (!options?.whAblativeHandled || ritualDamage.has(actor) || !ownedLoyalRules(actor).has("pain")) return;
  const after = changes.system?.wounds?.value ?? changes["system.wounds.value"];
  const crit = changes.system?.wounds?.critical ?? changes["system.wounds.critical"];
  if (!(after < actor.system.wounds?.value || crit > (actor.system.wounds?.critical ?? 0))) return;
  if (changes.system) {
    changes.flags ??= {};
    changes.flags["warhammer-dbc"] ??= {};
    changes.flags["warhammer-dbc"].loyalPain = Math.min(5, painLevel(actor) + 1);
  } else changes[painPath] = Math.min(5, painLevel(actor) + 1);
}

async function clearOnHit(message, _options, userId) {
  if (userId !== game.user.id) return;
  const attack = message.flags?.["warhammer-dbc"]?.attack;
  if (attack?.hit !== true || attack.charKey !== "ws") return;
  const actor = attack.actorUuid ? await globalThis.fromUuid(attack.actorUuid) : game.actors.get(attack.actorId);
  if (!actor?.isOwner) return;
  const update = {};
  if (painLevel(actor) && ownedLoyalRules(actor).has("pain")) update[painPath] = 0;
  if (attack.opts?.talentToggles?.includes?.("loyal-sentence") && ownedLoyalRules(actor).has("circle")) {
    const targets = message.flags["warhammer-dbc"].targets || [];
    const doc = targets.length === 1 ? await globalThis.fromUuid(targets[0]) : null;
    const target = doc?.actor || doc || (!targets.length && selectedEnemy());
    const row = verdictFor(actor, target);
    if (row?.count && row.count === row.armor + row.critical + row.reroll) {
      update["flags.warhammer-dbc.loyalLedger.circles." + loyalTargetKey(target)] = { ...row, count:0, armor:0, critical:0, reroll:0 };
    }
  }
  if (Object.keys(update).length) await actor.update(update);
}

const primaryGM = () => game.user.isGM && (!game.users.activeGM || game.users.activeGM.id === game.user.id);
const affectedActors = combat => new Set([...game.actors,
  ...Array.from(combat?.combatants ?? [], c => c.actor).filter(Boolean),
  ...Array.from(globalThis.canvas?.tokens?.placeables ?? [], t => t.actor).filter(Boolean)]);

// Снять временные эффекты после удаления последней копии выдавшего их
// предмета. Сторонние эффекты с тем же именем и потраченные ресурсы сохраняем.
async function cleanupItem(source, rule) {
  if (!source?.uuid || ownedLoyalRules(source).has(rule.id)) return;
  if (rule.id === "pain" && painLevel(source)) await source.update({[painPath]:0});
  if (!rule.actions && rule.id !== "stray") return;
  for (const actor of affectedActors(game.combat)) {
    const record = tactics(actor)[rule.id];
    if (!actor.isOwner || record?.source !== source.uuid) continue;
    if (rule.id === "howl") await removeTacticLayer(actor,record);
    await actor.update(clearEffect(rule.id));
  }
}

async function cleanup(combat, removed) {
  if (!primaryGM()) return;
  const actors = affectedActors(combat);
  for (const actor of actors) {
    const update = {};
    if (removed) {
      const borrowed = actor.items?.filter(i=>i.flags?.["warhammer-dbc"]?.echoCombat===combat.id).map(i=>i.id);
      if (borrowed?.length) await actor.deleteEmbeddedDocuments("Item",borrowed);
      const ledger = actor.flags?.["warhammer-dbc"]?.loyalLedger ?? {};
      for (const [key,row] of Object.entries(ledger.circles || {})) {
        if (row?.combat === combat.id) Object.assign(update,clearRecord(ledgerPath+"circles.",key));
      }
      if (ledger.vision?.combat === combat.id) Object.assign(update,clearRecord(ledgerPath,"vision"));
    }
    for (const [id, record] of Object.entries(tactics(actor))) {
      if (!loyalRules.has(id) || record?.combat !== combat.id) continue;
      if (removed || expiredTactic(record, combat)) {
        if (id === "howl") await removeTacticLayer(actor,record);
        if (id === "hound") await finishTactic(actor, id, record, clearEffect(id));
        else Object.assign(update, clearEffect(id));
      } else if (id === "sacrifice" && record.choice === "nurgle" && !record.healed &&
          combat.round === record.endRound && combat.combatant?.id === record.until) {
        await recoverNurgle(actor, record);
      } else if (id === "overdrive" && record.choice === "surge" &&
          (combat.round !== record.round || combat.combatant?.id !== record.sourceTurn)) update[path + id + ".choice"] = "cocktail";
    }
    if (Object.keys(update).length) await actor.update(update);
  }
}

let registered = false;
let queue = Promise.resolve();
export function registerLoyalEvents() {
  const hooks = globalThis.Hooks;
  if (registered || !hooks) return;
  registered = true;
  if (!PSY_FX_PROVIDERS.includes(loyalPsyFx)) PSY_FX_PROVIDERS.push(loyalPsyFx);
  const error = err => console.error("Warhammer DBC | Эффекты архетипов", err);
  const sweep = (combat, removed) => {
    if (!primaryGM()) return;
    // Foundry переиспользует экземпляр Combat. Сохраняем текущую границу
    // хода на случай, если следующий ход начнётся до завершения записи.
    const {id,round,turn,combatant,combatants,turns} = combat;
    const snapshot = {id,round,turn,combatant,combatants,turns};
    queue = queue.then(() => cleanup(snapshot, removed)).catch(error);
  };
  hooks.on("deleteItem", (item, _options, userId) => {
    if (!primaryGM() && (game.users.activeGM || userId !== game.user.id)) return;
    const rule = loyalRule(item);
    const source = item.parent;
    if (rule && source?.documentName === "Actor" && source.isOwner) {
      queue = queue.then(() => cleanupItem(source,rule)).catch(error);
    }
  });
  hooks.on("preUpdateActor", addPainForDamage);
  hooks.on("createChatMessage", (...args) => clearOnHit(...args).catch(error));
  hooks.on("updateCombat", (combat, changes) => {
    if ("round" in changes || "turn" in changes) sweep(combat, false);
  });
  hooks.on("deleteCombat", combat => sweep(combat, true));
}
