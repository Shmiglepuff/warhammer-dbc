// module/apps/chargen/state-draft.mjs
// Состояние мастера создания, навигация по этапам, телеметрия и фасад подмодулей черновика/рандомайзера.

import { RACES } from "../../constants/races.mjs";
import { ARCHETYPES } from "../../constants/archetypes.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { nlOrigin, archAllowed, NL_LEGION } from "../../nightlords/chargen.mjs";
import { resolveHitScan } from "../../ui/cogitator-terminal.mjs";
import { navigatorHouseByKey } from "../../constants/navigator-houses.mjs";
import { resolveHomeworldEffects } from "../../constants/homeworlds.mjs";
import { isDivinationsEnabled, isHomeworldsEnabled } from "../../helpers/houserules.mjs";
import { esc } from "../../helpers/html.mjs";
import { spliceResolvedTraits } from "../../constants/splice-adaptations.mjs";
import { isAeldariBranch } from "../../constants/aeldari-chargen.mjs";
import { isNecronRace, computeNecronOriginBundle } from "../../constants/necrons/chargen.mjs";
import {
  CH, APT_MAX, STEPS, ALIGNS,
  isNoAlignRace, archetypesFor, walksPaths, startingPathStepsForXp
} from "./constants.mjs";
import { filterRemovedTraits } from "../../sheets/character/creation/race-legion.mjs";
import { sysPath } from "./visuals.mjs";
import {
  EMPTY_HW_FX, computeAeldariBundleForState, computeStepBlocker, computeStepSummary
} from "./choice-helpers.mjs";
import { CharGenDraftStorageMixin } from "./draft-storage.mjs";
import { CharGenRandomizerMixin } from "./randomizer.mjs";

export class CharGenStateDraftMixin {
  /** Проверка формата строк бросков характеристик в черновике (`[vals]` или `{ vals, sum }`). */
  _hasValidDraftSets(sets) {
    return Array.isArray(sets) && sets.length > 0 && sets.every(row => Array.isArray(row) || Array.isArray(row?.vals));
  }

  /** Единый расчёт происхождений, выборов характеристик и бонусов Аэльдари для мастера. */
  _aeldariBundle() {
    return computeAeldariBundleForState(this.S, this.resolved);
  }

  /** Единый расчёт 4 слоёв Некрона (Liber Aeternum). */
  _necronBundle() {
    return isNecronRace(this.S.raceKey) ? computeNecronOriginBundle({ ...this.S, startingXp: this.S.xpStart, pointBuyMode: this.S.charMode === "pointbuy" }, { arch: this.arch }) : null;
  }

