// Portable textured planets for existing external references. The live map uses GLSL.
import {Document,NodeIO} from '@gltf-transform/core';
import * as T from 'three';
import sharp from 'sharp';
import {buffers,png} from './metal.mjs';

const root='../../assets/sector/', io=new NodeIO();
const classes={
  hive:['hive-0','dense-0',[.84,.71,.67]],
  forge:['forge-0',null,[.84,.84,.83]],
  tomb:['dead-1',null,[.65,.84,.83]],
  shrine:['terra-2','dense-1',[.96,.79,.64]],
  agri:['jungle-1','sparse-1',[.97,.94,.75]],
  ocean:['ocean-2',null,[.73,.95,1]],
  penal:['barren-1','sparse-0',[.79,.65,.59]],
  plague:['toxic-1',null,[.81,.94,.64]],
  fortress:['terra-0','dense-0',[.62,.76,.83]],
  ice:['ice-0',null,[.89,.94,1]],
  desert:['desert-1',null,[.97,.77,.58]],
  'gasgiant-ringed':['gas-warm-1',null,[.95,.87,.8]],
  'star-binary':['star-orange',null,[1,.85,.67]],
};
const sat=x=>Math.min(255,Math.max(0,Math.round(x)));

async function maps(doc,spec,tag,lod){
  const [tile,illum,color]=spec;
  const w=lod?256:1024,h=w/2;
  const read=name=>sharp(root+'planets/'+name+'.webp').resize(w,h).removeAlpha().raw().toBuffer();
  const day=await read(tile), night=illum?await read('lights-'+illum):null;
  const isSun=tile.startsWith('star-'), giant=tile.startsWith('gas-');
  const normal=Buffer.alloc(day.length), mr=Buffer.alloc(day.length), glow=Buffer.alloc(day.length);
  const relief=new Float32Array(w*h);
  for(let i=0;i<relief.length;i++){
    const j=i*3;
    const r=day[j],g=day[j+1],b=day[j+2];
    const sea=!giant&&!isSun&&b>r*1.6&&b>g*1.09;
    const mountains=(r*.34+g*.51+b*.15)/255;
    relief[i]=sea?.08:mountains;
    const metal=tag==='fortress'||tag==='hive'||tag==='forge';
    mr[j]=255;mr[j+1]=sea?43:giant||isSun?247:sat(220-95*mountains);
    mr[j+2]=sea?0:metal?81:11;
    for(let k=0;k<3;k++){
      const n=night&&!sea?night[(j+(tag==='fortress'?Math.round(w*.28)*3:0))%(w*3)+Math.floor(i/w)*w*3+k]:0;
      const trace=tag==='forge'?Math.max(0,r-g*.7-73)*1.6:
        tag==='plague'?Math.max(0,g-r*.8-60):0;
      const v=isSun?day[j+k]:Math.max(n,trace*day[j+k]/255);
      glow[j+k]=sat(v);
      day[j+k]=sat(day[j+k]*color[k]);
    }
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,j=i*3;
    const k=(giant?.27:isSun?.42:1.04)*Math.sin(Math.PI*y/(h-1));
    const dx=(relief[y*w+(x+1)%w]-relief[y*w+(x+w-1)%w])*k;
    const dy=(relief[Math.min(i+w,(h-1)*w+x)]-relief[Math.max(i-w,x)])*k;
    const a=127/Math.hypot(dx,dy,1);
    normal[j]=sat(128-a*dx);normal[j+1]=sat(128+a*dy);normal[j+2]=sat(128+a);
  }
  const jpg=async (name,bytes,quality)=>{
    const data=await sharp(bytes,{raw:{width:w,height:h,channels:3}})
      .jpeg({quality:lod?70:quality,chromaSubsampling:'4:4:4',mozjpeg:true}).toBuffer();
    return doc.createTexture(name).setMimeType('image/jpeg').setImage(data);
  };
  const mat=doc.createMaterial(tile).setBaseColorTexture(await jpg('Surface',day,92))
    .setNormalTexture(await jpg('Terrain',normal,88)).setMetallicRoughnessTexture(await jpg('Sea',mr,82));
  if(isSun||night||tag==='forge'||tag==='plague'){
    mat.setEmissiveTexture(await jpg('Lights',glow,91)).setEmissiveFactor(isSun?[.9,.78,.7]:[.86,.74,.57]);
  }
  return mat;
}

for(const lod of [true,false])for(const [id,spec] of Object.entries(classes)) {
  const name=id.includes('-')?id:'world-'+id;
  if(process.argv[2] && process.argv[2]!==name)continue;
  const doc=new Document(), mesh=doc.createMesh(name);
  doc.createScene(name).addChild(doc.createNode(name).setMesh(mesh));
  function primitive(g,mat) {
    const {position,normal,uv}=g.attributes;
    for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i));
    buffers(doc,mesh,name,{pos:position.array,norm:normal.array,uv:uv.array,idx:g.index.array},mat);
  }
  function globe(r,x,y,mat){
    const g=new T.SphereGeometry(r,lod?42:112,lod?22:64);
    primitive(g.rotateZ(-.18).translate(x,y,0),mat);
  }
  const main=await maps(doc,spec,id,lod);
  if(id==='star-binary'){
    globe(.53,-.44,-.095,main);
    globe(.316,.625,.245,await maps(doc,['star-blue',null,[.6,.81,1]],'blue',lod));
  } else if(id==='gasgiant-ringed'){
    globe(.572,0,0,main);
    for(const [a,b,tone] of [[.689,.732,[.24,.15,.11]],[.748,.893,[.56,.43,.27]],[.91,1,[.39,.31,.25]]]){
      const mat=doc.createMaterial('Dust').setDoubleSided(true).setBaseColorFactor([...tone,1]).setMetallicFactor(.07).setRoughnessFactor(.83);
      const ring=new T.RingGeometry(a,b,lod?56:176,lod?1:3);
      const {uv,position}=ring.attributes;
      const ns=lod?56:176;
      for(let i=0;i<uv.count;i++){
        const r=Math.hypot(position.getX(i),position.getY(i));
        uv.setXY(i,(i%(ns+1))/ns,(r-a)/(b-a));
      }
      const w=lod?64:256,h=lod?32:128,grains=Buffer.alloc(w*h*3);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const radius=a+(b-a)*y/h,angle=x/w*2*Math.PI;
        const dust=.61+.12*Math.sin(radius*618)+.13*Math.sin(radius*1351)+.09*Math.sin(radius*4144);
        const projection=radius*(.68*Math.cos(angle)+.51*Math.sin(angle))/.85;
        const shadow=projection>0?Math.min(1,Math.max(.22,(Math.sqrt(Math.max(0,radius*radius-projection*projection))-.41)*6)):1;
        const density=sat(255*dust*shadow);
        grains.fill(density,(y*w+x)*3,(y*w+x+1)*3);
      }
      mat.setBaseColorTexture(await png(doc,'Dust bands',grains,w,h));
      primitive(ring.rotateX(-1.32).rotateZ(-.23),mat);
    }
  } else globe(1,0,0,main);
  await io.write(root+'models/silence-reach/'+(lod?'lod/':'')+name+'.glb',doc);
  console.log(name,lod);
}
