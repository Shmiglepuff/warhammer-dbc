// module/constants/battles.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  КНИГА БИТВ (Warhammer DBC) — чистые таблицы и движок масштабных сражений.
//  • 27 родов войск (+ пресет Адептус Астартес)
//  • 5 техуровней, 5 уровней выучки, 3 уровня качества снаряжения
//  • 5 типов ландшафта/укрытий, 12 приказов, 9 ключевых событий
//  • Чистые расчёты: buildFormation, resolveFormationClash, applyAttritionAndMorale
// ═════════════════════════════════════════════════════════════════════════════

export const UNIT_TYPES = [
  // Пехота
  { key: "infLight",  group: "Пехота",       label: "Лёгкая пехота",              examples: "Разведчики, десант, культисты, ополчение", rng: "С",    S: 2,  spd: 30,   r: 0 },
  { key: "infMed",    group: "Пехота",       label: "Средняя пехота",             examples: "Полки Имперской Гвардии, сапёры, инженеры", rng: "С",   S: 4,  spd: 20,   r: 1 },
  { key: "infHeavy",  group: "Пехота",       label: "Тяжёлая пехота",             examples: "Темпестус, гренадеры, бронебойщики",        rng: "С",   S: 6,  spd: 15,   r: 2 },
  // Кавалерия
  { key: "cavLight",  group: "Кавалерия",    label: "Лёгкая кавалерия",           examples: "Застрельщики, конные разведчики",           rng: "С",   S: 2,  spd: 70,   r: 2 },
  { key: "cavMed",    group: "Кавалерия",    label: "Средняя кавалерия",          examples: "Всадники смерти Крига",                     rng: "С",   S: 4,  spd: 60,   r: 3 },
  { key: "cavHeavy",  group: "Кавалерия",    label: "Тяжёлая кавалерия",          examples: "Волчья кавалерия Космических Волков",       rng: "С",   S: 6,  spd: 50,   r: 4 },
  // Механизированная пехота
  { key: "mechLight", group: "Механизир.",   label: "Лёгкая мех. пехота",         examples: "Байкеры, лёгкие БТР, Лэнд Спидеры",         rng: "С",   S: 3,  spd: 300,  r: 1 },
  { key: "mechMed",   group: "Механизир.",   label: "Средняя мех. пехота",        examples: "Химеры, Носороги",                          rng: "С",   S: 5,  spd: 280,  r: 2 },
  { key: "mechHeavy", group: "Механизир.",   label: "Тяжёлая мех. пехота",        examples: "Лэнд Рейдеры",                              rng: "1",   S: 7,  spd: 250,  r: 3 },
  // Бронетехника
  { key: "armLight",  group: "Бронетехника", label: "Лёгкая бронетехника",        examples: "Часовые, Саламандры",                       rng: "С",   S: 5,  spd: 170,  r: 1, tank: true },
  { key: "armMed",    group: "Бронетехника", label: "Средняя бронетехника",       examples: "Леман Руссы, Хищники",                      rng: "1",   S: 7,  spd: 140,  r: 2, tank: true },
  { key: "armHeavy",  group: "Бронетехника", label: "Тяжёлая бронетехника",       examples: "Бейнблейд, Клинок Бури, Махарий",           rng: "5",   S: 9,  spd: 120,  r: 3, tank: true },
  // Артиллерия
  { key: "artLight",  group: "Артиллерия",   label: "Лёгкая артиллерия",          examples: "Тяжёлые миномёты, ракетницы",               rng: "5",   S: 4,  spd: 120,  r: 1 },
  { key: "artMed",    group: "Артиллерия",   label: "Средняя артиллерия",         examples: "Медузы, Василиски",                         rng: "20",  S: 6,  spd: 100,  r: 2 },
  { key: "artHeavy",  group: "Артиллерия",   label: "Тяжёлая артиллерия",         examples: "Мантикоры, Смертельные удары, осадные",     rng: "40",  S: 8,  spd: 90,   r: 3 },
  // Авиация
  { key: "airLight",  group: "Авиация",      label: "Лёгкая авиация",             examples: "Молнии, перехватчики, разведчики",          rng: "1–5", S: 6,  spd: 2700, r: 3, air: true },
  { key: "airMed",    group: "Авиация",      label: "Средняя авиация",            examples: "Гром, Валькирии, Стервятники",              rng: "1–10",S: 8,  spd: 2400, r: 4, air: true },
  { key: "airHeavy",  group: "Авиация",      label: "Тяжёлая авиация",            examples: "Мародёры, Фурии, Звёздные ястребы",         rng: "1–20",S: 10, spd: 2100, r: 5, air: true },
  // ПВО
  { key: "aaLight",   group: "ПВО",          label: "Лёгкая ПВО",                 examples: "Турели, ПЗРК, тяжёлые болтеры (укрытие +10)",rng: "5",  S: 4,  spd: 170,  r: 2, aa: true, aaCover: 10 },
  { key: "aaMed",     group: "ПВО",          label: "Средняя ПВО",                examples: "Гидры, спаренные автопушки (укрытие +20)",  rng: "10",  S: 6,  spd: 140,  r: 3, aa: true, aaCover: 20 },
  { key: "aaHeavy",   group: "ПВО",          label: "Тяжёлая ПВО",                examples: "Зенитные Мантикоры (укрытие +30)",          rng: "30",  S: 8,  spd: 110,  r: 4, aa: true, aaCover: 30 },
  // Титаны
  { key: "titanLight",group: "Титаны",       label: "Лёгкий Титан («Гончая»)",    examples: "Разведывательный титан (Числ. 50, авто-дух)",rng: "1",  S: 25, spd: 70,   r: 4, titan: true, fixedStrength: 50 },
  { key: "titanMed",  group: "Титаны",       label: "Средний Титан («Разбойник»)",examples: "Линейный / Налётчик (Числ. 75, авто-дух)",  rng: "5",   S: 35, spd: 60,   r: 5, titan: true, fixedStrength: 75 },
  { key: "titanHeavy",group: "Титаны",       label: "Тяжёлый Титан («Император»)",examples: "Полководец / Император (Числ. 100, авто-дух)",rng: "10",S: 45, spd: 50,  r: 6, titan: true, fixedStrength: 100 },
  // Имперские Рыцари
  { key: "knLight",   group: "Рыцари",       label: "Лёгкие Имперские Рыцари",    examples: "Армигеры / Оруженосцы",                     rng: "С",   S: 8,  spd: 110,  r: 3, tank: true },
  { key: "knMed",     group: "Рыцари",       label: "Средние Имперские Рыцари",   examples: "Церастусы, Квесторисы",                     rng: "С",   S: 10, spd: 80,   r: 4, tank: true },
  { key: "knHeavy",   group: "Рыцари",       label: "Тяжёлые Имперские Рыцари",   examples: "Доминусы, Акастус-Порфирионы",              rng: "С",   S: 12, spd: 60,   r: 5, tank: true },
  // Особый пресет: Адептус Астартес
  { key: "astartes",  group: "Особые",       label: "Адептус Астартес (Орден)",   examples: "Элита тяжёлой пехоты: S 20, Дух 100, Числ. ×5", rng: "С", S: 20, spd: 25, r: 6, astartes: true }
];
export const UNIT_TYPES_MAP = Object.fromEntries(UNIT_TYPES.map(u => [u.key, u]));

