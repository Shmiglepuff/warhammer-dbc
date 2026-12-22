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
import { applyConsequences, isConflict } from "./consequences.mjs";
import { checkProjectSize, validateMaps } from "../workshop/data.mjs";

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
  checkProjectSize(input, true);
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
  let districtBytes = 0;
  for (const n of raw.nodes) {
    checkId(n);
    if (has(n, "districtMaps")) {
      // Sparse JSON may grow substantially as defaults are filled. Stop before
      // allocating all normalized districts at once on a large import.
      districtBytes = checkProjectSize(validateMaps(n.districtMaps), false, districtBytes);
    }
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
  checkProjectSize(result);
  const active = new Set();
  for (const e of result.campaign?.events ?? []) {
    if (!isConflict(e) || !e.active) continue;
    const node = result.nodes.find(n => n.id === e.nodeId);
    if (!node || !canOwn(node) || active.has(node.id) || !has(COMMORRAGH_FACTIONS, e.attackerId) ||
        node.factionId !== e.defenderId || e.attackerId === e.defenderId || e.outcome) {
      throw new Error("Проверьте стороны и место активной осады или восстания.");
    }
    active.add(node.id);
  }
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
      const target = nodes.get(v);
      const damage = Math.ceil(integer(target.damage, 0, 100) / 20);
      const danger = state.danger + integer(l.danger, 0, 5) + integer(target.threatLevel, 1, 5, 3) - 1
        + damage + (l.siege ? 2 : 0) + (l.uprising ? 3 : 0);
      const exposure = state.exposure + integer(l.exposure, 0, 5) + (l.uprising ? 2 : 0);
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
  if (isConflict(e)) {
    resolveConflict(data, eventId, "truce");
    return true;
  }
  finish(data, e);
  return true;
}

function finish(data, e) {
  e.active = false;
  e.endedAt = Date.now();
  e.endedBy = author();
  applyConsequences(data);
}

/** Repair exactly one rupture, without editing the GM's manual closed mark. */
export function repairRift(data, eventId, linkId) {
  const e = data.campaign?.events?.find(v => v.id === eventId && v.active && v.kind === "dysjunction");
  if (!e || !e.linkIds.includes(linkId)) throw new Error("Этот проход уже восстановлен или относится к другому прорыву.");
  e.repairs ??= [];
  e.repairs.push({ author: author(), at: Date.now(), worldTime: globalThis.game?.time?.worldTime ?? 0, linkId });
  e.linkIds = e.linkIds.filter(id => id !== linkId);
  if (!e.linkIds.length) finish(data, e);
  else applyConsequences(data);
  return e;
}

/** Advance a particular active rupture, leaving every other event intact. */
export function advanceDysjunction(data, eventId, count = 1) {
  const e = data.campaign?.events?.find(e => e.id === eventId && e.active && e.kind === "dysjunction");
  if (!e) throw new Error("Активная дисъюнкция не найдена.");
  const hit = new Set(e.linkIds);
  const repaired = new Set(e.repairs?.map(r => r.linkId));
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
    const front = data.links.filter(l => !hit.has(l.id) && !repaired.has(l.id) &&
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
  applyConsequences(data);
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
  if (data.campaign?.events?.some(e => isConflict(e) && e.active && e.nodeId === id)) {
    throw new Error("Сначала завершите действующую осаду или восстание в этом месте.");
  }
  return n;
}

const conflictTitle = e => e.kind === "siege" ? "Осада" : "Восстание";
const outcomeText = {
  attacker: "Победа атакующих",
  defender: "Оборона удержана",
  truce: "Перемирие"
};

function findConflict(data, id) {
  const event = data.campaign?.events?.find(e => e.id === id && e.active && isConflict(e));
  if (!event) throw new Error("Действующая осада или восстание не найдены.");
  return { event, node: data.nodes.find(n => n.id === event.nodeId) };
}

/** Everything is local to the city snapshot. There are no combat, currency or time writes. */
export function startConflict(data, nodeId, { kind = "siege", attackerId, reason = "" } = {}) {
  if (!isConflict({ kind })) throw new Error("Выберите осаду или восстание.");
  const node = controlled(data, nodeId, attackerId);
  if (node.factionId === attackerId) throw new Error("Контролирующая фракция не может выступать против себя.");
  const event = record(data, {
    kind, active: true, nodeId, realm: originRealm(node),
    attackerId, defenderId: node.factionId, beforeFactionId: node.factionId,
    previousClaimant: node.claimantId || "", initialInfluence: integer(node.influence, 0, 100, 100),
    turn: 0, turns: [], progress: 50, outcome: "", resolutionReason: "",
    label: conflictTitle({ kind }) + " · " + node.name, reason: str(reason, 1000)
  });
  node.claimantId = attackerId;
  node.influence = 100 - event.progress;
  return event;
}

export function advanceConflict(data, id, { attack = 10, defense = 0, reason = "" } = {}) {
  const { event, node } = findConflict(data, id);
  if (!node || node.factionId !== event.defenderId) {
    throw new Error("Власть в месте изменилась. Завершите конфликт перемирием.");
  }
  if (![attack, defense].every(x => Number.isInteger(x) && x >= 0 && x <= 100)) {
    throw new Error("Силы сторон должны быть целыми числами от 0 до 100.");
  }
  const delta = attack - defense;
  event.progress = integer(event.progress + delta, 0, 100);
  event.turn++;
  event.turns.push({
    author: author(), at: Date.now(), worldTime: globalThis.game?.time?.worldTime ?? 0,
    turn: event.turn, attack, defense, delta, progress: event.progress, reason: str(reason, 1000)
  });
  if (event.progress === 0 || event.progress === 100) {
    return resolveConflict(data, id, event.progress ? "attacker" : "defender", reason);
  }
  node.influence = 100 - event.progress;
  applyConsequences(data);
  return event;
}

/** A GM may also adjudicate the result directly following an encounter on a scene. */
export function resolveConflict(data, id, outcome, reason = "") {
  if (!has(outcomeText, outcome)) throw new Error("Выберите победившую сторону или перемирие.");
  const { event, node } = findConflict(data, id);
  if (outcome !== "truce" && (!node || node.factionId !== event.defenderId)) {
    throw new Error("Цель конфликта изменилась. Доступно только перемирие.");
  }
  if (outcome === "truce") {
    if (node && node.factionId === event.defenderId) {
      node.influence = event.initialInfluence;
      node.claimantId = event.previousClaimant;
    }
  } else {
    const victory = outcome === "attacker";
    event.progress = victory ? 100 : 0;
    node.factionId = victory ? event.attackerId : event.defenderId;
    node.claimantId = victory ? event.defenderId : "";
    node.influence = 100;
  }
  event.outcome = outcome;
  event.afterFactionId = node?.factionId || event.defenderId;
  event.resolutionReason = str(reason, 1000);
  event.label = str(event.label + " · " + outcomeText[outcome], 320);
  finish(data, event);
  return event;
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
