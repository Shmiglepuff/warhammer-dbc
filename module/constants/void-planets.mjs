// Книга Пустоты, гл. XV, с. 196–206. rng возвращает дробное число в [0,1).
// Климат и жизнь следуют системной зоне и составу атмосферы. Параметр
// lifeFactor оставлен для совместимости со старым вызовом из карты.
const die = rng => (sides = 10) => 1 + Math.floor(rng() * sides);
const sum = (d, n, sides) => Array.from({ length: n }, () => d(sides)).reduce((a,b) => a+b, 0);
const entries = (n, derive) => Array.from({ length: Math.max(0, n) }, derive);
const has = (features, key) => features?.has?.(key) || features?.includes?.(key);
const living = t => t.exotic || ["verdant","limitedEcosystem"].includes(t.habitability);
const wet = t => ["verdant","limitedEcosystem","liquidWater"].includes(t.habitability);
const small = t => ["lowDensity","small","planetoid"].includes(t.bodySize);
const isGiant = t => t.bodyType === "gasGiant" || t.gasGiant;

// Верхняя граница броска, совместимый ключ размера, подпись, модификатор G, плотность.
const ROCK = [
  [1, "lowDensity", "Малая масса", -7],
  [3, "small", "Маленький", -5],
  [4, "small", "Маленький и плотный", 0, true],
  [7, "large", "Большой", 0],
  [8, "large", "Большой и плотный", 5, true],
  [10, "vast", "Огромный", 4]
];
const GAS = [
  [2, "large", "Газовый карлик", -5],
  [8, "vast", "Газовый гигант", 0],
  [9, "gargantuan", "Огромный газовый гигант", 3],
  [10, "gargantuan", "Коричневый карлик", 0]
];
const GRAVITY = [
  [2, "low", "Низкая", -10, -2, d => d(5)-3],
  [8, "normal", "Нормальная", 0, 0, d => d(5)-2],
  [Infinity, "high", "Высокая", 10, 1, d => d(5)-1]
];
const WELLS = [
  [2, "high", "Слабая", 10, 0, d => d()-5],
  [6, "high", "Сильная", 15, 0, d => d()-3],
  [9, "high", "Мощная", 20, 0, d => d()+2],
  [Infinity, "high", "Титаническая", 30, 0, d => sum(d,3,5)+3]
];
const ATMOSPHERES = ["Водородная","Водородная","Водородная","Метановая","Метановая","Углекислая","Азотная","Аммиачная","Сернокислотная","Экзотическая"];
const CLIMATE = ["burning","hot","temperate","cold","ice"];
function atmosphere(t, d, zone, airMod, features) {
  const special = has(features, "havenAdded");
  const air = t.gasGiant ? 10 : d() + airMod + (special ? 1 : 0);
  t.atmospherePresence = air <= 1 ? "none" : air <= 4 ? "thin" : air <= 9 ? "moderate" : "heavy";
  if (air <= 1) {
    t.climate = zone === "outerReaches" || zone !== "innerCauldron" && d(2) === 2 ? "ice" : "burning";
  } else {
    // Условный бросок по подходящим строкам эквивалентен перебросу всех несовпадений.
    let kind = 0;
    if (t.gasGiant) {
      kind = d();
      t.atmosphereType = kind <= 7 ? "toxic" : kind === 8 ? "corrosive" : "deadly";
    } else {
      const comp = d() + (special ? 2 : 0);
      t.atmosphereType = comp === 1 ? "deadly" : comp === 2 ? "corrosive" :
        comp <= 5 ? "toxic" : comp <= 7 ? "tainted" : "pure";
      if (comp <= 5) kind = comp === 1 ? 8 + d(2) : comp === 2 ? 8 : d(7);
    }
    if (kind) t.atmosphereKind = ATMOSPHERES[kind-1];
    const temp = d() + (zone === "innerCauldron" ? -6 : zone === "outerReaches" ? 6 : 0);
    const climate = temp <= 0 ? 0 : temp <= 3 ? 1 : temp <= 7 ? 2 : temp <= 10 ? 3 : 4;
    t.climate = CLIMATE[Math.max(0, climate - (kind === 6 ? 1 : 0))];
  }
  t.habitability = "inhospitable";
  if (["pure","tainted"].includes(t.atmosphereType)) {
    const value = d() + (has(features,"haven") ? 2 : 0);
    const roll = ["burning","ice"].includes(t.climate) ? Math.min(3, value-7) :
      t.climate === "temperate" ? value : value - 2;
    if (roll > 1) t.habitability = roll <= 3 ? "trappedWater" : roll <= 5 ? "liquidWater" :
      roll <= 7 ? "limitedEcosystem" : "verdant";
  } else if (d(100) <= 5) t.exotic = true;
}

