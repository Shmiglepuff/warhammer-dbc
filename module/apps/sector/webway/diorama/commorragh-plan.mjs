// Граф открытых связей рисуется по тем же кривым, что и мосты в диораме.
// Здесь нет обращения к состоянию мира. Данные и маршрут уже спроецированы
// для текущего участника до попадания в рендерер.
import { computeDioramaLinkControl, evalQuadBezier } from "../webway-diorama-meshes.mjs";
import { COMMORRAGH_FACTIONS } from "../webway-diorama-data.mjs";
import { riverCourse } from "./commorragh-works.mjs";

const routeColors = {
  webway: "#8bbab8",
  raid_route: "#ca7462",
  skybridge: "#99aaba",
  chainbridge: "#bd986b"
};

export function metalTint(hex) {
  const num = parseInt(hex?.slice(1) || "b49d74", 16);
  const c = [num >> 16, (num >> 8) & 255, num & 255];
  return "rgb(" + c.map((v, i) => Math.round(v * .54 + 104 - i * 7)).join(",") + ")";
}

const TAU = Math.PI * 2;

/** Место встречи двух дуг показывает долю контроля. Без претендента
 * остаток шкалы окрашен в серый и не приписывается соседнему кабалу. */
function influenceBand(ctx, cam, n, p, plan, focused) {
  const own = metalTint(COMMORRAGH_FACTIONS[n.factionId]?.color);
  const hostile = COMMORRAGH_FACTIONS[n.claimantId];
  const other = hostile ? metalTint(hostile.color) : "#686563";
  const ratio = Number.isFinite(n.influence) ? Math.min(1, Math.max(0, n.influence/100)) : 1;
  const radius = plan ? Math.max(8, Math.min(19, Math.sqrt(p.scale)*4*(n.scale||1)))+8 :
    Math.min(84, Math.max(16, p.scale*6*(n.scale||1)));
  const pitch = plan ? 1 : Math.max(.39,Math.abs(cam.forward[1]));
  const start = -Math.PI / 2, split = start + TAU*ratio;
  ctx.save();
  ctx.translate(p.x,p.y);
  function arc(from,to,ink,weight) {
    if(to<=from) return;
    ctx.beginPath(); ctx.ellipse(0,0,radius,radius*pitch,0,from,to);
    ctx.lineWidth=weight; ctx.strokeStyle=ink; ctx.stroke();
  }
  ctx.globalAlpha=focused || ratio<1 ? .99 : .73;
  arc(start,start+TAU,"#100e0c",5);
  arc(start,split,own,2.4);
  arc(split,start+TAU,other,2.4);
  if (ratio>0 && ratio<1) {
    const x=radius*Math.cos(split),y=radius*pitch*Math.sin(split);
    ctx.fillStyle="#ede1bc";ctx.fillRect(x-2,y-2,4,4);
  }
  ctx.restore();
}

function marker(ctx, x, y, angle, color, closed, hidden, arrow) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.fillStyle = "#100f0e";
  if (closed || hidden) {
    ctx.beginPath();
    if (hidden) {
      ctx.moveTo(-8,0); ctx.lineTo(0,-8); ctx.lineTo(8,0); ctx.lineTo(0,8); ctx.closePath();
    } else ctx.arc(0, 0, 7, 0, TAU);
    ctx.fill(); ctx.stroke();
    if (closed) {
      ctx.beginPath();
      ctx.moveTo(-3,-3); ctx.lineTo(3,3); ctx.moveTo(-3,3); ctx.lineTo(3,-3);
      ctx.stroke();
    }
  }
  if (arrow && !closed) {
    ctx.rotate(angle);
    if (hidden) ctx.translate(14, 0);
    ctx.beginPath(); ctx.moveTo(-5,-4); ctx.lineTo(6,0); ctx.lineTo(-5,4); ctx.lineTo(-3,0);
    ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = "#15181c"; ctx.lineWidth = .85; ctx.stroke();
  }
  ctx.restore();
}

