// Независимый от интерфейса журнал изменений. Работаем с _source, чтобы
// производные характеристики и броня не превращались в постоянные прибавки.
import { SV_BASES } from "./servitor-bases.mjs";
import { MECHANICUM_BESTIARY } from "../constants/mechanicum-bestiary.mjs";
import { listServitorVariants } from "../constants/mechanicum-servitors.mjs";
import { GROUP_SKILLS_DEF, SKILLS_DEF, specialtySame } from "../constants/skills.mjs";
import { copy, planItems, sameItem, setTraitRating } from "./servitor-engine-items.mjs";

const NS = "warhammer-dbc";
const FLAG = "flags." + NS + ".servitor";
const pending = new WeakSet();
const ranks = ["untrained", "knows", "trained", "veteran", "expert", "master"];
const esc = s => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const object = value => value && typeof value === "object" && !Array.isArray(value);
// Foundry заполняет вложенные поля system.effects и system.cyber значениями
// схемы. Каталог перечисляет только отличия, пропуски не означают удаление.
function overlay(existing, data) {
  const result = { ...existing };
  for (const [k,v] of Object.entries(data)) {
    result[k] = object(v) && object(existing[k]) ? overlay(existing[k],v) : v;
  }
  return result;
}
const rowsOf = actor => Array.from(actor.items, i => copy(i.toObject?.() ?? i._source ?? i));
const current = actor => actor.flags?.[NS]?.servitor;
const sourceOf = actor => actor._source?.system ?? actor.system;

function diff(a, b, path = "", result = []) {
  if (equal(a,b)) return result;
  if (object(a) && object(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (k === "_stats" || k === "__proto__" || k === "constructor" || k === "prototype") continue;
      diff(a[k], b[k], path ? path + "." + k : k, result);
    }
  } else result.push({ path, before:a, after:b });
  return result;
}

function patch(edits) {
  const update = {};
  for (const {path,after} of edits) {
    if (after !== undefined) update[path] = after;
    else {
      const deletion = globalThis.foundry?.data?.operators?.ForcedDeletion;
      if (deletion) update[path] = deletion.create();
      else update[path.replace(/([^.]+)$/, "-=$1")] = null;
    }
  }
  return update;
}

function restore(target, edits) {
  for (const {path,before,after} of edits) {
    const keys = path.split(".");
    const last = keys.pop();
    const parent = keys.reduce((p,k) => Object.hasOwn(p || {},k) ? p[k] : undefined, target);
    if (!parent || !Object.hasOwn(parent,last) || !equal(parent[last],after)) continue;
    if (before === undefined) delete parent[last];
    else parent[last] = copy(before);
  }
}

function grant(row, rank) {
  if (ranks.indexOf(rank) <= 0) throw new Error("Неизвестный ранг навыка «" + rank + "».");
  if (ranks.indexOf(rank) >= ranks.indexOf(row.rank)) {
    row.rank = rank;
    row.cost = 0;
  }
  if (ranks.indexOf(rank) > ranks.indexOf(row.grantedRank)) row.grantedRank = rank;
}
function grantGroup(sys, {group,specialty,rank,char}) {
  if (!Object.hasOwn(GROUP_SKILLS_DEF, group) || !specialty?.trim()) {
    throw new Error("Не задана специализация группового навыка.");
  }
  const list = (sys.groupSkills ??= {})[group] ??= [];
  let row = list.find(x => specialtySame(x.specialty, specialty));
  if (!row) {
    row = { specialty, char:char || GROUP_SKILLS_DEF[group].char, cost:0 };
    list.push(row);
  }
  grant(row,rank);
}
function profileFields(sys, sources) {
  const additions = {};
  let wounds;
  for (const src of sources) {
    for (const [k,v] of Object.entries(src.setChars || {})) {
      if (Object.hasOwn(sys.characteristics,k)) sys.characteristics[k].base = Number(v);
    }
    for (const [k,v] of Object.entries(src.addChars || {})) {
      if (Object.hasOwn(sys.characteristics,k)) additions[k] = (additions[k] || 0) + Number(v);
    }
    if (src.setSize != null) sys.size = Number(src.setSize);
    if (src.setWounds != null) wounds = Number(src.setWounds);
    for (const name of src.addTraits || []) {
      const psyker = name.match(/^Psyker\s*\((\d+),\s*(Несвязанный|Связанный)\)/i);
      if (!psyker) continue;
      sys.isPsyker = true;
      sys.psyker ??= {};
      sys.psyker.rating = Number(psyker[1]);
      sys.psyker.class = /^не/i.test(psyker[2]) ? "unbound" : "bound";
    }
    for (const [key,rank] of Object.entries(src.addSkills || {})) {
      if (!Object.hasOwn(SKILLS_DEF,key)) throw new Error("Неизвестный навык «" + key + "».");
      grant((sys.skills ??= {})[key] ??= {},rank);
    }
    for (const g of src.addGroupSkills || []) grantGroup(sys,g);
  }
  for (const [k,v] of Object.entries(additions)) sys.characteristics[k].base += v;
  if (wounds != null) sys.wounds.max = wounds;
}

