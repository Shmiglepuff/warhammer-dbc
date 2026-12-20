// module/apps/relations/queries.mjs
// Кэшированное чтение реестра связей, права доступа, видимость и безопасные профили узлов.

import {
  FACTION_TYPE_MAP,
  DEFAULT_FACTION_IMG,
  isFactionNodeId,
  isAliasNodeId,
  normalizeLinkVisibility
} from "../../constants/relations.mjs";
import { hasOwnerPerm } from "../../helpers/socket-auth.mjs";
import { _registerRelationsCacheInvalidator } from "./boot.mjs";
import {
  NS,
  RELATIONS_SETTING,
  DEFAULT_ACTOR_IMG,
  emptyRelationsRegistry,
  resolveActorPortrait,
  _actorImg,
  _isPartyActor,
  baseActorIdOf,
  sanitizeRelationsRegistry
} from "./sanitize.mjs";

let _relCacheRaw = null;
let _relCacheVal = null;

/** Сбрасывает кэш реестра связей (вызывается при изменении настройки и перед записью). */
export function invalidateRelationsCache() {
  _relCacheRaw = null;
  _relCacheVal = null;
}
_registerRelationsCacheInvalidator(invalidateRelationsCache);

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
    return emptyRelationsRegistry();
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

function _canUserSeeBaseActor(actorId, registry, user) {
  if (!actorId) return false;
  const actor = globalThis.game?.actors?.get?.(actorId) || null;
  if (actor && (hasOwnerPerm(actor, user) || _isPartyActor(actor))) return true;
  const kn = registry?.knownNpcs?.[actorId];
  if (kn && isNpcKnownToActor(kn, "", user)) return true;
  return false;
}

/** Проверяет, видим ли узел (персонаж, НПС, токен-копия или фракция) данному пользователю. */
export function canUserSeeNode(nodeId, registry, user = globalThis.game?.user) {
  if (!user || !nodeId) return false;
  if (user.isGM) return true;
  if (isFactionNodeId(nodeId)) {
    return isFactionVisibleToUser(registry?.factions?.[nodeId], "", user);
  }
  if (Array.isArray(registry?.hiddenNodes) && registry.hiddenNodes.includes(nodeId)) {
    return false;
  }
  if (isAliasNodeId(nodeId)) {
    const alias = registry?.aliases?.[nodeId];
    if (!alias || alias.hidden) return false;
    return _canUserSeeBaseActor(alias.actorId, registry, user);
  }
  return _canUserSeeBaseActor(nodeId, registry, user);
}

