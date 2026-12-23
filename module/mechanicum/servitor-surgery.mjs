import { NS, esc } from "../helpers/html.mjs";
import { isImplantInstalled } from "../automation/core/actor-access.mjs";
import { evalTest, testOpts } from "../helpers/test.mjs";
import { servitorBase } from "./servitor-bases.mjs";
import { SERVITORIZATION_RULES } from "../constants/mechanicum-servitors.mjs";

const parts = [
  ["Бионические руки", 2, /bionic arm\b|бионическ[а-яё]+ рук[аи]/i, ["Левая рука","Правая рука"]],
  ["Бионические ноги", 2, /bionic leg\b|бионическ[а-яё]+ ног[аи]/i, ["Левая нога","Правая нога"]],
  ["Кортикальный имплант", 1, /cortical implant|кортикальн[а-яё]+ имплант/i, ["Голова"]]
];
export function canOperateOn(actor) {
  return actor?.type === "character" && actor.isOwner && !actor.pack && !servitorBase(actor)
    && !actor.statuses?.has("dead") && !actor.effects?.some(e => e.statuses?.has("dead"));
}

export function surgeryPlan(operator, patient) {
  const skill = operator?.system?.skills?.medicae;
  const threshold = (Number(skill?.total) || 0) - 30;
  const materials = parts.map(([label, count, re, locations]) => {
    const items = [];
    for (const owner of [patient, operator]) {
      if (!owner || (patient === operator && owner === operator)) continue;
      for (const item of owner.items || []) {
        if (!["implant","cybernetic"].includes(item.type) || !re.test(item.name) || /flesh-crafted|биологический/i.test(item.name)) continue;
        const installed = isImplantInstalled(item);
        if (owner === operator && installed) continue;
        items.push({owner, item, installed});
      }
    }
    const selected = items.sort((a,b)=>Number(b.installed)-Number(a.installed)).slice(0,count);
    const used = new Set(selected.filter(row=>row.installed).map(row=>row.item.system?.installed));
    for (const row of selected) {
      row.location = locations.find(l=>!used.has(l));
      if (!row.installed) used.add(row.location);
    }
    return { label, count, selected };
  });
  const missing = materials.filter(m=>m.selected.length < m.count).map(m=>m.label);
  const error = !canOperateOn(patient) ? "Выберите живого персонажа, доступного для изменения."
    : !operator?.isOwner || operator === patient ? "Выберите другого персонажа для проведения операции."
    : missing.length ? `Нужны компоненты — ${missing.join(", ")}.` : "";
  return { threshold, materials, error, ok: !error };
}

export function primitiveUpdate(patient) {
  const update = {};
  const chars = patient._source?.system?.characteristics ?? patient.system.characteristics;
  for (const [k,v] of Object.entries({ws:15,bs:15,int:10,per:10,wp:10,fel:10,ag:Math.max(0,Number(chars?.ag?.base || 0)-15)})) {
    update[`system.characteristics.${k}.base`] = v;
  }
  return update;
}

export async function servoManipulator() {
  const { IMPLANT_LIBRARY } = await import("../constants/implants.mjs");
  const data = foundry.utils.deepClone(IMPLANT_LIBRARY.find(i=>i.name.startsWith("Servo-Manipulator")));
  if (!data) throw new Error("Серво-манипулятор отсутствует в библиотеке имплантов.");
  data.flags = {[NS]:{installed:true}};
  data.system.installed = "Плечо";
  return data;
}

function primitiveTraits(patient) {
  const traits = [...patient.items].filter(i=>i.type==="trait");
  const existing = traits.find(i=>/^(machine\b|машина(?:\s|$))/i.test(i.name));
  const add = [{
    name:"Base of Servitor / База Сервитора",type:"trait",
    system:{hasRating:true,rating:2,benefit:"Машина (3), кулаки, +40 на сопротивление одержимости, −20 демону. Питательная паста либо два часа зарядки. Сон и отдых не требуются."}
  }];
  if (!traits.some(i=>/natural weapons|природное оружие/i.test(i.name))) {
    add.push({name:"Natural Weapons (1, Кулаки)",type:"trait",system:{hasRating:true,rating:1,benefit:"Естественное оружие сервитора."}});
  }
  const machine = {name:"Machine (3) / Машина (3)",type:"trait",system:{rating:3,hasRating:true,benefit:"Бронированное тело сервитора.",effects:{armourAll:3}}};
  if (!existing) add.push(machine);
  return {add,existing,machine};
}

