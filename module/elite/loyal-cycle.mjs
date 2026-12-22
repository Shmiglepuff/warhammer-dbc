import { tactics } from "./loyal-passives.mjs";
import { MASTIFF_NAME_RE, getLinkedMinions, docMatchesUuid } from "../automation/apps/minions/links.mjs";

export const isMastiff = (owner, dog) => dog.uuid !== owner.uuid &&
  (MASTIFF_NAME_RE.test(dog.name) || getLinkedMinions(owner).some(i => i.isMastiff && docMatchesUuid(dog,i.uuid)));

const ns = "warhammer-dbc";
const root = "flags." + ns + ".loyalLedger.";
const ledger = actor => actor.flags?.[ns]?.loyalLedger || {};
const warn = message => { globalThis.ui?.notifications?.warn(message); return false; };
const bonus = (actor,key) => Number(actor.system.characteristics?.[key]?.bonus) || 0;
const stamp = combat => combat?.started ? { combat: combat.id, round: combat.round } : { combat: null, round: null };
export const ritualDamage = new WeakSet();

export async function rollCard(actor, formula, flavor) {
  const roll = await new Roll(formula).evaluate();
  await roll.toMessage({ speaker: ChatMessage.getSpeaker({actor}), flavor });
  return roll.total;
}

async function selfDamage(actor, rawDamage, weaponName, damageType = "rending", hitLocation = "Правая рука") {
  const { applyDamageToActor } = await import("../combat/damage/apply-character.mjs");
  const before = actor.system.wounds.value - (actor.system.wounds.critical || 0);
  ritualDamage.add(actor);
  try {
    await applyDamageToActor(actor, { rawDamage, hitLocation, weaponName, damageType, unsoakable: true, ignoreShield: true });
  } finally { ritualDamage.delete(actor); }
  return Math.max(0, Math.min(rawDamage, before - actor.system.wounds.value + (actor.system.wounds.critical || 0)));
}

// Доступные Реакции и их максимальное число могут различаться, если участник
// уже защищался. Добавляем только новые слоты и сохраняем существующие траты.
export async function adjustReactions(actor, combat, delta, update) {
  const member = delta && combat?.started && combat.turns?.find(c => c.actor?.uuid === actor.uuid);
  if (!member) return actor.update(update);
  const { getTypedReactions } = await import("../automation/combat/reactions/state-sync.mjs");
  const previous = getTypedReactions(actor, member);
  await actor.update(update);
  const { max } = getTypedReactions(actor, member);
  const base = Math.max(0, Math.min(max.base, previous.base + Math.max(0, delta)));
  const { evadeOnly, dodgeOnly, parryOnly, painOnly } = previous;
  const typed = {base, evadeOnly, dodgeOnly, parryOnly, painOnly};
  const total = previous.total - previous.base + base;
  const seq = 1 + Math.max(...[actor, member].map(doc => Number(doc.flags?.[ns]?.typedReactions?.seq) || 0));
  const patch = {
    ["flags." + ns + ".typedReactions"]: { ...typed, total, seq, combatId: combat.id, round: combat.round, turn: combat.turn }
  };
  if (member.isOwner && member.flags?.[ns]?.turnBudget) {
    Object.assign(patch, {
      ["flags." + ns + ".turnBudget.typed"]: typed,
      ["flags." + ns + ".turnBudget.react"]: total,
      ["flags." + ns + ".turnBudget.reactMax"]: max.total
    });
  }
  await (member.isOwner ? member : actor).update(patch);
}

export function checkTactic(actor, rule, choice, targets, combat) {
  if (choice === "clear") return true;
  if (combat?.started && ["hound","howl"].includes(rule.id) && ledger(actor)[rule.id] === combat.id) {
    return warn("Только один раз за бой.");
  }
  if (!["dual","hound","chrome"].includes(rule.id)) return true;
  for (const dog of targets) {
    if (!isMastiff(actor,dog)) return warn("Отметьте мастифа. Для пса с личным именем укажите его роль в списке миньонов.");
    if (rule.id === "chrome") continue;
    if (ledger(dog).locked && choice !== "repair") return warn("Перегретый мост. Требуется ремонт Tech-Use −10.");
    if (tactics(dog).hound) return warn("Уже действует Синхронный Срыв.");
    if (choice === "repair" && !ledger(dog).locked) return warn("Мост исправен.");
  }
  return true;
}

export function overheats(previous, choice, combat) {
  return !!combat?.started && previous?.combat === combat.id && previous.choice !== choice &&
      combat.round >= previous.round && combat.round - previous.round < 2;
}

export async function changeTactic(actor, target, rule, action, next, update, targets, combat) {
  if (action.wound) {
    const raw = await rollCard(actor, action.wound, rule.label + " · непоглощаемый R в руку");
    next.lost = await selfDamage(actor, raw, rule.label);
    next.cast = next.healed = false;
  }
  if (rule.id === "relay") {
    next.shared = Math.max(...targets.flatMap(a => [bonus(a,"ag"), bonus(a,"per")]));
  }
  if (rule.id === "howl" && next.choice === "nurgle") {
    const { addAblativeLayer } = await import("../automation/combat/ablative/layers.mjs");
    const value = await rollCard(target, "1d10", "Первобытный Вой · аблативные Раны");
    const {layer} = await addAblativeLayer(target, {label:"Первобытный Вой · Нургл",source:actor.uuid,value});
    next.layer = layer?.id || null;
  }
  if (rule.id !== "dual") return;
  if (!next) {
    update[root + "locked"] = false;
    return;
  }
  const old = ledger(target).switch;
  const stat = actor.system.characteristics?.[next.choice === "machine" ? "int" : "per"];
  next.loyalty = Number(stat?.total ?? stat?.base) || 0;
  if (overheats(old, next.choice, combat)) {
    if (next.choice === "machine") {
      const raw = await rollCard(target, "1d5", "Перегрев моста · непоглощаемый E в голову");
      await selfDamage(target, raw, "Перегрев моста", "energy", "Голова");
    } else update["system.fatigue.value"] = (Number(target.system.fatigue?.value) || 0) + 1;
  }
  if (tactics(target).dual?.choice !== next.choice) {
    update[root + "switch"] = {...stamp(combat), choice: next.choice};
  }
}

export async function removeTacticLayer(actor, record) {
  if (!record?.layer) return;
  const { getAblativeLayers, removeAblativeLayer } = await import("../automation/combat/ablative/layers.mjs");
  if (getAblativeLayers(actor).some(l => l.id === record.layer && l.source === record.source)) {
    await removeAblativeLayer(actor, record.layer);
  }
}

export async function finishTactic(actor, id, record, update) {
  if (id !== "hound" || record?.choice !== "overload" || !tactics(actor).hound) return;
  update[root + "locked"] = true;
  await adjustReactions(actor, globalThis.game?.combat, -1, update);
  const raw = await rollCard(actor, "1d10", "Синхронный Срыв · непоглощаемый E в голову, нужен ремонт");
  await selfDamage(actor, raw, "Синхронный Срыв", "energy", "Голова");
}

export async function recoverNurgle(actor, record) {
  const {value, max} = actor.system.wounds;
  const heal = Math.max(0, Math.min(record.lost || 0, Number(actor.system.psyker?.rating) || 0, max - value));
  await actor.update({
    "flags.warhammer-dbc.loyalTactics.sacrifice.healed": true,
    "system.wounds.value": value + heal
  });
  const tb = bonus(actor, "t");
  await rollCard(actor, "1d10+" + tb, "Самопожертвование · Нургл · C (Tx), Pen 0, Blast (" + tb + "), Toxic (1)");
}
