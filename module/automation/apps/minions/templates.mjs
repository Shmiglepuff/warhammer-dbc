// module/automation/apps/minions/templates.mjs
// Экранированные HTML-шаблоны баннеров, карточек миньонов и оболочки Менеджера Миньонов.

import { esc, clamp, getAutoFlag } from "../../core/utils.mjs";
import { canEditActor } from "../../core/actor-access.mjs";
import { ROLE_LABELS } from "./links.mjs";
import { wornMask } from "../../../elite/beast-mask.mjs";
import { scope } from "../../../elite/beast-pack.mjs";
import {
  effectiveMinionLoyalty,
  isBeastMinion,
  getEffectiveMinionTraits
} from "./rules.mjs";
import { extractActiveConditions } from "./conditions-ui.mjs";

function renderHighbornBanner(loyaltyBonus) {
  if (!(loyaltyBonus > 0)) return "";
  return `
    <section class="wda-panel wda-pack-status wda-highborn-loyalty">
      <div class="wda-caps-grid">
        <div class="wda-cap-pill">
          <span class="wda-cap-lbl">Привычка к власти (Знать)</span>
          <strong class="wda-cap-val">+${esc(loyaltyBonus)} к Лояльности всех миньонов</strong>
        </div>
      </div>
    </section>`;
}

function renderExoditeBanner(exoditeInfo) {
  if (exoditeInfo.beastMaster && !exoditeInfo.isExodite) {
    return `<section class="wda-panel wda-pack-status"><strong>Укротитель · звери без требования Inf · ${esc(exoditeInfo.activeBeasts)} / ${esc(exoditeInfo.maxBeastSlots)}</strong>
      <div>Обучение командам · до ${esc(exoditeInfo.maxTrainableBeasts)} зверей</div>
      ${exoditeInfo.errors.map(e => `<div class="wda-validation-banner is-error">${esc(e.message)}</div>`).join("")}</section>`;
  }
  if (!exoditeInfo.isExodite) return "";
  return `
    <section class="wda-panel wda-pack-status wda-exodite-beasts">
      <div class="wda-caps-grid">
        <div class="wda-cap-pill">
          <span class="wda-cap-lbl">Звери Экзодита ${exoditeInfo.beastMaster ? "и Укротителя (+P.b×3, без Inf)" : "(+P.b×2, без Inf)"}</span>
          <strong class="wda-cap-val ${exoditeInfo.activeBeasts > exoditeInfo.maxBeastSlots ? "is-danger" : ""}">${esc(exoditeInfo.activeBeasts)} / ${esc(exoditeInfo.maxBeastSlots)}</strong>
        </div>
        <div class="wda-cap-pill">
          <span class="wda-cap-lbl">Обучение командам (P.b×3)</span>
          <strong class="wda-cap-val">до ${esc(exoditeInfo.maxTrainableBeasts)}</strong>
        </div>
        <div class="wda-cap-pill">
          <span class="wda-cap-lbl">Bestial / Stampede</span>
          <strong class="wda-cap-val">${exoditeInfo.ownerOnBattlefield ? "Сняты на поле боя" : "Неактивно (вне боя)"}</strong>
        </div>
      </div>
      ${exoditeInfo.errors.map(err => `
        <div class="wda-validation-banner is-error">
          <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
          <span>${esc(err.message)}</span>
        </div>`).join("")}
      ${exoditeInfo.suppressedTraits.length ? `
        <div class="wda-validation-banner is-warn">
          <i class="fa-solid fa-paw" aria-hidden="true"></i>
          <span>Экзодит подавляет Bestial / Stampede у зверей: ${esc(exoditeInfo.suppressedTraits.map(t => `${t.minionName}: ${t.traitName}`).join("; "))}.</span>
        </div>` : ""}
    </section>`;
}

function renderPackBanner(validation) {
  const show = validation.isZagonshchik
    || validation.activeMastiffs > 0
    || validation.errors.length > 0
    || validation.warnings.length > 0;
  if (!show) return "";
  return `
    <section class="wda-panel wda-pack-status">
      <div class="wda-caps-grid">
        <div class="wda-cap-pill">
          <span class="wda-cap-lbl">Активные мастифы</span>
          <strong class="wda-cap-val ${validation.activeMastiffs > validation.maxActiveMastiffs ? "is-danger" : ""}">${esc(validation.activeMastiffs)} / ${esc(validation.maxActiveMastiffs)}</strong>
        </div>
        <div class="wda-cap-pill">
          <span class="wda-cap-lbl">Реакции стаи</span>
          <strong class="wda-cap-val">≤ ${esc(validation.packReactionCap)}</strong>
        </div>
        <div class="wda-cap-pill">
          <span class="wda-cap-lbl">Триангуляция (Размер)</span>
          <strong class="wda-cap-val">${validation.triangulationMaxSize > 0 ? `≤ ${esc(validation.triangulationMaxSize)}` : "—"}</strong>
        </div>
      </div>
      ${validation.errors.map(err => `
        <div class="wda-validation-banner is-error">
          <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
          <span>${esc(err.message)}</span>
        </div>`).join("")}
      ${validation.warnings.map(warn => `
        <div class="wda-validation-banner is-warn">
          <i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
          <span>${esc(warn.message)}</span>
        </div>`).join("")}
    </section>`;
}

