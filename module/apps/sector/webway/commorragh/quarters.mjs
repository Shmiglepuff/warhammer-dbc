import {
  COMMORRAGH_ARCHETYPE_META, COMMORRAGH_FACTIONS
} from "../webway-diorama-data.mjs";
import { createDioramaRng } from "../webway-diorama-generator.mjs";
import { core, integer, str, ensureRealms } from "./fields.mjs";
import { blank, origins, place, route } from "./scenarios.mjs";

const sites = [
  ["kabal_spire", "Игла"], ["archon_bastion", "Бастион"], ["grand_crucibael", "Арена"],
  ["inverted_spire", "Подвесные покои"], ["incubus_shrine", "Храм"], ["slave_promenade", "Рынок"],
  ["vertinex_hangar", "Ангар"], ["coven_glass_spire", "Лаборатория"], ["scourge_aerie", "Насест"],
  ["bone_pits", "Усыпальница"], ["anatomical_opera", "Опера"], ["obsidian_starport", "Причал"],
  ["skyboard_coliseum", "Стремнина"], ["iconoclast_mound", "Курган"], ["flesh_tower", "Питомник"]
];
const epithets = [
  "Немых", "Рваной Клятвы", "Мёртвого Света", "Праховых Вдов", "Белых Шрамов",
  "Багрового Долга", "Бездонной Залы", "Слепого Стража", "Забытых Имен", "Лунной Кости"
];
const satelliteOrigins = [6, 9, 11, 17];
const choose = (rng, pool) => pool[Math.floor(rng() * pool.length)];
const snap = n => Math.round(n * 10) / 10;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const radius = n => (COMMORRAGH_ARCHETYPE_META[n.archetype]?.footprint || 5) * (n.scale || 1);
const terrain = n => ["ilmaea_sun", "khaines_gate", "dysjunction_chasm"].includes(n.archetype);
const houses = ["black_heart", "flayed_skull", "obsidian_rose", "poisoned_tongue", "iron_thorn", "reaving_tempest"];

// Score only candidates for the new node. Existing hand-placed locations never move.
function position(rng, node, nearby, prior) {
  const size = radius(node);
  let best, highest = -Infinity;
  for (let i = 0; i < 80; i++) {
    const theta = rng() * Math.PI * 2, r = 17 + rng() * 18;
    const local = i < 48 && nearby;
    const x = snap(local ? nearby.x + r * Math.cos(theta) : rng() * 164 - 82);
    const z = snap(local ? nearby.z + r * Math.sin(theta) : rng() * 164 - 82);
    if (Math.abs(x) > 85 || Math.abs(z) > 85) continue;
    const spot = { x, z };
    let gap = Infinity;
    for (const n of prior) gap = Math.min(gap, distance(spot, n) - radius(n) - size);
    // Favour well-spaced inner streets until the district becomes crowded.
    const score = Math.min(gap, 15) - (nearby ? distance(spot, nearby) * .075 : Math.hypot(x, z) * .1);
    if (score > highest) {
      best = spot;
      highest = score;
    }
  }
  return best;
}

function attach(rng, a, b, nextId, extras = {}) {
  const type = (a.realm || core) !== b.realm ? "webway" : choose(rng, ["chainbridge", "skybridge", "raid_route"]);
  return {
    ...route(a.id, b.id, type, nextId("ql")),
    danger: Math.floor(rng() * 5), exposure: Math.floor(rng() * 5),
    hidden: Boolean(a.gmOnly || b.gmOnly), ...extras
  };
}

