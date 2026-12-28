import { defectCount,modifier } from "../constants/necrons/runtime.mjs";
import { add,remove } from "./effects.mjs";
import { suppressed } from "./hit.mjs";
// module/necrons/protocols.mjs
// ════════════════════════════════════════════════════════════════════════
//  Гробничные механики Некронов — строго по «Liber Aeternum» (Гл. I–II, V–VI):
//   • Выбор 15 Династий и Путей (6 Великих + 5 Особых + 4 Вне Династий);
//   • 5 Градаций Текучей Оболочки (Machine 6→10, Сверхброня, Квантовый Щит) и
//     3 режима Текучести Живого Металла;
//   • Авто-Живой Металл (1d5 / 1d5+2 / 1d10, кап +4, антиреген-блок);
//   • Протоколы Реанимации (T +10 ПК / 4+ НИП, повтор −10) и Аварийное Фазирование;
//   • 6 Командных Протоколов (Директива I + II, любимый протокол династии = II авто, 5 р.);
//   • Очки Вечности (Inf 0+/40+/65+) и Спасение от Смерти (−Inf + Деградация);
//   • 4 Проклятия: Дисфорак (I +0), Вирус Свежевателя (0–100), Помрачение Уничтожителя (0–100),
//     Деградация Энграмм + бросок Причуды (1d20).
// ════════════════════════════════════════════════════════════════════════
import { reconstruct, necronData, combatKey } from "./reconstruction.mjs";
import { evalTest, testOpts } from "../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { applyChatMode } from "../helpers/utils.mjs";
import { esc } from "../helpers/html.mjs";
import {
  NECRON_DYNASTIES, NECRON_COMMAND_PROTOCOLS, NECRON_SHELL_GRADES, NECRON_HAYWIRE_TABLE, actorMachineRating,
  NECRON_FLOWING_MODES, NECRON_ETERNITY_ACTIONS, NECRON_DEGRADATION_QUIRKS,
  NECRON_FLAYER_STAGES, NECRON_DESTROYER_STAGES, NECRON_DYSPHORAKH_RULES,
  getDynasty, getShellGrade, computeMaxEternityPoints
} from "../constants/necrons/core.mjs";
import { necronCard } from "./console.mjs";

const SYS = "warhammer-dbc";
const DialogV2 = () => foundry.applications.api.DialogV2;

const ch = (a, k, f = "total") => Number(a?.system?.characteristics?.[k]?.[f]) || 0;
const skillTotal = (a, k) => Number(a?.system?.skills?.[k]?.total) || 0;
const post = (actor, title, body, rolls = []) => ChatMessage.create(applyChatMode({
  speaker: ChatMessage.getSpeaker({ actor }),
  rolls,
  sound: rolls.length ? CONFIG.sounds.dice : undefined,
  content: necronCard(title, body)
}));

/** Полное состояние флагов Некрона (Liber Aeternum). */
export function necronFlags(actor) {
  const f = actor?.getFlag?.(SYS, "necron") || {};
  return {
    evacuated: !!f.evacuated,
    protocols: f.protocols || [],
    isNecron: Boolean(f.isNecron || actor?.system?.race === "necron"),
    dynasty: String(f.dynasty || ""),
    shellId: String(f.shellId || "awakened"),
    flowingMode: String(f.flowingMode || "none"),
    antiRegenLocked: Boolean(f.antiRegenLocked),
    reanimFails: Math.max(0, Number(f.reanimFails) || 0),
    activeProtocol: f.activeProtocol || null,
    flayer: Math.max(0, Math.min(100, Number(f.flayer) || 0)),
    destroyer: Math.max(0, Math.min(100, Number(f.destroyer) || 0)),
    degradation: Math.max(0, Number(f.degradation) || 0),
    quirks: Array.isArray(f.quirks) ? f.quirks : [],
    triarchOversight: Math.max(0, Math.min(3, Number(f.triarchOversight) || 0)),
    livingMetal: Math.max(0, Number(f.livingMetal) || 0)
  };
}

export const setNecronFlags = (actor, patch) => {
  const upd = {};
  for (const [k, v] of Object.entries(patch)) upd[`flags.${SYS}.necron.${k}`] = v;
  return actor.update(upd);
};

export async function setDynasty(actor, dynastyId) {
  await setNecronFlags(actor, { dynasty: String(dynastyId || "") });
  const d = getDynasty(dynastyId);
  if (d) ui.notifications.info(`${actor.name}: Династия «${d.name}» активна.`);
}

