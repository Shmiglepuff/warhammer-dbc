import { arrivalDeck } from "./gravity.mjs";
import { MAP_LIMITS, validateMap } from "./data.mjs";
import { PHASES } from "./district-data.mjs";
import { assets, piece, round, clamp } from "./model.mjs";
import { ground } from "./terrain.mjs";
import { quarters } from "./quarters.mjs";
import { deckY } from "./walking.mjs";

const sides=[-1,1];
const phases=PHASES.filter(([id])=>id!=="normal");
const layerId=id=>"district-stage-"+id;
const {abs,min,max,hypot,sin,cos,PI}=Math;

// For generated districts use the open square at the foot of the stairs.
// For hand-built maps work on the nearest public, permanent plaza instead.
// Never infer a public landmark or a gate from a hidden GM object.
function locate(map){
  const ids=new Set(map.layers.filter(l=>l.visible!==false&&!l.gmOnly&&(!l.when||l.when==="always")).map(l=>l.id));
  const live=map.nodes.filter(n=>ids.has(n.layerId)&&!n.gmOnly&&!n.inverted);
  const px=map.width/320,pz=map.depth/320;
  const arrival=arrivalDeck(live);
  const central=!arrival&&map.districtEntry&&live.some(n=>n.kitId.startsWith("plaza")&&abs(n.x)<.01&&abs(n.z-30*pz)<.01);
  const nearest=ns=>ns.sort((a,b)=>hypot(a.x,a.z)-hypot(b.x,b.z))[0];
  const plaza=arrival||nearest(live.filter(n=>/^(plaza|crossing)(-|$)/.test(n.kitId)));
  const angle=central?0:plaza?.rotationY||0,c=cos(angle),s=sin(angle);
  const ox=central?0:plaza?.x||0,oz=central?30*pz:plaza?.z||0;
  const span=arrival?min(1,arrival.scale*min(arrival.scaleX,arrival.scaleZ)*.88):central?min(1,px,pz):clamp(min(map.width/2-abs(ox),map.depth/2-abs(oz))/22,.15,1);
  const transform=(x,z)=>central?{x:x*px,z:z*pz}:{x:ox+span*(c*x+s*(z-30)),z:oz+span*(c*(z-30)-s*x)};
  const foot=(x,z)=>{
    const land=ground(map,x,z),ref=central?land:plaza?deckY(plaza,ox,oz):land;
    let y=land;
    for(const n of live){
      const top=deckY(n,x,z);
      if(top!=null&&abs(top-ref)<1.2&&(abs(y-ref)>1.2||top>y))y=top;
    }
    return y;
  };
  const gates=live.filter(n=>/^(gate|portal)(-|$)/.test(n.kitId));
  const gate=arrival?gates.find(n=>n.layerId===arrival.layerId):central?gates.find(n=>abs(n.x)<.01&&abs(n.z+31*pz)<.01):nearest(gates);
  return {span,angle,transform,foot,gate,central};
}

/**
 * Add independent event layers to a new district or an existing GM draft.
 * The existing map is not modified until the whole batch has passed validation.
 * Stable layer IDs preserve hand edits, deletions and locked event layers.
 */
