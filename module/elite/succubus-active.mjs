import { NS, esc } from "../helpers/html.mjs";
import { safeUuidSync } from "../helpers/actor-resolve.mjs";
import { testOpts, rollTest } from "../helpers/test.mjs";
import { talentTestMods } from "../constants/talent-mechanics.mjs";
import { xenoOwned } from "./xenos-passives.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { contestedResult } from "./contest-rules.mjs";
import { choose, check, valid, select, option, post, warn } from "./xenos-dialog.mjs";
import { wychTalentsAllowed } from "./wych.mjs";
import { getCombatantForActor, getTurnBudget, setTurnBudget } from "../combat/auto-combat/budget.mjs";
import { checkTypedReactionAvailable } from "../automation/combat/reactions/state-sync.mjs";
import { isReactionBlockedByCondition, calcDetailedReactions } from "../automation/combat/reactions/capacity.mjs";
import { squadsForMember } from "../combat/command/store.mjs";
import { resolveCmdActor, memberMatchesActor } from "../combat/command/schema.mjs";
import { maxCommandersFor } from "../constants/command.mjs";
import { hasChaosRule } from "./chaos-rules.mjs";
import { succubusKey, dataOf, ruleOf, now, sameRound, meleeWeapon, pairedWeapons, basesTouch,
  currentShow, showOffSuppresses, recentMelee, brideBonus, followUpStrike, stancePayment } from "./succubus-rules.mjs";
import { declareCounter, offerCounter } from "./succubus-counter.mjs";

const pending = new WeakSet();
const tokenDoc = token => token?.document ?? token;
const tokenByActor = actor => getCombatantForActor(actor)?.token || actor?.token || actor?.getActiveTokens?.()[0]?.document;
const targets = () => [...(globalThis.game?.user?.targets ?? [])];
const weapons = actor => [...actor.items].filter(meleeWeapon);
const bonus = (actor, key) => Math.max(0,Number(actor.system?.characteristics?.[key]?.bonus) || 0);
const onTurn = (actor, combat = now()) => combat && combat === now() && combat.combatant?.actor?.uuid === actor.uuid;
const stamp = combat => ({ combat:combat.id, round:combat.round });
const active = (actor, key) => !!ruleOf(actor,key) && (key === "stance" || wychTalentsAllowed(actor));
const dead = doc => !!doc && (doc.actor?.statuses?.has("dead") || doc.combatant?.defeated || now()?.combatants?.find(c=>c.tokenId===doc.id)?.defeated);
const stance = actor => dataOf(ruleOf(actor,"stance"), "succubusStance") === true;
const turnState = (actor, key) => sameRound(dataOf(actor,key)) ? dataOf(actor,key) : null;

function contact(actor, target) {
  const move = turnState(actor,"succubusMove");
  const source = tokenByActor(actor), doc = tokenDoc(target);
  return !!(move && source?.uuid === move.token && doc?.actor && move.entered.includes(doc.uuid)
    && now()?.turn === move.turn && stance(actor) && basesTouch(source,doc) && !dead(doc));
}

const positions = new WeakMap();
export function rememberSuccubusPosition(doc, diff) {
  if (!("x" in diff || "y" in diff || "elevation" in diff) || !now() || !stance(doc.actor)) return;
  positions.set(doc, [...doc.parent.tokens].filter(t => basesTouch(doc,t)).map(t => t.uuid));
}

export async function trackSuccubusMovement(doc,diff,options,userId) {
  if (!("x" in diff || "y" in diff || "elevation" in diff)) return;
  const previous = positions.get(doc);
  positions.delete(doc);
  const combat = now(), actor = doc.actor;
  if (!combat || !actor || !previous || userId !== game.user.id || !actor.isOwner || !stance(actor)) return;
  const entered = [...doc.parent.tokens].filter(t => t.actor && t.actor.uuid !== actor.uuid && !previous.includes(t.uuid)
    && basesTouch(doc,t) && !dead(t)).map(t => t.uuid);
  await actor.setFlag(NS,"succubusMove",{...stamp(combat),turn:combat.turn,token:doc.uuid,entered});
  if (entered.length && pairedWeapons(actor).length)
    ui.notifications.info(actor.name + " · Шторм Клинков. Отметьте новую цель в контакте и используйте удар в стойке.");
}

