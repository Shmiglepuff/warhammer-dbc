// На геометрию разломов распространяются та же плоскость разреза и
// видимость слоёв, что и на улицы. Координаты выхода на GPU не передаются.
const kinds=["dark","storm","gate","mirror","maze","lift","gravity","reverse"];
const LIMIT=48;
export class RiftVolumes {
  fields=new Float32Array(LIMIT*4);
  effect=new Float32Array(LIMIT*4);

  gather(map,cam) {
    let count=0;
    for(const z of map.zones||[]) {
      const type=kinds.indexOf(z.kind);
      if(type<0||!(z.radius>0)||!(z.strength>0))continue;
      const x=z.x-cam.eye[0],y=z.y-cam.eye[1],h=z.z-cam.eye[2];
      const dot=v=>x*v[0]+y*v[1]+h*v[2];
      const r=z.radius,d=dot(cam.forward),ty=cam.tanHalfY,tx=ty*cam.vw/cam.vh;
      if(d<-r||Math.abs(dot(cam.up))>d*ty+r*Math.hypot(1,ty)
         ||Math.abs(dot(cam.right))>d*tx+r*Math.hypot(1,tx))continue;
      if(map.cut&&(z[map.cut.axis]-map.cut.level)*map.cut.side>=r)continue;
      const a=(z.heading||0)*Math.PI/180;
      this.fields.set([z.x,z.y,z.z,r],count*4);
      this.effect.set([type,z.strength,Math.cos(a),Math.sin(a)],count*4);
      if(++count===LIMIT)break;
    }
    return count;
  }

  bind(gl,u,map,cam,plane) {
    const n=this.gather(map,cam);
    gl.uniform1i(u.uRiftCount,n);
    if(!n)return;
    gl.uniform4fv(u["uVolume[0]"],this.fields,0,n*4);
    gl.uniform4fv(u["uEffect[0]"],this.effect,0,n*4);
    gl.uniform4fv(u.uRiftCut,plane);
  }
}

export const RIFT_KEYS=["uRiftCount","uVolume[0]","uEffect[0]","uRiftCut"];
export const RIFT_VOLUME=`
uniform int uRiftCount;
uniform vec4 uVolume[${LIMIT}],uEffect[${LIMIT}],uRiftCut;

float tendril(vec3 v,float t){
  vec3 u=v*vec3(3.2,4.7,3.8)+t*vec3(.39,.66,-.28);
  return sin(u.x+cos(u.z))+sin(u.y*cos(u.x)*.5+u.z)*.46+
         sin(u.y*4.38+u.x+cos(u.z*6.+t)*2.)*.18;
}

vec3 warpedAir(vec3 color,vec3 ray,float distanceToStreet) {
  float t=uObserver.w;
  vec3 eye=uObserver.xyz;
  for(int j=0;j<uRiftCount;j++){
    vec4 zone=uVolume[j],kind=uEffect[j];
    vec3 origin=eye-zone.xyz;
    float mid=-dot(origin,ray);
    float h2=zone.w*zone.w-dot(origin,origin)+mid*mid;
    if(h2<=0.)continue;
    float h=sqrt(h2);
    float front=max(0.,mid-h),back=min(distanceToStreet,mid+h);
    float eyeSide=dot(uRiftCut,vec4(eye,1.)),crossing=dot(uRiftCut.xyz,ray);
    if(crossing>1e-5)back=min(back,-eyeSide/crossing);
    else if(crossing<-.00001)front=max(front,-eyeSide/crossing);
    else if(eyeSide>0.)continue;
    if(back<=front)continue;
    float span=(back-front)/zone.w;
    float power=kind.y*smoothstep(.04,1.3,span);
    vec3 pos=(origin+ray*mix(front,back,.447))/zone.w;
    pos.xz=mat2(kind.z,kind.w,-kind.w,kind.z)*pos.xz;
    float mist=tendril(pos,t*.44);
    if(kind.x<.5){
      float voidness=1.-exp(-kind.y*span*2.35);
      float rim=1.-smoothstep(.0,.038,abs(span+.068*mist-.74));
      vec3 violet=vec3(.061,.039,.096)*rim;
      color=mix(color,vec3(.003,.002,.006)+violet,voidness);
    }else if(kind.x<1.5){
      // Currents are sampled on a plane passing through the sphere,
      // independent of the depth of the wall behind it.
      vec3 q=(origin+ray*mid)/zone.w;
      float tear=tendril(q,t*.82)+.23*tendril(q*3.1,-t*1.6)+.065*tendril(q*11.7,t*2.);
      float fork=exp(-abs(tear)*52.);
      float glow=exp(-abs(tear)*4.3);
      float pulse=.39+.61*smoothstep(-.4,.74,sin(t*2.2+mist*.51));
      color+=power*pulse*mix(vec3(.336,.105,.52)*(.32+glow),vec3(.936,.78,.97),fork);
    }else if(kind.x<4.5){
      // Fold, mirror and looping street. A narrow edge sits at the
      // entrance; the centre remains translucent for approaching players.
      float r=length((origin+ray*mid)/zone.w);
      float radial=r+.03*mist;
      float edge=exp(-abs(radial-.713)*67.);
      float glint=exp(-abs(radial-.787)*170.);
      vec3 tint=kind.x<2.5?vec3(.175,.65,.59):kind.x<3.5?vec3(.54,.617,.87):vec3(.777,.439,.194);
      float wave=cos(17.*pos.y+24.*pos.x+mist*4.+t);
      if(kind.x==3.)wave=cos(58.*(pos.y+pos.x*.46)+t*1.1);
      if(kind.x==4.)wave=cos(46.*r-t*2.9);
      float film=(.068+.08*wave)*(.91+.29*mist);
      color+=tint*power*(film+edge*.85+glint*.49);
    }else {
      float signY=kind.x<5.5||kind.x>6.5?1.:-1.;
      float y=pos.y*signY;
      float r=length(pos.xz);
      float spiral=cos(atan(pos.z,pos.x+.0001)*4.+y*4.-t);
      float path=abs(fract(y*2.14-t*.27+.025*mist)-.49);
      float threads=exp(-path*41.)*(.44+.5*spiral)+exp(-abs(r-.52)*15.)*.32;
      vec3 tint=kind.x<5.5?vec3(.86,.61,.283):kind.x<6.5?vec3(.276,.683,.855):vec3(.944,.241,.326);
      color+=power*tint*(.027+.53*max(0.,threads));
    }
  }
  return color;
}`;
