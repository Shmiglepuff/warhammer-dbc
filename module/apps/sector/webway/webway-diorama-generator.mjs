// module/apps/sector/webway/webway-diorama-generator.mjs
// Процедурный Генератор-Строитель внутренних 3D-измерений хабов, городов и узлов Паутины (Уровень 2):
//   • 8 каноничных архитектурных биомов (Аэльдари, Хаб, Друкхари, Корсары, Арлекины, Некроны, Разлом Варпа, Великий Архив).
//   • 5 объёмных 3D-топологий (Ярусная Цитадель, Лучевой Перекрёсток, Двойные Бастионы, Магистральный Проспект, Расколотый Архипелаг).
//   • Масштабные пресеты + точное число объектов (4–36) + чекбоксы гарантированных построек и активных ярусов.
//   • 7 модульных штампов кварталов (1 клик в 3D ставит связанный комплекс из 3–4 зданий).
//   • Утилиты строителя: авто-прокладка мостов (MST + локальные петли), релаксация (разведение пересечений), достройка районов (merge).
// Все 3D-модели строго из верифицированного пула hero+LOD .glb в assets/sector/models/webway/.

import {
  COMMORRAGH_STRATA,
  COMMORRAGH_STRATA_MAP,
  COMMORRAGH_ARCHETYPE_META,
  COMMORRAGH_FACTIONS,
  COMMORRAGH_LINK_TYPES,
  COMMORRAGH_DATA,
  isCommorraghNode,
  dioramaKeyForNode,
  makeDioramaId,
  normalizeDioramaData
} from "./webway-diorama-data.mjs";
import { BIOME_SPECS, DIORAMA_BIOME_PRESETS } from "./diorama/generator-biomes.mjs";
import {
  DIORAMA_SCALE_PRESETS, DIORAMA_LAYOUTS, DIORAMA_DISTRICT_STAMPS
} from "./diorama/generator-stamps.mjs";

export {
  DIORAMA_SCALE_PRESETS, DIORAMA_LAYOUTS, DIORAMA_BIOME_PRESETS, DIORAMA_DISTRICT_STAMPS
};

