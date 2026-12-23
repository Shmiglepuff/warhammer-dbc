import { monument, resident } from "./monument.mjs";
import {
  iron,
  black,
  steel,
  slate,
  brass,
  gold,
  bone,
  red,
  green,
  wine,
  window,
  blood,
  glass,
  PI,
  TAU,
  sin,
  sides,
  row,
  radial,
  polar
} from "./form.mjs";
import { plane, talon, niche, seal, wire, chain } from "./filigree.mjs";

import { ridge, mask, boss } from "./gilding.mjs";

// A radially aligned arcade. The openings face the arena all around the rim,
// including the two unseated approach sectors.
function bay(b,point,a,width,height,base,rad,weight) {
  const {h,fine,trim}=b;
  const p=plane(point(.5,base,rad),a);
  for(const s of sides) {
    const arc=(t,q,f)=>p(s*(width*(1-t*t)+weight*q),h*height*(.45+.55*t),weight*f);
    const left=p(s*width,0);
    b.line(left,arc(0,0,0),weight,black,weight*.87);
    b.pipe([arc(0,0,0),arc(.5,0,0),arc(.8,0,0),arc(1,0,0)],weight,trim,4,weight*.63);
    if(!fine)continue;
    ridge(b,arc,6,iron,trim);
    if(weight>.1) {
      wire(b,t=>arc(t,1,.6),.033,brass,11,.026);
      wire(b,t=>arc(t,-1,.6),.049,steel,11,.023);
      b.turn(...left,[[0,.208],[.15,.24],[.24,.183,trim],[.644,.14],[.788,.198,trim]],iron,8);
    }
  }
}

function velarium(b,point,i) {
  const {fine,h,v,trim}=b,n=fine?5:1,m=fine?7:1;
  const panel=(u,t)=>point(u,.747-.089*t-.051*sin(t*PI)-(.048+.011*sin(i*3))*sin(PI*u)*(.48+t*.52),.96-.366*t);
  for(let k=0;k<n;k++)for(let j=0;j<m;j++) {
    const u=k/n,w=(k+1)/n,t=j/m,s=(j+1)/m;
    b.face(v===4?wine:i%2?red:wine,panel(u,t),panel(w,t),panel(w,s),panel(u,s));
  }
  b.line(point(0,.292,.969),panel(0,0),.05,gold);
  b.line(panel(0,0),panel(0,1),.059,trim);
  if(!fine)return;
  wire(b,t=>panel(t,1),.03,trim,8);
  wire(b,t=>panel(1,t),.03,brass,8);
  const peg=panel(.5,1);
  b.jewel(...peg,.075,h*.043,brass);
}

function terraces(b,n,r,pit) {
  const {fine,h,v,trim}=b;
  radial(n,(a,i)=>{
    const angle=TAU/n;
    const edge=(t,u,f)=>polar(a+angle*(.5+u*.285*(1-t*.913)),r*(.987-.063*t)+f*.1,h*(.097+.394*t));
    if(pit||i%3===0)ridge(b,edge,7,pit&&v===4?bone:iron,trim);
    if(!fine)return;
    const centre=a+angle*.5;
    if(pit) {
      const petal=(t,q,z)=>polar(centre+angle*(q*.35*(.07+.93*sin(PI*t))+.128*t),r*(.33+.292*t),h*(.163+z*.051));
      ridge(b,petal,6,v===3?red:black,trim);
      const post=plane(polar(centre,.936*r,h*.415),centre);
      boss(b,post,.135,trim,i%3?steel:b.light,8);
      if(v===2||v===1){
        const lock=polar(a,.571*r,h*.418);
        b.turn(...lock,[[-.064,.092],[0,.093,brass],[.041,.083],[.064,.021,steel]],iron,7);
      }
    } else {
      if(i===0||i===n/2)return;
      const jamb=(t,q,f)=>polar(a+q*.008,r*(.978-.047*t)+f*.05,h*(.109+.393*t));
      ridge(b,jamb,4,black,steel);
      if(i%3===0){
        const p=plane(polar(a,.961*r,h*.439),a);
        mask(b,p,.642,.948,v===2?bone:steel);
      }
    }
  });
  if(!fine)return;
  if(pit) {
    const y=h*(v===2||v===1?.416:.165);
    for(const f of [.19,.33,.449])b.hoop(0,y,0,r*f,.025,f===.33?trim:iron,false,18);
    if(v===2||v===1)b.drum(0,y-.061,0,.172,.143,iron,9,.084);
  }else{
    // Raised, asymmetric knife points around the central seal.
    radial(12,(a,i)=>{
      const p=(t,u,z)=>polar(a+.142*sin(t*PI)+u*.054*(1-.917*t),r*(.33+t*(i%2?.112:.148)),h*.157+.031*z);
      ridge(b,p,6,i%2?slate:iron,brass);
    });
  }
}

