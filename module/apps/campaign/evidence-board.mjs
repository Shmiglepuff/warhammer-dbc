// module/apps/campaign/evidence-board.mjs
// Визуальная Доска улик и связей для Инквизиции, Труппы Арлекинов и Ковена Гемункулов,
// диалог создания/связывания зацепок (DialogV2 через WhDialog) и чистый расчёт засвета в бою.

import { stealthBandFor, getCampaignModeDef } from "../../constants/campaign-modes.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { esc } from "../../helpers/html.mjs";
import { getProtectorateState, saveProtectorateState } from "../protectorate/store.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rid = () => globalThis.foundry?.utils?.randomID?.() || ("ev" + Math.random().toString(36).slice(2, 10));

export const EVIDENCE_KINDS = Object.freeze({
  clue:     { key: "clue",     label: "Улика",         icon: "fa-fingerprint",  color: "#6cd69a" },
  suspect:  { key: "suspect",  label: "Подозреваемый", icon: "fa-user-secret",  color: "#e87e44" },
  location: { key: "location", label: "Локация",       icon: "fa-location-dot", color: "#74c8e8" },
  doc:      { key: "doc",      label: "Документ",      icon: "fa-file-lines",   color: "#e8ca82" }
});

export const EVIDENCE_STATUSES = Object.freeze({
  lead:        { key: "lead",        label: "Зацепка",          icon: "fa-magnifying-glass",     color: "#e5b352", next: "verified" },
  verified:    { key: "verified",    label: "Подтверждено",     icon: "fa-circle-check",         color: "#6cd69a", next: "compromised" },
  compromised: { key: "compromised", label: "Скомпрометировано",icon: "fa-triangle-exclamation", color: "#df4b4e", next: "lead" }
});

export function nextEvidenceStatus(cur) {
  return EVIDENCE_STATUSES[cur]?.next || "verified";
}

function linkIconForUuid(uuid) {
  const s = String(uuid || "");
  if (s.includes("JournalEntry")) return "fa-book-open";
  const doc = typeof globalThis.fromUuidSync === "function" ? globalThis.fromUuidSync(s) : null;
  if (doc?.type === "starSystem") return "fa-star";
  return "fa-user-tag";
}

/**
 * Рендерит визуальную Доску расследования внутри карточки активного/основного дела.
 * Группирует пины по категориям, показывает кликабельные UUID-ссылки и нити между уликами.
 */
