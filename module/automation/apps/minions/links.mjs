// module/automation/apps/minions/links.mjs
// Привязка / отвязка миньонов (Owner ↔ Minion), резолв по UUID и безопасная очистка удалённых ссылок.

import {
  MODULE_ID,
  isActiveGM,
  setFlag,
  getAutoFlag
} from "../../core/utils.mjs";
import {
  canEditActor,
  resolveActorByUuid,
  actorInstanceKey
} from "../../core/actor-access.mjs";

export const MASTIFF_NAME_RE = /кибер[- ]?мастиф|cyber[- ]?mastiff|\bmastiff\b|мастиф/i;
export const BEAST_NAME_RE = /бритвокрыл|адский паук|когтистый дьявол|кхимера|бхаргези|razorwing|hellspider|clawed fiend|khymera|barghesi|завр|дракон|карнозавр|мегазавр|раптор|зверь|хищник|волк|медведь|конь|скакун|ящер|beast|saurian|dragon|carnosaur|raptor|hound|mount|pteranodon/i;

export const ROLE_LABELS = {
  mastiff: "Кибермастиф",
  beast: "Зверь",
  bodyguard: "Телохранитель",
  scout: "Разведчик",
  gunner: "Стрелок",
  minion: "Миньон"
};

export function normalizeMinionEntry(raw) {
  if (!raw || typeof raw !== "object") return null;
  const uuid = String(raw.uuid || "").trim();
  if (!uuid) return null;
  const role = String(raw.role || (raw.isMastiff ? "mastiff" : (raw.isBeast ? "beast" : "minion"))).trim() || "minion";
  const isMastiff = Boolean(raw.isMastiff || role === "mastiff" || MASTIFF_NAME_RE.test(String(raw.alias || "")));
  const isBeast = Boolean(raw.isBeast || role === "beast" || (!isMastiff && BEAST_NAME_RE.test(String(raw.alias || ""))));
  return {
    uuid,
    alias: String(raw.alias || "").trim(),
    role: isMastiff && role === "minion" ? "mastiff" : (isBeast && role === "minion" ? "beast" : role),
    initiativeSync: raw.initiativeSync !== false,
    isMastiff,
    isBeast
  };
}

export function docMatchesUuid(doc, targetUuid) {
  if (!doc || !targetUuid) return false;
  const target = String(targetUuid).trim();
  if (!target) return false;
  const docUuid = String(doc.uuid || "").trim();
  const tokUuid = String(doc.token?.uuid || "").trim();
  if (docUuid && docUuid === target) return true;
  if (tokUuid && tokUuid === target) return true;
  if (target.includes(".Token.") || docUuid.includes(".Token.")) return false;
  const docId = String(doc.id || doc._id || "").trim();
  return Boolean(docId && (target === docId || target === `Actor.${docId}`));
}

function uuidToPseudoDoc(uuid) {
  const u = String(uuid || "").trim();
  if (!u) return null;
  if (u.includes(".Token.")) {
    const mTok = u.match(/^(.+\.Token\.[^.]+)\.Actor\.[^.]+$/);
    return mTok ? { uuid: u, token: { uuid: mTok[1] } } : { uuid: u };
  }
  const id = u.startsWith("Actor.") ? u.slice(6) : u;
  return { uuid: u.startsWith("Actor.") ? u : `Actor.${id}`, id };
}

export function isSameActorReference(ownerActor, candidateUuid) {
  if (!ownerActor || !candidateUuid) return false;
  const cand = String(candidateUuid).trim();
  if (!cand) return false;
  const ownerUuid = String(ownerActor.uuid || "").trim();
  const ownerTokUuid = String(ownerActor.token?.uuid || "").trim();
  const ownerId = String(ownerActor.id || ownerActor._id || "").trim();
  if (ownerUuid && cand === ownerUuid) return true;
  if (ownerTokUuid && cand === ownerTokUuid) return true;
  // Два разных несвязанных токена одного прототипа имеют разные .Token. UUID — это разные акторы.
  if (ownerUuid.includes(".Token.") && cand.includes(".Token.")) return false;
  if (ownerId && (cand === ownerId || cand === `Actor.${ownerId}`)) return true;
  if (ownerId && !ownerUuid.includes(".Token.") && cand.endsWith(`.Actor.${ownerId}`)) return true;
  return false;
}

