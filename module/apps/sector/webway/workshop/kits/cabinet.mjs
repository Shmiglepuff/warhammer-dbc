// Traceries for the portable objects in the district library. Work in the
// local dimensions of each piece so attachments follow its authored pivot.
import {iron,black,steel,slate,brass,gold,bone,wood,red,green,wine,ash,blood,cold,
  window,glass,PI,TAU,sin,cos,sides,row,radial,polar} from "./form.mjs";
import {talon,plane,wire} from "./filigree.mjs";

// A hammered fitting with a raised keel and paired swept barbs. The supporting
// surface can be curved (cask) or even folded (standards and pennants).
function crest(b,p,w,h,metal,inset) {
  const q=(x,y,z=0)=>p(x*w,y*h,z*w);
  for(const s of sides) {
    b.face(metal,q(0,.02,.14),q(s*.17,-.06),q(0,.45));
    b.face(steel,q(0,-.52),q(s*.17,-.06),q(0,.02,.14));
    b.face(metal,q(s*.05,-.27),q(s*.44,.33),q(s*.29,-.07),q(s*.14,-.24));
    if(!b.fine)continue;
    wire(b,t=>q(s*(.19+.23*sin(t*PI)),t*.63-.32,.042),w*.021,metal,12,w*.011);
    wire(b,t=>q(s*(.057+.117*sin(t*PI)),t*.62-.3,.095),w*.019,brass,9,w*.006);
    for(let i=0;i<3;i++) {
      const t=i*.157;
      b.face(steel,q(s*(.21+t*.37),-.25+t),q(s*(.47+t*.12),-.09+t),
        q(s*(.29+t*.27),-.16+t));
    }
  }
  b.jewel(...q(0,.015,.142),w*.084,h*.25,inset,.47);
}

// Folds, rolled borders and embroidered insignia share a single cloth field.
// Fringe lengths vary on each strip of the torn standard.
export function standard(b) {
  const {v,w,h,trim,fine}=b;
  const n=[1,2,1,1,4,1][v],mat={...[black,red,green,slate,wine,red][v],mt:2.33};
  const y=h*.911;
  b.turn(0,0,0,[[0,.331],[.091,.337,trim],[.126,.285],[.178,.279,steel],[.345,.128,iron]],black,7);
  b.line([0,.146,0],[0,h,0],.086,iron,.047);
  b.line([-1.047,y+.047,0],[1.047,y+.047,0],.044,brass);
  b.jewel(0,h,0,.142+.009*v,.629-.041*v,v===2?bone:trim);
  for(const s of sides) {
    b.line([s*.948,y+.047,0],[s*1.231,y+.047,0],.081,trim,.004);
    if(v===3||v===5)b.blade(s*.329,h*.844,0,s*.567,.927,trim,0,.06);
    if(fine){
      b.curve(t=>[s*(.14+.79*t),y+.036+.22*(1-t)-.141*sin(t*PI),0],.017,steel,8);
      b.hoop(s*.962,y-.043,0,.079,.014,gold,true,9);
      b.jewel(s*.962,y-.212,0,.055,.26,brass);
      talon(b,plane([s*.095,.091,0]),.107,.604,s*.088,black,trim);
    }
  }
  if(fine){
    for(const z of [.14,.27,.39,3.407,3.769,3.846])b.hoop(0,z,0,z<1?.112:.074,.015,brass,false,12);
    b.jewel(0,h-.039,.108,.073,.29,b.light,.47);
  }
  row(n,(u,i)=>{
    const span=w/n-.036,fall=h*(.751-.079*(i%3));
    const folds=v===4?1.5:n===1?3:2;
    const field=(a,t,dz=0)=>{
      const x=a-.5,point=[.43,.25,.19,.33,.238,.34][v];
      const tip=1-point*(v===1?1-Math.abs(x*2):Math.abs(x*2));
      const split=v===4?.13*Math.abs(sin(a*8.46+i)):0;
      const pleat=.079*sin(a*folds*TAU+2.6*t+.6*i)+.025*cos(a*folds*TAU*1.97+3.1*t);
      return [u*w+span*(x*(1-.09*t)+.07*t*t*sin(PI*t+i)),
        y-t*fall*(tip-split)+.046*sin(a*TAU)*t,.099+span*pleat*(.24+.87*t)+.157*sin(t*PI+.17*i)*t+dz];
    };
    const cols=fine?(n===1?30:16):n===1?9:5,rows=fine?16:n===4?3:4;
    for(let a=0;a<cols;a++)for(let j=0;j<rows;j++){
      const left=a/cols,right=(a+1)/cols,top=j/rows,bottom=(j+1)/rows;
      b.face(fine&&(a===0||a===cols-1||j===rows-1)?brass:mat,
        field(left,top),field(left,bottom),field(right,bottom),field(right,top));
    }
    const emblem=(x,z,d)=>field(.5+x/span,.322-z/fall,.013+d);
    crest(b,emblem,span*.586,fall*.393,v===2?bone:gold,blood);
    if(!fine)return;
    for(const a of [.04,.095,.905,.96])b.curve(t=>field(a,t,.006),.008,a===.04||a===.96?steel:gold,11);
    for(const edge of [.886,.964])b.curve(a=>field(a,edge,.01),.009,gold,15);
    row(n===1?9:4,(u,j)=>{
      const a=u+.5;
      const [x,t,z]=field(a,0);
      b.box(x,t+.019,z*.42,span*.057,.179,.159,mat);
      b.jewel(x,t+.023,z+.026,.016,.045,gold);
      if(v!==4)b.jewel(...field(a,.925,.022),.019,.063,j%2?steel:trim);
    });
    for(const s of sides)wire(b,t=>field(.5+s*(.31-.29*t),.478+t*.305,.018),.013,trim,15,.004);
  });
}

