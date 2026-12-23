import { iron, black, steel, brass, gold, sides, PI, cos, sin } from "./form.mjs";
import { wire } from "./filigree.mjs";

// A peaked band swept along a path. Each p(t,u,z) is a local coordinate
// system with t the distance along the band, u its width and z the relief.
export function ridge(b,p,steps,base=iron,edge=b.trim) {
  const count=b.fine ? steps : Math.min(steps,3);
  const section=b.fine ? [[-1,0],[-.81,.42],[.06,1],[.81,.42],[1,0]] : [[-1,0],[.06,1],[1,0]];
  let left=section.map(([u,z])=>p(0,u,z));
  for(let i=1;i<=count;i++) {
    const right=section.map(([u,z])=>p(i/count,u,z));
    for(let j=1;j<section.length;j++) {
      const mat=b.fine && (j===1||j===4) ? edge : base;
      b.face(mat,left[j-1],left[j],right[j],right[j-1]);
    }
    left=right;
  }
}

// A die struck ceremonial mask. Hollow eye sockets sit underneath the brow
// plates and a narrow rib separates the split mandibles.
export function mask(b,frame,w,h,coat=steel,gem=b.light) {
  const p=(u,v,z)=>frame(u*w,v*h,z*w);
  const crown=p(0,.91,.042), brow=p(0,.553,.286), jaw=p(0,.032,.119);
  for(const s of sides) {
    const temple=p(.46*s,.66,.011), cheek=p(.336*s,.287,.06);
    b.face(coat,crown,temple,brow);
    b.face(black,temple,cheek,jaw,brow);
    if(!b.fine)continue;
    const lens=t=>p(s*(.055+.285*t),.464+.119*t,.245-.171*t);
    b.line(lens(0),lens(1),w*.026,gem,w*.011);
    ridge(b,(t,u,z)=>p(s*(.018+.431*t),.541+.117*t+u*.046,.3-.235*t+z*.038),4,coat,brass);
    ridge(b,(t,u,z)=>p(s*(.028+.195*t+.041*sin(t*PI)+u*.077*t),.041+.361*t,.164+.056*t+z*.075),4,coat,brass);
    ridge(b,(t,u,z)=>p(s*(.35+.068*t+.061*sin(t*PI)+u*(.083-.081*t)),.492+.5*t,.082+z*.128),5,iron,steel);
    wire(b,t=>p(s*(.25-.233*t),.693+.238*t,.146-.058*t),w*.018,brass,5,w*.006);
  }
  if(!b.fine)return;
  b.line(jaw,brow,w*.016,brass,w*.042);
  b.line(brow,crown,w*.038,gold,w*.005);
  b.jewel(...p(0,.716,.227),w*.069,h*.214,b.trim);
  b.jewel(...p(0,.719,.284),w*.038,h*.161,gem);
}

// Concentric slices of plated metal, attached to any flat frame.
export function boss(b,p,r,edge=brass,gem=black,n=9) {
  const at=(a,u,z)=>p(cos(a)*u*r,sin(a)*u*r,z*r);
  const bands=[[1,0],[.84,.182],[.62,.208],[.56,.156],[.27,.434]];
  for(let i=0;i<n;i++) {
    const a=2*PI*i/n,e=2*PI*(i+1)/n;
    for(let j=1;j<bands.length;j++) {
      const m=j===1?iron:j===2?edge:j===3?black:gem;
      b.face(m,at(a,...bands[j-1]),at(e,...bands[j-1]),at(e,...bands[j]),at(a,...bands[j]));
    }
    b.face(gem,at(a,...bands[4]),at(e,...bands[4]),p(0,0,r*.456));
  }
}
