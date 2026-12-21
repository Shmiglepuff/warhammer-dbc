// module/apps/campaign/view-inquisition.mjs
// Экран Инквизиции (Святые Ордосы), Труппы Арлекинов (Маска) и Ковена Гемункулов:
// Свита с рамками токенов/ролей/зон ответственности, Ордос/задача/планета,
// заметки и параллельные дела, а также двойная Скрытность (планета + сектор, группа + агенты).

import {
  CASE_STATUSES, CASE_PRIORITIES, NOTE_TAGS, getCampaignModeDef, stealthBandFor
} from "../../constants/campaign-modes.mjs";
import { esc, ixSec, ixKpis, ixNote } from "../sector-ix.mjs";
import { computeStealthSummary, resolveRetinueMemberDisplay } from "./state.mjs";
import { renderRetinuePanel } from "./radial-retinue.mjs";
import { renderEvidenceBoard } from "./evidence-board.mjs";
import {
  renderModeSwitcher, renderModeGmSection, renderSystemPill,
  renderEnemiesTab, renderCampaignFleetTab, renderSectorQuickSystems
} from "./shared-ui.mjs";

const PURITY_SEAL_IMG = "systems/warhammer-dbc/assets/rogue-trader/ui/rt-purity-seal.webp";

function renderStealthGauge({ label, icon, value, band, scope, memberId = "", isGM }) {
  const pact = memberId ? "cm-ret-stealth" : "cm-grp-stealth";
  const idAttr = memberId ? ` data-id="${esc(memberId)}"` : "";
  return `<div class="cm-st-gauge" style="--stc:${band.color}">
    <div class="cm-st-top">
      <span><i class="fa-solid ${icon}"></i> ${esc(label)}</span>
      <b style="color:${band.color}">${value}% · ${esc(band.label)}</b>
    </div>
    <div class="cm-st-ctrl">
      <div class="cm-mbar"><u style="width:${value}%;background:${band.color}"></u></div>
      ${isGM ? `<div class="cm-st-btns">
        <button type="button" data-pact="${pact}"${idAttr} data-scope="${scope}" data-d="-15" data-tooltip="−15% скрытности">−15</button>
        <button type="button" data-pact="${pact}"${idAttr} data-scope="${scope}" data-d="-5" data-tooltip="−5% скрытности">−5</button>
        <button type="button" data-pact="${pact}"${idAttr} data-scope="${scope}" data-d="5" data-tooltip="+5% скрытности">+5</button>
        <button type="button" data-pact="${pact}"${idAttr} data-scope="${scope}" data-d="15" data-tooltip="+15% скрытности">+15</button>
      </div>` : ""}
    </div>
  </div>`;
}

function renderCaseCard(c, membersById, isGM, { isMainCard = false, showSeal = false, showEvidence = false } = {}) {
  const st = CASE_STATUSES[c.status] || CASE_STATUSES.active;
  const pr = CASE_PRIORITIES[c.priority] || CASE_PRIORITIES.normal;
  const lead = c.leadAgentId ? membersById.get(c.leadAgentId) : null;
  const evCount = Array.isArray(c.evidence) ? c.evidence.length : 0;
  return `<article class="cm-case-card ${isMainCard ? "is-main" : ""}" style="--cc:${st.color}">
    <header class="cm-case-h">
      ${isMainCard && showSeal ? `<img class="cm-case-seal" src="${PURITY_SEAL_IMG}" alt="" aria-hidden="true"/>` : ""}
      <div class="cm-case-t">
        <b>${c.isMain ? `<i class="fa-solid fa-star" style="color:var(--cs-rim-hi)"></i> ` : ""}${esc(c.title)}</b>
        <div class="cm-case-badges">
          <span class="cm-pill" style="--pc:${st.color}"><i class="fa-solid ${st.icon}"></i>${esc(st.label)}</span>
          <span class="cm-pill" style="--pc:${pr.color}">${esc(pr.label)}</span>
          ${evCount ? `<span class="cm-pill is-muted"><i class="fa-solid fa-thumbtack"></i>${evCount} ул.</span>` : ""}
          ${renderSystemPill(c.systemId, c.planetName)}
          ${lead ? `<span class="cm-pill is-muted"><i class="fa-solid fa-user"></i>${esc(lead.name)}</span>` : ""}
        </div>
      </div>
      <div class="px-cr-tools">
        ${isGM && !c.isMain ? `<a class="px-mini" data-pact="cm-case-main" data-id="${esc(c.id)}" data-tooltip="Сделать основным делом"><i class="fa-solid fa-star"></i></a>` : ""}
        <a class="px-mini" data-pact="cm-case-chat" data-id="${esc(c.id)}" data-tooltip="Опубликовать сводку дела в чат"><i class="fa-solid fa-bullhorn"></i></a>
        ${isGM ? `
          <a class="px-mini" data-pact="cm-case-edit" data-id="${esc(c.id)}" data-tooltip="Править дело"><i class="fa-solid fa-pen"></i></a>
          <a class="px-mini bad" data-pact="cm-case-del" data-id="${esc(c.id)}" data-tooltip="Удалить дело"><i class="fa-solid fa-xmark"></i></a>` : ""}
      </div>
    </header>
    ${c.summary ? `<p class="cm-camp-sum">${esc(c.summary)}</p>` : ""}
    ${c.clues ? `<div class="cm-ec-kv is-good"><span><i class="fa-solid fa-fingerprint"></i> Ключевые зацепки:</span> ${esc(c.clues)}</div>` : ""}
    ${showEvidence ? renderEvidenceBoard(c, { isGM }) : ""}
    ${isGM && c.gmNote ? `<div class="px-dip-gmnote"><i class="fa-solid fa-eye-slash"></i> ${esc(c.gmNote)}</div>` : ""}
  </article>`;
}

