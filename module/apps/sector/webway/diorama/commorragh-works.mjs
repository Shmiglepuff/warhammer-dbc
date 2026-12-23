import {
  DioramaMeshBuilder, computeDioramaLinkControl, evalQuadBezier
} from "../webway-diorama-meshes.mjs";

const iron = { col: [.19,.20,.22], em: .05, mt: 1 };
const brass = { col: [.45,.32,.19], em: .12, mt: 1 };
const ember = { col: [.93,.43,.12], em: 1.24, mt: 5 };
const water = { col: [.092,.161,.196], em: .38, mt: 6 };
const glimmer = { col: [.2,.31,.37], em: .52, mt: 5 };
const lights = {
  webway: { col: [.32,.58,.61], em: .76, mt: 5 },
  raid_route: { col: [.63,.27,.15], em: .91, mt: 5 },
  chainbridge: { col: [.72,.49,.28], em: .8, mt: 5 },
  skybridge: { col: [.56,.65,.76], em: .67, mt: 5 }
};

/** Мосты, несущие арки и фрагменты траекторий на общей параметрической оси. */
export function buildCityCrossing(link, a, b) {
  const mesh = new DioramaMeshBuilder(), ctrl = computeDioramaLinkControl(link,a,b);
  const light = lights[link.type] || lights.skybridge;
  const dx = b.x-a.x, dz = b.z-a.z, planar = Math.hypot(dx,dz) || 1;
  const length = Math.hypot(dx,b.y-a.y,dz);
  const chain = link.type === "chainbridge";
  const arch = link.type === "skybridge";
  const rupture = link.rift && link.damage > 0;
  const drop = rupture ? Math.min(length*.14, 1.6+link.damage*.042) : 0;
  const segs = Math.max(10,Math.min(26,Math.round(length*.48)));
  const at = (t,offset=0,dy=0) => {
    const p = evalQuadBezier(ctrl,t);
    p[0] += offset*dz/planar;
    p[2] -= offset*dx/planar;
    p[1] += dy - drop*Math.max(0,1-Math.abs(t-.5)*2.5)**3;
    return p;
  };
  if (arch || chain) {
    // Откидные концы закрытого перехода разомкнуты посередине.
    const spans = rupture ? [[0,.4],[.6,1]] : link.closed ? [[0,.426],[.574,1]] : [[0,1]];
    for (const [start,end] of spans) {
      const n = Math.round(segs*(end-start));
      const ts = Array.from({length:n+1},(_,i) => start+(end-start)*i/n);
      const width = chain ? .26 : .4;
      mesh.addTube(ts.map(t=>at(t)),width,4,iron);
      for (const sign of [-1,1]) {
        mesh.addTube(ts.map(t=>at(t,sign*width,.12)),.062,4,brass);
        const mid = ts.map((_,i)=>Math.sin(Math.PI*i/n));
        const sag = Math.min(length*.08,3.8) * (chain?1:-1);
        mesh.addTube(ts.map((t,i)=>at(t,sign*width,sag*mid[i])),chain?.05:.077,4,iron);
        for (let i=1;i<n;i+=2) {
          const t = ts[i];
          mesh.addTube([at(t,sign*width,.12),at(t,sign*width,sag*mid[i])],.047,3,brass);
          const [x,y,z]=at(t,sign*width,.31);
          mesh.addOctahedron({x,y,z,r:.095,sy:2,mat:ember});
        }
      }
      mesh.addTube(ts.map(t=>at(t,0,width+.05)),.067,4,light);
      if (rupture) {
        const tip=start?start:end,dir=start?-1:1;
        // Перебитые прутья настила, по-разному загибающиеся у двух кромок.
        for(let j=-2;j<=2;j++) {
          const off=j*.38*width, dt=dir*(.019+.013*Math.cos(4*j+dir));
          const bend=-.28-.39*Math.cos(j+dir);
          mesh.addTube([at(tip,off),at(tip+dt,off,bend),at(tip+dt*1.7,off*1.3,1.8*bend)],.044,4,j%2?iron:brass);
        }
      }
      for (const t of [start + .18*(end-start),end - .18*(end-start)]) {
        const [x,y,z]=at(t,0,-.45);
        mesh.addCone({x,y,z,h:2.2,r:.49,segs:5,rx:Math.PI,mat:iron});
        mesh.addCylinder({x,y,z,rTop:.42,rBot:.48,h:.11,segs:5,mat:brass});
      }
    }
  } else {
    // Тоннели Паутины — просвет между двумя жилами. Налёты обозначены разрывной линией.
    const tunnel = link.type === "webway";
    const offsets = tunnel ? [-.14,.14] : [0];
    for (const offset of offsets) {
      for(let i=0;i<segs;i++) {
        const t=(i+.5)/segs;
        if((link.closed||rupture) && Math.abs(t-.5)<.097) continue;
        mesh.addTube([at(i/segs,offset),at((i+(tunnel?1:.64))/segs,offset)],tunnel?.049:.096,4,light);
      }
    }
  }
  return { mesh:mesh.finish(), ctrl, col:light.col };
}

