// Architectural ornaments share the building origin, never a separate draw.
// p(u,t,d) in these routines follows the facade, with d pointing to the street.
import {
  black,iron,steel,brass,gold,bone,slate,green,wine,red,wood,glass,cold,blood,
  sin,cos,PI,TAU,sides,row,radial,mix,add
} from "./form.mjs";
const dark={col:[.049,.057,.066],em:0,mt:1};
const oxidized={col:[.12,.191,.197],em:0,mt:1};
const ember={col:[.85,.277,.111],em:.4,mt:5};
const fade=(x,y,t)=>x+(y-x)*t;

// Hollow, swept carapaces. A crown, two bevels and a shadowed return are
// extruded together. At a distance only the two broad planes survive.
function carapace(b,section,skin,edge) {
  const count=b.fine?12:5;
  const outline=b.fine?
    [[-1,0],[-.92,.17],[-.71,.21],[-.137,.9],[0,1.05],[.137,.9],[.71,.21],[.92,.17],[1,0],[.64,-.34],[0,-.55],[-.64,-.34]]:
    [[-1,0],[0,1],[1,0],[0,-.52]];
  const mats=b.fine?[edge,black,skin,steel,edge,skin,black,edge,iron,black,black,iron]:[skin,steel,black,iron];
  let prev;
  for(let i=0;i<=count;i++) {
    const next=outline.map(([u,z])=>section(u,i/count,z));
    if(i>0) for(let j=0;j<next.length;j++){
      const n=(j+1)%next.length;
      b.face(mats[j],prev[j],prev[n],next[n],next[j]);
    }
    prev=next;
  }
  if(!b.fine)return;
  for(const s of sides) {
    b.curve(t=>section(s*(.718-.557*sin(PI*t)),.1+.71*t,.272+.599*sin(PI*t)),.018,edge,6,.007);
    for(const t of [.18,.27,.39]) b.jewel(...section(.78*s,t,.224),.024,.084,edge);
  }
}

// A recessed rose with pointed luminous panes, patinated metal webs and
// a free-standing central boss. Its thin ribs are omitted outside close LOD.
function iris(b,x,y,z,r,petals,mat,light) {
  const q=(a,rho,d)=>[x+r*rho*sin(a),y+r*rho*cos(a),z+r*d];
  radial(petals,(a,i)=>{
    const step=PI/petals;
    const A=q(a,.188,.088),B=q(a-step*.81,.558,.043),C=q(a,.955,.008),D=q(a+step*.81,.558,.043);
    b.face(i%3===0?mat:light,A,B,C,D);
    if(!b.fine)return;
    for(const s of sides){
      const p=t=>q(a+step*s*(.81*sin(PI*t)),.174+.772*t,.105-.057*t);
      b.curve(p,.027*r,i%2?mat:steel,4,.015*r);
      b.face(dark,q(a,0,-.069),q(a+step*s,1.05,-.069),q(a,1.05,-.069));
    }
    b.jewel(...q(a,.713,.067),r*.061,r*.121,mat);
  });
  if(!b.fine)return;
  for(const [w,d,t,m] of [[1.098,-.057,.091,black],[1.121,.009,.029,steel],[1.014,.042,.044,mat],[.184,.114,.036,mat]])
    b.hoop(x,y,z+r*d,r*w,r*t,m,true,petals*2);
  b.jewel(x,y,z+.155*r,r*.142,r*.422,light);
}

