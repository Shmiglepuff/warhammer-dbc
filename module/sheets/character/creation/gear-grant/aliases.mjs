// module/sheets/character/creation/gear-grant/aliases.mjs
// Константы, словари псевдонимов и утилиты нормализации стартового снаряжения.

import { classifyImplant } from "../../../../constants/body-map.mjs";

export const GEAR_PACK_NAMES = [
  "weapons", "armor", "gear", "ammunition", "shields", "tools",
  "armour-systems", "weapon-mods", "armor-mods", "implants", "chemistry"
];

/** Стартовое снаряжение расы Астартес для начинающего игру Примарис (Mk X Primaris + альтернативный выбор оружия). */
export const PRIMARIS_RACE_GEAR = "Mk X Primaris, L. Bolter или L. Bolt Pistol или L. Heavy Bolt Pistol или L. Bolt Rifle, Astartes Combat Knife";

const PRIMARIS_ARCH_GEAR = {
  chosen:   "L. Chain Weapon (до R1) или L. Flamer или Pyreblaster, L. Meltagun или L. Plasmagun или Plasma Incinerator или Assault Plasma Incinerator или Melta Rifle",
  seeker:   "L. Combi-Bolter / L. Storm Bolter / L. Stalker Bolter / Atrox Bolt Rifle / Auto Bolt Rifle / Heavy Bolt Rifle / Shrike Bolt Rifle / Las-Fusil; +Ammo Selector; 4 магазина болтов до R2 и 2 до R3 или 20 обойм Хот-Шот Дампер для Лаз Фузеи за каждую замену магазина болтов R2 и 40 за каждую замену болтов R3; L. Combi-Flamer (Best.Q) / L. Combi-Melta (Good.Q) / L. Combi-Plasma / L. Auxiliary Grenade Launcher (Best.Q)",
  havoc:    "L. Heavy Bolter / L. Plasma Cannon / L. Multimelta / L. Autocannon / Assault Bolter / Plasma Exterminator / Heavy Melta Rifle / Accelerator Autocannon, Backpack Feed или Heavy Power Cable",
  sorcerer: "L. Bolt Pistol или Heavy Bolt Pistol, L. Force Weapon (до R4)"
};

const PRIMARIS_ARCH_BY_NAME = {
  "избранный": "chosen",
  "искатель":  "seeker",
  "хавок":     "havoc",
  "чародей":   "sorcerer"
};

/**
 * Разделяет строку снаряжения на верхнем уровне по `,` и `;` (не разрывая текст внутри скобок).
 */
