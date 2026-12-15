// module/apps/relations/sanitize.mjs
// Константы, подбор портретов, санитайзеры и глубокое клонирование реестра связей.

import {
  RELATION_KIND_MAP,
  PERSONAL_RELATION_KIND_MAP,
  NPC_STATUS_MAP,
  FACTION_TYPE_MAP,
  FACTION_ID_PREFIX,
  ALIAS_ID_PREFIX,
  DEFAULT_FACTION_IMG,
  isFactionNodeId,
  isAliasNodeId,
  normalizeLinkVisibility,
  clampAffinity,
  trustToAffinity,
  affinityToTrust
} from "../../constants/relations.mjs";
import { isPlainObject } from "../../helpers/socket-auth.mjs";
import { sanitizeEdgeBends } from "./layout.mjs";
import { sanitizeDrawing, MAX_DRAWINGS } from "./drawings.mjs";

export const NS = "warhammer-dbc";
export const RELATIONS_SETTING = "relationsRegistry";
export const MAX_RELATIONS_LINKS = 400;
export const MAX_KNOWN_NPCS = 300;
export const MAX_FACTIONS = 120;
export const MAX_ALIASES = 200;

export const VALID_SCOPES = new Set(["none", "all", "selected"]);
export const PROTO_KEYS = new Set(["__proto__", "constructor", "prototype"]);
export const DEFAULT_ACTOR_IMG = "icons/svg/mystery-man.svg";

const STOCK_IMG_RE = /(?:^|\/)(?:icons\/svg\/|mystery-man|steve\.svg)/i;

export function emptyRelationsRegistry() {
  return {
    knownNpcs: {},
    factions: {},
    aliases: {},
    links: [],
    layout: {},
    hiddenNodes: [],
    removedNodes: [],
    drawings: []
  };
}

export function _safeStr(v, maxLen = 160, fallback = "") {
  if (typeof v !== "string") return fallback;
  return v.trim().slice(0, maxLen);
}

export function _safeText(v, maxLen = 1200, fallback = "") {
  if (typeof v !== "string") return fallback;
  return v.slice(0, maxLen);
}

export function _safeId(v) {
  const s = typeof v === "string" ? v.trim().slice(0, 48) : "";
  return /^[a-zA-Z0-9_-]{1,48}$/.test(s) ? s : "";
}

export function _genId(prefix = "rel") {
  const rnd = globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10);
  return `${prefix}_${rnd}`;
}

export function _clampTrust(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-3, Math.min(3, Math.round(n)));
}

export function _clampCoord(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-4000, Math.min(4000, Math.round(n)));
}

function _isCustomImg(src) {
  const s = typeof src === "string" ? src.trim() : "";
  return Boolean(s && !STOCK_IMG_RE.test(s));
}

function _sceneTokenImgForActor(actor) {
  if (!actor?.id) return "";
  try {
    const activeTok = actor.getActiveTokens?.()?.[0];
    const src1 = activeTok?.document?.ring?.subject?.texture || activeTok?.document?.texture?.src || activeTok?.texture?.src || "";
    if (_isCustomImg(src1)) return src1.trim();
  } catch { /* ignore */ }
  try {
    const placeables = globalThis.canvas?.tokens?.placeables ?? [];
    for (const p of placeables) {
      const doc = p?.document || p;
      if (doc?.actorId !== actor.id) continue;
      const src = doc?.ring?.subject?.texture || doc?.texture?.src || "";
      if (_isCustomImg(src)) return src.trim();
    }
  } catch { /* ignore */ }
  try {
    const sc = globalThis.game?.scenes?.viewed || globalThis.game?.scenes?.active || globalThis.canvas?.scene;
    const toks = sc?.tokens?.contents ?? sc?.tokens ?? [];
    for (const t of toks) {
      if (t?.actorId !== actor.id) continue;
      const src = t?.ring?.subject?.texture || t?.texture?.src || "";
      if (_isCustomImg(src)) return src.trim();
    }
  } catch { /* ignore */ }
  return "";
}

/**
 * Надёжно подбирает портрет персонажа/НПС:
 * приоритет: кастомный портрет актёра → субъект Dynamic Ring → текстура prototypeToken → токен на сцене → сохранённый снимок → дефолт.
 */
