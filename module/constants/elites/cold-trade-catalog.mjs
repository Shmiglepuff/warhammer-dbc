// module/constants/elites/cold-trade-catalog.mjs
// Закрытый Реестр Холодной Торговли (71 уникальный лот контрабанды в 5 разделах) + Арсенал, моды и выдаваемое снаряжение
// + ступени Сети Поставщиков (0–5), расчёт эффективной Редкости и генерация реальных Foundry Item.
// Чистый модуль констант без зависимостей от module/automation/*.

const ICO_LIVING = "systems/warhammer-dbc/assets/rogue-trader/cargo/cargo-living.webp";
const ICO_TECH   = "systems/warhammer-dbc/assets/rogue-trader/cargo/cargo-tech.webp";
const ICO_XENO   = "systems/warhammer-dbc/assets/rogue-trader/cargo/cargo-xeno.webp";
const ICO_RELIC  = "systems/warhammer-dbc/assets/rogue-trader/cargo/cargo-relic.webp";
const ICO_SCROLL = "systems/warhammer-dbc/assets/rogue-trader/cargo/cargo-scroll.webp";
const ICO_PISTOL = "systems/warhammer-dbc/assets/rogue-trader/hud-icons/wpn-pistol.webp";
const ICO_KNIFE  = "systems/warhammer-dbc/assets/rogue-trader/hud-icons/wpn-knife.webp";
const ICO_KLEPPA = "systems/warhammer-dbc/assets/bestiary/portraits/beast_kleppa.webp";

export const COLD_TRADE_PROFILES = Object.freeze({
  trapper:    { key: "trapper",    label: "Зверолов",   short: "Зверолов",   icon: "fa-solid fa-paw" },
  chirurgeon: { key: "chirurgeon", label: "Хирургеон",  short: "Хирургеон",  icon: "fa-solid fa-syringe" },
  informant:  { key: "informant",  label: "Информатор", short: "Информатор", icon: "fa-solid fa-eye" },
  smuggler:   { key: "smuggler",   label: "Курьер",     short: "Курьер",     icon: "fa-solid fa-box-open" }
});

export const COLD_TRADE_CATEGORIES = Object.freeze([
  { key: "fauna",     roman: "I",   label: "Экзотическая Фауна",          short: "Фауна",     profileLabel: "Зверолов",              icon: "fa-solid fa-paw" },
  { key: "biotech",   roman: "II",  label: "Запретный Биотех и Бионика",  short: "Биотех",    profileLabel: "Хирургеон",             icon: "fa-solid fa-dna" },
  { key: "rejuvenat", roman: "III", label: "Омоложение и Ксено-Химия",    short: "Омоложение",profileLabel: "Хирургеон / Информатор",icon: "fa-solid fa-flask" },
  { key: "curios",    roman: "IV",  label: "Светские Диковинки и Арсенал",short: "Диковинки", profileLabel: "Информатор / Курьер",   icon: "fa-solid fa-gem" },
  { key: "services",  roman: "V",   label: "Теневые Услуги и Доступ",     short: "Услуги",    profileLabel: "Информатор / Курьер",   icon: "fa-solid fa-scroll" }
]);

export const COLD_TRADE_NETWORK_TIERS = Object.freeze([
  { level: 0, title: "Чужак",      perk: "Новое место; Запретный Каталог даёт лишь +10; Проводка +20." },
  { level: 1, title: "Ниточки",    perk: "Открыт −1 R (R 1–R 3 → до R 0) по профилю; база Cover Up." },
  { level: 2, title: "Канал",      perk: "Тихая Проводка без теста; 1/сцена Запрос по Сети (+10); Аукцион." },
  { level: 3, title: "Сеть",       perk: "Открыт Тайный Контракт (R 4); 1/сессия +1 Успех на профильной сделке." },
  { level: 4, title: "Узел Рынка", perk: "Доставка и встречи ×2 быстрее; 1/сессия убежище, пропуск или досье без теста." },
  { level: 5, title: "Монополия",  perk: "1/сессия Особый Заказ: 1 Услуга → 0 ЛИБО образец ≤ R 2 на сцену." }
]);

