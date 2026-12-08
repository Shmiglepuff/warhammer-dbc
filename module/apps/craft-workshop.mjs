// ════════════════════════════════════════════════════════════════════════
//  Мастерская: Крафт и Исследования (Warhammer DBC).
//  • Несколько параллельных проектов (сворачиваемые панели, «+ добавить»).
//  • Крафтер — из персонажей с галочкой «Доступен для крафта»; навыки теста
//    выбираются вручную из его реальных Ремесла/Знаний.
//  • Комбинированный тест: ОДИН Предел (ведущий навык + бонусы рангов остальных)
//    и одна проверка; редкость+качество→сложность и Банк (из таблицы категорий).
//  • Ассистенты дают доп. Успехи; смена авто-начисляет Усталость крафтеру.
// ════════════════════════════════════════════════════════════════════════

import { CRAFT_CATEGORIES, CRAFT_QUALITY, CRAFT_TOOLS, RARITY_LABELS, RARITY_ORDER,
         RESEARCH_KINDS, CRAFT_MATERIALS, bankFromTable, rarityDiff,
         buildAvailableSkills, findSkillOption, suggestOption,
         computeCombined, bankFor, reqSkillLabel, resolveSkillTotal } from "../constants/craft.mjs";
import { evalTest, testOpts } from "../helpers/test.mjs";
import { esc } from "../helpers/html.mjs";
import { talentFatigueRules } from "../constants/talent-mechanics.mjs";
import { craftIcon } from "../constants/craft-icons.mjs";
import { VAT_QUALITY, BIO_TARGET_QUALITY, BIO_TEST_SKILLS, BIO_OUTCOMES,
         VAT_ENTRY_REQ, TEMPLATE_RESEARCH, vatPlan, failQuality,
         templateSuccesses } from "../constants/bio-lab.mjs";
import { DRUKHARI_BIOIMPLANTS } from "../constants/drukhari-bio.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { decorateCogFrame } from "../sheets/v2/legacy-sheet.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const NS = "warhammer-dbc";
const FLAG = "craftProjects";

// Группы категорий для выбора (порядок = порядок вкладок).
const CAT_GROUPS = [
  { key: "weapon", label: "Оружие", icon: "firearm",
    keys: ["improv", "primWeapon", "firearm", "bolt", "lasPlasma", "flamer", "launcher", "grenade", "explosive", "mechWeapon", "chainShock", "powerWeapon", "psychicW", "ammo", "weaponMod"] },
  { key: "armor", label: "Броня и щиты", icon: "armor", keys: ["armor", "powerArmor", "exoSuit", "armorMod", "shield"] },
  { key: "gear", label: "Снаряжение", icon: "gear", keys: ["gear", "tools", "systems"] },
  { key: "body", label: "Импланты и химия", icon: "bionics", keys: ["bionics", "cyber", "chem"] },
  { key: "machine", label: "Машины", icon: "tracked", keys: ["wheeled", "tracked", "walker", "flyer", "skimmer", "demonHull"] }
];
const QUALITY_SHORT = { poor: "Poor", common: "Comm.", good: "Good", best: "Best", artisan: "Artisan" };
const BIO_QLBL = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q", artisan: "Arts.Q" };
const MODE_META = {
  craft:    { label: "Крафт",          icon: "craft" },
  research: { label: "Исследование",   icon: "research" },
  bio:      { label: "Биолаборатория", icon: "bio" }
};

const BIO_SKILL_REQ = {
  medicae:   { skill: "medicae" },
  chymistry: { group: "scholasticLore", spec: "Chymistry" },
  chymist:   { group: "trade", spec: "Chymist" }
};

/** Разрешить базовый порог навыка Биолаборатории (учитывает groupSkills для Scholastic Lore / Trade). */
export function resolveBioSkillBase(crafter, bioSkillKey) {
  const skillDef = BIO_TEST_SKILLS.find(k => k.key === bioSkillKey) || BIO_TEST_SKILLS[0];
  const req = BIO_SKILL_REQ[skillDef.key] || { skill: skillDef.skills?.[0] || "medicae" };
  const resolved = resolveSkillTotal(crafter, req);
  if (resolved?.total != null && Number.isFinite(Number(resolved.total))) {
    return Number(resolved.total);
  }
  const intVal = Number(crafter?.system?.characteristics?.int?.total ?? 25);
  return intVal - 20;
}

function _crafterChoices() {
  return game.actors
    .filter(a => a.type === "character" && a.system?.craftAvailable && (game.user.isGM || a.isOwner))
    .map(a => ({ id: a.id, name: a.name }))
    .sort((x, y) => x.name.localeCompare(y.name, "ru"));
}

