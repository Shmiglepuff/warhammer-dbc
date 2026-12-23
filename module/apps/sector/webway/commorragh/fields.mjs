// This leaf module is shared by the DBC normalizer and the campaign engine.
// Never import the diorama catalogue here: it owns the normalization entry point.
import { commorraghVariant } from "../diorama/commorragh-assets.mjs";
import { normalizeMaps, projectMaps } from "../workshop/data.mjs";
import { applyConsequences, effectFields, isConflict } from "./consequences.mjs";
export const core = "Сердце города";
export const transports = Object.freeze(["any", "foot", "air", "ship"]);
export const str = (v, max = 100) => String(v ?? "").trim().slice(0, max);
export const integer = (n, lo, hi, fallback = lo) => Number.isFinite(Number(n))
  ? Math.min(hi, Math.max(lo, Math.round(Number(n)))) : fallback;

function ids(values) {
  return Array.isArray(values) ? [...new Set(values.map(id => str(id)).filter(Boolean))] : [];
}

function interiors(rows) {
  if (!Array.isArray(rows)) return [];
  const slots = rows.filter(r => r && typeof r === "object").slice(0, 12);
  const taken = new Set(), reserved = new Set(slots.map(r => str(r.id)));
  return slots.map((row, i) => {
    let id = str(row.id), serial = i + 1;
    if (!id || taken.has(id)) {
      do id = "room-" + serial++;
      while (reserved.has(id) || taken.has(id));
    }
    taken.add(id);
    return {
      id, name: str(row.name), sceneId: str(row.sceneId),
      arrivalX: integer(row.arrivalX, 0, 1000000), arrivalY: integer(row.arrivalY, 0, 1000000)
    };
  });
}

export function nodeFields(node = {}) {
  const claimantId = str(node.claimantId);
  const variant = node.modelVariant && commorraghVariant(node);
  return {
    realm: str(node.realm) || core,
    realmId: str(node.realmId),
    arrivalX: integer(node.arrivalX, 0, 1000000),
    arrivalY: integer(node.arrivalY, 0, 1000000),
    origin: integer(node.origin, -1, 17),
    notes: str(node.notes, 8000),
    claimantId: claimantId === node.factionId ? "" : claimantId,
    influence: integer(node.influence, 0, 100, 100),
    garrison: str(node.garrison, 200),
    sceneId: str(node.sceneId),
    interiors: interiors(node.interiors),
    districtMaps: normalizeMaps(node.districtMaps),
    webwayId: str(node.webwayId),
    systemId: str(node.systemId),
    ...(variant ? { modelVariant: variant } : {}),
    ...effectFields(node, true),
    knownTo: ids(node.knownTo)
  };
}

export function linkFields(link = {}) {
  return {
    hidden: Boolean(link.hidden),
    oneway: Boolean(link.oneway),
    closed: Boolean(link.closed),
    access: str(link.access),
    transport: transports.includes(link.transport) ? link.transport : "any",
    danger: integer(link.danger, 0, 5),
    exposure: integer(link.exposure, 0, 5),
    fee: integer(link.fee, 0, 1_000_000_000),
    bribe: integer(link.bribe, 0, 1_000_000_000),
    expiresAt: integer(link.expiresAt, 0, Number.MAX_SAFE_INTEGER),
    ...effectFields(link),
    knownTo: ids(link.knownTo)
  };
}

function stamp(row) {
  return {
    author: str(row.author), at: integer(row.at, 0, Number.MAX_SAFE_INTEGER),
    worldTime: Number(row.worldTime) || 0
  };
}

function conflictFields(event) {
  const turns = Array.isArray(event.turns) ? event.turns.filter(Boolean).map((step, index) => ({
    ...stamp(step),
    turn: index + 1,
    attack: integer(step.attack, 0, 100),
    defense: integer(step.defense, 0, 100),
    delta: integer(step.delta, -100, 100, 0),
    progress: integer(step.progress, 0, 100, 50),
    reason: str(step.reason, 1000)
  })) : [];
  return {
    attackerId: str(event.attackerId), defenderId: str(event.defenderId),
    previousClaimant: str(event.previousClaimant),
    initialInfluence: integer(event.initialInfluence, 0, 100, 100),
    progress: integer(event.progress, 0, 100, 50), turn: turns.length, turns,
    outcome: ["attacker", "defender", "truce"].includes(event.outcome) ? event.outcome : "",
    resolutionReason: str(event.resolutionReason, 1000)
  };
}

