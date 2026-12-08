// ════════════════════════════════════════════════════════════════════════
//  КОНСОЛЬ ПРОТЕКТОРАТА ВОЛЬНОГО ТОРГОВЦА (лениво подгружаемый UI)
//  Рендерится внутри вкладки «Протекторат» шторки Картографа сектора.
//  Содержит 3 колонки (Династия/ФП/Цикл · Миры/Очереди · 6 вкладок справа)
//  и диалоги (Тест ФП, Улучшение, Колонизация, Наместник, Склады).
// ════════════════════════════════════════════════════════════════════════

import { RESOURCE_TYPES, RESOURCE_ICONS, TITHE_GRADES, TITHE_RATES, WORLD_CLASSES,
         IMP_CATEGORIES, improvementPool, makeImprovement } from "../constants/star-system.mjs";
import {
  WARRANT_AGES, WARRANT_ORIGINS, WARRANT_PRIVILEGES, WARRANT_OBLIGATIONS,
  COLONY_TIERS, nextColonyTier, DYNASTY_EDICTS,
  BUILD_COSTS, EXTRACTIUM_BUILD, COLONIZE_COST, PACIFY_COST,
  ACQ_RARITY_MOD, ACQ_SCALE_MOD, ACQ_QUALITY_MOD, ACQ_STOCKPILE_UNIT,
  SHIP_MAX_SUPPLIES, pickProtectorateEvent
} from "../constants/protectorate.mjs";
import {
  getLiveProtectorate, getProtectorateState, saveProtectorateState, invalidateProtectorateCache,
  hasExtractium, extractiumList,
  computeAcquisitionTarget, executeProtectorateCycle, performAcquisitionRoll,
  enqueueBuild, upgradeColonyTier, pacifyWorld, colonizeBodyFromProtectorate,
  resolveProtectorateCrisis, resupplyShipAtProtectorate, repairShipAtProtectorate,
  syncProfitFactorToActors, computeShipResupplyCost, computeShipRepairCost
} from "./protectorate-engine.mjs";
import { bodyIcon } from "./sector-system.mjs";
import { esc, ixSec, ixKpis, ixNote } from "./sector-ix.mjs";
import { canManageProtectorate, openContractDialog, openEditImprovementDialog, openTitheDialog } from "./systems-overview.mjs";
import { WhDialog } from "../helpers/dialog.mjs";

const NS = "warhammer-dbc";
const Dlg = () => WhDialog;
const RES_KEYS = Object.keys(RESOURCE_TYPES);
const RAW_KEYS = RES_KEYS.filter(k => RESOURCE_TYPES[k].cat === "raw");
const STAR_COLOR = {
  yellowDwarf: "#e9c46a", orangeDwarf: "#e09a52", redDwarf: "#c8553d", whiteStar: "#e8e2d0",
  blueGiant: "#8fb3d9", redGiant: "#b8442f", supergiant: "#f0dca0", whiteDwarf: "#d9dccf",
  neutronStar: "#a9c9d6", pulsar: "#9fd0d0", blackHole: "#7b4e8e", flareStar: "#d9822b",
  protostar: "#c2709a", variable: "#d9b26a"
};
const starIco = (cls) => `<span class="ix-star" style="--c:${STAR_COLOR[cls] || "#e9c46a"}"><i></i></span>`;

