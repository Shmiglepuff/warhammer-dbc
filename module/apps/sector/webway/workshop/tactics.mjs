import { workshopPoint } from "./viewport.mjs";
import { altitude, cutoff, hazardData, metadata } from "./tactical-space.mjs";
import { controls, linked, liveView, canMove, visiblePoint, tokenDestination, surfacePoint, movementAllowed, tacticalOverrides } from "./tactical-live.mjs";
import { hitTactics } from "./tactical-overlay.mjs";
import { weapons } from "./tactical-panel.mjs";
export { tacticalPanel } from "./tactical-panel.mjs";

const sessions=new WeakMap();
const activeWorkshops=new WeakMap();
export const tacticalEnabled=st=>Boolean(st.city?.workshop?.tactics&&!st.asPlayer&&!st.city.workshop.preview);

export function stopTactics(w){
  const t=w?.tactics;
  if(!t)return;
  sessions.get(t)?.dispose();
  sessions.delete(t);
  w.tab=t.tab; w.cut=t.cut;w.tactics=null;
}
function reset(t){
  t.hover=t.token=t.target=t.device=t.weapon=t.notice="";
  t.point=t.cursor=null;
}
function subscribe(w,t,ctx){
  const {st,redraw,frame}=ctx;
  let queued=false;
  const alive=()=>w.tactics===t&&st.city?.workshop===w&&st.city?.district===t.district&&(st.level==null||st.level===2)&&
    !st.asPlayer&&!w.preview&&(!st.atlasId||st.atlasId===t.atlas);
  function refresh(){
    if(!alive()){stopTactics(w);return;}
    const live=liveView(w);
    if(live){
      t.overrides=tacticalOverrides(live);
      if(t.viewing!==live.level.id){
        reset(t);t.viewing=live.level.id;
        w.cut={axis:"y",level:cutoff(live.level),side:1};
      }
      if(!live.selected)t.token="";
      if(!live.target)t.target="";
    }else{
      t.overrides=null;t.viewing="";w.cut=t.cut;
    }
    t.revision++;
    // The host redraw already schedules a frame, including reduced-motion mode.
    st.dirtyFrame=true;redraw();
  }
  const hooks=[];
  let visible="",sightTimer;
  function perception(){
    if(game.user.isGM||sightTimer)return;
    sightTimer=setTimeout(()=>{
      sightTimer=null;
      if(!alive()){if(w.tactics===t)stopTactics(w);return;}
      const current=liveView(w)?.tokens.map(doc=>doc.id).join("/")||"";
      t.revision++;
      if(visible!==current){visible=current;schedule();}
      else if(st.paused||!st.raf)frame?.();
    },250);
  }
  function schedule(doc){
    if(!alive()){if(w.tactics===t)stopTactics(w);return;}
    if(doc?.parent?.documentName==="Scene"&&doc.parent.id!==t.scene)return;
    if(queued||t.busy)return;
    queued=true;
    requestAnimationFrame(()=>{queued=false;if(w.tactics===t&&!t.busy)refresh();});
  }
  if(globalThis.Hooks){
    const events=["canvasReady","pauseGame","updateScene","deleteScene","targetToken","controlToken","updateCombat","createCombatant","deleteCombatant"];
    for(const doc of ["Token","Wall","AmbientLight","Region","RegionBehavior"]){
      for(const op of ["create","update","delete"])events.push(op+doc);
    }
    for(const ev of events)hooks.push([ev,Hooks.on(ev,schedule)]);
    if(!game.user.isGM)hooks.push(["sightRefresh",Hooks.on("sightRefresh",perception)]);
  }
  sessions.set(t,{alive,refresh,dispose:()=>{
    if(activeWorkshops.get(st)===w)activeWorkshops.delete(st);
    clearTimeout(sightTimer);
    for(const [ev,id] of hooks)Hooks.off(ev,id);
  }});
  refresh();
}
function begin(ctx,w){
  const {st,aid}=ctx;
  stopTactics(activeWorkshops.get(st));
  activeWorkshops.set(st,w);
  const t=w.tactics={atlas:aid,district:st.city.district,map:w.map.id,tab:w.tab,cut:w.cut,revision:0,devices:false,radius:2,actor:""};
  const scenes=game.scenes.filter(s=>linked(s,t));
  t.scene=(scenes.find(s=>s.id===w.battleId)||scenes.find(s=>s.isView)||scenes.at(-1))?.id||"";
  reset(t);
  st.inspCollapsed=false; w.tab="tactics";w.tool="select";w.ghost=null;w.brushPoint=null;w.selected=[];w.hovered="";
  subscribe(w,t,ctx);
}

