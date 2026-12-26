import { lowerDeck, lowerLayer } from "./gravity.mjs";
import { tiltedBounds } from "./tilt.mjs";
import { ground } from "./terrain.mjs";
import { phaseFor,skyFor,layerActive,extras } from "./district-data.mjs";
import { fleet } from "./motion.mjs";
import { CATALOG } from "./catalog.mjs";
import { cityBounds } from "../diorama/commorragh-assets.mjs";
const kit=new Map(CATALOG.map(p=>[p.id,p]));
export function dressDistrict(map) {
  const scale=map.width/320,layerId=map.layers.at(-1).id;
  const point=([x,y,z])=>({x:x*scale,y,z:z*scale});
  const route=(id,name,ship,speed,count,size,coords)=>({id,name,layerId,ship,speed,count,size,loop:true,points:coords.map(point)});
  const port=map.style==="docks",black=map.style==="shadow";
  map.routes=[
    route("watch","Дозор над восточной расселиной",port?4:2,13,port?3:2,1.18,[[49,29,127],[49,23,29],[50,19,-36],[50,34,-125],[154,53,-146],[150,48,124]]),
    route("horizon","Над верхними причалами",port?7:3,17,1,2.1,[[-152,45,-11],[-49,34,-10],[52,40,-10],[156,50,-10],[153,68,-151],[-150,61,-137]])
  ];
  map.zones=[];
  const room=(id,name,kind,x,z,radius,strength)=>{
    x*=scale;z*=scale;
    return {id,layerId,name,kind,x,z,y:ground(map,x,z)+1.2,radius:radius*scale,strength};
  };
  map.zones.push(room("drop","Ветер под пролётами","void",0,-9,36,.81),
    room("foundry","Гул подъёмников",port?"turbine":black?"pulse":"forge",-20,33,31,.74),
    room("channel","Сточные желоба",map.style==="coven"?"pulse":"water",14,39,19,.64));
  if(map.style==="scar")map.zones.push(room("razor","Кромка шторма","storm",0,-28,19,.73));
  if(black)map.zones.push(room("shade","Завеса теней","dark",-11,9,14,.36));
  const soot=map.style==="arena"?"blood":map.style==="coven"?"rot":"soot";
  map.marks=[];
  for(const [i,[kind,x,z,r,s]] of [
    ["wet",2.3,42.4,3.8,.7],["dust",-3.7,40,2.6,.68],["scar",1.3,39,2.4,.51],
    [soot,-5,33.6,2.8,.7],[soot,4.7,34,2.4,.82],["wet",-8,28,3,.51],
    ["dust",4,22,2.9,.8],["wet",-4,18,3,.42],["scar",6,32,1.7,.5],
    [soot,-5,-38,3,.64],["dust",.3,-32,4,.65],["wet",-2,-26,3,.59]
  ].entries())map.marks.push({...room("wear-"+i,"",kind,x,z,r,s),seed:i*127+11,y:ground(map,x*scale,z*scale)+.12});
  return map;
}

