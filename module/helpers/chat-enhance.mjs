// module/helpers/chat-enhance.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Warhammer DBC — Тонкий фасад системы отображения чата (Imperial Vox-Log v4).
//  Циферблат использует светящееся кольцо `.wh-vx-dial-rim` (dom-builders.mjs).
// ═══════════════════════════════════════════════════════════════════════════

import { classifyChatContent } from "./chat-enhance/classify.mjs";
import {
  upgradeDamageAppliedCard,
  upgradeRollVerdict,
  upgradeShieldCard
} from "./chat-enhance/cards-combat.mjs";
import {
  upgradeFateCard,
  upgradeNightCard,
  upgradePathCard,
  upgradePossCard,
  upgradeTarotCard,
  upgradeVeilCard,
  upgradeWarpCard
} from "./chat-enhance/cards-powers.mjs";
import {
  foldSecondaryInfoCard,
  upgradeCraftCard,
  upgradeHackCard,
  upgradeProtectorateCard
} from "./chat-enhance/cards-misc.mjs";

export {
  CHAT_CATEGORIES,
  resolveSpeakerTokenImage,
  classifyChatContent,
  parseRollVerdict,
  parseShieldTelemetry
} from "./chat-enhance/classify.mjs";

/**
 * Визуальное улучшение DOM-узла чат-сообщения (.chat-message).
 * Идемпотентно — безопасно вызывать при каждом renderChatMessageHTML.
 */
export function enhanceChatMessage(root, message = null) {
  if (!root || typeof root.querySelector !== "function") return;
  if (root.dataset.whVx === "1") return;
  root.dataset.whVx = "1";

  const content = root.querySelector(".message-content");
  const flavor = root.querySelector(".flavor-text");
  const info = classifyChatContent({
    html: `${flavor?.innerHTML || ""} ${content?.innerHTML || ""}`,
    text: `${flavor?.textContent || ""} ${content?.textContent || ""}`,
    classes: [...root.classList]
  });

  root.classList.add("wh-vx-msg");
  root.dataset.whCat = info.cat;
  root.dataset.whTone = info.tone;

  // 1. Все специализированные карточки
  for (const sh of root.querySelectorAll(".wh-shield-msg")) upgradeShieldCard(sh);
  for (const nl of root.querySelectorAll(".wh-nl-card")) upgradeNightCard(nl);
  for (const dp of root.querySelectorAll(".wh-dp-card")) upgradeFateCard(dp);
  for (const cr of root.querySelectorAll(".wh-craft-msg")) upgradeCraftCard(cr);
  for (const hk of root.querySelectorAll(".wh-cog-hackmsg")) upgradeHackCard(hk);
  for (const pt of root.querySelectorAll(".wh-path-card")) upgradePathCard(pt);
  for (const ps of root.querySelectorAll(".wh-poss-card")) upgradePossCard(ps);
  // В possession.mjs карточка идёт через flavor, а сам d100 в .message-content > .dice-roll — прячем дубль в «кубы».
  if (flavor?.querySelector(".wh-poss-card .wh-vx-well")) {
    const dupRoll = content?.querySelector(":scope > .dice-roll");
    if (dupRoll && !dupRoll.closest("details")) {
      const det = document.createElement("details");
      det.className = "wh-vx-fold";
      det.innerHTML = `<summary><span>кубы</span></summary>`;
      dupRoll.replaceWith(det);
      det.append(dupRoll);
    }
  }
  for (const vl of root.querySelectorAll(".wh-veil-chat")) upgradeVeilCard(vl);
  for (const wp of root.querySelectorAll(".wh-warp-card")) upgradeWarpCard(wp);
  for (const tr of root.querySelectorAll(".wh-tarot-reading")) upgradeTarotCard(tr);
  for (const pr of root.querySelectorAll(".wh-chat-card")) upgradeProtectorateCard(pr);

  // 2. Карточки бросков, применённого урона и инфо-карточки (.wh-roll-result)
  for (const rr of root.querySelectorAll(".wh-roll-result")) {
    // Карточки варп-путешествия (.wh-warp-card) уже пересобраны upgradeWarpCard() — не дублируем
    if (rr.dataset.whVxWarp === "1" || rr.classList.contains("wh-warp-card")) continue;
    // Карточки ГМ-консоли (.gmc-card) имеют собственный заголовок .gmc-card-head и тело .gmc-card-body
    if (rr.classList.contains("gmc-card")) continue;
    const headTxt = (rr.querySelector(".roll-header")?.textContent || "").trim();
    const isDmgApplied = Boolean(rr.querySelector(".dmg-absorption-detail"))
      || (/^(?:урон|залп)\s*→/i.test(headTxt) && !rr.querySelector(".cc-res"));
    if (isDmgApplied) {
      upgradeDamageAppliedCard(rr);
    } else if (rr.querySelector(":scope > .cc-res")) {
      upgradeRollVerdict(rr, message, info.cat);
    } else {
      rr.classList.add("wh-vx-info");
      foldSecondaryInfoCard(rr, message, info.cat);
    }
  }

  // 3. Карточки Апотекариона (.shx-apo-chat)
  for (const apo of root.querySelectorAll(".shx-apo-chat")) {
    foldSecondaryInfoCard(apo, message, "apothecarion");
  }
}