/** Детерминированный генератор псевдослучайных чисел (FNV-1a → Mulberry32). */
export function createDioramaRng(seedInput = "") {
  const str = String(seedInput || "webway-dio");
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = (h >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (arr, rng) => arr[Math.floor(rng() * arr.length) % arr.length];
const randRange = (rng, min, max) => min + rng() * (max - min);
const randInt = (rng, min, max) => Math.floor(randRange(rng, min, max + 0.999));
const seededDioramaId = (prefix, rng, seq = 0) => `${prefix}_${seq.toString(36)}_${Math.floor(rng() * 0x7fffffff).toString(36)}`;

/** Подобрать рекомендуемый биом, масштаб и планировку по параметрам узла Паутины Уровня 1. */
export function inferDioramaPresetForNode(node) {
  if (!node) {
    return {
      biome: "drukhari_subrealm",
      scale: "citadel",
      layout: "citadel_tiers",
      title: "Суб-реальность Паутины",
      subtitle: BIOME_SPECS.drukhari_subrealm.subtitle
    };
  }
  const kind = String(node.kind || "hub");
  const owner = String(node.owner || "");
  const isBreach = kind === "warpRift" || owner === "daemons" || node.stability === "breached";
  const isNecron = kind === "dolmenGate" || owner === "necrons";
  const isDrukhari = owner === "drukhari";
  const isHarlequin = owner === "harlequins";
  const isCorsair = owner === "corsairs" || owner === "contested";

  let biome = "aeldari_sanctum";
  if (isBreach && !isDrukhari) biome = "warp_breach";
  else if (isDrukhari) biome = "drukhari_subrealm";
  else if (isNecron) biome = "necron_dolmen";
  else if (isHarlequin) biome = "harlequin_theatre";
  else if (isCorsair) biome = "corsair_haven";
  else if (kind === "special") biome = "great_archive";
  else if (kind === "hub" || kind === "nexus" || kind === "junction" || kind === "webwayGate" || kind === "terminal") biome = "aeldari_hub";
  else if (kind === "city") biome = "aeldari_sanctum";

  let scale = "hub";
  if (kind === "city" || kind === "nexus") scale = "citadel";
  else if (kind === "hub" || kind === "special") scale = "hub";
  else scale = "outpost";

  const spec = BIOME_SPECS[biome] || BIOME_SPECS.aeldari_sanctum;
  return {
    biome,
    scale,
    layout: spec.defaultLayout,
    title: node.name || spec.label,
    subtitle: node.special?.category || spec.subtitle
  };
}

function uniqueName(baseName, usedSet) {
  const clean = String(baseName || "Локация").trim() || "Локация";
  if (!usedSet.has(clean)) {
    usedSet.add(clean);
    return clean;
  }
  const romans = ["II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
  for (const r of romans) {
    const cand = `${clean} ${r}`;
    if (!usedSet.has(cand)) {
      usedSet.add(cand);
      return cand;
    }
  }
  let k = 11;
  while (usedSet.has(`${clean} ${k}`)) k++;
  const cand = `${clean} ${k}`;
  usedSet.add(cand);
  return cand;
}

function resolveAllowedStratum(preferred, activeStrataSet, rng) {
  if (activeStrataSet.has(preferred)) return preferred;
  const arr = [...activeStrataSet];
  if (!arr.length) return "mid";
  const prefY = COMMORRAGH_STRATA_MAP[preferred]?.elevationY ?? 0;
  let best = arr[0], bestDist = Infinity;
  for (const sid of arr) {
    const d = Math.abs((COMMORRAGH_STRATA_MAP[sid]?.elevationY ?? 0) - prefY);
    if (d < bestDist) { bestDist = d; best = sid; }
  }
  return best || pick(arr, rng);
}

/** Вычислить 3D-позицию для элемента в соответствии с выбранной планировкой. */
function computeLayoutPos(index, total, stratum, layout, spread, rng) {
  const stY = COMMORRAGH_STRATA_MAP[stratum]?.elevationY ?? 0;
  const yJitter = stratum === "ilmaea" ? randRange(rng, 0, 5) : randRange(rng, -2.5, 2.5);
  const y = Math.max(-44, Math.min(40, Math.round((stY + yJitter) * 10) / 10));

  if (index === 0) {
    return { x: 0, y, z: layout === "spine_concourse" ? -16 : 0 };
  }

  const t = index / Math.max(1, total - 1);
  let x = 0, z = 0;

  if (layout === "radial_hub") {
    const arms = 4 + (total >= 16 ? 1 : 0);
    const arm = (index - 1) % arms;
    const tier = Math.floor((index - 1) / arms) + 1;
    const ang = (arm / arms) * Math.PI * 2 + tier * 0.22 + randRange(rng, -0.14, 0.14);
    const rad = Math.min(spread * 1.15, 16 + tier * (spread * 0.34) + randRange(rng, -3, 3));
    x = Math.cos(ang) * rad;
    z = Math.sin(ang) * rad;
  } else if (layout === "twin_spires") {
    const side = index % 2 === 1 ? -1 : 1;
    const rank = Math.floor((index - 1) / 2);
    const ang = randRange(rng, -1.15, 1.15);
    const rad = Math.min(spread * 0.55, 10 + rank * 5.2);
    x = side * (spread * 0.48 + Math.cos(ang) * rad * 0.55);
    z = Math.sin(ang) * spread * 0.68 + randRange(rng, -5, 5);
  } else if (layout === "spine_concourse") {
    const frac = (index - 1) / Math.max(1, total - 2);
    z = (frac - 0.5) * spread * 1.65;
    const side = index % 2 === 0 ? 1 : -1;
    const wing = (index % 3 === 0 ? 0.35 : 0.78) * spread * 0.42;
    x = side * wing + randRange(rng, -5, 5);
  } else if (layout === "shattered_archipelago") {
    const ang = index * 2.39996 + randRange(rng, -0.25, 0.25);
    const rad = Math.min(spread * 1.15, 15 + Math.sqrt(t) * spread * 0.92);
    x = Math.cos(ang) * rad;
    z = Math.sin(ang) * rad;
  } else {
    // citadel_tiers — золотая спираль вокруг центра с ярусным расширением
    const ang = index * 2.39996 + randRange(rng, -0.18, 0.18);
    const ringFactor = stratum === "high" ? 0.62 : (stratum === "ilmaea" ? 0.56 : (stratum === "abyss" ? 0.78 : 0.92));
    const rad = Math.min(spread * 1.08, (14 + Math.sqrt(t) * spread * 0.82) * ringFactor);
    x = Math.cos(ang) * rad;
    z = Math.sin(ang) * rad;
  }

  return {
    x: Math.max(-78, Math.min(78, Math.round(x * 10) / 10)),
    y,
    z: Math.max(-78, Math.min(78, Math.round(z * 10) / 10))
  };
}

/**
 * Мягко развести перекрывающиеся 3D-объекты по горизонтали (XZ) с учётом радиуса зданий,
 * сохраняя вертикальные ярусы (Y).
 */
export function relaxDioramaLayout(data, { iterations = 18, minGap = 15 } = {}) {
  if (!data?.nodes || data.nodes.length < 2) return 0;
  const nodes = data.nodes;
  const startPos = nodes.map(n => [n.x, n.z]);

  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      const radA = (COMMORRAGH_ARCHETYPE_META[a.archetype]?.footprint || 4.5) * (a.scale || 1.1) * 1.35;
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dy = Math.abs((a.y || 0) - (b.y || 0));
        const radB = (COMMORRAGH_ARCHETYPE_META[b.archetype]?.footprint || 4.5) * (b.scale || 1.1) * 1.35;
        const target = dy > 16 ? Math.max(7, minGap * 0.45) : Math.max(minGap, radA + radB);
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        if (d < 0.01) {
          dx = Math.cos((i * 7 + j * 13) * 0.9);
          dz = Math.sin((i * 7 + j * 13) * 0.9);
          d = 1;
        }
        if (d < target) {
          const push = (target - d) * 0.42;
          const ux = dx / d, uz = dz / d;
          const wA = i === 0 ? 0.2 : 0.5;
          const wB = 1 - wA;
          a.x = Math.max(-80, Math.min(80, a.x - ux * push * wA));
          a.z = Math.max(-80, Math.min(80, a.z - uz * push * wA));
          b.x = Math.max(-80, Math.min(80, b.x + ux * push * wB));
          b.z = Math.max(-80, Math.min(80, b.z + uz * push * wB));
        }
      }
    }
  }

  let moved = 0;
  for (let i = 0; i < nodes.length; i++) {
    nodes[i].x = Math.round(nodes[i].x * 10) / 10;
    nodes[i].z = Math.round(nodes[i].z * 10) / 10;
    if (Math.hypot(nodes[i].x - startPos[i][0], nodes[i].z - startPos[i][1]) >= 0.4) moved++;
  }
  return moved;
}