function tribuneFrame(b,n){
  const {fine,w,h,d,v,trim}=b;
  const covered=v%2===1;
  for(const s of sides){
    const p=plane([s*w*.498,0,0],s*PI/2);
    row(n,(q,i)=>{
      const top=((n-i)*h/(n+1))*(covered?.71:1);
      const rib=(t,u,z)=>p(-s*q*d+u*(.411-.259*t)*d/n,top*t,.123*z);
      ridge(b,rib,6,v===1?wine:slate,trim);
      if(!fine)return;
      const post=plane([s*w*.498,top*.619,q*d],s*PI/2);
      boss(b,(u,t,r)=>post(u,t,r+.107),Math.min(.146,top*.298),brass,i%3?iron:b.light);
      for(const e of sides) {
        const rail=(t,q,z)=>post(e*(.024+.091*t+.019*q),top*(.091+.217*t),.042+.028*z);
        ridge(b,rail,6,black,trim);
      }
    });
    if(!covered)continue;
    const support=(t,q,r)=>p(s*d*(.369-.569*t*t),h*(.572+.377*t+.016*q),r*.043);
    ridge(b,support,12,iron,trim);
    if(!fine)continue;
    for(const e of sides)wire(b,t=>support(t,e,.8),.021,brass,13,.017);
    mask(b,(q,t,r)=>p(s*d*.354+q,h*.694+t,r),.352,.631);
  }
  if(!fine)return;
  const level=n*h/(n+1)*(covered?.71:1);
  for(const f of [.128,.91])b.box(0,level*f,-d*.504,w,.083,.061,iron);
  row(6,(u,i)=>{
    const p=plane([u*w,level*.736,-d*.533],PI);
    if(covered)mask(b,p,.296,.456,steel,i%2?trim:b.light);
    else boss(b,p,.142,trim,black,9);
    if(covered) {
      const x=u*w;
      wire(b,t=>[x+w/12,h+.066-t*.251,(t*.727-.477)*d],.024,trim,8);
      for(const e of sides)wire(b,t=>[x+e*w/12*t,h-.253+.18*t*t,d*.247],.023,brass,7);
    }
  });
}

// Each column has a sculpted capital matching its role. The obelisks wear a
// burial mask, harbour masts carry curved stays, and the masonry columns end
// in a load-bearing, fluted collar.
function capital(b,n,r) {
  const {fine,h,k,v,trim}=b;
  const mast=k==="mast",tomb=k==="obelisk",ivory=k==="pillar"&&v===4;
  radial(n,(a,i)=>{
    const point=(t,u,z)=>polar(a+(u*.281+.051*sin(PI*t))*(1-.887*t),r*(.729-.224*t+.151*z),h*(.68+.267*t));
    ridge(b,point,8,ivory?bone:tomb?black:iron,trim);
    if(!fine)return;
    const claw=(t,u,z)=>polar(a+u*(.242-.194*t),r*(.953-.221*t+.068*z),h*(.023+.18*t));
    ridge(b,claw,7,ivory?bone:iron,steel);
    const f=plane(polar(a,.818*r,h*.119),a);
    for(const e of sides){
      const inlay=(t,u,z)=>f(e*(.053+.131*sin(PI*t)+.024*u),h*(.048+.484*t),-.116*t+.071*z);
      ridge(b,inlay,9,tomb?brass:black,steel);
    }
    const p=plane(polar(a,.691*r,h*.68),a);
    if(tomb||v===3)mask(b,(u,t,z)=>p(u,t,z+.127),.436,.74,ivory?bone:steel,i%2?trim:b.light);
    else boss(b,(u,t,z)=>p(u,.224+t,z+.101),.129,trim,i%3?black:b.light);
    const tie=plane(polar(a,.922*r,.181),a);
    boss(b,(u,t,z)=>tie(u,t,z+.039),.079,brass,black,7);
  });
  if(mast) for(const s of sides) {
    const x=s*(v===2?1.46:.958);
    const bow=(t,u,z)=>[x*t,h*(.476+.389*t)+.053*u-.133*sin(t*PI),.063*z];
    ridge(b,bow,12,iron,trim);
    if(!fine)continue;
    wire(b,t=>[x*t,h*(.97-.11*t)-.186*sin(t*PI),0],.024,brass,11);
    for(const t of [.4,.56,.72,.88])b.line(bow(t,0,0),[x*t,h*(.774+.09*t),0],.024,iron);
    b.hoop(x,h*.851,0,.116,.033,trim,true,13);
  }
  if(!fine)return;
  for(const f of [.029,.053,.092,.744,.779]){
    const radius=r*(f<.04?.985:f<.093?.823:.72);
    b.hoop(0,h*f,0,radius,.022,f<.093?brass:steel,false,18);
  }
  if(k==="pillar"&&v===5){
    radial(9,(a,i)=>b.line(polar(a,.426,h*.947),polar(a,.437,h*(1.021+.042*sin(i))),.047,i%2?iron:steel,.031));
  }
}


