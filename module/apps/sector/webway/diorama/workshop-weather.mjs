// Художественные параметры наружной съёмки. Один и тот же свет должен
// попадать на улицу, GLB, рельеф, дым и восходящую за городом Ильмеа.
// Цвет дымки, тон отражений, сырость и отложения на камне.
const districts = {
  kabal:  [0x235776,0x9bd6f9,.48,.35],
  palace: [0x725876,0xffddb5,.14,.12],
  coven:  [0x38695f,0x99dabc,.62,.48],
  arena:  [0x855045,0xffba87,.09,.72],
  fringe: [0x6a6454,0xc0ad8e,.34,.81],
  docks:  [0x376172,0xa3d7dd,.87,.32],
  market: [0x87644b,0xffd69a,.24,.63],
  shadow: [0x393e65,0xa391df,.47,.23],
  temple: [0x42566b,0xd7d6de,.12,.17],
  scar:   [0x664368,0xf697b1,.26,.88]
};
const phases = {
  // цвет, плотность примеси, освещённость, копоть
  normal:    [0,0,1,0],
  reception: [0xffc583,.18,1.12,-.14],
  alarm:     [0xff3f18,.32,.78,.08],
  assault:   [0xad3419,.58,.72,.26],
  ruins:     [0x706459,.59,.63,.36],
  breach:    [0x983980,.52,.52,.21]
};

const fit=(v,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v));
const rgb=n=>[(n>>>16)/255,((n>>>8)&255)/255,(n&255)/255];
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
export function districtWeather(map,time=0) {
  const [haze,sky,rain,dirt]=Object.hasOwn(districts,map.style)?districts[map.style]:districts.kabal;
  const [light,weight,phase,ash]=Object.hasOwn(phases,map.phase)?phases[map.phase]:phases.normal;
  const alert=map.phase==="alarm"?.72+.28*Math.sin(time*3.3):1;
  const color=/^#[\da-f]{6}$/i.test(map.sunColor)?parseInt(map.sunColor.slice(1),16):0xffae79;
  const pulse=fit(map.sunPulse||0);
  const energy=fit(map.sunPower??1,0,2)*phase*(1-pulse*(.44-.28*Math.sin(time*1.1)-.16*Math.sin(time*2.7+.3)));
  const fog=fit(map.fog??.35);
  const quality=map.quality==="low"?0:map.quality==="medium"?1:2;
  const angle=(map.sunAngle??28)*(Math.PI/180);
  return {
    angle,quality,energy,
    sun:[...blend(rgb(color),rgb(light),weight*alert),energy],
    air:[...blend(rgb(haze),rgb(light),weight*.37*alert),fog],
    sky:[...blend(rgb(sky),rgb(light),weight*.45*alert),rain],
    wear:[fit(dirt+ash),weight*alert,quality,map.phase==="breach"?1:0],
    cut:section(map.cut)
  };
}

export function section(cut) {
  const v=new Float32Array(4),axis=["x","y","z"].indexOf(cut?.axis);
  if(axis>=0&&Number.isFinite(cut.level)) {
    v[axis]=cut.side===-1?-1:1;
    v[3]=-cut.level*v[axis];
  }
  return v;
}

// Данные фасок и пятен хранятся по ячейкам. Первый ряд содержит два
// texel на отпечаток, остальные — длины списков + индексы по четыре на
// texel. Сохраняем порядок мазков даже если все 96 перекрываются в точке.
const SIDE=32, LIMIT=96, WIDTH=256, CELLS=SIDE*SIDE, WORDS=LIMIT+4;
const HEIGHT=1+CELLS*WORDS/4/WIDTH;
const kinds=["soot","blood","wet","scar","rot","dust","rune","gold"];

