// WebGL2 turntable. The shadow map is baked once per selection.
import {pieces as all} from "../../module/apps/sector/webway/workshop/model.mjs";
import {kitMesh} from "../../module/apps/sector/webway/workshop/catalog.mjs";
import {parseGlb} from "../../module/apps/sector/webgl/glb-parser.mjs";
const stride=11,pow=Math.pow;
function landmark(id){
 const {primitives}=parseGlb(Uint8Array.from(atob(globalThis.sculpt[id]),c=>c.charCodeAt(0)).buffer);
  const vertices = new Float32Array(primitives.reduce((n, p) => n + p.vertCount * stride, 0));
  const indices = new Uint32Array(primitives.reduce((n, p) => n + p.indices.length, 0));
  let base = 0,
    offset = 0;
  for (const p of primitives) {
    const { baseColor, emissive } = p.material;
    const lit = emissive.some((x) => x > 0);
    for (let i = 0; i < p.vertCount; i++) {
      const j = (base + i) * stride;
      for (let k = 0; k < 3; k++) {
        vertices[j + k] = p.positions[i * 3 + k];
        vertices[j + 3 + k] = p.normals[i * 3 + k];
        vertices[j + 6 + k] = lit ? pow(emissive[k], 0.73) : 1.53 * baseColor[k] * p.colors[i * 3 + k];
      }
      vertices[j + 9] = lit ? 0.71 : 0;
      vertices[j + 10] = lit ? 5 : 1;
    }
    for (const i of p.indices) indices[offset++] = base + i;
    base += p.vertCount;
  }
  return { vertices, indices };
}

