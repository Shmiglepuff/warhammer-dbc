// Terrain decoding is independent of the renderer and editor.
import { phaseFor, layerActive, STYLES, phaseIds, readStudio, studioProjection } from "./district-data.mjs";
import { readTerrain } from "./terrain.mjs";
export const MAP_LIMITS = Object.freeze({
  maps: 64, nodes: 800, links: 3200, layers: 16,
  bytes: 32 * 1024 ** 2, importBytes: 64 * 1024 ** 2
});

export function checkProjectSize(project, importing = false, previous = 0) {
  const max = importing ? MAP_LIMITS.importBytes : MAP_LIMITS.bytes;
  const json = typeof project === "string" ? project : JSON.stringify(project) ?? "";
  if (json.length <= max - previous) {
    const size = previous + new TextEncoder().encode(json).length;
    if (size <= max) return size;
  }
  throw new Error(`Размер проекта Комморры превышает ${max / 1024 ** 2} МиБ.`);
}

const validId = id => typeof id === "string" && /^[\w.-]{1,128}$/.test(id);
const record = value => value && typeof value === "object" && !Array.isArray(value);
const bad = field => { throw new Error(`Карта района. Проверьте поле «${field}».`); };
const flag = (fallback = false, invalid = fallback) => (v, strict) => {
  if (v === undefined) return fallback;
  if (typeof v === "boolean") return v;
  if (strict) bad(strict);
  return invalid;
};
const text = (length, fallback = "", test) => (v, strict) => {
  if (v === undefined) return fallback;
  if (typeof v === "string" && v.length <= length && (!test || test(v))) return v;
  if (strict) bad(strict);
  return typeof v === "string" && !test ? v.slice(0, length) : fallback;
};
const range = (min, max, fallback = 0, whole = false) => (v, strict) => {
  if (v === undefined) return fallback;
  if (strict && (!Number.isFinite(v) || v < min || v > max || (whole && !Number.isInteger(v)))) bad(strict);
  const n = typeof v === "string" && v !== "" ? Number(v) : v;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, whole ? Math.round(n) : n)) || 0 : fallback;
};
const option = (...values) => text(32, values[0], v => values.includes(v));
const ref = text(128, "", id => !id || validId(id));
const position = range(-1000, 1000), axis = range(.1, 12, 1), arrival = range(0, 1e6, 0, true);
const readers = (values, strict) => {
  if (values === undefined) return [];
  if (!Array.isArray(values) || values.length > 256 || !values.every(validId)) {
    if (strict) bad(strict);
    return [];
  }
  return [...new Set(values)];
};