export class SurfacePrints {
  update(map) {
    const marks=map.marks||[];
    if(!marks.length) {
      this.key=null;
      this.enabled=false;
      return;
    }
    const key=JSON.stringify([map.width,map.depth,marks]);
    if(key===this.key) return;
    this.key=key;
    this.enabled=false;
    const pixels=this.pixels??=new Float32Array(WIDTH*HEIGHT*4);
    pixels.fill(0);
    for(let i=0;i<Math.min(LIMIT,marks.length);i++) {
      const m=marks[i],k=kinds.indexOf(m.kind);
      const {x,z,y=0,radius:r,strength=1,seed=0}=m;
      if(k<0||!(r>0&&strength>0)||![x,y,z,r,strength,seed].every(Number.isFinite))continue;
      this.enabled=true;
      const a=(seed%357)*.017453293;
      pixels.set([x,y,z,r,k,fit(strength),Math.cos(a),Math.sin(a)],i*8);
      const cell=(n,size)=>fit(Math.floor((n/size+.5)*SIDE),0,SIDE-1);
      const left=cell(x-r,map.width),right=cell(x+r,map.width);
      const top=cell(z-r,map.depth),bottom=cell(z+r,map.depth);
      for(let v=top;v<=bottom;v++)for(let u=left;u<=right;u++){
        const start=WIDTH*4+(v*SIDE+u)*WORDS;
        const slot=pixels[start]++;
        pixels[start+4+slot]=2*i;
      }
    }
    this.dirty=true;
  }

  bind(gl,u,map) {
    this.update(map);
    gl.uniform1i(u.uPaintOn,this.enabled?1:0);
    if(!this.enabled) return;
    gl.activeTexture(gl.TEXTURE10);
    if(!this.texture) {
      this.texture=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,this.texture);
      gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,WIDTH,HEIGHT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    }else gl.bindTexture(gl.TEXTURE_2D,this.texture);
    if(this.dirty) {
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,WIDTH,HEIGHT,gl.RGBA,gl.FLOAT,this.pixels);
      this.dirty=false;
    }
    gl.uniform1i(u.uMarks,10);
    gl.activeTexture(gl.TEXTURE0);
  }

  dispose(gl) {
    if(this.texture) gl.deleteTexture(this.texture);
  }
}

