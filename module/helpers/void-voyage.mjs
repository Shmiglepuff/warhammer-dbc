// Книга Пустоты, 22.12.2026. С. 129–132, 138–140, 144–152.
import { isShipNodeDown } from "../constants/ship.mjs";
import { lookupTable, ROUTE_STABILITY, jumpDurationMult } from "../constants/warp-travel.mjs";

const cap = (v, min, max) => Math.min(max, Math.max(min, v));
const vl = [
  [4,6,7,8,8,8], [9,10,11,11,12,12], [6,10,12,14,15,15],
  [19,20,20,21,21,21], [17,19,21,22,22,23], [14,19,24,26,28,28],
  [44,45,45,45,45,45], [43,44,45,45,46,46], [40,43,46,47,49,49], [37,47,55,60,64,65]
];
export function transit({ from, to, start, end, hdw, star = 1, moon = false, orbitalAu = null, detour = 0, course = 0, hard = 0, station = false, gravity = 0, body = "", orbitalReckoner = false, slingshotMaster = false }) {
  const d = Math.abs(start - end) % 10, angle = Math.min(d, 10 - d);
  const a = Math.min(from, to), b = Math.max(from, to);
  if (!Number.isInteger(angle) || a < 0 || b > 4 || a === 4 || !(hdw > 0)) throw new RangeError("Проверьте деканы и HDW.");
  let distance;
  if (moon) distance = 0.5;
  else if (b === 4) distance = (a === 3 ? [40,55,80] : [50,70,100])[star];
  else if (orbitalAu) {
    const [x,y] = orbitalAu;
    distance = 10 * Math.sqrt(Math.abs(x-y) + Math.min(x,y) * [0,0.6,1.2,1.6,1.9,2][angle]);
  } else distance = vl[b * (b + 1) / 2 + a][angle];
  const boost = hard > 0 ? Math.min(Math.floor(hdw/2), 1 + Math.floor(hard/2)) : 0;
  const speed = hdw + boost;
  const normal = Math.max(1, Math.ceil(distance / speed));
  const maxFrac = orbitalReckoner ? Math.floor(normal / 3) : Math.floor(normal / 4);
  const reduction = normal > 3 ? course <= -3 ? -1 : Math.max(0, Math.min(maxFrac, Math.floor(course/2))) : 0;
  let days = moon ? distance / speed : normal - reduction + cap(detour,0,7);
  if (!moon && body && gravity !== 0) {
    if (body === "star" && a !== 0 && angle < 4) throw new RangeError("Манёвр у звезды возможен только в Котле или при разнице румбов 4–5.");
    if (gravity < 0) days -= gravity;
    else {
      const gain = body === "planet" && slingshotMaster
        ? Math.floor(gravity / 2)
        : Math.min(gravity, body === "gas" && slingshotMaster ? 4 : 3) * ({ star:2, gas:1, planet:0 }[body] || 0);
      days = Math.max(Math.ceil(normal / 2),days - gain - (body === "star" ? 0 : cap(detour,0,7)));
    }
  }
  const hazard = station || a === 0 || b === 4 || body === "star";
  return { distance, angle, speed, days, encounters: Math.max(hazard ? 1 : 0, Math.floor(days/5)), threshold: hazard ? 9 : 10,
    failure: hard <= -3 };
}

export function yardPlan({ component = false, spc, sp, rarity, rarityMod, quality = "common", easy = 0, failed = 0,
  skill = 30, workers = 0, yard = 10, rush = false }) {
  const factor = rarity < 0 ? 7.5 : [10,12.5,15,20,30,40][rarity];
  if (!factor) throw new RangeError("Укажите редкость от −5 до 5.");
  const workmanship = skill >= 70 ? 30 : skill >= 50 ? 25 : skill >= 35 ? 20 : skill >= 21 ? 15 : 10;
  const [mult, modifier] = { poor: [0.5,10], common: [1,0], good: [2,-10], best: [4,-20] }[quality];
  const base = (spc + sp + Number(component)) * factor;
  const required = Math.ceil((component ? base + failed * 10 : base * (1 - 0.05 * Math.min(5, Math.max(0,easy)))) * mult);
  const monthly = Math.max(10, workmanship + workers + yard + 5 * Math.trunc((rarityMod + modifier) / 10)) * (rush ? 1.5 : 1);
  return { required, monthly, months: Math.ceil(required/monthly), event: rush ? "1d5+5" : "1d10" };
}

export function serviceMod(actor, yard) {
  const { derived, hull } = actor.system;
  const shipType = derived?.shipType ?? actor.system.shipType;
  const spc = derived?.space?.max ?? hull?.spaceMax ?? 0;
  const hullMod = { transport: spc < 40 ? 30 : 20, raider: 10, frigate: 0, lightCruiser: -10, cruiser: -10, battlecruiser: -20, grandCruiser: -30, battleship: -30 }[shipType] || 0;
  const keys = actor.items.filter(i => i.type === "component" && !i.system?.stored).flatMap(i => (i.system.shipProps || []).map(p => p.key));
  return hullMod + yard - (keys.includes("xenotech") ? 20 : keys.includes("archeotech") ? 10 : 0);
}

