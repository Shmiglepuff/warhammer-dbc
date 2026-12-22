import {
  PI, TAU, each, add, radial, IRON, BRASS, ARMOUR, EDGE, LIGHT, CORE, GRILLE, PATTERN
} from './geometry.mjs';

const both=[-1,1];
const shift=(p,t,r,h=0)=>add(p,radial(t,r,h));

function turret(g,p,t,size=1) {
  const {disk,sweep,box,lod}=g;
  const point=(r,y,z=0)=>shift(shift(p,t,size*r,size*y),t+PI/2,size*z);
  disk(p,.085*size,.08*size,IRON,10);
  if(!lod)disk(point(0,.034),.091*size,.025*size,BRASS,10);
  sweep([[point(-.094,.084),.05*size,.043*size],[point(.01,.095),.084*size,.059*size],
    [point(.097,.08),.066*size,.045*size]], [PATTERN,IRON,ARMOUR,ARMOUR], [0,1,0],lod?4:8);
  for(const s of both){
    const path=[[point(.067,.093,s*.034),.025*size],[point(.14,.099,s*.034),.023*size],
      [point(.249,.105,s*.034),.015*size],[point(.27,.105,s*.034),.018*size]];
    sweep(lod?[path[0],path[3]]:path,i=>i===2?BRASS:EDGE,[0,1,0],lod?4:6);
    if(!lod)box(point(.271,.105,s*.034),.003*size,.019*size,.019*size,GRILLE,t);
  }
  box(point(0,.157),.032*size,.012*size,.065*size,LIGHT,t);
}

// A complete new stepped defence platform. The gun batteries are socketed
// into six projecting bastions with armoured ribs below the magazine deck.
function bastion(g) {
  const {sweep,arc,disk,mast,box,beam,lod}=g;
  const drum=(stages,tint,sides=12)=>sweep(stages.map(([h,r])=>[[0,h,0],r]),tint,[0,0,1],sides);
  drum([[-.66,.08],[-.50,.22],[-.43,.34],[-.19,.47],[-.12,.6],[.066,.6],[.125,.54],[.15,.42]],
    (i,j)=>[PATTERN,ARMOUR,IRON,BRASS,j%2?GRILLE:ARMOUR,IRON,EDGE][i]);
  drum([[.11,.405],[.23,.38],[.28,.32],[.36,.25],[.51,.19],[.59,.12]],
    i=>[IRON,ARMOUR,PATTERN,ARMOUR,BRASS][i]);
  disk([0,-.655,0],.065,.044,CORE,10);
  disk([0,.592,0],.107,.046,GRILLE,12);
  mast([0,.604,0],.083,.354,EDGE,8);
  arc(.42,.197,.036,.055,BRASS,24);
  arc(.61,-.028,.034,.029,LIGHT,24);
  {
    for(const y of [-.454,-.37,-.1,.05,.29,.47]) {
      const r=y<-.4?.304:y<-.3?.39:y<.2?.6:y<.4?.327:.219;
      arc(r,y,.027,.023,BRASS,36);
    }
    each(lod?12:24,t=>{
      box(radial(t,.332,.275),.02,.04,.027,LIGHT,t);
      box(radial(t,.235,.439),.021,.053,.019,t%PI<1.6?CORE:LIGHT,t);
      beam(radial(t,.208,.466),radial(t,.142,.597),.024,PATTERN);
    });
  }
  each(6,(t,i)=>{
    const at=(r,h)=>radial(t,r,h);
    sweep([[at(.34,-.037),.15,.134],[at(.619,-.028),.18,.167],[at(.81,-.02),.137,.128]],
      [ARMOUR,PATTERN,IRON,GRILLE,IRON,IRON,ARMOUR,BRASS],[0,1,0],lod?4:8);
    turret(g,at(.625,.153),t,1.15);
    box(at(.813,.028),.018,.048,.161,GRILLE,t);
    box(at(.828,.027),.016,.025,.113,i%3?LIGHT:CORE,t);
    beam(at(.274,-.486),at(.74,-.146),.09,ARMOUR,.101);
    if(!lod){
      for(const s of both) {
        const a=t+s*.216;
        beam(radial(a,.708,-.147),radial(a,.435,-.29),.032,BRASS);
        beam(radial(a,.51,.127),radial(a,.789,.122),.028,BRASS);
      }
    }
    const a=t+PI/6;
    disk(radial(a,.465,.17),.069,.18,PATTERN,8);
    mast(radial(a,.465,.243),.07,i%2?.162:.274,EDGE);
    mast(radial(a,.507,-.133),.067,-.23,IRON);
  });
}

