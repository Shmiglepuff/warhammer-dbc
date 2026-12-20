// module/apps/campaign/shared-ui.mjs
// Общие UI-компоненты для всех 10 режимов «Штаба Кампании»: переключатель режима,
// привязка систем сектора, живой флот Foundry и карточка пресета.

import {
  CAMPAIGN_MODES, CAMPAIGN_MODE_GROUPS, THREAT_LEVELS, getCampaignModeDef
} from "../../constants/campaign-modes.mjs";
import { esc, ixSec, ixNote } from "../sector-ix.mjs";
import { STAR_COLOR } from "../sector/state-storage.mjs";

export const starIco = (cls) => `<span class="ix-star" style="--c:${STAR_COLOR[cls] || "#e9c46a"}"><i></i></span>`;

/** Компактный переключатель режима кампании (для ГМа в левой колонке или вкладке «ГМ»). */
export function renderModeSwitcher(activeKey, isGM, { compact = false } = {}) {
  const def = getCampaignModeDef(activeKey);
  const crestThumb = def.crestImg
    ? `<img class="cm-mode-crest" src="${esc(def.crestImg)}" alt=""/>`
    : `<i class="fa-solid ${def.icon}"></i>`;
  if (!isGM) {
    return `<div class="cm-mode-badge" style="--cm-acc:${def.accent}">
      ${crestThumb}
      <span>${esc(def.label)}</span>
    </div>`;
  }
  const groups = Object.values(CAMPAIGN_MODE_GROUPS);
  const optionsHtml = groups.map(grp => {
    const items = Object.values(CAMPAIGN_MODES).filter(m => m.group === grp.key);
    return `<optgroup label="${esc(grp.label)}">${items.map(m =>
      `<option value="${m.key}" ${m.key === def.key ? "selected" : ""}>${esc(m.label)}</option>`
    ).join("")}</optgroup>`;
  }).join("");

  return `<div class="cm-mode-switch ${compact ? "is-compact" : ""}" style="--cm-acc:${def.accent}">
    <div class="cm-mode-head">
      ${crestThumb}
      <span>Режим кампании</span>
    </div>
    <select class="cm-mode-sel" data-pfield="campaign.mode" aria-label="Режим кампании" data-tooltip="${esc(def.desc)}">
      ${optionsHtml}
    </select>
  </div>`;
}

/** Плитка выбора режима кампании во вкладке «ГМ» (с кнопкой загрузки стартового пресета). */
export function renderModeGmSection(activeKey) {
  const def = getCampaignModeDef(activeKey);
  const groups = Object.values(CAMPAIGN_MODE_GROUPS);
  const grid = groups.map(grp => {
    const items = Object.values(CAMPAIGN_MODES).filter(m => m.group === grp.key);
    return `<div class="cm-mgrp">
      <div class="cm-mgrp-lbl"><i class="fa-solid ${grp.icon}"></i>${esc(grp.label)}</div>
      <div class="cm-mgrid">${items.map(m => `
        <button type="button" class="cm-mcard ${m.key === def.key ? "is-on" : ""}" style="--cm-acc:${m.accent}" data-pact="cm-set-mode" data-mode="${m.key}" data-tooltip="${esc(m.desc)}">
          ${m.crestImg ? `<img class="cm-mcard-crest" src="${esc(m.crestImg)}" alt=""/>` : `<i class="fa-solid ${m.icon}"></i>`}
          <span>${esc(m.tabLabel)}</span>
        </button>`).join("")}</div>
    </div>`;
  }).join("");

  return ixSec("Режим и Шаблон Кампании", `
    <p class="px-p">Переключение режима мгновенно меняет интерфейс под нужную фракцию, <b>не удаляя данные</b> остальных режимов и Протектората.</p>
    ${grid}
    <div class="sx-btns">
      <button type="button" class="go" data-pact="cm-load-preset" data-tooltip="Заполнить текущий режим тематическим примером свиты, операций/дел и разведки (дополняет или заменяет пустые блоки)"><i class="fa-solid fa-wand-magic-sparkles"></i>Загрузить шаблон «${esc(def.tabLabel)}»</button>
      <button type="button" data-pact="cm-profile-edit"><i class="fa-solid fa-pen"></i>Профиль штаба</button>
    </div>`);
}

