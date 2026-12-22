import test from "node:test";
import assert from "node:assert/strict";
import {
  PLANET_LAYERS, PLANET_PALETTES, PLANET_RECIPES, normalizePlanetArt, resolvePlanetArt,
  createPlanetArt, randomizePlanetArt, mixPlanetArt
} from "../module/apps/sector/planet-art.mjs";
import {WORLD_CLASSES, WORLD_ENVIRONMENTS} from "../module/constants/star-system.mjs";

const layers = ["relief","ocean","climate","clouds","cities","sky","rings","anomaly"];
const colors = ["palette","land","sea","air","light"];
const keys = ["version","seed", ...layers, ...colors].sort();
const world = id => PLANET_RECIPES.find(p => p.id===id).recipe;

function check(recipe) {
  assert.deepEqual(Object.keys(recipe).sort(),keys);
  assert.equal(recipe.version,1);
  assert.ok(Number.isInteger(recipe.seed) && recipe.seed>=1 && recipe.seed<=999999);
  for(const key of layers){
    const row=recipe[key];
    assert.equal(row.length,3);
    assert.ok(Number.isInteger(row[0]) && row[0]>=0 && row[0]<=6);
    assert.ok(row.slice(1).every(v=>Number.isFinite(v) && v>=0 && v<=1));
  }
  for(const key of colors)assert.match(recipe[key],/^#[0-9a-f]{6}$/);
  assert.deepEqual(recipe,JSON.parse(JSON.stringify(recipe)));
}

test("Planet designer exposes all 48 modes, distinct palettes and complete editable templates",()=>{
  assert.deepEqual(PLANET_LAYERS.map(x=>x.key),layers);
  for(const row of PLANET_LAYERS){
    assert.equal(new Set(row.modes).size,7);
    assert.equal(row.modes[0],"Выкл");
    assert.ok(row.modes.every(label=>/[а-яё]/i.test(label)));
    for(let i=1;i<=6;i++)assert.ok(PLANET_RECIPES.some(p=>p.recipe[row.key][0]===i),row.key+" "+i);
  }
  assert.ok(PLANET_PALETTES.length>=28 && PLANET_RECIPES.length>=48);
  for(const entries of [PLANET_PALETTES,PLANET_RECIPES]){
    assert.equal(new Set(entries.map(p=>p.id)).size,entries.length);
    assert.equal(new Set(entries.map(p=>p.label)).size,entries.length);
  }
  assert.equal(new Set(PLANET_PALETTES.map(p=>colors.map(k=>p[k]).join())).size,PLANET_PALETTES.length);
  assert.ok(new Set(PLANET_RECIPES.map(p=>p.group)).size>=6);
  for(const p of PLANET_RECIPES){
    check(p.recipe);
    assert.deepEqual(normalizePlanetArt(p.recipe),p.recipe);
    assert.ok(PLANET_PALETTES.some(q=>colors.every(k=>q[k]===p.recipe[k])));
    assert.ok(Object.isFrozen(p.recipe) && layers.every(k=>Object.isFrozen(p.recipe[k])));
  }
});

test("Normalization strips non-visual data, repairs invalid slots, owns its arrays and preserves zero",()=>{
  const noisy={seed:1234567.9, cloud:"ignored", relief:["8",.73,-3,9], cities:[0,0,0],
    rings:[2.2,Infinity,1.31], anomaly:[null,NaN,{}], sky:"x", palette:"#00ffAA",
    sea:"unexpected", system:{}, flags:{}, version:0};
  const clean=normalizePlanetArt(noisy);
  check(clean);
  assert.deepEqual(clean.relief,[6,.73,0]);
  assert.deepEqual(clean.cities,[0,0,0]);
  assert.equal(clean.seed,999999);
  assert.equal(clean.rings[0],2);
  assert.equal(clean.rings[2],1);
  assert.equal(clean.palette,"#00ffaa");
  clean.cities[0]=4;
  assert.equal(noisy.cities[0],0);
  assert.equal(resolvePlanetArt(null),null);
  assert.equal(resolvePlanetArt(undefined),null);
  assert.deepEqual(resolvePlanetArt(noisy).palette,[0,1,170/255]);
  for(const invalid of [undefined, null, [], {}, "text", 0, false, {seed:Symbol("x")}])check(normalizePlanetArt(invalid));
});

test("A fixed seed produces a repeatable world and independent locks for all 10 controls",()=>{
  const input=world("reef"), keysToLock=[...layers,"seed","colors"];
  const varied=randomizePlanetArt(input,{seed:319});
  check(varied);
  assert.deepEqual(varied,randomizePlanetArt(input,{seed:319}));
  assert.notDeepEqual(varied,randomizePlanetArt(input,{seed:318}));
  assert.deepEqual(randomizePlanetArt(input,{locked:keysToLock}),input);
  for(const name of keysToLock){
    const out=randomizePlanetArt(input,{seed:319,locked:[name]});
    for(const key of keys){
      const lock=name===key || (name==="colors" && colors.includes(key));
      assert.deepEqual(out[key],lock?input[key]:varied[key]);
    }
  }
});

test("Mixing interpolates continuous values and colours without manufacturing unrelated modes",()=>{
  const a=normalizePlanetArt(world("jungle")), b=normalizePlanetArt(world("saturn"));
  a.land="#000000"; b.land="#ffffff";
  assert.deepEqual(mixPlanetArt(a,b,-.8),a);
  assert.deepEqual(mixPlanetArt(a,b,1.5),b);
  assert.equal(mixPlanetArt(a,b,.5).land,"#808080");
  assert.deepEqual(mixPlanetArt(a,b,1,{locked:new Set([...layers,"seed","colors"])}),a);
  const mid=mixPlanetArt(a,b,.5,{locked:["rings","colors","seed"]});
  check(mid);
  assert.equal(mid.seed,a.seed);
  assert.deepEqual(mid.rings,a.rings);
  assert.equal(mid.land,a.land);
  assert.equal(mid.relief[0],a.relief[0]);
  assert.equal(mid.sky[0],b.sky[0]);
  assert.equal(mid.relief[1],(a.relief[1]+b.relief[1])*.5);
  for(const k of layers){
    assert.ok([a[k][0],b[k][0]].includes(mid[k][0]));
    assert.notEqual(mid[k],a[k]);
    assert.notEqual(mid[k],b[k]);
  }
});

test("All DBC world classes and environments initialize without retaining documents or GM data",()=>{
  for(const worldClass of Object.keys(WORLD_CLASSES))for(const worldEnv of Object.keys(WORLD_ENVIRONMENTS)){
    check(createPlanetArt({system:{bodyType:"planet",worldClass,worldEnv}}));
  }
  const doc={id:"stable",name:"Океан",system:{worldClass:"hive",worldEnv:"ice",secrets:["hidden"]}};
  const frozen=structuredClone(doc),out=createPlanetArt(doc);
  assert.deepEqual(doc,frozen);
  assert.equal(out.ocean[0],2);
  assert.equal(out.cities[0],2);
  assert.deepEqual(out,createPlanetArt({id:"stable",worldClass:"hive",worldEnv:"ice"}));
  assert.equal(createPlanetArt({name:"Океан"}).ocean[0],1);
  assert.equal(createPlanetArt({bodyType:"gasGiant",climate:"cold"}).relief[0],6);
  assert.equal(createPlanetArt({bodyType:"moon"}).relief[0],4);
  assert.equal(createPlanetArt({bodyType:"planetoid",atmospherePresence:"none"}).sky[0],0);
  assert.equal(createPlanetArt({shattered:true,worldEnv:"ocean"}).anomaly[0],6);
  assert.equal(createPlanetArt({bodyType:"planet",worldClass:"forge"}).cities[0],3);
  assert.equal(createPlanetArt({bodyType:"planet",atmosphereType:"corrosive"}).sky[0],4);
});