function drawGrid(ctx, cam, w, h) {
  const a = cam.projectWorld(0, 0, 0);
  const paper = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w,h) * .54);
  paper.addColorStop(0, "#1c252a");
  paper.addColorStop(.71, "#101519");
  paper.addColorStop(1, "#080b0f");
  ctx.fillStyle = paper; ctx.fillRect(0,0,w,h);
  const step = a.scale * (a.scale < 4 ? 20 : a.scale < 9 ? 10 : a.scale < 22 ? 5 : 2);
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#bdc0bd11";
  ctx.beginPath();
  for (let x = a.x % step; x < w; x += step) {
    ctx.moveTo(Math.round(x) + .5, 0); ctx.lineTo(Math.round(x) + .5, h);
  }
  for (let y = a.y % step; y < h; y += step) {
    ctx.moveTo(0, Math.round(y) + .5); ctx.lineTo(w, Math.round(y) + .5);
  }
  ctx.stroke();
  ctx.strokeStyle = "#d8b27f21";
  ctx.beginPath(); ctx.moveTo(a.x, 0); ctx.lineTo(a.x, h);
  ctx.moveTo(0, a.y); ctx.lineTo(w, a.y); ctx.stroke();
  for (let i=1;i<=3;i++) {
    ctx.beginPath(); ctx.arc(a.x, a.y, a.scale * i * 30, 0, TAU); ctx.stroke();
  }
}

function placeSigil(ctx, center, n, selected, path, showTerritories) {
  const color = selected || path ? "#f1cc8b" : metalTint(COMMORRAGH_FACTIONS[n.factionId]?.color);
  const r = Math.max(8, Math.min(19, Math.sqrt(center.scale) * 4 * (n.scale || 1)));
  const type = n.archetype;
  ctx.save(); ctx.translate(center.x, center.y);
  if (showTerritories) {
    ctx.save(); ctx.globalAlpha = .12;
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0,0,r*3.1,0,TAU); ctx.fill(); ctx.restore();
  }
  if (selected || path) {
    ctx.strokeStyle = color; ctx.lineWidth = .9;
    ctx.beginPath(); ctx.arc(0,0,r+4,0,TAU); ctx.stroke();
  }
  ctx.fillStyle = "#0e1114"; ctx.strokeStyle = color;
  ctx.lineWidth = selected ? 2 : 1.3;
  ctx.beginPath(); ctx.arc(0,0,r,0,TAU); ctx.fill(); ctx.stroke();
  ctx.scale(r/10,r/10);
  ctx.fillStyle = color; ctx.lineWidth = 1.2;
  ctx.beginPath();
  if (type === "ilmaea_sun") {
    ctx.arc(0,0,3.8,0,TAU); ctx.fill();
    for(let i=0;i<8;i++){ctx.moveTo(0,5);ctx.lineTo(0,7);ctx.rotate(TAU/8);}
  } else if (/pit|arena|opera|crucibael|coliseum/.test(type)) {
    ctx.ellipse(0,0,6,3,-.4,0,TAU);
    ctx.moveTo(-1,-6); ctx.lineTo(1,6);
  } else if (/gate|rift|chasm/.test(type)) {
    ctx.moveTo(-5,5); ctx.quadraticCurveTo(-5,-4,0,-6); ctx.quadraticCurveTo(5,-4,5,5);
    ctx.moveTo(0,-2); ctx.lineTo(0,5);
  } else if (/hangar|port|island/.test(type)) {
    ctx.moveTo(-5,-4); ctx.lineTo(-5,1); ctx.lineTo(0,5); ctx.lineTo(5,1); ctx.lineTo(5,-4);
    ctx.moveTo(0,-6); ctx.lineTo(0,6);
  } else {
    if(n.inverted) ctx.rotate(Math.PI);
    ctx.moveTo(0,-7);ctx.lineTo(2,5);ctx.lineTo(-2,5);ctx.closePath();ctx.fill();
    ctx.moveTo(-5,-1);ctx.lineTo(-4,4);ctx.moveTo(5,-1);ctx.lineTo(4,4);
  }
  ctx.stroke();
  ctx.restore();
}

