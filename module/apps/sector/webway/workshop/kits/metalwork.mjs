// Cut a planar bevel around each of the twelve edges and close the eight corners.
// The external faces keep the same extents as the far model.
export function chamfer(b, x, y, z, w, h, d, m, yaw, rx, rz) {
  const size = [w * .5, h * .5, d * .5];
  const cut = Math.min(Math.min(...size) * .19, Math.max(...size) * .027, .067);
  const cx = Math.cos(rx), sx = Math.sin(rx), ca = Math.cos(yaw), sa = Math.sin(yaw);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  const edge = { ...m, col: m.col.map(v => Math.min(.95, v * 1.18 + .012)) };
  const corners = [];
  for (let mask = 0; mask < 8; mask++) {
    corners.push(size.map((_, axis) => {
      const [u,v,t] = size.map((f,i) => ((mask >> i) & 1 ? 1 : -1) * (f - (i === axis ? 0 : cut)));
      const a = v * cx - t * sx, c = v * sx + t * cx, l = u * cz - a * sz;
      return [x + l * ca + c * sa, y + u * sz + a * cz, z + c * ca - l * sa];
    }));
  }
  for (let i=0; i<3; i++) {
    const j = (i+1)%3, k=(i+2)%3, u=1<<i, v=1<<j, t=1<<k;
    for (const q of [0,u]) {
      const pts = [q,q|v,q|v|t,q|t].map(r=>corners[r][i]);
      b.face(m,...(q ? pts : pts.reverse()));
    }
    for (const q of [0,u,v,u|v]) {
      const pts = [corners[q][i],corners[q][j],corners[q|t][j],corners[q|t][i]];
      b.face(edge,...(q===0 || q===(u|v) ? pts : pts.reverse()));
    }
  }
  for(let i=0;i<8;i++){
    const [u,v,t]=corners[i];
    if (((i>>2)^(i>>1)^i)&1) b.face(edge,u,v,t);
    else b.face(edge,t,v,u);
  }
}

// Rolled lips leave a thin highlight along the rim, even when viewed obliquely.
export function rolledProfile(levels) {
  const out=[levels[0]];
  for(let i=1;i<levels.length;i++){
    const [y0,r0]=levels[i-1], [y,r,m]=levels[i], h=y-y0;
    if(h>0 && r0>0 && r>0 && Math.min(r0,r)>.065 && h>.055) {
      const f=Math.min(h*.14,Math.min(r0,r)*.062,.037);
      const dr=(r-r0)*f/h;
      out.push([y0+f,r0+dr+f*.42,m],[y-f,r-dr+f*.42,m]);
    }
    out.push(levels[i]);
  }
  return out;
}
