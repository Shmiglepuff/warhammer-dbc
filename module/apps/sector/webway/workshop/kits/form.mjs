// Small indexed surfaces for the district editor. Faces are flat for dressed stone,
// continuous along wrought rails. No per-object texture or scene data is retained.
import { shadeMetal } from "./visibility.mjs";
import { chamfer, rolledProfile } from "./metalwork.mjs";
import { DioramaMeshBuilder, DIORAMA_VERT_STRIDE as STRIDE } from "../../webway-diorama-meshes.mjs";
const metal = (r, g, b, mt = 1, em = 0) => ({ col: [r, g, b], mt, em });
export const iron = metal(0.215, 0.247, 0.277),
  black = metal(0.091, 0.109, 0.137),
  steel = metal(0.38, 0.41, 0.429),
  slate = metal(0.164, 0.176, 0.201, 3),
  brass = metal(0.439, 0.275, 0.153),
  gold = metal(0.592, 0.418, 0.22),
  bone = metal(0.579, 0.493, 0.385, 2),
  wood = metal(0.25, 0.173, 0.123, 3),
  red = metal(0.267, 0.069, 0.081, 2),
  green = metal(0.095, 0.217, 0.216),
  wine = metal(0.169, 0.063, 0.078),
  ash = metal(0.345, 0.339, 0.319, 3),
  window = metal(0.936, 0.485, 0.194, 5, 0.82),
  blood = metal(0.736, 0.129, 0.072, 5, 0.65),
  cold = metal(0.27, 0.625, 0.573, 5, 0.62),
  violet = metal(0.397, 0.311, 0.543, 5, 0.53),
  glass = metal(0.156, 0.333, 0.32, 4, 0.09),
  white = metal(0.785, 0.716, 0.537, 5, 0.43);
export const { PI, sin, cos } = Math,
  TAU = 2 * PI,
  sides = [-1, 1];
