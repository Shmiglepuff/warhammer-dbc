// module/apps/chargen/step-gear-dossier.mjs
// Этапы VIII–IX мастера создания: Снаряжение (стартовый комплект, Очки Снаряжения, Влияние) и итоговое Досье.

import { RACES, SUBRACES, SUBRACE_DATA } from "../../constants/races.mjs";
import { CHARACTERISTICS, APTITUDES } from "../../constants/characteristics.mjs";
import { getLegion } from "../../constants/legions.mjs";
import { AZURIANE_PATHS, PATH_GRADES } from "../../constants/aeldari-paths.mjs";
import { isAeldariBranch, effectiveAeldariBranch, getSolarFlareBrother } from "../../constants/aeldari-chargen.mjs";
import { ruTalentEntry, ruGearString } from "../../sheets/character/shared.mjs";
import { describeTalentEntry } from "../../sheets/character/talent-describe.mjs";
import { imperialFaithByKey, loyalVirtueByKey } from "../../constants/imperial-faith.mjs";
import { NAVIGATOR_MUTATION_BY_KEY } from "../../constants/navigator-houses.mjs";
import {
  SPLICE_ADAPTATION_BY_KEY, SPLICE_UNNATURAL_META, computeSpliceSummary, spliceResolvedTraits
} from "../../constants/splice-adaptations.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import { creationGearDocAllowed, effectiveGearRarity } from "../../sheets/character/creation.mjs";
import { gearNameRu } from "../../constants/gear-localization.mjs";
import { aspirationDesc } from "../../constants/aspirations.mjs";
import { isDivinationsEnabled } from "../../helpers/houserules.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  GP_KINDS, GP_QUALITY, gearPointCost, CH, ROMAN, APT_MAX, ALIGNS, walksPaths,
  truebornBonusGp
} from "./constants.mjs";
import { filterRemovedTraits } from "../../sheets/character/creation/race-legion.mjs";
import { qualityMix, gearDescriptionHTML, capFirst, radarSVG } from "./visuals.mjs";

export class CharGenGearDossierMixin {
  // ── VIII. Снаряжение ─────────────────────────────────────────────────────
  _gearTalentNames() {
    const tPlan = this._trainingPlan;
    const tPicks = this._trainingPicks?.() || {};
    const free = this._freeTalentPicksFlat?.() || [];
    const actorTals = (this.actor?.items || []).filter(i => i.type === "talent").map(i => i.name);
    return [
      ...(tPlan?.talentPlan?.fixed || []),
      ...(tPicks.talentPicks || []),
      ...free,
      ...actorTals
    ].filter(Boolean);
  }
  _gearSignature() {
    const S = this.S;
    const hasAW = this._gearTalentNames().some(t => /ancient\s+warrior|древний\s+воин/i.test(String(t)));
    return JSON.stringify([S.raceKey, S.subKey, S.align, S.ynnariPast, S.harlequinPast, S.harlequinMasque, S.archKey, hasAW]);
  }
  _invalidateGear() {
    this._preserveGearOnFirstPrepare = false;
    this._gearSignatureValue = "";
    this._gearPlan = null;
    this.S.gearPicks = [];
    this.S.gearRefs = {};
    this._invalidateTraining();
  }
  async _prepareGear() {
    const S = this.S, signature = this._gearSignature();
    if (this._preserveGearOnFirstPrepare) {
      this._preserveGearOnFirstPrepare = false;
      this._gearSignatureValue = signature;
      this._gearOptionCache = new Map();
    } else if (signature !== this._gearSignatureValue) {
      this._gearSignatureValue = signature;
      S.gearPicks = []; S.gearRefs = {};
      this._gearOptionCache = new Map();
    }
    this._gearOptionCache ||= new Map();
    const { race, past, sub, arch } = this.resolved;
    const talents = this._gearTalentNames();
    const base = {
      race, past, sub, arch,
      raceKey: S.raceKey, subKey: S.subKey, archKey: S.archKey, align: S.align,
      ynnariPast: S.ynnariPast, harlequinPast: S.harlequinPast, harlequinMasque: S.harlequinMasque,
      aeldariOrigin: { harlequinMasque: S.harlequinMasque || "" },
      isAstartes: S.raceKey === "astartes", talents
    };
    let plan = this.sheet._buildCreationGearPlan({ ...base, picks: S.gearPicks });
    const picks = plan.choiceDefs.map((options, i) => options.includes(S.gearPicks[i]) ? S.gearPicks[i] : options[0]);
    if (picks.some((value, i) => value !== S.gearPicks[i])) {
      S.gearPicks = picks;
      plan = this.sheet._buildCreationGearPlan({ ...base, picks });
    }
    this._gearPlan = plan;
    this._gearOptions = new Map();
    for (const req of plan.requests) {
      const key = `${signature}|${req.index}|${req.label}|${req.kind}|${req.qty}`;
      if (!this._gearOptionCache.has(key)) {
        this._gearOptionCache.set(key, await this.sheet._creationGearOptions(req, base));
      }
      const options = this._gearOptionCache.get(key);
      this._gearOptions.set(req.index, options);
      const allowed = new Set(options.map(option => option.value));
      S.gearRefs[req.index] = (S.gearRefs[req.index] || []).filter(ref => allowed.has(ref)).slice(0, req.qty);
    }
    for (const key of Object.keys(S.gearRefs)) {
      if (!plan.requests.some(req => String(req.index) === key)) delete S.gearRefs[key];
    }
    await this._gpPrepare();
  }
  _gearDetailOption(ref = this.S.gearDetail) {
    if (!ref) return null;
    for (const options of this._gearOptions?.values?.() || []) {
      const option = options.find(item => item.value === ref);
      if (option) return option;
    }
    return null;
  }
  _gearDetailPanel(option) {
    if (!option) return `<section class="cg-gear-description empty" data-gear-description><i class="fa-solid fa-circle-info"></i><p>Наведите курсор на предмет, чтобы прочитать его правила.</p></section>`;
    return `<section class="cg-gear-description" data-gear-description>
      <header><img src="${esc(option.img || "icons/svg/item-bag.svg")}" alt=""/><div><small>ОПИСАНИЕ ПРЕДМЕТА</small><h4>${esc(option.name)}</h4></div></header>
      <div class="cg-gear-description-body">${gearDescriptionHTML(option.description)}</div></section>`;
  }
  _showGearDetail(ref) {
    const option = this._gearDetailOption(ref);
    if (!option) return;
    this.S.gearDetail = ref;
    const host = this.element.querySelector("[data-gear-description]");
    if (host) {
      const template = document.createElement("template");
      template.innerHTML = this._gearDetailPanel(option).trim();
      host.replaceWith(template.content.firstElementChild);
    }
    for (const card of this.element.querySelectorAll(".cg-gear-option[data-gear-detail]"))
      card.classList.toggle("detail", card.dataset.gearDetail === ref);
  }

