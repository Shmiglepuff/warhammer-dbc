import { blocks, dropBlueprint, insertBlueprint, liftPlane, repeatSelection, replaceGeometry, saveBlueprint } from "../module/apps/sector/webway/workshop/blueprints.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../module/apps/sector/webway/commorragh/engine.mjs";
import { normalizeMap, validateMap, validateMaps, projectMaps } from "../module/apps/sector/webway/workshop/data.mjs";
import { workAction, repairTargets } from "../module/apps/sector/webway/workshop/commands.mjs";
import {
  assets, activeNodes, createWorkspace, copyBlock, deleteNodes, localView, makeMap,
  pasteBlock, record, rewind, select, templates, transform
} from "../module/apps/sector/webway/workshop/model.mjs";
import {
  down, draftKey, move, renderMap, snapped, stamp, up
} from "../module/apps/sector/webway/workshop/session.mjs";

const parent = sample().nodes[0];
function fixture() {
  return normalizeMap({
    id:"avenue", name:"Проспект", gmOnly:false,
    layers:[{id:"floor"}, {id:"roof"}],
    nodes:[
      {id:"a", name:"Арка", kitId:"gate", x:-10, layerId:"floor", targetMapId:"avenue", targetNodeId:"b"},
      {id:"b", name:"Алтарь", kitId:"lamp", x:10, layerId:"floor"},
      {id:"c", name:"Башня", kitId:"watch", x:36, layerId:"roof", gmOnly:true}
    ],
    links:[
      {id:"ab", fromId:"a", toId:"b", oneway:true, hidden:true},
      {id:"bc", fromId:"b", toId:"c"}
    ]
  });
}

test("Все шаблоны с одним зерном воспроизводят размещение, идентификаторы новых карт независимы", () => {
  const shape = map => map.nodes.map(({x,y,z,rotationY,scale,kitId,archetype}) => [x,y,z,rotationY,scale,kitId,archetype]);
  for (const [type,title] of templates) {
    const make = seed => validateMap(normalizeMap(makeMap(parent,title,type,80,seed)));
    const first = make("Тьма"), second = make("Тьма");
    assert.ok(first.gmOnly);
    assert.notEqual(first.id,second.id);
    assert.deepEqual(shape(first),shape(second),type);
    assert.ok(first.nodes.every(n=>!n.kitId || assets.has(n.kitId)),type);
    if (type === "empty") assert.equal(first.nodes.length,0);
    else if (type === "overview") assert.equal(first.nodes.length,7);
    else {
      assert.ok(first.nodes.length > 50);
      assert.notDeepEqual(shape(first), shape(make("Пламя")),type);
    }
  }
});

test("Перенос старых семи зданий сохраняет привязку и личные названия только у ведущей", () => {
  const interiors = [{id:"site-2",name:"Тайная лаборатория",sceneId:"secretScene",arrivalX:234,arrivalY:450}];
  const map = normalizeMap(makeMap({...parent,interiors},"Обзор","overview"));
  const n = map.nodes[2];
  assert.deepEqual([n.notes,n.sceneId,n.arrivalX,n.arrivalY],["Тайная лаборатория","secretScene",234,450]);
  const [publicMap] = projectMaps([{...map,gmOnly:false}]);
  assert.equal(publicMap.nodes.length,7);
  assert.doesNotMatch(JSON.stringify(publicMap),/Тайная лаборатория|secretScene|arrival|sceneId|notes/);
});

