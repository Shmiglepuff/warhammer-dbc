import { cityBounds } from "../diorama/commorragh-assets.mjs";
import { deckProfiles,clipRim,lowerLayer } from "./gravity.mjs";
import { skylinePlan,skylineTemplates } from "./skyline-plan.mjs";
import { freeBerths,populateBerths,quayside,hangGalleries,airLanes } from "./skyline-levels.mjs";
import { quarters,families,forecourts } from "./quarters.mjs";

const {atan2,cos,sin,hypot,PI,min,max}=Math;
const sides=[-1,1];
const round=x=>Math.round(x*1000)/1000;
const hulls=[...deckProfiles.keys()];
const locales=[
  ["Торги безмолвия","На рассвете сюда свозят трофеи. За закрытым прилавком меняют имена на право пройти через врата.","bazaar","stall","hoist"],
  ["Причал изгнанников","Здесь швартуются скифы без знамён. Последний рейс уходит, когда гаснут огни на краю настила.","dock","crane","skiff"],
  ["Стеклянный лазарет","Заказчика ждут в боковой галерее. Образцы уводят вниз по шахте между двумя резервуарами.","clinic","tank","growth"],
  ["Ложа последнего поединка","Победитель получает место на верхней галерее. Судьи наблюдают за боем с противоположного края.","wych-hall","tribune","cage"],
  ["Храм слепого солнца","Здесь принимают клятвы перед рейдом. У основания обелиска оставляют плату за нарушение обета.","shrine","obelisk","altar"],
  ["Мастерская гравитации","Внешний контур удерживает остров в воздухе. Самый старый из трёх двигателей работает с перебоями.","factory","engine","pump"],
  ["Убежище ловчих","С крыши караульни видны оба конца пролёта. В сторожевой башне хранят списки помеченных целей.","tenement","watch","rack"],
  ["Висячие сады","По краям сада растут цветы, привезённые из разных подцарств. Здесь назначают встречи без свидетелей.","pavilion","growth","fountain"]
];

function faceTowards(a,b){
  return atan2(a.x-b.x,a.z-b.z);
}
function openSide(site,sites,edges){
  const angles=edges.filter(edge=>edge.includes(site.i))
    .map(([i,j])=>faceTowards(site,sites[i===site.i?j:i])).sort((a,b)=>a-b);
  let largest=0,yaw=0;
  for(let i=0;i<angles.length;i++){
    const gap=(angles[i+1]??angles[0]+2*PI)-angles[i];
    if(gap>largest){largest=gap;yaw=angles[i]+gap/2;}
  }
  return yaw;
}
function abutment(a,dx,dz){
  const c=cos(a.yaw),s=sin(a.yaw);
  const localX=(c*dx-s*dz)/a.rx,localZ=(s*dx+c*dz)/a.rz;
  return clipRim(deckProfiles.get(a.hull),0,0,localX,localZ,0,Infinity).far;
}

function join(a,b,add,q,layer){
  const distance=hypot(b.x-a.x,b.z-a.z);
  const dx=(b.x-a.x)/distance,dz=(b.z-a.z)/distance;
  const start=abutment(a,dx,dz)-.95,end=distance-abutment(b,-dx,-dz)+.95;
  const dy=b.y-a.y,run=end-start,bank=atan2(dy,run),yaw=-atan2(dz,dx);
  // Keep the pivot below the walking surface along the banked local Y axis.
  // Short repeated spans preserve the density of rails and stone voussoirs.
  const length=hypot(run,dy),count=max(1,Math.round(length/13));
  for(let i=0;i<count;i++){
    const u=(i+.5)/count,dist=start+u*run+.895*sin(bank);
    const n=add(q.bridge,layer??0,a.x+dx*dist,a.y+u*dy-.895*cos(bank),a.z+dz*dist,yaw,1);
    n.tiltZ=bank*180/PI;
    n.scaleX=(length/count+.022)/12;
    n.scaleZ=layer?1:1.38;
    n.name="Переход · "+a.name+" — "+b.name;
  }
  if(layer==="sky-berths")return;
  for(let i=1;i<count;i+=2){
    const t=i/count,along=start+t*run;
    for(const s of sides){
      const side=(layer?1.84:2.56)*s;
      const lantern=add(q.lamp,layer??3,a.x+dx*along-dz*side,a.y+dy*t,a.z+dz*along+dx*side,yaw,.76);
      lantern.scaleY=1.26;
    }
  }
  if(layer)return;
  for(const [p,d,y] of [[a,start,a.y],[b,end,b.y]]){
    for(const s of sides){
      const offset=p===a?-1.35:1.35;
      const x=a.x+dx*(d+offset)-s*dz*3.12,z=a.z+dz*(d+offset)+s*dx*3.12;
      const lamp=add(q.lamp,3,x,y,z,yaw,1.08);
      lamp.tint="#fff0d6";
    }
  }
}

