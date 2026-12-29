// ════════════════════════════════════════════════════════════════════════
//  Библиотека Техники (Warhammer DBC) — компендиум-Actor «vehicles».
//  Статблоки машин из DoomBC_Machines.pdf и «Книги Техники Аэльдари».
//  Заводится ready-хуком (см. warhammer-dbc.mjs) неразрушающе по имени.
//
//  ОРУДИЯ и ЧЕРТЫ резолвятся из компендиумов «vehicle-weapons» и
//  «vehicle-traits» по имени (гибко, по EN-подстроке) и вкладываются копиями;
//  места (stations) создаются из списка crew, орудия привязываются к первому
//  месту своей роли. Отсутствующее оружие/черта пропускается с предупреждением.
//
//  Формат записи оружия: { w:"EN name", role, mount, hArc, vArc, std?, alt? }
//    alt: [ "EN name", ... ] — альтернативы на том же разъёме (не осн. комплект).
//  crew: ["driver","gunner",...] или { role, n } для нескольких мест/пассажиров.
// ════════════════════════════════════════════════════════════════════════

import { AELDARI_BOOK_VEHICLES } from "./aeldari-vehicles-book.mjs";
import { HR_DAEMON_SHELL_VEHICLES } from "./houserule-daemon-shells.mjs";
import { MECHANICUM_VEHICLES } from "./mechanicum-arsenal.mjs";
import { NECRON_VEHICLES } from "./necrons/vehicles.mjs";

const FOLDER_FACTION = {
  "Гражданские": "civilian",
  "Гвардия": "imperial-guard",
  "Легионы": "astartes",
  "Хаос": "chaos",
  "Демонические Машины": "daemon-engine",
  "Дредноуты": "dreadnought",
  "Механикус": "mechanicus",
  "Орудийные Платформы": "emplacements",
  "Азуриане": "asuryani",
  "Друкхари": "drukhari",
  "Арлекины": "harlequins",
  "Экзодиты": "exodites",
  "Некронтир": "necrons",
  "Некроны": "necrons"
};

// Строитель записи машины.
const V = (folder, name, o) => ({
  name, folder,
  system: {
    book: o.book || "machines",
    source: o.source || "DoomBC Machines",
    houserule: o.houserule || "",
    faction: o.faction || FOLDER_FACTION[folder] || "",
    subfaction: o.subfaction || folder || "",
    dimensions: o.dimensions || "",
    lore: o.lore || "",
    factionRules: o.factionRules || [],
    specialRules: o.specialRules || [],
    options: o.options || [],
    variants: o.variants || [],
    availableEquipment: o.availableEquipment || [],
    vehicleClass: o.cls || "",
    vehicleType: o.vtype || "other",
    origin: o.origin || "",
    commander: "",
    manoeuvrability: o.man ?? 0,
    operate: o.operate ?? 0,
    size: o.size ?? 0,
    chassis: {
      type: o.chassis?.type || "tracked",
      spd: o.chassis?.spd ?? 0,
      spdDamage: 0, manoeuvreDamage: 0,
      strength: o.chassis?.strength ?? 0, unnaturalS: o.chassis?.unnaturalS ?? 0
    },
    armour: { front: o.ap?.[0] ?? 0, side: o.ap?.[1] ?? 0, rear: o.ap?.[2] ?? 0 },
    structure: { value: o.struct ?? 0, max: o.struct ?? 0, critical: 0 },
    ammoReloads: 10,
    availability: o.r ?? 0,
    notes: o.notes || "",
    gmNotes: ""
  },
  // «сырые» описания для сид-хука (резолв в предметы/места):
  _crew: o.crew || [],
  _traits: o.traits || [],
  _weapons: o.weapons || [],
  _gear: o.gear || [],
  _rarity: o.r ?? 0
});

const GUARD    = "Гвардия";
const LEGION   = "Легионы";
const CHAOS    = "Хаос";
const DAEMON   = "Демонические Машины";
const DREAD    = "Дредноуты";
const MECH     = "Механикус";
const PLATFORM = "Орудийные Платформы";
const CIV      = "Гражданские";

