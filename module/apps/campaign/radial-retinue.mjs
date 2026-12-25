// module/apps/campaign/radial-retinue.mjs
// Единое интерактивное радиальное («Орбита») и иерархическое («Схема») меню Свиты
// для ВСЕХ 10 режимов кампании (включая Вольного Торговца, Инквизицию, Гвардию,
// Варбанду, Астартес, Друкхари, Арлекинов, Корсаров, Мир-Корабль и Ковен).

import { MEMBER_STATUSES, getCampaignModeDef } from "../../constants/campaign-modes.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc, ixNote } from "../sector-ix.mjs";
import {
  RADIAL_VIEWBOX,
  clampRadialPos,
  snapRadialPosToOrbit,
  computeRadialLayout,
  resolveRetinueMemberDisplay
} from "./state.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const ASSIST_SKILL_PRIORITY = [
  "awareness", "inquiry", "scrutiny", "command", "charm",
  "commerce", "techUse", "medicae", "stealth", "logic", "dodge", "parry"
];

/**
 * Чистый расчёт порога 1d100 для «Броска помощи Свиты»:
 * использует лучший профильный навык/характеристику привязанного актёра или силу/лояльность члена Свиты.
 */
export function computeRetinueAssistThreshold(member, actor = null, modeDef = null) {
  const m = member || {};
  const sys = actor?.system;
  if (sys && typeof sys === "object") {
    let bestVal = 0;
    let bestName = "";
    const skills = sys.skills || {};
    for (const sk of ASSIST_SKILL_PRIORITY) {
      const entry = skills[sk];
      const tot = Number(entry?.total) || 0;
      if (tot > bestVal) {
        bestVal = tot;
        bestName = entry?.label || sk;
      }
    }
    if (bestVal <= 0) {
      const chars = sys.characteristics || {};
      for (const ck of ["fel", "int", "per", "ws", "bs", "wp"]) {
        const c = chars[ck];
        const tot = Number(c?.total) || ((Number(c?.base) || 0) + (Number(c?.advance) || 0));
        if (tot > bestVal) {
          bestVal = tot;
          bestName = ck.toUpperCase();
        }
      }
    }
    if (bestVal > 0) {
      return {
        threshold: clamp(Math.round(bestVal), 15, 95),
        sourceLabel: `Навык/хар. актёра (${bestName})`
      };
    }
  }

  const badge = modeDef?.retinueBadge || "none";
  if (badge === "strength" && (Number(m.maxStrength) || 1) > 1) {
    const ratio = clamp((Number(m.strength) || 0) / Math.max(1, Number(m.maxStrength) || 1), 0, 1);
    return {
      threshold: clamp(Math.round(25 + ratio * 45), 15, 85),
      sourceLabel: `Состав (${m.strength}/${m.maxStrength})`
    };
  }
  if (badge === "stealth") {
    const st = clamp(Number(m.planetStealth ?? 75) || 0, 0, 100);
    return {
      threshold: clamp(Math.round(25 + st * 0.45), 15, 85),
      sourceLabel: `Прикрытие (${st}%)`
    };
  }
  const loy = clamp(Number(m.loyalty ?? 75) || 0, 0, 100);
  return {
    threshold: clamp(Math.round(20 + loy * 0.55), 15, 85),
    sourceLabel: `Лояльность (${loy}%)`
  };
}

