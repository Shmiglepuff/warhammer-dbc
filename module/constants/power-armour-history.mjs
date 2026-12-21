// module/constants/power-armour-history.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Хоумрулы «Адептус Тяпляпус» (Derbius):
//   1. «Снятый шлем» (Helmetless Power Armour, hrHelmetlessPowerArmour)
//   2. «Особенности силовой брони Астартес» (3 таблицы, 25 записей, hrPowerArmourHistories)
//  Чистый модуль без глобалов Foundry и DOM — 100% тестируется в Node.
// ═════════════════════════════════════════════════════════════════════════════

import {
  isHelmetlessEnabled,
  isPowerArmourHistoriesEnabled
} from "../helpers/houserules.mjs";
import { itemHasMech } from "./mech-slugs.mjs";

const NS = "warhammer-dbc";

/** Сводка правил «Снятый шлем» (Адептус Тяпляпус). */
export const HELMETLESS_RULES = Object.freeze({
  title: "Снятый шлем",
  felBonus: 5,
  riskBonus: 1,
  riskMinBase: 2,
  actionDonDoff: "Надеть или снять шлем в бою: Полудействие (подтип: Разное). Авточувства и полноценная вокс-связь недоступны до следующего хода.",
  actionSealed: "Надеть шлем с базовыми ритуалами герметизации: Полное действие.",
  infamyNote: "По усмотрению МИ персонаж может получить +1 бонусное очко Infamy всякий раз, когда ИП получают Infamy.",
  effects: Object.freeze([
    "Теряются все ОБ на голове (0 AP брони головы).",
    "Авточувства, как и все особые свойства и модификации шлема, не работают.",
    "Броня более не является герметичной и не снабжает персонажа кислородом.",
    "Вокс-канал всё ещё работает через системы, встроенные в горжет, но обеспечивает только передачу звука.",
    "Персонаж получает +5 ко всем тестам на основе Fellowship.",
    "Персонаж получает +1 к уровню Риска, если его немодифицированный Риск равен 2+.",
    "По усмотрению МИ персонаж может также получить +1 бонусное дополнительное очко Infamy всякий раз, когда ИП получают Infamy."
  ])
});

/** Таблица выбора таблицы особенностей силовой брони (1d5). */
export const ARMOUR_HISTORY_TABLE_ROLL = Object.freeze([
  { roll: 1, key: "history", label: "История и особенности" },
  { roll: 2, key: "scars",   label: "Шрамы войны" },
  { roll: 3, key: "legend",  label: "Легенда" },
  { roll: 4, key: "choose",  label: "Выберите любую таблицу" },
  {
    roll: 5,
    key: "rollTwoDifferent",
    label: "Бросьте дважды по этой таблице, пока не получите два разных результата (повторная 5 без эффекта), затем бросьте по каждой выпавшей таблице и примените оба результата."
  }
]);

/** Варианты Покровителя для особенности «Под взглядом богов». */
export const CHAOS_GOD_OPTIONS = Object.freeze([
  { key: "undivided", label: "Хаос Неделимый" },
  { key: "khorne",    label: "Кхорн" },
  { key: "nurgle",    label: "Нургл" },
  { key: "tzeentch",  label: "Тзинч" },
  { key: "slaanesh",  label: "Слаанеш" }
]);

/** Режимы боевого транса для особенности «Дух героя». */
export const HERO_TRANCE_MODES = Object.freeze([
  { key: "",         label: "Выкл" },
  { key: "ws",       label: "+15 WS" },
  { key: "bs",       label: "+15 BS" },
  { key: "fearless", label: "Fearless" }
]);

/** Таблица 1d5 для особенности «Неизвестное происхождение». */
export const UNKNOWN_ORIGIN_ROLLS = Object.freeze({
  1: { roll: 1, label: "1: +5 к BS", stat: "bs", value: 5 },
  2: { roll: 2, label: "2: +5 к WS", stat: "ws", value: 5 },
  3: { roll: 3, label: "3: +5 к S",  stat: "s",  value: 5 },
  4: { roll: 4, label: "4: +10 к сопротивлению Подавлению", pinningResistMod: 10 },
  5: { roll: 5, label: "5: −10 к A", stat: "ag", value: -10 }
});

/** Четыре зоны для особенности «Уничтоженный и восстановленный». */
export const RECONSTRUCTED_ZONES = Object.freeze([
  { key: "head", label: "Голова" },
  { key: "body", label: "Корпус" },
  { key: "arms", label: "Руки" },
  { key: "legs", label: "Ноги" }
]);

/**
 * 3 таблицы «Особенности силовой брони Астартес» (ровно 25 записей: 10 + 8 + 7).
 */
