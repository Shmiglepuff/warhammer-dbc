// Снимки содержат инвентари и скрытых противников. В общедоступном
// документе боя оставляем только ссылку на запись ведущего.
import { NS } from "../constants/necrons/runtime.mjs";
const packId="world.dbc-timelines", field="timelineDraft";
const ownership={PLAYER:"NONE",TRUSTED:"NONE",ASSISTANT:"OWNER",GAMEMASTER:"OWNER"};
export const activeGM=()=>game.user?.isGM && (!game.users?.activeGM || game.users.activeGM.id===game.user.id);
export const draftRef=c=>c?.getFlag?.(NS,field);
let opening;
async function openPack(create) {
  let pack=game.packs.get(packId);
  if(!pack && create) {
    const Collection=foundry.documents.collections.CompendiumCollection;
    pack=await Collection.createCompendium({name:"dbc-timelines",type:"JournalEntry",label:"Хрономантия · Черновики ведущего",ownership});
    await pack.configure({ownership,locked:false});
  }
  if(!pack || pack.documentName!=="JournalEntry" || pack.locked ||
    ["PLAYER","TRUSTED"].some(role=>pack.ownership?.[role]!=="NONE"))
    throw Error("Проверьте доступ к «Черновикам ведущего». Нужен закрытый от игроков компендиум с разрешением на запись.");
  return pack;
}
export async function prepareVault() {
  if(!activeGM())throw Error("Черновики ведёт активный ведущий.");
  opening??=openPack(true).finally(()=>{opening=null;});
  return opening;
}
export async function storeDraft(c,record) {
  const pack=await prepareVault();
  const entry=await foundry.documents.JournalEntry.create({
    name:"Хрономантия · "+c.id+" · "+record.round,ownership:{default:0},
    flags:{[NS]:{[field]:JSON.stringify(record)}}
  },{renderSheet:false,pack:pack.collection});
  if(!entry)throw Error("Сохранить черновик не удалось.");
  try {
    if(game.combat?.id!==c.id||draftRef(c)||!c.started||c.round!==record.round)throw Error("Бой или раунд изменился.");
    await c.setFlag(NS,field,entry.id);
    if(draftRef(c)!==entry.id)throw Error("Не удалось связать черновик с боем.");
  } catch(e) {await entry.delete();throw e;}
}
export async function readDraft(c,ref) {
  if(!activeGM())throw Error("Нужен активный ведущий.");
  const pack=await openPack(false);
  const entry=await pack.getDocument(ref);
  const record=JSON.parse(entry?.getFlag(NS,field)||"null");
  if(!record || record.combat!==c.id || record.version!==1 || !record.actors?.length || !record.participants?.length)
    throw Error("Снимок недоступен или относится к другому бою.");
  return {record,entry};
}
export async function dropDraft(c,ref,entry) {
  if(draftRef(c)!==ref||!activeGM())throw Error("Черновик или ведущий изменился.");
  await c.unsetFlag(NS,field);
  if(draftRef(c))throw Error("Не удалось закрыть черновик.");
  try {await entry?.delete();} catch(e) {
    ui.notifications.warn("Раунд закрыт. В закрытом компендиуме осталась копия "+ref+".");
    console.warn("Warhammer DBC | Хрономантия",e);
  }
}
