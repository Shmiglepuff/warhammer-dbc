import {
  black, iron, slate, brass, gold, steel, cold, violet, glass, window, blood,
  radial, polar, sides, sin, cos, TAU, PI
} from "./form.mjs";

// A ruled strip keeps the hard edge between adjacent facets but shares vertices
// along the bend. The same silhouette is sampled more finely at street level.
function sweep(b, count, profile, point, materials, closeEnds=true) {
  const steps=count*(b.fine?2:1);
  const at=(i,t)=>point(t,...profile[i%profile.length]);
  for(let f=0;f<profile.length;f++){
    const m=materials[f%materials.length];
    let last;
    for(let i=0;i<=steps;i++){
      const t=i/steps,p=at(f,t),q=at(f+1,t);
      const u=at(f,Math.max(0,t-.005)),v=at(f,Math.min(1,t+.005));
      const x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2];
      const a=v[0]-u[0],d=v[1]-u[1],c=v[2]-u[2];
      const n=[y*c-z*d,z*a-x*c,x*d-y*a],len=Math.hypot(...n);
      const normal=n.map(k=>k/len);
      const start=b.vertex(p,normal,m);
      b.vertex(q,normal,m);
      if(i)b.idx.push(last,last+1,start+1,last,start+1,start);
      last=start;
    }
    if(closeEnds){
      b.face(iron,point(0,0,0),at(f+1,0),at(f,0));
      b.face(steel,point(1,0,0),at(f,1),at(f+1,1));
    }
  }
}

const blade=[[0,1],[.77,.34],[1,0],[.77,-.34],[0,-1],[-.83,-.27],[-1,0],[-.83,.27]];
const fin=[[0,1],[1,0],[0,-1],[-1,0]];
function arch(b){
  for(const s of sides){
    // Parametric blade bows out near the foot. A narrow, polished bevel
    // separates the obsidian cheek from the light on the inner cutting edge.
    const tip=(t,u,v)=>{
      const w=3.25*(1-.996*t*t);
      const x=s*(13.9+3.15*sin(PI*t)-9.8*t*t*t);
      return [x+u*w,1.3+32.7*t,v*w*.675];
    };
    sweep(b,18,blade,tip,[iron,s===1?gold:cold,s===1?gold:cold,black,slate,s===1?cold:gold,s===1?cold:gold,black]);
    const x=s*13.9;
    b.turn(x,0,0,[[0,3.8],[.45,3.8,brass],[.63,3.68,black],[1.5,3.55],[1.72,3.49,gold],[2.7,3.17,iron]],black,8,.68);
    radial(8,a=>{
      const foot=(r,h)=>[x+sin(a)*r,h,cos(a)*r*.68];
      b.line(foot(3.66,.48),foot(3.36,3.07),.19,gold,.04);
    });
    for(const z of sides){
      b.curve(t=>tip(.04+.94*t,0,z),.14,brass,13,.012);
      b.jewel(x+s*.51,4.14,z*2.15,.42,3.09,cold,.45);
      for(const d of sides){
        b.curve(t=>[x+s*.51+d*.68*sin(t*PI),2.2+4.18*t,z*2.22],.109,brass,8,.04);
      }
      if(!b.fine)continue;
      for(let j=0;j<12;j++){
        const k=.08+j*.06;
        b.curve(t=>tip(k+.046*t,s*.66*t,z*(1-.83*.66*t)),.051,gold,3,.019);
      }
    }
  }
}

// A set of habitable decks cropped into the growing trunk. Only the close
// version needs the individually separated windows, ribs, and needle rails.
function terrace(b,[x,y,z],r,lit,bearing){
  const n=8;
  b.turn(x,y,z,[[0,.46*r],[.62,r,black],[.76,r,gold],[.83,.89*r],[1.49,.89*r,b.fine?glass:lit],
    [1.55,.97*r,brass],[1.67,.95*r,black]],iron,n,.86,bearing);
  if(!b.fine)return;
  radial(n,(a,i)=>{
    const at=(u,d,h)=>[x+sin(a+u)*r*d,y+h,z+cos(a+u)*r*d*.86];
    for(const j of [0,1,2]){
      const t=(.082+j*.29)*TAU/n;
      b.face((j+i)%4?lit:iron,at(t,.9,.91),at(t+.14,.9,.91),at(t+.137,.9,1.4),at(t+.025,.9,1.4));
    }
    b.line(at(0,.96,.62),at(0,.98,2.1),.065,brass,.012);
    b.line(at(0,.99,.67),at(0,.48,-.55),.091,steel,.021);
  },bearing);
}

