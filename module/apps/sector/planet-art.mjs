// Рецепт содержит только видимую поверхность. Никаких ссылок на документы,
// скрытые сведения, настройки кампании или свойства игровой механики.
const freeze = Object.freeze;
const colorKeys = ["palette", "land", "sea", "air", "light"];

function layer(key, label, ...modes) {
  return freeze({key, label, modes: freeze(["Выкл", ...modes])});
}

export const PLANET_LAYERS = freeze([
  layer("relief", "Рельеф", "Материки", "Архипелаги", "Хребты", "Кратеры", "Каньоны", "Газовые полосы"),
  layer("ocean", "Океан", "Вода", "Лёд", "Лава", "Кислота", "Ртуть", "Эфир"),
  layer("climate", "Климат", "Полярные льды", "Пустыня", "Джунгли", "Пепел", "Заражение", "Кристаллы"),
  layer("clouds", "Облака", "Дымка", "Перистые", "Фронты", "Циклоны", "Пепельные", "Электрические"),
  layer("cities", "Поселения", "Мегаполисы", "Сеть ульев", "Кузни", "Цепи фортов", "Святилища", "Ксеноглифы"),
  layer("sky", "Небо", "Атмосфера", "Тонкая", "Плотная", "Ядовитая", "Полярные сияния", "Корона"),
  layer("rings", "Кольца", "Пыль", "Ледяные", "Двойные", "Широкие", "Обломки", "Светящиеся"),
  layer("anomaly", "Аномалия", "Разломы", "Вихрь", "Руны", "Варп", "Молнии", "Расколотая кора")
]);

function colors(id, label, hex) {
  const values = hex.split(" ");
  return freeze({id, label, ...Object.fromEntries(colorKeys.map((key,i) => [key, "#" + values[i]]))});
}

// Тёмные низины, высокие земли, моря, атмосферное рассеяние, свечение.
export const PLANET_PALETTES = freeze([
  colors("estuary", "Зелёные устья", "173e39 99bc6b 0b4670 72c8f9 ffd48b"),
  colors("loam", "Медовые нивы", "4d4323 d7b767 1d5962 a7dfdc ffecb1"),
  colors("canopy", "Свод джунглей", "103529 52a354 115465 88e6be fcce63"),
  colors("heather", "Вересковый склон", "412844 be8298 1b4162 a0b8ff ffd7ac"),
  colors("cypress", "Чёрный кипарис", "102f34 698769 16364e 80b0c1 ffb276"),
  colors("reef", "Коралловый риф", "204e55 e8ae7e 0b7288 79e9ed ffd890"),
  colors("gulf", "Синий пролив", "1a374e 93b49c 0a356f 5ab9ff aaeff5"),
  colors("abyss", "Бездонная впадина", "0e1e3e 4b7890 081944 3789cc 52f9ed"),
  colors("pearl", "Перламутр", "554d69 f0dcd8 315b88 c6cdff ffefab"),
  colors("brine", "Соль и лазурь", "35565a dadfbd 137da0 a1f2eb fefab1"),
  colors("fjord", "Фьорды", "254261 a9dae9 0d3f60 81deff d1fff5"),
  colors("aurora", "Полярный занавес", "202d56 bbbcf5 14284e 59f0cd b0ffe8"),
  colors("frost", "Серебряный иней", "3e566a ebf7ff 729bbb b7e2ff ffe7be"),
  colors("glacier", "Зелёный лёд", "234851 95d5cb 245473 7afcd9 96ecff"),
  colors("lilac", "Лиловый снег", "403d69 d2c5ef 385591 c99aff 89ebff"),
  colors("amber", "Янтарные пески", "714022 ecb565 42535d ffca87 ffe4a9"),
  colors("rust", "Железная охра", "582419 c26a3d 283943 ff9e5e ffc267"),
  colors("salt", "Белая пустошь", "605343 e2d0b1 426e78 d9d7bd fff0cd"),
  colors("slate", "Сколотый сланец", "232733 88878b 1c2937 8a9ebc d2dff2"),
  colors("obsidian", "Чёрный обсидиан", "181621 655258 ec5121 ff7945 ffb242"),
  colors("crucible", "Тигель", "371817 a4482b ff671e ed7743 ffda64"),
  colors("cinder", "Угольная зола", "242332 836251 8a280e d76238 ff7e27"),
  colors("sulphur", "Серный пар", "3e3820 b6a449 7eaa29 dde962 f7f172"),
  colors("brass", "Старая латунь", "322c2c a78452 354154 e3ae67 ffd181"),
  colors("steel", "Воронёная сталь", "1b2435 76879a 152a43 80b5e3 f7a65a"),
  colors("gold", "Золото соборов", "504132 ebcea1 1c546d fdd881 fff4ae"),
  colors("plasma", "Плазменная дуга", "1c2231 737783 146790 78b9fa 65eaff"),
  colors("smog", "Промышленный смог", "332d25 9b826b 332e36 bf9855 ff943d"),
  colors("jade", "Нефритовая печать", "102a2a 53756d 0c4041 47daaf 80ff98"),
  colors("blight", "Споры", "29231a 918239 53671d c6d56a d5f55c"),
  colors("wound", "Кровавая жила", "291524 923848 bc1830 ed516b ffaa6a"),
  colors("quartz", "Аметист", "2e194f af73de 3d2192 c88aff f1b5ff"),
  colors("veil", "Туман варпа", "211244 814487 5c1ea5 e078f4 81ffff"),
  colors("corona", "Закат над облаками", "682d2d e69967 96384b ffb476 ffedbe"),
  colors("storm", "Грозовые ленты", "182a50 6a9bc4 203e7d 64acff bceaff"),
  colors("opal", "Огненный опал", "473151 e47979 762a5c f489ab fbec92"),
  colors("honey", "Кофе со сливками", "59382c dab47e 965b38 f2cfa0 ffe6ac"),
  colors("titan", "Метановый туман", "4a391d d89436 5a3929 f2aa45 ffe29e"),
  colors("lagoon", "Мятная лагуна", "164a58 86d8c1 185e82 8edada bbfcff"),
  colors("eclipse", "Затмение", "110f23 655379 252343 8775de f58cda")
]);