function renderNotesBoard(notes, cases, D, isGM) {
  const visible = isGM ? notes : notes.filter(n => !n.gmOnly);
  const tagFilter = D.cmNoteTag || "";
  const shown = tagFilter ? visible.filter(n => n.tag === tagFilter) : visible;
  const caseById = new Map((cases || []).map(c => [c.id, c]));

  const filters = `<div class="cm-tag-bar">
    <a class="${!tagFilter ? "on" : ""}" data-pact="cm-note-filter" data-tag="">Все (${visible.length})</a>
    ${Object.values(NOTE_TAGS).map(t => {
      const cnt = visible.filter(n => n.tag === t.key).length;
      return `<a class="${tagFilter === t.key ? "on" : ""}" style="--tc:${t.color}" data-pact="cm-note-filter" data-tag="${t.key}">
        <i class="fa-solid ${t.icon}"></i>${esc(t.label)}${cnt ? ` <em>${cnt}</em>` : ""}
      </a>`;
    }).join("")}
  </div>`;

  const list = shown.length ? `<div class="cm-notes-grid">${shown.map(n => {
    const t = NOTE_TAGS[n.tag] || NOTE_TAGS.clue;
    const c = n.caseId ? caseById.get(n.caseId) : null;
    return `<article class="cm-note-card ${n.gmOnly ? "is-gm" : ""}" style="--tc:${t.color}">
      <header class="cm-note-h">
        <span class="cm-pill" style="--pc:${t.color}"><i class="fa-solid ${t.icon}"></i>${esc(t.label)}</span>
        <b>${esc(n.title)}</b>
        ${n.gmOnly ? `<i class="fa-solid fa-eye-slash cm-gm-ico" data-tooltip="Видно только Мастеру"></i>` : ""}
        <div class="px-cr-tools">
          <a class="px-mini" data-pact="cm-note-chat" data-id="${esc(n.id)}" data-tooltip="Показать заметку в чат"><i class="fa-solid fa-bullhorn"></i></a>
          ${isGM ? `
            <a class="px-mini" data-pact="cm-note-edit" data-id="${esc(n.id)}" data-tooltip="Править заметку"><i class="fa-solid fa-pen"></i></a>
            <a class="px-mini bad" data-pact="cm-note-del" data-id="${esc(n.id)}" data-tooltip="Удалить"><i class="fa-solid fa-xmark"></i></a>` : ""}
        </div>
      </header>
      <div class="cm-note-body">${esc(n.body)}</div>
      <footer class="cm-note-foot">
        ${c ? `<span><i class="fa-solid fa-folder-open"></i>${esc(c.title)}</span>` : ""}
        ${n.systemId ? renderSystemPill(n.systemId) : ""}
        ${n.author ? `<em>— ${esc(n.author)}</em>` : ""}
      </footer>
    </article>`;
  }).join("")}</div>` : ixNote("Заметок и улик пока нет — фиксируйте допросы, шифры, подозрения и зацепки по делу.");

  return `${filters}${list}`;
}

