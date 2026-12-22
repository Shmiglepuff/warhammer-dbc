import { StreetLights, STREET_GLSL } from "./workshop-lights.mjs";
import { fireLights } from "./commorragh-conflict.mjs";
// Геометрия теней использует готовые VAO моделей. Первичный свет —
// крупнейшая видимая Ильмеа, для карты без светил — зарево за горизонтом.
import { lookAtMat4, mulMat4, perspectiveMat4 } from "./diorama-camera.mjs";
import { compileProg } from "./diorama-shaders.mjs";

const SIZE=1024;
const MAP_GLSL=`
uniform highp sampler2D uOcclusionMap;
uniform mat4 uLightClip;
uniform float uShadowOn;
float veil(vec3 pos,float bias,bool filtered) {
  if (uShadowOn<.5) return 1.;
  vec4 q=uLightClip*vec4(pos,1.);
  if(q.w<=0.) return 1.;
  vec3 p=q.xyz/q.w*.5+.5;
  float edge=max(abs(p.x-.5),abs(p.y-.5));
  if(edge>=.5 || p.z<=0. || p.z>=1.) return 1.;
  vec2 texel=vec2(1./float(textureSize(uOcclusionMap,0).x));
  float z=p.z-bias;
  float v=step(z,texture(uOcclusionMap,p.xy).r);
  if(filtered){
    v+=step(z,texture(uOcclusionMap,p.xy+texel*vec2(.73,.41)).r);
    v+=step(z,texture(uOcclusionMap,p.xy+texel*vec2(-.59,.67)).r);
    v+=step(z,texture(uOcclusionMap,p.xy+texel*vec2(-.23,-.88)).r);
    v*=.25;
  }
  return mix(v,1.,smoothstep(.42,.50,edge));
}`;

// Подключается только к шейдерам диорамы. Отражаем в металле реальную
// панораму, усиливая рассеяние на старой меди и шероховатом камне.
export const CITY_LIGHT_GLSL=MAP_GLSL+`
#define CITY_SURFACE
uniform float uCityLights;
uniform vec3 uCaptive;
uniform vec4 uLamps[6];
uniform vec4 uEditor;
uniform vec4 uCoat;
uniform sampler2D uReflection;
${STREET_GLSL}
vec3 cityLight(vec3 p,vec3 N,vec3 V,float roughness,float metal,vec3 base,vec3 emission) {
  vec3 toSun=uCaptive-p;
  vec3 sun=normalize(toSun);
  vec3 R=reflect(-V,N);
  float facing=max(0.,dot(N,sun));
  float lit=veil(p+N*.11,.00012,true);
  float glow=1./(1.+.00014*dot(toSun,toSun));
  float flare=pow(max(0.,dot(R,sun)),mix(80.,5.,roughness));
  vec2 uv=vec2(.5+atan(R.x,-R.z)/3.14159265,clamp(.47-R.y*.43,0.,1.));
  vec4 env=textureLod(uReflection,uv,roughness*4.2);
  vec3 mirrored=mix(vec3(.103,.163,.234),env.rgb*.43,env.a);
  float edge=pow(clamp(1.-abs(dot(N,V)),0.,1.),2.);
  vec3 copper=vec3(1.,.276,.091);
  vec3 col=base*mix(.68,1.15,lit);
  col+=mirrored*metal*(.031+.24*edge)*(1.-roughness*.7);
  col+=copper*glow*lit*(.047*facing+flare*.49*(1.-roughness*.55));
  for (int i=0;i<6;i++) {
    vec4 lamp=(uStreets.x>0.&&i<4)?streetLamp(p,i):uLamps[i];
    vec3 delta=lamp.xyz-p;
    float d2=dot(delta,delta)+.015;
    vec3 L=delta*inversesqrt(d2);
    float h=max(dot(L,N),0.)+.64*pow(max(dot(L,R),0.),12.);
    vec3 color=lamp.w<0.?vec3(.31,.56,.81):copper;
    col+=color*abs(lamp.w)*h/(d2+1.6);
  }
  if(uEditor.x>0.){
    vec4 coat=uCoat;
    #ifdef ARCH_SURFACE
      if(vMark.w>=0.) coat=vMark;
    #endif
    col*=uEditor.x;
    col=(col+emission)*mix(vec3(.13),vec3(1.),coat.rgb);
    if(coat.a<0.) col=col*.56+vec3(.133,.501,.412);
    else col+=vec3(.139,.074,.028)*coat.a*(1.+edge*2.);
    return col;
  }
  return col+emission;
}`;

