// module/sheets/character/tech-dialog.mjs
// Диалог активации Техночуда с живым предпросмотром (через computeTechActivationPlan)
// и безопасный форматировщик справочной чат-карточки Техночуда.

import { TECH_DISCIPLINES } from "../../constants/disciplines.mjs";
import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { TECH_ICON } from "../../constants/power-colors.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { TECH_ACTIONS, TECH_MIRACLE_TYPES } from "../../constants/tech.mjs";
import { techMeta } from "../../constants/tech-header.mjs";
import { beginTargeting } from "../../combat/aim.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { esc } from "../../helpers/html.mjs";
import { summarizeTechPowerBadges } from "../../helpers/tech-preview.mjs";
import { computeTechActivationPlan } from "./tech-rules.mjs";
import { executeTechActivation } from "./tech-execute.mjs";

const parseIdx = (v) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : -1;
};

const parseOptInput = (v) => {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const n = parseInt(s, 10);
  return Number.isFinite(n) ? Math.max(0, n) : null;
};

/** Собрать отформатированную безопасную HTML-карточку описания Техночуда для отправки в чат. */
export function buildTechMiracleChatHtml(item) {
  const sys = item?.system || {};
  const meta = techMeta(sys);
  const discLabel = TECH_DISCIPLINES[sys.discipline]?.label || "";
  const typeLabel = TECH_MIRACLE_TYPES[sys.miracleType]?.label || sys.miracleType || "Техночудо";
  const subLine = [discLabel, sys.subtype, meta.typeLine || typeLabel].filter(Boolean).join(" · ");

  const facts = [];
  const cogDisp = String(sys.cognitionCostFormula || "").trim() || String(Number(sys.cognitionCost) || 0);
  const enDisp = String(sys.energyCostFormula || "").trim() || (Number(sys.energyCost) > 0 ? String(sys.energyCost) : "");
  facts.push(`Цена: <b>⚙ ${esc(cogDisp)}${enDisp ? ` + ⚡ ${esc(enDisp)}` : ""}</b>`);
  if (sys.action) facts.push(`Действие: <b>${esc(TECH_ACTIONS[sys.action] || sys.action)}</b>`);
  if (sys.range) facts.push(`Дальн.: <b>${esc(sys.range)}</b>`);
  if (sys.duration) facts.push(`Длит.: <b>${esc(sys.duration)}</b>`);
  if (meta.canProcess && meta.sustainText) facts.push(`Процесс: <b>${esc(meta.sustainText)}</b>`);
  if (meta.iron) facts.push(`Железо: <b>${esc(meta.iron)}</b>${sys.ironOptional ? " (опц.)" : ""}`);
  if (sys.damage) {
    const dt = DAMAGE_TYPES[sys.damageType] || sys.damageType || "";
    const sub = sys.damageSubtype ? `(${sys.damageSubtype})` : "";
    const pen = String(sys.penFormula || "").trim() || (Number(sys.penetration) > 0 ? String(sys.penetration) : "");
    facts.push(`Урон: <b>${esc(sys.damage)} ${esc(dt)}${esc(sub)}${pen ? ` · Пб ${esc(pen)}` : ""}</b>`);
  }

  const badges = summarizeTechPowerBadges(sys);
  const badgeHtml = badges.length
    ? `<div class="pgx-chat-badges">${badges.map(b => `<span class="pgx-badge is-${esc(b.kind)}">${esc(b.text)}</span>`).join(" ")}</div>`
    : "";
  const bodyText = String(meta.body || sys.effect || sys.description || "").trim();

  return `
    <div class="wh-roll-result wh-item-chat-card wh-tech-chat-card">
      <div class="roll-header">${rollIcon("gear", "#ff9a3c")}${esc(item?.name || "Техночудо")}</div>
      ${subLine ? `<div class="roll-threshold" style="font-size:0.84em;opacity:0.85;">${esc(subLine)}</div>` : ""}
      <div class="roll-threshold">${facts.join(" · ")}</div>
      ${badgeHtml}
      ${bodyText ? `<div class="roll-threshold" style="font-size:0.88em;line-height:1.42;white-space:pre-line;">${esc(bodyText)}</div>` : ""}
    </div>`;
}

