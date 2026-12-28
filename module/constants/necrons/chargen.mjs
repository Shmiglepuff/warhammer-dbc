// module/constants/necrons/chargen.mjs
// Мастер создания персонажа Некрона — строго по «Liber Aeternum» (Гл. I–II, стр. 10–38).
// 4 независимых слоя (6 шагов): Раса (+Отголосок Времени Плоти) → Субраса (0/500/800/1000 XP)
// → 1 из 9 Базовых Архетипов (со Ступенью II) → 1 из 15 Династий/Путей → Протокол + Криптек → ОС и XP.
import {
  NECRON_SRC,
  NECRON_DYNASTIES,
  NECRON_COMMAND_PROTOCOLS,
  NECRON_DEGRADATION_QUIRKS,
  getDynasty,
  getShellGrade,
} from "./core.mjs";

export function isNecronRace(raceKey) {
  return /necron|некрон/i.test(String(raceKey || ""));
}

/** 5 Принципов Триархии (опциональная замена Склонностям / Покровительству Богов, стр. 14). */
export const NECRON_TRIARCH_PRINCIPLES = [
  { id: "war", name: "Война", coreGod: "Кхорн", stats: ["WS", "S"], hostile: "Власть (Слаанеш: A, F)", dynasties: "Новок, Майнарх, Мятежник M42" },
  { id: "power", name: "Власть", coreGod: "Слаанеш", stats: ["F", "A"], hostile: "Война (Кхорн: WS, S)", dynasties: "Саутех, Нефрех, Нигилах (двор), Изгнанник" },
  { id: "endurance", name: "Стойкость", coreGod: "Нургл", stats: ["T", "W"], hostile: "Познание (Тзинч: I, P)", dynasties: "Итакас, Нигилах (оборона), Тхокт" },
  { id: "knowledge", name: "Познание", coreGod: "Тзинч", stats: ["I", "W (таланты BS/P)"], hostile: "Стойкость (Нургл: T)", dynasties: "Огдобих, Орускар, Мефрит, Магистрах" },
  { id: "eternity", name: "Вечность", coreGod: "Неделимый", stats: ["Равновесие"], hostile: "Нет враждебных", dynasties: "Сарехан, Орден Триархии" },
];

/** 7 Дисциплин Криптекологии (для стартового выбора Ученика Криптека — 2 Общих + 4 Конклавных CR 1). */
export const NECRON_CRYPTEK_DISCIPLINES = [
  { id: "technomancy", name: "I. Техномантия", en: "Technomancy", desc: "Живой металл, реанимация, энтропия брони, Каноптеки и подчинение машин." },
  { id: "chronomancy", name: "II. Хрономантия", en: "Chronomancy", desc: "Хронометрический щит, вероятность, стазис, ускорение темпа и криминалистика времени." },
  { id: "plasmancy", name: "III. Плазмантия", en: "Plasmancy", desc: "Цепные дуги, солнечные лучи, термодинамика, крио-откачка и Школа Сераса." },
  { id: "psychomancy", name: "IV. Психомантия", en: "Psychomancy", desc: "Сенсорные иллюзии, хирургия памяти, ужас, допрос и машинная энграммантия." },
  { id: "geomancy", name: "V. Геомантия и Алхимантия", en: "Geomancy & Alchemancy", desc: "Тектоника, трансмутация, гравитация, фазовый сдвиг, астрометрия и врата." },
  { id: "noctilith", name: "VI. Инженерия Ноктилита (M42)", en: "Noctilith Engineering", desc: "Межконклавная программа Парии: штиль Имматериума, экзорцизм, подавление псайкеров и реверс полярности (требует Мандат Парии)." },
];

/**
 * 3 Опциональные Субрасы — Аномалии Оболочки (стр. 19–20).
 * Покупаются из стартового XP; совместимы с ЛЮБЫМ из 9 базовых архетипов.
 * Династия Майнарх даёт скидку −250 XP на проклятые субрасы!
 */
export const NECRON_SUBRACES = [
  {
    id: "standard",
    name: "Стандартная Антропоморфная Оболочка",
    en: "Standard Shell",
    xpCost: 0,
    cursed: false,
    stats: {},
    woundsBonus: 0,
    skills: [],
    talents: [],
    traits: [],
    gear: [],
    curse: null,
    summary: "Классический некродермисный корпус без аномалий перековки (0 XP).",
  },
  {
    id: "destroyer_cultist",
    name: "Культист-Уничтожитель",
    en: "Destroyer Cultist",
    xpCost: 1000,
    cursed: true,
    curse: { key: "destroyer", value: 15, label: "15 Помрачения Уничтожителя" },
    chassisChoices: [
      {
        id: "lokhust",
        name: "Грави-платформа Локуста",
        stats: { bs: 5, fel: -10 },
        woundsBonus: 0,
        traits: ["Hoverer (8)", "Встроенная стабилизированная станина (стрельба из Тяжёлого оружия на ходу без штрафа)"],
      },
      {
        id: "skorpekh",
        name: "Рама Скорпеха / Офидиана",
        stats: { ws: 5, s: 3, fel: -10 },
        woundsBonus: 2,
        traits: ["Unnatural Strength (+1)", "+2 м к базовой скорости", "Иммунитет к Опрокидыванию"],
      },
    ],
    stats: { bs: 5, fel: -10 }, // дефолт Локуст, пересчитывается по chassisChoice
    skills: ["Intimidate +10"],
    talents: ["Hatred (Органическая жизнь)"],
    traits: [
      "Уравнение Вымирания: нанеся непоглощённый урон органике, фиксирует её биосигнатуру до конца боя — все последующие атаки по целям того же вида в 10 м получают +1 Pen за ранение/убийство вида в сцене (макс. +4 Pen) и отключают органическую регенерацию и стиммы цели на 1 Раунд.",
      "Изгой Культа: −15 к дипломатии с благородными династиями; запрет мирных дипломатических проверок и переговоров.",
    ],
    gear: [],
    summary: "1 000 XP (750 XP Майнарх) · 15 Помрачения · Выбор рамы Локуста (+5 BS, Hoverer 8) или Скорпеха/Офидиана (+5 WS, +3 S, +2 Ран, Unn S +1) · «Уравнение Вымирания».",
  },
  {
    id: "flayer_cursed",
    name: "Поражённый Голодом",
    en: "Flayer-Cursed",
    xpCost: 800,
    cursed: true,
    curse: { key: "flayer", value: 15, label: "15 Вируса Свежевателя" },
    stats: { ws: 5, ag: 3, fel: -8 },
    woundsBonus: 0,
    skills: ["Stealth +10 или Dodge +10"],
    talents: ["Подавитель Голода / Hunger Dampener"],
    traits: [
      "Fear (1) против органики",
      "Разлом Костяного Королевства: 1/сцену за Полудействие (повтор за 1 ОВ или +5 Вируса) выходит из любой тени в A.b×4 м с +15 WS на 1-ю атаку. За каждые 25 Вируса Когти получают +1 Pen (макс. +3). Убийство живого в ближнем бою лечит 1d5 Ран и даёт рывок 4 м без СА, но требует тест I +0 (провал: +1d5 Вируса).",
    ],
    gear: ["Когти Свежевателя (встроенные выдвижные — не мешают держать оружие архетипа)"],
    summary: "800 XP (550 XP Майнарх) · 15 Вируса Свежевателя · +5 WS, +3 A, −8 F · Когти Свежевателя, Fear (1), «Разлом Костяного Королевства».",
  },
  {
    id: "wakeful_sentinel",
    name: "Неусыпный Страж",
    en: "Wakeful Sentinel",
    xpCost: 500,
    cursed: false,
    curse: { key: "degradation", value: 15, irreducible: true, label: "15 неснимаемой Деградации Энграммы (Шрам Эонов) + 1 Причуда" },
    stats: { int: 5, per: 3, fel: -5 },
    woundsBonus: 0,
    skills: ["Common Lore (Imperium) +0", "Forbidden Lore (Xenos: 1 раса на выбор) +10", "Linguistics (High Gothic) +0", "Linguistics (2 чужих языка) +0"],
    talents: ["Peer (Триархия или Наблюдатели)"],
    traits: [
      "Свидетель Шестидесяти Миллионов Лет: снижает Отчуждение Машины до −10; +1 Успех на опознание тактики, языков и технологий молодых рас. 1/сцену Свободным действием: А) Опыт Эпох (бесплатный переброс провала) ИЛИ Б) Древний Расчёт (до конца сцены +10 WS/BS, игнор лёгкого укрытия и −10 Dodge/Parry против выбранного врага молодой расы).",
      "Шрам Эонов: стартовые 15 Деградации неснимаемы Ритуалом Самоконтроля (порог 20 наступает через +5 новой Деградации).",
    ],
    gear: ["1 трофейный предмет молодой расы до R2"],
    summary: "500 XP · 15 Шрама Эонов + 1 Причуда · +5 I, +3 P, −5 F · «Свидетель 60 млн лет», трофей ≤R2.",
  },
];