export const ROUTE_FEATURES = [
  [8,"echo","Эхо трагедии"],[16,"call","Зов"],[25,"pilgrim","Паломнический"],[33,"cursed","Проклятый"],
  [41,"slow","Вязкое течение"],[50,"swift","Стремнина"],[58,"reef","Рифовый пролив"],[66,"undocumented","Незадокументированный"],
  [75,"resonant","Резонирующий"],[83,"hunt","Охотничьи угодья"],[91,"border","Граница"],[100,"intuitive","Интуитивный"]
];
export const KNOWLEDGE = ["Неизвестный", "Предполагаемый", "Известный", "Выученный", "Избранный"];
export function routeProfile({ category = 1, type = 5, survey = 5, light = 5, stabilityRoll = 5, features = [], knowledge = 1,
  guide = "nav", helpers = 0, ships = 0, classes = 0, drives = 0, tow = 0, eye = 0 } = {}) {
  const row = lookupTable(ROUTE_STABILITY, category);
  const known = survey === 10 ? 0 : cap(knowledge,0,4);
  const t = type <= 3 ? 0 : type <= 8 ? 1 : 2;
  const su = survey <= 3 ? 0 : survey <= 7 ? 1 : survey <= 9 ? 2 : 3;
  const li = row.beaconHidden || light === 10 ? 3 : light === 1 ? 0 : light <= 6 && known ? 1 : 2;
  const st = stabilityRoll === 1 ? 0 : stabilityRoll <= 7 ? 1 : stabilityRoll <= 9 ? 2 : 3;
  const fleetMod = 10 * Math.min(helpers, ships) - 5 * (ships + classes + tow) - 10 * drives;
  const nav = cap([10,0,-10][t] + [10,0,-10,-30][su] + 10 * (known - 1) + eye, -50, 40);
  const sense = (features.includes("resonant") ? 10 : 0) - (guide === "psy" ? 20 : 0);
  const enc = [-10,0,10,30][st] + (category === 6 ? 10 : 0) + (guide === "psy" ? 10 : 0)
    + (features.includes("echo") ? 10 : 0) + (features.includes("resonant") ? 10 : 0) - (features.includes("pilgrim") ? 10 : 0);
  return { row, known, nav, fleetMod, guide, sense, enc, first: [20,10,-10,-30][li], repeat: [10,0,-10,null][li],
    labels: [row.name, ["Магистральный","Стандартный","Тропа"][t], ["Задокументированный","Устаревший","Апокрифичный","Неизведанный"][su],
      ["Светозарный","Ясный","Тусклый","Слепая зона"][li], ["Спокойный","Изменчивый","Турбулентный","Штормовой"][st],
      ...ROUTE_FEATURES.filter(([,k]) => features.includes(k)).map(x=>x[2]), KNOWLEDGE[known]] };
}

export function routeNavigation(route, exit = false, crewTalentBonus = 0) {
  if (!route) return Number(crewTalentBonus) || 0;
  const { nav, fleetMod, guide } = routeProfile(route);
  return nav + fleetMod + (Number(crewTalentBonus) || 0) - (guide === "psy" ? 20 : guide === "daemon" && exit ? 30 : 0) - (!exit && route.features?.includes("reef") ? 10 : 0);
}

export function encounterMod(journey, extra = 0) {
  const base = journey.route ? routeProfile(journey.route).enc : 0;
  return cap(base + extra + (journey.badOmens ? 20 : 0) + (journey.scent || 0), -30, 40)
    + (journey.gellar === "off" ? 40 : 0) + 10 * (journey.unconscious || 0);
}

export function exitCheck({ estimate = 1, beacon = false, urgent = false, blind = false, duration = 0, extraDays = 0, estimateScale = 1 }) {
  if (blind || urgent) return { roll: false, exact: false, shift: blind ? 75 : 40 };
  const ratio = [1,1,0.5,2,3,3][estimate] * estimateScale * (duration ? duration / (duration + extraDays) : 1);
  const exact = ratio === 1;
  const far = ratio < 0.5 || ratio > 2 || (exact && !beacon);
  return { roll: (exact && !beacon) || (!exact && beacon), exact: exact && beacon, shift: far ? 40 : 0 };
}

// Экипаж, состояние установленных систем и свойства путешествия.
export function warpQuantity(base,prop,interval=false) {
  if (!prop) return base;
  const raw = String(prop.value ?? prop.rating).trim().replace("−","-");
  const amount = Number.parseFloat(raw.replace(/^[×x*/]/i,"")) || Number(prop.rating) || 0;
  if (!amount) return base;
  if (/^[×x*]/i.test(raw)) return Math.max(1,Math.ceil(base * amount));
  if (raw.startsWith("/")) return Math.max(1,Math.ceil(base / amount));
  return Math.max(1,interval && !/^[+-]/.test(raw) ? amount : base + amount);
}