export const radial = (n, f, start = 0) => {
  for (let i = 0; i < n; i++) f(start + (i * TAU) / n, i);
};
export const row = (n, f) => {
  for (let i = 0; i < n; i++) f((i + 0.5) / n - 0.5, i);
};
export const polar = (a, r, y, x = 0, z = 0) => [x + sin(a) * r, y, z + cos(a) * r];
export const mix = (p, q, t) => p.map((v, i) => v * (1 - t) + q[i] * t);
export const add = (p, q) => p.map((v, i) => v + q[i]);
const sub = (p, q) => p.map((v, i) => v - q[i]);
const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];
const unit = (p) => {
  const n = Math.hypot(...p);
  return n < 1e-10 ? null : p.map((v) => v / n);
};
const tilt = (x, y, z, a = 0) => [x * cos(a) + z * sin(a), y, z * cos(a) - x * sin(a)];
export class Form extends DioramaMeshBuilder {
  constructor({ item, key, variant }, fine = false) {
    super();
    this.fine = fine;
    this.w = item.width;
    this.h = item.height;
    this.d = item.depth;
    this.k = key;
    this.v = variant;
    this.trim = [brass, steel, gold, iron, bone, brass, green, wine][variant % 8];
    this.light = [window, window, blood, cold, window, violet, white, blood][variant % 8];
  }
  vertex(p, n, m) {
    const idx = this.verts.length / STRIDE;
    const shade = m.mt === 5 ? 1 : 0.92 + 0.075 * n[1] + 0.034 * sin(p[0] * 2.7 + p[2] * 1.3 + p[1] * 3.2);
    this.verts.push(...p, ...n, m.col[0] * shade, m.col[1] * shade, m.col[2] * shade, m.em, m.mt);
    return idx;
  }
  face(m, a, b, c, d) {
    const n = unit(cross(sub(b, a), sub(c, a)));
    if (!n) {
      if (d) this.face(m, a, c, d);
      return;
    }
    const start = this.vertex(a, n, m);
    this.vertex(b, n, m);
    this.vertex(c, n, m);
    this.idx.push(start, start + 1, start + 2);
    if (d && unit(cross(sub(c, a), sub(d, a)))) this.idx.push(start, start + 2, this.vertex(d, n, m));
  }
  _pushQuad(a, b, c, d, m) {
    this.face(m, a, b, c, d);
  }
  _pushTri(a, b, c, m) {
    this.face(m, a, b, c);
  }
  box(x, y, z, w, h, d, m = iron, a = 0, rx = 0, rz = 0) {
    if (this.fine && m.mt !== 5 && Math.min(w,h,d) > .017) return chamfer(this,x,y,z,w,h,d,m,a,rx,rz);
    this.addBox({ x, y, z, sx: w, sy: h, sz: d, mat: m, ry: a, rx, rz });
  }
  // Extrude the table of (height, radius, incoming material) in ascending order.
  turn(x, y, z, levels, m = iron, n = 8, depth = 1, angle = 0, cap = true) {
    if (this.fine && n >= 7 && (levels.length <= 3 || ["barrel","lamp","brazier","pump","engine","crane","fountain","pipe"].includes(this.k))) {
      if (n >= 8) n *= 2;
      levels = rolledProfile(levels);
    }
    // Keep architectural facets on polygonal piers. Round turned metal along
    // the circumference only, with distinct normals across each lathed lip.
    if(this.fine && n>=12 && this.k!=="colossus" && this.k!=="citizen") {
      const axes=Array.from({length:n},(_,i)=>[sin(angle+i*TAU/n),cos(angle+i*TAU/n)]);
      const ring=(r,h,mat,dh,dr)=>{
        const ids=[];
        for(const [u,v] of axes){
          const normal=unit([dh*u,-dr,dh*v/depth]);
          ids.push(this.vertex([x+r*u,y+h,z+r*v*depth],normal,mat));
        }
        return ids;
      };
      for(let i=1;i<levels.length;i++){
        const [h0,r0]=levels[i-1],[h1,r1,mat=m]=levels[i];
        const dy=h1-h0,dr=r1-r0;
        if(!dy&&!dr || !r0&&!r1)continue;
        const a=ring(r0,h0,mat,dy,dr),b=ring(r1,h1,mat,dy,dr);
        for(let l=0;l<n;l++){
          const j=(l+1)%n;
          if(r0)this.idx.push(a[l],a[j],b[j]);
          if(r1)this.idx.push(a[l],b[j],b[l]);
        }
      }
      if(cap)for(const top of [false,true]){
        const [h,r,mat=m]=top?levels.at(-1):levels[0];
        if(!(r>0))continue;
        const sign=top?1:-1;
        const a=ring(r,h,mat,0,-sign),center=this.vertex([x,y+h,z],[0,sign,0],mat);
        for(let l=0;l<n;l++)this.idx.push(center,a[l],a[(l+sign+n)%n]);
      }
      return;
    }
    let prev;
    for (let i = 0; i < levels.length; i++) {
      const [dy, r, mat = m] = levels[i];
      const ring = [];
      radial(n, (a) => ring.push([x + r * sin(a), y + dy, z + r * depth * cos(a)]), angle);
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n;
        if (prev) this.face(mat, prev[k], prev[j], ring[j], ring[k]);
        if (cap && r > 0 && (i === 0 || i === levels.length - 1)) {
          if (i === 0) this.face(mat, [x, y + dy, z], ring[j], ring[k]);
          else this.face(mat, [x, y + dy, z], ring[k], ring[j]);
        }
      }
      prev = ring;
    }
  }
  drum(x, y, z, r, h, m = iron, n = 8, top = r, depth = 1) {
    this.turn(
      x,
      y,
      z,
      [
        [0, r],
        [h, top]
      ],
      m,
      n,
      depth
    );
  }
  jewel(x, y, z, r, h, m = window, depth = 1) {
    this.turn(
      x,
      y,
      z,
      [
        [-h / 2, 0],
        [0, r],
        [h / 2, 0]
      ],
      m,
      5,
      depth
    );
  }
  // Transport the orthogonal frame around bends instead of resetting at verticals.
  pipe(points, r, m = iron, n = 4, end = r) {
    if (this.fine && r>.033 && n<=6) n+=2;
    // The local normal of a tapered cable also has an axial component.
    let slope=0;
    if(this.fine && end!==r){
      let length=0;
      for(let j=1;j<points.length;j++)length+=Math.hypot(...sub(points[j],points[j-1]));
      if(length>1e-6)slope=(r-end)/length;
    }
    const caps=this.fine && this.k!=="colossus" && this.k!=="citizen" && Math.max(r,end)>.059 &&
      Math.hypot(...sub(points[0],points.at(-1)))>1e-4;
    let prev = null,
      normal;
    for (let i = 0; i < points.length; i++) {
      const p = points[i],
        t = i / (points.length - 1);
      const T = unit(sub(points[Math.min(i + 1, points.length - 1)], points[Math.max(0, i - 1)]));
      if (!T) continue;
      const B = (normal && unit(cross(T, normal))) || unit(cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
      normal = cross(B, T);
      const size = Math.max(0.001, r * (1 - t) + end * t),
        start = this.verts.length / STRIDE;
      radial(n, (a) => {
        const N = normal.map((v, k) => v * cos(a) + B[k] * sin(a));
        this.vertex(
          p.map((v, k) => v + N[k] * size),
          slope?unit(N.map((v,k)=>v+T[k]*slope)):N,
          m
        );
      });
      if (prev !== null)
        for (let k = 0; k < n; k++) {
          const j = (k + 1) % n;
          this.idx.push(prev + k, prev + j, start + j, prev + k, start + j, start + k);
        }
      if(caps && (i===0||i===points.length-1) && size>.019){
        const outward=T.map(v=>i?v:-v);
        const center=this.vertex(p,outward,m);
        for(let j=0;j<n;j++){
          const q=(start+j)*STRIDE;
          this.vertex(this.verts.slice(q,q+3),outward,m);
        }
        for(let j=0;j<n;j++){
          const a=center+1+j,b=center+1+(j+1)%n;
          this.idx.push(center,i?a:b,i?b:a);
        }
      }
      prev = start;
    }
  }
  line(a, b, r, m = iron, end = r, n = 4) {
    this.pipe([a, b], r, m, n, end);
  }
  curve(f, r, m = iron, count = 7, end = r, n = 4) {
    this.pipe(
      Array.from({ length: (this.fine ? count*2 : count) + 1 }, (_, i) => f(i / (this.fine ? count*2 : count))),
      r,
      m,
      n,
      end
    );
  }
  hoop(x, y, z, r, t, m = brass, vertical = false, n = 14, depth = 1) {
    this.curve(
      (u) => [
        x + sin(u * TAU) * r,
        y + (vertical ? cos(u * TAU) * r * depth : 0),
        z + (vertical ? 0 : cos(u * TAU) * r * depth)
      ],
      t,
      m,
      n
    );
  }
  // Chamfered armour, inset with vertical light slits and an overhanging cornice.
  lantern(x, y, z, r, h, m = this.light) {
    if (this.fine) {
      // Blackened tracery keeps the glass legible even in direct light.
      const panes = { ...m, col: m.col.map((v,i)=>v*[.89,.71,.64][i]), em:m.em*.86 };
      const legs = 6;
      this.turn(x, y, z, [
        [0,r*.69],[h*.065,r,brass],[h*.11,r,black],[h*.16,r*.74,steel],
        [h*.22,r*.76,brass],[h*.67,r*.76,panes],[h*.72,r*.99,black],
        [h*.76,r,brass],[h*.8,r*.89,iron],[h*.91,r*.33,black],[h*.937,r*.31,brass],[h,0,steel]
      ],iron,legs);
      radial(legs, a=>{
        const pt=(t,s,u=0)=>polar(a+u,r*s,y+t*h,x,z);
        this.pipe([pt(.09,1),pt(.22,.848),pt(.68,.864),pt(.753,1.02),pt(.936,.315)],r*.079,black,4,r*.048);
        for(const s of sides) this.line(pt(.458,.813),pt(.666,.755,s*PI/6),r*.039,brass,r*.029);
      });
      return;
    }
    this.turn(
      x,
      y,
      z,
      [
        [0, r],
        [h * 0.18, r * 0.82, brass],
        [h * 0.74, r * 0.84, m],
        [h * 0.81, r, iron],
        [h, 0, black]
      ],
      iron,
      5
    );
  }
  blade(x, y, z, w, h, m = iron, a = 0, depth = 0.1) {
    const pt = (s, t, l = 0) => add([x, y, z], tilt(s * w, t * h, l * depth, a));
    if(this.fine && Math.abs(w)>.12 && Math.abs(h)>.28 && depth>.009){
      // A concave back, a polished cutting edge and a chased central rib.
      const section=(t,u,side)=>{
        const rib=.29+.29*sin(PI*t)-.29*t;
        const width=(.36+.64*sin(PI*(.11+.87*t)))*Math.pow(1-t,.56);
        const mid=rib-.19*(1-t);
        return pt(mid+width*u,t,side*(1.17-.96*Math.abs(u)*1.71)*Math.pow(1-t,.52));
      };
      const bands=[-.46,-.318,-.077,.018,.411,.56];
      const mats=[iron,m,this.trim,m,steel];
      for(const s of sides){
        for(let i=0;i<9;i++){
          const v=i/9,r=(i+1)/9;
          for(let j=0;j<bands.length-1;j++){
            const l=bands[j],u=bands[j+1];
            const quad=[section(v,l,s),section(v,u,s),section(r,u,s),section(r,l,s)];
            this.face(mats[j],...(s*w*h<0?quad.reverse():quad));
          }
          const side=s<0?bands[0]:bands.at(-1);
          this.face(s<0?black:steel,section(v,side,1),section(r,side,1),section(r,side,-1),section(v,side,-1));
        }
      }
      return;
    }
    const profile = [
      [0, 0],
      [0.5, 0.14],
      [0.83, 0.41],
      [0.69, 0.67],
      [0, 1],
      [-0.08, 0.12]
    ];
    if (w < 0) profile.reverse();
    const front = profile.map(([u, v]) => pt(u, v, 0.5)),
      back = profile.map(([u, v]) => pt(u, v, -0.5));
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      this.face(i === 2 ? this.trim : m, back[i], back[j], front[j], front[i]);
      this.face(m, front[i], front[j], pt(0.29, 0.38, 1.3));
      this.face(black, back[j], back[i], pt(0.29, 0.38, -1.3));
    }
  }
  cloth(x, y, z, w, h, m, a = 0) {
    if(this.fine){
      const point=(u,t,off=0)=>{
        const hem=1-.18*Math.abs(2*u-1);
        const fold=sin(u*6*PI+t*.83)*(.027+.024*t)+.014*sin(u*13*PI-t*1.1);
        const sway=.069*sin(7*u+t)*t+fold*(1-(1-t)**3);
        return add([x,y,z],tilt(w*(u-.5),-t*h*hem,w*(sway+off),a));
      };
      const woven={...m,mt:2.33};
      const cols=18,rows=7;
      for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
        const l=i/cols,r=(i+1)/cols,u=j/rows,v=(j+1)/rows;
        this.face(!i||i===cols-1?brass:woven,point(l,u),point(l,v),point(r,v),point(r,u));
      }
      this.line(point(0,0),point(1,0),w*.04,brass,w*.04,8);
      for(const u of [.035,.965]){
        this.curve(t=>point(u,t,.003),w*.008,gold,5);
        this.line(point(u,1),add(point(u,1),[0,-h*.056,0]),w*.015,brass,w*.006);
      }
      this.curve(t=>point(t,.958,.005),w*.008,gold,9);
      for(const s of sides){
        this.curve(t=>point(.5+s*.22*sin(PI*t)*(1-t*.37),.14+t*.49,.012),w*.012,gold,9,w*.004);
      }
      const mid=point(.5,.36,.033);
      this.jewel(...mid,w*.057,h*.26,brass,.58);
      return;
    }
    const pt = (u, v) =>
      add([x, y, z], tilt(w * (u - 0.5), -v * h * (1 - 0.18 * Math.abs(2 * u - 1)), 0.092 * w * sin(7 * u + v) * v, a));
    for (let i = 0; i < 6; i++) {
      const u = i / 6,
        r = (i + 1) / 6;
      this.face(i === 0 || i === 5 ? brass : m, pt(u, 0), pt(u, 1), pt(r, 1), pt(r, 0));
    }
    this.line(pt(0, 0), pt(1, 0), 0.04 * w, brass);
    const mid = pt(0.5, 0.4);
    this.jewel(...mid, w * 0.093, h * 0.31, brass);
  }
  arch(x, y, z, w, h, m = iron, thickness = 0.11) {
    if(this.fine && w>.49 && h>.39){
      for(const s of sides){
        const edge=(t,f,offset)=>[x+s*.5*w*f*(1-t*t),y+h*(.48+.52*t),z+offset];
        this.line([x+s*.5*w,y,z],edge(0,1,0),thickness*1.08,m,thickness,8);
        this.curve(t=>edge(t,1,0),thickness,m,6,thickness*.57,6);
        for(const f of [.92,1.05]){
          this.curve(t=>edge(t,f,.87*thickness*(1-.41*t)),thickness*.21,f<1?brass:steel,5,thickness*.14);
        }
        for(const t of [.09,.455]){
          this.drum(x+s*.5*w,y+h*t,z,thickness*1.33,Math.min(thickness*.54,h*.06),brass,6);
        }
      }
      return;
    }
    for (const s of sides) {
      this.pipe(
        [
          [x + (s * w) / 2, y, z],
          [x + (s * w) / 2, y + h * 0.54, z],
          [x + s * w * 0.42, y + h * 0.72, z],
          [x + s * w * 0.25, y + h * 0.85, z],
          [x, y + h, z]
        ],
        thickness,
        m,
        5,
        thickness * 0.64
      );
    }
  }
  // Exact bounds simplify snapping, picking and placement even for asymmetric pieces.
  finish() {
    const lo = [Infinity, Infinity, Infinity],
      hi = lo.map((v) => -v);
    for (let i = 0; i < this.verts.length; i += STRIDE)
      for (let j = 0; j < 3; j++) {
        const c = this.verts[i + j];
        lo[j] = Math.min(lo[j], c);
        hi[j] = Math.max(hi[j], c);
      }
    const size = [this.w, this.h, this.d],
      scale = size.map((v, j) => v / (hi[j] - lo[j]));
    for (let i = 0; i < this.verts.length; i += STRIDE) {
      let mag = 0;
      for (let j = 0; j < 3; j++) {
        this.verts[i + j] = (this.verts[i + j] - lo[j]) * scale[j] - (j === 1 ? 0 : size[j] / 2);
        this.verts[i + 3 + j] /= scale[j];
        mag += this.verts[i + 3 + j] ** 2;
      }
      mag = Math.sqrt(mag);
      for (let j = 3; j < 6; j++) this.verts[i + j] /= mag;
    }
    const mesh = super.finish();
    return this.fine ? shadeMetal(mesh, STRIDE) : mesh;
  }
}