/** 1d20 Отголоски Времени Плоти (опциональная таблица, заменяет Стремления Корбука, стр. 15). */
export const NECRON_ECHOES_OF_FLESH = [
  { id: "none", roll: 0, name: "Без отголоска (базовые характеристики)", stats: {}, skills: [], desc: "Пропустить таблицу ради чистых базовых характеристик.", note: "Пропустить таблицу ради чистых базовых характеристик." },
  { id: "echo_1", roll: 1, name: "1. Полководец Династии", stats: { ws: 3, fel: -3 }, altStat: ["ws", "bs"], skills: ["Command +0"], desc: "+3 WS или BS, −3 F, Command +0.", note: "Память о маршах Войны в Небесах." },
  { id: "echo_2", roll: 2, name: "2. Придворный Интриган", stats: { fel: 3, s: -3 }, skills: ["Deceive +0 или Charm +0"], desc: "+3 F, −3 S, Deceive +0 или Charm +0.", note: "Привычка искать яд в каждой чаше." },
  { id: "echo_3", roll: 3, name: "3. Магистр-Звездочёт", stats: { int: 3, s: -3 }, skills: ["Scholastic Lore (Astromancy) +0"], desc: "+3 I, −3 S, Scholastic Lore (Astromancy) +0.", note: "Читает древние звёздные карты." },
  { id: "echo_4", roll: 4, name: "4. Зодчий Гробниц", stats: { t: 3, ag: -3 }, skills: ["Trade (Necrodermis) +0"], desc: "+3 T, −3 A, Trade (Necrodermis) +0.", note: "Чувствует геометрию крипт и стен." },
  { id: "echo_5", roll: 5, name: "5. Судья Триархии", stats: { int: 3, fel: -3 }, skills: ["Intimidate +0"], desc: "+3 I, −3 F, Intimidate +0, +5 против Дисфорака.", note: "+5 против Дисфорака; холодная строгость закона." },
  { id: "echo_6", roll: 6, name: "6. Царский Гвардеец", stats: { s: 3, int: -3 }, skills: ["Parry +0"], desc: "+3 S, −3 I, Parry +0.", note: "Рефлексы телохранителя сильнее миллионов лет стазиса." },
  { id: "echo_7", roll: 7, name: "7. Охотник Смертных Зверей", stats: { per: 3, fel: -3 }, skills: ["Stealth +0 или Survival +0"], desc: "+3 P, −3 F, Stealth +0 или Survival +0.", note: "Терпение ночного хищника." },
  { id: "echo_8", roll: 8, name: "8. Хранитель Хроник", stats: { int: 3, ws: -3 }, skills: ["Commerce +0 или Scholastic Lore (Legends) +0"], desc: "+3 I, −3 WS, Commerce +0 или Scholastic Lore (Legends) +0.", note: "Страсть к древним архивам." },
  { id: "echo_9", roll: 9, name: "9. Опальный Изгнанник", stats: { ag: 3, inf: -3 }, skills: ["Dodge +0", "Linguistics (1 чужой язык) +0"], desc: "+3 A, −3 Inf, Dodge +0 и +1 язык чужаков.", note: "Привычка полагаться лишь на себя." },
  { id: "echo_10", roll: 10, name: "10. Навигатор Медленных Ковчегов", stats: { per: 3, s: -3 }, skills: ["Navigation (Stellar) +0"], desc: "+3 P, −3 S, Navigation (Stellar) +0.", note: "Вёл факельные корабли Некронтир сквозь вечную тьму." },
  { id: "echo_11", roll: 11, name: "11. Хранитель Солнечных Садов", stats: { fel: 3, t: -3 }, skills: ["Scrutiny +0"], desc: "+3 F, −3 T, Scrutiny +0.", note: "Помнит последний цветущий оазис под ядовитым солнцем родного мира." },
  { id: "echo_12", roll: 12, name: "12. Смотритель Биопечей", stats: { t: 3, fel: -3 }, skills: ["Tech-Use +0 или Intimidate +0"], desc: "+3 T, −3 F, Tech-Use +0 или Intimidate +0.", note: "Видел, как его родной город входил в изумрудный огонь." },
  { id: "echo_13", roll: 13, name: "13. Мастер Погребальных Масок", stats: { int: 3, ag: -3 }, skills: ["Trade (Armourer) +0"], desc: "+3 I, −3 A, Trade (Armourer) +0.", note: "Ваял золотые лики для усыпальниц умирающих Фаэронов." },
  { id: "echo_14", roll: 14, name: "14. Инженер Дольменных Врат", stats: { int: 3, fel: -3 }, skills: ["Forbidden Lore (Warp) +0 или Security +0"], desc: "+3 I, −3 F, Forbidden Lore (Warp) +0 или Security +0.", note: "Вскрывал чужие тропы Паутины." },
  { id: "echo_15", roll: 15, name: "15. Командир Боевых Колесниц", stats: { ag: 3, t: -3 }, skills: ["Operate (Surface или Aeronautica) +0"], desc: "+3 A, −3 T, Operate (Surface или Aeronautica) +0.", note: "Лихой ас Войн Отделения." },
  { id: "echo_16", roll: 16, name: "16. Дуэлянт Кодекса", stats: { ws: 3, bs: -3 }, skills: ["Common Lore (Triarch Code) +0"], desc: "+3 WS, −3 BS, Common Lore (Triarch Code) +0.", note: "Решал династические споры честной сталью." },
  { id: "echo_17", roll: 17, name: "17. Кузнец Звёздных Орудий", stats: { bs: 3, fel: -3 }, skills: ["Trade (Weaponsmith) +0"], desc: "+3 BS, −3 F, Trade (Weaponsmith) +0.", note: "Настраивал первые прототипы гаусс-оружия." },
  { id: "echo_18", roll: 18, name: "18. Посланник Войн Отделения", stats: { fel: 3, ws: -3 }, skills: ["Inquiry +0 или Linguistics (1 чужой язык) +0"], desc: "+3 F, −3 WS, Inquiry +0 или Linguistics (1 чужой язык) +0.", note: "Выкупал мир для обречённых домов." },
  { id: "echo_19", roll: 19, name: "19. Надсмотрщик Склепов", stats: { t: 3, ag: -3 }, skills: ["Awareness +0"], desc: "+3 T, −3 A, Awareness +0.", note: "Охранял родовые мавзолеи ещё до того, как в них легли сами Некроны." },
  { id: "echo_20", roll: 20, name: "20. Сбой Биопереноса", stats: { int: 3 }, skills: ["Любой навык +0"], degradation: 10, desc: "+3 к любой хар-ке (кроме W/Inf), +1 навык на выбор; старт с +10 Деградации Энграммы и 1 Причудой.", note: "+3 к любой хар-ке (кроме W/Inf), +1 навык на выбор; старт с +10 Деградации Энграммы и 1 Причудой." },
];