export function addDistrict(data, { seed, count = 5, origin = -1, realm, anchorId, factionId } = {}) {
  const total = integer(count, 1, 200, 5);
  if (total + data.nodes.length > 200) throw new Error("В атласе помещается до 200 мест.");
  const rng = createDioramaRng([seed || data.campaign?.seed || "Квартал", data.nodes.length, anchorId || ""].join("/"));
  const used = new Set([...data.nodes, ...data.links].map(v => v.id));
  const names = new Set(data.nodes.map(n => n.name));
  const nextId = prefix => {
    let id;
    do id = prefix + "_" + Math.floor(rng() * 0x7fffffff).toString(36);
    while (used.has(id));
    used.add(id);
    return id;
  };
  const existing = data.nodes.filter(n => !terrain(n) && !n.gmOnly);
  const anchor = data.nodes.find(n => n.id === anchorId) || existing.find(n => n.realm === realm) || existing[0];
  const home = integer(origin, -1, 17);
  let district = str(realm) || (satelliteOrigins.includes(home) ? origins[home] : anchor?.realm || core);
  const nodes = [], links = [];
  for (let i = 0; i < total; i++) {
    const n = place(home, 0, 0, district, nextId("qn"));
    const base = nodes.length ? choose(rng, nodes) : anchor;
    n.realm = district;
    n.threatLevel = 1 + Math.floor(rng() * 5);
    n.rotationY = Math.round(rng() * 628) / 100;
    n.scale = Math.round(80 + rng() * 37) / 100;
    if (i || home === -1) {
      const [archetype, name] = choose(rng, sites);
      n.name = name + " " + choose(rng, epithets);
      n.archetype = archetype;
      n.inverted = archetype === "inverted_spire";
      n.y = snap(n.y + rng() * 8 - 4);
    }
    const original = n.name;
    for (let index = 2; names.has(n.name); index++) n.name = original + " · " + index;
    names.add(n.name);
    if (Object.hasOwn(COMMORRAGH_FACTIONS, factionId)) n.factionId = factionId;
    if (!terrain(n) && rng() < .4) {
      n.claimantId = choose(rng, houses.filter(f => f !== n.factionId));
      n.influence = 30 + Math.floor(rng() * 60);
    }
    Object.assign(n, position(rng, n, base, [...data.nodes, ...nodes]));
    if (base) links.push(attach(rng, base, n, nextId, home === 0 && !i ? { closed: true } : {}));
    if (i >= 2 && (i === total - 1 || rng() < .3)) {
      const detour = nodes.filter(v => v !== base).sort((a, b) => distance(a, n) - distance(b, n))[0];
      links.push(attach(rng, detour, n, nextId, { oneway: rng() < .5 }));
    }
    nodes.push(n);
  }
  if (data.links.length + links.length > 1200) throw new Error("В атласе помещается до 1200 переходов.");
  data.nodes.push(...nodes);
  data.links.push(...links);
  ensureRealms(data);
  if (home === 10) data.hasRiver = true;
  return nodes;
}

export function generateCampaign({ seed = "Ильмеа", count = 12, title } = {}) {
  const p = blank(title || "Город под чёрным солнцем");
  p.campaign.seed = str(seed) || "Ильмеа";
  const rng = createDioramaRng(p.campaign.seed);
  const satellites = [...satelliteOrigins];
  let remaining = integer(count, 1, 200, 12);
  const central = addDistrict(p, { count: Math.min(remaining, 4), origin: 8, realm: core });
  remaining -= central.length;
  for (let district = 0; remaining; ++district) {
    const origin = satellites.length && district % 2 === 0
      ? satellites.splice(Math.floor(rng() * satellites.length), 1)[0]
      : choose(rng, [1, 2, 3, 4, 5, 7, 10, 12, 13, 14, 15, 16]);
    const size = Math.min(remaining, 3 + Math.floor(rng() * 4));
    const anchorId = choose(rng, central).id;
    const group = addDistrict(p, { origin, count: size, anchorId });
    if (group[0].realm === core) central.push(...group);
    if (group.length > 1) {
      const detour = choose(rng, central.filter(n => n.id !== anchorId && !group.includes(n)));
      if (detour) {
        const last = group.at(-1);
        p.links.push({
          ...route(last.id, detour.id, last.realm === core ? "skybridge" : "webway", "return_" + last.id),
          oneway: true, hidden: rng() < .5, danger: 2, exposure: 1
        });
      }
    }
    remaining -= size;
  }
  return p;
}
