// module/sheets/item/context-cyber.mjs
// Подготовка контекста блока «Киберзащита, Инфограждение и Ноосфера» на листе предмета.

import {
  ELECTRONIC_SECURITY_TIERS,
  SCRAPCODE_STATES
} from "../../constants/noosphere-hacking.mjs";
import {
  canItemBeInfoWarded,
  computeItemEffectiveWard,
  isCyberEligibleItem,
  normalizeItemCyber
} from "../../helpers/noosphere-hacking.mjs";

/** Заполнить context.itemCyber для технологических предметов. */
export function applyCyberContext(item, context) {
  if (!isCyberEligibleItem(item)) {
    context.itemCyber = null;
    return;
  }
  const cyber = normalizeItemCyber(context.system?.cyber);
  context.system.cyber = cyber;
  const wardCheck = canItemBeInfoWarded(item, item.parent || null);
  const effWard = computeItemEffectiveWard(item, item.parent || null, { attackKind: "scrapcode" });
  const scMeta = SCRAPCODE_STATES[cyber.scrapcode.state] || SCRAPCODE_STATES.none;
  const hasAlert = cyber.scrapcode.state !== "none" || cyber.scrapcode.residualEcho || cyber.hacked.active;
  const hasAny = hasAlert || cyber.infoWard > 0 || cyber.noosphereLinked || cyber.electronicSecurity !== "none";

  context.itemCyber = {
    eligible: true,
    canInfoWard: wardCheck.allowed,
    wardBlockedReason: wardCheck.reason,
    effectiveWardTotal: effWard.total,
    effectiveWardNotes: effWard.notes.join(" · "),
    hasAlert,
    hasAny,
    openByDefault: hasAlert || cyber.infoWard > 0 || cyber.noosphereLinked,
    scrapMeta: scMeta,
    isScrapActive: cyber.scrapcode.state !== "none",
    securityOptions: ELECTRONIC_SECURITY_TIERS.map(t => ({
      ...t,
      selected: t.key === cyber.electronicSecurity
    })),
    scrapOptions: Object.values(SCRAPCODE_STATES).map(s => ({
      ...s,
      selected: s.key === cyber.scrapcode.state
    }))
  };
}
