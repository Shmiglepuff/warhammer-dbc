import { NS } from "../helpers/html.mjs";
import { SV_BASES, servitorBase } from "./servitor-bases.mjs";
import { resolveServitorVariants, getServitorVariant } from "../constants/mechanicum-servitors.mjs";
import { MECHANICUM_BESTIARY } from "../constants/mechanicum-bestiary.mjs";
import { TALENT_LIBRARY } from "../constants/talents-library.mjs";
import { bestiaryTokenDim, resolveBestiaryArt } from "../constants/bestiary-portraits.mjs";
import { resolveServitorChoices, checkServitorOperator } from "./servitor-choices.mjs";
import { applyServitorLoadout, legacyServitorIds } from "./servitor-engine.mjs";
import { servoManipulator } from "./servitor-surgery.mjs";

export const chassis = key => MECHANICUM_BESTIARY.find(b=>b.name.split(" / ")[0]===SV_BASES[key]?.[1]);
export const writable = actor => !actor || !!(actor.isOwner && !actor.pack);
const failed = error => ({ok:false,error});
const creating = new Set();
export const runtimeSetting = key => ["tractorisMode","tractorisSafety","fullClade","bullpup"].includes(key);

// Book §721 and §1887 describe generic minion traits. Bestiary profiles already include
// their special characteristics, so their starting values must not be reduced again.
export function minionSetup(actor) {
  if (!actor || actor.flags?.[NS]?.servitor) return null;
  const base = servitorBase(actor);
  if (!["primitive","cherub"].includes(base)) return null;
  if (base==="cherub" && actor.items.some(i=>i.name==="Запрограммированные Инстинкты")) return null;
  const pattern=base==="cherub"?/^(?:Cherub|Херувим)/i:/^(?:Base of Servitor|База Сервитора)/i;
  const trait=actor.items.find(i=>i.type==="trait" && pattern.test(i.name));
  if (!trait) return null;
  const rating=Math.max(1,Number(trait.system?.rating) || 2);
  if (base==="primitive") {
    return {setChars:{ws:15,bs:15,int:10,per:10,wp:10,fel:10,ag:Math.max(0,Number(actor.system.characteristics.ag.base)-15)},
      setMachine:rating+1,addTraits:["Natural Weapons (1, Кулаки)"],
      notes:`База миньона · Машина (${rating+1}), кулаки, WS и BS 15, I, P, W и F 10, ловкость −15.`};
  }
  const max=Math.max(4,Number(actor._source?.system?.wounds?.max ?? actor.system.wounds.max)-8);
  return {setMachine:rating,setWounds:max,addSkills:{awareness:"veteran",stealth:"veteran"},
    addTraits:[`Flyer (${rating+3})`],notes:`Херувим · Машина (${rating}), полёт ${rating+3}, раны ${max}, Бдительность и Скрытность +20.`};
}

export function programOf(actor) {
  const saved = actor?.flags?.[NS]?.servitor;
  const legacy = actor && !saved ? legacyServitorIds(actor) : [];
  const base = servitorBase(actor);
  return {base, ids:saved?.ids || legacy, choices:saved?.choices || {}, history:saved?.history || [],
    mode:saved || legacy.length ? "reflash" : "create", legacy:legacy.length > 0,
    stamp:JSON.stringify(saved ?? legacy)};
}

// Compare both directions. An immutable chassis may carry other, replaceable programs.
export function checkSelection(current, base, ids, choices) {
  if (!Object.hasOwn(SV_BASES,base)) return failed("Неизвестный тип механизма.");
  if (current.base && base !== current.base && !(current.base==="primitive" && ["armed","labor"].includes(base))) {
    return failed("Программа предназначена для другой модели.");
  }
  if (!Array.isArray(ids) || ids.some(id=>getServitorVariant(id)?.base!==base)) return failed("Программа несовместима с этой базой.");
  if (current.mode === "reflash") {
    for (const id of new Set([...ids,...current.ids])) {
      const v = getServitorVariant(id);
      if (!v) return failed("Неизвестная программа в памяти сервитора.");
      if (v.reflashable) continue;
      if (ids.includes(id)!==current.ids.includes(id)) return failed(`«${v.name}» доступен только при создании.`);
      for (const option of v.options ?? []) {
        if (runtimeSetting(option.key)) continue;
        const d = option.values?.[0]?.value;
        if ((choices[option.key] ?? d)!==(current.choices[option.key] ?? d)) return failed(`«${v.name}» не поддерживает замену комплектации.`);
      }
    }
  }
  return resolveServitorVariants(ids, choices);
}