function orbits(t, d, count, bonus) {
  const labels = [];
  t.moonCount = t.minorMoonCount = 0;
  t.minorMoonDeposits = [];
  for (let i=0; i<count; i++) {
    const r = d(100)+bonus;
    if (r <= (t.gasGiant ? 20 : 45)) continue;
    if (t.gasGiant && r <= 50) {
      labels.push(r <= 30 ? "Кольцо обломков" : r <= 40 ? "Ледяное кольцо" : "Пылевое кольцо");
    } else if (!t.gasGiant && r <= 60) labels.push("Большой астероид");
    else if (r <= (t.gasGiant ? 85 : 90)) {
      labels.push("Малая луна");
      t.minorMoonCount++;
      if (d() >= 6) {
        const key = mineral(d);
        const abundance = t.gasGiant ? sum(d,5,10)+5 : Math.max(1,d(100)-5);
        t.minorMoonDeposits.push({ moon:t.minorMoonCount, key, abundance });
      }
    } else {
      labels.push("Луна");
      t.moonCount++;
    }
  }
  t.orbitalFeatures = labels.join(", ");
}

const TERRAIN = ["Лес","Горный хребет","Равнины","Болото","Пустошь"];
// Границы интервалов из таблицы черт по каждому ландшафту. 96–00 дают два новых броска.
const TRAITS = [
  [[5,"Экзотическая природа"],[25,"Экспансивная"],[40,"Экстремальная температура"],[65,"Эндемик"],[80,"Уникальное соединение"]],
  [[25,"Граница"],[50,"Экспансивная"],[65,"Экстремальная температура"],[75,"Пик"],[85,"Эндемик"]],
  [[10,"Пересечённая земля"],[30,"Экспансивная"],[45,"Экстремальная температура"],[70,"Плодородная"],[85,"Эндемик"]],
  [[10,"Экспансивная"],[30,"Экстремальная температура"],[45,"Эндемик"],[65,"Застойная"],[75,"Необычное местоположение"],[95,"Вирулентная"]],
  [[20,"Опустошённая"],[40,"Экспансивная"],[70,"Экстремальная температура"],[75,"Эндемик"],[80,"Разрушенная"]]
];
function territory(d) {
  const col = d(5)-1, traits = [];
  for (let pending = 1, draws = 0; pending > 0; draws++) {
    // Защита при тестовом генераторе, неизменно дающем 100.
    const roll = d(draws < 32 ? 100 : 95);
    if (roll >= 96) { pending++; continue; }
    traits.push(TRAITS[col].find(([max]) => roll <= max)?.[1] || "Необычное местоположение");
    pending--;
  }
  return { landscape:TERRAIN[col], traits };
}

function appearance(t) {
  if (isGiant(t)) return t.bodyLabel || "Газовый гигант";
  if (t.atmospherePresence === "none") return t.exotic ? "Безвоздушный мир" : "Мёртвый мир";
  if (t.climate === "burning") return "Пылающий мир";
  if (t.climate === "ice") return "Ледяной мир";
  if (!wet(t)) return t.climate === "hot" ? "Пустынный мир" : t.climate === "cold" ? "Ледяной мир" : "Мёртвый мир";
  if (t.habitability === "liquidWater") return t.continents >= 3 ? "Океанический мир" : "Умеренный мир";
  if (t.territories.some(r => r.traits.some(s => s === "Вирулентная" || s === "Экзотическая природа"))) return "Мир смерти";
  switch (t.territories[0]?.landscape) {
    case "Лес": return t.climate === "hot" ? "Мир джунглей" : "Лесной мир";
    case "Болото": return "Мир болот";
    case "Пустошь": return t.climate === "cold" ? "Ледяной мир" : "Пустынный мир";
    default: return "Умеренный мир";
  }
}