export const FORMATION_SCALES = [
  { key: "platoon",   label: "Взвод / Группа (<50)",     dice: 2, defaultPersonnel: 40 },
  { key: "company",   label: "Рота / Звено (50–100)",    dice: 3, defaultPersonnel: 100 },
  { key: "battalion", label: "Батальон / Эскадрилья",    dice: 4, defaultPersonnel: 500 },
  { key: "brigade",   label: "Бригада / Авиакрыло",      dice: 4, defaultPersonnel: 5000 },
  { key: "division",  label: "Дивизия / Авиадивизия",    dice: 4, defaultPersonnel: 50000 },
  { key: "army",      label: "Армия / Крестовый Поход",  dice: 4, defaultPersonnel: 200000 }
];
export const FORMATION_SCALES_MAP = Object.fromEntries(FORMATION_SCALES.map(s => [s.key, s]));

export const TECH_LEVELS = [
  { key: "savage",     label: "Дикий",        sMod: -1, acq: +30 },
  { key: "feudal",     label: "Феодальный",   sMod:  0, acq: +20 },
  { key: "industrial", label: "Промышленный", sMod: +1, acq: +10 },
  { key: "advanced",   label: "Развитый",     sMod: +2, acq:   0 },
  { key: "modern",     label: "Современный",  sMod: +3, acq: -10 }
];
export const TECH_LEVELS_MAP = Object.fromEntries(TECH_LEVELS.map(t => [t.key, t]));