export function findResolvedDocForLink(link, resolvedMinionDocs) {
  if (!Array.isArray(resolvedMinionDocs) || !link) return null;
  // Сначала точное совпадение UUID (критично для двух несвязанных кибермастифов с общим id прототипа)
  for (const raw of resolvedMinionDocs) {
    const doc = raw?.actor ?? raw;
    if (!doc) continue;
    const rawUuid = String(raw?.uuid || "").trim();
    const docUuid = String(doc.uuid || "").trim();
    const tokUuid = String(doc.token?.uuid || "").trim();
    if ((rawUuid && rawUuid === link.uuid) || (docUuid && docUuid === link.uuid) || (tokUuid && tokUuid === link.uuid)) {
      return doc;
    }
  }
  if (link.uuid.includes(".Token.")) return null;
  for (const raw of resolvedMinionDocs) {
    const doc = raw?.actor ?? raw;
    if (!doc) continue;
    const docId = String(doc.id || doc._id || "");
    if (docId && (link.uuid === docId || link.uuid === `Actor.${docId}`)) {
      return doc;
    }
  }
  return null;
}

/**
 * Прочитать список привязанных миньонов из флага `warhammer-dbc.minions`
 * (с фоллбэком на legacy `warhammer-dbc-automation`).
 * @returns {Array<{ uuid: string, alias: string, role: string, initiativeSync: boolean, isMastiff: boolean, isBeast: boolean }>}
 */
export function getLinkedMinions(ownerActor) {
  const raw = getAutoFlag(ownerActor, "minions");
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    const norm = normalizeMinionEntry(item);
    if (norm) out.push(norm);
  }
  return out;
}

/**
 * Привязать миньона к хозяину. Проверяет права, запрещает дубликаты (через docMatchesUuid) и самопривязку.
 */
export async function linkMinion(ownerActor, { uuid, alias = "", role = "minion", initiativeSync = true, isMastiff = false, isBeast = false, doc = null } = {}) {
  const existing = getLinkedMinions(ownerActor);
  if (!ownerActor) {
    return { ok: false, reason: "no-owner", minions: existing };
  }
  if (!canEditActor(ownerActor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для изменения списка миньонов «${ownerActor.name}».`);
    return { ok: false, reason: "no-permission", minions: existing };
  }
  const cleanUuid = String(uuid || "").trim();
  if (!cleanUuid) {
    return { ok: false, reason: "invalid-uuid", minions: existing };
  }
  if (isSameActorReference(ownerActor, cleanUuid)) {
    return { ok: false, reason: "self-link", minions: existing };
  }

  const candDoc = doc || uuidToPseudoDoc(cleanUuid);
  const isDuplicate = existing.some(m =>
    m.uuid === cleanUuid
    || docMatchesUuid(candDoc, m.uuid)
    || docMatchesUuid(uuidToPseudoDoc(m.uuid), cleanUuid)
  );
  if (isDuplicate) {
    return { ok: false, reason: "duplicate", minions: existing };
  }

  const entry = normalizeMinionEntry({
    uuid: cleanUuid,
    alias,
    role,
    initiativeSync,
    isMastiff,
    isBeast
  });
  const updated = [...existing, entry];
  await setFlag(ownerActor, MODULE_ID, "minions", updated);
  return { ok: true, entry, minions: updated };
}

/**
 * Отвязать миньона от хозяина по UUID.
 */
export async function unlinkMinion(ownerActor, uuid) {
  const existing = getLinkedMinions(ownerActor);
  if (!ownerActor) {
    return { ok: false, reason: "no-owner", minions: existing };
  }
  if (!canEditActor(ownerActor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для отвязки миньонов «${ownerActor.name}».`);
    return { ok: false, reason: "no-permission", minions: existing };
  }
  const cleanUuid = String(uuid || "").trim();
  if (!cleanUuid || !existing.some(m => m.uuid === cleanUuid)) {
    return { ok: false, reason: "not-found", minions: existing };
  }
  const updated = existing.filter(m => m.uuid !== cleanUuid);
  await setFlag(ownerActor, MODULE_ID, "minions", updated);
  return { ok: true, removedUuid: cleanUuid, minions: updated };
}

