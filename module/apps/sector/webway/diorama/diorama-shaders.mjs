import { DISTRICT_GRADE } from "./workshop-grade.mjs";
import { PHOTOSPHERE } from "./commorragh-ilmaea.mjs";
// module/apps/sector/webway/diorama/diorama-shaders.mjs
// GLSL-шейдеры Уровня 2 (WebGL2 #version 300 es), компилятор программ и примитивы эффектов.

import { WORKSHOP_GROUND } from "./workshop-stage.mjs";
import { KIT_FINISH } from "./workshop-finish.mjs";
export const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

export const SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uCamFwd, uCamRight, uCamUp;
uniform float uAspect, uTanHalfY, uTime, uDysjunction, uMood;
out vec4 outColor;
uniform sampler2D uPanorama;
uniform float uCity;
uniform float uWorkshopSky;
uniform vec4 uDaylight;
uniform float uSunAngle;
uniform vec4 uAbyss;
float soot(vec2 p) {
  vec3 a = fract(vec3(p.xyx) * vec3(0.1031,0.1137,0.1371));
  a += dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float smoke(vec2 p){
  vec2 i=floor(p),u=fract(p);
  u=u*u*(3.0-2.0*u);
  return mix(mix(soot(i),soot(i+vec2(1,0)),u.x),
             mix(soot(i+vec2(0,1)),soot(i+vec2(1,1)),u.x),u.y);
}

${PHOTOSPHERE}
// The distant sun is composited at screen resolution, even when the skyline
// underneath is cached at a lower resolution. Its alpha carries transmittance.
vec3 horizonSun(vec3 sky,vec2 q,float visibility) {
  vec2 p=q/.131;
  float r=length(p);
  float aa=clamp(fwidth(r),.001,.4);
  if(r>=3.2) return sky;
  float h=max(0.,r-1.);
  vec3 direction=vec3(p/max(.05,r),0.);
  vec3 curl=direction*4.8+vec3(.017*uTime,1.3,-1.7*h);
  vec4 wind=currents(curl);
  vec4 rays=currents((curl+wind.zxy*.52)*3.2);
  float strands=smoothstep(-.19,.47,wind.x+.64*rays.w);
  float arc=abs(wind.z+.38*rays.x-1.6*h+.08);
  float line=1.-smoothstep(.007,.046+fwidth(arc),arc);
  float glow=(.36+.44*strands)*exp(-h*17.)+strands*(.3+.41*line)*exp(-h*4.);
  vec3 outer=sky+vec3(1.,.232,.057)*glow;
  float z=sqrt(max(0.,1.-r*r));
  vec3 disk=photosphere(normalize(vec3(p,z)),z,vec3(1.,.325,.078));
  // A dimmer core preserves the dark silhouette above the rooftops.
  vec3 body=disk*(.55+.41*exp(-z*4.));
  float rim=exp(-abs(r-1.)*min(46.,1.4/aa));
  vec3 star=mix(body,outer,smoothstep(1.-aa*.67,1.+aa*.67,r))+vec3(.51,.28,.14)*rim;
  if(uDaylight.w<0.)return mix(sky,star,visibility*(1.-smoothstep(2.6,3.2,r)));
  star*=mix(vec3(1.),uDaylight.rgb*vec3(1.,1.64,2.2),.75);
  return mix(sky,star*uDaylight.w,visibility*(1.-smoothstep(2.6,3.2,r)));
}

// The quiet lanes beyond the last bridges live on the sky, under all
// foreground geometry. Their phase wraps on a complete camera turn.
vec3 highCity(vec4 city,vec2 ndc) {
  vec3 col=city.rgb;
  if(uAbyss.x>.0){
    float band=1.-smoothstep(-.83,.56,ndc.y+.14*abs(ndc.x));
    float low=clamp(band+.4*uAbyss.w,0.,1.);
    float veil=(.4+.6*uAbyss.y)*low;
    vec3 floorLight=mix(vec3(.015,.028,.052),vec3(.034,.091,.114),city.a*.5);
    col=mix(col*vec3(.81,.985,1.04),floorLight,veil*.63);
    // Keep silhouettes legible behind the nearest decks and below the sun.
    col*=1.-.24*(1.-smoothstep(.26,1.1,length(ndc)));
  }
  if(uAbyss.z<.5||ndc.y<-.63||ndc.y>.44)return col;
  float az=atan(uCamFwd.x,-uCamFwd.z)+atan(ndc.x*uAspect*uTanHalfY);
  float level=ndc.y+.29*(uCamFwd.y+.35);
  for(int j=0;j<2;j++){
    float s=j==0?1.:-1.;
    float t=az*(j==0?4.:6.)*.15915494+s*uTime*.019+.25*s;
    float dx=fract(t)-.5;
    float y=level-.16*s-.14*sin(az*3.+s*1.77)-.04*cos(az*7.-s);
    float dy=abs(y)*315.;
    float head=abs(dx)*245.;
    float sharp=max(0.,1.-dy*.49)*max(0.,1.-head*.52);
    float wake=max(0.,1.-dy*.91)*max(0.,1.-head*.13)*step(.0,s*dx);
    float glint=1./(1.+dy*dy+head*head);
    col+=(j==0?vec3(.36,.86,.81):vec3(1.,.51,.19))*(sharp+.26*wake+.39*glint)*(.48+.52*city.a);
  }
  return col;
}
vec4 oldCity(vec2 ndc,vec2 q) {
  // Удалённая панорама следует за азимутом, крен даёт мягкий параллакс.
  float yaw=atan(uCamFwd.x, -uCamFwd.z)+0.68;
  float lift=clamp(-uCamFwd.y-.352,-.7,.7);
  float heading=yaw+atan(ndc.x*uAspect*uTanHalfY);
  vec2 xy=vec2(heading/3.14159265+.5,(1.0-vUv.y)*.86+.085+lift*.19);
  vec2 tintCoord=vec2(cos(heading),sin(heading));
  vec2 f=(tintCoord*3.1+vec2(0.,xy.y*7.0))+vec2(uTime*.004,0.);
  float clouds=smoke(f)*.54+smoke(f*2.03)*.26+smoke(f*4.18)*.14+smoke(f*9.19)*.06;
  vec2 plume=vec2(heading*3.1,xy.y*18.)+clouds*2.7;
  float stratus=.7*smoke(plume)+.3*smoke(plume*3.7);
  float fog=.43+clouds*.68+stratus*.5;
  vec3 zenith=vec3(.02,.031,.048);
  vec3 horizon=mix(vec3(.215,.255,.305),vec3(.314,.133,.105),uDysjunction);
  vec3 sky=mix(zenith,horizon,exp(-abs(xy.y-.47)*4.5))*fog;
  // Закатное зарево. При наличии светил на карте их диски рисуются в 3D.
  float d=length(q);
  vec3 rust=uDaylight.w<0.?vec3(.46,.065,.018):.46*uDaylight.rgb*uDaylight.rgb;
  sky+=rust*(.26+clouds*.71+stratus*.58)*exp(-d*3.1)*(uCity>1.5 ? 1. : .68);
  vec4 towers=texture(uPanorama,xy);
  vec3 haze=mix(vec3(.105,.142,.186),vec3(.14,.062,.047),uDysjunction)*clouds;
  float depth=exp(-abs(xy.y-.52)*7.);
  vec3 col=mix(sky,towers.rgb*.62+haze*(.31+depth),towers.a);
  col+=vec3(.058,.084,.101)*smoothstep(.27,.93,stratus)*depth;
  col+=mix(vec3(.024,.037,.045),rust*.085,uDysjunction)
       *smoothstep(.48,.95,xy.y)*fog;
  float grain=soot(gl_FragCoord.xy)-.5;
  col+=grain*.017;
  return vec4(col*(1.-smoothstep(.42,1.52,length(ndc))*.52),1.-towers.a);
}
void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  if(uWorkshopSky>.5 && uWorkshopSky<3.5) {
    float edge=1.-.55*smoothstep(.15,1.4,length(ndc));
    float grain=(soot(gl_FragCoord.xy)-.5)*.021;
    vec3 haze=vec3(.052,.073,.086);
    if(uWorkshopSky>1.5) {
      vec2 p=vec2(ndc.x*uAspect,ndc.y);
      float f=.57*smoke(3.*p+uTime*.021)+.31*smoke(7.21*p)+.12*smoke(19.2*p);
      haze=(uWorkshopSky>2.5?vec3(.367,.082,.041):vec3(.172,.225,.261))*(.5+.7*f);
    }
    outColor=vec4(haze*edge+grain,1.);
    return;
  }
  if (uCity > .5) {
    float yaw=atan(uCamFwd.x,-uCamFwd.z)+1.05-uSunAngle;
    float lift=clamp(-uCamFwd.y-.352,-.7,.7);
    vec2 q=vec2(ndc.x*uAspect+atan(sin(yaw),cos(yaw))*2.37,ndc.y-.56-lift*.56);
    vec4 city=uWorkshopSky>3.5 ? texture(uPanorama,vUv) : oldCity(ndc,q);
    if(uWorkshopSky<-.5) {outColor=city;return;}
    city.rgb=highCity(city,ndc);
    if(uCity>1.5) city.rgb=horizonSun(city.rgb,q,city.a);
    if(uAbyss.x>1.5){
      bool blood=uAbyss.x>2.5;
      vec2 hazeUv=vec2(atan(uCamFwd.x,-uCamFwd.z)+atan(ndc.x*uAspect*uTanHalfY),ndc.y+.35*uCamFwd.y);
      vec2 drift=vec2(sin(hazeUv.x)*4.2,cos(hazeUv.x)*2.1+hazeUv.y*3.1)+uTime*.007;
      float plume=.71*smoke(drift)+.29*smoke(2.17*drift);
      float bank=(.21+.53*plume+.15*uAbyss.y)*(1.-smoothstep(.0,.9,-ndc.y)*.66);
      vec3 tint=blood?vec3(1.12,.51,.42):vec3(.75,1.,1.);
      vec3 haze=blood?vec3(.39,.09,.055):vec3(.18,.28,.32);
      city.rgb=mix(city.rgb*tint,haze*(.49+.71*plume),bank);
    }
    outColor=vec4(city.rgb,1.);
    return;
  }
  vec3 dir = normalize(uCamFwd + uCamRight * (ndc.x * uAspect * uTanHalfY) + uCamUp * (ndc.y * uTanHalfY));
  float h = dir.y;
  // Настроение неба: 0=Комморраг (багровые сумерки), 1=Варп-прорыв, 2=Некрон (изумруд), 3=Аэльдари (золотисто-бирюзовое святилище)
  vec3 horiz = vec3(0.14, 0.052, 0.13);
  vec3 topC  = vec3(0.025, 0.015, 0.058);
  vec3 botC  = vec3(0.012, 0.024, 0.052);
  if (uMood > 2.5) {
    horiz = vec3(0.07, 0.12, 0.14); topC = vec3(0.02, 0.035, 0.065); botC = vec3(0.05, 0.035, 0.02);
  } else if (uMood > 1.5) {
    horiz = vec3(0.03, 0.13, 0.09); topC = vec3(0.015, 0.035, 0.032); botC = vec3(0.01, 0.022, 0.02);
  } else if (uMood > 0.5) {
    horiz = vec3(0.18, 0.03, 0.16); topC = vec3(0.04, 0.01, 0.07); botC = vec3(0.03, 0.005, 0.05);
  }
  vec3 col = h > 0.0 ? mix(horiz, topC, pow(max(h, 0.0001), 0.55)) : mix(horiz, botC, pow(max(-h, 0.0001), 0.6));
  float wave = sin(dir.x * 5.0 + dir.z * 4.0 + uTime * 0.08) * cos(dir.y * 7.0 - uTime * 0.05);
  col += (uMood > 1.5 ? vec3(0.02, 0.08, 0.07) : vec3(0.09, 0.016, 0.082)) * smoothstep(0.35, 1.0, wave) * (1.0 - abs(h) * 0.7);
  if (uDysjunction > 0.01) {
    float storm = sin(dir.x * 9.0 + uTime * 0.9) * sin(dir.z * 9.0 - uTime * 0.7);
    col = mix(col, col + vec3(0.34, 0.04, 0.36) * (0.5 + 0.5 * storm), uDysjunction);
  }
  float vig = smoothstep(0.58, 1.52, length(ndc));
  col *= (1.0 - vig * 0.38);
  outColor = vec4(col, 1.0);
}`;

export const ARCH_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec3 aCol;
layout(location = 3) in float aEm;
layout(location = 4) in float aMat;
layout(location = 5) in mat4 aInstance;
layout(location = 9) in vec4 aMark;
uniform bool uKitPass;
flat out vec4 vMark;
uniform float uTime;
uniform mat4 uViewProj;
uniform mat4 uModel;
out vec3 vWorldPos;
out vec3 vLocalPos;
flat out vec3 vCageCenter;
out vec3 vLocalNorm;
out vec3 vNorm;
out vec3 vCol;
out float vEm;
out float vMat;
void main() {
  vLocalPos = aPos;
  vLocalNorm = aNorm;
  mat4 model=uKitPass?aInstance:uModel;
  vMark=uKitPass?aMark:vec4(0.,0.,0.,-2.);
  vec4 wp = model * vec4(aPos, 1.0);
  vCageCenter=model[3].xyz+model[1].xyz*4.5;
  vWorldPos = wp.xyz;
  mat3 basis=mat3(model);
  vec3 axis2=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
  vNorm = normalize(basis * (aNorm/max(vec3(.0000001),axis2)));
  vCol = aCol;
  vEm = aEm;
  vMat = aMat;
  if(aMat>8.9&&aMat<9.1){
    // All vertices of one spark carry its phase in aEm, so its shape stays rigid.
    float life=fract(aEm+uTime*(.32+.19*fract(aEm*71.))+dot(uModel[3].xz,vec2(.11,.34)));
    float drift=sin(aEm*233.+uTime*4.+life*6.);
    wp.y+=life*(3.9+fract(113.*aEm)*2.64)*length(uModel[1].xyz);
    wp.xz+=life*vec2(1.11+drift*.91,cos(34.*aEm+life*3.)*.84);
    vEm=(1.-smoothstep(.44,1.,life))*(2.45+.84*drift);
    vCol*=1.-smoothstep(.63,1.,life);
    vMat=5.;
  }
  vWorldPos=wp.xyz;
  gl_Position = uViewProj * wp;
}`;