export function coronet(b) {
  const {w,d,h,v,k,fine}=b;
  const palace=k==="archon-palace",temple=k==="cathedral",watch=k==="watch",coven=k==="coven-spire",shrine=k==="shrine";
  const skin=coven?oxidized:temple||shrine?wine:v%3===1?slate:iron;
  const trim=coven?bone:temple||shrine?gold:b.trim;
  const glow=coven?cold:shrine||temple?blood:ember;
  const court=palace||temple;
  const width=watch ? .377:court ? .226:.304;
  // Swept lintels rise from the door jambs to curl back around the nave.
  for(const s of sides) {
    const p=(u,t,l)=>{
      const r=(.044+.027*sin(PI*t))*(1-.989*t**2);
      const bend=.082+.011*(v%4);
      const x=width*.559+bend*sin(t*PI*1.295)-t*t*.038;
      const z=court ? .335 : .355;
      return [s*w*(x+r*u),h*((court ? .111:.043)+t*((court ? .529:watch ? .424:.395)+.022*cos(v*1.8))),d*(z+.082*sin(PI*t)-t*t*.161+r*l)];
    };
    carapace(b,p,skin,trim);
    if(fine){
      b.pipe([p(.1,.085,0),p(.54,.155,.48),p(.94,.267,.075),p(.09,.36,1.059)],w*.006,trim,5,w*.002);
      for(const y of [.23,.37,.48])b.jewel(...p(0,y,1.044),w*.009,h*.027,y===.37?glow:trim);
    }
    // A second lateral pair frames the upper spire. The counter-curves and
    // serrations distinguish the coven, the occult archive and the sentries.
    const tip=[.86,.94,.768,.812,.942,.878,.803,.955][v];
    const arm=(u,t,l)=>{
      const span=(.037+.019*sin(PI*t))*(1-.992*t);
      const x=(court ? .148:watch ? .246:.182)+(.124+.031*(v%3))*sin(t*PI*.847)-t*t*(v%2 ? .103:.172);
      return [s*w*(x+u*span),h*fade(court ? .53:watch ? .642:.462,tip,t),
        d*(.067+.04*sin(PI*t)+l*span)];
    };
    carapace(b,arm,coven?bone:skin,trim);
    if(fine){
      for(let j=0;j<(coven?6:3);j++){
        const f=.104+j*(coven ? .091:.165);
        const point=t=>add(arm(.8,f+.092*t,.03),[s*w*.029*sin(t*PI*.726),.044*h*t,0]);
        b.curve(point,w*(coven ? .007:.011),trim,4,.006,5);
      }
    }
  }
  if(temple||palace&&v===4){
    const Y=h*(temple ? .471:.429)*.826;
    iris(b,0,Y,d*.364,w*.121,7+v,trim,glow);
  } else {
    const H=h*(court ? .521:watch ? .328:.309);
    iris(b,0,H,d*(court ? .351:watch ? .408:.401),w*(court ? .068:.069),6+v%3,trim,glow);
  }
  if(!fine)return;
  // Rose and split ribs terminate in a heavy impost behind the open tracery.
  for(const s of sides){
    const y=h*(court ? .443:.288),r=width*w;
    const z=d*(court ? .315:.347);
    b.pipe([[s*r*.43,y-h*.097,z],[s*r*.337,y,z+.046*d],[0,y+.031*h,z+.03*d]],.074,iron,6,.021);
  }
  if(temple){
    for(const s of sides){
      // Carved clerestory on the formerly blank end wall.
      row(7,(u,i)=>{
        const x=s*w*.324,z=u*d*.561,H=h*(.246+.052*cos(u*TAU)),Y=h*.086;
        const lit=i%2?blood:ember;
        const Q=(u,t,l=0)=>[x+s*l,Y+t*H,z+u*d*.027];
        for(const e of sides) {
          b.face(black,Q(0,0),Q(e,0),Q(e,.697),Q(0,1));
          b.face(lit,Q(.155*e,.094,.025),Q(.626*e,.094,.025),Q(.636*e,.692,.025),Q(.136*e,.824,.025));
          b.pipe([Q(e,.019,.053),Q(e,.676,.053),Q(.691*e,.872,.061),Q(0,1.011,.092)],.041,trim,5,.029);
          b.line(Q(e,.516,.064),Q(0,.516,.064),.021,iron);
        }
      });
    }
  }
}