/** Малый рейдер идёт носом вдоль локальной оси +Z. */
export function buildCitySkimmer() {
  const b = new DioramaMeshBuilder();
  const sail={col:[.35,.043,.018],em:.18,mt:1};
  b.addCone({r:.31,h:3.11,segs:7,rx:Math.PI*.5,mat:iron});
  b.addSphere({y:.03,z:-.46,r:.26,sy:.72,sz:3.78,lat:4,lon:7,mat:iron});
  b.addBladeFin({y:.02,z:.21,h:1.59,w:1.5,depth:.047,ry:Math.PI*.5,mat:sail});
  for(let i=0;i<4;i++) {
    const h=.31+i*.327;
    b.addTube([[0,h,.23],[0,h-.12,-.28],[0,h-.26,-1.14+i*.21]],.031,4,brass);
  }
  b.addTube([[0,.19,-1.03],[0,1.56,.21],[0,.16,.94]],.024,4,brass);
  b.addTube([[0,-.07,1.37],[0,.21,1.51],[0,.54,1.53]],.055,4,brass);
  for(const sign of [-1,1]) {
    const x=sign*.47;
    b.addTube([[0,0,1.48],[x*.48,.18,.46],[x*.68,.18,-.34],[x,.21,-1.62]],.056,4,brass);
    b.addTube([[0,0,.68],[x,.04,-.23],[x*1.72,.35,-.84],[x*1.64,.52,-1.16]],.061,4,iron);
    for(let i=0;i<5;i++) {
      b.addCone({x:x*(.41+i*.061),y:.16,z:.53-i*.34,r:.054,h:.36,segs:4,mat:iron});
    }
    b.addCylinder({x:x*.74,y:.06,z:-.87,rTop:.076,rBot:.15,h:.92,rx:Math.PI*.5,segs:6,mat:iron});
    b.addCone({x:x*.74,y:.06,z:-1.55,r:.099,h:.54,segs:5,rx:-Math.PI*.5,mat:ember});
  }
  return b.finish();
}

