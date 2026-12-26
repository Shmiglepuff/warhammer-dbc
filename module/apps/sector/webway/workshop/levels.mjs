import { lowerDeck } from "./gravity.mjs";
import { cityBounds } from "../diorama/commorragh-assets.mjs";
import { workshopBounds } from "./viewport.mjs";
import { reducedMotion } from "./navigation.mjs";

// Camera bookmarks live only in this atlas session. A player preview, an
// editor and a player never share coordinates, map objects, or selections.
const slot=(w,plan)=>(w.lower?2:0)+(plan?1:0);
function bookmark(st){
  const w=st.city.workshop,c=st.dioramaCam;
  (w.views??=[])[slot(w,c.plan)]=c.fly?.to??c.pose();
}
function key(st,w){
  const u=st.city;
  return JSON.stringify([st.atlasId,u.district,w.generated?"":w.map.id,w.map.width,w.map.depth,
    !!st.asPlayer,u.user,globalThis.game?.user?.id]);
}
export function keepVisit(st){
  const u=st.city,w=u.workshop;
  if(!w?.roam||w.tactics||w.preview||w.edit||w.cut)return;
  bookmark(st);
  const visits=u.visits??=new Map(),id=key(st,w);
  visits.delete(id);
  visits.set(id,{views:w.views,lower:!!w.lower,plan:!!u.plan});
  if(visits.size>16)visits.delete(visits.keys().next().value);
}
export function recallVisit(st,w){
  const saved=st.city.visits?.get(key(st,w));
  if(!saved)return;
  w.views=saved.views.slice();w.lower=saved.lower;
  st.city.plan=saved.plan;
}

function soften(st){
  if(reducedMotion())return;
  for(const canvas of st.host?.querySelectorAll?.(".ww-dio-gl, .ww-ov2d")||[]){
    for(const a of canvas.getAnimations?.()||[])if(a.id==="cc-tier")a.cancel();
    canvas.animate?.([{opacity:.32},{opacity:1}],{id:"cc-tier",duration:320,easing:"ease-out"});
  }
}

// Fit visible geometry, including the undersides of hanging platforms.
// The plan uses X/Z only. In perspective the near side needs extra space.
export function tierFrame(c,nodes){
  const decks=nodes.filter(lowerDeck),points=[];
  const lower=decks.length&&nodes.every(n=>n.scenery||n.layerId===decks[0].layerId);
  for(const n of nodes){
    // Deep foundations can continue into shadow. Frame the occupied decks.
    if(n.scenery||lower&&n.inverted)continue;
    const b=workshopBounds(n);
    const r=b.radius;
    for(const x of [-r,r])for(const z of [-r,r])for(const y of [b.low,b.top])
      points.push([(b.cx??n.x)+x,y,(b.cz??n.z)+z]);
  }
  if(!points.length)return c.pose();
  const center=points[0].map((_,k)=>{
    let a=Infinity,b=-Infinity;
    for(const p of points){a=Math.min(a,p[k]);b=Math.max(b,p[k]);}
    return (a+b)*.5;
  });
  const [tx,ty,tz]=center,pitch=.53;
  // A slight orbit can separate neighbouring galleries along the sightline.
  let yaw=c.yaw,score=-Infinity;
  if(lower&&!c.plan&&decks.length>1&&decks.length<=12)for(const turn of [0,.28,-.28,.56,-.56,.84,-.84]){
    const a=c.yaw+turn;
    let gap=Infinity;
    for(const n of decks)for(const other of decks)if(n!==other){
      const offset=(n.x-other.x)*Math.cos(a)-(n.z-other.z)*Math.sin(a);
      gap=Math.min(gap,Math.abs(offset)/((n.scale+other.scale)*16));
    }
    const value=Math.min(1.7,gap)-Math.abs(turn)*.48;
    if(value>score){score=value;yaw=a;}
  }
  const co=Math.cos(yaw),si=Math.sin(yaw),a=Math.cos(pitch),b=Math.sin(pitch);
  let dist=12;
  for(const [x,y,z] of points){
    const dx=x-tx,dy=y-ty,dz=z-tz,depth=dx*si+dz*co;
    const u=c.plan?dx:dx*co-dz*si,v=c.plan?-dz:dy*a-depth*b;
    const front=c.plan?0:dy*b+depth*a;
    dist=Math.max(dist,Math.max(Math.abs(u)*c.vh/c.vw,Math.abs(v))*1.12/c.tanHalfY+front);
  }
  return {tx,ty,tz,yaw,pitch,dist};
}
export function currentView(st){
  const c=st.dioramaCam,w=st.city.workshop;
  return w.views?.[slot(w,c.plan)];
}
export function switchView(st,refresh,id){
  const u=st.city,w=u.workshop,c=st.dioramaCam;
  const plan=id==="plan",lower=id==="lower";
  if(!plan&&(w.edit||w.tactics||w.cut||!!w.lower===lower||!st.dioramaData.nodes.some(lowerDeck)))return;
  bookmark(st);
  if(plan){u.plan=!u.plan;c.setPlan(u.plan);}
  else{w.lower=lower;w.selected=[];w.crossed="";}
  st.dioramaHovId=w.hovered="";st.dioramaLabelBoxes=[];u.edgeWheel=null;
  refresh();
  const target=currentView(st)??(w.lower||u.plan?tierFrame(c,st.dioramaData.nodes):w.map.entryView);
  if(!target)c.fitWorkshop(w.map);
  else if(reducedMotion())c.jumpTo(target);
  else c.flyTo(target,plan?.45:.76);
  st.dirtyFrame=true;
  soften(st);
}

// The city's landmark and its district counterpart are at different
// scales. Use the same silhouette to connect the two coordinate spaces.
export function approach(st,parent,to){
  if(reducedMotion())return;
  const c=st.dioramaCam,m=st.dioramaData.workshopMap;
  const landmark=st.dioramaData.nodes.find(n=>!n.kitId&&n.archetype===parent.archetype&&!n.scenery);
  if(landmark&&!c.plan){
    const b=workshopBounds(landmark);
    c.jumpTo({tx:landmark.x,ty:b.center,tz:landmark.z,yaw:to.yaw,pitch:.34,
      dist:Math.max(b.radius*4,(b.top-b.low)*1.95)});
  }else c.jumpTo({...to,dist:Math.min(c.maxDist,Math.max(to.dist*1.22,m.width*.36))});
  soften(st);
}
export function returnToCity(st,back,parent){
  const c=st.dioramaCam,b=parent&&cityBounds(parent);
  c.setWorkshop?.(false);c.setPlan(back.plan);
  if(!b||reducedMotion()){c.jumpTo(back.pose);return;}
  c.jumpTo({...back.pose,tx:parent.x,ty:b.center,tz:parent.z,
    dist:Math.min(back.pose.dist,Math.max(b.radius*4,(b.top-b.low)*1.95))});
  c.flyTo(back.pose,.78,{arc:true});
  soften(st);
}
