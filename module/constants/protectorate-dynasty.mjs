// ════════════════════════════════════════════════════════════════════════
//  КОНСТАНТЫ ДИНАСТИИ И НАСЛЕДИЯ ПРОТЕКТОРАТА («Книга Крови и Патента»)
//  Чистый модуль без зависимости от runtime Foundry.
// ════════════════════════════════════════════════════════════════════════

export const DYNASTY_RENOWN = Object.freeze({
  disgraced:  { key: "disgraced",  label: "Опальный дом",       color: "#d86a6a", icon: "fa-skull",        desc: "Клеймо позора или банкротства тяготеет над именем Дома." },
  obscure:    { key: "obscure",    label: "Малоизвестный род",  color: "#9aa8bd", icon: "fa-seedling",     desc: "Молодая или скромная династия, лишь заявляющая о себе." },
  rising:     { key: "rising",     label: "Восходящая звезда",  color: "#69b8ff", icon: "fa-arrow-trend-up", desc: "О дерзких делах Дома всё чаще шепчутся в портах сектора." },
  respected:  { key: "respected",  label: "Уважаемый дом",      color: "#9ab38a", icon: "fa-shield-halved",desc: "Слову и векселям Династии доверяют гильдии и флот." },
  pillar:     { key: "pillar",     label: "Столп Сектора",      color: "#e2c26e", icon: "fa-landmark",     desc: "Влияние Дома сравнимо с великими благородными родами сектора." },
  legendary:  { key: "legendary",  label: "Легенда Сегментума", color: "#f6df98", icon: "fa-crown",        desc: "Имя Династии вписано золотом в хроники всего Сегментума." }
});

export const DYNASTY_CREEDS = Object.freeze({
  none:       { key: "none",       label: "Не выбран (свободный путь)", color: "#9aa8bd", icon: "fa-compass",     desc: "Династия не придерживается жёсткой доктрины.", fx: {} },
  dogmatic:   { key: "dogmatic",   label: "Догматик (Воля Трона)",      color: "#e2c26e", icon: "fa-sun",         desc: "Непоколебимая верность Империуму и Экклезиархии (+2 Порядка/цикл).", fx: { orderDrift: 2 } },
  iconoclast: { key: "iconoclast", label: "Схизматик (Милость и Свобода)", color: "#4ed69a", icon: "fa-dove",     desc: "Прагматичное человеколюбие, покровительство колонистам (+4 базовый Порядок, +1 внимание Ордосов).", fx: { orderBaseMod: 4, scrutiny: 1 } },
  pragmatic:  { key: "pragmatic",  label: "Прагматик (Закон Прибыли)",  color: "#69b8ff", icon: "fa-coins",       desc: "Холодный расчёт, монополии и торговая хватка (+1 ФП, +5% к контрактам).", fx: { pfMod: 1, contractBonus: 0.05 } },
  pioneer:    { key: "pioneer",    label: "Первопроходец Фронтира",     color: "#7dd6c2", icon: "fa-map-location-dot", desc: "Жажда открытий за границами карт (+10 к разведке систем).", fx: { surveyBonus: 10 } },
  crusader:   { key: "crusader",   label: "Завоеватель и Капер",        color: "#e09a52", icon: "fa-swords",      desc: "Военная доблесть, частные армады и трофеи (+8 к обороне миров).", fx: { defBonus: 8 } },
  heretical:  { key: "heretical",  label: "Тень Ереси (Запретный путь)", color: "#d84a6a", icon: "fa-eye",        desc: "Тайные сделки с запретными силами (+2 ФП, но +2 внимание Ордосов и −2 Порядка/цикл).", fx: { pfMod: 2, scrutiny: 2, orderDrift: -2 } }
});

export const DYNASTY_LEGACY_KINDS = Object.freeze({
  origin:    { key: "origin",    label: "Наследие крови",     color: "#e2c26e", icon: "fa-dna" },
  triumph:   { key: "triumph",   label: "Триумф и подвиг",    color: "#4ed69a", icon: "fa-trophy" },
  tradition: { key: "tradition", label: "Традиция Дома",      color: "#69b8ff", icon: "fa-landmark-dome" },
  vow:       { key: "vow",       label: "Клятва и завет",     color: "#c78cf0", icon: "fa-scroll" },
  stain:     { key: "stain",     label: "Тень / Проклятие",   color: "#d86a6a", icon: "fa-skull-crossbones" }
});

