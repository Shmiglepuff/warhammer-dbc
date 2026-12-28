import { modifier as aet,defectCount } from "../constants/necrons/runtime.mjs";
import { release } from "./effects.mjs";
// module/necrons/cryptek-tab.mjs
// ════════════════════════════════════════════════════════════════════════
//  Вкладка «КРИПТЕК» (Liber Aeternum, Гл. IV & VII) — заменяет «ТЕХ» для Некронов-Криптеков.
//   • CR 1–6, Нодальные Заряды (I.b×2 + CR), Буфер Процессов (резервирование),
//     Импульсы Вычисления (CR 2+), Узел-Фокус (−10/+5/+10/+15), 8 Кафедр, Титул Парии,
//     Надзор Триархии, 3-колоночная Перегрузка Матрицы / Парадокс Реальности (1d10),
//     пикер всех 186 техночар + 12 Антитетических Протоколов, Война Кодов и Мастерская Гл. VII.
// ════════════════════════════════════════════════════════════════════════
import { evalTest, testOpts } from "../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { applyChatMode } from "../helpers/utils.mjs";
import { esc } from "../helpers/html.mjs";
import {
  NECRON_SRC, NECRON_TRIARCH_OVERSIGHT,
  computeCryptekCR, computeMaxNodalCharges, computeMaxProcesses, computeMaxCalculationPulses
} from "../constants/necrons/core.mjs";
import {
  CRYPTEK_DISCIPLINES, CRYPTEK_ASCENSION_STEPS, CRYPTEK_FOCUS_LEVELS,
  CRYPTEK_CHAIRS, ALL_CRYPTEK_POWERS, CRYPTEK_ANTITHETICS,
  WAR_OF_CODES_ACTIONS, CRYPTEK_WORKSHOP_RANKS, SZERAS_COUNTERMEASURES,
  isMatrixOverloadRoll, lookupMatrixOverload
} from "../constants/necrons/arcana.mjs";
import { necronCard } from "./console.mjs";

const SYS = "warhammer-dbc";
const DialogV2 = () => foundry.applications.api.DialogV2;

const ch = (a, k, f = "bonus") => Number(a?.system?.characteristics?.[k]?.[f]) || 0;
const post = (actor, title, body, rolls = []) => ChatMessage.create(applyChatMode({
  speaker: ChatMessage.getSpeaker({ actor }),
  rolls,
  sound: rolls.length ? CONFIG.sounds.dice : undefined,
  content: necronCard(title, body)
}));

const DISC_BY_ID = Object.fromEntries(Object.values(CRYPTEK_DISCIPLINES).map(d => [d.id, d]));

function actualCost(item) {
  const s=item?.system || {};
  const flags=item.flags?.[SYS];
  const manual=Array.isArray(flags?.manualFields) ? flags.manualFields.some(k=>["cost","cognitionCost"].includes(k)) : flags?.manualFields;
  if (s.book==="necrons" && Number(s.cost)===1 && !flags?.lockSync && !manual &&
    [...ALL_CRYPTEK_POWERS,...CRYPTEK_ANTITHETICS].some(p=>p.cost===0 && (p.fullName||p.name)===item.name)) return 0;
  return Math.max(0,Number(s.cost ?? s.cognitionCost ?? 1));
}

