import { NS, esc } from "../helpers/html.mjs";
import { choose, select, option, valid, warn } from "./xenos-dialog.mjs";
import { sameRound, now, dataOf, ruleOf, meleeWeapon, counterCost } from "./succubus-rules.mjs";
import { wychTalentsAllowed } from "./wych.mjs";
import { getCombatantForActor, getTurnBudget, setTurnBudget } from "../combat/auto-combat/budget.mjs";
import { getCommandModifiers } from "../combat/command/store.mjs";
import { buildAttackProfile } from "../combat/attack/profile.mjs";
import { computeAccurateDefenseScores } from "../automation/combat/reactions/defense-score.mjs";
import { checkTypedReactionAvailable } from "../automation/combat/reactions/state-sync.mjs";
import { isReactionBlockedByCondition } from "../automation/combat/reactions/capacity.mjs";

const pending = new WeakSet();
const equipped = actor => [...actor.items].filter(meleeWeapon);
const slot = (key,label,list) => select(key,label,list.map(w=>option(w.id,w.name)).join(""));
const counterInfo = actor => sameRound(dataOf(actor,"succubusCounters")) ? dataOf(actor,"succubusCounters") : null;

function parryAllowed(actor,enemy,profile,opts) {
  if (!profile.isMelee || opts.succubusCounter || opts.noCounter || opts.techniqueOpts?.noCounter
      || isReactionBlockedByCondition(actor) || !checkTypedReactionAvailable(actor,"parry").ok) return false;
  const guard = getCommandModifiers(actor,{kind:"evade",skillKey:"parry"});
  return computeAccurateDefenseScores(actor,{
    canDodge:false, canParry:true, parryMod:opts.techniqueOpts?.targetParryMod || 0,
    attackerFlexible:!!profile.wp?.flexible, attackerSize:enemy.system?.sizeTotal ?? enemy.system?.size ?? 0,
    parrySizeBonus:guard?.parrySizeBonus || 0
  }).canParry;
}

async function counter(actor,enemyToken,incoming,opts,manual) {
  const combat = now(), cb = getCombatantForActor(actor);
  const enemy = enemyToken?.actor;
  if (!combat || !cb || !enemy || !actor.isOwner || pending.has(actor) || actor.uuid === enemy.uuid) return false;
  const round = combat.round, turn = combat.turn;
  const validNow = () => now() === combat && round === combat.round && turn === combat.turn
    && enemyToken.actor === enemy && !enemyToken.document?.combatant?.defeated && !!ruleOf(actor,"counter")
    && wychTalentsAllowed(actor) && actor.isOwner && !cb.defeated;
  if (!validNow()) return false;
  pending.add(actor);
  try {
    const { isCounterAttackAvailable, performCounterAttack } = await import("../automation/combat/chat-actions/counter-attack.mjs");
    const costNow = () => counterCost(actor,enemy,isCounterAttackAvailable(actor));
    const cost = costNow();
    const available = () => cost !== null && (!cost || checkTypedReactionAvailable(actor,"other",cb).ok);
    if (!available()) {
      if (manual) warn("По этому персонажу Контратака уже проведена или нет свободной Реакции.");
      return false;
    }
    const weapons = equipped(actor);
    if (!weapons.length) {
      if (manual) warn("Экипируйте рукопашное оружие для Контратаки.");
      return false;
    }
    const possible = incoming.filter(i=>parryAllowed(actor,enemy,i.profile,opts));
    if (!possible.length) {
      if (manual) warn("Парирование этой атаки недоступно.");
      return false;
    }
    const answer = await choose("Прерогатива Удара · " + actor.name,"Контратаковать",
      "<p>" + esc(enemy.name) + " атакует. Заменить парирование Контратакой? Цена · " +
      (cost ? "1 Реакция" : "бесплатно, первая в раунде") + ".</p>" + slot("incoming","Атака противника",possible.map(p=>p.item))
      + slot("reply","Ответить оружием",weapons));
    if (!answer || !validNow() || cost !== costNow() || !available()) return false;
    const source = possible.find(p=>p.item.id===answer.incoming);
    const weapon = equipped(actor).find(w=>w.id===answer.reply);
    if (!source || !weapon || !parryAllowed(actor,enemy,source.profile,opts)
        || (manual && (!game.user.targets.has(enemyToken) || !equipped(enemy).includes(source.item)))) return false;
    const before = getTurnBudget(cb);
    const res = await performCounterAttack(actor,{
      weapon, counterTarget:enemyToken, combatant:cb, enforceLimit:cost===0, consumeReaction:cost===1
    });
    if (!res?.ok) {
      if (res?.reaction?.allowed) await setTurnBudget(cb,{typed:before.typed});
      return false;
    }
    const old = counterInfo(actor);
    const declared = [...(old?.declared||[])];
    if (manual) declared.push({enemy:enemy.uuid, weapon:source.item.id, id:foundry.utils.randomID(), turn});
    await actor.setFlag(NS,"succubusCounters",{combat:combat.id,round,targets:[...(old?.targets||[]),enemy.uuid],declared});
    return true;
  } finally { pending.delete(actor); }
}

// Когда атакующий и защищающийся у разных игроков, владелец Суккуба
// объявляет Контратаку с листа до броска соперника. Следующая атака этим
// оружием в том же ходу использует декларацию только один раз.
export async function declareCounter(ctx) {
  const [enemy,...other] = [...game.user.targets];
  if (!enemy?.actor || other.length || !valid(ctx)) return warn("Отметьте одного атакующего до его броска.");
  const incoming = equipped(enemy.actor).map(item=>({item,profile:buildAttackProfile(enemy.actor,item,"melee",{})}));
  return counter(ctx.actor,enemy,incoming,{},true);
}

export async function offerCounter(enemy,item,profile,ctx,actor) {
  if (!now() || ctx.opts.succubusCounter || ctx.opts.noCounter || ctx.opts.techniqueOpts?.noCounter) return;
  const pre = counterInfo(actor)?.declared.find(d=>d.turn===now().turn && d.enemy===enemy.uuid && d.weapon===item.id
    && !game.messages?.some(m=>m.flags?.[NS]?.attack?.opts?.succubusDeclaration===d.id));
  const cb = getCombatantForActor(enemy);
  const tok = cb?.token?.object || enemy.token?.object || enemy.getActiveTokens?.()[0];
  if (!pre && !(await counter(actor,tok,[{item,profile}],ctx.opts,false))) return;
  ctx.opts = {...ctx.opts,
    ...(pre ? {succubusDeclaration:pre.id} : {}),
    techniqueOpts:{...ctx.opts.techniqueOpts,targetParryMod:-999},
    attackNote:[ctx.opts.attackNote,"Прерогатива Удара · Парирование заменено Контратакой."].filter(Boolean).join("<br>")
  };
  if (cb?.defeated || enemy.statuses?.has?.("dead")) return false;
}
