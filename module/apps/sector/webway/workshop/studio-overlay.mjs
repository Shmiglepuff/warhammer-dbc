import { portalWindow } from "./window.mjs";
import { fieldAt } from "./walking.mjs";
import { RIFTS } from "./district-data.mjs";
const faults=new Map(RIFTS);

function trace(ctx,cam,ps,fill=false){
  if(!ps.length)return;
  ctx.beginPath();
  let pen=false,all=true;
  for(const p of ps){
    const q=cam.projectWorld(p.x,p.y,p.z);
    if(!(q.depth>.025)){pen=false;all=false;continue;}
    if(pen)ctx.lineTo(q.x,q.y);
    else ctx.moveTo(q.x,q.y);
    pen=true;
  }
  if(all&&fill){ctx.closePath();ctx.fill();}
  ctx.stroke();
}
function circle(ctx,cam,p,r){
  const ring=[];
  for(let i=0;i<=40;i++)ring.push({x:p.x+r*Math.cos(i*.15707963),y:p.y,z:p.z+r*Math.sin(i*.15707963)});
  trace(ctx,cam,ring,true);
}
function marker(ctx,cam,p,label){
  const a=cam.projectWorld(p.x,p.y,p.z);
  if(!a.visible)return;
  ctx.beginPath();ctx.arc(a.x,a.y,4,0,Math.PI*2);ctx.stroke();
  ctx.strokeText(label,a.x+9,a.y-7);
  ctx.fillText(label,a.x+9,a.y-7);
}
export function districtOverlay(ctx,cam,data,state,width,height){
  const w=state.workshop,m=data.workshopMap;
  if(!w||!m||w.exporting)return;
  portalWindow(ctx,cam,data,state);
  ctx.save();
  ctx.lineWidth=1.5;ctx.textAlign="left";ctx.font='600 12px "WH PT Sans Narrow",sans-serif';
  ctx.shadowColor="#040608";ctx.shadowBlur=4;
  if(w.edit&&w.tool==="draft"){
    const v=w.plot,ps=w.points||[],cur=w.cursor;
    ctx.strokeStyle="#bf965caa";ctx.fillStyle="#ce9d5419";
    if(v.kind==="routes")for(const r of m.routes)trace(ctx,cam,r.loop?[...r.points,r.points[0]]:r.points);
    if(v.kind==="sound"||v.kind==="rift")for(const z of m.zones)circle(ctx,cam,z,z.radius);
    ctx.strokeStyle="#91dbce";ctx.fillStyle="#68c7be1a";
    const path=ps.slice();
    if(cur)path.push(cur);
    if(v.kind==="marks"||v.kind==="sound"||v.kind==="rift"||v.kind==="build"&&!["street","building","utility"].includes(v.mode)){
      for(const p of path)circle(ctx,cam,p,v.kind==="build"?v.width*.5:v.radius);
    }
    if(v.kind!=="marks")trace(ctx,cam,path,v.mode==="building");
    ctx.strokeStyle="#07181f";ctx.fillStyle="#f6dbab";
    ps.forEach((p,i)=>marker(ctx,cam,p,String(i+1)));
    if(cur)marker(ctx,cam,cur,"Y "+cur.y);
  }
  if(!w.edit&&m.zones?.length){
    const {active,power}=fieldAt(m,cam.eye);
    if(active&&!cam.plan&&cam.dist<=4.2){
      if(active.kind==="dark"||active.kind==="storm"){
        const glow=ctx.createRadialGradient(width*.5,height*.5,0,width*.5,height*.5,width*.58);
        glow.addColorStop(0,active.kind==="dark"?"#010205ac":"#25145303");
        glow.addColorStop(1,active.kind==="dark"?"#020109fd":"#6636abad");
        ctx.globalAlpha=power;ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);ctx.globalAlpha=1;
      }
      ctx.fillStyle="#f6d5aa";ctx.textAlign="center";ctx.fillText(active.name||faults.get(active.kind),width/2,height-51);
    }
    if(cam.plan||m.quality==="low"){
      ctx.fillStyle="#865bcc29";ctx.strokeStyle="#c099edb0";
      for(const z of m.zones)if(faults.has(z.kind))circle(ctx,cam,z,z.radius);
    }
  }
  if(w.stats&&w.cost){
    const {drawn,buffer,fps}=w.cost;
    const value=(m.frozen?"Статика":fps+" кадр/с")+" · В поле зрения "+drawn+" · Детали "+buffer+" МиБ";
    ctx.fillStyle="#0a0d11da";ctx.fillRect(12,66,ctx.measureText(value).width+18,24);
    ctx.textAlign="left";ctx.fillStyle="#f1dbb2";ctx.fillText(value,21,82);
  }
  ctx.restore();
}
