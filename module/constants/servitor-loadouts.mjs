// Переменное оснащение из «Механикум и Сервиторы». Никаких зависимостей от
// Foundry. Значения из интерфейса выбирают заранее известные варианты.
import { AELDARI_WEAPONS } from "./aeldari-weapons.mjs";
import { IMPLANT_LIBRARY } from "./implants.mjs";
import { GEAR_LIBRARY } from "./gear-library.mjs";
import { TOOLS_LIBRARY } from "./tools-library.mjs";
import { expandedGalaxyEntries } from "./bestiary-expanded-galaxy.mjs";
import { SHIELD_COMPENDIUM } from "./shields.mjs";
import { MECHANICUM_BESTIARY } from "./mechanicum-bestiary.mjs";
import { MECHANICUM_WEAPONS, MECHANICUM_TOOLS } from "./mechanicum-arsenal.mjs";
import { createBestiaryBuilders } from "./bestiary-builders.mjs";

function select(key, label, values) {
  return { key, label, values: Object.entries(values).map(([value, name]) => ({ value, label: name })) };
}
const toggle = (key, label) => select(key, label, { no: "Нет", yes: "Да" });
const number = (key, label, initial) => ({
  key, label, kind: "number", min: 1, values: [{ value: String(initial), label: String(initial) }]
});
const connection = select("psykerType", "Тип псайкера", { bound: "Связанный", unbound: "Несвязанный" });
const lobotomy = toggle("kataphronLobotomy", "Полная лоботомия");
const samech = select("samechRegion", "Условия реквизиции", {
  other: "Вне Иерихонского пролива", jericho: "Иерихонский пролив", samech: "Персонаж с Самеха"
});
const techmite = select("techmiteRegion", "Условия реквизиции", {
  other: "Вне Некромунды", necromunda: "Некромунда", squats: "Связи с железноголовыми скватами"
});
const spindle = { none: "Без оружия", chain: "Пиломеч", power: "Силовой меч" };
const weaponArms = select("weaponArms", "Бионические руки-оружие (без оружия)",
  { 0: "Нет", 1: "Одна", 2: "Две" });
const fullClade = toggle("fullClade", "Боевая Клада в полном составе");
const OPTIONS = {
  "armed-jupiter": [weaponArms],
  "armed-pugnis": [weaponArms, select("pugnisArms", "Отдельное оружие «Серво-рука»", { 0: "Нет", 1: "Одна", 2: "Две" })],
  "armed-clipeus": [toggle("clipeusGladius", "Выдать Гладиус Клипея")],
  "armed-spatha": [select("spathaRight", "Правая рука", { fist: "Силовая перчатка", claw: "Дуговая клешня" })],
  "armed-psyker": [connection],
  "armed-clade-breacher": [fullClade],
  "armed-clade-technomedic": [fullClade],
  "armed-clade-autoproxy": [fullClade],
  "armed-deathmask": [
    select("deathmaskOwner", "Получатель", {
      other: "Не служит Хаосу", chaos: "Хаосит", polix: "Хаосит с Поликса или с Peer (Поликс)"
    }),
    toggle("deathmaskTzeentch", "Отродье Тзинча (без ограничения Воли)")
  ],
  "armed-tractoris": [
    toggle("tractorisPrimaris", "Шасси для тренировок Примарис"),
    toggle("tractorisPlates", "Дополнительные бронелисты"),
    select("tractorisSafety", "Ограничитель урона", { safe: "Остановиться на 0 ран", lethal: "Летальный урон" }),
    select("tractorisMode", "Боевой режим", {
      basic: "Базовый", minimal: "Минимум насилия", mirror: "Зеркальный", pankration: "Панкратион", free: "Свободный"
    })
  ],
  "armed-kataphron-breacher": [
    select("breacherRight", "Правая рука", { arc: "Дуговая клешня", hydraulic: "Гидравлическая клешня" }),
    select("breacherLeft", "Левая рука", { arc: "Тяжёлая дуговая винтовка", torsion: "Торсионная пушка", plasma: "Плазменный каливер" }),
    lobotomy
  ],
  "armed-kataphron-destroyer": [
    select("destroyerRight", "Правая рука", { grav: "Тяжёлая гравпушка", plasma: "Плазменная кулеврина" }),
    select("destroyerLeft", "Левая рука", { phosphor: "Фосфорный бластер", cognis: "Когнис огнемёт" }),
    lobotomy
  ],
  "mastiff-hardcase": [toggle("fromNecromunda", "Персонаж с Некромунды")],
  "mastiff-bullpup": [select("bullpup", "Режим укуса", { shock: "Shocking", tearing: "Дополнительный кубик Tearing" })],
  "skull-mimir": [connection],
  "skull-dominator": [toggle("ironHands", "Персонаж из Железных Рук")],
  "skull-null": [toggle("inquisition", "Персонаж из Инквизиции"), number("skullDonorWp", "Воля донора", 10)],
  "skull-multi": [number("skullArms", "Дополнительные руки", 1)],
  "redemption-warden": [
    samech, select("leftSpindle", "Левый шпиндель", spindle), select("rightSpindle", "Правый шпиндель", spindle)
  ],
  "redemption-reclaimer": [samech],
  "redemption-lurker": [samech],
  "techmite-exovator": [techmite, select("techmiteFrame", "Шасси", {
    feet: "Две ноги (Sturdy)", tracks: "Гусеницы", wheels: "Четыре колеса (SPD 9)"
  })],
  "techmite-oculi": [techmite]
};