const DEPTH_VS=`#version 300 es
layout(location=0) in vec3 aPos;
layout(location=5) in mat4 aInstance;
uniform bool uKitPass;
uniform mat4 uLightClip,uModel;
void main(){gl_Position=uLightClip*(uKitPass?aInstance:uModel)*vec4(aPos,1.);}`;
const DEPTH_FS=`#version 300 es
precision highp float;
void main(){}`;

const SHAFT_VS=`#version 300 es
precision highp float;
uniform vec3 uRight,uUp;
uniform mat4 uViewProj;
uniform vec4 uSource;
out vec3 vWorld;
void main(){
  vec2 q=vec2(gl_VertexID==1 || gl_VertexID==3 ? 1.:-1.,gl_VertexID>=2 ? 1.:-1.);
  vWorld=uSource.xyz+(uRight*q.x+uUp*q.y)*(uSource.w*7.);
  gl_Position=uViewProj*vec4(vWorld,1.);
}`;
const SHAFT_FS=`#version 300 es
precision highp float;
${MAP_GLSL}
in vec3 vWorld;
uniform vec4 uSource;
uniform vec3 uEye;
uniform float uTime;
out vec4 outColor;
void main(){
  vec3 ray=normalize(vWorld-uEye);
  vec3 origin=uEye-uSource.xyz;
  float middle=-dot(origin,ray);
  vec3 closest=(origin+middle*ray)/uSource.w;
  float d2=dot(closest,closest);
  if(d2>=49. || middle<0.) discard;
  float len=sqrt(max(0.,49.-d2));
  float jitter=.39+.22*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
  float scatter=0.;
  // Накопление рассеяния в ограниченном объёме. Геометрия клинков клетки
  // и зданий из теневого прохода прерывает отдельные пучки.
  for(int i=0;i<11;i++) {
    vec3 p=closest+ray*len*((float(i)+jitter)*(2./11.)-1.);
    float r=length(p);
    vec3 dir=p/max(.05,r);
    float grid=cos(atan(dir.x,dir.z)*8.+dir.y*3.);
    float shaft=.18+.82*smoothstep(.04,.93,grid);
    float dust=.75+.25*sin(p.x*2.7+p.y*1.6+p.z*3.1+uTime*.22);
    float shadow=veil(uSource.xyz+p*uSource.w,.00018,false);
    scatter+=dust*shaft*(.12+.88*shadow)*max(0.,1.-r/7.)/(.6+r*r);
  }
  float halo=exp(-sqrt(d2)*1.12)*.44;
  outColor=vec4(vec3(.93,.271,.068)*(halo+.28*scatter*len/5.5),1.);
}`;

function program(gl,vs,fs,keys) {
  const prog=compileProg(gl,vs,fs);
  const u=Object.fromEntries(keys.map(k=>[k,gl.getUniformLocation(prog,k)]));
  return {prog,u};
}

