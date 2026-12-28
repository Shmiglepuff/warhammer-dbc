import test from "node:test";
import assert from "node:assert/strict";
import {getTurnBudget,buildResetTurnBudgetUpdate} from "../module/combat/auto-combat/budget.mjs";
import {NECRON_VEHICLES} from "../module/constants/necrons/vehicles.mjs";
import {VEHICLE_TRAITS} from "../module/constants/vehicle-traits.mjs";
import {collectVehicleTraitFlags} from "../module/data/derived/vehicle/traits-effects.mjs";
import {prepareVehicleData} from "../module/data/derived/vehicle/index.mjs";

for (const state of ["stunned","helpless","unconscious","stupor","pinned","normal"]) {
  test("Неполный ход и состояние "+state,()=>{
    const actor={type:"character",items:[],system:{conditions:{[state]:true}},flags:{"warhammer-dbc":{aeternumEffects:[{mods:{half:1}}]}}};
    const c={id:"test",actor,getFlag:()=>({ap:2,react:1})};
    const n=state==="normal"||state==="pinned"?1:0;
    assert.equal(getTurnBudget(c).ap,n);
    assert.equal(buildResetTurnBudgetUpdate(c).next.apMax,n);
  });
}
const affected=[
  ["Doomsday Ark",50,0],["Monolith",50,0],["Obelisk",45,0],
  ["Tesseract Vault",45,0],["Triarch Stalker",0,2],["Seraptek Heavy Construct",50,2]
];
for(const [name,rating,legs] of affected) {
  for(const old of [true,false])test(name+" / "+(old?"0.9.21":"новая карточка"),()=>{
    const v=NECRON_VEHICLES.find(x=>x.name.includes(name));
    const a={type:"vehicle",system:structuredClone(v.system),items:[]};
    if(old){
      if(rating)a.items.push({type:"vehicleTrait",name:`Autonomous (${rating}/${rating}/${rating})`,system:{rating:0,effects:{}}});
      if(legs)a.items.push({type:"vehicleTrait",name:"Multi-Legged (2)",system:{rating:0,effects:{}}});
    }else{
      for(const row of v._traits.filter(t=>["Autonomous","Multi-Legged"].includes(t.name))){
        const it=structuredClone(VEHICLE_TRAITS.find(t=>t.name.split("/").some(n=>n.trim()===row.name)));
        for(const k of ["rating","rating2","rating3"])if(row[k]!=null)it.system[k]=row[k];
        a.items.push(it);
      }
    }
    const tf=collectVehicleTraitFlags(a,a.system);
    assert.deepEqual([tf.autonomousBS,tf.autonomousOperate,tf.autonomousAwareness],[rating,rating,rating]);
    assert.equal(tf.spdDamageReduce,legs);
    a.system.chassis.spdDamage=3;
    prepareVehicleData(a);
    assert.equal(a.system.derived.autonomousBS,rating);
    assert.equal(a.system.derived.effSpd,a.system.chassis.spd-3+legs);
  });
}
test("Описания пользователя и другой источник не восстанавливаются по имени",()=>{
  for (const [book,description] of [["necrons","Ручная"],["custom",""]]) {
    const a={items:[{type:"vehicleTrait",name:"Autonomous (50/50/50)",system:{description,rating:0,effects:{}}}]};
    assert.equal(collectVehicleTraitFlags(a,{book}).autonomous,false);
  }
});

import {cryptekState} from "../module/necrons/cryptek-tab.mjs";
import {patch920} from "../module/seed/libraries/necrons.mjs";
import {ALL_CRYPTEK_POWERS,CRYPTEK_ANTITHETICS} from "../module/constants/necrons/arcana-powers.mjs";

for(const [which,flags,cost] of [
  ["без отметок",{},0], ["пустой список",{manualFields:[]},0],
  ["ручная цена",{manualFields:["cost"]},1],["явный запрет",{lockSync:true},1]
]) test("Карточки 0.9.20 с нулевой ценой, "+which,()=>{
  const free=[...ALL_CRYPTEK_POWERS,...CRYPTEK_ANTITHETICS].filter(x=>x.cost===0);
  assert.equal(free.length,16);
  for(const p of free){
    const doc={type:"techPower",id:p.id,name:p.fullName||p.name,flags:{"warhammer-dbc":flags},
      system:{book:"necrons",discipline:p.discipline,cryptekTag:p.tag||"theorem",cost:1,cognitionCost:1}};
    const want={...doc,system:{...doc.system,cost:0,cognitionCost:0}};
    assert.equal(cryptekState({system:{},items:[doc]}).powers[0].cost,cost);
    const patch=patch920(doc,want,{});
    assert.equal(patch["system.cost"]??1,cost);
    assert.equal(patch["system.cognitionCost"]??1,cost);
  }
});
