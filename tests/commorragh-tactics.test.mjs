import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tacticalScene } from "../module/apps/sector/webway/commorragh/tactics.mjs";
import { planArrival } from "../module/apps/sector/webway/commorragh/arrival.mjs";
import { stampDioramaCluster, autoConnectDioramaLinks } from "../module/apps/sector/webway/webway-diorama-generator.mjs";

test("Боевые карты используют актуальный слой сцены, сохраняют проход и привязку",()=>{
  const saved=globalThis.foundry;
  try {
    for(const modern of [true,false]){
      globalThis.foundry=modern?{documents:{Level:class{}}}:undefined;
      for(const [kind,count] of [["docks",46],["arena",60],["spire",54]]){
        const scene=tacticalScene({name:"Вход",id:"a"},{atlasId:"id",kind});
        assert.equal(scene.walls.length,count);
        assert.equal(scene.active,false);
        assert.equal(scene.navigation,false);
        assert.equal(scene.flags["warhammer-dbc"].commorragh.nodeId,"a");
        const img=modern?scene.levels[0].background.src:scene.background.src;
        if(modern)assert.equal(scene.levels[0]._id,scene.initialLevel);
        assert.equal(img,"systems/warhammer-dbc/assets/sector/commorragh-battlemaps/"+kind+".webp");
        const bytes=readFileSync(new URL("../assets/sector/commorragh-battlemaps/"+kind+".webp",import.meta.url));
        assert.equal(bytes.subarray(8,12).toString(),"WEBP");
        assert.ok(scene.walls.every(w=>w.c.every((v,i)=>v>=0&&v<=(i%2?scene.height:scene.width))));
      }
    }
  }finally{globalThis.foundry=saved;}
});

test("Отряд занимает свободные клетки на новом уровне, сохраняя исходные документы",()=>{
  const source={_id:"x",name:"Тень",x:30,y:20,width:1,height:1,level:"old",elevation:22,_movementHistory:[1]};
  const input={toObject:()=>({...source})};
  const scene={width:3200,height:2400,grid:{size:100},walls:[],tokens:[{x:1500,y:2100}],
    levels:{get:()=>({id:"ground",elevation:{bottom:0}})}};
  const output=planArrival(scene,[input,input,input],1500,2100);
  assert.equal(new Set(output.map(o=>o.x+"."+o.y)).size,3);
  assert.ok(output.every(o=>o.level==="ground"&&o.elevation===0&&!o._id&&!o._movementHistory&&(o.x!==1500||o.y!==2100)));
  assert.equal(source.x,30);
  assert.throws(()=>planArrival(scene,[input],4000,100),/краем/);
});

test("Автоматические мосты и штампы учитывают владения, солнца и Врата Кхейна",()=>{
  const d={id:"commorragh",links:[],nodes:["kabal_spire","incubus_shrine","ilmaea_sun","khaines_gate","dysjunction_chasm","bone_pits"]
    .map((archetype,i)=>({archetype,id:String(i),x:i,y:0,z:0,realm:i===5?"Порт":"Шпиль"}))};
  autoConnectDioramaLinks(d);
  assert.deepEqual(d.links.map(l=>[l.fromId,l.toId]),[["0","1"]]);
  const stamped=stampDioramaCluster(d,{x:6,z:0,realm:"Порт",seed:"test"});
  assert.ok(stamped.nodes.length&&stamped.nodes.every(n=>n.realm==="Порт"));
  assert.ok(stamped.links.some(l=>l.fromId==="5"));
});