const legacyRows = notes => listServitorVariants().filter(v =>
  String(notes || "").includes("Шаблон / Перепрошивка (" + esc(v.name) + ")"));
export function legacyServitorIds(actor) {
  return current(actor) ? [] : legacyRows(sourceOf(actor)?.notes).map(v => v.id);
}
// Старый макрос помечал оружие всей строкой класса в «Особом». Одного
// совпадения имени недостаточно — в арсенале игрока могут быть такие же руки.
function oldWeapon(row, variant) {
  const {system:s} = row;
  if (row.type !== "weapon" || !s.special || !variant.addWeapons?.includes(s.special)) return false;
  if (s.weaponProps?.length || s.source || s.range || s.magazineMax || s.quality !== "common") return false;
  const damage = s.special.match(/(\d+d10(?:\s*[+-]\s*\d+)?)/i)?.[1].replace(/\s+/g,"") || "1d10";
  const pen = Number(s.special.match(/Pen\s*(\d+)/i)?.[1] || 0);
  return row.name === s.special.replace(/\s*\(.*\)\s*$/, "").trim() && s.damage === damage && s.penetration === pen;
}
function recoverLegacy(sys, rows, base, warnings) {
  const old = legacyRows(sys.notes);
  if (!old.length) return;
  const original = MECHANICUM_BESTIARY.find(b => b.name.split(" / ")[0] === SV_BASES[base]?.[1]);
  if (!original) return;
  const initial = original.system;
  warnings.push("Старая прошивка перенесена. Значения без подтверждённого источника оставлены без изменений. Проверьте снаряжение и характеристики.");
  for (const v of old) {
    if (v.base !== base) continue;
    for (const [k,stat] of Object.entries(initial.characteristics)) {
      if (!Object.hasOwn(v.setChars || {}, k) && !Object.hasOwn(v.addChars || {}, k)) continue;
      const expected = (v.setChars?.[k] ?? stat.base) + (v.addChars?.[k] || 0);
      if (sys.characteristics[k]?.base === expected) sys.characteristics[k].base = stat.base;
    }
    for (const [k,r] of Object.entries(v.addSkills || {})) {
      const sk = sys.skills?.[k];
      if (sk?.rank === r && !sk.cost && (!sk.grantedRank || sk.grantedRank === "untrained")) {
        sk.rank = initial.skills?.[k]?.rank ?? "untrained";
      }
    }
    if (v.setSize != null && sys.size === v.setSize) sys.size = initial.size;
    if (v.setWounds != null && sys.wounds.max === v.setWounds) sys.wounds.max = initial.wounds.max;
    // В 0.9.9 «Жёсткий» и «Экзоватор» увеличивали все шесть ручных
    // значений. Трогаем только целиком совпавший отпечаток старого макроса.
    const zones = ["head","body","leftArm","rightArm","leftLeg","rightLeg"];
    if (v.addAp > 0 && zones.every(k => sys.armor?.[k] === (initial.armor?.[k] || 0) + v.addAp)) {
      for (const k of zones) sys.armor[k] = initial.armor?.[k] || 0;
    }
    if (v.setMachine != null) {
      const machine = rows.find(row => sameItem(row,"trait","Machine") && row.system.rating === v.setMachine &&
        row.system.effects?.machine === v.setMachine);
      const oldMachine = original.kit.find(x => x.inline && sameItem(x.inline,"trait","Machine"))?.inline;
      if (machine && oldMachine) setTraitRating(machine,oldMachine.system.rating,oldMachine.name);
    }
    for (const row of [...rows]) {
      const oldTrait = row.type === "trait" && row.system.source === v.name &&
        (v.addTraits || []).some(name => sameItem(row,"trait",name));
      const oldTalent = row.type === "talent" && row.system.benefit === "Получено по шаблону «" + v.name + "».";
      if ((oldTrait || oldTalent || oldWeapon(row,v)) && !row.system.notes && !row.system.description) rows.splice(rows.indexOf(row),1);
    }
    const start = "<p><b>Шаблон / Перепрошивка (" + esc(v.name) + "):</b> ";
    const i = sys.notes.indexOf(start);
    if (i >= 0) {
      const end = sys.notes.indexOf("</p>",i);
      if (end > i && !sys.notes.slice(i + start.length,end).includes("<")) {
        sys.notes = sys.notes.slice(0,i) + sys.notes.slice(end + 4);
      }
    }
  }
}