function seedFor(text) {
  let n = 2166136261;
  for (let i=0; i<text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619);
  return 1 + (n >>> 0) % 999999;
}

const paletteById = new Map(PLANET_PALETTES.map(p => [p.id, p]));
const catalog = [];
// Авторские значения заданы в процентах. Для колец третье число означает наклон.
// Ноль отключает слой, сохраняя подходящие стартовые настройки для ручного включения.
function collection(group, entries) {
  for (const [id,label,scheme,...layers] of entries) {
    const palette = paletteById.get(scheme);
    const recipe = {version:1, seed:seedFor(id)};
    PLANET_LAYERS.forEach(({key},i) => {
      const [mode, amount, scale] = layers[i] || [0,50,50];
      recipe[key] = freeze([mode, amount/100, scale/100]);
    });
    for (const key of colorKeys) recipe[key] = palette[key];
    catalog.push(freeze({id, label, group, recipe:freeze(recipe)}));
  }
}

//               Мир, цвет, рельеф, океан, климат, облака, города, небо, кольца, аномалия.
collection("Живые миры", [
  ["haven","Тихая гавань","estuary", [1,67,35],[1,52,36],[1,28,43],[3,37,48],[1,23,53],[1,62,46],0,0],
  ["harvest","Бескрайние нивы","loam", [1,42,27],[1,32,63],[2,21,51],[2,23,48],[1,16,24],[1,47,37],0,0],
  ["jungle","Зелёный лабиринт","canopy", [2,76,69],[1,46,54],[3,89,72],[4,64,61],0,[3,66,33],0,0],
  ["heath","Сиреневые пустоши","heather", [3,65,58],[1,36,37],[3,38,64],[1,45,49],[5,11,45],[2,49,46],0,0],
  ["frontier","Лесной рубеж","cypress", [3,72,37],[1,47,37],[1,31,42],[3,54,33],[4,19,53],[1,61,44],0,0],
  ["fief","Озёрные княжества","estuary", [5,37,62],[1,34,72],[3,58,27],[2,33,58],[5,22,32],[1,58,31],0,0],
  ["orchard","Сады под кольцами","lagoon", [2,47,42],[1,53,44],[3,67,48],[1,25,53],[1,27,42],[1,61,49],[1,32,34],0]
]);
collection("Океаны", [
  ["reef","Коралловая дуга","reef", [2,67,71],[1,70,62],[3,46,48],[2,37,43],[1,16,68],[1,66,45],0,0],
  ["ocean","Дальняя синь","gulf", [2,42,54],[1,84,38],[1,21,29],[3,47,41],0,[1,72,57],0,0],
  ["deep","Фосфорные глубины","abyss", [2,32,68],[1,92,67],0,[4,34,38],[6,33,77],[5,66,36],0,[2,22,29]],
  ["pearl","Жемчужные атоллы","pearl", [2,58,86],[1,76,73],0,[2,52,67],[5,18,57],[1,57,51],[2,34,63],0],
  ["saltlake","Солёные моря","brine", [4,52,48],[1,61,61],[2,56,39],[1,31,57],0,[2,42,31],0,0],
  ["tempest","Море тайфунов","storm", [1,51,39],[1,76,37],0,[4,84,52],[4,16,57],[3,71,64],0,[5,47,52]],
  ["mirror","Зеркальный океан","slate", [3,54,36],[5,73,54],[6,43,69],[2,23,57],0,[2,37,57],[1,45,21],0]
]);
collection("Вечная зима", [
  ["fjord","Северные фьорды","fjord", [3,83,65],[1,59,46],[1,65,61],[3,45,43],[1,24,51],[5,68,31],0,0],
  ["aurora","Полюса сияния","aurora", [1,53,25],[2,47,58],[1,82,44],[2,38,65],[4,16,34],[5,91,67],0,0],
  ["ice","Белый панцирь","frost", [4,63,46],[2,69,32],[1,81,73],[1,25,34],0,[2,42,59],0,0],
  ["glacier","Осколки ледника","glacier", [5,73,53],[2,65,43],[1,61,45],[2,28,51],0,[1,48,53],[2,62,24],[1,38,58]],
  ["crystal","Аметистовая изморозь","lilac", [3,79,67],[2,51,34],[6,65,87],[2,42,54],[6,34,42],[5,68,52],[6,31,68],0],
  ["research","Лаборатория на льду","plasma", [4,51,73],[2,72,48],[1,67,42],[2,21,51],[1,12,76],[2,39,26],0,0],
  ["snowstorm","Полярная буря","fjord", [1,64,31],[2,64,57],[1,79,53],[4,77,51],0,[3,74,68],0,[5,29,79]]
]);
collection("Безводные миры", [
  ["dune","Янтарное море дюн","amber", [5,57,58],0,[2,85,54],[1,29,42],[4,13,44],[1,51,67],0,0],
  ["badlands","Ржавые каньоны","rust", [5,91,39],0,[2,56,48],[5,27,39],0,[2,52,53],0,0],
  ["chalk","Меловые плато","salt", [3,54,61],[1,19,76],[2,65,74],[2,34,61],0,[2,46,43],0,0],
  ["moon","Безвоздушная луна","slate", [4,81,56],0,0,0,0,0,0,0],
  ["quarry","Карьер титанов","brass", [4,86,42],0,[4,57,58],[5,19,53],[3,43,61],[2,24,42],[5,36,53],0],
  ["penal","Солёная каторга","salt", [5,74,61],[4,25,54],[2,61,47],[1,25,52],[4,47,43],[4,46,51],0,0],
  ["ruins","Затихшие кратеры","eclipse", [4,68,75],0,[4,33,66],0,[6,13,56],[2,16,51],[5,46,75],0]
]);
collection("Пламя и яд", [
  ["volcano","Огненные разломы","obsidian", [3,86,66],[3,48,55],[4,54,42],[5,47,48],0,[6,74,43],0,[1,68,52]],
  ["caldera","Море магмы","crucible", [2,74,58],[3,75,31],[4,58,61],[5,31,62],0,[6,85,52],[5,42,26],0],
  ["ash","Чёрный снег","cinder", [4,72,44],[3,22,72],[4,89,69],[5,75,46],[4,31,53],[3,64,39],0,0],
  ["acid","Серные озёра","sulphur", [4,62,47],[4,54,63],[4,53,54],[1,64,38],0,[4,84,43],0,0],
  ["blight","Материки спор","blight", [1,58,39],[4,41,57],[5,89,72],[3,57,47],0,[4,81,52],0,0],
  ["quarantine","Красный карантин","wound", [1,72,48],[1,32,65],[5,71,47],[5,38,53],[4,42,72],[4,67,59],0,[1,24,61]],
  ["lightning","Грозовой ад","opal", [5,68,64],[3,49,53],[4,56,49],[6,68,54],0,[6,83,53],0,[5,91,37]]
]);
collection("Миры Империума", [
  ["hive","Ульи до горизонта","brass", [1,57,45],[1,23,51],[4,34,62],[1,43,31],[2,91,75],[3,63,36],0,0],
  ["forge","Кузницы у лавовых рек","crucible", [5,77,59],[3,36,71],[4,51,69],[5,49,63],[3,82,62],[3,75,47],0,0],
  ["fortress","Линия бастионов","steel", [3,72,37],[1,32,53],[1,31,72],[3,34,42],[4,78,58],[2,51,48],[5,25,42],0],
  ["shrine","Золотые святилища","gold", [1,59,39],[1,45,52],[2,29,61],[2,31,58],[5,76,51],[6,57,41],[1,25,31],0],
  ["civil","Ночные проспекты","plasma", [1,62,36],[1,46,35],[1,23,54],[3,37,34],[1,74,72],[1,65,62],0,0],
  ["industry","Пояс мануфакторумов","smog", [3,56,58],[5,25,43],[4,62,52],[5,61,65],[3,66,58],[4,57,38],0,0],
  ["tomb","Молчаливый некрополь","slate", [4,43,56],0,[4,42,32],[1,28,76],[5,32,64],[2,31,55],0,0]
]);
collection("Газовые гиганты", [
  ["saturn","Золотой великан","honey", [6,84,51],0,0,[2,46,43],0,[3,73,53],[4,78,37],0],
  ["boreas","Борей","storm", [6,72,69],0,0,[4,59,67],0,[5,69,27],[2,72,67],0],
  ["sunset","Вечерние полосы","corona", [6,87,28],0,0,[4,64,31],0,[3,76,37],0,[2,39,28]],
  ["methane","Метановый исполин","titan", [6,55,72],0,0,[1,69,53],0,[4,66,27],[1,53,59],0],
  ["cyclone","Бесконечный циклон","lagoon", [6,52,41],0,0,[4,87,52],0,[3,75,42],[3,72,82],[2,56,48]],
  ["thunder","Планета молний","opal", [6,76,61],0,0,[6,74,39],0,[6,65,49],0,[5,71,68]],
  ["gas-warp","Пурпурный вихрь","veil", [6,83,44],0,0,[6,62,55],0,[6,77,65],[6,69,25],[4,58,62]]
]);
collection("Аномальные миры", [
  ["fracture","Расколотая кора","obsidian", [5,78,39],[3,34,52],[4,52,46],[5,27,58],0,[6,52,37],[5,83,45],[6,91,34]],
  ["portal","Око бездны","eclipse", [1,48,57],[6,61,33],0,[4,68,43],0,[6,87,39],[3,51,76],[2,83,29]],
  ["glyphs","Глифы под поверхностью","jade", [4,65,56],[5,36,62],[6,47,72],0,[6,68,48],[2,51,38],0,[3,72,63]],
  ["warp","Прилив варпа","veil", [2,68,49],[6,67,41],[5,38,66],[6,47,37],0,[6,78,47],[6,64,53],[4,81,53]],
  ["prism","Кристаллические материки","quartz", [3,79,65],[5,54,63],[6,87,82],[2,28,54],[6,31,61],[5,72,52],[6,33,31],[3,29,53]],
  ["scar","Багровые шрамы","wound", [5,82,54],[3,36,67],[5,67,61],[5,32,47],0,[4,73,38],[5,53,47],[1,89,47]],
  ["static","Электрическая вуаль","plasma", [3,56,47],[6,49,41],[6,58,64],[6,78,55],[6,32,74],[5,77,31],[2,47,64],[5,85,51]]
]);

