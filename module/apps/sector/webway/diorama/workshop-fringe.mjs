// The district continues into the city below the editable edge.  All parts use
// one indexed draw. Each outcrop has its own wall anchors, never scene objects.
import { DIORAMA_VERT_STRIDE as STRIDE } from "../webway-diorama-meshes.mjs";
import { Form, PI, TAU, sin, cos, sides, radial, polar } from "../workshop/kits/form.mjs";

const metal = (r,g,b,mt=1,em=0) => ({col:[r,g,b],mt,em});
const rock = metal(.114,.129,.143,3), stone = metal(.175,.176,.173,3),
  shale = metal(.079,.081,.093,3), basalt = metal(.055,.058,.068,3),
  soot = metal(.069,.073,.082,3), blue = metal(.118,.143,.162),
  iron = metal(.181,.191,.204), edge = metal(.24,.244,.24),
  brass = metal(.38,.244,.135), rust = metal(.248,.156,.095),
  ember = metal(.948,.338,.081,5,.96), cell = metal(.884,.353,.108,5,.76),
  cold = metal(.16,.403,.437,5,.49);

function stream(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(1664525,s)+1013904223)>>>0) / 4294967296;
}

// Blades rise and fall from a few load-bearing ribs, not a row of identical cones.
function needle(b,x,y,z,r,h,rnd,hero=false) {
  const low = h < 0, m = rnd()<.5 ? blue : iron;
  const n = hero ? 8 : 5;
  const p = (a,v,s) => polar(a,r*s,y+h*v,x,z);
  const ring = (t,s,material) => [t*h,r*s,material];
  b.turn(x,y,z,[
    ring(0,1.08),ring(.126,.818,rock),ring(.144,.876,rust),
    ring(.43,.58,m),ring(.49,.69,soot),ring(.526,.66,hero ? brass : blue),
    ring(.619,.41,iron),ring(.78,.263,m),ring(1,0,soot)
  ],m,n,1,0,false);
  const step = TAU/n;
  radial(n,(a,i)=>{
    const glow = rnd()>.94 ? cold : cell;
    if(rnd()>.25){
      const cross = (s,t) => p(a+step*(.5+s),t,(.892-(t-.144)*1.028)*cos(PI/n)+.008);
      b.face(glow,cross(-.089,.226),cross(.089,.226),cross(.062,.375),cross(0,.415));
    }
    if(!hero) return;
    b.pipe([p(a,0,1.34),p(a,.132,1.015),p(a,.426,.647),p(a,.513,.729),
      p(a,.686,.385),p(a,.931,.099)],.053*r,i%3 ? soot : edge,4,.015*r);
    if(i%2===0){
      const f = (s,t) => p(a,t,s);
      b.pipe([f(.779,.051),f(1.11,.212),f(1.22,.397),f(.945,.585),f(.777,.658)],
        .088*r,low ? blue : iron,4,.012*r);
      b.line(f(.611,.39),f(1.201,.389),r*.053,rust,r*.025);
      b.jewel(...f(.684,.491),r*.078,r*.35,glow);
    }
  });
}

// Hanging docks have a narrow copper sill and a cracked inverted basalt hull.
function harbour(b,x,y,z,r,rnd,near) {
  const n = 8, pts=[];
  radial(n,a=>{
    const f=.84+rnd()*.23;
    const ring=(radius,dy)=>polar(a,r*f*radius,y+dy*r,x,z);
    pts.push([ring(1,0),ring(1.014,-.092),ring(.927,-.128),ring(.87,-.511-rnd()*.29),
      ring(.465+rnd()*.248,-1.62-rnd()*.7),ring(.21,-2.61-rnd()*.9)]);
  });
  const base=[x,y-3.77*r,z];
  for(let i=0;i<n;i++){
    const a=pts[i],c=pts[(i+1)%n];
    b.face(rock,[x,y,z],a[0],c[0]);
    const mats=[iron,near?rust:soot,soot,i%2 ? rock : blue,soot];
    for(let k=0;k<5;k++) b.face(mats[k],a[k],a[k+1],c[k+1],c[k]);
    b.face(soot,a[5],base,c[5]);
    if(i%2===0) {
      b.pipe([a[0],a[3],a[4],a[5]],r*.063,blue,4,.021*r);
      needle(b,a[3][0],a[3][1],a[3][2],r*.14,-r*(1.9+rnd()*3.32),rnd);
    }
  }
  if(near){
    b.drum(x,y,z,r*.739,r*.094,stone,8,r*.71);
    const beacon = (Math.abs(x*1.231)%2)>1;
    needle(b,x,y+r*.091,z,r*(beacon?.381:.569),r*(beacon ? 1.64+rnd()*.41 : 1.24+rnd()*.49),rnd,true);
    if(beacon) {
      // A broken halo, turned to the quay rather than parallel to the street.
      b.curve(u=>[x+sin(u*PI*1.81)*r*.609,y+r*(1.06+cos(u*PI*1.81)*.673),z-.296*r],.115,brass,24);
      radial(6,a=>b.jewel(...polar(a,.674*r,y+.151*r,x,z),.097,.421,ember));
    }else{
      b.drum(x,y+.479*r,z,.523*r,.053*r,brass,12,.549*r);
      b.drum(x,y+.535*r,z,.546*r,.044*r,soot,12,.46*r);
    }
    for(const s of sides) {
      needle(b,x+s*r*.631,y,z-.11*r,r*.165,r*(.83+rnd()*.588),rnd);
      b.drum(x+s*r*.692,y,z-.334*r,.231,.313,cell,5);
    }
  }else{
    needle(b,x,y,z,r*.438,r*(1.74+rnd()*1.421),rnd);
    radial(4,(a)=>{
      const p=polar(a,.621*r,y,x,z);
      needle(b,...p,.232*r,r*(.77+rnd()*1.03),rnd);
    },rnd());
  }
}