export async function expireSuccubusTurn(combat, changes) {
  if (!combat.started || !("round" in changes || "turn" in changes) || game.users.activeGM?.id !== game.user.id) return;
  const actor = combat.combatant?.actor;
  const show = dataOf(actor,"succubusShow");
  if (show?.combat === combat.id && show.round < combat.round) await actor.unsetFlag(NS,"succubusShow");
}
const combatFlags = ["succubusShow","succubusMelee","succubusMove","succubusCounters","succubusStrike"];
export async function endSuccubusBattle(combat) {
  if (game.users.activeGM?.id !== game.user.id) return;
  const deletion = globalThis.foundry?.data?.operators?.ForcedDeletion;
  for (const actor of new Set([...game.actors, ...[...combat.combatants].map(c => c.actor)])) {
    if (!actor) continue;
    const update = {};
    for (const key of combatFlags) {
      if (dataOf(actor,key)?.combat !== combat.id) continue;
      if (deletion) update["flags."+NS+"."+key] = deletion.create();
      else update["flags."+NS+".-="+key] = null;
    }
    if (Object.keys(update).length) await actor.update(update);
  }
}
let registered = false;
export function registerSuccubusActiveHooks() {
  if (registered) return;
  registered = true;
  Hooks.on("preUpdateToken",rememberSuccubusPosition);
  Hooks.on("updateToken",trackSuccubusMovement);
  Hooks.on("updateCombat",expireSuccubusTurn);
  Hooks.on("deleteCombat",endSuccubusBattle);
}

export function cultAttackBonus(actor, target, joint) {
  if (!ruleOf(actor,"wych") || showOffSuppresses(actor) || hasChaosRule(actor,"moritat")) return null;
  const sources = [];
  for (const squad of squadsForMember(actor).slice(0,Math.max(1,maxCommandersFor(actor)))) {
    const commander = resolveCmdActor({uuid:squad.commanderUuid,id:squad.commanderId});
    if (!commander || !active(commander,"leader") || commander.uuid === actor.uuid) continue;
    const member = squad.members.find(m => memberMatchesActor(m,actor));
    const coordinator = squad.role === "coordinator" || (squad.role === "commander" && member.refusesAuthority);
    const presence = !coordinator && !squad.commandLost && !member.moraleBroken
      && (squad.presenceActive || squad.warChantActive || !!squad.activeCommand);
    sources.push({commander, presence});
  }
  return brideBonus(sources,target,joint);
}

export async function prepareSuccubusAttack(actor,item,profile,ctx) {
  if (ctx.opts.forcedRoll != null || ctx.opts.skipAmmo) return;
  const selected = ctx.attackTargets || [];
  const target = selected.length === 1 ? selected[0]?.actor : null;
  const bonus = cultAttackBonus(actor,target,ctx.aimTarget?.value === "joint");
  if (bonus?.total && ctx.opts.succubusStrike !== "extra") {
    ctx.threshold += bonus.total;
    const note = [bonus.aimed && "Сочленения +" + bonus.aimed, bonus.display && "Рисовка +" + bonus.display].filter(Boolean).join(" · ");
    ctx.opts = {...ctx.opts,attackNote:[ctx.opts.attackNote, "Предводительница Невест Смерти · " + note].filter(Boolean).join("<br>")};
  }
  if (target && profile.isMelee && active(target,"counter")) return offerCounter(actor,item,profile,ctx,target);
}

export async function noteSuccubusAttack(actor,item,profile,ctx,result) {
  const combat = now();
  if (!combat || !profile.isMelee || ctx.opts.forcedRoll != null || ctx.opts.skipAmmo || !actor.isOwner) return;
  const selected = ctx.attackTargets || [];
  if (ruleOf(actor,"leader")) {
    const ids = selected.map(t=>t.actor?.uuid).filter(Boolean);
    if (ids.length) await actor.setFlag(NS,"succubusMelee",recentMelee(actor,combat,ids));
  }
  const mode = ctx.opts.succubusStrike;
  if (!mode || !stance(actor) || !result.hit || selected.length !== 1) return;
  const target = tokenDoc(selected[0]);
  const old = turnState(actor,"succubusStrike");
  if (!old?.tested && !old?.hits?.includes(target.uuid))
    await actor.setFlag(NS,"succubusStrike",{...stamp(combat),tested:false,hits:[...(old?.hits||[]),target.uuid]});
  if (!followUpStrike(mode,result) || dead(target)) return;
  // Дополнительный удар сохраняет базу и порог. Повторно за него не платят.
  const { _executeAttackRoll } = await import("../combat/attack.mjs");
  const opts = {...ctx.opts,succubusStrike:"extra",attackNote:"Стойка Суккуба · дополнительная атака за 6+ успехов",
    techniqueOpts:{baseKey:"charge",forceMelee:true}};
  await _executeAttackRoll(actor,item,"ws",ctx.threshold,ctx.rofMode,ctx.aimTarget,opts,selected);
}


