import { DRUKHARI_BESTIARY } from "../constants/drukhari-bestiary.mjs";
import { TALENT_LIBRARY } from "../constants/talents-library.mjs";

// Точечное обновление поставленных системой карточек внутри компендиума.
// Читаем _source: подготовленные навыки, Размер и экипировка не являются
// данными пользователя, сохранять их при миграции нельзя.
const folderName = "Звери Укротителя";
const current = new Map(DRUKHARI_BESTIARY.filter(p => p.folder === folderName).map(p => [p.name,p]));
// Выпуски до setupDone уже содержали именные орудия и видовые черты.
const legacyNames = {
  "Бритвокрыл":["Клюв и Когти Бритвокрыла","Pack Hunters / Стайные Охотники"],
  "Адский Паук":["Укус Адского Паука","Cruel Predators / Жестокие Хищники"],
  "Когтистый Дьявол":["Когти Когтистого Дьявола","Кулак Когтистого Дьявола"],
  "Кхимера":["Косы Кхимеры","Warp Predator / Варп-Хищник"],
  "Бхаргези":["Укус Бхаргези","Когти Бхаргези"]
};
const ranks = {
  "Бритвокрыл": { acrobatics:"trained",dodge:"trained" },
  "Когтистый Дьявол": { athletics:"expert" },
  "Кхимера": { acrobatics:"expert",athletics:"expert",awareness:"expert",survival:"master",psyniscience:"master" },
  "Бхаргези": { parry:"expert" }
};

function oldNotes(name, notes) {
  switch (name) {
    case "Когтистый Дьявол": return notes.replace("1d10+15 I(Cr), Pen 4","1d10+11 I(Cr), Pen 0").replace("1d10+15 R","1d10+11 R");
    case "Кхимера": return notes.replace("Высший миньон Укротителя","Средний миньон Укротителя");
    case "Бхаргези": return notes.replace("Init: 9.","Init: 8.");
    default: return notes;
  }
}

const changes = {
  "Бритвокрыл": [
    ["Size (-1) / Размер (-1)", "Size (0) / Размер (0)", {
      "system.rating":-1, "system.effects.sizeMod":-1, "system.benefit":"Размер −1."
    }],
    ["Pack Hunters / Стайные Охотники",null,{
      "system.benefit":"Общаются между собой на расстоянии до 400 метров на непереводимом животном языке, "
        + "координируя атаки по воле Укротителя, который понимает их автоматически. Когда один "
        + "Бритвокрыл атакует цель, все остальные получают +5 на атаки против неё; бонус "
        + "складывается до +20 и сбрасывается, если цель покидает обзор того бритвокрыла, что "
        + "атаковал первым. Старые бритвокрылы и вожаки могут иметь Common Lore (War)+10."
    }]
  ],
  "Адский Паук":[["Multiple Arms (8) / Множество Рук (8)", null, {
    "system.benefit":"Восемь лап-когтей. В расчёте своих «ног» паук считается имеющим P.b 8."
  }]],
  "Когтистый Дьявол":[
    ["Когти Когтистого Дьявола", null, {"system.damage":"1d10","system.special":"С S.b 11 (5+6) наносит 1d10+11 R."}],
    ["Кулак Когтистого Дьявола", null, {"system.damage":"1d10","system.penetration":0,"system.special":"Для взятия живьём (нокаут)."}],
    ["Deadly Natural Weapons (Кулак.Б, Когти)", "Deadly Natural Weapons (4, Кулак.Б, Когти)", {"system.rating":0,"system.hasRating":false}]
  ],
  "Кхимера":[["Phase / Фаза", null, {"system.benefit":"Может уходить в фазовое состояние."}]]
};

const value = (obj,key) => key.split(".").reduce((o,k) => o?.[k], obj);
const source = doc => doc?._source ?? doc;
function match(old, fresh, patch, key, expected) {
  const next = value(fresh,key);
  if (next !== undefined && next !== expected && value(old,key) === expected) patch[key] = next;
}

