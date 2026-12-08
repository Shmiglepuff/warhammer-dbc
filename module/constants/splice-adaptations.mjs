// module/constants/splice-adaptations.mjs
// Адаптации Гено-Сплайса (корбук DoomBC, стр. 12) и расчёт обмена на Fast Learner / Нестабильный Геном.

export const SPLICE_UNNATURAL_STATS = ["s", "t", "ag", "per"];
export const SPLICE_BASE_GROUPS = ["sensory", "defensive", "offensive"];
export const SPLICE_MAX_EXTRAS = 3;

export const SPLICE_UNNATURAL_META = {
  s: {
    stat: "s",
    abbr: "S",
    label: "Сила",
    traitName: "Unnatural Strength (2) / Сверхъест. Сила (2)",
    benefit: "+2 к Бонусу Силы (авто)."
  },
  t: {
    stat: "t",
    abbr: "T",
    label: "Стойкость",
    traitName: "Unnatural Toughness (2) / Сверхъест. Стойкость (2)",
    benefit: "+2 к Бонусу Стойкости (авто)."
  },
  ag: {
    stat: "ag",
    abbr: "Ag",
    label: "Ловкость",
    traitName: "Unnatural Agility (2) / Сверхъест. Ловкость (2)",
    benefit: "+2 к Бонусу Ловкости (авто)."
  },
  per: {
    stat: "per",
    abbr: "Per",
    label: "Восприятие",
    traitName: "Unnatural Perception (2) / Сверхъест. Восприятие (2)",
    benefit: "+2 к Бонусу Восприятия (авто)."
  }
};

export const SPLICE_ADAPTATION_GROUPS = [
  {
    key: "sensory",
    label: "Сенсорные",
    singular: "Сенсорная",
    base: true,
    desc: "Органы чувств и охотничье восприятие (1 обязательная)."
  },
  {
    key: "defensive",
    label: "Защитные",
    singular: "Защитная",
    base: true,
    desc: "Живучесть, природный покров и защитная физиология (1 обязательная)."
  },
  {
    key: "offensive",
    label: "Атакующие",
    singular: "Атакующая",
    base: true,
    desc: "Естественное оружие и мышечные модификации (1 обязательная)."
  },
  {
    key: "advanced",
    label: "Продвинутые",
    singular: "Продвинутая",
    base: false,
    desc: "Берутся только как дополнительные адаптации (до 3 шт., по −5% Fast Learner и +1 урону Нестабильного Генома за каждую)."
  }
];

export const SPLICE_GROUP_BY_KEY = Object.fromEntries(SPLICE_ADAPTATION_GROUPS.map(g => [g.key, g]));

