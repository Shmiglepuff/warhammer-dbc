// Local Web Audio graph. Nothing is fetched, stored in the campaign or played on entry.
import { outdoorMix } from "../workshop/spatial-sound.mjs";
import { districtType } from "./district.mjs";
const scenes={
  docks:[38,57.4,114.3,210, .15],
  court:[48,72.05,144.1,350,.09],
  arena:[57,85.3,116.2,740,.2],
  coven:[44,65.3,176.8,490,.17],
  fringe:[34,51.4,68.6,230,.16],
  scar:[31,47.02,128.6,980,.19]
};
let session=null,preferred=26;
export function soundLevel(){return session ? preferred : 0;}
export function setSoundLevel(value) {
  preferred=Math.max(1,Math.min(100,Number(value)||26));
  if(session)session.mix.level(preferred);
}
export function audioSignature(n){
  if(!n)return "court";
  if(n.rift||n.damage||n.archetype==="ilmaea_sun")return "scar";
  if(n.siege||n.uprising)return "arena";
  return districtType(n);
}

export function createAmbience(ctx,destination=ctx.destination){
  const bus=ctx.createGain(),master=ctx.createGain(),curtain=ctx.createBiquadFilter(),mix=ctx.createDynamicsCompressor();
  const sources=[];
  const smooth=(param,val,tau=.32)=>param.setTargetAtTime(val,ctx.currentTime,tau);
  const amplify=(level,to)=>{
    const g=ctx.createGain();g.gain.value=level;g.connect(to);return g;
  };
  const osc=(frequency,to,type="sine")=>{
    const o=ctx.createOscillator();o.type=type;o.frequency.value=frequency;o.connect(to);o.start();sources.push(o);return o;
  };
  const modulate=(param,freq,amount)=>osc(freq,amplify(amount,param));
  const pan=ctx.createStereoPanner();
  bus.connect(pan);pan.connect(curtain);curtain.type="lowpass";curtain.frequency.value=1150;curtain.connect(mix);
  mix.threshold.value=-19;mix.ratio.value=6;mix.connect(master);master.gain.value=0;master.connect(destination);
  const drone=[.18,.084,.046].map((gain,i)=>{
    const g=amplify(gain,bus);modulate(g.gain,[.12,.069,.17][i],gain*.4);
    return osc(scenes.court[i],g,i===1?"triangle":"sine");
  });
  const wind=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*5.7),ctx.sampleRate);
  const samples=wind.getChannelData(0);
  let seed=3117;
  for(let i=0;i<samples.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    samples[i]=(seed/2147483648-1)*Math.min(1,i/512,(samples.length-i)/512);
  }
  const filters=[];
  for(let i=0;i<3;i++){
    const player=ctx.createBufferSource(),bp=ctx.createBiquadFilter();
    bp.type="bandpass";bp.frequency.value=212+i*320;bp.Q.value=i===0?1.6:6;
    player.buffer=wind;player.loop=true;player.playbackRate.value=.71+.242*i;
    const g=amplify(.2,bus);
    modulate(g.gain,.106+i*.079,.067);
    player.connect(bp);bp.connect(g);player.start(0,i*1.5);sources.push(player);
    filters.push([bp,g]);
  }
  // Diffuse distant foundry strikes and arena surges. No audio timers to outlive the view.
  const strike=amplify(0,bus),wave=ctx.createWaveShaper();
  wave.curve=Float32Array.from({length:128},(_,i)=>Math.pow(i/127,32));
  osc(.113,wave);wave.connect(strike.gain);
  const metal=[1,1.486,2.77,3.8].map((ratio,i)=>osc(135*ratio,amplify(.073/(i+1),strike)));
  const echo=ctx.createDelay(1),feedback=amplify(.316,echo);
  echo.delayTime.value=.34;strike.connect(echo);echo.connect(feedback);echo.connect(bus);
  const spatial=outdoorMix(ctx,mix);
  let oldKey,ended=false;
  return {
    spatial,
    level(v){smooth(master.gain,v*.0037,.08);},
    update(key,x,dist,panic){
      if(ended)return;
      if(oldKey!==key){
        const [a,b,c,air,noise]=scenes[key]||scenes.court;
        drone.forEach((s,i)=>smooth(s.frequency,[a,b,c][i],.63));
        for(const [i,[bp,g]] of filters.entries()){
          smooth(bp.frequency,air*[.66,1.5,2.1][i],.55);
          smooth(g.gain,noise*(key==="arena"?2.45:1));
        }
        metal.forEach((s,i)=>smooth(s.frequency,(key==="docks"?124:key==="arena"?78:key==="scar"?223:182)*[1,1.486,2.77,3.8][i]));
        oldKey=key;
      }
      smooth(pan.pan,Math.max(-.8,Math.min(.8,x)),.15);
      const near=Math.max(.08,1-dist/175);
      smooth(bus.gain,.45+.37*near+(panic ? .13 : 0));
      smooth(curtain.frequency,560+near*1680+(panic?320:0));
    },
    close(){
      if(ended)return;
      ended=true; smooth(master.gain,0,.026);
      for(const source of sources)source.stop(ctx.currentTime+.18);
      spatial.close();
      echo.disconnect(feedback);
    }
  };
}

function followVisibility(){
  const ctx=session?.ctx;
  if(!ctx||ctx.state==="closed")return;
  (document.hidden?ctx.suspend():ctx.resume()).catch(()=>{});
}
export async function toggleSound(){
  if(session){stopSound();return;}
  if(!globalThis.AudioContext)throw Error("Этот клиент не поддерживает пространственный звук.");
  const ctx=new AudioContext(),token={ctx,mix:null,last:-Infinity};
  try{
    token.mix=createAmbience(ctx);
    session=token;
    await ctx.resume();
    if(session===token){
      token.mix.level(preferred);
      document.addEventListener("visibilitychange",followVisibility);
      if(document.hidden)followVisibility();
    }
  }catch(err){
    if(session===token)session=null;
    await ctx.close().catch(()=>{});
    throw err;
  }
}
export function updateSound(st){
  if(!session)return;
  const {ctx,mix,last}=session;
  if(ctx.currentTime-last<.085)return;
  session.last=ctx.currentTime;
  const cam=st.dioramaCam,n=st.dioramaData?.nodes.find(p=>p.id===st.dioramaSelId);
  const point=n&&cam.projectWorld(n.x,n.y,n.z);
  const dx=point?.depth>0 ? (point.x/cam.vw-.5)*1.8:0;
  mix.spatial.update(st.dioramaData,cam);
  mix.update(audioSignature(n||st.city?.source?.nodes?.find(p=>p.id===st.city.district)),dx,cam.dist,st.dioramaDysjunction||n?.siege||n?.uprising);
}
export function stopSound(){
  if(!session)return;
  const {ctx,mix}=session;session=null;
  document.removeEventListener("visibilitychange",followVisibility);
  mix.close();
  setTimeout(()=>ctx.close().catch(()=>{}),210);
}
