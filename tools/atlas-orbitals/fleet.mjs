import {
  PI, TAU, each, add, radial, IRON, BRASS, ARMOUR, EDGE, LIGHT, CORE, GRILLE, PATTERN
} from './geometry.mjs';

const both=[-1,1];

// The forward axis stays at -X, matching buildShipModelMatrix. Engine nozzles
// have recessed hot throats enclosed by a dark stepped collar and 6 vanes.
function nozzle(g,p,r){
  const {sweep,beam,lod}=g;
  const point=(x,t=0,d=0)=>add(p,[x*r,d*r*Math.cos(t),d*r*Math.sin(t)]);
  const path=[[-1.95,.68],[-.97,1.07],[-.57,.96],[.08,1.17],[.09,.85],[-.34,.71]];
  sweep(path.map(([x,w])=>[point(x),w*r]),(i,j)=>i===4?GRILLE:i===3?BRASS:
    i===1?PATTERN:j%2?ARMOUR:IRON,[0,1,0],lod?6:12);
  sweep([[point(-.43),r*.75],[point(-.117),r*.691]],CORE,[0,1,0],lod?6:12);
  if(!lod)each(6,t=>beam(point(-1.28,t,.927),point(.09,t,1.147),r*.176,EDGE));
}

function vessel(g,raider){
  const {sweep,box,mast,beam,lod}=g;
  if(raider){
    sweep([[[-.947,-.213,0],.003,.004],[[-.604,-.141,0],.037,.04],
      [[-.417,-.098,0],.055,.084],[[-.157,-.099,0],.082,.041]],
      [PATTERN,EDGE,ARMOUR,IRON,BRASS,IRON],[0,1,0],6);
    for(const s of both) {
      // Swept blade and auxiliary drive, broken into alternating armour scales.
      const p=(x,y,z)=>[x,y,z*s];
      sweep([[p(-.542,-.156,.069),.021,.067],[p(-.063,-.11,.124),.034,.112],
        [p(.297,-.111,.191),.065,.149],[p(.58,-.161,.33),.054,.067],
        [p(.803,-.203,.387),.004,.005]],[PATTERN,EDGE,ARMOUR,IRON,GRILLE,BRASS],[0,1,0],6);
      sweep([[p(.097,-.139,.125),.042],[p(.478,-.087,.227),.082],
        [p(.783,-.087,.279),.049]], [ARMOUR,BRASS,IRON,GRILLE],[0,1,0],lod?4:8);
      nozzle(g,p(.827,-.087,.281),.047);
      nozzle(g,p(.913,-.124,.092),.069);
      for(let j=0;j<7;j++){
        const x=-.396+.097*j,z=.109+j*.016;
        beam(p(x,-.216,z),p(x+.073,.008,z+.016),.028,ARMOUR);
        beam(p(x,-.177,z+.017),p(x+.041,-.044,z+.031),.014,j%3?LIGHT:BRASS);
        if(!lod)sweep([[p(x+.032,-.081,z),.026],[p(x+.023,-.082,z+.056),.018],
          [p(x-.039,-.093,z+.093),.004]],EDGE);
      }
      beam(p(.342,.006,.136),p(.453,.267,.082),.055,PATTERN);
      mast(p(.464,.122,.091),.049,.276,ARMOUR);
      if(!lod){
        beam(p(.355,-.03,.22),p(.676,-.1,.381),.018,LIGHT);
        beam(p(-.684,-.193,.043),p(-.39,-.152,.129),.021,BRASS);
        for(let j=0;j<4;j++)box(p(.367+.054*j,.089,.129),.036,.016,.028,LIGHT);
      }
    }
  }else{
    // Raised armoured prow and longitudinal keel.
    sweep([[[-.929,-.37,0],.009,.013],[[-.831,-.189,0],.116,.053],
      [[-.767,-.024,0],.146,.053],[[-.696,.079,0],.106,.037]],
      [BRASS,ARMOUR,EDGE,PATTERN,ARMOUR,IRON],[0,1,0],6);
    beam([-.86,-.34,0],[.536,-.292,0],.073,IRON,.067);
    beam([-.665,.027,0],[.175,.069,0],.047,PATTERN);
    for(const s of both){
      const p=(x,y,z)=>[x,y,z*s];
      for(const y of [-.235,-.063])nozzle(g,p(.935,y,.151),.071);
      sweep([[p(-.765,-.069,.085),.031,.049],[p(-.577,-.057,.154),.021,.031],
        [p(-.017,-.03,.168),.022,.031],[p(.288,-.021,.133),.021,.036]],
        [BRASS,ARMOUR,IRON,PATTERN]);
      for(let j=0;j<6;j++){
        const x=-.572+j*.107;
        if(!lod)beam(p(x-.034,.019,.172),p(x+.014,-.131,.214),.022,EDGE);
        box(p(x,-.053,.183),.062,.029,.021,j%3?LIGHT:CORE);
        beam(p(x-.033,-.18,.179),p(x-.033,.009,.163),.022,BRASS);
        const base=p(x,-.091,.161),tip=p(x,-.091,.309);
        sweep([[base,.027],[p(x,-.091,.263),.023],[tip,.012]],
          [EDGE,IRON,ARMOUR], [0,1,0],lod?4:6);
        if(!lod){
          box(p(x,-.096,.218),.071,.053,.058,IRON);
          beam(p(x,-.076,.276),p(x,-.076,.294),.032,PATTERN);
          box(p(x,-.167,.191),.039,.013,.024,LIGHT);
        }
      }
      sweep([[p(.348,-.094,.139),.068],[p(.543,-.051,.193),.084],
        [p(.792,-.023,.238),.065],[p(.91,-.007,.278),.017]],
        [ARMOUR,EDGE,IRON,PATTERN],[0,1,0],6);
      mast(p(.27,.073,.118),.057,.278,ARMOUR);
      mast(p(.52,-.213,.089),.051,-.229,IRON);
      if(!lod){
        for(let i=0;i<5;i++){
          box(p(.159+.051*i,.162,.091),.027,.023,.021,LIGHT);
          mast(p(.604+i*.057,-.039,.219),.021,.087+i*.015,EDGE);
        }
        beam(p(.141,.062,.138),p(.266,.275,.055),.023,BRASS);
        beam(p(.246,.273,.058),p(.476,.055,.164),.023,PATTERN);
      }
    }
    mast([.233,.258,0],.043,.233,EDGE);
    mast([-.697,.023,0],.047,.204,PATTERN);
  }
}