  // ── Влияние и Очки Снаряжения ───────────────────────────────────────────
  /** Стартовое Inf: бросок архетипа (Пути Аэльдари, с best-of-N для субрас) или база расы + 1d5 + происхождение + отказ от Бессмертия + Стремления. */
  _infValue() {
    const S = this.S;
    const aspInf = this._aspirationFx?.().inf || 0;
    const hwInf = Number(this._homeworldFx?.()?.infBonus) || 0;
    const bundle = this._aeldariBundle?.();
    const originInf = Number(bundle?.infBonus) || 0;
    const dropImmInf = (S.raceKey === "drukhari" && !S.subKey && S.drukhariDropImmortality) ? (Number(S.infDropRoll) || 0) : 0;
    const xpEff = Math.max(Number(S.xpStart) || 0, Number(this.actor.system.experience?.total) || 0);
    const loyalInfCap = S.align === "loyalist" && !this._noAlign()
      ? (xpEff >= 20000 ? 65 : 60)
      : Infinity;
    if (this.arch?.infRoll) {
      if (S.infArch == null) return null;
      const subInf = Number(SUBRACE_DATA[S.subKey]?.charMods?.inf) || 0;
      return Math.min(loyalInfCap, Math.max(0, Number(S.infArch) + subInf + originInf + dropImmInf + aspInf + hwInf));
    }
    return Math.min(loyalInfCap, Math.max(0, (Number(this._base().inf) || 0) + (Number(S.infBonus) || 0) + originInf + dropImmInf + aspInf + hwInf));
  }
  async _ensureInf() {
    const S = this.S;
    if (this.arch?.infRoll && S.infArch == null) {
      const bestOf = Math.max(1, Number(SUBRACE_DATA[S.subKey]?.infBestOf) || 1);
      const rolls = [];
      for (let i = 0; i < bestOf; i++) {
        const r = await new Roll(this.arch.infRoll).evaluate();
        rolls.push(r.total);
      }
      S.infArchRolls = rolls;
      S.infArch = Math.max(...rolls);
    }
    if (S.raceKey === "drukhari" && !S.subKey && S.drukhariDropImmortality && !(S.infDropRoll > 0)) {
      const r = await new Roll("3d5").evaluate();
      S.infDropRoll = r.total;
    }
  }
  _gpBudget() {
    const v = this._infValue();
    const base = v == null ? 0 : Math.floor(v / 10);
    const raceBonus = Number(RACES[this.S.raceKey]?.gpBonus) || 0;
    const subBonus = Number(SUBRACE_DATA[this.S.subKey]?.gpBonus) || 0;
    const tbBonus = truebornBonusGp(this.S.subKey);
    const originGp = Number(this._aeldariBundle?.()?.gpBonus) || 0;
    const aspGp = this._aspirationFx?.().gpMod || 0;
    return Math.max(0, base + raceBonus + subBonus + tbBonus + originGp + aspGp);
  }
  _gpSpent() { return gearPointCost(this.S.gp); }
  async _gpPrepare() {
    await this._ensureInf();
    this._gpCache ||= new Map();
    const kind = this.S.gpKind, sig = `${kind}|${this._gearSignature()}`;
    if (!this._gpCache.has(sig)) {
      const { race, past, sub, arch } = this.resolved;
      const talents = this._gearTalentNames();
      const ctx = {
        race, past, sub, arch,
        raceKey: this.S.raceKey, subKey: this.S.subKey, archKey: this.S.archKey, align: this.S.align,
        ynnariPast: this.S.ynnariPast, harlequinPast: this.S.harlequinPast, harlequinMasque: this.S.harlequinMasque,
        aeldariOrigin: { harlequinMasque: this.S.harlequinMasque || "" },
        isAstartes: this.S.raceKey === "astartes", talents
      };
      const reqKind = kind === "implants" ? "implant" : kind === "armor" ? "armor" : "gear";
      const docs = await packDocs(`warhammer-dbc.${kind}`);
      const opts = [];
      for (const doc of docs) {
        if (!creationGearDocAllowed(doc, { kind: reqKind, rarity: 4 }, ctx)) continue;
        const eff = effectiveGearRarity(doc, ctx);
        if (eff.rarity > 4) continue;
        const name = gearNameRu(doc.name);
        opts.push({ value: `${kind}|${doc.id}`, name, img: doc.img, rarity: eff.rarity, shift: eff.shift, reason: eff.reason, search: `${doc.name} ${name}`.toLocaleLowerCase("ru") });
      }
      opts.sort((a, b) => a.rarity - b.rarity || a.name.localeCompare(b.name, "ru"));
      this._gpCache.set(sig, opts);
    }
    this._gpOptions = this._gpCache.get(sig);
  }
  _gpSection() {
    const S = this.S, budget = this._gpBudget(), spent = this._gpSpent(), inf = this._infValue(), over = spent > budget;
    const aspFx = this._aspirationFx?.() || {};
    const bundle = this._aeldariBundle?.();
    const aspInf = aspFx.inf || 0, aspGp = aspFx.gpMod || 0, extraR4 = aspFx.extraGearR4 || 0;
    const hwInf = Number(this._homeworldFx?.()?.infBonus) || 0;
    const originInf = Number(bundle?.infBonus) || 0;
    const subInf = this.arch?.infRoll ? (Number(SUBRACE_DATA[S.subKey]?.charMods?.inf) || 0) : 0;
    const dropImmInf = (S.raceKey === "drukhari" && !S.subKey && S.drukhariDropImmortality) ? (Number(S.infDropRoll) || 0) : 0;
    const bestOf = Math.max(1, Number(SUBRACE_DATA[S.subKey]?.infBestOf) || 1);
    const bestOfPart = this.arch?.infRoll && bestOf > 1
      ? ` · лучший из ${bestOf}${Array.isArray(S.infArchRolls) && S.infArchRolls.length > 1 ? ` [${S.infArchRolls.join(", ")}]` : ""}`
      : "";
    const infParts = [
      this.arch?.infRoll
        ? `бросок архетипа ${this.arch.infRoll}${bestOfPart}`
        : `база расы ${Number(this._base().inf) || 0} + 1d5 (${S.infBonus})`,
      subInf ? `+ ${subInf} субраса` : "",
      originInf ? `+ ${originInf} происх.` : "",
      hwInf ? `+ ${hwInf} Родной мир` : "",
      dropImmInf ? `+ ${dropImmInf} отказ от Бессмертия (3d5)` : "",
      aspInf ? `${aspInf > 0 ? "+" : "−"} ${Math.abs(aspInf)} Стремления` : ""
    ].filter(Boolean);
    const infNote = esc(infParts.join(" "));
    const subGp = Number(SUBRACE_DATA[S.subKey]?.gpBonus) || 0;
    const tbGp = truebornBonusGp(S.subKey);
    const originGp = Number(bundle?.gpBonus) || 0;
    const gpParts = [
      subGp ? `субраса +${subGp}` : "",
      tbGp ? `Истиннорождённый (+${tbGp} ОП на R2)` : "",
      originGp ? `происхождение +${originGp}` : "",
      aspGp ? `Стремления ${aspGp > 0 ? "+" : "−"}${Math.abs(aspGp)}` : ""
    ].filter(Boolean);
    const gpModNote = gpParts.length ? ` (вкл. ${esc(gpParts.join(", "))} ОС)` : "";
    const tabs = GP_KINDS.map(([k, l, i]) => `<button type="button" class="cg-gp-tab ${k === S.gpKind ? "on" : ""}" data-gp-kind="${k}"><i class="fa-solid ${i}"></i>${l}</button>`).join("");
    const q = S.gpSearch.trim().toLocaleLowerCase("ru");
    // Без поиска — первые 120 (847 кнопок оружия тормозили этап); поиск идёт по всему списку.
    const CAP = 120, all = (this._gpOptions || []).filter(o => !q || o.search.includes(q));
    const shown = S.gpAll || q ? all : all.slice(0, CAP);
    const more = all.length - shown.length;
    const list = shown.map(o => `<button type="button" class="cg-gp-opt" data-gp-add="${esc(o.value)}">
        <img src="${esc(o.img || "icons/svg/item-bag.svg")}" alt="" loading="lazy"/><span>${esc(o.name)}</span><em class="r${Math.max(0, o.rarity)}"${o.reason ? ` data-tooltip="${esc(o.reason)}"` : ""}>R ${o.rarity}</em><i class="fa-solid fa-plus"></i></button>`).join("");
    const cart = S.gp.map((c, i) => `<li><img src="${esc(c.img || "icons/svg/item-bag.svg")}" alt=""/><span><b>${esc(c.name)}</b><small>R ${c.rarity}</small></span>
        <select data-gp-q="${i}">${Object.entries(GP_QUALITY).map(([k, l]) => `<option value="${k}" ${c.quality === k ? "selected" : ""}>${l}</option>`).join("")}</select>
        <button type="button" class="cg-raw cg-gp-del" data-gp-del="${i}" data-tooltip="Убрать"><i class="fa-solid fa-xmark"></i></button></li>`).join("");
    return `<section class="cg-sec cg-gp ${over ? "over" : ""}"><h4><i class="fa-solid fa-coins"></i>Очки Снаряжения <small>корбук, стр. 23 · Inf.b персонажа</small>
        <span class="cg-gp-meter"><b>${spent}</b> / ${budget}</span></h4>
      <div class="cg-gp-head"><span>Влияние <b>${inf ?? "—"}</b> <small>(${infNote})</small> → ОС <b>${budget}</b><small>${gpModNote}</small></span>
        <span class="cg-gp-prices">1 очко: 50 шт. R≤−1 · 10 шт. R0 · 3 шт. R1 · 1 шт. R2 · R3 — 2 · R4 — 5. Качество: +1 трём R≤1 или +2 одному R≤1 — 1; +1 предмету R2–4 — 1.</span></div>
      ${S.subKey === "primaris" ? `<div class="cg-boon ok"><h5><i class="fa-solid fa-shield-halved"></i>Примарис: снаряжение и редкость Legion (P)</h5><p>Любая стартовая броня заменена на Mk X Primaris. На старте игры редкость любого оружия со свойством <b>Legion (P)</b> снижена на 1 (не складывается с талантом <i>Ancient Warrior</i>).</p></div>` : ""}
      ${tbGp ? `<div class="cg-boon ok"><h5><i class="fa-solid fa-crown"></i>Истиннорождённый (+${tbGp} ОП на R2)</h5><p>В бюджет Очков Снаряжения включены +${subGp} ОС и +${tbGp} ОП на улучшения стартового снаряжения до редкости R2.</p></div>` : ""}
      ${extraR4 ? `<div class="cg-boon ok cg-gp-wealth"><h5><i class="fa-solid fa-gem"></i>Стремление «Богатство»</h5><p>+${extraR4} доп. снаряжение с редкостью до R4 (согласуется с ГМом отдельно сверх Очков Снаряжения).</p></div>` : ""}
      <div class="cg-gp-grid"><div class="cg-gp-shop"><div class="cg-gp-tabs">${tabs}</div>
          <label class="cg-gear-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-gp-search value="${esc(S.gpSearch)}" placeholder="Поиск по названию…" autocomplete="off"/></label>
          <div class="cg-gp-list">${list || `<div class="cg-empty"><i class="fa-solid fa-lock"></i>Ничего не найдено.</div>`}${more > 0 ? `<button type="button" class="cg-raw cg-gp-more" data-act="gp-all">Показать ещё ${more} — или уточните поиск</button>` : ""}</div></div>
        <div class="cg-gp-cart"><h5>Корзина <em>${S.gp.length}</em></h5>${cart ? `<ul>${cart}</ul>` : `<p class="cg-hint">Нажмите на предмет слева, чтобы добавить. Один предмет можно взять несколько раз.</p>`}
          ${over ? `<p class="cg-gp-warn"><i class="fa-solid fa-triangle-exclamation"></i>Превышено на ${spent - budget}: уберите предметы или понизьте качество.</p>` : ""}
          <p class="cg-hint">Руническое, Наследия и Демоническое оружие (1/2/4 очка) и обмен стартовой экипировки на 3 модификации ≤R2 — по договорённости с ГМом на листе.</p></div></div></section>`;
  }