export function previewProgram({actor, base, ids, choices, operator, plate, override, stamp}) {
  const current = programOf(actor);
  if (stamp != null && stamp !== current.stamp) return failed("Данные изменились. Откройте когитатор заново.");
  if (actor && !current.base) return failed("У персонажа нет базы сервитора.");
  if (!writable(actor)) return failed("Для редактирования нужна собственная копия персонажа в мире.");
  const {mode} = current;
  choices = {...choices,base,mode};
  const match = checkSelection(current,base,ids,choices);
  if (!match.ok) return match;
  const extras = resolveServitorChoices(ids,choices,actor);
  if (mode==="create" && choices.applyBase !== false) extras.minionBase=minionSetup(actor);
  // Pre-cogitator compendiums described the fixed professions only in notes.
  // At first configuration restore missing entries without touching purchased ranks.
  if (actor && mode==="create") {
    for (const [group, skills] of Object.entries(chassis(base)?.system?.groupSkills || {})) {
      for (const skill of skills) {
        if (!actor.system?.groupSkills?.[group]?.some(s=>norm(s.specialty)===norm(skill.specialty))) {
          extras.baseGroupSkills.push({group, ...skill});
        }
      }
    }
  }
  let runtime = false;
  if (mode==="reflash" && !current.legacy && current.ids.length) {
    const old = resolveServitorChoices(current.ids,{...current.choices,mode},actor);
    const changed = [];
    for (const id of current.ids) {
      const before = old.selectedById?.[id] || {};
      const after = extras.selectedById?.[id] || {};
      const diff = [...new Set([...Object.keys(before),...Object.keys(after)])].filter(k=>before[k]!==after[k]);
      changed.push(...diff);
      if (!getServitorVariant(id)?.reflashable && diff.some(k=>!runtimeSetting(k))) {
        return failed("Нельзя менять параметры несменяемого класса.");
      }
    }
    runtime = ids.length===current.ids.length && ids.every(id=>current.ids.includes(id))
      && changed.length>0 && changed.every(runtimeSetting)
      && !(changed.includes("tractorisSafety") && choices.tractorisSafety==="lethal");
  }
  const variants = match.variants;
  const rarityDelta = (match.rarityDelta ?? 0) + (extras.rarityDelta ?? 0);
  const ctx = {ids, base, choices, mode, variants, extras, plate, rarityDelta, raritySet:match.raritySet ?? null,
    operatorName: operator?.name || "", plateName:plate?.name || ""};
  if (!extras.ok) return {...ctx, ...failed(extras.error)};
  if (operator && (!operator.isOwner || operator === actor || operator.pack || operator.statuses?.has("dead"))) {
    return {...ctx,...failed("Выберите живого оператора, которым вы управляете.")};
  }
  if (plate && !operator?.items?.has(plate.id)) return {...ctx,...failed("Пластина больше не у оператора.")};
  if (runtime) return {...ctx,ok:true,mode:"runtime",operatorName:"",plateName:""};
  const check = checkServitorOperator(operator,ctx);
  if (!check.ok && !(override && globalThis.game?.user?.isGM)) return {...ctx,...failed(check.error)};
  if (!check.ok) ctx.operatorName = "Разрешение ГМ · " + (ctx.operatorName || game.user.name);
  return {...ctx,ok:true};
}

