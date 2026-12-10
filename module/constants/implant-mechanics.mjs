// module/constants/implant-mechanics.mjs
// ════════════════════════════════════════════════════════════════════════
//  Роспись механик имплантов:
//  • resolveImplantEffects(item) — единый источник истины для числовых
//    авто-эффектов с учётом Качества (Poor/Common/Good/Best/Artisan)
//    и уважением ручных правок ГМа в item.system.effects.
//  • formatImplantAutoChips(item) — читаемые русские чипы для UI.
//  • IMPLANT_MECH / implantMech(name, category) — нечисловые метаданные
//    (traits, skills, q, note, energyMax, ironFocus, compensator, gen, toggle).
//  Применяется ТОЛЬКО для установленных имплантов (флаг).
//  Ключ — regex по имени (ru/en). Первое совпадение побеждает.
// ════════════════════════════════════════════════════════════════════════

// traits: [ ... ] — дарованные трейты (показ; влияние — вручную/через трейт-предмет).
// skills: [ ... ] — бонусы навыков (показ).
// q:   {poor,good,best} — градации Качества (памятка).
// note: строка — ситуативное/важное.
//
// ── Директивы автоматизации Техночудес (Кибернетика Механикум) ──────────────
// energyMax: N        — +N к максимуму Катушки Потенции (energy.maxTotal).
// ironFocus: true     — Технофокус: его Качество может служить «Железом» для
//                       Техночудес (Poor −10 / Good +5 / Best +10 к связанным тестам).
// compensator: {poor,common,good,best} — бонус к тесту Компенсатора по Качеству
//                       (берётся МАКСИМУМ среди установленных имплантов).
// gen: [{res, amount, action, label, fromCognition?}] — действия генерации ресурса
//      (кнопки на вкладке ТЕХ). res: "cognition" | "energy". fromCognition —
//      конверсия ⚙→⚡ (стоимость в ⚙ за 1⚡, может меняться Качеством в обработчике).
// toggle: {label, note} — вкл/выкл-состояние (флаг "techActive" на предмете).

// Качество «Железа» → модификатор к тесту активации Техночуда и к I в формулах.
export const IRON_TEST_MOD = { poor: -10, common: 0, good: 5, best: 10, artisan: 10 };
export const QUALITY_ORDER = { poor: 0, common: 1, good: 2, best: 3, artisan: 4 };
export function ironModForQuality(q) {
  const k = String(q || "common").trim().toLowerCase();
  return IRON_TEST_MOD[k] ?? 0;
}
/** Наихудшее (наименьшее) Качество из списка — по правилам «Железа». */
export function leastQuality(qualities = []) {
  if (!qualities.length) return null;
  const rank = (q) => QUALITY_ORDER[String(q || "common").trim().toLowerCase()] ?? 1;
  return qualities.reduce((a, b) => (rank(b) < rank(a) ? b : a));
}