  _gearStep() {
    const S = this.S, plan = this._gearPlan;
    if (!plan?.resolved.length && !plan?.requests.length) return `<div class="cg-col cg-gear-only-gp"><div class="cg-gear-intro"><i class="fa-solid fa-box-open"></i><div><b>Отдельной выдачи нет</b><p>Эта раса и архетип не задают стартовый комплект — но Очки Снаряжения есть у всех.</p></div></div>${this._gpSection()}</div>`;
    const kindLabel = { implant: "Импланты", chemistry: "Химия", ammo: "Боеприпасы", weaponMod: "Модификации оружия", armorMod: "Модификации брони", system: "Системы брони", melee: "Рукопашное оружие", ranged: "Стрелковое оружие", armor: "Броня", gear: "Снаряжение" };
    const qualityLabel = { poor: "Плохое качество", common: "Обычное качество", good: "Хорошее качество", best: "Лучшее качество" };
    let detailOption = this._gearDetailOption();
    if (!detailOption) {
      const selectedRefs = Object.values(S.gearRefs).flat();
      detailOption = this._gearDetailOption(selectedRefs[0]) || [...(this._gearOptions?.values?.() || [])][0]?.[0] || null;
      S.gearDetail = detailOption?.value || "";
    }
    const choices = plan.choiceDefs.map((options, i) => `<label class="cg-gear-choice"><span><i class="fa-solid fa-code-branch"></i>Вариант снаряжения ${i + 1}</span><select data-gear-choice="${i}">${options.map(option => `<option value="${esc(option)}" ${S.gearPicks[i] === option ? "selected" : ""}>${esc(capFirst(ruGearString(option)))}</option>`).join("")}</select></label>`).join("");
    const requests = plan.requests.map((req, requestIndex) => {
      const options = this._gearOptions.get(req.index) || [], selected = S.gearRefs[req.index] || [];
      const cards = options.map(option => {
        const checked = selected.includes(option.value), disabled = !checked && selected.length >= req.qty;
        return `<label class="cg-gear-option ${checked ? "on" : ""} ${disabled ? "limited" : ""} ${option.value === S.gearDetail ? "detail" : ""}" data-search="${esc(option.search)}" data-gear-detail="${esc(option.value)}">
          <input type="checkbox" data-gear-ref="${esc(option.value)}" data-req="${req.index}" ${checked ? "checked" : ""} ${disabled ? "disabled" : ""}/>
          <img src="${esc(option.img || "icons/svg/item-bag.svg")}" alt=""/><span class="cg-gear-option-text"><b>${esc(option.name)}</b><small>${esc(kindLabel[req.kind] || "Предмет")}</small></span><em>R ${option.rarity}</em><i class="fa-solid fa-check"></i></label>`;
      }).join("");
      const tierSummary = req.tierQualities
        ? req.tierQualities.map(t => `до R${t.maxR} — ${(qualityLabel[t.quality] || t.quality).toLowerCase()}`).join(" или ")
        : req.qualities ? qualityMix(req.qualities, qualityLabel) : (qualityLabel[req.quality] || req.quality);
      return `<details class="cg-gear-request" data-request="${req.index}" ${requestIndex === 0 || selected.length ? "open" : ""}>
        <summary><span class="cg-gear-request-icon"><i class="fa-solid fa-box-archive"></i></span><span><b>${esc(ruGearString(req.label))}</b><small>${esc(kindLabel[req.kind] || "Свободный выбор")} · ${esc(tierSummary)}${!req.tierQualities && req.rarity != null ? ` · редкость не выше R ${req.rarity}` : ""}</small></span><em>${selected.length} / ${req.qty}</em></summary>
        <div class="cg-gear-request-body"><label class="cg-gear-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-gear-search="${req.index}" value="${esc(S.gearSearch[req.index] || "")}" placeholder="Название на русском или английском…" autocomplete="off"/></label>
          <div class="cg-gear-options">${cards || `<div class="cg-empty"><i class="fa-solid fa-lock"></i>Нет предметов, подходящих под тип, фракцию и редкость этого выбора.</div>`}</div>
          <p class="cg-hint">Показано: ${options.length}. Можно выбрать до ${req.qty}; пустой слот не мешает завершить создание.${req.qualities ? " Качество раздаётся по порядку выбора: первые выбранные — лучшие." : ""}</p></div></details>`;
    }).join("");
    const requestIndices = new Set(plan.requests.map(req => req.index));
    const automatic = plan.resolved.filter((_, index) => !requestIndices.has(index));
    const selectedItems = plan.requests.flatMap(req => (S.gearRefs[req.index] || []).map(ref => (this._gearOptions.get(req.index) || []).find(option => option.value === ref)?.name).filter(Boolean));
    return `<div class="cg-split cg-gear-layout"><div class="cg-col">
      <div class="cg-gear-intro"><i class="fa-solid fa-shield-halved"></i><div><b>Арсенал персонажа</b><p>Выберите снаряжение здесь. Наведите курсор или нажмите на предмет — его правила появятся справа.</p></div></div>
      ${choices ? `<section class="cg-sec"><h4><i class="fa-solid fa-list-check"></i>Обязательные альтернативы</h4><div class="cg-gear-choices">${choices}</div></section>` : ""}
      ${requests ? `<section class="cg-sec"><h4><i class="fa-solid fa-boxes-stacked"></i>Свободный выбор <small>с поиском и изображениями</small></h4><div class="cg-gear-requests">${requests}</div></section>` : ""}
      ${this._gpSection()}
      </div><aside class="cg-detail cg-gear-summary" data-scroll-key="gear-summary"><div class="cg-hero"><span class="cg-medal lg" style="--mc:#d9bd7a"><span class="ring"></span><i class="fa-solid fa-box-open"></i></span><div><h3>Комплект</h3><p>${esc(this.arch?.name || this.race?.label || "Персонаж")}</p></div></div>
      ${this._gearDetailPanel(detailOption)}
      <div class="cg-kpis"><span><small>Строк выдачи</small><b>${plan.resolved.length}</b></span><span><small>Выбрано</small><b>${selectedItems.length}</b></span></div>
      <h5>Автоматическая выдача <em>${automatic.length}</em></h5><ul class="cg-gear-list">${automatic.map(item => `<li><i class="fa-solid fa-check"></i><span>${esc(capFirst(ruGearString(item)))}</span></li>`).join("") || "<li><span>Нет фиксированных предметов</span></li>"}</ul>
      ${selectedItems.length ? `<h5>Выбрано вручную <em>${selectedItems.length}</em></h5><ul class="cg-gear-list selected">${selectedItems.map(name => `<li><i class="fa-solid fa-plus"></i><span>${esc(name)}</span></li>`).join("")}</ul>` : ""}
      <p class="cg-hint">Найденные предметы будут созданы и экипированы по правилам архетипа. Нераспознанные особые записи останутся в GM-отчёте.</p></aside></div>`;
  }

