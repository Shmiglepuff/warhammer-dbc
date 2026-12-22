// module/apps/craft/project-vm.mjs
// Расчёт комбинированного теста, категорий и ViewModel проекта Мастерской (Крафт / Исследование / Био).

import {
  CRAFT_CATEGORIES, CRAFT_QUALITY, CRAFT_TOOLS, RARITY_LABELS, RARITY_ORDER,
  RESEARCH_KINDS, bankFromTable, rarityDiff,
  craftQualityDiff, craftQualityBankMult, detectCraftTalents,
  buildAvailableSkills, findSkillOption, suggestOption,
  computeCombined, bankFor, reqSkillLabel
} from "../../constants/craft.mjs";
import { evaluateFatiguePenalty } from "../../helpers/fatigue.mjs";
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { craftIcon, craftArtIcon } from "../../constants/craft-icons.mjs";
import { buildBioVM } from "./bio-vm.mjs";
import { canControlCraftActor, canEditCraftProject } from "./store.mjs";

export const CAT_GROUPS = [
  { key: "weapon", label: "Оружие", icon: "firearm",
    keys: ["improv", "primWeapon", "firearm", "bolt", "lasWeapon", "lasPlasma", "volkiteGrav", "flamer", "launcher", "grenade", "explosive", "mechWeapon", "chainShock", "powerWeapon", "psychicW", "ammo", "weaponMod"] },
  { key: "armor", label: "Броня и щиты", icon: "armor", keys: ["armor", "powerArmor", "exoSuit", "armorMod", "shield", "warpShield"] },
  { key: "gear", label: "Снаряжение", icon: "gear", keys: ["gear", "tools", "systems"] },
  { key: "body", label: "Импланты и химия", icon: "bionics", keys: ["bionics", "cyber", "chem"] },
  { key: "machine", label: "Машины", icon: "tracked", keys: ["wheeled", "tracked", "walker", "flyer", "skimmer", "demonHull"] },
  { key: "xenos", label: "Ксенотех и Ковен", icon: "psychicW", keys: ["wraithboneGear", "eldarRunes", "drukhariCraft", "haemFleshcraft"] }
];

const MODE_META = {
  craft:    { label: "Крафт",          icon: "craft" },
  research: { label: "Исследование",   icon: "research" },
  bio:      { label: "Биолаборатория", icon: "bio" }
};

export function crafterChoices() {
  return (game.actors || [])
    .filter(a => a.type === "character" && a.system?.craftAvailable && (game.user.isGM || a.isOwner))
    .map(a => ({ id: a.id, name: a.name }))
    .sort((x, y) => x.name.localeCompare(y.name, "ru"));
}

function _isHaemSpecialtyOpt(opt) {
  if (!opt) return false;
  if (opt.value === "skill:medicae") return true;
  if (opt.value.startsWith("group:scholasticLore:") && /chymistry|хим/i.test(opt.spec || opt.label || "")) return true;
  if (opt.value.startsWith("group:trade:") && /chymist|хим/i.test(opt.spec || opt.label || "")) return true;
  return false;
}

