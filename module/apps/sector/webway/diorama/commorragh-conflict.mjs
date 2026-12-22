// События живут в журнале. Из проекции текущего зрителя строим только доступные ему эффекты.
import { DioramaMeshBuilder, evalQuadBezier, DIORAMA_VERT_STRIDE } from "../webway-diorama-meshes.mjs";
import { cityVessel } from "./commorragh-traffic.mjs";
import { COMMORRAGH_FACTIONS } from "../webway-diorama-data.mjs";
import { cityBounds } from "./commorragh-assets.mjs";

const steel={col:[.21,.19,.18],em:.086,mt:1};
const brass={col:[.43,.25,.13],em:.19,mt:1};
const flame={col:[.99,.23,.043],em:1.75,mt:5};
const rim={col:[.97,.43,.14],em:1.26,mt:5};
const ash={col:[.068,.059,.067],em:.03,mt:1};
const cache=new WeakMap();
function seed(id){
  let s=317;
  for(const ch of id)s=(s*31+ch.charCodeAt(0))>>>0;
  return (s%911)/911;
}
function enamel(id) {
  const num=parseInt(COMMORRAGH_FACTIONS[id]?.color?.slice(1)||"895942",16);
  return {col:[16,8,0].map(shift=>.047+.47*((num>>shift)&255)/255),em:.37,mt:1};
}

// Точка крепления моста остается на месте, верхняя часть теряет опору.
export function leanRuin(m,n) {
  const f=Math.min(1,(n.damage||0)*.01);
  const a=f*(seed(n.id)>.5?-.29:.29),c=Math.cos(a),s=Math.sin(a);
  for(const i of [0,4,8]){
    const x=m[i],y=m[i+1];
    m[i]=c*x-s*y;
    m[i+1]=s*x+c*y*(1-f*.29);
  }
  return m;
}