// A Gothic double arch under a narrow, sloping span.  No horizontal surfaces
// cross into the working rectangle. The bottom of each pier is a broken talon.
function span(b,x,y,z,len,taper,trim,rnd) {
  const p=(s,t,h=0)=>[x+s*taper,y-t*1.72+h,z+t*len];
  const deck=(s,t)=>p(s,t,.07);
  b.face(stone,deck(-1,0),deck(-1,1),deck(1,1),deck(1,0));
  for (const s of sides) {
    b.face(rock,p(s,0),p(s,1),p(s,1,-.619),p(s,0,-.619));
    b.line(deck(s,0),deck(s,1),.093,trim);
    b.line(p(s,0,.473),p(s,1,.473),.049,iron);
    b.line(p(s,0,-.601),p(s,1,-.601),.161,iron);
    const high = p(s,.5,-.59);
    for(const end of [0,1]){
      const pillar=(t,d)=>p(s,end+(1-2*end)*t,d);
      b.pipe([pillar(0,-5.36),pillar(.08,-2.94),pillar(.209,-1.54),high],.441,blue,4,.193);
      b.pipe([pillar(0,-6.1),pillar(.138,-2.597),pillar(.261,-1.49),high],.136,trim,4,.051);
      for(const [t,h] of [[.096,-2.81],[.183,-1.88],[.27,-1.46]]){
        b.line(pillar(t,h),pillar(t,-.6),.089,iron,.151);
      }
    }
    for (let i=0;i<=6;i++){
      const t=i/6;
      b.line(p(s,t,-.779),p(s,t,i%3===0?1.31:.584),.118,soot,.026);
      if (i%3===0) b.jewel(...p(s,t,.732),.148,.438,rnd()>.2 ? cell : ember);
    }
  }
  for(const t of [.038,.96]){
    const a=p(0,t,-.649);
    needle(b,...a,.95*taper,-8.12,rnd);
    b.drum(...p(0,t,-1.472),1.41*taper,1.219,iron,8,1.16*taper);
  }
}

// Alternating elliptical links at the mooring, thinner sagging power lines in
// the distance. The link planes turn with the tangent of the catenary.
function mooring(b,x,y,z,side,reach,links) {
  const start = [x+side*7.6,y+5.33,2.52], end=[x+side*2.15,y-1.11,z];
  const line = (t,offset=0)=>[
    start[0]+(end[0]-start[0])*t+side*offset,
    start[1]+(end[1]-start[1])*t-4*t*(1-t)*reach,
    start[2]+(end[2]-start[2])*t
  ];
  b.curve(t=>line(t,.338),.055,iron,16);
  if(!links) {
    b.curve(t=>line(t),.133,blue,16);
    return;
  }
  const count=21;
  for(let j=0;j<count;j++){
    const t=(j+.5)/count;
    const pts=[];
    radial(8,a=>{
      const p=line(t+.639*cos(a)/count);
      p[1]+=(j%2 ? .287 : 0)*sin(a);
      p[0]+=(j%2 ? 0 : .287)*sin(a);
      pts.push(p);
    });
    pts.push(pts[0]);
    b.pipe(pts,.075,j%4 ? iron : rust,4);
  }
}