export function debris(b) {
  const {v,trim,fine}=b;
  // A fan of ribs, half a column, or torn staves replace the plain centre block.
  radial(6+v,(a,i)=>{
    const p=polar(a,.841+.291*sin(2.94*i),.18+.093*cos(i+v));
    if(v===2){
      b.blade(...p,.571,.639+.276*sin(i),bone,a,.097);
      if(fine){
        const t=plane(p,a);
        talon(b,t,.111,.561+.19*cos(i),.36,bone,ash);
        b.jewel(...t(.017,.116),.158,.346,bone);
      }
    }else if(v===3){
      b.drum(...p,.422,.406+.191*sin(i*1.713),ash,6,.344);
      if(fine) b.hoop(...p,.415,.046,i%2?slate:iron,false,9);
    }else if(v===4){
      const t=plane(p,a),l=.442+.27*sin(i*1.77);
      b.box(...p,.197,l,.088,wood,a,.34*cos(i),.26*sin(i));
      if(fine){
        b.face(wood,t(-.088,l*.34),t(.057,l*1.23),t(.094,l*.21));
        b.line(t(0,-l*.32,.052),t(0,l*.29,.052),.013,black);
        b.jewel(...t(.017,l*.16,.061),.021,.067,brass);
      }
    }else {
      b.box(...p,v===1?.976:.669,.443,.533,v===1?iron:slate,a,.31*sin(i),.317*cos(i));
      if(fine) {
        const t=plane(p,a);
        if(v===1) {
          b.line(t(-.44,0,.26),t(.43,.11,.26),.086,black,.093,9);
          for(const j of sides)b.line(t(j*.3,.047,.26),t(j*.367,.059,.26),.104,brass,.112,8);
        } else {
          b.pipe([t(-.21,.17,.296),t(-.047,.061,.282),t(-.086,-.041,.277),t(.028,-.147,.281)],.013,black);
          b.jewel(...t(.18,.217),.149,.264,ash);
        }
      }
    }
  });
  if(v===2) {
    b.pipe([[-.83,.32,.28],[-.42,.51,.04],[.18,.55,-.03],[1,.3,-.08]],.149,ash,6);
    for(const s of sides)b.curve(t=>[.715+s*(.13+.247*sin(PI*t)),.279+.498*t,.069+.43*t],.082,bone,4,.013);
    if(fine)row(8,u=>b.drum(u*1.47,.36-.52*u*u,0,.188,.35,ash,7,.116));
  } else if(v===3){
    b.drum(0,.091,0,.686,.747,slate,9,.565);
    b.hoop(0,.691,0,.583,.084,trim,false,10);
    if(fine)radial(12,(a,i)=>b.line(polar(a,.68,.197),polar(a,.565,.92+.139*sin(i*4.12)),.073,ash,.046));
  } else if(v===4) {
    for(const s of sides)b.hoop(s*.299,.361,0,.512,.058,iron,true,10,.83);
    b.box(0,.341,0,1.386,.187,.781,wood,.21,.139,.22);
  } else {
    b.box(0,.612,0,1.67,.561,.573,trim,v+.293,.271,.231);
    for(const s of sides)b.box(s*.313,.562,.212,.719,.296,.459,v?black:ash,.782,s*.312,-s*.371);
  }
  if(!fine)return;
  radial(21,(a,i)=>{
    const p=polar(a,.54+.38*cos(i*4.39),.122+.215*(1+sin(i*1.75)));
    b.box(...p,.231+.128*cos(i*1.7),.136,.174,[ash,steel,bone,slate,wood][v],a,.174*i,.26);
    b.jewel(...polar(a,1.112+.119*cos(i),.079),.074,.136,slate);
  });
}

