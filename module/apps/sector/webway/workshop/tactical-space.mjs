import { deckY } from "./walking.mjs";

// Foundry coordinates are pixels down the page. A workshop point is in metres,
// +Y up, with (0,0) at the centre of the plan. Include any padding added later.
export const SCOPE="warhammer-dbc";
export const metadata=doc=>doc?.flags?.[SCOPE]?.commorragh;
export const marked=values=>({[SCOPE]:{commorragh:values}});
export const defaultLevel="defaultLevel0000";
export const neat=n=>Math.round(n*100)/100 || 0;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export function sceneSpace(map,scene){
  const origin=scene.dimensions?.sceneRect;
  const left=origin?.x??0,top=origin?.y??0;
  const width=origin?.width??scene.width,height=origin?.height??scene.height;
  const sx=width/map.width,sz=height/map.depth;
  return {
    left,top,width,height,sx,sz,
    world:({x,y,elevation=0})=>({x:(x-left-width/2)/sx,z:(y-top-height/2)/sz,y:elevation}),
    pixel:({x,z,y=0})=>({x:left+width/2+x*sx,y:top+height/2+z*sz,elevation:y}),
    inside:(x,y,w=0,h=0)=>x>=left&&y>=top&&x+w<=left+width&&y+h<=top+height
  };
}

export const levelId=level=>level?.id??level?._id;
export const altitude=level=>metadata(level)?.floor??level?.elevation?.base??level?.elevation?.bottom??0;
export const included=(doc,id)=>!doc.levels?.size&&!doc.levels?.length ||
  (doc.levels.has?.(id)??doc.levels.includes(id));

// Decks and stair landings identify usable grades. Group paving seams, favour
// well connected grades, and avoid one separate level for every terrain sample.
export function battleLevels(map,multiple=true){
  const count=new Map([[0,Infinity]]);
  const vote=(height,weight)=>{
    const y=Math.round(height*2)/2;
    count.set(y,(count.get(y)||0)+weight);
  };
  if(multiple)for(const n of map.nodes){
    if(n.inverted||Math.abs(n.x)>map.width/2||Math.abs(n.z)>map.depth/2)continue;
    const k=n.kitId.replace(/-\d+$/,""),sy=n.scale*n.scaleY;
    if(k==="stairs"){
      vote(n.y,4); vote(n.y+sy*3,4);
    }else{
      const y=deckY(n,n.x,n.z);
      if(y!=null)vote(y,k==="bridge"?3:1);
    }
  }
  const floors=[];
  for(const [height] of Array.from(count).sort((a,b)=>b[1]-a[1]||a[0]-b[0])){
    if(floors.every(f=>Math.abs(f-height)>=2.5))floors.push(height);
    if(floors.length===6)break;
  }
  floors.sort((a,b)=>a-b);
  const levels=floors.map((floor,i)=>({
    _id:floor===0?defaultLevel:"streetLevel"+String(i).padStart(5,"0"),
    name:floor===0?"Улица":(floor>0?"Верхний ярус +":"Нижний ярус ")+floor+" м",
    sort:(i+1)*1000, elevation:{bottom:floor,top:floors[i+1]??floor+Math.max(20,...map.nodes.map(n=>n.y-floor+8))},
    flags:marked({floor})
  }));
  return levels.sort((a,b)=>Number(b._id===defaultLevel)-Number(a._id===defaultLevel));
}

export function nearestLevel(levels,alt){
  return levels.reduce((a,b)=>Math.abs(alt-altitude(b))<Math.abs(alt-altitude(a))?b:a);
}

// The preview filter and the baked background use the same metre cut. A
// billboard sitting on the floor above must not cover an underpass.
export function cutoff(level){
  const top=level.elevation.top;
  return Number.isFinite(top)?top-1.1:1001;
}
export function floorMap(map,level){
  const top=cutoff(level);
  const nodes=map.nodes.filter(n=>n.y<=top);
  const ids=new Set(nodes.map(n=>n.id));
  const links=map.links.filter(l=>ids.has(l.fromId)&&ids.has(l.toId));
  return {...map,nodes,links};
}

// Clip before rounding. Clamping endpoints independently creates a phantom wall
// along the map edge for diagonal pieces extending beyond the playable area.
export function clipWall(a,b,{width,height}){
  let start=0,end=1;
  for(const [origin,delta,max] of [[a.x,b.x-a.x,width],[a.y,b.y-a.y,height]]){
    if(Math.abs(delta)<1e-8){
      if(origin<0||origin>max)return null;
      continue;
    }
    const p=-origin/delta,q=(max-origin)/delta;
    start=Math.max(start,Math.min(p,q));end=Math.min(end,Math.max(p,q));
    if(start>=end)return null;
  }
  const point=t=>[Math.round(a.x+(b.x-a.x)*t)||0,Math.round(a.y+(b.y-a.y)*t)||0];
  const [x0,y0]=point(start),[x1,y1]=point(end);
  if(x0===x1&&y0===y1)return null;
  return x0>x1||x0===x1&&y0>y1?[x1,y1,x0,y0]:[x0,y0,x1,y1];
}

// Ray segments are in canvas pixels horizontally, metres vertically.
// Estimates describe cover only. Foundry owns movement and actual detection.
export function traceShot(a,b,scene,space,{eye=1.6,target=1.3,level}={}){
  const dx=b.x-a.x,dy=b.y-a.y,dh=b.elevation-a.elevation;
  const distance=neat(Math.hypot(dx/space.sx,dy/space.sz,dh));
  let cover="",barrier=null,nearest=Infinity;
  for(const wall of scene.walls){
    if(wall.door&&wall.ds===1)continue;
    const meta=metadata(wall);
    if(meta?.breached||wall.door===2&&!globalThis.game?.user?.isGM)continue;
    if(!meta&&(!included(wall,level)||!wall.sight))continue;
    const [x,y,x2,y2]=wall.c,ex=x2-x,ey=y2-y;
    const det=dx*ey-dy*ex;
    if(Math.abs(det)<1e-7)continue;
    const t=((x-a.x)*ey-(y-a.y)*ex)/det;
    const u=((x-a.x)*dy-(y-a.y)*dx)/det;
    if(t<=0||t>=1||u<0||u>1)continue;
    const z=a.elevation+eye+(dh+target-eye)*t;
    if(meta&&(z<meta.bottom-.15||z>meta.top+.3))continue;
    if(!wall.sight&&!meta?.cover)continue;
    if(meta?.cover||wall.sight===10||meta&&z>meta.top){
      cover=cover||"Укрытие";
    }else if(t<nearest){
      cover="Преграда";barrier=wall.id;nearest=t;
    }
  }
  return {distance,delta:neat(dh),cover:cover||"Прямая линия",barrier};
}

export function hazardData(space,point,radius,id,{trap=false,name="Опасность",hidden=false}={}){
  const r=clamp(Number(radius)||2,.25,60);
  return {name,color:trap?"#da7644":"#c4482f",levels:[id],hidden,
    elevation:{bottom:neat(point.elevation-.35),top:neat(point.elevation+2.5)},
    shapes:[{type:"circle",x:Math.round(point.x),y:Math.round(point.y),radius:r*Math.min(space.sx,space.sz)}],
    flags:marked({kind:trap?"trap":"hazard"}),
    behaviors:[
      {type:"displayScrollingText",name:"Предупреждение",system:{events:["tokenAnimateIn"],text:name,visibility:hidden?0:1,color:"#ffc289"}},
      ...(trap?[{type:"pauseGame",name:"Остановить игрока",system:{once:true}}]:[])
    ]};
}