// Отдельные записи групп, чтобы сохранить новые специализации игрока при откате.
function groupChanges(before, after) {
  const groups = [];
  for (const [group, rows] of Object.entries(after.groupSkills || {})) {
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      const earlier = before.groupSkills?.[group]?.find(v => specialtySame(v.specialty,row.specialty));
      if (!equal(earlier,row)) groups.push({ group, before:earlier, after:row });
    }
  }
  return groups;
}
const itemFields = row => {
  const {name,type,system} = row;
  const {benefit,description,notes,specialization,damage,penetration,rating,quality,special,weaponProps,cost} = system;
  return {name,type,benefit,description,notes,specialization,damage,penetration,rating,quality,special,weaponProps,cost};
};

function undoProfile(sys, rows, ledger, warnings, retained) {
  if (!ledger) return [];
  restore(sys, ledger.fields);
  if (ledger.note && sys.notes?.includes(ledger.note)) sys.notes = sys.notes.replace(ledger.note,"");
  for (const {group,before,after} of ledger.groups) {
    const list = sys.groupSkills?.[group];
    const i = list?.findIndex(x => specialtySame(x.specialty,after.specialty)) ?? -1;
    if (i < 0) continue;
    const row = list[i];
    if (before) restore(row,diff(before,after));
    else if (row.rank === after.rank && row.grantedRank === after.grantedRank && !row.cost) list.splice(i,1);
    else if (row.grantedRank === after.grantedRank) row.grantedRank = "untrained";
  }
  const reuse = [];
  for (const {id,created} of ledger.added) {
    const row = rows.find(r => r._id === id);
    if (!row) continue;
    if (!equal(itemFields(row),created)) {
      warnings.push("Сохранён отредактированный вручную предмет «" + row.name + "».");
      retained.push(id);
      continue;
    }
    rows.splice(rows.indexOf(row),1);
    reuse.push(row);
  }
  for (const {id,edits} of ledger.edited) {
    const row = rows.find(r => r._id === id);
    if (row) restore(row,edits);
  }
  for (const row of ledger.removed) {
    if (!rows.some(r => r._id === row._id || (r.name === row.name && r.type === row.type))) rows.push(copy(row));
  }
  return reuse;
}

