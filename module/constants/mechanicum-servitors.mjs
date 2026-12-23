// module/constants/mechanicum-servitors.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Канонический каталог перепрошивок, подклассов и паттернов Механизмов
//  («Арсенал Механикум, Сервиторы, Скитарии и тому подобное»).
//  Чистый листовой модуль L0 (Node-безопасный, без зависимостей от Foundry).
// ════════════════════════════════════════════════════════════════════════════

import { MECHANICUM_BOOK_KEY, MECHANICUM_SOURCE } from "./mechanicum-arsenal.mjs";

import { servitorOptions, configureServitor } from "./servitor-loadouts.mjs";

export const SERVITORIZATION_RULES = Object.freeze({
  durationHours: 8,
  requiredItems: [
    "2 бионические руки (любого качества)",
    "2 бионические ноги (любого качества)",
    "Минимальный бионический кортикальный имплант"
  ],
  requiredSkills: "Medicae+0 и (Common Lore (Tech)+10 или Forbidden Lore (Mechanicum)+0)",
  test: "Medicae −30 (при провале пациент погибает; при успехе — Machine (3) и база сервитора)",
  reflashRequirements: "Tech-Use+10 и (Common Lore (Tech/War)+10 или Forbidden Lore (Mechanicum)+0), 1 смена работы (нужные навыки/таланты либо у мастера, либо на пластине данных).",
  freeEquipment: "Все сервиторы могут бесплатно поступать с серво-манипулятором.",
  baseTraits: {
    baseOfServitor: {
      name: "Base of Servitor / База Сервитора",
      cost: 1,
      group: "Сила",
      categories: { human: false, beast: false, machine: true, daemon: false },
      tiers: { lesser: true, standard: true, greater: true },
      demonPossessionResistBonus: 40,
      demonPossessionPenalty: -20
    },
    cherub: {
      name: "Cherub / Херувим",
      cost: 4,
      group: "Сила",
      categories: { human: false, beast: false, machine: true, daemon: false },
      tiers: { lesser: false, standard: true, greater: true },
      demonPossessionResistBonus: 40,
      demonPossessionPenalty: -20
    }
  }
});

/**
 * 58 канонических подклассов, модификаций и паттернов механизмов из книги.
 * Поля:
 *  - id, base ("armed"|"labor"|"obliviate"|"raptor"|"mastiff"|"skull"|"cherub"|"schismatical"|"redemption"|"techmite")
 *  - name, reflashable (можно ли перепрошить), rarityDelta / raritySet
 *  - incompatible: string[] (несовместимые подклассы)
 *  - setChars / addChars, setWounds, setMachine, setSize, addAp
 *  - addSkills: { [skillKey]: "knows"|"trained"|"veteran"|"expert" }
 *  - addTalents: string[], addTraits: string[], addWeapons: string[]
 *  - notes: особые правила модели и сведения для ведущего
 */
