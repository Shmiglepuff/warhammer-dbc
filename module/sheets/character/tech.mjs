// module/sheets/character/tech.mjs — тонкий фасад Техночудес (реэкспорт правил + TechMixin).

import { applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { showTechActivationDialog, buildTechMiracleChatHtml } from "./tech-dialog.mjs";
import { executeTechActivation } from "./tech-execute.mjs";

export { toggleTechSustain, computeTechActivationPlan, isTechDoctrine } from "./tech-rules.mjs";

export class TechMixin {
  async _activateTechMiracle(item, { quick = false } = {}) {
    if (!item) return null;
    if (quick) return executeTechActivation(this, item, {});
    return showTechActivationDialog(this, item);
  }

  async _postTechMiracleChat(item) {
    if (!item || typeof ChatMessage === "undefined") return null;
    return ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: buildTechMiracleChatHtml(item)
    }, chatMode()));
  }
}