export class CityLighting {
  constructor(gl) {
    this.gl=gl;
    this.lamps=new Float32Array(24);
    this.sun=new Float32Array(3);
    this.sources=Array.from({length:3},()=>new Float32Array(4));
    this.clip=new Float32Array(16);
    this.proj=perspectiveMat4(2.26,1,1.08,520);
    this.view=new Float32Array(16);
    this.matrix=new Float32Array(16);
    this.targets=new WeakMap();
    this.depth=program(gl,DEPTH_VS,DEPTH_FS,["uLightClip","uModel","uKitPass"]);
    this.shafts=program(gl,SHAFT_VS,SHAFT_FS,["uLightClip","uSource","uViewProj","uRight","uUp","uEye","uShadowOn","uTime","uOcclusionMap"]);
    this.fbo=gl.createFramebuffer();
    this.map=gl.createTexture();
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D,this.map);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,SIZE,SIZE,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,this.map,0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    this.shadows=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.bindTexture(gl.TEXTURE_2D,null);
    gl.activeTexture(gl.TEXTURE0);
  }

  update(r,visible,time) {
    this.lamps.fill(0);
    this.count=0;
    const map=r.data?.workshopMap;
    const streets=map?.expansive===true?(this.streets??=new StreetLights()):null;
    streets?.begin(map,time);
    let lights=streets?4:map?0:fireLights(r,visible,time,this.lamps);
    const target=[0,0,0];
    let places=0;
    for(const entry of r._nodeEntries) {
      const n=entry.node;
      if(visible&&!visible.has(n.stratum)) continue;
      if(n.archetype==="ilmaea_sun") {
        const radius=(n.scale||1)*3.4;
        // Верхняя тройка по видимому размеру источника, без полной сортировки.
        if(this.count===3 && this.sources[2][3]>=radius) continue;
        const index=this.count<3?this.count++:2;
        this.sources[index].set([n.x,n.y+4.5*(n.scale||1)*(n.inverted?-1:1),n.z,radius]);
        for(let i=index;i>0 && this.sources[i-1][3]<this.sources[i][3];i--){
          [this.sources[i-1],this.sources[i]]=[this.sources[i],this.sources[i-1]];
        }
      } else {
        target[0]+=n.x; target[1]+=n.y; target[2]+=n.z; places++;
        if(streets)streets.add(n);
        else if(map && lights<6 && /^(?:brazier|lamp|portal)(?:-|$)/.test(n.kitId)){
          this.lamps.set([n.x,n.y+(n.kitId.startsWith("brazier")?1.18:2.17)*(n.scale||1)*(n.scaleY||1),n.z,
            n.kitId.startsWith("portal")?-.65:.54+.054*Math.sin(time*4+n.z)],lights++*4);
        }else if(lights<3 && (n.siege||n.uprising||n.archetype==="webway_gate"||n.archetype==="obsidian_starport")){
          const cool=n.archetype==="webway_gate"&&!n.siege;
          this.lamps.set([n.x,n.y+3,n.z,(cool?-.83:1.41)*(.92+.08*Math.sin(time*3+n.x))],lights++*4);
        }
      }
    }
    streets?.finish();
    const traffic=r._flights;
    for(let i=0;i<(traffic?.count||0)&&lights<6;i++) {
      const m=traffic.pool[i].mat;
      this.lamps.set([m[12]-m[8],m[13],m[14]-m[10],i%2?.28:-.24],lights++*4);
    }
    if(this.count) this.sun.set(this.sources[0].subarray(0,3));
    else if(map) {
      const span=Math.max(map.width,map.depth);
      this.sun.set([-span*.52,span*.81,-span*.38]);
    }else this.sun.set([-73,104,-69]);
    if(places) for(let j=0;j<3;j++) target[j]/=places;
    if(Math.hypot(...target.map((v,j)=>v-this.sun[j]))<1) target[1]-=24;
    if(map&&!this.count) target.fill(0);
    if(this.mapSpan!==(map?Math.max(map.width,map.depth):0)){
      this.mapSpan=map?Math.max(map.width,map.depth):0;
      perspectiveMat4(map?1.85:2.26,1,map?Math.max(.18,this.mapSpan*.012):1.08,map?Math.max(520,this.mapSpan*2.6):520,this.proj);
    }
    lookAtMat4(this.sun,target,this.view);
    mulMat4(this.proj,this.view,this.clip);
  }

  drawShadows(r,visible) {
    if(!this.shadows) return;
    const gl=this.gl, {prog,u}=this.depth;
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);
    gl.viewport(0,0,SIZE,SIZE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(prog);
    gl.uniformMatrix4fv(u.uLightClip,false,this.clip);
    r._kitBatch?.draw(u.uKitPass);
    const draw=(gpu,mat)=>{
      gl.uniformMatrix4fv(u.uModel,false,mat);
      gl.bindVertexArray(gpu.vao);
      gl.drawElements(gl.TRIANGLES,gpu.count,gl.UNSIGNED_INT,0);
    };
    for(const ne of r._nodeEntries) {
      if(r._kitBatch && ne.node.kitId) continue;
      if(visible&&!visible.has(ne.node.stratum)) continue;
      if(!ne.glbSpec && ne.staticGpu) draw(ne.staticGpu,ne.modelMat);
      if(!ne.shadowUrl) continue;
      const asset=r.glb?.cache.get(ne.shadowUrl);
      if(asset?.state!=="ready") continue;
      for(const prim of asset.prims) {
        mulMat4(ne.shadowMat,prim.nodeMat,this.matrix);
        gl.uniformMatrix4fv(u.uModel,false,this.matrix);
        gl.bindVertexArray(prim.vao);
        if(prim.ibo) gl.drawElements(gl.TRIANGLES,prim.indexCount,prim.indexType,0);
        else gl.drawArrays(gl.TRIANGLES,0,prim.vertCount);
      }
    }
    for(const le of r._linkEntries){
      if(!le.gpu||le.link.hidden||le.link.gmOnly||le.link.closed) continue;
      if(visible&&(!visible.has(le.fromStratum)||!visible.has(le.toStratum))) continue;
      if(["chainbridge","skybridge"].includes(le.link.type)) draw(le.gpu,r._identMat);
    }
    r._flights?.draw(gl,u.uModel);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }

  coat(prog,node,strength=0) {
    const u=this.targets.get(prog);
    const color=node?.tint||"#ffffff";
    const hex=Number.parseInt(color.slice(1),16);
    this.gl.uniform4f(u.uCoat,((hex>>>16)&255)/255,((hex>>>8)&255)/255,(hex&255)/255,strength);
  }

  bind(prog,panorama,workshop=null,cam=null) {
    const gl=this.gl;
    let u=this.targets.get(prog);
    if(!u) {
      const keys=["uCityLights","uShadowOn","uOcclusionMap","uLightClip","uLamps[0]","uCaptive","uReflection","uEditor","uCoat","uStreetLamps","uStreets"];
      u=Object.fromEntries(keys.map(k=>[k,gl.getUniformLocation(prog,k)]));
      this.targets.set(prog,u);
    }
    gl.uniform1f(u.uCityLights,panorama?1:0);
    gl.uniform4f(u.uEditor,workshop?(workshop.ambient??1):0,workshop?.fog??0,cam?.plan?1:0,cam?.dist||0);
    this.coat(prog);
    if(!panorama) return;
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D,this.map);
    gl.uniform1i(u.uOcclusionMap,5);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D,panorama);
    gl.uniform1i(u.uReflection,6);
    if(workshop?.expansive===true&&this.streets)this.streets.bind(gl,u);
    else {
      gl.uniform1i(u.uStreetLamps,6);
      gl.uniform3f(u.uStreets,0,0,0);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(u.uShadowOn,this.shadows?1:0);
    gl.uniformMatrix4fv(u.uLightClip,false,this.clip);
    gl.uniform4fv(u["uLamps[0]"],this.lamps);
    gl.uniform3fv(u.uCaptive,this.sun);
  }

  scatter(cam,emptyVao,time) {
    if(!this.count) return;
    const gl=this.gl,{prog,u}=this.shafts;
    gl.useProgram(prog);
    gl.bindVertexArray(emptyVao);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D,this.map);
    gl.uniform1i(u.uOcclusionMap,5);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniformMatrix4fv(u.uLightClip,false,this.clip);
    gl.uniformMatrix4fv(u.uViewProj,false,cam.viewProj);
    gl.uniform3fv(u.uRight,cam.right);
    gl.uniform3fv(u.uUp,cam.up);
    gl.uniform3fv(u.uEye,cam.eye);
    gl.uniform1f(u.uTime,time);
    for(let i=0;i<this.count;i++){
      gl.uniform1f(u.uShadowOn,!i&&this.shadows?1:0);
      gl.uniform4fv(u.uSource,this.sources[i]);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    }
  }

  dispose() {
    const gl=this.gl;
    this.streets?.dispose(gl);
    gl.deleteFramebuffer(this.fbo);
    gl.deleteTexture(this.map);
    gl.deleteProgram(this.depth.prog);
    gl.deleteProgram(this.shafts.prog);
  }
}
