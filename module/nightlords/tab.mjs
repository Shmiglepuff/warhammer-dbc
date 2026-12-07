// module/nightlords/tab.mjs
// ════════════════════════════════════════════════════════════════════════
//  Вкладка «НОЧЬ» листа персонажа (Liber Noctis). Рисуется лениво после рендера
//  листа. Только то, чем пользуются в игре: шапка (Путь, Происхождение, Прозвище,
//  Крещение), Ужас и активные таланты, Приговоры, Трофеи, Видение, Стадии
//  Некрокузнеца. Правила и справка — в «Кодексе Ночи» (клик по гербу).
// ════════════════════════════════════════════════════════════════════════
import {
  SYS, LIGHT, nlData, nlFlags, setNl, openSentences, trophyStats, hasTalent, nlBlood, nlCulture, isCloaked, isServant, isNecrosmith,
  nlPath, sceneState, nightOp, esc, eliteRes, eliteResList, resValue, setRes
} from "./core.mjs";
import { nightCard } from "./boot.mjs";
import { hackSection, wireNecroConsole } from "./necro-hack.mjs";
import { isClawLord, clawSection, wireClaw, resetClaw } from "./claw-lord.mjs";
import { eliteConsole, wireEliteConsole } from "./elite-consoles.mjs";
import { nlOrigin, originsFor, originByRoll, originTraitData } from "./chargen.mjs";
import { gi } from "../helpers/gi.mjs";
import { actorEliteList } from "../helpers/elites.mjs";

const DialogV2 = () => foundry.applications.api.DialogV2;
const say = (actor, title, body, extra = "") => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: nightCard(title, body, extra) });
const sceneKey = (actor, what) => `${what}:${actor.id}`;
const usedInScene = (actor, what) => sceneState().used.includes(sceneKey(actor, what));
const combatKey = (actor, what) => `${what}:${actor.id}:${game.combat?.id || "-"}:${game.combat?.round ?? 0}`;
const PATH_LABEL = { loyal: ["Путь Трона", "imperial-crown"], renegade: ["Путь Ренегата", "death-skull"], chaos: ["Путь Хаоса", "vortex"] };
const STATUS = { open: "Открыт", done: "Исполнен", failed: "Провален" };
const LIGHT_ORDER = ["bright", "normal", "dim", "dark"];
const guide = (actor, section) => import("./guide.mjs").then(m => m.openNightGuide({ actor, section }));
const help = (section) => `<a class="nlt-help" data-guide="${section}" data-tooltip="Правила — Кодекс Ночи"><i class="fa-solid fa-circle-question"></i></a>`;
/** Видения: кровь Нострамо или Призванный Видением (Путь во тьму, d10 = 10). */
const seesVisions = (actor) => nlBlood(actor) || nlOrigin(nlFlags(actor).origin)?.name === "Призванный Видением";

/** Точка входа: лист → контейнер вкладки. */
export async function renderNightTab(app, root) {
  if (!root) return;
  const NL = await nlData();
  const actor = app.actor, f = nlFlags(actor);
  root.innerHTML = `${head(actor, f)}
    <div class="nlt-board">
      <div class="nlt-col">${eliteCard(actor)}${terrorCard(actor, f)}${seesVisions(actor) ? visionCard(actor, f, NL) : ""}</div>
      <div class="nlt-col">${sentenceCard(actor, f)}${trophyCard(actor, f)}</div>
    </div>
    ${isNecrosmith(actor) ? necroCard(actor, f, NL) : ""}`;
  wire(app, root, actor, NL);
}

const card = (key, icon, title, body, tools = "", wide = false) =>
  `<section class="nlt-card ${wide ? "wide" : ""}" data-card="${key}"><h3><i class="fa-solid ${icon}"></i><span>${title}</span>${tools}</h3><div class="nlt-body">${body}</div></section>`;

// ── Шапка: герб (Кодекс), кто персонаж, Путь, Происхождение, Прозвище ────
function head(actor, f) {
  const cloaked = isCloaked(actor);
  const role = nlBlood(actor) ? "Сын VIII Легиона по крови"
    : cloaked ? `Приёмный Сын · геносемя ${esc(actor.system?.geneSeed?.legion || "?")}`
    : isServant(actor) ? "Слуга Легиона · Отмеченный Ночью" : "Некрокузнец";
  const path = PATH_LABEL[nlPath(actor)];
  const o = nlOrigin(f.origin);
  const canOrigin = nlBlood(actor) || nlCulture(actor);
  const chips = [
    path ? `<span class="nlt-chip" data-guide="paths" data-tooltip="Путь следует из мировоззрения (гл. V)">${gi(path[1])}${path[0]}</span>` : "",
    canOrigin ? `<a class="nlt-chip ${o ? "" : "empty"}" data-nl="origin" data-tooltip="${esc(o?.text || "Выбрать или бросить d10")}"><i class="fa-solid fa-location-dot"></i>${o ? esc(o.name) : (cloaked ? "Путь во тьму: —" : "Происхождение: —")}</a>` : "",
    cloaked ? (f.baptized
      ? `<span class="nlt-chip ok" data-tooltip="Кровавое Крещение пройдено: штраф трейта снят"><i class="fa-solid fa-droplet"></i>Крещён кровью</span>`
      : `<a class="nlt-chip warn" data-nl="baptism" data-tooltip="Кровавое Крещение: первый Приговор на глазах Когтя. До него −10 к Charm и Command с сынами Нострамо"><i class="fa-solid fa-droplet"></i>Не крещён</a>`) : ""
  ].join("");
  const st = sceneState(), light = LIGHT[st.light] || LIGHT.normal;
  const sMax = hasTalent(actor, "Executioner's Promise") ? 2 : 1, tr = trophyStats(actor);
  const kpi = (jump, icon, label, val, sub = "", hot = false) => `<a class="nlt-kpi ${hot ? "hot" : ""}" data-jump="${jump}"><i class="fa-solid ${icon}"></i><b>${val}</b><span>${label}</span>${sub ? `<small>${sub}</small>` : ""}</a>`;
  const kpis = [
    kpi("terror", "fa-skull", "Ужас сцены", st.terror, esc(light.label), st.terror >= 5),
    kpi("sent", "fa-gavel", "Приговоры", `${openSentences(actor).length}/${sMax}`),
    kpi("trophy", "fa-bone", "Трофеи", `${tr.worn}/${tr.limit}`, `Intimidate +${tr.intimidate}`),
    seesVisions(actor) ? kpi("vision", "fa-eye", "Видение", f.vision ? (f.vision.spent ? "✓" : f.vision.roll) : "—", f.vision ? (f.vision.spent ? "сбылось" : "ждёт") : "не брошено") : "",
    isNecrosmith(actor) ? kpi("necro", "fa-microchip", "Стадия", `${Number(f.necroStage) || 0}/5`) : ""
  ].join("");
  return `<div class="nlt-head">
    <a class="nlt-mark" data-guide="heritage" data-tooltip="Кодекс Ночи — правила и справка Liber Noctis"><img src="systems/warhammer-dbc/assets/elite-icons/elite-nightlords.webp" alt=""/></a>
    <div class="nlt-id"><em>Liber Noctis</em><h2>${esc(actor.name)}</h2><span>${role}</span>
      <div class="nlt-chips">${chips}
        <label class="nlt-title" data-tooltip="Прозвище от братьев (гл. II). Раз за сцену — «Назвать себя»"><i class="fa-solid fa-signature"></i><input type="text" value="${esc(f.title)}" placeholder="Прозвище…"/></label>
      </div></div>
    <div class="nlt-kpis">${kpis}</div></div>`;
}