function outcrop(b,x,rnd,link,scale) {
  const z = 15 + rnd()*12, r=4.1+rnd()*1.328;
  const deck = -11.86-rnd()*3;
  const trim=rnd()<.48?brass:edge;
  const t = 2.98*scale, len=z-t-r*.64;
  harbour(b,x,deck,z,r,rnd,true);
  span(b,x,deck+1.714,t,len,.81+rnd()*.611,trim,rnd);
  for (const s of sides) {
    mooring(b,x,deck,z,s,3.8+rnd()*2.13,link&&s===1);
    const xx=x+s*7.6;
    b.drum(xx,deck+4.82,t+.427,1.031,1.377,soot,7,.687);
    needle(b,xx,deck+5.17,t+.427,.897,-(10+rnd()*13),rnd);
    b.line([xx,deck+5,t],[x+2.57*s,deck-3,t+4.128],.307,blue,.057);
  }
  // An occasional low, remote dependency across a vast gulf.
  const shift = (rnd()>.5?1:-1)*(6.41+rnd()*7.65);
  const deep = [x+shift,deck-17.5-rnd()*12,z+12+rnd()*9];
  harbour(b,...deep,r*1.26,rnd,false);
  b.curve(t=>[x+t*shift,deck-.92+(deep[1]-deck)*t-12.31*t*(1-t),z+(deep[2]-z)*t],.116,iron,12);
}

// Plate remnants extend past the cut edge and taper into inverted districts.
// Keep the highest point strictly below the work level.
function fall(b,x,rnd,scale) {
  const z = Math.max(2.162,3.8*scale);
  const reach=4.2+rnd()*3.43, top=-2.162-rnd()*5.13;
  const count=4+Math.floor(rnd()*4);
  const r=reach/count;
  for(let i=0;i<count;i++){
    const u=(i+.5)/count;
    const px=x+(u-.5)*reach*2;
    const y=top-rnd()*1.64;
    const d=z+rnd()*1.69;
    b.turn(px,y,d,[[0,r*1.341],[-.441,r*1.31,iron],[-1.28,r*1.261],[-5.7,r*1.042],
      [-9-rnd()*9,r*.871],[-22-rnd()*15,0,soot]],i%2?rock:soot,6,.86);
    if(i===1||i===count-1){
      needle(b,px,y-.12,d+.341,r*.798,-(14.4+rnd()*16),rnd);
      b.box(px,y-.08,d,r*.945,.192,r*.922,blue);
    }
    const a=polar(.06,r*1.138,y-.51,px,d);
    b.line(a,[a[0],y-4.92,a[2]-.178],.093,blue);
    if (i%2) b.line([px,y-1.13,d+r*1.088],[px,y-2.502,d+r*1.064],.062,cell,.046);
  }
  // Support truss emerges from the cliff behind the arcade.
  const g=(dx,dy,dz)=>[x+dx*reach,top+dy,z+dz];
  for(const s of sides){
    b.pipe([g(s,-12,0),g(s*.83,-7,1.77),g(s*.55,-4.57,2.54),g(0,-2.047,2.71)],.414,iron,4,.189);
    b.line(g(0,-2,2.57),g(s,-2,0),.158,brass);
  }
  needle(b,x,top-2,z+2.67,1.221,-(19+rnd()*16.21),rnd,true);
}

