// Книга Пустоты, гл. XV, с. 208–214. Для воспроизводимой генерации
// последний аргумент каждой функции можно заменить своим источником случайности.
const dice = rng => (sides = 10) => 1 + Math.floor(rng() * sides);
const pick = (d, list) => list[d(list.length)-1];
const roll = (d, n, sides = 10) => Array.from({length:n}, () => d(sides)).reduce((a,b) => a+b, 0);
const viable = s => ["limitedEcosystem","verdant","liquidWater"].includes(s.habitability);
const MINERALS = ["ore","promethium","gems","radioactive","adamantium","phlogiston"];
const OTHER = ["organics","archeotech","xenosRuins"];

// Десять равновероятных значений соответствуют граням 1d10.
const FACES = ["aeldari","humans","humans","humans","kroot","ork","ork","rakgol","other","other"];
const NAMES = { aeldari:"Эльдар", humans:"Люди", kroot:"Крууты", ork:"Орки", rakgol:"Рак’гол", other:"Другие ксеносы" };
const STAGES = {
  aeldari: ["primitive","primitive","primitive","orbital","orbital","orbital","orbital","orbital","space","space"],
  humans: ["advanced","advanced","basic","basic","colony","orbital","early","early","primitive","space"],
  kroot: ["primitive","primitive","primitive","primitive","primitive","primitive","primitive","colony","colony","colony"],
  ork: ["advanced","advanced","advanced","advanced","colony","primitive","primitive","primitive","space","space"],
  rakgol: ["colony","colony","orbital","orbital","space","space","space","space","space","space"],
  other: ["advanced","basic","basic","colony","orbital","early","early","primitive","primitive","space"]
};
const STAGE_NAMES = {
  advanced:"Развитая промышленность", basic:"Базовая промышленность", colony:"Колония",
  orbital:"Орбитальное жильё", early:"Доиндустриальный мир", primitive:"Первобытное общество", space:"Пустоплаватели"
};

// Сколько жил и на сколько единиц уменьшается изобилие каждой (с. 209).
const LOSS = {
  advanced: [3, 3, 5], basic: [5, 2, 5], colony: [Infinity, 1, 0, 5],
  early: [2, 1, 5], primitive: [1, 1, 2], space: [5, 4, 5]
};
function depletion(s, stage, species, d) {
  if (!LOSS[stage] || species === "aeldari" && stage === "space") return;
  let [n, qty, add, sides = 10] = LOSS[stage];
  if (species === "ork") {
    if (stage === "advanced") { n = Infinity; qty = 2; }
    if (stage === "colony") { n = d(5); qty = 2; sides = 10; add = 5; }
    if (stage === "primitive") { n = Math.max(1,d(5)-1); add = 5; }
  }
  const keys = n === Infinity ? [...MINERALS,...OTHER] : MINERALS;
  const r = s.resources ||= {};
  const available = Array.isArray(s.deposits) ? s.deposits :
    keys.map(key => ({ key,abundance:Number(r[key]) || 0 }));
  const pool = available.filter(x => keys.includes(x.key) && x.abundance > 0);
  const updated = new Set();
  while (pool.length && n-- > 0) {
    const index = pool.length === 1 || n === Infinity ? 0 : d(pool.length)-1;
    const [target] = pool.splice(index,1);
    target.abundance = Math.max(0, target.abundance - roll(d,qty,sides) - add);
    updated.add(target.key);
  }
  for (const key of updated) {
    r[key] = Math.max(0,...available.filter(x => x.key === key).map(x => x.abundance));
  }
}