// Individual corner uprights and canopies mark the silhouette at both distances.
export function streetFrame(b,main,slab) {
  const {w,d,h,v,k,fine}=b;
  const factory=k==="factory",hall=k==="wych-hall",lab=k==="clinic",shack=k==="shack";
  const metal=lab?bone:hall?gold:factory?steel:shack?wood:brass;
  const cloth=hall?wine:lab?oxidized:factory?slate:v%2?green:red;
  const z=d*.465;
  for(const s of sides) {
    const blade=(u,t,l)=>{
      const x=.385+.075*sin(t*PI*.878)-.069*t*t;
      const r=.037*(1-.991*t**3);
      return [s*w*(x+r*u),.062+main*t*(.946+.142*(v%2)),d*(.391+.031*sin(PI*t)+l*r)];
    };
    carapace(b,blade,lab?bone:iron,metal);
    if(fine){
      b.line(blade(0,.134,1.05),blade(0,.337,1.05),w*.004,metal);
      const n=shack?2:4;
      for(let j=0;j<n;j++){
        const t=.115+j*.142;
        b.jewel(...blade(.04,t,1.075),w*.007,h*.029,j===1?b.light:metal);
      }
    }
  }
  if(v===2||v===3||v===6||hall||shack) {
    const cells=fine?24:6,rows=fine?5:1;
    const awning=(u,t)=>[
      u*w*.37,slab*(.898-(.144+.034*(v%4))*t-.042*sin(t*PI)+.032*t*cos(PI*u*6)),
      d*.425+t*(.067*d+.746)+.052*t*cos(PI*u*6)
    ];
    for(let i=0;i<cells;i++){
      const u=i*2/cells-1,c=u+2/cells;
      for(let j=0;j<rows;j++){
        const t=j/rows,T=(j+1)/rows;
        b.face(i===0||i===cells-1?metal:cloth,awning(u,t),awning(u,T),awning(c,T),awning(c,t));
      }
      if(fine&&i%4===0){
        b.curve(t=>awning(u,t),.022,metal,4);
        const point=add(awning(u+1/6,1),[0,-slab*(i%8 ? .156:.107),0]);
        b.face(cloth,awning(u,1),point,awning(u+1/3,1));
        b.line(awning(u,1),point,.011,metal);
        b.line(awning(u+1/3,1),point,.011,metal);
        b.jewel(...point,.029,.127,metal);
      }
    }
    for(const s of sides){
      const [x,y,z]=awning(s,1);
      b.line([x,.023,z],[x,y,z],.05,metal);
      if(fine){
        b.turn(x,0,z,[[0,.113],[.13,.124,metal],[.21,.081,iron],[y*.86,.062,black],[y*.927,.095,metal],[y,.077]],black,7);
        b.line([x,y*.68,z],awning(s*.75,1),.027,steel);
        b.curve(t=>awning(s,t),.033,iron,4);
      }
    }
  }
  if(!fine)return;
  if(factory){
    for(const s of sides){
      const x=s*w*.336;
      // Riveted turbine ring, vanes and an annular inspection port.
      const y=main*.492;
      b.hoop(x,y,z+.08,.825,.093,black,true,18);
      b.hoop(x,y,z+.129,.734,.04,brass,true,18);
      radial(13,(a,i)=>{
        const Q=(r,t,dz)=>[x+r*sin(a+t),y+r*cos(a+t),z+dz];
        b.face(i%2?iron:steel,Q(.17,0,.18),Q(.669,.233,.021),Q(.715,.535,.124),Q(.182,.373,.231));
        b.jewel(...Q(.886,0,.122),.042,.118,metal);
      });
      b.jewel(x,y,z+.197,.227,.427,black);
      b.jewel(x,y,z+.339,.099,.156,ember);
    }
  } else if(lab||hall) {
    iris(b,0,main*.681,d*.518,lab?1.023:.86,lab?9:7,metal,lab?cold:blood);
    for(const s of sides){
      const x=w*.228*s,y=slab*.352;
      if(lab){
        const r=.209;
        b.turn(x,y,z+.267,[[0,0],[.125,r,metal],[.205,r*1.153,iron],[.305,r,metal],[1.161,r,glass],[1.244,r*1.153,iron],[1.321,r,bone],[1.44,0]],black,10);
        radial(7,a=>{
          const Q=(r0,t)=>[x+sin(a)*r*r0,y+t,z+.267+cos(a)*r*r0];
          b.pipe([Q(.77,.12),Q(1.086,.263),Q(1.093,1.169),Q(.677,1.338)],.021,metal);
        });
        b.curve(t=>[x,y+1.328+.413*sin(t*PI),z+.267-.596*t],.053,steel,6);
      }else{
        const p=(u,t,l)=>[x+w*(.113*t*t+.029*u*(1-.991*t))*s,y+t*h*.421,z+.096+l*.118*(1-t)];
        carapace(b,p,wine,gold);
      }
    }
  } else {
    // Suspended shop sign, stepped frame and a little pool of amber light.
    const x=w*(v%2 ? .227:-.227),y=slab*.646,zw=z+.192;
    b.line([x,y+.133,z-.259],[x,y+.133,zw+.061],.032,iron);
    b.line([x,y+.133,zw],[x,y-.244,zw],.022,metal);
    b.lantern(x,y-.473,zw,.092,.387,v===4?cold:ember);
    const capY=main+.126;
    for(const s of sides){
      const eave=s*d*.37;
      row(shack?8:11,(u,i)=>{
        const a=u*w*.828;
        const L=h*(.12+.016*cos(i+v));
        const shape=(offset,t)=>[a+offset,capY+L*t*t,eave*(1-t)];
        const W=w*.408/(shack?8:11);
        for(let j=0;j<4;j++){
          const lo=j/4,hi=(j+1)/4;
          b.face(i%3?slate:black,shape(-W,lo),shape(W,lo),shape(W,hi),shape(-W,hi));
        }
        b.curve(t=>shape(-W,t),.028,i%3?iron:metal,4,.013);
      });
      if(!shack&&[1,3,6].includes(v)) {
        const rise=main/slab;
        for(let level=1;level<rise-.1;level++){
          const shift=((v%3)-1)*level*.154, width=w*(.91-.052*level);
          const zRail=s*(d*(.886-level*.017)*.5+.583);
          row(5,u=>{
            const x=shift+u*width*.89;
            for(const e of sides) {
              const point=t=>[x+e*width*.076*sin(PI*t),level*slab+.061+.44*t,zRail];
              b.curve(point,.013,brass,4);
            }
            b.jewel(x,level*slab+.257,zRail,.037,.157,steel);
          });
        }
      }
    }
  }
}