// Debris trajectories fan out from a hull breach. Each shard is a solid
// taper with its own orientation. Far LOD uses a prefix of the same stream.
function spray(g,origin,direction,length,n=32,organic=false){
  const {rand,sweep,lod}=g;
  for(let i=0;i<(lod?n>>1:n);i++){
    const u=(i+1)/n;
    const d=.159+(.757*rand()+.085*u);
    const scatter=(k)=>length*.794*d*(direction[k]+.707*(rand()-.5));
    const pos=add(origin,[scatter(0),scatter(1),scatter(2)]);
    const r=(.007+.051*rand()**3)*(1.2-.75*d);
    const v=[3.5*r*(rand()-.5),r*(rand()-.5)*3,2*r*(rand()-.5)];
    const tip=add(pos,[v[0]*2+.009,v[1]*1.18,v[2]*2+.008]);
    const lead=add(pos,[v[0]*1.06,v[1]*.642,v[2]*.708]);
    sweep([[pos,r*.484,r*.36],[lead,r,r*.696],[tip,r*.091,r*.12]],
      i%9===1?LIGHT:[IRON,i%3?ARMOUR:PATTERN,EDGE,GRILLE], [0,1,0],organic?5:4);
  }
}

function rupture(g,p,r){
  const {arc,disk,sweep,rand,lod}=g;
  disk(p,r,.031,GRILLE,10);
  arc(r*.74,.013,r*.137,.017,CORE,18,.24,4.717,'xz',0,p);
  each(lod?6:13,(t,i)=>{
    const at=(u,h)=>add(p,radial(t,u*r,h*r));
    const h=.216+rand()*.852;
    sweep([[at(.788,-.279),r*.18],[at(.951,.215),r*.151],[at(1.37,h),r*.036]],
      i%5? [IRON,PATTERN,GRILLE,ARMOUR]:LIGHT,radial(t,1));
  });
}

