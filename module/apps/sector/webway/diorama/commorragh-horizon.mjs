// Two distant landmarks, shared across the city and its open-air workshops.
// Everything here is scenic. They never enter picking, map data or user exports.
import { DioramaMeshBuilder } from "../webway-diorama-meshes.mjs";

const shell={col:[.087,.122,.151],em:0,mt:1};
const gilt={col:[.31,.214,.119],em:.086,mt:1};
const coal={col:[.71,.265,.059],em:.46,mt:5};
const {PI,cos,sin}=Math;

function aureole() {
  const b=new DioramaMeshBuilder();
  // A broken double annulus held between two talons. Its aperture remains clear.
  for(const s of [-1,1]){
    for(const [R,r,mat] of [[22,1.18,shell],[20.56,.21,coal],[24.4,.31,gilt]]){
      const path=Array.from({length:25},(_,i)=>{
        const a=(i/24-.5)*2.65;
        return [s*R*cos(a),R*sin(a)+31,0];
      });
      b.addTube(path,r,5,mat);
    }
    b.addBladeFin({x:s*15,h:66,w:s*23,depth:3.7,mat:shell});
    for(let i=0;i<5;i++){
      const a=i*.56-1.12;
      b.addBox({x:s*cos(a)*23,y:31+sin(a)*23,sx:5,sy:i===2?2.45:.9,sz:2.6,rz:s*a,mat:gilt});
    }
    b.addCone({x:s*19,y:14,h:31,r:3.2,segs:5,mat:shell});
    b.addCone({x:s*15,y:-18,h:31,r:3.3,segs:5,rx:PI,mat:shell});
  }
  b.addCragBase(24,43,gilt);
  for(let i=0;i<12;i++){
    const a=PI*i/6,h=4+((i*5)%9);
    b.addCone({x:14*cos(a),y:h/2,z:14*sin(a),h,r:2.7,segs:4,mat:shell});
  }
  return b.finish();
}

function spindle() {
  const b=new DioramaMeshBuilder();
  b.addCylinder({rBot:9,rTop:5,y:12,h:55,segs:9,mat:shell});
  b.addCone({y:61,h:44,r:6,segs:8,mat:shell});
  b.addCone({y:-36,h:48,r:9,rx:PI,segs:8,mat:shell});
  for(let i=0;i<5;i++){
    const a=i*PI*.4,r=15,h=31+i*7;
    const x=r*cos(a),z=r*sin(a);
    b.addBladeFin({x,z,y:-6,h,w:7,ry:-a,depth:2.6,mat:shell});
    b.addBladeFin({x,z,y:-5,h:84-h*.5,w:-10,ry:a,rx:PI,depth:2,mat:shell});
    b.addTube([[x,h*.54,z],[x*.62,h*.38,z*.62],[x*.37,h*.36,z*.37]],.6,4,gilt);
    b.addCylinder({x,y:-3,z,rBot:2.7,rTop:1.9,h:18,segs:4,mat:shell});
  }
  for(const [y,r] of [[-13,12],[-4,19],[0,21],[14,12],[31,8]]){
    b.addCylinder({y,rBot:r*.7,rTop:r,h:3,segs:12,mat:shell});
    b.addCylinder({y:y+1.66,rBot:r,rTop:r+.2,h:.45,segs:12,open:true,mat:y===0?coal:gilt});
  }
  return b.finish();
}

// Keep the far skyline in world space. Unequal spacing leaves breathing room
// around the playable foreground, even when looking across it from a bridge.
export function horizonLandmarks(){
  const ring=[],tower=[];
  for(const [angle,distance,elevation,size,gate] of [
    [-2.84,320,-79,1.39,0],[-2.15,365,-69,1.27,1],[-1.42,306,-78,1.7,0],
    [-.86,358,-54,1.03,0],[-.35,323,-53,1.45,0],[.44,396,-61,1.48,1],
    [1.06,365,-76,1.27,0],[1.53,319,-87,1.56,0],[2.25,382,-63,1.55,1],[2.74,340,-87,1.04,0]
  ]){
    const x=sin(angle)*distance,z=-cos(angle)*distance;
    (gate?ring:tower).push(x,elevation,z,size,size,size,-angle+.12,0,size*90);
  }
  return [{mesh:aureole(),placements:new Float32Array(ring)},
    {mesh:spindle(),placements:new Float32Array(tower)}];
}
