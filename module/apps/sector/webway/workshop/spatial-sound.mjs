// Bounded positional mix. Calculate obstruction at control rate, never per sample.
import { SOUNDS } from "./district-data.mjs";
const types = new Set(SOUNDS.map(([id])=>id));
const walls = new WeakMap();
function obstacles(data){
  if(walls.has(data))return walls.get(data);
  const items=data.nodes.filter(n=>!n.scenery&&(n.damage||0)<65&&/^(wall|gate|barricade)(-|$)/.test(n.kitId));
  walls.set(data,items);return items;
}
export function obstructed(eye,z,blocks){
  for(const n of blocks){
    const c=Math.cos(n.rotationY),s=Math.sin(n.rotationY);
    const d0=s*(eye[0]-n.x)+c*(eye[2]-n.z),d1=s*(z.x-n.x)+c*(z.z-n.z);
    if(d0*d1>=0)continue;
    const t=d0/(d0-d1),y=eye[1]+(z.y-eye[1])*t;
    const length=c*(eye[0]-n.x+(z.x-eye[0])*t)-s*(eye[2]-n.z+(z.z-eye[2])*t);
    const gate=n.kitId.startsWith("gate"),height=gate?10:n.kitId.startsWith("wall")?4:1.3;
    if(gate&&!["gate-2","gate-6"].includes(n.kitId)&&Math.abs(length)<2*n.scale*n.scaleX)continue;
    if(y>=n.y&&y<=n.y+height*n.scale*n.scaleY&&Math.abs(length)<(height===1.3?2:4)*n.scale*n.scaleX)return true;
  }
  return false;
}
export function acousticField(data,cam) {
  const m=data?.workshopMap,eye=cam.eye;
  if(!m||!eye||cam.plan)return [];
  const sources=[];
  const add=(p,kind=p.kind,r=p.radius,vol=p.strength)=>{
    const dx=p.x-eye[0],dz=p.z-eye[2],d=Math.hypot(dx,dz,p.y-eye[1]);
    if(d>=r)return;
    const side=dx*cam.right[0]+dz*cam.right[2];
    const occluded=obstructed(eye,p,obstacles(data));
    const level=vol*(1-d/r)**1.6*(occluded?.28:1);
    sources.push({kind,id:p.id,level,pan:Math.max(-1,Math.min(1,side/(d+.7))),occluded});
  };
  for(const z of m.zones||[])if(types.has(z.kind))add(z);
  for(const n of data.nodes)if(n.flight!=null)add(n,"turbine",48,.75);
  if(["alarm","assault"].includes(m.phase))add({x:0,y:8,z:m.depth*.08,id:"@bell"},"alarm",105,.5);
  return sources.sort((a,b)=>b.level-a.level).slice(0,m.quality==="low"?2:5);
}

// Procedural outdoor sources. The same sound buffer can be shared by several emitters.
function loop(ctx,kind) {
  const b=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*6),ctx.sampleRate),a=b.getChannelData(0);
  let seed=8129,slow=0,prev=0;
  const sin=Math.sin,tau=Math.PI*2;
  for(let i=0;i<a.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const n=seed/2147483648-1,t=i/ctx.sampleRate,p=t*tau;
    slow+=.034*(n-slow);prev+=.34*(n-prev);
    const dt=t%1.5;
    let v;
    switch(kind){
      case "water":{
        const u=(t+.07*sin(p*.5))%.6;
        v=.08*prev+.12*slow+.21*Math.exp(-32*u)*sin(tau*(570*u+650*u*u+u*35*sin(p/3)));break;
      }
      case "forge":v=.78*slow+.24*Math.exp(-5*dt)*(sin(157*p)+.5*sin(263.3*p)+.34*sin(426.9*p)+.54*prev);break;
      case "pulse":v=.21*sin(53*p+.4*sin(p))*(.62+.38*sin(2*p))+.14*sin(82*p)+.12*slow;break;
      case "alarm":v=.145*(.7+.3*sin(p/2))*sin(313*p+102*sin(p/2))+.042*sin(623*p+204*sin(p/2));break;
      case "turbine":v=.48*slow+.176*prev+.106*sin(p*114+.8*sin(p))+.08*sin(p*121);break;
      default:v=(.77+.22*sin(p*.5))*(1.55*slow+.05*prev);
    }
    a[i]=v*Math.min(1,i/1024,(a.length-i)/1024);
  }
  return b;
}
export function outdoorMix(ctx,destination){
  const clips=new Map(),voices=new Map();
  const tune=(p,v,t=.11)=>p.setTargetAtTime(v,ctx.currentTime,t);
  function retire(voice){
    tune(voice.gain.gain,0,.03);
    voice.src.stop(ctx.currentTime+.18);
    voice.src.onended=()=>{for(const n of Object.values(voice))n?.disconnect?.();};
  }
  function source(kind){
    if(!clips.has(kind))clips.set(kind,loop(ctx,kind));
    const src=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner(),eq=ctx.createBiquadFilter();
    src.buffer=clips.get(kind);src.loop=true;eq.type="lowpass";gain.gain.value=0;
    src.connect(eq);eq.connect(pan);pan.connect(gain);gain.connect(destination);src.start();
    return {src,gain,eq,pan,kind};
  }
  return {
    update(data,cam){
      const rows=acousticField(data,cam);
      for(const [id,voice] of voices)if(!rows.some(row=>row.id===id&&voice.kind===row.kind)){
        retire(voice);voices.delete(id);
      }
      for(const {id,kind,pan,level,occluded} of rows){
        if(!voices.has(id))voices.set(id,source(kind));
        const v=voices.get(id);
        tune(v.pan.pan,pan);tune(v.gain.gain,level*.7);tune(v.eq.frequency,occluded?430:1450+level*3900);
      }
    },
    close(){for(const voice of voices.values())retire(voice);voices.clear();clips.clear();}
  };
}