function orkDamage(s, stage, d) {
  const regions = s.territories || [];
  const near = stage === "colony" ? d() : 0;
  for (const [i,t] of regions.entries()) {
    const hit = stage === "colony" ? i < (near >= 9 ? 3 : near >= 6 ? 1 : 0) :
      stage === "advanced" ? d() + (t.orkSettlement ? 1 : 0) >= 6 : d() >= (stage === "primitive" ? 10 : 4);
    if (!hit) continue;
    t.landscape = "Пустошь";
    t.traits = stage === "space" ? ["Разрушенная"] : [];
  }
}
function radiation(s, stage, d) {
  const regions = s.territories ||= [];
  const a = stage === "space" ? d(5) : 0;
  const b = stage === "space" ? d(5) : 0;
  const huge = a > 0 && a === b;
  const count = huge ? 1 : stage === "space" ? a+b : stage === "orbital" ? d(5) : d() >= 8 ? 2 : 1;
  if (huge) {
    regions.splice(1);
    s.planetaryRadiation = true;
  }
  for (let i=0; i<count; i++) {
    regions.push({ landscape:huge ? "Планетарная рад-зона" : stage === "space" ? "Крупная рад-зона" : "Рад-зона",
      traits:["Опустошённая","Вирулентная"] });
  }
}

const inhabited = s => s && ["planet","moon"].includes(s.bodyType || "planet") &&
  !s.natives && !s.presence && !s.population?.species;
const spawn = (s,d) => inhabited(s) && d() >= (["limitedEcosystem","verdant"].includes(s.habitability) ? 8 : 10);
function native(s,d,alone) {
  const compatible = viable(s);
  // Случайный выбор из оставшихся граней сохраняет вероятность повторного броска
  // и завершается даже на тестовом генераторе, возвращающем одно число.
  const species = pick(d,FACES.filter(x => (alone || x !== "rakgol") &&
    (compatible || !["ork","kroot"].includes(x))));
  const stage = pick(d,STAGES[species].filter(x => compatible || !["primitive","basic","early"].includes(x)));
  const label = species === "aeldari" && stage === "primitive" ? "Первобытное общество (экзодиты)" : STAGE_NAMES[stage];
  s.natives = true;
  s.development = stage;
  s.presence = label;
  const settlers = !["limitedEcosystem","verdant"].includes(s.habitability);
  s.population = { species:NAMES[species], size:"", notes:(settlers ? "Переселенцы. " : "") + label };
  if (species !== "humans") s.xenosSpecies = species;
  depletion(s,stage,species,d);
  if (species === "ork") orkDamage(s,stage,d);
  if (species === "rakgol") radiation(s,stage,d);
  return true;
}

export function genNatives(system,rng = Math.random) {
  const d = dice(rng);
  return !!(spawn(system,d) && native(system,d,true));
}

// Рак’гол могут выпасть только на единственном обитаемом мире системы.
// Поэтому сначала бросаем наличие населения на всех телах, затем определяем вид.
export function populateNatives(bodies, hasFactions = false, rng = Math.random) {
  const d = dice(rng);
  const worlds = bodies.map(b => b.system || b);
  const selected = worlds.filter(s => spawn(s,d));
  const alone = !hasFactions && selected.length === 1 && !worlds.some(s => s.natives || s.population?.species);
  for (const s of selected) native(s,d,alone);
  return selected.length;
}

export function genColonyCount(key,rng = Math.random) {
  const d = dice(rng);
  if (key === "astartes") return 1;
  if (["humans","pirates","heretics"].includes(key)) return d() >= 7 ? 2 : 1;
  return 1 + Number(d() >= 5) + Number(d(100) <= 35);
}

export function genPopulationSize(key,colonizes,rng = Math.random) {
  const n = dice(rng)();
  if (key === "humans") return n <= 2 ? "Племя" : n <= 4 ? "Вождество" :
    n <= 6 ? "Сотни тысяч" : n <= 8 ? "Миллионы" : n === 9 ? "Города-государства" : "Локальная империя";
  if (!colonizes) return n <= 3 ? "Горстка" : n <= 6 ? "Небольшой отряд" : n <= 9 ? "Форпост" : "Налётчики";
  return n <= 2 ? "Колония" : n <= 4 ? "Сотни тысяч" : n <= 6 ? "Миллионы" : n <= 8 ? "Миллиарды" : "Улей-город";
}

const COLONY_STAGE = {
  "племя":"primitive", "вождество":"early", "колония":"colony", "сотни тысяч":"colony",
  "миллионы":"basic", "города-государства":"basic", "миллиарды":"advanced", "локальная империя":"advanced",
  "улей-город":"advanced", "горстка":"primitive", "небольшой отряд":"primitive", "форпост":"primitive", "налётчики":"primitive"
};
export function depleteColony(system,rng = Math.random) {
  const stage = COLONY_STAGE[system.population?.size?.toLowerCase()];
  if (!stage) return;
  depletion(system,stage,"",dice(rng));
}