test("Общий центр поворота и масштаба, скрытые слои и фиксация выделения", () => {
  const w = createWorkspace(fixture(),true);
  const [a,b,c] = w.map.nodes;
  for (const n of w.map.nodes) n.groupId = "set";
  select(w,a);
  assert.deepEqual(w.selected,["b","c","a"]);
  w.map.layers[1].locked = true;
  assert.deepEqual(activeNodes(w),[a,b]);
  transform(activeNodes(w),{yaw:Math.PI/2,scale:2,dx:1,dy:3,dz:-5});
  assert.deepEqual([a.x,a.y,a.z,a.scale],[1,3,15,2]);
  assert.deepEqual([b.x,b.y,b.z,b.scale],[1,3,-25,2]);
  assert.deepEqual([c.x,c.y,c.z,c.scale],[36,0,0,1]);
  transform([a],{scale:1000});
  transform([b],{scale:.00001});
  assert.deepEqual([a.scale,b.scale],[12,.05]);
  w.map.layers[1].visible = false;
  const view = localView(parent,w,w.map);
  assert.deepEqual(view.nodes.map(n=>n.id),["a","b"]);
  assert.deepEqual(view.links.map(l=>l.id),["ab"]);
  assert.deepEqual(w.selected,["b","a"]);
  select(w,b,false,true);
  assert.deepEqual(w.selected,["b"]);
  b.locked = true;
  deleteNodes(w);
  assert.equal(w.map.nodes.length,3);
});

test("Буфер обмена между картами копирует внутренние рёбра, группы и переходы по новым id", () => {
  const w = createWorkspace(fixture(),true);
  w.map.nodes[0].groupId = w.map.nodes[1].groupId = "pair";
  w.map.nodes[0].knownTo = ["alice"];
  select(w,w.map.nodes[0]);
  const block = copyBlock(w);
  assert.equal(block.links.length,1);
  const next = createWorkspace(normalizeMap({id:"roof", name:"Крыши", layers:[{id:"second"}]}),true);
  pasteBlock(next,block,5,-10,true);
  const [a,b] = next.map.nodes;
  assert.notEqual(a.id,"a");
  assert.notEqual(b.id,"b");
  assert.notEqual(a.groupId,"pair");
  assert.equal(a.groupId,b.groupId);
  assert.equal(a.layerId,"second");
  assert.deepEqual([a.x,a.z,b.x,b.z],[-5,-10,15,-10]);
  assert.deepEqual([a.targetMapId,a.targetNodeId],["roof",b.id]);
  const [edge] = next.map.links;
  assert.notEqual(edge.id,"ab");
  assert.deepEqual([edge.fromId,edge.toId,edge.hidden,edge.oneway],[a.id,b.id,true,true]);
  assert.deepEqual(next.selected,[a.id,b.id]);
  a.knownTo.length = 0;
  assert.deepEqual(block.nodes[0].knownTo,["alice"]);
  assert.deepEqual(w.map.nodes[0].knownTo,["alice"]);
  next.selected = [b.id];
  deleteNodes(next);
  assert.equal(a.targetNodeId,"");
  assert.equal(next.map.links.length,0);
  validateMaps([next.map,w.map]);
});

test("Локальная цель без id карты переносится к копии, при удалении очищается, сдвиг не меняет точный угол", () => {
  const w = createWorkspace(fixture(),true);
  const a = w.map.nodes[0];
  a.targetMapId = "";
  a.rotationY = Math.PI/7;
  transform([a],{dx:1});
  assert.equal(a.rotationY,Math.PI/7);
  w.selected = ["a","b"];
  pasteBlock(w,copyBlock(w));
  const [copy,goal] = w.map.nodes.slice(-2);
  assert.equal(copy.targetNodeId,goal.id);
  w.selected = ["b"];
  deleteNodes(w);
  assert.equal(a.targetNodeId,"");
  assert.equal(copy.targetNodeId,goal.id);
  validateMap(w.map);
});

