// One console, shared by creation, the character sheet and the historical macro.
import { esc, NS } from "../helpers/html.mjs";
import { SV_BASES } from "./servitor-bases.mjs";
import { SERVITOR_REFLASH_CATALOG as catalog, getServitorVariant, resolveServitorVariants } from "../constants/mechanicum-servitors.mjs";
import { chassis, checkSelection, programOf, previewProgram, writeProgram, registerRetinue, runtimeSetting, minionSetup } from "./servitor-program.mjs";
import { canOperateOn, surgeryPlan, operateServitor } from "./servitor-surgery.mjs";
import { SERVITOR_PROFILE_TYPES, renderServitorChoices, readServitorPlate, isServitorPlate, recordServitorPlate, checkServitorOperator } from "./servitor-choices.mjs";

const button = (action, label, icon, disabled=false, extra="") => `<button type="button" class="cg-raw sv-btn" data-sv-action="${action}" ${extra} ${disabled?"disabled":""}><i class="fa-solid fa-${icon}" aria-hidden="true"></i>${esc(label)}</button>`;
const options = (rows, selected) => rows.map(([v,label])=>`<option value="${esc(v)}" ${v===selected?"selected":""}>${esc(label)}</option>`).join("");
const select = (field, label, rows, selected) => `<label><span>${esc(label)}</span><select data-sv-field="${field}">${options(rows,selected)}</select></label>`;
const toggle = (field, label, checked) => `<label class="sv-check"><input type="checkbox" data-sv-field="${field}" ${checked?"checked":""}><span>${esc(label)}</span></label>`;
const tip = (t, warn=false) => `<p class="sv-tip ${warn?"sv-warn":""}">${esc(t)}</p>`;
const signed = n => Number(n)>0 ? "+"+n : String(n || 0);
const names = ids => ids.map(id=>getServitorVariant(id)?.name || id).join(" + ");
const locked = (d,id) => d.mode==="reflash" && !getServitorVariant(id)?.reflashable;
const profiles = base => catalog.filter(v=>v.base===base);
const people = (skip, test=()=>true) => [...game.actors].filter(a=>a.isOwner && a!==skip && a.type==="character" &&
  !a.statuses?.has("dead") && test(a)).sort((a,b)=>a.name.localeCompare(b.name,"ru")).map(a=>[a.id,a.name+(a.folder ? " · "+a.folder.name : "")]);
const rare = (v,base) => v?.raritySet!=null ? "R "+v.raritySet : base!=null ? "R "+(base+Number(v?.rarityDelta || 0)) : "R "+signed(v?.rarityDelta);
function compact(text) { return String(text??"").replace(/^Класс /,"").replace(/ Сервитор$/,""); }

// Use the same pictograms as the character sheet and the abilities codex.
const modelIcons = {
  armed:"robot-helmet", labor:"mechanical-arm", archivid:"book-pile", obliviate:"death-skull",
  raptor:"wing-cloak", mastiff:"wolf-head", skull:"cyber-eye", cherub:"angel-wings",
  schismatical:"daemon-skull", redemption:"crossed-chains", techmite:"circuitry"
};
const programIcons = {
  "armed-pugnis":"mailed-fist", "armed-jupiter":"artillery-shell", "armed-incendio":"flamethrower",
  "armed-clipeus":"riot-shield", "armed-spatha":"sword-brandish", "armed-velox":"checked-shield",
  "armed-arco-eviscerator":"chainsaw", "armed-warden":"autogun", "armed-killer":"crossed-swords",
  "armed-evac":"crossed-chains", "armed-karkinos":"robot-golem", "armed-ravager":"grenade",
  "armed-psyker":"third-eye", "armed-clade-breacher":"broken-wall", "armed-clade-autoproxy":"circuitry",
  "armed-clade-technomedic":"medical-pack", "armed-deathmask":"death-skull", "armed-tractoris":"bullseye",
  "armed-herakles":"brain", "armed-x":"armor-upgrade", "armed-jotunn":"battle-axe",
  "armed-kataphron-breacher":"battle-tank", "armed-kataphron-destroyer":"laser-gun",
  "labor-loaded":"book-pile", "labor-monotask":"mechanical-arm", "labor-heavy-repair":"cog",
  "labor-hunter":"crosshair", "labor-macro":"robot-golem", "labor-munitorum-guard":"watchtower",
  "labor-munitorum-runner":"boot-prints", "labor-navigator":"compass", "labor-imp":"cargo-crate",
  "labor-janus":"brain"
};
const glyph = name => `<i class="wh-gi gi-${esc(name)}" aria-hidden="true"></i>`;
const iconOf = v => programIcons[v.id] || modelIcons[v.base] || "processor";
function splitTitle(text) {
  const [name, detail] = text.split(/ \((?=[^()]+\)$)/);
  return [name,detail?.slice(0,-1)];
}
function caption(icon,title,state,action="") {
  const [name,detail] = splitTitle(title);
  return `<div class="sv-caption"><span class="sv-crest">${glyph(icon)}</span>
    <div><small>${esc([detail,state].filter(Boolean).join(" · "))}</small><h3>${esc(name)}</h3></div>${action}</div>`;
}

