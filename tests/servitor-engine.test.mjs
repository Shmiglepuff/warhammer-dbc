import test from "node:test";
import assert from "node:assert/strict";
import { applyServitorLoadout, legacyServitorIds } from "../module/mechanicum/servitor-engine.mjs";
import { MECHANICUM_BESTIARY } from "../module/constants/mechanicum-bestiary.mjs";
import { getServitorVariant, resolveServitorVariants, listServitorVariants } from "../module/constants/mechanicum-servitors.mjs";
import { SV_BASES } from "../module/mechanicum/servitor-bases.mjs";
import { GROUP_SKILLS_DEF, SKILLS_DEF } from "../module/constants/skills.mjs";

const NS = "warhammer-dbc";
function update(doc, data) {
  for (const [k,v] of Object.entries(data)) {
    const keys = k.split(".");
    const key = keys.pop();
    const p = keys.reduce((p,k) => p[k] ??= {},doc);
    if (key.startsWith("-=")) delete p[key.slice(2)];
    else p[key] = structuredClone(v);
  }
  return doc;
}

function actor(base) {
  const stat = MECHANICUM_BESTIARY.find(b => b.name.split(" / ")[0] === SV_BASES[base][1]);
  const system = structuredClone(stat.system);
  system.groupSkills ??= {};
  for (const g in GROUP_SKILLS_DEF) system.groupSkills[g] ??= [];
  for (const s in SKILLS_DEF) system.skills[s] ??= {rank:"untrained",grantedRank:"untrained",cost:0};
  const items = stat.kit.map((i,n) => ({...structuredClone(i.inline ?? {name:i.q[0], type:"talent",system:{}}), _id:"id"+n}));
  return { system,items,flags:{}, isOwner:true,
    async update(p) { return update(this,p); },
    async createEmbeddedDocuments(_,docs) {
      this.items.push(...structuredClone(docs));
      return docs;
    },
    async deleteEmbeddedDocuments(_,ids) {
      const out = this.items.filter(d=>ids.includes(d._id));
      this.items = this.items.filter(d=>!ids.includes(d._id));
      return out;
    },
    async updateEmbeddedDocuments(_,patches) {
      return patches.map(p=>update(this.items.find(d=>d._id===p._id),p));
    }
  };
}
async function flash(a, ids, extras = {}, choices = {}) {
  const base = a.flags[NS]?.servitor?.base ?? getServitorVariant(ids[0])?.base;
  const resolved = resolveServitorVariants(ids,choices);
  assert.ok(resolved.ok,resolved.error);
  return applyServitorLoadout(a,{base,ids,...resolved,extras,choices,mode:a.flags[NS] ? "reflash" : "create"});
}
const chars = a => a.system.characteristics;
const traits = (a,re) => a.items.filter(i=>i.type==="trait" && re.test(i.name));
const itemsOf = a => structuredClone(a.items).sort((a,b)=>a._id.localeCompare(b._id));

test("Механикум §966: Пугнис заменяет исходный Unnatural S (2) и снимается без потери личных правок", async () => {
  const a = actor("armed");
  const trait = traits(a,/^Unnatural/)[0];
  const id = trait._id;
  trait.name = "Сверхъестественная Сила (2)";
  for (let i=0; i<2; i++) {
    await flash(a,["armed-pugnis"],{addTalents:["Lightning Reflexes","Молниеносные Рефлексы"]});
    assert.equal(chars(a).ws.base,35);
    assert.equal(chars(a).bs.base,10);
    assert.equal(traits(a,/^Unnatural/).length,1);
    const fx = traits(a,/^Unnatural/)[0].system.effects;
    assert.equal(fx.charBonusValue,4);
    assert.equal(fx.charBonusStat,"s");
    assert.equal(traits(a,/^Unnatural/)[0]._id,id);
    const talents = a.items.filter(i=>/Lightning Reflexes/.test(i.name));
    assert.equal(talents.length,1);
    assert.ok(talents[0].system.granted && !talents[0].system.cost && talents[0].system.benefit);
  }
  chars(a).bs.base = 21;
  a.system.notes += "<p>Запись игрока</p>";
  await flash(a,[]);
  assert.equal(chars(a).ws.base,25);
  assert.equal(chars(a).bs.base,21);
  assert.equal(traits(a,/^Сверхъестественная/)[0].system.effects.charBonusValue,2);
  assert.ok(a.system.notes.endsWith("<p>Запись игрока</p>"));
  assert.equal(a.items.filter(i=>/Lightning Reflexes/.test(i.name)).length,0);
});