export const COLD_TRADE_CATALOG = Object.freeze([
  // ══════════════════ I. ЭКЗОТИЧЕСКАЯ ФАУНА (22) ═════════════════════════
  {
    id: "ct-kroot-hound-alpha",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Круутова Гончая-Альфа",
    en: "Kroot Hound Alpha",
    rarity: 1,
    minNetwork: 1,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Элитный охотничий пёс с фронтира; дёшево берётся у вольных трапперов и дорого уходит в псарни знати.",
    mechanics: "+20 Tracking по крови, быстрая атака (Unnatural Speed), легко дрессируется через «Хозяина Зверинца».",
    nuance: "Если кормить её мясом мутантов или ксеносов, за недели меняется хитин и окрас."
  },
  {
    id: "ct-spire-gyrinx",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Пепельный Гринкс-Альбинос",
    en: "Spire Gyrinx",
    rarity: 3,
    minNetwork: 2,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Редчайший статусный «дар» для дома знати или псайкера Инквизиции. Крупный рысеподобный ксено-хищник с мягким пси-эмпатическим полем.",
    mechanics: "Привязываясь к владельцу, даёт +10 Awareness и +10 W против Страха/телепатии в 10 м; псайкеру даёт +5 к Фокусировке Силы при концентрации (не складывается с бонусами других фамильяров).",
    nuance: "Псайкеры и пуритане сразу ощущают нечеловеческий пси-отклик зверя."
  },
  {
    id: "ct-razorwing-flock",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Стая Бритвокрылов Комморры",
    en: "Razorwing Flock",
    rarity: 2,
    minNetwork: 1,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "3–5 хищных ксено-птиц с бритвенным оперением для вольеров и засад в тесных залах.",
    mechanics: "Режущие атаки со свойством Tearing, накладывают −10 на стрельбу и концентрацию в радиусе 4 м от стаи.",
    nuance: "Вне звукоизолированной клетки крик стаи выдаёт контрабанду за два отсека."
  },
  {
    id: "ct-bark-viper-mimic",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Кровавый Лозохват Катачана",
    en: "Bark-Viper Mimic",
    rarity: 2,
    minNetwork: 1,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Ядовитая рептилия-мимик для оранжерей шпиля и «несчастных случаев» по заказу.",
    mechanics: "+20 Stealth среди растений; раз в неделю при тесте Survival−10 или Medicae−10 (провал = укус!) можно сцедить 1 дозу нейротоксина (выдыхается за 48 ч без стазиса; тест T−10 → 1d5 урона T и Ошеломление на 1 раунд, 1d5 раундов при 3+ Провалах).",
    nuance: "При повреждении террариума мгновенно уходит в вентиляцию корабля или дворца."
  },
  {
    id: "ct-juvenile-ambull",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Туннельный Амбулл-Сеголеток",
    en: "Juvenile Ambull",
    rarity: 2,
    minNetwork: 2,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Главный лот гладиаторских ям шпилей. Бронированный молодой хищник-землерой.",
    mechanics: "Природная броня 4–5, клешни с Pen 3; способен прорывать грунт и тонкие переборки (по мере роста до взрослой особи укрепляет панцирь и пробивает феррокрит).",
    nuance: "Без усиленной стальной клетки и жаростойкого рациона прогрызает палубу трюма."
  },
  {
    id: "ct-webway-khymera",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Кхимера Разлома",
    en: "Webway Khymera",
    rarity: 3,
    minNetwork: 2,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Гончая-кошмар из разломов Паутины для закрытых арен и личной охраны.",
    mechanics: "Fear (1), фазовое мерцание (игнорирует лёгкие преграды, защита от обычного урона), идеальна против псайкеров и ассасинов.",
    nuance: "Требует ксено-ошейника подавления; без него зверь непредсказуем и агрессивен."
  },
  {
    id: "ct-devil-hatchling",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Личинка Катачанского Дьявола",
    en: "Devil Hatchling",
    rarity: 3,
    minNetwork: 3,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Полуметровая хищная многоножка в крио-стазисе — мечта коллекционера-магната.",
    mechanics: "Природная броня 5 (держит обычные пули без Pen), кислотный укус (Pen 3, Toxic 1); за год без крио-стазиса вырастает до размера Hulking/Massive.",
    nuance: "Разморозка в пути без стазис-генератора — гарантированное ЧП масштаба палубы."
  },
  {
    id: "ct-shaa-dom-ur-ghul",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Ур-Гул Бездны Шайш",
    en: "Shaa-Dom Ur-Ghul",
    rarity: 4,
    minNetwork: 3,
    requiresSecretContract: true,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Легендарный слепой следопыт-альбинос из катакомб Комморры (Тайный Контракт).",
    mechanics: "Абсолютное обоняние (Unnatural P, игнорирует тьму и голополя), Frenzy, Regeneration, яростный ближний бой.",
    nuance: "Чувствует страх за сотни метров; потеря контроля в улье оборачивается резнёй."
  },
  {
    id: "ct-necromunda-phyrr-cat",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Фиррская Кошка Верхних Шпилей",
    en: "Phyrr Cat",
    rarity: 2,
    minNetwork: 1,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Грациозный шестилапый хищник с переливающейся шерстью — престижный телохранитель знатных дам и глав картелей.",
    mechanics: "Бесшумный шаг (+20 Stealth), когти с Toxic (1) и молниеносная реакция (+10 к Инициативе, предупреждает засады).",
    nuance: "Реагирует агрессией на любые аугметические сервоприводы громче шёпота."
  },
  {
    id: "ct-juvenile-carnodon",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Карнодон-Подросток (Саблезубый Зверь)",
    en: "Juvenile Carnodon",
    rarity: 3,
    minNetwork: 2,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Могучий хищник миров смерти, чья шкура выдерживает осколки, а рывок сметает гладиаторов в тяжёлой броне.",
    mechanics: "Brutal Charge (+3 к урону с разбега), Natural Armour 4, клыки с Tearing и Pen 3; за 1 Услугу выставляется фаворитом ямы.",
    nuance: "Запах крови в радиусе 20 м требует теста Survival−10, чтобы удержать зверя на поводке."
  },
  {
    id: "ct-aeldari-faolchu-falcon",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Хрустальный Сокол Фаолчу",
    en: "Aeldari Faolchú Raptor",
    rarity: 3,
    minNetwork: 3,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Охотничья птица девичьих миров с оперением цвета лунного серебра — живой разведчик для открытых балконов шпиля и охотничьих угодий.",
    mechanics: "Дальность обзора до 2 км (+20 Awareness), бесшумный полёт, пикирующая атака с Blinding (ослепляет цель на 1 раунд).",
    nuance: "Отказывается подчиняться носителям высокой Порчи (> 25) и чахнет без живого неба."
  },
  {
    id: "ct-lacrimole-hydra",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Болотная Гидра-Мимик (Особь Смертомира)",
    en: "Swamp Mire-Hydra",
    rarity: 4,
    minNetwork: 4,
    requiresSecretContract: true,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Редчайший регенерирующий хищник с четырьмя хватательными стеблями — венец подпольной арены или «страж» тайного хранилища (Тайный Контракт).",
    mechanics: "Regeneration (2, тест T+0 каждый раунд), Multiple Arms (до 3 атак за раунд), кислотная желчь (Corrosive 1, Pen 4); выживает даже при потере половины массы (уязвима к огню).",
    nuance: "Отрубленные отростки остаются живыми 1d5 часов — без огнемёта или крио-камеры расползается по отсеку."
  },
  {
    id: "ct-lop-eared-kleppa",
    cat: "fauna",
    profiles: ["trapper", "informant"],
    name: "Вислоухая Клёппа",
    en: "Lop-Eared Kleppa",
    rarity: 2,
    minNetwork: 1,
    itemType: "gear",
    img: ICO_KLEPPA,
    bestiaryId: "wild:kleppa",
    weight: 3,
    use: "Очаровательный бархатный ксено-питомец Простора Коронус с четырьмя янтарными глазами, длинными висячими ушами и биолюминесцентными усиками — не-психический живой камертон Завесы для кают Вольных Торговцев и салонов шпиля.",
    mechanics: "Камертон Завесы и Варп-Прорывов (без Пси-рейтинга): детектирует колебания Завесы (+1..+2 → +10 Psyniscience/Awareness), Пси-феномены и Варп-Прорывы (+3..+4 → +15 Psyniscience/Awareness, +10 W против первого Страха от прорыва; +5 → указывает направление и оттенок Бога Хаоса, +5 к Чувству/Навигации в Варпе). Чует обычные яды у стола в 3 м (Awareness+10 против ксено-ядов); в свете +5 Charm со знатью (без стекинга с бонусами архетипа) и мини-тайник в ошейнике (+10 Sleight of Hand). Профиль: wild:kleppa (авто-оповещение в Foundry).",
    nuance: "Обожает блестящие безделушки, восковые печати и мелкие ключи — без присмотра стаскивает их под подушку, а при резком Разрыве Завесы в панике забирается хозяину за пазуху.",
    statblock: {
      role: "Ксено-питомец и камертон Завесы (Угроза 1)",
      ws: 28, bs: 5, s: 16, t: 22, ag: 48, int: 26, per: 52, wp: 36, fel: 44, inf: 12,
      wounds: 8,
      size: -2,
      sizeLabel: "Маленький (−2; врагам −20 к попаданию)",
      spd: "4 / 8 / 12 / 24 м",
      armour: "0 (бархатный мех)",
      skills: "Awareness +10, Psyniscience +10, Stealth +10, Dodge +0, Acrobatics +0, Charm +0, Scrutiny +0",
      traits: "Size (−2), Dark Sight, Quadruped, Unnatural Senses (20 м)",
      talents: "Hard Target, Step Aside, Catfall",
      attack: "Коготки и Укус: 1d5+1 R, Pen 0, Razor Sharp (2+ Успеха: вырвать мелкий предмет или отвлечь врага −10)",
      abilities: [
        "Камертон Завесы и Варп-Прорывов: безошибочно детектирует колебания Завесы, Пси-феномены, ритуалы и Варп-Прорывы (без Пси-рейтинга и риска Порчи). Завеса +1..+2: сине-фиолетовая рябь усиков (+10 Psyniscience/Awareness); +3..+4: искры угрозы Варп-Прорыва (+15 Psyniscience/Awareness, +10 W против первого Страха от прорыва, нельзя застать врасплох); +5: ослепительно-белая тревога, направление очага и оттенок Бога Хаоса (+5 к Чувству/Навигации в Варпе). В Foundry автоматически присылает оповещение при сдвиге Завесы и Варп-Прорывах.",
        "Усики-Детектор Ядов и Каюты: в 3 м (за столом/рядом с кубком) тускнеют при обычных ядах (Awareness+10 против ксено-ядов); хозяин не застигается врасплох во сне в каюте.",
        "Любимица Салонов Шпиля: +5 к Charm в светской беседе со знатью и коллекционерами (без стекинга с бонусами архетипа); в ошейнике или под подушкой прячется предмет размером до перстня/чипа (+10 Sleight of Hand).",
        "Юркий Зверёк-Клептоман: стаскивает блестящие мелочи, печати и ключи в гнездо."
      ]
    }
  },
  {
    id: "ct-sumpkroc",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Болотный Сампкрок",
    en: "Sumpkroc",
    rarity: 1,
    minNetwork: 1,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Бронированный рептилоид-амфибия из сточных морей подульев и топких фронтирных миров — дёшево скупается у охотников стоков и ценится хозяевами бойцовых ям.",
    mechanics: "Natural Armour 4, амфибия (+20 Stealth в мутной воде), челюсти с Tearing и хваткой (Snare 1 — удерживает жертву в воде или в углу арены).",
    nuance: "Без регулярной влажной ванны и сырого мяса впадает в ярость и крушит переборки трюма."
  },
  {
    id: "ct-hunter-squig",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Сквиг-Ищейка (Стерилизованный)",
    en: "Hunter Squig",
    rarity: 1,
    minNetwork: 1,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Ксено-гончая грибной экосистемы окраинных секторов (проходит хим-стерилизацию у теневых трапперов) — неприхотливый следопыт для подпольных охотников и тюремщиков.",
    mechanics: "+20 Tracking по запаху пота и пороха, челюсти-капканы с Tearing и Pen 2; не боится шума выстрелов и огня.",
    nuance: "Если ранить зверя без прижигания или антиспорового спрея, в льялах корабля через месяц могут прорасти орочьи споры."
  },
  {
    id: "ct-catachan-face-eater",
    cat: "fauna",
    profiles: ["trapper", "smuggler"],
    name: "Катачанский Лицехват",
    en: "Catachan Face-Eater",
    rarity: 2,
    minNetwork: 1,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 1,
    use: "Плоский ксено-хищник миров смерти, неотличимый от сырого полотенца, бархатного платка или портьеры — идеальный «несчастный случай» в ванной или спальне врага.",
    mechanics: "+30 Stealth в интерьере; внезапный прыжок на лицо (удушье + кислотная слизь 1d5 урона/раунд, игнорирует обычную одежду; оторвать — встречный тест S−10).",
    nuance: "В тёплой каюте мгновенно расползается из плохо закрытого ларя и замирает на спинке первого попавшегося кресла."
  },
  {
    id: "ct-milliasaur",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Миллиазавр-Следопыт",
    en: "Milliasaur",
    rarity: 2,
    minNetwork: 1,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Метровая подземная ксено-многоножка с шахтных и подульевых миров — живой сторож для контрабандных туннелей, хранилищ и вентиляционных шахт.",
    mechanics: "Чувствует вибрацию шагов сквозь пол на 15 м (Unnatural Senses), легко ползает по стенам и трубам, ядовитые жвалы с Toxic (1).",
    nuance: "При ярком прожекторе или вспышке люмена мгновенно уходит в ближайшую щель и перестаёт слушаться команд."
  },
  {
    id: "ct-juvenile-krootox",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Круутокс-Подросток",
    en: "Juvenile Krootox",
    rarity: 2,
    minNetwork: 2,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Могучий тупиковый потомок эволюции круутов с Печа и восточного фронтира — тяжёлый боец закрытых арен и живой погрузчик для контрабандистов.",
    mechanics: "Size (+1), Unnatural S (3), Natural Armour 3, сокрушающий удар лапами (Concussive 1, Pen 2); при бережном уходе отличается спокойным и преданным нравом.",
    nuance: "Пожирает по полцентнера мяса в сутки, а наёмники-крууты в порту воспринимают продажу сородича в рабство как кровное оскорбление."
  },
  {
    id: "ct-exodite-drakolith",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Драколит Девичьих Миров",
    en: "Exodite Drakolith",
    rarity: 3,
    minNetwork: 2,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Стремительный пернатый раптор-гончий с миров экзодитов — жемчужина охотничьих угодий планетарных губернаторов и верховой зверь элитных ям.",
    mechanics: "Молниеносный рывок (Unnatural A 4, Preternatural Speed), гребень-сенсор улавливает тепло и биопроцессы на 20 м (+15 Awareness), когти с Razor Sharp.",
    nuance: "Экзодиты и корсары Аэльдари нередко высылают следопытов, чтобы выследить и покарать скупщика украденного выводка."
  },
  {
    id: "ct-knarloc-hatchling",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Птенец Кнарлока",
    en: "Knarloc Hatchling",
    rarity: 3,
    minNetwork: 2,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Двуногий клювастый хищник джунглей Печа и Простора Коронус — статусный охотничий зверь, способный перекусывать лёгкую панцирную броню.",
    mechanics: "Спринт на 18+ м, костоломный клюв (Tearing, Pen 4), Natural Armour 3; +10 Survival/Tracking при травле дичи или беглецов.",
    nuance: "Вырастает в трёхметрового людоеда за полтора года — без твёрдой дрессуры («Хозяин Зверинца») начинает охотиться на прислугу."
  },
  {
    id: "ct-psychneuein-chrysalis",
    cat: "fauna",
    profiles: ["trapper", "chirurgeon"],
    name: "Куколка Психнейна (В Нуль-Колбе)",
    en: "Psychneuein Chrysalis",
    rarity: 3,
    minNetwork: 3,
    itemType: "gear",
    img: ICO_XENO,
    weight: 1,
    use: "Печально известная пси-оса Просперо и руин Простора Коронус в экранированном гексаграммическом цилиндре — запретный инструмент охоты на беглых псайкеров.",
    mechanics: "Выпущенная особь безошибочно находит ближайшего псайкера в 100 м; психическое жало навязывает встречный тест W−20 (провал: паралич/оглушение на 1d5 раундов и 1d5 урона W).",
    nuance: "Инквизиция Ордо Ксенос казнит за одну лишь перевозку живых психнейнов — при разгерметизации колбы зверь откладывает личинки в мозг ближайшего псайкера."
  },
  {
    id: "ct-juvenile-barghesi",
    cat: "fauna",
    profiles: ["trapper"],
    name: "Баргеси Звёзд Грендла (Сеголеток)",
    en: "Juvenile Barghesi",
    rarity: 4,
    minNetwork: 4,
    requiresSecretContract: true,
    itemType: "gear",
    img: ICO_LIVING,
    weight: 0,
    use: "Незаконно вывезенный из-за блокады Железных Лордов детёныш одного из самых гипер-агрессивных ксено-хищников Галактики — абсолютный трофей «Тайного Контракта» (не-комморрский R 4).",
    mechanics: "Fear (2), Unnatural S (3), Unnatural T (3), Natural Armour 5, Frenzy и неудержимые когти (Pen 5, Tearing, Felling 1); в одиночку сносит гладиаторскую яму или абордажный отсек.",
    nuance: "Требует тройного крио-стазиса и нейро-подавителя; если о наличии Баргеси на борту узнают Железные Лорды или Караул Смерти, судно объявят подлежащим немедленному уничтожению."
  },

  // ══════════════════ II. ЗАПРЕТНЫЙ БИОТЕХ И КСЕНО-БИОНИКА (12) ══════════
  {
    id: "ct-chameleoline-dermis",
    cat: "biotech",
    profiles: ["chirurgeon"],
    name: "Хроматофорная Кожа",
    en: "Chameleoline Dermis",
    rarity: 2,
    minNetwork: 1,
    itemType: "implant",
    img: ICO_TECH,
    weight: 0,
    implantCategory: "xenotech",
    use: "Бесшовная пересадка подкожных пигментных пластин ксено-рептилии.",
    mechanics: "+15 Stealth в тени/толпе, смена оттенка кожи и мелких примет лица (+10 Deceive на маскировку); незаметна при обычном осмотре.",
    nuance: "На сильном холоде или от адреналина по коже идёт заметная радужная рябь."
  },
  {
    id: "ct-aeldari-photolens",
    cat: "biotech",
    profiles: ["chirurgeon"],
    name: "Хрусталик «Око Корсара»",
    en: "Aeldari Photolens",
    rarity: 2,
    minNetwork: 1,
    itemType: "implant",
    img: ICO_TECH,
    weight: 0,
    implantCategory: "xenotech",
    use: "Органический глазной имплант без грубых имперских линз — выглядит как живой глаз редкого янтарного/фиалкового цвета.",
    mechanics: "Dark Sight, +10 Awareness (зрение), считывание микро-пульса и зрачков (+10 Scrutiny).",
    nuance: "Критический провал зрительного Awareness вызывает резь и мигрень (−5 P на сцену)."
  },
  {
    id: "ct-venom-gland-nail",
    cat: "biotech",
    profiles: ["chirurgeon"],
    name: "Подкожная Железа Токсинов",
    en: "Venom-Gland & Nail",
    rarity: 2,
    minNetwork: 1,
    itemType: "implant",
    img: ICO_TECH,
    weight: 0,
    implantCategory: "xenotech",
    use: "Мини-железа в запястье с полым ногтем или иглой в перстне.",
    mechanics: "1/сцена смазать клинок, иглу или край бокала контактным токсином (T−10 → 1 Усталость и −10 к W/Scrutiny на час); ауспексы не видят металла.",
    nuance: "Критическое ранение в эту руку требует теста T+0 от прорыва капсулы в кровь."
  },
  {
    id: "ct-synth-larynx",
    cat: "biotech",
    profiles: ["chirurgeon"],
    name: "Био-Сиринкс «Шёпот Кабала»",
    en: "Synth-Larynx",
    rarity: 2,
    minNetwork: 2,
    itemType: "implant",
    img: ICO_TECH,
    weight: 0,
    implantCategory: "xenotech",
    use: "Живой голосовой модулятор, перенимающий тембр и манеру речи после 2 минут прослушивания.",
    mechanics: "+20 Deceive при имитации голоса по воксу или в темноте + инфразвуковая подача (+10 Charm/Intimidate в тишине).",
    nuance: "При сильной усталости голос на мгновение соскальзывает в неестественный шёпот."
  },
  {
    id: "ct-wraith-filament-weave",
    cat: "biotech",
    profiles: ["chirurgeon"],
    name: "Субдермальные Мио-Нити",
    en: "Wraith-Filament Weave",
    rarity: 3,
    minNetwork: 2,
    itemType: "implant",
    img: ICO_TECH,
    weight: 0,
    implantCategory: "xenotech",
    use: "Ультратонкое плетение из ксено-полимера и волокон психокости под кожей.",
    mechanics: "Даёт +5 A и +1 АБ на корпус и руки под светским костюмом (складывается с лёгкой/сетчатой бронёй до лимита 5 АБ; невидимо для досмотра и металлодетекторов).",
    nuance: "В сильной варп-зоне или рядом с псайкером нити ноют (−5 W против пси-воздействий)."
  },
  {
    id: "ct-kroot-blood-flora",
    cat: "biotech",
    profiles: ["chirurgeon"],
    name: "Метаболический Симбионт",
    en: "Kroot Blood-Flora",
    rarity: 3,
    minNetwork: 2,
    itemType: "implant",
    img: ICO_TECH,
    weight: 0,
    implantCategory: "xenotech",
    use: "Управляемая колония ксено-микроорганизмов в кровотоке.",
    mechanics: "+20 T против ядов, болезней и перепадов давления; 1/сессия снимает 2 уровня Усталости за 10 минут отдыха (переработка токсинов).",
    nuance: "Любой лабораторный анализ крови (Medicae−10) мгновенно выдаёт ксено-флору."
  },
  {
    id: "ct-stasis-heart-valve",
    cat: "biotech",
    profiles: ["chirurgeon"],
    name: "Сердце-Фантом Гемункулов",
    en: "Stasis-Heart Valve",
    rarity: 4,
    minNetwork: 3,
    requiresSecretContract: true,
    itemType: "implant",
    img: ICO_TECH,
    weight: 0,
    implantCategory: "xenotech",
    use: "Вершина запретной биохирургии Комморры (Тайный Контракт).",
    mechanics: "1/сессия погружает носителя в мнимую смерть до 1 часа (ауспекс видит труп, кровотечение и яд замирают, авто-стабилизация; в трансе нельзя действовать) + даёт +1 Unnatural T.",
    nuance: "+1d5 Порчи при установке; кожа навсегда становится прохладной на ощупь."
  },
  {
    id: "ct-jokaero-holo-cortex",
    cat: "biotech",
    profiles: ["chirurgeon"],
    name: "Мнемо-Шунт Джокаэро",
    en: "Jokaero Holo-Cortex",
    rarity: 4,
    minNetwork: 3,
    requiresSecretContract: true,
    itemType: "implant",
    img: ICO_TECH,
    weight: 0,
    implantCategory: "xenotech",
    use: "Микрокристаллический узел из дигитального артефакта Джокаэро, вживлённый в висок теневым магосом-еретехом (Тайный Контракт).",
    mechanics: "+10 к Tech-Use, Logic и Security, фотопамять на схемы/шифры; ускоряет взлом имперских когитаторов вдвое (1/сессия авто-успех на обычном когитаторе без спецшифра).",
    nuance: "Техножрецы Механикус ощущают «нечестивый ритм» устройства с расстояния 5 м."
  },
  {
    id: "ct-void-gill-membrane",
    cat: "biotech",
    profiles: ["chirurgeon"],
    name: "Мембрана Пустотного Дыхания",
    en: "Void-Gill Membrane",
    rarity: 1,
    minNetwork: 1,
    itemType: "implant",
    img: ICO_TECH,
    weight: 0,
    implantCategory: "xenotech",
    use: "Тончайшие симбиотические фильтры в трахее, маскирующие ксено-аугметику под природную выносливость.",
    mechanics: "10 минут защиты от дыма и удушливых газов, дыхание под водой на малой глубине и в затхлой/разрежённой атмосфере, +10 T против ингаляционных ядов (не спасает от вакуума).",
    nuance: "При сильном волнении на шее проступают едва заметные бледные жаберные швы."
  },
  {
    id: "ct-kroot-dermal-chitin",
    cat: "biotech",
    profiles: ["chirurgeon"],
    name: "Подкожный Хитин Круутов",
    en: "Kroot Dermal Chitin",
    rarity: 2,
    minNetwork: 2,
    itemType: "implant",
    img: ICO_TECH,
    weight: 0,
    implantCategory: "xenotech",
    use: "Гибкие роговые микро-чешуйки под дермой плеч и груди — невидимая защита дуэлянта под шёлковой сорочкой.",
    mechanics: "Природная броня 2 АБ на корпус (не складывается с обычной бронёй — идеальна под светский наряд без доспеха) + снижение урона от падений и дробящих ударов на 2.",
    nuance: "Кожа в зоне пересадки становится сухой и шершавой — тесный контакт или Medicae+0 выдаёт инородную структуру."
  },
  {
    id: "ct-empath-spirit-filament",
    cat: "biotech",
    profiles: ["chirurgeon"],
    name: "Нейро-Филамент Эмпатии",
    en: "Aeldari Spirit-Filament",
    rarity: 3,
    minNetwork: 2,
    itemType: "implant",
    img: ICO_TECH,
    weight: 0,
    implantCategory: "xenotech",
    use: "Тончайшая нить ксено-нерва вдоль сонной артерии, улавливающая эмоциональный фон и страх собеседников.",
    mechanics: "+15 Scrutiny и +10 Charm/Interrogation при личном разговоре в 3 м; мгновенно чувствует ложь с сильным пульсом.",
    nuance: "В паникующей толпе или зоне Страха накрывает сенсорная перегрузка (−10 W на 1d5 раундов)."
  },
  {
    id: "ct-flesh-weaver-matrix",
    cat: "biotech",
    profiles: ["chirurgeon"],
    name: "Матрица Плотеплетения Комморры",
    en: "Haemonculus Flesh-Weaver Matrix",
    rarity: 4,
    minNetwork: 4,
    requiresSecretContract: true,
    itemType: "implant",
    img: ICO_TECH,
    weight: 0,
    implantCategory: "xenotech",
    use: "Автономный ксено-симбионт вдоль позвоночника, сшивающий сосуды и ткани прямо во время боя (Тайный Контракт).",
    mechanics: "В конце раунда боя при тесте T+0 восстанавливает 1 Рану (не выше половины макс. Ран без медикария; не снимает криты), авто-остановка Кровотечения за 1 раунд, +10 T против калечащих критов.",
    nuance: "+1d5 Порчи при установке; после каждого заживления на теле остаётся тонкий серебристый шрам чужого узора."
  },

  // ══════════════════ III. ОМОЛОЖЕНИЕ И КСЕНО-ХИМИЯ (12) ═════════════════
  {
    id: "ct-somna-pollen",
    cat: "rejuvenat",
    profiles: ["chirurgeon", "informant"],
    name: "Пыльца Снов «Слёзы Маулока»",
    en: "Somna-Pollen",
    rarity: 1,
    minNetwork: 1,
    itemType: "drug",
    img: ICO_XENO,
    weight: 0.1,
    drugCategory: "narcotic",
    deliveryMethod: "inhalation",
    duration: "1 сцена",
    use: "Благовонный опиат-дым с диких миров для курительных комнат гедонистов.",
    mechanics: "В закрытой комнате после 5 мин дыма тест W+0 или цель становится расслабленной (+10 Charm/Inquiry в беседе без стекинга, −10 Awareness); 2+ дозы затуманивают память о последних 15 минутах.",
    nuance: "Сладковатый запах оседает на одежде на сутки (Awareness+10)."
  },
  {
    id: "ct-cold-rejuvenat",
    cat: "rejuvenat",
    profiles: ["chirurgeon", "informant"],
    name: "Курс «Роса Бледного Шпиля»",
    en: "Cold Rejuvenat",
    rarity: 2,
    minNetwork: 1,
    itemType: "drug",
    img: ICO_XENO,
    weight: 0.2,
    drugCategory: "medicine",
    deliveryMethod: "injection",
    duration: "сюжетная арка",
    use: "Элитное омоложение с ксено-ферментами (визуально снимает 15–25 лет за неделю).",
    mechanics: "Как дар пожилому лорду даёт +10 Charm/Commerce (без стекинга; при 3+ Успехах — 1 Услугу в лимите сессии); личный приём даёт +5 F на арку и снимает штрафы старости.",
    nuance: "Требует подпитки раз в полгода, иначе наступает резкое увядание (−10 F/T)."
  },
  {
    id: "ct-xeno-graft-gel",
    cat: "rejuvenat",
    profiles: ["chirurgeon", "informant"],
    name: "Бальзам «Кровь Альбиноса»",
    en: "Xeno-Graft Gel",
    rarity: 2,
    minNetwork: 2,
    itemType: "drug",
    img: ICO_XENO,
    weight: 0.2,
    drugCategory: "medicine",
    deliveryMethod: "topical",
    duration: "мгновенно (вне боя)",
    use: "Живой био-гель, затягивающий раны без единого шрама за пару минут (любим дуэлянтами и дамами шпиля).",
    mechanics: "Восстанавливает 1d5+2 Ран вне боя, мгновенно останавливает Кровотечение и стирает свежие рубцы.",
    nuance: "На осквернённых или варп-ранах вызывает жгучее отторжение (+1 Усталость)."
  },
  {
    id: "ct-truth-distillate",
    cat: "rejuvenat",
    profiles: ["chirurgeon", "informant"],
    name: "Дистиллят «Стеклянный Язык»",
    en: "Truth Distillate",
    rarity: 3,
    minNetwork: 2,
    itemType: "drug",
    img: ICO_XENO,
    weight: 0.1,
    drugCategory: "poison",
    deliveryMethod: "ingestion",
    duration: "1 сцена",
    use: "Прозрачный ксено-алкалоид без вкуса, растворяемый в амасеке — идеальный инструмент для агента Инквизиции на балу.",
    mechanics: "Тест T−10 или цель на 1 сцену получает −20 Deceive и −10 W против выведывания и допроса.",
    nuance: "Смертелен при смешивании с обычным стиммом (тест T−10 или кома)."
  },
  {
    id: "ct-kabalite-combat-stim",
    cat: "rejuvenat",
    profiles: ["chirurgeon", "informant"],
    name: "Ампула «Поцелуй Кабала»",
    en: "Kabalite Combat-Stim",
    rarity: 3,
    minNetwork: 2,
    itemType: "drug",
    img: ICO_XENO,
    weight: 0.1,
    drugCategory: "combat",
    deliveryMethod: "injection",
    duration: "1d5 раундов",
    use: "Боевая алхимия тёмных эльдар для отчаянных ситуаций и подпольных дуэлей.",
    mechanics: "На 1d5 раундов даёт +10 A, +10 WS и временное игнорирование Усталости и Оглушения.",
    nuance: "Отходняк — 2 Усталости и тест T−10 (провал: 1d5 урона без брони и навязчивая тяга)."
  },
  {
    id: "ct-halo-flesh-tincture",
    cat: "rejuvenat",
    profiles: ["chirurgeon", "informant"],
    name: "Амброзия Гало-Звёзд",
    en: "Halo-Flesh Tincture",
    rarity: 4,
    minNetwork: 3,
    requiresSecretContract: true,
    itemType: "drug",
    img: ICO_XENO,
    weight: 0.2,
    drugCategory: "medicine",
    deliveryMethod: "ingestion",
    duration: "сюжетная арка / постоянно",
    use: "Легендарный эликсир с рубежей Гало-Звёзд (Тайный Контракт).",
    mechanics: "Сбрасывает 50 лет возраста, отращивает утраченный глаз/конечность и даёт +5 к одной физ. характеристике на арку (1/кампания на персонажа).",
    nuance: "+1d10 Порчи и нечеловеческие сны; повторный приём запускает необратимую мутацию Гало."
  },
  {
    id: "ct-silk-pulse-elixir",
    cat: "rejuvenat",
    profiles: ["chirurgeon", "informant"],
    name: "Эликсир «Шёлковый Пульс»",
    en: "Silk-Pulse Draught",
    rarity: 1,
    minNetwork: 1,
    itemType: "drug",
    img: ICO_XENO,
    weight: 0.1,
    drugCategory: "medicine",
    deliveryMethod: "ingestion",
    duration: "2 часа",
    use: "Капли для дипломатов, шпионов и двойных агентов перед допросом или опасным балом.",
    mechanics: "Выравнивает сердцебиение и потоотделение: +15 Deceive против полиграфов, верити-сканеров и Scrutiny; снимает дрожь после Страха.",
    nuance: "На 2 часа притупляет азарт и инстинкт опасности (−5 к Инициативе)."
  },
  {
    id: "ct-amber-gaze-drops",
    cat: "rejuvenat",
    profiles: ["chirurgeon", "trapper"],
    name: "Сыворотка «Янтарный Взгляд»",
    en: "Amber-Gaze Drops",
    rarity: 1,
    minNetwork: 1,
    itemType: "drug",
    img: ICO_XENO,
    weight: 0.1,
    drugCategory: "combat",
    deliveryMethod: "topical",
    duration: "1 сцена",
    use: "Глазные капли из экстракта ночных хищников фронтира для ночных встреч и засад.",
    mechanics: "Даёт Ночное зрение (Dark Sight) и +15 Awareness (зрение) на 1 сцену; различает свежие следы крови и яда.",
    nuance: "Зрачки вспыхивают янтарным отблеском в темноте, а резкий свет даёт −10 на 1 раунд."
  },
  {
    id: "ct-cold-blood-suspension",
    cat: "rejuvenat",
    profiles: ["chirurgeon", "smuggler"],
    name: "Суспензия «Холодная Кровь»",
    en: "Cold-Blood Suspension",
    rarity: 2,
    minNetwork: 1,
    itemType: "drug",
    img: ICO_XENO,
    weight: 0.1,
    drugCategory: "medicine",
    deliveryMethod: "injection",
    duration: "1 час",
    use: "Хладокровный препарат из желёз рептилий-мимиков для скрытого проникновения мимо тепловизоров.",
    mechanics: "Снижает температуру тела до комнатной: тепловизоры и био-ауспексы получают −25 на обнаружение; +10 Stealth в укрытии.",
    nuance: "Через час наступает озноб и вялость (−10 A и 1 Усталость до согревания)."
  },
  {
    id: "ct-eternal-autumn-bath",
    cat: "rejuvenat",
    profiles: ["chirurgeon", "informant"],
    name: "Купель-Экстракт «Вечная Осень»",
    en: "Eternal Autumn Rejuvenat",
    rarity: 3,
    minNetwork: 2,
    itemType: "drug",
    img: ICO_XENO,
    weight: 0.5,
    drugCategory: "medicine",
    deliveryMethod: "topical",
    duration: "сезон (3–6 мес.)",
    use: "Ароматическая ксено-эмульсия для омолаживающих ванн целого благородного дома — главный хит закрытых аукционов шпиля.",
    mechanics: "Партия на 3–5 персон: как дар дому знати даёт +15 к Commerce/Charm со всей семьёй (без стекинга) и при успешных переговорах 1 Услугу (2 при 3+ Успехах, в лимите сессии; 1/арка с домом).",
    nuance: "Вызывает мягкую психологическую зависимость клиентов — пропуск курса превращает заказчика в отчаянного просителя."
  },
  {
    id: "ct-ballroom-crown-pheromone",
    cat: "rejuvenat",
    profiles: ["informant", "chirurgeon"],
    name: "Духи «Корона Бала» (Ксено-Феромоны)",
    en: "Spire-Crown Pheromone",
    rarity: 3,
    minNetwork: 2,
    itemType: "drug",
    img: ICO_XENO,
    weight: 0.1,
    drugCategory: "narcotic",
    deliveryMethod: "inhalation",
    duration: "1 сцена",
    use: "Микро-флакон дистиллированных феромонов редкой фауны, распыляемый в салоне или на запястье.",
    mechanics: "+15 Charm и +10 Deceive (без стекинга с бонусами архетипа/иных духов) в закрытом помещении (4 м) против людей, проваливших тест W+0; сглаживает подозрения.",
    nuance: "На Астартес, Механикус и парий не действует; хищные звери в радиусе 30 м проявляют навязчивый интерес."
  },
  {
    id: "ct-black-sun-essence",
    cat: "rejuvenat",
    profiles: ["chirurgeon"],
    name: "Эссенция «Чёрное Солнце Комморры»",
    en: "Black Sun Elixir",
    rarity: 4,
    minNetwork: 3,
    requiresSecretContract: true,
    itemType: "drug",
    img: ICO_XENO,
    weight: 0.1,
    drugCategory: "combat",
    deliveryMethod: "injection",
    duration: "1 бой",
    use: "Запретная квинтэссенция витальности ковена Гемункулов — последний шанс вернуть с порога смерти (Тайный Контракт).",
    mechanics: "Мгновенно восстанавливает 1d10+2 Ран, подавляет боль (игнорирует штрафы 1 не-калечащего Крита и всю Усталость до конца боя) и даёт +10 к S/T/A до конца боя.",
    nuance: "+1d5 Порчи и +1d5 Безумия; после боя штрафы и 2 Усталости возвращаются, а потребитель слышит отголоски криков 1d5 дней."
  },

  // ══════════════════ IV. СВЕТСКИЕ ДИКОВИНКИ И АРСЕНАЛ (13) ══════════════
  {
    id: "ct-jokaero-digital-rings",
    cat: "curios",
    profiles: ["informant", "smuggler"],
    name: "Перстни Джокаэро",
    en: "Digital Las / Needler / Melta",
    rarity: 2,
    rarityMax: 3,
    minNetwork: 1,
    itemType: "weapon",
    img: ICO_PISTOL,
    weight: 0.1,
    weaponData: {
      weaponClass: "pistol",
      weaponType: "exotic",
      range: 5,
      rof_single: 1, rof_semi: 0, rof_full: 0,
      damage: "1d10+3",
      damageType: "energy",
      penetration: 4,
      magazineMax: 3, magazineCur: 3,
      reload: "Особая",
      weaponProps: [{ key: "reliable", rating: 0, rating2: 0 }]
    },
    use: "Ювелирные кольца, проходящие сквозь любой обыск шпиля.",
    mechanics: "Скрытое оружие (+20 Sleight of Hand с «Бархатным Кинжалом»); R 2 — Las (1d10+3 E, Pen 4, 3 зар.) или Needler (1d10 R, Toxic 1); R 3 (Сеть 2+) — Flamer или Melta (2d10+2 E, Pen 8, 1 зар.).",
    nuance: "Перезарядка требует редких энергоячеек или теневого техно-мастера."
  },
  {
    id: "ct-wraithbone-stiletto",
    cat: "curios",
    profiles: ["informant", "smuggler"],
    name: "Трость / Веер из Моно-Кости",
    en: "Wraithbone Stiletto",
    rarity: 2,
    minNetwork: 1,
    itemType: "weapon",
    img: ICO_KNIFE,
    weight: 0.5,
    weaponData: {
      weaponClass: "melee",
      weaponType: "exotic",
      range: 0,
      balance: 10,
      damage: "1d10+2",
      damageType: "rending",
      penetration: 2,
      weaponProps: [{ key: "razorSharp", rating: 0, rating2: 0 }]
    },
    use: "Элегантный клинок в светской трости или складном веере.",
    mechanics: "Свойства Balanced (+10 Парирование) и Razor Sharp (Pen 4 при 2+ Успехах), проходит металлодетекторы как декоративная слоновая кость.",
    nuance: "Эксперт (Forbidden Lore: Xenos+0) сразу узнаёт фактуру психокости."
  },
  {
    id: "ct-micro-stasis-casket",
    cat: "curios",
    profiles: ["informant", "smuggler"],
    name: "Карманный Стазис-Ларь",
    en: "Micro-Stasis Casket",
    rarity: 2,
    minNetwork: 2,
    itemType: "gear",
    img: ICO_RELIC,
    weight: 0.5,
    use: "Футляр размером с портсигар, замораживающий время внутри.",
    mechanics: "Хранит скоропортящиеся сыворотки, живые споры, личинку зверя, отрезанный палец для био-замка или варп-осколок без деградации и фона (−20 к ауспексам).",
    nuance: "Батарея держит 72 часа; отключение в пути размораживает содержимое."
  },
  {
    id: "ct-spire-whisper-pistol",
    cat: "curios",
    profiles: ["informant", "smuggler"],
    name: "Пистолет «Шёпот Шпиля»",
    en: "Refined Splinter / Needler",
    rarity: 2,
    minNetwork: 1,
    itemType: "weapon",
    img: ICO_PISTOL,
    weight: 1.0,
    weaponData: {
      weaponClass: "pistol",
      weaponType: "exotic",
      range: 20,
      rof_single: 1, rof_semi: 0, rof_full: 0,
      damage: "1d10+1",
      damageType: "rending",
      penetration: 1,
      magazineMax: 8, magazineCur: 8,
      reload: "Полное",
      weaponProps: [{ key: "toxic", rating: 1, rating2: 0 }]
    },
    use: "Компактный ксено-пистолет под камзол.",
    mechanics: "Бесшумный одиночный выстрел без гильз и ожогов, Toxic (1); жертва выглядит так, будто её хватил внезапный сердечный приступ. Без штрафа с талантом «Запретная Бионика».",
    nuance: "Токсичные кристаллы не купишь в имперском арсенале — нужны каналы."
  },
  {
    id: "ct-shadow-weave-cloak",
    cat: "curios",
    profiles: ["informant", "smuggler"],
    name: "Шаль «Теневая Ткань»",
    en: "Shadow-Weave Cloak",
    rarity: 3,
    minNetwork: 2,
    itemType: "gear",
    img: ICO_RELIC,
    weight: 0.5,
    use: "Светский плащ с ксено-плетением, преломляющим свет и силуэт.",
    mechanics: "+20 Stealth в сумерках/тени (не складывается с Хроматофорной Кожей), −10 к стрельбе по владельцу дальше 15 м; носится поверх бального наряда без вида брони.",
    nuance: "Яркие вспышки фото-гранат временно «пережигают» плетение на 1d5 раундов."
  },
  {
    id: "ct-holo-disguise-medallion",
    cat: "curios",
    profiles: ["informant", "smuggler"],
    name: "Брошь «Двойной Лик»",
    en: "Holo-Disguise Medallion",
    rarity: 3,
    minNetwork: 2,
    itemType: "gear",
    img: ICO_RELIC,
    weight: 0.1,
    use: "Ювелирный проектор археотеха, меняющий черты лица, цвет глаз и гербовые печати на 1 час.",
    mechanics: "+20 Deceive на подмену личности и проход в закрытые крылья дворцов (не складывается с иной маскировкой внешности).",
    nuance: "Голограмма сбоит при прямом попадании или рядом с ауспексом (Tech-Use−10)."
  },
  {
    id: "ct-halo-device",
    cat: "curios",
    profiles: ["informant", "smuggler"],
    name: "Устройство Гало — Лот «Смертельный Приз»",
    en: "Halo Device",
    rarity: 4,
    minNetwork: 4,
    requiresSecretContract: true,
    itemType: "gear",
    img: ICO_RELIC,
    weight: 0.2,
    use: "Легендарный проклятый ксено-артефакт Гало-Звёзд — вершина Холодной Торговли и приоритетная цель перехвата для Инквизиции (Тайный Контракт).",
    mechanics: "Сюжетный лот невообразимой цены (выкуп, ловушка для еретиков-лордов, закрытие задания патрона).",
    nuance: "Контакт с живой кожей запускает необратимую трансформацию носителя — открывать только щипцами!"
  },
  {
    id: "ct-vox-mute-signet",
    cat: "curios",
    profiles: ["informant", "smuggler"],
    name: "Перстень-Глушитель Вокса",
    en: "Null-Vox Signet",
    rarity: 1,
    minNetwork: 1,
    itemType: "gear",
    img: ICO_RELIC,
    weight: 0.1,
    use: "Массивный перстень с печаткой дома, скрывающий миниатюрный акустический и вокс-демпфер.",
    mechanics: "Создаёт купол тишины радиусом 2 м на 10 минут (3 включения на ячейку): глушит прослушку, микро-ауспексы и вокс-маяки (−20 Awareness/Tech-Use извне).",
    nuance: "При работе слегка вибрирует на пальце и «выключает» даже дружескую вокс-связь внутри круга."
  },
  {
    id: "ct-wasp-cufflink-dart",
    cat: "curios",
    profiles: ["informant", "smuggler"],
    name: "Запонка-Дротик «Укус Осы»",
    en: "Wasp-Sting Cufflink",
    rarity: 1,
    minNetwork: 1,
    itemType: "weapon",
    img: ICO_PISTOL,
    weight: 0.1,
    weaponData: {
      weaponClass: "pistol",
      weaponType: "exotic",
      range: 8,
      rof_single: 1, rof_semi: 0, rof_full: 0,
      damage: "1d10",
      damageType: "rending",
      penetration: 0,
      magazineMax: 1, magazineCur: 1,
      reload: "Особая",
      weaponProps: [{ key: "toxic", rating: 1, rating2: 0 }]
    },
    use: "Парадную запонку с пружинным микро-иглострелом невозможно отличить от ювелирного украшения.",
    mechanics: "1 бесшумный выстрел (Toxic 1), +10 Sleight of Hand на сокрытие (не складывается с «Бархатным Кинжалом»); заряжается ядом Лозохвата или Дистиллятом.",
    nuance: "Однозарядная — перезарядка занимает 1 минуту вне боя и требует микро-игл."
  },
  {
    id: "ct-wraithbone-deflector-fan",
    cat: "curios",
    profiles: ["informant", "smuggler"],
    name: "Веер-Поле из Психокости",
    en: "Wraithbone Aegis Fan",
    rarity: 3,
    minNetwork: 2,
    itemType: "gear",
    img: ICO_RELIC,
    weight: 0.3,
    use: "Изысканный складной веер или трость-зонт с вплетённым аэльдарским микро-дефлектором.",
    mechanics: "Реакцией (1/бой) раскрывает силовую завесу с рейтингом защиты 35 (перегрузка 1–15; не складывается с другим силовым полем) до конца раунда против выстрелов и ударов.",
    nuance: "Вспышка силового поля мгновенно выдаёт ксенотех всем свидетелям, а ремонт после перегрузки требует ксено-мастера."
  },
  {
    id: "ct-jokaero-mnemo-cube",
    cat: "curios",
    profiles: ["informant", "smuggler"],
    name: "Мнемо-Куб Джокаэро",
    en: "Jokaero Mnemo-Cube",
    rarity: 3,
    minNetwork: 3,
    itemType: "gear",
    img: ICO_RELIC,
    weight: 0.2,
    use: "Голографический ларец размером с игральную кость, записывающий и воспроизводящий сцены с идеальной чёткостью.",
    mechanics: "Хранит до 12 часов видео/аудио/ауспекс-логов; взлом шифра невозможен обычным имперским когитатором (−30 Security/Tech-Use).",
    nuance: "Охота за записанными на кубе уликами — готовый повод для визита ассасинов картеля."
  },
  {
    id: "ct-splinter-needle-fan",
    cat: "curios",
    profiles: ["informant", "smuggler"],
    name: "Веер-Игломёт Кабала",
    en: "Kabalite Splinter Needle-Fan",
    rarity: 2,
    minNetwork: 1,
    itemType: "weapon",
    img: ICO_PISTOL,
    weight: 0.4,
    weaponData: {
      weaponClass: "pistol",
      weaponType: "exotic",
      range: 12,
      rof_single: 1, rof_semi: 0, rof_full: 0,
      damage: "1d10",
      damageType: "rending",
      penetration: 1,
      magazineMax: 6, magazineCur: 6,
      reload: "Полное",
      weaponProps: [{ key: "scatter", rating: 0, rating2: 0 }, { key: "toxic", rating: 1, rating2: 0 }]
    },
    use: "Складной бальный веер из чёрного кружева и посеребрённых пластин со скрытым веерным микро-иглострелом в кромке.",
    mechanics: "Выпускает бесшумный веер отравленных микро-игл (12 м, Scatter, Toxic 1, 6 зар.); проходит досмотр как бальный аксессуар (+10 Sleight of Hand, не складывается с «Бархатным Кинжалом»).",
    nuance: "После выстрела кромка веера едва заметно покрывается кристаллическим инеем — эксперт (Forbidden Lore: Xenos+0) сразу опознаёт ксенотех."
  },
  {
    id: "ct-commorragh-husk-shard",
    cat: "curios",
    profiles: ["smuggler", "informant"],
    name: "Кинжал-Осколок «Шёпот Пустоты»",
    en: "Commorragh Husk-Shard",
    rarity: 4,
    minNetwork: 3,
    requiresSecretContract: true,
    itemType: "weapon",
    img: ICO_KNIFE,
    weight: 0.4,
    weaponData: {
      weaponClass: "melee",
      weaponType: "exotic",
      range: 0,
      balance: 10,
      damage: "1d10+4",
      damageType: "energy",
      penetration: 6,
      weaponProps: [{ key: "felling", rating: 2, rating2: 0 }]
    },
    use: "Реликтовый клинок, выточенный из осколка клинка-иссушителя архонта Комморры (Тайный Контракт).",
    mechanics: "Pen 6, Balanced (+10 Парирование), Felling (2); при нанесении непоглощённого урона цель проходит тест T−10 или получает +1 Усталость от мгновенного обезвоживания.",
    nuance: "Наконечник оставляет характерные иссушённые раны — Ордо Ксенос и корсары узнают почерк с первого взгляда."
  },

  // ══════════════════ V. ТЕНЕВЫЕ УСЛУГИ, ДОСТУП И КОНТРАКТЫ (12) ═════════
  {
    id: "ct-bribed-seals",
    cat: "services",
    profiles: ["informant", "smuggler"],
    name: "Пакет «Чистых» Грамот и Пропусков",
    en: "Bribed Seals",
    rarity: 1,
    minNetwork: 1,
    itemType: "gear",
    img: ICO_SCROLL,
    weight: 0,
    use: "Подлинные печати Администратума с внесёнными правками: ветеринарные паспорта на «экзотических псов», пропуска в верхний шпиль, фальшивая родословная мецената.",
    mechanics: "Разовый пакет под конкретный порт/сделку: +15 Deceive на проверках документов, деклараций и пропусков шпиля (не складывается с бонусом «Двойного Дна»).",
    nuance: "При глубокой архивной сверке (Logic−20) всплывает имя подкупленного клерка."
  },
  {
    id: "ct-dock-corridor",
    cat: "services",
    profiles: ["smuggler", "informant"],
    name: "«Слепое Окно» в Орбитальном Ауспексе",
    en: "Dock Corridor",
    rarity: 2,
    minNetwork: 2,
    itemType: "gear",
    img: ICO_SCROLL,
    weight: 0,
    use: "2-часовая брешь в орбитальном наблюдении и таможне космопорта.",
    mechanics: "Позволяет тихо посадить челнок, сгрузить клетки со зверями или вывести агентов Инквизиции без следа в логах.",
    nuance: "Опоздание за пределы окна мгновенно включает автоматическую тревогу орбитального патруля."
  },
  {
    id: "ct-kompromat-ledger",
    cat: "services",
    profiles: ["informant"],
    name: "«Чёрное Досье Шпиля»",
    en: "Kompromat Ledger",
    rarity: 2,
    minNetwork: 2,
    itemType: "gear",
    img: ICO_SCROLL,
    weight: 0.1,
    use: "Подлинные расписки дома знати за ксено-реювенат, ставки в нелегальных ямах или переписка с картелями.",
    mechanics: "+15 на шантаж/переговоры с фигурантом или мгновенный ордер-рычаг для Инквизиции.",
    nuance: "Хранение досье на руках делает брокера главной целью наёмников скомпрометированного дома."
  },
  {
    id: "ct-clandestine-lab",
    cat: "services",
    profiles: ["chirurgeon", "smuggler"],
    name: "Аренда Закрытой Био-Лаборатории / Стазис-Склада",
    en: "Clandestine Bio-Lab / Stasis Vault",
    rarity: 2,
    minNetwork: 2,
    itemType: "gear",
    img: ICO_SCROLL,
    weight: 0,
    use: "Конспиративная точка вне радаров Арбитрес на срок операции.",
    mechanics: "Операционный стол подпольного хирургеона, клетки-стазисы для живого груза и тайный спуск в нижний улей.",
    nuance: "После шумной операции или боя внутри точка сгорает — хозяин требует компенсацию."
  },
  {
    id: "ct-cartel-audience",
    cat: "services",
    profiles: ["informant", "smuggler"],
    name: "Частная Встреча с Главами Картелей / Корсарами",
    en: "Cartel / Corsair Audience",
    rarity: 3,
    minNetwork: 3,
    itemType: "gear",
    img: ICO_SCROLL,
    weight: 0,
    use: "Нейтральная, гарантированно безопасная аудиенция у брокера Касбаллики, капитана корсаров или серого магистра.",
    mechanics: "Открывает переговоры туда, куда невозможно войти с оружием или открытой Розеттой Инквизиции.",
    nuance: "Нарушение «перемирия порога» навсегда обнуляет Сеть Поставщиков в этом секторе."
  },
  {
    id: "ct-burn-and-rebirth",
    cat: "services",
    profiles: ["informant", "smuggler"],
    name: "Пакет «Смерть Псевдонима»",
    en: "Burn & Rebirth",
    rarity: 3,
    minNetwork: 3,
    itemType: "gear",
    img: ICO_SCROLL,
    weight: 0,
    use: "Полная смена светской личины за 24 часа — фальшивая гибель или отъезд прежнего брокера, переброс счетов и готовая новая легенда.",
    mechanics: "Спасает операцию и отряд при срыве прикрытия, облаве картеля или провале внедрения.",
    nuance: "Старые публичные титулы и открытые векселя на старое имя становятся недоступны."
  },
  {
    id: "ct-front-merchant-convoy",
    cat: "services",
    profiles: ["smuggler"],
    name: "Подставной Купеческий Обоз",
    en: "Front Merchant Convoy",
    rarity: 1,
    minNetwork: 1,
    itemType: "gear",
    img: ICO_SCROLL,
    weight: 0,
    use: "Легальная колонна грузовиков гильдии с двойными переборками для перевозки клеток и контейнеров между подульем и космопортом.",
    mechanics: "Провозит до 2 ЛГ контрабанды или отряд из 6 человек через обычные кордоны подулья/космопорта; при выборочном досмотре Арбитрес даёт +15 Deceive (не спасает от тотальной блокады).",
    nuance: "Водители-наёмники не пойдут под огонь и бросят груз при открытой перестрелке."
  },
  {
    id: "ct-trophy-laundering",
    cat: "services",
    profiles: ["smuggler", "informant"],
    name: "Срочный Отмыв Ксено-Трофеев",
    en: "Cold Trophy Laundering",
    rarity: 1,
    minNetwork: 1,
    itemType: "gear",
    img: ICO_SCROLL,
    weight: 0,
    use: "Сбыт «горячих» ксено-вещей, оружия и трофеев через теневых перекупщиков за сутки без следа в счетах.",
    mechanics: "Позволяет сдать добытую в деле нелегальную партию за +10 к Торговле либо обменять трофей R 2+ (не купленный в этом же порту) на 1 Услугу в рамках лимита сессии.",
    nuance: "Скупщик берёт 20% комиссии и никогда не принимает вещи с активным инквизиторским маячком."
  },
  {
    id: "ct-private-courier-skiff",
    cat: "services",
    profiles: ["smuggler"],
    name: "Частный Вокс-Канал и Курьерский Чёлн",
    en: "Encrypted Vox & Smuggler Skiff",
    rarity: 2,
    minNetwork: 2,
    itemType: "gear",
    img: ICO_SCROLL,
    weight: 0,
    use: "Шифрованный ретранслятор вне сети Администратума и быстрый неприметный челнок «орбита — шпиль» на 48 часов.",
    mechanics: "Гарантирует тайную связь с кораблём/Инквизитором и эвакуацию группы с крыши шпиля за 10 минут без регистрации полёта.",
    nuance: "Челнок не вооружён — при перехвате перехватчиками Флота выживание зависит от пилотирования."
  },
  {
    id: "ct-evening-decoy-double",
    cat: "services",
    profiles: ["informant"],
    name: "Двойник-Актёр и Ложное Алиби на Вечер",
    en: "Body Double & Alibi",
    rarity: 2,
    minNetwork: 2,
    itemType: "gear",
    img: ICO_SCROLL,
    weight: 0,
    use: "Профессиональный дублёр с лёгкой грим-маскировкой, посещающий бал или ложу оперы вместо персонажа на 4–6 часов.",
    mechanics: "Создаёт железное алиби перед знатью, Арбитрес и соперниками (+20 Deceive / −20 к слежке за группой во время операции).",
    nuance: "Двойник не выдержит близкого допроса или беседы с близкими знакомыми цели."
  },
  {
    id: "ct-nameless-orbital-clinic",
    cat: "services",
    profiles: ["chirurgeon", "smuggler"],
    name: "Орбитальная Клиника Без Имени",
    en: "Nameless Orbital Med-Suite",
    rarity: 3,
    minNetwork: 3,
    itemType: "gear",
    img: ICO_SCROLL,
    weight: 0,
    use: "Тайный медицинский модуль на дрейфующей станции: стерильный блок генетора-ренегата, крио-койки и регенерационные баки.",
    mechanics: "За 1–3 дня безопасной отлёжки вне планеты: +20 Medicae на установку запретной бионики и лечение критов, очистка обычных токсинов (варп-порчу не снимает).",
    nuance: "Доступ строго по одноразовому коду; за утечку координат клиники картель назначает награду за голову."
  },
  {
    id: "ct-shadow-intercept-contract",
    cat: "services",
    profiles: ["informant", "smuggler"],
    name: "Контракт «Теневой Перехват» (Налёт под Чужим Флагом)",
    en: "False-Flag Corsair Intercept",
    rarity: 4,
    minNetwork: 4,
    requiresSecretContract: true,
    itemType: "gear",
    img: ICO_SCROLL,
    weight: 0,
    use: "Высшая услуга Холодной Торговли: подстроенный перехват курьера, аукционного груза или враждебного брокера руками наёмных корсаров (Тайный Контракт).",
    mechanics: "Позволяет изъять целевой артефакт/пленника или сорвать сделку еретика-лорда без следа Инквизиции и без участия отряда в открытом бою.",
    nuance: "Корсары требуют долю трофеев и не терпят двойной игры — при обмане сами объявляют охоту на судно брокера."
  }
]);

