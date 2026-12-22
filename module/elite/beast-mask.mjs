import { isActiveGearOrTool } from "../combat/armor-mods.mjs";
import { applyChatMode, safeFromUuidSync } from "../helpers/utils.mjs";
import { esc } from "../helpers/html.mjs";
import { isDocDefeated } from "../automation/apps/minions/rules.mjs";
import { getTypedReactions, guardAndConsumeReactionOnClick } from "../automation/combat/reactions/state-sync.mjs";
import { isBeastMask, isPhysicalTest } from "./beast-rules.mjs";
import { ns, sameActor, ownsBeast } from "./beast-context.mjs";
import { actorToken, distance } from "./beast-pack.mjs";
import { choose, select, option } from "./xenos-dialog.mjs";

export const wornMask = actor => Array.from(actor?.items || []).find(i => isBeastMask(i) && isActiveGearOrTool(i));
const pending = new Set();

export function physicalRoll(message) {
  const f = message?.flags?.[ns];
  const test = f?.attack || f?.testMeta;
  return !!test && isPhysicalTest(test.charKey) && Number.isFinite(test.threshold)
    && !f.fateRerolled && !f.eliteReversed && !test.opts?.fateRerolled && !test.opts?.eliteReversed;
}

export function stampPhysicalRoll(doc) {
  const c = globalThis.game?.combat;
  if (c?.started && physicalRoll(doc)) doc.updateSource({
    ["flags."+ns+".beastTest"]: { combat:c.id, round:c.round, turn:c.turn }
  });
}

export function rerollable(beast, message, combat = globalThis.game?.combat) {
  const f = message?.flags?.[ns];
  const stamp = f?.beastTest;
  if (!combat?.started || !stamp || stamp.combat !== combat.id || stamp.round !== combat.round || stamp.turn !== combat.turn
    || !message.isContentVisible || !message.isOwner || !physicalRoll(message) || message.speaker?.actor !== beast.id
    || !message.rolls?.some(r => /^(?:1)?d100$/i.test(r.formula))) return false;
  if (beast.isToken && message.speaker?.token !== beast.token?.id) return false;
  if (f.attack) {
    if ((f.attack.actorUuid && f.attack.actorUuid !== beast.uuid) || !beast.items.get(f.attack.itemId)) return false;
    if (message.whisper?.length || message.blind) return false;
  }
  return true;
}

export function maskEligibility(owner, beast, targetToken = actorToken(beast)) {
  const combat = globalThis.game?.combat;
  const cb = combat?.started && Array.from(combat.combatants ?? []).find(c => !c.defeated && sameActor(c.actor, owner));
  if (!owner?.isOwner || !wornMask(owner)) return {reason:"Нужна надетая Маска Повелителя Зверей."};
  if (!cb || isDocDefeated(owner) || owner.system.conditions?.stunned || owner.system.conditions?.helpless)
    return {reason:"Владелец маски должен участвовать в бою и иметь возможность действовать."};
  if (!beast?.isOwner || !ownsBeast(owner,beast) || isDocDefeated(beast))
    return {reason:"Выберите собственного действующего зверя с правами на его лист."};
  if (!sameActor(targetToken?.actor,beast)) return {reason:"Нужен токен зверя на текущей сцене."};
  const source = cb.token?.object || actorToken(owner);
  const meters = distance(source,targetToken);
  const max = Number(owner.system.characteristics?.per?.total || 0);
  if (meters == null || meters > max) return {reason:"Зверь должен быть в пределах P (" + max + " м)."};
  if (!(getTypedReactions(owner, cb).base > 0)) return {reason:"Нет свободной Реакции."};
  return {cb,meters,max};
}