function reliquary(b) {
  const {w,d,v,fine,trim}=b;
  for(const s of sides) {
    const p=plane([0,.214,s*d*.393],s<0?PI:0);
    for(const e of sides){
      const cornice=(t,u,r)=>p(e*(.007+w*.454*t),.917+u*.098+.023*sin(PI*t),.15+r*.063);
      ridge(b,cornice,7,v===5?bone:iron,trim);
      const brace=(t,u,r)=>p(e*(1.298-.31*sin(PI*t*.84)+u*(.038+.067*t)),.813*t,.051*r);
      ridge(b,brace,7,v===3?steel:iron,brass);
      if(!fine)continue;
      wire(b,t=>brace(t,1,.92),.021,trim,9,.012);
      for(const q of [.17,.59,.892])b.jewel(...cornice(q,0,1.19),.036,.068,brass);
    }
    const p1=plane([s*w*.346,.154,0],s*PI/2);
    mask(b,(u,t,r)=>p1(u,t,r),.563,.841,v===5?bone:steel);
    if(!fine)continue;
    for(const e of sides){
      const wing=(t,u,z)=>p1(e*(.14+.446*t+u*(.119-.107*t)),.418+.378*t-.193*sin(t*PI),.063+.063*z);
      ridge(b,wing,8,iron,trim);
      b.jewel(...p1(e*.518,.239,.01),.033,.135,brass);
    }
    row(5,(q,i)=>boss(b,(u,t,r)=>p(q*w*.716+u,.106+t,.042+r),.094,brass,i%2?steel:trim,7));
    const top=(t,u,z)=>[w*(t-.5)*.844,1.216+.027*z,s*(.872-.049*u)];
    ridge(b,top,4,iron,steel);
    wire(b,t=>top(t,1,.6),.012,brass);
  }
  if(!fine)return;
  if(v<2) {
    radial(14,(a,i)=>{
      const flute=(t,u,z)=>polar(a+.119*t+u*.162,.306+.529*t+.07*z,1.216+.445*t);
      ridge(b,flute,6,i%2?black:iron,trim);
      b.jewel(...polar(a,.851,1.642),.042,.118,i%2?brass:b.light);
    });
    for(const r of [.49,.667])b.hoop(0,1.727,0,r,.009,v===1?brass:blood,false,17);
  } else if(v===2||v===4) {
    for(const s of sides) {
      const rail=(t,q,r)=>[s*(1.046-.994*t*t+q*.067),1.182+.584*t,-.751+r*.12];
      ridge(b,rail,9,iron,brass);
      wire(b,t=>rail(t,1,.73),.018,trim,11,.013);
    }
    b.drum(0,1.202,-.221,.356,.049,black,13,.291);
    b.hoop(0,1.246,-.221,.313,.021,trim,false,18);
  } else {
    row(7,(q,i)=>{
      const x=1.94*q;
      const bind=(t,u,r)=>[x+u*.042,1.457+.014*r,(t-.5)*1.038];
      ridge(b,bind,3,i%2?steel:brass,black);
      for(const s of sides)b.jewel(x,1.347,s*.526,.042,.183,trim);
    });
  }
}