// The canopy and its tension wires evaluate the same sagged cloth, so the
// seams meet the crests even when the canopy is stretched by the editor.
export function canopyPoint(b,x,t){
  const n=b.k==="stall"?3:6+b.v%3;
  const edge=sin(PI*(x+.5)),sag=sin(PI*Math.abs(t));
  const scallop=sin((x+.5)*PI*n)**2;
  const ripple=.005*sin(TAU*n*2*x+2*t)*sag;
  return [
    b.w*x,
    b.h*(1-.149*Math.abs(t)-.069*edge-(.052+.012*(b.v%3))*sag-scallop*(.032+.025*t*t)+ripple),
    t*b.d*.5
  ];
}

export function canopy(b,n,cloth) {
  const {w,h,v,k,fine}=b;
  const stall=k==="stall";
  const slices=fine?8:2,rows=fine?7:2;
  const c=(i,u,t)=>canopyPoint(b,(i+u)/n-.5,t);
  for(const s of sides) {
    for(let i=0;i<n;i++) {
      const border=(u,t)=>{
        const edge=c(i,u,s);
        return add(edge,[0,-h*(v===3 ? .24:.123)*t*(.13+.87*sin(PI*u)**1.4),s*.034*t*cos(PI*u*3)]);
      };
      for(let j=0;j<slices;j++) {
        const u=j/slices,U=(j+1)/slices;
        for(let l=0;l<rows;l++) {
          const t=l/rows,T=(l+1)/rows;
          b.face(fine&&j===0?brass:cloth,c(i,u,s*t),c(i,u,s*T),c(i,U,s*T),c(i,U,s*t));
        }
        b.face(i%2?cloth:iron,border(u,0),border(u,1),border(U,1),border(U,0));
      }
      if(!fine)continue;
      b.curve(u=>border(u,1),stall ? .009:.016,brass,5);
      const tip=border(.5,1);
      b.jewel(...tip,w*.006,.059*h,i%3?b.trim:b.light);
      for(const e of sides){
        // Woven chevrons wind down the billowing outer face.
        const q=t=>add(c(i,.5+e*(.316-.284*t),s*(.47+.441*t)),[0,.01,0]);
        b.curve(q,w*.00179,brass,5,w*.00118);
      }
    }
    if(fine)b.curve(t=>c(0,0,t*s),.024,b.trim,5);
  }
  if(fine){
    b.curve(t=>canopyPoint(b,t-.5,0),w*.006,iron,14);
    for(const s of sides) {
      const p=canopyPoint(b,s*.5,0);
      b.jewel(...p,w*.013,h*.109,b.trim);
      for(const e of sides)b.line(p,[s*w*.442,h*.816,e*b.d*.41],.027,black);
    }
  }
}

