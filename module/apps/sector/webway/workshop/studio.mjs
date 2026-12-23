import { ARCH_MODES, planArchitecture, applyArchitecture } from "./architect.mjs";
import { LIMITS, SOUNDS, RIFTS, SURFACES, phaseFor, layerActive, skyKeys,skyFor } from "./district-data.mjs";
import { uid,round } from "./model.mjs";
import { placeY } from "./terrain.mjs";

export const PLOTS=[["build","Застройка"],["marks","Поверхности"],["routes","Воздушный путь"],["sound","Звук"],["rift","Аномалия"]];
export const exits=["gate","lift","maze","mirror"];
const lists={build:ARCH_MODES,marks:SURFACES,sound:SOUNDS,rift:RIFTS};
const section=kind=>kind==="sound"||kind==="rift"?"zones":kind;
export const groupFor=row=>RIFTS.some(([id])=>id===row.kind)?"rift":"sound";
export const plotDefaults=w=>({kind:"build",mode:"street",style:w.map.style||"kabal",width:7,floors:2,seed:1,
  density:.8,strength:.75,radius:5,ship:2,speed:14,count:1,size:1,loop:false,height:24,heading:0,name:""});
export function startPlot(w,kind){
  w.plot??=plotDefaults(w);
  if(kind)Object.assign(w.plot,{kind,name:"",mode:lists[kind]?.[0]?.[0]||"",radius:kind==="sound"?22:kind==="rift"?6:4});
  w.tool="draft";w.tab="studio";w.replot=null;w.points=[];w.cursor=null;w.replacing=null;
  w.planPreview=null;w.plotError="";w.ghost=null;w.from="";w.selected=[];
}
export function plotPoint(w,p){
  if(!p)return null;
  const height=w.plot.kind==="routes"?w.plot.height:0;
  return {x:p.x,y:round(placeY(w,p.x,p.z)+height),z:p.z};
}
export function refreshPlot(w) {
  w.planPreview=null;w.plotError="";
  if(w.tool!=="draft"||w.plot?.kind!=="build"||!w.points.length)return;
  try{
    const keep=keepPieces(w);
    const plan=planArchitecture({...w,map:{...w.map,phase:w.livePhase||w.map.phase,nodes:keep}},w.points,w.plot);
    if(w.replot)plan.removed=new Set(w.map.nodes.filter(n=>!keep.includes(n)).map(n=>n.id));
    w.planPreview=plan;
  }
  catch(e){w.plotError=e.message;}
}
export function addPoint(w,p,drag=false){
  if(!p)return;
  const points=w.points,v=w.plot;
  if(points.length>=48)return;
  if(["rift","sound"].includes(v.kind)){
    const max=exits.includes(v.mode)?2:1;
    if(points.length>=max)points.pop();
  }
  const last=points.at(-1),d=last?Math.hypot(p.x-last.x,p.z-last.z,p.y-last.y):Infinity;
  if(d<(drag?Math.max(.5,v.kind==="marks"?v.radius*.64:v.width*.66):.01))return;
  points.push(p);
}
export function draftRows(w){
  const {kind,mode,radius,strength,seed,heading,ship,count,speed,size,loop,name}=w.plot;
  const points=w.points;
  if(!points.length)return [];
  const base={name:name.slice(0,96),layerId:w.layer};
  if(kind==="routes")return points.length<2?[]:[{...base,ship,count,speed,size,loop,points:structuredClone(points)}];
  if(kind==="marks")return points.map((p,i)=>({...base,...p,radius,strength,seed:(seed+i*311)%2147483647,kind:mode}));
  if(exits.includes(mode)&&points.length<2)return [];
  return [{...base,...points[0],radius,strength,kind:mode,target:{...points[1]||points[0]},heading}];
}
export function missingPoints(w){
  const {mode,kind}=w.plot;
  const min=mode==="building"?3:["street","utility",...exits].includes(mode)||kind==="routes"?2:1;
  return Math.max(0,min-w.points.length);
}

