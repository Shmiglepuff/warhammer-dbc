// module/nightlords/tab-render.mjs
// HTML-шаблоны и ключи состояния вкладки «НОЧЬ» (Liber Noctis).
// Ключи сцены/боя привязаны к `actor.uuid || actor.id` для изоляции несвязанных токенов.

import {
  LIGHT, nlFlags, openSentences, trophyStats, hasTalent, nlBlood, nlCulture,
  isCloaked, isServant, isNecrosmith, nlPath, sceneState, esc, eliteResList, resValue
} from "./core.mjs";
import { hackSection } from "./necro-hack.mjs";
import { clawSection } from "./claw-lord.mjs";
import { eliteConsole } from "./elite-consoles.mjs";
import { nlOrigin } from "./chargen.mjs";
import { gi } from "../helpers/gi.mjs";
import { actorEliteList } from "../helpers/elites.mjs";

const PATH_LABEL = { loyal: ["Путь Трона", "imperial-crown"], renegade: ["Путь Ренегата", "death-skull"], chaos: ["Путь Хаоса", "vortex"] };
const STATUS = { open: "Открыт", done: "Исполнен", failed: "Провален" };

const actorKey = (actor) => actor?.uuid || actor?.id || "";
export const sceneKey = (actor, what) => `${what}:${actorKey(actor)}`;
export const usedInScene = (actor, what) => sceneState().used.includes(sceneKey(actor, what));
export const combatKey = (actor, what) => `${what}:${actorKey(actor)}:${game.combat?.id || "-"}:${game.combat?.round ?? 0}`;
export const battleKey = (actor, what) => `${what}:${actorKey(actor)}:${game.combat?.id || "-"}`;
export const foreseenKey = (actor) => battleKey(actor, "foreseen");

const help = (section) => `<a class="nlt-help" data-guide="${section}" data-tooltip="Правила — Кодекс Ночи"><i class="fa-solid fa-circle-question"></i></a>`;
/** Видения: кровь Нострамо или Призванный Видением (Путь во тьму, d10 = 10). */
const seesVisions = (actor) => nlBlood(actor) || nlOrigin(nlFlags(actor).origin)?.name === "Призванный Видением";
const card = (key, icon, title, body, tools = "", wide = false) =>
  `<section class="nlt-card ${wide ? "wide" : ""}" data-card="${key}"><h3><i class="fa-solid ${icon}"></i><span>${title}</span>${tools}</h3><div class="nlt-body">${body}</div></section>`;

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

function eliteCard(actor, selected) {
  const list = eliteResList(actor).filter(r => !selected || r.eliteName === selected);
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
  if (hasTalent(actor, "Harvest of Screams")) btn.push(b("harvest", "wheat", "Жатва Криков", { off: st.used.includes(combatKey(actor, "harvest")), tip: "Убил врага, провалившего Страх/Шок: +1 Ужас, раз за Раунд" }));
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
    if (hasTalent(actor, "Foreseen Blow")) btn.push(b("foreseen", "checked-shield", "Предвиденный Удар", { off: st.used.includes(foreseenKey(actor)), tip: "Раз за бой: атакующий перебрасывает попадание и берёт худшее. +1 Безумие" }));
    if (hasTalent(actor, "Death-Seer")) btn.push(b("seer", "hourglass", "Видящий Смерть", { off: st.used.includes(battleKey(actor, "seer")), tip: "Раз за бой: взгляд на союзника — ГМ честно отвечает, падёт ли тот в этом бою" }));
    if (hasTalent(actor, "Refuse the Doom")) btn.push(b("refuse", "hand", "Отказ от Судьбы", { off: !!once.refuse, tip: "Раз за кампанию: 1d10 Порчи и Ментальная Травма" }));
  }
  const sh = Number(st.shift || 0);
  const meter = `<div class="nlt-meter" data-tooltip="Ужас сцены 0–10 (пороги ${3 + sh}/${6 + sh}/${9 + sh}): растёт от действий Повелителей Ночи, гаснет на 1 за Раунд без нового ужаса">${Array.from({ length: 10 }, (_, i) => `<i class="${i < st.terror ? "on" : ""} ${[3 + sh, 6 + sh, 9 + sh].includes(i + 1) ? "hi" : ""}"></i>`).join("")}</div>`;
  return card("terror", "fa-skull", `Ужас сцены <b class="nlt-terror">${st.terror}</b> <small>${light.label}</small>`,
    `${meter}<div class="nlt-btns nlt-acts">${btn.join("") || `<p class="nlt-hint">Нет активных талантов.</p>`}</div>`,
    `<a class="nlt-tool" data-nl="widget" data-tooltip="Открыть виджет «НОЧЬ»"><i class="fa-solid fa-moon"></i></a>${help("terror")}`);
}