function eventFields(event) {
  return {
    id: str(event.id),
    kind: str(event.kind),
    realm: str(event.realm),
    realmId: str(event.realmId),
    label: str(event.label, 320),
    reason: str(event.reason, 1000),
    active: Boolean(event.active),
    linkIds: ids(event.linkIds),
    at: integer(event.at, 0, Number.MAX_SAFE_INTEGER),
    author: str(event.author),
    worldTime: Number(event.worldTime) || 0,
    ...(isConflict(event) ? conflictFields(event) : {}),
    ...(Array.isArray(event.repairs) ? { repairs: event.repairs.filter(Boolean).map(step => ({
      ...stamp(step), linkId: str(step.linkId)
    })) } : {}),
    ...(event.beforeFactionId ? { beforeFactionId: str(event.beforeFactionId) } : {}),
    ...(event.afterFactionId ? { afterFactionId: str(event.afterFactionId) } : {}),
    ...(event.endedBy ? { endedBy: str(event.endedBy) } : {}),
    ...(Array.isArray(event.advances) ? { advances: event.advances.filter(Boolean).map(step => ({
      author: str(step.author), at: integer(step.at, 0, Number.MAX_SAFE_INTEGER),
      worldTime: Number(step.worldTime) || 0, linkIds: ids(step.linkIds)
    })) } : {}),
    ...(event.endedAt ? { endedAt: integer(event.endedAt, 0, Number.MAX_SAFE_INTEGER) } : {}),
    ...(event.nodeId ? { nodeId: str(event.nodeId) } : {})
  };
}

export function campaignFields(campaign = {}) {
  return {
    version: 1,
    seed: str(campaign?.seed),
    ref: str(campaign?.ref, 64),
    rev: str(campaign?.rev, 64),
    realms: Array.isArray(campaign?.realms) ? campaign.realms.map(r => ({ id: str(r?.id), name: str(r?.name) })) : [],
    events: Array.isArray(campaign?.events)
      ? campaign.events.filter(e => e?.id && e.kind).map(eventFields)
      : []
  };
}

// Name-only maps predate the realm catalogue. Allocation is deterministic, so
// reopening an untouched old city does not mark its journal dirty on each load.
export function ensureRealms(data) {
  const campaign = data.campaign ??= campaignFields();
  const byName = new Map(), byKey = new Map();
  let serial = 1;
  function register(name, preferred) {
    if (byName.has(name)) return byName.get(name);
    let id = str(preferred);
    if (!id || byKey.has(id)) {
      do id = "realm-" + (serial++).toString(36);
      while (byKey.has(id));
    }
    const row = { id, name };
    byName.set(name, row);
    byKey.set(id, row);
    return row;
  }
  for (const r of campaign.realms ?? []) if (r?.name) register(r.name, r.id);
  for (const node of data.nodes) {
    // Editing a single node's name-based membership remains a transfer, not
    // a rename of all the other nodes that belong to its previous realm.
    node.realm = str(node.realm) || core;
    node.realmId = register(node.realm, node.realmId).id;
  }
  for (const event of campaign.events ?? []) {
    event.realmId = event.realm ? (byKey.get(event.realmId) ?? register(event.realm, event.realmId)).id : "";
  }
  campaign.realms = [...byName.values()];
  return applyConsequences(data);
}

export function eventRealm(data, event) {
  return data.campaign?.realms?.find(r => r.id === event.realmId)?.name ?? event.realm;
}

// The native normalizer may skip individual records. Never attach extra fields by
// array offset: doing that can move GM notes or visibility flags to another place.
function byId(values) {
  const map = new Map();
  if (Array.isArray(values)) for (const value of values) {
    const id = String(value?.id ?? "").trim();
    if (id && !map.has(id)) map.set(id, value);
  }
  return map;
}