const fmtCost = (cost = {}) => Object.entries(cost)
  .filter(([, v]) => Number(v) > 0)
  .map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} ${v}`)
  .join(" · ");

const costChipsHtml = (cost = {}, cls = "cost") => Object.entries(cost)
  .filter(([, v]) => Number(v) > 0)
  .map(([k, v]) => `<span class="${cls}" data-tooltip="${esc(RESOURCE_TYPES[k]?.label || k)}"><img src="${RESOURCE_ICONS[k]}" alt=""/>${cls === "cost" ? "−" : "+"}${v}</span>`)
  .join("");

// ════════════════════════════════════════════════════════════════════════
//  Главный рендер вкладки «Протекторат»
// ════════════════════════════════════════════════════════════════════════

export function renderProtectorateView(D, atlasData) {
  const snap = getLiveProtectorate(atlasData);
  const st = snap.state;
  const isGM = game.user.isGM;
  const canEdit = canManageProtectorate();
  const dyn = game.settings.get(NS, "playerDynasty") || "";
  const crest = game.settings.get(NS, "dynastyCrest") || "";
  const motto = game.settings.get(NS, "dynastyMotto") || "";
  const contracts = game.settings.get(NS, "protectorateContracts") || [];
  const otherCosts = game.settings.get(NS, "protectorateOtherCosts") || {};
  const regions = game.settings.get(NS, "regions") || [];
  const dynasties = game.settings.get(NS, "dynasties") || [];
  const capRef = game.settings.get(NS, "protectorateCapital") || "";
  const [capSysId, capBodyId] = capRef.split(".");
  const capSys = snap.systems.find(s => s.id === capSysId);
  const capBody = capSys?.bodies.find(b => b.id === capBodyId);

  const pf = snap.pf;
  const pfTip = [
    `Патент: ${pf.warrantBase}`,
    pf.earned ? `Накопленный: ${pf.earned >= 0 ? "+" : ""}${pf.earned}` : "",
    pf.domainBonus ? `Миры и линии: +${pf.domainBonus}` : "",
    pf.economyBonus ? `Профицит: +${pf.economyBonus}` : "",
    pf.edictMod ? `Указы/Кризисы: ${pf.edictMod >= 0 ? "+" : ""}${pf.edictMod}` : "",
    pf.deficitPenalty ? `Дефицит: −${pf.deficitPenalty}` : "",
    pf.tempBonus ? `Врем. бонус: +${pf.tempBonus}` : "",
    pf.tempBurn ? `Сжигание ФП: −${pf.tempBurn}` : ""
  ].filter(Boolean).join(" · ");

  const cyclePct = Math.min(100, Math.round((st.daysInCycle / Math.max(1, st.cycleDays)) * 100));
  const cycleReady = st.daysInCycle >= st.cycleDays;
  const wAge = WARRANT_AGES[st.warrant.age] || WARRANT_AGES.millennial;
  const wOri = WARRANT_ORIGINS[st.warrant.origin] || WARRANT_ORIGINS.sectorLord;

  // ── Левая колонка: Династия, ФП, Цикл, КПЭ, Системы ──
  const left = `<aside class="px-left">
    <div class="px-dyn">
      <div class="px-crest ${isGM ? "can" : ""}" ${isGM ? `data-pact="crest" data-tooltip="Выбрать герб династии"` : ""}>${crest ? `<img src="${esc(crest)}" alt=""/>` : `<i class="fa-solid fa-crown"></i>`}</div>
      <div class="px-dyn-t">
        <small>Династия Вольного Торговца</small>
        <b>${esc(dyn || "Без имени")}</b>
        ${motto ? `<em>«${esc(motto)}»</em>` : ""}
      </div>
      ${isGM ? `<a class="px-mini" data-pact="dyn-toggle" data-tooltip="Имя, девиз и герб"><i class="fa-solid fa-pen"></i></a>` : ""}
    </div>
    ${D.protDynEdit && isGM ? `<form class="px-dyn-form" data-pform="dyn">
      <label class="sx-fld"><span>Имя династии</span><input type="text" name="name" value="${esc(dyn)}" placeholder="напр. Фон Валанциус"/></label>
      <label class="sx-fld"><span>Девиз</span><input type="text" name="motto" value="${esc(motto)}" placeholder="Per Aspera Ad Astra"/></label>
      <div class="sx-btns"><button type="submit">Сохранить</button><button type="button" data-pact="dyn-toggle">Отмена</button></div>
    </form>` : ""}
    ${!isGM && canEdit ? ixNote("Режим просмотра: изменение настроек Протектората, складов, указов и снабжения флота выполняет Мастер.") : ""}

    <div class="px-pf-box" data-tooltip="${esc(pfTip)}">
      <div class="px-pf-val">
        <small>Фактор Прибыли</small>
        <b>${pf.effective}</b>
        ${pf.tempBurn > 0 ? `<em class="burn">−${pf.tempBurn} сожж.</em>` : ""}
      </div>
      <div class="px-pf-meta">
        <span>${esc(wAge.label.split(" (")[0])}</span>
        <em>${esc(wOri.label)}</em>
        <div class="px-pf-acts">
          <button type="button" class="go" data-pact="acq-roll" data-tooltip="Бросок Теста Фактора Прибыли (Приобретение)"><i class="fa-solid fa-coins"></i>Тест ФП</button>
          ${isGM ? `<button type="button" data-pact="sync-pf" data-tooltip="Записать ФП (${pf.effective}) на листы Вольных Торговцев"><i class="fa-solid fa-arrows-rotate"></i></button>` : ""}
        </div>
      </div>
    </div>

    <div class="px-cycle-box ${cycleReady ? "ready" : ""}">
      <div class="px-cycle-top">
        <span><i class="fa-solid fa-hourglass-half"></i> Цикл <b>#${st.cycle}</b></span>
        <em>${st.daysInCycle} / ${st.cycleDays} сут.</em>
      </div>
      <div class="px-bar"><i style="width:${cyclePct}%"></i></div>
      ${isGM ? `<div class="px-cycle-acts">
        <button type="button" class="go" data-pact="run-cycle" data-tooltip="Завершить стратегический цикл: обновить склады, продвинуть очереди, бросить событие и записать летопись"><i class="fa-solid fa-forward-step"></i>Завершить цикл</button>
        <button type="button" class="${st.sandboxMode ? "on" : ""}" data-pact="toggle-sandbox" data-tooltip="Песочница ГМа: мгновенная постройка без траты складов"><i class="fa-solid fa-wand-magic-sparkles"></i></button>
      </div>` : ""}
    </div>

    ${ixKpis([
      { v: snap.stats.systemCount, l: "систем", tip: `Связано со столицей: ${snap.stats.connectedSystems}, отрезано: ${snap.stats.isolatedSystems}` },
      { v: `${snap.stats.avgOrder}%`, l: "порядок", cls: snap.stats.avgOrder < 35 ? "bad" : "", tip: `Средний порядок: ${snap.stats.avgOrderBand.label}` },
      { v: snap.stats.defenseTotal, l: "оборона", tip: "Суммарный рейтинг обороны всех миров и гарнизонов" },
      { v: snap.stats.activeCrises, l: "кризисы", cls: snap.stats.activeCrises ? "bad" : "", tip: "Активные кризисы Протектората" }
    ])}

    ${capBody ? `<div class="px-cap"><i class="fa-solid fa-crown"></i>Столица: <b>${esc(capBody.name)}</b> <em>(${esc(capSys.name)})</em></div>` : ixNote("Столица не назначена — укажите главный мир.", "call")}

    ${ixSec("Системы владений", snap.systems.length ? snap.systems.map(s => `
      <div class="px-sysrow ${D.protSys === s.id ? "on" : ""}">
        <a class="nm" data-pact="psys" data-id="${s.id}">
          ${starIco(s.starClass)}
          <span>${esc(s.name)}</span>
          <i class="fa-solid ${s.supply.icon} px-sup-ico" style="color:${s.supply.color}" data-tooltip="${esc(s.supply.label)} (${Math.round(s.supply.eff * 100)}%)"></i>
          ${s.crises.length ? `<i class="fa-solid fa-triangle-exclamation px-cr-ico" data-tooltip="Активных кризисов: ${s.crises.length}"></i>` : ""}
          <em>${s.bodies.filter(b => b.isColony).length}</em>
        </a>
        <a class="px-mini" data-pact="goto" data-id="${s.id}" data-tooltip="Показать на карте"><i class="fa-solid fa-location-crosshairs"></i></a>
        ${isGM ? `<a class="px-mini bad" data-pact="rem-sys" data-id="${s.id}" data-tooltip="Вывести из протектората"><i class="fa-solid fa-xmark"></i></a>` : ""}
      </div>`).join("") : ixNote("В протекторате пока нет систем. Добавьте их во вкладке «ГМ»."), String(snap.systems.length))}
  </aside>`;

  // ── Центральная колонка: Миры, Колонии, Очереди ──
  const filterMode = D.protSys || "";
  const shownSys = filterMode === "_crises"
    ? snap.systems.filter(s => s.crises.length > 0)
    : filterMode === "_isolated"
      ? snap.systems.filter(s => !s.supply.connected)
      : filterMode
        ? snap.systems.filter(s => s.id === filterMode)
        : snap.systems;

  const renderWorldCard = (s, b) => {
    const sysActor = game.actors.get(s.id);
    const bodyItem = sysActor?.items.get(b.id);
    const canEditBody = isGM || (canEdit && !!sysActor?.isOwner);
    const raws = RAW_KEYS.filter(k => (Number(b.resources[k]) || 0) > 0);
    const nextTierKey = nextColonyTier(b.tierKey);
    const nextTier = nextTierKey ? COLONY_TIERS[nextTierKey] : null;
    const isUninhabited = !b.isColony;

    return `<div class="px-world ${b.isCapital ? "cap" : ""} ${isUninhabited ? "dim" : ""} ${b.crises.length ? "has-crisis" : ""}" data-sys="${s.id}" data-body="${b.id}">
      <div class="px-w-head">
        ${bodyItem ? bodyIcon(bodyItem, isGM) : ""}
        <div>
          <b>${b.isCapital ? `<i class="fa-solid fa-crown"></i> ` : ""}${esc(b.name)}</b>
          <small>
            ${esc(WORLD_CLASSES[b.worldClass] || (b.bodyType === "station" ? "Станция" : "Неосвоенное тело"))}
            ${b.isColony ? ` · <span class="px-tier-tag">${esc(b.tier.label)}</span>` : ""}
            ${b.tithe ? ` · ${esc(TITHE_GRADES[b.tithe] || b.tithe)} (${Math.round(b.titheRate * 100)}%)` : ""}
          </small>
        </div>
        ${b.isColony ? `<span class="px-def-pill" data-tooltip="Оборона мира (гарнизон, бастионы, флот в системе)"><i class="fa-solid fa-shield-halved"></i>${b.defense}</span>` : ""}
      </div>

      ${b.isColony ? `
        <div class="px-w-metrics">
          <div class="px-ord" data-tooltip="Порядок: ${b.order}% (${esc(b.orderBand.label)}, выпуск ×${b.orderBand.outputMul.toFixed(2)})">
            <span class="px-ord-lbl">Порядок <b>${b.order}%</b> <em>${esc(b.orderBand.label)}</em></span>
            <div class="px-bar sm"><i style="width:${b.order}%;background:${b.orderBand.color}"></i></div>
          </div>
          <div class="px-w-tags">
            <span class="px-wtag" style="--tc:${b.supply.color}" data-tooltip="${esc(b.supply.label)} · эффективность ${Math.round(b.supply.eff * 100)}%"><i class="fa-solid ${b.supply.icon}"></i>${Math.round(b.supply.eff * 100)}%</span>
            ${b.hasShipyard ? `<span class="px-wtag" style="--tc:#8fb3d9" data-tooltip="Орбитальная верфь/доки: скидка 30% на ремонт кораблей"><i class="fa-solid fa-wrench"></i>Верфь</span>` : ""}
            ${b.governor ? `<span class="px-wtag gov" data-tooltip="Наместник / Губернатор">${esc(b.governor)}</span>` : ""}
          </div>
        </div>` : ""}

      ${b.crises.length ? b.crises.map(cr => `
        <div class="px-w-crisis">
          <i class="fa-solid fa-triangle-exclamation"></i>
          <span><b>${esc(cr.title)}</b></span>
          <a data-pact="goto-crises" data-tooltip="Перейти к разрешению кризиса">Решить</a>
        </div>`).join("") : ""}

      ${b.queues.length ? `<div class="px-w-queue">
        ${b.queues.map(q => `<div class="px-q-item">
          <i class="fa-solid fa-hammer"></i>
          <span>${esc(q.label)}</span>
          <em>${q.cyclesLeft}/${q.cyclesTotal} ц.</em>
          ${isGM ? `<a class="bad" data-pact="q-cancel" data-id="${q.id}" data-tooltip="Отменить строительство"><i class="fa-solid fa-xmark"></i></a>` : ""}
        </div>`).join("")}
      </div>` : ""}

      ${raws.length ? `<div class="px-w-lbl">Добыча сырья (экстракциумы · −5 раб. силы)</div>
        <div class="px-raws">${raws.map(k => {
          const on = hasExtractium(b.extractiums, k);
          const tip = !isGM
            ? `Добыча сырья (${RESOURCE_TYPES[k].label}) — управление доступно только Мастеру`
            : on
              ? `Отключить экстракциум (${RESOURCE_TYPES[k].label})`
              : `Построить экстракциум: ${st.sandboxMode ? "мгновенно (Песочница)" : fmtCost(EXTRACTIUM_BUILD.cost) + " · " + EXTRACTIUM_BUILD.cycles + " ц."}`;
          return `<button type="button" class="px-raw ${on ? "on" : ""}" data-pact="extr" data-sys="${s.id}" data-body="${b.id}" data-res="${k}" ${isGM ? "" : "disabled"} data-tooltip="${esc(tip)}">
            <img src="${RESOURCE_ICONS[k]}" alt=""/><span>${RESOURCE_TYPES[k].label}</span><b>+${b.resources[k]}</b>${on ? `<i class="fa-solid fa-check"></i>` : ""}
          </button>`;
        }).join("")}</div>` : ""}

      ${b.isColony ? `<div class="px-w-lbl">Развитие колонии (${b.improvements.length} / ${b.tier.maxImps})</div>
        <div class="px-imps">${b.improvements.length ? b.improvements.map(im => {
          const cat = IMP_CATEGORIES[im.cat];
          return `<span class="px-imp" data-tooltip="${esc(im.desc || im.name)}">
            ${cat?.svg ? `<img src="${cat.svg}" alt=""/>` : ""}<span>${esc(im.name)}</span>
            ${canEditBody ? `<a data-pact="imp-edit" data-sys="${s.id}" data-body="${b.id}" data-id="${im.id}" data-tooltip="Править"><i class="fa-solid fa-pen"></i></a>
                         <a class="bad" data-pact="imp-del" data-sys="${s.id}" data-body="${b.id}" data-id="${im.id}" data-tooltip="Снести"><i class="fa-solid fa-xmark"></i></a>` : ""}
          </span>`;
        }).join("") : `<span class="sx-dim">Построек пока нет</span>`}</div>` : ""}

      ${(isGM || (canEditBody && !isUninhabited)) ? `<div class="px-w-acts">
        ${isUninhabited
          ? (isGM ? `<button type="button" class="go" data-pact="colonize" data-sys="${s.id}" data-body="${b.id}" data-tooltip="Основать колонию (${st.sandboxMode ? "Песочница" : fmtCost(COLONIZE_COST)})"><i class="fa-solid fa-flag"></i>Колонизировать</button>` : "")
          : `${isGM ? `<button type="button" data-pact="imp-add" data-sys="${s.id}" data-body="${b.id}" data-tooltip="Построить улучшение"><i class="fa-solid fa-plus"></i>Построить</button>
             ${nextTier ? `<button type="button" data-pact="tier-up" data-sys="${s.id}" data-body="${b.id}" data-tooltip="Повысить до «${esc(nextTier.label)}» (${st.sandboxMode ? "Песочница" : fmtCost(nextTier.upgradeCost)})"><i class="fa-solid fa-arrow-up"></i>${esc(nextTier.label)}</button>` : ""}
             ${b.order < 90 ? `<button type="button" data-pact="pacify" data-body="${b.id}" data-tooltip="Усмирить мир (+15% Порядка · ${st.sandboxMode ? "Песочница" : fmtCost(PACIFY_COST)})"><i class="fa-solid fa-gavel"></i></button>` : ""}
             <button type="button" data-pact="world-meta" data-sys="${s.id}" data-body="${b.id}" data-tooltip="Наместник, гарнизон и порядок"><i class="fa-solid fa-user-tie"></i></button>` : ""}
             ${canEditBody ? `<button type="button" data-pact="tithe" data-sys="${s.id}" data-body="${b.id}" data-tooltip="Десятина и освобождения"><i class="fa-solid fa-scale-balanced"></i></button>` : ""}
             ${isGM ? `<button type="button" class="${b.isCapital ? "on" : ""}" data-pact="capital" data-sys="${s.id}" data-body="${b.id}" data-tooltip="Назначить столицей Протектората"><i class="fa-solid fa-crown"></i></button>` : ""}`}
      </div>` : ""}
    </div>`;
  };

  const center = `<main class="px-center">
    <div class="px-chead">
      <b>Миры Протектората</b>
      <div class="px-filter">
        <a class="${!filterMode ? "on" : ""}" data-pact="psys" data-id="">Все (${snap.systems.length})</a>
        ${snap.stats.activeCrises ? `<a class="${filterMode === "_crises" ? "on" : ""} warn" data-pact="psys" data-id="_crises"><i class="fa-solid fa-triangle-exclamation"></i> Кризисы (${snap.stats.activeCrises})</a>` : ""}
        ${snap.stats.isolatedSystems ? `<a class="${filterMode === "_isolated" ? "on" : ""} warn" data-pact="psys" data-id="_isolated"><i class="fa-solid fa-link-slash"></i> Отрезанные (${snap.stats.isolatedSystems})</a>` : ""}
        ${snap.systems.map(s => `<a class="${filterMode === s.id ? "on" : ""}" data-pact="psys" data-id="${s.id}">${esc(s.name)}</a>`).join("")}
      </div>
    </div>
    ${shownSys.length ? shownSys.map(s => `
      <section class="px-sys">
        <header>
          ${starIco(s.starClass)}
          <span>${esc(s.name)}</span>
          <em>${esc(s.region || "Фронтир")}</em>
          <span class="px-sup-pill" style="--tc:${s.supply.color}"><i class="fa-solid ${s.supply.icon}"></i>${esc(s.supply.label)} · ${Math.round(s.supply.eff * 100)}%</span>
          ${s.ships.length ? `<span class="px-sup-pill" style="--tc:#8fb3d9"><i class="fa-solid fa-rocket"></i>${s.ships.length} кор.</span>` : ""}
          <a class="px-mini" data-pact="sys-sheet" data-id="${s.id}" data-tooltip="Открыть лист системы"><i class="fa-solid fa-book-open"></i></a>
        </header>
        <div class="px-worlds">
          ${s.bodies.length ? s.bodies.map(b => renderWorldCard(s, b)).join("") : ixNote("В системе нет тел, кроме звезды.")}
        </div>
      </section>`).join("")
      : `<div class="px-empty"><i class="fa-solid fa-crown"></i><b>${snap.systems.length ? "Нет систем по фильтру" : "Протекторат ещё не основан"}</b><span>${snap.systems.length ? "Сбросьте фильтр выше." : "Примите системы во владение во вкладке «ГМ» или из досье системы на карте."}</span></div>`}
  </main>`;

  // ── Правая колонка: 6 вкладок ──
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
    ${ixSec("Летопись циклов", st.history.length ? st.history.map(h => `
      <div class="px-hist kind-${h.eventKind || "neutral"}">
        <div class="px-hist-h"><b>Цикл #${h.cycle}</b><em>${esc(h.eventTitle || "")}</em></div>
        ${h.crisisTarget ? `<small>Цель: ${esc(h.crisisTarget)}</small>` : ""}
        ${h.pf != null ? `<small>ФП: ${h.pf} · Порядок: ${h.avgOrder}%${h.completedCount ? ` · Построено: ${h.completedCount}` : ""}</small>` : ""}
        ${h.note ? `<small>${esc(h.note)}</small>` : ""}
        ${h.deficits?.length ? `<small class="bad">Дефицит: ${esc(h.deficits.join(", "))}</small>` : ""}
      </div>`).join("") : ixNote("Летопись пуста — завершите первый стратегический цикл."), String(st.history.length))}`;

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

  const right = `<aside class="px-right">
    <nav class="ix-tabs px-tabs">${rTabs.map(t => `<a class="${t === curTab ? "on" : ""}" data-pact="ptab" data-tab="${t.key}" data-tooltip="${esc(t.label)}"><i class="fa-solid ${t.icon}"></i><span>${esc(t.label)}</span>${t.count ? `<em>${t.count}</em>` : ""}</a>`).join("")}</nav>
    <div class="px-rbody">${curTab.html}</div>
  </aside>`;

  return `<div class="px">${left}${center}${right}</div>`;
}