// Layered outcrops interrupt the silhouette of the raised cliff. A vein runs
// away from the boundary while its flanks fall away in uneven steps.
function ridge(b,x,rnd,width,sign) {
  const size=7.8+width*.108+rnd()*3;
  const z=8.5+rnd()*4.1;
  const y=-2.878-rnd()*1.3;
  const n=7+Math.floor(rnd()*3);
  const step=size*2/n;
  let previous;
  for(let i=0;i<n;i++){
    const u=(i+.5)/n*2-1;
    const k=1-Math.abs(u)*.795;
    const dz=z*k*(.91+.25*rnd());
    const xx=x+u*size;
    const height=y-1.6*Math.abs(u)+.842*rnd();
    const r=step*(.64+rnd()*.41);
    const depth=dz*.59;
    const center=3.225+depth;
    const tip=[xx+sign*r*.48,height-10-9*rnd(),center];
    const tooth=[];
    radial(6,a=>{
      const jag=.85+.25*rnd();
      const p=(s,h,drift)=>[xx+sin(a)*r*s*jag+sign*drift,height+h,center+cos(a)*depth*s*jag];
      tooth.push([p(.71,.71*rnd(),0),p(.93,-.33,0),p(1,-1.23,.081),
        p(.97,-3.228-rnd()*1.452,.257),p(.686,-7.489-rnd()*1.54,.21)]);
    });
    const head=[xx,height+.329,center];
    for(let j=0;j<6;j++){
      const a=tooth[j],d=tooth[(j+1)%6],top=(i+j)%3===1?basalt:shale;
      b.face(top,head,a[0],d[0]);
      const rows=[soot,top,j%2 ? basalt : rock,soot];
      for(let v=0;v<4;v++) b.face(rows[v],a[v],a[v+1],d[v+1],d[v]);
      b.face(soot,a[4],tip,d[4]);
    }
    const ledge=tooth[0][1];
    if(previous&&i%3) b.line(previous,ledge,.099,iron);
    previous=ledge;
    if((i%3)===0) {
      // Bronze-faced drains and paired windows in the rock face.
      const [a,c,d]=ledge;
      b.line([a,c,d],[a+.156,c-3.116,d-.129],.262,blue,.129);
      b.jewel(a,c-.367,d+.226,.119,.821,ember);
    }
  }
  const station=[x,y+.653,z+.629], m=sign===1?rust:brass;
  const hub=sign===1?1.933:2.616;
  b.drum(...station,hub,.318,blue,7,hub*.954);
  b.drum(x,y+.951,z+.629,hub*.953,.127,m,7,hub*.903);
  const peak=-y;
  b.drum(x,y+1.061,z+.629,hub*.639,.812,soot,8,hub*.558);
  needle(b,x,y+1.387,z+.629,hub*.411,-y-1.654,rnd);
  const radius=hub*.659;
  radial(6,a=>{
    const foot=polar(a,radius,y+1.114,x,z+.629);
    b.line(foot,polar(a,radius*.861,y+1.77,x,z+.629),.082,edge);
    b.jewel(...polar(a,radius*.961,y+1.43,x,z+.629),.092,.369,ember);
  });
  const a=[x+sign*size*.789,y+.504,z*.452];
  b.box(a[0],a[1]-.65,a[2],1.6,1.33,1.594,blue);
  needle(b,...a,.823,-y-.82,rnd);
  b.line(a,[x,y+1.19,z],.086,rust);
  const masts=(t)=>[x+sign*size*.789*t,y+1.321+(-y-2.477)*t-4*t*(1-t),z+(.452*z-z)*t];
  b.curve(masts,.059,iron,9);
  for(const s of sides){
    const q=(t,h,r)=>[x+s*t,y+h,z+.629+r];
    b.line(q(2.267,.986,0),q(2.197,peak*.684,0),.329,iron,.131);
    b.line(q(2.18,peak*.647,0),q(1.688,1.381,.152),.144,m);
    b.jewel(...q(2.197,peak*.68,.099),.198,.63,cell);
    const cable=t=>q(2.221+size*.912*t,peak*.606-4.752*t-14*t*(1-t),-.183-(z*.75)*t);
    b.curve(cable,.108,blue,10);
    b.curve(t=>{const p=cable(t);p[1]-=1.561*sin(t*PI);return p},.071,iron,10);
    for(const t of [.25,.5,.75]){
      const p=cable(t);
      b.line(p,[p[0],p[1]-1.561*sin(t*PI),p[2]],.071,rust);
    }
  }
}

function anchor(side,t) {
  const i=Math.round(64*t);
  const ix=side===0?i:side===1?64:side===2?64-i:0;
  const iz=side===0?64:side===1?64-i:side===2?0:i;
  return iz*65+ix;
}