function buildLedger(sys, desired, rows, target, reuse, note) {
  const added = [], edited = [];
  for (const row of target) {
    const original = rows.find(r => r._id === row._id);
    if (original) {
      const edits = diff(original,row);
      if (edits.length) edited.push({id:row._id,edits});
    } else {
      const old = reuse.find(r => r.name === row.name && r.type === row.type &&
        r.system.specialization === row.system.specialization);
      // Смена соседней программы не перезаряжает встроенное оружие.
      if (old) {
        reuse.splice(reuse.indexOf(old),1);
        row._id = old._id;
        for (const k of ["magazineCur","equipped","currentRating","quantity"]) {
          if (old.system[k] != null && row.system[k] != null) row.system[k] = old.system[k];
        }
        // Сохраняем системные поля, добавленные при создании документа.
        Object.assign(row,overlay(old,row));
      }
      added.push({id:row._id,created:itemFields(row)});
    }
  }
  const removed = rows.filter(r => !target.some(t => t._id === r._id));
  const fields = diff(sys,desired).filter(e => !["notes","wounds.value","groupSkills"].includes(e.path) &&
    !e.path.startsWith("groupSkills."));
  return {fields,groups:groupChanges(sys,desired),added,removed,edited,note};
}

function itemWrites(before, after) {
  const create = [], update = [];
  for (const row of after) {
    const old = before.find(r => r._id === row._id);
    if (!old) create.push(row);
    else {
      const edits = diff(old,row);
      if (edits.length) update.push({_id:row._id,...patch(edits)});
    }
  }
  const remove = before.filter(r => !after.some(t => t._id === r._id)).map(r => r._id);
  return {create,update,remove};
}

async function commit(actor, before, items, source, desired, previous, state) {
  const {create,update,remove} = itemWrites(before,items);
  // Изменения прошивки не являются пользовательской правкой предмета.
  // Иначе _preUpdate навсегда исключит их из синхронизации библиотеки.
  const settings = {render:false,keepId:true,whSkipManualTrack:true};
  const touched = new Set([...update,...create].map(r => r._id).concat(remove));
  const edits = diff(source,desired,"system");
  try {
    if (create.length) {
      const docs = await actor.createEmbeddedDocuments("Item",create,settings);
      if (docs.length !== create.length) throw new Error("Не удалось выдать комплект.");
    }
    if (update.length) {
      const docs = await actor.updateEmbeddedDocuments("Item",update,settings);
      if (docs.length !== update.length) throw new Error("Не удалось обновить комплект.");
    }
    if (remove.length) {
      const docs = await actor.deleteEmbeddedDocuments("Item",remove,settings);
      if (docs.length !== remove.length) throw new Error("Не удалось снять прежний комплект.");
    }
    const saved = rowsOf(actor);
    for (const grant of state.ledger.added) {
      const row = saved.find(r => r._id === grant.id);
      if (!row) throw new Error("Предмет программы не найден после записи.");
      grant.created = itemFields(row);
    }
    const updated = await actor.update(patch([...edits,...diff(previous,copy(state),FLAG)]));
    if (updated === null || updated === false) throw new Error("Запись прошивки отменена.");
  } catch (error) {
    // Foundry применяет команды раздельно. Компенсируем и неполное создание,
    // но никогда не заменяем и не удаляем посторонние документы.
    const writes = itemWrites(rowsOf(actor).filter(r => touched.has(r._id)),before.filter(r => touched.has(r._id)));
    const failures = [];
    const attempt = async fn => { try { await fn(); } catch (e) { failures.push(e); } };
    if (writes.remove.length) await attempt(() => actor.deleteEmbeddedDocuments("Item",writes.remove));
    if (writes.create.length) await attempt(() => actor.createEmbeddedDocuments("Item",writes.create,{keepId:true}));
    if (writes.update.length) await attempt(() => actor.updateEmbeddedDocuments("Item",writes.update,{whSkipManualTrack:true}));
    const rollback = [...edits.filter(e => equal(e.after,e.path.split(".").slice(1).reduce((p,k)=>p?.[k],sourceOf(actor))))
      .map(e=>({...e,after:e.before})), ...diff(current(actor),previous,FLAG)];
    if (rollback.length) await attempt(() => actor.update(patch(rollback)));
    if (failures.length) throw new AggregateError([error,...failures],"Прошивка прервана. Не удалось полностью восстановить лист.", { cause: error });
    throw error;
  }
}