// ════════════════════════════════════════════════════════════════════════
//  Диалоги Протектората (Тест ФП, Постройка, Наместник, Склады, Колонизация)
// ════════════════════════════════════════════════════════════════════════

export function openAcquisitionDialog(atlasData = null) {
  const snap = getLiveProtectorate(atlasData);
  const pf = snap.pf.effective;
  const isGM = !!game.user?.isGM;
  const rarOpts = Object.entries(ACQ_RARITY_MOD).map(([k, v]) => `<option value="${k}" ${k === "0" ? "selected" : ""}>${esc(v.label)} (${v.mod >= 0 ? "+" : ""}${v.mod})</option>`).join("");
  const sclOpts = Object.values(ACQ_SCALE_MOD).map(v => `<option value="${v.key}">${esc(v.label)} (${v.mod >= 0 ? "+" : ""}${v.mod})</option>`).join("");
  const qualOpts = Object.values(ACQ_QUALITY_MOD).map(v => `<option value="${v.key}" ${v.key === "common" ? "selected" : ""}>${esc(v.label)} (${v.mod >= 0 ? "+" : ""}${v.mod})</option>`).join("");
  const stkOpts = RES_KEYS.map(k => `<option value="${k}">${esc(RESOURCE_TYPES[k].label)} (склад: ${snap.stockpile[k] || 0})</option>`).join("");

  const html = `<div class="sx-dlg px-acq-dlg">
    <div class="px-acq-banner">
      <div><small>Эффективный ФП</small><b>${pf}</b></div>
      <div class="arrow">→</div>
      <div><small>Итоговый порог</small><b data-acq-target>${pf}</b></div>
    </div>
    <label><span>Предмет / Сделка</span><input type="text" name="itemName" placeholder="напр. Силовой клинок, партия лазганов, контракт наёмников…"/></label>
    <div class="px-dlg-row">
      <label><span>Редкость</span><select name="rarity">${rarOpts}</select></label>
      <label><span>Качество</span><select name="quality">${qualOpts}</select></label>
    </div>
    <label><span>Масштаб партии</span><select name="scale">${sclOpts}</select></label>
    <div class="px-dlg-row">
      <label><span>Временное сжигание ФП (+10 за −1 ФП)</span><input type="number" name="burnPf" min="0" max="5" value="0" ${isGM ? "" : 'disabled data-tooltip="Сжигание ФП применяет Мастер"'}/></label>
      <label><span>Доп. модификатор</span><input type="number" name="extraMod" value="0"/></label>
    </div>
    <div class="px-dlg-row">
      <label><span>Усиление со складов (+10 за ${ACQ_STOCKPILE_UNIT} ед.)</span>
        <select name="stockpileSteps" ${isGM ? "" : 'disabled data-tooltip="Трату складов применяет Мастер"'}><option value="0">Без траты складов (+0)</option><option value="1">−${ACQ_STOCKPILE_UNIT} со склада (+10)</option><option value="2">−${ACQ_STOCKPILE_UNIT * 2} со склада (+20)</option></select>
      </label>
      <label><span>Ресурс со склада</span><select name="stockpileKey" ${isGM ? "" : "disabled"}>${stkOpts}</select></label>
    </div>
  </div>`;

  const readOpts = (root) => {
    const q = (n) => root.querySelector(`[name="${n}"]`);
    return {
      itemName: (q("itemName")?.value || "").trim(),
      rarity: q("rarity")?.value || "0",
      quality: q("quality")?.value || "common",
      scale: q("scale")?.value || "",
      burnPf: isGM ? (Number(q("burnPf")?.value) || 0) : 0,
      extraMod: Number(q("extraMod")?.value) || 0,
      stockpileSteps: isGM ? (Number(q("stockpileSteps")?.value) || 0) : 0,
      stockpileKey: q("stockpileKey")?.value || ""
    };
  };

  new (Dlg())({
    title: "Тест Фактора Прибыли — Приобретение",
    content: html,
    buttons: {
      roll: { icon: '<i class="fa-solid fa-dice-d20"></i>', label: "Бросок ФП!", callback: async h => { await performAcquisitionRoll(readOpts(h[0].querySelector(".sx-dlg") || h[0])); } },
      cancel: { label: "Отмена" }
    },
    default: "roll",
    render: h => {
      const dlgRoot = h[0].querySelector(".sx-dlg") || h[0];
      const out = h[0].querySelector("[data-acq-target]");
      const upd = () => {
        const calc = computeAcquisitionTarget(pf, readOpts(dlgRoot));
        if (out) out.textContent = String(calc.target);
      };
      dlgRoot.addEventListener("input", upd);
      dlgRoot.addEventListener("change", upd);
      upd();
    }
  }, { classes: ["warhammer-dbc", "wh-sx-dlg"], width: 520 }).render(true);
}