export const COLD_TRADE_LOT_BY_ID = Object.freeze(
  Object.fromEntries(COLD_TRADE_CATALOG.map(l => [l.id, l]))
);

/** Фирменные модификации оружия Холодной Торговли (DoomBC Arsenal). */
export const COLD_TRADE_WEAPON_MODS = Object.freeze([
  {
    id: "ct-mod-false-gem-chassis",
    name: "Ювелирная Маскировка",
    en: "False-Gem Chassis",
    rarity: 1,
    weight: 0.1,
    req: "компактное оружие (пистолеты, дигитальное, одноручные клинки, Rng ≤ 20 м)",
    effect: "Переделывает корпус под трость, веер, брошь, портсигар или ювелирный футляр. Даёт +10 Sleight of Hand на сокрытие (не складывается с «Бархатным Кинжалом») и −10 на обычный ручной обыск."
  },
  {
    id: "ct-mod-stasis-venom-cell",
    name: "Стазис-Капсула Токсина",
    en: "Stasis Venom-Cell",
    rarity: 2,
    weight: 0.1,
    req: "одноручный клинок или игломёт/дротикомёт (R-урон)",
    effect: "Встроенный микро-резервуар стазиса в рукояти/стволе вмещает до 3 доз яда вектора Рана или контактного токсина и хранит их без выдыхания до 72 ч; Свободным действием (1/бой) подаёт дозу на лезвие или следующую иглу."
  }
]);