const DEFENSE = [
  [27, "Незначительная",5,1,200,0,0],
  [60, "Умеренная",5,3,300,5,0],
  [80, "Сильная",10,3,400,5,1],
  [93, "Грозная",10,5,500,10,0],
  [100,"Несокрушимая",10,8,600,10,2]
];
const FLEETS = {
  imperium:[["Меч","Огненный шторм"],["Лунный"]],
  rogueTrader:[["Фрегат вольного торговца","Меч"],["Лунный"]],
  humans:[["Иконоборец","Кобра"],["Лунный"]],
  heretics:[["Безбожник"],["Резня","Стикс"]],
  ork:[["Ударный корабль","Дикарь","Опустошитель","Штурм"],["Убойный крузер","Жуть-корабль"]],
  aeldari:[["Чемерица","Аконит","Болиголов","Белладонна","Теневой охотник"],["Аврора","Солярис","Призрачный корабль","Затмение","Тень","Дракон"]],
  drukhari:[["Корсар"],["Пытка"]],
  rakgol:[["Мучитель"],["Истязатель"]],
  stryxis:[["Ксебека"],["Ксебека"]],
  kroot:[["Иконоборец"],["Боевая сфера"]]
};
const WEAPONS = {
  imperium:["Батареи СПО","Макропушки","Лэнс-турели"],
  mechanicus:["Макропушки","Лэнс-турели","Макробатареи"],
  humans:["Турели поселения","Зенитные орудия","Самодельные батареи"],
  astartes:["Макропушки","Лэнс-турели","Ракетные батареи"],
  heretics:["Осквернённые батареи","Демон-пушки","Варп-турели"],
  pirates:["Трофейные батареи","Самодельные пушки"],
  ork:["Вкопанные пушки","Ракетные установки"],
  xenos:["Ксено-турели","Энергобатареи","Излучатели"]
};

function patrol(d,key,sp,count,cruisers) {
  const pattern = key === "xenos" ? sp : ["mechanicus","astartes"].includes(key) ? "imperium" : key;
  const [light,heavy] = FLEETS[pattern] || [["Лёгкий корабль ксеносов"],["Крейсер ксеносов"]];
  const names = new Map();
  for (let i=0; i<count; i++) {
    const name = pick(d,i < cruisers ? heavy : light);
    names.set(name,(names.get(name) || 0)+1);
  }
  return Array.from(names,([name,total]) => total > 1 ? name + " ×" + total : name).join(", ");
}

/** scale: 2 — колония, 1 — опорная точка, 0 — станция с собственным профилем. */
export function genDefense(key,scale=2,sp="",rng=Math.random) {
  const d = dice(rng);
  const roll = d(100);
  const tier = DEFENSE.findIndex(([end]) => roll <= end);
  const [,strength,gunDie,bonus,factor,shipDie,extra] = DEFENSE[tier];
  const count = n => scale === 2 ? n : Math.ceil(n/2);
  const guns = scale === 0 ? null : count(d(gunDie)+bonus);
  const soldiers = count(d()*factor);
  const ships = tier && key !== "pirates" && d() >= 4 ? count(d(shipDie)+extra) : 0;
  let cruisers = ships && tier >= 3 ? Math.min(ships,tier === 3 ? 1 : d(5)) : 0;
  if (sp === "kroot") cruisers = Math.min(1,cruisers);
  const list = [...(WEAPONS[sp] || WEAPONS[key] || WEAPONS.imperium)];
  const first = list.splice(d(list.length)-1,1)[0];
  const weapons = guns == null ? "По профилю станции" :
    tier < 2 ? first + " ×" + guns : first + " ×" + Math.ceil(guns/2) + ", " + pick(d,list) + " ×" + Math.floor(guns/2);
  const patrols = key === "pirates" ? "Флот Логова пиратов" : !ships ? "—" : patrol(d,key,sp,ships,cruisers);
  return { strength, weapons, garrison:String(soldiers), patrols, notes:"", guns, soldiers, ships, cruisers };
}