// Совместимость со старыми именами экспортов
export const NECRON_PRE_BIO_PASTS = NECRON_ECHOES_OF_FLESH;
export const NECRON_ASPIRATIONS = NECRON_TRIARCH_PRINCIPLES;
export const NECRON_CHARGEN_DYNASTIES = NECRON_DYNASTIES;
export const NECRON_QUIRKS = NECRON_DEGRADATION_QUIRKS;

/** 20 безобидных ролевых привычек Бессмертного (Liber Aeternum, стр. 17, без штрафов). */
export const NECRON_BENIGN_QUIRKS = [
  { id: "quirk_1",  roll: 1,  name: "Фантомный Вдох", desc: "Перед важной фразой непроизвольно расширяет рёберные пластины и издаёт тихий шипящий «вдох» через вокс-решётку." },
  { id: "quirk_2",  roll: 2,  name: "Преклонение перед Счётом Веков", desc: "Постоянно путает масштабы смертных: обещает «вернуться через мгновение» (имея в виду три года) и искренне удивляется, что знакомый человек постарел." },
  { id: "quirk_3",  roll: 3,  name: "Пословицы Времени Плоти", desc: "Использует телесные идиомы мёртвой эпохи («печень ноет от твоей глупости», «выпью за твою кончину»), не замечая иронии." },
  { id: "quirk_4",  roll: 4,  name: "Любимец-Скарабей", desc: "Обращается к одному конкретному Каноптеку по имени давно умершей охотничьей гончей Некронтир и сердится, если его называют «машиной»." },
  { id: "quirk_5",  roll: 5,  name: "Педантичный Полировщик", desc: "После каждой схватки первым делом стирает с панциря чужую кровь и прах, считая нечищеный некродермис признаком варварства." },
  { id: "quirk_6",  roll: 6,  name: "Ценитель Древних Пьес", desc: "Цитирует десятилетние исторические драмы Войны в Небесах (вроде «Войны при Кантаре») и оценивает вражеских командиров как неудачных актёров." },
  { id: "quirk_7",  roll: 7,  name: "Коллекционер Безделушек Смертных", desc: "Тайком собирает абсурдные мелочи молодых рас — механические часы, игральные кости, гвардейские кружки — «для изучения примитивной культуры»." },
  { id: "quirk_8",  roll: 8,  name: "Боязнь Неровных Полов", desc: "Убеждён, что трещины в камне и кривая кладка Империума оскорбляют глаз зодчего, и демонстративно обходит покосившиеся плиты." },
  { id: "quirk_9",  roll: 9,  name: "Задержка Перевода", desc: "Перед ответом на Готике выдерживает ледяную трёхсекундную паузу, демонстративно подбирая слова «достойные высокого слога»." },
  { id: "quirk_10", roll: 10, name: "Ритуал Бессмысленной Трапезы", desc: "На переговорах ставит перед собой кубок с лучшим вином хозяина, оценивает аромат сенсорами и ни разу к нему не прикасается." },
  { id: "quirk_11", roll: 11, name: "Безукоризненная Осанка", desc: "Никогда не садится в присутствии смертных, чтобы не «опускаться на уровень короткоживущих»." },
  { id: "quirk_12", roll: 12, name: "Хронист Чужих Титулов", desc: "Запоминает полные звания и родословные вражеских офицеров и перед выстрелом торжественно зачитывает их приговор." },
  { id: "quirk_13", roll: 13, name: "Нелюбовь к Бессмысленному Шуму", desc: "Раздражается от человеческого дыхания, кашля и скрипа сапог, называя это «акустическим мусором биологии»." },
  { id: "quirk_14", roll: 14, name: "Немой Диалог с Подразумом", desc: "Посреди разговора замирает на пару секунд, споря внутри себя с архивным Подразумом, после чего отвечает с неожиданной переменой интонации." },
  { id: "quirk_15", roll: 15, name: "Презрение к Пороху и Маслу", desc: "С брезгливым любопытством осматривает болтеры и цепи Астартес, сравнивая их с каменными топорами." },
  { id: "quirk_16", roll: 16, name: "Точный Отсчёт Долгов", desc: "Ведёт в памяти гроссбух малейших одолжений и оскорблений — вплоть до того, кто первым не уступил дорогу в коридоре два года назад." },
  { id: "quirk_17", roll: 17, name: "Странная Сентиментальность к Звёздам", desc: "В редкие минуты покоя подолгу смотрит на ночное небо планеты, сверяя, какие созвездия успели погаснуть за время Великого Сна." },
  { id: "quirk_18", roll: 18, name: "Профессиональная Вежливость к Равным", desc: "Беспощаден к солдатам, но искренне кланяется достойному дуэлянту или мудрому вражескому генералу перед началом боя." },
  { id: "quirk_19", roll: 19, name: "Привычка Щёлкать Суставами", desc: "В минуты скуки или злости ритмично сжимает фаланги пальцев с сухим металлическим щелчком." },
  { id: "quirk_20", roll: 20, name: "Тайная Тоска по Плоти", desc: "Бережёт засушенный цветок, обломок янтаря или запись ветра мёртвой планеты — но уничтожит любого, кто узнает об этой слабости." },
];