const norm = s => String(s ?? "").toLowerCase().trim().replaceAll("ё","е");
async function makeItems(record) {
  const items = [];
  for (const entry of record.kit) {
    let source = entry.inline;
    if (!source) {
      const pack = game.packs.get(NS+"."+entry.pack);
      const docs = entry.pack==="talents" ? TALENT_LIBRARY : [...(await pack?.getIndex() ?? [])];
      const keys = entry.q.map(norm).filter(Boolean);
      const ref = docs.find(i=>norm(i.name).split(" / ").some(n=>keys.includes(n))) ||
        docs.find(i=>keys.some(k=>norm(i.name).includes(k)));
      source = entry.pack==="talents" ? ref : ref && (await pack.getDocument(ref._id)).toObject();
      if (!source) {
        const donor = game.packs.get(NS+".bestiary");
        const hit = (await donor?.getIndex())?.find(e=>e.name===record.name);
        source = hit && (await donor.getDocument(hit._id)).items.find(i=>keys.some(k=>norm(i.name).includes(k)))?.toObject();
      }
      if (!source) throw new Error("Не найдено снаряжение базы — " + entry.q.join(" / "));
    }
    const data = foundry.utils.deepClone(source);
    delete data.folder; delete data.ownership; delete data._id;
    if (entry.equipped !== undefined) data.system.equipped=entry.equipped;
    if (data.type==="talent") data.system.cost=0;
    if (["implant","cybernetic"].includes(data.type)) foundry.utils.setProperty(data,`flags.${NS}.installed`,true);
    items.push(data);
  }
  return items;
}

async function newServitor({base, name, manipulator}) {
  if (!game.user.can("ACTOR_CREATE")) throw new Error("Нет права создания персонажей.");
  const source = chassis(base);
  if (!source) throw new Error("Нет подходящей базовой модели в Бестиарии.");
  const items = await makeItems(source);
  if (manipulator && !items.some(i=>/servo.manipulator|серво.манипулятор/i.test(i.name))) items.push(await servoManipulator());
  const art = resolveBestiaryArt(source);
  const size = bestiaryTokenDim(source);
  if (!name?.trim()) {
    let n=1;
    while (game.actors.getName(SV_BASES[base][0]+" №"+n)) n++;
    name = SV_BASES[base][0]+" №"+n;
  }
  const created = await Actor.create({
    type:"character",name:name.trim(),system:foundry.utils.deepClone(source.system),img:art.img,items,
    prototypeToken:{name:name.trim(),displayName:30,width:size,height:size,texture:{src:art.token}},
    flags:{[NS]:{setupDone:true,servitor:{base,ids:[],choices:{},history:[]}}}
  },{renderSheet:false});
  if (!created) throw new Error("Не удалось создать сервитора.");
  return created;
}

export async function registerRetinue(owner,actor,base) {
  if (!owner || owner===actor) return;
  const {linkMinion} = await import("../automation/apps/minions/links.mjs");
  const isMastiff = base==="mastiff";
  const result = await linkMinion(owner,{uuid:actor.uuid,alias:actor.name,role:isMastiff?"mastiff":"minion",isMastiff,doc:actor});
  if (!result.ok && result.reason!=="duplicate") throw new Error("Не удалось добавить в свиту.");
}

export async function writeProgram(draft) {
  const key=draft.actor?.uuid ?? draft;
  if (creating.has(key)) throw new Error("Уже идёт запись.");
  creating.add(key);
  try {
    const plan = previewProgram(draft);
    if (!plan.ok) throw new Error(plan.error);
    if (plan.base==="cherub" && plan.mode==="create" && plan.choices.origin==="grown") {
      const rolled=plan.choices.cherubRoll;
      if (!Number.isInteger(rolled) || rolled<1 || rolled>20 || (rolled===20)!==plan.ids.includes("cherub-nephilim")) {
        throw new Error("Для выращенного херувима нужен бросок 1d20. Только 20 даёт Нефилима.");
      }
    }
    const actor = draft.actor || await newServitor(draft);
    let state;
    try {
      const {plate, ...payload} = plan;
      state = await applyServitorLoadout(actor,payload);
    } catch (error) {
      if (!draft.actor) await actor.delete();
      throw error;
    }
    if (!draft.actor) await registerRetinue(draft.owner,actor,draft.base).catch(e=>ui.notifications.warn(e.message));
    return {ok:true,actor,state,variant:plan.variants[0],...plan};
  } finally { creating.delete(key); }
}
