import assert from "node:assert/strict";
import test from "node:test";
import { districtWeather, SurfacePrints, section } from "../module/apps/sector/webway/diorama/workshop-weather.mjs";
import { CityLighting } from "../module/apps/sector/webway/diorama/commorragh-lighting.mjs";
import { DioramaCamera } from "../module/apps/sector/webway/diorama/diorama-camera.mjs";
import { RiftVolumes } from "../module/apps/sector/webway/diorama/workshop-rifts.mjs";
import { WorkshopOcclusion, clipRectangle } from "../module/apps/sector/webway/diorama/workshop-occlusion.mjs";
import { StreetLights } from "../module/apps/sector/webway/diorama/workshop-lights.mjs";
import { workshopFrameKey, unchangedWorkshopFrame } from "../module/apps/sector/webway/diorama/workshop-frame.mjs";
import { WebwayDioramaWebGL } from "../module/apps/sector/webway/webway-diorama-webgl.mjs";
import { WorkshopInstances } from "../module/apps/sector/webway/diorama/workshop-stage.mjs";
import { STYLES, SURFACES } from "../module/apps/sector/webway/workshop/district-data.mjs";

test("Коршпур и остальные кварталы имеют различный свет, фазу можно менять без пересборки модели",()=>{
  const paints=new Set(STYLES.map(style=>districtWeather({style}).air.join()));
  assert.equal(paints.size,STYLES.length);
  const base={style:"kabal",sunColor:"#6a9875",sunPower:1.6,sunAngle:90,fog:0};
  const fixed=districtWeather(base);
  assert.deepEqual(fixed,districtWeather(base,7.88));
  assert.equal(fixed.angle,Math.PI/2);
  assert.equal(fixed.air[3],0);
  assert.deepEqual(fixed.sun,[106/255,152/255,117/255,1.6]);
  assert.equal(districtWeather({...base,sunPower:0}).energy,0);
  assert.ok(districtWeather({...base,sunPulse:1}).energy<fixed.energy);
  assert.ok(districtWeather({...base,phase:"ruins"}).wear[0]>fixed.wear[0]);
  assert.ok(districtWeather({...base,phase:"alarm"}).sun[0]>fixed.sun[0]);
});

test("Плоскость геометрического разреза в обе стороны совпадает с координатой мастера",()=>{
  assert.deepEqual([...section(null)],[0,0,0,0]);
  for(const [i,axis] of ["x","y","z"].entries())for(const side of [-1,1]){
    const cut=section({axis,side,level:-6.25});
    const dot=p=>cut[3]+p.reduce((s,x,j)=>s+x*cut[j],0);
    const p=[15,31,-4];
    p[i]=-6.25;
    assert.equal(dot(p),0);
    p[i]+=side;
    assert.equal(dot(p),1);
    p[i]-=2*side;
    assert.equal(dot(p),-1);
  }
});

test("Атлас мазков на узкой карте сохраняет высоту, все виды и порядок 96 перекрывающихся меток",()=>{
  let uploads=0,deleted=0,atlas=null;
  const gl={activeTexture(){},createTexture(){return {};},bindTexture(){},texStorage2D(){},texParameteri(){},
    uniform1i(){},texSubImage2D(...args){uploads++;atlas=args.at(-1);},deleteTexture(){deleted++;}};
  const paints=new SurfacePrints();
  const map={width:420,depth:36,marks:Array.from({length:96},(_,i)=>({
    x:209.875,y:i+2,z:17.97,radius:.52,strength:.5,kind:SURFACES[i%8][0],seed:i
  }))};
  paints.bind(gl,{},map);
  paints.bind(gl,{},structuredClone(map));
  assert.equal(uploads,1);
  assert.equal(atlas.at(-100),96);
  for(let i=0;i<96;i++){
    const base=4*atlas.at(-96+i);
    assert.equal(atlas[base+1],2+i);
    assert.equal(atlas[base+4],i%8);
  }
  map.marks[40].x=-190;
  paints.bind(gl,{},map);
  assert.equal(uploads,2);
  assert.equal(atlas.at(-100),95);
  map.marks=[];
  paints.bind(gl,{},map);
  assert.equal(paints.enabled,false);
  paints.dispose(gl);
  assert.equal(deleted,1);
});