function programRow(d,v) {
  const included=d.ids.includes(v.id), installed=d.current.ids.includes(v.id), fixed=locked(d,v.id);
  const [name, detail] = splitTitle(compact(v.name));
  const state=[installed && "Установлено", included && "В комплекте", fixed && "Только при создании"].filter(Boolean).join(" · ");
  const price = v.raritySet!=null ? "Итоговая редкость" : "Изменение редкости";
  return `<button type="button" class="cg-raw ${included?"sv-in":""}" data-sv-focus="${esc(v.id)}"
    aria-pressed="${v.id===d.focus}" title="${esc([v.name,state].filter(Boolean).join(" · "))}">
    <span class="sv-seal">${glyph(iconOf(v))}</span>
    <span class="sv-name">${esc(name)}${detail?` <em>${esc(detail)}</em>`:""}</span>
    ${fixed?'<i class="fa-solid fa-lock" aria-label="Только при создании"></i>':""}
    ${included?'<i class="fa-solid fa-check" aria-label="В комплекте"></i>':installed?'<i class="fa-solid fa-minus" aria-label="Будет снято"></i>':""}
    <small title="${price}">${rare(v)}</small></button>`;
}

function describe(v) {
  if (!v) return "";
  const stats = [
    ...Object.entries(v.setChars || {}).map(([k,n])=>k.toUpperCase()+" "+n),
    ...Object.entries(v.addChars || {}).map(([k,n])=>k.toUpperCase()+" "+signed(n)),
    v.setWounds!=null && "Раны "+v.setWounds, v.setMachine!=null && "Машина "+v.setMachine,
    v.setSize!=null && "Размер "+v.setSize, v.addAp && "Броня "+signed(v.addAp)
  ].filter(Boolean);
  const kit = [...(v.addEquipment || []).map(x=>x.name),...(v.addWeapons || [])].filter(Boolean);
  const counts = new Map();
  for (const k of kit) counts.set(k,(counts.get(k)||0)+1);
  return `${stats.length?`<div class="sv-spec">${stats.map(s=>`<b>${esc(s)}</b>`).join("")}</div>`:""}
    ${v.notes?`<p>${esc(v.summary || v.notes)}</p>`:""}
    ${v.id==="labor-loaded"?`<details class="sv-profiles"><summary>Профили и редкость</summary>
      ${SERVITOR_PROFILE_TYPES.map(([,label,rarity])=>`<div>${esc(label)} <b>R +${rarity}</b></div>`).join("")}
    </details>`:""}
    ${kit.length ? tip("Снаряжение · "+[...counts].map(([n,count])=>(count>1?count+"× ":"")+n.split(" / ").at(-1)).join(", ")) : ""}`;
}