export function resolveCraftProject(app, proj) {
  const isResearch = proj.mode === "research";
  const crafter = app._crafter(proj);
  const category = CRAFT_CATEGORIES.find(c => c.key === proj.categoryKey);
  const reqs = app._reqs(proj, category);
  const available = buildAvailableSkills(crafter, isResearch, reqs);
  const talents = detectCraftTalents(crafter);

  const slots = reqs.map((req, i) => {
    const saved = proj.skillChoices?.[i];
    const value = (saved && findSkillOption(available, saved)) ? saved : suggestOption(available, req);
    return {
      idx: i, suggestion: reqSkillLabel(req), value,
      options: available.map(o => ({ value: o.value, label: o.label, selected: o.value === value }))
    };
  });
  let masterEngApplied = false;
  const selectedOpts = slots.map(s => {
    const opt = findSkillOption(available, s.value);
    if (!opt) return null;
    if (talents.masterEngineseer && opt.value === "skill:techUse") {
      masterEngApplied = true;
      return { ...opt, total: opt.total + 10, masterEngBonus: true };
    }
    return opt;
  });

  const validSelected = selectedOpts.filter(Boolean);
  const rawToolMod = (CRAFT_TOOLS.find(t => t.key === proj.toolKey)?.mod) ?? 0;
  // Лаборатория Гемункула (Друкхари стр. 63): +60 крафт/исследование, +80 если все навыки — Medicae / Chymistry / Chymist.
  const haemSpecBonus = proj.toolKey === "haemLab" && validSelected.length > 0 && validSelected.every(_isHaemSpecialtyOpt);
  const baseToolMod = haemSpecBonus ? 80 : rawToolMod;
  // Талант Фабрикатор (корбук стр. 101): удваивает положительный бонус инструментов.
  const fabricatorApplied = Boolean(talents.fabricator && baseToolMod > 0);
  const toolMod = fabricatorApplied ? baseToolMod * 2 : baseToolMod;

  // Певец Кости (Аэльдари стр. 297): +5 × бPR (при бPR > 0) и −30 при наличии Ментального расстройства.
  const usesBonesinger = Boolean(category?.bonesinger) && validSelected.some(o => /bonesinger|певец\s*кости/i.test(o.spec || o.label || ""));
  const bonesingerPrMod = (usesBonesinger && talents.basePR > 0) ? talents.basePR * 5 : 0;
  const bonesingerDisorderMod = (usesBonesinger && talents.hasMentalDisorder) ? -30 : 0;
  const bonesingerMod = bonesingerPrMod + bonesingerDisorderMod;

  const rarityMod  = isResearch ? 0 : rarityDiff(proj.rarity);
  const qualityMod = isResearch ? 0 : craftQualityDiff(proj.quality, category);
  // Аэльдари стр. 126 / Друкхари стр. 110: предметы нельзя улучшать до Arts.Q; в Исследовании улучшения нет.
  const improveActive = !isResearch && Boolean(proj.improve) && proj.quality !== "artisan";
  const improveMod = improveActive ? -20 : 0;
  // Талант Медленная смена (корбук стр. 101): +4 ч работы → +30 и Преимущество.
  const slowShiftActive = !isResearch && Boolean(proj.slowShift) && talents.slowShift;
  const talentMod = slowShiftActive ? 30 : 0;

  const baseMods = { rarityMod, qualityMod, toolMod, gmMod: Number(proj.gmMod || 0), improveMod, fatigueMod: 0, talentMod, bonesingerMod };
  const preCombined = computeCombined(selectedOpts, baseMods);
  const limitingChar = preCombined.primary?.char || "int";
  const fatigueInfo = evaluateFatiguePenalty(crafter, limitingChar);
  const fatigueMod = fatigueInfo.penalty || 0;
  const mods = { ...baseMods, fatigueMod };
  const combined = fatigueMod ? computeCombined(selectedOpts, mods) : preCombined;

  // Аэльдари стр. 126: при создании Arts.Q бонусы ассистентов не применяются.
  const assistRaw = Math.max(0, Number(proj.assistants || 0));
  const assistEffective = (!isResearch && proj.quality === "artisan") ? 0 : assistRaw;
  // Талант Трудоголик (корбук стр. 101): игнорирует штраф −30 за монотонность.
  const monotonyEffective = Boolean(proj.monotony) && !talents.workaholic;

  const tableBank = isResearch ? null : bankFromTable(category, proj.rarity);
  const notCraftable = !isResearch && tableBank === null && proj.baseBank == null;
  const baseBank = proj.baseBank ?? (isResearch ? 20 : (tableBank ?? 10));
  const machineSize = Math.max(0, Number(proj.machineSize || 0));
  const bank = bankFor(baseBank, proj.quality, improveActive, { category, machineSize, research: isResearch });

  return {
    category, available, slots, combined, mods, bank, baseBank, tableBank, notCraftable,
    machineNote: !!category?.machine && !isResearch, machineSize, crafter, isResearch,
    talents, limitingChar, fatigueInfo, improveActive, slowShiftActive,
    assistRaw, assistEffective, monotonyEffective,
    baseToolMod, haemSpecBonus, fabricatorApplied, masterEngApplied,
    bonesingerMod, bonesingerPrMod, bonesingerDisorderMod
  };
}

