// Preset relief is authored in normalised map space. Only the resulting heights
// and surface paints travel with a map. No private anchors or seed strings do.
import { CATALOG } from "./catalog.mjs";
import { COMMORRAGH_ASSETS } from "../diorama/commorragh-assets.mjs";

const N = 64, S = N + 1, MID = N / 2;
const catalog = new Map(CATALOG.map(p => [p.id, p]));
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const mix = (a, b, t) => a + (b - a) * t;
const fade = t => t * t * (3 - 2 * t);
const ramp = (a, b, v) => fade(clamp((v - a) / (b - a), 0, 1));
const { abs, sin, cos, hypot, floor, max, min, imul } = Math;

function seedNumber(value) {
  if (Number.isFinite(value)) return value & 0x7fffffff;
  let key = 2166136261;
  for (const c of String(value ?? "")) key = imul(key ^ c.codePointAt(0), 16777619);
  return key & 0x7fffffff;
}

function noiseField(seed) {
  const corner = (x, z) => {
    let v = seed ^ imul(x, 374761393) ^ imul(z, 668265263);
    v = imul(v ^ (v >>> 13), 1274126177);
    return ((v ^ (v >>> 16)) >>> 0) / 2147483648 - 1;
  };
  return (x,z) => {
    const a=floor(x), b=floor(z), t=fade(x-a), s=fade(z-b);
    return mix(mix(corner(a,b),corner(a+1,b),t),mix(corner(a,b+1),corner(a+1,b+1),t),s);
  };
}

function islands(noise) {
  const pieces = [[0, 0, .34, .39, 6]];
  for(let i=0; i<7; i++){
    const a=(i + .16*noise(i,5))*2*Math.PI/7;
    const r=.68 + .061*noise(i,9);
    pieces.push([r*cos(a),r*sin(a),.237 + .048*noise(i,2),.225+.053*noise(i,3),9*noise(i,4)]);
  }
  return pieces;
}

// The same contours govern the cliff, eroded edge, outcropping and exposed
// material. Independent pixel randomness would turn a slope into confetti.
function contours(kind, seed, arena) {
  const noise = noiseField(seed), fragments = islands(noise);
  const phase = 2.4 * noise(8,3);
  return (x,z) => {
    const broad=noise(x*2.35+9,z*2.35-8), middle=noise(x*6-7,z*6+4);
    const grit=noise(x*14,z*14), fold=.63*broad+.27*middle+.10*grit;
    const rim=(x**6+z**6)**(1/6)+.093*fold+.041*grit;
    // Curved contour bands, worn by cuts with a shorter wavelength.
    const vein=abs(noise(x*3+fold,z*4+10)+.17*middle);
    let y, material=0, hole=false;
    switch(kind) {
      case "acropolis": {
        const a=abs(x), north=z+.43;
        const crown=max(a*.97,abs(north)) + .075*fold;
        const shoulder=hypot(a*.81,north*.94)+.088*fold;
        const processional=1-ramp(.25,.39,a+.061*fold);
        const pit=hypot((a-.492)*1.83,(z-.387)*.997)+.092*fold;
        const hollow=1-ramp(.09,.345,pit);
        y=1.44+3.26*(1-ramp(.535,.659,shoulder))+4.5*(1-ramp(.29,.397,crown));
        y+=1.78*fold-9.2*hollow;
        y=mix(y,.27+2.99*(1-ramp(.033,.183,z))+5.94*(1-ramp(-.20,-.039,z)),processional);
        y+=1.57*(1-ramp(.054,.146,abs(a-.784)))*ramp(.07,.24,z);
        hole=pit<.093+.044*middle;
        if(crown<.335 || (a<.113 && z>-.306)) material=2;
        if(hollow>.28 || shoulder>.819) material=1;
        break;
      }
      case "canyon": {
        const cleft=abs(x-.351-.192*sin(4*z+phase)-.17*fold);
        y= -16.8 + 12.5*ramp(.043,.136,cleft) + 6.2*ramp(.15,.202,cleft)
          + 3.74*ramp(.281,.488,cleft) + 3.48*fold - 1.77*z;
        hole=cleft<.053+.025*grit;
        if(cleft<.206) material=1;
        else if(cleft<.26 && broad>-.23) material=2;
        break;
      }
      case "terraces": {
        const s=(1-z+.174*x+.11*sin(3.9*x+phase)+.156*fold)*2.34;
        y=3.73*(floor(s)+ramp(.78,1,s-floor(s)))-7.2+.67*fold;
        if(s-floor(s)>.76) material=2;
        else if(broad<-.55) material=1;
        break;
      }
      case "islands": {
        let d=10, top=0;
        for(const [u,v,w,h,lift] of fragments){
          const dist=hypot((x-u)/w,(z-v)/h);
          if(dist<d){d=dist; top=lift;}
        }
        d+=.19*middle+.09*grit;
        hole=d>1;
        y=top+1.24*fold-3*ramp(.673,.92,d)-2.38*ramp(.93,1.08,d);
        if(d>.76) material=1;
        break;
      }
      case "crater": {
        const radius=hypot(x-arena.x,z-arena.z)+.037*middle+.047*broad;
        const slope=radius-arena.radius;
        y= -5.3 + 3.95*ramp(.009,.077,slope)+3.6*ramp(.127,.212,slope)
          + 3.42*ramp(.274,.341,slope)-2.41*ramp(.389,.626,slope);
        y+=fold*2.5*ramp(0,.27,slope);
        if(slope<.01) material=3;
        else if(slope<.079 || (slope>.27 && slope<.358)) material=2;
        break;
      }
      default: {
        const seam=abs(.583*x+z-.15+.35*fold);
        y=9.36*fold+3.14*middle+1.2*grit+.78*sin(x*9+phase)-5.49*(1-ramp(0,.121,seam));
        if(broad>.49) material=4;
        else if(fold<-.34) material=3;
        break;
      }
    }
    const edge=ramp(.859,1.026,rim);
    y-=edge*(5.2+2.9*middle);
    if(edge>.37 || (vein<.072 && fold<.1)) material=1;
    return [y, hole || rim>.996 ? 5 : material];
  };
}

