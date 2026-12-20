// module/apps/craft/bio-vm.mjs
// Расчёт навыка и ViewModel Биолаборатории Друкхари (Ферментный Чан) для Мастерской.

import { resolveSkillTotal } from "../../constants/craft.mjs";
import { SKILL_RANKS } from "../../constants/characteristics.mjs";
import {
  VAT_QUALITY, BIO_TARGET_QUALITY, BIO_TEST_SKILLS, BIO_OUTCOMES,
  VAT_ENTRY_REQ, TEMPLATE_RESEARCH, vatPlan, templateSuccesses
} from "../../constants/bio-lab.mjs";
import { DRUKHARI_BIOIMPLANTS } from "../../constants/drukhari-bio.mjs";

export const BIO_QLBL = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q", artisan: "Arts.Q" };

const BIO_SKILL_REQ = {
  medicae:   { skill: "medicae" },
  chymistry: { group: "scholasticLore", spec: "Chymistry" },
  chymist:   { group: "trade", spec: "Chymist" }
};

function _resolveSingleBioTotal(crafter, req) {
  const resolved = resolveSkillTotal(crafter, req);
  if (resolved?.total != null && Number.isFinite(Number(resolved.total))) {
    return Number(resolved.total);
  }
  const intVal = Number(crafter?.system?.characteristics?.int?.total ?? 25);
  return intVal - 20;
}

/**
 * Разрешить базовый порог навыка Биолаборатории (Друкхари стр. 150):
 * • "medicae" — Medicae (I)
 * • "chymistryAndChymist" — комбинированный тест Schol. Lore (Chymistry)(I) + Trade (Chymist)(I) по меньшему порогу
 * • "chymistry" / "chymist" — сохранены для обратной совместимости
 */
export function resolveBioSkillBase(crafter, bioSkillKey) {
  if (bioSkillKey === "chymistryAndChymist") {
    const tChymistry = _resolveSingleBioTotal(crafter, BIO_SKILL_REQ.chymistry);
    const tChymist = _resolveSingleBioTotal(crafter, BIO_SKILL_REQ.chymist);
    return Math.min(tChymistry, tChymist);
  }
  const req = BIO_SKILL_REQ[bioSkillKey] || BIO_SKILL_REQ.medicae;
  return _resolveSingleBioTotal(crafter, req);
}

/**
 * Проверка допуска к Ферментному Чану (Друкхари стр. 149):
 * требуются Medicae+10, Scholastic Lore (Chymistry)+0 и Trade (Chymist)+0.
 * При отсутствии подготовки чан используется с Помехой (disadvantage).
 */
export function checkBioEntryReqs(crafter) {
  if (!crafter) return { ok: true, missing: [] };
  const missing = [];
  const medRank = crafter.system?.skills?.medicae?.rank ?? "untrained";
  const medBonus = SKILL_RANKS[medRank]?.bonus ?? -20;
  if (medBonus < 10) missing.push("Medicae+10");
  if (!resolveSkillTotal(crafter, BIO_SKILL_REQ.chymistry).trained) missing.push("Schol. Lore (Chymistry)+0");
  if (!resolveSkillTotal(crafter, BIO_SKILL_REQ.chymist).trained) missing.push("Trade (Chymist)+0");
  return { ok: missing.length === 0, missing };
}

/** Каталог биоимплантов для выпадашки: имя, редкость и группа (исключает сам Ферментный Чан). */
export function buildBioCatalog() {
  return DRUKHARI_BIOIMPLANTS
    .filter(b => !/Ферментный/i.test(b.folderPath?.[1] || "") && !/Enzyme Vat|Ферментный Чан/i.test(String(b.name || "")))
    .map(b => {
      const group = b.folderPath?.[1] || "";
      const m = /R\s*(-?\d+)/.exec(b.system?.description || "");
      return {
        key: b.name, label: b.name, group,
        rarity: m ? Number(m[1]) : 0,
        advanced: !/^Обычные$/.test(group),
        haemonculi: /Гемункульские/.test(group),
        large: /Рука|Нога|Скелет|Панцирь|Доспех|Брюхо/i.test(b.name)
      };
    });
}

/** Расчёт партии в чане: ресурсы, время, модификатор, запреты и проверка допуска. */
export function buildBioVM(proj, crafter = null) {
  const catalog = buildBioCatalog();
  const sel = catalog.find(c => c.key === proj.bioImplant) || null;
  const rarity     = sel ? sel.rarity : Number(proj.rarity) || 0;
  const advanced   = sel ? sel.advanced   : !!proj.bioAdvanced;
  const large      = sel ? sel.large      : !!proj.bioLarge;
  const haemonculi = sel ? sel.haemonculi : !!proj.bioHaem;

  const plan = vatPlan({
    vatKey: proj.vatKey, target: proj.bioTarget,
    rarity, advanced, large, haemonculi, gmMod: proj.gmMod
  });

  const entryCheck = checkBioEntryReqs(crafter);
  const normSkill = (proj.bioSkill === "chymistry" || proj.bioSkill === "chymist") ? "chymistryAndChymist" : (proj.bioSkill || "medicae");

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
    skills: BIO_TEST_SKILLS.map(k => ({ ...k, selected: k.key === normSkill })),
    biomass: plan.biomass, solution: plan.solution, freeSolution: plan.freeSolution,
    needTemplate: plan.needTemplate, cycles: plan.cycles, hours: plan.hours,
    mod: plan.mod, modSign: plan.mod >= 0 ? "+" : "",
    rerolls: plan.rerolls, blocks: plan.blocks, blocked: plan.blocks.length > 0,
    hasDisadvantage: !entryCheck.ok,
    entryMissing: entryCheck.missing.join(", "),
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