export async function applyServitorLoadout(actor, payload) {
  if (!actor || actor.pack || actor.isOwner === false) throw new Error("Нужны права владельца на персонажа мира.");
  if (pending.has(actor)) throw new Error("Запись прошивки уже выполняется.");
  pending.add(actor);
  try {
    const {base, ids = [], variants = [], mode = "create", extras = {}, choices = {},
      rarityDelta = 0, raritySet = null, operatorName = "", plateName = ""} = payload;
    const previous = copy(current(actor));
    const source = copy(sourceOf(actor));
    const before = rowsOf(actor);
    let rows = copy(before);
    const sys = copy(source), warnings = [];
    if (!previous) recoverLegacy(sys,rows,base,warnings);
    const retained = (previous?.ledger?.retained || []).filter(id => rows.some(r => r._id === id));
    const reuse = undoProfile(sys,rows,previous?.ledger,warnings,retained);
    // Профессии базового рабочего постоянны. Выбранная позднее специализация
    // повышает ранг поверх этих записей, не удаляя их при следующей прошивке.
    const options = copy(choices);
    if (mode === "create") {
      if (extras.minionBase) {
        profileFields(sys,[extras.minionBase]);
        rows = await planItems(rows,[extras.minionBase],warnings);
      }
      for (const g of extras.baseGroupSkills || []) grantGroup(sys,g);
      if (extras.baseTalents?.length) rows = await planItems(rows,[{addTalents:extras.baseTalents}],warnings);
    } else {
      for (const [k,v] of Object.entries(previous?.choices || {})) {
        if (/^base[A-Z]/.test(k)) options[k] = v;
      }
    }
    const sources = [...variants,extras];
    const desired = copy(sys);
    profileFields(desired,sources);
    // Сохраняем число уже полученных ран даже при смене максимума.
    if (desired.wounds && desired.wounds.max !== source.wounds.max) {
      const damage = Math.max(0,source.wounds.max - source.wounds.value);
      desired.wounds.value = Math.max(0,desired.wounds.max - damage);
    }
    const details = sources.filter(v => v.notes).map(v =>
      "<p><b>" + esc(v.name || "Параметры программы") + "</b> · " + esc(v.notes) + "</p>").join("");
    const note = details ? "\n" + details : "";
    if (note) desired.notes = (sys.notes || "") + note;
    const target = await planItems(copy(rows),sources,warnings,new Set(retained));
    const ledger = buildLedger(sys,desired,rows,target,reuse,note);
    ledger.retained = retained;
    const op = mode === "create" ? "Создание" : mode === "runtime" ? "Смена режима" : ids.length ? "Перепрошивка" : "Сброс";
    const label = [op,...variants.map(v => v.name),mode==="create" && options.cherubRoll ? "1d20 → "+options.cherubRoll : ""].filter(Boolean).join(" · ");
    const date = new Date().toLocaleString("ru-RU",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"});
    const history = [{date,label,operatorName,plateName,mode,ids},...(previous?.history || [])].slice(0,40);
    const total = field => sources.reduce((sum,v)=>sum+(Number(v[field]) || 0),0);
    const state = {base,ids,choices:options,rarityDelta,raritySet,history,ledger,warnings,
      setSpeed:sources.find(v=>v.setSpeed != null)?.setSpeed ?? null,
      noRun:ids.includes("mastiff-hardcase") || sources.some(v=>v.noRun),
      addLiftBonus:total("addLiftBonus"),addPushBonus:total("addPushBonus")};
    if (!equal(current(actor),previous) || !equal(rowsOf(actor),before) || !equal(sourceOf(actor),source)) {
      throw new Error("Лист изменился во время подготовки прошивки. Повторите запись.");
    }
    await commit(actor,before,target,source,desired,previous,state);
    return state;
  } finally { pending.delete(actor); }
}
