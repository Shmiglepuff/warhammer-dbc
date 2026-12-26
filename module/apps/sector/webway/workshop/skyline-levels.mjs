import { lowerLayer as lower } from "./gravity.mjs";
import { balconies } from "./skyline-balcony.mjs";

// Coordinates in the same 320 m drawing space as skylinePlan. The side
// terraces and the service deck never change the placement of the main roads.
const {abs,cos,sin,hypot,min,max,PI,atan2}=Math;
const layer="sky-berths";
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z);
function toSegment(p,a,b){
  const dx=b.x-a.x,dz=b.z-a.z;
  const t=min(1,max(0,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));
  return hypot(p.x-a.x-dx*t,p.z-a.z-dz*t);
}
function offset(p,yaw,d){
  return {x:p.x-d*sin(yaw),z:p.z-d*cos(yaw)};
}

// Find an outward fan with room for a docked skiff or an entire stall deck.
// Check the full extension, including any road from a non-adjacent island.
export function freeBerths(p,sites,edges,used,abutment) {
  const market=p.kind==="bazaar";
  if(!market&&p.kind!=="dock")return [];
  const result=[];
  const clearance=market?7.2:6.3;
  const candidates=[];
  for(let i=0;i<36;i++){
    const yaw=p.yaw+PI*i/18;
    const start=abutment(p,-sin(yaw),-cos(yaw));
    const limit=market?20:28;
    let length=0;
    for(let d=0;d<=limit;d+=2){
      const tip=offset(p,yaw,start+d);
      if(max(abs(tip.x),abs(tip.z))+clearance>155 ||
        hypot(max(0,abs(tip.x)-132),max(0,abs(tip.z)-132))+clearance>23 ||
        sites.some(s=>s!==p&&distance(s,tip)<s.r+clearance+1) ||
        edges.some(([a,b])=>toSegment(tip,sites[a],sites[b])<clearance+3.1) ||
        used.some(t=>toSegment(tip,t.base,t)<clearance+t.r+.6))break;
      length=d;
    }
    if(length<(market?12:10))continue;
    // Keep silhouettes on the outer edge of the skyline wherever possible.
    const outward=-(p.x*sin(yaw)+p.z*cos(yaw))/max(1,hypot(p.x,p.z));
    candidates.push({yaw,start,length,score:length+2*cos(yaw-p.yaw)+12*outward});
  }
  // Keep the side piers shorter than the main stem, leaving light between
  // consecutive tips even when the owner is a very narrow platform.
  for(const candidate of candidates.sort((a,b)=>b.score-a.score)){
    const {yaw,start,length}=candidate;
    const reach=start+min(length,(market?19:27)-(result.length===1?6:result.length===2?3:0));
    const base=offset(p,yaw,start),tip=offset(p,yaw,reach);
    if(result.some(t=>distance(t,tip)<clearance*2+1.4 ||
        distance(t.base,base)<6 || toSegment(tip,t.base,t)<clearance*1.9 ||
        toSegment(t,base,tip)<clearance*1.9))continue;
    const arm={...tip,yaw,base,r:clearance,start,reach};
    used.push(arm); result.push(arm);
    if(result.length===3)break;
  }
  return result;
}