  /** Заголовок этапа: динамический заголовок и иконка этапа II для всех 5 ветвей Аэльдари. */
  _stepMeta(i) {
    const key = STEPS[i]?.key;
    if (key === "align") {
      const S = this.S;
      if (isAeldariBranch(S.raceKey)) {
        const eff = S.raceKey === "ynnari" ? S.ynnariPast : S.raceKey;
        const AEL_META = {
          azuriane:  { title: "Мир и Пути",  label: "Мир и Пути",  icon: "fa-route",         sub: S.raceKey === "ynnari" ? "Наследие Мира-Корабля, корсары и Пути Иннари" : "Мир-Корабль, корсарская группа и Пути Азуриан" },
          drukhari:  { title: "Комморра",    label: "Комморра",    icon: "fa-skull",         sub: S.raceKey === "ynnari" ? "Наследие Комморры — Район и Фракция Иннари" : "Район Комморага, Кабал / Культ / Ковен и корсары" },
          harlequin: { title: "Маска",       label: "Маска",       icon: "fa-masks-theater", sub: S.raceKey === "ynnari" ? "Наследие Труппы — Маска и Роль Иннари" : "Роль в Труппе (Мириада Масок) и Маска Арлекинов" },
          exodite:   { title: "Девичий Мир", label: "Девичий Мир", icon: "fa-dragon",        sub: S.raceKey === "ynnari" ? "Наследие Девичьего Мира Иннари" : "Девичий Мир, Дух Мира и корсарская группа" }
        };
        const m = AEL_META[eff] || { title: "Происхождение", label: "Происхождение", icon: "fa-ghost", sub: "Происхождение Иннари" };
        return { ...STEPS[i], ...m };
      }
      if (isNecronRace(S.raceKey)) {
        return { ...STEPS[i], title: "Династия", label: "Династия", icon: "fa-ankh", sub: "Династия (15), Аномалия оболочки и Отголосок плоти (Liber Aeternum)" };
      }
      if (walksPaths(S)) return { ...STEPS[i], title: "Пути", label: "Пути", icon: "fa-route", sub: "С каких Путей начинается жизнь" };
      if (this._noAlign()) {
        if (this._homeworldAllowed()) {
          return { ...STEPS[i], title: "Родной мир", label: "Родной мир", icon: "fa-globe", sub: "Вне Империума · Родной мир (26 миров)" };
        }
        return { ...STEPS[i], sub: "Вне войны Империума и Хаоса" };
      }
      if (this._homeworldAllowed()) {
        return { ...STEPS[i], sub: `${STEPS[i].sub} · Родной мир` };
      }
    }
    if (key === "aspirations") {
      const divOn = isDivinationsEnabled();
      if (isAeldariBranch(this.S.raceKey) || isNecronRace(this.S.raceKey)) {
        const who = isNecronRace(this.S.raceKey) ? "Некронов (принципы заданы на этапе «Династия»)" : "Аэльдари";
        const sub = this.S.aelAspirationsEnabled
          ? (divOn ? "Опциональные Стремления (Корбук) и Предсказание" : "Опциональные Стремления (нейтральные таблицы Корбука)")
          : (divOn ? `Опционально для ${who} · Предсказание d100` : `Опционально для ${who}`);
        return { ...STEPS[i], sub };
      }
      if (!this._aspirationsAllowed()) {
        return {
          ...STEPS[i],
          title: divOn ? "Предсказание" : "Стремления",
          sub: divOn ? "Предсказание d100 · Кустодии без Стремлений" : "Кустодии не выбирают Стремления"
        };
      }
      const sub = this.S.align === "loyalist"
        ? (divOn ? "Гордость, Мотивация, Слабость и Предсказание" : "Гордость, Мотивация Империума и Слабость")
        : (divOn ? "Гордость, Мотивация, Позор и Предсказание" : "Гордость, Мотивация и Позор");
      return { ...STEPS[i], sub };
    }
    return STEPS[i];
  }

  /** Liber Noctis: кровь VIII / культура VIII (Приёмные Сыны, гл. III). */
  _nlState() {
    const S = this.S;
    if (S.raceKey !== "astartes") return { blood: false, culture: false, cloaked: false };
    const blood = S.legion === NL_LEGION, culture = (S.cultLegion || S.legion) === NL_LEGION;
    return { blood, culture, cloaked: culture && !blood, any: blood || culture };
  }

  _nlRevalidate() {
    const S = this.S, st = this._nlState(), o = nlOrigin(S.nlOrigin);
    if (!st.any || (o && o.cloaked !== st.cloaked)) S.nlOrigin = "";
    if (this.arch?.legion && !archAllowed(this.arch, S.legion, S.cultLegion)) S.archKey = "";
  }

  _noAlign() { return isNoAlignRace(this.S.raceKey); }

  _homeworldAllowed() {
    return isHomeworldsEnabled() && !isAeldariBranch(this.S.raceKey) && !isNecronRace(this.S.raceKey);
  }

  _homeworldSelected() {
    if (!this._homeworldAllowed() || !this.S.homeworld?.key) return EMPTY_HW_FX;
    return resolveHomeworldEffects(this.S.homeworld);
  }

  _homeworldFx() {
    if (!this._homeworldAllowed() || !this.S.homeworld?.key || this.S.homeworld.autoApply === false) return EMPTY_HW_FX;
    return resolveHomeworldEffects(this.S.homeworld);
  }

  _homeworldResearchInfo() {
    const S = this.S;
    const hasFinalInt = S.charMode === "pointbuy" || S.assign?.int != null;
    const estInt = hasFinalInt
      ? (Number(this._totals?.().int) || 20)
      : ((Number(this._base?.().int) || 25) + 11);
    const intBonus = Math.max(1, Math.floor(estInt / 10));
    const maxPicks = Math.max(2, intBonus * 2);
    return { estInt, intBonus, maxPicks, hasFinalInt };
  }

