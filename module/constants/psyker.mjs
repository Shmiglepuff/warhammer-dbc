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

// Книга Трона Revised, гл. V (стр. 184): таблица дальности и помех астропатии.
export const ASTRO_DISTANCES = [
  { key: "system",    label: "Одна звёздная система (+10 / −1 искаж.)",       testMod: 10,  distMod: -1, time: "Мгновенно — 1d5 часов" },
  { key: "subsector", label: "Свой Субсектор (+0 / +0 искаж.)",               testMod: 0,   distMod: 0,  time: "1d5 часов — 1d5 дней" },
  { key: "sector",    label: "Свой Сектор (−10 / +0 искаж.)",                 testMod: -10, distMod: 0,  time: "1d5 дней — 1d5 недель" },
  { key: "neighbor",  label: "Соседний Сектор (−20 / +1 искаж.)",             testMod: -20, distMod: 1,  time: "1d5 недель" },
  { key: "segmentum", label: "Два сектора / Сегментум (−30 / +2 искаж.)",     testMod: -30, distMod: 2,  time: "1d5 недель — 1d5 месяцев" }
];

export const ASTRO_INTERFERENCE = [
  { key: "none",      label: "Без доп. помех (+0 / +0)",                      testMod: 0,   distMod: 0,  breaksCap: false },
  { key: "noRelay",   label: "Нет ретранслятора / блокада (−10 / +1)",        testMod: -10, distMod: 1,  breaksCap: true },
  { key: "warpStorm", label: "Варп-шторм / край Астрономикона (−20 / +2)",    testMod: -20, distMod: 2,  breaksCap: true }
];

