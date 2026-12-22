// Движение посвящено видимым путям и аренам. Независимых от карты
// «огней на орбите» нет. Положение судна вычисляется и для теневого прохода.
import { DioramaMeshBuilder, evalQuadBezier } from "../webway-diorama-meshes.mjs";
import { buildCitySkimmer } from "./commorragh-works.mjs";

const armor={col:[.19,.233,.26],em:.08,mt:1};
const brass={col:[.48,.29,.12],em:.11,mt:1};
const sail={col:[.49,.082,.041],em:.18,mt:1};
const flame={col:[.95,.36,.076],em:1.55,mt:5};
const ion={col:[.376,.606,.751],em:1.2,mt:5};
const pi=Math.PI;

export function cityVessel(kind) {
  if(kind==="raider") return buildCitySkimmer();
  const b=new DioramaMeshBuilder();
  const cargo=kind==="barge", bike=kind==="racer";
  const length=cargo?4.7:bike?2.36:3.34;
  const r=cargo?.58:bike?.175:.323;
  const glow=bike?flame:ion;
  b.addCylinder({rTop:.032,rBot:r,h:length,segs:7,rx:pi*.5,mat:armor});
  b.addCone({z:-length*.56,r,h:length*.22,segs:7,rx:-pi*.5,mat:brass});
  b.addSphere({y:r*.6,z:-r,r:r*.78,sz:1.75,lat:4,lon:7,mat:cargo?armor:brass});
  for(const sign of [-1,1]) {
    const x=sign*r*1.83;
    const prow=[x*.26,0,length*.37],aft=[x,r*.36,-length*.46];
    b.addTube([prow,[x,-r*.51,-.08],aft],r*.126,4,brass);
    b.addCone({x,y:.04,z:-length*.23,h:length*.47,r:r*.41,segs:5,rx:pi*.5,mat:armor});
    b.addCylinder({x,y:.04,z:-length*.456,rTop:r*.37,rBot:r*.43,h:.086,segs:5,rx:pi*.5,mat:glow});
    b.addCone({x,y:.04,z:-length*.56,r:r*.24,h:length*.21,segs:5,rx:-pi*.5,mat:glow});
    if(cargo) {
      // Решётчатые трюмы, расходящиеся мачты и растяжки до форштевня.
      for(let k=0;k<4;k++){
        const z=length*(k*.156-.27);
        b.addBox({x:x*.48,y:-r*.38,z,sx:.59,sy:.58,sz:.63,mat:armor});
        b.addBox({x:x*.48,y:-r*.38,z,sx:.64,sy:.62,sz:.078,mat:brass});
      }
      b.addBladeFin({x:x*.33,h:1.88,w:1.64,z:-.46,depth:.065,ry:pi*.5,rz:-sign*.28,mat:sail});
      b.addTube([[x*.58,1.66,-.81],[0,.04,length*.46]],.022,3,brass);
    }else if(!bike){
      b.addBladeFin({x,h:1.25,z:-.55,w:.72,depth:.09,rz:-sign*1.29,ry:pi*.5,mat:armor});
      b.addCylinder({x:x*1.48,y:.12,z:-.18,rTop:.054,rBot:.14,h:1.76,rx:pi*.5,segs:4,mat:brass});
    }else{
      b.addBladeFin({x:x*.55,h:.54,w:.65,z:-.88,rz:-sign*.51,ry:pi*.5,mat:sail});
    }
  }
  if(bike) {
    b.addSphere({y:r*1.81,z:-.083,r:.122,sz:1.28,lat:4,lon:6,mat:armor});
    b.addTube([[0,.12,-.66],[0,.3,-.17],[0,.24,.14]],.111,5,armor);
  }
  return b.finish();
}

// Три вектора базиса следуют производной кривой, в том числе на вертикалях.
export function flightFrame(m,position,dx,dy,dz,bank,scale) {
  const d=Math.hypot(dx,dy,dz);
  if(d<1e-6) return false;
  const x=dx/d,y=dy/d,z=dz/d;
  const h=Math.hypot(x,z);
  const a=h>1e-6?z/h:1,b=h>1e-6?-x/h:0;
  const u=y*b,v=z*a-x*b,w=-y*a;
  const c=Math.cos(bank)*scale,s=Math.sin(bank)*scale;
  m[0]=a*c+u*s; m[1]=v*s; m[2]=b*c+w*s;
  m[4]=u*c-a*s; m[5]=v*c; m[6]=w*c-b*s;
  m[8]=x*scale; m[9]=y*scale; m[10]=z*scale;
  m[12]=position[0]; m[13]=position[1]; m[14]=position[2]; m[15]=1;
  return true;
}

