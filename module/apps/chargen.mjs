// module/apps/chargen.mjs
// ════════════════════════════════════════════════════════════════════════════
//  «Реестр Империума» — фасад мастера создания персонажа (окно в корпусе когитатора).
//  Пять базовых разделов (9 этапов): Происхождение → Мировоззрение → Архетип →
//  Выучка → Вера → Характеристики → Склонности → Снаряжение → Досье.
//  Механику НЕ дублирует: применение — sheet._applyCreation(), броски наборов —
//  sheet._rollCharSet(), базы — sheet._creationCharSum().
//
//  Подмодули:
//    • chargen/constants.mjs            — таблицы этапов, очки снаряжения, подбор архетипов
//    • chargen/visuals.mjs              — радар характеристик, спарклайны, медальоны, описания
//    • chargen/state-draft.mjs          — состояние, черновик, прогрев, рандомизация, телеметрия
//    • chargen/step-origin-align.mjs    — этапы I–III (Происхождение, Мировоззрение/Пути, Архетип)
//    • chargen/step-training-powers.mjs — этапы IV–V (Выучка, Психосилы, Техночудеса, Вера)
//    • chargen/step-chars-aptitudes.mjs — этапы VI–VII (Характеристики и Склонности)
//    • chargen/step-gear-dossier.mjs    — этапы VIII–IX (Снаряжение, Очки Снаряжения, Досье)
//    • chargen/events-combo.mjs         — события DOM, drag-and-drop, фильтры, комбобокс
//    • chargen/commit.mjs               — запись в реестр через sheet._applyCreation()
// ════════════════════════════════════════════════════════════════════════════

import { captureScroll } from "../helpers/scroll-keeper.mjs";
import { ensureStyles } from "../helpers/lazy-css.mjs";
import { artFrame } from "../constants/archetype-art.mjs";
import { esc } from "../helpers/html.mjs";
import { ROMAN, STEPS, RACE_LOOK } from "./chargen/constants.mjs";
import { CharGenStateDraftMixin } from "./chargen/state-draft.mjs";
import { CharGenOriginAlignMixin } from "./chargen/step-origin-align.mjs";
import { CharGenTrainingPowersMixin } from "./chargen/step-training-powers.mjs";
import { CharGenAspirationsMixin } from "./chargen/step-aspirations.mjs";
import { CharGenCharsAptitudesMixin } from "./chargen/step-chars-aptitudes.mjs";
import { CharGenGearDossierMixin } from "./chargen/step-gear-dossier.mjs";
import { CharGenEventsComboMixin } from "./chargen/events-combo.mjs";
import { CharGenCommitMixin } from "./chargen/commit.mjs";

export {
  gearPointCost, archetypesFor,
  pointBuyCost, pointBuyStepCost, pointBuyTotalCost, pointBuyBudget,
  charShiftBudget, applyCharShifts,
  requiredPathKeys, startingPathStepsForXp,
  freeTalentPoolOptions, parseFateRollTable, evaluateFateRoll,
  truebornBonusGp, truebornUpgradeSlots, TRUEBORN_UPGRADE_SLOTS,
  WRACK_UPGRADE_GP_COST, WRACK_TRAIT_UPGRADES, SEER_PATH_KEYS, SEER_RECORD_TIERS, isNoAlignRace
} from "./chargen/constants.mjs";

const { ApplicationV2 } = foundry.applications.api;