// Geometry is immutable. A brush crossing the perimeter only translates those
// groups whose anchor changed, via a partial VBO write instead of rebuilding.
export function buildWorkshopFringe(map) {
  const b = new Form({item:{},variant:0,key:"fringe"});
  const seed = Number(map.terrain?.seed)>>>0;
  const rnd=stream(seed^0x45c0ce3d), cliff=stream(seed^0x8250497f), groups=[];
  const spanScale=(Math.max(map.width,map.depth)+3*Math.min(map.width,map.depth))/320;
  const scale=Math.max(.82,Math.min(map.width,map.depth)/80/spanScale);
  for(let side=0;side<4;side++){
    const width=(side%2?map.depth:map.width)/spanScale;
    const depth=(side%2?map.width:map.depth)/spanScale;
    const count=Math.min(Math.floor(width/33),4-Math.min(2,Math.floor(depth/33)));
    if (!count) continue;
    const a=side*PI/2,c=cos(a),s=sin(a);
    const interval=width/count;
    function group(x,fn,slant=0){
      const start=b.verts.length;
      fn();
      const end=b.verts.length;
      for(let j=start;j<end;j+=STRIDE){
        const u=b.verts[j]+slant*(b.verts[j+2]-2.52),v=b.verts[j+2]+depth*.5;
        const nx=b.verts[j+3],ny=b.verts[j+4],nz=b.verts[j+5]-slant*nx;
        const f=slant?1/Math.sqrt(nx*nx+ny*ny+nz*nz):1;
        b.verts[j]=(u*c+v*s)*spanScale;
        b.verts[j+1]*=spanScale;
        b.verts[j+2]=(v*c-u*s)*spanScale;
        b.verts[j+3]=(nx*c+nz*s)*f;
        b.verts[j+4]=ny*f;
        b.verts[j+5]=(nz*c-nx*s)*f;
      }
      groups.push({start,end,index:anchor(side,.5+x/width),offset:0});
    }
    for(let i=0;i<count;i++) {
      const t=(i+.5)/count;
      const x=(t-.5)*width+(rnd()-.5)*interval*.29;
      // Break mirror symmetry with narrower recesses and occasional missing docks.
      if ((side+i)%3!==1 || rnd()>.72)
        group(x,()=>outcrop(b,x,rnd,(side+i)%2===0,scale),sin(seed*.097+x)*.265);
      else group(x,()=>harbour(b,x,-19-rnd()*9,13+rnd()*4,5.664,rnd,false));
      const xx=x+(x>0?-1:1)*interval*.342;
      group(xx,()=>fall(b,xx,rnd,scale));
      // Leave pockets of open void and stagger the buttresses on opposite shores.
      if ((side+i)%4!==2) {
        const pos=Math.max(-width*.482,Math.min(width*.482, xx + (cliff()-.55)*interval*.41));
        group(pos,()=>ridge(b,pos,cliff,Math.min(65,interval),i%2?1:-1),.247*cos(side+3*i+seed));
      }
    }
  }
  const vertices=new Float32Array(b.verts);
  const restY=new Float32Array(vertices.length/STRIDE);
  for(let i=0;i<restY.length;i++) restY[i]=vertices[i*STRIDE+1];
  return {vertices,indices:new Uint32Array(b.idx),groups,restY};
}


// Continuous city. All distances in the scenery generator use one percent of
// the larger map dimension, converted to world coordinates once on upload.
const rings=[0,1.3,2.8,4.6,6.6,9,12,16,21,28,36,47,63,82,106,135,174,222,286];
const sectors=16;
const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
const level=(x,z,d,seed)=>{
  const wave = 1.48*sin(x*.084+seed)*cos(z*.106)+1.08*cos(z*.191-x*.065+seed)+.61*sin(z*.29+x*.171);
  return -smooth(d/20)*2.8-smooth(d/90)*5.5+smooth(d/15)*wave;
};
const distance=(x,z,w,d)=>Math.hypot(Math.max(0,Math.abs(x)-w*.5),Math.max(0,Math.abs(z)-d*.5));
const pointOnBelt=(t,r,w,d)=>{
  t=((t%256)+256)%256;
  const i=Math.floor(t/64),s=(t%64)/64-.5,a=TAU*(t/256-.125);
  const x=[w*s,w*.5,-w*s,-w*.5][i],z=[d*.5,-d*s,-d*.5,d*s][i];
  return [x+sin(a)*r,z+cos(a)*r];
};

function updateBelt(mesh,map) {
  const h=map.terrain?.heights, ink=map.terrain?.paint;
  const {vertices:v,anchors,source,kind}=mesh;
  let changed=false;
  for(let i=0;i<256;i++){
    const a=anchors[i], height=h?.[a]||0, mat=ink?.[a]||kind;
    if(mesh.heights[i]!==height||mesh.mats[i]!==mat){
      mesh.heights[i]=height;
      mesh.mats[i]=mat;
      changed=true;
    }
  }
  if(!changed)return false;
  const heightAt=i=>mesh.heights[(i+256)%256];
  for(let j=0;j<rings.length;j++){
    const weight=1-smooth(rings[j]/17);
    for(let i=0;i<256;i++){
      const n=j*256+i,a=n*STRIDE;
      const smoothHeight=(heightAt(i-1)+heightAt(i+1)+2*heightAt(i))/4;
      const height=heightAt(i)*weight+smoothHeight*(1-weight);
      const mat=mesh.mats[i];
      v[a+1]=source[n]+height*weight-.004;
      for(let k=0;k<3;k++){
        const initial=mat===2+k?1:0;
        const street=mesh.ranges.length&&Math.abs(i%64-32)<2 ? .77*smooth(rings[j]/8)*(1-smooth((rings[j]-29)/18)):0;
        const base=initial*weight+(kind===2+k?1:0)*(1-weight);
        v[a+6+k]=base*(1-street)+(k===0?street:0);
      }
    }
  }
  // The play surface also pins its outermost normals straight up.
  for(let j=1;j<rings.length;j++){
    for(let i=0;i<256;i++){
      const l=(j*256+(i+255)%256)*STRIDE,r=(j*256+(i+1)%256)*STRIDE;
      const a=(Math.max(j-1,0)*256+i)*STRIDE,b=(Math.min(j+1,rings.length-1)*256+i)*STRIDE;
      const dx=v[r]-v[l],dy=v[r+1]-v[l+1],dz=v[r+2]-v[l+2];
      const px=v[b]-v[a],py=v[b+1]-v[a+1],pz=v[b+2]-v[a+2];
      const nx=py*dz-pz*dy,ny=pz*dx-px*dz,nz=px*dy-py*dx;
      const f=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1);
      const off=(j*256+i)*STRIDE+3;
      v[off]=nx*f;v[off+1]=ny*f;v[off+2]=nz*f;
    }
  }
  return true;
}