// Книга Трона Revised, гл. V (стр. 184): искажение астропатического послания.
// 3+ Успеха: чисто · 1–2 Успеха: 1d8 + моды (макс. 8 без шторма/блокады) · 1–2 Провала: 1d10+(Провалы−1)+моды · 3+ Провала: Крик (10+).
export const ASTRO_DISTORTION = [
  { min: 1, max: 2, name: "Туман", text: "Смысл ясен, но детали утеряны: имена, числа и даты не разобрать." },
  { min: 3, max: 4, name: "Эхо Прошлого", text: "В послание вплетено старое послание. Астропат не знает, какая часть новая." },
  { min: 5, max: 6, name: "Символы", text: "Послание пришло образами. Толкование требует 1 часа работы и теста Scholastic Lore (Cryptology)−10 или Forbidden Lore (Psykers)−10." },
  { min: 7, max: 7, name: "Чужой Голос", text: "Послание перехвачено или подменено (ксеносы, культ, чужой астропат, Astral Deception). Подделка неотличима без теста Psyniscience−20 или Scholastic Lore (Cryptology)−20." },
  { min: 8, max: 8, name: "Слишком Поздно / Слишком Рано", text: "Послание пришло на месяцы или годы раньше либо позже отправки." },
  { min: 9, max: 9, name: "Шёпот Бездны", text: "В послании что-то, чего не отправляли. Тест W−10, иначе 1d5 Порчи от Провала." },
  { min: 10, max: 99, name: "Крик", text: "Послание разбивается о Варп: астропат и хористы получают по 1d10 временного урона к W (если Мастер Хора не смягчил удар), а в месте приёма срабатывает Варп-Феномен (бросок без модификатора, с учётом правил Хора Империума)." }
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
  runeFate:      { label: "Руна Судьбы",            req: "бPR 6+, Руна Судьбы (привязана к ауре)", testMod: 0, ePR: 0, phenMod: 0,
                   runeMode: true, phenOnly66: true,
                   note: "Книга Аэльдари (docx): требует бPR 6+ (руна должна быть привязана к ауре). Только Безопасный/Обычный режим; Феномен лишь на 66 в Обычном. Нельзя использовать с психосилами через Cor и Божественными дисциплинами (в т.ч. Ревенант, Фантасмагория). По выбору псайкера уменьшает цену поддержания психосилы до 0 (работает только на 1 манифестацию)." },
  runeBattle:    { label: "Руна Битвы",             req: "Руна Битвы касается кожи/пси-брони (при бPR 5+ — привязывается к ауре)", testMod: 0, ePR: 0, phenMod: 0,
                   runeMode: true, phenOnly66: true,
                   note: "Книга Аэльдари (docx): ниже бPR 5 должна касаться кожи или быть частью психически проводимой брони; при бPR 5+ может быть привязана к ауре. Только Безопасный/Обычный режим; Феномен лишь на 66 в Обычном. Нельзя использовать с психосилами через Cor и Божественными дисциплинами (в т.ч. Ревенант, Фантасмагория). Позволяет манифестировать две РАЗНЫЕ психосилы одной стоимости действия одновременно; обе поддерживаются как одна (берётся наибольшее значение) и развеиваются вместе." },
  escalation:    { label: "Эскалация (Пси-Усилитель)", req: "Имплант Пси-Усилитель / Psi-Booster (Книга Трона Revised, стр. 177)", testMod: 0, ePR: 0, phenMod: 15, perilsMod: 0, escalation: true,
                   note: "Книга Трона Revised (стр. 177): Comm.Q +2 эPR дальности (макс. ×2; не Сам/Касание), +1 м/2 эPR (▲, макс. +6 м) Spray или +1 м/3 эPR (▼, макс. +3 м) Blast ценой +15 ТОЛЬКО к Феноменам (без Прорывов; не гасится Ошейником). Poor: +15, Good: +20, Best: +25 к Феноменам." },
  // Книга Трона Revised, гл. V: Пути Силы Империума (Инкантации, Жертва, Нечестивые Символы для лоялиста — Прегрешение).
  litany:        { label: "Литании Санкционирования", req: "Талант Sanctioned Discipline", testMod: 0, ePR: 1, phenMod: 10, loyal: true, litanyLimit: true,
                   note: "Книга Трона Revised (стр. 131): +1 полудействие к манифестации (НЕ для Полного действия, Реакции и Редких дисциплин); +1 эPR, Феномены +10." },
  holyWard:      { label: "Святые Обереги",         req: "Common Lore (Imperial Creed) +0", testMod: -10, ePR: 0, phenMod: 0, loyal: true,
                   note: "Книга Трона Revised (стр. 131): как Нечестивые Символы (−10/−20, 3 или 6 Ходов), только Тауматургия (Ограждение и Примарис), ауры и барьеры; макс. W.b оберегов (проём до 3 м, до 24 ч). Демон пересекает с тестом W−10 (1/Ход; Высший Демон +10 и при прорыве разрушает оберег)." },
  imperialChoir: { label: "Хор Империума",          req: "хор санкционированных псайкеров", testMod: 10, ePR: 0, phenMod: 0, loyal: true,
                   note: "Книга Трона Revised (стр. 131–132): хор санкционированных +10 к Психотесту; у Связанных Душой урон Ран от Прорыва (не потеря Характеристик и не Порча) делится поровну с округлением вверх, если Хормейстер не сбросил Прорыв на одного хориста." },
  nativeSoil:    { label: "Родная Землюшка",        req: "Космический Волк", testMod: 0, ePR: 0, phenMod: 0,
                   runeMode: true, phenOnly66_99: true, nativeSoil: true, loyal: true,
                   note: "Книга Трона Revised (стр. 143–144): только Безопасный/Обычный режим (без сил на Cor и Божественных); Феномен лишь на дублях 66 и 99 (не отменяется Костяными Амулетами). Для Темпестас, Прорицания и Криомантии: Linguistics (Fenrisian) даёт +5 (+0/+10), +10 (+20/+30) или +15 (Mastery)." },
  sigilliteRunes: { label: "Руны Сигиллитов",       req: "Элитный Архетип Сигиллит", testMod: 10, ePR: 0, phenMod: 0,
                   runeMode: true, phenOnly88_99: true, perilsMod: -15, perilsCap: -25, loyal: true,
                   note: "Книга Трона Revised (стр. 169): встроенный Good.Q Психофокус (+10), −20 на обнаружение, только Безопасный/Обычный режим; Феномен на 88 и 99; Прорыв −15 (суммарно макс. −25, откл. при Cor 31+, где 96–99 даёт +1 Порчу от Провала). Руны Реестра стоят (треб. бPR × 2, мин. 2) Рун; запись за ½ XP (▲ к 50, мин. 100 xp)." }
};