/** Встроенные шаблоны базового выдаваемого снаряжения Холодного Торговца (фоллбек, если в базовых паках нет точного совпадения). */
export const COLD_TRADE_ISSUED_GEAR = Object.freeze([
  {
    aliases: ["камзол с сетчатой подкладкой", "mesh-lined spire coat", "mesh armour", "сетчатая броня"],
    doc: {
      name: "Камзол с Сетчатой Подкладкой (Mesh Armour)",
      type: "armor",
      img: "systems/warhammer-dbc/assets/rogue-trader/cargo/cargo-relic.webp",
      system: {
        book: "houserules",
        source: "Элитный архетип: Холодный Торговец",
        armorType: "mesh",
        head: 0, body: 4, arms: 4, legs: 4,
        maxAgility: 0,
        availability: 2,
        quality: "good",
        weight: 2,
        special: "Тонкая термореактивная ксено-сетка, вшитая в подкладку парадного камзола (AP 4 Т/Р/Н, без штрафа к Ловкости, не выглядит как доспех на балу).",
        equipped: true
      }
    }
  },
  {
    aliases: ["скрытая кобура", "concealed holster"],
    doc: {
      name: "Скрытая Кобура (Concealed Holster)",
      type: "gear",
      img: ICO_RELIC,
      system: {
        book: "houserules",
        source: "Элитный архетип: Холодный Торговец",
        gearCategory: "equipment",
        quantity: 1, weight: 0.2, availability: 1, quality: "common",
        effect: "Прячет компактный пистолет, игломёт или кинжал под камзолом (+10 Sleight of Hand на сокрытие, выхват без задержки; не складывается с «Бархатным Кинжалом»)."
      }
    }
  },
  {
    aliases: ["хим-инжектор", "хим инжектор", "chem injector", "инжектор"],
    doc: {
      name: "Хим-Инжектор (Chem Injector)",
      type: "gear",
      img: ICO_XENO,
      system: {
        book: "houserules",
        source: "Элитный архетип: Холодный Торговец",
        gearCategory: "medical",
        quantity: 1, weight: 0.2, availability: 1, quality: "good",
        effect: "Скрытый наручный или карманный авто-инжектор на 3 ампулы (Сыворотка Бледного Шпиля, антитоксины или стимуляторы вводятся Свободным действием)."
      }
    }
  },
  {
    aliases: ["набор фальсификатора", "forgery kit"],
    doc: {
      name: "Набор Фальсификатора (Forgery Kit)",
      type: "gear",
      img: ICO_SCROLL,
      system: {
        book: "houserules",
        source: "Элитный архетип: Холодный Торговец",
        gearCategory: "tools",
        quantity: 1, weight: 1, availability: 2, quality: "good",
        effect: "Сургучные клише Администратума, микро-гравер, пергамент и химические смывки (+10 к Deceive/Trade на подделку грамот, ветеринарных паспортов и таможенных накладных)."
      }
    }
  },
  {
    aliases: ["инфопланшет", "dataslate"],
    doc: {
      name: "Инфопланшет (Dataslate)",
      type: "gear",
      img: ICO_TECH,
      system: {
        book: "houserules",
        source: "Элитный архетип: Холодный Торговец",
        gearCategory: "tech",
        quantity: 1, weight: 0.5, availability: 1, quality: "good",
        effect: "Шифрованный салонный инфопланшет с двойным разделом памяти: парадные счета дома — на виду, реестр Холодной Торговли и явки Касбаллики — под био-замком."
      }
    }
  }
]);