// ── Двигатель Элитного Архетипа (гл. VI) ─────────────────────────────────
function eliteCard(actor) {
  const list = eliteResList(actor);
  if (!list.length) return "";
  return list.map(r => {
    const eliteName = r.eliteName || actor.system.eliteArchetype || "";
    const elite = esc(eliteName || actorEliteList(actor).join(", "));
    const attr = `data-elite="${esc(eliteName)}"`;
    if (r.blink) {
      const n = sceneState().used.filter(u => u === sceneKey(actor, "blink")).length;
      return card("elite", r.icon, `${elite}: ${r.label} <b class="nlt-terror">${n}</b>`,
        `<div class="nlt-btns"><button type="button" data-nl="blink"><i class="fa-solid fa-bolt"></i>Варп-Рывок${n ? " (тест W+0)" : " (бесплатно)"}</button></div>
         ${eliteConsole(actor, eliteName)}
         <p class="nlt-hint">${esc(r.hint)}</p>`, help("talents"));
    }
    const v = resValue(actor, r), max = r.max(actor);
    const pips = max <= 12 ? `<div class="nlt-pips" ${attr}>${Array.from({ length: max }, (_, i) => `<i class="${i < v ? "on" : ""}" data-res-set="${i + 1}" ${attr}></i>`).join("")}</div>` : "";
    const isClaw = eliteName === "Повелитель Когтя";
    return card("elite", r.icon, `${elite}: ${r.label} <b class="nlt-terror">${v}</b><small>/ ${max}</small>`,
      `${pips}<div class="nlt-btns"><button type="button" data-nl="res" data-d="-1" ${attr}><i class="fa-solid fa-minus"></i>Потратить</button>
        <button type="button" data-nl="res" data-d="1" ${attr}><i class="fa-solid fa-plus"></i>Получить</button>
        ${r.combat ? `<button type="button" data-nl="res-full" ${attr} data-tooltip="${isClaw ? "Новый бой: Приказы до F.b, Добыча, бонус Страха и лимиты сброшены" : "Пополнить до F.b — новый бой"}"><i class="fa-solid fa-rotate"></i>Новый бой</button>` : ""}</div>
       ${isClaw ? clawSection(actor) : eliteConsole(actor, eliteName)}
       <p class="nlt-hint">${esc(r.hint)}</p>`, help("talents"));
  }).join("");
}

// ── Ужас: сцена и активные таланты ───────────────────────────────────────
function terrorCard(actor, f) {
  const st = sceneState(), light = LIGHT[st.light] || LIGHT.normal, once = f.once || {};
  const b = (act, icon, label, { off = false, tip = "" } = {}) => `<button type="button" data-nl="${act}" ${off ? "disabled" : ""} ${tip ? `data-tooltip="${esc(tip)}"` : ""}>${gi(icon)}${label}</button>`;
  const btn = [];
  const hasCulture = nlCulture(actor);
  const isHerald = actor.items.some(i => i.type === "trait" && /^Вестник Ночи/.test(i.name));
  if (hasCulture || isHerald) {
    btn.push(b("terror", "death-skull", "Создать ужас", { tip: !hasCulture && isHerald ? "Вестник Ночи: Знак Ночи и Вокс-визг (+2 Успеха)" : "" }));
    if (hasCulture) {
      btn.push(b("spend-terror", "drop", "Потратить Ужас", { off: st.terror < 1, tip: "1 Ужас: Fear (1) на атаку или переброс Intimidate" }));
    }
  }
  if (f.title) btn.push(b("title-call", "megaphone", "Назвать себя", { off: usedInScene(actor, "title"), tip: "Раз за сцену: враг, слышавший о вас, проходит тест Страха +0" }));
  if (hasTalent(actor, "Kill the Light")) btn.push(b("killlight", "light-bulb", "Убить свет", { off: st.light === "dark", tip: "BS+10 (фонарь) или Tech-Use+0 (щиток): сцена на шаг темнее" }));
  const lightSupp = actor.items.find(i => i.type === "gear" && /Глушитель Света/i.test(i.name));
  if (lightSupp) {
    const qty = Math.max(0, Number(lightSupp.system?.quantity ?? 1));
    btn.push(b("lightsupp", "night-sky", `Глушитель Света (${qty} шт.)`, { off: qty < 1 || st.light === "dark", tip: "Граната (расходуется): гасит источники света в 10 м на 1d5 Раундов" }));
  }
  if (hasTalent(actor, "Harvest of Screams")) btn.push(b("harvest", "wheat", "Жатва Криков", { off: sceneState().used.includes(combatKey(actor, "harvest")), tip: "Убил врага, провалившего Страх/Шок: +1 Ужас, раз за Раунд" }));
  if (hasTalent(actor, "Flayed Trophies")) btn.push(b("raise", "mailed-fist", "Поднять трофей", { off: usedInScene(actor, "raise") || !f.trophies.length, tip: "Раз за сцену: враги в 10 м с Inf ниже — тест Страха (1)" }));
  const vox = actor.items.find(i => /Вокс-визг|Vox[- ]?Shriek/i.test(i.name) && i.type !== "talent");
  if (vox || hasTalent(actor, "Vox Scream")) {
    const lim = hasTalent(actor, "Vox Scream") ? 2 : 1, n = st.used.filter(u => u === sceneKey(actor, "vox")).length;
    btn.push(b("vox", "radio-tower", `Вокс-визг ${n >= lim ? "" : `(${lim - n})`}`, { off: n >= lim, tip: `Враги в 20 м: тест Шока${lim > 1 ? " −10" : ""}` }));
  }
  if (hasTalent(actor, "Lord of Terror")) {
    btn.push(b("lord", "crown", "Бой с Ужасом 3", { off: once.lord === new Date().toDateString(), tip: "Раз за сессию" }));
    btn.push(b("suppress", "falling", "Подавление (−2)", { off: usedInScene(actor, "suppress") || st.terror < 2, tip: "Раз за сцену: 2 Ужаса — отряд или Орда проходит тест Подавления" }));
  }
  if (nlBlood(actor)) {
    if (hasTalent(actor, "Foreseen Blow")) btn.push(b("foreseen", "checked-shield", "Предвиденный Удар", { off: sceneState().used.includes(`foreseen:${actor.id}:${game.combat?.id || "-"}`), tip: "Раз за бой: атакующий перебрасывает попадание и берёт худшее. +1 Безумие" }));
    if (hasTalent(actor, "Death-Seer")) btn.push(b("seer", "hourglass", "Видящий Смерть"));
    if (hasTalent(actor, "Refuse the Doom")) btn.push(b("refuse", "hand", "Отказ от Судьбы", { off: !!once.refuse, tip: "Раз за кампанию: 1d10 Порчи и Ментальная Травма" }));
  }
  const sh = Number(st.shift || 0);
  const meter = `<div class="nlt-meter" data-tooltip="Ужас сцены 0–10 (пороги ${3 + sh}/${6 + sh}/${9 + sh}): растёт от действий Повелителей Ночи, гаснет на 1 за Раунд без нового ужаса">${Array.from({ length: 10 }, (_, i) => `<i class="${i < st.terror ? "on" : ""} ${[3 + sh, 6 + sh, 9 + sh].includes(i + 1) ? "hi" : ""}"></i>`).join("")}</div>`;
  return card("terror", "fa-skull", `Ужас сцены <b class="nlt-terror">${st.terror}</b> <small>${light.label}</small>`,
    `${meter}<div class="nlt-btns nlt-acts">${btn.join("") || `<p class="nlt-hint">Нет активных талантов.</p>`}</div>`,
    `<a class="nlt-tool" data-nl="widget" data-tooltip="Открыть виджет «НОЧЬ»"><i class="fa-solid fa-moon"></i></a>${help("terror")}`);
}

