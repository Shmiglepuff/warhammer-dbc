// module/apps/relations/store.mjs
// Общее мировое хранилище «Связи и Знакомые НПС» с GM-релеем и строгой защитой секретов ГМа.
// Игроки получают только безопасный публичный снимок знакомых им НПС (портрет, имя, роль, фракция, статус, справка)
// без доступа к статблоку актёра и без скрытых заметок/интриг ГМа.

import {
  RELATION_KIND_MAP,
  PERSONAL_RELATION_KIND_MAP,
  NPC_STATUS_MAP,
  FACTION_TYPE_MAP,
  FACTION_ID_PREFIX,
  DEFAULT_FACTION_IMG,
  isFactionNodeId,
  clampAffinity,
  trustToAffinity,
  affinityToTrust
} from "../../constants/relations.mjs";
import {
  isPlainObject,
  hasOwnerPerm,
  registerGmRequestHandler,
  installGmRelay,
  sendGmRequest
} from "../../helpers/socket-auth.mjs";
import { sanitizeEdgeBends } from "./layout.mjs";

export const NS = "warhammer-dbc";
export const RELATIONS_SETTING = "relationsRegistry";
export const MAX_RELATIONS_LINKS = 400;
export const MAX_KNOWN_NPCS = 300;
export const MAX_FACTIONS = 120;

const VALID_SCOPES = new Set(["none", "all", "selected"]);
const PROTO_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const _refreshers = new Set();
let _writeQueue = Promise.resolve();
let _systemRegistered = false;

function _safeStr(v, maxLen = 160, fallback = "") {
  if (typeof v !== "string") return fallback;
  return v.trim().slice(0, maxLen);
}

function _safeText(v, maxLen = 1200, fallback = "") {
  if (typeof v !== "string") return fallback;
  return v.slice(0, maxLen);
}

function _safeId(v) {
  const s = typeof v === "string" ? v.trim().slice(0, 48) : "";
  return /^[a-zA-Z0-9_-]{1,48}$/.test(s) ? s : "";
}

function _genId(prefix = "rel") {
  const rnd = globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10);
  return `${prefix}_${rnd}`;
}

function _clampTrust(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-3, Math.min(3, Math.round(n)));
}

function _clampCoord(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-4000, Math.min(4000, Math.round(n)));
}

const DEFAULT_ACTOR_IMG = "icons/svg/mystery-man.svg";
const STOCK_IMG_RE = /(?:^|\/)(?:icons\/svg\/|mystery-man|steve\.svg)/i;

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

function _actorImg(actor, fallbackImg = "") {
  return resolveActorPortrait(actor, fallbackImg);
}

function _isPartyActor(actor) {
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
    gmHidden: isGM
      ? ("gmHidden" in raw ? Boolean(raw.gmHidden) : Boolean(existing?.gmHidden))
      : Boolean(existing?.gmHidden),
    createdBy: _safeStr(existing?.createdBy || raw.createdBy || requester?.id || "", 64, ""),
    updatedAt: Date.now()
  };
}

/** Нормализует весь реестр связей. */
export function sanitizeRelationsRegistry(raw) {
  const knownNpcs = {};
  const factions = {};
  const links = [];
  const layout = {};
  if (!isPlainObject(raw)) return { knownNpcs, factions, links, layout };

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
      if (++cnt >= MAX_KNOWN_NPCS + MAX_FACTIONS + 100) break;
    }
  }
  return { knownNpcs, factions, links, layout };
}

let _relCacheRaw = null;
let _relCacheVal = null;

function _cloneRegistry(reg) {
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
  const links = (reg.links || []).map(l => ({ ...l, bends: sanitizeEdgeBends(l.bends) }));
  const layout = {};
  for (const [k, v] of Object.entries(reg.layout || {})) layout[k] = { ...v };
  return { knownNpcs, factions, links, layout };
}

/** Загружает актуальный реестр связей из настройки мира (с кэшем по ссылке raw). */
export function loadRelationsRegistry() {
  const g = globalThis.game;
  try {
    const raw = g?.settings?.get?.(NS, RELATIONS_SETTING);
    if (raw && typeof raw === "object" && raw === _relCacheRaw && _relCacheVal) {
      return _relCacheVal;
    }
    const clean = sanitizeRelationsRegistry(raw);
    if (raw && typeof raw === "object") {
      _relCacheRaw = raw;
      _relCacheVal = clean;
    }
    return clean;
  } catch {
    return { knownNpcs: {}, factions: {}, links: [], layout: {} };
  }
}