/** 9 Базовых Архетипов Некронов со Ступенями Пробуждения Касты (стр. 21–27). */
export const NECRON_ARCHETYPES = [
  {
    id: "royal_warden",
    name: "Царский Страж",
    en: "Royal Warden",
    role: "Полевой кастелян фаланг",
    startInf: 23,
    woundsBase: 15,
    shellId: "awakened",
    stats: { bs: 5, fel: 3 },
    statChoice: ["fel", "int"],
    aptitudes: ["Ballistic Skill", "Intelligence", "Fellowship", "Social", "Offence", "Tech"],
    skills: [
      "Command +10", "Awareness +10", "Scholastic Lore (Tactica Necrontyr) +10", "Tech-Use +10", "Scrutiny +0",
      "Dodge +0 или Parry +0", "Intimidate +0 или Charm +0", "Commerce +0 или Navigation (Surface) +0",
    ],
    talents: [
      "Air of Authority",
      "Combat Formation или Хранитель Протоколов / Protocol Archivist",
      "Deadeye Shot или Синхронный Залп / Synchronised Volley",
      "Quick Draw или Marksman",
      "Combat Master или Архив Полей Сражений / Battlefield Archive",
    ],
    gear: [
      "Пробуждённый Каркас (R0)",
      "Гаусс-бластер (Good.Q) или Тесла-карабин (Good.Q)",
      "Церемониальный Клинок или Гиперфазовый Кинжал",
      "2 Мода Оружия или Покрытия Оболочки до R2",
      "Резонатор Ноосферы или Матрица Династического Шифра",
    ],
    extraProtocols: 1,
    traitName: "Адаптивные Суб-Протоколы Фаланги",
    traitTier1:
      "Начинает с 2 Командными Протоколами; 1/сцену меняет Протокол Свободно; Командование по Некросфере на 30 м (40 м с Резонатором). " +
      "Полевые Директивы (1/Раунд, Полудействие Command +0, до F.b союзников): А) Тактический Отход (выход из ближнего боя без СА и стрельба в этот же ход); Б) Прицельный Вектор (1-я атака игнор лёгкого укрытия, −10 Dodge, переброс 1 куба урона).",
    traitTier2:
      "Ступень II (Inf 40+ или 6 000 XP) — Сдвоенный Ретранслятор: удерживает 2 разных Протокола на двух группах ИЛИ 1/сцену накладывает Директиву I второго Протокола поверх основного на один отряд в 15 м на 1 Раунд.",
    img: "systems/warhammer-dbc/assets/chargen-art/archetypes/arch-necRoyalWarden.webp",
  },
  {
    id: "cryptek_apprentice",
    name: "Ученик Криптека",
    en: "Cryptek Apprentice",
    role: "Адепт Некросферы (CR 1 → CR 3 без Элиты)",
    startInf: 22,
    woundsBase: 14,
    shellId: "awakened",
    isCryptek: true,
    startCR: 1,
    stats: { int: 5, per: 3 },
    statChoice: ["per", "ag"],
    aptitudes: ["Intelligence", "Perception", "Tech", "Knowledge", "Fieldcraft", "Defence"],
    skills: [
      "Tech-Use +10", "Scholastic Lore (Cryptek Arts) +10", "Logic +10", "Common Lore (Necrons) +10",
      "Trade (Technomat) +10 или Trade (Necrodermis) +10",
      "Awareness +10 или Scrutiny +10",
      "Commerce +0 или Security +0",
      "Forbidden Lore (Archeotech) +0 или Forbidden Lore (Warp) +0 или Trade (Engineer) +0",
    ],
    talents: [
      "Резервуар Узлов / Nodal Reservoir",
      "Бессмертное Терпение / Eternal Patience или Weapon-Tech",
      "Архитектор Глифов / Glyph Architect или Квантовый Кузнец / Quantum Forger",
      "Infused Knowledge или Foresight",
      "Paranoia или Ноосферный Взломщик / Noospheric Splicer",
    ],
    gear: [
      "Пробуждённый Каркас (R0)",
      "Полевой Посох-Фокус (R2, +5 Криптекология) или (Лучемёт Частиц / Гаусс-бластер + Конклавный Узел-Фокус R2)",
      "2 Мода Оружия или Покрытия Оболочки до R2",
      "Спектрометр Фазового Остатка или Ноосферный Заслон или Каноптековая Микрокузница",
    ],
    traitName: "Полевой Вычислитель Некросферы",
    traitTier1:
      "Старт с CR 1 (2 Общих + 4 Конклавных техночуда CR 1), открытое возвышение без Элиты до CR 3 (Unn I +2, 3 Процесса, Кузня Каноптеков, Школа Сераса). " +
      "Режимы Расчёта (1/Раунд, Полудействие Logic +0): А) Перераспределение Контура (сужает Перегрузку до 99–00 / переброс провала CR 1–3 / 1/сцену +1d5 Зарядов); Б) Квантовая Модуляция (след. чудо CR 1–3 [1–4 в Высшем Конклаве]: +50% дальности, +1 Blast или игнор 4 AP укрытия).",
    traitTier2:
      "Ступень II (Inf 40+ / 6 000 XP / CR 2+): перед операцией бесплатно синтезирует 1 Конклавный Расходник (Гл. VII) и учит силы 1 смежной дисциплины (CR 1, а на CR 3 — и CR 2) без множителя ×1.5 XP.",
    img: "systems/warhammer-dbc/assets/chargen-art/archetypes/arch-necCryptekApprentice.webp",
  },
  {
    id: "lychguard",
    name: "Страж Лич-Гвардии",
    en: "Lychguard",
    role: "Клятвенный мечник и щитоносец",
    startInf: 22,
    woundsBase: 18,
    shellId: "reinforced",
    stats: { ws: 5, s: 3 },
    statChoice: ["s", "t"],
    aptitudes: ["Weapon Skill", "Strength", "Toughness", "Defence", "Offence", "Finesse"],
    skills: [
      "Parry +10", "Athletics +10", "Awareness +10", "Common Lore (Triarch Code) +10",
      "Intimidate +10 или Scrutiny +10", "Dodge +0 или Parry +20", "Command +0 или Tech-Use +10",
    ],
    talents: [
      "Counter Attack или Swift Attack",
      "Iron Jaw или True Grit",
      "Bulging Biceps или Bodyguard",
      "Step Aside или Гиперфазное Рассечение / Hyperphase Severance",
      "Усиленный Некродермис / Reinforced Necrodermis или Неумолимая Поступь / Relentless March",
    ],
    gear: [
      "Усиленный Корпус (R2, Machine 7, 6 слотов, +4 Ран уже учтены)",
      "Церемониальный Клинок (Good.Q) + Полевой Дисперсионный Щит (R2, 1–45) или Гвардейская Глефа (R2)",
      "2 Мода Оружия или Покрытия Оболочки до R2",
      "Матрица Инерционного Равновесия или Реактивная Сетка Некродермиса",
    ],
    traitName: "Двойная Клятва Гвардии",
    traitTier1:
      "Стойки Гвардии (Свободно в начале хода): А) Стойка Фазового Заслона (1/Раунд Реакция — забирает ½ урона по союзнику в 3 м на себя; отражает выстрелы Щитом по WS +0 вместо BS +0); " +
      "Б) Стойка Казни (1/Раунд Свободно после удара в ближнем бою или успешного Parry — контратака WS +10, +1 СУ либо круговой удар WS +0 по 2 врагам в 2 м).",
    traitTier2:
      "Ступень II (Inf 40+ или 6 000 XP): Опорный Импульс корпуса срабатывает без траты Реакции; +1 доп. Реакция/Раунд (только на Parry или Фазовый Заслон; при Варгарде вместо дубля даёт +10 Parry и Опорному Импульсу).",
    img: "systems/warhammer-dbc/assets/chargen-art/archetypes/arch-necLychguard.webp",
  },
  {
    id: "deathmark",
    name: "Смертоуказатель",
    en: "Deathmark",
    role: "Охотник Темницы Эонов",
    startInf: 20,
    woundsBase: 15,
    shellId: "awakened",
    stats: { bs: 5, per: 3 },
    statChoice: ["per", "ag"],
    aptitudes: ["Ballistic Skill", "Agility", "Perception", "Finesse", "Fieldcraft", "Tech"],
    skills: [
      "Stealth +10", "Awareness +10", "Dodge +10", "Scrutiny +10", "Tech-Use +10",
      "Acrobatics +10 или Athletics +10", "Survival +10 или Security +10", "Stealth +20 или Scrutiny +20",
    ],
    talents: [
      "Deadeye Shot", "Marksman",
      "Sharpshooter или Crack Shot",
      "Catfall или Ложный Стазис / Feigned Stasis",
      "Синхронизация Оптики / Ocular Synchronisation или Фазовое Уклонение / Phase-Sidestep",
    ],
    gear: [
      "Пробуждённый Каркас (R0)",
      "Полевой Синаптический Карабин (R2)",
      "Гиперфазовый Кинжал",
      "2 Мода Оружия или Покрытия Оболочки до R2",
      "Оптическая Рефракционная Завеса или Регулятор Тепловой Сигнатуры",
    ],
    traitName: "Охота из Темницы Эонов",
    traitTier1:
      "Темница Эонов (Полное действие, Stealth +0, 1/сцену бесплатно, повтор 1 ОВ): уходит в карман гиперпространства до I.b раундов (невидим и неуязвим) и ставит Синаптическое Клеймо (50 м, 1 цель). " +
      "Режимы: А) Перехват и Казнь (выход Реакцией на действие/телепорт цели в 40 м: 1-й выстрел до конца её действия, +15 BS, игнор 4 AP укрытия, −15 Dodge); Б) Охотничье Наведение (+10 BS и игнор Stealth/Голополей союзникам по цели до конца раунда).",
    traitTier2:
      "Ступень II (Inf 40+ или 6 000 XP): держит до 2 Клейм одновременно и при выходе (BS 50+) стреляет по обоим, ИЛИ 1/сцену после убийства помеченной цели Реакцией возвращается в Карман.",
    img: "systems/warhammer-dbc/assets/chargen-art/archetypes/arch-necDeathmark.webp",
  },
  {
    id: "immortal_veteran",
    name: "Ветеран Бессмертных",
    en: "Immortal Veteran",
    role: "Штурмовая стена Гаусса и Теслы",
    startInf: 21,
    woundsBase: 17,
    shellId: "reinforced",
    stats: { bs: 5, t: 3 },
    statChoice: ["t", "s"],
    aptitudes: ["Ballistic Skill", "Toughness", "Strength", "Offence", "Defence", "Tech"],
    skills: [
      "Awareness +10", "Athletics +10", "Common Lore (War) +10", "Tech-Use +10",
      "Intimidate +10 или Command +0", "Dodge +0 или Parry +0", "Trade (Armourer) +0 или Trade (Weaponsmith) +0",
    ],
    talents: [
      "Marksman", "Синхронный Залп / Synchronised Volley",
      "Hip Shooting или Covering Fire",
      "Bulging Biceps или True Grit",
      "Гаусс-Перегрузка / Gauss Overcharge или Дуговая Решётка / Arcing Lattice или Mighty Shot",
    ],
    gear: [
      "Усиленный Корпус (R2, Machine 7, 6 слотов, +4 Ран уже учтены)",
      "Гаусс-бластер (R2) или Тесла-карабин (R2) или Гаусс-жнец (R1, Good.Q)",
      "Штык из Некродермиса",
      "2 Мода Оружия или Покрытия Оболочки до R2",
      "Узел Гауссовой Диссипации или Матрица Инерционного Равновесия",
    ],
    traitName: "Доктрина Бессмертной Фаланги",
    traitTier1:
      "Калибр Войны в Небесах: стреляя из Гаусса/Теслы без Бега и Натиска, бросает +1 куб урона и отбрасывает худший (при Tearing — переброс 1 и 2 и +1 урон). " +
      "Режимы Огня (1/Раунд, Свободно): А) Сектор Подавления (Караул 15×4 м, Реакция-выстрел S: Гаусс снимает 2 AP с укрытия, Тесла даёт Подавление −15); Б) Штурмовой Шаг (Полудвижение + очередь без штрафа и +10 Реанимации в 6 м от союзников).",
    traitTier2:
      "Ступень II (Inf 40+ или 6 000 XP): 1/сцену Каскадный Залп — на 1 ход игнорирует укрытие до 6 AP, удваивает снятие AP Гауссом (в капе) ИЛИ снижает порог Arc Теслы на −1 (мин. 5+, +1 дуга).",
    img: "systems/warhammer-dbc/assets/chargen-art/archetypes/arch-necImmortal.webp",
  },
  {
    id: "triarch_praetorian",
    name: "Преторианец Триархии",
    en: "Triarch Praetorian",
    role: "Крылатый арбитр Кодекса",
    startInf: 24,
    woundsBase: 17,
    shellId: "reinforced",
    stats: { ws: 5, ag: 3 },
    statChoice: ["ag", "per"],
    aptitudes: ["Weapon Skill", "Agility", "Perception", "Finesse", "Social", "Knowledge"],
    skills: [
      "Acrobatics +10", "Common Lore (Triarch Code) +10", "Awareness +10", "Scrutiny +10",
      "Parry +10 или Dodge +10", "Intimidate +10 или Command +10",
      "Acrobatics +20 или Common Lore (Triarch Code) +20", "Charm +0 или Navigation (Surface) +0",
    ],
    talents: [
      "Catfall", "Combat Master",
      "Swift Attack или Two Weapon Wielder (Melee)",
      "Step Aside или Air of Authority",
      "Власть Триархии / Triarch Authority или Гиперфазное Рассечение / Hyperphase Severance",
    ],
    extraTraits: ["Flyer (8) (встроенный антиграв-привод)"],
    gear: [
      "Усиленный Корпус (R2, Machine 7, 6 слотов, +4 Ран уже учтены)",
      "Жезл Приговора (R2) или (Церемониальный Клинок Good.Q + Излучатель Частиц R2)",
      "2 Мода Оружия или Покрытия Оболочки до R2",
      "Привод Инверсии Вектора или Матрица Династического Шифра",
    ],
    traitName: "Приговор Неусыпных",
    traitTier1:
      "Мандат Ордена (+10 Command/Intimidate/Scrutiny среди всех Некронов). 1/сцену Полудействием выносит Приговор Кодекса 1 врагу до конца боя. " +
      "Режимы: А) Пикирование Судьи (атака с полёта режет силовое поле цели на −20; 1-е попадание в раунде требует T −10 или потеря Реакций); Б) Дуэль Арбитра (игнор тесноты, +1 СУ на WS/Parry по цели, 1/Раунд после Parry — импульс в упор BS +0, только Dodge −10).",
    traitTier2:
      "Ступень II (Inf 40+ или 6 000 XP): антиграв → Flyer (10); устранение цели Приговора даёт 2-й Приговор в сцене; 1/сцену Полудействием гасит вражеский Кодекс или Командное Присутствие в 20 м на 1 Раунд.",
    img: "systems/warhammer-dbc/assets/chargen-art/archetypes/arch-necPraetorian.webp",
  },
  {
    id: "canoptek_overseer",
    name: "Надзиратель Каноптеков",
    en: "Canoptek Overseer",
    role: "Повелитель роёв и подземных кузниц (4 ОК без CR)",
    startInf: 21,
    woundsBase: 15,
    shellId: "awakened",
    stats: { int: 5, t: 3 },
    statChoice: ["t", "per"],
    aptitudes: ["Intelligence", "Toughness", "Perception", "Tech", "Defence", "Fieldcraft"],
    skills: [
      "Tech-Use +10", "Trade (Necrodermis) +10", "Awareness +10", "Logic +10",
      "Trade (Technomat) +10 или Trade (Engineer) +10", "Security +10 или Scrutiny +10",
      "Commerce +0 или Trade (Necrodermis) +20", "Operate (Surface) +0 или Operate (Aeronautica) +0",
    ],
    talents: [
      "Повелитель Каноптеков / Canoptek Handler",
      "Квантовый Кузнец / Quantum Forger или Safety Precautions",
      "Weapon-Tech или Ноосферный Взломщик / Noospheric Splicer",
      "Hard Target или Квантовый Экран / Quantum Baffle",
      "Infused Knowledge или Сброс Реактора / Reactor Shunt",
    ],
    gear: [
      "Пробуждённый Каркас (R0)",
      "Лучемёт Частиц (R2) или Гаусс-расщепитель (Good.Q)",
      "2 Мода Оружия или Покрытия Оболочки до R2",
      "Каноптековая Микрокузница или Гнездо Скарабея-Разведчика",
      "Стартовый отряд (2 ОК): 2 Роя Скарабеев ИЛИ Криптораб + Скарабеи/Плазмоцит ИЛИ Плазмоцит + Скарабеи",
      "4 Единицы Живого Металла (ЖМ)",
    ],
    startingLm: 4,
    traitName: "Симфония Ноосферного Роя",
    traitTier1:
      "Контроль Каноптеков в 30 м Свободно, зрение через их оптику, Командование через Tech-Use (I) (I.b×2, Риск 3). Прямой доступ к Кузне Каноптеков (Гл. VII) БЕЗ CR до шасси CR 2 и лимита 4 ОК. " +
      "Инженерные Директивы (1/Раунд, Полудействие Tech-Use +0): 1) Фазовый Экран (−15 BS по союзнику в 3 м от конструкта); 2) Деконструкция (Corrosive (3) и 1 ЖМ 1/сцену); 3) Узловая Пересборка (снять 1 Крит Некрону или +2d5 Ран конструкту).",
    traitTier2:
      "Ступень II (Inf 40+ / 6 000 XP, Tech-Use +20): открывает шасси CR 3 в Кузне Каноптеков (Призрак, Ползун, Акантрит) и 1/Раунд загружает одну Инженерную Директиву сразу двум конструктам за 1 Полудействие.",
    img: "systems/warhammer-dbc/assets/chargen-art/archetypes/arch-necCanoptekOverseer.webp",
  },
  {
    id: "court_envoy",
    name: "Придворный Эмиссар",
    en: "Court Envoy",
    role: "Шпион, дипломат и охотник за реликвиями",
    startInf: 22,
    woundsBase: 14,
    shellId: "awakened",
    stats: { fel: 5, int: 3 },
    statChoice: ["int", "ag"],
    aptitudes: ["Fellowship", "Intelligence", "Agility", "Social", "Finesse", "Knowledge"],
    skills: [
      "Deceive +10", "Commerce +10", "Charm +10", "Inquiry +10", "Linguistics (High Gothic + 2 чужих языка) +0",
      "Stealth +10 или Sleight of Hand +10", "Scrutiny +10 или Security +10",
      "Scholastic Lore (Legends) +10 или Trade (Linguist) +10", "Deceive +20 или Commerce +20",
    ],
    talents: [
      "Peer (2 не-некронские фракции)", "Оценка Эпох / Epoch Appraisal",
      "Mimic или Polyglot", "Cover Up или Маска Вежливости / Facade of Courtesy", "Quick Draw или Тонкий Интриган / Subtle Schemer",
    ],
    gear: [
      "Пробуждённый Каркас (R0)",
      "Голоматричный Покров Посла (R2: маскировка, обнаружение −10)",
      "Излучатель Частиц или Гаусс-Пистолет или Гаусс-расщепитель",
      "Гиперфазовый Кинжал",
      "2 Мода Оружия или Покрытия Оболочки до R2",
      "Тессерактовое Хранилище или Гнездо Скарабея-Разведчика",
      "1 трофей чужих рас до R2",
    ],
    traitName: "Маска Тысячи Дворов",
    traitTier1:
      "Игнорирует Отчуждение Машины, снижает редкость не-некронских артефактов на −1 R, осваивает чужое оружие за 1 ч (Tech-Use +0). " +
      "Два Режима: А) Язык Древних Интриг (1/сцену меняет десятки/единицы на Deceive/Commerce с живыми; за 1 ОВ провал → 1 Успех); Б) Удар из-под Маски (1/сцену атака из голомаскировки / Тессеракт-хранилища / трофеем: +15 WS/BS, +1d5 урона, без Dodge).",
    traitTier2:
      "Ступень II (Inf 40+ или 6 000 XP): Покров калибруется до полного R3 (−20 обнаружение); встроенные микро-маячки на I.b NPC (+15 на социалку и Scrutiny против помеченных целей).",
    img: "systems/warhammer-dbc/assets/chargen-art/archetypes/arch-necExile.webp",
  },
  {
    id: "nomarch",
    name: "Некоронованный Номарх",
    en: "Nomarch",
    role: "Конструктор младшей знати (Парламент Подразумов)",
    startInf: 20,
    woundsBase: 15,
    shellId: "awakened",
    stats: { ws: 5, int: 3 }, // конструктор: +5 и +3 к любым двум (кроме W и Inf)
    customStats: true,
    aptitudes: ["Offence", "Defence", "Finesse", "Fieldcraft", "Knowledge", "Social"],
    skills: [
      "Dodge +0", "Parry +0", "Scrutiny +0", "2 любых Lore +10",
      "Athletics +10 или Acrobatics +10", "Command +10 или Charm +10 или Deceive +10",
      "Tech-Use +10 или Operate +10 или Stealth +10 или Security +10",
    ],
    talents: [
      "Конструктор: 4 любых таланта Тира 1 + 1 талант Тира 2 (кроме Псайкер и CR 1+; без Тира 3 на старте)",
    ],
    gear: [
      "Пробуждённый Каркас (R0; апгрейд до Усиленного Корпуса за 1 ОС)",
      "1 любое некронское оружие ≤R2 + 1 вторичное оружие R1 (Good.Q)",
      "2 Мода Оружия или Покрытия Оболочки до R2",
      "1 любой Гробничный Узел Тира I (Гл. VI)",
    ],
    traitName: "Парламент Подразумов и Несломленный Императив",
    traitTier1:
      "Два Мнемонических Подразума (выбор 2 из 5: Стратегический, Аналитический, Протокольный, Боевой, Архивный). " +
      "Несломленный Императив: Путь А «Предначертанный Титул» (−500 XP на 1 выбранную Элиту, кап −750 XP с Династией, БЕЗ Ступени II) ИЛИ Путь Б «Властелин Себя» (открывает Ступень II).",
    traitTier2:
      "Ступень II (только Путь Б, Inf 40+ или 6 000 XP): пробуждает 3-й Мнемонический Подразум из списка.",
    img: "systems/warhammer-dbc/assets/chargen-art/archetypes/arch-necFlayedNoble.webp",
  },
];

