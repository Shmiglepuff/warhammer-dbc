import { lightAnchor } from "../workshop/tilt.mjs";

// Tiled local lighting for city streets. One texel contains the position and
// signed power of a light. A cell can address its lights in four lookups,
// independent of the number of streets or the order in which they were built.
const SIZE=64, SLOTS=4, STEP=SLOTS*4;
export const STREET_GLSL=`
uniform highp sampler2D uStreetLamps;
uniform vec3 uStreets;
vec4 streetLamp(vec3 pos,int slot) {
  vec2 grid=clamp(pos.xz*uStreets.xy+.5,0.,.99999);
  ivec2 cell=ivec2(grid*float(${SIZE}));
  vec4 lamp=texelFetch(uStreetLamps,ivec2(cell.x*${SLOTS}+slot,cell.y),0);
  vec3 d=lamp.xyz-pos;
  float reach=8.+min(10.,abs(lamp.w)*1.45);
  float fade=1.-smoothstep(.42,1.,dot(d,d)/(reach*reach));
  lamp.w*=fade*(1.+.066*sin(uStreets.z*4.+lamp.z+lamp.x*.17));
  return lamp;
}`;

export class StreetLights {
  sources=[];
  pixels=new Float32Array(SIZE*SIZE*STEP);
  scores=new Float32Array(SIZE*SIZE*SLOTS);

  begin(map,time) {
    this.n=0;
    this.time=time;
    this.changed=this.width!==map.width||this.depth!==map.depth;
    this.width=map.width;
    this.depth=map.depth;
  }

  add(n) {
    if(n.unlit)return;
    const id=n.kitId;
    if(!/^(?:lamp|brazier|portal)(?:-|$)/.test(id))return;
    const k=n.scale||1,fire=id.startsWith("brazier"),gate=id.startsWith("portal");
    const cold=gate||id==="brazier-4"||id==="lamp-7";
    const [x,y,z]=fire?lightAnchor(n,.88,.44):lightAnchor(n,gate?3.2:2.28);
    const power=(cold?-1:1)*(gate?3.7:fire?1.39:1.55)*Math.min(7,k*k);
    const a=this.sources,i=this.n;
    if(a[i]!==x||a[i+1]!==y||a[i+2]!==z||a[i+3]!==power){
      a[i]=x;a[i+1]=y;a[i+2]=z;a[i+3]=power;
      this.changed=true;
    }
    this.n+=4;
  }

  finish() {
    const a=this.sources;
    if(!this.changed&&this.n===a.length)return;
    a.length=this.n;
    this.dirty=true;
    this.pixels.fill(0);
    this.scores.fill(0);
    const dx=this.width/SIZE,dz=this.depth/SIZE;
    for(let i=0;i<a.length;i+=4){
      const x=a[i],z=a[i+2],power=Math.abs(a[i+3]);
      const reach=8+Math.min(10,power*1.45);
      const left=Math.max(0,Math.floor((x-reach)/dx+SIZE*.5));
      const right=Math.min(SIZE-1,Math.floor((x+reach)/dx+SIZE*.5));
      const top=Math.max(0,Math.floor((z-reach)/dz+SIZE*.5));
      const bottom=Math.min(SIZE-1,Math.floor((z+reach)/dz+SIZE*.5));
      for(let v=top;v<=bottom;v++)for(let u=left;u<=right;u++){
        const d2=(x-dx*(u+.5-SIZE*.5))**2+(z-dz*(v+.5-SIZE*.5))**2;
        const score=power/(1+d2),start=(v*SIZE+u)*SLOTS;
        let slot=start;
        for(let j=start+1;j<start+SLOTS;j++)if(this.scores[j]<this.scores[slot])slot=j;
        if(score<=this.scores[slot])continue;
        this.scores[slot]=score;
        for(let j=0;j<4;j++)this.pixels[slot*4+j]=a[i+j];
      }
    }
  }

  bind(gl,u) {
    gl.activeTexture(gl.TEXTURE8);
    if(!this.texture) {
      this.texture=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,this.texture);
      gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,SIZE*SLOTS,SIZE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    }else gl.bindTexture(gl.TEXTURE_2D,this.texture);
    if(this.dirty){
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,SIZE*SLOTS,SIZE,gl.RGBA,gl.FLOAT,this.pixels);
      this.dirty=false;
    }
    gl.uniform1i(u.uStreetLamps,8);
    gl.uniform3f(u.uStreets,1/this.width,1/this.depth,this.time);
  }

  dispose(gl) {
    if(this.texture)gl.deleteTexture(this.texture);
  }
}