function hasAccess(ctx) {
  return valid(ctx) && ctx.combat === now() && ctx.combat?.round === ctx.round && ctx.combat?.turn === ctx.turn
    && getCombatantForActor(ctx.actor) === ctx.cb && (ctx.key === "stance" || wychTalentsAllowed(ctx.actor));
}
function chooseWeapon(list) {
  return select("weapon", "Оружие",list.map(w=>option(w.id,w.name)).join(""));
}

// Считаем базу тем же способом, что и у обычной атаки. Для каждой цели
// «Рисовки» заново учитываются её размеры, стойка и состояния.
async function attackData(actor, weapon, token, mode) {
  const { buildAttackDialogModel } = await import("../sheets/character/attack-calc.mjs");
  const model = buildAttackDialogModel({
    actor, _getFatiguePenalty:k => evaluateFatiguePenalty(actor,k).penalty
  },weapon,{forceMelee:true},[token]);
  const base = model.rofModes.find(r=>r.value === mode);
  if (!base) return;
  const fixed = [...model.commonMods, ...model.specificMods].reduce((n,m)=>n + (m.autoCheck ? Number(m.value)||0 : 0),0);
  const talents = model.tCtx.hit.reduce((n,m)=>n + (m.auto && (!m.rof || m.rof.includes(mode)) ? Number(m.mod)||0 : 0),0);
  return {threshold:model.charVal + base.bonus + fixed + talents + (model.cmdAtk.bonus||0),
    opts:{skipAP:true, helpless:model.tgtHelpless, techniqueOpts:{baseKey:mode,forceMelee:true},
      gripKey:model.gripKey,profileIdx:model.profIdx}};
}

async function charge(ctx) {
  const { actor, cb } = ctx;
  const [target,...more] = targets();
  const pair = pairedWeapons(actor);
  if (more.length || !contact(actor,target)) return warn("Переместитесь в базовый контакт с новой целью и отметьте только её.");
  if (!pair.length) return warn("Для стойки требуется экипированная пара оружия одного типа.");
  const answer = await choose("Шторм Клинков","Атаковать",chooseWeapon(pair)
    + "<p>Натиск по " + esc(target.name) + ". Цена · 1 ОД и 1 Реакция. При 6+ успехах последует один дополнительный удар.</p>");
  if (!answer || !hasAccess(ctx) || !contact(actor,target) || targets().length !== 1 || targets()[0] !== target) return;
  const weapon = pairedWeapons(actor).find(w=>w.id === answer.weapon);
  if (!weapon) return warn("Пара оружия изменилась.");
  const data = await attackData(actor,weapon,target,"charge");
  if (!data) return warn("Сейчас Натиск недоступен.");
  const before = getTurnBudget(cb);
  const cost = stancePayment(before);
  const react = checkTypedReactionAvailable(actor,"other",cb);
  if (!cost || !react.ok) return warn(react.reason || "Недостаточно ОД или обычных Реакций.");
  const { _executeAttackRoll } = await import("../combat/attack.mjs");
  if (!hasAccess(ctx) || !contact(actor,target)) return;
  const move = turnState(actor,"succubusMove");
  const opts = {...data.opts,succubusStrike:"charge",attackNote:"Стойка Суккуба · Натиск, −1 ОД и −1 Реакция"};
  // Оплата производится только после прохождения запретов самого движка.
  return _executeAttackRoll(actor,weapon,"ws",data.threshold,"charge",null,opts,[target],async()=>{
    const saved = getTurnBudget(cb), costNow = stancePayment(saved);
    if (!hasAccess(ctx) || !contact(actor,target) || !costNow || !pairedWeapons(actor).includes(weapon)
        || !checkTypedReactionAvailable(actor,"other",cb).ok) {
      warn("Условия Натиска изменились.");
      return false;
    }
    await setTurnBudget(cb,costNow);
    try { await actor.setFlag(NS,"succubusMove",{...move,entered:move.entered.filter(id=>id!==target.document.uuid)}); }
    catch (error) {
      await setTurnBudget(cb,{ap:saved.ap,typed:saved.typed});
      throw error;
    }
  });
}