export const IMPLANT_MECH = [
  // ── БИОНИКА ────────────────────────────────────────────────────────────
  { re: /bionic arm|бионическ[а-яё]* рука/i,
    note: "Бионическая конечность: +2 к эффективному Поглощению этой частью тела. Встроенное оружие нельзя выбить.",
    q: { poor: "−10 на тонкие манипуляции пальцами, −5 WS/BS этой рукой.",
         good: "+10 на тонкие манипуляции пальцами.",
         best: "как Good.Q, плюс +5 WS/BS/S/A этой рукой и один спец-эффект (полость/инструмент/маг-хват/сенсор/синтекожа/рука Легиона)." } },
  { re: /bionic leg|бионическ[а-яё]* нога/i,
    note: "Бионическая конечность: +2 к эффективному Поглощению этой частью тела.",
    q: { poor: "−1 SPD; при Беге/Натиске тест A+0 или падение на полпути.",
         good: "Талант Sprint, +20 на прыжки.",
         best: "как Good.Q, плюс +5 WS/S/A ногами и спец-эффект (полость/выдвижной нож/грав-подошвы/Preternatural Speed/синтекожа)." } },
  { re: /bionic hearing|бионическ[а-яё]* слух/i,
    q: { poor: "−20 на тесты слуха (статика).", good: "+10 слух + встроенная вокс-бусина.", best: "как Good.Q + функции Best.Q глушащих беруш." } },
  { re: /bionic heart|бионическ[а-яё]* сердц/i,
    note: "Заменяет сердце. Если единственное и отключено (Haywire 7+) — потеря сознания, 1d10+5 в Т, смерть через T.b раундов.",
    q: { poor: "работает 1d5+3 лет, потом ломается.", good: "+10 Т против Усталости, +1 к T.b поглощения торсом.", best: "как Good.Q + экранировано от ЭМИ (−4 к Haywire), без Усталости от долгого Sprint." } },
  { re: /bionic lungs|бионическ[а-яё]* лёгк/i,
    q: { poor: "−10 Stealth (шипение), −10 на длительную тяжёлую работу.", good: "как Best.Q респиратор.", best: "как Best.Q ребризер." } },
  { re: /bionic scent|бионическ[а-яё]* нюх/i,
    q: { poor: "чует только опасные яды.", good: "+10 нюх.", best: "как Good.Q + идти по следу (+20 Survival), блок неприятных запахов." } },
  { re: /bionic eye|бионическ[а-яё]* глаз/i,
    q: { poor: "нет цветов, зернистое изображение.", good: "как Best.Q фото-визор + ретинальный дисплей + пикт-кастер.", best: "как Good.Q + +10 зрение и спец-эффект (лаз-пистолет/визор/магнокуляр/подсветка/детали/270°/спектры/анти-Хаос/незаметность)." } },
  { re: /gastral|гастрал/i,
    q: { poor: "−1d5+10 Т, болезненная худоба.", good: "иммунитет к пищевым отравлениям, переваривает гниль.", best: "как Good.Q + иммунитет ко всем съеденным ядам, Awareness+0 — химсостав пищи." } },
  { re: /cortical implant|кортикальн[а-яё]* имплант/i,
    skills: ["+20 Logic/Знания (важная информация)"],
    note: "Восстанавливает мозг после травмы. При Haywire — Оглушение на период отключения.",
    q: { poor: "стирает личность → сервитор.", good: "Unnatural I (+2), +20 Logic/Знания.", best: "как Good.Q + спец (доп. глаза/бонус-полудействие/защита разума/ЭМИ-щит/ретинальный дисплей без глаз)." } },

  // ── КИБЕРНЕТИКА ────────────────────────────────────────────────────────
  { re: /cranial armour|черепн[а-яё]* брон/i,
    note: "Микропластины пластали в черепе. +1 AP в голову (склад. с бронёй).",
    q: { poor: "−1 I и −1 F (заклёпки мешают).", good: "также −1 к крит-эффекту в голову.", best: "+2 AP в голову, −1 раунд Оглушения от попаданий в голову." } },
  { re: /subdermal armour|подкожн[а-яё]* брон/i,
    note: "Сетка брони под кожей. +2 AP в торс/руки/ноги (склад. с бронёй).",
    q: { poor: "−10 A (сковывает).", good: "AP поглощает урон от Горения.", best: "как Good.Q + −1 крит в торс, −2 в руки/ноги." } },
  { re: /synthmusc|синтемускул|синтемышц/i,
    note: "Электрофибромышцы. Unnatural S (2) (если ещё не выше).",
    q: { poor: "1 Усталости за каждый час использования.", good: "Unnatural S (4), но −10 A.", best: "как Good.Q без штрафа A." } },
  { re: /skeletal petrifaction|скелетн[а-яё]* укреплен/i,
    traits: ["Bulging Biceps", "Iron Jaw", "Stonewall"],
    note: "Кости пропитаны адамантием. +2 Dmg безоружным, +50% вес, иммунитет к переломам/потере конечностей. Natural Weapons → Deadly Natural Weapons.",
    q: {} },
  { re: /autosangu|автосангв/i, traits: ["Regeneration"],
    note: "Наномашины в крови. Иммунитет к Обескровливанию, авто-затягивание Кровотечения, всегда «легко ранен» для лечения. Регенерация: Poor 24ч / Good 1ч / Best 10мин." },
  { re: /pain ward|болеогражд/i,
    note: "Игнорирует крит-эффекты от боли, иммунитет к пыткам болью, авто-успех против паники от Горения." },
  { re: /blade tine|когт.?-?лезв/i,
    note: "Выдвижные лезвия из пальцев. +5 Medicae (хирургия/ПП)/Interrogate. Оружие: Когти.Р 1d5+2 R, Pen 2, Razor Sharp.",
    q: { poor: "1d5 R, Pen 0.", good: "+ Tearing (вибро).", best: "как Good.Q + Toxic(0) (железа-токсины)." } },
  { re: /neural tine|нейральн[а-яё]* когт/i, skills: ["+20 соц./допрос/пытки (при контакте)"],
    note: "Мономолекулярные лезвия под ногтями + индукторы боли/внушаемости.",
    q: { poor: "не подавляет боль.", good: "+25.", best: "+30, безоружные атаки получают Shocking (накопит. −10)." } },
  { re: /embedded auspex|встроен[а-яё]* ауспекс/i, note: "Ауспекс встроен в тело, данные напрямую в мозг; не занимает рук. Действует как обычный ауспекс своего Качества." },
  { re: /internal battery|внутрен[а-яё]* батар/i, note: "Слот под батарею лаз-оружия/сверхконденсатор в грудной клетке. Зарядка: Poor 24ч / Good 4ч / Best 1ч на 1 Энергии. Пока заряжается: +10 против жара, −10 против холода." },
  { re: /memorance|меморанс/i, note: "Записывает все 5 чувств. Просмотр записи отключает обычные чувства. Объём: Poor 4ч / Good 3 суток / Best 9 суток." },
  { re: /\bmiu\b|мысле-импульс|миу/i, skills: ["+10 Operate/Tech-Use подключённой машины"],
    note: "Управление машиной мыслью, сенсоры машины как свои. Good.Q: +бонус на Awareness/Dodge/Logic/Inquiry/WS/BS через машину. Best.Q: +20." },
  { re: /interface port|интерфейсн[а-яё]* порт/i, skills: ["+20 тесты с подключённой техникой"], note: "Разъём под конкретную технику. Качество — только внешний вид." },
  { re: /voidskin|пустотн[а-яё]* кож/i, note: "Уменьшает урон от вакуума/декомпрессии на 3 (мин.1), нет Blinding в вакууме. Good.Q: −5. Best.Q: закрытый рот → как пустотная броня без O2." },
  { re: /sonic shrieker|звуков[а-яё]* крикун/i, note: "Еретический имплант в горле. Оружие: пистолет 3м, 2d10+5, Concussive(2), Extreme(8), Independent. Перезарядка Poor 4ч / Good 10мин / Best 3 Хода; 3 Хода немоты после выстрела." },
  { re: /neuroconnector crown|корона нейрон?(?:ко)?ннектор/i, note: "Подключение к силовой броне/экзо как MIU, −10 к штрафу брони на A, +10 Max.A, ощущение брони как кожи. Poor: −10 I/F. Good: доп. зрение/слух. Best: −15 штраф A, +15 Max.A." },

  // ── ПСИБЕРНЕТИКА ───────────────────────────────────────────────────────
  { re: /primaris circuits|примарис цеп/i, note: "При Феномене (не от усил. режима) тест W+10: за Успех −5 к Феномену, но 1d5+1 в W. Poor: 1d10+1 в W. Good: без урона при Провале. Best: тест с Преимуществом." },
  { re: /aether veins|эфирн[а-яё]* жил/i, note: "Поддержание 1 психосилы без штрафа тPR, −10 к Феномену в усил. режиме. Нельзя жёсткую броню на торсе без ранца-модуля." },
  { re: /sanction circuit|санкцион[а-яё]* цеп/i, note: "Пульт вкл/выкл; активны — псайкер не манифестирует. В усил. режиме −30: успех → перегрузка (1d5 в I), провал → нет Феномена, 1 Усталости + Ступор." },
  { re: /null-?inhibitor|нуль-?ингибитор/i, note: "«Сужает» поле Парии до 1м, отключает касание к не-псайкерам, касание к псайкеру/демону = как к человеку. Вкл/выкл свободным действием." },
  { re: /psybernetic amplifier|псайбернетическ[а-яё]* усилител/i, note: "Даёт Psyker (PR 1d5), фокус случайной дисциплины, 1d5+2 психосил, Несвязанный. Не-Хаосит: +3d10+10 Порчи. Тест W+10−5×бPR или безумие." },

  // ── МЕХАНИКУС / СКИТАРИИ (ключевое) ─────────────────────────────────────
  { re: /respirator unit|респиратор/i, skills: ["+30 против вдыхаемых газов"], note: "Кибер-замена дыхательной системы; работает как респиратор своего Качества." },
  { re: /cranial circuitry|черепн[а-яё]* цеп/i, note: "Понимание/общение на Бинарном Канте ×50 скорости." },
  { re: /electro-?graft|электро-?имплант|электро-?графт/i, skills: ["+5 (и более) на управление машинами"], note: "Интерфейс через нейро-порты (заменяет до 2 членов экипажа). Poor: 1 чл.; Good: +5 управление; Best: +10 управление." },
  { re: /electoo-?inductor|электу-?индуктор/i,
    note: "Порты в ладонях для поглощения/отдачи энергии. Полное действие Tech-Use+0: зарядка Катушки Потенции от батарей и электросетей (1⚡ за Успех до лимита источника).",
    q: { poor: "−10 на тесты зарядки.", good: "+10 на тесты зарядки.", best: "+20 на тесты зарядки." } },
  { re: /potentia coil|потенциа коил|катушк[а-яё]* потенц/i,
    note: "Энергетический банк (3⚡; Poor 1 / Good 5 / Best 7). Снятие Усталости 2⚡ за 1 Усталость (не убирает потребность во сне).",
    q: { poor: "1 заряд ⚡.", good: "5 зарядов ⚡.", best: "7 зарядов ⚡." } },
  { re: /noospheric uplink|ноосферн[а-яё]* (?:подключен|аплинк)/i, ironFocus: true,
    note: "Свободным действием подключение/отключение от Ноосферы; удалённый доступ к данным, кибернетике и силовой броне с воксом/ноосферой.",
    q: { poor: "−10 на тесты работы с Ноосферой.", good: "+5 на тесты работы с Ноосферой.", best: "+10 на тесты работы с Ноосферой." } },
  { re: /lex inviolate|лекс неприкоснов/i,
    note: "Защитные контуры Скитариев: −20 на вражеские Техночудеса, нацеленные на бионику и кибернетику носителя.",
    q: { poor: "−10 вместо −20.", good: "−30 вместо −20.", best: "−40 вместо −20." } },
  { re: /scrapcode fracture|излом скрапкод/i,
    note: "Иммунитет к кодам командования Механикум; носитель может игнорировать Техночудеса, нацеленные на его собственную бионику и кибернетику." },
  { re: /prehensile dataspike|цепк[а-яё]* даташип/i,
    note: "При рукопашном попадании союзные техножрецы в Ноосфере получают приоритетный Ноосферный Контроль над бионикой, кибернетикой и силовой бронёй цели." },
  { re: /sicarian efm|сикарианск[а-яё]* эфм/i,
    note: "Электрофибромышцы в бионике. Unnatural S (+2).",
    q: { poor: "−10 A.", good: "+1 Успех на успешные тесты S.", best: "как Good.Q + +5 WS." } },
  { re: /crux mechanicus|крукс механикус/i, traits: ["Machine (+2)"], skills: ["+10 соц./Командование Скитариями"],
    note: "Органы/мозг → машинные аналоги. Unnatural S (+2), Unnatural T (+2), Machine (+2)." },
  { re: /iron fist|железн[а-яё]* кулак/i, traits: ["Multiple Arms (+1)"], note: "Освобождает ресурс на ещё одну конечность. В комплекте — бионич. рука с универс. портом." },
  { re: /pteraxii talons|когти птераксии/i, note: "Стопы → когти. Атака ногами: Когти.Р 1d10+2 R, Pen 4, Reinforced; хват ногами; −2 SPD пешком." },
  { re: /aggression module|модуль агрессии/i, traits: ["Frenzy"], note: "Избегания в Ярости без ограничений, авто-выход из Ярости. Good: + Cold Fury, Fire in Blood. Best: без штрафа BS в Ярости." },
  { re: /target focus module|модуль прицельн[а-яё]* фокус/i, note: "Unnatural BS (+2), 1×Ход переброс BS. −30 на пассивные Awareness." },
  { re: /protector servomatrix|сервоматрица протектор/i, traits: ["Fanatic"], note: "+10 Ран (Good 13/Best 16), Fanatic (обязан при атаке на командира), +1 Реакция на Fanatic." },
  { re: /marshal crown|корона маршала/i, traits: ["Binary Dominion"], note: "Как Импланты Механикум для Binary Dominion; +1 полудействие/Ход на Командование, но −20 на атаки при использовании." },
  { re: /blessed autosimulacra|благословенн[а-яё]* автосимулякр/i, traits: ["Regeneration (1)"], note: "Микро-дроны затягивают раны; подавляет лучевую болезнь." },

  // ── КИБЕРНЕТИКА МЕХАНИКУМ: ЭНЕРГОСИСТЕМЫ ─────────────────────────────────
  { re: /gordii collector|гордийск[а-яё]* коллектор/i,
    gen: [{ res: "energy", amount: 1, action: "extended", label: "Медитация под ярким светом: +1⚡" }],
    note: "R:0. Раскладной зонд солнечных батарей в шее. Медитация под ярким светом → +1⚡ (тусклый свет — дольше по решению ГМа).",
    q: { poor: "15 минут медитации на +1⚡.", good: "1 минута.", best: "2 Хода." } },

  { re: /flesh furnace|печь плоти/i,
    toggle: { label: "Печь Плоти активна", note: "Пока активна: +1⚡/час, но 1 приём пищи или 1 Усталость (несбрасываемая тратой ⚡) в час." },
    compensator: { poor: 0, common: 10, good: 10, best: 15 },
    note: "R:1. Химический реактор в ЖКТ. Активна → +1⚡/час и +10 на тесты Компенсатора. Бесполезна для полных киборгов.",
    q: { poor: "не даёт бонуса на Компенсатор.", good: "восстанавливает каждые 30 минут вместо часа.", best: "как Good.Q, но +15 вместо +10 на Компенсатор." } },

  { re: /manipulus motive|мотивн[а-яё]* банк/i,
    energyMax: 5,
    note: "R:2. Банк мотивирующей силы на груди. +5 к максимуму Катушки Потенции; 3 манипулятора (не атакуют); Электу-Индукторы +20 и зарядка за полудействие.",
    q: { poor: "нет бонуса на тест Электу-Индукторов.", good: "+30 вместо +20 на Электу-Индукторов.", best: "как Good.Q + 4 манипулятора; всеми 4-мя — зарядка за свободное действие." } },

  { re: /infernia coil|катушка инферни/i,
    compensator: { poor: 10, common: 10, good: 15, best: 20 },
    note: "R:3. Катушка Потенции с плененным демоном. Опционально при тесте Компенсатора: +10 к тесту, но −5 к Пределу Крит.Провала; на Крит.Провале — Феномен.",
    q: { poor: "−10 вместо −5 к Пределу Крит.Провала.", good: "+15 вместо +10 на Компенсатор.", best: "+20 вместо +10 на Компенсатор." } },

  { re: /solar converter|солнечн[а-яё]* конвертер/i,
    toggle: { label: "Солнечный Конвертер активен", note: "Пока активен: +1⚡ в начале Хода; но любой Крит.Эффект в торс +2 и Энергетический, 2d10 урона в Т от радиации." },
    gen: [{ res: "energy", amount: 1, action: "turn", label: "Начало Хода: +1⚡" }],
    compensator: { best: 5 },
    note: "R:3. Миниатюрный термоядерный реактор. Активен → +1⚡ в начале Хода.",
    q: { poor: "+1⚡ каждый второй Ход.", good: "не усиливает Крит.Эффекты и не наносит урон в Т.", best: "как Good.Q + +5 на тесты Компенсатора." } },

  { re: /cold fusion engine|двигател[а-яё]* холодного синтез/i,
    gen: [{ res: "energy", amount: 1, action: "half", fromCognition: 3, label: "Конверсия ⚙→⚡" }],
    note: "R:4. Реактор ТЭТ из неполного СШК. Потратить любое число ⚙ → 1⚡ за каждые 3⚙ (Качество меняет цену/действие).",
    q: { poor: "конверсия 1⚡ за 4⚙.", good: "за свободное действие, но 1⚡ за 4⚙.", best: "за свободное действие 1⚡ за 3⚙, или за полудействие 1⚡ за 2⚙." } },

  // ── КИБЕРНЕТИКА МЕХАНИКУМ: ТЕХНОФОКУСЫ (Железо для Техночудес) ────────────
  { re: /efm circuits|эфм цеп/i, ironFocus: true,
    note: "R:1. Технофокус. Свободным действием +3 SPD пешком до начала следующего Хода, затем тест Т+0 (как Компенсатор) или потратить 1⚡. Требует бионич. ноги / Синтемышцы / Трейт Machine.",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /hasta numerica|гаста нумерик/i, ironFocus: true,
    note: "R:1. Технофокус. Агрессивные рутины контроля: при Ноосферном Контроле оператор устройства должен выиграть встречный Tech-Use(I)+0, чтобы не дать жрецу доступ (иначе доступ закрывается автоматически).",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /noospheric emitters|ноосферн[а-яё]* эмиттер/i, ironFocus: true,
    note: "R:1. Технофокус. Лес антенн: цена генерации Ноосферы в Пустошах/Ксеноосфере −1⚙. Работает как Вокс-Кастер равного Качества. Свободным действием втянуть/выдвинуть (втянуты — не работает, но не виден).",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /ferric lure|ферромагнитн[а-яё]* имплант/i, ironFocus: true,
    note: "R:2. Технофокус. При свободной руке — потратить 1⚡, Полудействие (Физ./Мент./Незримое): притянуть в руку металлический (хотя бы наполовину) предмет до 5 кг в пределах 20 м, если он не закреплён и никем не держится.",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /logis engine|логис движител/i, ironFocus: true,
    gen: [{ res: "cognition", amount: 2, action: "reaction", label: "Реакция: +2⚙" },
          { res: "cognition", amount: 1, action: "half", label: "Полудействие: +1⚙" }],
    note: "R:2. Технофокус. Ментальным действием: 1 Реакция → +2⚙, или полудействие → +1⚙ (священная когитационная машина Лексмехаников берёт часть вычислений).",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /luminen capacitors|люмин[а-яё]* конденсатор/i, ironFocus: true,
    note: "R:2. Технофокус. 10 минут медитации над батареей + тест на Т (как Компенсатор): батарея заряжается независимо от исхода, но за каждый Провал −1⚡ (или 1 Усталость), не более ⚡ от полной разрядки. Сложность: +10 мелкая/светосфера/вокс-бусина/инфопланшет; +0 лазган/визор/вокс-кастер; −10 сверхконденсатор/автодверь/сервочереп; −20 лазпушка/сервитор/батарея силовой брони; −30 когитатор/ксенотех.",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /maglev coils|маглев спирал/i, ironFocus: true,
    note: "R:2. Технофокус. При падении: Реакция + 1⚡ → замедлить падение и приземлиться на ноги без урона от падения.",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /sanctus canister|канистра санктус/i, ironFocus: true,
    note: "R:2. Технофокус. Тратой 1⚙ — переброс теста против ядов, пост-эффектов наркотиков, зависимости, болезней, Оглушения, получения Усталости (кроме как от траты ⚡). 6 инжекторов под инъекции (свободное действие/по условию). Замедляет старение ×10.",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /repository of moravec|репозитор[а-яё]* моравек/i, ironFocus: true,
    note: "R:3. Технофокус. При активации АТАКУЮЩЕГО Техночуда — потратить 1⚙, чтобы оно игнорировало Трейты Daemonic, From Beyond, Stuff of Nightmares, но получило тип Анима. Техночудеса, использующие этот имплант как Железо, имеют этот эффект по умолчанию, без траты ⚙.",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  { re: /runic circuits|руническ[а-яё]* цеп/i, ironFocus: true,
    note: "R:3. Технофокус. Техножрец использует I вместо W во всех тестах против психосил, Одержимости и прочих вызванных Варпом эффектов.",
    q: { poor: "−10 к связанным тестам Техночудес.", good: "+5.", best: "+10." } },

  // ── КИБЕРНЕТИКА МЕХАНИКУМ: ПРОЧЕЕ ───────────────────────────────────────
  { re: /cyberleash|киберпривяз/i,
    note: "R:1. Управление сервочерепами как мехадендритами (свои WS/BS/I/P/W/Навыки/Таланты); их движение может стоить 1⚙ вместо полудействия (до 2/Ход на череп), «бесплатно» при удержании позиции. Занимает слоты Кибер-Мантии.",
    q: { poor: "1 сервочереп.", good: "3.", best: "4, один не тратит слот Кибер-Мантии." } },

  { re: /dragon tongue|дракон[а-яё]* язык/i,
    note: "R:1. Пистолет (Compact) вместо челюсти, получает Independent. Выдвигается, чтобы есть/пить (теряя вкус).",
    q: { poor: "в Ход стрельбы нельзя говорить; Респ. Блок не активирует Техночудеса (отключая их Процессы).", good: "без Compact или неотличим от Респ. Блока; первый выстрел по не знающему — Врасплох (+30, без Избегания).", best: "оба эффекта Good.Q." } },

  { re: /unctor cognis|унктор когнис/i,
    note: "R:1. 2 коротких мехадендрита: раз/Ход свободным действием подключить/отключить своё высокотех. оружие. Оно получает Cognis, считается интегрированным и с модификацией Chains. 1 слот Кибер-Мантии.",
    q: { poor: "1 дендрит.", good: "выпавшее оружие висит на дендрите как на удобной разгрузке.", best: "как Good.Q + подключение к оружию врага в контролируемой Борьбе; зарядка Катушки от батарейного оружия свободным действием (раз/Ход)." } },

  { re: /all-?seeing eye|всевидящее око/i, traits: ["Dark Sight"],
    note: "R:2. Многоспектральное зрение (тепло/радиация/вокс — отдельные зрения), Трейт Dark Sight, иммунитет к Blinding, функционал ретинального дисплея/пикт-кастера/магнокуляра равного Качества.",
    q: { poor: "нет цветов, зернисто.", good: "+10 на все тесты зрения.", best: "+20 на тесты зрения и круговой обзор." } },

  { re: /cog occultaris|шестерня оккультарис/i,
    note: "R:2. Шифрует потоки данных: засечь его Техночудеса Ноосферным Сканированием — 3 Успеха вместо 1.",
    q: { poor: "2 Успеха.", good: "4 Успеха.", best: "5 Успехов." } },

  { re: /embedded refractor|встроен[а-яё]* рефрактор/i,
    note: "R:2. Технологический щит-купол 1-35/10, совместим с другим тех-щитом без взаимной перегрузки (высший рейтинг). Реактивация после перегрузки: 1⚡+3⚡ свободным действием. Расширение купола до 3м: 1⚡ (не от атак изнутри).",
    q: { poor: "не расширяется, 1-35/20.", good: "1-40/5 без расширения.", best: "1-45/1 без расширения, 1-35/1 расширен." } },

  { re: /energeia enhancer|энергейя усилител/i,
    note: "R:2. При выстреле из лаз/плазма/оружия Механикум в бионике: 1/2/3⚡ (по RoF) → +1 кубик урона и −1 Надёжность на выстрел. Quad/Maximal/Storm/Twin-Linked умножают расход.",
    q: { poor: "−2 Надёжность вместо −1 и +1⚡ на активацию.", good: "не уменьшает Надёжность.", best: "как Good.Q + свойство Extreme (9/−1)." } },

  { re: /excursion field|прогулочн[а-яё]* поле/i,
    toggle: { label: "Прогулочное Поле активно", note: "Аура до 5м: чистый воздух, очистка от ядов/дыма/болезней, стоп ветра/мусора, фон. радиация −3. Активация 2⚡, поддержка 1⚡/Ход (Процесс)." },
    note: "R:2. Защитная аура среды. Активация 2⚡, Процесс 1⚡/Ход.",
    q: { poor: "не создаёт воздух в вакууме/непригодной атмосфере, без защиты от радиации.", good: "Flyer (3) в невесомости, полный блок фон. радиации.", best: "как Good.Q, но не тратит ⚡." } },

  { re: /fabrication module|модуль фабрикаци/i,
    note: "R:2. Мини-кузница: не нужны материалы для ремонта/модификации/Крафта предметов/техники/Machine Размером до 1 (кроме особо редких — адамантий/психокристаллы).",
    q: { poor: "только металлы и пластики.", good: "+5 на тесты, где используются материалы.", best: "+10." } },

  { re: /gyroscopic anchors|гироскопическ[а-яё]* якор/i,
    note: "R:2. Потратить 2⚡: Встать свободным действием (даже вне Хода), проигнорировать Сбивание/смещение против воли (кроме телепортации), или на 1 Раунд игнорировать штрафы за нестабильную платформу.",
    q: { poor: "3⚡.", good: "1⚡.", best: "раз/Раунд бесплатно, далее 1⚡." } },

  { re: /manus poenae|манус поэна/i,
    note: "R:2. Турель с грав-суспензорами: длинная винтовка/винтовка/пистолет получает Cognis и Independent. Не-пистолет стреляет только при активации Cognis тратой 1⚡.",
    q: { poor: "активация Cognis 2⚡.", good: "стреляет из любого оружия без активации.", best: "как Good.Q, активация Cognis 0⚡." } },

  { re: /noise reductor|шумов[а-яё]* редуктор/i,
    note: "R:2. Свободным действием 1⚡ → Трейт Sonar Sense до начала следующего Хода.",
    q: { poor: "активация 2⚡.", good: "+10 слух, даже когда не включён.", best: "+20 слух, всегда активен без ⚡." } },

  { re: /omnion shield|омнион[а-яё]* щит/i,
    note: "R:2. Нейтрализует ионизирующую радиацию в куполе: иммунитет к фон. радиации и Rad, но свои сенсоры радиации ничего не засекают.",
    q: { poor: "только фон. радиация, не свойство Rad.", good: "не мешает сенсорам радиации.", best: "как Good.Q + защищает всех в 5м (радиус меняется свободным действием раз/Ход)." } },

  { re: /blade of elder samael|клинок старца саму/i,
    note: "R:3. При попадании рукопашной/безоружной атакой рукой (до Уклонений): 2⚡+3⚡ → всем попаданиям +10 Pen, Extreme (9/−1), Power Field, Lance и −15 к рейтингу тех-щитов цели (до порога перегрузки).",
    q: { poor: "3⚡/5⚡.", good: "2⚡/1⚡.", best: "1⚡/0⚡." } },

  { re: /cage of elder taxiarch|клеть старца такси/i,
    note: "R:3. Любой Haywire −2. Раз/Ход свободным действием 1⚡ → удвоить для себя (−4 Haywire) и расширить обычный эффект на всех в 3м до начала следующего Хода.",
    q: { poor: "только пассивный эффект.", good: "активируется вне Хода как реакция на попадание в Haywire, без траты Реакций.", best: "как Good.Q, −3/−6 Haywire." } },

  { re: /heart of elder stephanus|сердце старца стеф/i,
    note: "R:3. +2 AP на всех частях (авто через эффекты). При непоглощённом уроне — потратить любое число ⚡: +5 AP за каждую против ЭТОГО попадания (не всей атаки).",
    q: { poor: "3 AP за ⚡.", good: "7 AP за ⚡.", best: "10 AP за ⚡." } },

  { re: /strings of elder sophos|нити старца соф/i,
    note: "R:3. Попав рукопашной мехадендритом (можно без урона) по цели с Machine/Имплантами Механикум/Латами Скитарии/в силовой броне: +10 на все Техночудеса против неё до разрыва контакта. Контакт 3+ мехадендритами с генерирующей ⚡ целью — она генерирует на 1 меньше, персонаж +1⚡ в начале её Хода.",
    q: { poor: "+5, без «воровства» ⚡.", good: "воровство при 2 мехадендритах (2⚡ при 5+).", best: "как Good.Q + +3 за контакт на прочие тесты против цели." } },

  { re: /\babeyant\b|абейянт/i,
    compensator: { poor: 0, common: 20, good: 20, best: 20 },
    gen: [{ res: "energy", amount: 2, action: "free", label: "Абейянт: +2⚡ (подключение)" },
          { res: "energy", amount: 1, action: "turn", label: "Абейянт: +1⚡/Ход" }],
    traits: ["Flyer (5)"],
    note: "R:4. Парящий трон. Подключённый: +2⚡ и +1⚡/Ход, +20 Компенсаторы, переброс Техночудес и встречных Tech-Use; Flyer, +20 аблативных Ран, доп. полудействие на движение. AP до 10 и T.b до 8, если ниже.",
    q: { poor: "Раны 20/AP 8/T.b 6, +1⚡ и +0/Ход, без бонусов Компенсаторов/перебросов.", good: "Раны 25/AP 12/T.b 9, Flyer (6).", best: "Раны 30/AP 14/T.b 10, Flyer (7)." } },

  { re: /cortex bank|кортикальн[а-яё]* банк/i,
    gen: [{ res: "energy", amount: 1, action: "turn", label: "Кортикальный Банк: +1⚡/Ход (мозг)" }],
    note: "R:4. До 3 вторичных мозгов (по 4 Навыка Знаний): доп. броски на эти тесты, лучший результат. Каждый мозг даёт 1⚡ в начале Хода (накопление до 4); ментальным полудействием перенести всю ⚡ мозга себе.",
    q: { poor: "1 контейнер.", good: "⚡ одного мозга (фикс.) как своя, только на Процессы/Ноосферу.", best: "⚡ одного мозга (фикс.) как своя." } },

  { re: /thrall of stone|тралл камня/i, traits: ["Parasite (ИИ)"],
    note: "R:5. Изуверский ИИ ТЭТ: свободным действием дать команду и время активации — Тралл получает контроль над телом (Parasite). Тралл: WS/BS/I/P/F 95, Unnatural (8) на них, W 50, From Beyond; полная ⚡ в начале Хода, до 4 полудействий (половина — не физические). Крайне опасен для дачи свободы." },

  // ── БРОНЯ AP-ИМПЛАНТЫ (числовые) ────────────────────────────────────────
  // Skitarii War Plate обрабатывается через system.effects (не дублируем).
];

/** Находит запись механики по имени и категории импланта (или null). */
export function implantMech(name = "", category = "") {
  const nm = String(name || "");
  if (!nm) return null;
  const cat = String(category || "").trim().toLowerCase();
  const isWraithbone = /психокост|wraithbone/i.test(nm);
  for (const m of IMPLANT_MECH) {
    if (cat === "bioimplant" && m.category !== "bioimplant") continue;
    if (m.category && m.category !== cat) continue;
    if (isWraithbone && !m.allowWraithbone) continue;
    if (m.re.test(nm)) return m;
  }
  return null;
}

// ════════════════════════════════════════════════════════════════════════
//  Масштабирование числовых эффектов имплантов по Качеству (канон DoomBC)
// ════════════════════════════════════════════════════════════════════════
// Каждое правило задаёт эталон common (совпадает с library system.effects) и
// градации poor/common/good/best. Применяется ТОЛЬКО если сырые эффекты
// предмета совпадают с common-эталоном (или полностью пусты / legacy),
// чтобы никогда не перезаписывать ручные правки ГМа.

export const IMPLANT_QUALITY_RULES = [
  // ── Имперские / Скитарии (не bioimplant) ─────────────────────────────────
  {
    re: /bionic heart|бионическ[а-яё]* сердц/i,
    excludeCategory: "bioimplant",
    poor:   { tbAbsorptionBody: 0 },
    common: { tbAbsorptionBody: 0 },
    good:   { tbAbsorptionBody: 1 },
    best:   { tbAbsorptionBody: 1 }
  },
  {
    re: /cortical implant|кортикальн[а-яё]* имплант/i,
    excludeCategory: "bioimplant",
    excludeNameRe: /flesh-?crafted|биологическ/i,
    poor:   { charBonuses: {} },
    common: { charBonuses: {} },
    good:   { charBonuses: { int: 2 } },
    best:   { charBonuses: { int: 2 } }
  },
  {
    re: /synthmusc|синтемускул|синтемышц/i,
    excludeCategory: "bioimplant",
    synthmuscle: true,
    poor:   { unnaturalFloor: { s: 2 } },
    common: { unnaturalFloor: { s: 2 } },
    good:   { unnaturalFloor: { s: 4 }, charValueBonuses: { ag: -10 } },
    best:   { unnaturalFloor: { s: 4 } }
  },
  {
    re: /joint reconfig|реконфигурац[а-яё]* сустав/i,
    excludeCategory: "bioimplant",
    poor:   { charValueBonuses: { ag: 10, s: -15, t: -10 } },
    common: { charValueBonuses: { ag: 10, s: -10, t: -5 } },
    good:   { charValueBonuses: { ag: 10, s: -5, t: -3 } },
    best:   { charValueBonuses: { ag: 10 } }
  },
  {
    re: /cranial armou?r|черепн[а-яё]* брон/i,
    excludeCategory: "bioimplant",
    poor:   { apHead: 1, charValueBonuses: { int: -1, fel: -1 } },
    common: { apHead: 1, charValueBonuses: {} },
    good:   { apHead: 1, charValueBonuses: {} },
    best:   { apHead: 2, charValueBonuses: {} }
  },
  {
    re: /subdermal armou?r|подкожн[а-яё]* брон/i,
    excludeCategory: "bioimplant",
    poor:   { apBody: 2, apArms: 2, apLegs: 2, charValueBonuses: { ag: -10 } },
    common: { apBody: 2, apArms: 2, apLegs: 2, charValueBonuses: {} },
    good:   { apBody: 2, apArms: 2, apLegs: 2, charValueBonuses: {} },
    best:   { apBody: 2, apArms: 2, apLegs: 2, charValueBonuses: {} }
  },
  {
    re: /protector servomatrix|сервоматриц[а-яё]* протектор/i,
    excludeCategory: "bioimplant",
    poor:   { woundsBonus: 6 },
    common: { woundsBonus: 10 },
    good:   { woundsBonus: 13 },
    best:   { woundsBonus: 16 }
  },
  {
    re: /sicarian efm|сикарианск[а-яё]* эфм/i,
    excludeCategory: "bioimplant",
    poor:   { charBonuses: { s: 2 }, charValueBonuses: { ag: -10 } },
    common: { charBonuses: { s: 2 }, charValueBonuses: {} },
    good:   { charBonuses: { s: 2 }, charValueBonuses: {} },
    best:   { charBonuses: { s: 2 }, charValueBonuses: { ws: 5 } }
  },
  {
    re: /target focus module|модул[а-яё]* прицельн[а-яё]* фокус/i,
    excludeCategory: "bioimplant",
    poor:   { charBonuses: { bs: 2 }, charValueBonuses: { per: -10 } },
    common: { charBonuses: { bs: 2 }, charValueBonuses: {} },
    good:   { charBonuses: { bs: 2 }, charValueBonuses: {} },
    best:   { charBonuses: { bs: 2 }, charValueBonuses: {} }
  },

  // ── Биоимпланты Друкхари (строго category === "bioimplant") ──────────────
  {
    re: /flesh-?crafted heart|биологическ[а-яё]* сердц/i,
    category: "bioimplant",
    poor:   { tbAbsorptionBody: 0 },
    common: { tbAbsorptionBody: 0 },
    good:   { tbAbsorptionBody: 1 },
    best:   { tbAbsorptionBody: 2 }
  },
  {
    re: /flesh-?crafted cortex|биологическ[а-яё]* кортикальн[а-яё]* имплант/i,
    category: "bioimplant",
    poor:   { charBonuses: {} },
    common: { charBonuses: {} },
    good:   { charBonuses: { int: 2 } },
    best:   { charBonuses: { int: 2 } }
  },
  {
    re: /reinforced skeleton|усиленн[а-яё]* скелет/i,
    category: "bioimplant",
    poor:   { tbAbsorption: 1, speedMod: -2 },
    common: { tbAbsorption: 1, speedMod: -1 },
    good:   { tbAbsorption: 1, speedMod: 0 },
    best:   { tbAbsorption: 1, speedMod: 0 }
  },
  {
    re: /ribcage carapace|р[её]берн[а-яё]* панцир/i,
    category: "bioimplant",
    poor:   { naturalArmourLoc: { body: 1, arms: 1 }, charValueBonuses: { ag: -15 }, speedMod: -1 },
    common: { naturalArmourLoc: { body: 3, arms: 3 }, charValueBonuses: { ag: -10 }, speedMod: -1 },
    good:   { naturalArmourLoc: { body: 4, arms: 4 }, charValueBonuses: { ag: -5 }, speedMod: 0 },
    best:   { naturalArmourLoc: { body: 6, arms: 6 }, charValueBonuses: {}, speedMod: 0 }
  },
  {
    re: /flexible skeleton|гибк[а-яё]* скелет/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { ag: 10, s: -15, t: -15 } },
    common: { charValueBonuses: { ag: 10, s: -10, t: -10 } },
    good:   { charValueBonuses: { ag: 10, s: -5, t: -5 } },
    best:   { charValueBonuses: { ag: 10 } }
  },
  {
    re: /shock-?absorbing muscles|мышц[а-яё]*-?амортизатор/i,
    category: "bioimplant",
    poor:   { speedMod: -3, initMod: -5 },
    common: { speedMod: -2, initMod: -3 },
    good:   { speedMod: -2, initMod: 0 },
    best:   { speedMod: 0, initMod: 0 }
  },
  {
    re: /enhanced muscles|усиленн[а-яё]* мышц/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { s: 5, ag: -20 }, speedMod: -1 },
    common: { charValueBonuses: { s: 10, ag: -10 }, speedMod: -1 },
    good:   { charValueBonuses: { s: 10, ag: -5 }, speedMod: 0 },
    best:   { charValueBonuses: { s: 10 }, speedMod: 0 }
  },
  {
    re: /speeding muscles|скоростн[а-яё]* мышц/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { ag: 5 }, speedMod: 1, initMod: 0 },
    common: { charValueBonuses: { ag: 10 }, speedMod: 2, initMod: 4 },
    good:   { charValueBonuses: { ag: 10 }, speedMod: 2, initMod: 4 },
    best:   { charValueBonuses: { ag: 10 }, speedMod: 2, initMod: 4 }
  },
  {
    re: /hydraulic muscles|гидравлическ[а-яё]* мышц/i,
    category: "bioimplant",
    poor:   { charBonuses: { s: 2 }, speedMod: -2, initMod: -5 },
    common: { charBonuses: { s: 4 }, speedMod: -2, initMod: -5 },
    good:   { charBonuses: { s: 4 }, speedMod: -1, initMod: -2 },
    best:   { charBonuses: { s: 4 }, speedMod: 0, initMod: 0 }
  },
  {
    re: /chitinous skin|хитинов[а-яё]* кож/i,
    category: "bioimplant",
    poor:   { naturalArmour: 3, charValueBonuses: { ag: -10 } },
    common: { naturalArmour: 4, charValueBonuses: { ag: -5 } },
    good:   { naturalArmour: 4, charValueBonuses: {} },
    best:   { naturalArmour: 4, charValueBonuses: {} }
  },
  {
    re: /enhanced reflexes|ускоренн[а-яё]* рефлекс/i,
    category: "bioimplant",
    poor:   { initMod: 2 },
    common: { initMod: 4 },
    good:   { initMod: 4 },
    best:   { initMod: 4 }
  },
  {
    re: /distributed brain|распредел[её]нн[а-яё]* мозг/i,
    category: "bioimplant",
    poor:   { initMod: -10 },
    common: { initMod: -6 },
    good:   { initMod: 0 },
    best:   { initMod: 0 }
  },
  {
    re: /agony pump|насос[а-яё]* страдан/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { per: -20 } },
    common: { charValueBonuses: { per: -10 } },
    good:   { charValueBonuses: { per: -5 } },
    best:   { charValueBonuses: {} }
  },
  {
    re: /warp eye|варп-?глаз/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { wp: -10 } },
    common: { charValueBonuses: { wp: -10 } },
    good:   { charValueBonuses: { wp: -5 } },
    best:   { charValueBonuses: {} }
  },
  {
    re: /bone hump|костян[а-яё]* горб/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { ag: -20 } },
    common: { charValueBonuses: { ag: -15 } },
    good:   { charValueBonuses: { ag: -10 } },
    best:   { charValueBonuses: {} }
  },
  {
    re: /maw-?bag|брюх[а-яё]*-?носильщик/i,
    category: "bioimplant",
    poor:   { charValueBonuses: { ws: -20, ag: -20 } },
    common: { charValueBonuses: { ws: -10, ag: -10 } },
    good:   { charValueBonuses: { ws: -5, ag: -5 } },
    best:   { charValueBonuses: {} }
  },
  {
    re: /chrono worm|хроно-?паразит/i,
    category: "bioimplant",
    poor:   { charValueBonuses: {} },
    common: { charValueBonuses: { ws: 5 } },
    good:   { charValueBonuses: { ws: 5 } },
    best:   { charValueBonuses: { ws: 5 } }
  },
  {
    re: /metabolic engine|метаболическ[а-яё]* двигател/i,
    category: "bioimplant",
    poor:   { charBonuses: { s: 2 } },
    common: { charBonuses: { s: 2 } },
    good:   { charBonuses: { s: 2 } },
    best:   { charBonuses: { s: 4 } }
  },
  {
    re: /myokinetic fibers|миокинетическ[а-яё]* волок/i,
    category: "bioimplant",
    poor:   { charBonuses: { s: 4 }, charValueBonuses: { ag: 20 }, speedMod: 3 },
    common: { charBonuses: { s: 4 }, charValueBonuses: { ag: 20 }, speedMod: 3 },
    good:   { charBonuses: { s: 4 }, charValueBonuses: { ag: 20 }, speedMod: 3 },
    best:   { charBonuses: { s: 6 }, charValueBonuses: { ag: 30 }, speedMod: 3 }
  },
  {
    re: /auramite enhancement|аурамитов[а-яё]* улучшен/i,
    category: "bioimplant",
    poor:   { charBonuses: { s: 6, t: 6, ag: 2 }, woundsBonus: 5, tbAbsorptionBody: 3 },
    common: { charBonuses: { s: 6, t: 6, ag: 2 }, woundsBonus: 5, tbAbsorptionBody: 3 },
    good:   { charBonuses: { s: 6, t: 6, ag: 2 }, woundsBonus: 5, tbAbsorptionBody: 3 },
    best:   { charBonuses: { s: 6, t: 7, ag: 3 }, woundsBonus: 5, tbAbsorptionBody: 3 }
  }
];

