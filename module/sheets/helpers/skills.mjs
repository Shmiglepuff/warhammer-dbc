// module/sheets/helpers/skills.mjs
// Отображение навыков на вкладке характеристик и данных развития (навыки, купленные таланты, склонности).

import { CHARACTERISTICS, SKILL_RANKS, APTITUDES, aptitudeKey } from "../../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF }                         from "../../constants/skills.mjs";
import { aptitudeCat, charAptitudeSet }                         from "../../constants/advancement.mjs";
import { activeRows, pathSkillStatus, friendlier }              from "../../constants/aeldari-path-rules-lite.mjs";
import { gearNameRu }                                           from "../../constants/gear-localization.mjs";
import { skillCatFor }                                          from "./skill-affinity.mjs";

const RANK_N = Object.fromEntries(Object.keys(SKILL_RANKS).map((k, i) => [k, i]));   // untrained 0 … expert 4
const rankPips = (rank) => [1, 2, 3, 4].map(n => ({ on: n <= (RANK_N[rank] ?? 0) }));
const GS_CHAR_KEYS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];

/** Построить представление одного навыка для колонки навыков. */
export function buildSkillDisplay(key, system) {
  const def  = SKILLS_DEF[key];
  const sk   = system.skills?.[key] || {};
  const rank = sk.rank ?? "untrained";
  return {
    key,
    label:     def.label,
    total:     sk.total ?? -20,
    rank,
    rankN:     RANK_N[rank] ?? 0,
    rankLabel: SKILL_RANKS[rank]?.label ?? "",
    pips:      rankPips(rank),
    charAbbr:  CHARACTERISTICS[sk.testChar || def.char]?.abbr ?? ""
  };
}

/** Тематические группы базовых навыков (2 сбалансированные колонки по 3 секции — в едином стиле с правой колонкой). */
export const BASIC_SKILL_COL1_GROUPS = Object.freeze([
  { label: "Бой и манёвр",       keys: ["parry", "dodge", "acrobatics", "athletics"] },
  { label: "Поле и скрытность",  keys: ["stealth", "sleightOfHand", "survival"] },
  { label: "Восприятие и Варп",  keys: ["awareness", "scrutiny", "psyniscience"] }
]);

export const BASIC_SKILL_COL2_GROUPS = Object.freeze([
  { label: "Техника и наука",    keys: ["techUse", "security", "medicae", "logic"] },
  { label: "Влияние и общение",  keys: ["charm", "command", "deceive", "commerce"] },
  { label: "Дознание и натиск",  keys: ["inquiry", "interrogate", "intimidate"] }
]);

function buildGroupedBasicColumn(groups, system, seen) {
  const out = [];
  for (const g of groups) {
    const valid = g.keys.filter(k => SKILLS_DEF[k]);
    valid.forEach((k, idx) => {
      seen.add(k);
      out.push({
        ...buildSkillDisplay(k, system),
        groupLabel: g.label,
        isFirstInGroup: idx === 0
      });
    });
  }
  return out;
}

/** Заполнить контекст вкладки «Характеристики» (колонки навыков и групповые навыки). */
export function applyStatsSkillsContext(context, system) {
  const seen = new Set();
  context.skillsCol1 = buildGroupedBasicColumn(BASIC_SKILL_COL1_GROUPS, system, seen);
  context.skillsCol2 = buildGroupedBasicColumn(BASIC_SKILL_COL2_GROUPS, system, seen);

  // Страховка на случай добавления новых базовых навыков в SKILLS_DEF
  const leftovers = Object.keys(SKILLS_DEF).filter(k => !seen.has(k));
  leftovers.forEach((k, idx) => {
    context.skillsCol2.push({
      ...buildSkillDisplay(k, system),
      groupLabel: "Прочее",
      isFirstInGroup: idx === 0
    });
  });

  context.groupSkillsDisplay = [];
  for (const [groupKey, entries] of Object.entries(system.groupSkills || {})) {
    const def = GROUP_SKILLS_DEF[groupKey];
    if (!def || !Array.isArray(entries) || entries.length === 0) continue;
    entries.forEach((entry, idx) => {
      context.groupSkillsDisplay.push({
        groupKey,
        entryIndex:     idx,
        specialty:      entry.specialty,
        label:          `${def.label}: ${entry.specialty}`,
        groupLabel:     def.label,
        isFirstInGroup: idx === 0,
        rank:           entry.rank,
        rankN:          RANK_N[entry.rank] ?? 0,
        rankLabel:      SKILL_RANKS[entry.rank]?.label ?? "",
        pips:           rankPips(entry.rank),
        total:          entry.total ?? -20
      });
    });
  }
}

