// Optional offline renderer. Playwright and its headless Chromium shell are
// development-only dependencies, never loaded by Foundry.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { files,root } from './build.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const check=process.argv.includes('--check');
const models=files.filter(n=>check||n.startsWith('silence-reach/')&&!n.includes('/lod/'));
const size=check?384:1024;
const browser=await chromium.launch({
  headless:true,executablePath:process.env.CHROMIUM_HEADLESS_SHELL||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
});
try{
  const page=await browser.newPage({viewport:{width:size,height:size}});
  const base='https://atlas.invalid/';
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url());
    if(url.origin+'/'!==base)return r.abort();
    const relative=decodeURIComponent(url.pathname.slice(1));
    if(relative==='')return r.fulfill({contentType:'text/html',body:'<!doctype html><canvas></canvas>'});
    const file=path.resolve(root,relative);
    if(!file.startsWith(path.resolve(root)+path.sep)||!fs.existsSync(file))return r.abort();
    const contentType=file.endsWith('.mjs')?'text/javascript':'model/gltf-binary';
    return r.fulfill({path:file,contentType});
  });
  await page.goto(base);
  await page.evaluate(async size=>{
    const {GlbMeshRenderer,buildModelMatrix}=await import('/module/apps/sector/glb-mesh-gl.mjs');
    const {perspectiveMat4,lookAtMat4,mulMat4}=await import('/module/apps/sector/webway/diorama/diorama-camera.mjs');
    const canvas=document.querySelector('canvas');
    canvas.width=size;canvas.height=size;
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,depth:true});
    if(!gl)throw Error('Missing off-screen WebGL2');
    const mesh=new GlbMeshRenderer(gl);
    const camEye=[0,1.45,2.75],lightDir=[-.55,.72,.42],starCol=[1,.92,.78],atmoCol=[.42,.70,1];
    const view=new Float32Array(16);
    lookAtMat4(camEye,[0,0,0],view);
    const vp=mulMat4(perspectiveMat4(Math.PI/4,1,.1,30),view);
    window.render=async (name,yaw,encode)=>{
      const url='/assets/sector/models/'+name+'.glb',start=performance.now();
      mesh.ensureLoaded(url);
      let entry;
      while(!(entry=mesh.cache.get(url))||entry.state!=='ready'||entry.pendingTex>0){
        if(entry?.state==='error'||performance.now()-start>20000)throw Error('Load failed '+name);
        await new Promise(resolve=>setTimeout(resolve,20));
      }
      gl.viewport(0,0,size,size);
      gl.clearColor(0,0,0,0);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const model=buildModelMatrix([0,0,0],1.13,.05,yaw);
      if(!mesh.draw(url,vp,model,{camEye,lightDir,starCol,atmoCol,highlight:0,time:0}))
        throw Error('Draw failed '+name);
      const rgba=new Uint8Array(size*size*4);
      gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
      if(gl.getError()!==0||gl.isContextLost())throw Error('WebGL failure '+name);
      let filled=0;
      for(let i=0;i<rgba.length;i+=4){
        if(!rgba[i+3])continue;
        if(i<4*size||i>=rgba.length-4*size||i%(size*4)===0||i%(size*4)===4*size-4)
          throw Error('Clipped preview '+name);
        if(rgba[i]+rgba[i+1]+rgba[i+2]>24)filled++;
      }
      if(filled<size*size*.006)throw Error('Empty frame '+name);
      if(encode)return canvas.toDataURL('image/webp',.925);
    };
  },size);
  const output=[];
  for(const name of models){
    const yaws=check?[.55,1.61,3.8]:[.55];
    for(const yaw of yaws){
      const data=await page.evaluate(([n,y,e])=>window.render(n,y,e),[name,yaw,!check]);
      if(!check){
        const dest=path.resolve(root,'assets/sector/models/silence-reach/previews',path.basename(name)+'.webp');
        if(!data.startsWith('data:image/webp;base64,'))throw Error('No WebP encoder');
        output.push([dest,Buffer.from(data.split(',')[1],'base64')]);
      }
    }
  }
  for(const [dest,bytes] of output)fs.writeFileSync(dest,bytes);
  console.log(check?'Passed 3-angle WebGL2 checks for':'Rendered WebP posters for',models.length,'orbitals');
}finally{
  await browser.close();
}
