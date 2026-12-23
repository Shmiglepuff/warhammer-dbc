import test from "node:test";
import assert from "node:assert/strict";
import { makeMap, createWorkspace } from "../module/apps/sector/webway/workshop/model.mjs";
import { battlePlan, battleScene } from "../module/apps/sector/webway/workshop/battlemap.mjs";
import { altitude, defaultLevel, floorMap, hazardData, marked, metadata, sceneSpace, traceShot } from "../module/apps/sector/webway/workshop/tactical-space.mjs";
import { linked, liveView, movementAllowed, tacticalOverrides, tokenDestination, tokenName, visibleToken } from "../module/apps/sector/webway/workshop/tactical-live.mjs";
import { tacticalAction, tacticalEnabled, tacticalPanel, stopTactics } from "../module/apps/sector/webway/workshop/tactics.mjs";
import { pickWorkshop } from "../module/apps/sector/webway/workshop/viewport.mjs";
import { quickAttackDistance } from "../module/combat/auto-combat/quick-attack.mjs";

const parent={id:"spire",archetype:"black_heart_citadel",name:"Коршпур"};
const base={id:"local",name:"Переход",width:40,depth:20};
test("Быстрая атака DBC сохраняет сеточную меру в обычных сценах и учитывает перепад высоты в районе",t=>{
  const old=globalThis.canvas;
  t.after(()=>{globalThis.canvas=old;});
  globalThis.canvas={scene:{grid:{size:100,distance:2,units:"м"}},grid:{measurePath:()=>({distance:4})}};
  const a={center:{x:100,y:100},document:{elevation:4}},b={center:{x:300,y:100},document:{elevation:7}};
  assert.equal(quickAttackDistance(a,b),4);
  assert.equal(quickAttackDistance(a,b,true),5);
});
const play=nodes=>battlePlan({...base,nodes:nodes.map(([kitId,x=0,y=0,z=0],i)=>({id:"n"+i,kitId,x,y,z}))});

test("Коршпур и соседние районы экспортируют раздельные ярусы и собственные уровни видимости",()=>{
  for(const archetype of ["black_heart_citadel","grand_crucibael","coven_glass_spire","obsidian_starport","aelindrach_rift"]){
    const map=makeMap({...parent,archetype},parent.name,"metropolis",320,"QA");
    const plan=battlePlan(map);
    const imgs=plan.levels.map(l=>l._id+".webp"),s=battleScene(plan,imgs,"atlas",parent.id);
    assert.ok(s.levels.length>1&&s.levels.length<=6);
    assert.equal(s.initialLevel,defaultLevel);
    assert.equal(s.fog.mode,1);
    assert.equal(s.tokenVision,true);
    assert.ok(!s.active&&!s.navigation);
    assert.ok(s.walls.some(d=>d.door===1));
    assert.ok(s.lights.length&&s.lights.length<=96);
    assert.ok(s.regions.some(r=>r.behaviors.some(b=>b.type==="changeLevel")));
    const sorted=s.levels.slice().sort((a,b)=>altitude(a)-altitude(b));
    for(let i=1;i<sorted.length;i++)assert.equal(sorted[i-1].elevation.top,sorted[i].elevation.bottom);
    const ids=s.levels.map(l=>l._id);
    assert.equal(new Set(ids).size,ids.length);
    assert.ok(ids.every(id=>/^[a-zA-Z0-9]{16}$/.test(id)));
    assert.deepEqual(s.levels.map(l=>l.background.src),imgs);
    assert.ok([...s.walls,...s.lights,...s.regions].every(d=>d.levels.length&&d.levels.every(id=>ids.includes(id))));
    assert.deepEqual(plan.map.routes,[]);
    const one=battlePlan(map,{walls:false,multiple:false});
    assert.equal(one.levels.length,1);
    assert.equal(one.structures.length+one.walls.length,0);
    assert.ok(!one.regions.some(r=>r.behaviors.some(b=>b.type==="changeLevel")));
  }
});

test("Винтовой подъём не смешивает стены и свет разных ярусов. Пробитый участок остаётся открытым",()=>{
  const plan=play([["road"],["stairs"],["bridge",0,2.1],["wall"],["fence",0,3],["lamp"],["brazier",0,3],["wall-7"],["pit"],["gate-3"]]);
  const [street,roof]=plan.levels;
  assert.equal(altitude(roof),3);
  assert.deepEqual(plan.walls[0].levels,[street._id,roof._id]);
  assert.deepEqual(plan.walls[1].levels,[roof._id]);
  assert.equal(plan.walls[1].sight,0);
  assert.equal(plan.walls.length,2);
  assert.deepEqual(plan.lights.map(d=>d.levels),[[street._id],[roof._id]]);
  assert.ok(plan.regions.some(d=>metadata(d).kind==="hazard"));
  assert.equal(plan.structures.find(d=>d.door).ds,1);
  assert.ok(!floorMap(plan.map,street).nodes.some(n=>n.kitId==="bridge"));
  assert.ok(floorMap(plan.map,roof).nodes.some(n=>n.kitId==="bridge"));
});