// A bracket under each rail and a socket through every strut keep restraints
// attached to their supports in both profiles.
export function restraint(b) {
  const {v,w,h,k,trim,fine}=b;
  if(k==="cage"){
    const base=v===4?.581:.014,n=v+7;
    b.turn(0,2.553,0,[[0,.393],[.052,.382,brass],[.117,.175],[.171,.116,trim]],black,7);
    if(v!==4)for(const s of sides)for(const t of sides)b.drum(s*.568,0,t*.568,.153,.213,iron,5,.103);
    if(v!==5){
      b.box(0,1.116,1,.294,.388,.133,black);
      b.jewel(0,1.183,1.074,.095,.173,gold,.4);
    }
    if(!fine)return;
    for(const y of [base+.055,base+.113])b.hoop(0,y,0,.982,.026,brass,false,n*2);
    radial(n,(a,i)=>{
      if(v===5&&i<2)return;
      const p=(r,y)=>polar(a,r,y);
      const m=v===2?bone:i%2?steel:trim;
      b.pipe([p(.897,base+.114),p(.928,base+.234),p(.889,base+.39)],.086,m,6,.053);
      b.pipe([p(.878,2.034),p(.863,2.211),p(.722,2.321)],.082,m,6,.035);
      b.line(p(.851,2.153),p(.392,2.631),.048,steel,.025);
      for(const s of sides) {
        const d=PI/n;
        wire(b,t=>polar(a+s*d*t,.888-.03*t,2.088-.32*(1-Math.sqrt(1-t*t))),.021,brass,9,.017);
        wire(b,t=>polar(a+s*d*t,.947-.021*t,1.116-.131*sin(PI*t*.5)),.018,black,7);
      }
    });
    if(v!==5){
      b.hoop(0,1.119,1.108,.136,.021,brass,true,12);
      b.line([0,1.164,1.129],[0,1.018,1.129],.023,brass,.036);
    }else{
      const swing=plane([.909,1.162,.934],.841);
      for(const s of sides)b.line(swing(.31*s,-.91,.039),swing(.31*s,.91,.039),.037,trim);
      crest(b,(x,y,z)=>swing(x,y,z+.055),.489,.687,brass,steel);
    }
    return;
  }
  const deck=k==="rack"&&[0,1,3].includes(v);
  for(const s of sides){
    const x=s*w*.387;
    if(deck) {
      b.line([x,.206,-.634],[x,.206,.634],.073,brass);
      b.line([x,.203,-.632],[x,.906,.422],.046,steel);
      if(fine){
        b.box(x,.745,0,.113,.239,1.511,black);
        for(const z of [-.639,.639]){
          b.drum(x,.775,z,.143,.29,trim,7,.124);
          b.hoop(x,.892,z,.147,.019,steel,false,12);
          b.drum(x,.227,z,.072,.571,iron,7,.116);
          b.drum(x,0,z,.117,.209,steel,7,.064);
        }
        b.box(0,1.046,s*.734,2.877,.037,.046,brass);
        b.box(x,1.051,0,.149,.032,1.498,black);
        row(7,t=>b.drum(x,1.065,t*1.436,.032,.02,steel,6));
      }
    } else {
      b.line([x,.676,0],[x*.97,.153,-b.d*.409],.071,steel,.106);
      b.drum(x,.134,0,.174,.259,black,6,.122);
      if(!fine)continue;
      b.curve(t=>[x*(1-.485*t),h*(.771-.218*(1-t)**3),-.032],.044,brass,8,.014);
      for(const y of [.22,h*.731,h*.823]){
        b.box(x,y,0,.217,.078,.204,trim);
        b.jewel(x,y,.111,.037,.091,steel);
      }
      b.box(0,h*.771+s*.084,0,w,.033,.195,iron);
      b.line([x,.453,.093],[x,h*.613,.093],.026,steel,.012);
      if(v===5&&k==="stock"){
        talon(b,plane([s*.102,1.384,.442]),.184,.568,s*.212,iron,brass);
        row(6,(u,i)=>b.line([s*.091,1.05+u*1.256,.548],[s*.386,1.049+u*1.19,.363],.031,i%2?brass:steel));
      }
    }
  }
  if(!fine)return;
  if(deck){
    b.line([-1.309,.813,.731],[1.309,.813,.731],.053,iron);
    row(8,u=>b.box(u*2.821,.699,.739,.136,.201,.066,trim));
    if(v!==3)for(const z of [-.372,.372])b.box(0,1.059,z,2.409,.038,.143,wine);
  } else {
    row(9,u=>b.box(u*w*.992,.869*h,0,.084,.129,.114,black));
    crest(b,(x,y,z)=>[x,h*.773+y,.103+z],.319,.442,trim,wine);
  }
}

