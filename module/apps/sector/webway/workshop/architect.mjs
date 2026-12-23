import { MAP_LIMITS, validateMap } from "./data.mjs";
import { placeY, ground, onLand } from "./terrain.mjs";
import { assets, piece, clamp, round, uid, isLocked } from "./model.mjs";
import { workshopBounds } from "./viewport.mjs";
import { families, quarters } from "./quarters.mjs";
import { layerActive } from "./district-data.mjs";

export const ARCH_STYLES=Object.entries(quarters).map(([id,q])=>[id,q.name]);
export const ARCH_MODES=[
  ["street","Улица по точкам"],["building","Здание по контуру"],
  ["slum","Трущобы"],["market","Торговые ряды"],["damage","Разрушения"],
  ["utility","Трубы и кабели"],["wealth","Роскошь"],["coven","Наросты ковена"],
  ["decor","Уличные детали"],["lights","Освещение"]
];
const {sin,cos,hypot,atan2,PI,min,max,abs,ceil}=Math;
const supports=/^(road|plaza|crossing|bridge|stairs|canal)(-|$)/;
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z);
const side=(a,b,p)=>(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
const along=({a,dx,dz},u,v=0)=>({x:a.x+dx*u-dz*v,z:a.z+dz*u+dx*v});
const edges=ps=>ps.slice(1).map((b,i)=>{
  const a=ps[i],len=distance(a,b),dx=(b.x-a.x)/len,dz=(b.z-a.z)/len;
  return {a,b,len,dx,dz,angle:-atan2(dz,dx)};
});
const toLine=(p,e)=>distance(p,along(e,clamp((p.x-e.a.x)*e.dx+(p.z-e.a.z)*e.dz,0,e.len)));
function randomSource(seed){
  let state=2166136261;
  for(const s of String(seed))state=Math.imul(state^s.codePointAt(0),16777619);
  return ()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
}
function writable(w){
  const layer=w.map.layers.find(l=>l.id===w.layer);
  if(!w.edit||w.preview||!layer?.visible||layer.locked)throw Error("Покажите и разблокируйте рабочий слой в редакторе.");
}
// Points clicked on the terrain need no adjustment. If a GM subsequently
// lifts a control point, interpolate its offset over the nearest span. This
// also works across a courtyard when the plane has been raised by hand.
function elevations(w,path,closed){
  const raw=p=>placeY(w,p.x,p.z);
  if(!path.some(p=>abs(p.lift)>.001))return raw;
  const line=edges(closed?[...path,path[0]]:path);
  return p=>{
    let best=Infinity,offset=path[0].lift;
    for(const edge of line){
      const {a,b,dx,dz,len}=edge;
      const u=clamp((p.x-a.x)*dx+(p.z-a.z)*dz,0,len);
      const d=distance(p,along(edge,u));
      if(d<best){best=d;offset=a.lift+(b.lift-a.lift)*u/len;}
    }
    return raw(p)+offset;
  };
}

// Footprints are checked on both local axes of both rectangles. Keep an
// otherwise free space underneath a viaduct usable by the decoration brushes.
function footprint(n){
  const b=workshopBounds(n);
  return {x:b.cx??n.x,z:b.cz??n.z,w:b.w/2,d:b.d/2,c:cos(n.rotationY),s:sin(n.rotationY),y:b.low,h:b.top};
}
function intersects(a,b){
  if(a.h<=b.y+.03||b.h<=a.y+.03)return false;
  const x=b.x-a.x,z=b.z-a.z;
  const c=abs(a.c*b.c+a.s*b.s),s=abs(a.c*b.s-a.s*b.c);
  return abs(x*a.c-z*a.s)<a.w+c*b.w+s*b.d+.12&&abs(x*a.s+z*a.c)<a.d+s*b.w+c*b.d+.12&&
    abs(x*b.c-z*b.s)<b.w+c*a.w+s*a.d+.12&&abs(x*b.s+z*b.c)<b.d+s*a.w+c*a.d+.12;
}

// A plan is ephemeral: no writes to the map, selection, terrain or history.
// The same nodes shown in the preview are committed in a single undo step.
export function planArchitecture(w,points,options={}){
  writable(w);
  const {mode="street",style=w.map.style||"kabal",seed=1}=options;
  if(!Object.hasOwn(quarters,style)||!ARCH_MODES.some(([id])=>mode===id))throw Error("Выберите инструмент и стиль застройки.");
  const read=(key,fallback,a,b)=>clamp(Number.isFinite(options[key])?options[key]:fallback,a,b);
  const width=read("width",7,3,24),floors=Math.round(read("floors",2,1,6)),density=read("density",1,0,1);
  const path=[];
  if(!Array.isArray(points)||points.length>256)throw Error("Используйте до 256 точек в одном чертеже.");
  for(const p of points){
    if(!p||![p.x,p.z].every(v=>Number.isFinite(v)&&abs(v)<=1000))throw Error("Проверьте координаты чертежа.");
    if(p.y!=null&&(!Number.isFinite(p.y)||abs(p.y)>1000))throw Error("Проверьте высоту точки.");
    if(!path.length||distance(p,path.at(-1))>=.25){
      const lift=p.y==null?0:p.y-placeY(w,p.x,p.z);
      path.push({x:p.x,z:p.z,lift});
    }
  }
  if(mode==="building"&&path.length>1&&distance(path.at(-1),path[0])<.25)path.pop();
  const map=w.map,q=quarters[style],nodes=[],changes=[];
  const plan={nodes,changes,mapId:map.id,layerId:w.layer};
  if(path.length<(mode==="building"?3:["street","utility"].includes(mode)?2:1))return plan;
  const groupId=uid(),random=randomSource(seed),pick=items=>items[Math.floor(random()*items.length)];
  const skin=key=>families.has(key)?pick(families.get(key)):key;
  const level=elevations(w,path,mode==="building");
  const solid=p=>!w.grounded||onLand(map,p.x,p.z);
  const inside=p=>abs(p.x)<=map.width/2&&abs(p.z)<=map.depth/2;
  // A barricade belonging to a future assault should not reserve space on
  // the market square while the GM is decorating an ordinary trading day.
  const when=map.layers.find(l=>l.id===w.layer).when;
  const phase=when&&when!=="always"?when:map.phase||"normal";
  const layers=new Set(map.layers.filter(l=>layerActive(l,phase)).map(l=>l.id));
  const occupied=map.nodes.filter(n=>layers.has(n.layerId)&&!supports.test(n.kitId)).map(footprint);
  const add=(id,p,y,yaw=0,scale=1,axes={},free=false)=>{
    const n=piece(id,w.layer,p.x,y,p.z,yaw,round(clamp(scale,.05,12)));
    if(max(abs(n.x),abs(n.y),abs(n.z))>1000)throw Error("Часть застройки выходит за границы координат.");
    for(const k of ["scaleX","scaleY","scaleZ"])if(axes[k]!=null)n[k]=round(clamp(axes[k],.1,12));
    n.tint=q.tint;
    n.groupId=groupId;
    const box=footprint(n);
    if(free&&(!inside(p)||occupied.some(b=>intersects(b,box))))return null;
    if(nodes.length+map.nodes.length>=MAP_LIMITS.nodes)throw Error("Не хватает места на карте. Сократите путь, этажность или плотность.");
    if(!supports.test(id))occupied.push(box);
    nodes.push(n);
    return n;
  };
  const work={w,map,style,q,path,width,floors,density,random,pick,skin,level,solid,add,changes};
  if(mode==="building")buildCourt(work);
  else if(mode==="street"||mode==="utility")buildStreet(work,mode==="utility");
  else scatter(work,mode);
  return plan;
}

export function applyArchitecture(w,plan){
  writable(w);
  if(!plan||plan.layerId!==w.layer||plan.mapId!==w.map.id)throw Error("Обновите чертёж на текущем слое.");
  const {nodes,changes}=plan;
  if(!nodes.length&&!changes.length)throw Error("Нет свободного места для застройки или недостаточно точек.");
  const source=new Map(w.map.nodes.map(n=>[n.id,n]));
  for(const patch of changes){
    const old=source.get(patch.id);
    if(!old||old.layerId!==w.layer||isLocked(w.map,old))throw Error("Объект изменён или заблокирован. Обновите чертёж.");
  }
  const edits=new Map(changes.map(n=>[n.id,n]));
  const next=w.map.nodes.map(n=>edits.has(n.id)?{...n,...edits.get(n.id)}:n).concat(nodes);
  validateMap({...w.map,nodes:next});
  w.map.nodes=next;
  w.selected=[...edits.keys(),...nodes.map(n=>n.id)];
}

function buildStreet({map,q,path,width,floors,density,random,pick,skin,level,solid,add},utility){
  const line=edges(path),turns=[];
  // The kit origin sits on the underside. Tilting about local Z shifts
  // the top edge along the road, so move the origin back by that amount.
  const rail=(id,e,u,length,a,b,offset,datum,thickness,cross)=>{
    const tilt=atan2(b-a,length);
    const p=along(e,u+datum*sin(tilt));
    const size=hypot(length,b-a)/assets.get(id).width;
    if(size>12)throw Error("Перепад слишком велик. Добавьте промежуточную точку на склоне.");
    const n=add(id,p,(a+b)*.5+offset-datum*cos(tilt),e.angle,1,{scaleX:size,scaleY:thickness,scaleZ:cross});
    if(abs(tilt)>.0001)n.tiltZ=round(tilt*180/PI);
  };
  const roadbed=(e,u,length,a,b)=>{
    const p=along(e,u),rise=b-a;
    const span=!onLand(map,p.x,p.z)||!solid(along(e,u-length/2))||!solid(along(e,u+length/2))||
      level(p)>ground(map,p.x,p.z)+2;
    // A ridge can be missed if only the ends of the plate are sampled.
    // Refine sharp crests, but keep a bridge over a hole intact.
    const mid=level(p);
    if(!span&&length>1.8&&abs(mid-(a+b)/2)>.19){
      roadbed(e,u-length/4,length/2,a,mid);
      roadbed(e,u+length/4,length/2,mid,b);
    }else if(abs(rise)>.31){
      const flights=ceil(abs(rise)/36);
      if(flights>1&&length/flights<.6)throw Error("Слишком крутой подъём. Продлите участок улицы.");
      const yaw=atan2(-e.dx,-e.dz)+(rise<0?PI:0);
      for(let j=0;j<flights;j++)add(abs(rise)<length*.32?"stairs-4":"stairs-3",
        along(e,u+length*((j+.5)/flights-.5)),min(a,b)+abs(rise)*(rise<0?flights-j-1:j)/flights+.074,
        yaw,1,{scaleX:width/4,scaleY:abs(rise)/(3*flights),scaleZ:length/(6*flights)});
    }else{
      rail(span?q.bridge:q.road,e,u,length,a,b,.074,span?.895:.18,1,width/4);
    }
    return span;
  };
  // Reserve a square junction at each corner. Keep short bends usable
  // without overlapping an entire run of neighbouring road plates.
  for(let i=1;i<path.length-1;i++){
    const p=path[i],a=line[i-1],b=line[i];
    const span=min(width,.82*a.len,.82*b.len);
    if(utility){
      add(skin("pump"),p,level(p),a.angle,clamp(width/8,.55,1.3));
    }else if(span>.8){
      turns[i]=span*.39;
      add("crossing-3",p,level(p)-.08,a.angle,1,{scaleX:width/8,scaleZ:width/8});
    }
  }
  for(const [index,e] of line.entries()){
    const start=turns[index]||0,end=e.len-(turns[index+1]||0);
    const steps=max(1,Math.round((end-start)/(utility?6:9)));
    const length=(end-start)/steps;
    for(let i=0;i<steps;i++){
      const u=start+(i+.5)*length;
      const left=along(e,u-length/2),right=along(e,u+length/2);
      const a=turns[index]&&i===0?level(e.a):level(left);
      const b=turns[index+1]&&i===steps-1?level(e.b):level(right);
      if(utility){
        const id=pick(["pipe","pipe-2","pipe-3","pipe-6"]);
        const size=clamp(width/8,.45,1.7);
        rail(id,e,u,length,a,b,.72*size,.72*size,size,size);
        if(i%3===0&&random()<density){
          const point=along(e,u,size*2.35);
          if(solid(point))add(skin("pump"),point,level(point),e.angle,.8,{},true);
        }
        continue;
      }
      if(roadbed(e,u,length,a,b))continue;
      for(const s of [-1,1]){
        if(random()>=density)continue;
        const yaw=e.angle+(s<0?0:PI),id=skin(pick(q.house)),kit=assets.get(id);
        const scale=min(1.27,length*.8/kit.width);
        if(scale<.4)continue;
        const normal=width/2+2.3+scale*kit.depth/2;
        const lot=along(e,u,s*normal),lamp=along(e,u-length*.29,s*(width/2+.63));
        const clear=(p,r)=>solid(p)&&line.every(edge=>toLine(p,edge)>width/2+r);
        if(clear(lot,scale*min(kit.width,kit.depth)*.48)){
          add(id,lot,level(lot),yaw,scale,{scaleY:clamp(floors*3.6/(kit.height*scale),.65,2.1)},true);
        }
        if(clear(lamp,.36)){
          add(i%3===2?q.flag:q.lamp,lamp,level(lamp),yaw,.94,{},true);
        }
      }
    }
  }
}

function perimeter(path){
  const loop=edges([...path,path[0]]);
  const area=loop.reduce((sum,{a,b})=>sum+a.x*b.z-a.z*b.x,0)*.5;
  for(const [i,e] of loop.entries()){
    if(e.len<1.6)throw Error("Оставьте не менее 1,6 м между углами.");
    for(let j=i+2;j<loop.length;j++){
      if(i===0&&j===loop.length-1)continue;
      const {a,b}=loop[j];
      if(max(min(a.x,b.x),min(e.a.x,e.b.x))>min(max(a.x,b.x),max(e.a.x,e.b.x))||
         max(min(a.z,b.z),min(e.a.z,e.b.z))>min(max(a.z,b.z),max(e.a.z,e.b.z)))continue;
      if(side(e.a,e.b,a)*side(e.a,e.b,b)<=0&&side(a,b,e.a)*side(a,b,e.b)<=0)
        throw Error("Контур пересекает себя. Переставьте угол.");
    }
  }
  if(abs(area)<10)throw Error("Нужен контур площадью от 10 м².");
  return {loop,out:area<0?1:-1};
}

// An average of vertices may lie outside a concave lot. Find a large
// inscribed footprint, keeping the tower well clear of the courtyard walls.
function sanctuary(loop,path){
  const xs=path.map(p=>p.x),zs=path.map(p=>p.z),x=min(...xs),z=min(...zs);
  const w=max(...xs)-x,d=max(...zs)-z;
  let best={clearance:0};
  for(let i=1;i<12;i++)for(let j=1;j<12;j++){
    const p={x:x+w*i/12,z:z+d*j/12};
    let inside=false;
    for(const {a,b} of loop)if((a.z>p.z)!==(b.z>p.z)&&
      p.x<a.x+(b.x-a.x)*(p.z-a.z)/(b.z-a.z))inside=!inside;
    if(!inside)continue;
    const clearance=min(...loop.map(e=>toLine(p,e)));
    if(clearance>best.clearance)best={...p,clearance};
  }
  return best;
}

function buildCourt({q,path,width,floors,density,random,skin,level,add}){
  const {loop,out}=perimeter(path);
  const main=loop.reduce((m,e)=>e.len>m.len?e:m);
  const p=sanctuary(loop,path);
  const storey=3.7,roof=storey*floors,bay=clamp(width,4,12);
  const footprint=loop.flatMap(e=>Array.from({length:ceil(e.len/3)},(_,i)=>along(e,i*3)));
  const datum=max(...footprint.map(level));
  if(datum-min(...footprint.map(level))>36)throw Error("Перепад превышает 36 м. Выровняйте фундамент или задайте общую высоту.");
  const gateFloors=min(floors,2);
  for(const e of loop){
    const yaw=e.angle+(out<0?PI:0);
    const count=Math.max(1,Math.round(e.len/bay));
    // Odd bay count keeps the portcullis on the centreline of the entrance.
    const bays=e===main&&count%2===0?count+1:count,len=e.len/bays;
    for(let i=0;i<bays;i++){
      const gate=e===main&&i===(bays-1)/2;
      const u=(i+.5)*len,mid=along(e,u),base=level(mid),fall=datum-base;
      if(fall>.27)add("wall-5",mid,base-.11,yaw,1,{scaleX:len/8,scaleZ:1.55,scaleY:(fall+.2)/3.2});
      if(gate){
        const door=add(q.gate,mid,datum,yaw,1,{scaleX:len/assets.get(q.gate).width,scaleY:storey*gateFloors/8.9});
        door.name="Вход · "+q.avenue;
        const apron=along(e,u,out*3.1),drop=datum-level(apron);
        if(drop>.32&&drop<=36)add("stairs-3",apron,level(apron),yaw,1,{scaleX:len*.19,scaleY:drop/3});
      }
      for(let f=gate?gateFloors:0;f<floors;f++){
        const wall=add(f===floors-1?q.wall:"wall-4",mid,datum+storey*f,yaw,1,{scaleX:len/8,scaleY:storey/3});
        wall.name="Ярус "+(f+1)+" · "+wall.name;
      }
      if(!gate&&random()<density){
        const pos=along(e,u,out*.79);
        add(i%2?q.lamp:q.flag,pos,datum+roof*.38,yaw,.83);
        const sill=along(e,u,out*.38);
        add("road-7",sill,datum+roof*.38-.17,yaw,1,{scaleX:len/8,scaleZ:.32});
      }
    }
    const corner=add(q.pillar,e.a,level(e.a),yaw,1,{scaleY:(roof+datum-level(e.a)+.75)/7});
    const gauge=clamp(e.len/7,.49,1.16);
    corner.scaleX=corner.scaleZ=round(gauge);
    if(random()<density){
      add(skin("obelisk"),e.a,datum+roof-.36,yaw,.58*gauge);
    }
  }
  if(p.clearance>=2.4){
    const id=skin(q.tower),kit=assets.get(id);
    const s=min(2,(p.clearance-1.6)*1.8/hypot(kit.width,kit.depth));
    if(s>=.31){
      const yaw=main.angle+(out<0?PI:0),foot=level(p);
      add(id,p,foot,yaw,s,{scaleY:clamp((roof+max(4,p.clearance)+datum-foot)/(s*kit.height),.95,4)});
    }
  }
}

const brush={
  slum:{families:["shack","shack","tenement","stall","factory"],step:4.7},
  market:{families:["stall","stall","crate","barrel","cage"],step:3.1},
  damage:{families:["rubble","rubble","barricade"],step:3.5},
  wealth:{families:["obelisk","altar","banner","fountain"],step:4},
  coven:{families:["growth","growth","tank","pump","rack"],step:3},
  decor:{step:2.7},
  lights:{step:5}
};
function scatter({w,map,q,path,width,density,random,pick,skin,level,solid,add,changes},mode){
  if(!density)return;
  const spec=brush[mode],r=width/2,line=edges(path);
  const distanceToStroke=p=>line.length?min(...line.map(e=>toLine(p,e))):distance(p,path[0]);
  if(mode==="damage"){
    // Keep ownership, links, notes, labels and explicit model overrides.
    // Only the active, unlocked layer can be altered by this brush.
    for(const n of map.nodes){
      if(n.layerId!==w.layer||isLocked(map,n)||n.glbFile)continue;
      const d=distanceToStroke(n);
      if(d>r||abs(n.y-level(n))>r)continue;
      const damage=min(100,(n.damage||0)+Math.round((1-.54*d/r)*density*92));
      if(damage<=(n.damage||0))continue;
      const patch={id:n.id,damage,tint:damage>=70?"#76665d":"#a88a7a"};
      if(damage>=70&&/^wall(-|$)/.test(n.kitId))patch.kitId="wall-7";
      if(damage>=70&&/^(shack|tenement|watch|bazaar|factory|clinic|shrine)(-|$)/.test(n.kitId)){
        patch.kitId=skin("ruin");
      }
      changes.push(patch);
    }
  }
  const step=spec.step/max(.32,Math.sqrt(density));
  let attempts=0;
  function stamp(p,yaw){
    if(++attempts>6000)throw Error("Сократите длину или ширину мазка.");
    if(!solid(p))return;
    const id=mode==="lights"?q.lamp:skin(pick(spec.families||q.wares.concat(["barrel","crate","banner"])));
    const size=.76+random()*.32;
    const angle=yaw+(random()-.5)*(mode==="market"?.09:mode==="damage"?PI:.41);
    const n=add(id,p,level(p),angle,size,{},true);
    if(n&&mode==="wealth")n.tint="#ffdf91";
    if(n&&mode==="damage")n.tint="#8e7665";
  }
  if(!line.length){
    stamp(path[0],0);
    for(let ring=1;ring*step<=r+.18*step;ring++){
      const count=Math.floor(2*PI*ring),offset=random()*PI;
      for(let i=0;i<count;i++){
        const a=i/count*2*PI+offset;
        stamp({x:path[0].x+sin(a)*ring*step,z:path[0].z+cos(a)*ring*step},a+PI);
      }
    }
    return;
  }
  for(const e of line){
    const rows=max(1,Math.floor(width/step)),cols=max(1,Math.round(e.len/step));
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      const u=(i+.5)*e.len/cols,v=(j-(rows-1)*.5)*step;
      const jitter=mode==="market"||mode==="lights"?0:(random()-.5)*step*.31;
      stamp(along(e,u,v+jitter),e.angle+(v>0?PI:0));
    }
  }
}
