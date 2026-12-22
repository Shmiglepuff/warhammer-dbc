// module/apps/sector/preset-imperium.mjs
// Обзорный пресет «Галактика Империума (M41 / M42)» — 5 Сегментумов, 42 канонических мира,
// Око Ужаса, Мальстрим, Цикатрикс Маледиктум, варп-магистрали, хронология и живое переключение эпох.
// Устанавливается в отдельный независимый слот мульти-атласа (`imperium_galaxy`) — НЕ затрагивает текущий сектор кампании!

import {
  CB, D, rawEnvelope, listAtlasEntries, setActiveAtlas, saveAtlasById, createSectorAtlas
} from "./state-storage.mjs";

const SLOT_ID = "imperium_galaxy";
const W = 3600;
const H = 2200;

const SEGMENTUMS = [
  {
    id: "seg_solar",
    name: "Сегментум Solar",
    color: "#e8c474",
    poly: [
      [1140, 960], [1480, 910], [1760, 1020], [1810, 1280],
      [1620, 1480], [1260, 1490], [1070, 1300]
    ],
    desc: "Сердце Империума Человечества, озаряемое Светом Астрономикона со Святой Терры. Здесь сосредоточены главные флоты, верфи Луны и великие миры-ульи."
  },
  {
    id: "seg_obscurus",
    name: "Сегментум Obscurus",
    color: "#7ca2d6",
    poly: [
      [760, 320], [1420, 240], [2020, 310], [1980, 880],
      [1480, 900], [1080, 950], [720, 860]
    ],
    desc: "Северные мрачные рубежи, веками сдерживавшие Око Ужаса. В эпоху M42 значительная часть сегментума оказалась отрезана Великим Разломом в составе Империума Нигилус."
  },
  {
    id: "seg_pacificus",
    name: "Сегментум Pacificus",
    color: "#6fb69e",
    poly: [
      [340, 880], [1050, 930], [1080, 1340], [1160, 1680],
      [680, 1760], [320, 1440]
    ],
    desc: "Западный край галактики — относительно спокойные торговые тракты, где когда-то гремел Крестовый поход Махария."
  },
  {
    id: "seg_tempestus",
    name: "Сегментум Tempestus",
    color: "#d49a56",
    poly: [
      [1120, 1490], [1760, 1470], [2180, 1520], [2140, 1980],
      [1480, 2040], [1080, 1860]
    ],
    desc: "Южные индустриальные и военные рубежи, опирающиеся на флотские базы Бакки и овеянные славой великих осад."
  },
  {
    id: "seg_ultima",
    name: "Ультима Сегментум",
    color: "#c6786a",
    poly: [
      [1820, 940], [2120, 440], [2980, 480], [3320, 980],
      [3240, 1620], [2540, 1920], [2160, 1520], [1820, 1320]
    ],
    desc: "Крупнейший сегментум галактики: владения Ультрамара, восточные пределы Империи Тау, Красные Корсары Мальстрима и тьма Звёзд Упырей."
  }
];