/** Вернуть кликабельную плашку звёздной системы из живого мира Foundry. */
export function renderSystemPill(systemId, fallbackLabel = "") {
  const isGM = Boolean(globalThis.game?.user?.isGM);
  const sys = systemId ? globalThis.game?.actors?.get?.(systemId) : null;
  if (sys && (isGM || sys.visible !== false)) {
    return `<a class="cm-sys-pill" data-pact="goto" data-id="${esc(sys.id)}" data-tooltip="Показать систему на карте сектора">
      <i class="fa-solid fa-location-crosshairs"></i><span>${esc(sys.name)}${fallbackLabel ? ` · ${esc(fallbackLabel)}` : ""}</span>
    </a>`;
  }
  if (fallbackLabel) {
    return `<span class="cm-sys-pill is-static"><i class="fa-solid fa-globe"></i><span>${esc(fallbackLabel)}</span></span>`;
  }
  if (sys) {
    return `<span class="cm-sys-pill is-static"><i class="fa-solid fa-eye-slash"></i><span>Скрытая система</span></span>`;
  }
  return "";
}

/** Список всех видимых систем сектора для привязки в выпадающих списках. */
export function listWorldStarSystems() {
  const isGM = Boolean(globalThis.game?.user?.isGM);
  return (globalThis.game?.actors?.filter?.(a => a.type === "starSystem" && (isGM || a.visible !== false)) || [])
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

/** Общая вкладка «Разведданные о противнике» (используется во Фронте, Инквизиции и Варбанде). */
export function renderEnemiesTab({ enemies = [], isGM, title = "Разведданные о противнике", emptyText = "Досье противников пока пусто." }) {
  const cards = enemies.length ? enemies.map(e => {
    const th = THREAT_LEVELS[e.threat] || THREAT_LEVELS[3];
    return `<article class="cm-enemy-card" style="--cm-th:${th.color}">
      <header class="cm-ec-head">
        <div class="cm-ec-ava">${e.img ? `<img src="${esc(e.img)}" alt=""/>` : `<i class="fa-solid fa-skull"></i>`}</div>
        <div class="cm-ec-id">
          <b>${esc(e.name)}</b>
          <small>${[e.faction, e.strength].filter(Boolean).map(esc).join(" · ") || "Силы уточняются"}</small>
        </div>
        <div class="px-cr-tools">
          <a class="px-mini" data-pact="cm-enemy-chat" data-id="${esc(e.id)}" data-tooltip="Отправить разведсводку в чат"><i class="fa-solid fa-bullhorn"></i></a>
          ${isGM ? `
            <a class="px-mini" data-pact="cm-enemy-edit" data-id="${esc(e.id)}" data-tooltip="Дописать / изменить досье"><i class="fa-solid fa-pen"></i></a>
            <a class="px-mini bad" data-pact="cm-enemy-del" data-id="${esc(e.id)}" data-tooltip="Удалить досье"><i class="fa-solid fa-xmark"></i></a>` : ""}
        </div>
      </header>
      <div class="cm-ec-meta">
        <span class="cm-pill" style="--pc:${th.color}">${esc(th.label)}</span>
        ${e.systemId ? renderSystemPill(e.systemId) : ""}
      </div>
      ${e.desc ? `<div class="cm-ec-desc">${esc(e.desc)}</div>` : ""}
      ${e.tactics ? `<div class="cm-ec-kv"><span><i class="fa-solid fa-chess"></i> Тактика:</span> ${esc(e.tactics)}</div>` : ""}
      ${e.weaknesses ? `<div class="cm-ec-kv is-good"><span><i class="fa-solid fa-crosshairs"></i> Уязвимости:</span> ${esc(e.weaknesses)}</div>` : ""}
      ${isGM && e.gmNote ? `<div class="px-dip-gmnote"><i class="fa-solid fa-eye-slash"></i> ${esc(e.gmNote)}</div>` : ""}
    </article>`;
  }).join("") : ixNote(emptyText);

  return ixSec(title, `
    ${cards}
    ${isGM ? `<div class="sx-btns"><button type="button" class="go" data-pact="cm-enemy-add"><i class="fa-solid fa-plus"></i>Добавить досье врага</button></div>` : ""}
  `, String(enemies.length));
}

/** Общая вкладка «Живой Флот» из актёров кораблей Foundry. */
export function renderCampaignFleetTab({ snap, isGM, title = "Корабли и Флотилия" }) {
  const ships = snap?.fleet || [];
  const allShips = (globalThis.game?.actors?.filter?.(a => a.type === "ship" && (isGM || a.visible !== false)) || []);
  const shown = ships.length ? ships : allShips.map(a => ({
    id: a.id, name: a.name,
    shipType: a.system?.shipType || "ship",
    hullValue: Number(a.system?.hullIntegrity?.value) || 0,
    hullMax: Number(a.system?.derived?.hullIntegrityMax) || Number(a.system?.hullIntegrity?.max) || 0,
    supplies: a.system?.derived?.supplies?.value ?? (Number(a.system?.supplies?.value) || 0),
    suppliesMax: Number(a.system?.derived?.supplies?.max) || Number(a.system?.supplies?.max) || 100,
    sysId: ""
  }));

  const rows = shown.length ? shown.map(sh => {
    const hullPct = sh.hullMax > 0 ? Math.min(100, Math.round((sh.hullValue / sh.hullMax) * 100)) : 100;
    const supPct  = sh.suppliesMax > 0 ? Math.min(100, Math.round((sh.supplies / sh.suppliesMax) * 100)) : 100;
    return `<div class="cm-ship-row">
      <div class="cm-ship-h">
        <i class="fa-solid fa-rocket"></i>
        <b>${esc(sh.name)}</b>
        ${sh.sysId ? renderSystemPill(sh.sysId) : ""}
        <a class="px-mini" data-pact="cm-open-actor" data-id="${esc(sh.id)}" data-tooltip="Открыть лист корабля"><i class="fa-solid fa-up-right-from-square"></i></a>
      </div>
      <div class="cm-ship-bars">
        <span data-tooltip="Целостность корпуса"><em>Корпус</em><b>${sh.hullValue}/${sh.hullMax || "?"}</b><i class="cm-mbar"><u style="width:${hullPct}%"></u></i></span>
        <span data-tooltip="Припасы и автономность"><em>Припасы</em><b>${sh.supplies}/${sh.suppliesMax || "?"}</b><i class="cm-mbar is-sup"><u style="width:${supPct}%"></u></i></span>
      </div>
    </div>`;
  }).join("") : ixNote("В мире пока нет видимых кораблей (актёров типа «Корабль»). Создайте корабль — он автоматически появится здесь.");

  return ixSec(title, rows, String(shown.length));
}

/** Компактный список систем сектора в левой колонке (для быстрого перехода на карту). */
export function renderSectorQuickSystems(activeSysId = "") {
  const systems = listWorldStarSystems().slice(0, 18);
  if (!systems.length) return ixNote("В секторе пока нет систем.");
  return systems.map(a => {
    const star = a.items?.find?.(i => i.type === "celestialBody" && i.system?.bodyType === "star");
    const bodies = a.items?.filter?.(i => i.type === "celestialBody" && i.system?.bodyType !== "star")?.length || 0;
    return `<div class="px-sysrow ${activeSysId === a.id ? "on" : ""}">
      <a class="nm" data-pact="goto" data-id="${esc(a.id)}" data-tooltip="Перейти к системе на карте">
        ${starIco(star?.system?.starClass || a.system?.dominantStar)}
        <span>${esc(a.name)}</span>
        <em>${bodies}</em>
      </a>
      <a class="px-mini" data-pact="sys-sheet" data-id="${esc(a.id)}" data-tooltip="Открыть лист системы"><i class="fa-solid fa-book-open"></i></a>
    </div>`;
  }).join("");
}