function history(d) {
  const values = d.current.history || [];
  const flags = d.actor?.flags?.[NS];
  const enc = d.actor?.system?.encumbrance;
  return `${d.current.legacy?tip("Прошивка старого образца. При замене будут сохранены изменения, происхождение которых установить нельзя.",true):""}
    ${(flags?.servitor?.warnings || []).map(w=>tip(w,true)).join("")}
    ${enc?.lift!=null&&enc?.push!=null?tip(`Подъём ${enc.lift} кг · толчок ${enc.push} кг`):""}
    ${values.length ? `<details class="sv-log"><summary>Журнал когитатора · ${values.length}</summary>${values.map(h=>
      `<p><b>${esc(h.label)}</b><br>${esc([h.date,h.mode==="reflash"?"1 смена":"",h.operatorName,h.plateName].filter(Boolean).join(" · "))}</p>`).join("")}</details>`:""}`;
}

function operatorControls(d) {
  const rows = [["","Выбрать персонажа…"], ...people(d.actor,a=>a !== d.patient)];
  const plates = [...(d.operator?.items ?? [])].filter(isServitorPlate);
  return `<div class="sv-access">
    ${select("operatorId",d.surgery?"Хирург":"Оператор",rows,d.operatorId)}
    ${!d.surgery && plates.length ? select("plateId","Пластина данных",[["","Знания оператора"],...plates.map(p=>[p.id,p.name])],d.plateId) : ""}
    ${!d.surgery && d.operator && d.ids.length ? button("record","Записать пластину","floppy-disk",!d.plan?.extras?.ok) : ""}
    ${!d.surgery && d.plate ? button("load","Загрузить с пластины","download") : ""}
    </div>`;
}

function surgeryBody(d) {
  const {materials,threshold} = d.operation;
  return `<div class="sv-work">
    <div class="sv-rail">
      ${select("patientId","Пациент",[["","Выбрать персонажа…"],...people(d.operator,canOperateOn)],d.patientId)}
      ${operatorControls(d)}
      ${toggle("manipulator","Бесплатный серво-манипулятор",d.manipulator)}
      ${tip("Нужны Медика +0 и Общие знания (Технология) +10 либо Запретные знания (Механикум) +0.")}
    </div>
    <div class="sv-dossier">
      ${caption("syringe","Сервиторизация","Хирургическая операция")}
      <div class="sv-spec"><b>8 часов</b><b>Medicae −30</b>${d.operator?`<b>Предел ${threshold}</b>`:""}</div>
      ${tip("Успех даёт базу сервитора, Машину (3) и кулаки. WS и BS станут 15, I, P, W и F станут 10, ловкость уменьшится на 15. Расовые черты сохранятся.")}
      ${tip("При провале пациент погибает. Операция изменит выбранного персонажа.",true)}
      <h4>Бионика</h4>
      ${materials.map(m=>`<div class="sv-material"><b>${glyph("cog")} ${esc(m.label)} <span class="${m.selected.length<m.count?"sv-warn":""}">${m.selected.length} / ${m.count}</span></b>${m.selected.map(r=>`<small>${esc(r.item.name)} · ${esc(r.owner.name)}${r.installed?" · установлено":""}</small>`).join("")}</div>`).join("")}
      ${tip("При успехе компоненты установятся пациенту. В первую очередь используется его бионика, затем запасные детали хирурга.")}
    </div></div>`;
}