export const SPLICE_ADAPTATIONS = [
  // ── Сенсорные (4) ──────────────────────────────────────────────────────────
  {
    key: "tracker",
    group: "sensory",
    name: "Ищейка",
    short: "Острое обоняние и выслеживание целей по следу",
    benefit: "Сенсорная адаптация (корбук, стр. 12): исключительное чутьё и инстинкты охотника — бонусы к выслеживанию по запаху и обнаружению скрытых существ."
  },
  {
    key: "nightPredator",
    group: "sensory",
    name: "Ночной Хищник",
    short: "Ночное зрение (Dark Sight) и охота в темноте",
    benefit: "Сенсорная адаптация (корбук, стр. 12): глаза хищника приспособлены к темноте (Dark Sight), снимая штрафы за плохое освещение."
  },
  {
    key: "electroSense",
    group: "sensory",
    name: "Электрочутьё",
    short: "Восприятие биоэлектричества и электромагнитных полей",
    benefit: "Сенсорная адаптация (корбук, стр. 12): ощущает электрические импульсы живых организмов и приборов на ближней дистанции даже сквозь темноту и укрытия."
  },
  {
    key: "echolocation",
    group: "sensory",
    name: "Эхолокация",
    short: "Ориентация по отражённому звуку в темноте и дыму",
    benefit: "Сенсорная адаптация (корбук, стр. 12): ориентируется в полной темноте, тумане и дыму с помощью высокочастотных звуковых импульсов."
  },

  // ── Защитные (3) ───────────────────────────────────────────────────────────
  {
    key: "amphibian",
    group: "defensive",
    name: "Амфибия",
    short: "Дыхание под водой (Amphibious) и уверенное плавание",
    benefit: "Защитная адаптация (корбук, стр. 12): жабры или модифицированные лёгкие позволяют дышать под водой (Amphibious) и свободно действовать в водной среде."
  },
  {
    key: "caustic",
    group: "defensive",
    name: "Жгучесть",
    short: "Едкие выделения и кислотная защита покровов",
    benefit: "Защитная адаптация (корбук, стр. 12): кожные железы или кровь выделяют едкий секрет, обжигающий противника при контакте и затрудняющий захват."
  },
  {
    key: "scalesCarapace",
    group: "defensive",
    name: "Чешуя / Панцирь",
    short: "Природный защитный покров (Natural Armour)",
    benefit: "Защитная адаптация (корбук, стр. 12): плотная чешуя, пластины или хитиновый панцирь дают естественную броню тела (Natural Armour)."
  },

  // ── Атакующие (3) ──────────────────────────────────────────────────────────
  {
    key: "retractableClaws",
    group: "offensive",
    name: "Выдвижные / Большие Когти",
    short: "Острое естественное оружие ближнего боя",
    benefit: "Атакующая адаптация (корбук, стр. 12): втяжные или массивные когти усиливают безоружные атаки, давая опасное режущее естественное оружие."
  },
  {
    key: "massiveMaw",
    group: "offensive",
    name: "Огромная Пасть",
    short: "Усиленный укус (Bite) и челюстной захват",
    benefit: "Атакующая адаптация (корбук, стр. 12): гипертрофированные челюсти усиливают естественную атаку укусом (Bite) и позволяют удерживать добычу."
  },
  {
    key: "whipMuscles",
    group: "offensive",
    name: "Хлыстообразные Мышцы",
    short: "Взрывные рывки, прыжки и хлёсткие удары",
    benefit: "Атакующая адаптация (корбук, стр. 12): эластичные быстросокращающиеся волокна увеличивают импульс атак, дальность прыжков и манёвренность."
  },

  // ── Продвинутые (6) ────────────────────────────────────────────────────────
  {
    key: "explosiveAction",
    group: "advanced",
    name: "Взрывное Действие",
    short: "Адреналиновый всплеск скорости и инициативы",
    benefit: "Продвинутая адаптация (корбук, стр. 12): кратковременный биохимический рывок ускоряет реакцию, инициативу и темп действий в бою."
  },
  {
    key: "venomousClaws",
    group: "advanced",
    name: "Ядовитые Когти",
    short: "Биологический яд на естественных атаках (Toxic)",
    benefit: "Продвинутая адаптация (корбук, стр. 12): естественные атаки когтями или клыками пропитаны сильным токсином (свойство Toxic)."
  },
  {
    key: "prehensileTail",
    group: "advanced",
    name: "Проворный Хвост",
    short: "Цепкая дополнительная конечность и баланс",
    benefit: "Продвинутая адаптация (корбук, стр. 12): сильный цепкий хвост помогает удерживать равновесие, манипулировать предметами и атаковать в ближнем бою."
  },
  {
    key: "shapeshifter",
    group: "advanced",
    name: "Перевёртыш",
    short: "Пластичная смена внешности и черт",
    benefit: "Продвинутая адаптация (корбук, стр. 12): податливая мускулатура и пигментация позволяют менять облик и черты лица, помогая в маскировке."
  },
  {
    key: "advancedPhysiology",
    group: "advanced",
    name: "Продвинутая Физиология",
    short: "Усиленный метаболизм, стойкость к ядам и усталости",
    benefit: "Продвинутая адаптация (корбук, стр. 12): перестроенные внутренние системы повышают сопротивляемость ядам, болезням и усталости, ускоряя восстановление."
  },
  {
    key: "regeneration",
    group: "advanced",
    name: "Регенерация",
    short: "Ускоренное заживление ран (Regeneration)",
    benefit: "Продвинутая адаптация (корбук, стр. 12): ткани стремительно срастаются, позволяя восстанавливать Раны в бою и ускоренно залечивать тяжёлые травмы."
  }
];

export const SPLICE_ADAPTATION_BY_KEY = Object.fromEntries(SPLICE_ADAPTATIONS.map(a => [a.key, a]));

/** Санитизирует выбранное состояние адаптаций и Unnatural (2) Сплайса. */
export function sanitizeSpliceState(rawBase, rawExtras, rawUnnatural) {
  const base = { sensory: "", defensive: "", offensive: "" };
  if (rawBase && typeof rawBase === "object") {
    for (const grp of SPLICE_BASE_GROUPS) {
      const key = String(rawBase[grp] || "");
      if (key && SPLICE_ADAPTATION_BY_KEY[key]?.group === grp) base[grp] = key;
    }
  }
  const baseSet = new Set(Object.values(base).filter(Boolean));
  const extras = [];
  const seenExtras = new Set();
  if (Array.isArray(rawExtras)) {
    for (const rawKey of rawExtras) {
      const key = String(rawKey || "");
      if (!key || !SPLICE_ADAPTATION_BY_KEY[key] || baseSet.has(key) || seenExtras.has(key)) continue;
      seenExtras.add(key);
      extras.push(key);
      if (extras.length >= SPLICE_MAX_EXTRAS) break;
    }
  }
  const unnat = String(rawUnnatural || "");
  const unnatural = SPLICE_UNNATURAL_STATS.includes(unnat) ? unnat : "";
  return { base, extras, unnatural };
}