// ── Приговоры ─────────────────────────────────────────────────────────────
function sentenceCard(actor, f) {
  const max = hasTalent(actor, "Executioner's Promise") ? 2 : 1;
  const open = openSentences(actor).length;
  const list = [...f.sentences].sort((a, b) => (a.status === "open" ? 0 : 1) - (b.status === "open" ? 0 : 1)).slice(0, 8);
  const rows = list.map(s => `<div class="nlt-row-card st-${s.status}">
      <div class="h"><b>${esc(s.target)}</b><em>${STATUS[s.status] || s.status}</em>
        <a data-nl="sent-del" data-id="${s.id}" data-tooltip="Удалить запись"><i class="fa-solid fa-xmark"></i></a></div>
      ${s.crime || s.method ? `<div class="b">${s.crime ? `<span><i>За:</i> ${esc(s.crime)}</span>` : ""}${s.method ? `<span><i>Казнь:</i> ${esc(s.method)}</span>` : ""}</div>` : ""}
      ${s.status === "open" ? `<div class="f"><button type="button" data-nl="sent-done" data-id="${s.id}"><i class="fa-solid fa-skull"></i>Казнён</button>
        <button type="button" data-nl="sent-fail" data-id="${s.id}"><i class="fa-solid fa-person-running"></i>Ускользнул</button></div>` : ""}</div>`).join("");
  return card("sent", "fa-gavel", `Приговоры <small>${open}/${max}</small>`,
    rows || `<p class="nlt-hint">Выберите цель токеном и вынесите Приговор: +10 к атакам по ней, −10 к её Страху.</p>`,
    `<a class="nlt-tool" data-nl="sent-new" ${open >= max ? "disabled" : ""} data-tooltip="Вынести Приговор"><i class="fa-solid fa-plus"></i></a>${help("judge")}`);
}

// ── Трофеи ────────────────────────────────────────────────────────────────
function trophyCard(actor, f) {
  const st = trophyStats(actor);
  const rows = f.trophies.map((t, i) => `<div class="nlt-tr ${i >= st.limit ? "off" : ""}">
      <input type="text" data-tr="${i}" data-k="name" value="${esc(t.name)}"/>
      <label data-tooltip="Inf бывшего владельца">Inf<input type="number" data-tr="${i}" data-k="inf" value="${Number(t.inf) || 0}"/></label>
      <label data-tooltip="Знаменитый чемпион"><input type="checkbox" data-tr="${i}" data-k="famous" ${t.famous ? "checked" : ""}/>${gi("crown", { cls: "gi-sm" })}</label>
      ${hasTalent(actor, "Head Hunter") ? `<label data-tooltip="Голова (Head Hunter)"><input type="checkbox" data-tr="${i}" data-k="head" ${t.head ? "checked" : ""}/>${gi("skull-crossed-bones", { cls: "gi-sm" })}</label>` : ""}
      <a data-nl="tr-lose" data-i="${i}" data-tooltip="Потерян: −1 Бесчестие"><i class="fa-solid fa-heart-crack"></i></a>
      <a data-nl="tr-del" data-i="${i}" data-tooltip="Убрать без штрафа"><i class="fa-solid fa-xmark"></i></a></div>`).join("");
  return card("trophy", "fa-bone", `Трофеи <small>${st.worn}/${st.limit}</small>`,
    `<div class="nlt-stats"><span>Intimidate <b>+${st.intimidate}</b><small>/${st.cap}</small></span><span>Ужас сцены <b>+${st.terror}</b></span>
      <button type="button" data-nl="tr-scene" ${st.terror && !usedInScene(actor, "trophy") ? "" : "disabled"} data-tooltip="Враги видят трофеи — раз за сцену"><i class="fa-solid fa-eye"></i>Показать</button></div>
     ${rows || `<p class="nlt-hint">Трофеев нет. Выберите поверженного врага токеном и нажмите «+».</p>`}`,
    `<a class="nlt-tool" data-nl="tr-add" data-tooltip="Добавить трофей (с выбранной цели)"><i class="fa-solid fa-plus"></i></a>${help("judge")}`);
}