// Cantilever with a ribbed underside. +Z points away from the spire.
function balcony(b,r){
  b.addCylinder({x:0,y:-.09,z:0,h:.18,rBot:r*.9,rTop:r,segs:9,mat:steel});
  b.addCylinder({x:0,y:-.23,z:0,h:.08,rBot:r*.79,rTop:r*.86,segs:9,mat:brass});
  b.addCone({x:0,y:-.62,z:0,r:r*.78,h:.77,rx:Math.PI,segs:9,mat:ash});
  b.addBox({x:0,y:-.144,z:-2.42,sx:r*1.12,sy:.18,sz:4.89,mat:steel});
  for(const a of [-1,1]){
    const x=a*r*.52;
    b.addTube([[x,-.06,-4.83],[x,-.06,0],[x,-.48,.21],[0,-1.04,-.16]],.05,4,brass);
    b.addTube([[x,-.24,0],[x,-.74,-1.05],[x,-.92,-4.47]],.079,4,steel);
  }
}
// A broken gallery anchored into the building. Only the ribs remain above the fire.
function wreck(b){
  b.addBox({x:0,y:-.09,z:-1.72,sx:1.04,sy:.14,sz:5.03,mat:ash});
  for(let i=0;i<9;i++){
    const x=(i-4)*.21,z=.48+.31*Math.cos(i*17.3);
    const depth=.35+.44*(1+Math.sin(i*2.1));
    b.addBox({x,y:-.13,z:z*.5-.53,sx:.188,sy:.14,sz:1.15+z,mat:steel});
    b.addBox({x,y:-.22,z:z-.05,sx:.179,sy:.12,sz:.091,mat:brass});
    b.addCone({x,y:-.25-depth*.5,z:z-.08,r:.093,h:depth,rx:Math.PI,segs:5,mat:ash});
    const h=.14+1.23*Math.pow(Math.sin(i*4.33),4);
    b.addBox({x,y:h*.45,z:z-.08,sx:.04,sy:h,sz:.046,rz:.24*Math.sin(i),mat:ash});
    b.addBox({x,y:.008,z:z-.19,sx:.025,sy:.022,sz:.23+z*.7,mat:flame});
  }
  for(const a of [-1,1]){
    const x=a*.8;
    b.addTube([[x*.62,-.06,-4.75],[x,-.06,-1.03],[x,-.07,.21],[x*.69,-.88,-1.63],[x*.51,-1.21,-4.41]],.071,5,steel);
    b.addTube([[x,0,.2],[x,1.3,-.56],[x*.7,1.77,-.72],[x*.64,2.28,-.716]],.059,4,ash);
    b.addTube([[x,0,.2],[x,.44,.03],[x,.61,-1.58],[x*.61,.53,-4.16]],.023,4,brass);
    b.addCone({x,y:.83,z:-.79,r:.113,h:1.69,segs:5,mat:steel});
  }
}
function standard(b,x,y,z,h,mat) {
  b.addCylinder({x,y:y+h*.5,z,h,rBot:.057,rTop:.024,segs:5,mat:brass});
  b.addOctahedron({x,y:y+h,z,r:.098,sy:2.55,mat:rim});
  b.addBox({x:x+.29,y:y+h*.85,z,sx:.82,sy:.049,sz:.06,mat:brass});
  b.addBox({x:x+.35,y:y+h*.62,z,sx:.5,sy:h*.45,sz:.049,mat});
  for(const dx of [.116,.585])b.addBox({x:x+dx,y:y+h*.62,z,sx:.024,sy:h*.45,sz:.063,mat:brass});
  for(const dz of [-.034,.034]){
    const center=y+h*.64;
    b.addTube([[x+.35,center+.38,z+dz],[x+.48,center,z+dz],[x+.35,center-.35,z+dz],[x+.21,center,z+dz],[x+.35,center+.38,z+dz]],.018,3,brass);
    b.addOctahedron({x:x+.35,y:center,z:z+dz,r:.042,sy:4,mat:rim});
  }
  for(const dx of [.18,.51])b.addCone({x:x+dx,y:y+h*.28,z,r:.177,h:h*.27,rx:Math.PI,segs:4,mat});
}
// Объединяем весь осадный отряд в один VAO, сохраняя слои брони
// и нормали каждого корабля. Нос направлен по касательной к облёту.
function dockShip(builder,mesh,x,y,z,yaw,scale) {
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const first=builder.verts.length/DIORAMA_VERT_STRIDE;
  const v=mesh.vertices;
  for(let i=0;i<v.length;i+=DIORAMA_VERT_STRIDE){
    builder.verts.push(x+scale*(c*v[i]+s*v[i+2]),y+scale*v[i+1],z+scale*(c*v[i+2]-s*v[i]),
      c*v[i+3]+s*v[i+5],v[i+4],c*v[i+5]-s*v[i+3],v[i+6],v[i+7],v[i+8],v[i+9],v[i+10]);
  }
  for(const index of mesh.indices) builder.idx.push(first+index);
}
export function eventShape(kind,side) {
  const b=new DioramaMeshBuilder();
  if(kind==="flag"){balcony(b,.36);standard(b,0,0,0,2.55,enamel(side));}
  if(kind==="rift"){
    for(let i=0;i<17;i++){
      const a=i*2.4,r=1.25+(i%5)*.24;
      b.addOctahedron({x:r*Math.cos(a),y:(i%4-.9)*.54,z:r*Math.sin(a),r:.11+(i%3)*.07,sy:1.75,rz:a,mat:i%4?steel:rim});
    }
    for(const dir of [-1,1]){
      const spine=[];
      for(let j=0;j<=10;j++)spine.push([dir*(.11+Math.sin(j*.31)*.47)+.13*Math.sin(j*4),j*.55-2.7,.15*Math.sin(j*2.4)]);
      b.addTube(spine,.05,4,flame);
    }
  }
  if(kind==="debris"){
    for(let i=0;i<13;i++){
      const angle=i*2.4,r=.52+i%4*.43;
      b.addBox({x:r*Math.sin(angle),y:-i*.35,z:r*Math.cos(angle),sx:.19+i%3*.17,sy:.21,sz:.38+i%4*.16,rx:angle,rz:i,mat:i%5?steel:brass});
    }
  }
  if(kind==="fire"||kind==="uprising"){
    wreck(b);
    for(let i=0;i<47;i++){
      const a=i*2.4,r=.138+(i%9)*.103;
      b.addOctahedron({x:r*Math.cos(a),y:.16,z:r*Math.sin(a),r:.012+i%3*.0057,sy:2.63,mat:{col:[1,.34,.031],em:(i+.3)/47,mt:9}});
    }
    for(let i=0;i<13;i++){
      const x=Math.cos(i*2.4)*.43,z=Math.sin(i*2.4)*.4;
      b.addOctahedron({x,y:.07+i%3*.056,z,r:.12,sy:.96,rz:x*.65,mat:i%4?flame:rim});
      b.addBox({x:x*1.25,y:.008,z:z*1.27,sx:.17,sy:.19,sz:.27,rx:i,rz:i*.54,mat:i%4?steel:flame});
    }
    if(kind==="uprising")standard(b,-.9,0,0,3.55,enamel(side));
  }
  if(kind==="siege"){
    const raider=cityVessel("raider"), escort=cityVessel("patrol");
    for(let i=0;i<4;i++){
      const a=i*Math.PI*.5;
      const x=6*Math.cos(a),z=6*Math.sin(a);
      dockShip(b,i%2?escort:raider,x,.24,z,Math.PI-a,i%2?.54:.68);
      if(i%2===0) standard(b,x,.22,z,.83,enamel(side));
      const trail=[];
      for(let k=0;k<8;k++)trail.push([6*Math.cos(a+.13+k*.043),.24,6*Math.sin(a+.13+k*.043)]);
      b.addTube(trail,.016,3,brass);
    }
  }
  return b.finish();
}