const _VEHICLE_LIBRARY = [
  // ─────────────── ГРАЖДАНСКИЕ МАШИНЫ (5) ───────────────
  V(CIV, "Гражданский автомобиль / Groundcar", {
    cls: "Наземный транспорт", vtype: "transport", r: -2,
    chassis: { type: "wheeled", spd: 18 }, man: 10, ap: [8, 6, 6], struct: 12, size: 1,
    crew: ["driver", { role: "passenger", n: 3 }],
    traits: ["Enclosed"], weapons: [],
    lore: "Гражданский. Типовой колёсный транспорт миров-ульев и цивилизованных планет."
  }),
  V(CIV, "Тяжёлый грузовик / Cargo Hauler", {
    cls: "Грузовик", vtype: "transport", r: -2,
    chassis: { type: "wheeled", spd: 12 }, man: -10, ap: [12, 10, 8], struct: 24, size: 3,
    crew: ["driver", { role: "passenger", n: 16 }],
    traits: ["Enclosed", "Rugged"], weapons: [],
    lore: "Гражданский. Массивный колёсный или полугусеничный грузовик для перевозки грузов и персонала."
  }),
  V(CIV, "Гражданский мотоцикл / Civilian Bike", {
    cls: "Мотоцикл", vtype: "transport", r: -2,
    chassis: { type: "wheeled", spd: 25 }, man: 20, ap: [6, 4, 4], struct: 8, size: 0,
    crew: ["driver", { role: "passenger", n: 1 }],
    traits: ["Fast", "Open Topped"], weapons: [],
    lore: "Гражданский. Лёгкий двухколёсный мотоцикл курьеров и уличных банд."
  }),
  V(CIV, "Гражданский скиммер / Speeder Car", {
    cls: "Скиммер", vtype: "skimmer", r: 1,
    chassis: { type: "skimmer", spd: 24 }, man: 15, ap: [10, 8, 8], struct: 14, size: 1,
    crew: ["pilot", { role: "passenger", n: 3 }],
    traits: ["Enclosed", "Fast"], weapons: [],
    lore: "Гражданский. Антигравитационный спидер шпилей знати и магистратов."
  }),
  V(CIV, "Планетарный чёлн / Lighter Shuttle", {
    cls: "Чёлн", vtype: "aircraft", r: 1,
    chassis: { type: "plane", spd: 40 }, man: 0, ap: [18, 16, 14], struct: 32, size: 4,
    crew: ["pilot", "copilot", { role: "passenger", n: 24 }],
    traits: ["Enclosed", "Sealed", "Voidcraft"], weapons: [],
    lore: "Гражданский. Орбитально-атмосферный грузопассажирский челнок."
  }),

  // ─────────────── ГВАРДИЯ: авиация и сверхтяжёлые ───────────────
  V(GUARD, "Валькирия / Valkyrie", {
    cls: "Валькирия", vtype: "aircraft", r: 3,
    chassis: { type: "plane", spd: 55 }, man: 15, ap: [30, 26, 22], struct: 45, size: 4,
    crew: ["pilot", "gunner", { role: "passenger", n: 12 }],
    traits: ["Enclosed", "VTOL", "Sealed"],
    weapons: [
      { w: "Multilaser", role: "pilot", mount: "hull", hArc: "Лоб", vArc: "—", std: true, alt: ["Lascannon"] },
      { w: "Heavy Bolter", role: "gunner", mount: "sponson", hArc: "Борта ×2", vArc: "—", std: true }
    ],
    lore: "Аэронавтика / Гвардия. Штурмовой десантный транспорт вертикального взлёта; несет 12 бойцов, грави-сброс и 2 ракетных блока."
  }),
  V(GUARD, "Бомбардировщик «Мародёр» / Marauder", {
    cls: "Мародёр", vtype: "aircraft", r: 4,
    chassis: { type: "plane", spd: 60 }, man: -5, ap: [34, 30, 26], struct: 65, size: 5,
    crew: ["pilot", "copilot", "gunner", "gunner"],
    traits: ["Enclosed", "Reinforced Armour", "Sealed", "Super-Heavy"],
    weapons: [
      { w: "Twin Lascannon", role: "pilot", mount: "hull", hArc: "Лоб", vArc: "—", std: true },
      { w: "Twin Heavy Bolter", role: "gunner", mount: "turret", hArc: "360°", vArc: "—", std: true }
    ],
    lore: "Аэронавтика. Тяжёлый стратегический бомбардировщик Имперского Флота; бомбоотсек на 12 тяжёлых авиабомб."
  }),
  V(GUARD, "Сверхтяжёлый танк «Бейнблейд» / Baneblade", {
    cls: "Бейнблейд", vtype: "tank", r: 5,
    chassis: { type: "tracked", spd: 8 }, man: -20, ap: [55, 45, 35], struct: 120, size: 5,
    crew: ["commander", "driver", "gunner", "gunner", "loader"],
    traits: ["Auto-Loader", "Ceramite Plating", "Damage Control", "Enclosed", "Heroic Presence", "Reinforced Armour", "Sealed", "Super-Heavy"],
    weapons: [
      { w: "Battle Cannon", role: "gunner", mount: "turret", hArc: "360°", vArc: "—", std: true },
      { w: "Demolisher Cannon", role: "gunner", mount: "hull", hArc: "Лоб", vArc: "—", std: true },
      { w: "Twin Heavy Bolter", role: "gunner", mount: "sponson", hArc: "Борта ×2", vArc: "—", std: true },
      { w: "Lascannon", role: "gunner", mount: "sponson", hArc: "Борта ×2", vArc: "—", std: true }
    ],
    lore: "Гвардия (Сверхтяжёлый). Легендарный 300-тонный сверхтяжёлый танк с орудием «Бейнблейд» (1200м, 6d10+14 X, Pen 12, Blast 15) и пушкой «Разрушитель» в корпусе."
  }),

  // ─────────────── ЛЕГИОНЫ / АСТАРТЕС: авиация, десант, спидеры ───────────────
  V(LEGION, "Громовой Ястреб / Thunderhawk Gunship", {
    cls: "Громовой Ястреб", vtype: "aircraft", r: 5,
    chassis: { type: "plane", spd: 65 }, man: 10, ap: [42, 36, 32], struct: 95, size: 5,
    crew: ["pilot", "copilot", "gunner", { role: "passenger", n: 30 }],
    traits: ["Ceramite Plating", "Damage Control", "Enclosed", "Heroic Presence", "VTOL", "Reinforced Armour", "Sealed", "Voidcraft", "Super-Heavy"],
    weapons: [
      { w: "Battle Cannon", role: "pilot", mount: "hull", hArc: "Лоб (Турболазер/Пушка)", vArc: "—", std: true },
      { w: "Lascannon", role: "gunner", mount: "sponson", hArc: "Крылья ×2", vArc: "—", std: true },
      { w: "Twin Heavy Bolter", role: "gunner", mount: "turret", hArc: "×4", vArc: "—", std: true }
    ],
    lore: "Астартес. Основной орбитально-атмосферный десантный штурмовик (30 космодесантников или 15 терминаторов)."
  }),
  V(LEGION, "Штормовой Ворон / Stormraven Gunship", {
    cls: "Штормовой Ворон", vtype: "aircraft", r: 4,
    chassis: { type: "plane", spd: 60 }, man: 15, ap: [36, 32, 28], struct: 60, size: 4,
    crew: ["pilot", "gunner", { role: "passenger", n: 12 }],
    traits: ["Ceramite Plating", "Enclosed", "VTOL", "Sealed", "Voidcraft"],
    weapons: [
      { w: "Twin Assault Cannon", role: "gunner", mount: "turret", hArc: "360°", vArc: "—", std: true, alt: ["Twin Lascannon", "Twin Plasma Cannon"] },
      { w: "Twin Heavy Bolter", role: "pilot", mount: "hull", hArc: "Лоб", vArc: "—", std: true, alt: ["Twin Multimelta"] }
    ],
    lore: "Астартес. Ударный десантный катер (12 Астартес + 1 Дредноут на кормовых захватах)."
  }),
  V(LEGION, "Десантная Капсула / Drop Pod", {
    cls: "Десантная Капсула", vtype: "transport", r: 3,
    chassis: { type: "immobile", spd: 0 }, man: 0, ap: [32, 32, 32], struct: 30, size: 3,
    crew: [{ role: "passenger", n: 10 }],
    traits: [{ name: "Autonomous", rating: 35, rating2: 35, rating3: 35 }, "Ceramite Plating", "Enclosed", "Immobile", "Orbital Deployment", "Sealed"],
    weapons: [
      { w: "Storm Bolter", role: "gunner", mount: "turret", hArc: "360°", vArc: "—", std: true }
    ],
    lore: "Астартес. Орбитальная капсула прямого сброса: доставляет 10 космодесантников (или 1 Дредноут в модификации) сквозь плотный огонь ПВО."
  }),
  V(LEGION, "Лэнд Спидер / Land Speeder", {
    cls: "Лэнд Спидер", vtype: "skimmer", r: 3,
    chassis: { type: "skimmer", spd: 28 }, man: 20, ap: [22, 18, 16], struct: 22, size: 2,
    crew: ["pilot", "gunner"],
    traits: ["Fast", "Open Topped"],
    weapons: [
      { w: "Heavy Bolter", role: "gunner", mount: "pintle", hArc: "Лоб 180°", vArc: "—", std: true, alt: ["Heavy Flamer", "Multimelta", "Assault Cannon"] }
    ],
    lore: "Астартес. Быстрый разведывательный антиграв-скиммер, способный действовать с орбитального сброса."
  }),

  // ─────────────── ДРЕДНОУТЫ: Дередео и Левиафан ───────────────
  V(DREAD, "Дредноут «Дередео» / Deredeo Dreadnought", {
    cls: "Дередео", vtype: "walker", r: 5,
    chassis: { type: "walker", spd: 7, strength: 70, unnaturalS: 6 }, man: 0, ap: [38, 34, 24], struct: 52, size: 3,
    crew: ["pilot"],
    traits: ["Advanced Targeting", "Ceramite Plating", "Damage Control", "Enclosed", "Heroic Presence", "Multi-Targeter", "Reinforced Armour", "Sealed"],
    weapons: [
      { w: "Twin Autocannon", role: "pilot", mount: "hull", hArc: "Лоб (Анвилус)", vArc: "—", std: true, alt: ["Twin Lascannon", "Twin Plasma Cannon"] },
      { w: "Twin Heavy Bolter", role: "pilot", mount: "hull", hArc: "Корпус", vArc: "—", std: true, alt: ["Twin Heavy Flamer"] }
    ],
    lore: "Дредноут (Огневая поддержка / ПВО). Реликтовый шагоход с батареей Анвилус и щитом «Айолос» (опциональный купол-дефлектор 1–40/10)."
  }),
  V(DREAD, "Осадный Дредноут «Левиафан» / Leviathan Dreadnought", {
    cls: "Левиафан", vtype: "walker", r: 5,
    chassis: { type: "walker", spd: 6, strength: 85, unnaturalS: 10 }, man: -10, ap: [46, 40, 30], struct: 72, size: 3,
    crew: ["pilot"],
    traits: [{ name: "Atomantic Shielding", rating: 45 }, "Ceramite Plating", "Damage Control", "Enclosed", "Heroic Presence", "Reinforced Armour", "Sealed", "Siege"],
    weapons: [
      { w: "Twin Heavy Flamer", role: "pilot", mount: "hull", hArc: "Корпус ×2", vArc: "—", std: true },
      { w: "Melta Cannon", role: "pilot", mount: "hull", hArc: "Рука (Циклонич. мельта)", vArc: "—", std: true }
    ],
    lore: "Дредноут (Осадный). Сверхтяжёлый шагоход Тёмной Эры с Атомантическим щитом (1–45), осадным буром/когтем (3d10+S.b E, Pen 12, Wrecker 2) и ускоренным износом Рассудка пилота."
  }),

  // ─────────────── ДЕМОНИЧЕСКИЕ МАШИНЫ: Нургл и Кхорн ───────────────
  V(DAEMON, "Ползун Чумного Залпа / Plagueburst Crawler", {
    cls: "Чумной Ползун", vtype: "tank", r: 4,
    chassis: { type: "tracked", spd: 10 }, man: -5, ap: [42, 36, 30], struct: 60, size: 3,
    crew: ["driver"],
    traits: ["Ceramite Plating", { name: "Daemonic Possession", rating: 45 }, "Damage Control", "Enclosed", "Reinforced Armour", "Sealed", "Warded"],
    weapons: [
      { w: "Demolisher Cannon", role: "driver", mount: "hull", hArc: "Мортира Чумного Залпа", vArc: "—", std: true },
      { w: "Heavy Flamer", role: "driver", mount: "sponson", hArc: "Чумные Плеватели ×2", vArc: "—", std: true }
    ],
    lore: "Демоническая машина Нургла. Осадный чумной танк Гвардии Смерти с бульдозерным отвалом, мортирой с Toxic/Bane и демонической живучестью."
  }),
  V(DAEMON, "Владыка Черепов Кхорна / Khorne Lord of Skulls", {
    cls: "Владыка Черепов", vtype: "tank", r: 5,
    chassis: { type: "tracked", spd: 12, strength: 95, unnaturalS: 16 }, man: -10, ap: [52, 46, 38], struct: 135, size: 5,
    crew: ["commander"],
    traits: ["Ceramite Plating", { name: "Daemonic Possession", rating: 50 }, "Damage Control", "Enclosed", "Heroic Presence", "Onslaught", "Reinforced Armour", "Sealed", "Super-Heavy", "Warded"],
    weapons: [
      { w: "Demolisher Cannon", role: "commander", mount: "hull", hArc: "Черепометатель / Ихор-пушка", vArc: "—", std: true },
      { w: "Hades Gatling Cannon", role: "commander", mount: "turret", hArc: "Гадес-гатлинг", vArc: "—", std: true }
    ],
    lore: "Сверхтяжёлая демоническая машина Кхорна. Колоссальный бронзовый джаггернаут с Великим Секачом Кхорна (5d10+S.b R, Pen 14, Tearing, Wrecker 3) и котлами кипящей крови."
  }),

  // ─────────────── ГВАРДИЯ: разведка / лёгкие ───────────────
  V(GUARD, "Таурос", {
    cls: "Таурос", vtype: "transport", r: 0,
    chassis: { type: "wheeled", spd: 20 }, man: 15, ap: [16, 14, 14], struct: 20, size: 1,
    crew: ["driver", "gunner"],
    traits: ["Damage Control", "Fast", "Open Topped"],
    weapons: [
      { w: "Heavy Flamer", role: "gunner", mount: "pintle", hArc: "−60°..+60°", vArc: "−8°..+30°", std: true }
    ],
    lore: "Гвардия. Лёгкая колёсная машина разведки десантных полков, сбрасываемая с Валькирий. Стабилизированная Подвеска (Трудный Ландшафт как Малый Ход; 1d10 на 4+ игнор урона), Гальванические Двигатели (½ штрафа SPD от поломок Ходовой, электропитание/солнечные батареи)."
  }),

  V(GUARD, "Таурос Венатор", {
    cls: "Таурос", vtype: "transport", r: 1,
    chassis: { type: "wheeled", spd: 20 }, man: 10, ap: [20, 16, 16], struct: 25, size: 2,
    crew: ["driver", "gunner"],
    traits: ["Damage Control", "Fast", "Open Topped"],
    weapons: [
      { w: "Twin Multilaser", role: "gunner", mount: "turret", hArc: "360°", vArc: "−8°..+30°", std: true,
        alt: ["Twin Lascannon"] }
    ],
    lore: "Гвардия. Утяжелённый Таурос с собственным реактором и башенным орудием. Стабилизированная Подвеска, Гальванические Двигатели (реактор питает мультилазер)."
  }),

  V(GUARD, "Таурокс", {
    cls: "Таурокс", vtype: "transport", r: 1,
    chassis: { type: "tracked", spd: 15 }, man: 5, ap: [25, 20, 18], struct: 30, size: 3,
    crew: ["commander", "driver", "loader", { role: "passenger", n: 10 }],
    traits: ["Advanced Targeting", "Conductive Plating", "Enclosed", "Side Hatches"],
    weapons: [
      { w: "Twin Autocannon", role: "commander", mount: "turret", hArc: "360°", vArc: "−15°..+15°", std: true },
      { w: "Combi-Bolter", role: "commander", mount: "pintle", hArc: "−150°..+150°", vArc: "−35°..+90°",
        alt: ["Storm Bolter"] }
    ],
    lore: "Гвардия. Быстрый гусеничный транспорт; уступает Химере в броне и вездеходности, но быстрее. Квад-Траки (переброс тестов Трудного Ландшафта), Бойницы (по 1 в каждом борту, 90°), Зарядники (10 батзарядников в отсеке). Снаряжение по умолчанию: Track Guards."
  }),

  // ─────────────── ГВАРДИЯ: шагоходы ───────────────
  V(GUARD, "Десантный Часовой", {
    cls: "Часовой", vtype: "walker", r: 2,
    chassis: { type: "walker", spd: 11, strength: 55, unnaturalS: 4 }, man: 15, ap: [25, 15, 15], struct: 20, size: 2,
    crew: ["pilot"],
    traits: ["Conductive Plating", "Open Topped", "Orbital Deployment"],
    weapons: [
      { w: "Heavy Bolter", role: "pilot", mount: "hull", hArc: "фикс.", vArc: "—", std: true,
        alt: ["Heavy Flamer", "Autocannon", "Lascannon", "Multilaser", "Missile Launcher"] }
    ],
    lore: "Гвардия. Одноместный шагоход-разведчик десантных полков, высаживаемый с орбиты/Валькирий. Двигается и атакует как персонаж (S.b 9). Орбитальная Высадка. Оружие — в правой руке (выбор при реквизиции)."
  }),

  // ─────────────── ГВАРДИЯ: БМП / транспорт ───────────────
  V(GUARD, "Химера", {
    cls: "Химера", vtype: "transport", r: 1,
    chassis: { type: "tracked", spd: 13 }, man: 0, ap: [30, 22, 16], struct: 35, size: 3,
    crew: ["commander", "driver", "gunner", { role: "passenger", n: 12 }],
    traits: ["Amphibious", "Conductive Plating", "Enclosed", "Rugged", "Sealed"],
    weapons: [
      { w: "Multilaser", role: "commander", mount: "turret", hArc: "360°", vArc: "−8°..+25°", std: true,
        alt: ["Twin Heavy Bolter", "Autocannon", "Heavy Flamer"] },
      { w: "Heavy Bolter", role: "gunner", mount: "hull", hArc: "−25°..+25°", vArc: "−10°..+25°", std: true,
        alt: ["Heavy Flamer"] },
      { w: "Heavy Stubber", role: "commander", mount: "pintle", hArc: "360°", vArc: "−35°..+90°",
        alt: ["Combi-Bolter", "Storm Bolter"] }
    ],
    lore: "Гвардия. Основная БМП Гвардии и армий Хаоса. Огневой люк (до 2 пассажиров/расчёт стреляют из люка), Бойницы (по 3 в каждом борту, лазганы по умолчанию), Зарядники (10). Опции: Продв. Системы Управления (Advanced Targeting), Командная Химера (Command & Control, пасс. до 6)."
  }),

  V(GUARD, "Саламандра", {
    cls: "Саламандра", vtype: "transport", r: 1,
    chassis: { type: "tracked", spd: 20 }, man: 15, ap: [30, 18, 14], struct: 35, size: 2,
    crew: ["commander", "driver", "gunner", { role: "passenger", n: 1 }],
    traits: ["Amphibious", "Command & Control", "Conductive Plating", "Fast", "Open Topped", "Rugged"],
    weapons: [
      { w: "Autocannon", role: "commander", mount: "fixed", hArc: "−11°..+11°", vArc: "−3°..+24°", std: true,
        alt: ["Heavy Bolter", "Heavy Flamer"] }
    ],
    lore: "Гвардия. Лёгкая открытая разведмашина и командно-штабная (наводка артиллерии). Связист занимает пассажирское место. Быстрая, манёвренная."
  }),

  V(GUARD, "Самаритянин", {
    cls: "Самаритянин", vtype: "transport", r: 2,
    chassis: { type: "tracked", spd: 15 }, man: 0, ap: [25, 18, 16], struct: 35, size: 3,
    crew: ["driver", "gunner", { role: "passenger", n: 7 }],
    traits: ["Conductive Plating", "Enclosed", "Sealed"],
    weapons: [
      { w: "Heavy Bolter", role: "gunner", mount: "hull", hArc: "−25°..+25°", vArc: "−10°..+25°", std: true,
        alt: ["Heavy Flamer"] },
      { w: "Heavy Stubber", role: "driver", mount: "pintle", hArc: "−150°..+150°", vArc: "−35°..+90°",
        alt: ["Combi-Bolter", "Storm Bolter"] }
    ],
    lore: "Гвардия. Мобильный полевой госпиталь / эвакуация. Военврач, 2 санитара и 4 раненых — пассажиры. Мобильный Госпиталь (+10 Medicae, операции на Малом Ходу), Стазис-капсулы ×4 (−2 SPD за активную)."
  }),

  V(GUARD, "Адская Гончая", {
    cls: "Химера", vtype: "tank", r: 2,
    chassis: { type: "tracked", spd: 18 }, man: 10, ap: [30, 28, 16], struct: 30, size: 3,
    crew: ["commander", "driver", "gunner"],
    traits: ["Amphibious", "Conductive Plating", "Enclosed", "Fast", "Reinforced Armour", "Rugged", "Sealed", "Volatile"],
    weapons: [
      { w: "Inferno Cannon", role: "commander", mount: "turret", hArc: "360°", vArc: "−8°..+25°", std: true,
        alt: ["Chem Cannon", "Melta Cannon"] },
      { w: "Heavy Bolter", role: "gunner", mount: "hull", hArc: "−25°..+25°", vArc: "−10°..+25°",
        alt: ["Heavy Flamer"] },
      { w: "Heavy Stubber", role: "commander", mount: "pintle", hArc: "360°", vArc: "−35°..+90°",
        alt: ["Combi-Bolter", "Storm Bolter"] }
    ],
    lore: "Гвардия. Быстрый огнемётный танк для зачистки пехоты. Bane Wolf (Химическая Пушка), Devil Dog (Мельта-Пушка). Питание от Бака: урон в корму (1d10, 4+) пробивает бак — потеря зарядов, 7+ Пожар (для Инферно/Мельта); пустой бак снимает Volatile."
  }),

  V(GUARD, "Аурокс", {
    cls: "Аурокс", vtype: "transport", r: 2,
    chassis: { type: "tracked", spd: 15 }, man: 0, ap: [25, 25, 20], struct: 25, size: 3,
    crew: ["pilot", { role: "passenger", n: 10 }],
    traits: ["Advanced Controls", "Damage Control", "Enclosed", "Indestructible Chassis", "Sealed", "Side Hatches"],
    weapons: [
      { w: "Heavy Stubber", role: "pilot", mount: "pintle", hArc: "360°", vArc: "−35°..+90°", std: true,
        alt: ["Heavy Flamer", "Combi-Bolter", "Bolter", "Storm Bolter"] }
    ],
    lore: "Гвардия / Хаос. Основной БТР Великого Крестового Похода и Ереси, вытеснен Химерой; делит дизайн с Носорогом. Огневой люк. Опции: Керамитовая Броня, Двигатель Антиох (Fast, −10 Ман., ×2 штрафы SPD)."
  }),

  // ─────────────── ГВАРДИЯ: боевые танки ───────────────
  V(GUARD, "Боевой Танк Леман Русс", {
    cls: "Леман Русс", vtype: "tank", r: 2,
    chassis: { type: "tracked", spd: 12 }, man: -10, ap: [40, 32, 20], struct: 55, size: 3,
    crew: ["commander", "driver", "gunner", "loader", { role: "gunner", n: 2 }],
    traits: ["Conductive Plating", "Enclosed", "Ponderous", "Reinforced Armour", "Rugged", "Sealed"],
    weapons: [
      { w: "Battle Cannon", role: "commander", mount: "turret", hArc: "360°", vArc: "−8°..+22°", std: true,
        alt: ["Eradicator Nova Cannon", "Vanquisher Battle Cannon"] },
      { w: "Heavy Bolter", role: "gunner", mount: "hull", hArc: "−25°..+25°", vArc: "−10°..+25°", std: true,
        alt: ["Lascannon"] },
      { w: "Heavy Bolter", role: "gunner", mount: "sponson", hArc: "борт", vArc: "—",
        alt: ["Multimelta", "Plasma Cannon"] },
      { w: "Heavy Bolter", role: "gunner", mount: "sponson", hArc: "борт", vArc: "—",
        alt: ["Multimelta", "Plasma Cannon"] }
    ],
    lore: "Гвардия. Стандартный боевой танк — отличная лобовая броня и огневая мощь, прост в производстве и обучении. Варианты главного орудия: Искоренитель (Нова-Пушка) и Покоритель (охотник на танки). 2 спонсонных стрелка — при наличии спонсонов."
  }),

  V(GUARD, "Боевой Танк Леман Русс «Разрушитель»", {
    cls: "Леман Русс", vtype: "tank", r: 2,
    chassis: { type: "tracked", spd: 12 }, man: -15, ap: [40, 35, 25], struct: 55, size: 3,
    crew: ["commander", "driver", "gunner", "loader", { role: "gunner", n: 2 }],
    traits: ["Conductive Plating", "Enclosed", "Ponderous", "Reinforced Armour", "Rugged", "Sealed", "Siege"],
    weapons: [
      { w: "Demolisher Cannon", role: "commander", mount: "turret", hArc: "360°", vArc: "−8°..+22°", std: true,
        alt: ["Punisher Gatling Cannon", "Plasma Destroyer"] },
      { w: "Heavy Bolter", role: "gunner", mount: "hull", hArc: "−25°..+25°", vArc: "−10°..+25°", std: true,
        alt: ["Lascannon"] },
      { w: "Heavy Bolter", role: "gunner", mount: "sponson", hArc: "борт", vArc: "—",
        alt: ["Multimelta", "Plasma Cannon"] },
      { w: "Heavy Bolter", role: "gunner", mount: "sponson", hArc: "борт", vArc: "—",
        alt: ["Multimelta", "Plasma Cannon"] }
    ],
    lore: "Гвардия. Осадный паттерн Леман Русса: короткоствольные разрушительные орудия (Разрушитель/Каратель/Плазм-Разрушитель), толще борт/корма (35/25). Осадная (Siege). В этой книге у Русса два паттерна: стандартный и «Разрушитель»."
  }),

  // ─────────────── ГВАРДИЯ: артиллерия ───────────────
  V(GUARD, "Василиск", {
    cls: "Василиск", vtype: "artillery", r: 2,
    chassis: { type: "tracked", spd: 12 }, man: -5, ap: [30, 18, 14], struct: 40, size: 3,
    crew: ["commander", "driver", "gunner", "loader"],
    traits: ["Conductive Plating", "Open Topped"],
    weapons: [
      { w: "Earthshaker Cannon", role: "commander", mount: "fixed", hArc: "−2°..+2°", vArc: "0°..+59°", std: true },
      { w: "Heavy Bolter", role: "gunner", mount: "hull", hArc: "−25°..+25°", vArc: "−10°..+25°", alt: ["Heavy Flamer"] },
      { w: "Heavy Stubber", role: "driver", mount: "pintle", hArc: "−150°..+150°", vArc: "−35°..+90°", alt: ["Combi-Bolter", "Storm Bolter"] }
    ],
    lore: "Гвардия. Основная тяжёлая САУ; способна на бомбардировку и прямую наводку по танкам. Тяжёлая Артиллерия (не стреляет в Ход движения кроме Поворота на месте), Долет (снаряды летят Rng/Ход). Опции: Закрытая Кабина (Enclosed, +2 корма AP, −Open Topped, −500м Rng), Легион-версия."
  }),

  V(GUARD, "Медуза (САУ)", {
    cls: "Василиск", vtype: "artillery", r: 3,
    chassis: { type: "tracked", spd: 12 }, man: -5, ap: [30, 18, 14], struct: 40, size: 3,
    crew: ["commander", "driver", "gunner", "loader"],
    traits: ["Conductive Plating", "Open Topped"],
    weapons: [
      { w: "Medusa Siege Cannon", role: "commander", mount: "fixed", hArc: "−2°..+2°", vArc: "0°..+40°", std: true },
      { w: "Heavy Bolter", role: "gunner", mount: "hull", hArc: "−25°..+25°", vArc: "−10°..+25°", alt: ["Heavy Flamer"] },
      { w: "Heavy Stubber", role: "driver", mount: "pintle", hArc: "−150°..+150°", vArc: "−35°..+90°", alt: ["Combi-Bolter", "Storm Bolter"] }
    ],
    lore: "Гвардия. Тяжёлая осадная САУ на шасси Василиска — специалист по крепостям и укреплениям. Меньше дальность, чем у Василиска."
  }),

  V(GUARD, "Гидра", {
    cls: "Гидра", vtype: "artillery", r: 2,
    chassis: { type: "tracked", spd: 13 }, man: 0, ap: [30, 18, 16], struct: 35, size: 3,
    crew: ["commander", "driver", "gunner", "loader", { role: "gunner", n: 1 }],
    traits: ["Conductive Plating", "Open Topped"],
    weapons: [
      { w: "Hydra Flak Autocannon", role: "commander", mount: "turret", hArc: "360°", vArc: "0°..+80°", std: true,
        alt: ["Stormshard Mortar"] }
    ],
    lore: "Гвардия. Основная самоходная зенитка; выдаёт поток разрывных снарядов по авиации, эффективна и против лёгкой техники/пехоты. Связист — доп. место. На том же шасси/башне — САУ Виверна (Мортира Осколочный Шторм)."
  }),

  V(GUARD, "Виверна", {
    cls: "Гидра", vtype: "artillery", r: 2,
    chassis: { type: "tracked", spd: 13 }, man: 0, ap: [30, 18, 16], struct: 35, size: 3,
    crew: ["commander", "driver", "gunner", "loader"],
    traits: ["Conductive Plating", "Open Topped"],
    weapons: [
      { w: "Stormshard Mortar", role: "commander", mount: "turret", hArc: "360°", vArc: "0°..+80°", std: true }
    ],
    lore: "Гвардия. САУ на шасси Гидры для подавления укреплений ураганным огнём кассетных бомб (Мортира Осколочный Шторм)."
  }),

  V(GUARD, "Мантикора", {
    cls: "Мантикора", vtype: "artillery", r: 3,
    chassis: { type: "tracked", spd: 13 }, man: 0, ap: [30, 18, 16], struct: 35, size: 3,
    crew: ["commander", "driver", "gunner", "loader"],
    traits: ["Conductive Plating", "Enclosed", "Sealed"],
    weapons: [
      { w: "Manticore Launcher", role: "commander", mount: "turret", hArc: "360°", vArc: "0°..+45°", std: true }
    ],
    lore: "Гвардия. Ракетная САУ дальнего действия (4000 м). Ракеты по 5 т, перезарядка только с машины снабжения."
  }),

  V(GUARD, "Троянец", {
    cls: "Химера", vtype: "other", r: 1,
    chassis: { type: "tracked", spd: 13 }, man: 0, ap: [25, 18, 16], struct: 35, size: 3,
    crew: ["commander", "driver", "gunner"],
    traits: ["Conductive Plating", "Enclosed", "Sealed"],
    weapons: [
      { w: "Heavy Bolter", role: "gunner", mount: "hull", hArc: "−25°..+25°", vArc: "−10°..+25°", std: true, alt: ["Heavy Flamer"] },
      { w: "Heavy Stubber", role: "commander", mount: "pintle", hArc: "360°", vArc: "−35°..+90°", alt: ["Combi-Bolter", "Storm Bolter"] }
    ],
    lore: "Гвардия. Инженерный танк: помогает в полевом ремонте и заряжает тяжёлые боеприпасы. Подъёмник грузит до ½ боекомплекта главного орудия; склад на 15 боекомплектов не-сверхтяжёлой техники."
  }),

  // ═══════════════════════════ ЛЕГИОНЫ (Астартес; часто и Хаос) ═══════════════════════════
  V(LEGION, "Носорог", {
    cls: "Носорог", vtype: "transport", r: 2,
    chassis: { type: "tracked", spd: 15 }, man: 0, ap: [27, 27, 20], struct: 30, size: 3,
    crew: ["pilot", { role: "passenger", n: 10 }],
    traits: ["Advanced Controls", "Advanced Targeting", "Damage Control", "Enclosed", "Indestructible Chassis", "Legion", "Reinforced Armour", "Rugged", "Sealed", "Side Hatches"],
    weapons: [
      { w: "Combi-Bolter", role: "pilot", mount: "pintle", hArc: "360°", vArc: "−35°..+90°", std: true,
        alt: ["Storm Bolter", "Havoc Launcher"] }
    ],
    lore: "Легионы / Хаос. Основной БТР Астартес. Два разъёма в люке (пилот и пассажир). Неразрушимое Шасси, Саморемонт. Основа для Секача, Хищника, Вихря, Поборника."
  }),

  V(LEGION, "Секач", {
    cls: "Носорог", vtype: "tank", r: 2,
    chassis: { type: "tracked", spd: 15 }, man: 0, ap: [27, 27, 20], struct: 30, size: 3,
    crew: ["pilot", { role: "passenger", n: 6 }],
    traits: ["Advanced Controls", "Advanced Targeting", "Damage Control", "Enclosed", "Indestructible Chassis", "Legion", "Reinforced Armour", "Rugged", "Sealed", "Side Hatches"],
    weapons: [
      { w: "Twin Heavy Bolter", role: "pilot", mount: "turret", hArc: "360°", vArc: "−5°..+45°", std: true,
        alt: ["Twin Heavy Flamer", "Twin Lascannon", "Twin Assault Cannon"] }
    ],
    lore: "Легионы / Хаос. Носорог с башенным спаренным орудием и уменьшенным десантом (Razorback)."
  }),

  V(LEGION, "Хищник", {
    cls: "Хищник", vtype: "tank", r: 3,
    chassis: { type: "tracked", spd: 15 }, man: 0, ap: [37, 27, 20], struct: 40, size: 3,
    crew: ["driver", "gunner", { role: "gunner", n: 2 }],
    traits: ["Advanced Controls", "Advanced Targeting", "Auto-Loader", "Damage Control", "Enclosed", "Indestructible Chassis", "Legion", "Reinforced Armour", "Rugged", "Sealed"],
    weapons: [
      { w: "Predator Autocannon", role: "gunner", mount: "turret", hArc: "360°", vArc: "−15°..+28°", std: true,
        alt: ["Twin Lascannon"] },
      { w: "Heavy Bolter", role: "gunner", mount: "sponson", hArc: "борт", vArc: "—",
        alt: ["Heavy Flamer", "Lascannon"] },
      { w: "Heavy Bolter", role: "gunner", mount: "sponson", hArc: "борт", vArc: "—",
        alt: ["Heavy Flamer", "Lascannon"] },
      { w: "Combi-Bolter", role: "driver", mount: "pintle", hArc: "360°", vArc: "−35°..+90°",
        alt: ["Heavy Flamer", "Bolter", "Havoc Launcher"] }
    ],
    lore: "Легионы / Хаос. Основной боевой танк Астартес: башенная автопушка/спар. лазпушка + спонсоны."
  }),

  V(LEGION, "Поборник", {
    cls: "Носорог", vtype: "tank", r: 3,
    chassis: { type: "tracked", spd: 15 }, man: 0, ap: [39, 27, 20], struct: 40, size: 3,
    crew: ["driver", "gunner"],
    traits: ["Advanced Controls", "Advanced Targeting", "Auto-Loader", "Damage Control", "Enclosed", "Indestructible Chassis", "Legion", "Reinforced Armour", "Rugged", "Sealed", "Siege"],
    weapons: [
      { w: "Demolisher Cannon", role: "gunner", mount: "fixed", hArc: "−2°..+2°", vArc: "0°..+45°", std: true,
        alt: ["Vanquisher Battle Cannon"] }
    ],
    lore: "Легионы / Хаос. Осадный танк (Vindicator): корпусная Пушка Разрушитель. Осадная (Siege)."
  }),

  V(LEGION, "Вихрь", {
    cls: "Носорог", vtype: "artillery", r: 3,
    chassis: { type: "tracked", spd: 15 }, man: 0, ap: [27, 27, 20], struct: 35, size: 3,
    crew: ["driver", "gunner"],
    traits: ["Advanced Controls", "Advanced Targeting", "Auto-Loader", "Damage Control", "Enclosed", "Indestructible Chassis", "Legion", "Reinforced Armour", "Rugged", "Sealed"],
    weapons: [
      { w: "Helios Launcher", role: "gunner", mount: "turret", hArc: "360°", vArc: "0°..+55°", std: true,
        alt: ["Castellan Launcher"] }
    ],
    lore: "Легионы / Хаос. Ракетная САУ (Whirlwind) на шасси Носорога."
  }),

  V(LEGION, "Лэнд Рейдер", {
    cls: "Лэнд Рейдер", vtype: "tank", r: 4,
    chassis: { type: "tracked", spd: 15 }, man: 0, ap: [50, 50, 50], struct: 60, size: 4,
    crew: ["driver", "gunner", { role: "gunner", n: 2 }, { role: "passenger", n: 10 }],
    traits: ["Advanced Controls", "Advanced Targeting", "Assault Ramp", "Auto-Loader", { name: "Autonomous", rating: 50, rating2: 50, rating3: 50 }, "Command & Control", "Enclosed", "Indestructible Chassis", "Legion", "Multi-Targeter", "Reinforced Armour", "Sealed", "Side Hatches"],
    weapons: [
      { w: "Twin Heavy Bolter", role: "gunner", mount: "hull", hArc: "−21°..+21°", vArc: "−10°..+21°", std: true,
        alt: ["Twin Assault Cannon"] },
      { w: "Twin Lascannon", role: "gunner", mount: "sponson", hArc: "борт", vArc: "—", std: true },
      { w: "Twin Lascannon", role: "gunner", mount: "sponson", hArc: "борт", vArc: "—", std: true }
    ],
    lore: "Легионы / Хаос. Легендарный штурмовой танк-транспорт: спонсонные спар. лазпушки + корпусной спар. болтер. Броня 50 со всех сторон, Штурмовая Рампа, Автономная (50/50/50), +10 десанта."
  }),

  V(LEGION, "Спартанец", {
    cls: "Лэнд Рейдер", vtype: "tank", r: 5,
    chassis: { type: "tracked", spd: 15 }, man: 0, ap: [50, 50, 50], struct: 75, size: 4,
    crew: ["driver", "gunner", { role: "gunner", n: 2 }, { role: "passenger", n: 25 }],
    traits: ["Advanced Controls", "Advanced Targeting", "Assault Ramp", { name: "Autonomous", rating: 50, rating2: 50, rating3: 50 }, "Command & Control", "Enclosed", "Indestructible Chassis", "Legion", "Multi-Targeter", "Reinforced Armour", "Sealed", "Side Hatches", "Super-Heavy"],
    weapons: [
      { w: "Twin Heavy Bolter", role: "gunner", mount: "hull", hArc: "−21°..+21°", vArc: "−10°..+18°", std: true,
        alt: ["Twin Heavy Flamer"] },
      { w: "Quad Lascannon", role: "gunner", mount: "sponson", hArc: "борт", vArc: "—", std: true },
      { w: "Quad Lascannon", role: "gunner", mount: "sponson", hArc: "борт", vArc: "—", std: true }
    ],
    lore: "Легионы / Хаос. Сверхтяжёлый штурмовой транспорт: спонсонные счетверённые лазпушки, десант до 25. Сверхтяжёлая."
  }),

  // ═══════════════════════════ ХАОС ═══════════════════════════
  V(CHAOS, "СТэГ", {
    cls: "СТэГ", vtype: "transport", r: 1,
    chassis: { type: "wheeled", spd: 14 }, man: 10, ap: [25, 22, 16], struct: 30, size: 3,
    crew: ["commander", "driver", "gunner", { role: "passenger", n: 10 }],
    traits: ["Conductive Plating", "Enclosed", "Rugged", "Sealed"],
    weapons: [
      { w: "Autocannon", role: "gunner", mount: "turret", hArc: "360°", vArc: "−8°..+25°", std: true },
      { w: "Heavy Stubber", role: "commander", mount: "pintle", hArc: "360°", vArc: "−35°..+90°",
        alt: ["Combi-Bolter", "Storm Bolter"] }
    ],
    lore: "Хаос. Колёсный БТР Кровавого Договора и Сынов Сэка (Саббатские войны). Опция: Командная Машина (Command & Control, пасс. до 4)."
  }),

  V(CHAOS, "АТ-70 Разоритель", {
    cls: "АТ-70", vtype: "tank", r: 1,
    chassis: { type: "tracked", spd: 12 }, man: -10, ap: [35, 32, 20], struct: 40, size: 3,
    crew: ["commander", "driver", "gunner", "loader"],
    traits: ["Conductive Plating", "Enclosed", "Ponderous", "Reinforced Armour", "Rugged", "Sealed"],
    weapons: [
      { w: "Urdesh Cannon", role: "commander", mount: "turret", hArc: "360°", vArc: "−8°..+25°", std: true },
      { w: "Multilaser", role: "gunner", mount: "hull", hArc: "−25°..+25°", vArc: "−10°..+25°", std: true,
        alt: ["Heavy Bolter", "Heavy Flamer"] },
      { w: "Heavy Stubber", role: "commander", mount: "pintle", hArc: "360°", vArc: "−35°..+90°",
        alt: ["Combi-Bolter", "Storm Bolter"] }
    ],
    lore: "Хаос. Дешёвый танк Кровавого Договора/Сынов Сэка — во всём уступает Леман Руссу, но кузницы Урдеша штампуют их тысячами. Давят числом."
  }),

  // ── Авиация Хаоса ──
  V(CHAOS, "Адский Клинок", {
    cls: "Hell Blade", vtype: "aircraft", r: 2,
    chassis: { type: "plane", spd: 30 }, man: 30, ap: [20, 20, 20], struct: 20, size: 1,
    crew: ["pilot"],
    traits: ["Advanced Controls", "Advanced Targeting", "Enclosed", "Fast", "Sealed", "Vector Thrusters", "Voidcraft", "VTOL"],
    weapons: [
      { w: "Twin Hellstorm Autocannon", role: "pilot", mount: "hull", hArc: "−10°..+10°", vArc: "−10°..+10°", std: true },
      { w: "Twin Hellstorm Autocannon", role: "pilot", mount: "hull", hArc: "−10°..+10°", vArc: "−10°..+10°", std: true }
    ],
    lore: "Хаос — авиация. Знаменитый истребитель Хаоса, убийственно быстр и подвижен. Инфернальное Ядро — не нуждается в топливе/боеприпасах; Пространственный Скачок (варп-телепорт). В ядре — малый демон (оболочка для вселения демона посильнее: +10 BS, +5 A)."
  }),

  V(CHAOS, "Адский Коготь", {
    cls: "Hell Talon", vtype: "aircraft", r: 3,
    chassis: { type: "plane", spd: 25 }, man: 15, ap: [22, 22, 20], struct: 40, size: 3,
    crew: ["pilot", "gunner", "commander"],
    traits: ["Advanced Targeting", "Enclosed", "Fast", "Sealed", "Vector Thrusters", "Voidcraft", "VTOL"],
    weapons: [
      { w: "Twin Lascannon", role: "gunner", mount: "hull", hArc: "−15°..+15°", vArc: "−15°..+15°", std: true },
      { w: "Twin Hellstorm Autocannon", role: "gunner", mount: "hull", hArc: "−15°..+15°", vArc: "−15°..+15°", std: true,
        alt: ["Havoc Launcher"] }
    ],
    lore: "Хаос — авиация. Бомбардировщик-штурмовик на технологии Адского Клинка, крупнее и лучше вооружён. Инфернальное Ядро (малый демон, без топлива). Несёт бомбы для наземных целей."
  }),

  // ── Демон-движки (шагоходы; пилот — заточённый демон) ──
  V(DAEMON, "Осквернитель", {
    cls: "Осквернитель", vtype: "walker", r: 2,
    chassis: { type: "walker", spd: 10, strength: 85, unnaturalS: 6 }, man: 0, ap: [35, 35, 20], struct: 55, size: 3,
    crew: ["pilot"],
    traits: ["Conductive Plating", "Onslaught", { name: "Multi-Legged", rating: 6 }, "Reinforced Armour"],
    weapons: [
      { w: "Pincer Claw", role: "pilot", mount: "hull", hArc: "—", vArc: "—", std: true },
      { w: "Pincer Claw", role: "pilot", mount: "hull", hArc: "—", vArc: "—", std: true },
      { w: "Reaper Autocannon", role: "pilot", mount: "hull", hArc: "рука", vArc: "—", std: true,
        alt: ["Twin Heavy Flamer", "Havoc Launcher"] }
    ],
    lore: "Хаос — демон-движок. Шестиногий Defiler: 2 клешни + 2 руки со сменным оружием. Пилот — заточённый демон (+5 WS; WS/BS/A задаются ритуалом вселения). Штурм, Многоногая (6)."
  }),

  V(DAEMON, "Кузнизверг", {
    cls: "Кузнизверг", vtype: "walker", r: 2,
    chassis: { type: "walker", spd: 10, strength: 65, unnaturalS: 6 }, man: 0, ap: [35, 35, 20], struct: 35, size: 2,
    crew: ["pilot"],
    traits: ["Conductive Plating", { name: "Multi-Legged", rating: 4 }, "Onslaught", "Reinforced Armour"],
    weapons: [
      { w: "Paw", role: "pilot", mount: "hull", hArc: "—", vArc: "—", std: true },
      { w: "Paw", role: "pilot", mount: "hull", hArc: "—", vArc: "—", std: true },
      { w: "Hades Autocannon", role: "pilot", mount: "hull", hArc: "рука", vArc: "—", std: true,
        alt: ["Ectoplasma Cannon"] },
      { w: "Hades Autocannon", role: "pilot", mount: "hull", hArc: "рука", vArc: "—",
        alt: ["Ectoplasma Cannon"] }
    ],
    lore: "Хаос — демон-движок. Forgefiend: артиллерийская платформа, 2 руки (обязательно одинаковые) + пасть. Пилот-демон (+10 BS, Covering Fire, Storm of Lead). Штурм, Многоногая (4)."
  }),

  V(DAEMON, "Молотизверг", {
    cls: "Молотизверг", vtype: "walker", r: 2,
    chassis: { type: "walker", spd: 12, strength: 65, unnaturalS: 6 }, man: 10, ap: [35, 35, 20], struct: 35, size: 2,
    crew: ["pilot"],
    traits: ["Conductive Plating", { name: "Multi-Legged", rating: 6 }, "Onslaught", "Reinforced Armour"],
    weapons: [
      { w: "Daemon Power Fist", role: "pilot", mount: "hull", hArc: "—", vArc: "—", std: true,
        alt: ["Magma Cutters"] },
      { w: "Daemon Power Fist", role: "pilot", mount: "hull", hArc: "—", vArc: "—", std: true,
        alt: ["Magma Cutters"] }
    ],
    lore: "Хаос — демон-движок. Maulerfiend: штурмовой шагоход ближнего боя. Силовые кулаки или магма-резаки (прорезают переборки). Пилот-демон (+10 WS, Unarmed Master, Step Aside). Штурм, Многоногая (6)."
  }),

  V(DAEMON, "Адский Змий", {
    cls: "Адский Змий", vtype: "walker", r: 2,
    chassis: { type: "walker", spd: 6, strength: 65, unnaturalS: 6 }, man: 0, ap: [35, 35, 20], struct: 35, size: 3,
    crew: ["pilot"],
    traits: ["Conductive Plating", "Onslaught", "Vector Thrusters", "Voidcraft", "VTOL"],
    weapons: [
      { w: "Talons", role: "pilot", mount: "hull", hArc: "—", vArc: "—", std: true },
      { w: "Talons", role: "pilot", mount: "hull", hArc: "—", vArc: "—", std: true },
      { w: "Baleflamer", role: "pilot", mount: "pintle", hArc: "360°", vArc: "−90°..+90°", std: true,
        alt: ["Hades Autocannon"] }
    ],
    lore: "Хаос — демон-движок (летающий). Heldrake: крылатый ужас-штурмовик. Когти + пасть (Бедствогнемёт/Аид). Пилот-демон (+5 WS, +10 A, Operate(Aeronautica)+10). VTOL, Векторные Двигатели, Космолёт."
  }),

  // ── Пример одержимой обычной машины (ритуал Машинной Одержимости) ──
  V(DAEMON, "Одержимый Носорог", {
    cls: "Носорог", vtype: "transport", r: 3,
    chassis: { type: "tracked", spd: 15 }, man: 0, ap: [27, 27, 20], struct: 30, size: 3,
    crew: ["pilot", { role: "passenger", n: 10 }],
    traits: [{ name: "Daemonic Possession", rating: 15 }, "Conductive Plating", "Enclosed", "Indestructible Chassis", "Legion", "Reinforced Armour", "Rugged", "Sealed", "Side Hatches"],
    weapons: [
      { w: "Combi-Bolter", role: "pilot", mount: "pintle", hArc: "360°", vArc: "−35°..+90°", std: true,
        alt: ["Havoc Launcher"] }
    ],
    lore: "Хаос — одержимая машина. Носорог с вселённым демоном (Ритуал Машинной Одержимости). Демоническая Одержимость (15): колдовской щит-дефлектор 1–15 (обходится атаками, игнорирующими Daemonic), иммунитет к крит-эффектам экипажа, демон управляет всеми орудиями. Не требует топлива, оружие не тратит станд. боеприпасы. WS/BS/A демона задаются ритуалом; связан Владычеством."
  }),

  // ═══════════════════════════ ДРЕДНОУТЫ ═══════════════════════════
  // Рука рукопашная (со встроенным орудием) + рука стрелковая; Пинок ногами.
  V(DREAD, "Кастраферум", {
    cls: "Дредноут", vtype: "walker", r: 3,
    chassis: { type: "walker", spd: 7, strength: 75, unnaturalS: 7 }, man: 0, ap: [37, 37, 22], struct: 35, size: 2,
    crew: ["pilot"],
    traits: ["Damage Control", "Enclosed", "Indestructible Chassis", "Land Resupply", "Onslaught", "Reinforced Armour", "Rugged", "Sealed"],
    weapons: [
      { w: "Dreadnought Fist", role: "pilot", mount: "hull", hArc: "рука", vArc: "—", std: true,
        alt: ["Dreadnought Claw", "Dreadnought Chainfist", "Dreadnought Talons", "Power Scourge"] },
      { w: "Storm Bolter", role: "pilot", mount: "hull", hArc: "встроен.", vArc: "—",
        alt: ["Heavy Flamer", "Meltagun"] },
      { w: "Multimelta", role: "pilot", mount: "hull", hArc: "рука", vArc: "—", std: true,
        alt: ["Twin Autocannon", "Twin Heavy Bolter", "Reaper Autocannon", "Assault Cannon", "Missile Launcher", "Frag Cannon", "Lascannon", "Plasma Cannon", "Heavy Flamer"] },
      { w: "Kick", role: "pilot", mount: "hull", hArc: "ноги", vArc: "—" }
    ],
    lore: "Дредноут. Кастраферрум — самый распространённый Дредноут: рукопашная рука (со встроенным орудием) + стрелковая рука. Пилот — умирающий герой в саркофаге. Чинится запчастями Носорога. Штурм, Перезарядка на Земле. Ногами атакует только без рукопашного оружия в руках."
  }),

  V(DREAD, "Контемптор", {
    cls: "Дредноут", vtype: "walker", r: 4,
    chassis: { type: "walker", spd: 10, strength: 75, unnaturalS: 7 }, man: 10, ap: [43, 37, 22], struct: 40, size: 2,
    crew: ["pilot"],
    traits: [{ name: "Atomantic Shielding", rating: 40 }, "Damage Control", "Enclosed", "Indestructible Chassis", "Land Resupply", "Multi-Targeter", "Onslaught", "Reinforced Armour", "Sealed"],
    weapons: [
      { w: "Dreadnought Fist", role: "pilot", mount: "hull", hArc: "рука", vArc: "—", std: true,
        alt: ["Dreadnought Claw", "Dreadnought Chainfist", "Dreadnought Talons"] },
      { w: "Storm Bolter", role: "pilot", mount: "hull", hArc: "встроен.", vArc: "—",
        alt: ["Heavy Flamer", "Meltagun"] },
      { w: "Assault Cannon", role: "pilot", mount: "hull", hArc: "рука", vArc: "—", std: true,
        alt: ["Multimelta", "Twin Lascannon", "Twin Heavy Bolter", "Plasma Cannon", "Missile Launcher"] },
      { w: "Kick", role: "pilot", mount: "hull", hArc: "ноги", vArc: "—" }
    ],
    lore: "Дредноут. Контемптор — древний ересианский образец: превосходит Кастраферрум, но дорог в снабжении. Атомантические Щиты (40) — технологический щит-дефлектор 1–40. Мультиприцел, Штурм."
  }),

  V(DREAD, "Хельбрут", {
    cls: "Дредноут", vtype: "walker", r: 2,
    chassis: { type: "walker", spd: 7, strength: 75, unnaturalS: 7 }, man: 0, ap: [37, 37, 22], struct: 35, size: 2,
    crew: ["pilot"],
    traits: ["Damage Control", "Enclosed", "Indestructible Chassis", "Land Resupply", "Onslaught", "Reinforced Armour", "Rugged", "Sealed"],
    weapons: [
      { w: "Dreadnought Fist", role: "pilot", mount: "hull", hArc: "рука", vArc: "—", std: true,
        alt: ["Dreadnought Claw", "Dreadnought Chainfist", "Power Scourge"] },
      { w: "Combi-Bolter", role: "pilot", mount: "hull", hArc: "встроен.", vArc: "—",
        alt: ["Heavy Flamer", "Meltagun"] },
      { w: "Multimelta", role: "pilot", mount: "hull", hArc: "рука", vArc: "—", std: true,
        alt: ["Twin Autocannon", "Reaper Autocannon", "Twin Heavy Bolter", "Lascannon", "Plasma Cannon", "Missile Launcher", "Havoc Launcher", "Ectoplasma Cannon"] },
      { w: "Kick", role: "pilot", mount: "hull", hArc: "ноги", vArc: "—" }
    ],
    lore: "Дредноут (Хаос). Хельбрут: саркофаг не отсоединить, пилот не в гибернации; Здравомыслие не ниже 10, не атакует своих в Ярости/Безумии (ур. 20/10). Встроенная Киберпривязь (управление — Хаосит Cor 30+). Варианты: Броненосец (AP Л/Б 43, Сейсм. Молот), Осадный (Siege), Фуриозо (+10 WS), Мортис (+10 BS)."
  }),

  // ═══════════════════════════ АДЕПТУС МЕХАНИКУС ═══════════════════════════
  V(MECH, "Железноход", {
    cls: "Ironstrider", vtype: "walker", r: 2,
    chassis: { type: "walker", spd: 14, strength: 50, unnaturalS: 5 }, man: 25, ap: [25, 25, 25], struct: 20, size: 1,
    crew: ["pilot", "gunner"],
    traits: ["Conductive Plating", "Indestructible Chassis", "Land Resupply", "Onslaught", "Open Topped"],
    weapons: [
      { w: "Taser Lance", role: "pilot", mount: "pintle", hArc: "−95°..+95°", vArc: "−65°..+90°", std: true,
        alt: ["Twin Multilaser", "Twin Missile Launcher", "Twin Cognis Autocannon", "Twin Cognis Lascannon", "Radium Jezzail"] }
    ],
    lore: "Адептус Механикус. Двуногий шагоход-разведчик. Дракон (Sydonian Dragoon) — с Тазерной Пикой; Баллистарий — со спаренным орудием (сменить в дропдауне). Устойчив на длинных ногах, игнорирует Трудный Ландшафт. Пилот-скитарий + сервитор."
  }),

  V(MECH, "Онагр Дюнокрав", {
    cls: "Onager", vtype: "walker", r: 3,
    chassis: { type: "walker", spd: 8, strength: 60, unnaturalS: 6 }, man: 10, ap: [32, 32, 25], struct: 40, size: 3,
    crew: ["pilot", "gunner"],
    traits: ["Advanced Targeting", "Auto-Loader", "Enclosed", "Indestructible Chassis", { name: "Multi-Legged", rating: 4 }, "Multi-Targeter", "Reinforced Armour", "Sealed"],
    weapons: [
      { w: "Eradication Ray", role: "gunner", mount: "hull", hArc: "−15°..+15°", vArc: "−32°..+90°", std: true,
        alt: ["Twin Heavy Phosphor Blaster", "Neutron Laser"] },
      { w: "Heavy Stubber", role: "pilot", mount: "pintle", hArc: "360°", vArc: "−35°..+90°",
        alt: ["Icarus Stormcannon"] }
    ],
    lore: "Адептус Механикус. Онагр Дюнокрав — тяжёлый четырёхногий шагоход-платформа. Главное орудие в корпусе (Излучатель/Фосфорный Бластер/Нейтронный Лазер). Многоногая (4), Мультиприцел."
  }),

  V(MECH, "Скорпиус", {
    cls: "Scorpius", vtype: "transport", r: 1,
    chassis: { type: "skimmer", spd: 15 }, man: 10, ap: [22, 22, 18], struct: 30, size: 3,
    crew: ["driver", "gunner", { role: "passenger", n: 12 }],
    traits: ["Conductive Plating", "Indestructible Chassis", "Open Topped", "Rugged"],
    weapons: [
      { w: "Twin Heavy Stubber", role: "gunner", mount: "pintle", hArc: "360°", vArc: "−35°..+90°", std: true },
      { w: "Heavy Stubber", role: "gunner", mount: "sponson", hArc: "−135°..−45°", vArc: "−45°..+45°" },
      { w: "Heavy Stubber", role: "gunner", mount: "sponson", hArc: "+45°..+135°", vArc: "−45°..+45°" }
    ],
    lore: "Адептус Механикус. Простой расходный БТР Скитариев на воздушной подушке (скиммер). Каждая пушка наводится вручную; остов легко восстановить."
  }),

  V(MECH, "Скорпиус Дезинтегратор", {
    cls: "Scorpius", vtype: "tank", r: 2,
    chassis: { type: "skimmer", spd: 15 }, man: 10, ap: [27, 24, 18], struct: 35, size: 3,
    crew: ["driver", { role: "gunner", n: 3 }],
    traits: ["Conductive Plating", "Enclosed", "Indestructible Chassis", "Rugged"],
    weapons: [
      { w: "Disruptor Missile Launcher", role: "driver", mount: "fixed", hArc: "−6°..+6°", vArc: "−6°..+6°", std: true },
      { w: "Ferrumite Cannon", role: "gunner", mount: "turret", hArc: "360°", vArc: "−25°..+65°", std: true,
        alt: ["Beleros Energy Cannon"] },
      { w: "Heavy Stubber", role: "gunner", mount: "coaxial", hArc: "соосн.", vArc: "—" }
    ],
    lore: "Адептус Механикус. Лёгкий танк на шасси Скорпиус — мобильная огневая поддержка штурмовых волн Скитариев."
  }),

  V(MECH, "Триарос", {
    cls: "Triaros", vtype: "transport", r: 3,
    chassis: { type: "tracked", spd: 13 }, man: 0, ap: [40, 30, 30], struct: 55, size: 4,
    crew: ["driver", { role: "gunner", n: 2 }, { role: "passenger", n: 20 }],
    traits: [{ name: "Atomantic Shielding", rating: 45 }, "Advanced Controls", "Advanced Targeting", "Auto-Loader", "Enclosed", "Indestructible Chassis", "Reinforced Armour", "Sealed", "Side Hatches"],
    weapons: [
      { w: "Twin Mauler Bolt Cannon", role: "driver", mount: "pintle", hArc: "360°", vArc: "−15°..+60°", std: true },
      { w: "Volkite Charger", role: "gunner", mount: "pintle", hArc: "−120°..+15°", vArc: "−15°..+90°", std: true },
      { w: "Volkite Charger", role: "gunner", mount: "pintle", hArc: "−15°..+120°", vArc: "−15°..+90°", std: true }
    ],
    lore: "Адептус Механикус (Тагмата). Бронетранспортёр техножреца (до 20 боевых сервиторов/автоматов). Тяжёлый Вспышковый Щит 1–45/10 (не сработав против взрыва/спрея — +10 AP). Шоковый Таран (+1d10 Dmg, Concussive 4, +10 лоб.AP)."
  }),

  V(MECH, "Карахнос", {
    cls: "Triaros", vtype: "artillery", r: 3,
    chassis: { type: "tracked", spd: 13 }, man: 0, ap: [40, 30, 30], struct: 55, size: 4,
    crew: ["driver", { role: "gunner", n: 2 }, { role: "passenger", n: 5 }],
    traits: ["Advanced Controls", "Advanced Targeting", "Auto-Loader", "Enclosed", "Indestructible Chassis", "Reinforced Armour", "Sealed", "Side Hatches", "Volatile"],
    weapons: [
      { w: "Karachnos Missile Battery", role: "driver", mount: "pintle", hArc: "360°", vArc: "−15°..+60°", std: true },
      { w: "Lightning Blaster", role: "gunner", mount: "sponson", hArc: "−5°..−175°", vArc: "−32°..+42°", std: true },
      { w: "Lightning Blaster", role: "gunner", mount: "sponson", hArc: "+175°..+5°", vArc: "−32°..+42°", std: true }
    ],
    lore: "Адептус Механикус (Тагмата). Боевой танк/противопехотная артиллерия на шасси Триароса: батарея радиологических ракет + молниевые бластеры."
  }),

  V(MECH, "Криос", {
    cls: "Krios", vtype: "tank", r: 3,
    chassis: { type: "tracked", spd: 17 }, man: 20, ap: [35, 30, 18], struct: 36, size: 3,
    crew: ["pilot"],
    traits: [{ name: "Atomantic Shielding", rating: 45 }, "Advanced Controls", "Advanced Targeting", "Damage Control", "Enclosed", "Fast", "Multi-Targeter", "Open Topped", "Reinforced Armour", "Rugged"],
    weapons: [
      { w: "Lightning Cannon", role: "pilot", mount: "fixed", hArc: "−8°..+8°", vArc: "−35°..+70°", std: true,
        alt: ["Pulsar Fusil"] },
      { w: "Volkite Charger", role: "pilot", mount: "sponson", hArc: "−5°..−175°", vArc: "−32°..+42°" },
      { w: "Volkite Charger", role: "pilot", mount: "sponson", hArc: "+175°..+5°", vArc: "−32°..+42°" }
    ],
    lore: "Адептус Механикус (Тагмата). Древний быстрый танк-эскадрон. Тяжёлый Вспышковый Щит 1–45/10. Ноосферное Управление (Импланты Механикум → I вместо A/BS), Гальванические Двигатели (переброс Ландшафта). Опция: Анбарический Коготь (разряд 3 м)."
  }),

  V(MECH, "Крот", {
    cls: "Mole", vtype: "transport", r: 3,
    chassis: { type: "tracked", spd: 15 }, man: 0, ap: [30, 30, 21], struct: 35, size: 3,
    crew: ["pilot", { role: "passenger", n: 12 }],
    traits: ["Advanced Controls", "Advanced Targeting", "Enclosed", "Indestructible Chassis", "Ponderous", "Reinforced Armour", "Rugged", "Sealed", "Side Hatches"],
    weapons: [
      { w: "Melta Drill", role: "pilot", mount: "hull", hArc: "−15°..+15°", vArc: "−10°..+25°", std: true }
    ],
    lore: "Адептус Механикус (Тагмата). Продвинутая штурмовая дрель-транспорт — полноценный подземный ход, доставляет штурмовые команды в сердце вражеских крепостей. Механикум охотно «одалживает» Кроты союзникам."
  }),

  V(MECH, "Макрокарид", {
    cls: "Macrocarid", vtype: "transport", r: 4,
    chassis: { type: "tracked", spd: 15 }, man: 10, ap: [50, 50, 50], struct: 60, size: 3,
    crew: ["driver", { role: "gunner", n: 3 }, { role: "passenger", n: 10 }],
    traits: ["Advanced Controls", "Advanced Targeting", "Auto-Loader", { name: "Autonomous", rating: 50, rating2: 50, rating3: 50 }, "Command & Control", "Damage Control", "Enclosed", "Indestructible Chassis", "Multi-Targeter", "Reinforced Armour", "Sealed", "Side Hatches"],
    weapons: [
      { w: "Mauler Bolt Cannon", role: "gunner", mount: "pintle", hArc: "360°", vArc: "−15°..+90°", std: true,
        alt: ["Heavy Flamer", "Multilaser", "Twin Rad Cleanser", "Multimelta", "Lascannon", "Plasma Cannon"] }
    ],
    lore: "Адептус Механикус (Тагмата). Тяжелобронированный транспорт-исследователь (AP 50 со всех сторон): подбирает вооружение и модули под задачу. Автономная (50/50/50), Командно-Штабная."
  }),

  // ═══════════════════════════ ОРУДИЙНЫЕ ПЛАТФОРМЫ (стр. 39-40) ═══════════════════════════
  V(PLATFORM, "Тарантула", {
    cls: "Tarantula", vtype: "artillery", r: 0,
    chassis: { type: "tracked", spd: 0 }, man: 0, ap: [13, 13, 13], struct: 15, size: 1,
    crew: [],  // экипажа нет — стреляет Автопилот (Autonomous)
    traits: [{ name: "Autonomous", rating: 0, rating2: 35, rating3: 45 }, "Conductive Plating", "Immobile", "Rugged"],
    weapons: [
      { w: "Twin Heavy Flamer", role: "gunner", mount: "turret", hArc: "360°", vArc: "−15°..+70°", std: true,
        alt: ["Twin Multilaser", "Twin Missile Launcher", "Twin Heavy Bolter", "Twin Plasma Cannon", "Twin Multimelta", "Twin Lascannon"] }
    ],
    lore: "Орудийная платформа. Автоматическая турель (Дух Машины). Экипаж не нужен — Автономная (0/35/45): стреляет своим BS 35, замечает цели (Awareness 45). Неподвижная. Опция: Дистанционное Управление (пульт оператора)."
  }),

  V(PLATFORM, "Сабля", {
    cls: "Sabre", vtype: "artillery", r: 0,
    chassis: { type: "tracked", spd: 0 }, man: 0, ap: [18, 10, 10], struct: 15, size: 1,
    crew: ["gunner"],
    traits: ["Conductive Plating", "Immobile", "Open Topped", "Rugged"],
    weapons: [
      { w: "Quad Heavy Stubber", role: "gunner", mount: "turret", hArc: "360°", vArc: "−35°..+83°", std: true,
        alt: ["Twin Multilaser", "Twin Autocannon", "Twin Heavy Bolter", "Twin Lascannon"] }
    ],
    lore: "Орудийная платформа. Дешёвая турель обороны, выставляется массово. Неподвижная, требует стрелка."
  }),

  V(PLATFORM, "Рапира", {
    cls: "Rapier", vtype: "artillery", r: 1,
    chassis: { type: "tracked", spd: 5 }, man: -20, ap: [25, 20, 20], struct: 15, size: 1,
    crew: ["pilot"],
    traits: ["Conductive Plating", "Open Topped"],
    weapons: [
      { w: "Quad Multilaser", role: "pilot", mount: "hull", hArc: "−5°..+5°", vArc: "−10°..+65°", std: true,
        alt: ["Quad Heavy Bolter", "Quad-Gun", "Rapier Laser Array", "Graviton Cannon"] }
    ],
    lore: "Орудийная платформа. Гусеничный самоходный лафет (медленный, SPD 5) с тяжёлым счетверённым орудием."
  }),

  V(PLATFORM, "Артиллерийская Платформа", {
    cls: "Artillery Platform", vtype: "artillery", r: 2,
    chassis: { type: "tracked", spd: 0 }, man: 0, ap: [25, 14, 14], struct: 25, size: 3,
    crew: ["commander", "gunner", { role: "loader", n: 2 }, { role: "passenger", n: 1 }],
    traits: ["Conductive Plating", "Open Topped", "Rugged"],
    weapons: [
      { w: "Earthshaker Cannon", role: "gunner", mount: "turret", hArc: "180°", vArc: "0°..+70°", std: true,
        alt: ["Medusa Siege Cannon"] }
    ],
    lore: "Орудийная платформа. Неподвижная тяжёлая артиллерийская платформа (Сотрясатель/Медуза). Связист — пассажирское место."
  })
];