export function renderEvidenceBoard(caseItem, { isGM = false } = {}) {
  if (!caseItem || typeof caseItem !== "object") return "";
  const items = Array.isArray(caseItem.evidence) ? caseItem.evidence : [];
  const byId = new Map(items.map(e => [e.id, e]));
  const caseId = String(caseItem.id || "");

  // Двунаправленная карта связей: если А ссылается на Б, оба пина видят нить.
  const neighbors = new Map(items.map(e => [e.id, new Set()]));
  let threadPairs = 0;
  const seenPairs = new Set();
  for (const ev of items) {
    for (const tid of (Array.isArray(ev.linkedIds) ? ev.linkedIds : [])) {
      if (!byId.has(tid) || tid === ev.id) continue;
      neighbors.get(ev.id)?.add(tid);
      neighbors.get(tid)?.add(ev.id);
      const pairKey = ev.id < tid ? `${ev.id}|${tid}` : `${tid}|${ev.id}`;
      if (!seenPairs.has(pairKey)) {
        seenPairs.add(pairKey);
        threadPairs++;
      }
    }
  }

  const verifiedCnt = items.filter(e => e.status === "verified").length;
  const compCnt = items.filter(e => e.status === "compromised").length;

  const header = `<div class="cm-ev-head">
    <div class="cm-ev-title">
      <i class="fa-solid fa-diagram-project"></i>
      <span>Доска улик и связей</span>
      <em>${items.length}</em>
      ${threadPairs ? `<small class="cm-ev-tcnt" data-tooltip="Соединённых нитей между уликами"><i class="fa-solid fa-link"></i>${threadPairs}</small>` : ""}
      ${verifiedCnt ? `<small class="cm-ev-stat is-ok">${verifiedCnt} подтв.</small>` : ""}
      ${compCnt ? `<small class="cm-ev-stat is-bad">${compCnt} скомпр.</small>` : ""}
    </div>
    ${isGM ? `<button type="button" class="cm-ev-add-btn" data-pact="cm-ev-add" data-case="${esc(caseId)}" data-tooltip="Прикрепить улику, подозреваемого, локацию или документ">
      <i class="fa-solid fa-thumbtack"></i><span>+ Улика</span>
    </button>` : ""}
  </div>`;

  if (!items.length) {
    return `<section class="cm-ev-board is-empty">
      ${header}
      <div class="cm-ev-empty">
        <i class="fa-solid fa-thumbtack"></i>
        <span>На доске пока нет прикреплённых улик. ${isGM ? "Нажмите «+ Улика», чтобы связать актёров, журналы, системы и зацепки красной нитью." : "Новые зацепки и нити расследования появятся здесь."}</span>
      </div>
    </section>`;
  }

  const groupsHtml = Object.values(EVIDENCE_KINDS).map(kindDef => {
    const bucket = items.filter(e => (e.kind || "clue") === kindDef.key);
    if (!bucket.length) return "";
    const pinsHtml = bucket.map(ev => {
      const st = EVIDENCE_STATUSES[ev.status] || EVIDENCE_STATUSES.lead;
      const linkedTargets = [...(neighbors.get(ev.id) || [])]
        .map(tid => byId.get(tid))
        .filter(Boolean);
      const linkChip = ev.linkUuid
        ? `<a class="cm-ev-doclink" data-pact="cm-ev-open-uuid" data-uuid="${esc(ev.linkUuid)}" data-tooltip="Открыть привязанный документ мира">
            <i class="fa-solid ${linkIconForUuid(ev.linkUuid)}"></i><span>${esc(ev.linkLabel || ev.linkUuid)}</span>
          </a>`
        : "";
      const threadsHtml = linkedTargets.length
        ? `<div class="cm-ev-threads">${linkedTargets.map(t => {
            const tk = EVIDENCE_KINDS[t.kind] || EVIDENCE_KINDS.clue;
            return `<span class="cm-ev-thread" style="--tk:${tk.color}" data-tooltip="Связано нитью с: ${esc(t.title)}">
              <i class="fa-solid ${tk.icon}"></i>${esc(t.title)}
            </span>`;
          }).join("")}</div>`
        : "";

      const statusBadge = isGM
        ? `<button type="button" class="cm-ev-stbtn" style="--pc:${st.color}" data-pact="cm-ev-status" data-case="${esc(caseId)}" data-id="${esc(ev.id)}" data-tooltip="Сменить статус (${esc(st.label)} → ${esc(EVIDENCE_STATUSES[st.next].label)})">
            <i class="fa-solid ${st.icon}"></i><span>${esc(st.label)}</span>
          </button>`
        : `<span class="cm-pill" style="--pc:${st.color}"><i class="fa-solid ${st.icon}"></i>${esc(st.label)}</span>`;

      return `<div class="cm-ev-pin st-${esc(st.key)}" style="--evc:${kindDef.color};--stc:${st.color}">
        <div class="cm-ev-pin-h">
          <i class="fa-solid fa-thumbtack cm-ev-tack" aria-hidden="true"></i>
          <b>${esc(ev.title)}</b>
          ${statusBadge}
          ${isGM ? `<div class="px-cr-tools">
            <a class="px-mini" data-pact="cm-ev-edit" data-case="${esc(caseId)}" data-id="${esc(ev.id)}" data-tooltip="Править улику и связи"><i class="fa-solid fa-pen"></i></a>
            <a class="px-mini bad" data-pact="cm-ev-del" data-case="${esc(caseId)}" data-id="${esc(ev.id)}" data-tooltip="Снять с доски"><i class="fa-solid fa-xmark"></i></a>
          </div>` : ""}
        </div>
        ${linkChip}
        ${ev.note ? `<div class="cm-ev-note">${esc(ev.note)}</div>` : ""}
        ${threadsHtml}
      </div>`;
    }).join("");

    return `<div class="cm-ev-cat" style="--evc:${kindDef.color}">
      <div class="cm-ev-cat-h"><i class="fa-solid ${kindDef.icon}"></i><span>${esc(kindDef.label)}</span><em>${bucket.length}</em></div>
      <div class="cm-ev-grid">${pinsHtml}</div>
    </div>`;
  }).join("");

  return `<section class="cm-ev-board">
    ${header}
    <div class="cm-ev-cats">${groupsHtml}</div>
  </section>`;
}