/** Заполнить контекст вкладки «Развитие» (навыки, групповые навыки, купленные таланты и склонности). */
export function applyAdvanceContext(context, system, allItems, actor = null) {
  const _skApts = charAptitudeSet(system.aptitudes);
  // Пути Аэльдари: Дружественный навык текущего Пути — на ступень дешевле, Запретный — Порча.
  const _hasPaths = activeRows(system).some(r => r.key);
  const pathMark = id => {
    if (!_hasPaths) return null;
    const st = pathSkillStatus(system, id);
    if (!st.friendly && !st.forbidden) return null;
    const cls = st.friendly && st.forbidden ? "fx" : st.friendly ? "f" : "x";
    const tip = (st.friendly ? "Дружественный навык Пути — цена на ступень дружественнее. " : "")
      + (st.forbidden ? "Запретный навык Пути — каждая ступень даёт 1+X Порчи. " : "") + `(${st.sources.join(", ")})`;
    return { cls, tip, friendly: st.friendly };
  };
  const pathCat = (cat, mark) => mark?.friendly ? friendlier(cat) : cat;

  context.skillsAdvance = Object.entries(SKILLS_DEF).map(([key, def]) => {
    const sk   = system.skills?.[key] || {};
    const mark = pathMark({ skill: key });
    const aptCat = actor
      ? skillCatFor(actor, def, def.char, { skill: key }).cat
      : pathCat(aptitudeCat(_skApts, [def.char, def.apt2]), mark);
    return {
      key,
      label:       def.label,
      char:        CHARACTERISTICS[sk.testChar || def.char]?.abbr ?? def.char,
      rank:        sk.rank ?? "untrained",
      grantedRank: sk.grantedRank ?? "untrained",
      // Помечен ли текущий уровень как выданный архетипом/расой (кнопка ★).
      isGranted:   (sk.grantedRank ?? "untrained") !== "untrained",
      total:       sk.total ?? -20,
      cost:        sk.cost  ?? 0,
      pathMark:    mark,
      aptCat
    };
  });

  context.groupSkillsAdvance = Object.entries(GROUP_SKILLS_DEF).map(([groupKey, def]) => {
    const entries = system.groupSkills?.[groupKey] ?? [];
    // Только Ремесло (trade) позволяет выбирать базовую характеристику у каждого спец-навыка.
    const selectable = groupKey === "trade";
    const groupAptCat = actor
      ? skillCatFor(actor, def, def.char, { group: groupKey }).cat
      : (def.alwaysFriendly ? "ally" : aptitudeCat(_skApts, [def.char, def.apt2]));
    return {
      groupKey,
      label:  def.label,
      selectable,
      char:   CHARACTERISTICS[def.char]?.abbr ?? def.char,
      // Отношение группы к склонностям (стр. 24) — с учётом Добродетели, культуры и расовых правил.
      aptCat: groupAptCat,
      entries: entries.map((e, i) => {
        const charKey = e.char || def.char;
        const mark    = pathMark({ group: groupKey, spec: e.specialty });
        const entryAptCat = actor
          ? skillCatFor(actor, def, charKey, { group: groupKey, spec: e.specialty, specialty: e.specialty }).cat
          : pathCat(def.alwaysFriendly ? "ally" : aptitudeCat(_skApts, [charKey, def.apt2]), mark);
        return {
          ...e,
          index:       i,
          groupKey,
          charAbbr:    CHARACTERISTICS[charKey]?.abbr ?? charKey,
          grantedRank: e.grantedRank ?? "untrained",
          isGranted:   (e.grantedRank ?? "untrained") !== "untrained",
          pathMark:    mark,
          aptCat:      entryAptCat,
          charOptions: GS_CHAR_KEYS.map(k => ({
            key:      k,
            abbr:     CHARACTERISTICS[k]?.abbr ?? k.toUpperCase(),
            selected: k === charKey
          }))
        };
      })
    };
  });

  // Купленные таланты и склонности — вкладка «Развитие».
  context.purchasedTalents = allItems
    .filter(i => i.type === "talent")
    .map(i => {
      const cost = parseInt(i.system?.cost) || 0;
      return {
        id:        i.id,
        name:      gearNameRu(i.name),
        cost,
        tier:      i.system?.tier || 1,
        isGranted: !!i.system?.granted || (cost === 0 && !i.system?.purchased)
      };
    })
    .sort((a, b) => (a.tier - b.tier) || a.name.localeCompare(b.name, "ru"));

  context.aptitudeChoices = Object.entries(APTITUDES)
    .filter(([k]) => k !== "general")
    .map(([key, label]) => ({ key, label: label.replace(/\s*\([^)]*\)$/, "") }));
  context.aptitudeRows = (Array.isArray(system.aptitudes) ? system.aptitudes : [])
    .map((raw, idx) => ({ idx, raw, key: aptitudeKey(raw) }))
    .filter(r => r.key !== "general" && String(r.raw ?? "").trim() !== "");
}