/** Базовое определение расы Некрон для Мастера Создания (Liber Aeternum, стр. 10–11). */
export const NECRON_RACE_DEF = {
  id: "necron",
  name: "Пробуждённый Некрон",
  label: "Некрон",
  en: "Awakened Necron",
  source: NECRON_SRC,
  subraces: [],
  pointBuy: 107,
  bonusPoints: 107,
  bonusRolls: 2,
  shiftCount: 1,
  charShift: 1,
  startingXp: 3000,
  infCap: 60,
  size: 0,
  baseStats: { ws: 30, bs: 30, s: 30, t: 35, ag: 25, int: 30, per: 30, wp: 20, fel: 25, inf: 20 },
  chars: { ws: 30, bs: 30, s: 30, t: 35, ag: 25, int: 30, per: 30, wp: 20, fel: 25, inf: 20 },
  skills: [
    "Awareness +0",
    "Common Lore (Necrons) +0",
    "Common Lore (Necron Dynasties) +0",
    "Common Lore (War) +0",
    "Linguistics (Necrontyr Glyphs) +10",
    "Linguistics (Low Gothic) +0",
    "Logic +0",
    "Tech-Use +0",
  ],
  racialSkills: [
    "Awareness +0",
    "Common Lore (Necrons) +0",
    "Common Lore (Necron Dynasties) +0",
    "Common Lore (War) +0",
    "Linguistics (Necrontyr Glyphs) +10",
    "Linguistics (Low Gothic) +0",
    "Logic +0",
    "Tech-Use +0",
  ],
  racialTalents: [
    "Ambidextrous",
    "Exotic Weapon Training (Necron)",
    "Heightened Senses (Sight, Hearing)",
    "Technical Knock",
    "Unarmed Warrior",
    "Cold Hearted или Total Recall или Ритуал Самоконтроля / Ritual of Restraint",
  ],
  racialTraits: [
    "Machine (6)",
    "Unnatural Strength (3)",
    "Unnatural Toughness (4)",
    "Dark Sight",
    "From Beyond",
    "Живой Металл / Living Metal",
    "Протоколы Реанимации / Reanimation Protocols",
    "Бездушная Оболочка (Пустой Сосуд) / Soulless Shell",
    "Квантовое Экранирование / Quantum Shielding",
    "Отчуждение Машины / Machine Estrangement",
  ],
  gear: [],
  talents: ["Necron Weapon Training / Оружейная Тренировка Некронов"],
  traits: [
    { name: "Machine (6) / Машина (6)", hasRating: true, rating: 6, description: "Живой некродермис: броня 6 AP (не складывается с обычной бронёй), иммунитет к ядам, болезням, удушью, вакууму и Страху." },
    { name: "Unnatural Toughness (+4) / Сверхъестественная Стойкость (+4)", hasRating: true, rating: 4, description: "+4 к Бонусу Стойкости." },
    { name: "Dark Sight / Тёмное Зрение", description: "Видит в темноте без штрафов." },
    { name: "From Beyond / Из-за Грани", description: "Иммунитет к Страху, Подавлению, Безумию и психоэффектам воздействия на разум." },
    { name: "Живой Металл / Living Metal", description: "Автоматически восстанавливает 1d5 Ран в начале хода (кап +4 доп. от Протокола; блокируется Melta/Corrosive/Distortion/Крит 5+/Haywire 5+)." },
    { name: "Протоколы Реанимации / Reanimation Protocols", description: "Тест T +10 (повтор −10) для восстания с 1d5+СУ Ранами; при разрушении — Аварийное Фазирование." },
    { name: "Бездушная Оболочка (Пустой Сосуд) / Soulless Shell", description: "Нет души для Варпа; иммунитет к Порче и Warp Weapon, уязвимость к Дисфораку." },
    { name: "Квантовое Экранирование / Quantum Shielding", description: "Сдвиг таблицы Haywire на −2 (или −3 в старших оболочках)." },
    { name: "Отчуждение Машины / Machine Estrangement", description: "−20 к социальным тестам (кроме Intimidate) среди органических рас." }
  ],
  archetypes: NECRON_ARCHETYPES.map((a) => a.name),
  desc: "Бессмертные владыки и воины древних Гробничных Миров в телах из живого некродермиса (Liber Aeternum). Не знают ни Порчи, ни милости Богов Хаоса.",
};