const LINK_LABELS_BY_TYPE = Object.freeze({
  webway:      ["Туннель Паутины", "Эфирная Артерия", "Луч Перехода", "Галерея Свода", "Тропа Кости"],
  skybridge:   ["Небесный Виадук", "Парящий Пролёт", "Мост Высоких Шпилей", "Хрустальный Мост"],
  chainbridge: ["Цепной Мост", "Якорная Цепь", "Спуск в Подбрюшье", "Переброс Цепей"],
  raid_route:  ["Маршрут Рейдеров", "Воздушный Коридор", "Подъём Флота", "Трасса Перехвата"]
});

function pickLinkTypeBetween(nA, nB, defaultType) {
  if (nA.archetype === "webway_gate" || nB.archetype === "webway_gate") return "webway";
  if (nA.stratum === "abyss" || nB.stratum === "abyss" || nA.stratum === "underbelly" || nB.stratum === "underbelly") {
    return defaultType === "webway" ? "webway" : "chainbridge";
  }
  if (Math.abs((nA.y || 0) - (nB.y || 0)) >= 14) {
    return defaultType === "raid_route" ? "raid_route" : "chainbridge";
  }
  return COMMORRAGH_LINK_TYPES[defaultType] ? defaultType : "webway";
}

/**
 * Автоматически проложить связную 3D-сеть мостов и туннелей (остов MST + локальные петли)
 * между объектами диорамы, не создавая дубликатов и не трогая существующие связи.
 */