export const architectureShader = (cityLighting = "") => `#version 300 es
precision highp float;
#define ARCH_SURFACE
flat in vec4 vMark;
${cityLighting}
in vec3 vWorldPos;
in vec3 vLocalPos;
flat in vec3 vCageCenter;
in vec3 vNorm;
in vec3 vCol;
in float vEm;
in float vMat;
uniform vec3 uCamEye;
uniform float uTime;
uniform float uDysjunction;
uniform float uHighlight;
uniform float uCity;
out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

#ifdef CITY_SURFACE
// Half extents, editor grid step, district type (0 isolated, 1 ground, 2 airborne).
uniform vec4 uFloor;
const vec3 cityHaze=vec3(.115,.142,.174);
float cityDistance(vec3 p){
  vec2 extra=max(vec2(0.),abs(p.xz)-uFloor.xy);
  return length(extra)/max(1.,2.*max(uFloor.x,uFloor.y));
}
float districtCoverage(vec3 p){
  return 1.-smoothstep(1.02,1.65,cityDistance(p));
}
float districtFog(vec3 p,float distanceToEye){
  if(uEditor.z>.5)return 0.;
  float span=max(1.,2.*max(uFloor.x,uFloor.y));
  // Preserve a clear foreground at street level. A distant orbit changes the
  // start of the fog, so that zooming out never hides the playable area.
  float start=max(span*.09,uEditor.w*.53);
  float finish=max(span*.95,uEditor.w*1.72);
  float local=uEditor.y*.74*smoothstep(start,finish,distanceToEye);
  return mix(local,1.,smoothstep(.035,1.8,cityDistance(p)));
}
${KIT_FINISH}
${WORKSHOP_GROUND}
#endif
void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamEye - vWorldPos);
  #ifdef CITY_SURFACE
    if(uEditor.x>0.) {
      if(dot(vec4(vWorldPos,1.),uSection)>0.)discard;
      if(vMat>9.5&&uSurvey.y>.5) { outColor=workshopSurvey(vWorldPos.xz); return; }
      if(vMat>9.5) {
        float coverage=uFloor.w>.5?districtCoverage(vWorldPos):1.;
        outColor=vec4(workshopFloor(vWorldPos,V),coverage);
        return;
      }
      if(dot(N,V)<0.) N=-N;
      if(vMark.w>=0.) {outColor=forgedKit(N,V);return;}
      if(vMat>=7.99 && vMat<8.51) {outColor=skylineFacade(N,V);return;}
    }
  #endif
  vec3 L1 = normalize(vec3(-0.42, 0.85, 0.34)); // тёплый свет Ильмеа
  vec3 L2 = normalize(vec3( 0.58, -0.22, -0.78)); // нефритовый контровой свет Паутины
  float NdotL1 = max(0.0, dot(N, L1));
  float NdotL2 = max(0.0, dot(N, L2));
  float NdotV  = max(0.0, dot(N, V));
  float fres   = pow(1.0 - NdotV, 2.6);
  float hemi   = 0.5 + 0.5 * N.y;

  vec3 H1 = normalize(L1 + V);
  float spec1 = pow(max(0.0, dot(N, H1)), 30.0);
  vec3 H2 = normalize(L2 + V);
  float spec2 = pow(max(0.0, dot(N, H2)), 20.0);

  vec3 baseCol = vCol;
  vec3 emissive = vec3(0.0);
  float alpha = 1.0;

  if (vMat < 0.5) {
    // 0: Обсидиановый шпиль со светящимися готическими окнами-бойницами цвета фракции!
    float bands = 0.5 + 0.5 * sin(vLocalPos.y * 2.2);
    baseCol = mix(vec3(0.075, 0.068, 0.13), vec3(0.14, 0.12, 0.22), bands);
    float ang = atan(vLocalPos.z, vLocalPos.x) * 3.8;
    vec2 cell = floor(vec2(ang * 2.5, vLocalPos.y * 1.15));
    vec2 f = fract(vec2(ang * 2.5, vLocalPos.y * 1.15));
    float lit = step(0.56, hash21(cell));
    float slit = smoothstep(0.30, 0.42, f.x) * (1.0 - smoothstep(0.58, 0.70, f.x))
               * smoothstep(0.16, 0.26, f.y) * (1.0 - smoothstep(0.76, 0.88, f.y));
    float sideMask = 1.0 - smoothstep(0.55, 0.85, abs(N.y));
    float seam = exp(-abs(fract(ang * 0.5) - 0.5) * 36.0) * 0.28;
    emissive = vCol * (lit * slit * 1.45 + seam) * sideMask;
    baseCol += vec3(0.28, 0.18, 0.34) * fres * 0.65;
  } else if (vMat < 1.5) {
    // 1: Полированный обсидиан / оружейный металл / тёмная бронза / цепи
    baseCol = vCol * (0.85 + 0.35 * fres);
    emissive = vCol * vEm;
  } else if (vMat < 2.5) {
    // 2: Кость / скала / живая плоть
    spec1 *= 0.28; spec2 *= 0.22;
    emissive = vCol * vEm;
  } else if (vMat < 3.5) {
    // 3: Руины / трущобы с тёплыми огнями кузниц и пожаров
    vec2 rCell = floor(vWorldPos.xz * 0.85 + vec2(vWorldPos.y * 0.7));
    float h = hash21(rCell);
    vec2 rf = fract(vWorldPos.xz * 0.85 + vec2(vWorldPos.y * 0.7)) - 0.5;
    float ember = step(0.74, h) * exp(-dot(rf, rf) * 26.0);
    emissive = mix(vec3(1.0, 0.55, 0.18), vec3(0.50, 0.96, 0.35), step(0.90, h)) * ember * 1.35;
  } else if (vMat < 4.5) {
    // 4: Хрустальное стекло арен и амниочанов
    baseCol = vec3(0.32, 0.88, 0.96);
    emissive = vec3(0.16, 0.65, 0.78) * (0.45 + fres * 1.25);
    alpha = 0.58;
  } else if (vMat > 7.72 && vMat < 7.78) {
    // Reflected heat on the inside faces of the stellar containment cage.
    vec3 local=vLocalPos-vec3(0.,4.5,0.);
    vec3 inward=normalize(vCageCenter-vWorldPos);
    float glow=max(0.,dot(inward,N));
    float arc=atan(local.z,local.x)*30.55775;
    float radial=length(local.xz);
    float wear=.5;
    #ifdef CITY_SURFACE
      vec2 grain=vec2(local.y*23.+radial*11.,arc*3.1);
      wear=mix(workshopStone(grain),.5,smoothstep(.35,1.3,length(fwidth(grain))));
    #endif
    float trim=(1.-smoothstep(.017,.036+fwidth(arc),abs(fract(arc)-.5)))*(1.-smoothstep(.17,.48,fwidth(arc)));
    baseCol=vCol*(.73+.54*wear+.33*fres);
    emissive=vec3(.87,.187,.041)*(.025+.39*glow+.092*fres+.065*wear);
    emissive+=vCol*trim*.58;
  } else if (vMat > 5.5) {
    float t = uTime*.65;
    float flow = sin(vWorldPos.x*3.1-vWorldPos.z*5.+t) * cos(vWorldPos.z*2.7-t*.76);
    float eddy = sin(vWorldPos.y*9.+vWorldPos.x+flow*2.+t);
    baseCol = vCol * (.25 + .16*flow);
    emissive = vCol * (.38 + .18*eddy + .22*flow) + vec3(.14,.16,.17)*smoothstep(.76,1.,flow);
  } else {
    // 5: Чистое сияние (энерго-полосы, кристаллы, тонкие виадуки и маршруты)
    emissive = vCol * max(0.22, vEm);
    baseCol = vCol * 0.42;
  }

  vec3 amb = mix(vec3(0.16, 0.08, 0.24), vec3(0.55, 0.44, 0.76), hemi) * 0.65;
  vec3 diff = vec3(1.0, 0.76, 0.56) * NdotL1 * 1.15 + vec3(0.15, 0.96, 0.78) * NdotL2 * 0.62;
  vec3 specCol = vec3(1.0, 0.78, 0.58) * spec1 * 0.65 + vec3(0.24, 0.96, 0.82) * spec2 * 0.42;
  vec3 col = baseCol * (amb + diff) + specCol + emissive;
  // Сумеречный обсидиановый блеск по краю силуэта
  if(uCity>.5){
    vec3 fill=vec3(.092,.127,.167)*(.65+hemi);
    vec3 key=vec3(.83,.88,.93)*NdotL1+vec3(.41,.19,.09)*NdotL2;
    #ifdef CITY_SURFACE
      if(uEditor.x>0.){
        // Палитра мастерской задаёт уже готовые материалы. Кирпичная
        // кладка и древесина не должны мерцать огнями городских руин.
        float ink=workshopStone(vWorldPos.xz*4.3+vWorldPos.y*vec2(.73,3.8));
        float scuff=workshopStone(vWorldPos.xz*19.+vWorldPos.y*vec2(2.5,16.));
        float patina=.82+.17*ink+.16*scuff;
        if(vMat<3.5) {
          baseCol=vCol*patina;
          emissive=vCol*vEm;
          if(vMat>2.5) baseCol*=.84+.24*workshopStone(vWorldPos.xy*.71+vWorldPos.z);
        } else if(vMat<4.5){
          baseCol=vCol*.68;
          emissive=vCol*(.13+.5*fres);
          alpha=.78;
        }
        float cool=max(dot(N,normalize(vec3(.71,.32,.49))),0.);
        fill+=vec3(.201,.22,.257)*(.52+.49*hemi);
        key+=vec3(.42,.381,.29)*cool;
      }
    #endif
    col=baseCol*(fill+key)+vec3(.3,.35,.37)*spec1+vec3(.28,.136,.07)*spec2;
    col+=mix(vec3(.11,.061,.041),vec3(.085,.126,.159),hemi)*fres;
    col+=.79*emissive;
    #ifdef CITY_SURFACE
      if (uCityLights>.5) col=cityLight(vWorldPos,N,V,.49,.8,col-.79*emissive,.79*emissive);
    #endif
  } else {
    col += mix(vec3(0.42, 0.18, 0.58), vec3(0.16, 0.88, 0.74), hemi) * fres * 0.28;
  }
  if (uDysjunction > 0.02) {
    float flash = 0.5 + 0.5 * sin(uTime * 8.5 + vWorldPos.y * 0.18);
    vec3 flare=uCity>.5?vec3(.65,.12,.064):vec3(.65,.12,.82);
    col += flare * uDysjunction * (0.14 + 0.22 * flash) * (0.4 + fres);
  }
  if (uHighlight > 0.01) {
    col += vec3(0.91, 0.64, 0.34) * uHighlight * (0.28 + fres * 0.65);
  } else if (uHighlight < -0.01) {
    float dim = clamp(1.0 + uHighlight, 0.20, 1.0);
    col *= dim;
    alpha *= mix(0.28, 0.88, dim);
  }
  // Тёмная окалина на металле мостов и отражение тусклых светил.
  vec3 metalTint=uCity>.5 ? vec3(.92,.983,1.04) : vec3(1.,.945,.84);
  col = mix(vec3(dot(col, vec3(.24,.62,.14))) * metalTint, col, .53);
  #ifdef CITY_SURFACE
    if(uEditor.x>0.) col*=1.08;
  #endif
  // Сумеречный экспоненциальный туман Комморрага (FogExp2 density=0.0028)
  float dist = length(uCamEye - vWorldPos);
  float fogF = min(.92,1.0 - exp(-pow(dist * 0.0028, 2.0)));
  #ifdef CITY_SURFACE
    if(uEditor.x>0.&&uFloor.w>.5)alpha*=districtCoverage(vWorldPos);
    if(uEditor.x>0.) fogF=uFloor.w>.5?districtFog(vWorldPos,dist):uEditor.z>.5?0.:uEditor.y*smoothstep(.4,1.9,dist/max(1.,uEditor.w))*.74;
  #endif
  vec3 fogCol = mix(vec3(0.048, 0.024, 0.095), vec3(0.14, 0.028, 0.18), uDysjunction * 0.55);
  if (uCity>.5) fogCol=vec3(.115,.142,.174);
  col = mix(col, fogCol, fogF);
  outColor = vec4(col, alpha);
}`;