const ARCH_KEY_BY_ID = Object.freeze({
  royal_warden: "necRoyalWarden",
  cryptek: "necCryptekApprentice",
  lychguard: "necLychguard",
  deathmark: "necDeathmark",
  immortal: "necImmortal",
  praetorian: "necPraetorian",
  canoptek_overseer: "necCanoptekOverseer",
  envoy: "necExile",
  court_envoy: "necExile",
  nomarch: "necFlayedNoble",
});

export const NECRON_ARCHETYPES_MAP = Object.freeze(
  Object.fromEntries(
    NECRON_ARCHETYPES.map((a) => {
      const key = ARCH_KEY_BY_ID[a.id] || `nec_${a.id}`;
      const charBonus = {};
      for (const [ck, cv] of Object.entries(a.stats || {})) charBonus[ck] = cv;
      const traitText = [a.traitTier1, a.traitTier2].filter(Boolean).join("\n");
      return [key, {
        id: a.id,
        key,
        name: a.name,
        en: a.en,
        race: "necron",
        group: a.isCryptek ? "Наука и Конструкты" : (/royal|lych|praetorian|nomarch/i.test(a.id) ? "Знать и Гвардия" : "Специалисты и Разведка"),
        wounds: `${a.woundsBase || 15}+1d5`,
        woundsBase: a.woundsBase || 15,
        infBase: a.startInf || 20,
        startInf: a.startInf || 20,
        shellId: a.shellId || "awakened",
        isCryptek: Boolean(a.isCryptek),
        cryptekRank: a.startCR || (a.isCryptek ? 1 : 0),
        charBonus,
        recommendedAptitudes: (a.aptitudes || []).map((x) => String(x).toLowerCase()),
        aptitudes: a.aptitudes || [],
        skills: (a.skills || []).join(", "),
        talents: (a.talents || []).join(", "),
        gear: (a.gear || []).join(", "),
        trait: a.traitName ? { name: a.traitName, benefit: traitText, description: traitText } : null,
        extraTraits: a.extraTraits || [],
        casteStep: a.casteStep || null,
        img: a.img,
        desc: String(a.role || "").trim(),
        source: NECRON_SRC,
        book: "necrons",
      }];
    })
  )
);