export function cryptekState(actor) {
  const f = actor?.getFlag?.(SYS, "cryptek") || {};
  const nf = actor?.getFlag?.(SYS, "necron") || {};
  const cr = computeCryptekCR(actor);
  const nodalMax = computeMaxNodalCharges(actor, cr);
  const procMax = computeMaxProcesses(cr);
  const pulsesMax = computeMaxCalculationPulses(actor, cr);
  const rawFocus = String(f.focus || "comm");
  const focus = ({ standard: "comm", good: "comm", master: "best" }[rawFocus]) || rawFocus;
  const focusObj = aet(actor,"focusOff") ? {name:"Сбой фокуса",mod:0} : CRYPTEK_FOCUS_LEVELS.find(x => x.id === focus) || CRYPTEK_FOCUS_LEVELS[1];

  const powers = (actor?.items ? [...actor.items] : [])
    .filter(i => i.type === "techPower" && (i.system?.cryptekCR || i.system?.cryptekTag || DISC_BY_ID[i.system?.discipline] || i.system?.discipline === "antithetic" || i.system?.source === NECRON_SRC || i.getFlag?.(SYS, "cryptekPower")))
    .map(i => {
      const s = i.system || {};
      const disc = String(s.discipline || "general");
      const discObj = DISC_BY_ID[disc];
      const proc = Math.max(0, Number(s.process) || 0);
      const sustained = Boolean(s.sustained && proc > 0);
      return {
        id: i.id,
        name: i.name,
        discipline: disc,
        discName: disc === "antithetic" ? "Антитетика (Запретные)" : (discObj?.name || disc),
        branch: String(s.branch || ""),
        cr: Math.max(1, Number(s.cryptekCR) || 1),
        cost: actualCost(i),
        passive: s.cryptekTag === "axiom" || s.test === "—",
        xp: Number(s.xp) || 0, prereq: s.prereq || "",
        process: proc+Number(sustained && !!i.flags?.[SYS]?.excess),
        canSwitch:!!(sustained && i.flags?.[SYS]?.aeternumCast?.switchable),
        sustained,
        isAntithetic: disc === "antithetic" || s.cryptekTag === "antithetic",
        action: String(s.action || "Полудействие"),
        range: String(s.range || "—"),
        test: String(s.test || "Tech-Use +0"),
        description: String(s.description || s.effect || "")
      };
    });

  const activeProcesses = powers.filter(p => p.sustained).map(p => ({ id: p.id, name: p.name, cost: p.process }));
  const reserved = activeProcesses.reduce((acc, p) => acc + p.cost, 0);
  const procUsed = activeProcesses.length;
  const nodalSpent = Math.max(0, Math.min(nodalMax, Number(f.nodalSpent) || 0));
  const nodalAvail = Math.max(0, nodalMax - reserved - nodalSpent);
  const pulsesSpent = Math.max(0, Math.min(pulsesMax, Number(f.pulsesSpent) || 0));
  const pulsesAvail = Math.max(0, pulsesMax - pulsesSpent);
  const szeras = Array.isArray(f.szeras) ? f.szeras : [];
  const workshopRank = Math.max(1, Math.min(4, Number(f.workshopRank) || 1));

  return {
    brokenFocus:!!aet(actor,"focusOff"),alternative:!!f.alternative, manualArea:!!f.manualArea, bonusCR:aet(actor,"cr"),
    cr,
    nodalMax, nodalSpent, nodalAvail,
    procMax, procUsed, reserved, activeProcesses,
    pulsesMax, pulsesSpent, pulsesAvail,
    focus, focusObj,
    chair: String(f.chair || "none"),
    oversight: Math.max(0, Math.min(3, Number(nf.triarchOversight ?? f.oversight) || 0)),
    inTomb: Boolean(f.inTomb),
    forcing: Boolean(f.forcing), forceTwo: Boolean(f.forceTwo),
    conclaveSync: Boolean(f.conclaveSync), twoAssistants: Boolean(f.twoAssistants),
    atNode: Boolean(f.atNode), swapSkill: Boolean(f.swapSkill),
    pariahTitle: Boolean(f.pariahTitle),
    hierotekRelay: Boolean(f.hierotekRelay),
    livingMetal: Math.max(0, Number(nf.livingMetal ?? f.livingMetal) || 0),
    workshopRank,
    szeras,
    powers
  };
}