test("Экспорт учитывает состояние города и не включает тайные ярусы, лампы, ворота и провалы",()=>{
  const map={...base,syncCity:true,layers:[{id:"street"},{id:"war",when:"assault"},{id:"private",gmOnly:true}],
    nodes:[{id:"g",kitId:"gate",layerId:"war"},{id:"b",kitId:"lamp",layerId:"war"},{id:"w",kitId:"wall",damage:90},
    ...["gate","lamp","bridge","pit"].map((kitId,i)=>({id:"x"+i,kitId,y:15,layerId:"private"}))]};
  const calm=battlePlan(map,{parent});
  assert.equal(calm.levels.length,1);
  assert.equal(calm.lights.length+calm.regions.length+calm.walls.length+calm.structures.length,0);
  const alarm=battlePlan(map,{parent:{...parent,siege:true}});
  assert.equal(alarm.lights.length,1);
  assert.equal(alarm.structures.find(d=>d.door).ds,2);
});

test("Наклонённые опоры совпадают с их проекцией в Foundry. Гашение света и пробоины не меняют исходную карту",()=>{
  const input={...base,nodes:[{id:"l",kitId:"lamp",tiltZ:90},{id:"b",kitId:"barricade",tiltX:30},{id:"d",kitId:"gate-3",z:6}]};
  const plan=battlePlan(input),scene=battleScene(plan,"background.webp","atlas");
  assert.equal(scene.lights[0].x,892);
  assert.equal(scene.lights[0].elevation,0);
  assert.ok(scene.walls[0].c[1]>scene.height/2);
  scene.lights[0].hidden=true;
  metadata(scene.walls[0]).breached=true;
  const changes=tacticalOverrides({scene,gm:true,level:{id:defaultLevel}});
  assert.equal(changes.get("l").unlit,true);
  assert.equal(changes.get("b").damage,100);
  assert.equal(changes.get("d").kitId,"gate-3");
  assert.equal(plan.map.nodes.find(n=>n.id==="b").damage,0);
  assert.ok(!input.nodes[0].unlit);
});

test("Прицел применяет метрические координаты, высоту, пробоины и открытые створки",()=>{
  const space=sceneSpace(base,{dimensions:{sceneRect:{x:50,y:30,width:400,height:200}}});
  const a=space.pixel({x:0,z:-2,y:0}),b=space.pixel({x:0,z:2,y:3});
  assert.deepEqual(space.world(a),{x:0,y:0,z:-2});
  const scene={walls:[{id:"bridge",c:[200,130,300,130],sight:20,door:1,ds:0,flags:marked({top:5,bottom:0})}]};
  const ray=()=>traceShot(a,b,scene,space,{level:defaultLevel});
  assert.deepEqual(ray(),{distance:5,delta:3,cover:"Преграда",barrier:"bridge"});
  scene.walls[0].ds=1;
  assert.equal(ray().cover,"Прямая линия");
  scene.walls[0].ds=0;metadata(scene.walls[0]).cover=true;
  assert.equal(ray().cover,"Укрытие");
  metadata(scene.walls[0]).top=1;
  assert.equal(ray().cover,"Прямая линия");
  const trap=hazardData(space,a,5,defaultLevel,{trap:true,hidden:true});
  assert.equal(trap.shapes[0].radius,50);
  assert.ok(trap.hidden&&trap.behaviors.some(b=>b.type==="pauseGame"&&b.system.once));
});