const _MAP_KEYS = new Set(["charBonuses", "unnaturalFloor", "charValueBonuses"]);
const _SCALAR_KEYS = [
  "armourAll", "apAll", "naturalArmour", "machine",
  "apHead", "apBody", "apArms", "apLegs",
  "tbAbsorption", "tbAbsorptionBody",
  "fearRating", "sizeMod", "sizeMin",
  "initMod", "speedMod", "woundsBonus",
  "flyer", "reactionsMod"
];
const _LOC_KEYS = ["head", "body", "arms", "legs"];

function _normMap(obj) {
  const res = {};
  if (!obj || typeof obj !== "object") return res;
  for (const [k, v] of Object.entries(obj)) {
    const n = Number(v) || 0;
    if (n !== 0) res[String(k).trim().toLowerCase()] = n;
  }
  return res;
}

function _mapsEqual(a, b) {
  const na = _normMap(a);
  const nb = _normMap(b);
  const ka = Object.keys(na);
  const kb = Object.keys(nb);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (na[k] !== nb[k]) return false;
  return true;
}

function _locEqual(a, b) {
  const la = a || {};
  const lb = b || {};
  for (const k of _LOC_KEYS) {
    if ((Number(la[k]) || 0) !== (Number(lb[k]) || 0)) return false;
  }
  return true;
}