/** Возвращает все ID персонажей, которыми владеет пользователь. */
export function ownedActorIdsForUser(user = globalThis.game?.user) {
  const g = globalThis.game;
  if (!user || !g?.actors) return [];
  const out = [];
  for (const a of (g.actors.contents ?? g.actors)) {
    if (a && hasOwnerPerm(a, user)) out.push(a.id);
  }
  return out;
}

/** Проверяет, известен ли НПС конкретному персонажу (или пользователю в целом). */
export function isNpcKnownToActor(knownNpc, actorId = "", user = globalThis.game?.user) {
  if (!user) return false;
  if (user.isGM) return true;
  if (!knownNpc || knownNpc.scope === "none") return false;
  if (knownNpc.scope === "all") return true;
  if (knownNpc.scope === "selected") {
    const allowed = knownNpc.allowedActorIds || [];
    if (actorId && allowed.includes(actorId)) return true;
    const owned = ownedActorIdsForUser(user);
    return owned.some(id => allowed.includes(id));
  }
  return false;
}

/** Проверяет, видима ли фракция данному персонажу/пользователю. */
export function isFactionVisibleToUser(faction, actorId = "", user = globalThis.game?.user) {
  if (!user || !faction) return false;
  if (user.isGM) return true;
  if (faction.scope === "none") return false;
  if (faction.scope === "all") return true;
  if (faction.scope === "selected") {
    const allowed = faction.allowedActorIds || [];
    if (actorId && allowed.includes(actorId)) return true;
    const owned = ownedActorIdsForUser(user);
    return owned.some(id => allowed.includes(id));
  }
  return false;
}

/** Проверяет, видим ли узел (персонаж, НПС или фракция) данному пользователю. */
export function canUserSeeNode(actorId, registry, user = globalThis.game?.user) {
  if (!user || !actorId) return false;
  if (user.isGM) return true;
  if (isFactionNodeId(actorId)) {
    return isFactionVisibleToUser(registry?.factions?.[actorId], "", user);
  }
  const actor = globalThis.game?.actors?.get?.(actorId) || null;
  if (actor && (hasOwnerPerm(actor, user) || _isPartyActor(actor))) return true;
  const kn = registry?.knownNpcs?.[actorId];
  if (kn && isNpcKnownToActor(kn, "", user)) return true;
  return false;
}

/** Проверяет, видна ли конкретная связь данному пользователю (без утечки скрытых связей ГМа). */
export function canUserSeeLink(link, registry, user = globalThis.game?.user) {
  if (!link || !user) return false;
  if (user.isGM) return true;
  if (link.gmHidden) return false;
  return canUserSeeNode(link.fromId, registry, user) && canUserSeeNode(link.toId, registry, user);
}