function flask(b,x,y,z,r,h,liquid,ornate) {
  const levels=ornate?
    [[0,.61],[.06,.68,brass],[.18,.79,black],[.32,.951,liquid],[.62,1,liquid],[.746,.74,liquid],[.78,.53,brass],[.82,.33,brass],[.915,.33,glass],[.931,.49,gold],[.966,.433,black],[1,.167,steel]]:
    [[0,.57],[.21,.766],[.66,.821,liquid],[.81,.39,brass],[1,.27,black]];
  b.turn(x,y,z,levels.map(([t,u,m])=>[t*h,u*r,m]),iron,ornate?10:5);
  if(!ornate)return;
  for(const e of sides){
    b.curve(t=>[x+e*r*(.469+.834*sin(PI*t)),y+h*(.822-.553*t),z],.077*r,brass,5);
    b.curve(t=>[x+e*r*.775*sin(PI*t),y+h*(.205+.555*t),z+r*(.803+.073*sin(t*PI))],.041*r,brass,5);
  }
  b.jewel(x,y+.456*h,z+r*.98,.237*r,h*.173,steel);
}

export function wares(b,x,z,w,d,y,index) {
  const {h,k,v,fine}=b;
  const stall=k==="stall",pavilion=k==="pavilion";
  const H=h*(.121+.048*(1+sin(index*3.351+v)));
  const bottle=(v===1&&stall)||(v===3&&!stall)||index%3===0;
  if(!fine) {
    if(bottle)b.drum(x,y,z,w*.189,H,green,5,w*.08);
    else b.box(x,y+H*.247,z,w*.537,H*.494,d*.536,index%2?iron:brass);
    return;
  }
  if(stall&&v===3||pavilion&&v===2||!stall&&v===5) {
    // Suspended glaives, individually collared to the rack.
    for(const s of sides)b.line([x+s*w*.339,y,z],[x+s*w*.339,y+h*.228,z],.024,iron);
    b.line([x-w*.401,y+h*.171,z],[x+w*.401,y+h*.171,z],.026,brass);
    row(3,(u,j)=>{
      const X=x+u*w*.907,L=h*(.112+.039*cos(j*PI));
      b.line([X,y+.006,z+.036],[X,y+h*.177,z+.036],.021,wood);
      b.blade(X,y+h*.166,z+.036,w*.156,L,j%2?brass:steel,0,.033);
      b.jewel(X,y+h*.171,z+.041,.037,.089,b.trim);
    });
  } else if(bottle||pavilion) {
    flask(b,x-w*.129,y,z,w*.143,H,index%2?oxidized:glass,true);
    flask(b,x+w*.17,y,z+d*.053,w*.099,H*.819,index%3?green:wine,false);
  }else if(v===4||index%2===1){
    const R=w*.299;
    b.turn(x,y,z,[[0,R*.624],[.033,R*.581,brass],[H*.197,R*.914,wood],[H*.227,R,brass],[H*.274,R*.944,iron]],black,10);
    radial(6,(a,i)=>b.jewel(x+R*.591*sin(a),y+H*.337,z+R*.592*cos(a),R*.277,H*.292,i%2?gold:brass));
    b.jewel(x,y+H*.413,z,R*.458,H*.551,green);
  }else{
    b.box(x,y+H*.224,z,w*.634,H*.448,d*.539,wood);
    for(const e of sides) {
      const X=x+w*.217*e;
      b.box(X,y+H*.226,z,w*.047,H*.464,d*.561,brass);
      b.jewel(x,y+H*.234,z+e*d*.285,.044,H*.283,gold);
    }
  }
}

