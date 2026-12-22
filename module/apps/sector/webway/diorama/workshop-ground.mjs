// The tangent plane under a brush uses the exact same triangle diagonal as
// the editing tools. No noise enters the 65 × 65 playable height field.
import { DIORAMA_VERT_STRIDE as STRIDE } from "../webway-diorama-meshes.mjs";

import { SIDE as S, COUNT } from "../workshop/terrain.mjs";
const N=S-1, BORDER=4*N, BANDS=5, PIT=3;
const kinds=["void","obsidian","iron","sand","bone"];

// The first COUNT vertices are shared by the visible triangles and their survey
// overlay. Extra indices span missing cells so the restoration brush never vanishes.
export function makeGroundBuffers() {
  const size=COUNT*(1+PIT)+BORDER*BANDS;
  const maxFaces=N*N*2+2*N*(N-1)*PIT+BORDER*(BANDS+4);
  return { vertices:new Float32Array(size*STRIDE), indices:new Uint32Array(6*maxFaces), bottom:new Int32Array(COUNT) };
}

function noise(i,seed) {
  let a=Math.imul(i+37,2654435761)^seed;
  a=Math.imul(a^(a>>>16),2246822507);
  return ((a^(a>>>13))>>>0)/4294967296;
}

export function sculptGround(map, buffers=makeGroundBuffers()) {
  const {vertices:v,indices:t,bottom}=buffers;
  const land=map.terrain||{};
  const H=land.heights, paint=land.paint;
  const {width:w,depth:d}=map;
  const expansive=map.expansive===true;
  const size=Math.min(w,d), sx=w/N, sz=d/N;
  const seed=land.seed|0;
  const base=Math.max(1,kinds.indexOf(map.base));
  let nv=0, nt=0, abyss=-size*.22;
  const level=i=>H?.[i]||0;
  const material=i=>paint?.[i]||base;
  const hole=i=>paint?.[i]===5;
  const vertex=(x,y,z,nx,ny,nz,m,ao)=>{
    let i=nv*STRIDE;
    const inv=1/Math.sqrt(nx*nx+ny*ny+nz*nz);
    v[i++]=x;v[i++]=y;v[i++]=z;v[i++]=nx*inv;v[i++]=ny*inv;v[i++]=nz*inv;
    v[i++]=+(m===2);v[i++]=+(m===3);v[i++]=+(m===4);
    v[i++]=ao;v[i]=10;
    return nv++;
  };
  const quad=(a,b,c,e)=>{
    t[nt++]=a;t[nt++]=b;t[nt++]=c;
    t[nt++]=c;t[nt++]=b;t[nt++]=e;
  };
  for(let z=0;z<=N;z++)for(let x=0;x<=N;x++){
    const i=z*S+x;
    const y=level(i);
    const l=x?level(i-1):y,r=x<N?level(i+1):y;
    const u=z?level(i-S):y,b=z<N?level(i+S):y;
    // The continuation shares the perimeter positions and uses an up normal.
    const join=expansive&&(x===0||x===N||z===0||z===N);
    const nx=join?0:(l-r)/(sx*(x===0||x===N?1:2)),nz=join?0:(u-b)/(sz*(z===0||z===N?1:2));
    const curvature=(l+r-2*y)/sx+(u+b-2*y)/sz;
    const ambient=join?1:1-Math.max(-.12,Math.min(.43,.11*curvature));
    vertex(sx*x-w*.5,y,sz*z-d*.5,nx,1,nz,material(i),ambient);
    abyss=Math.min(abyss,y-size*.17);
  }
  bottom.fill(-1);
  function pit(i) {
    if(bottom[i]>=0)return bottom[i];
    const j=i*STRIDE;
    const x=v[j],z=v[j+2],y=v[j+1];
    const u=expansive&&(i%S===0||i%S===N)?0:noise(i,seed)-.5;
    const k=expansive&&(i<S||i>=COUNT-S)?0:noise(i+2,seed)-.5;
    bottom[i]=nv;
    vertex(x+sx*u*.43,y-size*(.014+.012*k),z+sz*k*.43,.01,-1,.01,1,.65);
    vertex(x-sx*u*.28,y-size*(.073+.064*u),z-sz*k*.29,.01,-1,.01,1,.22);
    vertex(x,abyss,z,0,-1,0,1,-1.7);
    return bottom[i];
  }
  function wall(a,b) {
    const low=pit(a),high=pit(b);
    quad(a,b,low,high);
    for(let i=1;i<PIT;i++)quad(low+i-1,high+i-1,low+i,high+i);
  }
  let gaps=0;
  for(let z=0;z<N;z++)for(let x=0;x<N;x++){
    const i=z*S+x,j=i+S;
    if(hole(i)){
      gaps++;
      // A cut touching the editable border still has a far wall in the city.
      if(expansive){
        if(z===0)wall(i,i+1);
        if(z===N-1)wall(j+1,j);
        if(x===0)wall(j,i);
        if(x===N-1)wall(i+1,j+1);
      }
      continue;
    }
    quad(i,j,i+1,j+1);
    if(z>0&&hole(i-S))wall(i+1,i);
    if(z<N-1&&hole(j))wall(j,j+1);
    if(x>0&&hole(i-1))wall(i,j);
    if(x<N-1&&hole(i+1))wall(j+1,i+1);
  }
  const innerCount=nt;

  // A continuous silhouette with broken ledges, a split seam and a tapering
  // underside. The border fan is open where a chasm cuts all the way through.
  const at=i=>i<N?i:i<N*2?N+(i-N)*S:i<N*3?COUNT-1-(i-2*N):(4*N-i)*S;
  const outerCell=i=>i<N?at(i):i<2*N?at(i)-1:i<3*N?at(i+1)-S:at((i+1)%BORDER);
  const begin=nv;
  if(!expansive&&gaps<N*N) {
    for(let i=0;i<BORDER;i++){
      const index=at(i),j=index*STRIDE;
      const x=v[j],y=v[j+1],z=v[j+2];
      const outX=Math.sign(x)*Math.max(0,1-(w*.5-Math.abs(x))/(sx*5));
      const outZ=Math.sign(z)*Math.max(0,1-(d*.5-Math.abs(z))/(sz*5));
      const big=noise(Math.floor(i/6),seed),small=noise(i,seed),cut=noise(i*7+1,seed);
      const reach=size*(.023+.036*big+.023*small);
      const lip=(small-.5)*size*.02;
      const foot=(big*.65+cut*.35)*size;
      const band=(length,dy,lift,shade,m=1)=>vertex(x+outX*length,y+dy,z+outZ*length,outX,lift,outZ,m,shade);
      band(reach*.56,lip*.6,.98,.97,material(index));
      band(reach,lip-.005*size,.44,.89);
      band(reach*(.85+.22*cut),-size*(.032+small*.045),.1,.68);
      band(reach*(.50+.34*small),-size*.072-foot*.113,-.25,.36);
      band(-size*(.022+.101*cut),-size*.18-foot*.18,-1,-.72);
    }
    for(let i=0;i<BORDER;i++){
      const k=(i+1)%BORDER, a=at(i), b=at(k);
      const gap=hole(outerCell(i));
      if(gap!==hole(outerCell((i+BORDER-1)%BORDER))){
        // Connect both exposed end caps of a breach in the outer rim.
        const lower=pit(a),rim=begin+i*BANDS;
        t[nt++]=a;t[nt++]=rim;t[nt++]=lower;
        quad(lower,rim,lower+1,rim+1);
        quad(lower+1,rim+1,lower+2,rim+2);
        t[nt++]=lower+2;t[nt++]=rim+2;t[nt++]=rim+3;
        t[nt++]=lower+2;t[nt++]=rim+3;t[nt++]=rim+4;
      }
      if(gap)continue;
      let first=begin+i*BANDS, second=begin+k*BANDS;
      quad(a,b,first,second);
      for(let j=1;j<BANDS;j++)quad(first+j-1,second+j-1,first+j,second+j);
    }
  }
  const solidCount=nt;
  for(let z=0;z<N;z++)for(let x=0;x<N;x++){
    const i=z*S+x;
    quad(i,i+S,i+1,i+S+1);
  }
  return {
    vertices:v.subarray(0,nv*STRIDE),indices:t.subarray(0,nt),
    innerCount,solidCount,surveyCount:nt-solidCount,gaps
  };
}

export class GroundMesh {
  constructor() {
    this.buffers=makeGroundBuffers();
  }
  update(r,map,version) {
    const key=[map.width,map.depth,map.base,map.expansive===true,map.terrain?.seed,version].join("/");
    if(this.last===map.terrain && this.key===key)return;
    const s=sculptGround(map,this.buffers);
    const gl=r.gl;
    if(!this.gpu) {
      this.gpu=r._uploadArchMesh(this.buffers,false);
    } else {
      gl.bindVertexArray(this.gpu.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.gpu.vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,s.vertices);
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,0,s.indices);
    }
    this.last=map.terrain;this.key=key;
    this.inner=s.innerCount;this.count=s.solidCount;this.survey=s.surveyCount;
  }
  dispose(gl) {
    if(!this.gpu)return;
    gl.deleteBuffer(this.gpu.vbo);
    gl.deleteBuffer(this.gpu.ibo);
    gl.deleteVertexArray(this.gpu.vao);
    this.gpu=null;
  }
}
