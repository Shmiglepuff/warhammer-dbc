// module/constants/gene-seed.mjs
// Импланты Геносемени космодесантника (корбук стр. 7 и 485-488) и мутации
// Геносемени легионов/орденов (стр. 489-506) в машинном виде.
// Органы можно отметить утраченными на листе (system.geneSeed.lost); мутация
// легиона может «выключить» орган (off). Что делает каждый орган
// автоматически — поле auto; остальное — памятка (effect).
// Логика — helpers/physiology.mjs.

export const GENE_SEED_ORGANS = [
  { id: "heart2", n: 1, name: "Второе Сердце",
    effect: "Unnatural S (+1) и Unnatural T (+1); иммунитет к Усталости от форсированного марша; активные действия считаются отдыхом, отдых — постельным режимом; переживает остановку основного сердца.",
    auto: "лечение «как Космодесантник»; без органа −1 к Unnatural S и T" },
  { id: "ossmodula", n: 2, name: "Оссмодула",
    effect: "Рост 2,1–2,3 м, керамитовый скелет, рёбра-панцирь. Unnatural T (+2), Size (1), Nimble (+5). С Бископеей — сон в жёсткой броне без последствий.",
    auto: "без органа −2 к Unnatural T, −1 Размер, −5 Nimble" },
  { id: "biscopea", n: 3, name: "Бископея",
    effect: "Мышечная масса: Unnatural S (+2) и Nimble (+5).",
    auto: "без органа −2 к Unnatural S, −5 Nimble" },
  { id: "haemastamen", n: 4, name: "Гемастамен",
    effect: "Кровь переносит больше кислорода; иммунитет к углекислому и угарному газу. Unnatural S (+1) и Unnatural T (+1).",
    auto: "без органа −1 к Unnatural S и T" },
  { id: "larraman", n: 5, name: "Орган Ларрамана",
    effect: "Кровь мгновенно сворачивается: Кровотечение — d20 вместо d10; затягивает Кровотечение тестом T+0 в начале Хода.",
    auto: "d20 на Кровотечение и тест T+0 в начале Хода — в автоматизации ходов" },
  { id: "catalepsean", n: 6, name: "Каталептический Узел",
    effect: "До 3 месяцев без сна, 3 ч здорового сна в день; мозг восприимчив к гипно-индоктринации." },
  { id: "preomnor", n: 7, name: "Преомнор",
    effect: "+20 к тестам T против съеденных и выпитых ядов; при Успехе яд задержан — можно выплюнуть. Переваривает траву, древесину, кости, гниль.",
    auto: "галочка «+20 против съеденного яда» в окне теста T" },
  { id: "omophagea", n: 8, name: "Омофагея",
    effect: "Съев мозг разумного существа — часть воспоминаний тестом I+0 (Успехи — сколько и чего, решает ГМ)." },
  { id: "multilung", n: 9, name: "Мульти-лёгкое",
    effect: "Переброс тестов T против удушья, +30 против вдыхаемых газов; дышит водой (Amphibious); дышит со сломанными рёбрами.",
    auto: "галочка «+30 против газа» и памятка переброса в окне теста T" },
  { id: "occulobe", n: 10, name: "Оккулоб",
    effect: "Heightened Senses (Sight); мгновенная адаптация к свету — Blinding не дольше 1 Раунда.",
    auto: "Ослепление от свойств оружия обрезается до 1 Раунда" },
  { id: "lyman", n: 11, name: "Ухо Лимана",
    effect: "Heightened Senses (Hearing); иммунитет к укачиванию и дезориентации; без штрафа атак при высадке Orbital Deployment." },
  { id: "susan", n: 12, name: "Сус-ан Мембрана",
    effect: "Крит. Эффект «смерть» при Ранах не ниже −15: тест W+30 — вместо смерти замедленная анимация (без сознания, Беспомощен). Вывод — апотекарион, Medicae−40.",
    auto: "кнопка «Сус-ан Мембрана: W+30» в карточке урона со смертельным критом" },
  { id: "melanochrome", n: 13, name: "Меланохром",
    effect: "Кожа темнеет от УФ и ионизирующего излучения; ограниченная стойкость к фоновой радиации (не к оружию Rad)." },
  { id: "oolitic", n: 14, name: "Оолитическая Почка",
    effect: "Resistance (Poisons), переброс тестов T против ядов, иммунитет к обычным болезням и слабым наркотикам. Смертельный урон от яда — вместо смерти без сознания на 1 час.",
    auto: "памятка переброса в окне теста T" },
  { id: "neuroglottis", n: 15, name: "Нейроглотис",
    effect: "Определяет яды и химикаты на вкус тестом Awareness+0; выслеживает по вкусу и запаху." },
  { id: "mucranoid", n: 16, name: "Мукраноид",
    effect: "Resistance (Cold, Heat), переброс тестов T против холода, жары и вакуума.",
    auto: "памятка переброса в окне теста T" },
  { id: "betcher", n: 17, name: "Железа Бетчера",
    effect: "Кислотный плевок: Rng 3 м, 1d5 C, Pen 4, Corrosive (3), Independent, Precise (не в шлеме/респираторе); в глаза — Blinding (3). Перегрызает решётки за 10 мин–1 ч.",
    auto: "оружие «Кислотный Плевок» выдаётся кнопкой на панели" },
  { id: "progenoids", n: 18, name: "Прогеноиды",
    effect: "Шейный созревает через 10 лет (удаление Medicae−30), грудной — через 5 (только после смерти; при жизни Medicae−50 и отторжение). Извлечение из мёртвого — Medicae+0, −10 за сутки." },
  { id: "carapace", n: 19, name: "Чёрный Панцирь",
    effect: "Связь с ЭФМ и сенсорами силовой брони: сохраняет Nimble в силовой броне (не в Терминаторской и Экзо-Костюмах). Без брони — нагрудник AP 4.",
    auto: "Nimble в силовой броне и AP 4 на торс без брони" }
];
export const PRIMARIS_GENE_ORGANS = [
  { id: "sinewCoils", n: "3а", name: "Витые Жилы (Примарис)", primaris: true,
    effect: "Дурометаллические кабели поверх сухожилий (установка между Бископеей и Гемастаменом: Medicae−30 + For.Lore (Astartes)+0, провал — d10 урона в T). +1 Unnatural (S) и +1 Unnatural (T), +1 рана. Poor.Q: без +1 раны. Good.Q: +10 Athletics. Best.Q: как Good.Q и +10 Acrobatics.",
    auto: "без органа −1 к Unnatural S и T, −1 Рана" },
  { id: "magnificat", n: "3б", name: "Магнификат (Примарис)", primaris: true,
    effect: "Доля в коре мозга, усиливающая рост и прочие импланты (установка между Бископеей и Гемастаменом: Medicae−30 + For.Lore (Astartes)+0, провал — d10 урона в T; итог всех имплантов — UnS (6) и UnT (6)). +1 Unnatural (S) и +1 Unnatural (T), +1 рана. Poor.Q: без +1 раны. Good.Q: +2 раны. Best.Q: +3 раны.",
    auto: "без органа −1 к Unnatural S и T, −1 Рана" },
  { id: "belisarianFurnace", n: "3в", name: "Велизариево Горнило (Примарис)", primaris: true,
    effect: "Подключено к обоим сердцам. При уроне до Тяжело/Критически раненого состояния даёт Regeneration (+T.b) и +5×T.b на тесты Регенерации; каждый ход трейт −2 и бонус −10; затем гибернация (обычно 1/миссию). Poor.Q: Regeneration (+½T.b окр.▲) и +2×T.b. Good.Q: +30 на любые тесты регенерации. Best.Q: как Good.Q + пассивно Regeneration (+5)." }
];