function checkLayer(w,id,parent){
  const l=w.map.layers.find(l=>l.id===id);
  if(!l||l.locked||!layerActive(l,phaseFor(w.map,parent)))throw Error("Выберите видимый и незаблокированный слой этого события.");
}
// Nodes with external references, locks, permissions or notes outlive a redraw.
// Store only the editable control path, never a second copy of the models.
function keepPieces(w){
  if(!w.replot)return w.map.nodes;
  const refs=new Set(w.map.links.flatMap(l=>[l.fromId,l.toId]));
  for(const n of w.map.nodes)if(n.targetNodeId)refs.add(n.targetNodeId);
  for(const id of w.replot.protected)refs.add(id);
  return w.map.nodes.filter(n=>n.groupId!==w.replot.id||n.layerId!==w.replot.layerId||n.locked||n.gmOnly||n.knownTo?.length||
    n.notes||n.lore||n.sceneId||n.targetMapId||n.showLabel||n.subtitle||refs.has(n.id));
}
export function reshape(w,id,parent){
  const plan=w.map.plans?.find(p=>p.id===id);
  if(!plan)throw Error("Чертёж больше не связан с постройкой.");
  checkLayer(w,plan.layerId,parent);
  startPlot(w,"build");w.page="plot";w.layer=plan.layerId;
  const {points,plane,grounded,layerId,name,id:key,...settings}=plan;
  w.points=structuredClone(points);w.grounded=grounded;w.plane=plane;
  Object.assign(w.plot,settings);
  const links=parent.districtMaps?.flatMap(m=>m.nodes.filter(n=>n.targetMapId===w.map.id).map(n=>n.targetNodeId))||[];
  w.replot={id:key,layerId,protected:links};
  refreshPlot(w);
}
export function usePlot(w,id,parent){
  const v=w.plot;
  if(id==="clear"){startPlot(w);return;}
  if(id==="undo"){w.points.pop();refreshPlot(w);return;}
  if(id==="shuffle"){v.seed=(v.seed+1)%2147483647;refreshPlot(w);return;}
  if(id!=="apply")return;
  checkLayer(w,w.layer,parent);
  if(missingPoints(w))throw Error("Добавьте точки на карту.");
  if(v.kind==="build"){
    refreshPlot(w);if(w.plotError)throw Error(w.plotError);
    const plan=w.planPreview,old=w.map;
    const tmp={...w,map:{...old,nodes:keepPieces(w)}};
    applyArchitecture(tmp,plan);
    const groups=new Set(tmp.map.nodes.map(n=>n.groupId));
    const plans=(old.plans||[]).filter(p=>p.id!==w.replot?.id&&groups.has(p.id));
    if(["street","building","utility"].includes(v.mode)&&plan.nodes.length){
      if(plans.length>=LIMITS.plans)throw Error("На карте уже 128 редактируемых контуров.");
      const {mode,style,width,density,floors,seed}=v;
      plans.push({id:plan.nodes[0].groupId,layerId:w.layer,name:"",mode,style,width,density,floors,seed,
        grounded:w.grounded,plane:w.plane,points:structuredClone(w.points)});
    }
    old.plans=plans;old.nodes=tmp.map.nodes;w.selected=tmp.selected;
  }else{
    const k=section(v.kind);
    const rows=draftRows(w),keep=w.map[k].filter(o=>o.id!==w.replacing);
    if(w.replacing){
      const old=w.map[k].find(o=>o.id===w.replacing);
      if(!old)throw Error("Объект уже удалён.");
      checkLayer(w,old.layerId,parent);
    }
    if(!rows.length||rows.length+keep.length>LIMITS[k])throw Error("Предел для этого инструмента на карте — "+LIMITS[k]+".");
    for(const [i,row] of rows.entries()){
      if([...(row.points||[row]),row.target].filter(Boolean).some(p=>!Number.isFinite(p.y)||Math.abs(p.y)>1000))
        throw Error("Высота точки выходит за границы карты.");
      keep.push({...row,id:!i&&w.replacing||uid()});
    }
    if(k==="routes")changeSun(w,parent,"hasTraffic",true);
    w.map[k]=keep;
  }
  const selected=w.selected;startPlot(w);w.selected=selected;
}
export function editRow(w,key,id,remove,parent){
  const row=w.map[key].find(r=>r.id===id);
  if(!row)return;
  checkLayer(w,row.layerId,parent);
  if(remove){w.map[key]=w.map[key].filter(r=>r!==row);if(w.replacing===id)startPlot(w);return;}
  startPlot(w,key==="zones"?groupFor(row):key);w.replacing=id;w.layer=row.layerId;
  for(const k of Object.keys(w.plot))if(k!=="kind"&&row[k]!=null)w.plot[k]=row[k];
  w.plot.mode=row.kind||"";
  w.points=row.points?structuredClone(row.points):[{x:row.x,y:row.y,z:row.z}];
  if(exits.includes(row.kind))w.points.push({...row.target});
  if(row.points)w.plot.height=row.points.at(-1).y-placeY(w,row.points.at(-1).x,row.points.at(-1).z);
}
export function setPlot(w,k,v){
  w.plot??=plotDefaults(w);
  if(k==="kind"){startPlot(w,v);return;}
  if(k==="mode"&&v!==w.plot.mode)startPlot(w);
  if(k.startsWith("pos-")){
    const [,index,axis]=k.split("-");
    if(w.points[index]&&["x","y","z"].includes(axis))w.points[index][axis]=v;
  }else if(Object.hasOwn(w.plot,k))w.plot[k]=k==="ship"?Number(v):v;
  refreshPlot(w);
}

export function changeSun(w,parent,k,v){
  const m=w.map;
  if(k==="syncCity"){m.syncCity=v;return;}
  if(k==="phase"){
    m.syncCity=false;m.phase=v;
    if(!m.layers.some(l=>l.id===w.layer&&layerActive(l,v)))w.layer=m.layers.find(l=>!l.locked&&layerActive(l,v))?.id||w.layer;
    return;
  }
  if(!skyKeys.includes(k))return;
  const phase=phaseFor(m,parent);
  if(phase==="normal"){m[k]=v;return;}
  let profile=m.profiles.find(row=>row.id===phase);
  if(!profile){
    const base={...m,...skyFor(m,phase)};
    profile={id:phase,...Object.fromEntries(skyKeys.map(field=>[field,base[field]]))};
    m.profiles.push(profile);
  }
  profile[k]=v;
}
