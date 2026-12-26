import { deckProfiles, insideRim } from "./gravity.mjs";
// R_y(yaw) · R_z(bank) · R_x(pitch) · inversion · S. The axis columns
// carry no scale, so the same basis also transforms a picking ray by Rᵀ.
// Preserve the old Y rotation in radians. X/Z inspector angles use degrees.
function frame(n) {
  const x=(n.tiltX||0)*Math.PI/180,z=(n.tiltZ||0)*Math.PI/180,y=n.rotationY||0;
  const cx=Math.cos(x),sx=Math.sin(x),cz=Math.cos(z),sz=Math.sin(z),cy=Math.cos(y),sy=Math.sin(y);
  const sign=n.inverted?-1:1;
  return [
    [cy*cz,sz,-sy*cz],
    [sign*(sy*sx-cy*sz*cx),sign*cz*cx,sign*(cy*sx+sy*sz*cx)],
    [sign*(sy*cx+cy*sz*sx),-sign*cz*sx,sign*(cy*cx-sy*sz*sx)]
  ];
}

// The fixture follows the projected local up axis. Fire rises vertically
// from the bowl even when the stand itself is banked or inverted.
export function lightAnchor(n,local,flame=0){
  const scale=(n.scale||1)*(n.scaleY||1);
  if(!n.tiltX&&!n.tiltZ&&!n.inverted)return [n.x,n.y+(local+flame)*scale,n.z];
  const up=frame(n)[1];
  return [n.x+up[0]*local*scale,n.y+(up[1]*local+flame)*scale,n.z+up[2]*local*scale];
}

export function tiltedMatrix(n,out) {
  const axes=frame(n),s=n.scale||1;
  const scale=[n.scaleX||1,n.scaleY||1,n.scaleZ||1];
  for(let i=0;i<3;i++){
    for(let j=0;j<3;j++)out[i*4+j]=axes[i][j]*s*scale[i];
    out[i*4+3]=0;
  }
  out[12]=n.x;out[13]=n.y;out[14]=n.z;out[15]=1;
  return out;
}

export function tiltedBounds(n,kit) {
  const axes=frame(n),s=n.scale||1;
  const half=[kit.width*(n.scaleX||1)*s*.5,kit.height*(n.scaleY||1)*s*.5,kit.depth*(n.scaleZ||1)*s*.5];
  const mid=[n.x,n.y,n.z].map((p,i)=>p+half[1]*axes[1][i]);
  const bounds={};
  for(const [i,name] of ["x","y","z"].entries()) {
    const range=half.reduce((a,h,j)=>a+h*Math.abs(axes[j][i]),0);
    bounds[name]=[mid[i]-range,mid[i]+range];
  }
  // Existing plan tools expect the footprint measured *before* yaw.
  const c=Math.cos(n.rotationY||0),sn=Math.sin(n.rotationY||0);
  const w=2*half.reduce((a,h,i)=>a+h*Math.abs(c*axes[i][0]-sn*axes[i][2]),0);
  const d=2*half.reduce((a,h,i)=>a+h*Math.abs(sn*axes[i][0]+c*axes[i][2]),0);
  return {kit,axes,half,mid,bounds,w,d,cx:mid[0],cz:mid[2],low:bounds.y[0],top:bounds.y[1],
    center:mid[1],radius:Math.hypot(w,d)*.5};
}

// Intersect the world vertical through (x,z) with the actual deck plane.
// The stair pitch is part of the second tangent, before rotation. Vertical
// facades have no unique walking surface, so never divide by a near-zero area.
export function tiltedDeckY(n,size,x,z) {
  if(!size||n.inverted||n.scenery)return null;
  const [a,b,c]=frame(n),s=n.scale||1,sy=s*(n.scaleY||1);
  const width=size.width*s*(n.scaleX||1),depth=size.depth*s*(n.scaleZ||1);
  const stair=n.kitId.startsWith("stairs");
  const height=sy*(stair?1.5:n.kitId.startsWith("bridge")?.895:size.height*(deckProfiles.has(n.kitId)?1:.9));
  const slope=stair?-3*sy:0;
  const dx=x-n.x-b[0]*height,dz=z-n.z-b[2]*height;
  const ux=a[0]*width,uz=a[2]*width;
  const vx=c[0]*depth+b[0]*slope,vz=c[2]*depth+b[2]*slope;
  const det=ux*vz-uz*vx;
  if(Math.abs(det)<=width*Math.hypot(depth,slope)*1e-7)return null;
  const u=(dx*vz-dz*vx)/det,v=(dz*ux-dx*uz)/det;
  if(Math.abs(u)>.501||Math.abs(v)>.501)return null;
  const rim=deckProfiles.get(n.kitId);
  if(rim&&!insideRim(rim,2*u,2*v))return null;
  return n.y+b[1]*(height+slope*Math.max(-.5,Math.min(.5,v)))+a[1]*width*u+c[1]*depth*v;
}