export const PLANET_RECIPES = freeze(catalog);
const byId = new Map(PLANET_RECIPES.map(({id, recipe}) => [id, recipe]));
const defaults = byId.get("haven");

function bounded(value, fallback, min=0, max=1) {
  const number = typeof value === "number" ? value :
    typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

function asSeed(value, fallback) {
  return Math.round(bounded(value, fallback, 1, 999999));
}

export function normalizePlanetArt(raw) {
  const out = {version:1, seed:asSeed(raw?.seed, defaults.seed)};
  for (const {key} of PLANET_LAYERS) {
    const orig = defaults[key], layer = Array.isArray(raw?.[key]) ? raw[key] : orig;
    out[key] = [Math.round(bounded(layer[0], orig[0], 0, 6)),
      bounded(layer[1], orig[1]), bounded(layer[2], orig[2])];
  }
  for (const key of colorKeys) {
    const hex = raw?.[key];
    out[key] = typeof hex === "string" && /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : defaults[key];
  }
  return out;
}

function rgb(hex) {
  return [1,3,5].map(i => parseInt(hex.slice(i,i+2),16) / 255);
}

export function resolvePlanetArt(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out = normalizePlanetArt(raw);
  for (const key of colorKeys) out[key] = rgb(out[key]);
  return out;
}

function locks(locked) {
  return new Set(Array.isArray(locked) || locked instanceof Set ? locked : []);
}

export function randomizePlanetArt(recipe, {locked=[], seed}={}) {
  const base = normalizePlanetArt(recipe), held = locks(locked);
  let state = asSeed(seed, base.seed);
  const next = () => (state = (Math.imul(state,1664525) + 1013904223) >>> 0) / 4294967296;
  // Start with a whole world. Independent draws for every slider keep the
  // unlocked results unchanged when the user protects one extra layer.
  next(); next();
  const out = normalizePlanetArt(PLANET_RECIPES[Math.floor(next()*catalog.length)].recipe);
  out.seed = 1 + Math.floor(next()*999999);
  if (held.has("seed")) out.seed = base.seed;
  for (const {key} of PLANET_LAYERS) {
    for (const j of [1,2]) {
      const v = out[key][j] + (next()-.5) * (j===1 ? .26 : .4);
      out[key][j] = Math.round(bounded(v,.5)*1000)/1000;
    }
    if (held.has(key)) out[key] = base[key];
  }
  if (held.has("colors")) for (const key of colorKeys) out[key] = base[key];
  return out;
}

export function mixPlanetArt(a,b,fraction,{locked=[]}={}) {
  const left = normalizePlanetArt(a), right = normalizePlanetArt(b);
  const held = locks(locked), t = bounded(fraction,0);
  const mix = (x,y) => x===y || !t ? x : t===1 ? y : x*(1-t) + y*t;
  const out = normalizePlanetArt(left);
  if (!held.has("seed")) out.seed = t < .5 ? left.seed : right.seed;
  // Offset transitions so a blend can retain the first world's continents
  // while already borrowing the second world's cloud cover and atmosphere.
  const transition = {relief:.62, ocean:.58, climate:.49, clouds:.36, cities:.54, sky:.32, rings:.72, anomaly:.79};
  for (const {key} of PLANET_LAYERS) {
    if (held.has(key)) continue;
    const x = left[key], y = right[key];
    out[key] = [t < transition[key] ? x[0] : y[0], mix(x[1],y[1]), mix(x[2],y[2])];
  }
  if (!held.has("colors")) for (const key of colorKeys) {
    const x = rgb(left[key]), y = rgb(right[key]);
    out[key] = "#" + x.map((c,i) => Math.round(255*mix(c,y[i])).toString(16).padStart(2,"0")).join("");
  }
  return out;
}

const classToRecipe = freeze({
  hive:"hive", capital:"hive", forge:"forge", agri:"harvest", civilised:"civil", civilized:"civil",
  industrial:"industry", mining:"quarry", quarry:"quarry", fortress:"fortress", knight:"frontier",
  shrine:"shrine", cardinal:"shrine", cemetery:"tomb", pleasure:"orchard", feudal:"fief", feral:"jungle",
  frontier:"frontier", research:"research", penal:"penal", warzone:"fortress", quarantine:"quarantine",
  tomb:"glyphs", daemon:"warp", death:"volcano", dead:"moon", ocean:"ocean", desert:"dune", ice:"ice", lava:"volcano"
});
const environment = freeze({
  temperate:"haven", ocean:"ocean", jungle:"jungle", desert:"dune", ice:"ice",
  dead:"moon", death:"volcano", toxic:"acid", lava:"volcano"
});
const climateMap = freeze({ice:"ice", cold:"fjord", burning:"volcano", hot:"badlands", temperate:"haven"});
const nameHints = [
  [/варп|warp|пурпур/, "warp"], [/океан|пролив|ocean/, "ocean"], [/марс|кузн|феррум|forge/, "forge"],
  [/фенрис|валхал|лед|лёд|хлад|ice/, "ice"], [/пустын|талларн|песок|dune/, "dune"],
  [/кадия|криг|бастион|fortress/, "fortress"], [/терра|некромунда|улей|hive/, "hive"],
  [/собор|свят|офелия|shrine/, "shrine"], [/вулкан|ноктюрн|горнило|lava/, "volcano"],
  [/джунг|катачан|jungle/, "jungle"], [/гробниц|некрополь|tomb/, "glyphs"]
];

export function createPlanetArt(body={}) {
  const d = body?.system ?? body ?? {};
  const lower = v => typeof v === "string" ? v.toLowerCase().trim() : "";
  const type = lower(d.bodyType), role = lower(d.worldClass || d.role || body?.role);
  const env = lower(d.worldEnv), climate = lower(d.climate), name = lower(body?.name || d.name);
  const world = Object.hasOwn(classToRecipe,role) ? classToRecipe[role] : null;
  const bare = ["moon","planetoid"].includes(type) || lower(d.bodySize)==="planetoid" || d.atmospherePresence==="none";
  const terrain = env==="dead" && climate==="burning" ? "volcano" :
    env==="death" && climate==="ice" ? "ice" :
    Object.hasOwn(environment,env) ? environment[env] :
    bare && (!climate || climate==="temperate") ? null :
    Object.hasOwn(climateMap,climate) ? climateMap[climate] : null;
  let key = world || terrain || (bare ? "moon" : nameHints.find(([re]) => re.test(name))?.[1]) || "haven";
  const gas = type==="gasgiant" || role==="gas";
  const fractured = d.shattered || role==="shattered";
  if (gas) key = d.exotic || /варп|фиолет|пурпур/.test(name) ? "gas-warp" :
    ["cold","ice"].includes(climate) || env==="ice" ? "boreas" : climate==="hot" ? "sunset" : "saturn";
  else if (fractured) key="fracture";
  else if (type==="warprift") key="warp";
  else if (terrain && (!world || env!=="temperate" && terrain!=="haven")) key=terrain;
  const out = normalizePlanetArt(byId.get(key));
  if (!gas && !fractured && type!=="warprift") {
    if (world && key===terrain) out.cities = [...byId.get(world).cities];
    if (role==="cardinal") out.cities = [5,.92,.72];
    if (role==="mining") out.relief = [5,.79,.63];
    if (role==="warzone") out.anomaly = [1,.41,.62];
    if (role==="knight") out.cities = [4,.33,.24];
    if (d.atmospherePresence==="none") {
      out.sky[0]=0;
      out.clouds[0]=0;
    } else {
      if (d.atmospherePresence==="thin") out.sky = [2,.32,out.sky[2]];
      if (d.atmospherePresence==="heavy") out.sky = [3,.82,out.sky[2]];
      if (["toxic","corrosive","deadly"].includes(d.atmosphereType)) out.sky[0]=4;
    }
  }
  out.seed = seedFor(String(body?.id || body?._id || name || key));
  return out;
}
