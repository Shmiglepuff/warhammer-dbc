import { deckProfiles, clipRim } from "./gravity.mjs";
import { ground as terrainY,placeY } from "./terrain.mjs";
import { CATALOG, kitMesh } from "./catalog.mjs";
import { DIORAMA_VERT_STRIDE as stride } from "../webway-diorama-meshes.mjs";
import { MAP_LIMITS } from "./data.mjs";
import { COMMORRAGH_ASSETS } from "../diorama/commorragh-assets.mjs";
import { cityBounds } from "../diorama/commorragh-assets.mjs";
import { COMMORRAGH_ARCHETYPE_META } from "../webway-diorama-data.mjs";
import { tiltedBounds, tiltedMatrix } from "./tilt.mjs";
import { composeNodeMat4 } from "../diorama/diorama-camera.mjs";
import { districtOverlay } from "./studio-overlay.mjs";
import { tacticalOverlay } from "./tactical-overlay.mjs";

const byId=new Map(CATALOG.map(item=>[item.id,item]));
export function workshopGhosts(w) {
  const n=w.edit&&w.ghost;
  if(!n) return [];
  const start=n.lineStart;
  if(!start) return [n];
  const dx=n.x-start.x,dz=n.z-start.z,len=Math.hypot(dx,dz);
  if(len<=.15) return [n];
  const width=byId.get(n.kitId)?.width??COMMORRAGH_ASSETS[n.modelVariant||n.archetype]?.scale??1;
  const spacing=w.spacing||width*(n.scale||1);
  const count=Math.max(1,Math.round(len/spacing));
  if(count+(w.map?.nodes.length||0)>MAP_LIMITS.nodes) return [];
  const scaleX=w.spacing?1:Math.max(.1,Math.min(12,len/(count*spacing)));
  return Array.from({length:count},(_,i)=>{
    const t=(i+.5)/count;
    const x=start.x+dx*t,z=start.z+dz*t;
    return {...n,x,z,y:w.grounded?placeY(w,x,z):n.y,scaleX};
  });
}
export function workshopPoint(cam,sx,sy,y=0) {
  if(![sx,sy,y].every(Number.isFinite)) return null;
  if(cam.plan) {
    const [x,,z]=cam.intersectCameraPlane(sx,sy,0,y,0);
    return {x,z};
  }
  const [dx,dy,dz]=cam.rayDir(sx,sy);
  if(Math.abs(dy)<1e-6) return null;
  const t=(y-cam.eye[1])/dy;
  if(t<=0) return null;
  return {x:cam.eye[0]+dx*t,z:cam.eye[2]+dz*t};
}

export function workshopMatrix(n,out,spec=null) {
  if(n.kitId&&(n.tiltX||n.tiltZ))return tiltedMatrix(n,out);
  const scale=n.scale||1;
  const y=n.y+(spec?.yOff||0)*scale*(n.scaleY||1)*(n.inverted?-1:1);
  composeNodeMat4(n.x,y,n.z,n.rotationY||0,scale*(spec?.scale||1),!!n.inverted,out);
  for(let i=0;i<3;i++) {
    out[i]*=n.scaleX||1;
    out[i+4]*=n.scaleY||1;
    out[i+8]*=n.scaleZ||1;
  }
  return out;
}

export function workshopBounds(n) {
  const kit=byId.get(n.kitId);
  if(kit&&(n.tiltX||n.tiltZ))return tiltedBounds(n,kit);
  const city=kit?null:cityBounds(n);
  const meta=COMMORRAGH_ARCHETYPE_META[n.archetype];
  const s=n.scale||1,sy=n.scaleY||1;
  const radius=city?.radius??(meta?.footprint||4)*s;
  const height=(kit?.height??meta?.height??8)*s*(n.inverted?-1:1);
  const low=n.y+(city?city.low-n.y:Math.min(height,0))*sy;
  const top=n.y+(city?city.top-n.y:Math.max(height,0))*sy;
  const w=(kit?kit.width*s:radius*2)*(n.scaleX||1);
  const d=(kit?kit.depth*s:radius*2)*(n.scaleZ||1);
  return {w,d,top,low,center:(top+low)*.5,radius:Math.hypot(w,d)*.5,kit};
}