export function withCampaign(raw, normalized) {
  if (normalized.id !== "commorragh" && !raw?.campaign) return normalized;
  const nodes = byId(raw?.nodes), links = byId(raw?.links);
  normalized.campaign = campaignFields(raw?.campaign);
  for (const n of normalized.nodes) Object.assign(n, nodeFields(nodes.get(n.id)));
  const realms = new Map(normalized.nodes.map(n => [n.id, n.realm]));
  for (const l of normalized.links) {
    Object.assign(l, linkFields(links.get(l.id)));
    // A placed landmark may have changed realms since this bridge was built.
    if (realms.get(l.fromId) !== realms.get(l.toId)) l.type = "webway";
  }
  return ensureRealms(normalized);
}

export function blockedLinks(data, worldTime = globalThis.game?.time?.worldTime ?? 0) {
  const blocked = new Set(), seals = new Set();
  const blockaded = new Set(data.nodes.filter(n => n.siege && n.conflictProgress >= 75).map(n => n.id));
  for (const l of data.links) {
    if (l.expiresAt > 0 && l.expiresAt <= worldTime) blocked.add(l.id);
    if (l.rift || (l.type !== "webway" && (blockaded.has(l.fromId) || blockaded.has(l.toId)))) blocked.add(l.id);
  }
  for (const event of data.campaign?.events ?? []) {
    if (!event.active) continue;
    if (event.kind === "seal") seals.add(eventRealm(data, event));
    else if (event.kind === "dysjunction") for (const id of event.linkIds) blocked.add(id);
  }
  if (seals.size) {
    const realms = new Map(data.nodes.map(n => [n.id, n.realm || core]));
    for (const l of data.links) {
      const a = realms.get(l.fromId), b = realms.get(l.toId);
      if (a !== b && (seals.has(a) || seals.has(b))) blocked.add(l.id);
    }
  }
  return blocked;
}

export function isClosed(data, link, worldTime) {
  return Boolean(link.closed) || blockedLinks(data, worldTime).has(link.id);
}

const PUBLIC_NODE = [
  "id", "name", "archetype", "subtitle", "factionId", "stratum", "x", "y", "z",
  "rotationY", "scale", "inverted", "threatLevel", "ruler", "lore",
  "glbFile", "glbScale", "glbYOff", "realm", "influence", "claimantId", "garrison"
];
const PUBLIC_LINK = [
  "id", "fromId", "toId", "type", "label", "oneway", "access", "transport", "danger", "exposure",
  "fee", "bribe", "expiresAt"
];
const PUBLIC_CITY = ["id", "title", "subtitle", "hasRiver", "hasTraffic", "skyMood"];
function pick(source, keys) {
  const values = {};
  for (const key of keys) if (Object.hasOwn(source, key)) values[key] = source[key];
  return values;
}

/** Player projection. Allocate new records and compute availability before dropping the GM journal. */
export function projectCampaign(data, { userId = "", worldTime } = {}) {
  if (!data) return null;
  const known = row => Boolean(userId && Array.isArray(row.knownTo) && row.knownTo.includes(userId));
  const blocked = blockedLinks(data, worldTime);
  const nodes = (data.nodes ?? []).filter(n => !n.gmOnly || known(n))
    .map(n => {
      const variant = commorraghVariant(n);
      return {
        ...pick(n, PUBLIC_NODE), ...effectFields(n, true), gmOnly: false,
        ...(variant ? { modelVariant: variant } : {}),
        districtMaps: projectMaps(n.districtMaps, { userId, parent:n })
      };
    });
  const shown = new Set(nodes.map(n => n.id));
  const links = (data.links ?? [])
    .filter(l => shown.has(l.fromId) && shown.has(l.toId) && (!l.hidden || known(l)))
    .map(l => ({ ...pick(l, PUBLIC_LINK), ...effectFields(l), closed: Boolean(l.closed || blocked.has(l.id)) }));
  return applyConsequences({ ...pick(data, PUBLIC_CITY), nodes, links }, data.campaign?.events);
}
