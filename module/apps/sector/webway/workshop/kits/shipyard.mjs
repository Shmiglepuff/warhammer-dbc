// Shipwright and engine room details. Keep both working profiles on the
// same control lines so rails, sails and cable ends stay seated at distance.
import {iron,steel,black,slate,brass,gold,green,glass,red,wine,PI,TAU,
  sides,row,polar,radial,mix,add,sin,cos} from "./form.mjs";
import {talon,plane,wire,chain} from "./filigree.mjs";

export function wheel(b,x,y,z,r,n,m) {
  for(const s of sides)b.hoop(x,y,z+s*r*.069,r*.901,r*.037,black,true,n*2);
  b.hoop(x,y,z+r*.08,r*.413,r*.028,m,true,n*2);
  b.hoop(x,y,z+r*.209,r*.208,r*.033,brass,true,n*2);
  b.jewel(x,y,z+r*.218,r*.113,r*.266,b.light,.417);
  radial(n,a=>{
    const point=(t,k,q)=>[x+sin(a+t)*r*k,y+cos(a+t)*r*k,z+q*r];
    b.line(point(0,.923,.096),point(0,.923,.151),r*.045,steel,r*.039,7);
    wire(b,t=>point(.8*PI*t/n,.256+.604*t,.073),r*.024,brass,6,r*.017);
    b.face(iron,point(0,.269,.081),point(0,.911,.066),point(.74*PI/n,.851,.079),point(.33*PI/n,.469,.076));
  });
}

export function winch(b) {
  const {v,w,h,d,fine,trim}=b;
  const crane=b.k==="crane";
  if(crane){
    const y=h*.553;
    for(const s of v===2?sides:[0]){
      const tip=[s*1.43,v===4?h*.987:h*.763,2.788];
      const root=[s*.346,y,-.972],mid=[s*.897,y+1.18,1.292];
      const line=t=>t<.62?mix(root,mid,t/.62):mix(mid,tip,(t-.62)/.38);
      const girder=t=>add(line(t),[0,-.138-.425*(1-t),0]);
      const load=add(tip,[0,-(v===3?4.637:2.178+.427*v),0]);
      b.pipe([girder(0),girder(.62),girder(1)],.108,black,5,.071);
      b.drum(...add(load,[0,-.117,0]),.156,.264,iron,7,.131);
      b.line(add(tip,[.101,0,0]),add(load,[.097,0,0]),.017,brass);
      if(!fine)continue;
      for(const j of sides) {
        const flank=[j*.121,0,0];
        row(8,(_,i)=>{
          b.line(add(line(i/8),flank),add(girder((i+1)/8),flank),.031,steel);
          b.line(add(girder(i/8),flank),add(line((i+1)/8),flank),.021,iron);
        });
        b.line(add(tip,[j*.208,0,0]),add(tip,[j*.287,0,0]),.141,iron,.114,8);
        b.pipe([add(load,[0,-.039,0]),add(load,[j*.238,-.257,.073]),add(load,[j*.201,-.393,.06]),
          add(load,[j*.044,-.513,0])],.039,steel,6,.007);
      }
      b.hoop(...add(load,[0,.137,0]),.141,.036,trim,false,12);
      b.hoop(...add(load,[0,.247,0]),.106,.037,steel,true,12);
      if(v===5)for(const e of sides)b.line(load,add(load,[e*.608,-.572,.189]),.021,brass);
    }
    if(!fine)return;
    for(const e of sides){
      const x=e*.713;
      b.line([0,y,-.709],[x,y,-.709],.249,iron,.271,10);
      row(6,t=>b.line([x+t*.419,y,-.709],[x+t*.419+.049,y,-.709],.307,trim,.307,10));
    }
    radial(12,(a,i)=>{
      const P=(r,t)=>polar(a,r,t,0,-1.03);
      b.line(P(1.48,.327),P(.674,y*.807),.068,i%2?steel:trim,.024);
      b.drum(...P(1.359,.361),.076,.118,brass,6,.058);
    });
  }else{
    const deck=v===1?h*.382:.143;
    for(const e of sides){
      const x=e*w*.395;
      b.line([x,deck,-1.336],[x,h*.931,-1.336],.049,brass);
      b.line([x,deck,1.336],[x,h*.931,1.336],.049,brass);
      b.box(x,deck+.604,0,.089,.147,3.271,black);
      for(const s of sides)b.line([x,deck,s*1.531],[x,deck+.641,s*1.531],.067,iron);
      if(!fine)continue;
      b.line([x,deck+.523,-1.536],[x,deck+.523,1.536],.027,brass);
      row(7,t=>b.box(x,deck+.331,t*3.085,.057,.469,.107,iron));
      b.box(x*.713,deck+.118,0,.136,.049,d*.879,black);
      for(const s of sides) {
        const z=s*1.336;
        b.hoop(x,deck+.317,z,.118,.043,iron,true,11);
        b.line([x,deck+.371,z],[x,deck+.501,z],.081,trim,.064,8);
        b.drum(x,deck+.214,z,.112,.087,steel,6);
      }
      b.drum(e*1.211,h*.95,0,.381,.201,trim,8,.35);
      b.hoop(e*1.211,h*.963,0,.401,.034,iron,false,14);
    }
    if(fine){
      row(13,(t,i)=>b.box(0,deck+.125,t*d*.86,2.81,.027,.161,i%2?slate:iron));
      row(9,t=>b.box(t*w*.719,h*.958,0,.157,.091,d*.803,iron));
    }
  }
}

