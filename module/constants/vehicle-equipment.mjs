// module/constants/vehicle-equipment.mjs
// Библиотека «Снаряжение техники» (компендиум vehicle-equipment).
// Тип предмета — vehicleGear. Редкость (R) хранится в system.availability.

import { applyCatalogOverlay } from "./catalog/apply-catalog.mjs";
import { HR_DAEMON_SHELL_EQUIPMENT } from "./houserule-daemon-shells.mjs";

const IMG = "systems/warhammer-dbc/assets/actor-icons/vehicle.svg";

const DEF_FX = {
  apFront: 0, apSide: 0, apRear: 0, apAll: 0, apVsDaemons: 0, apVsLaserCover: 0,
  spdMod: 0, manoeuvreMod: 0, swerveMod: 0, sizeModHit: 0, rangedHitPenalty: 0,
  deflector: 0, deflectorDaemonic: false, holoField: false, nightShield: false,
  warded: false, haywireImmune: false, terrainMod: 0, trackCritMod: 0,
  ignoreWheelSpdDmg: false, extraArmourSave: 0, fireResistBonus: 0,
  ramDamageType: "", ramPen: 0, ramBonusDice: 0, ramBonusFlat: 0, ramNoDodgeBonus: false,
  commandBonus: 0, repairBonus: 0, fearRating: 0,
  sizeMod: 0, structureMod: 0, flickerfield: false, dozerDeflect: false, mineAblative: 0,
  autonomousStat: 0, spdDamageReduce: 0, wsMod: 0, bsMod: 0, unnaturalSMod: 0,
  skillBonuses: [], grantTraits: []
};

const G = (name, r, description, opts = {}) => {
  const o = typeof opts === "string" ? { book: opts } : (opts || {});
  const book = o.book || "machines";
  const source = o.source || (book === "throne" ? "Книга Трона Revised, гл. V, стр. 183" : "DoomBC Machines");
  return {
    name,
    type: "vehicleGear",
    img: IMG,
    system: {
      book,
      source,
      houserule: o.houserule || "",
      category: o.category || (book === "throne" ? "throne" : "general"),
      compatible: o.compatible || "",
      availability: r,
      quality: "common",
      active: true,
      description,
      notes: "",
      effects: { ...DEF_FX, skillBonuses: [], grantTraits: [], ...(o.effects || {}) }
    }
  };
};