export const ARMOUR_HISTORY_TABLES = Object.freeze({
  history: Object.freeze({
    key: "history",
    label: "История и особенности",
    short: "История",
    entries: Object.freeze([
      Object.freeze({
        id: "let_foe_know",
        table: "history",
        min: 1, max: 1, rollLabel: "1",
        name: "Пусть враг знает",
        shortEffect: "−20 Stealth, +10 Command",
        description: "Этот доспех с одержимостью украшали гордыми гербами, древними геральдическими изображениями, лентами и знамёнами, а шлем венчает роскошный гребень. Носитель такой брони всегда держится гордо и часто пренебрегает возможностью прятаться или занимать укрытия. Броне, как будто бы претят любые попытки действовать скрытно, отчего боевой брат получает дополнительный штраф −20 на все тесты Stealth (в дополнение к стандартным для силовой брони), ибо она жужжит, запускает вентиляцию или лязгает в самый неподходящий момент. Однако она также даёт бонус +10 к тестам Command, благодаря подавляющему авторитету и уверенности, которыми веет от носителя."
      }),
      Object.freeze({
        id: "inevitability_of_wrath",
        table: "history",
        min: 2, max: 2, rollLabel: "2",
        name: "Неизбежность гнева",
        shortEffect: "+5 BS, −10 Dodge в ближнем бою",
        description: "Редкий и ценный дух захвата цели постоянно сканирует врагов, предсказывая дальность, скорость и высоту, а также постоянно отмечая их биознаки, что могут служить для наведения. Доспех вносит почти незаметные коррективы в прицеливание и скорость стрельбы владельца, иногда даже предвосхищая его движения. Многих воинов отпугивает такое почти разумное поведение, но все они в конце концов привыкают и становятся единым целым со своей второй кожей. Очевидное преимущество даёт владельцу бонус +5 к BS. Тем не менее, броня медленно реагирует на непредвиденные события — кажется, ей не по душе суета, что всегда путает её точные расчёты. Владелец получает штраф −10 на Dodge в ближнем бою."
      }),
      Object.freeze({
        id: "thy_hand_be_scourge",
        table: "history",
        min: 3, max: 3, rollLabel: "3",
        name: "Твоя рука да станет бичом",
        shortEffect: "+5 WS; −5 BS (если надет шлем)",
        description: "Дух этой брони закалён долгими годами службы и представляет собой поистине могущественного противника. Бессчётное количество раз он был улучшен с единственной целью — принести гибель врагам в славной рукопашной схватке. Носители утверждают, что доспех знает, как и когда они собираются нанести удар, и начинают доверять ему так же, как и любому другому брату по оружию. Такой доспех приносит владельцу бонус +5 к WS. Однако системы наведения этой брони сложны и своенравны. Носитель получает штраф −5 к BS, если носит шлем."
      }),
      Object.freeze({
        id: "relish_in_death",
        table: "history",
        min: 4, max: 4, rollLabel: "4",
        name: "Наслаждение смертью",
        shortEffect: "+2 к крит. урону; −1 Размер Орды",
        description: "Некоторые воины просто созданы для того, чтобы убивать. Эта броня олицетворяет их суть, и бесчисленные враги уже научились страшиться одного вида такого доспеха. Чем дольше воин носит эту броню, тем скорее они становятся одним целым. Постепенно убивать врагов становится так же легко, как дышать. Все атаки носителя, что нанесли Критический урон, наносят дополнительно +2 единицы урона, а любая успешная атака против Орды снижает её Размер ещё на −1."
      }),
      Object.freeze({
        id: "fury_of_lightning",
        table: "history",
        min: 5, max: 5, rollLabel: "5",
        name: "Ярость молнии",
        shortEffect: "+5 A, +1 Инициатива",
        description: "Даже самые быстрые смертные не смогут сравниться в скорости реакции с астартес. Обычная силовая броня астартес умудряется не мешать естественной скорости боевого брата, но этот доспех способен немало её улучшить. Сверхсочленённые суставные механизмы позволяют воину легче манипулировать весом, а автоматические считыватели мышечной реакции улучшают даже мельчайшие движения. Эти системы дают бонус +5 к A и +1 к Инициативе."
      }),
      Object.freeze({
        id: "thy_strength_be_legend",
        table: "history",
        min: 6, max: 6, rollLabel: "6",
        name: "Твоя сила станет легендой",
        shortEffect: "+10 S (сверх бонуса силовой брони)",
        description: "Грубая сила Адептус Астартес уже породила неисчислимые легенды, которые силовая броня лишь подкрепляет. Этот же доспех делает носителя настоящим титаном. Он и ему подобные породили легенды о боевых братьях, что руками переворачивали танки и держали на плечах рушащиеся здания. Носитель получает дополнительный бонус +10 к S, в дополнение к обычному бонусу силовой брони."
      }),
      Object.freeze({
        id: "terror_be_thy_friend",
        table: "history",
        min: 7, max: 7, rollLabel: "7",
        name: "Ужас да станет другом твоим",
        shortEffect: "Fear (+1) против врагов в ближнем бою",
        description: "Хотя все силовые доспехи, мягко говоря, пугают, этот будто бы излучает атмосферу угрозы и насилия. Его энергетическая установка периодически издаёт звук, который часто путают с рычанием дикого зверя. В бою он превращается в свирепый вой, который действительно парализует. Ни одна попытка технодесантников успокоить гневную машину не увенчалась успехом. Многие носители намеренно добавляют ужасающие реликварии и священные писания к своей броне, отчего их влияние на слабые души своих врагов значительно возрастает. Носитель получает трейт Fear (+1) против любого противника, вовлечённого с ним в ближний бой."
      }),
      Object.freeze({
        id: "lead_from_front",
        table: "history",
        min: 8, max: 8, rollLabel: "8",
        name: "Руководи с передовой",
        shortEffect: "+15 к Слаженности отряда (складывается)",
        description: "Все люди нуждаются в лидерах, но каждого лидера нужно видеть и слышать. Командиры Адептус Астартес часто руководят своими воинами с переднего края — именно такие лидеры имели честь носить эту броню на протяжении веков. Вокс-усилители такого доспеха ревут, как раскаты грома, а блестящая геральдика, кажется, пылает на поле боя. Поистине достойное зрелище — на сотне миров стоят статуи храбрецам, которые носили эту реликвию в битве. Слаженность вашей команды возрастает на +15 (этот бонус может складываться с другими доспехами с той же историей)."
      }),
      Object.freeze({
        id: "echo_of_mutations",
        table: "history",
        min: 9, max: 9, rollLabel: "9",
        name: "Эхо мутаций",
        shortEffect: "Следующий Дар богов — выбранный с одобрения МИ",
        description: "Некогда эту броню носил мутант, приспособивший её под себя. Броня помнит прежнего хозяина и желает носителя с подобными свойствами. Выберите один Дар с одобрения ведущего. Когда владелец в следующий раз будет делать бросок по таблице Дары богов, он автоматически получит этот результат."
      }),
      Object.freeze({
        id: "under_gods_gaze",
        table: "history",
        min: 10, max: 10, rollLabel: "10",
        name: "Под взглядом богов",
        shortEffect: "+1 ОБ всем зонам (при Покровительстве выбранной силы)",
        hasState: "chosenGod",
        description: "Великий чемпион Хаоса или целые поколения воинов одной из Губительных Сил носили эту броню ранее. И благословение пантеона легло на неё. Выберите Хаос Неделимый или одного из богов. До тех пор, пока носитель брони остаётся верен выбранной силе и имеет её Покровительство, все зоны получают +1 ОБ."
      })
    ])
  }),

  scars: Object.freeze({
    key: "scars",
    label: "Шрамы войны",
    short: "Шрамы",
    entries: Object.freeze([
      Object.freeze({
        id: "blood_of_enemy",
        table: "scars",
        min: 1, max: 2, rollLabel: "1–2",
        name: "Кровь врага",
        shortEffect: "Fear (+1) против врагов",
        description: "В давней битве владелец костюма пробивался сквозь ряды врагов и доспех был залит кровью целиком. Несмотря на многочисленные попытки, кровь, по-видимому, отказывается смываться, оставив тёмные полосы и узоры брызг по всем пластинам брони. У любого врага, который увидит эти отметины, не останется сомнений в своей судьбе. Владелец получает трейт Fear (+1) против врагов."
      }),
      Object.freeze({
        id: "battle_trophies",
        table: "scars",
        min: 3, max: 3, rollLabel: "3",
        name: "Боевые трофеи",
        shortEffect: "+5 BS/WS при Прицеливании по типу врага",
        description: "Во время какой-то ужасной битвы владелец этого костюма сражался с чудовищем, чьи когти были достаточно сильны, чтобы вонзиться прямо в броню. Укреплённый керамит выстоял или когти вонзились в плоть носителя. В любом случае, когти были обломаны и остаются в доспехах по сей день. Машинный дух кажется особенно сосредоточенным и решительным, когда сталкивается с тем же типом врага, предоставляя владельцу бонус +5 к BS и WS при Прицеливании на соответствующий тип ксеноса или демонов конкретного бога."
      }),
      Object.freeze({
        id: "blood_of_brother",
        table: "scars",
        min: 4, max: 4, rollLabel: "4",
        name: "Кровь брата",
        shortEffect: "+10 к базовой Слаженности",
        description: "На этом силовом доспехе кровь товарища по отряду. Владелец стоял бок о бок с товарищем, но не смог спасти его. Возможно, ничего нельзя было сделать, или носитель был небрежен, отвлечён своим рвением к битве. Какова бы ни была правда, костюм и его текущий владелец прилагают все усилия, чтобы искупить вину. Добавьте +10 к базовой Слаженности."
      }),
      Object.freeze({
        id: "blood_of_those_before",
        table: "scars",
        min: 5, max: 5, rollLabel: "5",
        name: "Кровь тех, кто был здесь раньше",
        shortEffect: "+10 к сопротивлению Подавлению и Страху",
        description: "Внутренняя часть костюма навсегда запятнана кровью предыдущих обитателей. По какой-то причине сложилась традиция, согласно которой жизненные жидкости, пролитые при гибели владельца этого костюма, не следует убирать. Они остаются суровым и интуитивным напоминанием о главном долге космодесантника, который закаляет его разум перед угрозой смерти. Владелец получает бонус +10 к тестам сопротивления Подавлению и Страху."
      }),
      Object.freeze({
        id: "destroyed_and_reconstructed",
        table: "scars",
        min: 6, max: 6, rollLabel: "6",
        name: "Уничтоженный и восстановленный",
        shortEffect: "1d10×4 зоны: 1–3 (−1 ОБ), 8–10 (+1 ОБ)",
        hasState: "reconstructed",
        description: "Этот доспех был полностью уничтожен вражеской артиллерией (вместе с носителем), но разбитые, запятнанные кровью части были собраны и возвращены в кузницы. Там они были тщательно собраны и в конечном итоге переделаны в полностью функционирующий костюм. Восстановленная броня имеет слабые места в некоторых областях, но сильнее в других. Бросьте к10 за каждую зону. При результате 1–3 в этой зоне на 1 ОБ меньше, чем обычно. При 8–10 в этой зоне на 1 ОБ больше, чем обычно."
      }),
      Object.freeze({
        id: "battle_scarred",
        table: "scars",
        min: 7, max: 8, rollLabel: "7–8",
        name: "Потрёпанный войной",
        shortEffect: "+10 Intimidation, −5 Charm",
        description: "Очевидно, что этот костюм побывал в бесчисленных зонах боевых действий, так как его поверхность испещрена следами пуль, повреждениями от энергетических взрывов и вмятинами от ударов. Ни одна деталь не является гладкой или лишённой царапин. Ни у кого из видящих броню не остаётся иллюзий относительно безопасности. Владелец получает +10 к тестам Intimidation и −5 — Charm."
      }),
      Object.freeze({
        id: "cannibalised",
        table: "scars",
        min: 9, max: 9, rollLabel: "9",
        name: "Каннибализированный",
        shortEffect: "2 зоны от другой модели силовой брони",
        description: "Эта броня была изготовлена с использованием частей и деталей из множества различных источников и включает в себя части более чем одной модели силовой брони, искусно подогнанные друг другу. Выберите две зоны, затем выберите, от какой модели силовой брони используется элемент в этом месте."
      }),
      Object.freeze({
        id: "pristine",
        table: "scars",
        min: 10, max: 10, rollLabel: "10",
        name: "Первозданный",
        shortEffect: "+1 ОБ везде (если запятнан: −3 Инициатива)",
        hasState: "pristine",
        description: "Этот доспех сверкает и не запятнан тяготами войны. Он тщательно ремонтировался прилежными технодесантниками, а все владельцы оказывали ему все надлежащие почести, поскольку машинный дух, похоже, радуется совершенству брони, становясь агрессивным и несговорчивым, если это совершенство нарушается. С начала каждой операции этот костюм обеспечивает +1 ОБ во всех зонах до тех пор, пока владелец не получит какую-либо травму или не испачкается каким-либо другим способом (например, пробираясь через болото). С этого момента бонус не действует, изменяясь штрафом −3 к Инициативе до тех пор, пока броня не будет отремонтирована и очищена."
      })
    ])
  }),

  legend: Object.freeze({
    key: "legend",
    label: "Легенда",
    short: "Легенда",
    entries: Object.freeze([
      Object.freeze({
        id: "warp_taint",
        table: "legend",
        min: 1, max: 1, rollLabel: "1",
        name: "Порча Варпа",
        shortEffect: "+10 Порчи навсегда; +10 против Демонического присутствия",
        description: "В какой-то момент своей истории этот костюм подвергся воздействию чистой материи Варпа. Как бы то ни было, это событие оказало странное влияние на броню. Носитель навсегда получает +10 очков Порчи, но также получает сопротивление демоническому присутствию +10."
      }),
      Object.freeze({
        id: "heros_shame",
        table: "legend",
        min: 2, max: 2, rollLabel: "2",
        name: "Позор героя",
        shortEffect: "+5 WS и BS, −10 Command",
        description: "Эту броню носил могущественный герой, однако по какой-то причине он не выполнил свой долг, битва была проиграна, а многие космодесантники погибли. Последующие владельцы упорно старались доказать, что это был единичный случай, но никто из них так и не стал великим лидером. Владелец получает +5 к WS и BS, но также получает штраф −10 к тестам Command."
      }),
      Object.freeze({
        id: "chosen_of_chaos",
        table: "legend",
        min: 3, max: 4, rollLabel: "3–4",
        name: "Избранный Хаоса",
        shortEffect: "+5 Command, +5 против Подавления и Страха",
        description: "Носители этого костюма снова и снова становились лучшими представителями космодесанта Хаоса — удерживали целые армии, спасали командиров от неминуемой гибели и устраняли вражеских лидеров, в одиночку одерживая славные победы. Нынешнему жильцу есть чему соответствовать! Он получает бонус +5 к тестам Command и на сопротивление Подавлению и Страху."
      }),
      Object.freeze({
        id: "unvanquished",
        table: "legend",
        min: 5, max: 5, rollLabel: "5",
        name: "Непобедимый",
        shortEffect: "+10 Подавление/Страх (−1 за отступление), −10 Слаженность",
        hasState: "unvanquished",
        description: "Благодаря невероятной череде случайных событий, непостоянной руке судьбы и, конечно же, множеству тяжёлых сражений, ни один предыдущий владелец этой брони никогда не терпел серьёзного поражения. В результате они становятся смелыми и бесстрашными, если не сказать самоуверенными. Владелец получает бонус +10 к тестам сопротивления Подавлению и Страху, но снижает базовую Слаженность на 10. Каждый раз, когда носитель по какой-либо причине отступает, бонус +10 (но не штраф к Слаженности) навсегда уменьшается на 1."
      }),
      Object.freeze({
        id: "last_survivor",
        table: "legend",
        min: 6, max: 7, rollLabel: "6–7",
        name: "Последний выживший",
        shortEffect: "+1 временное очко Тёмной Славы в начале Сговора",
        description: "Предыдущий носитель костюма участвовал в ужасной битве, в которой пали все остальные члены его отряда. Возможно, он пробился с боем, возможно, его оставили умирать, а может быть, ему просто улыбнулась удача. В любом случае, в тот день судьба не только сыграла свою роль, но и продолжила улыбаться и последующим носителям доспехов. В начале каждого Сговора владелец получает дополнительное очко Тёмной Славы. Не будучи потраченным, оно теряется в конце операции."
      }),
      Object.freeze({
        id: "heros_spirit",
        table: "legend",
        min: 8, max: 9, rollLabel: "8–9",
        name: "Дух героя",
        shortEffect: "Транс: +15 WS / +15 BS / Fearless (после боя 1d10 Порчи)",
        hasState: "heroTrance",
        description: "Эту броню носил герой великой легенды. И после его окончательного падения что-то от его доблестного духа осталось в доспехах. Говорят, что он направляет руку последователей и иногда берёт управление на себя — владельцы утверждают, что были в трансе. Пользователь может впасть в транс и выбрать один из бонусов: +15 к WS, +15 к BS или получение таланта Fearless на время боя. После окончания боя персонаж получает 1к10 очков Порчи."
      }),
      Object.freeze({
        id: "unknown_origin",
        table: "legend",
        min: 10, max: 10, rollLabel: "10",
        name: "Неизвестное происхождение",
        shortEffect: "1d5 в начале Сговора: BS+5 / WS+5 / S+5 / Подавл.+10 / A−10",
        hasState: "unknownOrigin",
        description: "Все записи об истории этого костюма были утеряны, а почести или проступки его носителей остаются загадкой. На самом деле машинный дух, похоже, ведёт себя по-разному от одной операции к другой. Бросайте к5 в начале каждого Сговора, чтобы определить, как поведёт себя машинный дух. 1: +5 к BS, 2: +5 к WS, 3: +5 к S, 4: +10 к тестам сопротивления Подавлению, 5: −10 к A."
      })
    ])
  })
});