export function pier(b) {
  const {v,trim,fine}=b;
  const span=v===3?1.83:2.926;
  b.box(0,.557,-1.835,11.827,.159,.219,trim);
  for(const s of sides){
    const x=s*(v===3?4.97:4.39),rail=x+s*span*.366;
    for(const z of [-1.46,1.12,3.64]){
      b.drum(rail,.734,z,.113,z>3?.726:.424,iron,5,.083);
      if(fine){
        b.hoop(rail,.833,z,.121,.023,brass,false,11);
        b.drum(rail,z>3?1.409:1.101,z,.148,.061,trim,8);
      }
    }
    if(!fine)continue;
    for(const e of sides){
      const tx=x+e*.42*span;
      b.box(tx,.497,.373,.152,.213,7.238,black);
      row(11,(t,i)=>{
        const z=.417+t*6.831;
        b.box(tx,.749,z,.153,.082,.327,steel);
        b.drum(tx,.793,z,.031,.028,i%3?iron:b.light,6);
      });
    }
    chain(b,(u,t,z)=>[rail+z,1.103+t,-.17+u],2.572,.271,14);
    chain(b,(u,t,z)=>[rail+z,1.274+.136*u+t,2.382+u],2.52,.265,14);
    for(const height of [.823,1.137,2.236,2.714])b.hoop(x,height,-3.16,.779-.158*height,.047,brass,false,13);
    b.curve(t=>[x-s*1.136*t,.86+1.973*(1-t)**3,-3.162],.099,iron);
    talon(b,plane([s*2.013,.607,-3.041]),.296,2.768,s*.446,iron,trim);
    b.curve(t=>[s*2.11*(1-t*t),.662+3.031*t,-3.081],.063,brass,12,.029);
  }
  if(fine)row(9,t=>b.box(2.768*t,.601,-2.047,.189,.077,.327,black));
  if(fine)for(const x of [-.702,0,.702])b.jewel(x,3.617-Math.abs(x)*.272,-3.018,.107,.52,b.light);
}

