// Select mounted panels from real wall faces, including tapered and inclined
// ones. Work in the original architectural coordinates before GLB packing.

const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const middle=(a,b)=>mix(a,b,.5);

export function panelCandidate(mesh,points,n) {
  if(points.length!==4 || Math.abs(n[1])>.76) return;
  // Rotate each quad so that its tall edges run from the bottom to the top.
  let [a,b,c,d]=points;
  if(Math.abs(b[1]-a[1]) < Math.abs(d[1]-a[1])) [a,b,c,d]=[b,c,d,a];
  if(a[1]>b[1]) [a,b,c,d]=[c,d,a,b];
  const w=Math.min(length(a,d),length(b,c)),h=Math.min(b[1]-a[1],c[1]-d[1]);
  if(w<.18||h<.43||Math.abs(a[1]-d[1])>h*.25||Math.abs(b[1]-c[1])>h*.25)return;
  const mid=middle(middle(a,b),middle(c,d));
  const outward=n[0]*mid[0]+n[2]*mid[2];
  const normal=outward<0?n.map(x=>-x):n;
  const score=Math.sqrt(w*h)*(.54+Math.min(1,Math.abs(outward)*.31))*(mid[1]<-.1?.67:1);
  mesh.panels.push({a,b,c,d,w,h,mid,normal,score});
}

export function chiselling(mesh,palette){
  const {onyx,brass,gold,steel,mirror,marrow,bone,jade,wine,fire,lamp}=palette;
  const ranked=mesh.panels.sort((a,b)=>b.score-a.score);
  mesh.panels=null;
  const {name,lod}=mesh;
  const coven=/bone|anatomical|flesh|glass/.test(name);
  const dock=/port|hangar|pandaimon|old_city|carmine|river|promenade|sprawls/.test(name);
  const gate=/gate|chasm|rift/.test(name);
  const shrine=/arena|crucibael|coliseum|shrine/.test(name);
  const [trim,gilt,slip]=coven?[marrow,bone,jade]:gate?[steel,mirror,onyx]:
    dock?[onyx,brass,steel]:shrine?[wine,gold,brass]:[brass,gold,onyx];
  const used=[];
  const max=lod?6:14;
  for(const {a,b,c,d,w,h,mid,normal} of ranked){
    if(used.length>=max)break;
    if(used.some(v=>length(mid,v)<Math.min(.24,w*.62)))continue;
    used.push(mid);
    const depth=Math.min(.09,.17*w,.063*h);
    const p=(u,v,r=0)=>mix(mix(a,b,v),mix(d,c,v),u+.5).map((x,i)=>x+normal[i]*depth*r);
    const facet=(mat,...q)=>mesh.face(q.map(pt=>p(...pt)),mat);
    // Down-swept fins on the covens, capped diamond locks on gates,
    // a reinforced lintel in the port and lancet tracery in the high city.
    const tip=coven?.09:.93, foot=coven?.93:.07;
    const at=v=>foot+(tip-foot)*v;
    const blade=(sign,t,offset)=>[sign*t,at(offset),.42];
    const peak=dock?.85:gate?.55:shrine?.74:.67;
    const span=gate?.36:dock?.4:.29;
    for(const s of [-1,1]){
      const root=blade(s,span*.48,0), shoulder=blade(s,span,peak), crown=blade(s,.014,1);
      const rib=[s*span*.62,at(peak),1.08];
      facet(trim,root,shoulder,rib);
      facet(gilt,shoulder,crown,rib);
      if(lod)continue;
      facet(slip,root,rib,[0,at(.2),.14]);
      facet(trim,rib,crown,[0,at(.2),.14]);
      const rail=(t,u,r)=>[s*(span+u),at(t),r];
      facet(gilt,rail(.11,-.04,.36),rail(.18,.005,.39),rail(peak-.065,.005,.4),rail(peak-.035,-.024,.41));
      facet(slip,rail(.18,.005,.39),rail(.18,.055,.07),rail(peak,.055,.07),rail(peak-.065,.005,.4));
      facet(trim,rail(peak,.055,.07),rail(peak-.065,.005,.4),crown);
      facet(gilt,[0,at(.9),.77],[s*.085,at(.63),1.28],[0,at(.35),.97]);
      const clasp=[s*.047,at(.61),1.33];
      facet(used.length%4===0?fire:lamp,[0,at(.765),1.29],clasp,[0,at(.49),1.27]);
    }
    if(!lod)for(const y of [.045,.104]){
      facet(y<.08?trim:gilt,[-.463,y,.15],[.463,y,.15],[.374,y+.015,.32],[-.374,y+.015,.32]);
    }
  }
  if(!used.length)throw Error('Missing panels on '+name);
}