function belt(b,w,d,k,seed) {
  const anchors=[],source=[];
  for(let j=0;j<rings.length;j++){
    for(let i=0;i<256;i++){
      const n=j*256+i, r=rings[j];
      // Exact play-area vertices join widening strips. The outer strips form a
      // rounded horizon, even on a long and narrow district.
      const [x,z]=pointOnBelt(i,r,w,d);
      const h=level(x,z,distance(x,z,w,d),seed);
      source.push(h*k);
      b.verts.push(x,h,z,0,1,0,0,0,0,1,10);
      if(!j)anchors.push(anchor(i>>6,(i%64)/64));
      else {
        const next=j*256+(i+1)%256;
        b.idx.push(n-256,n,next-256,next-256,n,next);
      }
    }
  }
  return {anchors,source};
}

// Terraced crown, dark clerestory, tapered roof, small copper strakes and
// window slits. Repeated parts share a single draw with the streets.
function skyline(b,x,y,z,r,h,rnd,grand=false) {
  const n=grand?7:4+rnd()*2|0,angle=rnd()*PI;
  const trim=rnd()<.42?rust:blue;
  const m=rnd()<.54?rock:soot;
  const crown=.428+rnd()*.263;
  const p=(a,t,u)=>polar(a,r*u,y+h*t,x,z);
  const levels=grand?[
    [0,r],[h*.11,r*1.14,iron],[h*.138,r*.913,trim],[h*(crown-.049),r*.671,m],
    [h*crown,r*.829,brass],[h*(crown+.031),r*.789,soot],[h*.831,r*.339,iron],[h,0,soot]
  ]:[[0,r],[h*crown,r*.754,m],[h*(crown+.042),r*.783,trim],
    [h*(.772+rnd()*.102),r*(.271+rnd()*.224),blue],[h,0,soot]];
  // Keep the skyline in the existing belt draw. Each face carries a pair
  // of coordinates in the two scalar channels unused by the distant shell.
  // This also keeps lancets attached to leaning and tapered faces.
  const lean=grand?.14:.59*sin(angle*4+x*.4);
  const twist=grand?.24:.58*cos(angle*2+z);
  const at=(a,[dy,radius])=>{
    const v=dy/h, t=Math.max(0,(v-crown)/(1-crown));
    const q=polar(a+twist*t*t,radius,y+dy,x,z);
    q[0]+=r*lean*t*t;
    q[2]-=r*twist*t*t*.6;
    return q;
  };
  const step=TAU/n;
  radial(n,(a,i)=>{
    const glow=rnd()>.92?cold:(grand?ember:cell);
    const lit=rnd()>.235;
    const seed=1+Math.floor(6*Math.abs(sin(x+a+z*.91)));
    for(let j=1;j<levels.length;j++){
      const lo=levels[j-1],hi=levels[j],mat=hi[2]||m;
      const start=b.verts.length;
      const end=hi[1]===0;
      b.face(mat,at(a,lo),at(a+step,lo),at(a+step,hi),end?null:at(a,hi));
      for(let off=start,l=0;off<b.verts.length;off+=STRIDE,l++){
        const u=end&&l===2?.5:l===1||l===2?1:0;
        b.verts[off+9]=(lit?seed:0)+(l<2?lo[0]:hi[0])/h*.95;
        b.verts[off+10]=8+u*.5;
      }
    }
    if(!grand)return;
    const strip=[p(a,0,1.178),p(a,.161,1.001),p(a,crown,.884),at(a,[h*.831,r*.363]),at(a,[h*.992,r*.025])];
    b.pipe(strip,r*.059,i%3?blue:rust,4,r*.011);
    if(i%2===0){
      b.pipe([p(a,.043,1.062),p(a,.273,1.361),p(a,.49,1.216),p(a,.695,.821)],r*.115,iron,4,r*.012);
      b.jewel(...p(a,crown,.919),.088*r,h*.052,glow);
    }
  },angle);
}