export function servitorOptions(id) { return OPTIONS[id] || []; }

// Образцы берутся из штатных справочников, включая реальные свойства,
// формулы урона и особые правила. Меняем только независимые копии.
const { wp } = createBestiaryBuilders({ mapWeaponProps: true, weaponImg: "icons/svg/sword.svg" });
const stock = new Map();
for (const item of [...MECHANICUM_WEAPONS, ...MECHANICUM_TOOLS, ...IMPLANT_LIBRARY, ...GEAR_LIBRARY, ...TOOLS_LIBRARY]) {
  const name = item.name.split(" / ")[0];
  if (!stock.has(name)) stock.set(name, item);
}
for (const item of AELDARI_WEAPONS) {
  if (item.system?.book === "core" && !stock.has(item.name)) stock.set(item.name, item);
}
for (const npc of MECHANICUM_BESTIARY.filter(b => b.name.startsWith("Kataphron "))) {
  for (const {inline} of npc.kit) if (["armor", "weapon"].includes(inline?.type)) {
    stock.set("kat:" + inline.name.split(" / ")[0], inline);
  }
}
function equip(name, changes) {
  const item = stock.get(name);
  if (!item) throw new Error("Проверьте ссылку на предмет Механикум «" + name + "».");
  const { type, img, system } = item;
  const state = type === "implant" ? { installed: true } :
    type === "gear" ? { worn: true } : type === "tool" ? {} : { equipped: true };
  return { name: item.name, type, img: img || (type === "weapon" ? "icons/svg/sword.svg" : "icons/svg/item-bag.svg"),
    system: { ...structuredClone(system), ...state, ...changes } };
}
function pair(name, changes) { return [equip(name, changes), equip(name, changes)]; }
function device(name, description) {
  return { name, type: "gear", img: "icons/svg/item-bag.svg", system: { description, quantity: 1, worn: true } };
}
function refractor() {
  const { name, key, ...data } = SHIELD_COMPENDIUM.find(s => s.key === "refractor");
  return { name, type: "forcefield", img: "icons/svg/aura.svg",
    system: { ...data, status: "active", equipped: true, weight: 0 } };
}