// The confirmation belongs to the calling UI. Only a failed test can mark a patient dead.
// Never remove the patient or replace their racial traits, history or linked tokens.
export async function operateServitor(operator, patient, manipulator = false) {
  const plan = surgeryPlan(operator, patient);
  if (!plan.ok) throw new Error(plan.error);
  const { checkServitorOperator } = await import("./servitor-choices.mjs");
  const check = checkServitorOperator(operator,{mode:"surgery",ids:[],choices:{},variants:[],extras:{}});
  if (!check.ok) throw new Error(check.error);
  const roll = await new Roll("1d100").evaluate();
  const result = evalTest(roll.total,plan.threshold,testOpts(operator,"int"));
  const surgery = {date:new Date().toLocaleString("ru-RU"), operatorName:operator.name, hours:SERVITORIZATION_RULES.durationHours,
    threshold:plan.threshold, roll:roll.total, success:result.success};
  if (result.success) {
    const {add,existing,machine} = primitiveTraits(patient);
    const updateItems = [], transfer = [];
    if (existing) updateItems.push({_id:existing.id, name:machine.name,"system.hasRating":true,"system.rating":3,
      "system.effects.machine":0,"system.effects.armourAll":3});
    if (manipulator && !patient.items.some(i=>/servo.manipulator|серво.манипулятор/i.test(i.name))) add.push(await servoManipulator());
    for (const {selected} of plan.materials) {
      for (const {owner,item,installed,location} of selected) {
        if (installed) continue;
        if (owner === patient) {
          updateItems.push({_id:item.id,[`flags.${NS}.installed`]:true,"system.installed":location});
        } else {
          const obj = item.toObject();
          transfer.push(obj);
          const copy = foundry.utils.deepClone(obj);
          delete copy._id;
          copy.system.installed=location;
          foundry.utils.setProperty(copy,`flags.${NS}.installed`,true);
          add.push(copy);
        }
      }
    }
    const undo = updateItems.map(row=>patient.items.get(row._id).toObject());
    const created = await patient.createEmbeddedDocuments("Item",add);
    try {
      if (updateItems.length) await patient.updateEmbeddedDocuments("Item",updateItems);
      if (transfer.length) await operator.deleteEmbeddedDocuments("Item",transfer.map(i=>i._id));
      await patient.update({...primitiveUpdate(patient),[`flags.${NS}.servitorSurgery`]:surgery,
        [`flags.${NS}.servitor`]:{base:"primitive",ids:[],choices:{},history:[{...surgery,label:"Сервиторизация · 8 часов"}]}});
    } catch (error) {
      const lost = transfer.filter(i=>!operator.items.has(i._id));
      if (lost.length) await operator.createEmbeddedDocuments("Item",lost,{keepId:true});
      if (undo.length) {
        for (const obj of undo) if (obj.flags?.[NS]?.installed == null) foundry.utils.setProperty(obj,`flags.${NS}.installed`,false);
        await patient.updateEmbeddedDocuments("Item",undo);
      }
      await patient.deleteEmbeddedDocuments("Item",created.map(i=>i.id));
      throw error;
    }
  } else {
    const {markDead} = await import("../combat/crit-fx.mjs");
    await markDead(patient);
    await patient.setFlag(NS,"servitorSurgery",surgery);
  }
  const outcome = result.success ? "Базовый сервитор готов" : "Пациент погиб";
  await roll.toMessage({speaker:ChatMessage.getSpeaker({actor:operator}),
    flavor:`Сервиторизация · ${esc(patient.name)} · 8 часов · Medicae −30 · предел ${plan.threshold} · ${outcome}`})
    .catch(()=>ui.notifications.warn("Операция завершена. Отправить результат в чат не удалось."));
  return surgery;
}