function cruiser(g,local){
  const {beam,box,mast,sweep,lod}=g;
  const side=local?1:-1;
  rupture(g,[-.043,.072,side*.084],.151);
  spray(g,[-.041,.039,.155*side],[.189,.561,.683*side],.832,33);
  for(const s of both){
    beam([-.709,-.089,s*.094],[-.128,-.029,s*.206],.042,BRASS);
    beam([.132,-.025,s*.196],[.766,-.066,s*.213],.057,IRON);
    for(let i=0;i<5;i++){
      const x=-.474+i*.081;
      box([x,-.103,.218*s],.052,.07,.029,i%3?GRILLE:LIGHT);
      beam([x,-.186,.211*s],[x+.017,.044,.157*s],.022,PATTERN);
    }
    if(!lod) {
      for(let j=0;j<6;j++) {
        const x=.147+.097*j;
        beam([x,.101,.208*s],[x+.073,.169-.027*j,.297*s],.033,ARMOUR);
        beam([x,.044,.228*s],[x-.027,-.164,.251*s],.024,PATTERN);
      }
    }
    mast([.387,.134,s*.122],.041,local?.182:.257,EDGE);
  }
  if(local){
    // Salvage skiff grapple twisted above a split engine deck.
    sweep([[[.312,.078,.179],.036],[[.409,.34,.335],.039],
      [[.597,.374,.387],.026],[[.657,.196,.39],.009]],[PATTERN,EDGE,ARMOUR,IRON]);
    beam([.516,.12,.167],[.454,.374,.393],.026,BRASS);
    spray(g,[.411,.279,.313],[.096,.219,.857],.409,17);
  }else{
    for(const s of both){
      sweep([[[.131,-.225,.059*s],.043],[[.044,-.439,.169*s],.036],
        [[-.212,-.54,.351*s],.011]], [IRON,EDGE,GRILLE,BRASS]);
    }
    spray(g,[.106,-.347,.133],[-.324,-.602,.643],.51,24);
  }
}

function ruin(g,kind) {
  const {beam,box,mast,sweep,arc}=g;
  if(kind==='fort'){
    for(let i=0;i<3;i++){
      const t=PI/2*i;
      arc(.701,.029,.068,.084,[ARMOUR,IRON,BRASS,GRILLE],11,t,.876+i*.23);
      for(const s of both){
        beam(radial(t,.622,.073),radial(t+s*.561,.715,-.264),.044,PATTERN);
        mast(radial(t+s*.103,.819,.302),.044,.185,IRON);
        for(let j=0;j<5;j++)box(radial(t+s*.219,.476+j*.068,.197),.037,.023,.024,j%2?LIGHT:GRILLE,t);
      }
    }
    rupture(g,[.504,.314,.03],.151);
    spray(g,[.463,.331,0],[-.314,.48,.781],.719,37);
    spray(g,[0,-.394,.17],[.694,-.511,.37],.566);
  }else if(kind==='hulk'){
    for(const s of both){
      sweep([[[-.863,.133,.127*s],.076,.042],[[-.232,.177,.418*s],.066,.093],
        [[.497,.121,.378*s],.081,.059]], [IRON,PATTERN,ARMOUR,EDGE]);
      for(let j=0;j<5;j++){
        const x=-.471+j*.167;
        beam([x,.15,.434*s],[x+.174,-.302,.316*s],.052,IRON);
        beam([x,.186,.359*s],[x-.147,.316,.291*s],.026,PATTERN);
      }
    }
    rupture(g,[-.326,.297,.081],.197);
    spray(g,[-.429,.269,0],[-.419,.612,.416],.814,54);
    spray(g,[.156,-.238,.191],[.371,-.607,.567],.642);
  }else{
    each(3,t=>{
      arc(.666,-.178,.042,.049,[IRON,EDGE,ARMOUR,BRASS],14,t,1.273);
      arc(.626,-.191,.018,.02,LIGHT,14,t+.059,1.083);
      sweep([[radial(t,.16,.29),.032],[radial(t,.43,-.14),.053],
        [radial(t+.078,.669,-.21),.029],[radial(t+.326,.716,-.477),.004]],
        [IRON,PATTERN,ARMOUR,EDGE,BRASS],radial(t,1),6);
      mast(radial(t,.592,-.159),.046,.241,ARMOUR);
    });
    spray(g,[.104,.173,.089],[.637,.393,.422],.763,51);
  }
}