// ── Видения ───────────────────────────────────────────────────────────────
function visionCard(actor, f, NL) {
  const v = f.vision, cur = v && NL.visions.find(x => x.roll === v.roll);
  const living = hasTalent(actor, "Living the Vision");
  return card("vision", "fa-eye", "Видение сессии",
    `${cur ? `<div class="nlt-vision ${v.spent ? "spent" : ""}"><b>${cur.roll}. ${esc(cur.name)}</b><span>${esc(cur.text)}</span></div>` : `<p class="nlt-hint">В начале сессии проклятье крови показывает обрывок будущего.</p>`}
     <div class="nlt-btns"><button type="button" data-nl="vis-roll"><i class="fa-solid fa-dice-d10"></i>${hasTalent(actor, "Father's Sight") ? "Бросить ×2" : "Бросить"}</button>
      ${cur ? `<button type="button" data-nl="${living && !v.spent ? "living" : "vis-spent"}"><i class="fa-solid fa-check"></i>${v.spent ? "Вернуть" : "Сбылось"}</button>
      <button type="button" data-nl="vis-clear" data-tooltip="Забыть видение"><i class="fa-solid fa-eraser"></i></button>` : ""}</div>`,
    help("visions"));
}

// ── Некрокузнец: Пять Стадий — трек ─────────────────────────────────────
function necroCard(actor, f, NL) {
  const cur = Number(f.necroStage) || 0;
  const infT = Number(actor.system?.characteristics?.inf?.total) || 0;
  const stages = NL.necroStages;
  const prog = (cur / (stages.length - 1)).toFixed(3);
  const nodes = stages.map(s => {
    const lock = s.inf && infT < s.inf && s.stage > cur;
    const cls = s.stage <= cur ? "on" : s.stage === cur + 1 ? "next" : "";
    return `<div class="nlt-node ${cls} ${lock ? "lock" : ""}" data-tooltip="${esc(`Требования: ${s.req}. Образец: ${s.sample}. Даёт: ${s.gain}`)}">
      <span class="dot">${s.stage <= cur ? `<i class="fa-solid fa-check"></i>` : s.stage}</span>
      <b>${esc(s.name.replace(/^Идеал /, ""))}</b><em>${s.xp} xp${s.inf ? ` · Inf ${s.inf}` : ""}${lock ? ` <i class="fa-solid fa-lock"></i>` : ""}</em></div>`;
  }).join("");
  const next = stages[cur + 1], now = stages[cur];
  const nextBox = next ? `<div class="nlt-next">
      <div class="nlt-next-t"><small>Следующая — Стадия ${next.stage}</small><b>${esc(next.name)}</b>
        <span><i class="fa-solid fa-flask"></i>${esc(next.sample)}</span>
        <span><i class="fa-solid fa-lock${next.inf && infT < next.inf ? "" : "-open"}"></i>${esc(next.req)}${next.inf && infT < next.inf ? ` (у персонажа Inf ${infT})` : ""}</span>
        <span class="gain"><i class="fa-solid fa-gift"></i>${esc(next.gain)}</span></div>
      <button type="button" data-nl="necro" data-d="1"><i class="fa-solid fa-arrow-up"></i>Пройти · ${next.xp} xp</button></div>`
    : `<div class="nlt-next done"><div class="nlt-next-t"><small>Путь пройден</small><b>Идеал Вечности достигнут</b><span>${esc(now?.gain || "")}</span></div></div>`;
  return card("necro", "fa-microchip", `Стадии Некрокузнеца <small>${cur}/5</small>`,
    `<div class="nlt-track" style="--pf:${prog}">${nodes}</div>${nextBox}${hackSection(actor)}`,
    `<a class="nlt-tool" data-nl="necro" data-d="-1" ${cur <= 0 ? "disabled" : ""} data-tooltip="Откатить Стадию"><i class="fa-solid fa-rotate-left"></i></a>${help("necro")}`, true);
}

