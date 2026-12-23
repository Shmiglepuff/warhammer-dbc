import { placeY } from "./terrain.mjs";
import { assets, pieceOf, activeNodes, uid, copyBlock, pasteBlock, transform, round, rad } from "./model.mjs";
import { MAP_LIMITS, validateMap } from "./data.mjs";
import { workshopBounds } from "./viewport.mjs";

const storageKey=()=>["dbc-workshop",game.world.id,game.user.id,"blocks"].join("/");
export function blocks(){
  try{
    const list=JSON.parse(localStorage.getItem(storageKey())||"[]");
    return Array.isArray(list)?list.filter(b=>b&&b.id&&Array.isArray(b.nodes)&&Array.isArray(b.links)):[];
  }catch{return [];}
}
function putBlocks(list){
  try{localStorage.setItem(storageKey(),JSON.stringify(list));}
  catch{throw Error("Не хватает локального места для чертежей. Удалите ненужные чертежи.");}
}
export function saveBlueprint(w,name){
  if(!w.selected.length)throw Error("Выберите фрагмент карты.");
  const list=blocks();
  if(list.length>=48)throw Error("В этой библиотеке уже 48 чертежей.");
  const block=copyBlock(w);
  // A blueprint stores the shape and internal streets only, never scene or personal data.
  for(const n of block.nodes){
    Object.assign(n,{sceneId:"",arrivalX:0,arrivalY:0,targetNodeId:"",targetMapId:"",knownTo:[],notes:"",lore:""});
  }
  for(const l of block.links)l.knownTo=[];
  putBlocks([{...block,id:uid(),name:name.trim()||block.nodes[0].name},...list]);
}
export function dropBlueprint(id){putBlocks(blocks().filter(b=>b.id!==id));}
export function insertBlueprint(w,id,cam){
  const block=blocks().find(b=>b.id===id);
  if(!block?.nodes?.length)return;
  const nodes=block.nodes;
  for(const n of nodes)n.layerId=w.layer;
  validateMap({...w.map,nodes,links:block.links});
  if(nodes.some(n=>n.kitId&&!assets.has(n.kitId)))throw Error("Неизвестный модуль в чертеже.");
  const snap=v=>round(v,w.snap?w.map.grid:.001);
  const mid=k=>nodes.reduce((s,n)=>s+n[k],0)/nodes.length;
  const dy=placeY(w,cam.tx,cam.tz)-Math.min(...nodes.map(n=>n.y));
  for(const n of nodes)n.y=round(n.y+dy);
  pasteBlock(w,block,snap(cam.tx-mid("x")),snap(cam.tz-mid("z")),true);
}
export function repeatSelection(w,kind,count,spacing){
  const nodes=activeNodes(w);
  if(!nodes.length)throw Error("Выберите незаблокированный фрагмент.");
  if(!Number.isInteger(count)||count<2||count>80||!Number.isFinite(spacing)||spacing<.05||spacing>500)throw Error("Укажите 2–80 экземпляров и шаг от 0,05 до 500.");
  if(w.map.nodes.length+nodes.length*(count-1)>MAP_LIMITS.nodes)throw Error("Слишком много объектов. Уменьшите число повторов.");
  const block=copyBlock({...w,selected:nodes.map(n=>n.id)});
  const ids=nodes.map(n=>n.id);
  for(let i=1;i<count;i++){
    const a=kind==="ring"?rad(i*360/count):0;
    const dx=kind==="x"?i*spacing:Math.sin(a)*spacing;
    const dz=kind==="z"?i*spacing:(Math.cos(a)-1)*spacing;
    pasteBlock(w,block,dx,dz);
    const copies=activeNodes(w);
    if(kind==="tower")transform(copies,{dy:i*spacing});
    if(kind==="ring")transform(copies,{yaw:a});
    ids.push(...w.selected);
  }
  w.selected=ids;
}
export function replaceGeometry(w,id){
  const p=assets.get(id);
  if(!p)throw Error("Модель отсутствует в библиотеке.");
  for(const n of activeNodes(w)){
    if(n.name===assets.get(pieceOf(n))?.name)n.name=p.name;
    Object.assign(n,{kitId:p.archetype?"":p.id,archetype:p.archetype||"kabal_spire",modelVariant:p.modelVariant||"",glbFile:""});
  }
}
export function liftPlane(w,n){
  if(n)w.plane=round(workshopBounds(n).top);
}
export function boxSelect(w,st,d){
  const [x0,x1]=[d.sx,d.lastX].sort((a,b)=>a-b),[y0,y1]=[d.sy,d.lastY].sort((a,b)=>a-b);
  const ids=new Set(d.old);
  for(const n of st.dioramaData.nodes){
    if(n.scenery)continue;
    const b=workshopBounds(n);
    const p=st.dioramaCam.projectWorld(b.cx??n.x,b.center,b.cz??n.z);
    if(!n.locked&&p.visible&&p.x>=x0&&p.x<=x1&&p.y>=y0&&p.y<=y1)ids.add(n.id);
  }
  w.selected=[...ids];
}