/** Арматура клетки вокруг тлеющей Ильмеа. */
export function buildSolarCage() {
  const b=new DioramaMeshBuilder();
  const iron={col:[.138,.144,.163],em:.035,mt:7.75};
  const brass={col:[.51,.319,.161],em:.095,mt:7.75};
  const coal={col:[.071,.058,.063],em:.03,mt:7.75};
  const seam={col:[1.,.393,.098],em:1.55,mt:5};
  const ring=(y,R,r,mat,segs=128,tube=6)=>b.addTorus({y:4.5+y,R,r,segs,tube,rx:Math.PI/2,mat});
  for(const dir of [-1,1]){
    ring(dir*.415,4.68,.083,iron,160,8);
    ring(dir*.303,4.73,.029,brass);
    ring(dir*.45,4.757,.017,brass);
    ring(dir*4.54,.91,.086,iron,48);
    ring(dir*4.62,.89,.032,brass,48);
    const rx=dir<0?Math.PI:0;
    for(const [dy,rTop,rBot,h,mat] of [
      [4.52,.62,.34,.26,coal],[4.66,.47,.62,.081,brass],[4.77,.27,.46,.16,iron],
      [4.901,.28,.32,.094,brass],[5.16,.135,.29,.45,iron],[5.42,.16,.19,.09,brass],
      [5.82,0,.139,.81,iron]
    ])b.addCylinder({y:4.5+dir*dy,rTop,rBot,h,segs:12,rx,mat});
  }
  for(let i=0;i<16;i++){
    const a=2*Math.PI*i/16,ca=Math.cos(a),sa=Math.sin(a);
    const pos=(r,y=0,d=0)=>({x:r*ca-d*sa,y:4.5+y,z:r*sa+d*ca});
    const pt=(r,y,d=0)=>[r*ca-d*sa,4.5+y,r*sa+d*ca];
    // Tapered clamps with a recessed luminous eye, bound by bronze cuffs.
    b.addCylinder({...pos(4.69),rTop:.123,rBot:.123,h:.99,segs:8,mat:brass});
    b.addOctahedron({...pos(4.82),r:.34,sy:1.75,mat:iron});
    b.addOctahedron({...pos(5.),r:.174,sy:1.82,mat:brass});
    b.addOctahedron({...pos(5.061),r:.128,sy:1.72,mat:coal});
    b.addOctahedron({...pos(5.1),r:.098,sy:1.64,mat:seam});
    for(const dir of [-1,1]){
      const rx=dir<0?Math.PI:0;
      for(const [y,rBot,rTop,h,mat] of [
        [.314,.146,.151,.078,iron],[.43,.178,.174,.051,brass],[.507,.165,.099,.098,coal]
      ])b.addCylinder({...pos(4.69,dir*y),rTop,rBot,h,segs:8,rx,mat});
      if(i%2!==0)continue;
      // Taper both the width and thickness so a blade seen edge-on still
      // ends in a point. The outer ridge follows the curve of the barb.
      let base;
      for(const [h,r,w,t] of [[.25,4.81,.128,.081],[.51,4.93,.115,.126],[.75,4.98,.088,.085],[1.02,4.964,.045,.045]]){
        const y=dir*h;
        const next=[pt(r+w,y),pt(r,y,t),pt(r-w,y),pt(r,y,-t)];
        if(base)for(let k=0;k<4;k++){
          const j=(k+1)%4;
          b._pushQuad(base[k],base[j],next[j],next[k],k===0?brass:iron);
        }
        base=next;
      }
      const tip=pt(4.828,dir*1.49);
      for(let k=0;k<4;k++)b._pushTri(base[k],base[(k+1)%4],tip,k===0?brass:iron);
      b.addTube([pt(.91,dir*4.54,.31),pt(.43,dir*4.58,.11)],.059,6,brass);
      // Twisting longitudinal ribs each have a separate copper inlay.
      const rail=[],trim=[];
      for(let k=0;k<=32;k++){
        const t=k/32,ang=a+t*.38,r=4.68*Math.cos(t*1.38);
        const y=4.5+dir*4.62*Math.sin(t*1.38);
        rail.push([r*Math.cos(ang),y,r*Math.sin(ang)]);
        trim.push([(r+.064)*Math.cos(ang),y+dir*.06*t,(r+.064)*Math.sin(ang)]);
      }
      b.addTube(rail,.072,7,iron);
      b.addTube(trim,.022,5,brass);
    }
  }
  return b.finish();
}

// Исторический изгиб Кхейидес. Для одной переправы совмещаем её с
// южным коленом. Для нескольких порядок береговых точек задаёт проект.
const historic = [
  [-36,-15,-24],[-17,-14,-19],[-6,-14,2],
  [24,-12,9],[34,-11,26],[58,-12,37]
];

export const isRiverPoint = n => n.origin === 10 || n.modelVariant === "river";

