import {
  COMMORRAGH_STRATA_MAP, COMMORRAGH_FACTIONS, COMMORRAGH_ARCHETYPE_META,
  COMMORRAGH_LINK_TYPES, makeDioramaId, normalizeDioramaData
} from "../webway-diorama-data.mjs";
import { createDioramaRng } from "../webway-diorama-generator.mjs";
import {
  core, str, integer, transports, campaignFields, blockedLinks, projectCampaign, withCampaign,
  ensureRealms, eventRealm
} from "./fields.mjs";
import { sample as makeSample, race as makeRace } from "./scenarios.mjs";

export { core, withCampaign, projectCampaign, isClosed, blockedLinks } from "./fields.mjs";
export { origins, traits, blank, place, route } from "./scenarios.mjs";
export const sample = () => ensureRealms(makeSample());
export const race = () => ensureRealms(makeRace());
export { generateCampaign, addDistrict } from "./quarters.mjs";

const canOwn = n => !["ilmaea_sun", "dysjunction_chasm", "khaines_gate"].includes(n.archetype);
const has = (obj, key) => Object.hasOwn(obj, key);
const originRealm = n => str(n.realm) || core;

/** Accept standalone Atlas saves and native DBC dioramas. Reject a bad file before replacing the GM map. */
export function importCampaign(input) {
  const raw = typeof input === "string" ? JSON.parse(input) : input;
  const legacy = raw?.format === "dbc-atlas-1";
  if ((!legacy && raw?.id !== "commorragh") || !Array.isArray(raw?.nodes) || !Array.isArray(raw?.links)
      || raw.nodes.length > 200 || raw.links.length > 1200 || !str(raw.title)) {
    throw new Error("Нужен проект Комморры до 200 мест и 1200 переходов.");
  }
  if (raw.campaign?.version > 1) throw new Error("Версия кампании новее установленной системы.");
  const nodes = new Map(), ids = new Set();
  function checkId(row) {
    if (typeof row?.id !== "string" || !/^[\w.-]{1,100}$/.test(row.id) || ids.has(row.id)) {
      throw new Error("Повтор или ошибка в идентификаторах.");
    }
    ids.add(row.id);
    for (const key of ["hidden", "oneway", "closed", "inverted", "gmOnly"]) {
      if (has(row, key) && typeof row[key] !== "boolean") throw new Error("Некорректная отметка доступа.");
    }
  }
  for (const n of raw.nodes) {
    checkId(n);
    const origin = n.origin ?? -1;
    if (!has(COMMORRAGH_STRATA_MAP, n.stratum) || !has(COMMORRAGH_ARCHETYPE_META, n.archetype)
      || !has(COMMORRAGH_FACTIONS, n.factionId) || !Number.isInteger(origin) || origin < -1 || origin > 17
      || !str(n.name) || (legacy && !str(n.realm)) || (n.claimantId && !has(COMMORRAGH_FACTIONS, n.claimantId))) {
      throw new Error("Неизвестный тип места, происхождение или фракция.");
    }
    for (const [k, limit] of [["x", 92], ["y", 52], ["z", 92]]) {
      if (!Number.isFinite(n[k]) || Math.abs(n[k]) > limit) throw new Error("Место вне границ диорамы.");
    }
    nodes.set(n.id, originRealm(n));
  }
  for (const l of raw.links) {
    checkId(l);
    if (!nodes.has(l.fromId) || !nodes.has(l.toId) || l.fromId === l.toId || !has(COMMORRAGH_LINK_TYPES, l.type)
      || (l.transport && !transports.includes(l.transport)) || (nodes.get(l.fromId) !== nodes.get(l.toId) && l.type !== "webway")) {
      throw new Error("Проверьте концы перехода, транспорт и границы владений.");
    }
  }
  const spec = legacy ? {
    ...raw, id: "commorragh", skyMood: "commorragh", hasRiver: raw.nodes.some(n => n.origin === 10)
  } : raw;
  const result = normalizeDioramaData(spec, "commorragh");
  return result.campaign ? result : withCampaign(spec, result);
}

/** Weak connectivity is useful for detecting stranded enclaves. Suns are scenery. */
export function components(data, worldTime) {
  const adj = new Map(data.nodes.filter(n => n.archetype !== "ilmaea_sun").map(n => [n.id, []]));
  const blocked = blockedLinks(data, worldTime);
  for (const l of data.links) {
    if (l.closed || blocked.has(l.id) || !adj.has(l.fromId) || !adj.has(l.toId)) continue;
    adj.get(l.fromId).push(l.toId);
    adj.get(l.toId).push(l.fromId);
  }
  const groups = [], seen = new Set();
  for (const id of adj.keys()) {
    if (seen.has(id)) continue;
    const queue = [id];
    seen.add(id);
    for (const k of queue) for (const target of adj.get(k)) {
      if (!seen.has(target)) {
        queue.push(target);
        seen.add(target);
      }
    }
    groups.push(queue);
  }
  return groups;
}

