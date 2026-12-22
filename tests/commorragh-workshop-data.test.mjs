import test from "node:test";
import assert from "node:assert/strict";
import { importCampaign, projectCampaign, sample } from "../module/apps/sector/webway/commorragh/engine.mjs";
import { normalizeDioramaData } from "../module/apps/sector/webway/webway-diorama-data.mjs";
import { makeMap, templates } from "../module/apps/sector/webway/workshop/model.mjs";
import {
  MAP_LIMITS, normalizeMap, normalizeMaps, projectMaps, validateMap, validateMaps
} from "../module/apps/sector/webway/workshop/data.mjs";

function district() {
  return normalizeMaps([{
    id:"port", name:"Гавань", description:"Плавучий рынок", notes:"GM_ONLY порт", gmOnly:false,
    width:500, depth:12, grid:.25, ambient:.2, fog:0, base:"iron", sky:"blood", hasTraffic:true,
    layers:[
      {id:"city",name:"Город",locked:true},
      {id:"secretLayer",name:"GM_ONLY верх",gmOnly:true},
      {id:"off",name:"GM_ONLY низ",visible:false}
    ],
    nodes:[
      {id:"gate", name:"Врата", archetype:"webway_gate", modelVariant:"river", kitId:"Новый модуль / 42",
        scale:.05, scaleX:.1, scaleY:12, scaleZ:2, x:-1000, y:.735, z:1000, rotationY:Math.PI/7,
        inverted:true, glbFile:"commorragh/river.glb", glbScale:15, glbYOff:-2.5, tint:"#ff11Aa",
        notes:"GM_ONLY врата", sceneId:"secretScene", arrivalX:9876, arrivalY:1e6, locked:true, groupId:"secretGroup",
        layerId:"city", lore:"Для всех", subtitle:"Вход", targetMapId:"vault", targetNodeId:"entry",
        siege:true, uprising:true, damage:99, rift:true},
      {id:"tower",name:"Башня",targetMapId:"port",targetNodeId:"hiddenRoom"},
      {id:"hiddenRoom",name:"Чулан",gmOnly:true,knownTo:["readerA"]},
      {id:"secretTop",name:"GM_ONLY верхний этаж",layerId:"secretLayer",knownTo:["readerA"]},
      {id:"secretBottom",name:"GM_ONLY нижний этаж",layerId:"off"},
      {id:"key",targetMapId:"vault",targetNodeId:"secretItem"},
      {id:"street",targetMapId:"vault"}
    ],
    links:[
      {id:"bridge",fromId:"tower",toId:"gate",type:"chainbridge",oneway:true,closed:true},
      {id:"hiddenWay",fromId:"tower",toId:"gate",hidden:true,knownTo:["readerB"]},
      {id:"hiddenEnd",fromId:"tower",toId:"hiddenRoom",gmOnly:true,knownTo:["readerB"]},
      {id:"office",fromId:"tower",toId:"hiddenRoom",gmOnly:true,knownTo:["readerA"]},
      {id:"secretEdge",fromId:"tower",toId:"secretTop"}
    ]
  },{
    id:"vault", name:"Сокровищница", knownTo:["readerA"],
    nodes:[{id:"entry",name:"Ключник",targetMapId:"port",targetNodeId:"gate"},
      {id:"secretItem",gmOnly:true,knownTo:["readerB"]}]
  }]);
}

test("Старые районы остаются пустыми, новые карты изначально приватны", () => {
  const p = sample();
  for (const n of p.nodes) delete n.districtMaps;
  assert.ok(importCampaign(p).nodes.every(n => n.districtMaps.length === 0));
  const fresh = normalizeMap({id:"new"});
  assert.equal(fresh.gmOnly, true);
  assert.equal(fresh.layers.length, 1);
  assert.deepEqual(projectMaps([fresh]), []);
  assert.deepEqual(projectMaps([{...fresh, gmOnly:undefined}]), []);
});

test("Кампания и все шаблоны выдерживают сохранение, импорт и повторное открытие", () => {
  const city = sample(), n = city.nodes[0];
  const fromTemplates = templates.map(([type,name]) => normalizeMap(makeMap(n,name,type)));
  assert.equal(fromTemplates[1].nodes.length, 7);
  assert.equal(fromTemplates[1].links.length, 9);
  n.districtMaps = [...district(), ...fromTemplates];
  assert.deepEqual(validateMaps(n.districtMaps), n.districtMaps);
  const saved = importCampaign(JSON.stringify(city));
  assert.deepEqual(saved, city);
  assert.deepEqual(normalizeDioramaData(saved), city);
  saved.nodes[0].districtMaps[0].nodes[2].knownTo.length = 0;
  assert.deepEqual(n.districtMaps[0].nodes[2].knownTo, ["readerA"]);
});