// High, continuous spans lifted on paired needle piers. Keep bridges low enough
// that they can stay in view when the taller skyline is cut away.
function aqueduct(b,t0,t1,r,w,d,y,rnd) {
  const n=12, road=(i,s=0,dy=0)=>{
    const t=t0+(t1-t0)*i/n;
    const [x,z]=pointOnBelt(t,r+s,w,d);
    return [x,y+dy+.781*sin(i/n*PI),z];
  };
  for(const end of [0,n]){
    const [x,top,z]=road(end);
    b.turn(x,-17,z,[[0,2.088],[top+16.42,1.226,soot],[top+17.09,1.692,brass],
      [top+18.28,1.295,rock],[top+21.41,.481,iron],[top+24.47,0,blue]],rock,6,1,0,false);
    b.jewel(x,top+3.028,z,.969,.614,ember);
  }
  for(let j=0;j<n;j++){
    const a=road(j,-.71),c=road(j,.71),e=road(j+1,-.71),f=road(j+1,.71);
    b.face(iron,a,c,f,e);
    for(const s of sides){
      const p=(i,h)=>road(i,s*.71,h);
      b.face(rock,p(j,0),p(j+1,0),p(j+1,-.59),p(j,-.59));
      b.line(p(j,.087),p(j+1,.087),.083,brass);
      if(j%2===0){
        const at=p(j,.11);
        b.line(at,p(j,.774),.111,blue,.057);
        b.jewel(...p(j,.664),.144,.351,cell);
      }
    }
    if(j%2===0) {
      const [x,top,z]=road(j);
      b.drum(x,-17,z,1.427,top+17,soot,6,.562);
      b.drum(x,top-1.621,z,.792,1.21,blue,6,1.061);
      if(j+2<=n) {
        b.pipe([road(j,0,-3.861),road(j+.42,0,-1.47),road(j+1,0,-.441),
          road(j+1.58,0,-1.47),road(j+2,0,-3.861)],.323,rnd()>.4?iron:blue);
      }
    }
  }
}

// Building the belt and skyline in one vertex buffer allows editing the edge
// without touching a single vertex of the surrounding architecture.
export function buildWorkshopCity(map) {
  const b=new Form({item:{},variant:0,key:"city"});
  const k=Math.max(map.width,map.depth)*.01,w=map.width/k,d=map.depth/k;
  const seed=Number(map.terrain?.seed)>>>0,rnd=stream(seed^0x985af12c);
  const links=belt(b,w,d,k,seed%947);
  const ranges=[];
  if(map.terrain?.fringe!==false) {
    // Streets just outside the editable district remain readable at low pitch.
    for(let i=0;i<sectors;i++){
      const origin=16*i+2.7+rnd()*10.6;
      const offset=12+rnd()*11;
      for(let j=0;j<7;j++){
        const t=origin+(j%4-1.6)*2.284+(rnd()-.5)*1.413;
        if(Math.abs(t%64-32)<2.57)continue;
        const [x,z]=pointOnBelt(t,offset+(j<4?0:5.23)+(rnd()-.5)*3.997,w,d);
        const h=level(x,z,distance(x,z,w,d),seed%947);
        const r=.974+rnd()*1.483;
        const rise=.413+rnd()*1.86;
        if(j%3===0)b.box(x,h+rise-4,z,1.98*r,8,1.538*r,rock,i*TAU/sectors-.47);
        else b.drum(x,h-7,z,1.194*r,7+rise,soot,6,.912*r);
        skyline(b,x,h+rise-.041,z,.776*r,1.643+rnd()*(j<4?4.324:8.641),rnd);
        if(j%3===1)b.jewel(x,h+rise,z,.962*r,.196,ember);
      }
    }
    for(let i=0;i<sectors;i++){
      const start=b.idx.length;
      const mid=16*i+8;
      const origin=mid+(rnd()-.5)*8;
      const near=28+rnd()*13;
      const [x,z]=pointOnBelt(origin,near,w,d);
      const h=level(x,z,distance(x,z,w,d),seed%947);
      b.drum(x,-17,z,9.413,19.112,soot,11,6.468);
      b.drum(x,2.1,z,6.694,.668,blue,11,6.796);
      const size=i%3===0?36:19;
      skyline(b,x,2.763,z,3.126+rnd()*1.104,size*(.77+.39*rnd()),rnd,true);
      radial(6,a=>{
        const q=polar(a,5.718,h,x,z);
        skyline(b,q[0],h,q[2],1.61,11.343+12.427*rnd(),rnd);
      },origin);
      if(i%3!==1) aqueduct(b,mid-10,mid+11,near,w,d,4.76+rnd()*8,rnd);
      // The first tier is deliberately sparse. Higher districts have a
      // staggered second and third row, with breaks for the distant haze.
      for(let j=0;j<27;j++){
        const dist=j<10?40+rnd()*21:j<21?63+rnd()*38:101+rnd()*47;
        const [px,pz]=pointOnBelt(mid+(rnd()-.5)*15.9,dist,w,d);
        const height=21+rnd()*(j<10?18:j<21?42:66);
        const radius=1.215+rnd()*(j<10?2.473:4.06);
        skyline(b,px,-14,pz,radius,height,rnd);
      }
      const theta=TAU*(mid/256-.125);
      ranges.push({start,end:b.idx.length,x:sin(theta),z:cos(theta)});
    }
  }
  for(let i=0;i<b.verts.length;i+=STRIDE){
    b.verts[i]*=k;b.verts[i+1]*=k;b.verts[i+2]*=k;
  }
  const mesh={...links,vertices:new Float32Array(b.verts),indices:new Uint32Array(b.idx),ranges,k,
    kind:["void","obsidian","iron","sand","bone"].indexOf(map.base),
    heights:new Float64Array(256).fill(NaN),mats:new Uint8Array(256)};
  updateBelt(mesh,map);
  return mesh;
}

