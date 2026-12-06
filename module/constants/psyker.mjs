// module/constants/psyker.mjs

// ── Природа Дара ────────────────────────────────────────────────────────────
// Параметры Природы Дара (Усиленный режим = push):
//   pushBonusType: "fixed" → pushBonus; "roll" → pushFormula (бонус к эPR)
//   pushPhenType:  "flat"  → pushPhenValue фикс. к броску Феноменов;
//                  "perPoint" → pushPhenValue × (бонусные пункты PR)
//   normalPhenMod: модификатор к броску Феноменов в Обычном режиме
//   isChaos: Хаосит (Варп-Шок не накладывает на него Порчу)
export const PSY_NATURES = {
  bound: {
    label: "Связанный",
    pushBonusType: "fixed", pushBonus: 3,
    pushPhenType: "flat", pushPhenValue: 10,
    normalPhenMod: 0,
    ignoresOwnPhenomena: false, isChaos: false
  },
  unbound: {
    label: "Несвязанный",
    // Стр. 289: «от +1 до +5 к эPR, ценой +5 к Феноменам за каждый пункт» — выбор игрока.
    pushBonusType: "choice", pushChoiceMax: 5,
    pushPhenType: "perPoint", pushPhenValue: 5,
    normalPhenMod: 10,
    ignoresOwnPhenomena: false, isChaos: false
  },
  daemonic: {
    label: "Демонический",
    // Стр. 289: «от +1 до +4 к эPR, ценой +10 к Феноменам за каждый пункт» — выбор игрока.
    pushBonusType: "choice", pushChoiceMax: 4,
    pushPhenType: "perPoint", pushPhenValue: 10,
    normalPhenMod: 10,
    ignoresOwnPhenomena: true, isChaos: true
  },
  // Природа Дара Аэльдари — используется автоматически для рас Аэльдари.
  // Усиленный режим: игрок выбирает бонус +1..+4 к эPR, ценой +15 к броску
  // Феноменов за каждый пункт (т.е. +15..+60).
  ancientMastery: {
    label: "Древнее Мастерство",
    pushBonusType: "choice", pushChoiceMax: 4,
    pushPhenType: "perPoint", pushPhenValue: 15,
    normalPhenMod: 0,
    ignoresOwnPhenomena: false, isChaos: false, isEldar: true
  }
};

// ── Режимы манифестации ─────────────────────────────────────────────────────
export const PSY_MODES = {
  safe: {
    label: "Безопасный",
    desc: "эPR = ½ mPR (окр. вверх). Феномены не вызываются.",
    phenomena: "never"
  },
  normal: {
    label: "Обычный",
    desc: "эPR = mPR. Феномен при любом дубле на успешном психотесте или натуральном 99.",
    phenomena: "double"
  },
  push: {
    label: "Усиленный",
    desc: "эPR = mPR + бонус (зависит от Природы Дара). Феномен вызывается всегда.",
    phenomena: "always"
  }
};

// ── Типы психосил ───────────────────────────────────────────────────────────
export const PSY_POWER_TYPES = {
  attack:       "Атака",
  aura:         "Аура",
  infusion:     "Вливание",
  duration:     "Длительная (X)",
  change:       "Изменение (X)",
  touch:        "Касание",
  indirect:     "Непрямое",
  summon:       "Призыв",
  psychicBlade: "Психический Клинок",
  psychicShoot: "Психострельба",
  concentration:"Концентрация",
  cycle:        "Цикл",
  other:        "Прочее"
};

// Подтипы Психострельбы
export const PSY_SHOOT_SUBTYPES = {
  "":        "—",
  projectile:"Психический Снаряд",
  barrage:   "Психический Обстрел",
  storm:     "Психический Шторм",
  blast:     "Психический Взрыв (X)",
  breath:    "Психическое Дыхание"
};

// ── Действия ────────────────────────────────────────────────────────────────
export const PSY_ACTIONS = {
  free:     "Свободное",
  reaction: "Реакция",
  half:     "Полудействие",
  full:     "Полное действие",
  extended: "Длительное"
};

// Книга Трона, гл. V: искажение астропатического послания (1d10, +1 за каждый Провал сверх первого).
export const ASTRO_DISTORTION = [
  { min: 1, max: 2, name: "Туман", text: "Смысл ясен, но детали утеряны: имена, числа и даты не разобрать." },
  { min: 3, max: 4, name: "Эхо Прошлого", text: "В послание вплетено старое послание. Астропат не знает, какая часть новая." },
  { min: 5, max: 6, name: "Символы", text: "Послание пришло образами. Толкование — тест Scholastic Lore (Cryptology) или Forbidden Lore (Psykers) −10." },
  { min: 7, max: 7, name: "Чужой Голос", text: "Послание перехвачено или подменено (ксеносы, культ, другой астропат). Подделка неотличима без теста −20." },
  { min: 8, max: 8, name: "Слишком Поздно / Слишком Рано", text: "Послание пришло на годы раньше или позже отправки." },
  { min: 9, max: 9, name: "Шёпот Бездны", text: "В послании что-то, чего не отправляли. Тест W−10, иначе 1d5 Порчи." },
  { min: 10, max: 99, name: "Крик", text: "Послание разбивается о Варп: астропат и хористы получают по 1d10 урона в W, в месте приёма — Феномен." }
];