export function populateBerths(p,arms,{add,q,k,join}){
  for(const [j,t] of arms.entries()){
    const {yaw,start,reach}=t;
    if(p.kind==="bazaar"){
      const r=6.9,dip=min(2.2+j*1.95,(reach-start-r)*.44);
      const island={...t,r,rx:5.7,rz:r,hull:"plaza-grav-3",y:p.y-dip,name:"Торговый ярус "+(j+1)};
      const size=Math.round(k*r/16*1000)/1000;
      const deck=add(island.hull,layer,t.x,island.y-12*size/k,t.z,yaw,r/16);
      deck.scaleX=island.rx/r;deck.name=island.name;
      const stall=offset(island,yaw,2.1);
      add(["stall-5","stall-3","stall"][j],layer,stall.x,island.y,stall.z,yaw,1.42);
      const marker=offset(island,yaw,5.3);
      add(q.flag,layer,marker.x,island.y,marker.z,yaw,1.22);
      join(p,island,add,q,layer);
    }else{
      const length=reach-start+1;
      const mid=offset(p,yaw,reach-length*.5);
      const deck=add(q.bridge,layer,mid.x,p.y-.895,mid.z,yaw+PI*.5);
      deck.scaleX=length/12;deck.scaleZ=1.28;deck.name="Швартовочный пирс "+(j+1);
      const mooring=offset(p,yaw,reach-1.6);
      add(q.lamp,layer,mooring.x,p.y,mooring.z,yaw,1.2);
      const berth=offset(p,yaw,reach-5);
      const ship=add(["skiff-3","skiff-2","skiff"][j],layer,berth.x-4.9*cos(yaw),p.y+.8,berth.z+4.9*sin(yaw),yaw,1.25);
      ship.scaleZ=min(length/9,1.46);
    }
  }
}

// Unlike the normal plots, landing fans also have exits on the outer side.
// Place the warehouses in the pockets between all exits. A smaller building
// is preferable to a first-floor wall spanning a pier.
export function quayside(p,sites,edges,{add,q},variant,abutment){
  const exits=edges.filter(pair=>pair.includes(p.i)).map(([i,j])=>sites[i===p.i?j:i]).concat(p.arms);
  const plots=Array.from({length:36},(_,i)=>{
    const yaw=p.yaw+PI*i/18;
    const radius=abutment(p,-sin(yaw),-cos(yaw));
    const spot=offset(p,yaw,radius*.665);
    const space=min(radius*.32,...exits.map(e=>toSegment(spot,p,e)-2.15));
    return {...spot,yaw,space};
  });
  const dock=p.kind==="dock";
  const plan=[[variant(p.kind),dock?7.2:5,1.08],[variant(dock?"crane":"hoist"),3.6,1.17],
    [variant(dock?"mast":"stall"),2,1.24],[q.flag,1,1.34],[q.lamp,.7,1.2],[q.lamp,.7,1.2]];
  let landmark;
  for(const [id,radius,base] of plan){
    const place=plots.reduce((a,b)=>a.space>=b.space?a:b);
    const size=min(place.space/radius,base*p.r/20);
    if(size<.32)continue;
    const building=add(id,landmark?2:1,place.x,p.y,place.z,place.yaw,size);
    building.scaleY=landmark?1.32:1.55;
    landmark??=building;
    for(const plot of plots)plot.space=min(plot.space,distance(place,plot)-size*radius-.22);
  }
  return landmark;
}

// Pick three distinct suspension points. Avoid both the palace keel and
// the capsules beneath the clinic, and keep both spans clear of other roots.
function suspensionPlan(sites){
  const eligible=sites.filter(p=>!p.crown&&p.i!==0&&p.kind!=="clinic"&&p.kind!=="factory");
  let best=-Infinity,plan;
  for(const center of eligible){
    const neighbours=eligible.filter(p=>p!==center).map(p=>({
      p,d:distance(p,center),
      clear:sites.every(s=>s===p||s===center||toSegment(s,p,center)>s.r+4)
    }));
    for(const a of neighbours)for(const b of neighbours){
      if(b.p.i<=a.p.i)continue;
      const dot=((a.p.x-center.x)*(b.p.x-center.x)+(a.p.z-center.z)*(b.p.z-center.z))/(a.d*b.d);
      const score=(a.clear&&b.clear?1000:0)+min(a.d,b.d)*.2-max(a.d,b.d)*.67-
        abs(dot+.24)*28+(center.kind==="pavilion"?16:0)+(dot>.55?-150:0);
      if(score>best){best=score;plan=[a.p,center,b.p];}
    }
  }
  return plan;
}

