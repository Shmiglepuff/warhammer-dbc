import { NS } from "../helpers/html.mjs";
import { rollTest, testOpts } from "../helpers/test.mjs";
import { xenoFlag, xenoBonus, xenoOwned, xenosBattle, xenosTarget, xenosItems, arenaPenalty } from "./xenos-passives.mjs";
import { arenaDamage, arenaDrugs, arenaChoices, queueArena, arenaWeapon, externalArena } from "./wych-arena.mjs";
export { arenaDamage };
import { choose, check, valid, select, option, number, whole, post, warn } from "./xenos-dialog.mjs";
import { round, setBattle, reset, targets } from "./xenos-field.mjs";

const un = (a, k) => Math.max(0, xenoBonus(a, k) - Math.floor(a.system.characteristics[k].total / 10));
const stat = (a,k) => Number(a?.system?.characteristics?.[k]?.total) || 0;
const skill = (a,k) => Number(a?.system?.skills?.[k]?.total) || 0;
const now = () => game.time.worldTime;
const list = (a, key, match) => (a.system.groupSkills?.[key] || []).find(s => match.test(s.name));
const pickValues = async (ctx, fields) => {
  const data = await choose(ctx.item.name, "Применить", fields.map(([k,label,value,min,max]) => number(k,label,value,min,max)).join(""));
  if (!data || !valid(ctx) || fields.some(([k,,,min,max]) => !whole(data[k],min,max))) return null;
  return Object.fromEntries(fields.map(([k]) => [k, Number(data[k])]));
};
const single = async (ctx,label,value,min,max) => (await pickValues(ctx,[["amount",label,value,min,max]]))?.amount;
async function spend(ctx, cost) {
  const pool = ctx.actor.system.fate;
  if (!valid(ctx) || !pool || pool.value < cost) { warn("Недостаточно очков."); return false; }
  await ctx.actor.update({ "system.fate.value": pool.value - cost });
  return true;
}
async function arena(ctx, manual = false) {
  const { actor, item } = ctx;
  const max = actor.system.wounds.value - 1;
  if (max < 1) return warn("Недостаточно Ран для усиления.");
  const picks = manual ? xenosItems(actor).filter(i => arenaWeapon(i) && i.system.equipped) : arenaChoices(actor);
  if (!picks.length) return warn(manual ? "Экипируйте примитивное оружие друкхари или метательное оружие, кроме гранат."
    : "В последней атаке нет доступного кубика. Выберите усиление после попадания и до применения урона.");
  const options = picks.map((p,i) => option(i,manual ? p.name : `Попадание ${p.index + 1} · кубик ${p.n + 1} · ${p.roll} из ${p.faces}`)).join("");
  const fields = manual ? select("pick","Оружие", options)
    + number("faces","Граней у кубика",Number(picks[0].system.damage?.match?.(/d(\d+)/i)?.[1]) || 10,2,1000)
    + number("die","Значение кубика",1,1,1000) + check("hit","Внешний бросок, попадание прошло силовые щиты")
    : select("pick","Кубик урона",options) + "<p>Раны спишутся при применении урона, если попадание прошло щиты.</p>";
  const read = d => manual ? { roll:+d.die, faces:+d.faces } : picks[d.pick];
  const data = await choose(item.name, manual ? "Применить" : "Выбрать усиление", fields
    + number("paid","Предел расхода Ран",1,1,max) + "<p data-arena-preview></p>", (root,d) => {
    const { roll,faces } = read(d);
    const drugs = arenaDrugs(actor);
    const r = arenaDamage(roll,+d.paid,drugs,faces);
    root.querySelector("[data-arena-preview]").textContent = `Кубик ${roll} → ${r.result} · препаратов ${drugs} · потеря ${r.spent} · лечение ${r.healed} · штраф ${r.penalty}`;
  });
  if (!data || !valid(ctx) || !whole(data.pick,0,picks.length-1) || !whole(data.paid,1,max)) return;
  if (!manual) {
    if (!await queueArena(actor,read(data),+data.paid)) return warn("Условия изменились. Проверьте попадание и Раны.");
    return globalThis.ui?.notifications?.info?.("Усиление выбрано. Примените урон по карточке атаки.");
  }
  if (!data.hit || !whole(data.faces,2,1000) || !whole(data.die,1,+data.faces)) return warn("Проверьте значение кубика и подтвердите попадание после щитов.");
  const r = await externalArena(actor,picks[data.pick],+data.die,+data.paid,+data.faces);
  if (!r) return warn("Нет доступного усиления.");
  await post(ctx,[`Кубик d${data.faces} · ${data.die} → ${r.result} · потеряно ${r.spent} · восстановлено ${r.healed} · штраф ${r.penalty}`]);
}