function _normArsenalKey(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[-–—/«»"'.,()[\]:;]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Найти предмет из Закрытого Каталога, Модов или Выдаваемого Снаряжения Холодного Торговца по имени/алиасу.
 * Возвращает готовый документ Foundry Item (`weapon` / `armor` / `drug` / `gear`) либо `null`.
 */
export function findColdTradeArsenalItemByName(query) {
  const q = _normArsenalKey(query);
  if (!q || q.length < 3) return null;

  for (const lot of COLD_TRADE_CATALOG) {
    const names = [lot.name, lot.en].map(_normArsenalKey).filter(Boolean);
    if (names.some(n => n === q || (q.length >= 5 && (n.includes(q) || q.includes(n))))) {
      return buildColdTradeItemData(lot);
    }
  }
  for (const mod of COLD_TRADE_WEAPON_MODS) {
    const names = [mod.name, mod.en].map(_normArsenalKey).filter(Boolean);
    if (names.some(n => n === q || (q.length >= 5 && (n.includes(q) || q.includes(n))))) {
      return {
        name: `${mod.name} (${mod.en})`,
        type: "gear",
        img: ICO_TECH,
        system: {
          book: "houserules",
          source: "Арсенал Холодной Торговли · DoomBC",
          gearCategory: "mod",
          quantity: 1,
          weight: mod.weight ?? 0.1,
          availability: mod.rarity,
          quality: "good",
          effect: mod.effect,
          description: `Требование: ${mod.req}\n${mod.effect}`
        }
      };
    }
  }
  for (const entry of COLD_TRADE_ISSUED_GEAR) {
    if (entry.aliases.some(a => {
      const na = _normArsenalKey(a);
      return na === q || (q.length >= 5 && (na.includes(q) || q.includes(na)));
    })) {
      return structuredClone(entry.doc);
    }
  }
  return null;
}

/** Проверка наличия таланта/трейта на актёре по RegExp. */
export function hasActorTalentMatching(actor, matcher) {
  if (!actor || !matcher) return false;
  const items = actor.items || [];
  for (const it of items) {
    if (it.type !== "talent" && it.type !== "trait") continue;
    if (matcher.test(String(it.name || ""))) return true;
  }
  return false;
}

/**
 * Оценка доступности и эффективной Редкости конкретного лота для Холодного Торговца.
 * Учитывает:
 *  • Сеть Поставщиков (0–5) и минимальную Сеть лота
 *  • «Запретный Каталог» (Сеть ≥ 1 снижает R 1–R 3 на −1 до R 0; на R 4+ не влияет)
 *  • «Хозяин Закрытого Зверинца» (снижает R 1–R 3 фауны на −1 даже при Сети 0, без стекинга)
 *  • Талант T3 «Тайный Контракт» (обязателен для лотов R 4 при Сети ≥ 3)
 *  • Сеть 5 «Монополия» (помечает лоты ≤ R 2 доступными «на сцену»)
 */
export function evaluateColdTradeLot(lot, {
  network = 0,
  hasSecretContract = false,
  hasMenagerieBroker = false,
  hasColdTrade = true
} = {}) {
  const net = Math.max(0, Math.min(5, Math.trunc(Number(network) || 0)));
  const baseR = Number(lot.rarity) || 0;
  const isR4 = Boolean(lot.requiresSecretContract || baseR >= 4);

  const canReduceRarity = !isR4 && baseR >= 1 && baseR <= 3 && (
    (hasColdTrade && net >= 1) ||
    (lot.cat === "fauna" && hasMenagerieBroker)
  );
  const effRarity = canReduceRarity ? Math.max(0, baseR - 1) : baseR;
  const effRarityMax = lot.rarityMax != null
    ? (canReduceRarity && lot.rarityMax <= 3 ? Math.max(0, lot.rarityMax - 1) : lot.rarityMax)
    : null;

  const rarityLabel = lot.rarityMax != null ? `R ${baseR}–${lot.rarityMax}` : `R ${baseR}`;
  const effRarityLabel = effRarityMax != null ? `R ${effRarity}–${effRarityMax}` : `R ${effRarity}`;

  const networkLocked = net < (Number(lot.minNetwork) || 1);
  const talentLocked = isR4 && !hasSecretContract;
  const available = !networkLocked && !talentLocked;
  // На Сети 5 (Монополия) «на 1 сцену» можно одолжить только возвратные диковинки/снаряжение и зверей ≤ R 2
  // (не вживляемые импланты, не расходную химию и не разовые услуги).
  const isLoanableKind = (lot.cat === "curios" || lot.cat === "fauna") && lot.itemType !== "implant" && lot.itemType !== "drug";
  const canTempLoan = available && net >= 5 && baseR <= 2 && isLoanableKind;

  let lockReason = "";
  if (talentLocked && networkLocked) {
    lockReason = `Треб. талант «Тайный Контракт» и Сеть ${lot.minNetwork}+`;
  } else if (talentLocked) {
    lockReason = "Треб. талант T3 «Тайный Контракт»";
  } else if (networkLocked) {
    lockReason = `Треб. Сеть ${lot.minNetwork}+`;
  }

  return {
    lot,
    baseRarity: baseR,
    effRarity,
    reduced: effRarity < baseR,
    rarityLabel,
    effRarityLabel,
    isR4,
    networkLocked,
    talentLocked,
    available,
    canTempLoan,
    lockReason
  };
}

/** Собрать реальный документ Foundry Item (implant / drug / weapon / gear) из лота Каталога. */
export function buildColdTradeItemData(lot, { effectiveRarity = null } = {}) {
  const r = effectiveRarity != null ? Number(effectiveRarity) : (Number(lot.rarity) || 0);
  const descParts = [
    `Применение: ${lot.use}`,
    `Механика: ${lot.mechanics}`,
    `Нюанс: ${lot.nuance}`
  ];
  if (lot.statblock) {
    const sb = lot.statblock;
    descParts.push(
      `--- Характеристики (${sb.role || lot.name}) ---`,
      `WS ${sb.ws} · BS ${sb.bs} · S ${sb.s} · T ${sb.t} · A ${sb.ag} · I ${sb.int} · P ${sb.per} · W ${sb.wp} · F ${sb.fel} · Inf ${sb.inf}`,
      `Раны: ${sb.wounds} · Размер: ${sb.sizeLabel || sb.size} · SPD: ${sb.spd} · Броня: ${sb.armour}`,
      `Навыки: ${sb.skills}`,
      `Черты: ${sb.traits}`,
      `Таланты: ${sb.talents}`,
      `Атака: ${sb.attack}`
    );
  }
  const fullDesc = descParts.join("\n");
  const baseName = lot.en ? `${lot.name} (${lot.en})` : lot.name;
  const source = "Каталог Холодного Торговца · DoomBC";

  if (lot.itemType === "implant") {
    return {
      name: baseName,
      type: "implant",
      img: lot.img || ICO_TECH,
      system: {
        book: "houserules",
        source,
        category: lot.implantCategory || "xenotech",
        quality: "good",
        availability: r,
        weight: lot.weight ?? 0,
        effect: lot.mechanics,
        description: fullDesc,
        notes: `Нюанс: ${lot.nuance}`
      }
    };
  }

  if (lot.itemType === "drug") {
    return {
      name: baseName,
      type: "drug",
      img: lot.img || ICO_XENO,
      system: {
        book: "houserules",
        source,
        drugCategory: lot.drugCategory || "medicine",
        deliveryMethod: lot.deliveryMethod || "injection",
        quantity: 1,
        weight: lot.weight ?? 0.1,
        availability: r,
        quality: "good",
        duration: lot.duration || "1 сцена",
        effect: lot.mechanics,
        afterEffect: lot.nuance,
        hasAfterEffect: true,
        description: fullDesc,
        notes: `Нюанс: ${lot.nuance}`
      }
    };
  }

  if (lot.itemType === "weapon" && lot.weaponData) {
    const wd = lot.weaponData;
    return {
      name: baseName,
      type: "weapon",
      img: lot.img || ICO_PISTOL,
      system: {
        book: "houserules",
        source,
        weaponClass: wd.weaponClass || "pistol",
        weaponType: wd.weaponType || "exotic",
        range: wd.range ?? 0,
        balance: wd.balance ?? 0,
        rof_single: wd.rof_single ?? 0,
        rof_semi: wd.rof_semi ?? 0,
        rof_full: wd.rof_full ?? 0,
        damage: wd.damage || "1d10",
        damageType: wd.damageType || "rending",
        penetration: wd.penetration ?? 0,
        magazineMax: wd.magazineMax ?? 0,
        magazineCur: wd.magazineCur ?? 0,
        reload: wd.reload || "",
        quality: "good",
        availability: r,
        weight: lot.weight ?? 0.5,
        special: lot.mechanics,
        weaponProps: Array.isArray(wd.weaponProps) ? wd.weaponProps.map(p => ({ ...p })) : [],
        description: fullDesc,
        notes: `Нюанс: ${lot.nuance}`,
        equipped: false
      }
    };
  }

  return {
    name: baseName,
    type: "gear",
    img: lot.img || ICO_RELIC,
    system: {
      book: "houserules",
      source,
      gearCategory: lot.cat === "services" ? "document" : "xenos",
      quantity: 1,
      weight: lot.weight ?? 0,
      availability: r,
      quality: "good",
      effect: lot.mechanics,
      reminder: lot.nuance,
      description: fullDesc,
      notes: `Нюанс: ${lot.nuance}`
    }
  };
}

/** Вытянуть случайную наводку на лот контрабанды (для 3+ Успехов Поиска Связей или ГМ-генератора). */
export function rollColdTradeLead({
  network = 1,
  category = "all",
  includeR4 = false,
  hasSecretContract = false,
  rng = Math.random
} = {}) {
  const net = Math.max(0, Math.min(5, Math.trunc(Number(network) || 0)));
  const pool = COLD_TRADE_CATALOG.filter(lot => {
    if (category && category !== "all" && lot.cat !== category) return false;
    if (lot.requiresSecretContract && (!includeR4 || !hasSecretContract)) return false;
    if (lot.minNetwork > Math.max(1, net)) return false;
    return true;
  });
  const usePool = pool.length ? pool : COLD_TRADE_CATALOG.filter(l => !l.requiresSecretContract);
  const idx = Math.floor(Math.max(0, Math.min(0.999999, Number(rng()) || 0)) * usePool.length);
  return usePool[idx] || usePool[0] || null;
}