const CATALOG = [
  // ══ ВООРУЖЁННЫЙ СЕРВИТОР (23 класса и варианта) ══════════════════════════
  {
    id: "armed-pugnis", base: "armed", name: "Класс Пугнис (Боевой)",
    reflashable: true, rarityDelta: 1, incompatible: ["armed-jupiter", "armed-incendio", "armed-clipeus"],
    setChars: { bs: 10, ws: 35 },
    addTraits: ["Unnatural S (4)", "Sturdy"],
    addWeapons: ["Servo-Arm / Серво-Рука (1–5м, 1d10+14 I(Cr), Pen 0, Imprecise, Primitive, Reinforced, Bl −2)"],
    notes: "Рукопашный бой (BS 10, WS 35). Черты Unnatural S (4) и Sturdy. Выберите два таланта I уровня или один II уровня из веток «Рукопашные», «Разбойник», «Пугилист» и «Берсерк». Доступны 1–2 руки-оружия и серво-рука. Оружие приобретается отдельно."
  },
  {
    id: "armed-jupiter", base: "armed", name: "Класс Юпитерианский (Орудийный)",
    reflashable: true, rarityDelta: 1, incompatible: ["armed-pugnis", "armed-incendio", "armed-clipeus", "armed-spatha", "armed-velox", "armed-killer", "armed-kataphron-breacher", "armed-kataphron-destroyer"],
    setChars: { ws: 10, bs: 35 },
    addTraits: ["Auto-Stabilized"],
    notes: "Стрельба (WS 10, BS 35). Черта Auto-Stabilized и 1–2 руки-оружия. Выберите два таланта I уровня или один II уровня из веток «Стрелок», «Огнемётчик», «Метание» и «Оружейник». Несовместим с другими подклассами."
  },
  {
    id: "armed-incendio", base: "armed", name: "Класс Инсендио (Огнемётный)",
    reflashable: true, rarityDelta: 2, incompatible: ["armed-pugnis", "armed-jupiter", "armed-clipeus"],
    addTalents: ["Fire Dance", "Sprayer"],
    addWeapons: ["2× Инцендиновый Зажигатель (руки-оружия)"],
    notes: "Две руки-оружия с Инцендиновыми Зажигателями, Fire Dance, Sprayer. Удваивает Поглощение против E(Fl) и не получает Усталости от Горения."
  },
  {
    id: "armed-clipeus", base: "armed", name: "Класс Клипей (Щитоносец-телохранитель)",
    reflashable: false, rarityDelta: 4, incompatible: ["armed-pugnis", "armed-jupiter", "armed-incendio"],
    setChars: { ws: 45 },
    addTalents: ["Fearless"],
    addTraits: ["Fanatic", "Sturdy", "Unnatural S (4)", "Unnatural T (2)"],
    addWeapons: ["Clipeus Gladius / Гладиус Клипея (Меч, 1–3, 1d10+14 E, Pen 5, Power Field, Shocking, Bl +1)"],
    notes: "WS=45, 4 таланта 1-го, 2 таланта 2-го и 1 талант 3-го ур. (Рукопашные/Разбойник/Пугилист/Берсеркер), Fearless, Fanatic, Sturdy, Unnatural S (4), Unnatural T (2), встроенное Рефрактор-поле. Может быть вооружён Гладиусом Клипея. В теле Геракла R=3."
  },
  {
    id: "armed-spatha", base: "armed", name: "Класс Спата",
    reflashable: false, rarityDelta: 3, incompatible: [],
    addSkills: { awareness: "trained", dodge: "trained" },
    addTalents: ["Fearless", "Blademaster"],
    addTraits: ["Sturdy", "Unnatural S (4)", "Unnatural T (4)"],
    addWeapons: ["Л. рука: Best.Q Лазпистолет, Ручной огнемёт и Плазменный пистолет", "П. рука: Best.Q Силовая перчатка или Дуговая клешня"],
    notes: "Awareness+10, Dodge+10, Fearless, Blademaster, Sturdy, Unnatural S (4), Unnatural T (4). Нельзя перепрошить."
  },
  {
    id: "armed-velox", base: "armed", name: "Класс Велокс (Охранный)",
    reflashable: false, rarityDelta: 2, incompatible: [],
    addSkills: { awareness: "trained", dodge: "trained", survival: "trained" },
    addTalents: ["Berserk Charge", "Bodyguard", "Frenzy", "Lightning Reflexes"],
    addTraits: ["Unnatural S (2)", "Unnatural T (2)", "Unnatural A (2)"],
    addWeapons: ["2× Нейральный кнут (руки-оружия)"],
    notes: "Два нейральных кнута вместо рук. Загружена карта охраняемой зоны: вне карты теряет Lightning Reflexes и входит в Ярость, атакуя и союзников. Нельзя перепрошить."
  },
  {
    id: "armed-arco-eviscerator", base: "armed", name: "Класс Арко-Эвисцератор",
    reflashable: true, rarityDelta: 0, incompatible: [],
    addChars: { ws: 10 }, setWounds: 15, setMachine: 3,
    addTalents: ["Berserk Charge", "Frenzy", "Reckless Charge"],
    notes: "WS +10, Machine падает до 3, Раны 15, встроенный Хим-Инжектор; получает все плюсы и штрафы Наркотиков несмотря на Machine."
  },
  {
    id: "armed-warden", base: "armed", name: "Класс Страж (4 ствола)",
    reflashable: true, rarityDelta: 2, incompatible: ["armed-herakles", "armed-x", "armed-kataphron-breacher", "armed-kataphron-destroyer"],
    setChars: { t: 35 }, setMachine: 4,
    notes: "Machine 4, T=35, удваивает Clip встроенного в руки оружия + 2 мехадендрита под Пистолет/Винтовку или рукопашное (Rng ≤ 4, ≤ 2 кг). Может атаковать сразу из всех 4 орудий за 1 действие."
  },
  {
    id: "armed-killer", base: "armed", name: "Класс Убийца (Абордажный)",
    reflashable: false, rarityDelta: 3, incompatible: [],
    setChars: { ws: 45 },
    addSkills: { acrobatics: "trained", athletics: "trained", awareness: "trained", dodge: "trained", stealth: "trained" },
    addTalents: ["Berserk Charge", "Frenzy", "Crippling Strike", "Lightning Reflexes"],
    addTraits: ["Brutal Charge (4)", "Deadly Natural Weapons (4, Кулаки, Когти)", "Multiple Arms (4)", "Unnatural T (2)"],
    removeTraits: ["Natural Weapons"],
    addGroupSkills: [{ group: "navigation", specialty: "Поверхность", rank: "knows" }],
    notes: "Встроенное оружие в рот (Пистолет/Винтовка, обычно огнемёт/токс-спрей). Без прямого контроля техножреца автоматически входит в Ярость и атакует ближайшую цель (вкл. союзников, кроме других Убийц с того же корабля)."
  },
  {
    id: "armed-evac", base: "armed", name: "Класс Эвакуационный (Охотник за живыми)",
    reflashable: false, rarityDelta: 2, incompatible: [],
    setChars: { bs: 40 },
    addWeapons: ["2× Встроенный Паутинник (ломается вне тела сервитора)"],
    notes: "BS=40, встроенный ауспекс (только режим Жизнь). Нельзя перепрошить."
  },
  {
    id: "armed-karkinos", base: "armed", name: "Класс Каркинос (Легио Кибернетика)",
    reflashable: false, raritySet: 4, incompatible: [],
    addWeapons: ["2× Наплечный Максима Болтер (полное действие — залп из обоих)"],
    notes: "Не может использовать руки (держат болтеры). Полное действие: стрельба из двух Максима Болтеров сразу. R=4. Нельзя перепрошить."
  },
  {
    id: "armed-ravager", base: "armed", name: "Класс Разоритель (Смертник)",
    reflashable: false, raritySet: 2, incompatible: [],
    addTalents: ["Sprint"],
    addTraits: ["Sturdy", "Unnatural T (4)"],
    addWeapons: ["Встроенный 15 кг Подрывной Заряд (Blast 5)"],
    notes: "Свободное действие (или удалённо по воксу) — подрыв 15 кг заряда (Blast 5). R=2. Нельзя перепрошить."
  },
  {
    id: "armed-psyker", base: "armed", name: "Класс Псайкер (Дивизио Псайкана)",
    reflashable: false, rarityDelta: 0, incompatible: [],
    addTraits: ["Psyker (1, Связанный или Несвязанный)"],
    notes: "Подключается серво-шунтом к псайкеру-хозяину: может поддерживать до 2 психосил хозяина, либо принять 1 Усталость (снимается за 6 ч зарядки) ради +10 на манифестацию и +1 эPR при успехе. При феномене/прорыве хозяин может экстренно отсоединить сервитора (Полное движение прочь, но хозяин получает 1 Усталость)."
  },
  {
    id: "armed-clade-breacher", base: "armed", name: "Класс Прорыватель (Боевая Клада)",
    reflashable: false, rarityDelta: 1, incompatible: [],
    setChars: { ws: 10, bs: 40 },
    addWeapons: ["2× Встроенный Лаз-Резак"],
    notes: "Часть Боевой Клады (Прорыватель + Авто-Прокси + Техномедик + 6 Пугнисов + 2 Юпитерианских/Инсендио + Надзиратель). В полном составе Клады: +5 ко всем статам кроме W/F, +30 к тестам Командования им, +1d10 Dmg лаз-резакам."
  },
  {
    id: "armed-clade-autoproxy", base: "armed", name: "Класс Авто-Прокси (Боевая Клада)",
    reflashable: false, rarityDelta: 1, incompatible: [],
    addSkills: { security: "trained" },
    notes: "Встроенные 5 кг Good.Q Ауспекс, Good.Q биоглаз, ретинальный дисплей, вокс-кастер, Цепкий Даташип. Если не двигался — 1 сервитор в обзоре получает Полуприцеливание Своб. действием / Полное за Полное. Техножрецы считают дальность/Риск команд от Авто-Прокси. В полной Кладе: +5 к статам (кроме W/F), +30 Командование, союзники-сервиторы получают Precise на оружие без Imprecise."
  },
  {
    id: "armed-clade-technomedic", base: "armed", name: "Класс Техномедик (Боевая Клада)",
    reflashable: false, rarityDelta: 1, incompatible: [],
    addSkills: { medicae: "veteran", techUse: "veteran" },
    addTalents: ["But a Scratch", "Field Surgeon", "Fast Stitches", "Restitching", "Triage"],
    notes: "Встроенные Good.Q Аптечка (2-й эффект) и Good.Q Комби-Инструмент. В полной Кладе: +5 к статам (кроме W/F), +30 Командование, талант Master Chirurgeon."
  },
  {
    id: "armed-deathmask", base: "armed", name: "Класс Маска Смерти (Поликс)",
    reflashable: false, raritySet: 4, incompatible: [],
    setChars: { wp: 10 }, setMachine: 6,
    notes: "Профиль Отродья Хаоса (W=10, без лимита для Тзинча) + Machine (6), встроенный 50 кг Ауспекс и Best.Q Хим-Инжектор (2-й эффект); стабильно существует в реальности. R=4 (Хаоситы R=3, Peer Поликс R=2)."
  },
  {
    id: "armed-tractoris", base: "armed", name: "Класс Тракторис (Тренировочный Астартес)",
    reflashable: false, raritySet: 3, incompatible: [],
    setChars: { ws: 45, t: 50, ag: 40, int: 35, per: 40 }, setWounds: 30, setSize: 1,
    addSkills: { athletics: "veteran", acrobatics: "veteran", awareness: "veteran", dodge: "veteran", parry: "veteran" },
    addTraits: ["Size (1)", "Unnatural S (4)", "Unnatural T (4)"],
    addTalents: [
      "Lightning Reflexes", "Leap Up", "Half-Step", "Jumper", "Flip", "Speed Awareness",
      "Step Aside", "Iron Jaw", "Stonewall", "Disarm", "Steady Footwork", "Counter Attack",
      "Swift Attack", "Tenacity", "Headcracker", "Roundhouse Kick", "Unarmed Warrior",
      "Chokehold", "Pounce", "Thunder Charge", "Wrestler", "Flying Kick", "Jockey", "Knee Strike", "Pin Down"
    ],
    notes: "5 режимов боя (Базовый, Минимум насилия, Зеркальный, Панкратион +10/ход до +50, Свободный). Переживает первую смертельную атаку на тренировке до полного ремонта. Бронелисты дают +2/3/2/2 AP. Версия Примарис: Unnatural S/T (6), +1 AP. Перепрошивка на летальный урон: F.L(Astartes, Mechanicum)+10. R=3."
  },
  {
    id: "armed-herakles", base: "armed", name: "Класс Геракл (Репликант)",
    reflashable: false, rarityDelta: 2, incompatible: ["armed-warden"],
    setWounds: 30, setSize: 1,
    addSkills: { athletics: "trained" },
    addTalents: ["Bulging Biceps", "Frenzy", "Hardy", "Iron Jaw"],
    addTraits: ["Auto-Stabilized", "Sturdy", "Size (1)", "Unnatural S (4)", "Unnatural T (4)"],
    notes: "Раны 30, Size (1). Без штрафов Усталости до рейтинга Unnatural T; владеет оружием Легиона (как Астартес). Без командира в начале хода тест W+30 или Ярость. Броня при реквизиции автоматически имеет Керамит."
  },
  {
    id: "armed-x", base: "armed", name: "Класс X (Огрин-сервитор)",
    reflashable: false, rarityDelta: 2, incompatible: ["armed-warden"],
    setWounds: 40, setSize: 1,
    addSkills: { athletics: "trained" },
    addTalents: ["Bulging Biceps", "Hardy", "Iron Jaw"],
    addTraits: ["Auto-Stabilized", "Sturdy", "Size (1)", "Unnatural S (6)", "Unnatural T (6)"],
    notes: "Авто-снятие Оглушения в конце хода; −20 на тонкие работы; −10 на оружие без Ogrynized (кроме гранат)."
  },
  {
    id: "armed-jotunn", base: "armed", name: "Класс Йотун (Подвид Класса X)",
    reflashable: false, rarityDelta: 3, incompatible: ["armed-warden"],
    setWounds: 40, setSize: 1,
    addSkills: { athletics: "trained" },
    addTalents: ["Bulging Biceps", "Hardy", "Iron Jaw"],
    addTraits: ["Auto-Stabilized", "Sturdy", "Size (1)", "Unnatural S (6)", "Unnatural T (6)"],
    addWeapons: ["2× Бионические руки со встроенными Силовыми Перчатками"],
    notes: "Сохраняет преимущества и штрафы класса X, включая снятие Оглушения в конце хода. Обе руки заменены бионическими со встроенными Силовыми Перчатками; за ещё +1 Редкости объединяется с Катафроном без замены ног на гусеницы."
  },
  {
    id: "armed-kataphron-breacher", base: "armed", name: "Катафрон Прорыватель",
    reflashable: false, rarityDelta: 5, incompatible: ["armed-warden"],
    setChars: { ws: 45, bs: 45, t: 50 }, setWounds: 25, setSize: 1,
    addTraits: ["Auto-Stabilized", "Sturdy", "Size (1)", "Unnatural S (4)", "Unnatural T (4)"],
    addWeapons: [
      "П. рука: Arc Claw (3d10+2 E(El), Pen 4, Arc 8/3d10+2, Haywire 0) ИЛИ Hydraulic Claw (2d10+38 I(Cr), Mighty, Power Field)",
      "Л. рука: Heavy Arc Rifle ИЛИ Torsion Cannon (300м, 3d10+8 I(Cr), Pen 30) ИЛИ Plasma Caliver",
      "Броня: Бронелаты Катафрон (9/10/9/9, Hard, Heavy, Sealed)"
    ],
    notes: "Гусеницы, 16 талантов (до 6 2-го ур., до 2 3-го ур.) и 12 навыков (до +20). Опция полной лоботомии: управление только через Ноосферу, но иммунитет к Страху, Шоку и Подавлению."
  },
  {
    id: "armed-kataphron-destroyer", base: "armed", name: "Катафрон Уничтожитель",
    reflashable: false, rarityDelta: 5, incompatible: ["armed-warden"],
    setChars: { ws: 45, bs: 45, t: 50 }, setWounds: 25, setSize: 1,
    addTraits: ["Auto-Stabilized", "Sturdy", "Size (1)", "Unnatural S (4)", "Unnatural T (4)"],
    addWeapons: [
      "П. рука: Heavy Grav-Cannon (150м, S/3/6, Pen 15, Grav +1d10 и ×2 провалы) ИЛИ Kataphron Plasma Culverin (175м, –/–/8, 1d10+14 E, Pen 10)",
      "Л. рука: Phosphor Blaster ИЛИ Cognis Flamer",
      "Броня: Полулаты Катафрон (5/6/2/2, Hard, Heavy, Sealed, первый Overheats=1E в торс, +2 Надёжность плазмы)"
    ],
    notes: "Гусеницы, 16 талантов (до 6 2-го ур., до 2 3-го ур.) и 12 навыков (до +20). Опция полной лоботомии: иммунитет к Страху, Шоку и Подавлению."
  },

  // ══ ТРУДОВОЙ СЕРВИТОР (10 классов) ══════════════════════════════════════
  {
    id: "labor-loaded", base: "labor", name: "Загруженный Профиль (Профессиональный)",
    reflashable: true, rarityDelta: 3, incompatible: [],
    setChars: { int: 35 },
    summary: "Выберите один профиль. С разрешения ГМ можно установить до пяти. К наибольшей редкости прибавляется R +1 за каждый дополнительный профиль, если ГМ не отменил надбавку.",
    notes: "Интеллект 35. Ремесло +20 либо Ремесло +10 с двумя Общими знаниями +10, одним Запретным +0 или одним Учёным +10. Пилотирование даёт Навигацию и Управление +10 (R +4). Языковой профиль даёт Лингвистику +10 для пяти обычных языков или меньше либо для пары из ксеноязыка или варп-языка и готика или канта. Запретное знание, ксеноязык или варп-язык повышают редкость до R +5. С разрешения ГМ допустимо до пяти профилей, каждый дополнительный даёт R +1, если ГМ не отменил надбавку."
  },
  {
    id: "labor-monotask", base: "labor", name: "Монозадачный Сервитор",
    reflashable: true, rarityDelta: 0, incompatible: [],
    notes: "Выберите одно ремесло +10. Две монозадачные биоруки дают ещё +20 к работе по этому ремеслу. Все остальные задачи выполняются со штрафом −30."
  },
  {
    id: "labor-heavy-repair", base: "labor", name: "Тяжёлый Ремонтирующий Сервитор",
    reflashable: true, rarityDelta: 4, incompatible: [],
    setWounds: 20, setSize: 1,
    addSkills: { techUse: "trained" },
    addTraits: ["Unnatural S (4)", "Unnatural T (2)", "Size (1)"],
    addGroupSkills: [{ group: "commonLore", specialty: "Технология", rank: "veteran" }],
    notes: "Раны 20, Size (1), Unnatural S (4), Unnatural T (2), встроенный Комби-Инструмент, C.L(Tech)+20, Tech-Use+10, Trade(2)+10."
  },
  {
    id: "labor-hunter", base: "labor", name: "Сервитор Охотник (Марсианский)",
    reflashable: false, rarityDelta: 6, incompatible: [],
    setChars: { int: 40 },
    addSkills: { security: "veteran", survival: "veteran", techUse: "trained" },
    addGroupSkills: [
      { group: "navigation", specialty: "Звёздная", rank: "veteran" },
      { group: "operate", specialty: "Космос", rank: "veteran", char: "int" },
      { group: "scholasticLore", specialty: "Астромантия", rank: "veteran" },
      { group: "scholasticLore", specialty: "Звери", rank: "veteran" }
    ],
    notes: "I=40, Navigation(Stellar)+20, Operate(Voidship)+20, S.L(Astromancy, Beasts)+20, Security+20, Survival+20, Tech-Use+10. Переброс всех тестов обнаружения цели с детальным досье. Нельзя перепрошить."
  },
  {
    id: "labor-macro", base: "labor", name: "Макро Сервитор (Шахтёрский гигант)",
    reflashable: false, rarityDelta: 4, incompatible: [],
    setWounds: 35, setSize: 2,
    addTraits: ["Deadly Natural Weapons (2, Кулаки, Ноги)", "Unnatural S (6)", "Unnatural T (6)", "Size (2)"],
    removeTraits: ["Natural Weapons"],
    notes: "Раны 35, Size (2), 2 механодентрила для тяжёлого шахтёрского оборудования. Нельзя перепрошить."
  },
  {
    id: "labor-munitorum-guard", base: "labor", name: "Сервитор Муниторума (Охраняющий)",
    reflashable: true, rarityDelta: 3, incompatible: [],
    setWounds: 15,
    addTraits: ["Unnatural S (2)", "Unnatural T (2)"],
    notes: "Раны 15, Unnatural S (2), Unnatural T (2), опционально 1 боевая программа Вооружённого сервитора и оружие охраны."
  },
  {
    id: "labor-munitorum-runner", base: "labor", name: "Сервитор Муниторума (Бегающий)",
    reflashable: true, rarityDelta: 3, incompatible: [],
    setChars: { ag: 30 },
    addTraits: ["Multiple Arms (4)"],
    addSpeed: 3,
    notes: "A=30, +3 к SPD, 2 дополнительные руки — поднос боеприпасов и экстренная курьерская доставка через фронт."
  },
  {
    id: "labor-navigator", base: "labor", name: "Сервитор Навигатор (Запретный)",
    reflashable: false, raritySet: 5, incompatible: [],
    notes: "Исполняет работу навигатора. Создатель перманентно получает Enemy (Навис Нобилите, все навигаторы); все навигаторы автопроходят защитные соц. тесты, Запугивание и непаранормальный Страх против творца и его союзников. R=5."
  },
  {
    id: "labor-imp", base: "labor", name: "Сервитор Бес (Грузчик)",
    reflashable: true, rarityDelta: 3, incompatible: [],
    addLiftBonus: 6, addPushBonus: 6,
    notes: "+6 S.b в расчёте максимального веса подъёма и толкания."
  },
  {
    id: "labor-janus", base: "labor", name: "Сервитор Янус Симулякр",
    reflashable: false, rarityDelta: 5, incompatible: [],
    addSkills: { charm: "veteran" },
    notes: "Всё тело — Good.Q бионика, сохранённые навыки прошлой жизни + Charm+20, 6 C.L+20, 4 S.L+10, 5 Trade+10. На грани ереси самоосознания."
  },

  // ══ ОБЕСПАМЯТИВШИЙ (1 вариант) ══════════════════════════════════════════
  {
    id: "obliviate-deadly", base: "obliviate", name: "Боевой Обеспамятивший (Смертоносные клинки)",
    reflashable: false, rarityDelta: 0, incompatible: [],
    addTraits: ["Deadly Natural Weapons (2, Когти, Укус)"],
    removeTraits: ["Natural Weapons"],
    modifyWeapons: [{ match: "melee", removeProps: ["primitive"], addProps: ["reinforced"], addPen: 2 }],
    notes: "Заменяет Natural Weapons на Deadly Natural Weapons (2); редкость прежняя (R=2), но сложнее найти нарративно."
  },

  // ══ СЕРВОРАПТОР (3 варианта) ════════════════════════════════════════════
  {
    id: "raptor-hawk", base: "raptor", name: "Охотничий Ястреб",
    reflashable: false, raritySet: 1, incompatible: [],
    setChars: { ws: 40, s: 40, t: 41 },
    addSkills: { athletics: "trained" },
    addLiftBonus: 4,
    modifyWeapons: [{ match: "melee", removeProps: ["primitive"], addProps: ["shocking"], addDamage: 4, addPen: 4 }],
    notes: "Снимает Primitive с рукопашного, даёт Shocking, +4 Dmg и +4 Pen; WS=40, S=40, T=41, Athletics+10, +4 S.b на вес Подъёма. R=1."
  },
  {
    id: "raptor-psyber-raven", base: "raptor", name: "Пси-Ворон",
    reflashable: false, raritySet: 2, incompatible: ["raptor-psyber-eagle"],
    addTraits: ["Psyber", "Unnatural Senses (35)"],
    modifyWeapons: [{ match: "melee", removeProps: ["primitive"] }],
    notes: "Снимает Primitive, встроен Good.Q 5 кг Ауспекс, Unnatural Senses (35), Psyber, даёт +1 тPR своему псайкеру-владельцу. R=2."
  },
  {
    id: "raptor-psyber-eagle", base: "raptor", name: "Пси-Орёл",
    reflashable: false, raritySet: 2, incompatible: ["raptor-psyber-raven"],
    addTalents: ["Sure Strike", "Precise Blow"],
    addTraits: ["Psyber", "Deadly Natural Weapons (2, Клюв, Когти)"],
    removeTraits: ["Natural Weapons"],
    modifyWeapons: [{ match: "melee", removeProps: ["primitive"], addProps: ["precise", "reinforced"], addPen: 2 }],
    notes: "Снимает Primitive, природное оружие получает Precise и Deadly Natural Weapons (2), Psyber, даёт +1 тPR своему псайкеру-владельцу. R=2."
  },

  // ══ КИБЕР-МАСТИФ (7 паттернов) ══════════════════════════════════════════
  {
    id: "mastiff-procyon", base: "mastiff", name: "Паттерн Димаксион Прокцион (Следопыт)",
    reflashable: false, rarityDelta: 1, incompatible: [],
    setChars: { per: 40 },
    addSkills: { survival: "veteran" },
    addTalents: ["Heightened Senses (All)"],
    notes: "P=40, Survival+20, Heightened Senses (All). После 1 мин обнюхивания предмета получает Unnatural Senses (30) против цели на 7 дней (игнор маскировки запаха ниже Best.Q)."
  },
  {
    id: "mastiff-gunhound", base: "mastiff", name: "Пушечная Гончая (Инквизиция)",
    reflashable: false, rarityDelta: 1, incompatible: [],
    setChars: { bs: 40 },
    notes: "На каждом боку по 1 Пистолету/Винтовке с удвоенным Clip, двойным Rld и BS=40. Стреляет без движения в прошлом и текущем раунде (или удалённо); Полное действие — залп из обоих без штрафа 2 оружий."
  },
  {
    id: "mastiff-hardcase", base: "mastiff", name: "Жёсткий Кибер-Мастиф (Некромунда)",
    reflashable: false, raritySet: 4, incompatible: [],
    setMachine: 6, addAp: 1,
    setSpeed: 4,
    modifyWeapons: [{ match: "melee", addProps: ["razorSharp"], addDamage: 4 }],
    notes: "Рукопашные получают Razor Sharp и +4 Dmg; Machine 6, +1/1/1/1 AP, встроенный базовый ауспекс; SPD падает до 4 без Бега. R=4 (на Некромунде R=3)."
  },
  {
    id: "mastiff-rvr", base: "mastiff", name: "Паттерн R-VR (Контроль зоны)",
    reflashable: false, rarityDelta: 1, incompatible: [],
    notes: "Автоматически попадает Свободной атакой по выходящим из базового контакта; +30 на тест против Вольта."
  },
  {
    id: "mastiff-sirius", base: "mastiff", name: "Паттерн Сириус (Челюсти)",
    reflashable: false, rarityDelta: 1, incompatible: [],
    modifyWeapons: [
      { match: "Claws", setDamage: "1d10+2", setPen: 2 },
      { match: "Bite", addDamage: 6, addProps: [{ key: "felling", rating: 2 }] }
    ],
    notes: "Когти падают до 1d10+2 Pen 2, но Укус получает +6 Dmg и Felling (2)."
  },
  {
    id: "mastiff-bullpup", base: "mastiff", name: "Паттерн Буллпап (Штурм-подавление)",
    reflashable: false, rarityDelta: 1, incompatible: [],
    notes: "Встроенные маг-сапоги на все 4 лапы. Свободным действием: Укус получает либо Shocking, либо доп. кубик Tearing (сброс 2 наименьших)."
  },
  {
    id: "mastiff-overgrown", base: "mastiff", name: "Обросший Кибер-Мастиф",
    reflashable: false, rarityDelta: 1, incompatible: [],
    addTraits: ["Unnatural S (4)", "Unnatural T (2)"],
    notes: "Усиленный каркас: Unnatural S (4) и Unnatural T (2)."
  },

  // ══ СЕРВОЧЕРЕП (5 модификаций) ══════════════════════════════════════════
  {
    id: "skull-rage", base: "skull", name: "Усилитель Гнева",
    reflashable: false, raritySet: 2, incompatible: [],
    notes: "Встроенный Генератор Бета-Волн для провокаций и Ярости. R=2."
  },
  {
    id: "skull-mimir", base: "skull", name: "Корпус Мимир (Пси-череп)",
    reflashable: false, raritySet: 4, incompatible: ["skull-null"],
    addTraits: ["Psyker (3, Связанный или Несвязанный)"],
    notes: "4 психосилы (Тауматургия / 1 Фундаментальная / Редкая). +1 ОД/ход (до 4 ОД): 1 ОД — Своб., 2 — Полуд./Реакция, 4 — Полное; расширенные ×4 времени. R=4."
  },
  {
    id: "skull-dominator", base: "skull", name: "Маяк Доминатор (Железные Руки)",
    reflashable: false, raritySet: 2, incompatible: [],
    addSkills: { awareness: "expert" },
    notes: "Встроенный 5 кг Ауспекс и Awareness+30. R=2 (для Железных Рук R=1)."
  },
  {
    id: "skull-null", base: "skull", name: "Нуль Сервочереп (Сестра Тишины)",
    reflashable: false, raritySet: 4, incompatible: ["skull-mimir"],
    addTraits: ["Untouchable / Пария"],
    notes: "Сохраняет W мозга Сестры Тишины и является Парией. R=4 (Инквизиция R=3)."
  },
  {
    id: "skull-multi", base: "skull", name: "Многопрофильность (+1 «рука»)",
    reflashable: true, rarityDelta: 1, incompatible: [],
    notes: "Добавляет ещё одну «руку» под встроенное оружие или инструмент (можно брать многократно, +1 R за каждое)."
  },

  // ══ ХЕРУВИМ (3 варианта) ════════════════════════════════════════════════
  {
    id: "cherub-swarm", base: "cherub", name: "Орда Херувимов",
    reflashable: false, rarityDelta: 0, incompatible: [],
    setWounds: 20, setSize: 1,
    addTraits: ["Swarm (5)", "Size (1)", "Deadly Natural Weapons (1, Крылья)"],
    notes: "Swarm (5), ×5 Раны (20) и ×5 Поглощение, Size (1), Deadly Natural Weapons (1, Крылья)."
  },
  {
    id: "cherub-nephilim", base: "cherub", name: "Нефилим",
    reflashable: false, raritySet: 3, incompatible: [],
    notes: "+2 C.L, +2 F.L+10, +3 S.L+10, +2 Trade. Невозможно создать намеренно (при создании Херувима 20 на 1d20). R=3."
  },
  {
    id: "cherub-true-nephilim", base: "cherub", name: "Истинный Нефилим",
    reflashable: false, raritySet: 4, incompatible: [],
    addChars: { ws: 5, bs: 5, s: 5, t: 5, ag: 5, per: 5, wp: 5, fel: 5 },
    setChars: { int: 40 },
    notes: "Все характеристики +5, I=40; +5 C.L+30, +4 F.L+20, +5 S.L+20, +4 Trade+30 и 2 Mastery на любые навыки. R=4."
  },

  // ══ СХИЗМАТИКАЛ (1 вариант) ═════════════════════════════════════════════
  {
    id: "schismatical-superarray", base: "schismatical", name: "Супермассив Схизматикала",
    reflashable: false, rarityDelta: 0, incompatible: [],
    addChars: { ws: 10, bs: 10, s: 10, t: 10, ag: 10, int: 22, per: 10, wp: 10, fel: 10 },
    setWounds: 40, setSize: 2,
    addTraits: ["Unnatural I (8)", "Size (2, Ноосфера)"],
    notes: "Раны 40, все статы +10 и I ещё +12, Unnatural I (8), делит Я на I.b частей (каждая ведёт до I.b×5 сервиторов или I.b скитариев); в 1 теле техножреца может применять его техночудеса (кроме теологических)."
  },

  // ══ САМЕХСКИЙ СЕРВИТОР ИСКУПЛЕНИЯ (3 паттерна) ══════════════════════════
  {
    id: "redemption-warden", base: "redemption", name: "Паттерн Страж (Самех)",
    reflashable: false, rarityDelta: 0, incompatible: [],
    addWeapons: ["2× Встроенное цепное/силовое оружие в шпинделях"],
    notes: "Оба шпинделя для карабканья оснащены встроенным цепным или силовым оружием без помехи карабканью."
  },
  {
    id: "redemption-reclaimer", base: "redemption", name: "Паттерн Восстановитель (Самех)",
    reflashable: false, rarityDelta: 0, incompatible: [],
    addWeapons: ["Webber / Паутинник (50м, S/–/–, Clip 1, Rld 2, Blast 5, Independent, Linger 5, Snare 3)"],
    notes: "Встроенный 15 кг ауспекс (режим Жизнь) и Паутинник."
  },
  {
    id: "redemption-lurker", base: "redemption", name: "Паттерн Скрытень (Самех)",
    reflashable: false, rarityDelta: 0, incompatible: [],
    addTraits: ["Fear (2)"],
    notes: "Встроенные вокс-кастер, Best.Q громкоговоритель и вокс-линк; Fear возрастает до 2; саморемонт в 4 раза быстрее."
  },

  // ══ ТЕХМИТ (2 варианта) ═════════════════════════════════════════════════
  {
    id: "techmite-exovator", base: "techmite", name: "Техмит Экзоватор",
    reflashable: true, rarityDelta: 0, incompatible: ["techmite-oculi"],
    addAp: 3,
    addTraits: ["Unnatural S (5)"],
    notes: "Встроенный шахтёрский инструмент, +3 AP ко всем зонам, Unnatural S +2."
  },
  {
    id: "techmite-oculi", base: "techmite", name: "Техмит Окули (Разведывательный)",
    reflashable: true, rarityDelta: 0, incompatible: ["techmite-exovator"],
    addChars: { ag: 5 },
    addSkills: { dodge: "trained" },
    addTraits: ["Hoverer (10)", "Unnatural A (2)"],
    notes: "Без ног, Hoverer (10), встроенный Good.Q ауспекс, +5 A, Dodge+10, Unnatural A (2)."
  }
];