const ZONES = [
  {
    id: "zn_eye",
    name: "Око Ужаса",
    kind: "warpstorm",
    color: "#9a2c8e",
    poly: [[960, 560], [1180, 500], [1310, 620], [1230, 770], [1010, 760], [920, 660]],
    desc: "Колоссальный варп-разлом на месте павшей империи Аэльдари — цитадель предательских легионов Хаоса."
  },
  {
    id: "zn_cicatrix_w",
    name: "Цикатрикс Маледиктум · Западный Отрог",
    kind: "warpstorm",
    color: "#cc2864",
    poly: [[1240, 680], [1640, 620], [1920, 720], [1860, 860], [1480, 830], [1220, 790]],
    desc: "Раскалывающая галактику трещина Великого Разлома, рождённая после разрушения Кадийских пилонов."
  },
  {
    id: "zn_maelstrom",
    name: "Мальстрим",
    kind: "warpstorm",
    color: "#a82458",
    poly: [[1940, 770], [2280, 700], [2440, 840], [2340, 1000], [2020, 980], [1890, 880]],
    desc: "Древний нестабильный варп-вихрь на стыке сегментумов, оплот Красных Корсаров и отступников."
  },
  {
    id: "zn_cicatrix_e",
    name: "Цикатрикс Маледиктум · Восточный Рубеж",
    kind: "warpstorm",
    color: "#c2245e",
    poly: [[2420, 740], [2860, 640], [3260, 740], [3200, 910], [2780, 860], [2390, 910]],
    desc: "Восточное продолжение Великого Разлома, отрезающее Баал и Звёзды Упырей от света Астрономикона."
  },
  {
    id: "zn_ghoul",
    name: "Звёзды Упырей",
    kind: "void",
    color: "#6b7e98",
    poly: [[2860, 320], [3280, 360], [3380, 560], [3120, 640], [2820, 520]],
    desc: "Мёртвые окраины на северо-востоке галактики, где гаснут маяки и скрываются древние ксеноугрозы."
  },
  {
    id: "zn_halo",
    name: "Звёзды Гало",
    kind: "nebula",
    color: "#3f6e92",
    poly: [[260, 520], [560, 440], [660, 720], [420, 840], [220, 720]],
    desc: "Древняя неизученная окраина за западной границей света Астрономикона."
  },
  {
    id: "zn_tau",
    name: "Империя Тау · Дамоклов Залив",
    kind: "xenos",
    color: "#528e64",
    variant: "ordo",
    poly: [[2880, 1460], [3220, 1440], [3320, 1680], [3060, 1820], [2820, 1680]],
    desc: "Молодая технологическая ксеноимперия на восточных окраинах Ультима Сегментум."
  }
];

