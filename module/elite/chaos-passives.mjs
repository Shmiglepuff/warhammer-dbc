// Пассивы элитных архетипов Хаоса. Никаких обновлений документов при prepareData,
// расчёте профиля оружия или предпросмотре урона.
import { chaosRules, chaosRule } from "./chaos-rules.mjs";
export { chaosRule };
import { rubricDerived } from "./chaos-golems.mjs";

export const chaosNames = Object.values(chaosRules);
export const chaosLabel = k => chaosRules[k]?.split(" / ").at(-1) || "";
import { int, clamp, chaosStamp } from "./chaos-time.mjs";
export { int, clamp, chaosStamp };
export const stat = (actor,k) => int(actor?.system?.characteristics?.[k]?.bonus);
export const corruption = actor => Math.floor(int(actor?.system?.corruption?.value)/10);
export const total = (s,k)=>int(s.system.characteristics?.[k]?.total);
export const executionLimit = inf=>inf>=80 ? 4 : inf>=60 ? 3 : inf>=30 ? 2 : 1;
export const seals = s=>s.has("seal") && Array.isArray(s.read("seal")) ? s.read("seal") : [];
export const sealCost = inf=>Math.max(1,Math.floor(int(inf)/10));
export function electro(s) {
  const frame=s.system.frameState?.baseFrame;
  const match=re=>s.all.some(i=>["trait","talent","mutation"].includes(i.type) && !i.system?.disabled && re.test(i.name));
  const machine=match(/^(Machine|Машина)(?: |\(|$)/i);
  const enabled=s.has("coils") && (!s.has("flesh") || (
    (!frame || frame==="hominis") && (!machine || match(/^(Mechanoid|Механоид|Fleshmetal|Плотеметалл)(?: |$)/i))));
  const bare=enabled && !!s.read("bare");
  const charge=clamp(s.system.energy?.value,stat(s.actor,"wp"));
  const process=re=>s.all.some(i=>i.type==="techPower" && i.system?.sustained && re.test(i.name));
  return {enabled,bare,charge,shield:process(/voltagheist shield|вольтагейст щит/i),sense:process(/electroepithany|электроэпиф/i)};
}
const flags = (actor,ns="warhammer-dbc") => actor?.flags?.[ns] || {};
const forms = { 56:["Вампир","vampire"],57:["Мейстер","maester"],58:["Ревенант","revenant"],59:["Когитор","cogitor"] };
export function pact(actor, rules, id) {
  const [name,slug] = forms[id];
  const saved = [flags(actor),flags(actor,"warhammer-dbc-automation")].map(f => f.eliteEngines?.[name] ?? f.eliteEngines?.[slug]).find(Boolean) || {};
  const level = [5,4,3,2,1].find(i => rules.has("p"+id+"s"+i)) || 0;
  // Таблица переключателей хранится у существующего пульта. Один флаг без
  // соответствующего документа не оживляет удалённый пакт.
  const owned = level || rules.has("p"+id) || (id===56 && rules.has("thirst")) || (id===59 && rules.has("heart"));
  const stage = owned ? clamp(saved.stage ?? level,5) : 0;
  return {saved,stage,owned:!!owned,active:stage>=2 && !!saved.toggles?.[id===56?"combatForm":"dreadForm"]};
}
const _CHAOS_RULE_CACHE = new Map();
const _CHAOS_RULE_CACHE_MAX = 2048;
function _chaosRuleFast(item) {
  if (!item || item.system?.disabled) return null;
  const t = item.type;
  if (t !== "trait" && t !== "talent" && t !== "ability") return null;
  const rawName = item.name;
  if (typeof rawName === "string") {
    const hit = _CHAOS_RULE_CACHE.get(rawName);
    if (hit !== undefined) return hit;
    const res = chaosRule(item) || null;
    if (_CHAOS_RULE_CACHE.size >= _CHAOS_RULE_CACHE_MAX) _CHAOS_RULE_CACHE.clear();
    _CHAOS_RULE_CACHE.set(rawName, res);
    return res;
  }
  return chaosRule(item) || null;
}

export function chaosClock(actor) {
  const g = globalThis.game;
  const c = g?.combat?.started ? g.combat : null;
  if (!c) return {id:"",round:0,turn:0,own:-1,scene:g?.scenes?.current?.id || "",time:int(g?.time?.worldTime)};
  const turns = c.turns || [];
  const own = turns.findIndex(t=>t.actor === actor || (actor?.id && t.actorId===actor.id && (!actor.isToken || t.tokenId===actor.token?.id)));
  return {id:c.id || "",round:int(c.round),turn:int(c.turn),own,scene:g?.scenes?.current?.id || "",time:int(g?.time?.worldTime)};
}
// until = номер Раунда окончания, turn = номер Хода окончания (не включительно).
export function readStamp(clock, stamp, fallback=0) {
  if (!stamp || (stamp.id != null && stamp.id!==clock.id) || (stamp.id==="" && stamp.scene!==clock.scene)) return fallback;
  if (stamp.expires!=null && clock.time>=stamp.expires) return fallback;
  if (stamp.until!=null && (clock.round>stamp.until || (clock.round===stamp.until && clock.turn>=stamp.turn))) return fallback;
  return stamp.v ?? fallback;
}
export function chaosState(actor, items=actor?.items, system=actor?.system) {
  const all = Array.isArray(items) ? items : (Array.isArray(items?.contents) ? items.contents : [...(items || [])]);
  const rules = new Set();
  for (let i = 0; i < all.length; i++) {
    const r = _chaosRuleFast(all[i]);
    if (r) rules.add(r);
  }
  const clock=chaosClock(actor);
  const fDbc = flags(actor);
  const rawFields = fDbc.chaosElite;
  const fields = rawFields || {};
  const read=(k,fallback)=>rawFields ? readStamp(clock,rawFields[k],fallback) : fallback;
  if (rawFields && (read("orders") || read("steed") || read("machineCommand") || read("enemyBook") || read("injection") || read("victory") || read("avatar") || read("paralysis"))) {
    rules.add("received");
  }
  const has=k=>rules.has(k);
  const active=k=>has(k) && read(k);
  const hasAny = rules.size > 0;
  const cor=corruption(actor)+(hasAny ? int(active("sin")) : 0);
  const half=Math.ceil(cor/2);
  const cap=Math.floor(int(system?.characteristics?.ag?.total)/10);
  if (!hasAny) {
    const hasEngines = Boolean(fDbc.eliteEngines || flags(actor,"warhammer-dbc-automation").eliteEngines);
    const emptyPact = () => ({saved:{},stage:0,owned:false,active:false});
    return {actor,all,system,rules,has,clock,fields,read,active,cor,half,cap,momentum:0,music:false,musicPower:0,ws:0,agony:0,
      vampire:hasEngines ? pact(actor,rules,56) : emptyPact(),
      revenant:hasEngines ? pact(actor,rules,58) : emptyPact(),
      cogitor:hasEngines ? pact(actor,rules,59) : emptyPact()};
  }
  const momentum=clamp(active("momentum"),cap);
  const music=active("music");
  const musicPower=music ? int(music.degree)*clamp(music.mode,3) : 0;
  const mind=active("mind");
  const ws=mind ? int(mind.ally)*2 + int(mind.kin)*5 : 0;
  const agony=has("agony") ? Math.min(3, (Array.isArray(fields.pain) ? fields.pain : []).filter(s=>readStamp(clock,s)).length)*10 : 0;
  return {actor,all,system,rules,has,clock,fields,read,active,cor,half,cap,momentum,music,musicPower,ws,agony,
    vampire:pact(actor,rules,56),revenant:pact(actor,rules,58),cogitor:pact(actor,rules,59)};
}
const add = (o,k,n) => { o[k]=(Number(o[k])||0)+n; };
const worn = (system,k) => {
  const a=system?.absorption || {};
  return Math.max(int(system?.armor?.[k]),int(a.noShield?.[k] ?? a.armorOnly?.[k]) - int(a.natural?.[k]));
};
export function applyChaosDerived(ctx) {
  const s=ctx.chaos || chaosState(ctx.actor,ctx.items,ctx.system);
  const a=ctx.system?.absorption;
  if (!a || !s.rules.size) return;
  if (s.has("sorcery") || s.has("warpArmor") || s.has("warpPlate")) a.apVsWarpWeapon = true;
  const sys=ctx.system;
  rubricDerived(s);
  if(s.has("malearius") && s.all.some(i=>i.type==="weapon" && i.system?.equipped && /метеоритн.*молот|meteor.*hammer/i.test(i.name)) &&
    ["head","body","leftArm","rightArm","leftLeg","rightLeg"].every(k=>worn(sys,k)<=4)){
    const r=sys.extraReactions;
    sys.extraReactions={...(typeof r==="object"?r:{base:int(r)}),dodgeOnly:int(r?.dodgeOnly)+1};
  }
  if(s.read("paralysis") && sys.conditions)sys.conditions.helpless=true;
  if(s.has("converter") && sys.energy)sys.energy.maxTotal=Math.max(10,int(sys.energy.maxTotal));
  if(s.active("metal") && sys.cognition)add(sys.cognition,"upkeep",s.has("dominus")?1:2);
  if(s.active("atramentar") || s.active("visage"))sys.fearRating=Math.max(3,int(sys.fearRating));
  if(s.read("injection") && s.actor.flags?.["warhammer-dbc"]?.ablativeLayers?.some?.(l=>l.source==="chaos-virus" && l.value>0))
    sys.implantRegen=int(sys.implantRegen)+int(s.read("injection").regen);
  if(s.has("sin") && sys.corruption){
    sys.corruption.unnatural=int(s.active("sin"));
    sys.corruptionBonus=s.cor;
  }
  if(s.has("chains")) {
    const speed=stat(s.actor,"wp")*(s.active("alacrity")?2:1);
    if(sys.movement)sys.movement.hoverer={spd:speed,halfMove:speed,move:speed*2,charge:speed*3,run:speed*6};
  }
  if(s.has("coils")){
    const e=electro(s),wb=stat(s.actor,"wp");
    if(e.enabled && sys.energy)sys.energy.maxTotal=Math.max(wb,int(sys.energy.maxTotal));
    if(e.bare) {
      add(sys,"initiative",wb);
      add(sys,"talentInitMod",wb);
    }
  }
  if(s.has("assassin"))a.haywireReduce=int(a.haywireReduce)+4;
  if (s.has("fireproof")) {
    a.vsSub ||= {};
    const key=Object.keys(a.vsSub).find(k=>k.toLowerCase()==="fl") || "Fl";
    add(a.vsSub,key,5);
  }
}
export function chaosNetDamage(actor,{netDamage,armorKey,damageData={},armorNotes=[]}) {
  if (netDamage<=0) return netDamage;
  const s=chaosState(actor);
  if (s.has("heart") && damageData.warpSoak && armorKey!=="heart" && !/сердц|heart/i.test(damageData.hitLocation || "")) {
    armorNotes.push("Каменное Сердце · иммунитет к Варп-оружию вне сердца");
    return 0;
  }
  if (s.has("death") && worn(s.system,armorKey)<=2) {
    armorNotes.push("Идущие на Смерть · AP носимой брони ≤ 2, урон после поглощения ÷3 ↑");
    return Math.ceil(netDamage/3);
  }
  return netDamage;
}

export function chaosNaturalArmor(ctx,machineAP,natArmourAP) {
  const s = ctx.chaos=chaosState(ctx.actor,ctx.items,ctx.system);
  if (!s.rules.size) return {machineAP,natArmourAP};
  if (s.cogitor.stage) machineAP=Math.max(machineAP,s.cogitor.stage);
  if(s.has("divine") || s.read("steed"))natArmourAP=Math.max(natArmourAP,8);
  if(s.has("divine"))s.divineBody=int(10-Math.max(natArmourAP,machineAP));
  if (s.active("carapace")) natArmourAP=Math.max(natArmourAP,s.cor);
  if (s.active("malleable")) natArmourAP+=int(s.read("malleable").armor);
  if (s.vampire.active && s.vampire.stage>=3) natArmourAP+=2;
  return {machineAP,natArmourAP};
}
export function chaosBeforeStats(ctx) {
  const s=ctx.chaos ||= chaosState(ctx.actor,ctx.items,ctx.system);
  if (!s.rules.size) return;
  const {system,traitCharBonus:un,traitCharValueBonus:value}=ctx;
  const {vampire:v,revenant:r,cogitor:c,active,read,has}=s;
  if(has("divine") && ctx.traitArmorLoc)add(ctx.traitArmorLoc,"body",s.divineBody);
  if(read("steed")){
    for(const k of ["s","t"])un[k]=Math.max(int(un[k]),int(4-int(system.characteristics?.[k]?.supernatural)));
    add(ctx,"traitWoundsBonus",10);
  }
  if(active("dismember") && ctx.elite?.has("fleshmetal")){
    ctx.elite=new Set(ctx.elite);
    ctx.elite.delete("fleshmetal");
  }
  system.chaosWarpPlate=has("warpPlate");
  if(system.chaosWarpPlate) {
    system.implantImmuneBleeding=true;
  }
  if(active("seal"))add(value,"t",-seals(s).reduce((n,i)=>n+sealCost(i.inf),0));
  if(has("final") && read("executionFear"))system.fearRating=Math.max(2,int(system.fearRating));
  if(has("autonomy") && read("torso"))add(ctx,"traitSizeMod",-2);
  else if(has("scorpio") && read("legs")===2)add(ctx,"traitSizeMod",-1);
  if(active("malleable")){
    const form=read("malleable");
    for(const k of ["s","t","ag","ws","bs","wp","per","int","fel"])if(int(form[k]))add(un,k,int(form[k]));
    if(form.flyer)ctx.itemFlyerRating=Math.max(int(ctx.itemFlyerRating),int(form.flyer));
  }
  if(has("coils")){
    const e=electro(s);
    if(e.enabled)add(ctx,"traitSpeedMod",(e.bare ? int(system.energy?.value) : 0)+int(active("march")));
  }
  if (has("rubrica")) add(un,"wp",2);
  if (active("plate")) add(ctx,"traitArmourAll",s.half);
  if (active("magnet")) add(ctx,"traitArmourAll",Math.min(int(read("magnet")),Math.floor(int(s.read("magnetPoints"))/3)));
  if (active("carapace")) { add(value,"s",10); add(value,"t",10); }
  if (has("corpse")) {
    add(un,"t",Math.min(int(read("corpse")),s.cor+2));
    if (has("fever")) add(un,"ag",2*int(read("fever")));
  }
  if (v.owned) {
    for (const k of ["s","t","ag"]) {
      if (v.active) add(value,k,10+(v.stage>=3 && read("vampStat")===k ? 10 : 0));
      if (v.stage) add(un,k,thirstBoost(s,k));
    }
    if (v.active && v.stage>=4) system.nimble=Math.max(10,int(system.nimble));
  }
  if (v.stage>=4 || r.stage>=4 || pact(ctx.actor,s.rules,57).stage>=4) {
    const diff=Math.max(0,3-int(system.daemonicTb));
    if (diff) { add(un,"t",diff); add(system,"daemonicTb",diff); }
  }
  if (c.stage>=2) ctx.chaosDoubleCarry=true;
  if (c.stage>=3 || has("necro")) system.implantImmuneBleeding=true;
  if (c.stage>=5) add(ctx,"traitWoundsBonus",9);
  if (has("fireproof") || has("pus")) system.chaosFireproof=true;
}
export function thirstBoost(s,k) {
  const list=s.fields["boost"+k];
  const cap=[0,2,2,3,3,4][s.vampire.stage];
  return Array.isArray(list) ? clamp(list.filter(b=>readStamp(s.clock,b)).length,cap) : 0;
}
const isSocial = k=>["charm","command","commerce","deceive","inquiry","interrogate","intimidate"].includes(k);
const isWill = (k,c)=> !k && c==="wp";
const isCombat = s=>s.clock.id && s.clock.own>=0;
const isArmor = (s,re)=>s.all.some(i=>i.type==="armor" && i.system?.equipped && re.test(i.system.armorType));
const meleeArms = s=>s.all.filter(i=>i.type==="weapon" && i.system?.weaponClass==="melee" && i.system.equipped);
const classBySkill = {dodge:"ag",parry:"ws",acrobatics:"ag",athletics:"s",stealth:"ag",sleightOfHand:"ag",operate:"ag"};
export function chaosTestMods(actor,{skillKey:k="",charKey:c="",spec=""}={}) {
  const s=chaosState(actor);
  const out=[];
  if (!s.rules.size) return out;
  const {has,system,momentum:m}=s;
  const test = (key,mod,when="",extra={})=>{
    if (!has(key)) return;
    const talent=chaosLabel(key);
    out.push({key:"chaos#"+key+"#"+out.length,talent,label:[talent,when].filter(Boolean).join(" · "),mod,auto:!when,...extra});
  };
  const statKey=c || classBySkill[k];
  if(["ritual","forbiddenLore","scholasticLore","psyniscience"].includes(k) || isWill(k,c))test("incantation",0,"ритуал двойной длительности",{adv:true});
  if(k==="ritual" && s.active("monument"))test("monument",Number(s.read("monument")),"в сооружённом святилище");
  if(s.read("victory"))out.push({key:"chaos#victory",talent:"Честь Злодеев",label:"Честь Злодеев",mod:10,auto:true});
  if(statKey!=="t" && s.read("machineCommand"))out.push({key:"chaos#machineCommand",talent:"Конкордакс",label:"Конкордакс",mod:int(s.read("machineCommand")),auto:true});
  if(k==="forbiddenLore")test("golem",-10,"Варп · вселение души голема после 9 ч");
  if(k==="scholasticLore")test("transcribe",-10,"Оккультизм · день обучения у псайкера");
  if(k==="command"){
    if(s.active("litany")==="slaanesh")test("litany",30,"подчинённые в Командном Присутствии");
    const dancer=system.groupSkills?.trade?.find(r=>/dancer|танц/i.test(r.spec||r.name));
    if(dancer)test("crowd",Number(dancer.total)-Number(system.skills?.command?.total || 0),"Trade (Dancer) · Миньоны-люди");
    if(s.read("seerCommand"))test("seer",5*int(s.read("seerCommand")),"против выбранной цели");
  }
  if(["ws","s","ag"].includes(statKey) && s.read("seerContest"))test("seer",5*int(s.read("seerContest")),"встречный против цели провидения");
  if(["scrutiny","interrogate","intimidate"].includes(k)){
    const lore=system.groupSkills?.forbiddenLore?.find(r=>/mechanicum|механикум/i.test(r.spec||r.name));
    if(lore)test("rogoex",Number(lore.total)-Number(system.skills?.[k]?.total||0),"For.Lore (Mechanicum) против Механикум");
  }
  if(k==="trade" || k==="techUse")if(s.active("revengeWeapon"))test("revengeWeapon",30,"обслуживание Оружия Отмщения, его патроны и модификации");
  if(!k && c==="inf")test("legend",20,"общение с Космодесантниками или Ancient Warrior");
  if(!k && c==="wp"){
    test("cortex",0,"сопротивление чтению или контролю разума",{degX2:true});
    test("reborn",-20,"воскрешение голема в Усиленном режиме");
  }
  if(k==="commonLore")test("seer",10,"Война · Провидец Войны");
  if(["command","charm","deceive","inquiry"].includes(k))test("hunter",0,"",{dis:true});
  if(k==="techUse")test("cage",-10,"заарканить демона в пределах "+stat(actor,"int")+" м против W+0");
  if(k==="command")test("whip",total(s,"int")-total(s,"fel")-10,"машины в пределах "+total(s,"int")+" м · Command(I)");
  if(k==="forbiddenLore"){
    test("whip",-20,"Демоны · управление машинами");
    test("cell",-20,"Демоны · заключение в ячейку");
    test("form",-10,"Варп · мутация");
    test("exemptus",-60,"Псайкеры · смерть в поле зрения");
    test("exemptus",-30,"Псайкеры · убит лично (+5 за кубик выжигания души)");
  }
  if(k==="medicae" || k==="techUse")test("harvest",-20,"создать контейнер");
  if(k==="medicae"){
    test("harvest",-30,"извлечь мозг");
    test("toil",-30,"вернуть тех-тралла в человека");
    test("mold",-10,"ритуал Лепки Плоти");
    test("mold",20,"подопытный в сознании и не согласен");
    test("malleable",-10,"изменить себя");
    test("sculpturite",s.cor*5,"скульптурит");
  }
  if(s.active("alacrity") && ["dodge","acrobatics"].includes(k))test("alacrity",total(s,"wp")-total(s,"ag"));
  if(has("coils")){
    const e=electro(s);
    if(e.bare && k==="dodge" && e.charge)test("coils",2*e.charge);
    if(e.bare && k==="awareness" && e.sense)test("coils",3*stat(actor,"wp"));
  }
  const late=has("eight") ? 10*int(s.read("eight")) : 0;
  if(k==="deceive")test("lies",total(s,"int")-total(s,"fel")-late,"прокси-личность · Deceive(I)");
  if(["techUse","scholasticLore"].includes(k))test("mask",-20-late,"создание маски · Tech-Use и Оккультное");
  if(isSocial(k))test("cardinal",Math.ceil(total(s,"inf")/2),"паства Хаосопоклонников");
  if(k==="command")test("masses",Number(system.skills?.charm?.total||0)-Number(system.skills?.command?.total||0),"религиозная Орда · Charm вместо Command");
  if (s.agony) test("agony",s.agony);
  if (isCombat(s) && has("roar") && (statKey==="t" || isWill(k,c))) {
    const bonus=Math.min(12,2*(globalThis.game.combat.turns.length-1));
    if (bonus>0) test("roar",bonus,c==="wp" ? "Страх или Подавление" : "");
  }
  if (statKey==="ag" && s.musicPower) test("music",s.musicPower);
  if (statKey==="ws" && s.ws) test("mind",s.ws);
  if (m && ["ws","ag","s"].includes(statKey)) {
    test("momentum",5*m);
    if (["dodge","parry"].includes(k)) test("beast",5*m,"только естественное оружие у противника");
    if (k==="parry" && has("secutor")) {
      test("secutor",5*m,"щитом против рукопашной атаки при Rng оружия ≤ 3");
      test("secutor",10*m,"вместо предыдущего · щитом против броска при Rng оружия ≤ 3");
    }
  }
  if (s.revenant.active && ["intimidate","interrogate"].includes(k)) {
    out.push({key:"chaos#revenant",talent:"Ревенант",label:"Грозная Форма",auto:true,adv:true,mod:0});
  }
  if (isWill(k,c)) {
    const ap=worn(system,"body");
    if (ap) test("sorcery",0,"встречный против психосилы или демонического дара",{deg:Math.ceil(ap/2)});
    test("necro",10,"сопротивление телепатии");
    test("swarm",-10,"призыв Извивающегося Роя");
    test("ancient",0,"возврат ОБ после Живого Стяга");
    test("consume",-10,"конец боя без убийств");
    test("roar",0,"отступление или перемирие");
    test("nails",10,"срыв в Ярость");
  }
  if (!k && c==="t") test("plague",30,"реакция до броска урона");
  if (has("nails") && !system?.conditions?.frenzied) {
    if (isSocial(k)) test("nails",-10);
    else if (["int","wp","per","fel"].includes(statKey) || /Lore$/.test(k)) test("nails",-10,"ментальное действие");
  }
  if (isSocial(k) || ["forbiddenLore","ritual"].includes(k)) test("oath",30,"демон, чьё Истинное Имя известно");
  if (k==="techUse") {
    test("protocol",-10,"паралич рядового конструкта некронов");
    test("dogma",0,"встречный тест",{degX2:true});
  }
  if (["trade","techUse","forbiddenLore"].includes(k)) test("forge",30,"оболочка Адского Сталкера");
  if (["command","charm"].includes(k)) test("banner",10,"Живой Стяг");
  if (k==="medicae" && s.clock.id) test("organ",-10,"извлечение прогеноидов в бою");
  if (k==="commonLore" && (!spec || /^(war|война|военное дело)$/i.test(spec))) test("sage",0,spec?"":"Война",{adv:true});
  if (["techUse","logic","trade","scholasticLore","forbiddenLore","commonLore","medicae"].includes(k)) test("inspiration",0,"исследование",{degX2:true});
  if (k==="awareness") test("trail",-30,"выделить варп-след");
  if (k==="navigation") test("speed",0,"переход через Варп");
  if (k==="scholasticLore") test("translate",0,"транскрипция при обучении у псайкера",{adv:true});
  if (k==="dodge" && isArmor(s,/terminator|exosuit/)) {
    test("grace",-10);
    if (has("grace")) test("phoenix",10,"древковое оружие в двуручном хвате");
  }
  if (has("veteran")) {
    for (let i=0;i<4;i++) test("veteran",(i+1)*3,"встречный тест или реакция, Знание +"+(i*10));
  }
  return out;
}

const sonic = w=> /^(sonic|sound)$/i.test(w?.system?.weaponType) || /(^|\s)(звуков|визг|какофон|сон[ио]к|шумов|sonic|noise|blastmaster|бластмастер|doom siren|сирена рока)/i.test(w?.name);
const rending = w=>/^(r|rending|разрывной)$/i.test(w?.system?.damageType) || /\sR\b/.test(w?.system?.damage);
const selected = (opts,k)=>opts.talentToggles?.includes?.("chaos#"+k);
export function chaosAttackContext(actor,weapon,opts={},res) {
  const s=chaosState(actor);
  if (!s.rules.size) return;
  const {has,active}=s;
  const melee=!!opts.isMelee;
  const close=melee || weapon?.system?.weaponClass==="thrown";
  const hit=(k,mod,when="")=>{
    if (has(k) && mod) res.hit.push({key:"chaos#"+k,label:[chaosLabel(k),when].filter(Boolean).join(" · "),mod,auto:!when});
  };
  const toggle=(k,when)=>{if (has(k)) res.toggles.push({key:"chaos#"+k,label:chaosLabel(k)+" · "+when});};
  hit("agony",s.agony);
  if(!melee && has("rune") && active("seeker")){
    res.aimReduce=Math.max(100,int(res.aimReduce));
    res.notes.push("Пуля Искатель · избирательная стрельба без штрафа");
  }
  if(s.read("avatar"))res.hit.push({key:"chaos#avatar",label:"Аватар Металла",mod:int(s.read("avatar"))-total(s,melee?"ws":"bs"),auto:true});
  if(s.read("victory"))res.hit.push({key:"chaos#victory",label:"Честь Злодеев",mod:10,auto:true});
  if(s.read("machineCommand"))res.hit.push({key:"chaos#machineCommand",label:"Конкордакс",mod:int(s.read("machineCommand")),auto:true});
  if(s.read("enemyBook"))res.hit.push({key:"chaos#enemyBook",label:"Книга Битвы · атака по Виткису",mod:-3*int(s.read("enemyBook")),auto:false});
  if(active("revengeWeapon") && active("revengeWeapon")===weapon?.id){
    hit("revengeWeapon",10);
    hit("revengeWeapon",10,"дополнительная Ненависть");
  }
  if(!melee){
    hit("fusillade",10,"стрельба из пары оружия");
    if(["basic","heavy","rifle"].includes(weapon?.system?.weaponClass))hit("salvo",10,"два тяжёлых оружия или винтовки");
    if(["basic","rifle"].includes(weapon?.system?.weaponClass))hit("justaerin",10,"винтовка и рукопашное оружие");
  }
  if (close) hit("music",s.musicPower);
  if (melee) {
    if(has("seer")){
      hit("seer",3*int(s.read("seerHit")),"по цели провидения");
      if(s.read("seerDamage"))toggle("seer","по цели провидения · +"+s.read("seerDamage")+" Dmg");
    }
    if(active("witchslayer"))toggle("witchslayer","по цели провидения · Sanctified");
    if (active("final") && has("execution"))toggle("final","двуручная Казнь · удар "+s.read("final").index);
    if (active("prey"))res.notes.push("Отмеченная Добыча · Преимущество на атаки Казни по отмеченной цели.");
    hit("mind",s.ws);
    hit("momentum",5*s.momentum);
    hit("beast",5*s.momentum,"против естественного оружия");
    hit("warpDash",20,"первая атака после рывка из тени, цель не заметила, без Избегания");
    if(!s.active("acupuncture") || s.read("acupuncture").includes("supremacy"))toggle("stance","Превосходство, цель лежит · +2d10");
    if (rending(weapon)) {
      if (s.cor) toggle("offering","первое попадание этим оружием после убийства за "+s.cor+" Ходов · +"+s.half+" Dmg, Sanctified");
      if (has("hardened")) res.notes.push("Закалённое в Крови · после первого нанесённого урона оружие не выбивают, не ломают и не отнимают до конца боя.");
    }
  } else {
    toggle("rune","одиночный выстрел рунной пулей");
    if (has("rune")) toggle("pierce","успешный W+0, удвоить тPR одиночного рунного выстрела");
    if (sonic(weapon)) toggle("song","Concussive (3) вместо урона до следующего Хода");
  }
  if (active("destructor") && has("structural")) toggle("destructor","одиночная избирательная по техноброне, машине или зданию");
  if (active("assault")) hit("assault",3*int(s.read("assault")),"та же цель");
  if (has("ambush")) res.notes.push("Засада Телепорта · Преимущество на первую атаку в 5 м в Раунд прибытия.");
}
export function chaosAttack(actor,item,{isMelee,entries,fx,opts={},unarmedAttack,rofMode}={}) {
  const s=chaosState(actor);
  if (!s.rules.size || !entries || !fx) return;
  const {active,has}=s;
  const prop=(key,rating=0)=>{
    const old=entries.find(e=>e.key===key);
    if (!old) entries.push(rating ? {key,rating} : {key});
    else if (rating>int(old.rating)) old.rating=rating;
  };
  const boost=(k,dmg,pen,desc="")=>{
    add(fx,"dmg",dmg); add(fx,"pen",pen);
    (fx.notes ||= []).push([chaosLabel(k),dmg && "+"+dmg+" Dmg",pen && "+"+pen+" Pen",desc].filter(Boolean).join(" · "));
  };
  const chosen=k=>has(k) && selected(opts,k);
  if(s.read("orders")==="undivided"){
    const ex=entries.find(e=>e.key==="extreme");
    if(ex)ex.rating=Math.max(2,Math.min(9,(int(ex.rating)||10)-1));
    else prop("extreme",9);
    boost("litany",0,0,"Extreme");
  }
  const close=isMelee || item?.system?.weaponClass==="thrown";
  if (close && has("symphony") && s.music?.mode>=2 && s.music.degree>=6) {
    prop("precise"); prop("felling",int(s.music.degree)-5);
    boost("symphony",0,0,"Precise, Felling "+(s.music.degree-5));
  }
  const single=["single","standard","called","calledShot"].includes(rofMode ?? opts.rofMode);
  if (has("structural") && single && opts.aimTarget && opts.aimTarget!=="none") {
    const ib=stat(actor,"int");
    boost("structural",ib,active("destructor") && chosen("destructor") ? Math.ceil(ib/2) : 0);
  }
  if (isMelee) {
    if(chosen("seer") && s.read("seerDamage"))boost("seer",int(s.read("seerDamage")),0);
    if(chosen("witchslayer") && active("witchslayer"))prop("sanctified");
    if (chosen("final") && active("final") && has("execution") && (!opts.gripKey || opts.gripKey==="2р")) {
      const step=clamp(active("final").index-1,4);
      const extreme=entries.find(e=>e.key==="extreme");
      if(extreme)extreme.rating=Math.min(int(extreme.rating)||10,9-step);
      else prop("extreme",9-step);
      prop("proven",5+step);
      boost("final",0,0,"Extreme ("+(9-step)+"), Proven ("+(5+step)+")");
    }
    if (active("flame")) {
      for (let i=entries.length-1;i>=0;i--) if (entries[i].key==="primitive") entries.splice(i,1);
      boost("flame",s.half,s.half,"без Primitive, игнорирует Daemonic и Stuff of Nightmares");
    }
    if (active("skulls")) boost("skulls",2,0);
    if (s.momentum && has("dimachaerus")) {
      const pair=meleeArms(s);
      if (pair.length>=2 && pair.some(i=>i===item || (item?.id && i.id===item.id))) boost("dimachaerus",s.momentum,0);
    }
    if (chosen("stance") && (!s.active("acupuncture") || s.read("acupuncture").includes("supremacy"))) { add(fx,"bonusDice",2); boost("stance",0,0,"+2d10"); }
    if (chosen("offering") && rending(item) && s.cor) { prop("sanctified"); boost("offering",s.half,0,"Sanctified"); }
    if (has("poison") && (unarmedAttack || (item?.id && active("poison")===item.id))) {
      prop("toxic",2);prop("corrosive",2);boost("poison",0,0,"Toxic (2), Corrosive (2)");
    }
    if (s.vampire.stage>=1 && /укус|\bbite\b/i.test(item?.name)) {
      prop("precise"); prop("razorSharp");
      boost("p56s1",0,0,"Precise, Razor Sharp");
    }
    if (s.cogitor.stage===5 && (unarmedAttack || /кулак|\bfist\b/i.test(item?.name))) {
      prop("warpWeapon"); boost("p59s5",0,0,"Warp Weapon");
    }
  } else {
    if (sonic(item)) {
      const power=int(active("wail"));
      if (power) boost("wail",power,power);
      if (chosen("song")) {
        fx.noDamage=true; prop("concussive",3); boost("song",0,0,"Concussive (3), без урона");
      }
    }
    if (single && has("rune") && (chosen("rune") || chosen("pierce"))) {
      const pr=int(s.system.psyker?.currentRating ?? s.system.psyker?.rating)*(chosen("pierce") ? 2 : 1);
      boost("rune",pr,Math.floor(pr/2));
    }
  }
  if (has("bile") && /плевок|кислота бетчера|\bspit\b|betcher/i.test(item?.name)) {
    (fx.bonusFormulas ||= []).push("1d5"); boost("bile",0,1,"+1d5");
  }
}