function sentenceCard(actor, f) {
  const max = hasTalent(actor, "Executioner's Promise") ? 2 : 1;
  const open = openSentences(actor).length;
  const list = [...f.sentences].sort((a, b) => (a.status === "open" ? 0 : 1) - (b.status === "open" ? 0 : 1)).slice(0, 8);
  const rows = list.map(s => `<div class="nlt-row-card st-${s.status}">
      <div class="h"><b>${esc(s.target)}</b><em>${STATUS[s.status] || s.status}</em>
        <a data-nl="sent-del" data-id="${esc(s.id)}" data-tooltip="Удалить запись"><i class="fa-solid fa-xmark"></i></a></div>
      ${s.crime || s.method ? `<div class="b">${s.crime ? `<span><i>За:</i> ${esc(s.crime)}</span>` : ""}${s.method ? `<span><i>Казнь:</i> ${esc(s.method)}</span>` : ""}</div>` : ""}
      ${s.status === "open" ? `<div class="f"><button type="button" data-nl="sent-done" data-id="${esc(s.id)}"><i class="fa-solid fa-skull"></i>Казнён</button>
        <button type="button" data-nl="sent-fail" data-id="${esc(s.id)}"><i class="fa-solid fa-person-running"></i>Ускользнул</button></div>` : ""}</div>`).join("");
  return card("sent", "fa-gavel", `Приговоры <small>${open}/${max}</small>`,
    rows || `<p class="nlt-hint">Выберите цель токеном и вынесите Приговор: +10 к атакам по ней, −10 к её Страху.</p>`,
    `<a class="nlt-tool" data-nl="sent-new" ${open >= max ? "disabled" : ""} data-tooltip="Вынести Приговор"><i class="fa-solid fa-plus"></i></a>${help("judge")}`);
}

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

function visionCard(actor, f, NL) {
  const v = f.vision, cur = v && NL.visions.find(x => x.roll === v.roll);
  const living = hasTalent(actor, "Living the Vision");
  return card("vision", "fa-eye", "Видение сессии",
    `${cur ? `<div class="nlt-vision ${v.spent ? "spent" : ""}"><b>${cur.roll}. ${esc(cur.name)}</b><span>${esc(cur.text)}</span></div>` : `<p class="nlt-hint">В начале сессии проклятье крови показывает обрывок будущего.</p>`}
     <div class="nlt-btns"><button type="button" data-nl="vis-roll" data-tooltip="Бросок 1d20 по таблице «Видения Кёрза» (гл. IV)"><i class="fa-solid fa-dice-d20"></i>${hasTalent(actor, "Father's Sight") ? "Бросить d20 ×2" : "Бросить d20"}</button>
      ${cur ? `<button type="button" data-nl="${living && !v.spent ? "living" : "vis-spent"}"><i class="fa-solid fa-check"></i>${v.spent ? "Вернуть" : "Сбылось"}</button>
      <button type="button" data-nl="vis-clear" data-tooltip="Забыть видение"><i class="fa-solid fa-eraser"></i></button>` : ""}</div>`,
    help("visions"));
}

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

/** Собирает вкладку «Ночь» или один пульт для панели на вкладке способностей. */
export function renderNightTabHTML(actor, NL, selectedElite = null) {
  if (selectedElite === "Некрокузнец") return isNecrosmith(actor) ? necroCard(actor, nlFlags(actor), NL) : "";
  if (selectedElite) return eliteCard(actor, selectedElite);
  const f = nlFlags(actor);
  return `${head(actor, f)}
    <div class="nlt-board">
      <div class="nlt-col">${eliteCard(actor)}${terrorCard(actor, f)}${seesVisions(actor) ? visionCard(actor, f, NL) : ""}</div>
      <div class="nlt-col">${sentenceCard(actor, f)}${trophyCard(actor, f)}</div>
    </div>
    ${isNecrosmith(actor) ? necroCard(actor, f, NL) : ""}`;
}