const preferences = {
  budget:["auto","low","medium","high"],
  detailRange:["auto","near","far","max"]
};
// Two players using the same browser can choose different rendering costs.
function localKey(key) {
  const {world,user} = globalThis.game ?? {};
  return `dbc-district-${key}:${world?.id||""}:${user?.id||""}`;
}
export function readGraphicsChoice(key) {
  try {
    const value = localStorage.getItem(localKey(key)) ??
      (key==="budget" ? localStorage.getItem("dbc-district-budget") : null);
    if (preferences[key].includes(value)) return value;
  } catch {}
  return "auto";
}
export function setGraphicsChoice(w,key,value) {
  if (!Object.hasOwn(preferences,key) || !preferences[key].includes(value)) return;
  w[key]=value;
  try { localStorage.setItem(localKey(key),value); } catch {}
}
const graphics=new WeakMap();
export function inspectGraphics(gl){
  if(!gl?.getExtension)return false;
  if(graphics.has(gl))return graphics.get(gl);
  const ext=gl.getExtension("WEBGL_debug_renderer_info");
  const software=!!ext&&/swiftshader|llvmpipe|software rasterizer|microsoft basic render/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
  graphics.set(gl,software);
  return software;
}
export function localBudget(choice,software=false) {
  if(["low","medium","high"].includes(choice))return choice;
  if(software)return "low";
  const n=globalThis.navigator;
  return n?.hardwareConcurrency<=4||n?.deviceMemory<=2?"low":n?.hardwareConcurrency<=8?"medium":"high";
}
export function visibleSection(n,cut) {
  if(!cut)return true;
  const {axis,level,side}=cut;
  const asset=kit.get(n.kitId);
  if(asset&&(n.tiltX||n.tiltZ))return (tiltedBounds(n,asset).bounds[axis][side===1?0:1]-level)*side<=.001;
  let edge=n[axis];
  if(axis==="y"){
    if(!asset){
      const b=cityBounds(n);
      if(!b)return true;
      edge=n.y+((side===1?b.low:b.top)-n.y)*(n.scaleY||1);
    }else if(n.inverted?side>0:side<0)edge-=side*asset.height*(n.scaleY||1)*n.scale;
  }else if(asset){
    const c=Math.abs(Math.cos(n.rotationY)),s=Math.abs(Math.sin(n.rotationY));
    edge-=side*.5*n.scale*(asset.width*n.scaleX*(axis==="x"?c:s)+asset.depth*n.scaleZ*(axis==="x"?s:c));
  }else return true;
  return (edge-level)*side<=.001;
}
export function districtViewSettings(map,w,parent) {
  const phase=phaseFor(map,parent);
  let layers=map.layers.filter(l=>layerActive(l,phase));
  // A cutaway is local to the reader. Only test the already projected map.
  if(w.lower){
    if(w.edit||w.tactics||w.cut||!layers.some(l=>l.id===lowerLayer)||!map.nodes.some(lowerDeck))w.lower=false;
    else layers=layers.filter(l=>l.id===lowerLayer);
  }
  const ids=new Set(layers.map(l=>l.id));
  const view={...map,...skyFor(map,phase),phase,cut:w.cut||null,quality:localBudget(w.budget,w.software),layers,
    frozen:!!(w.edit||w.still||globalThis.document?.documentElement?.classList.contains("wh-anim-off")||globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)};
  for(const key of extras)view[key]=(map[key]||[]).filter(r=>ids.has(r.layerId));
  return view;
}
export function enrichView(nodes,m,parent,w){
  const scenery=[];
  if(w.map){
    scenery.push(...fleet(m));
    if(w.edit&&w.tool==="draft"&&w.planPreview){
      for(const [i,n] of w.planPreview.nodes.entries())
        scenery.push({...n,id:"@draft-"+i,scenery:true,tint:"#86cdcc"});
      const changes=new Map(w.planPreview.changes.map(n=>[n.id,n]));
      for(const n of nodes)if(changes.has(n.id))Object.assign(n,changes.get(n.id));
    }
  }
  for(const n of nodes){
    if(n.kitId?.startsWith("lamp")&&["assault","alarm","breach"].includes(m.phase))n.tint=m.phase==="breach"?"#bb91ff":"#ff6149";
    if(w.tactics?.overrides?.has(n.id))Object.assign(n,w.tactics.overrides.get(n.id));
    if(n.damage>=65&&/^(wall|barricade|fence|gate)(-|$)/.test(n.kitId)){
      n.kitId="rubble-4";n.scaleY=1;n.tint="#877978";
    }
  }
  for(const n of scenery)if(visibleSection(n,m.cut))
    nodes.push({...n,archetype:n.archetype||"kabal_spire",stratum:parent.stratum,realm:parent.realm,factionId:parent.factionId,
      locked:true,scenery:true,showLabel:false,origin:-1});
}