async function refund(ctx) {
  const { actor, cb } = ctx;
  const state = turnState(actor,"succubusStrike");
  if (!state?.hits?.length || state.tested) return;
  const victims = state.hits.map(safeUuidSync).filter(dead);
  if (!victims.length) return warn("Цель удара ещё не отмечена погибшей в бою.");
  const answer = await choose("Красивый удар","Проверить A−20",select("victim","Кого убил удар в стойке",
    victims.map(t=>option(t.uuid,t.name)).join("")) + "<p>Одна попытка в раунд. При успехе вернутся 1 ОД и 1 Реакция.</p>");
  if (!answer || !hasAccess(ctx) || !victims.some(t=>t.uuid===answer.victim && dead(t)) || turnState(actor,"succubusStrike")?.tested) return;
  const {threshold,result} = await characteristicTest(actor,"ag",-20);
  if (!hasAccess(ctx)) return;
  await actor.setFlag(NS,"succubusStrike",{...state,tested:true});
  if (result.success) {
    const payment = stancePayment(getTurnBudget(cb),true);
    payment.typed.base = Math.min(payment.typed.base,calcDetailedReactions(actor).base);
    await setTurnBudget(cb,payment);
  }
  return post(ctx,["A−20 · " + result.roll.total + " / " + threshold,
    result.success ? "Возвращены Реакция и ОД в пределах максимума." : "Провал. Попытка в этом раунде использована."],result.rolls);
}

async function characteristicTest(actor,charKey,mod) {
  const rows = talentTestMods(actor,{charKey}).filter(m=>m.auto);
  const threshold = Number(actor.system.characteristics[charKey].total) + evaluateFatiguePenalty(actor,charKey).penalty
    + mod + rows.reduce((n,m)=>n+(Number(m.mod)||0),0);
  const opts = {...testOpts(actor,charKey),mode:rows.some(m=>m.adv)?"adv":"normal"};
  const result = await rollTest(threshold,opts);
  const deg = Math.max(1,result.deg + rows.reduce((n,m)=>n+(Number(m.deg)||0),0)) * (rows.some(m=>m.degX2)?2:1);
  return {threshold, result, score:result.success ? deg : -result.deg, opts};
}

async function showTest(actor) {
  const {threshold,result,score,opts} = await characteristicTest(actor,"ws",0);
  return {threshold, rolls:result.rolls, score, char:"ws",
    supernatural:opts.unnatural>0,honoured:!!xenoOwned(actor,"honoured").length,roll:result.roll.total};
}
async function show(ctx) {
  const {actor,cb,combat} = ctx;
  const list = targets();
  const cap = bonus(actor,"fel");
  const allowed = () => onTurn(actor,combat) && ruleOf(actor,"show") && !isReactionBlockedByCondition(actor) && getTurnBudget(cb).ap > 0;
  if (!allowed()) return warn("Для Рисовки нужны свой ход, талант Show-Off и 1 ОД.");
  const eligible = t => t.actor?.uuid && t.actor.uuid !== actor.uuid && !dead(t.document) && basesTouch(cb.token,t.document);
  if (!list.length || list.length > cap || !list.every(eligible) || new Set(list.map(t=>t.actor.uuid)).size !== list.length)
    return warn("Отметьте от 1 до " + cap + " разных противников в базовом контакте.");
  const choices = weapons(actor);
  const answer = await choose("Рисовка","Бросить WS против WS","<p>Полудействие · 1 ОД. Общий бросок против " +
    list.map(t=>esc(t.name)).join(", ") + ".</p>" + (choices.length ? chooseWeapon(choices) +
      check("attack","Сразу провести базовые атаки по целям, проигравшим на 5+ успехов",true) : ""));
  if (!answer || !hasAccess(ctx) || !allowed() || !list.every(t=>eligible(t) && game.user.targets.has(t))) return;
  const caster = await showTest(actor);
  const rolls = [...caster.rolls], attacks = [], failed = [];
  const lines = ["Рисовка · WS " + caster.roll + " / " + caster.threshold + " · результат " + caster.score];
  for (const token of list) {
    const test = await showTest(token.actor);
    rolls.push(...test.rolls);
    const out = contestedResult(caster,test);
    const won = out.winner === "left";
    if (won) {
      failed.push(token.actor.uuid);
      if (out.degrees >= 5) attacks.push(token);
    }
    const text = won ? "поражение цели, разница " + out.degrees : out.winner === "tie" ? "ничья" : "цель устояла";
    lines.push(token.name + " · WS " + test.roll + " / " + test.threshold + " · " + text);
  }
  if (!hasAccess(ctx) || !allowed()) return;
  await setTurnBudget(cb,{ap:getTurnBudget(cb).ap-1});
  if (failed.length) {
    const previous = currentShow(actor)?.failed || [];
    await actor.setFlag(NS,"succubusShow",{...stamp(combat),source:cb.id,failed:[...new Set([...previous,...failed])]});
    lines.push("Проигравшие лишены преимуществ Командования до начала следующего хода " + actor.name
      + ". Подчинённым Ведьмам +" + bonus(actor,"inf") + " к атакам против них.");
  }
  await post(ctx,lines,rolls);
  if (answer.attack && attacks.length) {
    const { _executeAttackRoll } = await import("../combat/attack.mjs");
    for (const target of attacks) {
      const weapon = weapons(actor).find(w=>w.id === answer.weapon);
      if (!weapon || !hasAccess(ctx) || !eligible(target)) continue;
      const data = await attackData(actor,weapon,target,"melee");
      if (data) await _executeAttackRoll(actor,weapon,"ws",data.threshold,"melee",null,
        {...data.opts,attackNote:"Рисовка · базовая атака за 5+ успехов без траты ОД"},[target]);
    }
  }
}

