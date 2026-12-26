import { approach,currentView,keepVisit,recallVisit,switchView,tierFrame } from "./levels.mjs";
import { floatingPlan } from "./skyline-plan.mjs";
import { scenesForDistrict } from "./set-dressing.mjs";
import { setGraphicsChoice } from "./district-life.mjs";
import { changeDeck } from "./walking.mjs";
import { phaseFor,extras } from "./district-data.mjs";
import { reshape,changeSun,usePlot,editRow,setPlot,startPlot,refreshPlot } from "./studio.mjs";
import { tacticalAction,stopTactics } from "./tactics.mjs";
import { cityEntrance,flyEntrance,reducedMotion } from "./navigation.mjs";
import { generateLandscape } from "./landscape.mjs";
import { plainTerrain,settle,ground,placeY } from "./terrain.mjs";
import { saveBlueprint,dropBlueprint,insertBlueprint,repeatSelection,replaceGeometry,liftPlane } from "./blueprints.mjs";
import { normalizeMap, validateMap, validateMaps, MAP_LIMITS } from "./data.mjs";
import { assets, uid, copyBlock,pasteBlock,rad,transform,activeNodes,deleteNodes,createWorkspace,makeMap,rewind,round,select,isLocked } from "./model.mjs";
import { fitMap,target,stamp,useTool,track,guard,currentLayer,draftKey,snapped } from "./session.mjs";
import { parentOf } from "./panel.mjs";