// Двусторонние запреты из книги. Формулировки «ни с одним другим»
// разворачиваем здесь же, чтобы каталог, подсказки и расчёт совпадали.
function conflicts(a, b) {
  if (a.id === b.id || a.base !== b.base) return false;
  if (a.incompatible.includes(b.id) || b.incompatible.includes(a.id)) return true;
  const ids = [a.id, b.id];
  if (a.base === "armed") {
    if (ids.some(id => id.startsWith("armed-kataphron-"))) return !ids.includes("armed-jotunn");
    if (ids.some(id => id.startsWith("armed-clade-")) || ids.includes("armed-jupiter")) return true;
    if (ids.includes("armed-warden") && ids.includes("armed-jotunn")) return true;
    const bodies = ["armed-herakles", "armed-x", "armed-jotunn"];
    if (ids.every(id => bodies.includes(id))) return true;
  }
  // Набор из 1–5 профессиональных профилей загружается внутрь одного labor-loaded.
  if (a.base === "labor") return true;
  return ids.includes("cherub-nephilim") && ids.includes("cherub-true-nephilim");
}

export const SERVITOR_REFLASH_CATALOG = Object.freeze(CATALOG.map(v => ({
  ...v,
  options: servitorOptions(v.id),
  incompatible: CATALOG.filter(other => conflicts(v, other)).map(other => other.id)
})));

