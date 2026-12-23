// Conservative, non-blocking occlusion queries. The static architecture and
// terrain have written depth already. A parcel's rectangle is expanded by
// two pixels and placed in front of its nearest corner. Any visible sample
// keeps the whole parcel, including thin railings and inverted decorations.
import { kitMesh } from "../workshop/catalog.mjs";
import { DIORAMA_VERT_STRIDE } from "../webway-diorama-meshes.mjs";
import { mulMat4 } from "./diorama-camera.mjs";

const MAX_QUERIES=24;
const staticKits=/^(wall|gate|arch|kabal-tower|archon-palace|coven-spire|watch|shrine|hangar|plaza|road|stairs|bridge|pier)(-|$)/;
const dynamicKits=/^(skiff|banner|engine|cage-5|crane|brazier)(-|$)/;
const bounds=new WeakMap();

export const OCCLUSION_VS=`#version 300 es
uniform vec4 uBox;
uniform float uNearest;
void main(){
  vec2 p=vec2(gl_VertexID%2,gl_VertexID/2);
  gl_Position=vec4(mix(uBox.xy,uBox.zw,p),uNearest,1.);
}`;
export const OCCLUSION_FS=`#version 300 es
precision highp float;
void main(){}`;

export function staticArchitecture(group) {
  return staticKits.test(group.members[0]?.node.kitId)&&!group.members.some(e=>e.node.scenery);
}

function localBounds(mesh) {
  let b=bounds.get(mesh);
  if(b)return b;
  const v=mesh.vertices;
  b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
  for(let i=0;i<v.length;i+=DIORAMA_VERT_STRIDE)for(let k=0;k<3;k++){
    if(v[i+k]<b[k])b[k]=v[i+k];
    if(v[i+k]>b[k+3])b[k+3]=v[i+k];
  }
  bounds.set(mesh,b);
  return b;
}

export function clipRectangle(positions,m) {
  let x0=1,y0=1,x1=-1,y1=-1,z0=1;
  for(let i=0;i<8;i++){
    const x=positions[i&1?3:0],y=positions[i&2?4:1],z=positions[i&4?5:2];
    const w=m[3]*x+m[7]*y+m[11]*z+m[15];
    if(!(w>6))return null;
    const u=(m[0]*x+m[4]*y+m[8]*z+m[12])/w;
    const v=(m[1]*x+m[5]*y+m[9]*z+m[13])/w;
    const depth=(m[2]*x+m[6]*y+m[10]*z+m[14])/w;
    x0=Math.min(x0,u);x1=Math.max(x1,u);
    y0=Math.min(y0,v);y1=Math.max(y1,v);
    z0=Math.min(z0,depth);
  }
  if(!(x1>x0&&y1>y0&&z0>0))return null;
  return {x0,y0,x1,y1,z0};
}

export class WorkshopOcclusion {
  pending=[];
  hidden=new Set();
  constructor(gl){this.gl=gl;}

  // Never poll a query from its issuing frame. The first frame always
  // draws every in-frustum object. Motion and editing invalidate old answers.
  begin(cam,enabled,quality,focus) {
    const gl=this.gl;
    const key=enabled&&gl.createQuery?
      [cam.vw,cam.vh,...cam.viewProj,quality,focus].join("|"):"";
    if(!key||key!==this.key){
      const changed=this.hidden.size>0;
      this.reset();
      this.key=key;
      return changed;
    }
    this.stable++;
    let changed=false;
    for(let i=this.pending.length-1;i>=0;i--){
      const {query,members}=this.pending[i];
      if(!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))continue;
      if(!gl.getQueryParameter(query,gl.QUERY_RESULT)){
        for(const entry of members)this.hidden.add(entry);
        changed=true;
      }
      gl.deleteQuery(query);
      this.pending.splice(i,1);
    }
    return changed;
  }

  measure(r,cam,batch,selected,hovered){
    if(!this.key||this.stable<1||this.issued)return;
    this.issued=true;
    const gl=this.gl,parcels=new Map(),tmp=new Float32Array(16);
    for(const group of batch.groups.values()){
      if(group.structure||!group.count||dynamicKits.test(group.members[0].node.kitId))continue;
      const shape=localBounds(kitMesh(group.members[0].node.kitId));
      for(const entry of group.members) {
        const n=entry.node;
        if(entry.culled||entry.detail||n.scenery||n.id===hovered||selected.has(n.id))continue;
        const box=clipRectangle(shape,mulMat4(cam.viewProj,entry.modelMat,tmp));
        if(!box)continue;
        const key=[Math.floor(n.x/13),Math.floor(n.y/12),Math.floor(n.z/13)].join("|");
        const parcel=parcels.get(key)||{...box,members:[],cost:0};
        parcel.x0=Math.min(parcel.x0,box.x0);
        parcel.y0=Math.min(parcel.y0,box.y0);
        parcel.x1=Math.max(parcel.x1,box.x1);
        parcel.y1=Math.max(parcel.y1,box.y1);
        parcel.z0=Math.min(parcel.z0,box.z0);
        parcel.members.push(entry);
        parcel.cost+=group.gpu.count;
        parcels.set(key,parcel);
      }
    }
    const candidates=[...parcels.values()].filter(o=>o.cost>2700&&(o.x1-o.x0)*(o.y1-o.y0)<.62)
      .sort((a,b)=>b.cost-a.cost).slice(0,MAX_QUERIES);
    if(!candidates.length)return;
    const {prog,u}=r.progs.visibility;
    const target=gl.ANY_SAMPLES_PASSED_CONSERVATIVE;
    gl.useProgram(prog);
    gl.bindVertexArray(r.emptyVao);
    gl.depthMask(false);
    gl.colorMask(false,false,false,false);
    const dx=4/cam.vw,dy=4/cam.vh;
    for(const box of candidates){
      const query=gl.createQuery();
      if(!query)break;
      gl.uniform4f(u.uBox,box.x0-dx,box.y0-dy,box.x1+dx,box.y1+dy);
      gl.uniform1f(u.uNearest,box.z0-.000005);
      gl.beginQuery(target,query);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      gl.endQuery(target);
      this.pending.push({query,members:box.members});
    }
    gl.colorMask(true,true,true,true);
    gl.depthMask(true);
    gl.useProgram(r.progs.arch.prog);
  }

  reset(){
    for(const q of this.pending)this.gl.deleteQuery(q.query);
    this.pending.length=0;
    this.hidden.clear();
    this.issued=false;
    this.stable=0;
    this.key="";
  }
}
