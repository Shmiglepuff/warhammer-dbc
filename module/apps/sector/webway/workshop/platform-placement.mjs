import { deckProfiles, platformSize } from "./gravity.mjs";
import { tiltedDeckY, tiltedMatrix } from "./tilt.mjs";
import { layerActive } from "./district-data.mjs";

function* platforms(w){
  if(!w.grounded||deckProfiles.has(w.asset))return;
  for(const n of w.map.nodes||[]){
    if(n.inverted||!deckProfiles.has(n.kitId))continue;
    const layer=w.map.layers.find(l=>l.id===n.layerId);
    if(layer&&layerActive(layer,w.livePhase||w.map.phase))yield n;
  }
}

// The preview and final placement share the same top surface. New rafts
// themselves use the editor's working plane and never stack by accident.
export function platformHeight(w,x,z){
  let y=null;
  for(const n of platforms(w)){
    const h=tiltedDeckY(n,platformSize,x,z);
    if(h!=null&&(y==null||h>y))y=h;
  }
  return y;
}

export function hitPlatform(w,cam,sx,sy){
  if(cam.plan||!cam.rayDir||!cam.eye)return null;
  let hit=null,best=Infinity;
  const [dx,dy,dz]=cam.rayDir(sx,sy),[ox,oy,oz]=cam.eye;
  for(const n of platforms(w)){
    const m=tiltedMatrix(n,new Float64Array(16));
    const [a,b,c]=m.subarray(4,7),dot=a*dx+b*dy+c*dz;
    if(b<1e-6||dot>=-1e-7)continue;
    const size=platformSize;
    const t=(a*(n.x-ox)+b*(n.y+w.plane-oy)+c*(n.z-oz)+size.height*(a*a+b*b+c*c))/dot;
    if(t<=0||t>=best)continue;
    const x=ox+t*dx,z=oz+t*dz;
    if(tiltedDeckY(n,size,x,z)==null)continue;
    best=t;hit={x,z};
  }
  return hit;
}