export function autoConnectDioramaLinks(data, { density = "balanced", defaultType = "webway", rng = Math.random, deterministicIds = false } = {}) {
  if (!data?.nodes || data.nodes.length < 2) return 0;
  if (!Array.isArray(data.links)) data.links = [];

  const connectables = data.nodes.filter(n => n.archetype !== "ilmaea_sun");
  const pool = data.id === "commorragh"
    ? connectables.filter(n => !["khaines_gate", "dysjunction_chasm"].includes(n.archetype))
    : connectables.length >= 2 ? connectables : data.nodes;
  const byId = new Map(pool.map(n => [n.id, n]));

  const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const existing = new Set(data.links.map(l => pairKey(l.fromId, l.toId)));
  const deg = new Map(pool.map(n => [n.id, 0]));
  for (const l of data.links) {
    if (deg.has(l.fromId)) deg.set(l.fromId, deg.get(l.fromId) + 1);
    if (deg.has(l.toId)) deg.set(l.toId, deg.get(l.toId) + 1);
  }

  const parent = new Map(pool.map(n => [n.id, n.id]));
  const find = (x) => {
    let cur = x;
    while (parent.get(cur) !== cur) cur = parent.get(cur);
    let p = x;
    while (p !== cur) { const nx = parent.get(p); parent.set(p, cur); p = nx; }
    return cur;
  };
  const union = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra === rb) return false;
    parent.set(ra, rb);
    return true;
  };
  for (const l of data.links) {
    if (parent.has(l.fromId) && parent.has(l.toId)) union(l.fromId, l.toId);
  }

  const candEdges = [];
  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      const a = pool[i], b = pool[j];
      if (data.id === "commorragh" && a.realm !== b.realm) continue;
      const pk = pairKey(a.id, b.id);
      if (existing.has(pk)) continue;
      const dist = Math.hypot(a.x - b.x, (a.y - b.y) * 1.15, a.z - b.z);
      candEdges.push({ a: a.id, b: b.id, dist, pk });
    }
  }
  candEdges.sort((e1, e2) => e1.dist - e2.dist);

  let added = 0;
  const pushLink = (aId, bId, pk) => {
    const nA = byId.get(aId), nB = byId.get(bId);
    if (!nA || !nB) return;
    const type = pickLinkTypeBetween(nA, nB, defaultType);
    const lblPool = LINK_LABELS_BY_TYPE[type] || LINK_LABELS_BY_TYPE.webway;
    data.links.push({
      id: deterministicIds ? seededDioramaId("dl", rng, data.links.length) : makeDioramaId("dl"),
      fromId: aId,
      toId: bId,
      type,
      label: pick(lblPool, rng)
    });
    existing.add(pk);
    deg.set(aId, (deg.get(aId) || 0) + 1);
    deg.set(bId, (deg.get(bId) || 0) + 1);
    added++;
  };

  for (const e of candEdges) {
    if (union(e.a, e.b)) {
      pushLink(e.a, e.b, e.pk);
    }
  }

  const extraRatio = density === "sparse" ? 0.12 : (density === "dense" ? 0.55 : 0.28);
  const targetExtra = Math.max(0, Math.round(pool.length * extraRatio));
  const maxDeg = density === "sparse" ? 3 : (density === "dense" ? 5 : 4);
  let extraAdded = 0;
  for (const e of candEdges) {
    if (extraAdded >= targetExtra) break;
    if (existing.has(e.pk)) continue;
    if (e.dist > 46) continue;
    if ((deg.get(e.a) || 0) >= maxDeg || (deg.get(e.b) || 0) >= maxDeg) continue;
    pushLink(e.a, e.b, e.pk);
    extraAdded++;
  }

  return added;
}

/**
 * Сгенерировать полноценную процедурную 3D-диораму для любого хаба, города или узла Паутины.
 */
