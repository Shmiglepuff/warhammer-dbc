// Motion is confined to live render nodes. A paused or reduced-motion view
// keeps its original poses and does not invalidate instance buffers every frame.
const speedCap={low:8,medium:15,high:24};
const fleetCap={low:5,medium:14,high:32};
const loops=new WeakMap();
function flight(route) {
  let track=loops.get(route);
  if(track)return track;
  const path=route.points,points=route.loop?[...path,path[0]]:[...path,...path.slice(0,-1).reverse()];
  let length=0;
  const parts=[];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],len=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
    if(len<.01)continue;
    parts.push({a,b,len,start:length});length+=len;
  }
  track={parts,length};loops.set(route,track);
  return track;
}
export function sampleFlight(route,t,offset=0){
  const {parts,length}=flight(route);
  if(!length)return {...route.points[0],rotationY:0};
  const d=((offset*length+t*route.speed)%length+length)%length;
  const {a,b,len,start}=parts.find(p=>p.start+p.len>d)||parts.at(-1);
  const u=(d-start)/len;
  return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u+Math.sin(d*.12)*.17,z:a.z+(b.z-a.z)*u,
    rotationY:Math.atan2(b.x-a.x,b.z-a.z)};
}
export function fleet(map) {
  if(!map.hasTraffic)return [];
  const nodes=[];
  for(const [i,route] of (map.routes||[]).entries()){
    for(let j=0;j<route.count;j++){
      if(nodes.length>=(fleetCap[map.quality]||32))return nodes;
      const offset=(.17+i*.21+j/route.count)%1;
      nodes.push({id:"@flight-"+i+"-"+j,scenery:true,flight:i,offset,
        kitId:route.ship===1?"skiff":"skiff-"+route.ship,scale:route.size,scaleX:1,scaleY:1,scaleZ:1,
        tint:map.phase==="alarm"?"#e89b85":"#e6e1d7",...sampleFlight(route,0,offset)});
    }
  }
  return nodes;
}
const clocks=new WeakMap();
export function animateDistrict(r,data,cam,timeSec) {
  const m=data?.workshopMap;
  if(!m||cam.plan||m.frozen||!r._kitBatch)return false;
  let clock=clocks.get(data);
  if(!clock){
    const moving=[];
    for(const n of data.nodes) {
      const ship=n.flight!=null;
      if(ship||(!n.scenery&&m.quality!=="low"&&/^(banner|engine|cage-5|crane)(-|$)/.test(n.kitId)))
        moving.push({n,ship,y:n.y,a:n.rotationY||0,seed:n.x*4.32+n.z*.61});
    }
    clock={frame:-1,moving};clocks.set(data,clock);
  }
  const frame=Math.floor(timeSec*(speedCap[m.quality]||24));
  if(frame===clock.frame)return false;
  clock.frame=frame;
  let dirty=false;
  for(const {n,ship,y,a,seed} of clock.moving){
    if(ship){
      Object.assign(n,sampleFlight(m.routes[n.flight],timeSec,n.offset));
    }else{
      if(Math.hypot(n.x-cam.eye[0],n.z-cam.eye[2])>72)continue;
      if(n.kitId==="cage-5")n.y=y+.072*Math.sin(timeSec*1.6+seed);
      else if(n.kitId.startsWith("engine"))n.rotationY=a+.036*Math.sin(timeSec*1.8+seed);
      else if(n.kitId.startsWith("crane"))n.rotationY=a+.14*Math.sin(timeSec*.32+seed);
      else n.rotationY=a+.09*Math.sin(timeSec*1.9+seed)+.035*Math.sin(timeSec*4.3+seed);
    }
    r.syncNodeTransform(n.id);dirty=true;
  }
  return dirty;
}
