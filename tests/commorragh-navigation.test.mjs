import { it } from "node:test";
import assert from "node:assert/strict";
import { ST } from "../module/apps/sector/webway/controller/controller-state.mjs";
import {
  focusCityDeck, handleDioramaAction, selectDioramaNode, exitDiorama
} from "../module/apps/sector/webway/controller/controller-diorama.mjs";
import { COMMORRAGH_DATA, COMMORRAGH_STRATA } from "../module/apps/sector/webway/webway-diorama-data.mjs";
import { DioramaCamera } from "../module/apps/sector/webway/diorama/diorama-camera.mjs";

const host = { querySelectorAll: () => [], querySelector: () => null };
function setup(plan = false) {
  const cam = new DioramaCamera();
  cam.resize(920, 740);
  cam.jumpTo({yaw: .14, pitch: .47});
  cam.setPlan(plan);
  cam.fitNodes(COMMORRAGH_DATA.nodes);
  Object.assign(ST, {
    host, level: 2, dioramaKey: "commorragh", city: {plan, tab:"atlas"}, dioramaCam: cam,
    dioramaData: COMMORRAGH_DATA, dioramaStrata: new Set(COMMORRAGH_STRATA.map(s => s.id)),
    dioramaSelId: "", dioramaLinkFrom: "old", dioramaHovId: "old", dioramaGhost: {}
  });
  return cam;
}

for (const plan of [false, true]) {
  it("Комморраг, все шесть ярусов умещаются в кадр после смены уровня" + (plan ? " на плане" : " в объёме"), () => {
    const cam = setup(plan);
    for (const id of [...COMMORRAGH_STRATA.map(s => s.id), "all"]) {
      focusCityDeck(id, host);
      assert.equal(ST.dioramaStrata.size, id === "all" ? 6 : 1);
      const visible = COMMORRAGH_DATA.nodes.filter(n => ST.dioramaStrata.has(n.stratum));
      assert.ok(visible.some(n => n.id === ST.dioramaSelId));
      assert.equal(ST.dioramaHovId, "");
      assert.equal(ST.dioramaLinkFrom, "");
      assert.equal(ST.dioramaGhost, null);
      assert.equal(cam.plan, plan);
      assert.ok(cam.fly);
      if (plan) assert.equal(cam.fly.lift, 0);
      for (let k=0; k<16; k++) cam.step(.05);
      assert.equal(cam.fly, null);
      for (const n of visible) {
        const p = cam.projectWorld(n.x, n.y, n.z);
        assert.ok(p.x>0 && p.x<cam.vw && p.y>0 && p.y<cam.vh && p.visible, n.id);
      }
    }
  });
}

it("Быстрые переходы продолжаются из текущего положения камеры, выбор места меняет ярус", () => {
  const cam = setup();
  focusCityDeck("ilmaea", host);
  cam.step(.05);
  const pose = cam.pose();
  focusCityDeck("abyss", host);
  assert.deepEqual(cam.fly.from, pose);
  assert.ok(cam.fly.lift > 0);
  const n = COMMORRAGH_DATA.nodes.find(n => n.stratum === "high");
  selectDioramaNode(n.id, host, {fly:false});
  assert.deepEqual([...ST.dioramaStrata], ["high"]);
  assert.equal(cam.fly.to.tx, n.x);
  cam.panByPixels(10, 0);
  assert.equal(cam.fly, null);
});

it("Фильтр нескольких ярусов не скрывает последнее доступное место", async () => {
  setup();
  ST.dioramaData = {...COMMORRAGH_DATA, nodes: COMMORRAGH_DATA.nodes.filter(n => n.stratum === "high")};
  focusCityDeck("high", host);
  focusCityDeck("abyss", host);
  const toggle = val => handleDioramaAction("diorama-toggle-stratum", {dataset:{val}}, host);
  await toggle("low");
  await toggle("high");
  assert.deepEqual([...ST.dioramaStrata], ["high", "low"]);
});

it("При отключении анимации камера сразу переходит к цели и восстанавливает вид Паутины", async t => {
  const cam = setup();
  const previous = globalThis.matchMedia;
  t.after(() => { if (previous) globalThis.matchMedia = previous; else delete globalThis.matchMedia; });
  globalThis.matchMedia = () => ({matches:true});
  focusCityDeck("abyss", host);
  assert.ok(cam.ty < -15);
  assert.equal(cam.fly, null);
  const n = COMMORRAGH_DATA.nodes.find(n => n.stratum === "mid");
  selectDioramaNode(n.id, host);
  assert.equal(cam.tx, n.x);
  assert.equal(cam.fly, null);
  ST.dioramaReturnView = {tx:72, ty:13, tz:-12, yaw:.6, pitch:.4, dist:960};
  await exitDiorama(host);
  assert.equal(ST.level, 1);
  assert.equal(ST.cam3d.tx, 72);
  assert.equal(ST.cam3d.dist, 960);
  assert.equal(ST.dioramaReturnView, null);
});

it("Esc возвращает из Комморры в Паутину при автоматически выбранном районе", async t => {
  const { wireWebwayKeyboard } = await import("../module/apps/sector/webway/controller/controller-events-dom.mjs");
  const { D } = await import("../module/apps/sector/state-storage.mjs");
  const listeners = [];
  const original = {open:D.open, tab:D.tab};
  const saved = { window:globalThis.window, document:globalThis.document, game:globalThis.game };
  const keyWired = ST.keyWired;
  t.after(() => {
    Object.assign(D,original);
    ST.keyWired = keyWired;
    for (const [k,v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });
  setup();
  Object.assign(ST, {host:{...host,isConnected:true}, dioramaTool:"select", dioramaLinkFrom:"",
    dioramaSelId:"corespur-black-heart", drag:null, keyWired:false});
  Object.assign(D,{open:true,tab:"webway"});
  globalThis.window = {addEventListener(type, cb) { if (type === "keydown") listeners.push(cb); }};
  globalThis.document = {addEventListener() {}, querySelector:()=>null};
  globalThis.game = {user:{isGM:true}};
  wireWebwayKeyboard();
  let stopped = false;
  const ev = {key:"Escape", code:"Escape", preventDefault(){}, stopPropagation(){}, stopImmediatePropagation(){stopped=true;}};
  for (const listen of listeners) {
    await listen(ev);
    if (stopped) break;
  }
  assert.ok(stopped);
  assert.equal(ST.level,1);
  assert.equal(ST.dioramaSelId,"");
});