export const GENE_ORGAN_BY_ID = Object.fromEntries(
  [...GENE_SEED_ORGANS, ...PRIMARIS_GENE_ORGANS].map(o => [o.id, o])
);

// ── Мутации Геносемени легионов и орденов (числовые/отключающие части) ─────
// off — органы, которые «не работают»; val — прибавки к ЗНАЧЕНИЮ характеристик;
// init — к Инициативе; wounds — к Ранам (выдаются при применении легиона);
// tests — галочки в окне теста; traits — трейты, выдаваемые с Геносеменем;
// noCarapaceNimble — Чёрный Панцирь не сохраняет Nimble.
// Ордена без своей записи: «Как у …» в тексте — наследуют легион, иначе мутаций нет.
const LEGION = {
  I:    { notes: ["Геносемя Тёмных Ангелов: стабильное, без генетических мутаций органов."] },
  III:  { tests: [{ skill: "awareness", label: "Ухо Лимана: тест слуха", mod: 20 }] },
  IV:   { bionicRecoveryMult: 4,
          tests: [{ skill: "medicae", label: "Бископея/Оолитическая Почка (Железные Воины): операции бионики и имплантация", mod: 20 }],
          notes: ["Бископея/Оолитическая Почка: +20 на операции бионики, ×4 восстановление; Прогеноиды: нет отторжения, +20 на имплантацию, возраст 10–18 (можно с 1 физ. мутацией)."] },
  V:    { tests: [{ skill: "operate", label: "Ухо Лимана (Белые Шрамы): байки / Fast", mod: 10 }] },
  VI:   { traits: [
            { name: "Bite (2) / Укус (2)", benefit: "Оссмодула Космических Волков: клыки хищника (к 80 годам куб укуса 1d10)." }
          ],
          tests: [{ skill: "awareness", label: "Спираль Каниса: обоняние / вкус", mod: 10 }],
          notes: ["Канис Хеликс: Heightened Senses (Smell, Taste); к 80 годам укус 1d10; Прогеноиды +5 лет к верхнему возрасту имплантации."] },
  VII:  { off: ["susan", "betcher"], wounds: 5 },
  VIII: { noBlindCap: true,
          traits: [{ name: "Dark Sight / Тёмное Зрение", benefit: "Оккулоб Повелителей Ночи: видит во тьме; зрение во тьме +20, в полутьме +10, на свету +0, на ярком свету −10. Не защищает от ослепления." }] },
  IX:   { tests: [{ char: "int", label: "Омофагея (Кровавые Ангелы): память из выпитой крови", mod: 0 }],
          notes: ["Гемастамен: стареет в 5 раз медленнее; Омофагея считывает память из выпитой крови; Прогеноиды совместимы с «почти-людьми»."] },
  X:    { notes: ["Геносемя Железных Рук: стабильное, без генетических мутаций органов."] },
  XII:  { tests: [{ char: "wp", label: "Каталептический Узел (Пожиратели Миров): против ментальных расстройств (без Гвоздей Мясника)", mod: 30 }],
          notes: ["Каталептический Узел: +30 против ментальных расстройств от регулярного дружеского общения (Гвозди Мясника подавляют эффект)."] },
  XIII: { notes: ["Геносемя Ультрамаринов: эталонная стабильность и чистота, без мутаций органов."] },
  XIV:  { tests: [{ char: "t", label: "Оолитическая Почка: против болезней и ядов", mod: 20 }] },
  XV:   { traits: [
            { name: "Psyker / Псайкер (Вирд — Тысяча Сынов)", benefit: "Каталептический Узел Тысячи Сынов: мутация Вирд (как Связанный псайкер) и Талант Psy Rating." }
          ],
          notes: ["Каталептический Узел: мутация Вирд (Связанный) и Талант Psy Rating."] },
  XVI:  { notes: ["Оссмодула (Чёрный Легион): 10% шанс внешнего сходства черт лица с Хорусом."] },
  XVII: { notes: ["Геносемя Несущих Слово: стабильное, без генетических мутаций органов."] },
  XVIII:{ noBlindCap: true, fireSoak: 4, radSoak: 1, val: { s: 10, t: 10, ag: -10 }, init: -2,
          tests: [{ char: "t", label: "Мукраноид: против жара", mod: 20 }] },
  XIX:  { off: ["mucranoid", "betcher"] },
  XX:   { notes: ["Оссмодула: на 10–25% выше обычного десантника (Размер 1)."] },
  GK:   { notes: ["Геносемя Серых Рыцарей (от Императора): не подвержено генетической деградации и мутациям."] },
  BR:   { off: ["mucranoid", "betcher"],
          tests: [{ char: "int", label: "Омофагея (Кровавые Вороны): память из выпитой крови", mod: 0 }],
          notes: ["Мукраноид и Железа Бетчера не работают; Гемастамен — старение ×5 медленнее; Омофагея — память из выпитой крови; Каталептический Узел — 20% мутация Вирд (Связанный) и Psy Rating."] },
  RS:   { betcherUpgrade: { damage: "1d10", corrosive: 4, rerollBest: true },
          notes: ["Гиперактивная Железа Бетчера: урон плевка 1d10, Corrosive (4), дополнительный переброс с выбором лучшего поверх прочих бонусов; эталонная чистота геносемени."] }
};
const CHAPTER = {
  consortium:    { unnatural: { int: 2 },
                   notes: ["Каталептический Узел Консорциума: Трейт Unnatural Intelligence (+2)."] },
  mantis:        { notes: ["Преомнор (Воины Богомолы): связан с боевым трансом «Боевая Дымка»."] },
  destroyers:    { tests: [{ char: "wp", label: "Каталептический Узел (Уничтожители): против ментальных расстройств и травм", mod: -20 }],
                   notes: ["Каталептический Узел: −20 против ментальных расстройств/травм; Прогеноиды: 50% несовместимости; в тестах Лоялистов против мутаций выбирается худший результат."] },
  invaders:      { notes: ["Прогеноиды (Захватчики): совместимость с «почти-людьми» миров смерти."] },
  souldrinkers:  { tests: [{ char: "int", label: "Омофагея (Испивающие Души): память из спинного мозга и эмоции за последний день", mod: 0 }],
                   notes: ["Омофагея: считывает память из съеденного спинного мозга и ощущает эмоции жертвы за последний день."] },
  firelords:     { off: ["multilung"],
                   notes: ["Мульти-лёгкое не работает как обычно, но хранит до 5 зарядов прометия (плевок как Л. Ручной Огнемёт, Independent)."] },
  sanguine:      { notes: ["Бископея (Ангелы Сангвина): усыхание мышц (вид мумии, без снижения силы); Меланохром: серая холодная кожа."] },
  atlantian:     { notes: ["Каталептический Узел (Атлантские Копья): нет снов; псайкер получает фокус Прорицания или Либрариум."] },
  stardragons:   { off: ["betcher"],
                   notes: ["Оккулоб: чёрные радужки, частичная цветовая слепота (не различает красный); Железа Бетчера не работает."] },
  ironsnakes:    { notes: ["Оссмодула (Железные Змеи): на 10–15% выше обычного десантника (Размер 1)."] },
  silverskulls:  { bionicRecoveryMult: 4,
                   tests: [{ skill: "medicae", label: "Бископея/Оолитическая Почка (Серебряные Черепа): операции бионики", mod: 20 }],
                   notes: ["Химерическое геносемя Жиллимана и Пертурабо: Бископея/Оолитическая Почка дают +20 на операции бионики и ×4 восстановление."] },
  mortifactors:  { off: ["susan"],
                   notes: ["Сус-ан Мембрана не работает; Омофагея: поедание мозга Мортифактора делает один его навык или талант дружественным."] },
  nemesis:       { notes: ["Ускоренное старение органов (Немезис): первые косметические признаки в 100 лет вместо 200–300."] },
  blackdragons:  { fireSoak: 4, radSoak: 1,
                   traits: [{ name: "Natural Weapons (3, Рога + Когти) / Естественное Оружие (3, Рога + Когти)", benefit: "Оссмодула Чёрных Драконов: длинные костяные шипы из предплечий и черепа (покрытие адамантием R1 → Deadly Natural Weapons).", rating: 3, hasRating: true }],
                   tests: [{ char: "t", label: "Мукраноид (Чёрные Драконы): доп. против жара", mod: 20 }],
                   notes: ["Мукраноид: ещё +20 против жара, +1 защиты от радиации и +4 поглощения E(Fl) урона."] },
  stormgiants:   { noCarapaceNimble: true,
                   unnatural: { s: 2 },
                   meleeReachMod: 1,
                   notes: ["Оссмодула (Штормовые Великаны): на 30–40% крупнее обычных десантников — Чёрный Панцирь не сохраняет Nimble в силовой броне, дальность рукопашного оружия +1, броня требует доводки как от мутации; Бископея: +2 к рейтингу Unnatural S."] },
  deathspectres: { tests: [{ char: "wp", label: "Сус-ан Мембрана (Призраки Смерти): исцеление 2×СУ Ран (1/сутки)", mod: 0 }],
                   notes: ["Сус-ан Мембрана: раз/сутки исцеляет 2×СУ Ран в конце следующего Хода (засекается как Биомантия); Прогеноиды: 80% несовместимости вне евгенической программы."] },
  carcharodons:  { traits: [{ name: "Bite (2) / Укус (2)", benefit: "Оссмодула Кархародонов: заострённые треугольные зубы (выбитые отрастают за 1d5 дней).", rating: 2, hasRating: true }],
                   notes: ["Оссмодула: треугольные зубы Bite (2), отрастают за 1d5 дней; Меланохром не даёт защиты от радиации."] }
};