function footprints(map) {
  const layers=new Set((map.layers||[]).filter(l=>l.visible!==false&&!l.gmOnly).map(l=>l.id));
  const parts=[];
  for(const n of map.nodes||[]){
    if(n.gmOnly || n.hidden || (map.layers?.length && !layers.has(n.layerId))) continue;
    const id=(n.kitId||"").replace(/-\d+$/,"");
    if(["bridge","skiff"].includes(id)) continue;
    const kit=catalog.get(n.kitId);
    const size=COMMORRAGH_ASSETS[n.modelVariant||n.archetype]?.scale || 1;
    const u=(kit?.width||size)*(n.scale||1)*(n.scaleX||1)/2;
    const v=(kit?.depth||size)*(n.scale||1)*(n.scaleZ||1)/2;
    const phase=n.rotationY||0;
    const route=["road","crossing","canal","plaza"].includes(id);
    const wall=["wall","fence","gate","portal","barricade"].includes(id);
    parts.push({id,x:n.x,z:n.z,u,v,c:cos(phase),s:sin(phase),route,wall,area:u*v});
  }
  // Principal buildings receive their own platform before overlapping paving
  // and small props. Ties use spatial coordinates, never random object IDs.
  return parts.sort((a,b)=>b.area-a.area || a.z-b.z || a.x-b.x);
}

// Treat adjoining plaza panels as one deck and collinear walls or road
// pieces as a run. A median grade spans ravines without sinking a whole
// retaining wall to the depth of a single crossing at the gorge.
function gradeRuns(parts, map, heights, kind) {
  const decks=[];
  for(const p of parts){
    const i=clamp(Math.round(MID+p.x*N/map.width),0,N);
    const j=clamp(Math.round(MID+p.z*N/map.depth),0,N);
    p.y=heights[j*S+i];
    if(!p.route && !p.wall) continue;
    const axis=abs(p.c)>.999 ? "x" : abs(p.s)>.999 ? "z" : "";
    if(!axis) continue;
    const plaza=p.id==="plaza" || p.id==="crossing";
    const line=plaza ? "deck" : (p.wall ? "wall" : "road")+axis;
    const r=axis==="x" ? p.u : p.v, t=axis==="x" ? p.v : p.u;
    decks.push({p,line,r,t});
  }
  for(const b of decks) {
    if(!b.line.startsWith("road")) continue;
    if(decks.some(a=>a.line==="deck" && abs(a.p.x-b.p.x)<=a.r && abs(a.p.z-b.p.z)<=a.t))
      b.line="deck";
  }
  const parents=decks.map((_,i)=>i);
  function root(i){
    while(parents[i]!==i){
      parents[i]=parents[parents[i]];
      i=parents[i];
    }
    return i;
  }
  for(let i=0;i<decks.length;i++){
    const a=decks[i];
    for(let j=0;j<i;j++){
      const b=decks[j];
      if(a.line!==b.line) continue;
      const dx=abs(a.p.x-b.p.x), dz=abs(a.p.z-b.p.z);
      if(dx>a.r+b.r+.01 || dz>a.t+b.t+.01) continue;
      if(a.line.endsWith("x") && dz>.01 || a.line.endsWith("z") && dx>.01) continue;
      parents[root(i)]=root(j);
    }
  }
  const groups=new Map();
  decks.forEach(({p},i)=>{
    const id=root(i);
    if(!groups.has(id)) groups.set(id,[]);
    groups.get(id).push(p);
  });
  for(const members of groups.values()){
    members.sort((a,b)=>a.y-b.y);
    const grade=members[floor(members.length/2)].y;
    for(const p of members) p.y=grade;
  }
  if(kind==="acropolis") for(const p of parts){
    const ax=abs(p.x/map.width*2),depth=p.z/map.depth*2;
    if(p.wall && ax>.81) p.y=3.3-3*ramp(.28,.785,depth);
    else if(p.wall && depth<-.81) p.y=9.2-5.9*ramp(.18,.84,ax);
    else if(ax<.35 || p.route || p.wall){
      // Three landings on the processional axis.
      p.y=depth<-.11 ? (ax>.40?4.7:9.2) : depth>.11 ? .3 : 3.3;
    }else if(depth<-.11 && ax<.82) p.y=4.7;
    else if(depth>.11 && ax>.6) p.y=2.9;
  }
}