export async function setShellGrade(actor, shellId) {
  const sh = getShellGrade(shellId);
  const prev = getShellGrade(necronFlags(actor).shellId);
  const delta = sh.woundsBonus - prev.woundsBonus;
  const max = Number(actor._source?.system?.wounds?.max ?? actor.system.wounds.max);
  const newMax = Math.max(1,max+delta);
  await actor.update({"flags.warhammer-dbc.necron.shellId":sh.id,"system.wounds.max":newMax,
    "system.wounds.value":Math.min(actor.system.wounds.value,newMax+(actor.system.woundsBonusTotal||0))});
  ui.notifications.info(`${actor.name}: Оболочка «${sh.name}» (Machine ${sh.machine}${sh.superArmour ? `, Сверхброня ${sh.superArmour}` : ""}, ${sh.slots} слотов).`);
}

export async function setFlowingMode(actor, modeId) {
  const m = NECRON_FLOWING_MODES.find(x => x.id === modeId) || NECRON_FLOWING_MODES[0];
  await setNecronFlags(actor, { flowingMode: m.id });
  await post(actor, `Текучесть Живого Металла: ${esc(m.name)}`, `<div>${esc(m.desc)}</div>`);
}

/** Живой Металл (начало хода, Liber Aeternum: 1d5 / 1d5+2 / 1d10 + доп. от Протокола в капе +4; блок антирегена). */
export async function rollLivingMetalHeal(actor) {
  const f = necronFlags(actor);
  if (suppressed(actor,"void")) return ui.notifications.warn("Облитерация блокирует восстановление.");
  if (Number(actor.system.wounds?.value) <= 0 || f.evacuated) return ui.notifications.warn("Живой Металл приостановлен в стазисе.");
  if (combatKey() && combatKey() === necronData(actor).lastMetal) return ui.notifications.warn("Лечение в этом раунде уже прошло.");
  if (f.antiRegenLocked) {
    await setNecronFlags(actor, { antiRegenLocked: false, lastMetal:combatKey() });
    return post(actor, `Живой Металл заблокирован — ${esc(actor.name)}`,
      `<div class="roll-outcome"><span class="roll-failure">Антиреген (Melta / Corrosive / Distortion / Крит 5+ / Haywire 5+) заблокировал Живой Металл в этом ходу. Метка блока снята на следующий ход.</span></div>`);
  }
  const sh = getShellGrade(f.shellId);
  const formula = sh.livingMetal || "1d5";
  const protoBonus = f.activeProtocol?.id === "eternal_legion"
    ? (f.activeProtocol.dir === "dir2" ? 2 : 1)
    : 0;
  const r = await new Roll(formula).evaluate();
  const extra = Math.min(4, protoBonus);
  const total = r.total + extra;
  const curW = Number(actor.system?.wounds?.value) || 0;
  const maxW = Number(actor.system?.wounds?.max) || 0;
  const nextW = maxW > 0 ? Math.min(maxW, curW + total) : curW + total;
  if (maxW > 0 && nextW !== curW) await actor.update({ "system.wounds.value": nextW, "flags.warhammer-dbc.necron.lastMetal":combatKey() });
  await post(actor, `Живой Металл (${esc(sh.name)}) — ${esc(actor.name)}`,
    `<div class="roll-threshold">Бросок ${esc(formula)} = <b>${r.total}</b>${extra ? ` + ${extra} (Вечный Легион, кап +4)` : ""} = <b>+${total} Ран</b></div>
     <div class="roll-outcome"><span class="roll-success">Раны: ${curW} → ${nextW}/${maxW || "—"}</span></div>`, [r]);
}

/** Стазис и реанимация, с. 12, 249. */
export async function rollReanimation(actor) {
  const res = await reconstruct(actor);
  if (!res.triggered) return ui.notifications.warn(res.note);
  await post(actor, "Реанимация · " + esc(actor.name),
    '<div class="roll-threshold">' + (res.npc ? "1d10 ≥ " : "T +10, ") + "порог <b>" + res.threshold + "</b>, бросок <b>" + res.roll + "</b></div><div>" + esc(res.note) + "</div>",res.rolls);
}