export function populateSkyline(map,type,seed,{piece,supports="auto"}) {
  const {sites,edges,crown,layout,choice,range,rand}=skylinePlan(type,map.style,seed);
  const k=map.width/320,q=quarters[map.style],variant=id=>choice(families.get(id)||[id]);
  const free=supports==="floating"||supports==="auto"&&["sky-chasm","sky-isles"].includes(layout);
  map.base="void";map.sky=q.sky;map.fog=.23;map.ambient=1.12;map.hasTraffic=true;
  map.layers[0].name="Платформы и мосты";
  map.layers[1].name="Застройка";
  map.layers.push({id:"sky-landing",name:"Площадь прибытия",visible:true,locked:false,gmOnly:false},
    {id:"sky-spires",name:"Шпили и опоры",visible:true,locked:false,gmOnly:false},
    {id:"sky-berths",name:"Террасы и причалы",visible:true,locked:false,gmOnly:false},
    {id:lowerLayer,name:"Подвесные галереи",visible:true,locked:false,gmOnly:false});
  const add=(id,layer,x,y,z,yaw=0,size=1)=>{
    const n=piece(id,typeof layer==="string"?layer:"layer"+layer,x*k,y*k,z*k,yaw,round(size*k));
    n.tint=q.tint;
    map.nodes.push(n);
    return n;
  };
  const landing=sites[0],district=sites[crown];
  const exits=edges.find(([i])=>i===0);
  const order=[...locales];
  for(let i=order.length-1;i>0;i--){
    const j=Math.floor(rand()*(i+1));
    [order[i],order[j]]=[order[j],order[i]];
  }
  const preferred={market:0,docks:1,coven:2,arena:3,temple:4,scar:5,fringe:6,palace:7}[map.style];
  if(preferred!=null)order.unshift(...order.splice(order.indexOf(locales[preferred]),1));
  // Even the shortest plans have room for these four distinct silhouettes.
  const landmarks=[0,1,2,5].map(i=>locales[i]);
  if(sites.length===9&&landmarks.includes(order.at(-1))){
    const i=order.findLastIndex(t=>!landmarks.includes(t));
    [order[i],order[7]]=[order[7],order[i]];
  }
  const context={q,k,add,join,style:map.style},occupied=[];
  let next=0;
  // The left flank identifies the district from afar. The other spires
  // come from the remaining variants without repeating its silhouette.
  const signature="sky-spire-"+({
    kabal:9,palace:7,coven:8,arena:7,fringe:6,docks:9,market:6,shadow:8,temple:7,scar:9
  }[map.style]??9);
  const choices=families.get("sky-spire").filter(id=>id!==signature);
  const spires=[...choices];
  const nextTower=()=>{
    if(!spires.length)spires.push(...choices);
    return spires.splice(Math.floor(rand()*spires.length),1)[0];
  };
  for(const p of sites){
    const first=p===landing,main=p===district;
    const plot=first||main?null:order[next++%order.length];
    p.crown=main;p.kind=plot?.[2];
    const r=p.r;
    p.name=first?q.avenue:main?"Верховный двор":plot[0]+(next>order.length?" · дальняя пристань":"");
    p.hull=first?hulls[0]:main?hulls[3]:choice(hulls);
    p.yaw=first?faceTowards(p,sites[exits[1]]):openSide(p,sites,edges);
    p.rx=r*(first||main?1:p.hull===hulls[2]?.73:range(.84,1));
    p.rz=r;
    // Keep the collision surface at the nominal height after serialization.
    const scale=round(k*r/16),sy=range(.72,1.15);
    p.thickness=12*scale*sy/k;
    const deck=add(p.hull,first?"sky-landing":0,p.x,p.y-12*scale*sy/k,p.z,p.yaw,r/16);
    deck.scaleX=p.rx/r;deck.scaleY=sy;
    deck.name=p.name;deck.subtitle=first?"Площадь прибытия":main?q.name:"Гравитационная платформа";
    deck.lore=plot?.[1]||"Отсюда видны переходы между ярусами района.";
    const local=(id,x,z,size=1,angle=0,layer=1,dy=0)=>{
      const c=cos(p.yaw),s=sin(p.yaw);
      return add(id,layer,p.x+c*x+s*z,p.y+dy,p.z+c*z-s*x,p.yaw+angle,size);
    };
    const f=r/20;
    p.root=variant("sky-spire");p.drop=range(1.05,1.67);
    p.arms=freeBerths(p,sites,edges,occupied,abutment);
    if(first){
      local("blade-arch",0,.43*r,r/21.5,0,"sky-landing");
      const gate=local(q.gate,0,-r*.68,1.15*f,0,"sky-landing");
      gate.name="Врата прибытия";
      for(const s of sides){
        local(forecourts[map.style][0][s<0?0:1],s*.48*r,-.42*r,1.15*f,-s*.32);
        local(q.hall,s*.66*r,.08*r,.67*f,-s*1.35);
        local(q.flag,s*.28*r,-.58*r,1.28*f,0,3);
        local(q.lamp,s*.22*r,.15*r,1.07*f,0,3);
      }
    }else if(main){
      local("glb-black_heart_citadel",0,-r*.28,r/7.8,0,1,.1);
      for(const s of sides){
        const flank=local(s===-1?signature:nextTower(),s*r*.65,-.26*r,1.04*f,-s*.4,"sky-spires");
        flank.scaleY=range(1.1,1.55);
        local(q.pillar,s*r*.48,.44*r,1.38*f,0,2);
        local(q.flag,s*r*.39,.51*r,1.2*f,0,3);
      }
    }else if(p.arms.length){
      const building=quayside(p,sites,edges,context,variant,abutment)??deck;
      building.name=p.name;building.lore=plot[1];building.showLabel=next<=3;
    }else{
      // The largest empty arc faces away from the roads. Preserve the centre
      // lane between every pair of bridge mouths, including three-way forks.
      const building=local(variant(plot[2]),0,-r*.412,1.08*f);
      building.scaleY=1.38;building.showLabel=next<=3;
      building.name=p.name;building.lore=plot[1];
      for(const s of sides){
        const flank=local(variant(s===1?plot[3]:plot[4]),s*.45*p.rx,-r*.26,.91*f,-s*.78,2);
        if(flank.kitId.startsWith("skiff"))flank.y+=k*1.4;
        local(q.flag,s*.26*p.rx,-r*.24,.83*f,0,3);
      }
      // Fill the free arcs between bridge mouths, with the longer façades
      // facing inward. Reserve a 6 m corridor around each crossing.
      const outward=edges.filter(edge=>edge.includes(p.i)).map(([a,b])=>{
        const angle=faceTowards(p,sites[p.i===a?b:a])-p.yaw;
        return [sin(angle),cos(angle)];
      });
      const used=[];
      for(const t of [1.32,-1.32,2.1,-2.1,2.85,-2.85]){
        const x=sin(t)*p.rx*.71,z=-cos(t)*r*.71;
        if(outward.some(([sx,sz])=>sx*x+sz*z<0&&Math.abs(sz*x-sx*z)<3+3.75*f))continue;
        if(used.some(([u,v])=>hypot(u-x,v-z)<6.8*f))continue;
        used.push([x,z]);
        const kit=used.length===1?q.tower:used.length===2?plot[3]:choice(q.edge);
        const bay=local(variant(kit),x,z,.78*f,-t);
        bay.scaleY=range(1.05,1.8);
        for(const s of sides){
          const dx=cos(t)*s*f*2.7,dz=sin(t)*s*f*2.7;
          local(variant(q.wares[s===1?1:0]),x*.72+dx,z*.72+dz,.66*f,-t,2);
        }
        if(used.length===3)break;
      }
      if(p.r>=16){
        for(const s of sides){
          const vane=local(q.pillar,s*.36*p.rx,-.64*r,1.04*f,-s*.28,"sky-spires");
          vane.scaleY=range(1.38,2.35);vane.tiltZ=-s*7;
        }
      }
      if(p.i%2||rand()>.58){
        const tower=local(nextTower(),0,-r*.78,.89*f,range(-.65,.65),"sky-spires");
        tower.scaleY=range(1.21,2.38);tower.scaleZ=.71;
        tower.tiltZ=range(-7,7);
      }else{
        local(variant(q.edge[0]),-.38*p.rx,-.57*r,.68*f,.24);
      }
      for(const s of sides){
        local(q.lamp,s*.34*p.rx,-r*.11,.92*f,0,3);
      }
    }
  }
  for(const [a,b] of edges)join(sites[a],sites[b],add,q);
  for(const p of sites)populateBerths(p,p.arms,context);
  hangGalleries(sites,context);
  for(const p of sites){
    const special=p.crown?"citadel-ribs":p.kind==="clinic"?"suspension-vault":p.kind==="factory"?"grav-halo":"";
    if(special){
      const r=p.crown?p.r/17:p.kind==="clinic"?p.rx/13:p.r/16;
      const base=add(special,"sky-berths",p.x,p.y-11.6*p.thickness/12,p.z,p.yaw,r);
      base.inverted=true;
    }
    // At suspension sites the keel belongs below the last inhabited floor.
    // Extending it from the top would swallow the entire gallery.
    if(!free&&(supports==="roots"||p.crown||p.i%3===1)){
      const d=p.below||p;
      const root=add(p.root,p.below?lowerLayer:"sky-spires",d.x,d.y-5*d.thickness/12,d.z,d.yaw+PI,d.r/(special||p.below?10:6.1));
      root.inverted=true;root.scaleY=p.drop;root.tint="#879db0";
    }
  }
  const title=skylineTemplates.find(([id])=>id===layout)[1];
  map.description=title+" · "+q.name+". Верхний ярус — "+sites.length+" площадок, "+edges.length+" переходов. Под настилом — три галереи. Вход — "+landing.name+".";
  const point=({x,y,z})=>({x:round(x*k),y:round(y*k),z:round(z*k)});
  map.zones=[{id:"gust",kind:"void",name:"Ветер над провалом",layerId:"layer3",...point(landing),radius:32*k,strength:.71},
    {id:"core",kind:"turbine",name:"Гул стабилизаторов",layerId:"layer3",...point(district),radius:40*k,strength:.65}];
  map.routes=airLanes(map.style,point,range(0,2*PI));
}

