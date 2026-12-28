// module/constants/necrons/vehicles.mjs
// Боевая Техника Гробниц «Liber Aeternum» (Гл. IX, ч. I, стр. 217–219; Книга Машин DoomBC):
//  • 12 машин (Tomb Blade, Ghost Ark, Doomsday Ark, Catacomb Command Barge, Annihilation Barge,
//    Triarch Stalker, Night Scythe, Doom Scythe, Monolith, Obelisk, Tesseract Vault, Seraptek Heavy Construct);
//  • 12 особых черт техники (вкл. Живой Металл и Квантовое Экранирование 1d10 < U);
//  • 20 профилей орудий техники Некронов;
//  • 3 элемента оснащения (Небулоскоп, Теневик, Прицельное Реле).
import { NECRON_BOOK, NECRON_SRC } from "./core.mjs";

const IMG = "systems/warhammer-dbc/assets/necron-icons/ic-monolith.webp";
const SRC = `${NECRON_SRC}, Гл. IX (стр. 217–219)`;
const FOLDER = "Некроны";

const DEF_TRAIT_FX = {
  openTopped: false, manoeuvreMod: 0, spdMod: 0, spdDamageReduce: 0,
  noMove: false, swerveDisabled: false, swerveMod: 0, swerveReroll: false,
  extraSwerveReaction: false, fullMoveSpdMult: 0, smallMoveOnly: false,
  ignoreDifficultTerrain: false, critHalved: false, trackHitsToHull: false,
  siege: false, reloadRapid: false, commandBonus: 0, repairBonus: 0,
  autonomous: false, deflectorDaemonic: false, deflectorShield: false,
  flickerfield: false, holoField: false, sizeModHit: 0, nightShield: false,
  warded: false, haywireImmune: false, wraithbone: false, eldarWalker: false,
  ceramite: false, conductive: false, damageControl: false, voidShields: false,
  volatile: false, heroicPresence: false, flyer: false, fearRating: 0,
  ignoreCrewCrits: false, necrodermis: false, quantumShielding: false,
};

const VT = (name, benefit, description, o = {}) => ({
  name,
  type: "vehicleTrait",
  img: IMG,
  system: {
    book: NECRON_BOOK, source: SRC, benefit, description, notes: "",
    availability: o.r ?? 4,
    hasRating: Boolean(o.r1), rating: o.rating ?? 0, ratingLabel: o.ratingLabel || "",
    hasRating2: Boolean(o.r2), rating2: o.rating2 ?? 0,
    hasRating3: false, rating3: 0,
    effects: { ...DEF_TRAIT_FX, ...(o.fx || {}) },
  },
});