test("Режим боя уважает видимость Foundry, доступ к ярусам и актёрам, преграды и паузу",async t=>{
  const originalGame=globalThis.game,originalCanvas=globalThis.canvas;
  t.after(()=>{globalThis.game=originalGame;globalThis.canvas=originalCanvas;});
  const level={id:defaultLevel,elevation:{bottom:0,base:0,top:15},clampElevation:y=>y};
  let destination=null,blocked=false;
  const make=(id,change={})=>({id,level:level.id,name:id+" <цель>",depth:1,object:{visible:true,checkCollision:()=>blocked},
    getCenterPoint:({x=50,y=40}={})=>({x:x+10,y:y+10,elevation:0}),getSize:()=>({width:20,height:20}),
    getSnappedPosition:p=>p,getMovementOrigin:p=>p,canUserModify:()=>true,move:async p=>{destination=p;return true;},...change});
  const owned=make("mine",{isOwner:true}),other=make("other"),secret=make("secret",{isSecret:true});
  const scene={id:"live",isView:true,active:true,flags:marked({atlasId:"atlas",mapId:base.id,districtId:"spire"}),
    width:400,height:200,availableLevels:new Set([level]),tokens:[owned,other,secret,make("hidden",{hidden:true}),make("floor",{level:"other"})],
    grid:{distance:2},levels:[level],walls:[],lights:[],regions:[]};
  const scenes=[scene];scenes.get=id=>scenes.find(s=>s.id===id);
  globalThis.game={user:{isGM:false},scenes,paused:false};
  globalThis.canvas={scene,level,ready:true};
  const w=createWorkspace(play([]).map,false);
  const st={city:{district:"spire",workshop:w},dioramaData:{nodes:[],workshopMap:w.map}};
  const ctx={st,aid:"atlas",gm:false,redraw:()=>{}};
  const action=(id="",value)=>tacticalAction({dataset:{id},value},ctx);
  await action();
  const panel=tacticalPanel(st);
  assert.ok(tacticalEnabled(st));
  assert.deepEqual(liveView(w).tokens,[owned,other]);
  assert.ok(!panel.includes("<цель>")&&panel.includes("&lt;цель&gt;"));
  assert.doesNotMatch(panel,/secret|hidden|other &lt;цель|Взвести|Поставить токен/);
  assert.equal(tokenName(other,false),"Фигура");
  assert.equal(visibleToken(secret,level.id,false),false);
  assert.equal(linked({...scene,flags:marked({...metadata(scene),siteId:"individual"})},w.tactics),false);
  const point={x:100,y:70,elevation:0,level:level.id};
  await action("token",other.id);w.tactics.point=point;
  await action("move");assert.equal(destination,null);
  await action("token",owned.id);w.tactics.point=point;
  game.paused=true;await action("move");assert.equal(destination,null);
  game.paused=false;blocked=true;await action("move");assert.equal(destination,null);
  blocked=false;
  const dest=tokenDestination(owned,liveView(w),point);
  assert.equal(movementAllowed(owned,liveView(w),dest,{nodes:[],workshopMap:{...w.map,base:"void"}}),false);
  await action("move");assert.deepEqual(destination,{x:90,y:60,elevation:0,level:level.id});
  scene.availableLevels.clear();assert.equal(liveView(w),null);
  scene.active=false;assert.equal(linked(scene,w.tactics),false);
  await action();assert.ok(!w.tactics);assert.equal(w.tab,"props");
});

test("Летящие и предварительно показанные объекты не заслоняют выбор настоящих моделей",()=>{
  const data={nodes:[{id:"decor",x:0,y:5,z:0,kitId:"lamp",scenery:true},{id:"real",x:0,y:0,z:0,kitId:"lamp"}]};
  const camera={rayDir:()=>[0,-1,0],eye:[0,20,0]};
  assert.equal(pickWorkshop(camera,data,0,0),"real");
});

test("Переключение и закрытие районов снимает подписки и восстанавливает срез карты",async t=>{
  const originalGame=globalThis.game,originalHooks=globalThis.Hooks;
  t.after(()=>{globalThis.game=originalGame;globalThis.Hooks=originalHooks;});
  const active=new Map();
  let latest=0;
  globalThis.Hooks={
    on(name,callback){active.set(++latest,{name,callback});return latest;},
    off(name,id){assert.equal(active.get(id)?.name,name);active.delete(id);}
  };
  globalThis.game={user:{isGM:true},scenes:[]};
  const map=play([]).map,one=createWorkspace(map,true),two=createWorkspace(map,false);
  const cut=one.cut={axis:"x",level:1,side:-1};
  const st={level:2,city:{district:"spire",workshop:one}};
  const open=()=>tacticalAction({dataset:{}},{st,aid:"atlas",gm:true,redraw:()=>{}});
  await open();
  const count=active.size;
  assert.ok(count>0);
  await open();assert.equal(active.size,0);assert.equal(one.cut,cut);
  await open();assert.equal(active.size,count);
  st.city.workshop=two;
  await open();assert.equal(active.size,count);assert.equal(one.tactics,null);
  st.level=1;
  active.values().next().value.callback();
  assert.equal(active.size,0);
  stopTactics(two);assert.equal(active.size,0);
});