// Explicit schemas keep renderer caches, arbitrary imports and parent district
// fields out of saves. Kit identifiers are opaque, including future catalogues.
const MAP = {
  id: ref, name: text(160, "Новая карта"), description: text(8000), notes: text(16000),
  gmOnly: flag(true), knownTo: readers, width: range(12, 500, 100), depth: range(12, 500, 100),
  base: option("obsidian", "iron", "sand", "bone", "void"), sky: option("city", "void", "mist", "blood"),
  expansive: flag(), districtEntry: flag(),
  style:option(...STYLES), phase:option(...phaseIds), syncCity:flag(true), sunAngle:range(-180,180,28),
  sunPower:range(0,2,1),sunPulse:range(0,1),sunColor:text(7,"#ffae79",s=>/^#[0-9a-f]{6}$/i.test(s)),
  grid: range(.25, 10, 1), ambient: range(.2, 2, 1), fog: range(0, 1, .35), hasTraffic: flag()
};
const LAYER = { id: ref, when:option("always",...phaseIds), name: text(160, "Основа"), visible: flag(true, false), locked: flag(), gmOnly: flag(false, true) };
const NODE = {
  id: ref, name: text(160, "Объект"), archetype: text(128, "kabal_spire", validId), kitId: text(256),
  modelVariant: ref,
  glbFile: text(512, "", s => !s || /^(?:[\w-]+\/)*[\w.-]+\.glb$/i.test(s)),
  glbScale: range(.001, 1000, 1), glbYOff: position, inverted: flag(),
  x: position, y: position, z: position, tiltX:range(-180,180), tiltZ:range(-180,180), rotationY: range(-1e6, 1e6),
  scale: range(.05, 12, 1), scaleX: axis, scaleY: axis, scaleZ: axis,
  tint: text(7, "#ffffff", v => /^#[0-9a-f]{6}$/i.test(v)),
  layerId: ref, locked: flag(), gmOnly: flag(false, true), knownTo: readers,
  subtitle: text(320), lore: text(8000), notes: text(16000),
  sceneId: ref, arrivalX: arrival, arrivalY: arrival,
  targetMapId: ref, targetNodeId: ref, groupId: ref, showLabel: flag(true),
  damage: range(0, 100, 0, true), siege: flag(), uprising: flag(), rift: flag()
};
const LINK = {
  id: ref, fromId: ref, toId: ref, type: text(128, "skybridge", validId), label: text(320),
  oneway: flag(), closed: flag(), hidden: flag(false, true), gmOnly: flag(false, true), knownTo: readers
};
const fields = new Map([MAP, LAYER, NODE, LINK].map(schema => [schema, Object.entries(schema)]));
const sections = ["layers", "nodes", "links"];
function clean(row, schema, strict, fallback) {
  if (!record(row)) bad("объект");
  if (strict) {
    if (!validId(row.id)) bad("id");
    for (const key of Object.keys(row)) {
      if (!Object.hasOwn(schema, key) && !(schema === MAP && (sections.includes(key) || ["marks","zones","routes","profiles","plans"].includes(key) || key==="terrain" || key==="entryView"))) {
        throw new Error("Карта района содержит неизвестное поле. Проверьте версию файла.");
      }
    }
  }
  const out = {};
  for (const [key, read] of fields.get(schema)) out[key] = read(row[key], strict && key);
  if (!out.id) out.id = fallback;
  if (schema === NODE && row.hidden) out.gmOnly = true;
  return out;
}

function rows(values, section) {
  if (!Array.isArray(values)) bad(section);
  if (values.length > MAP_LIMITS[section]) {
    throw new Error(`Превышено ограничение «${section}» (${MAP_LIMITS[section]}).`);
  }
  return values;
}
function unique(items) {
  const ids = new Set(items.map(item => item.id));
  if (ids.size !== items.length) throw new Error("На карте района повторяются идентификаторы.");
  return ids;
}

function readMap(input, strict, fallback) {
  const out = clean(input, MAP, strict, fallback);
  if(input.entryView!=null){
    const pose=input.entryView;
    if(record(pose)&&["tx","ty","tz","pitch","yaw","dist"].every(k=>Number.isFinite(pose[k]))&&
       Math.max(Math.abs(pose.tx),Math.abs(pose.ty),Math.abs(pose.tz))<=1000&&
       Math.abs(pose.yaw)<=1e6&&Math.abs(pose.pitch)<=1.42&&pose.dist>=1.15&&pose.dist<=2600){
      out.entryView=pick(pose,["tx","ty","tz","pitch","yaw","dist"]);
    }else if(strict)bad("ракурс входа");
  }
  const terrain=readTerrain(input.terrain,strict);
  if(terrain)out.terrain=terrain;
  if (strict && (!input.name?.trim() || !input.layers?.length)) bad("название или слои");
  if (!out.name.trim()) out.name = "Новая карта";
  const layers = input.layers?.length ? input.layers : [{ id: "base" }];
  out.layers = rows(layers, "layers").map((l, i) => clean(l, LAYER, strict, "layer-" + i));
  const layersById = unique(out.layers);
  readStudio(input,out,strict,{option,flag,range,text,ref,bad,MAP});
  out.nodes = rows(strict ? input.nodes : input.nodes ?? [], "nodes").map((n, i) => {
    const node = clean(n, NODE, strict, "node-" + i);
    if (node.kitId === "banner" && node.name === "Штандарт кабалы") node.name = "Штандарт кабала";
    if (!node.layerId) node.layerId = out.layers[0].id;
    if (strict && !layersById.has(node.layerId)) bad("слой объекта");
    return node;
  });
  const ids = unique(out.nodes);
  const groups=new Set(out.nodes.map(n=>n.groupId));
  out.plans=out.plans.filter(p=>groups.has(p.id));
  out.links = rows(strict ? input.links : input.links ?? [], "links").map((l, i) => {
    const link = clean(l, LINK, strict, "link-" + i);
    if (strict && (!ids.has(link.fromId) || !ids.has(link.toId) || link.fromId === link.toId)) {
      bad("концы перехода");
    }
    return link;
  });
  unique(out.links);
  return out;
}

export function normalizeMap(input = {}) {
  return readMap(input, false, "map");
}

export function normalizeMaps(maps = []) {
  const result = rows(maps, "maps").map((m, i) => readMap(m, false, "map-" + i));
  unique(result);
  return result;
}

function checkDestinations(maps, standalone) {
  const destinations = new Map(maps.map(m => [m.id, new Set(m.nodes.map(n => n.id))]));
  for (const map of maps) for (const n of map.nodes) {
    if (!n.targetMapId && !n.targetNodeId) continue;
    if (standalone && n.targetMapId && n.targetMapId !== map.id) continue;
    const ids = destinations.get(n.targetMapId || map.id);
    if (!ids || (n.targetNodeId && !ids.has(n.targetNodeId))) bad("цель перехода между картами");
  }
}

/** Strict file validation. A standalone map may reference its district's other maps. */
export function validateMap(input) {
  const map = readMap(input, true);
  checkDestinations([map], true);
  checkProjectSize(map);
  return map;
}

export function validateMaps(maps = []) {
  const result = rows(maps, "maps").map(m => readMap(m, true));
  unique(result);
  checkDestinations(result, false);
  return result;
}

// Construct a fresh allowlist projection. No scene IDs, private annotations,
// authoring state or reader lists travel with the world setting.
const publicMap = ["id", "name", "description", "width", "depth", "expansive", "districtEntry", "base", "sky", "grid", "ambient", "fog", "hasTraffic", "style","sunAngle","sunPower","sunPulse","sunColor"];
const publicNode = [
  "id", "name", "archetype", "kitId", "modelVariant", "glbFile", "glbScale", "glbYOff", "inverted",
  "x", "y", "z", "tiltX", "tiltZ", "rotationY", "scale", "scaleX", "scaleY", "scaleZ", "tint", "layerId", "subtitle", "lore",
  "targetMapId", "targetNodeId", "showLabel", "damage", "siege", "uprising", "rift"
];
const publicLink = ["id", "fromId", "toId", "type", "label", "oneway", "closed"];
function pick(row, keys) {
  const out = {};
  for (const key of keys) out[key] = row[key];
  return out;
}

export function projectMaps(maps = [], { userId = "", parent } = {}) {
  if (!maps.length) return [];
  const allowed = row => (!row.gmOnly && !row.hidden) || Boolean(userId && row.knownTo.includes(userId));
  const destinations = new Map();
  const result = normalizeMaps(maps).filter(allowed).map(map => {
    const phase=phaseFor(map,parent);
    const layers = map.layers.filter(l => layerActive(l,phase) && !l.gmOnly).map(l => ({ id:l.id, name:l.name, visible:true }));
    const layerIds = new Set(layers.map(l => l.id));
    const nodes = map.nodes.filter(n => layerIds.has(n.layerId) && allowed(n)).map(n => pick(n, publicNode));
    const ids = new Set(nodes.map(n => n.id));
    destinations.set(map.id, ids);
    const links = map.links.filter(l => ids.has(l.fromId) && ids.has(l.toId) && allowed(l)).map(l => pick(l, publicLink));
    if (!layers.length) layers.push({ id:"base", name:"Основа", visible:true });
    return { ...pick(map, publicMap), ...studioProjection(map,layerIds,phase), ...(map.entryView ? {entryView:map.entryView} : {}), ...(map.terrain ? {terrain:map.terrain} : {}), gmOnly:false, layers, nodes, links };
  });
  // Resolve only against the filtered destination graph, including later maps.
  for (const map of result) for (const n of map.nodes) {
    const ids = destinations.get(n.targetMapId || map.id);
    if (!ids || (n.targetNodeId && !ids.has(n.targetNodeId))) {
      n.targetMapId = n.targetNodeId = "";
    }
  }
  return result;
}