/** Dijkstra with lexicographic cost (selected risk, then hops). Keep the exact parallel edge used. */
export function findPath(data, from, to, { mode = "short", access = "", transport = "foot", player = false, userId = "", worldTime } = {}) {
  const view = player ? projectCampaign(data, { userId, worldTime }) : data;
  const nodes = new Map(view.nodes.map(n => [n.id, n]));
  if (!nodes.has(from) || !nodes.has(to)) return null;
  const blocked = blockedLinks(view, worldTime);
  const permits = new Set((Array.isArray(access) ? access : String(access).split(/[,;\n]/)).map(a => str(a).toLowerCase()));
  const routes = new Map(view.nodes.map(n => [n.id, []]));
  for (const l of view.links) {
    if (l.closed || blocked.has(l.id) || !nodes.has(l.fromId) || !nodes.has(l.toId)) continue;
    if (l.transport && l.transport !== "any" && l.transport !== transport) continue;
    if (str(l.access) && !permits.has(str(l.access).toLowerCase())) continue;
    routes.get(l.fromId).push([l.toId, l]);
    if (!l.oneway) routes.get(l.toId).push([l.fromId, l]);
  }
  const states = new Map([[from, { cost: 0, danger: 0, exposure: 0, steps: 0, fee: 0, bribe: 0 }]]);
  const frontier = new Set([from]);
  const better = (a, b) => !b || a.cost < b.cost || (a.cost === b.cost && a.steps < b.steps);
  while (frontier.size) {
    let u;
    for (const id of frontier) if (better(states.get(id), states.get(u))) u = id;
    frontier.delete(u);
    const state = states.get(u);
    if (u === to) {
      const ids = [], edges = [];
      while (u !== from) {
        ids.push(u);
        edges.push(states.get(u).link);
        u = states.get(u).prev;
      }
      ids.push(from);
      return {
        ids: ids.reverse(), edges: edges.reverse(), cost: state.cost, danger: state.danger, exposure: state.exposure,
        fee: state.fee, bribe: state.bribe, expense: state.fee + state.bribe
      };
    }
    for (const [v, l] of routes.get(u)) {
      const danger = state.danger + integer(l.danger, 0, 5) + integer(nodes.get(v).threatLevel, 1, 5, 3) - 1;
      const exposure = state.exposure + integer(l.exposure, 0, 5);
      const steps = state.steps + 1;
      const fee = state.fee + integer(l.fee, 0, 1_000_000_000);
      const bribe = state.bribe + integer(l.bribe, 0, 1_000_000_000);
      const cost = mode === "safe" ? danger : mode === "stealth" ? exposure : mode === "cheap" ? fee + bribe : steps;
      const next = { cost, steps, danger, exposure, fee, bribe, link: l.id, prev: u };
      if (better(next, states.get(v))) {
        states.set(v, next);
        frontier.add(v);
      }
    }
  }
  return null;
}

function author() {
  return str(globalThis.game?.user?.name) || "Ведущая";
}

function record(data, details) {
  const event = {
    id: makeDioramaId("ev"), realm: "", label: "", active: false, linkIds: [],
    reason: "", author: author(), at: Date.now(), worldTime: globalThis.game?.time?.worldTime ?? 0,
    ...details
  };
  data.campaign ??= campaignFields();
  data.campaign.events ??= [];
  data.campaign.events.push(event);
  ensureRealms(data);
  return event;
}

/** Previous event labels remain historic; active effects follow the durable ID. */
export function renameRealm(data, oldName, newName) {
  const old = str(oldName), name = str(newName);
  if (!name || String(newName).trim().length > 100) throw new Error("Укажите название владения до 100 знаков.");
  if (!data.nodes.some(n => originRealm(n) === old)) throw new Error("Владение не найдено.");
  ensureRealms(data);
  const realm = data.campaign.realms.find(r => r.name === old);
  if (name === old) return realm.id;
  if (data.campaign.realms.some(r => r.id !== realm.id && r.name.toLowerCase() === name.toLowerCase())) {
    throw new Error("Владение с таким названием уже существует.");
  }
  realm.name = name;
  for (const n of data.nodes) if (n.realmId === realm.id) n.realm = name;
  record(data, { kind: "rename", realm: name, realmId: realm.id, label: old + " → " + name });
  return realm.id;
}

/** A seal follows the border even after a new crossing is built. Keep the original snapshot for the log. */
export function sealRealm(data, realm, reason = "") {
  const members = new Set(data.nodes.filter(n => originRealm(n) === realm).map(n => n.id));
  if (!members.size) throw new Error("Владение не найдено.");
  const borders = data.links.filter(l => members.has(l.fromId) !== members.has(l.toId));
  return record(data, {
    kind: "seal", active: true, realm, label: "Печать на границе · " + realm,
    reason: str(reason, 1000), linkIds: borders.map(l => l.id)
  });
}