// Fit the perspective frustum to the inhabited decks and the actual
// landmark. Long supports can disappear into the abyss below the frame.
// Projecting both sides independently compensates for perspective: the
// arrival platform at the near edge needs more screen area than the crown.
export function skylineView(map,aspect=1.36) {
  const yaw=.15,pitch=.63,c=cos(yaw),s=sin(yaw),u=cos(pitch),v=sin(pitch);
  const height=Math.tan(23*PI/180)*.914,width=height*aspect;
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
  function fit(x,y,z){
    const lateral=c*x-s*z,depth=s*x+c*z,up=u*y-v*depth,front=u*depth+v*y;
    left=min(left,lateral-front*width);right=max(right,lateral+front*width);
    bottom=min(bottom,up-front*height);top=max(top,up+front*height);
  }
  for(const n of map.nodes){
    const rim=deckProfiles.get(n.kitId);
    if(rim){
      for(const [x,z] of rim.rim){
        const a=x*16*n.scale*n.scaleX,b=z*16*n.scale*n.scaleZ;
        const px=n.x+a*cos(n.rotationY)+b*sin(n.rotationY),pz=n.z-a*sin(n.rotationY)+b*cos(n.rotationY);
        fit(px,n.y+12*n.scale*n.scaleY,pz);
        fit(px,n.y+6*n.scale*n.scaleY,pz);
      }
    }else if(!n.kitId){
      const shape=cityBounds(n);
      if(shape)fit(n.x,n.y+(shape.top-n.y)*n.scaleY,n.z);
    }else if((n.kitId.startsWith("sky-spire")||n.kitId==="blade-arch")&&!n.inverted){
      fit(n.x,n.y+n.scale*n.scaleY*34,n.z);
    }else if(n.layerId==="layer1"||n.layerId==="sky-landing"){
      fit(n.x,n.y+14*n.scale,n.z);
    }
  }
  const x=(left+right)*.5,y=(top+bottom)*.5;
  return {tx:x*c-y*v*s,ty:y*u,tz:-x*s-y*v*c,yaw,pitch,dist:max((right-left)/width,(top-bottom)/height)*.5};
}
