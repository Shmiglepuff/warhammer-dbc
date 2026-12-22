import { iron, black, steel, brass, gold, wine, PI, TAU, sin, cos, sides, radial, polar } from "./form.mjs";

// Keep secondary wires finer than structural rails. Supply explicit samples so
// their small cross-sections do not inherit the main frame's tessellation.
export function wire(b,f,r,m,count=7,end=r,n=4) {
  const steps=Math.max(3,Math.round(count*.76));
  b.pipe(Array.from({length:steps+1},(_,i)=>f(i/steps)),r,m,Math.min(4,n),end);
}

// Local tangent, elevation, outward normal. The same stonework fits the straight
// walls of the city and the elliptical arcades of a fighting pit.
export function plane([x,y,z],a=0) {
  const c=cos(a), s=sin(a);
  return (u,v,r=0)=>[x+u*c+r*s,y+v,z+r*c-u*s];
}

// Raised double-edged blade. A peaked ridge rolls down into the sharpened tip;
// every slice is a closed, faceted cross-section with a contrasting bevel.
export function talon(b,p,w,h,bend,mat=iron,edge=steel) {
  let prev;
  for(let i=0;i<=12;i++) {
    const t=i/12, flare=Math.pow(1-t,.72)*(.32+.54*sin(PI*t))+.004;
    const x=bend*(.35*t+.65*t*t*t-.22*sin(PI*t)), y=h*t;
    const r=w*flare, z=w*.23*sin(PI*t);
    const slice=[[-1,0],[-.71,.19],[.04,.43],[.79,.15],[1,0],[.09,-.26]]
      .map(([u,v])=>p(x+r*u,y,z+r*v));
    if(prev) for(let j=0;j<6;j++){
      const k=(j+1)%6;
      b.face(j===0||j===3?edge:j>3?black:mat,prev[j],prev[k],slice[k],slice[j]);
    }
    prev=slice;
  }
}

// Recessed Gothic lancet with a deep reveal, two rolled mouldings and a narrow
// glass slit. The pointed arch is made from two curves meeting at the cusp.
export function niche(b,p,w,h,glow=b.light) {
  const r=Math.min(w*.067,h*.043);
  for(const s of sides) {
    const arch=t=>1-.17*t*t-.83*t**6;
    const rail=(t,q,z)=>p(s*w*.48*arch(t)*q,h*t,z*r);
    let a=rail(0,1,0), c=rail(0,.76,1);
    for(let i=1;i<=9;i++) {
      const t=i/9,d=rail(t,1,0),e=rail(t,.76,1);
      if(s>0) b.face(iron,a,d,e,c);
      else b.face(iron,c,e,d,a);
      a=d;c=e;
    }
    wire(b,t=>rail(t,1,.6),r*.63,b.trim,9,r*.29,5);
    wire(b,t=>rail(t,.74,1),r*.32,steel,9,r*.14);
    wire(b,t=>p(s*w*(.024+.21*sin(PI*t)**2),h*(.29+.48*t),r*.96),r*.25,brass,6,r*.09);
  }
  b.jewel(...p(0,h*.53,r*.72),w*.091,h*.41,glow,.43);
  b.line(p(-w*.5,0),p(w*.5,0),r,black,r,6);
  b.line(p(-w*.43,r,r),p(w*.43,r,r),r*.37,brass);
}

// A relief inlaid in the pavement. Broken concentric rings, lancet-shaped
// spokes, a dark recessed centre and a band of inset metal pins.
export function seal(b,x,y,z,r,n) {
  const p=(a,s,e=0)=>polar(a,r*s,y+e,x,z);
  b.turn(x,y,z,[[0,r],[.009,.99*r,brass],[.017,.94*r,iron],[.018,.31*r,black],[.029,.29*r,wine]],black,32);
  for(const k of [.31,.73,.92]) b.hoop(x,y+.022,z,r*k,.012,k===.73?b.trim:brass,false,36);
  radial(n,(a,i)=>{
    const span=PI/n;
    for(const s of sides) {
      b.curve(t=>p(a+s*span*.57*sin(PI*t)+.21*span*t,.31+.53*t,.024),.014,
        i%3?steel:b.trim,7,.005);
    }
    b.line(p(a,.34,.026),p(a+span*.23,.66,.026),.019,i%2?black:brass,.004);
    b.drum(...p(a+span,.84,.019),r*.018,.012,i%2?black:gold,6);
  });
  b.drum(x,y+.03,z,.19*r,.012,iron,14,.14*r);
}

// Alternating forged oval links hung on a shallow catenary.
export function chain(b,p,span,sag,count=9) {
  const pitch=span/count;
  for(let i=0;i<count;i++) {
    const u=(i+.5)/count;
    wire(b,t=>{
      const v=u+.67*cos(t*TAU)/count;
      const o=pitch*.36*sin(t*TAU);
      return p(span*(v-.5),-4*sag*v*(1-v)+(i%2?o:0),i%2?0:o);
    },pitch*.098,i%3?iron:brass,10);
  }
}