/**
 * Расчёт обмена дополнительных адаптаций Сплайса на Fast Learner и Нестабильный Геном:
 * • Базовые: по 1 из sensory / defensive / offensive (бесплатно)
 * • Доп. адаптации (0..3, включая Продвинутые): −5% Fast Learner и +1 к урону в х-ки за каждую.
 */
export function computeSpliceSummary(spliceBase = {}, spliceExtras = []) {
  const { base, extras } = sanitizeSpliceState(spliceBase, spliceExtras, "");
  const baseKeys = SPLICE_BASE_GROUPS.map(g => base[g]).filter(Boolean);
  const extraKeys = extras;
  const extraCount = extraKeys.length;
  return {
    baseKeys,
    extraKeys,
    extraCount,
    fastLearnerRating: Math.max(0, 15 - 5 * extraCount),
    unstableGenomeBonus: 1 + extraCount
  };
}

/** Имя встроенного предмета-черты адаптации без «/», чтобы displayName() не обрезал название. */
export function spliceAdaptationTraitName(item) {
  const grp = SPLICE_GROUP_BY_KEY[item.group]?.singular || "Адаптация";
  const safeName = String(item.name || "").replace(/\s*\/\s*/g, " · ");
  return `Адаптация Сплайса (${grp}): ${safeName}`;
}

/**
 * Возвращает итоговый список Черт Сплайса с учётом выбранных адаптаций и Unnatural (2):
 * • Fast Learner снижается до 10/5% или удаляется при 0% (3 доп. адаптации);
 * • Unstable Genome отражает итоговый бонус к урону в Характеристики (+1..+4);
 * • Unnatural S/T/A/P (2) заменяется конкретной характеристикой с effects;
 * • добавляются Черты выбранных базовых и дополнительных адаптаций (без дублей).
 */
export function spliceResolvedTraits(raceTraits = [], { base = {}, extras = [], unnatural = "" } = {}) {
  const clean = sanitizeSpliceState(base, extras, unnatural);
  const summary = computeSpliceSummary(clean.base, clean.extras);
  const out = [];
  for (const t of (raceTraits || [])) {
    if (!t?.name) continue;
    if (/^Fast Learner\b/i.test(t.name)) {
      if (summary.fastLearnerRating <= 0) continue;
      out.push({
        ...t,
        name: `Fast Learner (${summary.fastLearnerRating}) / Ловит на Лету (${summary.fastLearnerRating})`,
        rating: summary.fastLearnerRating,
        hasRating: true,
        benefit: `+${summary.fastLearnerRating}% к стартовому опыту и опыту за сессию (ГМ округляет как хочет, вплоть до десятков).`
      });
      continue;
    }
    if (/^Unstable Genome\b/i.test(t.name)) {
      out.push({
        ...t,
        benefit: summary.extraCount > 0
          ? `Урон в Характеристики +${summary.unstableGenomeBonus} (база +1 и +${summary.extraCount} за доп. адаптации).`
          : "Урон в Характеристики +1 и ещё +1 за каждую дополнительную адаптацию."
      });
      continue;
    }
    if (/^Unnatural S или T/i.test(t.name) && clean.unnatural && SPLICE_UNNATURAL_META[clean.unnatural]) {
      const meta = SPLICE_UNNATURAL_META[clean.unnatural];
      out.push({
        name: meta.traitName,
        benefit: meta.benefit,
        rating: 2,
        hasRating: true,
        effects: { charBonusStat: clean.unnatural, charBonusValue: 2 }
      });
      continue;
    }
    out.push(t);
  }
  const seenNames = new Set(out.map(t => t.name));
  for (const key of [...summary.baseKeys, ...summary.extraKeys]) {
    const item = SPLICE_ADAPTATION_BY_KEY[key];
    if (!item) continue;
    const name = spliceAdaptationTraitName(item);
    if (seenNames.has(name)) continue;
    seenNames.add(name);
    out.push({
      name,
      benefit: item.benefit,
      hasRating: false,
      rating: 0,
      effects: {}
    });
  }
  return out;
}