/** Индекс всех 25 записей по id. */
export const ARMOUR_HISTORY_BY_ID = Object.freeze(
  Object.fromEntries(
    Object.values(ARMOUR_HISTORY_TABLES)
      .flatMap(t => t.entries.map(e => [e.id, e]))
  )
);

/** Плоский список всех 25 записей в порядке таблиц. */
export const ARMOUR_HISTORY_ALL = Object.freeze(
  Object.values(ARMOUR_HISTORY_TABLES).flatMap(t => t.entries)
);

// ── Чистые утилиты сдвига и поиска ───────────────────────────────────────────

/** Максимальный сдвиг броска по таблице особенностей: ½ Inf.b (окр. ▲). */
export function maxHistoryShift(infBonus) {
  return Math.max(0, Math.ceil((Number(infBonus) || 0) / 2));
}

/**
 * Циклический сдвиг результата 1d10 на `delta` в пределах ±⌈Inf.b / 2⌉.
 * 1 ↔ 10 заворачиваются по кругу (1 − 1 = 10; 10 + 1 = 1).
 */
export function shiftHistoryRoll(roll10, infBonus, delta) {
  const base = Math.max(1, Math.min(10, Math.trunc(Number(roll10) || 1)));
  const cap = maxHistoryShift(infBonus);
  const rawDelta = Math.trunc(Number(delta) || 0);
  const clamped = Math.max(-cap, Math.min(cap, rawDelta));
  return (((base - 1 + clamped) % 10) + 10) % 10 + 1;
}