/**
 * Переключить синхронизацию инициативы для конкретного привязанного миньона.
 */
export async function setMinionInitiativeSync(ownerActor, uuid, enabled) {
  const existing = getLinkedMinions(ownerActor);
  if (!ownerActor) {
    return { ok: false, reason: "no-owner", minions: existing };
  }
  if (!canEditActor(ownerActor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для изменения настроек миньонов «${ownerActor.name}».`);
    return { ok: false, reason: "no-permission", minions: existing };
  }
  const cleanUuid = String(uuid || "").trim();
  let found = false;
  const updated = existing.map(m => {
    if (m.uuid !== cleanUuid) return m;
    found = true;
    return { ...m, initiativeSync: Boolean(enabled) };
  });
  if (!found) return { ok: false, reason: "not-found", minions: existing };
  await setFlag(ownerActor, MODULE_ID, "minions", updated);
  return { ok: true, minions: updated };
}

/**
 * Изменить роль привязанного миньона (синхронно обновляет флаги `isMastiff` / `isBeast`).
 */
export async function setMinionRole(ownerActor, uuid, role) {
  const existing = getLinkedMinions(ownerActor);
  if (!ownerActor) {
    return { ok: false, reason: "no-owner", minions: existing };
  }
  if (!canEditActor(ownerActor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для изменения роли миньонов «${ownerActor.name}».`);
    return { ok: false, reason: "no-permission", minions: existing };
  }
  const cleanUuid = String(uuid || "").trim();
  const cleanRole = Object.prototype.hasOwnProperty.call(ROLE_LABELS, role) ? role : "minion";
  let found = false;
  const updated = existing.map(m => {
    if (m.uuid !== cleanUuid) return m;
    found = true;
    return {
      ...m,
      role: cleanRole,
      isMastiff: cleanRole === "mastiff",
      isBeast: cleanRole === "beast"
    };
  });
  if (!found) return { ok: false, reason: "not-found", minions: existing };
  await setFlag(ownerActor, MODULE_ID, "minions", updated);
  return { ok: true, role: cleanRole, minions: updated };
}

/**
 * Разрешить документ актора по UUID (работает для Actor.<id> и несвязанных Scene.<s>.Token.<t>.Actor.<id>).
 * Сначала использует единый `resolveActorByUuid`, при необходимости добирает через async `fromUuid`
 * и `canvas.tokens.placeables` (никогда не откатываясь на прототип для `.Token.` UUID).
 */
export async function resolveMinionActor(uuid) {
  const cleanUuid = String(uuid || "").trim();
  if (!cleanUuid) return null;
  const syncHit = resolveActorByUuid(cleanUuid);
  if (syncHit) return syncHit;
  if (typeof globalThis.fromUuid === "function") {
    try {
      const doc = await globalThis.fromUuid(cleanUuid);
      if (doc) return doc.actor ?? doc;
    } catch {
      // Фоллбэк ниже
    }
  }
  if (cleanUuid.includes(".Token.")) {
    const placeables = globalThis.canvas?.tokens?.placeables || [];
    for (const tok of placeables) {
      if (tok?.actor?.uuid === cleanUuid || tok?.document?.uuid === cleanUuid || tok?.document?.actor?.uuid === cleanUuid) {
        return tok.actor ?? tok.document?.actor ?? null;
      }
    }
  }
  return null;
}