export function inhabitedSpire(b){
  const v=b.v-5,lit=[window,cold,violet,blood][v];
  const feet=[8,9,10,7][v];
  b.turn(0,0,0,[[0,4.2],[.39,4.2,brass],[.87,3.94,iron],[1.05,3.94,lit],[1.6,3.96,black],
    [3.3,3.14],[3.56,3.22,brass],[4.12,3,steel]],iron,feet);
  radial(feet,(a,i)=>{
    const h=(i%2?4.8:6.7)+v*.42, tip=polar(a+.14,4.28,h);
    b.line(polar(a,4.08,.14),polar(a,3.09,3.87),.34,black,.19);
    b.line(polar(a,4.05,.48),tip,.26,brass,.012);
    b.line(polar(a,4.24,1.42),polar(a+.08,4.2,h*.75),.074,lit,.048);
    if(b.fine){
      for(const s of sides)b.line(polar(a+s*.27,3.74,1.66),polar(a,3.26,3.26),.086,gold,.039);
      b.jewel(...polar(a+PI/feet,3.52,2.38),.142,1.06,lit);
    }
  });
  const branch=(path,r,rot,decks,dim=1)=>{
    const point=(t,u,z)=>{
      const p=path(t),a=t*rot,w=r*(1-.995*t)*(.95+.62*sin(t*PI));
      return [p[0]+(cos(a)*u+sin(a)*z*dim)*w,p[1],p[2]+(cos(a)*z*dim-sin(a)*u)*w];
    };
    sweep(b,12,blade,point,[iron,brass,black,slate,iron,steel,black,slate]);
    for(const t of decks)terrace(b,path(t),r*(1.46-1.11*t),lit,t*rot);
    for(const s of sides){
      b.curve(t=>point(t*.95,s,0),.089,lit,10,.019);
      if(b.fine)b.curve(t=>point(t*.989,0,s),.12,gold,14,.01);
    }
  };
  if(v===0){
    // Leeward apartments jut out into the concave side of a swept shaft.
    branch(t=>[2.67*sin(t*4.44),2+32*t,1.25*t],2.65,-.64,[.21,.34,.47,.6],.86);
    branch(t=>[-1.42-2.67*sin(PI*t),2+16*t,-.8],1.2,.7,[.33]);
  }else if(v===1){
    radial(3,(a,i)=>{
      branch(t=>polar(a+.59*t,.96+2.92*sin(2.44*t),1.9+[32,20,25][i]*t),1.54,.79,[.35,.61]);
    });
  }else if(v===2){
    for(const s of sides)branch(t=>polar(.61+5.68*t,2.73*s*(1-t**4),2+32*t),1.65,5.68,[.23,.57]);
    b.hoop(0,14.4,0,4.3,.16,brass,false,16);
    b.hoop(0,14.14,0,4.22,.093,lit,false,16);
  }else{
    branch(t=>[.16-4.1*t*t,2+32*t,0],3.05,.46,[.21,.48],.7);
    for(let i=0;i<3;i++){
      const root=1.1-.55*i;
      sweep(b,8,fin,(t,u,v)=>[root+(4.5-1.09*i)*sin(t*1.82)+u*.82*(1-.993*t),
        2+i*6+14*t,v*1.43*(1-.993*t)],[iron,slate,brass,black]);
    }
  }
}

// Mounts use the same zero plane as the deck generator. Inversion is applied
// by the document transform, never baked into the mesh or its normals.
function socket(b,r){
  b.turn(0,0,0,[[0,r],[.35,r,brass],[.52,r*.91,black],[1.3,r*.87],[1.55,r*.79,cold],[1.78,r*.67,iron]],iron,10);
}

function halo(b){
  socket(b,6.6);
  for(const s of sides){
    const path=(t,u,v)=>{
      const a=s*1.6+t*TAU*.79, h=4.36+s*3.48*cos(a);
      return polar(a,18.42+s*.94+v*.78,h-u*.78);
    };
    sweep(b,24,blade,path,[iron,brass,black,iron,slate,cold,black,brass]);
    for(const t of [0,1]){
      b.jewel(...path(t,0,0),1.08,2.38,s>0?cold:window);
    }
    const finish=path(.56,0,0);
    const origin=finish.map((k,i)=>i===1?1.12:k*.23);
    b.line(origin,finish,.81,black,.33);
    if(b.fine){
      b.curve(t=>path(t,.88,.26),.072,cold,30);
      for(let j=1;j<16;j++){
        const t=j/16;
        b.line(path(t,0,-1),path(t,0,1),.093,brass);
        b.line(path(t,.77,0),path(t,-.77,0),.15,gold);
      }
    }
  }
  b.hoop(0,1.3,0,6.76,.18,steel,false,20);
  b.turn(0,1.7,0,[[0,4.38],[1.64,3.14,black],[1.8,3.18,brass],[2.37,2.84,cold],
    [4.42,1.7,iron],[4.83,1.77,gold],[6.68,0,glass]],iron,10);
  radial(10,a=>{
    b.line(polar(a,6.7,1.32),polar(a,1.83,5.92),.27,brass,.075);
    if(b.fine)b.line(polar(a,6.48,1.61),polar(a+.39,3.12,3.69),.109,steel,.034);
  });
}

