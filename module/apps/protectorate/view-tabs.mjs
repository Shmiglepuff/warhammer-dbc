// module/apps/protectorate/view-tabs.mjs
// Правая колонка консоли Протектората: 6 вкладок (Баланс, Патент, Флот, События, Справка, ГМ).

import { RESOURCE_TYPES, RESOURCE_ICONS, TITHE_GRADES, TITHE_RATES } from "../../constants/star-system.mjs";
import {
  WARRANT_AGES, WARRANT_ORIGINS, WARRANT_PRIVILEGES, WARRANT_OBLIGATIONS,
  COLONY_TIERS, DYNASTY_EDICTS, SHIP_MAX_SUPPLIES,
  CONTRACT_STYLES, CONTRACT_STATUSES, diplomacyBandFor, formatStandingSigned
} from "../../constants/protectorate.mjs";
import { DEFAULT_FACTION_IMG } from "../../constants/relations.mjs";
import { esc, ixSec, ixNote } from "../sector-ix.mjs";
import { RES_KEYS } from "./state.mjs";
import { computeShipResupplyCost, computeShipRepairCost } from "./cycle-math.mjs";
import { fmtCost, costChipsHtml } from "./dialogs.mjs";
import { renderDynastyTab } from "./view-dynasty.mjs";
import { renderModeGmSection } from "../campaign/shared-ui.mjs";
import { renderRetinuePanel } from "../campaign/radial-retinue.mjs";

const STAR_COLOR = {
  yellowDwarf: "#e9c46a", orangeDwarf: "#e09a52", redDwarf: "#c8553d", whiteStar: "#e8e2d0", blueWhiteStar: "#b9dfff", yellowWhiteStar: "#fff1bd",
  blueGiant: "#8fb3d9", redGiant: "#b8442f", supergiant: "#f0dca0", whiteDwarf: "#d9dccf",
  neutronStar: "#a9c9d6", pulsar: "#9fd0d0", blackHole: "#7b4e8e",
  whiteHole: "#eef8ff", redHole: "#ff3348", greenStar: "#38f08c", violetStar: "#c062ff",
  darkStar: "#8c96c6", magnetar: "#5ca6ff", prismaticStar: "#7cf2e2", wolfRayet: "#3ce8e4",
  flareStar: "#d9822b", protostar: "#c2709a", variable: "#d9b26a"
};
export const starIco = (cls) => `<span class="ix-star" style="--c:${STAR_COLOR[cls] || "#e9c46a"}"><i></i></span>`;

