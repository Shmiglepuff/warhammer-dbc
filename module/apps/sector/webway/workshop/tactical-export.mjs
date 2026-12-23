import { CATALOG } from "./catalog.mjs";
import { lightAnchor, tiltedBounds } from "./tilt.mjs";
import { sceneSpace, marked, battleLevels, nearestLevel, altitude, neat, hazardData, clipWall } from "./tactical-space.mjs";

const kits=new Map(CATALOG.map(p=>[p.id,p]));
const shells=new Set(["kabal-tower","archon-palace","coven-spire","watch","clinic","tenement","shack","factory","wych-hall","shrine","cathedral","pillar","obelisk"]);
const lightLimit=96;

function lighting(space,n,level,anchor){
  const flame=n.kitId.startsWith("brazier"),cold=n.kitId==="brazier-4"||n.kitId==="lamp-7";
  const {x,y}=anchor,size=Math.min(3,Math.max(.5,n.scale));
  return {
    name:flame?"Жаровня":"Светильник",x:Math.round(x),y:Math.round(y),levels:[level._id],
    elevation:neat(Math.min(level.elevation.top-.01,Math.max(level.elevation.bottom,anchor.elevation))),
    config:{bright:neat((flame?2:3)*size),dim:neat((flame?7:9)*size),alpha:flame?.42:.31,
      color:cold?"#7ed9cb":flame?"#ff8b48":"#f8c075",
      ...(flame?{animation:{type:"torch",speed:2,intensity:2}}:{})},
    flags:marked({kind:flame?"fire":"lamp",pieceId:n.id})
  };
}

/** Operates exclusively on the public allowlist. No source names, hidden
 * links, asset paths or map notes are copied into embedded scene documents. */
export function battleEnvironment(map,layout,{walls=true,multiple=true}={}){
  const levels=battleLevels(map,multiple),space=sceneSpace(map,layout);
  const straight=[],structures=[],lights=[],regions=[];
  const seen=new Set();
  for(const n of map.nodes){
    const kit=kits.get(n.kitId);
    if(!kit)continue;
    const type=n.kitId.replace(/-\d+$/,"");
    if(type==="lamp"||type==="brazier"){
      const [x,y,z]=lightAnchor(n,type==="brazier"?1.18:2.17);
      const p=space.pixel({x,y,z});
      if(space.inside(p.x,p.y))lights.push(lighting(space,n,nearestLevel(levels,n.y),p));
      continue;
    }
    if(n.inverted)continue;
    const width=kit.width*n.scale*n.scaleX,depth=kit.depth*n.scale*n.scaleZ,height=kit.height*n.scale*n.scaleY;
    const c=Math.cos(n.rotationY),s=Math.sin(n.rotationY);
    const tilted=n.tiltX||n.tiltZ?tiltedBounds(n,kit):null;
    const axis=(i,u,v)=>tilted.mid[i]+tilted.axes[0][i]*u*width+tilted.axes[2][i]*v*depth;
    const point=(u,v=0)=>space.pixel(tilted?{x:axis(0,u,v),z:axis(2,u,v),y:axis(1,u,v)}:
      {x:n.x+u*c*width+v*s*depth,z:n.z-u*s*width+v*c*depth,y:n.y});
    const p=point(0),inside=space.inside(p.x,p.y);
    const l=nearestLevel(levels,tilted?.low??n.y);
    if(inside&&(type==="pit"||type==="canal"||n.rift)){
      const name=n.rift?"Разлом Паутины":type==="pit"?"Провал":"Стоки";
      regions.push(hazardData(space,p,Math.min(width,depth)*.45,l._id,{name}));
    }
    if(inside&&(type==="stairs"||type==="hoist")&&levels.length>1){
      const high=nearestLevel(levels,tilted?.top??n.y+height);
      if(high!==l){
        const points=[[-.43,-.25],[.43,-.25],[.43,.25],[-.43,.25]].flatMap(([u,v])=>{
          const {x,y}=point(u,v);return [x,y];
        });
        regions.push({
          name:type==="stairs"?"Лестница":"Подъёмник",levels:[l._id,high._id],
          color:"#b39156",flags:marked({kind:"stairs"}),
          shapes:[{type:"polygon",points}],
          behaviors:[{type:"changeLevel",name:"Сменить ярус",system:{movementActions:[]}}]
        });
      }
    }
    if(!walls||n.kitId==="wall-7"||n.damage>=65&&["wall","gate","barricade","fence"].includes(type))continue;
    const cover=type==="barricade"||type==="fence"&&n.kitId!=="fence-6"||n.kitId==="wall-4";
    const bottom=neat(tilted?.low??n.y),top=neat(tilted?.top??n.y+height);
    const ids=levels.filter(f=>f===l||altitude(f)>bottom&&altitude(f)<top-.25).map(f=>f._id);
    function line(collection,p,q,kind,options={}){
      const coords=clipWall(p,q,layout);
      if(!coords)return;
      const key=coords.join(",")+"|"+ids.join(",");
      if(seen.has(key))return;
      seen.add(key);
      collection.push({c:coords,levels:ids,...(cover?{sight:0,light:0,sound:0}:{}),
        flags:marked({kind,bottom,top,cover,...(kind==="shell"||kind==="pillar"?{}:{pieceId:n.id})}),...options});
    }
    if(["wall","fence","barricade"].includes(type)){
      line(straight,point(-.5),point(.5),type);
    }else if(type==="gate"){
      line(structures,point(-.5),point(-.27),"pillar");
      line(structures,point(.27),point(.5),"pillar");
      const state=["alarm","assault"].includes(map.phase)?2:n.kitId==="gate-3"?1:0;
      line(structures,point(-.27),point(.27),"gate",{door:1,ds:state});
    }else if(shells.has(type)){
      const corners=[[-.38,-.38],[.38,-.38],[.38,.38],[-.38,.38]].map(pair=>point(...pair));
      for(let j=0;j<4;j++)line(structures,corners[j],corners[(j+1)%4],"shell");
    }
  }
  for(const z of map.zones||[]){
    if(!["storm","gravity","dark","reverse"].includes(z.kind))continue;
    const p=space.pixel(z);
    if(!space.inside(p.x,p.y))continue;
    const name={storm:"Шторм Паутины",gravity:"Слабая гравитация",dark:"Абсолютная тьма",reverse:"Обратная гравитация"}[z.kind];
    regions.push(hazardData(space,p,z.radius,nearestLevel(levels,z.y)._id,{name}));
  }
  // Sample the whole district evenly if there are hundreds of fixtures.
  const lightSet=lights.length<=lightLimit?lights:Array.from({length:lightLimit},(_,i)=>lights[Math.floor(i*lights.length/lightLimit)]);
  for(const light of lightSet){
    if(map.phase==="breach")light.config.color="#b595ff";
    if(map.phase==="alarm"||map.phase==="assault")light.config.color="#ff6245";
  }
  return {levels,walls:straight,structures,lights:lightSet,regions};
}
