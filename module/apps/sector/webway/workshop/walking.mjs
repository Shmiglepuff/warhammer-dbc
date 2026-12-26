import { deckProfiles, insideRim } from "./gravity.mjs";
import { tiltedDeckY } from "./tilt.mjs";
import { CATALOG } from "./catalog.mjs";
import { ground, onLand } from "./terrain.mjs";

const decks=new Map(CATALOG.filter(p=>/^(road|crossing|stairs|plaza|bridge)(-|$)/.test(p.id)).map(p=>[p.id,p]));
const index=new WeakMap();

// All walking surfaces share the same local axes as the placement matrix.
// The bridge rail and the void between the two arches are not walking surfaces.
export function deckY(n,x,z){
  const size=decks.get(n.kitId);
  if(!size||n.inverted||n.scenery)return null;
  if(n.tiltX||n.tiltZ)return tiltedDeckY(n,size,x,z);
  const dx=x-n.x,dz=z-n.z,s=n.scale||1,r=n.rotationY||0,c=Math.cos(r),sn=Math.sin(r);
  const u=(c*dx-sn*dz)/(size.width*s*(n.scaleX||1));
  const v=(sn*dx+c*dz)/(size.depth*s*(n.scaleZ||1));
  if(Math.abs(u)>.501||Math.abs(v)>.501)return null;
  const rim=deckProfiles.get(n.kitId);
  if(rim&&!insideRim(rim,2*u,2*v))return null;
  const height=n.kitId.startsWith("stairs")?3*Math.min(1,Math.max(0,.5-v)):
    n.kitId.startsWith("bridge")?.895:size.height*(rim?1:.9);
  return n.y+s*(n.scaleY||1)*height;
}

export function decksAt(data,x,z){
  const m=data.workshopMap,result=onLand(m,x,z)?[ground(m,x,z)]:[];
  let list=index.get(data);
  if(!list) {
    list=(data.nodes||m.nodes||[]).filter(n=>decks.has(n.kitId)&&!n.scenery);
    index.set(data,list);
  }
  for(const n of list){
    const y=deckY(n,x,z);
    if(y!=null)result.push(y);
  }
  return result.sort((a,b)=>a-b);
}
export function floorAt(data,x,z,previous) {
  const values=decksAt(data,x,z);
  if(!values.length)return previous;
  let best=values[0];
  for(const v of values)if(Math.abs(v-previous)<Math.abs(best-previous)+.32)best=v;
  // Don't pull a low camera to the upper deck when it passes over a hole.
  return Math.abs(best-previous)>3.6?previous:best;
}
// Hide only overhead construction above the camera's focus. The same
// clipping plane drives the shadow pass. Manual sections always take priority.
export function followSection(st) {
  const d=st.dioramaData,w=st.city?.workshop,c=st.dioramaCam,m=d?.workshopMap;
  if(!w||!m||!c)return;
  let next=w.cut||null;
  if(!next&&w.reveal&&!c.plan&&c.dist<120&&c.eye[1]>c.ty+2.1) {
    const roof=decksAt(d,c.tx,c.tz).find(y=>y>c.ty+2&&y<c.eye[1]+.5);
    if(roof!=null)next={axis:"y",level:Math.max(c.ty+1.6,roof-1.08),side:1};
  }
  if(m.cut?.axis!==next?.axis||m.cut?.level!==next?.level||m.cut?.side!==next?.side){
    m.cut=next;
    if(st.diorama)st.diorama._refreshShadows=true;
  }
}
export function changeDeck(st,delta,immediate=false) {
  const c=st.dioramaCam;
  if(c.plan)return;
  const [x,y,z]=c.eye,here=y-1.72;
  const values=decksAt(st.dioramaData,x,z);
  const next=delta>0?values.find(n=>n>here+.74):values.reverse().find(n=>n<here-.74);
  const to={...c.pose(),ty:c.ty+(next==null?delta*4:next-here)};
  if(immediate)c.jumpTo(to);
  else c.flyTo(to,.47);
  st.dirtyFrame=true;
}
export function influence(zone,eye){
  const dist=Math.hypot(zone.x-eye[0],zone.y-eye[1],zone.z-eye[2]);
  return Math.max(0,Math.min(1,(1-dist/zone.radius)*1.6))*zone.strength;
}
export function fieldAt(map,eye){
  let active=null,power=0;
  for(const z of map.zones||[]){
    if(!["gate","lift","maze","mirror","gravity","dark","storm","reverse"].includes(z.kind))continue;
    const strength=influence(z,eye);
    if(strength>power){active=z;power=strength;}
  }
  return {active,power};
}
export function traverseField(w,c,zone,immediate) {
  if(!zone||!["gate","lift","maze","mirror"].includes(zone.kind)){
    w.crossed="";return false;
  }
  if(w.crossed)return false;
  w.crossed=zone.id;
  const target=zone.target,look=zone.heading*Math.PI/180;
  const yaw=zone.kind==="mirror"?2*look-c.yaw:look+c.yaw;
  const dist=c.dist*Math.cos(c.pitch);
  const pose={...c.pose(),tx:target.x-Math.sin(yaw)*dist,ty:target.y+1.72-Math.sin(c.pitch)*c.dist,
    tz:target.z-Math.cos(yaw)*dist,yaw};
  if(zone.kind==="lift"&&!immediate)c.flyTo(pose,.98);
  else c.jumpTo(pose);
  return true;
}
