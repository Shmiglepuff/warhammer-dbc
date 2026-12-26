// Дальние улицы — общая для игроков декорация. Карта, фракции и скрытые
// владения в генератор не передаются. Одно обращение к GPU на тип силуэта.
import { DioramaMeshBuilder } from "../webway-diorama-meshes.mjs";
import { horizonLandmarks } from "./commorragh-horizon.mjs";
import { compileProg } from "./diorama-shaders.mjs";

const shell = { col:[.126,.165,.20], em:0, mt:1 };
const bronze = { col:[.28,.19,.12], em:.16, mt:1 };
const lamp = { col:[.73,.34,.12], em:.82, mt:5 };

function tower(variant) {
  const b = new DioramaMeshBuilder();
  // Разные профили венца и спускающиеся в бездну руины фундамента.
  const top = [.54,.32,.78][variant];
  const r = [.53,.32,.69][variant];
  const segs = [5,4,6][variant];
  b.addCylinder({y:top/2,h:top,rBot:1,rTop:r,segs,open:true,mat:shell});
  b.addCone({y:(top+1)/2,h:1-top,r:r*1.14,segs,mat:shell});
  b.addCone({y:-.22,h:.44,r:1,segs,rx:Math.PI,mat:shell});
  b.addCylinder({y:top*.86,h:.036,rBot:r+.17,rTop:r+.35,segs,mat:bronze});
  if(variant!==1) for(const dir of [-1,1]) {
    b.addCone({x:dir*.74,y:top*.6,h:top*.94,r:.26,segs:3,mat:shell});
  }
  return b.finish();
}

function island() {
  const b = new DioramaMeshBuilder();
  b.addCylinder({y:-.061,h:.12,rBot:.86,rTop:1,segs:10,mat:shell});
  b.addCylinder({y:-.088,h:.028,rBot:1,rTop:1.04,segs:10,open:true,mat:bronze});
  b.addCone({y:-.54,h:.89,r:.90,rx:Math.PI,segs:10,mat:shell});
  for(let i=0;i<8;i++){
    const a=i*Math.PI*.25;
    b.addCone({x:.68*Math.sin(a),z:.68*Math.cos(a),y:-.28,h:.51+i%3*.19,r:.19,rx:Math.PI,segs:4,mat:shell});
  }
  return b.finish();
}

function street() {
  const b = new DioramaMeshBuilder();
  b.addBox({sx:1,sy:.33,sz:1,mat:shell});
  // Оси X, Y, Z у пролёта — ширина, глубина арки, длина.
  const pts=Array.from({length:9},(_,i)=>[0,-.8*Math.sin(i*Math.PI/8),i/8-.5]);
  b.addTube(pts,.058,3,bronze);
  for (let i=1;i<8;i++) {
    const [,dy,z]=pts[i];
    b.addBox({y:dy/2,z,sx:.125,sy:-dy,sz:.011,mat:shell});
    if(i%2) b.addBox({y:.21,z,sx:.28,sy:.065,sz:.023,mat:lamp});
  }
  return b.finish();
}