export function generateDioramaLayout({
  id = "",
  title = "",
  subtitle = "",
  biome = "aeldari_sanctum",
  layout = "",
  scale = "hub",
  exactCount = null,
  seed = "",
  strata = null,
  linkDensity = "balanced",
  threatLevel = 3,
  gmSecretPct = 0,
  hasRiver = null,
  hasTraffic = null,
  ensureGate = true,
  ensureSun = true,
  ensurePort = true,
  ensureLandmark = true,
  ensureUnderbelly = false,
  ensureBreach = false,
  sourceNode = null
} = {}) {
  const spec = BIOME_SPECS[biome] || BIOME_SPECS.aeldari_sanctum;
  const effLayout = DIORAMA_LAYOUTS[layout] ? layout : spec.defaultLayout;
  const scaleDef = DIORAMA_SCALE_PRESETS[scale] || DIORAMA_SCALE_PRESETS.hub;
  const effSeed = String(seed || `${id || title || biome}-${biome}-${effLayout}`);
  const rng = createDioramaRng(effSeed);

  const count = scale === "custom" && Number.isFinite(Number(exactCount))
    ? Math.max(4, Math.min(36, Math.round(Number(exactCount))))
    : randInt(rng, scaleDef.min, scaleDef.max);
  const spread = scale === "custom"
    ? Math.max(30, Math.min(72, 24 + count * 1.45))
    : scaleDef.spread;

  const activeStrata = Array.isArray(strata) && strata.length
    ? new Set(strata.filter(s => COMMORRAGH_STRATA_MAP[s]))
    : new Set(COMMORRAGH_STRATA.map(s => s.id));
  if (!activeStrata.size) activeStrata.add("mid");

  const usedNames = new Set();
  const spHalls = Array.isArray(sourceNode?.special?.halls) ? [...sourceNode.special.halls] : [];
  let hallIdx = 0;
  const takeHallOrName = (nameList) => {
    if (hallIdx < spHalls.length && spHalls[hallIdx]) {
      return uniqueName(spHalls[hallIdx++], usedNames);
    }
    return uniqueName(pick(nameList, rng), usedNames);
  };

  const baseThreat = Math.max(1, Math.min(5, Math.round(Number(threatLevel) || 3)));
  const nodes = [];

  const pushSpecNode = (itemSpec, roleIdx, { fixedName = "", forcedStratum = "", isCore = false, allowGmSecret = false } = {}) => {
    const prefStratum = forcedStratum
      || (Array.isArray(itemSpec.strata) ? pick(itemSpec.strata, rng) : (itemSpec.stratum || "mid"));
    const stratum = resolveAllowedStratum(prefStratum, activeStrata, rng);
    const pos = computeLayoutPos(roleIdx, count, stratum, effLayout, spread, rng);
    if (itemSpec === spec.gate && effLayout !== "twin_spires") {
      pos.x = Math.round(randRange(rng, -8, 8) * 10) / 10;
      pos.z = Math.min(72, Math.round((spread * 0.72) * 10) / 10);
    }
    const fac = pick(spec.factions, rng);
    const nm = fixedName ? uniqueName(fixedName, usedNames) : takeHallOrName(itemSpec.names || ["Локация"]);
    const thr = Math.max(1, Math.min(5, baseThreat + (isCore ? 1 : randInt(rng, -1, 1))));
    const sc = Number.isFinite(itemSpec.scale)
      ? Math.round((itemSpec.scale * randRange(rng, 0.92, 1.08)) * 100) / 100
      : Math.round(randRange(rng, 0.95, 1.22) * 100) / 100;
    const secretChance = Math.max(0, Math.min(50, Number(gmSecretPct) || 0)) / 100;
    const gmOnly = Boolean(allowGmSecret && secretChance > 0 && rng() < secretChance);
    nodes.push({
      id: seededDioramaId("dn", rng, nodes.length),
      archetype: itemSpec.archetype || "kabal_spire",
      glbFile: itemSpec.glbFile || "",
      glbScale: itemSpec.glbScale || 9.0,
      glbYOff: itemSpec.glbYOff ?? -0.5,
      name: nm,
      subtitle: itemSpec.sub || "",
      factionId: itemSpec === spec.sun || itemSpec === spec.breach ? (spec.skyMood === "aeldari" && itemSpec === spec.sun ? "aeldari_ancient" : "warp_anomaly") : fac,
      stratum,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      rotationY: Math.round(randRange(rng, 0, Math.PI * 2) * 100) / 100,
      scale: sc,
      inverted: Boolean(itemSpec.inverted),
      threatLevel: thr,
      ruler: pick(spec.rulers, rng),
      lore: (isCore && sourceNode?.notes) ? sourceNode.notes : (itemSpec.lore || "Архитектурный комплекс в глубинах Паутины."),
      gmOnly
    });
  };

  const coreName = title
    ? (spec.key === "warp_breach" || spec.key === "necron_dolmen" ? title : `${pick(spec.core.names, rng)}: ${title}`)
    : pick(spec.core.names, rng);
  pushSpecNode(spec.core, 0, { fixedName: coreName, isCore: true });

  if (ensureGate && nodes.length < count)       pushSpecNode(spec.gate, nodes.length);
  if (ensurePort && nodes.length < count)       pushSpecNode(spec.port, nodes.length);
  if (ensureLandmark && nodes.length < count)   pushSpecNode(spec.landmark, nodes.length);
  if (ensureSun && nodes.length < count && activeStrata.has("ilmaea")) pushSpecNode(spec.sun, nodes.length);
  if (ensureUnderbelly && nodes.length < count) pushSpecNode(spec.underbelly, nodes.length, { allowGmSecret: true });
  if (ensureBreach && nodes.length < count)     pushSpecNode(spec.breach, nodes.length, { allowGmSecret: true });

  const fillerPool = [
    ...spec.fillers,
    spec.port,
    spec.landmark,
    spec.underbelly
  ].filter(Boolean);
  let safety = 0;
  while (nodes.length < count && safety++ < 120) {
    const f = pick(fillerPool, rng);
    pushSpecNode(f, nodes.length, { allowGmSecret: true });
  }

  const out = normalizeDioramaData({
    id: String(id || sourceNode?.id || seededDioramaId("dio", rng, 0)),
    title: String(title || sourceNode?.name || spec.label).trim(),
    subtitle: String(subtitle || sourceNode?.special?.category || spec.subtitle).trim(),
    hasRiver: hasRiver !== null ? Boolean(hasRiver) : Boolean(spec.hasRiver),
    hasTraffic: hasTraffic !== null ? Boolean(hasTraffic) : Boolean(spec.hasTraffic),
    skyMood: spec.skyMood,
    nodes,
    links: []
  }, id || sourceNode?.id || "diorama");

  relaxDioramaLayout(out, { iterations: 22, minGap: 15 });
  autoConnectDioramaLinks(out, { density: linkDensity, defaultType: spec.defaultLinkType, rng, deterministicIds: true });
  return out;
}

