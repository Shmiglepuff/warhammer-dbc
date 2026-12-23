import { CATALOG } from "./catalog.mjs";
import { cityBounds } from "../diorama/commorragh-assets.mjs";
import { projectMaps } from "./data.mjs";
import { layerActive, phaseFor, skyFor } from "./district-data.mjs";
import { tiltedBounds, tiltedMatrix } from "./tilt.mjs";

const pieces=new Map(CATALOG.map(p=>[p.id,p]));
const {abs,min,max,hypot,sin,cos,PI}=Math;
const frames=new WeakMap();
const open=/^(portal|gate)(-\d+)?$/;
const paving=/^(road|bridge|stairs|plaza|canal|crossing)(-|$)/;
const spired=/^(kabal-tower|cathedral|shrine|coven-spire|archon-palace|watch|obelisk|mast|pillar)(-|$)/;
const glows=/^(lamp|brazier|portal)(-|$)/;
const palette={
  city:["#131728","#83706a","#291f29","#192031","#595664","#f6bc83"],
  mist:["#08141d","#919f9b","#263842","#16232a","#5b6d79","#b1ffed"],
  void:["#060519","#523b68","#201727","#100f21","#4f4264","#d7adeb"],
  blood:["#270d19","#ca644b","#371823","#24121a","#75423c","#ffc184"]
};

function bounds(n){
  const kit=pieces.get(n.kitId),city=kit?null:cityBounds(n);
  if(kit&&(n.tiltX||n.tiltZ)){
    const b=tiltedBounds(n,kit);
    return {x:b.cx,z:b.cz,w:b.w,d:b.d,y:b.low,h:b.top-b.low};
  }
  const s=n.scale||1;
  const w=(kit?kit.width*s:city?city.radius*2:5*s)*(n.scaleX||1);
  const d=(kit?kit.depth*s:city?city.radius*2:5*s)*(n.scaleZ||1);
  const h=(kit?kit.height*s:city?city.top-city.low:8*s)*(n.scaleY||1);
  const y=city?n.y+(city.low-n.y)*(n.scaleY||1):n.y-(n.inverted?h:0);
  return {x:n.x,z:n.z,w,d,h,y};
}

// Only the active destination is inspected. No object names, notes, scene
// IDs, hyperlinks, other maps or buffers are retained in the render record.
export function portalTarget(parent,w,map,nodes){
  const id=w.selected?.at(-1);
  if(!id||w.exporting)return null;
  const door=nodes.find(n=>n.id===id);
  if(!door?.targetMapId||!open.test(door.kitId)||["gate-2","gate-6"].includes(door.kitId)||door.damage>=65)return null;
  const dest=door.targetMapId===map.id?map:parent.districtMaps?.find(m=>m.id===door.targetMapId);
  if(!dest)return null;
  const user=globalThis.game?.user;
  let visible,sky,sun;
  if(user?.isGM&&!w.preview){
    const phase=phaseFor(dest,parent),opts=skyFor(dest,phase);
    const layers=new Set(dest.layers.filter(l=>layerActive(l,phase)).map(l=>l.id));
    visible=dest.nodes.filter(n=>layers.has(n.layerId));
    sky=opts.sky||dest.sky;
    sun=opts.sunColor||dest.sunColor;
  }else{
    const [pub]=projectMaps([dest],{parent,userId:w.preview?"":user?.id||""});
    if(!pub)return null;
    visible=pub.nodes;
    sky=pub.sky;sun=pub.sunColor;
  }
  const arrival=door.targetNodeId&&visible.find(n=>n.id===door.targetNodeId);
  if(door.targetNodeId&&!arrival)return null;
  const view=dest.entryView;
  const x=arrival?.x??view?.tx??0,y=arrival?.y??view?.ty??0,z=arrival?.z??view?.tz??0;
  const yaw=arrival?.rotationY??view?.yaw??.26,c=cos(yaw),s=sin(yaw);
  const radius=max(12,min(90,max(dest.width,dest.depth)*.32));
  const silhouettes=[];
  for(const n of visible){
    const shape=bounds(n),dx=shape.x-x,dz=shape.z-z;
    const u=dx*c-dz*s,v=dx*s+dz*c;
    const reach=radius+max(shape.w,shape.d)*.5;
    if(abs(u)>reach||v>reach||v< -reach*1.6)continue;
    const kind=paving.test(n.kitId)?"deck":glows.test(n.kitId)?"light":
      !n.kitId||spired.test(n.kitId)?"spire":"block";
    const angle=(n.rotationY||0)-yaw;
    silhouettes.push({u,v,angle,y:shape.y-y,w:shape.w,d:shape.d,h:shape.h,kind,
      inverted:!!n.inverted,score:(shape.w+shape.d)*(shape.h+1)/(1+hypot(u,v)/radius)});
  }
  // The destination may contain hundreds of small individual bolts and
  // lamps. Preserve the strongest silhouettes, then paint far to near.
  silhouettes.sort((a,b)=>b.score-a.score);
  silhouettes.length=min(silhouettes.length,200);
  silhouettes.sort((a,b)=>a.v-b.v);
  return {id,sky,sun,radius,silhouettes};
}