// Срез по серединным перпендикулярам. В расчёт попадают только доступные
// зрителю места текущего яруса. В пустоте владение растворяется в бумаге карты.
export function territoryCell(p, points, radius) {
  let poly=[[-radius,-radius],[radius,-radius],[radius,radius],[-radius,radius]];
  for(const other of points) {
    const dx=other.x-p.x,dy=other.y-p.y;
    const edge=(dx*dx+dy*dy)/2;
    if(!edge||edge>=4*radius*radius)continue;
    const clipped=[];
    let a=poly.at(-1), da=a[0]*dx+a[1]*dy-edge;
    for(const b of poly){
      const db=b[0]*dx+b[1]*dy-edge;
      if((db>0)!==(da>0)){
        const t=da/(da-db);
        clipped.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
      }
      if(db<=0)clipped.push(b);
      a=b;da=db;
    }
    if(!clipped.length)return [];
    poly=clipped;
  }
  return poly;
}

function territories(ctx,cam,data,strata,w,h){
  const points=[];
  for(const n of data.nodes) {
    if((strata&&!strata.has(n.stratum))||n.archetype==="ilmaea_sun")continue;
    const p=cam.projectWorld(n.x,n.y,n.z);
    if(p.x < -300||p.x>w+300||p.y < -300||p.y>h+300)continue;
    points.push({...p,n});
  }
  for(const p of points) {
    const {n}=p;
    const ink=COMMORRAGH_FACTIONS[n.factionId]?.color;
    if(!ink)continue;
    const r=Math.min(290,Math.max(91,p.scale*32));
    const cell=territoryCell(p,points,r);
    if(cell.length<3)continue;
    ctx.save();ctx.translate(p.x,p.y);
    ctx.beginPath();
    for(const [x,y] of cell)ctx.lineTo(x,y);
    ctx.closePath();
    const wash=ctx.createRadialGradient(0,0,r*.18,0,0,r);
    wash.addColorStop(0,metalTint(ink));wash.addColorStop(.69,ink);wash.addColorStop(1,"transparent");
    ctx.fillStyle=ctx.strokeStyle=wash;
    ctx.globalAlpha=.045+(n.influence??100)*.00072;ctx.fill();
    ctx.globalAlpha=.56;ctx.lineWidth=1.2;ctx.stroke();
    ctx.save();ctx.clip();
    ctx.beginPath();
    for(let i=-2*r;i<2*r;i+=7){ctx.moveTo(i-r,r);ctx.lineTo(i+r,-r);}
    ctx.globalAlpha=.095;ctx.lineWidth=.72;ctx.stroke();ctx.restore();
    ctx.restore();
  }
}

function disruption(ctx,p,n){
  const r=Math.max(8,Math.min(19,Math.sqrt(p.scale)*4*(n.scale||1)))+13;
  ctx.save();
  ctx.translate(p.x,p.y);
  if(n.siege||n.uprising) {
    ctx.strokeStyle=n.siege?"#ed8c61":"#dfa943";
    ctx.lineWidth=3;
    ctx.setLineDash(n.siege?[6,4]:[2,5]);
    ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.stroke();
  }
  if(n.rift) {
    ctx.strokeStyle="#f77662";ctx.lineWidth=2;ctx.setLineDash([]);
    ctx.beginPath();ctx.moveTo(-2,-r+4);ctx.lineTo(3,-r+1);
    ctx.lineTo(-2,-r-3);ctx.lineTo(3,-r-7);ctx.stroke();
  }
  ctx.restore();
}

