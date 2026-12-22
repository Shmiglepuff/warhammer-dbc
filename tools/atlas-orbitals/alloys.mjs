// A shared swatch layout lets mechanical details, luminous slits and hull plates
// occupy a single primitive. PNGs are made deterministically without external tools.
import { deflateSync, crc32 } from 'node:zlib';
import { randomSequence } from './geometry.mjs';

export const alloys = {
  // iron, bevel, enamel, edge, signal lamps, reactor, grilles, inlay
  navy:    '283348 c39963 434959 8b969c ffc46a 70d4fd 282637 87602f',
  citadel: '3d3a43 d6ad70 958979 d6d6c5 ffc880 4fcffe 313149 a1692a',
  mars:    '412e2a d29249 8b3827 a87b59 ffc26a ff4931 33262b b66533',
  patrol:  '28313e bb8244 783129 958476 ff693c 9dc5ff 1e252d ae422e',
  occult:  '23192e 915840 583046 96607b ff3878 ffa148 291d31 873b4c',
  shard:   '1b3338 658d7d 145151 6caa9c 5affb6 c2ff87 152627 35885c',
  bone:    '393957 e3ac58 949e9c bfcfd1 65fff1 99bcff 242640 a28552',
  corsair: '191e38 8c5c6e 38233e 657494 be5dfc ed406f 251c31 67426e',
  spore:   '401b30 b46557 792e4b dfac78 d8962a 88d57c 231321 662834',
  salvage: '493638 ab6844 774739 9d7761 ff792d d03917 23202a 75382c',
  ore:     '464450 9a613b 57515a 8a7a6e fe8c47 e24a1f 322e35 784930'
};

function uint(x) {
  const b=Buffer.alloc(4);
  b.writeUInt32BE(x);
  return b;
}

function png(width, height, rgb) {
  function chunk(name,data){
    const body=Buffer.concat([Buffer.from(name),data]);
    return Buffer.concat([uint(data.length),body,uint(crc32(body))]);
  }
  const bytes=Buffer.alloc((width*3+1)*height);
  for(let y=0;y<height;y++) {
    for(let x=0;x<width;x++) {
      const col=rgb(x,y);
      const at=(width*3+1)*y+x*3+1;
      for(let j=0;j<3;j++)bytes[at+j]=Math.min(255,Math.max(0,Math.round(col[j])));
    }
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([uint(width),uint(height),Buffer.from([8,2,0,0,0])])),
    chunk('IDAT',deflateSync(bytes,{level:9})),
    chunk('IEND',Buffer.alloc(0))
  ]);
}

const saved = new Map();
export function atlas(palette, lod){
  const key=palette+(lod?'_far':'_near');
  if(saved.has(key))return saved.get(key);
  const C=alloys[palette].split(' ').map(str=>str.match(/../g).map(s=>parseInt(s,16)));
  const size=lod?32:64, grain=randomSequence(key);
  // Height field for pressed borders, inner frame bevels and recessed seams.
  // Lamp panes have mullions. The small metal facets take their colour at a
  // grazing angle, so the profile stays readable even when orbiting in shadow.
  function height(u,v,i){
    const U=Math.min(u,64-u),V=Math.min(v,64-v);
    const seam=Math.min(U,V,.707*(U+V-7));
    const rivet=Math.hypot(U-13,V-13);
    const sat=x=>Math.min(Math.max(x,0),1);
    if(i===4||i===5)return sat(seam*.07)*sat(Math.abs(U-23)*.5);
    const grille=i===6&&seam>13?Math.sin((u+v*.19)*1.25)*.36:0;
    const inset=seam>16&&Math.abs(U-19)<1.5?.24:0;
    return sat((seam-5)*.24)-.71*sat((seam-9)*.58)+.49*sat((seam-11)*.4)+
      .61*sat(2.7-rivet)+grille-inset;
  }
  const channels=(lod?['base','metal','emissive']:['base','metal','emissive','normal']).map(mode=>png(4*size,2*size,(x,y)=>{
    const slot=(x/size|0)+(y/size|0)*4, lamp=slot===4||slot===5;
    const u=(x%size+.5)*64/size,v=(y%size+.5)*64/size;
    const U=Math.min(u,64-u),V=Math.min(v,64-v);
    const seam=Math.min(U,V,.707*(U+V-7));
    const rivet=Math.hypot(U-13,V-13);
    // Rocks use eroded veins in place of manufactured panel borders.
    if(palette==='ore'&&!lamp){
      const warp=Math.cos(.156*v+Math.sin(.21*u))+Math.sin(.411*v+.113*u);
      const vein=Math.sin(.35*u-.191*v+1.3*warp);
      const ridge=Math.max(0,1.0-7*Math.abs(vein));
      if(mode==='normal')return [127+36*vein,127+29*warp,238];
      if(mode==='metal')return [255,213,28];
      if(mode==='emissive')return [0,0,0];
      const strength=1.09+.18*warp+.11*vein-.34*ridge;
      return C[slot].map(v=>strength*v);
    }
    const cut=!lamp&&(Math.abs(seam-9)<1.07||rivet<1.6||
      (slot===6&&seam>13&&(u+v*.19)%5<1.9)||
      (slot===7&&seam>14&&Math.abs(U+V-47)<1.3));
    const edge=!lamp&&(Math.abs(seam-10.6)<.8||Math.abs(rivet-2.1)<.64);
    if(mode==='normal'){
      const X=height(u-.85,v,slot)-height(u+.85,v,slot);
      const Y=height(u,v-.85,slot)-height(u,v+.85,slot);
      const k=127.5/Math.hypot(X,Y,.85);
      return [127.5+k*X,127.5+k*Y,127.5+k*.85];
    }
    if(mode==='metal'){
      const rough=lamp?73:cut?177:edge?62:slot===0||slot===6?123:94;
      return [255,rough,lamp?26:slot===2?90:slot===6?144:204];
    }
    const pane=seam<10?.18:Math.abs(U-23)<1.5||Math.abs(V-24)<1.4?.15:1;
    const weather=cut?.19:edge?1.4:
      .36+.3*height(u,v,slot)+.07*Math.sin(v*.54)+Math.floor(grain()*4)*.06;
    const gain=lamp?pane:weather*(slot===1?.86:1);
    if(mode==='emissive')return lamp?C[slot].map(v=>gain*v):[0,0,0];
    return C[slot].map(v=>v*gain*(lamp?.72:1));
  }));
  saved.set(key,channels);
  return channels;
}
