// module/apps/chargen/step-training.mjs
// Этап IV мастера создания: Выучка (навыки, таланты, свободные специализации и свободный пул талантов).

import { SKILLS_DEF, GROUP_SKILLS_DEF, groupSkillKeyOf } from "../../constants/skills.mjs";
import { resolveCultureFx } from "../../constants/legions.mjs";
import { nlOrigin, nlCreationExtras } from "../../nightlords/chargen.mjs";
import { originByKey as loyalOriginByKey } from "../../loyalists/throne.mjs";
import { ruTalentString, ruTalentEntry } from "../../sheets/character/shared.mjs";
import { describeTalentEntry } from "../../sheets/character/talent-describe.mjs";
import { talentTooltipText, renderTalentChipsHtml } from "./tooltips.mjs";
import { esc } from "../../helpers/html.mjs";
import { freeTalentPoolOptions } from "./constants.mjs";
import { FLAT_SKILL_EN, GROUP_SKILL_EN, parseBonusSkillSlot, sortWeaponTrainingOpts } from "./choice-helpers.mjs";

export class CharGenTrainingMixin {
  _trainingSignature() {
    const S = this.S;
    const pathsKey = (S.paths || []).map(p => `${p?.key || ""}:${p?.grade || ""}`).join(",");
    return JSON.stringify([S.raceKey, S.subKey, S.navigatorHouse, S.navigatorMutation,
      S.spliceBase, S.spliceExtras, S.spliceUnnatural,
      S.ynnariPast, S.harlequinPast, S.archKey,
      S.legion, S.chapter, S.cultLegion, S.cultChapter, S.nlOrigin,
      S.loyOrigin, this._regimentSelected?.() ? S.loyAffil : "",
      pathsKey,
      S.aelWorld, S.aelBand, S.aelBandNoStats, S.solarFlareBrother,
      S.drukhariDistrict, S.drukhariFaction, S.drukhariFactionNoStats, S.drukhariDropImmortality,
      S.harlequinMasque, S.harlequinRoleMask, S.exoditeWorld,
      S.ynnariRevenant, S.psyAwakening,
      S.necronDynasty, S.necronSubrace, S.necronEcho, S.necronDiscipline]);
  }

  _isAzurianeSkills() {
    return this.S.raceKey === "azuriane" || (this.S.raceKey === "ynnari" && this.S.ynnariPast === "azuriane");
  }

  _freeTalentPicksFlat() {
    const pool = this.arch?.freeTalentPool;
    if (!pool) return [];
    const fp = this.S.freeTalentPicks || {};
    return [...(fp.t1 || []), ...(fp.t2 || []), ...(fp.t3 || [])].filter(Boolean);
  }

  _removedTalentSet() {
    const { sub } = this.resolved || {};
    return new Set([
      ...(Array.isArray(sub?.removesTalents) ? sub.removesTalents : []),
      ...(this.S.archKey === "aelAeldarii" ? ["Jaded"] : [])
    ].map(x => String(x || "").trim().toLowerCase()).filter(Boolean));
  }

  _sanitizeFreeTalentPicks() {
    const S = this.S, pool = this.arch?.freeTalentPool;
    if (!pool) {
      S.freeTalentPicks = { t1: [], t2: [], t3: [] };
      return;
    }
    S.freeTalentPicks ||= { t1: [], t2: [], t3: [] };
    const removedSet = this._removedTalentSet();
    for (const [tk, tierNum] of [["t1", 1], ["t2", 2], ["t3", 3]]) {
      const cap = Math.max(0, Number(pool[tk]) || 0);
      const allowed = new Set(
        freeTalentPoolOptions(tierNum, { arch: this.arch, startingXp: S.xpStart, raceKey: S.raceKey })
          .filter(o => !removedSet.has(String(o.enName || "").trim().toLowerCase()))
          .map(o => o.enName)
      );
      const cur = Array.isArray(S.freeTalentPicks[tk]) ? S.freeTalentPicks[tk] : [];
      S.freeTalentPicks[tk] = [...new Set(cur.filter(n => allowed.has(n)))].slice(0, cap);
    }
  }

  _invalidateTraining() {
    this._preserveTrainingOnFirstPrepare = false;
    this._trainingSignatureValue = "";
    this._trainingPlan = null;
    this.S.skillChoices = [];
    this.S.talentChoices = [];
    this.S.talentOrSpecs = {};
    this.S.psyPicks = [];
    this.S.techPicks = [];
    this.S.freeTalentPicks = { t1: [], t2: [], t3: [] };
    this.S.racialBonusSkills = ["", ""];
    this.S.skillUpgrades = {};
  }

