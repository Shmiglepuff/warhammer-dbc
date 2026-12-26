// Одна бесшовная карта на весь набор. В R — окалина, G — тонкие
// царапины, BA — уклоны рельефа. MIP-уровни исключают рябь на плане.
export function forgePixels() {
  const size=256,mask=size-1,heights=new Float32Array(size*size);
  const bytes=new Uint8Array(4*size*size);
  let seed=21753;
  const rand=()=> (seed=Math.imul(seed,48271)>>>0)/4294967296;
  for(let n=4;n<=size;n*=2) {
    const grid=Float32Array.from({length:n*n},rand);
    const weight=.52*Math.pow(4/n,.51);
    for(let y=0;y<size;y++) {
      const t=y*n/size,j=t|0,v=(t-j)**2*(3-2*(t-j));
      const row=j*n,next=((j+1)%n)*n;
      for(let x=0;x<size;x++) {
        const s=x*n/size,i=s|0,u=(s-i)**2*(3-2*(s-i)),k=(i+1)%n;
        const a=grid[row+i]*(1-u)+grid[row+k]*u;
        const b=grid[next+i]*(1-u)+grid[next+k]*u;
        heights[y*size+x]+=weight*((1-v)*a+v*b-.5);
      }
    }
  }
  for(let i=0;i<650;i++){
    const x=rand()*size,y=rand()*size,len=2+rand()**3*44;
    const a=rand()*.16+(i%4?0:rand()*Math.PI);
    const c=Math.cos(a),s=Math.sin(a);
    for(let p=0;p<len;p++){
      const index=((y+p*s)&mask)*size+((x+p*c)&mask);
      const gouge=Math.sin(p/len*Math.PI)*(.5+rand()*.5);
      heights[index]-=gouge*.125;
      bytes[index*4+1]=Math.round(255*gouge);
    }
  }
  const pack=v=>Math.round(Math.max(0,Math.min(1,.5+v))*255);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const p=y*size+x;
    bytes[p*4]=pack(heights[p]);
    bytes[p*4+2]=pack(1.9*(heights[y*size+((x-1)&mask)]-heights[y*size+((x+1)&mask)]));
    bytes[p*4+3]=pack(1.9*(heights[((y-1)&mask)*size+x]-heights[((y+1)&mask)*size+x]));
  }
  return bytes;
}

export function createWorkshopFinish(gl){
  const texture=gl.createTexture();
  gl.activeTexture(gl.TEXTURE7);
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,forgePixels());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  const ext=gl.getExtension("EXT_texture_filter_anisotropic");
  if(ext) gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.activeTexture(gl.TEXTURE0);
  return texture;
}

import { SURFACE_PRINTS } from "./workshop-weather.mjs";

