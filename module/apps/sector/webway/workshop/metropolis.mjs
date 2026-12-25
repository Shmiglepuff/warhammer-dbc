// A street-level district. City coordinates are metres on the default 320 m
// map. Parcels stretch with the map; the architecture retains human scale.
import { CATALOG } from "./catalog.mjs";
import { cityBounds } from "../diorama/commorragh-assets.mjs";
import { SIDE, ground, plainTerrain, settle } from "./terrain.mjs";
import { generateLandscape } from "./landscape.mjs";
import { quarters, families, forecourts, outskirts } from "./quarters.mjs";
import { approach, furnish } from "./approaches.mjs";

const {abs, sin, cos, hypot, min, max, PI} = Math;
const clamp = (x, a, b) => min(b,max(a,x));
const round = v => Math.round(v*1000)/1000;
const sides = [-1,1];
const kits = new Map(CATALOG.map(p=>[p.id,p]));
const lanes = [-90,0,90];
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

// Preserve the roadbed and the mouths of all three upper approaches when
// the GM selects a different landform. Bake it before adding suspended spans.
function fitLandscape(map,kind,seed,vertical){
  const land=generateLandscape(map,kind,seed),old=map.terrain;
  for(let i=0;i<land.heights.length;i++){
    const x=(i%SIDE)*320/(SIDE-1)-160,z=Math.floor(i/SIDE)*320/(SIDE-1)-160;
    const route=min(...lanes.map(l=>abs(x-l)),abs(z-30),abs(z+40),
      max(abs(abs(x)-38.6),abs(z-6)-47),max(abs(z+1),abs(abs(x)-62)-24));
    const factor=clamp((route-8)/12,0,1);
    const diff=clamp(land.heights[i]-old.heights[i],-16*vertical,12*vertical);
    land.heights[i]=Math.round(10*(old.heights[i]+diff*factor))/10||0;
    if(route<7)land.paint[i]=old.paint[i];
  }
  settle(map.nodes,map,{...map,terrain:land});
  map.terrain=land;
}

