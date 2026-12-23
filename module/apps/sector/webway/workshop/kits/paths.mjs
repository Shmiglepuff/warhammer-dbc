import {
  iron,
  black,
  steel,
  slate,
  brass,
  gold,
  bone,
  wood,
  red,
  green,
  wine,
  window,
  blood,
  cold,
  violet,
  glass,
  white,
  PI,
  sin,
  cos,
  sides,
  row,
  radial,
  polar
} from "./form.mjs";
import { wire, plane, talon, niche, seal, chain } from "./filigree.mjs";

import { ridge, mask, boss } from "./gilding.mjs";

// The inlay follows the actual edge of each tile. Continue the bands up to
// both ends of a road and reserve the centre for the existing wheel ruts.
function marquetry(b) {
  const {w,h,d,k,v,fine,trim}=b;
  const y=h*.845, broad=k==="crossing"||k==="plaza";
  if(broad) {
    const n=k==="crossing" ? [4,3,2,4,1][v] : 4;
    for(let i=0;i<4;i++) {
      const a=i*PI/2, arm=k==="crossing"&&i<n;
      const frame=(u,t,z)=>[cos(a)*u+sin(a)*t,y+z,cos(a)*t-sin(a)*u];
      const length=arm ? 1.77 : 1.06;
      // The compass heads point into streets which are actually connected.
      for(const s of sides) {
        const path=(t,u,r)=>frame(s*(.012+(arm?t:1-t)*.636+u*.077+.113*sin(t*PI)),2.142+t*length,.002+r*.009);
        ridge(b,path,7,i%2?steel:trim,black);
        if(!fine)continue;
        wire(b,t=>path(t,1,.95),.011,brass,9,.004);
        wire(b,t=>frame(s*(.673+.423*t+.524*sin(PI*t)),2.021+t*1.029,.007),.021,iron,10,.011);
        ridge(b,(t,u,r)=>frame(s*(1.498+.263*sin(t*PI)+u*.035),1.69+t*1.312,.003+r*.011),9,iron,trim);
      }
      if(!fine)continue;
      const q=frame(0,arm?2.45:2.726,.003);
      boss(b,(u,t,z)=>[q[0]+u,q[1]+z*.24,q[2]-t],.159,brass,v===4?wine:black,12);
      // A tessellated fan between adjacent approaches. Their outlines follow
      // the same circle as the bronze seal rather than the square tile grid.
      const leaves=5+(v%3)*2;
      for(let j=0;j<leaves;j++){
        const sweep=(j+.5)/leaves;
        const theta=a+PI*(.202+.096*sweep);
        const limit=3.33+(1-Math.abs(2*sweep-1))*.462;
        const panel=(t,u,z)=>{
          const r=2.19+t*(limit-2.19);
          const angle=theta+.026*sin(PI*t)*(2*sweep-1)+u*(.126/leaves)*(.07+.93*sin(PI*t));
          return polar(angle,r,y+.003+.009*z);
        };
        ridge(b,panel,6,j%2?iron:black,(j+v)%3?steel:trim);
      }
      const m=frame(1.71,1.71,.003);
      boss(b,(u,t,z)=>[m[0]+u,m[1]+z*.18,m[2]-t],.132,steel,trim,8);
    }
    return;
  }
  if(k==="canal"){
    // Recessed liquid with converging wakes below the drain outlets.
    const level=.634*h, tint=[green,wine,glass,steel,black][v];
    for(const s of sides) {
      const path=(t,u,r)=>[w*(t-.5),h*(.782+r*.177),s*(1.481+u*.054)];
      ridge(b,path,2,tint,trim);
      if(!fine)continue;
      row(8,(u,i)=>{
        const x=u*w;
        const aperture=plane([x,h*.677,s*1.434],s>0?PI:0);
        const arch=(t,u,z)=>aperture(cos(PI*t)*(.342+u*.047),(.117+u*.031)*sin(PI*t),.021*z);
        ridge(b,arch,10,iron,(i+v)%3?steel:brass);
        const point=(t,q)=>[x+.19*t+q*(.15+.203*t),level+.003+.007*sin(PI*t),s*(1.39-.422*t)];
        for(const e of sides){
          wire(b,t=>point(t,e),.013,v===1?red:green,7,.003);
          b.jewel(...aperture(e*.417,.022,.018),.04,.095,trim);
        }
        wire(b,t=>[x-.429+.858*t,level+.003,s*(1.028+.04*sin(t*PI*2+i))],.012,tint,9,.002);
      });
      // Buttresses sit on the sidewalls, keeping the channel clear.
      row(4,(u,i)=>{
        const p=plane([u*w,.04,s*1.994],s<0?PI:0);
        for(const e of sides)ridge(b,(t,q,r)=>p(e*(.707*t+.112+q*.079),.297*(1-t*t),.01+r*.033),7,iron,trim);
        boss(b,(x,y,z)=>p(x,.19+y,z*.6),.112,brass,i%2?green:steel);
      });
    }
    return;
  }
  const span=[4,6,8,4,5,6,4,8][v];
  row(span,(u,i)=>{
    const x=u*w, width=w/span;
    for(const s of sides){
      const offset=s*(v===3?.817:1.291);
      // Stepped voussoirs alternate the direction of their chiselled face.
      const path=(t,q,r)=>[x+width*(t-.5)*.965,y+.002+.011*r,
        offset+s*((i%2?.117:-.143)*sin(PI*t)+q*.048)];
      ridge(b,path,7,v===7?brass:iron,trim);
      if(!fine)continue;
      wire(b,t=>path(t,1,1),.008,steel,8,.003);
      const core=[x,y+.005,offset-s*.23];
      boss(b,(a,c,f)=>[core[0]+a,core[1]+f*.21,core[2]-c],.097,black,trim,7);
      const ornament=(t,q,r)=>[x+width*.402*t*s,y+.003+.008*r,offset-s*(.23+.411*t+.16*sin(PI*t)+q*(.053-.046*t))];
      ridge(b,ornament,6,i%2?slate:iron,brass);
      for(const e of sides){
        // Raised clips fastening individual blocks to the outer curb.
        const tab=(t,q,r)=>[x+e*width*(.353+q*.036),h*(.854+.073*r),s*(1.828+.166*t)];
        ridge(b,tab,2,steel,black);
        b.jewel(x+e*width*.353,h*.917,s*1.913,.033,.015,brass);
      }
    }
  });
}

