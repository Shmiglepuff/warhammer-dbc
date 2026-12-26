// Редактор мастерской. Основание и рабочая сетка делят плоскость,
// но рисуются независимо. Сетка не пишет глубину и не участвует в выборе.
import { tiltedBounds } from "../workshop/tilt.mjs";
import { WorkshopOcclusion, staticArchitecture } from "./workshop-occlusion.mjs";
import { SurfacePrints } from "./workshop-weather.mjs";
import { GroundMesh } from "./workshop-ground.mjs";
import { WorkshopFringe } from "./workshop-fringe.mjs";
import { WorkshopFoundations } from "./workshop-foundations.mjs";
import { kitMesh, CATALOG } from "../workshop/catalog.mjs";
import { createWorkshopFinish } from "./workshop-finish.mjs";
import { workshopMatrix, workshopGhosts } from "../workshop/viewport.mjs";
import { commorraghAsset } from "./commorragh-assets.mjs";
import { drawWebwayAsset } from "../webgl/webgl-passes.mjs";

// Один VBO на тип повторяющейся детали. В дополнительном потоке —
// трансформация, цвет и выделение. Одни и те же матрицы в двух проходах.
const sizes=new Map(CATALOG.map(item=>[item.id,item]));
const CACHE_BYTES=24*1024*1024;
const CACHE_TYPES=14;
const FLOOR_KIT=/^(?:road|crossing|plaza|canal)(?:-|$)/;
const MAX_TRIANGLES=260000;
const LANDMARK=/^(?:archon-palace|cathedral)(?:-|$)/;

// A longer viewing distance also needs room for more simultaneous meshes.
// Keep ceilings even at maximum. Explicit choices can enable geometry on
// low settings without also enabling shadows, bloom or extra pixel density.
const profiles=[0,1,2].map(quality=>{
  function profile(scale,cost,enabled=quality>0) {
    const full=quality===2;
    return {
      scale:enabled?scale:0,
      types:enabled?Math.floor((full?CACHE_TYPES:7)*cost):0,
      bytes:enabled?CACHE_BYTES*cost:0,
      instances:enabled?Math.floor((full?32:14)*cost):0,
      triangles:enabled?(full?MAX_TRIANGLES:110000)*cost:0
    };
  }
  return {
    auto:profile(1,1),
    near:profile(.72,quality?1:.75,true),
    far:profile(1.65,1.5,true),
    max:profile(2.5,2,true)
  };
});
export function districtDetail(quality,range) {
  const choices=profiles[quality];
  return Object.hasOwn(choices,range)?choices[range]:choices.auto;
}

/** Учитываем размер именно на экране. Разные пороги приближения и
 * удаления предотвращают дрожь на границе между сетками. */
export function detailScore(cam,n,active,projected={},range=1) {
  const size=sizes.get(n.kitId);
  if(!size) return 0;
  const s=n.scale||1,h=size.height*s*(n.scaleY||1);
  const tilted=(n.tiltX||n.tiltZ)?tiltedBounds(n,size):null;
  const a=cam.projectWorld(tilted?.cx??n.x,tilted?.center??n.y+h*(n.inverted?-.5:.5),tilted?.cz??n.z,projected);
  if(!(a.depth>0)) return 0;
  const d=Math.max(h,size.width*s*(n.scaleX||1),size.depth*s*(n.scaleZ||1))*a.scale;
  const small=Math.max(size.width,size.height,size.depth)<=4;
  const threshold=small?(active?78:106):(active?122:166);
  const landmark=LANDMARK.test(n.kitId);
  if(d*range*(landmark?1.35:1)<threshold || a.x<-d*.58 || a.y<-d*.58 || a.x>cam.vw+d*.58 || a.y>cam.vh+d*.58) return 0;
  // A road seen edge-on has a very large projected length, but rarely needs
  // more detail than an entire prop in front of it. Keep a separate priority
  // for selected items below.
  const bias=FLOOR_KIT.test(n.kitId)?.30:small?1.48:landmark?1.32:1;
  // At eye level a distant palace can still span most of the viewport.
  // Reserve the closest detail for the street, props and people at our feet.
  const street=cam.plan?0:Math.min(1,Math.max(0,(22-(cam.dist??22))/14));
  const proximity=1+street*1.6*Math.min(1,Math.max(0,(43-a.depth)/28));
  const onScreen=a.x>=0&&a.x<=cam.vw&&a.y>=0&&a.y<=cam.vh;
  return bias*proximity*(onScreen?1:.63)*(active?1.28:1)*Math.min(d,cam.vh*1.3)/(1+Math.hypot(a.x/cam.vw-.5,a.y/cam.vh-.5));
}