// ── Пути Силы ───────────────────────────────────────────────────────────────
// testMod — мод. к психотесту; ePR — прибавка к эПР; phenMod — мод. к броску
// Феноменов. note — текст для тех Путей, что не автоматизируются полностью.
export const PSY_PATHS = {
  "":            { label: "— Без Пути —",          req: "",                                          testMod: 0,  ePR: 0, phenMod: 0,  note: "" },
  psychofocus:   { label: "Психофокус",            req: "психофокус в руке/контакте с кожей",         testMod: 0,  ePR: 0, phenMod: 0,  focusTest: true, note: "Свободное действие, тест W+0 (1/ход, в свой Ход): Успех +10, Крит. успех +15, Крит. провал −10 к этому психотесту." },
  incantation:   { label: "Инкантация",            req: "Талант Blasphemous Incantation",             testMod: 0,  ePR: 1, phenMod: 20, loyalSin: true, note: "Полудействие→полное действие при манифестации." },
  meditation:    { label: "Медитация",             req: "Талант Meditation",                          testMod: 0,  ePR: 3, phenMod: 0,  note: "Требует концентрации; развеивается при Оглушении." },
  corpus:        { label: "Телесная Конверсия",     req: "Талант Corpus Conversion",                   testMod: 0,  ePR: 0, phenMod: 0,  corpusConversion: true, note: "При Успехе психотеста: +T.b Успехов (или +1d10 урона) ценой 1d10 урона в T. Недоступно Астартес, демонам и одержимым." },
  sacrifice:     { label: "Жертва",                req: "Талант Sacrifice",                           testMod: 0,  ePR: 0, phenMod: 0, loyalSin: true,  note: "Ритуал 1d5 мин: +1 эПР за каждый нечётный Успех Forbidden Lore (Warp) (вручную)." },
  unholy:        { label: "Нечестивые Символы",     req: "Scholastic Lore (Occult) +0",                testMod: -10, ePR: 0, phenMod: 0, loyalSin: true, note: "Символы на объекте/персонаже: психотест −10, позволяет перебросить Феномен (оставив второй результат) либо расширить область." },
  familiar:      { label: "Псайбер-Фамильяр",       req: "связанный псайбер-фамильяр",                 testMod: 0,  ePR: 0, phenMod: 0,  note: "Дальность считается от фамильяра." },
  personal:      { label: "Личный Фокус",           req: "Scholastic Lore (Occult) +10",               testMod: 0,  ePR: 0, phenMod: 0,  note: "Личный фокус из материала псайкера; применим только к нему." },
  choir:         { label: "Психический Хор",        req: "Forbidden Lore (Warp) +0",                   testMod: 0,  ePR: 0, phenMod: 0,  note: "Хормейстер: +1 к 6PR за каждого Хориста (см. правила)." },
  runeFate:      { label: "Руна Судьбы",            req: "Руна Судьбы касается кожи (при бPR 6+ — привязана к ауре)", testMod: 0, ePR: 0, phenMod: 0,
                   runeMode: true, phenOnly66: true,
                   note: "Книга Аэльдари (docx): только Безопасный/Обычный режим; Феномен лишь на 66 в Обычном. Снижает цену действия на 1 ступень и снижает стоимость поддержания до 0 (при активной Руне Судьбы)." },
  runeBattle:    { label: "Руна Битвы",             req: "бPR 5+, Руна Битвы касается кожи (при бPR 6+ — к ауре)", testMod: 0, ePR: 0, phenMod: 0,
                   runeMode: true, phenOnly66: true,
                   note: "Книга Аэльдари (docx): с бPR 5+; только Безопасный/Обычный режим; Феномен лишь на 66 в Обычном. Позволяет манифестировать две РАЗНЫЕ психосилы одновременно; при поддержании обеих берётся наибольшая стоимость поддержания." },
  escalation:    { label: "Эскалация (Пси-Усилитель)", req: "Пси-Усилитель / Psi-Booster (Жабья Книга)", testMod: 0, ePR: 0, phenMod: 10, perilsMod: 10, escalation: true,
                   note: "Жабья Книга: +3 эPR к дальности (или +2/PR к Spray и +0.5/PR к Blast в зависимости от качества) ценой +5/+10/+15/+20 к Феноменам и Прорывам." },
  // Книга Трона, гл. V: Пути Силы Империума (Инкантации, Жертва, Нечестивые Символы для лоялиста — Прегрешение).
  litany:        { label: "Литании Санкционирования", req: "Талант Sanctioned Discipline", testMod: 0, ePR: 1, phenMod: 5, loyal: true,
                   note: "Книга Трона: формулы Схоластики — манифестация на одно полудействие дольше; +1 эPR, Феномены от силы только +5." },
  holyWard:      { label: "Святые Обереги",         req: "Common Lore (Imperial Creed) +0", testMod: -10, ePR: 0, phenMod: 0, loyal: true,
                   note: "Книга Трона: оберег (освящённые чернила или серебро, 6 Ходов, тест Common Lore (Imperial Creed)+0) — как Нечестивые Символы (−10 к психотесту), но только для Тауматургии, аур и барьеров. Демон пересекает оберег на предмете лишь с тестом W−20." },
  imperialChoir: { label: "Хор Империума",          req: "хор санкционированных псайкеров", testMod: 10, ePR: 0, phenMod: 0, loyal: true,
                   note: "Книга Трона: хор санкционированных +10 к Психотесту; у хора Связанных Душой урон Прорыва делится поровну между хористами." },
  sigilliteRunes: { label: "Руны Сигиллитов (Жаба)", req: "Элитный Архетип Последователь Ордена Сигиллитов", testMod: 0, ePR: 0, phenMod: 0,
                   runeMode: true, phenOnly99: true, perilsMod: -30, loyal: true,
                   note: "Книга Трона / Жаба: только Безопасный/Обычный режим; Феномен лишь на 99, −30 к Прорыву. Псайкер сотворяет руны и складывает силы; руна изучается за 50 xp." }
};