/** Прочитать выбранные опции из DOM диалога активации Техночуда (без jQuery). */
function readDialogOpts(root) {
  const q = (sel) => root?.querySelector?.(sel);
  const xEl = q("#tm-x");
  const reqEl = q("#tm-req-test");
  const compEl = q("#tm-use-comp");
  const susEl = q("#tm-auto-sustain");
  const fatEl = q("#tm-force-fatigue");

  return {
    xVal:           xEl ? (parseInt(xEl.value, 10) || 0) : undefined,
    profileIdx:     parseIdx(q("#tm-profile")?.value),
    variantIdx:     parseIdx(q("#tm-variant")?.value),
    extraMod:       parseInt(q("#tm-extra-mod")?.value, 10) || 0,
    requiresTest:   reqEl ? Boolean(reqEl.checked) : undefined,
    useCompensator: compEl ? Boolean(compEl.checked) : undefined,
    autoSustain:    susEl ? Boolean(susEl.checked) : undefined,
    overrideCog:    parseOptInput(q("#tm-ov-cog")?.value),
    overrideEn:     parseOptInput(q("#tm-ov-en")?.value),
    forceFatigue:   fatEl ? Boolean(fatEl.checked) : false
  };
}

/** Открыть интерактивный диалог активации Техночуда с живым предпросмотром. */
export function showTechActivationDialog(sheet, item) {
  const actor = sheet.actor;
  const sys = item.system || {};
  const initPlan = computeTechActivationPlan(actor, item, {}, {
    getFatiguePenalty: (k) => sheet._getFatiguePenalty(k)
  });

  const discLabel = TECH_DISCIPLINES[sys.discipline]?.label || "";
  const typeLabel = TECH_MIRACLE_TYPES[sys.miracleType]?.label || sys.miracleType || "Техночудо";
  const typeIcon = TECH_ICON[sys.miracleType] || "fa-gear";
  const subTitle = [discLabel, sys.subtype, initPlan.meta.typeLine || typeLabel].filter(Boolean).join(" · ");

  // Плашка статуса «Железа»
  let ironPillHtml = "";
  if (initPlan.meta.iron) {
    if (initPlan.ironEval.ok) {
      const mSign = initPlan.ironMod >= 0 ? `+${initPlan.ironMod}` : `−${Math.abs(initPlan.ironMod)}`;
      ironPillHtml = `<span class="tm-iron-pill is-ok" data-tooltip="${esc(initPlan.ironEval.summary)}">Железо ✓ (${esc(mSign)})</span>`;
    } else if (initPlan.ironOptional) {
      ironPillHtml = `<span class="tm-iron-pill is-opt" data-tooltip="${esc(initPlan.ironEval.summary)}">Опционально</span>`;
    } else {
      ironPillHtml = `<span class="tm-iron-pill is-miss" data-tooltip="${esc(initPlan.ironEval.summary)}">Нет Железа: ${esc(initPlan.ironEval.missing.join(", "))}</span>`;
    }
  }

  // Предупреждение о нескомпилированном Славословии с кнопкой компиляции в 1 клик
  const slavoBannerHtml = (initPlan.isSlavo && !initPlan.compiled) ? `
    <div class="pm-warn tm-slavo-warn" id="tm-slavo-banner">
      <span>Славословие (${initPlan.slavoX}×5 = ${initPlan.slavoX * 5} мин) не скомпилировано (ожидание ${Math.ceil(initPlan.slavoX / 2)} ⚙).</span>
      <button type="button" class="tm-compile-now-btn" id="tm-compile-now"><i class="fa-solid fa-microchip"></i> Скомпилировать</button>
    </div>` : "";

  const targets = [...(game.user?.targets ?? [])];
  const hasTarget = targets.length > 0;
  const targetNames = targets.map(t => t.name || t.actor?.name || "").filter(Boolean);
  const targetBarHtml = hasTarget
    ? `<div class="pm-note tm-target-note"><i class="fa-solid fa-crosshairs"></i> Цель: <b>${esc(targetNames.join(", "))}</b></div>`
    : "";

  const profiles = Array.isArray(sys.profiles) ? sys.profiles : [];
  const variants = Array.isArray(sys.variants) ? sys.variants : [];
  const compModStr = (initPlan.compX ?? 0) > 0 ? `T−${(initPlan.compX ?? 0) * 10}` : "T+0";

  const content = `
    <div class="wh-psy-manifest wh-tech-manifest">
      <div class="pm-header tm-header">
        <span class="pm-sigil tm-sigil"><i class="fa-solid ${esc(typeIcon)}"></i></span>
        <div class="pm-titles">
          <div class="pm-name">${esc(item.name)}</div>
          <div class="pm-sub">${esc(subTitle)}</div>
        </div>
        ${ironPillHtml}
      </div>

      ${slavoBannerHtml}
      ${targetBarHtml}

      <div class="pm-preview tm-preview">
        <div class="pm-prev-thr-wrap">
          <div class="pm-prev-lbl">Порог теста (<span id="tm-skill">${esc(initPlan.skillLabel)}</span>)</div>
          <div class="pm-prev-thr" id="tm-thr">—</div>
        </div>
        <div class="pm-prev-meta">
          <div class="pm-prev-chip tm-cost-chip" id="tm-cost">—</div>
          <div class="pm-prev-chip tm-meta-chip" id="tm-meta">—</div>
        </div>
      </div>

      <div class="pm-warn tm-live-warn" id="tm-live-warn" style="display:none"></div>

      ${initPlan.hasVariableX ? `
      <div class="pm-row">
        <label for="tm-x">${esc(initPlan.xLabel)}</label>
        <input id="tm-x" class="pm-input pm-num" type="number" value="${initPlan.xVal}" min="${initPlan.xMin}" max="${initPlan.xMax}"/>
        <span class="tm-hint">от ${initPlan.xMin} до ${initPlan.xMax}</span>
      </div>` : ""}

      ${profiles.length ? `
      <div class="pm-row">
        <label for="tm-profile">Профиль</label>
        <select id="tm-profile" class="pm-input pm-wide">
          <option value="-1">Основной${sys.damage ? ` (${esc(sys.damage)})` : ""}</option>
          ${profiles.map((p, i) => `<option value="${i}">${esc(p.label || `Профиль ${i + 1}`)}${p.damage ? ` (${esc(p.damage)})` : ""}</option>`).join("")}
        </select>
      </div>` : `<input type="hidden" id="tm-profile" value="-1"/>`}

      ${variants.length ? `
      <div class="pm-row">
        <label for="tm-variant">Вариация</label>
        <select id="tm-variant" class="pm-input pm-wide">
          <option value="-1">— нет —</option>
          ${variants.map((v, i) => `<option value="${i}">${esc(v.label || `Вариация ${i + 1}`)}${v.testMod ? ` (${v.testMod >= 0 ? "+" : ""}${v.testMod})` : ""}</option>`).join("")}
        </select>
      </div>` : `<input type="hidden" id="tm-variant" value="-1"/>`}

      <div class="tm-opts">
        <label class="tm-check">
          <input id="tm-req-test" type="checkbox" ${initPlan.requiresTest ? "checked" : ""}/>
          <span>Требует тест</span>
        </label>
        ${initPlan.hasCompensator ? `
        <label class="tm-check" id="tm-comp-wrap" ${initPlan.enCost > 0 ? "" : 'style="display:none"'}>
          <input id="tm-use-comp" type="checkbox" ${initPlan.useCompensator ? "checked" : ""}/>
          <span>Компенсатор (${initPlan.compX ?? 0}: ${esc(compModStr)} = ${initPlan.compThreshold ?? 0})</span>
        </label>` : ""}
        ${(initPlan.canProcess && !initPlan.alreadySustained) ? `
        <label class="tm-check">
          <input id="tm-auto-sustain" type="checkbox" ${initPlan.autoSustain ? "checked" : ""}/>
          <span>Поддерживать Процесс (${esc(initPlan.sustainText)})${initPlan.activeDoctrine ? ` · заменит «${esc(initPlan.activeDoctrine.name)}»` : ""}</span>
        </label>` : ""}
      </div>

      <details class="pm-adv">
        <summary>Расширенные</summary>
        <div class="pm-row">
          <label for="tm-extra-mod">Мод. теста (±)</label>
          <input id="tm-extra-mod" class="pm-input pm-num" type="number" value="0"/>
        </div>
        <div class="pm-row">
          <label for="tm-ov-cog">Цена ⚙ (своя)</label>
          <input id="tm-ov-cog" class="pm-input pm-num" type="number" min="0" placeholder="авто"/>
          <label for="tm-ov-en" class="pm-push-lbl">Цена ⚡ (своя)</label>
          <input id="tm-ov-en" class="pm-input pm-num" type="number" min="0" placeholder="авто"/>
        </div>
        <div class="pm-row">
          <label class="tm-check tm-check-full">
            <input id="tm-force-fatigue" type="checkbox"/>
            <span>Оплатить Энергию Усталостью (1 Усталость = 1 ⚡)</span>
          </label>
        </div>
      </details>
    </div>`;

  const buttons = {
    activate: {
      icon: '<i class="fa-solid fa-gears"></i>',
      label: "Активировать!",
      callback: async (html) => {
        const root = html?.[0] ?? html;
        const planOpts = readDialogOpts(root);
        await executeTechActivation(sheet, item, planOpts);
      }
    },
    ...(globalThis.canvas?.ready ? {
      target: {
        icon: '<i class="fa-solid fa-crosshairs"></i>',
        label: hasTarget ? "Сменить цель" : "Выбрать цель",
        callback: () => {
          beginTargeting(actor, item, () => showTechActivationDialog(sheet, item));
        }
      }
    } : {}),
    cancel: { label: "Отмена" }
  };

  const dlg = new WhDialog({
    title: `Техночудо: ${item.name}`,
    content,
    buttons,
    default: "activate",
    render: (html) => wireTechActivationPreview(sheet, item, html, dlg)
  }, {
    classes: ["dialog", "wh-attack-dialog", "warhammer-dbc", "wh-holo", "wh-psy-dialog", "wh-tech-dialog"],
    width: 430
  });

  dlg.render(true);
  return dlg;
}