// The bounding sphere also covers diagonal assemblies and elongated bridges.
// Use signed distances in camera space to keep geometry crossing the near plane.
export function kitInFrame(c,n){
  const k=sizes.get(n.kitId);
  if(!k||!c.forward||!c.eye||!c.up||!c.right||!c.tanHalfY)return true;
  const scale=Math.abs(n.scale||1);
  const tilted=(n.tiltX||n.tiltZ)?tiltedBounds(n,k):null;
  const x=(tilted?.cx??n.x)-c.eye[0],z=(tilted?.cz??n.z)-c.eye[2],height=k.height*(n.scaleY||1)*scale;
  const y=(tilted?.center??n.y+(n.inverted?-.5:.5)*height)-c.eye[1];
  const r=.7*Math.hypot(k.width*(n.scaleX||1)*scale,k.depth*(n.scaleZ||1)*scale,height)+.8;
  const dot=v=>x*v[0]+y*v[1]+z*v[2];
  const depth=dot(c.forward),h=c.tanHalfY,a=h*c.vw/c.vh;
  if(depth < -r)return false;
  if(c.plan)return Math.abs(dot(c.up))<=c.dist*h+r&&Math.abs(dot(c.right))<=c.dist*a+r;
  return Math.abs(dot(c.up))<=depth*h+r*Math.hypot(1,h)&&Math.abs(dot(c.right))<=depth*a+r*Math.hypot(1,a);
}

export class WorkshopInstances {
  constructor(gl,entries,upload) {
    this.gl=gl;
    this.upload=upload;
    this.detailBytes=0;
    this.detailGroups=new Map();
    this.dirty=true;
    this.groups=new Map();
    this.occlusion=new WorkshopOcclusion(gl);
    for(const entry of entries){
      const gpu=entry.staticGpu;
      if(!entry.node.kitId||!gpu) continue;
      if(!this.groups.has(gpu)) this.groups.set(gpu,{members:[]});
      this.groups.get(gpu).members.push(entry);
    }
    for (const [gpu,group] of this.groups) this.allocate(gpu,group);
    gl.bindVertexArray(null);
  }

  allocate(gpu,group) {
      const gl=this.gl;
      group.gpu=gpu;
      group.structure=staticArchitecture(group);
      group.count=0;
      group.buffer=gl.createBuffer();
      group.array=new Float32Array(group.members.length*20);
      gl.bindVertexArray(gpu.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,group.buffer);
      gl.bufferData(gl.ARRAY_BUFFER,group.array.byteLength,gl.DYNAMIC_DRAW);
      for (let i=0;i<5;i++){
        gl.enableVertexAttribArray(i+5);
        gl.vertexAttribPointer(i+5,4,gl.FLOAT,false,80,16*i);
        gl.vertexAttribDivisor(i+5,1);
      }
  }

  release(base) {
    const level=this.detailGroups.get(base);
    this.detailGroups.delete(base);
    this.detailBytes-=level.bytes;
    this.gl.deleteBuffer(level.buffer);
    disposeMesh(this.gl,level.gpu);
  }