// Flared web plates join the deck to the compression arch. The triangular
// openings between them remain visible from a lower district.
function spandrels(b) {
  const {w,d,v,fine,trim}=b;
  for(const s of sides) {
    const z=s*d*.48;
    const joint=(t,q,r)=>[w*(t-.5),.107+.515*sin(PI*t)+q*.087,z+s*(.067+r*.064)];
    ridge(b,joint,18,v===3?bone:iron,trim);
    for(const e of sides) {
      const end=(t,q,r)=>[e*(5.938-1.339*t),.186+.413*t+q*(.117-.093*t),z+s*(.032+r*.096)];
      ridge(b,end,6,v===3?bone:steel,brass);
    }
    if(!fine)continue;
    row(8,(u,i)=>{
      const x=u*w*.9813;
      const p=plane([x,.863,z+s*.068],s<0?PI:0);
      const arc=v===1||v===4;
      const high=arc?.26+3*u*u:.61;
      const hollow=v===3||v===0;
      for(const e of sides) {
        const blade=(t,q,r)=>p(e*(.07+.592*t),-.15-(hollow?.217:.243)*t*t+q*(.026+.062*t),r*.043);
        ridge(b,blade,7,hollow?bone:iron,trim);
        if(!arc) {
          const rail=(t,q,r)=>p(e*(.07+.508*t+q*(.013+.026*sin(PI*t))),high*(.76-.62*t*t),.023+r*.027);
          ridge(b,rail,7,black,steel);
        }
        b.line(p(e*.559,-.09,.043),p(e*.559,.028,.043),.02,brass,.019,6);
      }
      boss(b,(q,t,r)=>p(q,-.031+t,r),.109,brass,i%3?steel:b.light,7);
      if((i+v)%2===0) mask(b,(q,t,r)=>p(q,t-.366,r),.243,.354,v===3?bone:steel);
    });
    // Anti-slip plates and recessed scuppers occupy the outer deck only.
    row(12,(u,i)=>{
      const x=u*w;
      for(const e of sides)ridge(b,(t,q,r)=>[x+.411*t*e,.897+r*.014,s*(1.339-.484*t+q*.056)],4,i%2?iron:slate,brass);
      boss(b,(q,t,r)=>[x+q,.895+r*.4,s*1.351-t],.11,trim,black,7);
    });
  }
}


// Carapace plates overlap the wall core. The gaps, hooks and banding follow
// its broken profile, including the missing courses at the breach.
function battlements(b,n,broken) {
  const {w,h,d,k,v,fine,trim}=b;
  const fence=k==="fence", low=k==="barricade", span=w/n;
  row(n,(u,i)=>{
    const x=u*w;
    const top=h*(broken?.33+.94*Math.abs(u):.74+.041*cos(i*2.7));
    const chainwork=fence&&v===2, bonework=(v===7||fence&&v===3);
    const surface=bonework?bone:low&&v===1?wood:iron;
    const open=fence&&v!==5;
    for(const s of sides) {
      const p=plane([x,0,s*d*(open?.116:.336)],s===1?0:PI);
      const rib=(t,q,r)=>p(q*span*(.053+.288*t*t),top*(.664+.29*t),r*d*(open?.062:.124));
      if(!chainwork)ridge(b,rib,5,surface,trim);
      else if(!fine)b.jewel(...p(0,h*.628,.055),.079,.157,i%3?brass:b.light,.55);
      if(!fine)continue;
      if(chainwork){
        boss(b,(u,t,z)=>p(u,h*.628+t,.022+z),.073,brass,i%3?black:b.light,7);
        continue;
      }
      if(!open) {
        const height=low?.32:.439;
        for(const e of sides) {
          const join=(t,q,r)=>p(e*span*(.439-.189*t*t+q*(.044+.042*t)),
            h*.118+top*height*t,d*(.033+.067*r));
          ridge(b,join,6,surface,trim);
          wire(b,t=>join(t,-1,.86),low?.013:.021,brass,8,.01);
          const edge=(t,q,r)=>p(e*span*(.451-.164*t+q*.029),top*(.979-.302*t),d*(.015+.044*r));
          ridge(b,edge,5,steel,black);
          for(const j of [.1,.88])b.jewel(...join(j,0,1.08),.035,.059,trim);
        }
        // Split muzzle beneath the merlon. Leave arrow slits and trophies open.
        if(!low&&v!==5&&(v!==3||i%2===0))
          mask(b,(u,t,r)=>p(u,top*.659+t,d*.078+r*.64),span*.352,Math.min(top*.346,1.13),bonework?bone:steel,i%2?trim:b.light);
        if(low){
          for(const t of [.189,.682]){
            const rail=(u,q,r)=>p(span*.907*(u-.5),h*(t+.044*q),d*(.076+.044*r));
            ridge(b,rail,3,v===1?wood:iron,brass);
            for(const f of [.073,.927])b.jewel(...rail(f,0,1),.033,.061,steel);
          }
          boss(b,(u,t,z)=>p(u,top*.53+t,z+d*.053),.142,trim,i%3?slate:steel,9);
        }
      } else {
        for(const e of sides) {
          const loop=(t,q,r)=>p(e*(.305*sin(PI*t)+q*.026),top*(.169+.731*t),d*(.026+.137*r));
          ridge(b,loop,9,bonework?bone:black,trim);
        }
        boss(b,(q,t,r)=>p(q,top*.715+t,d*.094+r),.107,brass,i%3?black:b.light,8);
      }
    }
    if(fine&&chainwork) {
      b.turn(x,top-.184,0,[[0,.106],[.049,.137,trim],[.104,.092],[.19,0,steel]],iron,8);
      b.hoop(x,h*.651,0,.142,.023,trim,true,12);
    }
  });
}