function synapse(b) {
  const {v,fine,h}=b;
  const ivory=v===0||v===5||v===6;
  const n=6+v;
  radial(n,(a,i)=>{
    const twist=v===4?1.88:.391;
    const rise=2.077+.781*sin(i*1.722);
    // A fluted carapace with one central vein and recurved, articulated ribs.
    const rib=(t,u,z)=>{
      const centre=a+twist*t;
      const r=.717+.683*sin(t*PI)-t*(v%2?.527:.147);
      const y=.318+t*rise;
      if(v===6)return polar(a+u*(.197-.179*t),.481+.729*t+z*(.227-.21*t),.23+t*(1.883+.772*sin(i)));
      return polar(centre+u*(.154-.136*t),r+z*(.234-.212*t),y);
    };
    ridge(b,rib,13,ivory?bone:wine,ivory?steel:red);
    if(!fine)return;
    const attach=f=>plane(rib(f,0,.967),a+twist*f);
    for(const t of [.18,.341,.476,.58,.684]) {
      const p=attach(t), span=.19-.133*t;
      const plate=(u,q,r)=>p(u*span,.194*u+q*.022,.064*sin(PI*u)+.032*r);
      ridge(b,plate,4,ivory?iron:red,ivory?bone:wine);
      if(v===1||v===3||v===5)b.jewel(...p(0,0,.006),span*.43,span*1.436,i%2?glass:blood);
    }
    for(const sign of sides)wire(b,t=>rib(t,sign*.59,.986),.018,ivory?slate:red,15,.003);
    const socket=plane(polar(a,1.318,.211),a);
    for(const s of sides)ridge(b,(t,q,r)=>socket(s*(.161-.051*t+.043*q),.524*t,.061+.181*sin(PI*t)+r*.054),7,wine,ivory?bone:red);
    if(v===1||v===2) {
      const flesh=(t,u,z)=>polar(a+.216*t+u*.167,.864+.221*sin(PI*t)-.659*t**6+.126*z,1.054+2.533*t);
      ridge(b,flesh,10,wine,red);
      b.jewel(...flesh(.618,.13,1.14),.089,.319,glass);
    }
  });
}

function siphon(b,x,r,pair) {
  const {fine,v,h,trim}=b;
  const toxic=v===2||v===5;
  const n=pair?4:8;
  radial(n,(a,i)=>{
    const twist=toxic?.671:.169;
    const tube=(t,u,z)=>polar(a+twist*sin(PI*t)+u*.124,r*(.898+.193*sin(t*PI)+z*.059),h*(.126+.717*t),x,0);
    ridge(b,tube,11,toxic?bone:iron,trim);
    if(!fine)return;
    for(const s of sides) wire(b,t=>tube(t,s,.83),r*.017,steel,12,.012);
    const port=(t,u,r0)=>polar(a+u*.194,r*(.833-.237*t+.077*r0),h*(.806+.093*t),x,0);
    ridge(b,port,4,black,brass);
    const p=plane(polar(a,r*.947,.29,x,0),a);
    boss(b,(u,t,z)=>p(u,t,z+.011),r*.102,steel,v===6?b.light:trim,9);
    const side=plane(polar(a,r*.886,h*.789,x,0),a);
    boss(b,side,r*.117,brass,i%2?iron:b.light,10);
    if(i%2===0) {
      // Mechanical pressure gauge, skewed pointer and two feed hoses.
      const gauge=plane(tube(.472,0,1.04),a+twist);
      const dial=r*.18;
      boss(b,gauge,dial,brass,steel,14);
      b.line(gauge(0,0,dial*.472),gauge(.36*dial,.453*dial,dial*.446),dial*.069,red,dial*.028);
      for(const s of sides)wire(b,t=>gauge(s*dial*(.492+.36*sin(t*PI)),-dial*(.773+t*1.79),-.11*t),.023,brass,8);
    }
    const rib=(t,u,z)=>polar(a+.17*t+u*.119,r*(.527-.341*t),h*.934+z*.076,x,0);
    ridge(b,rib,4,steel,trim);
  });
  if(!fine)return;
  b.turn(x,h*.928,0,[[0,r*.392],[.052,r*.416,trim],[.079,r*.349],[.103,r*.31,brass],[.126,r*.193,toxic?glass:iron]],black,14);
  b.hoop(x,h*.942,0,r*.384,.025,steel,false,14);
  if(pair)for(const e of sides)wire(b,t=>[x*(1-t),h*(.939-.156*t*t),e*.177],.039,brass,9);
}

