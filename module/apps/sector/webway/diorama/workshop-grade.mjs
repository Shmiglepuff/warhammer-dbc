import { RiftVolumes, RIFT_KEYS, RIFT_VOLUME } from "./workshop-rifts.mjs";

// Проявка улиц после разрешения MSAA. Используем тот же 24-битный буфер
// глубины, что и при отрисовке зданий. Отдельная сцена нормалей не нужна.
export const GRADE_KEYS=[
  "uDepthField","uDustShadow","uProfile","uBasis","uClip","uObserver",
  "uSunStage","uSkyStage","uAirSpan","uMist","uCutLight",...RIFT_KEYS
];

export function bindDistrictGrade(r,cam,time) {
  const {gl,_weather:weather}=r,u=r.progs.bCm.u;
  // Планы и экспорт боевых карт оставляем ортографическими и читаемыми.
  if(!weather||!r._sceneDepthTex||cam.plan) {
    gl.uniform4f(u.uProfile,0,0,0,0);
    return false;
  }
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D,r._sceneDepthTex);
  gl.uniform1i(u.uDepthField,2);
  gl.activeTexture(gl.TEXTURE5);
  gl.bindTexture(gl.TEXTURE_2D,r._lighting.map);
  gl.uniform1i(u.uDustShadow,5);
  gl.activeTexture(gl.TEXTURE0);
  const {proj}=cam;
  gl.uniform4f(u.uProfile,weather.quality,cam.dist,r._lighting.shadows?1:0,weather.wear[3]);
  (r._stage.volumes??=new RiftVolumes()).bind(gl,u,r._workshop,cam,weather.cut);
  gl.uniform4f(u.uClip,1/proj[0],1/proj[5],proj[10],proj[14]);
  gl.uniformMatrix3fv(u.uBasis,false,[...cam.right,...cam.up,...cam.forward]);
  gl.uniform4f(u.uObserver,...cam.eye,time);
  gl.uniform4fv(u.uSunStage,weather.sun);
  gl.uniform4fv(u.uSkyStage,weather.sky);
  gl.uniform4fv(u.uMist,weather.air);
  const scene=r._workshop;
  gl.uniform1f(u.uAirSpan,scene?.expansive&&scene.base==="void"?scene.width/320:0);
  gl.uniformMatrix4fv(u.uCutLight,false,r._lighting.clip);
  return true;
}