function _fieldEquals(key, cur, expected) {
  if (_MAP_KEYS.has(key)) return _mapsEqual(cur, expected);
  if (key === "naturalArmourLoc") return _locEqual(cur, expected);
  return (Number(cur) || 0) === (Number(expected) || 0);
}

function _isResolvedEmpty(out) {
  if (Object.keys(out.charBonuses).length) return false;
  if (Object.keys(out.unnaturalFloor).length) return false;
  if (Object.keys(out.charValueBonuses).length) return false;
  for (const lk of _LOC_KEYS) if (out.naturalArmourLoc[lk]) return false;
  for (const sk of _SCALAR_KEYS) if (out[sk]) return false;
  return true;
}

function _findQualityRule(name, category) {
  const nm = String(name || "");
  if (!nm) return null;
  const cat = String(category || "").trim().toLowerCase();
  const isWraithbone = /психокост|wraithbone/i.test(nm);
  for (const rule of IMPLANT_QUALITY_RULES) {
    if (rule.category && rule.category !== cat) continue;
    if (rule.excludeCategory && rule.excludeCategory === cat) continue;
    if (rule.excludeNameRe && rule.excludeNameRe.test(nm)) continue;
    if (isWraithbone && !rule.allowWraithbone) continue;
    if (rule.re.test(nm)) return rule;
  }
  return null;
}