/**
 * Поставить модульный 3D-штамп квартала (3–4 связанных здания) в точку (x, y, z)
 * с авто-переименованием и опциональной связью к ближайшему существующему объекту.
 */
export function stampDioramaCluster(data, {
  stampKey = "aeldari_port",
  realm = "",
  x = 0,
  y = null,
  z = 0,
  stratum = "",
  autoLink = true,
  gmOnly = false,
  seed = ""
} = {}) {
  const stamp = DIORAMA_DISTRICT_STAMPS.find(s => s.key === stampKey) || DIORAMA_DISTRICT_STAMPS[0];
  if (!data || !stamp) return { nodes: [], links: [] };
  if (!Array.isArray(data.nodes)) data.nodes = [];
  if (!Array.isArray(data.links)) data.links = [];

  const effStratum = COMMORRAGH_STRATA_MAP[stratum] ? stratum : stamp.defaultStratum;
  const baseY = Number.isFinite(Number(y)) ? Number(y) : (COMMORRAGH_STRATA_MAP[effStratum]?.elevationY ?? 0);
  const rng = createDioramaRng(seed || `${stampKey}-${Math.round(x)}-${Math.round(z)}-${data.nodes.length}`);
  const rot = randRange(rng, 0, Math.PI * 2);
  const cosR = Math.cos(rot), sinR = Math.sin(rot);
  const usedNames = new Set(data.nodes.map(n => n.name));

  let nearest = null, bestD = 58;
  if (autoLink && data.nodes.length) {
    for (const n of data.nodes) {
      if (realm && (n.realm !== realm || ["ilmaea_sun", "khaines_gate", "dysjunction_chasm"].includes(n.archetype))) continue;
      const d = Math.hypot(n.x - x, (n.y - baseY) * 0.9, n.z - z);
      if (d < bestD) { bestD = d; nearest = n; }
    }
  }

  const createdNodes = [];
  for (const p of stamp.pieces) {
    const rx = p.dx * cosR - p.dz * sinR;
    const rz = p.dx * sinR + p.dz * cosR;
    const nx = Math.max(-84, Math.min(84, Math.round((x + rx) * 10) / 10));
    const ny = Math.max(-48, Math.min(46, Math.round((baseY + (p.dy || 0)) * 10) / 10));
    const nz = Math.max(-84, Math.min(84, Math.round((z + rz) * 10) / 10));
    const node = {
      id: makeDioramaId("dn"),
      archetype: p.archetype,
      ...(realm ? {realm} : {glbFile: p.glbFile}),
      glbScale: p.glbScale || 9.0,
      glbYOff: p.glbYOff ?? -0.5,
      name: uniqueName(p.name, usedNames),
      subtitle: p.sub || stamp.label,
      factionId: stamp.factionId,
      stratum: effStratum,
      x: nx,
      y: ny,
      z: nz,
      rotationY: Math.round(randRange(rng, 0, Math.PI * 2) * 100) / 100,
      scale: p.scale || 1.15,
      inverted: Boolean(p.inverted),
      threatLevel: 3,
      ruler: COMMORRAGH_FACTIONS[stamp.factionId]?.name || "Хранители",
      lore: `Модульный квартал «${stamp.label}»: ${stamp.desc}.`,
      gmOnly: Boolean(gmOnly)
    };
    data.nodes.push(node);
    createdNodes.push(node);
  }

  const createdLinks = [];
  for (const [ia, ib, lbl] of (stamp.links || [])) {
    const nA = createdNodes[ia], nB = createdNodes[ib];
    if (!nA || !nB) continue;
    const l = {
      id: makeDioramaId("dl"),
      fromId: nA.id,
      toId: nB.id,
      type: stamp.linkType || "webway",
      label: lbl || COMMORRAGH_LINK_TYPES[stamp.linkType || "webway"].name
    };
    data.links.push(l);
    createdLinks.push(l);
  }

  if (nearest && createdNodes[0]) {
    const l = {
      id: makeDioramaId("dl"),
      fromId: nearest.id,
      toId: createdNodes[0].id,
      type: stamp.linkType || "webway",
      label: `Переход к «${createdNodes[0].name}»`
    };
    data.links.push(l);
    createdLinks.push(l);
  }

  return { nodes: createdNodes, links: createdLinks };
}