function openBuildImprovementDialog(sysActor, bodyItem, onDone) {
  const st = getProtectorateState();
  const s = bodyItem.system;
  const key = s.allegiance === "mechanicus" ? "mechanicus" : s.allegiance === "astartes" ? "astartes" : s.allegiance === "chaos" ? "chaos" : "rogueTrader";
  const pool = improvementPool({ bodyType: s.bodyType, worldClass: s.worldClass, key });
  const existing = new Set((s.improvements || []).map(i => i.name));
  const avail = pool.filter(p => !existing.has(p.n));

  const html = `<div class="sx-dlg">
    <p class="sx-dlg-hint">${st.sandboxMode ? "Режим Песочницы: постройка завершится мгновенно и без траты складов." : "Стоимость списывается со складов Протектората; постройка идёт в очередь циклов."}</p>
    <label><span>Проект развития</span>
      <select name="preset">${avail.map((p, i) => {
        const sp = BUILD_COSTS[p.c] || BUILD_COSTS._default;
        const catLbl = IMP_CATEGORIES[p.c]?.label || p.c;
        return `<option value="${i}">${esc(p.n)} [${esc(catLbl)}] · ${st.sandboxMode ? "мгновенно" : `${sp.cycles} ц. (${fmtCost(sp.cost)})`}</option>`;
      }).join("")}<option value="_custom">— Свой проект (вручную) —</option></select>
    </label>
    <div data-custom-fields style="display:none">
      <label><span>Название</span><input type="text" name="cname" placeholder="Название сооружения"/></label>
      <label><span>Категория</span><select name="ccat">${Object.entries(IMP_CATEGORIES).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join("")}</select></label>
      <label><span>Описание</span><input type="text" name="cdesc" placeholder="Краткий эффект…"/></label>
    </div>
  </div>`;

  new (Dlg())({
    title: `Постройка на ${bodyItem.name}`,
    content: html,
    buttons: {
      ok: {
        icon: '<i class="fa-solid fa-hammer"></i>', label: st.sandboxMode ? "Построить" : "В очередь",
        callback: async h => {
          const dlgRoot = h[0].querySelector(".sx-dlg") || h[0];
          const q = (n) => dlgRoot.querySelector(`[name="${n}"]`);
          let imp, cat;
          if (q("preset")?.value === "_custom") {
            const name = (q("cname")?.value || "").trim();
            if (!name) return;
            cat = q("ccat")?.value || "";
            imp = makeImprovement({ n: name, d: (q("cdesc")?.value || "").trim(), r: {}, c: cat });
          } else {
            const p = avail[Number(q("preset")?.value)];
            if (!p) return;
            cat = p.c;
            imp = makeImprovement(p);
          }
          const ok = await enqueueBuild(sysActor, bodyItem, { kind: "improvement", label: `${imp.name} (${bodyItem.name})`, cat, payload: { imp } });
          if (ok && onDone) onDone();
        }
      },
      cancel: { label: "Отмена" }
    },
    render: h => {
      const sel = h[0].querySelector("[name=preset]");
      const box = h[0].querySelector("[data-custom-fields]");
      const toggle = () => { box.style.display = sel.value === "_custom" ? "block" : "none"; };
      sel.addEventListener("change", toggle);
      toggle();
    }
  }, { classes: ["warhammer-dbc", "wh-sx-dlg"], width: 500 }).render(true);
}