// С. 12 и 14. Размер вычета определяется исходом, а не текущим Inf.
export async function rollEmergencyPhasing(actor, chosen = "") {
  if (necronData(actor).evacuated || necronData(actor).lost) return ui.notifications.warn("Персонаж уже покинул бой.");
  const mode = chosen || await DialogV2().wait({
    window:{title:"Фазирование · " + actor.name},classes:["warhammer-dbc"], rejectClose:false,
    content:"<p>Обычный канал требует целого корпуса. При окончательной гибели выберите цену спасения. Очки Вечности не сгорают.</p>",
    buttons:[
      {action:"roll",label:"В Гробницу (1d5 дней)"},
      {action:"death_dephase",label:"Остаться в бою (−1d10−10 Inf)"},
      {action:"death_evac",label:"Эвакуация (−1d5−5 Inf)"}
    ]
  });
  if (!mode) return;
  const f = necronData(actor);
  const inf = ch(actor,"inf");
  const ordinary = mode === "roll";
  const stay = mode === "death_dephase";
  if (ordinary && (f.phaseAnchor || f.destroyed || actor.system.wounds.critical >= 9)) return ui.notifications.warn("Обычный канал недоступен.");
  if (!ordinary && (inf < 15 || Number(f.degradation)>=100)) {
    await setNecronFlags(actor,{lost:true,destroyed:true,phasePending:false});
    return post(actor, "Окончательная гибель", "<p>Спасение невозможно при Inf ниже 15 или деградации 100.</p>");
  }
  const days = ordinary ? await new Roll("1d5").evaluate() : null;
  const cost = await new Roll(stay ? "1d10+10" : ordinary ? "1d5" : "1d5+5").evaluate();
  const memory = await new Roll(stay ? "1d10" : "1d5").evaluate();
  const next = ordinary ? Math.max(Math.min(inf,10),inf-cost.total) : Math.max(1,inf-cost.total);
  const deg = Math.min(100,Number(f.degradation || 0)+memory.total+Number(!ordinary && inf<=cost.total)*10);
  const raw = actor.system.characteristics.inf;
  const patch = {
    "system.characteristics.inf.base":Number(raw.base ?? inf) + next - inf,
    "flags.warhammer-dbc.necron.degradation":deg,
    "flags.warhammer-dbc.necron.evacuated":!stay,
    "flags.warhammer-dbc.necron.phasePending":false,
    "flags.warhammer-dbc.necron.rebuildDays":days?.total || 0,
    "flags.warhammer-dbc.necron.destroyed":false,
  };
  if (raw.base == null) patch["system.characteristics.inf.total"] = next;
  if (stay) {
    const before = f.beforeFatal;
    patch["system.wounds.value"] = Math.max(1,Number(before?.value || actor.system.wounds.value));
    patch["system.wounds.critical"] = Number(before?.critical || 0);
  } else patch["system.wounds.value"] = 0;
  await actor.update(patch);
  const result = ordinary ? "Сборка в Гробнице, дней " + days.total : stay ? "Бой продолжается" : next >= 50 ? "Перенос в Крипту" : "Глубокий стазис до конца сцены";
  return post(actor,esc(actor.name) + " · " + result,"<p>Inf " + inf + " → " + next + ". Деградация " + deg + "/100.</p>",[days,cost,memory].filter(Boolean));
}