  _pathStepBudget() { return startingPathStepsForXp(this.S.xpStart); }

  _archList() {
    const list = archetypesFor(this.S.raceKey, this.S.subKey);
    if (this._noAlign()) return list;
    const isHalfEldar = this.S.raceKey === "halfEldar";
    return list.filter(([key, a]) => {
      if (this.S.align === "loyalist") {
        if (isHalfEldar && key.startsWith("ael")) return true;
        if (!key.startsWith("loyal") && key !== "skitarii" && key !== "assassin" && !a?.allowLoyalist) return false;
        if (key === "loyal24" && this.S.cultLegion !== "GK" && this.S.legion !== "GK") return false;
      } else {
        if (key.startsWith("loyal")) return false;
        if (isHalfEldar && this.S.align === "heretic" && key.startsWith("ael")) return false;
      }
      return this.S.raceKey !== "astartes" || archAllowed(a, this.S.legion, this.S.cultLegion);
    });
  }

  _needsVirtue() { return this.S.align === "loyalist" && !this._noAlign() && !walksPaths(this.S); }
  _pastKey() { return this.S.raceKey === "ynnari" ? this.S.ynnariPast : this.S.raceKey === "harlequin" ? this.S.harlequinPast : ""; }

  get race() { return RACES[this.S.raceKey]; }
  get arch() { return ARCHETYPES[this.S.archKey] || null; }
  get navigatorHouse() { return this.S.subKey === "navigator" ? navigatorHouseByKey(this.S.navigatorHouse) : null; }
  get resolved() {
    const S = this.S;
    return this.sheet._resolveCreation({ raceKey: S.raceKey, subraceKey: S.subKey, archKey: S.archKey, ynnariPast: S.ynnariPast, harlequinPast: S.harlequinPast });
  }

  _blocker(step) { return computeStepBlocker(this, step); }
  _summary(step) { return computeStepSummary(this, step); }

  _visibleSteps() {
    const vis = [];
    for (let i = 0; i < STEPS.length; i++) {
      const k = STEPS[i].key;
      if (k === "faith" && !this._faithEligible()) continue;
      if (k === "align" && !isAeldariBranch(this.S.raceKey) && !isNecronRace(this.S.raceKey) && this._noAlign() && !walksPaths(this.S) && !this._homeworldAllowed()) continue;
      if (k === "arch" && !this._archList().length && this.S.raceKey !== "astartes") continue;
      vis.push(i);
    }
    return vis;
  }

  _stepDir(delta) {
    const vis = this._visibleSteps();
    const pos = vis.indexOf(this.S.step);
    if (pos < 0) return vis[0] ?? 0;
    return vis[Math.max(0, Math.min(vis.length - 1, pos + delta))] ?? this.S.step;
  }

  _firstBlocked() {
    for (const i of this._visibleSteps().slice(0, -1)) if (this._blocker(i)) return i;
    return -1;
  }

  _dossierStepTitle(i) { return this._stepMeta(i).title; }

  _dropUnavailableArch() {
    if (!this._archList().some(([k]) => k === this.S.archKey)) {
      const had = Boolean(this.S.archKey);
      this.S.archKey = ""; this.S.archGroup = "";
      this.S.archCharPicks = {};
      this.S.archCorRollVal = 0; this.S.archCorRollDice = [];
      if (had) {
        this.S.loyAffil = "";
        if (this._hasFaithTradition?.() === false) {
          this.S.faith = ""; this.S.patronSaint = ""; this.S.prayers = []; this.S.faithDetail = null;
        }
        if (!this._startingMiracle?.()) this.S.miracle = "";
        this._invalidateGear?.();
      }
    }
  }

  _go(i) {
    const vis = this._visibleSteps();
    if (!vis.includes(i)) {
      i = i >= this.S.step ? (vis.find(v => v >= i) ?? vis[vis.length - 1]) : ([...vis].reverse().find(v => v <= i) ?? vis[0]);
    }
    i = Math.max(0, Math.min(STEPS.length - 1, i));
    if (i > this.S.step) {
      for (const j of vis) {
        if (j < this.S.step) continue;
        if (j >= i) break;
        if (this._blocker(j)) { i = j; break; }
      }
    }
    if (i !== this.S.step) this.element?.querySelector(".cg-root")?.classList.add("cg-busy");
    this.S.step = i; this.render();
  }