function catalogBody(d) {
  const variants = profiles(d.base);
  const draft = getServitorVariant(d.focus);
  const selected = d.ids.includes(d.focus);
  const installed = d.current.ids.includes(d.focus);
  const status = installed ? selected?"Установлено":"К снятию" : selected?"В комплекте":"Просмотр программы";
  const candidate = selected ? d.ids.filter(i=>i!==d.focus) : [...d.ids,d.focus];
  const check = draft && checkSelection(d.current,d.base,candidate,d.choices);
  const resolved = d.plan.variants?.find(v=>v.id===d.focus) || draft;
  const isNew = !d.actor;
  const bases = Object.entries(SV_BASES).filter(([k])=>!["primitive","breacher","destroyer"].includes(k)).map(([k,b])=>[k,b[0]]);
  const canAdapt = d.current.base==="primitive";
  const setup = d.mode==="create" && minionSetup(d.actor);
  const grown = d.base==="cherub" && d.mode==="create" && d.origin==="grown";
  const profs = d.ids.map(id=>`<button type="button" class="cg-raw" data-sv-focus="${esc(id)}"><i class="fa-solid fa-${locked(d,id)?"lock":"check"}"></i> ${esc(compact(getServitorVariant(id)?.name || id))}</button>`).join("");
  return `<div class="sv-work">
    <div class="sv-rail">
      ${isNew?select("base","Базовая модель",bases,d.base):""}
      ${d.base==="cherub" && d.mode==="create" ? select("origin","Происхождение",[["grown","Вырастить · 1d20"],["requisition","Реквизиция готовой модели"]],d.origin) : ""}
      ${canAdapt?select("base","Тип программы",[["primitive","Без программы"],["armed","Вооружённый"],["labor","Трудовой"]],d.base):""}
      ${isNew?`<label>Имя<input type="text" data-sv-field="name" maxlength="96" placeholder="Автоматически" value="${esc(d.name)}"></label>`:""}
      ${variants.length?`<div class="sv-filter"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
        <input aria-label="Поиск программ" type="search" data-sv-field="query" placeholder="Поиск программ…" value="${esc(d.query)}"><output aria-label="Найдено программ">${variants.length}</output></div>
        <div class="sv-list" role="group" aria-label="Программы">
        ${variants.map(v=>programRow(d,v)).join("")}
        <small class="sv-empty" hidden>Ничего не найдено</small></div>`:tip("Эта модель имеет фиксированную комплектацию.")}
    </div>
    <div class="sv-dossier">
      ${setup ? toggle("applyBase",setup.notes,d.applyBase) : ""}
      ${grown ? tip(d.cherubRoll===20?"На 1d20 выпало 20. Выберите дополнительные знания Нефилима.":"При создании будет брошен 1d20. На 20 херувим станет Нефилимом. Для готового варианта выберите реквизицию.") : ""}
      ${draft?`${caption(iconOf(draft),draft.name,status,
        button("toggle",selected?"Снять":"Добавить",selected?"minus":"plus",!check.ok || grown))}
        ${describe(resolved)}
        ${!check.ok ? tip(check.error,true) : !draft.reflashable ? tip("Только при создании. В дальнейшем этот модуль нельзя заменить.") : ""}`:
        `${caption(modelIcons[d.base]||"processor",SV_BASES[d.base][0],"Базовая модель")}${tip(String(chassis(d.base)?.system.notes ?? "Примитивный сервитор. Установите программу подходящего типа.").replace(/<[^>]*>/g," "))}`}
      ${profs && (d.ids.length>1 || !selected)?`<div class="sv-selected"><small>В комплекте</small>${profs}</div>`:""}
      ${d.ids.length || d.mode==="create" ? `<div class="sv-choices">${renderServitorChoices(d.ids,d.choices,d.actor)}</div>`:""}
      ${isNew && ["armed","labor","rat","archivid","obliviate","raptor","redemption"].includes(d.base) ? toggle("manipulator","Бесплатный серво-манипулятор",d.manipulator):""}
      ${d.plan.mode==="runtime" ? tip("Смена рабочего режима без замены программы.") : variants.length ? `<h4>${d.mode==="reflash"?"Перепрошивка · одна смена":"Начальная комплектация"}</h4>
        ${operatorControls(d)}
        ${d.mode==="reflash"?tip("Нужны Техпользование +10 и Общие знания (Технология или Война) +10 либо Запретные знания (Механикум) +0."+(d.base==="labor"?" Источник навыков — оператор или пластина.":"")):""}
        ${game.user.isGM && (d.mode==="reflash" || d.choices.tractorisSafety==="lethal") ? toggle("override","ГМ разрешает запись без проверки оператора",d.override):""}`:""}
      ${history(d)}
    </div></div>`;
}


function filterList(root,text) {
  const norm = s=>s.toLowerCase().replaceAll("ё","е").trim();
  let n=0;
  for (const b of root.querySelectorAll(".sv-list button")) {
    b.hidden = !norm(getServitorVariant(b.dataset.svFocus)?.name+" "+b.textContent).includes(norm(text));
    if (!b.hidden) n++;
  }
  const empty=root.querySelector(".sv-empty");
  if (empty) empty.hidden = !!n;
  const count=root.querySelector(".sv-filter output");
  if (count) count.textContent=String(n);
}