// ── Слушатели ─────────────────────────────────────────────────────────────
function wire(app, root, actor, NL) {
  const editable = app.isEditable;
  root.querySelectorAll("[data-guide]").forEach(el => el.addEventListener("click", ev => { ev.preventDefault(); guide(actor, el.dataset.guide); }));
  root.querySelectorAll("[data-jump]").forEach(el => el.addEventListener("click", ev => {
    ev.preventDefault();
    const c = root.querySelector(`[data-card="${el.dataset.jump}"]`);
    if (!c) return;
    c.scrollIntoView({ block: "nearest", behavior: "smooth" });
    c.classList.remove("flash"); void c.offsetWidth; c.classList.add("flash");
  }));
  const on = (sel, fn) => root.querySelectorAll(sel).forEach(el => el.addEventListener("click", ev => {
    ev.preventDefault();
    if (el.disabled || el.hasAttribute("disabled") || !editable) return;
    fn(el.dataset, el);
  }));
  if (!editable) root.querySelectorAll("button, input, select").forEach(el => { el.disabled = true; });

  on('[data-nl="origin"]', () => pickOrigin(actor));
  // Двигатель элитки
  if (eliteResList(actor).length) {
    const resolveEngine = (d, el) => eliteRes(actor, d.elite || el?.closest?.("[data-elite]")?.dataset?.elite);
    on('[data-nl="res"]', (d, el) => { const er = resolveEngine(d, el); if (er) setRes(actor, er, resValue(actor, er) + Number(d.d)); });
    on('[data-nl="res-full"]', (d, el) => {
      const er = resolveEngine(d, el);
      if (!er) return;
      if (er.eliteName === "Повелитель Когтя") resetClaw(actor);
      else setRes(actor, er, er.max(actor));
    });
    if (isClawLord(actor)) wireClaw(root, actor, on);
    wireEliteConsole(root, actor, on);
    on("[data-res-set]", (d, el) => {
      const er = resolveEngine(d, el);
      if (!er) return;
      const n = Number(d.resSet);
      setRes(actor, er, resValue(actor, er) === n ? n - 1 : n);
    });
    on('[data-nl="blink"]', () => warpBlink(actor));
  }
  on('[data-nl="baptism"]', () => baptize(actor));
  wireNecroConsole(on, actor);
  root.querySelector(".nlt-title input")?.addEventListener("change", ev => setNl(actor, { title: ev.target.value.trim() }));
  on('[data-nl="widget"]', () => import("./widget.mjs").then(m => m.toggleNightWidget(true)));
  on('[data-nl="terror"]', () => import("./widget.mjs").then(m => m.openCreateTerror(actor)));
  on('[data-nl="spend-terror"]', () => import("./widget.mjs").then(m => m.openSpendTerror(actor)));
  on('[data-nl="lightsupp"]', async () => {
    const lightSupp = actor.items.find(i => i.type === "gear" && /Глушитель Света/i.test(i.name));
    const qty = Number(lightSupp?.system?.quantity ?? 0);
    if (lightSupp && qty < 1) return ui.notifications.warn("Глушители Света закончились.");
    const dur = await new Roll("1d5").evaluate();
    const ok = await nightOp({ light: "dark", usedPush: sceneKey(actor, "lightsupp"), reason: `Глушитель Света (${actor.name}): ${dur.total} раунд.`, logAlways: true });
    if (!ok) return;
    if (lightSupp && qty > 0) await lightSupp.update({ "system.quantity": qty - 1 });
    ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [dur], content: nightCard("Глушитель Света", `${esc(actor.name)} бросает гранату «Глушитель Света»: все источники света в <b>10 м</b> гаснут на <b>${dur.total} Раунд(ов)</b> (осталось: ${Math.max(0, qty - 1)} шт.).`) });
  });
  on('[data-nl="title-call"]', async () => {
    const ok = await nightOp({ used: sceneKey(actor, "title") });
    if (!ok) return;
    say(actor, `«${nlFlags(actor).title}»`, `${esc(actor.name)} называет себя. Враг, слышавший о нём, проходит <b>тест Страха +0</b>.`);
  });

  // Таланты Ужаса и Охоты
  on('[data-nl="killlight"]', () => killTheLight(actor));
  on('[data-nl="harvest"]', async () => {
    const ok = await nightOp({ terror: 1, used: combatKey(actor, "harvest"), reason: `Жатва Криков (${actor.name})` });
    if (!ok) return;
    say(actor, "Жатва Криков", `Сломленный враг пал от руки ${esc(actor.name)}: Ужас сцены <b>+1</b>.`);
  });
  on('[data-nl="raise"]', async () => {
    const top = [...nlFlags(actor).trophies].sort((a, b) => (Number(b.inf) || 0) - (Number(a.inf) || 0))[0];
    const ok = await nightOp({ used: sceneKey(actor, "raise") });
    if (!ok) return;
    say(actor, "Свежёванный трофей", `${esc(actor.name)} поднимает «${esc(top?.name)}». Враги в 10 м с Inf ниже <b>${Number(top?.inf) || 0}</b> проходят <b>тест Страха (1)</b>.`);
  });
  on('[data-nl="vox"]', async () => {
    const ok = await nightOp({ usedPush: sceneKey(actor, "vox") });
    if (!ok) return;
    say(actor, "Вокс-визг", `Вражеские персонажи в 20 м проходят <b>тест Шока${hasTalent(actor, "Vox Scream") ? " −10" : " +0"}</b>.${hasTalent(actor, "Vox Scream") && sceneState().terror >= 3 ? " Ужас 3+: до конца следующего Раунда вражеские офицеры не отдают приказов по воксу, Командное Присутствие — 10 м." : ""}`);
  });
  on('[data-nl="lord"]', async () => {
    const ok = await nightOp({ terror: { set: Math.max(3, sceneState().terror) }, reason: `Повелитель Страха (${actor.name})` });
    if (!ok) return;
    await setNl(actor, { once: { ...(nlFlags(actor).once || {}), lord: new Date().toDateString() } });
    say(actor, "Повелитель Страха", `Бой начинается с <b>Ужасом 3</b>. Пороги для Когтя ${esc(actor.name)} — 2/5/8 (выставьте в виджете).`);
  });
  on('[data-nl="suppress"]', async () => {
    const ok = await nightOp({ terror: -2, used: sceneKey(actor, "suppress"), reason: `Повелитель Страха: Подавление (${actor.name})` });
    if (!ok) return;
    say(actor, "Повелитель Страха", `${esc(actor.name)} тратит <b>2 Ужаса</b>: выбранный вражеский отряд или Орда немедленно проходит <b>тест Подавления</b>.`);
  });

  // Таланты Рока
  on('[data-nl="foreseen"]', async () => {
    await nightOp({ used: `foreseen:${actor.id}:${game.combat?.id || "-"}` });
    await actor.update({ "system.insanity.value": (Number(actor.system.insanity?.value) || 0) + 1 });
    say(actor, "Предвиденный Удар", `${esc(actor.name)} уже видел этот удар во сне: атакующий <b>перебрасывает попадание и берёт худший результат</b>. Цена — <b>+1 Безумие</b>.`);
  });
  on('[data-nl="seer"]', () => say(actor, "Видящий Смерть", `${esc(actor.name)} смотрит на союзника и видит, падёт ли тот в этом бою. <b>ГМ отвечает честно.</b> Раз за бой.`));
  on('[data-nl="refuse"]', async () => {
    const ok = await DialogV2().confirm({ window: { title: "Отказ от Судьбы" }, classes: ["warhammer-dbc"], content: `<p>Раз за кампанию: ГМ меняет одну деталь видения смерти. Цена — Ментальная Травма (корбук, стр. 473) и <b>1d10 Порчи</b>.</p>` });
    if (!ok) return;
    const r = await new Roll("1d10").evaluate();
    await actor.update({ "system.corruption.value": (Number(actor.system.corruption?.value) || 0) + r.total });
    await setNl(actor, { once: { ...(nlFlags(actor).once || {}), refuse: true } });
    ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [r], content: nightCard("Отказ от Судьбы", `${esc(actor.name)} спорит с даром отца. <b>+${r.total} Порчи</b> и Ментальная Травма (стр. 473).`) });
  });

  // Приговоры
  on('[data-nl="sent-new"]', () => newSentence(actor));
  on('[data-nl="sent-done"]', d => closeSentence(actor, d.id, true));
  on('[data-nl="sent-fail"]', d => closeSentence(actor, d.id, false));
  on('[data-nl="sent-del"]', d => setNl(actor, { sentences: nlFlags(actor).sentences.filter(s => s.id !== d.id) }));

  // Трофеи
  on('[data-nl="tr-add"]', () => {
    const tgt = [...game.user.targets][0]?.actor;
    const inf = Number(tgt?.system?.characteristics?.inf?.total) || 0;
    setNl(actor, { trophies: [...nlFlags(actor).trophies, { name: tgt ? `Трофей: ${tgt.name}` : "Новый трофей", inf, famous: false, head: false }] });
  });
  root.querySelectorAll("[data-tr]").forEach(el => el.addEventListener("change", () => {
    const list = foundry.utils.deepClone(nlFlags(actor).trophies), t = list[Number(el.dataset.tr)];
    if (!t) return;
    t[el.dataset.k] = el.type === "checkbox" ? el.checked : el.type === "number" ? Number(el.value) || 0 : el.value;
    setNl(actor, { trophies: list });
  }));
  on('[data-nl="tr-del"]', d => setNl(actor, { trophies: nlFlags(actor).trophies.filter((_, i) => i !== Number(d.i)) }));
  on('[data-nl="tr-lose"]', async d => {
    const t = nlFlags(actor).trophies[Number(d.i)];
    await setNl(actor, { trophies: nlFlags(actor).trophies.filter((_, i) => i !== Number(d.i)) });
    await infDelta(actor, -1);
    say(actor, "Трофей потерян", `${esc(actor.name)} лишился трофея «${esc(t?.name)}»: <b>−1 ${infName(actor)}</b>.`);
  });
  on('[data-nl="tr-scene"]', async () => {
    const n = trophyStats(actor).terror;
    const ok = await nightOp({ terror: n, used: sceneKey(actor, "trophy"), reason: `Трофеи ${actor.name}` });
    if (!ok) return;
    say(actor, "Трофеи на виду", `Враги видят трофеи ${esc(actor.name)}: Ужас сцены <b>+${n}</b>.`);
  });

  // Видения
  on('[data-nl="vis-roll"]', () => rollVision(actor, NL));
  on('[data-nl="vis-spent"]', () => { const v = nlFlags(actor).vision; setNl(actor, { vision: { ...v, spent: !v.spent } }); });
  on('[data-nl="vis-clear"]', () => setNl(actor, { vision: null }));
  on('[data-nl="living"]', () => {
    const v = NL.visions.find(x => x.roll === nlFlags(actor).vision?.roll);
    setNl(actor, { vision: { ...nlFlags(actor).vision, spent: true } });
    say(actor, "Жить по Видению", `Сцена из видения «${esc(v?.name)}» наступила: <b>Преимущество на все тесты</b> до конца сцены.`);
  });

  // Некрокузнец
  on('[data-nl="necro"]', d => necroStep(actor, NL, Number(d.d)));
}