export function illumination(b) {
  const {k,v,fine,trim}=b;
  if(k==="lamp"){
    for(const s of sides) {
      b.pipe([[s*.255,.119,0],[s*.13,.588,0],[s*.144,1.157,0],[0,1.386,0]],.04,trim,4,.013);
      if(!fine)continue;
      if([1,5,6].includes(v)){
        b.curve(t=>[s*(.083+.407*t),1.389+.638*t*t,.016],.028,brass);
        b.jewel(s*.401,1.661,0,.058,.251,v===6?bone:gold);
      }
      if(v===0||v===3)talon(b,plane([s*.076,1.722,0]),.071,.488,s*.232,black,brass);
    }
    if(!fine)return;
    radial(6,(a,i)=>{
      const p=(t,r)=>polar(a+t*.71,r, .536+t*1.464);
      b.curve(t=>p(t,.132-.046*t+.011*sin(PI*t)),.016,i%2?steel:trim,9,.009);
      const z=plane(polar(a,.106,1.466),a);
      b.jewel(...z(0,0,.009),.021,.285,brass);
      wire(b,t=>polar(a+.741*t,.288+.038*sin(PI*t),.186-.031*sin(PI*t)),.017,black);
    });
    if(v===2){
      b.pipe([[.049,1.84,0],[.417,2.234,0],[.69,2.083,0]],.034,trim,6,.018);
      b.hoop(.683,2.088,0,.047,.013,iron,true,8);
    }
    if(v===4)b.hoop(0,2.556,0,.367,.026,brass,false,16);
    return;
  }
  if(k==="brazier"){
    b.drum(0,.462,0,.333,.086,black,7,.347);
    radial(4,(a)=>b.line(polar(a,.361,.23),polar(a,.174,.509),.067,iron,.036),PI*.25);
    if(!fine)return;
    b.turn(0,.082,0,[[0,.49],[.034,.519],[.079,.477,trim],[.116,.453,black]],steel,10);
    b.hoop(0,.926,0,.649,.024,brass,false,24);
    b.hoop(0,.842,0,.663,.018,steel,false,24);
    radial(7,(a,i)=>{
      const p=(r,y)=>polar(a,r,y);
      const plate=plane(p(.665,.768),a);
      b.jewel(...plate(0,.067,.041),.073,.266,i%2?iron:brass,.497);
      b.jewel(...plate(0,.057,.086),.036,.123,v===3?cold:blood,.431);
      b.curve(t=>polar(a,.431-.177*t+.028*sin(PI*t),.162+.377*t),.039,brass,6,.025);
      for(const s of sides)wire(b,t=>polar(a+s*t*PI/7,.674-.288*t,.823-.192*t*t-.069*t),.017,brass,7,.01);
    });
    radial(19,(a,i)=>{
      const p=polar(a,.282+.162*sin(i*7.7),.968+.026*cos(i*4.8));
      b.box(...p,.136,.076,.166,i%4?black:v===3?cold:blood,a,a*.415,.144);
    });
    return;
  }
  b.drum(0,.548,0,.721,.161,black,9,.702);
  b.drum(0,1.638,0,.374,.121,trim,8,.48);
  if(!fine)return;
  const fluid=[glass,steel,red,green,ash][v];
  b.turn(0,2.082,0,[[0,.972],[.047,1.118,trim],[.11,1.131,black],[.137,1.137,brass]],steel,12);
  for(const r of [1.73,1.869,1.972])b.hoop(0,.526,0,r,.032,r<1.8?steel:brass,false,25);
  for(const r of [.493,.634])b.hoop(0,.69,0,r,.034,trim,false,19);
  radial(4+v,(a,i)=>{
    const p=(r,y)=>polar(a,r,y);
    b.jewel(...p(1.087,2.192),.139,.311,i%2?trim:gold);
    b.line(p(.832,2.282),p(1.172,2.25),.09,brass,.057,8);
    for(const s of sides) {
      wire(b,t=>polar(a+s*.039*t,1.128+.474*t,2.274-1.812*t*t),.019,fluid,13,.009);
      wire(b,t=>polar(a+s*.37*t,.469+.468*t*t,1.298+.745*t),.052,steel,9,.03);
    }
    b.hoop(...p(1.567,.472),.17,.014,fluid,false,11,.81);
    b.hoop(...p(1.567,.461),.26,.012,fluid,false,12,.87);
  });
  radial(12,(a,i)=>{
    const p=plane(polar(a,1.991,.339),a);
    crest(b,p,.241,.287,i%2?trim:brass,black);
  });
}

