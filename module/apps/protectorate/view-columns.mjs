// module/apps/protectorate/view-columns.mjs
// Левая колонка (Династия/ФП/Цикл), центральная колонка (Миры/Очереди) и сборка renderProtectorateView.

import {
  RESOURCE_TYPES, RESOURCE_ICONS, TITHE_GRADES, WORLD_CLASSES, IMP_CATEGORIES,
  improvementFlow, improvementEffects
} from "../../constants/star-system.mjs";
import {
  WARRANT_AGES, WARRANT_ORIGINS, COLONY_TIERS, nextColonyTier,
  EXTRACTIUM_BUILD, COLONIZE_COST, PACIFY_COST
} from "../../constants/protectorate.mjs";
import { bodyIcon } from "../sector-system.mjs";
import { esc, ixSec, ixKpis, ixNote } from "../sector-ix.mjs";
import { NS, RAW_KEYS, hasExtractium, canManageProtectorate } from "./state.mjs";
import { getLiveProtectorate } from "./store.mjs";
import { fmtCost } from "./dialogs.mjs";
import { starIco, renderProtectorateRightColumn } from "./view-tabs.mjs";
import { renderNonProtectorateCampaign } from "../campaign/index.mjs";
import { renderRetinuePanel } from "../campaign/radial-retinue.mjs";
import { renderModeSwitcher } from "../campaign/shared-ui.mjs";