export function renderProtectorateRightColumn({ D, snap, isGM, dynName = "", crest = "", motto = "", contracts, otherCosts, regions, dynasties, wAge, wOri }) {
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

  const contractById = new Map((contracts || []).map(c => [c.id, c]));

  const tabDiplomacy = `
    ${ixSec("Отношения Протектората с фракциями", `
      ${(st.diplomacy || []).length ? st.diplomacy.map(d => {
        const band = diplomacyBandFor(d.standing);
        const pct = Math.round((d.standing + 100) / 2);
        const linked = d.linkedContractId ? contractById.get(d.linkedContractId) : null;
        const bfx = band.fx || {};
        const pfSum = (Number(bfx.pfMod) || 0) + (Number(d.pfMod) || 0);
        const ordSum = (Number(bfx.orderDrift) || 0) + (Number(d.orderDrift) || 0);
        const raidSum = (Number(bfx.raidRisk) || 0) + (Number(d.raidRisk) || 0);
        const scrSum = Number(d.scrutiny) || 0;
        const fxChips = [
          pfSum ? `ФП ${pfSum > 0 ? "+" : ""}${pfSum}` : "",
          ordSum ? `Порядок ${ordSum > 0 ? "+" : ""}${ordSum}/ц.` : "",
          bfx.contractBonus ? `Контракты +${Math.round(bfx.contractBonus * 100)}%` : "",
          raidSum ? `Риск налётов +${raidSum}` : "",
          scrSum ? `Ордосы +${scrSum}` : ""
        ].filter(Boolean);
        return `<div class="px-dip-card" style="--dc:${band.color}">
          <div class="px-dip-top">
            <img class="px-dip-img" src="${esc(d.img || DEFAULT_FACTION_IMG)}" alt=""/>
            <div class="px-dip-id">
              <b>${esc(d.name)}</b>
              <small><i class="fa-solid ${band.icon}" style="color:${band.color}"></i> <span style="color:${band.color}">${esc(band.label)}</span> · ${esc(d.scopeLabel || "Протекторат")}</small>
            </div>
            <span class="px-dip-val" style="color:${band.color}">${formatStandingSigned(d.standing)}</span>
            ${isGM ? `<div class="px-dip-tools">
              <a class="px-mini" data-pact="dip-step" data-id="${d.id}" data-d="-10" data-tooltip="−10 к отношениям">−</a>
              <a class="px-mini" data-pact="dip-step" data-id="${d.id}" data-d="10" data-tooltip="+10 к отношениям">+</a>
              <a class="px-mini" data-pact="dip-edit" data-id="${d.id}" data-tooltip="Править"><i class="fa-solid fa-pen"></i></a>
              <a class="px-mini bad" data-pact="dip-del" data-id="${d.id}" data-tooltip="Удалить"><i class="fa-solid fa-xmark"></i></a>
            </div>` : ""}
          </div>
          <div class="px-bar sm px-dip-bar"><i style="width:${pct}%;background:${band.color}"></i></div>
          ${linked ? `<a class="px-dip-link" data-pact="contract-read" data-id="${linked.id}" data-tooltip="Открыть подвязанный договор"><i class="fa-solid fa-scroll"></i> Договор: <b>${esc(linked.name)}</b></a>` : ""}
          ${d.originClause ? `<div class="px-dip-clause"><i class="fa-solid fa-feather-pointed"></i> ${esc(d.originClause)}</div>` : ""}
          ${d.obligationsSummary ? `<div class="px-dip-obl">${esc(d.obligationsSummary)}</div>` : ""}
          ${fxChips.length ? `<div class="px-dip-fx">${fxChips.map(t => `<span>${esc(t)}</span>`).join("")}</div>` : ""}
          ${d.note ? `<div class="px-dip-note">${esc(d.note)}</div>` : ""}
          ${isGM && d.gmNote ? `<div class="px-dip-gmnote"><i class="fa-solid fa-eye-slash"></i> ${esc(d.gmNote)}</div>` : ""}
        </div>`;
      }).join("") : ixNote("Отношения с внешними фракциями ещё не заведены. Здесь можно закрепить вражду или союз ко всему Протекторату, подвязав его к старому договору.")}
      ${isGM ? `<div class="sx-btns"><button type="button" data-pact="dip-add"><i class="fa-solid fa-handshake"></i>Добавить сторону</button></div>` : ""}`, String((st.diplomacy || []).length))}
    ${ixSec("Рукописные контракты и хартии", `
      ${contracts.length ? contracts.map(c => {
        const sty = CONTRACT_STYLES[c.style] || CONTRACT_STYLES.imperial;
        const cst = CONTRACT_STATUSES[c.status || "active"] || CONTRACT_STATUSES.active;
        const obls = Array.isArray(c.obligations) ? c.obligations : [];
        const doneCnt = obls.filter(o => o.done).length;
        const chips = `${costChipsHtml(c.cost, "cost")}${costChipsHtml(c.income, "gain")}`;
        return `<div class="px-contract px-charter-card ${cst.active ? "" : "is-inactive"}" style="--ch-c:${sty.color}">
          <header class="px-ch-hdr">
            <div class="px-ch-hdr-top">
              <i class="fa-solid ${sty.icon}" style="color:${sty.color}"></i>
              <a class="px-ch-open" data-pact="contract-read" data-id="${c.id}"><b>${esc(c.name || "Контракт")}</b></a>
            </div>
            <div class="px-ch-hdr-bar">
              <span class="px-ch-pill" style="--stc:${cst.color}">${esc(cst.label)}</span>
              <div class="px-cr-tools">
                <a class="px-mini" data-pact="contract-read" data-id="${c.id}" data-tooltip="Читать грамоту"><i class="fa-solid fa-book-open"></i></a>
                ${isGM ? `<a class="px-mini" data-pact="contract-chat" data-id="${c.id}" data-tooltip="Отправить грамоту в чат"><i class="fa-solid fa-bullhorn"></i></a>
                             <a class="px-mini" data-pact="contract-edit" data-id="${c.id}" data-tooltip="Править"><i class="fa-solid fa-pen"></i></a>
                             <a class="px-mini bad" data-pact="contract-del" data-id="${c.id}" data-tooltip="Разорвать"><i class="fa-solid fa-xmark"></i></a>` : ""}
              </div>
            </div>
          </header>
          ${(c.counterparty || c.sealDate || c.deadline) ? `<div class="px-ch-sub">${[c.counterparty, c.sealDate, c.deadline].filter(Boolean).map(esc).join(" · ")}</div>` : ""}
          ${c.preamble ? `<div class="px-ch-pre">«${esc(c.preamble)}»</div>` : ""}
          ${obls.length ? `<div class="px-ch-oblsum"><i class="fa-solid fa-list-check"></i> Обязательства: <b>${doneCnt}/${obls.length}</b></div>` : ""}
          ${(chips || c.pfDelta || c.orderDelta) ? `<div class="px-cchips">${chips}${c.pfDelta ? `<span class="${c.pfDelta > 0 ? "gain" : "cost"}">ФП ${c.pfDelta > 0 ? "+" : ""}${c.pfDelta}</span>` : ""}${c.orderDelta ? `<span class="${c.orderDelta > 0 ? "gain" : "cost"}">Пор. ${c.orderDelta > 0 ? "+" : ""}${c.orderDelta}/ц.</span>` : ""}</div>` : ""}
          ${c.gain ? `<div class="px-cgain">${esc(c.gain)}</div>` : ""}
          ${c.breachPenalty ? `<div class="px-ch-warn"><i class="fa-solid fa-skull"></i> ${esc(c.breachPenalty)}</div>` : ""}
        </div>`;
      }).join("") : ixNote("Контрактов и хартий пока нет. Создайте рукописную грамоту с условиями, обязательствами и санкциями за нарушение.")}
      ${isGM ? `<div class="sx-btns"><button type="button" data-pact="contract-add"><i class="fa-solid fa-file-signature"></i>Новый контракт / хартия</button></div>` : ""}`, String(contracts.length))}`;

  const tabFleet = `
    ${ixSec("Флот Династии", snap.fleet.length ? snap.fleet.map(sh => {
      const sysA = game.actors.get(sh.sysId);
      const canSeeSys = Boolean(sysA && (isGM || sysA.visible !== false));
      const inProt = Boolean(canSeeSys && sysA.system?.inProtectorate);
      const sysView = canSeeSys ? snap.systems.find(s => s.id === sh.sysId) : null;
      const hasYard = !!sysView?.bodies.some(b => b.hasShipyard);
      const supMax = Number(sh.suppliesMax) || SHIP_MAX_SUPPLIES;
      const resup = computeShipResupplyCost(sh.supplies, null, supMax);
      const rep = computeShipRepairCost(sh.hullValue, sh.hullMax, null, { hasShipyard: hasYard, repairDiscount: snap.mods.repairDiscount });
      return `<div class="px-contract px-shipcard">
        <header>
          <i class="fa-solid fa-rocket" style="color:var(--brass-hi)"></i>
          <b>${esc(sh.name)}</b>
          <em>${esc(sh.typeLabel)}</em>
          ${isGM ? `<a class="px-mini bad" data-pact="ship-exclude" data-ship="${sh.id}" data-tooltip="Убрать корабль из флота Протектората, снять с карты или удалить"><i class="fa-solid fa-trash"></i></a>` : ""}
        </header>
        <div class="px-ship-meta">
          <span><i class="fa-solid fa-location-dot"></i>${esc(canSeeSys ? sysA.name : (sysA ? "Скрытая система" : "Вне карты"))}${inProt ? " (Протекторат)" : ""}</span>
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
    ${isGM && (snap.excludedFleet || []).length ? `<details class="px-fold" style="margin-bottom:10px">
      <summary><i class="fa-solid fa-eye-slash"></i> Исключённые из флота корабли (${snap.excludedFleet.length})</summary>
      ${snap.excludedFleet.map(sh => `<div class="px-tag"><span>${esc(sh.name)} <small style="opacity:.7">(${esc(sh.typeLabel)})</small></span><a class="px-mini" data-pact="ship-restore" data-ship="${sh.id}" data-tooltip="Вернуть во флот Протектората"><i class="fa-solid fa-rotate-left"></i></a></div>`).join("")}
    </details>` : ""}
    ${ixSec("Прочие траты за цикл", `<form data-pform="costs">
      <div class="px-costs">${RES_KEYS.map(k => `<label><img src="${RESOURCE_ICONS[k]}" alt=""/><span>${RESOURCE_TYPES[k].label}</span>
        <input type="number" min="0" name="c_${k}" value="${Number(otherCosts[k]) || 0}" ${isGM ? "" : "disabled"}/></label>`).join("")}</div>
      ${isGM ? `<div class="sx-btns"><button type="submit"><i class="fa-solid fa-floppy-disk"></i>Сохранить траты</button></div>` : ""}
    </form>`)}`;

  const tabCrises = `
    ${ixSec("Активные кризисы", `
      ${st.crises.length ? st.crises.map(cr => {
        const linked = cr.linkedContractId ? contractById.get(cr.linkedContractId) : null;
        return `<div class="px-crisis-card sev-${cr.severity || "medium"}">
        <header>
          <i class="fa-solid fa-triangle-exclamation"></i>
          <div>
            <b>${esc(cr.title)}</b>
            <small>${esc(cr.sysName || "Протекторат")}${cr.bodyName ? ` › ${esc(cr.bodyName)}` : ""}${cr.subtitle ? ` · ${esc(cr.subtitle)}` : ""} · цикл #${cr.startedCycle || st.cycle}</small>
          </div>
          ${isGM ? `<div class="px-cr-tools">
            <a class="px-mini" data-pact="crisis-chat" data-cid="${cr.id}" data-tooltip="Опубликовать кризис в чат"><i class="fa-solid fa-bullhorn"></i></a>
            <a class="px-mini" data-pact="crisis-edit" data-cid="${cr.id}" data-tooltip="Расписать и изменить кризис вручную"><i class="fa-solid fa-pen"></i></a>
          </div>` : ""}
        </header>
        ${(cr.factionName || linked) ? `<div class="px-cr-links">
          ${cr.factionName ? `<span><i class="fa-solid fa-shield-halved"></i> ${esc(cr.factionName)}</span>` : ""}
          ${linked ? `<a data-pact="contract-read" data-id="${linked.id}"><i class="fa-solid fa-scroll"></i> ${esc(linked.name)}</a>` : ""}
        </div>` : ""}
        <p>${esc(cr.desc)}</p>
        ${isGM && cr.gmNote ? `<div class="px-dip-gmnote"><i class="fa-solid fa-eye-slash"></i> ${esc(cr.gmNote)}</div>` : ""}
        ${isGM ? `<div class="px-cr-opts">${(cr.options || []).map(o => `
          <button type="button" data-pact="crisis-resolve" data-cid="${cr.id}" data-opt="${o.key}">
            <span>${esc(o.label)}</span>
          </button>`).join("")}</div>` : ""}
      </div>`;
      }).join("") : ixNote("В границах Протектората царит покой. Активных кризисов нет.", "call")}
      ${isGM ? `<div class="sx-btns">
        <button type="button" data-pact="crisis-add"><i class="fa-solid fa-feather-pointed"></i>Создать кризис</button>
        <button type="button" data-pact="roll-event"><i class="fa-solid fa-dice-d20"></i>Бросить 1d100</button>
      </div>` : ""}`, String(st.crises.length))}
    ${ixSec("Летопись и События", `
      ${st.history.length ? st.history.map((h, idx) => `
      <div class="px-hist kind-${h.eventKind || "neutral"}">
        <div class="px-hist-h">
          <b>Цикл #${h.cycle}${h.dateLabel ? ` · ${esc(h.dateLabel)}` : ""}</b><em>${esc(h.eventTitle || "")}</em>
          ${isGM ? `<div class="px-cr-tools">
            <a class="px-mini" data-pact="hist-chat" data-idx="${idx}" data-tooltip="Опубликовать в чат"><i class="fa-solid fa-bullhorn"></i></a>
            <a class="px-mini" data-pact="hist-edit" data-idx="${idx}" data-tooltip="Расписать и дополнить запись"><i class="fa-solid fa-pen"></i></a>
            <a class="px-mini bad px-hist-del" data-pact="hist-del" data-idx="${idx}" data-tooltip="Удалить запись"><i class="fa-solid fa-xmark"></i></a>
          </div>` : ""}
        </div>
        ${h.crisisTarget ? `<small>Место / Сторона: ${esc(h.crisisTarget)}</small>` : ""}
        ${h.pf != null ? `<small>ФП: ${h.pf} · Порядок: ${h.avgOrder}%${h.completedCount ? ` · Построено: ${h.completedCount}` : ""}</small>` : ""}
        ${h.note ? `<small class="px-hist-note">${esc(h.note)}</small>` : ""}
        ${isGM && h.gmNote ? `<small class="px-dip-gmnote"><i class="fa-solid fa-eye-slash"></i> ${esc(h.gmNote)}</small>` : ""}
        ${h.deficits?.length ? `<small class="bad">Дефицит: ${esc(h.deficits.join(", "))}</small>` : ""}
      </div>`).join("") : ixNote("Летопись пуста — впишите своё событие или завершите первый стратегический цикл.")}
      ${isGM ? `<div class="sx-btns px-hist-acts">
        <button type="button" data-pact="event-add"><i class="fa-solid fa-feather-pointed"></i>Своё событие</button>
        ${st.history.length ? `<button type="button" class="bad" data-pact="hist-clear" data-tooltip="Удалить все записи из Летописи"><i class="fa-solid fa-trash-can"></i>Очистить</button>` : ""}
      </div>` : ""}`, String(st.history.length))}`;

  const tabRules = `
    ${ixSec("Книга Власти — краткий свод", `
      <p class="px-p"><b>Стратегический цикл</b> длится <b>90 суток</b>. В конце цикла нетто-профицит пополняет <b>Склады</b>, продвигаются очереди строительства, пересчитывается <b>Порядок</b> и бросается <b>1d100 Событие</b>.</p>
      <p class="px-p"><b>Фактор Прибыли (ФП)</b> складывается из Патента, <b>Наследия и Реликвий Династии</b>, накопленных сделок, развитых миров и особых построек, линий снабжения, профицита, Указов, <b>Дипломатии</b> и <b>Хартий</b>, за вычетом критического дефицита и временного сжигания ФП.</p>
      <div class="px-f">Профиль мира: класс планеты, среда (Океан/Джунгли/Мир смерти/Лёд), гравитация, атмосфера и черты системы напрямую меняют выпуск, Оборону, Порядок и лимит построек!</div>
      <div class="px-f">Линии снабжения: Столица/Надёжная 100% · Опасный 85% · Отрезан 60% · Блокада 25%</div>
      <div class="px-f">Порядок: 85+ Процветание (×1.15) · 60–84 Стаб. (×1.0) · 35–59 Брожение (×0.85) · 15–34 Волнения (×0.65) · 0–14 Мятеж (×0.35)</div>
      <div class="px-f">Мануфакторумы: 1 Пласталь = 1.5 Руды · 1 Оружие = 1.5 Пластали · 1 Техника = 2 Пластали (фермы, соборы и космопорты не сжигают сырьё!)</div>
      <div class="px-f">Постройки: Культ крепит Порядок и даёт дрейф +/цикл · Военные дают от +10 до +32 Обороны · Инфраструктура и Торговля поднимают ФП и Порядок</div>
      <div class="px-f exp">Содержание населения: ⌈рабочая сила / 2⌉ Провизии · Экстракциум: −5 Раб. силы</div>`)}
    ${ixSec("Уровни колоний", `<div class="px-tithe">${Object.values(COLONY_TIERS).map(t => `<span><b>${t.label}</b><em>${t.maxImps} стр. · ×${t.outputMul.toFixed(2)}</em></span>`).join("")}</div>`)}
    ${ixSec("Имперская Десятина", `<div class="px-tithe">${Object.entries(TITHE_GRADES).map(([k, l]) => `<span><b>${l}</b><em>${Math.round((TITHE_RATES[k] || 0) * 100)}%</em></span>`).join("")}</div>`)}`;

  const candidates = game.actors.filter(a => a.type === "starSystem" && !a.system.inProtectorate).sort((a, b) => a.name.localeCompare(b.name, "ru"));
  const tabGM = isGM ? `
    ${renderModeGmSection(st.campaign?.mode || "rogueTrader")}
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
      <form class="sx-shipplace" data-pform="dyns"><input type="text" name="v" placeholder="Новая династия…"/><button type="submit">Добавить</button></form>`)}
    ${ixSec("Отключить или удалить Протекторат", `
      ${ixNote("Если в вашей кампании не используется Протекторат, его можно скрыть или полностью очистить и удалить. Вернуть его можно в любой момент в «Редакторе карты → Правка».")}
      <div class="sx-btns">
        <button type="button" data-pact="prot-disable" data-tooltip="Скрыть вкладку «Протекторат» с карты, сохранив данные на будущее"><i class="fa-solid fa-eye-slash"></i>Скрыть</button>
        <button type="button" class="bad" data-pact="prot-delete" data-tooltip="Полностью очистить все владения, контракты, дипломатию, склады и отключить Протекторат"><i class="fa-solid fa-trash-can"></i>Удалить Протекторат</button>
      </div>`)}` : null;

  const tabDynasty = renderDynastyTab({ snap, isGM, dynName, crest, motto });
  const tabRetinue = renderRetinuePanel({ retinue: st.campaign?.retinue, modeKey: "rogueTrader", D, isGM, compact: true });
  const dynBadgeCount = (st.dynasty?.legacies?.length || 0) + (st.dynasty?.heirlooms?.length || 0) || null;
  const retCount = st.campaign?.retinue?.members?.length || null;

  const rTabs = [
    { key: "bal",       label: "Баланс",   icon: "fa-scale-balanced", count: snap.deficits.length || null, html: tabBal },
    { key: "retinue",   label: "Свита",    icon: "fa-circle-nodes",   count: retCount,                     html: tabRetinue },
    { key: "dynasty",   label: "Династия", icon: "fa-crown",          count: dynBadgeCount,                html: tabDynasty },
    { key: "warrant",   label: "Патент",   icon: "fa-scroll",         html: tabWarrant },
    { key: "diplomacy", label: "Договоры", icon: "fa-file-signature", count: (st.diplomacy?.length || 0) + contracts.length || null, html: tabDiplomacy },
    { key: "fleet",     label: "Флот",     icon: "fa-rocket",         count: snap.fleet.length || null, html: tabFleet },
    { key: "crises",    label: "События",  icon: "fa-bolt",           count: st.crises.length || null, html: tabCrises },
    { key: "rules",     label: "Справка",  icon: "fa-book",           html: tabRules },
    tabGM != null ? { key: "gm", label: "ГМ", icon: "fa-sliders", html: tabGM } : null
  ].filter(Boolean);
  const curTab = rTabs.find(t => t.key === D.protTab) || rTabs[0];

  return `<aside class="px-right">
    <nav class="ix-tabs px-tabs">${rTabs.map(t => `<a class="${t === curTab ? "on" : ""}" data-pact="ptab" data-tab="${t.key}" data-tooltip="${esc(t.label)}"><i class="fa-solid ${t.icon}"></i><span>${esc(t.label)}</span>${t.count ? `<em>${t.count}</em>` : ""}</a>`).join("")}</nav>
    <div class="px-rbody">${curTab.html}</div>
  </aside>`;
}