const allies = { presence:"Защита разума", will:"Мораль", ice:"Обледенение", glimmer:"Мерцающая сталь", sentinels:"Охранять", spirit:"Прямой контроль", escape:"Сочленение ноги", crimson:"Восстановить Боль", antipode:"Начало боя" };
async function affect(ctx) {
  const { actor, key } = ctx;
  const selected = targets(actor);
  if (["presence","crimson","glimmer"].includes(key)) selected.unshift(actor);
  if (!selected.length || ["sentinels","escape","spirit"].includes(key) && selected.length !== 1) return warn("Проверьте число отмеченных целей.");
  const pick = await choose(ctx.item.name,"Применить",
    (key === "glimmer" ? number("successes","Успехи Детальной Команды",5,0,99) : "")
    + (key === "escape" ? select("leg","Нога",option("left","Левая") + option("right","Правая")) : "")
    + selected.map((a,i) => "<p>" + check("target"+i,a.name,true) + "</p>").join("")
    + (["crimson","antipode"].includes(key) ? "" : check("clear","Завершить действие эффекта")));
  if (!pick || !valid(ctx) || key === "glimmer" && !pick.clear && !whole(pick.successes,5,99)) return;
  const lines = [];
  for (const [i,a] of selected.entries()) {
    if (!pick["target"+i] || a !== actor && !targets(actor).includes(a)) continue;
    if (!a.isOwner) { lines.push(a.name + " · требуется владелец"); continue; }
    const state = xenosBattle(a);
    const clear = !!pick.clear;
    if (key === "crimson") {
      const fate = a.system.fate;
      if (a.system.race !== "drukhari" || fate.value >= fate.max) continue;
      await a.update({ "system.fate.value": Math.min(fate.max, fate.value + 2) });
    } else if (key === "antipode") {
      if (state?.antipode?.includes(actor.uuid) || !(a.system.infamyPoints > 0)) continue;
      await a.update({ "system.infamyPoints":a.system.infamyPoints - 1 });
      await setBattle(a,{ antipode:[...(state?.antipode || []),actor.uuid] });
    } else if (key === "sentinels") {
      const guards = new Set(state?.guards || []);
      if (clear) guards.delete(actor.uuid); else guards.add(actor.uuid);
      await setBattle(a,{ guards:[...guards] });
    } else if (key === "escape") {
      if (!["left","right"].includes(pick.leg)) continue;
      const prev = state?.limp?.[pick.leg] || 2;
      await setBattle(a,{ limp:{ ...state?.limp,[pick.leg]:clear ? 0 : prev+1 } });
    } else if (key === "spirit") {
      await setBattle(a,{ spiritFel:clear ? 0 : stat(actor,"fel") });
      if (!clear) {
        const c = game.combat;
        const caster = c?.combatants?.find(i => i.actor === actor), host = c?.combatants?.find(i => i.actor === a);
        if (host?.isOwner && Number.isFinite(caster?.initiative)) await c.setInitiative(host.id, caster.initiative);
      }
    } else await setBattle(a,{ [key]:clear ? 0 : key === "presence" ? Math.ceil(stat(actor,"inf")/2) : key === "will" ? stat(actor,"fel") : true });
    lines.push(a.name + " · " + (clear ? "снято" : allies[key]));
  }
  if (lines.length) await post(ctx,lines);
}
export function testPlan(key, a, target) {
  const trade = (re) => list(a,"trade",re)?.total ?? 0;
  switch (key) {
    case "tracking": return ["P",stat(a,"per"),0,"per","Игнорировать скорость и высоту цели"];
    case "chosenDark": return ["Командование в темноте · переброс",skill(a,"command"),0,"fel","Команда принята"];
    case "polyglot": return ["Ремесло (Лингвист)",trade(/лингвист|linguist/i),-10,"int","Базовое общение"];
    case "sword": return ["WS",stat(a,"ws"),20-20*(target?.system?.sizeTotal || 0),"ws","Перенаправление · автопопадание"];
    case "paint": return ["Художник (A)",trade(/художник|painter/i),-30,"ag","Преимущество"];
    case "hekatrix": return ["Танцор (A)",trade(/танц|danc/i),20,"ag","Подготовка"];
    case "speech": return ["Социальный тест (F)",stat(a,"fel"),Math.max(0,stat(a,"fel") - stat(target,"fel")),"fel","Социальный успех"];
    case "approach": return ["Подавление",stat(a,"wp"),-10,"wp","Подавление предотвращено"];
    case "omens": return ["Проклятие против отмеченной жертвы",stat(a,"wp"),30,"wp","Проклятие сработало"];
    case "athesdan": return ["Сопротивление Hallucinogenic",stat(target,"t"),0,"t","Дополнительной галлюцинации нет"];
    case "network": return ["Реквизиция через сеть (F)",stat(a,"fel"),0,"fel","Получено"];
    case "binding": return ["Сила vs Сила",stat(a,"s"),0,"s","Оружие сцеплено"];
    case "mimic": return ["Обман против Проницательности",skill(a,"deceive"),0,"fel","Голос скопирован"];
    case "technical": return ["Tech-Use (P) против Инфограждения",skill(a,"techUse") - stat(a,"int") + stat(a,"per"),0,"per","Приказ внедрён"];
    case "overlord": return ["Повторный тест · 3 Боли",50,0,null,"Переброс успешен"];
    case "argument": return ["Тест F · 6 Боли",stat(a,"fel"),0,"fel","Успех"];
    case "role": return ["Тест своей роли",50,10,null,"Успех"];
    case "stormStrike": return ["Порог повторяемой атаки",stat(a,"ws"),-20,"ws","Повторная атака"];
  }
}
async function test(ctx) {
  const { actor, key } = ctx;
  const target = xenosTarget();
  if (["sword","speech","mimic","binding","athesdan"].includes(key) && !target?.system?.characteristics) return warn("Отметьте одного персонажа.");
  const [label,base,mod,char,success] = testPlan(key,actor,target);
  const other = key === "binding" ? stat(target,"s") : key === "mimic" ? skill(target,"scrutiny") : key === "technical" ? 50 : null;
  const d = await choose(ctx.item.name,"Проверить",number("base", label,base,-150,300)
    + number("adjust","Итоговый модификатор",mod,-300,300)
    + (other == null ? "" : number("opposition","Порог противника",other,-100,300))
    + (key === "mimic" ? check("live","Изучал вживую · −10 противнику",true) : "")
    + (key === "role" ? check("contrary","Противоположная задача · заменить +10 на −10") : ""));
  if (!d || !valid(ctx) || !whole(d.base,-150,300) || !whole(d.adjust,-300,300) || other != null && !whole(d.opposition,-100,300)) return;
  if (key === "overlord" && !await spend(ctx,3) || key === "argument" && !await spend(ctx,6)) return;
  const threshold = +d.base + +d.adjust - (d.contrary ? 20 : 0);
  const who = key === "athesdan" ? target : actor;
  const opts = char ? testOpts(who,char) : {};
  const t = await rollTest(threshold,{ ...opts, mode:key === "omens" ? "adv" : "normal" });
  const rolls = [...t.rolls];
  const lines = [t.roll.total + " / " + threshold + " · " + (t.success ? success : "Провал") + " · " + t.deg];
  if (other != null) {
    const vs = await rollTest(d.opposition - (d.live ? 10 : 0),key === "binding" ? testOpts(target,"s") : {});
    rolls.push(...vs.rolls);
    const score = v => v.success ? v.deg : -v.deg;
    const diff = score(t) - score(vs);
    lines.push("Ответ " + vs.roll.total + " · " + (diff > 0 ? success : diff === 0 ? "Ничья" : "Победа противника"));
  }
  if (key === "argument") lines.push("Добавить успехов " + un(actor,"fel"));
  if (key === "speech" && !t.success && t.deg <= 2 && stat(target,"fel") > stat(actor,"fel")) lines.push("Утончённая Речь · вместо провала 1 успех");
  if (key === "role") lines.push(d.contrary ? "Добавить 1 провал" : "Добавить 1 успех при успехе");
  if (key === "paint" && t.success) lines.push("Преимущество ×" + Math.ceil(t.deg / 2));
  if (key === "hekatrix" && t.success) {
    const group = [actor,...targets(actor)];
    for (const a of group) if (a.isOwner) await setBattle(a,{ cult:2*t.deg });
    lines.push("Следующий тест +" + 2*t.deg);
  }
  if (key === "athesdan" && !t.success) {
    const die = await new Roll("1d10").evaluate();
    rolls.push(die);
    lines.push("Новый эффект галлюцинаций · " + die.total);
  }
  await post(ctx,lines,rolls);
}
export const formulaRules = {
  reaper:["Остаток Натиска, м", 0, 999, (v,a) => "Доступно до " + Math.min(v,a.system.movement.spd) + " м"],
  eye:["Редкость поиска бойцов", 0, 20, v => "Итоговая редкость " + (v-1)],
  please:["Редкость заказа Архонта",0,20,v => v<=4 ? "Поиск гарантирован" : "Нет гарантии"],
  creator:["Базовое число смен на имплант",1,9999,v => "До 4 имплантов за " + v/2 + " смен из одного комплекта материалов"],
  eagle:["Отсутствует членов экипажа",1,999,v => "Доступно ОД экипажа " + 2*v],
  stand:["Успехи попадания из Частокола",1,99,v => v>=3 ? "Доступна свободная атака" : "Недостаточно успехов"],
  cursedHand:["Рук Best.Q",1,99,v => "Перебросов " + Math.floor(v/3) + " либо Запись +" + Math.min(v,4)],
  crimson:["Пройдено метров к дуэлянту",0,999,v => "Свободных атак " + (1 + Math.floor(v/3))],
  role:["Опыт за сессию без нарушений",0,999999,v => "С учётом премии " + v*1.1],
  bladeMaster:["Цена первого приёма за раунд",0,99,v => "Итоговая цена " + Math.max(0,v-1) + " ОД"]
};
async function calculate(ctx) {
  const [label,min,max,compute] = formulaRules[ctx.key];
  const value = await single(ctx,label,min,min,max);
  if (value != null) await post(ctx,[compute(value,ctx.actor)]);
}
async function budget(ctx, use) {
  const { actor, item } = ctx;
  const state = xenosBattle(item);
  if (use) {
    const n = await single(ctx,"Потратить до броска",1,1,state.bank);
    if (!n || n > xenosBattle(item)?.bank) return;
    await setBattle(item,{ bank:state.bank-n });
    return post(ctx,["Добавлено успехов " + n + " · осталось " + (state.bank-n)]);
  }
  if (!actor.system.fate.value) return warn("Нет очков Судьбы.");
  const n = await single(ctx,"Судьба в начале боя",1,1,actor.system.fate.value);
  if (n && await spend(ctx,n)) await setBattle(item,{ bank:n*3, funded:true });
}
async function stock(ctx) {
  const { actor, key, item } = ctx;
  if (key === "skulls") {
    const pick = await pickValues(ctx,[["inf","Inf убитого",40,40,999],["growth","Прирост разлома в метрах",200,0,999999]]);
    if (!pick) return;
    const s = xenoFlag(item,"xenosSkulls");
    return item.setFlag(NS,"xenosSkulls",{ count:(s?.count||0)+1, meters:(s?.meters||0)+pick.growth });
  }
  if (key === "limbs") {
    const pick = await pickValues(ctx,[["arms","Руки Good.Q",0,0,2],["legs","Ноги Good.Q",0,0,2],["head","Голова Good.Q",0,0,1]]);
    if (!pick) return;
    const old = xenoFlag(item,"xenosLimbs");
    const counts = Object.fromEntries(Object.entries(pick).map(([k,n]) => [k,Math.min(k === "head" ? 1 : 2,(old?.[k]||0)+n)]));
    const full = counts.arms + counts.legs + counts.head === 5;
    return item.setFlag(NS,"xenosLimbs",full ? { deadline:now()+21*86400, arms:0, legs:0, head:0 }
      : { ...counts, deadline:old?.deadline || now()+21*86400 });
  }
  if (key === "evolution") {
    const n = await single(ctx,"Успехи крафта двигателя",1,1,8000);
    if (n) await item.setFlag(NS,"xenosEngine",Math.min(8000,(xenoFlag(item,"xenosEngine")||0)+n));
    return;
  }
  if (key === "archsybarite") {
    const n = await single(ctx,"Слаженность",10,0,30);
    if (n != null) await setBattle(item,{cohesion:n});
    return;
  }
  if (key === "coverUp" || key === "tyrant") {
    const cell = key === "coverUp";
    const n = await single(ctx,cell ? "Потратить Inf на ячейку" : "Изменение репутации в Inf",cell ? 1 : -1,cell ? 1 : -10,cell ? 4 : 10);
    if (!n) return;
    const next = actor.system.characteristics.inf.base + (cell ? -n : n);
    if (next < 0) return warn("Не хватает Inf.");
    await actor.update({ "system.characteristics.inf.base":next });
    if (cell) await item.setFlag(NS,"xenosCells",[...(xenoFlag(item,"xenosCells")||[]), { average:20+5*n, requisition:Math.floor(n/2) }]);
    return post(ctx,[cell ? "Ячейка · характеристики " + (20+5*n) + " · реквизиция " + Math.floor(n/2) : "Базовая Inf " + next]);
  }
}
async function shield(ctx) {
  const cap = Math.min(100,3*(ctx.actor.system.daemonicTb || 0));
  const die = await new Roll("1d100").evaluate();
  await post(ctx,["Купол Тьмы " + die.total + "/" + cap + (die.total <= cap ? " · сработал" : " · не сработал")],[die]);
}
async function recovery(ctx) {
  const { actor, item } = ctx;
  const target = xenosTarget();
  if (target === actor || target?.type !== "character" || !target.isOwner) return warn("Нужна одна доступная цель.");
  const effects = { poisoned:"Яд", stunned:"Оглушение", blinded:"Слепота", deafened:"Глухота", hallucinogenic:"Галлюцинации", burning:"Горение", fatigued:"Усталость" };
  const names = Object.keys(effects).filter(k => target.system.conditions[k] && !actor.system.conditions[k]);
  if (!names.length) return warn("Нет доступных негативных состояний.");
  const pick = await choose(item.name,"Перенести",names.map(k=>"<p>"+check(k,effects[k],true)+"</p>").join(""));
  if (!pick || !valid(ctx) || xenosTarget() !== target || !target.isOwner) return;
  const give = {}, take = {}, saved = xenosBattle(item)?.effects || [];
  const chosen = [];
  for (const k of names) if (pick[k] && target.system.conditions[k] && !actor.system.conditions[k]) {
    const path = "system.conditions." + k;
    give[path] = true; take[path] = false;
    for (const suffix of ["Rounds","Level"]) if (target.system.conditions[k+suffix]) {
      give[path+suffix] = target.system.conditions[k+suffix] * (suffix === "Rounds" ? 2 : 1);
      take[path+suffix] = 0;
    }
    chosen.push(k);
  }
  if (!chosen.length) return;
  await actor.update(give);
  await setBattle(item,{ effects:[...new Set([...saved,...chosen])] });
  await target.update(take);
}
export function absorbedEffects(item) {
  const effects = xenoFlag(item,"xenosBattle")?.effects || [];
  const patch = {};
  for (const k of effects) if (["poisoned","stunned","blinded","deafened","hallucinogenic","burning","fatigued"].includes(k)) {
    patch["system.conditions."+k] = false;
    if (["stunned","blinded"].includes(k)) patch["system.conditions."+k+"Rounds"] = 0;
    if (["burning","fatigued"].includes(k)) patch["system.conditions."+k+"Level"] = 0;
  }
  return patch;
}