export const DISTRICT_GRADE=`
uniform highp sampler2D uDepthField;
uniform highp sampler2D uDustShadow;
uniform vec4 uProfile,uClip,uObserver,uSunStage,uSkyStage,uMist;
uniform mat3 uBasis;
uniform float uAirSpan;
uniform mat4 uCutLight;
${RIFT_VOLUME}

float cameraDepth(vec2 p) {
  float depth=texture(uDepthField,p).r;
  return uClip.w/((depth*2.-1.)+uClip.z);
}

// Paired samples cancel on flat and sloping surfaces: the elevation angle
// on one side has the opposite sign on the other. Clamp unrelated surfaces
// beyond the search radius to suppress halos around foreground silhouettes.
float corner(vec2 du,float z,float radius,float pixel) {
  vec2 heights=z-vec2(cameraDepth(vUv+du),cameraDepth(vUv-du));
  vec2 cosine=heights*inversesqrt(heights*heights+pixel*pixel);
  vec2 falloff=vec2(1.)-smoothstep(vec2(radius*.45),vec2(radius),abs(heights));
  return max(0.,dot(cosine,falloff)-.073);
}
float contact(float z,vec2 texel) {
  float footprint=max(.00001,2.*uClip.y*z*texel.y);
  float span=clamp(.24/footprint,2.1,13.);
  float radius=clamp(.64+footprint*13.,.6,4.2);
  float outer=span*footprint;
  vec2 axis=texel*span;
  float c=corner(axis*vec2(.383,.924),z,radius,outer)
         +corner(axis*vec2(-.924,.383),z,radius,outer);
  if(uProfile.x>1.5){
    c+=corner(axis*vec2(.374,-.239),z,radius*.61,outer*.44)
      +corner(axis*vec2(.239,.374),z,radius*.61,outer*.44)
      +corner(axis*vec2(-1.6,-.38),z,radius*1.72,outer*1.65)
      +corner(axis*vec2(.38,-1.6),z,radius*1.72,outer*1.65);
    c*=.178;
  } else c*=.43;
  return min(.61,c*.89)*(1.-smoothstep(.425,1.4,footprint));
}

float illuminated(vec3 at) {
  vec4 q=uCutLight*vec4(at,1.);
  vec3 xy=q.xyz/max(.01,q.w)*.5+.5;
  float edge=max(abs(xy.x-.5),abs(xy.y-.5));
  float shadow=step(xy.z-.00012,textureLod(uDustShadow,xy.xy,0.).r);
  return mix(shadow,.5,smoothstep(.43,.50,edge));
}
vec3 exposedStreet(vec3 col,vec3 glow) {
  vec2 texel=1./vec2(textureSize(uDepthField,0));
  float z=cameraDepth(vUv);
  vec2 p=2.*vUv-1.;
  vec3 ray=uBasis*vec3(p*uClip.xy,1.);
  vec3 at=uObserver.xyz+ray*z;
  float luma=dot(col,vec3(.243,.662,.095));
  float fire=smoothstep(.078,.39,col.r-max(col.g,col.b));
  float flame=max(fire,smoothstep(.33,.86,luma));
  float reach=max(0.,z-uProfile.y*.66-3.);
  float air=1.-exp(-reach*(.021*uMist.w)/(1.+.019*uProfile.y));
  // Translucent banks of cold vapour collect in the chasms. Anchor the
  // eddies in the world so the fog stays in place while the camera turns.
  float t=uObserver.w*.22;
  float swell=sin(at.x*.18+sin(at.z*.21+t)+t)+cos(at.z*.39+.13*at.y-.63*t);
  float sink=1.-smoothstep(-22.,4.,at.y+1.35*swell);
  float low=clamp(sink*(1.17+.115*swell)*uMist.w,0.,.78);
  float horizon=1.-smoothstep(235.,450.,z);
  float fog=clamp((air*.84+low*(1.-air))*horizon,0.,.93);
  if(uAirSpan>0.){
    // Integrate a height band between the eye and the surface. The two
    // endpoints prevent hovering decks from changing colour when panning.
    float eye=uObserver.y/uAirSpan;
    float base=at.y/uAirSpan;
    float bottom=-36.+3.*swell;
    float rayHeight=eye-base;
    float interval=abs(rayHeight)<.001?step(eye,bottom)
       :clamp((bottom-min(eye,base))/abs(rayHeight),0.,1.);
    float submerged=1.-smoothstep(bottom-24.,bottom+15.,base);
    float bank=(interval*.85+.25*submerged)*(1.-exp(-.026*z/uAirSpan));
    fog=clamp(air*.58*horizon+bank*uMist.w*.95,0.,.77);
  }
  float inView=1.-smoothstep(240.,500.,z);
  float occlusion=contact(z,texel)*inView;
  vec3 grade=mix(vec3(.64,.848,1.04),uSkyStage.rgb,.37);
  col=mix(grade*luma,col,.78+.19*flame);
  col=col*(1.-occlusion*(1.-.73*flame));
  col*=vec3(1.,1.029,1.063);
  col+=glow*(1.-.31*col);
  float shaft=.0;
  if(uProfile.x>1.5&&uProfile.z>.5&&uMist.w>.0&&uSunStage.w>.0){
    // Jittered transmittance in the actual shadow frustum, rather than a
    // screen-aligned glow around the position of the bright disc.
    float noise=fract(52.982*.999*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float len=min(85.,z);
    for(int i=0;i<6;i++) {
      vec3 pos=uObserver.xyz+ray*len*((float(i)+noise)/6.);
      shaft+=illuminated(pos);
    }
    shaft=clamp(shaft/6.-.17,0.,1.)*(1.-smoothstep(44.,147.,uProfile.y));
  }
  vec3 ember=uSunStage.rgb*uSunStage.w*shaft*.113;
  vec3 fogCol=uMist.rgb*mix(.69,.85,sink)+ember;
  fogCol*=.89+.10*sin(.067*at.x+t)+.055*swell;
  float polar=max(0.,dot(normalize(ray),normalize(vec3(-.69,.55,-.33))));
  fogCol+=pow(polar,8.)*ember;
  col=mix(col,fogCol,fog*(1.-.42*flame));
  col+=ember*uMist.w*(1.-exp(-reach*.037))*.16;
  float edge=1.-.183*smoothstep(.46,1.41,length(p*vec2(.94,1.)));
  vec3 lift=.015*grade*(1.-smoothstep(.0,.32,luma));
  vec3 lit=max(vec3(0.),col*1.077-.023+lift)*edge;
  if(uAirSpan>0. && texture(uDepthField,vUv).r<1.){
    lit=lit*vec3(1.05,1.095,1.087)+vec3(.008,.015,.017)*(1.-flame);
  }
  return uRiftCount>0?warpedAir(lit,normalize(ray),length(ray)*z):lit;
}`;