// ── Действия ──────────────────────────────────────────────────────────────
/** Inf зовётся Влиянием у вставших на Путь Трона (гл. V). */
const infName = (actor) => nlPath(actor) === "loyal" ? "Влияние" : "Бесчестие";
async function infDelta(actor, d) {
  const inf = actor.system?.characteristics?.inf || {};
  return actor.update({ "system.characteristics.inf.base": Math.max(0, (Number(inf.base) || 0) + d) });
}

/** Происхождение / Путь во тьму: выбор или d10 (кровь — Происхождение, Приёмный Сын — Путь во тьму). */
async function pickOrigin(actor) {
  const cloaked = isCloaked(actor), list = originsFor(cloaked), cur = nlFlags(actor).origin;
  const key = await DialogV2().wait({
    window: { title: cloaked ? "Путь во тьму" : "Происхождение", icon: "fa-solid fa-location-dot" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<div class="nlw-dlg"><div class="nlw-list">${list.map(o => `<label class="nlw-act"><input type="radio" name="nlo" value="${o.key}" ${o.key === cur ? "checked" : ""}/>
      <b>${esc(o.roll)} · ${esc(o.name)}</b><span>${esc(o.text)}</span></label>`).join("")}</div></div>`,
    buttons: [
      { action: "roll", label: "Бросить d10", icon: "fa-solid fa-dice-d10", callback: () => "roll" },
      { action: "ok", label: "Выбрать", icon: "fa-solid fa-check", default: true, callback: (ev, btn) => btn.form.elements.nlo?.value || null }
    ]
  });
  if (!key) return;
  let o = nlOrigin(key);
  if (key === "roll") {
    const r = await new Roll("1d10").evaluate();
    o = originByRoll(list, r.total);
    await r.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${cloaked ? "Путь во тьму" : "Происхождение"}: ${o?.name || "—"}` });
  }
  if (!o) return;
  const old = actor.items.filter(i => i.getFlag(SYS, "nlOrigin"));
  if (old.length) await actor.deleteEmbeddedDocuments("Item", old.map(i => i.id));
  await actor.createEmbeddedDocuments("Item", [originTraitData(o)]);
  await setNl(actor, { origin: o.key });
  ui.notifications.info(`«${o.name}»: черта с прибавками выдана. Навыки и таланты Происхождения добавьте в РАЗВИТИИ.`);
}

/** Кровавое Крещение Приёмного Сына (гл. III): штраф снят, +1 Inf. */
async function baptize(actor, viaSentence = "") {
  const ok = await DialogV2().confirm({ window: { title: "Кровавое Крещение" }, classes: ["warhammer-dbc"],
    content: `<p>${viaSentence ? `Приговор «${esc(viaSentence)}» исполнен на глазах Когтя?` : "Приёмный Сын исполнил первый Приговор на глазах Когтя или казнил бывшего брата из прежнего Легиона?"}</p><p>Штраф трейта «Приёмный Сын» пропадает, персонаж получает <b>+1 Inf</b>.</p>` });
  if (!ok) return;
  await setNl(actor, { baptized: true });
  await infDelta(actor, 1);
  say(actor, "Кровавое Крещение", `${esc(actor.name)} больше не чужак: Коготь впервые называет его по-нострамски. <b>+1 Inf</b>, штраф к Charm и Command с сынами Нострамо снят.`);
}

/** Варп-Рывок Крылатого Ужаса (Revised): A.b×3 м, первый бесплатен, дальше W+0 (провал — +1 Порча и смещение 1d5 м). */
async function warpBlink(actor) {
  const key = sceneKey(actor, "blink"), n = sceneState().used.filter(u => u === key).length;
  await nightOp({ usedPush: key });
  const reach = (Number(actor.system?.characteristics?.ag?.bonus) || 0) * 3;
  if (!n) return say(actor, "Варп-Рывок", `${esc(actor.name)} Полудействием ныряет в тень и выходит в пределах <b>${reach} м</b> (без Свободных Атак). Если цель первой рукопашной атаки не замечала его до Рывка — <b>+20 и нельзя Избегать</b> (в 1-м Раунде — Врасплох).`);
  const { evalTest, testOpts } = await import("../helpers/test.mjs");
  const target = Number(actor.system?.characteristics?.wp?.total) || 0;
  const roll = await new Roll("1d100").evaluate();
  const t = evalTest(roll.total, target, testOpts(actor, "wp"));
  const rolls = [roll];
  let scatter = "";
  if (!t.success) {
    await actor.update({ "system.corruption.value": (Number(actor.system.corruption?.value) || 0) + 1 });
    const sc = await new Roll("1d5").evaluate();
    rolls.push(sc);
    scatter = ` и смещение на <b>${sc.total} м</b>`;
  }
  ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), rolls, content: nightCard(`Варп-Рывок №${n + 1}`,
    `Выход в пределах <b>${reach} м</b>. W+0 → Предел <b>${target}</b>, бросок <b>${roll.total}</b>: ${t.success ? `<span class="ok">Варп отпустил</span>` : `<span class="bad">Варп взял своё — <b>+1 Порча</b>${scatter}</span>`}`) });
}