export const TRAINING_LEVELS = [
  { key: "conscript",    label: "Призывники",   acq: +10, skill: 20, morale: 50 },
  { key: "tithe",        label: "Десятина",     acq:   0, skill: 30, morale: 60 },
  { key: "professional", label: "Профессионалы",acq: -10, skill: 40, morale: 80 },
  { key: "veteran",      label: "Ветераны",     acq: -20, skill: 50, morale: 90 },
  { key: "elite",        label: "Элита",        acq: -30, skill: 60, morale: 100 }
];
export const TRAINING_LEVELS_MAP = Object.fromEntries(TRAINING_LEVELS.map(t => [t.key, t]));

export const GEAR_TIERS = [
  { key: "poor",     label: "Низкое",  sMod: -1, moraleNote: "−1d10 дух", moraleMod: -5 },
  { key: "standard", label: "Среднее", sMod:  0, moraleNote: "±0",        moraleMod:  0 },
  { key: "good",     label: "Хорошее", sMod: +1, moraleNote: "+1d10 дух", moraleMod: +5 }
];
export const GEAR_TIERS_MAP = Object.fromEntries(GEAR_TIERS.map(g => [g.key, g]));

export const BATTLE_TERRAINS = [
  { key: "open",       label: "Открытая местность",         cover: 0, speedMult: 1.00 },
  { key: "urban",      label: "Городская застройка",        cover: 1, speedMult: 0.75 },
  { key: "rough",      label: "Труднопроходимая местность", cover: 2, speedMult: 0.75 },
  { key: "impassable", label: "Непроходимая (горы/льды)",   cover: 3, speedMult: 0.50 },
  { key: "denseUrban", label: "Плотная застройка (Улей)",   cover: 5, speedMult: 0.25 }
];
export const BATTLE_TERRAINS_MAP = Object.fromEntries(BATTLE_TERRAINS.map(t => [t.key, t]));

export const BATTLE_ORDERS = [
  { key: "attack",     label: "Наступление (Attack)",           test: "",                                          mod:   0, desc: "Движение к врагу и вступление в бой в соприкосновении." },
  { key: "charge",     label: "Натиск (Charge)",                test: "Intimidate (W)",                            mod:   0, desc: "Успех: враг теряет 1d10 Боевого духа и наносит на 1d10 меньше урона до конца раунда." },
  { key: "digIn",      label: "Окапывание (Dig In)",            test: "Schol.Lore (Tactica) +0 / Earthworks +10",  mod:   0, desc: "Успех: +10 очков укрытия (провал: +5). Танки получают +1d10 укрытия." },
  { key: "flank",      label: "Фланговый обход (Flank)",        test: "Tactica +10 / War +0 / Logic −10",          mod:   0, desc: "Успех: +10 урона следующие 1d5 стратегических раундов." },
  { key: "feint",      label: "Ложный удар (Feint)",            test: "Deceive (F)",                               mod: -10, desc: "Успех: +5 урона против настоящей цели на 1d5 раундов. Провал: сами захвачены врасплох." },
  { key: "pushThrough",label: "Прорыв (Push Through)",          test: "Command (F) / Intimidate (W)",              mod: -20, desc: "Успех: прорыв сквозь строй (+1d10 потерь от врага). Провал: отбиты (+2d10 потерь)." },
  { key: "advance",    label: "Продвижение (Advance)",          test: "",                                          mod:   0, desc: "Полная скорость. При внезапном столкновении −1d10 в броске урона." },
  { key: "cautious",   label: "Осторожное продвижение",         test: "",                                          mod:   0, desc: "½ скорости, но без штрафа при внезапном столкновении." },
  { key: "forcedMarch",label: "Форсированный марш",             test: "Стойкость (T)",                             mod:   0, desc: "Успех: ×2 скорости, но затем −10 на тесты и −3d10 урона до 1 хода отдыха." },
  { key: "disengage",  label: "Перегруппировка (Disengage)",    test: "Command (F)",                               mod: -10, desc: "Успех: выход из боя и авто-окапывание в след. ходу. Провал: паника (−10 на тесты)." },
  { key: "withdrawal", label: "Стратегическое отступление",     test: "Command (F)",                               mod: -20, desc: "Успех: уход на ½ скорости (атаки по отступающим +5 урона). Провал: −10 на 2 раунда." },
  { key: "cap",        label: "Воздушное патрулирование (CAP)", test: "",                                          mod:   0, desc: "Только авиация: прикрывает 50 км², перехватывает авиацию врага." }
];

