import {
  PI, TAU, each, add, portal, radial, IRON, BRASS, ARMOUR, EDGE, LIGHT, CORE, GRILLE, PATTERN
} from './geometry.mjs';

const both=[-1,1];
const face=(g,...args)=>g.arc(...args,'xy');
function gem(g,pos,r,h,tint){
  g.sweep([[add(pos,[0,-h,0]),.04*r],[add(pos,[0,-.17*h,0]),r],
    [add(pos,[0,.36*h,0]),r*.84],[add(pos,[0,h,0]),r*.04]],tint,[0,0,1],g.lod?4:6);
}

// Nested projection of a hypercube, with each outer corner anchored to an
// inner corner beneath the brass frame. No billboard or alpha sorting needed.
function tesseract(g){
  const {arc,beam,sweep}=g;
  const point=([x,y,z],r)=>{
    const a=.46,b=.29,X=x*Math.cos(a)-y*Math.sin(a),Y=y*Math.cos(a)+x*Math.sin(a);
    return [X*r,(Y*Math.cos(b)-z*Math.sin(b))*r,(z*Math.cos(b)+Y*Math.sin(b))*r];
  };
  for(const x of both)for(const y of both)for(const z of both){
    const c=[x,y,z],p=point(c,.511);
    for(let i=0;i<3;i++){
      if(c[i]===1)continue;
      const end=[...c];end[i]=1;
      const at=(f,r=.511)=>point(c.map((v,k)=>v+(end[k]-v)*f),r);
      beam(at(0,.224),at(1,.224),.038,LIGHT);
      beam(p,at(1),.049,[PATTERN,EDGE,IRON,BRASS]);
      beam(at(.145,.535),at(.854,.535),.011,CORE);
      for(const f of [.053,.145,.851,.945]){
        sweep([[at(f-.019),.04],[at(f+.019),.04]],[BRASS,IRON,PATTERN,ARMOUR]);
      }
    }
    sweep([[point(c,.194),.017],[point(c,.342),.011],[point(c,.5),.03]],EDGE);
    sweep([[point(c,.435),.022],[point(c,.519),.086],[point(c,.582),.006]],
      (j,k)=>j===0?PATTERN:k%3?BRASS:LIGHT,[0,1,0],8);
  }
  arc(.714,0,.029,.026,BRASS,72,0,TAU,'xz',.467);
  arc(.377,0,.012,.014,CORE,54,0,TAU,'xy',-.2);
  gem(g,[0,0,0],.158,.285,[CORE,LIGHT,EDGE]);
  each(12,t=>{
    const a=t+.052;
    arc(.822,0,.034,.021,[LIGHT,BRASS,ARMOUR,EDGE],6,a,.31,'xz',-.506);
  });
}

// Double-sided portal. Broad petal-shaped ribs create a thick pierced rim,
// leaving the original textured heart and antler-like crest unobstructed.
function webway(g,local){
  const {sweep,lod}=g;
  const n=local?8:6;
  for(const side of both){
    face(g,.425,.153*side,.026,.032,LIGHT,48,0,TAU);
    face(g,.492,.164*side,.067,.042,[PATTERN,ARMOUR,IRON,BRASS],48,0,TAU);
    each(n,(a,i)=>{
      const t=a+PI/2,A=local?.375:.469,z=side*(i%2?.321:.393);
      const shell=[
        [portal(t-.18,.564,.033*side),.047,.048],
        [portal(t-.12,.55,.182*side),.058,.061],
        [portal(t,.499,z*.88),.035,.059],
        [portal(t+.103,.448,z),.014,.028],
        [portal(t+A,.419,z*.77),.004,.003]
      ];
      sweep(lod?shell.filter((_,k)=>k!==1):shell,[BRASS,ARMOUR,EDGE,IRON,PATTERN,ARMOUR],portal(t,1),lod?4:6);
      if(!lod) {
        face(g,.454,.207*side,.017,.024,i%2?CORE:BRASS,6,t+.056,TAU/n-.246);
        gem(g,portal(t-.085,.541,.205*side),.027,.058,i%2?LIGHT:CORE);
      }
    });
  }
  each(n,(a,i)=>{
    const t=a+PI/2;
    const r=local?.842:.766;
    sweep([[portal(t-.3,.486,-.019),.061,.071],[portal(t-.174,.611,.038),.047,.082],
      [portal(t,.712,.067),.034,.052],[portal(t+.342,i%2?r-.054:r,.083),.004,.005]],
      [ARMOUR,EDGE,BRASS,IRON,PATTERN,EDGE],[0,0,1],lod?4:6);
  });
}

