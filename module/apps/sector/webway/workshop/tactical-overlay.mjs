import { altitude, metadata } from "./tactical-space.mjs";
import { controls, liveView, measure, tokenName, visiblePoint } from "./tactical-live.mjs";

const fogCache=new WeakMap();
const records=new WeakMap();
function point(cam,space,p,raise=0){
  const v=space.world(p);
  return cam.projectWorld(v.x,v.y+raise,v.z);
}
function ring(ctx,x,y,r){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
}
function stroke(ctx,a,b){
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
}
function tag(ctx,x,y,s,color,width,height){
  ctx.save();
  ctx.font='600 12px "WH PT Sans Narrow","Segoe UI",sans-serif';
  const w=Math.min(194,Math.ceil(ctx.measureText(s).width)+18);
  x=Math.max(w/2+2,Math.min(width-w/2-2,x));y=Math.max(11,Math.min(height-11,y));
  ctx.fillStyle="#0a0b0ff2";ctx.fillRect(x-w/2,y-10,w,20);
  ctx.fillStyle=color;ctx.fillRect(x-w/2,y+9,w,1);
  ctx.fillText(s,x,y,w-12);ctx.restore();
}

// Overlay fog is a world-space wash over the currently viewed floor. Cache
// samples, never token visibility. Core fog memory and perception stay intact.
function fog(ctx,cam,live){
  const {scene,level,space,t}=live;
  if(live.gm||!scene.tokenVision)return;
  const now=performance.now(),y=altitude(level)+.1;
  let cache=fogCache.get(t);
  if(!cache||cache.rev!==t.revision||cache.level!==level||now-cache.time>420){
    const tiles=[],n=32;
    const cols=Math.min(n,Math.ceil(space.width/scene.grid.size));
    const rows=Math.min(n,Math.ceil(space.height/scene.grid.size));
    const dx=space.width/cols,dz=space.height/rows;
    for(let j=0;j<rows;j++){
      let left=null;
      const z=space.top+j*dz;
      for(let i=0;i<=cols;i++){
        const x=space.left+i*dx;
        if(i!==cols&&!visiblePoint(live,{x:x+dx/2,y:z+dz/2,elevation:y})){
          left??=x;continue;
        }
        if(left!==null){
          tiles.push([[left,z],[x,z],[x,z+dz],[left,z+dz]].map(([x,z])=>({x,y:z,elevation:y})));
          left=null;
        }
      }
    }
    cache={tiles,time:now,level,rev:t.revision};fogCache.set(t,cache);
  }
  ctx.beginPath();
  for(const tile of cache.tiles){
    const quad=tile.map(p=>point(cam,space,p));
    if(quad.some(p=>!(p.depth>.15)))continue;
    ctx.moveTo(quad[0].x,quad[0].y);
    for(let i=1;i<4;i++)ctx.lineTo(quad[i].x,quad[i].y);
    ctx.closePath();
  }
  ctx.fillStyle="#03060bd9";ctx.fill();
}

function devices(ctx,cam,live,hits){
  if(!live.t.devices)return;
  const {space,level,t}=live;
  for(const o of controls(live)){
    const pos={x:o.x,y:o.y,elevation:altitude(level)};
    const pt=point(cam,space,pos,.45);
    if(!pt.visible)continue;
    const {x,y}=pt,on=t.device===o.doc.id,meta=metadata(o.doc);
    const color=o.type==="gate"?(o.doc.ds===1?"#87d2b2":"#df9875"):
      o.radius?(o.armed?"#ed835b":"#938681"):meta.breached||o.doc.hidden?"#988b82":"#dfbc81";
    if(o.radius){
      const world=space.world(pos);
      const poly=[];
      for(let i=0;i<32;i++){
        const a=i/16*Math.PI;
        poly.push(cam.projectWorld(world.x+Math.cos(a)*o.radius/space.sx,world.y+.07,world.z+Math.sin(a)*o.radius/space.sz));
      }
      if(poly.every(p=>p.depth>.1)){
        ctx.beginPath();ctx.moveTo(poly[0].x,poly[0].y);
        for(const p of poly.slice(1))ctx.lineTo(p.x,p.y);
        ctx.closePath();ctx.fillStyle=color+"29";ctx.fill();
        ctx.strokeStyle=color;ctx.stroke();
      }
    }
    const size=on?11:8;
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);
    ctx.fillStyle="#110f12";ctx.fillRect(-size,-size,size*2,size*2);
    ctx.lineWidth=on?2:1;ctx.strokeStyle=on?"#fff0c4":color;
    ctx.strokeRect(-size,-size,size*2,size*2);ctx.restore();
    const glyph={gate:o.doc.ds===1?"○":"Ⅱ",hazard:"!",trap:"×",fire:"✧",lamp:"✧"};
    ctx.fillStyle=color;ctx.fillText(glyph[o.type]||"━",x,y);
    hits.push({x,y,r:13,device:o.doc.id});
  }
}