export const KEY_EVENTS = [
  { key: "artyStrike",   diff: "Простое", label: "Артиллерийский обстрел",  test: "Navigation (Surface) +0", mod:   0, desc: "Наведение артбатареи: −3 к урону, но снимает 1d10 укрытия или −3d10 Боевого духа врага." },
  { key: "voxJam",       diff: "Простое", label: "Вокс-электронная борьба", test: "Tech-Use −20",            mod: -20, desc: "В следующем раунде вражеское формирование получает −10 на все тесты." },
  { key: "supplies",     diff: "Простое", label: "Неожиданные поставки",    test: "Sleight −10 / Deceive −20",mod: -10, desc: "Навсегда повышает Боевой дух дружественного формирования на +2d10." },
  { key: "triage",       diff: "Простое", label: "Сортировка раненых",      test: "Medicae −20",             mod: -20, desc: "Уменьшает потери Численности прошлого раунда вдвое, а потери Духа — на четверть." },
  { key: "rally",        diff: "Простое/Среднее", label: "Сплочение",       test: "Command/Deceive/Intimidate/Charm −10", mod: -10, desc: "Успех: +2d10 Духа и +5 на тесты (+3d10/+10 среднее). Провал: −1d10 Духа и −5." },
  { key: "airstrike",    diff: "Простое/Среднее", label: "Удар с воздуха",  test: "Navigation +0 и Command +0", mod: 0, desc: "Точечный авиаудар: в следующем раунде цель наносит на 2 урона меньше + потери." },
  { key: "recon",        diff: "Среднее", label: "Рекогносцировка",         test: "Stealth +0 и Awareness +0",  mod: 0, desc: "Успех: союзники получают +10 на атаки и +1d10 урона против разведанного врага." },
  { key: "orbitalBomb",  diff: "Среднее", label: "Обстрел планеты (Орбита)",test: "Operate(Void)−40 и BS−40",   mod: -40, desc: "Лэнс: 75+5d10 Численности; Макробатарея: 40+5d10 Численности + бегство (Command −40)." },
  { key: "sabotage",     diff: "Сложное", label: "Диверсия",                test: "Stealth +0 и Tech-Use +0",   mod: 0, desc: "Жертва наносит −2 урона в бою, теряет 2d10 Численности и 4d10 Боевого духа." }
];

/**
 * Рассчитывает итоговые боевые характеристики формирования по правилам «Книги Битв».
 */
export function buildFormation(cfg = {}) {
  const unit = UNIT_TYPES_MAP[cfg.unitType] || UNIT_TYPES_MAP.infMed;
  const scale = FORMATION_SCALES_MAP[cfg.scale] || FORMATION_SCALES_MAP.battalion;
  const tech = TECH_LEVELS_MAP[cfg.tech] || TECH_LEVELS_MAP.modern;
  const train = TRAINING_LEVELS_MAP[cfg.training] || TRAINING_LEVELS_MAP.tithe;
  const gear = GEAR_TIERS_MAP[cfg.gear] || GEAR_TIERS_MAP.standard;

  const isFixedElite = !!unit.astartes || !!unit.titan;
  const S = isFixedElite
    ? unit.S
    : Math.max(1, unit.S + tech.sMod + gear.sMod + (Number(cfg.sExtra) || 0));
  const DEF = S * 2;
  const diceCount = isFixedElite ? 4 : (scale.dice || 4);
  const personnel = Math.max(1, Number(cfg.personnel) || scale.defaultPersonnel);
  const maxStrength = unit.fixedStrength
    ? unit.fixedStrength
    : unit.astartes
      ? personnel * 5
      : Math.max(1, Math.round(personnel * 0.1));
  const moraleMax = unit.titan ? 0 : (unit.astartes ? 100 : Math.max(10, train.morale + gear.moraleMod));
  const trainingSkill = unit.astartes ? 60 : train.skill;

  return {
    id: cfg.id || "",
    name: cfg.name || unit.label,
    side: cfg.side === "enemy" ? "enemy" : "ally",
    unitType: unit.key,
    unitLabel: unit.label,
    scale: scale.key,
    tech: tech.key,
    training: train.key,
    gear: gear.key,
    personnel,
    S,
    DEF,
    diceCount,
    onsFormula: `${diceCount}d10 + ${S}`,
    strengthMax: maxStrength,
    strength: cfg.strength != null ? Math.max(0, Math.min(maxStrength, Number(cfg.strength))) : maxStrength,
    moraleMax,
    morale: unit.titan ? 0 : (cfg.morale != null ? Math.max(0, Math.min(moraleMax, Number(cfg.morale))) : moraleMax),
    trainingSkill,
    initBonus: Math.floor(trainingSkill / 10),
    spd: unit.spd,
    rng: unit.rng,
    cover: Number(cfg.cover) || 0,
    terrain: cfg.terrain || "open",
    order: cfg.order || "attack",
    isAir: !!unit.air,
    isAA: !!unit.aa,
    isTitan: !!unit.titan,
    isTank: !!unit.tank,
    aaCover: unit.aaCover || 0
  };
}