/** Возвращает разрешённые цели для добавления связи от `fromActorId` (включая видимые фракции). */
export function getLinkableTargetsFor(fromActorId, registry = loadRelationsRegistry(), user = globalThis.game?.user) {
  const g = globalThis.game;
  if (!user || !fromActorId) return [];
  const out = [];
  const added = new Set([fromActorId]);

  const pushFactions = () => {
    for (const fac of Object.values(registry.factions || {})) {
      if (!fac || added.has(fac.id)) continue;
      if (!isFactionVisibleToUser(fac, fromActorId, user)) continue;
      added.add(fac.id);
      out.push({
        id: fac.id,
        name: fac.name,
        img: fac.img || DEFAULT_FACTION_IMG,
        role: FACTION_TYPE_MAP[fac.type]?.label || "Фракция",
        faction: "",
        status: "alive",
        isParty: false,
        isFaction: true,
        factionType: fac.type,
        partyStanding: fac.partyStanding,
        knownScope: fac.scope,
        isKnown: fac.scope !== "none"
      });
    }
  };

  if (user.isGM) {
    for (const a of (g?.actors?.contents ?? g?.actors ?? [])) {
      if (!a || added.has(a.id)) continue;
      if (!["character", "daemon", "demonPrince"].includes(a.type)) continue;
      added.add(a.id);
      const kn = registry.knownNpcs[a.id] || null;
      const isParty = _isPartyActor(a);
      out.push({
        id: a.id,
        name: a.name,
        img: _actorImg(a),
        role: kn?.role || a.system?.archetype || "",
        faction: kn?.faction || a.system?.lineageOrigin || "",
        status: kn?.status || "alive",
        isParty,
        isFaction: false,
        knownScope: kn?.scope || "none",
        isKnown: kn ? kn.scope !== "none" : false
      });
    }
    pushFactions();
    return out.sort((a, b) => Number(b.isParty) - Number(a.isParty) || Number(b.isFaction) - Number(a.isFaction) || a.name.localeCompare(b.name, "ru"));
  }

  // Игрок видит: (1) сопартийцев, (2) знакомых НПС из реестра ГМа, (3) открытые фракции
  for (const a of (g?.actors?.contents ?? g?.actors ?? [])) {
    if (!a || added.has(a.id)) continue;
    if (!["character", "daemon", "demonPrince"].includes(a.type)) continue;
    if (!_isPartyActor(a) && !hasOwnerPerm(a, user)) continue;
    added.add(a.id);
    const kn = registry.knownNpcs[a.id] || null;
    out.push({
      id: a.id,
      name: a.name,
      img: _actorImg(a),
      role: kn?.role || a.system?.archetype || "",
      faction: kn?.faction || a.system?.lineageOrigin || "",
      status: kn?.status || "alive",
      isParty: true,
      isFaction: false,
      knownScope: "all",
      isKnown: true
    });
  }
  for (const kn of Object.values(registry.knownNpcs || {})) {
    if (!kn || added.has(kn.actorId)) continue;
    if (!isNpcKnownToActor(kn, fromActorId, user)) continue;
    added.add(kn.actorId);
    const knActor = g?.actors?.get?.(kn.actorId) || null;
    out.push({
      id: kn.actorId,
      name: kn.name,
      img: resolveActorPortrait(knActor, kn.img),
      role: kn.role,
      faction: kn.faction,
      status: kn.status,
      isParty: false,
      isFaction: false,
      knownScope: kn.scope,
      isKnown: true
    });
  }
  pushFactions();
  return out.sort((a, b) => Number(b.isParty) - Number(a.isParty) || Number(b.isFaction) - Number(a.isFaction) || a.name.localeCompare(b.name, "ru"));
}

/** Проверяет, имеет ли пользователь право создать/обновить связь `fromId -> toId`. */
export function canUserWriteLink(fromId, toId, registry, user = globalThis.game?.user, existing = null) {
  if (!user || !fromId || !toId || fromId === toId) return false;
  if (user.isGM) return true;
  if (existing?.gmHidden) return false;

  const g = globalThis.game;
  const fromActor = isFactionNodeId(fromId) ? null : (g?.actors?.get?.(fromId) || null);
  const toActor = isFactionNodeId(toId) ? null : (g?.actors?.get?.(toId) || null);
  const ownsFrom = Boolean(fromActor && hasOwnerPerm(fromActor, user));
  const ownsTo = Boolean(toActor && hasOwnerPerm(toActor, user));

  const targetVisibleTo = (targetId, ownerActorId) => {
    if (isFactionNodeId(targetId)) {
      return isFactionVisibleToUser(registry?.factions?.[targetId], ownerActorId, user);
    }
    const otherActor = g?.actors?.get?.(targetId) || null;
    if (otherActor && (_isPartyActor(otherActor) || hasOwnerPerm(otherActor, user))) return true;
    const kn = registry?.knownNpcs?.[targetId];
    return Boolean(kn && isNpcKnownToActor(kn, ownerActorId, user));
  };

  // При редактировании существующей связи допускаем владельца исходной стороны, создателя или любую сторону взаимной связи
  if (existing) {
    const samePair = (fromId === existing.fromId && toId === existing.toId)
      || (fromId === existing.toId && toId === existing.fromId);
    if (!samePair) return false;
    const exFromActor = isFactionNodeId(existing.fromId) ? null : (g?.actors?.get?.(existing.fromId) || null);
    const exToActor = isFactionNodeId(existing.toId) ? null : (g?.actors?.get?.(existing.toId) || null);
    const ownsExFrom = Boolean(exFromActor && hasOwnerPerm(exFromActor, user));
    const ownsExTo = Boolean(exToActor && hasOwnerPerm(exToActor, user));
    const canEditExisting = ownsExFrom
      || (existing.mutual && ownsExTo)
      || (Boolean(existing.createdBy) && existing.createdBy === user.id && ownsExTo);
    if (!canEditExisting) return false;
    const ownerId = ownsFrom ? fromId : toId;
    const otherId = ownsFrom ? toId : fromId;
    return targetVisibleTo(otherId, ownerId);
  }

  // При создании новой связи игрок должен владеть хотя бы одной из сторон (позволяет направить стрелку и К своему персонажу)
  if (!ownsFrom && !ownsTo) return false;
  const ownerId = ownsFrom ? fromId : toId;
  const otherId = ownsFrom ? toId : fromId;
  return targetVisibleTo(otherId, ownerId);
}