const WORLDS = [
  // Segmentum Solar
  { id: "terra", name: "Терра", sub: "Сегментум Solar", x: 1410, y: 1210, role: "capital", capital: true, key: true, starClass: "yellowDwarf", type: "Тронный мир", tithe: "Аптус Не", loyalty: "Империя Человека", population: "Сотни миллиардов", eraStatus: { m41: "Тронный мир, сияющий свет Астрономикона", m42: "Якорь Империума Санктус в эпоху Разлома" }, desc: "Колыбель человечества и престол Золотого Трона. Океаны Терры давно исчезли; жилые блоки и шпили Дворца покрывают всю планету от полюса до полюса, а свет Астрономикона служит единственным маяком для кораблей в варпе." },
  { id: "mars", name: "Марс", sub: "Сегментум Solar", x: 1468, y: 1176, role: "forge", key: true, starClass: "yellowDwarf", type: "Мир-кузница (Столица)", tithe: "Аптус Не", loyalty: "Адептус Механикус", population: "Десятки миллиардов", eraStatus: { m41: "Верховная Кузница Механикус", m42: "Питает Крестовый поход Индомитус" }, desc: "Красная планета-кузница и обитель Генерал-Фабрикатора. Опоясана Железным Кольцом орбитальных верфей, снабжающих флоты Империума." },
  { id: "luna", name: "Луна", sub: "Сегментум Solar", x: 1358, y: 1185, role: "shipyard", starClass: "yellowDwarf", type: "Луна / Верфи", tithe: "Аптус Не", loyalty: "Имперский Флот", population: "Миллиарды", desc: "Главные орбитальные доки и крепостные пушки Солнечной системы, охраняющие подступы к Святой Терре." },
  { id: "titan", name: "Титан", sub: "Сегментум Solar", x: 1388, y: 1264, role: "fortress", starClass: "yellowDwarf", type: "Луна / Крепость", tithe: "Аптус Не", loyalty: "Серые Рыцари", population: "Засекречено", desc: "Запретная цитадель Ордена Серых Рыцарей и сокровенный архив Ордо Маллеус на орбите Сатурна." },
  { id: "armageddon", name: "Армагеддон", sub: "Сегментум Solar", x: 1595, y: 1125, role: "hive", key: true, starClass: "orangeDwarf", type: "Мир-улей", tithe: "Экзактус Экстремис", loyalty: "Империум (оспаривается)", population: "~100 миллиардов", eraStates: { m41: "intact", m42: "besieged" }, eraStatus: { m41: "Третья война за Армагеддон", m42: "Демоническое вторжение и вечная осада" }, desc: "Индустриальный гигант, не знающий мира: после трёх войн с орками варп-штормы M42 принесли на его пепельные равнины орды Кхорна." },
  { id: "necromunda", name: "Некромунда", sub: "Сегментум Solar", x: 1295, y: 1345, role: "hive", starClass: "yellowDwarf", type: "Мир-улей", tithe: "Экзактус Экстремис", loyalty: "Империум / Имперские Кулаки", population: "Свыше 100 миллиардов", desc: "Исполинские ульи-шпили, возвышающиеся над токсичными пепельными пустошами; неиссякаемый источник рекрутов и снаряжения." },
  { id: "ophelia", name: "Офелия VII", sub: "Сегментум Solar", x: 1525, y: 1390, role: "shrine", key: true, starClass: "whiteStar", type: "Кардинальский мир", tithe: "Аптус Не", loyalty: "Адепта Сороритас", population: "Десятки миллиардов", desc: "Второй по святости соборный мир Империума и оплот Конвента Санкторум Сестёр Битвы." },
  { id: "cthonia", name: "Хтония", sub: "Сегментум Solar", x: 1502, y: 1235, role: "lost", lost: true, starClass: "redDwarf", type: "Разрушенный мир", tithe: "Пердита", loyalty: "Нет", population: "0", desc: "Разрушенная прародина XVI Легиона — ныне мёртвое поле астероидов и мрачное напоминание об Ереси." },
  { id: "vraks", name: "Вракс Прайм", sub: "Сегментум Solar", x: 1215, y: 1120, role: "fortress", starClass: "orangeDwarf", type: "Мир-арсенал (карантин)", tithe: "Пердита", loyalty: "Инквизиция", population: "Карантин", desc: "Бывший мир-склад Департаменто Муниторум, превращённый семнадцатилетней осадой в выжженную окопную пустыню." },
  { id: "inwit", name: "Инвит", sub: "Сегментум Solar", x: 1650, y: 1030, role: "fortress", starClass: "blueGiant", type: "Ледяной мир-крепость", tithe: "Аптус Не", loyalty: "Имперские Кулаки", population: "Сотни миллионов", desc: "Суровая ледяная прародина Рогала Дорна и главный вербовочный мир Имперских Кулаков." },

  // Segmentum Obscurus
  { id: "cadia", name: "Кадия", sub: "Сегментум Obscurus", x: 1285, y: 745, role: "fortress", key: true, starClass: "whiteStar", type: "Мир-крепость", tithe: "Экзактус Экстремис", loyalty: "Империум", population: "850 млн (M41) / Расколота (M42)", eraStates: { m41: "fortified", m42: "lost" }, eraStatus: { m41: "Кадийские Врата держат Око Ужаса", m42: "Планета расколота · Планета пала раньше Гвардии" }, desc: "Величайший бастион у Кадийских Врат. В M41 миллионы солдат держали здесь вахту на пороге Ока Ужаса; в конце 999.M41 падение Чёрной Крепости раскололо мир, породив Великий Разлом." },
  { id: "agripinaa", name: "Агрипинаа", sub: "Сегментум Obscurus", x: 1350, y: 690, role: "forge", starClass: "orangeDwarf", type: "Мир-кузница", tithe: "Аптус Не", loyalty: "Адептус Механикус", population: "Миллиарды", eraStates: { m41: "intact", m42: "besieged" }, desc: "Прифронтовая кузница у Кадийских Врат, день и ночь ковавшая оружие для защиты сектора." },
  { id: "fenris", name: "Фенрис", sub: "Сегментум Obscurus", x: 1475, y: 540, role: "fortress", key: true, starClass: "whiteStar", type: "Мир смерти / Орден", tithe: "Аптус Не", loyalty: "Космические Волки", population: "~3.4 миллиона", desc: "Скованный льдами и огненными разломами мир-цитадель Космических Волков и крепости Клык." },
  { id: "prospero", name: "Просперо", sub: "Сегментум Obscurus", x: 1625, y: 555, role: "lost", lost: true, starClass: "redGiant", type: "Мёртвый мир", tithe: "Пердита", loyalty: "Запретная зона", population: "0", desc: "Сожжённая прародина Тысячи Сынов — стеклянные руины Тизки под багровым небом." },
  { id: "medusa", name: "Медуза", sub: "Сегментум Obscurus", x: 1120, y: 460, role: "forge", key: true, starClass: "redDwarf", type: "Мир-крепость / Орден", tithe: "Аптус Не", loyalty: "Железные Руки", population: "Кочевые кланы", desc: "Суровый вулканический мир-кузница с бродячими кланами-крепостями Железных Рук." },
  { id: "vigilus", name: "Вигилус", sub: "Сегментум Obscurus", x: 1715, y: 740, role: "fortress", key: true, starClass: "orangeDwarf", type: "Мир-страж Прохода", tithe: "Экзактус", loyalty: "Империум (осада)", population: "Десятки миллиардов", eraStates: { m41: "intact", m42: "besieged" }, eraStatus: { m41: "Охраняемый торговый улей", m42: "Война Зверей · ключ к Нахмундскому проходу" }, desc: "Стратегический улей-крепость, запирающий Нахмундский проход — единственную стабильную артерию через Великий Разлом." },
  { id: "cypra_mundi", name: "Кипра Мунди", sub: "Сегментум Obscurus", x: 1190, y: 845, role: "shipyard", starClass: "blueGiant", type: "Штаб флота сегментума", tithe: "Аптус Не", loyalty: "Имперский Флот", population: "Миллиарды", desc: "Главная военно-морская крепость Сегментума Обскурус, база линейных флотов." },
  { id: "vostroya", name: "Востроя", sub: "Сегментум Obscurus", x: 1785, y: 485, role: "forge", starClass: "whiteStar", type: "Индустриальный мир", tithe: "Экзактус", loyalty: "Империум", population: "Десятки миллиардов", eraStates: { m41: "intact", m42: "warpCut" }, desc: "Промышленный мир-мануфактория, славящийся Первенцами Вострои." },
  { id: "mordian", name: "Мордия", sub: "Сегментум Obscurus", x: 1580, y: 420, role: "hive", starClass: "redDwarf", type: "Мир-улей", tithe: "Экзактус", loyalty: "Империум", population: "Миллиарды", eraStates: { m41: "intact", m42: "besieged" }, desc: "Приливно захваченный мир вечной ночи и железной дисциплины Железной Гвардии." },
  { id: "scarus", name: "Сектор Скарус", sub: "Сегментум Obscurus", x: 1020, y: 865, role: "hive", starClass: "yellowDwarf", type: "Имперский субсектор", tithe: "Солютус", loyalty: "Империум", population: "Сотни миллиардов", desc: "Густонаселённый сектор на южном фланге Обскуруса, прославленный походами Инквизиции." },
  { id: "calixis", name: "Сектор Каликсида", sub: "Сегментум Obscurus", x: 860, y: 690, role: "beacon", starClass: "yellowDwarf", type: "Сектор (Сцинтилла)", tithe: "Солютус", loyalty: "Империум", population: "Сотни миллиардов", desc: "Сектор Каликсида и его столица Сцинтилла — врата к просторам Коронуса и Звёздам Гало." },
  { id: "gothic", name: "Сектор Готик", sub: "Сегментум Obscurus", x: 1530, y: 860, role: "shipyard", starClass: "blueGiant", type: "Флотский сектор", tithe: "Солютус", loyalty: "Имперский Флот", population: "Миллиарды", desc: "Арена великих пустотных сражений Двенадцатого Чёрного Крестового похода." },

  // Segmentum Pacificus
  { id: "hydraphur", name: "Гидрафур", sub: "Сегментум Pacificus", x: 845, y: 1215, role: "shipyard", key: true, starClass: "blueGiant", type: "Штаб флота сегментума", tithe: "Аптус Не", loyalty: "Имперский Флот", population: "Миллиарды", desc: "Морской оплот Сегментума Пацификус и центр соборных флотилий западных марок." },
  { id: "sabbat", name: "Миры Саббат", sub: "Сегментум Pacificus", x: 650, y: 1070, role: "shrine", starClass: "yellowDwarf", type: "Театр крестового похода", tithe: "Солютус", loyalty: "Империум", population: "Сотни миллиардов", desc: "Древний кластер святых миров, освобождённый в кровопролитном Крестовом походе Миров Саббат." },
  { id: "macharia", name: "Махария", sub: "Сегментум Pacificus", x: 685, y: 1445, role: "shrine", starClass: "yellowDwarf", type: "Святыня / Столица", tithe: "Аптус Не", loyalty: "Империум", population: "Миллиарды", desc: "Столица великих завоеваний Лорда Солара Махария на западном рубеже." },
  { id: "stygies", name: "Стигия VIII", sub: "Сегментум Pacificus", x: 965, y: 1035, role: "forge", starClass: "orangeDwarf", type: "Мир-кузница", tithe: "Аптус Не", loyalty: "Адептус Механикус", population: "Миллиарды", desc: "Скрытный мир-кузница ксенаритов, известный запретными изысканиями." },
  { id: "lucius", name: "Люций", sub: "Сегментум Pacificus", x: 760, y: 1320, role: "forge", starClass: "whiteStar", type: "Полый мир-кузница", tithe: "Аптус Не", loyalty: "Адептус Механикус", population: "Миллиарды", desc: "Полая технопланета с искусственным солнцем внутри, знаменитая легионом титанов Легио Асторум." },

  // Segmentum Tempestus
  { id: "bakka", name: "Бакка", sub: "Сегментум Tempestus", x: 1625, y: 1715, role: "shipyard", key: true, starClass: "blueGiant", type: "Штаб флота сегментума", tithe: "Аптус Не", loyalty: "Имперский Флот", population: "Миллиарды", desc: "Главная база Имперского Флота Сегментума Темпестус, прикрывающая южные рубежи." },
  { id: "krieg", name: "Криг", sub: "Сегментум Tempestus", x: 1335, y: 1635, role: "fortress", key: true, starClass: "redDwarf", type: "Мир смерти", tithe: "Аптус (полки)", loyalty: "Корпус Смерти Крига", population: "Подземные бункеры", desc: "Радиоактивная пустошь искупления, непрерывно поставляющая Империуму самые стойкие осадные полки." },
  { id: "tallarn", name: "Талларн", sub: "Сегментум Tempestus", x: 1475, y: 1585, role: "agri", starClass: "orangeDwarf", type: "Пустынный мир", tithe: "Солютус", loyalty: "Империум", population: "Сотни миллионов", desc: "Опустошённый вирусными бомбами Ереси пустынный мир, родина прославленных танковых пустынных рейдеров." },
  { id: "graia", name: "Грайя", sub: "Сегментум Tempestus", x: 1770, y: 1640, role: "forge", starClass: "orangeDwarf", type: "Мир-кузница", tithe: "Аптус Не", loyalty: "Адептус Механикус", population: "Миллиарды", desc: "Мир-кузница мобильных орбитальных корон и непоколебимых скитариев." },
  { id: "deliverance", name: "Деливеранс", sub: "Сегментум Tempestus", x: 1225, y: 1790, role: "fortress", starClass: "whiteDwarf", type: "Луна / Орден", tithe: "Аптус Не", loyalty: "Гвардия Ворона", population: "Десятки миллионов", desc: "Мрачная луна-крепость Шпиля Ворона, высящаяся над миром Киавар." },
  { id: "nocturne", name: "Ноктюрн", sub: "Сегментум Tempestus", x: 1945, y: 1745, role: "forge", starClass: "redGiant", type: "Вулканический мир / Орден", tithe: "Аптус Не", loyalty: "Саламандры", population: "Десятки миллионов", desc: "Мир огня, тектонических бурь и искусных мастеров-кузнецов Ордена Саламандр." },

  // Ultima Segmentum
  { id: "macragge", name: "Макрагг", sub: "Ультима Сегментум", x: 2495, y: 1560, role: "capital", key: true, starClass: "yellowDwarf", type: "Столица Ультрамара", tithe: "Аптус Не", loyalty: "Ультрамарины", population: "Миллиарды", desc: "Сияющая столица Пятисот Миров Ультрамара и крепость-монастырь Геры, оплот возрождённого Примарха Робаута Жиллимана." },
  { id: "calth", name: "Калт", sub: "Ультима Сегментум", x: 2565, y: 1505, role: "agri", starClass: "blueGiant", type: "Подземный мир Ультрамара", tithe: "Аптус Не", loyalty: "Ультрамар", population: "Миллиарды", desc: "Мир с отравленным солнцем, чьи жители со времён Ереси возвели величественные подземные пещеры-города." },
  { id: "kar_duniash", name: "Кар Дуниаш", sub: "Ультима Сегментум", x: 2295, y: 1320, role: "shipyard", key: true, starClass: "blueGiant", type: "Штаб флота сегментума", tithe: "Аптус Не", loyalty: "Имперский Флот", population: "Миллиарды", desc: "Исполинские верфи и главный адмиралтейский штаб Ультима Сегментум." },
  { id: "baal", name: "Баал", sub: "Ультима Сегментум", x: 2685, y: 1125, role: "fortress", key: true, starClass: "redGiant", type: "Мир смерти / Орден", tithe: "Аптус Не", loyalty: "Кровавые Ангелы", population: "Племена", eraStates: { m41: "intact", m42: "besieged" }, eraStatus: { m41: "Цитадель Кровавых Ангелов", m42: "Опустошение Баала · ставка Регента Нигилуса" }, desc: "Радиоактивный пустынный мир Кровавых Ангелов, переживший вторжение флота-улья Левиафан и ставший опорой Империума Нигилус." },
  { id: "ryza", name: "Риза", sub: "Ультима Сегментум", x: 2150, y: 1185, role: "forge", starClass: "orangeDwarf", type: "Мир-кузница", tithe: "Аптус Не", loyalty: "Адептус Механикус", population: "Миллиарды", desc: "Мастера плазменного оружия, отражающие бесконечные орочьи Вааагх! на восточных рубежах." },
  { id: "metalica", name: "Металлика", sub: "Ультима Сегментум", x: 2375, y: 1085, role: "forge", starClass: "whiteStar", type: "Мир-кузница", tithe: "Аптус Не", loyalty: "Адептус Механикус", population: "Миллиарды", desc: "Стерильный металлический мир без единой живой травинки — эталон чистоты Омниссии." },
  { id: "valhalla", name: "Валхалла", sub: "Ультима Сегментум", x: 2635, y: 615, role: "fortress", starClass: "whiteDwarf", type: "Ледяной мир", tithe: "Солютус", loyalty: "Империум", population: "Миллиарды", eraStates: { m41: "intact", m42: "warpCut" }, desc: "Ледяная планета в северном Ультима, подарившая Империуму легендарные полки Ледяных Воинов." },
  { id: "catachan", name: "Катачан", sub: "Ультима Сегментум", x: 2165, y: 1410, role: "agri", starClass: "yellowDwarf", type: "Мир смерти (джунгли)", tithe: "Аптус (полки)", loyalty: "Империум", population: "Миллионы", desc: "Самый смертоносный мир джунглей в галактике, где каждое растение и хищник убивает мгновенно." },
  { id: "chogoris", name: "Чогорис", sub: "Ультима Сегментум", x: 2360, y: 635, role: "fortress", starClass: "yellowDwarf", type: "Феодальный мир / Орден", tithe: "Аптус Не", loyalty: "Белые Шрамы", population: "Сотни миллионов", eraStates: { m41: "intact", m42: "besieged" }, desc: "Бескрайние степи и горная цитадель Куан-Чжоу, родина стремительных Белых Шрамов." },
  { id: "badab", name: "Бэдэб Прайм", sub: "Ультима Сегментум", x: 2055, y: 925, role: "pirate", starClass: "redDwarf", type: "Опальный мир Мальстрима", tithe: "Пердита", loyalty: "Оспаривается", population: "Руины", desc: "Бывшая столица тирана Луфта Гурона на самой кромке Мальстрима." },
  { id: "nostramo", name: "Нострамо", sub: "Ультима Сегментум", x: 2815, y: 935, role: "lost", lost: true, starClass: "whiteDwarf", type: "Уничтоженный мир", tithe: "Пердита", loyalty: "Призрак VIII Легиона", population: "0", desc: "Осколки вечно тёмной родины Конрада Кёрза и Повелителей Ночи на восточной окраине." }
];