// Keel and deck meet along one continuous gunwale. The skin is split into
// strakes with an inset under the upper chine and separate ventral armour.
export function hull(b,rings) {
  const {fine,trim,v}=b;
  const sections=[...rings];
  if(fine)for(let i=rings.length-2;i>=0;i--){
    const p=mix(rings[i],rings[i+1],.5);
    p[1]+=.049;
    sections.splice(i+1,0,p);
  }
  for(const s of sides){
    const at=(i,t,q=0)=>{
      const [z,w,h]=sections[i];
      return [s*w*t,h+q,z];
    };
    const contour=fine?[[0,-.436],[.26,-.401],[.782,-.242],[.928,-.133],[.963,-.121],
      [.971,-.072],[1,0],[.946,.063],[.846,.06],[.826,.031],[.651,.055],[0,.077]]
      :[[0,-.436],[.806,-.213],[1,0],[.864,.041],[0,.077]];
    const colors=fine?[black,iron,slate,brass,black,iron,trim,steel,black,iron,black]:[iron,black,trim,slate];
    const end=sections.length-1;
    for(let i=0;i<end;i++) {
      for(let j=1;j<contour.length;j++){
        const a=contour[j-1],z=contour[j];
        const pts=[at(i,...a),at(i,...z),at(i+1,...z),at(i+1,...a)];
        b.face(colors[j-1],...(s>0?pts:pts.reverse()));
      }
      b.line(at(i,1,.056),at(i+1,1,.056),.033,trim);
      if(fine){
        b.line(at(i,.169,-.432),at(i+1,.169,-.432),.039,brass);
        b.line(at(i,.677,.067),at(i+1,.677,.067),.019,brass);
        if(i>0&&i<end-1){
          b.pipe([at(i,.267,-.413),at(i,.811,-.233),at(i,.938,-.133),at(i,1.013,.061)],.032,steel);
          b.jewel(...at(i,1.012,-.056),.054,.165,i%2?trim:b.light);
        }
      }
    }
    for(const i of [0,end])for(let j=1;j<contour.length;j++)
      b.face(black,at(i,0,-.116),at(i,...contour[j-1]),at(i,...contour[j]));
    b.pipe([[s*.517,.628,1.27],[s*.414,.811,2.418],[s*.071,.87,3.476]],.065,iron,4,.013);
    if(!fine)continue;
    const jet=[s*.714,.41,-2.923];
    b.hoop(...jet,.237,.046,black,true,19);
    b.hoop(...add(jet,[0,0,-.035]),.223,.022,trim,true,18);
    b.hoop(...add(jet,[0,0,-.067]),.174,.025,b.light,true,18);
    radial(9,a=>{
      const p=r=>add(jet,[r*sin(a),r*cos(a),-.061]);
      b.line(p(.142),p(.254),.025,steel,.017);
    });
    for(const t of [.18,.38,.58,.78]){
      const z=-2.847+1.707*t;
      b.hoop(s*.714,.411,z,.217-.084*t,.022,brass,true,14);
    }
    b.pipe([[s*.472,.759,-1.552],[s*.549,.744,-1.221],[s*.596,.721,-.542],[s*.483,.689,.269]],.116,iron,7,.03);
    b.curve(t=>[s*(.47+.204*sin(t*PI)),.786+.257*sin(t*PI),-1.621+t*1.741],.048,trim);
    b.curve(t=>[s*(1.008+.381*t),.61+.129*t,-1.987-.843*t],.029,brass);
    talon(b,plane([s*1.332,.794,-2.738],s*.71),.113,.437,s*.175,iron,trim);
    if(v===1||v===4) {
      for(const z of [.77,.891,1.14,1.814,2.482])b.hoop(s*.791,.643,z,.139-.034*z,.019,trim,true,10);
    }
    if(v===3||v===6)row(3,u=>{
      const z=u*2.431+.849;
      for(const t of sides)b.box(s*.543,.903,z+t*.202,.041,.578,.063,black);
      b.box(0,1.169,z+s*.202,1.102,.043,.063,black);
      // Cross straps, handles, and locking plates on the hold.
      for(const sign of sides){
        b.line([s*.55,.697,z+sign*.189],[s*.55,.897,z],.018,brass);
        b.line([s*.55,1.104,z+sign*.189],[s*.55,.897,z],.018,brass);
        b.line([s*.504,1.184,z+sign*.184],[0,1.184,z],.015,brass);
        b.jewel(s*.568,.703,z+sign*.202,.017,.041,steel);
        b.jewel(s*.568,1.113,z+sign*.202,.017,.041,steel);
      }
      b.box(s*.554,.897,z,.037,.129,.124,steel);
      b.jewel(s*.574,.897,z,.039,.096,b.light);
      b.pipe([[s*.383,1.181,z-.071],[s*.383,1.24,z-.054],[s*.383,1.24,z+.054],[s*.383,1.181,z+.071]],.017,iron,6);
    });
  }
  if(fine){
    row(9,u=>b.box(0,.581,.413+u*.88,1.1,.042,.049,steel));
    b.turn(0,.984,-1.08,[[0,.413],[.039,.387,brass],[.098,.322],[.181,.231,glass],[.216,.099]],black,10,1.31);
    b.hoop(0,1.041,-1.081,.371,.021,trim,false,18,1.31);
    b.jewel(0,.798,2.76,.121,.411,b.light);
  }
}

