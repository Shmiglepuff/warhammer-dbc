// Book 13, snapshot 712c412f… (DOCX): Base of Servitor, Profile Fighter/Worker, Bullpup.
import { test } from "node:test";
import assert from "node:assert/strict";
import { previewProgram, programOf, checkSelection } from "../module/mechanicum/servitor-program.mjs";
import { servitorBase } from "../module/mechanicum/servitor-bases.mjs";
import { surgeryPlan, primitiveUpdate } from "../module/mechanicum/servitor-surgery.mjs";
import { servitorExample } from "./servitor-choices-fixtures.mjs";

const actor=(name,items=[],servitor)=>({
  name,type:"character",isOwner:true,flags:{"warhammer-dbc":{servitor}},items,
  system:{notes:"",characteristics:{ag:{base:48}},groupSkills:{}}
});
const trait=name=>({type:"trait",name});
const part=(name,installed=false)=>({name,type:"implant",system:{},flags:{"warhammer-dbc":{installed}}});
const reflash=(base,id,choices={})=>actor("Дрон",[],{base,ids:[id],choices});

test("Когитатор распознаёт переименованные базы из библиотеки и не принимает обычного персонажа",()=>{
  assert.equal(servitorBase(actor("Страж",[trait("Профильный Боец")])), "armed");
  assert.equal(servitorBase(actor("Альфа",[trait("Base of Servitor / База Сервитора"),trait("Профильный Рабочий")])), "labor");
  assert.equal(servitorBase(actor("Прометей",[trait("Machine (3)")])),null);
  assert.equal(previewProgram({actor:actor("Человек"),ids:[],base:"armed"}).ok,false);
  assert.equal(previewProgram({actor:{...actor("Трудовой Сервитор"),pack:"bestiary"},ids:[],base:"labor"}).ok,false);
});

test("База из старого компендиума получает недостающие профессии без сброса купленных уровней",()=>{
  const worker=actor("Грузчик",[trait("Профильный Рабочий")]);
  worker.system.groupSkills.trade=[{specialty:"Техномат",rank:"expert",cost:800}];
  const p=previewProgram({actor:worker,base:"labor",ids:["labor-loaded"],choices:servitorExample("labor-loaded","labor")});
  assert.equal(p.ok,true,p.error);
  assert.ok(p.extras.baseGroupSkills.some(s=>s.specialty==="Технология" && s.rank==="knows"));
  assert.ok(!p.extras.baseGroupSkills.some(s=>s.specialty==="Техномат"));
  assert.equal(worker.system.groupSkills.trade[0].cost,800);
});

test("Нельзя подменить базу, переписать заводские классы и применить устаревший черновик",()=>{
  const a=reflash("armed","armed-clipeus",servitorExample("armed-clipeus","armed"));
  const c=programOf(a);
  assert.equal(checkSelection(c,"labor",["labor-loaded"],{}).ok,false);
  assert.equal(checkSelection(c,"armed",[],{}).ok,false);
  assert.equal(checkSelection(c,"armed",["armed-clipeus","armed-herakles"],{}).ok,false);
  assert.match(previewProgram({actor:a,base:"armed",ids:c.ids,choices:c.choices,stamp:"old"}).error,/изменились/);
  const p=previewProgram({actor:a,base:"armed",ids:c.ids,choices:{...c.choices,talent1:c.choices.talent2}});
  assert.equal(p.ok,false);
});

test("Буллпап меняет режим укуса без смены программы. Тракторис не отключает защиту без нужных знаний",()=>{
  const mastiff=reflash("mastiff","mastiff-bullpup",{bullpup:"shock"});
  const p=previewProgram({actor:mastiff,ids:["mastiff-bullpup"],base:"mastiff",choices:{bullpup:"tearing"}});
  assert.equal(p.ok,true,p.error);
  assert.equal(p.mode,"runtime");
  const t=reflash("armed","armed-tractoris");
  const draft={actor:t,base:"armed",ids:["armed-tractoris"]};
  assert.equal(previewProgram({...draft,choices:{tractorisMode:"mirror"}}).mode,"runtime");
  assert.equal(previewProgram({...draft,choices:{tractorisSafety:"lethal"}}).ok,false);
  assert.equal(previewProgram({...draft,choices:{tractorisPrimaris:"yes"}}).ok,false);
});

test("Сервиторизация учитывает обе конечности, не изымает установленные протезы хирурга и сохраняет расу",()=>{
  const patient=actor("Пациент",[part("Бионическая Рука (Легион)",true),trait("Эльдар")]);
  const doctor=actor("Медик",[part("Bionic Arm (Standard)",true),part("Bionic Leg"),part("Bionic Leg"),part("Cortical Implant")]);
  doctor.system.skills={medicae:{total:63}};
  assert.equal(surgeryPlan(doctor,patient).ok,false);
  doctor.items.push(part("Bionic Arm (Weapon)"));
  const p=surgeryPlan(doctor,patient);
  assert.equal(p.ok,true,p.error);
  assert.equal(p.threshold,33);
  assert.equal(p.materials[0].selected[0].owner,patient);
  assert.equal(p.materials[0].selected[1].item.name,"Bionic Arm (Weapon)");
  const patch=primitiveUpdate(patient);
  assert.deepEqual(Object.values(patch),[15,15,10,10,10,10,33]);
  assert.equal(surgeryPlan(patient,patient).ok,false);
  assert.equal(surgeryPlan(doctor,{...patient,statuses:new Set(["dead"])}).ok,false);
  assert.equal(surgeryPlan(doctor,reflash("armed","armed-jupiter")).ok,false);
});