/**
 * Разрешить все числовые эффекты импланта с учётом его Качества и ручных правок.
 * Принимает Foundry Item или plain-объект `{ name, type, system: { category, quality, effects } }`.
 */
export function resolveImplantEffects(item) {
  const out = {
    charBonuses: {},
    unnaturalFloor: {},
    charValueBonuses: {},
    armourAll: 0,
    apAll: 0,
    naturalArmour: 0,
    naturalArmourLoc: { head: 0, body: 0, arms: 0, legs: 0 },
    machine: 0,
    apHead: 0, apBody: 0, apArms: 0, apLegs: 0,
    tbAbsorption: 0,
    tbAbsorptionBody: 0,
    fearRating: 0,
    sizeMod: 0,
    sizeMin: 0,
    initMod: 0,
    speedMod: 0,
    woundsBonus: 0,
    flyer: 0,
    reactionsMod: 0
  };
  if (!item) return out;

  const sys = item.system || {};
  const e = sys.effects || {};

  // 1) Читаем явные значения из item.system.effects (ручные правки ГМа работают всегда)
  const addMap = (target, stat, val) => {
    const sk = String(stat || "").trim().toLowerCase();
    const n = Number(val) || 0;
    if (!sk || !n) return;
    target[sk] = (target[sk] || 0) + n;
    if (target[sk] === 0) delete target[sk];
  };

  if (e.charBonusStat && (Number(e.charBonusValue) || 0) !== 0) {
    addMap(out.charBonuses, e.charBonusStat, e.charBonusValue);
  }
  if (Array.isArray(e.charBonuses)) {
    for (const cb of e.charBonuses) {
      if (cb?.stat && (Number(cb.value) || 0) !== 0) addMap(out.charBonuses, cb.stat, cb.value);
    }
  }
  if (Array.isArray(e.charValueBonuses)) {
    for (const cb of e.charValueBonuses) {
      if (cb?.stat && (Number(cb.value) || 0) !== 0) addMap(out.charValueBonuses, cb.stat, cb.value);
    }
  }

  out.armourAll        = Number(e.armourAll) || 0;
  out.apAll            = Number(e.apAll) || 0;
  out.naturalArmour    = Number(e.naturalArmour) || 0;
  out.naturalArmourLoc = {
    head: Number(e.naturalArmourHead) || 0,
    body: Number(e.naturalArmourBody) || 0,
    arms: Number(e.naturalArmourArms) || 0,
    legs: Number(e.naturalArmourLegs) || 0
  };
  out.machine          = Number(e.machine) || 0;
  out.apHead           = Number(e.apHead) || 0;
  out.apBody           = Number(e.apBody) || 0;
  out.apArms           = Number(e.apArms) || 0;
  out.apLegs           = Number(e.apLegs) || 0;
  out.tbAbsorption     = Number(e.tbAbsorption) || 0;
  out.tbAbsorptionBody = Number(e.tbAbsorptionBody) || 0;
  out.fearRating       = Number(e.fearRating) || 0;
  out.sizeMod          = Number(e.sizeMod) || 0;
  out.sizeMin          = Number(e.sizeMin) || 0;
  out.initMod          = Number(e.initMod) || 0;
  out.speedMod         = Number(e.speedMod) || 0;
  out.woundsBonus      = Number(e.woundsBonus) || 0;
  out.flyer            = Number(e.flyer) || 0;
  out.reactionsMod     = Number(e.reactionsMod) || 0;

  // 2) Нормализация качества (artisan → best)
  const rawQ = String(sys.quality || "common").trim().toLowerCase();
  const q = rawQ === "artisan" ? "best"
    : (rawQ === "poor" || rawQ === "common" || rawQ === "good" || rawQ === "best") ? rawQ
    : "common";

  // 3) Правило масштабирования по Качеству (только если не переопределено вручную ГМом)
  const rule = _findQualityRule(item.name, sys.category);
  if (!rule) return out;

  if (rule.synthmuscle) {
    // Synthmuscle: unnaturalFloor.s = 2 (poor/common) или 4 (good/best) + ag −10 (только good),
    // если ГМ не задал явный charBonuses/charBonusStat для s вручную.
    if (!out.charBonuses.s) {
      const floorS = (q === "good" || q === "best") ? 4 : 2;
      out.unnaturalFloor.s = Math.max(out.unnaturalFloor.s || 0, floorS);
      if (q === "good" && out.charValueBonuses.ag === undefined) {
        out.charValueBonuses.ag = -10;
      }
    }
    return out;
  }

  const managedKeys = new Set();
  for (const tier of ["poor", "common", "good", "best"]) {
    if (rule[tier] && typeof rule[tier] === "object") {
      for (const k of Object.keys(rule[tier])) managedKeys.add(k);
    }
  }

  const matchesCommon = [...managedKeys].every(k => _fieldEquals(k, out[k], rule.common?.[k]));
  const isEmpty = _isResolvedEmpty(out);

  if (matchesCommon || isEmpty) {
    const ov = rule[q] ?? rule.common ?? {};
    for (const k of managedKeys) {
      if (_MAP_KEYS.has(k)) {
        out[k] = _normMap(ov[k]);
      } else if (k === "naturalArmourLoc") {
        const loc = ov.naturalArmourLoc || {};
        out.naturalArmourLoc = {
          head: Number(loc.head) || 0,
          body: Number(loc.body) || 0,
          arms: Number(loc.arms) || 0,
          legs: Number(loc.legs) || 0
        };
      } else {
        out[k] = Number(ov[k]) || 0;
      }
    }
  }

  return out;
}