export function drukhariBeastPlan(actor) {
  const profile = current.get(actor?.name);
  if (!profile || actor.type !== "character") return null;
  const old = source(actor);
  const items = Array.from(actor.items || []);
  const patch = {}, update = [], add = [];
  if (actor.name === "Бритвокрыл") match(old,profile,patch,"system.size",-1);
  const priorNotes = oldNotes(actor.name,profile.system.notes);
  const earlyNotes = priorNotes.replace(/<p><b>Защита и скорость.*?<\/p>/,actor.name === "Кхимера"
    ? "<p><b>Защита.</b> Брони нет; колдовской щит 1–35/5 (Чарод/Сквоз), перегруженный щит восстанавливается через раунд.</p>" : "");
  match(old,profile,patch,"system.notes",priorNotes);
  match(old,profile,patch,"system.notes",earlyNotes);
  for (const [skill,prior] of Object.entries(ranks[actor.name] || {})) {
    match(old,profile,patch,"system.skills."+skill+".rank",prior);
  }
  const freshItems = profile.kit.map(i => i.inline).filter(Boolean);
  if (old.system?.notes === earlyNotes) {
    // У самых ранних профилей бонус Силы был записан в формуле дважды.
    const early = {
      "Клюв и Когти Бритвокрыла": ["1d10+3","При попадании может захватить конечность клювом (Athletics+20, S 45)."],
      "Ножевидные Перья": ["1d10+2","Атака перьями совершается через A вместо WS."],
      "Когти-Клинки Паука": ["1d10+3","С учётом S.b 6 даёт 1d10+9 R."]
    };
    for (const w of items) {
      const prev = early[w.name];
      const fresh = freshItems.find(i => i.name === w.name);
      if (!prev || !fresh || source(w).system.damage !== prev[0] || source(w).system.special !== prev[1]) continue;
      update.push({_id:w.id || w._id,"system.damage":fresh.system.damage,"system.special":fresh.system.special});
    }
    for (const [prefix,re] of [
      ["Size (0)",/^(?:Размер|Size)/i],
      ["Металлическая Броня Адского Паука",/броня|armou?r/i],
      ["Чародейский Щит Кхимеры",/щит|shield/i]
    ]) {
      const next = freshItems.find(i => i.name.startsWith(prefix));
      if (next && !items.some(i => i.type === next.type && (next.type !== "trait" || re.test(i.name)))) add.push(structuredClone(next));
    }
  }
  for (const [name,rename,prior] of changes[actor.name] || []) {
    const fresh = freshItems.find(i => i.name === (rename || name));
    if (!fresh) continue;
    const matches = items.filter(i => i.name === name && i.type === fresh.type);
    if (matches.length !== 1) continue;
    const item = matches[0];
    const fields = {};
    for (const [key,expected] of Object.entries(prior)) match(source(item),fresh,fields,key,expected);
    // Не переименовываем черту с вручную изменённым рейтингом.
    if (rename && !items.some(i => i.name === rename)
      && ["system.rating","system.effects.sizeMod"].every(k => !(k in prior) || value(source(item),k) === prior[k] || value(source(item),k) === value(fresh,k))) {
      fields.name = rename;
    }
    if (Object.keys(fields).length) update.push({_id:item.id || item._id,...fields});
  }
  if (actor.name === "Бритвокрыл" && !items.some(i => i.type === "talent" && /^(?:Swift Attack|Быстрая Атака)(?:\s*\/|$)/i.test(i.name))) {
    const swift = TALENT_LIBRARY.find(t => t.name.startsWith("Swift Attack /"));
    if (!swift) throw new Error("Не найден талант Swift Attack для Бритвокрыла.");
    const {name,type,img,system} = swift;
    add.push(structuredClone({name,type,img,system}));
  }
  if (actor.name === "Бхаргези") {
    for (const [prefix,re] of [
      ["Bestial",/^(?:Bestial\b|Звериный(?:\s|$))/i],
      ["Fear (2)",/^(?:Fear\b|Страх(?:\s|$))/i],
      ["Quadruped (1)",/^(?:Quadruped\b|Четвероногий(?:\s|$))/i]
    ]) {
      if (items.some(i => i.type === "trait" && re.test(i.name))) continue;
      const t = freshItems.find(i => i.type === "trait" && i.name.startsWith(prefix));
      if (t) add.push(structuredClone(t));
    }
  }
  return Object.keys(patch).length || update.length || add.length ? {patch,update,add} : null;
}

// Вызывается из withUnlockedPack. Никаких обновлений акторов мира или токенов.
export async function refreshDrukhariBeasts(pack) {
  if (pack?.collection !== "warhammer-dbc.bestiary") return 0;
  let changed = 0;
  const index = await pack.getIndex();
  for (const entry of index.contents || index) {
    if (!current.has(entry.name)) continue;
    const actor = await pack.getDocument(entry._id);
    if (!actor || actor.folder?.name !== folderName || actor.type !== "character") continue;
    if (!actor.flags?.["warhammer-dbc"]?.setupDone
      && !legacyNames[actor.name]?.every(name => Array.from(actor.items).some(i => i.name === name))) continue;
    const plan = drukhariBeastPlan(actor);
    if (!plan) continue;
    if (Object.keys(plan.patch).length) await actor.update(plan.patch);
    if (plan.update.length) await actor.updateEmbeddedDocuments("Item",plan.update);
    if (plan.add.length) await actor.createEmbeddedDocuments("Item",plan.add);
    ++changed;
  }
  return changed;
}