function kataphron(v, c, selected) {
  const kit = v.addEquipment;
  if (v.id === "armed-kataphron-breacher") {
    kit.push(equip("kat:Kataphron Breachplate"),
      equip(c.breacherRight === "arc" ? "kat:Arc Claw" : "kat:Hydraulic Claw (Kataphron)"),
      equip({ arc: "kat:Heavy Arc Rifle", torsion: "kat:Torsion Cannon", plasma: "kat:Plasma Caliver" }[c.breacherLeft]));
  } else {
    kit.push(equip("kat:Kataphron Demiplate"),
      equip(c.destroyerRight === "grav" ? "kat:Heavy Grav-Cannon" : "kat:Kataphron Plasma Culverin"),
      equip(c.destroyerLeft === "cognis" ? "kat:Cognis Flamer (Kataphron)" : "kat:Phosphor Blaster"));
  }
  if (selected.has("armed-jotunn")) {
    // Книга, «Класс Х» — подвид Йотун, оба набора преимуществ, ноги сохранены.
    v.rarityDelta = 1;
    v.setWounds = 40;
    v.notes = "Шасси Йотуна. Сохраняет ноги и преимущества обоих классов. " +
      v.notes.replace("Гусеницы, ", "");
  } else kit.push(equip("Bionic Leg (Tracked)", { installed: "Обе ноги" }));
  if (c.kataphronLobotomy === "yes") {
    v.addTraits.push("Полная лоботомия");
    v.notes += " Действует только под прямым управлением через Ноосферу. Иммунитет к Страху, Шоку и Подавлению.";
  }
}

function tractoris(v, c) {
  if (c.tractorisPrimaris === "yes") {
    v.addAp = 1;
    v.addTraits = ["Size (1)", "Unnatural S (6)", "Unnatural T (6)"];
  }
  if (c.tractorisPlates === "yes") {
    v.addApByLocation = { head: 2, body: 3, leftArm: 2, rightArm: 2, leftLeg: 2, rightLeg: 2 };
  }
  v.notes += " " + ({
    basic: "Только одиночные атаки и избегания.",
    minimal: "Остановить атаку, если у противника останется меньше половины ран.",
    mirror: "Запоминает и повторяет движения противника.",
    pankration: "Быстрая атака каждый ход с накоплением +10 до +50. Задача противника — выстоять 5 раундов.",
    free: "Доступны все боевые приёмы."
  })[c.tractorisMode];
  v.notes += c.tractorisSafety === "lethal" ? " Ограничитель отключён." : " Останавливает атаку на 0 ран.";
}

// Маска Смерти использует уже существующий в системе профиль Отродья Хаоса.
let spawnRecord;
function deathmask(v, c) {
  spawnRecord ??= expandedGalaxyEntries().find(b => b.id === "chaos:ext:spawn");
  const { system, kit } = spawnRecord;
  v.setChars = Object.fromEntries(Object.entries(system.characteristics)
    .filter(([k]) => k !== "inf").map(([k, stat]) => [k, stat.base]));
  if (c.deathmaskTzeentch !== "yes") v.setChars.wp = 10;
  v.setWounds = system.wounds.max;
  v.setSize = system.size;
  v.addSkills = Object.fromEntries(Object.entries(system.skills).map(([k, sk]) => [k, sk.rank]));
  v.removeWeapons = ["Fists"];
  v.removeTraits = ["Natural Weapons", "Dark Sight"];
  v.removeTalents = ["Ambidextrous", "Jaded", "Nerves of Steel", "Two Weapon Wielder"];
  v.addTraits = kit.filter(k => k.inline?.type === "trait").map(k => k.inline.name.split(" / ")[0]);
  v.addTalents = kit.filter(k => k.pack === "talents").map(k => k.q[0]);
  v.addEquipment.push(structuredClone(kit.find(k => k.inline?.type === "weapon").inline));
}

