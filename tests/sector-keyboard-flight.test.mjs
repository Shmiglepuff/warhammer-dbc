import test from "node:test";
import assert from "node:assert/strict";
import { flightDelta, flightVector, flyCamera, wireMapFlight } from "../module/apps/sector/keyboard-flight.mjs";
import { HololithCamera } from "../module/apps/sector/map-cam3d.mjs";
import { DioramaCamera } from "../module/apps/sector/webway/diorama/diorama-camera.mjs";
import { travel } from "../module/apps/sector/webway/workshop/navigation.mjs";
import { SYS_TOOL_HOTKEYS } from "../module/apps/sector/system-editor/tools.mjs";

const vector = (...keys) => flightVector(new Set(keys), false);
const close = (x,y) => assert.ok(Math.abs(x-y)<1e-6, [x,y].join(" != "));

test("Map directions follow camera yaw, including plan view and diagonals", () => {
  const diagonal = vector("KeyW","KeyD","PageUp");
  close(Math.hypot(...Object.values(diagonal)), 1);
  assert.equal(vector("KeyW","KeyS"), null);
  const cam = {yaw:Math.PI/2};
  const front = flightDelta(cam,vector("KeyW"),8);
  close(front.x,-8); close(front.z,0);
  const right = flightDelta(cam,vector("KeyD"),8);
  close(right.z,-8); close(right.x,0);
  cam.plan = true;
  close(flightDelta(cam,vector("KeyW"),8).z,-8);
  for (const key of "wasdцфыв") assert.equal(SYS_TOOL_HOTKEYS[key],undefined);
});

test("Manual flight cancels the 3D focus animation and momentum without changing zoom", () => {
  const cam = new HololithCamera();
  cam.jumpTo({tx:0,ty:0,tz:0,yaw:0,dist:600});
  cam.fly = {}; cam.vx = 30; cam.targetDist = cam.dist+10;
  flyCamera(cam,vector("KeyA"),.05);
  assert.ok(cam.tx<0); close(cam.tz,0); close(cam.vx,0);
  assert.equal(cam.fly,null); close(cam.targetDist,cam.dist);
  flyCamera(cam,vector("PageUp"),.05);
  assert.ok(cam.ty>0);
  cam.jumpTo(cam.computeFit({width:1400,height:1400}));
  close(cam.ty,0);
});

test("Workshop flight moves only the camera and keeps editor access below ground", () => {
  const cam=new DioramaCamera();
  cam.setWorkshop(true);
  cam.jumpTo({tx:0,ty:-4,tz:0,yaw:0,pitch:0,dist:3});
  const w={edit:true,tool:"place",selected:["spire"]};
  const st={city:{workshop:w},dioramaCam:cam,dioramaData:{workshopMap:{width:40,depth:40,expansive:true}}};
  travel(st,.05,vector("KeyW"));
  close(cam.ty,-4); assert.ok(cam.tz<0);
  travel(st,.05,vector("PageDown")); assert.ok(cam.ty < -4);
  travel(st,10,vector("KeyD")); close(cam.tx,20);
  assert.equal(w.tool,"place"); assert.deepEqual(w.selected,["spire"]);
});

test("Capture physical keys and Cyrillic fallback, cancel safely, and leave fields and chords alone", t => {
  const handlers={}, frames=new Map(), samples=[];
  let seq=0, scope="webway", dialog=false;
  const on=(type,fn,capture)=>{handlers[type]=fn;if(type.startsWith("key"))assert.equal(capture,true);};
  const globals={
    window:{addEventListener:on},document:{addEventListener:on,querySelector:()=>dialog},
    requestAnimationFrame:fn=>{frames.set(++seq,fn);return seq;},cancelAnimationFrame:i=>frames.delete(i)
  };
  Object.assign(globalThis,globals);
  t.after(()=>{for(const key of Object.keys(globals))delete globalThis[key];});
  wireMapFlight(()=>scope,(axis,dt)=>samples.push({axis,dt}),code=>!code.startsWith("Arrow"));
  const fire=(type,code,extra={})=>{
    const ev={code,shiftKey:false,preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){this.stopped=true;},...extra};
    handlers[type](ev);
    return Boolean(ev.stopped && ev.defaultPrevented);
  };
  let now=performance.now()+50;
  function tick(){const pending=[...frames.values()];frames.clear();for(const f of pending)f(now);now+=40;}
  assert.equal(fire("keydown","KeyW",{key:"ц"}),true);
  assert.equal(fire("keydown","KeyW",{repeat:true}),true);
  assert.equal(samples.length,1);
  tick(); assert.equal(samples.length,2);
  fire("keydown","ShiftLeft",{shiftKey:true});tick();close(samples.at(-1).axis.forward,2.7);
  fire("keyup","ShiftLeft");tick();close(samples.at(-1).axis.forward,1);
  assert.equal(fire("keyup","KeyW"),true);
  assert.equal(frames.size,0);
  for(const [key,axis,sign] of [["ц","forward",1],["ы","forward",-1],["ф","right",-1],["в","right",1]]){
    assert.ok(fire("keydown","",{key}));close(samples.at(-1).axis[axis],sign);
    fire("keyup","",{key});
  }
  for(const extra of [{ctrlKey:true},{metaKey:true},{altKey:true},{isComposing:true},{target:{isContentEditable:true}},{target:{closest:()=>true}}]){
    assert.equal(fire("keydown","KeyS",extra),false);
  }
  dialog=true; assert.equal(fire("keydown","KeyA"),false);dialog=false;
  assert.equal(fire("keydown","ArrowUp"),false);
  fire("keydown","KeyA");scope="city";tick();assert.equal(frames.size,0);
  fire("keydown","KeyW");handlers.blur();assert.equal(frames.size,0);
  fire("keydown","KeyW",{repeat:true});assert.equal(frames.size,0);
  fire("keydown","KeyS");handlers.focusin({target:{isContentEditable:true}});assert.equal(frames.size,0);
  fire("keydown","KeyD");handlers.visibilitychange();assert.equal(frames.size,0);
  scope=null;assert.equal(fire("keydown","KeyW"),false);
});
