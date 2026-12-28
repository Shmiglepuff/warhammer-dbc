import { NS,modifier } from "../constants/necrons/runtime.mjs";
import { flags,num,serial,tokenOf } from "./effects.mjs";
import { esc } from "../helpers/html.mjs";

export const SIPHON="technomancy_22";
const authority=()=>game.user.isGM && (!game.users?.activeGM || game.users.activeGM.id===game.user.id);
const receipts=a=>Array.isArray(flags(a).siphonReceipts)?flags(a).siphonReceipts:[];
function manualField(t) {
  return t.items?.some(i=>{
    const s=i.system;
    if(i.type==="forcefield")return s?.equipped && s.status==="active" && (s.isSpecialRating||s.currentRating>0);
    return ["implant","cybernetic"].includes(i.type) && flags(i).installed && s?.shield?.status==="active";
  }) || modifier(t,"shield")>0 || num(t.system?.voidShields?.count)>0 ||
    num(t.system?.psyForceFieldRating)>0 || num(t.system?.techForceFieldRating)>0;
}
const recentBlock=(t,c)=>game.messages?.contents?.findLast(m=>{
  const hit=flags(m).shieldBlock;
  return hit?.combat===c.id && hit.round===c.round && hit.target===t.uuid;
});
export function siphonContext(a,t) {
  const c=game.combat;
  if(!c?.started)throw Error("Для «Сифона Поля» нужен начатый бой.");
  const src=tokenOf(a)?.document, dst=tokenOf(t)?.document;
  if(!t || t===a || (src?.disposition!=null && src.disposition===dst?.disposition))
    throw Error("Выберите противника, чьё поле остановило атаку союзника.");
  const hit=recentBlock(t,c);
  if(!hit && !manualField(t))throw Error("У цели нет активного поля или записи о блокировании в этом раунде.");
  if(!game.user.isGM && !game.users?.activeGM)throw Error("Для подтверждения блокирования нужен ведущий.");
  return {combat:c.id,round:c.round,target:t.uuid,block:hit?.id||null};
}
export function checkSiphon(a,t,context) {
  if(!authority())throw Error("Подтверждение доступно активному ведущему.");
  const now=siphonContext(a,t);
  if(!context || context.combat!==now.combat || context.round!==now.round ||
    context.target!==now.target || (context.block && context.block!==now.block))
    throw Error("Бой, раунд или блокирование изменились. Повторите выбор.");
  return now;
}
export async function confirmSiphon(a,t,context) {
  const now=checkSiphon(a,t,context);
  const rewarded=receipts(a).some(x=>x.combat===now.combat&&x.round===now.round);
  const ok=await foundry.applications.api.DialogV2.confirm({window:{title:"Сифон Поля · подтверждение ведущего"},rejectClose:false,
    content:"<p>"+esc(a.name)+" → "+esc(t.name)+" · раунд "+now.round+"</p><p>"+
      (now.block?"Щит поглотил удар по записи в чате.":"Блокирование разыграно вручную. В чате нет записи об ударе.")+
      " Подтвердите, что поле остановило атаку союзника.</p><p>"+
      (rewarded?"Возврат уже получен. Повторное применение не вернёт заряды.":"При успехе после сопротивления вернутся до 2 зарядов.")+"</p>"});
  if(!ok)throw Error("Блокирование не подтверждено.");
  return checkSiphon(a,t,now);
}
// Возврат не ограничивает число реакций. Метка и счётчик меняются одним обновлением.
export async function refundSiphon(a,t,context) {
  return serial(a,async()=>{
    const now=checkSiphon(a,t,context);
    const prev=receipts(a);
    if(prev.some(x=>x.combat===now.combat&&x.round===now.round))return 0;
    const spent=Math.max(0,num(flags(a).cryptek?.nodalSpent)),gain=Math.min(2,spent);
    const keep=prev.filter(x=>x.combat!==now.combat&&game.combats?.has(x.combat));
    await a.update({["flags."+NS+".cryptek.nodalSpent"]:spent-gain,
      ["flags."+NS+".siphonReceipts"]:[...keep,{combat:now.combat,round:now.round}]});
    return gain;
  });
}
