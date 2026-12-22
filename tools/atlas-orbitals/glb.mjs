// Append one compact material batch to an uncompressed DBC mesh. Existing
// accessors, texture transforms, normal maps and quantized nodes are preserved.
import { bakeOcclusion } from './occlusion.mjs';
import { atlas } from './alloys.mjs';

const padding=n=>(-n)&3;
function integer(n) {
  const b=Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
}

export function pack(original,name,palette,g) {
  const {positions,normals,tangents,uv,indices,lod}=g;
  const count=positions.length/3, scale=1.1;
  if(count>65535 || count<3 || count*2!==uv.length || count*3!==normals.length ||
    ![positions,normals,tangents,uv].every(xs=>xs.every(Number.isFinite)))throw Error('Bad attributes '+name);
  const size=original?.readUInt32LE(12);
  const doc=original?JSON.parse(original.toString('utf8',20,20+size)):{
    asset:{version:'2.0',generator:'DBC Atlas orbitals'},
    extensionsUsed:['KHR_mesh_quantization'],extensionsRequired:['KHR_mesh_quantization'],
    scene:0, scenes:[{nodes:[]}], nodes:[], meshes:[], materials:[], images:[], textures:[],
    buffers:[{byteLength:0}], bufferViews:[], accessors:[]
  };
  if(!doc.extensionsRequired.includes('KHR_mesh_quantization'))throw Error('Missing quantization '+name);
  const raw=original?.subarray(28+size,28+size+doc.buffers[0].byteLength)??Buffer.alloc(0);
  const parts=[raw];
  let total=raw.length;
  function view(bytes,options) {
    const pad=padding(total);
    parts.push(Buffer.alloc(pad),bytes);
    const length=bytes.length, byteOffset=total+pad;
    total=byteOffset+length;
    return doc.bufferViews.push({buffer:0,byteOffset,byteLength:length,...options})-1;
  }
  // These separate strides use the fast typed-array paths in DBC's GLB parser.
  const xyz=Buffer.alloc(count*8), norm=Buffer.alloc(count*4), st=Buffer.alloc(count*4);
  const min=[32767,32767,32767],max=[-32767,-32767,-32767];
  for(let i=0;i<count;i++){
    for(let k=0;k<3;k++){
      const n=Math.round(positions[i*3+k]*32767/scale);
      min[k]=Math.min(n,min[k]); max[k]=Math.max(n,max[k]);
      xyz.writeInt16LE(n,i*8+k*2);
      norm.writeInt8(Math.round(normals[i*3+k]*127),i*4+k);
    }
    for(let k=0;k<2;k++)st.writeUInt16LE(Math.round(uv[i*2+k]*65535),i*4+k*2);
  }
  const elements=Buffer.alloc(indices.length*2);
  indices.forEach((v,i)=>elements.writeUInt16LE(v,i*2));
  function vertex(data,componentType,type='VEC3',extra={}) {
    const bufferView=view(data,{target:34962,byteStride:data.length/count});
    return doc.accessors.push({bufferView,componentType,count,type,normalized:true,...extra})-1;
  }
  const {colors,radius}=bakeOcclusion(original,g);
  const attributes={
    COLOR_0:vertex(colors,5121,'VEC4'),
    POSITION:vertex(xyz,5122,'VEC3',{min,max}),
    NORMAL:vertex(norm,5120),
    TEXCOORD_0:vertex(st,5123,'VEC2')
  };
  if(!lod) {
    const tangent=Buffer.alloc(count*4);
    tangents.forEach((v,i)=>tangent.writeInt8(Math.round(v*127),i));
    attributes.TANGENT=vertex(tangent,5120,'VEC4');
  }
  const accessor=doc.accessors.push({bufferView:view(elements,{target:34963}),componentType:5123,
    type:'SCALAR',count:indices.length})-1;

  const [baseColorTexture,metallicRoughnessTexture,emissiveTexture,normalTexture]=atlas(palette,lod).map(bytes=>{
    const source=doc.images.push({mimeType:'image/png',bufferView:view(bytes)})-1;
    return {index:doc.textures.push({source})-1};
  });
  const material=doc.materials.push({
    name:'Atlas '+palette,pbrMetallicRoughness:{baseColorTexture,metallicRoughnessTexture},
    emissiveFactor:[.8,.8,.8],emissiveTexture,normalTexture
  })-1;
  const mesh=doc.meshes.push({name,primitives:[{attributes,indices:accessor,material}]})-1;
  const node=doc.nodes.push({name,mesh,scale:[scale,scale,scale]})-1;
  // Scale the entire hierarchy, keeping surface details seated on their hull.
  const scene=doc.scenes[doc.scene??0],children=[...scene.nodes,node];
  scene.nodes=[doc.nodes.push({name:'Atlas unit sphere',children,scale:Array(3).fill(1/radius)})-1];
  doc.buffers[0].byteLength=total;
  const json=Buffer.from(JSON.stringify(doc));
  const header=Buffer.concat([json,Buffer.alloc(padding(json.length),32)]);
  const body=Buffer.concat([...parts,Buffer.alloc(padding(total))]);
  return Buffer.concat([Buffer.from('glTF'),integer(2),integer(header.length+body.length+28),
    integer(header.length),Buffer.from('JSON'),header,integer(body.length),Buffer.from('BIN\0'),body]);
}