function tokens(ctx,cam,live,hits,width,height){
  const {space,scene,t,selected,target}=live;
  const entries=[];
  for(const doc of live.tokens){
    const position=doc.getCenterPoint();
    const base=point(cam,space,position,.08);
    if(!base.visible)continue;
    const head=point(cam,space,position,Math.max(1,doc.depth*scene.grid.distance));
    if(head.depth<=.1)continue;
    const r=Math.min(31,Math.max(11,base.scale*doc.width*scene.grid.distance*.5));
    const y=cam.plan?base.y:Math.min(base.y-r-4,head.y);
    entries.push({base,x:base.x,y,r,doc});
  }
  entries.sort((a,b)=>b.base.depth-a.base.depth);
  for(const {base,x,y,r,doc} of entries){
    const on=doc===selected,aimed=doc===target||doc.object?.isTargeted;
    const color=on?"#ffdc93":aimed?"#ff8368":doc.isOwner?"#86c7c1":"#c3aea3";
    ctx.save();
    ctx.globalAlpha=doc.hidden?.65:1;
    ctx.strokeStyle=color;ctx.lineWidth=1.5;
    if(!cam.plan){
      stroke(ctx,base,{x,y});
      ctx.beginPath();ctx.ellipse(base.x,base.y,r*.78,r*.28,0,0,Math.PI*2);
      ctx.fillStyle="#0c141ab0";ctx.fill();ctx.stroke();
    }
    ring(ctx,x,y,r+2);ctx.fillStyle="#0c1218";ctx.fill();ctx.stroke();
    if(on||aimed){ring(ctx,x,y,r+5);ctx.stroke();}
    const texture=doc.object?.mesh?.texture??doc.object?.texture;
    const img=texture?.baseTexture?.resource?.source??texture?.source?.resource;
    const name=tokenName(doc,live.gm);
    if((img instanceof HTMLImageElement&&img.naturalWidth)||img instanceof HTMLCanvasElement||
       (globalThis.ImageBitmap&&img instanceof globalThis.ImageBitmap&&img.width)||
       (globalThis.HTMLVideoElement&&img instanceof globalThis.HTMLVideoElement&&img.readyState>=2&&img.videoWidth)){
      ctx.save();ring(ctx,x,y,r);ctx.clip();
      const iw=img.naturalWidth||img.videoWidth||img.width,ih=img.naturalHeight||img.videoHeight||img.height;
      const side=Math.min(iw,ih);
      ctx.drawImage(img,(iw-side)/2,(ih-side)/2,side,side,x-r,y-r,r*2,r*2);
      ctx.restore();
    }else{
      ctx.fillStyle=color;ctx.fillText(name.slice(0,1).toUpperCase(),x,y);
    }
    if(on||aimed||t.hover===doc.id||r>=20)tag(ctx,x,y-r-19,(doc.hidden?"◌  ":"")+name,color,width,height);
    ctx.restore();hits.push({x,y,r:r+5,token:doc.id});
  }
}

export function hitTactics(w,sx,sy){
  const hits=records.get(w.tactics)||[];
  for(let i=hits.length-1;i>=0;i--){
    const hit=hits[i];
    if(Math.hypot(sx-hit.x,sy-hit.y)<=hit.r)return hit;
  }
  return null;
}

export function tacticalOverlay(ctx,cam,w,width,height){
  const live=liveView(w),hits=[];
  records.set(w.tactics,hits);
  if(!live)return;
  ctx.save();
  ctx.font='bold 12px "Segoe UI",sans-serif';ctx.textAlign="center";ctx.textBaseline="middle";
  fog(ctx,cam,live);
  devices(ctx,cam,live,hits);
  const end=live.b??live.t.cursor;
  if(end){
    const last=point(cam,live.space,end,.18);
    if(last.visible){
      const ray=measure(live,end),color=ray?.barrier?"#fa8c73":"#f5d099";
      ctx.lineWidth=1.5;ctx.strokeStyle=color;ring(ctx,last.x,last.y,7);ctx.stroke();
      if(ray){
        const first=point(cam,live.space,live.a,.18);
        if(first.depth>.1){
          ctx.setLineDash([6,3]);stroke(ctx,first,last);ctx.setLineDash([]);
          tag(ctx,(first.x+last.x)/2,(first.y+last.y)/2+15,ray.distance+" м  ·  "+ray.cover,color,width,height);
        }
      }
    }
  }
  tokens(ctx,cam,live,hits,width,height);
  ctx.restore();
}