export function resolveActorPortrait(actor, fallbackImg = "") {
  const candidates = [
    actor?.img,
    actor?.prototypeToken?.ring?.subject?.texture,
    actor?.prototypeToken?.texture?.src,
    _sceneTokenImgForActor(actor),
    fallbackImg
  ];
  for (const c of candidates) {
    if (_isCustomImg(c)) return _safeStr(c, 1024, DEFAULT_ACTOR_IMG);
  }
  for (const c of candidates) {
    const s = _safeStr(c, 1024, "");
    if (s) return s;
  }
  return DEFAULT_ACTOR_IMG;
}

export function _actorImg(actor, fallbackImg = "") {
  return resolveActorPortrait(actor, fallbackImg);
}

export function _isPartyActor(actor) {
  if (!actor) return false;
  if (actor.hasPlayerOwner) return true;
  const ow = actor.ownership || {};
  const users = globalThis.game?.users;
  if (users) {
    for (const u of (users.contents ?? users)) {
      if (!u || u.isGM) continue;
      if ((ow[u.id] ?? 0) >= 3) return true;
    }
  }
  return false;
}

/** Возвращает ID базового актёра для узла (разворачивая токен-копии dup_*; для фракций — пусто). */
export function baseActorIdOf(nodeId, registry = null) {
  if (!nodeId || typeof nodeId !== "string" || isFactionNodeId(nodeId)) return "";
  if (isAliasNodeId(nodeId)) {
    return _safeId(registry?.aliases?.[nodeId]?.actorId) || "";
  }
  return _safeId(nodeId);
}

/** Нормализует запись «Знакомый НПС» (публичный снимок без статблока). */
export function sanitizeKnownNpc(raw, { actor = null, existing = null } = {}) {
  if (!isPlainObject(raw) && !actor) return null;
  const src = isPlainObject(raw) ? raw : {};
  const actorId = _safeId(src.actorId || actor?.id || existing?.actorId);
  if (!actorId) return null;
  const scopeRaw = src.scope ?? existing?.scope ?? "none";
  const scope = VALID_SCOPES.has(scopeRaw) ? scopeRaw : "none";
  const allowedRaw = Array.isArray(src.allowedActorIds)
    ? src.allowedActorIds
    : (Array.isArray(existing?.allowedActorIds) ? existing.allowedActorIds : []);
  const allowedActorIds = [...new Set(allowedRaw.map(_safeId).filter(Boolean))].slice(0, 60);
  const statusRaw = src.status ?? existing?.status ?? "alive";
  const status = NPC_STATUS_MAP[statusRaw] ? statusRaw : "alive";
  const name = _safeStr(
    ("name" in src && src.name) ? src.name : (actor?.name || existing?.name || "Неизвестный"),
    120,
    "Неизвестный"
  );
  const srcImg = ("img" in src && typeof src.img === "string") ? src.img.trim() : "";
  const explicitOverride = Boolean(srcImg && srcImg !== existing?.img && _isCustomImg(srcImg));
  const img = explicitOverride
    ? _safeStr(srcImg, 1024, DEFAULT_ACTOR_IMG)
    : resolveActorPortrait(actor, existing?.img || srcImg);

  return {
    actorId,
    name,
    img,
    role: "role" in src ? _safeStr(src.role, 120, "") : _safeStr(existing?.role ?? actor?.system?.archetype ?? "", 120, ""),
    faction: "faction" in src ? _safeStr(src.faction, 120, "") : _safeStr(existing?.faction ?? actor?.system?.lineageOrigin ?? "", 120, ""),
    status,
    publicNote: "publicNote" in src ? _safeText(src.publicNote, 1200, "") : _safeText(existing?.publicNote || "", 1200, ""),
    scope,
    allowedActorIds,
    updatedAt: Number(src.updatedAt) || Date.now()
  };
}

