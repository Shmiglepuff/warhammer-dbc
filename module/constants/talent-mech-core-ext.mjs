// module/constants/talent-mech-core-ext.mjs
// Расширенные механики базовых, имперских, хаоситских, механикумских и элитных талантов.
// Объединяется в TALENT_MECH в talent-mechanics.mjs.

const half = (n) => Math.ceil((Number(n) || 0) / 2);
const bonus = (a, k) => Number(a?.system?.characteristics?.[k]?.bonus) || 0;
const isKnife = (w) => /(^|;)\s*Нож/.test(String(w?.system?.special || "")) || w?.system?.profileLabel === "Нож" || /Нож|Кинжал|Knife|Dagger/i.test(w?.name || "");
const isUnarmed = (w) => Boolean(w?.system?.unarmed || w?.system?.weaponClass === "unarmed" || w?.system?.weaponType === "unarmed" || /безоруж|кулак|fist|unarmed/i.test(w?.name || ""));
const isChain = (w) => w?.system?.weaponType === "chain" || /пило|цепн|эвисцератор|chain|eviscerator/i.test(w?.name || "");
const isNarthecium = (w) => /нартеций|хирургеон|narthecium|chirurgeon/i.test(w?.name || "");

export const TALENT_MECH_CORE_EXT = {
  // ── Общие / Скорость / Внимательность / Стойкость / Смелость ───────────────
  "Beyond Human": {
    test: [{ char: ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"], mod: 0, note: "За Гранью Человека: Unnatural (+1) выбранной хар-ке (учтено в derived); при перебросе можно оставить первый результат." }]
  },
  "Rapid Reaction": {
    test: [{ char: ["ag"], mod: 0, note: "Быстрая Реакция: тест A+0, чтобы действовать обычно, будучи застигнутым Врасплох." }]
  },
  "Blind Fighting": {
    hit: [{ melee: true, mod: 10, when: "Бой Вслепую: штрафы тьмы/слепоты в рукопашной вдвое меньше (можно Избегать Незримых −20)" }]
  },
  "Snake Eater": {
    dmgIn: { snakeEater: true },
    test: [{ char: ["t"], mod: 0, note: "Пожиратель Змей: урон от ядов и длительность Отравления/пост-эффектов стимуляторов вдвое меньше (▲)." }]
  },
  "Pain Is an Illusion": {
    dmgIn: { painIsAnIllusion: true },
    test: [{ char: ["wp"], mod: 0, note: "Боль — Лишь Иллюзия: при получении Крит. Эффекта тест W+0 снижает его на число Успехов (мин. 1)." }]
  },
  "Jaded": {
    test: [{ char: ["wp"], mod: 0, note: "Пресыщенный: автоуспех на тесты Страха от земных ужасов (кровь, смерть, насилие)." }]
  },
  "Fearless": {
    test: [{ char: ["wp"], mod: 0, note: "Бесстрашный: автоуспех тестов Морали; выход из боя требует теста W+0." }]
  },
  "Mind Killer": {
    test: [{ char: ["int"], mod: -10, when: "Убийца Разума: снять Подавление/Панику от Горения/Удушья (−⌊I/2⌋ от бросков Шока)" }]
  },

  // ── Избегание ──────────────────────────────────────────────────────────────
  "Escape Artist": {
    test: [{ char: ["ag"], mod: (a) => bonus(a, "ag") * 5, degX2: true, when: "против Snare или выкрутиться из Борьбы (удваивает Успехи)" }]
  },
  "Slip Away": {
    test: [{ skill: ["dodge"], char: ["ag"], mod: 30, when: "1/Раунд Уклонение от Захвата / тест A в Борьбе (+30 до броска или переброс)" }],
    reroll: "тест Уклонения от Захвата / тест A в Борьбе (1/Раунд)"
  },
  "Blade Reader": {
    reroll: "встречные тесты против Финта через Scrutiny(WS)"
  },
  "Deflect Shot": {
    test: [{ skill: ["parry"], mod: 0, note: "Отбить Выстрел: оружием с Bl 1+ можно парировать дозвуковые снаряды и метательное (5+ СУ гранаты — отбить обратно)." }]
  },
  "Blade Shield": {
    test: [{ skill: ["parry"], mod: 0, note: "Щит Клинков: оружием с Bl 1+ можно парировать стрелковую атаку (блокирует 1 попадание; Pen 6+ как Power Field)." }]
  },

  // ── Рукопашные / Пугилист / Берсерк / Разбойник ────────────────────────────
  "Unarmed Warrior": {
    roll: ({ isMelee, weapon }) => (isMelee && isUnarmed(weapon))
      ? { unarmedD10: true, unarmedWarrior: true, label: "Боец без Оружия: безоружный урон 1d10, вооружённый враг без +20" }
      : null
  },
  "Unarmed Master": {
    roll: ({ isMelee, weapon }) => (isMelee && isUnarmed(weapon))
      ? { unarmedD10: true, unarmedWarrior: true, label: "Мастер Безоружного Боя: без Primitive, парирует вооружённых, кулак Bl +1" }
      : null
  },
  "Street Fighting": {
    roll: ({ isMelee, weapon, actor }) => (isMelee && (isKnife(weapon) || isUnarmed(weapon)))
      ? { critBonus: Math.min(5, half(bonus(actor, "ws"))), label: `Уличная Драка: +${Math.min(5, half(bonus(actor, "ws")))} Крит. урон` }
      : null
  },
  "Backstab": {
    toggle: {
      melee: true,
      label: "Удар в Спину (нож, скрытная/врасплох): удвоение кубов урона ножа",
      fx: (_a, ctx) => isKnife(ctx?.weapon)
        ? { bonusDice: 1, label: "Backstab: ×2 кубов урона ножа" }
        : { label: "Backstab (только нож)" }
    }
  },
  "Coup de Grace": {
    toggle: {
      melee: true,
      label: "Милосердный Удар (в сочленение/глаз по оглушённой/лежащей цели): урон ×2",
      fx: () => ({ dmgMult: 2, label: "Coup de Grace: урон ×2" })
    }
  },
  "Razor's Edge": {
    toggle: {
      melee: true,
      label: "Лезвие Бритвы: +разница Инициативы к урону (макс. +10; по умолч. +A.b)",
      fx: (a) => ({ dmg: Math.min(10, Math.max(1, bonus(a, "ag"))), label: "Razor's Edge: +разница Инициативы к урону (макс +10)" })
    }
  },
  "Raptor": {
    toggle: {
      melee: true,
      label: "Раптор (Натиск с полёта / прыжкового ранца): +1d10 Dmg (+2d10 с 10+ м)",
      fx: () => ({ bonusDice: 1, label: "Raptor: +1d10 Dmg при Натиске с полёта" })
    }
  },
  "Haymaker": {
    toggle: {
      melee: true,
      label: "Сокрушительный Хук (безоружный/кулак): +½T.b к урону",
      fx: (a) => ({ dmg: half(bonus(a, "t")), label: `Haymaker: +${half(bonus(a, "t"))} Dmg (½T.b)` })
    }
  },
  "Headcracker": {
    aim: { melee: 0, head: 20 },
    toggle: {
      melee: true,
      label: "Головолом (избирательная в голову): без −20 и Concussive (0)",
      fx: () => ({ props: [{ key: "concussive", rating: 0 }], label: "Headcracker: Concussive (0)" })
    }
  },
  "Rolling With Punches": {
    dmgIn: { rollingWithPunches: true },
    test: [{ char: ["ag"], mod: 0, when: (a) => `Уход от Ударов: +${half(bonus(a, "ag"))} к поглощению безоружных/естественных атак` }]
  },
  "Whirlwind of Death": {
    roll: ({ isMelee, actor }) => isMelee
      ? { props: [{ key: "devastating", rating: Math.max(1, half(bonus(actor, "ws"))) }], label: `Вихрь Смерти: +${half(bonus(actor, "ws"))} урона по Ордам` }
      : null
  },
  "One Will Go Down": {
    toggle: {
      melee: true,
      label: "Один из Нас Падёт (Полная атака по Ненавистной цели): урон ×2",
      fx: () => ({ dmgMult: 2, label: "One Will Go Down: урон ×2" })
    }
  },
  "Wounded Beast": {
    hit: [{ melee: true, mod: 15, when: "Раненый Зверь (в Ярости с ранами < ½: +15/+20 WS/S)" }]
  },

  // ── Стрелок / Метание / Оружейник / Огнемётчик ─────────────────────────────
  "Storm of Lead": {
    roll: ({ isMelee, actor }) => !isMelee
      ? { props: [{ key: "devastating", rating: Math.max(1, half(bonus(actor, "bs"))) }], label: `Свинцовый Шторм: +${half(bonus(actor, "bs"))} урона по Ордам` }
      : null
  },
  "Double Grip": {
    hit: [
      { ranged: true, rof: ["single"], mod: 15, when: "Двойной Хват пистолета: +15 к прицеливанию (+30 на Полном)" },
      { ranged: true, rof: ["semi", "full", "wideSemi", "wideFull"], mod: 5, when: "Двойной Хват пистолета: +5 к короткой (+10 к длинной)" }
    ]
  },
  "Target Selection": {
    hit: [{ ranged: true, mod: 20, when: "Выбор Целей: стрельба в ближний бой без штрафа −20 (промахи не бьют по союзникам)" }]
  },
  "Sniper Assassin": {
    roll: ({ isMelee, rofMode, aimed, props }) => (!isMelee && rofMode === "single" && aimed && (props || []).some(p => p.key === "accurate"))
      ? { sniperAssassin: true, label: "Снайпер-Убийца: Незримая атака, до 4 кубов Меткого (3/5/7/9 СУ)" }
      : null
  },
  "Balearic": {
    roll: ({ isMelee, weapon, actor }) => {
      if (isMelee) return null;
      const isPrimOrThrown = weapon?.system?.weaponClass === "thrown"
        || weapon?.system?.weaponType === "lowtech"
        || /лук|праща|дротик|bow|sling|javelin/i.test(weapon?.name || "");
      if (!isPrimOrThrown || weapon?.system?.weaponType === "grenade") return null;
      const add = half(bonus(actor, "ag"));
      return add > 0 ? { dmg: add, label: `Балеарец: +${add} Dmg (½A.b к S.b)` } : null;
    }
  },
  "Sprayer": {
    roll: ({ isMelee, props }) => (!isMelee && (props || []).some(p => p.key === "spray"))
      ? { targetEvadeMod: -20, label: "Распылитель: цель −20 на тест A от Spray" }
      : null
  },
  "Lens Tuning": {
    toggle: {
      ranged: true,
      wType: ["laser"],
      label: "Настройка Линз (трата 1 заряда): Felling (I.b) и Precise",
      fx: (a) => ({ props: [{ key: "felling", rating: Math.max(1, bonus(a, "int")) }, { key: "precise" }], label: `Lens Tuning: Felling (${bonus(a, "int")}), Precise` })
    }
  },
  "Batpack Dump": {
    toggle: {
      ranged: true,
      wType: ["laser"],
      label: "Выпуск Батареи (Power Setting): +1d10 Dmg, Storm (2), RoF 10 (после — поломка)",
      fx: () => ({ bonusDice: 1, props: [{ key: "storm", rating: 2 }], label: "Batpack Dump: +1d10 Dmg, Storm (2)" })
    }
  },
  "Irradiate": {
    toggle: {
      ranged: true,
      label: "Облучить (Рад-оружие): ×2 Felling ИЛИ расчёт пробития Rad без удвоения AP",
      fx: (_a, ctx) => {
        const fel = (ctx?.props || []).find(p => p.key === "felling");
        const add = Number(fel?.rating) || 4;
        return { props: [{ key: "felling", rating: add * 2 }], label: `Irradiate: Felling ×2 (${add * 2})` };
      }
    }
  },

  // ── Медик / Пси-стойкость / Псайкана / Крафт / Социальные / Механикум ───────
  "Butcher": {
    roll: ({ isMelee, weapon }) => (isMelee && isNarthecium(weapon))
      ? { props: [{ key: "extreme", rating: 9 }, { key: "precise" }], label: "Мясник (Нартеций): Extreme (9), Precise, кровотечение в сочленения" }
      : null,
    test: [{ skill: ["medicae"], mod: 0, note: "Мясник: автоуспех лечения бесполезных конечностей и ампутации Нартецием." }]
  },
  "Poisoner": {
    roll: ({ props }) => (props || []).some(p => p.key === "toxic")
      ? { label: "Отравитель: на Избирательной цель перебрасывает успешный тест яда; урон яда ×2 (лучший)" }
      : null
  },
  "Surgical Precision": {
    test: [{ skill: ["medicae"], mod: -10, when: "перед уроном Избирательной атаки по органике (Хирургическая Точность)" }]
  },
  "Infernal Familiarity": {
    test: [{ char: ["wp"], mod: 5, when: "против Daemonic Presence (−5 штрафа; рейтинг Страха демонов −1)" }]
  },
  "Aether Cocoon": {
    test: [{ char: ["wp"], mod: 2, when: "за каждую активную на себе психосилу (+2 против пси/Одержимости, +1 AP против Варп-оружия)" }]
  },
  "Strong Minded": {
    reroll: "встречные тесты против психосил и Варп-эффектов на разум"
  },
  "Witchfinder": {
    reroll: "неудачные Awareness на засекание психосил и Forbidden Lore (Psykers) на распознавание"
  },
  "Solipsism": {
    reroll: "все встречные тесты против психосил, Одержимости и Выжигания Души"
  },
  "Psychic Spite": {
    psy: { note: "Психическая Злоба: против Ненавистных +2 к эPR (психотест, дальность или Dmg/Pen)." }
  },
  "Warp Conduit": {
    psy: { note: "Проводник Варпа (Усиленный режим, 1 ОБ): +1d5 к эPR эффектов (+30 к Феноменам)." }
  },
  "Innumerations": {
    psy: { note: "Исчисления: снизить эPR на 1 при Феномене → до −2×I.b на бросок Феноменов." }
  },
  "Calculus Logi": {
    reroll: "тесты Logic (быстрый подсчёт в уме)"
  },
  "Binary Dominion": {
    test: [{ skill: ["command", "techUse"], mod: 0, note: "Бинарное Владычество: Tech-Use вместо Command для сервиторов, роботов и Скитариев." }]
  },
  "Fabricator": {
    test: [{ skill: ["techUse", "trade"], mod: 0, note: "Фабрикатор: удваивает бонусы от инструментов на Крафт и ремонт." }]
  },
  "Prototyping": {
    reroll: "тесты Крафта уже создававшихся предметов (½ банка от Качества; без −20 на Улучшение своих предметов)"
  },

  // ── Элитные таланты (Хаос / Империум / Инквизиция / Сороритас) ─────────────
  "Pain Is Pleasure": {
    hit: [
      { mod: 10, when: "Боль Это Наслаждение: 1 непоглощ. попадание (+10, до +30; снимает 1 Усталость)" },
      { mod: 30, when: "Боль Это Наслаждение: 3+ попадания (+30 макс.)" }
    ]
  },
  "Paint It Red": {
    roll: ({ isMelee, weapon }) => (isMelee && (weapon?.system?.damageType === "rending" || /\bR\b/.test(String(weapon?.system?.damage || ""))))
      ? { props: [{ key: "extreme", rating: 8 }], label: "Окрась Всё в Красный: Extreme (8) для R рукопашного, крит всегда вызывает Кровотечение" }
      : null
  },
  "Pain is Prayer": {
    toggle: {
      melee: true,
      label: "Боль — Молитва (Репентия): накопленные попадания (+1..+5 Dmg; базово +3)",
      fx: () => ({ dmg: 3, label: "Pain is Prayer: +3 Dmg (до +5 за попадания)" })
    }
  },
  "Sanctified by Pain": {
    roll: ({ actor, isMelee, weapon }) => (isMelee && isChain(weapon) && (Number(actor?.system?.wounds?.value) || 0) < 0)
      ? { dmg: 2, props: [{ key: "sanctified" }], label: "Освящённая Болью (<0 Ран): Sanctified, +2 Dmg" }
      : null
  },
  "Witch-Bane Strike": {
    toggle: {
      label: "Кара Ведьмам (против псайкера/демона/Одержимого): +2 Dmg, +2 Pen",
      fx: () => ({ dmg: 2, pen: 2, label: "Witch-Bane Strike: +2 Dmg, +2 Pen" })
    }
  },
  "Witchseeker's Scent": {
    test: [{ skill: ["awareness", "survival"], mod: 20, when: "выслеживание псайкера по следу пустоты в течение 24 ч" }]
  },
  "Daemon Scent": {
    test: [{ skill: ["psyniscience"], mod: 20, when: "на корабле/в Psychic Locus: обнаружение демонов, Одержимых, алтарей и варп-разрывов" }]
  },
  "Mnemonic Vault": {
    test: [{ skill: ["commonLore", "scholasticLore", "forbiddenLore"], mod: 20, when: "1/сессия с доступом к банкам данных (Исследования −2 ч)" }]
  },
  "Neural Mask Link": {
    test: [{ skill: ["awareness"], mod: 10, when: "контрснайперский поиск (Spy Mask активна уже при I.b 4+)" }]
  },
  "Gallery of Masks": {
    test: [{ skill: ["deceive"], mod: 20, when: "под Полиморфином в изученной личине" }]
  },
  "Puritan's Wrath": {
    toggle: {
      label: "Гнев Пуританина (профильная цель Ордоса): +2 Dmg (Преимущество против Страха)",
      fx: () => ({ dmg: 2, label: "Puritan's Wrath: +2 Dmg" })
    }
  },
  "Blade of Purgation": {
    toggle: {
      melee: true,
      label: "Клинок Очищения (меч по цели Hatred): +2 Pen, Sanctified (+2 Dmg если уже Sanctified)",
      fx: (_a, ctx) => {
        const already = (ctx?.props || []).some(p => p.key === "sanctified");
        return already
          ? { dmg: 2, pen: 2, label: "Blade of Purgation: +2 Dmg, +2 Pen" }
          : { pen: 2, props: [{ key: "sanctified" }], label: "Blade of Purgation: +2 Pen, Sanctified" };
      }
    }
  },
  "Anointed Blade": {
    toggle: {
      melee: true,
      label: "Освящённый Клинок (личный силовой меч/Эвисцератор): +1 Dmg, +1 Pen, Sanctified",
      fx: () => ({ dmg: 1, pen: 1, props: [{ key: "sanctified" }], label: "Anointed Blade: +1 Dmg, +1 Pen, Sanctified" })
    }
  },
  "Deck-Clearer's Instinct": {
    hit: [{ mod: 10, when: "Мастер Абордажа: в тесном пространстве (≤6 м) +10 рукопашная / короткая / в упор" }]
  }
};
