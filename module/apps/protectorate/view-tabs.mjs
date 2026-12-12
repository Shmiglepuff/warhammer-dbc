// module/apps/protectorate/view-tabs.mjs
// Правая колонка консоли Протектората: 6 вкладок (Баланс, Патент, Флот, События, Справка, ГМ).

import { RESOURCE_TYPES, RESOURCE_ICONS, TITHE_GRADES, TITHE_RATES } from "../../constants/star-system.mjs";
import {
  WARRANT_AGES, WARRANT_ORIGINS, WARRANT_PRIVILEGES, WARRANT_OBLIGATIONS,
  COLONY_TIERS, DYNASTY_EDICTS, SHIP_MAX_SUPPLIES
} from "../../constants/protectorate.mjs";
import { esc, ixSec, ixNote } from "../sector-ix.mjs";
import { RES_KEYS } from "./state.mjs";
import { computeShipResupplyCost, computeShipRepairCost } from "./cycle-math.mjs";
import { fmtCost, costChipsHtml } from "./dialogs.mjs";

const STAR_COLOR = {
  yellowDwarf: "#e9c46a", orangeDwarf: "#e09a52", redDwarf: "#c8553d", whiteStar: "#e8e2d0",
  blueGiant: "#8fb3d9", redGiant: "#b8442f", supergiant: "#f0dca0", whiteDwarf: "#d9dccf",
  neutronStar: "#a9c9d6", pulsar: "#9fd0d0", blackHole: "#7b4e8e", flareStar: "#d9822b",
  protostar: "#c2709a", variable: "#d9b26a"
};
export const starIco = (cls) => `<span class="ix-star" style="--c:${STAR_COLOR[cls] || "#e9c46a"}"><i></i></span>`;

