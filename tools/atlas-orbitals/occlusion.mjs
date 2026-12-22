// Bake short-range ambient occlusion against the original hull AND the added
// surfaces. Rasterise solid faces into a small shell, then integrate occlusion
// along an outward hemisphere. No renderer-specific lighting is baked in.
import { parseGlb } from '../../module/apps/sector/webgl/glb-parser.mjs';

export function bakeOcclusion(original,g){
  const grid=96,extent=1.28,half=grid/2,factor=half/extent;
  const voxels=new Uint8Array(grid*grid*grid);
  const index=(x,y,z)=>Math.floor(x)+grid*(Math.floor(y)+grid*Math.floor(z));
  let radius=0;
  function raster(xyz,indices,matrix){
    const P=new Float32Array(xyz.length);
    for(let i=0;i<xyz.length;i+=3){
      const x=xyz[i],y=xyz[i+1],z=xyz[i+2];
      let squared=0;
      for(let j=0;j<3;j++){
        const w=matrix?matrix[j]*x+matrix[j+4]*y+matrix[j+8]*z+matrix[j+12]:xyz[i+j];
        squared+=w*w;
        P[i+j]=half+w*factor;
      }
      radius=Math.max(radius,Math.sqrt(squared));
    }
    for(let f=0;f<indices.length;f+=3){
      const i=indices[f]*3,j=indices[f+1]*3,k=indices[f+2]*3;
      const x=P[i],y=P[i+1],z=P[i+2];
      const u=P[j]-x,v=P[j+1]-y,w=P[j+2]-z;
      const r=P[k]-x,s=P[k+1]-y,t=P[k+2]-z;
      const steps=Math.max(1,Math.ceil(Math.max(Math.abs(u),Math.abs(v),Math.abs(w),
        Math.abs(r),Math.abs(s),Math.abs(t))*1.41));
      for(let a=0;a<=steps;a++)for(let b=0;b<=steps-a;b++){
        voxels[index(x+(a*u+b*r)/steps,y+(a*v+b*s)/steps,z+(a*w+b*t)/steps)]=1;
      }
    }
    return P;
  }
  if(original)for(const p of parseGlb(original).primitives)raster(p.positions,p.indices,p.worldMat);
  const points=raster(g.positions,g.indices);
  const directions=Array.from({length:36},(_,k)=>{
    const y=(k+.5)/18-1,r=Math.sqrt(1-y*y),a=2.39996323*k;
    return [r*Math.cos(a),y,r*Math.sin(a)];
  });
  const colors=Buffer.alloc(points.length/3*4);
  for(let i=0;i<points.length;i+=3){
    const x=points[i],y=points[i+1],z=points[i+2],N=g.normals;
    let total=0,occ=0;
    for(const [u,v,w] of directions){
      const dot=u*N[i]+v*N[i+1]+w*N[i+2];
      if(dot<.14)continue;
      total+=dot;
      for(let h=1.66;h<=8;h+=1.02){
        const a=x+h*u,b=y+h*v,c=z+h*w;
        if(a<0||b<0||c<0||a>=grid||b>=grid||c>=grid)break;
        if(voxels[index(a,b,c)]){
          occ+=dot*(1-.09*h);
          break;
        }
      }
    }
    const value=Math.round(255*(1-.72*occ/total)),at=i/3*4;
    colors[at]=colors[at+1]=colors[at+2]=value; colors[at+3]=255;
  }
  return {colors,radius};
}
