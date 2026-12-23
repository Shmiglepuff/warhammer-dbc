// Shared 3D field for the photosphere and the prominences. Sampling it in
// object space avoids UV seams, and mip levels remove subpixel granules.
export const SOLAR_SIZE=64;
export const SOLAR_RESOLUTION=[96,192];

export function solarField(){
  const data=new Uint8Array(SOLAR_SIZE**3*4);
  let seed=0x875316;
  for(let i=0;i<data.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    data[i]=seed>>>24;
  }
  return data;
}

export function bindSolarField(gl,location,texture){
  gl.activeTexture(gl.TEXTURE9);
  if(!texture){
    texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D,texture);
    gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA8,SOLAR_SIZE,SOLAR_SIZE,SOLAR_SIZE,0,gl.RGBA,gl.UNSIGNED_BYTE,solarField());
    gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_3D);
  }else gl.bindTexture(gl.TEXTURE_3D,texture);
  gl.uniform1i(location,9);
  gl.activeTexture(gl.TEXTURE0);
  return texture;
}

const prime=[1.,.345,.075],crimson=[1.,.126,.065],violet=[.71,.295,.67];
export function solarTint(id){
  return id==="ilmaea-crimson"?crimson:id==="ilmaea-violet"?violet:prime;
}

export const SOLAR_NOISE=`
uniform highp sampler3D uSunNoise;
vec4 currents(vec3 p){
  return texture(uSunNoise,p*(1./${SOLAR_SIZE}.))-.5;
}
`;

export const PHOTOSPHERE=SOLAR_NOISE+`
vec3 photosphere(vec3 n,float cosine,vec3 tint){
  // Differential rotation, slow transport of active regions and a finer
  // counterflow. The octaves share a continuous 3D coordinate at the poles.
  float t=uTime*.048;
  float turn=t*(.38-.12*n.y*n.y);
  n.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*n.xz;
  vec3 p=n*3.47+vec3(3.2,6.11,9.3)+tint*8.15;
  vec4 storm=currents(p+vec3(0.,-.32*t,.16*t));
  vec3 bend=p+.68*storm.zxy;
  vec4 cloud=currents(bend*1.98+vec3(.18*t,.11*t,0.));
  vec3 fold=bend+.24*cloud.xyz;
  vec4 boil=currents(fold*4.3-vec3(.13*t,.19*t,0.));
  vec3 stream=fold+.076*boil.zwx;
  vec4 thread=currents(stream*9.24);
  vec4 cinder=currents((stream+.024*thread.yzw)*20.1);
  vec4 speck=currents((stream+.009*cinder.wxy)*54.7);
  float heat=storm.x*.87+cloud.y*.61+boil.z*.41+thread.x*.31+cinder.x*.22+speck.z*.13;
  float grain=thread.w*.55+cinder.z*.77+speck.x*.91;
  float hot=smoothstep(-.23,.37,heat+.24*grain);
  float region=smoothstep(-.21,.38,storm.w+.5*cloud.w+.32*boil.x);
  float loop=cloud.x+.49*boil.w+.22*thread.y+.12*cinder.w;
  float aa=min(.24,fwidth(loop));
  float filaments=1.-smoothstep(.004,.052+aa,abs(loop));
  float arc=filaments*region*hot*(1.-smoothstep(.06,.235,aa));
  float rim=exp(-cosine*5.45);
  float limb=1.-cosine;
  float flare=uDysjunction*(.5+.5*sin(uTime*3.2+storm.g*8.+boil.z));
  float radiance=hot*(.46+.47*region+.32*grain)+.79*arc+.54*flare;
  radiance+=limb*limb*(.24+.19*hot)+rim*(.76+.18*cloud.w);
  vec3 ember=vec3(.031,.005,.009)+tint*vec3(.154,.048,.061)*(.4+hot);
  vec3 color=ember+tint*vec3(.91,.57,.72)*radiance;
  color+=mix(tint,vec3(1.,.92,.76),.63)*(.76*pow(max(0.,radiance-.46),1.46)+.34*rim);
  return color;
}
`;