export function sailcloth(b,s) {
  const p=(u,t)=>{
    const a=mix([0,2.412,-.462],[s*1.212,1.681,-1.872],u);
    const c=mix([0,.881,0],[s*.901,.901,-1.086],u);
    const billow=sin(PI*t)*sin(PI*u);
    return add(mix(a,c,t),[s*.19*billow,-.038*sin(PI*u),.226*billow+.029*sin(u*13+t)*sin(PI*t)]);
  };
  const n=b.fine?15:4,cloth={...(s>0?red:green),mt:2.33};
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const u=i/n,t=j/n,v=(i+1)/n,w=(j+1)/n;
    b.face(b.fine&&(i===0||j===n-1)?brass:cloth,p(u,t),p(u,w),p(v,w),p(v,t));
  }
  for(const k of [0,1]) {
    b.curve(t=>p(t,k),.029,b.trim,5,.021);
    if(b.fine)b.curve(t=>p(k,t),.024,black,8,.012);
  }
  if(b.fine){
    for(const u of [.174,.441,.772,.939])b.curve(t=>p(u,t),.012,brass,10,.007);
    b.curve(t=>p(.524+.201*sin(TAU*t),.452+.294*cos(TAU*t)),.016,gold,19);
    b.line(p(1,0),[s*1.363,.839,-2.68],.013,steel);
  }
}

export function dynamos(b){
  const {w,d,h,v,k,fine,trim}=b;
  const big=k==="engine";
  const r=big?1.42:.748;
  b.drum(0,h*.524,0,r*.939,h*.056,brass,8,r*.971);
  b.drum(0,h*.58,0,r*.796,h*.102,black,8,r*.633);
  for(const s of sides){
    const x=s*w*.382;
    b.line([x,.392*h,-.107],[x*.614,.389*h,-d*.274],r*.12,trim);
    if(!fine)continue;
    const y=.099+h*(v%2?.741:.501);
    b.turn(x,y-.07,0,[[-.064,r*.259],[0,r*.298],[.036,r*.291,brass],[.123,r*.176],[.163,r*.096]],black,9);
    b.hoop(x,y+.028,0,r*.234,.035,steel,false,12);
    b.pipe([[x,y+.102,0],[x-.158*s,y+.147,-r*.297],[x*.741,h*.76,-r*.362],[0,h*.659,0]],.045,iron,7);
    for(const z of [-.242,.233]){
      b.curve(t=>[x*(1-.906*t),h*(.151+.534*t*t),d*(z+.079*sin(t*PI))],r*.061,trim,9,r*.027);
    }
    const p=plane([s*w*.264,.148*h,d*.252],s*.8);
    talon(b,p,r*.136,h*.282,s*r*.161,black,brass);
  }
  if(!fine)return;
  for(const z of [.621,.656])b.hoop(0,h*z,0,r*.722,.042,trim,false,19);
  radial(9,(a,i)=>{
    const p=(u,t)=>polar(a,r*u,t*h);
    b.pipe([p(.704,.683),p(.673,.727),p(.529,.751),p(.289,.779)],r*.037,i%2?steel:trim,6,.019);
    b.jewel(...p(.689,.692),r*.066,h*.048,brass);
    b.line(p(.98,.189),p(.805,.431),r*.028,steel);
  });
}

// Flange rings follow the original curved centreline. The elbow receives
// two orthogonal sets so its end falls on the same socket as a straight run.
export function conduit(b,x,y,z,r,axis,end=false) {
  const {fine,trim}=b;
  const at=(d,u=0,v=0)=>axis==="x"?[x+d,y+v,z+u]:[x+u,y+v,z+d];
  b.line(at(-.104),at(.104),r*1.103,trim,r*1.103,fine?12:7);
  if(!fine)return;
  for(const s of sides){
    b.line(at(s*.087),at(s*.121),r*1.128,steel,r*1.126,12);
    b.line(at(s*.126),at(s*.159),r*1.048,black,r*1.024,12);
  }
  radial(8,(a,i)=>{
    const fix=d=>at(d,1.116*r*sin(a),1.116*r*cos(a));
    b.line(fix(-.087),fix(.087),r*.047,i%2?black:brass,r*.047,5);
    b.line(fix(.076),fix(.131),r*.068,iron,r*.061,5);
  });
  if(end){
    radial(14,(a,i)=>{
      const p=(t,radius)=>at(t,r*radius*sin(a),r*radius*cos(a));
      const next=a+TAU/14;
      const q=(t,radius)=>at(t,r*radius*sin(next),r*radius*cos(next));
      b.face(steel,p(0,1.073),q(0,1.073),q(0,.761),p(0,.761));
      b.face(black,p(0,.761),q(0,.761),q(.181,.691),p(.181,.691));
    });
  }
}
