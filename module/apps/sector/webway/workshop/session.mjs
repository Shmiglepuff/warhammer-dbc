import { reducedMotion } from "./navigation.mjs";
import { lowerDeck } from "./gravity.mjs";
import { hitPlatform } from "./platform-placement.mjs";
import { inspectGraphics } from "./district-life.mjs";
import { layerActive,phaseFor } from "./district-data.mjs";
import { tacticalDown,tacticalMove } from "./tactics.mjs";
import { addPoint,plotPoint,refreshPlot } from "./studio.mjs";
import { ground,hitLand,placeY,startStroke,stroke } from "./terrain.mjs";
import { boxSelect } from "./blueprints.mjs";
import { assets, deleteNodes, activeNodes, uid, piece, select, rad, round, record, transform, clamp, localView, isLocked } from "./model.mjs";
import { projectMaps, MAP_LIMITS } from "./data.mjs";
import { pickWorkshop, workshopPoint, workshopBounds } from "./viewport.mjs";

export function renderMap(st,parent,gm){
  const u=st.city,w=u.workshop;
  if(!w)return null;
  let m=w.generated?w.map:parent.districtMaps?.find(m=>m.id===w.map.id);
  if(!m){
    u.workshop=null;u.maps=true;st.inspCollapsed=false;
    st.dioramaCam?.setWorkshop?.(false);
    return null;
  }
  if(!gm){w.edit=w.preview=false;w.map=m;}
  else if(w.preview){
    const all=parent.districtMaps.map(x=>x.id===m.id?{...w.map,gmOnly:false}:x);
    m=projectMaps(all,{parent}).find(a=>a.id===m.id);
  }else if(!w.generated&&!w.dirty&&!w.saving&&w.rev!==u.source?.campaign?.rev){
    w.map=structuredClone(m);w.rev=u.source?.campaign?.rev;w.undo=[];w.redo=[];
  }
  w.software=inspectGraphics(st.diorama?.gl);
  const previous=w.livePhase;
  w.livePhase=phaseFor(w.map,parent);
  if(previous&&previous!==w.livePhase&&!reducedMotion()){
    st.host?.querySelector?.(".ww-dio-gl")?.animate?.([{opacity:.34,filter:"saturate(.46)"},{opacity:1,filter:"none"}],{duration:540,easing:"ease-out"});
  }
  const lower=w.lower;
  const view=localView(parent,w,w.preview?m:w.map);
  if(w.lower)for(const n of view.nodes)if(lowerDeck(n))n.showLabel=true;
  if(lower&&!w.lower&&!w.tactics&&!w.cut){
    // A changed audience or active layer must never leave the camera in an empty cutaway.
    w.views=undefined;
    if(view.workshopMap.entryView)st.dioramaCam?.jumpTo?.(view.workshopMap.entryView);
  }
  st.dioramaSelId=w.selected.at(-1)||"";
  st.dioramaEditMode=false;u.path=null;
  return view;
}
export function fitMap(st){
  const cam=st.dioramaCam;
  cam.autoRotate=false;cam.setWorkshop?.(true);cam.setPlan(st.city.plan);
  const el=st.host?.querySelector(".ww-stage");
  if(el?.clientWidth)cam.resize(el.clientWidth,el.clientHeight);
  if(cam.fitWorkshop)cam.fitWorkshop(st.city.workshop.map);
  else cam.fitNodes(st.dioramaData.nodes);
  st.dirtyFrame=true;
}
export function target(st,id){
  const n=st.dioramaData.nodes.find(o=>o.id===id);
  if(!n)return;
  const c=st.dioramaCam,b=workshopBounds(n);
  const frame={tx:b.cx??n.x,ty:b.center,tz:b.cz??n.z,yaw:c.yaw,pitch:c.plan?c.pitch:.36,dist:Math.max(4,b.radius*4,(b.top-b.low)*2.1)};
  if(reducedMotion())c.jumpTo(frame);
  else c.flyTo(frame,.56,{arc:true});
  st.dirtyFrame=true;
}
export function useTool(w,t){
  if(w.tool==="draft"&&t!=="draft"){w.points=[];w.cursor=null;w.replacing=null;w.planPreview=null;w.plotError="";}
  w.tool=t;w.ghost=null;w.from="";w.edge="";w.brushPoint=null;
  if(t==="terrain"){w.tab="land";w.selected=[];}
  else if(w.tab==="land")w.tab="props";
  if(["link","place"].includes(t))w.tab="props";
}
export function currentLayer(w){
  const layer=w.map.layers.find(l=>l.id===w.layer);
  if(!layer?.visible||layer.locked||!layerActive(layer,w.livePhase||w.map.phase))throw Error("Покажите и разблокируйте рабочий слой или выберите другой.");
  return layer;
}
export function draftKey(st){
  const w=st.city.workshop;
  return ["dbc-city",game.world.id,game.user.id,st.atlasId,st.city.district,w.map.id].join("/");
}
export function track(st,before,selection){
  const w=st.city.workshop;
  if(before!==undefined&&!record(w,before,selection))return;
  if(w.dirty&&w.edit){
    try{sessionStorage.setItem(draftKey(st),JSON.stringify({rev:w.rev,map:w.map}));}
    catch{
      if(!w.warned)ui.notifications?.warn("Не хватает памяти вкладки для черновика. Сохраните изменения в мире.");
      w.warned=true;
    }
  }
}
export function guard(w){
  if(w.map.nodes.length>MAP_LIMITS.nodes||w.map.links.length>MAP_LIMITS.links||w.map.layers.length>MAP_LIMITS.layers)
    throw Error("Достигнут предел карты. До 800 объектов, 3200 связей и 16 слоёв.");
  for(const n of w.map.nodes){
    for(const k of ["x","y","z"])if(!Number.isFinite(n[k])||Math.abs(n[k])>1000)throw Error("Координата выходит за пределы редактора.");
  }
}
export function stamp(w,p,end){
  currentLayer(w);
  const {x,z}=p,dx=(end?.x??x)-x,dz=(end?.z??z)-z,len=Math.hypot(dx,dz);
  const distance=w.spacing||assets.get(w.asset).width*w.scale;
  const count=w.line&&len>.15?Math.max(1,Math.round(len/distance)):1;
  if(count+w.map.nodes.length>MAP_LIMITS.nodes)throw Error("Ряд не помещается на карте. Увеличьте шаг.");
  const yaw=rad(w.yaw)-(w.line&&len>.15?Math.atan2(dz,dx):0);
  const ids=[];
  for(let i=0;i<count;i++){
    const t=(i+.5)/count;
    const n=piece(w.asset,w.layer,x+dx*t,w.plane,z+dz*t,yaw,w.scale);
    n.y=placeY(w,n.x,n.z);
    if(w.line&&len>.15&&!w.spacing)n.scaleX=round(clamp(len/(count*distance),.1,12));
    w.map.nodes.push(n);ids.push(n.id);
  }
  w.selected=ids;
}
export function snapped(w,cam,x,y,plane){
  const surface=plane===undefined&&w.grounded;
  const p=(surface&&w.map.base==="void"&&hitPlatform(w,cam,x,y))||
    (surface&&hitLand(cam,w.map,x,y,w.plane))||workshopPoint(cam,x,y,plane??w.plane);
  if(!p)return null;
  const d=w.snap?w.map.grid:.001;
  return {x:clamp(round(p.x,d),-999,999),z:clamp(round(p.z,d),-999,999)};
}
function ghost(st,w,p){
  if(!p||w.tool!=="place"){w.ghost=null;return;}
  if(!w.ghost||w.ghost.kitId!==w.asset&&w.ghost.id!=="ghost")w.ghost=piece(w.asset,w.layer);
  Object.assign(w.ghost,{id:"ghost",lineStart:null,x:p.x,y:placeY(w,p.x,p.z),z:p.z,rotationY:rad(w.yaw),scale:w.scale,stratum:st.dioramaStrata.values().next().value});
}
function brushHit(w,c,sx,sy,map=w.map){
  const pos=hitLand(c,map,sx,sy) || workshopPoint(c,sx,sy,0);
  if(!pos||Math.abs(pos.x)>map.width*.5||Math.abs(pos.z)>map.depth*.5)return null;
  return {x:pos.x,z:pos.z};
}
function dab(st,w,d,p){
  if(!p||d.sample)return;
  if(!stroke(w,d.land,p))return;
  if(!w.follow)return;
  for(const node of d.movable){
    const y=round(node.offset+ground(w.map,node.source.x,node.source.z));
    if(y===node.source.y)continue;
    node.source.y=y;
    if(node.live){
      node.live.y=y;
      st.diorama?.syncNodeTransform(node.source.id);
    }
  }
}
function beginLand(st,w,ev,surf,sx,sy){
  if(w.map.base==="void"){
    ui.notifications?.warn("Выберите основание в разделе рельефа или создайте ландшафт слева.");
    return true;
  }
  const p=brushHit(w,st.dioramaCam,sx,sy);
  if(!p)return false;
  const live=new Map(st.dioramaData.nodes.map(n=>[n.id,n]));
  const movable=w.follow?w.map.nodes.filter(n=>!isLocked(w.map,n)).map(n=>({
    source:n,live:live.get(n.id),offset:n.y-ground(w.map,n.x,n.z)
  })):[];
  const d=st.drag={mode:"wk-land",sx,sy,old:w.selected.slice(),before:JSON.stringify(w.map),
    initial:{...w.map},land:startStroke(w,p,ev.ctrlKey||ev.metaKey),sample:!!ev.altKey,movable};
  if(d.sample)w.level=round(ground(w.map,p.x,p.z),.1);
  w.brushPoint=p;dab(st,w,d,p);
  surf.setPointerCapture?.(ev.pointerId);
  st.dirtyFrame=true;
  return true;
}
export function cancelWorkshopDrag(st){
  const w=st.city?.workshop,d=st.drag;
  if(!w||!d?.mode?.startsWith("wk-"))return;
  if(d.mode==="wk-draft"){w.points=d.points;refreshPlot(w);}
  if(d.mode==="wk-land"){
    w.map=JSON.parse(d.before);w.landVersion++;w.brushPoint=null;
  }
  w.selected=d.old;st.drag=null;st.dioramaLoadedSig="";st.dirtyFrame=true;
}
function landMove(st,w,d,surf,sx,sy){
  // Use the unedited surface for the whole gesture to avoid a ridge chasing
  // the cursor as the hit point rises toward the camera.
  const p=brushHit(w,st.dioramaCam,sx,sy,d?.initial);
  surf.style.cursor=p?"crosshair":"grab";
  w.brushPoint=p;
  if(d&&p){
    if(d.sample)w.level=round(ground(w.map,p.x,p.z),.1);
    else dab(st,w,d,p);
    d.moved=true;
  }
  const out=st.host?.querySelector("[data-wpos]");
  if(out)out.textContent=p?"Высота "+round(ground(w.map,p.x,p.z),.1)+"   ·   X "+round(p.x,.1)+"   Z "+round(p.z,.1):"За краем карты";
  st.dirtyFrame=true;
  return true;
}
function placeAt(st,x,y){
  if(!st.city.workshop.edit){
    const tag=st.dioramaLabelBoxes?.find(b=>x>=b.x1&&x<=b.x2&&y>=b.y1&&y<=b.y2);
    if(tag&&st.dioramaData.nodes.some(n=>n.id===tag.id&&!n.scenery))return tag.id;
  }
  return pickWorkshop(st.dioramaCam,st.dioramaData,x,y);
}
export function down(st,ev,surf,sx,sy){
  const w=st.city.workshop;
  if(tacticalDown(st,ev,surf,sx,sy))return true;
  if(!w||ev.button!==0||ev.shiftKey)return false;
  if(w.edit&&w.tool==="draft"){
    const base=snapped(w,st.dioramaCam,sx,sy);
    if(!base)return true;
    st.drag={mode:"wk-draft",sx,sy,old:w.selected.slice(),points:w.points.slice()};
    w.cursor=plotPoint(w,base);addPoint(w,w.cursor);
    surf.setPointerCapture?.(ev.pointerId);
    st.dirtyFrame=true;return true;
  }
  if(w.edit&&w.tool==="terrain"&&beginLand(st,w,ev,surf,sx,sy))return true;
  const id=placeAt(st,sx,sy),n=w.map.nodes.find(n=>n.id===id);
  let mode="wk-select";
  if(w.edit){
    if((ev.ctrlKey||ev.metaKey)&&!n)mode="wk-box";
    else if(w.tool==="pan")mode="dio-pan";
    else if(w.tool==="place")mode="wk-place";
    else if(w.tool==="erase")mode="wk-erase";
    else if(w.tool==="link")mode="wk-link";
    else if(n&&!ev.ctrlKey&&!ev.metaKey&&w.tool!=="select")mode="wk-transform";
    else if(!n)mode="wk-orbit";
  }else if(!n)mode="wk-orbit";
  const old=w.selected.slice();
  if(mode==="wk-transform"&&!w.selected.includes(id))select(w,n,false,ev.altKey);
  const plane=mode==="wk-transform"?n.y:undefined;
  st.drag={mode,sx,sy,lastX:sx,lastY:sy,moved:false,id,old,plane,multi:ev.ctrlKey||ev.metaKey,alt:ev.altKey,
    base:snapped(w,st.dioramaCam,sx,sy,plane),orig:mode==="wk-transform"?structuredClone(activeNodes(w)):null};
  surf.setPointerCapture?.(ev.pointerId);
  return true;
}
export function move(st,ev,surf,sx,sy){
  const w=st.city.workshop,d=st.drag,c=st.dioramaCam;
  if(tacticalMove(st,ev,surf,sx,sy))return true;
  if(!w||(d&&!d.mode.startsWith("wk-")))return false;
  if(w.edit&&w.tool==="terrain"&&(!d||d.mode==="wk-land"))return landMove(st,w,d,surf,sx,sy);
  const p=snapped(w,c,sx,sy,d?.plane);
  if(w.edit&&w.tool==="draft"){
    surf.style.cursor="crosshair";w.cursor=plotPoint(w,p);
    if(d?.mode==="wk-draft"&&(w.plot.kind==="marks"||w.plot.kind==="build"&&!["building","street","utility"].includes(w.plot.mode)))addPoint(w,w.cursor,true);
    st.dirtyFrame=true;return true;
  }
  if(w.edit&&p){
    const output=st.host.querySelector("[data-wpos]");
    if(output)output.textContent="X "+p.x+"　Y "+placeY(w,p.x,p.z)+"　Z "+p.z;
  }
  if(!d){
    if(w.edit&&w.tool==="place")ghost(st,w,p);
    const id=w.tool==="place"?"":placeAt(st,sx,sy);
    surf.style.cursor=w.tool==="place"||w.tool==="link"?"crosshair":id?"pointer":"grab";
    if(id===st.dioramaHovId&&w.tool!=="place")return true;
    w.hovered=st.dioramaHovId=id;
  }else{
    const dx=sx-d.sx,dy=sy-d.sy;
    if(!d.moved&&Math.hypot(dx,dy)<4)return true;
    d.moved=true;
    if(d.mode==="wk-box"){
      let box=st.host.querySelector(".wk-marquee");
      if(!box){box=document.createElement("div");box.className="wk-marquee";st.host.querySelector(".ww-stage")?.append(box);}
      Object.assign(box.style,{left:Math.min(d.sx,sx)+"px",top:Math.min(d.sy,sy)+"px",width:Math.abs(dx)+"px",height:Math.abs(dy)+"px"});
    }
    if(d.mode==="wk-orbit"||d.mode==="wk-select"){
      if(c.plan)c.panByPixels(sx-d.lastX,sy-d.lastY);
      else c.orbitByPixels(sx-d.lastX,sy-d.lastY);
    }
    if(d.mode==="wk-place"){
      ghost(st,w,p);
      if(w.line&&d.base&&p){
        const dx=p.x-d.base.x,dz=p.z-d.base.z;
        if(w.ghost){w.ghost.lineStart=d.base;w.ghost.rotationY-=Math.atan2(dz,dx);}
        const output=st.host.querySelector("[data-wpos]");
        if(output)output.textContent="Ряд · "+Math.max(1,Math.round(Math.hypot(dx,dz)/(w.spacing||assets.get(w.asset).width*w.scale)))+" шт.";
      }
    }
    if(d.mode==="wk-transform"){
      const nodes=structuredClone(d.orig);
      let q={};
      if(d.alt||ev.altKey)q.dy=round(-dy*c.dist/c.vh,w.snap?w.map.grid:.01);
      else if(w.tool==="rotate")q.yaw=rad(round(dx*.65,w.snap?15:1));
      else if(w.tool==="scale")q.scale=Math.exp((dx-dy)/140);
      else if(p&&d.base){q.dx=p.x-d.base.x;q.dz=p.z-d.base.z;}
      transform(nodes,q);
      if(w.grounded&&(q.dx||q.dz))nodes.forEach((v,i)=>{const a=d.orig[i];v.y=round(v.y+ground(w.map,v.x,v.z)-ground(w.map,a.x,a.z));});
      d.result=nodes;
      for(const node of nodes){
        const v=st.dioramaData.nodes.find(o=>o.id===node.id);
        if(!v)continue;
        Object.assign(v,node);st.diorama?.syncNodeTransform(node.id);
      }
    }
    d.lastX=sx;d.lastY=sy;
  }
  st.dirtyFrame=true;
  return true;
}
export function up(st,ev,d,rect,redraw){
  const w=st.city.workshop;
  if(!w||!d.mode.startsWith("wk-"))return false;
  if(d.mode==="wk-draft"){refreshPlot(w);redraw();return true;}
  const m=w.map,before=d.before??JSON.stringify(m);
  const n=m.nodes.find(n=>n.id===d.id);
  try{
    if(w.edit&&d.mode==="wk-land"){
      if(d.sample)w.brush="flatten";
      else if(Number.isFinite(ev.clientX)&&Number.isFinite(ev.clientY)){
        const p=brushHit(w,st.dioramaCam,ev.clientX-rect.left,ev.clientY-rect.top,d.initial);
        if(p)dab(st,w,d,p);
      }
    }else if(w.edit&&d.mode==="wk-box"){
      st.host.querySelector(".wk-marquee")?.remove();
      if(d.moved)boxSelect(w,st,d);else w.selected=[];
    }else if(!w.edit||d.mode==="wk-select"||d.mode==="wk-orbit"){
      if(d.moved)return true;
      select(w,n,d.multi,d.alt);
      if(!w.edit&&n)target(st,n.id);
    }else if(d.mode==="wk-place"){
      const p=snapped(w,st.dioramaCam,ev.clientX-rect.left,ev.clientY-rect.top);
      if(p)stamp(w,w.line&&d.base?d.base:p,w.line?p:null);
      w.ghost=null;
    }else if(d.mode==="wk-transform"){
      if(d.result)for(const o of d.result)Object.assign(m.nodes.find(n=>n.id===o.id),o);
      else select(w,n,false,d.alt);
    }else if(n&&d.mode==="wk-link"){
      if(!w.from||w.from===n.id)w.from=n.id;
      else {
        const id=uid();
        m.links.push({id,type:w.linkType,fromId:w.from,toId:n.id,label:"",oneway:false,hidden:false,closed:false,gmOnly:false,knownTo:[]});
        w.edge=id;w.from="";
      }
    }else if(n&&d.mode==="wk-erase"){
      if(n.locked||m.layers.find(l=>l.id===n.layerId)?.locked)throw Error("Объект заблокирован.");
      select(w,n,false,true);deleteNodes(w);
    }
    guard(w);track(st,before,d.old);
  }catch(err){
    w.map=JSON.parse(before);w.selected=d.old;st.dioramaLoadedSig="";ui.notifications?.warn(err.message);
  }
  redraw();return true;
}