function atPointer(st,live,x,y){
  const cam=st.dioramaCam,data=st.dioramaData;
  let h=altitude(live.level),point;
  for(let i=0;i<3;i++){
    const p=workshopPoint(cam,x,y,h);
    if(!p)return null;
    const surface=surfacePoint(data,live,p.x,p.z);
    if(!surface)break;
    point=surface;
    if(cam.plan||Math.abs(surface.elevation-h)<.05)break;
    h=surface.elevation;
  }
  if(!point||!visiblePoint(live,point))return null;
  if(live.selected&&canMove(live)){
    const pos=tokenDestination(live.selected,live,point);
    if(!pos)return null;
    const center=live.selected.getCenterPoint(pos);
    if(!visiblePoint(live,center))return null;
    return {...center,level:live.level.id};
  }
  return point;
}
function selectToken(t,id){
  reset(t);t.token=id;
}
export function tacticalDown(st,ev,surf,x,y){
  if(!tacticalEnabled(st)||ev.button!==0||ev.shiftKey)return false;
  const w=st.city.workshop,t=w.tactics,live=liveView(w),session=sessions.get(t);
  if(!live||!session?.alive()||t.busy)return true;
  const hit=hitTactics(w,x,y);
  t.notice="";t.device="";
  if(hit?.token&&live.tokens.some(d=>d.id===hit.token)){
    if((ev.ctrlKey||ev.metaKey)&&live.selected&&hit.token!==t.token){
      t.target=hit.token;t.point=null;
    }else selectToken(t,hit.token);
  }else if(hit?.device&&live.gm&&t.devices){
    t.device=hit.device;t.target="";t.point=null;
  }else{
    t.point=atPointer(st,live,x,y);t.target="";
    if(!t.point)t.notice="Нет доступной площадки. Выберите точку на этом ярусе.";
  }
  t.cursor=null;
  session.refresh();
  return true;
}
export function tacticalMove(st,ev,surf,x,y){
  if(st.drag||!tacticalEnabled(st))return false;
  const w=st.city.workshop,t=w.tactics,live=liveView(w);
  if(!live)return true;
  const hit=hitTactics(w,x,y),previous=t.hover;
  surf.style.cursor=hit?"pointer":"crosshair";
  t.hover=hit?.token||"";
  if(live.selected&&!live.b)t.cursor=atPointer(st,live,x,y);
  if(previous!==t.hover||live.selected&&!live.b)st.dirtyFrame=true;
  return true;
}

async function deviceAction(id,live){
  const {t}=live;
  const found=controls(live).find(p=>p.doc.id===t.device);
  if(!live.gm||!t.devices||!found)return;
  const {doc,type,armed}=found;
  if(doc.locked)throw Error("Документ заблокирован в Foundry.");
  if(type==="gate"){
    if(id==="door")return doc.update({ds:doc.ds===1?0:1});
    if(id==="lock")return doc.update({ds:doc.ds===2?0:2});
  }
  if(id==="light"&&["lamp","fire"].includes(type))return doc.update({hidden:!doc.hidden});
  if(id==="arm"&&["hazard","trap"].includes(type)){
    const items=doc.behaviors.filter(b=>["pauseGame","displayScrollingText"].includes(b.type));
    return doc.updateEmbeddedDocuments("RegionBehavior",items.map(b=>({_id:b.id,disabled:armed})));
  }
  if(id==="breach"&&["wall","fence","barricade"].includes(type)){
    const {breached,backup}=metadata(doc);
    const update={};
    const values={};
    const allowed=["move","sight","light","sound"];
    for(const key of allowed){
      values[key]=doc[key];
      update[key]=breached?backup?.[key]??20:0;
    }
    update["flags.warhammer-dbc.commorragh.breached"]=!breached;
    if(!breached)update["flags.warhammer-dbc.commorragh.backup"]=values;
    return doc.update(update);
  }
}