/** Бонус стартового Inf по шкале Космодесанта в зависимости от стартового XP (стр. 11). */
export function necronTierInfBonus(startingXp = 3000) {
  const xp = Number(startingXp || 3000);
  if (xp >= 25000) return 60;
  if (xp >= 20000) return 50;
  if (xp >= 15000) return 40;
  if (xp >= 12000) return 30;
  if (xp >= 9000) return 20;
  if (xp >= 6000) return 10;
  return 0;
}

/**
 * Суммирует все 4 слоя создания Некрона (Раса + Отголосок + Субраса + Архетип + Династия)
 * в единый бандл характеристик, ран, XP-затрат, склонностей, навыков, талантов и снаряжения.
 */
export function computeNecronOriginBundle(state = {}, opts = {}) {
  const dynastyId = state.dynasty || state.necronDynasty || "sautekh";
  const dynasty = getDynasty(dynastyId) || NECRON_DYNASTIES[0];
  const archId = state.archetypeId || opts?.arch?.id || "royal_warden";
  const arch = NECRON_ARCHETYPES.find((a) => a.id === archId) || NECRON_ARCHETYPES[0];
  const subraceId = state.subraceId || state.necronSubrace || "standard";
  const subrace = NECRON_SUBRACES.find((s) => s.id === subraceId) || NECRON_SUBRACES[0];
  const echoId = state.echoId || state.necronEcho || "none";
  const echo = NECRON_ECHOES_OF_FLESH.find((e) => e.id === echoId) || NECRON_ECHOES_OF_FLESH[0];
  const principleId = state.principleId || state.necronPrinciple || dynasty.principle || "eternity";
  const principle = NECRON_TRIARCH_PRINCIPLES.find((p) => p.id === principleId) || NECRON_TRIARCH_PRINCIPLES[4];
  const discId = state.cryptekDiscipline || state.necronDiscipline || "technomancy";
  const discipline = NECRON_CRYPTEK_DISCIPLINES.find((d) => d.id === discId) || NECRON_CRYPTEK_DISCIPLINES[0];
  const quirkId = state.quirkId || state.necronQuirk || "";
  const quirk = NECRON_BENIGN_QUIRKS.find((q) => q.id === quirkId) || null;
  const shell = getShellGrade(arch.shellId || "awakened");

  const originMods = { ws: 0, bs: 0, s: 0, t: 0, ag: 0, int: 0, per: 0, wp: 0, fel: 0, inf: 0 };
  const addTo = (dst, src) => {
    if (!src) return;
    for (const [k, v] of Object.entries(src)) {
      if (k in dst) dst[k] += Number(v || 0);
    }
  };

  // Слой 1: Отголосок Времени Плоти
  addTo(originMods, echo.stats);

  // Слой 2: Субраса (с учётом выбора шасси Культиста-Уничтожителя)
  let subraceChassis = null;
  const chassisId = state.destroyerChassis || state.necronDestroyerChassis;
  if (subrace.id === "destroyer_cultist") {
    subraceChassis = (subrace.chassisChoices || []).find((c) => c.id === chassisId) || subrace.chassisChoices[0];
    addTo(originMods, subraceChassis.stats);
  } else {
    addTo(originMods, subrace.stats);
  }

  // Слой 4: Династия / Путь
  addTo(originMods, dynasty.stats);

  // Полная сумма всех 4 слоёв (+ Архетип)
  const mods = { ...originMods };
  addTo(mods, arch.stats);

  // Стартовый Inf (с капом 60) и Очки Снаряжения (= Inf.b)
  const tierInf = necronTierInfBonus(state.startingXp || 3000);
  const startInf = Math.min(NECRON_RACE_DEF.infCap, Math.max(10, (arch.startInf || 20) + (state.pointBuyMode ? 2 : 0) + mods.inf + tierInf));
  const equipmentPoints = Math.floor(startInf / 10);

  // Стоимость субрасы в XP (Майнарх: −250 XP на проклятые субрасы)
  const subraceXpCost = Math.max(0, (subrace.xpCost || 0) - (subrace.cursed && dynasty.subraceDiscountXp ? dynasty.subraceDiscountXp : 0));

  // Раны: база архетипа (+4 уже учтены в тяжёлых архетипах) + бонусы субрасы/династии
  const woundsBase = (arch.woundsBase || 15)
    + Number(subraceChassis?.woundsBonus ?? subrace.woundsBonus ?? 0)
    + (dynasty.id === "ithakas" ? 2 : 0);

  // Склонности (2 от Династии + 6 от Архетипа + General)
  const aptitudes = [...new Set(["General", ...(dynasty.aptitudes || []), ...(arch.aptitudes || [])])];

  // Стартовые Протоколы (1 базовый +1 Царский Страж +1 Саутех; любимый протокол династии)
  const protocolCount = 1 + (arch.extraProtocols || 0) + (dynasty.id === "sautekh" ? 1 : 0);
  const protocols = [...new Set([state.protocolId || state.necronProtocol, dynasty.favoriteProtocol]
    .filter(id=>NECRON_COMMAND_PROTOCOLS.some(p=>p.id===id)))].slice(0,protocolCount);
  for (const p of NECRON_COMMAND_PROTOCOLS) {
    if (protocols.length >= protocolCount) break;
    if (!protocols.includes(p.id)) protocols.push(p.id);
  }

  const originSkills = [...(echo.skills || []), ...(subrace.skills || []), ...(dynasty.skills || [])];
  const originTalents = [...(subrace.talents || []), ...(dynasty.talents || [])];
  const originTraits = [
    ...(subraceChassis?.traits || []),
    ...(subrace.traits || []),
    ...(echo.id !== "none" && (echo.note || echo.desc) ? [`Отголосок Времени Плоти (${echo.name}): ${echo.note || echo.desc}`] : []),
    `Кодекс «${dynasty.codeName}»: ${dynasty.code}`,
    ...(quirk ? [`Причуда Энграммы (${quirk.name}): ${quirk.desc}`] : []),
  ];

  // Навыки, таланты, черты, снаряжение (полный бандл)
  const skills = [...NECRON_RACE_DEF.racialSkills, ...originSkills, ...(arch.skills || [])];
  const talents = [...NECRON_RACE_DEF.racialTalents, ...originTalents, ...(arch.talents || [])];
  const traits = [
    ...NECRON_RACE_DEF.racialTraits.map((tr) => tr === "Machine (6)" ? `Machine (${shell.machine})` : tr),
    ...originTraits,
    ...(arch.extraTraits || []),
    `${arch.traitName}: ${arch.traitTier1}`,
  ];
  const gear = [
    ...(subrace.gear || []),
    ...(arch.gear || []),
    ...(dynasty.startingBonus ? [`Бонус Династии (${dynasty.name}): ${dynasty.startingBonus}`] : []),
  ];

  // Стартовые проклятия
  const curses = { flayer: 0, destroyer: 0, degradation: Number(echo.degradation || 0) };
  if (subrace.curse) curses[subrace.curse.key] = (curses[subrace.curse.key] || 0) + subrace.curse.value;
  if (dynasty.id === "maynarkh") {
    const mk = state.necronMaynarkhCurse === "flayer" ? "flayer" : "destroyer";
    curses[mk] = Math.max(curses[mk], 10);
  }

  return {
    dynasty,
    archetype: arch,
    subrace,
    subraceChassis,
    echo,
    principle,
    discipline,
    quirk,
    shell,
    statMods: mods,
    charMods: originMods,
    infMod: originMods.inf,
    startInf,
    equipmentPoints,
    subraceXpCost,
    woundsBase,
    woundsFormula: `${woundsBase} + 1d5`,
    aptitudes,
    protocols,
    protocolCount,
    isCryptek: Boolean(arch.isCryptek),
    startCR: arch.startCR || 0,
    cryptekDiscipline: arch.isCryptek ? discipline.id : null,
    pariahMandate: Boolean(dynasty.pariahMandate),
    startingLm: (arch.startingLm || 0) + (dynasty.id === "ogdobekh" ? 4 : 0),
    curses,
    startCurses: curses,
    skills,
    talents,
    traits,
    originSkills,
    originTalents,
    originTraits,
    gear,
  };
}