/** Убить Свет: BS+10 (фонарь) или Tech-Use+0 (щиток) → сцена на шаг темнее. */
export async function killTheLight(actor) {
  const mode = await DialogV2().wait({
    window: { title: "Убить Свет", icon: "fa-solid fa-lightbulb" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: "<p>Выберите способ погасить свет (Liber Noctis, гл. IV):</p>",
    buttons: [
      { action: "bs", label: "Выстрел по фонарю (BS+10)", default: true },
      { action: "tech", label: "Перерубить щиток (Tech-Use+0)" }
    ]
  });
  if (!mode) return;
  const { evalTest, testOpts } = await import("../helpers/test.mjs");
  const isTech = mode === "tech";
  const rawTech = actor.system?.skills?.techUse?.total;
  const techFallback = (Number(actor.system?.characteristics?.int?.total) || 0) - 20;
  const techTarget = rawTech !== undefined && rawTech !== null && rawTech !== "" && typeof rawTech !== "boolean" && Number.isFinite(Number(rawTech))
    ? Number(rawTech)
    : techFallback;
  const target = isTech
    ? techTarget
    : ((Number(actor.system?.characteristics?.bs?.total) || 0) + 10);
  const label = isTech ? "Tech-Use+0" : "BS+10";
  const roll = await new Roll("1d100").evaluate();
  const t = evalTest(roll.total, target, testOpts(actor, isTech ? "int" : "bs"));
  const cur = sceneState().light, next = LIGHT_ORDER[Math.min(LIGHT_ORDER.length - 1, LIGHT_ORDER.indexOf(cur) + 1)];
  if (t.success) await nightOp({ light: next, reason: `Убить Свет (${actor.name}): ${LIGHT[next].label}`, logAlways: true });
  ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [roll], content: nightCard("Убить Свет",
    `${label} → Предел <b>${target}</b>, бросок <b>${roll.total}</b>: ${t.success ? `<span class="ok">свет гаснет — ${LIGHT[cur]?.label || cur} → <b>${LIGHT[next].label}</b></span>` : `<span class="bad">промах, свет горит</span>`}`) });
}

/** Видение сессии; Взгляд Отца — два броска, второе уходит ГМу. */
async function rollVision(actor, NL) {
  const twice = hasTalent(actor, "Father's Sight");
  const rolls = [await new Roll("1d10").evaluate(), ...(twice ? [await new Roll("1d10").evaluate()] : [])];
  const vs = rolls.map(r => NL.visions.find(x => x.roll === r.total));
  let pick = 0;
  if (twice) {
    const choice = await DialogV2().wait({ window: { title: "Взгляд Отца" }, classes: ["warhammer-dbc"], rejectClose: false,
      content: `<p>Выберите видение. Второе ГМ держит в тайне.</p>`,
      buttons: vs.map((v, i) => ({ action: `v${i}`, label: `${v.roll}. ${v.name}`, callback: () => i })) });
    if (choice == null || typeof choice !== "number") return;
    pick = choice;
  }
  const v = vs[pick];
  await setNl(actor, { vision: { roll: v.roll, spent: false, at: Date.now() } });
  const gm = ChatMessage.getWhisperRecipients("GM").map(u => u.id);
  ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [rolls[pick]], whisper: [...gm, game.user.id],
    content: nightCard(`Видение: ${v.name}`, `<b>${v.roll}</b> — ${esc(v.text)}`) });
  if (twice) {
    const o = vs[1 - pick];
    ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), whisper: gm,
      content: nightCard(`Тайное видение ${actor.name}: ${o.name}`, `<b>${o.roll}</b> — ${esc(o.text)}<br><i>Взгляд Отца: ГМ может однажды обратить его в правду.</i>`) });
  }
}