export class CharGenApp extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-cgn"],
    window: { title: "Реестр Империума — создание персонажа", resizable: true, icon: "fa-solid fa-id-card" },
    position: { width: Math.min(1300, (globalThis.innerWidth || 1300) - 60), height: Math.min(940, (globalThis.innerHeight || 940) - 40) }
  };

  constructor(sheet, options = {}) {
    const pos = {
      width: Math.min(1320, Math.max(540, (globalThis.innerWidth || 1320) - 48)),
      height: Math.min(920, Math.max(440, (globalThis.innerHeight || 920) - 40))
    };
    super(foundry.utils.mergeObject({ id: `wh-chargen-${sheet.actor.id}`, position: pos }, options));
    this.sheet = sheet;
    this.actor = sheet.actor;
    this._resetState();
    // Черновик: мастер, закрытый на полпути, открывается там же, где его оставили.
    const at = this._loadDraft();
    if (at) ui.notifications.info(`Мастер создания: восстановлен черновик от ${new Date(at).toLocaleString("ru")}. «Начать заново» — кнопка ↺ в шапке.`);
  }

  // ── Рендер ───────────────────────────────────────────────────────────────
  async _renderHTML() {
    await ensureStyles(["chargen", "chargen-rt"]);
    const S = this.S;
    const vis = this._visibleSteps();
    if (!vis.includes(S.step)) {
      S.step = vis.find(i => i > S.step) ?? vis[vis.length - 1] ?? 0;
    }
    const visPos = Math.max(0, vis.indexOf(S.step));
    const st = this._stepMeta(S.step);
    if (["arch", "training", "aptitudes", "gear", "dossier"].includes(st.key)) {
      await this._prepareTraining();
      await this._preparePsyPowers();
      await this._prepareTechPowers();
    }
    if (["faith", "dossier"].includes(st.key) && this._faithEligible()) {
      await this._faithPrayerOptions();
      if (this._startingMiracle()) await this._faithMiracleOptions();
    }
    if (["gear", "dossier"].includes(st.key)) await this._prepareGear();
    const rail = vis.map((i, vIdx) => {
      const s = this._stepMeta(i);
      const done = vIdx < visPos && !this._blocker(i), cur = i === S.step;
      const reach = vIdx <= visPos || vis.slice(0, vIdx).every(j => !this._blocker(j));
      return `<a class="cg-step ${done ? "done" : ""} ${cur ? "cur" : ""} ${reach ? "" : "locked"}" data-go="${i}">
        <span class="num">${done ? `<i class="fa-solid fa-check"></i>` : ROMAN[vIdx]}</span>
        <span class="tx"><i class="cg-step-code">ЭТАП ${String(vIdx + 1).padStart(2, "0")}</i><b>${s.title}</b><small>${esc(this._summary(i) || s.sub)}</small></span></a>`;
    }).join("");
    const renderers = {
      origin: this._origin, align: this._align, arch: this._archStep, training: this._trainingStep,
      faith: this._faithStep, aspirations: this._aspirationsStep, chars: this._chars,
      aptitudes: this._aptitudesStep, gear: this._gearStep, dossier: this._dossier
    };
    const body = (renderers[st.key] || this._origin).call(this);
    const block = this._blocker(S.step);
    const last = visPos === vis.length - 1;
    return `<div class="cg-root" data-step="${st.key}" style="--rc:${RACE_LOOK[S.raceKey]?.c || "#9dffc9"}">
      <aside class="cg-rail">
        <div class="cg-rail-head"><i class="cg-aquila big"></i><span>РЕЕСТР<br/><small>ADMINISTRATUM · FORMA PERSONAE</small></span></div>
        <nav class="cg-steps">${rail}</nav>
        <div class="cg-rail-foot cg-id"><button type="button" class="cg-raw cg-id-pic" data-act="portrait" data-tooltip="Выбрать портрет"><img src="${esc(S.img || "icons/svg/mystery-man.svg")}" alt=""/><i class="fa-solid fa-camera"></i></button>
          <div><input type="text" class="cg-id-name" data-name value="${esc(S.name)}" placeholder="Имя персонажа" maxlength="80"/><small>${esc([this.race?.label, this.arch?.name].filter(Boolean).join(" · ") || "Новая запись реестра")}</small></div></div>
      </aside>
      <section class="cg-main">
        <header class="cg-head cg-banner" style="${artFrame(this._banner(), { w: 820, h: 128, frac: 0.62 })}">
          <span class="cg-roman">${ROMAN[visPos]}</span>
          <div><h2>${st.title}</h2><small>${st.sub}</small></div>
          <span class="cg-head-fill"></span>
          <span class="cg-tools">
            <button type="button" class="cg-raw cg-tool" data-act="random" data-tooltip="Случайный персонаж: раса, мировоззрение, архетип, раскладка — всё можно поправить"><i class="fa-solid fa-dice"></i><span>Случайно</span></button>
            <button type="button" class="cg-raw cg-tool" data-act="restart" data-tooltip="Начать заново: сбросить черновик"><i class="fa-solid fa-rotate-left"></i></button>
          </span>
          ${block ? `<span class="cg-block"><i class="fa-solid fa-triangle-exclamation"></i>${esc(block)}</span>` : `<span class="cg-ok"><i class="fa-solid fa-circle-check"></i>Этап заполнен</span>`}
        </header>
        <div class="cg-body cg-anim-in" data-scroll-key="body">${body}</div>
        <footer class="cg-foot">
          <button type="button" class="cg-raw cg-btn" data-act="prev" ${visPos === 0 ? "disabled" : ""}><i class="fa-solid fa-chevron-left"></i>Назад</button>
          <span class="cg-dots">${vis.map((i, vIdx) => `<i class="${i === S.step ? "on" : vIdx < visPos ? "done" : ""}"></i>`).join("")}</span>
          ${last
            ? `<button type="button" class="cg-raw cg-btn pri big" data-act="create" ${this._firstBlocked() >= 0 ? "disabled" : ""}><i class="fa-solid fa-stamp"></i>Внести в реестр</button>`
            : `<button type="button" class="cg-raw cg-btn pri" data-act="next" ${block ? "disabled" : ""}>Далее<i class="fa-solid fa-chevron-right"></i></button>`}
        </footer>
      </section>
      <aside class="cg-telem">${this._telemetryPanel()}</aside>
    </div>`;
  }

  _replaceHTML(result, content) {
    this._closeCombo();
    const restore = captureScroll(content);
    const active = content.contains(document.activeElement) ? document.activeElement : null;
    const focusKeys = ["skillWild", "talentWild", "skillChoice", "talentChoice", "patronSaint", "gearSearch", "gearChoice", "agroupSelect", "cult", "cultch", "archSearch", "name", "gpSearch", "upgSearch", "sgpSearch", "xpStart", "freeTalentSearch", "racialSkillSpec"];
    const focusKey = focusKeys.find(key => active?.dataset?.[key] != null);
    const focusValue = focusKey ? active.dataset[focusKey] : "";
    const selection = active && typeof active.selectionStart === "number" ? [active.selectionStart, active.selectionEnd] : null;
    const openRequests = new Set([...content.querySelectorAll("details.cg-gear-request[open]")].map(el => el.dataset.request));
    const oldStep = content.querySelector(".cg-root")?.dataset.step;
    content.innerHTML = result;
    const root = content.querySelector(".cg-root");
    if (root?.dataset.step === oldStep) root.querySelector(".cg-body")?.classList.remove("cg-anim-in");
    for (const details of content.querySelectorAll("details.cg-gear-request")) details.open = openRequests.has(details.dataset.request);
    restore();
    if (focusKey) {
      const attr = focusKey.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
      const input = content.querySelector(`[data-${attr}="${CSS.escape(focusValue)}"]`);
      input?.focus({ preventScroll: true });
      if (selection && typeof input?.setSelectionRange === "function") input.setSelectionRange(...selection);
    }
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    this._bindEvents();
  }

  async _onRender(context, options) {
    await super._onRender?.(context, options);
    this._afterRender();
  }

  _cleanupTimers() {
    this._flushDraft();
    clearTimeout(this._draftTimer);
    this._draftTimer = null;
    clearTimeout(this._gpSearchTimer);
    this._gpSearchTimer = null;
    clearTimeout(this._upgSearchTimer);
    this._upgSearchTimer = null;
    clearTimeout(this._sgpSearchTimer);
    this._sgpSearchTimer = null;
    if (this._rollRaf && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this._rollRaf);
      this._rollRaf = null;
    }
    if (this._searchRafs && typeof cancelAnimationFrame === "function") {
      for (const id of Object.values(this._searchRafs)) cancelAnimationFrame(id);
      this._searchRafs = {};
    }
    this._closeCombo();
    this._comboMenu?.remove();
    this._comboMenu = null;
  }

  _onClose(options) {
    this._cleanupTimers();
    return super._onClose?.(options);
  }

  async close(options) {
    this._cleanupTimers();
    return super.close(options);
  }
}

for (const Part of [
  CharGenStateDraftMixin,
  CharGenOriginAlignMixin,
  CharGenTrainingPowersMixin,
  CharGenAspirationsMixin,
  CharGenCharsAptitudesMixin,
  CharGenGearDossierMixin,
  CharGenEventsComboMixin,
  CharGenCommitMixin
]) {
  const descriptors = Object.getOwnPropertyDescriptors(Part.prototype);
  delete descriptors.constructor;
  Object.defineProperties(CharGenApp.prototype, descriptors);
}

export async function openCharGen(sheet) {
  await Promise.all([ensureStyles(["chargen", "chargen-rt"]), sheet?._ensureCreationMixin?.()]);
  const id = `wh-chargen-${sheet.actor.id}`;
  const open = foundry.applications.instances.get(id);
  if (open) return open.bringToFront?.() ?? open.render({ force: true });
  return new CharGenApp(sheet).render({ force: true });
}