export function storage(b) {
  const {k,v,fine,trim,w,d}=b;
  if(k==="barrel"){
    const r=[.461,.369,.223,.412,.596,.276][v];
    b.drum(0,1.54,0,r*.816,.045,trim,7,r*.834);
    b.drum(0,.013,0,.483,.087,black,8,.484);
    if(!fine)return;
    for(const y of [1.341,1.384])b.hoop(0,y,0,r+.028,.023,brass,false,18);
    b.hoop(0,1.586,0,r*.702,.021,iron,false,18);
    if(v===2||v===5)b.hoop(-.421,1.131,0,.292,.061,trim,true,14);
    if(v===1||v===3){
      b.turn(0,1.586,0,[[0,.174],[.046,.169,brass],[.123,.133,steel],[.173,.146]],black,8);
      radial(8,a=>b.line(polar(a,.161,1.621),polar(a,.14,1.733),.014,brass));
    }
    radial(9,(a,i)=>{
      wire(b,t=>polar(a,.575-t*(.575-r),.946+.359*t),.016,trim,6,.012);
      for(const y of [.224,1.181]) b.jewel(...polar(a,y<.5?.524:.565-(.56-r)*.611,y),.027,.073,i%2?black:brass);
    });
    for(const s of sides) {
      const field=(x,y,z=0)=>polar((s===1?0:PI)+x/.592,.591+z,.72+y);
      crest(b,field,.418,.482,v===4?gold:brass,v===3?cold:wine);
    }
  } else {
    for(const s of sides){
      b.box(s*w*.358,1.085,0,.089,.059,d,iron);
      b.box(0,.117,s*.551,1.491,.104,.082,black);
      if(!fine)continue;
      b.box(0,.142,s*.591,1.435,.022,.042,trim);
      b.box(0,.743,s*.59,.334,.403,.054,black);
      b.box(s*.374,1.078,0,.261,.027,1.064,iron);
      b.box(s*.648,.058,0,.177,.093,1.213,slate);
      b.line([s*.691,.692,-.379],[s*.691,.692,.379],.033,brass);
      for(const z of [-.381,.381])b.box(s*.703,.647,z,.049,.189,.054,black);
      if(v!==4){
        for(const x of [.29,-.29])b.hoop(x,.371,s*.578,.117,.014,brass,true,12);
        crest(b,(x,y,z)=>[x,.501+y,s*(.617+z)],.261,.33,trim,v===3?cold:steel);
      }
    }
    if(!fine)return;
    row(6,u=>b.box(0,1.073,u*1.052,.971,.017,.031,black));
    for(const x of [-.53,.53])for(const z of [-.434,.034,.434])b.drum(x,1.111,z,.032,.021,steel,6);
    b.hoop(0,1.094,0,.261,.014,brass,false,17,.776);
  }
}