test("Один ряд заполняет пролёт, шаг, высота и поворот согласованы, переполнение не меняет карту", () => {
  const w = createWorkspace(normalizeMap({id:"walls"}),true);
  Object.assign(w,{line:1,asset:"wall",plane:3,scale:2});
  const distance = assets.get(w.asset).width*w.scale, length = distance*3.25;
  stamp(w,{x:10,z:0},{x:10,z:length});
  assert.equal(w.map.nodes.length,3);
  assert.ok(w.map.nodes.every(n=>n.x===10 && n.y===3 && n.rotationY===-Math.PI/2));
  assert.ok(Math.abs(w.map.nodes[1].z - length/2) < .001);
  assert.ok(Math.abs(w.map.nodes[0].scaleX*3*distance - length) < distance*.002);
  w.spacing = 4;
  stamp(w,{x:0,z:0},{x:16,z:0});
  assert.deepEqual(w.map.nodes.slice(3).map(n=>n.x),[2,6,10,14]);
  assert.equal(w.selected.length,4);
  const before = structuredClone(w.map);
  assert.throws(()=>stamp(w,{x:0,z:0},{x:3400,z:0}), /помещается/);
  assert.deepEqual(w.map,before);
  w.map.layers[0].locked = true;
  assert.throws(()=>stamp(w,{x:0,z:0}),/слой/);
  assert.equal(w.map.nodes.length,7);
});

test("История не добавляет пустых действий, новая ветка очищает повтор и ограничивает память", () => {
  const w = createWorkspace(fixture(),true);
  const step = x => {
    const before = JSON.stringify(w.map);
    w.map.nodes[0].x = x;
    return record(w,before);
  };
  assert.equal(step(-10),false);
  assert.ok(step(1) && step(2));
  assert.ok(rewind(w));
  assert.equal(w.map.nodes[0].x,1);
  assert.ok(rewind(w,true));
  assert.equal(w.map.nodes[0].x,2);
  rewind(w);
  step(3);
  assert.equal(rewind(w,true),false);
  for (let i=4; i<100; i++) step(i);
  assert.ok(w.undo.length <= 60);
  assert.equal(w.dirty,true);
});

test("Удалённые карты и удалённые цели восстанавливаются без потери действующих переходов", () => {
  const m = fixture(), other = normalizeMap({id:"other",nodes:[{id:"tower"}]});
  m.nodes[1].targetMapId = "missing";
  m.nodes[1].targetNodeId = "tower";
  m.nodes[2].targetMapId = "other";
  m.nodes[2].targetNodeId = "missing";
  validateMaps(repairTargets([m,other]));
  assert.deepEqual(m.nodes.map(n=>[n.targetMapId,n.targetNodeId]),[["avenue","b"],["",""],["other",""]]);
});

// Keep browser storage, the camera and Foundry writes in memory. All edits,
// rendering state, snapping, pointer actions and validation run through the editor.
function editor(t, gm = true) {
  const storage = () => {
    const items = new Map();
    return {getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)};
  };
  const warnings = [], env = {
    game:{world:{id:"world"},user:{id:gm?"gm":"player"}}, localStorage:storage(), sessionStorage:storage(),
    ui:{notifications:{warn:message=>warnings.push(message),info:()=>{}}},
    document:{documentElement:{classList:{contains:()=>true}}}
  };
  for (const [key,value] of Object.entries(env)) {
    const old = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old ? Object.defineProperty(globalThis,key,old) : delete globalThis[key]);
  }
  const fields = {name:"Порт",template:"empty",size:"80",seed:"518"};
  const district = {...parent,districtMaps:gm?[fixture()]:projectMaps([fixture()])};
  const st = {
    atlasId:"atlas",city:{source:{campaign:{rev:"0"},nodes:[district]},district:district.id},dioramaStrata:new Set(["mid"]),
    dioramaCam:{
      plan:true, tx:10,tz:10, vh:100,dist:10, setWorkshop(){},setPlan(){},updateMatrices(){},fitWorkshop(){},
      intersectCameraPlane:(x,z,_depth,y)=>[x,y,z],rayDir:()=>[0,-1,0],jumpTo(){},flyTo(){}
    },
    host:{querySelector(sel) {
      const name = sel.match(/data-wf="(\w+)"/)?.[1];
      return name ? {value:fields[name]} : null;
    }}
  };
  let saved = 0;
  const ctx = {
    st,gm,checkTarget(){},frame(){},fitCity(){},close(){},confirm:async()=>true,
    read:()=>structuredClone(st.city.source),
    save:async data=>{
      data.campaign.rev = String(++saved);
      st.city.source = data;
      return true;
    },
    redraw(){st.dioramaData = renderMap(st,st.city.source.nodes[0],gm);}
  };
  async function act(name,id="",extra={}) {
    return workAction(name,{dataset:{id},...extra},ctx);
  }
  function field(key,value) {
    const checkbox = typeof value === "boolean";
    return act("field","",{dataset:{wf:key},type:checkbox?"checkbox":"text",value,checked:value});
  }
  return {ctx,st,act,field,warnings,maps:()=>st.city.source.nodes[0].districtMaps,saved:()=>saved};
}