/** Поиск записи в таблице по ключу таблицы и броску 1..10. */
export function lookupArmourHistory(tableKey, roll10) {
  const table = ARMOUR_HISTORY_TABLES[tableKey];
  if (!table) return null;
  const n = Math.max(1, Math.min(10, Math.trunc(Number(roll10) || 1)));
  return table.entries.find(e => n >= e.min && n <= e.max) || null;
}

/** Преобразовать сохранённую запись (id или объект) к каноническому описанию. */
export function getArmourHistoryDef(entry) {
  if (!entry) return null;
  if (typeof entry === "string") return ARMOUR_HISTORY_BY_ID[entry] || null;
  if (typeof entry === "object") {
    if (entry.id && ARMOUR_HISTORY_BY_ID[entry.id]) return ARMOUR_HISTORY_BY_ID[entry.id];
    if (entry.table && (entry.shiftedRoll || entry.roll)) {
      return lookupArmourHistory(entry.table, entry.shiftedRoll || entry.roll);
    }
  }
  return null;
}

// ── Чистые предикаты силовой брони и снятого шлема ───────────────────────────

/** Является ли предмет силовой бронёй (armorType === "power"). */
export function isPowerArmourItem(item) {
  return Boolean(item && item.type === "armor" && item.system?.armorType === "power");
}