export const SURFACE_PRINTS=`
uniform highp sampler2D uMarks;
uniform bool uPaintOn;

vec4 printWord(int i) {
  return texelFetch(uMarks,ivec2(i%${WIDTH},1+i/${WIDTH}),0);
}
float sigil(vec2 p,float px) {
  float r=length(p);
  float d=min(abs(r-.78),abs(r-.67));
  vec2 q=vec2(abs(p.x),p.y);
  float blade=abs(q.x-abs(q.y+.087)*.54);
  float spur=max(abs(p.y-.13)-.018,q.x-.38);
  float central=max(q.x-.009,abs(p.y)-.57);
  d=min(d,min(min(max(blade,abs(q.y)-.46),spur),central));
  float point=max(abs(r-.724)-.085,abs(fract(atan(q.y,q.x+.0001)*2.54648)-.5)-.077);
  float cut=max(0.,min(d,point));
  return (1.-smoothstep(.007,.017+px,cut))/(1.+px*9.);
}

// Применяем отпечаток к поверхности до расчёта бликов. Пятна удерживают
// высоту яруса. Круг и углы символа вычисляются в метрах, не в UV модели.
void streetWeather(vec3 p,vec3 V,inout vec3 N,inout vec3 base,inout float rough,inout float metal,inout vec3 glow,float floorMask){
  vec2 q=p.xz+p.y*vec2(.17,.31);
  vec2 dd=max(abs(dFdx(q)),abs(dFdy(q)));
  float px=max(.0004,max(dd.x,dd.y));
  if(!uPaintOn&&uWear.z<.5)return;
  float close=1.-smoothstep(.08,.38,px);
  float top=smoothstep(.55,.93,N.y)*floorMask;
  vec4 broad=texture(uForge,q*.069);
  vec4 salt=texture(uForge,q*.42+broad.r*.072);
  float bed=.58*broad.r+.42*salt.r;
  float dry=smoothstep(.52,.81,bed+uWear.x*.15)*top;
  float wet=(1.-smoothstep(.28,.413,bed-uSkyTint.w*.146))*top*(.39+.72*uSkyTint.w);
  float residue=uWear.x*dry;
  base=mix(base,vec3(.317,.244,.157)*(.55+salt.r),residue*.63);
  base*=1.-residue*.21;
  rough=mix(rough,.85,residue);
  if(uPaintOn){
    ivec2 cell=ivec2(clamp(p.xz/(2.*uFloor.xy)+.5,0.,.99999)*float(${SIDE}));
    int offset=(cell.x+cell.y*${SIDE})*${WORDS/4};
    int count=int(printWord(offset).x);
    vec4 ids=vec4(0.);
    for(int i=0;i<count;i++){
      if(i%4==0) ids=printWord(offset+1+i/4);
      int id=int(ids[i%4]);
      vec4 at=texelFetch(uMarks,ivec2(id,0),0);
      vec3 delta=p-at.xyz;
      float elevation=1.-smoothstep(.18,.65+min(2.4,.155*at.w),abs(delta.y));
      vec2 uv=delta.xz/at.w;
      float d=length(uv);
      if(d>=1.||elevation<=0.)continue;
      vec4 ink=texelFetch(uMarks,ivec2(id+1,0),0);
      uv=mat2(ink.z,ink.w,-ink.w,ink.z)*uv;
      float aa=clamp(px/at.w,.0008,.42);
      int type=int(ink.x);
      float a=ink.y*elevation;
      float wear=textureLod(uForge,uv*.45,max(0.,log2(aa*111.))).r;
      float blot=d+(wear-.5)*.51+(salt.r-.5)*.26;
      float edge=1.-smoothstep(.81,1.,d);
      float area=clamp((1.-smoothstep(.54,.77+aa,blot))*edge*a,0.,1.);
      if(type==0) {
        float ash=area*(.49+.51*(1.-smoothstep(.24,.57,salt.r)));
        base=mix(base,vec3(.016,.017,.021),ash);
        rough=mix(rough,.92,area);
        metal*=1.-area;
        wet*=1.-area;
      } else if(type==1) {
        float pool=(1.-smoothstep(.37,.49+aa,blot))*a;
        float splash=step(.628,salt.r+.12*wear)*area;
        float red=max(max(pool,splash),area*.4);
        base=mix(base,mix(vec3(.45,.042,.016),vec3(.15,.009,.014),pool),red);
        rough=mix(rough,.23,red);
        wet=max(wet,red*.43);
      } else if(type==2) {
        wet=max(wet,area);
      } else if(type==3) {
        float cut=abs(uv.x+.31*uv.y+(wear-.5)*.36+(salt.r-.5)*.086);
        float fissure=1.-smoothstep(.012,.036+aa,cut);
        float crack=abs(cut-.08*abs(uv.y)-.064*wear);
        float line=1.-smoothstep(.001,.017+aa,crack);
        base+=vec3(.29,.215,.144)*line*area;
        base*=1.-.98*area*fissure;
        rough=mix(rough,.91,area);
        wet*=1.-area;
      } else if(type==4) {
        float vein=abs(wear+.23*salt.r-.54);
        float tendril=1.-smoothstep(.006,.036+aa,vein);
        float beat=.64+.22*cos(uTime*2.1+wear*39.);
        base=mix(base,vec3(.295,.061,.071)*(.49+salt.r+.38*beat),area);
        glow+=vec3(.37,.085,.033)*area*beat*tendril;
        rough=mix(rough,.28,area);
        N=normalize(N+vec3(salt.b-.5,.05,salt.a-.5)*area*(.56+.9*tendril));
      } else if(type==5) {
        base=mix(base,vec3(.376,.316,.242)*(.49+salt.r),area);
        rough=mix(rough,.95,area);
        wet*=1.-area;
      } else {
        float corrosion=smoothstep(.153,.55,.72*salt.r+.28*wear);
        float mask=type==6?sigil(uv,aa)*a*(.36+.72*corrosion):area*corrosion;
        base=mix(base,vec3(.71,.436,.165)*(.64+.55*salt.r),mask);
        rough=mix(rough,.28,mask);
        metal=mix(metal,1.,mask);
        if(type==6) glow+=vec3(.247,.105,.021)*mask*corrosion;
        wet*=1.-mask;
      }
    }
  }
  wet=clamp(wet,0.,1.);
  vec3 R=reflect(-V,N);
  float grazing=pow(1.-clamp(dot(N,V),0.,1.),2.);
  float streak=.59+.41*cos(R.x*47.+R.z*17.+salt.r*7.);
  float strip=exp(-abs(R.y-.21)*5.)*streak;
  base=mix(base,base*.57+uSkyTint.rgb*grazing*(.082+.29*strip),wet);
  N=normalize(N+vec3(salt.b-.5,0.,salt.a-.5)*wet*.12*close);
  rough=mix(rough,.107,wet);
  metal=mix(metal,.82,wet);
}`;
