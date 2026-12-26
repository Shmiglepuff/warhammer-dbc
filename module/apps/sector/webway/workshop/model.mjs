import { skylineTemplates, floatingPlan } from "./skyline-plan.mjs";
import { populateSkyline, skylineView } from "./skyline.mjs";
import { portalTarget } from "./window.mjs";
import { dressDistrict, districtViewSettings, enrichView, visibleSection, readGraphicsChoice } from "./district-life.mjs";
import { populateDistrict } from "./metropolis.mjs";
import { generateLandscape } from "./landscape.mjs";
import { ground, settle } from "./terrain.mjs";
import { CATALOG } from "./catalog.mjs";
import { COMMORRAGH_ASSETS, commorraghVariant } from "../diorama/commorragh-assets.mjs";
import { DIORAMA_ARCHETYPE_LABELS } from "../webway-diorama-data.mjs";
import { districtView } from "../commorragh/district.mjs";
import { districtStyle } from "./quarters.mjs";

export const uid = () => globalThis.foundry?.utils?.randomID?.(12) ?? Math.random().toString(36).slice(2);
export const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
export const round = (n,d=.001)=> Number((Math.round(n/d)*d).toFixed(4));
export const rad = n => n*Math.PI/180;
const unique={river:["subrealm_island","Река Кхейидес"],marches:["subrealm_island","Сабельные Марки"],pandaimon:["subrealm_island","Пандаймон"],carmine:["obsidian_starport","Порт Кармир"],old_city:["archon_bastion","Старый город"]};
export const pieces=[...CATALOG,...Object.entries(COMMORRAGH_ASSETS).map(([id,a])=>({
  id:"glb-"+id,name:unique[id]?.[1]||DIORAMA_ARCHETYPE_LABELS[id]||id,category:"Панорама",tags:["цитадель","город"],
  archetype:unique[id]?.[0]||id,modelVariant:unique[id]?id:"",width:a.scale,height:a.scale,depth:a.scale
}))];
export const assets=new Map(pieces.map(p=>[p.id,p]));
export const pieceOf=n=>n.kitId||("glb-"+(n.modelVariant||n.archetype));
export function piece(id,layerId,x=0,y=0,z=0,rotationY=0,scale=1){
  const p=assets.get(id);
  if(!p)throw Error("Этот элемент отсутствует в библиотеке. Обновите список.");
  return {id:uid(),name:p.name,kitId:p.archetype?"":id,archetype:p.archetype||"kabal_spire",modelVariant:p.modelVariant||"",
    layerId,x:round(x),y:round(y),z:round(z),rotationY,scale,scaleX:1,scaleY:1,scaleZ:1,tint:"#ffffff",
    locked:false,gmOnly:false,knownTo:[],lore:"",notes:"",showLabel:false,arrivalX:0,arrivalY:0};
}

// The crown keeps the district's own name and silhouette.
function districtIdentity(map,parent){
  if(!parent?.archetype)return;
  const landmark=assets.get("glb-"+(commorraghVariant(parent)||parent.modelVariant||parent.archetype));
  const crown=map.nodes.find(n=>n.archetype==="black_heart_citadel"&&!n.kitId);
  if(crown&&landmark){
    crown.archetype=landmark.archetype;crown.modelVariant=landmark.modelVariant||"";
    crown.name=parent.name||landmark.name;
  }
}