/** Может ли броня иметь снимаемый шлем (силовая броня или броня с AP головы > 0; исключая Затвердевшую Кожу). */
export function isHelmetCapableArmor(item) {
  if (!item || item.type !== "armor") return false;
  if (itemHasMech(item, "hardened-skin")) return false;
  return item.system?.armorType === "power" || (Number(item.system?.head) || 0) > 0;
}

/**
 * Активен ли режим «Снятый шлем» на конкретной броне.
 * Возвращает `true` ТОЛЬКО когда включён хоумрул `hrHelmetlessPowerArmour` (или передан `enabled: true`)
 * И у брони `system.helmetOff === true`.
 */
export function isHelmetOffEffective(armor, { enabled } = {}) {
  const on = isHelmetlessEnabled(enabled === undefined ? null : enabled);
  if (!on) return false;
  return Boolean(armor && armor.type === "armor" && armor.system?.helmetOff === true);
}

/**
 * Подавлен ли мод/система брони из-за снятого шлема.
 * Возвращает `true` когда на носителе `isHelmetOffEffective(armor, opts)` и `mod.system.modGroup === "helmet"`.
 */
export function isHelmetModSuppressed(armor, mod, opts = {}) {
  if (!armor || !mod) return false;
  if (!isHelmetOffEffective(armor, opts)) return false;
  return mod.system?.modGroup === "helmet";
}

// ── Вспомогательные чтения состояния экземпляра брони ────────────────────────

/** Дельта ОБ зоны по броску 1d10 для «Уничтоженный и восстановленный». */
export function reconstructedDeltaFromRoll(roll10) {
  const n = Math.trunc(Number(roll10) || 0);
  if (n >= 1 && n <= 3) return -1;
  if (n >= 8 && n <= 10) return 1;
  return 0;
}

