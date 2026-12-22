import test from "node:test";
import assert from "node:assert/strict";
import { activeWychTalent, bloodDancer, wychBlocked, superagilityHits, hitsForDefender } from "../module/elite/wych.mjs";
import { ELITE_ARCHETYPES } from "../module/constants/elite-archetypes.mjs";
import { drukhariItemPatch } from "../module/seed/drukhari-fix.mjs";
import { extractBrutalChargeBonus } from "../module/automation/rules/talents/helpers.mjs";

const ns = "warhammer-dbc";
const entries = ELITE_ARCHETYPES.filter(e => ["Ведьма","Суккуб"].includes(e.name));
const make = () => ({
  system: { characteristics: { ws:{bonus:7}, ag:{bonus:7} } },
  items: entries.flatMap(e => e.talents.map(([name]) => ({ type: "talent", name })))
});

test("Двенадцать талантов зависят от носимой брони и установленных имплантов, черты остаются активны", () => {
  const a = make();
  assert.equal(a.items.length,12);
  a.items.push({ type:"armor", name:"Ведьмин Костюм", system:{equipped:true} });
  assert.equal(a.items.some(i=>wychBlocked(a,i)),false);
  const imp = { type:"implant", flags:{ [ns]:{installed:true} }, system:{effects:{naturalArmour:1}} };
  a.items.push(imp,{type:"trait",name:"Storm of Blades / Шторм Клинков"});
  assert.equal(a.items.filter(i=>wychBlocked(a,i)).length,12);
  imp.flags[ns].installed = false;
  assert.ok(activeWychTalent(a,"Performance of Blades"));
  a.items.push({type:"armor",name:"Ведьмин шлем",system:{equipped:true}});
  assert.equal(activeWychTalent(a,"Performance of Blades"),false);
});

test("Кровавый Танцор действует только с оружием из перечня", () => {
  const a = make();
  for (const name of ["Гекатрийский Клинок (Друкхари)", "Ведьмин Клинок (Друкхари)", "Клинок Суккуба","Гекатрийское Копьё"]) {
    assert.equal(bloodDancer(a,{name}),true);
  }
  assert.equal(bloodDancer(a,{name:"Клинок Инкуба"}),false);
  assert.equal(bloodDancer({items:[]},{name:"Клинок Суккуба"}),false);
});

test("Сверхловкость для отдельной цели без повторного вычитания и превращения промаха в попадание", () => {
  const a=make();
  for(const mode of ["full","semi","wideFull","wideSemi"]) assert.equal(superagilityHits(a,7,mode),4);
  for(const mode of ["single","suppression"]) assert.equal(superagilityHits(a,7,mode),7);
  for(const count of [0,1,2,6]) assert.equal(superagilityHits(a,count,"melee",{isSwift:true}),[0,1,1,3][[0,1,2,6].indexOf(count)]);
  const attack={deferSuperagility:true,opts:{isLightning:true}};
  const msg={flags:{[ns]:{attack}}},hits=[1,2,3,4,5];
  assert.deepEqual(hitsForDefender(msg,a,hits),[1,2]);
  assert.equal(hitsForDefender(msg,{items:[]},hits),hits);
  attack.deferSuperagility=false;
  assert.equal(hitsForDefender(msg,a,hits),hits);
});

test("Миграция Суккуба сохраняет авторский текст, XP и неродственные источники Натиска", () => {
  const a=make(), old={id:"source",name:"Brutal Charge (WS.b) / Жестокий Натиск",type:"trait",system:{benefit:"Текст ГМ"}};
  a.items.push(old);
  assert.equal(extractBrutalChargeBonus(a),7);
  assert.equal(drukhariItemPatch(old),null);
  old.flags={[ns]:{eliteGrant:"Суккуб"}};
  assert.equal(extractBrutalChargeBonus(a),4);
  const patch=drukhariItemPatch(old);
  assert.deepEqual(patch,{_id:old.id,name:"Brutal Charge (½ WS.b) / Жестокий Натиск"});
  Object.assign(old,patch);
  assert.equal(drukhariItemPatch(old),null);
  assert.equal(extractBrutalChargeBonus(a),4);
  const grants=["ws","ag","per"].map(stat=>({stat,value:3}));
  const marker={id:"m",name:"Элитный архетип: Суккуб",type:"trait",flags:{[ns]:{eliteGrant:"Суккуб",eliteMarker:{}}},system:{effects:{charValueBonuses:grants}}};
  assert.deepEqual(drukhariItemPatch(marker),{_id:"m","system.effects.charValueBonuses":grants.slice(0,2)});
  grants[2].value=4;
  assert.equal(drukhariItemPatch(marker),null);
});