function paint(ctx,view){
  const [zenith,glow,floor,shade,rim,light]=palette[view.sky]||palette.city;
  const sun=/^#[0-9a-f]{6}$/i.test(view.sun)?view.sun:light;
  const sky=ctx.createLinearGradient(0,0,0,512);
  for(const [p,col] of [[0,zenith],[.31,glow],[.54,floor],[1,zenith]])sky.addColorStop(p,col);
  ctx.fillStyle=sky;ctx.fillRect(0,0,512,512);
  const disk=ctx.createRadialGradient(315,124,18,315,124,121);
  disk.addColorStop(0,sun+"dc");disk.addColorStop(.24,sun+"42");disk.addColorStop(1,sun+"00");
  ctx.fillStyle=disk;ctx.fillRect(180,0,280,254);
  ctx.beginPath();ctx.arc(315,124,18,0,2*PI);ctx.fillStyle=sun;ctx.fill();
  const path=(pts,fill,stroke)=>{
    ctx.beginPath();ctx.moveTo(...pts[0]);
    for(let i=1;i<pts.length;i++)ctx.lineTo(...pts[i]);
    ctx.closePath();ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
  };
  const k=260/view.radius;
  for(const n of view.silhouettes){
    const {w,d,h,angle,u,v,y}=n,c=cos(angle),s=sin(angle);
    const project=(a,b,q)=>[256+k*(u+c*a+s*b),319+k*((v-s*a+c*b)*.39-(y+q)*.92)];
    const corners=[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]];
    const top=corners.map(([a,b])=>project(a,b,h));
    const bottom=corners.map(([a,b])=>project(a,b,0));
    const [x0,y0]=project(0,0,0),[x1,y1]=project(0,0,h);
    const haze=max(.23,min(1,.79+v/view.radius*.45));
    ctx.globalAlpha=haze;
    ctx.lineWidth=.9;
    if(n.kind==="deck"){
      path(top,rim,sun+"6a");
      continue;
    }
    if(n.kind==="light"){
      ctx.fillStyle=light;
      ctx.fillRect(x1-1.6,y1-1.6,3.2,3.2);
      continue;
    }
    const spike=n.kind==="spire";
    const silhouette=(spike?.48:.76)*hypot(w*c,d*s)*k;
    const t=n.inverted?y0:y1,b=n.inverted?y1:y0,cap=spike?t+(b-t)*.36:t;
    const l=x0-silhouette,r=x0+silhouette;
    const tip=[x1,t];
    path([[l,b],[l,cap],tip,[r,cap],[r,b]],shade,rim);
    path([tip,[x1,b],[r,b],[r,cap]],rim,shade);
    if(!n.inverted&&!spike)path(top,rim,sun+"60");
    if(spike){
      for(const side of [-1,1]){
        const x=x0+side*.81*silhouette;
        path([[x-.16*silhouette,b],[x,t+(b-t)*.15],[x+.16*silhouette,b]],shade,rim);
      }
    }
    ctx.fillStyle=light;
    for(let i=0;i<min(6,Math.floor(abs(cap-b)/6));i++){
      ctx.fillRect(x0-silhouette*.52,cap+Math.sign(b-cap)*(4+i*5),max(1.1,silhouette*.09),2.1);
    }
    if(n.inverted)path(bottom,shade,rim);
  }
  ctx.globalAlpha=1;
  const edge=ctx.createRadialGradient(256,252,116,256,252,265);
  edge.addColorStop(0,zenith+"00");edge.addColorStop(1,zenith+"dc");
  ctx.fillStyle=edge;ctx.fillRect(0,0,512,512);
}