function archeotech(g){
  const {arc,beam,sweep}=g;
  each(8,(t,i)=>{
    const u=t+.117;
    arc(.797,0,.046,.078,[PATTERN,ARMOUR,BRASS,IRON],9,u,.592,'xz',.337);
    arc(.825,0,.018,.041,LIGHT,8,u+.041,.51,'xz',.337);
    const p=(r,h)=>radial(t,r,h);
    sweep([[p(.49,-.384),.014],[p(.723,-.194),.048],[p(.763,.013),.045],
      [p(.644,.436),.037],[p(.322,.724),.008]],[IRON,BRASS,ARMOUR,PATTERN],radial(t,1),6);
    gem(g,p(.771,.011),.046,.102,i%2?BRASS:CORE);
    beam(p(.407,-.277),p(.753,.013),.034,ARMOUR);
  });
  for(const s of both){
    face(g,.338,.317*s,.021,.029,CORE,44,0,TAU);
    face(g,.379,.298*s,.037,.047,[BRASS,IRON,ARMOUR,EDGE],44,0,TAU);
    each(8,t=>beam(portal(t,.384,.319*s),portal(t,.46,.088*s),.029,BRASS));
  }
}

function chaos(g){
  const {beam,sweep}=g;
  for(const side of both){
    for(const x of both){
      const p=(u,v,z)=>[x*u,v,z*side];
      sweep([[p(.549,-.708,.073),.09],[p(.474,-.364,.277),.071],[p(.423,-.15,.299),.049],
        [p(.391,.227,.181),.037],[p(.266,.508,.096),.006]], [ARMOUR,BRASS,IRON,EDGE], [1,0,0],6);
      sweep([[p(.518,-.493,.126),.046],[p(.66,-.214,.196),.048],[p(.763,.007,.123),.038],
        [p(.832,.317,.053),.003]],[EDGE,ARMOUR,PATTERN,IRON], [1,0,0],6);
      beam(p(.39,-.601,.171),p(.474,-.333,.352),.026,LIGHT);
      for(let j=0;j<4;j++){
        const f=j*.104;
        sweep([[p(.449,-.368+f,.255),.042],[p(.507,-.284+f,.334),.028],
          [p(.549,-.155+f,.435),.004]],[PATTERN,EDGE,IRON], [1,0,0],5);
      }
    }
    each(8,(t,i)=>{
      const a=t+.065;
      face(g,.315,.13*side,.041,.045,[IRON,BRASS,PATTERN,ARMOUR],6,a,.54);
      face(g,.277,.146*side,.019,.016,i%2?LIGHT:CORE,6,a,.45);
      sweep([[portal(t,.289,.125*side),.029],[portal(t,.344,.213*side),.013],
        [portal(t,.428,.309*side),.004]],ARMOUR,portal(t,1));
    });
  }
  gem(g,[0,0,0],.072,.204,[LIGHT,CORE,EDGE]);
}