export const ARCH_FS = architectureShader();
export const FX_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUv;
uniform mat4 uViewProj;
uniform mat4 uModel;
out vec3 vLocalPos;
out vec3 vWorldPos;
out vec3 vNorm;
out vec2 vUv;
void main() {
  vLocalPos = aPos;
  vUv = aUv;
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNorm = normalize(mat3(uModel) * aNorm);
  gl_Position = uViewProj * wp;
}`;

export const FX_FS = `#version 300 es
precision highp float;
in vec3 vLocalPos;
in vec3 vWorldPos;
in vec3 vNorm;
in vec2 vUv;
uniform vec3 uCamEye;
uniform vec3 uTint;
uniform float uCity;
uniform float uTime;
uniform float uDysjunction;
uniform mat4 uModel;
uniform vec4 uSection;
uniform float uKind; // 0=IlmaeaSun, 1=WebwayPortal, 2=KhainesSeal, 3=AelindrachVoid, 4=AcidPool, 5=RingOverlay
out vec4 outColor;

${PHOTOSPHERE}
float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise3(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
        mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
        mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm3(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise3(p); p = p * 2.05 + vec3(0.4, -0.3, 0.2); a *= 0.5; }
  return v;
}

void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamEye - vWorldPos);
  if(dot(vec4(vWorldPos,1.),uSection)>0.)discard;
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(max(1.0 - ndv, 0.0001), 2.35);

  if (uKind < 0.5) {
    outColor=vec4(photosphere(normalize(vLocalPos),ndv,uTint),1.);
  } else if (uKind < 1.5) {
    // 1: Портал Паутины (изумрудно-бирюзовый вихрь)
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float a = atan(p.y, p.x + 0.0001);
    float swirl = sin(a * 5.0 - r * 11.0 + uTime * 2.6) * 0.5 + 0.5;
    float rings = sin(r * 16.0 - uTime * 3.8) * 0.5 + 0.5;
    float edge = 1.0 - smoothstep(0.78, 1.0, r);
    float rim = smoothstep(0.6, 0.92, r) * edge;
    vec3 baseCol = mix(vec3(.17,.37,.4), vec3(.69,.14,.08), uDysjunction * 0.65);
    vec3 col = baseCol * (0.25 + 0.6 * swirl * rings) + vec3(0.47, 0.71, 0.76) * rim * .86;
    if(uCity>.5) col*=vec3(.75,.56,.58);
    outColor = vec4(clamp(col * 1.2, 0.0, 2.0), clamp(edge * (0.52 + 0.48 * swirl), 0.0, 1.0));
  } else if (uKind < 2.5) {
    // 2: Врата Кхейна / Пропасть Дисъюнкции (трещины Варпа)
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float c1 = exp(-abs(p.x + sin(p.y * 5.5 + uTime * 0.8) * 0.14) * 14.0);
    float c2 = exp(-abs(p.y - p.x * 0.65 + cos(p.x * 7.0 - uTime) * 0.1) * 18.0);
    float cracks = clamp(c1 + c2 * 0.85, 0.0, 1.0);
    float pulse = 0.65 + 0.35 * sin(uTime * (2.5 + uDysjunction * 7.0) - r * 6.0);
    float mask = 1.0 - smoothstep(0.82, 1.0, r);
    vec3 warpGlow = mix(vec3(0.79, 0.11, 0.062), vec3(0.83, 0.27, 0.39), uDysjunction);
    vec3 col = mix(vec3(0.05, 0.01, 0.08), warpGlow * (1.2 + uDysjunction * 1.4), cracks * pulse);
    vec3 bolt=uCity>.5 ? vec3(.69,.31,.14) : vec3(1.,.72,.98);
    col += bolt * (cracks * cracks * cracks) * (0.9 + uDysjunction * 1.3);
    col += warpGlow * (0.20 + uDysjunction * 0.45) * max(1.0 - r, 0.0);
    outColor = vec4(clamp(col, 0.0, 2.2), clamp(mask * (0.85 + cracks * 0.15), 0.0, 1.0));
  } else if (uKind < 3.5) {
    // 3: Элиндрах (бессветная сфера живых теней)
    float wave = sin(vLocalPos.y * 3.5 + uTime * 2.2) * cos(vLocalPos.x * 3.1 - uTime * 1.7);
    float tendril = smoothstep(0.1, 0.9, fresnel + wave * 0.18);
    vec3 rimPurple = mix(vec3(0.27, 0.2, 0.38), vec3(0.74, 0.22, 0.31), uDysjunction * 0.5);
    vec3 col = mix(vec3(0.01, 0.004, 0.025), rimPurple * 1.5, tendril * fresnel);
    outColor = vec4(clamp(col, 0.0, 2.0), 1.0);
  } else if (uKind < 4.5) {
    // 4: Мутагенная кислота Костяных Ям и Анатомической Оперы
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float ripple = sin(r * 12.0 - uTime * 2.5) * 0.5 + 0.5;
    float bubble = sin(p.x * 14.0 + uTime * 1.8) * cos(p.y * 14.0 - uTime * 1.3) * 0.5 + 0.5;
    vec3 col = mix(uTint,vec3(.25,.38,.28),.87) * (0.55 + 0.65 * ripple + 0.35 * bubble);
    outColor = vec4(clamp(col * 1.15, 0.0, 2.0), clamp((1.0 - smoothstep(0.85, 1.0, r)) * 0.92, 0.0, 1.0));
  } else if (uKind > 5.5) {
    // March through an ellipsoid in object space. Its entry surface stays depth
    // tested against the building. A sightline intersects the volume only once.
    vec3 extent=vec3(uModel[0].x,uModel[1].y,uModel[2].z);
    vec3 ray=normalize((vWorldPos-uCamEye)/extent);
    float chord=-2.*dot(ray,vLocalPos);
    if(chord<=.001) discard;
    float phase=uTint.x;
    float t=uTime*(1.94+uTint.y*.28)+phase*17.;
    float range=length(vWorldPos-uCamEye)/extent.x;
    int steps=range<24.?32:(range<48.?21:10);
    float ds=chord/float(steps);
    vec3 pos=vLocalPos+ray*ds*(.469+.062*hash3(vec3(floor(gl_FragCoord.xy),1.)));
    vec3 radiance=vec3(0.);
    float trans=1.;
    for(int i=0;i<32;i++){
      if(i>=steps||trans<.025)break;
      vec3 u=pos; pos+=ray*ds;
      float y=(u.y+.79)*.56;
      if(y<-.025)continue;
      float fade=(1.-smoothstep(.73,1.,dot(u,u)))*smoothstep(-.025,.028,y);
      vec2 p=u.xz-vec2(.59,-.34)*y*y;
      vec3 flow=vec3(p.x*4.6,y*6.4-t,p.y*4.6)+vec3(phase,0.,phase*.2);
      float n=noise3(flow);
      p+=(.08+.76*y)*(vec2(n,noise3(flow.yzx+3.1))-.5)*.92;
      vec3 sw=vec3(p.x*10.,y*11.7-t*2.15,p.y*10.);
      float fold=noise3(sw+2.*n);
      float billow=.42*n+.39*fold+.19*noise3(sw*2.54+n);
      // Three tongues rise at different speeds, then bend into a single plume.
      float body=length(p);
      float filaments=min(body,min(length(p+vec2(.29,-.13))+.115,length(p-vec2(.28,.11))+.085));
      float heat=.245+1.16*(billow-.487)-filaments*.86-y*.735;
      heat+=.056*sin(37.*y+15.*fold-t*6.);
      float glow=smoothstep(.01,.136,heat);
      float soot=smoothstep(.095,.55,billow-.61*body+.086*y)
          *smoothstep(.12,.49,y)*(1.-smoothstep(.63,1.,y));
      vec3 coal=mix(vec3(.52,.037,.002),vec3(1.43,.34,.023),smoothstep(.04,.137,heat));
      coal=mix(coal,vec3(2.28,1.57,.685),smoothstep(.121,.308,heat));
      vec3 smoke=mix(vec3(.012,.009,.012),vec3(.187,.164,.149),billow);
      smoke+=vec3(.37,.064,.006)*exp(-7.*max(0.,y-.11))*(.36+fold);
      float opacity=1.-exp(-ds*fade*(glow*5.52+soot*2.51));
      radiance+=trans*opacity*mix(smoke,coal,glow);
      trans*=1.-opacity;
    }
    if(trans>.996) discard;
    if(uTint.z>.5)radiance=radiance.bgr;
    outColor=vec4(radiance/(1.-trans),1.-trans);
  } else {
    // 5: Кольцо зоны фракции / кольцо выделения
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float width = max(.01, fwidth(r)*.75);
    float band = 1.-smoothstep(.0,width*1.65,abs(r-.87));
    float mark = smoothstep(.83,.88,cos(atan(p.y,p.x)*16.));
    band += mark*(1.-smoothstep(.016,width+.024,abs(r-.95)));
    if (band < 0.02) discard;
    float a = uCity>.5 ? .56 : uDysjunction > .5 ? .88 : .42;
    outColor = vec4(uTint, band * a);
  }
}`;

export const PARTICLE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aCol;
layout(location = 2) in float aSize;
uniform mat4 uViewProj;
uniform float uDpr;
out vec3 vCol;
void main() {
  vCol = aCol;
  vec4 clip = uViewProj * vec4(aPos, 1.0);
  gl_Position = clip;
  float persp = clamp(72.0 / max(8.0, clip.w), 0.55, 3.6);
  gl_PointSize = aSize * persp * uDpr;
}`;