/** Привязать живой пересчёт предпросмотра диалога активации Техночуда (чистый DOM, без jQuery). */
export function wireTechActivationPreview(sheet, item, html, dlg = null) {
  const root = html?.[0] ?? html;
  if (!root) return;
  const q = (sel) => root.querySelector(sel);
  const compEl = q("#tm-use-comp");
  if (compEl) {
    compEl.addEventListener("change", () => {
      compEl.dataset.userTouched = "1";
    });
  }
  let prevEnCost = computeTechActivationPlan(sheet.actor, item, readDialogOpts(root), {
    getFatiguePenalty: (k) => sheet._getFatiguePenalty(k)
  }).enCost;

  const recalc = () => {
    let opts = readDialogOpts(root);
    let plan = computeTechActivationPlan(sheet.actor, item, opts, {
      getFatiguePenalty: (k) => sheet._getFatiguePenalty(k)
    });
    if (compEl && !compEl.dataset.userTouched && prevEnCost <= 0 && plan.enCost > 0 && !compEl.checked) {
      compEl.checked = true;
      opts = readDialogOpts(root);
      plan = computeTechActivationPlan(sheet.actor, item, opts, {
        getFatiguePenalty: (k) => sheet._getFatiguePenalty(k)
      });
    }
    prevEnCost = plan.enCost;

    const thrEl = q("#tm-thr");
    if (thrEl) {
      thrEl.textContent = plan.requiresTest ? `${plan.threshold}%` : "Авто";
      thrEl.classList.toggle("is-auto", !plan.requiresTest);
    }

    const skillEl = q("#tm-skill");
    if (skillEl) {
      skillEl.textContent = plan.requiresTest ? plan.skillLabel : "без теста";
    }

    const compWrap = q("#tm-comp-wrap");
    if (compWrap) {
      compWrap.style.display = plan.enCost > 0 ? "" : "none";
    }

    // Чип стоимости ⚙ / ⚡ + предупреждение о нехватке Энергии → Усталость
    const costEl = q("#tm-cost");
    if (costEl) {
      const parts = [`⚙ ${plan.cogCost}`];
      if (plan.enCost > 0) parts.push(`⚡ ${plan.enCost}`);
      if (plan.shortfallEn > 0) parts.push(`(+${plan.shortfallEn} Уст.)`);
      costEl.textContent = parts.join(" · ");
      costEl.classList.toggle("danger", plan.cogInsufficient || plan.shortfallEn > 0);
    }

    // Чип мета-параметров (X, I.b, Компенсатор)
    const metaEl = q("#tm-meta");
    if (metaEl) {
      const bits = [];
      if (plan.hasVariableX) bits.push(`${plan.xLabel}=${plan.xVal}`);
      bits.push(`I.b ${plan.effIb}`);
      if (plan.useCompensator && plan.hasCompensator && plan.enCost > 0) {
        const cx = plan.compX ?? 0;
        bits.push(`Комп. T${cx > 0 ? `−${cx * 10}` : "+0"}=${plan.compThreshold ?? 0}`);
      }
      metaEl.textContent = bits.join(" · ");
    }

    // Предупреждения по Когниции / Энергии / Железу
    const warnEl = q("#tm-live-warn");
    if (warnEl) {
      const warns = [];
      if (plan.ironBlocked) warns.push(`Нет Железа: ${plan.ironEval.missing.join(", ")}`);
      if (plan.cogInsufficient) warns.push(`Недостаточно Когниции: нужно ${plan.cogCost}, есть ${plan.curCog}.`);
      if (plan.shortfallEn > 0) {
        warns.push(plan.forceFatigue
          ? `Вся Энергия (${plan.enCost} ⚡) будет оплачена Усталостью (+${plan.shortfallEn}).`
          : `Не хватает ${plan.shortfallEn} ⚡ в Катушке (${plan.curEn}/${plan.maxEn}) — потребуется +${plan.shortfallEn} Усталости.`);
      }
      warnEl.textContent = warns.join(" ");
      warnEl.style.display = warns.length ? "" : "none";
    }
  };

  // Кнопка мгновенной компиляции Славословия прямо в диалоге
  const compileBtn = q("#tm-compile-now");
  if (compileBtn) {
    compileBtn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      compileBtn.disabled = true;
      try {
        await item.update({ "system.compiled": true });
        const banner = q("#tm-slavo-banner");
        if (banner) {
          banner.className = "pm-note tm-slavo-ok";
          banner.textContent = "✓ Славословие скомпилировано и готово к активации.";
        }
        recalc();
        dlg?.setPosition?.({ height: "auto" });
      } catch (err) {
        compileBtn.disabled = false;
        console.error("warhammer-dbc | tech compile:", err);
      }
    });
  }

  root.querySelectorAll("select, input").forEach(inp => {
    inp.addEventListener("change", recalc);
    inp.addEventListener("input", recalc);
  });

  const details = root.querySelector(".pm-adv");
  if (details) {
    details.addEventListener("toggle", () => dlg?.setPosition?.({ height: "auto" }));
  }

  recalc();
}
