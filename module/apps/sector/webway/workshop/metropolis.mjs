// A street-level district. City coordinates are metres on the default 320 m
// map. Parcels stretch with the map; the architecture retains human scale.
import { CATALOG } from "./catalog.mjs";
import { cityBounds } from "../diorama/commorragh-assets.mjs";
import { SIDE, ground, plainTerrain } from "./terrain.mjs";

const {abs, sin, cos, hypot, min, max, PI} = Math;
const clamp = (x, a, b) => min(b,max(a,x));
const round = v => Math.round(v*1000)/1000;
const sides = [-1,1];
const kits = new Map(CATALOG.map(p=>[p.id,p]));
const lanes = [-90,0,90];
const phases = new Map();
for(const p of CATALOG){
  const key=p.id.replace(/-\d+$/,"");
  if(!phases.has(key)) phases.set(key,[]);
  phases.get(key).push(p.id);
}
function keyFor(seed){
  let h=1779033703;
  for(const c of String(seed??"")) h=Math.imul(h^c.codePointAt(0),16777619);
  return h&2147483647;
}
const unique=()=>globalThis.foundry?.utils?.randomID?.(12)??Math.random().toString(36).slice(2);
function barePiece(id,layerId,x,y,z,rotationY,scale){
  const oldCity=id==="glb-old_city";
  return {id:unique(),layerId,x,y,z,rotationY,scale,scaleX:1,scaleY:1,scaleZ:1,
    kitId:kits.has(id)?id:"",archetype:kits.has(id)?"kabal_spire":oldCity?"archon_bastion":id.slice(4),
    modelVariant:oldCity?"old_city":"",name:kits.get(id)?.name||id,
    showLabel:false,tint:"#ffffff",gmOnly:false,knownTo:[],notes:"",lore:"",locked:false};
}

// The lower harbour, bazaar, temple and high court meet at walkable grades.
// The staircase template climbs towards local -Z.
function grade(x,z){
  const north=x < -50 ? 23 : x > 50 ? 16 : 20;
  const south=x < -50 ? 7 : x > 50 ? -9 : 0;
  if(z < -55) return 8+(north-8)*clamp((-55-z)/20,0,1);
  if(z < 15) return 8*clamp((15-z)/15,0,1);
  if(z > 70) return south*clamp((z-70)/20,0,1);
  return 0;
}
function districtGround(map,seed,vertical){
  const t=plainTerrain(seed),phase=(seed%357)*PI/180,unit=320/(SIDE-1);
  const relief=(x,z)=>sin(x*.085 + phase)*cos(z*.111-phase)+.43*sin(x*.223+z*.271+2*phase)
    +.19*cos(.523*x-.365*z+phase);
  for(let j=0;j<SIDE;j++) for(let i=0;i<SIDE;i++){
    const x=i*unit-160,z=j*unit-160,k=j*SIDE+i, a=abs(x),b=abs(z);
    const q=relief(x,z), cx=x+unit*.5,cz=z+unit*.5;
    const seam=abs(abs(cx)-50+4.4*sin(cz*.063+phase*(cx<0?1:-1))+q*1.94);
    const rift=abs(cz+10+3.1*cos(cx*.092+phase)+q*1.25);
    const edge=(a**4+b**4)**.25+q*7;
    // Keep the road bed flat, then expose jagged rock and changes of strata
    // between adjacent vaults. Openings use cell centres, heights use vertices.
    const distance=min(...lanes.map(l=>abs(x-l)),abs(z-30),abs(z+40));
    let weather=(q*2.7+.66*sin(.033*x*z))*clamp((distance-9)/15,0,1);
    weather-=clamp((edge-119)/30,0,1)*(9+4*q);
    let coat=0;
    if(abs(q)<.15)coat=1;
    if(a>106 && x>0 && z>4 && z<69)coat=3;
    if(x>65 && z<-31 && q>.14)coat=4;
    if(x<-55 && z>48 && q>-.32)coat=2;
    if(distance<6.1)coat=2;
    const voids=seam<7.7+1.65*q || rift<6.2+q || edge>154 || (a>126 && abs(q)>.8 && distance>17);
    t.paint[k]=voids ? 5 : coat;
    t.heights[k]=Math.round(10*(grade(x,z)+weather)*vertical)/10||0;
  }
  map.terrain=t;
}