export const PARTICLE_FS = `#version 300 es
precision highp float;
in vec3 vCol;
out vec4 outColor;
void main() {
  vec2 c = (gl_PointCoord - 0.5) * 2.0;
  float d = length(c);
  if (d > 1.0) discard;
  float g = pow(1.0 - d, 2.0);
  float core = exp(-d * d * 7.5);
  outColor = vec4(mix(vCol, vec3(1.0), core * 0.45), clamp(g * 0.85 + core * 0.5, 0.0, 1.0));
}`;

export const BOLT_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uViewProj;
void main() { gl_Position = uViewProj * vec4(aPos, 1.0); }`;

export const BOLT_FS = `#version 300 es
precision highp float;
uniform float uAlpha;
out vec4 outColor;
void main() { outColor = vec4(0.97, 0.58, 0.42, uAlpha); }`;

export const BLOOM_EXTRACT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSceneTex;
out vec4 outColor;
void main() {
  vec3 c = texture(uSceneTex, vUv).rgb;
  float br = max(c.r, max(c.g, c.b));
  float knee = 0.20, thresh = 0.44;
  float soft = clamp(br - thresh + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 1e-4);
  float contrib = max(soft, br - thresh) / max(br, 1e-4);
  outColor = vec4(c * max(0.0, contrib), 1.0);
}`;