const CHAR_CHIP_ABBR = Object.freeze({
  ws: "WS", bs: "BS", s: "S", t: "T", ag: "A",
  int: "I", per: "P", wp: "W", fel: "F", inf: "Inf"
});
const NAT_LOC_LABELS = Object.freeze([
  ["head", "голова"], ["body", "торс"], ["arms", "руки"], ["legs", "ноги"]
]);

/**
 * Построить список читаемых русских чипов авто-эффектов импланта из resolveImplantEffects(item).
 */
export function formatImplantAutoChips(item) {
  const fx = resolveImplantEffects(item);
  const chips = [];
  const sgn = (n) => `${n > 0 ? "+" : ""}${n}`;
  const abbr = (k) => CHAR_CHIP_ABBR[k] || String(k).toUpperCase();

  for (const [k, v] of Object.entries(fx.charBonuses)) {
    if (v) chips.push(`Unnatural ${abbr(k)} (${sgn(v)})`);
  }
  for (const [k, v] of Object.entries(fx.unnaturalFloor)) {
    if (v > 0) chips.push(`Unnatural ${abbr(k)} (мин. ${v})`);
  }
  for (const [k, v] of Object.entries(fx.charValueBonuses)) {
    if (v) chips.push(`${sgn(v)} к ${abbr(k)}`);
  }
  if (fx.tbAbsorption)     chips.push(`${sgn(fx.tbAbsorption)} T.b поглощения`);
  if (fx.tbAbsorptionBody) chips.push(`${sgn(fx.tbAbsorptionBody)} T.b поглощения (торс)`);
  if (fx.machine > 0)      chips.push(`Machine (+${fx.machine})`);
  if (fx.naturalArmour > 0) chips.push(`Natural Armour (${fx.naturalArmour})`);
  const natParts = [];
  for (const [lk, label] of NAT_LOC_LABELS) {
    const val = fx.naturalArmourLoc?.[lk] || 0;
    if (val > 0) natParts.push(`${label} ${val}`);
  }
  if (natParts.length)     chips.push(`Natural Armour (${natParts.join(", ")})`);
  if (fx.armourAll)        chips.push(`${sgn(fx.armourAll)} AP все зоны`);
  if (fx.apAll)            chips.push(`${sgn(fx.apAll)} AP все зоны`);
  if (fx.apHead)           chips.push(`${sgn(fx.apHead)} AP голова`);
  if (fx.apBody)           chips.push(`${sgn(fx.apBody)} AP тело`);
  if (fx.apArms)           chips.push(`${sgn(fx.apArms)} AP руки`);
  if (fx.apLegs)           chips.push(`${sgn(fx.apLegs)} AP ноги`);
  if (fx.woundsBonus)      chips.push(`${sgn(fx.woundsBonus)} Ран`);
  if (fx.initMod)          chips.push(`Инициатива ${sgn(fx.initMod)}`);
  if (fx.speedMod)         chips.push(`SPD ${sgn(fx.speedMod)}`);
  if (fx.flyer > 0)        chips.push(`Flyer (${fx.flyer})`);
  if (fx.sizeMod)          chips.push(`Размер ${sgn(fx.sizeMod)}`);
  if (fx.sizeMin > 0)      chips.push(`Мин. Размер ${fx.sizeMin}`);
  if (fx.fearRating > 0)   chips.push(`Fear (${fx.fearRating})`);
  if (fx.reactionsMod)     chips.push(`Реакции ${sgn(fx.reactionsMod)}`);

  return chips;
}
