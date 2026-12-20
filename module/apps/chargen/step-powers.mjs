// module/apps/chargen/step-powers.mjs
// Стартовые резервы XP на Психосилы и Техночудеса в мастере создания персонажа.

import { displayName } from "../../sheets/character/shared.mjs";
import { PSY_DISCIPLINES } from "../../constants/disciplines.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import { TECH_DISCIPLINE_LABELS, techPowerXpCost } from "../../constants/tech-powers-library.mjs";
import { esc } from "../../helpers/html.mjs";
import { isAeldariBranch, effectiveAeldariBranch, getAllowedAeldariPsyDisciplines } from "../../constants/aeldari-chargen.mjs";
import { walksPaths, SEER_PATH_KEYS } from "./constants.mjs";

export class CharGenPowersMixin {
  /** Отдельный стартовый резерв XP на психосилы (архетип + Пси-Пробуждение Аэльдари). */
  _psyGrant() {
    const plan = this._trainingPlan;
    const eff = effectiveAeldariBranch(this.S.raceKey, this.S.ynnariPast);
    const awakeningBonus = (this.S.psyAwakening && (eff === "azuriane" || eff === "exodite")) ? 550 : 0;
    let archGrant = 0;
    if (plan) {
      const text = [...plan.talentPlan.special, ...plan.talentNotes].join(" ");
      const direct = text.match(/(\d[\d\s]*)\s*(?:xp|хр|опыта)\s+на\s+психосил/i);
      if (direct) archGrant = Number(direct[1].replace(/\s/g, "")) || 0;
      else if (/психосил/i.test(text)) {
        const match = text.match(/(\d[\d\s]*)\s*(?:xp|хр|опыта)/i);
        archGrant = match ? Number(match[1].replace(/\s/g, "")) || 0 : 0;
      }
    }
    const seerPathBonus = ((walksPaths(this.S) && (this.S.paths || []).some(p => SEER_PATH_KEYS.has(p?.key)))
      || (!walksPaths(this.S) && this.S.archKey === "aelVeavarath")) ? 250 : 0;
    return archGrant + awakeningBonus + seerPathBonus;
  }

