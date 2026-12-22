import {
  iron,
  black,
  steel,
  slate,
  brass,
  gold,
  bone,
  wood,
  red,
  green,
  wine,
  ash,
  window,
  blood,
  glass,
  PI,
  TAU,
  sin,
  sides,
  row,
  radial,
  polar
} from "./form.mjs";
import { plane, talon, niche, seal, wire, chain } from "./filigree.mjs";

function galleries(b,n,r,tiers,pit) {
  const {h,v,trim}=b;
  const span=TAU/n;
  // The arcades follow the local tangent. Leave two unobstructed approaches
  // through the terraces, with darker windows beneath the upper seating.
  radial(n,(a,i)=>{
    const centre=a+span/2;
    const p=plane(polar(centre,r*.948,h*.124),centre);
    if(!pit&&(i===0||i===n/2)) {
      for(const s of sides) {
        const x=s*r*span*.42;
        const q=plane(p(x,0,0),centre);
        talon(b,q,.29,h*.57,-s*.62,black,trim);
        b.lantern(...q(0,h*.23,.18),.152,.531,b.light);
      }
      return;
    }
    niche(b,p,r*span*.664,h*.322,i%3?black:b.light);
    const point=(t,y,r0)=>polar(a+t*span,r*r0,h*y);
    if(pit) {
      talon(b,plane(point(.11,.35,.86),centre+PI/2),.159,h*.333,.52,v===4?bone:iron,trim);
      wire(b,t=>point(t,.448,.812),.046,brass,7);
    } else {
      // Separate seat lips, narrow aisles and a continuous brass balustrade.
      for(let j=0;j<tiers;j++) {
        const y=.161+.323*(j+1)/tiers,r0=.588+.33*j/tiers;
        b.line(point(.07,y,r0),point(.93,y,r0),.033,j%2?black:brass);
        if(v!==5 || j%2===0) b.line(point(.5,y,r0+.004),point(.5,y,r0+.31/tiers),.023,black);
      }
      if(v!==5) {
        for(const q of [.106,.894]) b.line(point(q,.457,.914),point(q,.554,.924),.041,iron);
        wire(b,t=>point(t,.554,.924),.038,steel,4);
      }
      if(i%3===0) {
        talon(b,plane(point(0,.499,.917),a+PI/2),.391,h*(v===6?.19:.39),.997,iron,trim);
        for(const s of sides) wire(b,t=>point(s*.233*sin(t*PI),.542+t*.245,.927-.033*t),.047,trim,9,.013);
      }
    }
    b.line(point(0,.121,.966),point(0,.486,.928),pit?.046:.097,black,.029,5);
  });
  if(pit) {
    for(const f of [.56,.585,.606]) b.hoop(0,h*.173,0,r*f,.017,f===.585?steel:trim,false,24);
  } else seal(b,0,h*.167,0,r*.302,10);
}

function stalls(b,n) {
  const {v,w,h,d,trim}=b;
  row(n,(q,i)=>{
    const y=((n-i)*h/(n+1))*(v%2?.71:1)+.043;
    row(6,(u,j)=>{
      const x=u*w,z=q*d;
      const p=plane([x,y,z]);
      const cover=(i+j+v)%3?iron:wine;
      wire(b,t=>p(.36*Math.cos(PI*t),.03+.124*sin(PI*t),-.132),.065,cover,9,.065);
      for(const s of sides) {
        wire(b,t=>p(s*.387,.137*sin(t*PI),.182-.356*t),.031,trim,7,.029);
        b.drum(...p(s*.388,0,.172),.044,.096,brass,5,.029);
      }
    });
  });
  row(6,u=>niche(b,plane([-u*w,.1,-d*.502],PI),.84,h*(v%2?.42:.63),black));
}