export const templates=[["empty","Без застройки"],["overview","Семь зданий района"],...skylineTemplates,["metropolis","Осевой город · классика"],["fortress","Двор архонта"],["docks","Невольничьи доки"],["market","Базар трофеев"],["arena","Кровавая арена"],["coven","Обитель ковена"],["temple","Храм Инкубов"],["hall","Тронный зал"],["maze","Лабиринт под городом"],["ring","Кольцо парящих островов"]];
export function makeMap(parent,name,type="empty",size=80,seed="Сумерки",relief="auto"){
  const sky=floatingPlan(type),district=sky||type==="metropolis";
  if(district)size=Math.max(240,size);
  const map=layout(parent,name,district?"empty":type,size,seed);
  map.style=({fortress:"palace",market:"market",arena:"arena",coven:"coven",docks:"docks",temple:"temple"})[type]||districtStyle(parent);
  map.expansive=!["overview","ring","hall","maze"].includes(type);
  if(sky){
    populateSkyline(map,type,seed,{piece,supports:relief});
    districtIdentity(map,parent);
    map.entryView=skylineView(map);
    map.districtEntry=true;
    if(!name.trim())map.name=parent?.name||"Район шпилей";
    return map;
  }
  if(district){
    populateDistrict(map,seed,{piece,uid,assets,relief});
    districtIdentity(map,parent);
    dressDistrict(map);
    if(!name.trim())map.name=parent?.name||"Городской район";
    map.districtEntry=true;
    map.entryView={tx:0,ty:8,tz:-6,yaw:.06,pitch:.32,dist:88*size/320};
    return map;
  }
  const kind=relief==="auto"?({fortress:"acropolis",temple:"acropolis",market:"terraces",docks:"canyon",arena:"crater",coven:"ruins"})[type]:relief;
  if(kind&&kind!=="flat"){
    if(map.base==="void")map.base="obsidian";
    // The central approach is two flights, meeting at the cross street.
    const flights=[];
    if(kind==="acropolis"&&(type==="fortress"||type==="temple")){
      const k=size/80;
      for(const node of map.nodes){
        if(node.kitId==="lamp"&&Math.abs(round(node.z/k,.1))===8)node.x=round(Math.sign(node.x)*5.3*k);
        if(node.x!==0)continue;
        const z=round(node.z/k,.1);
        if(node.kitId==="road"&&z===0)node.rotationY=0;
        if(node.kitId==="road"&&Math.abs(z)===8){
          const north=z<0;
          Object.assign(node,{kitId:"stairs",name:assets.get("stairs").name,z:round(k*(north?-6:5)),
            rotationY:0,scaleX:1.98,scaleZ:north?1.333:1});
          flights.push({node,north});
        }
        if(node.kitId==="plaza"&&Math.abs(z)===9){
          node.z=round(k*(z<0?-11.5:10.5));node.scaleZ=z<0?.375:.625;
        }
      }
    }
    const previous={...map};
    map.terrain=generateLandscape(map,kind,seed);
    settle(map.nodes,previous,map);
    for(const {node,north} of flights){
      const k=size/80;
      const low=ground(map,0,(north?0:12)*k),high=ground(map,0,(north?-12:0)*k);
      node.y=round(low+.055*k);
      node.scaleY=clamp(round((high-low)/(3*k)),.1,12);
    }
  }
  return map;
}
function layout(parent,name,type,size,seed){
  const d={id:uid(),name:name.trim()||templates.find(([k])=>k===type)?.[1]||"Новая карта",notes:"",description:"",
    width:size,depth:size,sky:"city",grid:1,base:"obsidian",ambient:1,fog:.25,hasTraffic:false,gmOnly:true,knownTo:[],
    layers:["Основание","Архитектура","Обстановка","Свет и детали"].map((name,i)=>({id:"layer"+i,name,visible:true,locked:false,gmOnly:false})),
    nodes:[],links:[]};
  if(type==="empty")return d;
  if(type==="overview"){
    const old=districtView(parent,true);
    d.width=d.depth=100;d.base="void";d.hasTraffic=true;
    const names=districtView(parent,false).nodes;
    d.nodes=old.nodes.map((n,i)=>({...n,name:names[i].name,notes:n.name===names[i].name?"":n.name,layerId:"layer1",showLabel:true,scaleX:1,scaleY:1,scaleZ:1,tint:"#ffffff"}));
    d.links=old.links;
    return d;
  }
  let key=1779033703;
  for(const c of seed)key=Math.imul(key^c.charCodeAt(0),16777619)>>>0;
  const rand=()=>((key=Math.imul(key,1664525)+1013904223>>>0)/4294967296);
  const k=size/80;
  const add=(id,x,z,a=0,layer=1,s=1,y=0)=>{
    const n=piece(id,"layer"+layer,x*k,y*k,z*k,rad(a),round(k*s));d.nodes.push(n);return n;
  };
  const accent=(id,x,z,a=0,s=1)=>add(id,x,z,a,3,s);
  const item=(id,x,z,a=0,s=1)=>add(id,x,z,a,2,s);
  const road=(x,z,a=0)=>add("road",x,z,a,0,1,-.12);
  const skin=(id,num=4)=>{const index=1+Math.floor(rand()*num);return index>1&&assets.has(id+"-"+index)?id+"-"+index:id;};
  if(type==="hall"){
    d.width=48*k;d.base="bone";d.sky="void";d.fog=.09;
    for(const dir of [-1,1]){
      for(let i=-4;i<=4;i++){
        add("wall",dir*20,i*8,90*dir).scaleY=1.6;
        if(i!==-4)accent(skin("banner"),dir*19,i*8,-90*dir,1.35);
      }
      for(let i=1;i<=2;i++)for(const end of [-1,1])add("wall",dir*i*8,end*36).scaleY=1.6;
      for(let i=-3;i<=3;i++){
        const z=8*i;
        add(i===-3?"colossus":skin("pillar"),dir*9,z,dir*-90,1,i===-3?.88:1.28);
        accent("brazier",dir*7,z);
        if(i>=-2&&i<=2){
          item("table",dir*14,z,-90*dir,1.24);
          item(skin("seat"),dir*16,z,-90*dir,1.12);
        item(skin("banner"),dir*(11+rand()),z+.5,90*dir,1.08);
        }
      }
    }
    for(let i=-4;i<=4;i++)road(0,i*8,90);
    add("gate",0,36);add("portal",0,-36);
    add("plaza",0,-28,0,0,1.22).scaleY=5;
    add("stairs",0,-20,0,0,1.2).scaleY=.485;
    add("seat",0,-28,0,2,2.4,1.72).showLabel=true;
    return d;
  }
  if(type==="maze"){
    d.sky="mist";d.base="iron";d.fog=.48;
    // A spanning tree joins every room, so the two gates always communicate.
    const visited=new Set([0]),stack=[0],doors=new Set();
    const pair=(a,b)=>Math.min(a,b)*100+Math.max(a,b);
    while(stack.length){
      const a=stack.at(-1),x=a%9;
      const next=[a-9,a+9,...(x?[a-1]:[]),...(x<8?[a+1]:[])].filter(n=>n>=0&&n<81&&!visited.has(n));
      if(!next.length){stack.pop();continue;}
      const b=next[Math.floor(rand()*next.length)];
      visited.add(b);doors.add(pair(a,b));stack.push(b);
    }
    for(let i=0;i<81;i++){
      const x=(i%9-4)*8,z=(Math.floor(i/9)-4)*8;
      if(x===-32)add("wall",x-4,z,90);
      if(z===-32)add(x===0?"gate":"wall",x,z-4);
      if(x===32||!doors.has(pair(i,i+1)))add(skin("wall",3),x+4,z,90);
      if(z===32||!doors.has(pair(i,i+9)))add(!x&&z===32?"portal":skin("wall",3),x,z+4);
      if(rand()<.38)accent(skin("lamp"),x-1.6,z+1);
      if(rand()<.33)item(skin(rand()<.45?"crate":"rubble"),x+2,z-2,rand()*90);
    }
    return d;
  }
  if(type==="ring"){
    d.sky="blood";d.base="void";d.fog=.45;d.hasTraffic=true;
    const hub=add("glb-grand_crucibael",0,0,0,1,1.32);
    hub.showLabel=true;
    const ring=[];
    for(let i=0;i<10;i++){
      const a=2*Math.PI*i/10,x=Math.sin(a)*29,z=Math.cos(a)*29,y=round(rand()*7-3);
      const deck=add("glb-subrealm_island",x,z,36*i,0,1.05,y);
      const p=add(skin(i%2?"watch":"pavilion"),x,z,36*i+180,1,.93,y+4.4);
      if(i%3===0)p.showLabel=true;
      for(let j=-1;j<=1;j++){
        const bx=x+3.75*Math.sin(a+Math.PI+j*.7),bz=z+3.75*Math.cos(a+Math.PI+j*.7);
        add(skin(j?"lamp":"banner"),bx,bz,36*i+180,3,.94,y+4.1);
      }
      if(i%2===0)d.links.push({id:uid(),fromId:hub.id,toId:deck.id,type:"skybridge"});
      ring.push(deck.id);
    }
    ring.forEach((v,i)=>d.links.push({id:uid(),fromId:v,toId:ring[(i+1)%ring.length],type:i%2?"raid_route":"chainbridge"}));
    return d;
  }
  for(let i=-4;i<=4;i++){
    road(0,i*8,90);
    if(i)road(i*8,0);
    for(const dir of [-1,1]){
      if(i) add("wall",8*i,36*dir,dir===1?0:180);
      if(i&&type!=="docks")add("wall",dir*36,8*i,90*dir);
      if(i%2!==0)accent("lamp",dir*3.2,i*8,90*dir);
    }
  }
  add("gate",0,36);add("portal",0,-36,180);
  for(const dir of [-1,1]){
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)add("plaza",i*8,dir*17+j*8,0,0,1,-.28);
    if(type!=="docks")add("gate",dir*36,0,90*dir);
  }
  const main={fortress:"archon-palace",market:"bazaar",docks:"dock",arena:"arena",coven:"coven-spire",temple:"cathedral"}[type]||"shrine";
  const hero=add(main,0,-18,0,1,1.43);hero.showLabel=true;
  const flanks={fortress:["kabal-tower","tenement","shrine"],market:["tenement","bazaar","stall"],docks:["crane","dock","crane"],arena:["wych-hall","tenement","wych-hall"],coven:["tank","coven-spire","shrine"],temple:["shrine","kabal-tower","colossus"]}[type]||[];
  if(type==="arena"){d.sky="blood";d.base="sand";}
  if(type==="coven"){d.sky="mist";d.base="bone";}
  if(type==="docks"){d.base="iron";d.hasTraffic=true;}
  for(const dir of [-1,1]){
    for(let i=0;i<3;i++){
      const n=add(skin(flanks[i]),dir*(i===1?26:21),-25+i*9,-dir*70,1,.86+rand()*.32);
      n.showLabel=i===1;
      if(type==="docks")item(skin("skiff"),dir*30,9+i*9,-dir*65,1.25);
    }
    for(let i=0;i<4;i++){
      const z=8+i*6.6;
      if(type!=="docks")add(skin(type==="temple"?"pillar":type==="coven"?"tank":type==="arena"?"tribune":type==="market"?"shack":"tenement"),dir*(27+rand()*2),z,-dir*90,1,.73+rand()*.37);
      item(type==="market"?"stall":type==="coven"?"cage":type==="docks"?"crate":i%2?"pillar":"colossus",dir*9,z,dir*-90,.8+rand()*.37);
      accent(i%2?"brazier":"lamp",dir*13,z);
      for(let j=0;j<3;j++)item(skin(rand()>.46?"barrel":"crate",6),dir*(15+rand()*7),z+rand()*4-2,rand()*360,.7+rand()*.5);
    }
    for(const z of [-29,-22,-12,-6])accent("brazier",dir*11,z,0,1.28);
  }
  if(type!=="docks")item(type==="market"?"fountain":"colossus",0,16,0,1.22);
  if(type==="docks"){
    for(const dest of d.nodes.filter(n=>n.kitId.startsWith("dock")&&n.id!==hero.id))
      d.links.push({id:uid(),fromId:hero.id,toId:dest.id,type:"raid_route"});
  }
  return d;
}