/** Нормализовать `system.reconstructedMods` к словарю дельт `{ head, body, arms, legs }`. */
export function normalizeReconstructedMods(raw) {
  const deltas = { head: 0, body: 0, arms: 0, legs: 0 };
  const rows = [];
  const validZones = ["head", "body", "arms", "legs"];

  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length; i++) {
      const entry = raw[i];
      if (typeof entry === "number" && validZones[i]) {
        const d = Math.max(-1, Math.min(1, Math.trunc(entry)));
        deltas[validZones[i]] = d;
        rows.push({ zone: validZones[i], roll: 0, delta: d });
      } else if (entry && typeof entry === "object") {
        const zk = validZones.includes(entry.zone) ? entry.zone : validZones[i];
        if (!zk) continue;
        const roll = Math.trunc(Number(entry.roll) || 0);
        const d = entry.delta !== undefined && entry.delta !== null
          ? Math.max(-1, Math.min(1, Math.trunc(Number(entry.delta) || 0)))
          : reconstructedDeltaFromRoll(roll);
        deltas[zk] = d;
        rows.push({ zone: zk, roll, delta: d });
      }
    }
  } else if (raw && typeof raw === "object") {
    for (const zk of validZones) {
      if (raw[zk] === undefined) continue;
      const v = raw[zk];
      const d = typeof v === "object"
        ? (v?.delta !== undefined ? Math.max(-1, Math.min(1, Math.trunc(Number(v.delta) || 0))) : reconstructedDeltaFromRoll(v?.roll))
        : Math.max(-1, Math.min(1, Math.trunc(Number(v) || 0)));
      const roll = typeof v === "object" ? Math.trunc(Number(v?.roll) || 0) : 0;
      deltas[zk] = d;
      rows.push({ zone: zk, roll, delta: d });
    }
  }

  return { deltas, rows };
}

function readItemFlag(doc, key) {
  if (!doc) return undefined;
  if (typeof doc.getFlag === "function") {
    try { return doc.getFlag(NS, key); } catch { /* ignore */ }
  }
  return doc.flags?.[NS]?.[key];
}

/**
 * Прочитать активный режим «Духа героя» (`"" | "ws" | "bs" | "fearless"`).
 * Безопасно поддерживает как Foundry `LooseBooleanField` (`system.heroTrance: true` + флаг/запись режима),
 * так и прямое строковое значение `system.heroTrance: "ws"|"bs"|"fearless"` в юнит-тестах.
 */
export function readHeroTranceMode(armor, heroEntry = null) {
  const raw = armor?.system?.heroTrance;
  if (typeof raw === "string") {
    const low = raw.trim().toLowerCase();
    if (low === "ws" || low === "bs" || low === "fearless") return low;
    if (!low || low === "false" || low === "off" || low === "0") return "";
  }
  if (!raw) return "";
  const candidates = [
    armor?.system?.heroTranceMode,
    readItemFlag(armor, "heroTranceMode"),
    heroEntry?.tranceMode,
    heroEntry?.mode
  ];
  for (const c of candidates) {
    const low = String(c || "").trim().toLowerCase();
    if (low === "ws" || low === "bs" || low === "fearless") return low;
  }
  return "ws";
}

function actorMatchesChaosGod(actor, chosenGod) {
  const target = String(chosenGod || "").trim().toLowerCase();
  if (!target) return false;
  if (!actor) return false;
  const align = String(actor.system?.alignment || "").trim().toLowerCase();
  if (align === "loyalist" || align === "renegade") return false;
  const rawPatron = String(
    actor.system?.patronGod || actor.system?.allegiance || actor.system?.chaosGod || ""
  ).trim().toLowerCase();
  const actorGod = rawPatron || (align === "heretic" ? "undivided" : "");
  return Boolean(actorGod && actorGod === target);
}

/** Создать пустой нейтральный результат расчёта особенностей силовой брони. */
export function createEmptyArmorHistoryEffects() {
  return {
    active: false,
    entries: [],
    charValueBonus: { ws: 0, bs: 0, s: 0, t: 0, ag: 0, int: 0, per: 0, wp: 0, fel: 0 },
    initMod: 0,
    apAll: 0,
    apZones: { head: 0, body: 0, arms: 0, legs: 0 },
    fearRating: 0,
    meleeFearBonus: 0,
    cohesionMod: 0,
    critDamageBonus: 0,
    hordeMagBonus: 0,
    fearless: false,
    fearResistMod: 0,
    pinningResistMod: 0,
    daemonicPresenceResist: 0,
    skillMods: {
      stealth: 0,
      command: 0,
      dodgeMelee: 0,
      intimidate: 0,
      charm: 0,
      aimVsFoe: 0
    },
    pristineActive: false,
    pristineSoiled: false,
    heroTranceMode: "",
    unknownRoll: 0,
    chosenGod: "",
    chosenGodMatches: false,
    retreatCount: 0,
    notes: [],
    activeStates: []
  };
}

/**
 * Собрать и агрегировать все активные механические эффекты особенностей силовой брони.
 * Когда хоумрул `hrPowerArmourHistories` выключен (или передано `enabled: false`),
 * немедленно возвращает нейтральный нулевой объект.
 */