function archivolt(b) {
  const {v,w,h,fine,k,trim}=b;
  const portal=k==="portal", ivory=!portal&&v===6;
  for(const s of sides){
    for(const e of sides){
      const p=plane([s*w*.41,0,e*.71],e<0?PI:0);
      // The pier forks into opposing blades above the lamp housing.
      const blade=(t,q,r)=>p(s*e*(.195+.305*t*t+q*(.286-.279*t)),h*(.42+.493*t),.142-.513*t+.189*(1-t)*r);
      ridge(b,blade,12,ivory?bone:iron,trim);
      const jamb=(t,q,r)=>p(s*e*(.457+.174*(1-t)**3+q*(.202-.149*t)),.467+h*.493*t,.164-.347*t+.159*r);
      ridge(b,jamb,8,black,steel);
      if(!fine)continue;
      wire(b,t=>blade(t,0,.93),.026,brass,15,.006);
      for(const f of [.113,.44,.674]) {
        const pin=jamb(f,0,1);
        b.jewel(...pin,.069,.227,ivory?bone:trim);
      }
      mask(b,(u,t,r)=>p(u,h*.528+t,r+.032),.721,h*.124,ivory?bone:steel);
      for(const sign of sides) {
        const f=(t,q,r)=>p(sign*(.137+.227*t+.087*sin(t*PI)+q*(.071-.062*t)),h*(.551+.139*t),r*.13+.021);
        ridge(b,f,7,black,trim);
      }
      for(const f of [.051,.069,.317]){
        const at=(t,q,r)=>p((t-.5)*1.363,h*f+q*.044,.261-.294*(2*t-1)**2+r*.052);
        ridge(b,at,9,f>.1?iron:steel,trim);
      }
    }
  }
  if(portal){
    const R=w*.395;
    const count=12+v;
    radial(count,(a,i)=>{
      if(v===1&&i%4===0)return;
      const crux=(t,q,r)=>{
        const angle=a+.121*q*(1-t*.983)+.093*sin(t*PI);
        const length=R*(1+(i%3?.142:.32)*t);
        return [sin(angle)*length,h*.43+cos(angle)*length*1.16,r*.16];
      };
      ridge(b,crux,7,i%4?black:iron,trim);
      if(!fine)return;
      for(const e of sides) {
        const p=(u,t,z)=>[sin(a+u)*t*R,h*.43+cos(a+u)*t*R*1.16,e*z];
        // Raised, divided segments connected by brackets across the rim.
        const segment=(t,q,r)=>p((t-.5)*5.796/count,.883+q*.033,.252+.102*r);
        ridge(b,segment,8,i%2?steel:iron,trim);
        wire(b,t=>p((t-.5)*5.28/count,.891,.361),.012,i%3?brass:b.light,8);
        for(const u of [-.093,.093]){
          const fork=(t,q,r)=>p(u+.041*cos(t*PI)+q*.012,.921+.132*t,.303+.104*r);
          ridge(b,fork,5,iron,brass);
        }
        b.jewel(...p(0,.881,.379),.048,.134,trim);
      }
      const bracket=(t,q,r)=>[sin(a+q*.033)*R*(1.021+r*.054),h*.43+cos(a+q*.033)*R*(1.021+r*.054)*1.16,.653*(t-.5)];
      ridge(b,bracket,4,iron,trim);
    });
    return;
  }
  // Twin archivolts with closed stone reveals and inset dark keystones.
  for(const s of sides) {
    const rail=(t,q,z)=>[s*w*(.359-.359*t*t)*q,h*(.512+.403*t)*q,z];
    const count=fine?24:5;
    for(let i=0;i<count;i++){
      const a=i/count,c=(i+1)/count;
      for(const f of [.922,1.023]){
        b.face(f>1?iron:black,rail(a,f,-.794),rail(c,f,-.794),rail(c,f,.794),rail(a,f,.794));
      }
      if(fine && i%3===0) {
        const tab=(u,q,r)=>rail(a+q*.012,.923-r*.013,(u-.5)*1.587);
        ridge(b,tab,3,steel,trim);
      }
      for(const e of sides) {
        b.face(i%3?slate:iron,rail(a,.921,e*.794),rail(a,1.023,e*.794),rail(c,1.023,e*.794),rail(c,.921,e*.794));
        if(fine&&i%3===1) {
          b.line(rail(a,.943,e*.819),rail(a,.996,e*.819),.034,trim);
          b.jewel(...rail(a,.969,e*.939),.081,.21,i%2?brass:b.light);
        }
      }
    }
  }
  for(const e of sides){
    const p=plane([0,h*.789,e*.957],e<0?PI:0);
    mask(b,p,.84,h*.149,ivory?bone:steel);
    if(!fine)continue;
    for(const s of sides) {
      const f=(t,q,r)=>p(s*(.29+1.952*t+q*.21*(1-t)),h*(.089+.076*sin(t*PI)-.224*t*t),.062+r*.18);
      ridge(b,f,13,ivory?bone:iron,trim);
      wire(b,t=>f(t,0,1),.026,brass,14,.004);
    }
    if(v===1||v===5) {
      for(const y of [1.32,2.139,5.117,5.728]) {
        b.box(0,y,e*.146,w*.716,.154,.103,steel);
        row(9,u=>boss(b,(a,c,f)=>[u*w*.682+a,y+c,e*(.194+f)],.082,brass,iron,7));
      }
      if(v===5) mask(b,(q,t,r)=>[q,t+2.726,e*(.146+r)],1.308,1.834);
    }
  }
}