/**
 * Безопасно достроить сгенерированный район к существующей 3D-диораме:
 * смещает входящие объекты в свободный квадрант, избегает коллизий ID/имён и связывает мостом с ближайшим узлом базы.
 */
export function mergeDioramaData(base, incoming, { autoBridge = true } = {}) {
  if (!base?.nodes?.length) return normalizeDioramaData(incoming, base?.id || incoming?.id || "diorama");
  if (!incoming?.nodes?.length) return normalizeDioramaData(base, base.id);

  const out = normalizeDioramaData(base, base.id);
  const usedIds = new Set(out.nodes.map(n => n.id));
  const usedLinkIds = new Set(out.links.map(l => l.id));
  const usedNames = new Set(out.nodes.map(n => n.name));

  const quadrantCounts = [0, 0, 0, 0];
  for (const n of out.nodes) {
    const q = (n.x >= 0 ? 0 : 1) + (n.z >= 0 ? 0 : 2);
    quadrantCounts[q]++;
  }
  const bestQ = quadrantCounts.indexOf(Math.min(...quadrantCounts));
  const offX = (bestQ % 2 === 0 ? 1 : -1) * 34;
  const offZ = (bestQ < 2 ? 1 : -1) * 34;

  const idMap = new Map();
  const addedNodes = [];
  for (const n of incoming.nodes) {
    let id = n.id || makeDioramaId("dn");
    while (usedIds.has(id)) id = makeDioramaId("dn");
    usedIds.add(id);
    idMap.set(n.id, id);
    const copy = {
      ...n,
      id,
      name: uniqueName(n.name, usedNames),
      x: Math.max(-84, Math.min(84, Math.round((n.x * 0.65 + offX) * 10) / 10)),
      z: Math.max(-84, Math.min(84, Math.round((n.z * 0.65 + offZ) * 10) / 10))
    };
    out.nodes.push(copy);
    addedNodes.push(copy);
  }

  for (const l of (incoming.links || [])) {
    const fromId = idMap.get(l.fromId);
    const toId = idMap.get(l.toId);
    if (!fromId || !toId || fromId === toId) continue;
    let id = l.id || makeDioramaId("dl");
    while (usedLinkIds.has(id)) id = makeDioramaId("dl");
    usedLinkIds.add(id);
    out.links.push({ ...l, id, fromId, toId });
  }

  if (autoBridge && addedNodes.length && base.nodes.length) {
    let bestPair = null, bestD = Infinity;
    for (const a of base.nodes) {
      if (a.archetype === "ilmaea_sun") continue;
      for (const b of addedNodes) {
        if (b.archetype === "ilmaea_sun") continue;
        const d = Math.hypot(a.x - b.x, (a.y - b.y) * 0.9, a.z - b.z);
        if (d < bestD) { bestD = d; bestPair = [a, b]; }
      }
    }
    if (bestPair) {
      out.links.push({
        id: makeDioramaId("dl"),
        fromId: bestPair[0].id,
        toId: bestPair[1].id,
        type: "webway",
        label: `Магистраль к «${bestPair[1].name}»`
      });
    }
  }

  relaxDioramaLayout(out, { iterations: 12, minGap: 14 });
  return normalizeDioramaData(out, out.id);
}