test("Настоящие команды создания, прав, группировки, копирования, фиксации и отмены", async t => {
  const {st,act,field,maps,saved} = editor(t);
  await act("new");
  const w = st.city.workshop;
  assert.equal(w.map.name,"Порт");
  assert.equal(maps().length,2);
  assert.equal(saved(),1);
  await act("tab","map");
  await field("grant-alice",true);
  await act("tab","props");
  await act("asset","gate");
  await act("center");
  await field("gmOnly",true);
  await field("grant-alice",true);
  await act("duplicate");
  await act("all");
  await act("group");
  const [a,b] = w.map.nodes;
  assert.ok(a.groupId && a.groupId === b.groupId);
  await act("select",a.id);
  assert.equal(w.selected.length,2);
  await act("lock",b.id);
  const x = b.x;
  await act("nudge","right");
  assert.deepEqual([a.x,b.x],[11,x]);
  await act("undo");
  assert.equal(w.map.nodes[0].x,10);
  await act("redo");
  assert.equal(w.map.nodes[0].x,11);
  assert.ok(sessionStorage.getItem(draftKey(st)));
  assert.ok(await act("save"));
  assert.equal(saved(),2);
  assert.equal(sessionStorage.getItem(draftKey(st)),null);
  assert.equal(w.dirty,false);
  assert.deepEqual(maps()[1].knownTo,["alice"]);
  assert.deepEqual(maps()[1].nodes[0].knownTo,["alice"]);
  assert.equal(maps()[1].nodes[1].locked,true);
});

test("Черновик переживает ошибку сохранения, смена ревизии блокирует перезапись", async t => {
  const {ctx,st,act,field,maps} = editor(t);
  await act("open","avenue");
  await act("select","a");
  await field("name","Исправление");
  const key = draftKey(st);
  ctx.save = async()=>false;
  await assert.rejects(act("save"), /Черновик/);
  assert.equal(st.city.workshop.saving,false);
  assert.equal(maps()[0].nodes[0].name,"Арка");
  assert.ok(sessionStorage.getItem(key));
  st.city.workshop = null;
  await act("open","avenue");
  assert.equal(st.city.workshop.map.nodes[0].name,"Исправление");
  assert.equal(st.city.workshop.dirty,true);
  st.city.source.campaign.rev = "4";
  await assert.rejects(act("save"),/другой сессии/);
  assert.equal(maps()[0].nodes[0].name,"Арка");
  assert.ok(sessionStorage.getItem(key));
});