function galleries(b,n,r,tiers,pit) {
  const {h,v,trim}=b;
  const span=TAU/n;
  // The arcades follow the local tangent. Leave two unobstructed approaches
  // through the terraces, with darker windows beneath the upper seating.
  radial(n,(a,i)=>{
    const centre=a+span/2;
    const p=plane(polar(centre,r*.948,h*.124),centre);
    if(!pit&&(i===0||i===n/2)) {
      for(const s of sides) {
        const x=s*r*span*.42;
        const q=plane(p(x,0,0),centre);
        talon(b,q,.29,h*.57,-s*.62,black,trim);
        b.lantern(...q(0,h*.23,.18),.152,.531,b.light);
      }
      return;
    }
    niche(b,p,r*span*.664,h*.322,i%3?black:b.light);
    const point=(t,y,r0)=>polar(a+t*span,r*r0,h*y);
    if(pit) {
      talon(b,plane(point(.11,.35,.86),centre+PI/2),.159,h*.333,.52,v===4?bone:iron,trim);
      wire(b,t=>point(t,.448,.812),.046,brass,7);
    } else {
      // Separate seat lips, narrow aisles and a continuous brass balustrade.
      for(let j=0;j<tiers;j++) {
        const y=.161+.323*(j+1)/tiers,r0=.588+.33*j/tiers;
        b.line(point(.07,y,r0),point(.93,y,r0),.033,j%2?black:brass);
        if(v!==5 || j%2===0) b.line(point(.5,y,r0+.004),point(.5,y,r0+.31/tiers),.023,black);
      }
      if(v!==5) {
        for(const q of [.106,.894]) b.line(point(q,.457,.914),point(q,.554,.924),.041,iron);
        wire(b,t=>point(t,.554,.924),.038,steel,4);
      }
      if(i%3===0) {
        talon(b,plane(point(0,.499,.917),a+PI/2),.391,h*(v===6?.19:.39),.997,iron,trim);
        for(const s of sides) wire(b,t=>point(s*.233*sin(t*PI),.542+t*.245,.927-.033*t),.047,trim,9,.013);
      }
    }
    b.line(point(0,.121,.966),point(0,.486,.928),pit?.046:.097,black,.029,5);
  });
  if(pit) {
    for(const f of [.56,.585,.606]) b.hoop(0,h*.173,0,r*f,.017,f===.585?steel:trim,false,24);
  } else seal(b,0,h*.167,0,r*.302,10);
}

function stalls(b,n) {
  const {v,w,h,d,trim}=b;
  row(n,(q,i)=>{
    const y=((n-i)*h/(n+1))*(v%2?.71:1)+.043;
    row(6,(u,j)=>{
      const x=u*w,z=q*d;
      const p=plane([x,y,z]);
      const cover=(i+j+v)%3?iron:wine;
      wire(b,t=>p(.36*Math.cos(PI*t),.03+.124*sin(PI*t),-.132),.065,cover,9,.065);
      for(const s of sides) {
        wire(b,t=>p(s*.387,.137*sin(t*PI),.182-.356*t),.031,trim,7,.029);
        b.drum(...p(s*.388,0,.172),.044,.096,brass,5,.029);
      }
    });
  });
  row(6,u=>niche(b,plane([-u*w,.1,-d*.502],PI),.84,h*(v%2?.42:.63),black));
}

function column(b,n,r) {
  const {trim,h,k}=b;
  for(const f of [.07,.103,.117,.681,.718,.746]) {
    const rr=r*(f<.2?.842:f<.71?(k==="mast"?.297:.584):.726);
    b.hoop(0,h*f,0,rr,.033,trim,false,17);
  }
  radial(n,(a,i)=>{
    const p=plane(polar(a,.758*r,h*.087),a);
    niche(b,p,.399*r,h*.421,i%2?black:b.light);
    talon(b,plane(polar(a,.631*r,h*.616),a+PI/2),.169,h*.266,.291,black,steel);
    for(const s of sides) {
      wire(b,t=>polar(a+s*.146*sin(t*PI),r*(.806-(k==="mast"?.534:.25)*t),h*(.09+.61*t)),.041,
        s>0?iron:brass,14,.017);
    }
  });
}