// Open frames cover whole streets in projection. Only after a box hit,
// intersect their shared base mesh so the space inside still admits picks.
const openFrames=new Set(["blade-arch","sky-sling","grav-halo","suspension-vault","citadel-ribs"]);
function frameHit(n,box,origin,dir,near,far){
  const {vertices:v,indices}=kitMesh(n.kitId);
  // The tilted box basis already includes inversion. Keep the ray's
  // world-distance parameter unchanged even for nonuniformly scaled kits.
  const sign=!box.axes&&n.inverted?-1:1,s=n.scale||1;
  const sx=s*(n.scaleX||1),sy=sign*s*(n.scaleY||1),sz=sign*s*(n.scaleZ||1);
  const x=origin[0]/sx,y=origin[1]/sy+box.kit.height*.5,z=origin[2]/sz;
  const dx=dir[0]/sx,dy=dir[1]/sy,dz=dir[2]/sz;
  let closest=null;
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*stride,b=indices[i+1]*stride,c=indices[i+2]*stride;
    const ux=v[b]-v[a],uy=v[b+1]-v[a+1],uz=v[b+2]-v[a+2];
    const vx=v[c]-v[a],vy=v[c+1]-v[a+1],vz=v[c+2]-v[a+2];
    const px=dy*vz-dz*vy,py=dz*vx-dx*vz,pz=dx*vy-dy*vx;
    const det=ux*px+uy*py+uz*pz;
    if(Math.abs(det)<1e-12)continue;
    const tx=x-v[a],ty=y-v[a+1],tz=z-v[a+2];
    const r=(tx*px+ty*py+tz*pz)/det;
    if(r<0||r>1)continue;
    const qx=ty*uz-tz*uy,qy=tz*ux-tx*uz,qz=tx*uy-ty*ux;
    const t=(dx*qx+dy*qy+dz*qz)/det;
    if(t<0||r+t>1)continue;
    const distance=(vx*qx+vy*qy+vz*qz)/det;
    if(distance>=near-1e-7&&distance<=far+1e-7)closest=far=Math.max(near,distance);
  }
  return closest;
}

// Луч в системе координат повёрнутого габарита. При совпадении выбираем
// ближайшую грань, затем верхний предмет из списка отрисовки.
export function pickWorkshop(cam,data,sx,sy) {
  if(!Number.isFinite(sx)||!Number.isFinite(sy)) return "";
  const [dx,dy,dz]=cam.rayDir(sx,sy);
  const [x,y,z]=cam.plan?cam.intersectCameraPlane(sx,sy,0,1e5,0):cam.eye;
  let best=Infinity,found="";
  for(const n of data.nodes||[]) {
    if(n.scenery)continue;
    const box=workshopBounds(n);
    let origin,dir,half;
    if(box.axes) {
      const [cx,cy,cz]=box.mid;
      origin=box.axes.map(a=>a[0]*(x-cx)+a[1]*(y-cy)+a[2]*(z-cz));
      dir=box.axes.map(a=>a[0]*dx+a[1]*dy+a[2]*dz);
      half=box.half;
    }else{
      const c=Math.cos(n.rotationY||0),s=Math.sin(n.rotationY||0);
      const ox=x-n.x,oz=z-n.z;
      origin=[ox*c-oz*s,y-box.center,ox*s+oz*c];
      dir=[dx*c-dz*s,dy,dx*s+dz*c];
      half=[box.w*.5,Math.max(.025,(box.top-box.low)*.5),box.d*.5];
    }
    let near=0,far=best;
    const cut=data.workshopMap?.cut;
    if(cut){
      const o=cut.side*((cut.axis==="x"?x:cut.axis==="z"?z:y)-cut.level);
      const t=cut.side*(cut.axis==="x"?dx:cut.axis==="z"?dz:dy);
      if(Math.abs(t)<1e-8){if(o>0)continue;}
      else if(t>0)far=Math.min(far,-o/t);
      else near=Math.max(near,-o/t);
    }
    for(let i=0;i<3;i++) {
      if(Math.abs(dir[i])<1e-7) {
        if(Math.abs(origin[i])>half[i]) {far=-1;break;}
      } else {
        const a=(-half[i]-origin[i])/dir[i],b=(half[i]-origin[i])/dir[i];
        near=Math.max(near,Math.min(a,b));
        far=Math.min(far,Math.max(a,b));
        if(near>far) break;
      }
    }
    const rim=deckProfiles.get(n.kitId);
    if(rim&&near<=far){
      const hit=clipRim(rim,origin[0]/half[0],origin[2]/half[2],dir[0]/half[0],dir[2]/half[2],near,far);
      if(!hit)continue;
      near=hit.near;
    }
    if(near<=far&&openFrames.has(n.kitId)){
      near=frameHit(n,box,origin,dir,near,far);
      if(near===null)continue;
    }
    if(near<=far) {best=near;found=n.id;}
  }
  return found;
}