test("Импорт открывает закрытую копию, обновляет внутренние ссылки и отклоняет неизвестные модели", async t => {
  const {ctx,act,maps,saved} = editor(t);
  const input = fixture();
  input.knownTo = ["alice"];
  input.nodes[1].targetMapId = "foreign";
  input.nodes[1].targetNodeId = "door";
  ctx.pickJSON = async()=>({size:10000,text:async()=>JSON.stringify(input)});
  await act("import");
  const copy = maps()[1];
  assert.notEqual(copy.id,input.id);
  assert.equal(copy.gmOnly,true);
  assert.deepEqual(copy.knownTo,[]);
  assert.equal(copy.nodes[0].targetMapId,copy.id);
  assert.equal(copy.nodes[0].targetNodeId,"b");
  assert.equal(copy.nodes[1].targetMapId,"");
  assert.equal(copy.nodes[1].targetNodeId,"");
  await act("back");
  input.nodes[0].kitId = "missing-kit";
  await assert.rejects(act("import"),/библиотеки/);
  assert.equal(saved(),1);
  await act("removeMap",copy.id);
  assert.equal(maps().length,1);
  assert.equal(maps()[0].id,"avenue");
});

test("Просмотр и клиент игрока не могут изменить район командами редактирования", async t => {
  const {st,act,maps,saved} = editor(t,false);
  const before = structuredClone(maps());
  await act("open","avenue");
  const w = st.city.workshop;
  assert.equal(w.edit,false);
  assert.equal(st.dioramaData.nodes.length,2);
  assert.equal(st.dioramaData.links.length,0);
  w.selected = ["a","b"];
  for (const name of ["delete","preview","duplicate","save","newLayer","group","new"]) await act(name);
  assert.equal(w.edit,false);
  assert.equal(saved(),0);
  assert.deepEqual(w.map,before[0]);
  assert.deepEqual(maps(),before);
});

test("Предпросмотр ведущей скрывает тайные здания и проходы, не меняет полную карту", async t => {
  const {st,act,maps} = editor(t);
  await act("open","avenue");
  await act("preview");
  assert.equal(st.city.workshop.edit,false);
  assert.deepEqual(st.dioramaData.nodes.map(n=>n.id),["a","b"]);
  assert.equal(st.dioramaData.links.length,0);
  assert.equal(st.city.workshop.map.nodes.length,3);
  await act("back");
  assert.equal(st.city.workshop.edit,true);
  assert.deepEqual(st.city.workshop.map,maps()[0]);
});

test("Закрытие из предпросмотра сохраняет полную рабочую карту с приватными изменениями", async t => {
  const {ctx,act,field,maps,saved} = editor(t);
  let closed = false;
  ctx.close = () => { closed = true; };
  await act("open","avenue");
  await act("select","c");
  await field("notes","Опись тайника");
  await act("preview");
  await act("close");
  assert.ok(closed);
  assert.equal(saved(),1);
  assert.equal(maps()[0].nodes[2].notes,"Опись тайника");
  assert.equal(maps()[0].links[0].hidden,true);
});

test("Изменения во время записи остаются в черновике новой редакции до следующего сохранения", async t => {
  const {ctx,st,act,field,maps,saved} = editor(t);
  await act("open","avenue");
  await act("select","a");
  await field("name","Обновление 1");
  const save = ctx.save;
  let proceed;
  ctx.save = async data => {
    await new Promise(resolve=>{proceed = resolve;});
    return save(data);
  };
  const first = act("save");
  assert.ok(st.city.workshop.saving);
  assert.equal(await act("save"),false);
  await field("name","Обновление 2");
  proceed();
  assert.equal(await first,false);
  assert.equal(maps()[0].nodes[0].name,"Обновление 1");
  assert.equal(st.city.workshop.map.nodes[0].name,"Обновление 2");
  assert.ok(st.city.workshop.dirty);
  const draft = JSON.parse(sessionStorage.getItem(draftKey(st)));
  assert.equal(draft.rev,st.city.source.campaign.rev);
  assert.equal(draft.map.nodes[0].name,"Обновление 2");
  ctx.save = save;
  assert.ok(await act("save"));
  assert.equal(maps()[0].nodes[0].name,"Обновление 2");
  assert.equal(saved(),2);
});