export const KIT_FINISH=`
uniform sampler2D uForge;
in vec3 vLocalNorm;
${SURFACE_PRINTS}

// Нормаль из градиента высоты в пространстве поверхности. Форму
// не привязываем к миру: царапины следуют за поворотом и масштабом.
vec3 brushedNormal(vec3 N,vec2 uv,vec2 slope){
  vec3 dx=dFdx(vWorldPos),dy=dFdy(vWorldPos);
  vec2 u=dFdx(uv),v=dFdy(uv);
  vec3 tx=dx*v.y-dy*u.y;
  vec3 ty=dy*u.x-dx*v.x;
  vec2 mag=inversesqrt(max(vec2(dot(tx,tx),dot(ty,ty)),vec2(1e-16)));
  float orient=sign(u.x*v.y-u.y*v.x);
  return normalize(N+orient*(tx*(mag.x*slope.x)+ty*(mag.y*slope.y)));
}

// The outer district uses tapered face coordinates from workshop-fringe.
// Resolve fluting and illuminated tiers only while they cover a pixel.
vec4 skylineFacade(vec3 N,vec3 V){
  float side=abs(2.*(vMat-8.)-.5)*2.;
  float y=fract(vEm)/.95, seed=floor(vEm+.0001);
  vec2 uv=vec2(side,y*(5.+mod(seed,3.)));
  vec2 aa=clamp(fwidth(uv),.002,.7);
  float detail=1.-smoothstep(.25,.68,max(aa.x,aa.y));
  float flute=smoothstep(.57,.84,side)-smoothstep(.86,1.,side);
  float y0=fract(uv.y);
  float shoulder=smoothstep(.55,.93,y0);
  float cut=side+.7*shoulder;
  float niche=detail*(1.-smoothstep(.56-aa.x,.56+aa.x,cut))*smoothstep(.09,.24,y0);
  float light=detail*(1.-smoothstep(.18-aa.x,.18+aa.x,cut))*
              smoothstep(.18,.28+aa.y,y0)*(1.-smoothstep(.71,.81+aa.y,y0));
  float row=hash21(vec2(seed,floor(uv.y)));
  float band=detail*(1.-smoothstep(.015,.058+aa.y,abs(y0-.09)));
  float fres=pow(1.-clamp(dot(N,V),0.,1.),3.);
  vec3 base=vCol*(.65+.42*y+.66*flute-.43*niche);
  vec3 lit=base*(vec3(.39,.46,.54)+vec3(.71,.65,.53)*max(0.,dot(N,normalize(vec3(-.57,.79,.51)))));
  lit+=vec3(.125,.081,.045)*band+vec3(.079,.111,.154)*fres*(.35+.65*flute);
  vec3 panes=mix(vec3(.92,.418,.146),vec3(.29,.62,.65),step(5.5,seed));
  lit+=panes*light*smoothstep(.25,.71,row)*step(.5,seed)*(.45+.42*row);
  float fog=districtFog(vWorldPos,length(uCamEye-vWorldPos));
  return vec4(mix(lit,cityHaze,min(.87,.094+fog*.91)),1.);
}

vec4 forgedKit(vec3 N,vec3 V){
  vec3 a=abs(vLocalNorm);
  vec2 uv=a.y>max(a.x,a.z)?vLocalPos.xz:a.x>a.z?vLocalPos.zy:vLocalPos.xy;
  float px=max(length(dFdx(uv)),length(dFdy(uv)));
  float nearDetail=1.-smoothstep(.049,.21,px);
  float micro=1.-smoothstep(.009,.058,px);
  vec4 coat=texture(uForge,uv*.176+vec2(.13,.41));
  vec4 grain=texture(uForge,uv*.76);
  vec4 polish=texture(uForge,uv.yx*vec2(.17,1.63));
  float mottling=clamp(.65*coat.r+.35*grain.r,0.,1.);
  float scratch=grain.g*.76+polish.g*.54;
  float metal=1.-step(1.5,vMat);
  float bronze=metal*smoothstep(.04,.137,vCol.r-vCol.b);
  float cloth=step(2.21,vMat)*(1.-step(2.44,vMat));
  float ivory=(1.-cloth)*step(1.5,vMat)*(1.-step(2.5,vMat));
  float etched=smoothstep(.043,.184,abs(vCol.r-vCol.b))*metal;
  float stone=step(2.5,vMat)*(1.-step(3.5,vMat));
  float wood=stone*smoothstep(.025,.092,vCol.r-vCol.b);
  stone-=wood;
  float glass=step(3.5,vMat)*(1.-step(4.5,vMat));
  float light=step(4.5,vMat);
  // Стыки плит, заклёпки и плоская фаска с физической шириной.
  vec2 wh=mix(vec2(1.16,.52),vec2(.74,1.78),metal);
  wh=mix(wh,vec2(.283,2.1),wood);
  vec2 plate=uv/wh;
  plate.x+=.5*mod(floor(plate.y),2.)*stone;
  vec2 cell=fract(plate)-.5;
  vec2 sides=(.5-abs(cell))*wh;
  float margin=min(sides.x,sides.y);
  float seamWidth=mix(.012,.006,metal);
  // Smooth metalwork has continuous cast surfaces. Reserve plate seams for
  // large flat panels, leaving small bronze and enamel fittings unbroken.
  float curve=length(fwidth(vLocalNorm))/max(.001,px);
  float sheet=(1.-smoothstep(.11,.74,curve))*(1.-.86*etched);
  float panel=(metal*.73*sheet+stone+wood)*nearDetail;
  float aa=max(.001,px*.62);
  float groove=(1.-smoothstep(seamWidth-aa,seamWidth+aa,margin))*panel;
  float raised=(1.-smoothstep(.004,.012+aa,abs(margin-.022)))*panel;
  float pin=length(sides-vec2(.052));
  float stud=(1.-smoothstep(.009,.015+aa,pin))*micro*metal*sheet;
  vec2 bevel=(sides.x<sides.y?vec2(sign(cell.x),0.):vec2(0.,sign(cell.y)))*raised;
  float rough=mix(.83,.37,metal)+.29*(.58-mottling);
  rough-=.22*ivory+.07*bronze;
  // Broad stone veins and vertical fibres are separate from metal scratches.
  float rain=texture(uForge,uv*vec2(.73,.092)+coat.r*.06).r;
  float seam=abs(mottling-.44+(rain-.5)*.49);
  float vein=(1.-smoothstep(.007,.032+aa,seam))*nearDetail;
  float weave=micro*cloth*sin(uv.y*315.)*sin(uv.x*211.);
  float dust=clamp(N.y*.62+.43-mottling*.65,0.,1.);
  float tarnish=1.-smoothstep(.20,.42,mottling);
  rough=clamp(rough+dust*.13-.21*glass-stud*.21-scratch*.11,.18,.96);
  // Чем меньше геометрия на экране, тем шире отражение и слабее микрорельеф.
  float variance=dot(fwidth(N),fwidth(N));
  rough=min(.98,sqrt(rough*rough+min(.19,variance*.24)+.071*(1.-nearDetail)));
  vec2 slope=(grain.ba-.5)*(.21+.26*stone)+(coat.ba-.5)*.24;
  slope+=(polish.ab-.5)*vec2(.052,.15)*metal;
  N=brushedNormal(N,uv,slope*nearDetail+bevel*.39);
  vec3 color=vCol*(.47+1.04*mottling);
  color*=1.-groove*.63+raised*.32+stud*.98;
  color*=1.+(.5-hash21(floor(plate)))*.21*panel;
  color*=1.+wood*(polish.r-.5)*.77+stone*((rain-.5)*.42+vein*.23);
  color*=1.+ivory*(.12-.33*vein)+cloth*(.18+.13*weave);
  color*=1.-metal*.23*smoothstep(.56,.76,rain)*(1.-abs(N.y));
  vec3 oxide=mix(vec3(.215,.096,.043),vec3(.043,.185,.153),bronze);
  color=mix(color,oxide,tarnish*metal*.78);
  color=mix(color,vec3(.287,.241,.182),dust*.22);
  color+=vec3(.115,.108,.103)*scratch*metal;
  vec3 emission=vCol*max(.0,vEm);
  if(light<.5&&glass<.5){
    float paving=smoothstep(.71,.97,N.y)*max(stone,metal);
    streetWeather(vWorldPos,V,N,color,rough,metal,emission,paving);
  }
  vec3 L=normalize(vec3(-.57,.79,.51));
  vec3 R=reflect(-V,N);
  float viewCos=clamp(dot(N,V),0.,1.);
  float edge=pow(1.-viewCos,3.8);
  float sky=max(N.y,0.);
  float key=clamp(dot(N,L),0.,1.);
  float kick=max(dot(N,normalize(vec3(.65,.35,-.84))),0.);
  vec3 shine=mix(vec3(.69,.828,.99),vec3(.97,.574,.241),bronze);
  vec3 fill=vec3(.203,.244,.301)+sky*vec3(.122,.141,.184);
  vec3 lit=color*(fill+vec3(.953,.886,.771)*key+vec3(.483,.293,.177)*kick);
  float reflection=pow(max(0.,dot(R,L)),mix(118.,5.,rough*rough));
  float rim=pow(max(0.,dot(R,normalize(vec3(.78,.28,-.85)))),mix(70.,3.,rough));
  float strip=exp(-abs(R.y-.12)*mix(28.,5.,rough));
  float weight=.06+.68*metal+.47*glass;
  lit+=shine*(reflection*.465+strip*.129+edge*.211+stud*.22)*weight*(1.12-rough*.6);
  lit+=vec3(.74,.363,.16)*(rim*.33+edge*kick*.19)*weight;
  lit+=shine*raised*metal*.079;
  // Satin grazes the folds. A cool secondary reflection traces chased edges.
  lit+=cloth*color*edge*.79;
  lit+=vec3(.069,.085,.112)*metal*(.33+.67*nearDetail)*pow(1.-viewCos,2.4);
  lit+=vec3(.116,.08,.048)*ivory*pow(1.-key,2.)*(.46+.54*mottling);
  // Низ стен поглощает свет, высокие участки ловят голубой просвет неба.
  lit*=mix(.72,1.,smoothstep(.005,.46,vLocalPos.y));
  if(light>.5){
    float flicker=.95+.05*sin(uTime*2.15+vWorldPos.x*1.35);
    emission*=flicker*(1.02+.52*mottling);
    lit*=.15;
  }
  if(glass>.5) {lit*=.71; emission+=vCol*edge*.42;}
  vec3 outputLight=cityLight(vWorldPos,N,V,rough,metal,lit,emission);
  float dist=length(uCamEye-vWorldPos);
  if(uFloor.w>1.5 && uEditor.z<.5){
    // Cool reflected light under the decks keeps the sling cables and ribs
    // readable even on the single-pass software preset. No light in plan view.
    float bounce=.22+.78*max(0.,dot(N,normalize(vec3(.33,-.74,.61))));
    float orbit=smoothstep(.15,.83,uEditor.w/max(1.,uFloor.x*2.));
    outputLight+=uSkyTint.rgb*min(1.25,uEditor.x)
      *(.095*bounce*metal+.056*edge+.031*orbit+color*.29*orbit);
    outputLight+=emission*.17;
  }
  float fog=uFloor.w>.5?districtFog(vWorldPos,dist):uEditor.z>.5?0.:uEditor.y*smoothstep(.43,1.94,dist/max(uEditor.w,1.))*.65;
  outputLight=mix(outputLight,uFloor.w>.5?cityHaze:vec3(.119,.147,.179),fog);
  return vec4(outputLight,mix(1.,.84,glass));
}`;