export function configureServitor(v, c, selected) {
  // Исторические строки addWeapons содержали «ИЛИ», описания доспехов и
  // необязательное вооружение. В новый движок передаём только готовые Item.
  delete v.addWeapons;
  const kit = v.addEquipment = [];
  const best = { quality: "best" };
  const good = { quality: "good" };
  if (v.id.startsWith("armed-clade-") && c.fullClade === "yes") {
    v.addChars = { ws: 5, bs: 5, s: 5, t: 5, ag: 5, int: 5, per: 5 };
    v.notes += " Полный состав Клады подтверждён.";
  }
  if (v.base === "redemption") v.raritySet = { other: 4, jericho: 3, samech: 2 }[c.samechRegion];
  if (v.base === "techmite") v.raritySet = { other: 3, necromunda: 2, squats: 1 }[c.techmiteRegion];
  if (c.weaponArms) {
    for (let i = 0; i < Number(c.weaponArms); i++) kit.push(equip("Bionic Arm (Weapon)"));
  }
  switch (v.id) {
    case "armed-pugnis":
      for (let i = 0; i < Number(c.pugnisArms); i++) {
        kit.push(wp("Servo-Arm / Серво-Рука", { range: 5, damage: "1d10+14", damageType: "impact", pen: 0,
          balance: -2, props: ["imprecise","primitive","reinforced"], special: "Кулак. Досягаемость 1–5." }).inline);
      }
      break;
    case "armed-clipeus":
      kit.push(refractor());
      if (c.clipeusGladius === "yes") kit.push(wp("Clipeus Gladius / Гладиус Клипея", {
        range: 3, damage: "1d10+14", damageType: "energy", weaponType: "power", pen: 5, balance: 1,
        props: ["powerField","shocking"], special: "Меч. Досягаемость 1–3."
      }).inline);
      break;
    case "armed-incendio":
      kit.push(...pair("Bionic Arm (Weapon)"), ...pair("Incendine Igniter"));
      break;
    case "armed-spatha":
      kit.push(equip("Лазпистолет", best), equip("Ручной Огнемёт", best),
        equip("Плазменный Пистолет", best), equip(c.spathaRight === "fist" ? "Силовая Перчатка" : "Дуговая Клешня", best));
      break;
    case "armed-velox":
      kit.push(...pair("Bionic Arm (Weapon)"), ...pair("Нейральный Кнут"));
      break;
    case "armed-arco-eviscerator":
      kit.push(equip("Chem Injector"));
      break;
    case "armed-warden":
      kit.push(...pair("Ballistic Mechadendrite"));
      break;
    case "armed-evac":
      kit.push(...pair("Bionic Arm (Weapon)"), ...pair("Паутинник", { special: "Снят с сервитора — необратимо повреждён." }),
        equip("Auspex", { reminder: "Только режим обнаружения жизни." }));
      break;
    case "armed-karkinos":
      kit.push(...pair("Максима Болтер", { special: "Наплечное крепление. Оба болтера стреляют за Полное действие." }));
      break;
    case "armed-ravager":
      // Подрывной заряд из Корбука: 3d10+2×M, M=15. Особый Blast (5).
      kit.push(equip("Подрывной Заряд", { weight: 15, damage: "3d10+30", special: "Встроенный. Подрыв свободным действием или через вокс.",
        weaponProps: [{key:"blast",rating:5}, {key:"tearing"}] }));
      break;
    case "armed-psyker":
    case "skull-mimir":
      v.addTraits = ["Psyker (" + (v.base === "armed" ? 1 : 3) + ", " + (c.psykerType === "bound" ? "Связанный" : "Несвязанный") + ")"];
      break;
    case "armed-clade-breacher":
      kit.push(...pair("Bionic Arm (Weapon)"), ...pair("Лазрезак", c.fullClade === "yes" ? { damage: "5d10+10" } : {}));
      break;
    case "armed-clade-autoproxy":
      kit.push(equip("Auspex", { ...good, weight: 5 }), equip("Bionic Eye", good), equip("Retinal Display"),
        equip("Vox Caster"), equip("Prehensile Dataspike"));
      break;
    case "armed-clade-technomedic":
      kit.push(equip("Medkit", { ...good, reminder: "Второй эффект." }), equip("Combi-Tool", good));
      if (c.fullClade === "yes") v.addTalents.push("Master Chirurgeon");
      break;
    case "armed-deathmask":
      kit.push(equip("Auspex", { weight: 50 }), equip("Chem Injector", { ...best, reminder: "Второй эффект." }));
      deathmask(v, c);
      v.raritySet = { other: 4, chaos: 3, polix: 2 }[c.deathmaskOwner];
      break;
    case "armed-tractoris":
      tractoris(v, c);
      break;
    case "armed-jotunn":
      kit.push(...pair("Bionic Arm (Weapon)"), ...pair("Силовая Перчатка"));
      break;
    case "armed-kataphron-destroyer":
    case "armed-kataphron-breacher":
      kataphron(v, c, selected);
      break;
    case "labor-heavy-repair":
      kit.push(equip("Combi-Tool"));
      break;
    case "labor-macro":
      kit.push(...pair("Manipulator Mechadendrite"));
      break;
    case "labor-janus":
      kit.push(device("Бионика Януса", "Всё тело, кроме мозга и нервов, заменено бионикой Good.Q."));
      kit.at(-1).system.quality = "good";
      break;
    case "raptor-psyber-raven":
      kit.push(equip("Auspex", { ...good, weight: 5 }));
      break;
    case "mastiff-hardcase":
      kit.push(equip("Auspex"));
      if (c.fromNecromunda === "yes") v.raritySet = 3;
      break;
    case "mastiff-bullpup":
      kit.push(equip("Mag-Boots", { quantity: 2 }));
      if (c.bullpup === "shock") v.modifyWeapons = [{ match: "Bite", addProps: ["shocking"] }];
      else v.notes += " Активно усиление Tearing. Бросьте дополнительный кубик и отбросьте два наименьших.";
      break;
    case "skull-rage":
      kit.push(equip("Beta-Wave Generator (Инструмент)"));
      break;
    case "skull-dominator":
      if (c.ironHands === "yes") v.raritySet = 1;
      kit.push(equip("Auspex", { weight: 5 }));
      break;
    case "skull-null":
      if (c.inquisition === "yes") v.raritySet = 3;
      v.setChars = { wp: Number(c.skullDonorWp) };
      break;
    case "skull-multi":
      v.rarityDelta = Number(c.skullArms);
      v.addTraits = ["Multiple Arms (" + (v.rarityDelta + 1) + ")"];
      v.notes += " Всего креплений с учётом штатного — " + (v.rarityDelta + 1) + ".";
      break;
    case "redemption-warden":
      for (const mount of [c.leftSpindle, c.rightSpindle]) {
        if (mount !== "none") kit.push(equip(mount === "chain" ? "Пиломеч" : "Силовой Меч"));
      }
      break;
    case "redemption-reclaimer": {
      const webber = equip("Паутинник", { reload: "2" });
      webber.system.weaponProps.push({key: "independent"});
      kit.push(equip("Auspex", { weight: 15, reminder: "Режим обнаружения жизни." }), webber);
      break;
    }
    case "redemption-lurker":
      kit.push(equip("Vox Caster"), equip("Loud Hailer", best), device("Вокс-линк", "Встроенный узел вокс-связи."));
      break;
    case "techmite-exovator":
      kit.push(device("Шахтёрский инструмент", "Встроенный рабочий инструмент техмита."));
      if (c.techmiteFrame === "wheels") v.setSpeed = 9;
      else if (c.techmiteFrame === "tracks") kit.push(equip("Bionic Leg (Tracked)", { installed: "Обе ноги" }));
      else v.addTraits.push("Sturdy");
      break;
    case "techmite-oculi":
      kit.push(equip("Auspex", good));
      break;
  }
  return v;
}
