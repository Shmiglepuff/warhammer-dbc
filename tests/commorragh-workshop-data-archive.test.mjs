import test from "node:test";
import assert from "node:assert/strict";
import { sample, importCampaign } from "../module/apps/sector/webway/commorragh/engine.mjs";
import { normalizeMap } from "../module/apps/sector/webway/workshop/data.mjs";
import { preparePersonal } from "../module/apps/sector/webway/commorragh/personal.mjs";
import { publishCity, primeCity, loadCity } from "../module/apps/sector/webway/commorragh/archive.mjs";

// Documents and IndexedDB stay in memory. Use the real projection, compression,
// Web Crypto and cache paths without writing to a live Foundry world.
function mockWorld(t) {
  const keys = new Map(), gmDocs = new Map(), warnings = [];
  const db = {
    close() {},
    transaction() {
      const tx = { objectStore: () => ({
        get: key => ({result:keys.get(key)}),
        add: (value,key) => keys.set(key,value)
      }) };
      queueMicrotask(() => tx.oncomplete());
      return tx;
    }
  };
  const indexedDB = { open() {
    const request = {result:db};
    queueMicrotask(() => request.onsuccess());
    return request;
  } };
  const gm = {id:"gm",isGM:true};
  const player = id => ({
    id, name:id, isGM:false,
    getFlag() { return this.publicKey; },
    async setFlag(ns,k,value) { this.publicKey = value; }
  });
  const alice = player("alice"), bob = player("bob");
  const pack = {
    collection:"world.dbc-commorragh", documentName:"JournalEntry", ownership:{PLAYER:"NONE",TRUSTED:"NONE"},
    async getDocuments({_id}) { return [gmDocs.get(_id)]; }
  };
  const game = {
    user:gm, users:[gm,alice,bob], journal:[], packs:new Map([[pack.collection,pack]]),
    world:{id:"workshop"}
  };
  let serial = 0;
  const foundry = {
    utils:{randomID:()=>"rev"+(++serial)},
    documents:{ JournalEntry:{ async create(data, options) {
      const obj = {
        id:"doc"+(++serial),
        flags:structuredClone(data.flags),
        getFlag(ns,key) { return this.flags[ns][key]; },
        async update(changes) {
          this.flags["warhammer-dbc"].commorraghArchive = structuredClone(changes["flags.warhammer-dbc.commorraghArchive"]);
        }
      };
      if (options.pack) gmDocs.set(obj.id,obj);
      else game.journal.push(obj);
      return obj;
    } } }
  };
  const fixtures = { indexedDB, game, foundry, ui:{notifications:{warn:message=>warnings.push(message)}},
    CONST:{DOCUMENT_OWNERSHIP_LEVELS:{OBSERVER:2}} };
  for (const [k,v] of Object.entries(fixtures)) {
    const before = Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{value:v,configurable:true});
    t.after(() => before ? Object.defineProperty(globalThis,k,before) : delete globalThis[k]);
  }
  return {game,gm,alice,bob,gmDocs,warnings};
}

function makeProject() {
  const city = sample();
  const map = normalizeMap({
    id:"main", name:"Площадь", gmOnly:false, notes:"Заметка ведущей",
    nodes:[
      {id:"one",name:"Ярус",sceneId:"secretScene",notes:"Тайное место"},
      {id:"two",name:"Башня"},
      {id:"three",name:"Наблюдатель",gmOnly:true,knownTo:["alice"]}
    ],
    links:[{id:"edge",fromId:"one",toId:"two",hidden:true,label:"Лестница",knownTo:["alice"]}]
  });
  city.nodes[0].districtMaps = [map];
  return {dioramas:{commorragh:city}};
}
const maps = web => web.dioramas.commorragh.nodes[0].districtMaps;
const ledger = entry => entry.getFlag("warhammer-dbc","commorraghArchive");

