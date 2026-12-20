// module/apps/campaign/radial-retinue.mjs
// Единое интерактивное радиальное («Орбита») и иерархическое («Схема») меню Свиты
// для ВСЕХ 10 режимов кампании (включая Вольного Торговца, Инквизицию, Гвардию,
// Варбанду, Астартес, Друкхари, Арлекинов, Корсаров, Мир-Корабль и Ковен).

import { MEMBER_STATUSES, getCampaignModeDef } from "../../constants/campaign-modes.mjs";
import { esc, ixNote } from "../sector-ix.mjs";
import { computeRadialLayout, resolveRetinueMemberDisplay } from "./state.mjs";

function memberMetricPill(member, modeDef, disp) {
  const kind = modeDef.retinueBadge || "none";
  if (kind === "stealth") {
    const lo = Math.min(member.planetStealth ?? 80, member.sectorStealth ?? 90);
    const band = lo === (member.planetStealth ?? 80) ? disp.planetBand : disp.sectorBand;
    return `<span class="cm-node-badge" style="--bc:${band.color}" data-tooltip="Скрытность · Планета ${member.planetStealth}% / Сектор ${member.sectorStealth}%">
      <i class="fa-solid ${band.icon}"></i>${member.planetStealth}%/${member.sectorStealth}%
    </span>`;
  }
  if (kind === "strength" && (member.maxStrength || 1) > 1) {
    const pct = Math.round((member.strength / Math.max(1, member.maxStrength)) * 100);
    const col = pct >= 75 ? "#6cd69a" : pct >= 45 ? "#e5b352" : "#df4b4e";
    return `<span class="cm-node-badge" style="--bc:${col}" data-tooltip="Численность подразделения: ${member.strength} из ${member.maxStrength}">
      <i class="fa-solid fa-users"></i>${member.strength}/${member.maxStrength}
    </span>`;
  }
  if (kind === "loyalty" && member.ring !== "center") {
    const b = disp.loyaltyBand;
    return `<span class="cm-node-badge" style="--bc:${b.color}" data-tooltip="Лояльность: ${member.loyalty}% (${b.label})">
      <i class="fa-solid fa-heart-pulse"></i>${member.loyalty}%
    </span>`;
  }
  return "";
}

const PURITY_SEAL_IMG = "systems/warhammer-dbc/assets/rogue-trader/ui/rt-purity-seal.webp";

function renderSuperiorBanner(retinue, modeDef, isGM, selectedId) {
  if (!retinue.showSuperior) return "";
  const sup = retinue.superior || {};
  const disp = resolveRetinueMemberDisplay(sup);
  const isSel = selectedId === "__superior__";
  const hasName = Boolean(sup.name || disp.actor);
  const isImperial = modeDef.group === "imperium";
  return `<div class="cm-sup-wrap">
    <div class="cm-sup-card ${isSel ? "is-sel" : ""}" data-pact="cm-ret-sel" data-id="__superior__">
      <div class="cm-sup-ava">
        <span class="cm-dial-port">
          ${disp.img
            ? `<img src="${esc(disp.img)}" alt=""/>`
            : (modeDef.crestImg ? `<img class="is-crest" src="${esc(modeDef.crestImg)}" alt=""/>` : `<i class="fa-solid fa-crown"></i>`)}
        </span>
      </div>
      <div class="cm-sup-tx">
        <small>${esc(sup.title || modeDef.terms?.superiorTitle || "Высшее командование")}</small>
        <b>${esc(hasName ? disp.name : "Не назначен (нажмите «Править»)")}</b>
        ${sup.zone ? `<em>${esc(sup.zone)}</em>` : ""}
      </div>
      ${isImperial ? `<img class="cm-sup-seal" src="${PURITY_SEAL_IMG}" alt="" aria-hidden="true"/>` : ""}
      <div class="cm-sup-acts">
        ${disp.canOpenActor ? `<a class="px-mini" data-pact="cm-open-actor" data-id="${esc(sup.actorId)}" data-tooltip="Открыть лист актёра"><i class="fa-solid fa-up-right-from-square"></i></a>` : ""}
        ${isGM ? `<a class="px-mini" data-pact="cm-sup-edit" data-tooltip="Настроить высшее командование / Лорда-Инквизитора"><i class="fa-solid fa-pen"></i></a>` : ""}
      </div>
    </div>
    <div class="cm-sup-stem" aria-hidden="true"><i></i></div>
  </div>`;
}

