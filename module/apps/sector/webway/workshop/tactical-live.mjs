import { metadata, altitude, included, sceneSpace, traceShot, neat } from "./tactical-space.mjs";
import { decksAt } from "./walking.mjs";

// A small tactical site created from an individual building also carries mapId.
// It does not have the same metric transform as a full district export.
export function linked(scene,t){
  const m=metadata(scene);
  if(!m||m.nodeId||m.siteId||m.atlasId!==t.atlas||m.mapId!==t.map||m.districtId&&m.districtId!==t.district)return false;
  return globalThis.game?.user?.isGM||Boolean(scene.active&&scene.isView);
}

export function visibleToken(doc,level,gm){
  if(doc.level!==level)return false;
  if(gm)return true;
  const token=doc.object;
  return Boolean(!doc.hidden&&!doc.isSecret&&token?.visible&&!token.detectionFilter);
}
export function tokenName(doc,gm){
  if(!doc)return "";
  return gm||doc.isOwner||doc.object?.nameplate?.visible ? doc.name : "Фигура";
}
export const controllable=doc=>Boolean(doc?.isOwner&&doc.canUserModify?.(game.user,"update")&&!doc.locked);

export function liveView(w){
  const t=w?.tactics,canvas=globalThis.canvas;
  const scene=canvas?.scene,level=canvas?.level;
  if(!t||!canvas?.ready||!level||t.scene!==scene?.id||!linked(scene,t)||w.preview||t.map!==w.map.id)return null;
  const gm=Boolean(game.user.isGM);
  if(!gm&&scene.availableLevels&&!scene.availableLevels.has(level))return null;
  const space=sceneSpace(w.map,scene),tokens=scene.tokens.filter(doc=>visibleToken(doc,level.id,gm));
  const selected=tokens.find(doc=>doc.id===t.token),target=tokens.find(doc=>doc.id===t.target);
  const a=selected?.getCenterPoint(),b=target?.getCenterPoint()??(t.point&&t.point.level===level.id?t.point:null);
  return {scene,level,gm,t,tokens,space,selected,target,a,b};
}

export function measure(live,b=live.b){
  if(!live.a||!b)return null;
  const {scene,space,a,level,selected,target}=live;
  const eye=(selected.depth||1)*scene.grid.distance*.8;
  const aim=(target?.depth||1)*scene.grid.distance*.65;
  return traceShot(a,b,scene,space,{level:level.id,eye,target:aim});
}

export function visiblePoint(live,p){
  return live.gm||!live.scene.tokenVision||Boolean(globalThis.canvas?.visibility?.testVisibility(p,{tolerance:0}));
}
export function canMove(live){
  return controllable(live.selected)&&(live.gm||!game.paused);
}

// Visual changes live on the projected copies and disappear on leaving combat.
// Never reveal a dynamic door state beyond the player's field of view.
export function tacticalOverrides(live){
  const out=new Map(),{scene,level}=live;
  for(const wall of scene.walls){
    const meta=metadata(wall);
    if(!meta?.pieceId||!included(wall,level.id)||!meta.breached&&!wall.door)continue;
    const [x,y,a,b]=wall.c;
    if(!visiblePoint(live,{x:(x+a)/2,y:(y+b)/2,elevation:altitude(level)}))continue;
    if(meta.breached)out.set(meta.pieceId,{damage:100});
    else if(wall.door===1)out.set(meta.pieceId,wall.ds===1?{kitId:"gate-3"}:{kitId:"gate-6",tint:wall.ds===2?"#cb705e":"#c5b6a7"});
  }
  for(const light of scene.lights){
    const id=metadata(light)?.pieceId;
    if(id&&light.hidden&&included(light,level.id)&&visiblePoint(live,{x:light.x,y:light.y,elevation:light.elevation}))
      out.set(id,{unlit:true,tint:"#242532"});
  }
  return out;
}
export function tokenDestination(doc,live,point){
  const pivot=doc.getCenterPoint({x:0,y:0});
  const snapped=doc.getSnappedPosition({x:point.x-pivot.x,y:point.y-pivot.y});
  const {width,height}=doc.getSize();
  const x=Math.round(snapped.x),y=Math.round(snapped.y);
  if(!live.space.inside(x,y,width,height))return null;
  const elevation=live.level.clampElevation(point.elevation,doc.depth);
  return {x,y,elevation,level:live.level.id};
}
export function surfacePoint(data,live,x,z){
  const {level,space}=live,lo=altitude(level),hi=level.elevation.top;
  const alt=decksAt(data,x,z).filter(h=>h>=lo-.85&&h<hi-.42);
  if(!alt.length)return null;
  const y=neat(Math.max(lo,alt.at(-1)));
  const p=space.pixel({x,y,z});
  if(!space.inside(p.x,p.y))return null;
  return {...p,level:level.id};
}

// GMs can inspect and change only generated district controls from this panel.
// Custom Foundry walls and unrelated Regions retain their original semantics.
export function controls(live){
  if(!live.gm)return [];
  const {scene,level}=live,out=[];
  for(const w of scene.walls){
    const type=metadata(w)?.kind;
    if(!included(w,level.id)||!["gate","barricade","fence","wall"].includes(type))continue;
    const [x,y,a,b]=w.c;
    const name=type==="gate"?(w.ds===1?"Открыто":w.ds===2?"Заперто":"Закрыто"):metadata(w).breached?"Пролом":type==="wall"?"Стена":"Укрытие";
    out.push({doc:w,x:(x+a)/2,y:(y+b)/2,type,name});
  }
  for(const doc of scene.lights){
    const type=metadata(doc)?.kind;
    if(!included(doc,level.id)||!["lamp","fire"].includes(type))continue;
    out.push({doc,x:doc.x,y:doc.y,type,name:doc.hidden?"Погашен":"Свет"});
  }
  for(const doc of scene.regions){
    const type=metadata(doc)?.kind;
    if(!included(doc,level.id)||!["hazard","trap"].includes(type))continue;
    const shape=doc.shapes?.[0];
    if(!shape||shape.type!=="circle")continue;
    const armed=!doc.behaviors.every(b=>b.disabled);
    out.push({doc,x:shape.x,y:shape.y,radius:shape.radius,type,armed,name:armed?doc.name:"Снято"});
  }
  return out;
}

export function movementAllowed(doc,live,destination,data){
  if(!destination||!canMove(live)||doc!==live.selected||!doc.object)return false;
  const end=doc.getCenterPoint(destination);
  if(!live.gm&&!visiblePoint(live,end))return false;
  if(doc.object.checkCollision(doc.getMovementOrigin(destination),{type:"move",mode:"any"}))return false;
  // Do not skip a gap in the boardwalk on a long move. A bridge on a different
  // grade must not count as support. Airborne movement still goes through core.
  if(doc.movementAction==="fly")return true;
  const start=live.a;
  const steps=Math.max(1,Math.ceil(Math.hypot((end.x-start.x)/live.space.sx,(end.y-start.y)/live.space.sz)));
  for(let i=1;i<=steps;i++){
    const f=i/steps,{x,z}=live.space.world({x:start.x+f*(end.x-start.x),y:start.y+f*(end.y-start.y)});
    if(!surfacePoint(data,live,x,z))return false;
  }
  return true;
}
