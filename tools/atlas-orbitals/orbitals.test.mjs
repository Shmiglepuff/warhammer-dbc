import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join,basename } from 'node:path';
import { createHash } from 'node:crypto';
import { parseGlb } from '../../module/apps/sector/webgl/glb-parser.mjs';
import { files,root } from './build.mjs';

const directory=join(root,'assets/sector/models');
const models=files.filter(name=>!name.includes('/lod/'));
const distant=files.filter(name=>name.includes('/lod/'));

test('33 distinct orbital models and 10 distant counterparts',()=>{
  assert.equal(models.length,33);
  assert.equal(distant.length,10);
  const hashes=new Set();
  for(const name of files){
    const data=readFileSync(join(directory,name+'.glb'));
    hashes.add(createHash('sha256').update(data).digest('hex'));
    if(name.includes('/lod/'))assert.ok(models.includes(name.replace('/lod/','/')));
  }
  assert.equal(hashes.size,files.length);
});

test('All orbital hierarchies fit a unit sphere and retain their detailed surface layer',()=>{
  for(const name of files){
    const lod=name.includes('/lod/');
    const doc=parseGlb(readFileSync(join(directory,name+'.glb')));
    let radius=0,tris=0;
    for(const primitive of doc.primitives){
      const {positions:p,indices,worldMat:m}=primitive;
      tris+=indices.length/3;
      for(let i=0;i<p.length;i+=3){
        const x=p[i],y=p[i+1],z=p[i+2];
        radius=Math.max(radius,Math.hypot(
          x*m[0]+y*m[4]+z*m[8]+m[12],
          x*m[1]+y*m[5]+z*m[9]+m[13],
          x*m[2]+y*m[6]+z*m[10]+m[14]));
      }
    }
    assert.ok(Math.abs(radius-1)<.0002,name+' bounding radius '+radius);
    if(lod)assert.ok(tris<=6000,name+' far mesh exceeds triangle budget');
    const p=doc.primitives.at(-1),m=p.material;
    assert.ok(m.name.startsWith('Atlas '),name+' missing material batch');
    assert.ok(m.baseTex&&m.mrTex&&m.emissiveTex,name+' missing PBR channels');
    if(!lod)assert.ok(m.normalTex,name+' missing normal texture');
    assert.ok(p.hasColorAttr&&p.colors.some(x=>x<.95)&&p.colors.some(x=>x>.95),name+' cavity shading missing');
    assert.ok(p.uvs.every(x=>x>=0&&x<=1),name+' invalid swatch UV');
    assert.ok(p.indices.every(i=>i<p.vertCount),name+' invalid index');
    for(let i=0;i<p.normals.length;i+=3){
      const length=Math.hypot(p.normals[i],p.normals[i+1],p.normals[i+2]);
      if(Math.abs(length-1)>.01||!Number.isFinite(length))assert.fail(name+' malformed normal');
    }
    for(let i=0;i<p.indices.length;i+=3){
      const a=p.indices[i]*3,b=p.indices[i+1]*3,c=p.indices[i+2]*3,xyz=p.positions;
      const ux=xyz[b]-xyz[a],uy=xyz[b+1]-xyz[a+1],uz=xyz[b+2]-xyz[a+2];
      const vx=xyz[c]-xyz[a],vy=xyz[c+1]-xyz[a+1],vz=xyz[c+2]-xyz[a+2];
      const area=Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx);
      if(!(area>1e-10))assert.fail(name+' empty triangle '+i/3);
    }
  }
});

test('All 10 dossier posters are transparent 1024px WebP images',()=>{
  for(const key of distant){
    const data=readFileSync(join(directory,'silence-reach/previews',basename(key)+'.webp'));
    assert.equal(data.toString('ascii',8,16),'WEBPVP8X',key);
    assert.ok(data[20]&16,key+' lacks alpha channel');
    assert.equal(data.readUIntLE(24,3)+1,1024,key);
    assert.equal(data.readUIntLE(27,3)+1,1024,key);
  }
});