export function resolveArmorHistories(actor, armor, { enabled, helmetOff } = {}) {
  const out = createEmptyArmorHistoryEffects();
  if (!isPowerArmourHistoriesEnabled(enabled === undefined ? null : enabled)) return out;
  if (!isPowerArmourItem(armor)) return out;

  const rawList = Array.isArray(armor.system?.armourHistories) ? armor.system.armourHistories : [];
  if (!rawList.length) return out;

  const effHelmetOff = helmetOff !== undefined ? Boolean(helmetOff) : isHelmetOffEffective(armor);
  const sys = armor.system || {};

  for (const rawEntry of rawList) {
    const def = getArmourHistoryDef(rawEntry);
    if (!def) continue;
    out.active = true;
    const entryMeta = typeof rawEntry === "object" ? rawEntry : {};
    out.entries.push({
      id: def.id,
      table: def.table,
      tableLabel: ARMOUR_HISTORY_TABLES[def.table]?.label || def.table,
      tableShort: ARMOUR_HISTORY_TABLES[def.table]?.short || def.table,
      name: def.name,
      shortEffect: def.shortEffect,
      roll: Number(entryMeta.roll) || def.min,
      shiftedRoll: Number(entryMeta.shiftedRoll) || Number(entryMeta.roll) || def.min
    });

    switch (def.id) {
      case "let_foe_know":
        out.skillMods.stealth -= 20;
        out.skillMods.command += 10;
        break;

      case "inevitability_of_wrath":
        out.charValueBonus.bs += 5;
        out.skillMods.dodgeMelee -= 10;
        break;

      case "thy_hand_be_scourge":
        out.charValueBonus.ws += 5;
        if (!effHelmetOff) out.charValueBonus.bs -= 5;
        break;

      case "relish_in_death":
        out.critDamageBonus += 2;
        out.hordeMagBonus += 1;
        break;

      case "fury_of_lightning":
        out.charValueBonus.ag += 5;
        out.initMod += 1;
        break;

      case "thy_strength_be_legend":
        out.charValueBonus.s += 10;
        break;

      case "terror_be_thy_friend":
        out.meleeFearBonus += 1;
        out.notes.push("Ужас да станет другом твоим: трейт Fear (+1) против врагов в ближнем бою.");
        break;

      case "lead_from_front":
        out.cohesionMod += 15;
        break;

      case "echo_of_mutations":
        out.notes.push("Эхо мутаций: выберите Дар с одобрения ведущего — при следующем броске по таблице «Дары богов» получите его автоматически.");
        break;

      case "under_gods_gaze": {
        const chosenGod = String(sys.chosenGod || "").trim().toLowerCase();
        out.chosenGod = chosenGod;
        const matches = actorMatchesChaosGod(actor, chosenGod);
        out.chosenGodMatches = matches;
        if (matches) {
          out.apAll += 1;
          const gLabel = CHAOS_GOD_OPTIONS.find(g => g.key === chosenGod)?.label || chosenGod;
          out.activeStates.push({ key: "chosenGod", label: `Под взглядом: ${gLabel} (+1 ОБ)` });
        } else if (chosenGod) {
          const gLabel = CHAOS_GOD_OPTIONS.find(g => g.key === chosenGod)?.label || chosenGod;
          out.notes.push(`Под взглядом богов (${gLabel}): бонус +1 ОБ требует верности и Покровительства выбранной силы.`);
        }
        break;
      }

      case "blood_of_enemy":
        out.fearRating += 1;
        break;

      case "battle_trophies":
        out.skillMods.aimVsFoe += 5;
        break;

      case "blood_of_brother":
        out.cohesionMod += 10;
        break;

      case "blood_of_those_before":
        out.fearResistMod += 10;
        out.pinningResistMod += 10;
        break;

      case "destroyed_and_reconstructed": {
        const norm = normalizeReconstructedMods(sys.reconstructedMods);
        out.apZones.head += norm.deltas.head;
        out.apZones.body += norm.deltas.body;
        out.apZones.arms += norm.deltas.arms;
        out.apZones.legs += norm.deltas.legs;
        const parts = RECONSTRUCTED_ZONES
          .filter(z => norm.deltas[z.key] !== 0)
          .map(z => `${z.label} ${norm.deltas[z.key] > 0 ? "+1" : "−1"}`);
        if (parts.length) {
          out.activeStates.push({ key: "reconstructed", label: `Восстановлен: ${parts.join(", ")}` });
        }
        break;
      }

      case "battle_scarred":
        out.skillMods.intimidate += 10;
        out.skillMods.charm -= 5;
        break;

      case "cannibalised":
        out.notes.push("Каннибализированный: выберите две зоны и модель силовой брони, чьи элементы там установлены.");
        break;

      case "pristine": {
        const soiled = Boolean(sys.pristineSoiled);
        out.pristineSoiled = soiled;
        if (!soiled) {
          out.apAll += 1;
          out.pristineActive = true;
          out.activeStates.push({ key: "pristine", label: "Первозданный (+1 ОБ)" });
        } else {
          out.initMod -= 3;
          out.activeStates.push({ key: "pristine", label: "Первозданный: запятнан (−3 Иниц.)", warn: true });
        }
        break;
      }

      case "warp_taint":
        out.daemonicPresenceResist += 10;
        out.notes.push("Порча Варпа: носитель навсегда получает +10 очков Порчи и +10 к сопротивлению Демоническому присутствию.");
        break;

      case "heros_shame":
        out.charValueBonus.ws += 5;
        out.charValueBonus.bs += 5;
        out.skillMods.command -= 10;
        break;

      case "chosen_of_chaos":
        out.skillMods.command += 5;
        out.fearResistMod += 5;
        out.pinningResistMod += 5;
        break;

      case "unvanquished": {
        const retreats = Math.max(0, Math.trunc(Number(sys.retreatCount) || 0));
        const resist = Math.max(0, 10 - retreats);
        out.retreatCount = retreats;
        out.fearResistMod += resist;
        out.pinningResistMod += resist;
        out.cohesionMod -= 10;
        if (retreats > 0) {
          out.activeStates.push({ key: "unvanquished", label: `Непобедимый: +${resist} (отступл. ${retreats})` });
        }
        break;
      }

      case "last_survivor":
        out.notes.push("Последний выживший: в начале каждого Сговора +1 дополнительное очко Тёмной Славы (сгорает в конце операции, если не потрачено).");
        break;

      case "heros_spirit": {
        const mode = readHeroTranceMode(armor, entryMeta);
        out.heroTranceMode = mode;
        if (mode === "ws") {
          out.charValueBonus.ws += 15;
          out.activeStates.push({ key: "heroTrance", label: "Боевой транс: +15 WS (1d10 Порчи после боя)", warn: true });
        } else if (mode === "bs") {
          out.charValueBonus.bs += 15;
          out.activeStates.push({ key: "heroTrance", label: "Боевой транс: +15 BS (1d10 Порчи после боя)", warn: true });
        } else if (mode === "fearless") {
          out.fearless = true;
          out.activeStates.push({ key: "heroTrance", label: "Боевой транс: Fearless (1d10 Порчи после боя)", warn: true });
        }
        if (mode) {
          out.notes.push("Дух героя (транс активен): после окончания боя персонаж получает 1к10 очков Порчи.");
        }
        break;
      }

      case "unknown_origin": {
        const roll = Math.max(0, Math.min(5, Math.trunc(Number(sys.unknownRoll) || 0)));
        out.unknownRoll = roll;
        const spec = UNKNOWN_ORIGIN_ROLLS[roll];
        if (spec) {
          if (spec.stat) out.charValueBonus[spec.stat] += spec.value;
          if (spec.pinningResistMod) out.pinningResistMod += spec.pinningResistMod;
          out.activeStates.push({ key: "unknownOrigin", label: `Дух 1d5 → ${spec.label}` });
        } else {
          out.notes.push("Неизвестное происхождение: бросьте 1d5 в начале Сговора для поведения машинного духа.");
        }
        break;
      }
    }
  }

  return out;
}