function collectWorldLinkOptions(selectedUuid = "") {
  const actors = [...(globalThis.game?.actors?.contents || globalThis.game?.actors || [])];
  const systems = actors.filter(a => a.type === "starSystem").sort((a, b) => a.name.localeCompare(b.name, "ru"));
  const chars = actors.filter(a => a.type !== "starSystem").sort((a, b) => a.name.localeCompare(b.name, "ru"));
  const journals = [...(globalThis.game?.journal?.contents || globalThis.game?.journal || [])]
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));

  const seen = new Set();
  const mkOpt = (uuid, label) => {
    seen.add(uuid);
    return `<option value="${esc(uuid)}" data-label="${esc(label)}" ${uuid === selectedUuid ? "selected" : ""}>${esc(label)}</option>`;
  };

  const mkGroup = (label, list, prefix) => {
    if (!list.length) return "";
    const opts = list.map(doc => mkOpt(doc.uuid || `${prefix}.${doc.id}`, doc.name)).join("");
    return `<optgroup label="${esc(label)}">${opts}</optgroup>`;
  };

  let html = `<option value="">— без привязки к документу мира —</option>`;
  html += mkGroup("Актёры и персонажи", chars, "Actor");
  html += mkGroup("Журналы и досье", journals, "JournalEntry");
  html += mkGroup("Звёздные системы", systems, "Actor");
  if (selectedUuid && !seen.has(selectedUuid)) {
    html += `<option value="${esc(selectedUuid)}" selected>${esc(selectedUuid)}</option>`;
  }
  return html;
}

/**
 * Открывает DialogV2 (через WhDialog.prompt с защитой z-index поверх #wh-sector)
 * для добавления или правки улики, выбора UUID документа мира и нитей к другим уликам дела.
 */