function stairWings(b,n){
  const {w,h,d,v,fine,trim}=b;
  const ramp=v===3;
  const ruins=v===4;
  for(const s of sides) {
    if(!ruins) {
      const wing=(t,q,r)=>[s*w*(.458+q*.031),h*(1-t)+.029+.058*r,d*(t-.5)];
      ridge(b,wing,5,iron,trim);
      if(fine) for(const e of sides)wire(b,t=>wing(t,e,.73),.019,brass,11,.016);
    }
    row(n,(u,i)=>{
      const y=ramp?h*(.5-u)+.119:h*(n-i)/n;
      const z=d*(u+(ramp?0:.5/n));
      const width=w*(ruins?.84+.12*cos(i*4):1);
      const p=plane([s*width*.321,y-(ramp?.022:.114),z+(ramp?.032:.002)]);
      if(!fine) {
        if(i%2===0)b.face(trim,p(-.206,0),p(0,-.071),p(.2,0),p(0,.069));
        return;
      }
      // The leading edge is boxed in bronze. Rivets and the engraved leaf are
      // on the riser, so the walkable surface stays flat.
      const inset=(t,q,r)=>p(s*width*(.026-.339*t),.014+.031*sin(2*PI*t)+q*.045,.019*r);
      ridge(b,inset,7,i%2?iron:black,trim);
      boss(b,(x,c,f)=>p(x,c,f+.013),.067,trim,steel,7);
      if(ramp)return;
      const foot=(t,q,r)=>[s*(width*.498+r*.019),y-.036-t*h*.71/n,z-d*(.083+q*.09+.606*t)/n];
      ridge(b,foot,6,iron,trim);
      if(i+1<n) wire(b,t=>foot(t,0,1),.016,steel,7,.009);
    });
    if(fine&&(v===1||v===2))row(6,(u,i)=>{
      const x=s*w*.47,y=h*(.5-u),z=d*u;
      b.turn(x,y+.083,z,[[0,.106],[.051,.131,trim],[.098,.089],[.342,.054],[.398,.086,brass],[.436,.064]],black,7);
      if(i<5)wire(b,t=>[x,y+.42-t*h/6-.141*sin(t*PI),z+d*t/6],.023,trim,7,.022);
    });
  }
}

function paving(b) {
  const {w,h,d,k,v,trim}=b;
  const canal=k==="canal", broad=k==="plaza"||k==="crossing";
  const top=h*(canal?.99:.853);
  if(broad) seal(b,0,h*.957,0,1.79,10+v);
  for(const s of sides) {
    const z=s*d*(canal?.45:broad?.425:.394);
    // Paired gutter channels, bolted inspection grilles and inset drainage slots.
    for(const e of sides) {
      const z0=z+e*.157;
      b.line([-w/2,top,z0],[w/2,top,z0],.021,iron,.021,7);
      b.line([-w/2,top+.018,z0],[w/2,top+.018,z0],.008,trim);
    }
    row(8,(u,i)=>{
      const x=u*w;
      b.face(black,[x-.437,top+.004,z-.139],[x-.437,top+.004,z+.139],
        [x+.437,top+.004,z+.139],[x+.437,top+.004,z-.139]);
      row(6,(q,j)=>{
        const px=x+.81*q;
        const rake=.028*sin(i*3+v);
        b.line([px-rake,top+.018,z-.139],[px+rake,top+.018,z+.139],.023,j%3?steel:trim,.024,6);
      });
      for(const e of sides) b.drum(x+e*.422,top+.012,z,.041,.018,brass,6,.035);
      if(canal) {
        const p=plane([x,h*.54,s*d*.352],s<0?PI:0);
        wire(b,t=>p(.36*cos(PI*t),.161*sin(PI*t)),.036,steel,10,.036,6);
        row(5,q=>b.line(p(.63*q,.011),p(.63*q,.129),.021,black));
      } else {
        // Curved edges of the individual flagstones, picked out in oxidised metal.
        const z0=s*(broad?2.36:.22), extent=broad?.69:1.04;
        for(const e of sides) wire(b,t=>[x+e*(.09+.32*sin(PI*t)**2),top+.007,z0+extent*s*t],
          .012,(i+v)%4?iron:brass,9,.006);
        b.line([x,top+.007,z0],[x,top+.007,z0+extent*s*.62],.027,black,.004,6);
      }
    });
  }
  if(!broad&&!canal) for(const x of [-2,2]) {
    b.hoop(x,top+.016,0,.343,.018,black,false,22);
    b.hoop(x,top+.016,0,.301,.014,trim,false,22);
    row(6,q=>b.line([x+.53*q,top+.016,-.21],[x+.53*q,top+.016,.21],.021,iron));
  }
  if(canal) row(11,(u,i)=>{
    const z=.89*sin(i*2.7+v);
    for(const q of [.14,.27,.39]) b.hoop(w*u,h*.636,z,q,.005,i%2?green:steel,false,12,.27);
  });
}

