// module/sheets/character/possession.mjs
// Одержимый (Двойной Дух): переключение Проявления с тестом Cor+20 и приватностью броска GM.

import { twinSpiritMeta } from "../../constants/possession.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { applyChatMode, chatMode } from "../../helpers/utils.mjs";

export class PossessionMixin {
  async _toggleManifest() {
    const sys = this.actor.system;
    const p = sys.possession || {};
    const now = !p.manifested;
    const meta = twinSpiritMeta(p.demon || "katart");
    const updates = { "system.possession.manifested": now };
    const rollMode = chatMode();

    if (now) {
      const cor = sys.corruption?.value ?? 0;
      const target = Math.min(100, cor + 20);
      const roll = await (new Roll("1d100")).evaluate();
      const success = evalTest(roll.total, target).success;
      if (!success) updates["system.corruption.value"] = Math.min(100, cor + 1);
      const body = `
        <div class="wh-poss-card" style="--gc:${meta.color}">
          <div class="wh-poss-card-h">⛧ ПРОЯВЛЕНИЕ — ${meta.label} (${meta.godLabel})</div>
          <div class="wh-poss-card-r">Тест Cor+20: <b>${roll.total}</b> против <b>${target}</b> —
            <span class="${success ? "ok" : "bad"}">${success ? "Успех" : "Провал: +1 Порчи"}</span></div>
          <div class="wh-poss-card-n">Демон перестраивает тело в боевую форму. Броня/одежда сплавляются с формой.</div>
        </div>`;
      await roll.toMessage(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        flavor: body
      }, rollMode), { rollMode });
    } else {
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        content: `<div class="wh-poss-card" style="--gc:${meta.color}"><div class="wh-poss-card-h">Демон заключён — смертная форма</div></div>`
      }, rollMode));
    }
    await this.actor.update(updates);
  }
}