function necron(g){
  const {box,beam,sweep}=g;
  for(const x of both)for(const side of both){
    const p=(u,v,z)=>[x*u,v,z*side];
    box(p(.48,-.651,.208),.316,.108,.39,GRILLE);
    box(p(.481,-.578,.231),.279,.044,.358,BRASS);
    for(let i=0;i<3;i++){
      const a=.334+i*.109,b=.513-i*.213,z=.211+i*.046;
      sweep([[p(a,-.569,z),.063,.089],[p(a,b-.102,z*.831),.057,.059],
        [p(a-.023,b,z*.711),.039,.042]],[IRON,PATTERN,ARMOUR,EDGE],[1,0,0]);
      beam(p(a,-.456,z+.089),p(a,b-.166,z*.831+.059),.017,i%2?CORE:LIGHT);
      for(let j=0;j<3;j++)box(p(a,-.519+j*.037,z+.091),.087,.012,.011,j===1?CORE:BRASS);
    }
    beam(p(.44,-.101,.306),p(.177,.571,.091),.047,PATTERN);
    beam(p(.455,-.089,.319),p(.184,.593,.114),.016,LIGHT);
  }
  for(const side of both){
    face(g,.254,.217*side,.03,.046,ARMOUR,10,0,TAU);
    face(g,.224,.233*side,.014,.017,CORE,10,0,TAU);
    gem(g,[0,0,.276*side],.074,.159,[GRILLE,LIGHT,BRASS]);
  }
}

function spires(g,dark) {
  const {sweep,arc}=g;
  const n=dark?8:5;
  each(n,(t,i)=>{
    const a=t+.415,dir=i%2&&dark?-1:1;
    const limb=(u,r,y,w,h)=>[radial(u,r,y*dir),w,h];
    if(dark){
      sweep([limb(a,.15,-.261,.059,.067),limb(a+.151,.396,-.185,.06,.12),
        limb(a+.165,.575,.041,.048,.077),limb(a+.273,.661,.265,.033,.049),
        limb(a+.472,.637,.59,.003,.004)], [IRON,BRASS,ARMOUR,PATTERN,EDGE,IRON],radial(t,1),6);
      for(let j=0;j<3;j++){
        const d=.082*j;
        sweep([limb(a+.156,.483+d,-.104+.93*d,.038,.045),
          limb(a+.13,.552+d,-.059+.93*d,.023,.032),
          limb(a+.058,.768+d,.237+.93*d,.003,.005)],[PATTERN,EDGE,ARMOUR],radial(t,1),5);
      }
      gem(g,radial(a+.155,.622,.025*dir),.032,.115,LIGHT);
      arc(.429,-.161,.031,.023,CORE,9,a,.6);
    }else{
      sweep([limb(a,.134,-.318,.032,.066),limb(a+.088,.375,-.178,.041,.12),
        limb(a+.307,.634,.062,.047,.106),limb(a+.498,.651,.296,.033,.068),
        limb(a+.683,.547,.551,.021,.033),limb(a+.88,.288,.802,.004,.004)],
        [ARMOUR,EDGE,BRASS,GRILLE,IRON,ARMOUR,EDGE,ARMOUR],radial(t,1),8);
      sweep([limb(a+.245,.483,-.059,.024,.044),limb(a+.57,.621,-.124,.021,.067),
        limb(a+.862,.572,-.316,.012,.043),limb(a+1.238,.351,-.577,.003,.003)],
        [EDGE,BRASS,IRON,PATTERN,ARMOUR],radial(t,1),6);
      gem(g,radial(a+.373,.703,.117),.035,.089,CORE);
      arc(.588,.07,.044,.036,BRASS,12,a+.041,.791);
      arc(.617,.067,.017,.024,LIGHT,12,a+.091,.697);
    }
  });
  const a=dark?.391:.557;
  arc(.337,a,.022,.028,BRASS,48);
  arc(.347,a-.037,.012,.018,LIGHT,48);
}

export const arcana={
  'anomaly-tesseract':['citadel',tesseract,true],
  'gate-archeotech':['navy',archeotech],
  'gate-chaos':['occult',chaos],
  'gate-necron':['shard',necron],
  'gate-webway':['bone',g=>webway(g,false)],
  'silence-reach/gate-webway':['shard',g=>webway(g,true)],
  'station-chaos':['occult',g=>spires(g,true)],
  'station-xenos':['bone',g=>spires(g,false)]
};