test("Защита Машины и прибавки WS не накапливаются, смена программы не лечит раны", async () => {
  const a = actor("armed");
  const max = a.system.wounds.max;
  await flash(a,["armed-arco-eviscerator"]);
  a.system.wounds.value -= 4;
  await flash(a,["armed-arco-eviscerator"]);
  assert.equal(chars(a).ws.base,35);
  assert.equal(a.system.wounds.value,11);
  const mach = traits(a,/^Machine/);
  assert.equal(mach.length,1);
  assert.equal(mach[0].system.effects.machine,3);
  assert.equal(mach[0].system.effects.armourAll,0);
  await flash(a,[]);
  assert.equal(a.system.wounds.value,max - 4);
  assert.equal(traits(a,/^Machine/)[0].system.effects.armourAll,6);
});

test("Профессиональный профиль повышает бесплатную специализацию и не удаляет ручную при сбросе",async()=>{
  const a = actor("labor");
  const base = {group:"trade",specialty:"Инженер",rank:"knows"};
  const extras = {baseGroupSkills:[base],addGroupSkills:[{...base,specialty:"Engineer",rank:"veteran"}]};
  await flash(a,["labor-loaded"],extras,{baseTrade0:"Инженер",p0Trade0:"Инженер"});
  const trade = () => a.system.groupSkills.trade;
  assert.equal(trade().filter(e=>e.specialty==="Инженер").length,1);
  assert.equal(trade().find(e=>e.specialty==="Инженер").grantedRank,"veteran");
  assert.equal(chars(a).int.base,35);
  trade().push({specialty:"Повар",rank:"trained",cost:100});
  await flash(a,[]);
  assert.equal(chars(a).int.base,30);
  assert.equal(trade().find(e=>e.specialty==="Инженер").rank,"knows");
  assert.equal(trade().find(e=>e.specialty==="Повар").cost,100);
  assert.deepEqual(a.flags[NS].servitor.choices,{baseTrade0:"Инженер"});
});

test("Перенос макроса 0.9.9 исправляет задвоение Unnatural и снимает только точные старые модификаторы",async()=>{
  const a = actor("armed");
  const v = getServitorVariant("armed-pugnis");
  a.system.notes += "<p><b>Шаблон / Перепрошивка ("+v.name+"):</b> Старое описание.</p>";
  a.items.push({_id:"old",type:"trait",name:"Unnatural S (4)",system:{source:v.name,rating:4,effects:{charBonuses:[{stat:"s",value:4}]}}});
  chars(a).ws.base=35;
  chars(a).bs.base=18;
  assert.deepEqual(legacyServitorIds(a),["armed-pugnis"]);
  await flash(a,["armed-pugnis"]);
  assert.equal(traits(a,/^Unnatural/).length,1);
  await flash(a,[]);
  assert.equal(chars(a).ws.base,25);
  assert.equal(chars(a).bs.base,18);
  assert.equal(traits(a,/^Unnatural/)[0].system.rating,2);
  assert.ok(!a.system.notes.includes("Шаблон / Перепрошивка"));
});

test("Откат после ошибки записи возвращает базовый комплект и параметры",async()=>{
  const a = actor("armed"), rows = itemsOf(a);
  a.update=async()=>{throw new Error("Сбой записи")};
  await assert.rejects(flash(a,["armed-pugnis"]),/Сбой записи/);
  assert.deepEqual(itemsOf(a),rows);
  assert.equal(chars(a).ws.base,25);
  assert.deepEqual(a.flags,{});
});

test("Повтор записи не размножает снаряжение и не складывает модификаторы всех 58 вариантов",async()=>{
  for (const v of listServitorVariants()) {
    const a=actor(v.base);
    const initial=itemsOf(a), sys=structuredClone(a.system);
    await flash(a,[v.id]);
    const once=itemsOf(a);
    await flash(a,[v.id]);
    assert.deepEqual(itemsOf(a),once,v.id);
    // Сброс здесь вызывает непосредственно движок. Право сброса для
    // неизменяемых классов в интерфейсе проверяется до применения.
    await flash(a,[]);
    assert.deepEqual(itemsOf(a),initial,v.id);
    assert.deepEqual(a.system,sys,v.id);
  }
});

test("Дефолты схемы v14 и автоматическая связь с оружием переживают повторную запись",async()=>{
  const {ABILITY_ITEM_DEFAULTS} = await import("../module/data/defaults/items-abilities.mjs");
  const a=actor("armed");
  const create=a.createEmbeddedDocuments;
  a.createEmbeddedDocuments=async function (kind,docs) {
    for (const row of docs) {
      const fx = ABILITY_ITEM_DEFAULTS[row.type]?.effects;
      if (fx) row.system.effects={...structuredClone(fx),...row.system.effects};
    }
    return create.call(this,kind,docs);
  };
  await flash(a,["armed-incendio"]);
  const arms = a.items.filter(i=>i.type==="implant");
  assert.equal(arms.length,2);
  assert.ok(arms.every(i=>i.flags[NS].installed));
  arms[0].flags[NS].twinId="paired";
  const firstGun = a.items.find(i=>i.type==="weapon" && i.system.magazineMax>0);
  firstGun.system.magazineCur=1;
  const before=itemsOf(a);
  await flash(a,["armed-incendio"]);
  assert.deepEqual(itemsOf(a),before);
  await flash(a,[]);
  assert.equal(a.items.filter(i=>i.type==="implant").length,0);
});

