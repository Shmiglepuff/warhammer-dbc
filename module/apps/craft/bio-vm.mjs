// module/apps/craft/bio-vm.mjs
// Расчёт навыка и ViewModel Биолаборатории Друкхари (Ферментный Чан) для Мастерской.

import { resolveSkillTotal } from "../../constants/craft.mjs";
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

/** Каталог биоимплантов для выпадашки: имя, редкость и группа. */
export function buildBioCatalog() {
  return DRUKHARI_BIOIMPLANTS.map(b => {
    const group = b.folderPath?.[1] || "";
    const m = /R\s*(-?\d+)/.exec(b.system?.description || "");
    return {
      key: b.name, label: b.name, group,
      rarity: m ? Number(m[1]) : 0,
      advanced: !/^Обычные$/.test(group) && !/Ферментный/.test(group),
      haemonculi: /Гемункульские/.test(group),
      large: /Рука|Нога|Скелет|Панцирь|Доспех|Брюхо/i.test(b.name)
    };
  });
}

/** Расчёт партии в чане: ресурсы, время, модификатор, запреты. */
export function buildBioVM(proj) {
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