export function joinery(b) {
  const {w,d,v,fine,trim}=b;
  const seat=b.k==="seat",base=seat?.483:.663;
  for(const s of sides){
    b.line([w*.417*s,.157,-d*.41],[w*.417*s,.157,d*.41],.042,iron);
    b.box(0,base-.099,d*.367*s,w*.811,.094,.069,iron);
    if(!fine)continue;
    b.curve(t=>[w*.395*s,base-.117-.147*sin(t*PI),d*(t-.5)*.732],.028,brass);
    for(const e of sides){
      const x=w*.412*s,z=d*.412*e;
      b.turn(x,.088,z,[[0,.079],[.041,.097,trim],[.079,.077,steel],[base-.256,.072],[base-.179,.094,brass]],iron,6);
      b.curve(t=>[x*(1-.397*t),base-.113-.236*(1-t)**3,z*.919],.026,trim,6,.019);
      b.jewel(x,base-.063,z,.051,.172,gold);
    }
    const p=(x,y,z)=>[x,base-.091+y,s*(.415*d+z)];
    crest(b,p,.265,.206,trim,steel);
  }
  if(seat){
    if(v===2){
      b.line([-w*.407,.168,0],[w*.407,.168,0],.039,brass);
      if(fine)for(const z of [-.297,.297])row(7,u=>b.drum(u*.897,.686,z,.017,.021,brass,6));
      return;
    }
    for(const s of sides){
      if(v!==3)b.line([s*w*.393,base,.369],[s*w*.419,base+.301,.369],.064,iron,.049);
      if(v===0||v===4)b.blade(s*.22,base+.761,-.45,s*.13,v===4?.53:.416,v===4?bone:steel,0,.032);
    }
    if(!fine)return;
    const leather=v===4?ash:v===3?wood:wine;
    // Padded hide, pulled into the frame at the brass tufting studs.
    const hide={...leather,mt:2.33};
    b.box(0,base+.065,0,.938,.093,.82,hide);
    const pillow=(u,v)=>{
      const x=(u-.5)*.931,z=(v-.5)*.813;
      const seam=sin(u*PI)*sin(v*PI);
      const tuft=cos(x/.1652*TAU)*.5+cos(z/.139*TAU)*.5;
      return [x,base+.112+(.061-.022*tuft)*Math.pow(Math.max(0,seam),.27),z];
    };
    for(let j=0;j<24;j++)for(let i=0;i<24;i++){
      const a=i/24,c=j/24;
      b.face(hide,pillow(a,c),pillow(a,c+1/24),pillow(a+1/24,c+1/24),pillow(a+1/24,c));
    }
    for(const s of sides){
      const p=plane([s*.417,.628,-.369]);
      talon(b,p,.107,v===0?1.103:.749,s*.143,v===4?bone:iron,trim);
      if(v!==3) {
        b.jewel(s*.507,.789,.418,.069,.17,trim);
        b.pipe([[s*.507,.612,.219],[s*.507,.751,.312],[s*.507,.749,.39]],.029,brass);
      }
      b.line([s*.449,.628,.35],[s*.449,.628,-.345],.014,brass);
      b.line([-.436,.628,s*.358],[.436,.628,s*.358],.014,brass);
    }
    crest(b,(x,y,z)=>[x,1.083+y,-.364+z],.583,.618,v===4?brass:trim,blood);
    for(let i=0;i<5;i++)row(5,u=>{
      const q=pillow(.5+u*.826/.931,.5+.139*(i-2)/.813);
      b.jewel(...q,.019,.018,brass);
    });
    for(const s of sides)for(const j of [0,1,2])
      wire(b,t=>[s*(.047+.313*t),.78+.146*j+.172*sin(t*PI),-.382],.012,v===4?bone:gold);
  } else {
    for(const z of [-.533,.533])b.box(0,.743,z,1.941,.031,.048,brass);
    if(!fine)return;
    if(v===4){
      for(const r of [.107,.211,.307])b.hoop(0,.775,0,r,.008,brass,false,18);
      radial(8,(a,i)=>b.line(polar(a,.031,.776),polar(a,i%2?.288:.361,.776),.011,black,.003));
      for(const s of sides){
        b.line([s*.695,.784,-.422],[s*.695,.784,.433],.039,bone,.043,8);
        for(const j of sides)b.line([s*.695,.784,.413*j],[s*.695,.784,.464*j],.052,brass,.036,10);
        const origin=[s*.798,.955,.26*s];
        b.jewel(...origin,.044,.088,b.light);
        b.line([s*.52,.789,.187*s],[s*.331,.776,.344*s],.012,iron,.004);
      }
      let prev;
      for(let i=0;i<14;i++){
        const spot=[.537*cos(i*2.7),.774,.345*sin(i*1.315)];
        b.drum(...spot,.012,.005,red,6);
        if(prev)b.line(prev,spot,.0023,wine);
        prev=spot;
      }
      for(const x of [-.54,-.304,.396]) {
        b.turn(x,.774,-.24,[[0,.044],[.021,.038],[.053,.019,steel],[.079,.024],[.116,0,brass]],black,7);
      }
    }else if(v===1||v===2){
      row(3+v,(u,i)=>{
        const x=u*w*.917;
        b.line([x-.043,.779,-.482],[x+.027,.779,-.229],.055,wood,.049,7);
        b.box(x+.036,.78,-.235,.19,.037,.039,brass,-.317);
        b.face(i%2?steel:bone,[x+.081,.824,-.093],[x+.179,.851,.331],[x+.179,.811,-.136]);
      });
    }else{
      row(3+v,(u,i)=>{
        const x=w*u*.781,z=.312*cos(i*2);
        b.turn(x,.871+.159*(i%2),z,[[0,.099],[.014,.108,brass],[.021,.096],[.021,.083,steel],[.006,.079,wine]],v===3?green:iron,8);
        b.hoop(x,.883+.159*(i%2),z,.102,.008,trim,false,10);
      });
      if(v===0)for(const x of [-.562,.562])b.turn(x,.743,0,[[0,.139],[.037,.214],[.057,.195,trim]],ash,12);
    }
  }
}
