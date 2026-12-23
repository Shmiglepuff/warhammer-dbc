import { VOID_NOVA_SHELLS, VOID_TORPEDO_WARHEADS } from "./void-warheads.mjs";
// ════════════════════════════════════════════════════════════════════════
//  Библиотека корабельных узлов (Warhammer DBC) для компендиума
//  "warhammer-dbc.ship-components". Раскладывается по папкам категорий.
//  Свойства (Aspects) парсятся в структурные system.shipProps[].
//  Энергия: двигатели вырабатывают (power < 0), прочие потребляют (power > 0).
//  Пустотные щиты дают VS через modChar=voidShields, modValue=Щиты.
// ════════════════════════════════════════════════════════════════════════

import { VOID_SHIP_TABLES } from "./void-ship-tables.mjs";
import { SHIP_PROPERTIES } from "./ship-properties.mjs";
import { SHIP_CARGO_PRESETS } from "./ship-cargo-catalog.mjs";

const IMG = "icons/svg/item-bag.svg";

// Имя свойства (как в книге, en без рейтинга) → ключ реестра.
const SHIP_PROP_ALIASES = {};
for (const def of Object.values(SHIP_PROPERTIES)) {
  const base = def.en.replace(/\s*\(.*\)\s*$/, "").trim();
  SHIP_PROP_ALIASES[base.toLowerCase()] = def.key;
}

// Строка свойств → { shipProps:[{key,rating,rating2}], notes:[...] }
export function parseShipProps(str) {
  if (!str || /^нет$/i.test(str.trim())) return { shipProps: [], notes: [] };
  str = str.replace(/−/g, "-");
  const tokens = []; let depth = 0, cur = "";
  for (const ch of str) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { tokens.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) tokens.push(cur.trim());

  const shipProps = [], notes = [];
  for (const tok of tokens) {
    if (!tok) continue;
    const m = tok.match(/^(.*?)\s*\((.*)\)\s*$/);
    let name = tok, rating = null;
    if (m) { name = m[1].trim(); rating = m[2].trim(); }
    const key = SHIP_PROP_ALIASES[name.toLowerCase()];
    if (!key) { notes.push(tok); continue; }       // «Особое», неизвестное → памятка
    const entry = { key };
    if (rating != null) {
      // Два разделителя: «X/Y» (оба числовые) и «X; Y» — во втором Y это категория
      // текстом («Devastating (2; лэнсы)»), поэтому она уходит в памятку.
      entry.value = rating;
      const sep = rating.includes(";") ? ";" : "/";
      const slash = rating.split(sep);
      if (slash[1] != null) entry.scope = slash.slice(1).join(sep).trim();
      // «+5» и «-3» — тоже числа: Effective Distance (+5; авгуры), Scent in Warp (-3).
      const num = (t) => {
        const v = String(t ?? "").trim().replace(/^\+/, "");
        if (v === "-¼") return -0.25;
        const clean = v.replace(/(\d)\s+(?=\d{3}\b)/g, "$1");
        return /^-?\d+(?:\.\d+)?$/.test(clean) ? Number(clean) : NaN;
      };
      const r1 = num(slash[0]);
      if (Number.isFinite(r1)) {
        entry.rating = r1;
        if (String(slash[0] ?? "").trim().startsWith("+")) entry.additive = true;
        if (slash[1] != null) {
          const r2 = num(slash[1]);
          if (Number.isFinite(r2)) entry.rating2 = r2;
          else notes.push(`${name} (2): ${slash[1].trim()}`);
        }
      } else {
        if (key === "inbuild") {
          const fixed = rating.match(/^(.+),\s*(\d+)\s*\/\s*(\d+)$/);
          if (fixed) Object.assign(entry, { component: fixed[1], count: Number(fixed[2]), power: Number(fixed[3]) });
        }
        notes.push(`${name}: ${rating}`);          // нечисловой рейтинг (1d5 недель и т.п.)
      }
    }
    shipProps.push(entry);
  }
  return { shipProps, notes };
}