function cryptekSkill(actor, test = "", swap = false) {
  const skill = actor?.system?.skills || {};
  const g = actor?.system?.groupSkills || {};
  const lore = [...(g.scholasticLore || []), ...(g.forbiddenLore || []), ...(g.trade || [])];
  const find = re => Number(lore.find(s => re.test(String(s.specialty || s.name || "")))?.total || 0);
  const tu = { total: Number(skill.techUse?.total || 0), label: "Tech-Use (I)" };
  const ca = { total: find(/криптек|cryptek/i), label: "Искусства Криптеков" };
  const best = (a,b) => a.total >= b.total ? a : b;
  if (!test) return best(tu, ca);
  if (/Astromancy/i.test(test)) return best(tu,{total:find(/астромант|astromancy/i),label:"Astromancy"});
  if (/\/ Logic/i.test(test)) return best(tu,{total:Number(skill.logic?.total || 0),label:"Logic"});
  if (/Medicae \//i.test(test)) return best(ca,{total:Number(skill.medicae?.total || 0),label:"Medicae"});
  if (/^FL /i.test(test)) return {total:find(/к.?тан|c.?tan/i),label:"Forbidden Lore (C'tan)"};
  if (/Tech.Use.*\/.*Cryptek Arts/i.test(test)) return best(tu,ca);
  const usesCa = /^Cryptek Arts/i.test(test);
  const chosen = usesCa !== swap ? ca : tu;
  return swap ? {total:chosen.total - 10,label:chosen.label + " (замена −10)"} : chosen;
}

// Liber Aeternum 104–105, 144. Базовый CR отвечает за доступ, эффективный — за тест.
export function cryptekModifiers(st) {
  const forcing = st.forcing ? (st.forceTwo ? 2 : 1) : 0;
  const assistants = st.conclaveSync ? (st.twoAssistants ? 2 : 1) : 0;
  const steps = Math.min(2, forcing + Number(st.inTomb) + Number(assistants === 2) + (st.bonusCR||0));
  const rank = Math.min(6, st.cr + steps);
  const mod = 10 * (Number(st.inTomb) + assistants) + Math.max(0, st.cr + steps - 6) * 5;
  return { rank, mod, forcing };
}

export function buildCryptekTabContext(actor) {
  const st = cryptekState(actor);
  const sk = cryptekSkill(actor);
  const { rank, mod: condMod } = cryptekModifiers(st);
  const crBonus = rank * 3;
  const castThreshold = sk.total + crBonus + st.focusObj.mod + condMod;
  const stepObj = CRYPTEK_ASCENSION_STEPS.find(s => s.cr === st.cr) || CRYPTEK_ASCENSION_STEPS[0];

  const nodalPips = [];
  for (let i = 0; i < st.nodalMax; i++) {
    if (i < st.nodalAvail) nodalPips.push({ state: "avail", tip: "Свободный Нодальный Заряд" });
    else if (i < st.nodalAvail + st.reserved) nodalPips.push({ state: "reserved", tip: "Зарезервирован активным Процессом" });
    else nodalPips.push({ state: "spent", tip: "Потраченный Нодальный Заряд" });
  }
  const pulsePips = Array.from({ length: st.pulsesMax }, (_, i) => ({
    state: i < st.pulsesAvail ? "pulse" : "spent"
  }));

  const discCounts = new Map();
  for (const p of st.powers) discCounts.set(p.discipline, (discCounts.get(p.discipline) || 0) + 1);
  const discFilters = [...discCounts.entries()].map(([id, count]) => ({
    id,
    short: id === "antithetic" ? "Антитетика" : (DISC_BY_ID[id]?.name?.split(" ")[0] || id),
    count
  }));

  const activeChair = st.cr >= 2 && st.chair !== "none"
    ? CRYPTEK_CHAIRS.find(c => c.id === st.chair) || null
    : null;
  const szerasMax = st.cr >= 3 ? Math.ceil(st.cr / 2) : 0;

  return {
    ...st,
    crTitle: stepObj?.title || `CR ${st.cr}`,
    crBonus,
    skillLabel: sk.label,
    castThreshold,
    focusModStr: st.focusObj.mod ? `${st.focusObj.mod > 0 ? "+" : ""}${st.focusObj.mod}` : "",
    nodalRegen: st.atNode ? st.nodalMax : st.cr * 2,
    nodalPips,
    pulsePips,
    activeChair,
    focusOptions: CRYPTEK_FOCUS_LEVELS.map(f => ({ ...f, selected: f.id === st.focus })),
    chairOptions: CRYPTEK_CHAIRS.map(c => ({ ...c, selected: c.id === st.chair })),
    oversightOptions: NECRON_TRIARCH_OVERSIGHT.map(o => ({ ...o, selected: o.level === st.oversight })),
    discFilters,
    warOfCodes: WAR_OF_CODES_ACTIONS,
    workshopRanks: CRYPTEK_WORKSHOP_RANKS.map(r => ({ ...r, selected: r.rank === st.workshopRank })),
    szerasCount: st.szeras.length,
    szerasMax,
    szerasList: SZERAS_COUNTERMEASURES.map(s => ({ ...s, active: st.szeras.includes(s.id) }))
  };
}

const setFlag = (actor, patch) => {
  const upd = {};
  for (const [k, v] of Object.entries(patch)) upd[`flags.${SYS}.cryptek.${k}`] = v;
  return actor.update(upd);
};

async function rollOverload(actor, colOverride = null) {
  const st = cryptekState(actor);
  const { rank } = cryptekModifiers(st);
  const col = colOverride || (rank >= 6 ? "paradox" : (st.forcing || rank >= 4 ? "high" : "minor"));
  const r = await new Roll("1d10").evaluate();
  const entry = lookupMatrixOverload(r.total, col);
  const colLabel = col === "paradox" ? "Парадокс Реальности (Крупн.)" : (col === "high" ? "Перегрузка Матрицы (Средн.)" : "Локальный Сбой (Мал.)");
  await post(actor, `Перегрузка Матрицы · ${colLabel}`,
    `<div class="roll-threshold">1d10: <b>${r.total}</b> · Колонка: <b>${esc(colLabel)}</b></div>
     <div class="roll-outcome"><span class="roll-failure">${esc(entry?.title || entry?.name || "Сбой")}:</span> ${esc(entry?.effect || entry?.text || "")}</div>`, [r]);
  if(entry&&actor.isOwner&&await DialogV2().confirm({window:{title:entry.name},content:"Применить последствия к персонажу и целям в радиусе?",rejectClose:false})){
    const lines=await (await import("./matrix-events.mjs")).overflow(actor,entry,rank);
    await post(actor,entry.name,"Последствия применены. "+esc(lines.join(" · ")));
  }
}

const casting = new WeakSet();
export async function castCryptekPower(actor, itemId) {
  if (casting.has(actor)) return;
  casting.add(actor);
  try { return await resolveCryptekPower(actor, itemId); }
  finally { casting.delete(actor); }
}

async function resolveCryptekPower(actor, itemId) {
  const item = actor.items.get(itemId);
  if (!item) return;
  const st = cryptekState(actor);
  const s = item.system || {};
  if (Number(s.cryptekCR || 1) > st.cr) return ui.notifications.warn("Недостаточен базовый ранг CR.");
  if (s.cryptekTag === "axiom" || s.test === "—") return ui.notifications.info("Пассивная аксиома не требует активации.");
  const combined=s.cryptekTag==="antithetic" && / [＋+] [A-Za-z]/.test(s.test || "");
  const h=actor.flags?.[SYS]?.necron?.haywire || 0;
  if(aet(actor,"matrixLock"))return ui.notifications.warn("Перегрев Контура блокирует применение.");
  if (h>=7) return ui.notifications.warn("Криптекология заблокирована полем Haywire.");
  const { rank, mod, forcing } = cryptekModifiers(st);
  const rawCost = actualCost(item);
  const free = globalThis.game?.ready && await (await import("./passives.mjs")).freeStep(actor,item);
  const effCost = free ? 0 : Math.max(rawCost > 0 ? 1 : 0, rawCost + forcing + defectCount(actor,2) + Number(h>=5) - Number(st.inTomb && rawCost > 0));
  const carapace=/Неразрушимый Панцирь/i.test(item.name);
  const reflex=carapace && await DialogV2().confirm({window:{title:"Неразрушимый Панцирь"},content:"Активировать Рефлекс-Всплеск на следующее попадание по выбранной цели? Для поддержания Теоремы Бастиона выберите «Нет».",rejectClose:false});
  const focus=reflex ? [...(game.user.targets||[])][0]?.actor || actor : actor;
  if (reflex && !focus.isOwner) return ui.notifications.warn("Применить Рефлекс к этой цели может её владелец или ведущий.");
  const proc = reflex ? 0 : Math.max(0, Number(s.process) || 0);
  if (proc && s.sustained) return ui.notifications.warn("Процесс уже активен.");
  if (st.nodalAvail < effCost + proc) return ui.notifications.warn("Недостаточно зарядов на применение и резерв.");
  if (proc && st.procUsed >= st.procMax) return ui.notifications.warn("Достигнут лимит процессов.");
  let prepared,engine;
  if (!reflex && globalThis.game?.ready && actor.uuid) {
    engine=await import("./power-engine.mjs");
    try { prepared=await engine.preparePower(actor,item,rank); }
    catch (e) {return ui.notifications.warn(e.message);}
  }
  const sk = cryptekSkill(actor, s.test || "Tech-Use +0", st.swapSkill);
  if(combined) {
    const trade=actor.system.groupSkills?.trade?.find(v=>/техномат|technomat|некродерм/i.test(v.specialty||""));
    const steps=String(s.test).split(/ [＋+] /).map(key=>/Medicae/i.test(key)?Number(actor.system.skills?.medicae?.total||0):/Trade/i.test(key)?Number(trade?.total||0):cryptekSkill(actor,key).total);
    if(steps.some(v=>!v))return ui.notifications.warn("Для связки необходимы все навыки из карточки.");
    sk.total=Math.min(...steps);sk.label=s.test;
  }
  const m = String(s.test || "").replace(/[−–‐]/g,"-").match(/([+-]\s*\d+)/);
  const powerMod = m ? Number(m[1].replace(/\s+/g,"")) : 0;
  const fatPen = evaluateFatiguePenalty(actor, "int").penalty;
  const thr = sk.total + rank * 3 + st.focusObj.mod + powerMod + mod + fatPen - (h>=3 ? 10 : 0);
  const opts = testOpts(actor, "int");
  const r = await new Roll("1d100").evaluate();
  if(/ vs /i.test(s.test||""))opts.unnatural=Math.min(4,Number(opts.unnatural)||0);
  const t = evalTest(r.total, thr, opts);
  const overloadCol = isMatrixOverloadRoll(r.total, { defect:5*defectCount(actor,4), forcing: !!forcing, cr: rank, isAntithetic: s.discipline === "antithetic" });
  let event;
  let fizzled = false;
  let overloadHtml = "";
  const rolls = [r];
  if (overloadCol) {
    const ovRoll = await new Roll("1d10").evaluate();
    rolls.push(ovRoll);
    const colKey = typeof overloadCol === "string" ? overloadCol : (st.forcing ? "severe" : "minor");
    const entry = lookupMatrixOverload(ovRoll.total, colKey);
    event=entry;
    fizzled = !!entry?.fizzle;
    overloadHtml = `<div class="roll-outcome"><span class="roll-failure">⚡ ПЕРЕГРУЗКА МАТРИЦЫ (1d10 = ${ovRoll.total}): ${esc(entry?.title || entry?.name || "Сбой")}</span> — ${esc(entry?.effect || entry?.text || "")}</div>`;
  }
  if (proc && t.success && !fizzled) {
    const info=prepared?{c:rank,deg:t.deg,alt:prepared.alt,center:prepared.center?.id||null,targets:prepared.eligible.map(a=>a.uuid),
      switchable:["general_1","general_9","technomancy_3","chronomancy_1","chronomancy_13","psychomancy_1","noctilith_1"].includes(prepared.p.id)}:null;
    await item.update({"system.sustained":true,...(info?{["flags."+SYS+".aeternumCast"]:info}:{})});
  }
  try {
    await setFlag(actor, { nodalSpent: st.nodalSpent + effCost, forcing: false,...(!st.nodalSpent&&effCost&&globalThis.game?.time?{regenSince:game.time.worldTime}:{}) });
    if(free)await (await import("./effects.mjs")).add(actor,"freeStep","Бесплатный Фазовый Шаг",{});
  } catch (error) {
    if (proc && t.success && !fizzled) await item.update({ "system.sustained": false });
    throw error;
  }

  if (reflex && t.success && !fizzled) await focus.update({"flags.warhammer-dbc.necron.reflexCarapace":true});
  let result=[];
  if(event&&globalThis.game?.ready&&actor.isOwner)result.push(...await (await import("./matrix-events.mjs")).overflow(actor,event,rank,prepared,item));
  if (prepared && t.success && !fizzled && (prepared.eligible.length||prepared.allowEmpty) && (!proc||item.system.sustained)) {
    try {result.push(...await engine.executePower(actor,item,prepared,t.deg));}
    catch(e){console.error("Liber Aeternum",e);result=["Активация оплачена. Ошибка эффекта · "+e.message];}
  }
  await post(actor, `Техночара: ${esc(item.name)}`,
    `<div class="roll-threshold">${esc(sk.label)} (CR ${rank} · +${rank * 3}, фокус ${st.focusObj.mod}, сила ${powerMod}, условия ${mod + fatPen}): порог <b>${thr}</b>, бросок <b>${r.total}</b></div>
     <div class="roll-damage-meta">${esc(s.action || "")} · ${esc(s.range || "")} · ◈ ${effCost}${proc ? ` · Проц. ${proc}` : ""}${st.hierotekRelay ? " · Иеротек-реле (+30 м)" : ""}</div>
     <div class="roll-outcome">${t.success && !fizzled
      ? `<span class="roll-success">Техночара проявлена (${t.deg} ст.)!</span><div>${esc(s.description || s.effect || "")}</div>`
      : `<span class="roll-failure">Провал активации (${t.deg} ст.). Потрачено ${effCost}◈.</span>`}</div>${overloadHtml}<div>${result.map(line=>esc(String(line))).join("<br>")}</div>`,
    rolls);
  return true;
}

async function openCryptekPowerPicker(actor) {
  const all = [...ALL_CRYPTEK_POWERS, ...CRYPTEK_ANTITHETICS];
  const st = cryptekState(actor);
  const owned = new Set(st.powers.map(p => p.name.toLowerCase()));
  const discOpts = [
    `<option value="all">Все дисциплины (${all.length})</option>`,
    ...Object.values(CRYPTEK_DISCIPLINES).filter(d => d.id !== "antithetic").map(d => `<option value="${d.id}">${esc(d.code)}. ${esc(d.name)} (${d.count})</option>`),
    `<option value="antithetic">Запретные: Антитетические Протоколы (${CRYPTEK_ANTITHETICS.length})</option>`
  ].join("");

  const renderRows = (q, disc, maxCr) => all
    .filter(p => (disc === "all" || p.discipline === disc) && p.cr <= maxCr && (!q || `${p.name} ${p.en} ${p.branch} ${p.description}`.toLowerCase().includes(q)))
    .slice(0, 60)
    .map(p => {
      const has = owned.has(p.fullName.toLowerCase()) || owned.has(p.name.toLowerCase());
      return `<div class="crp-power-row ${p.discipline === "antithetic" ? "is-antithetic" : ""}">
        <div class="crp-power-top">
          <div class="crp-power-title">
            <b>${esc(p.name)}</b>
            <span class="crp-badge">CR ${p.cr}</span>
            <span class="crp-badge">◈ ${p.cost}</span>
            ${p.process ? `<span class="crp-badge is-proc">Проц. ${p.process}</span>` : ""}
            <span class="ncr-meta">${p.xp} XP</span>
          </div>
          <button type="button" class="ncr-btn ncr-btn-sm" data-pick-id="${p.id}" ${has ? "disabled" : ""}>${has ? "Изучено ✓" : "+ Добавить"}</button>
        </div>
        <div class="crp-power-meta">${esc(p.branch || "")} · ${esc(p.action)} · ${esc(p.range)} · ${esc(p.test)}</div>
        <p class="crp-power-desc">${esc(p.description)}</p>
      </div>`;
    }).join("") || `<p class="ncr-hint">Ничего не найдено по фильтру.</p>`;

  const dlg = new (DialogV2())({
    window: { title: `Архив Криптекологии · Liber Aeternum (CR ${st.cr})`, icon: "fa-solid fa-atom" },
    classes: ["warhammer-dbc"],
    position: { width: 760 },
    content: `<div class="crp-picker">
      <div class="crp-picker-tools">
        <input type="text" data-pk-q placeholder="Поиск техночары по названию или эффекту..."/>
        <select data-pk-disc>${discOpts}</select>
        <select data-pk-cr>
          <option value="6">До CR 6 (все)</option>
          <option value="${st.cr}" selected>До моего CR (${st.cr})</option>
        </select>
      </div>
      <div class="crp-picker-list">${renderRows("", "all", st.cr)}</div>
    </div>`,
    buttons: [{ action: "close", label: "Закрыть" }]
  });
  await dlg.render(true);
  const el = dlg.element;
  if (!el) return;
  const qEl = el.querySelector("[data-pk-q]");
  const dEl = el.querySelector("[data-pk-disc]");
  const cEl = el.querySelector("[data-pk-cr]");
  const listEl = el.querySelector(".crp-picker-list");

  const bindBtns = () => {
    listEl.querySelectorAll("[data-pick-id]").forEach(btn => btn.addEventListener("click", async () => {
      const p = all.find(x => x.id === btn.dataset.pickId);
      if (!p) return;
      if (p.cr > computeCryptekCR(actor)) return ui.notifications.warn("Недостаточен базовый ранг CR.");
      btn.disabled = true;
      btn.textContent = "Добавлено ✓";
      owned.add(p.fullName.toLowerCase());
      await actor.createEmbeddedDocuments("Item", [{
        name: p.fullName,
        type: "techPower",
        img: "systems/warhammer-dbc/assets/necron-icons/ic-arcana.webp",
        flags: { [SYS]: { cryptekPower: p.id } },
        system: {
          book: "necrons", source: NECRON_SRC,
          discipline: p.discipline,
          branch: p.branch,
          action: p.action,
          range: p.range,
          cost: Number(p.cost ?? 1),
          cognitionCost: Number(p.cost ?? 1),
          process: Number(p.process) || 0,
          cryptekCR: p.cr,
          cryptekTag: p.tag,
          test: p.test,
          xp: p.xp,
          prereq: p.prereq,
          description: p.description,
          effect: p.description
        }
      }]);
      ui.notifications.info(`Техночара «${p.name}» добавлена в Конклав.`);
    }));
  };

  const refresh = () => {
    listEl.innerHTML = renderRows((qEl.value || "").trim().toLowerCase(), dEl.value, Number(cEl.value) || 6);
    bindBtns();
  };
  qEl?.addEventListener("input", refresh);
  dEl?.addEventListener("change", refresh);
  cEl?.addEventListener("change", refresh);
  bindBtns();
}

export function bindCryptekTabListeners(sheet, html) {
  const root = html?.[0] ?? html;
  const tab = root?.matches?.(".crp-tab") ? root : root?.querySelector?.(".crp-tab");
  if (!tab || tab.dataset.crpBound) return;
  tab.dataset.crpBound = "1";
  const actor = sheet.actor;
  const editable = Boolean(sheet.isEditable);

  // Фильтр дисциплин (доступен и наблюдателям)
  tab.querySelectorAll("[data-crp-disc]").forEach(btn => btn.addEventListener("click", () => {
    const pick = btn.dataset.crpDisc;
    tab.querySelectorAll("[data-crp-disc]").forEach(b => b.classList.toggle("is-active", b === btn));
    tab.querySelectorAll("[data-crp-disc-item]").forEach(row => {
      row.style.display = (pick === "all" || row.dataset.crpDiscItem === pick) ? "" : "none";
    });
  }));

  tab.querySelector('[data-crp="open-codex"]')?.addEventListener("click", () => {
    import("./guide.mjs").then(m => m.openNecronCodex({ actor, section: "arcana" }));
  });

  tab.querySelectorAll('[data-crp="power-chat"]').forEach(btn => btn.addEventListener("click", async () => {
    const item = actor.items.get(btn.dataset.itemId);
    if (!item) return;
    const s = item.system || {};
    await post(actor, `Техночара: ${esc(item.name)}`,
      `<div class="roll-damage-meta">CR ${s.cryptekCR || 1} · ◈ ${actualCost(item)}${s.process ? ` · Проц. ${s.process}` : ""} · ${esc(s.action || "")} · ${esc(s.range || "")}</div>
       <div>${esc(s.description || s.effect || "")}</div>`);
  }));

  if (!editable) return;

  const on = (sel, fn) => tab.querySelectorAll(sel).forEach(el => el.addEventListener("click", async ev => {
    ev.preventDefault();
    if (el.disabled || el.dataset.busy === "1") return;
    el.dataset.busy = "1";
    try { await fn(el.dataset, el); } finally { delete el.dataset.busy; }
  }));

  on('[data-crp="cr-delta"]', async d => {
    const cur = computeCryptekCR(actor);
    const next = Math.max(1, Math.min(6, cur + (Number(d.d) || 0)));
    await actor.update({ [`flags.${SYS}.cryptek.cr`]: next, [`flags.${SYS}.necron.cr`]: next });
  });

  on('[data-crp="nodal-delta"]', async d => {
    const st = cryptekState(actor);
    const delta = Number(d.d) || 0;
    const nextSpent = Math.max(0, Math.min(st.nodalMax - st.reserved, st.nodalSpent - delta));
    await setFlag(actor, { nodalSpent: nextSpent });
  });

  on('[data-crp="nodal-regen"]', async () => {
    const st = cryptekState(actor);
    const gain = st.atNode ? st.nodalMax : 2 * st.cr;
    const nextSpent = Math.max(0, st.nodalSpent - gain);
    await setFlag(actor, { nodalSpent: nextSpent });
    ui.notifications.info(`${actor.name}: Нодальные Заряды восстановлены (${st.nodalMax - st.reserved - nextSpent}/${st.nodalMax}).`);
  });

  on('[data-crp="pulse-delta"]', async d => {
    const st = cryptekState(actor);
    const nextSpent = Math.max(0, Math.min(st.pulsesMax, st.pulsesSpent - (Number(d.d) || 0)));
    await setFlag(actor, { pulsesSpent: nextSpent });
  });

  on('[data-crp="pulse-reset"]', () => setFlag(actor, { pulsesSpent: 0 }));

  on('[data-crp="calibrate"]', async()=> (await import("./matrix-events.mjs")).calibrate(actor));
  on('[data-crp="switch"]', async d=> (await import("./matrix-events.mjs")).changeMode(actor,actor.items.get(d.itemId)));
  on('[data-crp="proc-stop"]', async d => {
    const item = actor.items.get(d.itemId);
    if (item) {await item.update({ "system.sustained": false });await release(item);}
  });

  on('[data-crp="proc-toggle"]', async d => {
    const item = actor.items.get(d.itemId);
    if (!item) return;
    if (!item.system?.sustained) return castCryptekPower(actor, d.itemId);
    await item.update({ "system.sustained": false });await release(item);
  });

  on('[data-crp="power-cast"]', d => castCryptekPower(actor, d.itemId));
  on('[data-crp="add-power"]', () => openCryptekPowerPicker(actor));
  on('[data-crp="overload-roll"]', () => rollOverload(actor));

  on('[data-crp="woc-roll"]', async d => {
    const act = WAR_OF_CODES_ACTIONS.find(x => x.id === d.id);
    if (!act) return;
    const st = cryptekState(actor);
    const sk = cryptekSkill(actor);
    const thr = sk.total + st.cr * 3 + evaluateFatiguePenalty(actor, "int").penalty;
    const r = await new Roll("1d100").evaluate();
    const t = evalTest(r.total, thr, testOpts(actor, "int"));
    await post(actor, `Война Кодов: ${esc(act.name)}`,
      `<div class="roll-threshold">${esc(sk.label)} +${st.cr * 3} (CR ${st.cr}): порог <b>${thr}</b>, бросок <b>${r.total}</b> — ${t.success ? `<span class="roll-success">успех ${t.deg} ст.</span>` : `<span class="roll-failure">провал ${t.deg} ст.</span>`}</div>
       <div class="roll-damage-meta">Атакующий: ${esc(act.attacker)} · Защита: ${esc(act.defender)}</div>
       <div>${esc(act.outcome)}</div>`, [r]);
  });

  on('[data-crp="lm-delta"]', async d => {
    const st = cryptekState(actor);
    const next = Math.max(0, st.livingMetal + (Number(d.d) || 0));
    await actor.update({ [`flags.${SYS}.necron.livingMetal`]: next, [`flags.${SYS}.cryptek.livingMetal`]: next });
  });

  on('[data-crp="szeras-toggle"]', async d => {
    const st = cryptekState(actor);
    const max = st.cr >= 3 ? Math.ceil(st.cr / 2) : 0;
    const set = new Set(st.szeras);
    if (set.has(d.id)) set.delete(d.id);
    else {
      if (max <= 0) return ui.notifications.warn("Школа Сераса открывается с CR 3+.");
      if (set.size >= max) return ui.notifications.warn(`Достигнут лимит Доктрин Сераса (${max} для CR ${st.cr}).`);
      set.add(d.id);
    }
    await setFlag(actor, { szeras: [...set] });
  });

  tab.querySelectorAll("[data-crp-sel]").forEach(sel => sel.addEventListener("change", async () => {
    const key = sel.dataset.crpSel;
    if (key === "oversight") {
      const lv = Number(sel.value) || 0;
      return actor.update({ [`flags.${SYS}.necron.triarchOversight`]: lv, [`flags.${SYS}.cryptek.oversight`]: lv });
    }
    if (key === "workshopRank") return setFlag(actor, { workshopRank: Number(sel.value) || 1 });
    await setFlag(actor, { [key]: sel.value });
  }));

  tab.querySelectorAll("[data-crp-chk]").forEach(chk => chk.addEventListener("change", async () => {
    await setFlag(actor, { [chk.dataset.crpChk]: Boolean(chk.checked) });
  }));
}