/**
 * Агрегированный расчёт состояния силовой брони (снятый шлем + особенности)
 * по всем надетым комплектам брони актёра.
 */
export function resolveActorPowerArmour(actor, { helmetlessEnabled, historiesEnabled } = {}) {
  const hlOn = isHelmetlessEnabled(helmetlessEnabled === undefined ? null : helmetlessEnabled);
  const hiOn = isPowerArmourHistoriesEnabled(historiesEnabled === undefined ? null : historiesEnabled);
  const agg = createEmptyArmorHistoryEffects();
  const items = actor?.items ? [...actor.items] : [];
  const equippedArmors = items.filter(i => i?.type === "armor" && i.system?.equipped);

  const primaryPower = equippedArmors.find(isPowerArmourItem) || null;
  const primaryHelmet = primaryPower || equippedArmors.find(isHelmetCapableArmor) || null;
  const helmetOffArmors = equippedArmors.filter(a => isHelmetOffEffective(a, { enabled: hlOn }));
  const helmetOff = helmetOffArmors.length > 0;
  const powerHelmetOff = helmetOffArmors.some(isPowerArmourItem);
  const byArmorId = {};

  for (const armor of equippedArmors) {
    const res = resolveArmorHistories(actor, armor, {
      enabled: hiOn,
      helmetOff: isHelmetOffEffective(armor, { enabled: hlOn })
    });
    const aid = armor.id ?? armor._id ?? "";
    if (aid) byArmorId[aid] = res;
    if (!res.active) continue;

    agg.active = true;
    agg.entries.push(...res.entries.map(e => ({ ...e, armorId: aid, armorName: armor.name || "" })));
    for (const k of Object.keys(agg.charValueBonus)) {
      agg.charValueBonus[k] += res.charValueBonus[k] || 0;
    }
    agg.initMod += res.initMod;
    agg.apAll += res.apAll;
    for (const z of Object.keys(agg.apZones)) {
      agg.apZones[z] += res.apZones[z] || 0;
    }
    agg.fearRating += res.fearRating;
    agg.meleeFearBonus += res.meleeFearBonus;
    agg.cohesionMod += res.cohesionMod;
    agg.critDamageBonus += res.critDamageBonus;
    agg.hordeMagBonus += res.hordeMagBonus;
    if (res.fearless) agg.fearless = true;
    agg.fearResistMod += res.fearResistMod;
    agg.pinningResistMod += res.pinningResistMod;
    agg.daemonicPresenceResist += res.daemonicPresenceResist;
    for (const sk of Object.keys(agg.skillMods)) {
      agg.skillMods[sk] += res.skillMods[sk] || 0;
    }
    if (res.pristineActive) agg.pristineActive = true;
    if (res.pristineSoiled) agg.pristineSoiled = true;
    if (res.heroTranceMode) agg.heroTranceMode = res.heroTranceMode;
    if (res.unknownRoll) agg.unknownRoll = res.unknownRoll;
    if (res.chosenGod) {
      agg.chosenGod = res.chosenGod;
      if (res.chosenGodMatches) agg.chosenGodMatches = true;
    }
    agg.retreatCount += res.retreatCount;
    agg.notes.push(...res.notes);
    agg.activeStates.push(...res.activeStates.map(s => ({ ...s, armorId: aid })));
  }

  return {
    ...agg,
    equippedId: primaryHelmet?.id ?? primaryHelmet?._id ?? "",
    powerArmorId: primaryPower?.id ?? primaryPower?._id ?? "",
    hasPowerArmour: Boolean(primaryPower),
    hasHelmetCapable: Boolean(primaryHelmet),
    helmetOff,
    powerHelmetOff,
    helmetlessEnabled: hlOn,
    historiesEnabled: hiOn,
    histories: agg.entries,
    hasPristine: agg.entries.some(e => e.id === "pristine"),
    hasHeroSpirit: agg.entries.some(e => e.id === "heros_spirit"),
    hasUnknownOrigin: agg.entries.some(e => e.id === "unknown_origin"),
    byArmorId
  };
}
