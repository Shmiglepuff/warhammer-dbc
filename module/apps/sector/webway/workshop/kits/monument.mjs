// Monumental figures. Dimensions below are in sculpt space, with the gaze
// towards +Z. Both levels share the same stance, plinth and weapon sockets.
import { iron,black,steel,slate,brass,gold,bone,wine,ash,blood,cold,window,
  sides,radial,polar,mix,PI,sin,cos } from "./form.mjs";
import { wire } from "./filigree.mjs";

const bronze={col:[.39,.264,.17],mt:1,em:0};
const patina={col:[.18,.305,.302],mt:1,em:0};
const pearl={col:[.54,.52,.455],mt:1,em:0};
const russet={col:[.315,.123,.083],mt:1,em:0};
const surfaces=[iron,patina,pearl,steel,bronze,patina,ash];
const delta=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
const unit=p=>{const d=Math.hypot(...p);return p.map(v=>v/d);};

// Sculpt in rings. Derive normals along the profile as well as around it,
// including bent knees, helm tilt and the varying folds of a cast cloak.
function shell(b,mat,rows,count=10,bend=null){
  const n=b.fine?count*2:count;
  const rings=rows.map(([y,x,z,r,d],i)=>Array.from({length:n},(_,j)=>{
    const a=2*PI*j/n,p=[x+r*sin(a),y,z+d*cos(a)];
    return bend?bend(p,a,i):p;
  }));
  const last=rings.length-1;
  let previous;
  for(let i=0;i<=last;i++){
    const ring=rings[i],indices=[];
    for(let j=0;j<n;j++){
      const tangent=delta(ring[(j+1)%n],ring[(j+n-1)%n]);
      const along=delta(rings[Math.min(last,i+1)][j],rings[Math.max(0,i-1)][j]);
      const normal=unit(cross(tangent,along));
      indices.push(b.vertex(ring[j],normal,mat));
    }
    if(i===0||i===last){
      const centre=b.vertex([rows[i][1],rows[i][0],rows[i][2]],[0,i?1:-1,0],mat);
      for(let j=0;j<n;j++){
        const a=indices[j],z=indices[(j+1)%n];
        if(i)b.idx.push(centre,a,z);else b.idx.push(centre,z,a);
      }
    }
    if(previous)for(let j=0;j<n;j++){
      const k=(j+1)%n;
      b.idx.push(previous[j],previous[k],indices[k],previous[j],indices[k],indices[j]);
    }
    previous=indices;
  }
}
function oval(b,mat,[x,y,z],r,h,d){
  const n=b.fine?8:5;
  shell(b,mat,Array.from({length:n+1},(_,i)=>{
    const a=(i/n-.5)*3.02;
    return [y+h*sin(a),x,z,r*cos(a),d*cos(a)];
  }),8);
}

// Ridged crescents have a forged cutting edge, a dark back and a raised spine.
// Sections follow the tangent in the frontal plane. They are never flat cards.
function blade(b,mat,edge,p,q,r,width,thickness=.5){
  const n=b.fine?13:7;
  let prev;
  for(let i=0;i<=n;i++){
    const t=i/n, a=mix(p,q,t),z=mix(q,r,t),[x,y,d]=mix(a,z,t);
    const dx=z[0]-a[0],dy=z[1]-a[1],l=Math.hypot(dx,dy)||1;
    const w=width*(.008+(.36+.77*sin(PI*t))*(1-t**1.6));
    const at=(u,v)=>[x+dy/l*w*u,y-dx/l*w*u,d+w*v*thickness];
    const row=[at(-1,0),at(-.72,.38),at(-.06,1),at(.76,.38),at(1,0),at(0,-.8)];
    if(prev)for(let j=0;j<6;j++){
      const k=(j+1)%6;
      b.face(j===0||j===3?edge:j<4?mat:iron,prev[j],prev[k],row[k],row[j]);
    }
    prev=row;
  }
}
function dais(b,m,rim){
  b.turn(0,0,0,[[0,2.4],[.12,2.4],[.2,2.33,rim],[.31,2.29],[.37,2.14],
    [.48,2.09,iron],[.93,1.91],[1.01,1.93,rim],[1.12,2.08],[1.19,2.1,iron],
    [1.24,2.02,rim],[1.27,1.95,iron]],slate,b.fine?32:16,.85);
  radial(12,(a,i)=>{
    const p=(u,y,r)=>polar(a+u,r,y,0,0);
    const top=p(0,.946,1.96),tail=p(0,.37,2.16);
    const flatten=([x,y,z])=>[x,y,z*.85];
    for(const s of sides)b.face(i%3?m:rim,flatten(top),flatten(p(s*.077,.77,2.04)),flatten(tail),flatten(p(0,.68,2.17)));
  });
  if(b.fine){
    for(const [h,r] of [[.41,2.135],[.9,1.954],[1.13,2.07]])b.hoop(0,h,0,r,.028,rim,false,24,.85);
    radial(32,a=>b.jewel(2.284*sin(a),.292,1.948*cos(a),.043,.08,brass));
  }
}

