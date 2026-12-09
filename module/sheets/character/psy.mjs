// module/sheets/character/psy.mjs — тонкий фасад псайканы (реэкспорт правил + PsyMixin).

import { applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { resolvePsyCastAttr } from "./psy-rules.mjs";
import { showManifestDialog, wirePsyManifestPreview } from "./psy-dialog.mjs";
import { executePsychotest, rollPsyniscience, rollPsyWpTest } from "./psy-execute.mjs";
import { buildPsyPowerChatHtml } from "./psy-execute-card.mjs";

export {
  WORLD_SINGER_BIOMES,
  isAncientMasteryCaster,
  eldarNormalPhenomena,
  checkPsySustainAllowance,
  worldSingerMusicianThreshold,
  hasEldarLinguistics10,
  computeAeldariDisciplineMods,
  validateRunePowerWay,
  drukhariPsyPainMods,
  resolvePsyCastAttr,
  computeNativeSoilBonus,
  computePsyManifestPlan
} from "./psy-rules.mjs";

export class PsyMixin {
  _resolvePsyCastAttr(sys) { return resolvePsyCastAttr(this.actor, sys); }
  _showManifestDialog(item) { return showManifestDialog(this, item); }
  _wirePsyManifestPreview(html, m, dlg = null) { return wirePsyManifestPreview(this, html, m, dlg); }
  _executePsychotest(item, opts) { return executePsychotest(this, item, opts); }
  _rollPsyniscience() { return rollPsyniscience(this); }
  _rollPsyWpTest(label, note) { return rollPsyWpTest(this, label, note); }
  async _postPsyPowerChat(item) {
    if (!item || typeof ChatMessage === "undefined") return null;
    return ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: buildPsyPowerChatHtml(item)
    }, chatMode()));
  }
}
