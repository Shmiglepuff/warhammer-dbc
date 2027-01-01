import { getLinkedMinions, docMatchesUuid, setMinionRole } from "../automation/apps/minions/links.mjs";
import { evaluateExoditeBeastMinions, isBeastMinion } from "../automation/apps/minions/rules.mjs";
import { safeFromUuidSync } from "../helpers/utils.mjs";
import { ns, hasMaster, ownsBeast, mastersPresent } from "./beast-context.mjs";
import { isBeastMaster, isBeastMask, protectedBySlaanesh } from "./beast-rules.mjs";
import { wornMask, askMaskReroll, stampPhysicalRoll } from "./beast-mask.mjs";
import { clearLostSight, scope } from "./beast-pack.mjs";
import { choose, check, field, option, select, warn } from "./xenos-dialog.mjs";
export { beastAttack, recordPackAttack } from "./beast-pack.mjs";

const flags = owner => owner.flags?.[ns] || {};
const records = (owner,key) => Array.isArray(flags(owner)[key]) ? flags(owner)[key] : [];
const unusual = actor => Array.from(actor?.items ?? []).some(i => i.type === "talent" && !i.system?.disabled
  && /^(?:Unusual Animals|Необычные Звери)(?:\s*\/|$)/i.test(i.name));
const linked = actor => getLinkedMinions(actor).map(l => {
  const d = safeFromUuidSync(l.uuid) || globalThis.game?.actors?.get?.(l.uuid);
  return d?.actor || d;
}).filter(Boolean);

export function beastTools(actor,item,{edit = false} = {}) {
  const summary = [], actions = [];
  if (!isBeastMaster(item) && !isBeastMask(item)) return {summary,actions};
  const add = (code,label,hint) => edit && actions.push({key:"beast:"+code,label,hint});
  if (isBeastMaster(item)) {
    const state = evaluateExoditeBeastMinions(actor,null,linked(actor));
    summary.push({tag:"Звери", text:state.activeBeasts+" / "+state.maxBeastSlots+" · обучение до "+state.maxTrainableBeasts});
    add("fanatic",flags(actor).beastFanaticOff ? "Вернуть Fanatic" : "Отключить Fanatic","Свободное действие · только звери Укротителя");
    add("control","Контроль разума","Отметить или освободить выбранного зверя, когда психосила взяла его под контроль или прекратилась");
    add("train","Обучение команде","Начать или завершить обучение выбранного зверя");
    add("spare","Не добивать","Отдать или отменить приказ выбранному зверю");
    add("subdue","Воля сломлена","Изменить роль подходящего привязанного миньона после подтверждения результата пытки");
  }
  if (wornMask(actor)) add("mask","Переброс за Реакцию","Свой зверь в радиусе P метров · физический тест за этот ход · 1d10 X в голову");
  return {summary,actions};
}