/** Бросок помощи Свиты (1d100) с публикацией стилизованной карточки Warhammer DBC в чат. */
export async function rollRetinueAssistCheck(member, modeDef = null) {
  if (!member) return null;
  const disp = resolveRetinueMemberDisplay(member);
  const { threshold, sourceLabel } = computeRetinueAssistThreshold(member, disp.actor, modeDef);
  if (typeof globalThis.Roll !== "function") return null;

  const roll = await new globalThis.Roll("1d100").evaluate();
  const res = evalTest(roll.total, threshold);
  const accent = modeDef?.accent || "#e8ca82";
  const outcomeCls = res.success ? "roll-success" : "roll-failure";
  const assistTip = res.success
    ? `Помощь оказана (+10 к порогу и +1 СУ союзнику · результат Свиты: +${res.deg} СУ)`
    : `Свита не сумела помочь в срок (−${res.deg} СП)`;

  if (globalThis.ChatMessage?.create) {
    const content = `<div class="wh-roll-result wh-chat-card" style="border-left:3px solid ${esc(accent)};padding:7px 10px;">
      <div class="roll-header"><i class="fa-solid fa-handshake-angle"></i> Помощь Свиты — ${esc(disp.name)}</div>
      <div class="roll-threshold">${esc(member.role || modeDef?.tabLabel || "Свита")} · ${esc(sourceLabel)} · Порог: <b>${threshold}</b> · 1d100: <b>${roll.total}</b></div>
      <div class="roll-outcome"><span class="${outcomeCls}">${esc(assistTip)}</span></div>
      ${member.zone ? `<div class="dmg-tb-note">Зона ответственности: ${esc(member.zone)}</div>` : ""}
    </div>`;
    await globalThis.ChatMessage.create(applyChatMode({
      speaker: disp.actor ? globalThis.ChatMessage.getSpeaker?.({ actor: disp.actor }) : { alias: disp.name },
      content,
      rolls: [roll],
      sound: globalThis.CONFIG?.sounds?.dice
    }, chatMode()));
  }
  return { roll, result: res, threshold, sourceLabel };
}

/** Открыть поручение участника Свиты в Межсессионке (с аккуратным fallback-уведомлением). */
export function openRetinueDowntime(member) {
  if (!member) return false;
  const disp = resolveRetinueMemberDisplay(member);
  const api = globalThis.game?.warhammerDBC;
  if (typeof api?.openDowntimeHub === "function") {
    api.openDowntimeHub({ presetActorName: member.name || disp.name, presetKind: "retinue" });
    return true;
  }
  if (globalThis.game?.user?.isGM && typeof api?.openDowntime40k === "function") {
    globalThis.ui?.notifications?.info?.(`Поручение для «${disp.name}»: открыт модуль Межсезонья 40k.`);
    api.openDowntime40k();
    return true;
  }
  globalThis.ui?.notifications?.info?.(`Поручение для «${disp.name}»: модуль Межсессионки (openDowntimeHub) пока недоступен.`);
  return false;
}

/**
 * Диалог 4 интерактивных действий участника радиальной Свиты:
 *  1) Открыть лист актёра
 *  2) Бросок помощи Свиты (1d100)
 *  3) Поручение в Межсессионку
 *  4) Редактировать / Профиль (только ГМ)
 */