/** Возвращает публичный профиль узла (безопасен для игроков — без статблока НПС и секретов фракций). */
export function resolveNodeProfile(actorId, registry = loadRelationsRegistry(), user = globalThis.game?.user) {
  const isGM = Boolean(user?.isGM);
  if (isFactionNodeId(actorId)) {
    const fac = registry?.factions?.[actorId] || null;
    const ft = FACTION_TYPE_MAP[fac?.type] || FACTION_TYPE_MAP.other;
    return {
      id: actorId,
      name: fac?.name || "Фракция",
      img: fac?.img || DEFAULT_FACTION_IMG,
      role: ft?.label || "Фракция",
      faction: "",
      status: "alive",
      publicNote: fac?.summary || "",
      gmNote: isGM ? (fac?.gmNote || "") : "",
      knownScope: fac?.scope || "none",
      allowedActorIds: fac?.allowedActorIds || [],
      isParty: false,
      isFaction: true,
      factionType: fac?.type || "other",
      factionColor: ft?.color || "#69b8ff",
      factionIcon: ft?.icon || "fa-shield-halved",
      partyStanding: fac?.partyStanding ?? 0,
      standingByActor: fac?.standingByActor || {},
      playerAttitudes: fac?.playerAttitudes || {},
      canOpenSheet: false,
      hasActor: false
    };
  }
  const actor = globalThis.game?.actors?.get?.(actorId) || null;
  const kn = registry?.knownNpcs?.[actorId] || null;
  const canOpenSheet = Boolean(actor && (isGM || hasOwnerPerm(actor, user) || actor.testUserPermission?.(user, "OBSERVER")));
  const isParty = Boolean(actor && _isPartyActor(actor));
  const isKnownVisible = Boolean(kn && isNpcKnownToActor(kn, "", user));
  const canReadActorVisual = Boolean(isGM || canOpenSheet || isParty || isKnownVisible);
  const name = (isGM || canOpenSheet || isParty) ? (actor?.name || kn?.name || "Неизвестный") : (kn?.name || actor?.name || "Неизвестный");
  const img = canReadActorVisual
    ? resolveActorPortrait(actor, kn?.img || "")
    : resolveActorPortrait(null, kn?.img || "");
  return {
    id: actorId,
    name,
    img,
    role: kn?.role || ((isGM || canOpenSheet || isParty) ? (actor?.system?.archetype || "") : ""),
    faction: kn?.faction || ((isGM || canOpenSheet || isParty) ? (actor?.system?.lineageOrigin || "") : ""),
    status: kn?.status || "alive",
    publicNote: kn?.publicNote || "",
    knownScope: kn?.scope || "none",
    allowedActorIds: kn?.allowedActorIds || [],
    isParty,
    isFaction: false,
    canOpenSheet,
    hasActor: Boolean(actor)
  };
}