function wreck(g,kind) {
  const {sweep,beam,box,mast,arc,disk}=g;
  if(kind==='aeldari'||kind==='drukhari'){
    const dark=kind==='drukhari';
    for(const s of both){
      const p=(x,y,z)=>[x,y,z*s];
      sweep([[p(-.456,.029,.138),.033,.059],[p(-.178,.086,.211),.049,.081],
        [p(.237,.103,.341),.05,.113],[p(.436,.134,.543),.029,.074],
        [p(dark?.119:.164,.219,.729),.004,.003]],
        [EDGE,BRASS,ARMOUR,IRON,GRILLE,ARMOUR,EDGE,ARMOUR],[0,1,0],8);
      sweep([[p(-.406,.089,.177),.016],[p(-.221,.184,.182),.021],
        [p(-.05,.203,.27),.017],[p(.079,.113,.32),.004]],dark?CORE:LIGHT);
      if(dark)for(let j=0;j<5;j++){
        const x=-.052+.11*j;
        sweep([[p(x,.146,.207),.045],[p(x+.041,.245,.241),.021],
          [p(x-.121,.339,.33),.003]], [BRASS,ARMOUR,EDGE], [0,1,0],5);
      }
      if(!dark){
        beam(p(-.715,.017,.127),p(-.292,.093,.173),.018,BRASS);
        sweep([[p(.032,.174,.078),.031],[p(.324,.351,.117),.037],
          [p(.341,.557,.128),.022],[p(.192,.811,.037),.004]], [EDGE,BRASS,ARMOUR,IRON]);
      }
    }
    rupture(g,[-.194,dark?.271:.189,-.062],.13);
    spray(g,[-.231,.149,-.077],[-.376,.626,-.419],.76,38);
  }else if(kind==='necron'){
    for(const s of both) {
      const t=s===1?-.762:PI*.5+.507,d=s===1?1.581:1.877;
      arc(.718,.066,.119,.052,[BRASS,ARMOUR,EDGE,IRON],24,t,d);
      arc(.734,.092,.017,.029,LIGHT,24,t+.042,d-.083);
      arc(.579,.071,.018,.017,CORE,24,t+.182,d-.314);
      for(let j=0;j<8;j++){
        const a=t+.082+j*.197;
        box(radial(a,.689,.112),.187,.036,.035,PATTERN,a);
        box(radial(a,.629,.133),.046,.016,.018,LIGHT,a);
      }
    }
    mast([0,.239,-.399],.128,.311,ARMOUR,4);
    rupture(g,[.239,.147,-.501],.173);
    spray(g,[.258,.082,-.461],[.354,.672,.092],.781,41);
  }else if(kind==='tyranid'){
    for(const side of both)for(let j=0;j<6;j++){
      const x=-.504+j*.153,scale=1-Math.abs(j-2)*.084;
      const p=(u,v,z)=>[x+u,v*scale,z*scale*side];
      sweep([[p(0,.224,.017),.029,.068],[p(-.036,.172,.143),.056,.111],
        [p(-.006,.026,.26),.049,.071],[p(.085,-.139,.334),.028,.051],
        [p(.257,-.149,.346),.003,.003]], [ARMOUR,IRON,PATTERN,BRASS,ARMOUR,EDGE], [1,0,0],6);
      sweep([[p(0,.091,.143),.051],[p(.007,.235,.201),.029],
        [p(.109,.324,.262),.003]],j%3?[BRASS,IRON,ARMOUR]:LIGHT,[1,0,0],5);
    }
    spray(g,[.308,.017,.165],[.431,.357,.511],.552,43,true);
  }else if(kind==='ork'){
    for(const s of both){
      for(let j=0;j<7;j++){
        const x=-.704+.198*j;
        box([x,-.013,.296*s],.167,.241+(j%3)*.06,.104,j%2?ARMOUR:IRON,.154*(j%3-1));
        beam([x-.056,-.124,.35*s],[x+.061,.105,.35*s],.024,BRASS);
        box([x,.013,.361*s],.097,.031,.023,j%3?GRILLE:LIGHT);
      }
      for(let i=0;i<3;i++){
        const pos=[.073+.124*i,.318,.156*s];
        disk(pos,.058,.305,GRILLE,8);
        disk(add(pos,[0,.141,0]),.071,.058,PATTERN,8);
        disk(add(pos,[0,.176,0]),.046,.02,LIGHT,8);
      }
    }
    rupture(g,[-.408,.214,.123],.194);
    spray(g,[-.445,.164,.136],[-.27,.553,.618],.729,43);
  }else{
    const dark=kind==='chaos';
    for(const s of both){
      const p=(x,y,z)=>[x,y,z*s+(dark?.166:-.072)];
      sweep([[p(-.709,.014,.163),.057],[p(-.33,.059,.191),.048],
        [p(.272,.051,.157),.039],[p(.591,.026,.119),.015]], [BRASS,IRON,ARMOUR,EDGE]);
      for(let i=0;i<7;i++){
        const x=-.542+.14*i;
        beam(p(x-.05,-.094,.18),p(x+.034,.107,.173),.037,ARMOUR);
        beam(p(x,.021,.17),p(x+.071,-.011,.299),.031,i%3?GRILLE:PATTERN);
        box(p(x,.087,.197),.056,.02,.023,i%2?LIGHT:BRASS);
        if(dark)sweep([[p(x,.082,.14),.041],[p(x+.044,.143,.171),.033],
          [p(x-.043,.203,.221),.006]], [IRON,PATTERN,EDGE,ARMOUR]);
      }
      if(!dark)mast(p(-.407,.171,.089),.062,.236,EDGE);
    }
    rupture(g,[.052,dark?.118:.127,dark?.134:-.057],.133);
    spray(g,[.019,.156,.087],[.441,.62,.373],.729,41);
    spray(g,[-.166,-.184,-.026],[-.529,-.509,-.415],.576,24);
  }
}

