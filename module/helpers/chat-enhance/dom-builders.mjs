// module/helpers/chat-enhance/dom-builders.mjs
// Общие DOM-конструкторы Vox-Log v4: Hero-шапка с циферблатом, ауспекс-лоток результата и раскладка кнопок.

import { esc } from "../html.mjs";
import { cleanTitle } from "./classify.mjs";

export const DIAL_RIM_CLASS = "wh-vx-dial-rim";

export function makeDialRingSvg() {
  return `<svg class="wh-vx-dial-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <circle class="wh-vx-dial-rim-glow" cx="32" cy="32" r="21.5"/>
    <circle class="${DIAL_RIM_CLASS}" cx="32" cy="32" r="21.5"/>
  </svg>`;
}

/** Собирает живописную Hero-шапку (иконка/токен в оправе + название/подзаголовок + опциональный зубчатый циферблат). */
export function buildHeroBand({ iconSrc, isToken = false, title, subtitleHtml = "", dialMain = null, dialSub = "", needleVal = null, kind = "neutral", rightHtml = "" }) {
  const hero = document.createElement("div");
  const hasDial = dialMain !== null && dialMain !== "";
  hero.className = `wh-vx-hero${hasDial ? " has-dial" : ""}${rightHtml ? " has-right" : ""} is-${kind}`;
  const dialHtml = hasDial
    ? `<div class="wh-vx-dial-wrap is-${esc(kind)}">
        <span class="wh-vx-dial-inner">
          <b class="wh-vx-dial-val">${esc(dialMain)}</b>
          ${dialSub ? `<small class="wh-vx-dial-unit">${esc(dialSub)}</small>` : ""}
        </span>
        ${makeDialRingSvg()}
        <span class="wh-vx-dial-cog" aria-hidden="true"></span>
      </div>`
    : rightHtml;
  const clean = cleanTitle(title);
  const maxWordLen = clean.split(/[\s/\-·()]+/).reduce((m, w) => Math.max(m, w.length), 0);
  const titleSizeCls = maxWordLen >= 14 ? " is-word-xl" : (maxWordLen >= 11 ? " is-word-lg" : "");
  hero.innerHTML = `
    <span class="wh-vx-ico-box${isToken ? " is-token" : ""}"><img src="${esc(iconSrc)}" alt="" decoding="async"/></span>
    <div class="wh-vx-hero-tx">
      <div class="wh-vx-hero-t${titleSizeCls}" lang="ru">${esc(clean)}</div>
      ${subtitleHtml ? `<div class="wh-vx-hero-sub">${subtitleHtml}</div>` : ""}
    </div>
    ${dialHtml}
  `;
  return hero;
}

/** Собирает утопленный ауспекс-лоток результата: ромб значения слева · вердикт в центре гравировки · порог/итог справа. */
export function buildResultWell(verdict, {
  rollVal = null,
  thrVal = null,
  locText = "",
  lozTip = "",
  rightLabel = "ПОРОГ",
  rightVal = null,
  centerSub = ""
} = {}) {
  const lozNum = rollVal !== null && rollVal !== ""
    ? String(rollVal)
    : (verdict.isSuccess ? "✓" : verdict.isFailure ? "✕" : "•");

  const rVal = rightVal !== null && rightVal !== "" ? String(rightVal) : (thrVal !== null && thrVal !== "" ? String(thrVal) : "");
  const subText = String(centerSub || locText || "").trim();
  const tip = lozTip || (rollVal === "АВТО" ? "Автоматический успех" : `Бросок d100: ${lozNum}`);
  const lozCls = lozNum.length >= 4 ? " is-word" : "";

  const well = document.createElement("div");
  well.className = `wh-vx-well is-roll is-${verdict.kind}`;
  well.innerHTML = `
    <span class="wh-vx-loz is-${esc(verdict.kind)}${lozCls}" data-tooltip="${esc(tip)}">
      <b>${esc(lozNum)}</b>
    </span>
    <div class="wh-vx-wmid">
      <span class="wh-vx-stamp">${esc(verdict.stamp)}</span>
      ${subText ? `<span class="wh-vx-wsub">${esc(subText)}</span>` : ""}
    </div>
    <div class="wh-vx-wright${rVal ? "" : " is-empty"}">
      ${rVal ? `<small>${esc(rightLabel)}</small><b>${esc(rVal)}</b>` : ""}
    </div>
  `;
  return well;
}

export function dialPayloadFor(verdict, rollVal) {
  if (verdict?.degrees !== null && verdict?.degrees > 0 && verdict.kind !== "neutral") {
    return {
      dialMain: `${verdict.isFailure ? "−" : "+"}${verdict.degrees}`,
      dialSub: verdict.degUnit,
      needleVal: rollVal
    };
  }
  return { dialMain: rollVal, dialSub: "", needleVal: rollVal };
}

/** Разделяет тактические кнопки в .cc-acts на ряд защиты и полноширинные главные действия. */
export function organizeActionButtons(card) {
  const acts = card.querySelector(":scope > .cc-acts");
  if (!acts || acts.dataset.whVxActs === "1") return;
  acts.dataset.whVxActs = "1";

  const btns = [...acts.querySelectorAll(":scope > button")];
  if (!btns.length) return;

  const isDefenseBtn = (b) => b.matches(".wh-dodge-btn, .wh-parry-btn, .wh-swerve-btn, .wh-psy-oppose-btn, .wh-psy-interfere-btn");
  const defBtns = btns.filter(isDefenseBtn);
  const mainBtns = btns.filter(b => !isDefenseBtn(b));

  for (const b of defBtns) b.classList.add("wh-vx-btn", "wh-vx-btn-def");
  for (const b of mainBtns) b.classList.add("wh-vx-btn", "wh-vx-btn-wide");

  // Если есть и защита, и основные кнопки — раскладываем защиту верхним рядом, основные — широкими ниже
  if (defBtns.length && mainBtns.length) {
    acts.classList.add("has-tiers");
    const defRow = document.createElement("div");
    defRow.className = "wh-vx-def-row";
    for (const b of defBtns) defRow.append(b);
    const wideCol = document.createElement("div");
    wideCol.className = "wh-vx-wide-col";
    for (const b of mainBtns) wideCol.append(b);
    acts.prepend(defRow);
    acts.append(wideCol);
  } else if (defBtns.length) {
    acts.classList.add("is-def-only");
  } else {
    acts.classList.add("is-wide-only");
  }

  if (!acts.previousElementSibling?.classList?.contains("wh-vx-acts-cap")) {
    const cap = document.createElement("div");
    cap.className = "wh-vx-acts-cap";
    const isTargetBtn = (b) => b.matches(".wh-apply-dmg-btn, .wh-deflagrate-btn, .wh-soulburn-btn, .wh-susan-btn, .wh-mockery-btn, .wh-ship-dmg-btn, .wh-ship-vs-btn, .wh-vehicle-track-dmg-btn, .wh-wprop-btn");
    const hasTargetAction = mainBtns.some(isTargetBtn);
    cap.textContent = defBtns.length
      ? "ЗАЩИЩАЕТСЯ ВЫДЕЛЕННЫЙ ТОКЕН"
      : (hasTargetAction ? "ДЕЙСТВИЯ ПО ЦЕЛИ" : "ДЕЙСТВИЯ");
    acts.before(cap);
  }
}