export async function openEvidenceDialog(caseItem, existing = null, existingItems = null) {
  const items = Array.isArray(existingItems)
    ? existingItems
    : (Array.isArray(caseItem?.evidence) ? caseItem.evidence : []);
  const ev = existing || {
    id: "",
    title: "",
    kind: "clue",
    linkUuid: "",
    linkLabel: "",
    status: "lead",
    linkedIds: [],
    note: ""
  };
  const linkedSet = new Set(Array.isArray(ev.linkedIds) ? ev.linkedIds : []);
  for (const other of items) if (other?.linkedIds?.includes(ev.id)) linkedSet.add(other.id);
  const otherItems = items.filter(x => x && x.id && x.id !== ev.id);

  const threadsBox = otherItems.length
    ? `<div class="cm-ev-pick-grid">${otherItems.map(x => {
        const kd = EVIDENCE_KINDS[x.kind] || EVIDENCE_KINDS.clue;
        return `<label class="cm-ev-pick">
          <input type="checkbox" name="linkedIds" value="${esc(x.id)}" ${linkedSet.has(x.id) ? "checked" : ""}/>
          <i class="fa-solid ${kd.icon}" style="color:${kd.color}"></i>
          <span>${esc(x.title)}</span>
        </label>`;
      }).join("")}</div>`
    : `<div class="sx-dim" style="font-size:11px">Добавьте ещё улики в это дело, чтобы протянуть между ними красные нити.</div>`;

  const content = `<form class="cm-dlg-form">
    <div class="cm-dlg-grid">
      <label class="cm-fld"><span>Название улики / узла</span>
        <input type="text" name="title" value="${esc(ev.title)}" placeholder="Напр. Сургучная печать с шифром"/>
      </label>
      <label class="cm-fld"><span>Категория</span>
        <select name="kind">${Object.values(EVIDENCE_KINDS).map(k =>
          `<option value="${k.key}" ${ev.kind === k.key ? "selected" : ""}>${esc(k.label)}</option>`
        ).join("")}</select>
      </label>
      <label class="cm-fld"><span>Статус проверки</span>
        <select name="status">${Object.values(EVIDENCE_STATUSES).map(s =>
          `<option value="${s.key}" ${ev.status === s.key ? "selected" : ""}>${esc(s.label)}</option>`
        ).join("")}</select>
      </label>
      <label class="cm-fld"><span>Привязка (Актёр / Журнал / Система)</span>
        <select name="linkUuid">${collectWorldLinkOptions(ev.linkUuid)}</select>
      </label>
    </div>
    <label class="cm-fld"><span>Подпись ссылки (автозаполняется при выборе документа)</span>
      <input type="text" name="linkLabel" value="${esc(ev.linkLabel)}" placeholder="Имя персонажа, журнала или системы…"/>
    </label>
    <div class="cm-fld">
      <span>Нити связей с другими уликами дела</span>
      ${threadsBox}
    </div>
    <label class="cm-fld"><span>Заметка по улике</span>
      <textarea name="note" rows="3" placeholder="Где найдено, что доказывает, какие противоречия…">${esc(ev.note)}</textarea>
    </label>
  </form>`;

  return WhDialog.prompt({
    title: existing ? `Улика — ${existing.title}` : `Новая улика · ${caseItem?.title || "Дело"}`,
    content,
    label: "Сохранить",
    options: { width: 580 },
    render: (html) => {
      const root = html?.[0] || html;
      const sel = root?.querySelector?.('select[name="linkUuid"]');
      const lbl = root?.querySelector?.('input[name="linkLabel"]');
      const tit = root?.querySelector?.('input[name="title"]');
      sel?.addEventListener("change", () => {
        const opt = sel.selectedOptions?.[0];
        const autoLabel = opt?.dataset?.label || "";
        if (lbl) lbl.value = autoLabel;
        if (tit && !tit.value.trim() && autoLabel) tit.value = autoLabel;
      });
    },
    callback: (html) => {
      const root = html?.[0] || html;
      const val = (name) => String(root?.querySelector?.(`[name="${name}"]`)?.value ?? "");
      const sel = root?.querySelector?.('select[name="linkUuid"]');
      const linkUuid = val("linkUuid").trim();
      const autoLabel = sel?.selectedOptions?.[0]?.dataset?.label || "";
      const linkLabel = val("linkLabel").trim() || autoLabel;
      const linkedIds = [...(root?.querySelectorAll?.('input[name="linkedIds"]:checked') || [])]
        .map(el => String(el.value || "").trim())
        .filter(Boolean);
      return {
        id: ev.id || rid(),
        title: val("title").trim() || linkLabel || "Улика",
        kind: EVIDENCE_KINDS[val("kind")] ? val("kind") : "clue",
        status: EVIDENCE_STATUSES[val("status")] ? val("status") : "lead",
        linkUuid,
        linkLabel,
        linkedIds,
        note: val("note")
      };
    }
  });
}

/**
 * Чистый расчёт падения Скрытности при громком бое на планете активного дела Инквизиции.
 * 100% тестируемо в Node.
 */