// The preview is composited on the overlay, so check the eye ray against
// intervening structural footprints before drawing through an occluded gate.
function occluded(data,door,eye,mid){
  const dx=mid.x-eye[0],dy=mid.y-eye[1],dz=mid.z-eye[2];
  for(const n of data.nodes){
    if(n===door||n.scenery||paving.test(n.kitId)||open.test(n.kitId))continue;
    const b=bounds(n);
    if(b.h<1.6)continue;
    const c=cos(n.rotationY),s=sin(n.rotationY),ox=eye[0]-b.x,oz=eye[2]-b.z;
    let start=.001,end=.995;
    for(const [p,d,r] of [[c*ox-s*oz,c*dx-s*dz,b.w*.4],[s*ox+c*oz,s*dx+c*dz,b.d*.4],[eye[1]-b.y-b.h*.5,dy,b.h*.5]]){
      if(abs(d)<1e-8){if(abs(p)>r)end=-1;continue;}
      const a=(-r-p)/d,z=(r-p)/d;
      start=max(start,min(a,z));end=min(end,max(a,z));
      if(start>end)break;
    }
    if(start<=end)return true;
  }
  return false;
}

/** Project the aperture itself, including non-uniform scale, yaw and a flipped
 * lintel. An offscreen miniature is composed once, never a second WebGL scene. */
export function portalWindow(ctx,cam,data,state){
  const view=data.portal,w=state.workshop||state.city?.workshop;
  if(!view||cam.plan||w?.exporting||w?.selected?.at(-1)!==view.id)return false;
  const door=data.nodes.find(n=>n.id===view.id);
  if(!door)return false;
  const portal=door.kitId.startsWith("portal");
  const basis=tiltedMatrix(door,new Float32Array(16));
  const point=(x,y)=>cam.projectWorld(door.x+basis[0]*x+basis[4]*y,door.y+basis[1]*x+basis[5]*y,door.z+basis[2]*x+basis[6]*y);
  const mid={x:door.x+3.87*basis[4],y:door.y+3.87*basis[5],z:door.z+3.87*basis[6]};
  const cut=data.workshopMap?.cut;
  if(cut&&cut.side*(mid[cut.axis]-cut.level)>0)return false;
  const center=point(0,3.87);
  if(!center.visible||center.scale*door.scale*door.scaleY<2.4)return false;
  const ring=[];
  if(portal){
    for(let i=0;i<48;i++)ring.push(point(2.4*cos(2*PI*i/48),3.87+2.78*sin(2*PI*i/48)));
  }else{
    for(const side of [-1,1]){
      for(let j=0;j<=16;j++){
        const t=side<0?j/16:1-j/16;
        if(side<0&&j===0)ring.push(point(-2.27,.28));
        ring.push(point(side*2.27*(1-t*t),3.99+3.83*t));
        if(side>0&&j===16)ring.push(point(2.27,.28));
      }
    }
  }
  if(ring.some(p=>!(p.depth>.12)))return false;
  const xs=ring.map(p=>p.x),ys=ring.map(p=>p.y);
  const x=min(...xs),y=min(...ys),width=max(...xs)-x,height=max(...ys)-y;
  if(width<12||height<15||width>cam.vw*3||height>cam.vh*3||occluded(data,door,cam.eye,mid))return false;
  let frame=frames.get(view);
  if(!frame){
    frame=globalThis.document?.createElement("canvas");
    if(!frame)return false;
    frame.width=frame.height=512;
    const buffer=frame.getContext("2d");
    if(!buffer)return false;
    paint(buffer,view);
    frames.set(view,frame);
  }
  ctx.save();
  ctx.beginPath();ctx.moveTo(ring[0].x,ring[0].y);
  for(const p of ring.slice(1))ctx.lineTo(p.x,p.y);
  ctx.closePath();ctx.clip();ctx.shadowBlur=0;ctx.globalAlpha=.95;
  ctx.drawImage(frame,x,y,width,height);
  ctx.lineWidth=min(4,max(1,width/120));
  ctx.strokeStyle=(palette[view.sky]||palette.city)[5]+"ab";ctx.stroke();
  ctx.restore();
  return true;
}