// Чертёжные обозначения поверх настоящего вида сверху. Геометрия остаётся
// в WebGL, где учитываются высота, окклюзия, вырезы арок и форма лестниц.
function corners(cam,n,b,y) {
  const rim=deckProfiles.get(n.kitId)?.rim;
  if(rim&&b.axes){
    const sign=(y===b.top?1:-1)*(b.axes[1][1]<0?-1:1);
    return rim.map(([x,z])=>cam.projectWorld(...b.mid.map((p,j)=>
      p+x*b.half[0]*b.axes[0][j]+sign*b.half[1]*b.axes[1][j]+z*b.half[2]*b.axes[2][j])));
  }
  if(b.axes){
    // Use the most horizontal face in plan view. A vertical street's
    // original underside otherwise collapses to a line in the overlay.
    const axis=cam.plan?b.axes.reduce((a,v,i)=>Math.abs(v[1])>Math.abs(b.axes[a][1])?i:a,1):1;
    const face=(y===b.top?1:-1)*(b.axes[axis][1]<0?-1:1);
    return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{
      const signs=[u,v];
      signs.splice(axis,0,face);
      const xyz=b.mid.map((p,j)=>b.axes.reduce((r,a,i)=>r+signs[i]*b.half[i]*a[j],p));
      return cam.projectWorld(...xyz);
    });
  }
  const c=Math.cos(n.rotationY||0),s=Math.sin(n.rotationY||0);
  return (rim||[[-1,-1],[1,-1],[1,1],[-1,1]]).map(([u,v])=>{
    const x=u*b.w*.5,z=v*b.d*.5;
    return cam.projectWorld(n.x+c*x+s*z,y,n.z-s*x+c*z);
  });
}

function path(ctx,pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x,pts[0].y);
  for(let i=1;i<pts.length;i++) ctx.lineTo(pts[i].x,pts[i].y);
  ctx.closePath();
}

function outline(ctx,cam,n,box,color,active,ghost=false) {
  const pts=corners(cam,n,box,box.low);
  if(pts.some(p=>!(p.depth>.1))) return;
  ctx.save();
  path(ctx,pts);
  ctx.fillStyle=color;
  ctx.globalAlpha=ghost?.15:active?.078:.028;
  ctx.fill();
  ctx.strokeStyle=color;
  ctx.globalAlpha=active?.94:.32;
  ctx.lineWidth=active?1.32:.8;
  if(ghost) ctx.setLineDash([6,3]);
  ctx.stroke();
  if(active&&!cam.plan) {
    const top=corners(cam,n,box,box.top);
    if(top.every(p=>p.depth>.1)){
      ctx.globalAlpha=ghost?.83:.55;
      ctx.lineWidth=.9;
      ctx.setLineDash([3,5]);
      path(ctx,top);
      for(let j=0;j<pts.length;j++) {
        ctx.moveTo(pts[j].x,pts[j].y);
        ctx.lineTo(top[j].x,top[j].y);
      }
      ctx.stroke();
    }
  }
  if(active) {
    ctx.globalAlpha=1;
    ctx.fillStyle=color;
    for(const p of pts) ctx.fillRect(Math.round(p.x)-2,Math.round(p.y)-2,4,4);
  }
  ctx.restore();
}

