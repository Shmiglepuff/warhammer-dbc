import { iron, black, steel, brass, gold, bone, sides, radial, polar, row, sin, cos } from "./form.mjs";

// Detail work attached to the original pivots. These parts never introduce extra draws.
export function fittings(b) {
  const { k,w,h,d,v,trim,light }=b;
  if (k==="pump" || k==="engine"){
    const r=k==="engine"?1.42:.748;
    for(const s of sides){
      const x=s*w*.382,top=h*(v%2?.741:.501);
      for(const ratio of [.26,.37,.8,.93]){
        b.drum(x,.099+top*ratio,0,r*.3,r*.053,ratio>.9?brass:steel,14);
      }
      for(const j of sides) b.line([x+j*r*.11,.099+.41*top,r*.255],[x+j*r*.11,.099+.79*top,r*.255],r*.026,light);
      for(let j=0;j<3;j++){
        b.curve(u=>[x*(1-u*.68),top+.077+sin(u*2.7)*h*.112,-r*(.18*j+.09)],r*.038,j===1?trim:iron,7);
      }
    }
    for (let j=0;j<4;j++) b.hoop(0,h*(.215+.071*j),0,w*(.29-j*.014),w*.009,j===1?brass:steel,false,20);
    radial(16,(a,i)=>{
      const p=polar(a,.437*w,.147*h,0,0);
      b.drum(p[0],p[1],p[2]*d/w,.027*w,.015*h,i%4?steel:trim,6);
    });
  }
  if(k==="crane" || k==="hoist"){
    const H=k==="crane"?h*.553:h*.88;
    for(const s of sides){
      if(k==="crane"){
        b.curve(t=>[s*(1.07-.56*t),.41+H*t,-1.37-.27*sin(3.14*t)],.051,brass);
        b.hoop(0,.313,-1.03,1.446,.042,steel,false,24);
      }else{
        const x=s*w*.446;
        for(const z of [-d*.446,d*.446]){
          for(let j=0;j<6;j++) b.box(x,H*(.1+.154*j),z,.294,.092,.294,j%3?steel:trim);
          b.line([x,.11,z+.112],[x,H,z+.112],.023,brass);
        }
        row(11,(u,i)=>b.box(x*.93,.938*h,d*u*.94,.164,.311,.117,i%2?iron:trim));
      }
    }
  }
  if(k==="cage"){
    const n=7+v;
    for (const [radius,height] of [[.953,1.123],[.867,2.117]]){
      for(const s of sides)b.hoop(0,height+s*.05,0,radius,.022,brass,false,n*2);
      radial(n,(a,i)=>{
        if(v===5 && i===0)return;
        b.jewel(...polar(a,radius+.064,height),.039,.155,i%3?steel:trim);
      });
    }
  }
  if(k==="rack" || k==="stock"){
    for(const s of sides) for(const t of sides){
      b.drum(s*.413*w,.155,t*.367*d,.097,.097,brass,10,.072);
      b.drum(s*.413*w,.252,t*.367*d,.047,.021,steel,6);
    }
    if(k==="stock" || ![0,1,3].includes(v))for(const s of sides){
      for(let j=0;j<6;j++) b.hoop(s*w*.387,h*.644-j*.084,.157,.058,.012,j%2?brass:steel,j%2===0,10);
      b.box(s*w*.387,.43,0,.238,.066,.235,trim);
    }
  }
  if(k==="crate"){
    for(const s of sides){
      for(const x of [w*.359,-w*.359]){
        for(const y of [.123,.815,.98]) b.line([x,y,s*d*.478],[x,y,s*d*.508],.032,brass,.028,8);
      }
      for(const y of [.067,.871]) b.box(0,y,s*d*.468,w*.929,.047,.05,steel);
      for(const e of sides){
        b.box(s*w*.457,.484,e*d*.426,.059,.84,.09,trim);
        b.box(s*w*.43,.484,e*d*.459,.088,.84,.04,trim);
      }
      for (let i=1;i<5;i++) b.box(0,i*.155+.081,s*d*.465,w*.668,.012,.017,black);
      for(const z of [-.21,.21]) b.box(s*w*.474,.574,z,.08,.102,.069,brass);
      b.line([s*w*.498,.567,-.208],[s*w*.498,.567,.208],.026,steel);
    }
    b.hoop(0,.731,d*.534,.057,.014,brass,true,14);
    b.box(0,.816,d*.545,.037,.057,.014,v%2?light:black);
  }
  if(k==="barrel"){
    radial(18,a=>{
      b.pipe([polar(a,.487,.13),polar(a,.591,.534),polar(a,.58,.921)],.012,black);
      for(const y of [.363,1.098]) b.jewel(...polar(a,.584,y),.027,.058,steel);
    });
    for(const y of [.156,.861])b.hoop(0,y,0,y<.5?.493:.585,.022,steel,false,24);
  }
  if(k==="lamp"){
    for (const [y,r] of [[.103,.369],[.314,.198],[.533,.134],[.599,.134],[1.952,.097],[2.011,.099]]) b.hoop(0,y,0,r,.017,brass,false,16);
    radial(6,a=>b.pipe([polar(a,.335,.113),polar(a,.191,.318),polar(a,.102,.762)],.031,steel,5,.008));
  }
  if(k==="fountain" || k==="brazier"){
    const fountain=k==="fountain",r=fountain?1.99:.672, y=fountain?.368:.883;
    b.hoop(0,y,0,r,.026,brass,false,32);
    radial(fountain?24:14,(a,i)=>{
      const p=polar(a,r,y);
      b.jewel(...p,r*.031,r*.15,i%3?steel:gold);
      if(fountain){
        const q=polar(a,.527,.785);
        b.line(q,polar(a,.313,1.873),.029,brass,.019);
      } else {
        const d=.32+.125*sin(i*7.9);
        b.drum(sin(a)*d,.939,cos(a)*d,.07+.03*cos(i),.06+.041*sin(i),i%4?black:light,6,.054);
      }
    });
  }
  if(k==="table" || k==="seat"){
    const height=k==="table"?.663:.483;
    for (const s of sides){
      b.box(0,height-.032,s*d*.5,.969*w,.028,.017,brass);
      for(const t of sides){
        const x=w*.42*s,z=d*.42*t;
        b.drum(x,0,z,.113,.067,black,8,.096);
        b.drum(x,.062,z,.094,.035,brass,8,.08);
      }
      row(7,u=>b.line([u*w*.923,height+.032,s*d*.492],[u*w*.923,height+.032,s*d*.515],.0145,trim));
    }
    if(k==="seat"&&v!==2) for(const s of sides){
      b.curve(t=>[s*w*(.388-.31*t),height+.147+.663*t,-d*.427+.093+.025*sin(3*t)],.032,brass,6,.014);
      b.blade(s*w*.097,height+.138,-d*.427+.094,s*w*.191,.371,v===4?bone:trim,0,.025);
    }
  }
}
