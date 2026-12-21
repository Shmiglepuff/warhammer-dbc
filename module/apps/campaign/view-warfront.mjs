// module/apps/campaign/view-warfront.mjs
// Экран тактико-стратегического Фронта для Гвардии (Астра Милитарум), Астартес (Орден),
// Мира-Корабля (Асуряни/Иннари) и Кабала Друкхари (Рейды в Реальном Пространстве).

import {
  CAMPAIGN_STATUSES, OPERATION_STATUSES, UNIT_ECHELONS, UNIT_STATUSES, getCampaignModeDef
} from "../../constants/campaign-modes.mjs";
import { esc, ixSec, ixKpis, ixNote } from "../sector-ix.mjs";
import { computeWarfrontSummary } from "./state.mjs";
import { renderRetinuePanel } from "./radial-retinue.mjs";
import {
  renderModeSwitcher, renderModeGmSection, renderSystemPill,
  renderEnemiesTab, renderCampaignFleetTab, renderSectorQuickSystems
} from "./shared-ui.mjs";

function renderUnitTree(units, isGM) {
  if (!units.length) return ixNote("Подразделения ещё не внесены — добавьте штаб, полки, роты, отделения или крылья.");
  const byId = new Map(units.map(u => [u.id, u]));
  const children = new Map();
  const roots = [];
  for (const u of units) {
    if (u.parentId && byId.has(u.parentId) && u.parentId !== u.id) {
      if (!children.has(u.parentId)) children.set(u.parentId, []);
      children.get(u.parentId).push(u);
    } else {
      roots.push(u);
    }
  }
  const sortFn = (a, b) => ((UNIT_ECHELONS[a.echelon]?.tier ?? 2) - (UNIT_ECHELONS[b.echelon]?.tier ?? 2)) || a.name.localeCompare(b.name, "ru");
  roots.sort(sortFn);
  for (const arr of children.values()) arr.sort(sortFn);

  const visited = new Set();
  const draw = (u, depth) => {
    if (visited.has(u.id)) return "";
    visited.add(u.id);
    const ech = UNIT_ECHELONS[u.echelon] || UNIT_ECHELONS.regiment;
    const st = UNIT_STATUSES[u.status] || UNIT_STATUSES.ready;
    const pct = Math.round((u.strength / Math.max(1, u.maxStrength)) * 100);
    const sub = (children.get(u.id) || []).map(ch => draw(ch, Math.min(4, depth + 1))).join("");
    return `<div class="cm-unit-card" style="--depth:${depth};--uc:${st.color}">
      <div class="cm-u-head">
        <i class="fa-solid ${ech.icon}"></i>
        <div class="cm-u-id">
          <b>${esc(u.name)}</b>
          <small>${esc(ech.label)}${u.commander ? ` · ${esc(u.commander)}` : ""}</small>
        </div>
        <span class="cm-pill" style="--pc:${st.color}">${esc(st.label)}</span>
        ${isGM ? `<div class="px-cr-tools">
          <a class="px-mini" data-pact="cm-unit-edit" data-id="${esc(u.id)}" data-tooltip="Править подразделение"><i class="fa-solid fa-pen"></i></a>
          <a class="px-mini bad" data-pact="cm-unit-del" data-id="${esc(u.id)}" data-tooltip="Удалить"><i class="fa-solid fa-xmark"></i></a>
        </div>` : ""}
      </div>
      <div class="cm-u-stats">
        <span>Численность: <b>${u.strength}/${u.maxStrength}</b> (${pct}%)</span>
        <span>Боеготовность: <b>${u.readiness}%</b></span>
        ${isGM ? `<div class="cm-st-btns">
          <button type="button" data-pact="cm-unit-str" data-id="${esc(u.id)}" data-d="-5" data-tooltip="Потери −5">−5</button>
          <button type="button" data-pact="cm-unit-str" data-id="${esc(u.id)}" data-d="-1" data-tooltip="Потери −1">−1</button>
          <button type="button" data-pact="cm-unit-str" data-id="${esc(u.id)}" data-d="1" data-tooltip="Пополнение +1">+1</button>
          <button type="button" data-pact="cm-unit-str" data-id="${esc(u.id)}" data-d="5" data-tooltip="Пополнение +5">+5</button>
        </div>` : ""}
      </div>
      <div class="cm-mbar"><u style="width:${pct}%;background:${st.color}"></u></div>
      ${u.systemId ? `<div class="cm-ec-meta">${renderSystemPill(u.systemId)}</div>` : ""}
      ${u.note ? `<div class="cm-u-note">${esc(u.note)}</div>` : ""}
    </div>${sub}`;
  };
  return `<div class="cm-unit-tree">${roots.map(r => draw(r, 0)).join("")}</div>`;
}