// Cut landing pads through the noise after laying out a block. Street axes
// have precedence, including the continuous grade beneath every staircase.
// Do not fill the chasm under suspended craft, open trusses or hanging spires.
function support(map, vertical){
  const stepX=map.width/(SIDE-1),stepZ=map.depth/(SIDE-1);
  const mid=(SIDE-1)/2;
  const {paint,heights}=map.terrain;
  const cover=new Float32Array(SIDE*SIDE);
  const put=(n,road)=>{
    const kit=kits.get(n.kitId),spec=kit?null:cityBounds(n);
    const unit=n.scale||1;
    const radius=spec?spec.radius*.73:0;
    const width=radius||(kit?.width||1)*unit*n.scaleX*.5;
    const depth=radius||(kit?.depth||1)*unit*n.scaleZ*.5;
    const x0=n.x/stepX+mid, z0=n.z/stepZ+mid;
    const c=cos(n.rotationY),s=sin(n.rotationY);
    const dx=(abs(c)*width+abs(s)*depth)/stepX+1.6;
    const dz=(abs(c)*depth+abs(s)*width)/stepZ+1.6;
    const u=abs(c)*stepX+abs(s)*stepZ,v=abs(s)*stepX+abs(c)*stepZ;
    const top=road?0:Math.round(10*n.y)/10||0;
    for(let j=max(0,Math.floor(z0-dz));j<=min(SIDE-1,z0+dz);j++)
      for(let i=max(0,Math.floor(x0-dx));i<=min(SIDE-1,x0+dx);i++){
        const a=(i-x0)*stepX,b=(j-z0)*stepZ,k=j*SIDE+i;
        const dist=max((abs(a*c-b*s)-width)/u,(abs(a*s+b*c)-depth)/v);
        const area=road?200:kit?min(80,width*depth):81;
        const score=area+1-dist;
        if(dist<.81 && score>cover[k]){
          const surface=grade((i-mid)*320/(SIDE-1),(j-mid)*320/(SIDE-1));
          heights[k]=road?(Math.round(10*surface*vertical)/10||0):top;
          cover[k]=score;
        }
        // Cell paint is sampled half a tile away from the terrain vertex.
        const m=a+stepX/2,t=b+stepZ/2;
        if(abs(m*c-t*s)<width+u*.48 && abs(m*s+t*c)<depth+v*.48 && paint[k]===5) paint[k]=1;
      }
  };
  for(const n of map.nodes){
    if(n.inverted||/^(bridge|skiff)(-|$)/.test(n.kitId))continue;
    // The pair of supports along each stair is embedded below the steps.
    if(abs(abs(n.x)*320/map.width-6.9)<.02)continue;
    put(n,/^(road|plaza|crossing|stairs)(-|$)/.test(n.kitId));
  }
  // Small pieces can straddle two landing pads. Rest them at the actual
  // interpolated surface, preserving the deck offsets of paving and bridges.
  for(const n of map.nodes){
    if(n.inverted || /^(bridge|skiff|stairs|road|crossing|plaza)(-|$)/.test(n.kitId)) continue;
    if(abs(abs(n.x)*320/map.width-6.9)<.02) continue;
    n.y=round(ground(map,n.x,n.z));
  }
}