// x,y,z, ширина, высота, длина, поворот, наклон, габарит отсечения.
export function buildSkyDistricts() {
  let seed=180973;
  const rand=()=> (seed=Math.imul(seed,48271)>>>0)/4294967296;
  const sets=[tower(0),tower(1),tower(2),island(),street()].map(mesh=>({mesh, placements:[]}));
  function connect(a,b) {
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
    const length=Math.hypot(dx,dy,dz);
    if(length>81 || Math.abs(dy)>36) return;
    sets[4].placements.push((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5,
      1.35,Math.min(length*.18,6),length,Math.atan2(dx,dz),Math.atan2(dy,Math.hypot(dx,dz)),length*.56);
  }
  let prev=[];
  for(const [radius,num,level] of [[48,9,-92],[92,16,-83],[128,23,-82],[169,32,-84],[222,39,-86],[289,48,-95]]) {
    const row=[];
    for(let i=0;i<num;i++) {
      const a = (i+.35*rand())*Math.PI*2/num + .08;
      const r=radius+(rand()-.5)*18;
      const rise=rand()**3;
      const x=r*Math.cos(a),z=r*Math.sin(a),y=level+(rise-.31)*Math.min(52,r*.26);
      const size=12+rand()*6.7;
      sets[3].placements.push(x,y,z,size,size*(.85+rand()),size*(.84+rand()*.32),a,0,size*2);
      const block = {x,y,z};
      if(i) connect(row.at(-1),block);
      if(prev.length && rand()>.21) connect(prev[Math.round(i*prev.length/num)%prev.length],block);
      row.push(block);
      // Нерегулярные концентрические кварталы. Между дугами свободные улицы.
      for(let j=0;j<21;j++) {
        const az=j*2.39996323+a;
        const rr=Math.sqrt(j/21)*size*.87;
        const dx=Math.cos(az)*rr,dz=Math.sin(az)*rr;
        const width=j===0?3.4:1.2+rand()*1.23;
        const h=(j===0?.72+rise*.55:.17+.63*rand()**2)*(14+r*.132)*(1-.26*rr/size);
        sets[j===0?0:Math.floor(rand()*3)].placements.push(x+dx,y-.4,z+dz,width,h,width*(.71+rand()*.35),az,0,h+width);
      }
    }
    connect(row.at(-1),row[0]);
    prev=row;
  }
  return sets.map(({mesh,placements})=>({mesh,placements:new Float32Array(placements)}));
}

const vs=`#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec3 aCol;
layout(location=3) in float aEm;
layout(location=5) in vec3 aCenter;
layout(location=6) in vec3 aScale;
layout(location=7) in vec2 aAngles;
uniform mat4 uVp;
uniform vec3 uEye;
uniform vec3 uSun;
uniform float uTime;
out vec3 vWorld;
out vec3 vLight;
out float vGlow;
out float vHeight;
out vec4 vClip;
void main(){
  vec2 c=cos(aAngles), s=sin(aAngles);
  mat3 yaw=mat3(c.x,0.,-s.x, 0.,1.,0., s.x,0.,c.x);
  mat3 pitch=mat3(1.,0.,0., 0.,c.y,-s.y, 0.,s.y,c.y);
  mat3 basis=yaw*pitch;
  vWorld=aCenter+basis*(aPos*aScale);
  vec3 N=normalize(basis*(aNorm/aScale));
  vec3 V=normalize(uEye-vWorld);
  N*=dot(N,V)<0.?-1.:1.;
  vec3 L=normalize(uSun-vWorld);
  float d=clamp(dot(N,L),0.,1.);
  float rim=pow(clamp(1.-abs(dot(N,V)),0.,1.),3.);
  vec3 color=aCol*(vec3(.29,.34,.39)+vec3(.41,.21,.091)*d);
  color+=vec3(.041,.062,.08)*rim+vec3(.34,.13,.025)*aEm;
  vLight=color;
  vGlow=.92+.08*sin(uTime*1.2+aCenter.x);
  vHeight=aPos.y;
  gl_Position=uVp*vec4(vWorld,1.);
  vClip=gl_Position;
}`;
const fs=`#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vLight;
in float vGlow;
in float vHeight;
in vec4 vClip;
uniform float uFocus;
uniform float uDys;
uniform vec4 uDepthTint;
uniform float uScale;
out vec4 outColor;
float hash(vec2 v) {
  vec3 p=fract(vec3(v.xyx)*.1031);
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
void main() {
  float depth=(1./gl_FragCoord.w-uFocus)/uScale;
  // Плавно растворяем передний план при облёте, даже при взгляде сверху.
  vec2 ndc=vClip.xy/vClip.w;
  float center=1.-smoothstep(.2,.94,length(ndc*vec2(1.,.92)));
  float fade=smoothstep(-12.,48.,depth)*(1.-smoothstep(.28,.61,ndc.y));
  if (fade<=.002) discard;
  float haze=smoothstep(3.,316.,depth);
  float lift=smoothstep(-1.06,.17,ndc.y);
  vec3 air=mix(vec3(.047,.068,.094),vec3(.219,.264,.321),lift)+vec3(.083,.012,0.)*uDys;
  vec2 c=vec2((vWorld.x+vWorld.z*.74)*1.46,vWorld.y*.77);
  float h=hash(floor(c));
  vec2 cell=abs(fract(c)-.5);
  float footprint=max(fwidth(c.x),fwidth(c.y));
  float windows=(1.-smoothstep(.42,1.9,footprint))*step(.73,h)*step(cell.x,.18)*step(cell.y,.25)*step(.03,vHeight);
  vec3 light=vLight+mix(vec3(.29,.124,.044),vec3(.21,.247,.25),step(.91,h))*windows*vGlow;
  vec3 col=mix(light,air,clamp(.24+.43*haze+.21*center,.22,.85));
  if(uDepthTint.w>0.){
    vec3 q=vWorld/uScale;
    // The lower city loses contrast through banks of suspended dust.
    // Fade geometry rather than drawing a solid wall in the far distance.
    float fold=sin(q.x*.023+q.z*.032)+.62*sin(q.z*.087+q.y*.052);
    float sink=1.-smoothstep(-143.,-30.,q.y+fold*9.);
    float veil=(.12+.31*sink+.12*center)*uDepthTint.w;
    vec3 mist=mix(air*.66,uDepthTint.rgb*.52,.39);
    col=mix(col*.77,mist,veil);
    fade*=1.-(.22+.31*center)*sink;
  }
  outColor=vec4(col,fade*(.91-.28*center));
}`;

export class CityDistricts {
  constructor(gl,upload) {
    this.gl=gl;
    this.program=compileProg(gl,vs,fs);
    this.u={};
    for (const n of ["uVp","uEye","uFocus","uSun","uTime","uDys","uDepthTint","uScale"]) this.u[n]=gl.getUniformLocation(this.program,n);
    this.groups=buildSkyDistricts().concat(horizonLandmarks()).map(({mesh,placements})=>{
      const gpu=upload(mesh);
      const instances=gl.createBuffer();
      gl.bindVertexArray(gpu.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,instances);
      gl.bufferData(gl.ARRAY_BUFFER,placements.byteLength,gl.DYNAMIC_DRAW);
      for(const [slot,n,offset] of [[5,3,0],[6,3,12],[7,2,24]]) {
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot,n,gl.FLOAT,false,36,offset);
        gl.vertexAttribDivisor(slot,1);
      }
      gl.bindVertexArray(null);
      return {gpu,instances,placements,visible:new Float32Array(placements.length)};
    });
  }

  draw(cam,time,sun,dys,map,weather) {
    const gl=this.gl,u=this.u;
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(u.uVp,false,cam.viewProj);
    gl.uniform3fv(u.uEye,cam.eye);
    gl.uniform3fv(u.uSun,sun);
    gl.uniform1f(u.uFocus,cam.dist);
    const open=map?.expansive&&map.base==="void";
    const scale=open?Math.max(.75,Math.max(map.width,map.depth)/320):1;
    const air=weather?.air;
    gl.uniform1f(u.uScale,scale);
    gl.uniform4f(u.uDepthTint,air?.[0]??0,air?.[1]??0,air?.[2]??0,open?.58+.42*(air?.[3]??.35):0);
    gl.uniform1f(u.uTime,time);
    gl.uniform1f(u.uDys,dys);
    const m=cam.viewProj;
    for(const [index,group] of this.groups.entries()) {
      if(index>=5&&map&&!open)continue;
      const {gpu,instances,placements:p,visible:v}=group;
      let count=0;
      for(let i=0;i<p.length;i+=9) {
        const x=p[i]*scale,y=p[i+1]*scale,z=p[i+2]*scale,rad=p[i+8]*scale;
        const w=m[3]*x+m[7]*y+m[11]*z+m[15];
        if(w+rad<cam.dist-12*scale || w-rad>Math.max(650,cam.dist+450*scale)) continue;
        if(Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])>w+rad*(1+cam.proj[0])) continue;
        if(Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])>w+rad*(1+cam.proj[5])) continue;
        for(let j=0;j<6;j++) v[count++]=p[i+j]*scale;
        v[count++]=p[i+6];v[count++]=p[i+7];v[count++]=rad;
      }
      if(!count) continue;
      gl.bindVertexArray(gpu.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,instances);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,v,0,count);
      gl.drawElementsInstanced(gl.TRIANGLES,gpu.count,gl.UNSIGNED_INT,0,count/9);
    }
    // Город непрозрачен к самому себе, но не закрывает игровые объекты.
    gl.clear(gl.DEPTH_BUFFER_BIT);
  }

  dispose() {
    const gl=this.gl;
    for (const {gpu,instances} of this.groups) {
      gl.deleteBuffer(instances);
      gl.deleteVertexArray(gpu.vao);
      gl.deleteBuffer(gpu.vbo);
      gl.deleteBuffer(gpu.ibo);
    }
    gl.deleteProgram(this.program);
  }
}
