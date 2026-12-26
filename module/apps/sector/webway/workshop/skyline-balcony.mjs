import { lowerLayer } from "./gravity.mjs";

const {abs,cos,sin,PI,hypot,min,max,tan}=Math;
const point=(p,a,r)=>({x:p.x-r*sin(a),z:p.z-r*cos(a)});
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z);

// The end decks have one arrival each. Find the side facing open air by
// testing the whole curve against the map, the other keel shafts and the
// previous balcony. The turn is quantized so mirrored seeds are repeatable.
function arcFacing(deck,sites,previous,ring){
  let best,score=-Infinity;
  // The widest crescent spans 180°. Limiting its yaw to ±60° leaves
  // at least 30° between either horn and the incoming walk.
  for(let turn=-6;turn<=6;turn++){
    const yaw=deck.yaw+turn*PI/18;
    const center=ring?point(deck,yaw,27):deck;
    const radius=ring?10.4:19;
    const count=ring?16:11;
    const arc=Array.from({length:count},(_,i)=>{
      const step=ring?PI/8:PI/10;
      const angle=yaw+(ring?PI+i*step:(i-5)*step);
      return {...point(center,angle,radius),angle,step};
    });
    let room=Infinity;
    for(const p of arc){
      room=min(room,155-max(abs(p.x),abs(p.z)));
      for(const s of sites){
        if(s.x===deck.x&&s.z===deck.z)continue;
        room=min(room,distance(s,p)-(s.below?s.below.r:s.r)-5);
      }
      for(const other of previous)room=min(room,distance(p,other)-6);
    }
    const value=min(room,8)-abs(turn)*.52;
    if(value>score){best={yaw,radius,arc};score=value;}
  }
  return best;
}

// A radial walk meets a short, unrailed junction at the inner edge. The
// remainder follows tangent chords with a mitre allowance at the outside
// corner. Alternate the slab height by 2 cm to prevent coplanar shimmer.
export function balconies(decks,sites,{q,add}){
  const previous=[];
  for(const [j,ring] of [[0,true],[2,false]]){
    const d=decks[j],name=ring?"Кольцевая галерея":"Серповидный балкон";
    const {yaw,radius,arc}=arcFacing(d,sites,previous,ring);
    previous.push(...arc);
    const connector=ring?0:5;
    const start=d.r-.82,end=distance(d,arc[connector])-1.54;
    const mid=point(d,yaw,(start+end)*.5);
    const bridge=add(q.bridge,lowerLayer,mid.x,d.y-.895,mid.z,yaw+PI/2);
    bridge.scaleX=(end-start)/12;
    bridge.name="Выход · "+name;
    d.balcony=arc[connector];
    for(const [i,p] of arc.entries()){
      const opening=i===connector;
      const width=ring?4.25:5.7-abs(i-5)*.62;
      const length=2*(radius+width*.5)*tan(p.step*.5)+.07;
      const y=d.y+(i%2?.02:0);
      const n=add(opening?q.road:q.bridge,lowerLayer,p.x,y-(opening?.18:.895),p.z,p.angle);
      n.scaleX=length/(opening?8:12);n.scaleZ=width/4;
      n.name=name+" · "+(i+1);
      if(ring?i%4===0:i%5===0){
        const rim=point(p,p.angle,width*(opening&&ring?-.4:.4));
        const fin=add(ring?"obelisk-5":"pillar-4",lowerLayer,rim.x,d.y-.24,rim.z,p.angle,.86);
        fin.inverted=true;fin.scaleY=1.5;
        add(q.lamp,lowerLayer,rim.x,y,rim.z,p.angle,ring?.9:1.13);
      }
    }
  }
}