function openWorldMetaDialog(bodyItem, onDone) {
  const st = getProtectorateState();
  const meta = st.worlds[bodyItem.id] || {};
  const html = `<div class="sx-dlg">
    <label><span>Наместник / Губернатор</span><input type="text" name="governor" value="${esc(meta.governor || "")}" placeholder="Имя губернатора или Дом…"/></label>
    <div class="px-dlg-row">
      <label><span>Порядок (0–100)</span><input type="number" name="order" min="0" max="100" value="${meta.order ?? 65}"/></label>
      <label><span>Доп. гарнизон (+5 Обороны/ед.)</span><input type="number" name="garrison" min="0" max="20" value="${meta.garrison ?? 0}"/></label>
    </div>
    <label><span>Уровень развития</span>
      <select name="tier">${Object.values(COLONY_TIERS).filter(t => t.key !== "capital").map(t => `<option value="${t.key}" ${(meta.tier || "colony") === t.key ? "selected" : ""}>${esc(t.label)}</option>`).join("")}</select>
    </label>
  </div>`;

  new (Dlg())({
    title: `Управление миром: ${bodyItem.name}`,
    content: html,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-floppy-disk"></i>', label: "Сохранить",
        callback: async h => {
          const dlgRoot = h[0].querySelector(".sx-dlg") || h[0];
          const q = (n) => dlgRoot.querySelector(`[name="${n}"]`);
          const cur = getProtectorateState();
          cur.worlds[bodyItem.id] = {
            ...(cur.worlds[bodyItem.id] || {}),
            governor: (q("governor")?.value || "").trim(),
            order: Math.max(0, Math.min(100, Math.round(Number(q("order")?.value) || 0))),
            garrison: Math.max(0, Math.min(20, Math.round(Number(q("garrison")?.value) || 0))),
            tier: q("tier")?.value || "colony"
          };
          await saveProtectorateState(cur);
          if (onDone) onDone();
        }
      },
      cancel: { label: "Отмена" }
    }
  }, { classes: ["warhammer-dbc", "wh-sx-dlg"], width: 420 }).render(true);
}

