import {add,arm,test,has,dice} from "./effects.mjs";
// Liber Aeternum, с. 149–150. Одни и те же поля для ручной и автоматической атаки.
const ns = "warhammer-dbc";
const n = v => Math.max(0, Math.trunc(Number(v) || 0));
const x = v => Math.min(20, n(v));
const current = () => globalThis.game?.combat?.started ? game.combat : null;
const traits = (a,re) => a.items?.some?.(i => i.type === "trait" && re.test(i.name));
export function readNecronHit(d) {
  const hit = {};
  for (const k of ["gauss","antiArmour","enmitic","synaptic","entropic","noctilith","solarFlare","quantumLock","haywire"]) {
    if (x(d[k])) hit[k+"Rating"] = x(d[k]);
  }
  for (const k of ["hyperphase","transdimensional","voidSever","gaussHeavy","phaseMod","hyperMaster","stars","spray"]) {
    if (d[k] === "1") hit[k] = true;
  }
  for (const k of ["maxDie","diceCount","attackSuccesses"]) if (n(d[k])) hit[k] = n(d[k]);
  if (d.weaponClass) hit.weaponClass = d.weaponClass;
  if (hit.noctilithRating) Object.assign(hit,{ignoreDaemonic:true,sanctified:true});
  if (hit.hyperphase || hit.transdimensional) hit.ignoreIncorporeal = true;
  return hit;
}
export function gauss(d) {
  const g = x(d.gaussRating);
  const die = n(d.maxDie), dos = n(d.attackSuccesses);
  const a = die >= (d.stars ? 7 : 8) && die <= 10, b = dos >= 2;
  return {pen: (dos >= 4 || (a && b)) ? 2*g : (a || b) ? g : 0,
    loss: a || b ? g : 0, min: die === 10 ? g : 0};
}
export function hitTraits(a,d) {
  const s = a.system || {};
  const machine = a.type === "vehicle" || s.race === "necron" || traits(a,/Machine|Automaton|Машина|Автоматон|Конструкт/i);
  const daemon = ["daemon","demonPrince"].includes(a.type) || traits(a,/Daemonic|Демоническ/i);
  const organic = s.race!=="ctan" && !machine && !daemon && !traits(a,/Stuff of Nightmares|Порождение кошмаров|Нежить/i);
  const aa = (machine || Number(s.derived?.sizeTotal ?? s.sizeTotal ?? s.size ?? s.sizeMod) >= 2) ? x(d.antiArmourRating) : 0;
  return {organic, aa, noct: daemon || traits(a,/Психокост|Wraithbone/i) ? x(d.noctilithRating) : 0};
}
export async function extraDice(a,d) {
  if (!d.antiArmourRating && !d.enmiticRating && !d.noctilithRating && !d.quantumLockRating) return d;
  const {organic,aa,noct} = hitTraits(a,d);
  const q = n(d.attackSuccesses) >= 3 ? x(d.quantumLockRating) : 0;
  const five = (organic && a.type !== "horde" ? x(d.enmiticRating) : 0) + noct + q;
  if (!five && !aa) return d;
  const formula = [aa && aa + "d10",five && five + "d5"].filter(Boolean).join(" + ");
  const roll = await new Roll(formula).evaluate();
  if (roll.toMessage) await roll.toMessage({flavor:"Дополнительный урон некронского оружия"});
  return {...d, rawDamage:n(d.rawDamage)+roll.total, diceCount:n(d.diceCount)+five+aa,
    penetration:n(d.penetration)+q, basePenetration:d.basePenetration == null ? undefined : n(d.basePenetration)+q};
}
export function fieldRating(value,name,d) {
  let r = n(value);
  if (!r || /титаническ|titanic/i.test(name)) return r;
  const phase = /фазов|phase/i.test(name);
  if (d.transdimensional) {
    if (!(phase || /стазис|пустот|stasis|void/i.test(name))) return 0;
    r -= 20;
  }
  if (d.hyperphase && !(phase && (d.necronField || /некрон|necron/i.test(name)))) {
    if (r < (d.hyperMaster ? 50 : 45)) return 0;
    r -= d.hyperMaster ? 25 : 20;
  }
  if (d.voidSever) {
    if (/Жнец Пустоты|Тахионная Стрела|voidreaper|tachyon arrow/i.test(d.weaponName)) return 0;
    r = Math.max(5,Math.floor(r/2));
  }
  return Math.max(0,r);
}
const scars = a => a.flags?.[ns]?.necronScars || {};
export function erosion(a,zone) { return n(scars(a)[zone]?.loss); }
export async function scar(a,d,zone,notes) {
  const g = gauss(d).loss;
  const e = x(d.entropicRating);
  if (!(g || e) || !zone || !/^[a-zA-Z]+$/.test(zone) || !a.update) return;
  const c = current();
  const stamp = c ? c.id + ":" + c.round : "";
  const previous = scars(a)[zone] || {};
  const round = stamp && stamp === previous.stamp ? previous : {};
  const cap = Math.max(n(round.cap),d.gaussHeavy && g ? 6 : 4);
  const added = Math.min(g,Math.max(0,cap-n(round.used)));
  const loss = n(previous.loss)+added+e;
  if (added || e) {
    await a.update({["flags."+ns+".necronScars."+zone]:{loss,stamp,cap,used:n(round.used)+added}});
    notes.push("До ремонта: −"+(added+e)+" AP (всего −"+loss+").");
  }
}
export function suppressed(a,key) {
  const state = a.flags?.[ns]?.necronSuppression?.[key];
  const c = current();
  return !!(state && c && c.id === state.combat && c.round < state.until);
}
export async function afterHit(a,d,damage,notes) {
  if (!(d.voidSever || d.enmiticRating || d.synapticRating || d.transdimensional || d.noctilithRating || d.solarFlareRating || d.entropicRating)) return 0;
  const {organic} = hitTraits(a,d);
  const c = current(), updates = {};
  const block = (key,n) => {
    if (c) updates["flags."+ns+".necronSuppression."+key] = {combat:c.id,until:Math.max(c.round+n,
      suppressed(a,key) ? a.flags[ns].necronSuppression[key].until : 0)};
  };
  if (d.voidSever) {
    const rounds = (await new Roll("1d5").evaluate()).total;
    block("void",rounds);
    notes.push("Облитерация на "+rounds+" р. Без регенерации, Живого металла, FNP, Undying и посмертной атаки. Возврат −30.");
  }
  const check = async (key,mod,label) => {
    const ch = a.system.characteristics?.[key];
    if (!ch) { notes.push(label+" — проверка вручную"); return false; }
    const threshold = Number(ch.total ?? ch.value ?? ch.base)+mod;
    const r = (await new Roll("1d100").evaluate()).total;
    const failed = r > threshold;
    notes.push(label+" ("+r+" / "+threshold+") — "+(failed ? "провал" : "успех"));
    return failed;
  };
  if (organic && damage > 0 && d.enmiticRating) {
    block("bio",1);
    notes.push("На 1 раунд отключены биорегенерация, стимуляторы и FNP. Без очков боли.");
    if (await check("t",-10*d.enmiticRating,"Энмитическое T")) d.cripplingRating = Math.max(x(d.cripplingRating),x(d.enmiticRating));
  }
  if (organic && damage > 0 && d.synapticRating && await check(traits(a,/безмозгл|mindless/i)?"t":"wp",-10*d.synapticRating,"Синаптическое")) {
    const duration = a.hasPlayerOwner || Number(a.system.threat) >= 8 ? 1 : (await new Roll("1d5").evaluate()).total;
    block("synaptic",duration);
    await add(a,"synapse","Синаптический сбой",{mental:-10,reactions:-1},duration,{status:["stunned"]});
    notes.push("Оглушение и нейросбой на "+duration+" р. −1 реакция, −10 на ментальные тесты и Псикану.");
  }
  if (d.noctilithRating) {
    block("noctilith",1);
    await add(a,"blackstone","Ноктилит",{pr:-d.noctilithRating,warpOff:1},1);
    notes.push("−"+d.noctilithRating+" бPR. Подавлены варп-свойства.");
  }
  if (d.solarFlareRating && a.system.race !== "necron" && a.system.conditions) {
    const visor=has(a,/фотовизор|photo.visor|авточувств/i);
    const r=await test(a,"P",-(visor?5:10)*d.solarFlareRating);
    const duration=r.success?0:await (new Roll("1d10")).evaluate().then(v=>v.total);
    if (duration) await add(a,"sunblind","Звёздный накал",{},duration,{status:["blinded"]});
    if (damage>0) await a.update({"system.conditions.burning":true});
    notes.push("Ослепление "+r.roll+" / "+r.threshold+", "+duration+" р."+(damage>0?" Поджог.":""));
  }
  if (d.entropicRating && damage>0) {
    const weapon=arm(a);
    if(weapon?.isOwner && weapon.system.equipped && weapon.system.book!=="necrons" && !/Liber Aeternum/i.test(weapon.system.source||"")) {
      const threshold=weapon.system.weaponProps?.some(p=>p.key==="reinforced")?96:86;
      const r=(await new Roll("1d100").evaluate()).total;
      if(r>=threshold) await add(a,"failure"+weapon.id,"Отказ · "+weapon.name,{},await dice("1d5"),{seized:weapon.id});
      notes.push("Надёжность "+weapon.name+" "+r+" / "+threshold+(r>=threshold?" · отказ":" · исправно"));
    }
  }
  if (Object.keys(updates).length) await a.update(updates);
  if (d.transdimensional && n(d.maxDie) === 10 && await check("t",-20,"Межфазовое T")) {
    const more = (await new Roll("1d5").evaluate()).total;
    notes.push("Межфазовое: +"+more+" непоглощаемого X.");
    return more;
  }
  return 0;
}