export function paintRoutes(ctx, cam, data, byId, state, w, h) {
  const plan = Boolean(cam.plan);
  const strata = state.visibleStrata;
  const path = new Set(state.path?.edges);
  const nodes = new Set(state.path?.ids);
  if (plan) drawGrid(ctx, cam, w, h);
  if (plan && state.showTerritories && data.id==="commorragh" && !data.district) territories(ctx,cam,data,strata,w,h);
  if (plan && data.hasRiver && data.id === "commorragh" && (!strata || strata.has("low"))) {
    ctx.save();
    ctx.beginPath();
    let scale = 1;
    for (const point of riverCourse(data.nodes)) {
      const p = cam.projectWorld(...point);
      scale = p.scale;
      ctx.lineTo(p.x,p.y);
    }
    ctx.lineWidth = scale * 1.8;
    ctx.strokeStyle = "#70917d80"; ctx.stroke();
    ctx.lineWidth = scale * 1.45;
    ctx.strokeStyle = "#1e3832"; ctx.stroke();
    ctx.restore();
  }
  const markers = [];
  for (const l of data.links || []) {
    const hidden = Boolean(l.hidden || l.gmOnly);
    if (hidden && !state.showHidden) continue;
    const a = byId.get(l.fromId), b = byId.get(l.toId);
    if (!a || !b || (strata && (!strata.has(a.stratum) || !strata.has(b.stratum)))) continue;
    const hot = path.has(l.id), closed = Boolean(l.closed);
    const related = a.id === state.selectedId || b.id === state.selectedId;
    if (!plan && !hot && !closed && !hidden && !l.oneway && !related) continue;
    const ctrl = computeDioramaLinkControl(l, a, b);
    const color = closed ? "#db765e" : hot ? "#ffda8f" : routeColors[l.type] || "#bd986b";
    const p0 = cam.projectWorld(...ctrl.a), p1 = cam.projectWorld(...ctrl.b);
    if (p0.depth <= .5 || p1.depth <= .5) continue;
    const mid = cam.projectWorld(...evalQuadBezier(ctrl,.5));
    const dx = p1.x - p0.x, dy = p1.y - p0.y;
    const len = Math.hypot(dx,dy);
    if (len < 2) continue;
    const bend = plan ? Math.min(len * .12, 24) * (l.type === "webway" ? -1 : 1) : 0;
    mid.x -= dy / len * bend; mid.y += dx / len * bend;
    const mx = mid.x * 2 - (p0.x + p1.x) * .5, my = mid.y * 2 - (p0.y + p1.y) * .5;
    const indent = plan ? 0 : Math.min(.38, Math.max(.085, 4.5 * (p1.scale + p0.scale) * .5 / len));
    const curve = t => {
      const k = 1-t;
      return [k*k*p0.x + 2*k*t*mx + t*t*p1.x, k*k*p0.y + 2*k*t*my + t*t*p1.y];
    };
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(...curve(indent));
    // Точная часть квадратичной кривой между торцами двух площадок.
    const end = curve(1-indent), start = curve(indent);
    ctx.quadraticCurveTo(mid.x*2 - .5*(start[0]+end[0]),mid.y*2 - .5*(start[1]+end[1]),...end);
    ctx.lineWidth = hot ? 5 : 3.25;
    ctx.strokeStyle = "#090b0fbd"; ctx.stroke();
    if (closed) ctx.setLineDash([2.5, 5]);
    else if (hidden) ctx.setLineDash([7, 5]);
    else if (l.type === "raid_route") ctx.setLineDash([10, 4, 2, 4]);
    else if (l.type === "chainbridge") ctx.setLineDash([3, 2]);
    ctx.strokeStyle = color;
    ctx.globalAlpha = hot ? 1 : related || closed ? .94 : .73;
    ctx.lineWidth = hot ? 2.4 : (related ? 1.6 : 1.2);
    ctx.stroke();
    ctx.restore();
    const dir = hot && nodes.has(l.fromId) && state.path.ids.indexOf(l.toId)<state.path.ids.indexOf(l.fromId) ? -1 : 1;
    if (closed || hidden || hot || l.oneway) markers.push([mid.x,mid.y,Math.atan2(dy*dir,dx*dir),color,closed,hidden,l.oneway || hot]);
  }
  for (const m of markers) marker(ctx,...m);
  const displayControl = state.showTerritories && data.id === "commorragh";
  if (plan || displayControl) for (const n of data.nodes) {
    if (strata && !strata.has(n.stratum)) continue;
    const p = cam.projectWorld(n.x,n.y,n.z);
    if (!p.visible) continue;
    if (plan) placeSigil(ctx,p,n,n.id===state.selectedId,nodes.has(n.id),state.showTerritories);
    if (plan && (n.rift||n.siege||n.uprising)) disruption(ctx,p,n);
    if (displayControl && n.archetype!=="ilmaea_sun") {
      influenceBand(ctx,cam,n,p,plan,n.id===state.selectedId || n.id===state.hoveredId);
    }
  }
}