  detail(group,pinned,remaining,limits) {
    if(group.triangles>remaining)return null;
    const cached=this.detailGroups.get(group);
    if(cached) return cached;
    const id=group.members[0].node.kitId;
    const mesh=kitMesh(id,true);
    if(!mesh||mesh===kitMesh(id)) return null;
    group.triangles=mesh.indices.length/3;
    if(group.triangles>remaining)return null;
    const bytes=mesh.vertices.byteLength+mesh.indices.byteLength+group.array.byteLength;
    if(bytes>limits.bytes) return null;
    while(this.detailGroups.size>=limits.types || this.detailBytes+bytes>limits.bytes) {
      const stale=[...this.detailGroups.keys()].find(g=>!pinned.has(g));
      if(!stale) return null;
      this.release(stale);
    }
    const gpu=this.upload(mesh);
    if(!gpu) return null;
    const level={members:group.members,bytes};
    this.allocate(gpu,level);
    this.gl.bindVertexArray(null);
    this.detailGroups.set(group,level);
    this.detailBytes+=bytes;
    return level;
  }

  update(selected,hovered,cam,moving,quality=2,range="auto") {
    const key=[cam.tx,cam.ty,cam.tz,cam.dist,cam.yaw,cam.pitch,cam.vw,cam.vh,cam.plan,quality,range,moving,hovered,...selected].join("|");
    if(!this.dirty&&this.selection===key) return;
    this.selection=key;
    this.dirty=false;
    const gl=this.gl;
    const candidates=[],point={};
    const limits=districtDetail(quality,range);
    let changed=false;
    for(const group of this.groups.values()){
      group.count=0;
      group.seen=0;
      for (const entry of group.members) {
        const culled=!kitInFrame(cam,entry.node);
        if(entry.culled!==culled)changed=true;
        entry.culled=culled;
        if(entry.culled)continue;
        const score=limits.scale&&detailScore(cam,entry.node,!!entry.detail,point,limits.scale);
        if(score) {
          // Moving the mouse should highlight a prop, not replace nearby façades.
          const focus=selected.has(entry.node.id)?cam.vh*5:0;
          candidates.push({entry,group,score:score+focus,focus});
        }
      }
    }
    for(const level of this.detailGroups.values()) level.count=0;
    candidates.sort((a,b)=>b.score-a.score);
    // Rank the first instance of each mesh above a run of identical paving
    // stones. Keep the second copy of a pair of flanking sentinels comparable.
    for(const c of candidates) {
      const copies=c.group.seen++;
      if(!c.focus)c.score/=1+copies*(FLOOR_KIT.test(c.entry.node.kitId)?1.4:.22);
    }
    candidates.sort((a,b)=>b.score-a.score);
    const picked=new Map(),pinned=new Set();
    let remaining=limits.triangles;
    for(const {entry,group} of candidates) {
      if(picked.size>=limits.instances||remaining<256) break;
      if(pinned.size>=limits.types&&!pinned.has(group)) continue;
      if(moving&&!this.detailGroups.has(group)) continue;
      const level=this.detail(group,pinned,remaining,limits);
      if(!level||level.gpu.count/3>remaining) continue;
      remaining-=level.gpu.count/3;
      pinned.add(group);
      picked.set(entry,level);
    }
    // When the user lowers the range, also retire inactive high-detail buffers.
    for(const group of this.detailGroups.keys()){
      if(this.detailGroups.size<=limits.types && this.detailBytes<=limits.bytes) break;
      if(!pinned.has(group)) this.release(group);
    }
    for(const group of this.groups.values()){
      for(const entry of group.members) {
        if(entry.culled)continue;
        const {node,modelMat}=entry, target=picked.get(entry)||group;
        if(Boolean(entry.detail)!==picked.has(entry)) changed=true;
        entry.detail=picked.has(entry);
        if(!entry.detail&&this.occlusion.hidden.has(entry))continue;
        const array=target.array,i=target.count++*20;
        array.set(modelMat,i);
        const hex=parseInt((node.tint||"#ffffff").slice(1),16);
        array[i+16]=((hex>>>16)&255)/255;
        array[i+17]=((hex>>>8)&255)/255;
        array[i+18]=(hex&255)/255;
        array[i+19]=selected.has(node.id)?1:hovered===node.id?.45:0;
      }
    }
    // Keep culled instances in the trailing part of the same VBO for
    // shadow casting. Hiding a parcel must not remove its shadow on the road.
    for(const group of this.groups.values())group.shadowCount=group.count;
    for(const entry of this.occlusion.hidden){
      if(entry.culled||entry.detail)continue;
      const group=this.groups.get(entry.staticGpu);
      group.array.set(entry.modelMat,20*group.shadowCount++);
    }
    for(const {array,buffer,count,shadowCount} of [...this.groups.values(),...this.detailGroups.values()]) {
      const size=shadowCount??count;
      if(!size) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,array,0,size*20);
    }
    return changed;
  }

  draw(uniform,pass="shadow") {
    const gl=this.gl;
    gl.uniform1i(uniform,1);
    for(const group of [...this.groups.values(),...this.detailGroups.values()]){
      const gpu=group.gpu;
      if(pass!=="shadow"&&group.structure!==(pass==="buildings"))continue;
      const count=pass==="shadow"?(group.shadowCount??group.count):group.count;
      if(!count) continue;
      gl.bindVertexArray(gpu.vao);
      gl.drawElementsInstanced(gl.TRIANGLES,gpu.count,gl.UNSIGNED_INT,0,count);
    }
    gl.uniform1i(uniform,0);
  }

  dispose() {
    this.occlusion.reset();
    for(const group of this.detailGroups.keys()) this.release(group);
    for (const group of this.groups.values()) this.gl.deleteBuffer(group.buffer);
  }
}