// Сетка одного типа загружается один раз, в т.ч. при движении узла.
// _clearSceneMeshes освобождает эти VAO вместе с остальной геометрией.
export function loadCityEffects(r){
  if(!r._city){cache.delete(r);return;}
  const old=cache.get(r);
  const meshes=old && old.owner===r._nodeEntries[0] ? old.meshes : new Map();
  const geometry=(kind,side="")=>{
    const key=kind+":"+side;
    let gpu=meshes.get(key);
    if(!gpu){
      gpu=r._uploadArchMesh(eventShape(kind,side),true);
      meshes.set(key,gpu);
    }
    return gpu;
  };
  const draws=[];
  for(const {node:n} of r._nodeEntries){
    if(["ilmaea_sun","dysjunction_chasm","khaines_gate","aelindrach_rift"].includes(n.archetype))continue;
    const size=(cityBounds(n)?.radius||4.5)*(n.inverted ? .84 : 1);
    const x=n.x+size*.76,z=n.z+size*.422;
    const f=seed(n.id);
    const add=(kind,gpu,a,b,c,k=1,angle=0)=>draws.push({kind,gpu,x:a,y:b,z:c,k,angle,f:(f+angle*.161)%1,from:n.stratum});
    add("flag",geometry("flag",n.factionId),x,n.y,z,Math.max(.66,size/5),1.064);
    if(n.siege)add("siege",geometry("siege",n.attackerId),n.x,n.y+size*.66,n.z,Math.max(.72,size*.245));
    if(n.uprising||n.damage||n.siege){
      const count=n.uprising?4:Math.min(4,Math.max(1,Math.ceil((n.damage||0)*.034)));
      for(let i=0;i<count;i++){
        const a=i*2.4+f*6.28;
        const revolt=n.uprising&&!i, kind=revolt?"uprising":"fire";
        const radius=size*(.86+.041*Math.cos(i*3+f));
        const y=n.y+size*(i%2?.34:.022)*(n.inverted?-1:1);
        const scale=Math.max(.56,size*(.196+.029*Math.sin(a*6.37)));
        add(kind,geometry(kind,revolt?n.attackerId:""),n.x+radius*Math.sin(a),y,n.z+radius*Math.cos(a),scale,a);
      }
    }
  }
  for(const le of r._linkEntries){
    if(!le.link.rift||le.link.hidden||le.link.gmOnly)continue;
    const [x,y,z]=evalQuadBezier(le.ctrl,.5);
    for(const kind of ["rift","debris"])draws.push({kind,gpu:geometry(kind),x,y,z,k:1,f:seed(le.link.id),from:le.fromStratum,to:le.toStratum});
  }
  cache.set(r,{owner:r._nodeEntries[0],meshes,draws,matrix:new Float32Array(16)});
}