export function splitGearTopSegments(str) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of String(str || "")) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0 && (ch === "," || ch === ";")) {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/**
 * Заменяет стартовое снаряжение архетипа для Примарис:
 * - применяет альтернативные наборы оружия Избранного, Искателя, Хавока и Чародея;
 * - убирает дублирующуюся стартовую броню архетипа (напр. Scout Carapace или L. Power Armour (Эгида)),
 *   поскольку любой выбор стартовой брони Примарис заменяется на Mk X Primaris.
 */
export function primarisOverrideArchGear(arch, archKey = "") {
  const key = String(archKey || "").trim().toLowerCase()
    || PRIMARIS_ARCH_BY_NAME[String(arch?.name || "").trim().toLowerCase()]
    || "";
  const raw = PRIMARIS_ARCH_GEAR[key] ?? String(arch?.gear || "");
  if (!raw.trim()) return "";
  const kept = splitGearTopSegments(raw).filter(seg => {
    if (/модификац|систем[а-я]*\s+для\s+брони|шлем-череп|интегрирован/i.test(seg)) return true;
    if (/терминатор|экзо[\s-]?костюм|terminator|exo[\s-]?suit/i.test(seg)) return true;
    return !/\b(?:power\s+armou?r|scout\s+carapace|carapace|flak\s+armou?r|mesh\s+armou?r)\b|силов[а-я]*\s+брон|панцирь\s+скаут/i.test(seg);
  });
  return kept.join(", ");
}

export const LINKED_CUSTODES_WEAPONS = {
  "Копьё Стража": "Болт-Каст (Копьё Стража)",
  "Клинок Часового": "Болт-Каст (Клинок Часового)",
  "Топор Кастеляна": "Болт-Каст (Топор Кастеляна)",
  "Доспех Аллари": "Наручный Гранатомёт «Баллистус»",
  "Executioner Pistol / Пистолет Палача (проф. 1: Болт)": "Пистолет Палача (проф. 2: Игла)"
};

// Локальные псевдонимы стартового снаряжения (Мандрагора, Примарис, Астартес), чтобы точно резолвились в паках.
export const EXTRA_GEAR_ALIASES = {
  "glimmersteel blade": "блестящий клинок",
  "xenohide tunic": "туника из ксеношкуры",
  "stalker bolter": "сталкер болтер",
  "atrox bolt rifle": "болт винтовка атрокс",
  "storm bolter": "шторм болтер",
  "ammo selector": "селектор патронов",
  "mk x primaris": "мк x примарис",
  "heavy bolt pistol": "тяжёлый болт пистолет",
  "bolt rifle": "болт винтовка",
  "auto bolt rifle": "авто болт винтовка",
  "heavy bolt rifle": "тяжёлая болт винтовка",
  "shrike bolt rifle": "болт винтовка сорокопут",
  "las fusil": "лаз фузея",
  "assault bolter": "штурмовой болтер",
  "pyreblaster": "пиробластер",
  "plasma incinerator": "плазменный испепелитель",
  "assault plasma incinerator": "штурмовой плазменный испепелитель",
  "heavy plasma incinerator": "тяжёлый плазменный испепелитель",
  "plasma exterminator": "плазменный экстерминатор",
  "melta rifle": "мельта винтовка",
  "heavy melta rifle": "тяжёлая мельта винтовка",
  "accelerator autocannon": "ускорительная автопушка",
  "autogun": "автоган",
  "crozius arcanum": "крозиус арканум",
  "agaith": "ложное лицо agaith",
  "dathedhi": "голокостюм dathedi",
  "smoke grenade": "дымовая",
  "corsair jet pack": "corsar jet pack",
  "серворука": "серво рука",
  "hekatarii blade": "гекатрийский клинок",
  "hekatrii blade": "гекатрийский клинок",
  "monofilament pistol": "мононитевый пистолет",
  "ranger rifle": "винтовка рейнджера",
  "ranger long rifle": "длинная винтовка рейнджера",
  "eldar lasgun": "эльдарский лазган",
  "shuriken catapult": "сюрикен катапульта tuelean",
  "shuriken pistol": "сюрикен пистолет murehk",
  "star pistol": "звёздный пистолет",
  "cloudsweeper": "сметающий облака",
  "agonizer": "агонайзер",
  "needler pistol": "иглопистолет",
  "needler rifle": "игловинтовка",
  "drukhari pistol needler": "иглопистолет",
  "drukhari autogun": "автоган",
  "dragon s breath pistol": "пистолет драконьего дыхания",
  "farseer armour": "броня провидца",
  "farseer armor": "броня провидца",
  "punch dagger": "тычковый кинжал",
  "единиц химических реагентов": "chemical reagents",
  "химических реагентов": "chemical reagents",
  "химические реагенты": "chemical reagents",
  "xenomesh armour": "ксеноячеистая броня",
  "kabalite armour": "кабалитская броня",
  "wychsuit": "ведьмин костюм",
  "eldar void armor": "эльдарская пустотная броня",
  "eldar void armour": "эльдарская пустотная броня",
  "swooping hawk lasblaster": "лазбластер пикирующего ястреба",
  "spectral wings": "спектральные крылья",
  "chem injector": "химинъектор",
  "surgical kit": "хирургический набор",
  "chemical laboratory": "химическая лаборатория",
  "chemistry analyzer": "химический анализатор",
  "enzyme vat": "ферментный чан",
  "spirit stone": "камень душ",
  "sacrificial athame": "жертвенный атам",
  "snare gun": "сеткомет",
  "webber": "паутинник",
  "xeno hides": "ксено шкуры",
  "orthlak duel revolver": "дуэльный револьвер ортхлак альт",
  "dragon s breath flamer": "огнемет драконьего дыхания",
  "pistol lasblaster": "пистолет лазбластер",
  "lasblaster pistol": "пистолет лазбластер",
  "flak longcoat": "флак шинель",
  "reinforced flak": "укрепленный флак",
  "carapace chestplate": "панцирный нагрудник",
  "sabbat power armour": "силовая броня саббат",
  "sabbat power armor": "силовая броня саббат",
  "void carapace": "пустотный панцирь",
  "light carapace": "легкий панцирь",
  "mesh undersuit": "ячеистый поддоспешник",
  "heavy mesh armour": "тяжелая ячеистая броня",
  "heavy mesh armor": "тяжелая ячеистая броня",
  "enforcer carapace": "панцирь силовиков",
  "syntskin bodyglove": "комбинезон из синтекожи",
  "synskin bodyglove": "комбинезон из синтекожи",
  "hotshot lasgun": "хотшот лазган",
  "hotshot volleygun": "хотшот залпвинтовка",
  "missile launcher": "ракетная установка",
  "auxiliary grenade launcher": "вспомогательный гранатомет",
  "astartes combat shield": "боевой щит астартес",
  "assault shotgun": "штурмовой дробовик",
  "lascarbine": "лазкарабин",
  "power rapier": "силовая рапира",
  "dueling laser": "дуэльный лазер",
  "digital laser": "пальцевый лазер",
  "digital needler": "пальцевый игольник",
  "lock shield": "оцепительный щит",
  "stun grenade": "оглушающая",
  "stun grenades": "оглушающая",
  "stun": "оглушающая",
  "smoke grenades": "дымовая",
  "choke grenade": "газовая бомба",
  "choke grenades": "газовая бомба",
  "dartcaster": "дротикомет",
  "storm axe": "штормовая секира",
  "backpack feed": "ранцевое питание",
  "полевой розарий капеллана": "розарий",
  "розарий капеллана": "розарий",
  "silencer": "глушитель",
  "pistol grip": "пистолетная рукоятка",
  "jack chains": "стальные колодки",
  "multikey": "мультиключ",
  "auspex": "ауспекс",
  "hand crossbow": "ручной арбалет",
  "pict recorder": "пикт кастер",
  "нечистый том": "нечестивые тома",
  "пары силовых наручников": "шоковые наручники",
  "штык": "штык винтовка",
  "имплант левой руки": "бионическая рука стандарт",
  "болтер полночь": "болтер полночь астартес",
  // Некроны (Liber Aeternum)
  "гаусс расщепитель": "гаусс свежеватель",
  "клинок пустоты": "пустотный клинок",
  "частичный кастер": "корпускулярный метатель",
  "частичный пистолет": "корпускулярный метатель",
  "частичный лучемет": "корпускулярный излучатель",
  "боевая коса гвардии": "боевая коса",
  "гиперфазовые молотильные клинки": "гиперфазовая молотилка",
  "встроенные когти свежевателя": "когти свежевателя",
  "единицы живого металла": "единица живого металла",
  "единиц живого металла": "единица живого металла",
  "посох света": "посох света ближний бой",
  "жезл завета": "жезл завета ближний бой"
};

export const normGear = s => String(s || "").toLowerCase().replace(/ё/g, "е").replace(/[‑–—]/g, "-")
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const PAIRED_IMPLANT_KINDS = new Set(["eye", "arm", "leg"]);
export const isPairedImplant = doc => PAIRED_IMPLANT_KINDS.has(classifyImplant(doc?.name, doc?.system?.installed)?.kind);

export const cleanGearName = txt => {
  let s = String(txt || "").replace(/\*\*/g, "").replace(/^\s*\d+\s*(?:×|x|х)?\s*/i, "")
    .replace(/^[^:]{2,}:\s*/, "").replace(/^l\.\s*/i, "").replace(/^\+/, "")
    .replace(/^перекрашенн[а-яё]*\s+/i, "");
  while (/\([^()]*\)/.test(s)) s = s.replace(/\([^()]*\)/g, "");
  return s
    .replace(/\s+(?:poor|common|good|best|arts)\.?q\b/gi, "")
    .replace(/\s+под\s+рясой(?:\s+[а-яё]+)?$/i, "")
    .replace(/\s+с\s+заплечной\s+батареей$/i, "")
    .replace(/\s+с\s+\d+\s+модификац[а-яё]*.*$/i, "")
    .replace(/[.;]+$/g, "").replace(/\s+—.*$/, "").trim();
};

export function gearPackIdsForKind(kind) {
  if (kind === "any") return ["weapons", "armor", "gear", "tools"];
  if (kind === "implant") return ["implants"];
  if (kind === "chemistry") return ["chemistry"];
  if (kind === "ammo") return ["ammunition"];
  if (kind === "weaponMod") return ["weapon-mods"];
  if (kind === "armorMod") return ["armor-mods"];
  if (kind === "system") return ["armour-systems"];
  if (kind === "melee" || kind === "ranged" || kind === "weapons") return ["weapons"];
  if (kind === "armor") return ["armor"];
  if (kind === "forcefield" || kind === "shields") return ["shields"];
  return ["gear", "tools"];
}
