// Mesh-building primitives, Y-up in the DBC renderer. Every part is built as
// closed rings of stations. Separate hard normals at material and crease edges.
export const PI = Math.PI, TAU = 2 * PI;
const {sin, cos} = Math;
export const add = (a,b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
const sub = (a,b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const mul = (a,b) => [a[0]*b, a[1]*b, a[2]*b];
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = a => mul(a, 1 / Math.hypot(...a));
const up = [0,1,0];
export const radial = (t,r,h=0) => [cos(t)*r,h,sin(t)*r];
export const portal = (t,r,depth=0) => [cos(t)*r,sin(t)*r,depth];
export const each = (count,fn) => { for(let k=0;k<count;k++)fn(k*TAU/count,k); };

export function randomSequence(seed) {
  let n = 731;
  for(const c of seed)n=(Math.imul(n,33)+c.charCodeAt(0))>>>0;
  return () => (n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296;
}

export const IRON=0, BRASS=1, ARMOUR=2, EDGE=3, LIGHT=4, CORE=5, GRILLE=6, PATTERN=7;

export function kit(lod, seed) {
  const rand = randomSequence(seed), positions=[], normals=[], tangents=[], uv=[], indices=[];
  function panel(vertices, swatch) {
    const n = cross(sub(vertices[1],vertices[0]),sub(vertices[2],vertices[0]));
    if(Math.hypot(...n)<1e-10)throw new Error('Empty face in '+seed);
    const normal=unit(n), n0=positions.length/3, count=vertices.length;
    const rect=[[0,0],[1,0],[1,1],[0,1]];
    for(let i=0;i<count;i++){
      positions.push(...vertices[i]); normals.push(...normal);
      const [x,y]=count===4?rect[i]:[(cos(i*TAU/count)+1)*.5,(sin(i*TAU/count)+1)*.5];
      // The beveled borders of the colour tiles are intentional. Keep a margin
      // between tiles for low mip levels and for oblique views.
      const fill=.81;
      uv.push(((swatch%4)+.5+fill*(x-.5))*.25,((swatch>>2)+.5+fill*(y-.5))*.5);
    }
    if(!lod) {
      // The rectangular and regular polygon UVs both wind counterclockwise.
      // glTF clients outside DBC can consume a precomputed tangent basis.
      const dv1=uv[n0*2+3]-uv[n0*2+1],dv2=uv[n0*2+5]-uv[n0*2+1];
      const tangent=unit(sub(mul(sub(vertices[1],vertices[0]),dv2),
                             mul(sub(vertices[2],vertices[0]),dv1)));
      for(let j=0;j<count;j++)tangents.push(...tangent,1);
    }
    for(let j=2;j<count;j++)indices.push(n0,n0+j-1,n0+j);
  }
  function loft(loops, swatches, closed=false) {
    const n=loops[0].length;
    const pick=(i,j)=> typeof swatches==='function'?swatches(i,j):Array.isArray(swatches)?swatches[j%swatches.length]:swatches;
    for(let i=0;i<loops.length-Number(!closed);i++){
      const a=loops[i], b=loops[(i+1)%loops.length];
      for(let j=0;j<n;j++){
        const k=(j+1)%n;
        panel([a[j],a[k],b[k],b[j]],pick(i,j));
      }
    }
    if(!closed){
      panel([...loops[0]].reverse(),pick(0,0));
      panel(loops.at(-1),pick(loops.length-2,0));
    }
  }
  // Polygon sweep about the centre line of a strut or a more complex curved blade.
  function sweep(path, tint, hint=up, section=4) {
    let vHint=hint;
    const loops=path.map(([p,r,h=r],i)=>{
      const along=unit(sub(path[Math.min(path.length-1,i+1)][0],path[Math.max(0,i-1)][0]));
      if(Math.abs(dot(vHint,along))>.993)vHint=[0,0,1];
      const u=unit(cross(vHint,along)),v=unit(cross(along,u));
      vHint=v;
      return Array.from({length:section},(_,j)=>{
        const a=(j+.5)*TAU/section, f=section===4?Math.SQRT2:1;
        return add(p,add(mul(u,f*cos(a)*r),mul(v,f*sin(a)*h)));
      });
    });
    loft(loops,tint);
  }
  function beam(a,b,w,m=IRON,h=w){
    sweep([[a,w/2,h/2],[b,w/2,h/2]],m);
  }
  function box(pos, len, height, width, m=IRON, angle=0) {
    const v=radial(angle,len/2);
    beam(sub(pos,v),add(pos,v),width,m,height);
  }
  function mast(pos, r, h, m, sides=6) {
    const n=lod?4:sides;
    const p=(s,a)=>[add(pos,[0,h*s,0]),r*a];
    sweep(lod?[p(0,1),p(1,.08)]:[p(0,.88),p(.17,1),p(.44,.55),p(1,.047)],
      lod?m:(i,j)=>i===1?BRASS:j%3===0?EDGE:m,[0,0,1],n);
  }
  function disk(pos,r,h,m=IRON,n=16) {
    sweep([[sub(pos,[0,h*.5,0]),r],[add(pos,[0,h*.5,0]),r]],m,[0,0,1],lod?Math.max(5,n>>1):n);
  }
  // Basis vectors are fixed by angle so rings close without accumulating twist.
  function arc(radius,y,w,h,m,n=48,start=0,length=TAU,plane='xz',tilt=0,offset=[0,0,0]){
    const closed=Math.abs(length-TAU)<1e-6;
    const count=lod?Math.max(closed?12:2,n>>1):n;
    const loops=Array.from({length:count+Number(!closed)},(_,k)=>{
      const t=start+length*k/count;
      return [[1,-1],[1,1],[-1,1],[-1,-1]].map(([u,v])=>{
        const R=radius+w*.5*u,H=y+h*.5*v;
        // The contour normal follows the tangent. In XY the orientation reverses.
        const [x,q,z]=plane==='xy'?portal(t,R,y-h*.5*v):radial(t,R,H);
        return add(offset,[x*cos(tilt)-q*sin(tilt),x*sin(tilt)+q*cos(tilt),z]);
      });
    });
    loft(loops,m,closed);
  }
  return {lod,rand,positions,normals,tangents,uv,indices,panel,loft,sweep,beam,box,mast,disk,arc};
}