export function hangGalleries(sites,{add,q,k,join,style}){
  const anchors=suspensionPlan(sites);
  const floor=min(...sites.map(p=>p.y))-38;
  const decks=anchors.map((p,j)=>{
    const r=j===1?13.4:10.1;
    const other=anchors[j===1?0:1];
    const yaw=atan2(other.x-p.x,other.z-p.z);
    const y=floor+(j===1?0:min(j===0?5:9,(distance(p,other)-24)*.3));
    const size=Math.round(r/16*k*1000)/1000;
    const hull=j===1?"plaza-grav-2":"plaza-grav";
    const n=add(hull,lower,p.x,y-12*size/k,p.z,yaw,r/16);
    n.name=["Подвесной спуск","Нижняя галерея","Грузовая клеть"][j];
    n.subtitle="Под площадкой «"+p.name+"»";
    const d={x:p.x,z:p.z,y,yaw,r,rx:r,rz:r,hull,name:n.name,thickness:12*size/k};
    const sling=add("sky-sling",lower,p.x,y-.1,p.z,yaw+PI/6);
    sling.scaleX=sling.scaleZ=min(r*.74,p.rx*.51)/6;
    sling.scaleY=(p.y-p.thickness*.42-y+.1)/24;
    const centerpiece={
      coven:"suspension-vault",market:"suspension-vault",fringe:"suspension-vault",
      arena:"grav-halo",docks:"grav-halo",scar:"grav-halo"
    }[style]??"citadel-ribs";
    const fixture=["citadel-ribs",centerpiece,"suspension-vault"][j];
    const width={"citadel-ribs":22,"suspension-vault":15,"grav-halo":16}[fixture];
    const pendant=add(fixture,lower,p.x,y-11.6*size/k,p.z,yaw,r/width);
    pendant.inverted=true;
    p.below=d;
    return d;
  });
  balconies(decks,sites,{add,q});
  for(const [j,d] of decks.entries()){
    const others=j===1?[decks[0],decks[2]]:[decks[1],d.balcony];
    const stop=style==="docks"?"crane":style==="market"?"stall":style==="coven"?"tank":"hoist";
    const pieces=j===1?[q.gate,stop,q.flag]:[stop,q.lamp,q.lamp];
    for(const t of [0,1.36,-1.36,2.5,-2.5,PI]){
      if(!pieces.length)break;
      const b=offset(d,d.yaw+t,d.r*.72);
      if(others.some(other=>toSegment(b,d,other)<(pieces.length===3?6:4.2)))continue;
      const id=pieces.shift();
      add(id,lower,b.x,d.y,b.z,d.yaw+t,id===q.gate?1.07:.86);
    }
    if(j)join(decks[j-1],d,add,q,lower);
  }
}

export function airLanes(style,point,offset){
  const port=style==="docks";
  const lane=(id,name,ship,speed,count,size,height,direction)=>{
    // Spend half of the 48 path points on rounded corners. A circular orbit
    // would cut through the outlying towers on the fork and chasm plans.
    const points=[],radius=direction>0?27:27.5;
    for(let i=0;i<4;i++)for(let j=0;j<12;j++){
      const t=i*PI/2,a=(j-3)*PI/12;
      const u=j<3?j*44:j>9?132+radius:132+radius*sin(a);
      const v=j<3?132+radius:j>9?(12-j)*44:132+radius*cos(a);
      const x=(u*cos(t)+v*sin(t))*direction,z=v*cos(t)-u*sin(t);
      const b=atan2(x,z)+offset;
      points.push(point({x,z,y:height+8*sin(b*2)+5*cos(b*3+offset)}));
    }
    return {id,name,layerId:"layer3",ship,speed,count,size,loop:true,points};
  };
  return [lane("patrol","Дозор по внешней кромке",port?4:2,14,port?3:2,1.4,42,1),
    lane("couriers","Нижний воздушный коридор",port?7:3,18,2,1.04,-31,-1)];
}