test("Психическая программа включает нужную школу псайкера, затем корректно возвращает параметры",async()=>{
  const a=actor("skull");
  a.system.psyker = {class:"bound",rating:0,sustain:0};
  a.system.isPsyker=false;
  await flash(a,["skull-mimir"],{},{psykerType:"unbound"});
  assert.ok(a.system.isPsyker);
  assert.equal(a.system.psyker.rating,3);
  assert.equal(a.system.psyker.class,"unbound");
  await flash(a,[]);
  assert.equal(a.system.isPsyker,false);
  assert.deepEqual(a.system.psyker,{class:"bound",rating:0,sustain:0});
});

test("Паттерн Самеха использует Восприятие только для своих тестов (Механикум §2967–2972)",async()=>{
  const {prepareSkillsAndXp}=await import("../module/data/derived/character/skills-and-xp.mjs");
  const a=actor("redemption");
  a.system.experience = {total:0};
  await flash(a,["redemption-lurker"]);
  const ctx={actor:a,system:a.system,buckets:{trait:[],talent:[],psychicPower:[],techPower:[]},
    chars:a.system.characteristics,diseaseAcrobaticsMod:0};
  prepareSkillsAndXp(ctx);
  assert.equal(a.system.skills.techUse.total,60);
  assert.equal(a.system.skills.techUse.testChar,"per");
  assert.equal(a.system.groupSkills.trade.length,3);
  assert.ok(a.system.groupSkills.trade.every(v=>v.total===60));
});

test("Повторные выдачи двух специализаций базового таланта не создают общий экземпляр и переживают сброс",async()=>{
  const a=actor("schismatical");
  a.items = a.items.filter(i=>!/Litany of Cleaning/.test(i.name));
  await flash(a,["schismatical-superarray"],{baseTalents:["Litany of Cleaning (Bolt)","Litany of Cleaning (Las)"]},
    {baseLitany0:"Bolt",baseLitany1:"Las"});
  await flash(a,[]);
  assert.deepEqual(a.items.filter(i=>/Litany of Cleaning/.test(i.name)).map(i=>i.system.specialization),["Bolt","Las"]);
  assert.deepEqual(a.flags[NS].servitor.choices,{baseLitany0:"Bolt",baseLitany1:"Las"});
});

test("Доработка одной из пары серво-рук остаётся у игрока и не создаёт третью",async()=>{
  const a=actor("armed");
  const opts={pugnisArms:"2"};
  await flash(a,["armed-pugnis"],{},opts);
  const arms = () => a.items.filter(i=>i.type==="weapon" && /^Servo-Arm/.test(i.name));
  assert.equal(arms().length,2);
  arms()[0].system.damage="2d10+14";
  for (let i=0;i<2;i++) {
    await flash(a,["armed-pugnis"],{},opts);
    assert.equal(arms().length,2);
    assert.equal(arms().filter(i=>i.system.damage==="2d10+14").length,1);
  }
  await flash(a,[]);
  assert.equal(arms().length,1);
  assert.equal(arms()[0].system.damage,"2d10+14");
});

test("Старое оружие Пугниса опознаётся по полному профилю, личная серво-рука с тем же именем не удаляется",async()=>{
  const a=actor("armed"), v=getServitorVariant("armed-pugnis");
  a.system.notes+="<p><b>Шаблон / Перепрошивка ("+v.name+"):</b> Из старого макроса</p>";
  const item={_id:"old",type:"weapon",name:"Servo-Arm / Серво-Рука",system:{
    damage:"1d10+14",penetration:0,quality:"common",special:v.addWeapons[0],range:0
  }};
  a.items.push(item,{...structuredClone(item),_id:"hand",system:{...item.system,range:5}});
  await flash(a,["armed-jupiter"]);
  assert.ok(!a.items.some(i=>i._id==="old"));
  assert.ok(a.items.some(i=>i._id==="hand"));
});

test("Броня техмита из макроса 0.9.9 не складывается с новым усилением",async()=>{
  const a=actor("techmite");
  const v=getServitorVariant("techmite-exovator");
  a.system.notes+="<p><b>Шаблон / Перепрошивка ("+v.name+"):</b> Из старого макроса</p>";
  a.system.armor={head:3,body:3,leftArm:3,rightArm:3,leftLeg:3,rightLeg:3};
  await flash(a,[v.id]);
  assert.ok(Object.values(a.system.armor).every(n=>n===0));
  assert.equal(traits(a,/Усиления корпуса/)[0].system.effects.apAll,3);
  await flash(a,["techmite-oculi"]);
  assert.equal(traits(a,/Усиления корпуса/).length,0);
  assert.equal(traits(a,/Hoverer/)[0].system.effects.flyer,10);
});