// Where a stair connects two streets, cut the upper landing back to its
// actual nosing. Leave land at both endpoints for its neighbours to abut.
function cutFlights(map, parts, heights, paint) {
  const dx=map.width/N, dz=map.depth/N;
  for(const {id,x,z,c,s,u,v} of parts){
    if(id!=="stairs") continue;
    const ex=Math.ceil((abs(c)*u + abs(s)*v)/dx)+1;
    const ez=Math.ceil((abs(s)*u + abs(c)*v)/dz)+1;
    const cx=MID+x/dx, cz=MID+z/dz;
    const sample=t=>heights[clamp(Math.round(cz+c*t/dz),0,N)*S+clamp(Math.round(cx+s*t/dx),0,N)];
    const high=sample(-v-dz*.42), low=sample(v+dz*.42);
    if(high<=low+.02) continue;
    for(let j=max(0,floor(cz)-ez);j<=min(N,Math.ceil(cz)+ez);j++){
      for(let i=max(0,floor(cx)-ex);i<=min(N,Math.ceil(cx)+ex);i++){
        const a=(i-cx)*dx, b=(j-cz)*dz;
        const across=abs(a*c-b*s), along=a*s+b*c;
        if(across>u || abs(along)>v) continue;
        const t=clamp((v-along)/(2*v)-.034,0,1);
        const at=j*S+i;
        heights[at]=along<=-v+.001 ? high : mix(low,high,t);
        paint[at]=1;
      }
    }
  }
}

function foundations(map, kind, parts, heights, paint) {
  const dx=map.width/N, dz=map.depth/N;
  const weight=new Float32Array(S*S);
  const top=new Float32Array(S*S);
  gradeRuns(parts,map,heights,kind);
  for(const {id,x,z,u,v,c,s,route,wall,y} of parts) {
    if(id==="stairs") continue;
    const cx=MID+x/dx, cz=MID+z/dz;
    const ex=(abs(c)*u+abs(s)*v)/dx, ez=(abs(c)*v+abs(s)*u)/dz;
    const left=max(0,floor(cx-ex-3)),right=min(N,Math.ceil(cx+ex+3));
    const near=max(0,floor(cz-ez-3)),far=min(N,Math.ceil(cz+ez+3));
    if(left>right || near>far) continue;
    const center=clamp(Math.round(cx),0,N)+clamp(Math.round(cz),0,N)*S;
    const h=weight[center]>=1 ? top[center] : y;
    const du=abs(c)*dx+abs(s)*dz, dv=abs(c)*dz+abs(s)*dx;
    const wide=route || wall || max(ex,ez)>1.75;
    for(let j=near;j<=far;j++) for(let i=left;i<=right;i++){
      const a=(i-cx)*dx, b=(j-cz)*dz;
      const d=max((abs(a*c-b*s)-u)/du,(abs(a*s+b*c)-v)/dv);
      const f=1-ramp(wide ? .79 : .65,wide ? 2.45 : 1.55,d);
      const at=j*S+i;
      if(f>weight[at] || (f===1 && h<top[at] && (wall || route))){
        top[at]=h;
        weight[at]=f;
      }
      // Paint addresses the cell's NW corner. Keep every supporting cell
      // solid, even if the corresponding vertex lies just outside the pad.
      const m=a+dx*.5,n=b+dz*.5;
      if(abs(m*c-n*s)<=u+du*.74 && abs(m*s+n*c)<=v+dv*.74) {
        if(paint[at]===5) paint[at]=1;
        if(route) paint[at]=2;
      }
    }
  }
  for(let i=0;i<heights.length;i++) heights[i]=mix(heights[i],top[i],weight[i]);
  cutFlights(map,parts,heights,paint);
}

export function generateLandscape(map,kind,seed,amplitude=1) {
  const id=seedNumber(seed);
  const parts=footprints(map), ring=parts.find(p=>p.id==="arena");
  const field=contours(kind,id,ring ? {
    x:ring.x*2/map.width,z:ring.z*2/map.depth,
    radius:clamp(max(ring.u/map.width,ring.v/map.depth)*2,.27,.54)
  } : {x:0,z:0,radius:.334});
  const heights=new Array(S*S),paint=new Array(S*S);
  for(let j=0;j<=N;j++) for(let i=0;i<=N;i++){
    const ix=j*S+i;
    const [y,material]=field(i/MID-1,j/MID-1);
    heights[ix]=y;
    paint[ix]=(i===N||j===N)&&material===5 ? 1 : material;
  }
  foundations(map,kind,parts,heights,paint);
  const scale=clamp(min(map.width,map.depth)/80,.18,2.52)*clamp(Number(amplitude)||1,.25,2.5);
  for(let i=0;i<heights.length;i++) heights[i]=Math.round(10*clamp(heights[i]*scale,-80,80))/10 || 0;
  return {heights,paint,seed:id,fringe:true};
}