// Fractured, non-uniform rock strata. Neighbouring surface masses are
// independent, which keeps negative space visible from the edge of the belt.
function belt(g,shattered){
  const {rand,panel}=g;
  const n=shattered?83:64;
  each(n,(a,i)=>{
    const t=a+rand()*.1,r=shattered?.693+.232*rand():.239+.643*rand();
    const scale=shattered?.014+.068*rand()**3:.021+.126*rand()**3;
    const pos=radial(t,r,(rand()-.5)*(shattered?.65:.75));
    const stretch=[1+rand()*.51,.51+rand()*.68,.66+rand()*.48];
    const sides=scale>.068?8:5,levels=scale>.068?5:3;
    const point=(p,u)=>{
      const d=(.804+.404*rand())*scale;
      const v=radial(u,Math.cos(p),Math.sin(p));
      return add(pos,v.map((x,k)=>x*d*stretch[k]));
    };
    let previous=[point(-PI/2,t)];
    const tint=i%6===0?EDGE:i%3===0?ARMOUR:IRON;
    for(let j=1;j<=levels;j++){
      const lat=PI*(j/levels-.5);
      const next=j===levels?[point(PI/2,t)]:Array.from({length:sides},(_,k)=>
        point(lat+(rand()-.5)*.24,t+TAU*(k+(j%2)*.325+.21*rand())/sides));
      for(let k=0;k<sides;k++){
        const end=(k+1)%sides;
        const A=previous[k]??previous[0],B=previous[end]??previous[0];
        const C=next[k]??next[0],D=next[end]??next[0];
        const slot=k===1&&j===2&&i%3===0?LIGHT:rand()>.79?GRILLE:tint;
        if(next.length>1)panel([A,C,D],slot);
        if(previous.length>1)panel([A,D,B],rand()>.853?ARMOUR:tint);
      }
      previous=next;
    }
  });
}

export const fleet={
  'silence-reach/ship-imperial':['navy',g=>vessel(g,false)],
  'silence-reach/ship-raider':['patrol',g=>vessel(g,true)],
  'silence-reach/cruiser-wreck':['salvage',g=>cruiser(g,true)],
  'derelict-cruiser':['mars',g=>cruiser(g,false)],
  'derelict-fort':['salvage',g=>ruin(g,'fort')],
  'derelict-hulk':['mars',g=>ruin(g,'hulk')],
  'derelict-xenos':['shard',g=>ruin(g,'xenos')],
  'field-asteroids':['ore',g=>belt(g,false)],
  'shattered-shards':['ore',g=>belt(g,true)],
  ...Object.fromEntries(Object.entries({aeldari:'bone',chaos:'occult',drukhari:'corsair',
    imperial:'salvage',necron:'shard',ork:'mars',tyranid:'spore'})
    .map(([kind,tint])=>['wrecks/wreck-'+kind,[tint,g=>wreck(g,kind)]]))
};