// Dry dock: high transverse travelling cranes and inclined foundations.
// Ring port: continuous outer gallery, with berthing fingers on the annulus.
function dock(g,ring) {
  const {arc,box,beam,sweep,mast,disk,lod}=g;
  if(ring){
    arc(.889,-.103,.118,.098,[PATTERN,ARMOUR,GRILLE,IRON],64);
    arc(.935,-.042,.022,.021,LIGHT,64);
    arc(.809,-.24,.043,.037,BRASS,56);
    each(16,(t,i)=>{
      const r=i%2?.872:.909;
      box(radial(t,r,-.12),.161,.17,.061,IRON,t);
      beam(radial(t,.834,-.091),radial(t,.811,-.265),.038,EDGE);
      if(!lod)box(radial(t,r,.002),.124,.047,.044,i%3?BRASS:CORE,t);
      if(i%2)return;
      const foot=radial(t,.886,-.02);
      disk(foot,.069,.16,ARMOUR,8);
      mast(foot,.07,i%4?.29:.46,PATTERN);
      mast(radial(t,.827,-.205),.078,i%4?-.214:-.325,IRON);
      beam(radial(t,.486,-.214),radial(t,.843,-.097),.073,IRON,.108);
      if(!lod){
        beam(radial(t,.605,-.208),radial(t,.89,.16),.024,BRASS);
        box(radial(t,.905,.124),.028,.063,.029,LIGHT,t);
      }
    });
  }else{
    for(const s of both){
      for(const [i,x] of [-.59,-.163,.28].entries()){
        const z=[.44,.512,.51][i]*s,h=[.307,.415,.47][i];
        const foot=[x,-.317,z], shoulder=[x,h*.63,z*.95];
        sweep([[foot,.055,.05],[[x,-.14,z],.086,.096],[shoulder,.05,.059],[[x,h,z*.8],.033,.036]],
          (i,j)=>i===0?IRON:j%3===0?BRASS:ARMOUR,[1,0,0],lod?4:8);
        mast([x,h-.02,z*.8],.045,.144+i*.035,EDGE);
        beam([x,h-.015,z*.81],[x,h+.044,0],.058,[ARMOUR,BRASS,IRON,GRILLE],.041);
        beam([x,h-.057,z*.83],[x,h-.01,0],.015,LIGHT);
        beam(shoulder,[x-.16,-.134,z],.026,BRASS);
        if(!lod){
          box([x,h*.4,z*1.1],.047,.048,.017,CORE);
          beam(shoulder,[x+.155,-.1,z],.022,EDGE);
          for(let j=1;j<=4;j++){
            const dz=z*j*.157;
            beam([x,h+.039-.057*dz/z,dz],[x,h-.015-.05*dz/z,dz+.036*s],.015,PATTERN);
          }
          mast([x,-.264,z],.043,-.196,IRON);
        }
      }
      beam([-.81,-.071,.318*s],[.443,-.071,.318*s],.025,BRASS,.055);
      for(let j=0;j<(lod?6:14);j++){
        const x=-.77+j*(lod?.202:.087);
        box([x,-.033,s*.316],lod?.115:.055,.022,.02,j%4?LIGHT:CORE);
      }
      mast([.525,.009,.364*s],.086,.5,ARMOUR);
    }
  }
  // Counterweight and observation lantern on the back of the dock.
  const c=[.656,.291,0];
  disk(c,.108,.174,IRON,12);
  disk(add(c,[0,.09,0]),.116,.038,LIGHT,12);
  mast(add(c,[0,.103,0]),.135,ring?.289:.446,PATTERN,8);
  if(!ring){
    arc(.734,.088,.05,.039,BRASS,30,-1.34,2.68);
    arc(.733,.12,.028,.018,LIGHT,30,-1.34,2.68);
  }
}

