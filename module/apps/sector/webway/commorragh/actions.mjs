import { returnToCity } from "../workshop/levels.mjs";
import { WhDialog } from "../../../../helpers/dialog.mjs";
import { D, CB, activeAtlasId } from "../../state-storage.mjs";
import { ST, CTRL_HOOKS as hooks, currentWebway } from "../controller/controller-state.mjs";
import { hasDistrict, linkInterior } from "./district.mjs";
import { toggleSound, setSoundLevel } from "./soundscape.mjs";
import { motionOff, focusCityDeck, exitDiorama, selectDioramaNode, editableDiorama, persistDiorama } from "../controller/controller-diorama.mjs";
import { COMMORRAGH_DATA, COMMORRAGH_STRATA_MAP, COMMORRAGH_LINK_TYPES, DIORAMA_GLB_PRESETS, normalizeDioramaData } from "../webway-diorama-data.mjs";
import { startConflict, advanceConflict, resolveConflict, repairRift, addDistrict, generateCampaign, importCampaign, core, blank, sample, race, place, route,
  advanceDysjunction, sealRealm, dysjunction, endEvent, shiftInfluence, changeController, renameRealm } from "./engine.mjs";
import { exportHandout } from "./handout.mjs";
import { cityState } from "./panel.mjs";

const refresh = () => hooks.renderChromeAndCanvas?.(ST.host,ST.ctx);
const warn = msg=>ui.notifications?.warn(msg);
function offer(map) {
  const clean=structuredClone(map);
  if(clean.campaign){delete clean.campaign.ref;delete clean.campaign.rev;}
  const url=URL.createObjectURL(new Blob([JSON.stringify(clean)],{type:"application/json"}));
  const a=document.createElement("a");
  a.href=url;
  a.download="Commorragh-GM.json";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
}
export function fitCity() {
  const cam=ST.dioramaCam;
  cam.autoRotate=false;
  cam.setPlan?.(Boolean(ST.city.plan));
  const area=ST.host?.querySelector(".ww-stage");
  if(area?.clientWidth)cam.resize(area.clientWidth,area.clientHeight);
  const visible=ST.dioramaData?.nodes.filter(n=>ST.dioramaStrata.has(n.stratum))||[];
  if(visible.length) cam.fitNodes?.(visible,{animated:false,padding:ST.city.district&&!ST.city.plan?1.27:ST.inspCollapsed?1.07:1.12});
  else cam.reset(true);
  ST.dirtyFrame=true;
  hooks.drawFrame?.();
}
function pickJSON() {
  const file=document.createElement("input");
  file.type="file";
  file.accept=".json,application/json";
  return new Promise(resolve=>{
    file.onchange=()=>resolve(file.files?.[0]);
    file.oncancel=()=>resolve(null);
    file.click();
  });
}
async function confirm(title,content) {
  return WhDialog.confirm({title,content:"<p>"+content+"</p>",yesLabel:"Подтвердить",noLabel:"Отмена"});
}
function values(host) {
  const fields=new Map(Array.from(host.querySelectorAll(".ww-insp [data-cc]"),el=>[el.dataset.cc,el]));
  const val=k=>fields.get(k)?.value?.trim()||"";
  const flag=k=>Boolean(fields.get(k)?.checked);
  const number=k=>{
    const f=fields.get(k);
    if(!f || val(k)==="" || !Number.isFinite(Number(f.value)) || Number(f.value)<Number(f.min) || Number(f.value)>Number(f.max)){
      f?.focus();
      throw Error("Проверьте диапазон значения в поле «"+(f?.parentElement.textContent.trim()||k)+"».");
    }
    return Number(f.value);
  };
  return {val,flag,number,grants:()=>game.users.filter(u=>!u.isGM&&flag("grant-"+u.id)).map(u=>u.id)};
}
function distribute(d,n){
  const origin=ST.dioramaCam;
  for(let i=0;i<160;i++){
    const r=6*Math.sqrt(i),ang=i*2.4;
    n.x=Math.round(Math.max(-89,Math.min(89,(origin.tx||0)+Math.cos(ang)*r)));
    n.z=Math.round(Math.max(-89,Math.min(89,(origin.tz||0)+Math.sin(ang)*r)));
    if(d.nodes.every(v=>Math.hypot(n.x-v.x,n.y-v.y,n.z-v.z)>15))break;
  }
}
function resetTools() {
  ST.dioramaTool="select";ST.dioramaLinkFrom="";ST.dioramaGhost=null;
}
export async function cityAction(act,el,host) {
  if(ST.dioramaKey!=="commorragh"||ST.level!==2) return;
  const u=ST.city, k=el.dataset.id, {val,number,flag,grants}=values(host);
  const redraw=()=>{refresh();ST.dirtyFrame=true;hooks.drawFrame?.();};
  const source=ST.dioramaSelId;
  const gm=Boolean(game.user.isGM&&!ST.asPlayer);
  const aid=activeAtlasId(), version=u.source?.campaign?.rev||"";
  function checkTarget(){
    if(!gm||ST.asPlayer||!game.user.isGM||ST.level!==2||ST.dioramaKey!=="commorragh"||aid!==activeAtlasId()||
      version!==(currentWebway().dioramas?.commorragh?.campaign?.rev||""))throw Error("Карта изменилась. Откройте место заново.");
  }
  if(act.startsWith("cc-w-")||u.workshop&&["cc-city","cc-close"].includes(act)){
    const {workAction}=await import("../workshop/commands.mjs");
    return workAction(act==="cc-city"?"back":act==="cc-close"?"close":act.slice(5),el,{
      st:ST,gm,checkTarget,confirm,pickJSON,aid,fitCity,redraw:refresh,
      returnCity:()=>cityAction("cc-city",{dataset:{}},host),
      checkSaved:w=>{
        if(!game.user.isGM||ST.asPlayer||ST.city?.workshop!==w||!w.edit||ST.level!==2||
          aid!==activeAtlasId()||w.rev!==(currentWebway().dioramas?.commorragh?.campaign?.rev||""))
          throw Error("Выберите актуальную карту района.");
      },
      frame:()=>hooks.drawFrame?.(),read:()=>editableDiorama().data,save:next=>persistDiorama(next),
      close:async()=>(await import("../../boot.mjs")).toggleSectorDrawer(false)
    });
  }
  switch(act){
    case "cc-audio":await toggleSound();redraw();return;
    case "cc-volume":setSoundLevel(el.value);return;
    case "cc-descend":
    case "cc-districtIn":{
      const district=k||source;
      const parent=ST.dioramaData.nodes.find(p=>p.id===district),cam=ST.dioramaCam;
      if(u.district||!parent||!hasDistrict(parent))return;
      u.returnView={direct:act==="cc-descend",pose:u.entering&&u.preZoom||cam.pose(),decks:[...ST.dioramaStrata],plan:u.plan,collapsed:ST.inspCollapsed,tab:u.tab};
      u.preZoom=null;u.zoomId="";u.maps=false;u.workshop=null;u.district=district;u.edgeWheel=null;u.plan=false;u.builder=false;resetTools();
      ST.dioramaSelId="site-0";ST.dioramaHovId="";ST.dioramaStrata=new Set([parent.stratum]);
      ST.inspCollapsed=true;ST.dioramaEditMode=false;
      if(act==="cc-descend"){
        try{
          await cityAction("cc-w-enter",{dataset:{}},host);
          if(u.workshop)return;
        }catch(error){
          if(!u.workshop)await cityAction("cc-city",{dataset:{}},host);
          throw error;
        }
      }
      cam.setPlan(false);cam.yaw=.12;cam.pitch=.43;cam.updateMatrices();
      redraw();fitCity();
      if(!motionOff()){
        const pose=cam.pose();
        cam.jumpTo({...pose,dist:pose.dist*1.35,pitch:.66,yaw:-.08});
        cam.flyTo(pose,.84);ST.dirtyFrame=true;
      }
      return;
    }
    case "cc-city":{
      const back=u.returnView;
      if(!u.district||!back)return;
      const parent=u.source?.nodes?.find(n=>n.id===u.district);
      ST.dioramaSelId=u.district;ST.dioramaHovId="";u.district="";u.returnView=null;u.maps=false;u.workshop=null;
      u.tab=back.tab||"atlas";u.plan=back.plan;ST.inspCollapsed=back.collapsed;
      ST.dioramaEditMode=gm&&!ST.inspCollapsed&&!u.district;ST.dioramaStrata=new Set(back.decks);
      returnToCity(ST,back,parent);redraw();
      return;
    }
    case "cc-visit":if(u.district)selectDioramaNode(k,host);return;
    case "cc-front":if(gm&&!u.district){u.tab="politics";selectDioramaNode(k,host);}return;
    case "cc-tab":u.tab=k;if(k==="routes")ST.dioramaStrata=new Set(Object.keys(COMMORRAGH_STRATA_MAP));resetTools();redraw();return;
    case "cc-select":u.tab="place";selectDioramaNode(k,host,{fly:false});return;
    case "cc-fly":selectDioramaNode(source,host);return;
    case "cc-close":await (await import("../../boot.mjs")).toggleSectorDrawer(false);return;
    case "cc-level":focusCityDeck(k,host,Boolean(u.multiLayer));return;
    case "cc-open":
    case "cc-collapse":{
      const overview=ST.dioramaCam.dist>75;
      ST.inspCollapsed=act==="cc-open"?false:!ST.inspCollapsed;u.maps=false;
      u.tab=act==="cc-open"?k:"atlas";
      u.builder=false;resetTools();ST.dioramaEditMode=gm&&!ST.inspCollapsed&&!u.district;
      if(u.tab==="routes")ST.dioramaStrata=new Set(Object.keys(COMMORRAGH_STRATA_MAP));
      redraw();if(overview||u.tab==="routes")fitCity();return;
    }
    case "cc-builder":if(gm){u.builder=!u.builder;resetTools();redraw();}return;
    case "cc-plan":u.plan=!u.plan;redraw();fitCity();return;
    case "cc-fit":if(u.district){fitCity();return;}ST.dioramaCam.yaw=0;ST.dioramaCam.pitch=.31;ST.dioramaCam.updateMatrices();u.realm="";ST.dioramaStrata=new Set(Object.keys(COMMORRAGH_STRATA_MAP));redraw();fitCity();return;
    case "cc-set":{
      const key=el.dataset.cc;
      if(key==="focus"){selectDioramaNode(el.value,host,{fly:false});return;}
      if(key==="filter"){u.realm=el.value;ST.dioramaStrata=new Set(Object.keys(COMMORRAGH_STRATA_MAP));resetTools();redraw();fitCity();return;}
      if(["mode","transport","to","edge"].includes(key)||key==="user"&&game.user.isGM){u[key]=el.value;redraw();}
      return;
    }
    case "cc-route":u.access=val("access");redraw();return;
    case "cc-reverse":ST.dioramaSelId=u.to;u.to=source;u.access=val("access");redraw();return;
    case "cc-png":await exportHandout(u.source,{realm:u.realm,userId:ST.asPlayer?u.user:""});return;
  }
  if(!gm)return;
  checkTarget();
  const {data:d}=editableDiorama();
  const node=x=>d.nodes.find(v=>v.id===x);
  const parent=u.district&&node(u.district);
  if(u.district&&(!parent||!["cc-site","cc-newScene","cc-scene","cc-party"].includes(act)))return;
  const n=parent?{...ST.dioramaData.nodes.find(p=>p.id===source)}:node(source),l=d.links.find(v=>v.id===k);
  let fit=false,replace=null;
  switch(act){
    case "cc-save":offer(d);return;
    case "cc-publish":
      if (await persistDiorama(d,{recordUndo:false,forceCity:true})) ui.notifications?.info("Представления карты обновлены.");
      return;
    case "cc-import":{
      const f=await pickJSON();
      if(!f)return;
      if(f.size>64*1024*1024)throw Error("Файл больше 64 МиБ.");
      replace=importCampaign(await f.text());
      break;
    }
    case "cc-blank":replace=blank();break;
    case "cc-default":replace=normalizeDioramaData(COMMORRAGH_DATA,"commorragh");break;
    case "cc-sample":replace=sample();break;
    case "cc-race":replace=race();break;
    case "cc-generate":
      u.seed=val("seed")||"Сумерки";u.count=number("count");
      replace=generateCampaign({seed:u.seed,count:u.count,title:val("title")});break;
    case "cc-renameRealm":{
      const old=val("oldRealm"),next=val("newRealm");
      renameRealm(d,old,next);
      if(u.realm===old)u.realm=next;
      break;
    }
    case "cc-rename":
      d.title=val("title")||d.title;d.subtitle=val("subtitle");d.hasTraffic=flag("traffic");d.hasRiver=flag("river");break;
    case "cc-add":
    case "cc-district":{
      const home=Number(val("origin")), realm=val("realm")||core;
      u.origin=home;
      let first;
      if(act==="cc-add"){
        first=place(home,0,0,realm);
        if(first.realm===core||realm!==core&&realm!==n?.realm)first.realm=realm;
        if(val("owner"))first.factionId=val("owner");
        distribute(d,first);
        d.nodes.push(first);
      }else{
        const seed=val("districtSeed")||u.seed;
        u.seed=seed;
        const suggested=place(home,0,0,realm).realm;
        const target=([6,9,11,17].includes(home)&&realm===(n?.realm||core))?suggested:realm;
        [first]=addDistrict(d,{seed,count:number("size"),origin:home,realm:target,anchorId:n?.id,factionId:val("owner")||undefined});
      }
      if(!first)throw Error("Нет места для квартала.");
      u.realm="";ST.dioramaSelId=first.id;u.tab="place";ST.dioramaStrata.add(first.stratum);fit=true;break;
    }
    case "cc-node":{
      if(!n||!val("name")||!val("realm"))throw Error("Укажите название и владение.");
      const realm=val("realm"),stratum=val("stratum");
      if(realm!==n.realm && d.links.some(e=>(e.fromId===n.id||e.toId===n.id)&&e.type!=="webway"&&node(e.fromId===n.id?e.toId:e.fromId)?.realm!==realm)){
        if(!await confirm("Сменить владение?","Станут переходами Паутины · "+d.links.filter(e=>(e.fromId===n.id||e.toId===n.id)&&e.type!=="webway"&&node(e.fromId===n.id?e.toId:e.fromId)?.realm!==realm).map(e=>e.label.replaceAll("&","&amp;").replaceAll("<","&lt;")).join(", ")))return;
        for(const e of d.links.filter(e=>e.fromId===n.id||e.toId===n.id)){
          if(node(e.fromId===n.id?e.toId:e.fromId)?.realm!==realm&&e.label===COMMORRAGH_LINK_TYPES[e.type]?.name)e.label=COMMORRAGH_LINK_TYPES.webway.name;
        }
      }
      if(u.realm&&realm!==u.realm)u.realm="";
      const file=val("glbFile");
      if(file!==(n.glbFile||"")){
        const preset=DIORAMA_GLB_PRESETS.find(p=>p.file===file);
        delete n.glbFile;delete n.glbScale;delete n.glbYOff;
        if(file&&preset)Object.assign(n,{glbFile:file,glbScale:preset.scale||9,glbYOff:preset.yOff??-.5});
      }
      const y=stratum!==n.stratum&&number("y")===n.y?COMMORRAGH_STRATA_MAP[stratum].elevationY:number("y");
      Object.assign(n,{realm,stratum,y,origin:Number(val("origin")),knownTo:grants(),gmOnly:flag("gmOnly"),inverted:flag("inverted")});
      for(const field of ["archetype","name","ruler","notes","lore","sceneId","webwayId","systemId"])n[field]=val(field);
      for(const field of ["x","z","rotationY","scale","threatLevel","arrivalX","arrivalY"])n[field]=number(field);
      ST.dioramaStrata.add(stratum);break;
    }
    case "cc-wire": {
      const was=ST.dioramaTool==="link";
      resetTools();
      if(!was){ST.dioramaEditMode=true;ST.dioramaTool="link";ST.dioramaLinkFrom=source;ST.dioramaLinkChain=false;}
      redraw();return;
    }
    case "cc-join":{
      const b=node(u.to);if(!b||!n||b===n)return;
      const link=route(source,b.id,n.realm===b.realm?"skybridge":"webway");
      d.links.push(link);u.edge=link.id;break;
    }
    case "cc-cut":d.links=d.links.filter(e=>e.id!==k);u.edge="";break;
    case "cc-turn":[l.fromId,l.toId]=[l.toId,l.fromId];l.oneway=true;break;
    case "cc-edge":{
      const type=val("type"),label=val("label");
      Object.assign(l,{type,label:!label||label===COMMORRAGH_LINK_TYPES[l.type].name?COMMORRAGH_LINK_TYPES[type].name:label,transport:val("pass"),access:val("permit"),fee:number("fee"),bribe:number("bribe"),expiresAt:number("expiresAt"),closed:flag("closed"),hidden:flag("hidden"),oneway:flag("oneway"),danger:number("danger"),exposure:number("exposure"),knownTo:grants()});
      break;
    }
    case "cc-site":
      linkInterior(parent,n,{name:val("siteName"),sceneId:val("sceneId"),arrivalX:number("arrivalX"),arrivalY:number("arrivalY")});
      break;
    case "cc-siege":case "cc-uprising":
      startConflict(d,n.id,{kind:act.slice(3),attackerId:val("claimantId"),reason:val("reason")});break;
    case "cc-turnConflict":
      advanceConflict(d,k,{attack:number("attack"),defense:number("defense"),reason:val("reason")});break;
    case "cc-settle":resolveConflict(d,k,val("outcome"),val("reason"));break;
    case "cc-repair":repairRift(d,k,val("fix-"+k));break;
    case "cc-attack":case "cc-house":{
      if(!n)return;
      const rival=val("claimantId"),why=val("reason");
      if(act==="cc-attack"){
        if(!rival||rival===n.factionId)throw Error("Выберите противостоящую фракцию.");
        shiftInfluence(d,n.id,rival,number("swing"),why);
      }else{
        const changed=n.factionId!==val("factionId");
        if(changed)changeController(d,n.id,val("factionId"),why);
        n.claimantId=n.factionId===rival?"":rival;n.influence=number("influence");n.garrison=val("garrison");
      }
      break;
    }
    case "cc-storm":
      u.seed=val("stormSeed")||"Сумерки";
      dysjunction(d,{seed:u.seed,realm:val("target"),count:number("breaks"),reason:val("reason")});break;
    case "cc-isolate":if(!val("target"))throw Error("Выберите одно владение.");sealRealm(d,val("target"),val("reason"));break;
    case "cc-heal":endEvent(d,k);break;
    case "cc-advance":advanceDysjunction(d,k,number("breaks"));break;
    case "cc-webway":{
      const id=val("webwayId");if(!id)throw Error("Укажите врата Паутины.");
      await exitDiorama(host);(await import("../../webway-tab.mjs")).openWebwayTab(id);return;
    }
    case "cc-system":{
      const id=val("systemId");if(!id)throw Error("Укажите звёздную систему.");
      await exitDiorama(host);D.tab="map";D.returnTab="webway";CB.refresh();await (await import("../../map-camera.mjs")).enterSystem(id,{animate:false});return;
    }
    case "cc-scene":{
      const scene=game.scenes.get(val("sceneId"));if(!scene)throw Error("Сначала выберите сцену.");
      await scene.view();(await import("../../boot.mjs")).toggleSectorDrawer(false);return;
    }
    case "cc-newScene":{
      const kind=val("kind");
      if(!await confirm("Создать сцену?","Новая сцена будет связана с местом. Активная сцена и старые карты сохранятся."))return;
      checkTarget();
      const data=(await import("./tactics.mjs")).tacticalScene(n,{atlasId:aid,kind});
      if(parent){
        data.name=val("siteName")||n.name;
        Object.assign(data.flags["warhammer-dbc"].commorragh,{nodeId:parent.id,siteId:n.id});
      }
      const scene=await foundry.documents.Scene.create(data,{renderSheet:false,keepEmbeddedIds:true});
      if(!scene)return;
      Object.assign(n,{sceneId:scene.id,arrivalX:1500,arrivalY:2100});
      if(parent)linkInterior(parent,n,{...n,name:val("siteName")});
      ui.notifications?.info("Сцена создана в каталоге Foundry. Отмена на карте изменяет только привязку.");
      break;
    }
    case "cc-party":{
      const {placeParty}=await import("./arrival.mjs");
      await placeParty(game.scenes.get(val("sceneId")),number("arrivalX"),number("arrivalY"),confirm,checkTarget);
      return;
    }
    default:return;
  }
  if(replace){
    if(!await confirm("Заменить текущую карту?","В проекте "+replace.nodes.length+" мест и "+replace.links.length+" переходов. Текущую версию можно вернуть кнопкой отмены."))return;
    if(replace.campaign){delete replace.campaign.ref;delete replace.campaign.rev;}
    checkTarget();
    ST.city={...cityState(),previousInspector:u.previousInspector,plan:u.plan,seed:replace.campaign?.seed||u.seed,count:u.count};
    ST.dioramaSelId="";resetTools();fit=true;
    ST.dioramaStrata=new Set(Object.keys(COMMORRAGH_STRATA_MAP));
  }
  checkTarget();
  const next=replace||d;
  if(next.nodes.length>200||next.links.length>1200)throw Error("Достигнут предел карты. До 200 мест и 1200 связей.");
  const result=await persistDiorama(next,{forceCity:act==="cc-import"?"restore":false});
  if(result && fit)fitCity();
}