const prefs="dbc-workshop-favorites";
const value=el=>el.type==="checkbox"?el.checked:el.type==="number"?Number(el.value):el.value.trim();
function changeField(w,n,k,v){
  const m=w.map,l=m.layers.find(l=>l.id===w.layer);
  const edge=m.links.find(l=>l.id===w.edge);
  if(k==="style"){m.style=v;return;}
  if(k==="layerPhase"&&l){l.when=v;return;}
  if(k==="layerName"&&l){l.name=v||l.name;return;}
  if(k==="layerGM"&&l){l.gmOnly=v;return;}
  if(k==="grid"){m.grid=v;return;}
  if(w.tab==="map"){
    if(k==="mapName"){m.name=v||m.name;return;}
    if(["expansive","districtEntry","base","sky","width","depth","ambient","fog","hasTraffic","description","notes","gmOnly"].includes(k)){m[k]=v;return;}
  }else if(w.tool==="link"&&edge&&["type","linkName","oneway","hidden","closed"].includes(k)){
    edge[k==="linkName"?"label":k]=v;return;
  }else if(!n||isLocked(m,n))return;
  if(k.startsWith("grant-")){
    const id=k.slice(6),o=w.tab==="map"?m:n;
    const set=new Set(o.knownTo||[]);if(v)set.add(id);else set.delete(id);
    o.knownTo=[...set];return;
  }
  if(w.tab!=="props")return;
  if(k==="angle"){n.rotationY=rad(v);return;}
  if(k==="targetMapId")n.targetNodeId="";
  if(k==="name"&&!v)return;
  if(["name","x","y","z","tiltX","tiltZ","tint","scale","scaleX","scaleY","scaleZ","layerId","inverted","showLabel","subtitle","lore","notes","gmOnly","targetMapId","targetNodeId","sceneId","arrivalX","arrivalY","damage","uprising","siege"].includes(k))n[k]=v;
}
export function repairTargets(maps){
  const table=new Map(maps.map(m=>[m.id,new Set(m.nodes.map(n=>n.id))]));
  for(const m of maps)for(const n of m.nodes){
    if(n.targetMapId&&!table.has(n.targetMapId))n.targetMapId=n.targetNodeId="";
    else if(n.targetNodeId&&!table.get(n.targetMapId||m.id)?.has(n.targetNodeId))n.targetNodeId="";
  }
  return maps;
}
function ensureAssets(m){
  if(m.nodes.some(n=>n.kitId&&!assets.has(n.kitId)))throw Error("В карте есть модель из другой версии библиотеки.");
  return m;
}
function option(w,k,v){
  if(k==="landSeed"&&!Number.isInteger(v))throw Error("Зерно задаётся целым числом.");
  if(["brushShape","radius","power","level","feather","coating","grounded","follow","amplitude","landSeed","landKind"].includes(k)){
    w[k]=k==="feather"?v/100:k==="coating"?Number(v):v;
    w.brushPoint=null;
  }
  if(["singleFloor","category","plane","layer","line","spacing","linkType","yaw","scale"].includes(k))w[k]=v;
  w.ghost=null;
}
function storeMap(m){
  const url=URL.createObjectURL(new Blob([JSON.stringify(m)],{type:"application/json"}));
  const link=document.createElement("a");
  link.href=url;link.download="Commorragh-"+m.id+".json";link.click();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
}
function getDraft(st,w){
  try{
    const saved=JSON.parse(sessionStorage.getItem(draftKey(st)));
    return saved&&saved.rev===w.rev&&saved.map?.id===w.map.id?validateMap(saved.map):null;
  }catch{return null;}
}
function clearDraft(st){try{sessionStorage.removeItem(draftKey(st));}catch{}}
export async function workAction(name,el,ctx){
  const {st,redraw,gm,checkTarget,confirm,pickJSON,save,read,aid,close}=ctx;
  const u=st.city,id=el.dataset.id,k=el.dataset.wf,cam=st.dioramaCam;
  const w=u.workshop,parent=parentOf(st);
  if(!parent||!u.district||st.drag?.mode==="wk-land")return;
  const maps=parent.districtMaps||[];
  const byId=id=>maps.find(m=>m.id===id);
  const get=k=>st.host.querySelector('[data-wf="'+k+'"]')?.value?.trim()||"";
  const revision=()=>u.source?.campaign?.rev||"";
  function refresh(fit=false){
    redraw();
    if(fit&&u.workshop){fitMap(st);ctx.frame();}
  }
  async function commit(map,deleting=false){
    checkTarget();
    const d=read(),point=d.nodes.find(n=>n.id===u.district);
    if(!point)throw Error("Район больше не существует.");
    const all=point.districtMaps||[],index=all.findIndex(m=>m.id===map.id);
    if(deleting){if(index>=0)all.splice(index,1);}
    else if(index>=0)all[index]=structuredClone(map);
    else all.push(structuredClone(map));
    if(!deleting&&map.districtEntry)for(const other of all)if(other.id!==map.id)other.districtEntry=false;
    point.districtMaps=validateMaps(repairTargets(all));
    if(!await save(d))throw Error("Не удалось записать карту. Черновик оставлен в редакторе.");
  }
  async function persist(){
    if(!(w?.edit||w?.preview)||!gm||!w.dirty)return true;
    if(w.saving)return false;
    if(w.rev!==revision())throw Error("Изменения другой сессии. Сохраните локальную карту в JSON и откройте район заново.");
    w.saving=true;
    const snapshot=JSON.stringify(w.map);
    try{
      await commit(ensureAssets(validateMap(w.map)));
      w.rev=revision();
      if(JSON.stringify(w.map)===snapshot){w.dirty=false;clearDraft(st);}
      else track(st);
      return !w.dirty;
    }finally{w.saving=false;refresh();}
  }
  async function open(m,focus="",{roam=false,generated=false,pose,trail=[],lower=false,views,plan=false}={}){
    if(!m||st.city!==u||u.district!==parent.id)return;
    const next=createWorkspace(structuredClone(m),gm&&!roam);
    next.roam=roam;next.generated=generated;next.trail=trail;
    next.lower=lower;next.views=views;
    u.workshop=next;u.maps=false;st.inspCollapsed=!next.edit;u.plan=false;st.dioramaHovId="";st.drag=null;
    u.edgeWheel=null;
    next.rev=revision();
    if(next.edit){
      try{const stars=JSON.parse(localStorage.getItem(prefs)||"[]");if(Array.isArray(stars))next.favorites=stars.filter(id=>assets.has(id));}catch{}
      const draft=getDraft(st,next);
      if(draft&&JSON.stringify(m)!==JSON.stringify(draft)){
        if(await confirm("Вернуть черновик?","В этой вкладке есть изменения без записи в мир. Загрузить их поверх сохранённой карты?")){
          next.map=draft;next.dirty=true;next.undo=[JSON.stringify(m)];
        }else clearDraft(st);
      }
    }
    u.plan=plan;
    if(roam&&!w&&!focus)recallVisit(st,next);
    cam.setWorkshop?.(true);cam.setPlan(u.plan);cam.yaw=.36;cam.pitch=.57;cam.updateMatrices();
    if(focus)next.selected=[focus];
    if(next.map.expansive||next.map.entryView||pose){
      refresh();
      const goal=pose||currentView(st)||(next.lower||u.plan?tierFrame(cam,st.dioramaData.nodes):next.map.entryView);
      if(!pose&&goal&&roam)approach(st,parent,goal);
      else if(!pose&&cam.jumpTo)cam.jumpTo({tx:0,ty:13,tz:0,yaw:.18,pitch:.59,dist:Math.max(28,Math.max(m.width,m.depth)*.62)});
      flyEntrance(st,{pose:goal,immediate:!!pose});ctx.frame();
    }else refresh(true);
    if(focus){target(st,focus);ctx.frame();}
  }
  if(name==="tactics"&&w)return tacticalAction(el,ctx);
  if(w&&["back","maps","close","open","preview","edit","follow","tool","asset","tab"].includes(name))stopTactics(w);
  if(name==="tier"&&w&&(id==="lower"||id==="upper")){
    switchView(st,refresh,id);ctx.frame();return;
  }
  if(name==="deck"&&w){changeDeck(st,Number(id),reducedMotion());ctx.frame();return;}
  if(name==="slice"&&w?.cut){
    if(id==="flip")w.cut.side*=-1;
    else w.cut.level=Math.max(-1000,Math.min(1000,w.cut.level+Number(id)));
    refresh();return;
  }
  if(name==="local"&&w){
    const val=value(el);
    if(k==="budget"||k==="detailRange") setGraphicsChoice(w,k,val);
    if(["still","stats","reveal"].includes(k))w[k]=val;
    if(k==="axis")w.cut=val?{axis:val,level:val==="y"?round(cam.ty+3,.25):0,side:1}:null;
    if(k==="level"&&w.cut&&el.value&&Number.isFinite(val))w.cut.level=Math.max(-1000,Math.min(1000,val));
    refresh();return;
  }
  if(name==="enter"&&!w){
    const landing=cityEntrance(parent);
    const m=landing||normalizeMap(scenesForDistrict(makeMap(parent,parent.name,"sky-auto",320,parent.id)));
    return open(m,"",{roam:true,generated:!landing});
  }
  if(name==="edit"&&gm&&w?.roam&&!w.saving){
    const pose=cam.pose();
    if(w.generated){
      if(maps.length>=MAP_LIMITS.maps)throw Error("В районе уже 64 карты.");
      w.saving=true;
      try{await commit(validateMap(w.map));}finally{w.saving=false;}
    }
    return open(w.map,"",{pose,trail:w.trail});
  }
  if(name==="street"&&w||name==="entry"&&w){
    w.lower=false;u.plan=false;cam.setPlan(false);w.selected=[];refresh();
    flyEntrance(st,{street:name==="street"});ctx.frame();return;
  }
  if(name==="list"){
    u.maps=!u.maps;st.inspCollapsed=false;refresh();return;
  }
  if(name==="open"&&!w)return open(byId(id));
  if((name==="back"||name==="maps")&&w){
    if(w.saving)return;
    if(w.preview){togglePreview();return;}
    if(w.dirty&&w.edit&&!await persist())return;
    if(name==="back"&&w.trail?.length){
      const last=w.trail.at(-1),m=parentOf(st).districtMaps?.find(m=>m.id===last.id);
      if(m)return open(m,"",{...last,trail:w.trail.slice(0,-1)});
    }
    keepVisit(st);
    if(name==="back"&&u.returnView?.direct){
      u.workshop=null;st.drag=null;u.edgeWheel=null;
      return ctx.returnCity();
    }
    if(name==="maps"&&u.returnView)u.returnView.direct=false;
    u.workshop=null;u.maps=true;u.plan=false;st.inspCollapsed=false;st.drag=null;
    st.dioramaSelId="site-0";st.dioramaHovId="";cam.setWorkshop?.(false);cam.setPlan(false);
    refresh();ctx.fitCity();return;
  }
  if(name==="close"){if(await persist())await close();return;}
  if(name==="info"&&w){st.inspCollapsed=!st.inspCollapsed;refresh();return;}
  if(name==="plan"&&w){
    if(w.edit||w.tactics){u.plan=!u.plan;cam.setPlan(u.plan);refresh(true);}
    else{switchView(st,refresh,"plan");ctx.frame();}
    return;
  }
  if(name==="fit"&&w){w.lower=false;refresh(true);return;}
  if(name==="focus"&&w){
    const focus=id||w.selected.at(-1),v=st.dioramaData.nodes.find(o=>o.id===focus);
    if(!v)return;
    w.selected=[focus];target(st,focus);refresh();return;
  }
  if(name==="follow"&&w){
    const v=st.dioramaData.nodes.find(o=>o.id===id);
    if(!v?.targetMapId)return;
    if(w.preview&&v.targetMapId!==w.map.id){ui.notifications?.info("Переход виден игрокам. Откройте другую карту из редактора.");return;}
    if(v.targetMapId===w.map.id){
      if(w.lower&&!st.dioramaData.nodes.some(n=>n.id===v.targetNodeId)){w.lower=false;refresh();}
      if(v.targetNodeId){w.selected=[v.targetNodeId];target(st,v.targetNodeId);}
      refresh(!v.targetNodeId);return;
    }
    if(w.dirty&&!await persist())return;
    return open(parentOf(st).districtMaps?.find(m=>m.id===v.targetMapId),v.targetNodeId,{roam:w.roam,trail:[...(w.trail||[]),{id:w.map.id,pose:cam.pose(),roam:w.roam,lower:w.lower,views:w.views,plan:u.plan}].slice(-32)});
  }
  if(!gm)return;
  function togglePreview(){
    if(!gm)return;
    const saved=w.preview?w.editorView:null;
    w.editorView=w.preview?null:{pose:cam.pose?.(),plan:u.plan};
    w.preview=!w.preview;w.edit=!w.preview;st.inspCollapsed=w.preview;
    w.lower=false;w.views=undefined;
    if(saved){u.plan=saved.plan;cam.setPlan(u.plan);if(saved.pose)cam.jumpTo(saved.pose);}
    useTool(w,"select");w.selected=[];refresh();
  }
  if(name==="preview"&&w){togglePreview();return;}
  if(name==="export"){const m=w?.map||byId(id);if(m)storeMap(m);return;}
  if(!w){
    if(name==="removeMap"){
      if(byId(id)&&await confirm("Удалить карту?","Карта и входящие переходы к ней будут удалены. Сцены Foundry сохранятся.")){
        await commit(byId(id),true);refresh();
      }
      return;
    }
    if(!["new","import","copyMap"].includes(name))return;
    if(maps.length>=MAP_LIMITS.maps)throw Error("В районе уже 64 карты.");
    if(u.creating)return;
    u.creating=true;
    try{
      let m;
      if(name==="new"){
        const size=Number(get("size"));
        if(!Number.isFinite(size)||size<24||size>500)throw Error("Укажите размер от 24 до 500.");
        const template=get("template");
        const sky=floatingPlan(template);
        const seed=get("seed")||(sky?uid():"Рассвет");
        const draft=makeMap(parent,get("name"),template,size,seed,get(sky?"supports":"relief")||"auto");
        if(sky)draft.description+=" Зерно — "+seed.slice(0,128)+".";
        m=normalizeMap(draft.districtEntry?scenesForDistrict(draft):draft);
      }else{
        if(name==="import"){
          const file=await pickJSON();
          if(!file)return;
          if(file.size>MAP_LIMITS.bytes)throw Error("Карта превышает 32 МиБ.");
          m=ensureAssets(validateMap(JSON.parse(await file.text())));
        }else{m=structuredClone(byId(id));m.name=(m.name+" · копия").slice(0,160);}
        const old=m.id;m.id=uid();m.gmOnly=true;m.knownTo=[];
        for(const n of m.nodes){
          if(n.targetMapId===old)n.targetMapId=m.id;
          else if(name==="import"&&n.targetMapId)n.targetNodeId=n.targetMapId="";
        }
      }
      if(name!=="new"||cityEntrance(parent))m.districtEntry=false;
      await commit(m);
      await open(m);
    }finally{u.creating=false;}
    return;
  }
  if(!w.edit)return;
  if(name==="save")return persist();
  const m=w.map,sel=w.selected,chosen=sel.at(-1);
  const n=m.nodes.find(o=>o.id===chosen),layer=m.layers.find(l=>l.id===id);
  const active=activeNodes(w),before=JSON.stringify(m);
  const fieldValue=k?value(el):null;
  if(k&&el.type==="number"&&(!el.value||!Number.isFinite(fieldValue)||fieldValue<Number(el.min)||fieldValue>Number(el.max))){
    refresh();throw Error("Значение вне диапазона "+el.min+" … "+el.max+".");
  }
  try{
    switch(name){
      case "studio":
        w.page=id;
        if(id==="plot")startPlot(w);
        else if(w.tool==="draft")useTool(w,"select");
        break;
      case "reshape":reshape(w,id,parent);break;
      case "plot":usePlot(w,id,parent);break;
      case "revise":case "discard":{
        const at=id.indexOf("."),key=id.slice(0,at);
        if(extras.includes(key))editRow(w,key,id.slice(at+1),name==="discard",parent);
        break;
      }
      case "omit":w.points.splice(Number(id),1);refreshPlot(w);break;
      case "plotOpt":
        if(w.tool!=="draft")startPlot(w);
        if(["count","seed","floors"].includes(k)&&!Number.isInteger(fieldValue))throw Error("Укажите целое число.");
        setPlot(w,k,fieldValue);break;
      case "stages":scenesForDistrict(m);break;
      case "phase":changeSun(w,parent,"phase",id);break;
      case "sky":changeSun(w,parent,k,fieldValue);break;
      case "resetSky":m.profiles=m.profiles.filter(o=>o.id!==phaseFor(m,parent));break;
      case "download":case "bake":{
        const cell=Number(get("cell")),walls=!!st.host.querySelector('[data-wf="walls"]')?.checked;
        if(!Number.isFinite(cell)||cell<.25||cell>20)throw Error("Укажите размер клетки от 0,25 до 20.");
        if(w.exporting)return;
        w.exporting=true;
        try{
          if(name==="bake"&&w.dirty&&!await persist())return;
          const {exportBattlemap}=await import("./battlemap.mjs");
          if(w!==st.city.workshop)return;
          await exportBattlemap(st,{mode:name==="bake"?"scene":"download",atlasId:aid,checkTarget:name==="bake"?()=>ctx.checkSaved(w):checkTarget,confirm,cell,walls});
        }finally{w.exporting=false;}
        return;
      }
      case "remember":
        if(cam.plan)throw Error("Перейдите в объёмный вид, чтобы сохранить ракурс.");
        m.entryView=cam.pose();
        break;
      case "resetView":delete m.entryView;break;
      case "zero":w.plane=0;w.grounded=true;break;
      case "lift":liftPlane(w,n);w.grounded=false;break;
      case "relief":w.landKind=id;break;
      case "brush":
        if(["raise","lower","smooth","flatten","paint","cut","restore"].includes(id)){
          useTool(w,"terrain");w.brush=id;
        }
        break;
      case "fringe":
        m.terrain??=plainTerrain(w.landSeed);
        m.terrain.fringe=!!fieldValue;
        w.landVersion++;
        break;
      case "conform":
        for(const target of active)target.y=placeY({...w,plane:0,grounded:true},target.x,target.z);
        break;
      case "landscape":case "resetLand":{
        const previous={...m};
        if(m.base==="void")m.base="obsidian";
        const terrain=name==="resetLand"?plainTerrain(w.landSeed):generateLandscape(m,w.landKind,w.landSeed,w.amplitude);
        terrain.fringe=m.terrain?.fringe!==false;
        m.terrain=terrain;
        if(w.follow)settle(m.nodes.filter(o=>!isLocked(m,o)),previous,m);
        w.landVersion++;w.brushPoint=null;
        break;
      }
      case "landBase":{
        const previous={...m};
        m.base=fieldValue;
        if(w.follow)settle(m.nodes.filter(o=>!isLocked(m,o)),previous,m);
        w.landVersion++;w.brushPoint=null;
        break;
      }
      case "repeat":repeatSelection(w,get("layout"),Number(get("copies")),Number(get("pitch")));break;
      case "blueprint":saveBlueprint(w,get("blockName"));break;
      case "dropBlock":if(await confirm("Удалить чертёж?","Постройки на картах останутся на месте."))dropBlueprint(id);break;
      case "insert":currentLayer(w);insertBlueprint(w,id,cam);useTool(w,"move");break;
      case "replace":replaceGeometry(w,get("replacement"));break;
      case "undo":case "redo":if(rewind(w,name==="redo"))track(st);refresh();return;
      case "option":option(w,k,fieldValue);refreshPlot(w);break;
      case "field":{
        if(w.tab==="map"&&["ambient","sky","hasTraffic","fog"].includes(k)){changeSun(w,parent,k,fieldValue);break;}
        const resize=w.tab==="map"&&["width","depth","base"].includes(k);
        const previous=resize?{...m}:null;
        changeField(w,n,k,fieldValue);
        if(resize){
          if(w.follow)settle(m.nodes.filter(o=>!isLocked(m,o)),previous,m);
          w.landVersion++;
          w.radius=Math.max(w.radius,Math.ceil(Math.hypot(m.width,m.depth)/128*10)/10);
        }
        break;
      }
      case "tab":
        if(id==="studio"){
          if(!w.page||w.page==="plot")startPlot(w);
          else{useTool(w,"select");w.tab=id;}
        }else if(id==="land")useTool(w,"terrain");
        else{if(w.tool==="terrain"||w.tool==="draft")useTool(w,"select");w.tab=id;}
        break;
      case "tool":useTool(w,id);break;
      case "grid":w.grid=!w.grid;break;
      case "snap":w.snap=!w.snap;break;
      case "asset":if(assets.has(id)){w.asset=id;useTool(w,"place");}break;
      case "star":
        w.favorites=w.favorites.includes(id)?w.favorites.filter(v=>v!==id):[...w.favorites,id];
        try{localStorage.setItem(prefs,JSON.stringify(w.favorites));}catch{}
        break;
      case "center":case "drop":{
        if(name==="drop"&&assets.has(id))w.asset=id;
        const p=name==="center"?{x:round(cam.tx,w.snap?m.grid:.01),z:round(cam.tz,w.snap?m.grid:.01)}:snapped(w,cam,el.dataset.x,el.dataset.y);
        if(!p)throw Error("Переместите камеру выше рабочей плоскости.");
        stamp(w,p);useTool(w,"move");w.tab="props";break;
      }
      case "select":select(w,m.nodes.find(n=>n.id===id),!!el.dataset.multi);useTool(w,"select");break;
      case "all":w.selected=st.dioramaData.nodes.filter(n=>!n.locked&&!n.scenery).map(n=>n.id);break;
      case "turn":
        if(w.tool==="place"){w.yaw=(w.yaw+Number(id))%360;w.ghost=null;}
        else transform(active,{yaw:rad(Number(id))});break;
      case "grow":transform(active,{scale:Number(id)});break;
      case "nudge":{
        const start=w.grounded?active.map(v=>ground(m,v.x,v.z)):null;
        transform(active,{dx:id==="left"?-m.grid:id==="right"?m.grid:0,dz:id==="up"?-m.grid:id==="down"?m.grid:0,dy:id==="lift"?m.grid:id==="lower"?-m.grid:0});
        if(start)active.forEach((v,i)=>{v.y=round(v.y+ground(m,v.x,v.z)-start[i]);});
        break;
      }
      case "copy":u.clipboard=copyBlock(w);ui.notifications?.info("Выделение скопировано.");break;
      case "duplicate":case "paste":{
        const block=name==="duplicate"?copyBlock(w):u.clipboard;
        if(!block?.nodes?.length)throw Error("Выберите объекты и нажмите Ctrl C.");
        if(name==="paste")currentLayer(w);
        pasteBlock(w,block,m.grid*2,m.grid*2,name==="paste");
        repairTargets([...maps.filter(o=>o.id!==m.id).map(o=>({id:o.id,nodes:o.nodes.map(n=>({id:n.id}))})),m]);
        useTool(w,"move");w.tab="props";break;
      }
      case "delete":deleteNodes(w);break;
      case "group":case "ungroup":{
        const group=name==="group"?uid():"";for(const t of active)t.groupId=group;break;
      }
      case "align":case "equal":{
        const axis=name==="align"?(id==="x"?"z":"x"):id;
        active.sort((a,b)=>a[axis]-b[axis]);
        if(active.length<2)break;
        const lo=active[0][axis],hi=active.at(-1)[axis];
        active.forEach((v,i)=> { v[axis] = round(name==="align"?(lo+hi)/2:lo+i*(hi-lo)/(active.length-1)); });
        break;
      }
      case "command":if(k==="assign"&&fieldValue)for(const v of active)v.layerId=fieldValue;break;
      case "lock":{const t=m.nodes.find(v=>v.id===id);if(t)t.locked=!t.locked;break;}
      case "layer":{
        w.layer=id;
        if(layer?.when&&layer.when!=="always"&&layer.when!==phaseFor(m,parent))changeSun(w,parent,"phase",layer.when);
        break;
      }
      case "show":layer.visible=!layer.visible;break;
      case "seal":layer.locked=!layer.locked;break;
      case "newLayer":w.layer=uid();m.layers.push({id:w.layer,name:"Слой "+(m.layers.length+1),visible:true,locked:false,gmOnly:false});break;
      case "removeLayer":
        if(m.layers.length<=1||[m.nodes,...extras.map(k=>m[k])].some(list=>list.some(n=>n.layerId===id)))throw Error("Оставьте хотя бы один слой. Удалять можно только пустые.");
        m.plans=m.plans?.filter(p=>p.layerId!==id)||[];
        m.layers=m.layers.filter(l=>l.id!==id);w.layer=m.layers[0].id;break;
      case "edge":w.edge=id;break;
      case "cut":m.links=m.links.filter(l=>l.id!==id);w.edge="";break;
      case "scene":{
        const scene=game.scenes.get(n?.sceneId);
        if(!scene)throw Error("Выберите сцену.");
        if(!await persist())return;
        await scene.view();await close();return;
      }
      case "party":{
        const {placeParty}=await import("../commorragh/arrival.mjs");
        await placeParty(game.scenes.get(n?.sceneId),n.arrivalX||0,n.arrivalY||0,confirm,checkTarget);return;
      }
      case "newScene":{
        if(!n||!await confirm("Создать сцену?","Новая площадка появится в каталоге Foundry. Старая сцена сохранится."))return;
        checkTarget();
        const data=(await import("../commorragh/tactics.mjs")).tacticalScene(n,{atlasId:aid,kind:get("kind")});
        Object.assign(data.flags["warhammer-dbc"].commorragh,{nodeId:parent.id,mapId:m.id,siteId:n.id});
        const scene=await foundry.documents.Scene.create(data,{renderSheet:false,keepEmbeddedIds:true});
        if(scene)Object.assign(n,{sceneId:scene.id,arrivalX:1500,arrivalY:2100});
        break;
      }
      default:return;
    }
    guard(w);track(st,before,sel);
  }catch(err){
    w.map=JSON.parse(before);w.layer=w.map.layers.find(l=>l.id===w.layer)?.id||w.map.layers[0].id;
    w.landVersion++;refresh();throw err;
  }
  refresh(name==="landscape"||name==="resetLand");
}