/**
 * Рассчитывает столкновение двух формирований (или орбитальный удар по формированию).
 * Наземные не-ПВО части наносят авиации ½ урона (окр.▼).
 */
export function resolveFormationClash({
  attacker,
  defender,
  rollTotal,
  terrainKey = "open",
  extraCover = 0,
  aaCover = 0,
  surprise = false,
  orderDamageMod = 0,
  orbitalMode = "" // "" | "macro" | "lance"
}) {
  const terrain = BATTLE_TERRAINS_MAP[terrainKey || defender?.terrain || "open"] || BATTLE_TERRAINS_MAP.open;
  const coverTotal = (terrain.cover || 0) + (Number(defender?.cover) || 0) + (Number(extraCover) || 0)
    + (attacker?.isAir ? (Number(aaCover) || 0) : 0);

  let rawOns = 0;
  let halfAir = false;
  if (orbitalMode === "lance") {
    rawOns = 75 + (Number(rollTotal) || 0); // 75 + 5d10
  } else if (orbitalMode === "macro") {
    rawOns = 40 + (Number(rollTotal) || 0); // 40 + 5d10
  } else {
    rawOns = (Number(rollTotal) || 0) + (Number(attacker?.S) || 0)
      + (surprise ? 10 : 0) + (Number(orderDamageMod) || 0);
    if (defender?.isAir && attacker && !attacker.isAir && !attacker.isAA) {
      rawOns = Math.floor(rawOns / 2);
      halfAir = true;
    }
  }

  const defTotal = orbitalMode ? 0 : ((Number(defender?.DEF) || 0) + coverTotal);
  const netDamage = Math.max(0, rawOns - defTotal);
  const prevStr = Number(defender?.strength) || 0;
  const newStrength = Math.max(0, prevStr - netDamage);
  const lostStrength = prevStr - newStrength;
  const moraleDice = defender?.isTitan ? 0 : Math.floor(lostStrength / 10);

  return {
    rawOns,
    halfAir,
    defTotal,
    coverTotal,
    netDamage,
    prevStr,
    newStrength,
    lostStrength,
    moraleDice,
    destroyed: newStrength === 0,
    orbitalBreak: !!orbitalMode && netDamage > 0
  };
}

/**
 * Расчёт истощения и порогов боевого духа (50% / 25%, −5 за каждые 20 потерянного духа).
 */
export function applyAttritionAndMorale({
  moraleBefore = 0,
  moraleMax = 0,
  moraleLoss = 0,
  isTitan = false
}) {
  if (isTitan || moraleMax <= 0) {
    return { moraleAfter: 0, moralePenalty: 0, needHalfCheck: false, needQuarterCheck: false, routed: false };
  }
  const before = Math.max(0, Number(moraleBefore) || 0);
  const max = Math.max(1, Number(moraleMax) || 1);
  const after = Math.max(0, before - Math.max(0, Number(moraleLoss) || 0));
  const lostTotal = Math.max(0, max - after);
  const moralePenalty = -5 * Math.floor(lostTotal / 20);
  const halfThr = Math.floor(max * 0.5);
  const quarterThr = Math.floor(max * 0.25);
  const needHalfCheck = before > halfThr && after <= halfThr && after > 0;
  const needQuarterCheck = before > quarterThr && after <= quarterThr && after > 0;
  const routed = after === 0;
  return { moraleAfter: after, moralePenalty, needHalfCheck, needQuarterCheck, routed };
}