const $=s=>document.querySelector(s),nav=$("nav"),cv=$("canvas"),g=cv.getContext("webgl2",{antialias:true}),cat=$("#group"),q=$("#q");
const firstLandmark=all.findIndex(t=>t.archetype);
let visible=all,chosen=all.find(x=>x.id==="archon-palace")||all[0],ang=-.57,e=.39,z=1,len,center,r,spin=false,buf,idx;
let ready=false,foot=0,baseRadius=0,shadowBuffer,shadow,depth,main,film,texture,screen,resolve,filmDepth,screenColor;
const vs=`layout(location=0)in vec3 P;layout(location=1)in vec3 N;layout(location=2)in vec3 C;layout(location=3)in float E;layout(location=4)in float M;
uniform vec3 u,v,w,c;uniform vec2 size;uniform float radius;
out vec3 local,col,coord,n,normal;out float em,mt;
void main(){
 vec3 x=(P-c)/radius;
 gl_Position=vec4(dot(x,u)*size.x,dot(x,v)*size.y,-dot(x,w)*.96,1.);
 n=vec3(dot(N,u),dot(N,v),dot(N,w));normal=N;col=C;em=E;mt=M;coord=x;local=P;
}`
function prog(v,f){
 const out=g.createProgram();
 function shader(k,s){let a=g.createShader(k);g.shaderSource(a,"#version 300 es\nprecision highp float;\n"+s);g.compileShader(a);if(!g.getShaderParameter(a,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(a));g.attachShader(out,a)}
 shader(g.VERTEX_SHADER,v);shader(g.FRAGMENT_SHADER,f);g.linkProgram(out);
 if(!g.getProgramParameter(out,g.LINK_STATUS))throw Error(g.getProgramInfoLog(out));return out
}
const surface=`in vec3 n,col,coord,normal,local;in float em,mt;
uniform vec3 lightU,lightV,lightZ,u,v,w;
uniform highp sampler2DShadow depthMap;
uniform float gain;out vec4 color;
float noise3(vec3 p){
 vec3 b=floor(p),a=fract(p);a=a*a*(3.-2.*a);
 vec4 s=dot(b,vec3(1.,57.,113.))+vec4(0.,57.,113.,170.);
 vec4 q=mix(fract(sin(mod(s,809.))*43758.54),fract(sin(mod(s+1.,809.))*43758.54),a.x);
 return mix(mix(q.x,q.y,a.y),mix(q.z,q.w,a.y),a.z);
}
float shade(vec3 pos,float nl){
 vec3 c=vec3(dot(pos,lightU),dot(pos,lightV),-dot(pos,lightZ))*.48+.5;
 c.z-=.00049+.00096*(1.-nl);
 float s=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture(depthMap,c+vec3(float(i),float(j),0.)*.00071);
 return s/9.;
}
float band(float x,float width){return 1.-smoothstep(width,width+max(.001,fwidth(x)),abs(fract(x)-.5));}
void main(){
 vec3 N=normalize(n);if(N.z<0.)N=-N;
 vec3 L=normalize(vec3(dot(lightZ,u),dot(lightZ,v),dot(lightZ,w)));
 vec3 p=coord*16.;
 float metal=1.-smoothstep(1.2,1.8,mt);
 float mottled=noise3(p*2.7)*.38+noise3(p*8.6)*.32+noise3(p*23.)*.21+noise3(p*74.)*.09;
 vec3 a=abs(normal);
 vec2 uv=a.y>max(a.z,a.x)?p.xz:vec2(a.z>a.x?p.x:p.z,p.y);
 vec2 tile=uv*vec2(.81,1.41);
 tile.x+=.5*floor(tile.y+.5);
 float joint=max(band(tile.x,.009),band(tile.y,.014))*(1.-smoothstep(.085,.38,length(fwidth(tile))));
 float wear=smoothstep(.57,.72,mottled);
 vec3 base=max(vec3(.015),col)*(1.+(mottled-.5)*.81-.24*joint);
 float bronze=smoothstep(.043,.16,col.r-col.b)*metal;
 base=mix(base,vec3(.09,.19,.16),bronze*smoothstep(.54,.77,noise3(p*1.5)*.65+mottled*.35)*.8);
 vec2 d=vec2(dFdx(mottled),dFdy(mottled))-.11*vec2(dFdx(joint),dFdy(joint));
 N=normalize(N-vec3(d,0)*mix(.89,.46,metal));
 float nl=max(0.,dot(N,L)), sun=shade(coord,nl);
 float spec=pow(max(0.,dot(N,normalize(L+vec3(0,0,1)))),mix(14.,55.,metal));
 float rim=pow(1.-N.z,3.);
 vec3 R=reflect(vec3(0,0,-1),N);
 float sky=smoothstep(.07,.65,R.y);
 float strip=pow(max(0.,dot(R,normalize(vec3(1.,.3,-.67)))),12.);
 float back=pow(max(dot(N,normalize(vec3(.74,.32,-.61))),0.),2.);
 float low=max(0.,dot(N,vec3(-.2,-.68,.7)));
 vec3 skyCol=vec3(.4,.51,.68);
 vec3 env=vec3(.078,.099,.149)+max(N.y,0.)*skyCol*.31+skyCol*sky*.29+low*vec3(.092,.04,.028);
 vec3 key=vec3(1.,.812,.596);
 vec3 rgb=base*base*(env+key*nl*(.16+1.79*sun)+skyCol*back*1.25);
 rgb+=mix(vec3(.11),base,metal)*(spec*sun*key*.73+.021*sky+.13*strip*skyCol)*(.68+wear*.47);
 rgb+=skyCol*(rim*(.026+.11*sky)+back*.06);
 rgb+=base*wear*.018;
 rgb=rgb*gain*(1.-min(em*1.35,.96))+em*(col*col*1.77+col*.44);
 color=vec4(sqrt(clamp(rgb,0.,1.)),max(.01,em));
}`
function allocTex(type,size){
 const t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);
 for(const k of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,k,g.CLAMP_TO_EDGE);
 g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,type?g.LINEAR:g.LINEAR_MIPMAP_LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);
 if(type){
 g.texParameteri(g.TEXTURE_2D,g.TEXTURE_COMPARE_MODE,g.COMPARE_REF_TO_TEXTURE);
 g.texParameteri(g.TEXTURE_2D,g.TEXTURE_COMPARE_FUNC,g.LEQUAL);
 g.texStorage2D(g.TEXTURE_2D,1,g.DEPTH_COMPONENT24,size,size)}
 return t
}
function frame(){const f=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,f);return f}
if(g){
 shadow=prog(vs,"void main(){}");main=prog(vs,surface);
 film=prog(`out vec2 uv;void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0,1);}`,
 `in vec2 uv;uniform sampler2D photo;uniform vec4 grounding;out vec4 color;
 void main(){
 vec4 src=textureLod(photo,uv,0.);vec3 c=src.rgb;
 vec4 glow=textureLod(photo,uv,3.8)*.6+textureLod(photo,uv,5.1)*.4;
 vec3 lit=glow.rgb*min(.32,max(0.,glow.a-.011)*3.1)*(1.-.86*src.a);
 float a=max(smoothstep(0.,.01,src.a),max(lit.r,max(lit.g,lit.b)));
 vec2 d=(uv-vec2(.5,grounding.x))/max(vec2(.001),grounding.yz);
 float foot=grounding.w*exp(-dot(d,d)*1.6);
 if(a+foot<.002)discard;
 color=vec4(clamp((c-.006)*1.12+lit,0.,1.),a+foot*(1.-a));
 }`);
 depth=allocTex(true,2048);const sf=frame();shadowBuffer=sf;
 g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,depth,0);
 g.drawBuffers([g.NONE]);g.readBuffer(g.NONE);
 texture=allocTex(false);resolve=frame();screen=frame();screenColor=g.createRenderbuffer();filmDepth=g.createRenderbuffer();
 buf=g.createBuffer();idx=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,buf);g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,idx);
 for(let i=0;i<5;i++){g.enableVertexAttribArray(i);g.vertexAttribPointer(i,i>=3?1:3,g.FLOAT,false,44,(i===4?10:i*3)*4)}
}else $("#notice").textContent="Для просмотра в 3D включите WebGL 2";
function resize(){
 if(!g)return;
 const W=cv.width,H=cv.height;
 if(!W||!H)return;ready=true;
 g.bindTexture(g.TEXTURE_2D,texture);
 g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,W,H,0,g.RGBA,g.UNSIGNED_BYTE,null);
 g.bindFramebuffer(g.FRAMEBUFFER,resolve);
 g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,texture,0);
 g.bindFramebuffer(g.FRAMEBUFFER,screen);
 const samples=Math.min(4,g.getParameter(g.MAX_SAMPLES));
 for (const [b,t,k] of [[filmDepth,g.DEPTH_COMPONENT24,g.DEPTH_ATTACHMENT],[screenColor,g.RGBA8,g.COLOR_ATTACHMENT0]]){
   g.bindRenderbuffer(g.RENDERBUFFER,b);g.renderbufferStorageMultisample(g.RENDERBUFFER,samples,t,W,H);
   g.framebufferRenderbuffer(g.FRAMEBUFFER,k,g.RENDERBUFFER,b);
 }
}
function axes(a,b){
 const s=Math.sin(a),c=Math.cos(a),h=Math.sin(b),l=Math.cos(b);
 return [[c,0,-s],[-s*h,l,-c*h],[s*l,h,c*l]]
}
let keyLight,shadowDirty=true,brightness=1.43;
function render(){
 if(!g||!len||!ready)return;
 const W=cv.width,H=cv.height;
 if(!W||!H)return;
 const s=1.015*z*Math.min(W,H);
 function pass(p,vectors,xScale,yScale){
   g.useProgram(p);
   const vec=(name,x)=>g.uniform3fv(g.getUniformLocation(p,name),x);
   vec('u',vectors[0]);vec('v',vectors[1]);vec('w',vectors[2]);vec('c',center);
   g.uniform2f(g.getUniformLocation(p,'size'),xScale,yScale);
   g.uniform1f(g.getUniformLocation(p,'radius'),r);
   if(p===main){
     vec("lightU",keyLight[0]);vec("lightV",keyLight[1]);vec("lightZ",keyLight[2]);
     g.uniform1f(g.getUniformLocation(p,"gain"),brightness)
   }
   g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.drawElements(g.TRIANGLES,len,g.UNSIGNED_INT,0)
 }
 g.enable(g.DEPTH_TEST);
 if(shadowDirty){
   keyLight=axes(-.98,.83);
   g.bindFramebuffer(g.FRAMEBUFFER,shadowBuffer);
   g.viewport(0,0,2048,2048);
   pass(shadow,keyLight,.96,.96);shadowDirty=false;
 }
 g.bindFramebuffer(g.FRAMEBUFFER,screen);g.viewport(0,0,W,H);g.bindTexture(g.TEXTURE_2D,depth);
 pass(main,axes(ang,e),s/W,s/H);
 g.bindFramebuffer(g.DRAW_FRAMEBUFFER,resolve);
 g.blitFramebuffer(0,0,W,H,0,0,W,H,g.COLOR_BUFFER_BIT,g.NEAREST);
 g.bindFramebuffer(g.FRAMEBUFFER,null);g.bindTexture(g.TEXTURE_2D,texture);g.generateMipmap(g.TEXTURE_2D);
 g.disable(g.DEPTH_TEST);g.clear(g.COLOR_BUFFER_BIT);g.useProgram(film);
 const amount=.83*Math.max(0,Math.min(1,e*6));
 g.uniform4f(g.getUniformLocation(film,"grounding"),.5+foot*Math.cos(e)*s/H*.5,baseRadius*s/W*.62,baseRadius*Math.max(.04,Math.sin(e))*s/H*.46,amount);
 g.drawArrays(g.TRIANGLES,0,3)
}
function fit(){ang=-.38;e=chosen.height<chosen.width*.5?.68:.245;z=chosen.height>chosen.width*1.52?.942:1.034;render()}
function choose(t){
 if(!t)return;chosen=t;
 $("#title").textContent=t.name;$("#cat").textContent=t.category;$("#seq").textContent=String(all.indexOf(t)+1).padStart(3,"0")+" / "+all.length;
 $("#meta").textContent=t.archetype?"Комплекс панорамы · "+t.id.slice(4):"Ширина "+t.width+"　 Глубина "+t.depth+"　 Высота "+t.height;
 nav.querySelector(".on")?.classList.remove("on");let active=nav.querySelector('[data-id="'+t.id+'"]');active?.classList.add("on");active?.scrollIntoView({block:"nearest"});
 if(!g)return;
 const {vertices:v,indices}=t.archetype?landmark(t.id):kitMesh(t.id,true);shadowDirty=true;let lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
 for(let i=0;i<v.length;i+=stride)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],v[i+k]);hi[k]=Math.max(hi[k],v[i+k])}
 center=lo.map((x,k)=>(x+hi[k])/2);r=0;
 for(let i=0;i<v.length;i+=stride)r=Math.max(r,Math.hypot(v[i]-center[0],v[i+1]-center[1],v[i+2]-center[2]));
 foot=(lo[1]-center[1])/r;baseRadius=Math.max(.08,(hi[0]-lo[0]+hi[2]-lo[2])*.23/r);
 len=indices.length;g.bufferData(g.ARRAY_BUFFER,v,g.STATIC_DRAW);g.bufferData(g.ELEMENT_ARRAY_BUFFER,indices,g.STATIC_DRAW);fit()
}
function list(){
 const words=q.value.toLowerCase().trim().split(/\s+/);
 visible=all.filter(x=>(!cat.value||cat.value===x.category)&&words.every(w=>[x.name,x.id,x.category,...x.tags].join(" ").toLowerCase().includes(w)));
 $("#count").textContent=visible.length+" из "+all.length;nav.replaceChildren();
 for(const t of visible){
 let b=document.createElement("button"),i=document.createElement("i"),a=all.indexOf(t),city=!!t.archetype,j=city?a-firstLandmark:a,d=city?6:20;
 b.dataset.id=t.id;if(city)i.className='city';i.style.backgroundPosition=100*(j%d)/(d-1)+"% "+100*Math.floor(j/d)/(city?4:16)+"%";b.append(i,t.name);b.onclick=()=>choose(t);nav.append(b)}
 if(!visible.length)nav.innerHTML='<p class="none">Поиск не дал результатов. Смените категорию или запрос.</p>';else choose(visible.includes(chosen)?chosen:visible[0])
}
for(const v of new Set(all.map(x=>x.category)))cat.add(new Option(v,v));
q.oninput=cat.onchange=list;$("#fit").onclick=fit;$("#top").onclick=()=>{ang=0;e=Math.PI/2;z=Math.min(4.5,.84/baseRadius);render()};
function turn(d){choose(visible[(visible.indexOf(chosen)+d+visible.length)%visible.length])}
$("#prev").onclick=()=>turn(-1);$("#next").onclick=()=>turn(1);
document.onkeydown=ev=>{if(!ev.target.matches("input,select")&&["ArrowLeft","ArrowRight"].includes(ev.key))turn(ev.key==="ArrowLeft"?-1:1)}
cv.onpointerdown=v=>cv.setPointerCapture(v.pointerId);cv.onpointermove=v=>{if(cv.hasPointerCapture(v.pointerId)){ang-=v.movementX*.01;e=Math.max(-1.57,Math.min(1.57,e+v.movementY*.01));render()}}
cv.onwheel=v=>{v.preventDefault();z=Math.min(6,Math.max(.4,z*Math.exp(-v.deltaY*.001)));render()};cv.ondblclick=fit
$("#spin").onclick=()=>{spin=!spin;$("#spin").setAttribute("aria-pressed",spin);let t=performance.now();function run(n){if(!spin)return;ang+=(n-t)*.0004;t=n;render();requestAnimationFrame(run)}if(spin)requestAnimationFrame(run)}
new ResizeObserver(()=>{cv.width=Math.round(cv.clientWidth*Math.min(devicePixelRatio*1.35,2));cv.height=Math.round(cv.clientHeight*Math.min(devicePixelRatio*1.35,2));resize();render()}).observe(cv);list()