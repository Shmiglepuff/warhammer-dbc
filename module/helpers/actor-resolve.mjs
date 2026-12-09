// module/helpers/actor-resolve.mjs
// Безопасное разрешение актора по UUID / ID / токену (в т.ч. между сценами).
// При передаче `.Token.` UUID или явного tokenUuid/tokenId НИКОГДА не откатывается
// на прототип-актора из game.actors (защита от мутации прототипа при удалённом непривязанном токене).

const TOKEN_UUID_RE = /^Scene\.([^.]+)\.Token\.([^.]+)(?:\.Actor\.([^.]+))?$/;
const ACTOR_UUID_RE = /^Actor\.([^.]+)$/;

/** Каноническая безопасная обёртка над globalThis.fromUuidSync (null при ошибке/отсутствии). */
export function safeUuidSync(uuid) {
  if (!uuid || typeof uuid !== "string" || typeof globalThis.fromUuidSync !== "function") return null;
  try {
    return globalThis.fromUuidSync(uuid) ?? null;
  } catch {
    return null;
  }
}

function _collectionGet(col, id) {
  if (!col || !id) return null;
  if (typeof col.get === "function") return col.get(id) ?? null;
  const list = Array.isArray(col)
    ? col
    : (Array.isArray(col.contents) ? col.contents : [...(col.values?.() ?? [])]);
  return list.find(x => x?.id === id || x?._id === id) ?? null;
}

function _unwrapActor(doc) {
  if (!doc || typeof doc !== "object") return null;
  if ("actor" in doc) return doc.actor ?? null;
  if (doc.documentName === "Actor" || doc.system) return doc;
  return null;
}

function _lookupTokenOnScene(sceneId, tokenId) {
  if (!tokenId) return null;
  const g = globalThis.game;
  if (sceneId) {
    const sc = _collectionGet(g?.scenes, sceneId);
    const tokDoc = _collectionGet(sc?.tokens, tokenId);
    if (tokDoc) return tokDoc;
    if (globalThis.canvas?.scene?.id === sceneId) {
      const placeable = _collectionGet(globalThis.canvas?.tokens, tokenId);
      if (placeable) return placeable.document ?? placeable;
    }
    return null;
  }
  const activeTok = _collectionGet(globalThis.canvas?.scene?.tokens, tokenId)
    || _collectionGet(globalThis.canvas?.tokens, tokenId);
  if (activeTok) return activeTok.document ?? activeTok;
  const scenes = g?.scenes;
  if (scenes) {
    const list = Array.isArray(scenes)
      ? scenes
      : (Array.isArray(scenes.contents) ? scenes.contents : [...(scenes.values?.() ?? [])]);
    for (const sc of list) {
      const tokDoc = _collectionGet(sc?.tokens, tokenId);
      if (tokDoc) return tokDoc;
    }
  }
  return null;
}

function _resolveTokenUuidStrict(uuid) {
  const s = String(uuid || "").trim();
  if (!s) return null;
  if (typeof globalThis.fromUuidSync === "function") {
    try {
      const doc = globalThis.fromUuidSync(s);
      if (doc) return _unwrapActor(doc);
    } catch { /* fall through to explicit scene lookup */ }
  }
  const m = s.match(TOKEN_UUID_RE);
  if (m) {
    const tok = _lookupTokenOnScene(m[1], m[2]);
    return tok ? _unwrapActor(tok) : null;
  }
  return null;
}

/**
 * Разрешить актора по `{ uuid, id }`.
 * Если `uuid` содержит `.Token.`, резолвится СТРОГО как токен-актор (без отката к `game.actors.get(id)`).
 */
export function resolveActor(opts = {}) {
  const { uuid = "", id = "" } = typeof opts === "string" ? { uuid: opts } : (opts || {});
  const u = String(uuid || "").trim();
  const rawId = String(id || "").trim();

  if (u) {
    if (u.includes(".Token.")) {
      return _resolveTokenUuidStrict(u);
    }
    if (typeof globalThis.fromUuidSync === "function") {
      try {
        const doc = globalThis.fromUuidSync(u);
        if (doc) return _unwrapActor(doc);
      } catch { /* ignore */ }
    }
    const am = u.match(ACTOR_UUID_RE);
    const targetId = am ? am[1] : rawId;
    if (targetId) {
      const found = _collectionGet(globalThis.game?.actors, targetId);
      if (found) return found;
    }
    const actors = globalThis.game?.actors;
    if (actors) {
      const list = Array.isArray(actors)
        ? actors
        : (Array.isArray(actors.contents) ? actors.contents : [...(actors.values?.() ?? [])]);
      const byUuid = list.find(a => a?.uuid === u);
      if (byUuid) return byUuid;
    }
    return null;
  }

  if (rawId) {
    return _collectionGet(globalThis.game?.actors, rawId);
  }
  return null;
}

/**
 * Разрешить актора с приоритетом токена (поддерживает межсценовый поиск `game.scenes.get(sceneId)?.tokens?.get(tokenId)`).
 * Если задан `tokenUuid`, `tokenId` или `actorUuid` с `.Token.`, НИКОГДА не откатывается к прототипу.
 */
export function resolveTokenActor({
  tokenUuid = "",
  actorUuid = "",
  actorId = "",
  sceneId = "",
  tokenId = ""
} = {}) {
  const tu = String(tokenUuid || "").trim();
  const tid = String(tokenId || "").trim();
  const sid = String(sceneId || "").trim();
  const au = String(actorUuid || "").trim();
  const aid = String(actorId || "").trim();

  if (tu) {
    if (tu.includes(".Token.")) return _resolveTokenUuidStrict(tu);
    // Явно переданный tokenUuid без .Token. — пробуем fromUuidSync, без отката к прототипу actorId
    if (typeof globalThis.fromUuidSync === "function") {
      try {
        const doc = globalThis.fromUuidSync(tu);
        if (doc) return _unwrapActor(doc);
      } catch { /* ignore */ }
    }
    return null;
  }

  if (tid) {
    const tok = _lookupTokenOnScene(sid, tid);
    return tok ? _unwrapActor(tok) : null;
  }

  if (au) {
    return resolveActor({ uuid: au, id: aid });
  }

  if (aid) {
    return resolveActor({ id: aid });
  }

  return null;
}