const testKeys = new Set(["tracking","chosenDark","polyglot","sword","paint","hekatrix","speech","approach","omens","athesdan","network","binding","mimic","technical","overlord","argument","role","stormStrike"]);
const stockLabels = { skulls:"Добавить череп", limbs:"Собрать конечности", evolution:"Продвинуть крафт", archsybarite:"Слаженность", coverUp:"Создать ячейку", tyrant:"Изменить Inf" };
export function gapTools(actor,item,key,button) {
  const state = xenosBattle(item) || {};
  const labels = [];
  if (Object.hasOwn(allies,key)) { button("affect",allies[key],affect); labels.push(allies[key]); }
  if (testKeys.has(key)) { button("test","Бросить тест",test); labels.push(testPlan(key,actor,xenosTarget())[0]); }
  if (Object.hasOwn(formulaRules,key)) { button("calculate","Рассчитать",calculate); labels.push(formulaRules[key][0]); }
  if (Object.hasOwn(stockLabels,key)) {
    button("stock",stockLabels[key],stock);
    const limbs = xenoFlag(item,"xenosLimbs"), skulls = xenoFlag(item,"xenosSkulls");
    if (key === "skulls" && skulls) button("destroy","Разрушить трон",ctx=>ctx.item.unsetFlag(NS,"xenosSkulls"));
    labels.push(({ skulls:"Черепов " + (skulls?.count || 0) + " · " + (skulls?.meters || 0) + " м",
      limbs: limbs ? "Собрано " + (limbs.arms + limbs.legs + limbs.head) + "/5 · до срока " + Math.ceil((limbs.deadline - now())/86400) + " дн." : "Цикл 21 день",
      evolution:"Успехов " + (xenoFlag(item,"xenosEngine")||0) + "/8000",
      tyrant:"Запугивание +" + Math.ceil(stat(actor,"inf")/2), archsybarite:"Слаженность " + (state.cohesion || 0),
      coverUp:"Ячеек " + (xenoFlag(item,"xenosCells")||[]).length })[key]);
  }
  if (labels.length) return labels.join(" · ");
  switch (key) {
    case "pocket": case "sentence": {
      const prison = xenoFlag(xenoOwned(actor,"pocket")[0] || item,"xenosPrison");
      button("prison",prison ? "Урон или освобождение" : "Записать пленника",prisonAction);
      return "Урон в W каждые " + interval(actor) + " сут." + (prison ? " · " + prison.name : "");
    }
    case "stalker":
      button("sense","Обнаружить во тьме",async ctx => {
        const marked = targets(ctx.actor);
        if (!marked.length) return warn("Отметьте находящихся во тьме.");
        await setBattle(ctx.item,{ detected:marked.map(a=>a.uuid) });
        await post(ctx,marked.map(a => a.name + " · Пси-чутьё · автоматический успех"));
      });
      return "Обнаружено существ " + (state.detected?.length || 0);
    case "crystal":
      button("recipe","Выдать рецепт",async ctx=>{
        if (ctx.actor.items.some(i=>xenoFlag(i,"xenosRecipe"))) return warn("Рецепт уже выдан.");
        await ctx.actor.createEmbeddedDocuments("Item",[{name:"Рецепт · Кристаллизирующий яд",type:"gear",system:{availability:3,quantity:1,book:"aeldari-branches"},flags:{[NS]:{xenosRecipe:true}}}]);
      });
      return "Кристаллизирующий яд · R3.";
    case "friends": {
      const stamp = round() && round()+"/"+globalThis.game.combat.turn;
      const used = stamp && state.issued === stamp;
      if (!used) button("friends","Командование аспектом",async ctx=>{
        const data = await choose(ctx.item.name,"Использовать Полудействие",check("path","Путь аспекта на уровне Идущий или выше"));
        if (!data?.path || !valid(ctx)) return;
        if (stamp) await setBattle(ctx.item,{issued:stamp});
        await post(ctx,["Использовано дополнительное Полудействие Командования · обычные ОД сохранены."]);
      });
      return used ? "Полудействие использовано в этом ходу." : "Доступно дополнительное Полудействие Командования.";
    }
    case "champion":
      button("tactics","Передать талант",tactics);
      button("revoke","Отозвать талант",ctx=>tactics(ctx,true));
      return "Особая Тактика · талант из семи боевых групп отмеченным союзникам.";
    case "arena": {
      button("arena","Усилить попадание",arena);
      button("externalArena","Внешний бросок",ctx => arena(ctx,true));
      const pending = xenoFlag(actor,"wychArena")?.pending;
      if (pending) button("cancelArena","Отменить усиление",ctx => ctx.actor.update({["flags." + NS + ".wychArena.pending"]:null}));
      const penalty = arenaPenalty(actor);
      if (penalty && !round()) button("reset","Снять штраф",ctx => ctx.actor.update({["flags." + NS + ".wychArena.penalty"]:0}));
      return "За 1 Рану +1 до максимума кубика." + (pending ? " Выбрано усиление до +" + pending.paid + "." : "")
        + (penalty ? " A, Dodge и Parry " + penalty + "." : "");
    }
    case "oath":
      if (!state.funded) button("fund","Вложить Судьбу",ctx=>budget(ctx,false));
      if (state.bank) button("use","Добавить успехи",ctx=>budget(ctx,true));
      if (state.funded && !round()) button("reset","Завершить бой",reset);
      return "Резерв успехов " + (state.bank||0);
    case "sky":
      button("alone",state.alone ? "Союзники рядом" : "Нет союзников в 50 м",ctx=>setBattle(ctx.item,{alone:!state.alone}));
      return "Осколковое +20 м · тёмный свет +10 м.";
    case "bloodFire": button("rage","Войти в Ярость",ctx=>ctx.actor.update({"system.conditions.frenzied":true})); return "Полудействие.";
    case "wisdom": button("spend","Потратить Бесчестие",async ctx=>{
      const n = ctx.actor.system.infamyPoints;
      if (!(n>0)) return warn("Нет очков Бесчестия.");
      await ctx.actor.update({"system.infamyPoints":n-1}); await post(ctx,["Потрачено очко на подсказку МИ."]);
    }); return "Подсказка МИ за 1 очко.";
    case "unbroken":
      button("absorb","Забрать состояния",recovery);
      if (state.effects?.length) button("clear","Снять перенесённые",async ctx=>{await ctx.actor.update(absorbedEffects(ctx.item));await reset(ctx);});
      return "Перенесено состояний " + (state.effects?.length||0);
    case "embrace": button("shield","Проверить купол",shield); return "Щит 1–" + (3*(actor.system.daemonicTb || 0));
    case "spires": return "Inf +30 учтено в характеристике.";
    case "wild": return "Профили лука, дротиков и примитивного оружия усиливаются при атаке.";
    case "solarite": return "При полёте на крыльях Бичевателя Flyer +6.";
    case "rotting": return "При провале Огненной Раны с гангреной начисляются две Усталости.";
    case "trick": return "Доступен модификатор выстрела по необычной цели.";
    case "aristocracy": return "Подходящим эльдар доступен штраф −20 на сопротивление социальному воздействию.";
    case "infused": return "Нетренированные Общие и Схоластические знания на листе рассчитываются с +0.";
  }
}

