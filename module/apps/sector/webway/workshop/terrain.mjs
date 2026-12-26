import { platformHeight } from "./platform-placement.mjs";
// Heights belong to vertices, openings to the cell with its NW corner there.
// The GPU surface and mouse picks share the NE–SW diagonal.
export const SIDE = 65;
export const COUNT = SIDE ** 2;
const steps = SIDE - 1;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const tenth = v => Math.round(clamp(v, -80, 80) * 10) / 10 || 0;
const at = (x,z) => z * SIDE + x;
const cell = x => clamp(Math.floor(x),0,steps-1);
const toU = (x,span) => (x / span + .5) * steps;
const fromU = (u,span) => (u / steps - .5) * span;

export function plainTerrain(seed=1) {
  return { heights:Array(COUNT).fill(0), paint:Array(COUNT).fill(0), seed, fringe:true };
}

export function readTerrain(t,strict=false) {
  if (t===undefined || t===null) return null;
  const valid = Array.isArray(t.heights) && Array.isArray(t.paint) &&
    t.heights.length===COUNT && t.paint.length===COUNT &&
    Number.isInteger(t.seed) && t.seed>=0 && t.seed<=2147483647 && typeof t.fringe==="boolean";
  if (valid) {
    for(let i=0;i<COUNT;i++){
      const h=t.heights[i],m=t.paint[i];
      if(!Number.isFinite(h)||Math.abs(h)>80||!Number.isInteger(m)||m<0||m>5){
        if(strict) throw Error("Выход за границы высот или материалов рельефа.");
        return null;
      }
    }
    if(!strict||Object.keys(t).every(k=>["heights","paint","seed","fringe"].includes(k)))
      return {heights:t.heights.map(tenth),paint:t.paint.slice(),seed:t.seed,fringe:t.fringe};
  }
  if(strict) throw Error("Проверьте размер и формат карты высот.");
  return null;
}

function sample(h,u,v){
  const i=cell(u),j=cell(v), k=at(i,j),a=u-i,b=v-j;
  if(a+b<=1) return h[k]*(1-a-b)+h[k+1]*a+h[k+SIDE]*b;
  return h[k+SIDE+1]*(a+b-1)+h[k+1]*(1-b)+h[k+SIDE]*(1-a);
}
export function ground(map,x,z){
  if(!map?.terrain || map.base==="void" || Math.abs(x)>map.width/2 || Math.abs(z)>map.depth/2) return 0;
  return sample(map.terrain.heights,toU(x,map.width),toU(z,map.depth));
}
export function placeY(w,x,z){
  if(!w.grounded)return w.plane;
  const surface=w.map.base==="void"?platformHeight(w,x,z):null;
  return Math.round((w.plane+(surface??ground(w.map,x,z)))*1000)/1000;
}
export function onLand(map,x,z){
  if(map.base==="void" || Math.abs(x)>map.width/2 || Math.abs(z)>map.depth/2)return false;
  return map.terrain?.paint[at(cell(toU(x,map.width)),cell(toU(z,map.depth)))]!==5;
}
export function settle(nodes,previous,next){
  for(const n of nodes){
    const shift=ground(next,n.x,n.z)-ground(previous,n.x,n.z);
    if(shift) n.y=Math.round((n.y+shift)*1000)/1000;
  }
}