/**
 * Разрешить 3D-диораму для узла Паутины:
 *  1) Сохранённая кастомная версия ГМа из `W.dioramas[key]` → вернуть её.
 *  2) Комморраг → каноническая 34-узловая 6-ярусная диорама `COMMORRAGH_DATA`.
 *  3) Любой другой хаб / город / нексус / особая территория / врата → детерминированный процедурный узел по его ID.
 */
export function resolveOrGenerateDioramaForNode(W, nodeOrNull) {
  const key = dioramaKeyForNode(nodeOrNull);
  const saved = W?.dioramas && typeof W.dioramas === "object" ? W.dioramas[key] : null;
  if (saved && typeof saved === "object") {
    return normalizeDioramaData(saved, key);
  }
  if (!nodeOrNull || isCommorraghNode(nodeOrNull)) {
    return normalizeDioramaData(COMMORRAGH_DATA, "commorragh");
  }
  const preset = inferDioramaPresetForNode(nodeOrNull);
  const isDru = preset.biome === "drukhari_subrealm";
  const isBreach = preset.biome === "warp_breach" || nodeOrNull.stability === "breached";
  return generateDioramaLayout({
    id: key,
    title: preset.title,
    subtitle: preset.subtitle,
    biome: preset.biome,
    layout: preset.layout,
    scale: preset.scale,
    seed: `node-${nodeOrNull.id || nodeOrNull.name || "ww"}`,
    threatLevel: isBreach ? 5 : (isDru ? 4 : 3),
    ensureGate: true,
    ensureSun: preset.scale !== "outpost" || isDru,
    ensurePort: true,
    ensureLandmark: true,
    ensureUnderbelly: isDru || preset.scale === "citadel" || preset.scale === "megapolis",
    ensureBreach: isBreach || (isDru && preset.scale !== "outpost"),
    sourceNode: nodeOrNull
  });
}