test("Тени фокусируются на улице, отслеживают Ильмею, поворот и смену плоскости разреза",()=>{
  const rig=Object.assign(Object.create(CityLighting.prototype),{lamps:new Float32Array(24),
    sun:new Float32Array(3),sources:[],clip:new Float32Array(16),view:new Float32Array(16),proj:new Float32Array(16)});
  const map={width:320,depth:320,expansive:true};
  const r={_nodeEntries:[],data:{workshopMap:map},_weather:districtWeather(map)},cam=new DioramaCamera();
  cam.setWorkshop(true);cam.jumpTo({tx:0,ty:2,tz:45,dist:3});
  rig.update(r,null,0,cam);
  assert.ok(r._refreshShadows);
  const mat=[...rig.clip];
  r._refreshShadows=false;
  rig.update(r,null,3,cam);
  assert.equal(r._refreshShadows,false);
  r._weather=districtWeather({...map,sunAngle:-33});
  rig.update(r,null,3,cam);
  assert.equal(r._refreshShadows,true);
  assert.notDeepEqual([...rig.clip],mat);
  assert.ok(rig.clip.every(Number.isFinite));
  r._refreshShadows=false;
  r._weather=districtWeather({...map,sunAngle:-33,cut:{axis:"y",level:5,side:1}});
  rig.update(r,null,3,cam);
  assert.ok(r._refreshShadows);
});

test("Экономный режим освобождает ближние сетки, оставляя видимую базовую модель",()=>{
  const gl={bindVertexArray(){},bindBuffer(){},bufferData(){},bufferSubData(){},createBuffer(){return {};},
    enableVertexAttribArray(){},vertexAttribPointer(){},vertexAttribDivisor(){},deleteBuffer(){},deleteVertexArray(){}};
  const item={node:{kitId:"brazier",x:0,y:0,z:0},staticGpu:{vao:{}},modelMat:new Float32Array(16)};
  const batch=new WorkshopInstances(gl,[item],mesh=>({vao:{},count:mesh.indices.length}));
  const cam={vw:1000,vh:600,projectWorld:()=>({x:500,y:300,depth:5,scale:260})};
  const update=quality=>batch.update(new Set(),null,cam,false,quality);
  update(2);
  assert.ok(batch.detailBytes>0);
  update(0);
  assert.equal(batch.detailBytes,0);
  assert.equal(batch.groups.get(item.staticGpu).count,1);
  update(1);
  assert.ok(batch.detailBytes>0);
  batch.dispose();
});

test("Коршпур сохраняет дымку только видимых аномалий, не отправляет выходы и звуки в видеопамять",()=>{
  const rig=new RiftVolumes(),cam=new DioramaCamera();
  cam.jumpTo({ty:0,tz:0,dist:12,pitch:0,yaw:0});
  const base={x:0,y:0,z:0,strength:.5,radius:2,kind:"storm",target:{x:200,y:21,z:15}};
  const map={zones:[base,{...base,z:27},{...base,x:-25},{...base,kind:"water"},{...base,strength:0}]};
  assert.equal(rig.gather(map,cam),1);
  assert.deepEqual([...rig.fields.slice(0,4)],[0,0,0,2]);
  assert.deepEqual([...rig.effect.slice(0,4)],[1,.5,1,0]);
  map.cut={axis:"x",level:-3,side:1};
  assert.equal(rig.gather(map,cam),0);
});

test("Проверка видимости не блокирует кадр и немедленно отменяется при смене камеры и срезе",()=>{
  let ready=false,deletes=0;
  const gl={createQuery(){},QUERY_RESULT_AVAILABLE:11,QUERY_RESULT:12,deleteQuery(){deletes++;},
    getQueryParameter(q,k){if(k===11)return ready;assert.ok(ready);return q.visible;}};
  const cam=new DioramaCamera();
  cam.jumpTo({ty:0,tz:0,dist:12,pitch:0,yaw:0});
  const rig=new WorkshopOcclusion(gl),a={},b={};
  const next=()=>rig.begin(cam,true,2,"");
  assert.equal(next(),false);
  assert.equal(next(),false);
  rig.pending.push({query:{visible:false},members:[a]},{query:{visible:true},members:[b]});
  assert.equal(next(),false);
  assert.equal(deletes,0);
  assert.equal(rig.hidden.size,0);
  ready=true;
  assert.equal(next(),true);
  assert.deepEqual([...rig.hidden],[a]);
  assert.equal(deletes,2);
  assert.equal(next(),false);
  cam.jumpTo({ty:0,tz:0,dist:12,pitch:0,yaw:.03});
  assert.equal(next(),true);
  assert.equal(rig.hidden.size,0);
  rig.pending.push({query:{visible:false},members:[a]});
  rig.begin(cam,false,2,"");
  assert.equal(deletes,3);
  assert.equal(rig.pending.length,0);
  const corners=clipRectangle([-1,-1,-1,1,1,1],cam.viewProj);
  assert.ok(corners.x0<0&&corners.x1>0&&corners.y0<0&&corners.y1>0&&corners.z0<1);
  assert.equal(clipRectangle([-1,-1,0,1,1,14],cam.viewProj),null);
});

test("Потушенные фонари и жаровни исчезают из карты источников",()=>{
  const rig=new StreetLights(),map={width:320,depth:320};
  const place=(unlit)=>{
    rig.begin(map,1);
    for(const kitId of ["lamp-3","brazier"])rig.add({kitId,x:0,y:0,z:0,unlit});
    rig.finish();
  };
  place(false);
  assert.ok(rig.pixels.some(v=>v!==0));
  place(true);
  assert.equal(rig.sources.length,0);
  assert.ok(rig.pixels.every(v=>v===0));
});