export async function activateCommandProtocol(actor, protocolId) {
  const proto = NECRON_COMMAND_PROTOCOLS.find(p => p.id === protocolId);
  if (!proto) return;
  const f = necronData(actor);
  if (f.protocols?.length && !f.protocols.includes(protocolId)) return ui.notifications.warn("Сначала изучите протокол.");
  const fav = getDynasty(f.dynasty)?.favoriteProtocol === proto.id;
  const choice = await DialogV2().wait({
    window:{title:proto.name},classes:["warhammer-dbc"],rejectClose:false,
    content:"<p>I. "+esc(proto.dir1)+"</p><p>II. "+esc(proto.dir2)+"</p><p>Усиление при двух успехах, за 1 ОВ или при совпадении династии. Радиус 20 м. Для передачи выберите союзные токены.</p>",
    buttons:[{action:"start",label:"Начало боя"},{action:"dir1",label:"Командование +0",default:true},
      ...(!fav ? [{action:"spend",label:"Усилить за 1 ОВ"}] : [])]
  });
  if (!choice) return;
  const points = Number(actor.system.fate?.value || 0);
  if (choice === "spend" && !points) return ui.notifications.warn("Недостаточно ОВ.");
  const thr = skillTotal(actor,"command") + evaluateFatiguePenalty(actor,"fel").penalty;
  const r = choice === "start" ? null : await new Roll("1d100").evaluate();
  const t = r ? evalTest(r.total,thr,testOpts(actor,"fel")) : {success:true,deg:0};
  const enhanced = fav || t.deg >= 2 || choice === "spend";
  const combat = globalThis.game?.combat;
  const scene = actor.system.eliteArchetypes?.some(e=>/^владыка$/i.test(e.name || e));
  const activeProtocol = { id:proto.id,name:proto.name,dir:enhanced ? "dir2":"dir1",roundsLeft:scene ? -1 : 5,
    expires:scene ? null : Number(combat?.round || 0) + 5,leader:actor.uuid || actor.id };
  if (t.success) {
    const patch = {"flags.warhammer-dbc.necron.activeProtocol":activeProtocol};
    if (choice === "spend" && t.deg < 2) patch["system.fate.value"] = points - 1;
    await actor.update(patch);
    const token = actor.getActiveTokens?.()[0];
    const has=re=>actor.items?.some?.(i=>i.system?.equipped!==false && re.test(i.name));
    const relay=has(/Ноосферный Ретранслятор|Ретранслятор Протоколов/i);
    const resonator=/Царский Страж/i.test(actor.system.archetype) && has(/Резонатор/i);
    const lord=scene && has(/Династический Ретранслятор/i);
    const range=Number(f.protocolRange || (lord?45:resonator?40:relay?35:20));
    const grid = globalThis.canvas?.grid;
    for (const target of globalThis.game?.user?.targets || []) {
      const ally = target.actor;
      if (!token || !ally?.isOwner || ally === actor || ally.system.race !== "necron" || target.document.disposition !== token.document.disposition) continue;
      if (grid?.measurePath?.([token.center,target.center])?.distance <= range) await setNecronFlags(ally,{activeProtocol});
    }
  }
  const body = r ? "Командование +0, порог <b>"+thr+"</b>, бросок "+r.total+". " : "Начало боя. ";
  return post(actor,esc(proto.name),body+(t.success ? "<div>"+esc(proto.dir1)+(enhanced ? "<br>"+esc(proto.dir2):"")+"</div>":"Провал трансляции."),r?[r]:[]);
}