// March the analytic grid crossings in front-to-back order. Also intersect the
// hidden floor beneath a hole for fill strokes and elevated bridges.
export function hitLand(cam,map,sx,sy,offset=0){
  if(!map?.terrain||map.base==="void"||cam.plan||!cam.rayDir||!cam.eye)return null;
  const [dx,dy,dz]=cam.rayDir(sx,sy),[ox,oy,oz]=cam.eye;
  const u=toU(ox,map.width),v=toU(oz,map.depth),du=dx*steps/map.width,dv=dz*steps/map.depth;
  let start=0,end=Infinity;
  for(const [a,d,lo,hi] of [[u,du,0,steps],[v,dv,0,steps],[oy,dy,offset-80,offset+80]]){
    if(Math.abs(d)<1e-10){if(a<lo||a>hi)return null;continue;}
    const t0=(lo-a)/d,t1=(hi-a)/d;
    start=Math.max(start,Math.min(t0,t1));end=Math.min(end,Math.max(t0,t1));
    if(start>end)return null;
  }
  if(!Number.isFinite(end))return null;
  const stops=[end];
  for(const [x,step] of [[u,du],[v,dv],[u+v,du+dv]]){
    const a=x+step*start,b=x+step*end;
    for(let i=Math.floor(Math.min(a,b))+1;i<Math.max(a,b);i++){
      const t=(i-x)/step;
      if(t>start&&t<end)stops.push(t);
    }
  }
  stops.sort((a,b)=>a-b);
  const gap=t=>oy+t*dy-offset-sample(map.terrain.heights,u+t*du,v+t*dv);
  let prev=gap(start);
  for(const stop of stops){
    const val=gap(stop);
    if(prev>=-1e-6&&val<=1e-6){
      const t=start+clamp(prev/(prev-val||1),0,1)*(stop-start);
      return {x:ox+t*dx,z:oz+t*dz};
    }
    prev=val;start=stop;
  }
  return null;
}

export function startStroke(w,p,invert=false){
  const base=w.map.terrain||plainTerrain();
  return {source:base,mask:new Float32Array(COUNT),point:p,
    tool:invert&&w.brush==="raise"?"lower":invert&&w.brush==="lower"?"raise":w.brush};
}

function blur(h,i,j){
  let sum=0,weight=0;
  for(let dj=-2;dj<=2;dj++) for(let di=-2;di<=2;di++){
    const w=(3-Math.abs(di))*(3-Math.abs(dj));
    sum+=w*h[at(clamp(i+di,0,64),clamp(j+dj,0,64))];weight+=w;
  }
  return sum/weight;
}
// Keep the strongest falloff per vertex. A single drag gives the same
// displacement regardless of frame rate, mouse polling or number of events.
export function stroke(w,d,p){
  const map=w.map,{width,depth}=map,{source,mask,tool,point}=d;
  const hard=tool==="cut"||tool==="restore"||tool==="paint";
  const r=Math.max(w.radius,Math.hypot(width,depth)/128+.0001);
  const dx=p.x-point.x,dz=p.z-point.z,len=dx*dx+dz*dz;
  const ix=Math.max(0,Math.floor(toU(Math.min(p.x,point.x)-r,width)));
  const iz=Math.max(0,Math.floor(toU(Math.min(p.z,point.z)-r,depth)));
  const ex=Math.min(hard?63:64,Math.ceil(toU(Math.max(p.x,point.x)+r,width)));
  const ez=Math.min(hard?63:64,Math.ceil(toU(Math.max(p.z,point.z)+r,depth)));
  let changed=false;
  for(let j=iz;j<=ez;j++)for(let i=ix;i<=ex;i++){
    const x=fromU(i+(hard?.5:0),width)-point.x,z=fromU(j+(hard?.5:0),depth)-point.z;
    const t=len?clamp((x*dx+z*dz)/len,0,1):0, ax=Math.abs(x-dx*t),az=Math.abs(z-dz*t);
    const dist=(w.brushShape==="square"?Math.max(ax,az):Math.hypot(ax,az))/r;
    if(dist>1)continue;
    const q=hard||!w.feather?1:clamp((1-dist)/w.feather,0,1);
    const weight=q*q*(3-2*q), idx=at(i,j);
    if(weight<=mask[idx])continue;
    mask[idx]=weight;
    const h=source.heights[idx];
    let value;
    if(hard)value=tool==="cut"?5:tool==="restore"?0:w.coating;
    else if(tool==="flatten")value=tenth(h+(w.level-h)*weight);
    else if(tool==="smooth")value=tenth(h+(blur(source.heights,i,j)-h)*weight);
    else value=tenth(h+(tool==="lower"?-1:1)*w.power*weight);
    const key=hard?"paint":"heights";
    if(value===((map.terrain||source)[key][idx]))continue;
    if(!map.terrain||map.terrain===source)map.terrain=structuredClone(source);
    map.terrain[key][idx]=value;
    changed=true;
  }
  d.point=p;
  if(changed)w.landVersion++;
  return changed;
}
