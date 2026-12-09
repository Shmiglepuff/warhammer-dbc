// module/sheets/character/listeners/advance.mjs
// Тонкий фасад слушателей вкладки «Развитие» (характеристики, навыки, склонности/снаряжение).

export {
  crystalMindInsanity,
  hasCrystalMind,
  isDaemonPsyniscienceLocked,
  isPsyniscienceRankBlocked
} from "../../../constants/advancement.mjs";

import { bindAdvanceChars } from "./advance-chars.mjs";
import { bindAdvanceSkills } from "./advance-skills.mjs";
import { bindAdvanceMeta } from "./advance-meta.mjs";

export function bindAdvance(html) {
  bindAdvanceChars.call(this, html);
  bindAdvanceSkills.call(this, html);
  bindAdvanceMeta.call(this, html);
}