function refresh(d) {
  d.operator = game.actors.get(d.operatorId) || (d.owner?.id===d.operatorId ? d.owner : null);
  d.patient = game.actors.get(d.patientId);
  d.plate = d.operator?.items?.get(d.plateId);
  if (d.surgery) {
    d.operation=surgeryPlan(d.operator,d.patient);
    const auth=checkServitorOperator(d.operator,{mode:"surgery",ids:[],choices:{}});
    d.plan=auth.ok ? d.operation : auth;
  } else {
    d.choices.base=d.base;
    d.choices.mode=d.mode;
    if (d.mode==="create" && d.base==="cherub") {
      d.choices.origin=d.origin;
      d.choices.cherubRoll=d.origin==="grown" ? d.cherubRoll : null;
    }
    if (d.mode==="create" && d.actor) d.choices.applyBase=d.applyBase;
    d.plan = previewProgram(d);
  }
}

function frame(root,d) {
  const prev = [".sv-rail",".sv-list",".sv-dossier"].map(sel=>[sel,root.querySelector(sel)?.scrollTop||0]);
  // Keep the native DialogV2 cancel button (including its form action) on the same row as Apply.
  const cancel = root.closest(".sv-dialog")?.querySelector('button[data-action="cancel"]');
  const active = root.contains(document.activeElement) ? document.activeElement : null;
  const key = ["data-sv-field","data-sv-choice","data-sv-action","data-sv-focus"].find(k=>active?.hasAttribute(k));
  const opened = [".sv-log",".sv-profiles"].filter(sel=>root.querySelector(sel)?.open);
  refresh(d);
  const title = d.surgery ? "Операционная" : d.actor && cancel ? d.actor.name+" · "+SV_BASES[d.base][0] : SV_BASES[d.base][0];
  const context = d.actor ? (d.current.ids.length ? "Установлено · "+names(d.current.ids) :
    d.mode==="create"?"Первичная настройка":"Без программ") : d.owner ? "Свита · "+d.owner.name:"Механикум";
  const readonly = !d.editable;
  const blocked = readonly || !d.plan.ok || (d.actor && d.mode==="reflash" && !d.ids.length && !d.current.ids.length);
  const action = d.surgery ? "Провести операцию" : !d.actor ? d.ids.length?"Создать сервитора":"Создать базу" : d.plan.mode==="runtime"?"Сменить режим":d.mode==="create"?"Установить":d.ids.length?"Перепрошить":"Снять программы";
  const note = d.surgery?"Medicae −30 · 8 часов":d.ids.length?"В комплекте · "+names(d.ids):"Базовая модель без дополнительных программ";
  const r = d.plan.variants ? d.plan : resolveServitorVariants(d.ids,d.choices);
  root.innerHTML=`<header class="sv-head">
    ${glyph(d.surgery?"heart-beats":modelIcons[d.base]||"processor")}
    <div><strong>${esc(title)}</strong>
    <small title="${esc(context)}">${esc(context)}${d.actor?.isToken?" · токен":""}</small></div>
    ${!d.surgery && SV_BASES[d.base][2]!=null ? `<b class="sv-r" title="Итоговая редкость комплекта">${rare(r,SV_BASES[d.base][2])}</b>`:""}
    ${!d.actor ? button("mode",d.surgery?"Готовые модели":"Сервиторизация",d.surgery?"microchip":"user-doctor") :
    button("reset","Вернуть выбор","rotate-left",readonly)}
    </header>
    ${d.surgery?surgeryBody(d):catalogBody(d)}
    <div class="sv-foot">
      <div role="status" class="${d.plan.ok||readonly?"":"sv-warn"}"><i class="fa-solid fa-${readonly?"eye":d.plan.ok?"circle-check":"triangle-exclamation"}" aria-hidden="true"></i><span>${esc(readonly?"Режим просмотра":d.surgery && !d.operator?"Выберите хирурга.":d.plan.error || note)}</span></div>
      ${button("apply",action,"check",blocked)}
    </div>`;
  if (cancel) root.querySelector(".sv-foot").append(cancel);
  for (const sel of opened) root.querySelector(sel)?.setAttribute("open","");
  if (readonly) root.querySelectorAll("input, select, [data-sv-action]").forEach(b=> { b.disabled = true; });
  if (d.mode==="reflash") {
    for (const wrap of root.querySelectorAll("[data-sv-variant]")) {
      if (!readonly && !d.current.legacy && locked(d,wrap.dataset.svVariant)) {
        wrap.querySelectorAll("select, input").forEach(i=> { i.disabled = !runtimeSetting(i.dataset.svChoice); });
      }
    }
  }
  filterList(root,d.query);
  if (key) root.querySelector(`[${key}="${CSS.escape(active.getAttribute(key))}"]`)?.focus({preventScroll:true});
  for (const [sel,position] of prev) {
    const node=root.querySelector(sel);
    if (node) node.scrollTop = position;
  }
}

