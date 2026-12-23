import { fieldAt,floorAt,traverseField } from "./walking.mjs";
import { ground,hitLand,onLand } from "./terrain.mjs";
import { pickWorkshop,workshopPoint,workshopBounds } from "./viewport.mjs";

const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
export const travelKeys=new Set(["KeyW","KeyS","KeyD","KeyA","ArrowUp","ArrowDown","ArrowRight","ArrowLeft"]);
export const reducedMotion=()=>globalThis.document?.documentElement?.classList.contains("wh-anim-off")||globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

export function cityEntrance(parent){
  return parent?.districtMaps?.find(m=>m.districtEntry);
}

// A single smooth trackpad impulse should not push the camera through a door.
export function edgeGesture(u,id,delta,now){
  if(!id||!delta){u.edgeWheel=null;return false;}
  let s=u.edgeWheel;
  if(!s||s.id!==id||now-s.at>950)s=u.edgeWheel={id,ticks:0,sum:0};
  s.at=now;s.sum+=Math.min(135,Math.abs(delta));s.ticks++;
  if(s.ticks<3||s.sum<205)return false;
  u.edgeWheel=null;
  return true;
}

export function zoomPoint(cam,data,x,y){
  const m=data.workshopMap;
  const id=pickWorkshop(cam,data,x,y);
  const object=id&&data.nodes.find(n=>n.id===id);
  if(!cam.plan&&object){
    const box=workshopBounds(object);
    if(box.top-box.low>1.5){
      const p=cam.intersectCameraPlane(x,y,box.cx??object.x,box.center,box.cz??object.z);
      return {x:p[0],y:clamp(p[1],box.low,box.top),z:p[2],object};
    }
  }
  const p=hitLand(cam,m,x,y)||workshopPoint(cam,x,y,0);
  if(!p||Math.abs(p.x)>m.width*.55||Math.abs(p.z)>m.depth*.55)return null;
  return {x:p.x,y:ground(m,p.x,p.z)+.9,z:p.z,object};
}

export function flyEntrance(st,{pose,street=false,immediate=false}={}){
  const c=st.dioramaCam,m=st.dioramaData.workshopMap;
  const start=pose||m.entryView||{tx:0,ty:ground(m,0,0)+3,tz:0,yaw:.14,pitch:.42,dist:Math.max(14,.56*Math.max(m.width,m.depth))};
  let view=start;
  if(street){
    const z=m.districtEntry&&m.width>=240?47*m.depth/320:0;
    const yaw=start.yaw;
    view={tx:-Math.sin(yaw)*2,ty:ground(m,0,z)+1.85,tz:z-Math.cos(yaw)*2,yaw,pitch:-.067,dist:2};
  }
  if(immediate||reducedMotion())c.jumpTo(view);
  else c.flyTo(view,street?.8:1.04);
  st.dirtyFrame=true;
}

// Only the free camera follows the surface. The editor must be able to work below it.
export function travel(st,dt){
  const w=st.city?.workshop,c=st.dioramaCam;
  if(!w||w.edit||!c?.workshop)return;
  const m=st.dioramaData.workshopMap;
  if(!m)return;
  const keys=w.held;
  const walking=!c.plan&&c.dist<=4.2;
  const {active,power}=walking?fieldAt(m,c.eye):{};
  if(!active)w.crossed="";
  if(walking&&!c.fly&&traverseField(w,c,active,reducedMotion())){st.dirtyFrame=true;return;}
  if(c.fly&&w.crossed)return;
  if(keys?.size&&!st.drag){
    const f=Number(keys.has("KeyW")||keys.has("ArrowUp"))-Number(keys.has("KeyS")||keys.has("ArrowDown"));
    const r=Number(keys.has("KeyD")||keys.has("ArrowRight"))-Number(keys.has("KeyA")||keys.has("ArrowLeft"));
    const field=active?.kind==="gravity"?1+power*.85:active?.kind==="storm"?1-power*.58:1;
    const a=field*clamp(c.dist*.8,7,90)*(w.fast?2.7:1)*dt/(Math.hypot(f,r)||1);
    const co=c.plan?1:Math.cos(c.yaw),si=c.plan?0:Math.sin(c.yaw);
    c.fly=null;c.autoRotate=false;c.zoomAnchor=null;
    const x=clamp(c.tx+(r*co-f*si)*a,-m.width*.5,m.width*.5);
    const z=clamp(c.tz-(r*si+f*co)*a,-m.depth*.5,m.depth*.5);
    if(walking){
      const [ex,ey,ez]=c.eye;
      const base=floorAt(st.dioramaData,ex,ez,ey-1.72);
      const next=floorAt(st.dioramaData,ex+x-c.tx,ez+z-c.tz,base);
      c.ty+=next-base;
      if(active?.kind==="reverse")c.ty+=Math.min(power*3*dt,Math.max(0,active.y+active.radius*.8-ey));
    }else if(!c.plan&&m.base!=="void")c.ty+=ground(m,x,z)-ground(m,c.tx,c.tz);
    c.tx=x;c.tz=z;c.updateMatrices();st.dirtyFrame=true;
  }
  if(!c.plan&&m.expansive&&!c.fly&&onLand(m,c.eye[0],c.eye[2])){
    const limit=ground(m,c.eye[0],c.eye[2])+1.54;
    if(limit>c.eye[1]){c.ty+=limit-c.eye[1];c.updateMatrices();}
  }
}