function isTokenDocumentLike(doc) {
  if (!doc) return false;
  const docName = String(doc.documentName || doc.constructor?.documentName || "");
  if (docName === "Token") return true;
  const uuid = String(doc.uuid || "");
  if (/\.Token\.[^.]+$/.test(uuid)) return true;
  if ("actorLink" in doc) return true;
  return false;
}

/**
 * Проверить, указывает ли привязка `linkUuid` на удалённый документ (безопасно для unlinked-токенов:
 * удаление unlinked TokenDocument никогда не срабатывает на общий прототип `Actor.<actorId>`).
 */
export function linkMatchesDeletedDoc(deletedDoc, linkUuid) {
  if (!deletedDoc || !linkUuid) return false;
  const link = String(linkUuid).trim();
  if (!link) return false;

  const isTokDoc = isTokenDocumentLike(deletedDoc);
  const rawUuid = String(deletedDoc.uuid || "").trim();

  if (isTokDoc) {
    if (!deletedDoc.actorLink) {
      // Несвязанный токен: ТОЛЬКО собственные UUID этого токена, НИКОГДА не прототип Actor.<actorId>!
      const tokActorUuid = String(deletedDoc.actor?.uuid || "").trim();
      const synthUuid = (rawUuid && deletedDoc.actorId) ? `${rawUuid}.Actor.${deletedDoc.actorId}` : "";
      if (rawUuid && (link === rawUuid || link.startsWith(`${rawUuid}.Actor.`))) return true;
      if (tokActorUuid && link === tokActorUuid) return true;
      if (synthUuid && link === synthUuid) return true;
      return false;
    }
    // Связанный токен удалён со сцены — сам мировой Actor ещё существует; чистим только точную ссылку на сам токен.
    return Boolean(rawUuid && link === rawUuid);
  }

  // Удалён Actor: проверяем, синтетический ли это токен-актор
  if (deletedDoc.isToken || rawUuid.includes(".Token.")) {
    const tokUuid = String(deletedDoc.token?.uuid || "").trim();
    if (rawUuid && link === rawUuid) return true;
    if (tokUuid && (link === tokUuid || link.startsWith(`${tokUuid}.Actor.`))) return true;
    return false;
  }

  // Удалён мировой Actor
  const docId = String(deletedDoc.id || deletedDoc._id || "").trim();
  if (rawUuid && link === rawUuid) return true;
  if (docId && (link === docId || link === `Actor.${docId}`)) return true;
  return docMatchesUuid(deletedDoc, link);
}

function collectAllOwnerActors() {
  const owners = new Map();
  const addOwner = (actor) => {
    if (!actor) return;
    const key = actorInstanceKey(actor) || actor;
    if (!owners.has(key)) owners.set(key, actor);
  };

  const actors = globalThis.game?.actors;
  if (actors) {
    const list = Array.isArray(actors) ? actors : (Array.isArray(actors.contents) ? actors.contents : [...actors]);
    for (const a of list) addOwner(a);
  }

  const scenes = globalThis.game?.scenes;
  if (scenes) {
    const sceneList = Array.isArray(scenes) ? scenes : (Array.isArray(scenes.contents) ? scenes.contents : [...scenes]);
    for (const sc of sceneList) {
      const toks = sc?.tokens;
      if (!toks) continue;
      const tokList = Array.isArray(toks) ? toks : (Array.isArray(toks.contents) ? toks.contents : [...toks]);
      for (const tokDoc of tokList) {
        if (!tokDoc || tokDoc.actorLink) continue;
        if (tokDoc.actor) addOwner(tokDoc.actor);
      }
    }
  }

  return [...owners.values()];
}

let _cleanupHooksRegistered = false;
const _pruneChains = new Map();