// Сборка узла. o: { kind, hulls, props, pgen, p, spc, sp, r, shields }
// Извлекает суммарный бонус Грузоподъёмности (LC) / Пассажировместимости (PC)
// из строки свойств. Открытый и тайный отсеки работают одновременно.
function sumCapacity(str, code) {
  const re = new RegExp(`\\b${code}\\s*\\(\\s*(\\d+)`, "g");
  let m, total = 0;
  while ((m = re.exec(str || "")) !== null) total += Number(m[1]) || 0;
  return total;
}

const HULL_CATEGORY_TO_SHIPTYPE = Object.freeze({
  "Транспорты":        "transport",
  "Рейдеры":           "raider",
  "Фрегаты":           "frigate",
  "Лёгкие крейсеры":   "lightCruiser",
  "Крейсеры":          "cruiser",
  "Линейные крейсеры": "battlecruiser",
  "Гранд-крейсеры":    "grandCruiser",
  "Линкоры":           "battleship"
});

function hullShipTypeFromFolder(folder) {
  if (Array.isArray(folder)) {
    for (const seg of folder) {
      if (HULL_CATEGORY_TO_SHIPTYPE[seg]) return HULL_CATEGORY_TO_SHIPTYPE[seg];
    }
  } else if (typeof folder === "string" && HULL_CATEGORY_TO_SHIPTYPE[folder]) {
    return HULL_CATEGORY_TO_SHIPTYPE[folder];
  }
  return "";
}

function C(folder, name, o) {
  const { shipProps, notes } = parseShipProps(o.props || "");
  if (o.note) notes.push(o.note);
  const isDrive = o.kind === "drive";
  const power = isDrive ? -(o.pgen || 0) : (o.p || 0);
  const sys = {
    voidId: o.id, voidPage: o.page, voidName: o.title, voidSection: o.section,
    kind: o.kind, power, space: o.spc ?? 0, sp: o.sp ?? 0,
    rarity: o.r ?? 0, quality: "common",
    hulls: o.hulls || "", aspects: notes.join(". "), book: o.book ?? "void", description: o.desc || "", notes: "",
    essential: !!o.essential, external: Boolean(o.external || shipProps.some(p => p.key === "external")), damaged: false,
    lcBonus: sumCapacity(o.props, "LC"), pcBonus: sumCapacity(o.props, "PC"),
    modChar: "", modValue: 0, shipProps,
    hull: { shipType: "", spaceMax: 0, powerGen: 0, turnArc: "90°", weaponCapacity: "", hullIntegrity: 0 },
    chars: { speed: 0, manoeuvrability: 0, detection: 0, voidShields: 0, armour: 0, turretRating: 0 },
    weapon: { wType: "macrobattery", strength: 0, damage: "", crit: 0, range: 0, arc: "" }
  };
  if (o.kind === "hull") {
    sys.power = 0; sys.space = 0;        // корпус не потребляет/не занимает пространство — он его даёт
    sys.hull = {
      shipType: o.shipType || hullShipTypeFromFolder(folder), headway: o.hdw, people: o.people,
      spaceMax: o.spc ?? 0, powerGen: o.pgen ?? 0,
      turnArc: o.turn || "90°", weaponCapacity: o.wc || "", hullIntegrity: o.hi ?? 0
    };
    sys.chars = {
      speed: o.spd ?? 0, manoeuvrability: o.mn ?? 0, detection: o.dt ?? 0,
      voidShields: 0, armour: o.arm ?? 0, turretRating: o.tr ?? 0
    };
  }
  if (o.maxPower) sys.maxPower = o.maxPower;
  if (o.kind === "augur") {
    sys.modChar = "detection";
    sys.modValue = o.dt;
    sys.augurRange = o.rng;
  }
  if (o.kind === "voidShield" && (o.shields ?? 0) > 0) { sys.modChar = "voidShields"; sys.modValue = o.shields; }
  if (o.kind === "weapon") {
    sys.weapon = {
      wType: o.wtype || "macrobattery", strength: o.s ?? 0, damage: o.dmg || "",
      crit: o.crit ?? 0, range: o.rng ?? 0, minRange: o.minRng ?? 0, magazine: o.magazine ?? 0, arc: o.arc || ""
    };
  }
  return { name, type: "component", img: IMG, folder, system: sys };
}