export function renderInquisitionView({ D, snap, isGM }) {
  const cm = snap.state.campaign;
  const def = getCampaignModeDef(cm.mode);
  const inq = cm.inquisition;
  const stSum = computeStealthSummary(inq, cm.retinue.members);
  const membersById = new Map(cm.retinue.members.map(m => [m.id, m]));
  const mainCase = inq.cases.find(c => c.isMain) || inq.cases[0] || null;
  const parallelCases = inq.cases.filter(c => c !== mainCase);
  const stage = (D.cmStage === "retinue" || D.cmStage === "cases") ? D.cmStage : "retinue";

  // ── ЛЕВАЯ КОЛОНКА: Ордос/Маска/Ковен, Планета, Задача, Двойная Скрытность Группы ──
  const left = `<aside class="px-left cm-left" style="--cm-acc:${def.accent}">
    ${renderModeSwitcher(cm.mode, isGM)}
    <div class="px-dyn cm-org-head">
      <div class="px-crest ${!cm.profile.crest && def.crestImg ? "is-medallion" : ""} ${isGM ? "can" : ""}" ${isGM ? `data-pact="cm-crest" data-tooltip="Выбрать печать / герб"` : ""}>
        ${(cm.profile.crest || def.crestImg) ? `<img src="${esc(cm.profile.crest || def.crestImg)}" alt=""/>` : `<i class="fa-solid ${def.icon}"></i>`}
      </div>
      <div class="px-dyn-t">
        <small>${esc(cm.profile.subChoice || def.terms.orgLabel)}</small>
        <b>${esc(cm.profile.name || def.tabLabel)}</b>
        ${cm.profile.motto ? `<em>«${esc(cm.profile.motto)}»</em>` : ""}
      </div>
      ${isGM ? `<div class="px-dyn-tools"><a class="px-mini" data-pact="cm-profile-edit" data-tooltip="Настроить Ордос, планету и задачу"><i class="fa-solid fa-pen"></i></a></div>` : ""}
    </div>

    ${def.terms.subFieldOptions?.length ? `<div class="cm-subpick">
      <label class="sx-fld"><span>${esc(def.terms.subFieldLabel || "Ордос")}</span>
        <select data-pfield="campaign.profile.subChoice" ${isGM ? "" : "disabled"}>
          ${def.terms.subFieldOptions.map(opt => `<option value="${esc(opt)}" ${cm.profile.subChoice === opt ? "selected" : ""}>${esc(opt)}</option>`).join("")}
        </select>
      </label>
    </div>` : ""}

    <div class="cm-obj-box">
      <small><i class="fa-solid fa-bullseye"></i> Текущее поручение и локация</small>
      <p>${esc(cm.profile.currentObjective || "Задача ячейки не задана — укажите в профиле.")}</p>
      <div class="cm-obj-loc">
        ${renderSystemPill(cm.profile.currentSystemId, cm.profile.currentPlanet) || `<span class="sx-dim">Планета не указана</span>`}
      </div>
    </div>

    ${ixSec(def.terms.stealthTitle || "Скрытность группы", `
      ${renderStealthGauge({ label: "На планете", icon: "fa-globe", value: stSum.groupPlanet, band: stSum.planetBand, scope: "planet", isGM })}
      ${renderStealthGauge({ label: "В секторе", icon: "fa-star", value: stSum.groupSector, band: stSum.sectorBand, scope: "sector", isGM })}
      ${stSum.weakestAgent ? `<div class="cm-stealth-warn">
        <i class="fa-solid fa-triangle-exclamation"></i>
        <span>Слабое звено: <b>${esc(stSum.weakestAgent.member.name)}</b> (${stSum.weakestAgent.value}% · ${esc(stSum.weakestAgent.band.label)})</span>
      </div>` : ""}
      ${isGM ? `<div class="sx-btns">
        <button type="button" data-pact="cm-stealth-incident"><i class="fa-solid fa-file-circle-exclamation"></i>Записать инцидент</button>
        <button type="button" data-pact="cm-stealth-combat" data-tooltip="Рассчитать падение скрытности от громкого боя с тревогой в чат"><i class="fa-solid fa-explosion"></i>Засвет в бою</button>
      </div>` : ""}
    `)}

    ${ixKpis([
      { v: cm.retinue.members.length, l: "в свите", tip: "Членов свиты и агентов" },
      { v: inq.cases.filter(c => c.status === "active").length, l: "дел", tip: "Активных дел (основное + параллельные)" },
      { v: isGM ? inq.notes.length : inq.notes.filter(n => !n.gmOnly).length, l: "заметок", tip: "Записок и улик по делу" },
      { v: stSum.compromisedCount, l: "в розыске", cls: stSum.compromisedCount ? "bad" : "", tip: "Агентов со скрытностью ниже 30%" }
    ])}

    ${ixSec("Системы сектора", renderSectorQuickSystems(cm.profile.currentSystemId))}
  </aside>`;

  // ── ЦЕНТР: Переключение «Свита (Орбита / Схема)» ↔ «Дело и Заметки» ──
  const caseStageHtml = `
    <div class="cm-case-board">
      ${mainCase
        ? ixSec("Текущее основное дело", renderCaseCard(mainCase, membersById, isGM, { isMainCard: true, showSeal: cm.mode === "inquisition", showEvidence: true }))
        : ixNote("Основное дело ещё не заведено. Создайте дело или загрузите шаблон фракции.", "call")}
      ${ixSec(def.terms.notesTitle || "Заметки и улики по делу", `
        ${renderNotesBoard(inq.notes, inq.cases, D, isGM)}
        ${isGM ? `<div class="sx-btns"><button type="button" class="go" data-pact="cm-note-add"><i class="fa-solid fa-plus"></i>Добавить заметку / улику</button></div>` : ""}
      `, String(isGM ? inq.notes.length : inq.notes.filter(n => !n.gmOnly).length))}
    </div>`;

  const center = `<main class="px-center cm-center" style="--cm-acc:${def.accent}">
    <div class="cm-stage-bar">
      <div class="cm-stage-tabs">
        <button type="button" class="${stage === "retinue" ? "on" : ""}" data-pact="cm-stage" data-stage="retinue">
          <i class="fa-solid fa-circle-nodes"></i>Свита и Роли <em>${cm.retinue.members.length}</em>
        </button>
        <button type="button" class="${stage === "cases" ? "on" : ""}" data-pact="cm-stage" data-stage="cases">
          <i class="fa-solid fa-folder-open"></i>Дело и Заметки <em>${inq.cases.length}</em>
        </button>
      </div>
      ${isGM ? `<div class="cm-stage-acts">
        <button type="button" class="go" data-pact="cm-note-add"><i class="fa-solid fa-feather-pointed"></i>Заметка</button>
        <button type="button" data-pact="cm-case-add"><i class="fa-solid fa-folder-plus"></i>Дело</button>
      </div>` : ""}
    </div>
    ${stage === "cases"
      ? caseStageHtml
      : renderRetinuePanel({ retinue: cm.retinue, modeKey: cm.mode, D, isGM, compact: false })}
  </main>`;

  // ── ПРАВАЯ КОЛОНКА: Скрытность агентов, Параллельные дела, Заметки, Подозреваемые, Флот, ГМ ──
  const agentStealthHtml = cm.retinue.members.length ? cm.retinue.members.map(m => {
    const disp = resolveRetinueMemberDisplay(m);
    const pb = stealthBandFor(m.planetStealth);
    const sb = stealthBandFor(m.sectorStealth);
    return `<div class="cm-agent-st">
      <div class="cm-as-head">
        <div class="cm-as-ava"><span class="cm-dial-port">${disp.img ? `<img src="${esc(disp.img)}" alt=""/>` : `<i class="fa-solid fa-user-secret"></i>`}</span></div>
        <div class="cm-as-id">
          <b>${esc(disp.name)}</b>
          <small>${esc(m.role || "Агент")}${m.coverIdentity ? ` · «${esc(m.coverIdentity)}»` : ""}</small>
        </div>
        ${isGM ? `<a class="px-mini" data-pact="cm-ret-cover" data-id="${esc(m.id)}" data-tooltip="Сменить легенду / прикрытие агента"><i class="fa-solid fa-mask"></i></a>` : ""}
      </div>
      ${renderStealthGauge({ label: "Планета", icon: "fa-globe", value: m.planetStealth, band: pb, scope: "planet", memberId: m.id, isGM })}
      ${renderStealthGauge({ label: "Сектор", icon: "fa-star", value: m.sectorStealth, band: sb, scope: "sector", memberId: m.id, isGM })}
    </div>`;
  }).join("") : ixNote("Добавьте агентов в Свиту, чтобы отслеживать личную скрытность и легенду каждого.");

  const stealthLogHtml = inq.stealthLog.length
    ? inq.stealthLog.map(l => `<div class="cm-slog-row ${l.delta < 0 ? "is-bad" : "is-ok"}">
        <b>${l.delta > 0 ? "+" : ""}${l.delta}%</b>
        <span><em>${esc(l.scope)}</em> · ${esc(l.reason)}</span>
      </div>`).join("")
    : ixNote("Инцидентов засвета пока не было.");

  const tabStealth = `
    ${ixSec("Личная скрытность агентов", agentStealthHtml, String(cm.retinue.members.length))}
    ${ixSec("Журнал засветов и прикрытия", stealthLogHtml, String(inq.stealthLog.length))}`;

  const tabCases = `
    ${mainCase ? ixSec("Основное дело", renderCaseCard(mainCase, membersById, isGM, { isMainCard: true, showSeal: cm.mode === "inquisition", showEvidence: true })) : ""}
    ${ixSec("Параллельные дела и нити", `
      ${parallelCases.length
        ? parallelCases.map(c => renderCaseCard(c, membersById, isGM)).join("")
        : ixNote("Параллельных дел нет — добавьте побочные зацепки, конкурирующие ячейки или отложенные расследования.")}
      ${isGM ? `<div class="sx-btns"><button type="button" class="go" data-pact="cm-case-add"><i class="fa-solid fa-folder-plus"></i>Новое дело</button></div>` : ""}
    `, String(parallelCases.length))}`;

  const visNotesCount = isGM ? inq.notes.length : inq.notes.filter(n => !n.gmOnly).length;
  const tabNotes = ixSec(def.terms.notesTitle || "Заметки и улики", `
    ${renderNotesBoard(inq.notes, inq.cases, D, isGM)}
    ${isGM ? `<div class="sx-btns"><button type="button" class="go" data-pact="cm-note-add"><i class="fa-solid fa-plus"></i>Добавить заметку</button></div>` : ""}
  `, String(visNotesCount));

  const tabEnemies = renderEnemiesTab({
    enemies: cm.warfront.enemies,
    isGM,
    title: def.terms.enemiesTitle || "Подозреваемые и культы",
    emptyText: "Досье подозреваемых и враждебных культов пусто."
  });
  const tabFleet = renderCampaignFleetTab({ snap, isGM });
  const tabGM = isGM ? renderModeGmSection(cm.mode) : null;

  const rTabs = [
    { key: "stealth", label: "Скрытность", icon: "fa-user-secret",  count: stSum.compromisedCount || null, html: tabStealth },
    { key: "cases",   label: "Дела",       icon: "fa-folder-open",  count: inq.cases.length || null,       html: tabCases },
    { key: "notes",   label: "Заметки",    icon: "fa-note-sticky",  count: visNotesCount || null,          html: tabNotes },
    { key: "enemies", label: "Цели",       icon: "fa-skull",        count: cm.warfront.enemies.length || null, html: tabEnemies },
    { key: "fleet",   label: "Флот",       icon: "fa-rocket",       count: snap.fleet?.length || null,     html: tabFleet },
    tabGM != null ? { key: "gm", label: "ГМ", icon: "fa-sliders", html: tabGM } : null
  ].filter(Boolean);
  const curTab = rTabs.find(t => t.key === D.protTab) || rTabs[0];

  const right = `<aside class="px-right cm-right" style="--cm-acc:${def.accent}">
    <nav class="ix-tabs px-tabs">${rTabs.map(t => `<a class="${t === curTab ? "on active" : ""}" data-pact="ptab" data-tab="${t.key}" data-tooltip="${esc(t.label)}"><i class="fa-solid ${t.icon}"></i><span>${esc(t.label)}</span>${t.count ? `<em>${t.count}</em>` : ""}</a>`).join("")}</nav>
    <div class="px-rbody">${curTab.html}</div>
  </aside>`;

  return `<div class="px cm-px cm-eng-inquisition cm-mode-${cm.mode}" style="--cm-acc:${def.accent}">${left}${center}${right}</div>`;
}