export function scenesForDistrict(map){
  const pending=phases.filter(([id])=>!map.layers.some(l=>l.id===layerId(id)));
  if(!pending.length)return map;
  if(map.layers.length+pending.length>MAP_LIMITS.layers)
    throw Error("Для событий нужно ещё слоёв: "+pending.length+". Освободите место в списке слоёв.");
  const q=quarters[map.style]||quarters.kabal;
  const {span,angle,transform,foot,gate,central}=locate(map);
  const layers=[],nodes=[];
  for(const [when,title] of pending){
    const id=layerId(when);
    layers.push({id,when,name:title,visible:true,locked:false,gmOnly:false});
    const add=(code,x,z,yaw=0,size=1,lift=0,tint=q.tint)=>{
      const p=transform(x,z);
      if(abs(p.x)>map.width/2||abs(p.z)>map.depth/2)return;
      const n=piece(code,id,p.x,foot(p.x,p.z)+lift*span,p.z,angle+yaw,round(size*span));
      n.tint=tint;
      nodes.push(n);
      return n;
    };
    const seal=broken=>{
      if(!gate)return;
      const width=assets.get(gate.kitId)?.width||8;
      const n=piece(broken?"wall-7":"wall-5",id,gate.x,gate.y,gate.z,gate.rotationY,gate.scale);
      n.name=broken?"Пролом в створке":"Запертая створка";
      n.scaleX=round(clamp(width*gate.scaleX*.081,.1,12));
      n.scaleY=round(clamp(gate.scaleY*1.45,.1,12));
      n.tint=broken?"#857565":"#cc7973";
      nodes.push(n);
    };
    if(when==="reception"){
      // Keep the processional axis and the cross-street free.
      for(const s of sides){
        for(const z of [21.4,36.4,43.6]){
          const pole=add(q.flag,s*4.52,z,-s*PI/2,1.22,0,"#ffdfae");
          if(pole)pole.scaleY=1.28;
        }
        add("lamp-6",s*3.94,24.5,-s*.2,1.16,0,"#ffe1a3");
        add(map.style==="coven"?"tank-3":"altar-5",s*3.66,18,-s*.2,.78,0,"#ffe7be");
        if(central)add("brazier-2",s*3.77,-24,0,.92,0,"#ffc58c");
      }
    }else if(when==="alarm"){
      seal(false);
      for(const s of sides){
        add("barricade-3",s*3.22,22.72,s*.17,1.05,0,"#ce9387");
        add("lamp-4",s*4.28,24.1,0,1.26);
        add("barricade",s*3.86,40.5,-s*.45,.8);
        add("crate-2",s*3.9,42,.16*s,.96);
        if(central)add("lamp-4",s*3.75,-19,0,1.2);
      }
    }else if(when==="assault"){
      seal(true);
      // Two staggered positions with an open dogleg, not a solid plug.
      for(const s of sides){
        const z=s<0?22.5:36.4;
        add("barricade-2",s*2.7,z,-s*.26,1.22);
        add("barricade-4",s*5.96,z-.42,s*.43,.71);
        add("crate-2",s*4.18,z+1.55,-s*.27,.92);
        add("brazier-5",s*5.1,z-1.6,s*.1,.85,0,"#ff9b69");
        add("rubble-2",s*2.38,z+1.7,-s*.58,.73);
        add("rubble",s*3.92,z+3.46,s*.75,.59);
      }
      add("rubble-4",1.3,25.9,-.85,.94);
      add("barrel-4",-4.1,36.2,.72,1.12);
      add("brazier",2.3,17.1,0,.76,0,"#ff8551");
    }else if(when==="ruins"){
      seal(true);
      const wreck=add("skiff-4",-2.32,26.8,-.81,1.23,-.27,"#967d68");
      if(wreck)wreck.tiltZ=-23;
      add("wall-7",2.86,36.7,.34,.86,0,"#9f9183");
      add("pillar-6",4.5,23.1,.38,.76,0,"#9e8d81");
      for(let i=0;i<15;i++){
        const a=i*2.39996,r=1.8+(i%5)*.775;
        add("rubble"+(i%5?"-"+(i%5+1):""),sin(a)*r,29+cos(a)*(5+i%9),a,.44+(i%4)*.17,0,"#a6998a");
      }
    }else if(when==="breach"){
      const z=central?-5:25;
      add("portal-2",0,z,0,1.16,0,"#c49dff");
      for(const s of sides){
        const spike=add("obelisk-5",s*4.45,z+.3,0,.8,9.3,"#a19acb");
        if(spike)spike.inverted=true;
      }
      for(let i=0;i<11;i++){
        const a=i*2.38,r=2.1+.225*i;
        const shard=add(i%3?"rubble-2":"rubble-4",sin(a)*r,22+cos(a)*r,a,.32+.12*(i%3),.82+i*.96,"#b495df");
        if(shard)Object.assign(shard,{inverted:!!(i%2),tiltX:i*13,tiltZ:83-i*15});
      }
    }
  }
  if(nodes.length+map.nodes.length>MAP_LIMITS.nodes)
    throw Error("Для событий нужно ещё объектов: "+nodes.length+". Уберите часть застройки или выберите другую карту.");
  const result={...map,layers:map.layers.concat(layers),nodes:map.nodes.concat(nodes)};
  validateMap(result);
  Object.assign(map,{layers:result.layers,nodes:result.nodes});
  return map;
}