// ═══════════════════════════════════════════════════════════════════════════
//  Книга Техники Аэльдари (40 машин: 26 Азуриане, 10 Друкхари, 3 Арлекины, 1 Экзодиты)
// ═══════════════════════════════════════════════════════════════════════════
for (const v of AELDARI_BOOK_VEHICLES) {
  _VEHICLE_LIBRARY.push(V(v.folder, v.name, {
    book: v.book,
    source: v.source,
    faction: v.faction,
    subfaction: v.subfaction,
    dimensions: v.dimensions,
    lore: v.lore,
    factionRules: v.factionRules,
    specialRules: v.specialRules,
    options: v.options,
    variants: v.variants,
    availableEquipment: v.availableEquipment,
    cls: v.cls,
    vtype: v.vtype,
    r: v.r,
    man: v.man,
    ap: v.ap,
    struct: v.struct,
    size: v.size,
    chassis: v.chassis,
    crew: v.crew,
    traits: v.traits,
    weapons: v.weapons,
    gear: v.defaultEquipment || [],
    notes: ""
  }));
}

export const VEHICLE_LIBRARY = [
  ..._VEHICLE_LIBRARY,
  ...HR_DAEMON_SHELL_VEHICLES,
  ...MECHANICUM_VEHICLES,
  ...NECRON_VEHICLES
];