function bridgeWork(b) {
  const {w,d,v,trim}=b;
  for(const s of sides) {
    const z=s*d*.48;
    row(8,(u,i)=>{
      const x=u*w*.9813, r=plane([x,.88,z],s<0?PI:0);
      const arc=v===1||v===4;
      const high=arc?.26+3*u*u:.61;
      for(const e of sides){
        // Forked tracery below the parapets, and compression struts below the deck.
        wire(b,t=>r(e*.72*(1-t*t),high*(.82*t+.08),.002),.041,v===3?bone:steel,9,.02,6);
        wire(b,t=>r(e*.72*(1-t*t),-.69+.49*t,.039),.055,iron,9,.029,6);
        b.line(r(e*.63,-.23,.058),r(e*.37,-.43,.058),.027,trim,.012,6);
      }
      if(v===1||v===4) chain(b,r,1.39,.24,5);
      else talon(b,r,.156,high+.07,(i%2?.13:-.13),iron,trim);
      b.jewel(...r(0,high*.48,.064),.044,.127,i%3?trim:b.light);
    });
    row(9,(u,i)=>{
      const x=u*w*1.104;
      b.turn(x,.58,z,[[0,.121],[.16,.11],[.19,.137,trim],[.39,.123],[.42,.09,steel],[.61,.059]],black,8);
      if(i===0||i===8) b.hoop(x,1.51,z,.188,.027,trim,true,18,1.15);
    });
    row(12,u=>{
      const x=u*w;
      wire(b,t=>[x+.34*sin(t*PI),.901,s*(.15+1.52*t)],.014,trim,8,.005);
      b.drum(x,.895,s*1.61,.049,.022,steel,6,.037);
    });
  }
}

function parapet(b) {
  const {k,w,h,d,v,trim}=b;
  const fence=k==="fence", low=k==="barricade", count=fence?10:low?4:6;
  row(count,(u,i)=>{
    const x=u*w, width=w/count;
    const high=h*(v===6?.33+.94*Math.abs(u):.74+.041*cos(i*2.7));
    if(fence&&v===2) {
      b.turn(x,.09,0,[[0,.131],[.2,.11,trim],[.31,.078],[1.13,.061],[1.19,.103,steel],[1.25,.075]],black,9);
      if(i+1<count) chain(b,plane([x+width*.5,h*.65,0]),width,.23,7);
      return;
    }
    for(const s of sides) {
      const z=s*d*(fence&&v!==5?.15:.343);
      const p=plane([x,h*.146,z],s<0?PI:0);
      if(!fence) niche(b,p,width*.65,high-h*.19,i%2?black:v===7?bone:b.light);
      else {
        wire(b,t=>p(.268*sin(PI*t),t*1.13),.028,iron,9,.014,5);
        wire(b,t=>p(-.268*sin(PI*t),t*1.13),.028,steel,9,.014,5);
      }
      for(const e of sides) {
        const foot=plane([x+e*width*.406,h*.109,z],s<0?PI:0);
        talon(b,foot,width*.119,high*(low?.83:.98),-.12*s*e, v===7?bone:black,trim);
        b.line(foot(0,0,.026),foot(0,high*.62,.043),.038,steel,.012,6);
        for(const f of [.09,.55]) b.jewel(...foot(0,high*f,.049),.039,.109,brass);
      }
    }
    if(!low) {
      b.turn(x,high-.09,0,[[0,width*.248],[.087,width*.209],[.119,width*.234,trim],[.209,width*.081]],
        iron,10,.671);
      if(!fence) for(const s of sides) talon(b,plane([x+s*.161,high,0]),.107,.419,-s*.18,black,steel);
    } else for(const e of sides) {
      b.hoop(x+e*.19,high+.021,0,.109,.024,trim,true,14);
      b.drum(x+e*.19,high-.011,0,.132,.068,black,9);
    }
  });
}

function crown(b) {
  const {k,w,h,v,trim}=b, portal=k==="portal";
  for(const s of sides) {
    const x=s*w*.41;
    b.turn(x,.06,0,[[0,.905],[.132,.93,trim],[.258,.86],[.41,.844],[.487,.877,brass],[.75,.812]],
      iron,16,1.19);
    for(const e of sides) {
      const a=e<0?PI:0;
      const p=plane([x,.65,e*.918],a);
      niche(b,p,.91,h*.345,v===4?bone:b.light);
      for(let j=0;j<2;j++){
        const start=plane([x+s*(j*.16-.24),h*(.41+.053*j),e*(.835-j*.102)],a);
        talon(b,start,.39-j*.055,h*(.42-.025*j),s*e*(.19+j*.12),v===6?bone:iron,trim);
        wire(b,t=>start(s*e*.24*t,h*.257*t,.042+.168*sin(PI*t)),.037,brass,12,.006,6);
      }
      for(const f of [0,.9]){
        wire(b,t=>p(s*e*(.25+f*.23)*sin(t*PI),h*(.14+.36*t),.018+f*.096),.046,
          f?black:trim,12,.02,6);
      }
      const lampY=h*.42;
      for(const q of [.1,.609]) b.hoop(x,lampY+q,e*.94,.322,.032,trim,false,18);
      radial(6,angle=>b.line(polar(angle,.32,lampY+.12,x,e*.94),polar(angle,.316,lampY+.64,x,e*.94),.019,black));
    }
  }
  if(portal) {
    const r=w*.395;
    for(const e of sides) radial(16,(a,i)=>{
      if(v===1&&i%5===0)return;
      const p=(u,q,z)=>[sin(a+u)*r*q,h*.43+cos(a+u)*r*q*1.16,e*z];
      wire(b,t=>p((t-.5)*.36,.961+.024*sin(PI*t),.365),.039,i%2?steel:brass,6,.026,6);
      wire(b,t=>p((t-.5)*.35,1.044-.04*sin(PI*t),.356),.042,black,6,.043,6);
      b.jewel(...p(0,1,.408),.058,.136,i%3?trim:b.light);
      b.line(p(-.19,.928,.244),p(-.19,1.071,.317),.032,trim,.043,6);
    });
    return;
  }
  for(const e of sides) {
    const p=plane([0,0,e*.935],e<0?PI:0);
    for(const s of sides) {
      // Carved archivolt, with exposed joints, trusses and a suspended censer.
      const arc=(t,q)=>p(s*w*(.361-.361*t*t)*q,h*(.514+.403*t)*q,.065*sin(PI*t));
      for(const q of [.936,.982,1.019]) wire(b,t=>arc(t,q),.067,q===.982?trim:iron,24,.04,8);
      row(12,(u,i)=>{
        const t=u+.5;
        b.line(arc(t,.922),arc(t,1.027),.05,i%3?iron:brass,.036,6);
      });
      const outer=arc(.32,.954), inner=arc(.84,.954);
      const span=Math.abs(outer[0]-inner[0]);
      const hanger=(x,y,z)=>{
        const t=x/span+.5;
        return outer.map((c,i)=>c+(inner[i]-c)*t+[0,y,e*z][i]);
      };
      for(const pin of [outer,inner]) b.jewel(...pin,.094,.212,brass);
      chain(b,hanger,span,h*.146,13);
      const point=hanger(0,-h*.146,0);
      b.lantern(point[0],point[1]-.405,point[2],.185,.411,b.light);
    }
    b.hoop(...p(0,h*.867,.04),.483,.049,trim,true,28,1.45);
    b.hoop(...p(0,h*.867,.04),.556,.025,steel,true,28,1.46);
  }
}