export function openRetinueActionsDialog(member, modeDef, { isGM = false, onEdit = null } = {}) {
  if (!member) return null;
  const disp = resolveRetinueMemberDisplay(member);
  const { threshold, sourceLabel } = computeRetinueAssistThreshold(member, disp.actor, modeDef);
  const canSheet = Boolean(disp.actor && disp.canOpenActor);

  const content = `<div class="cm-ret-actdlg">
    <div class="cm-ret-acthead">
      <div class="cm-ri-ava"><span class="cm-dial-port">${disp.img
        ? `<img src="${esc(disp.img)}" alt=""/>`
        : `<i class="fa-solid fa-user-shield"></i>`}</span></div>
      <div class="cm-ri-id">
        <small>${esc(member.role || modeDef?.tabLabel || "Свита")}${member.title ? ` · ${esc(member.title)}` : ""}</small>
        <b>${esc(disp.name)}</b>
        ${member.zone ? `<em>${esc(member.zone)}</em>` : ""}
      </div>
    </div>
    <div class="cm-ret-actlist">
      <button type="button" class="cm-ret-actbtn ${canSheet ? "" : "is-dis"}" data-ret-dlg-act="sheet" ${canSheet ? "" : "disabled"}>
        <i class="fa-solid fa-up-right-from-square"></i>
        <span><b>Открыть лист актёра</b><small>${canSheet ? `Лист: ${esc(disp.actor.name)}` : "Актёр Foundry не привязан"}</small></span>
      </button>
      <button type="button" class="cm-ret-actbtn" data-ret-dlg-act="assist">
        <i class="fa-solid fa-dice-d20"></i>
        <span><b>Бросок помощи Свиты (1d100)</b><small>Порог ${threshold} · ${esc(sourceLabel)}</small></span>
      </button>
      <button type="button" class="cm-ret-actbtn" data-ret-dlg-act="downtime">
        <i class="fa-solid fa-hourglass-half"></i>
        <span><b>Поручение в Межсессионку</b><small>Назначить задачу между сессиями</small></span>
      </button>
      ${isGM ? `<button type="button" class="cm-ret-actbtn" data-ret-dlg-act="edit">
        <i class="fa-solid fa-pen"></i>
        <span><b>Редактировать / Профиль</b><small>Роль, портрет, кольцо орбиты и секреты ГМа</small></span>
      </button>` : ""}
    </div>
  </div>`;

  const dlg = new WhDialog({
    title: `Свита — ${disp.name}`,
    content,
    buttons: { close: { label: "Закрыть" } },
    default: "close",
    render: (html) => {
      const root = html?.[0] || html;
      root?.querySelectorAll?.("[data-ret-dlg-act]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          const act = btn.dataset.retDlgAct;
          if (act === "sheet" && canSheet) {
            dlg.close();
            disp.actor.sheet?.render(true);
          } else if (act === "assist") {
            dlg.close();
            await rollRetinueAssistCheck(member, modeDef);
          } else if (act === "downtime") {
            dlg.close();
            openRetinueDowntime(member);
          } else if (act === "edit" && isGM) {
            dlg.close();
            onEdit?.(member);
          }
        });
      });
    }
  }, { width: 420 });
  dlg.render(true);
  return dlg;
}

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
        <a class="px-mini" data-pact="cm-ret-actions" data-id="${esc(member.id)}" data-tooltip="Меню действий Свиты (лист, помощь 1d100, межсессионка)"><i class="fa-solid fa-bolt"></i></a>
        ${disp.canOpenActor ? `<a class="px-mini" data-pact="cm-open-actor" data-id="${esc(member.actorId)}" data-tooltip="Открыть лист актёра Foundry"><i class="fa-solid fa-up-right-from-square"></i></a>` : ""}
        <a class="px-mini" data-pact="cm-ret-chat" data-id="${esc(member.id)}" data-tooltip="Показать досье участника в чат"><i class="fa-solid fa-bullhorn"></i></a>
        ${isGM ? `
          ${member.posX != null && member.posY != null ? `<a class="px-mini" data-pact="cm-ret-reset-one" data-id="${esc(member.id)}" data-tooltip="Вернуть профиль на стандартную орбиту"><i class="fa-solid fa-crosshairs"></i></a>` : ""}
          <a class="px-mini" data-pact="cm-ret-edit" data-id="${esc(member.id)}" data-tooltip="Править роль, портрет и зону ответственности"><i class="fa-solid fa-pen"></i></a>
          <a class="px-mini bad" data-pact="cm-ret-del" data-id="${esc(member.id)}" data-tooltip="Убрать из Свиты"><i class="fa-solid fa-xmark"></i></a>` : ""}
      </div>
    </div>
    <div class="cm-ri-quickbar">
      ${disp.canOpenActor ? `<button type="button" data-pact="cm-open-actor" data-id="${esc(member.actorId)}"><i class="fa-solid fa-up-right-from-square"></i>Лист</button>` : ""}
      <button type="button" data-pact="cm-ret-assist" data-id="${esc(member.id)}" data-tooltip="Бросить проверку помощи Свиты 1d100 в чат"><i class="fa-solid fa-dice-d20"></i>Помощь 1d100</button>
      <button type="button" data-pact="cm-ret-downtime" data-id="${esc(member.id)}" data-tooltip="Поручение участнику Свиты в Межсессионку"><i class="fa-solid fa-hourglass-half"></i>Межсессионка</button>
      <button type="button" data-pact="cm-ret-actions" data-id="${esc(member.id)}" data-tooltip="Открыть окно всех действий участника"><i class="fa-solid fa-ellipsis"></i>Действия</button>
    </div>
    ${member.zone ? `<div class="cm-ri-zone"><span>Зона ответственности:</span> ${esc(member.zone)}</div>` : ""}
    ${modeMetrics}
    ${member.note ? `<div class="cm-ri-note">${esc(member.note)}</div>` : ""}
    ${isGM && member.gmNote ? `<div class="px-dip-gmnote"><i class="fa-solid fa-eye-slash"></i> <b>Тайна ГМа:</b> ${esc(member.gmNote)}</div>` : ""}
  </div>`;
}

function renderRadialWheel(retinue, modeDef, selectedId, isGM = false, layout = null) {
  const lay = layout || computeRadialLayout(retinue);
  const selId = selectedId || lay.center?.id || "";

  const spokes = lay.edges.map(e => {
    const hi = e.fromId === selId || e.toId === selId;
    return `<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" data-from="${esc(e.fromId)}" data-to="${esc(e.toId)}" class="cm-rad-spoke ${e.kind === "branch" ? "is-branch" : ""} ${hi ? "is-hi" : ""}"/>`;
  }).join("");

  const nodesHtml = lay.nodes.map(node => {
    const m = node.member;
    const disp = resolveRetinueMemberDisplay(m);
    const st = MEMBER_STATUSES[m.status] || MEMBER_STATUSES.active;
    const isSel = m.id === selId;
    const badge = memberMetricPill(m, modeDef, disp);
    const tip = [
      `${disp.name}${m.role ? ` (${m.role})` : ""}`,
      m.zone ? `Зона: ${m.zone}` : "",
      m.coverIdentity ? `Легенда: ${m.coverIdentity}` : "",
      isGM ? "Перетащите для сдвига (Shift — к орбите, стрелки — точный сдвиг)" : "",
      disp.canOpenActor ? "Повторный клик — меню действий Свиты" : "Клик — инспектор · повторный клик — действия"
    ].filter(Boolean).join(" · ");

    const portraitHtml = disp.img
      ? `<img src="${esc(disp.img)}" alt="" draggable="false"/>`
      : (node.ring === "center" && modeDef.crestImg
          ? `<img class="is-crest" src="${esc(modeDef.crestImg)}" alt="" draggable="false"/>`
          : `<i class="fa-solid ${node.ring === "center" ? modeDef.icon : "fa-user-shield"}"></i>`);

    const ariaLabel = isGM
      ? `${disp.name}. Перетащите мышью или используйте стрелки для перемещения профиля.`
      : disp.name;

    return `<button type="button" class="cm-rad-node is-${node.ring} ${isSel ? "is-sel" : ""} ${isGM ? "is-draggable" : ""} ${node.hasCustomPos ? "is-custom-pos" : ""} st-${m.status}"
      style="left:${node.xPct}%;top:${node.yPct}%;--sc:${st.color}"
      data-pact="cm-ret-sel" data-id="${esc(m.id)}" data-name="${esc(disp.name)}"
      data-rx="${node.x}" data-ry="${node.y}"
      aria-label="${esc(ariaLabel)}" data-tooltip="${esc(tip)}">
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

  return `<div class="cm-rad-stage" data-r-inner="${lay.rInner}" data-r-outer="${lay.rOuter}" data-can-drag="${isGM ? "1" : "0"}">
    <svg class="cm-rad-svg" viewBox="0 0 600 600" aria-hidden="true">
      ${lay.hasOuter ? `<circle cx="300" cy="300" r="${lay.rOuter}" class="cm-rad-orbit is-outer"/>` : ""}
      ${lay.hasInner ? `<circle cx="300" cy="300" r="${lay.rInner}" class="cm-rad-orbit is-inner"/>` : ""}
      <circle cx="300" cy="300" r="56" class="cm-rad-orbit is-core"/>
      ${spokes}
    </svg>
    <div class="cm-rad-nodes">${nodesHtml}</div>
    <div class="cm-rad-live sr-only" aria-live="polite"></div>
  </div>`;
}

/**
 * Подключает плавное перетаскивание (Pointer Events + клавиши-стрелки) профилей на радиальной Астролябии.
 * Лучи SVG обновляются синхронно в реальном времени без перерисовки DOM; после отпускания
 * позиция сохраняется через onMoveCommit(memberId, x, y). Клик (<5px сдвига) работает как обычно.
 */
export function wireRetinueRadialDrag(container, { isGM = false, onMoveCommit = null } = {}) {
  if (!container || !isGM) return;
  const stages = container.querySelectorAll?.('.cm-rad-stage[data-can-drag="1"]');
  if (!stages?.length) return;

  for (const stage of stages) {
    if (stage.dataset.cmDragWired === "1") continue;
    stage.dataset.cmDragWired = "1";

    let activeDrag = null;
    let suppressClickUntil = 0;
    let kbTimer = null;
    let kbPending = null;
    let liveTimer = null;

    const nowMs = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
    const liveEl = stage.querySelector(".cm-rad-live");
    const announce = (msg) => {
      if (!liveEl) return;
      liveEl.textContent = msg;
      if (liveTimer) clearTimeout(liveTimer);
      liveTimer = setTimeout(() => { liveEl.textContent = ""; }, 1200);
    };

    const applyNodePos = (nodeEl, memberId, x, y) => {
      const xPct = Math.round((x / RADIAL_VIEWBOX) * 1000) / 10;
      const yPct = Math.round((y / RADIAL_VIEWBOX) * 1000) / 10;
      nodeEl.dataset.rx = String(x);
      nodeEl.dataset.ry = String(y);
      nodeEl.style.left = `${xPct}%`;
      nodeEl.style.top = `${yPct}%`;
      stage.querySelectorAll(".cm-rad-spoke").forEach(line => {
        if (line.dataset.from === memberId) {
          line.setAttribute("x1", String(x));
          line.setAttribute("y1", String(y));
        }
        if (line.dataset.to === memberId) {
          line.setAttribute("x2", String(x));
          line.setAttribute("y2", String(y));
        }
      });
    };

    // Подавляем синтетический click сразу после перетаскивания, чтобы не открывалось меню действий
    stage.addEventListener("click", (ev) => {
      if (suppressClickUntil && nowMs() < suppressClickUntil) {
        suppressClickUntil = 0;
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation?.();
      }
    }, true);

    const endDrag = (cancel = false) => {
      const drag = activeDrag;
      if (!drag) return;
      activeDrag = null;
      const doc = stage.ownerDocument || globalThis.document;
      const win = doc?.defaultView || globalThis.window;
      doc?.removeEventListener("pointermove", onPointerMove);
      doc?.removeEventListener("pointerup", onPointerUp);
      doc?.removeEventListener("pointercancel", onPointerCancel);
      win?.removeEventListener("keydown", onEscCancel);
      win?.removeEventListener("blur", onPointerCancel);
      try {
        if (drag.node.hasPointerCapture?.(drag.pointerId)) {
          drag.node.releasePointerCapture(drag.pointerId);
        }
      } catch { /* ignore */ }
      drag.node.classList.remove("is-dragging");
      stage.classList.remove("is-dragging");
      delete container.dataset.cmDragging;

      if (!drag.moved) return;
      suppressClickUntil = nowMs() + 260;

      if (cancel) {
        applyNodePos(drag.node, drag.id, drag.startX, drag.startY);
        announce(`${drag.name}: перемещение отменено`);
        return;
      }

      drag.node.classList.add("is-custom-pos");
      announce(`${drag.name} перемещён на орбите`);
      Promise.resolve(onMoveCommit?.(drag.id, drag.curX, drag.curY)).catch(err => {
        console.warn("warhammer-dbc | retinue drag save failed:", err);
      });
    };

    function onPointerMove(ev) {
      if (!activeDrag || ev.pointerId !== activeDrag.pointerId) return;
      const dxPx = ev.clientX - activeDrag.startClientX;
      const dyPx = ev.clientY - activeDrag.startClientY;
      if (!activeDrag.moved) {
        if (Math.hypot(dxPx, dyPx) < 5) return;
        activeDrag.moved = true;
        activeDrag.node.classList.add("is-dragging");
        stage.classList.add("is-dragging");
        container.dataset.cmDragging = "1";
      }
      const rect = stage.getBoundingClientRect();
      if (!(rect.width > 0 && rect.height > 0)) return;
      const rawX = activeDrag.startX + (dxPx / rect.width) * RADIAL_VIEWBOX;
      const rawY = activeDrag.startY + (dyPx / rect.height) * RADIAL_VIEWBOX;
      const pos = ev.shiftKey
        ? snapRadialPosToOrbit(rawX, rawY, { rInner: activeDrag.rInner, rOuter: activeDrag.rOuter })
        : clampRadialPos(rawX, rawY);
      activeDrag.curX = pos.x;
      activeDrag.curY = pos.y;
      applyNodePos(activeDrag.node, activeDrag.id, pos.x, pos.y);
    }

    function onPointerUp(ev) {
      if (!activeDrag || ev.pointerId !== activeDrag.pointerId) return;
      endDrag(false);
    }

    function onPointerCancel(ev) {
      if (!activeDrag || (ev.pointerId != null && ev.pointerId !== activeDrag.pointerId)) return;
      endDrag(true);
    }

    function onEscCancel(ev) {
      if (ev.key === "Escape" && activeDrag) {
        ev.preventDefault();
        ev.stopPropagation();
        endDrag(true);
      }
    }

    stage.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0 || activeDrag) return;
      const node = ev.target?.closest?.(".cm-rad-node[data-id]");
      if (!node || !stage.contains(node)) return;
      const rect = stage.getBoundingClientRect();
      if (!(rect.width > 0 && rect.height > 0)) return;
      const startX = Number(node.dataset.rx);
      const startY = Number(node.dataset.ry);
      if (!Number.isFinite(startX) || !Number.isFinite(startY)) return;

      activeDrag = {
        node,
        id: node.dataset.id,
        name: node.dataset.name || "Профиль",
        pointerId: ev.pointerId,
        startClientX: ev.clientX,
        startClientY: ev.clientY,
        startX,
        startY,
        curX: startX,
        curY: startY,
        moved: false,
        rInner: Number(stage.dataset.rInner) || 142,
        rOuter: Number(stage.dataset.rOuter) || 218
      };
      try { node.setPointerCapture?.(ev.pointerId); } catch { /* ignore */ }
      const doc = stage.ownerDocument || globalThis.document;
      const win = doc?.defaultView || globalThis.window;
      doc?.addEventListener("pointermove", onPointerMove);
      doc?.addEventListener("pointerup", onPointerUp);
      doc?.addEventListener("pointercancel", onPointerCancel);
      win?.addEventListener("keydown", onEscCancel);
      win?.addEventListener("blur", onPointerCancel);
    });

    stage.addEventListener("lostpointercapture", (ev) => {
      if (activeDrag && ev.pointerId === activeDrag.pointerId) endDrag(false);
    });

    const flushKbCommit = () => {
      if (!kbPending) return;
      const p = kbPending;
      kbPending = null;
      if (kbTimer) { clearTimeout(kbTimer); kbTimer = null; }
      Promise.resolve(onMoveCommit?.(p.id, p.x, p.y)).catch(err => {
        console.warn("warhammer-dbc | retinue keyboard move save failed:", err);
      });
    };

    // Доступное перемещение с клавиатуры (стрелки; Shift — крупный шаг, Alt — точный)
    stage.addEventListener("keydown", (ev) => {
      const dir = {
        ArrowUp: [0, -1, "вверх"],
        ArrowDown: [0, 1, "вниз"],
        ArrowLeft: [-1, 0, "влево"],
        ArrowRight: [1, 0, "вправо"]
      }[ev.key];
      if (!dir) return;
      const node = ev.target?.closest?.(".cm-rad-node[data-id]");
      if (!node || !stage.contains(node)) return;
      ev.preventDefault();
      const step = ev.shiftKey ? 24 : (ev.altKey ? 4 : 12);
      const curX = Number(node.dataset.rx) || 300;
      const curY = Number(node.dataset.ry) || 300;
      const next = clampRadialPos(curX + dir[0] * step, curY + dir[1] * step);
      const id = node.dataset.id;
      applyNodePos(node, id, next.x, next.y);
      node.classList.add("is-custom-pos");
      announce(`${node.dataset.name || "Профиль"} сдвинут ${dir[2]}`);
      if (kbPending && kbPending.id !== id) flushKbCommit();
      kbPending = { id, x: next.x, y: next.y };
      if (kbTimer) clearTimeout(kbTimer);
      kbTimer = setTimeout(flushKbCommit, 240);
    });
  }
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
  const radialLayout = (viewMode !== "hierarchy" && members.length) ? computeRadialLayout(retinue) : null;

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
        ${radialLayout?.hasCustomPositions ? `<button type="button" class="is-ico" data-pact="cm-ret-reset-pos" data-tooltip="Сбросить расстановку профилей на стандартные орбиты"><i class="fa-solid fa-rotate-left"></i></button>` : ""}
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
             : renderRadialWheel(retinue, modeDef, selectedId, isGM, radialLayout)}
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