export function createWorkspace(map,edit){
  return {map,edit,budget:readGraphicsChoice("budget"),detailRange:readGraphicsChoice("detailRange"),selected:[],tab:"props",tool:"select",plane:0,grid:false,snap:true,
    grounded:true,follow:true,brush:"raise",brushShape:"circle",brushPoint:null,
    level:0,power:2,feather:.65,radius:Math.max(3,Math.round(Math.max(map.width,map.depth)*.085)),coating:1,landVersion:0,
    amplitude:1,landKind:"acropolis",landSeed:map.terrain?.seed??1,asset:"kabal-tower",yaw:0,scale:1,
    layer:map.layers.find(l=>l.visible&&!l.locked&&l.id==="layer1")?.id||map.layers.find(l=>l.visible&&!l.locked)?.id||map.layers[0].id,
    ghost:null,undo:[],redo:[],dirty:false,favorites:[],category:"",query:"",linkType:"skybridge",line:0,spacing:0,history:[]};
}
export function localView(parent,w,map){
  map=districtViewSettings(map,w,parent);
  const layers=new Map(map.layers.map(l=>[l.id,l]));
  const removed=w.edit&&w.tool==="draft"?w.planPreview?.removed:null;
  const nodes=map.nodes.filter(n=>!removed?.has(n.id)&&layers.has(n.layerId)&&visibleSection(n,w.cut)).map(n=>({...n,locked:n.locked||layers.get(n.layerId)?.locked,
    factionId:parent.factionId,realm:parent.realm,stratum:parent.stratum,origin:-1}));
  const ids=new Set(nodes.map(n=>n.id));
  const links=map.links.filter(l=>ids.has(l.fromId)&&ids.has(l.toId));
  w.selected=w.selected.filter(id=>ids.has(id));
  enrichView(nodes,map,parent,w);
  return {id:"commorragh",district:parent.id,title:map.name,nodes,links,workshop:true,workshopMap:map,
    portal:portalTarget(parent,w,map,nodes),skyMood:"commorragh",hasRiver:false,hasTraffic:map.hasTraffic};
}
export const isLocked=(map,n)=>!n||n.locked||map.layers.some(l=>l.id===n.layerId&&(l.locked||!l.visible));
export const activeNodes=w=>w.map.nodes.filter(n=>w.selected.includes(n.id)&&!isLocked(w.map,n));
export function select(w,n,multi=false,individual=false){
  if(!n){w.selected=[];return;}
  const group=!individual&&n.groupId?w.map.nodes.filter(o=>o.groupId===n.groupId).map(o=>o.id):[n.id];
  w.selected=multi&&w.selected.includes(n.id)?w.selected.filter(id=>!group.includes(id)):
    [...new Set([...(multi?w.selected:[]),...group.filter(id=>id!==n.id),n.id])];
}
export function record(w,before,selection=w.selected){
  if(before===JSON.stringify(w.map))return false;
  w.undo.push({snapshot:before,selected:selection.slice()});w.redo.length=0;w.dirty=true;
  // Bound memory independently of object count.
  const length=Math.max(2,Math.min(60,Math.floor(12e6/before.length)));
  if(w.undo.length>length)w.undo.splice(0,w.undo.length-length);
  return true;
}
export function rewind(w,redo=false){
  const a=redo?w.redo:w.undo,b=redo?w.undo:w.redo;
  if(!a.length)return false;
  b.push({snapshot:JSON.stringify(w.map),selected:w.selected.slice()});
  const entry=a.pop();
  w.map=JSON.parse(entry.snapshot??entry);
  w.selected=(entry.selected||[]).filter(id=>w.map.nodes.some(n=>n.id===id));
  w.dirty=true;
  w.ghost=null;w.from="";w.brushPoint=null;w.landVersion++;
  w.tool=w.tab==="land"?"terrain":"select";w.planPreview=null;w.points=[];
  if(!w.map.layers.some(l=>l.id===w.layer))w.layer=w.map.layers[0].id;
  return true;
}
export function deleteNodes(w){
  const ids=new Set(activeNodes(w).map(n=>n.id));
  w.map.nodes=w.map.nodes.filter(n=>!ids.has(n.id));
  w.map.plans=w.map.plans?.filter(p=>w.map.nodes.some(n=>n.groupId===p.id))||[];
  w.map.links=w.map.links.filter(l=>!ids.has(l.fromId)&&!ids.has(l.toId));
  for(const n of w.map.nodes)if((!n.targetMapId||n.targetMapId===w.map.id)&&ids.has(n.targetNodeId))n.targetNodeId="";
  w.selected=[];w.from="";
}
export function copyBlock(w){
  const ids=new Set(w.selected);
  return structuredClone({mapId:w.map.id,nodes:w.map.nodes.filter(n=>ids.has(n.id)),links:w.map.links.filter(l=>ids.has(l.fromId)&&ids.has(l.toId))});
}
export function pasteBlock(w,block,dx=2,dz=2,intoLayer=false){
  if(!block?.nodes?.length)return;
  const idMap=new Map(block.nodes.map(n=>[n.id,uid()]));
  const groups=new Map();
  for(const n of structuredClone(block.nodes)){
    if(n.groupId){if(!groups.has(n.groupId))groups.set(n.groupId,uid());n.groupId=groups.get(n.groupId);}
    if((!n.targetMapId||n.targetMapId===block.mapId)&&idMap.has(n.targetNodeId)){n.targetMapId=w.map.id;n.targetNodeId=idMap.get(n.targetNodeId);}
    if(intoLayer||!w.map.layers.some(l=>l.id===n.layerId))n.layerId=w.layer;
    n.id=idMap.get(n.id);n.x=round(n.x+dx);n.z=round(n.z+dz);n.locked=false;
    w.map.nodes.push(n);
  }
  for(const l of structuredClone(block.links))w.map.links.push({...l,id:uid(),fromId:idMap.get(l.fromId),toId:idMap.get(l.toId)});
  w.selected=[...idMap.values()];
}
export function transform(nodes,{dx=0,dz=0,dy=0,yaw=0,scale=1}={}){
  if(!nodes.length)return;
  const cx=nodes.reduce((s,n)=>s+n.x,0)/nodes.length,cz=nodes.reduce((s,n)=>s+n.z,0)/nodes.length;
  for(const n of nodes){
    const x=(n.x-cx)*scale,z=(n.z-cz)*scale;
    n.x=round(cx+Math.cos(yaw)*x+Math.sin(yaw)*z+dx);
    n.z=round(cz-Math.sin(yaw)*x+Math.cos(yaw)*z+dz);
    n.y=round(n.y+dy);if(yaw)n.rotationY=round((n.rotationY+yaw)%(2*Math.PI),.00001);
    n.scale=round(clamp(n.scale*scale,.05,12));
  }
}