// Retreat the nearest high silhouettes below ground as the camera passes over
// each neighbourhood. Whole visible sectors are drawn in contiguous ranges.
function drawCity(gl,cam,u,r,mesh,gpu,matrix){
  gl.uniformMatrix4fv(u.uModel,false,r._identMat);
  let from=0;
  const sy=sin(cam.yaw||0),cy=cos(cam.yaw||0);
  const pitch=cam.pitch??.59;
  const cut=smooth((1.245-pitch)/.96);
  for(const sector of mesh.ranges){
    const facing=sector.x*sy+sector.z*cy;
    const t=smooth((facing-.064)/.489)*cut;
    if(t===0) continue;
    if(from<sector.start) gl.drawElements(gl.TRIANGLES,sector.start-from,gl.UNSIGNED_INT,4*from);
    if(t<.999) {
      matrix[13]=-mesh.k*84*t;
      gl.uniformMatrix4fv(u.uModel,false,matrix);
      gl.drawElements(gl.TRIANGLES,sector.end-sector.start,gl.UNSIGNED_INT,4*sector.start);
      gl.uniformMatrix4fv(u.uModel,false,r._identMat);
    }
    from=sector.end;
  }
  if(from<gpu.count)gl.drawElements(gl.TRIANGLES,gpu.count-from,gl.UNSIGNED_INT,4*from);
}

export class WorkshopFringe {
  constructor() {
    this.matrix=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  }
  draw(r,cam,w,map=r.data.workshopMap) {
    if(cam.plan || map.base==="void" || (!map.expansive&&map.terrain?.fringe===false)) return;
    const gl=r.gl;
    const key=[map.width,map.depth,map.terrain?.seed??0,!!map.expansive,map.terrain?.fringe!==false,map.base].join("/");
    if(this.key!==key) {
      this.dispose(gl);
      this.mesh=map.expansive?buildWorkshopCity(map):buildWorkshopFringe(map);
      this.gpu=r._uploadArchMesh(this.mesh,false);
      this.key=key;
    }
    if(!this.gpu) return;
    const u=r.progs.arch.u;
    gl.uniform1i(u.uKitPass,0);
    if(map.expansive){
      if(updateBelt(this.mesh,map)){
        gl.bindBuffer(gl.ARRAY_BUFFER,this.gpu.vbo);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,this.mesh.vertices,0,this.mesh.source.length*STRIDE);
      }
      gl.bindVertexArray(this.gpu.vao);
      drawCity(gl,cam,u,r,this.mesh,this.gpu,this.matrix);
      return;
    }
    const {groups,restY,vertices}=this.mesh;
    const heights=map.terrain?.heights;
    for(const group of groups){
      const y=heights?.[group.index]||0;
      if(y===group.offset) continue;
      group.offset=y;
      for(let j=group.start;j<group.end;j+=STRIDE) vertices[j+1]=restY[j/STRIDE]+y;
      gl.bindBuffer(gl.ARRAY_BUFFER,this.gpu.vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER,group.start*4,vertices,group.start,group.end-group.start);
    }
    gl.uniformMatrix4fv(u.uModel,false,r._identMat);
    gl.bindVertexArray(this.gpu.vao);
    gl.drawElements(gl.TRIANGLES,this.gpu.count,gl.UNSIGNED_INT,0);
  }
  dispose(gl) {
    if(this.gpu){
      gl.deleteBuffer(this.gpu.vbo);
      gl.deleteBuffer(this.gpu.ibo);
      gl.deleteVertexArray(this.gpu.vao);
    }
    this.key=this.mesh=this.gpu=null;
  }
}