export const WORKSHOP_GROUND=`
float workshopLine(vec2 p,float width) {
  vec2 k=max(vec2(.0001),fwidth(p));
  vec2 g=abs(fract(p-.5)-.5)/k;
  vec2 line=(1.-smoothstep(vec2(0.),vec2(width),g))*(1.-smoothstep(vec2(.13),vec2(.45),k));
  return max(line.x,line.y);
}
vec4 workshopGrid(vec2 xz){
  vec2 uv=xz/uFloor.z;
  float minor=workshopLine(uv,.95);
  float major=workshopLine(uv*.2,1.3);
  float measure=workshopLine(uv*.04,1.33);
  float a=max(max(minor*.21,major*.43),measure*.48);
  vec2 delta=abs(xz)/max(fwidth(xz),vec2(.00001));
  vec2 axis=1.-smoothstep(vec2(.1),vec2(1.37),delta);
  vec3 c=mix(vec3(.39,.54,.58),vec3(.62,.67,.67),major);
  c=mix(c,vec3(.51,.67,.84),axis.x);
  c=mix(c,vec3(.84,.37,.22),axis.y);
  vec2 edge=(uFloor.xy-abs(xz))/max(fwidth(xz),vec2(.00001));
  float rim=uFloor.w>.5?0.:1.-smoothstep(.41,2.,min(edge.x,edge.y));
  return vec4(mix(c,vec3(.81,.645,.38),rim),max(a,max(rim,.85*max(axis.x,axis.y))));
}
float workshopStone(vec2 p) {
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x),
             mix(hash21(i+vec2(0.,1.)),hash21(i+vec2(1.)),f.x),f.y);
}

// X is the optional grid, Y is the survey pass, Z picks the brush ink,
// W shifts the fractured stone deterministically for every seed.
uniform vec4 uSurvey;
uniform vec4 uCursor;
vec4 workshopSurvey(vec2 p) {
  vec4 c=uSurvey.x>.5?workshopGrid(p):vec4(0.);
  if(uSurvey.z>.5) {
    vec2 delta=abs(p-uCursor.xy);
    float d=mix(length(delta),max(delta.x,delta.y),uCursor.w);
    float px=max(1e-5,fwidth(d));
    float ink=1.-smoothstep(.72,2.1,abs(d-uCursor.z)/px);
    float halo=1.-smoothstep(1.75,3.8,abs(d-uCursor.z)/px);
    float inside=1.-smoothstep(.12,1.,d/uCursor.z);
    vec3 paint=uSurvey.z<1.5?vec3(.39,.965,.87):uSurvey.z<2.5?vec3(1.,.352,.166):vec3(1.,.78,.41);
    float center=1.-smoothstep(1.,2.,length(delta)/px);
    float line=max(ink,center);
    c.rgb=mix(c.rgb,mix(vec3(.015,.011,.01),paint,line),max(max(halo,line),inside*.43));
    c.a=max(c.a,max(max(.85*halo,line),inside*.16));
  }
  if(c.a<.004)discard;
  return c;
}
// Offset Voronoi fractures. The edge width fades below a pixel, so the
// perspective and the exported battle map keep the same density of detail.
vec3 fault(vec2 p) {
  vec2 i=floor(p),f=fract(p);
  float nearD=9., nextD=9., tint=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
    vec2 a=vec2(float(x),float(y));
    float v=hash21(i+a);
    vec2 delta=a-f+.1+.8*vec2(v,fract(v*23.51));
    float d=dot(delta,delta);
    if(d<nearD){nextD=nearD; nearD=d; tint=v;}
    else nextD=min(nextD,d);
  }
  return vec3(sqrt(nextD)-sqrt(nearD),tint,sqrt(nearD));
}
vec3 workshopFloor(vec3 p,vec3 V){
  vec3 N=normalize(vNorm);
  vec3 plane=normalize(cross(dFdx(p),dFdy(p)));
  if(dot(plane,V)<0.)plane=-plane;
  float wall=1.-smoothstep(.035,.67,abs(plane.y));
  vec2 border=abs(uFloor.xy-abs(p.xz));
  float block=uFloor.w>.5?smoothstep(0.,2.8,min(border.x,border.y)):1.;
  N=normalize(mix(N,plane,.28*block*(1.-wall)+wall));
  float fall=1.-smoothstep(-.92,.81,vEm);
  vec3 ws=p+vec3(uSurvey.w,0.,uSurvey.w*.719);
  vec2 q=ws.xz+ws.y*vec2(.31,-.42);
  vec2 face=vec2(ws.x*.827+ws.z*.612,ws.y);
  vec2 uv=abs(plane.y)<.51?face:q;
  float px=max(.001,max(length(dFdx(uv)),length(dFdy(uv))));
  vec2 rockUV=uv;
  if(uFloor.w>.5){
    vec2 shift=vec2(workshopStone(uv*.041),workshopStone(uv*.057+16.29));
    rockUV+=(shift-.5)*8.5;
  }
  vec4 massif=texture(uForge,rockUV*.024);
  vec4 schist=texture(uForge,rockUV*.13+massif.ba*.054);
  vec4 grit=texture(uForge,uv*.576);
  vec4 fine=texture(uForge,uv.yx*2.15);
  float grains=schist.r*.59+grit.r*.29+fine.r*.12;
  float dust=massif.r*.63+schist.r*.37;
  float drift=.5;
  if(uFloor.w>.5){
    // Wide swathes of soot and old mineral stains cross many streets. The
    // different scale and rotation break up repetition of the fine stone.
    vec2 region=mat2(.812,.584,-.584,.812)*uv;
    drift=texture(uForge,region*vec2(.0031,.0057)+massif.ba*.021).r;
    dust+=.39*(drift-.5);
  }
  float ash=smoothstep(.446,.678,dust+.18*(grit.r-.5));
  float gritFade=1.-smoothstep(.04,.31,px);
  float ledge=smoothstep(.18,.79,N.y);
  vec2 broken=mat2(.91,.42,-.42,.91)*uv*vec2(.38,.466);
  broken+=.167*schist.r+.087*grit.r+.327*massif.ba;
  vec3 crack=fault(broken);
  float aa=clamp(.65*px,.001,.18);
  float joint=(1.-smoothstep(.009,.025+aa,crack.x))*(1.-smoothstep(.095,.38,px));
  float fleck=smoothstep(.62,.87,grit.r+.33*schist.r-.17);
  float lip=(1.-smoothstep(.005,.017+aa,abs(crack.x-.036)))*gritFade;
  float age=smoothstep(.17,.55,schist.r-.4*massif.r);
  vec3 rock=mix(vec3(.073,.092,.121),vec3(.18,.187,.20),ash);
  rock=mix(rock,vec3(.116,.095,.086),.65*age);
  rock*=.78+.38*crack.y+.17*grains;
  rock*=1.-joint*.65;
  rock+=vec3(.216,.219,.23)*lip*(.24+.42*age);
  float patina=1.-smoothstep(.29,.585,grains);
  // Weathered metal splints, ebon volcanic rock, pale bone and wind-blown sediment.
  vec3 metal=mix(vec3(.109,.169,.168),vec3(.247,.192,.147),ash);
  vec2 slat=uv/vec2(4.79,1.08);
  slat.x+=hash21(vec2(1.,floor(slat.y)))*3.;
  vec2 lug=abs(fract(slat)-.5);
  float stud=1.-smoothstep(.01,.027+aa*.39,length((lug-vec2(.466,.39))*vec2(3.2,1.)));
  metal*=1.-workshopLine(slat,1.16)*.51;
  metal+=vec3(.26,.17,.086)*stud*gritFade;
  float ripple=sin(q.x*3.1+q.y*2.3+massif.r*14.+schist.r*5.);
  vec3 sand=vec3(.395,.252,.151)*(.81+.24*ash+.11*ripple*gritFade);
  float vein=abs(sin(q.y*.91+q.x*.47+dust*5.7));
  vec3 bone=vec3(.363,.329,.285)*(.96+.19*ash-.48*joint-.14*patina-.125*(1.-smoothstep(.06,.211,vein)));
  vec3 weights=smoothstep(vec3(.12),vec3(.86),vCol+vec3((grains-.5)*.49));
  weights*=1./max(1.,dot(weights,vec3(1.)));
  vec3 base=rock*(1.-dot(weights,vec3(1.)))+metal*weights.x+sand*weights.y+bone*weights.z;
  base*=(.43+1.16*grains)*(1.+.47*(drift-.5));
  base+=vec3(.193,.143,.1)*(fleck*.55+grit.g*.16+fine.g*.28)*gritFade;
  // Dark cleavage bands run through the side of the promontory.
  float seam=abs(sin(ws.y*2.25+ws.x*.15+ws.z*.32+massif.r*6.9+schist.r*1.93));
  float fracture=pow(clamp(1.-seam,0.,1.),8.);
  float strata=max(wall,fall);
  base=mix(base,rock*(.76+.195*seam-.36*joint),strata);
  float spark=fracture*smoothstep(.44,.67,grains)*strata;
  vec3 emission=vec3(.347,.103,.045)*spark+vec3(.057,.014,.006)*strata*joint;
  vec2 slope=(schist.ba-.5)*.36+(grit.ba-.5)*.53+(fine.ba-.5)*.26;
  slope+=(crack.y-.5)*.16;
  vec3 normal=brushedNormal(N,uv,slope*(1.1-.52*weights.x));
  vec3 L=normalize(vec3(-.57,.79,.53));
  vec3 H=normalize(V+L);
  float shine=pow(max(0.,dot(normal,H)),mix(41.,81.,weights.x));
  float lit=max(0.,dot(normal,L));
  float fres=pow(max(0.,1.-abs(dot(normal,V))),3.);
  vec3 reflectance=vec3(.48,.655,.87)*(.27*shine+.082*fres)*(.84+weights.x-.71*weights.y);
  base=(base*(.48+.85*lit)+reflectance)*clamp(vEm,.084,1.14);
  float occ=veil(p+normal*.065,.000022,true);
  float rough=.66-.32*weights.x,metallic=.39+.54*weights.x;
  streetWeather(p,V,normal,base,rough,metallic,emission,1.-wall);
  vec3 surface=cityLight(p,normal,V,rough,metallic,base,emission);
  float dist=length(uCamEye-p);
  if(uFloor.w>.5)return mix(surface*(.70+.30*occ),cityHaze,max(districtFog(p,dist),fall*.24));
  float fog=uEditor.z>.5?0.:uEditor.y*smoothstep(.47,2.,dist/max(1.,uEditor.w))*.47;
  return mix(surface*(.70+.30*occ),vec3(.112,.147,.179),max(fog,fall*.24));
}`;

