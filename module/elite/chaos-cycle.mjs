import { chaosState,chaosClock,chaosStamp,readStamp,stat,int } from "./chaos-passives.mjs";
import { PSY_FX_PROVIDERS } from "../constants/talent-mechanics.mjs";
import { getPeril } from "../constants/psyker-tables.mjs";
import { protectDisorder } from "./chaos-gaps.mjs";

const ns="warhammer-dbc";
const root="flags."+ns+".chaosElite.";

// Только обработчик реально нанесённого урона. Изменения попадают в тот же
// update, что и потеря Ран. Ручная правка счётчиков не запускает этот эффект.
export function chaosAfterDamage(actor,changes,options){
  if(!options?.whAblativeHandled)return;
  const hp=changes.system?.wounds?.value ?? changes["system.wounds.value"];
  const crit=changes.system?.wounds?.critical ?? changes["system.wounds.critical"];
  if(!(hp<actor.system.wounds?.value || crit>int(actor.system.wounds?.critical)))return;
  const s=chaosState(actor);
  if(!s.has("agony"))return;
  const list=Array.isArray(s.fields.pain)?s.fields.pain.filter(t=>readStamp(s.clock,t)):[];
  const pain=[...list,chaosStamp(s.clock,1,"end")].slice(-3);
  const fatigue=int(changes.system?.fatigue?.value ?? changes["system.fatigue.value"] ?? actor.system.fatigue?.value);
  if(changes.system){
    changes.flags??={};
    const flags=changes.flags[ns]??={};
    (flags.chaosElite??={}).pain=pain;
    if(fatigue)(changes.system.fatigue??={}).value=fatigue-1;
  }else{
    changes[root+"pain"]=pain;
    if(fatigue)changes["system.fatigue.value"]=fatigue-1;
  }
}

export function chaosPsyFx(actor,_power,fx){
  const s=chaosState(actor);
  const sys=_power?.system || {};
  if(s.has("conduit") && /^(biomancy|nurgle|биомантия|нургл)$/i.test(sys.discipline)){
    fx.ePR+=1;
    fx.notes.push("Паразитический Проводник · +1 эPR");
  }
  const attr=sys.testChar || "wp";
  if(s.active("ritualist") && ["wp","per"].includes(attr) && sys.discipline!=="divination"){
    const ch=actor.system.characteristics;
    fx.testMod+=int(ch.int?.total)-int(ch[attr]?.total);
    fx.notes.push("Высший Ритуалист · I вместо "+(attr==="wp"?"W":"P"));
  }
  if(s.active("heartFire")){
    fx.ePR+=int(s.read("heartFire"));
    fx.notes.push("Пламя Сердца · +"+s.read("heartFire")+" эPR");
  }
  if(s.active("overwhelm")){
    fx.chaosOverwhelm=true;
    fx.notes.push("Мощь Переполняет · итоговый эPR ×2, дополнительный Варп-Прорыв");
  }
  if(s.active("staff")){
    fx.testMod+=int(s.read("staff"));
    fx.notes.push("Чародейский Посох · +"+int(s.read("staff"))+" к тесту, физическое действие");
  }
  if(s.has("magus"))fx.notes.push("Высший Магус · собственные Феномены на вас не действуют, Варп-Прорывы действуют");
}

// Создание итоговой карточки означает, что манифестация состоялась. Открытие
// диалога, предпросмотр и отмена не расходуют усиление.
export async function finishChaosCast(actor,cast,message){
  const s=chaosState(actor);
  const patch={};
  for(const key of ["heartFire","staff","overwhelm"])if(s.active(key))patch[root+key]=null;
  const power=actor.items?.get?.(cast.itemId) ?? s.all.find(i=>i.id===cast.itemId);
  const timer="duration"+cast.itemId;
  if(!power || power.type!=="psychicPower" || !/^[a-zA-Z0-9]+$/.test(cast.itemId))return;
  if(s.active("overwhelm") && cast.deg>0 && power.system?.isSustained){
    patch[root+timer]=chaosStamp(s.clock,power.id,Math.max(1,stat(actor,"wp")));
  }else if(cast.deg>0 && s.read(timer))patch[root+timer]=null;
  if(!Object.keys(patch).length)return;
  await actor.update(patch);
  if(!s.active("overwhelm"))return;
  const roll=await new globalThis.Roll("1d100").evaluate();
  const peril=getPeril(roll.total,int(cast.pr));
  // Наследуем видимость исходной карточки вплоть до скрытого броска ведущему.
  await globalThis.ChatMessage.create({
    speaker:globalThis.ChatMessage.getSpeaker({actor}),whisper:Array.from(message.whisper||[]),blind:!!message.blind,
    rolls:[roll],content:"<div class='psy-peril'><b>Мощь Переполняет · Варп-Прорыв "+roll.total+" · "+peril.label+"</b><p>"+peril.text+"</p></div>"
  });
}