export function computeCombatStealthPenalty({ loudWeapons = 0, casualties = 0, failedCheck = false } = {}) {
  const loud = Math.max(0, Math.round(Number(loudWeapons) || 0));
  const dead = Math.max(0, Math.round(Number(casualties) || 0));
  const failed = Boolean(failedCheck);

  const loudPen = Math.min(30, loud * 5);
  const casPen = Math.min(25, dead * 4);
  const failPen = failed ? 10 : 0;

  const totalPen = Math.min(60, loudPen + casPen + failPen);
  const planetDelta = totalPen > 0 ? -totalPen : 0;
  const sectorDelta = (totalPen >= 20 || dead >= 3) ? -Math.min(25, Math.max(5, Math.round(totalPen / 3))) : 0;

  const reasons = [];
  if (loud > 0) reasons.push(`громкое оружие ×${loud} (−${loudPen}%)`);
  if (dead > 0) reasons.push(`жертвы/убитые ×${dead} (−${casPen}%)`);
  if (failed) reasons.push(`провал проверки скрытности (−${failPen}%)`);

  let severity = "none";
  if (totalPen >= 35) severity = "critical";
  else if (totalPen >= 20) severity = "severe";
  else if (totalPen >= 10) severity = "moderate";
  else if (totalPen > 0) severity = "minor";

  return {
    delta: planetDelta,
    planetDelta,
    sectorDelta,
    breakdown: {
      loudWeapons: loudPen ? -loudPen : 0,
      casualties: casPen ? -casPen : 0,
      failedCheck: failPen ? -failPen : 0
    },
    severity,
    reasons,
    summary: reasons.length ? reasons.join(", ") : "Бой прошёл без засвета"
  };
}

/**
 * Применяет изменение скрытности ячейки Инквизиции/Арлекинов/Ковена с записью в журнал
 * и публикацией тревожной карточки в чат Warhammer DBC.
 */