export function linkFlies(link) {
  return !link.gmOnly && !link.hidden && !link.closed && !(link.rift && link.damage);
}

export class CityFlights {
  constructor(upload) {
    this.fleet={};
    for (const kind of ["raider","barge","patrol","racer"]) this.fleet[kind]=upload(cityVessel(kind));
    this.pool=Array.from({length:36},()=>({mat:new Float32Array(16)}));
    this.count=0;
  }

  update(entries,links,visible,time) {
    this.count=0;
    for(const {node:n} of entries) {
      if(n.archetype!=="skyboard_coliseum" || (visible&&!visible.has(n.stratum)) || n.damage>=90) continue;
      if(this.count>5) break;
      // Три соперника. Скорости слегка различаются, траектории не пересекаются.
      for(let i=0;i<3;i++) {
        const unit=this.pool[this.count++];
        unit.gpu=this.fleet.racer;
        const t=time*(1.17+.067*i)+i*.76;
        const k=n.scale||1,r=(5.4+i*.52)*k;
        const x=Math.sin(t),z=Math.cos(t);
        const p=[n.x+r*x,n.y+(3+.58*Math.sin(2*t))*k,n.z+r*z*.78];
        flightFrame(unit.mat,p,r*z,k*1.16*Math.cos(2*t),-r*x*.78,-.51+.16*x,k*.71);
      }
    }
    let seq=0;
    for(const entry of links) {
      if(this.count>=this.pool.length) break;
      const {link,ctrl,fromStratum,toStratum}=entry;
      if(!linkFlies(link) || visible&&(!visible.has(fromStratum)||!visible.has(toStratum))) continue;
      const {a,b,m}=ctrl;
      const dx=b[0]-a[0],dz=b[2]-a[2],span=Math.hypot(dx,b[1]-a[1],dz);
      if(span<6) continue;
      const kind=link.type==="raid_route"?"raider":link.type==="chainbridge" || link.transport==="convoy"?"barge":"patrol";
      const speed=kind==="barge"?2.24:kind==="patrol"?4.95:6.4;
      const id=++seq;
      const run=time*speed/span+id*.618033988;
      const progress=run-Math.floor(run);
      // По одностороннему пути повторный рейс отправляется только от начала.
      const dir=link.oneway||Math.floor(run)%2===0?1:-1;
      const t=dir===1?progress:1-progress;
      const step=Math.min(1,Math.min(t,1-t)*span*.33);
      if(step<.06) continue;
      const pos=evalQuadBezier(ctrl,t);
      const h=Math.hypot(dx,dz)||1;
      const lane=(kind==="barge"?1.5:1.02)*Math.sin(pi*t)*dir;
      pos[0]+=dz/h*lane;pos[2]-=dx/h*lane;
      pos[1]+=kind==="barge"?1.98:1.37+.14*Math.sin(4*pi*t);
      const dy=2*((1-t)*(m[1]-a[1])+t*(b[1]-m[1]));
      const unit=this.pool[this.count++];
      unit.gpu=this.fleet[kind];
      flightFrame(unit.mat,pos,dx*dir,dy*dir,dz*dir,.17*Math.cos(t*2*pi),step*(kind==="barge"?.78:.87));
    }
  }

  draw(gl,uniform) {
    for(let i=0;i<this.count;i++){
      const {gpu,mat}=this.pool[i];
      gl.uniformMatrix4fv(uniform,false,mat);
      gl.bindVertexArray(gpu.vao);
      gl.drawElements(gl.TRIANGLES,gpu.count,gl.UNSIGNED_INT,0);
    }
  }
  dispose(gl) {
    for(const gpu of Object.values(this.fleet)){
      gl.deleteVertexArray(gpu.vao);
      gl.deleteBuffer(gpu.vbo);
      gl.deleteBuffer(gpu.ibo);
    }
  }
}