function openStockpileDialog(onDone) {
  const st = getProtectorateState();
  const html = `<div class="sx-dlg">
    <p class="sx-dlg-hint">Прямая корректировка складов Протектората (только Мастер).</p>
    <div class="px-costs">${RES_KEYS.map(k => `<label><img src="${RESOURCE_ICONS[k]}" alt=""/><span>${RESOURCE_TYPES[k].label}</span>
      <input type="number" min="0" name="s_${k}" value="${st.stockpile[k] || 0}"/></label>`).join("")}</div>
  </div>`;
  new (Dlg())({
    title: "Склады Протектората",
    content: html,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-floppy-disk"></i>', label: "Сохранить",
        callback: async h => {
          const dlgRoot = h[0].querySelector(".sx-dlg") || h[0];
          const cur = getProtectorateState();
          for (const k of RES_KEYS) cur.stockpile[k] = Math.max(0, Math.round(Number(dlgRoot.querySelector(`[name="s_${k}"]`)?.value) || 0));
          await saveProtectorateState(cur);
          if (onDone) onDone();
        }
      },
      cancel: { label: "Отмена" }
    }
  }, { classes: ["warhammer-dbc", "wh-sx-dlg"], width: 480 }).render(true);
}

function openColonizeDialog(sysActor, bodyItem, onDone) {
  const st = getProtectorateState();
  const classes = ["frontier", "mining", "agri", "industrial", "fortress", "civilised", "shrine"];
  const html = `<div class="sx-dlg">
    <p class="sx-dlg-hint">${st.sandboxMode ? "Режим Песочницы: колония будет основана без списания ресурсов." : `Стоимость основания аванпоста: ${fmtCost(COLONIZE_COST)}.`}</p>
    <label><span>Профиль колонии</span>
      <select name="wc">${classes.map(c => `<option value="${c}">${esc(WORLD_CLASSES[c] || c)}</option>`).join("")}</select>
    </label>
  </div>`;
  new (Dlg())({
    title: `Колонизация: ${bodyItem.name}`,
    content: html,
    buttons: {
      ok: {
        icon: '<i class="fa-solid fa-flag"></i>', label: "Основать аванпост",
        callback: async h => {
          const wc = h[0].querySelector("[name=wc]").value;
          const ok = await colonizeBodyFromProtectorate(sysActor, bodyItem, { worldClass: wc });
          if (ok && onDone) onDone();
        }
      },
      cancel: { label: "Отмена" }
    }
  }, { classes: ["warhammer-dbc", "wh-sx-dlg"], width: 420 }).render(true);
}

// ════════════════════════════════════════════════════════════════════════
//  Обработка действий и событий вкладки «Протекторат»
// ════════════════════════════════════════════════════════════════════════