const ROUTES = [
  ["terra", "mars", "stable"], ["terra", "luna", "stable"], ["terra", "titan", "stable"],
  ["terra", "armageddon", "stable"], ["terra", "necromunda", "stable"], ["terra", "ophelia", "stable"],
  ["terra", "hydraphur", "stable"], ["terra", "bakka", "stable"], ["terra", "cadia", "stable"],
  ["terra", "cypra_mundi", "stable"], ["cadia", "agripinaa", "stable"], ["cadia", "cypra_mundi", "stable"],
  ["cadia", "fenris", "unstable"], ["cadia", "medusa", "unstable"], ["cadia", "scarus", "stable"],
  ["scarus", "calixis", "stable"], ["cypra_mundi", "gothic", "stable"], ["gothic", "vigilus", "unstable"],
  ["armageddon", "inwit", "stable"], ["armageddon", "vigilus", "unstable"], ["armageddon", "ryza", "stable"],
  ["vigilus", "fenris", "unstable"], ["vigilus", "vostroya", "perilous"], ["vigilus", "badab", "perilous"],
  ["fenris", "prospero", "unstable"], ["fenris", "mordian", "stable"], ["mordian", "vostroya", "stable"],
  ["vostroya", "chogoris", "unstable"], ["chogoris", "valhalla", "unstable"],
  ["hydraphur", "sabbat", "stable"], ["hydraphur", "macharia", "stable"], ["hydraphur", "stygies", "stable"],
  ["hydraphur", "lucius", "stable"], ["hydraphur", "necromunda", "stable"],
  ["necromunda", "tallarn", "stable"], ["tallarn", "krieg", "stable"], ["krieg", "deliverance", "stable"],
  ["tallarn", "bakka", "stable"], ["ophelia", "bakka", "stable"], ["bakka", "graia", "stable"],
  ["graia", "nocturne", "stable"], ["graia", "catachan", "stable"], ["catachan", "kar_duniash", "stable"],
  ["ryza", "kar_duniash", "stable"], ["ryza", "metalica", "stable"], ["metalica", "badab", "unstable"],
  ["kar_duniash", "macragge", "stable"], ["macragge", "calth", "stable"], ["macragge", "nocturne", "stable"],
  ["macragge", "baal", "unstable"], ["baal", "nostramo", "perilous"], ["baal", "valhalla", "perilous"]
];