export async function newSentence(actor) {
  const tok = [...game.user.targets][0], tgt = tok?.actor;
  const inf = Number(tgt?.system?.characteristics?.inf?.total) || 0;
  const herald = hasTalent(actor, "Herald of Judgement"), minInf = herald ? 10 : 20;
  const res = await DialogV2().prompt({
    window: { title: "Вынести Приговор", icon: "fa-solid fa-gavel" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<div class="nlw-dlg">
      <div class="nlw-row"><label>Цель</label><input name="target" value="${esc(tgt?.name || "")}" placeholder="Имя (или выберите цель токеном)"/></div>
      ${tgt && inf < minInf ? `<p class="nlw-warn">У цели Inf ${inf}: казнь безымянного Приговором не считается (нужно Inf ${minInf}+).</p>` : ""}
      <div class="nlw-row"><label>Преступление</label><input name="crime"/></div>
      <div class="nlw-row"><label>Способ казни</label><input name="method"/></div>
      <label class="nlw-chk"><input type="checkbox" name="announce" checked/> Огласить в чат (цель должна узнать о Приговоре)</label></div>`,
    ok: { label: "Вынести", callback: (ev, btn) => Object.fromEntries(new FormData(btn.form)) }
  });
  if (!res?.target) return;
  const s = { id: foundry.utils.randomID(), target: res.target.trim(), crime: res.crime, method: res.method, status: "open",
    actorUuid: tgt && tgt.name === res.target.trim() ? tgt.uuid : "", tokenUuid: tok && tgt?.name === res.target.trim() ? tok.document.uuid : "" };
  await setNl(actor, { sentences: [...nlFlags(actor).sentences, s] });
  if (res.announce) say(actor, `Приговор: ${s.target}`,
    `<i>Преступление:</i> ${esc(s.crime || "известно цели")}. <i>Казнь:</i> ${esc(s.method || "смерть")}.<br>Атаки ${esc(actor.name)} по цели <b>+10</b>; цель получает <b>−10</b> к тестам Страха перед Повелителями Ночи.${herald ? "<br>Глас Приговора: цель сразу проходит <b>тест Страха (1)</b>." : ""}`);
}

async function closeSentence(actor, id, done) {
  const list = foundry.utils.deepClone(nlFlags(actor).sentences), s = list.find(x => x.id === id);
  if (!s) return;
  s.status = done ? "done" : "failed";
  await setNl(actor, { sentences: list });
  const vision7 = done && nlFlags(actor).vision?.roll === 7 && !nlFlags(actor).vision?.spent;
  const infGain = done ? (vision7 ? 2 : 1) : -1;
  await infDelta(actor, infGain);
  if (vision7) await setNl(actor, { vision: { ...nlFlags(actor).vision, spent: true } });
  if (!done) return say(actor, "Приговор провален", `${esc(s.target)} ускользнул от суда. ${esc(actor.name)}: <b>−1 ${infName(actor)}</b>.`);
  await nightOp({ terror: 3, reason: `Приговор исполнен: ${s.target}` });
  // Очки Бесчестия: Обещание Палача (гл. IV) и Путь Ренегата (гл. V, за настоящее преступление — решает ГМ).
  const renegade = nlPath(actor) === "renegade";
  const ipSrc = [hasTalent(actor, "Executioner's Promise") && "Обещание Палача", renegade && "Путь Ренегата"].filter(Boolean);
  let extra = "";
  if (ipSrc.length) {
    const max = Math.max(0, Number(actor.system.fate?.max) || 0), cur = Number(actor.system.fate?.value) || 0;
    const next = Math.min(max, cur + ipSrc.length);
    if (next > cur) await actor.update({ "system.fate.value": next });
    extra = ` ${ipSrc.join(" и ")}: <b>+${ipSrc.length} Очк${ipSrc.length > 1 ? "а" : "о"} Бесчестия</b>${renegade ? " (Ренегат — если преступление было настоящим, решает ГМ)" : ""}.`;
  }
  say(actor, "Приговор исполнен", `${esc(s.target)} казнён: ${esc(s.method || "как обещано")}. ${esc(actor.name)}: <b>+${infGain} ${infName(actor)}</b>${vision7 ? " (Видение «Голос отца»)" : ""}, сцена: <b>+3 Ужаса</b>.${extra}`);
  if (isCloaked(actor) && !nlFlags(actor).baptized) baptize(actor, s.target);
}

async function necroStep(actor, NL, d) {
  const cur = Number(nlFlags(actor).necroStage) || 0, next = Math.max(0, Math.min(5, cur + d));
  if (next === cur) return;
  const { NL_NECRO_GRANTS } = await import("./library.mjs");
  if (d > 0) {
    const s = NL.necroStages[next];
    const infT = Number(actor.system?.characteristics?.inf?.total) || 0;
    const ok = await DialogV2().confirm({ window: { title: `Стадия ${next}: ${s.name}` }, classes: ["warhammer-dbc"],
      content: `<p><b>Стоимость:</b> ${s.xp} xp.</p><p><b>Требования:</b> ${esc(s.req)}${s.inf && infT < s.inf ? ` <span class="nlw-warn">(у персонажа Inf ${infT})</span>` : ""}</p><p><b>Образец:</b> ${esc(s.sample)}</p><p><b>Даёт:</b> ${esc(s.gain)}</p><p><b>Пустая Оболочка (Изъян):</b> +1d5 Безумия${next === 3 || next === 5 ? ", −1 к максимуму Очков Бесчестия/Судьбы (минимум 1)" : ""}.</p><p class="nlw-hint">Черты Стадии (Machine, Unnatural, новые трейты) выдаются автоматически. Опыт спишите во вкладке РАЗВИТИЕ.</p>` });
    if (!ok) return;
    const add = (NL_NECRO_GRANTS[next] || []).filter(t => !actor.items.some(i => i.name === t.name))
      .map(({ folder, folderParent, ...data }) => ({ ...data, flags: { [SYS]: { nlNecro: next } } })); // eslint-disable-line no-unused-vars
    if (add.length) await actor.createEmbeddedDocuments("Item", add);
    // Пустая Оболочка (Revised гл. VI): +1d5 Безумия на каждой Стадии; на Стадии 3 и 5 −1 макс. ОБ/ОС (мин. 1).
    const insRoll = await new Roll("1d5").evaluate();
    const upd = { "system.insanity.value": (Number(actor.system?.insanity?.value) || 0) + insRoll.total };
    if (next === 3 || next === 5) {
      const curMod = Number(actor.getFlag?.(SYS, "fateMaxMod")) || 0;
      const fMax = Number(actor.system?.fate?.max) || 1;
      const newMax = Math.max(1, fMax - 1);
      upd[`flags.${SYS}.fateMaxMod`] = curMod - 1;
      if ((Number(actor.system?.fate?.value) || 0) > newMax) upd["system.fate.value"] = newMax;
    }
    await actor.update(upd);
    ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [insRoll], content: nightCard(`Стадия ${next}: ${s.name}`,
      `${esc(actor.name)} проходит Стадию ${next}. <b>Пустая Оболочка:</b> +${insRoll.total} Безумия${next === 3 || next === 5 ? ", максимум Очков Бесчестия/Судьбы −1 (минимум 1)" : ""}.`) });
  } else {
    const names = new Set((NL_NECRO_GRANTS[cur] || []).map(t => t.name));
    const gone = actor.items.filter(i => Number(i.getFlag(SYS, "nlNecro")) === cur || (names.has(i.name) && i.type === "trait" && !i.getFlag(SYS, "nlNecro")));
    if (gone.length) await actor.deleteEmbeddedDocuments("Item", gone.map(i => i.id));
    if (cur === 3 || cur === 5) {
      const curMod = Number(actor.getFlag?.(SYS, "fateMaxMod")) || 0;
      if (curMod < 0) await actor.update({ [`flags.${SYS}.fateMaxMod`]: curMod + 1 });
    }
  }
  await setNl(actor, { necroStage: next });
}

/** Перерисовать вкладку без полного рендера листа (после изменения сцены). */
export function refreshNightTabs() {
  for (const app of new Set([...Object.values(ui.windows), ...foundry.applications.instances.values()])) {
    // element листа — <form>: у формы [0] — первое поле ввода, поэтому сначала проверяем HTMLElement.
    const el = !app._nightTabRendered ? null : app.element instanceof HTMLElement ? app.element : app.element?.[0];
    const root = el?.querySelector?.(".nlt-root");
    if (root) renderNightTab(app, root);
  }
}
