import { chaosRules, chaosRule } from "./chaos-rules.mjs";
import { chaosStamp, clamp, int } from "./chaos-time.mjs";

const ns="warhammer-dbc";
const base="flags."+ns+".";
const linkKey=base+"minions";
const record=a=>a?.flags?.[ns]?.rubricGolem;
const destroyed=a=>int(a.system.wounds?.critical)>0 || !!a.system.conditions?.dead;
const links=a=>a.flags?.[ns]?.minions ?? a.flags?.["warhammer-dbc-automation"]?.minions ?? [];
const slot=a=>a.uuid;
const children=actor=>links(actor).map(l=>{
  const id=String(l.uuid||"").match(/^Actor\.([a-z0-9]+)$/i)?.[1];
  const child=id && globalThis.game?.actors?.get?.(id);
  return child && record(child)?.owner===actor.uuid ? {child,link:l}:null;
}).filter(Boolean);

export function rubricGolemSource(actor,terminator=false,extra=0) {
  const values={ws:terminator?50:40,bs:50,s:terminator?70:60,t:55,ag:30,int:20,per:42,wp:50,fel:5};
  const hp=30+(terminator?int(extra):0);
  const items=["Fanatic","From Beyond","Stuff of Nightmares",chaosRules.rubricShield,"Rubricae",
    "Regeneration ("+(terminator?6:4)+")","Unnatural Strength (4)","Unnatural Toughness (5)"].map(name=>({name,type:"trait",system:{granted:true}}));
  for(const name of ["Ambidextrous","Bolter Drill","Bulging Biceps","Crack Shot","Deadeye Shot","Legion Weapon Training","Rapid Reload","Scanning Advance","Target Selection","Tireless","Unarmed Warrior"])
    items.push({name,type:"talent",system:{granted:true}});
  return {name:(terminator?"Сехмет":"Голем Рубрики")+" · "+actor.name,type:"character",folder:actor.folder?.id || null,
    ownership:{...actor.ownership},prototypeToken:{actorLink:true},items,
    flags:{[ns]:{rubricGolem:{owner:actor.uuid,terminator,loyalty:30}}},
    system:{alignment:"heretic",size:1,corruption:{value:90},wounds:{value:hp,max:hp},
      characteristics:Object.fromEntries(Object.entries(values).map(([k,base])=>[k,{base,supernatural:k==="s"?4:k==="t"?5:0}])),
      skills:Object.fromEntries(["awareness","dodge","intimidate","parry"].map(k=>[k,{rank:k==="intimidate"?"trained":"knows"}])),
      groupSkills:{linguistics:[{spec:"Low Gothic",rank:"knows"}]}}};
}

export function rubricDerived(s){
  const sys=s.system;
  if(s.has("rubricShield") && int(sys.psyForceField?.rating)<50){
    sys.psyForceField={label:"Щит Рубрики",nature:"warp",rating:50};
    (sys.derived??={}).psyForceField=sys.psyForceField;
  }
  if(record(s.actor)){
    sys.loyalty=30;
    if(sys.movement)sys.movement.run=0;
    if(destroyed(s.actor) && sys.conditions)sys.conditions.helpless=true;
    if(s.read("rebornStupor") && sys.conditions)sys.conditions.stupor=true;
  }
}

export function rubricActions({s,key,summaryLine:line,action:act}){
  const {actor,has,clock}=s;
  if(key==="rubricShield")line("Купол","Чародейский · 1–"+Math.max(50,int(s.system.psyForceField?.rating))+" · без перегрузки");
  if(key==="inferno"){
    const lot=s.all.find(i=>i.type==="ammo" && i.name==="Инферно Тзинча");
    act("carve","Изготовить магазин","1 час, резец и 24 обычных болта из запаса. В системе боеприпасы считаются магазинами.",u=>{
      u.apply=async()=>{
        if(lot)return lot.update({"system.quantity":int(lot.system.quantity)+1});
        const {AMMO_LIBRARY}=await import("../constants/ammo-library.mjs");
        const template=AMMO_LIBRARY.find(a=>a.name==="Инферно Тзинча");
        await actor.createEmbeddedDocuments("Item",[{type:"ammo",name:template.name,img:template.img,system:{...template.system,quantity:1}}]);
      };
    });
  }
  if(!["golem","sekhmet","nexus","reborn","echo"].includes(key) || !has("golem"))return;
  const roster=children(actor);
  const alive=roster.filter(r=>!destroyed(r.child));
  const free=int(8-alive.length);
  const nexus=s.all.filter(i=>chaosRule(i)==="nexus").length;
  const synced=alive.filter(r=>r.link.initiativeSync).length;
  line("Свободные души",free+" / 8 · големов "+alive.length);
  if(key==="golem" || key==="sekhmet"){
    const term=key==="sekhmet";
    if(free)act("create",term?"Создать Сехмет":"Создать голема","После 9 ч, For.Lore (Warp)−10 и выделения брони, оружия и слота Миньона. Снаряжение перенесите на созданный лист.",(u,n)=>{
      u.apply=async()=>{
        if(!globalThis.game?.user?.can?.("ACTOR_CREATE") && !globalThis.game?.user?.isGM)throw new RangeError("Для создания голема нужно право создания персонажей");
        const child=await globalThis.Actor.create(rubricGolemSource(actor,term,n),{renderSheet:false});
        if(!child)throw new RangeError("Голем не создан");
        u.changes[linkKey]=[...links(actor),{uuid:slot(child),role:"minion",alias:child.name,initiativeSync:false}];
      };
    },term?{title:"Аблативные Раны терминаторских лат",min:0,max:100}:null);
  }
  if(key==="nexus")line("Узы",synced+" / "+nexus);
  for(const {child,link} of roster){
    const dead=destroyed(child);
    if(key==="golem")line(child.name,dead?"Разрушен · душа вернулась":child.system.wounds.value+" / "+child.system.wounds.max+" Ран");
    if(key==="nexus" && !dead && (link.initiativeSync || synced<nexus))act("link"+child.id,(link.initiativeSync?"Снять узы · ":"Связать · ")+child.name,
      "Синхронизация инициативы с колдуном",u=>{
        u.changes[linkKey]=links(actor).map(m=>m.uuid===child.uuid?{...m,initiativeSync:!m.initiativeSync}:m);
      });
    if(!child.isOwner)continue;
    if(key==="reborn" && dead && free)act("rise"+child.id,"Поднять · "+child.name+" · 1 ОБ","Полное действие, после Усиленного W−20",(u,n)=>{
      u.spend();
      u.apply=()=>child.update({"system.wounds.value":clamp(n,child.system.wounds.max),"system.wounds.critical":0,
        "system.conditions.dead":false,[base+"chaosElite.rebornStupor"]:chaosStamp(clock,1,"start")});
    },{title:"Успехи W−20"});
    if(key==="echo" && !dead && (!clock.id || s.read("lastEcho",-1)!==clock.round)){
      const hp=child.system.wounds;
      if(hp.value<hp.max)act("echo"+child.id,"Эхо · "+child.name,"После успешной манифестации вместо следующего теста регенерации",u=>{
        u.put("lastEcho",clock.round);
        u.apply=()=>child.update({"system.wounds.value":clamp(hp.value+(record(child).terminator?12:8),hp.max)});
      });
    }
  }
}