function legs(b,s,m,rim){
  const stride=[1,-1,1,-1,-1,1,-1][b.v]*s;
  const fx=s*(stride>0?.83:1.04),fz=stride*.52;
  const kx=s*.77,kz=fz*.8+(stride>0?.43:.19);
  const thigh=[s*.456,5.98,-.05],knee=[kx,3.54,kz];
  // A staggered stance, layered sabatons and a swept greave.
  shell(b,iron,[[1.27,fx+s*.08,fz+.23,.346,.649],[1.4,fx+s*.08,fz+.23,.355,.644],
    [1.52,fx+s*.07,fz+.163,.33,.557],[1.66,fx,fz,.28,.364],[1.94,fx,fz,.23,.27]]);
  for(let i=0;i<(b.fine?4:2);i++)
    b.pipe([[-.24,0],[0,.081],[.24,0]].map(([u,h])=>[fx+s*.083+u,1.451+.051*i+h,fz+.73-.119*i]),.036,i===0?rim:m,4);
  shell(b,m,[[1.57,fx,fz,.254,.292],[1.96,fx,fz,.22,.257],[2.5,s*.869,kz*.49+fz*.51-.089,.354,.369],
    [2.91,s*.823,kz*.73+fz*.27-.082,.379,.411],[3.29,kx,kz-.06,.289,.302],[3.56,kx,kz,.24,.254]]);
  blade(b,iron,rim,[fx,1.59,fz+.296],[s*.852,2.59,(kz+fz)*.5+.3],[kx,3.43,kz+.307],.286);
  oval(b,black,knee,.338,.378,.348);
  shell(b,iron,[[3.48,kx,kz,.268,.256],[3.99,s*.664,kz*.78,.364,.384],
    [4.96,s*.54,kz*.42,.477,.494],[5.73,s*.469,0,.473,.497],[6.02,thigh[0],thigh[2],.372,.367]]);
  blade(b,m,rim,[kx,3.06,kz+.264],[kx,3.52,kz+.509],[kx+s*.13,4.031,kz+.477],.407,.72);
  if(b.fine){
    b.jewel(kx,3.48,kz+.634,.102,.41,rim,.72);
    for(let i=0;i<4;i++){
      const p=mix(knee,thigh,.23+i*.135);
      b.hoop(...p,.355+i*.034,.028,i%2?rim:black,false,11,1.093);
    }
  }
}

