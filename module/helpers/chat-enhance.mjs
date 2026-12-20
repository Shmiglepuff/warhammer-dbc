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

const SPECIAL_CARD_SEL = [
  ".wh-shield-msg", ".wh-nl-card", ".wh-dp-card", ".wh-craft-msg",
  ".wh-cog-hackmsg", ".wh-path-card", ".wh-poss-card", ".wh-veil-chat",
  ".wh-warp-card", ".wh-tarot-reading", ".wh-chat-card"
].join(",");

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
  // Читаем исходные строки message.flavor/content без дорогой DOM-сериализации innerHTML (фолбэк — innerHTML для unit-тестов без message).
  const rawHtml = (message && (typeof message.content === "string" || typeof message.flavor === "string"))
    ? `${message.flavor || ""} ${message.content || ""}`
    : `${flavor?.innerHTML || ""} ${content?.innerHTML || ""}`;
  const info = classifyChatContent({
    html: rawHtml,
    text: `${flavor?.textContent || ""} ${content?.textContent || ""}`,
    classes: [...root.classList]
  });

  root.classList.add("wh-vx-msg");
  root.dataset.whCat = info.cat;
  root.dataset.whTone = info.tone;

  // Быстрый выход для обычных текстовых сообщений без карточек системы (0 лишних querySelectorAll).
  const mayHaveWh = rawHtml.includes("wh-");
  const mayHaveApo = rawHtml.includes("shx-apo-chat");
  if (!mayHaveWh && !mayHaveApo) return;

  // 1. Все специализированные карточки — за ОДИН проход по DOM вместо 11 отдельных querySelectorAll.
  if (mayHaveWh) {
    let sawPoss = false;
    for (const node of root.querySelectorAll(SPECIAL_CARD_SEL)) {
      const cl = node.classList;
      if (cl.contains("wh-shield-msg")) upgradeShieldCard(node);
      if (cl.contains("wh-nl-card")) upgradeNightCard(node);
      if (cl.contains("wh-dp-card")) upgradeFateCard(node);
      if (cl.contains("wh-craft-msg")) upgradeCraftCard(node);
      if (cl.contains("wh-cog-hackmsg")) upgradeHackCard(node);
      if (cl.contains("wh-path-card")) upgradePathCard(node);
      if (cl.contains("wh-poss-card")) { upgradePossCard(node); sawPoss = true; }
      if (cl.contains("wh-veil-chat")) upgradeVeilCard(node);
      if (cl.contains("wh-warp-card")) upgradeWarpCard(node);
      if (cl.contains("wh-tarot-reading")) upgradeTarotCard(node);
      if (cl.contains("wh-chat-card")) upgradeProtectorateCard(node);
    }
    // В possession.mjs карточка идёт через flavor, а сам d100 в .message-content > .dice-roll — прячем дубль в «кубы».
    if (sawPoss && flavor?.querySelector(".wh-poss-card .wh-vx-well")) {
      const dupRoll = content?.querySelector(":scope > .dice-roll");
      if (dupRoll && !dupRoll.closest("details")) {
        const det = document.createElement("details");
        det.className = "wh-vx-fold";
        det.innerHTML = `<summary><span>кубы</span></summary>`;
        dupRoll.replaceWith(det);
        det.append(dupRoll);
      }
    }
  }

  // 2. Карточки бросков, применённого урона и инфо-карточки (.wh-roll-result)
  if (rawHtml.includes("wh-roll-result")) {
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
  }

  // 3. Карточки Апотекариона (.shx-apo-chat)
  if (mayHaveApo) {
    for (const apo of root.querySelectorAll(".shx-apo-chat")) {
      foldSecondaryInfoCard(apo, message, "apothecarion");
    }
  }
}