test("Статичная мастерская не рисуется заново из-за смены вкладки, фильтра или прокрутки",()=>{
  const cam=new DioramaCamera(),map={width:320,depth:320,terrain:{seed:15},frozen:true};
  const w={map,edit:true,selected:[],tab:"props",tool:"select",grid:true};
  const key=(changes={})=>workshopFrameKey(cam,map,w,changes,1200,820,0);
  const old=key();
  w.tab="land";w.filter="Скульптура";w.scrollTop=245;
  assert.equal(key(),old);
  const r={_districtFrame:old,_districtTerrain:map.terrain,_weather:{quality:2},glb:{_texUploadQueue:[]}};
  const hit=()=>unchangedWorkshopFrame(r,key(),map.terrain);
  assert.ok(hit());
  for(const [object,k,change] of [[map,"quality","low"],[map,"sunAngle",20],[map,"fog",.4],
    [map,"phase","alarm"],[map,"cut",{axis:"x",level:3,side:1}],[map,"marks",[{kind:"soot"}]],
    [w,"selected",["a"]],[w,"hovered","b"],[w,"landVersion",11],[w,"grid",false],[w,"ghost",{x:1}]]){
    const original=object[k];object[k]=change;
    assert.equal(hit(),false,k);
    object[k]=original;
    assert.ok(hit(),k);
  }
  assert.equal(key({workshopDragging:true}),"");
  assert.equal(key({forceFrame:true}),"");
  assert.equal(unchangedWorkshopFrame(r,key(),{seed:15}),false);
  r.glb._texUploadQueue.push({});
  assert.equal(hit(),false);
  r.glb._texUploadQueue.pop();
  r._refreshShadows=true;
  assert.equal(hit(),false);
  r._refreshShadows=false;
  cam.jumpTo({dist:64});
  assert.equal(hit(),false);
  w.exporting=true;
  assert.equal(key(),"");
});

test("Повтор кадра wh-anim-off завершается до обращения к GPU. Экспорт и восстановление сбрасывают ключ",()=>{
  const cam=new DioramaCamera();
  cam.setWorkshop(true);cam.resize(810,600);
  const map={width:320,depth:320,quality:"high",frozen:true,terrain:{seed:41}};
  const state={timeSec:7,workshop:{edit:true,selected:[],map}};
  const r=Object.assign(Object.create(WebwayDioramaWebGL.prototype),{
    _workshop:map,_districtTerrain:map.terrain,canvas:{width:810,height:600},data:{workshopMap:map},
    ok:true,_city:true,gl:{isContextLost(){return false;}}
  });
  r._districtFrame=workshopFrameKey(cam,map,state.workshop,state,810,600,0);
  assert.doesNotThrow(()=>r.render(cam,state));
  assert.doesNotThrow(()=>r.render(cam,{...state,timeSec:30}));
  assert.ok(r._districtFrame);
  r.invalidateFrame();
  assert.equal(r._districtFrame,"");
  assert.equal(r._districtTerrain,null);
});

test("Камера, режим плана и повторный loadDiorama не используют предыдущий кадр даже при той же карте",()=>{
  const cam=new DioramaCamera(),map={width:320,depth:320,quality:"high",frozen:true,terrain:{seed:15}};
  cam.setWorkshop(true);cam.resize(810,600);
  const state={timeSec:7,workshop:{edit:true,selected:[],map}};
  const r=Object.assign(Object.create(WebwayDioramaWebGL.prototype),{
    _gpuMeshes:[],_nodeEntries:[],_linkEntries:[],_stage:{},_panorama:{},_districts:{},_lighting:{},
    canvas:{width:810,height:600},ok:true,gl:{isContextLost(){return false;},bindVertexArray(){}}
  });
  const scene={id:"commorragh",workshop:true,workshopMap:map,nodes:[],links:[]};
  const stamp=()=>{
    r._districtFrame=workshopFrameKey(cam,map,state.workshop,state,810,600,0);
    r._districtTerrain=map.terrain;r._refreshShadows=false;r._kitBatch.dirty=false;
  };
  r.loadDiorama(scene);
  stamp();
  const abort=()=>{throw new Error("new-camera-pass");};
  r._kitBatch.occlusion.begin=abort;
  assert.doesNotThrow(()=>r.render(cam,state));
  cam.jumpTo({dist:64,pitch:.16});
  assert.throws(()=>r.render(cam,state),/new-camera-pass/);
  stamp();
  assert.throws(()=>r.render(cam,{...state,plan:true}),/new-camera-pass/);
  stamp();
  r.loadDiorama(scene);
  assert.equal(r._districtFrame,"");
  assert.equal(r._districtTerrain,null);
  assert.ok(r._kitBatch.dirty);
});