function renderOperationsList(ops, camps, units, isGM) {
  const campById = new Map((camps || []).map(c => [c.id, c]));
  const unitById = new Map((units || []).map(u => [u.id, u]));
  if (!ops.length) return ixNote("Текущих операций пока нет.");
  return ops.map(o => {
    const st = OPERATION_STATUSES[o.status] || OPERATION_STATUSES.active;
    const camp = o.campaignId ? campById.get(o.campaignId) : null;
    const unit = o.unitId ? unitById.get(o.unitId) : null;
    return `<div class="cm-op-card" style="--oc:${st.color}">
      <div class="cm-op-h">
        <i class="fa-solid ${st.icon}" style="color:${st.color}"></i>
        <b>${esc(o.name)}</b>
        <span class="cm-pill" style="--pc:${st.color}">${esc(st.label)}</span>
        ${isGM ? `<div class="px-cr-tools">
          <a class="px-mini" data-pact="cm-op-edit" data-id="${esc(o.id)}" data-tooltip="Править операцию"><i class="fa-solid fa-pen"></i></a>
          <a class="px-mini bad" data-pact="cm-op-del" data-id="${esc(o.id)}" data-tooltip="Удалить"><i class="fa-solid fa-xmark"></i></a>
        </div>` : ""}
      </div>
      <div class="cm-op-tags">
        ${camp ? `<span><i class="fa-solid fa-flag"></i>${esc(camp.name)}</span>` : ""}
        ${unit ? `<span><i class="fa-solid fa-shield-halved"></i>${esc(unit.name)}</span>` : ""}
        ${o.systemId ? renderSystemPill(o.systemId) : ""}
      </div>
      ${o.objective ? `<div class="cm-op-obj"><b>Задача:</b> ${esc(o.objective)}</div>` : ""}
      ${o.outcomeReason ? `<div class="cm-op-reason"><b>Ход / Причина исхода:</b> ${esc(o.outcomeReason)}</div>` : ""}
      ${o.note ? `<div class="cm-u-note">${esc(o.note)}</div>` : ""}
      ${isGM && o.gmNote ? `<div class="px-dip-gmnote"><i class="fa-solid fa-eye-slash"></i> ${esc(o.gmNote)}</div>` : ""}
    </div>`;
  }).join("");
}