function renderInspector(retinue, modeDef, selectedId, isGM) {
  if (selectedId === "__superior__" && retinue.showSuperior) {
    const sup = retinue.superior || {};
    const disp = resolveRetinueMemberDisplay(sup);
    return `<div class="cm-ret-insp">
      <div class="cm-ri-head">
        <div class="cm-ri-ava"><span class="cm-dial-port">${disp.img ? `<img src="${esc(disp.img)}" alt=""/>` : (modeDef.crestImg ? `<img class="is-crest" src="${esc(modeDef.crestImg)}" alt=""/>` : `<i class="fa-solid fa-crown"></i>`)}</span></div>
        <div class="cm-ri-id">
          <small>${esc(sup.title || modeDef.terms?.superiorTitle || "Высшее командование")}</small>
          <b>${esc(sup.name || disp.name)}</b>
          ${sup.role ? `<em>${esc(sup.role)}</em>` : ""}
        </div>
        <div class="px-cr-tools">
          ${disp.canOpenActor ? `<a class="px-mini" data-pact="cm-open-actor" data-id="${esc(sup.actorId)}" data-tooltip="Открыть лист актёра"><i class="fa-solid fa-up-right-from-square"></i></a>` : ""}
          ${isGM ? `<a class="px-mini" data-pact="cm-sup-edit" data-tooltip="Редактировать"><i class="fa-solid fa-pen"></i></a>` : ""}
        </div>
      </div>
      ${sup.zone ? `<div class="cm-ri-zone"><span>Зона полномочий:</span> ${esc(sup.zone)}</div>` : ""}
      ${sup.note ? `<div class="cm-ri-note">${esc(sup.note)}</div>` : ""}
    </div>`;
  }

  const members = retinue.members || [];
  const member = members.find(m => m.id === selectedId) || members.find(m => m.ring === "center") || members[0];
  if (!member) return "";
  const disp = resolveRetinueMemberDisplay(member);
  const st = MEMBER_STATUSES[member.status] || MEMBER_STATUSES.active;
  const ringLabel = member.ring === "center"
    ? (modeDef.terms?.leaderTitle || "Лидер")
    : member.ring === "inner"
      ? (modeDef.terms?.innerLabel || "Внутренний круг")
      : (modeDef.terms?.outerLabel || "Внешний круг");

  let modeMetrics = "";
  if (modeDef.retinueBadge === "stealth") {
    modeMetrics = `<div class="cm-ri-stealth">
      <div class="cm-st-row">
        <span><i class="fa-solid fa-globe"></i> Планета: <b style="color:${disp.planetBand.color}">${member.planetStealth}%</b> <em>${esc(disp.planetBand.label)}</em></span>
        ${isGM ? `<div class="cm-st-btns">
          <button type="button" data-pact="cm-ret-stealth" data-id="${esc(member.id)}" data-scope="planet" data-d="-10">−10</button>
          <button type="button" data-pact="cm-ret-stealth" data-id="${esc(member.id)}" data-scope="planet" data-d="-5">−5</button>
          <button type="button" data-pact="cm-ret-stealth" data-id="${esc(member.id)}" data-scope="planet" data-d="5">+5</button>
          <button type="button" data-pact="cm-ret-stealth" data-id="${esc(member.id)}" data-scope="planet" data-d="10">+10</button>
        </div>` : ""}
      </div>
      <div class="cm-st-row">
        <span><i class="fa-solid fa-star"></i> Сектор: <b style="color:${disp.sectorBand.color}">${member.sectorStealth}%</b> <em>${esc(disp.sectorBand.label)}</em></span>
        ${isGM ? `<div class="cm-st-btns">
          <button type="button" data-pact="cm-ret-stealth" data-id="${esc(member.id)}" data-scope="sector" data-d="-10">−10</button>
          <button type="button" data-pact="cm-ret-stealth" data-id="${esc(member.id)}" data-scope="sector" data-d="-5">−5</button>
          <button type="button" data-pact="cm-ret-stealth" data-id="${esc(member.id)}" data-scope="sector" data-d="5">+5</button>
          <button type="button" data-pact="cm-ret-stealth" data-id="${esc(member.id)}" data-scope="sector" data-d="10">+10</button>
        </div>` : ""}
      </div>
      ${member.coverIdentity ? `<div class="cm-ri-cover"><i class="fa-solid fa-id-card"></i> Легенда: <b>${esc(member.coverIdentity)}</b></div>` : ""}
    </div>`;
  } else if (modeDef.retinueBadge === "strength" && (member.maxStrength || 1) > 1) {
    modeMetrics = `<div class="cm-ri-meter">
      <span><i class="fa-solid fa-users"></i> Состав: <b>${member.strength} / ${member.maxStrength}</b></span>
      ${isGM ? `<div class="cm-st-btns">
        <button type="button" data-pact="cm-ret-strength" data-id="${esc(member.id)}" data-d="-5">−5</button>
        <button type="button" data-pact="cm-ret-strength" data-id="${esc(member.id)}" data-d="-1">−1</button>
        <button type="button" data-pact="cm-ret-strength" data-id="${esc(member.id)}" data-d="1">+1</button>
        <button type="button" data-pact="cm-ret-strength" data-id="${esc(member.id)}" data-d="5">+5</button>
      </div>` : ""}
    </div>`;
  } else if (modeDef.retinueBadge === "loyalty" && member.ring !== "center") {
    modeMetrics = `<div class="cm-ri-meter">
      <span><i class="fa-solid fa-heart-pulse"></i> Лояльность: <b style="color:${disp.loyaltyBand.color}">${member.loyalty}% · ${esc(disp.loyaltyBand.label)}</b></span>
      ${isGM ? `<div class="cm-st-btns">
        <button type="button" data-pact="cm-ret-loyalty" data-id="${esc(member.id)}" data-d="-10">−10</button>
        <button type="button" data-pact="cm-ret-loyalty" data-id="${esc(member.id)}" data-d="10">+10</button>
      </div>` : ""}
    </div>`;
  }

  return `<div class="cm-ret-insp">
    <div class="cm-ri-head">
      <div class="cm-ri-ava" style="--sc:${st.color}">
        <span class="cm-dial-port">
          ${disp.img
            ? `<img src="${esc(disp.img)}" alt=""/>`
            : (member.ring === "center" && modeDef.crestImg ? `<img class="is-crest" src="${esc(modeDef.crestImg)}" alt=""/>` : `<i class="fa-solid fa-user-shield"></i>`)}
        </span>
      </div>
      <div class="cm-ri-id">
        <small>${esc(member.role || ringLabel)}${member.title ? ` · ${esc(member.title)}` : ""}</small>
        <b>${esc(disp.name)}</b>
        <span class="cm-pill" style="--pc:${st.color}"><i class="fa-solid ${st.icon}"></i>${esc(st.label)}</span>
      </div>
      <div class="px-cr-tools">
        ${disp.canOpenActor ? `<a class="px-mini" data-pact="cm-open-actor" data-id="${esc(member.actorId)}" data-tooltip="Открыть лист актёра Foundry"><i class="fa-solid fa-up-right-from-square"></i></a>` : ""}
        <a class="px-mini" data-pact="cm-ret-chat" data-id="${esc(member.id)}" data-tooltip="Показать досье участника в чат"><i class="fa-solid fa-bullhorn"></i></a>
        ${isGM ? `
          <a class="px-mini" data-pact="cm-ret-edit" data-id="${esc(member.id)}" data-tooltip="Править роль, портрет и зону ответственности"><i class="fa-solid fa-pen"></i></a>
          <a class="px-mini bad" data-pact="cm-ret-del" data-id="${esc(member.id)}" data-tooltip="Убрать из Свиты"><i class="fa-solid fa-xmark"></i></a>` : ""}
      </div>
    </div>
    ${member.zone ? `<div class="cm-ri-zone"><span>Зона ответственности:</span> ${esc(member.zone)}</div>` : ""}
    ${modeMetrics}
    ${member.note ? `<div class="cm-ri-note">${esc(member.note)}</div>` : ""}
    ${isGM && member.gmNote ? `<div class="px-dip-gmnote"><i class="fa-solid fa-eye-slash"></i> <b>Тайна ГМа:</b> ${esc(member.gmNote)}</div>` : ""}
  </div>`;
}