  async _prepareTraining() {
    const S = this.S, signature = this._trainingSignature();
    if (this._preserveTrainingOnFirstPrepare) {
      this._preserveTrainingOnFirstPrepare = false;
      this._trainingSignatureValue = signature;
    } else if (signature !== this._trainingSignatureValue) {
      this._trainingSignatureValue = signature;
      S.skillChoices = [];
      S.talentChoices = [];
      S.talentOrSpecs = {};
      S.psyPicks = [];
      S.techPicks = [];
      S.freeTalentPicks = { t1: [], t2: [], t3: [] };
      S.racialBonusSkills = ["", ""];
      S.skillUpgrades = {};
    }
    const { race, past, sub, arch } = this.resolved;
    const cultFx = S.raceKey === "astartes"
      ? resolveCultureFx(S.cultLegion || S.legion, S.cultChapter || S.chapter)
      : null;
    const house = this.navigatorHouse;
    const bundle = this._aeldariBundle?.();
    const necBundle = this._necronBundle?.();
    const nls = this._nlState();
    const nlx = nlCreationExtras({ ...nls, origin: nls.any ? nlOrigin(S.nlOrigin) : null });
    const loyalOriginObj = (this._loyalOriginAllowed?.() && S.loyOrigin && !this._regimentSelected?.())
      ? loyalOriginByKey(S.loyOrigin)
      : null;
    const talRaw = [].concat(
      race?.talents || [], past?.talents || [], sub?.talents || [],
      arch?.talents ? [arch.talents] : [], cultFx?.grantTalents || [], house?.talents || [],
      bundle?.grantTalents || [], necBundle?.originTalents || [], loyalOriginObj?.talents || [], nlx.talents
    );
    const removedTalents = [...this._removedTalentSet()];
    const talFiltered = removedTalents.length
      ? talRaw.flatMap(r => this.sheet._splitTopLevel(String(r))).filter(entry => {
          const cleaned = String(entry || "").replace(/[.;]+$/g, "").trim();
          const base = cleaned.split("/")[0].replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase();
          return !removedTalents.includes(base) && !removedTalents.includes(cleaned.toLowerCase());
        })
      : talRaw;
    const skillPlan = this.sheet._buildCreationSkillPlan({
      race, past, sub, arch,
      extraSkills: [
        ...(cultFx?.grantSkills || []),
        ...(house?.skills || []),
        ...(bundle?.grantSkills || []),
        ...(necBundle?.originSkills || []),
        ...(loyalOriginObj?.skills || []),
        ...nlx.skills
      ]
    });
    const talentPlan = await this.sheet._buildStartingTalentPlan(talFiltered);
    S.skillUpgrades ||= {};
    S.skillChoices = skillPlan.choices.map((choice, i) => {
      const old = S.skillChoices[i];
      if (choice.type === "or") return choice.options.some(o => o.value === old) ? old : (choice.options[0]?.value || "");
      if (choice.upgradeSlots > 0) {
        if (!Array.isArray(S.skillUpgrades[i])) {
          S.skillUpgrades[i] = Array.from({ length: Math.min(choice.upgradeSlots, choice.count) }, (_, idx) => idx);
        } else {
          S.skillUpgrades[i] = [...new Set(S.skillUpgrades[i].map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < choice.count))]
            .slice(0, choice.upgradeSlots);
        }
      }
      return Array.from({ length: choice.count }, (_, slot) => old?.[slot] || "");
    });
    S.talentOrSpecs ||= {};
    S.talentChoices = talentPlan.choices.map((choice, i) => {
      const old = S.talentChoices[i];
      if (choice.type === "or") {
        const picked = choice.options.includes(old) ? old : (choice.options[0] || "");
        const wMeta = choice.wildOptions?.[picked];
        if (wMeta) {
          const prevSpecs = Array.isArray(S.talentOrSpecs[i]) ? S.talentOrSpecs[i] : [];
          S.talentOrSpecs[i] = Array.from({ length: wMeta.count }, (_, slot) => prevSpecs[slot] || "");
        }
        return picked;
      }
      return Array.from({ length: choice.count }, (_, slot) => old?.[slot] || "");
    });
    if (!Array.isArray(S.racialBonusSkills) || S.racialBonusSkills.length < 2) {
      S.racialBonusSkills = [S.racialBonusSkills?.[0] || "", S.racialBonusSkills?.[1] || ""];
    }
    this._sanitizeFreeTalentPicks();
    const notes = [...new Set([race?.skillsNote, past?.skillsNote, sub?.skillsNote, arch?.skillsNote].filter(Boolean))];
    const talentNotes = [...new Set([race?.talentsNote, past?.talentsNote, sub?.talentsNote, arch?.talentsNote].filter(Boolean))];
    this._trainingPlan = { skillPlan, talentPlan, notes, talentNotes };
  }

  _trainingPicks() {
    const S = this.S, plan = this._trainingPlan;
    if (!plan) return { skillPicks: [], talentPicks: [] };
    const skillPicks = plan.skillPlan.choices.flatMap((choice, i) => {
      if (choice.type === "or") return [S.skillChoices[i]].filter(Boolean);
      const ups = new Set(Array.isArray(S.skillUpgrades?.[i]) ? S.skillUpgrades[i] : []);
      return (S.skillChoices[i] || []).map((v, slot) => {
        const cleanV = String(v || "").trim();
        if (!cleanV) return "";
        const suffix = choice.suffix || (choice.upgradeSlots > 0 && ups.has(slot) ? "+10" : "");
        return `${choice.base} (${cleanV})${suffix}`;
      }).filter(Boolean);
    });
    if (this._isAzurianeSkills()) {
      for (const raw of (S.racialBonusSkills || []).slice(0, 2)) {
        const parsed = parseBonusSkillSlot(raw);
        if (!parsed.base) continue;
        if (parsed.isGroup) {
          if (parsed.spec) skillPicks.push(`${parsed.base} (${parsed.spec})`);
        } else {
          skillPicks.push(parsed.base);
        }
      }
    }
    const talentPicks = plan.talentPlan.choices.flatMap((choice, i) => {
      if (choice.type === "or") {
        const picked = S.talentChoices[i];
        if (!picked) return [];
        const wMeta = choice.wildOptions?.[picked];
        if (wMeta) {
          const specs = (S.talentOrSpecs?.[i] || []).map(v => String(v || "").trim()).filter(Boolean);
          return specs.map(v => `${wMeta.base} (${v})`);
        }
        return [picked];
      }
      return (S.talentChoices[i] || []).filter(v => String(v).trim())
        .map(v => `${choice.base} (${String(v).trim()})`);
    });
    return { skillPicks, talentPicks };
  }

  _azurianeBonusSkillsHtml() {
    if (!this._isAzurianeSkills()) return "";
    const S = this.S;
    const slots = [0, 1].map(slot => {
      const parsed = parseBonusSkillSlot(S.racialBonusSkills?.[slot] || "");
      const flatOpts = Object.entries(SKILLS_DEF)
        .sort((a, b) => a[1].label.localeCompare(b[1].label, "ru"))
        .map(([k, d]) => {
          const en = FLAT_SKILL_EN[k] || k;
          return `<option value="${esc(en)}" ${!parsed.isGroup && parsed.base === en ? "selected" : ""}>${esc(d.label)}</option>`;
        }).join("");
      const grpOpts = Object.entries(GROUP_SKILLS_DEF)
        .sort((a, b) => a[1].label.localeCompare(b[1].label, "ru"))
        .map(([k, d]) => {
          const en = GROUP_SKILL_EN[k] || k;
          return `<option value="${esc(en)}" ${parsed.isGroup && parsed.base === en ? "selected" : ""}>${esc(d.label)} (спец.)</option>`;
        }).join("");
      const specInput = parsed.isGroup
        ? `<input type="text" class="cg-racial-spec" data-racial-skill-spec="${slot}" value="${esc(parsed.spec)}" placeholder="Уточните специализацию…" autocomplete="off"/>`
        : "";
      return `<div class="cg-racial-skill-row">
        <span class="cg-shift-idx">#${slot + 1}</span>
        <select data-racial-skill-slot="${slot}">
          <option value="">— Выберите навык (+0) —</option>
          <optgroup label="Обычные навыки">${flatOpts}</optgroup>
          <optgroup label="Групповые навыки">${grpOpts}</optgroup>
        </select>
        ${specInput}
      </div>`;
    }).join("");
    const filled = (S.racialBonusSkills || []).slice(0, 2).filter(raw => {
      const p = parseBonusSkillSlot(raw);
      return p.base && (!p.isGroup || p.spec);
    }).length;
    return `<section class="cg-sec cg-racial-skills">
      <h4><i class="fa-solid fa-plus-circle"></i>Бонусные навыки Азуриан (+2 любых Навыка) <small>${filled}/2</small></h4>
      <div class="cg-racial-skills-list">${slots}</div>
      <p class="cg-hint">Книга Аэльдари: Азуриане дополнительно получают 2 любых навыка на выбор на уровне +0 (помимо уже имеющихся).</p>
    </section>`;
  }

  _freeTalentPoolHtml() {
    const pool = this.arch?.freeTalentPool;
    if (!pool) return "";
    const S = this.S;
    const fp = S.freeTalentPicks || { t1: [], t2: [], t3: [] };
    const tab = ["t1", "t2", "t3"].includes(S.freeTalentTab) ? S.freeTalentTab : "t1";
    const tierNum = tab === "t3" ? 3 : tab === "t2" ? 2 : 1;
    const cap = Number(pool[tab]) || 0;
    const selected = new Set(fp[tab] || []);
    const removedSet = this._removedTalentSet();
    const opts = freeTalentPoolOptions(tierNum, { arch: this.arch, startingXp: S.xpStart, raceKey: S.raceKey })
      .filter(o => !removedSet.has(String(o.enName || "").trim().toLowerCase()));
    const qWords = String(S.freeTalentSearch || "").trim().toLocaleLowerCase("ru").replace(/ё/g, "е").split(/\s+/).filter(Boolean);
    const noBoldMin = Number(pool.noBoldUntilXp) || 0;
    const boldBlocked = noBoldMin > 0 && (Number(S.xpStart) || 0) < noBoldMin;

    const tabsHtml = [["t1", "Уровень 1"], ["t2", "Уровень 2"], ["t3", "Уровень 3"]].map(([tk, lbl]) => {
      const lim = Number(pool[tk]) || 0;
      const got = (fp[tk] || []).length;
      return `<a class="cg-chip ${tk === tab ? "on" : ""}" data-free-talent-tab="${tk}">${esc(lbl)}<em data-ft-tab-count="${tk}">${got}/${lim}</em></a>`;
    }).join("");

    const listHtml = opts.map(o => {
      const checked = selected.has(o.enName);
      const limited = !checked && selected.size >= cap;
      const hidden = Boolean(qWords.length && !qWords.every(w => o.search.includes(w)));
      const tip = talentTooltipText(o.enName, o) || o.benefit;
      return `<label class="cg-gear-option cg-ft-opt ${checked ? "on" : ""} ${limited ? "limited" : ""}" data-search="${esc(o.search)}"${hidden ? " hidden" : ""} data-tooltip="${esc(tip)}">
        <input type="checkbox" data-free-talent="${tab}:${esc(o.enName)}" ${checked ? "checked" : ""} ${limited ? "disabled" : ""}/>
        <span class="cg-gear-option-text"><b>${esc(o.ruName)}</b><small>${esc(o.folder)}${o.requirement && o.requirement !== "Нет" ? ` · Треб.: ${esc(o.requirement)}` : ""}</small></span>
        <i class="fa-solid fa-check"></i>
      </label>`;
    }).join("");

    return `<section class="cg-sec cg-ft-sec">
      <h4><i class="fa-solid fa-stars"></i>Свободный выбор талантов архетипа <small data-ft-total>${this._freeTalentPicksFlat().length} / ${(pool.t1 || 0) + (pool.t2 || 0) + (pool.t3 || 0)}</small></h4>
      ${boldBlocked ? `<div class="cg-boon warn"><h5><i class="fa-solid fa-lock"></i>Ограничение «Аэльдарии»</h5><p>Таланты ветки «Смелость» недоступны при стартовом опыте ниже ${noBoldMin} XP (сейчас ${S.xpStart || 0} XP).</p></div>` : ""}
      <div class="cg-chips cg-ft-tabs">${tabsHtml}</div>
      <label class="cg-gear-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-free-talent-search value="${esc(S.freeTalentSearch || "")}" placeholder="Поиск таланта по названию, ветке или требованиям…" autocomplete="off"/></label>
      <div class="cg-ft-list">${listHtml || `<div class="cg-empty"><i class="fa-solid fa-lock"></i>Нет доступных талантов этого уровня.</div>`}</div>
    </section>`;
  }

  _talentPreviewHtml(choice, selectedValue) {
    if (choice.type === "or") {
      const infos = choice.optionInfo || choice.options.map(o => describeTalentEntry(o));
      const idx = Math.max(0, choice.options.indexOf(selectedValue));
      const cur = infos[idx] || infos[0];
      const metaBadges = info => [
        info?.tier ? `<span class="cg-tag">Ур. ${info.tier}</span>` : "",
        info?.requirement ? `<span class="cg-tag" data-tooltip="Требования">${esc(info.requirement)}</span>` : ""
      ].filter(Boolean).join("");
      const allHtml = infos.map((info, j) => {
        const active = j === idx;
        return `<div class="cg-talent-alt ${active ? "on" : ""}">
          <div class="cg-talent-alt-head"><b>${esc(info?.ruName || ruTalentEntry(choice.options[j]))}</b>${active ? `<em>Выбрано</em>` : ""}${metaBadges(info)}</div>
          <p>${esc(info?.benefit || "Описание таланта отсутствует в библиотеке.")}</p>
        </div>`;
      }).join("");
      return `<div class="cg-talent-info">
        <div class="cg-talent-cur">
          <div class="cg-talent-cur-head"><b>${esc(cur?.ruName || ruTalentEntry(selectedValue || choice.options[0]))}</b>${metaBadges(cur)}</div>
          <p>${esc(cur?.benefit || "Описание таланта отсутствует в библиотеке.")}</p>
        </div>
        ${infos.length > 1 ? `<details class="cg-talent-alts"><summary><i class="fa-solid fa-book-open"></i> Сравнить все варианты (${infos.length})</summary><div class="cg-talent-alt-list">${allHtml}</div></details>` : ""}
      </div>`;
    }
    const baseInfo = choice.baseInfo || describeTalentEntry(choice.base);
    if (!baseInfo?.benefit) return "";
    return `<div class="cg-talent-info is-wild"><p>${esc(baseInfo.benefit)}</p></div>`;
  }

  _trainingSummary() {
    const { skillPlan, talentPlan } = this._trainingPlan;
    const { skillPicks, talentPicks } = this._trainingPicks();
    const freeTalents = this._freeTalentPicksFlat();
    const hwFx = this._homeworldFx?.() || {};
    const divFx = this._divinationFx?.() || {};
    const fixedSkills = [
      ...skillPlan.fixed.map(value => this.sheet._ruSkills(value)),
      ...(hwFx.skills || []).map(value => this.sheet._ruSkills(value))
    ];
    const displayPickSkill = value => {
      let s = String(value || "");
      if (this.arch?.upgradeRacialTrades && /^Trade\s*\(/i.test(s)) {
        if (/\+10\b/.test(s)) s = s.replace(/\+10\b/, "+20");
        else if (!/\+\d+/.test(s)) s = `${s}+10`;
      }
      return this.sheet._ruSkills(s);
    };
    const fixedTalents = [
      ...talentPlan.fixed.map((value, i) => ({
        label: ruTalentEntry(value),
        tip: talentTooltipText(value, talentPlan.fixedInfo?.[i])
      })),
      ...(hwFx.talents || []).map(value => ({ label: ruTalentEntry(value), tip: talentTooltipText(value) })),
      ...(divFx.talents || []).map(value => ({ label: ruTalentEntry(value), tip: talentTooltipText(value) }))
    ];
    const pickedTalentRows = [...talentPicks, ...freeTalents].map(value => ({
      label: ruTalentEntry(value),
      tip: talentTooltipText(value)
    }));
    const psyBudget = this._psyGrant(), psySpent = this._psySpent();
    const psyPicks = (this._psyOptions || []).filter(option => (this.S.psyPicks || []).includes(option.id));
    const techBudget = this._techGrant(), techSpent = this._techSpent();
    const techPicks = (this._techOptions || []).filter(option => (this.S.techPicks || []).includes(option.id));
    const graymanInnate = this.S.subKey === "grayman"
      ? `<h5>Врождённые психосилы (Серый Человек) <em>4</em></h5><ul class="cg-gear-list"><li><i class="fa-solid fa-brain"></i><span>Размытие, Принуждение, Дежавю, Невидимость (+1 бPR)</span></li></ul>`
      : "";
    return `<aside class="cg-detail cg-training-summary" data-scroll-key="training-summary"><div class="cg-hero"><span class="cg-medal lg" style="--mc:#d9bd7a"><span class="ring"></span><i class="fa-solid fa-graduation-cap"></i></span><div><h3>Выучка</h3><p>${esc(this.arch?.name || this.race?.label || "Персонаж")}</p></div></div>
      <div class="cg-kpis"><span><small>Навыки</small><b>${fixedSkills.length + skillPicks.length}</b></span><span><small>Таланты</small><b>${fixedTalents.length + pickedTalentRows.length}</b></span>${psyBudget ? `<span><small>Резерв Пси</small><b>${psySpent} / ${psyBudget}</b></span>` : ""}${techBudget ? `<span><small>Резерв Тех</small><b>${techSpent} / ${techBudget}</b></span>` : ""}</div>
      <h5>Навыки автоматически <em>${fixedSkills.length}</em></h5><ul class="cg-gear-list">${fixedSkills.map(value => `<li><i class="fa-solid fa-check"></i><span>${esc(value)}</span></li>`).join("") || "<li><span>Нет фиксированных навыков</span></li>"}</ul>
      ${skillPicks.length ? `<h5>Навыки по выбору <em>${skillPicks.length}</em></h5><ul class="cg-gear-list selected">${skillPicks.map(value => `<li><i class="fa-solid fa-plus"></i><span>${esc(displayPickSkill(value))}</span></li>`).join("")}</ul>` : ""}
      <h5>Таланты автоматически <em>${fixedTalents.length}</em></h5><ul class="cg-gear-list">${fixedTalents.map(t => `<li${t.tip ? ` data-tooltip="${esc(t.tip)}"` : ""}><i class="fa-solid fa-check"></i><span>${esc(t.label)}</span></li>`).join("") || "<li><span>Нет фиксированных талантов</span></li>"}</ul>
      ${pickedTalentRows.length ? `<h5>Таланты по выбору <em>${pickedTalentRows.length}</em></h5><ul class="cg-gear-list selected">${pickedTalentRows.map(t => `<li${t.tip ? ` data-tooltip="${esc(t.tip)}"` : ""}><i class="fa-solid fa-plus"></i><span>${esc(t.label)}</span></li>`).join("")}</ul>` : ""}
      ${graymanInnate}
      ${psyBudget ? `<h5>Психосилы <em>${psySpent} / ${psyBudget} XP</em></h5><ul class="cg-gear-list selected">${psyPicks.map(option => `<li><i class="fa-solid fa-brain"></i><span>${esc(option.name)} · ${option.cost} XP</span></li>`).join("") || "<li><span>Психосилы не выбраны</span></li>"}</ul>` : ""}
      ${techBudget ? `<h5>Техночудеса <em>${techSpent} / ${techBudget} XP</em></h5><ul class="cg-gear-list selected">${techPicks.map(option => `<li><i class="wh-gi gi-cog"></i><span>${esc(option.name)} · ${option.cost} XP</span></li>`).join("") || "<li><span>Техночудеса не выбраны</span></li>"}</ul>` : ""}
      <p class="cg-hint">Выдача бесплатна и не тратит общий опыт. Повторный запуск не должен создавать дубликаты.</p></aside>`;
  }

  /** При выборе выучки обновляем только сводку и статус, не трогая поля слева. */
  _refreshTraining() {
    const old = this.element.querySelector(".cg-training-summary");
    if (old) {
      const top = old.scrollTop, left = old.scrollLeft;
      const template = document.createElement("template");
      template.innerHTML = this._trainingSummary().trim();
      const summary = template.content.firstElementChild;
      old.replaceWith(summary);
      summary.scrollTop = top;
      summary.scrollLeft = left;
    }
    this._refreshPowersDom();
    const pool = this.arch?.freeTalentPool;
    if (pool) {
      const fp = this.S.freeTalentPicks || { t1: [], t2: [], t3: [] };
      const totEl = this.element.querySelector("[data-ft-total]");
      if (totEl) totEl.textContent = `${this._freeTalentPicksFlat().length} / ${(pool.t1 || 0) + (pool.t2 || 0) + (pool.t3 || 0)}`;
      for (const tk of ["t1", "t2", "t3"]) {
        const el = this.element.querySelector(`[data-ft-tab-count="${tk}"]`);
        if (el) el.textContent = `${(fp[tk] || []).length}/${pool[tk] || 0}`;
      }
      const tab = ["t1", "t2", "t3"].includes(this.S.freeTalentTab) ? this.S.freeTalentTab : "t1";
      const cap = Number(pool[tab]) || 0;
      const sel = new Set(fp[tab] || []);
      for (const input of this.element.querySelectorAll("[data-free-talent]")) {
        const raw = String(input.dataset.freeTalent || "");
        const colon = raw.indexOf(":");
        if (colon < 0) continue;
        const name = raw.slice(colon + 1);
        const checked = sel.has(name);
        const limited = !checked && sel.size >= cap;
        input.checked = checked;
        input.disabled = limited;
        input.closest(".cg-ft-opt")?.classList.toggle("on", checked);
        input.closest(".cg-ft-opt")?.classList.toggle("limited", limited);
      }
    }
    const block = this._blocker(this.S.step);
    const status = this.element.querySelector(".cg-head .cg-block, .cg-head .cg-ok");
    if (status) status.outerHTML = block
      ? `<span class="cg-block"><i class="fa-solid fa-triangle-exclamation"></i>${esc(block)}</span>`
      : `<span class="cg-ok"><i class="fa-solid fa-circle-check"></i>Этап заполнен</span>`;
    const next = this.element.querySelector('[data-act="next"]');
    if (next) next.disabled = !!block;
    for (const card of this.element.querySelectorAll(".cg-training-choice.wild")) {
      const inputs = [...card.querySelectorAll("[data-skill-wild], [data-talent-wild], [data-talent-or-spec]")];
      if (!inputs.length) continue;
      const filled = inputs.filter(el => String(el.value || "").trim()).length;
      card.classList.toggle("is-done", filled >= inputs.length);
      const badge = card.querySelector(".cg-slot-count");
      if (badge) badge.textContent = `${filled}/${inputs.length}`;
    }
    for (const box of this.element.querySelectorAll("[data-talent-preview]")) {
      const idx = Number(box.dataset.talentPreview);
      const choice = this._trainingPlan?.talentPlan?.choices?.[idx];
      if (!choice) continue;
      const wasOpen = !!box.querySelector(".cg-talent-alts[open]");
      const tpl = document.createElement("template");
      tpl.innerHTML = this._talentPreviewHtml(choice, this.S.talentChoices[idx]).trim();
      const nextEl = tpl.content.firstElementChild;
      if (nextEl) {
        nextEl.dataset.talentPreview = String(idx);
        const det = nextEl.querySelector(".cg-talent-alts");
        if (det && wasOpen) det.open = true;
        box.replaceWith(nextEl);
      }
    }
  }

  _trainingStep() {
    const S = this.S, plan = this._trainingPlan;
    if (!plan) return `<div class="cg-empty"><i class="fa-solid fa-hourglass-half"></i>Считываем выучку…</div>`;
    const { skillPlan, talentPlan, notes, talentNotes } = plan;
    const isPsyGrantNote = note => this._psyGrant() && /психосил/i.test(note) && /\d[\d\s]*\s*(?:xp|хр|опыта)/i.test(note);
    const isTechGrantNote = note => this._techGrant() && /техночудес/i.test(note) && /\d[\d\s]*\s*(?:xp|хр|опыта)/i.test(note);
    const otherNotes = [...notes, ...talentNotes].filter(note => !isPsyGrantNote(note) && !isTechGrantNote(note));
    const special = talentPlan.special.filter(note => !isPsyGrantNote(note) && !isTechGrantNote(note));
    if (!skillPlan.raw.trim() && !talentPlan.fixed.length && !talentPlan.choices.length && !talentPlan.special.length && !this.arch?.freeTalentPool && !this._isAzurianeSkills())
      return `<div class="cg-paths"><i class="fa-solid fa-graduation-cap"></i><h3>Отдельной выучки нет</h3><p>Эта раса и архетип не задают стартовые навыки или таланты. Их можно получить позже за опыт.</p></div>`;
    const skillChoices = skillPlan.choices.map((choice, i) => {
      if (choice.type === "or") return `<label class="cg-training-choice is-done"><span><b>${esc(this.sheet._ruSkills(choice.raw))}</b><small>Выберите один вариант</small></span>
        <select data-skill-choice="${i}">${choice.options.map(option => `<option value="${esc(option.value)}" ${S.skillChoices[i] === option.value ? "selected" : ""}>${esc(option.label)}</option>`).join("")}</select></label>`;
      const gk = groupSkillKeyOf(choice.base);
      const curVals = S.skillChoices[i] || [];
      const filled = Array.from({ length: choice.count }, (_, slot) => String(curVals[slot] || "").trim()).filter(Boolean).length;
      const upSlots = Number(choice.upgradeSlots) || 0;
      const upSet = new Set(Array.isArray(S.skillUpgrades?.[i]) ? S.skillUpgrades[i] : []);
      const isArtisanTrade = Boolean(this.arch?.upgradeRacialTrades && choice.groupKey === "trade" && (choice.source === "race" || choice.source === "past"));
      const subHint = upSlots > 0
        ? `Выберите ${choice.count} · отметьте ${upSlots} из ${choice.count} на ${isArtisanTrade ? "+10 → +20 (Ремесленник повысит все 4 на +1 ступень)" : "+10"} (${upSet.size}/${upSlots})`
        : `Свободные специализации${gk ? " · выберите из списка или введите свою" : ""}`;
      return `<div class="cg-training-choice wild ${filled >= choice.count ? "is-done" : ""}"><span><b>${esc(this.sheet._ruSkills(choice.base))} <em class="cg-slot-count">${filled}/${choice.count}</em></b><small>${esc(subHint)}</small></span><div class="cg-training-slots">
        ${Array.from({ length: choice.count }, (_, slot) => {
          const ctrl = gk
            ? `<div class="cg-combo" data-combo-gk="${gk}" data-combo-idx="${i}" data-combo-slot="${slot}">
                 <input type="text" data-skill-wild="${i}:${slot}" value="${esc(curVals[slot] || "")}" placeholder="Специализация ${slot + 1}" autocomplete="off"/>
                 <button type="button" class="cg-raw cg-combo-btn" data-combo-toggle aria-label="Список специализаций" tabindex="-1"><i class="fa-solid fa-chevron-down"></i></button>
               </div>`
            : `<input type="text" data-skill-wild="${i}:${slot}" value="${esc(curVals[slot] || "")}" placeholder="Специализация ${slot + 1}" autocomplete="off"/>`;
          if (upSlots > 0) {
            const isUp = upSet.has(slot);
            const lbl = isArtisanTrade ? (isUp ? "+20" : "+10") : "+10";
            const tip = isArtisanTrade
              ? (isUp ? "Отмечен как расовый +10 → Ремесленник поднимет до +20" : "Расовый +0 → Ремесленник поднимет до +10 (клик — выбрать для +20)")
              : (isUp ? "Этот навык получит +10 (клик — снять)" : "Отметить этот навык на +10");
            return `<div class="cg-slot-wrap">${ctrl}<button type="button" class="cg-raw cg-up10-btn ${isUp ? "on" : ""}" data-skill-upgrade="${i}:${slot}" data-tooltip="${esc(tip)}">${lbl}</button></div>`;
          }
          return ctrl;
        }).join("")}</div></div>`;
    }).join("");
    const talentChoices = talentPlan.choices.map((choice, i) => {
      if (choice.type === "or") {
        const picked = S.talentChoices[i];
        const wMeta = choice.wildOptions?.[picked];
        const orSpecs = Array.isArray(S.talentOrSpecs?.[i]) ? S.talentOrSpecs[i] : [];
        const orFilled = wMeta
          ? Array.from({ length: wMeta.count }, (_, slot) => String(orSpecs[slot] || "").trim()).filter(Boolean).length
          : 0;
        const done = !wMeta || orFilled >= wMeta.count;
        const wildSlotsHtml = wMeta
          ? `<div class="cg-training-slots">${Array.from({ length: wMeta.count }, (_, slot) => wMeta.opts?.length
            ? `<select data-talent-or-spec="${i}:${slot}"><option value="">— Выберите —</option>${wMeta.opts.map(option => `<option value="${esc(option)}" ${orSpecs[slot] === option ? "selected" : ""}>${esc(option)}</option>`).join("")}</select>`
            : `<input type="text" data-talent-or-spec="${i}:${slot}" value="${esc(orSpecs[slot] || "")}" placeholder="${esc(ruTalentEntry(wMeta.base))}: специализация ${slot + 1}" autocomplete="off"/>`).join("")}</div>`
          : "";
        const preview = this._talentPreviewHtml(choice, picked);
        const previewTag = preview.replace('<div class="cg-talent-info">', `<div class="cg-talent-info" data-talent-preview="${i}">`);
        const choiceTitleHtml = renderTalentChipsHtml(choice.options, { joinWith: "или" }) || esc(ruTalentString(choice.raw));
        return `<div class="cg-training-choice ${wMeta ? "wild " : ""}${done ? "is-done" : ""} has-preview"><label><span><b>${choiceTitleHtml}${wMeta ? ` <em class="cg-slot-count">${orFilled}/${wMeta.count}</em>` : ""}</b><small>Выберите один вариант${wMeta ? ` и уточните ${wMeta.count} специализ.` : ""}</small></span>
          <select data-talent-choice="${i}">${choice.options.map(option => `<option value="${esc(option)}" ${picked === option ? "selected" : ""}>${esc(ruTalentEntry(option))}</option>`).join("")}</select></label>${wildSlotsHtml}${previewTag}</div>`;
      }
      const curVals = S.talentChoices[i] || [];
      const filled = Array.from({ length: choice.count }, (_, slot) => String(curVals[slot] || "").trim()).filter(Boolean).length;
      const isWeaponTraining = /^weapon\s+training\b|оружейн.*тренировк/i.test(String(choice.base || ""));
      const sortedOpts = (choice.opts?.length && isWeaponTraining) ? sortWeaponTrainingOpts(choice.opts, S.raceKey) : choice.opts;
      const baseTip = talentTooltipText(choice.base, choice.baseInfo);
      return `<div class="cg-training-choice wild has-preview ${filled >= choice.count ? "is-done" : ""}"><span><b${baseTip ? ` data-tooltip="${esc(baseTip)}"` : ""}>${esc(ruTalentEntry(choice.base))} <em class="cg-slot-count">${filled}/${choice.count}</em></b><small>Свободные специализации · ${choice.count}</small></span><div class="cg-training-slots">
        ${Array.from({ length: choice.count }, (_, slot) => sortedOpts?.length
          ? `<select data-talent-wild="${i}:${slot}"><option value="">— Выберите —</option>${sortedOpts.map(option => `<option value="${esc(option)}" ${curVals[slot] === option ? "selected" : ""}>${esc(option)}</option>`).join("")}</select>`
          : `<input type="text" data-talent-wild="${i}:${slot}" value="${esc(curVals[slot] || "")}" placeholder="Специализация ${slot + 1}" autocomplete="off"/>`).join("")}</div>${this._talentPreviewHtml(choice)}</div>`;
    }).join("");
    return `<div class="cg-split cg-training-layout"><div class="cg-col">
      <div class="cg-gear-intro"><i class="fa-solid fa-graduation-cap"></i><div><b>Выучка персонажа</b><p>Фиксированные навыки и таланты выдаются автоматически. Все альтернативы и специализации выбираются здесь — без окон после создания.</p></div></div>
      <section class="cg-sec"><h4><i class="fa-solid fa-book-open"></i>Выбор навыков <small>${skillPlan.choices.length}</small></h4>
        <div class="cg-training-choices">${skillChoices || `<div class="cg-note-box"><i class="fa-solid fa-circle-check"></i>Все стартовые навыки заданы однозначно.</div>`}</div></section>
      ${this._azurianeBonusSkillsHtml()}
      <section class="cg-sec"><h4><i class="fa-solid fa-star"></i>Выбор талантов <small>${talentPlan.choices.length}</small></h4>
        <div class="cg-training-choices">${talentChoices || `<div class="cg-note-box"><i class="fa-solid fa-circle-check"></i>Все стартовые таланты заданы однозначно.</div>`}</div></section>
      ${this._freeTalentPoolHtml()}
      ${this._psyPowerStep()}
      ${this._techPowerStep()}
      ${otherNotes.length ? `<div class="cg-boon"><h5><i class="fa-solid fa-circle-info"></i>Особые условия</h5>${otherNotes.map(note => `<p>${esc(note)}</p>`).join("")}</div>` : ""}
      ${special.length ? `<div class="cg-note-box"><i class="fa-solid fa-scroll"></i><span>${special.map(esc).join(" · ")}</span></div>` : ""}
      </div>${this._trainingSummary()}</div>`;
  }
}