const interval = actor => xenoOwned(actor,"sentence").length ? 1 : Math.max(1,30-(actor.system.daemonicTb || 0));
async function prisonAction(ctx) {
  const { actor } = ctx;
  const host = xenoOwned(actor,"pocket")[0] || ctx.item;
  const saved = xenoFlag(host,"xenosPrison");
  if (!saved) {
    const a = xenosTarget();
    if (a?.type !== "character" || a === actor) return warn("Отметьте одного пленника.");
    await host.setFlag(NS,"xenosPrison",{uuid:a.uuid,name:a.name,since:now()});
    return;
  }
  const elapsed = Math.max(0, Math.floor((now()-saved.since)/(86400*interval(actor))));
  const data = await choose(ctx.item.name,"Применить",number("days","Просрочено периодов",Math.min(100,elapsed),0,Math.min(100,elapsed))
    + check("release","Выпустить пленника из измерения"));
  if (!data || !valid(ctx) || !whole(data.days,0,Math.min(100,elapsed))) return;
  if (+data.days) {
    const a = fromUuidSync(saved.uuid);
    if (!a?.isOwner) return warn("Нет прав на изменение пленника.");
    const roll = await new Roll(data.days + "d5+" + data.days).evaluate();
    await a.update({"system.charDamage.wp":(a.system.charDamage.wp||0)+roll.total});
    await host.setFlag(NS,"xenosPrison",{...saved,since:saved.since+data.days*86400*interval(actor)});
    await post(ctx,[a.name+" · урон в W "+roll.total],[roll]);
  }
  if (data.release) await host.unsetFlag(NS,"xenosPrison");
}