test("Публичная проекция скрывает списки доступа, недоступные слои, цели и входящие связи", () => {
  const city = sample(), n = city.nodes[0];
  n.districtMaps = district();
  const source = structuredClone(city);
  const publicView = projectCampaign(city);
  const [port] = publicView.nodes[0].districtMaps;
  assert.equal(publicView.nodes[0].districtMaps.length, 1);
  assert.deepEqual(port.layers.map(l => l.id), ["city"]);
  assert.deepEqual(port.nodes.map(n => n.id), ["gate","tower","key","street"]);
  assert.deepEqual(port.links.map(l => l.id), ["bridge"]);
  assert.equal(port.links[0].closed && port.links[0].oneway, true);
  assert.equal(port.nodes[0].glbFile, "commorragh/river.glb");
  assert.equal(port.nodes[0].kitId, "Новый модуль / 42");
  assert.ok(port.nodes.every(n => !n.targetNodeId && !n.targetMapId));
  assert.doesNotMatch(JSON.stringify(port), /GM_ONLY|reader|vault|secret|hidden|knownTo|notes|sceneId|arrival|groupId|locked/);
  const viewA = projectCampaign(city, {userId:"readerA"});
  const [portA, treasury] = viewA.nodes[0].districtMaps;
  assert.deepEqual(portA.nodes.map(n => n.targetMapId), ["vault","port","","","vault"]);
  assert.deepEqual(portA.nodes.map(n => n.targetNodeId), ["entry","hiddenRoom","","",""]);
  assert.deepEqual(portA.links.map(l => l.id), ["bridge","office"]);
  assert.deepEqual(treasury.nodes.map(n => n.targetNodeId), ["gate"]);
  assert.doesNotMatch(JSON.stringify(viewA), /GM_ONLY|readerA|readerB|secret|knownTo|arrival|sceneId|notes/);
  const [portB] = projectMaps(n.districtMaps, {userId:"readerB"});
  assert.deepEqual(portB.links.map(l => l.id), ["bridge","hiddenWay"]);
  assert.doesNotMatch(JSON.stringify(portB), /hiddenRoom|vault|secret|GM_ONLY|reader/);
  assert.deepEqual(projectCampaign(viewA), viewA);
  assert.deepEqual(projectCampaign(normalizeDioramaData(viewA)), viewA);
  assert.deepEqual(city, source);
  n.gmOnly = true;
  assert.doesNotMatch(JSON.stringify(projectCampaign(city, {userId:"readerA"})), /Сокровищница|Плавучий рынок/);
});

test("Пустые публичные слои не возвращают скрытые здания при втором проходе", () => {
  const [map] = district();
  map.layers[0].visible = false;
  const view = projectMaps([map]);
  assert.equal(view[0].nodes.length, 0);
  assert.equal(view[0].layers.length, 1);
  assert.deepEqual(projectMaps(normalizeMaps(view)), view);
  assert.doesNotMatch(JSON.stringify(view), /GM_ONLY|secret|Город/);
});

test("Отдельная карта переносима, полный проект проверяет ссылки и типы до замены", () => {
  const [map] = district();
  assert.deepEqual(validateMap(map), map);
  assert.throws(() => validateMaps([map]), /цель/);
  for (const change of [
    m => m.ambient = .19, m => m.fog = NaN, m => m.width = 501, m => m.depth = 11,
    m => m.grid = 10.1, m => m.sky = "unknown", m => m.base = null, m => m.notes = "x".repeat(16001),
    m => m.extra = {}, m => m.knownTo = "reader", m => m.nodes[0].scale = 0, m => m.nodes[0].y = -1001,
    m => m.nodes[0].glbFile = "../sky.glb", m => m.nodes[0].kitId = {}, m => m.nodes[0].layerId = "gone",
    m => m.nodes[0].sceneId = {}, m => m.nodes[0].arrivalX = .5, m => m.nodes[0].tint = "#eef",
    m => m.links[0].fromId = "gone", m => m.links[0].toId = m.links[0].fromId,
    m => m.links[0].hidden = 1, m => m.nodes[0].targetNodeId = "absent", m => m.nodes[0].locked = 0,
    m => m.nodes[0].scaleZ = 12.1, m => m.nodes[0].notes = [], m => m.name = {}, m => m.nodes = {},
    m => m.layers = [], m => m.layers.push(m.layers[0]), m => m.links.push(m.links[0]),
    m => m.nodes.push(m.nodes[0]), m => m.layers[0].visible = "false"
  ]) {
    const city = sample();
    const maps = city.nodes[0].districtMaps = district();
    change(maps[0]);
    assert.throws(() => importCampaign(city), /[а-я]/i, String(change));
  }
});

test("64 карты, 800 объектов, 3200 связей и 16 слоёв без молчаливого усечения", () => {
  const make = (count, record) => Array.from({length:count}, (_,i) => record(i));
  const maps = make(MAP_LIMITS.maps, i => normalizeMap({id:"map"+i}));
  maps[0] = normalizeMap({
    id:"map0", layers:make(MAP_LIMITS.layers, i=>({id:"layer"+i})),
    nodes:make(MAP_LIMITS.nodes, i=>({id:"node"+i})),
    links:make(MAP_LIMITS.links, i=>({id:"link"+i,fromId:"node0",toId:"node1"}))
  });
  assert.deepEqual(validateMaps(maps), maps);
  for (const rows of [maps, maps[0].nodes, maps[0].links, maps[0].layers]) {
    rows.push({id:"overflow"});
    assert.throws(() => normalizeMaps(maps), /ограничение/);
    assert.throws(() => validateMaps(maps), /ограничение/);
    rows.pop();
  }
  assert.throws(() => importCampaign(" ".repeat(MAP_LIMITS.importBytes+1)), /64 МиБ/);
});
