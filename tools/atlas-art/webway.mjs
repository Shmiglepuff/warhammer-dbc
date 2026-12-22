// Run from tools/atlas-art. Input GLBs are the original 0.9.7 release.
import fs from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {forge} from './metal.mjs';

const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const from=resolve(process.argv[2],'assets/sector/models/webway');
const out=resolve('../../assets/sector/models/webway');
if(from===out)throw Error('Use an unmodified input tree');
const tau=Math.PI*2;
const jade=[34,247,193], violet=[204,64,237], coral=[255,42,86], cyan=[52,221,255];
const gold=[213,160,79], bone=[203,199,173], black=[98,122,151], iron=[148,98,112];
const at=(r,y,a)=>[r*Math.cos(a),y,r*Math.sin(a)];

function detail(id,lod) {
  const {beam,add}=forge(lod);
  let base=id.startsWith('commorragh') ? black : gold, glow=cyan;
  function repeat(n,f,offset=0){for(let i=0;i<n;i++)f(tau*i/n+offset,i)}
  function gem([x,y,z],r,h,band=1) {
    beam([[x,y-h,z],[x,y,z],[x,y+h,z]],[0,r,0],band);
  }
  function arc(radius,y,width,band=0,axis=0,start=0,end=tau,squeeze=1) {
    const n=Math.max(6,Math.round((lod?22:54)*(end-start)/tau));
    const ps=Array.from({length:n+1},(_,i)=>{
      const a=start+(end-start)*i/n, x=radius*Math.cos(a),z=radius*Math.sin(a)*squeeze;
      return axis ? [x,y+z,axis-1] : [x,y,z];
    });
    beam(ps,end-start<tau-.001?[0,width,width,width,0]:[width],band);
  }
  function sail(radius,y,high,n,bend,thick=.052,band=0,ratio=1){
    repeat(n,a=>{
      const v=(r,h,offset=0)=>{const p=at(r,h,a+offset);p[2]*=ratio;return p};
      const P=[v(radius*.55,y),v(radius*.89,y+high*.14),v(radius,y+high*.43,bend*.35),
        v(radius*.94,y+high*.73,bend*.75),v(radius*.72,y+high,bend)];
      beam(P,[0,thick,thick*.92,thick*.48,0],band,.54,lod?4:11);
      gem(v(radius+.013,y+high*.43,bend*.35),thick*.73,Math.abs(high)*.092);
      if(!lod)beam([P[0],P[1],v(radius*1.04,y+high*.44,bend*.35),P[4]],[.015,.021,.011,0],band===0?2:0,.56,7);
    },Math.PI/n);
  }
  function portal(w,y,h,z,split=0,bloom=0) {
    for(let d of [-1,1]){
      const P=[[d*w*.47,y,z],[d*w*.9,y+h*.14,z],[d*w,y+h*.55,z],
        [d*w*.58,y+h*.88,z],[d*split,y+h,z]];
      beam(P,[0,.037,.049,.023,0],0,.7,lod?6:14);
      const points=P.map(([x,y,z])=>[x*.94,y,z+.016]);
      beam(points,[0,.012,.008,0],1,1,lod?4:11);
      gem([d*w,y+h*.53,z+.02],.041,.097);
      if(bloom&&!lod)for (let k=1;k<=bloom;k++){
        const a=k*.095;
        beam([P[2],[d*w*(1+a),y+h*(.6+a),z],[d*w*(.82+a*2),y+h*(.77+a),z]],[.01,.036,0],0,.43,5);
      }
    }
  }
  function tines(r,y,n,h,z=1,band=0){
    repeat(n,(a,i)=>{
      const p=at(r,y,a);p[2]*=z;
      const b=at(r*.73,y-h*.25,a);b[2]*=z;
      const q=at(r*1.06,y+h*(i%2?.63:1),a);q[2]*=z;
      beam([b,p,q],[.009,.041,0],band,.72);
      gem(p,.033,.062);
    });
  }
  function ratchet(r,y,count,axis=0){
    repeat(count,(a,i)=>{
      let v=(rd,t)=>axis?[rd*Math.cos(a),y+rd*Math.sin(a),t]:at(rd,y+t,a);
      const l=i%3?.06:.16;
      beam([v(r-.06,0),v(r,.037),v(r+l,0)],[0,.041,0],i%3?2:0);
      if(i%3===0)gem(v(r,.067),.034,.061);
    });
  }
  switch(id.replace(/^(webway|commorragh)-/,'')){
    case 'black-heart':
      glow=jade; sail(.66,.36,1.27,5,.44,.055,0,.68);
      arc(.4,.61,.025,2); gem([0,1.91,0],.039,.124);break;
    case 'bone-pits':
      base=bone; sail(.96,.61,-.58,9,.29,.07);
      arc(.77,1,.022,2);tines(.84,1,6,.47);break;
    case 'coven-spire':
      glow=jade;arc(.462,.61,.042,2);arc(.462,1.26,.04,2);
      sail(.49,.39,1.29,4,.86);sail(.49,1.49,-1.27,4,.86,.036,2);break;
    case 'crucibael':
      base=iron;glow=coral; arc(.91,.55,.048,2);arc(.905,.59,.011,1);
      tines(.93,.57,12,-.48);sail(.95,.33,.92,6,.32);break;
    case 'khaines-gate':
      glow=[255,47,165];portal(.82,.14,1.68,.17,.14,2);portal(.61,1.33,-.77,-.15,.42);break;
    case 'sec-maegra':
      glow=[255,148,65];sail(.71,1.11,-.93,5,.47);tines(.62,.85,5,.44);
      arc(.58,.65,.022,0,0,.9,5.6);break;
    case 'shrine':
      glow=[255,180,69];sail(.84,.24,1.23,4,-.14,.074);
      arc(.4,1.49,.018,0,1.07,-.38,3.55);gem([0,1.82,.095],.054,.163);break;
    case 'sky-track':
      glow=coral;tines(.87,.86,6,-.38);
      for(let d of [-1,1])beam([[.41*d,.8,0],[.02*d,.45,.4*d],[-.44*d,.56,.63*d],[-.79*d,.94,.33*d]],[0,.034,.024,0],2,1,lod?4:14);
      sail(.27,.93,.91,4,.8);break;
    case 'slave-promenade':
      glow=coral;arc(.78,.93,.031,0);sail(.91,1.07,-.71,7,.51);
      tines(.64,1.09,10,.37);break;
    case 'sprawls':
      glow=[255,114,49];sail(.82,1.07,-.93,7,.55,.063,0,.77);tines(.74,.97,9,.41,.8);
      break;
    case 'starport':
      glow=jade;repeat(4,a=>{
        const wing=(r,h,b)=>at(r,h,a+b);
        for(let d of [-1,1])beam([wing(.13,.5,0),wing(.42,.88,.25*d),wing(.96,1.16,.11*d)],[0,.051,0],0,.66,6);
        gem(wing(.87,1.16,0),.037,.11);
      });sail(.38,.84,.92,4,.48);break;
    case 'chasm-island':
      sail(.83,1.12,-.92,5,-.32,.05,0,.75);tines(.77,1.13,5,.49,.79);
      break;
    case 'city':
      sail(.92,.44,.87,6,.94,.068);arc(.84,.76,.021,2);
      if(!lod)tines(.66,.86,10,.36);break;
    case 'daemon-bastion':
      glow=coral;base=iron;portal(.58,.17,1.47,.07,.29,3);gem([0,.26,.13],.077,.29);break;
    case 'dead-end':
      glow=[255,96,44];arc(.61,.95,.03,2,1.08,-1.42,.97,1.13);
      for(let i=0;i<5;i++)gem([.44-i*.049,.59+i*.21,.19-i*.106],.048-i*.005,.108);
      break;
    case 'dolmen':
      base=black;glow=[72,255,86];
      for(let d of [-1,1]){
        beam([[.8*d,.04,.22],[.72*d,.29,.22],[.64*d,.33,.22],[.46*d,1.48,.13],[.34*d,1.64,.13]],
          [.084,.075,.069,.048,.01],2);
        beam([[.69*d,.11,.26],[.54*d,.68,.26],[.44*d,.71,.26],[.35*d,1.48,.19]],[0,.021,.021,0],1);
      }break;
    case 'drukhari-spire':
      base=iron;glow=violet;sail(.76,.19,1.19,5,.83,.063,0,.52);sail(.4,.39,1.23,3,-.88,.044,2);
      break;
    case 'horizon-citadel':
      base=bone; sail(.47,.15,1.61,4,.32,.052,0,.56);tines(.43,.64,5,.7,.54);break;
    case 'horizon-vault':
      base=bone;portal(.49,.11,1.64,.18,0);tines(.86,.43,6,.83,.38);break;
    case 'horizon-viaduct':
      for(let d of [-1,1]){
        let a=d*.91;
        beam([[a,.12,0],[a,1.05,0],[a,1.48,-.041],[a,1.62,0]],[0,.057,.044,0],0);
        beam([[a,.49,0],[a*.91,.91,0],[a*.61,1.01,0],[0,.79,0]],[0,.046,.026,.008],0,1,8);
        gem([a*.56,.97,.027],.043,.18);
      }break;
    case 'hub':
      sail(.93,.38,1.31,7,.77,.051);arc(.98,.55,.025,2);ratchet(.94,.58,lod?9:18);
      break;
    case 'ilmaea-cage':
      base=iron;glow=violet;arc(.84,0,.028,0,1.02);
      sail(.8,-.52,1.13,5,1.06,.044,2);gem([0,-.81,.084],.064,.19);break;
    case 'junction':
      portal(.49,.49,1.07,.03,.013);for(let d of [-1,1]){
        beam([[0,.67,0],[.56*d,.6,0],[.94*d,.23,0]],[0,.057,.003],0,.67,lod?3:7);
        gem([.59*d,.59,.035],.044,.088);
      }break;
    case 'necron-pylon':
      base=black;glow=jade;repeat(3,a=>{
        const p=(r,h)=>at(r,h,a);
        beam([p(.45,.04),p(.44,.45),p(.28,.65),p(.27,1.43)],[.085,.087,.049,0],2);
        beam([p(.49,.07),p(.49,.46),p(.32,.68),p(.28,1.39)],[.01,.022,.018,0],1);
      });break;
    case 'nexus':
      sail(.94,.43,.98,5,-.63,.042);arc(.93,.48,.046,2);ratchet(.94,.51,lod?9:21);break;
    case 'pocket':
      glow=violet;sail(.78,.43,1.06,5,.93,.057);
      arc(.77,.94,.019,2,1.18);gem([0,1.76,.11],.069,.16);break;
    case 'special':
      portal(.54,.42,1.08,-.13,0,1);sail(.71,1.11,-.84,4,.42,.049,0,.71);break;
    case 'terminal':
      sail(.42,.14,1.54,4,.61,.042);arc(.39,.92,.026);gem([0,.042,0],.044,.146);break;
    case 'warp-rift':
      base=iron;glow=[255,19,152];portal(.61,1.64,-1.49,.12,.27,2);
      sail(.67,.14,1.49,4,1.2,.056,2,.56);break;
    case 'astrolabe-ring':
      ratchet(1.13,0,lod?12:36);arc(.78,0,.029,2);arc(1.17,.029,.03,0);
      break;
    case 'seal-ward':
      glow=[255,108,39];ratchet(1.15,0,lod?12:30,1);
      arc(.78,0,.046,2,1.17);arc(.41,0,.058,0,1.13);
      gem([0,0,.24],.13,.37);break;
    case 'tunnel-rib':
      ratchet(1.26,0,lod?12:27,1);arc(1.27,0,.068,2,1.17);
      arc(1.13,0,.023,1,1.18);break;
    default:throw Error(id);
  }
  return doc=>add(doc,base,glow);
}

for(const lod of [false,true]){
  const sub=lod?'lod':'';
  for(const file of (await fs.readdir(join(from,sub))).sort()){
    if(!file.endsWith('.glb')||file==='webway-gate.glb')continue;
    const doc=await io.read(join(from,sub,file));
    // Former solid-white props lost their metal under bloom.
    const ms=doc.getRoot().listMaterials();
    if(ms.length===3&&doc.getRoot().listTextures().length===0){
      ms.forEach((m,i)=>{
        const glow=m.getExtension('KHR_materials_emissive_strength');
        if(glow)glow.setEmissiveStrength(i===2?.86:.082);
        m.setRoughnessFactor(.34).setMetallicFactor(.63);
      });
    }
    const count=await detail(file.slice(0,-4),lod)(doc);
    await io.write(join(out,sub,file),doc);
    console.log(sub,file,count);
  }
}