function enqueueOwnerPrune(owner, fn) {
  const key = String(owner?.uuid || owner?.id || "").trim();
  if (!key) return Promise.resolve().then(fn);
  const prev = _pruneChains.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  const tracked = next.catch(() => {}).finally(() => {
    if (_pruneChains.get(key) === tracked) _pruneChains.delete(key);
  });
  _pruneChains.set(key, tracked);
  return next;
}

/**
 * Очистить устаревшие ссылки на удалённого актора/токена из списков миньонов всех мировых акторов
 * и непривязанных токенов-хозяев на всех сценах.
 * Сериализовано по `owner.uuid` с повторным чтением флага внутри критической секции,
 * чтобы одновременное удаление нескольких токенов не теряло правки друг друга.
 */
export async function pruneDeletedMinionLinks(deletedDoc) {
  if (!deletedDoc || !isActiveGM()) return 0;
  const owners = collectAllOwnerActors();
  if (!owners.length) return 0;

  let pruned = 0;
  for (const owner of owners) {
    pruned += await enqueueOwnerPrune(owner, async () => {
      const links = getLinkedMinions(owner);
      if (!links.length) return 0;
      const kept = links.filter(m => !linkMatchesDeletedDoc(deletedDoc, m.uuid));
      if (kept.length === links.length) return 0;
      await setFlag(owner, MODULE_ID, "minions", kept);
      return links.length - kept.length;
    });
  }
  return pruned;
}

// За время ожидания очереди сам владелец мог исчезнуть из мира.
function removedOwner(owner) {
  if (owner.isToken) {
    const token = owner.token;
    return !!token?.parent?.tokens?.has && !token.parent.tokens.has(token.id);
  }
  const actors = globalThis.game?.actors;
  return !!actors?.has && !actors.has(owner.id);
}

let _pendingDeletes = [];
let _deleteFlushTimer = 0;

async function flushPendingMinionPrunes() {
  const docs = _pendingDeletes;
  _pendingDeletes = [];
  if (!docs.length || !isActiveGM()) return 0;
  const owners = collectAllOwnerActors();
  if (!owners.length) return 0;

  let pruned = 0;
  for (const owner of owners) {
    // Быстрый предчек до очереди: пропускаем актёров без привязанных миньонов
    const quickLinks = getLinkedMinions(owner);
    if (!quickLinks.length) continue;
    pruned += await enqueueOwnerPrune(owner, async () => {
      if (removedOwner(owner)) return 0;
      const links = getLinkedMinions(owner);
      if (!links.length) return 0;
      const kept = links.filter(m => !docs.some(d => linkMatchesDeletedDoc(d, m.uuid)));
      if (kept.length === links.length) return 0;
      try {
        await setFlag(owner, MODULE_ID, "minions", kept);
      } catch (error) {
        // Удаление могло завершиться между чтением и ответом сервера.
        if (!removedOwner(owner)) console.error("DBC | Не удалось обновить список миньонов", owner.uuid, error);
        return 0;
      }
      return links.length - kept.length;
    });
  }
  return pruned;
}

function schedulePruneDeletedMinionLink(doc) {
  if (!doc || !isActiveGM()) return;
  _pendingDeletes.push(doc);
  if (_deleteFlushTimer) return;
  _deleteFlushTimer = setTimeout(() => {
    _deleteFlushTimer = 0;
    void flushPendingMinionPrunes();
  }, 60);
}

/**
 * Зарегистрировать глобальные хуки очистки устаревших ссылок миньонов на `deleteActor`/`deleteToken`.
 * Массовое удаление токенов схлопывается в один 60мс батч (вместо K полных проходов по миру).
 */
export function registerMinionCleanupHooks() {
  if (_cleanupHooksRegistered || typeof globalThis.Hooks?.on !== "function") return;
  _cleanupHooksRegistered = true;
  globalThis.Hooks.on("deleteActor", schedulePruneDeletedMinionLink);
  globalThis.Hooks.on("deleteToken", schedulePruneDeletedMinionLink);
}