function vault(b){
  socket(b,5.68);
  radial(6,(a,i)=>{
    const y=i%2?7.2:3.1,r=8.4;
    const [x,,z]=polar(a,r,0);
    b.curve(t=>polar(a,4.27+(r-4.27)*sin(t*PI*.5),.67+t*(y+.19)),.69,iron,5,.44);
    b.turn(x,y,z,[[0,.96],[.67,1.91,brass],[1.23,1.84,black],[1.42,1.74,cold],
      [2.28,1.83,glass],[8.65,1.69,glass],[9,1.74,brass],[9.67,1.78,black],[10.23,1.62,iron],
      [10.71,1.13,cold],[11.27,.85,brass],[15.87,0,steel]],iron,7);
    for(const h of [2.67,7.99])b.hoop(x,y+h,z,1.87,.104,brass,false,8);
    radial(b.fine?6:3,(angle,j)=>{
      const at=t=>polar(angle,1.51+.79*sin(t*PI),y+.77+8.8*t,x,z);
      b.curve(at,.143,j%2?brass:iron,4,.083);
      b.line(at(.94),polar(angle,1.56,y+12.83,x,z),.146,black,.008);
      if(b.fine)b.line(polar(angle,1.84,y+2.17,x,z),polar(angle,1.77,y+7.82,x,z),.069,cold,.04);
    },a);
  });
  b.turn(0,1,0,[[0,3.8],[5,2.91],[7,2.31,cold],[9,2.74,brass],[18,1.5,black],[19,.91,cold],[25,0,iron]],slate,8);
  radial(8,a=>b.line(polar(a,2.73,9.78),polar(a,.85,21.5),.136,steel,.014));
}

function ribs(b){
  socket(b,10.48);
  b.turn(0,.65,0,[[0,7.53],[5,10.3,iron],[5.49,10.19,brass],[6.02,10.16,violet],
    [16,8.35,black],[18,7.93,steel],[27,3.7,slate],[27.73,3.62,violet],[36,2.5,black],
    [41.57,2.77,brass],[42,2.77,violet],[59.35,0,iron]],slate,10);
  radial(10,a=>{
    b.line(polar(a,10.45,5.8),polar(a,8.04,18.9),.43,iron,.25);
    b.line(polar(a+.31,9.93,8),polar(a+.31,8.46,15),.19,window,.088);
    b.line(polar(a,8,18),polar(a+.12,2.82,34),.35,brass,.089);
    if(b.fine){
      for(const s of sides){
        b.line(polar(a+s*.31,9.01,12),polar(a,8,17.42),.095,gold,.037);
        for(let j=0;j<4;j++){
          const r=9.81-j*.32;
          b.line(polar(a+s*.15,r,7.61+2.01*j),polar(a+s*.15,r-.18,8.84+2.01*j),.13,window,.087);
        }
      }
    }
  });
  radial(8,(a,i)=>{
    const h=i%2?35:53;
    const shape=(t,u,v)=>{
      const radius=7.76+9.4*sin(PI*t*.94)-7.68*t*t;
      return polar(a+1.36*t+.113*u*(1-.985*t),radius+v*(1.9-1.89*t),1.07+h*t);
    };
    sweep(b,12,fin,shape,[black,steel,iron,slate]);
    b.curve(t=>shape(t,0,1),.22,i%2?brass:violet,12,.013);
    if(b.fine){
      for(const s of sides)b.curve(t=>shape(t,s,0),.137,gold,12,.009);
      for(const t of [.29,.51]){
        const end=shape(t,0,-1);
        b.line(polar(a+1.36*t,2.6,end[1]-3.4),end,.51,iron,.24);
      }
    }
  });
}

function sling(b){
  for(const [y,h,r] of [[.66,.66,5.31],[12,.24,5.06],[23.34,.66,5.31]]){
    sweep(b,18,fin,(t,u,v)=>polar(t*TAU,r+h*v,y-h*u),[slate,brass,iron,steel],false);
    b.hoop(0,y,0,r+h,.073,cold,false,18);
    if(b.fine){
      for(const s of sides)b.hoop(0,y+s*h*.7,0,r+h*.35,.055,gold,false,22);
    }
  }
  radial(6,a=>{
    const pt=(h,r=5.31)=>polar(a,r,h);
    b.line(pt(.63),pt(23.37),.132,iron,.132,6);
    b.line(pt(.63,5.43),pt(23.37,5.43),.044,cold);
    for(const s of sides){
      const y=s===1?.93:23.07;
      b.line(pt(y),pt(y+1.37*s),.27,brass,.136);
      for(const sign of sides)b.line(polar(a+sign*.21,5.28,y),pt(y+2.06*s),.106,iron,.055);
    }
    if(!b.fine)return;
    for(const h of [.72,12,23.28]){
      b.line(pt(h-.52),pt(h+.52),.28,brass,.28,8);
      b.jewel(...pt(h,5.55),.09,.77,window);
    }
  });
}

export const suspendedKits={
  "blade-arch":arch, "grav-halo":halo, "suspension-vault":vault,
  "citadel-ribs":ribs, "sky-sling":sling
};
