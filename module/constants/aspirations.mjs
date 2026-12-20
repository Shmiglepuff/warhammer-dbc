// module/constants/aspirations.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Стремления (Black Crusade, стр. 22; Книга Трона Revised, стр. 24).
//  Персонаж выбирает до 3 стремлений из таблиц Гордости, Мотивации (или
//  Мотивации Империума) и Позора (или Слабости). Каждая запись содержит
//  структурированное поле fx для автоматического расчёта модификаторов.
//  Чистый модуль без тяжёлых зависимостей — тестируется напрямую в Node.
// ════════════════════════════════════════════════════════════════════════════

const BASE_STATS = new Set(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"]);

const A = (n, name, mods, desc, fx = {}, extra = null) => ({
  n, name, mods, desc, fx, ...(extra || {})
});

export const ASPIRATIONS = {
  pride: [   // Гордость
    A(1,  "Красота",          "+5 Inf, +5 F, −5 W",               "Гордится внешностью и совершенством формы; тратит силы на поддержание.",
      { inf: 5, chars: { fel: 5, wp: -5 } }),
    A(2,  "Очарование",       "+5 F или P, −5 T",                 "Ожидает уважения и подчинения, полагается на поддержку других.",
      { chars: { t: -5 }, orChoice: { stats: ["fel", "per"], amount: 5 } }),
    A(3,  "Ремесло",          "+1 Inf, +3 A, +3 I, −3 WS, −3 BS", "Никто не сравнится в искусстве созидания; его шедевры войдут в легенды.",
      { inf: 1, chars: { ag: 3, int: 3, ws: -3, bs: -3 } }),
    A(4,  "Вера",             "+5 W, −5 S",                       "Черпает силу из Веры в Хаос, уверен, что у Богов есть планы на него.",
      { chars: { wp: 5, s: -5 } },
      { loyalDesc: "Черпает силу из Веры в Императора, уверен, что Его воля ведёт его вперёд." }),
    A(5,  "Стойкость",        "+5 T, −3 I, −3 F",                 "Гордится стойкостью, но не очень быстр и находчив.",
      { chars: { t: 5, int: -3, fel: -3 } }),
    A(6,  "Проницательность", "+5 P, −5 F",                       "Видит сквозь маски окружающих, вызнаёт их истинную сущность.",
      { chars: { per: 5, fel: -5 } }),
    A(7,  "Логика",           "+5 I, −5 F",                       "Полагается на гибкий интеллект, считает, что решит любую проблему.",
      { chars: { int: 5, fel: -5 } }),
    A(8,  "Мастерство",       "+5 WS или BS, −5 I",               "Развивает мастерство воина любой ценой, ввязываясь в ненужные бои.",
      { chars: { int: -5 }, orChoice: { stats: ["ws", "bs"], amount: 5 } }),
    A(9,  "Изящество",        "+5 A, −5 BS",                      "Гордится скоростью и проворностью, предпочитает рукопашный танец.",
      { chars: { ag: 5, bs: -5 } }),
    A(10, "Богатство",        "+1 доп. снаряжение с R4, −3 W",    "Определяет себя своим имуществом, гордясь его качеством.",
      { chars: { wp: -3 }, extraGearR4: 1, note: "+1 доп. снаряжение с R4" })
  ],
  motivation: [   // Мотивация
    A(1,  "Таинства",     "+4 Cor, +5 I, −4 S",                               "Ищет тайны колдовства и оккультизма — путь к принятию Хаоса.",
      { cor: 4, chars: { int: 5, s: -4 } }),
    A(2,  "Возвышение",   "+1 Inf, +5 W, −2 Раны",                            "Ищет вечной жизни и могущества, стремясь к демоническому перерождению.",
      { inf: 1, chars: { wp: 5 }, wounds: -2 }),
    A(3,  "Владычество",  "+1 Inf, +2 W, +2 F, −4 A",                         "Ищет владычества над всеми, покоряя, пока никто не склонится.",
      { inf: 1, chars: { wp: 2, fel: 2, ag: -4 } }),
    A(4,  "Бессмертие",   "+2 Раны, +2 T, −5 WS",                             "Страшится смерти, ищет её избежать любой ценой.",
      { wounds: 2, chars: { t: 2, ws: -5 } }),
    A(5,  "Инновация",    "+2 Cor, +4 I, +10 на тесты Исследований, −2 Раны", "Нет триумфа выше создания новых знаний, невзирая на жертвы.",
      { cor: 2, chars: { int: 4 }, wounds: -2, note: "+10 на тесты Исследований" }),
    A(6,  "Наследие",     "+2 Inf, +5 F, −5 I",                               "Принял смертность, решил увековечить себя своей легендой.",
      { inf: 2, chars: { fel: 5, int: -5 } }),
    A(7,  "Солипсизм",    "+5 Cor, +3 W",                                     "Уверен, что он центр Вселенной, а мораль лишена смысла.",
      { cor: 5, chars: { wp: 3 } }),
    A(8,  "Совершенство", "+5 к одной Характеристике по выбору, −3 к двум другим", "Оценивает себя по невозможно высоким стандартам хотя бы в одном аспекте.",
      { perfection: true }),
    A(9,  "Месть",        "+3 WS, +3 BS, −5 P",                               "Был жертвой; намерен поквитаться с обидчиками любой ценой.",
      { chars: { ws: 3, bs: 3, per: -5 } }),
    A(10, "Насилие",      "+5 Cor, +5 S, −3 I",                               "Насилие — цель, а не средство; существует ради разрушения.",
      { cor: 5, chars: { s: 5, int: -3 } })
  ],
  disgrace: [   // Позор
    A(1,  "Предательство",    "+3 Cor, +5 I, −10 на тесты Обаяния",         "Ценит других лишь пока полезны; бросает, когда польза исчерпана.",
      { cor: 3, chars: { int: 5 }, note: "−10 на тесты Обаяния" }),
    A(2,  "Обман",            "+1 Cor, +5 F, −5 P",                       "Истина податлива; речь полна лжи, полуправд и ложных выводов.",
      { cor: 1, chars: { fel: 5, per: -5 } }),
    A(3,  "Страх",            "+5 P, −5 W",                               "Ужасы прошлого преследуют его; всегда начеку, но страх не покидает.",
      { chars: { per: 5, wp: -5 } }),
    A(4,  "Разрушение",       "+1 Inf, +5 S, −5 F",                       "Мало победить — надо уничтожить, очернить и стереть из истории.",
      { inf: 1, chars: { s: 5, fel: -5 } }),
    A(5,  "Расточительность", "+2 Раны, −5 A",                            "Наслаждается бездумной тратой ресурсов — еды, патронов, времени.",
      { wounds: 2, chars: { ag: -5 } }),
    A(6,  "Жадность",         "+5 T, −10 на тесты Коммерции",              "Обуян жаждой заполучить чужое, особенно редкое, любой ценой.",
      { chars: { t: 5 }, note: "−10 на тесты Коммерции" }),
    A(7,  "Спесь",            "+5 W, −5 I",                               "Самоуверенность — краеугольный камень, порой превосходит талант.",
      { chars: { wp: 5, int: -5 } }),
    A(8,  "Сожаление",        "+5 A, −10 на тесты Запугивания",            "Совершил нечто непростительное; поглощён стыдом, ищет искупления.",
      { chars: { ag: 5 }, note: "−10 на тесты Запугивания" }),
    A(9,  "Растраты",         "+3 Раны, −1 Inf.b к стартовому снаряжению","Уничтожает то, что не может потратить, просто потому что может.",
      { wounds: 3, gpMod: -1, note: "−1 Inf.b к стартовому снаряжению" }),
    A(10, "Гнев",             "+5 WS или BS, −2 W, −1 Рана",              "Злость кипит в душе; уверен, что лишь насилие поставит мир на место.",
      { chars: { wp: -2 }, wounds: -1, orChoice: { stats: ["ws", "bs"], amount: 5 } })
  ],
  // Книга Трона, гл. II: Стремления лоялиста (Слабость вместо Позора, Мотивация Империума вместо Мотивации Хаоса).
  weakness: [   // Слабость (Лоялист)
    A(1,  "Сомнение",      "+5 I, −5 W",                       "Вера даёт трещину, которую он прячет даже от себя.",
      { chars: { int: 5, wp: -5 } }),
    A(2,  "Гордыня",       "+5 W, −5 I",                       "Он лучше прочих и знает это.",
      { chars: { wp: 5, int: -5 } }),
    A(3,  "Гнев",          "+5 WS или BS, −2 W, −1 Рана",      "Праведная ярость часто не разбирает, кто перед ней.",
      { chars: { wp: -2 }, wounds: -1, orChoice: { stats: ["ws", "bs"], amount: 5 } }),
    A(4,  "Страх",         "+5 P, −5 W",                       "Он видел то, что не отпускает.",
      { chars: { per: 5, wp: -5 } }),
    A(5,  "Жестокость",    "+5 S, −5 F",                       "Он причиняет боль, даже когда это не нужно.",
      { chars: { s: 5, fel: -5 } }),
    A(6,  "Стяжательство", "+5 T, −10 к тестам Коммерции",      "Ему всегда мало — снаряжения, наград, денег.",
      { chars: { t: 5 }, note: "−10 к тестам Коммерции" }),
    A(7,  "Сожаление",     "+5 A, −10 к тестам Запугивания",    "Он совершил непростительное во имя Трона и ищет искупления.",
      { chars: { ag: 5 }, note: "−10 к тестам Запугивания" }),
    A(8,  "Фанатизм",      "+5 W, −10 к Обаянию с не-верующими", "Кто не горит, тот подозрителен.",
      { chars: { wp: 5 }, note: "−10 к Обаянию с не-верующими" }),
    A(9,  "Праздность",    "+3 Раны, −5 A",                    "Он делает ровно столько, сколько требуют.",
      { wounds: 3, chars: { ag: -5 } }),
    A(10, "Тайна",         "+5 F, −5 P",                       "У него есть секрет, который погубит его, если раскроется.",
      { chars: { fel: 5, per: -5 } })
  ],
  imperialMotivation: [   // Мотивация Империума (Лоялист)
    A(1,  "Долг",         "+5 W, −5 F",                        "Приказ — достаточная причина.",
      { chars: { wp: 5, fel: -5 } }),
    A(2,  "Месть",        "+3 WS, +3 BS, −5 P",                "Враги Императора отняли у него всё.",
      { chars: { ws: 3, bs: 3, per: -5 } }),
    A(3,  "Искупление",   "+5 T, −5 F",                        "Прошлое надо отработать кровью.",
      { chars: { t: 5, fel: -5 } }),
    A(4,  "Слава",        "+2 Inf, +5 F, −5 I",                "Его имя будут помнить в соборах.",
      { inf: 2, chars: { fel: 5, int: -5 } }),
    A(5,  "Чистота",      "+5 W, −5 A",                        "Скверну надо выжечь, где бы она ни таилась.",
      { chars: { wp: 5, ag: -5 } }),
    A(6,  "Знание",       "+5 I, −5 S",                        "Понять врага — значит победить его.",
      { chars: { int: 5, s: -5 } }),
    A(7,  "Защита",       "+5 T, −5 WS",                       "За его спиной — те, кто без него погибнет.",
      { chars: { t: 5, ws: -5 } }),
    A(8,  "Совершенство", "+5 к одной Х-ке, −3 к двум другим", "Достойно Трона только безупречное.",
      { perfection: true }),
    A(9,  "Вера",         "+5 W, −3 I, −2 Раны",               "Император ведёт его, и этого довольно.",
      { chars: { wp: 5, int: -3 }, wounds: -2 }),
    A(10, "Возвышение",   "+1 Inf, +5 F, −5 WS",               "Однажды он встанет рядом с лордами Империума.",
      { inf: 1, chars: { fel: 5, ws: -5 } })
  ]
};

export const ASPIRATION_TABLES = [
  { key: "pride",      label: "Гордость"  },
  { key: "motivation", label: "Мотивация" },
  { key: "disgrace",   label: "Позор"     }
];

export const LOYAL_ASPIRATION_TABLES = [
  { key: "pride",              label: "Гордость"            },
  { key: "imperialMotivation", label: "Мотивация Империума" },
  { key: "weakness",           label: "Слабость"            }
];

/** Таблицы Стремлений для выбранного мировоззрения. */
export function aspirationTablesFor(alignment) {
  return alignment === "loyalist" ? LOYAL_ASPIRATION_TABLES : ASPIRATION_TABLES;
}

/** Описание Стремления с учётом мировоззрения (для «Вера» у лоялиста — Император, а не Хаос). */
export function aspirationDesc(entry, alignment) {
  if (!entry) return "";
  return (alignment === "loyalist" && entry.loyalDesc) ? entry.loyalDesc : (entry.desc || "");
}

/** Резолв записи по id "table:n". */
export function aspirationById(id) {
  if (!id) return null;
  const [tk, ns] = String(id).split(":");
  const arr = ASPIRATIONS[tk]; if (!arr) return null;
  const e = arr.find(x => String(x.n) === String(ns));
  return e ? { ...e, table: tk, id: `${tk}:${e.n}` } : null;
}

/**
 * Чистый расчёт суммарных эффектов выбранных Стремлений.
 * @param {Array<string|{id:string, choice?:string, up?:string, down?:string[]}>} picks
 * @param {{ alignment?: string }} [opts]
 */
export function resolveAspirationEffects(picks, { alignment } = {}) {
  const chars = {};
  let inf = 0;
  let wounds = 0;
  let cor = 0;
  let gpMod = 0;
  let extraGearR4 = 0;
  const notes = [];
  const unresolved = [];

  const addChar = (k, v) => {
    if (!BASE_STATS.has(k) || !v) return;
    chars[k] = (chars[k] || 0) + v;
  };

  for (const raw of (Array.isArray(picks) ? picks : [])) {
    if (!raw) continue;
    const pick = typeof raw === "string" ? { id: raw } : raw;
    if (!pick.id) continue;
    const entry = aspirationById(pick.id);
    if (!entry) continue;
    const fx = entry.fx || {};

    if (fx.chars) {
      for (const [k, v] of Object.entries(fx.chars)) addChar(k, Number(v) || 0);
    }
    if (fx.inf) inf += Number(fx.inf) || 0;
    if (fx.wounds) wounds += Number(fx.wounds) || 0;
    if (fx.cor) cor += Number(fx.cor) || 0;
    if (fx.gpMod) gpMod += Number(fx.gpMod) || 0;
    if (fx.extraGearR4) extraGearR4 += Number(fx.extraGearR4) || 0;
    if (fx.note) notes.push(`${entry.name}: ${fx.note}`);

    if (fx.orChoice) {
      const allowed = fx.orChoice.stats || [];
      if (pick.choice && allowed.includes(pick.choice)) {
        addChar(pick.choice, Number(fx.orChoice.amount) || 0);
      } else {
        unresolved.push({
          id: entry.id,
          name: entry.name,
          reason: `выберите одну характеристику (+${fx.orChoice.amount})`
        });
      }
    }

    if (fx.perfection) {
      const up = BASE_STATS.has(pick.up) ? pick.up : "";
      const downArr = Array.isArray(pick.down) ? pick.down : [];
      const d0 = BASE_STATS.has(downArr[0]) ? downArr[0] : "";
      const d1 = BASE_STATS.has(downArr[1]) ? downArr[1] : "";
      const uniq = new Set([up, d0, d1].filter(Boolean));
      if (up && d0 && d1 && uniq.size === 3) {
        addChar(up, 5);
        addChar(d0, -3);
        addChar(d1, -3);
      } else {
        unresolved.push({
          id: entry.id,
          name: entry.name,
          reason: "выберите три разные характеристики (+5 и дважды −3)"
        });
      }
    }
  }

  for (const k of Object.keys(chars)) {
    if (!chars[k]) delete chars[k];
  }

  // alignment зарезервирован для описания/контекста (передан в сигнатуру API)
  void alignment;

  return { chars, inf, wounds, cor, gpMod, extraGearR4, notes, unresolved };
}