export const NECRON_VEHICLE_TRAITS = [
  VT("Живой Металл (Техника) / Living Metal (Vehicle)",
    "В начале хода восстанавливает 1 Структуру (Сверхтяжёлая: 1d5); пауза 1 р. от Melta/Corrosive/Distortion/Haywire 7+. Иммунитет к критам экипажа от удушья/ядов/огня.",
    "Корпус из живого некродермиса самозатягивается: 1 Стр./ход (Сверхтяжёлая 1d5/ход), некритические пробоины — за 1 ч вне боя. Приостанавливается на 1 р. от Melta, Corrosive, Distortion или Haywire 7+.",
    { r1: true, rating: 1, fx: { necrodermis: true, ignoreCrewCrits: true } }),
  VT("Квантовое Экранирование / Quantum Shielding",
    "При уроне U по Структуре бросок 1d10: если 1d10 < U (9–10 всегда пробивают, макс. 80%) → 0 урона. Не работает против Destroyer и Pen ∞.",
    "Квантовые щиты Некронов тем эффективнее, чем мощнее удар: пробив броню на U Структуры, бросьте 1d10; при результате строго меньше U (кроме натуральных 9–10) удар полностью поглощён.",
    { fx: { quantumShielding: true, deflectorShield: true } }),
  VT("Прицельное Реле / Targeting Relay",
    "Все союзные Некроны получают +15 BS и переброс 1 по целям, поражённым Сталкером в этот раунд.",
    "Тактическая сеть Сталкера Триархии подсвечивает поражённые цели в Некросфере: +15 BS и переброс 1 на попадание всем союзным Некронам.",
    { fx: { targetingRelay: true } }),
  VT("Ремонтная Баржа / Repair Barge",
    "Каждый ход лечит 1d5 Ран ИЛИ авто-возвращает 1 павшего Воина отряду Некронов в 10 м.",
    "Призрачный Ковчег несёт рой наноскарабеев для полевой сборки павших воинов фаланги.",
    { fx: { repairBarge: true } }),
  VT("Врата Вечности / Eternity Gate",
    "1/ход телепорт отряда Некронов из резерва Гробницы ИЛИ затягивание врага ≤Size +1 в 12 м (S −30: Угроза ≤6 стёрт; ПК/боссы 4d10+12 E, Pen 14 + притяжение 6 м).",
    "Портал Монолита, связанный напрямую с хранилищами Мира-Гробницы.",
    { fx: { eternityGate: true } }),
  VT("Гравитационный Импульс / Gravity Pulse",
    "Все летуны (Flyer/Skimmer/Jump Pack) в 200 м проходят Operate −30 (или A −30) или получают 4d10+12 I (игнор брони) и падают.",
    "Зенитный грави-пульсар Обелиска, срывающий авиацию с неба.",
    { fx: { gravityPulse: true } }),
  VT("Луч Вторжения / Invasion Beam Portal",
    "Выгружает до 15 Некронов (или отряд ПК) за один пролёт без снижения скорости.",
    "Червоточина Ночной Косы к склепам Мира-Гробницы.",
    { fx: { invasionBeam: true } }),
  VT("Пленный К'Тан / Captive C'tan",
    "1 Великая или 2 Полных силы К'Тан/ход (под контролем Хранителя Ранга III+: 1-я сила 0 Печатей, 2-я +1 Печать). Уничтожение освобождает дикий Осколок К'Тан Тира III–IV!",
    "Тессерактовое Хранилище удерживает и направляет ярость пленённого Звёздного Бога.",
    { fx: { captiveCtan: true } }),
  VT("Атомантический Щит / Atomantic Shielding (55)",
    "Неперегружаемое защитное поле 1–55 на Тяжёлом Конструкте Сераптек.",
    "Квантово-атомантический купол Сераптека (1–55).",
    { r1: true, rating: 55, fx: { deflectorShield: true } }),
  VT("Управление и Контроль / Command & Control",
    "+10 Command; командир отдаёт команды подчинённым машинам и отрядам как одиночным бойцам.",
    "Командный узел Некросферы (Баржа Катакомб, Монолит).",
    { fx: { commandBonus: 10 } }),
];

export const NECRON_VEHICLE_EQUIPMENT = [
  {
    name: "Небулоскоп / Nebuloscope",
    type: "vehicleGear",
    img: IMG,
    system: { book: NECRON_BOOK, source: SRC, availability: 2, benefit: "Стрельба машины игнорирует бонусы укрытий цели.", description: "Пространственный прицел Гробничного Клинка." },
  },
  {
    name: "Теневик / Shadowloom",
    type: "vehicleGear",
    img: IMG,
    system: { book: NECRON_BOOK, source: SRC, availability: 2, benefit: "Атаки по машине получают −15 к попаданию.", description: "Фазовый рассеиватель силуэта Гробничного Клинка." },
  },
  {
    name: "Канал Протоколов Баржи / Barge Protocol Relay",
    type: "vehicleGear",
    img: IMG,
    system: { book: NECRON_BOOK, source: SRC, availability: 3, benefit: "Расширяет радиус Командных Протоколов Владыки на борту на +15 м.", description: "Усилитель Некросферы Командной Баржи Катакомб." },
  },
];

const VW_PROP_MAP = {
  gauss: "gauss", "twin-linked": "twinLinked", arc: "arc", shocking: "shocking",
  blast: "blast", proven: "proven", felling: "felling", lance: "lance",
  "anti-armour": "antiArmour", tearing: "tearing", extreme: "extreme",
  storm: "storm", melta: "melta", spray: "spray", flame: "flame",
  wrecker: "wrecker", transdimensional: "transdimensional",
};

function _parseVwProps(str) {
  const out = [];
  for (const raw of String(str || "").split(",")) {
    const s = raw.trim();
    const m = s.match(/^([A-Za-z-]+)(?:\s*\(([^)]+)\))?$/);
    if (!m) continue;
    const key = VW_PROP_MAP[m[1].toLowerCase()];
    if (!key) continue;
    const num = m[2] ? Number(String(m[2]).split("/")[0]) : 0;
    out.push({ key, rating: Number.isFinite(num) ? num : 0, rating2: 0 });
  }
  return out;
}