function renderRadialWheel(retinue, modeDef, selectedId) {
  const layout = computeRadialLayout(retinue);
  const selId = selectedId || layout.center?.id || "";

  const spokes = layout.edges.map(e => {
    const hi = e.fromId === selId || e.toId === selId;
    return `<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" class="cm-rad-spoke ${e.kind === "branch" ? "is-branch" : ""} ${hi ? "is-hi" : ""}"/>`;
  }).join("");

  const nodesHtml = layout.nodes.map(node => {
    const m = node.member;
    const disp = resolveRetinueMemberDisplay(m);
    const st = MEMBER_STATUSES[m.status] || MEMBER_STATUSES.active;
    const isSel = m.id === selId;
    const badge = memberMetricPill(m, modeDef, disp);
    const tip = [
      `${disp.name}${m.role ? ` (${m.role})` : ""}`,
      m.zone ? `Зона: ${m.zone}` : "",
      m.coverIdentity ? `Легенда: ${m.coverIdentity}` : "",
      disp.canOpenActor ? "Кнопка инспектора — открыть лист актёра" : ""
    ].filter(Boolean).join(" · ");

    const portraitHtml = disp.img
      ? `<img src="${esc(disp.img)}" alt=""/>`
      : (node.ring === "center" && modeDef.crestImg
          ? `<img class="is-crest" src="${esc(modeDef.crestImg)}" alt=""/>`
          : `<i class="fa-solid ${node.ring === "center" ? modeDef.icon : "fa-user-shield"}"></i>`);

    return `<button type="button" class="cm-rad-node is-${node.ring} ${isSel ? "is-sel" : ""} st-${m.status}"
      style="left:${node.xPct}%;top:${node.yPct}%;--sc:${st.color}"
      data-pact="cm-ret-sel" data-id="${esc(m.id)}" data-tooltip="${esc(tip)}">
      <span class="cm-rad-ring">
        <span class="cm-rad-port">${portraitHtml}</span>
        <i class="cm-rad-dot" style="background:${st.color};color:${st.color}"></i>
      </span>
      <span class="cm-rad-plaque">
        <b>${esc(disp.name)}</b>
        ${m.role ? `<small>${esc(m.role)}</small>` : ""}
      </span>
      ${badge}
    </button>`;
  }).join("");

  return `<div class="cm-rad-stage">
    <svg class="cm-rad-svg" viewBox="0 0 600 600" aria-hidden="true">
      ${layout.hasOuter ? `<circle cx="300" cy="300" r="${layout.rOuter}" class="cm-rad-orbit is-outer"/>` : ""}
      ${layout.hasInner ? `<circle cx="300" cy="300" r="${layout.rInner}" class="cm-rad-orbit is-inner"/>` : ""}
      <circle cx="300" cy="300" r="56" class="cm-rad-orbit is-core"/>
      ${spokes}
    </svg>
    <div class="cm-rad-nodes">${nodesHtml}</div>
  </div>`;
}