export async function applyCampaignStealthDelta(delta, reason = "", {
  scope = "planet",
  sectorDelta = 0,
  postChat = true,
  planetName = ""
} = {}) {
  if (!globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.("Изменять скрытность ячейки может только Мастер.");
    return null;
  }
  const dMain = clamp(Math.round(Number(delta) || 0), -100, 100);
  const dSecExtra = clamp(Math.round(Number(sectorDelta) || 0), -100, 100);
  if (!dMain && !dSecExtra) return null;

  const st = getProtectorateState();
  const cm = st.campaign;
  const inq = cm.inquisition;
  const def = getCampaignModeDef(cm.mode);

  const planetBefore = clamp(Math.round(Number(inq.groupPlanetStealth ?? 80) || 0), 0, 100);
  const sectorBefore = clamp(Math.round(Number(inq.groupSectorStealth ?? 90) || 0), 0, 100);

  const pDelta = scope === "sector" ? 0 : dMain;
  const sDelta = scope === "sector" ? dMain : (scope === "both" ? dMain : dSecExtra);

  const planetAfter = clamp(planetBefore + pDelta, 0, 100);
  const sectorAfter = clamp(sectorBefore + sDelta, 0, 100);
  inq.groupPlanetStealth = planetAfter;
  inq.groupSectorStealth = sectorAfter;

  const mainCase = inq.cases?.find(c => c.isMain) || inq.cases?.[0] || null;
  const locName = String(planetName || cm.profile?.currentPlanet || mainCase?.planetName || "Планета дела").trim();
  const cleanReason = String(reason || "Инцидент скрытности").trim().slice(0, 260);

  if (pDelta !== 0) {
    inq.stealthLog.unshift({
      id: rid(), at: Date.now(), scope: `Планета · ${locName}`, delta: pDelta, reason: cleanReason
    });
  }
  if (sDelta !== 0) {
    inq.stealthLog.unshift({
      id: rid(), at: Date.now(), scope: "Сектор", delta: sDelta, reason: cleanReason
    });
  }
  inq.stealthLog = inq.stealthLog.slice(0, 30);

  await saveProtectorateState(st);

  const planetBand = stealthBandFor(planetAfter);
  const sectorBand = stealthBandFor(sectorAfter);

  if (postChat && globalThis.ChatMessage?.create) {
    const isDrop = (pDelta < 0 || sDelta < 0);
    const accent = isDrop ? (planetAfter < 30 ? "#df4b4e" : "#e87e44") : "#6cd69a";
    const heading = isDrop ? "Тревога Скрытности — Засвет ячейки" : "Прикрытие восстановлено";
    const lines = [];
    if (pDelta !== 0) {
      lines.push(`<div><b>Планета (${esc(locName)}):</b> ${planetBefore}% → <b style="color:${planetBand.color}">${planetAfter}%</b> (${pDelta > 0 ? "+" : ""}${pDelta}% · ${esc(planetBand.label)})</div>`);
    }
    if (sDelta !== 0) {
      lines.push(`<div><b>Сектор:</b> ${sectorBefore}% → <b style="color:${sectorBand.color}">${sectorAfter}%</b> (${sDelta > 0 ? "+" : ""}${sDelta}% · ${esc(sectorBand.label)})</div>`);
    }
    const content = `<div class="wh-roll-result wh-chat-card" style="border-left:3px solid ${accent};padding:7px 10px;">
      <div class="roll-header" style="color:${accent}"><i class="fa-solid fa-user-secret"></i> ${esc(heading)}</div>
      <div class="roll-threshold">${esc(cm.profile?.name || def.tabLabel)}${mainCase ? ` · ${esc(mainCase.title)}` : ""}</div>
      <div class="roll-outcome" style="text-align:left;line-height:1.45">${lines.join("")}</div>
      <div class="dmg-tb-note"><b>Причина:</b> ${esc(cleanReason)}</div>
    </div>`;
    await globalThis.ChatMessage.create({
      speaker: { alias: cm.profile?.name || def.tabLabel },
      content
    });
  }

  return {
    applied: true,
    scope,
    planetBefore,
    planetAfter,
    sectorBefore,
    sectorAfter,
    planetBand,
    sectorBand,
    reason: cleanReason
  };
}

/** Диалог ГМа для расчёта и применения боевого засвета на планете дела. */
export async function openCombatStealthDialog() {
  const content = `<form class="cm-dlg-form">
    <div class="cm-dlg-grid is-3">
      <label class="cm-fld"><span>Громкое оружие (шт.)</span>
        <input type="number" name="loudWeapons" min="0" max="20" value="2"/>
      </label>
      <label class="cm-fld"><span>Жертвы / свидетели</span>
        <input type="number" name="casualties" min="0" max="30" value="1"/>
      </label>
      <label class="cm-fld"><span>Провал проверки</span>
        <select name="failedCheck">
          <option value="0">Нет</option>
          <option value="1">Да (−10%)</option>
        </select>
      </label>
    </div>
    <label class="cm-fld"><span>Пояснение для журнала засветов</span>
      <input type="text" name="note" placeholder="Напр. Перестрелка из болтеров у складов космопорта"/>
    </label>
  </form>`;

  return WhDialog.prompt({
    title: "Засвет ячейки в бою",
    content,
    label: "Применить штраф",
    options: { width: 520 },
    callback: (html) => {
      const root = html?.[0] || html;
      const loudWeapons = Number(root?.querySelector?.('[name="loudWeapons"]')?.value) || 0;
      const casualties = Number(root?.querySelector?.('[name="casualties"]')?.value) || 0;
      const failedCheck = root?.querySelector?.('[name="failedCheck"]')?.value === "1";
      const note = String(root?.querySelector?.('[name="note"]')?.value ?? "").trim();
      const calc = computeCombatStealthPenalty({ loudWeapons, casualties, failedCheck });
      return { ...calc, note };
    }
  });
}