const busyTargets = new Set();
async function save(d,root) {
  refresh(d);
  if (!d.plan.ok) throw new Error(d.plan.error);
  const id = (d.surgery ? d.patient : d.actor)?.uuid || "create";
  if (busyTargets.has(id)) throw new Error("Идёт запись. Дождитесь окончания.");
  busyTargets.add(id);
  try {
    let result;
    if (d.surgery) {
      const confirmed = await foundry.applications.api.DialogV2.confirm({
        window:{title:"Подтвердите сервиторизацию"},
        content:`<p>Хирург — ${esc(d.operator.name)}. Пациент — <b>${esc(d.patient.name)}</b>.</p>
          <p>Предел Medicae −30 равен ${d.operation.threshold}. При успехе изменятся характеристики пациента и будут установлены указанные импланты. При провале пациент погибнет.</p>`,
        yes:{label:"Бросить 1d100"},no:{label:"Отмена"},defaultYes:false,rejectClose:false
      });
      if (!confirmed || !root.isConnected) return;
      const surgery=await operateServitor(d.operator,d.patient,d.manipulator);
      if (surgery.success) await registerRetinue(d.owner,d.patient,"primitive").catch(e=>ui.notifications.warn(e.message));
      result={actor:d.patient,surgery,ok:surgery.success};
    } else {
      if (d.mode==="create" && d.base==="cherub" && d.origin==="grown" && !d.cherubRoll) {
        const roll=await new Roll("1d20").evaluate();
        d.cherubRoll=roll.total;
        await roll.toMessage({flavor:"Создание херувима · на 20 рождается Нефилим"});
        if (d.cherubRoll===20) {
          d.ids=["cherub-nephilim"];
          d.focus=d.ids[0];
          focusTop(root);
          return;
        }
        refresh(d);
      }
      result = await writeProgram(d);
      ui.notifications.info(`${result.actor.name} · ${d.ids.length?names(d.ids):"Базовая модель"}`);
      for (const issue of result.state?.warnings || []) ui.notifications.warn(issue);
    }
    await d.onDone?.(result);
    if (!d.actor) {
      if (result.ok) result.actor.sheet._legacyTabs = {...result.actor.sheet._legacyTabs,primary:"cogitator"};
      await result.actor.sheet.render({force:true});
    } else if (root.isConnected) {
      Object.assign(d,initial(d));
    }
  } finally {busyTargets.delete(id);}
}

function initial({actor,owner,editable=true,onDone}) {
  const current = programOf(actor);
  const base = current.base || "armed";
  const ids = [...current.ids];
  return {actor,owner,editable,onDone,current,stamp:current.stamp,ids,base,mode:current.mode,
    choices:{...current.choices,mode:current.mode,base},focus:ids[0] || profiles(base)[0]?.id,
    surgery:false,name:"",query:"",operatorId:owner?.id || "",patientId:"",plateId:"",manipulator:false,override:false,
    origin:actor?"requisition":"grown",cherubRoll:null,applyBase:true};
}