function renderMinionCard({ owner, link, doc, editable, exoditeInfo, loyaltyBonus }) {
  const displayName = doc?.name || link.alias || "(недоступный актор)";
  const img = doc?.img || "icons/svg/mystery-man.svg";
  const wCur = Number(doc?.system?.wounds?.value ?? 0);
  const wMax = Math.max(1, Number(doc?.system?.wounds?.max ?? 1));
  const crit = Number(doc?.system?.wounds?.critical ?? (wCur < 0 ? Math.abs(wCur) : 0));
  const hpPct = clamp(Math.round((Math.max(0, wCur) / wMax) * 100), 0, 100);
  const hpState = hpPct <= 25 || crit > 0 ? "is-crit" : (hpPct <= 55 ? "is-warn" : "is-ok");
  const conds = extractActiveConditions(doc);
  const roleLabel = ROLE_LABELS[link.role] || link.role;
  const canRollMinion = Boolean(doc) && canEditActor(doc);
  const isBeast = !!doc && isBeastMinion(link, doc);
  if (isBeast && exoditeInfo.beastMaster) {
    const state = exoditeInfo.beastEntries.find(e => e.uuid === link.uuid);
    if (state?.fanatic) conds.push({label:"Fanatic"});
    if (state?.suppressedCount) conds.push({label:"Подавлено · "+state.suppressedNames.join(", ")});
    const effect = key => getAutoFlag(owner,key)?.find?.(r => r.link === link.uuid && (key === "beastTraining" || r.scope === scope()));
    if (effect("beastControlled")) conds.push({label:"Контроль разума · бездействует"});
    if (effect("beastSpare")) conds.push({label:"Не добивать"});
    if (effect("beastTraining")) conds.push({label:"Обучение · "+effect("beastTraining").command});
  }
  const beastSupp = (exoditeInfo.ownerOnBattlefield && doc && isBeastMinion(link, doc))
    ? getEffectiveMinionTraits(owner, doc).suppressed
    : [];
  const savedSuppressedItems = doc ? getAutoFlag(doc, "exoditeSuppressedItems") : null;
  const hasSavedSuppressed = Array.isArray(savedSuppressedItems) && savedSuppressedItems.length > 0;
  const loy = loyaltyBonus > 0 ? effectiveMinionLoyalty(owner, doc) : null;

  return `
    <article class="wda-minion-card ${link.isMastiff ? "is-mastiff" : ""}" data-minion-uuid="${esc(link.uuid)}">
      <img class="wda-minion-avatar" src="${esc(img)}" alt="${esc(displayName)}">
      <div class="wda-minion-main">
        <div class="wda-minion-head">
          <strong class="wda-minion-name">${esc(displayName)}</strong>
          <span class="wda-role-badge ${link.isMastiff ? "is-mastiff" : ""}">${esc(roleLabel)}</span>
          ${loy ? `<span class="wda-role-badge" title="Привычка к власти (Знать): +${esc(loyaltyBonus)} к Лояльности">Лояльность ${esc(loy.total)} (+${esc(loyaltyBonus)})</span>` : ""}
          ${exoditeInfo.ownerOnBattlefield && isBeastMinion(link, doc) ? `<span class="wda-role-badge">Без Bestial/Stampede</span>` : ""}
          <label class="wda-sync-toggle" title="Синхронизировать инициативу сразу после хозяина">
            <input type="checkbox" data-wda-sync-toggle="${esc(link.uuid)}" ${link.initiativeSync ? "checked" : ""} ${!editable ? "disabled" : ""}>
            <span>Иниц.</span>
          </label>
        </div>
        <div class="wda-hp-wrap">
          <div class="wda-hp-bar">
            <div class="wda-hp-fill ${hpState}" style="width:${hpPct}%"></div>
          </div>
          <span class="wda-hp-text">Раны: <strong>${esc(wCur)} / ${esc(wMax)}</strong>${crit > 0 ? ` · <span class="wda-crit-text">Крит ${esc(crit)}</span>` : ""}</span>
        </div>
        <div class="wda-cond-badges">
          ${conds.length
            ? conds.map(c => `<span class="wda-cond-badge">${esc(c.label)}</span>`).join("")
            : `<span class="wda-muted">Без активных состояний</span>`}
        </div>
      </div>
      <div class="wda-minion-actions">
        ${isBeast && editable && canRollMinion && wornMask(owner) ? `<button type="button" class="wda-btn wda-btn-sm" data-wda-beast-mask="${esc(link.uuid)}">Маска · переброс</button>` : ""}
        ${exoditeInfo?.isExodite && beastSupp.length && canRollMinion ? `<button type="button" class="wda-btn wda-btn-sm" data-wda-exodite-suppress="${esc(link.uuid)}" title="Снять Bestial / Stampede (черта Экзодита)"><i class="fa-solid fa-paw" aria-hidden="true"></i> Снять Bestial/Stampede</button>` : ""}
        ${hasSavedSuppressed && canRollMinion ? `<button type="button" class="wda-btn wda-btn-sm" data-wda-exodite-restore="${esc(link.uuid)}" title="Восстановить ранее снятые черты Bestial / Stampede"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> Вернуть черты</button>` : ""}
        <button type="button" class="wda-btn wda-btn-sm" data-wda-minion-roll="${esc(link.uuid)}" title="Быстрый бросок атаки / Бдительности" ${!canRollMinion ? "disabled" : ""}>
          <i class="fa-solid fa-dice-d20" aria-hidden="true"></i> Бросок
        </button>
        <button type="button" class="wda-btn wda-btn-sm" data-wda-minion-target="${esc(link.uuid)}" title="Выбрать / сфокусировать токен" ${!doc ? "disabled" : ""}>
          <i class="fa-solid fa-crosshairs" aria-hidden="true"></i> Токен
        </button>
        <button type="button" class="wda-btn wda-btn-sm" data-wda-minion-sheet="${esc(link.uuid)}" title="Открыть лист актора" ${!doc ? "disabled" : ""}>
          <i class="fa-solid fa-id-card" aria-hidden="true"></i> Лист
        </button>
        <button type="button" class="wda-btn wda-btn-sm wda-btn-danger" data-wda-minion-unlink="${esc(link.uuid)}" title="Отвязать миньона" ${!editable ? "disabled" : ""}>
          <i class="fa-solid fa-link-slash" aria-hidden="true"></i>
        </button>
      </div>
    </article>`;
}