function landmarks(t,d) {
  if (isGiant(t)) return entries(Math.max(1,d(5)-2), () => "Вечный шторм");
  const special = [];
  if (t.habitability !== "inhospitable" || t.climate === "ice") special.push("Ледник");
  if (wet(t)) special.push("Внутреннее море","Риф","Водоворот");
  if (["moderate","heavy"].includes(t.atmospherePresence)) special.push("Вечный шторм");
  const count = d(5) + (small(t) ? 0 : t.bodySize === "vast" ? 3 : 2);
  return entries(count, () => {
    const r = d(special.length ? 100 : 75);
    return r <= 20 ? "Каньон" : r <= 35 ? "Сеть пещер" : r <= 45 ? "Кратер" :
      r <= 65 ? "Гора" : r <= 75 ? "Вулкан" : special[d(special.length)-1];
  });
}

function generate(zone, giant, starClass, rng, features, parent) {
  const d = die(rng);
  const max = parent && !isGiant(parent) ? small(parent) ? 4 : parent.bodySize === "large" ? 8 : 10 : 10;
  const body = d(max);
  const [, bodySize, bodyLabel, mod, dense=false] = (giant ? GAS : ROCK).find(([top]) => body <= top);
  const t = { bodySize, bodyLabel, dense, gasGiant:!!giant };
  const huge = giant && body >= 9 && zone !== "innerCauldron";
  const forcedTitan = giant && (body === 10 || huge && d() >= 8);
  const gravityRoll = forcedTitan ? 10 : d() + mod;
  const [,gravity,gravityLabel,bonus,airMod,count] = (giant ? WELLS : GRAVITY).find(([top]) => gravityRoll <= top);
  Object.assign(t, { gravity,gravityLabel });
  if (!parent) {
    t.moonZone = !huge ? zone : zone === "outerReaches" ? "primaryBiosphere" : "innerCauldron";
    orbits(t,d,Math.max(1,count(d)),bonus);
  }
  atmosphere(t,d,starClass === "blackHole" ? "outerReaches" : zone,airMod,features);
  return refreshVoidTerrain(t, rng);
}

/** После изменения обитаемости обновить ландшафт, сохранив орбиты, атмосферу и запасы.
 * Даже у безжизненного мира есть ориентиры и может быть несколько материков (с. 200, 203).
 */
export function refreshVoidTerrain(t, rng = Math.random) {
  const d = die(rng);
  const giant = isGiant(t);
  const threshold = wet(t) ? 4 : 8;
  t.continents = giant ? 0 : (d() >= threshold ? d(5) : 1);
  t.territories = [];
  if (!giant && living(t)) {
    const sizeMod = small(t) ? -2 : t.bodySize === "vast" ? 3 : 0;
    const lifeMod = t.habitability === "verdant" ? 2 : 0;
    const count = Math.max(1, d(5) + sizeMod + lifeMod);
    t.territories = entries(count, () => territory(d));
  }
  t.appearance = appearance(t);
  t.landmarks = landmarks(t, d).join(", ");
  return t;
}

export function genPlanetTraits(zone, isGiant, lifeFactor = 1, starClass = "", rng = Math.random, features = null) {
  return generate(zone,isGiant,starClass,rng,features,null);
}
export function genMoonTraits(parentSystem, lifeFactor = 1, starClass = "", rng = Math.random, features = null) {
  return generate(parentSystem.moonZone || parentSystem.zone,false,starClass,rng,features,parentSystem);
}

function mineral(d) {
  const r = d();
  return r <= 3 ? "ore" : r === 4 ? "promethium" : r <= 7 ? "gems" :
    r <= 9 ? "radioactive" : d() <= 7 ? "adamantium" : "phlogiston";
}
const ORGANICS = ["Лечебное","Омолаживающее","Токсин","Яркий аксессуар","Экзотическое соединение"];
const XENOS = ["Неизвестный вид","Неизвестный вид","Неизвестный вид","Неизвестный вид","Эльдар","Эльдар","Эгарианский Доминион","Ю’ват","Орки","Крууты"];
function detail(key,d) {
  if (key === "xenosRuins") return XENOS[d()-1];
  if (key !== "organics") return "";
  const r = d();
  return ORGANICS[r <= 2 ? 0 : r <= 4 ? 1 : r <= 6 ? 2 : r <= 9 ? 3 : 4];
}

