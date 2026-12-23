import { DioramaMeshBuilder } from "../webway-diorama-meshes.mjs";
import { ground,onLand } from "../workshop/terrain.mjs";
import { CATALOG } from "../workshop/catalog.mjs";
const pieces=new Map(CATALOG.map(p=>[p.id,p]));
const stone={col:[.151,.155,.17],mt:3,em:0},edge={col:[.239,.226,.199],mt:1,em:0};
const supported=/^(?:road|crossing|plaza|wall|fence|gate|portal|kabal-tower|archon-palace|watch|tenement|wych-hall|shrine|cathedral|clinic|coven-spire|bazaar|factory|arena|tribune|pillar|colossus|obelisk|tank|pump|engine)(?:-|$)/;

// Build retaining walls only where the bottom of a rigid piece is exposed.
// Never fill an intentional chasm, suspend a pier from a floating piece or use
// invisible GM nodes. The instance list is already filtered for this viewer.
export function footings(map,nodes){
  const b=new DioramaMeshBuilder();
  for(const n of nodes){
    const p=pieces.get(n.kitId);
    if(!p||n.inverted||n.tiltX||n.tiltZ||!supported.test(n.kitId)||!onLand(map,n.x,n.z))continue;
    const floor=ground(map,n.x,n.z);
    if(n.y-floor>.45||n.y-floor<-.7)continue;
    const scale=n.scale||1,road=/^(road|plaza|crossing)/.test(p.id);
    const rect=road||/^(wall|gate|portal|fence)/.test(p.id);
    const width=p.width*scale*(n.scaleX||1),depth=p.depth*scale*(n.scaleZ||1);
    const a=n.rotationY||0,c=Math.cos(a),s=Math.sin(a);
    const span=rect?.499:.393;
    const loc=(u,v)=>[n.x+width*u*c+depth*v*s,n.z-width*u*s+depth*v*c];
    let bottom=n.y;
    for(const i of [-span,0,span])for(const j of [-span,0,span]){
      const [x,z]=loc(i,j);
      if(onLand(map,x,z))bottom=Math.min(bottom,ground(map,x,z));
    }
    const drop=n.y-bottom;
    if(drop<.064)continue;
    const h=drop+.19;
    const slab=(y,dy,f,mat)=>b.addBox({x:n.x,y,z:n.z,sx:width*f,sy:dy,sz:depth*f,ry:a,mat});
    slab(n.y-h*.5,h+.015,span*1.94,stone);
    slab(n.y-.054,.112,span*1.996,edge);
    if(drop>1.3)for(const u of [-.86,.86])for(const v of [-.86,.86]){
      const [x,z]=loc(span*u,span*v);
      b.addBox({x,y:n.y-h*.5,z,sx:Math.min(.46,width*.13),sy:h,sz:Math.min(.46,depth*.13),ry:a,mat:edge});
    }
  }
  return b.finish();
}
export class WorkshopFoundations {
  constructor(){
    this.identity=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  }
  draw(r,cam,w,map){
    if(cam.plan||!map.terrain||map.base==="void")return;
    const {gl}=r,nodes=r.data.nodes;
    if(this.last!==map.terrain||this.version!==w.landVersion||nodes!==this.nodes){
      this.dispose(gl);
      this.last=map.terrain;this.nodes=nodes;this.version=w.landVersion;
      const mesh=footings(map,nodes);
      if(mesh.indices.length)this.gpu=r._uploadArchMesh(mesh,false);
    }
    if(!this.gpu)return;
    const u=r.progs.arch.u;
    gl.uniformMatrix4fv(u.uModel,false,this.identity);
    gl.bindVertexArray(this.gpu.vao);
    gl.drawElements(gl.TRIANGLES,this.gpu.count,gl.UNSIGNED_INT,0);
  }
  dispose(gl){
    const gpu=this.gpu;if(!gpu)return;
    gl.deleteBuffer(gpu.vbo);gl.deleteBuffer(gpu.ibo);gl.deleteVertexArray(gpu.vao);
    this.gpu=null;this.last=null;this.nodes=null;
  }
}