export const LEGION_GENE_MUTS = Object.freeze(LEGION);
export const CHAPTER_GENE_MUTS = Object.freeze(CHAPTER);

/** Мутации Геносемени для выбранного легиона/ордена: {off,val,init,wounds,tests,traits,noCarapaceNimble,noBlindCap,fireSoak,radSoak,meleeReachMod,bionicRecoveryMult,betcherUpgrade,unnatural,notes}. */
export function resolveGeneMuts(legion, chapter = null, { pureSeeded = false } = {}) {
  const legKey = typeof legion === "string" ? legion : (legion?.num || legion?.id || "");
  const chapObj = typeof chapter === "string" ? { id: chapter } : chapter;
  const L = (legKey && LEGION[legKey]) || {};
  const own = chapObj?.id ? CHAPTER[chapObj.id] : null;
  const inherits = !chapObj || /^Как у/i.test(String(chapObj.geneseed || "")) || (own && !/Нет мутаций/i.test(chapObj.geneseed || ""));
  const base = inherits ? L : {};
  const c = own || {};
  const rawVal = { ...(base.val || {}), ...(c.val || {}) };
  const val = pureSeeded
    ? Object.fromEntries(Object.entries(rawVal).filter(([, v]) => Number(v) > 0))
    : rawVal;
  const rawInit = (base.init || 0) + (c.init || 0);
  const rawTraits = [...(base.traits || []), ...(c.traits || [])];
  const traits = pureSeeded
    ? rawTraits.map(tr => (/Dark Sight|Тёмное Зрение/i.test(String(tr?.name || ""))
      ? {
          ...tr,
          benefit: "Оккулоб Повелителей Ночи (Чистокровный — Плоть от плоти примарха): видит во тьме; зрение во тьме +20, в полутьме +10; без штрафа на ярком свету, защищает от ослепления."
        }
      : tr))
    : rawTraits;
  const rawTests = [...(base.tests || []), ...(c.tests || [])];
  const tests = pureSeeded ? rawTests.filter(t => (Number(t?.mod) || 0) >= 0) : rawTests;
  const unnatural = { ...(base.unnatural || {}) };
  for (const [k, v] of Object.entries(c.unnatural || {})) {
    unnatural[k] = (unnatural[k] || 0) + (Number(v) || 0);
  }
  const betcherUpgrade = c.betcherUpgrade || base.betcherUpgrade || null;
  const notes = [...(base.notes || []), ...(c.notes || [])];
  const bionicRecoveryMult = Math.max(1, Number(base.bionicRecoveryMult) || 1, Number(c.bionicRecoveryMult) || 1);
  return {
    off:    pureSeeded ? [] : [...new Set([...(base.off || []), ...(c.off || [])])],
    val,
    init:   pureSeeded ? Math.max(0, rawInit) : rawInit,
    wounds: (base.wounds || 0) + (c.wounds || 0),
    tests,
    traits,
    noCarapaceNimble: pureSeeded ? false : !!(base.noCarapaceNimble || c.noCarapaceNimble),
    noBlindCap: pureSeeded ? false : !!(base.noBlindCap || c.noBlindCap),
    fireSoak: (base.fireSoak || 0) + (c.fireSoak || 0),
    radSoak: (base.radSoak || 0) + (c.radSoak || 0),
    meleeReachMod: (base.meleeReachMod || 0) + (c.meleeReachMod || 0),
    bionicRecoveryMult,
    betcherUpgrade,
    unnatural,
    notes
  };
}