export function populateDistrict(map,seed,{piece=barePiece,uid=unique}={}){
  const id=keyFor(seed);
  let stream=id;
  const random=()=>((stream=Math.imul(stream,1664525)+1013904223>>>0)/4294967296);
  const pick=list=>list[Math.floor(random()*list.length)];
  const skin=k=>pick(phases.get(k));
  const span=map.width/320, depth=map.depth/320;
  const vertical=clamp(min(span,depth),.75,1);
  const elevation=(x,z)=>Math.round(grade(x,z)*vertical*10)/10;
  map.expansive=true;
  map.districtEntry=true;
  map.hasTraffic=true;
  map.base="obsidian";
  map.sky="city";
  map.fog=.28;
  map.ambient=1.12;
  const layers=map.layers.map(l=>l.id);
  ["Улицы и пролёты","Владения и шпили","Ремёсла и жители","Свет и знамёна"].forEach((name,i)=>map.layers[i].name=name);
  districtGround(map,id,vertical);
  const add=(code,x,z,yaw=0,scale=1,layer=1,lift=0)=>{
    const node=piece(code,layers[layer],round(x*span),round(elevation(x,z)+lift),round(z*depth),yaw*PI/180,round(scale*vertical));
    map.nodes.push(node);
    return node;
  };
  const named=(code,name,x,z,yaw,scale)=>{
    const n=add(code,x,z,yaw,scale);
    n.name=name; n.showLabel=true;
    return n;
  };
  const prop=(code,x,z,yaw=0,s=1,lift=0)=>add(code,x,z,yaw,s,2,lift);
  const accent=(code,x,z,yaw=0,s=1,lift=0)=>add(code,x,z,yaw,s,3,lift);
  const flight=(x,z,d,w)=>{
    const a=elevation(x,z-d/2), b=elevation(x,z+d/2);
    const n=add("stairs",x,z,a<b?180:0,1,0);
    n.y=round(min(a,b)+.046*vertical);
    n.scaleX=round((w*span)/(4*vertical));
    n.scaleY=round(abs(a-b)/(3*vertical));
    n.scaleZ=round((d*depth)/(6*vertical));
  };
  const strip=(code,x,z,length,width,alongZ=false,lift=0)=>{
    const {width:w,depth:d}=kits.get(code);
    const n=add(code,x,z,alongZ?90:0,1,0,lift*vertical);
    n.scaleX=round(length*(alongZ?depth:span)/(w*vertical));
    n.scaleZ=round(width*(alongZ?span:depth)/(d*vertical));
    return n;
  };
  const road=(x,z,length,width,along=false,code="road")=>strip(code,x,z,length,width,along,-.102);
  const bridge=(x,z,length,along,code="bridge")=>strip(code,x,z,length,8,along,-.784);
  const links=(a,b,type)=>map.links.push({id:uid(),fromId:a.id,toId:b.id,type});

  // Three north-to-south promenades crossed by two east-to-west streets.
  for(const x of lanes){
    const w=x===0?10:8;
    for(const z of [-40,30]) strip(x?"crossing":"plaza-5",x,z,12,12,false,x?-.15:-.247);
    road(x,-94,38,w,true,"road-2");
    flight(x,-65,20,w);
    road(x,-50.5,9,w,true);
    road(x,-27,14,w,true,"road-3");
    bridge(x,-10,20.44,true,x<0?"bridge-2":x?"bridge-4":"bridge");
    flight(x,7.5,15,w);
    road(x,19.5,9,w,true);
    road(x,53,34,w,true,x===0?"road-2":"road-3");
    if(x===0)road(x,94,48,w,true);
    else {
      flight(x,80,20,w);
      road(x,104,28,w,true,x<0?"road-4":"road-5");
    }
  }
  for(const z of [-40,30]) for(const s of sides){
    road(s*20.5,z,29,8);
    bridge(s*50,z,30.36,false,s<0?"bridge-3":"bridge-5");
    road(s*74.5,z,19,8);
    road(s*114,z,36,8,false,"road-2");
  }

  // The axis is deliberately empty at eye level. Shafts and spires frame
  // a receding sequence of stair, causeway, arch, shrine and distant citadel.
  const crown=named("glb-black_heart_citadel","Крепость Семи Клинков",0,-126,0,3.54);
  named("archon-palace","Дом Безмолвной Клятвы",0,-88,0,1.81);
  add("gate",0,-31,0,1.54);
  add("gate-3",0,69,180,1.65);
  add("portal",0,118,180,1.82);
  for(const s of sides){
    const side=s<0?90:-90;
    add(s<0?"kabal-tower-3":"kabal-tower-7",s*19,-88,side*.39,1.61);
    add(skin("watch"),s*32,-102,side*.57,1.47);
    add(skin("pavilion"),s*29,-81,side,1.26);
    add(skin("shrine"),s*16,-51,side*.72,1.34);
    add(skin("watch"),s*29,-50,side*.48,1.52);
    add(skin("kabal-tower"),s*20,-29,side*.7,1.72);
    add(skin("tenement"),s*32,-29,side,1.36);
    add("colossus",s*9,-24,0,.98);
    add(skin("watch"),s*25,3,side*.56,1.89);
    add(skin("pavilion"),s*32,19,side*.33,1.28);
    add(s<0?"kabal-tower-5":"coven-spire",s*17,17,side*.67,1.29);
    add(skin("colossus"),s*8.6,20,side*.38,.87);
    add(skin("tenement"),s*13,41,side,1.44);
    add(s<0?"wych-hall":"bazaar",s*17,55,side,1.48);
    add(skin("kabal-tower"),s*29,44,side*.7,1.91);
    add(skin("pavilion"),s*30,62,side*.62,1.56);
    for(let i=0;i<4;i++){
      const z=71+i*11;
      add(skin(pick(["tenement","shack","watch"])),s*(14+random()*2),z,side+8*random(),1.1+random()*.42);
      add(skin(pick(["bazaar","factory","tenement"])),s*30,z,side*.8,1.18+random()*.29);
      prop(skin("stall"),s*7.9,z,side,1.03);
    }
    for(const z of [-79,-50,-31,-22,17,24,37,48,59,68,87,104]){
      const fire=[-79,-50,-22,17,37,68].includes(z);
      accent(fire?"brazier":skin("lamp"),s*6.38,z,side,fire?1.32:1.04);
    }
    for(const z of [-48,-28,18,40,52,68]){
      accent(s<0?"banner-3":"banner",s*9.15,z,side,1.26);
    }
    for(const z of [1,-21])add(skin("obelisk"),s*5.36,z,0,.97);
    // Arcades, processional fires and stair buttresses. These are separate
    // pickable pieces so a GM can remove one run without rebuilding a street.
    for(const z of [-65,7.5]){
      const length=z<0?20:15;
      const base=elevation(0,z+length/2);
      for(const delta of [-.4,0,.4]){
        const support=add("pillar-2",s*6.9,z+delta*length,side,1);
        const lift=elevation(0,z+delta*length)-base;
        support.y=base;
        support.scaleY=round((lift+4.08*vertical)/(7*vertical));
        accent("brazier",s*6.9,z+delta*length,side,.88,4.08*vertical);
      }
    }
    for(const z of [-48,-28,22,44]){
      prop(skin("citizen"),s*(11+random()),z+1,side,2.52);
      accent(skin("lamp"),s*23,z+2,side,1.09);
    }
    prop(skin("stall"),s*24,23,0,1.28);
    prop(skin("barrel"),s*20,24,0,.81);
    prop(skin("crate"),s*22,23,13,1.24);
    prop(skin("hoist"),s*28,-85,-side,.82);
    // Retaining galleries, stationed above the basins, leave the crossings open.
    for(const z of [-93,-77,-53,-28,18,44,61,83,100]){
      strip("fence-3",s*34,z,11,.62,true);
    }
  }

  const west=named("glb-incubus_shrine","Монастырь Последнего Резца",-92,-124,12,2.38);
  const east=named("glb-coven_glass_spire","Лаборатории под Зеркалом",93,-122,-9,2.62);
  const bazaar=named("glb-slave_promenade","Торги Чёрной Пыли",-119,52,72,2.48);
  const pit=named("arena-3","Амфитеатр Расплаты",119,51,-72,1.85);
  const port=named("glb-obsidian_starport","Причалы Холодной Звезды",93,126,180,2.48);
  const mills=named("glb-vertinex_hangar","Плавильни Даров",-91,126,162,2.28);
  add("glb-scourge_aerie",-123,-92,24,2.02);
  add("glb-anatomical_opera",120,-92,-11,2.41);
  add("glb-spire_pit_arena",123,88,-35,1.91);
  add("glb-old_city",-127,88,16,2.07);
  add("glb-archon_bastion",-120,-60,40,2.19);
  add("glb-flesh_tower",122,-60,-47,2.15);
  add("glb-sprawls_ruin",-24,130,148,2.04);
  add("glb-inverted_spire",48,127,110,1.86,1,39*vertical).inverted=true;

  // Separate material vocabularies for the cloisters, vats, fighting pits,
  // auction piers, industrial galleries and docks.
  for(const s of sides){
    const westBank=s<0, face=-s*90, lane=90*s;
    for(const [x,z] of [[74,-105],[71,-85],[107,-98],[108,-79],[75,-51],[106,-51],[71,-29],[106,-27],[123,-29]]){
      const palette=westBank ? ["shrine","cathedral","kabal-tower","pavilion"] : ["clinic","coven-spire","factory","tank"];
      add(skin(pick(palette)),s*x,z,x<90?-face:face,1.22+random()*.26);
    }
    for(const [x,z] of [[72,12],[107,12],[126,14],[75,46],[76,61],[73,100],[109,105],[127,105]]){
      let palette=westBank ? ["tenement","bazaar","kabal-tower"] : ["wych-hall","tribune","kabal-tower"];
      if(z>80)palette=westBank ? ["factory","pump","engine"] : ["dock","mast","crane"];
      add(skin(pick(palette)),s*x,z,x<90?-face:face,1.13+random()*.52);
    }
    for(const z of [-107,-90,-77,-53,-24,17,46,61,96,110]){
      const left=westBank?pick(["obelisk","altar","pillar"]):pick(["tank","growth","pump"]);
      const lower=westBank?pick(["stall","crate","barrel"]):pick(["crane","mast","hoist"]);
      prop(skin(z<0?left:lower),lane+s*9,z,face,1.06);
      accent(skin("lamp"),lane-s*5.21,z,-face,1.18);
    }
    for(const z of [-22,1]){
      add(westBank?"gate-5":"gate-4",lane,z,z>0?180:0,1.28);
    }
    for(const z of [-40,30]){
      for(const x of [34,66]){
        for(const e of sides){
          accent(z>0?"brazier":"lamp",s*x,z+e*5,0,1.23);
          add(skin("pillar"),s*(x===34?32:68),z+e*6.17,0,1.14);
        }
      }
      accent(skin("banner"),s*114,z+6,0,1.39);
      add(skin("watch"),s*134,z,face,1.53);
    }
    for(let i=0;i<6;i++){
      const x=lane+s*(18+i*5),z=18+43*random();
      if(abs(z-30)>6 && z<40)prop(skin("rubble"),x,z,face,1.11);
      prop(skin("citizen"),lane+s*(2+random()*2.2),40+i*4.2,face+random()*31,2.48);
    }
    for(const z of [-108,-86,-53,-31,10,57,92]){
      const col=(z<0?westBank?"obelisk":"tank":westBank?"crate":"mast");
      prop(skin(col),s*(z<0?127:113),z,face,.93);
    }
    for(const z of [-27,13,51,74,95]){
      prop(skin("skiff"),s*(48+random()*2),z,12+random()*23,1.25,4+random()*7);
    }
  }
  // Workshops and harbour lanes in the foreground. Cluster props in pairs
  // beside the street, keeping its middle clear for a ground-level camera.
  for(let i=0;i<14;i++){
    const s=i%2?1:-1, z=39+i*5.34;
    prop(skin("citizen"),s*(3+random()*.9),z,-s*83+random()*36,2.38+random()*.48);
    prop(skin(i%3?"crate":"barrel"),s*(8+random()*1.04),z,random()*72,.91);
  }
  for(let i=0;i<6;i++){
    const x=-126+i*5;
    prop(skin("stall"),x,36,180,1.13);
    prop(skin("rack"),x,22,0,.99);
    add(skin("tribune"),-x,38,180,.74);
  }
  links(crown,west,"skybridge");
  links(crown,east,"skybridge");
  links(west,bazaar,"raid_route");
  links(east,pit,"raid_route");
  links(mills,bazaar,"skybridge");
  links(port,pit,"raid_route");
  links(mills,port,"raid_route");
  support(map,vertical);
  return map;
}