export async function handleProtectorateAction(act, btn, D, hooks) {
  const { render, openMapSystem, atlasData } = hooks;
  const isGM = !!game.user?.isGM;
  const set = (k, v) => {
    if (!isGM) {
      ui.notifications?.warn("Изменять настройки мира Протектората может только Мастер.");
      return Promise.resolve(null);
    }
    return game.settings.set(NS, k, v);
  };
  const sysActor = btn.dataset.sys ? game.actors.get(btn.dataset.sys) : null;
  const bodyItem = sysActor && btn.dataset.body ? sysActor.items.get(btn.dataset.body) : null;
  const canEditBody = isGM || (canManageProtectorate() && !!sysActor?.isOwner);

  switch (act) {
    case "ptab": D.protTab = btn.dataset.tab; render(); return;
    case "psys": D.protSys = btn.dataset.id || ""; render(); return;
    case "goto-crises": D.protTab = "crises"; render(); return;
    case "dyn-toggle": if (!isGM) return; D.protDynEdit = !D.protDynEdit; render(); return;
    case "goto": openMapSystem(btn.dataset.id); return;
    case "sys-sheet": game.actors.get(btn.dataset.id)?.sheet?.render(true); return;
    case "acq-roll": openAcquisitionDialog(atlasData); return;

    case "sync-pf": {
      if (!game.user.isGM) return;
      const snap = getLiveProtectorate(atlasData);
      const n = await syncProfitFactorToActors(snap.pf.effective);
      ui.notifications.info(n ? `ФП (${snap.pf.effective}) синхронизирован на ${n} лист(а) Вольных Торговцев.` : `ФП уже актуален (${snap.pf.effective}).`);
      return;
    }

    case "toggle-sandbox": {
      if (!game.user.isGM) return;
      const st = getProtectorateState();
      st.sandboxMode = !st.sandboxMode;
      await saveProtectorateState(st);
      ui.notifications.info(st.sandboxMode ? "Песочница Протектората включена (мгновенная постройка)." : "Стратегический режим Протектората (трата складов и очереди).");
      render(); return;
    }

    case "run-cycle": {
      if (!game.user.isGM) return;
      const snap = getLiveProtectorate(atlasData);
      const ok = await Dlg().confirm({
        title: `Завершить Стратегический цикл #${snap.state.cycle}?`,
        content: `<p>Будет выполнен расчёт цикла #${snap.state.cycle}:</p>
          <ul>
            <li>Обновление Складов по нетто-балансу</li>
            <li>Продвижение очередей строительства (${snap.stats.activeQueues})</li>
            <li>Пересчёт Порядка миров и бросок <b>1d100 События</b></li>
            <li>Публикация Летописи в чат и синхронизация ФП</li>
          </ul>`
      });
      if (ok) { await executeProtectorateCycle({ advanceWorldTime: false, syncPF: true }); render(); }
      return;
    }

    case "roll-event": {
      if (!game.user.isGM) return;
      const roll = Math.floor(Math.random() * 100) + 1;
      const ev = pickProtectorateEvent(roll);
      const snap = getLiveProtectorate(atlasData);
      if (ev.crisis && snap.systems.length) {
        const st = getProtectorateState();
        const tgt = snap.systems[Math.floor(Math.random() * snap.systems.length)];
        const b = tgt.bodies.find(x => x.isColony) || tgt.bodies[0];
        st.crises.unshift({
          id: foundry.utils.randomID(), eventId: ev.id, title: ev.title, desc: ev.desc,
          sysId: tgt.id, sysName: tgt.name, bodyId: b?.id || "", bodyName: b?.name || "",
          severity: ev.crisis.severity, effect: foundry.utils.deepClone(ev.crisis.effect || {}),
          options: foundry.utils.deepClone(ev.crisis.options || []), startedCycle: st.cycle
        });
        await saveProtectorateState(st);
        ui.notifications.warn(`1d100 = ${roll}: новый кризис «${ev.title}» в системе ${tgt.name}!`);
      } else if (ev.immediate) {
        const st = getProtectorateState();
        if (ev.immediate.stockpile) {
          for (const [k, v] of Object.entries(ev.immediate.stockpile)) {
            if (k in st.stockpile) st.stockpile[k] = Math.max(0, (Number(st.stockpile[k]) || 0) + Number(v || 0));
          }
        }
        if (ev.immediate.pfEarned) st.pf.earned += Number(ev.immediate.pfEarned) || 0;
        if (ev.immediate.pfTempBonus) st.pf.tempBonus += Number(ev.immediate.pfTempBonus) || 0;
        if (ev.immediate.orderDelta) {
          const allWorlds = snap.systems.flatMap(s => s.bodies.filter(b => b.isColony));
          for (const w of allWorlds) {
            const cur = st.worlds[w.id]?.order ?? w.order;
            const nextOrder = Math.max(0, Math.min(100, cur + Number(ev.immediate.orderDelta || 0)));
            st.worlds[w.id] = { ...(st.worlds[w.id] || {}), tier: st.worlds[w.id]?.tier || w.tierKey, order: nextOrder };
          }
        }
        st.history = [{
          cycle: st.cycle, at: Date.now(),
          eventTitle: ev.title, eventKind: ev.kind || "neutral", eventRoll: roll,
          note: ev.desc
        }, ...st.history].slice(0, 24);
        await saveProtectorateState(st);
        ui.notifications.info(`1d100 = ${roll}: ${ev.title} — ${ev.desc} (эффект применён)`);
      } else {
        ui.notifications.info(`1d100 = ${roll}: ${ev.title} — ${ev.desc}`);
      }
      render(); return;
    }

    case "crisis-resolve": {
      if (!isGM) { ui.notifications?.warn("Разрешать кризисы Протектората может только Мастер."); return; }
      await resolveProtectorateCrisis(btn.dataset.cid, btn.dataset.opt, atlasData);
      render(); return;
    }

    case "crest": {
      if (!isGM) return;
      const FP = foundry.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;
      new FP({ type: "image", current: game.settings.get(NS, "dynastyCrest") || "", callback: async p => { await set("dynastyCrest", p); render(); } }).browse();
      return;
    }

    case "w-priv": {
      if (!isGM) { ui.notifications?.warn("Изменять Патент может только Мастер."); return; }
      const st = getProtectorateState();
      const age = WARRANT_AGES[st.warrant.age] || WARRANT_AGES.millennial;
      const key = btn.dataset.key;
      const i = st.warrant.privileges.indexOf(key);
      if (i >= 0) st.warrant.privileges.splice(i, 1);
      else {
        if (st.warrant.privileges.length >= age.edictSlots) {
          ui.notifications.warn(`Возраст Патента допускает не более ${age.edictSlots} привилегий.`);
          return;
        }
        st.warrant.privileges.push(key);
      }
      await saveProtectorateState(st); render(); return;
    }

    case "w-obl": {
      if (!isGM) { ui.notifications?.warn("Изменять Патент может только Мастер."); return; }
      const st = getProtectorateState();
      const key = btn.dataset.key;
      const i = st.warrant.obligations.indexOf(key);
      if (i >= 0) st.warrant.obligations.splice(i, 1);
      else st.warrant.obligations.push(key);
      await saveProtectorateState(st); render(); return;
    }

    case "pf-delta": {
      if (!isGM) return;
      const st = getProtectorateState();
      st.pf.earned += Number(btn.dataset.d) || 0;
      await saveProtectorateState(st); render(); return;
    }

    case "extr": {
      if (!isGM || !bodyItem) return;
      const k = btn.dataset.res;
      const cur = extractiumList(bodyItem.system.extractiums);
      if (cur.includes(k)) {
        await bodyItem.update({ "system.extractiums": cur.filter(x => x !== k) });
        invalidateProtectorateCache();
      } else {
        await enqueueBuild(sysActor, bodyItem, {
          kind: "extractium", label: `Экстракциум: ${RESOURCE_TYPES[k]?.label || k} (${bodyItem.name})`,
          cat: "raw", payload: { resKey: k }
        });
      }
      render(); return;
    }

    case "imp-add": if (isGM && sysActor && bodyItem) openBuildImprovementDialog(sysActor, bodyItem, render); return;
    case "imp-edit": if (canEditBody && sysActor && bodyItem) { const imp = (bodyItem.system.improvements || []).find(i => i.id === btn.dataset.id); if (imp) openEditImprovementDialog(sysActor, bodyItem, imp, () => { invalidateProtectorateCache(); render(); }); } return;
    case "imp-del": if (canEditBody && bodyItem) {
      const list = (bodyItem.system.improvements || []).filter(i => i.id !== btn.dataset.id);
      await bodyItem.update({ "system.improvements": list });
      invalidateProtectorateCache(); render();
    } return;
    case "q-cancel": {
      if (!isGM) return;
      const st = getProtectorateState();
      const target = st.queues.find(q => q.id === btn.dataset.id);
      if (!target) return;
      st.queues = st.queues.filter(q => q.id !== target.id);
      if (target.cost && typeof target.cost === "object") {
        for (const [k, v] of Object.entries(target.cost)) {
          const amt = Math.max(0, Math.round(Number(v) || 0));
          if (amt > 0 && k in st.stockpile) st.stockpile[k] = (Number(st.stockpile[k]) || 0) + amt;
        }
      }
      await saveProtectorateState(st);
      ui.notifications?.info(`Строительство «${target.label}» отменено${target.cost ? ", ресурсы возвращены на склады" : ""}.`);
      render(); return;
    }
    case "tier-up": if (isGM && sysActor && bodyItem) { await upgradeColonyTier(sysActor, bodyItem); render(); } return;
    case "pacify": if (isGM) { await pacifyWorld(btn.dataset.body); render(); } return;
    case "world-meta": if (isGM && bodyItem) openWorldMetaDialog(bodyItem, render); return;
    case "colonize": if (isGM && sysActor && bodyItem) openColonizeDialog(sysActor, bodyItem, render); return;
    case "tithe": if (canEditBody && sysActor && bodyItem) openTitheDialog(sysActor, bodyItem, () => { invalidateProtectorateCache(); render(); }); return;
    case "capital": if (isGM && sysActor && bodyItem) { await set("protectorateCapital", `${sysActor.id}.${bodyItem.id}`); invalidateProtectorateCache(); render(); } return;
    case "stockpile-edit": if (isGM) openStockpileDialog(render); return;

    case "ship-resupply": {
      if (!isGM) { ui.notifications?.warn("Снабжение корабля со складов Протектората выполняет Мастер."); return; }
      const sh = game.actors.get(btn.dataset.ship);
      const sy = game.actors.get(btn.dataset.sys);
      await resupplyShipAtProtectorate(sh, sy);
      render(); return;
    }
    case "ship-repair": {
      if (!isGM) { ui.notifications?.warn("Ремонт корабля со складов Протектората выполняет Мастер."); return; }
      const sh = game.actors.get(btn.dataset.ship);
      const sy = game.actors.get(btn.dataset.sys);
      await repairShipAtProtectorate(sh, sy);
      render(); return;
    }

    case "add-sys": {
      if (!game.user.isGM) return;
      const sys = game.actors.get(btn.dataset.id);
      if (!sys) return;
      const own = { ...(sys.ownership || {}) };
      for (const u of game.users) if (!u.isGM && game.actors.some(c => c.type === "character" && c.testUserPermission(u, "OWNER") && c.system?.isRogueTrader)) own[u.id] = Math.max(own[u.id] || 0, 3);
      await sys.update({ "system.inProtectorate": true, ownership: own });
      invalidateProtectorateCache();
      ui.notifications.info(`${sys.name} принята в протекторат.`);
      render(); return;
    }
    case "rem-sys": {
      if (!game.user.isGM) return;
      const sys = game.actors.get(btn.dataset.id);
      if (!sys) return;
      await sys.update({ "system.inProtectorate": false });
      if ((game.settings.get(NS, "protectorateCapital") || "").startsWith(sys.id + ".")) await set("protectorateCapital", "");
      if (D.protSys === sys.id) D.protSys = "";
      invalidateProtectorateCache();
      render(); return;
    }

    case "contract-add": if (isGM) openContractDialog(null, () => { invalidateProtectorateCache(); render(); }); return;
    case "contract-edit": {
      if (!isGM) return;
      const c = (game.settings.get(NS, "protectorateContracts") || []).find(x => x.id === btn.dataset.id);
      if (c) openContractDialog(c, () => { invalidateProtectorateCache(); render(); });
      return;
    }
    case "contract-del": {
      if (!isGM) return;
      const ok = await Dlg().confirm({ title: "Разорвать контракт?", content: "<p>Убрать контракт из списка протектората?</p>" });
      if (ok) { await set("protectorateContracts", (game.settings.get(NS, "protectorateContracts") || []).filter(c => c.id !== btn.dataset.id)); invalidateProtectorateCache(); render(); }
      return;
    }
    case "reg-del": if (isGM) { await set("regions", (game.settings.get(NS, "regions") || []).filter(x => x !== btn.dataset.v)); render(); } return;
    case "dyn-del": if (isGM) { await set("dynasties", (game.settings.get(NS, "dynasties") || []).filter(x => x !== btn.dataset.v)); render(); } return;
  }
}