export const BLOOM_BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 outColor;
void main() {
  vec3 acc = texture(uTex, vUv).rgb * 0.227027;
  acc += (texture(uTex, vUv + uDir * 1.384615).rgb + texture(uTex, vUv - uDir * 1.384615).rgb) * 0.316216;
  acc += (texture(uTex, vUv + uDir * 3.230769).rgb + texture(uTex, vUv - uDir * 3.230769).rgb) * 0.070270;
  outColor = vec4(acc, 1.0);
}`;

export const BLOOM_COMP_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform float uStrength;
uniform float uCityGrade;
${DISTRICT_GRADE}
out vec4 outColor;
void main() {
  vec3 base = texture(uSceneTex, vUv).rgb;
  vec3 glow = texture(uBloomTex, vUv).rgb * uStrength;
  vec3 col = base + glow * (1.0 - base * 0.44);
  if(uProfile.x>.5) col=exposedStreet(base,glow);
  else if (uCityGrade > .5) {
    // Собираем отражения в холодную сталь, сохраняем медные огни.
    float luma = dot(col,vec3(.24,.64,.12));
    float fire = smoothstep(.06,.32,col.r-max(col.b,col.g));
    vec3 steel = vec3(.89,.983,1.06)*luma;
    col = mix(steel,col,.52+.37*fire);
    col = max(col-.022,vec3(0.))*1.07;
  }
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export function compileProg(gl, vsSrc, fsSrc) {
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s) || "Diorama shader error";
      gl.deleteShader(s);
      throw new Error(log);
    }
    return s;
  };
  const vs = mk(gl.VERTEX_SHADER, vsSrc);
  const fs = mk(gl.FRAGMENT_SHADER, fsSrc);
  const p = gl.createProgram();
  gl.attachShader(p, vs); gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(p) || "Diorama link error";
    gl.deleteProgram(p);
    throw new Error(log);
  }
  return p;
}

export function buildUnitSphereUv(lat = 18, lon = 28) {
  const verts = [], idx = [];
  for (let i = 0; i <= lat; i++) {
    const v = i / lat, phi = v * Math.PI;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    for (let j = 0; j <= lon; j++) {
      const u = j / lon, th = u * Math.PI * 2;
      const nx = sp * Math.cos(th), ny = cp, nz = sp * Math.sin(th);
      verts.push(nx, ny, nz, nx, ny, nz, u, v);
    }
  }
  const stride = lon + 1;
  for (let i = 0; i < lat; i++) {
    for (let j = 0; j < lon; j++) {
      const a = i * stride + j, b = a + stride;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return { vertices: new Float32Array(verts), indices: new Uint16Array(idx) };
}

export function buildUnitQuadUv() {
  return {
    vertices: new Float32Array([
      -1, -1, 0,  0, 0, 1,  0, 0,
       1, -1, 0,  0, 0, 1,  1, 0,
       1,  1, 0,  0, 0, 1,  1, 1,
      -1,  1, 0,  0, 0, 1,  0, 1
    ]),
    indices: new Uint16Array([0, 1, 2, 0, 2, 3])
  };
}