  // ── IX. Досье ────────────────────────────────────────────────────────────
  /** Что ещё не заполнено — с переходом на этап. */
  _todoList() {
    const vis = this._visibleSteps();
    const rows = vis.slice(0, -1).map((i, vIdx) => [i, vIdx, this._blocker(i)]).filter(([, , b]) => b);
    if (!rows.length) return `<div class="cg-todo ok"><i class="fa-solid fa-circle-check"></i>Все этапы заполнены — можно вносить в реестр.</div>`;
    return `<div class="cg-todo"><b><i class="fa-solid fa-triangle-exclamation"></i>Осталось заполнить</b>${rows.map(([i, vIdx, b]) => `<a data-go="${i}"><span>${ROMAN[vIdx]}. ${esc(this._stepMeta(i).title)}</span><em>${esc(b)}</em><i class="fa-solid fa-arrow-right"></i></a>`).join("")}</div>`;
  }

  _dossier() {
    const S = this.S, { race, arch, sub, past } = this.resolved, tot = this._totals(), base = this._base();
    const bundle = this._aeldariBundle?.();
    const isAel = isAeldariBranch(S.raceKey);
    const eff = effectiveAeldariBranch(S.raceKey, S.ynnariPast);
    const lg = getLegion(S.legion), ch = lg?.chapters?.find(c => c.id === S.chapter);
    const spliceSum = S.raceKey === "splice" ? computeSpliceSummary(S.spliceBase, S.spliceExtras) : null;
    let raceTraits = S.raceKey === "splice"
      ? spliceResolvedTraits(race?.traits || [], { base: S.spliceBase, extras: S.spliceExtras, unnatural: S.spliceUnnatural })
      : filterRemovedTraits(race?.traits || [], sub);
    if (S.raceKey === "drukhari" && !S.subKey && S.drukhariDropImmortality) {
      raceTraits = raceTraits.filter(t => !/^The Price of Immortality/i.test(String(t?.name || "")));
    }
    const hwSel = this._homeworldSelected?.() || {};
    const hwFx = this._homeworldFx?.() || {};
    const traits = [...raceTraits, ...(past?.traits || []), ...(sub?.traits || []), ...(arch?.trait ? [arch.trait] : []), ...(arch?.extraTraits || [])];
    const originTraits = [...(bundle?.originTraits || []), ...(hwFx.traits || [])];
    const row = (k, v) => v ? `<div class="dr"><span>${k}</span><b>${esc(v)}</b></div>` : "";
    const blocked = this._firstBlocked();
    const raceXpCost = Math.max(0, Number(race?.cost) || 0);
    const raceMinXp = Math.max(raceXpCost, Number(race?.minStartXp) || 0);
    const subXpCost = Math.max(0, Number(sub?.cost) || 0);
    const totalOriginXpCost = raceXpCost + subXpCost;
    const minNeededXp = Math.max(raceMinXp, totalOriginXpCost);
    const startXpVal = Math.max(0, Number(S.xpStart) || 0);
    const xpShort = minNeededXp > 0 && startXpVal < minNeededXp;
    const shiftsSummary = this._validCharShifts()
      .map(sh => `${CHARACTERISTICS[sh.from]?.abbr || sh.from}−5 → ${CHARACTERISTICS[sh.to]?.abbr || sh.to}+5`)
      .join(", ");
    const pathsSummary = S.paths.length
      ? `${S.paths.map(p => `${S.activePathKey === p.key ? "★ " : ""}${AZURIANE_PATHS[p.key]?.label || p.key} (${PATH_GRADES[p.grade]})`).join(", ")}${!S.activePathKey ? " · Все Пути закрыты" : ""}`
      : "—";
    const heSummary = (S.raceKey === "halfEldar" && S.subKey !== "grayman")
      ? (() => {
          const mode = S.halfEldarUnnaturalMode === "one4" ? "one4" : "two2";
          const stats = (S.halfEldarUnnaturalStats || []).filter(Boolean).slice(0, mode === "one4" ? 1 : 2);
          const unnatPart = stats.length
            ? stats.map(k => `Unnatural ${CHARACTERISTICS[k]?.abbr || k.toUpperCase()} (+${mode === "one4" ? 4 : 2})`).join(", ")
            : "";
          const psyMap = { none: "не псайкер", bound: "Связанный псайкер", unbound: "Несвязанный псайкер" };
          return [unnatPart, psyMap[S.halfEldarPsyker] || "не псайкер"].filter(Boolean).join(" · ");
        })()
      : "";
    const aspFx = this._aspirationFx?.() || {};
    const divFx = this._divinationFx?.() || {};
    const divSel = this._divinationSelected?.() || {};
    const aspList = this._aspirationSelectedList?.() || [];
    const extraWMod = (aspFx.wounds || 0) + (divFx.wounds || 0) + (hwFx.wounds || 0) + (bundle?.woundsMod || 0);
    const woundsDisp = arch?.wounds && (arch.wounds + [race?.woundsMod, past?.woundsMod, extraWMod].filter(Boolean).map(n => (n > 0 ? "+" : "−") + Math.abs(n)).join(""));
    const wpB = Math.floor((tot.wp || base.wp || 0) / 10);
    const archFateBonus = ["aelAeldarii", "exExile"].includes(S.archKey) ? 1 : 0;
    const fateVal = Math.max(0, 1 + (bundle?.fateMod || 0) + (Number(sub?.fateMod) || 0) + archFateBonus);
    const aelResourceRow = S.raceKey === "drukhari"
      ? row("Очки Боли", `0 / ${wpB} (W.b · Безбожник)`)
      : S.raceKey === "ynnari"
        ? row("Мёртвое Могущество", `0 / ${wpB * 3} (W.b×3) · Судьба ${fateVal}`)
        : isAel
          ? row("Очки Судьбы", `${fateVal}${bundle?.fateMod ? ` (происх. ${bundle.fateMod > 0 ? "+" : "−"}${Math.abs(bundle.fateMod)})` : ""}`)
          : "";
    const brotherObj = S.solarFlareBrother ? getSolarFlareBrother(S.solarFlareBrother) : null;
    const aelOriginRows = isAel ? [
      bundle?.worldObj ? row("Мир-Корабль", bundle.worldObj.label) : "",
      bundle?.bandObj ? row("Корсарская группа", `${bundle.bandObj.label}${S.aelBandNoStats ? " (без статов)" : ""}${brotherObj ? ` · ${brotherObj.name}` : ""}`) : "",
      bundle?.districtObj ? row("Район Комморры", bundle.districtObj.label) : "",
      bundle?.factionObj ? row("Фракция Друкхари", `${bundle.factionObj.label}${S.drukhariFactionNoStats ? " (без статов)" : ""}`) : "",
      bundle?.masqueObj ? row("Маска Арлекинов", bundle.masqueObj.label) : "",
      bundle?.roleMaskObj ? row("Маска роли", `${bundle.roleMaskObj.name} (${bundle.roleMaskObj.rune})`) : "",
      bundle?.exoditeWorldObj ? row("Девичий Мир", S.exoditeWorldName?.trim() ? `${S.exoditeWorldName.trim()} (${bundle.exoditeWorldObj.label})` : bundle.exoditeWorldObj.label) : "",
      S.psyAwakening && (eff === "azuriane" || eff === "exodite") ? row("Пси-Пробуждение", "+2 бPR, +550 XP на психосилы") : "",
      S.raceKey === "ynnari" && S.ynnariRevenant ? row("Пробуждение Ревенанта", "PR 1 + фокус Ревенанта (ГМ)") : "",
      S.raceKey === "drukhari" && !S.subKey && S.drukhariDropImmortality ? row("Цена Бессмертия", `Отказ (+${S.infDropRoll || "3d5"} Inf)`) : "",
      bundle?.corExprs?.length ? row("Порча (происх.)", `+${bundle.corExprs.join(" + ")} Cor`) : ""
    ].filter(Boolean).join("") : "";
    return `<div class="cg-dossier">${this._todoList()}
      <div class="cg-file">
        <div class="cg-file-stripe">ADMINISTRATUM · FORMA PERSONAE · №${String(this.actor.id).slice(0, 8).toUpperCase()}</div>
        <div class="cg-file-top">
          <a class="cg-portrait" data-act="portrait" data-tooltip="Сменить портрет"><img src="${esc(S.img)}" alt=""/><span class="scan"></span><span class="frame"></span></a>
          <div class="cg-file-id">
            <label>Имя в реестре</label>
            <input type="text" class="cg-name" data-name value="${esc(S.name)}" placeholder="Имя персонажа"/>
            <div class="cg-file-rows">
              ${row("Раса", race?.label)}${row("Прошлое", past?.label)}${row("Субраса", sub?.label || (S.subKey && SUBRACES[S.subKey]))}
              ${(startXpVal > 0 || totalOriginXpCost > 0) ? row("Стартовый опыт", totalOriginXpCost > 0 ? `${startXpVal} XP (−${totalOriginXpCost} XP ${raceXpCost && subXpCost ? "раса+субраса" : raceXpCost ? "раса" : "субраса"} → ${startXpVal - totalOriginXpCost} XP)` : `${startXpVal} XP`) : ""}
              ${S.charMode === "pointbuy" ? row("Распределение", `Сборка (${this._pointBuySpent()} / ${this._pointBuyBudget()} очк.)`) : ""}
              ${shiftsSummary ? row("Смещение хар-к", shiftsSummary) : ""}
              ${S.subKey === "grayman" ? row("Серый Человек", "Связанный псайкер (PR 1) · Blur, Compel, Deja Vu, Invisibility (+1 бPR)") : ""}
              ${heSummary ? row("Наследие Полуэльдара", heSummary) : ""}
              ${race?.fateRoll ? row("Очки Судьбы", S.fateRollValue != null ? `${S.fateRollValue} (таблица ${race.fateRoll})` : `автобросок (${race.fateRoll})`) : ""}
              ${this.navigatorHouse ? row("Дом Навигатора", `${this.navigatorHouse.name}${S.navigatorMutation ? ` · ${NAVIGATOR_MUTATION_BY_KEY[S.navigatorMutation]?.name}` : ""}`) : ""}
              ${spliceSum ? row("Гено-Сплайс", [
                spliceSum.fastLearnerRating > 0 ? `Fast Learner ${spliceSum.fastLearnerRating}%` : "Fast Learner 0% (заменён)",
                `Нестабильный Геном +${spliceSum.unstableGenomeBonus}`,
                S.spliceUnnatural && SPLICE_UNNATURAL_META[S.spliceUnnatural] ? `Unnatural ${SPLICE_UNNATURAL_META[S.spliceUnnatural].abbr} (2)` : ""
              ].filter(Boolean).join(" · ")) : ""}
              ${spliceSum ? row("Адаптации", [...spliceSum.baseKeys, ...spliceSum.extraKeys].map(k => SPLICE_ADAPTATION_BY_KEY[k]?.name).filter(Boolean).join(", ")) : ""}
              ${aelOriginRows}
              ${hwSel.entry ? row("Родной мир", `${hwSel.entry.name} (${hwSel.entry.modsText})`) : ""}
              ${walksPaths(S) ? row("Пути", pathsSummary)
                : (!isAel ? row("Мировоззрение", this._noAlign() ? "Вне Империума" : ALIGNS.find(a => a.key === S.align)?.name) : "")}
              ${this._needsVirtue() ? row("Добродетель", loyalVirtueByKey(S.virtue) ? `${loyalVirtueByKey(S.virtue).label} (отражение: ${loyalVirtueByKey(S.virtue).mirror})` : "—") : ""}
              ${row("Архетип", arch?.name)}${row("Легион", lg && S.raceKey === "astartes" ? `${lg.num} ${lg.name}${ch ? ` · ${ch.name}` : ""}` : "")}
              ${this._faithEligible() ? row("Традиция Веры", `${imperialFaithByKey(S.faith)?.name || "—"}${S.patronSaint ? ` · ${S.patronSaint}` : ""}`) : ""}
              ${row("Раны", woundsDisp)}${aelResourceRow}${row("Влияние", this._infValue() != null ? `${this._infValue()} · Очки Снаряжения ${this._gpBudget()}` : arch?.infRoll)}
            </div>
          </div>
        </div>
        <div class="cg-file-grid">
          <div class="cg-file-chars">${CH.map(k => `<div><span>${CHARACTERISTICS[k].abbr}</span><b>${tot[k]}</b><small>${base[k] || 0}+${tot[k] - (base[k] || 0)}</small></div>`).join("")}</div>
          <div class="cg-radar-box">${radarSVG(base, tot, { size: 200, max: 60 })}</div>
        </div>
        ${aspList.length ? `<h5>Стремления <em>${aspList.length} / 3${S.aspirAutoApply === false ? " · справка" : ""}</em></h5>
          <div class="cg-traits">${aspList.map(x => `<span class="cg-trait" data-tooltip="${esc(aspirationDesc(x.entry, this._aspirAlign?.() || S.align))}">${esc(x.entry.name)} (${esc(x.entry.mods)})</span>`).join("")}</div>
          ${aspFx.extraGearR4 ? `<p class="cg-hint"><i class="fa-solid fa-gem"></i> Богатство: +${aspFx.extraGearR4} доп. снаряжение с редкостью до R4 (согласуется с ГМом).</p>` : ""}` : ""}
        ${this._homeworldAllowed?.() && hwSel.entry ? `<h5>Родной мир <em>${esc(hwSel.entry.modsText)}${S.homeworld?.autoApply === false ? " · справка" : ""}</em></h5>
          <div class="cg-boon ok"><b>${esc(hwSel.entry.name)} — «${esc(hwSel.entry.featureName)}»</b><p>${esc(hwSel.entry.featureText)}</p>${hwFx.friendlyLores?.length ? `<p class="cg-hint">Дружественные знания: ${esc(hwFx.friendlyLores.map(x => x.replace(/^[^:]+:/, "")).join(", "))}</p>` : ""}${hwFx.cor > 0 ? `<p class="cg-hint">Стартовая Порча: +${hwFx.cor}</p>` : (hwFx.corRoll ? `<p class="cg-hint">Стартовая Порча: +${esc(hwFx.corRoll)} (автобросок)</p>` : "")}</div>` : ""}
        ${isDivinationsEnabled() && divSel.entry ? `<h5>Предсказание <em>${S.divination?.roll ? `d100 = ${String(S.divination.roll).padStart(2, "0")}` : esc(divSel.entry.range)}${S.divination?.autoApply === false ? " · справка" : ""}</em></h5>
          <div class="cg-boon ok"><b>«${esc(divSel.entry.name)}»</b><p>${esc(divSel.entry.effectText)}</p></div>` : ""}
        <h5>Склонности <em>${(S.aptitudes || []).length} / ${APT_MAX} + Общее</em></h5>
        <div class="cg-traits"><span class="cg-trait">Общее</span>${(S.aptitudes || []).map(k => `<span class="cg-trait">${esc(APTITUDES[k] || k)}</span>`).join("")}</div>
        <h5>Будут созданы черты <em>${traits.length}</em></h5>
        <div class="cg-traits">${traits.map(t => `<span class="cg-trait" data-tooltip="${esc(t.benefit || "")}">${esc(String(t.name).split(" / ").pop())}</span>`).join("") || `<span class="cg-hint">Нет</span>`}</div>
        ${originTraits.length ? `<h5>Особенности происхождения <em>${originTraits.length}</em></h5>
          <div class="cg-traits">${originTraits.map(t => `<span class="cg-trait" data-tooltip="${esc(t.benefit || "")}">${esc(t.name)}</span>`).join("")}</div>` : ""}
        ${this._dossierTraining()}
        ${this._dossierFaith()}
        ${this._psyGrant() ? `<h5>Психосилы <em>${S.psyPicks.length} · ${this._psySpent()} / ${this._psyGrant()} XP</em></h5>
          <div class="cg-traits">${(this._psyOptions || []).filter(o => S.psyPicks.includes(o.id)).map(o => `<span class="cg-trait">${esc(o.name)}</span>`).join("") || `<span class="cg-hint">Не выбраны</span>`}</div>` : ""}
        ${this._techGrant() ? `<h5>Техночудеса <em>${(S.techPicks || []).length} · ${this._techSpent()} / ${this._techGrant()} XP</em></h5>
          <div class="cg-traits">${(this._techOptions || []).filter(o => (S.techPicks || []).includes(o.id)).map(o => `<span class="cg-trait">${esc(o.name)}</span>`).join("") || `<span class="cg-hint">Не выбраны</span>`}</div>` : ""}
        <h5>Снаряжение <em>${(this._gearPlan?.resolved.length || 0) + Object.values(S.gearRefs).reduce((sum, refs) => sum + refs.length, 0)}</em></h5>
        <p class="cg-hint">Комплект и все ручные выборы зафиксированы на этапе «Снаряжение» и будут выданы без дополнительных окон.</p>
        <p class="cg-hint">Характеристики, раны и влияние заполняются только там, где на листе пусто; недостающие черты, таланты и навыки добавятся бесплатно. Повторный запуск безопасен.</p>
        ${xpShort ? `<div class="cg-boon warn"><h5><i class="fa-solid fa-triangle-exclamation"></i>Недостаточно стартового опыта для происхождения</h5><p>${raceXpCost > 0 ? `Раса «${esc(race?.label || S.raceKey)}» стоит ${raceXpCost} XP${raceMinXp > raceXpCost ? ` (минимум кампании ${raceMinXp} XP)` : ""}. ` : ""}${subXpCost > 0 ? `Субраса «${esc(sub?.label || SUBRACES[S.subKey] || S.subKey)}» стоит ${subXpCost} XP. ` : ""}Стартовый опыт равен ${startXpVal} XP (нужно не менее ${minNeededXp} XP, остаток станет ${startXpVal - totalOriginXpCost} XP). Можно создать по решению ГМа или повысить XP на этапе «Происхождение».</p></div>` : ""}
        ${blocked >= 0 ? `<div class="cg-warn"><i class="fa-solid fa-triangle-exclamation"></i>Не заполнен этап «${esc(this._stepMeta(blocked).title)}»: ${esc(this._blocker(blocked))}. <a data-go="${blocked}">Перейти</a></div>` : ""}
        <span class="cg-stamp"><i class="cg-aquila"></i>ВНЕСЁН В РЕЕСТР</span>
      </div>
    </div>`;
  }

