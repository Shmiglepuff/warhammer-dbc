// module/apps/chargen/step-training-powers.mjs
// Этапы IV–V мастера создания: Выучка (навыки, таланты, специализации), Психосилы, Техночудеса и Традиция Имперской Веры.

import { SKILLS_DEF, GROUP_SKILLS_DEF, groupSkillKeyOf } from "../../constants/skills.mjs";
import { resolveCultureFx } from "../../constants/legions.mjs";
import { nlOrigin, nlCreationExtras } from "../../nightlords/chargen.mjs";
import { ruTalentString, ruTalentEntry, describeTalentEntry, displayName } from "../../sheets/character/shared.mjs";
import { IMPERIAL_FAITH_TRADITIONS, imperialFaithByKey } from "../../constants/imperial-faith.mjs";
import { PSY_DISCIPLINES } from "../../constants/disciplines.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import { TECH_DISCIPLINE_LABELS, techPowerXpCost } from "../../constants/tech-powers-library.mjs";
import { esc } from "../../helpers/html.mjs";
import { isAeldariBranch, effectiveAeldariBranch, getAllowedAeldariPsyDisciplines } from "../../constants/aeldari-chargen.mjs";
import { isAeldari, freeTalentPoolOptions } from "./constants.mjs";
import { faithEffect } from "./visuals.mjs";
import { miracleMetaByName } from "../../helpers/toad-rules.mjs";

const FLAT_SKILL_EN = {
  acrobatics: "Acrobatics", athletics: "Athletics", awareness: "Awareness", charm: "Charm",
  command: "Command", commerce: "Commerce", deceive: "Deceive", dodge: "Dodge",
  inquiry: "Inquiry", interrogate: "Interrogate", intimidate: "Intimidate", logic: "Logic",
  medicae: "Medicae", parry: "Parry", psyniscience: "Psyniscience", scrutiny: "Scrutiny",
  security: "Security", sleightOfHand: "Sleight of Hand", stealth: "Stealth",
  survival: "Survival", techUse: "Tech-Use"
};
const GROUP_SKILL_EN = {
  commonLore: "Common Lore", forbiddenLore: "Forbidden Lore", scholasticLore: "Scholastic Lore",
  linguistics: "Linguistics", navigation: "Navigation", operate: "Operate", trade: "Trade"
};