/** Нормализует запись фракции (отдельный узел в Паутине Связей без создания актёра). */
export function sanitizeFaction(raw, { existing = null, requester = null } = {}) {
  if (!isPlainObject(raw)) return null;
  const isGM = Boolean(requester ? requester.isGM : globalThis.game?.user?.isGM);
  let id = _safeId(raw.id || existing?.id);
  if (!id) id = _genId("fac");
  if (!id.startsWith(FACTION_ID_PREFIX)) id = `${FACTION_ID_PREFIX}${id}`.slice(0, 48);

  const name = _safeStr(
    ("name" in raw && raw.name) ? raw.name : (existing?.name || "Новая фракция"),
    120,
    "Новая фракция"
  );
  const imgRaw = ("img" in raw && typeof raw.img === "string" && raw.img.trim())
    ? raw.img.trim()
    : (existing?.img || DEFAULT_FACTION_IMG);
  const img = _safeStr(imgRaw, 1024, DEFAULT_FACTION_IMG);
  const typeRaw = raw.type ?? existing?.type ?? "other";
  const type = FACTION_TYPE_MAP[typeRaw] ? typeRaw : "other";
  const scopeRaw = raw.scope ?? existing?.scope ?? "all";
  const scope = VALID_SCOPES.has(scopeRaw) ? scopeRaw : "all";
  const allowedRaw = Array.isArray(raw.allowedActorIds)
    ? raw.allowedActorIds
    : (Array.isArray(existing?.allowedActorIds) ? existing.allowedActorIds : []);
  const allowedActorIds = [...new Set(allowedRaw.map(_safeId).filter(Boolean))].slice(0, 60);

  const partyStanding = "partyStanding" in raw
    ? clampAffinity(raw.partyStanding)
    : clampAffinity(existing?.partyStanding ?? 0);

  const standingByActor = {};
  const rawStandings = isPlainObject(raw.standingByActor) ? raw.standingByActor : (existing?.standingByActor || {});
  for (const [k, v] of Object.entries(rawStandings)) {
    if (PROTO_KEYS.has(k)) continue;
    const aid = _safeId(k);
    if (!aid) continue;
    const n = Number(v);
    if (!Number.isFinite(n)) continue;
    standingByActor[aid] = clampAffinity(n);
  }

  const playerAttitudes = {};
  const rawAtt = isPlainObject(raw.playerAttitudes) ? raw.playerAttitudes : (existing?.playerAttitudes || {});
  for (const [k, v] of Object.entries(rawAtt)) {
    if (PROTO_KEYS.has(k) || !isPlainObject(v)) continue;
    const aid = _safeId(k);
    if (!aid) continue;
    const pkRaw = v.personalKind ?? "colleague";
    const personalKind = PERSONAL_RELATION_KIND_MAP[pkRaw] ? pkRaw : "colleague";
    playerAttitudes[aid] = {
      affinity: clampAffinity(v.affinity ?? 0),
      personalKind,
      note: _safeText(v.note || "", 600, ""),
      updatedBy: _safeStr(v.updatedBy || "", 64, ""),
      updatedAt: Number(v.updatedAt) || Date.now()
    };
  }

  return {
    id,
    name,
    img,
    type,
    summary: "summary" in raw ? _safeText(raw.summary, 1200, "") : _safeText(existing?.summary || "", 1200, ""),
    gmNote: isGM
      ? ("gmNote" in raw ? _safeText(raw.gmNote, 1200, "") : _safeText(existing?.gmNote || "", 1200, ""))
      : _safeText(existing?.gmNote || "", 1200, ""),
    scope,
    allowedActorIds,
    partyStanding,
    standingByActor,
    playerAttitudes,
    updatedAt: Number(raw.updatedAt) || Date.now()
  };
}

/** Нормализует запись токен-копии (дубликата существующего персонажа на полотне связей). */
export function sanitizeAlias(raw, { existing = null, requester = null } = {}) {
  if (!isPlainObject(raw)) return null;
  const isGM = Boolean(requester ? requester.isGM : globalThis.game?.user?.isGM);
  let id = _safeId(raw.id || existing?.id);
  if (!id) id = _genId("dup");
  if (!id.startsWith(ALIAS_ID_PREFIX)) id = `${ALIAS_ID_PREFIX}${id}`.slice(0, 48);
  const actorId = _safeId(raw.actorId || existing?.actorId);
  if (!actorId || isFactionNodeId(actorId) || isAliasNodeId(actorId)) return null;
  return {
    id,
    actorId,
    tag: "tag" in raw ? _safeStr(raw.tag, 60, "") : _safeStr(existing?.tag || "", 60, ""),
    hidden: isGM
      ? ("hidden" in raw ? Boolean(raw.hidden) : Boolean(existing?.hidden))
      : Boolean(existing?.hidden),
    createdBy: _safeStr(existing?.createdBy || raw.createdBy || requester?.id || "", 64, ""),
    updatedAt: Number(raw.updatedAt) || Date.now()
  };
}