function tread(b) {
  const n=[12,15,12,14,13,8][b.v];
  row(n,(u,i)=>{
    const y=b.v===3?b.h*(.5-u)+.168:b.h*(n-i)/n;
    const z=u*b.d;
    for(const s of sides) {
      const x=b.w*.371*s;
      b.hoop(x,y+.014,z,.122,.017,b.trim,false,13);
      b.drum(x,y+.011,z,.058,.018,brass,8);
      wire(b,t=>[x*(.821-.763*t),y+.014,z+.073*sin(t*PI*2)],.014,steel,8,.009);
      row(4,q=>b.line([x*.71+q*.719,y+.011,z-.091],[x*.71+q*.719,y+.011,z+.091],.016,black));
    }
  });
  for(const s of sides) row(5,(u,i)=>{
    const z=u*b.d, y=b.h*(.5-u);
    talon(b,plane([s*b.w*.457,y-.17,z],PI/2),.142,.53,.17,iron,b.trim);
    if(i<4) b.line([s*b.w*.457,y+.238,z],[s*b.w*.457,y+.238-b.h/5,z+b.d/5],.034,b.trim,.034,8);
  });
}

const road = (b) => {
  marquetry(b);
  if(b.fine) paving(b);
  const { w, h, d, trim, v, k } = b;
  const plaza = k === "plaza",
    cross = k === "crossing",
    canal = k === "canal";
  const top = h * 0.8;
  b.box(0, top * 0.39, 0, w, top * 0.78, d, black);
  if (canal) {
    b.box(0, h * 0.56, 0, w, h * 0.12, d * 0.83, [green, wine, glass, steel, black][v]);
    for (const s of sides) {
      b.box(0, h * 0.5, s * d * 0.45, w, h, d * 0.1, iron);
      row(8, (u, i) => b.box(u * w, h * 0.82, s * d * 0.39, 0.86, h * 0.3, 0.1, i % 3 ? slate : trim));
    }
    row(6, (u, i) => {
      const x = w * u,
        z = 1.09 * sin(i * 3.7);
      b.line([x - 0.38, h * 0.64, z], [x + 0.67, h * 0.64, z - 0.13], 0.017, v === 1 ? blood : trim);
      if (v === 4 || v === 2) b.line([x, h * 0.8, -1.7], [x, h * 0.8, 1.7], 0.07, iron);
    });
    if (v === 1) row(3, (u) => b.hoop(u * w, h * 0.661, 0, 0.544, 0.033, wine, false, 9, 1.52));
    if (v === 3) for (const e of sides) b.box(0, h * 0.771, e * 0.967, w, 0.138, 0.187, brass);
    if (v === 4) b.box(0, h * 0.973, 0, w, 0.064, 0.369, black);
    return;
  }
  const n = plaza ? 4 : v === 1 ? 6 : v === 4 ? 10 : 4;
  row(n, (u, i) =>
    row(plaza || cross ? 4 : 2, (q, j) => {
      const z = q * d;
      b.box(
        w * u,
        h * 0.707,
        z,
        w / n - 0.036,
        h * 0.276,
        d / (plaza || cross ? 4 : 2) - 0.024,
        (i + j + v) % 4 ? slate : iron
      );
    })
  );
  if (cross || plaza) {
    b.drum(0, h * 0.77, 0, 2.1, h * 0.12, v % 2 ? iron : black, 8 + v * 2);
    b.hoop(0, h * 0.93, 0, 1.91, 0.039, trim, false, 8 + 2 * v);
    radial(v + 4, (a, i) =>
      b.face(
        i % 3 ? trim : steel,
        polar(a - 0.28, 0.5, h * 0.92),
        polar(a, 1.79, h * 0.92),
        polar(a + 0.28, 0.5, h * 0.92)
      )
    );
    if (cross)
      for (let i = 0; i < 4; i++) {
        if ([4, 3, 2, 4, 1][v] <= i) break;
        const a = (i * PI) / 2;
        for (const s of sides)
          b.box(...polar(a, 2.84, h * 0.9, s * 1.95 * cos(a), -s * 1.95 * sin(a)), 0.154, 0.041, 2.32, trim, a);
      }
    if (plaza)
      for (const e of sides)
        for (const s of sides) {
          b.box(e * 3.36, h * 0.86, s * 3.36, 0.74, 0.052, 0.74, trim, PI / 4);
          b.drum(e * 3.36, h * 0.89, s * 3.36, 0.32, 0.034, black, 4 + v);
        }
    return;
  }
  for (const s of sides) {
    const z = s * d * (v === 3 ? 0.24 : 0.446);
    b.box(0, h * 0.919, z, w, h * 0.16, v === 6 ? 0.37 : 0.11, trim);
    row(n, (u, i) => b.box(u * w, h * 0.882, z * 0.92, 0.17, 0.04, 0.12, i % 3 ? steel : brass));
  }
  if (v === 2 || v === 4)
    row(16, (u) => b.box(w * u, h * 0.885, 0, 0.063, h * 0.089, d * 0.81, v === 2 ? black : iron, v === 2 ? 0.163 : 0));
  if (v === 5 || v === 7) {
    b.box(0, h * 0.88, 0, w, h * 0.063, 0.5, black);
    row(18, (u) => b.box(u * w, h * 0.929, 0, 0.112, h * 0.06, 0.49, trim, v === 5 ? 0.12 : 0.65));
  }
};
function bridge(b) {
  spandrels(b);
  if(b.fine) bridgeWork(b);
  const { w, h, d, v, trim } = b;
  b.box(0, 0.67, 0, w, 0.29, d * 0.92, black);
  row(12, (u, i) => b.box(u * w, 0.85, 0, 0.962, 0.09, d * 0.956, i % 3 ? iron : slate));
  for (const s of sides) {
    const z = s * d * 0.48;
    b.box(0, 0.84, z, w, 0.16, 0.15, trim);
    const pts = [];
    row(9, (u, i) => {
      const x = u * w * 1.104,
        y = v === 1 || v === 4 ? 1.18 + u * u * 3 : 1.55;
      pts.push([x, y, z]);
      b.line([x, 0.62, z], [x, y + 0.12, z], v === 2 ? 0.154 : 0.063, v === 3 ? bone : steel, 0.042);
      if (v === 6 || v === 5) b.line([x, 0.76, z], [x + (i === 8 ? -0.62 : 0.8), y, z], 0.05, brass);
      if (i === 0 || i === 8) b.lantern(x, y, z, 0.114, 0.31);
      if (v === 2) b.blade(x, 0.61, z, 0.48, 1.22, iron, 0, 0.062);
    });
    b.pipe(pts, 0.053, trim);
    if (v === 4) b.box(0, 0.943, z, w, 0.223, 0.118, wood);
    if (v === 6) row(8, (u) => b.line([u * w - 0.536, 1.558, z], [u * w + 0.536, 0.811, z], 0.081, steel));
    b.curve((u) => [w * (u - 0.5), 0.107 + 0.515 * sin(PI * u), z], 0.126, v === 3 ? bone : iron, v === 3 ? 6 : 9);
    if (v === 3 || v === 0) row(5, (u) => b.arch(w * u, 0.12, z, 2.24, 0.58, v === 3 ? bone : brass, 0.036));
  }
}
function stairs(b) {
  stairWings(b,[12,15,12,14,13,8][b.v]);
  if(b.fine) tread(b);
  const { w, h, d, v, trim } = b;
  const n = [12, 15, 12, 1, 13, 8][v];
  if (n === 1) {
    const pitch = Math.atan2(h, d);
    b.box(0, h / 2, 0, w, 0.185, Math.hypot(d, h), iron, 0, pitch);
    row(14, (u) => b.box(0, h * (0.5 - u) + 0.119, u * d, w - 0.13, 0.06, 0.09, trim, 0, pitch));
    return;
  }
  row(n, (u, i) => {
    const top = (h * (n - i)) / n;
    const width = w * (v === 4 ? 0.84 + 0.12 * cos(i * 4) : 1);
    b.box(0, top * 0.5, u * d, width, top, d / n, i % 2 ? slate : iron);
    b.box(0, top - 0.026, (u + 0.5 / n) * d, width, 0.052, 0.065, trim);
  });
  if (v === 2 || v === 1)
    for (const s of sides) {
      const p = (t) => [s * w * 0.47, h * (1 - t) + 0.52, d * (t - 0.5)];
      b.line(p(0.03), p(0.97), 0.042, trim);
      row(6, (u) => b.line(p(0.5 + u), [s * w * 0.47, h * (0.5 - u), u * d], 0.038, steel));
    }
}
function wall(b) {
  if(b.fine) parapet(b);
  const { k, w, h, d, v, trim } = b;
  const fence = k === "fence",
    cover = k === "barricade",
    broken = !fence && v === 6;
  const n = cover ? 4 : fence ? 10 : 6;
  battlements(b,n,broken);
  b.box(0, h * 0.061, 0, w, h * 0.122, d, black);
  row(n, (u, i) => {
    const x = u * w;
    const h1 = broken ? h * (0.33 + 0.94 * Math.abs(u)) : h * (0.74 + 0.041 * cos(i * 2.7));
    const width = w / n;
    if (!fence || v === 5)
      b.box(
        x,
        h1 * 0.5,
        0,
        width - 0.034,
        h1,
        d * 0.67,
        cover && v === 1 ? wood : slate,
        0,
        0,
        cover && v === 3 ? 0.11 * sin(i) : 0
      );
    if (fence && v === 2) {
      b.drum(x, 0, 0, 0.087, h1, iron, 5, 0.059);
      if (i < n - 1) b.curve((t) => [x + t * width, h * 0.65 - 0.27 * sin(t * PI), 0], 0.035, brass, 5);
      return;
    }
    for (const s of sides) {
      const z = s * d * 0.355;
      if (v === 4 || cover) b.line([x - width * 0.43, h * 0.19, z], [x + width * 0.43, h1, z], 0.064, trim);
      if (v === 3 && k === "wall") b.box(x, h * 0.538, z, width * 0.35, 0.093, 0.058, black);
      if (!cover && !fence && v === 5) b.cloth(x, h1, z * 1.23, width * 0.62, h1 * 0.67, red, s < 0 ? PI : 0);
    }
    if (!cover) b.drum(x, h1 - 0.117, 0, width * 0.37, 0.153, trim, 4, width * 0.44, 0.65);
    if (v === 2 && !fence) b.box(x, h1 + 0.18, 0, width * 0.69, 0.51, d * 0.82, black);
    else if (v === 7 || (v === 3 && fence)) b.blade(x, 0.06, 0, width * 0.62, h1 + 0.48, bone);
    else if (!cover || v === 0) b.drum(x, cover ? 0.09 : h1, 0, width * 0.128, h * 0.19, steel, 4, 0);
  });
  if (!broken && v !== 2) for (const e of [0.25, 0.61]) b.box(0, h * e, 0, w, 0.062, d * 0.762, trim);
  if (v === 1 || (v === 4 && cover)) {
    if (fence) row(5, (u) => b.blade(u * w, 0.21, 0, 0.413, h * 0.943, steel, 0, 0.075));
    else if (cover)
      row(4, (u, i) =>
        b.box(u * w, 0.887, 0, 0.872, i % 2 ? 0.716 : 0.367, 0.923, v === 1 ? wood : slate, 0.094 * sin(i))
      );
    else {
      b.box(0, 2.273, 0.353, w, 0.29, 0.556, iron);
      row(8, (u) => b.box(u * w, 2.608, 0.591, 0.206, 0.612, 0.117, brass));
    }
  }
  if (v === 4 && cover) for (const s of sides) b.box(s * 1.184, 1.131, 0, 0.123, 1.28, 0.15, steel, 0, 0, s * 0.542);
  if (k === "wall" && v !== 6)
    row(5, (u, i) => {
      const x = u * w;
      b.box(x, 1.591, 0.388, 0.133, 2.716, 0.121, iron);
      if (i % 2 !== 0) b.jewel(x, 2.318, 0.46, 0.115, 0.47, window);
    });
}
function gate(b) {
  archivolt(b);
  if(b.fine) crown(b);
  const { w, h, d, v, trim, k, light } = b;
  const portal = k === "portal";
  for (const s of sides) {
    const x = s * w * 0.41;
    b.turn(
      x,
      0,
      0,
      [
        [0, 0.96],
        [0.41, 0.84, trim],
        [h * 0.54, 0.47],
        [h * 0.59, 0.64, trim],
        [h * (v === 3 ? 0.74 : 0.96), 0]
      ],
      black,
      5,
      1.23
    );
    b.blade(x, h * 0.19, 0.22, -s * 1.34, h * 0.79, iron, 0, 0.26);
    if (!portal && v === 3) b.drum(x, 1, 0, 0.82, 4.7, slate, 6);
    for (const e of sides) b.lantern(x, h * 0.42, e * 0.94, 0.34, 0.81);
  }
  if (portal) {
    const y = h * 0.43,
      r = w * 0.395;
    for (const z of [-0.21, 0.21]) b.hoop(0, y, z, r, 0.176, trim, true, 18, 1.16);
    b.hoop(0, y, 0, r - 0.11, 0.061, [cold, window, violet, white, blood, brass][v], true, 24, 1.16);
    radial(12 + v, (a, i) => {
      if (v === 1 && i % 4 === 0) return;
      const p = (r0) => [r0 * sin(a), y + r0 * cos(a) * 1.16, 0];
      b.line(p(r * 0.89), p(r * (i % 3 ? 1.142 : 1.32)), 0.183, i % 2 ? iron : trim, 0.024, 5);
      if (v === 5 && i % 3 === 0) b.line(p(0.2), p(r), 0.038, gold);
    });
    b.box(0, 0.152, 0, w * 0.87, 0.304, d, iron);
  } else {
    for (const z of [-0.65, 0.65]) {
      b.arch(0, 0.12, z, w * 0.73, h * 0.91, trim, 0.29);
      b.arch(0, 0.1, z, w * 0.64, h * 0.82, v === 6 ? bone : iron, 0.16);
      b.jewel(0, h * 0.864, z, 0.41, 1.17, light);
      if (v === 2) b.cloth(0, h * 0.838, z * 1.26, 1.36, 2.22, red);
    }
    if (v === 1 || v === 5)
      row(9, (u, i) => {
        const x = u * w * 0.682;
        b.box(x, 3.54, 0, v === 1 ? 0.121 : 0.612, 7.04, 0.22, i % 2 ? black : iron);
        b.drum(x, 6.99, 0, 0.128, 0.86, trim, 4, 0);
      });
    if (v === 4) for (const e of sides) b.blade(e * w * 0.34, h * 0.49, 0, -e * 1.78, h * 0.42, bone, 0, 0.22);
    if (v === 6)
      for (const s of sides)
        row(5, (q, i) => b.blade(s * 3.052, 1.112 + i * 1.211, 1.043, -s * (0.687 + i * 0.186), 2.82, bone, 0, 0.079));
    if (v === 3) b.box(0, h * 0.862, 0, w, 0.779, d * 0.736, slate);
    if (v === 2) for (const e of sides) b.cloth(e * 2.886, h * 0.725, d * 0.397, 1.061, 4.117, red);
  }
}
export const paths = {
  road,
  plaza: road,
  crossing: road,
  canal: road,
  wall,
  gate,
  fence: wall,
  barricade: wall,
  portal: gate,
  bridge,
  stairs
};