function _newProject(mode = "craft") {
  return {
    id: foundry.utils.randomID(8),
    title: "", collapsed: false,
    mode,
    crafterId: _crafterChoices()[0]?.id || "",
    categoryKey: CRAFT_CATEGORIES[3].key,
    rarity: 1, quality: "common", toolKey: "common",
    gmMod: 0, assistants: 0, baseBank: null, improve: false, monotony: false,
    researchKind: "blueprint",
    // Биолаборатория: чан, цель, выбранный имплант и счётчик циклов.
    vatKey: "common", bioTarget: "common", bioSkill: "medicae",
    bioImplant: "", bioAdvanced: false, bioLarge: false, bioHaem: false,
    bioCycle: 0, bioLog: [],
    skillChoices: {},
    project: { accumulated: 0, shifts: 0, fatigue: 0 }
  };
}

export class CraftWorkshop extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "wh-craft-workshop",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-craft", "wh-cwx"],
    position: { width: Math.min(1120, (globalThis.innerWidth || 1200) - 60), height: Math.min(760, (globalThis.innerHeight || 900) - 60) },
    window: { title: "Мастерская — Крафт и Исследования", resizable: true, icon: "fa-solid fa-hammer" }
  };
  static PARTS = {
    main: { template: "systems/warhammer-dbc/templates/apps/craft-workshop.hbs", scrollable: [".cwx-rail-list", ".cwx-main"] }
  };

  constructor(options = {}) {
    const pos = {
      width: Math.min(1120, (globalThis.innerWidth || 1200) - 60),
      height: Math.min(760, (globalThis.innerHeight || 900) - 60)
    };
    super(foundry.utils.mergeObject({ position: pos }, options, { inplace: false }));
    // Проекты переживают перезагрузку: хранятся во флаге пользователя.
    const saved = game.user?.getFlag(NS, FLAG);
    this.projects = Array.isArray(saved?.projects) && saved.projects.length
      ? saved.projects.map(p => foundry.utils.mergeObject(_newProject(p.mode), p, { inplace: false }))
      : [_newProject()];
    this.activeId = saved?.activeId && this.projects.some(p => p.id === saved.activeId) ? saved.activeId : this.projects[0].id;
    this.catGroup = {};   // pid → открытая группа категорий
    this._rolling = false;
  }

  _active() { return this._proj(this.activeId) || this.projects[0]; }

  /** Сохранить проекты (с задержкой, чтобы не писать на каждый клик). */
  _save() {
    clearTimeout(this._saveT);
    this._saveT = setTimeout(() => {
      this._saveT = null;
      game.user?.setFlag(NS, FLAG, { projects: this.projects, activeId: this.activeId }).catch(e => console.warn("warhammer-dbc | craft save", e));
    }, 400);
  }

  async _flushSave() {
    if (!this._saveT) return;
    clearTimeout(this._saveT);
    this._saveT = null;
    try {
      await game.user?.setFlag(NS, FLAG, { projects: this.projects, activeId: this.activeId });
    } catch (e) { console.warn("warhammer-dbc | craft save", e); }
  }

  async close(options) {
    await this._flushSave();
    return super.close(options);
  }

  async _prepareContext(options) {
    return { ...(await super._prepareContext(options)), ...this.getData() };
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    decorateCogFrame(this.element);
    const part = this.element.querySelector('[data-application-part="main"]') ?? this.element;
    this.activateListeners(part);
  }

  _proj(pid) { return this.projects.find(p => p.id === pid) || null; }
  _crafter(proj) {
    const a = game.actors?.get(proj?.crafterId) || null;
    if (!a) return null;
    if (!game.user?.isGM && !a.isOwner) return null;
    return a;
  }
  _reqs(proj, category) {
    if (proj.mode === "research") return [{ group: "forbiddenLore" }];
    return category?.req || [];
  }

  _resolve(proj) {
    const isResearch = proj.mode === "research";
    const crafter = this._crafter(proj);
    const category = CRAFT_CATEGORIES.find(c => c.key === proj.categoryKey);
    const available = buildAvailableSkills(crafter, isResearch);
    const reqs = this._reqs(proj, category);

    const slots = reqs.map((req, i) => {
      const value = proj.skillChoices[i] ?? suggestOption(available, req);
      return { idx: i, suggestion: reqSkillLabel(req), value,
        options: available.map(o => ({ value: o.value, label: o.label, selected: o.value === value })) };
    });
    const selectedOpts = slots.map(s => findSkillOption(available, s.value));

    const toolMod    = (CRAFT_TOOLS.find(t => t.key === proj.toolKey)?.mod) ?? 0;
    // Стр. 165, 467: Редкость и Качество модифицируют сложность броска Крафта (для Исследования — 0).
    const rarityMod  = isResearch ? 0 : rarityDiff(proj.rarity);
    const qualityMod = isResearch ? 0 : (CRAFT_QUALITY[proj.quality]?.diff ?? 0);
    // Усталость крафтера −10 (с учётом Tireless / Mental Fortitude).
    let fatigueMod = 0;
    if ((crafter?.system?.fatigue?.value ?? 0) >= 1) {
      const fRule = talentFatigueRules(crafter);
      if (!fRule.ignorePenalty && !fRule.mentalOnly) fatigueMod = -10;
    }
    const mods = { rarityMod, qualityMod, toolMod, gmMod: Number(proj.gmMod || 0), improveMod: proj.improve ? -20 : 0, fatigueMod };
    const combined = computeCombined(selectedOpts, mods);

    const tableBank = isResearch ? null : bankFromTable(category, proj.rarity);
    const notCraftable = !isResearch && tableBank === null && proj.baseBank == null;
    const baseBank = proj.baseBank ?? (isResearch ? 20 : (tableBank ?? 10));
    const bank = bankFor(baseBank, proj.quality, proj.improve);

    return { category, available, slots, combined, mods, bank, baseBank, tableBank, notCraftable,
      machineNote: !!category?.machine && !isResearch, crafter, isResearch };
  }


  /** Каталог биоимплантов для выпадашки: имя, редкость и группа. */
  _bioCatalog() {
    return DRUKHARI_BIOIMPLANTS.map(b => {
      const group = b.folderPath?.[1] || "";
      // Редкость лежит в начале описания как «R 2. …».
      const m = /R\s*(-?\d+)/.exec(b.system?.description || "");
      return {
        key: b.name, label: b.name, group,
        rarity: m ? Number(m[1]) : 0,
        advanced: !/^Обычные$/.test(group) && !/Ферментный/.test(group),
        haemonculi: /Гемункульские/.test(group),
        // «Крупный» имплант — целая конечность: у них по 3 цикла за редкость.
        large: /Рука|Нога|Скелет|Панцирь|Доспех|Брюхо/i.test(b.name)
      };
    });
  }

  /** Расчёт партии в чане: ресурсы, время, модификатор, запреты. */
  _bioVM(proj) {
    const catalog = this._bioCatalog();
    const sel = catalog.find(c => c.key === proj.bioImplant) || null;
    const rarity     = sel ? sel.rarity : Number(proj.rarity) || 0;
    const advanced   = sel ? sel.advanced   : !!proj.bioAdvanced;
    const large      = sel ? sel.large      : !!proj.bioLarge;
    const haemonculi = sel ? sel.haemonculi : !!proj.bioHaem;

    const plan = vatPlan({ vatKey: proj.vatKey, target: proj.bioTarget,
                           rarity, advanced, large, haemonculi, gmMod: proj.gmMod });

    // Каталог в выпадашку — сгруппированный.
    const groups = [];
    for (const c of catalog) {
      let g = groups.find(x => x.label === c.group);
      if (!g) groups.push(g = { label: c.group, items: [] });
      g.items.push({ key: c.key, label: `${c.label} (R ${c.rarity})`, selected: c.key === proj.bioImplant });
    }

    return {
      catalogGroups: groups,
      selName: sel ? sel.label : "",
      rarity, advanced, large, haemonculi,
      vats: VAT_QUALITY.map(v => ({ ...v, selected: v.key === proj.vatKey })),
      vatNote: plan.vat.note,
      targets: BIO_TARGET_QUALITY.map(q => ({ ...q, selected: q.key === proj.bioTarget })),
      skills: BIO_TEST_SKILLS.map(k => ({ ...k, selected: k.key === proj.bioSkill })),
      biomass: plan.biomass, solution: plan.solution, freeSolution: plan.freeSolution,
      needTemplate: plan.needTemplate, cycles: plan.cycles, hours: plan.hours,
      mod: plan.mod, modSign: plan.mod >= 0 ? "+" : "",
      rerolls: plan.rerolls, blocks: plan.blocks, blocked: plan.blocks.length > 0,
      cycle: proj.bioCycle || 0,
      cyclePct: plan.cycles ? Math.min(100, Math.round((proj.bioCycle || 0) / plan.cycles * 100)) : 0,
      ripe: (proj.bioCycle || 0) >= plan.cycles,
      log: (proj.bioLog || []).slice(-6).reverse().map(l => ({ ...l, qualityLabel: BIO_QLBL[l.quality] || l.quality })),
      outcomes: BIO_OUTCOMES,
      entryReq: VAT_ENTRY_REQ,
      tplNote: TEMPLATE_RESEARCH.note, tplSources: TEMPLATE_RESEARCH.sources,
      tplGood: plan.needTemplate ? templateSuccesses("good", rarity, 1) : null,
      tplBest: plan.needTemplate ? templateSuccesses("best", rarity, 1) : null
    };
  }

  _projectVM(proj) {
    const R = this._resolve(proj);
    const crafterName = R.crafter?.name || "";
    const catLabel = proj.mode === "research" ? "Исследование"
      : proj.mode === "bio" ? (proj.bioImplant || "Ферментный Чан")
      : (R.category?.label || "");
    const accum = proj.project.accumulated;
    const pct = Math.max(0, Math.min(100, Math.round((accum / R.bank) * 100)));

    const testRows = R.slots.map((s, i) => {
      const row = R.combined.rows[i] || {};
      return { idx: i, options: s.options, suggestion: s.suggestion,
        total: row.total, rankBonus: row.rankBonus, synergy: row.synergy, isPrimary: row.isPrimary, contrib: row.contrib };
    });

    const limit = R.combined.limit;
    const crafter = R.crafter;
    // Открытая группа категорий: выбранная вручную или та, где лежит категория.
    const grpKey = this.catGroup[proj.id] || CAT_GROUPS.find(g => g.keys.includes(proj.categoryKey))?.key || "weapon";
    const catByKey = Object.fromEntries(CRAFT_CATEGORIES.map(c => [c.key, c]));
    const catGroups = CAT_GROUPS.map(g => ({
      key: g.key, label: g.label, icon: craftIcon(g.icon), active: g.key === grpKey,
      hasSel: g.keys.includes(proj.categoryKey),
      cats: g.keys.filter(k => catByKey[k]).map(k => ({ key: k, label: catByKey[k].label, icon: craftIcon(catByKey[k].icon), selected: k === proj.categoryKey }))
    }));
    // Полоса редкости: банк из таблицы на каждую редкость (клик — выбрать).
    const rarityStrip = RARITY_ORDER.map(v => {
      const b = R.category ? bankFromTable(R.category, v) : null;
      return { v, label: RARITY_LABELS[String(v)], bank: b, none: b === null, selected: v === proj.rarity, t: v + 5 };
    });
    const mode = MODE_META[proj.mode] || MODE_META.craft;
    const assistN = Math.max(0, Number(proj.assistants || 0));
    const shiftLimit = limit == null ? null : limit + (proj.monotony ? -30 : 0) + assistN * 10;

    // Состав Предела — для полосы-разбивки (слабейший навык комбинированного теста + модификаторы).
    const limitParts = [];
    const leadRow = R.combined.primary;
    if (leadRow) {
      limitParts.push({ label: `${leadRow.label} (лимитирующий)`, val: leadRow.total, cls: "lead" });
      if (leadRow.synergy) limitParts.push({ label: `Синергия: ${leadRow.label}`, val: leadRow.synergy, cls: "syn" });
    }
    if (R.mods.rarityMod) limitParts.push({ label: `Редкость R${proj.rarity}`, val: R.mods.rarityMod, cls: "gm" });
    if (R.mods.qualityMod) limitParts.push({ label: `Качество (${QUALITY_SHORT[proj.quality] || proj.quality})`, val: R.mods.qualityMod, cls: "imp" });
    if (R.mods.toolMod) limitParts.push({ label: "Инструменты", val: R.mods.toolMod, cls: "tool" });
    if (R.mods.gmMod) limitParts.push({ label: "Мод. ГМа", val: R.mods.gmMod, cls: "gm" });
    if (R.mods.improveMod) limitParts.push({ label: "Улучшение", val: R.mods.improveMod, cls: "imp" });
    if (R.mods.fatigueMod) limitParts.push({ label: "Усталость", val: R.mods.fatigueMod, cls: "mono" });
    if (assistN) limitParts.push({ label: `Ассистенты ×${assistN}`, val: assistN * 10, cls: "ast" });
    if (proj.monotony) limitParts.push({ label: "Монотонность", val: -30, cls: "mono" });
    const posSum = limitParts.reduce((s, x) => s + Math.max(0, x.val), 0) || 1;
    for (const x of limitParts) { x.w = Math.max(2, Math.abs(x.val) / posSum * 100).toFixed(1); x.neg = x.val < 0; x.sign = x.val > 0 ? "+" : ""; }

    // Журнал смен → столбики графика (последние 14).
    const log = (proj.project.log || []).slice(-14);
    const maxGain = Math.max(3, ...log.map(l => l.gain));
    const shiftBars = log.map(l => ({ ...l, h: Math.max(6, Math.round(l.gain / maxGain * 100)), ok: l.dos > 0 }));
    const last = log[log.length - 1] || null;

    // Кольцо прогресса: длина окружности r=52 → 326.7.
    const C = 326.7;
    const ringDash = (C * Math.min(1, accum / R.bank)).toFixed(1);
    const chance = shiftLimit == null ? 0 : Math.max(0, Math.min(100, shiftLimit));
    const toolIdx = CRAFT_TOOLS.findIndex(t => t.key === proj.toolKey);
    return {
      modeKey: proj.mode,
      limitParts, shiftBars, last, ringDash, ringC: C, chance,
      needleDeg: (-90 + chance * 1.8).toFixed(1),
      // Прогноз: матожидание успехов за смену (d100 против Предела; ассистенты дают +1 Успех только при успехе).
      shiftsLeft: (() => {
        if (accum >= R.bank || shiftLimit == null) return accum >= R.bank ? 0 : null;
        let e = 0;
        for (let r = 1; r <= 100; r++) {
          if (r <= shiftLimit) e += 1 + Math.floor((shiftLimit - r) / 10) + assistN;
        }
        const per = e / 100;
        return per > 0 ? Math.ceil((R.bank - accum) / per) : null;
      })(),
      toolTiers: CRAFT_TOOLS.map((t, i) => ({ key: t.key, label: t.label, mod: t.mod, on: i <= toolIdx, sel: i === toolIdx })),
      qualityStars: { poor: 0, common: 1, good: 2, best: 3, artisan: 4 },
      modeLabel: mode.label, modeIcon: craftIcon(mode.icon),
      active: proj.id === this.activeId,
      crafterName: crafter?.name || "", crafterImg: crafter?.img || "icons/svg/mystery-man.svg",
      crafterFatigue: crafter?.system?.fatigue?.value ?? null,
      catGroups, rarityStrip, rarityLabel: RARITY_LABELS[String(proj.rarity)] || "",
      catLabel, catIcon: R.category ? craftIcon(R.category.icon) : "",
      qualitySeg: Object.entries(CRAFT_QUALITY).map(([k, q], i) => ({ k, short: QUALITY_SHORT[k] || k, mult: q.bankMult, label: q.label, selected: k === proj.quality, stars: Array.from({ length: 4 }, (_, j) => j < i) })),
      tableBank: R.tableBank, bankManual: proj.baseBank != null,
      toolNote: CRAFT_TOOLS.find(t => t.key === proj.toolKey)?.note || "",
      assistBonus: Math.max(0, Number(proj.assistants || 0)) * 10,
      shiftLimit,
      id: proj.id, collapsed: proj.collapsed,
      title: proj.title, autoTitle: `${proj.mode === "research" ? "Исследование" : proj.mode === "bio" ? "Биолаборатория" : "Крафт"}${crafterName ? " · " + crafterName : ""}${catLabel ? " · " + catLabel : ""}`,
      summary: proj.mode === "bio"
        ? `цикл ${proj.bioCycle || 0}`
        : `${accum}/${R.bank}`,
      isCraft: proj.mode === "craft", isResearch: proj.mode === "research",
      isBio: proj.mode === "bio", bio: proj.mode === "bio" ? this._bioVM(proj) : null,

      crafters: _crafterChoices(), crafterId: proj.crafterId, hasCrafter: !!R.crafter,
      noCrafters: _crafterChoices().length === 0,

      categories: CRAFT_CATEGORIES.map(c => ({ key: c.key, label: c.label, icon: craftIcon(c.icon), selected: c.key === proj.categoryKey })),
      categoryAlt: R.category?.alt || "",
      researchKinds: RESEARCH_KINDS.map(k => ({ ...k, selected: k.key === proj.researchKind })),

      rarity: proj.rarity,
      rarityOptions: RARITY_ORDER.map(v => ({ v, l: RARITY_LABELS[String(v)], selected: v === proj.rarity })),
      qualityOptions: Object.entries(CRAFT_QUALITY).map(([k, q]) => ({ k, label: q.label, mult: q.bankMult, selected: k === proj.quality })),
      tools: CRAFT_TOOLS.map(t => ({ ...t, selected: t.key === proj.toolKey })),

      gmMod: proj.gmMod, assistants: proj.assistants, improve: proj.improve, monotony: proj.monotony,
      baseBankVal: R.baseBank, machineNote: R.machineNote, notCraftable: R.notCraftable,

      testRows, limit,
      // Цвет — по итоговому Пределу броска (с ассистентами и монотонностью).
      limitCls: (() => { const L = limit == null ? null : limit + (proj.monotony ? -30 : 0) + Math.max(0, Number(proj.assistants || 0)) * 10;
                         return L == null ? "bad" : L >= 50 ? "good" : L >= 20 ? "mid" : "bad"; })(),
      toolModVal: R.mods.toolMod, gmModVal: R.mods.gmMod, improveMod: R.mods.improveMod,

      bank: R.bank, accumulated: accum, shifts: proj.project.shifts, fatigue: proj.project.fatigue,
      pct, done: accum >= R.bank
    };
  }

  getData() {
    const list = this.projects.map(p => this._projectVM(p));
    // Разовая вспышка после смены/цикла (искры, «+N»): показывается один рендер.
    const fx = this._fx; this._fx = null;
    return {
      fx,
      isGM: game.user.isGM,
      projects: list,
      cur: list.find(p => p.active) || list[0],
      multiple: this.projects.length > 1,
      materials: CRAFT_MATERIALS,
      icoCraft: craftIcon("craft"), icoResearch: craftIcon("research"),
      icoCrafter: craftIcon("crafter"), icoTools: craftIcon("tools"),
      icoShift: craftIcon("shift"), icoQuality: craftIcon("quality"), icoMaterial: craftIcon("material"),
      icoBio: craftIcon("bio"), icoBiomass: craftIcon("biomass"),
      icoSolution: craftIcon("solution"), icoTemplate: craftIcon("template")
    };
  }

  activateListeners(el) {
    const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
    const pidOf = (t) => t.closest("[data-pid]")?.dataset.pid;
    const on = (sel, evt, fn) => el.querySelectorAll(sel).forEach(n => n.addEventListener(evt, fn));
    const upd = (t, mut) => { const p = this._proj(pidOf(t)); if (!p) return; mut(p); this._save(); this.render(); };

    // Проекты: выбрать / добавить / удалить.
    on("[data-act=select]", "click", e => { this.activeId = pidOf(e.currentTarget); this._save(); this.render(); });
    on("[data-act=add-project]", "click", e => {
      const p = _newProject(e.currentTarget.dataset.newMode || "craft");
      this.projects.push(p); this.activeId = p.id; this._save(); this.render();
    });
    on("[data-act=remove]", "click", async e => {
      e.stopPropagation();
      const pid = pidOf(e.currentTarget);
      const p = this._proj(pid);
      if (!p) return;
      if (p.project.accumulated > 0 || p.bioCycle > 0) {
        const ok = await foundry.applications.api.DialogV2.confirm({ classes: ["warhammer-dbc"], window: { title: "Удалить проект?" }, content: "<p>Накопленный прогресс проекта будет потерян.</p>", rejectClose: false });
        if (!ok) return;
      }
      this.projects = this.projects.filter(x => x.id !== pid);
      if (!this.projects.length) this.projects.push(_newProject());
      if (!this._proj(this.activeId)) this.activeId = this.projects[0].id;
      this._save(); this.render();
    });
    on("[data-cat-group]", "click", e => { this.catGroup[pidOf(e.currentTarget)] = e.currentTarget.dataset.catGroup; this.render(); });
    on("[data-rarity]", "click", e => upd(e.currentTarget, p => { p.rarity = num(e.currentTarget.dataset.rarity); p.baseBank = null; }));
    on("[data-quality]", "click", e => upd(e.currentTarget, p => p.quality = e.currentTarget.dataset.quality));
    on("[data-research]", "click", e => upd(e.currentTarget, p => p.researchKind = e.currentTarget.dataset.research));
    on("[data-step]", "click", e => upd(e.currentTarget, p => {
      const f = e.currentTarget.dataset.field, d = num(e.currentTarget.dataset.step);
      p[f] = f === "assistants" ? Math.max(0, num(p[f]) + d) : num(p[f]) + d;
    }));
    on("[data-act=bank-auto]", "click", e => upd(e.currentTarget, p => p.baseBank = null));
    on("[name=ptitle]", "change", e => upd(e.currentTarget, p => p.title = e.target.value));

    on("[data-mode]", "click", e => upd(e.currentTarget, p => { p.mode = e.currentTarget.dataset.mode; p.skillChoices = {}; p.baseBank = null; }));
    on("[name=crafter]", "change", e => upd(e.currentTarget, p => { p.crafterId = e.target.value; p.skillChoices = {}; }));
    on("[data-cat]", "click", e => upd(e.currentTarget, p => { p.categoryKey = e.currentTarget.dataset.cat; p.skillChoices = {}; p.baseBank = null; }));
    on("[data-slot]", "change", e => upd(e.currentTarget, p => p.skillChoices[Number(e.currentTarget.dataset.slot)] = e.target.value));

    on("[name=research-kind]", "change", e => upd(e.currentTarget, p => p.researchKind = e.target.value));
    on("[name=rarity]", "change", e => upd(e.currentTarget, p => { p.rarity = num(e.target.value); p.baseBank = null; }));
    on("[name=quality]", "change", e => upd(e.currentTarget, p => p.quality = e.target.value));
    on("[name=tool]", "change", e => upd(e.currentTarget, p => p.toolKey = e.target.value));
    on("[name=basebank]", "change", e => upd(e.currentTarget, p => p.baseBank = Math.max(1, num(e.target.value, 1))));
    on("[name=gmmod]", "change", e => upd(e.currentTarget, p => p.gmMod = num(e.target.value)));
    on("[name=assistants]", "change", e => upd(e.currentTarget, p => p.assistants = Math.max(0, num(e.target.value))));
    on("[name=improve]", "change", e => upd(e.currentTarget, p => p.improve = e.target.checked));
    on("[name=monotony]", "change", e => upd(e.currentTarget, p => p.monotony = e.target.checked));

    // Биолаборатория
    on("[name=vat]", "change", e => upd(e.currentTarget, p => p.vatKey = e.target.value));
    on("[name=bio-target]", "change", e => upd(e.currentTarget, p => p.bioTarget = e.target.value));
    on("[name=bio-skill]", "change", e => upd(e.currentTarget, p => p.bioSkill = e.target.value));
    on("[name=bio-implant]", "change", e => upd(e.currentTarget, p => { p.bioImplant = e.target.value; p.bioCycle = 0; p.bioLog = []; }));
    on("[data-act=bio-cycle]", "click", e => this._rollCycle(pidOf(e.currentTarget)));
    on("[data-act=bio-reset]", "click", e => upd(e.currentTarget, p => { p.bioCycle = 0; p.bioLog = []; }));

    on("[data-act=shift]", "click", e => this._rollShift(pidOf(e.currentTarget)));
    on("[data-act=reset]", "click", e => upd(e.currentTarget, p => p.project = { accumulated: 0, shifts: 0, fatigue: 0, log: [] }));
  }


  /**
   * Один цикл роста: 24 часа в чане и тест в конце. Успех продвигает партию,
   * провал портит качество, критический провал уничтожает её целиком.
   */
  async _rollCycle(pid) {
    if (this._rolling) return;
    const proj = this._proj(pid);
    if (!proj) return;
    const crafter = this._crafter(proj);
    if (!crafter) { ui.notifications?.warn("Сначала выберите крафтера."); return; }

    const vm = this._bioVM(proj);
    if (vm.blocked) { ui.notifications?.warn(vm.blocks[0]); return; }
    if (!proj.bioImplant) { ui.notifications?.warn("Выберите, что выращиваем."); return; }

    this._rolling = true;
    try {
      // Тест идёт через I: и Medicae, и обе химические связки книга вешает на Интеллект.
      const skillDef = BIO_TEST_SKILLS.find(k => k.key === proj.bioSkill) || BIO_TEST_SKILLS[0];
      const base = resolveBioSkillBase(crafter, skillDef.key);
      let fatigueMod = 0;
      if ((crafter?.system?.fatigue?.value ?? 0) >= 1) {
        const fRule = talentFatigueRules(crafter);
        if (!fRule.ignorePenalty && !fRule.mentalOnly) fatigueMod = -10;
      }
      const limit = Math.max(1, base + vm.mod + fatigueMod);

      const roll = await new Roll("1d100").evaluate();
      const rv = roll.total;
      const tRes = evalTest(rv, limit, testOpts(crafter, "int"));
      const dos = tRes.success ? tRes.deg : -tRes.deg;

      let outcome, resultQuality = proj.bioTarget, advance = 0;
      if (dos >= 5)       { outcome = BIO_OUTCOMES[0]; advance = 1;
                            if (proj.bioTarget === "poor") resultQuality = "common"; }
      else if (dos >= 1)  { outcome = BIO_OUTCOMES[1]; advance = 1; }
      else if (dos > -5)  { outcome = BIO_OUTCOMES[2]; advance = 1;
                            resultQuality = failQuality(proj.bioTarget); }
      else                { outcome = BIO_OUTCOMES[3]; advance = 0; resultQuality = "—"; }

      const qLbl = BIO_QLBL[resultQuality] || resultQuality;
      proj.bioCycle = outcome.key === "critFail" ? 0 : (proj.bioCycle || 0) + advance;
      proj.bioLog = (proj.bioLog || []).concat([{
        cycle: proj.bioCycle, roll: rv, limit, dos,
        outcome: outcome.label, quality: qLbl
      }]).slice(-50);

      const targetLbl = vm.targets.find(t => t.selected)?.label || "";
      this._fx = { pid, bio: true, dos, rv, limit, ok: dos > 0, crit: outcome.key === "critFail", label: outcome.label };
      const cls = outcome.key.startsWith("crit") ? (dos >= 5 ? "good" : "bad") : (dos >= 1 ? "good" : "mid");
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor: crafter }),
        rolls: [roll],
        sound: CONFIG.sounds?.dice,
        content: `<div class="wh-craft-msg wh-bio-msg">
          <div class="wh-craft-msg-head">${craftIcon("bio")}Цикл роста — ${esc(crafter.name)}</div>
          <div class="wh-bio-msg-what">${esc(proj.bioImplant)} · цель ${esc(targetLbl)}</div>
          <div class="wh-craft-msg-roll">1d100 = <b>${rv}</b> против <b>${limit}</b>
            (${esc(skillDef.label)} ${vm.modSign}${vm.mod}${fatigueMod ? ` · усталость ${fatigueMod}` : ""})</div>
          <div class="wh-bio-msg-out ${cls}"><b>${esc(outcome.label)}</b> · ${Math.abs(dos)} ст. — итог: <b>${esc(qLbl)}</b></div>
          <div class="wh-bio-msg-text">${esc(outcome.text)}</div>
          <div class="wh-bio-msg-cycle">Цикл ${proj.bioCycle} из ${vm.cycles}${proj.bioCycle >= vm.cycles ? " — СБОР УРОЖАЯ" : ""}</div>
        </div>`
      }, chatMode()));
      this._save();
      if (this.rendered) this.render();
    } finally {
      this._rolling = false;
    }
  }

  async _rollShift(pid) {
    if (this._rolling) return;
    const proj = this._proj(pid);
    if (!proj) return;
    const crafter = this._crafter(proj);
    if (!crafter) { ui.notifications?.warn("Сначала выберите крафтера."); return; }
    const R = this._resolve(proj);
    if (R.combined.limit == null) { ui.notifications?.warn("Выберите навык(и) для теста."); return; }

    this._rolling = true;
    try {
      const mono = proj.monotony ? -30 : 0;
      // Каждый ассистент даёт +10 к проверке и +1 Успех ПРИ УСПЕХЕ (стр. 25, 468).
      const assist = Math.max(0, Number(proj.assistants || 0));
      const assistBonus = assist * 10;
      const limit = R.combined.limit + mono + assistBonus;

      // Комбинированный тест — ОДНА проверка против наименьшего Предела (с Unnatural Int).
      const roll = await new Roll("1d100").evaluate();
      const rv = roll.total;
      const tRes = evalTest(rv, limit, testOpts(crafter, "int"));
      const dos = tRes.success ? tRes.deg : -tRes.deg;

      // Ассистенты добавляют Успехи ТОЛЬКО при успешном тесте (стр. 25)!
      const gain = tRes.success ? (tRes.deg + assist) : 0;
      proj.project.shifts += 1;
      proj.project.fatigue += 1;
      proj.project.accumulated += gain;
      const done = proj.project.accumulated >= R.bank;
      proj.project.log = (proj.project.log || []).concat([{ n: proj.project.shifts, rv, limit, dos, gain }]).slice(-30);
      this._fx = { pid, gain, dos, rv, limit, done, ok: tRes.success };

      try {
        const fat = crafter.system.fatigue?.value || 0;
        await crafter.update({ "system.fatigue.value": fat + 1 });
      } catch (e) { console.warn("warhammer-dbc | craft fatigue", e); }

      const skillList = R.combined.rows.map(r => `${esc(r.label)}: ${r.isPrimary ? `<b>${r.total}</b> (лимит)` : `${r.total}`}${r.synergy ? ` +${r.synergy} син.` : ""}`).join("; ");
      const critFailWarn = tRes.critFail
        ? `<div class="wh-craft-roll-line fail"><b>Критический провал!</b> По правилам крафта (стр. 467) теряется 5–15 накопленных Успехов (или портится деталь — по решению ГМа).</div>`
        : "";
      const rollMode = chatMode();
      const msg = applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor: crafter }),
        rolls: [roll],
        sound: CONFIG.sounds?.dice,
        content: `
          <div class="wh-craft-msg">
            <div class="wh-craft-msg-head">${rollIcon("wrench","#6fe6ff")}${proj.mode === "research" ? "Смена исследования" : "Смена крафта"} — ${esc(crafter.name)}</div>
            <div class="wh-craft-roll-line">${skillList}</div>
            <div class="wh-craft-roll-line ${tRes.success ? "ok" : "fail"}">Комбинированный тест: <b>${rv}</b> vs Предел ${limit} → ${tRes.success ? `+${tRes.deg} успеха` : `${dos} (провал)`}</div>
            ${critFailWarn}
            ${assist ? `<div class="wh-craft-roll-line ${tRes.success ? "ok" : ""}">Ассистенты (${assist}): +${assistBonus} к тесту${tRes.success ? `, +${assist} успеха` : " (при провале Успехи не добавляются)"}</div>` : ""}
            <div class="wh-craft-msg-sum ${gain > 0 ? "ok" : "fail"}">Итог смены: <b>+${gain}</b> · Прогресс: <b>${proj.project.accumulated}</b>/${R.bank}${done ? " · <b style='color:#8cf0a0'>ГОТОВО!</b>" : ""}</div>
            <div class="wh-craft-msg-foot">Смена №${proj.project.shifts} · Усталость +1 (крафтеру)${mono ? " · монотонность −30" : ""}${R.mods.fatigueMod ? " · усталость −10" : ""}</div>
          </div>`
      }, rollMode);
      await ChatMessage.create(msg);
      this._save();
      if (this.rendered) this.render();
    } finally {
      this._rolling = false;
    }
  }
}

// ── Синглтон-открытие ───────────────────────────────────────────────────────
let _instance = null;
export function openCraftWorkshop() {
  if (!_instance) _instance = new CraftWorkshop();
  _instance.render({ force: true });
  return _instance;
}
export function refreshCraftWorkshop() { if (_instance?.rendered) _instance.render(); }