function offerings(b) {
  const {w,d,trim}=b;
  for(const s of sides) {
    row(5,(u,i)=>niche(b,plane([u*w*.666,.23,s*d*.384],s<0?PI:0),.306,.672,i%2?black:trim));
    for(const e of sides) {
      const x=s*w*.382,z=e*d*.311;
      b.turn(x,.178,z,[[0,.163],[.067,.151],[.128,.104,trim],[.674,.078],[.739,.133,trim],[.826,.149]],iron,11);
      b.hoop(x,.853,z,.136,.013,brass,false,11);
    }
    chain(b,plane([0,.963,s*d*.442]),w*.74,.422,13);
    if(b.v===2||b.v===4) talon(b,plane([s*.949,1.114,-.695]),.229,1.096,-s*.58,black,brass);
  }
  if(b.v===1||b.v===0) {
    b.hoop(0,1.683,0,.876,.041,trim,false,18);
    radial(14,a=>wire(b,t=>polar(a+t*.176,.277+.59*t,1.207+.467*t),.027,steel,7,.013));
  }
}
function arena(b) {
  const { w, h, d, k, v, trim, light } = b;
  const pit = k === "pit",
    r = w / 2,
    n = pit ? 10 + v * 2 : 18 + v * 2;
  b.drum(0, 0, 0, r, h * 0.122, black, n, r * 0.984);
  b.drum(0, h * 0.123, 0, r * 0.78, h * 0.031, pit ? (v === 3 ? wine : black) : slate, n);
  b.hoop(0, h * 0.158, 0, r * 0.49, r * 0.014, v === 1 ? red : trim, false, n);
  if (!pit) {
    b.hoop(0, h * 0.158, 0, r * 0.32, 0.052, brass, false, 16);
    radial(6, (a, i) =>
      b.face(
        i % 2 ? brass : iron,
        polar(a - 0.53, 0.673, h * 0.159),
        polar(a + 0.53, 0.673, h * 0.159),
        polar(a, 2.44, h * 0.159)
      )
    );
  }
  const start = pit ? 0.632 : 0.588,
    tiers = pit ? 1 : 3 + (v % 3);
  terraces(b,n,r,pit);
  if(b.fine) galleries(b,n,r,tiers,pit);
  radial(n, (a, i) => {
    const angle = TAU / n;
    const point = (u, y, r0) => polar(a + u * angle, r0 * r, h * y);
    if (!pit && (i === 0 || i === Math.floor(n / 2))) {
      bay(b,point,a+angle/2,r*.1295,.398,.12,.781,.162);
      return;
    }
    for (let j = 0; j < tiers; j++) {
      const y = 0.161 + (0.323 * j) / tiers,
        t = y + 0.323 / tiers;
      const inner = start + (0.33 * j) / tiers,
        outer = inner + 0.33 / tiers;
      b.face(j === 0 ? iron : slate, point(0, y, inner), point(1, y, inner), point(1, t, inner), point(0, t, inner));
      b.face(i % 5 ? iron : trim, point(0, t, inner), point(0, t, outer), point(1, t, outer), point(1, t, inner));
      if (!pit && j === 0)
        b.box(...point(0.5, y + 0.043, inner - 0.008), 0.391, 0.079, 0.081, i % 3 ? black : light, a + angle / 2);
    }
    b.face(
      i % 4 ? black : slate,
      point(0, 0.104, 0.963),
      point(1, 0.104, 0.963),
      point(1, 0.484, 0.919),
      point(0, 0.484, 0.919)
    );
    b.line(point(0, 0.493, 0.927), point(1, 0.493, 0.927), r * 0.022, trim);
    if (pit) {
      if (v === 4 || v === 0)
        b.line(point(0.5, 0.422, 0.766), point(0.5, 0.892, 0.464), 0.133, v === 4 ? bone : steel, 0.011);
      if (v === 2 || v === 1) b.line(point(0, 0.415, 0.762), point(0, 0.415, 0.013), 0.045, brass);
      if (v === 2 && i === 0) b.hoop(0, 0.622, 0, 1.164, 0.057, steel, false, 12);
      if (v === 3) b.jewel(...point(0.5, 0.603, 0.833), 0.136, 0.573, blood);
      return;
    }
    if (i % 3 === 0) {
      b.turn(
        ...point(0, 0.102, 0.946),
        [
          [0, 0.467],
          [h * 0.47, 0.362],
          [h * 0.494, 0.433, trim],
          [h * (v === 6 ? 0.59 : 0.857), 0]
        ],
        iron,
        5
      );
      b.cloth(...point(0, 0.568, 0.998), r * 0.129, h * 0.275, v === 2 ? green : red, a);
      if (v === 1 || v === 2)
        b.blade(...point(0.5, 0.381, 0.905), 1.69, h * 0.526, v === 2 ? bone : iron, a + PI / 2, 0.233);
    }
    if (v === 3 || (v === 4 && i % 3 === 0)) {
      velarium(b,point,i);
    }
    if (v === 5 || v === 0) {
      bay(b,point,a+angle/2,r*angle*.411,v===5?.312:.163,.482,.907,.057);
      b.line(point(0.5, 0.479, 0.927), point(0.5, 0.731, 0.848), 0.128, v === 5 ? bone : steel, 0.012);
    }
  });
}
function tribune(b) {
  const { w, h, d, v, trim } = b;
  const n = 4 + v;
  tribuneFrame(b,n);
  if(b.fine) stalls(b,n);
  row(n, (q, i) => {
    const top = (((n - i) * h) / (n + 1)) * (v % 2 ? 0.71 : 1);
    b.box(0, top * 0.5, q * d, w, top, d / n, slate);
    b.box(0, top, q * d, w + 0.062, 0.069, d / n - 0.018, trim);
    if (v === 2 || v === 4)
      row(6, (u, j) => b.box(u * w, top + 0.128, q * d, 0.631, 0.214, 0.238, (i + j) % 3 ? iron : wine));
  });
  if (v === 1 || v === 3) {
    for (const s of sides) b.drum(s * 0.46 * w, 0, -0.361 * d, 0.119, h, brass, 5, 0.076);
    row(6, (q, i) => b.box(q * w, h, -d * 0.113, w / 6 - 0.017, 0.114, d * 0.727, i % 2 ? trim : red, 0, 0.136));
    b.cloth(0, h - 0.065, d * 0.248, w * 0.223, h * 0.391, wine);
  }
}
function pillar(b) {
  const { k, v, w, h, trim, light } = b;
  const mono = k === "obelisk",
    mast = k === "mast";
  const radius = w * 0.5,
    n = [6, 8, 5, 4, 7, 9][v],
    cap = v === 1 || v === 5 || mast;
  capital(b,n,radius);
  if(b.fine) column(b,n,radius);
  b.turn(
    0,
    0,
    0,
    [
      [0, radius],
      [0.17, radius, trim],
      [0.34, radius * 0.79],
      [0.5, radius * 0.813, trim],
      [h * 0.71, radius * (mast ? 0.239 : 0.53)],
      [h * 0.741, radius * 0.666, trim],
      [h * 0.78, radius * 0.726],
      [h, cap ? radius * 0.524 : 0, mono ? iron : black]
    ],
    mono ? black : slate,
    n
  );
  radial(n, (a, i) => {
    const p = (r, t, q = 0) => polar(a + t * q, r * radius, h * t);
    if (v === 2 || v === 4)
      b.curve(
        (t) => p(0.81 - 0.26 * t, 0.047 + 0.779 * t, v === 4 ? 0.772 : 0.399),
        0.069,
        v === 4 ? bone : steel,
        6,
        0.047
      );
    else if (i % 2 === 0) b.line(p(0.827, 0.08), p(0.57, 0.692), 0.05, trim, 0.021);
    if (mono && i % 2 === 0) b.jewel(...p(0.708, 0.341), 0.091, h * 0.187, light);
  });
  if (v === 3 || (v === 0 && mono)) b.hoop(0, h * 0.628, 0, 0.91, 0.057, brass, true);
  if (mast) {
    b.lantern(0, h, 0, 0.383, 0.97, light);
    for (const s of sides) {
      const x = s * (v === 2 ? 1.46 : 0.958);
      b.line([0, h * 0.774, 0], [x, h * 0.864, 0], 0.073, brass);
      if (v === 1 || v === 3) b.lantern(x, h * 0.859, 0, 0.193, 0.691, window);
      else b.cloth(x * 0.797, h * 0.848, 0, 0.56, h * 0.293, red);
    }
  }
}
function altar(b) {
  reliquary(b);
  if(b.fine) offerings(b);
  const { v, w, h, d, trim, light } = b;
  b.box(0, 0.1, 0, w, 0.2, d, slate);
  b.box(0, 0.54, 0, w * 0.691, 0.917, d * 0.763, v === 5 ? bone : black);
  b.box(0, 1.087, 0, w * 0.927, 0.255, d * 0.937, trim);
  if (v === 0 || v === 1)
    b.turn(
      0,
      1.204,
      0,
      [
        [0, 0.28],
        [0.48, 0.865, brass],
        [0.52, 0.762, v === 1 ? gold : blood]
      ],
      iron,
      8
    );
  if (v === 2 || v === 4) b.arch(0, 0.411, -d * 0.382, w * 0.771, 1.433, brass, 0.093);
  if (v === 3 || v === 5) b.box(0, 1.236, 0, w * 0.738, 0.429, d * 0.516, v === 5 ? bone : steel);
  if (v === 0) for (const e of sides) b.blade(e * 0.727, 1.048, -0.462, e * 0.578, 1.043, steel);
  if (v === 4) b.jewel(0, 1.496, -0.283, 0.266, 0.937, glass);
  if (v === 5) row(6, (q, i) => b.jewel(2.093 * q, 1.494, 0.293 * sin(i), 0.134, 0.349, bone));
  if (v === 3) b.box(0, 1.514, 0, 1.744, 0.078, 0.538, brass);
  row(3, (u, i) => b.box(w * u * 0.846, 0.573, d * 0.391, 0.091, 0.47, 0.121, i === 1 ? trim : iron));
  for (const s of sides) b.lantern(s * w * 0.382, 1.16, d * 0.302, 0.092, 0.567, light);
}
function growth(b) {
  synapse(b);
  const { w, h, d, v } = b;
  if(b.fine) radial(11,(a,i)=>{
    const spine=t=>polar(a+t*(v===4?1.31:.361),.763+.493*sin(t*PI),.286+t*(1.416+.45*sin(i)));
    wire(b,spine,.118,wine,16,.014);
    for(let j=0;j<4;j++) {
      const p=plane(spine(.24+j*.16),a+PI/2);
      talon(b,p,.095,.379,.205,v%2?red:bone,brass);
    }
  });
  b.turn(
    0,
    0,
    0,
    [
      [0, 1.34],
      [0.432, 1.48, wine],
      [0.634, 1.17, red],
      [0.83, 0.34, black]
    ],
    red,
    9
  );
  if (v === 2 || v === 1)
    b.turn(
      0,
      0.339,
      0,
      [
        [0, 0.378],
        [0.811, 0.797],
        [2.012, 1.061, red],
        [2.423, 0.791, wine],
        [3.356, 0.127, red]
      ],
      wine,
      8
    );
  radial(6 + v, (a, i) => {
    const A = (t) =>
      polar(
        a + t * (v === 4 ? 1.88 : 0.391),
        0.717 + 0.683 * sin(t * PI) - t * (v % 2 ? 0.527 : 0.147),
        0.318 + t * (2.077 + 0.781 * sin(i * 1.722))
      );
    if (v === 6) b.line(polar(a, 0.481, 0.23), polar(a, 1.21, 2.113 + 0.772 * sin(i)), 0.211, bone, 0.018);
    else b.curve(A, 0.164, v === 0 || v === 5 ? bone : red, 7, 0.019, 5);
    if (v === 2 || v === 4) b.face(wine, A(0.83), A(0.151), [0, 1.652, 0]);
    if (v === 3 || v === 1) b.jewel(...A(0.723), 0.31, 0.831, v === 3 ? glass : bone);
    if (v === 5) b.line(polar(a, 0.837, 0.661), polar(a, 0.38, 1.693), 0.153, bone, 0.02);
  });
}
function tank(b) {
  const { v, h, w, trim, light } = b;
  for (const s of v === 4 ? sides : [0]) {
    const x = s * 0.86,
      r = s ? 0.67 : 1.274;
    siphon(b,x,r,!!s);
    if(b.fine) {
      for(const f of [.161,.182,.763,.799]) b.hoop(x,h*f,0,r*.86,.031,brass,false,16);
      radial(s?5:10,(a,i)=>{
        const p=plane(polar(a,.811*r,.869,x,0),a);
        niche(b,p,r*.337,h*.521,i%2?glass:trim);
        wire(b,t=>polar(a+.36*sin(t*PI),r*(.818+.12*sin(PI*t)),h*(.157+.66*t),x,0),.042,steel,17,.028);
      });
    }
    b.turn(
      x,
      0,
      0,
      [
        [0, r],
        [0.3, r, trim],
        [0.67, r * 0.763, iron],
        [0.86, r * 0.842, trim],
        [h * 0.777, r * 0.771, [glass, wine, green, black, glass, green, slate][v]],
        [h * 0.801, r * 0.874, trim],
        [h * 0.919, r * 0.632, iron],
        [h * 0.932, r * 0.396, v === 5 ? black : trim]
      ],
      black,
      8
    );
    radial(4 + v, (a, i) => {
      const p = (u, t) => polar(a, u * r, t * h, x, 0);
      if (v === 2 || v === 5)
        b.curve((t) => p(0.699 + 0.39 * sin(t * PI), 0.161 + t * 0.743), 0.093, v === 2 ? bone : trim, 6, 0.039);
      else b.pipe([p(0.86, 0.141), p(0.944, 0.277), p(0.839, 0.632), p(0.86, 0.861)], 0.083, i % 2 ? trim : iron);
      if (i % 2 === 0) b.line(p(0.86, 0.278), p(0.829, 0.581), 0.029, light);
    });
    if (v === 6 || v === 3)
      b.pipe(
        [
          [x, h * 0.891, 0],
          [x + 0.26, h * 1.016, 0],
          [x + 1.327, h * 0.992, 0],
          [x + 1.575, h * 0.841, 0],
          [x + 1.575, 0.291, 0]
        ],
        0.155,
        brass,
        6
      );
  }
}
export const relics = {
  arena,
  pit: arena,
  tribune,
  citizen: resident,
  colossus: monument,
  pillar,
  mast: pillar,
  obelisk: pillar,
  altar,
  growth,
  tank
};