// Framed, fluted roofs. The different roof lines are already visible in the
// catalogue, while individual ribs and seams are reserved for the street.
export function lanternRoof(b,top) {
  const {w,d,h,v,k,fine}=b;
  const pavilion=k==="pavilion",lab=k==="clinic",hall=k==="wych-hall",shack=k==="shack",factory=k==="factory";
  const wide=pavilion ? .254:factory ? .208:lab ? .29:hall ? .357:.426;
  const deep=pavilion ? .256:factory ? .219:lab ? .314:.39;
  const skin=hall?wine:lab?oxidized:shack?wood:slate;
  const edge=hall?brass:lab?bone:pavilion?gold:b.trim;
  const n=pavilion?10:shack?6:8;
  const cx=shack?-.07*w:0, cz=factory ? .134*d:lab ? .086*d:0;
  const height=h*(pavilion?(v%2 ? .266:.371):factory ? .158:shack ? .191:hall ? .275:.218);
  const point=(a,t,drape=0)=>{
    const r=1-.946*t+(pavilion ? .21:lab ? .168:hall?-.15:.057)*sin(PI*t);
    const x=sin(a)*wide*w*r,z=cos(a)*deep*d*r;
    return [cx+x,top+height*(t-.066*sin(PI*t)*drape),cz+z];
  };
  radial(n,(a,i)=>{
    const step=TAU/n,rows=fine?8:3;
    for(let j=0;j<rows;j++){
      const lo=j/rows,hi=(j+1)/rows;
      const A=point(a,lo),B=point(a+step,lo),C=point(a+step,hi),D=point(a,hi);
      if(fine){
        const M=point(a+.5*step,lo,1),N=point(a+.5*step,hi,1);
        b.face(skin,A,M,N,D); b.face(i%3?iron:black,M,B,C,N);
      }else b.face(i%2?skin:iron,A,B,C,D);
    }
    if(fine){
      b.curve(t=>point(a,t),w*.0078,i%2?edge:steel,6,w*.0038);
      b.curve(t=>point(a+t*step,0),w*.0089,iron,4);
      b.curve(t=>add(point(a+t*step,0),[0,-h*.019,0]),w*.004,edge,4);
      if(i%2===0&&(!shack||v%2)){
        const blade=(u,t,l)=>{
          const at=point(a,.028+.268*t),s=w*.026*(1-.983*t);
          const R=w*.094*sin(t*PI*.883);
          return [at[0]+s*(u*cos(a)+l*sin(a))+R*sin(a),at[1]+.117*h*t,at[2]+s*(-u*sin(a)+l*cos(a))+R*cos(a)];
        };
        carapace(b,blade,skin,edge);
      }
    }
  });
  const y=top+height;
  b.turn(cx,y-.04,cz,[[0,w*.032],[.062,w*.037,edge],[.129,w*.013,iron],[height*.371,0,edge]],black,6);
  if(fine)b.jewel(cx,y+height*.189,cz,w*.014,.134,lab?cold:b.trim);
}

