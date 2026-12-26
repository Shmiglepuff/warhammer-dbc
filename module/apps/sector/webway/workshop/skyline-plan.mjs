// Geometry in metres at 320 m. Neighbours are explicit so a road never
// silently connects the two sides of an abyss or adjacent turns of a helix.
export const skylineTemplates=[
  ["sky-auto","Шпили · по характеру района"],
  ["sky-crescent","Полумесяц"],
  ["sky-helix","Спираль восхождения"],
  ["sky-fork","Три клинка"],
  ["sky-chasm","Края Прорвы"],
  ["sky-isles","Вольные причалы"]
];
export const floatingPlan=type=>skylineTemplates.some(([id])=>id===type);
const {PI,sin,cos,min,max,hypot}=Math;

function choosePlan(style,rand) {
  const favoured={
    kabal:"fork",palace:"crescent",coven:"helix",arena:"crescent",fringe:"isles",
    docks:"isles",market:"fork",shadow:"chasm",temple:"helix",scar:"chasm"
  };
  return rand()<.49&&favoured[style]?"sky-"+favoured[style]:skylineTemplates[1+Math.floor(rand()*5)][0];
}

export function skylinePlan(type,style,seed) {
  let key=1779033703;
  for(const c of style+"/"+String(seed))key=Math.imul(key^c.codePointAt(0),16777619);
  const rand=()=>((key=Math.imul(key,1664525)+1013904223>>>0)/4294967296);
  const range=(a,b)=>a+(b-a)*rand();
  const choice=a=>a[Math.floor(rand()*a.length)];
  const layout=type==="sky-auto"?choosePlan(style,rand):type;
  const sites=[],edges=[];
  const mirror=choice([-1,1]),spin=range(-.17,.17);
  const add=(x,z,y,from,r=range(16,23))=>{
    const i=sites.length;
    x=mirror*(x+range(-3,3));z+=range(-3,3);
    sites.push({x:x*cos(spin)+z*sin(spin),z:z*cos(spin)-x*sin(spin),y:y+range(-1.25,1.25),r,i});
    if(from!=null)edges.push([from,i]);
    return i;
  };
  let crown;
  if(layout==="sky-crescent"){
    const span=range(4.5,5.25),n=choice([8,9,10]);
    for(let i=0;i<n;i++){
      const a=span*(i/(n-1)-.5),r=range(103,112);
      add(sin(a)*r,-cos(a)*r,11+14*cos(a),i?i-1:null,i?range(18,24):23);
    }
    const mid=Math.floor(n/2);
    crown=add(0,-29,36,mid,29);
    edges.push([mid-1,crown]);
  }else if(layout==="sky-helix"){
    const n=choice([10,11]);
    let angle=range(-.29,.29);
    for(let i=0;i<n;i++){
      const r=121-i*7;
      if(i)angle+=60/(r+3);
      add(sin(angle)*r,cos(angle)*r,-9+i*5.2,i?i-1:null,i?range(15,21):23);
    }
    crown=add(0,0,49,n-1,21);
  }else if(layout==="sky-fork"){
    add(0,114,0,null,24);
    add(0,57,6,0,19);
    add(0,0,14,1,25);
    add(0,-59,22,2,20);
    crown=add(0,-117,30,3,28);
    for(const s of [-1,1]){
      const elbow=add(s*58,range(1,28),12+s*5,1);
      const blade=add(s*range(83,100),-41,18+s*6,elbow);
      add(s*range(105,119),-104,24+s*7,blade);
      edges.push([2,elbow]);
      if(s===mirror)edges.push([3,blade]);
    }
  }else if(layout==="sky-chasm"){
    const n=choice([4,5]);
    const l=[],r=[];
    for(let i=0;i<n;i++){
      const z=110-220*i/(n-1),bend=sin(i*1.63)*22;
      l.push(add(bend-range(44,63),z,3+6*i,l.at(-1),i?range(19,25):24));
      r.push(add(bend+range(41,63),z-14,6*i-13,r.at(-1),range(18,24)));
    }
    edges.push([0,1],[l.at(-1),r.at(-1)]);
    const cross=add(4,5,8,l[2],16);
    edges.push([cross,r[1]]);
    crown=l.at(-1);
  }else{
    // Best-candidate sampling, then a short spanning tree with a second
    // route home. The bounded sampler has no retries on pathological seeds.
    add(0,104,0,null,24);
    const count=choice([9,10,11]);
    while(sites.length<count){
      let best=-1,bx,bz;
      for(let j=0;j<110;j++){
        const a=rand()*2*PI,r=Math.sqrt(rand())*121;
        const x=sin(a)*r,z=cos(a)*r;
        const d=min(...sites.map(s=>hypot(s.x-x,s.z-z)));
        if(d>best){best=d;bx=x;bz=z;}
      }
      const i=add(0,0,range(-10,16)-bz*.08,null);
      Object.assign(sites[i],{x:bx,z:bz});
    }
    const distance=(i,j)=>hypot(sites[i].x-sites[j].x,sites[i].z-sites[j].z);
    const visited=new Set([0]);
    while(visited.size<count){
      let best=Infinity,edge;
      for(const i of visited)for(const {i:j} of sites)if(!visited.has(j)&&distance(i,j)<best){
        best=distance(i,j);edge=[i,j];
      }
      edges.push(edge);visited.add(edge[1]);
    }
    const other=sites.slice(1).filter(s=>!edges.some(([i,j])=>i===0&&j===s.i))
      .sort((a,b)=>distance(0,a.i)-distance(0,b.i))[0];
    if(other&&distance(0,other.i)<100)edges.push([0,other.i]);
    crown=sites.reduce((a,b)=>a.z<b.z?a:b).i;
  }
  // Leave enough span for inclined bridges, even at the tightest turn.
  for(const a of sites){
    for(const b of sites)if(a!==b){
      const d=hypot(b.x-a.x,b.z-a.z);
      a.r=min(a.r,(d-10)*.47);
    }
    a.r=min(a.r,155-max(Math.abs(a.x),Math.abs(a.z)));
  }
  // Bound the grade using the actual gap between rims, including loop edges.
  for(let pass=0;pass<sites.length;pass++)for(const [i,j] of edges){
    const a=sites[i],b=sites[j],step=.46*(hypot(b.x-a.x,b.z-a.z)-a.r-b.r);
    b.y=min(b.y,a.y+step);a.y=min(a.y,b.y+step);
  }
  return {sites,edges,crown,layout,rand,range,choice};
}
