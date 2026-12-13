// module/sheets/actor/relations-context.mjs
// Сборка контекста вкладки «СВЯЗИ» для листа персонажа (в т. ч. быстрый допуск НПС для ГМа).

import {
  RELATION_KINDS,
  PERSONAL_RELATION_KINDS,
  TRUST_SCALE,
  linkKindMeta,
  npcStatusMeta,
  trustLabel,
  formatTrustSigned,
  clampAffinity,
  affinityLabel,
  affinityColor,
  formatAffinitySigned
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
    const k = r.link.bondScope === "personal" ? `p:${r.link.personalKind || "colleague"}` : r.link.kind;
    countByKind[k] = (countByKind[k] || 0) + 1;
  }

  const cards = rawList.map(({ link, otherId, direction }) => {
    const other = resolveNodeProfile(otherId, reg, user);
    const isPersonal = link.bondScope === "personal";
    const km = linkKindMeta(link);
    const st = npcStatusMeta(other.status);
    const rawLink = reg.links.find(x => x.id === link.id) || link;
    const canEdit = canUserWriteLink(link.fromId, link.toId, reg, user, rawLink);
    const aff = clampAffinity(link.affinity ?? 0);
    const score = isPersonal ? aff : link.trust;
    return {
      id: link.id,
      otherId,
      otherName: other.name,
      otherImg: other.img,
      otherRole: other.role,
      otherFaction: other.faction,
      otherSub: [other.role, other.faction].filter(Boolean).join(" · "),
      otherIsParty: other.isParty,
      otherIsFaction: other.isFaction,
      otherScope: other.knownScope,
      otherIsVisible: other.knownScope !== "none",
      canQuickVis: isGM && !other.isParty && !other.isFaction,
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
      showStatusBadge: !other.isFaction && other.status !== "alive",
      isPersonal,
      kind: isPersonal ? `p:${link.personalKind || "colleague"}` : link.kind,
      kindLabel: isPersonal ? `Личная · ${km.label}` : km.label,
      kindColor: km.color,
      kindIcon: km.icon,
      trust: link.trust,
      affinity: aff,
      trustLabel: isPersonal ? affinityLabel(aff) : trustLabel(link.trust),
      trustText: isPersonal ? formatAffinitySigned(aff) : formatTrustSigned(link.trust),
      trustCls: score > 0 ? "is-pos" : (score < 0 ? "is-neg" : "is-zero"),
      affinityColor: affinityColor(aff),
      affinityPct: Math.round((aff + 100) / 2),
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
      hiddenByFilter: activeFilter !== "all" && (isPersonal ? `p:${link.personalKind || "colleague"}` : link.kind) !== activeFilter
    };
  }).sort((a, b) => Number(b.gmHidden) - Number(a.gmHidden) || (b.trust - a.trust) || a.otherName.localeCompare(b.otherName, "ru"));

  const targets = getLinkableTargetsFor(actor.id, reg, user);
  const canAdd = isGM || Boolean(hasOwnerPerm(actor, user));
  const isNpcSelf = isGM && !actor.hasPlayerOwner;
  const selfKn = reg.knownNpcs[actor.id] || null;
  const selfScope = selfKn?.scope || "none";

  const allKindFilters = [
    ...RELATION_KINDS.map(k => ({
      ...k,
      count: countByKind[k.key] || 0,
      active: k.key === activeFilter
    })),
    ...PERSONAL_RELATION_KINDS.map(k => {
      const fKey = `p:${k.key}`;
      return {
        ...k,
        key: fKey,
        label: `♦ ${k.label}`,
        count: countByKind[fKey] || 0,
        active: fKey === activeFilter
      };
    })
  ];

  return {
    isGM,
    total: cards.length,
    cards,
    activeFilter,
    kindFilters: allKindFilters,
    activeKindFilters: allKindFilters.filter(k => !cards.length || k.count > 0 || k.active),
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