function armour(b,y,m) {
  // Overlapping plackarts, shoulder lames, a ribbed gorget and the two
  // cheek guards of a crested mask. Keep the decapitated statue headless.
  for(const s of sides) {
    for(let i=0;i<6;i++) {
      const a=y+4.68+i*.303;
      const width=.81+.053*i;
      wire(b,t=>[s*width*t,a+.29*t*t,.622+.031*i-.371*t*t],.112,m,12,.062);
      wire(b,t=>[s*width*t,a+.184+.29*t*t,.654+.031*i-.379*t*t],.024,i%2?steel:brass,11,.011);
    }
    for(let i=0;i<3;i++) {
      const p=plane([s*(1.005+i*.212),y+6.53-i*.118,.182-i*.1]);
      talon(b,p,.441-i*.041,1.169-i*.092,s*(.42+.163*i),m,b.trim);
      wire(b,t=>p(s*.461*Math.cos(t*PI),.336*sin(t*PI),.258),.081,steel,11,.046);
    }
    if(b.v!==6||b.k==="citizen") {
      talon(b,plane([s*.316,y+7.204,.452]),.224,.939,s*.216,black,steel);
      wire(b,t=>[s*(.026+.526*t),y+7.751+.23*t,.669-.42*t*t],.061,b.trim,9,.022);
      wire(b,t=>[s*(.034+.263*t),y+7.684+.103*t,.678-.077*t],.037,b.light,5,.014);
    }
    const knee=[s*.65,y+2.19,s*.331+.28];
    talon(b,plane([s*.54,y+.321,s*.282+.312]),.355,2.1,s*.114,iron,steel);
    b.hoop(...knee,.39,.046,b.trim,true,11);
    for(let i=0;i<4;i++) {
      const q=plane([s*(.159+i*.199),y+3.146+.164*i,.801-.084*i]);
      talon(b,q,.175,1.247,-.091*s,i%2?iron:m,b.trim);
    }
  }
  for(const y0 of [4.3,4.52,6.97]) b.hoop(0,y+y0,0,y0>6?.762:1.123,.059,b.trim,false,13,.689);
}

function column(b,n,r) {
  const {trim,h,k}=b;
  for(const f of [.07,.103,.117,.681,.718,.746]) {
    const rr=r*(f<.2?.842:f<.71?(k==="mast"?.297:.584):.726);
    b.hoop(0,h*f,0,rr,.033,trim,false,17);
  }
  radial(n,(a,i)=>{
    const p=plane(polar(a,.758*r,h*.087),a);
    niche(b,p,.399*r,h*.421,i%2?black:b.light);
    talon(b,plane(polar(a,.631*r,h*.616),a+PI/2),.169,h*.266,.291,black,steel);
    for(const s of sides) {
      wire(b,t=>polar(a+s*.146*sin(t*PI),r*(.806-(k==="mast"?.534:.25)*t),h*(.09+.61*t)),.041,
        s>0?iron:brass,14,.017);
    }
  });
}