/** Проверяет, видна ли конкретная связь данному пользователю (учитывая «Только ГМ» и «Тайный пакт» сторон). */
export function canUserSeeLink(link, registry, user = globalThis.game?.user) {
  if (!link || !user) return false;
  if (user.isGM) return true;
  const vis = normalizeLinkVisibility(link.visibility, Boolean(link.gmHidden));
  if (vis === "gm") return false;
  if (vis === "participants") {
    const g = globalThis.game;
    const fromAid = baseActorIdOf(link.fromId, registry);
    const toAid = baseActorIdOf(link.toId, registry);
    const fromActor = fromAid ? (g?.actors?.get?.(fromAid) || null) : null;
    const toActor = toAid ? (g?.actors?.get?.(toAid) || null) : null;
    const isPartySide = Boolean(
      (fromActor && hasOwnerPerm(fromActor, user))
      || (toActor && hasOwnerPerm(toActor, user))
      || (link.createdBy && link.createdBy === user.id)
    );
    if (!isPartySide) return false;
    return canUserSeeNode(link.fromId, registry, user) && canUserSeeNode(link.toId, registry, user);
  }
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
  if (existing && normalizeLinkVisibility(existing.visibility, Boolean(existing.gmHidden)) === "gm") return false;

  const g = globalThis.game;
  const actorForNode = (nid) => {
    const aid = baseActorIdOf(nid, registry);
    return aid ? (g?.actors?.get?.(aid) || null) : null;
  };
  const fromActor = actorForNode(fromId);
  const toActor = actorForNode(toId);
  const ownsFrom = Boolean(fromActor && hasOwnerPerm(fromActor, user));
  const ownsTo = Boolean(toActor && hasOwnerPerm(toActor, user));

  const targetVisibleTo = (targetId, ownerNodeId) => {
    const ownerActorId = baseActorIdOf(ownerNodeId, registry);
    if (isFactionNodeId(targetId)) {
      return isFactionVisibleToUser(registry?.factions?.[targetId], ownerActorId, user);
    }
    if (Array.isArray(registry?.hiddenNodes) && registry.hiddenNodes.includes(targetId)) return false;
    if (isAliasNodeId(targetId)) {
      const alias = registry?.aliases?.[targetId];
      if (!alias || alias.hidden) return false;
    }
    const targetAid = baseActorIdOf(targetId, registry);
    if (!targetAid) return false;
    const otherActor = g?.actors?.get?.(targetAid) || null;
    if (otherActor && (_isPartyActor(otherActor) || hasOwnerPerm(otherActor, user))) return true;
    const kn = registry?.knownNpcs?.[targetAid];
    return Boolean(kn && isNpcKnownToActor(kn, ownerActorId, user));
  };

  if (existing) {
    const samePair = (fromId === existing.fromId && toId === existing.toId)
      || (fromId === existing.toId && toId === existing.fromId);
    if (!samePair) return false;
    const exFromActor = actorForNode(existing.fromId);
    const exToActor = actorForNode(existing.toId);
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

  if (!ownsFrom && !ownsTo) return false;
  const ownerId = ownsFrom ? fromId : toId;
  const otherId = ownsFrom ? toId : fromId;
  return targetVisibleTo(otherId, ownerId);
}

/** Возвращает публичный профиль узла (безопасен для игроков — без статблока НПС и секретов фракций). */
export function resolveNodeProfile(nodeId, registry = loadRelationsRegistry(), user = globalThis.game?.user) {
  const isGM = Boolean(user?.isGM);
  if (isFactionNodeId(nodeId)) {
    const fac = registry?.factions?.[nodeId] || null;
    const ft = FACTION_TYPE_MAP[fac?.type] || FACTION_TYPE_MAP.other;
    return {
      id: nodeId,
      actorId: "",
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
      isAlias: false,
      aliasTag: "",
      isHiddenNode: (fac?.scope || "none") === "none",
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
  if (isAliasNodeId(nodeId)) {
    const alias = registry?.aliases?.[nodeId] || null;
    const base = alias?.actorId
      ? resolveNodeProfile(alias.actorId, registry, user)
      : {
          id: nodeId, actorId: "", name: "Копия токена", img: DEFAULT_ACTOR_IMG,
          role: "", faction: "", status: "alive", publicNote: "", knownScope: "none",
          allowedActorIds: [], isParty: false, isFaction: false, canOpenSheet: false, hasActor: false, isHiddenNode: true
        };
    return {
      ...base,
      id: nodeId,
      actorId: alias?.actorId || base.actorId,
      isAlias: true,
      aliasTag: alias?.tag || "",
      isHiddenNode: Boolean(alias?.hidden) || (!base.isParty && base.knownScope === "none")
    };
  }
  const actor = globalThis.game?.actors?.get?.(nodeId) || null;
  const kn = registry?.knownNpcs?.[nodeId] || null;
  const canOpenSheet = Boolean(actor && (isGM || hasOwnerPerm(actor, user) || actor.testUserPermission?.(user, "OBSERVER")));
  const isParty = Boolean(actor && _isPartyActor(actor));
  const isKnownVisible = Boolean(kn && isNpcKnownToActor(kn, "", user));
  const canReadActorVisual = Boolean(isGM || canOpenSheet || isParty || isKnownVisible);
  const name = (isGM || canOpenSheet || isParty) ? (actor?.name || kn?.name || "Неизвестный") : (kn?.name || actor?.name || "Неизвестный");
  const img = canReadActorVisual
    ? resolveActorPortrait(actor, kn?.img || "")
    : resolveActorPortrait(null, kn?.img || "");
  const isExplicitlyHidden = Array.isArray(registry?.hiddenNodes) && registry.hiddenNodes.includes(nodeId);
  return {
    id: nodeId,
    actorId: nodeId,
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
    isAlias: false,
    aliasTag: "",
    isHiddenNode: isExplicitlyHidden || (!isParty && (kn?.scope || "none") === "none"),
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

/** Возвращает отфильтрованный реестр для текущего пользователя (игроку не отдаются `gmHidden`, чужие «Тайные пакты» и `gmNote`). */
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
  const aliases = {};
  for (const [id, al] of Object.entries(registry.aliases || {})) {
    if (isGM || canUserSeeNode(id, registry, user)) {
      aliases[id] = { ...al };
    }
  }
  const drawings = (registry.drawings || []).map(d => ({
    ...d,
    ...(Array.isArray(d.points) ? { points: d.points.map(p => [p[0], p[1]]) } : {})
  }));
  return {
    knownNpcs,
    factions,
    aliases,
    links,
    layout: { ...(registry.layout || {}) },
    hiddenNodes: isGM ? [...(registry.hiddenNodes || [])] : [],
    removedNodes: [...(registry.removedNodes || [])],
    drawings
  };
}

/** Связи, относящиеся к конкретному актёру (исходящие + входящие взаимные/видимые, включая его токен-копии). */
export function getActorRelations(actorId, user = globalThis.game?.user, registry = loadRelationsRegistry()) {
  const vis = getVisibleRegistry(user, registry);
  const out = [];
  const isExactAlias = isAliasNodeId(actorId);
  const matchesSide = (nid) => {
    if (nid === actorId) return true;
    if (!isExactAlias && isAliasNodeId(nid)) {
      return vis.aliases?.[nid]?.actorId === actorId;
    }
    return false;
  };
  for (const l of vis.links) {
    if (matchesSide(l.fromId)) {
      out.push({ link: l, otherId: l.toId, direction: "out" });
    } else if (matchesSide(l.toId) && (l.mutual || user?.isGM || (l.createdBy && l.createdBy === user?.id))) {
      out.push({ link: l, otherId: l.fromId, direction: l.mutual ? "mutual" : "in" });
    }
  }
  return out;
}
