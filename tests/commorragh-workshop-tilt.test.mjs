import assert from "node:assert/strict";
import test from "node:test";
import { StreetLights } from "../module/apps/sector/webway/diorama/workshop-lights.mjs";
import { CATALOG } from "../module/apps/sector/webway/workshop/catalog.mjs";
import { workshopMatrix, workshopBounds, pickWorkshop } from "../module/apps/sector/webway/workshop/viewport.mjs";
import { visibleSection } from "../module/apps/sector/webway/workshop/district-life.mjs";
import { deckY } from "../module/apps/sector/webway/workshop/walking.mjs";
import { kitInFrame,detailScore } from "../module/apps/sector/webway/diorama/workshop-stage.mjs";
import { DioramaCamera } from "../module/apps/sector/webway/diorama/diorama-camera.mjs";

const near=(a,b)=>{assert.ok(Number.isFinite(a)&&Math.abs(a-b)<.0001,`${a} ≠ ${b}`);};
const size=id=>CATALOG.find(p=>p.id===id);
const node=(kitId,options={})=>({id:kitId,kitId,x:4,y:3,z:-2,scale:1.75,scaleX:.54,scaleY:1.22,scaleZ:2.48,
  rotationY:1.34,tiltX:-24,tiltZ:37,...options});

// Apply the rotations independently, in the order they appear in the inspector.
function world(n,p) {
  const pitch=n.tiltX*Math.PI/180,roll=n.tiltZ*Math.PI/180,yaw=n.rotationY;
  const {sin,cos}=Math,inv=n.inverted?-1:1;
  let x=p[0]*n.scale*n.scaleX,y=p[1]*n.scale*n.scaleY*inv,z=p[2]*n.scale*n.scaleZ*inv;
  [y,z]=[y*cos(pitch)-z*sin(pitch),y*sin(pitch)+z*cos(pitch)];
  [x,y]=[x*cos(roll)-y*sin(roll),x*sin(roll)+y*cos(roll)];
  return [n.x+x*cos(yaw)+z*sin(yaw),n.y+y,n.z-x*sin(yaw)+z*cos(yaw)];
}

test("Наклон и крен на вытянутой модели совпадают с матрицей, сечениями и габаритами во всех осях",()=>{
  for(const [tiltX,tiltZ] of [[-90,0],[0,90],[180,-180],[36.5,-47],[2,178],[0,0]])for(const inverted of [false,true]){
    const n=node("wall",{tiltX,tiltZ,inverted}),m=workshopMatrix(n,new Float32Array(16));
    const box=workshopBounds(n),pts=[];
    for(const x of [-4,4])for(const y of [0,4])for(const z of [-.5,.5]){
      const target=world(n,[x,y,z]);pts.push(target);
      for(let i=0;i<3;i++)near(m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12],target[i]);
    }
    const heights=pts.map(p=>p[1]);
    near(box.low,Math.min(...heights));near(box.top,Math.max(...heights));
    near(box.center,(box.low+box.top)/2);
    if(!tiltX&&!tiltZ)continue;
    for(const [i,axis] of ["x","y","z"].entries()){
      const values=pts.map(p=>p[i]);
      const low=Math.min(...values),top=Math.max(...values);
      near(box.bounds[axis][0],low);near(box.bounds[axis][1],top);
      assert.equal(visibleSection(n,{axis,level:low-.2,side:1}),false);
      assert.equal(visibleSection(n,{axis,level:low+.2,side:1}),true);
      assert.equal(visibleSection(n,{axis,level:top+.2,side:-1}),false);
    }
  }
});

test("Щелчок по нависающему шпилю на плане и с улицы учитывает весь наклон, в том числе срез",()=>{
  const n=node("pillar",{x:1,y:6,z:0,rotationY:0,tiltX:0,tiltZ:90,scale:1,scaleX:1,scaleZ:1,scaleY:3});
  const data={nodes:[n]},cam=new DioramaCamera();
  cam.setWorkshop(true);cam.resize(1192,831);
  for(const plan of [true,false]){
    cam.setPlan(plan);
    cam.jumpTo({tx:-8,ty:6,tz:0,yaw:0,pitch:.375,dist:44});
    const pick=x=>{
      const p=cam.projectWorld(x,6,0);
      return pickWorkshop(cam,data,p.x,p.y);
    };
    assert.equal(pick(-19.97),n.id);
    // A perspective ray aimed just outside the middle of the prism
    // can still graze the front face. The orthographic ray stays vertical.
    assert.equal(pick(plan?-20.1:-21),"");
    assert.equal(pick(plan?1.03:2),"");
    data.workshopMap={cut:{axis:"x",level:-10,side:1}};
    assert.equal(pick(-17),n.id);
    assert.equal(pick(-4),"");
    data.workshopMap=null;
  }
});

test("Вертикальные участки не захватывают камеру, высота рамп и ступеней следует за поверхностью",()=>{
  for(const kitId of ["road","bridge","plaza","stairs","stairs-2"]){
    const n=node(kitId),k=size(kitId);
    for(const u of [-.49,0,.49,.59])for(const v of [-.49,0,.49]){
      const height=kitId.startsWith("stairs")?3*(.5-v):kitId==="bridge"?.895:k.height*.9;
      const [x,y,z]=world(n,[k.width*u,height,k.depth*v]);
      if(u>.5)assert.equal(deckY(n,x,z),null);
      else near(deckY(n,x,z),y);
    }
  }
  const vertical=node("road",{tiltZ:90,tiltX:0});
  assert.equal(deckY(vertical,vertical.x,vertical.z),null);
});

test("Камера видит навес над улицей, когда основание его опоры уже за полем кадра",()=>{
  const cam=new DioramaCamera();
  cam.setWorkshop(true);cam.resize(1200,820);cam.setPlan(true);
  cam.jumpTo({tx:0,ty:0,tz:0,yaw:0,pitch:.5,dist:3});
  const arm=node("pillar",{x:34,y:0,z:0,tiltX:0,tiltZ:90,scale:1,scaleX:1,scaleY:5,scaleZ:1,rotationY:0});
  assert.equal(kitInFrame(cam,arm),true);
  assert.equal(kitInFrame(cam,{...arm,tiltZ:0}),false);
  let centroid;
  detailScore({...cam,projectWorld:(x,y,z)=>{centroid=[x,y,z];return {depth:1,scale:100,x:60,y:120};}},arm,false);
  near(centroid[0],16.5);near(centroid[1],0);near(centroid[2],0);
});

test("Светильник наклоняется со стойкой, а огонь поднимается вертикально от центра чаши",()=>{
  const rig=new StreetLights(),map={width:320,depth:320};
  const lamp=node("lamp"),fire=node("brazier",{tiltX:90,tiltZ:-45});
  rig.begin(map,0);
  rig.add(lamp);rig.add(fire);rig.finish();
  const top=world(lamp,[0,2.28,0]),flame=world(fire,[0,.88,0]);
  flame[1]+=.44*fire.scale*fire.scaleY;
  for(let i=0;i<3;i++){near(rig.sources[i],top[i]);near(rig.sources[i+4],flame[i]);}
});
