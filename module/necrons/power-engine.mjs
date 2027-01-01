import { SIPHON,siphonContext,checkSiphon,confirmSiphon,refundSiphon } from "./field-siphon.mjs";
import { beforeUtility,useUtility } from "./utilities.mjs";
import { fieldIds,geometry,registerField,refreshFields,placeWall } from "./fields.mjs";
import { SKILL_RANKS } from "../constants/characteristics.mjs";
import { knows,reward,echo,backlash,threat } from "./passives.mjs";
import { findPower,plan,opposition,reach,powers } from "../constants/necrons/power-plans.mjs";
import { NS,effectsOf,modifier } from "../constants/necrons/runtime.mjs";
import { num,add,remove,restore,charge,harm,has,flags,arm,jam,test,dice,people,tokenOf,distance,isMachine,story } from "./effects.mjs";
import { esc } from "../helpers/html.mjs";
import { reconstruct } from "./reconstruction.mjs";
import { makeMinion,salvage } from "./forge.mjs";
import { beginDraft,hasRecord,prepareDraft,rewind } from "./chronicle.mjs";
export { remember,rewind } from "./chronicle.mjs";
const ib=a=>Math.max(1,num(a.system.characteristics?.int?.bonus));
const major=a=>a.hasPlayerOwner || threat(a)>=8;
const daemon=a=>["daemon","demonPrince"].includes(a.type)||has(a,/Daemonic|Демоническ/i);
const active=(a,id)=>a.items?.some(x=>x.type==="techPower" && findPower(x)?.id===id);
const targets=()=>Array.from(globalThis.game?.user?.targets||[]).filter(t=>t.actor);
const idOf=a=>a.uuid||a.id;
const friend=(a,t)=>a===t.actor || (tokenOf(a)?.document?.disposition??1)===(t.document?.disposition??0);
const requireRule=(ok,msg)=>{if(!ok) throw Error(msg);};
const f="flags.warhammer-dbc.";
function lineHit(start,end,token,length,width) {
  const scale=distance(start,end);
  if(!scale||!start?.center||!end?.center||!token?.center) return false;
  const dx=end.center.x-start.center.x, dy=end.center.y-start.center.y;
  const tx=token.center.x-start.center.x, ty=token.center.y-start.center.y;
  const factor=scale/(dx*dx+dy*dy);
  const ahead=(tx*dx+ty*dy)*factor;
  return ahead>0 && ahead<=length && Math.abs(ty*dx-tx*dy)*factor<=width/2;
}
export function collect(a,p,c,spec,selected=targets(),auto=true) {
  let source=tokenOf(a);
  const channel=flags(a).cryptek?.relayActor;
  if(channel && /^(general|technomancy)_/.test(p.id) && knows(a,"technomancy_14")) {
    const relay=people().find(t=>t.uuid===channel && flags(t).controller===a.uuid&&!flags(t).retired);
    const dist=relay?distance(a,relay):null;
    const max=flags(a).cryptek?.hierotekRelay?60:has(a,/Хозяин Каноптеков|Canoptek Master/i)?40:35;
    requireRule(dist!=null&&dist<=max,"Ретранслятор вне радиуса связи.");
    source=tokenOf(relay);
  }
  const center=selected[0]||source;
  const within=(a,b,r)=>{const d=distance(a,b);return d!=null&&d<=r;};
  const max=reach(p,c);
  const limit=max===null?null:(max+Number(flags(a).cryptek?.hierotekRelay||false)*30+
    (active(a,"plasmancy_8") && /^plasmancy_(7|9|10|11|12)$/.test(p.id)?25:0))*(modifier(a,"extend")?2:1);
  const valid=x=>x?.actor && (game.user.isGM || !x.document?.hidden);
  const area=Array.from(globalThis.canvas?.tokens?.placeables||[]).filter(valid);
  let picked=selected.filter(valid);
  if (spec.self) return [a];
  if (spec.area && auto && center?.center) {
    if(selected[0] && limit!==null) requireRule(within(source,center,limit),"Центр за пределами дальности.");
    picked=area.filter(t=>{const m=distance(center,t);return m!=null && m<=spec.area;});
  } else if (spec.line && source && selected.length && auto) {
    picked=area.filter(t=>lineHit(source,center,t,Math.max(spec.line[0],limit||0),spec.line[1]));
  } else {
    for(const [j,t] of picked.entries()) {
      if (spec.chain && j) requireRule(within(picked[j-1],t,spec.chain),"Превышено расстояние цепной дуги.");
      else if(limit!==null) requireRule(within(source,t,limit),"Цель за пределами дальности.");
    }
  }
  let actors=[...new Map(picked.filter(t=>!(spec.friend && !friend(a,t))&&!(spec.enemy && friend(a,t))).map(t=>[idOf(t.actor),t.actor])).values()];
  if (!actors.length && !selected.length && (spec.friendly||spec.friend||spec.mend||spec.crit)) actors=[a];
  const ok=t=>(!spec.machine||isMachine(t)) && (!spec.organic||!isMachine(t)&&!daemon(t)&&t.system.race!=="ctan"&&!has(t,/Stuff of Nightmares|Порождение кошмаров/i))
    && (!spec.notNec || t.system.race!=="necron") && (!spec.daemonOnly || daemon(t)) && (!spec.warpOnly||daemon(t)||t.system.psyker?.rating)
    && (spec.size==null||num(t.system.sizeTotal??t.system.size)<=spec.size);
  actors=actors.filter(ok);
  requireRule(actors.length || spec.zone || fieldIds.has(p.id)&&game.user.isGM&&!!center,"Укажите допустимую цель перед активацией.");
  requireRule(actors.length<=(spec.limit||((spec.area||spec.line)?Infinity:1)),"Слишком много целей.");
  return actors;
}
export async function preparePower(a,item,c) {
  const p=findPower(item);
  if(!p||!globalThis.game?.ready)return null;
  const choices=flags(a).cryptek||{};
  const alt=!!choices.alternative;
  const s=plan(p.id,c,ib(a),1,alt);
  const selected=targets();
  beforeUtility(a,p,c,choices,selected[0]);
  const eligible=collect(a,p,c,plan(p.id,c,ib(a),6,alt),selected,!choices.manualArea);
  if(s.summon || s.swarm || s.phantom) requireRule(game.user.can("ACTOR_CREATE"),"Ведущий должен разрешить создание актёров.");
  if(s.summon) requireRule(!people().some(x=>flags(x).controller===a.uuid&&flags(x).summon&&!flags(x).retired),"Боевой призыв уже активен.");
  if(s.mods?.mirror&&p.id!=="chronomancy_6") {
    const dest=canvas.tokens?.get(choices.destination);
    requireRule(dest?.visible && dest.actor?.isOwner && dest.actor!==eligible[0] && distance(eligible[0],dest)!=null && distance(eligible[0],dest)<=25,"Выберите доступную метку отражения в 25 м.");
  }
  if(s.move) {
    const target=eligible[0],dest=canvas.tokens?.get(choices.destination);
    requireRule(target&&tokenOf(target)?.document?.isOwner&&dest?.visible&&!modifier(target,"warpLock")&&!flags(target).necron?.phaseAnchor,"Проверьте доступ к цели, фазовую блокировку и метку назначения в Кодексе.");
  }
  if(s.upgrade) {
    const w=arm(a),r=num(w?.system.availability);
    requireRule(w && r>= (s.upgrade==="overload"?2:3) && r<=4 && !flags(w).forbidden,"Нужно подходящее оружие R2–R4 без этой доработки.");
  }
  const draft=s.snapshot?await prepareDraft():null;
  if(s.rewind)requireRule(hasRecord(eligible[0]) && game.combat?.started,"Нет записи хода в текущем бою.");
  if (s.reroll)requireRule(num(choices.originalRoll)>0,"В Кодексе укажите исходный бросок и порог.");
  let siphon;
  if(p.id===SIPHON) {
    siphon=siphonContext(a,eligible[0]);
    if(game.user.isGM)siphon=await confirmSiphon(a,eligible[0],siphon);
  }
  const marker="use."+p.id;
  const once=/1\/оп\./i.test(p.action)?"operation":s.once||(/1\/(сцен|сц\.)/i.test(p.action)?"scene":p.tag==="great"?"scene":null);
  if(once && once!=="target")requireRule(!effectsOf(a).some(x=>x.key===marker),"Действие уже использовано.");
  if(once==="target")requireRule(!eligible.some(t=>effectsOf(t).some(x=>x.key===marker)),"Цель уже получила этот эффект в сцене.");
  if(s.area || s.line || (siphon && !game.user.isGM) || eligible.some(t=>!t.isOwner)) {
    const names=eligible.map(t=>esc(t.name)+(t.isOwner?"":" · применяет ГМ"));
    const agreed=await foundry.applications.api.DialogV2.confirm({window:{title:p.name},rejectClose:false,
      content:'<p>Затронутые цели · '+eligible.length+'</p><div style="max-height:225px;overflow:auto">'+names.join("<br>")+'</div>'});
    if(!agreed)throw Error("Активация отменена. Заряды сохранены.");
  }
  const center=selected[0]||tokenOf(a);
  return {p,choices,alt,c,eligible,marker,once,siphon,draft,allowEmpty:!!s.zone||fieldIds.has(p.id),center};
}
async function oppose(a,p,c,i,deg,target,opts,log) {
  const op=opposition(p,c,i);
  if(op && !(p.id==="geomancy_16" && opts.willing)) {
    if(op.psi) return deg>num(opts.psiDegrees);
    const r=await test(target,op.key,op.mod+(p.id==="chronomancy_3"&&major(target)?15:0));
    log.push(target.name+" · "+op.key+" "+r.roll+"/"+r.threshold+" · "+r.deg+" ст.");
    if(r.success && r.deg>=deg) return false;
  }
  return true;
}
export async function strike(a,t,label,s,log,first=true) {
  let [formula,pen,props]=s.dmg;
  if(s.metal && isMachine(t)) formula+="+"+s.metal;
  if(s.mass) {
    formula+="+"+Math.min(12,num(t.system.absorption?.armorOnly?.body??t.system.armour?.front));
    if (t.type==="vehicle"||has(t,/терминатор|terminator|дредноут|dreadnought/i)) formula+="+2d10";
  }
  if (s.closeDie && isMachine(t) && distance(a,t)!=null && distance(a,t)<=s.closeDie/2) formula+="+1d10";
  if(s.dodge!=null && t.system.skills?.dodge?.total && !t.system.conditions?.stunned) {
    const v=await test(t,"Dodge",s.dodge);
    log.push(t.name+" · Dodge "+v.roll+"/"+v.threshold);
    if(v.success)return;
  }
  const hit=await harm(t,a,label,formula,pen,props);
  log.push(t.name+" · "+formula+" → "+hit.rawDamage+" · Pen "+pen+(hit.blocked?" · щит":""));
  if(s.arc && first) {
    const [bound,count,bonus,pierce]=s.arc;
    const r=await dice("1d10");
    if (r>=bound) {
      const next=Array.from(canvas.tokens?.placeables||[]).filter(x=>x.actor?.isOwner && x.actor!==t && !friend(a,x) && distance(t,x)!=null && distance(t,x)<=6).sort((x,y)=>distance(t,x)-distance(t,y))[0];
      if(next)await strike(a,next.actor,"Дуга · "+label,{dmg:[count+"d10+"+bonus,pierce,{}]},log,false);
    }
  }
  return hit;
}
export async function relocate(t,destination,limit) {
  const tok=tokenOf(t),dest=canvas.tokens.get(destination);
  if(!dest || !tok || !tok.document.isOwner || modifier(t,"warpLock") || flags(t).necron?.phaseAnchor)throw Error("Перемещение невозможно.");
  const meters=distance(tok,dest),ratio=Math.min(1,limit/Math.max(0.01,meters));
  await tok.document.update({x:Math.round(tok.document.x+(dest.center.x-tok.center.x)*ratio),y:Math.round(tok.document.y+(dest.center.y-tok.center.y)*ratio)});
}
async function affect(a,t,ctx,s,deg,log,ix,item) {
  const {p,c,choices}=ctx;
  const i=ib(a);
  const label=p.name;
  if(p.id===SIPHON)checkSiphon(a,t,ctx.siphon);
  if (!await oppose(a,p,c,i,deg,t,choices,log)) {log.push(t.name+" · сопротивление");return;}
  if(p.id==="noctilith_14")await backlash(a,t,c);
  if(s.saveOnce) {
    const mod=s.saveOnce[1]+(s.fear?modifier(t,"fearSave"):0)+(p.id==="chronomancy_11"&&major(t)?15:0);
    const r=await test(t,s.saveOnce[0],mod);
    log.push(t.name+" · "+r.key+" "+r.roll+"/"+r.threshold);
    if(r.success)return;
    if(p.id.startsWith("geomancy_")&&knows(a,"geomancy_17"))await reward(a,"geomancy_17",2);
  }
  if(s.erode) {
    const zone=t.type==="vehicle"?"front":"body";
    const k=f+"necronScars."+zone+".loss";
    const scars=flags(t).necronScars?.[zone]||{};
    const prev=Math.min(num(scars.disintegrated),num(scars.loss));
    const delta=p.id==="technomancy_7"?Math.min(s.erode,4-prev):s.erode;
    await t.update({[k]:num(scars.loss)+delta,...(p.id==="technomancy_7"?{[f+"necronScars."+zone+".disintegrated"]:prev+delta}:{})});
    log.push(t.name+" · AP −"+delta);
  }
  if (s.move && choices.destination) await relocate(t,choices.destination,s.move);
  if (s.pull && ctx.center && t!==ctx.center.actor) {
    if(!s.zone || !(await test(t,"S",-25)).success) await relocate(t,ctx.center.id,s.pull);
  }
  if(s.rewind) await rewind(t);
  if(s.jam) await jam(t);
  if((s.jam || p.id==="technomancy_7")&&knows(a,"technomancy_9"))await add(t,"sabotage","Усталость сплава",{"skill.techUse":-10},0,{harmful:true});
  if(/^plasmancy_(7|9|10|11|12)$/.test(p.id)&&knows(a,"plasmancy_8")) {
    s={...s,dmg:[s.dmg[0],s.dmg[1],{...s.dmg[2],ignoreCover:num(t.system.cover?.ap)<=5}],...(deg>=3?{dodge:Math.min(-15,s.dodge||0)}:{})};
  }
  const lightning=/^plasmancy_(1|3|5|6|7)$/.test(p.id)&&knows(a,"plasmancy_4");
  if(lightning&&s.dmg)s={...s,dmg:[s.dmg[0],s.dmg[1],{...s.dmg[2],haywireRating:Math.max(2,s.dmg[2].haywireRating||0)}]};
  if(s.dmg){
    const hit=await strike(a,t,label,{...s,closeDie:s.closeDie?reach(p,c):0},log);
    if(lightning&&hit?.overloaded)await charge(a,1);
    if(lightning&&hit?.net>0&&!isMachine(t)&&t.system.fatigue)await t.update({"system.fatigue.value":num(t.system.fatigue.value)+1});
    if(hit && s.double>ix) await strike(a,t,label,s,log);
    if(hit && s.returnHit && ix===0 && ctx.eligible.length>1) await harm(t,a,label,Math.ceil(hit.rawDamage/2),s.dmg[1]);
    if(hit && !hit.blocked && s.dmg[2].flame && t.system.conditions && !modifier(t,"flameProof"))await t.update({"system.conditions.burning":true});
  }
  if(s.mend) {
    const vehicle=t.type==="vehicle";
    if(ix===0) ctx.healed=await dice("1d5")+c+(vehicle?0:i);
    if(ix===1 && distance(ctx.eligible[0],t)>6) {log.push(t.name+" · вне 6 м");return;}
    const amount=await restore(t,ix===0?ctx.healed:Math.floor(ctx.healed/2),s.clear);
    log.push(t.name+" · восстановлено "+amount);
  } else if(s.crit||s.clear)await restore(t,0,s.clear||[],s.crit);
  if(s.cleanse) await remove(t,e=>e.harmful && (!e.round || num(game.combat?.round)-e.round<=2));
  if(s.repair)await jam(t,false);
  if(s.resurrect && t.system.wounds?.value<=0 && !flags(t).necron?.destroyed) {
    await t.update({[f+"necron.forcedReanimation"]:true,[f+"necron.lastReanimation"]:"",[f+"necron.reanimFails"]:Math.max(0,num(flags(t).necron?.reanimFails)-1)});
    const result=await reconstruct(t);log.push(t.name+" · "+result.note);
  }
  if(s.revive && !flags(t).necron?.destroyed && !flags(t).necron?.evacuated) {
    if(t.type==="vehicle") { if(deg>=4)await restore(t,await dice("2d5"),[],99); }
    else if(t.system.wounds?.value<=0) {
      await t.update({"system.wounds.value":Math.ceil(t.system.wounds.max/2),[f+"necron.phasePending"]:false});
      await add(t,"half","Подъём",{half:1},1);
    } else await restore(t,await dice("2d5")+i+c,[],99);
  }
  if(s.refresh && t.combatant) await t.combatant.unsetFlag(NS,"turnBudget");
  const tailPatch = {};
  if(s.insanity && t.system.insanity) tailPatch["system.insanity.value"] = num(t.system.insanity.value) + await dice("1d5");
  if(s.fatigue && !isMachine(t) && t.system.fatigue) tailPatch["system.fatigue.value"] = num(t.system.fatigue.value) + s.fatigue;
  if(s.clearProtocol) tailPatch[f+"necron.activeProtocol"] = null;
  if(Object.keys(tailPatch).length) await t.update(tailPatch);
  if(s.coma && !(await test(t,"T",-25)).success) await add(t,"coma","Кома",{},await dice("1d5"),{status:["unconscious"],harmful:true});
  if(s.stun)await add(t,"stun",label,{},s.stun,{status:["stunned"],harmful:true});
  if(s.knock && !knows(t,"geomancy_17") && !(await test(t,"S",s.knock)).success) {
    await t.update({"system.conditions.prone":true});
    if(p.id.startsWith("geomancy_")&&knows(a,"geomancy_17"))await reward(a,"geomancy_17",2);
  }
  if(s.noRegen)await add(t,"seal","Сбой Оков",{noRegen:1},s.noRegen);
  if(s.dispel) {
    const list=Array.from(t.items).filter(x=>x.type==="psychicPower"&&x.system.isSustained && x.system.manifestedEPR<=s.dispel);
    if(list.length)await t.updateEmbeddedDocuments("Item",list.map(v=>({_id:v.id,"system.isSustained":false})));
  }
  if(s.drainPsy && daemon(t)) await harm(t,a,label,"6d10+"+i,0);
  if(s.skill!=null) {
    const key=choices.skill||"techUse";
    if(t.system.skills?.[key])s={...s,mods:{["skill."+key]:Math.max(0,s.skill-(SKILL_RANKS[t.system.skills[key].rank]?.bonus??-20))}};
  }
  if(s.characteristic) s={...s,mods:{...s.mods,[choices.characteristic||"int"]:s.characteristic}};
  if(s.reroll) {
    const roll=await dice("1d100");
    const result=Math.max(num(choices.originalRoll),roll);
    log.push(t.name+" · худший бросок "+result);
    if(result>num(choices.originalThreshold) && num(choices.originalRoll)<=num(choices.originalThreshold))await echo(a,a,t);
    if(deg>=4 && result>num(choices.originalThreshold))await add(t,"loop",label,{noReactions:1},1);
  }
  if(s.once==="target")await add(t,ctx.marker,"Использовано · "+label,{});
  if (s.mods||s.tick||s.event||s.status||s.ray) {
    const rounds=s.rollDuration?await dice(s.rollDuration):s.rounds;
    const process=item?.system?.sustained?item.uuid:null;
    const tick=s.tick?{...s.tick,center:ctx.center?.id||null}:null;
    const info={origin:idOf(a),process,close:!!s.rounds&&!!process,status:s.status||[],save:s.save||null,third:!!s.third,
      order:!!s.order,tick,harmful:!!(s.save||s.saveOnce||opposition(p,c,i)||s.enemy),permanent:!!s.permanent,breakAttack:!!s.breakAttack};
    if(s.mods?.mirror)info.redirect=choices.destination;
    if(info.status.includes("prone")&&knows(t,"geomancy_17"))info.status=info.status.filter(x=>x!=="prone");
    if(p.id.startsWith("noctilith_")&&s.area)info.zoneNoctilith=c;
    if((p.discipline==="psychomancy" && p.cr<=3 || s.fear || s.key==="dysphoria") && info.harmful && knows(a,"psychomancy_23")){
      const op=opposition(p,c,i);info.infect=s.saveOnce||s.save||(op?[op.key,op.mod]:["W",0]);
    }
    if(p.id==="general_12")info.keepClock=true;
    if(s.seconds)info.seconds=num(game.time?.worldTime)+s.seconds;
    if(s.ray)info.ray=s.dmg;
    if (s.key==="dysphoria" && modifier(t,"calm")) return;
    if (s.mods?.superAP && t.system.absorption?.superAP?.body>=5) s.mods.superAP=Math.min(7,t.system.absorption.superAP.body+1);
    if(p.id===SIPHON)checkSiphon(a,t,ctx.siphon);
    const applied=await add(t,s.key||p.id,label,s.mods||{},rounds,info);
    if(p.id===SIPHON&&applied) {
      const gain=await refundSiphon(a,t,ctx.siphon);
      log.push(gain?"Заряды +"+gain:"Повторного возврата в этом раунде нет.");
    }
    log.push(t.name+" · "+label+(rounds?" · "+rounds+" р.":""));
  }
  if(s.reactNow && t.combatant) {
    const prev=t.combatant.getFlag(NS,"turnBudget");
    if (prev)await t.combatant.setFlag(NS,"turnBudget",{...prev,react:num(prev.react)+1,...(prev.typed?{typed:{...prev.typed,base:num(prev.typed.base)+1}}:{})});
  }
}
async function requestGM(a,item,ctx,t,deg) {
  const rows={source:a.uuid,item:item.uuid,id:ctx.p.id,target:t.uuid,c:ctx.c,deg,alt:ctx.alt,...(ctx.siphon?{siphon:ctx.siphon}:{})};
  await ChatMessage.create({whisper:game.users.filter(u=>u.isGM).map(u=>u.id),content:'<p>'+esc(a.name)+" · "+esc(ctx.p.name)+" → "+esc(t.name)+" · CR "+ctx.c+" · "+deg+' ст.</p><button type="button" data-necron-resolve>Применить к цели</button>',flags:{[NS]:{requestedPower:rows}}});
}
const applying=new Set();
export function installRequests() {
  Hooks.on("renderChatMessageHTML",(msg,root)=>{
    const data=flags(msg).requestedPower;
    const btn=root.querySelector?.("[data-necron-resolve]");
    if(!btn||!data)return;
    if(!game.user.isGM||data.done) {btn.remove();return;}
    btn.onclick=async()=>{
      if(applying.has(msg.id) || flags(msg).requestedPower.done)return;
      applying.add(msg.id);
      try {
        const [a,t,item]=await Promise.all([data.source,data.target,data.item].map(s=>fromUuid(s)));
        const p=findPower(item);
        if(!a||!t||!p||item.parent!==a||p.id!==data.id||!a.testUserPermission(msg.author,"OWNER")||!t.isOwner)return;
        const c=Math.min(6,Math.max(1,num(data.c))),deg=Math.min(100,Math.max(1,num(data.deg))),log=[];
        const s=plan(p.id,c,ib(a),deg,!!data.alt);
        if(s.self||s.move||s.snapshot||s.rewind||s.upgrade||s.summon)return;
        let siphon;
        if(p.id===SIPHON) {
          collect(a,p,c,s,[tokenOf(t)],false);
          siphon=await confirmSiphon(a,t,data.siphon);
        } else if(!await foundry.applications.api.DialogV2.confirm({window:{title:"Применение заявки"},content:esc(a.name+" → "+t.name+" · "+p.name+" · CR "+c+" · "+deg+" ст.")+"<p>"+esc(p.description)+"</p>",rejectClose:false}))return;
        if(flags(msg).requestedPower.done)return;
        await msg.update({[f+"requestedPower.done"]:true});
        await affect(a,t,{p,c,siphon,eligible:[t],choices:{},marker:"use."+p.id},s,deg,log,0,item);
        await story(t,p.name,log);
      } catch(e) {ui.notifications.warn(e.message);} finally {applying.delete(msg.id);}
    };
  });
}
export async function executePower(a,item,ctx,deg) {
  const {p,c,choices,alt,eligible,marker,once}=ctx;
  const s=plan(p.id,c,ib(a),deg,alt),log=[];
  if(!s||s.passive)return log;
  await useUtility(a,item,ctx,s,log);
  const z=geometry(a,ctx,s,deg,item);
  if(z) {
    await remove(a,e=>e.field?.id===z.id);
    await registerField(a,z,item);
    await refreshFields();
    log.push("Действующая область · "+z.r+" м");
    if(once && once!=="target")await add(a,marker,"Использовано · "+p.name,{},once==="round"?1:0);
    return log;
  }
  if(p.id==="geomancy_1" && ctx.center && game.user.isGM && choices.raiseWall){
    log.push("Укрытие AP 12 · "+await placeWall(a,ctx.center));
  }
  if(s.channels) log.push(s.channels[alt?1:0]);
  if(once && once!=="target")await add(a,marker,"Использовано · "+p.name,{},once==="round"?1:0,{operation:once==="operation",permanent:once==="operation"});
  if(s.measure) {
    const v=await dice(s.measure[1]);
    log.push(s.measure[0]+" · "+v+(s.slots?" · мест "+s.slots:""));
    await a.update({[f+"necron.lastMeasure"]:{id:p.id,label:s.measure[0],value:v}});
  }
  if(s.clock) {
    const b=game.user.getFlag(NS,"aeternum")||{};
    if(!alt && !b.topography && b.world && b.clock>0){
      await game.user.setFlag(NS,"aeternum",{...b,topography:true,clock:b.clock-1});log.push("Часы пробуждения −1");
    }
    await add(a,p.id,p.name,{},0,{process:item.uuid});
  }
  if(s.snapshot) {
    await beginDraft(a,ctx.draft);
    log.push("Начат черновой раунд. В Кодексе доступны фиксация и откат.");
  }
  if(s.phantom){
    const data={name:"Фантом · "+a.name,type:"character",ownership:{...a.ownership,default:0,[game.user.id]:3},
      system:{characteristics:{ws:{base:60},ag:{base:55}},wounds:{value:30,max:30}},
      items:[{type:"weapon",name:"Клинок кошмара",system:{damage:"3d10+"+(ib(a)+c),penetration:12,damageType:"energy",weaponClass:"melee",weaponProps:[{key:"tearing"}]}}],
      flags:{[NS]:{summon:item.uuid,controller:a.uuid,setupDone:true}}};
    await Actor.create(data);
  }
  if(s.summon||s.swarm) {
    const [index,count]=s.summon||[0,await dice("1d5")];
    for(let k=0;k<count;k++)await makeMinion(a,index,index===7?[1,8]:[],{summon:item.uuid});
    log.push("Создано помощников · "+count);
  }
  if(s.sync){
    const vals=eligible.map(t=>t.combatant).filter(t=>t?.isOwner&&t.initiative!=null);
    if(vals.length) await game.combat.updateEmbeddedDocuments("Combatant",vals.map(v=>({_id:v.id,initiative:Math.max(...vals.map(x=>x.initiative))})));
  }
  if(s.relief)await a.update({[f+"necron.degradation"]:Math.max(0,num(flags(a).necron?.degradation)-await dice("1d10"))});
  if(s.upgrade) {
    const w=arm(a),patch={[f+"forbidden"]:s.upgrade};
    if(s.upgrade==="overload") {
      patch["system.damage"]=w.system.damage+"+1d5";
      const arr=Array.from(w.system.weaponProps||[],v=>({...v})),g=arr.find(v=>v.key==="gauss");
      if(g)g.rating++;else arr.push({key:"arc",rating:8,rating2:1,rating2Text:"1d10+8"});
      patch["system.weaponProps"]=arr;
    } else patch["system.magazineMax"]=0;
    await w.update(patch);log.push(w.name+" · доработка сохранена");
  }
  if(s.caster)await add(a,"self."+p.id,p.name,s.caster,0,{process:item.uuid});
  if(s.ownShield)await add(a,"self."+p.id,p.name,{shield:Math.min(60,30+c*5)},0,{process:item.uuid,origin:a.uuid});
  if(s.salvage!=null) log.push("ЖМ +"+await salvage(a,s.salvage));
  if(s.scan)log.push(...Array.from(canvas.tokens?.placeables||[]).filter(t=>t.visible&&t.actor&&distance(a,t)!=null&&distance(a,t)<=reach(p,c)).map(t=>t.actor).filter(t=>t.system.psyker?.rating || daemon(t)||t.system.corruption?.value>=30).map(t=>t.name+" · ПР "+num(t.system.psyker?.rating)));
  if(s.zone)log.push(s.zone+" · радиус "+s.area+" м");
  if(s.recharge)log.push("Заряды +"+await charge(a,Math.min(s.cap||100,await dice(s.recharge))));
  for (const [ix,t] of eligible.slice(0,s.limit||eligible.length).entries()) {
    if(!t.isOwner || (p.id===SIPHON && !game.user.isGM)) {
      await requestGM(a,item,ctx,t,deg);log.push(t.name+" · ожидает ведущего");
      continue;
    }
    try {await affect(a,t,ctx,s,deg,log,ix,item);}
    catch(e){console.error("Liber Aeternum",e);log.push(t.name+" · ошибка применения · "+e.message);}
  }
  if(modifier(a,"extend") && p.id!=="general_24") await remove(a,e=>e.key==="general_24");
  return log;
}
export { powers,plan };