/** Нормализует связь между двумя персонажами или фракциями (официальная или личная −100…+100). */
export function sanitizeRelationLink(raw, { existing = null, requester = null } = {}) {
  if (!isPlainObject(raw)) return null;
  const id = _safeId(raw.id || existing?.id) || _genId("rel");
  const fromId = _safeId(raw.fromId || existing?.fromId);
  const toId = _safeId(raw.toId || existing?.toId);
  if (!fromId || !toId || fromId === toId) return null;

  const isGM = Boolean(requester ? requester.isGM : globalThis.game?.user?.isGM);
  const scopeRaw = raw.bondScope ?? existing?.bondScope ?? "official";
  const bondScope = scopeRaw === "personal" ? "personal" : "official";
  const kindRaw = raw.kind ?? existing?.kind ?? "";
  const kind = bondScope === "personal"
    ? (RELATION_KIND_MAP[kindRaw] ? kindRaw : "")
    : (RELATION_KIND_MAP[kindRaw] ? kindRaw : "contact");
  const pkRaw = raw.personalKind ?? existing?.personalKind ?? (PERSONAL_RELATION_KIND_MAP[kindRaw] ? kindRaw : "colleague");
  const personalKind = PERSONAL_RELATION_KIND_MAP[pkRaw] ? pkRaw : "colleague";

  let trust;
  let affinity;
  if (bondScope === "personal") {
    if ("affinity" in raw) {
      affinity = clampAffinity(raw.affinity);
    } else if (existing?.bondScope === "personal" && Number.isFinite(Number(existing?.affinity))) {
      affinity = clampAffinity(existing.affinity);
    } else if ("trust" in raw) {
      affinity = trustToAffinity(raw.trust);
    } else {
      affinity = PERSONAL_RELATION_KIND_MAP[personalKind]?.defaultAffinity ?? 0;
    }
    trust = "trust" in raw && !("affinity" in raw) ? _clampTrust(raw.trust) : affinityToTrust(affinity);
  } else {
    trust = "trust" in raw ? _clampTrust(raw.trust) : _clampTrust(existing?.trust ?? 0);
    affinity = "affinity" in raw ? clampAffinity(raw.affinity) : (existing?.affinity != null ? clampAffinity(existing.affinity) : trustToAffinity(trust));
  }

  const exVis = normalizeLinkVisibility(existing?.visibility, Boolean(existing?.gmHidden));
  let visibility;
  if (isGM) {
    if ("visibility" in raw) visibility = normalizeLinkVisibility(raw.visibility, Boolean(raw.gmHidden));
    else if ("gmHidden" in raw) visibility = raw.gmHidden ? "gm" : (exVis === "gm" ? "public" : exVis);
    else visibility = exVis;
  } else if (exVis === "gm") {
    visibility = "gm";
  } else if ("visibility" in raw) {
    visibility = raw.visibility === "participants" ? "participants" : "public";
  } else {
    visibility = exVis;
  }
  const gmHidden = visibility === "gm";

  return {
    id,
    fromId,
    toId,
    bondScope,
    kind,
    personalKind,
    trust,
    affinity,
    label: "label" in raw ? _safeStr(raw.label, 140, "") : _safeStr(existing?.label || "", 140, ""),
    note: "note" in raw ? _safeText(raw.note, 1200, "") : _safeText(existing?.note || "", 1200, ""),
    gmNote: isGM
      ? ("gmNote" in raw ? _safeText(raw.gmNote, 1200, "") : _safeText(existing?.gmNote || "", 1200, ""))
      : _safeText(existing?.gmNote || "", 1200, ""),
    mutual: "mutual" in raw ? Boolean(raw.mutual) : (existing ? Boolean(existing.mutual) : true),
    bends: "bends" in raw ? sanitizeEdgeBends(raw.bends) : sanitizeEdgeBends(existing?.bends),
    visibility,
    gmHidden,
    createdBy: _safeStr(existing?.createdBy || raw.createdBy || requester?.id || "", 64, ""),
    updatedAt: Date.now()
  };
}

