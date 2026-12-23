// Headless integration scenario. Never run on an installed system or a live world.
// Only the disposable localhost fixture may host the two QA users.
module.exports=async({step,pg,b,base,useSource})=>{
  const scope={};
  if(base!=="http://127.0.0.1:32919")throw Error("Wrong fixture");
  try{
    await step("battle-attack",async()=>{
      if(game.world.id!=="dbc-test-fcengb"||!game.user.isGM||game.user.name!=="Gamemaster"||
        !game.users.getName("QA Player")||game.users.some(u=>u.active&&!u.isSelf))throw Error("Fixture in use");
      const check=(test,msg)=>{if(!test)throw Error(msg);};
      const {battleScene,battlePlan}=await Q.W("workshop/battlemap");
      const {createWorkspace}=await Q.W("workshop/model");
      const {tacticalAction}=await Q.W("workshop/tactics");
      const {measure,liveView}=await Q.W("workshop/tactical-live");
      const atlas="qa"+foundry.utils.randomID(),player=game.users.getName("QA Player");
      const plan=battlePlan({id:atlas,name:"QA · Коршпур",width:32,depth:32,nodes:[]});
      Q.restore=game.scenes.active?.id;
      const scene=Q.duel=await foundry.documents.Scene.create(battleScene(plan,null,atlas,"district"),{renderSheet:false,keepEmbeddedIds:true});
      const actor=Q.shooter=await foundry.documents.Actor.create({
        name:"QA · Стрелок",type:"character",ownership:{[player.id]:3},
        items:[{name:"QA · Карабин",type:"weapon",system:{equipped:true,weaponClass:"basic",damageType:"impact",damage:"1d10",range:45,magazineMax:9,magazineCur:9,rof_single:1}}]
      },{renderSheet:false});
      const base=await actor.getTokenDocument({actorLink:false,sight:{enabled:true,range:32}},{parent:scene});
      const [a,t,h]=await scene.createEmbeddedDocuments("Token",[
        {...base.toObject(),x:400,y:400,elevation:0},{name:"QA · Мишень",x:700,y:400,elevation:8},{name:"QA · Скрытый",x:600,y:100,hidden:true}
      ]);
      await scene.view();
      await Q.until(()=>canvas.ready&&canvas.scene===scene&&a.object&&t.object,45000);
      Q.map=plan.map;
      const w=createWorkspace(plan.map,true),ctx={st:{city:{district:"district",workshop:w}},aid:atlas,gm:true,redraw:()=>{}};
      const fire=(id="",value)=>tacticalAction({dataset:{id},value},ctx);
      await fire();await fire("token",a.id);await fire("target",t.id);
      const live=liveView(w),ray=measure(live);
      check(ray?.distance===10&&live.tokens.length===3,"GM live state "+JSON.stringify(ray));
      const weapon=a.actor.items.getName("QA · Карабин");
      check(weapon?.system.equipped&&weapon.system.magazineCur===9,"weapon missing");
      const messages=game.messages.size;
      await fire("attack");
      const spent=9-weapon.system.magazineCur;
      check(!w.tactics.notice&&spent>0&&game.messages.size>messages,"shot · "+w.tactics.notice+" / "+spent);
      check(actor.items.getName("QA · Карабин").system.magazineCur===9,"prototype was changed");
      await fire();
      await scene.activate();
      return {id:scene.id,actual:ray.distance,delta:ray.delta,spent,posted:game.messages.size-messages,hidden:h.id};
    },null,false);
    Object.assign(scope,await pg.evaluate(()=>({map:Q.map,id:Q.duel.id,owner:Q.duel.tokens.contents[0].id})));
    const player=await b.newPage({viewport:{width:1192,height:831},deviceScaleFactor:.5});
    try{
      await useSource(player);
      await player.goto(base+"/join",{waitUntil:"domcontentloaded"});
      await player.locator('select[name="userid"]').selectOption({label:"QA Player"});
      await player.locator('button[name="join"]').click();
      await player.waitForFunction(id=>window.game?.ready&&canvas.ready&&canvas.scene?.id===id,scope.id,{timeout:85000});
      const result=await player.evaluate(async({map,id,owner})=>{
        if(game.user.isGM||game.world.id!=="dbc-test-fcengb"||canvas.scene.id!==id)throw Error("wrong player");
        const load=name=>import("/systems/warhammer-dbc/module/apps/sector/webway/workshop/"+name+".mjs");
        const {tacticalAction,tacticalPanel}=await load("tactics");
        const {liveView,canMove}=await load("tactical-live");
        const {createWorkspace}=await load("model");
        const w=createWorkspace(map,false),ctx={st:{city:{workshop:w,district:"district"}},gm:false,aid:map.id,redraw:()=>{}};
        const action=(id="",value)=>tacticalAction({dataset:{id},value},ctx);
        await action();
        const live=liveView(w);
        if(!live||live.tokens.some(t=>t.hidden)||!live.tokens.some(t=>t.id===owner)||/Скрытый|Поставить токен|Механизмы/.test(tacticalPanel(ctx.st)))throw Error("player projection");
        const other=live.tokens.find(t=>t.id!==owner);
        if(other){
          await action("token",other.id);
          if(canMove(liveView(w)))throw Error("unowned movement");
        }
        await action("token",owner);
        const allowed=canMove(liveView(w));
        if(allowed===game.paused)throw Error("owner permission");
        await action();
        return {count:live.tokens.length,visibleOwner:true,hiddenExcluded:true,otherDenied:Boolean(other),paused:game.paused,allowed};
      },scope);
      await step("battle-player",data=>data,result,false);
    }finally{await player.close();}
  }finally{
    await pg.evaluate(async()=>{
      if(game.world.id!=="dbc-test-fcengb"||game.user.name!=="Gamemaster"||!Q.duel)return;
      if(Q.restore)await game.scenes.get(Q.restore)?.activate();
      if(Q.duel.name==="QA · Коршпур")await Q.duel.delete();
      if(Q.shooter?.name==="QA · Стрелок")await Q.shooter.delete();
    });
  }
};