// Переброс связан с конкретным исходным сообщением, а не с запасом бонусов
// на будущее. Повторно обрабатываем тот же тест только при отмене до оплаты.
export async function giveMaskReroll(owner, beast, original, token = actorToken(beast)) {
  if (!original || pending.has(owner.uuid) || pending.has(original.id)) return false;
  const current = () => game.messages.get(original.id) === original && rerollable(beast,original);
  const state = maskEligibility(owner,beast,token);
  if (state.reason || !current()) return false;
  pending.add(owner.uuid);
  pending.add(original.id);
  let marked = false, paid = false;
  try {
    const f = original.flags[ns];
    const atk = f.attack;
    const targets = atk ? (f.targets || []).map(id => safeFromUuidSync(id)?.object) : [];
    if (targets.some(t => !t)) return false;
    const { evaluateFateTest } = await import("../hooks/fate-menu.mjs");
    const { applyDamageToActor } = await import("../combat/damage/apply-character.mjs");
    const { _executeAttackRoll } = await import("../combat/attack.mjs");
    const roll = await new Roll("1d100").evaluate();
    const cost = await new Roll("1d10").evaluate();
    if (!current() || maskEligibility(owner,beast,token).reason) return false;
    await original.setFlag(ns,"fateRerolled",true);
    marked = true;
    const spent = await guardAndConsumeReactionOnClick(owner,"other",{combatant:state.cb,enforce:true});
    if (!spent.allowed) return false;
    paid = true;
    const result = await applyDamageToActor(beast,{
      rawDamage:cost.total,damageType:"explosive",hitLocation:"Голова",unsoakable:true,ignoreShield:true,
      ignoreDome:true,ignoreArmor:true,rearAttack:false,attackerName:owner.name,weaponName:"Маска Повелителя Зверей"
    });
    const data = applyChatMode({
      speaker: ChatMessage.getSpeaker({actor:beast}), rolls:[cost,roll],
      content:"<strong>Маска Повелителя Зверей</strong><p>" + esc(owner.name) + " тратит Реакцию. "
        + esc(beast.name) + " получает " + cost.total + " X в голову без поглощения.</p>",
      flags:{[ns]:{fateRerolled:true,beastReroll:{origin:original.id,cost:cost.total,owner:owner.uuid}}}
    });
    if (original.whisper?.length) {
      data.whisper = [...original.whisper];
      data.blind = original.blind;
    }
    if (!atk) {
      const t = evaluateFateTest(beast,f.testMeta,roll.total,f.testMeta.threshold);
      data.content += "<p>" + esc(f.testMeta.charKey.toUpperCase()) + " · d100 " + roll.total + " / " + f.testMeta.threshold
        + " · " + (t.success ? "Успехов " : "Провалов ") + t.deg + "</p>";
      data.flags[ns].testMeta = {...f.testMeta};
    }
    await ChatMessage.create(data);
    if (atk) await _executeAttackRoll(beast,beast.items.get(atk.itemId),atk.charKey,atk.threshold,atk.rofMode,atk.aimTarget,
      {...atk.opts,forcedRoll:roll.total,fateRerolled:true,skipAmmo:true,skipAP:true},targets);
    return {roll:roll.total,cost:cost.total,damage:result?.netDamage};
  } finally {
    pending.delete(owner.uuid);
    pending.delete(original.id);
    if (marked && !paid) await original.unsetFlag(ns,"fateRerolled");
  }
}

export async function askMaskReroll(owner, beast, token = actorToken(beast)) {
  const state = maskEligibility(owner,beast,token);
  if (state.reason) return ui.notifications.warn(state.reason);
  const messages = Array.from(game.messages).reverse().filter(m => rerollable(beast,m));
  if (!messages.length) return ui.notifications.warn("У зверя нет доступного физического теста за этот ход.");
  const list = messages.map(m => {
    const f = m.flags[ns];
    const t = f.attack || f.testMeta;
    return option(m.id, t.charKey.toUpperCase() + " · " + m.rolls[0].total + " / " + t.threshold
      + (f.attack ? " · " + beast.items.get(t.itemId)?.name : ""));
  }).join("");
  const input = await choose("Маска Повелителя Зверей","Потратить Реакцию",
    "<p>" + esc(beast.name) + " · " + state.meters.toFixed(1) + " / " + state.max + " м. За переброс зверь получит 1d10 X в голову без поглощения.</p>"
    + select("roll","Физический тест",list));
  if (!input) return false;
  const result = await giveMaskReroll(owner,beast,messages.find(m => m.id === input.roll),token);
  if (!result) ui.notifications.warn("Переброс уже недоступен.");
  return result;
}
