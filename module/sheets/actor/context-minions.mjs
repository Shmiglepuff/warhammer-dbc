// module/sheets/actor/context-minions.mjs
// Синхронная сборка контекста вкладки «Свита и Миньоны» для листа персонажа (Node-тестируемая).

import { ROLE_LABELS, getLinkedMinions } from "../../automation/apps/minions/links.mjs";
import {
  homeworldMinionLoyaltyBonus,
  effectiveMinionLoyalty,
  validateZagonshchikPackLimits,
  evaluateExoditeBeastMinions
} from "../../automation/apps/minions/rules.mjs";
import { extractActiveConditions } from "../../automation/apps/minions/conditions-ui.mjs";
import { canEditActor, resolveActorByUuid } from "../../automation/core/actor-access.mjs";
import { getAutoFlag } from "../../automation/core/utils.mjs";

function resolveMinionSync(uuid) {
  const hit = resolveActorByUuid(uuid);
  if (hit) return hit;
  const clean = String(uuid || "").trim();
  if (clean.includes(".Token.")) {
    const placeables = globalThis.canvas?.tokens?.placeables || [];
    for (const tok of placeables) {
      if (tok?.actor?.uuid === clean || tok?.document?.uuid === clean || tok?.document?.actor?.uuid === clean) {
        return tok.actor ?? tok.document?.actor ?? null;
      }
    }
  }
  return null;
}

function findSceneTokenForMinion(doc, uuid) {
  if (doc?.token?.object) return doc.token.object;
  const active = doc?.getActiveTokens?.();
  if (Array.isArray(active) && active.length) return active[0];
  const placeables = globalThis.canvas?.tokens?.placeables || [];
  for (const tok of placeables) {
    if (!tok) continue;
    if (uuid && (tok.actor?.uuid === uuid || tok.document?.uuid === uuid)) return tok;
    if (doc?.id && !doc.isToken && tok.document?.actorLink !== false && tok.actor?.id === doc.id) return tok;
  }
  return null;
}

function isMinionInCombat(doc, uuid, combat) {
  if (!combat?.combatants) return false;
  const list = [...combat.combatants];
  return list.some(c => {
    if (uuid && (c.actor?.uuid === uuid || c.token?.uuid === uuid)) return true;
    if (doc?.uuid && (c.actor?.uuid === doc.uuid || c.token?.uuid === doc.uuid)) return true;
    if (doc?.token?.uuid && c.token?.uuid === doc.token.uuid) return true;
    if (doc?.id && !doc.isToken && !String(uuid || "").includes(".Token.") && c.token?.actorLink !== false) {
      return c.actorId === doc.id || c.actor?.id === doc.id;
    }
    return false;
  });
}

/**
 * Собрать контекст подвкладки «Свита и Миньоны» в листе персонажа.
 * Работает синхронно в getData() и безопасно вне Foundry (в Node-тестах).
 */
export function buildMinionsSheetContext(ownerActor, opts = {}) {
  const resolveDoc = typeof opts.resolveDoc === "function" ? opts.resolveDoc : resolveMinionSync;
  const combat = opts.combat !== undefined ? opts.combat : (globalThis.game?.combat ?? null);
  const links = getLinkedMinions(ownerActor);
  const canEdit = canEditActor(ownerActor);
  const resolvedPairs = links.map(link => ({ link, doc: resolveDoc(link.uuid) }));
  const resolvedDocs = resolvedPairs.map(p => p.doc).filter(Boolean);

  const validation = validateZagonshchikPackLimits(ownerActor, links, resolvedDocs);
  const exoditeInfo = evaluateExoditeBeastMinions(ownerActor, links, resolvedDocs);
  const highbornLoyalty = homeworldMinionLoyaltyBonus(ownerActor);
  const roleEntries = Object.entries(ROLE_LABELS);

  const cards = resolvedPairs.map(({ link, doc }) => {
    const woundsCur = Number(doc?.system?.wounds?.value ?? 0);
    const woundsMax = Number(doc?.system?.wounds?.max ?? 0);
    const crit = Number(doc?.system?.wounds?.critical ?? 0);
    const hpPct = woundsMax > 0 ? Math.max(0, Math.min(100, Math.round((woundsCur / woundsMax) * 100))) : 0;
    const conds = doc ? extractActiveConditions(doc) : [];
    const isDead = conds.some(c => c.key === "dead") || (doc && woundsMax > 0 && woundsCur <= 0 && crit > 0);
    const hpState = !doc ? "missing" : (isDead ? "dead" : (crit > 0 || hpPct <= 25 ? "crit" : (hpPct <= 55 ? "warn" : "ok")));

    const tokenObj = doc ? findSceneTokenForMinion(doc, link.uuid) : null;
    const inCombat = isMinionInCombat(doc, link.uuid, combat);
    const loyalty = highbornLoyalty > 0 ? effectiveMinionLoyalty(ownerActor, doc) : null;

    const exoEntry = exoditeInfo.beastEntries.find(b => b.uuid === link.uuid) || null;
    const savedExoItems = doc ? getAutoFlag(doc, "exoditeSuppressedItems") : null;
    const canRestoreExodite = Array.isArray(savedExoItems) && savedExoItems.length > 0 && canEditActor(doc);
    const canSuppressExodite = Boolean(exoEntry?.suppressedCount > 0 && canEditActor(doc));

    const currentRole = ROLE_LABELS[link.role] ? link.role : "minion";
    return {
      uuid: link.uuid,
      name: doc?.name || link.alias || link.uuid,
      img: doc?.img || "icons/svg/mystery-man.svg",
      missing: !doc,
      role: currentRole,
      roleLabel: ROLE_LABELS[currentRole] || "Миньон",
      roleOptions: roleEntries.map(([key, label]) => ({ key, label, selected: key === currentRole })),
      isMastiff: link.isMastiff || currentRole === "mastiff",
      isBeast: link.isBeast || currentRole === "beast",
      initiativeSync: link.initiativeSync !== false,
      woundsCur,
      woundsMax,
      crit,
      hpPct,
      hpState,
      conds,
      hasTokenOnScene: Boolean(tokenObj),
      inCombat,
      canRoll: Boolean(doc && canEditActor(doc)),
      loyalty,
      canSuppressExodite,
      suppressedLabel: exoEntry?.suppressedNames?.join(", ") || "",
      canRestoreExodite,
      savedExoditeCount: Array.isArray(savedExoItems) ? savedExoItems.length : 0
    };
  });

  const syncedCount = cards.filter(c => c.initiativeSync).length;
  const onSceneCount = cards.filter(c => c.hasTokenOnScene).length;

  return {
    count: cards.length,
    hasLinks: cards.length > 0,
    canEdit,
    hasCombat: Boolean(combat),
    syncedCount,
    onSceneCount,
    cards,
    validation,
    exoditeInfo,
    highbornLoyalty,
    showZagonBanner: Boolean(validation.isZagonshchik || validation.errors.length || validation.warnings.length),
    showExoditeBanner: Boolean(exoditeInfo.isExodite),
    showRuleBanners: Boolean(highbornLoyalty > 0 || validation.isZagonshchik || validation.errors.length || validation.warnings.length || exoditeInfo.isExodite)
  };
}