const VW = (name, rng, rof, dmg, dmgType, pen, props, r = 3, desc = "") => {
  const parts = String(rof || "S/–/–").split("/");
  const isMelee = /melee/i.test(String(props || ""));
  return {
    name,
    type: "weapon",
    img: IMG,
    folder: FOLDER,
    system: {
      book: NECRON_BOOK, source: SRC,
      weaponClass: isMelee ? "melee" : "heavy",
      weaponType: "exotic",
      range: Number(rng) || 0,
      rangeBands: [],
      rof_single: parts[0] === "S" ? 1 : (Number(parts[0]) || 0),
      rof_semi: Number(parts[1]) || 0,
      rof_full: Number(parts[2]) || 0,
      damage: dmg,
      damageType: dmgType,
      penetration: Number(pen) || 0,
      magazineCur: 0, magazineMax: 0, reload: "—",
      quality: "common", weight: 0,
      availability: r,
      special: props,
      weaponProps: _parseVwProps(props),
      description: desc || props,
      notes: "",
      vehicleMount: {
        isMounted: true, mount: "turret", operator: "gunner", standard: true,
        reloads: 10, hArc: "", vArc: "", slotId: "", stationId: "", options: [],
      },
    },
  };
};

export const NECRON_VEHICLE_WEAPONS = [
  VW("Спаренный Гаусс-Бластер / Twin-Linked Gauss Blaster", 120, "S/2/4", "2d10+8", "energy", 8, "Gauss (3), Twin-Linked", 2),
  VW("Спаренный Тесла-Карабин / Twin Tesla Carbine", 110, "S/3/6", "1d10+9", "energy", 4, "Arc (7/1d10+9), Shocking, Twin-Linked", 2),
  VW("Лучемёт Частиц (Техника) / Particle Beamer", 80, "S/3/–", "2d10+8", "energy", 7, "Blast (2), Proven (4)", 2),
  VW("Батарея Гаусс-Расщепителей / Gauss Flayer Array", 90, "S/5/–", "1d10+8", "energy", 5, "Gauss (2)", 2),
  VW("Пушка Судного Дня (Стац.) / Doomsday Cannon (Stationary)", 800, "S/–/–", "5d10+15", "energy", 16, "Blast (5), Felling (6), Lance, Anti-Armour (3)", 4, "В движении: 400 м, 3d10+12 E, Pen 12, Blast (3)."),
  VW("Пушка Судного Дня (В движении) / Doomsday Cannon (Moving)", 400, "S/–/–", "3d10+12", "energy", 12, "Blast (3)", 4),
  VW("Гаусс-Пушка (Техника) / Gauss Cannon", 180, "S/3/–", "3d10+10", "energy", 12, "Felling (6), Gauss (4), Proven (4), Tearing", 3),
  VW("Пушка Теслы (Техника) / Tesla Cannon", 140, "S/2/4", "2d10+8", "energy", 6, "Arc (7/2d10+6), Extreme (9), Shocking, Storm (2)", 3),
  VW("Спаренный Тесла-Деструктор / Twin Tesla Destructor", 150, "S/4/8", "2d10+12", "energy", 7, "Arc (6/2d10+8), Extreme (9), Shocking, Twin-Linked", 3),
  VW("Тепловой Луч (Фокус) / Heat Ray (Focused)", 120, "S/–/–", "3d10+10", "energy", 12, "Melta", 3),
  VW("Тепловой Луч (Рассеянный) / Heat Ray (Dispersed)", 60, "S/–/–", "2d10+6", "energy", 6, "Spray, Flame", 3),
  VW("Спаренная Тяжёлая Гаусс-Пушка / Twin Heavy Gauss Cannon", 180, "S/2/–", "3d10+12", "energy", 14, "Gauss (4), Felling (6), Twin-Linked", 3),
  VW("Конечности Сталкера / Stalker Forelimbs", 3, "S/–/–", "3d10+12", "energy", 10, "Melee (3 м), Tearing", 3),
  VW("Луч Смерти / Death Ray", 300, "S/–/–", "5d10+15", "energy", 16, "Линия 20 м, Felling (6), Lance, Anti-Armour (2)", 4),
  VW("Дуговая Батарея Гаусс-Потока / Gauss Flux Arc", 180, "S/3/–", "3d10+10", "energy", 12, "Felling (6), Gauss (4)", 4),
  VW("Малый Луч Смерти / Death Ray (Minor)", 120, "S/–/–", "3d10+10", "energy", 12, "Lance, Felling (6)", 4),
  VW("Корпускулярный Хлыст (Монолит) / Particle Whip", 300, "S/–/–", "5d10+15", "energy", 14, "Blast (5), Anti-Armour (3), Wrecker (4)", 5),
  VW("Генератор Сингулярности (Сераптек) / Singularity Generator", 400, "S/–/–", "5d10+18", "energy", 18, "Blast (5), Lance, Anti-Armour (4)", 5),
  VW("Синаптический Облитератор (Сераптек) / Synaptic Obliterator", 400, "S/3/–", "4d10+14", "energy", 14, "Transdimensional", 5),
  VW("Титанические Ноги Сераптека / Seraptek Titanic Legs", 4, "S/–/–", "4d10+20", "impact", 12, "Melee (4 м), Anti-Armour (3), Wrecker (4)", 5),
];

