// module/sheets/actor/relations-context.mjs
// Сборка контекста вкладки «СВЯЗИ» для листа персонажа (в т. ч. быстрый допуск НПС для ГМа).

import {
  RELATION_KINDS,
  TRUST_SCALE,
  relationKindMeta,
  npcStatusMeta,
  trustLabel,
  formatTrustSigned
} from "../../constants/relations.mjs";
import { hasOwnerPerm } from "../../helpers/socket-auth.mjs";
import {
  loadRelationsRegistry,
  getActorRelations,
  getLinkableTargetsFor,
  resolveNodeProfile,
  canUserWriteLink
} from "../../apps/relations/store.mjs";

export function buildRelationsContext(actor, sheet = null) {
  const user = globalThis.game?.user;
  const isGM = Boolean(user?.isGM);
  const reg = loadRelationsRegistry();
  const rawList = getActorRelations(actor.id, user, reg);
  const activeFilter = sheet?._relKindFilter || "all";

  const countByKind = {};
  for (const r of rawList) {
    countByKind[r.link.kind] = (countByKind[r.link.kind] || 0) + 1;
  }

  const cards = rawList.map(({ link, otherId, direction }) => {
    const other = resolveNodeProfile(otherId, reg, user);
    const km = relationKindMeta(link.kind);
    const st = npcStatusMeta(other.status);
    const rawLink = reg.links.find(x => x.id === link.id) || link;
    const canEdit = canUserWriteLink(link.fromId, link.toId, reg, user, rawLink);
    return {
      id: link.id,
      otherId,
      otherName: other.name,
      otherImg: other.img,
      otherRole: other.role,
      otherFaction: other.faction,
      otherSub: [other.role, other.faction].filter(Boolean).join(" · "),
      otherIsParty: other.isParty,
      otherScope: other.knownScope,
      otherIsVisible: other.knownScope !== "none",
      canQuickVis: isGM && !other.isParty,
      quickVisTip: other.knownScope === "all"
        ? "НПС виден всем игрокам (клик — скрыть)"
        : (other.knownScope === "selected"
          ? `НПС виден ${other.allowedActorIds.length} ПК (клик — открыть всем)`
          : "НПС скрыт от игроков (клик — открыть всем)"),
      otherPublicNote: other.publicNote,
      canOpenSheet: other.canOpenSheet,
      status: other.status,
      statusLabel: st.label,
      statusColor: st.color,
      statusIcon: st.icon,
      showStatusBadge: other.status !== "alive",
      kind: link.kind,
      kindLabel: km.label,
      kindColor: km.color,
      kindIcon: km.icon,
      trust: link.trust,
      trustLabel: trustLabel(link.trust),
      trustText: formatTrustSigned(link.trust),
      trustCls: link.trust > 0 ? "is-pos" : (link.trust < 0 ? "is-neg" : "is-zero"),
      trustPips: TRUST_SCALE.map(t => ({
        val: t.val,
        label: t.label,
        text: formatTrustSigned(t.val),
        on: t.val === link.trust,
        cls: t.val > 0 ? "is-pos" : (t.val < 0 ? "is-neg" : "is-zero")
      })),
      label: link.label,
      note: link.note,
      gmNote: isGM ? link.gmNote : "",
      mutual: link.mutual,
      gmHidden: isGM && link.gmHidden,
      direction,
      canEdit,
      hiddenByFilter: activeFilter !== "all" && link.kind !== activeFilter
    };
  }).sort((a, b) => Number(b.gmHidden) - Number(a.gmHidden) || (b.trust - a.trust) || a.otherName.localeCompare(b.otherName, "ru"));

  const targets = getLinkableTargetsFor(actor.id, reg, user);
  const canAdd = isGM || Boolean(hasOwnerPerm(actor, user));
  const isNpcSelf = isGM && !actor.hasPlayerOwner;
  const selfKn = reg.knownNpcs[actor.id] || null;
  const selfScope = selfKn?.scope || "none";

  return {
    isGM,
    total: cards.length,
    cards,
    activeFilter,
    kindFilters: RELATION_KINDS.map(k => ({
      ...k,
      count: countByKind[k.key] || 0,
      active: k.key === activeFilter
    })),
    activeKindFilters: RELATION_KINDS
      .map(k => ({ ...k, count: countByKind[k.key] || 0, active: k.key === activeFilter }))
      .filter(k => !cards.length || k.count > 0 || k.active),
    canAdd,
    availableTargetsCount: targets.length,
    isNpcSelf,
    selfScope,
    selfAllowedCount: selfKn?.allowedActorIds?.length || 0,
    selfRole: selfKn?.role || actor.system?.archetype || "",
    selfFaction: selfKn?.faction || actor.system?.lineageOrigin || "",
    knownTotal: Object.values(reg.knownNpcs || {}).filter(k => k && k.scope !== "none").length
  };
}