function parseBonusSkillSlot(raw) {
  const s = String(raw || "").trim();
  if (!s) return { base: "", isGroup: false, spec: "" };
  const m = s.match(/^([^(]+?)\s*\((.*)\)\s*$/);
  if (m) {
    const base = m[1].trim();
    const isGroup = Object.values(GROUP_SKILL_EN).includes(base);
    return { base, isGroup, spec: m[2].trim() };
  }
  const isGroup = Object.values(GROUP_SKILL_EN).includes(s);
  return { base: s, isGroup, spec: "" };
}

const AELDARI_WT_PRIORITY = [
  /сюрикен|shuriken/i,
  /осколоч|splinter/i,
  /т[её]мносвет|т[её]мн.*свет|darklight/i,
  /моносет|monofilament/i,
  /фузион|fusion/i,
  /иголь|needle/i,
  /призмен|prism/i,
  /психокост|wraithbone/i,
  /вибро|vibro/i,
  /примитив|primary|primitive/i
];

function sortWeaponTrainingOpts(opts, raceKey) {
  if (!Array.isArray(opts) || (!isAeldari(raceKey) && raceKey !== "sslyth")) return opts;
  const rank = s => {
    const idx = AELDARI_WT_PRIORITY.findIndex(re => re.test(String(s || "")));
    return idx >= 0 ? idx : AELDARI_WT_PRIORITY.length;
  };
  return opts
    .map((val, idx) => ({ val, idx, prio: rank(val) }))
    .sort((a, b) => a.prio - b.prio || a.idx - b.idx)
    .map(x => x.val);
}

export class CharGenTrainingPowersMixin {
  // ── Проверка права на Веру и загрузка Молитв / Чудес ─────────────────────
  _faithEligible() {
    if (this.S.align !== "loyalist" || this._noAlign()) return false;
    const { race, past, sub, arch } = this.resolved;
    const granted = [race?.skills, past?.skills, sub?.skills, arch?.skills].filter(Boolean).join(", ");
    if (/Common Lore\s*\([^)]*Imperial Creed/i.test(granted)) return true;
    // Происхождения (Мир-Храм, Схола Прогениум) и культура XVII дают Common Lore (Imperial Creed).
    if (!this._regimentSelected?.() && /Мир-Храм|Схола Прогениум/i.test(String(this.S.loyOrigin || ""))) return true;
    if (this.S.raceKey === "astartes" && (this.S.cultLegion === "XVII" || this.S.legion === "XVII")) return true;
    return (this.actor.system.groupSkills?.commonLore || []).some(skill => /Имперск(?:ий|ого) (?:Культ|Вер)|Imperial Creed/i.test(skill.specialty || ""));
  }
  _prayerCount() { return (this.S.archKey === "loyal08" ? 3 : 2) + (this.S.faith === "orthodoxy" ? 1 : 0); }
  _startingMiracle() { return ["loyal06", "loyal08"].includes(this.S.archKey) || this.S.subKey === "saintBlood"; }
  async _faithTalentOptions(specialization, { circleOneOnly = false } = {}) {
    const cacheKey = `${specialization}:${circleOneOnly ? "c1" : "all"}`;
    this._faithOptions ||= new Map();
    if (this._faithOptions.has(cacheKey)) return this._faithOptions.get(cacheKey);
    const pack = game.packs.get("warhammer-dbc.talents");
    const docs = pack ? await packDocs(pack.collection) : [];
    const options = docs.filter(doc => {
      if (doc.type !== "talent" || doc.system.specialization !== specialization) return false;
      if (circleOneOnly) {
        const meta = miracleMetaByName(doc.name);
        return (meta?.circle || Number(doc.system.tier) || 1) === 1;
      }
      return true;
    })
      .map(doc => ({ id: doc.id, name: displayName(doc.name), notes: doc.system.notes || "", benefit: doc.system.benefit || doc.system.description || "" }))
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));
    this._faithOptions.set(cacheKey, options);
    return options;
  }
  _cachedFaithOptions(specialization, { circleOneOnly = false } = {}) {
    const cacheKey = `${specialization}:${circleOneOnly ? "c1" : "all"}`;
    return this._faithOptions?.get(cacheKey) || this._faithOptions?.get(specialization) || [];
  }
  _cachedPrayerOptions() { return this._cachedFaithOptions("Молитва Воодушевления"); }
  _cachedMiracleOptions() { return this._cachedFaithOptions("Чудо Веры", { circleOneOnly: true }); }
  async _faithPrayerOptions() { return this._faithTalentOptions("Молитва Воодушевления"); }
  /** Стартовые бесплатные Чудеса (Сестра Битвы, Проповедник, Кровь Святого) — ТОЛЬКО I Круг (стр. 187). */
  async _faithMiracleOptions() { return this._faithTalentOptions("Чудо Веры", { circleOneOnly: true }); }

  // ── IV. Выучка: навыки, таланты и специализации ───────────────────────────
  _trainingSignature() {
    const S = this.S;
    return JSON.stringify([S.raceKey, S.subKey, S.navigatorHouse, S.navigatorMutation,
      S.spliceBase, S.spliceExtras, S.spliceUnnatural,
      S.ynnariPast, S.harlequinPast, S.archKey,
      S.legion, S.chapter, S.cultLegion, S.cultChapter, S.nlOrigin,
      S.aelWorld, S.aelBand, S.aelBandNoStats, S.solarFlareBrother,
      S.drukhariDistrict, S.drukhariFaction, S.drukhariFactionNoStats, S.drukhariDropImmortality,
      S.harlequinMasque, S.harlequinRoleMask, S.exoditeWorld,
      S.ynnariRevenant, S.psyAwakening]);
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

  _sanitizeFreeTalentPicks() {
    const S = this.S, pool = this.arch?.freeTalentPool;
    if (!pool) {
      S.freeTalentPicks = { t1: [], t2: [], t3: [] };
      return;
    }
    S.freeTalentPicks ||= { t1: [], t2: [], t3: [] };
    for (const [tk, tierNum] of [["t1", 1], ["t2", 2], ["t3", 3]]) {
      const cap = Math.max(0, Number(pool[tk]) || 0);
      const allowed = new Set(freeTalentPoolOptions(tierNum, { arch: this.arch, startingXp: S.xpStart, raceKey: S.raceKey }).map(o => o.enName));
      const cur = Array.isArray(S.freeTalentPicks[tk]) ? S.freeTalentPicks[tk] : [];
      S.freeTalentPicks[tk] = [...new Set(cur.filter(n => allowed.has(n)))].slice(0, cap);
    }
  }

  _invalidateTraining() {
    this._trainingSignatureValue = "";
    this._trainingPlan = null;
    this.S.skillChoices = [];
    this.S.talentChoices = [];
    this.S.psyPicks = [];
    this.S.techPicks = [];
    this.S.freeTalentPicks = { t1: [], t2: [], t3: [] };
    this.S.racialBonusSkills = ["", ""];
    this.S.skillUpgrades = {};
  }
  async _prepareTraining() {
    const S = this.S, signature = this._trainingSignature();
    if (signature !== this._trainingSignatureValue) {
      this._trainingSignatureValue = signature;
      S.skillChoices = [];
      S.talentChoices = [];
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
    const nls = this._nlState();
    const nlx = nlCreationExtras({ ...nls, origin: nls.any ? nlOrigin(S.nlOrigin) : null });
    const talRaw = [].concat(
      race?.talents || [], past?.talents || [], sub?.talents || [],
      arch?.talents ? [arch.talents] : [], cultFx?.grantTalents || [], house?.talents || [], nlx.talents
    );
    const skillPlan = this.sheet._buildCreationSkillPlan({
      race, past, sub, arch, extraSkills: [...(cultFx?.grantSkills || []), ...(house?.skills || []), ...nlx.skills]
    });
    const talentPlan = await this.sheet._buildStartingTalentPlan(talRaw);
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
    S.talentChoices = talentPlan.choices.map((choice, i) => {
      const old = S.talentChoices[i];
      if (choice.type === "or") return choice.options.includes(old) ? old : (choice.options[0] || "");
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
    return archGrant + awakeningBonus;
  }

  /** Ограничение дисциплин, указанное в скобках после «на Психосилы (...)», если есть. */
  _psyDisciplineLimit() {
    const plan = this._trainingPlan;
    if (!plan) return null;
    const text = [...plan.talentPlan.special, ...plan.talentNotes].join(" ");
    const m = text.match(/психосил[а-я]*\s*\(([^)]+)\)/i);
    if (!m) return null;
    const raw = m[1].toLocaleLowerCase("ru");
    const allowed = [];
    for (const [key, meta] of Object.entries(PSY_DISCIPLINES)) {
      const lbl = String(meta?.label || "").toLocaleLowerCase("ru");
      if ((lbl && raw.includes(lbl)) || raw.includes(key.toLowerCase())) allowed.push(key);
    }
    return allowed.length ? new Set(allowed) : null;
  }

  _startingPsyRating() {
    const S = this.S;
    const { race, past, sub, arch } = this.resolved;
    const raw = [race?.talents, past?.talents, sub?.talents, arch?.talents, arch?.trait?.benefit].flat().filter(Boolean).join(" ");
    let rating = Number(this.actor.system.psyker?.rating) || 0;
    for (const match of raw.matchAll(/Psy Rating\s*\(\s*[×x]\s*(\d+)\s*\)/gi)) rating = Math.max(rating, Number(match[1]) || 0);
    for (const match of raw.matchAll(/\bPR\s*(\d+)/gi)) rating = Math.max(rating, Number(match[1]) || 0);
    const bundle = this._aeldariBundle?.();
    if (bundle?.prBonus) rating += Number(bundle.prBonus) || 0;
    const eff = effectiveAeldariBranch(S.raceKey, S.ynnariPast);
    if (S.psyAwakening && (eff === "azuriane" || eff === "exodite")) rating += 2;
    if (S.raceKey === "ynnari" && S.ynnariRevenant) rating = Math.max(rating, 1);
    return rating;
  }

  async _preparePsyPowers() {
    const budget = this._psyGrant(), pr = this._startingPsyRating();
    if (!budget) { this._psyOptions = []; return; }
    const pack = game.packs.get("warhammer-dbc.psychic-powers");
    if (!pack) { this._psyOptions = []; return; }
    this._psyPowerLibrary ||= await packDocs(pack.collection);
    const aeldariBranch = isAeldariBranch(this.S.raceKey);
    const allowedAeldariDiscs = aeldariBranch
      ? new Set(getAllowedAeldariPsyDisciplines(this.S.raceKey, this.S.ynnariPast))
      : null;
    const discLimit = this._psyDisciplineLimit();
    this._psyOptions = this._psyPowerLibrary.filter(doc => {
      if (doc.type !== "psychicPower") return false;
      const cost = Number(doc.system.cost) || 0, required = Number(doc.system.prRequired) || 0;
      if (cost <= 0 || cost > budget || required > pr) return false;
      if (discLimit) return discLimit.has(doc.system.discipline);
      const group = PSY_DISCIPLINES[doc.system.discipline]?.group || "";
      if (aeldariBranch) {
        if (group === "Фундаментальные") return true;
        if (group === "Аэльдари") return allowedAeldariDiscs.has(doc.system.discipline);
        return false;
      }
      if (this.S.align === "loyalist") return ["Фундаментальные", "Регулярные"].includes(group);
      return !["Аэльдари", "Жабья Книга"].includes(group);
    }).map(doc => {
      const name = displayName(doc.name), discipline = PSY_DISCIPLINES[doc.system.discipline]?.label || doc.system.discipline || "Без дисциплины";
      return {
        id: doc.id, name, cost: Number(doc.system.cost), pr: Number(doc.system.prRequired) || 0,
        discipline, subtype: doc.system.subtype || "Общие", effect: doc.system.effect || doc.system.description || "",
        search: `${doc.name} ${name} ${discipline} ${doc.system.subtype || ""}`.toLocaleLowerCase("ru")
      };
    }).sort((a, b) => a.discipline.localeCompare(b.discipline, "ru") || a.name.localeCompare(b.name, "ru"));
    const available = new Set(this._psyOptions.map(option => option.id));
    this.S.psyPicks = this.S.psyPicks.filter(id => available.has(id));
  }

  _psySpent() {
    return (this._psyOptions || []).filter(option => this.S.psyPicks.includes(option.id)).reduce((sum, option) => sum + option.cost, 0);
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
    const spent = this._psySpent(), selected = new Set(S.psyPicks);
    const discLimit = this._psyDisciplineLimit();
    const limitNote = discLimit ? ` · дисциплины: ${[...discLimit].map(k => PSY_DISCIPLINES[k]?.label || k).join(", ")}` : "";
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
    if (!budget) { this._techOptions = []; return; }
    const pack = game.packs.get("warhammer-dbc.tech-powers");
    if (!pack) { this._techOptions = []; return; }
    this._techPowerLibrary ||= await packDocs(pack.collection);
    const isNecrosmith = /некрокузнец/i.test(this.arch?.name || "");
    this._techOptions = this._techPowerLibrary.filter(doc => {
      if (doc.type !== "techPower") return false;
      const folderName = String(doc.folder?.name || "").toLowerCase();
      if (/таинства криптеков|некрокузнец/.test(folderName) && !isNecrosmith) return false;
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
        const sub = [option.subtype, option.iron ? `Железо: ${option.iron}` : ""].filter(Boolean).join(" · ");
        return `<label class="cg-gear-option cg-psy-power cg-tech-power ${checked ? "on" : ""} ${limited ? "limited" : ""}" data-search="${esc(option.search)}" data-tooltip="${esc(option.effect)}">
          <input type="checkbox" data-tech-power="${option.id}" ${checked ? "checked" : ""} ${limited ? "disabled" : ""}/>
          <span class="cg-gear-option-text"><b>${esc(option.name)}</b><small>${esc(sub)}</small></span><em>${option.cost} XP</em><i class="fa-solid fa-check"></i></label>`;
      }).join("")}</div></details>`).join("");
    return `<section class="cg-sec cg-psy-grant cg-tech-grant"><h4><i class="wh-gi gi-cog"></i>Техночудеса за стартовый резерв <small data-tech-spent>${spent} / ${budget} XP</small></h4>
      <p class="cg-hint">Распределите стартовый опыт на Техночудеса (резерв не вычитается из общего опыта персонажа). Наведите курсор для требований и эффекта.</p>
      <label class="cg-gear-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-tech-search value="${esc(this.S.techSearch || "")}" placeholder="Название, школа, железо или требования…" autocomplete="off"/></label>
      <div class="cg-psy-power-groups">${content || `<div class="cg-empty"><i class="fa-solid fa-lock"></i>Нет доступных Техночудес в рамках стартового резерва.</div>`}</div></section>`;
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
    const talentPicks = plan.talentPlan.choices.flatMap((choice, i) => choice.type === "or"
      ? [S.talentChoices[i]].filter(Boolean)
      : (S.talentChoices[i] || []).filter(v => String(v).trim())
        .map(v => `${choice.base} (${String(v).trim()})`));
    return { skillPicks, talentPicks };
  }

  /** Секция «+2 любых Навыка» для Азуриан (b1[41]). */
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

  /** Интерактивный пикер свободного пула талантов архетипа (Аэльдарии, Неприкаянный, Изгнанник). */
  _freeTalentPoolHtml() {
    const pool = this.arch?.freeTalentPool;
    if (!pool) return "";
    const S = this.S;
    const fp = S.freeTalentPicks || { t1: [], t2: [], t3: [] };
    const tab = ["t1", "t2", "t3"].includes(S.freeTalentTab) ? S.freeTalentTab : "t1";
    const tierNum = tab === "t3" ? 3 : tab === "t2" ? 2 : 1;
    const cap = Number(pool[tab]) || 0;
    const selected = new Set(fp[tab] || []);
    const opts = freeTalentPoolOptions(tierNum, { arch: this.arch, startingXp: S.xpStart, raceKey: S.raceKey });
    const q = String(S.freeTalentSearch || "").trim().toLocaleLowerCase("ru");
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
      const hidden = Boolean(q && !o.search.includes(q));
      return `<label class="cg-gear-option cg-ft-opt ${checked ? "on" : ""} ${limited ? "limited" : ""}" data-search="${esc(o.search)}"${hidden ? " hidden" : ""} data-tooltip="${esc(o.benefit)}">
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
    const fixedSkills = skillPlan.fixed.map(value => this.sheet._ruSkills(value));
    const displayPickSkill = value => {
      let s = String(value || "");
      if (this.arch?.upgradeRacialTrades && /^Trade\s*\(/i.test(s)) {
        if (/\+10\b/.test(s)) s = s.replace(/\+10\b/, "+20");
        else if (!/\+\d+/.test(s)) s = `${s}+10`;
      }
      return this.sheet._ruSkills(s);
    };
    const fixedTalents = talentPlan.fixed.map((value, i) => ({
      label: ruTalentEntry(value),
      tip: talentPlan.fixedInfo?.[i]?.benefit || describeTalentEntry(value)?.benefit || ""
    }));
    const pickedTalentRows = [...talentPicks, ...freeTalents].map(value => ({
      label: ruTalentEntry(value),
      tip: describeTalentEntry(value)?.benefit || ""
    }));
    const psyBudget = this._psyGrant(), psySpent = this._psySpent();
    const psyPicks = (this._psyOptions || []).filter(option => this.S.psyPicks.includes(option.id));
    const techBudget = this._techGrant(), techSpent = this._techSpent();
    const techPicks = (this._techOptions || []).filter(option => (this.S.techPicks || []).includes(option.id));
    return `<aside class="cg-detail cg-training-summary" data-scroll-key="training-summary"><div class="cg-hero"><span class="cg-medal lg" style="--mc:#d9bd7a"><span class="ring"></span><i class="fa-solid fa-graduation-cap"></i></span><div><h3>Выучка</h3><p>${esc(this.arch?.name || this.race?.label || "Персонаж")}</p></div></div>
      <div class="cg-kpis"><span><small>Навыки</small><b>${fixedSkills.length + skillPicks.length}</b></span><span><small>Таланты</small><b>${fixedTalents.length + pickedTalentRows.length}</b></span>${psyBudget ? `<span><small>Резерв Пси</small><b>${psySpent} / ${psyBudget}</b></span>` : ""}${techBudget ? `<span><small>Резерв Тех</small><b>${techSpent} / ${techBudget}</b></span>` : ""}</div>
      <h5>Навыки автоматически <em>${fixedSkills.length}</em></h5><ul class="cg-gear-list">${fixedSkills.map(value => `<li><i class="fa-solid fa-check"></i><span>${esc(value)}</span></li>`).join("") || "<li><span>Нет фиксированных навыков</span></li>"}</ul>
      ${skillPicks.length ? `<h5>Навыки по выбору <em>${skillPicks.length}</em></h5><ul class="cg-gear-list selected">${skillPicks.map(value => `<li><i class="fa-solid fa-plus"></i><span>${esc(displayPickSkill(value))}</span></li>`).join("")}</ul>` : ""}
      <h5>Таланты автоматически <em>${fixedTalents.length}</em></h5><ul class="cg-gear-list">${fixedTalents.map(t => `<li${t.tip ? ` data-tooltip="${esc(t.tip)}"` : ""}><i class="fa-solid fa-check"></i><span>${esc(t.label)}</span></li>`).join("") || "<li><span>Нет фиксированных талантов</span></li>"}</ul>
      ${pickedTalentRows.length ? `<h5>Таланты по выбору <em>${pickedTalentRows.length}</em></h5><ul class="cg-gear-list selected">${pickedTalentRows.map(t => `<li${t.tip ? ` data-tooltip="${esc(t.tip)}"` : ""}><i class="fa-solid fa-plus"></i><span>${esc(t.label)}</span></li>`).join("")}</ul>` : ""}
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
    const budget = this._psyGrant(), spent = this._psySpent();
    const counter = this.element.querySelector("[data-psy-spent]");
    if (counter) counter.textContent = `${spent} / ${budget} XP`;
    for (const input of this.element.querySelectorAll("[data-psy-power]")) {
      const option = this._psyOptions.find(item => item.id === input.dataset.psyPower);
      const checked = this.S.psyPicks.includes(input.dataset.psyPower);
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
    for (const input of this.element.querySelectorAll("[data-tech-power]")) {
      const option = (this._techOptions || []).find(item => item.id === input.dataset.techPower);
      const checked = (this.S.techPicks || []).includes(input.dataset.techPower);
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
    // Обновляем статус заполненности карточек свободных специализаций и прогресс-счётчики.
    for (const card of this.element.querySelectorAll(".cg-training-choice.wild")) {
      const inputs = [...card.querySelectorAll("[data-skill-wild], [data-talent-wild]")];
      const filled = inputs.filter(el => String(el.value || "").trim()).length;
      card.classList.toggle("is-done", filled >= inputs.length);
      const badge = card.querySelector(".cg-slot-count");
      if (badge) badge.textContent = `${filled}/${inputs.length}`;
    }
    // Обновляем предпросмотр описания выбираемых талантов «или».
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
      // Тематический комбобокс со списком русских специализаций корбука (стр. 58-61)
      // вместо нестилизуемого браузерного <datalist>: поиск, клик и свободный ввод.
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
        const preview = this._talentPreviewHtml(choice, S.talentChoices[i]);
        const previewTag = preview.replace('<div class="cg-talent-info">', `<div class="cg-talent-info" data-talent-preview="${i}">`);
        return `<div class="cg-training-choice is-done has-preview"><label><span><b>${esc(ruTalentString(choice.raw))}</b><small>Выберите один вариант</small></span>
          <select data-talent-choice="${i}">${choice.options.map(option => `<option value="${esc(option)}" ${S.talentChoices[i] === option ? "selected" : ""}>${esc(ruTalentEntry(option))}</option>`).join("")}</select></label>${previewTag}</div>`;
      }
      const curVals = S.talentChoices[i] || [];
      const filled = Array.from({ length: choice.count }, (_, slot) => String(curVals[slot] || "").trim()).filter(Boolean).length;
      const isWeaponTraining = /^weapon\s+training\b|оружейн.*тренировк/i.test(String(choice.base || ""));
      const sortedOpts = (choice.opts?.length && isWeaponTraining) ? sortWeaponTrainingOpts(choice.opts, S.raceKey) : choice.opts;
      return `<div class="cg-training-choice wild has-preview ${filled >= choice.count ? "is-done" : ""}"><span><b>${esc(ruTalentEntry(choice.base))} <em class="cg-slot-count">${filled}/${choice.count}</em></b><small>Свободные специализации · ${choice.count}</small></span><div class="cg-training-slots">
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

  // ── V. Традиция Имперской Веры ───────────────────────────────────────────
  _faithStep() {
    const S = this.S;
    if (!this._faithEligible()) return `<div class="cg-paths"><i class="fa-solid fa-book-open"></i>
      <h3>Традиция не выбирается</h3>
      <p>Традиция доступна персонажу с <b>Общие знания (Имперский Культ)</b>. Этот навык может дать раса, Прошлое, субраса или архетип.</p>
      <p class="cg-hint">После получения этого навыка Молитвы и Чудеса доступны на отдельной вкладке «Вера».</p></div>`;
    const selected = imperialFaithByKey(S.faith), count = this._prayerCount();
    const prayers = this._cachedPrayerOptions();
    const miracles = this._cachedMiracleOptions();
    let detail = null, detailKind = "";
    if (S.faithDetail?.kind === "tradition") {
      const tradition = imperialFaithByKey(S.faithDetail.id);
      if (tradition) { detail = { name: tradition.name, notes: "Ветвь Имперской Веры", benefit: tradition.text }; detailKind = "Традиция"; }
    } else if (S.faithDetail?.kind === "prayer") {
      detail = prayers.find(item => item.id === S.faithDetail.id) || null; detailKind = "Молитва Воодушевления";
    } else if (S.faithDetail?.kind === "miracle") {
      detail = miracles.find(item => item.id === S.faithDetail.id) || null; detailKind = "Чудо Веры";
    }
    if (!detail && S.prayers.length) { detail = prayers.find(item => item.id === S.prayers.at(-1)); detailKind = "Молитва Воодушевления"; }
    if (!detail && S.miracle) { detail = miracles.find(item => item.id === S.miracle); detailKind = "Чудо Веры"; }
    if (!detail && selected) { detail = { name: selected.name, notes: "Ветвь Имперской Веры", benefit: selected.text }; detailKind = "Традиция"; }
    return `<div class="cg-split"><div class="cg-col">
      <p class="cg-hint"><i class="fa-solid fa-circle-info"></i> Выберите одну ветвь Имперской Веры. Это воодушевление, а не психосила и не Чудо Веры. Нажмите на любую карточку, чтобы прочитать её правило справа.</p>
      <div class="cg-subs">${IMPERIAL_FAITH_TRADITIONS.map(tradition => `<a class="cg-sub ${S.faith === tradition.key ? "on" : ""}" data-faith="${tradition.key}">
        <span class="cg-subhead"><b>${esc(tradition.name)}</b>${S.faith === tradition.key ? `<em>Выбрано</em>` : ""}</span>
        <small>${esc(tradition.text)}</small></a>`).join("")}</div>
      ${selected?.patron ? `<div class="cg-sec"><h4><i class="fa-solid fa-sun"></i>Святой покровитель</h4>
        <input type="text" data-patron-saint value="${esc(S.patronSaint)}" placeholder="Например: Святая Саббат" autocomplete="off"/>
        <p class="cg-hint">Раз за сцену назовите покровителя при чтении Молитвы, чтобы продлить её на 1 Раунд.</p></div>` : ""}
      <div class="cg-sec cg-prayer-picks"><h4><i class="fa-solid fa-book-open"></i>Известные Молитвы <span>${S.prayers.length}/${count}</span></h4>
        <p class="cg-hint">Выберите ровно ${count}: это стартовые знания персонажа. Дополнительные Молитвы можно изучить позже.</p>
        <div class="cg-subs">${prayers.map(prayer => `<a class="cg-sub ${S.prayers.includes(prayer.id) ? "on" : ""}" data-prayer="${prayer.id}">
          <span class="cg-subhead"><b>${esc(prayer.name)}</b>${S.prayers.includes(prayer.id) ? `<em>Известна</em>` : ""}</span>
          <small class="eff">${esc(faithEffect(prayer.benefit))}</small>${prayer.notes ? `<small class="quote">${esc(prayer.notes)}</small>` : ""}</a>`).join("")}</div>
        ${S.prayers.length >= count ? `<p class="cg-hint">Выбрано ${count} из ${count}. Чтобы взять другую Молитву, снимите одну из отмеченных.</p>` : ""}</div>
      ${this._startingMiracle() ? `<div class="cg-sec cg-miracle-picks"><h4><i class="fa-solid fa-sun"></i>Стартовое Чудо Веры <span>${S.miracle ? "1/1" : "0/1"}</span></h4>
        <p class="cg-hint">Сестра Битвы и Проповедник начинают с Истинной Верой и одним Чудом.</p>
        <div class="cg-subs">${miracles.map(miracle => `<a class="cg-sub ${S.miracle === miracle.id ? "on" : ""}" data-miracle="${miracle.id}">
          <span class="cg-subhead"><b>${esc(miracle.name)}</b>${S.miracle === miracle.id ? `<em>Известно</em>` : ""}</span>
          <small class="eff">${esc(faithEffect(miracle.benefit))}</small></a>`).join("")}</div></div>` : ""}
      </div><aside class="cg-detail cg-faith-detail" data-scroll-key="faith-detail"><div class="cg-hero"><span class="cg-medal lg" style="--mc:#d9bd7a"><span class="ring"></span><i class="fa-solid fa-sun"></i></span>
        <div><h3>${esc(detail?.name || "Имперский Культ")}</h3><p>${esc(detail ? (detail.notes || "") : "Выберите традицию, молитву или чудо — здесь появится полное правило.")}</p></div></div>
        ${detailKind ? `<span class="cg-tag up">${esc(detailKind)}</span>` : ""}
        ${detail?.benefit ? `<div class="cg-boon cg-faith-benefit"><h5><i class="fa-solid fa-book-open"></i>Что это даёт</h5><p>${esc(detail.benefit)}</p></div>` : ""}
        ${selected && detail?.name !== selected.name ? `<p class="cg-hint">Выбранная традиция: <b>${esc(selected.name)}</b></p>` : ""}
      </aside></div>`;
  }
}