  /** Ограничение дисциплин, указанное в скобках после «на Психосилы (...)», если это строгий список, а не минимальная квота. */
  _psyDisciplineLimit() {
    const plan = this._trainingPlan;
    if (!plan) return null;
    const text = [...plan.talentPlan.special, ...plan.talentNotes].join(" ");
    const m = text.match(/психосил[а-я]*\s*\(([^)]+)\)/i);
    if (!m) return null;
    const raw = m[1].toLocaleLowerCase("ru");
    // «не менее 500 xp в Телепатию или Астропатию» — минимальная квота, а не запрет остальных дисциплин.
    if (/не\s+менее|минимум/i.test(raw)) return null;
    const allowedDiscs = [];
    const allowedSubtypes = [];
    for (const [key, meta] of Object.entries(PSY_DISCIPLINES)) {
      const lbl = String(meta?.label || "").toLocaleLowerCase("ru");
      if ((lbl && raw.includes(lbl)) || raw.includes(key.toLowerCase())) allowedDiscs.push(key);
      for (const st of (meta?.subtypes || [])) {
        const stLow = String(st || "").toLocaleLowerCase("ru");
        if (stLow && raw.includes(stLow)) allowedSubtypes.push(stLow);
      }
    }
    if (!allowedDiscs.length && !allowedSubtypes.length) return null;
    return { disciplines: new Set(allowedDiscs), subtypes: new Set(allowedSubtypes) };
  }

  /** Подсказка по минимальной квоте или рекомендованным школам из скобок после «на Психосилы (...)». */
  _psyQuotaHint() {
    const plan = this._trainingPlan;
    if (!plan) return "";
    const text = [...plan.talentPlan.special, ...plan.talentNotes].join(" ");
    const m = text.match(/психосил[а-я]*\s*\(([^)]+)\)/i);
    return m ? m[1].trim() : "";
  }

  _startingPsyRating() {
    const S = this.S;
    const { race, past, sub, arch } = this.resolved;
    const raw = [race?.talents, past?.talents, sub?.talents, arch?.talents, arch?.trait?.benefit].flat().filter(Boolean).join(" ");
    let fromTalents = 0;
    for (const match of raw.matchAll(/Psy Rating\s*\(\s*[×xх+]\s*(\d+)\s*\)/gi)) fromTalents = Math.max(fromTalents, Number(match[1]) || 0);
    if (isAeldariBranch(S.raceKey)) {
      for (const match of raw.matchAll(/\bPR\s*(\d+)/gi)) fromTalents = Math.max(fromTalents, Number(match[1]) || 0);
    }
    const subBase = (sub?.isPsyker || S.subKey === "grayman") ? (Number(sub?.psyRating) || 1) : 0;
    let rating = Math.max(Number(this.actor.system.psyker?.rating) || 0, subBase + fromTalents);
    const bundle = this._aeldariBundle?.();
    if (bundle?.prBonus) rating += Number(bundle.prBonus) || 0;
    const eff = effectiveAeldariBranch(S.raceKey, S.ynnariPast);
    if (S.psyAwakening && (eff === "azuriane" || eff === "exodite")) rating += 2;
    if (S.raceKey === "ynnari" && S.ynnariRevenant) rating = Math.max(rating, 1);
    const hasSeerPath = (walksPaths(S) && (S.paths || []).some(p => SEER_PATH_KEYS.has(p?.key)))
      || (!walksPaths(S) && S.archKey === "aelVeavarath");
    if (hasSeerPath) rating = Math.max(rating, 1);
    return rating;
  }

  async _preparePsyPowers() {
    const budget = this._psyGrant(), pr = this._startingPsyRating();
    if (!budget) {
      this._psyOptions = [];
      this._psyStrictFallback = false;
      this.S.psyPicks = [];
      return;
    }
    const pack = game.packs.get("warhammer-dbc.psychic-powers");
    if (!pack) { this._psyOptions = []; return; }
    this._psyPowerLibrary ||= await packDocs(pack.collection);
    const aeldariBranch = isAeldariBranch(this.S.raceKey);
    const halfEldarAeldari = this.S.raceKey === "halfEldar"
      && (/азуриан|azuriane|аэльдари/i.test(String(this.arch?.group || "")) || String(this.S.archKey || "").startsWith("ael"));
    const useAeldariPsy = aeldariBranch || halfEldarAeldari;
    const allowedAeldariDiscs = useAeldariPsy
      ? new Set(getAllowedAeldariPsyDisciplines(aeldariBranch ? this.S.raceKey : "azuriane", this.S.ynnariPast))
      : null;
    const discLimit = this._psyDisciplineLimit();
    const baseCandidates = this._psyPowerLibrary.filter(doc => {
      if (doc.type !== "psychicPower") return false;
      const cost = Number(doc.system.cost) || 0, required = Number(doc.system.prRequired) || 0;
      return cost > 0 && cost <= budget && required <= pr;
    });
    const matchesStandardPool = (doc) => {
      const disc = doc.system.discipline;
      const group = PSY_DISCIPLINES[disc]?.group || "";
      if (useAeldariPsy) {
        if (group === "Фундаментальные") return true;
        const subLow = String(doc.system.subtype || "").toLocaleLowerCase("ru");
        if (disc === "thaumaturgy") return subLow !== "астропатия";
        if (disc === "sorcery") return true;
        if (disc === "highSorcery") {
          return walksPaths(this.S) && (this.S.paths || []).some(p => SEER_PATH_KEYS.has(p?.key) && p?.grade === "lost");
        }
        if (group === "Редкие") return disc !== "librarium" && disc !== "bloodMagic";
        if (group === "Аэльдари") return allowedAeldariDiscs.has(disc);
        return false;
      }
      if (this.S.align === "loyalist") {
        const sub = String(doc.system.subtype || "");
        const isRadical = this.S.loyMindset === "radical";
        if (group === "Фундаментальные") return true;
        if (disc === "thaumaturgy") return true;
        if (disc === "daemonology") return isRadical || !/пагубн/i.test(sub);
        if (isRadical && disc === "sorcery") return true;
        if (this.S.raceKey === "astartes" && (disc === "librarium" || disc === "toadAstartes")) return true;
        if (/инквиз|аколит/i.test(this.arch?.name || "") && disc === "toadInquisition") return true;
        return false;
      }
      return !["Аэльдари", "Жабья Книга", "Книга Трона"].includes(group);
    };
    const strictMatches = discLimit
      ? baseCandidates.filter(doc => {
        const subLow = String(doc.system.subtype || "").toLocaleLowerCase("ru");
        const hitDisc = discLimit.disciplines.size > 0 && discLimit.disciplines.has(doc.system.discipline);
        const hitSub = discLimit.subtypes.size > 0 && discLimit.subtypes.has(subLow);
        return hitDisc || hitSub;
      })
      : null;
    // Если строгий фильтр подтипа дал 0 доступных сил при стартовом PR (напр. Серый Рыцарь PR 1 при «Доминус и Санктик» PR 6+),
    // открываем стандартный пул дисциплин, чтобы не терять стартовый резерв XP.
    this._psyStrictFallback = Boolean(strictMatches && strictMatches.length === 0);
    const filteredDocs = (strictMatches && strictMatches.length > 0)
      ? strictMatches
      : baseCandidates.filter(matchesStandardPool);
    this._psyOptions = filteredDocs.map(doc => {
      const name = displayName(doc.name), discipline = PSY_DISCIPLINES[doc.system.discipline]?.label || doc.system.discipline || "Без дисциплины";
      return {
        id: doc.id, name, cost: Number(doc.system.cost), pr: Number(doc.system.prRequired) || 0,
        discipline, subtype: doc.system.subtype || "Общие", effect: doc.system.effect || doc.system.description || "",
        search: `${doc.name} ${name} ${discipline} ${doc.system.subtype || ""}`.toLocaleLowerCase("ru")
      };
    }).sort((a, b) => a.discipline.localeCompare(b.discipline, "ru") || a.name.localeCompare(b.name, "ru"));
    const available = new Set(this._psyOptions.map(option => option.id));
    this.S.psyPicks = (this.S.psyPicks || []).filter(id => available.has(id));
  }

  _psySpent() {
    const picks = this.S.psyPicks || [];
    return (this._psyOptions || []).filter(option => picks.includes(option.id)).reduce((sum, option) => sum + option.cost, 0);
  }

  _psyPowerStep() {
    const S = this.S;
    const budget = this._psyGrant();
    const eff = effectiveAeldariBranch(S.raceKey, S.ynnariPast);
    const bundle = this._aeldariBundle?.();
    const aelNotes = [];
    if (S.psyAwakening && (eff === "azuriane" || eff === "exodite")) {
      aelNotes.push("Пси-Пробуждение (M41–M42): +2 бPR сверх лимита и +550 XP к резерву психосил.");
    }
    if (S.raceKey === "ynnari" && S.ynnariRevenant) {
      aelNotes.push("Пробуждение Ревенанта (по решению ГМ): PR 1 и фокус дисциплины Ревенанта.");
    }
    if (bundle?.prBonus) {
      aelNotes.push(`Бонус происхождения: +${bundle.prBonus} PR.`);
    }
    const aelBanner = aelNotes.length
      ? `<div class="cg-boon ok"><h5><i class="fa-solid fa-sparkles"></i>Псайкана Аэльдари</h5>${aelNotes.map(n => `<p>${esc(n)}</p>`).join("")}</div>`
      : "";
    if (!budget) return aelBanner;
    const spent = this._psySpent(), selected = new Set(S.psyPicks || []);
    const discLimit = this._psyDisciplineLimit();
    const quotaHint = !discLimit ? this._psyQuotaHint() : "";
    const limitLabels = discLimit
      ? [
          ...[...(discLimit.disciplines || [])].map(k => PSY_DISCIPLINES[k]?.label || k),
          ...[...(discLimit.subtypes || [])].map(st => st.replace(/(^|\s)([а-яёa-z])/gi, (_m, sp, ch) => sp + ch.toLocaleUpperCase("ru")))
        ]
      : [];
    const limitNote = limitLabels.length
      ? (this._psyStrictFallback
          ? ` · базовые школы (дисциплины «${limitLabels.join(", ")}» требуют более высокий PR)`
          : ` · дисциплины: ${limitLabels.join(", ")}`)
      : (quotaHint ? ` · условие архетипа: ${quotaHint}` : "");
    const groups = new Map();
    for (const option of this._psyOptions || []) {
      if (!groups.has(option.discipline)) groups.set(option.discipline, []);
      groups.get(option.discipline).push(option);
    }
    const content = [...groups.entries()].map(([label, options]) => `<details class="cg-psy-power-group" data-psy-group ${options.some(option => selected.has(option.id)) || groups.size === 1 ? "open" : ""}>
      <summary><span><b>${esc(label)}</b><small>${options.length} доступно</small></span><em>${options.filter(option => selected.has(option.id)).length} выбрано</em></summary>
      <div class="cg-psy-power-list">${options.map(option => {
        const checked = selected.has(option.id), limited = !checked && spent + option.cost > budget;
        return `<label class="cg-gear-option cg-psy-power ${checked ? "on" : ""} ${limited ? "limited" : ""}" data-search="${esc(option.search)}" data-tooltip="${esc(option.effect)}">
          <input type="checkbox" data-psy-power="${option.id}" ${checked ? "checked" : ""} ${limited ? "disabled" : ""}/>
          <span class="cg-gear-option-text"><b>${esc(option.name)}</b><small>${esc(option.subtype)} · PR ${option.pr}</small></span><em>${option.cost} XP</em><i class="fa-solid fa-check"></i></label>`;
      }).join("")}</div></details>`).join("");
    return `<section class="cg-sec cg-psy-grant"><h4><i class="fa-solid fa-brain"></i>Психосилы за стартовый резерв <small data-psy-spent>${spent} / ${budget} XP</small></h4>
      ${aelBanner}
      <p class="cg-hint">Доступны силы с требованием не выше PR ${this._startingPsyRating()}${esc(limitNote)}. Резерв не входит в общий опыт персонажа.</p>
      <label class="cg-gear-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-psy-search value="${esc(S.psySearch)}" placeholder="Название, дисциплина или тип силы…" autocomplete="off"/></label>
      <div class="cg-psy-power-groups">${content || `<div class="cg-empty"><i class="fa-solid fa-lock"></i>Нет психосил, доступных при текущем PR.</div>`}</div></section>`;
  }

  /** Отдельный стартовый резерв XP на Техночудеса (Техножрец, Еретех, Технодесантник и др.). */
  _techGrant() {
    const plan = this._trainingPlan;
    if (!plan) return 0;
    const text = [...plan.talentPlan.special, ...plan.talentNotes].join(" ");
    const match = text.match(/(\d[\d\s]*)\s*(?:xp|хр|опыта)\s+на\s+техночудес/i);
    return match ? Number(match[1].replace(/\s/g, "")) || 0 : 0;
  }

  async _prepareTechPowers() {
    const budget = this._techGrant();
    if (!budget) {
      this._techOptions = [];
      this.S.techPicks = [];
      return;
    }
    const pack = game.packs.get("warhammer-dbc.tech-powers");
    if (!pack) { this._techOptions = []; return; }
    this._techPowerLibrary ||= await packDocs(pack.collection);
    const isNecrosmith = /некрокузнец/i.test(this.arch?.name || "");
    this._techOptions = this._techPowerLibrary.filter(doc => {
      if (doc.type !== "techPower") return false;
      const folderName = String(doc.folder?.name || "").toLowerCase();
      const subName = String(doc.system?.subtype || "").toLowerCase();
      if ((/таинства криптеков|некрокузнец/.test(folderName) || /таинства криптеков|некрокузнец/.test(subName)) && !isNecrosmith) return false;
      const cost = techPowerXpCost(doc);
      return cost > 0 && cost <= budget;
    }).map(doc => {
      const name = displayName(doc.name);
      const cost = techPowerXpCost(doc);
      const discKey = doc.system?.discipline || "";
      const discipline = TECH_DISCIPLINE_LABELS[discKey] || doc.folder?.name || "Техночудеса";
      const subtype = doc.system?.subtype || "Общие";
      const iron = doc.system?.iron || "";
      const effect = doc.system?.effect || doc.system?.description || "";
      const reqMatch = effect.match(/Треб\.:\s*([^.]+)/i);
      const reqText = reqMatch ? reqMatch[1].trim() : "";
      return {
        id: doc.id, name, cost, discipline, subtype, iron, reqText, effect,
        search: `${doc.name} ${name} ${discipline} ${subtype} ${iron} ${reqText}`.toLocaleLowerCase("ru")
      };
    }).sort((a, b) => a.discipline.localeCompare(b.discipline, "ru") || a.subtype.localeCompare(b.subtype, "ru") || a.cost - b.cost || a.name.localeCompare(b.name, "ru"));
    const available = new Set(this._techOptions.map(option => option.id));
    this.S.techPicks = (this.S.techPicks || []).filter(id => available.has(id));
  }

  _techSpent() {
    const picks = this.S.techPicks || [];
    return (this._techOptions || []).filter(option => picks.includes(option.id)).reduce((sum, option) => sum + option.cost, 0);
  }

  _techPowerStep() {
    const budget = this._techGrant();
    if (!budget) return "";
    const spent = this._techSpent(), selected = new Set(this.S.techPicks || []);
    const groups = new Map();
    for (const option of this._techOptions || []) {
      if (!groups.has(option.discipline)) groups.set(option.discipline, []);
      groups.get(option.discipline).push(option);
    }
    const content = [...groups.entries()].map(([label, options]) => `<details class="cg-psy-power-group" data-tech-group ${options.some(option => selected.has(option.id)) ? "open" : ""}>
      <summary><span><b>${esc(label)}</b><small>${options.length} доступно</small></span><em>${options.filter(option => selected.has(option.id)).length} выбрано</em></summary>
      <div class="cg-psy-power-list">${options.map(option => {
        const checked = selected.has(option.id), limited = !checked && spent + option.cost > budget;
        const sub = [option.subtype, option.iron ? `Железо: ${option.iron}` : "", option.reqText ? `Треб.: ${option.reqText}` : ""].filter(Boolean).join(" · ");
        return `<label class="cg-gear-option cg-psy-power cg-tech-power ${checked ? "on" : ""} ${limited ? "limited" : ""}" data-search="${esc(option.search)}" data-tooltip="${esc(option.effect)}">
          <input type="checkbox" data-tech-power="${option.id}" ${checked ? "checked" : ""} ${limited ? "disabled" : ""}/>
          <span class="cg-gear-option-text"><b>${esc(option.name)}</b><small>${esc(sub)}</small></span><em>${option.cost} XP</em><i class="fa-solid fa-check"></i></label>`;
      }).join("")}</div></details>`).join("");
    return `<section class="cg-sec cg-psy-grant cg-tech-grant"><h4><i class="wh-gi gi-cog"></i>Техночудеса за стартовый резерв <small data-tech-spent>${spent} / ${budget} XP</small></h4>
      <p class="cg-hint">Распределите стартовый опыт на Техночудеса (резерв не вычитается из общего опыта персонажа). Наведите курсор для требований и эффекта.</p>
      <label class="cg-gear-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-tech-search value="${esc(this.S.techSearch || "")}" placeholder="Название, школа, железо или требования…" autocomplete="off"/></label>
      <div class="cg-psy-power-groups">${content || `<div class="cg-empty"><i class="fa-solid fa-lock"></i>Нет доступных Техночудес в рамках стартового резерва.</div>`}</div></section>`;
  }

  /** Обновление счётчиков и доступности чекбоксов Психосил и Техночудес без полной перерисовки. */
  _refreshPowersDom() {
    const budget = this._psyGrant(), spent = this._psySpent();
    const counter = this.element.querySelector("[data-psy-spent]");
    if (counter) counter.textContent = `${spent} / ${budget} XP`;
    const psyOpts = this._psyOptions || [];
    const psyPicks = this.S.psyPicks || [];
    for (const input of this.element.querySelectorAll("[data-psy-power]")) {
      const option = psyOpts.find(item => item.id === input.dataset.psyPower);
      const checked = psyPicks.includes(input.dataset.psyPower);
      const limited = !checked && spent + (option?.cost || 0) > budget;
      input.checked = checked;
      input.disabled = limited;
      input.closest(".cg-psy-power")?.classList.toggle("on", checked);
      input.closest(".cg-psy-power")?.classList.toggle("limited", limited);
    }
    for (const group of this.element.querySelectorAll("[data-psy-group]")) {
      const count = [...group.querySelectorAll("[data-psy-power]")].filter(input => input.checked).length;
      const label = group.querySelector("summary > em");
      if (label) label.textContent = `${count} выбрано`;
    }
    const techBudget = this._techGrant(), techSpent = this._techSpent();
    const techCounter = this.element.querySelector("[data-tech-spent]");
    if (techCounter) techCounter.textContent = `${techSpent} / ${techBudget} XP`;
    const techOpts = this._techOptions || [];
    const techPicks = this.S.techPicks || [];
    for (const input of this.element.querySelectorAll("[data-tech-power]")) {
      const option = techOpts.find(item => item.id === input.dataset.techPower);
      const checked = techPicks.includes(input.dataset.techPower);
      const limited = !checked && techSpent + (option?.cost || 0) > techBudget;
      input.checked = checked;
      input.disabled = limited;
      input.closest(".cg-tech-power")?.classList.toggle("on", checked);
      input.closest(".cg-tech-power")?.classList.toggle("limited", limited);
    }
    for (const group of this.element.querySelectorAll("[data-tech-group]")) {
      const count = [...group.querySelectorAll("[data-tech-power]")].filter(input => input.checked).length;
      const label = group.querySelector("summary > em");
      if (label) label.textContent = `${count} выбрано`;
    }
  }
}