export function riverCourse(nodes) {
  const anchors = nodes.filter(isRiverPoint);
  let knots = historic;
  if (anchors.length === 1) {
    const {x,y,z} = anchors[0];
    const side = x < 0 ? -1 : 1;
    const facing = z < 0 ? -1 : 1;
    knots = historic.map(([u,h,v])=>[x+side*(u-34),y+h+8,z+facing*(v-26)]);
  } else if (anchors.length > 1) {
    knots = anchors.map(n=>[n.x,n.y-3,n.z]);
    const tip = (a,b) => {
      const len = Math.hypot(a[0]-b[0],a[2]-b[2]) || 1;
      return [a[0]+(a[0]-b[0])*15/len,a[1]-.5,a[2]+(a[2]-b[2])*15/len];
    };
    knots = [tip(knots[0],knots[1]),...knots,tip(knots.at(-1),knots.at(-2))];
  }
  const pts=[];
  const samples = Math.min(256,Math.max(60,(knots.length-1)*12));
  for (let i=0;i<=samples;i++) {
    const u=i/samples*(knots.length-1), k=Math.min(knots.length-2,Math.floor(u));
    const a=knots[Math.max(0,k-1)], b=knots[k], c=knots[k+1], e=knots[Math.min(knots.length-1,k+2)];
    const t=u-k;
    const point=b.map((v,j)=>.5*(2*v+(c[j]-a[j])*t+(2*a[j]-5*v+4*c[j]-e[j])*t*t+
        (-a[j]+3*v-3*c[j]+e[j])*t*t*t));
    const prev=pts.at(-1);
    if(!prev || Math.hypot(...point.map((v,j)=>v-prev[j]))>.02) pts.push(point);
  }
  return pts;
}

export function buildCityAqueduct(nodes) {
  const pts=riverCourse(nodes);
  const b=new DioramaMeshBuilder();
  // Водная поверхность, обсидиановый желоб и две поднятые набережные.
  b.addTube(pts.map(([x,y,z])=>[x,y-.32,z]),.61,8,iron);
  b.addTube(pts,.48,8,water);
  for (const dir of [-1,1]) {
    const edge = pts.map(([x,y,z],i)=>{
      const a=pts[Math.max(0,i-1)],c=pts[Math.min(pts.length-1,i+1)];
      const dx=c[0]-a[0], dz=c[2]-a[2], k=.54*dir/(Math.hypot(dx,dz)||1);
      return [x+dz*k,y+.23,z-dx*k];
    });
    b.addTube(edge,.16,5,iron);
    b.addTube(edge.map(([x,y,z])=>[x,y+.15,z]),.041,4,brass);
    for(let i=0;i<edge.length;i++) {
      if(i%6 && i!==edge.length-1) continue;
      const [x,y,z] = edge[i];
      const p=pts[i], dx=x-p[0], dz=z-p[2];
      const spire = i%18 ? .61 : 1.94;
      b.addCylinder({x,y,z,h:1.18,segs:6,rBot:.33,rTop:.22,mat:iron});
      b.addCone({x,y:y+.56+spire/2,z,h:spire,segs:6,r:.21,mat:iron});
      b.addCylinder({x,y:y+.54,z,h:.08,segs:6,rTop:.24,rBot:.24,mat:brass});
      b.addTube([[x,y,z],[x+dx*.42,y-1.6,z+dz*.42],[x-dx,y-3,z-dz]],.155,4,iron);
      b.addCone({x:p[0],y:y-3.68,z:p[2],h:1.7,r:.44,segs:5,rx:Math.PI,mat:iron});
      if(!i || i===edge.length-1 || i%18===0) {
        b.addTube([[x,y,z],[x+dx*.63,y-.46,z+dz*.63],[x+dx,y-1.55,z+dz]],.34,6,brass);
        b.addCone({x:x+dx,y:y-3.13,z:z+dz,r:.26,h:3.26,segs:5,rx:Math.PI,mat:glimmer});
      }
    }
  }
  return b.finish();
}