// Снаряжение корабля — предметы-грузы (тип "cargo"). o: { ct, lc, r, desc }
function E(folder, name, o) {
  return {
    name, type: "cargo", img: IMG, folder,
    system: {
      cargoType: o.ct || "equipment", lc: o.lc ?? 1, quantity: o.qty ?? 1, quality: "common",
      book: o.book ?? "void", rarity: o.r ?? 0, rarityManual: true, baseRarity: "", description: o.desc || ""
    }
  };
}

const SNAR_SHIP = ["Снаряжение", "Корабельное"];
const SNAR_WAR  = ["Снаряжение", "Боеголовки"];
const SNAR_NAV  = ["Снаряжение", "Системы наведения"];
const SNAR_MYST = ["Снаряжение", "Мистическое"];
const SNAR_STAT = ["Снаряжение", "Стационарное"];

// Один паспорт на каждый вариант совместимости. Параметры корпуса и узла
// берём из сводной таблицы, дополнительные правила — из статьи на странице page.
export const SHIP_COMPONENTS = VOID_SHIP_TABLES.flatMap(({ section, kind, folder, rows }) =>
  rows.map(row => C(folder, row.name, { ...row, kind, section, essential: section >= 56 && section <= 68 }))
);

// ════════════════════════════════════════════════════════════════════════
//  Снаряжение корабля (грузы) — папка «Снаряжение» в компендиуме.
// ════════════════════════════════════════════════════════════════════════
// Книга Пустоты, с. 176–179. Склад и окно стрельбы используют одни и те же профили.
const LEGACY_WARHEAD_NAMES = {"plasma": "Боеголовка: Плазменная", "boarding": "Боеголовка: Абордажная", "melta": "Боеголовка: Мельта", "virus": "Боеголовка: Вирусная", "vortex": "Боеголовка: Вортексная", "atomic": "Боеголовка: Атомная", "drukhari": "Боеголовка: Кровопийца (друкхари)", "sonic": "Боеголовка: Звуковая (эльдар)", "hacker": "Боеголовка: Взломщик"};
function voidStock(folder, name, key, spec, ct = "ammo", lc = 1) {
  const part = E(folder, name, { ct, lc, r: spec.r, desc: spec.special });
  Object.assign(part.system, { voidId: key, source: "Книга Пустоты, с. " + spec.page });
  return part;
}
const _SHIP_EQUIPMENT = [
  ...VOID_NOVA_SHELLS.map(w => voidStock([...SNAR_SHIP, "Снаряды нова-орудия"], w.label, "nova-" + w.id, {
    ...w, special: [w.dmg ? "Урон " + w.dmg : "Особое действие", "Штук за успех: " + w.perSuccess, w.special].join(". ")
  })),
  ...VOID_TORPEDO_WARHEADS.map(w => voidStock(SNAR_WAR, LEGACY_WARHEAD_NAMES[w.id] || w.label, "torpedo-" + w.id, {
    ...w, special: ["SPD " + w.spd + " · RNG " + w.rng, w.dmg ? "Dmg " + (w.hits ? "(" + w.hits + ") × " : "") + w.dmg : "Особое действие",
      w.crit ? "Crit " + w.crit : "", w.tp ? "Terminal Penetration (" + w.tp + ")" : "", w.special].filter(Boolean).join(". ")
  })),
  voidStock(SNAR_SHIP, "Навигационный пси-маяк", "psy-beacon", {"label": "Навигационный пси-маяк", "r": 4, "special": "Эти психические маяки объявлены богохульством против Омниссии и являются сплавом технологических чудес с заточенными внутри душами псайкеров. Их психические вопли, если знать тональность, облегчают навигацию к системам через варп. Вопль: каждый пси-маяк, находящийся на борту, даёт кораблю High Spirit (−1) и имеет свойство Heretech (Psykers). Развёрнутый и активированный в системе пси-маяк даёт +15 к тестам Navigation (Warp) при полёте в эту систему для тех, кто знает тональность вопля маяка. Эту тональность можно записать на навигаторскую варп-карту или передать устно.", "page": 176}, "equipment", 1),
  voidStock(SNAR_NAV, "Система наведения: Стандартная", "standard", {"label": "Стандартная система наведения", "r": 0, "special": "Большинство торпед имеет такие духи машин, они используют авгурные системы для сканирования траектории полёта в поисках признаков корабельной массы, потоков радиации, тепла и других показаний. Все торпеды комплектуются этой системой наведения, она не меняет их Редкость.", "page": 179}, "ammo", 1),
  voidStock(SNAR_NAV, "Система наведения: Самонаводящаяся", "seeking", {"label": "Самонаводящаяся торпеда", "r": 2, "special": "Лишь немногие из ведущих миров-кузен сохранили возможности для производства самонаводящихся систем наведения. Торпеды, оборудованные этими системами, содержат адаптивные когитаторы и логические машины, неустанно анализирующие защитные действия цели. Комбинация редкости и боевой эффективности придаёт этим торпедам практически легендарный статус.", "page": 179}, "ammo", 1),
  voidStock(SNAR_NAV, "Система наведения: Быстрогорящая", "short-burn", {"label": "Быстрогорящая торпеда", "r": 1, "special": "Эти торпеды оснащены двигателями, которые горят существенно ярче, но значительно быстрее расходуют свой ресурс. Такие изменения в динамике двигателя приводят к увеличению ускорения, что даёт торпедам более высокую скорость за счёт меньшего времени полёта. Это, однако, вызывает перенапряжение авгуров машинной души стандартной системы наведения, поэтому требуется использование более быстрого и агрессивного духа машины. Двигатель горит ярче, но топливо кончается быстрее. Поэтому SPD торпеды получает +5, а RNG становится вдвое меньше (окр. ▲).", "page": 179}, "ammo", 1),
  voidStock(SNAR_NAV, "Система наведения: Управляемая", "guided", {"label": "Управляемая торпеда", "r": 1, "special": "Система связи по точному лучу позволяет корректировать курс управляемой торпеды. Это позволяет талантливому пилоту не менять курс торпеды до самого последнего момента перед ударом. Дополнительные манёвренные двигатели и системы связи достаточно редки, но производятся несколькими мирами-кузнями. В начале движения торпеды один из персонажей или НИП, находящихся на корабле, выпустившем торпеду, проходит тест Tech-Use(I) + DT +0. При Успехе персонаж может изменить направление движения торпеды до 45°. За каждый Успех он может уменьшить скорость движения торпеды на 1 ПЕ в СХ. Если вражеское судно предварительно произвело действие Активная авгурия для определения типа торпед на стартовой площадке, оно распознаёт признаки управляемых торпед. В этом случае персонаж на целевом судне может пройти тест Tech-Use(I) −40. В случае Успеха, целевое судно захватывает контроль над управляемыми торпедами и может перенаправить их на любую цель в пределах оставшейся дальности полёта.", "page": 179}, "ammo", 1),
  voidStock(SNAR_MYST, "Навигаторские карты варп-маршрутов", "nav-maps", {"label": "Навигаторские карты варп-маршрутов", "r": 1, "special": "Варп-маршруты — это больше, чем привычные нам тропы в имматериуме, и совсем не похожи на обычные маршруты в реальном пространстве. Они существуют как абстрактные концепции, передаваемые в разум навигаторов психически. Эти сведения могут быть зашифрованы в психически заряженном свитке, в посохе, заполненном навигационными тайнами семьи или сервочерепе, некогда принадлежавшем почитаемому предку. Навигатор может простым касанием получить содержащуюся в хранилище информацию, зачастую — после прочтения тайной мантры, и инстинктивно находит искомую им информацию. После этого понимание варп-маршрута наполняет его разум. Однако чтобы защитить семейные тайны, сама информация шифруется тайными и непостижимыми шифрами. Навигатор может автоматически «прочесть» карту маршрутов, созданную его домом. Но остальным Проводникам и в случае карт чужих домов взлом шифра требует теста Forbidden Lore (Navigators)(I) −30. Расшифрованная карта может как даровать различные бонусы, так и нарративно указать персонажам наиболее безопасные пути. Кроме того, некоторые карты специально создаются с ошибками, и при их использовании требуется пройти тайный тест Forbidden Lore (Navigators)(I) −20, чтобы заметить ошибки. Следование ошибочной карте может как завести судно в совершенно не те системы, так и сознательно привести к варп-штормам или скопищам демонов. Обычно карты описывают лишь один регион космоса — например, один сектор или Иерихонский предел. Если в карту занесён ещё один регион — редкость карт вырастает на 1. Карты варп-штормов же представляют собой предметы невероятной редкости и обычно находятся лишь в руках навигаторов на службе Губительным Силам, что повышает их редкость на 1, а для лоялистов — на 3. Кроме того, чтение таких карт, если у навигатора значение Порчи ниже 20, при каждом использовании приносит ему 1d5 Порчи. Однако карты, если на них отмечены нужные Проводнику варп-маршруты, дают ему бонус +10 на тесты Чтения знамений, а отмеченные на них маршруты считаются для него Известными (см. Таблицу Знания маршрута). Poor.Q: запутанное, сбивчивое описание не налагает никаких штрафов, но не даёт бонусов, а отмеченные маршруты считаются лишь Предполагаемыми. Good.Q: детальные описания повышают бонус Чтения знамений до +20. Best.Q: чёткие и вариативные описания сохраняют бонус Чтения знамений +20, как у Good.Q, и дополнительно дают +10 к тестам Начертания маршрутов, отмеченных на картах. Какие маршруты есть? МИ определяет, какие и в каком числе на каждой карте записаны маршруты. Однако МИ может решить, что каждая карта обычного качества содержит 1d5 +5 маршрутов. Добавление ещё 5 маршрутов увеличивает Редкость на одну ступень, а вычитание 5 маршрутов (то есть сокращение до 1d5) понижает Редкость на одну ступень.", "page": 179}, "equipment", 0),
  voidStock(SNAR_STAT, "Двойной Трон", "double-throne", {"label": "Двойной Трон", "r": 3, "special": "Схваченные в бою лоялистские навигаторы редко бывают склонны к сотрудничеству с их новыми господами, но их таланты всё ещё могут быть использованы даже против воли. Техноеретическое устройство, известное как Двойной Трон, вопреки названию представляет собой металлический ящик, из которого выходят два снопа электродов — один набор вживляется в череп пленного навигатора, в то время как второй идёт к вычурному шлему, надеваемому псайкером или чернокнижником, который получает возможность видеть варп сквозь третий глаз мутанта и использовать этот взор для вождения корабля по волнам Эмпиреев. Используя Двойной Трон, обладатель Psyniscience подчиняется всем правилам навигатора при варп-навигации. Poor.Q: соединение колдуна и навигатора ослаблено, а воля последнего постоянно мешает навигации. Все броски варп-навигации получают штраф −10. Good.Q: осквернённые системы трона позволяют через навигатора считывать их арканные карты. При чтении навигаторских карт через системы Двойного Трона считается, что колдун является навигатором соответствующего дома. Best.Q: Двойной Трон улавливает мысли пленного навигатора, что позволяет использовать значения Psyniscience и Navigation (Warp) самого навигатора, а не колдуна.", "page": 179}, "equipment", 2),
];

export const SHIP_EQUIPMENT = [..._SHIP_EQUIPMENT, ...SHIP_CARGO_PRESETS];