export function renderWarfrontCampaignCard(c, opsForCamp, isGM) {
  const st = CAMPAIGN_STATUSES[c.status] || CAMPAIGN_STATUSES.stalemate;
  const pct = Math.round((c.progress + 100) / 2);
  return `<article class="cm-camp-card" style="--cc:${st.color}">
    <header class="cm-camp-h">
      <div class="cm-camp-ico"><i class="fa-solid ${st.icon}"></i></div>
      <div class="cm-camp-t">
        <b>${esc(c.name)}</b>
        <div class="cm-camp-sub">
          <span class="cm-pill" style="--pc:${st.color}">${esc(st.label)} (${c.progress > 0 ? "+" : ""}${c.progress}%)</span>
          ${renderSystemPill(c.systemId, c.planetName)}
        </div>
      </div>
      <div class="px-cr-tools">
        <a class="px-mini" data-pact="cm-camp-chat" data-id="${esc(c.id)}" data-tooltip="Опубликовать сводку фронта в чат"><i class="fa-solid fa-bullhorn"></i></a>
        ${isGM ? `
          <a class="px-mini" data-pact="cm-camp-edit" data-id="${esc(c.id)}" data-tooltip="Править кампанию и причины побед/поражений"><i class="fa-solid fa-pen"></i></a>
          <a class="px-mini bad" data-pact="cm-camp-del" data-id="${esc(c.id)}" data-tooltip="Удалить кампанию"><i class="fa-solid fa-xmark"></i></a>` : ""}
      </div>
    </header>

    <div class="cm-front-meter">
      <div class="cm-fm-labels">
        <span class="is-bad">Поражение</span>
        <b>Линия фронта: ${c.progress > 0 ? "+" : ""}${c.progress}%</b>
        <span class="is-ok">Победа</span>
      </div>
      <div class="cm-fm-track">
        <span class="cm-fm-well">
          <i class="cm-fm-mid"></i>
          <u class="cm-fm-fill" style="width:${pct}%;background:${st.color}"></u>
        </span>
      </div>
      ${isGM ? `<div class="cm-st-btns is-right">
        <button type="button" data-pact="cm-camp-prog" data-id="${esc(c.id)}" data-d="-15">−15%</button>
        <button type="button" data-pact="cm-camp-prog" data-id="${esc(c.id)}" data-d="-5">−5%</button>
        <button type="button" data-pact="cm-camp-prog" data-id="${esc(c.id)}" data-d="5">+5%</button>
        <button type="button" data-pact="cm-camp-prog" data-id="${esc(c.id)}" data-d="15">+15%</button>
      </div>` : ""}
    </div>

    ${c.summary ? `<p class="cm-camp-sum">${esc(c.summary)}</p>` : ""}

    <div class="cm-reasons-grid">
      <div class="cm-reason-col is-win">
        <div class="cm-reason-h"><i class="fa-solid fa-trophy"></i> Факторы побед и успеха</div>
        ${c.victoryReasons?.length
          ? `<ul>${c.victoryReasons.map(r => `<li>${esc(r)}</li>`).join("")}</ul>`
          : `<span class="sx-dim">Факторы успеха не указаны</span>`}
      </div>
      <div class="cm-reason-col is-loss">
        <div class="cm-reason-h"><i class="fa-solid fa-triangle-exclamation"></i> Причины поражений и угрозы</div>
        ${c.defeatReasons?.length
          ? `<ul>${c.defeatReasons.map(r => `<li>${esc(r)}</li>`).join("")}</ul>`
          : `<span class="sx-dim">Критических потерь не отмечено</span>`}
      </div>
    </div>

    ${opsForCamp.length ? `<div class="cm-camp-ops">
      <div class="cm-camp-ops-h"><i class="fa-solid fa-crosshairs"></i> Связанные операции (${opsForCamp.length})</div>
      ${opsForCamp.map(o => {
        const ost = OPERATION_STATUSES[o.status] || OPERATION_STATUSES.active;
        return `<div class="cm-camp-oprow">
          <i class="fa-solid ${ost.icon}" style="color:${ost.color}"></i>
          <b>${esc(o.name)}</b>
          <span>${esc(o.outcomeReason || o.objective || ost.label)}</span>
        </div>`;
      }).join("")}
    </div>` : ""}

    ${isGM && c.gmNote ? `<div class="px-dip-gmnote"><i class="fa-solid fa-eye-slash"></i> ${esc(c.gmNote)}</div>` : ""}
  </article>`;
}