export function succubusTools(actor,item,{edit}={}) {
  const key = succubusKey(item);
  if (!["stance","leader","counter"].includes(key)) return;
  const actions = [], summary = [];
  const button = (action,label) => {
    if (edit && item.id) actions.push({key:"succubus:"+action,label,hint:item.name + " · " + label});
  };
  if (key !== "stance" && !wychTalentsAllowed(actor)) return {actions,summary:[{tag:"Броня",text:"Доступно без брони либо в Ведьмином Костюме."}]};
  if (key === "stance") {
    const on = stance(actor);
    button("stance",on ? "Выйти из стойки" : "Стойка Суккуба");
    if (on) button("charge","Натиск при контакте");
    const state = turnState(actor,"succubusStrike");
    if (state?.hits.length && !state.tested) button("refund","Красивый удар");
    summary.push({tag:"Стойка",text:(on?"Активна":"Неактивна") + " · парное оружие одного типа, 1 ОД и Реакция. При 6+ успехах ещё один удар."});
  }
  if (key === "leader") {
    if (ruleOf(actor,"show")) button("show","Рисовка · 1 ОД");
    const failed = currentShow(actor)?.failed?.length || 0;
    summary.push({tag:"Командование",text:"Сочленения под Присутствием +20, по целям прошлой рукопашной ещё +20." +
      (failed ? " Рисовка · " + failed + " целей, +" + bonus(actor,"inf") + " до начала следующего хода." : "")});
  }
  if (key === "counter") {
    button("counter","Объявить Контратаку");
    summary.push({tag:"До попадания",text:"Вместо Парирования · первая Контратака за раунд бесплатна, следующие по другим атакующим за Реакцию."});
  }
  return {actions,summary};
}

export async function runSuccubusAction(sheet,item,key) {
  const actor = sheet.actor, combat = now();
  const ctx = {sheet,item,actor,combat,cb:getCombatantForActor(actor),round:combat?.round,turn:combat?.turn,key:succubusKey(item)};
  if (!valid(ctx) || pending.has(actor) || !succubusTools(actor,item,{edit:true})?.actions.some(a=>a.key===key)) return;
  pending.add(actor);
  try {
    if (key === "succubus:stance") {
      if (stance(actor)) {
        await item.unsetFlag(NS,"succubusStance");
        if (dataOf(actor,"succubusMove")) await actor.unsetFlag(NS,"succubusMove");
      } else await item.setFlag(NS,"succubusStance",true);
      return;
    }
    if (!combat || !ctx.cb || (!ctx.cb.isOwner && !globalThis.game?.user?.isGM)) return warn("Нужен начатый бой с этим персонажем.");
    if (key === "succubus:charge") return await charge(ctx);
    if (key === "succubus:refund") return await refund(ctx);
    if (key === "succubus:show") return await show(ctx);
    if (key === "succubus:counter") return await declareCounter(ctx);
  } finally { pending.delete(actor); }
}