function mantle(b,m,rim){
  // Heavy fluted folds open in front of the legs and pool on the pedestal.
  const n=b.fine?52:26;
  for(const s of sides){
    const sample=(t,v)=>{
      const a=.56+.47*(1-v)+t*(PI-.56-.47*(1-v));
      const ripple=cos(t*PI*10-.61*v);
      const width=1.675-.74*v+.322*v**3+.134*ripple;
      const hem=1.35+.68*(1-t)**3+.119*(1+ripple);
      return [s*sin(a)*width,hem+(9.36-hem)*v,cos(a)*(width*.77+.041*ripple)-.31+.075*v];
    };
    let prev;
    for(let i=0;i<=n;i++){
      const row=[0,.03,.19,.53,.78,1].map(f=>sample(i/n,f));
      if(prev)for(let j=1;j<row.length;j++){
        const tint=j===1?rim:m;
        if(s<0)b.face(tint,row[j-1],prev[j-1],prev[j],row[j]);
        else b.face(tint,prev[j-1],row[j-1],row[j],prev[j]);
      }
      prev=row;
    }
    b.pipe([0,.05,.22,.49,.79,1].map(t=>sample(0,t)),.057,rim,5,.038);
  }
  // Split ceremonial tabard with a chased centre ridge.
  for(const s of sides){
    const p=(t,u)=>[s*(u*(.435-.24*t)+.035),5.96-t*(3.74-.441*u),.69+.294*t+.106*sin(t*PI)-.183*u*u];
    for(let i=0;i<6;i++)for(const [a,d] of [[0,.81],[.81,1]]){
      const t=i/6,r=(i+1)/6;
      const pts=[p(t,a),p(t,d),p(r,d),p(r,a)];
      b.face(a?rim:wine,...(s>0?pts.reverse():pts));
    }
    b.pipe([0,.31,.63,1].map(t=>p(t,.04)),.033,rim,5,.009);
  }
}
function cuirass(b,m,rim,gem){
  shell(b,black,[[5.44,0,0,.787,.521],[5.98,0,0,.923,.625],[6.58,0,-.045,.653,.516],
    [7.2,0,-.041,.743,.563],[8.013,0,0,1.008,.689],[8.55,0,.02,1.199,.754],
    [9.05,0,.023,1.32,.725],[9.36,0,-.016,1.139,.569],[9.53,0,-.031,.54,.413]]);
  shell(b,m,[[7.94,0,.08,.834,.606],[8.514,0,.079,1.122,.741],
    [8.942,0,.062,1.267,.761],[9.196,0,.006,1.254,.684],[9.439,0,-.046,.863,.559]],
    13,([x,y,z],a,i)=>[x,y+(.42-i*.069)*Math.abs(sin(a)),z+.083*sin(3*a)**2]);
  for(const s of sides){
    // Curved overlapping abdominal lames with inlaid leading edges.
    for(let i=0;i<5;i++){
      const y=6.294+.366*i, r=.661+.021*(i-1)**2;
      const p=(u,v)=>[s*(r+.048*v)*sin(u*1.45),y+.423*v+.489*u*u+.192*u,
        (.626+i*.036+.102*(1-v))*cos(u*1.45)+.03];
      const n=b.fine?12:5;
      for(let j=0;j<n;j++){
        const a=j/n,z=(j+1)/n;
        for(const [f,g] of [[0,.124],[.124,1]]){
          const pts=[p(a,f),p(z,f),p(z,g),p(a,g)];
          b.face(f?m:rim,...(s===1?pts:pts.reverse()));
        }
      }
      if(b.fine)wire(b,t=>p(t,.89),.02,black,13);
    }
    for(let i=0;i<3;i++){
      const x=s*(.55+i*.24);
      blade(b,m,rim,[x,6.42-.08*i,.566-.156*i],[x+s*.43,5.6,.658-i*.096],
        [x+s*(.184+.105*i),4.61+i*.25,.54-.138*i],.263,.84);
    }
    blade(b,m,rim,[s*.04,8.07,.75],[s*.548,8.84,1.01],[s*1.32,9.48,.24],.294,.405);
    wire(b,t=>[s*(.047+1.195*t),8.545+.871*t,.936-.62*t*t],.053,rim,13,.018);
    if(b.fine){
      for(let j=0;j<3;j++)wire(b,t=>[s*(.131+1.014*t),8.11+.83*t-.129*j,.79+.07*t-.431*t*t],.028,rim,11,.011);
      for(let j=0;j<4;j++)b.jewel(s*(.339+.17*j),8.872+.122*j,.953-.083*j,.047,.124,brass);
    }
  }
  blade(b,iron,rim,[0,9.54,.6],[0,8.69,1.171],[0,7.44,.81],.273,.839);
  oval(b,rim,[0,8.74,1.047],.185,.31,.114);
  oval(b,gem,[0,8.74,1.133],.102,.213,.071);
  for(const y of [5.901,6.013,6.159])b.hoop(0,y,0,.924,.059,y===6.013?black:rim,false,18,.75);
  b.jewel(0,6.016,.743,.294,.626,rim,.567);
  // Gorget and raised collar.
  b.turn(0,9.202,0,[[0,.59],[.28,.731,rim],[.355,.742],[.522,.604,m],[.617,.47,rim]],iron,14,.91);
  for(const s of sides)blade(b,iron,rim,[s*.558,9.221,-.13],[s*.834,9.704,-.353],[s*1.04,10.597,-.626],.306,.89);
}
function helm(b,m,rim,gem){
  const v=b.v;
  if(v===6){
    // Broken neck, empty socket, sheared pins. The shattered idol has no head.
    b.drum(0,9.82,0,.466,.079,black,12);
    radial(8,(a,i)=>b.line(polar(a,.298,9.786),polar(a+.08,.381,9.992+.225*sin(2.31*i)),.072,iron,.043));
    return;
  }
  const face=v===2?bone:v===0||v===5?steel:pearl;
  shell(b,iron,[[9.517,0,0,.368,.395],[9.855,0,.024,.44,.479],[10.363,0,.033,.547,.628],
    [10.682,0,-.001,.575,.667],[11.051,0,-.14,.495,.565],[11.383,0,-.317,.299,.455],[11.617,0,-.46,.092,.182]]);
  // An elongated death mask, sunken sockets and swept, razor-thin eyelids.
  shell(b,face,[[9.696,0,.435,.149,.22],[9.86,0,.44,.232,.287],[10.247,0,.401,.464,.387],
    [10.43,0,.379,.499,.378],[10.653,0,.323,.5,.349],[10.797,0,.209,.439,.364]],12);
  for(const s of sides){
    const lens=(t,off)=>[s*(.055+.431*t),10.388+.133*t+.049*t*t+off,.794-.289*t*t];
    wire(b,t=>lens(t,.002),.111,black,10,.041);
    wire(b,t=>{const [x,y,z]=lens(t,.004);return [x,y,z+.099-.057*t];},.036,gem,9,.008);
    wire(b,t=>lens(t,.126),.046,rim,12,.019);
    blade(b,iron,rim,[s*.472,10.515,.483],[s*.306,10.26,.841],[s*.142,9.598,.675],.131,.84);
    blade(b,m,rim,[s*.468,10.353,0],[s*.962,11.115,-.296],[s*(v===5?.718:1.04),v===1?11.847:12.171,-.617],.211,.71);
    if(b.fine)for(let i=0;i<3;i++)wire(b,t=>[s*(.09+.15*t+.062*i),9.846+.338*t,.737-.072*i-.031*t],.018,black,5,.008);
  }
  blade(b,m,rim,[0,10.59,.738],[0,10.29,.879],[0,10.122,.794],.083,1.04);
  shell(b,m,[[10.56,0,.004,.586,.703],[10.831,0,-.012,.612,.713],
    [11.197,0,-.118,.546,.671],[11.617,0,-.296,.373,.488],[12.039,0,-.577,.166,.334],
    [12.353,0,-.868,.024,.064]],12,([x,y,z],a,i)=>[x,y+Math.abs(sin(a))*.137*(1-i*.15),z]);
  blade(b,rim,pearl,[0,10.537,.691],[0,11.487,.825],[0,12.338,-.754],.116,.733);
  b.jewel(0,10.986,.725,.099,.289,gem,.74);
  if(b.fine)for(const s of sides){
    for(let i=0;i<3;i++)wire(b,t=>{
      const a=.331+.337*i+.177*t;
      return [s*(.607-.338*t*t)*sin(a),10.742+t*.976,.713*cos(a)-.017-.54*t*t];},.021,rim,11,.008);
  }
}
function shoulders(b,s,m,rim){
  const v=b.v;
  // Swept shell pauldrons, overlapping blades instead of articulated spheres.
  for(let i=0;i<3;i++){
    const x=s*(1.189+.134*i), y=9.051-.211*i;
    const r=.566-.041*i;
    shell(b,i===0?m:iron,[[y-.277,x,0,r,.575],[y-.118,x,0,r+.04,.615],[y+.21,x,-.021,r*.873,.519],
      [y+.461,x-s*.081,-.033,r*.531,.342],[y+.501,x-s*.12,-.033,r*.273,.202]],9,
      ([X,Y,Z])=>[X,Y+.28*s*(X-x),Z]);
    wire(b,t=>[x+s*r*cos(t*PI),y-.251+.28*r*cos(t*PI),.604*sin(t*PI)],.043,rim,12);
  }
  blade(b,m,rim,[s*1.16,9.104,.219],[s*1.882,9.44,.008],[s*(v===5?1.933:2.172),10.531,-.642],.356,.698);
  if(v!==2)blade(b,iron,rim,[s*1.344,9.069,-.331],[s*1.492,9.581,-.661],[s*1.77,10.87,-1.207],.238);
  if(b.fine){
    for(let i=0;i<4;i++)b.jewel(s*(.931+.197*i),9.098+.066*i,.606-.064*(i-1)**2,.061,.101,brass);
    blade(b,iron,rim,[s*.976,9.237,.558],[s*1.336,9.591,.584],[s*1.885,9.826,.185],.107);
  }
}
function arm(b,s,m,rim,elbow,hand,extra=false){
  const origin=extra?[s*.87,7.63,-.44]:[s*1.216,9.188,-.07];
  const near=mix(elbow,hand,.84);
  b.pipe([origin,mix(origin,elbow,.53),elbow],extra?.253:.341,iron,b.fine?12:7,.226);
  oval(b,m,elbow,.294,.31,.327);
  b.pipe([elbow,mix(elbow,hand,.32),near,hand],.318,m,b.fine?12:8,.19);
  for(const [t,r] of [[.096,.338],[.25,.331],[.77,.273]]){
    b.line(mix(elbow,hand,t),mix(elbow,hand,t+.054),r,rim,r*.98,9);
  }
  blade(b,iron,rim,[elbow[0],elbow[1]-.023,elbow[2]],[elbow[0]+s*.346,elbow[1]+.01,elbow[2]-.357],
    [elbow[0]+s*.381,elbow[1]+.651,elbow[2]-.689],.194);
  oval(b,iron,hand,.228,.296,.236);
  const [x,y,z]=hand;
  for(let i=0;i<4;i++){
    const h=y-.167+.117*i;
    b.pipe([[x+s*.176,h,z-.04],[x+s*.177,h+.03,z+.144],[x+s*.038,h+.046,z+.223],[x-s*.119,h,z+.203]],
      .063,i===3?rim:m,b.fine?7:4,.041);
  }
  b.line([x-s*.17,y+.158,z-.168],[x-s*.131,y+.104,z+.166],.094,m,.062,6);
}
function glaive(b,s,hand,rim,key=false){
  const x=hand[0],z=hand[2];
  b.line([x,1.26,z],[x,10.497,z],.081,iron,.076,9);
  for(const y of [1.32,1.53,hand[1]-.62,hand[1]+.523,9.587,9.823,10.021]){
    b.drum(x,y,z,.139,.118,rim,9,.104);
  }
  if(key){
    for(const r of [.478,.695])b.hoop(x,10.873,z,r,.067,rim,true,21,1.26);
    b.jewel(x,10.855,z,.14,.587,cold);
    blade(b,steel,rim,[x,11.572,z],[x+.129,12.213,z],[x,12.649,z],.194);
    for(const [h,w] of [[1.661,.626],[1.998,.384],[2.277,.717]])b.box(x-s*w/2,h,z,w,.135,.168,rim);
  }else{
    blade(b,steel,rim,[x,9.938,z],[x+s*.847,11.083,z],[x+s*.338,13.251,z-.329],.479,.37);
    blade(b,steel,rim,[x,10.282,z],[x-s*.747,10.037,z],[x-s*.717,9.17,z],.181);
    wire(b,t=>[x+s*.633*sin(PI*t),10.267+1.671*t,z+.009],.062,rim,14,.02);
    b.jewel(x,10.096,z+.092,.126,.347,blood,.751);
  }
}
function wings(b,s,m,rim){
  for(let i=0;i<6;i++){
    const root=[s*(.553+.08*i),7.013+.292*i,-.503];
    const end=[s*(2.349+.195*sin(i*.89)-.213*i),13.452-i*.526,-1.28+.18*i];
    const mid=[s*(3.816-.211*i),10.418-.381*i,-1.182+.131*i];
    blade(b,i%2?m:iron,rim,root,mid,end,.433-.031*i,.715);
    if(b.fine)wire(b,t=>{
      const a=mix(mix(root,mid,t),mix(mid,end,t),t);
      return [a[0],a[1],a[2]+.22*sin(PI*t)];
    },.036,brass,13,.007);
  }
}
function aura(b,rim){
  const y=10.871,z=-.902;
  for(const r of [1.673,1.837])b.hoop(0,y,z,r,.05,rim,true,32);
  radial(21,(a,i)=>{
    const x=sin(a),h=cos(a),extent=i%3===0?2.36:2.055;
    b.line([1.66*x,y+1.66*h,z],[extent*x,y+extent*h,z],.07,rim,.008);
  });
}
function regalia(b,m,rim,gem){
  const v=b.v;
  if(v===1||v===4)aura(b,rim);
  if(v===4){
    b.turn(0,7.61,1.414,[[0,.437],[.276,.578,rim],[.679,1.063,m],[.914,1.214,rim],
      [.993,1.189],[.998,1.079,brass],[.935,1.056,iron],[.937,.021,blood]],iron,21,.58);
    b.hoop(0,8.448,1.414,1.177,.054,rim,false,19,.58);
    b.jewel(0,8.88,1.414,.138,.604,blood);
  }
  for(const s of sides){
    const high=s===1;
    const h=([high?8.21:6.96,high?7.46:8.365,high?7.655:6.83,high?8.834:7.148,
      7.887,high?8.124:7.435,high?6.927:7.848])[v];
    const x=s*[high?1.876:.863,high?1.84:.682,high?1.924:1.55,high?.556:1.865,
      .725,high?.624:.981,high?1.55:.701][v];
    const hand=[x,h,v===4?1.561:1.146];
    const elbow=[s*(v===4?1.557:1.654),Math.min(7.93,Math.max(7.172,h-.56)),high?.308:.462];
    shoulders(b,s,m,rim);
    arm(b,s,m,rim,elbow,hand);
    if(v<=2&&high)glaive(b,s,hand,rim,v===1);
    if(v===2)wings(b,s,m,rim);
    if(v===3){
      // A herald with a recurved signal horn and a banner standard.
      if(high){
        b.pipe([[.09,10.093,.838],[.395,9.858,1.166],hand,[1.229,8.952,1.324],
          [1.92,9.508,1.191],[2.243,9.988,1.117]],.079,brass,11,.389);
        b.line([2.162,9.878,1.134],[2.324,10.071,1.087],.388,rim,.493,15);
      }else{
        glaive(b,s,hand,rim);
        for(let i=0;i<3;i++)blade(b,i===0?wine:m,rim,[x,10.011,1.032],
          [x-.555-.177*i,8.392,.688],[x-.754-.147*i,5.984+.72*i,.047],.325);
      }
    }
    if(v===5){
      const highHand=[s*2.114,9.231,-.638];
      arm(b,s,m,rim,[s*2.064,7.114,-.71],highHand,true);
      blade(b,steel,rim,highHand,[s*2.942,10.781,-.869],[s*1.802,12.624,-.944],.292);
    }
    if(v===5||(!high&&(v===0||v===2))||(v===6&&high)){
      const len=v===6?1.689:v===2?4.142:3.691;
      b.line([x,h-.337,1.146],[x,h+.532,1.146],.092,rim,.083,7);
      b.jewel(x,h+.543,1.146,.146,.271,rim);
      b.line([x-.396,h-.342,1.146],[x+.396,h-.342,1.146],.082,rim,.064,6);
      blade(b,steel,rim,[x,h-.318,1.146],[x+s*.396,h-len*.587,1.489],[x+s*.152,h-len,1.05],.216);
    }
    if(v===6){
      blade(b,iron,rim,[s*.796,8.141,-.606],[s*2.251,10.41,-.741],[s*1.787,11.694+.677*s,-1.285],.266);
    }
  }
}