export async function handleProtectorateFieldChange(target, render) {
  const path = target.dataset.pfield;
  if (path && game.user.isGM) {
    const st = getProtectorateState();
    const [sec, key] = path.split(".");
    if (sec === "warrant" && key) {
      st.warrant[key] = target.value;
      // Обрезаем лишние привилегии при смене возраста патента
      const maxSlots = (WARRANT_AGES[st.warrant.age] || WARRANT_AGES.millennial).edictSlots;
      if (st.warrant.privileges.length > maxSlots) st.warrant.privileges = st.warrant.privileges.slice(0, maxSlots);
    } else if (sec === "edicts" && key) {
      st.edicts[key] = target.value;
    }
    await saveProtectorateState(st);
    render();
    return true;
  }
  const bKey = target.dataset.pbool;
  if (bKey && game.user.isGM) {
    const st = getProtectorateState();
    st[bKey] = !!target.checked;
    await saveProtectorateState(st);
    render();
    return true;
  }
  return false;
}

export async function handleProtectorateSubmit(form, D, render) {
  const kind = form.dataset.pform;
  if (!kind || !game.user.isGM) return false;
  const set = (k, v) => game.settings.set(NS, k, v);
  if (kind === "dyn") {
    await set("playerDynasty", (form.elements.name?.value || "").trim());
    await set("dynastyMotto", (form.elements.motto?.value || "").trim());
    D.protDynEdit = false;
    render();
    return true;
  }
  if (kind === "costs") {
    const obj = {};
    for (const k of RES_KEYS) {
      const v = Math.max(0, Math.round(Number(form.elements[`c_${k}`]?.value) || 0));
      if (v > 0) obj[k] = v;
    }
    await set("protectorateOtherCosts", obj);
    invalidateProtectorateCache();
    ui.notifications.info("Прочие траты сохранены.");
    render();
    return true;
  }
  if (kind === "reg") {
    const v = (form.elements.v?.value || "").trim();
    const cur = game.settings.get(NS, "regions") || [];
    if (v && !cur.includes(v)) await set("regions", [...cur, v].sort((a, b) => a.localeCompare(b, "ru")));
    render();
    return true;
  }
  if (kind === "dyns") {
    const v = (form.elements.v?.value || "").trim();
    const cur = game.settings.get(NS, "dynasties") || [];
    if (v && !cur.includes(v)) await set("dynasties", [...cur, v].sort((a, b) => a.localeCompare(b, "ru")));
    render();
    return true;
  }
  return false;
}