export function fireLights(r,visible,time,lamps){
  let count=0;
  for(const o of cache.get(r)?.draws||[]){
    if((o.kind!=="fire"&&o.kind!=="uprising")||(visible&&!visible.has(o.from)))continue;
    const t=time*(9+o.f*4)+o.f*99;
    lamps.set([o.x,o.y+o.k*.72,o.z,o.k*(2+.47*Math.sin(t)+.23*Math.sin(t*1.91))],count++*4);
    if(count===4)break;
  }
  return count;
}

export function drawCityEffects(r,cam,state){
  const entry=cache.get(r);
  if(!entry||!r._city||cam.plan)return;
  const {draws,matrix:m}=entry,{gl}=r,{arch,fx}=r.progs;
  const visible=state.visibleStrata,t=state.timeSec||0;
  const use=p=>{
    gl.useProgram(p.prog);
    gl.uniformMatrix4fv(p.u.uViewProj,false,cam.viewProj);
    gl.uniform3fv(p.u.uCamEye,cam.eye);
    gl.uniform1f(p.u.uTime,t);
    gl.uniform1f(p.u.uCity,1);
    gl.uniform1f(p.u.uDysjunction,state.dysjunction||0);
  };
  // FX billboards also use this scratch matrix at the end of the last frame.
  m.fill(0);
  let used=false;
  const portals=[],fires=[];
  for(const o of draws){
    if(!o.gpu||(visible&&(!visible.has(o.from)||(o.to&&!visible.has(o.to))))) continue;
    const p=cam.projectWorld(o.x,o.y,o.z);
    if(!p.visible)continue;
    if(o.kind==="flag"&&p.scale*o.k<5&&!state.showTerritories) continue;
    if(!used){use(arch);gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.uniform1f(arch.u.uHighlight,.06);used=true;}
    const falling=o.kind==="debris",fire=o.kind==="fire"||o.kind==="uprising";
    const phase=(t*.41+o.f)%1;
    const a=falling?t*1.83:o.kind==="siege"?t*.32+o.f*6:o.kind==="rift"?t*.48:(o.angle||0);
    const sx=falling?o.k*(1-phase*.82):o.k;
    const c=Math.cos(a)*sx,s=Math.sin(a)*sx;
    m[0]=c;m[2]=-s;m[8]=s;m[10]=c;
    m[5]=sx;
    m[12]=o.x;m[13]=o.y-(falling?14*phase*phase:0);m[14]=o.z;m[15]=1;
    gl.uniformMatrix4fv(arch.u.uModel,false,m);
    gl.bindVertexArray(o.gpu.vao);gl.drawElements(gl.TRIANGLES,o.gpu.count,gl.UNSIGNED_INT,0);
    if(o.kind==="rift")portals.push(o);
    if(fire)fires.push(o);
  }
  if(!portals.length&&!fires.length)return;
  use(fx);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);gl.uniform1f(fx.u.uKind,2);
  gl.uniform3f(fx.u.uTint,.84,.14,.026);
  gl.bindVertexArray(r._fxQuad.vao);
  for(const o of portals){
    const w=1.5+.22*Math.sin(2.4*t+o.f*9);
    for(let i=0;i<3;i++){m[i]=cam.right[i]*w;m[4+i]=cam.up[i]*3.1;m[8+i]=-cam.forward[i];}
    m[12]=o.x;m[13]=o.y;m[14]=o.z;
    gl.uniformMatrix4fv(fx.u.uModel,false,m);
    gl.drawElements(gl.TRIANGLES,r._fxQuad.count,gl.UNSIGNED_SHORT,0);
  }
  if(fires.length){
    gl.uniform1f(fx.u.uKind,6);
    m.fill(0);m[15]=1;
    gl.bindVertexArray(r._fxSphere.vao);
    fires.sort((a,b)=>cam.forward[0]*(b.x-a.x)+cam.forward[1]*(b.y-a.y)+cam.forward[2]*(b.z-a.z));
    for (const o of fires) {
      const w=o.k*1.68,h=o.k*(3.52+.71*o.f);
      m[0]=m[10]=w;m[5]=h;
      m[12]=o.x;m[13]=o.y+h*.79;m[14]=o.z;
      gl.uniform3f(fx.u.uTint,o.f,o.k,0);
      gl.uniformMatrix4fv(fx.u.uModel,false,m);
      gl.drawElements(gl.TRIANGLES,r._fxSphere.count,gl.UNSIGNED_SHORT,0);
    }
  }
  gl.depthMask(true);
}
