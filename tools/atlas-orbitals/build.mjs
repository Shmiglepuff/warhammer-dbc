// Rebuild the atlas orbitals with historical base hulls from the same Git tree.
// A normal build is a dry run. Run with --write to publish the generated files.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { kit } from './geometry.mjs';
import { pack } from './glb.mjs';
import { stations } from './stations.mjs';
import { arcana } from './gates.mjs';
import { fleet } from './fleet.mjs';
import { parseGlb } from '../../module/apps/sector/webgl/glb-parser.mjs';

export const root=fileURLToPath(new URL('../..',import.meta.url));
export const revision='4620b5fe38aa10bfdf3565b0147c81db0c776c5b';
export const recipes={...stations,...arcana,...fleet};
export const files=Object.keys(recipes).flatMap(name=>name.startsWith('silence-reach/')
  ? [name,name.replace('/','/lod/')]:[name]).sort();

export function sources(){
  const input=files.map(name=>revision+':assets/sector/models/'+name+'.glb\n').join('');
  const batch=execFileSync('git',['cat-file','--batch'],{
    cwd:root,input,maxBuffer:160*1024*1024,windowsHide:true
  });
  const result=new Map();
  let at=0;
  for(const name of files){
    const headerEnd=batch.indexOf(10,at);
    const [,type,size]=batch.toString('utf8',at,headerEnd).split(' ');
    if(type!=='blob'||!Number.isSafeInteger(+size))throw Error('Missing source file '+name+' at '+revision);
    at=headerEnd+1;
    result.set(name,batch.subarray(at,at+Number(size)));
    at+=Number(size)+1;
  }
  return result;
}

export function build(name,original){
  const key=name.replace('/lod/','/');
  const [palette,draw,replace]=recipes[key];
  const geometry=kit(name!==key,key);
  draw(geometry);
  return pack(replace?null:original,name,palette,geometry);
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const write=process.argv.includes('--write'),verify=process.argv.includes('--verify');
  if(write&&verify)throw Error('Choose either --write or --verify');
  const results=[],originals=sources();
  let previous=0,next=0;
  for(const name of files){
    const original=originals.get(name),data=build(name,original);
    const parsed=parseGlb(data);
    const tris=parsed.primitives.reduce((sum,p)=>sum+(p.indices?.length??p.positions.length/3)/3,0);
    if(name.includes('/lod/')&&tris>6000)throw Error('LOD exceeds 6000 triangles in '+name+': '+tris);
    previous+=original.length; next+=data.length;
    console.log(name.padEnd(39),String(tris).padStart(6),'tris',Math.round((data.length-original.length)/1024),'KiB change');
    results.push([resolve(root,'assets/sector/models',name+'.glb'),data]);
  }
  if(write)for(const [path,data] of results)fs.writeFileSync(path,data);
  if(verify)for(const [path,data] of results){
    if(!data.equals(fs.readFileSync(path)))throw Error('Different bytes in '+path);
  }
  console.log(write?'Updated':verify?'Verified':'Dry run',results.length,'GLB files, total change',((next-previous)/1048576).toFixed(3),'MiB');
}