/** A rupture damages a contiguous corridor. Keep manual and concurrent closures independent. */
export function dysjunction(data, { seed, realm = "", count = 3, reason = "" } = {}) {
  const rng = createDioramaRng(seed || makeDioramaId("storm"));
  const members = new Set(data.nodes.filter(n => !realm || originRealm(n) === realm).map(n => n.id));
  const candidates = data.links.filter(l => members.has(l.fromId) || members.has(l.toId));
  if (!candidates.length) throw new Error("В этой области нет переходов для дисъюнкции.");
  const linkIds = [], affected = new Set();
  const limit = integer(count, 1, candidates.length, 1);
  while (linkIds.length < limit) {
    const near = candidates.filter(l => affected.has(l.fromId) || affected.has(l.toId));
    const pool = near.length ? near : candidates;
    const l = pool[Math.floor(rng() * pool.length)];
    candidates.splice(candidates.indexOf(l), 1);
    linkIds.push(l.id);
    affected.add(l.fromId);
    affected.add(l.toId);
  }
  return record(data, {
    kind: "dysjunction", realm, active: true, label: "Дисъюнкция · " + (realm || "весь город"),
    reason: str(reason, 1000), linkIds
  });
}

export function endEvent(data, eventId) {
  const e = data.campaign?.events?.find(e => e.id === eventId && e.active);
  if (!e) return false;
  e.active = false;
  e.endedAt = Date.now();
  e.endedBy = author();
  return true;
}

/** Advance a particular active rupture, leaving every other event intact. */
export function advanceDysjunction(data, eventId, count = 1) {
  const e = data.campaign?.events?.find(e => e.id === eventId && e.active && e.kind === "dysjunction");
  if (!e) throw new Error("Активная дисъюнкция не найдена.");
  const hit = new Set(e.linkIds);
  const affected = new Set();
  for (const l of data.links) if (hit.has(l.id)) {
    affected.add(l.fromId);
    affected.add(l.toId);
  }
  const realm = eventRealm(data, e);
  const local = new Set(data.nodes.filter(n => !realm || originRealm(n) === realm).map(n => n.id));
  const rng = createDioramaRng(e.id + "/" + hit.size);
  const linkIds = [];
  for (let i = 0; i < integer(count, 1, data.links.length, 1); i++) {
    const front = data.links.filter(l => !hit.has(l.id) &&
      ((local.has(l.fromId) && affected.has(l.fromId)) || (local.has(l.toId) && affected.has(l.toId))));
    if (!front.length) break;
    const open = front.filter(l => !l.closed);
    const pool = open.length ? open : front;
    const l = pool[Math.floor(rng() * pool.length)];
    affected.add(l.fromId);
    affected.add(l.toId);
    hit.add(l.id);
    linkIds.push(l.id);
  }
  if (!linkIds.length) throw new Error("На границе разлома не осталось переходов.");
  e.linkIds.push(...linkIds);
  e.advances ??= [];
  e.advances.push({ author: author(), at: Date.now(), worldTime: globalThis.game?.time?.worldTime ?? 0, linkIds });
  return e;
}

export function influenceTable(data, realm = "") {
  const rows = new Map();
  function faction(factionId) {
    if (!rows.has(factionId)) rows.set(factionId, { factionId, score: 0, held: 0, contested: 0 });
    return rows.get(factionId);
  }
  for (const n of data.nodes) {
    if (!canOwn(n) || (realm && originRealm(n) !== realm)) continue;
    const row = faction(n.factionId), control = integer(n.influence, 0, 100, 100);
    row.held++;
    row.score += control;
    if (n.claimantId && n.claimantId !== n.factionId) {
      row.contested++;
      const rival = faction(n.claimantId);
      rival.contested++;
      rival.score += 100 - control;
    }
  }
  return [...rows.values()].sort((a, b) => b.score - a.score || b.held - a.held || a.factionId.localeCompare(b.factionId));
}

function controlled(data, id, factionId) {
  const n = data.nodes.find(n => n.id === id);
  if (!n || !has(COMMORRAGH_FACTIONS, factionId)) throw new Error("Проверьте место и фракцию.");
  if (!canOwn(n)) throw new Error("Эта локация не участвует в борьбе за власть.");
  return n;
}

function politics(data, n, beforeFactionId, reason) {
  const changed = beforeFactionId !== n.factionId;
  const name = COMMORRAGH_FACTIONS[n.factionId].name;
  return record(data, {
    kind: changed ? "control" : "influence", realm: originRealm(n),
    label: n.name + " · " + name + (changed ? " получает власть" : " удерживает " + n.influence + "%"),
    nodeId: n.id, reason: str(reason, 1000), beforeFactionId, afterFactionId: n.factionId
  });
}

export function changeController(data, nodeId, newFactionId, reason = "") {
  const n = controlled(data, nodeId, newFactionId);
  const before = n.factionId;
  n.factionId = newFactionId;
  if (before !== newFactionId) {
    n.claimantId = before;
    n.influence = 100;
  }
  return politics(data, n, before, reason);
}

export function shiftInfluence(data, nodeId, claimantId, amount = 10, reason = "") {
  const n = controlled(data, nodeId, claimantId);
  if (n.factionId === claimantId) throw new Error("Претендент уже контролирует место.");
  const control = integer(n.influence, 0, 100, 100) - integer(amount, -100, 100, 10);
  if (control <= 0) return changeController(data, nodeId, claimantId, reason);
  n.claimantId = claimantId;
  n.influence = Math.min(100, control);
  return politics(data, n, n.factionId, reason);
}