async function tactics(ctx, revoke = false) {
  const { actor,item } = ctx;
  const allies = targets(actor).filter(a=>a.isOwner);
  if (!allies.length) return warn("Отметьте доступных подчинённых.");
  if (revoke) {
    for (const a of allies) {
      const ids = xenosItems(a).filter(i=>xenoFlag(i,"xenosTactics")?.source===item.uuid).map(i=>i.id);
      if (ids.length) await a.deleteEmbeddedDocuments("Item",ids);
    }
    return;
  }
  const { TALENT_LIBRARY } = await import("../constants/talents-library.mjs");
  const groups = new Set(["Избегание","Рукопашные","Стрелок","Огнемётчик","Метание","Оружейник","Два оружия"]);
  const allowed = new Set(TALENT_LIBRARY.filter(i=>groups.has(i.folder)).map(i=>i.name.split(" / ")[0]));
  const list = xenosItems(actor).filter(i=>i.type==="talent" && !xenoFlag(i,"xenosTactics") && allowed.has(i.name.split(" / ")[0]));
  if (!list.length) return warn("Нет подходящих талантов.");
  const pick = await choose(item.name,"Передать",select("talent","Талант",list.map(i=>option(i.id,i.name)).join("")));
  if (!pick || !valid(ctx)) return;
  const t = actor.items.get(pick.talent);
  if (!list.includes(t)) return;
  for (const a of allies) {
    if (!targets(actor).includes(a) || !a.isOwner || a.items.some(i=>i.name===t.name && i.type==="talent")) continue;
    await a.createEmbeddedDocuments("Item",[{name:t.name,type:"talent",img:t.img,system:{...t.toObject().system,cost:0,purchased:false,granted:true},
      flags:{[NS]:{xenosTactics:{source:item.uuid,combat:game.combat?.id || ""}}}}]);
  }
}