function renderHierarchyScheme(retinue, modeDef, selectedId, isGM) {
  const members = retinue.members || [];
  const tiers = [
    { key: "center", label: modeDef.terms?.leaderTitle || "Командир / Центр", items: members.filter(m => m.ring === "center") },
    { key: "inner",  label: modeDef.terms?.innerLabel || "Ближний круг",     items: members.filter(m => m.ring === "inner") },
    { key: "outer",  label: modeDef.terms?.outerLabel || "Агенты и отряды",  items: members.filter(m => m.ring === "outer") }
  ].filter(t => t.items.length > 0);

  return `<div class="cm-scheme">${tiers.map(tier => `
    <div class="cm-scheme-tier is-${tier.key}">
      <div class="cm-scheme-lbl">${esc(tier.label)} <em>${tier.items.length}</em></div>
      <div class="cm-scheme-grid">${tier.items.map(m => {
        const disp = resolveRetinueMemberDisplay(m);
        const st = MEMBER_STATUSES[m.status] || MEMBER_STATUSES.active;
        const isSel = m.id === selectedId;
        const badge = memberMetricPill(m, modeDef, disp);
        return `<div class="cm-tok-card ${isSel ? "is-sel" : ""}" style="--sc:${st.color}" data-pact="cm-ret-sel" data-id="${esc(m.id)}">
          <div class="cm-tok-frame">
            <span class="cm-dial-port">
              ${disp.img
                ? `<img src="${esc(disp.img)}" alt=""/>`
                : (tier.key === "center" && modeDef.crestImg ? `<img class="is-crest" src="${esc(modeDef.crestImg)}" alt=""/>` : `<i class="fa-solid ${tier.key === "center" ? modeDef.icon : "fa-user-shield"}"></i>`)}
            </span>
            <i class="cm-rad-dot" style="background:${st.color};color:${st.color}"></i>
          </div>
          <div class="cm-tok-body">
            <b>${esc(disp.name)}</b>
            <small class="cm-tok-role">${esc(m.role || tier.label)}</small>
            ${m.zone ? `<div class="cm-tok-zone">${esc(m.zone)}</div>` : ""}
            ${m.coverIdentity ? `<div class="cm-tok-cov"><i class="fa-solid fa-mask"></i>${esc(m.coverIdentity)}</div>` : ""}
            <div class="cm-tok-foot">
              ${badge}
              ${disp.canOpenActor ? `<a class="px-mini" data-pact="cm-open-actor" data-id="${esc(m.actorId)}" data-tooltip="Открыть лист актёра"><i class="fa-solid fa-up-right-from-square"></i></a>` : ""}
              ${isGM ? `<a class="px-mini" data-pact="cm-ret-edit" data-id="${esc(m.id)}" data-tooltip="Править"><i class="fa-solid fa-pen"></i></a>` : ""}
            </div>
          </div>
        </div>`;
      }).join("")}</div>
    </div>`).join("")}</div>`;
}

