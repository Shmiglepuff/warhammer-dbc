// Build indexed, tapered beams, fins and gems in the original model's local frame.
// A strip atlas shares one draw call between the inlays and the structural metal.
import * as T from 'three';
import sharp from 'sharp';

export function buffers(doc, mesh, name, data, mat) {
  const b = doc.getRoot().listBuffers()[0] || doc.createBuffer();
  const attr = (kind, a) => doc.createAccessor().setType(kind).setBuffer(b).setArray(a);
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', attr('VEC3', new Float32Array(data.pos)))
    .setAttribute('NORMAL', attr('VEC3', new Float32Array(data.norm)))
    .setAttribute('TEXCOORD_0', attr('VEC2', new Float32Array(data.uv)))
    .setIndices(attr('SCALAR', data.pos.length / 3 < 65535 ? new Uint16Array(data.idx) : new Uint32Array(data.idx)))
    .setMaterial(mat);
  mesh.addPrimitive(prim);
  return prim;
}

export async function png(doc, name, bytes, width, height) {
  const encoded = await sharp(bytes, {raw: {width, height, channels: 3}}).png().toBuffer();
  return doc.createTexture(name).setMimeType('image/png').setImage(encoded);
}

async function metals(doc, base, glow) {
  const n = 64, w = 3*n;
  const [ink, lamp, mr] = [0,1,2].map(() => Buffer.alloc(w*n*3));
  for (let x=0;x<w;x++) for (let y=0;y<n;y++) {
    const i = (y*w+x)*3, band=Math.floor(x/n);
    const groove = y===14 || y===17 || y===49;
    const polish = (groove ? .38 : y===15 || y===50 ? 1.28 : .95 + .05*Math.sin(47*x+Math.cos(38*y)));
    const paint = band===1 ? glow : band===2 ? [42,56,74] : base;
    for(let k=0;k<3;k++){
      ink[i+k]=Math.min(255,paint[k]*polish);
      if(band===1) lamp[i+k]=glow[k];
    }
    mr[i]=255; mr[i+1]=band===1 ? 64 : groove ? 200 : 87; mr[i+2]=band===1 ? 30 : 198;
  }
  return doc.createMaterial('Inlaid metal').setDoubleSided(true)
    .setBaseColorTexture(await png(doc,'Metal',ink,w,n))
    .setEmissiveFactor([.66,.66,.66]).setEmissiveTexture(await png(doc,'Veins',lamp,w,n))
    .setMetallicRoughnessTexture(await png(doc,'Engraving',mr,w,n));
}

export function forge(lod) {
  const pos=[],uv=[],idx=[],norm=[];
  const sides=lod?4:7;
  function beam(points, radii, band=0, flat=1, segments=0) {
    const path = points.map(p=>new T.Vector3(...p));
    const steps = segments || path.length - 1;
    const curve = new T.CatmullRomCurve3(path);
    const list = segments ? curve.getPoints(steps) : path;
    let side = null;
    const row=pos.length/3, ns=band===1?4:sides;
    for(let i=0;i<list.length;i++){
      const tangent=list[Math.min(i+1,steps)].clone().sub(list[Math.max(i-1,0)]).normalize();
      if(!side) side=Math.abs(tangent.z)<.92 ? new T.Vector3(0,0,1) : new T.Vector3(0,1,0);
      const across = new T.Vector3().crossVectors(tangent,side).normalize();
      side.crossVectors(across,tangent).normalize();
      const fi=i/steps*(radii.length-1), a=Math.floor(fi);
      const r=Math.max(.00025,T.MathUtils.lerp(radii[a], radii[Math.min(radii.length-1,a+1)],fi-a));
      for(let j=0;j<ns;j++){
        const u=Math.PI*2*j/ns, c=Math.cos(u), s=Math.sin(u);
        const point=list[i].clone().addScaledVector(side,c*flat*r).addScaledVector(across,s*r);
        const N=side.clone().multiplyScalar(c/flat).addScaledVector(across,s).normalize();
        pos.push(...point); norm.push(...N); uv.push((band+.5+.32*c)/3,.14+.72*i/steps);
        if(i){
          const x=row+(i-1)*ns+j, y=row+(i-1)*ns+((j+1)%ns);
          idx.push(x,y,x+ns,y,y+ns,x+ns);
        }
      }
    }
  }
  async function add(doc, base, glow) {
    const m=doc.createMesh('Filigree');
    buffers(doc,m,'Filigree',{pos,norm,uv,idx},await metals(doc,base,glow));
    doc.getRoot().listScenes()[0].addChild(doc.createNode('Filigree').setMesh(m));
    return idx.length/3;
  }
  return {beam,add};
}