/** Проверка только сочетаний и оснащения. Оператор, пластина, начальная
 * комплектация / прошивка и выбор навыков проверяются уровнем программы. */
export function resolveServitorVariants(ids, choices = {}) {
  const fail = error => ({ ok: false, error });
  if (!Array.isArray(ids) || !choices || typeof choices !== "object") return fail("Неверный формат программы.");
  const selected = new Set(ids);
  if (selected.size !== ids.length) return fail("Один класс нельзя устанавливать дважды.");
  // Порядок применения не должен зависеть от порядка щелчков в интерфейсе.
  const source = SERVITOR_REFLASH_CATALOG.filter(v => selected.has(v.id));
  if (source.length !== ids.length) return fail("Неизвестный класс или паттерн.");
  for (const v of source) {
    if (v.base !== source[0].base) return fail("Нельзя смешивать программы разных баз.");
    const conflict = v.incompatible.find(id => selected.has(id));
    if (conflict) return fail(`«${v.name}» и «${getServitorVariant(conflict).name}» несовместимы.`);
  }
  if (selected.has("labor-munitorum-guard") && choices.guardProgram) {
    const guard = getServitorVariant(choices.guardProgram);
    if (guard?.base !== "armed" || !guard.reflashable) return fail("Для охраны выберите одну доступную боевую прошивку.");
    source.push(guard);
  }
  const variants = [];
  for (const v of source) {
    const opts = {};
    for (const {key, label, values, kind, min} of v.options) {
      const value = String(choices[key] ?? values[0].value);
      const valid = kind === "number"
        ? /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) >= min
        : values.some(o => o.value === value);
      if (!valid) return fail(`Недопустимое значение «${label}».`);
      opts[key] = value;
    }
    const variant = configureServitor(structuredClone(v), opts, selected);
    // Плата за программу охраны уже входит в +3 Муниторума.
    if (v.base === "armed" && selected.has("labor-munitorum-guard")) variant.rarityDelta = 0;
    variants.push(variant);
  }
  const fixed = variants.map(v => v.raritySet).filter(Number.isFinite);
  let raritySet = fixed.length ? Math.max(...fixed) : null;
  let rarityDelta = variants.reduce((n, v) => n + (v.rarityDelta || 0), 0);
  // R3 — цена всего Клипея на шасси Геракла (книга, абз. 988).
  if (selected.has("armed-clipeus") && selected.has("armed-herakles")) {
    raritySet = Math.max(3, raritySet ?? 3);
    rarityDelta -= 6;
  }
  if (selected.has("armed-tractoris")) return {ok:true, variants, raritySet:3, rarityDelta:0};
  if (raritySet !== null) {
    raritySet += rarityDelta;
    rarityDelta = 0;
  }
  return { ok: true, variants, rarityDelta, raritySet };
}