const _VEHICLE_EQUIPMENT = [
  G("Камуфляжная сетка / Camo Netting", -1,
    "Тесты на маскировку этой машины в местности, под которую сетка создана, получают бонус +30. Чтобы нацепить или снять сетку, экипаж тратит 5 минут работы. Когда машина двигается быстрее SPD или оказывается под огнём, камуфляжная сетка уничтожается.",
    { effects: { skillBonuses: [{ skill: "stealth", value: 30, cond: "Маскировка машины на подходящей местности" }] } }),
  G("Прожектор / Searchlight", 0,
    "Испускает узкий луч света (считается как шаблон Spray), освещая цели во тьме. Раз в Ход командир или стрелок могут за свободное действие направить его на цель, на которую нацелилось одно из орудий машины."),
  G("Дымовые Мортирки / Smoke Launchers", 0,
    "Два блока мортирок с дымовыми гранатами. Водитель может как часть движения разместить 6 шаблонов Smoke (10) где угодно на пути машины, чтобы они касались машины в любой момент Хода хотя бы краем шаблона. Перезарядка мортирок возможна лишь снаружи машины и занимает 3 полных действия."),
  G("Бульдозерный Отвал / Dozer Blade", 1,
    "Тяжёлый отвал прикрывает ходовую с фронта и расчищает путь через трудный ландшафт. Уменьшает штраф Трудного Ландшафта на 10. Когда машина получает попадание в Шасси со Лба, бросьте 1d10 — на 5+ это попадание в корпус.",
    { effects: { terrainMod: 10, dozerDeflect: true } }),
  G("Запенённые Колёса / Foamed Wheels", 1,
    "Шины сделаны из цельного блока пенорезины. Машина не получает обычного штрафа к SPD от Колёсной Ходовой из-за непоглощённого урона в Ходовую.",
    { compatible: "Колёсная техника", effects: { ignoreWheelSpdDmg: true } }),
  G("Шипы / Spikes", 1,
    "Копья и лезвия на лобовой броне. Персонажи не получают обычный бонус +20 на Уклонение от Тарана этой машины. Урон от Тарана становится R и получает Pen 2.",
    { effects: { ramDamageType: "rending", ramPen: 2, ramNoDodgeBonus: true } }),
  G("Распылители / Sprinklers", 1,
    "Система пожаротушения: +20 на тесты тушения Пожара, тушения Горящих членов экипажа/пассажиров и тесты, чтобы не Загореться во время Пожара.",
    { effects: { fireResistBonus: 20 } }),
  G("Защита Гусениц / Track Guards", 1,
    "Щитки разнесённой брони прикрывают гусеницы. Критические Эффекты в Ходовую получают модификатор −2.",
    { compatible: "Гусеничная техника", effects: { trackCritMod: -2 } }),
  G("Вокс Кастер / Vox Caster", 1,
    "Установленный вокс-кастер позволяет Командиру или лидеру отряда пассажиров отдавать команды другим машинам."),
  G("Отстреливаемые Люки / Blast-Out Hatches", 2,
    "Люки и дверцы можно отстрелить пироболтами. Когда машина уничтожается, в ней Пожар или она терпит Крушение, экипаж и пассажиры могут покинуть её, как если бы у машины был Трейт Open Topped. После срабатывания машина остаётся без люков и дверей до полного ремонта."),
  G("Дополнительное Бронирование / Extra Armour", 2,
    "Дополнительные пластины защищают экипаж и топливоводы. Когда Крит. Эффект вызывает штрафы для экипажа или Пожар, бросьте 1d10 — на 5+ экипаж игнорирует эффект, а Пожар не начинается.",
    { effects: { extraArmourSave: 5 } }),
  G("Ракета Охотник-Убийца / Hunter Killer Missile", 2,
    "Труба с самонаводящейся ракетой. Командир, Водитель или Стрелок могут свободным действием навести её на любую цель в своём обзоре и выстрелить — ракета стреляет сама с BS 35 и попадает сверху (игнорируя укрытия без крыши и поражая машины в крышу), с профилем крак-ракеты. Перезарядка трубы занимает 10 Ходов и возможна только снаружи машины. Сама ракета реквизируется с R 1."),
  G("Минный Плуг / Mine Plow", 2,
    "Вынесенный вперёд плуг вспахивает землю перед машиной, подрывая мины. Мины, через которые машина проезжает, наносят попадание по лобовой броне, а не днищу. Даёт +20 аблативной Структуры против мин. Также даёт те же эффекты, что и Бульдозерный Отвал.",
    { effects: { terrainMod: 10, dozerDeflect: true, mineAblative: 20 } }),
  // ── Снаряжение Дредноутов (DoomBC Machines) ───────────────────────────────
  G("Саркофаг Дредноута / Dreadnought Sarcophagus", 4,
    "Герметичная капсула жизнеобеспечения интернированного героя Астартес. Защищает пилота от вакуума, ядов и биологических угроз; при разрушении шасси саркофаг выдерживает 10 непоглощаемого урона до гибели пилота.",
    { category: "dreadnought", compatible: "Дредноуты" }),
  G("Система Гибернации / Hibernation Pod", 3,
    "Крио-стазисная система сна между битвами. Замедляет распад Рассудка Дредноута и даёт +20 к тестам W при пробуждении от долгого сна.",
    { category: "dreadnought", compatible: "Дредноуты", effects: { skillBonuses: [{ skill: "wp", value: 20, cond: "Пробуждение от долгого сна Дредноута" }] } }),
  G("Дополнительная Броня Дредноута / Dreadnought Extra Armour", 3,
    "Усиленные керамитовые плиты на корпус и саркофаг: +4 AP ко Лбу и +2 AP к Бортам; на 5+ (1d10) отменяет штрафы экипажу и Пожар от Крит-эффекта.",
    { category: "dreadnought", compatible: "Дредноуты", effects: { apFront: 4, apSide: 2, extraArmourSave: 5 } }),
  G("Поисковый Авгур Дредноута / Dreadnought Augur Array", 3,
    "Тактический сканер-авгур шагохода: +20 на Awareness и обнаружение скрытых врагов в 150 м, игнорирует дым, тьму и слабый свет.",
    { category: "dreadnought", compatible: "Дредноуты", effects: { skillBonuses: [{ skill: "awareness", value: 20, cond: "Сканер-авгур (150 м, игнор дыма/тьмы)" }] } }),
  // ── Техника Серых Рыцарей (Книга Трона Revised, гл. V, стр. 183) ──────────
  G("Aegis Pattern / Паттерн Эгида", 5,
    "Опция для Громовых Ястребов. Наделяет десантный корабль трейтом Warded, заменяет бортовые болтеры на Psycannon, а батарею «Адский Удар» — на батарею ракет «Удар Разума». Для стрельбы из бортовых псипушек достаточно оператора/наводчика с Psyker или экипажа Серых Рыцарей.",
    { book: "throne", category: "throne", compatible: "Громовой Ястреб", effects: { warded: true, grantTraits: ["Warded"] } }),
  G("Vortimer Pattern / Паттерн Вортимер", 5,
    "Опция для Секача и Лэнд Рейдера. На Секаче заменяет основное орудие на спаренную Тяжёлую Псипушку (Twin-Linked Heavy Psycannon) + Warded; на Лэнд Рейдере сохраняет основное орудие и добавляет «Целеуказатель Прометей» + Warded. Для стрельбы из псипушек достаточно наводчика-псайкера или экипажа Серых Рыцарей.",
    { book: "throne", category: "throne", compatible: "Секач, Лэнд Рейдер", effects: { warded: true, grantTraits: ["Warded"] } }),
  G("Blessed / Благословенная", 4,
    "Модификация техники. Даёт трейт Warded и +5 AP против атак Демонов, Демонического оружия и оружия со свойством Tainted.",
    { book: "throne", category: "throne", compatible: "Техника", effects: { warded: true, apVsDaemons: 5, grantTraits: ["Warded"] } }),
  G("Truesilver Armour / Истинносеребряная Броня", 4,
    "Модификация техники. При рукопашной атаке, касании корпуса или начале Хода в базовом контакте псайкер или демон (1/Раунд) проходит тест W−20 (+20 иммунным к Нестабильности, без автоуспеха) или получает 1d10 непогл. E Dmg (Sanctified) и Отравление (действует и на демонов) на Провалы Раундов (макс. 5).",
    { book: "throne", category: "throne", compatible: "Техника" }),
  G("Warp Stabilization Field / Поле Стабилизации Варпа", 5,
    "Модификация техники Размером 3+. Активация/деактивация Полным действием; держится до 10 Раундов, охлаждение 10 мин. Сфера радиусом 12 м: Демоны в Истинной Форме при входе проходят встречный Inf+0 vs Inf+0 командира (или W−30 при Inf < 50); прямые психосилы/Феноны/Прорывы через границу теряют 3 эPR (гаснут при 0); Непрямые проходят свободно. Сфера имеет AP 15 и 40 аблативных Ран против Force/Sanctified/Warp Weapon и Высших Демонов/Демон-Принцев; перегрузка чинится за 1 смену (Tech-Use−20). При наезде на Демона в Истинной Форме смещает его в сторону при провале теста входа.",
    { book: "throne", category: "throne", compatible: "Техника (Размер 3+)", effects: { apVsDaemons: 15, warded: true } })
];

export const VEHICLE_EQUIPMENT = [
  ...applyCatalogOverlay(_VEHICLE_EQUIPMENT, { pack: "vehicle-equipment" }),
  ...HR_DAEMON_SHELL_EQUIPMENT
];