function _computeShiftExpectation(shiftLimit, crafter, limitingChar, assistEffective, advantage) {
  if (shiftLimit == null || shiftLimit <= 0) return { chance: 0, expectedGain: 0 };
  const opts = testOpts(crafter, limitingChar);
  let okCount = 0;
  const gains = [];
  for (let r = 1; r <= 100; r++) {
    const t = evalTest(r, shiftLimit, opts);
    if (t.success) {
      okCount++;
      gains.push(t.deg + assistEffective);
    } else {
      gains.push(0);
    }
  }
  const p = okCount / 100;
  if (!advantage) {
    const expectedGain = gains.reduce((s, g) => s + g, 0) / 100;
    return { chance: okCount, expectedGain };
  }
  // Преимущество (2d100, берём лучший): P(успех) = 1 - (1 - p)^2; E[max(G1,G2)] по отсортированной выборке.
  gains.sort((a, b) => a - b);
  let weighted = 0;
  for (let i = 0; i < 100; i++) weighted += (2 * i + 1) * gains[i];
  return {
    chance: Math.round((1 - (1 - p) * (1 - p)) * 100),
    expectedGain: weighted / 10000
  };
}

export function buildProjectVM(app, proj, qualityShort) {
  const R = resolveCraftProject(app, proj);
  const crafterName = R.crafter?.name || "";
  const catLabel = proj.mode === "research" ? "Исследование"
    : proj.mode === "bio" ? (proj.bioImplant || "Ферментный Чан")
    : (R.category?.label || "");
  const accum = proj.project.accumulated;
  const pct = Math.max(0, Math.min(100, Math.round((accum / R.bank) * 100)));

  const testRows = R.slots.map((s, i) => {
    const row = R.combined.rows[i] || {};
    return {
      idx: i, options: s.options, suggestion: s.suggestion,
      total: row.total, rankBonus: row.rankBonus, synergy: row.synergy, isPrimary: row.isPrimary, contrib: row.contrib
    };
  });

  const limit = R.combined.limit;
  const crafter = R.crafter;
  const grpKey = app.catGroup[proj.id] || CAT_GROUPS.find(g => g.keys.includes(proj.categoryKey))?.key || "weapon";
  const catByKey = Object.fromEntries(CRAFT_CATEGORIES.map(c => [c.key, c]));
  const catGroups = CAT_GROUPS.map(g => ({
    key: g.key, label: g.label, icon: craftArtIcon(`grp-${g.key}`, g.icon), active: g.key === grpKey,
    hasSel: g.keys.includes(proj.categoryKey),
    cats: g.keys.filter(k => catByKey[k]).map(k => ({ key: k, label: catByKey[k].label, icon: craftArtIcon(k, catByKey[k].icon), selected: k === proj.categoryKey }))
  }));
  const rarityStrip = RARITY_ORDER.map(v => {
    const b = R.category ? bankFromTable(R.category, v) : null;
    return { v, label: RARITY_LABELS[String(v)], bank: b, none: b === null, selected: v === proj.rarity, t: v + 5 };
  });
  const mode = MODE_META[proj.mode] || MODE_META.craft;
  const assistN = R.assistEffective;
  const shiftLimit = limit == null ? null : limit + (R.monotonyEffective ? -30 : 0) + assistN * 10;

  const limitParts = [];
  const leadRow = R.combined.primary;
  if (leadRow) {
    limitParts.push({ label: `${leadRow.label} (лимитирующий)`, val: leadRow.total, cls: "lead" });
    if (leadRow.synergy) limitParts.push({ label: `Синергия: ${leadRow.label}`, val: leadRow.synergy, cls: "syn" });
  }
  if (R.mods.rarityMod) limitParts.push({ label: `Редкость R${proj.rarity}`, val: R.mods.rarityMod, cls: "gm" });
  if (R.mods.qualityMod) limitParts.push({ label: `Качество (${qualityShort[proj.quality] || proj.quality})`, val: R.mods.qualityMod, cls: "imp" });
  if (R.mods.toolMod) {
    const toolLbl = R.fabricatorApplied
      ? (R.haemSpecBonus ? "Лаб. Гемункула (+80 × Фабрикатор)" : "Инструменты (Фабрикатор ×2)")
      : (R.haemSpecBonus ? "Лаборатория Гемункула (хим./мед.)" : "Инструменты");
    limitParts.push({ label: toolLbl, val: R.mods.toolMod, cls: "tool" });
  }
  if (R.bonesingerPrMod) limitParts.push({ label: `Певец Кости (+5×бPR ${R.talents.basePR})`, val: R.bonesingerPrMod, cls: "syn" });
  if (R.bonesingerDisorderMod) limitParts.push({ label: "Певец Кости (Мент. расстройство)", val: R.bonesingerDisorderMod, cls: "mono" });
  if (R.slowShiftActive) limitParts.push({ label: "Медленная смена (+4 ч, Преим.)", val: 30, cls: "ast" });
  if (R.mods.gmMod) limitParts.push({ label: "Мод. ГМа", val: R.mods.gmMod, cls: "gm" });
  if (R.mods.improveMod) limitParts.push({ label: "Улучшение", val: R.mods.improveMod, cls: "imp" });
  if (R.mods.fatigueMod) limitParts.push({ label: R.fatigueInfo?.reason || "Усталость", val: R.mods.fatigueMod, cls: "mono" });
  if (assistN) limitParts.push({ label: `Ассистенты ×${assistN}`, val: assistN * 10, cls: "ast" });
  if (R.monotonyEffective) limitParts.push({ label: "Монотонность", val: -30, cls: "mono" });
  const posSum = limitParts.reduce((s, x) => s + Math.max(0, x.val), 0) || 1;
  for (const x of limitParts) { x.w = Math.max(2, Math.abs(x.val) / posSum * 100).toFixed(1); x.neg = x.val < 0; x.sign = x.val > 0 ? "+" : ""; }

  const log = (proj.project.log || []).slice(-14);
  const maxGain = Math.max(3, ...log.map(l => l.gain));
  const shiftBars = log.map(l => ({ ...l, h: Math.max(6, Math.round(l.gain / maxGain * 100)), ok: l.dos > 0 }));
  const last = shiftBars[shiftBars.length - 1] || null;

  const C = 326.7;
  const ringDash = (C * Math.min(1, accum / R.bank)).toFixed(1);
  const exp = _computeShiftExpectation(shiftLimit, crafter, R.limitingChar, assistN, R.slowShiftActive);
  const chance = exp.chance;
  const shiftsLeft = (accum >= R.bank) ? 0 : (exp.expectedGain > 0 ? Math.ceil((R.bank - accum) / exp.expectedGain) : null);

  const talentBadges = [];
  if (R.talents.fabricator) talentBadges.push({ label: "Фабрикатор", tip: "Положительный бонус инструментов удваивается (корбук стр. 101)." });
  if (R.talents.workaholic) talentBadges.push({ label: "Трудоголик", tip: "Игнорирует штраф −30 за монотонную работу (корбук стр. 101)." });
  if (R.talents.safetyPrecautions) talentBadges.push({ label: "Техника Безопасности", tip: "Критический провал при крафте не уничтожает 5–15 накопленных Успехов (корбук стр. 101)." });
  if (R.talents.slowShift) talentBadges.push({ label: "Медленная смена", tip: "Доступен режим +4 ч работы: +30 к тесту и Преимущество (корбук стр. 101)." });
  if (R.masterEngApplied) talentBadges.push({ label: "Мастер-Технопровидец (+10)", tip: "+10 к Tech-Use уже учтён в комбинированном тесте." });
  if (R.talents.prototyping) talentBadges.push({ label: "Прототипирование", tip: "При улучшении собственных изделий штраф −20 не применяется (внесите +20 в Мод. ГМа)." });
  if (R.talents.locum) talentBadges.push({ label: "Локум", tip: "Работа в паре на одном проекте: ассистент может подменять мастера без потери ритма." });
  if (R.bonesingerPrMod) talentBadges.push({ label: `Певец Кости (+${R.bonesingerPrMod})`, tip: "+5 за каждую единицу бPR при работе с психокостью (Аэльдари стр. 297)." });

  const toolIdx = CRAFT_TOOLS.findIndex(t => t.key === proj.toolKey);
  const choices = crafterChoices();
  if (crafter && !choices.some(c => c.id === crafter.id)) {
    choices.push({ id: crafter.id, name: crafter.name });
  }
  const canEdit = canEditCraftProject(proj);
  const canRoll = Boolean(crafter && canControlCraftActor(crafter) && (proj.mode === "bio" || !R.notCraftable));
  const machineMult = R.machineNote ? Math.max(1, R.machineSize + 1) : 1;
  return {
    modeKey: proj.mode,
    canEdit, canRoll,
    limitParts, shiftBars, last, ringDash, ringC: C, chance,
    needleDeg: (-90 + chance * 1.8).toFixed(1),
    shiftsLeft,
    toolTiers: CRAFT_TOOLS.map((t, i) => ({ key: t.key, label: t.label, mod: t.mod, on: i <= toolIdx, sel: i === toolIdx })),
    qualityStars: { poor: 0, common: 1, good: 2, best: 3, artisan: 4 },
    modeLabel: mode.label, modeIcon: craftIcon(mode.icon),
    active: proj.id === app.activeId,
    crafterName: crafter?.name || "", crafterImg: crafter?.img || "icons/svg/mystery-man.svg",
    crafterFatigue: crafter?.system?.fatigue?.value ?? null,
    catGroups, rarityStrip, rarityLabel: RARITY_LABELS[String(proj.rarity)] || "",
    catLabel, catIcon: R.category ? craftIcon(R.category.icon) : "",
    qualitySeg: Object.entries(CRAFT_QUALITY).map(([k, q], i) => {
      const mult = craftQualityBankMult(k, R.category);
      const diff = craftQualityDiff(k, R.category);
      const diffStr = diff > 0 ? `+${diff}` : String(diff);
      return {
        k, short: qualityShort[k] || k, mult, diff,
        label: `${q.label} (${diffStr} к тесту, Банк ×${mult})`,
        selected: k === proj.quality,
        stars: Array.from({ length: 4 }, (_, j) => j < i)
      };
    }),
    tableBank: R.tableBank, bankManual: proj.baseBank != null,
    toolNote: CRAFT_TOOLS.find(t => t.key === proj.toolKey)?.note || "",
    assistBonus: assistN * 10,
    assistEffective: assistN,
    artisanBlocksImprove: !R.isResearch && proj.quality === "artisan",
    artisanBlocksAssist: !R.isResearch && proj.quality === "artisan" && R.assistRaw > 0,
    workaholicActive: Boolean(proj.monotony && R.talents.workaholic),
    improveActive: R.improveActive,
    slowShift: Boolean(proj.slowShift),
    canSlowShift: R.talents.slowShift && !R.isResearch,
    talentBadges,
    machineSize: R.machineSize,
    machineMult,
    shiftLimit,
    hasShiftLimit: shiftLimit != null,
    id: proj.id, collapsed: proj.collapsed,
    title: proj.title,
    autoTitle: `${proj.mode === "research" ? "Исследование" : proj.mode === "bio" ? "Биолаборатория" : "Крафт"}${crafterName ? " · " + crafterName : ""}${catLabel ? " · " + catLabel : ""}`,
    summary: proj.mode === "bio" ? `цикл ${proj.bioCycle || 0}` : `${accum}/${R.bank}`,
    isCraft: proj.mode === "craft", isResearch: proj.mode === "research",
    isBio: proj.mode === "bio", bio: proj.mode === "bio" ? buildBioVM(proj, crafter) : null,

    crafters: choices, crafterId: proj.crafterId, hasCrafter: !!R.crafter,
    noCrafters: choices.length === 0,

    categories: CRAFT_CATEGORIES.map(c => ({ key: c.key, label: c.label, icon: craftArtIcon(c.key, c.icon), selected: c.key === proj.categoryKey })),
    categoryAlt: R.category?.alt || "",
    researchKinds: RESEARCH_KINDS.map(k => ({ ...k, icon: craftArtIcon(`res-${k.key}`, "research"), selected: k.key === proj.researchKind })),

    rarity: proj.rarity,
    rarityOptions: RARITY_ORDER.map(v => ({ v, l: RARITY_LABELS[String(v)], selected: v === proj.rarity })),
    qualityOptions: Object.entries(CRAFT_QUALITY).map(([k, q]) => ({ k, label: q.label, mult: craftQualityBankMult(k, R.category), selected: k === proj.quality })),
    tools: CRAFT_TOOLS.map(t => ({ ...t, selected: t.key === proj.toolKey })),

    gmMod: proj.gmMod, assistants: proj.assistants, improve: proj.improve, monotony: proj.monotony,
    baseBankVal: R.baseBank, machineNote: R.machineNote, notCraftable: R.notCraftable,

    testRows, limit,
    limitCls: shiftLimit == null || shiftLimit <= 0 ? "bad" : shiftLimit >= 50 ? "good" : shiftLimit >= 20 ? "mid" : "bad",
    toolModVal: R.mods.toolMod, gmModVal: R.mods.gmMod, improveMod: R.mods.improveMod,

    bank: R.bank, accumulated: accum, shifts: proj.project.shifts, fatigue: proj.project.fatigue,
    pct, done: accum >= R.bank
  };
}
