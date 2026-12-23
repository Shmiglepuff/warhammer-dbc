// Source-mode case for the local headless Foundry test harness, after corentry
// and corwalk. Restricted to its new throwaway atlas and isolated QA world.
module.exports=async({step})=>{
  await step("battle-export",async()=>{
    Q.check(game.user.isGM&&game.world.id==="dbc-test-fcengb"&&location.hostname==="127.0.0.1"&&
      /^ccQA/.test(Q.id)&&Q.id===Q.state.activeAtlasId()&&Q.w().generated,"Use isolated generated QA map");
    const {exportBattlemap}=await Q.W("workshop/battlemap");
    Q.beforeScene=canvas.scene;Q.beforeActive=game.scenes.active?.id;
    const source=game.scenes.find(s=>s.flags["warhammer-dbc"]?.commorragh?.districtId===Q.parent&&s.levels.size>1&&s.name===Q.w().map.name);
    if(source){
      const {battlePlan,battleScene}=await Q.W("workshop/battlemap");
      const plan=battlePlan(Q.w().map);
      const backgrounds=plan.levels.map(l=>source.levels.get(l._id)?.background.src||source.initialLevel.background.src);
      Q.battle=await foundry.documents.Scene.create(battleScene(plan,backgrounds,Q.id,Q.parent),{renderSheet:false,keepEmbeddedIds:true});
    }else Q.battle=await exportBattlemap(Q.ST,{mode:"scene",atlasId:Q.id,checkTarget:()=>Q.id===Q.state.activeAtlasId(),confirm:async()=>true});
    const s=Q.battle;
    Q.check(!s.active&&Q.beforeActive===game.scenes.active?.id&&s.levels.size>1&&s.walls.some(w=>w.door)&&s.lights.size>0&&s.regions.size>0,"scene data");
    Q.check(new Set(s.levels.map(l=>l.background.src)).size===s.levels.size,"backgrounds");
    Q.check(!s.invalid&&s.levels.every(l=>!l.invalid)&&s.walls.every(d=>!d.invalid)&&s.lights.every(d=>!d.invalid)&&s.regions.every(d=>!d.invalid&&d.behaviors.every(b=>!b.invalid)),"invalid embedded document");
    return {scene:s.id,walls:s.walls.size,doors:s.walls.filter(w=>w.door).length,levels:s.levels.map(l=>l.name),lights:s.lights.size,regions:s.regions.size};
  },null,false);
  await step("battle-open",async()=>{
    Q.t=()=>Q.w()?.tactics;
    Q.ta=async(id,value)=>{
      const el=Q.host.querySelector('[data-wwact="cc-w-tactics"][data-id="'+id+'"]');
      Q.check(el,"missing "+id+" · "+Q.t()?.notice+" • "+Q.t()?.token+" / "+Q.host.querySelector(".cc-body")?.innerText?.slice(0,200));
      if(value!==undefined){el.value=value;Q.check(el.value===value,"wrong option "+value);}
      await Q.cs.CTRL_HOOKS.handleWebwayAction("cc-w-tactics",el,Q.host);
      await Q.delay(50);
      await Q.until(()=>!Q.t()?.busy,90000);
      Q.check(!Q.t()?.notice,"tactical "+id+" · "+Q.t()?.notice);
    };
    Q.bv=await Q.W("workshop/tactical-live");
    Q.live=()=>Q.bv.liveView(Q.w());
    await Q.ta("");await Q.until(()=>Q.t());
    await Q.ta("view");await Q.until(()=>Q.live(),120000);
    const s=Q.battle,l=s.initialLevel.id;
    Q.check(canvas.scene===s&&canvas.level.id===l&&!s.active,"not personally viewed");
    const p=(x,z)=>({x:Math.round(s.width/2+x*s.width/320-s.grid.size/2),y:Math.round(s.height/2+z*s.height/320-s.grid.size/2),level:l,elevation:0});
    const [a,b]=await s.createEmbeddedDocuments("Token",[{name:"Разведчик",...p(-1,37)},{name:"Дуэлянт",...p(3,43)}]);
    Q.token=a;Q.enemy=b;
    await Q.until(()=>Q.live()?.tokens?.length===2,30000);
    await Q.ta("refresh");
    await Q.ta("token",a.id);await Q.ta("focus");
    await Q.ta("target",b.id);
    Q.check(Q.bv.measure(Q.live()).distance>5,"range");
    await Q.ta("mark");Q.check(b.object.isTargeted,"target");
    const v=await Q.wait(300);
    Q.check(v.gl===0&&!v.lost&&v.box[0]===v.box[1]&&v.box[2]===v.box[3],"layout");
    return {...v,shot:Q.bv.measure(Q.live())};
  });
  await step("battle-move",async()=>{
    const {tacticalDown}=await Q.W("workshop/tactics");
    Q.aim=(x,z,y=0)=>{
      const pt=Q.ST.dioramaCam.projectWorld(x,y,z);
      Q.check(pt.visible,"in view");
      Q.check(tacticalDown(Q.ST,{button:0},null,pt.x,pt.y)&&Q.t().point,"no picked point · "+Q.t().notice);
    };
    const a=Q.token,before=a.y;
    Q.aim(-1,41);await Q.ta("move");
    Q.check(a.y!==before&&Q.battle.tokens.get(a.id)===a,"token didn't move");
    Q.aim(-3,39);await Q.ta("trap");
    const trap=Q.battle.regions.get(Q.t().device);
    Q.check(trap.hidden&&trap.behaviors.some(b=>b.type==="pauseGame"),"trap");
    await Q.ta("arm");Q.check(trap.behaviors.every(b=>b.disabled),"disarm");
    await Q.ta("arm");Q.check(trap.behaviors.every(b=>!b.disabled),"rearm");
    const all=Q.bv.controls(Q.live());
    const control=async(type,field,id)=>{
      const obj=all.find(p=>p.type===type);
      Q.check(obj,"missing "+type);
      Q.t().device=obj.doc.id;await Q.ta("refresh");
      const prev=obj.doc[field];await Q.ta(id);
      Q.check(prev!==obj.doc[field],"unchanged "+type);
      await Q.ta(id);Q.check(prev===obj.doc[field],"not restored "+type);
    };
    await control("gate","ds","door");
    await control("lamp","hidden","light");
    const barrier=all.find(o=>["fence","wall","barricade"].includes(o.type));
    if(barrier)await control(barrier.type,"move","breach");
    for(const el of Q.host.querySelectorAll(".cc-body details"))el.open=true;
    const info=await Q.wait(250);
    Q.check(info.scroll>0&&info.body[0]>=info.body[1]-1,"scroll");
    return {...info,from:before,to:a.y,trap:trap.id,barrier:barrier?.type};
  });
  await step("battle-level",async()=>{
    const l=Q.battle.levels.find(l=>l.elevation.bottom>0),street=Q.battle.initialLevel;
    await Q.ta("level",l.id);
    await Q.until(()=>canvas.level===l&&Q.live()?.level===l,120000);
    Q.check(!Q.live().tokens.length,"wrong floor tokens");
    await Q.ta("level",street.id);
    await Q.until(()=>Q.live()?.tokens.length===2,120000);
    await Q.ta("");
    Q.check(!Q.t()&&Q.beforeActive===game.scenes.active?.id,"end");
    const subscriptions=()=>Hooks.events.updateWall?.length||0;
    const previous=subscriptions();
    await Q.ta("");
    Q.check(Q.t()&&subscriptions()===previous+1,"missing live hook");
    await(await Q.S("boot")).toggleSectorDrawer(false);
    await Q.until(()=>!Q.t()&&subscriptions()===previous,15000);
    if(Q.beforeScene)await Q.beforeScene.view();
    return {ok:true,closed:true,subscriptions:previous};
  },null,false);
};
