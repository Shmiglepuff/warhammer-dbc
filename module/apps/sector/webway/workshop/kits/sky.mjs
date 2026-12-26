import { deckProfiles } from "../gravity.mjs";
import { suspendedKits, inhabitedSpire } from "./suspended.mjs";
import { black, iron, slate, brass, gold, steel, cold, violet, blood, window, radial, polar, mix, sides, sin, cos, TAU } from "./form.mjs";

// A load-bearing keel and separate field coils below the inhabited surface.
// All coordinates stay inside the polygon, so Form.finish preserves its rim.
function raft(b) {
  const {rim}=deckProfiles.get(b.v?"plaza-grav-"+(b.v+1):"plaza-grav");
  const glow=[cold,violet,window,blood][b.v], trim=[brass,steel,gold,brass][b.v];
  const sections=[
    [2.4,2.1,black],[3.5,4,iron],[4,4.2,trim],[4.3,4,glow],[4.7,6,black],
    [6.8,11,slate],[7.3,11.3,iron],[8.3,14,black],[8.75,14.4,trim],
    [9.15,14.4,glow],[9.2,14.4,black],[9.9,15.7,iron],[10.2,15.7,trim],
    [10.4,15.45,black],[11.3,15.45,slate],[11.7,16,iron],[12,16,trim],
    [12,15.58,iron],[12,15.4,trim],[12,14.68,black],[12,14.36,glow],
    [12,13.68,slate],[12,13.56,trim],[12,7.1,b.v%2?slate:iron],[12,7,brass],[12,4,slate],[12,3.8,trim]
  ];
  for (let i=0;i<rim.length;i++) {
    const p=rim[i],q=rim[(i+1)%rim.length];
    const point=([x,z],[y,r])=>[x*r,y,z*r];
    for(let j=1;j<sections.length;j++){
      const lo=sections[j-1],hi=sections[j];
      b.face(hi[2],point(p,lo),point(q,lo),point(q,hi),point(p,hi));
    }
    b.face(black,[0,12,0],point(p,sections.at(-1)),point(q,sections.at(-1)));
    b.face(black,[0,2.4,0],point(q,sections[0]),point(p,sections[0]));
    const count=Math.max(1,Math.round(4*Math.hypot(p[0]-q[0],p[1]-q[1])));
    for(let k=0;k<count;k++){
      const pt=(t,r,y)=>point(mix(p,q,t),[y,r]);
      const t=(k+.5)/count;
      b.face(k%2?iron:slate,pt(k/count,15.54,10.43),pt((k+.96)/count,15.54,10.43),
        pt((k+.86)/count,15.54,11.27),pt((k+.1)/count,15.54,11.27));
      b.line(pt(t,14.05,8.52),pt(t,8,2.52+(k%2)*2),.49,black,.026);
      b.line(pt(t,14.16,8.42),pt(t,8.25,2.74+(k%2)*2),.125,trim,.02);
      b.line(pt(t,14.97,9.32),pt(t,15.58,10.09),.14,trim,.12);
      if(b.fine){
        b.line(pt(t,15.57,10.65),pt(t,15.57,11.08),.068,glow);
        b.line(pt(t,10.75,6.42),pt(t,4.85,4.12),.22,trim,.075);
      }
    }
    if(b.fine){
      b.line(point(p,[11.992,7.15]),point(p,[11.992,13.56]),.036,black);
      for(const f of [.18,.5,.82])b.jewel(...point(mix(p,q,f),[12,14.88]),.135,.038,trim);
    }
  }
  // Radial inlays lie flush with the deck. Four different vane patterns
  // follow the platform, giving the GM a visible centre and compass axes.
  const teeth=[12,7,8,4][b.v];
  radial(teeth,(a,i)=>{
    const y=12.012;
    const at=(d,r)=>polar(a+d*TAU/teeth,r,y);
    const far=i%2?7.4:10.45;
    b.face(black,at(-.44,4.2),at(0,far+.92),at(.44,4.2),at(0,2.38));
    const facet=(d,r)=>polar(a+d*TAU/teeth,r,y+.012);
    b.face(trim,facet(-.28,4.15),facet(0,far),facet(.28,4.15),facet(0,3.57));
    b.face(glow,polar(a-.069,3.85,y+.022),polar(a,far-.55,y+.022),polar(a+.069,3.85,y+.022));
    if(b.fine)b.line(at(.5,7.24),at(.5,11.58),.038,black);
  });
  for(const [r,t,mat] of [[2.3,.07,trim],[2.12,.052,glow],[1.68,.083,trim]]){
    b.hoop(0,12,0,r,t,mat,false,32);
  }
  b.jewel(0,12,0,1.02,.08,glow);
  b.turn(0,0,0,[[0,0],[1.3,1.66,glow],[1.6,1.8,trim],[2.5,1.6,black],[2.65,2.28,trim]],iron,12);
  for(const [y,r] of [[1.8,3.7],[2.6,5.25],[3.45,6.5]]){
    b.hoop(0,y,0,r,.19,black,false,24);
    b.hoop(0,y-.08,0,r+.12,.105,glow,false,24);
  }
}

