// A bounded, software-only equirectangular bake for custom planets. It runs
// once per edit, never on a frame tick. The classic map uses the same bake.
let table;
const clamp = x => Math.max(0, Math.min(1, x));
const mix = (a,b,t) => a + (b-a)*t;
const line = (x,k) => clamp(1 - Math.abs(x) * k);
const scale = layer => 2 ** (3.8 * (layer[2] - 0.5));

function noise(x, y, z) {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  x -= x0; y -= y0; z -= z0;
  const i = x0 & 63, j = (x0 + 1) & 63;
  const l = (y0 & 63) << 6, m = ((y0 + 1) & 63) << 6;
  const a = (z0 & 63) << 12, b = ((z0 + 1) & 63) << 12;
  return mix(
    mix(mix(table[a+l+i],table[a+l+j],x), mix(table[a+m+i],table[a+m+j],x), y),
    mix(mix(table[b+l+i],table[b+l+j],x), mix(table[b+m+i],table[b+m+j],x), y), z
  );
}

export function bakePlanetArt(art, w = 256) {
  if (!table) {
    table = new Float32Array(64**3);
    let s = 19937;
    for (let i=0; i<table.length; i++) {
      s = (Math.imul(s,1664525) + 1013904223) >>> 0;
      table[i] = s / 4294967296;
    }
  }
  const rock = new Uint8ClampedArray(w*w*2);
  const clouds = new Uint8ClampedArray(rock.length);
  const glow = new Uint8ClampedArray(rock.length);
  const {relief:r, ocean:o, climate:c, clouds:v, cities:g, anomaly:f} = art;
  const kr=(r[0] && r[1]) ? scale(r) : 1, ko=scale(o), kc=scale(c), kv=scale(v), kg=scale(g), kf=scale(f);
  const sx=art.seed%997/31, sy=art.seed%991/31, sz=art.seed%937/31;
  let x,y,z;
  function sample(k, offset=0) {
    return noise(x*k + sx + offset, y*k + sy + offset, z*k + sz + offset);
  }

  for (let row=0; row<w/2; row++) {
    const lat = (0.5-row*2/w)*Math.PI;
    const cosLat = Math.cos(lat);
    y = Math.sin(lat);
    for (let col=0; col<w; col++) {
      const index = (row*w+col)*4;
      const lon = (col/w-0.5)*Math.PI*2;
      x = Math.sin(lon)*cosLat;
      z = Math.cos(lon)*cosLat;
      const a=sample(3.1*kr), b=sample(8.7*kr,a), grain=sample(31*kr,b);
      const n=a*0.57+b*0.27+grain*0.16;
      let h=n;
      if (r[0]===2) h=b*0.55 + grain*0.45 - 0.065;
      if (r[0]===3) h=0.88-Math.abs(n-0.5)*2.1;
      if (r[0]===4) h=n + 0.34*line(b-0.27,19) - 0.41*clamp((0.27-b)*9);
      if (r[0]===5) h=0.79-0.53*line(n-0.5,8)+(b-0.5)*0.32;
      if (r[0]===6) {
        const t=y*kr + 0.086*n;
        h=0.50+0.20*Math.sin(t*18)+0.13*Math.sin(t*57)+0.10*Math.sin(t*116)+0.14*(grain-0.5);
      }
      h=mix(0.5,h,r[0] ? r[1] : 0);
      const wave=sample(7.5*ko,4.35);
      const depth=0.13+0.74*o[1]-h+0.23*(wave-0.5);
      const sea=o[0] && o[1] ? clamp(0.5+depth*54) : 0;
      const bio=sample(5.2*kc,b);
      const biome=c[0]===1 ? clamp((Math.abs(y)+0.19*(bio-0.5)-1.09+0.69*c[1])*10)
        : c[0] ? clamp((bio-0.72+0.53*c[1])*5)*(1-sea)*Math.min(1,c[1]*3) : 0;
      let vapor=sample(5.2*kv, v[0]===2 ? y*13 : v[0]===3 ? b*1.45 : n*0.74);
      if (v[0]===4 || v[0]===6) {
        const u=x+0.32, t=y-0.13;
        const twist=4.1*Math.exp(-9.2*(u*u+t*t));
        const sn=Math.sin(twist), cs=Math.cos(twist);
        vapor=noise((u*cs-t*sn)*5.2*kv+sx+a, (u*sn+t*cs)*5.2*kv+sy+a, z*5.2*kv+sz+a);
      }
      const veil=v[0]===1 ? v[1]*(0.17+0.46*vapor) : v[0] ? clamp((vapor-0.62+v[1]*0.33)*3.2)*Math.min(1,v[1]*2.7) : 0;
      const city=sample(8*kg,5);
      const dot=sample(76*kg,4);
      const glyph=line(city-0.52,42)*clamp((grain-0.4)*7);
      let lights=clamp((city-0.47)*3.6)*dot**3;
      if (g[0]===2) lights=lights*1.7 + 0.45*glyph;
      if (g[0]===3) lights+=line(b-0.5,35)*city;
      if (g[0]===4) lights=0.85*line(city-0.69,28);
      if (g[0]===5) lights+=clamp((city-0.78)*10);
      if (g[0]===6) lights=glyph;
      lights=g[0] ? lights*g[1]*(1-0.73*sea) : 0;
      const fault=sample(4.7*kf,b*0.37);
      let fissure=line(fault-0.50,36);
      if(f[0]===2) fissure=0.53*clamp(Math.sin(Math.atan2(y,x)*4+Math.hypot(x,y)*kf*25+fault*2));
      if(f[0]===3) fissure=line(fault-0.5,28)*clamp(0.5+Math.sin(y*32));
      if(f[0]===4) fissure+=clamp((fault-0.41)*2.8)*0.58;
      if(f[0]===5) fissure*=grain*2;
      if(f[0]===6) fissure=Math.max(fissure,line(x*0.76+y*0.65+0.33*(fault-0.5),15));
      fissure=f[0] ? fissure*f[1] : 0;

      for (let k=0;k<3;k++) {
        const color=mix(art.palette[k],art.land[k],clamp(0.43+(h-0.5)*2.46));
        let fluid=art.sea[k]*(0.39+0.38*wave+0.72*clamp(1-depth*12));
        if(o[0]===2) fluid=mix(fluid,0.94,0.76-0.69*line(wave-0.5,23));
        if(o[0]===3) fluid=art.light[k]*[1.4,0.34,0.09][k]*(wave+0.43);
        if(o[0]===4) fluid=mix(fluid,[0.34,0.81,0.04][k],0.7);
        if(o[0]===5) fluid=mix(fluid,0.76,0.72)*(.49+wave);
        if(o[0]===6) fluid=mix(fluid,art.air[k],wave);
        const climate=c[0]===1 ? 0.94 : c[0]===2 ? [0.87,0.52,0.22][k] :
          c[0]===3 ? [0.14,0.49,0.08][k] : c[0]===4 ? 0.28 : c[0]===5 ? [0.5,0.65,0.1][k] : art.air[k];
        rock[index+k]=255*(1+(grain-0.5)*0.41*(r[0]?r[1]:0))*mix(mix(color,fluid,sea),climate*(0.66+b*0.68),biome);
        const flash=(f[0]===5 ? art.air[k] : art.light[k])*fissure;
        glow[index+k]=255*(flash+art.light[k]*lights + (v[0]===6 ? art.air[k]*line(vapor-0.55,32)*v[1] : 0));
      }
      clouds[index+3]=255*veil*(v[0]===5 ? 0.48 : 1);
    }
  }
  return [rock,clouds,glow];
}
