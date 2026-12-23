// Книга Пустоты, с. 188–192. Результат броска не зависит от порядка ключей объекта.
export const VOID_ZONES = ["innerCauldron", "primaryBiosphere", "outerReaches"];
export const VOID_FEATURES = ["bountiful", "gravityTides", "haven", "illOmened", "pirateDen", "ruinedEmpire", "starfarers", "stellarAnomaly", "warpStasis", "warpTurbulence"];
const STAR_TYPES = [
  [[5, "blueGiant"], [8, "blueWhiteStar"], [10, "supergiant"]],
  [[7, "whiteStar"], [10, "yellowWhiteStar"]],
  [[6, "yellowDwarf"], [10, "orangeDwarf"]],
  [[6, "redDwarf"], [10, "redGiant"]],
  [[2, "whiteDwarf"], [3, "neutronStar"], [4, "pulsar"], [5, "blackHole"], [7, "flareStar"], [8, "protostar"], [10, "variable"]]
];
export function voidStarCount(percentile) {
  return [70, 85, 93, 97, 98, 99, 100].findIndex(x => percentile <= x) + 1;
}
export function voidStarClass(type, roll) {
  const index = [1, 4, 7, 9, 10].findIndex(x => type <= x);
  return STAR_TYPES[index].find(([max]) => roll <= max)[1];
}
export const starRank = sc => STAR_TYPES.findIndex(rows => rows.some(([, key]) => key === sc));

// Each group has one centre in the orrery. Close companions share the host's zones.
export function voidStarLayout(n, roll) {
  if (n === 1) return { config: "single", groups: [[0]], hosts: [[0, 1]], note: "" };
  const pair = n === 2 ? roll <= 4 : roll <= 5;
  const wide = n === 2 ? roll > 4 && roll <= 7 : true;
  const config = n === 2 ? pair ? "closeBinary" : wide ? "wideBinary" : "hierarchical"
    : n === 3 ? pair ? "trinary" : "wideTrinary" : pair ? "doublePair" : "multipleHierarchy";
  const groups = pair ? [[0, 1]] : [[0]];
  if (pair && n >= 4) groups.push([2, 3]);
  for (let i = groups.flat().length; i < n; i++) groups.push([i]);
  const hosts = groups.map(([i], k) => [i, !k ? 1 : k === 1 && wide && !(n === 3 && pair) ? 0.8 : 0.2]);
  const note = {
    closeBinary: "Тесная пара. Зоны общие для обеих звёзд.",
    wideBinary: "Широкая пара. У второй звезды собственные зоны, по два элемента меньше.",
    hierarchical: "Звезда-спутник. У неё есть только внешние пределы.",
    trinary: "Тесная пара и далёкая звезда-спутник.",
    wideTrinary: "Тройка. У второй звезды ослабленные зоны, у третьей только внешние пределы.",
    doublePair: "Две тесные пары. У второй пары ослабленные зоны, у остальных звёзд только внешние пределы.",
    multipleHierarchy: "Иерархия. У второй звезды ослабленные зоны, у остальных только внешние пределы."
  }[config];
  return { config, groups, hosts, note };
}

export function voidZoneCount(sc, zone, weight, density, roll) {
  if (weight === 0.2 && zone !== "outerReaches") return 0;
  if (sc === "blackHole" && zone === "primaryBiosphere") return 0;
  const rank = starRank(sc);
  let modifier = 0;
  if (zone === "innerCauldron") modifier = rank === 0 ? 2 : rank === 2 ? -2 : 0;
  if (zone === "primaryBiosphere" && (rank === 0 || sc === "whiteDwarf")) modifier = -2;
  if (zone === "outerReaches" && (rank === 3 || sc === "supergiant")) modifier = 2;
  if (weight === 0.8) modifier -= 2;
  if (weight === 0.2) modifier = -2;
  const base = Math.max(1, roll + modifier);
  return Math.max(1, base + (density === "sparse" ? -1 : density === "rich" ? 2 : 0));
}

const ELEMENTS = {
  innerCauldron: [[20, null], [29,"asteroidCluster"], [41,"dustCloud"], [45,"gasGiant"], [56,"gravityRiptide"], [76,"planet"], [88,"radiationField"], [98,"solarFlares"], [100,"warpGate"]],
  primaryBiosphere: [[18,null], [20,"navBuoy"], [30,"asteroidBelt"], [41,"asteroidCluster"], [47,"derelict"], [58,"dustCloud"], [64,"gravityRiptide"], [93,"planet"], [98,"shipGraveyard"], [100,"warpGate"]],
  outerReaches: [[16,null], [18,"navBuoy"], [20,"arkShip"], [29,"asteroidBelt"], [40,"asteroidCluster"], [46,"derelict"], [55,"dustCloud"], [73,"gasGiant"], [80,"gravityRiptide"], [93,"planet"], [98,"shipGraveyard"], [100,"warpGate"]]
};
export const voidElement = (zone, roll) => ELEMENTS[zone].find(([end]) => roll <= end)[1];
export const voidAnomalyZone = roll => VOID_ZONES[roll <= 3 ? 0 : roll <= 6 ? 1 : 2];