function deposits(type, t, features, d) {
  const visible = [], hidden = [];
  const bonus = t.dense ? 10 : 0;
  const add = (key, isHidden = false, abundance = d(100) + bonus + (isHidden ? 10 : 0)) => {
    const ruins = key === "xenosRuins" || key === "archeotech";
    if (ruins && has(features, "ruinedEmpire")) abundance += d()+5;
    if (!ruins && key !== "organics" && t.bodySize === "lowDensity") abundance = Math.min(abundance,40);
    (isHidden ? hidden : visible).push({ key, abundance, detail:detail(key,d) });
  };
  if (type === "shipGraveyard" || type === "derelict" || type === "abandonedStation") {
    const grave = type === "shipGraveyard";
    const count = grave ? d()+2 : d(5)-1;
    for (let i=0; i<count; i++) add(d() <= 5 ? "archeotech" : "xenosRuins", false, sum(d,2,10) + (grave ? 25 : 30));
  } else if (type === "gasGiant" || type === "dustCloud") {
    const count = Math.max(1,d(5)-2);
    for (let i=0; i<count; i++) add("promethium");
  } else if (["asteroidBelt","asteroidCluster","asteroidField"].includes(type)) {
    const count = d(5);
    for (let i=0; i<count; i++) add(mineral(d));
  } else if (type === "planet" || type === "moon") {
    const tiny = small(t), vast = t.bodySize === "vast";
    const count = vast ? d() : Math.max(0,d(5) - (tiny ? 2 : 0));
    const extra = d(5) - (tiny ? 3 : vast ? 1 : 2);
    for (let i=0; i<count; i++) add(mineral(d));
    if (has(features,"bountiful")) add(mineral(d));
    for (let i=0; i<extra; i++) {
      // Для мёртвого мира равновероятны только 8 строк без Органики.
      const r = d(living(t) ? 10 : 8);
      add(r <= 2 ? "archeotech" : r <= 6 ? mineral(d) :
        r <= 8 && living(t) ? "organics" : "xenosRuins");
    }
    for (const area of t.territories || []) {
      for (const trait of area.traits || []) if (trait === "Уникальное соединение") add("organics");
    }
    const depth = d() + (tiny ? -2 : vast ? 2 : 0);
    const hiddenCount = depth <= 5 ? 0 : depth <= 8 ? 1 : depth === 9 ? 2 : 3;
    for (let i=0; i<hiddenCount; i++) add(mineral(d),true);
  }
  if (t.atmosphereKind === "Метановая") add("promethium");
  if (has(features,"addXenosRuins")) add("xenosRuins");
  if (has(features,"addArcheotech")) add("archeotech");
  return { visible, hidden };
}

// Одна строка ресурса карты показывает лучшее открытое месторождение.
// Отдельные запасы храним раздельно, иначе добыча из одной жилы исчерпает все.
// Промышленное производство поселений сохраняет параметры прежней карты.
export function genResources(type, traits, pop, features, rng = Math.random) {
  const d = die(rng);
  const t = traits || {};
  const r = { ore:0, promethium:0, adamantium:0, phlogiston:0, organics:0, gems:0,
    radioactive:0, xenosRuins:0, plasteel:0, weapons:0, tech:0, provisions:0, manpower:0,
    archeotech:0, xenotech:0, heretek:0, notes:"" };
  if (!Array.isArray(t.deposits)) {
    const { visible, hidden } = deposits(type,t,features,d);
    t.deposits = visible;
    t.hiddenDeposits = hidden;
  }
  for (const deposit of t.deposits) {
    if (Object.hasOwn(r, deposit.key)) r[deposit.key] = Math.max(r[deposit.key], deposit.abundance);
  }
  if (!pop?.populated) return r;
  const pick = (...choices) => choices[d(choices.length)-1];
  const habitable = !!t.habitability && t.habitability !== "inhospitable";
  r.manpower = habitable ? pick(25,25,40,40,40,60,60,60,75,75) : pick(0,0,0,25,25,25,40);
  if (pop.key === "xenos") {
    r.xenotech = pick(40,40,60,60,60,75,75,90);
  } else {
    r.plasteel = pick(0,0,25,25,25,40,40,40,60,60);
    r.tech = pick(0,0,25,25,25,40,40,60);
    r.weapons = pick(0,0,0,25,25,25,40,40);
    r.provisions = habitable ? pick(25,25,40,40,40,60,60) : pick(0,0,0,0,25,25);
    if (pop.key === "mechanicus") {
      r.tech = Math.max(r.tech,60);
      r.plasteel = Math.max(r.plasteel,40);
      r.archeotech = Math.max(r.archeotech,pick(25,25,40));
    }
    if (pop.key === "heretics") r.heretek = pick(25,25,40,40,60);
    if (pop.key === "pirates") r.weapons = Math.max(r.weapons,pick(25,25,40,40));
  }
  return r;
}