export async function expireChaosEffects(actor,{removed="",clock=chaosClock(actor)}={}){
  const fields=actor.flags?.[ns]?.chaosElite;
  if(!fields)return;
  const expired=stamp=>{
    if(!stamp || (stamp.id==null && stamp.expires==null))return false;
    if(removed)return stamp.id===removed;
    // Другой, всё ещё существующий бой оставляем в покое.
    if(stamp.id && stamp.id!==clock.id && globalThis.game?.combats?.has?.(stamp.id))return false;
    return readStamp(clock,stamp,null)===null;
  };
  const patch={},powers=[];
  for(const [key,record] of Object.entries(fields)){
    if(!record || !/^[a-zA-Z0-9]+$/.test(key))continue;
    if(Array.isArray(record)){
      const kept=record.filter(stamp=>!expired(stamp));
      if(kept.length!==record.length)patch[root+key]=kept;
    }else if(expired(record)){
      patch[root+key]=null;
      if(key==="injection"){
        const layers=actor.flags?.[ns]?.ablativeLayers;
        if(Array.isArray(layers))patch["flags."+ns+".ablativeLayers"]=layers.filter(l=>l.source!=="chaos-virus");
      }
      if(key==="duration"+record.v && actor.items.get?.(record.v)?.system?.isSustained){
        powers.push({_id:record.v,"system.isSustained":false});
      }
    }
  }
  if(powers.length)await actor.updateEmbeddedDocuments("Item",powers);
  if(Object.keys(patch).length)await actor.update(patch);
}

let registered=false;
export function registerChaosEvents(){
  const hooks=globalThis.Hooks;
  if(registered || !hooks)return;
  registered=true;
  if(!PSY_FX_PROVIDERS.includes(chaosPsyFx))PSY_FX_PROVIDERS.push(chaosPsyFx);
  let queue=Promise.resolve();
  const error=e=>console.error("Warhammer DBC | Эффекты Хаоса",e);
  const enqueue=fn=>{queue=queue.then(fn).catch(error);};
  hooks.on("preUpdateActor",chaosAfterDamage);
  hooks.on("preUpdateItem",protectDisorder);
  hooks.on("createChatMessage",(message,_options,userId)=>{
    const attack=message.flags?.[ns]?.attack,toggles=attack?.opts?.talentToggles || [];
    if(userId!==game.user.id || !attack?.actorUuid || !toggles.some?.(k=>["chaos#rune","chaos#pierce","chaos#witchslayer"].includes(k)))return;
    enqueue(async()=>{
      const actor=await globalThis.fromUuid(attack.actorUuid);
      if(!actor?.isOwner)return;
      const s=chaosState(actor),patch={};
      if(s.active("seeker") && (toggles.includes("chaos#rune") || toggles.includes("chaos#pierce")))patch[root+"seeker"]=null;
      if(s.active("witchslayer") && toggles.includes("chaos#witchslayer"))patch[root+"witchslayer"]=null;
      if(s.active("bullet") && s.has("rune") && (toggles.includes("chaos#rune") || toggles.includes("chaos#pierce")))
        patch[root+"bullet"]=chaosStamp(s.clock,int(s.read("bullet")-1),"permanent");
      if(Object.keys(patch).length)await actor.update(patch);
    });
  });
  hooks.on("createChatMessage",(message,_options,userId)=>{
    const cast=message.flags?.[ns]?.psyCast;
    if(userId!==game.user.id || !cast?.actorUuid)return;
    enqueue(async()=>{
      const actor=await globalThis.fromUuid(cast.actorUuid);
      if(actor?.isOwner && actor.flags?.[ns]?.chaosElite)await finishChaosCast(actor,cast,message);
    });
  });
  const clean=(combat,removed="")=>{
    if(!game.user?.isGM || game.users?.activeGM?.id!==game.user.id)return;
    enqueue(async()=>{
      const actors=new Set([...game.actors,...Array.from(combat?.combatants||[],c=>c.actor),...(globalThis.canvas?.tokens?.placeables||[]).map(t=>t.actor)]);
      for(const actor of actors)if(actor?.flags?.[ns]?.chaosElite)await expireChaosEffects(actor,{removed}).catch(error);
    });
  };
  hooks.on("updateCombat",(combat,data)=>{if("round" in data || "turn" in data)clean(combat);});
  hooks.on("deleteCombat",combat=>clean(combat,combat.id));
  hooks.on("updateWorldTime",()=>clean(game.combat));
  hooks.on("canvasReady",()=>clean(game.combat));
}