export function renderWarfrontView({ D, snap, isGM }) {
  const cm = snap.state.campaign;
  const def = getCampaignModeDef(cm.mode);
  const wf = cm.warfront;
  const sum = computeWarfrontSummary(wf, def);
  const stage = (D.cmStage === "front" || D.cmStage === "retinue")
    ? D.cmStage
    : (cm.mode === "astartes" ? "retinue" : "front");

  // ── ЛЕВАЯ КОЛОНКА: Штаб, Логистика, KPI, Системы ──
  const left = `<aside class="px-left cm-left" style="--cm-acc:${def.accent}">
    ${renderModeSwitcher(cm.mode, isGM)}
    <div class="px-dyn cm-org-head">
      <div class="px-crest ${!cm.profile.crest && def.crestImg ? "is-medallion" : ""} ${isGM ? "can" : ""}" ${isGM ? `data-pact="cm-crest" data-tooltip="Выбрать эмблему"` : ""}>
        ${(cm.profile.crest || def.crestImg) ? `<img src="${esc(cm.profile.crest || def.crestImg)}" alt=""/>` : `<i class="fa-solid ${def.icon}"></i>`}
      </div>
      <div class="px-dyn-t">
        <small>${esc(def.terms.orgLabel)}</small>
        <b>${esc(cm.profile.name || def.tabLabel)}</b>
        ${cm.profile.motto ? `<em>«${esc(cm.profile.motto)}»</em>` : ""}
      </div>
      ${isGM ? `<div class="px-dyn-tools"><a class="px-mini" data-pact="cm-profile-edit" data-tooltip="Править штаб и цель"><i class="fa-solid fa-pen"></i></a></div>` : ""}
    </div>

    ${cm.profile.currentObjective ? `<div class="cm-obj-box">
      <small><i class="fa-solid fa-bullseye"></i> Текущая директива</small>
      <p>${esc(cm.profile.currentObjective)}</p>
      ${renderSystemPill(cm.profile.currentSystemId, cm.profile.currentPlanet)}
    </div>` : ""}

    ${ixKpis([
      { v: sum.campaignCount, l: "кампаний", tip: `Успех/наступление: ${sum.wins} · Потери/отступление: ${sum.losses}` },
      { v: `${sum.avgLogistics}%`, l: "снабжение", cls: sum.criticalLogistics.length ? "bad" : "", tip: `Средний уровень логистики (${sum.criticalLogistics.length} крит.)` },
      { v: `${sum.strengthPct}%`, l: "состав", cls: sum.strengthPct < 50 ? "bad" : "", tip: `Суммарная численность подразделений: ${sum.totalStrength}/${sum.totalMaxStrength}` },
      { v: sum.enemyCount, l: "досье врага", tip: "Зафиксировано группировок противника" }
    ])}

    ${ixSec(def.terms.logisticsTitle || "Логистика и снабжение", sum.logEntries.map(l => `
      <div class="cm-log-row tone-${l.tone}" data-tooltip="${esc(l.note || l.label)}">
        <div class="cm-log-top">
          <span><i class="fa-solid ${l.icon}"></i>${esc(l.label)}</span>
          <b>${l.value}%</b>
        </div>
        <div class="cm-log-ctrl">
          <div class="cm-mbar"><u style="width:${l.value}%"></u></div>
          ${isGM ? `<div class="cm-st-btns">
            <button type="button" data-pact="cm-log-delta" data-key="${esc(l.key)}" data-d="-10">−10</button>
            <button type="button" data-pact="cm-log-delta" data-key="${esc(l.key)}" data-d="10">+10</button>
          </div>` : ""}
        </div>
        ${l.note ? `<small class="cm-log-note">${esc(l.note)}</small>` : ""}
      </div>`).join("") + (isGM ? `<div class="sx-btns"><button type="button" data-pact="cm-log-edit"><i class="fa-solid fa-boxes-stacked"></i>Править снабжение</button></div>` : ""))}

    ${ixSec("Системы сектора", renderSectorQuickSystems(cm.profile.currentSystemId))}
  </aside>`;

  // ── ЦЕНТР: Переключение «Фронт и Кампании» ↔ «Радиальная Свита / Рота» ──
  const frontHtml = wf.campaigns.length
    ? `<div class="cm-camp-list">${wf.campaigns.map(c =>
        renderWarfrontCampaignCard(c, wf.operations.filter(o => o.campaignId === c.id), isGM)
      ).join("")}</div>`
    : `<div class="px-empty">
        <i class="fa-solid ${def.icon}"></i>
        <b>${esc(def.terms.campaignsTitle || "Боевые кампании")} ещё не открыты</b>
        <span>Создайте кампанию с линией фронта и причинами побед/поражений — или загрузите готовый шаблон фракции.</span>
        ${isGM ? `<div class="sx-btns">
          <button type="button" class="go" data-pact="cm-camp-add"><i class="fa-solid fa-plus"></i>Добавить кампанию</button>
          <button type="button" data-pact="cm-load-preset"><i class="fa-solid fa-wand-magic-sparkles"></i>Шаблон «${esc(def.tabLabel)}»</button>
        </div>` : ""}
      </div>`;

  const center = `<main class="px-center cm-center" style="--cm-acc:${def.accent}">
    <div class="cm-stage-bar">
      <div class="cm-stage-tabs">
        <button type="button" class="${stage === "front" ? "on" : ""}" data-pact="cm-stage" data-stage="front">
          <i class="fa-solid ${def.icon}"></i>${esc(def.terms.campaignsTitle || "Кампании и Фронт")} <em>${wf.campaigns.length}</em>
        </button>
        <button type="button" class="${stage === "retinue" ? "on" : ""}" data-pact="cm-stage" data-stage="retinue">
          <i class="fa-solid fa-circle-nodes"></i>${cm.mode === "astartes" ? "Состав Роты (Круг)" : "Свита и Штаб (Круг)"} <em>${cm.retinue.members.length}</em>
        </button>
      </div>
      ${isGM && stage === "front" ? `<div class="cm-stage-acts">
        <button type="button" class="go" data-pact="cm-camp-add"><i class="fa-solid fa-plus"></i>Кампания</button>
        <button type="button" data-pact="cm-op-add"><i class="fa-solid fa-crosshairs"></i>Операция</button>
      </div>` : ""}
    </div>
    ${stage === "retinue"
      ? renderRetinuePanel({ retinue: cm.retinue, modeKey: cm.mode, D, isGM, compact: false })
      : frontHtml}
  </main>`;

  // ── ПРАВАЯ КОЛОНКА: Структура, Операции, Разведка, Флот, ГМ ──
  const tabUnits = ixSec(def.terms.unitsTitle || "Структура фронта и подразделения", `
    ${renderUnitTree(wf.units, isGM)}
    ${isGM ? `<div class="sx-btns">
      <button type="button" class="go" data-pact="cm-unit-add"><i class="fa-solid fa-plus"></i>Добавить подразделение</button>
      ${wf.units.length ? `
        <button type="button" data-pact="cm-bhq-push" data-tooltip="Отправить подразделения кампании в ростер Штаба Битв"><i class="fa-solid fa-chess-rook"></i>Отправить в Штаб Битв</button>
        <button type="button" data-pact="cm-bhq-pull" data-tooltip="Забрать потери и боевой дух из Штаба Битв обратно на фронт"><i class="fa-solid fa-rotate-left"></i>Забрать потери из Штаба Битв</button>` : ""}
    </div>` : ""}
  `, String(wf.units.length));

  const tabOps = ixSec(def.terms.opsTitle || "Текущие операции", `
    ${renderOperationsList(wf.operations, wf.campaigns, wf.units, isGM)}
    ${isGM ? `<div class="sx-btns"><button type="button" class="go" data-pact="cm-op-add"><i class="fa-solid fa-plus"></i>Добавить операцию</button></div>` : ""}
  `, String(wf.operations.length));

  const tabEnemies = renderEnemiesTab({
    enemies: wf.enemies,
    isGM,
    title: def.terms.enemiesTitle || "Разведданные о противнике",
    emptyText: "Противники пока не внесены — добавьте группировку, чтобы вести описание, тактику и уязвимости."
  });

  const tabFleet = renderCampaignFleetTab({ snap, isGM });
  const tabGM = isGM ? renderModeGmSection(cm.mode) : null;

  const rTabs = [
    { key: "units",   label: "Структура", icon: "fa-sitemap",        count: wf.units.length || null,      html: tabUnits },
    { key: "ops",     label: "Операции",  icon: "fa-crosshairs",     count: sum.activeOps || null,        html: tabOps },
    { key: "enemies", label: "Разведка",  icon: "fa-skull",          count: wf.enemies.length || null,    html: tabEnemies },
    { key: "fleet",   label: "Флот",      icon: "fa-rocket",         count: snap.fleet?.length || null,   html: tabFleet },
    tabGM != null ? { key: "gm", label: "ГМ", icon: "fa-sliders", html: tabGM } : null
  ].filter(Boolean);
  const curTab = rTabs.find(t => t.key === D.protTab) || rTabs[0];

  const right = `<aside class="px-right cm-right" style="--cm-acc:${def.accent}">
    <nav class="ix-tabs px-tabs">${rTabs.map(t => `<a class="${t === curTab ? "on active" : ""}" data-pact="ptab" data-tab="${t.key}" data-tooltip="${esc(t.label)}"><i class="fa-solid ${t.icon}"></i><span>${esc(t.label)}</span>${t.count ? `<em>${t.count}</em>` : ""}</a>`).join("")}</nav>
    <div class="px-rbody">${curTab.html}</div>
  </aside>`;

  return `<div class="px cm-px cm-eng-warfront cm-mode-${cm.mode}" style="--cm-acc:${def.accent}">${left}${center}${right}</div>`;
}