export function renderProtectorateRightColumn({ D, snap, isGM, contracts, otherCosts, regions, dynasties, wAge, wOri }) {
  const st = snap.state;
  const maxBar = Math.max(1, ...RES_KEYS.flatMap(k => [snap.income[k] || 0, snap.expense[k] || 0]));
  const balGrp = (grp, title) => {
    const keys = RES_KEYS.filter(k => RESOURCE_TYPES[k].cat === grp);
    return `<div class="sx-balgrp"><h4>${title}</h4>${keys.map(k => {
      const inc = snap.income[k] || 0, exp = snap.expense[k] || 0, net = snap.net[k] || 0, stk = snap.stockpile[k] || 0;
      const wi = Math.round(inc / maxBar * 100), we = Math.round(exp / maxBar * 100);
      return `<div class="sx-bal px-bal ${net < 0 ? "neg" : ""}" data-tooltip="${esc(RESOURCE_TYPES[k].label)}: доход +${inc}, расход −${exp}, нетто ${net >= 0 ? "+" : ""}${net}, склад ${stk}">
        <img src="${RESOURCE_ICONS[k]}" alt=""/><span class="n">${RESOURCE_TYPES[k].label}</span>
        <span class="bars"><i class="inc" style="width:${wi}%"></i><i class="exp" style="width:${we}%"></i></span>
        <span class="v"><em class="inc">+${inc}</em><em class="exp">−${exp}</em><b>${net >= 0 ? "+" : ""}${net}</b></span>
        <span class="stk" data-tooltip="На складах Протектората"><i class="fa-solid fa-boxes-stacked"></i>${stk}</span>
      </div>`;
    }).join("")}</div>`;
  };

  const tabBal = `
    <div class="px-balsum ${snap.deficits.length ? "bad" : "ok"}">
      <i class="fa-solid ${snap.deficits.length ? "fa-triangle-exclamation" : "fa-circle-check"}"></i>
      <span>${snap.deficits.length
        ? `Дефицит цикла: ${snap.deficits.map(d => `${d.label} (−${d.amount}${d.covered ? ", покроет склад" : ", КРИТ"})`).join(", ")}`
        : "Экономика в профиците — все расходы и Десятина покрыты."}</span>
    </div>
    ${balGrp("product", "Продукция")}
    ${balGrp("raw", "Сырьё")}
    ${balGrp("other", "Прочие и редкие")}
    ${isGM ? `<div class="sx-btns"><button type="button" data-pact="stockpile-edit"><i class="fa-solid fa-boxes-stacked"></i>Править склады</button></div>` : ""}`;

  const tabWarrant = `
    ${ixSec("Патент Вольного Торговца", `
      <label class="sx-fld"><span>Возраст Патента (база ФП и слоты привилегий)</span>
        <select data-pfield="warrant.age" ${isGM ? "" : "disabled"}>
          ${Object.values(WARRANT_AGES).map(a => `<option value="${a.key}" ${st.warrant.age === a.key ? "selected" : ""}>${esc(a.label)} (ФП ${a.pf} · ${a.edictSlots} прив.)</option>`).join("")}
        </select>
      </label>
      <div class="px-hint">${esc(wAge.desc)}</div>
      <label class="sx-fld"><span>Происхождение Патента</span>
        <select data-pfield="warrant.origin" ${isGM ? "" : "disabled"}>
          ${Object.values(WARRANT_ORIGINS).map(o => `<option value="${o.key}" ${st.warrant.origin === o.key ? "selected" : ""}>${esc(o.label)} (+${o.pf} ФП)</option>`).join("")}
        </select>
      </label>
      <div class="px-hint">${esc(wOri.desc)}</div>
      <div class="px-w-lbl">Привилегии Патента (${st.warrant.privileges.length} / ${wAge.edictSlots})</div>
      <div class="px-checkgrid">${Object.values(WARRANT_PRIVILEGES).map(p => {
        const on = st.warrant.privileges.includes(p.key);
        return isGM
          ? `<a class="px-pill ${on ? "on" : ""}" data-pact="w-priv" data-key="${p.key}" data-tooltip="${esc(p.desc)}"><i class="fa-solid ${on ? "fa-check-square" : "fa-square"}"></i><span>${esc(p.label)}</span></a>`
          : `<span class="px-pill readonly ${on ? "on" : ""}" data-tooltip="${esc(p.desc)} (изменяет Мастер)"><i class="fa-solid ${on ? "fa-check-square" : "fa-square"}"></i><span>${esc(p.label)}</span></span>`;
      }).join("")}</div>
      <div class="px-w-lbl">Обязательства и Долги</div>
      <div class="px-checkgrid">${Object.values(WARRANT_OBLIGATIONS).map(o => {
        const on = st.warrant.obligations.includes(o.key);
        return isGM
          ? `<a class="px-pill obl ${on ? "on" : ""}" data-pact="w-obl" data-key="${o.key}" data-tooltip="${esc(o.desc)}"><i class="fa-solid ${on ? "fa-check-square" : "fa-square"}"></i><span>${esc(o.label)}</span></a>`
          : `<span class="px-pill obl readonly ${on ? "on" : ""}" data-tooltip="${esc(o.desc)} (изменяет Мастер)"><i class="fa-solid ${on ? "fa-check-square" : "fa-square"}"></i><span>${esc(o.label)}</span></span>`;
      }).join("")}</div>
      ${isGM ? `<div class="px-pf-edit">
        <span>Накопленный ФП (сделки/трофеи):</span>
        <button type="button" class="px-mini" data-pact="pf-delta" data-d="-1">−1</button>
        <b>${st.pf.earned >= 0 ? "+" : ""}${st.pf.earned}</b>
        <button type="button" class="px-mini" data-pact="pf-delta" data-d="1">+1</button>
        <button type="button" class="px-mini" data-pact="pf-delta" data-d="5">+5</button>
      </div>` : ""}`)}
    ${ixSec("Указы Правления", Object.entries(DYNASTY_EDICTS).map(([axisKey, axis]) => {
      const curKey = st.edicts[axisKey] || Object.keys(axis.options)[0];
      const curOpt = axis.options[curKey] || Object.values(axis.options)[0];
      return `<div class="px-edict">
        <div class="px-edict-head"><i class="fa-solid ${axis.icon}"></i><b>${esc(axis.label)}</b></div>
        <select data-pfield="edicts.${axisKey}" ${isGM ? "" : "disabled"}>
          ${Object.values(axis.options).map(o => `<option value="${o.key}" ${curKey === o.key ? "selected" : ""}>${esc(o.label)}</option>`).join("")}
        </select>
        <small>${esc(curOpt.desc)}</small>
      </div>`;
    }).join(""))}`;

  const tabFleet = `
    ${ixSec("Флот Династии", snap.fleet.length ? snap.fleet.map(sh => {
      const sysA = game.actors.get(sh.sysId);
      const inProt = !!sysA?.system?.inProtectorate;
      const sysView = snap.systems.find(s => s.id === sh.sysId);
      const hasYard = !!sysView?.bodies.some(b => b.hasShipyard);
      const supMax = Number(sh.suppliesMax) || SHIP_MAX_SUPPLIES;
      const resup = computeShipResupplyCost(sh.supplies, null, supMax);
      const rep = computeShipRepairCost(sh.hullValue, sh.hullMax, null, { hasShipyard: hasYard, repairDiscount: snap.mods.repairDiscount });
      return `<div class="px-contract px-shipcard">
        <header>
          <i class="fa-solid fa-rocket" style="color:var(--brass-hi)"></i>
          <b>${esc(sh.name)}</b>
          <em>${esc(sh.typeLabel)}</em>
        </header>
        <div class="px-ship-meta">
          <span><i class="fa-solid fa-location-dot"></i>${esc(sysA?.name || "Вне карты")}${inProt ? " (Протекторат)" : ""}</span>
          <span><i class="fa-solid fa-box"></i>Припасы: <b>${sh.supplies}/${supMax}</b> мес.</span>
          <span><i class="fa-solid fa-shield"></i>Корпус: <b>${sh.hullValue}/${sh.hullMax}</b></span>
        </div>
        <div class="px-cchips">${costChipsHtml(sh.upkeep, "cost")}</div>
        ${inProt && isGM ? `<div class="sx-btns">
          ${resup.months > 0 ? `<button type="button" data-pact="ship-resupply" data-ship="${sh.id}" data-sys="${sh.sysId}" data-tooltip="Пополнить на +${resup.months} мес. (${fmtCost(resup.cost)})"><i class="fa-solid fa-boxes-packing"></i>Припасы (${resup.cost.provisions} пров.)</button>` : ""}
          ${rep.points > 0 ? `<button type="button" data-pact="ship-repair" data-ship="${sh.id}" data-sys="${sh.sysId}" data-tooltip="Отремонтировать +${rep.points} прочн. (${fmtCost(rep.cost)})${hasYard ? " · скидка верфи" : ""}"><i class="fa-solid fa-wrench"></i>Ремонт (${fmtCost(rep.cost)})</button>` : ""}
        </div>` : ""}
      </div>`;
    }).join("") : ixNote("Кораблей игроков нет. Назначьте кораблю статус «Игрок» и поставьте его на карту сектора."), String(snap.fleet.length))}
    ${ixSec("Торговые контракты", `
      ${contracts.length ? contracts.map(c => `<div class="px-contract">
        <header><b>${esc(c.name || "Контракт")}</b>
          ${isGM ? `<a class="px-mini" data-pact="contract-edit" data-id="${c.id}" data-tooltip="Править"><i class="fa-solid fa-pen"></i></a>
                       <a class="px-mini bad" data-pact="contract-del" data-id="${c.id}" data-tooltip="Разорвать"><i class="fa-solid fa-xmark"></i></a>` : ""}
        </header>
        <div class="px-cchips">${costChipsHtml(c.cost, "cost")}${costChipsHtml(c.income, "gain")}</div>
        ${c.gain ? `<div class="px-cgain">${esc(c.gain)}</div>` : ""}
      </div>`).join("") : ixNote("Контрактов пока нет.")}
      ${isGM ? `<div class="sx-btns"><button type="button" data-pact="contract-add"><i class="fa-solid fa-file-signature"></i>Новый контракт</button></div>` : ""}`, String(contracts.length))}
    ${ixSec("Прочие траты за цикл", `<form data-pform="costs">
      <div class="px-costs">${RES_KEYS.map(k => `<label><img src="${RESOURCE_ICONS[k]}" alt=""/><span>${RESOURCE_TYPES[k].label}</span>
        <input type="number" min="0" name="c_${k}" value="${Number(otherCosts[k]) || 0}" ${isGM ? "" : "disabled"}/></label>`).join("")}</div>
      ${isGM ? `<div class="sx-btns"><button type="submit"><i class="fa-solid fa-floppy-disk"></i>Сохранить траты</button></div>` : ""}
    </form>`)}`;

  const tabCrises = `
    ${ixSec("Активные кризисы", `
      ${st.crises.length ? st.crises.map(cr => `<div class="px-crisis-card sev-${cr.severity || "medium"}">
        <header>
          <i class="fa-solid fa-triangle-exclamation"></i>
          <div><b>${esc(cr.title)}</b><small>${esc(cr.sysName || "")}${cr.bodyName ? ` › ${esc(cr.bodyName)}` : ""} · цикл #${cr.startedCycle || st.cycle}</small></div>
        </header>
        <p>${esc(cr.desc)}</p>
        ${isGM ? `<div class="px-cr-opts">${(cr.options || []).map(o => `
          <button type="button" data-pact="crisis-resolve" data-cid="${cr.id}" data-opt="${o.key}">
            <span>${esc(o.label)}</span>
          </button>`).join("")}</div>` : ""}
      </div>`).join("") : ixNote("В границах Протектората царит покой. Активных кризисов нет.", "call")}
      ${isGM ? `<div class="sx-btns"><button type="button" data-pact="roll-event"><i class="fa-solid fa-dice-d20"></i>Бросить событие (1d100)</button></div>` : ""}`, String(st.crises.length))}
    ${ixSec("Летопись циклов", `
      ${st.history.length ? st.history.map((h, idx) => `
      <div class="px-hist kind-${h.eventKind || "neutral"}">
        <div class="px-hist-h">
          <b>Цикл #${h.cycle}</b><em>${esc(h.eventTitle || "")}</em>
          ${isGM ? `<a class="px-mini bad px-hist-del" data-pact="hist-del" data-idx="${idx}" data-tooltip="Удалить запись из летописи"><i class="fa-solid fa-xmark"></i></a>` : ""}
        </div>
        ${h.crisisTarget ? `<small>Цель: ${esc(h.crisisTarget)}</small>` : ""}
        ${h.pf != null ? `<small>ФП: ${h.pf} · Порядок: ${h.avgOrder}%${h.completedCount ? ` · Построено: ${h.completedCount}` : ""}</small>` : ""}
        ${h.note ? `<small>${esc(h.note)}</small>` : ""}
        ${h.deficits?.length ? `<small class="bad">Дефицит: ${esc(h.deficits.join(", "))}</small>` : ""}
      </div>`).join("") : ixNote("Летопись пуста — завершите первый стратегический цикл.")}
      ${isGM && st.history.length ? `<div class="sx-btns px-hist-acts"><button type="button" class="bad" data-pact="hist-clear" data-tooltip="Удалить все записи из Летописи циклов"><i class="fa-solid fa-trash-can"></i>Очистить летопись</button></div>` : ""}`, String(st.history.length))}`;

  const tabRules = `
    ${ixSec("Книга Власти — краткий свод", `
      <p class="px-p"><b>Стратегический цикл</b> длится <b>90 суток</b>. В конце цикла нетто-профицит пополняет <b>Склады</b>, продвигаются очереди строительства, пересчитывается <b>Порядок</b> и бросается <b>1d100 Событие</b>.</p>
      <p class="px-p"><b>Фактор Прибыли (ФП)</b> складывается из Патента, накопленных сделок, развитых миров, связанных линий снабжения, профицита ресурсов и Указов, за вычетом критического дефицита и временного сжигания ФП.</p>
      <div class="px-f">Линии снабжения: Столица/Надёжная 100% · Опасный 85% · Отрезан 60% · Блокада 25%</div>
      <div class="px-f">Порядок: 85+ Процветание (×1.15) · 60–84 Стаб. (×1.0) · 35–59 Брожение (×0.85) · 15–34 Волнения (×0.65) · 0–14 Мятеж (×0.35)</div>
      <div class="px-f">Цепочки: 1 Пласталь = 2 Руды · 1 Провизия = 2 Органики · 1 Оружие = 2 Пластали · 1 Техника = 3 Пластали</div>
      <div class="px-f exp">Содержание населения: ⌈рабочая сила / 2⌉ Провизии · Экстракциум: −5 Раб. силы</div>`)}
    ${ixSec("Уровни колоний", `<div class="px-tithe">${Object.values(COLONY_TIERS).map(t => `<span><b>${t.label}</b><em>${t.maxImps} стр. · ×${t.outputMul.toFixed(2)}</em></span>`).join("")}</div>`)}
    ${ixSec("Имперская Десятина", `<div class="px-tithe">${Object.entries(TITHE_GRADES).map(([k, l]) => `<span><b>${l}</b><em>${Math.round((TITHE_RATES[k] || 0) * 100)}%</em></span>`).join("")}</div>`)}`;

  const candidates = game.actors.filter(a => a.type === "starSystem" && !a.system.inProtectorate).sort((a, b) => a.name.localeCompare(b.name, "ru"));
  const tabGM = isGM ? `
    ${ixSec("Принять систему в протекторат", candidates.length ? `
      <div class="ix-filter"><i class="fa-solid fa-magnifying-glass"></i><input type="text" data-pfilter="cands" placeholder="Поиск среди ${candidates.length} систем…"/></div>
      <div class="px-cands">${candidates.map(a => {
        const starItem = a.items.find(i => i.type === "celestialBody" && i.system.bodyType === "star");
        return `<div class="px-cand" data-q="${esc((a.name + " " + (a.system.region || "")).toLowerCase())}">
        ${starIco(starItem?.system?.starClass || a.system.dominantStar)}<span class="nm"><b>${esc(a.name)}</b><small>${esc(a.system.region || "Без субсектора")}</small></span>
        <a class="px-mini add" data-pact="add-sys" data-id="${a.id}" data-tooltip="Принять во владение"><i class="fa-solid fa-plus"></i></a>
      </div>`;
      }).join("")}</div>` : ixNote("Все системы мира уже в протекторате."), String(candidates.length))}
    ${ixSec("Режим и Синхронизация", `
      <label class="sx-check"><input type="checkbox" data-pbool="sandboxMode" ${st.sandboxMode ? "checked" : ""}/> Песочница Мастера (мгновенная постройка без расхода складов)</label>
      <div class="sx-btns">
        <button type="button" data-pact="stockpile-edit"><i class="fa-solid fa-boxes-stacked"></i>Править склады</button>
        <button type="button" data-pact="sync-pf"><i class="fa-solid fa-arrows-rotate"></i>Синхр. ФП → Персонажи</button>
        ${(st.cycleSnapshots?.length || st.cycle > 1) ? `<button type="button" data-pact="rollback-cycle" data-tooltip="Откатить последний завершённый цикл"><i class="fa-solid fa-rotate-left"></i>Откатить цикл</button>` : ""}
        ${st.history.length ? `<button type="button" class="bad" data-pact="hist-clear" data-tooltip="Удалить все записи из Летописи циклов"><i class="fa-solid fa-trash-can"></i>Очистить летопись</button>` : ""}
      </div>`)}
    ${ixSec("Регионы (субсекторы)", `${regions.map(r => `<div class="px-tag"><span>${esc(r)}</span><a data-pact="reg-del" data-v="${esc(r)}"><i class="fa-solid fa-xmark"></i></a></div>`).join("") || ixNote("Список пуст.")}
      <form class="sx-shipplace" data-pform="reg"><input type="text" name="v" placeholder="Новый регион…"/><button type="submit">Добавить</button></form>`)}
    ${ixSec("Известные династии", `${dynasties.map(r => `<div class="px-tag"><span>${esc(r)}</span><a data-pact="dyn-del" data-v="${esc(r)}"><i class="fa-solid fa-xmark"></i></a></div>`).join("") || ixNote("Список пуст.")}
      <form class="sx-shipplace" data-pform="dyns"><input type="text" name="v" placeholder="Новая династия…"/><button type="submit">Добавить</button></form>`)}` : null;

  const rTabs = [
    { key: "bal",     label: "Баланс",   icon: "fa-scale-balanced", count: snap.deficits.length || null, html: tabBal },
    { key: "warrant", label: "Патент",   icon: "fa-scroll",         html: tabWarrant },
    { key: "fleet",   label: "Флот",     icon: "fa-rocket",         count: snap.fleet.length + contracts.length || null, html: tabFleet },
    { key: "crises",  label: "События",  icon: "fa-bolt",           count: st.crises.length || null, html: tabCrises },
    { key: "rules",   label: "Справка",  icon: "fa-book",           html: tabRules },
    tabGM != null ? { key: "gm", label: "ГМ", icon: "fa-sliders", html: tabGM } : null
  ].filter(Boolean);
  const curTab = rTabs.find(t => t.key === D.protTab) || rTabs[0];

  return `<aside class="px-right">
    <nav class="ix-tabs px-tabs">${rTabs.map(t => `<a class="${t === curTab ? "on" : ""}" data-pact="ptab" data-tab="${t.key}" data-tooltip="${esc(t.label)}"><i class="fa-solid ${t.icon}"></i><span>${esc(t.label)}</span>${t.count ? `<em>${t.count}</em>` : ""}</a>`).join("")}</nav>
    <div class="px-rbody">${curTab.html}</div>
  </aside>`;
}
