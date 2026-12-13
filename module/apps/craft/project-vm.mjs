// module/apps/craft/project-vm.mjs
// Расчёт комбинированного теста, категорий и ViewModel проекта Мастерской (Крафт / Исследование / Био).

import {
  CRAFT_CATEGORIES, CRAFT_QUALITY, CRAFT_TOOLS, RARITY_LABELS, RARITY_ORDER,
  RESEARCH_KINDS, bankFromTable, rarityDiff,
  buildAvailableSkills, findSkillOption, suggestOption,
  computeCombined, bankFor, reqSkillLabel
} from "../../constants/craft.mjs";
import { talentFatigueRules } from "../../constants/talent-mechanics.mjs";
import { craftIcon, craftArtIcon } from "../../constants/craft-icons.mjs";
import { buildBioVM } from "./bio-vm.mjs";
import { canControlCraftActor, canEditCraftProject } from "./store.mjs";

const CAT_GROUPS = [
  { key: "weapon", label: "Оружие", icon: "firearm",
    keys: ["improv", "primWeapon", "firearm", "bolt", "lasPlasma", "flamer", "launcher", "grenade", "explosive", "mechWeapon", "chainShock", "powerWeapon", "psychicW", "ammo", "weaponMod"] },
  { key: "armor", label: "Броня и щиты", icon: "armor", keys: ["armor", "powerArmor", "exoSuit", "armorMod", "shield"] },
  { key: "gear", label: "Снаряжение", icon: "gear", keys: ["gear", "tools", "systems"] },
  { key: "body", label: "Импланты и химия", icon: "bionics", keys: ["bionics", "cyber", "chem"] },
  { key: "machine", label: "Машины", icon: "tracked", keys: ["wheeled", "tracked", "walker", "flyer", "skimmer", "demonHull"] }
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

export function resolveCraftProject(app, proj) {
  const isResearch = proj.mode === "research";
  const crafter = app._crafter(proj);
  const category = CRAFT_CATEGORIES.find(c => c.key === proj.categoryKey);
  const available = buildAvailableSkills(crafter, isResearch);
  const reqs = app._reqs(proj, category);

  const slots = reqs.map((req, i) => {
    const value = proj.skillChoices[i] ?? suggestOption(available, req);
    return {
      idx: i, suggestion: reqSkillLabel(req), value,
      options: available.map(o => ({ value: o.value, label: o.label, selected: o.value === value }))
    };
  });
  const selectedOpts = slots.map(s => findSkillOption(available, s.value));

  const toolMod    = (CRAFT_TOOLS.find(t => t.key === proj.toolKey)?.mod) ?? 0;
  const rarityMod  = isResearch ? 0 : rarityDiff(proj.rarity);
  const qualityMod = isResearch ? 0 : (CRAFT_QUALITY[proj.quality]?.diff ?? 0);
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

  return {
    category, available, slots, combined, mods, bank, baseBank, tableBank, notCraftable,
    machineNote: !!category?.machine && !isResearch, crafter, isResearch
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
  const assistN = Math.max(0, Number(proj.assistants || 0));
  const shiftLimit = limit == null ? null : limit + (proj.monotony ? -30 : 0) + assistN * 10;

  const limitParts = [];
  const leadRow = R.combined.primary;
  if (leadRow) {
    limitParts.push({ label: `${leadRow.label} (лимитирующий)`, val: leadRow.total, cls: "lead" });
    if (leadRow.synergy) limitParts.push({ label: `Синергия: ${leadRow.label}`, val: leadRow.synergy, cls: "syn" });
  }
  if (R.mods.rarityMod) limitParts.push({ label: `Редкость R${proj.rarity}`, val: R.mods.rarityMod, cls: "gm" });
  if (R.mods.qualityMod) limitParts.push({ label: `Качество (${qualityShort[proj.quality] || proj.quality})`, val: R.mods.qualityMod, cls: "imp" });
  if (R.mods.toolMod) limitParts.push({ label: "Инструменты", val: R.mods.toolMod, cls: "tool" });
  if (R.mods.gmMod) limitParts.push({ label: "Мод. ГМа", val: R.mods.gmMod, cls: "gm" });
  if (R.mods.improveMod) limitParts.push({ label: "Улучшение", val: R.mods.improveMod, cls: "imp" });
  if (R.mods.fatigueMod) limitParts.push({ label: "Усталость", val: R.mods.fatigueMod, cls: "mono" });
  if (assistN) limitParts.push({ label: `Ассистенты ×${assistN}`, val: assistN * 10, cls: "ast" });
  if (proj.monotony) limitParts.push({ label: "Монотонность", val: -30, cls: "mono" });
  const posSum = limitParts.reduce((s, x) => s + Math.max(0, x.val), 0) || 1;
  for (const x of limitParts) { x.w = Math.max(2, Math.abs(x.val) / posSum * 100).toFixed(1); x.neg = x.val < 0; x.sign = x.val > 0 ? "+" : ""; }

  const log = (proj.project.log || []).slice(-14);
  const maxGain = Math.max(3, ...log.map(l => l.gain));
  const shiftBars = log.map(l => ({ ...l, h: Math.max(6, Math.round(l.gain / maxGain * 100)), ok: l.dos > 0 }));
  const last = log[log.length - 1] || null;

  const C = 326.7;
  const ringDash = (C * Math.min(1, accum / R.bank)).toFixed(1);
  const chance = shiftLimit == null ? 0 : Math.max(0, Math.min(100, shiftLimit));
  const toolIdx = CRAFT_TOOLS.findIndex(t => t.key === proj.toolKey);
  const choices = crafterChoices();
  if (crafter && !choices.some(c => c.id === crafter.id)) {
    choices.push({ id: crafter.id, name: crafter.name });
  }
  const canEdit = canEditCraftProject(proj);
  const canRoll = Boolean(crafter && canControlCraftActor(crafter));
  return {
    modeKey: proj.mode,
    canEdit, canRoll,
    limitParts, shiftBars, last, ringDash, ringC: C, chance,
    needleDeg: (-90 + chance * 1.8).toFixed(1),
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
    active: proj.id === app.activeId,
    crafterName: crafter?.name || "", crafterImg: crafter?.img || "icons/svg/mystery-man.svg",
    crafterFatigue: crafter?.system?.fatigue?.value ?? null,
    catGroups, rarityStrip, rarityLabel: RARITY_LABELS[String(proj.rarity)] || "",
    catLabel, catIcon: R.category ? craftIcon(R.category.icon) : "",
    qualitySeg: Object.entries(CRAFT_QUALITY).map(([k, q], i) => ({
      k, short: qualityShort[k] || k, mult: q.bankMult, label: q.label, selected: k === proj.quality,
      stars: Array.from({ length: 4 }, (_, j) => j < i)
    })),
    tableBank: R.tableBank, bankManual: proj.baseBank != null,
    toolNote: CRAFT_TOOLS.find(t => t.key === proj.toolKey)?.note || "",
    assistBonus: assistN * 10,
    shiftLimit,
    id: proj.id, collapsed: proj.collapsed,
    title: proj.title,
    autoTitle: `${proj.mode === "research" ? "Исследование" : proj.mode === "bio" ? "Биолаборатория" : "Крафт"}${crafterName ? " · " + crafterName : ""}${catLabel ? " · " + catLabel : ""}`,
    summary: proj.mode === "bio" ? `цикл ${proj.bioCycle || 0}` : `${accum}/${R.bank}`,
    isCraft: proj.mode === "craft", isResearch: proj.mode === "research",
    isBio: proj.mode === "bio", bio: proj.mode === "bio" ? buildBioVM(proj) : null,

    crafters: choices, crafterId: proj.crafterId, hasCrafter: !!R.crafter,
    noCrafters: choices.length === 0,

    categories: CRAFT_CATEGORIES.map(c => ({ key: c.key, label: c.label, icon: craftArtIcon(c.key, c.icon), selected: c.key === proj.categoryKey })),
    categoryAlt: R.category?.alt || "",
    researchKinds: RESEARCH_KINDS.map(k => ({ ...k, icon: craftArtIcon(`res-${k.key}`, "research"), selected: k.key === proj.researchKind })),

    rarity: proj.rarity,
    rarityOptions: RARITY_ORDER.map(v => ({ v, l: RARITY_LABELS[String(v)], selected: v === proj.rarity })),
    qualityOptions: Object.entries(CRAFT_QUALITY).map(([k, q]) => ({ k, label: q.label, mult: q.bankMult, selected: k === proj.quality })),
    tools: CRAFT_TOOLS.map(t => ({ ...t, selected: t.key === proj.toolKey })),

    gmMod: proj.gmMod, assistants: proj.assistants, improve: proj.improve, monotony: proj.monotony,
    baseBankVal: R.baseBank, machineNote: R.machineNote, notCraftable: R.notCraftable,

    testRows, limit,
    limitCls: shiftLimit == null ? "bad" : shiftLimit >= 50 ? "good" : shiftLimit >= 20 ? "mid" : "bad",
    toolModVal: R.mods.toolMod, gmModVal: R.mods.gmMod, improveMod: R.mods.improveMod,

    bank: R.bank, accumulated: accum, shifts: proj.project.shifts, fatigue: proj.project.fatigue,
    pct, done: accum >= R.bank
  };
}