/** Трата Очка Вечности (11 действий Гл. I по порогам Inf 0+ / 40+ / 65+). */
export async function openEternitySpendDialog(actor) {
  const inf = ch(actor, "inf");
  const cur = Number(actor.system?.fate?.value) || 0;
  const max = computeMaxEternityPoints(actor);
  const avail = NECRON_ETERNITY_ACTIONS.filter(a => inf >= a.minInf);
  const rows = avail.map(a => `<option value="${a.id}">[${a.cost} ОВ${a.minInf ? `, Inf ${a.minInf}+` : ""}] ${esc(a.name)}</option>`).join("");
  const pick = await DialogV2().prompt({
    window: { title: `Очки Вечности (${cur}/${max})` }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<div class="ncr-dlg">
      <p>Текущий запас: <b>${cur}/${max} ОВ</b> · Влияние: <b>${inf}</b>.</p>
      <div class="ncr-row"><label>Действие Очков Вечности</label><select name="act">${rows}</select></div>
      <div class="ncr-hint">${avail.map(a => `<b>${esc(a.name)}:</b> ${esc(a.desc)}`).join("<br/>")}</div>
    </div>`,
    ok: { label: "Потратить ОВ", callback: (_e, btn) => btn.form?.querySelector('[name="act"]')?.value }
  });
  if (!pick) return;
  const act = avail.find(a => a.id === pick);
  if (!act) return;
  if (cur < act.cost) return ui.notifications.warn(`Недостаточно Очков Вечности (${cur}/${act.cost}).`);
  if (pick.startsWith("death_")) return rollEmergencyPhasing(actor,pick);
  const patch = { "system.fate.value":cur - act.cost };
  if (pick === "forced_reanim") {
    patch["flags.warhammer-dbc.necron.reanimFails"] = 0;
    patch["flags.warhammer-dbc.necron.forcedReanimation"] = true;
  }
  if (pick === "emergency_repair") {
    const wounds = actor.system.wounds;
    const bonus = Math.floor(ch(actor,"t")/10);
    patch["system.wounds.value"] = Math.min(wounds.max, bonus + (wounds.value > 0 ? wounds.value + (await new Roll("1d5").evaluate()).total : 0));
    patch["flags.warhammer-dbc.necron.phasePending"] = false;
  }
  await actor.update(patch);
  await post(actor, `Очки Вечности: ${esc(act.name)}`,
    `<div class="roll-outcome"><span class="roll-success">Потрачено ${act.cost} ОВ (осталось ${Math.max(0, cur - act.cost)}/${max}).</span><div>${esc(act.desc)}</div></div>`);
}

/** Проверка Дисфорака (I +0, с выбором игрока при провале, стр. 25). */
export async function rollDysphorakh(actor) {
  const nf=necronData(actor),deg=Number(nf.degradation)||0;
  if(modifier(actor,"calm"))return post(actor,"Дисфорак","Энграммный стабилизатор подавил приступ.");
  const thr=ch(actor,"int")+evaluateFatiguePenalty(actor,"int").penalty-5*(Math.floor(deg/20)+defectCount(actor,3));
  const r=await new Roll("1d100").evaluate();
  const t=evalTest(r.total,thr,testOpts(actor,"int"));
  const lines=["Порог "+thr+" · бросок "+r.total];
  const rolls=[r];
  if(t.success)lines.push("Фантомное удушье подавлено.");
  else {
    const pick=await DialogV2().wait({window:{title:"Приступ Дисфорака"},rejectClose:false,
      content:NECRON_DYSPHORAKH_RULES.failChoices.map(x=>"<p>"+esc(x.name)+" · "+esc(x.desc)+"</p>").join(""),
      buttons:[{action:"spasm",label:"Спазм",default:true},{action:"reboot",label:"Перезагрузка +1d5"},{action:"attack",label:"Атака"}]});
    if(pick==="spasm"){
      await actor.update({["flags."+SYS+".necron.activeProtocol"]:null});
      await add(actor,"dysphoria","Дисфорак",{all:-15},1);
      lines.push("Спазм на 1 раунд, протокол сброшен.");
    } else if(pick==="reboot"){
      const die=await new Roll("1d5").evaluate();
      rolls.push(die);
      await actor.update({["flags."+SYS+".necron.degradation"]:Math.min(100,deg+die.total)});
      await remove(actor,e=>e.key==="dysphoria");
      lines.push("Перезагрузка · Деградация +"+die.total);
    } else lines.push(pick==="attack"?"Немедленно атакуйте ближайшего живого врага.":"Выбор реакции отложен.");
  }
  await post(actor,"Приступ Дисфорака — "+esc(actor.name),lines.map(esc).join("<br>"),rolls);
}

/** Сдвиг шкалы Проклятия (Вирус Свежевателя / Помрачение Уничтожителя 0–100) или бросок 1d20 Причуды Деградации. */
export async function adjustCurse(actor, key, delta) {
  const f = necronFlags(actor);
  const cur = Number(f[key]) || 0;
  const cap = key === "degradation" ? 100 : 100;
  const next = Math.max(0, Math.min(cap, cur + (Number(delta) || 0)));
  await setNecronFlags(actor, { [key]: next });
}

export async function rollDegradationQuirk(actor) {
  const f = necronFlags(actor);
  const r = await new Roll("1d20").evaluate();
  const q = NECRON_DEGRADATION_QUIRKS[r.total - 1] || NECRON_DEGRADATION_QUIRKS[0];
  const label = q?.name ? `${q.name}: ${q.desc || q.effect || ""}` : String(q);
  const quirks = [...f.quirks, label];
  await setNecronFlags(actor, { quirks });
  await post(actor, `Причуда Деградации Энграмм (1d20 = ${r.total})`,
    `<div class="roll-outcome"><span class="roll-failure">${esc(label)}</span></div>`, [r]);
}

export function currentCurseStage(list, val) {
  let hit = list[0];
  for (const s of list) if (val >= (s.min ?? 0)) hit = s;
  return hit;
}

export function wireProtocolsAndArcana(on, root, actor) {
  root.querySelector(".ncr-dynasty-select")?.addEventListener("change", (ev) => setDynasty(actor, ev.currentTarget.value));
  root.querySelector(".ncr-shell-select")?.addEventListener("change", (ev) => setShellGrade(actor, ev.currentTarget.value));
  root.querySelector(".ncr-flowing-select")?.addEventListener("change", (ev) => setFlowingMode(actor, ev.currentTarget.value));
  on('[data-ncr="living-metal"]', () => rollLivingMetalHeal(actor));
  on('[data-ncr="anti-regen-toggle"]', () => setNecronFlags(actor, { antiRegenLocked: !necronFlags(actor).antiRegenLocked }));
  on('[data-ncr="reanimate"]', () => rollReanimation(actor));
  on('[data-ncr="haywire"]',async ()=>{
    const mod=await DialogV2().prompt({window:{title:"ЭМИ • Квантовое экранирование"},
      content:'<label>Модификатор поля <input type="number" name="mod" value="0" min="-10" max="20"></label><label>Доп. защита <input type="number" name="extra" value="0" min="0" max="5"></label><label><input type="checkbox" name="clear"> Поле рассеялось</label>',
      ok:{label:"Применить",callback:(_e,btn)=>Object.fromEntries(new FormData(btn.form))},rejectClose:false});
    if (!mod) return;
    if (mod.clear) return setNecronFlags(actor,{haywire:0});
    const die=await new Roll("1d10").evaluate();
    const shift=Math.min(5,(actorMachineRating(actor)>=8 ? 4 : 2)+Math.max(0,Number(mod.extra)||0));
    const strength=Math.max(0,die.total+(Number(mod.mod)||0)-shift);
    const row=NECRON_HAYWIRE_TABLE.find(r=>strength>=r.min && strength<=r.max) || NECRON_HAYWIRE_TABLE.at(-1);
    const patch={haywire:strength};
    if (strength>=5) patch.antiRegenLocked=true;
    if (strength>=7) patch.activeProtocol=null;
    if (strength>=11) {
      const changes=[...actor.items].filter(i=>i.type==="techPower" && i.system.sustained && i.system.cryptekCR).map(i=>({_id:i.id,"system.sustained":false}));
      if (changes.length) await actor.updateEmbeddedDocuments("Item",changes);
      const {applyDamageToActor}=await import("../combat/damage.mjs");
      await applyDamageToActor(actor,{rawDamage:(await new Roll("1d5+1").evaluate()).total,weaponName:"ЭМИ",ignoreArmor:true,damageType:"energy"});
    }
    await setNecronFlags(actor,patch);
    return post(actor,esc(row.title),"<p>ЭМИ "+strength+" (1d10 = "+die.total+", защита −"+shift+"). "+esc(row.effect)+"</p>",[die]);
  });
  on('[data-ncr="protocols-list"]',async ()=>{
    const f=necronFlags(actor);
    const list=await DialogV2().prompt({window:{title:"Известные протоколы"},rejectClose:false,
      content:"<p>Стартовый протокол, по одному дополнительно Царскому Стражу и Саутеху. Новые изучаются как таланты I уровня. Опыт учитывайте на листе.</p>"+NECRON_COMMAND_PROTOCOLS.map(p=>'<label class="ncr-row"><input type="checkbox" name="p" value="'+p.id+'" '+(f.protocols.includes(p.id)?"checked":"")+'>'+esc(p.name)+'</label>').join(""),
      ok:{label:"Сохранить",callback:(_e,btn)=>new FormData(btn.form).getAll("p")}});
    if (list?.length) await setNecronFlags(actor,{protocols:list});
  });
  on('[data-ncr="repair"]',async ()=>{
    if (await DialogV2().confirm({window:{title:"Ремонт завершён"},content:"Снять износ от Гаусса и Энтропии со всех восстановленных зон?",rejectClose:false})) await actor.unsetFlag(SYS,"necronScars");
  });
  on('[data-ncr="rebuild"]',async ()=>{
    if (!necronData(actor).evacuated) return;
    if (await DialogV2().confirm({window:{title:"Возврат из стазиса"},content:"Подтвердите завершение сборки. Восстановить корпус и снять стазис?",rejectClose:false}))
      await actor.update({"system.wounds.value":actor.system.wounds.max,"system.wounds.critical":0,"flags.warhammer-dbc.necron.evacuated":false,
        "flags.warhammer-dbc.necron.reanimFails":0,"flags.warhammer-dbc.necron.rebuildDays":0,"flags.warhammer-dbc.necron.phasePending":false});
  });
  on('[data-ncr="phase-evac"]', () => rollEmergencyPhasing(actor));
  on('[data-ncr="proto-cast"]', (d) => activateCommandProtocol(actor, d.id));
  on('[data-ncr="proto-clear"]', () => setNecronFlags(actor, { activeProtocol: null }));
  on('[data-ncr="eternity-spend"]', () => openEternitySpendDialog(actor));
  on('[data-ncr="dysphorakh"]', () => rollDysphorakh(actor));
  on('[data-ncr="curse-delta"]', (d) => adjustCurse(actor, d.k, d.d));
  on('[data-ncr="quirk-roll"]', () => rollDegradationQuirk(actor));
}

export { NECRON_DYNASTIES, NECRON_COMMAND_PROTOCOLS, NECRON_FLAYER_STAGES, NECRON_DESTROYER_STAGES };