const LABELS = [
  { id: "lb_g1", text: "← К ЗВЁЗДАМ ГАЛО", x: 380, y: 420, size: 18 },
  { id: "lb_g2", text: "ЗВЁЗДЫ УПЫРЕЙ →", x: 3140, y: 280, size: 18 },
  { id: "lb_g3", text: "ВОСТОЧНЫЙ ПРЕДЕЛ →", x: 3250, y: 1220, size: 18 },
  { id: "lb_g4", text: "↓ ЮЖНЫЕ ОКРАИНЫ ТЕМПЕСТУС", x: 1620, y: 2070, size: 17 }
];

const CHRONICLE = [
  { id: "ch_1", date: "745.M41", era: "m41", global: true, targetId: "macragge", title: "Первая Тиранидская война", text: "Флот-улей Бегемот остановлен на полярных крепостях Макрагга ценой гибели Первой роты Ультрамаринов." },
  { id: "ch_2", date: "901.M41", era: "m41", global: true, targetId: "badab", title: "Бадабская война", text: "Мятеж Астральных Когтей у Мальстрима подавлен; выжившие отступники уходят в вихрь как Красные Корсары." },
  { id: "ch_3", date: "998.M41", era: "m41", global: true, targetId: "armageddon", title: "Третья война за Армагеддон", text: "Газгкулл Трака обрушивает величайший Вааагх! на миры-ульи Армагеддона." },
  { id: "ch_4", date: "999.M41", era: "m41", global: true, targetId: "cadia", title: "13-й Чёрный Крестовый поход", text: "Падение Чёрной Крепости раскалывает Кадию; пилоны гаснут, и варп прорывается в реальность." },
  { id: "ch_div", divider: true, title: "ЦИКАТРИКС МАЛЕДИКТУМ · РОЖДЕНИЕ ВЕЛИКОГО РАЗЛОМА" },
  { id: "ch_5", date: "001.M42", era: "m42", global: true, targetId: "terra", title: "Ночь Тёмного Тронопрестола", text: "Астрономикон гаснет на 33 дня; демонические легионы штурмуют Львиные Врата Императорского Дворца." },
  { id: "ch_6", date: "002.M42", era: "m42", global: true, targetId: "macragge", title: "Возвращение Примарха и Крестовый поход Индомитус", text: "Робаут Жиллиман провозглашает Крестовый поход Индомитус, выводя флоты Примарис на спасение Империума." },
  { id: "ch_7", date: "005.M42", era: "m42", global: true, targetId: "baal", title: "Опустошение Баала", text: "Ордены крови удерживают Баал против флота-улья Левиафан; Командор Данте назначен Регентом Империума Нигилус." },
  { id: "ch_8", date: "012.M42", era: "m42", global: true, targetId: "vigilus", title: "Война за Вигилус", text: "Кровопролитное сражение за Нахмундский проход — единственную артерию, связывающую Санктус и Нигилус." }
];