test("Личную карту получает только адресат, включая разрешения внутри зданий и проходов", async t => {
  const {game,gm,alice,bob,warnings} = mockWorld(t);
  game.user = alice;
  assert.ok(await preparePersonal());
  game.user = gm;
  const world = makeProject();
  const first = await publishCity(world,null,"city");
  first();
  assert.equal(game.journal.length,1);
  const entry = game.journal[0];
  assert.equal(ledger(entry).reader,"alice");
  assert.equal(ledger(entry).current.map.version,1);
  assert.doesNotMatch(JSON.stringify([world,entry]), /Наблюдатель|Заметка ведущей|Тайное место|secretScene|Лестница/);
  game.user = bob;
  await primeCity(world);
  assert.deepEqual(loadCity(structuredClone(world)),world);
  game.user = alice;
  assert.deepEqual(loadCity(structuredClone(world)),world);
  await primeCity(world);
  const [personal] = maps(loadCity(structuredClone(world)));
  assert.equal(personal.nodes[2].name,"Наблюдатель");
  assert.equal(personal.links[0].label,"Лестница");
  assert.doesNotMatch(JSON.stringify(personal), /Заметка ведущей|Тайное место|secretScene/);
  game.user = gm;
  const next = loadCity(structuredClone(world));
  assert.equal(maps(next)[0].nodes[0].notes,"Тайное место");
  maps(next)[0].nodes[2].knownTo = [];
  maps(next)[0].links[0].knownTo = [];
  maps(next).push(normalizeMap({
    id:"loft",name:"Антресоль",knownTo:["alice"],
    nodes:Array.from({length:15},(_,i)=>({id:"row"+i,lore:"Рынок".repeat(900)}))
  }));
  (await publishCity(next,world.dioramas.commorragh,"city"))();
  assert.equal(ledger(entry).current.map.version,2);
  assert.equal(ledger(entry).previous.map.version,1);
  assert.doesNotMatch(JSON.stringify([next,entry]), /Антресоль|Наблюдатель|Тайное место|РынокРынок/);
  game.user = alice;
  await primeCity(next);
  const newer = maps(loadCity(structuredClone(next)));
  assert.equal(newer.length,2);
  assert.equal(newer[1].nodes[14].lore,"Рынок".repeat(900));
  assert.equal(newer[0].nodes.length,2);
  assert.equal(newer[0].links.length,0);
  game.user = gm;
  const revoked = loadCity(structuredClone(next));
  maps(revoked)[1].knownTo = [];
  (await publishCity(revoked,next.dioramas.commorragh,"city"))();
  assert.equal(ledger(entry).current.map,null);
  game.user = alice;
  await primeCity(revoked);
  assert.deepEqual(loadCity(structuredClone(revoked)),revoked);
  assert.deepEqual(warnings,[]);
});

test("После незавершённой публикации открывается предыдущая полная редакция, потерянный архив можно восстановить из JSON", async t => {
  const {gmDocs} = mockWorld(t);
  const world = makeProject();
  const json = JSON.stringify(world.dioramas.commorragh);
  (await publishCity(world,null,"city"))();
  const next = loadCity(structuredClone(world));
  maps(next)[0].nodes[0].notes = "Изменение";
  await publishCity(next,world.dioramas.commorragh,"city");
  const cold = await import("../module/apps/sector/webway/commorragh/archive.mjs?cold");
  let refreshed = false;
  await cold.primeCity(world,()=>{ refreshed = true; });
  assert.ok(refreshed);
  assert.equal(maps(cold.loadCity(structuredClone(world)))[0].nodes[0].notes,"Тайное место");
  assert.equal(maps(cold.loadCity(structuredClone(next)))[0].nodes[0].notes,"Изменение");
  gmDocs.clear();
  const recovery = await import("../module/apps/sector/webway/commorragh/archive.mjs?restore");
  const restored = {dioramas:{commorragh:importCampaign(json)}};
  await assert.rejects(recovery.publishCity(restored,world.dioramas.commorragh,"city"),/резервной копии/);
  (await recovery.publishCity(restored,world.dioramas.commorragh,"city","restore"))();
  assert.notEqual(restored.dioramas.commorragh.campaign.ref,world.dioramas.commorragh.campaign.ref);
  assert.deepEqual(maps(recovery.loadCity(structuredClone(restored))),maps(makeProject()));
});

test("Saving a long-open map follows a newly hydrated compendium entry",async t=>{
  const {game,gmDocs}=mockWorld(t);
  const W=makeProject();
  const first=await publishCity(W,null,"expire-test");first();
  const prior=W.dioramas.commorragh,ref=prior.campaign.ref;
  const pack=game.packs.get("world.dbc-commorragh");
  const old=gmDocs.get(ref),fresh={...old,flags:structuredClone(old.flags)};
  gmDocs.set(ref,fresh);
  pack.get=()=>undefined;
  pack.getDocument=async id=>gmDocs.get(id);
  const d=loadCity({dioramas:{commorragh:prior}}).dioramas.commorragh;
  d.title="После долгой сессии";
  const next={dioramas:{commorragh:d}};
  const check=await publishCity(next,prior,"expire-test");check();
  assert.equal(fresh.getFlag("warhammer-dbc","commorraghArchive").current.map.title,d.title);
  assert.notEqual(old.getFlag("warhammer-dbc","commorraghArchive").current.map.title,d.title);
});