const busy = new Set();
export async function runBeastAction(sheet,item,key) {
  const actor = sheet.actor;
  const valid = () => actor.isOwner && sheet.isEditable && actor.items.get(item.id) === item
    && beastTools(actor,item,{edit:true}).actions.some(a => a.key === key);
  if (busy.has(actor) || !valid()) return false;
  busy.add(actor);
  try {
    if (key === "beast:fanatic") {
      await actor.setFlag(ns,"beastFanaticOff",!flags(actor).beastFanaticOff);
      return true;
    }
    const selected = Array.from(game.user.targets || []);
    const token = selected[0], beast = token?.actor;
    if (selected.length !== 1 || !beast || beast === actor) return warn("Отметьте одного своего миньона на сцене.");
    const link = getLinkedMinions(actor).find(l => docMatchesUuid(beast,l.uuid));
    if (!link) return warn("Цель не привязана к этому персонажу.");
    if (key === "beast:subdue") {
      if (protectedBySlaanesh(beast)) return warn("Метка Слаанеш защищает цель.");
      const other = unusual(actor);
      const human = beast.system?.race === "human";
      if (!other && beast.type !== "horde" && !human) return warn("Для этого миньона требуется талант «Необычные Звери».");
      const pick = await choose("Слом воли · "+beast.name,"Считать зверем",
        (beast.type === "horde" ? "" : select("tier","Уровень",option("lowest","Низший")+option("middle","Средний")+option("highest","Высший")))
        + check("done","Воля сломлена по итогам встречных тестов и необходимых процедур"));
      if (!pick?.done || !valid() || !game.user.targets.has(token) || protectedBySlaanesh(beast)) return false;
      if (pick.tier === "highest" && !unusual(actor)) return warn("Для высшего миньона нужен талант «Необычные Звери».");
      return (await setMinionRole(actor,link.uuid,"beast")).ok;
    }
    if (!isBeastMinion(link,beast)) return warn("Выбранный миньон не считается зверем.");
    if (key === "beast:mask") return await askMaskReroll(actor,beast,token);
    const training = key === "beast:train";
    const fieldKey = training ? "beastTraining" : key === "beast:control" ? "beastControlled" : "beastSpare";
    const read = () => records(actor,fieldKey).filter(r => (training || r.scope === scope())
      && getLinkedMinions(actor).some(l => l.uuid === r.link));
    const on = read().some(r => r.uuid === beast.uuid);
    let command = "";
    if (training && !on) {
      const pick = await choose("Обучение · "+beast.name,"Начать",field("command","Команда",'<input type="text" name="command" maxlength="80" required>'));
      command = pick?.command?.trim()?.slice(0,80);
      if (!command || !valid() || !game.user.targets.has(token) || !ownsBeast(actor,beast)) return false;
      const limit = evaluateExoditeBeastMinions(actor).maxTrainableBeasts;
      if (read().length >= limit) return warn("Достигнут предел обучения зверей ("+limit+").");
    }
    const next = read().filter(r => r.uuid !== beast.uuid);
    if (!on) next.push({uuid:beast.uuid,link:link.uuid,scope:scope(),command});
    await actor.setFlag(ns,fieldKey,next);
    const label = training ? (on ? "Обучение завершено" : "Обучение начато") : key === "beast:control"
      ? (on ? "Контроль разума снят" : "Под контролем разума · бездействует") : (on ? "Приказ отменён" : "Приказ не добивать");
    globalThis.ui?.notifications?.info?.(beast.name+" · "+label);
    return true;
  } finally { busy.delete(actor); }
}

export async function beastTurn(combat) {
  const beast = combat?.combatant?.actor;
  if (!beast?.isOwner || !beast.system?.conditions?.stunned || !mastersPresent(beast).length) return;
  await beast.update({"system.conditions.stunned":false,"system.conditions.stunnedRounds":0});
}

const active = () => {
  const g = globalThis.game;
  if (!g?.user) return false;
  if (g.users?.activeGM) return g.users.activeGM === g.user;
  if (g.user.isGM) return true;
  const online = Array.from(g.users ?? []).filter(u => u?.active).map(u => String(u.id || "")).filter(Boolean).sort();
  return !online.length || online[0] === g.user.id;
};
export function registerBeastMaster() {
  Hooks.on("preCreateChatMessage",stampPhysicalRoll);
  Hooks.on("updateCombat",(combat,changes) => {
    if (active() && combat.started && ("turn" in changes || "round" in changes)) return beastTurn(combat);
  });
  Hooks.on("deleteCombat",async combat => {
    if (!active()) return;
    for (const actor of new Set(Array.from(combat.combatants ?? [], c => c.actor))) {
      if (!actor?.isOwner || !hasMaster(actor)) continue;
      const update = {};
      for (const key of ["beastControlled","beastSpare"]) {
        const old = records(actor,key);
        if (old.some(r => r.scope === combat.id)) update["flags."+ns+"."+key] = old.filter(r => r.scope !== combat.id);
      }
      if (flags(actor).beastFanaticOff) update["flags."+ns+".beastFanaticOff"] = false;
      if (Object.keys(update).length) await actor.update(update);
    }
    await clearLostSight();
  });
  Hooks.on("updateToken",(doc,changes) => {
    if (["x","y","hidden","rotation","sight"].some(k => k in changes)) return clearLostSight();
  });
  Hooks.on("updateActor",(_actor,changes) => {
    if (changes.system?.conditions?.blinded || changes.system?.conditions?.dead) return clearLostSight();
  });
  for (const event of ["createWall","updateWall","deleteToken"]) Hooks.on(event,clearLostSight);
}