export function populateDistrict(map,seed,{piece=barePiece,uid=unique,relief="auto"}={}){
  const id=keyFor(seed);
  let stream=id;
  const random=()=>((stream=Math.imul(stream,1664525)+1013904223>>>0)/4294967296);
  const pick=list=>list[Math.floor(random()*list.length)];
  const skin=k=>pick(families.get(k));
  const span=map.width/320, depth=map.depth/320;
  const vertical=clamp(min(span,depth),.75,1);
  const flat=relief==="flat";
  const elevation=(x,z)=>flat?0:Math.round(grade(x,z)*vertical*10)/10;
  map.expansive=true;
  map.districtEntry=true;
  map.hasTraffic=true;
  const style=map.style=Object.hasOwn(quarters,map.style)?map.style:"kabal";
  const district=quarters[style];
  const entrance=approach[style];
  const [wardens,wings,drops]=forecourts[style];
  const court=style==="kabal";
  map.base=district.base;
  map.sky=district.sky;
  map.fog=style==="shadow"?.52:map.sky==="mist"?.39:.28;
  map.ambient=style==="shadow"?.86:1.12;
  const layers=map.layers.map(l=>l.id);
  ["Улицы и пролёты","Владения и шпили","Ремёсла и причалы","Свет и знамёна"].forEach((name,i)=> { map.layers[i].name = name; });
  if(flat)delete map.terrain;
  else districtGround(map,id,vertical);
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
  const strip=(code,x,z,length,width,alongZ=false,lift=0)=>{
    const {width:w,depth:d}=kits.get(code);
    const n=add(code,x,z,alongZ?90:0,1,0,lift*vertical);
    n.scaleX=round(length*(alongZ?depth:span)/(w*vertical));
    n.scaleZ=round(width*(alongZ?span:depth)/(d*vertical));
    return n;
  };
  const road=(x,z,length,width,along=false,code="road")=>strip(code,x,z,length,width,along,-.102);
  const flight=(x,z,d,w)=>{
    if(flat)return road(x,z,d,w,true,district.road);
    const a=elevation(x,z-d/2), b=elevation(x,z+d/2);
    const n=add(x?"stairs":entrance.stair,x,z,a<b?180:0,1,0);
    n.y=round(min(a,b)+.046*vertical);
    n.scaleX=round(((x?w:entrance.width)*span)/(4*vertical));
    n.scaleY=round(abs(a-b)/(3*vertical));
    n.scaleZ=round((d*depth)/(6*vertical));
  };
  const bridge=(x,z,length,along,code="bridge")=>strip(code,x,z,length,8,along,-.784);
  const links=(a,b,type)=>map.links.push({id:uid(),fromId:a.id,toId:b.id,type});

  // Three north-to-south promenades crossed by two east-to-west streets.
  for(const x of lanes){
    const w=x===0?10:8;
    for(const z of [-40,30]) strip(x?"crossing":district.plaza,x,z,12,12,false,x?-.15:-.247);
    road(x,-94,38,w,true,"road-2");
    flight(x,-65,20,w);
    road(x,-50.5,9,w,true);
    road(x,-27,14,w,true,"road-3");
    bridge(x,-10,20.44,true,x<0?"bridge-2":x?"bridge-4":district.bridge);
    flight(x,7.5,15,w);
    road(x,19.5,9,w,true);
    road(x,53,34,w,true,x===0?district.road:"road-3");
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
  // The cut in the rock is irregular. Make a level toe for every flight
  // before support() bakes the real terrain, never under the high decks.
  for(const s of sides){
    strip("plaza-2",s*38.6,55,6,6,false,-.22);
    strip("road-3",s*85,-1,3,4,false,-.106);
  }

  // The axis is deliberately empty at eye level. Shafts and spires frame
  // a receding sequence of stair, causeway, arch, shrine and distant citadel.
  const crown=named("glb-black_heart_citadel","Крепость Семи Клинков",0,-126,0,3.54);
  const hall=({kabal:"Дом Безмолвной Клятвы",arena:"Трибуны дуэлянтов",docks:"Верхняя пристань",
    coven:"Дом пересадки",scar:"Святилище запечатанных врат",fringe:"Рынок изгнанников"})[style];
  named(district.hall,hall||kits.get(district.hall).name,0,-88,0,1.81);
  add(district.gate,0,-31,0,1.54);
  add("gate-3",0,69,180,1.65);
  add("portal",0,118,180,1.82);
  // Fit the interchangeable façades into fixed lots. The silhouettes keep
  // their own height instead of stretching every district to the same skyline.
  const frontage=(id,x,z,angle,size)=>{
    const kit=kits.get(id);
    const n=add(id,x,z,angle,size*min(1.34,8/max(kit.width,kit.depth)));
    n.tint=district.tint;
    return n;
  };
  for(const s of sides){
    const side=s<0?90:-90;
    const bank=s<0?0:1;
    frontage(court?s<0?"kabal-tower-3":"kabal-tower-7":skin(district.tower),s*19,-88,side*.39,1.61);
    add(skin("watch"),s*32,-102,side*.57,1.47);
    frontage(skin(court?"pavilion":district.edge[0]),s*29,-81,side,1.26);
    frontage(skin(court?"shrine":district.edge[1]),s*16,-51,side*.72,1.34);
    add(skin("watch"),s*29,-50,side*.48,1.52);
    frontage(skin(district.tower),s*20,-29,side*.7,1.72);
    frontage(skin(district.edge[2]),s*30,-29,side,1.25);
    add("colossus",s*9,-24,0,.98);
    frontage(skin(court?"watch":district.tower),s*25,3,side*.56,1.7);
    frontage(skin(court?"pavilion":district.edge[1]),s*30,19,side*.33,1.28);
    frontage(wings[bank],s*18,16,side*.49,1.35);
    const guard=wardens[bank],profile=kits.get(guard);
    if(style==="arena")add(guard,s*13.8,4,side*.44,1.22);
    else if(guard.startsWith("colossus"))add(guard,s*8.6,20,side*.38,.87);
    else {
      const size=min(1.58,4.35/max(profile.width,profile.depth));
      const totem=add(guard,s*8.6,20,side*.38,size);
      totem.scaleY=round(clamp(10/(size*profile.height),1,1.69));
      totem.tint=district.tint;
    }
    frontage(skin(court?"tenement":district.edge[1]),s*14,42,side,1.33);
    frontage(skin(court?s<0?"wych-hall":"bazaar":district.edge[0]),s*17,55,side,1.48);
    frontage(skin(district.tower),s*29,44,side*.7,1.7);
    frontage(skin(court?"pavilion":district.edge[1]),s*29,62,side*.62,1.4);
    for(let i=0;i<4;i++){
      const z=71+i*11;
      frontage(skin(pick(district.house)),s*(14+random()*2),z,side+8*random(),1+random()*.18);
      frontage(skin(pick(district.edge)),s*30,z,side*.9,1.08+random()*.21);
      prop(skin(pick(district.wares)),s*7.9,z,side,.9);
    }
    for(const z of [-79,-50,-31,-22,17,24,37,48,59,68,87,104]){
      if(!court&&[17,24].includes(z))continue;
      const fire=[-79,-50,-22,17,37,68].includes(z);
      accent(fire?entrance.fire:district.lamp,s*6.38,z,side,fire?1.32:1.04);
    }
    for(const z of [-48,-28,18,40,52,68]){
      accent(district.flag,s*9.15,z,side,1.26);
    }
    for(const z of [1,-21])add(skin("obelisk"),s*5.36,z,0,.97);
    // Arcades, processional fires and stair buttresses. These are separate
    // pickable pieces so a GM can remove one run without rebuilding a street.
    for(const z of [-65,7.5]){
      const length=z<0?20:15;
      const base=elevation(0,z+length/2);
      for(const delta of [-.4,0,.4]){
        const support=add(district.pillar,s*6.9,z+delta*length,side,1);
        const lift=elevation(0,z+delta*length)-base;
        support.y=base;
        support.scaleY=round((lift+4.08*vertical)/(7*vertical));
        accent(entrance.crown||entrance.fire,s*6.9,z+delta*length,side,.88,4.08*vertical);
      }
    }
    for(const z of [-48,22]){
      accent(district.lamp,s*23,z+2,side,1.09);
    }
    prop(skin(court?"stall":district.wares[0]),s*24,23,0,1.28);
    prop(skin(court?"barrel":district.wares[1]),s*20,24,0,.81);
    prop(skin(court?"crate":district.wares[2]),s*22,23,13,1.12);
    prop(skin("hoist"),s*28,-85,-side,.82);
    // Retaining galleries, stationed above the basins, leave the crossings open.
    for(const z of [-93,-77,-53,-28,18,44,61,83,100]){
      strip(district.rail,s*34,z,11,.62,true);
    }
  }

  const west=named("glb-incubus_shrine","Монастырь Последнего Резца",-92,-124,12,2.38);
  const east=named("glb-coven_glass_spire","Лаборатории под Зеркалом",93,-122,-9,2.62);
  const bazaar=named("glb-slave_promenade","Торги Чёрной Пыли",-119,52,72,2.48);
  const pit=named("arena-3","Амфитеатр Расплаты",119,51,-72,1.85);
  const port=named("glb-obsidian_starport","Причалы Холодной Звезды",93,126,180,2.48);
  const mills=named("glb-vertinex_hangar","Плавильни Даров",-91,126,162,2.28);
  const rim=outskirts[style]||["scourge_aerie","anatomical_opera","spire_pit_arena","old_city"];
  add("glb-"+rim[0],-123,-92,24,2.02);
  add("glb-"+rim[1],120,-92,-11,2.41);
  add("glb-"+rim[2],123,88,-35,1.91);
  add("glb-"+rim[3],-127,88,16,2.07);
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
      if(court||x<90)add(skin(pick(palette)),s*x,z,x<90?-face:face,1.22+random()*.26);
      else frontage(skin(pick(district.house)),s*x,z,face,1.22+random()*.26);
    }
    for(const [x,z] of [[72,12],[107,12],[126,14],[75,46],[76,61],[73,100],[109,105],[127,105]]){
      let palette=westBank ? ["tenement","bazaar","kabal-tower"] : ["wych-hall","tribune","kabal-tower"];
      if(z>80)palette=westBank ? ["factory","pump","engine"] : ["dock","mast","crane"];
      if(court||x>90)add(skin(pick(palette)),s*x,z,x<90?-face:face,1.13+random()*.52);
      else frontage(skin(pick(district.edge)),s*x,z,-face,1.13+random()*.38);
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
  for(let i=0;i<(court?14:6);i++){
    const s=i%2?1:-1, z=39+i*5.34;
    prop(skin(i%3?"crate":"barrel"),s*(8+random()*1.04),z,random()*72,.91);
  }
  for(let i=0;i<(court?6:4);i++){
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
  if(!flat){
    if(relief!=="auto")fitLandscape(map,relief,seed,vertical);
    support(map,vertical);
  }

  // A second street above each canal. Walk up from the lower yards, cross
  // the existing avenue above its bridge, climb again, then either follow
  // the canal north to the cloisters or turn across it to the outer bank.
  // Never run the ground leveller over these pieces: it would bury the
  // lower roads, seal the openings and lift the skyline off its foundations.
  const high=(code,x,z,y,yaw=0,layer=0)=>{
    const n=add(code,x,z,yaw,1,layer);
    n.y=round(vertical*y);
    n.tint=district.tint;
    return n;
  };
  const spanAt=(code,x,z,y,length,across,along=false)=>{
    const n=high(code,x,z,y,along?90:0);
    const kit=kits.get(code);
    n.scaleX=round((along?depth:span)*length/(kit.width*vertical));
    n.scaleZ=round((along?span:depth)*across/(kit.depth*vertical));
    return n;
  };
  const deck=(x,z,y,length,width,along=false)=>{
    const n=spanAt(style==="docks"||style==="fringe"?"road-5":district.road,x,z,y-.169,length,width,along);
    // Overlapping trim catches the footings below without changing the grade.
    for(const s of sides){
      const offset=s*(width/2-.17);
      const rail=spanAt(district.rail,x+(along?offset:0),z+(along?0:offset),y-.088,length,.42,along);
      rail.scaleY=.66;
    }
    return n;
  };
  const rise=(x,z,y,top,length,yaw,code)=>{
    const n=high(code,x,z,y,yaw);
    const along=abs(yaw)===90;
    n.scaleX=round((along?depth:span)*5.25/(4*vertical));
    n.scaleZ=round((along?span:depth)*length/(6*vertical));
    n.scaleY=round((top-y)/3);
    return n;
  };
  const pier=(x,z,y)=>{
    // At a jagged edge keep a rock tooth under the pier instead of cutting
    // off the shaft in empty space. Cell paint, unlike height, is discrete.
    const tile=(a)=>Math.floor((a/320+.5)*(SIDE-1));
    if(map.terrain)for(const dx of [-1.4,1.4])for(const dz of [-1.4,1.4]){
      const i=tile(z+dz)*SIDE+tile(x+dx);
      if(map.terrain.paint[i]===5)map.terrain.paint[i]=1;
    }
    const base=ground(map,x*span,z*depth)/vertical;
    const n=high(district.pillar,x,z,base-.35,0,1);
    n.scaleY=round((y-base+.53)/7);
    n.scaleX=n.scaleZ=1.42;
  };
  const lower=flat?7.6:9.6,upper=flat?12.8:16.6,x0=38.6,x1=65.6;
  for(const s of sides){
    const x=s*x0;
    rise(x,-30,.065+elevation(0,-38)/vertical,upper,16,180,"stairs-3");
    const balcony=deck(x,-13,upper,18,6,true);
    balcony.name=district.avenue+(s<0?" · запад":" · восток");
    spanAt(district.plaza,x,-1,upper-.296,6,6);
    rise(x,9,lower,upper,14,0,"stairs-2");
    deck(x,25,lower,18,6,true);
    rise(x,43,.076,lower,18,0,style==="docks"?"stairs-4":"stairs-3");
    deck(s*52.1,-1,upper,21,5.25);
    deck(s*x1,-1,upper,6,5.25);
    rise(s*76.05,-1,elevation(0,-1)/vertical+.063,upper,14.9,90*s,"stairs-2");
    for(const [px,pz,y] of [[x,-21.5,upper],[x,-1,upper],[x,17,lower],[x,33,lower],[s*x1,-1,upper]]){
      pier(px,pz,y);
    }
    // Hollow underneath. Blade-like drops and chained crest strips read
    // from below while leaving room for the original ground approaches.
    const down=high(style==="coven"?"growth-3":"obelisk-3",s*52.1,-1,upper-.12,0,1);
    down.inverted=true;
    down.scaleY=1.58;
    const eave=high(district.pillar,x,-12,upper-.1,0,1);
    eave.inverted=true;
    for(const [px,pz,y] of [[s*36.2,-1,upper],[s*63.4,1.05,upper],[s*36.2,32,lower]]){
      high(district.lamp,px,pz,y,0,3);
    }
    // Foothill service conduits and faced retaining walls break up the bare
    // slope on either side of the processional stair.
    if(!flat)for(const z of [4,10]){
      const floor=ground(map,s*9.7*span,z*depth)/vertical;
      const facing=spanAt(district.wall,s*9.7,z,floor-1.94,6,1.6,true);
      facing.scaleY=.97;
    }
    const channel=spanAt(style==="coven"?"canal-2":"canal-4",s*5.5,49,-.19,24,.81,true);
    channel.scaleY=.78;
  }
  // One ceremonial lintel above the sightline to the palace. It deliberately
  // frames the tall arch; the perspective from the street stays open.
  const lintel=flat?17.8:25.8;
  if(entrance.open){
    furnish(style,{high,spanAt,lintel,flat,groundY:(x,z)=>ground(map,x*span,z*depth)/vertical});
    return map;
  }
  deck(0,-29,lintel,32,4.7);
  for(const s of sides){
    pier(s*15.25,-29,lintel);
    const finial=high(district.pillar,s*15.25,-29,lintel,0,1);
    finial.scaleY=style==="fringe"?.45:.76;
    high(district.flag,s*10.8,-27.2,lintel,0,3).scaleY=1.35;
    for(const [i,x] of [11,8.5].entries()){
      const id=drops[i],cage=id.startsWith("cage");
      const scale=court?(i?.73:1.31):(i?3.5:6.4)/kits.get(id).height;
      const drop=high(id,s*x,-27.6,lintel-.08-(cage?kits.get(id).height*scale:0),0,1);
      drop.inverted=!cage;
      drop.scaleX=id.startsWith("growth")?.8:1.1;
      drop.scaleY=round(scale);
    }
  }
  if(!court)furnish(style,{high,spanAt,lintel,flat,groundY:(x,z)=>ground(map,x*span,z*depth)/vertical});
  return map;
}