const V = (name, o) => ({
  name,
  folder: FOLDER,
  system: {
    book: NECRON_BOOK,
    source: SRC,
    faction: "necrons",
    subfaction: "Некроны",
    vehicleClass: o.cls || "",
    vehicleType: o.vtype || "skimmer",
    origin: "Бесконечная Империя",
    manoeuvrability: o.man ?? 0,
    operate: o.operate ?? 50,
    size: o.size ?? 2,
    chassis: {
      type: o.chassis?.type || "skimmer",
      spd: o.chassis?.spd ?? 14,
      spdDamage: 0,
      manoeuvreDamage: 0,
      strength: o.chassis?.strength ?? 0,
      unnaturalS: o.chassis?.unnaturalS ?? 0,
    },
    armour: { front: o.ap[0], side: o.ap[1], rear: o.ap[2] },
    structure: { value: o.struct, max: o.struct, critical: 0 },
    ammoReloads: 99,
    availability: o.r ?? 3,
    specialRules: o.specialRules || [],
    notes: o.notes || "",
  },
  _crew: o.crew || ["driver"],
  _traits: o.traits || [],
  _weapons: o.weapons || [],
  _gear: o.gear || [],
  _rarity: o.r ?? 3,
});

export const NECRON_VEHICLES = [
  V("Гробничный Клинок / Tomb Blade", {
    r: 2, cls: "Разведывательный скиммер", vtype: "skimmer", ap: [22, 20, 18], struct: 14, man: 25, size: 1,
    chassis: { type: "skimmer", spd: 24 },
    crew: ["driver"],
    traits: ["Живой Металл (Техника)", "Fast", "Open Topped", "Advanced Controls", "Vector Thrusters"],
    weapons: [{ w: "Twin-Linked Gauss Blaster", role: "driver", mount: "Нос (фикс.)", hArc: "Перед", alt: ["Twin Tesla Carbine", "Particle Beamer"] }],
    gear: ["Небулоскоп", "Теневик"],
    specialRules: ["Небулоскоп: игнор укрытий.", "Теневик: −15 к попаданию по машине."],
  }),
  V("Призрачный Ковчег / Ghost Ark", {
    r: 3, cls: "Ремонтный транспорт", vtype: "skimmer", ap: [28, 26, 22], struct: 28, man: 5, size: 3,
    chassis: { type: "skimmer", spd: 16 },
    crew: ["driver", { role: "passenger", n: 10 }],
    traits: ["Живой Металл (Техника)", "Квантовое Экранирование", "Open Topped", "Ремонтная Баржа"],
    weapons: [
      { w: "Gauss Flayer Array", role: "driver", mount: "Левый спонсон", hArc: "Лево" },
      { w: "Gauss Flayer Array", role: "driver", mount: "Правый спонсон", hArc: "Право" },
    ],
    specialRules: ["Ремонтная Баржа: 1d5 Ран или авто-возврат 1 павшего Воина в 10 м каждый ход."],
  }),
  V("Ковчег Судного Дня / Doomsday Ark", {
    r: 4, cls: "Артиллерийский скиммер", vtype: "skimmer", ap: [28, 26, 22], struct: 30, man: 0, size: 3,
    chassis: { type: "skimmer", spd: 14 },
    crew: ["driver"],
    traits: ["Живой Металл (Техника)", "Квантовое Экранирование", { name: "Autonomous", rating: 50, rating2: 50, rating3: 50 }],
    weapons: [
      { w: "Doomsday Cannon (Stationary)", role: "driver", mount: "Нос (фикс.)", hArc: "Перед" },
      { w: "Gauss Flayer Array", role: "driver", mount: "Левый спонсон", hArc: "Лево" },
      { w: "Gauss Flayer Array", role: "driver", mount: "Правый спонсон", hArc: "Право" },
    ],
    specialRules: ["В движении Пушка Судного Дня использует профиль 400 м, 3d10+12 E, Pen 12, Blast (3)."],
  }),
  V("Командная Баржа Катакомб / Catacomb Command Barge", {
    r: 3, cls: "Командный скиммер Владыки", vtype: "skimmer", ap: [26, 24, 20], struct: 24, man: 15, size: 2,
    chassis: { type: "skimmer", spd: 18 },
    crew: ["commander", "driver", "gunner"],
    traits: ["Живой Металл (Техника)", "Квантовое Экранирование", "Управление и Контроль", "Fast", "Open Topped", "Advanced Controls"],
    weapons: [{ w: "Gauss Cannon", role: "gunner", mount: "Корпус", hArc: "Перед", alt: ["Tesla Cannon"] }],
    gear: ["Канал Протоколов Баржи"],
    specialRules: ["Владыка использует Квантовый Щит Баржи, получает +15 м к Протоколам и атаку на пролёте (2d10+11 E, Pen 8 или царское оружие)."],
  }),
  V("Баржа Аннигиляции / Annihilation Barge", {
    r: 3, cls: "Штурмовой скиммер", vtype: "skimmer", ap: [26, 24, 20], struct: 24, man: 10, size: 2,
    chassis: { type: "skimmer", spd: 16 },
    crew: ["driver", "gunner"],
    traits: ["Живой Металл (Техника)", "Квантовое Экранирование", "Open Topped"],
    weapons: [
      { w: "Twin Tesla Destructor", role: "gunner", mount: "Башня 360°", hArc: "360°" },
      { w: "Gauss Cannon", role: "driver", mount: "Нос", hArc: "Перед" },
    ],
  }),
  V("Сталкер Триархии / Triarch Stalker", {
    r: 3, cls: "Боевой шагоход", vtype: "walker", ap: [32, 28, 24], struct: 34, man: 5, size: 3,
    chassis: { type: "walker", spd: 12, strength: 60, unnaturalS: 4 },
    crew: ["driver"],
    traits: ["Живой Металл (Техника)", "Квантовое Экранирование", { name: "Multi-Legged", rating: 2 }, "Onslaught", "Open Topped", "Прицельное Реле"],
    weapons: [
      { w: "Heat Ray (Focused)", role: "driver", mount: "Нос 180°", hArc: "Перед", alt: ["Heat Ray (Dispersed)", "Twin Heavy Gauss Cannon"] },
      { w: "Stalker Forelimbs", role: "driver", mount: "Конечности", hArc: "Перед" },
    ],
    specialRules: ["Прицельное Реле: +15 BS и переброс 1 всем союзным Некронам по поражённой цели."],
  }),
  V("Ночная Коса / Night Scythe", {
    r: 3, cls: "Десантный перехватчик", vtype: "aircraft", ap: [28, 26, 24], struct: 26, man: 20, size: 3,
    chassis: { type: "aircraft", spd: 45 },
    crew: ["driver"],
    traits: ["Живой Металл (Техника)", "Enclosed", "Voidcraft", "Vector Thrusters", "Луч Вторжения"],
    weapons: [{ w: "Twin Tesla Destructor", role: "driver", mount: "Нос (фикс.)", hArc: "Перед" }],
    specialRules: ["Луч Вторжения: десантирует до 15 Некронов (или партию) за пролёт без снижения скорости."],
  }),
  V("Роковая Коса / Doom Scythe", {
    r: 4, cls: "Ударный перехватчик", vtype: "aircraft", ap: [28, 26, 24], struct: 28, man: 15, size: 3,
    chassis: { type: "aircraft", spd: 45 },
    crew: ["driver"],
    traits: ["Живой Металл (Техника)", "Enclosed", "Voidcraft", "Vector Thrusters"],
    weapons: [
      { w: "Twin Tesla Destructor", role: "driver", mount: "Нос (фикс.)", hArc: "Перед" },
      { w: "Death Ray", role: "driver", mount: "Нос (фикс.)", hArc: "Перед" },
    ],
  }),
  V("Монолит / Monolith", {
    r: 5, cls: "Сверхтяжёлый летающий бастион", vtype: "superheavy", ap: [48, 48, 48], struct: 110, man: -15, size: 5,
    chassis: { type: "skimmer", spd: 10 },
    crew: ["commander"],
    traits: ["Живой Металл (Техника)", "Super-Heavy", "Управление и Контроль", { name: "Autonomous", rating: 50, rating2: 50, rating3: 50 }, "Multi-Targeter", "Врата Вечности"],
    weapons: [
      { w: "Particle Whip", role: "commander", mount: "Верхняя башня 360°", hArc: "360°" },
      { w: "Gauss Flux Arc", role: "commander", mount: "4 угловых спонсона", hArc: "360°", alt: ["Death Ray (Minor)"] },
    ],
    specialRules: ["Живой Металл (Сверхтяжёлый): 1d5 Структуры/ход.", "Аура 30 м: союзным Криптекам +1 эфф. CR, +10 к тестам, −1 Заряд."],
  }),
  V("Обелиск / Obelisk", {
    r: 5, cls: "Сверхтяжёлый зенитный бастион", vtype: "superheavy", ap: [46, 46, 46], struct: 95, man: -15, size: 5,
    chassis: { type: "skimmer", spd: 10 },
    crew: ["commander"],
    traits: ["Живой Металл (Техника)", "Super-Heavy", { name: "Autonomous", rating: 45, rating2: 45, rating3: 45 }, "Multi-Targeter", "Гравитационный Импульс"],
    weapons: [{ w: "Tesla Cannon", role: "commander", mount: "4 угловых спонсона", hArc: "360°" }],
    specialRules: ["Живой Металл (Сверхтяжёлый): 1d5 Структуры/ход.", "Гравитационный Импульс: 200 м ПВО."],
  }),
  V("Тессерактовое Хранилище / Tesseract Vault", {
    r: 5, cls: "Сверхтяжёлая темница Звёздного Бога", vtype: "superheavy", ap: [45, 45, 45], struct: 105, man: -10, size: 5,
    chassis: { type: "skimmer", spd: 12 },
    crew: ["commander"],
    traits: ["Живой Металл (Техника)", "Super-Heavy", { name: "Autonomous", rating: 45, rating2: 45, rating3: 45 }, "Multi-Targeter", "Open Topped", "Пленный К'Тан"],
    weapons: [{ w: "Tesla Cannon", role: "commander", mount: "4 спонсона", hArc: "360°" }],
    specialRules: ["Живой Металл (Сверхтяжёлый): 1d5 Структуры/ход.", "Применяет 1 Великую или 2 Полных силы К'Тан/ход; уничтожение освобождает дикий Осколок Тира III–IV."],
  }),
  V("Тяжёлый Конструкт Сераптек / Seraptek Heavy Construct", {
    r: 5, cls: "Сверхтяжёлый конструкт Огдобиха", vtype: "superheavy", ap: [44, 42, 38], struct: 90, man: 5, size: 4,
    chassis: { type: "walker", spd: 16, strength: 80, unnaturalS: 6 },
    crew: ["commander"],
    traits: ["Живой Металл (Техника)", "Super-Heavy", { name: "Autonomous", rating: 50, rating2: 50, rating3: 50 }, { name: "Multi-Legged", rating: 2 }, "Onslaught", "Multi-Targeter", "Атомантический Щит"],
    weapons: [
      { w: "Singularity Generator", role: "commander", mount: "Две башни-руки 180°", hArc: "Перед", alt: ["Synaptic Obliterator"] },
      { w: "Seraptek Titanic Legs", role: "commander", mount: "Ноги", hArc: "Перед" },
    ],
    specialRules: ["Живой Металл (Сверхтяжёлый): 1d5 Структуры/ход.", "Атомантический Щит 1–55."],
  }),
];