export function buildImperiumGalaxyAtlas() {
  return {
    width: W,
    height: H,
    sectors: [{
      id: "sec_imp",
      name: "Галактика Империума",
      subtitle: "Cartographia Imperialis · Пять Сегментумов · M41 / M42",
      desc: "Обзорная астрографическая проекция Галактики Человечества от Святой Терры и Сегментума Солар до Ультима Сегментум и Звёзд Упырей. Переключайте эпоху вверху экрана (M41 До Трещины ↔ M42 Индомитус), чтобы увидеть рождение Великого Разлома и изменение судеб ключевых миров.",
      poly: [
        [280, 620], [920, 220], [2080, 210], [3180, 420],
        [3420, 1080], [3260, 1740], [2380, 2020], [1220, 2060], [360, 1620]
      ]
    }],
    subsectors: SEGMENTUMS,
    zones: ZONES,
    worlds: WORLDS,
    routes: ROUTES.map((r, i) => ({ id: `imp_rt_${i}`, a: r[0], b: r[1], kind: r[2], note: "" })),
    labels: LABELS,
    pos: {},
    flags: {},
    ships: {},
    plan: null,
    jump: null,
    visual: {
      preset: "imperial",
      starDensity: 1.35,
      nebulaGain: 1.05,
      spiralGain: 1.18,
      bloom: 1.05,
      tilt: 54,
      yaw: -26,
      grid: true,
      seed: 40042,
      galacticOverlay: true
    },
    eras: [
      {
        id: "m41",
        code: "M41",
        label: "До Трещины",
        riftIntensity: 0.24,
        beaconGain: 1.35,
        nihilus: false,
        desc: "999.M41 — Последний год перед падением Кадии. Астрономикон сияет над всей галактикой, Кадийские Врата ещё держат Око Ужаса."
      },
      {
        id: "m42",
        code: "M42",
        label: "Индомитус",
        riftIntensity: 1.15,
        beaconGain: 0.72,
        nihilus: true,
        desc: "Эпоха Индомитус — Цикатрикс Маледиктум расколол Империум на Санктус и Нигилус; Кадия пала, Вигилус и Армагеддон пылают."
      }
    ],
    activeEra: "m42",
    chronicle: CHRONICLE
  };
}