async function execute(id,el,ctx,w,session){
  const {st,gm}=ctx,t=w.tactics,value=el.value;
  const scene=game.scenes.get(t.scene);
  if(id==="scene"){
    const next=game.scenes.get(value);
    if(!next||!linked(next,t))return;
    t.scene=next.id;reset(t);return;
  }
  if(id==="refresh"||!scene||!linked(scene,t))return;
  if(id==="view")return scene.view();
  const live=liveView(w);
  if(!live)throw Error("Откройте связанную сцену Foundry.");
  const {tokens,selected,target,b,space,level}=live;
  if(id==="level"){
    const next=scene.levels.get(value);
    if(next&&(gm||scene.availableLevels.has(next)))await scene.view({level:next.id});
    return;
  }
  const stamp=metadata(scene);
  if(stamp.width&&stamp.width!==w.map.width||stamp.depth&&stamp.depth!==w.map.depth)throw Error("Размер карты изменился.");
  switch(id){
    case "devices":if(gm){t.devices=!t.devices;t.device="";}return;
    case "token":selectToken(t,tokens.some(d=>d.id===value)?value:"");return;
    case "target":t.target=tokens.some(d=>d.id===value&&d!==selected)?value:"";t.point=null;return;
    case "actor":if(gm)t.actor=value;return;
    case "radius":t.radius=Math.min(60,Math.max(.25,Number(value)||2));return;
    case "weapon":t.weapon=value;return;
    case "clear":reset(t);return;
    case "focus":{
      if(!selected)return;
      const v=space.world(live.a),cam=st.dioramaCam;
      cam.jumpTo({...cam.pose(),tx:v.x,ty:v.y,tz:v.z,dist:Math.max(14,scene.grid.distance*11)});
      return;
    }
    case "mark":
      if(target?.object)target.object.setTarget(!target.object.isTargeted,{releaseOthers:true});
      return;
    case "combat":
      if(gm&&selected?.actor)await selected.toggleCombatant();
      return;
    case "attack":{
      if(!target||!canMove(live))return;
      const list=weapons(selected);
      const weapon=list.find(i=>i.id===t.weapon)||list[0];
      if(!weapon)return;
      const {executeQuickAttack}=await import("../../../../combat/auto-combat/quick-attack.mjs");
      const now=session.alive()&&liveView(w);
      if(!now||now.scene!==scene||now.selected!==selected||now.target!==target||!canMove(now)||
        !weapons(selected).includes(weapon)||!target.object)throw Error("Обстановка изменилась. Выберите цель заново.");
      target.object.setTarget(true,{releaseOthers:true});
      if(!selected.object)throw Error("Откройте ярус стрелка.");
      await executeQuickAttack(selected.actor,weapon,target.object,selected.object);
      return;
    }
    case "move":{
      if(!b||target||!canMove(live))return;
      const destination=tokenDestination(selected,live,b);
      if(!movementAllowed(selected,live,destination,st.dioramaData))throw Error("Нет прохода. Проверьте ярус, стену и видимость.");
      const complete=await selected.move(destination);
      t.point=t.cursor=null;if(!complete)t.notice="Движение прервано в Foundry.";
      return;
    }
  }
  if(!gm||!live.gm)return;
  if(id==="deploy"&&b&&!target){
    const actor=game.actors.get(t.actor);
    if(!actor)return;
    const token=await actor.getTokenDocument({level:level.id},{parent:scene});
    const position=tokenDestination(token,live,b);
    if(!position||!session.alive()||liveView(w)?.scene!==scene||!game.user.isGM||canvas.level!==level)throw Error("Проверьте положение токена.");
    const [created]=await scene.createEmbeddedDocuments("Token",[{...token.toObject(),...position}]);
    if(created)selectToken(t,created.id);
    return;
  }
  if(["hazard","trap"].includes(id)&&b&&!target){
    const trap=id==="trap";
    const region=hazardData(space,b,t.radius,level.id,{trap,hidden:trap,name:trap?"Ловушка":"Опасная зона"});
    const [doc]=await scene.createEmbeddedDocuments("Region",[region]);
    if(doc){t.devices=true;t.device=doc.id;t.point=null;}
    return;
  }
  await deviceAction(id,live);
}

export async function tacticalAction(el,ctx){
  const {st,redraw}=ctx,w=st.city?.workshop,id=el.dataset.id||"";
  if(!w||w.preview||st.asPlayer||st.drag)return;
  const t=w.tactics;
  if(!t){if(!id)begin(ctx,w);return;}
  if(!id||id==="settings"){
    stopTactics(w);
    if(id==="settings"&&w.edit)w.tab="map";
    redraw();
    if(id==="settings"){
      const section=st.host?.querySelector('[data-wf="cell"]')?.closest("details");
      if(section){section.open=true;section.scrollIntoView({block:"center"});}
    }
    return;
  }
  const session=sessions.get(t);
  if(!session?.alive()||t.busy||ctx.aid!==t.atlas)return;
  t.busy=true;t.notice="";
  try{await execute(id,el,ctx,w,session);}
  catch(error){t.notice=error.message||"Не удалось выполнить действие.";}
  finally{
    t.busy=false;
    if(w.tactics===t)session.refresh();
  }
}
