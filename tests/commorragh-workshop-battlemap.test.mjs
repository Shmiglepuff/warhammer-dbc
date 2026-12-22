import test from "node:test";
import assert from "node:assert/strict";
import {
  battleCamera, battleLayout, battlePlan, battleScene, exportBattlemap
} from "../module/apps/sector/webway/workshop/battlemap.mjs";
import { makeMap } from "../module/apps/sector/webway/workshop/model.mjs";

function district() {
  return {
    id:"spire", name:"Башня", width:40, depth:20, gmOnly:true, notes:"private-note", knownTo:["alice"],
    hasTraffic:true, layers:[{id:"street"},{id:"back",visible:false},{id:"secret",gmOnly:true}],
    nodes:[
      {id:"one",kitId:"wall",x:-3,z:2,scale:2,scaleX:.5,sceneId:"secretScene",notes:"private building"},
      {id:"two",kitId:"fence-3",x:15,z:0,rotationY:Math.PI/2,scaleX:1.5},
      {id:"b",kitId:"barricade",x:0,z:-5,rotationY:Math.PI/4},
      {id:"gate",kitId:"gate",x:3,z:-2},
      {id:"hole",kitId:"wall-7",x:6,z:0},
      {id:"secret1",kitId:"wall",x:7,z:4,layerId:"secret",knownTo:["alice"]},
      {id:"secret2",kitId:"wall",x:9,z:4,layerId:"back"},
      {id:"secret3",kitId:"wall",x:11,z:4,gmOnly:true,knownTo:["alice"]}
    ],
    links:[
      {id:"walk",fromId:"one",toId:"two"},
      {id:"secret-link",fromId:"one",toId:"two",hidden:true,knownTo:["alice"]},
      {id:"secret-end",fromId:"one",toId:"secret3"}
    ]
  };
}

test("Боевая карта показывает только доступные объекты даже при экспорте частной карты", () => {
  const input = district(), before = structuredClone(input);
  const {map,walls} = battlePlan(input);
  assert.deepEqual(map.nodes.map(n=>n.id),["one","two","b","gate","hole"]);
  assert.deepEqual(map.links.map(l=>l.id),["walk"]);
  assert.deepEqual(map.layers.map(l=>l.id),["street"]);
  assert.equal(map.hasTraffic,false);
  assert.ok(map.nodes.every(n=>n.showLabel===false));
  assert.doesNotMatch(JSON.stringify(map),/private|secret|knownTo|alice|sceneId|notes|arrival/);
  assert.equal(walls.length,3);
  assert.deepEqual(input,before);
});

test("Проекция X/Z точно соответствует сетке и границам площадки при любой высоте", () => {
  for (const [width,depth,cell] of [[40,20,2],[36,72,1.5],[12,500,.25],[500,12,2],[500,500,20]]) {
    const map = {width,depth}, frame = battleLayout(map,cell);
    assert.ok(frame.grid>=20 && Number.isInteger(frame.grid));
    assert.ok(frame.imageWidth<=3072 && frame.imageHeight<=3072);
    assert.ok(frame.imageWidth*frame.imageHeight<=6*1024**2+3072);
    assert.ok(Math.abs(frame.width-width/cell*frame.grid)<=.5);
    assert.ok(Math.abs(frame.height-depth/cell*frame.grid)<=.5);
    const camera = battleCamera(map,frame.imageWidth,frame.imageHeight);
    for (const [x,z] of [[-.5,-.5],[0,0],[.5,.5],[.25,-.25]]) {
      for (const y of [-1000,0,1000]) {
        const out = camera.projectWorld(x*width,y,z*depth);
        assert.ok(Math.abs(out.x/camera.vw-(x+.5))<1e-6);
        assert.ok(Math.abs(out.y/camera.vh-(z+.5))<1e-6);
      }
    }
  }
  for (const bad of [0,.24,20.01,NaN,Infinity,"2"]) assert.throws(()=>battlePlan(district(),{cell:bad}),/клетки/);
});

test("Стены проходят по осям повёрнутых секций и совпадают с изображением", () => {
  const {layout,walls} = battlePlan(district());
  assert.deepEqual([layout.width,layout.height,layout.grid],[2000,1000,100]);
  assert.deepEqual(walls.map(w=>w.c),[
    [650,600,1050,600],
    [1750,200,1750,800],
    [929,321,1071,179]
  ]);
  assert.deepEqual(battlePlan(district(),{walls:false}).walls,[]);
});

test("Обрезание диагоналей не создаёт лишних стен на краях, совпадающие секции не дублируются", () => {
  const map = {id:"clip",width:20,depth:20,nodes:[
    {id:"a",kitId:"wall",x:9,z:0,rotationY:Math.PI/4},
    {id:"b",kitId:"wall",x:9,z:0,rotationY:Math.PI*1.25},
    {id:"c",kitId:"wall",x:14,z:3,rotationY:Math.PI/2},
    {id:"d",kitId:"wall",x:-14,z:0},
    {id:"e",kitId:"wall",x:0,z:-6,scaleX:12}
  ]};
  assert.deepEqual(battlePlan(map).walls.map(w=>w.c),[
    [809,641,1000,450],[0,200,1000,200]
  ]);
});

test("Сцена Foundry v14 неактивна, её фон закреплён на уровне, сетка совпадает с планом", () => {
  const map = makeMap({id:"district"},"Крепость","fortress",80);
  const frame = battlePlan(map,{cell:2});
  const scene = battleScene(frame,"worlds/test/battle.webp","atlas");
  assert.equal(scene.levels[0]._id,scene.initialLevel);
  assert.equal(scene.levels[0].background.src,"worlds/test/battle.webp");
  assert.equal(scene.active,false);
  assert.equal(scene.navigation,false);
  assert.equal(scene.padding,0);
  assert.ok(scene.walls.length>0);
  assert.equal(scene.width/scene.grid.size,40);
  assert.equal(scene.height/scene.grid.size,40);
  assert.equal(scene.grid.distance,2);
  assert.equal(scene.flags["warhammer-dbc"].commorragh.mapId,map.id);
  assert.doesNotMatch(JSON.stringify(scene),/knownTo|notes|sceneId|kitId|nodes/);
});

test("Без подтверждения, при смене карты и у игрока экспорт не обращается к WebGL или Foundry", async t => {
  const before = Object.getOwnPropertyDescriptor(globalThis,"game");
  const game = {user:{isGM:true},world:{id:"world"}};
  Object.defineProperty(globalThis,"game",{value:game,configurable:true});
  t.after(()=>before ? Object.defineProperty(globalThis,"game",before) : delete globalThis.game);
  const st = {city:{workshop:{map:district()}}};
  let release, checked = 0;
  const pending = exportBattlemap(st,{mode:"scene",confirm:async()=>new Promise(resolve=>{release=resolve;}),
    checkTarget:()=>checked++});
  await assert.rejects(exportBattlemap(st),/завершения экспорта/);
  release(false);
  assert.equal(await pending,null);
  assert.equal(checked,0);
  await assert.rejects(exportBattlemap(st,{mode:"scene",confirm:async()=>true,checkTarget:()=>false}),/изменилась/);
  game.user.isGM = false;
  await assert.rejects(exportBattlemap(st),/ведущей/);
});