export function getServitorVariant(variantId) {
  return SERVITOR_REFLASH_CATALOG.find(v => v.id === variantId) || null;
}

export function listServitorVariants(base = "") {
  if (!base) return [...SERVITOR_REFLASH_CATALOG];
  return SERVITOR_REFLASH_CATALOG.filter(v => v.base === base);
}

/**
 * Чистый расчёт патча перепрошивки / применения шаблона к актёру сервитора/механизма.
 * Возвращает { ok, variant, update, newTraits, newTalents, newWeapons, rarityNote } без мутации.
 */
export function computeServitorReflashPlan(actor, variantId) {
  const v = getServitorVariant(variantId);
  if (!v) return { ok: false, error: `Шаблон '${variantId}' не найден.` };

  const sys = actor?.system || {};
  const chars = sys.characteristics || {};
  const update = {};

  if (v.setChars) {
    for (const [k, val] of Object.entries(v.setChars)) {
      update[`system.characteristics.${k}.base`] = Number(val);
    }
  }
  if (v.addChars) {
    for (const [k, delta] of Object.entries(v.addChars)) {
      const cur = Number(update[`system.characteristics.${k}.base`] ?? chars[k]?.base) || 0;
      update[`system.characteristics.${k}.base`] = cur + Number(delta);
    }
  }
  if (v.setWounds != null) {
    update["system.wounds.max"] = Number(v.setWounds);
    update["system.wounds.value"] = Number(v.setWounds);
  }
  if (v.setSize != null) {
    update["system.size"] = Number(v.setSize);
  }
  if (v.addSkills) {
    for (const [sk, rank] of Object.entries(v.addSkills)) {
      update[`system.skills.${sk}.rank`] = rank;
    }
  }

  const escHtml = (s) => String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  const noteLine = `<p><b>Шаблон / Перепрошивка (${escHtml(v.name)}):</b> ${escHtml(v.notes)}</p>`;
  const curNotes = String(sys.notes || "");
  if (!curNotes.includes(v.name)) {
    update["system.notes"] = `${curNotes}${curNotes ? "\n" : ""}${noteLine}`;
  }

  const rarityNote = v.raritySet != null
    ? `R = ${v.raritySet}`
    : (v.rarityDelta ? `Редкость ${v.rarityDelta > 0 ? "+" : ""}${v.rarityDelta}` : "Без изменения редкости");

  return {
    ok: true,
    book: MECHANICUM_BOOK_KEY,
    source: MECHANICUM_SOURCE,
    variant: v,
    update,
    setMachine: v.setMachine ?? null,
    addAp: v.addAp ?? 0,
    newTraits: [...(v.addTraits || [])],
    newTalents: [...(v.addTalents || [])],
    newWeapons: [...(v.addWeapons || [])],
    rarityNote
  };
}