export function renderProtectorateView(D, atlasData) {
  const snap = getLiveProtectorate(atlasData);
  const st = snap.state;
  const isGM = game.user.isGM;
  const altView = renderNonProtectorateCampaign({ D, snap, isGM });
  if (altView) return altView;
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
    pf.dynastyMod ? `Наследие Династии: ${pf.dynastyMod >= 0 ? "+" : ""}${pf.dynastyMod}` : "",
    pf.diplomacyMod ? `Дипломатия: ${pf.diplomacyMod >= 0 ? "+" : ""}${pf.diplomacyMod}` : "",
    pf.contractMod ? `Контракты: ${pf.contractMod >= 0 ? "+" : ""}${pf.contractMod}` : "",
    pf.deficitPenalty ? `Дефицит: −${pf.deficitPenalty}` : "",
    pf.tempBonus ? `Врем. бонус: +${pf.tempBonus}` : "",
    pf.tempBurn ? `Сжигание ФП: −${pf.tempBurn}` : ""
  ].filter(Boolean).join(" · ");

  const cyclePct = Math.min(100, Math.round((st.daysInCycle / Math.max(1, st.cycleDays)) * 100));
  const cycleReady = st.daysInCycle >= st.cycleDays;
  const snapCount = st.cycleSnapshots?.length || 0;
  const canRollback = snapCount > 0 || st.cycle > 1;
  const rollbackTip = snapCount > 0
    ? `Откатить цикл #${st.cycleSnapshots[0].cycle} (полный откат складов, очередей, кризисов и летописи · снимков: ${snapCount})`
    : st.cycle > 1
      ? `Откатить счётчик до Цикла #${st.cycle - 1} (без снимка прошлых складов)`
      : "Нет завершённых циклов для отката";
  const wAge = WARRANT_AGES[st.warrant.age] || WARRANT_AGES.millennial;
  const wOri = WARRANT_ORIGINS[st.warrant.origin] || WARRANT_ORIGINS.sectorLord;

  const left = `<aside class="px-left">
    ${renderModeSwitcher("rogueTrader", isGM, { compact: true })}
    <div class="px-dyn">
      <div class="px-crest ${!crest ? "is-medallion" : ""} ${isGM ? "can" : ""}" ${isGM ? `data-pact="crest" data-tooltip="Выбрать герб династии"` : ""}>${crest ? `<img src="${esc(crest)}" alt=""/>` : `<img src="systems/warhammer-dbc/assets/rogue-trader/ui/rt-gmc-throne-crest.webp" alt=""/>`}</div>
      <div class="px-dyn-t">
        <small>Династия Вольного Торговца</small>
        <b>${esc(dyn || "Без имени")}</b>
        ${motto ? `<em>«${esc(motto)}»</em>` : ""}
      </div>
      <div class="px-dyn-tools">
        <a class="px-mini" data-pact="ptab" data-tab="dynasty" data-tooltip="Открыть подглаву «Династия и Наследие»"><i class="fa-solid fa-crown"></i></a>
        ${isGM ? `<a class="px-mini" data-pact="dyn-toggle" data-tooltip="Быстро изменить имя и девиз"><i class="fa-solid fa-pen"></i></a>` : ""}
      </div>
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
        <em data-tooltip="${st.trackTravelDays ? "Дни цикла (учитываются межпланетные и варп-перелёты)" : "Дни цикла (автоучёт перелётов отключён Мастером)"}">${st.daysInCycle} / ${st.cycleDays} сут.</em>
      </div>
      <div class="px-bar"><i style="width:${cyclePct}%"></i></div>
      ${isGM ? `<div class="px-days-ctrl">
        <button type="button" class="px-day-btn" data-pact="days-delta" data-d="-10" ${st.daysInCycle <= 0 ? "disabled" : ""} data-tooltip="Отмотать 10 суток">−10</button>
        <button type="button" class="px-day-btn" data-pact="days-delta" data-d="-1" ${st.daysInCycle <= 0 ? "disabled" : ""} data-tooltip="Отмотать 1 сутки">−1</button>
        <input type="number" class="px-days-in" data-pfield="cycle.daysInCycle" value="${st.daysInCycle}" min="0" step="1" aria-label="Прошедшие дни цикла" data-tooltip="Задать точное число прошедших дней в цикле"/>
        <button type="button" class="px-day-btn" data-pact="days-delta" data-d="1" data-tooltip="Прибавить 1 сутки">+1</button>
        <button type="button" class="px-day-btn" data-pact="days-delta" data-d="10" data-tooltip="Прибавить 10 суток">+10</button>
      </div>
      <button type="button" class="px-travel-btn ${st.trackTravelDays ? "on" : ""}" data-pact="toggle-travel-days" data-tooltip="Автоматически засчитывать дни межпланетных и варп-перелётов кораблей игроков в счётчик цикла Протектората">
        <i class="fa-solid ${st.trackTravelDays ? "fa-shuttle-space" : "fa-ban"}"></i>
        <span>${st.trackTravelDays ? "Учёт перелётов: ВКЛ" : "Учёт перелётов: ВЫКЛ"}</span>
      </button>
      <div class="px-cycle-acts">
        <button type="button" class="go" data-pact="run-cycle" data-tooltip="Завершить стратегический цикл: обновить склады, продвинуть очереди, бросить событие и записать летопись"><i class="fa-solid fa-forward-step"></i>Завершить цикл</button>
        <button type="button" data-pact="rollback-cycle" ${canRollback ? "" : "disabled"} data-tooltip="${esc(rollbackTip)}"><i class="fa-solid fa-rotate-left"></i></button>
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
            ${b.worldOrderDrift ? `<span class="px-wtag" style="--tc:${b.worldOrderDrift > 0 ? "#9ab38a" : "#d86a6a"}" data-tooltip="Собственный дрейф Порядка мира за цикл (класс + постройки)"><i class="fa-solid fa-scale-balanced"></i>${b.worldOrderDrift > 0 ? "+" : ""}${b.worldOrderDrift}/ц.</span>` : ""}
            ${b.governor ? `<span class="px-wtag gov" data-tooltip="Наместник / Губернатор">${esc(b.governor)}</span>` : ""}
          </div>
        </div>
        ${b.profile?.traits?.length ? `<div class="px-w-traits">${b.profile.traits.map(tr =>
          `<span class="px-wtrait t-${esc(tr.tone)}" data-tooltip="${esc(tr.tip)}">${esc(tr.label)}</span>`
        ).join("")}</div>` : ""}` : ""}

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
          const fl = improvementFlow(im);
          const fx = improvementEffects(im);
          const givesTx = Object.entries(fl.gives).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} +${v}`).join(", ");
          const spendsTx = Object.entries(fl.spends).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} −${v}`).join(", ");
          const fxTx = [
            fx.def ? `Оборона +${fx.def}` : "",
            fx.order ? `Порядок ${fx.order > 0 ? "+" : ""}${fx.order}` : "",
            fx.orderDrift ? `Дрейф ${fx.orderDrift > 0 ? "+" : ""}${fx.orderDrift}/ц.` : "",
            fx.pf ? `ФП +${fx.pf}` : "",
            fx.shipyard ? "Верфь" : "",
            fx.scrutiny ? `Ордосы +${fx.scrutiny}` : ""
          ].filter(Boolean).join(" · ");
          const tip = [im.desc || im.name, givesTx ? `Даёт: ${givesTx}` : "", spendsTx ? `Тратит: ${spendsTx}` : "", fxTx ? `Эффекты: ${fxTx}` : ""].filter(Boolean).join(" | ");
          return `<span class="px-imp" data-tooltip="${esc(tip)}">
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
             ${b.order < 90 ? `<button type="button" data-pact="pacify" data-sys="${s.id}" data-body="${b.id}" data-tooltip="Усмирить мир (+15% Порядка · ${st.sandboxMode ? "Песочница" : fmtCost(PACIFY_COST)})"><i class="fa-solid fa-gavel"></i></button>` : ""}
             <button type="button" data-pact="world-meta" data-sys="${s.id}" data-body="${b.id}" data-tooltip="Наместник, гарнизон и порядок"><i class="fa-solid fa-user-tie"></i></button>` : ""}
             ${canEditBody ? `<button type="button" data-pact="tithe" data-sys="${s.id}" data-body="${b.id}" data-tooltip="Десятина и освобождения"><i class="fa-solid fa-scale-balanced"></i></button>` : ""}
             ${isGM ? `<button type="button" class="${b.isCapital ? "on" : ""}" data-pact="capital" data-sys="${s.id}" data-body="${b.id}" data-tooltip="Назначить столицей Протектората"><i class="fa-solid fa-crown"></i></button>` : ""}`}
      </div>` : ""}
    </div>`;
  };

  const rtStage = D.cmStage === "retinue" ? "retinue" : "worlds";
  const rtMembers = st.campaign?.retinue?.members || [];
  const center = `<main class="px-center">
    <div class="cm-stage-bar is-rt">
      <div class="cm-stage-tabs">
        <button type="button" class="${rtStage === "worlds" ? "on" : ""}" data-pact="cm-stage" data-stage="worlds">
          <i class="fa-solid fa-crown"></i>Миры Протектората <em>${snap.systems.length}</em>
        </button>
        <button type="button" class="${rtStage === "retinue" ? "on" : ""}" data-pact="cm-stage" data-stage="retinue">
          <i class="fa-solid fa-circle-nodes"></i>Свита (Круг) <em>${rtMembers.length}</em>
        </button>
      </div>
    </div>
    ${rtStage === "retinue"
      ? renderRetinuePanel({ retinue: st.campaign?.retinue, modeKey: "rogueTrader", D, isGM, compact: false })
      : `<div class="px-chead">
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
      : `<div class="px-empty"><i class="fa-solid fa-crown"></i><b>${snap.systems.length ? "Нет систем по фильтру" : "Протекторат ещё не основан"}</b><span>${snap.systems.length ? "Сбросьте фильтр выше." : "Примите системы во владение во вкладке «ГМ» или из досье системы на карте."}</span></div>`}`}
  </main>`;

  const right = renderProtectorateRightColumn({
    D, snap, isGM, dynName: dyn, crest, motto, contracts, otherCosts, regions, dynasties, wAge, wOri
  });

  return `<div class="px">${left}${center}${right}</div>`;
}