// Exposed nave instead of intact floor plates passing through missing walls.
export function brokenNave(b,main) {
  const {w,h,d,v,fine}=b;
  const R=.413*w;
  for(const s of sides) {
    for(let bay=0;bay<4;bay++){
      const front=bay===3;
      const z=(bay/3-.5)*d*.81;
      const length=front?(s<0 ? .702:.531):.356+.475*(.5+.5*cos(v*3.92+s*bay*1.73));
      const setback=front?0:.032*cos(1.37*bay+v);
      const point=(t,u,l)=>{
        const x=R*(cos(t*PI*.493)-setback*t)+.165*u;
        const y=main*(.076+.939*sin(t*PI*.493));
        return [s*x,y,z+.145*l];
      };
      for(let j=0;j<6;j++){
        const a=length*j/6,c=length*(j+.978)/6;
        b.face(iron,point(a,-1,1),point(a,1,1),point(c,1,1),point(c,-1,1));
        b.face(slate,point(a,1,1),point(a,1,-1),point(c,1,-1),point(c,1,1));
        b.face(black,point(a,-1,1),point(a,-1,-1),point(c,-1,-1),point(c,-1,1));
      }
      const top=point(length,0,0);
      b.jewel(...top,.209,.623,steel);
      if(fine){
        for(const e of sides)b.curve(t=>point(t*length,e,1.055),.039,e>0?steel:brass,6,.019);
        row(3,(u,i)=>b.line(add(top,[u*.37,.12,0]),add(top,[u*.453-s*.109,.518+.152*cos(i),u*.288]),.033,iron,.015));
        b.turn(s*R,0,z,[[0,.388],[.143,.433,black],[.291,.348,steel],[.541,.256,slate],[.786,.186,brass]],black,7);
      }
      if(bay===0)continue;
      const x=s*R,H=main*(.25+.181*sin(v*1.93+bay*2.83+s));
      b.box(x,H*.5,z-d*.133,.211,H,d*.236,slate);
      b.line([x,H,z],[x,H,z-d*.275],.072,iron);
      if(fine){
        row(4,(u,i)=>{
          const X=x+s*.124,Z=z+d*(u*.218-.133),Y=H*(.834+.369*cos(i*3.13+v));
          b.box(X,Y*.5,Z,.119,Y,d*.048,stone(i),0,0,.111*cos(i+v));
        });
      }
    }
    const p=(u,t,l)=>[s*w*(.36-.18*t+.033*u*(1-.981*t)),.153+h*(.714+s*.058)*t,-d*(.318+.083*sin(PI*t))+.084*l*(1-t)];
    carapace(b,p,black,steel);
  }
  // Inclined fracture and a partial apse leave an open view through the ribs.
  row(9,(u,i)=>{
    const H=h*(.104+(.59+.181*sin(2.45*i+v))*Math.abs(2*u));
    const x=u*w*.924,z=-d*.377;
    b.box(x,H*.5,z,w*.094,H,.319,stone(i),.042*i,0,.067*cos(i));
    if(fine) {
      b.line([x,0,z+.258],[x,H+.216,z+.257],.041,iron);
      for(const ratio of [.244,.548,.836]) b.box(x,H*ratio,z,w*.097,.049,.491,black,.012*i);
    }
  });
  // Each collapsed keystone lands at floor height, even under rotated models.
  row(fine?32:8,(u,i)=>{
    const x=u*w*.863,z=.303*d*cos(i*2.451+v),r=.193+.108*cos(i*4.178);
    b.box(x,.402+r*.29,z,r*1.56,r*.781,r*1.824,stone(i+v),i*.931,.377*sin(i),.331*cos(i+v));
  });
  const sag=t=>[w*.626*(t-.5),main*(.528-.274*sin(t*PI)),-d*.364];
  b.curve(sag,.041,steel,7);
  if(fine) {
    for(const s of sides)b.line(sag(s<0?0:1),[s*w*.301,.114,-d*.368],.061,iron);
    row(7,u=>b.line(sag(.5+u),add(sag(.5+u),[0,-.116-.139*cos(u*PI),0]),.014,brass));
  }
}
function stone(i){return [slate,iron,black,oxidized][i%4];}
