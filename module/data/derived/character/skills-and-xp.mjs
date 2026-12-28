import { modifier as aet } from "../../../constants/necrons/runtime.mjs";
import { xpCost } from "../../../helpers/xp-cost.mjs";
// module/data/derived/character/skills-and-xp.mjs
// Stage 8: навыки (с обязательным сбросом sk.miscBonus = 0 перед Ооазепоксом),
// групповые навыки, подсчёт опыта и производный ключ/имя родного мира
// (без мутации сохраняемого system.bio.homeworld).

import { SKILL_RANKS } from "../../../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../../constants/skills.mjs";
import { actorHomeworldKey, homeworldByKey } from "../../../constants/homeworlds.mjs";
import { fastLearnerPctFromTraits } from "../../../constants/fast-learner.mjs";
import { servitorTask, taskSkillModifier } from "../../../mechanicum/servitor-task.mjs";

export function prepareSkillsAndXp(ctx) {
  const { actor, system, buckets, chars, diseaseAcrobaticsMod, frameState } = ctx;

  // ── Навыки ────────────────────────────────────────────────────────────
  const skills = system.skills || {};
  const task = servitorTask(actor);
  for (const [key, sk] of Object.entries(skills)) {
    const def     = SKILLS_DEF[key];
    // Самехский сервитор Искупления (Механикум, таблица навыков, прим. 1)
    // опирается на Восприятие при Tech-Use, включая ранние копии из бестиария.
    const samech = key === "techUse" && (actor?.flags?.["warhammer-dbc"]?.servitor?.base === "redemption"
      || buckets.trait?.some(t => t.name === "Грабители Руин"));
    if (samech) sk.testChar = "per";
    const charVal = def ? (chars[sk.testChar || def.char]?.total ?? 0) : 0;
    let misc      = (key === "acrobatics") ? diseaseAcrobaticsMod : 0;
    // Безусловные модификаторы Фреймов Механикум (DoomBC Core, стр. 273):
    // Эксплоратор (+30 Awareness при активных системах), Ремесленник (−10 Уклонение, снимается Максимусом).
    if (key === "awareness" && frameState?.baseFrame === "explorator" && frameState.exploratorActive) {
      misc += 30;
    }
    if (key === "dodge" && frameState?.baseFrame === "artisan" && !frameState.penaltiesNegated) {
      misc -= 10;
    }
    if (task) misc += taskSkillModifier(task, key);
    misc += aet(actor,"skill."+key);
    sk.miscBonus  = misc;
    sk.total      = charVal + (SKILL_RANKS[sk.rank]?.bonus ?? -20) + misc;
  }

  // ── Групповые навыки ──────────────────────────────────────────────────
  const groupSkills = system.groupSkills || {};
  for (const [groupKey, entries] of Object.entries(groupSkills)) {
    if (!Array.isArray(entries)) continue;
    const def = GROUP_SKILLS_DEF[groupKey];
    for (const entry of entries) {
      const entryChar = entry.char || def?.char;
      const charVal   = entryChar ? (chars[entryChar]?.total ?? 0) : 0;
      // Лист, быстрые броски и хотбар передают entry.total как готовый порог.
      entry.total = charVal + (SKILL_RANKS[entry.rank]?.bonus ?? -20)
        + taskSkillModifier(task, groupKey, entry.specialty) + aet(actor,"skill."+groupKey);
    }
  }

  // ── Родной мир (только производные метаданные, без мутации persisted bio.homeworld) ─
  const hwKey = actorHomeworldKey(actor);
  const hwEntry = hwKey ? homeworldByKey(hwKey) : null;
  system.homeworldKey  = hwKey;
  system.homeworldName = hwEntry?.name || String(system.bio?.homeworld || "").trim();

  // ── Опыт ──────────────────────────────────────────────────────────────
  let autoCharCost = 0;
  for (const char of Object.values(chars)) {
    autoCharCost += xpCost(char.cost);
  }
  system.experience.spentChar = autoCharCost;

  let autoSkillCost = 0;
  for (const sk of Object.values(skills)) autoSkillCost += xpCost(sk.cost);
  for (const group of Object.values(groupSkills)) {
    if (Array.isArray(group)) {
      for (const entry of group) autoSkillCost += xpCost(entry.cost);
    }
  }
  system.experience.spentSkills = autoSkillCost;

  let autoTalentCost = 0;
  if (Array.isArray(system.advanceTalents)) {
    for (const t of system.advanceTalents) autoTalentCost += xpCost(t?.cost);
  }
  for (const it of buckets.talent) {
    autoTalentCost += xpCost(it.system?.cost);
  }
  system.experience.spentTalents = autoTalentCost;

  let autoPsyCost = 0;
  for (const it of buckets.psychicPower)   autoPsyCost += xpCost(it.system?.cost);
  for (const it of buckets.techPower)      autoPsyCost += xpCost(it.system?.cost);
  for (const it of (buckets.navigatorPower || [])) autoPsyCost += xpCost(it.system?.xpCost ?? it.system?.cost);
  system.experience.spentPsy = autoPsyCost;

  const spentTotal =
    (system.experience.spentChar    || 0) +
    (system.experience.spentSkills  || 0) +
    (system.experience.spentTalents || 0) +
    (system.experience.spentPsy     || 0) +
    (system.experience.spentElite   || 0) +
    (system.experience.spentOther   || 0);

  system.experience.spent   = spentTotal;
  system.experience.current = (system.experience.total || 0) - spentTotal;
  system.experience.fastLearnerPct = fastLearnerPctFromTraits(buckets.trait);
}