// A curved, tapered tower with an armoured spine, galleries, window
// ribbons and narrow tracery. The path controls the outer silhouette.
function needle(b,path,width,light,trim,twist=0) {
  const steps=b.fine?24:12, facets=8;
  const point=(t,i,r=1)=>{
    const [x,y,z]=path(t),a=i*TAU/facets+twist*t;
    const w=width*(1-t)*(.93+.36*sin(Math.PI*t))*r;
    return [x+sin(a)*w,y,z+cos(a)*w*.77];
  };
  for(let i=0;i<facets;i++){
    const hull=i%2?black:iron;
    for(let j=0;j<steps;j++){
      const t=j/steps,u=(j+1)/steps;
      b.face(hull,point(t,i),point(t,i+1),point(u,i+1),point(u,i));
    }
    b.curve(t=>point(t,i,1.024),width*(i%2?.043:.069),i%2?steel:trim,steps,.006);
    for(let j=1;j<=7;j++){
      const t=j*.09,u=t+.058;
      for(let k=0;k<(b.fine?3:1);k++){
        const left=b.fine?.14+k*.26:.24,right=left+(b.fine?.145:.48);
        b.face((j+2*i)%5?light:brass,point(t,i+left),point(t,i+right),
          point(u,i+right-.065),point(u,i+left+.065));
      }
    }
  }
  for(const t of [.18,.405,.62]){
    const [x,y,z]=path(t),w=width*(1-t)*1.62;
    b.turn(x,y,z,[[0,w*.55],[.55,w,black],[.67,w,trim],[.78,w*.9,iron],[.84,w*.86,light]],iron,8,.81,t*twist);
    if(b.fine)radial(8,a=>b.line(polar(a,w*.81,y+.75,x,z),polar(a,w*.96,y+1.5,x,z),.075,trim,.008));
  }
}
function spire(b) {
  if(b.v>=5)return inhabitedSpire(b);
  const glow=[cold,blood,violet,window,cold][b.v],trim=[steel,brass,steel,gold,brass][b.v];
  b.turn(0,0,0,[[0,5],[.42,5,trim],[.61,4.7],[1.6,4.2,black],[1.88,4.21,glow],[2.12,4.55,trim],[4,3.42,slate],[5,3.35,iron]],iron,12);
  radial(12,(a,i)=>{
    const r=i%2?4.7:5;
    b.line(polar(a,r,.5),polar(a,3.3,5.5),.34,black,.22);
    b.line(polar(a,r,.5),polar(a,r+.5,4+i%3),.25,trim,.015);
    if(b.fine)b.lantern(...polar(a,4.32,2.4),.15,.84,glow);
  });
  const stem=(path,r,twist)=>needle(b,path,r,glow,trim,twist);
  switch(b.v){
    case 0: // swept sickle
      stem(t=>[-3.4*sin(t*3.48)+3.8*t*t,3+31*t,0],3.64,-.6);
      stem(t=>[2.2+1.72*sin(t*3.8),3+16*t,1],1.53,.32);
      break;
    case 1: // two talons surrounding a levitating lens
      for(const s of sides)stem(t=>[s*(1.71+2.25*sin(t*3.8)),3+30*t,0],2.08,.22*s);
      b.hoop(0,18,0,2.33,.18,trim,true,24);
      b.jewel(0,18,0,1.23,4,glow);
      break;
    case 2: // interlocked blades
      radial(3,a=>stem(t=>polar(a+t*4.8,2.87*(1-t*t),3+30*t),1.83,4.8));
      break;
    case 3: // tiered crown
      stem(t=>[0,3+31*t,0],3.2,.3);
      radial(6,(a,i)=>stem(t=>polar(a,2.6+2.4*t,2+(i%2?14:21)*t),1.33,.55));
      break;
    case 4: // narrow lantern with flying ribs
      stem(t=>[0,3+30*t,0],2.02,.52);
      radial(6,a=>{
        const arc=t=>polar(a,1+4*sin(Math.PI*t),2.6+23*t);
        b.curve(arc,.53,iron,14,.18);
        b.curve(t=>polar(a,1.59+3.68*sin(Math.PI*t),2.6+23*t),.148,trim,14,.065);
        b.line(arc(.55),polar(a,5.68,23),.41,black,.025);
      });
      b.hoop(0,15,0,5,.31,trim,false,18);
      b.hoop(0,14.54,0,5,.13,glow,false,18);
  }
}
export const skyKits={"plaza-grav":raft,"sky-spire":spire,...suspendedKits};