/** Нормализует весь реестр связей. */
export function sanitizeRelationsRegistry(raw) {
  const knownNpcs = {};
  const factions = {};
  const aliases = {};
  const links = [];
  const layout = {};
  const hiddenNodes = [];
  const removedNodes = [];
  const drawings = [];
  if (!isPlainObject(raw)) {
    return { knownNpcs, factions, aliases, links, layout, hiddenNodes, removedNodes, drawings };
  }

  if (isPlainObject(raw.knownNpcs)) {
    let cnt = 0;
    for (const [k, v] of Object.entries(raw.knownNpcs)) {
      if (PROTO_KEYS.has(k)) continue;
      const clean = sanitizeKnownNpc(v);
      if (!clean) continue;
      knownNpcs[clean.actorId] = clean;
      if (++cnt >= MAX_KNOWN_NPCS) break;
    }
  }
  if (isPlainObject(raw.factions)) {
    let cnt = 0;
    for (const [k, v] of Object.entries(raw.factions)) {
      if (PROTO_KEYS.has(k)) continue;
      const clean = sanitizeFaction(isPlainObject(v) ? { ...v, id: v.id || k } : null, { requester: { isGM: true } });
      if (!clean) continue;
      factions[clean.id] = clean;
      if (++cnt >= MAX_FACTIONS) break;
    }
  }
  if (isPlainObject(raw.aliases)) {
    let cnt = 0;
    for (const [k, v] of Object.entries(raw.aliases)) {
      if (PROTO_KEYS.has(k)) continue;
      const clean = sanitizeAlias(isPlainObject(v) ? { ...v, id: v.id || k } : null, { requester: { isGM: true } });
      if (!clean) continue;
      aliases[clean.id] = clean;
      if (++cnt >= MAX_ALIASES) break;
    }
  }
  if (Array.isArray(raw.links)) {
    const seen = new Set();
    for (const item of raw.links) {
      const clean = sanitizeRelationLink(item, { requester: { isGM: true } });
      if (!clean || seen.has(clean.id)) continue;
      seen.add(clean.id);
      links.push(clean);
      if (links.length >= MAX_RELATIONS_LINKS) break;
    }
  }
  if (isPlainObject(raw.layout)) {
    let cnt = 0;
    for (const [k, v] of Object.entries(raw.layout)) {
      if (PROTO_KEYS.has(k) || !isPlainObject(v)) continue;
      const nid = _safeId(k);
      if (!nid) continue;
      layout[nid] = { x: _clampCoord(v.x), y: _clampCoord(v.y), pinned: Boolean(v.pinned) };
      if (++cnt >= MAX_KNOWN_NPCS + MAX_FACTIONS + MAX_ALIASES + 100) break;
    }
  }
  if (Array.isArray(raw.hiddenNodes)) {
    const seen = new Set();
    for (const item of raw.hiddenNodes) {
      const nid = _safeId(item);
      if (!nid || seen.has(nid)) continue;
      seen.add(nid);
      hiddenNodes.push(nid);
      if (hiddenNodes.length >= MAX_KNOWN_NPCS + MAX_ALIASES) break;
    }
  }
  if (Array.isArray(raw.removedNodes)) {
    const seen = new Set();
    for (const item of raw.removedNodes) {
      const nid = _safeId(item);
      if (!nid || seen.has(nid)) continue;
      seen.add(nid);
      removedNodes.push(nid);
      if (removedNodes.length >= MAX_KNOWN_NPCS + 100) break;
    }
  }
  if (Array.isArray(raw.drawings)) {
    const seen = new Set();
    for (const item of raw.drawings) {
      const clean = sanitizeDrawing(item, { requester: { isGM: true } });
      if (!clean || seen.has(clean.id)) continue;
      seen.add(clean.id);
      drawings.push(clean);
      if (drawings.length >= MAX_DRAWINGS) break;
    }
  }
  return { knownNpcs, factions, aliases, links, layout, hiddenNodes, removedNodes, drawings };
}

export function _cloneRegistry(reg) {
  const knownNpcs = {};
  for (const [k, v] of Object.entries(reg.knownNpcs || {})) {
    knownNpcs[k] = { ...v, allowedActorIds: [...(v.allowedActorIds || [])] };
  }
  const factions = {};
  for (const [k, v] of Object.entries(reg.factions || {})) {
    const playerAttitudes = {};
    for (const [aid, att] of Object.entries(v.playerAttitudes || {})) {
      playerAttitudes[aid] = { ...att };
    }
    factions[k] = {
      ...v,
      allowedActorIds: [...(v.allowedActorIds || [])],
      standingByActor: { ...(v.standingByActor || {}) },
      playerAttitudes
    };
  }
  const aliases = {};
  for (const [k, v] of Object.entries(reg.aliases || {})) aliases[k] = { ...v };
  const links = (reg.links || []).map(l => ({ ...l, bends: sanitizeEdgeBends(l.bends) }));
  const layout = {};
  for (const [k, v] of Object.entries(reg.layout || {})) layout[k] = { ...v };
  const hiddenNodes = [...(reg.hiddenNodes || [])];
  const removedNodes = [...(reg.removedNodes || [])];
  const drawings = (reg.drawings || []).map(d => ({
    ...d,
    ...(Array.isArray(d.points) ? { points: d.points.map(p => [p[0], p[1]]) } : {})
  }));
  return { knownNpcs, factions, aliases, links, layout, hiddenNodes, removedNodes, drawings };
}
