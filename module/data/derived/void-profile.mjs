// Книга Пустоты, 22.12.2026. Состояние запаса топлива, ход и защита.
import { isShipNodeDown } from "../../constants/ship.mjs";
const emergencyKinds = new Set(["drive", "lifeSustainer", "bridge", "augur"]);
export function runningOnFumes(stores, comps) {
  const v = stores.plasma;
  if (v == null || v === "" || Number(v) !== 0) return false;
  return !comps.some(c => c.system?.kind === "drive" && !isShipNodeDown(c.system) && c.system.shipProps?.some(p => p.key === "selfSustaining"));
}

export function starvedNode(s, onFumes) {
  return onFumes && s.power > 0 && !emergencyKinds.has(s.kind) && !s.shipProps?.some(p => p.key === "unpowered");
}

export function componentPower(s, power, modifiers) {
  if (power <= 0) return power;
  const type = s.weapon?.wType;
  let amount = power;
  for (const prop of modifiers || []) {
    if (prop.key !== "powerHungry" || s.kind !== "weapon") continue;
    const target = prop.scope || "";
    if (!((type === "lance" && /лэнс/i.test(target)) ||
          (type === "macrobattery" && /макробатар/i.test(target)))) continue;
    const r = Number(prop.rating) || 0;
    amount += Math.abs(r) < 1 ? Math.sign(r) * Math.ceil(Math.abs(r) * power) : r;
  }
  return Math.max(1, amount);
}

export function shipArmourByArc(system, shipType, base, extra) {
  const faction = String(system.voidStores?.faction || system.faction || system.origin || system.shipModel || "");
  const heavy = ["lightCruiser", "cruiser", "battlecruiser", "grandCruiser", "battleship"].includes(shipType);
  const imperial = !system.crewIsChaos && /импер|imper|^bfg_imp|механикус|mechanicus|астартес|astartes/i.test(faction);
  const prow = /\borks?\b|орк(?:и|ск)|^bfg_ork/i.test(faction) ? 3 : (imperial && heavy ? 2 : 0);
  const stern = /necron|некрон/i.test(faction) ? 0 : -3;
  const armour = { prow: base + prow, stern: base + stern, port: base, star: base, dorsal: base, keel: base - 1 };
  for (const key of Object.keys(armour)) armour[key] = Math.max(0, armour[key] + (extra[key] || 0));
  return armour;
}

// HDW из таблиц уже включает Thrust корпуса. Отдельно учитываем только
// изменения скорости и тягу новых узлов, иначе получаем двойное начисление.
export function shipHeadway({ hull, baseSpeed, speed, thrust, hullThrust, cargo, capacity, onFumes }) {
  const hasValue = hull.headway != null && hull.headway !== "" && Number.isFinite(Number(hull.headway));
  const printed = hasValue ? Number(hull.headway) : Math.ceil(baseSpeed / 2) + 3 + hullThrust;
  if (printed === 0 || !hasValue && !baseSpeed) return { headway: 0, headwayLoaded: 0 };
  if (onFumes) return { headway: 1, headwayLoaded: 1 };
  const headway = Math.max(1, printed + (hull.profilePowerUsed != null ? 0 : Math.ceil(speed / 2) - Math.ceil(baseSpeed / 2) + thrust));
  const load = cargo > capacity ? -2 : !capacity ? 0 : cargo > capacity * 0.75 ? -1 : cargo <= capacity * 0.25 ? 1 : 0;
  return { headway, headwayLoaded: Math.max(1, headway + load) };
}

export function distributePower(stores, generated, used, shields, onFumes) {
  let vs = shields, speed = Number(stores.speedMod) || 0, mn = 0;
  if (onFumes) return { vs: 0, speed: 0, mn: -10 };
  if (stores.power === "engines") {
    speed++;
    if (vs > 0) vs--;
    else mn -= 5;
  } else if (stores.power === "shields") {
    if (vs > 0) vs++;
    speed--;
  } else if (stores.power === "weapon") speed--;
  const overdrive = Math.max(0, Number(stores.overdrive) || 0);
  speed += overdrive;
  if (overdrive === 2) mn += 5;
  const free = generated - used;
  if (stores.reserveSpeed && generated > 0) speed += 5 * free >= generated ? 2 : 10 * free >= generated ? 1 : 0;
  if (shields > 0) vs += Number(stores.shieldMod) || 0;
  return { vs: Math.max(0, vs), speed, mn };
}

// Глава XVI сообщает CP, а не численность экипажа. Для готовых кораблей
// с однозначным корпусом берём численность из гл. III. Ключи сверяются с
// каталогом тестом, чтобы не загружать 705 паспортов на каждом листе.
export const PROFILE_CREW = new Map([
  ["chaos-infidel", ["hull-infidel-class-raider", 15000]],
  ["chaos-carnage-class-cruiser", ["hull-carnage-class-cruiser", 80000]],
  ["chaos-styx-class-heavy-cruiser", ["hull-styx-class-heavy-cruiser", 125000]],
  ["chaos-despoiler-class-battleship", ["hull-despoiler-class-battleship", 230000]],
  ["pirate-iconoclast", ["hull-iconoclast-class-destroyer", 16500]],
  ["pirate-cobra", ["hull-cobra-class-destroyer", 15000]],
  ["imperial-sword-frigate", ["hull-sword-class-frigate", 26000]],
  ["imperial-firestorm-frigate", ["hull-firestorm-class-frigate", 25000]],
  ["astartes-gladius-frigate", ["hull-gladius-class-frigate", 26000]],
  ["imperial-lunar-class-cruiser", ["hull-lunar-class-cruiser", 95000]],
  ["merchant", ["hull-merchant-trade-barge", 25500]],
  ["mule-transport-barge", ["hull-mule-transport-barge", 99000]]
]);