/** Собрать полную HTML-разметку окна Менеджера Миньонов и Кибермастифов. */
export function renderMinionManagerHTML({
  owner,
  editable,
  links,
  resolvedPairs,
  validation,
  exoditeInfo,
  loyaltyBonus
}) {
  const cardsHtml = resolvedPairs.length
    ? resolvedPairs.map(({ link, doc }) => renderMinionCard({
        owner, link, doc, editable, exoditeInfo, loyaltyBonus
      })).join("")
    : `<div class="wda-empty">Пока нет привязанных миньонов. Выделите токен миньона на сцене и нажмите «Привязать выделенный токен».</div>`;

  return `
    <div class="wda-shell wda-theme-arbites">
      <header class="wda-header">
        <div class="wda-title-block">
          <div class="wda-title-main">
            <i class="fa-solid fa-paw" aria-hidden="true"></i>
            <span>Тактическая Консоль Стаи</span>
            <span class="wda-actor-chip">${esc(owner.name)}</span>
          </div>
          <div class="wda-subtitle">Привязано миньонов: ${esc(links.length)}${validation.isZagonshchik ? " · Режим «Загонщик» (Option B)" : ""}${!editable ? " · только чтение" : ""}</div>
        </div>
        <div class="wda-header-actions">
          <button type="button" class="wda-btn wda-btn-accent" data-wda-link-selected ${!editable ? "disabled" : ""}>
            <i class="fa-solid fa-link" aria-hidden="true"></i> Привязать выделенный токен
          </button>
          <button type="button" class="wda-btn" data-wda-sync-init ${!editable ? "disabled" : ""}>
            <i class="fa-solid fa-stopwatch" aria-hidden="true"></i> Синхронизировать Инициативу
          </button>
        </div>
      </header>

      <div class="wda-scroll">
        ${renderHighbornBanner(loyaltyBonus)}
        ${renderExoditeBanner(exoditeInfo)}
        ${renderPackBanner(validation)}
        <section class="wda-minion-list">
          ${cardsHtml}
        </section>
      </div>

      <footer class="wda-footer">
        <span class="wda-footer-hint">Миньоны с галочкой «Иниц.» получают инициативу сразу после хозяина (−0.01).</span>
        <button type="button" class="wda-btn" data-wda-close>Закрыть</button>
      </footer>
    </div>`;
}