/** Устанавливает (или переключается на) отдельный слот «Галактика Империума» без потери текущего сектора. */
export async function installImperiumGalaxyPreset() {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Только Мастер может развернуть обзорную карту Галактики Империума.");
    return false;
  }
  const existing = listAtlasEntries(rawEnvelope(), { isGM: true }).find(e => e.id === SLOT_ID);
  if (existing) {
    setActiveAtlas(existing.id);
    D.sel = null;
    D.edit = false;
    CB.refresh();
    return true;
  }
  const A = buildImperiumGalaxyAtlas();
  await createSectorAtlas({
    id: SLOT_ID,
    name: "Галактика Империума",
    subtitle: "M41 / M42 · Пять Сегментумов",
    width: W,
    height: H,
    presetKey: "imperium_galaxy",
    withContour: false
  });
  await saveAtlasById(SLOT_ID, A, { name: "Галактика Империума", presetKey: "imperium_galaxy" });
  setActiveAtlas(SLOT_ID);
  D.sel = { kind: "world", id: "terra" };
  D.eraId = "m42";
  D.edit = false;
  CB.refresh();
  ui.notifications?.info("Развёрнут обзорный атлас «Галактика Империума (M41 / M42)» — переключение обратно в ваш сектор доступно в списке сверху.");
  return true;
}