/**
 * Единый рендерер блока «Свита» (радиальная орбита + иерархическая схема + инспектор).
 * @param {object} opts
 * @param {object} opts.retinue
 * @param {string} opts.modeKey
 * @param {object} opts.D - UI state (D.cmRetView, D.cmRetSel)
 * @param {boolean} opts.isGM
 * @param {boolean} [opts.compact=false] - компактная посадка для правой колонки Протектората РТ
 */
export function renderRetinuePanel({ retinue, modeKey, D, isGM, compact = false }) {
  const modeDef = getCampaignModeDef(modeKey);
  const members = retinue?.members || [];
  const viewMode = D.cmRetView || retinue?.viewMode || "radial";
  const selectedId = D.cmRetSel || "";

  const toolbar = `<div class="cm-ret-bar">
    <div class="cm-ret-title">
      <i class="fa-solid fa-circle-nodes"></i>
      <span>${esc(modeDef.terms?.retinueTitle || "Свита")}</span>
      <em>${members.length}</em>
    </div>
    <div class="cm-ret-ctrl">
      <div class="cm-ret-seg" role="group" aria-label="Вид Свиты">
        <button type="button" class="${viewMode === "radial" ? "on" : ""}" data-pact="cm-ret-view" data-view="radial" data-tooltip="Радиальное меню Свиты (Орбита)"><i class="fa-solid fa-bullseye"></i>Орбита</button>
        <button type="button" class="${viewMode === "hierarchy" ? "on" : ""}" data-pact="cm-ret-view" data-view="hierarchy" data-tooltip="Схема с рамками токенов, ролями и зонами ответственности"><i class="fa-solid fa-sitemap"></i>Схема</button>
      </div>
      ${isGM ? `<div class="cm-ret-acts">
        <button type="button" class="go" data-pact="cm-ret-add" data-tooltip="Добавить участника Свиты (игрока или НПС)"><i class="fa-solid fa-user-plus"></i><span>Добавить</span></button>
        <button type="button" data-pact="cm-ret-import-pcs" data-tooltip="Автоматически подтянуть персонажей игроков в Свиту"><i class="fa-solid fa-users"></i><span>Игроки</span></button>
        <button type="button" class="is-ico ${retinue?.showSuperior ? "on" : ""}" data-pact="cm-sup-toggle" data-tooltip="Показать/скрыть верхний уровень командования (${esc(modeDef.terms?.superiorTitle || "Покровитель")})"><i class="fa-solid fa-crown"></i></button>
      </div>` : ""}
    </div>
  </div>`;

  const body = members.length
    ? `${renderSuperiorBanner(retinue, modeDef, isGM, selectedId)}
       <div class="cm-ret-layout ${compact ? "is-compact" : ""}">
         <div class="cm-ret-canvas">
           ${viewMode === "hierarchy"
             ? renderHierarchyScheme(retinue, modeDef, selectedId, isGM)
             : renderRadialWheel(retinue, modeDef, selectedId)}
         </div>
         ${renderInspector(retinue, modeDef, selectedId, isGM)}
       </div>`
    : `${renderSuperiorBanner(retinue, modeDef, isGM, selectedId)}
       <div class="cm-ret-empty">
         <i class="fa-solid fa-circle-nodes"></i>
         <b>Свита ещё не собрана</b>
         <span>Добавьте командира, игроков и ключевых НПС — или нажмите «Игроки» для быстрого импорта персонажей партии.</span>
         ${isGM ? `<div class="sx-btns">
           <button type="button" class="go" data-pact="cm-ret-add"><i class="fa-solid fa-user-plus"></i>Добавить участника</button>
           <button type="button" data-pact="cm-ret-import-pcs"><i class="fa-solid fa-users"></i>Импорт игроков</button>
           <button type="button" data-pact="cm-load-preset"><i class="fa-solid fa-wand-magic-sparkles"></i>Шаблон фракции</button>
         </div>` : ""}
       </div>`;

  return `<section class="cm-retinue ${compact ? "is-compact" : ""}" style="--cm-acc:${modeDef.accent}">
    ${toolbar}
    ${body}
  </section>`;
}
