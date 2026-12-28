import { effectsOf,modifier,NS } from "../constants/necrons/runtime.mjs";
import { serial,remove,add,distance,story,tokenOf,test } from "./effects.mjs";
import { rollTest } from "../helpers/test.mjs";
export async function nextModifier(a) {
  if(!a?.isOwner||!modifier(a,"next"))return 0;
  return serial(a,async()=>{
    const n=modifier(a,"next");
    if(n)await a.update({["flags."+NS+".aeternumEffects"]:effectsOf(a).filter(e=>!e.mods?.next)});
    return n;
  });
}
export async function skillRoll(a,threshold,options,defense=false) {
  const initial=await rollTest(threshold,options);
  if(initial.success || !a?.isOwner || !modifier(a,"reroll"))return initial;
  const c=globalThis.game?.combat;
  const rows=effectsOf(a);
  const e=rows.find(x=>x.mods?.reroll && (
    x.key==="chronomancy_1"?defense&&!rows.some(v=>v.key==="chronoUsed"):
    x.key==="chronomancy_21"?!c?.started:!!c?.started));
  if(!e)return initial;
  const DialogV2=globalThis.foundry?.applications?.api?.DialogV2;
  if(!DialogV2||!await DialogV2.confirm({window:{title:e.label},content:"<p>Провал "+initial.roll.total+" / "+threshold+". Использовать бесплатный переброс?</p>",rejectClose:false}))return initial;
  if(e.key==="chronomancy_1")await add(a,"chronoUsed","Сдвиг удачи использован",{},1);
  else if(e.mods.reroll>1)await add(a,e.key,e.label,{},0,{...e,mods:{...e.mods,reroll:e.mods.reroll-1}});
  else await remove(a,x=>x.key===e.key);
  const retry=await rollTest(threshold,options);
  await story(a,e.label,["Переброс "+initial.roll.total+" → "+retry.roll.total]);
  return {...retry,rolls:[...initial.rolls,...retry.rolls]};
}
export async function redirect(a,d,attacker) {
  if(!a?.isOwner || d.reflected || d.unsoakable || !(d.rawDamage>0))return;
  const psi=!!(d.fromPsy||d.psyPower||d.psyCast);
  const wide=d.blast||d.blastRating||d.spray||d.template;
  const e=effectsOf(a).find(row=>{
    if(row.key==="geomancy_14")return !psi&&!wide&&!d.transdimensional&&!d.hasDistortion&&!d.distortion&&!d.phase;
    if(row.key==="geomancy_21")return !psi&&!wide&&!d.isMelee&&!d.beam;
    if(row.key==="noctilith_22")return psi;
    return row.key==="chronomancy_6";
  });
  if(!e)return;
  if(e.mods.evade) {
    await remove(a,x=>x.key===e.key);
    await story(a,e.label,["Атака проходит насквозь. Урон отменён."]);
    return {cancelled:true};
  }
  const time=e.key==="chronomancy_6";
  const dest=time?attacker:globalThis.canvas?.tokens?.get(e.redirect)?.actor;
  if(!dest?.isOwner||dest===a||(!time&&(distance(a,dest)==null||distance(a,dest)>25))) {
    throw Error("Для отражения нужна доступная ведущему цель. Проверьте метку и дальность.");
  }
  await remove(a,x=>x.key===e.key);
  await story(a,e.label,["Отражение → "+dest.name]);
  if(time && dest.system.skills?.dodge?.total && !dest.system.conditions?.stunned) {
    const r=await test(dest,"Dodge",-20);
    await story(dest,"Уклонение",[r.roll+" / "+r.threshold]);
    if(r.success)return {cancelled:true};
  }
  return {dest,data:{...d,reflected:true,attackerActor:a,attackerTokenUuid:tokenOf(a)?.document?.uuid||"",attackerUuid:a.uuid,
    targetTokenUuid:tokenOf(dest)?.document?.uuid||"",attackerName:a.name,weaponName:e.label+" · "+(d.weaponName||"")}};
}