function fortress(g,ramilies) {
  const {box,beam,disk,arc,mast,lod}=g;
  if(ramilies){
    arc(.733,-.021,.111,.123,[BRASS,ARMOUR,IRON,GRILLE],48);
    arc(.789,-.039,.02,.025,LIGHT,48);
    each(4,t=>{
      const a=t+PI/4;
      for(const s of both){
        beam(radial(t+s*.112,.751,.12),radial(t+s*.436,.733,.28),.062,PATTERN);
        beam(radial(t+s*.108,.735,.11),radial(t+s*.585,.722,-.173),.048,ARMOUR);
      }
      disk(radial(a,.734,.079),.101,.397,ARMOUR,8);
      turret(g,radial(a,.734,.309),a,.87);
      mast(radial(a,.734,-.114),.096,-.329,IRON);
    });
  }else{
    arc(.306,.365,.036,.036,BRASS,32);
    arc(.217,-.268,.065,.09,ARMOUR,24);
    arc(.235,-.319,.027,.026,CORE,24);
  }
  each(4,(t,i)=>{
    if(!ramilies)turret(g,radial(t,.625,.323),t,1.085);
    for(const s of both){
      const offset=(r,z,h)=>shift(radial(t,r,h),t+PI/2,z*s);
      beam(offset(.235,.127,.208),offset(.864,.127,.208),.037,PATTERN,.057);
      for(let j=0;j<(lod?4:9);j++)box(offset(.329+j*(lod?.143:.063),.15,.21),lod?.09:.038,.029,.026,j%3?LIGHT:CORE,t);
      if(!lod){
        for(let j=0;j<4;j++)beam(offset(.345+j*.134,.149,.271),offset(.368+j*.132,.144,.038),.019,BRASS);
        mast(offset(.81,.106,.284),.032,ramilies?.168:.223,EDGE);
      }
    }
    const angle=t+PI*.25;
    mast(radial(angle,.245,.204),.071,ramilies?.42:.543,ARMOUR);
    beam(radial(t,.705,.082),radial(t,.168,-.454),.051,ARMOUR,.101);
    if(!lod){
      beam(radial(t,.526,.063),radial(t,.106,-.63),.025,BRASS);
      beam(radial(t,.525,.296),radial(t,.127,.628),.041,PATTERN);
      box(radial(t,.3,.453),.024,.103,.057,i%2?LIGHT:CORE,t);
    }
  });
}

function lantern(g) {
  const {disk,sweep,arc,mast,beam,lod}=g;
  arc(.319,-.094,.055,.062,BRASS,24);
  arc(.283,.629,.039,.037,ARMOUR,24);
  arc(.282,.661,.029,.026,LIGHT,24);
  disk([0,-.619,0],.176,.126,IRON,12);
  disk([0,-.698,0],.126,.04,CORE,12);
  each(6,(t,i)=>{
    const at=(r,h)=>radial(t,r,h);
    sweep([[at(.114,-.602),.024],[at(.364,-.255),.042],[at(.315,-.045),.039],
      [at(.232,.116),.028],[at(.278,.655),.018],[at(.186,.817),.009]],
      (j,k)=>j===1?PATTERN:k===0?BRASS:ARMOUR,radial(t,1));
    mast(at(.278,.615),.029,i%2?.173:.253,EDGE);
    mast(at(.342,-.219),.039,i%2?-.268:-.412,IRON);
    if(!lod) {
      beam(at(.204,.221),at(.216,.527),.019,LIGHT);
      beam(at(.322,-.289),at(.231,-.015),.028,GRILLE);
      beam(at(.365,-.224),at(.35,-.091),.024,i%2?BRASS:CORE);
    }
  });
  if(!lod){
    for(const y of [.154,.182,.593])arc(.207,y,.024,.015,PATTERN,32);
    each(18,t=>beam(radial(t,.169,-.501),radial(t,.169,-.579),.016,LIGHT));
  }
}

function navigator(g){
  const {arc,disk,mast,beam,box,lod}=g;
  arc(.611,.098,.039,.04,BRASS,60);
  arc(.564,.116,.013,.012,LIGHT,60);
  arc(.417,.382,.029,.031,BRASS,48,0,TAU,'xz',.43,[0,.031,0]);
  arc(.345,-.284,.035,.038,PATTERN,42);
  if(!lod){
    arc(.419,.351,.014,.013,CORE,48,0,TAU,'xz',.43,[0,.031,0]);
    each(48,(t,i)=>box(radial(t,.636,.122),i%4?.025:.075,.019,.016,i%4?BRASS:LIGHT,t));
  }
  each(6,(t,i)=>{
    const at=(r,y)=>radial(t,r,y);
    beam(at(.754,.06),at(.225,.399),.027,BRASS);
    beam(at(.211,-.437),at(.677,-.032),.037,PATTERN);
    beam(at(.159,-.646),at(.368,-.263),.035,ARMOUR);
    disk(at(.733,.057),.053,.12,IRON,8);
    disk(at(.733,.131),.046,.044,CORE,8);
    mast(at(.733,.147),.056,i%2?.184:.315,ARMOUR);
    mast(at(.736,-.009),.043,-.19,EDGE);
    if(!lod){
      mast(at(.349,.081),.052,i%2?.392:.536,ARMOUR);
      for(let j=0;j<4;j++)box(at(.387+.054*j,.089),.027,.023,.05,LIGHT,t);
    }
  });
}