test("Перемещение мышью обновляет только изображение до отпускания, затем один шаг истории", async t => {
  const {st,ctx,act,warnings} = editor(t);
  await act("open","avenue");
  await act("tool","move");
  const w = st.city.workshop;
  assert.deepEqual(snapped(w,st.dioramaCam,2.4,-5.7),{x:2,z:-6});
  const surf = {style:{}};
  assert.ok(down(st,{button:0},surf,-10,0));
  assert.equal(st.drag.id,"a");
  assert.equal(st.drag.mode,"wk-transform");
  assert.ok(move(st,{},surf,-3,5));
  assert.equal(w.map.nodes[0].x,-10);
  assert.equal(st.dioramaData.nodes[0].x,-3);
  assert.ok(up(st,{},st.drag,{},ctx.redraw));
  assert.equal(w.map.nodes[0].x,-3);
  assert.equal(w.map.nodes[0].z,5);
  assert.equal(w.undo.length,1);
  assert.deepEqual(warnings,[]);
  validateMap(w.map);
  await act("undo");
  assert.equal(w.map.nodes[0].x,-10);
});

test("Чертёж сохраняет внутренние связи, удаляет приватные поля и переносится на новый ярус", t => {
  editor(t);
  const w=createWorkspace(fixture(),true);
  w.selected=["a","b"];
  Object.assign(w.map.nodes[0],{notes:"Ключ",lore:"Предание",knownTo:["Y"],sceneId:"x"});
  saveBlueprint(w,"Врата");
  const [b]=blocks();
  assert.equal(b.links.length,1);
  assert.equal(b.nodes.length,2);
  assert.equal(b.nodes[0].targetMapId,"");
  assert.equal(b.nodes[0].sceneId,"");
  assert.deepEqual(b.nodes[0].knownTo,[]);
  assert.equal(b.nodes[0].lore+b.nodes[0].notes,"");
  assert.equal(w.map.nodes[0].notes,"Ключ");
  const dest=createWorkspace(fixture(),true);
  dest.plane=12;dest.layer="roof";
  insertBlueprint(dest,b.id,{tx:50,tz:10});
  const inserted=activeNodes(dest);
  assert.equal(inserted.length,2);
  assert.ok(inserted.every(n=>n.y===12 && n.layerId==="roof" && !["a","b"].includes(n.id)));
  assert.equal(dest.map.links.at(-1).fromId,inserted[0].id);
  assert.equal(dest.map.links.at(-1).toId,inserted[1].id);
  validateMap(dest.map);
  dropBlueprint(b.id);
  assert.equal(blocks().length,0);
});
test("Кольцо поворачивает группы вокруг центра, а ярусы сохраняют высоту и собственные связи",()=>{
  const w=createWorkspace(fixture(),true);
  w.selected=["a","b"];
  repeatSelection(w,"ring",4,12);
  assert.equal(w.selected.length,8);
  assert.equal(w.map.links.length,5);
  assert.equal(new Set(w.selected).size,8);
  assert.deepEqual(activeNodes(w).filter((_,i)=>!(i%2)).map((n,i)=>[n.x+activeNodes(w)[i*2+1].x,n.z+activeNodes(w)[i*2+1].z]),[[0,0],[24,-24],[0,-48],[-24,-24]]);
  w.selected=["a"];
  repeatSelection(w,"tower",3,6);
  assert.deepEqual(activeNodes(w).map(n=>n.y),[0,6,12]);
  liftPlane(w,activeNodes(w).at(-1));
  assert.ok(w.plane>12);
  replaceGeometry(w,"lamp");
  assert.ok(activeNodes(w).every(n=>n.kitId==="lamp"));
  validateMap(w.map);
  const before=JSON.stringify(w.map);
  assert.throws(()=>repeatSelection(w,"tower",81,1));
  assert.throws(()=>repeatSelection(w,"x",3,0));
  w.selected=w.map.nodes.map(n=>n.id);
  assert.throws(()=>repeatSelection(w,"z",80,1));
  assert.equal(JSON.stringify(w.map),before);
});