function disposeMesh(gl,mesh) {
  if(!mesh) return;
  gl.deleteBuffer(mesh.vbo);
  gl.deleteBuffer(mesh.ibo);
  gl.deleteVertexArray(mesh.vao);
}

export class WorkshopStage {
  constructor(r) {
    this.finish=createWorkshopFinish(r.gl);
    this.prints=new SurfacePrints();
    this.ground=new GroundMesh();
    this.fringe=new WorkshopFringe(r);
    this.foundations=new WorkshopFoundations(r);
    this.model=new Float32Array(16);
    this.model[15]=1;
    this.previewMatrix=new Float32Array(16);
  }

  surface(r,cam,w) {
    const map=w.edit&&w.map?w.map:r.data.workshopMap,gl=r.gl,u=r.progs.arch.u;
    const m=this.model;
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D,this.finish);
    gl.uniform1i(u.uForge,7);
    this.prints.bind(gl,u,r.data.workshopMap);
    gl.activeTexture(gl.TEXTURE0);
    const kind=["void","obsidian","iron","sand","bone"].indexOf(map.base);
    const seed=((map.terrain?.seed||0)%8191)*.0251;
    const brush=w.edit&&w.tool==="terrain"&&w.brushPoint;
    const grid=w.edit && w.grid;
    gl.uniform4f(u.uFloor,map.width*.5,map.depth*.5,Number(map.grid)||1,map.expansive===true?(map.base==="void"?2:1):0);
    gl.uniform4f(u.uSurvey,0,0,0,seed);
    if(!kind&&!grid&&!brush)return;
    const ground=this.ground;
    ground.update(r,map,w.landVersion);
    m[0]=1;m[5]=1;m[10]=1;m[13]=-.004;
    if(kind!==0) {
      gl.uniformMatrix4fv(u.uModel,false,m);
      gl.bindVertexArray(ground.gpu.vao);
      gl.drawElements(gl.TRIANGLES,cam.plan||map.expansive===true?ground.inner:ground.count,gl.UNSIGNED_INT,0);
      this.fringe.draw(r,cam,w,map);
      this.foundations.draw(r,cam,w,map);
    }
    if(!grid&&!brush)return;
    const code=w.brush==="raise"||w.brush==="restore"?1:w.brush==="cut"||w.brush==="lower"?2:3;
    const survey=!!kind&&(brush||w.grounded);
    m[5]=survey?1:1e-8;
    m[13]=(brush?0:(Number(w.plane)||0))+(survey?.006:.002);
    gl.uniform4f(u.uSurvey,grid?1:0,1,brush?code:0,seed);
    gl.uniform4f(u.uCursor,brush?.x||0,brush?.z||0,w.radius||1,w.brushShape==="square"?1:0);
    gl.uniformMatrix4fv(u.uModel,false,m);
    gl.depthMask(false);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-1,-1);
    gl.bindVertexArray(ground.gpu.vao);
    gl.drawElements(gl.TRIANGLES,ground.survey,gl.UNSIGNED_INT,ground.count*4);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.depthMask(true);
    gl.uniform4f(u.uSurvey,0,0,0,seed);
  }

  ghost(r,cam,w,time,url) {
    const row=workshopGhosts(w),n=row[0];
    if(!n) return;
    const gl=r.gl;
    if(n.kitId) {
      if(n.kitId!==this.ghostKey) {
        disposeMesh(gl,this.ghostGpu);
        this.ghostKey=n.kitId;
        this.ghostGpu=r._uploadArchMesh(kitMesh(n.kitId),false);
      }
      if(!this.ghostGpu) return;
      const p=r.progs.arch;
      gl.useProgram(p.prog);
      r._lighting.coat(p.prog,n,-1);
      gl.uniform1f(p.u.uHighlight,0);
      gl.enable(gl.BLEND);
      gl.blendColor(0,0,0,.49);
      gl.blendFunc(gl.CONSTANT_ALPHA,gl.ONE_MINUS_CONSTANT_ALPHA);
      gl.bindVertexArray(this.ghostGpu.vao);
      for (const item of row) {
        gl.uniformMatrix4fv(p.u.uModel,false,workshopMatrix(item,this.previewMatrix));
        gl.drawElements(gl.TRIANGLES,this.ghostGpu.count,gl.UNSIGNED_INT,0);
      }
      r._lighting.coat(p.prog);
    } else {
      const spec=commorraghAsset(n);
      if(!spec||!r.glb) return;
      const opts=r._glbDrawOpts;
      opts.atmoCol=r._glbSteel;
      opts.highlight=.1;
      opts.fogCol=null;
      r.glb.beginBatch(cam.viewProj,cam.eye,time);
      r._lighting.bind(r.glb.prog,r._panorama,r.data.workshopMap,cam);
      r._lighting.coat(r.glb.prog,n,-1);
      gl.enable(gl.BLEND);
      gl.blendColor(0,0,0,.57);
      gl.blendFunc(gl.CONSTANT_ALPHA,gl.ONE_MINUS_CONSTANT_ALPHA);
      for(const item of row)
        drawWebwayAsset(r.glb,cam,workshopMatrix(item,this.previewMatrix,spec),opts,url(spec.lodFile),url(spec.file),false,false);
      r.glb.endBatch();
      gl.enable(gl.DEPTH_TEST);
    }
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  }

  // Для мастерской дальний город статичен до смены ракурса. Не пересчитываем
  // тысячи шпилей при перетаскивании, смене выделения и предпросмотре рядов.
  backdrop(r,cam,time,dys,target,width,height) {
    const gl=r.gl;
    const scale=Math.min(.74,1024/Math.max(width,height));
    const w=Math.round(width*scale),h=Math.round(height*scale);
    if(!this.background) this.background={buffer:gl.createFramebuffer(),depth:gl.createRenderbuffer(),texture:gl.createTexture()};
    const b=this.background;
    const map=r._workshop;
    const key=[w,h,map?.base,map?.expansive,map?.width,map?.depth,map?.style,map?.sky,map?.phase,map?.fog,
      cam.yaw,cam.pitch,cam.dist,cam.tx,cam.ty,cam.tz,dys,...r._lighting.sun,r._weather?.angle,...(r._weather?.sun.slice(0,3)||[])].join("|");
    const {prog,u}=r.progs.sky;
    if(b.key!==key) {
      gl.bindFramebuffer(gl.FRAMEBUFFER,b.buffer);
      if(b.width!==w||b.height!==h) {
        gl.bindTexture(gl.TEXTURE_2D,b.texture);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,b.texture,0);
        gl.bindRenderbuffer(gl.RENDERBUFFER,b.depth);
        gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,b.depth);
        gl.bindRenderbuffer(gl.RENDERBUFFER,null);
        gl.bindTexture(gl.TEXTURE_2D,r._panorama);
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) {
          gl.bindFramebuffer(gl.FRAMEBUFFER,target);
          return false;
        }
        b.width=w;b.height=h;
      }
      gl.viewport(0,0,w,h);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(u.uWorkshopSky,-1);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      // Preserve sky visibility behind translucent silhouettes in the cache.
      gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE_MINUS_SRC_ALPHA);
      r._districts.draw(cam,time,r._lighting.sun,dys,map,r._weather);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.bindFramebuffer(gl.FRAMEBUFFER,target);
      gl.viewport(0,0,width,height);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(prog);
      gl.bindVertexArray(r.emptyVao);
      b.key=key;
    }
    gl.uniform1f(u.uWorkshopSky,4);
    gl.bindTexture(gl.TEXTURE_2D,b.texture);
    return true;
  }

  dispose(gl) {
    this.prints.dispose(gl);
    gl.deleteTexture(this.finish);
    if(this.background) {
      gl.deleteTexture(this.background.texture);
      gl.deleteFramebuffer(this.background.buffer);
      gl.deleteRenderbuffer(this.background.depth);
    }
    this.ground.dispose(gl);
    this.fringe.dispose(gl);
    this.foundations.dispose(gl);
    disposeMesh(gl,this.ghostGpu);
  }
}