export const DYNASTY_LEGACY_PRESETS = Object.freeze([
  {
    key: "custom",
    label: "— Своя запись Наследия —",
    kind: "origin",
    title: "",
    era: "",
    desc: "",
    pfMod: 0, orderDrift: 0, defBonus: 0, surveyBonus: 0, scrutiny: 0, raidRisk: 0
  },
  {
    key: "pioneerBlood",
    label: "Кровь Первооткрывателей (+10 разведка, +1 ФП)",
    kind: "origin",
    title: "Кровь Первооткрывателей",
    era: "Эпоха основания",
    desc: "Поколения картографов и смелых штурманов передают тайные лоции сквозь неизведанный космос.",
    pfMod: 1, orderDrift: 0, defBonus: 0, surveyBonus: 10, scrutiny: 0, raidRisk: 0
  },
  {
    key: "navyHeritage",
    label: "Школа Имперского Флота (+10 оборона)",
    kind: "tradition",
    title: "Флотская династическая школа",
    era: "Вековая традиция",
    desc: "Офицеры Дома воспитаны по уставам Бэттлфлита; орбитальная оборона и дисциплина экипажей безупречны.",
    pfMod: 0, orderDrift: 1, defBonus: 10, surveyBonus: 0, scrutiny: 0, raidRisk: 0
  },
  {
    key: "waaaghSlayers",
    label: "Победители Пустотного Вааагх! (+1 ФП, +8 оборона)",
    kind: "triumph",
    title: "Победители Пустотного Вааагх!",
    era: "Летопись славы",
    desc: "Флот Династии разбил орду зеленокожих на подступах к сектору, заслужив вечный почёт Имперского Флота.",
    pfMod: 1, orderDrift: 1, defBonus: 8, surveyBonus: 0, scrutiny: 0, raidRisk: 0
  },
  {
    key: "guildPatronage",
    label: "Покровители Торговых Гильдий (+2 ФП)",
    kind: "tradition",
    title: "Покровители Торговых Гильдий",
    era: "Золотой век Дома",
    desc: "Вековые доли в хартиях вольных портов и банкирских домах приносят стабильный доход.",
    pfMod: 2, orderDrift: 0, defBonus: 0, surveyBonus: 0, scrutiny: 0, raidRisk: 0
  },
  {
    key: "ancestralVow",
    label: "Завет Основателя (клятва / сюжетная цель)",
    kind: "vow",
    title: "Завет Основателя",
    era: "Наказ потомкам",
    desc: "Последняя воля первого Лорд-Капитана обязывает Дом найти утраченный мир-реликварий и вернуть его Империуму.",
    pfMod: 0, orderDrift: 1, defBonus: 0, surveyBonus: 5, scrutiny: 0, raidRisk: 0
  },
  {
    key: "inquisitionShadow",
    label: "Тень Инквизиции (+2 Ордосы, +1 ФП)",
    kind: "stain",
    title: "Тень былой ереси",
    era: "Тёмная страница",
    desc: "Один из предков заключил запретную сделку в глубинах Пространства; Ордосы до сих пор присматривают за Домом.",
    pfMod: 1, orderDrift: -1, defBonus: 0, surveyBonus: 0, scrutiny: 2, raidRisk: 0
  },
  {
    key: "corsairVendetta",
    label: "Кровная вендетта корсаров (+1 риск налётов)",
    kind: "stain",
    title: "Вендетта пустотных корсаров",
    era: "Проклятие трактов",
    desc: "Уничтоженный предками пиратский барон поклялся мстить до седьмого колена — рейдеры охотятся за знамёнами Дома.",
    pfMod: 0, orderDrift: -1, defBonus: 0, surveyBonus: 0, scrutiny: 0, raidRisk: 1
  }
]);

export const LINEAGE_STATUSES = Object.freeze({
  reigning:  { key: "reigning",  label: "Правящий",          color: "#e2c26e", icon: "fa-crown" },
  heir:      { key: "heir",      label: "Наследник",         color: "#4ed69a", icon: "fa-star" },
  regent:    { key: "regent",    label: "Регент / Советник", color: "#69b8ff", icon: "fa-scale-balanced" },
  deceased:  { key: "deceased",  label: "Почивший предок",   color: "#9aa8bd", icon: "fa-monument" },
  missing:   { key: "missing",   label: "Пропал в Варпе",    color: "#c78cf0", icon: "fa-hurricane" },
  disgraced: { key: "disgraced", label: "Изгнан / Опала",    color: "#d86a6a", icon: "fa-ban" },
  rival:     { key: "rival",     label: "Претендент",        color: "#e09a52", icon: "fa-bolt" }
});

export const HEIRLOOM_CATEGORIES = Object.freeze({
  relic:   { key: "relic",   label: "Реликвия / Археотех", color: "#e2c26e", icon: "fa-gem" },
  regalia: { key: "regalia", label: "Регалия Патента",     color: "#f6df98", icon: "fa-certificate" },
  vessel:  { key: "vessel",  label: "Легендарный корабль", color: "#69b8ff", icon: "fa-rocket" },
  estate:  { key: "estate",  label: "Родовое владение",    color: "#9ab38a", icon: "fa-chess-rook" },
  archive: { key: "archive", label: "Тайный архив / Лоции",color: "#c78cf0", icon: "fa-book-skull" },
  trophy:  { key: "trophy",  label: "Военный трофей",      color: "#e09a52", icon: "fa-trophy" }
});

export const HEIRLOOM_STATUSES = Object.freeze({
  held:    { key: "held",    label: "В сокровищнице", color: "#e2c26e", active: true },
  wielded: { key: "wielded", label: "При Владыке",    color: "#4ed69a", active: true },
  pledged: { key: "pledged", label: "В залоге",       color: "#e09a52", active: false },
  lost:    { key: "lost",    label: "Утрачена",       color: "#d86a6a", active: false }
});

export function defaultDynastyState() {
  return {
    founded: "",
    homeworld: "",
    founder: "",
    currentHead: "",
    heir: "",
    flagship: "",
    renown: "respected",
    creed: "none",
    history: "",
    gmSecrets: "",
    legacies: [],
    lineage: [],
    heirlooms: []
  };
}