/** Возвращает видимые пользователю фракции из Паутины Связей (с вырезанными секретами ГМа). */
export function getVisibleFactions(user = globalThis.game?.user, registry = loadRelationsRegistry()) {
  const isGM = Boolean(user?.isGM);
  const out = [];
  for (const fac of Object.values(registry.factions || {})) {
    if (!fac) continue;
    if (!isGM && !isFactionVisibleToUser(fac, "", user)) continue;
    out.push(isGM ? { ...fac } : { ...fac, gmNote: "" });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

/** Возвращает отфильтрованный реестр для текущего пользователя (игроку не отдаются `gmHidden` и `gmNote`). */
export function getVisibleRegistry(user = globalThis.game?.user, registry = loadRelationsRegistry()) {
  const isGM = Boolean(user?.isGM);
  const links = [];
  for (const l of (registry.links || [])) {
    if (!canUserSeeLink(l, registry, user)) continue;
    links.push(isGM ? { ...l } : { ...l, gmNote: "", gmHidden: false });
  }
  const knownNpcs = {};
  for (const [id, kn] of Object.entries(registry.knownNpcs || {})) {
    if (isGM || isNpcKnownToActor(kn, "", user)) {
      knownNpcs[id] = { ...kn };
    }
  }
  const factions = {};
  for (const [id, fac] of Object.entries(registry.factions || {})) {
    if (isGM || isFactionVisibleToUser(fac, "", user)) {
      factions[id] = isGM ? { ...fac } : { ...fac, gmNote: "" };
    }
  }
  return { knownNpcs, factions, links, layout: { ...(registry.layout || {}) } };
}

/** Связи, относящиеся к конкретному актёру (исходящие + входящие взаимные/видимые). */
export function getActorRelations(actorId, user = globalThis.game?.user, registry = loadRelationsRegistry()) {
  const vis = getVisibleRegistry(user, registry);
  const out = [];
  for (const l of vis.links) {
    if (l.fromId === actorId) {
      out.push({ link: l, otherId: l.toId, direction: "out" });
    } else if (l.toId === actorId && (l.mutual || user?.isGM || (l.createdBy && l.createdBy === user?.id))) {
      out.push({ link: l, otherId: l.fromId, direction: l.mutual ? "mutual" : "in" });
    }
  }
  return out;
}

export function registerRelationsRefresher(fn) {
  if (typeof fn === "function") _refreshers.add(fn);
}

export function unregisterRelationsRefresher(fn) {
  _refreshers.delete(fn);
}

export function notifyRelationsRefresh() {
  for (const fn of [..._refreshers]) {
    try { fn(); } catch (e) { console.warn("warhammer-dbc | relations refresh:", e); }
  }
}

export function enqueueRelationsWrite(fn) {
  const next = _writeQueue.then(fn, fn);
  _writeQueue = next.catch(() => {});
  return next;
}

/** Серверно-аутентифицированное выполнение операции над реестром связей (только на активном ГМе). */
export async function applyRelationsOpAsGM(req, requester) {
  const g = globalThis.game;
  const isAuthGM = Boolean(g?.user?.isGM && (!g.users?.activeGM || g.user === g.users.activeGM));
  if (!isPlainObject(req) || !requester || !isAuthGM) return false;
  const op = String(req.op || "");

  return enqueueRelationsWrite(async () => {
    const reg = _cloneRegistry(loadRelationsRegistry());
    _relCacheRaw = null;

    if (op === "setKnownNpc") {
      if (!requester.isGM || !isPlainObject(req.npc)) return false;
      const aid = _safeId(req.npc.actorId);
      if (!aid) return false;
      const actor = g.actors?.get?.(aid) || null;
      const existing = reg.knownNpcs[aid] || null;
      const clean = sanitizeKnownNpc(req.npc, { actor, existing });
      if (!clean) return false;
      if (clean.scope === "none" && !clean.role && !clean.faction && !clean.publicNote && clean.status === "alive") {
        delete reg.knownNpcs[aid];
      } else {
        if (!existing && Object.keys(reg.knownNpcs).length >= MAX_KNOWN_NPCS) return false;
        reg.knownNpcs[aid] = clean;
      }
      await g.settings.set(NS, RELATIONS_SETTING, reg);
      notifyRelationsRefresh();
      return true;
    }

    if (op === "upsertLink") {
      if (!isPlainObject(req.link)) return false;
      const reqId = _safeId(req.link.id);
      const idx = reqId ? reg.links.findIndex(l => l.id === reqId) : -1;
      const existing = idx >= 0 ? reg.links[idx] : null;
      const fromId = _safeId(req.link.fromId || existing?.fromId);
      const toId = _safeId(req.link.toId || existing?.toId);
      if (!fromId || !toId || fromId === toId) return false;

      // Опция ГМа: одновременно открыть целевого НПС игроку как знакомого
      if (requester.isGM && req.revealNpcTo && isPlainObject(req.revealNpcTo)) {
        const targetId = _safeId(req.revealNpcTo.actorId || toId);
        const targetActor = g.actors?.get?.(targetId) || null;
        if (targetId && targetActor && !_isPartyActor(targetActor)) {
          const prevKn = reg.knownNpcs[targetId] || null;
          const mode = req.revealNpcTo.mode === "all" ? "all" : "selected";
          const allowed = mode === "all"
            ? (prevKn?.allowedActorIds || [])
            : [...new Set([...(prevKn?.allowedActorIds || []), _safeId(req.revealNpcTo.forActorId || fromId)].filter(Boolean))];
          const nextScope = prevKn?.scope === "all" ? "all" : mode;
          reg.knownNpcs[targetId] = sanitizeKnownNpc({
            actorId: targetId,
            scope: nextScope,
            allowedActorIds: allowed
          }, { actor: targetActor, existing: prevKn });
        }
      }

      if (!canUserWriteLink(fromId, toId, reg, requester, existing)) return false;
      if (!existing && reg.links.length >= MAX_RELATIONS_LINKS) return false;

      const clean = sanitizeRelationLink(req.link, { existing, requester });
      if (!clean) return false;

      // Защита от дублей на одной паре в рамках одного контура (официальная и личная связи могут сосуществовать!).
      // Для игроков скрытые связи ГМа (gmHidden) не сопоставляются и не перезаписываются;
      // при совпадении с видимой связью сохраняем права доступа и gmNote/gmHidden.
      if (idx >= 0) {
        reg.links[idx] = clean;
        // При смене контура (официальная ↔ личная) удаляем возможный дубль на той же паре в новом контуре
        reg.links = reg.links.filter((l, i) => {
          if (i === idx) return true;
          if (l.bondScope !== clean.bondScope) return true;
          if (!requester.isGM && l.gmHidden) return true;
          const sameDir = l.fromId === clean.fromId && l.toId === clean.toId;
          const revDir = clean.mutual && l.mutual && l.fromId === clean.toId && l.toId === clean.fromId;
          return !(sameDir || revDir);
        });
      } else {
        const dupIdx = reg.links.findIndex(l =>
          (requester.isGM || !l.gmHidden)
          && l.bondScope === clean.bondScope
          && (
            (l.fromId === clean.fromId && l.toId === clean.toId)
            || (clean.mutual && l.mutual && l.fromId === clean.toId && l.toId === clean.fromId)
          )
        );
        if (dupIdx >= 0) {
          const dup = reg.links[dupIdx];
          if (!canUserWriteLink(fromId, toId, reg, requester, dup)) return false;
          const merged = sanitizeRelationLink(req.link, { existing: dup, requester });
          if (!merged) return false;
          reg.links[dupIdx] = { ...merged, id: dup.id };
        } else {
          reg.links.push(clean);
        }
      }

      await g.settings.set(NS, RELATIONS_SETTING, reg);
      notifyRelationsRefresh();
      return true;
    }

    if (op === "upsertFaction") {
      if (!requester.isGM || !isPlainObject(req.faction)) return false;
      const reqId = _safeId(req.faction.id);
      const existing = reqId ? (reg.factions[reqId] || null) : null;
      if (!existing && Object.keys(reg.factions).length >= MAX_FACTIONS) return false;
      const clean = sanitizeFaction(req.faction, { existing, requester });
      if (!clean) return false;
      reg.factions[clean.id] = clean;
      await g.settings.set(NS, RELATIONS_SETTING, reg);
      notifyRelationsRefresh();
      return true;
    }

    if (op === "deleteFaction") {
      if (!requester.isGM) return false;
      const fid = _safeId(req.factionId);
      if (!fid || !reg.factions[fid]) return false;
      delete reg.factions[fid];
      reg.links = reg.links.filter(l => l.fromId !== fid && l.toId !== fid);
      delete reg.layout[fid];
      await g.settings.set(NS, RELATIONS_SETTING, reg);
      notifyRelationsRefresh();
      return true;
    }

    if (op === "setFactionPlayerAttitude") {
      const fid = _safeId(req.factionId);
      const aid = _safeId(req.actorId);
      if (!fid || !aid) return false;
      const fac = reg.factions[fid];
      if (!fac) return false;
      const actor = g.actors?.get?.(aid) || null;
      if (!actor) return false;
      if (!requester.isGM) {
        if (!hasOwnerPerm(actor, requester)) return false;
        if (!isFactionVisibleToUser(fac, aid, requester)) return false;
      }
      if (req.clear) {
        delete fac.playerAttitudes[aid];
      } else {
        const pkRaw = req.personalKind ?? "colleague";
        const personalKind = PERSONAL_RELATION_KIND_MAP[pkRaw] ? pkRaw : "colleague";
        fac.playerAttitudes[aid] = {
          affinity: clampAffinity(req.affinity ?? 0),
          personalKind,
          note: _safeText(req.note || "", 600, ""),
          updatedBy: _safeStr(requester.id || "", 64, ""),
          updatedAt: Date.now()
        };
      }
      fac.updatedAt = Date.now();
      await g.settings.set(NS, RELATIONS_SETTING, reg);
      notifyRelationsRefresh();
      return true;
    }

    if (op === "deleteLink") {
      const lid = _safeId(req.linkId);
      if (!lid) return false;
      const existing = reg.links.find(l => l.id === lid);
      if (!existing) return false;
      if (!canUserWriteLink(existing.fromId, existing.toId, reg, requester, existing)) return false;
      reg.links = reg.links.filter(l => l.id !== lid);
      await g.settings.set(NS, RELATIONS_SETTING, reg);
      notifyRelationsRefresh();
      return true;
    }

    if (op === "batchSetKnownScope") {
      if (!requester.isGM || !Array.isArray(req.actorIds)) return false;
      const scope = VALID_SCOPES.has(req.scope) ? req.scope : "none";
      const ids = [...new Set(req.actorIds.map(_safeId).filter(Boolean))].slice(0, 120);
      if (!ids.length) return false;
      let changed = 0;
      for (const aid of ids) {
        if (isFactionNodeId(aid)) continue;
        const actor = g.actors?.get?.(aid) || null;
        if (actor && _isPartyActor(actor)) continue;
        const existing = reg.knownNpcs[aid] || null;
        const clean = sanitizeKnownNpc({ ...(existing || {}), actorId: aid, scope }, { actor, existing });
        if (!clean) continue;
        if (clean.scope === "none" && !clean.role && !clean.faction && !clean.publicNote && clean.status === "alive") {
          delete reg.knownNpcs[aid];
        } else {
          if (!existing && Object.keys(reg.knownNpcs).length >= MAX_KNOWN_NPCS) continue;
          reg.knownNpcs[aid] = clean;
        }
        changed++;
      }
      if (!changed) return false;
      await g.settings.set(NS, RELATIONS_SETTING, reg);
      notifyRelationsRefresh();
      return true;
    }

    if (op === "saveLayout") {
      if (!requester.isGM) return false;
      if (req.reset) {
        reg.layout = {};
      } else if (Array.isArray(req.removeNodeIds) && req.removeNodeIds.length) {
        let removed = 0;
        for (const rawId of req.removeNodeIds) {
          const rid = _safeId(rawId);
          if (rid && Object.prototype.hasOwnProperty.call(reg.layout, rid)) {
            delete reg.layout[rid];
            removed++;
          }
        }
        if (!removed) return false;
      } else if (req.removeNodeId) {
        const rid = _safeId(req.removeNodeId);
        if (!rid) return false;
        delete reg.layout[rid];
      } else {
        if (!isPlainObject(req.positions)) return false;
        for (const [k, v] of Object.entries(req.positions)) {
          if (PROTO_KEYS.has(k) || !isPlainObject(v)) continue;
          const nid = _safeId(k);
          if (!nid) continue;
          reg.layout[nid] = { x: _clampCoord(v.x), y: _clampCoord(v.y), pinned: Boolean(v.pinned) };
        }
      }
      await g.settings.set(NS, RELATIONS_SETTING, reg);
      notifyRelationsRefresh();
      return true;
    }

    return false;
  });
}

async function _dispatchRelationsOp(payload) {
  const g = globalThis.game;
  if (!g?.user) return false;
  if (g.user.isGM && (!g.users?.activeGM || g.user === g.users.activeGM)) {
    return applyRelationsOpAsGM(payload, g.user);
  }
  if (!g.users?.activeGM) {
    globalThis.ui?.notifications?.warn("Для сохранения связей нужен активный ГМ в сети.");
    return false;
  }
  return Boolean(await sendGmRequest("whRelationsOp", { ...payload, ts: Date.now() }));
}

export async function setKnownNpc(npcData) {
  return _dispatchRelationsOp({ op: "setKnownNpc", npc: npcData });
}

export async function batchSetKnownNpcScope(actorIds, scope = "none") {
  return _dispatchRelationsOp({ op: "batchSetKnownScope", actorIds: Array.isArray(actorIds) ? actorIds : [], scope });
}

export async function upsertRelationLink(linkData, { revealNpcTo = null } = {}) {
  return _dispatchRelationsOp({ op: "upsertLink", link: linkData, ...(revealNpcTo ? { revealNpcTo } : {}) });
}

export async function deleteRelationLink(linkId) {
  return _dispatchRelationsOp({ op: "deleteLink", linkId });
}

export async function upsertFaction(factionData) {
  return _dispatchRelationsOp({ op: "upsertFaction", faction: factionData });
}

export async function deleteFaction(factionId) {
  return _dispatchRelationsOp({ op: "deleteFaction", factionId });
}

export async function setFactionPlayerAttitude({ factionId, actorId, affinity = 0, personalKind = "colleague", note = "", clear = false } = {}) {
  return _dispatchRelationsOp({ op: "setFactionPlayerAttitude", factionId, actorId, affinity, personalKind, note, clear });
}

export async function saveRelationsLayout(positions, { reset = false, removeNodeId = "", removeNodeIds = null } = {}) {
  return _dispatchRelationsOp({
    op: "saveLayout",
    positions: positions || {},
    reset,
    ...(removeNodeId ? { removeNodeId } : {}),
    ...(Array.isArray(removeNodeIds) && removeNodeIds.length ? { removeNodeIds } : {})
  });
}

/** Обновляет снимок имени/портрета знакомого НПС при редактировании его актёра ГМом. */
export async function syncKnownNpcActorSnapshot(actor, changes = {}) {
  const g = globalThis.game;
  if (!actor || !g?.user?.isGM || (g.users?.activeGM && g.user !== g.users.activeGM)) return;
  if (!("name" in changes || "img" in changes || "prototypeToken" in changes)) return;
  const reg = loadRelationsRegistry();
  const prev = reg.knownNpcs[actor.id];
  if (!prev) return;
  const nextName = _safeStr(actor.name || prev.name, 120, prev.name);
  const nextImg = resolveActorPortrait(actor, prev.img);
  if (nextName === prev.name && nextImg === prev.img) return;
  await setKnownNpc({ ...prev, name: nextName, img: nextImg });
}

/** Идемпотентная регистрация мировой настройки и GM-релея связей (вызывается на init). */
export function registerRelationsSync() {
  if (_systemRegistered) return;
  _systemRegistered = true;
  const g = globalThis.game;
  if (g?.settings?.register && !g.settings.settings?.has?.(`${NS}.${RELATIONS_SETTING}`)) {
    g.settings.register(NS, RELATIONS_SETTING, {
      scope: "world",
      config: false,
      type: Object,
      default: { knownNpcs: {}, factions: {}, links: [], layout: {} },
      onChange: () => { _relCacheRaw = null; notifyRelationsRefresh(); }
    });
  }
  installGmRelay();
  registerGmRequestHandler("whRelationsOp", async (req, user) => {
    try { await applyRelationsOpAsGM(req, user); }
    catch (e) { console.error("Warhammer DBC | Связи whRelationsOp:", e); }
  });
}