export function monument(b){
  const m=surfaces[b.v],rim=[gold,bronze,gold,brass,gold,brass,bronze][b.v];
  const gem=[blood,cold,blood,window,blood,cold,brass][b.v];
  dais(b,m,rim);
  for(const s of sides)legs(b,s,m,rim);
  mantle(b,b.v===1||b.v===3?wine:slate,rim);
  cuirass(b,m,rim,gem);
  helm(b,m,rim,gem);
  regalia(b,m,rim,gem);
}

// Small street figures share the sculpted surfaces, but use ordinary clothing,
// a shorter helmet and a moving stance. The load, weapon or cloak determines
// the authored depth of each figure in its original placement box.
export function resident(b){
  const v=b.v;
  const cloth=[slate,iron,wine,black,russet,patina,bronze,iron][v];
  const trim=v%2===0?brass:steel;
  const guard=[1,3,4,7].includes(v);
  const reach=v===3||v===7;
  const step=[.52,.31,.375,.541,.522,.58,.34,.31][v];
  for(const s of sides){
    const x=s*(v===4?.85:.56),z=s*step;
    shell(b,black,[[0,x,z+.18,.245,.47],[.16,x,z+.18,.265,.47],[.42,x,z,.227,.259],[.57,x,z,.212,.232]],7);
    shell(b,guard?iron:slate,[[.28,x,z,.183,.208],[.62,x,z,.195,.221],
      [1.32,x,z*.8,.31,.327],[1.97,s*.54,z*.62+.24,.248,.239],
      [2.26,s*.54,z*.62+.29,.261,.275],[3.18,s*.476,z*.32,.374,.363],[4.12,s*.411,0,.392,.418]],7);
    if(guard){
      blade(b,cloth,trim,[x,.42,z+.192],[x,1.176,z*.76+.422],[s*.54,2.4,z*.59+.52],.294);
      b.jewel(s*.54,2.034,z*.62+.488,.209,.676,trim);
    }
    const hand=[s*(v===6?.92:s>0?1.38:.662),s>0?(reach?5.39:4.876):v===6?4.738:4.056,1.017];
    const elbow=[s*1.221,4.474,.374];
    b.pipe([[s*.954,5.878,0],elbow,hand],.311,cloth,7,.191);
    b.line(elbow,mix(elbow,hand,.74),.274,iron,.232,8);
    b.line(mix(elbow,hand,.71),mix(elbow,hand,.8),.247,trim,.233,9);
    oval(b,black,hand,.216,.259,.236);
    oval(b,guard?iron:cloth,[s*.948,5.691,.016],.431,.462,.515);
    if(guard)blade(b,iron,trim,[s*.816,5.543,.168],[s*1.408,5.951,.037],[s*1.641,6.41,-.347],.335);
    if(s>0&&guard){
      if(v===3){
        b.line([.069,4.157,1.18],[1.69,5.736,1.006],.128,iron,.154,7);
        b.line([1.52,5.529,1.016],[2.114,6.249,1.408],.14,trim,.068,8);
        b.box(1.632,5.708,1.03,.82,.304,.212,iron,0,0,.886);
        b.jewel(1.995,6.134,.994,.072,.113,blood);
      }else if(v===4){
        blade(b,steel,brass,hand,[1.928,3.813,1.461],[1.299,1.63,.873],.241);
      }else{
        b.line([1.38,0,1.017],[1.38,6.63,1.017],.073,brass);
        blade(b,steel,trim,[1.38,6.44,1.017],[1.971,7.297,.984],[1.373,8.513,.82],.279);
      }
    }
  }
  shell(b,cloth,[[3.48,0,0,.84,.623],[3.936,0,0,.911,.587],[4.39,0,0,.651,.471],[5.024,0,0,.849,.575],
    [5.516,0,0,.969,.633],[5.878,0,0,.913,.586],[6.212,0,0,.452,.417]],9);
  for(const y of [4.1,4.34,5.982])b.hoop(0,y,0,y>5?.78:.819,.061,y===4.1?trim:iron,false,12,.713);
  if(!guard||v===7){
    const hem=v===5?.124:v===0?.493:1.55;
    shell(b,cloth,[[hem,0,-.071,1.176,.929],[hem+.26,0,-.059,1.178,.927],
      [2.728,0,0,1.01,.717],[4.078,0,0,.84,.591]],18,
      ([x,y,z],a,i)=>[x*(1+.085*sin(7*a)),y+.086*sin(4*a),z+.069*sin(7*a)+.02*i]);
  }
  for(const s of sides){
    if(guard)for(let i=0;i<4;i++)wire(b,t=>[s*(.712+i*.062)*t,4.517+.287*i+.366*t*t,
      .574+.042*i-.35*t*t],.084,i===3?trim:iron,7,.028);
    wire(b,t=>[s*(.882-.738*t),5.96-.851*t,.278+.417*t],.046,trim,8);
  }
  // A windblown, split coat leaves the leading leg visible. Its length
  // also keeps the small figures from being stretched front to back.
  for(const s of sides){
    const trail=guard?2.36:1.814;
    const fabric=v===3||v===4?wine:v===0||v===5?cloth:slate;
    const at=(u,t)=>{
      const x=s*(.038+u*(.93+.381*t)+.112*t),r=.091*sin(PI*3*u+.717*t);
      return [x,5.932-t*(4.59-.831*u+.368*s)-.12*u,-.533-t**1.63*(trail-.6)+r+.392*u*u];
    };
    for(let i=0;i<8;i++)for(let j=0;j<5;j++){
      const pts=[at(i/8,j/5),at((i+1)/8,j/5),at((i+1)/8,(j+1)/5),at(i/8,(j+1)/5)];
      b.face(fabric,...(s===1?pts:pts.reverse()));
    }
    wire(b,t=>at(.979,t),.039,brass,8,.014);
  }
  if(v===6)b.box(0,4.914,1.343,1.735,1.38,1.01,bronze);
  const peaked=guard?8.08:7.566;
  shell(b,guard?iron:cloth,[[5.969,0,.04,.392,.407],[6.301,0,.082,.518,.493],
    [6.818,0,.039,.544,.565],[7.163,0,-.096,.526,.521],[7.418,0,-.262,.327,.352],
    [peaked,0,guard?-.76:-.418,.077,.139]]);
  shell(b,black,[[6.013,0,.367,.184,.259],[6.532,0,.371,.4,.324],[6.939,0,.272,.441,.388],[7.043,0,.193,.358,.325]]);
  for(const s of sides){
    const mid=[s*.432,6.964,.538];
    b.line([s*.048,6.763,.698],mid,.036,guard?blood:brass,.012,5);
    blade(b,guard?steel:bronze,trim,[s*.398,6.82,.452],[s*.331,6.593,.749],[s*.115,6.053,.662],.105);
    if(b.fine)wire(b,t=>[s*(.079+.385*t),6.866+.192*t,.704-.186*t*t],.051,trim,9,.022);
  }
  if(guard)blade(b,iron,trim,[0,6.897,.621],[0,7.424,.781],[0,peaked,-.731],.174);
  if(b.fine){
    b.jewel(0,5.245,.699,.173,.421,trim);
    for(let i=0;i<6;i++)b.jewel(.316*(i-2.5),4.221,.616-.059*(i-2.5)**2,.077,.174,brass);
  }
}