function focusTop(root) {
  const body=root.querySelector(".sv-dossier");
  if(body) body.scrollTop=0;
}

export function mountCogitator(root,options) {
  const d=initial(options);
  if (d.actor && !d.current.base) {
    root.innerHTML=tip("В листе нет базы сервитора. Создайте модель из каталога актёров.",true);
    return;
  }
  let busy=false;
  root.addEventListener("keydown",ev=>{
    if (ev.key==="Enter" && ev.target.matches("input,select")) ev.preventDefault();
  });
  root.addEventListener("input",ev=>{
    const f=ev.target.dataset.svField;
    if (f==="query" || f==="name") {
      d[f]=ev.target.value;
      if(f==="query") filterList(root,d.query);
    }
  });
  root.addEventListener("change",ev=>{
    const node=ev.target;
    const {svField:key,svChoice:choice} = node.dataset;
    if (!key && !choice) return;
    ev.stopPropagation();
    if (busy || !d.editable || ["name","query"].includes(key)) return;
    const value=node.type==="checkbox" ? node.checked : node.value;
    if (choice) d.choices[choice]=value;
    if (key) d[key]=value;
    if (key==="operatorId") d.plateId="";
    if (key==="origin") {
      d.ids=value==="grown" && d.cherubRoll===20 ? ["cherub-nephilim"] : [];
      d.focus=d.ids[0] || profiles(d.base)[0]?.id;
    }
    if (key==="base") {
      d.ids=[]; d.focus=profiles(d.base)[0]?.id; d.query="";
      d.choices={base:d.base,mode:d.mode}; d.manipulator=false; d.plateId=""; d.override=false; d.cherubRoll=null;
    }
    frame(root,d);
    if (key==="base") {focusTop(root);const list=root.querySelector(".sv-list");if(list) list.scrollTop=0;}
  });
  root.addEventListener("click",async ev=>{
    const b=ev.target.closest("button");
    if (!b || b.disabled || busy || b.dataset.action==="cancel") return;
    ev.preventDefault();
    ev.stopPropagation();
    if (b.dataset.svFocus) {
      d.focus=b.dataset.svFocus;
      frame(root,d);
      focusTop(root);
      return;
    }
    if (!d.editable) return;
    const action=b.dataset.svAction;
    busy=true;
    root.setAttribute("aria-busy","true");
    try {
      if (action==="mode") {
        d.surgery=!d.surgery;
        d.patientId="";
      } else if (action==="toggle") {
        d.ids=d.ids.includes(d.focus)?d.ids.filter(id=>id!==d.focus):[...d.ids,d.focus];
      } else if (action==="reset") {
        Object.assign(d,initial(d));
      } else if (action==="record") {
        refresh(d);
        if (!d.plan.extras?.ok) throw new Error(d.plan.error);
        const item=await recordServitorPlate(d.operator,d.plan);
        d.plateId=item.id;
        ui.notifications.info(`${d.operator.name} · ${item.name}`);
      } else if (action==="load") {
        if (d.base==="cherub" && d.mode==="create" && d.origin==="grown") throw new Error("Сначала выберите реквизицию готовой модели.");
        const p=readServitorPlate(d.plate);
        if (!p) throw new Error("Данные пластины недоступны.");
        const keepBase=Object.fromEntries(Object.entries(d.choices).filter(([k])=>k.startsWith("base")));
        const choices={...p.choices,...keepBase,base:d.base,mode:d.mode};
        const check=checkSelection(d.current,d.base,p.ids,choices);
        if (!check.ok) throw new Error(check.error);
        d.ids=[...p.ids]; d.choices=choices; d.focus=p.ids[0];
      } else if (action==="apply") await save(d,root);
    } catch (e) {
      console.error("Warhammer DBC | Когитатор",e);
      ui.notifications.error(e.message);
    } finally {
      busy=false;
      root.removeAttribute("aria-busy");
      if (root.isConnected) {
        frame(root,d);
        if (["mode","load","reset"].includes(action)) focusTop(root);
      }
    }
  });
  frame(root,d);
}