  /** Досье: навыки и таланты, которые выдаст создание (фиксированные + выбранные). */
  _dossierTraining() {
    const plan = this._trainingPlan;
    if (!plan) return "";
    const { skillPicks, talentPicks } = this._trainingPicks();
    const freeTalents = this._freeTalentPicksFlat?.() || [];
    const formatSkill = v => {
      let s = String(v || "");
      if (this.arch?.upgradeRacialTrades && /^Trade\s*\(/i.test(s)) {
        if (/\+10\b/.test(s)) s = s.replace(/\+10\b/, "+20");
        else if (!/\+\d+/.test(s)) s = `${s}+10`;
      }
      return this.sheet._ruSkills(s);
    };
    const hwFx = this._homeworldFx?.() || {};
    const skills = [
      ...plan.skillPlan.fixed.map(v => this.sheet._ruSkills(v)),
      ...skillPicks.map(formatSkill),
      ...(hwFx.skills || []).map(v => this.sheet._ruSkills(v))
    ];
    const rawTalents = [...plan.talentPlan.fixed, ...talentPicks, ...freeTalents, ...(hwFx.talents || [])];
    const skillChips = skills.map(v => `<span class="cg-trait">${esc(v)}</span>`).join("") || `<span class="cg-hint">Нет</span>`;
    const talChips = rawTalents.map(v => {
      const tip = describeTalentEntry(v)?.benefit || "";
      return `<span class="cg-trait"${tip ? ` data-tooltip="${esc(tip)}"` : ""}>${esc(ruTalentEntry(v))}</span>`;
    }).join("") || `<span class="cg-hint">Нет</span>`;
    return `<h5>Навыки <em>${skills.length}</em></h5><div class="cg-traits">${skillChips}</div>
      <h5>Таланты <em>${rawTalents.length}</em></h5><div class="cg-traits">${talChips}</div>`;
  }

  /** Досье: Вера — традиция, Молитвы, стартовое Чудо и стартовые Очки Веры. */
  _dossierFaith() {
    if (!this._faithEligible()) return "";
    const S = this.S;
    const hasTrad = typeof this._hasFaithTradition === "function" ? this._hasFaithTradition() : true;
    const prayers = hasTrad ? (this._cachedPrayerOptions?.() || this._faithOptions?.get("Молитва Воодушевления:all") || this._faithOptions?.get("Молитва Воодушевления") || []).filter(o => S.prayers.includes(o.id)) : [];
    const miracle = (this._cachedMiracleOptions?.() || this._faithOptions?.get("Чудо Веры:c1") || this._faithOptions?.get("Чудо Веры") || []).find(o => o.id === S.miracle);
    const hasTrueFaithArch = ["loyal06", "loyal08"].includes(S.archKey);
    const heading = hasTrad
      ? (imperialFaithByKey(S.faith)?.name || "традиция не выбрана")
      : "Кровь Святого · стартовое Чудо";
    return `<h5>Вера <em>${esc(heading)}</em></h5>
      <div class="cg-traits">${prayers.map(o => `<span class="cg-trait" data-tooltip="${esc(o.benefit)}"><i class="fa-solid fa-book-open"></i> ${esc(o.name)}</span>`).join("")}
      ${miracle ? `<span class="cg-trait" data-tooltip="${esc(miracle.benefit)}"><i class="fa-solid fa-sun"></i> ${esc(miracle.name)}</span>` : ""}</div>
      ${hasTrueFaithArch ? `<p class="cg-hint">Истинная Вера: отдельный запас 3 Очка Веры. Запас выставится полным при внесении в реестр.</p>` : (this._startingMiracle() ? `<p class="cg-hint">Кровь Святого: первое Чудо Веры I Круга выдаётся бесплатно.</p>` : "")}`;
  }
}