  /** Правая закреплённая панель живой телеметрии субъекта и шифра Таро. */
  _telemetryPanel() {
    const S = this.S, { race, arch, sub, past } = this.resolved;
    const bundle = this._aeldariBundle();
    const necBundle = this._necronBundle();
    const base = this._base(), tot = this._totals(), assigned = this._assignedCount();
    const removedSet = new Set((bundle?.removesTraits || []).map(x => String(x || "").toLowerCase()));
    const stripImmort = Boolean(S.drukhariDropImmortality);
    const keepTrait = (t) => {
      const s = String(t || "").toLowerCase();
      if (!s) return false;
      if (stripImmort && (s.includes("price of immortality") || s.includes("цена бессмертия"))) return false;
      for (const rm of removedSet) if (rm && s.includes(rm)) return false;
      return true;
    };
    const raceTraitsCount = S.raceKey === "splice"
      ? spliceResolvedTraits(race?.traits || [], { base: S.spliceBase, extras: S.spliceExtras, unnatural: S.spliceUnnatural }).length
      : filterRemovedTraits(race?.traits || [], sub).filter(keepTrait).length;
    const pastTraitsRaw = past?.traits || [];
    const pastTraitsFiltered = ((S.raceKey === "ynnari" || S.raceKey === "harlequin") && this._pastKey() === "drukhari")
      ? pastTraitsRaw.filter(t => !/through\s+the\s+pain|godless|сквозь\s+боль|безбожн/i.test(String(t || "")))
      : pastTraitsRaw;
    const pastTraitsCount = pastTraitsFiltered.filter(keepTrait).length;
    const hwFx = this._homeworldFx();
    const traitsCount = raceTraitsCount + pastTraitsCount + (sub?.traits?.length || 0) + (arch?.trait ? 1 : 0) + (arch?.extraTraits?.length || 0) + (bundle?.originTraits?.length || 0) + (necBundle?.originTraits?.length || 0) + (hwFx?.traits?.length || 0);
    const skillCount = this._trainingPlan
      ? this._trainingPlan.skillPlan.fixed.length + this._trainingPlan.skillPlan.choices.length
      : [race?.skills, past?.skills, sub?.skills, arch?.skills, ...(necBundle?.originSkills || [])].filter(Boolean).join(",").split(",").filter(x => x.trim()).length;
    const gpBudget = this._gpBudget(), gpSpent = this._gpSpent(), gpLeft = gpBudget - gpSpent;
    const inf = this._infValue();
    const AEL_PILL = { azuriane: "Азуриане", drukhari: "Комморра", ynnari: "Иннари", harlequin: "Труппа Цегораха", exodite: "Девичий Мир" };
    const alignName = isNecronRace(S.raceKey)
      ? (necBundle?.dynasty?.name || "Некрон")
      : isAeldariBranch(S.raceKey)
        ? (AEL_PILL[S.raceKey] || "Аэльдари")
        : (this._noAlign() ? "Вне Империума" : (ALIGNS.find(a => a.key === S.align)?.name || "Лоялист"));
    const tarot = S.tarot;
    const pastKey = this._pastKey();
    const scan = resolveHitScan({
      system: {
        race: S.raceKey, subrace: S.subKey, alignment: S.align,
        patronGod: this.actor?.system?.patronGod || "undivided",
        bodyType: this.actor?.system?.bodyType || "male",
        geneSeed: { legion: S.legion, chapter: S.chapter, cultureLegion: S.cultLegion, cultureChapter: S.cultChapter },
        archetype: arch?.name || "",
        isPsyker: Boolean(arch?.isPsyker || S.subKey === "grayman" || (S.raceKey === "halfEldar" && S.subKey !== "grayman" && S.halfEldarPsyker && S.halfEldarPsyker !== "none") || S.ynnariRevenant || S.psyAwakening || ["azuriane", "exodite"].includes(S.raceKey) || ["azuriane", "exodite"].includes(pastKey) || S.psyPicks?.length),
        isTechpriest: Boolean(arch?.race === "mechanicus" || S.techPicks?.length)
      }
    }, { uid: `cg-${this.actor?.id || "draft"}`, previewMode: true, compact: true });
    const statsHtml = CH.map(k => {
      const isSet = S.charMode === "pointbuy" || S.assign[k] != null;
      const val = isSet ? tot[k] : (base[k] || 0);
      return `<div class="cgt-st ${isSet ? "is-set" : ""}" data-tooltip="${esc(CHARACTERISTICS[k].label)}: ${val} (бонус ${Math.floor(val / 10)})">
        <span>${CHARACTERISTICS[k].abbr}</span><b>${val || "—"}</b><em>+${Math.floor(val / 10)}</em></div>`;
    }).join("");
    return `
      <div class="cgt-head"><span>ТЕЛЕМЕТРИЯ СУБЪЕКТА</span><i class="cgt-dot"></i></div>
      <div class="cgt-id">
        <b>${esc(S.name || "Без имени")}</b>
        <small>${esc([race?.label, arch?.name].filter(Boolean).join(" · ") || "Ожидание сборки")}</small>
        <span class="cgt-align-pill">${esc(alignName)}</span>
      </div>
      <div class="cgt-scan" data-scan-race="${esc(S.raceKey)}" data-tooltip="Живой голографический био-скан: ${esc(scan.label)}">
        <img class="cgt-scan-wire" src="${foundry.utils.getRoute(scan.src)}" alt="${esc(scan.label)}" loading="lazy"/>
        <span class="cgt-scan-code">${esc(scan.code)}</span>
      </div>
      <div class="cgt-sec">
        <div class="cgt-k"><span>ХАРАКТЕРИСТИКИ</span><em>${assigned}/9</em></div>
        <div class="cgt-grid">${statsHtml}</div>
      </div>
      <div class="cgt-sec cgt-metrics">
        <div><span>Навыки</span><b>${skillCount}</b></div>
        <div><span>Черты</span><b>${traitsCount}</b></div>
        <div><span>Склонности</span><b>${(S.aptitudes || []).length}/${APT_MAX}</b></div>
        <div><span>Влияние</span><b>${inf ?? "—"}</b></div>
        <div class="${gpLeft < 0 ? "is-bad" : ""}"><span>Очки Снар.</span><b>${gpLeft}/${gpBudget}</b></div>
        <div><span>Раны</span><b>${esc(arch?.wounds || "—")}</b></div>
      </div>
      <div class="cgt-sec cgt-tarot-wrap">
        <div class="cgt-k"><span>ТАРО ИМПЕРАТОРА</span><em>${tarot ? tarot.code : "ШИФР"}</em></div>
        <button type="button" class="cg-raw cgt-tarot-card ${tarot ? "is-decoded" : ""}" data-act="tarot-flip" data-tooltip="${tarot ? "Нажмите для повторной дешифровки Таро и броска Влияния (1d5)" : "Перевернуть карту Имперского Таро и расшифровать знамение судьбы"}">
          <span class="cgt-tarot-inner">
            <span class="cgt-tarot-back">
              <img src="${sysPath("cogitator/tarot-back.webp")}" alt="" loading="lazy"/>
              <span class="cgt-tarot-cta">ДЕШИФРОВАТЬ</span>
            </span>
            <span class="cgt-tarot-front">
              <img class="cgt-tarot-cipher" src="${sysPath("cogitator/tarot-cipher.svg")}" alt="" aria-hidden="true"/>
              <span class="cgt-tf-num">${tarot?.num || "I"}</span>
              <b>${esc(tarot?.name || "Аркан Судьбы")}</b>
              <p>${esc(tarot?.omen || "")}</p>
              <small>Влияние +${S.infBonus} · клик = переброс</small>
            </span>
          </span>
        </button>
      </div>`;
  }
}

for (const Part of [CharGenDraftStorageMixin, CharGenRandomizerMixin]) {
  const descriptors = Object.getOwnPropertyDescriptors(Part.prototype);
  delete descriptors.constructor;
  Object.defineProperties(CharGenStateDraftMixin.prototype, descriptors);
}