export function shipWarpProfile(ship) {
  const parts = Array.from(ship?.items?.contents ?? ship?.items ?? []).filter(i=>i.type==="component" && !i.system?.stored);
  const byKind = k => parts.filter(i=>i.system.kind===k);
  const state = (k,off) => {
    const list = byKind(k);
    if (!list.length || list.some(i=>!isShipNodeDown(i.system))) return "ok";
    return list.some(i=>i.system.status==="damaged" || i.system.damaged && !["destroyed","unpowered"].includes(i.system.status)) ? "damaged" : off;
  };
  const props = parts.filter(i=>!isShipNodeDown(i.system)).flatMap(i=>i.system.shipProps||[]);
  const rating = key => props.filter(p=>p.key===key).reduce((sum,p)=>sum+(Number(p.rating)||0),0);
  const freq = props.find(p=>p.key==="warpLuring");
  const interval = warpQuantity(5,freq,true);
  return { gellar:state("gellar","off"), occulum:state("occulum","destroyed"),
    warpEngineDmg:state("warp","off")==="damaged", disabled:state("warp","off")==="off",
    scent:rating("scentInWarp"), speed:props.find(p=>p.key==="warpSpeed"), ftl:rating("fasterThanLight"), luring:interval, fatigueDays:ship?.system?.derived?.fatigueDays||30 };
}

export async function rollRoute(dice, count = 1, initial = {}) {
  const route = { ...initial };
  for (const key of ["category","type","survey","light","stabilityRoll"]) {
    if (!route[key]) route[key] = await dice("1d10");
  }
  const numbers = new Set();
  for (let tries = 0; numbers.size < cap(count,0,12); tries++) {
    if (tries > 250) throw new RangeError("Повторные особенности маршрута. Повторите бросок.");
    const rv = await dice("1d100");
    numbers.add(ROUTE_FEATURES.find(([end])=>rv<=end)[1]);
  }
  route.features = [...numbers];
  if (numbers.has("border")) {
    route.nextLight = await dice("1d10");
    route.nextStability = await dice("1d10");
  }
  return route;
}

// Если выбранная МИ особенность влияет на сравнение длительностей, храним
// множители оценки и настоящей длительности по отдельности (с. 146, 150).
const durationRatios = { "×1/4":0.25, "×1/2":0.5, "×3/4":0.75, "×1":1, "×2":2, "×3":3, "×4":4 };
export function jumpTime(base,deg,route,blind = false) {
  const swift = !blind && route?.features?.includes("swift");
  let mult = blind ? "×4" : jumpDurationMult(deg);
  if (swift && durationRatios[mult] > 0.5) mult = "×1/2";
  const scale = swift && deg < 0 ? durationRatios[jumpDurationMult(deg-1)] / durationRatios[mult] : 1;
  return { mult, days:Math.ceil((base||0)*durationRatios[mult]), estimateScale:scale };
}

export function chartRoute({ days, route, degrees = [], arrived = true, previous = 0, lore, trade, exact = true, shift = 0 }) {
  const required = days <= 5 ? 3 : days <= 10 ? 5 : days <= 30 ? 8 : days <= 80 ? 12 : days <= 190 ? 16 : 20;
  const credit = degrees.reduce((sum,deg)=>sum+Math.max(0, Math.floor(deg/2)),Number(arrived));
  const points = previous + (lore > 0 ? credit + lore - 1 : Math.floor(credit/2));
  const row = routeProfile(route).row;
  const mod = (exact ? 10 : shift ? -30 : -10) + (row.min===1 ? 10 : 0) - (route?.features?.includes("intuitive") ? 20 : 0);
  const recordable = !row.noRecord && lore > 0;
  const recorded = recordable && trade >= -3;
  return { required, credit, points, recordable, mod, opened:recorded && trade > 0 && points>=required,
    map:!recorded ? "нет" : trade > 0 ? "детализированная" : "базовая", penalty:recorded && trade<0 ? 10*trade : 0 };
}

export const unsafeNine = rv => rv >= 90 && rv < 100 || rv % 10 === 9;
export const encounterCount = (days, interval = 5) => Math.max(1,Math.floor(days/Math.max(1,interval)));
export const isBlind = j => j?.occulum==="destroyed" || j?.route?.guide==="none" || j?.unconscious>0;

export function fatigueCost(j) {
  const days = (j.days || 0) + (j.extraDays || 0);
  const psychic = j.route?.guide === "psy" ? Math.floor(days/10) : 0;
  const period = j.occulum === "damaged" ? 10 : j.fatigueDays || 30;
  return { fatigue:(j.tests?.length || 0) + Math.floor(days/Math.max(1,period)) + psychic, corruption:psychic };
}