function mine(g){
  const {disk,arc,box,beam,mast,sweep,lod}=g;
  // Excavator on an octagonal turntable and two extending ore conveyors.
  const pad=[-.447,.057,.032];
  disk(pad,.229,.092,ARMOUR,10);
  arc(.188,.061,.033,.02,LIGHT,24,0,TAU,'xz',0,pad);
  disk([-.447,.148,.032],.106,.108,GRILLE,10);
  for(const s of both){
    const y=s===1?.481:.366,z=.302*s;
    beam([-.466,.175,.038],[-.699,y,z],.081,PATTERN,.108);
    beam([-.301,.123,.032],[-.699,y+.053,z],.026,BRASS);
    beam([-.698,y,z],[-.816,-.086,z],.025,EDGE);
    disk([-.819,-.088,z],.069,.079,IRON,8);
    disk([-.819,-.127,z],.073,.024,LIGHT,8);
    mast([-.819,-.14,z],.073,-.18,BRASS);
    if(!lod)for(let j=0;j<4;j++){
      const u=j*.183;
      box([-.49-.24*u,.26+(y-.163)*u,.026+(z-.026)*u],.027,.019,.047,LIGHT);
    }
    sweep([[[.222,.118,.218*s],.074,.039],[[.179,.092,.524*s],.061,.035],
      [[.122,-.322,.643*s],.036,.025]], [ARMOUR,BRASS,IRON,PATTERN]);
    beam([.132,-.229,.633*s],[.111,-.491,.346*s],.053,IRON);
    mast([.18,.083,.466*s],.042,.294,EDGE);
  }
  arc(.184,.349,.042,.034,BRASS,24,0,TAU,'xz',0,[.261,0,.115]);
  arc(.178,.381,.021,.022,LIGHT,24,0,TAU,'xz',0,[.261,0,.115]);
  for(let i=0;i<5;i++){
    box([-.171+i*.118,.028,-.376],.096,.154,.117,i%2?ARMOUR:GRILLE);
    box([-.171+i*.118,.074,-.442],.059,.024,.018,CORE);
  }
  if(!lod)each(10,t=>{
    beam(add([.261,0,.115],radial(t,.134,.531)),add([.261,0,.115],radial(t,.192,.301)),.016,EDGE);
  });
}

function furnace(g){
  const {arc,disk,beam,sweep,box,mast}=g;
  arc(.565,.052,.043,.071,PATTERN,48);
  arc(.603,.073,.021,.025,LIGHT,48);
  arc(.814,.033,.028,.043,BRASS,64);
  arc(.388,-.315,.026,.057,ARMOUR,40);
  arc(.383,-.357,.019,.025,CORE,40);
  each(18,(t,i)=>{
    const at=(r,y)=>radial(t,r,y);
    box(at(.679,.078),.236,.086,.073,i%3?ARMOUR:BRASS,t);
    box(at(.68,.127),.111,.016,.026,i%3?PATTERN:LIGHT,t);
    beam(at(.829,-.121),at(.469,-.246),.054,IRON);
    if(i%3)return;
    const chimney=at(.64,.214);
    disk(chimney,.083,.246,GRILLE,10);
    disk(at(.64,.324),.09,.043,BRASS,10);
    disk(at(.64,.352),.069,.023,LIGHT,10);
    sweep([[at(.619,.224),.053],[at(.464,.231),.051],[at(.312,.144),.045],
      [at(.158,.148),.039]],[BRASS,ARMOUR,PATTERN], [0,1,0],8);
    beam(at(.637,-.182),at(.384,-.34),.074,ARMOUR);
    mast(at(.663,-.142),.102,-.367,PATTERN,8);
    for(const s of both){
      const a=t+s*.129;
      beam(radial(a,.695,.082),radial(a,.411,.283),.028,BRASS);
      beam(radial(a,.41,.283),radial(a,.146,.271),.028,BRASS);
    }
  });
}

export const stations={
  'silence-reach/bastion-defense':['navy',bastion,true],
  'silence-reach/buoy-border':['patrol',lantern],
  'silence-reach/citadel-navigator':['citadel',navigator],
  'silence-reach/dock-void':['navy',g=>dock(g,false)],
  'silence-reach/fortress-naval':['navy',g=>fortress(g,false)],
  'silence-reach/outpost-asteroid':['mars',mine],
  'station-ring-port':['citadel',g=>dock(g,true)],
  'station-ramilies':['navy',g=>fortress(g,true)],
  'station-mechanicus':['mars',furnace]
};