function gizmo(ctx,cam,n,box,tool) {
  const center=cam.projectWorld(box.cx??n.x,box.center,box.cz??n.z);
  if(!center.visible || n.locked) return;
  ctx.save();
  const axes=[["X",cam.right[0],-cam.up[0],"#f79068"],["Z",cam.right[2],-cam.up[2],"#79c8f2"]];
  if(!cam.plan) axes.push(["Y",cam.right[1],-cam.up[1],"#98d4a9"]);
  ctx.lineJoin="round";
  ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.font='700 10px "Segoe UI",sans-serif';
  ctx.shadowColor="#04060a";ctx.shadowBlur=3;
  const {x,y}=center;
  if(tool==="rotate") {
    ctx.strokeStyle="#f1ca8a";ctx.lineWidth=1.6;
    ctx.beginPath();ctx.ellipse(x,y,38,38*Math.max(.28,cam.plan?1:Math.abs(cam.forward[1])),0,.13,5.91);ctx.stroke();
    const a=-(n.rotationY||0);
    ctx.fillStyle="#ffd897";
    ctx.beginPath();ctx.arc(x+38*Math.cos(a),y+38*Math.sin(a)*Math.max(.28,cam.plan?1:Math.abs(cam.forward[1])),3,0,Math.PI*2);ctx.fill();
  } else {
    for(const [key,dx,dy,color] of axes){
      const len=Math.hypot(dx,dy);
      if(len<.2) continue;
      const ux=dx/len,uy=dy/len;
      const ex=x+ux*34,ey=y+uy*34;
      ctx.strokeStyle=color;
      ctx.fillStyle=color;
      ctx.lineWidth=1.8;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(ex,ey);ctx.stroke();
      if(tool==="scale") ctx.fillRect(ex-3,ey-3,6,6);
      else {
        const tip={x:ex+ux*3,y:ey+uy*3};
        path(ctx,[tip,{x:ex-4*ux-3*uy,y:ey-4*uy+3*ux},{x:ex-4*ux+3*uy,y:ey-4*uy-3*ux}]);
        ctx.fill();
      }
      ctx.fillText(key,ex+ux*13,ey+uy*13);
    }
  }
  ctx.fillStyle="#1c1c1c";ctx.strokeStyle="#ffe1a0";ctx.lineWidth=1.5;
  ctx.beginPath();ctx.arc(x,y,3.8,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.restore();
}

const fmt=v=>String(Number((v||0).toFixed(2))).replace(".",",");

export function workshopOverlay(ctx,cam,data,state,width,height) {
  const w=state.workshop||{};
  const selected=new Set(w.selected||[]);
  const hot=w.hovered||state.hoveredId;
  const lead=w.selected?.at(-1);
  const hits=[],labels=[];
  ctx.save();
  ctx.font='600 12px "WH Philosopher","Segoe UI",sans-serif';
  ctx.textAlign="center";ctx.textBaseline="middle";
  for(const n of data.nodes) {
    if(n.scenery||w.tactics)continue;
    const active=selected.has(n.id),over=n.id===hot;
    const label=active||over||(n.showLabel&&state.showLabels!==false);
    if(!label && !(cam.plan&&w.edit)) continue;
    const box=workshopBounds(n);
    const center=cam.projectWorld(box.cx??n.x,box.center,box.cz??n.z);
    const top=cam.projectWorld(box.cx??n.x,box.top,box.cz??n.z);
    if(!(center.depth>0)||(!top.visible&&!center.visible)) continue;
    const color=over&&w.tool==="erase"?"#f07a58":n.locked?"#8e9ba8":active?"#eac48b":over?"#9fd5d7":"#a6987a";
    if(active||over||cam.plan&&w.edit&&center.scale*Math.max(box.w,box.d)>17)
      outline(ctx,cam,n,box,color,active||over);
    if(lead===n.id && w.edit) gizmo(ctx,cam,n,box,w.tool);
    if(n.id===w.from&&Number.isFinite(state.cursorSx)&&Number.isFinite(state.cursorSy)) {
      ctx.save();
      ctx.strokeStyle="#e1ae6d";ctx.lineWidth=1.5;ctx.setLineDash([7,4]);
      ctx.beginPath();ctx.moveTo(center.x,center.y);ctx.lineTo(state.cursorSx,state.cursorSy);ctx.stroke();
      ctx.restore();
    }
    if(!label) continue;
    if(!active&&!over&&data.workshopMap?.expansive&&!cam.plan&&
       (top.depth<=0||top.y<31||top.y>height||top.x<0||top.x>width||cam.dist<7))continue;
    const text=(n.locked&&w.edit?"▣  ":"")+(n.name||box.kit?.name||n.id);
    const pad=cam.plan?Math.max(14,.46*center.scale*box.d):7;
    labels.push({id:n.id,text,x:top.x,y:top.y-pad,centerY:center.y,score:lead===n.id?4:over?3:active?2:1,color});
  }
  if(w.edit&&w.ghost){
    const row=workshopGhosts(w);
    const g=w.ghost,box=workshopBounds(g);
    for (const n of row) outline(ctx,cam,n,workshopBounds(n),"#89ddc8",true,true);
    const p=cam.projectWorld(g.x,box.low,g.z);
    if(p.visible){
      const ground=cam.projectWorld(g.x,terrainY(w.map,g.x,g.z),g.z);
      if(!cam.plan && ground.visible && Math.abs(ground.y-p.y)>7){
        ctx.save();ctx.strokeStyle="#88d8c6";ctx.setLineDash([3,4]);
        ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(ground.x,ground.y);ctx.stroke();ctx.restore();
      }
      const title=!row.length?"Превышен лимит объектов":row.length>1?row.length+" шт.   ·   ":"";
      labels.push({id:"",text:title+(row.length?"X "+fmt(g.x)+"   Y "+fmt(g.y)+"   Z "+fmt(g.z):""),
        x:p.x,y:p.y+39,centerY:p.y,score:5,color:"#8bdcc4"});
    }
  }
  labels.sort((a,b)=>b.score-a.score);
  const placed=[];
  for(const o of labels) {
    if(placed.length>=44) break;
    const span=Math.min(width-10,218,ctx.measureText(o.text).width+18);
    const x1=Math.round(Math.max(5,Math.min(width-span-5,o.x-span*.5)))+.5;
    const x2=x1+span;
    for(const offset of [0,-25,25,-50]) {
      const y1=Math.round(Math.max(4,Math.min(height-26,o.y-23+offset)))+.5;
      const y2=y1+21;
      if(placed.some(p=>p.x2+3>x1&&p.y2+2>y1&&x2+3>p.x1&&y2+2>p.y1)) continue;
      const b={id:o.id,x1,x2,y1,y2};
      placed.push(b);
      if(o.id) hits.push(b);
      ctx.fillStyle=o.score>1?"#090d0fee":"#0a0c10d1";
      ctx.fillRect(x1,y1,span,21);
      ctx.fillStyle=o.color;
      ctx.fillRect(x1+3,y2-1,span-6,1);
      ctx.fillStyle=o.score>1?o.color:"#dfd7c6";
      ctx.fillText(o.text,(x1+x2)/2,y1+10,span-13);
      break;
    }
  }
  ctx.restore();
  districtOverlay(ctx,cam,data,state,width,height);
  if(w.tactics)tacticalOverlay(ctx,cam,w,width,height);
  return hits;
}