function offerings(b) {
  const {w,d,trim}=b;
  for(const s of sides) {
    row(5,(u,i)=>niche(b,plane([u*w*.666,.23,s*d*.384],s<0?PI:0),.306,.672,i%2?black:trim));
    for(const e of sides) {
      const x=s*w*.382,z=e*d*.311;
      b.turn(x,.178,z,[[0,.163],[.067,.151],[.128,.104,trim],[.674,.078],[.739,.133,trim],[.826,.149]],iron,11);
      b.hoop(x,.853,z,.136,.013,brass,false,11);
    }
    chain(b,plane([0,.963,s*d*.442]),w*.74,.422,13);
    if(b.v===2||b.v===4) talon(b,plane([s*.949,1.114,-.695]),.229,1.096,-s*.58,black,brass);
  }
  if(b.v===1||b.v===0) {
    b.hoop(0,1.683,0,.876,.041,trim,false,18);
    radial(14,a=>wire(b,t=>polar(a+t*.176,.277+.59*t,1.207+.467*t),.027,steel,7,.013));
  }
}
function arena(b) {
  const { w, h, d, k, v, trim, light } = b;
  const pit = k === "pit",
    r = w / 2,
    n = pit ? 10 + v * 2 : 18 + v * 2;
  b.drum(0, 0, 0, r, h * 0.122, black, n, r * 0.984);
  b.drum(0, h * 0.123, 0, r * 0.78, h * 0.031, pit ? (v === 3 ? wine : black) : slate, n);
  b.hoop(0, h * 0.158, 0, r * 0.49, r * 0.014, v === 1 ? red : trim, false, n);
  if (!pit) {
    b.hoop(0, h * 0.158, 0, r * 0.32, 0.052, brass, false, 16);
    radial(6, (a, i) =>
      b.face(
        i % 2 ? brass : iron,
        polar(a - 0.53, 0.673, h * 0.159),
        polar(a + 0.53, 0.673, h * 0.159),
        polar(a, 2.44, h * 0.159)
      )
    );
  }
  const start = pit ? 0.632 : 0.588,
    tiers = pit ? 1 : 3 + (v % 3);
  if(b.fine) galleries(b,n,r,tiers,pit);
  radial(n, (a, i) => {
    const angle = TAU / n;
    const point = (u, y, r0) => polar(a + u * angle, r0 * r, h * y);
    if (!pit && (i === 0 || i === Math.floor(n / 2))) {
      b.arch(...point(0.5, 0.12, 0.781), r * 0.259, h * 0.398, brass, 0.162);
      return;
    }
    for (let j = 0; j < tiers; j++) {
      const y = 0.161 + (0.323 * j) / tiers,
        t = y + 0.323 / tiers;
      const inner = start + (0.33 * j) / tiers,
        outer = inner + 0.33 / tiers;
      b.face(j === 0 ? iron : slate, point(0, y, inner), point(1, y, inner), point(1, t, inner), point(0, t, inner));
      b.face(i % 5 ? iron : trim, point(0, t, inner), point(0, t, outer), point(1, t, outer), point(1, t, inner));
      if (!pit && j === 0)
        b.box(...point(0.5, y + 0.043, inner - 0.008), 0.391, 0.079, 0.081, i % 3 ? black : light, a + angle / 2);
    }
    b.face(
      i % 4 ? black : slate,
      point(0, 0.104, 0.963),
      point(1, 0.104, 0.963),
      point(1, 0.484, 0.919),
      point(0, 0.484, 0.919)
    );
    b.line(point(0, 0.493, 0.927), point(1, 0.493, 0.927), r * 0.022, trim);
    if (pit) {
      if (v === 4 || v === 0)
        b.line(point(0.5, 0.422, 0.766), point(0.5, 0.892, 0.464), 0.133, v === 4 ? bone : steel, 0.011);
      if (v === 2 || v === 1) b.line(point(0, 0.415, 0.762), point(0, 0.415, 0.013), 0.045, brass);
      if (v === 2 && i === 0) b.hoop(0, 0.622, 0, 1.164, 0.057, steel, false, 12);
      if (v === 3) b.jewel(...point(0.5, 0.603, 0.833), 0.136, 0.573, blood);
      return;
    }
    if (i % 3 === 0) {
      b.turn(
        ...point(0, 0.102, 0.946),
        [
          [0, 0.467],
          [h * 0.47, 0.362],
          [h * 0.494, 0.433, trim],
          [h * (v === 6 ? 0.59 : 0.857), 0]
        ],
        iron,
        5
      );
      b.cloth(...point(0, 0.568, 0.998), r * 0.129, h * 0.275, v === 2 ? green : red, a);
      if (v === 1 || v === 2)
        b.blade(...point(0.5, 0.381, 0.905), 1.69, h * 0.526, v === 2 ? bone : iron, a + PI / 2, 0.233);
    }
    if (v === 3 || (v === 4 && i % 3 === 0)) {
      b.line(point(0, 0.292, 0.969), point(0, 0.739, 0.957), 0.05, gold);
      b.face(
        i % 2 ? red : wine,
        point(0, 0.747, 0.96),
        point(1, 0.747, 0.96),
        point(1, 0.658, 0.594),
        point(0, 0.658, 0.594)
      );
      b.line(point(0, 0.747, 0.96), point(0, 0.658, 0.594), 0.059, trim);
    }
    if (v === 5 || v === 0) {
      b.arch(...point(0.5, 0.482, 0.907), r * angle * 0.821, h * (v === 5 ? 0.312 : 0.163), trim, 0.057);
      b.line(point(0.5, 0.479, 0.927), point(0.5, 0.731, 0.848), 0.128, v === 5 ? bone : steel, 0.012);
    }
  });
}
function tribune(b) {
  const { w, h, d, v, trim } = b;
  const n = 4 + v;
  if(b.fine) stalls(b,n);
  row(n, (q, i) => {
    const top = (((n - i) * h) / (n + 1)) * (v % 2 ? 0.71 : 1);
    b.box(0, top * 0.5, q * d, w, top, d / n, slate);
    b.box(0, top, q * d, w + 0.062, 0.069, d / n - 0.018, trim);
    if (v === 2 || v === 4)
      row(6, (u, j) => b.box(u * w, top + 0.128, q * d, 0.631, 0.214, 0.238, (i + j) % 3 ? iron : wine));
  });
  if (v === 1 || v === 3) {
    for (const s of sides) b.drum(s * 0.46 * w, 0, -0.361 * d, 0.119, h, brass, 5, 0.076);
    row(6, (q, i) => b.box(q * w, h, -d * 0.113, w / 6 - 0.017, 0.114, d * 0.727, i % 2 ? trim : red, 0, 0.136));
    b.cloth(0, h - 0.065, d * 0.248, w * 0.223, h * 0.391, wine);
  }
}
function effigy(b) {
  const { v, k, trim } = b;
  const person = k === "citizen",
    m = person
      ? [wood, iron, wine, black, steel, green, slate, brass][v]
      : [iron, green, bone, slate, brass, black, ash][v];
  if (!person)
    b.turn(
      0,
      0,
      0,
      [
        [0, 2.6],
        [0.26, 2.5, trim],
        [0.74, 2.1, slate],
        [0.89, 2.29, brass]
      ],
      black,
      8,
      0.771
    );
  const y = person ? 0 : 0.83;
  if(b.fine) armour(b,y,m);
  for (const s of sides) {
    const foot = [s * 0.57, y + 0.21, s * 0.296],
      knee = [s * 0.65, y + 2.19, s * 0.331 + 0.28],
      thigh = [s * 0.422, y + 4.59, 0];
    b.box(foot[0], foot[1], foot[2] + 0.143, 0.61, 0.41, 0.956, black, s * 0.14);
    b.pipe([foot, knee, thigh], 0.316, m, 5, 0.47);
    b.jewel(...knee, 0.407, 0.896, trim);
    if (!person) b.blade(...knee, s * 0.411, 1.235, iron);
  }
  b.turn(
    0,
    y,
    0,
    [
      [3.81, 0.974],
      [4.42, 1.16, m],
      [4.57, 1.21, trim],
      [5.41, 0.844, m],
      [6.62, 1.35, m],
      [6.863, 1.2, trim],
      [7.29, 0.387, m]
    ],
    black,
    7,
    0.665
  );
  b.jewel(0, y + 6.48, 0.897, 0.31, 0.881, trim);
  if (v !== 6 || person) {
    b.turn(
      0,
      y + 7.13,
      0,
      [
        [0, 0.392],
        [0.407, 0.656, bone],
        [0.927, 0.648, m],
        [1.22, 0.526, m],
        [v === 1 || v === 3 ? 2.459 : 1.591, 0, trim]
      ],
      m,
      6,
      0.993
    );
    for (const s of sides) {
      b.line([s * 0.091, y + 7.622, 0.592], [s * 0.389, y + 7.734, 0.542], 0.051, person ? brass : b.light, 0.019);
      if (!person) b.blade(s * 0.372, y + 7.493, 0, s * 0.667, 0.969 + v * 0.108, trim);
    }
  }
  if (!person || v % 2 === 0) b.cloth(0, y + 4.551, 0.773, 1.263, v === 4 ? 3.443 : 2.731, v % 2 ? green : red);
  for (const s of sides) {
    const shoulder = [s * 1.14, y + 6.641, 0],
      elbow = [s * 1.648, y + 5.23, 0.721];
    const hand = [s * (v === 4 ? 0.728 : 1.551), y + (v === 3 ? 7.292 : v === 1 ? 6.191 : 5.548), 1.317];
    b.jewel(...shoulder, 0.705, 1.094, trim);
    b.pipe([shoulder, elbow, hand], 0.374, m, 6, 0.243);
    b.jewel(...hand, 0.38, 0.666, black);
    if (v === 5 && !person)
      b.pipe(
        [
          [s * 0.98, y + 6.31, -0.317],
          [s * 1.941, y + 5, -1.139],
          [s * 2.174, y + 6.841, -1.207]
        ],
        0.261,
        bone,
        5,
        0.126
      );
    if (v === 2 || (v === 3 && !person)) {
      b.blade(s * 1.041, y + 4.67, -0.631, s * 2.437, 5.597, m, 0, 0.232);
      b.curve((t) => [s * (1.031 + 2.074 * sin(PI * t)), y + 5.441 + t * 4.283, -0.831], 0.177, trim, 6, 0.029);
    }
    if ((s > 0 || v === 2) && (v < 3 || v === 7 || (v === 6 && !person))) {
      const x = hand[0],
        z = hand[2];
      b.line([x, y + 0.231, z], [x, y + 8.572, z], 0.085, brass);
      if (v === 1) b.hoop(x, y + 8.338, z, 0.615, 0.108, gold, true);
      else b.blade(x, y + 7.739, z, s * 0.932, 2.43, steel);
    }
  }
  if (v === 4)
    b.turn(
      0,
      y + 5.638,
      1.48,
      [
        [0, 0.468],
        [0.766, 1.621, trim],
        [0.787, 1.421, blood]
      ],
      black,
      8
    );
  if (v === 1) b.hoop(0, y + 7.77, -0.953, 1.89, 0.089, gold, true, 16);
  if (v === 6 && person) b.box(0, y + 5.734, 1.572, 2.859, 2.077, 1.38, wood);
  if (v === 5 && person) b.drum(0, 0, 0, 1.36, 5.106, green, 8, 0.883);
}
function pillar(b) {
  const { k, v, w, h, trim, light } = b;
  const mono = k === "obelisk",
    mast = k === "mast";
  const radius = w * 0.5,
    n = [6, 8, 5, 4, 7, 9][v],
    cap = v === 1 || v === 5 || mast;
  if(b.fine) column(b,n,radius);
  b.turn(
    0,
    0,
    0,
    [
      [0, radius],
      [0.17, radius, trim],
      [0.34, radius * 0.79],
      [0.5, radius * 0.813, trim],
      [h * 0.71, radius * (mast ? 0.239 : 0.53)],
      [h * 0.741, radius * 0.666, trim],
      [h * 0.78, radius * 0.726],
      [h, cap ? radius * 0.524 : 0, mono ? iron : black]
    ],
    mono ? black : slate,
    n
  );
  radial(n, (a, i) => {
    const p = (r, t, q = 0) => polar(a + t * q, r * radius, h * t);
    if (v === 2 || v === 4)
      b.curve(
        (t) => p(0.81 - 0.26 * t, 0.047 + 0.779 * t, v === 4 ? 0.772 : 0.399),
        0.069,
        v === 4 ? bone : steel,
        6,
        0.047
      );
    else if (i % 2 === 0) b.line(p(0.827, 0.08), p(0.57, 0.692), 0.05, trim, 0.021);
    if (mono && i % 2 === 0) b.jewel(...p(0.708, 0.341), 0.091, h * 0.187, light);
  });
  if (v === 3 || (v === 0 && mono)) b.hoop(0, h * 0.628, 0, 0.91, 0.057, brass, true);
  if (mast) {
    b.lantern(0, h, 0, 0.383, 0.97, light);
    for (const s of sides) {
      const x = s * (v === 2 ? 1.46 : 0.958);
      b.line([0, h * 0.774, 0], [x, h * 0.864, 0], 0.073, brass);
      if (v === 1 || v === 3) b.lantern(x, h * 0.859, 0, 0.193, 0.691, window);
      else b.cloth(x * 0.797, h * 0.848, 0, 0.56, h * 0.293, red);
    }
  }
}
function altar(b) {
  if(b.fine) offerings(b);
  const { v, w, h, d, trim, light } = b;
  b.box(0, 0.1, 0, w, 0.2, d, slate);
  b.box(0, 0.54, 0, w * 0.691, 0.917, d * 0.763, v === 5 ? bone : black);
  b.box(0, 1.087, 0, w * 0.927, 0.255, d * 0.937, trim);
  if (v === 0 || v === 1)
    b.turn(
      0,
      1.204,
      0,
      [
        [0, 0.28],
        [0.48, 0.865, brass],
        [0.52, 0.762, v === 1 ? gold : blood]
      ],
      iron,
      8
    );
  if (v === 2 || v === 4) b.arch(0, 0.411, -d * 0.382, w * 0.771, 1.433, brass, 0.093);
  if (v === 3 || v === 5) b.box(0, 1.236, 0, w * 0.738, 0.429, d * 0.516, v === 5 ? bone : steel);
  if (v === 0) for (const e of sides) b.blade(e * 0.727, 1.048, -0.462, e * 0.578, 1.043, steel);
  if (v === 4) b.jewel(0, 1.496, -0.283, 0.266, 0.937, glass);
  if (v === 5) row(6, (q, i) => b.jewel(2.093 * q, 1.494, 0.293 * sin(i), 0.134, 0.349, bone));
  if (v === 3) b.box(0, 1.514, 0, 1.744, 0.078, 0.538, brass);
  row(3, (u, i) => b.box(w * u * 0.846, 0.573, d * 0.391, 0.091, 0.47, 0.121, i === 1 ? trim : iron));
  for (const s of sides) b.lantern(s * w * 0.382, 1.16, d * 0.302, 0.092, 0.567, light);
}
function growth(b) {
  const { w, h, d, v } = b;
  if(b.fine) radial(11,(a,i)=>{
    const spine=t=>polar(a+t*(v===4?1.31:.361),.763+.493*sin(t*PI),.286+t*(1.416+.45*sin(i)));
    wire(b,spine,.118,wine,16,.014);
    for(let j=0;j<4;j++) {
      const p=plane(spine(.24+j*.16),a+PI/2);
      talon(b,p,.095,.379,.205,v%2?red:bone,brass);
    }
  });
  b.turn(
    0,
    0,
    0,
    [
      [0, 1.34],
      [0.432, 1.48, wine],
      [0.634, 1.17, red],
      [0.83, 0.34, black]
    ],
    red,
    9
  );
  if (v === 2 || v === 1)
    b.turn(
      0,
      0.339,
      0,
      [
        [0, 0.378],
        [0.811, 0.797],
        [2.012, 1.061, red],
        [2.423, 0.791, wine],
        [3.356, 0.127, red]
      ],
      wine,
      8
    );
  radial(6 + v, (a, i) => {
    const A = (t) =>
      polar(
        a + t * (v === 4 ? 1.88 : 0.391),
        0.717 + 0.683 * sin(t * PI) - t * (v % 2 ? 0.527 : 0.147),
        0.318 + t * (2.077 + 0.781 * sin(i * 1.722))
      );
    if (v === 6) b.line(polar(a, 0.481, 0.23), polar(a, 1.21, 2.113 + 0.772 * sin(i)), 0.211, bone, 0.018);
    else b.curve(A, 0.164, v === 0 || v === 5 ? bone : red, 7, 0.019, 5);
    if (v === 2 || v === 4) b.face(wine, A(0.83), A(0.151), [0, 1.652, 0]);
    if (v === 3 || v === 1) b.jewel(...A(0.723), 0.31, 0.831, v === 3 ? glass : bone);
    if (v === 5) b.line(polar(a, 0.837, 0.661), polar(a, 0.38, 1.693), 0.153, bone, 0.02);
  });
}
function tank(b) {
  const { v, h, w, trim, light } = b;
  for (const s of v === 4 ? sides : [0]) {
    const x = s * 0.86,
      r = s ? 0.67 : 1.274;
    if(b.fine) {
      for(const f of [.161,.182,.763,.799]) b.hoop(x,h*f,0,r*.86,.031,brass,false,16);
      radial(s?5:10,(a,i)=>{
        const p=plane(polar(a,.811*r,.869,x,0),a);
        niche(b,p,r*.337,h*.521,i%2?glass:trim);
        wire(b,t=>polar(a+.36*sin(t*PI),r*(.818+.12*sin(PI*t)),h*(.157+.66*t),x,0),.042,steel,17,.028);
      });
    }
    b.turn(
      x,
      0,
      0,
      [
        [0, r],
        [0.3, r, trim],
        [0.67, r * 0.763, iron],
        [0.86, r * 0.842, trim],
        [h * 0.777, r * 0.771, [glass, wine, green, black, glass, green, slate][v]],
        [h * 0.801, r * 0.874, trim],
        [h * 0.919, r * 0.632, iron],
        [h * 0.932, r * 0.396, v === 5 ? black : trim]
      ],
      black,
      8
    );
    radial(4 + v, (a, i) => {
      const p = (u, t) => polar(a, u * r, t * h, x, 0);
      if (v === 2 || v === 5)
        b.curve((t) => p(0.699 + 0.39 * sin(t * PI), 0.161 + t * 0.743), 0.093, v === 2 ? bone : trim, 6, 0.039);
      else b.pipe([p(0.86, 0.141), p(0.944, 0.277), p(0.839, 0.632), p(0.86, 0.861)], 0.083, i % 2 ? trim : iron);
      if (i % 2 === 0) b.line(p(0.86, 0.278), p(0.829, 0.581), 0.029, light);
    });
    if (v === 6 || v === 3)
      b.pipe(
        [
          [x, h * 0.891, 0],
          [x + 0.26, h * 1.016, 0],
          [x + 1.327, h * 0.992, 0],
          [x + 1.575, h * 0.841, 0],
          [x + 1.575, 0.291, 0]
        ],
        0.155,
        brass,
        6
      );
  }
}
export const relics = {
  arena,
  pit: arena,
  tribune,
  citizen: effigy,
  colossus: effigy,
  pillar,
  mast: pillar,
  obelisk: pillar,
  altar,
  growth,
  tank
};
